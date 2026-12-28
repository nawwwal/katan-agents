import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
A, OUT, proof = 'art/plates/dive', 'public/paint/lane', sys.argv[1]
load = lambda n: np.asarray(Image.open(f'{A}/{n}.webp').convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(np.float32)
real, p1, p2, p3, p4 = (load(n) for n in ('lane', 'p1', 'p2', 'p3', 'p4'))
yy, xx = np.mgrid[0:1024, 0:1536]
TINT = {'red': (255, 0, 0), 'green': (0, 255, 0), 'blue': (0, 0, 255), 'yellow': (255, 255, 0), 'magenta': (255, 0, 255), 'cyan': (0, 255, 255), 'white': (255, 255, 255), 'black': (0, 0, 0)}
def classes(name):
    image = load(name); names = list(TINT); gap = np.stack([np.abs(image - np.array(TINT[t])).sum(2) for t in names]); pick = gap.argmin(0)
    return {t: pick == i for i, t in enumerate(names)}
def clean(mask, least=60, fill=True):
    parts, n = nd.label(mask); size = nd.sum(mask, parts, range(1, n + 1)); mask = np.isin(parts, 1 + np.flatnonzero(size > least))
    return nd.binary_fill_holes(mask) if fill else mask
grow = lambda m, n: nd.binary_dilation(m, iterations=n) if n else m
m0, m1, m2 = classes('m0'), classes('m1'), classes('m2')

woman = clean(m0['red'] & (xx < 640), 40, False); van = clean(m0['green']); boy = clean(m0['blue'] & (yy > 580)); dog = clean(m0['yellow'], 80); gardener = clean(m0['magenta'], 80)
moving = woman | van | boy | dog | gardener
moved = nd.gaussian_filter(np.abs(real - p1).mean(2), 1.5) > 20
shade = clean(moved & (yy > 690) & (xx > 800) & (xx < 1010) & (yy < 850) & ~grow(moving, 1), 300)
standing = {}
standing['red'] = clean(m1['red'] | ((xx < 330) & (yy < 640) & m1['black'] & (xx < 300)) & (xx < 340)) & (xx < 372)
standing['row'] = clean(m1['yellow'] | (m1['black'] & (xx > 480) & (xx < 565) & (yy > 520) & (yy < 612)))
standing['hedgeL'] = clean(m1['green'] | (m1['white'] & (xx < 700) & (yy > 640)))
standing['hedgeR'] = clean(m1['cyan'] | (m1['white'] & (xx < 1330) & (yy > 700)))
standing['gate'] = (xx > 1443) & (yy > 752)
standing['hedgeR'] &= ~standing['gate']
corner = clean(m1['white'] & (xx > 1380) & (yy < 520)); plant = clean(m1['black'] & (xx > 1370) & (yy > 405) & (yy < 640), 800)
standing['corner'] = corner | ((xx > 1478) & (yy > 180) & (yy < 640))
pots = clean(m1['magenta'] & (yy < 716) & (xx > 1150), 200) | plant
standing['pots'] = clean(pots & (yy < 706))
standing['glass'] = clean(m1['blue'] | (m1['black'] & (xx > 1255) & (xx < 1480) & (yy > 230) & (yy < 700)), 200) & ~standing['corner']
standing['terrace'] = clean(m1['magenta'] & (yy >= 676) & (yy < 800) & ~standing['gate'] & ~standing['pots'], 200)
front = np.zeros((1024, 1536), bool)
for m in standing.values(): front |= m

ridge = np.interp(np.arange(1536), [0, 330, 450, 560, 700, 780, 900, 1000, 1100, 1536], [420, 352, 300, 252, 218, 214, 232, 268, 316, 480])
hill = m2['yellow'] & (yy < 440)
tree = clean(m2['green'] | m2['yellow'] & (yy > 500), 300, False) | (m2['black'] & (yy > 470))
farTree = tree & (yy < ridge[None, :]) & (xx > 440)
nearTree = tree & ~farTree & ~clean(hill)
stop = clean(m2['red'] & (xx > 860), 40, False); stop = nd.binary_closing(stop, iterations=2)
stop |= (xx > 892) & (xx < 1024) & (yy > 552) & (yy < 654)
kerb = clean(m2['red'] & (xx < 860), 40)
ground = m2['white'] | m2['blue'] | (yy > 640)

blend = lambda under, over, mask, soft=0.8: under * (1 - nd.gaussian_filter(mask.astype(np.float32), soft)[..., None]) + over * nd.gaussian_filter(mask.astype(np.float32), soft)[..., None]
seen = ~grow(front | moving, 2)
near = blend(p1, real, ~grow(moving | (nd.binary_dilation(moved & (yy > 690) & (xx > 800) & (xx < 1010), iterations=3)), 2))
open_ = blend(p2, near, ~grow(front, 2))
hillmask = clean(hill)
far = blend(p3, open_, grow(hillmask, 0) & ~grow(tree, 2), 1.2)
def spread(colour, mask):
    spot = nd.distance_transform_edt(~mask, return_indices=True)[1]; flat = colour[tuple(spot)]
    return np.where(mask[..., None], colour, nd.gaussian_filter(flat, (3, 3, 0)) * 0.55 + flat * 0.45)

below = yy > ridge[None, :]
skyline = p3.copy(); sea = np.concatenate([p4[155:], p4[:-156:-1]]); skymask = ~(tree | hillmask | front) & (yy < 330) & ~moving
p3sky = (yy < ridge[None, :] - 4) & (yy < 210 + 60)
drop = np.where((yy > 205)[..., None], sea, p3)
drop = blend(drop, p3, p3sky & ~below, 3)
drop = blend(drop, real, seen & skymask & ~grow(tree | hillmask, 4), 1.0)
drop = np.where((seen & skymask & ~grow(tree | hillmask, 3))[..., None], real, drop)

bare = spread(open_, ~grow(stop | kerb | van, 3)); bare = np.where(grow(stop | kerb | van, 3)[..., None], bare, open_)
pieces = {
  'farTree': (spread(open_, farTree), farTree | (below & (yy < ridge[None, :] + 60) & (xx > 440)), (440, 40, 1536, 545)),
  'hill': (far, hillmask | below & (yy < 470) | (grow(hillmask, 3) & below), (0, 200, 1536, 470)),
  'nearTree': (np.where((nearTree & ~grow(stop, 3))[..., None], open_, np.where((yy > 560)[..., None], bare, spread(open_, nearTree & ~grow(stop, 3)))), nearTree | ((yy > 520) & (yy < 660)), (0, 200, 1536, 660)),
  'ground': (bare, ground | (yy > 540), (0, 536, 1536, 1024)),
  'kerb': (near, kerb, None), 'stop': (near, stop, None),
  'row': (spread(near, standing['row']), standing['row'] | grow(standing['red'], 1) & (xx > 200) & (yy > 300) | standing['hedgeL'] & (xx > 290) & (yy < 640), None),
  'red': (spread(near, standing['red']), standing['red'] | standing['hedgeL'] & (xx < 310) & (yy < 720), None),
  'hedgeL': (near, standing['hedgeL'], None),
  'glass': (spread(near, standing['glass']), standing['glass'] | (standing['corner'] & (xx < 1536) & (yy > 180)) | (standing['pots'] & (xx > 1235)), None),
  'corner': (spread(near, standing['corner'] & ~pots), standing['corner'], None),
  'terrace': (spread(near, standing['terrace']), standing['terrace'] | standing['pots'] & (yy > 676) | (standing['hedgeR'] & (yy < 790) & (xx > 1100)), None),
  'pots': (near, standing['pots'], None), 'hedgeR': (spread(near, standing['hedgeR']), standing['hedgeR'], None), 'gate': (near, standing['gate'], None),
  'van': (real, van, None), 'woman': (real, woman, None), 'boy': (real, boy, None), 'dog': (real, dog, None), 'gardener': (real, gardener, None), 'shade': (real, grow(shade, 1), None),
}
SOLID = {'hill', 'farTree', 'nearTree', 'ground'}
order = []
for name, (colour, mask, box) in pieces.items():
    alpha = nd.gaussian_filter(grow(mask, 1).astype(np.float32), 0.7)
    if name == 'shade': alpha = nd.gaussian_filter(mask.astype(np.float32), 1.2)
    y, x = np.nonzero(alpha > 0.01)
    if box is None: box = (max(0, x.min() - 6), max(0, y.min() - 6), min(1536, x.max() + 7), min(1024, y.max() + 7))
    box = tuple(int(v) for v in box); cut = np.dstack([colour, alpha * 255])[box[1]:box[3], box[0]:box[2]]
    order.append((name, box, np.pad(cut, ((4, 4), (4, 4), (0, 0)), mode='edge')))
order.sort(key=lambda o: -o[2].shape[0])
SIZE = 3072; shelves = []; spots = {}
for name, box, cut in order:
    h, w = cut.shape[:2]
    for shelf in shelves:
        if shelf[2] + w <= SIZE and h <= shelf[1]: spots[name] = (shelf[2], shelf[0]); shelf[2] += w; break
    else:
        top = shelves[-1][0] + shelves[-1][1] if shelves else 0; shelves.append([top, h, w]); spots[name] = (0, top)
tall = shelves[-1][0] + shelves[-1][1]
atlas = np.zeros((tall, SIZE, 4), np.float32); plan = {}
for name, box, cut in order:
    x, y = spots[name]; atlas[y:y + cut.shape[0], x:x + cut.shape[1]] = cut
    plan[name] = [box[0], box[1], x + 4, y + 4, box[2] - box[0], box[3] - box[1]]
Image.fromarray(atlas.clip(0, 255).astype('uint8'), 'RGBA').save(f'{OUT}/pieces.webp', quality=92, alpha_quality=100, method=6, exact=True)
Image.fromarray(drop.clip(0, 255).astype('uint8')).save(f'{OUT}/drop.webp', quality=90, method=6)
json.dump({'size': [SIZE, tall], 'pieces': plan}, open('src/dive/lane.json', 'w'), separators=(',', ':'))
flat = drop.copy()
for name in pieces:
    colour, mask, box = pieces[name]
    a = nd.gaussian_filter((grow(mask, 1) if name != 'shade' else mask).astype(np.float32), 0.7 if name != 'shade' else 1.2)
    if box: keep = np.zeros_like(a); keep[box[1]:box[3], box[0]:box[2]] = 1; a = a * keep
    flat = flat * (1 - a[..., None]) + colour * a[..., None]
gap = np.abs(flat - real).mean(2); print('atlas', SIZE, tall, 'stack vs painting mean', gap.mean().round(2), 'over 24:', (gap > 24).mean().round(4))
sheet = Image.new('RGB', (1544, 1036))
show = Image.new('RGBA', (SIZE, tall), (255, 0, 255, 255)); show.alpha_composite(Image.fromarray(atlas.clip(0, 255).astype('uint8'), 'RGBA'))
for i, im in enumerate((flat, np.repeat((gap * 4)[..., None], 3, 2), drop, far)): sheet.paste(Image.fromarray(im.clip(0, 255).astype('uint8')).resize((768, 512)), ((i % 2) * 776, (i // 2) * 520))
sheet.save(f'{proof}/lane-stack.jpg', quality=88); show.convert('RGB').resize((1536, round(tall / 2))).save(f'{proof}/lane-atlas.jpg', quality=85)
