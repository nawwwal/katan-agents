import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
A, OUT, proof = 'art/plates/drive', 'public/paint/drive', sys.argv[1]
load = lambda path: np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
real, near, wide = load('art/plates/title/drive-in.png'), load(f'{A}/near.webp'), load(f'{A}/far.webp')
HIGH, WIDE = real.shape[:2]
PADX, PADY = 224, 352
yy, xx = np.mgrid[0:HIGH, 0:WIDE]
def flat(name, tint): return np.abs(load(f'{A}/{name}.webp') - np.array(tint)).sum(2) < 220
def clean(mask, least=900):
    parts, n = nd.label(mask); size = nd.sum(mask, parts, range(1, n + 1)); return nd.binary_fill_holes(np.isin(parts, 1 + np.flatnonzero(size > least)))
grow = lambda m, n: nd.binary_dilation(m, iterations=n) if n else m
soft = lambda m, s: nd.gaussian_filter(m.astype(np.float32), s)[..., None]
blend = lambda under, over, m, s=1.2: under * (1 - soft(m, s)) + over * soft(m, s)
def spread(colour, mask):
    spot = nd.distance_transform_edt(~mask, return_indices=True)[1]; return np.where(mask[..., None], colour, colour[tuple(spot)])
left, right = clean(flat('map2', (255, 0, 255))), clean(flat('map2', (255, 255, 0)))
upper, lower = clean(flat('map3', (255, 0, 0))), clean(flat('map3', (0, 255, 0)))
post = flat('map3', (0, 0, 255)) & (xx > 1900); post = nd.binary_opening(post, iterations=1)
dog = clean(flat('map3', (0, 255, 255)))
truck = flat('map3', (255, 255, 0)) & (xx < 640); truck = nd.binary_opening(truck, iterations=2) | (xx < 60) & (yy > 1300)
truck |= grow(dog, 3) & (xx < 330) & (yy > 230)
glass = Image.new('L', (WIDE, HIGH)); ImageDraw.Draw(glass).polygon([(335, 250), (382, 390), (388, 432), (318, 432), (288, 385), (325, 300)], fill=1)
truck |= np.asarray(glass) > 0
sign = upper | lower | post | (xx > 2232) & (yy > 180) & (yy < 900)
solid = truck | dog
peek = (xx > 285) & (xx < 400) & (yy > 120) & (yy < 390)
solid |= np.flip(np.maximum.accumulate(np.flip(solid, 1), 1), 1) & (xx < 700)
hidden = grow(solid | sign, 12) & ~(peek & ~grow(truck | dog, 3))
ground = blend(near, real, ~hidden, 2)
road = (yy > 1150) & ~left & ~right & (yy > 1168)
away = ~(grow(left | road, 5) | grow(right, 9))
far = wide.copy(); box = (slice(PADY, PADY + HIGH), slice(PADX, PADX + WIDE))
rim = np.minimum.reduce([(xx - 6) / 80, (WIDE - 1 - xx) / 14, yy / 16])
inside = (nd.gaussian_filter(away.astype(np.float32), 1.5) * np.clip(rim, 0, 1))[..., None]
far[box] = far[box] * (1 - inside) + ground * inside
trim = (84, 212, 2656, 1816)
Image.fromarray(far.clip(0, 255).astype('uint8')).crop(trim).save(f'{OUT}/far.webp', quality=87, method=6)
hsv = np.asarray(Image.fromarray(far.clip(0, 255).astype('uint8')).convert('HSV')).astype(int)
sea = np.zeros(far.shape[:2], bool); sea[PADY + 308:, :] = True
isle = load(f'{A}/map2.webp').min(2) > 128; sea[box] &= ~(isle | left | right | road)
tone = far.sum(2) / 3; sea &= (hsv[..., 0] > 135) | (tone > 170)
sea = nd.gaussian_filter(nd.binary_opening(sea, iterations=2).astype(np.float32), 2)
Image.fromarray((sea * 255).astype('uint8')).crop(trim).resize((643, 401), Image.LANCZOS).save(f'{OUT}/sea.webp', quality=80)
pieces = {
  'road': (spread(ground, ~grow(left | right, 1) & (yy > 1150)), yy > 1150, (0, 1160, WIDE, HIGH)),
  'left': (spread(ground, left), left & (yy > np.interp(xx, [0, 330, 480], [880, 830, 0])), None),
  'right': (spread(ground, right), right, None),
  'post': (spread(real, nd.binary_erosion(post, iterations=3)), post | (upper | lower) & (xx > 2010) & (xx < 2165), None),
  'upper': (spread(real, upper), upper, None), 'lower': (spread(real, lower), lower, None),
  'truck': (real, truck | dog, None),
}
order = []
for name, (colour, mask, frame) in pieces.items():
    alpha = nd.gaussian_filter(grow(mask, 1).astype(np.float32), 0.8)
    y, x = np.nonzero(alpha > 0.01)
    x0, y0, x1, y1 = frame or (max(0, x.min() - 6), max(0, y.min() - 6), min(WIDE, x.max() + 7), min(HIGH, y.max() + 7))
    order.append((name, (int(x0), int(y0), int(x1), int(y1)), np.pad(np.dstack([colour, alpha * 255])[y0:y1, x0:x1], ((4, 4), (4, 4), (0, 0)), mode='edge')))
order.sort(key=lambda o: -o[2].shape[0])
SIZE = 2312; shelves = []; spots = {}
for name, frame, cut in order:
    h, w = cut.shape[:2]
    for shelf in shelves:
        if shelf[2] + w <= SIZE and h <= shelf[1]: spots[name] = (shelf[2], shelf[0]); shelf[2] += w; break
    else:
        top = shelves[-1][0] + shelves[-1][1] if shelves else 0; shelves.append([top, h, w]); spots[name] = (0, top)
tall = shelves[-1][0] + shelves[-1][1]
atlas = np.zeros((tall, SIZE, 4), np.float32); plan = {}
K = WIDE / 1536
for name, frame, cut in order:
    x, y = spots[name]; atlas[y:y + cut.shape[0], x:x + cut.shape[1]] = cut
    plan[name] = [round(v / K, 4) for v in (frame[0], frame[1], x + 4, y + 4, frame[2] - frame[0], frame[3] - frame[1])]
Image.fromarray(atlas.clip(0, 255).astype('uint8'), 'RGBA').save(f'{OUT}/pieces.webp', quality=88, alpha_quality=95, method=6, exact=True)
json.dump({'size': [round(SIZE / K, 4), round(tall / K, 4)], 'pieces': plan, 'far': [(trim[0] - PADX) / WIDE, (trim[1] - PADY) / HIGH, (trim[2] - trim[0]) / WIDE, (trim[3] - trim[1]) / HIGH]}, open('src/drive/road.json', 'w'), separators=(',', ':'))
Image.open('art/plates/title/drive-in.png').convert('RGB').save(f'{OUT}/still.webp', quality=86, method=6)
stack = far[box].copy()
for name in ('road', 'left', 'right', 'post', 'upper', 'lower', 'truck'):
    colour, mask, frame = pieces[name]; a = nd.gaussian_filter(grow(mask, 1).astype(np.float32), 0.8)[..., None]
    if frame: a = a * (yy >= frame[1])[..., None]
    if name in ('left', 'right'): colour = np.where(hidden[..., None], colour, colour)
    stack = stack * (1 - a) + colour * a
gap = np.abs(stack - real).mean(2); print('atlas', SIZE, tall, 'gap', gap.mean().round(2), (gap > 24).mean().round(4))
show = Image.new('RGBA', (SIZE, tall), (0, 200, 200, 255)); show.alpha_composite(Image.fromarray(atlas.clip(0, 255).astype('uint8'), 'RGBA'))
sheet = Image.new('RGB', (1560, 1040))
for i, im in enumerate((Image.fromarray(far.clip(0, 255).astype('uint8')).crop(trim), show.convert('RGB'), Image.fromarray((gap * 4).clip(0, 255).astype('uint8')).convert('RGB'), Image.fromarray((sea * 255).astype('uint8')).convert('RGB'))): im.thumbnail((776, 516)); sheet.paste(im, ((i % 2) * 780, (i // 2) * 520))
sheet.save(f'{proof}/drive-plan.jpg', quality=88)
