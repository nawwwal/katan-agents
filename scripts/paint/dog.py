import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

K = 1.5
FRAME = (165, 4, 501, 304)
NOSE, SIZE = (462, 207), 0.845
plan = json.load(open('src/drive/road.json'))
atlas = np.asarray(Image.open('public/paint/drive/pieces.webp').convert('RGBA')).copy()
tall = round(plan.get('bare', plan['size'][1]) * K)
atlas = atlas[:tall]
box = [round(v * K) for v in plan['pieces']['truck']]
truck = Image.fromarray(atlas[box[3]:box[3] + box[5], box[2]:box[2] + box[4]].copy())
sheet = np.asarray(Image.open('art/plates/drive/dog.webp').convert('RGBA'))
names, many = nd.label(sheet[..., 3] > 40)
dogs = sorted((i for i in range(1, many + 1) if (names == i).sum() > 14000), key=lambda i: (nd.center_of_mass(names == i)[0] > sheet.shape[0] / 2, nd.center_of_mass(names == i)[1]))
assert len(dogs) == 8
def single(name): own = sheet.copy(); own[~nd.binary_dilation(names == name, iterations=2)] = 0; return Image.fromarray(own)

def marks(cell):
    a = np.asarray(cell).astype(int); solid = a[..., 3] > 120
    x = np.flatnonzero(solid.any(0))[-1]
    dark = solid & (a[..., :3].sum(2) < 150)
    names, many = nd.label(dark); sizes = nd.sum(dark, names, range(1, many + 1)); spots = nd.center_of_mass(dark, names, range(1, many + 1))
    nose = max((i for i in range(many) if spots[i][1] > x - 34), key=lambda i: sizes[i])
    return spots[nose][1], spots[nose][0], x

def head(index):
    cell = single(dogs[index])
    x, y, _ = marks(cell)
    return cell.transform(truck.size, Image.AFFINE, (1 / SIZE, 0, x - NOSE[0] / SIZE, 0, 1 / SIZE, y - NOSE[1] / SIZE), Image.BICUBIC)

yy, xx = np.mgrid[0:truck.height, 0:truck.width]
line = np.interp(xx, [190, 236, 300, 352, 390, 404], [196, 206, 232, 262, 268, 304])
over = np.clip((line - yy) / 22 + 0.5, 0, 1)[..., None]
wall = np.interp(yy, [0, 60, 120, 180, 240, 300], [178, 190, 208, 226, 240, 254]) > xx
flat = lambda image: np.dstack([np.asarray(image)[..., :3] / 255. * (np.asarray(image)[..., 3:] / 255.), np.asarray(image)[..., 3] / 255.])
under = flat(truck)
still = under.copy()
still[(yy < line) & ~wall & (xx < FRAME[2])] = 0
wide, high = FRAME[2] - FRAME[0], FRAME[3] - FRAME[1]
across = atlas.shape[1] // (wide + 8)
rows = -(-8 // across)
large = np.zeros((tall + rows * (high + 8), atlas.shape[1], 4), np.uint8); large[:tall] = atlas
tiles, show = [], Image.new('RGB', (wide * 4, high * 2), (250, 150, 90))
for index in range(8):
    pose = flat(head(index)) * over
    mixed = pose + np.where(yy[..., None] < line[..., None], under * 0, under) * (1 - pose[..., 3:])
    fringe = (yy > line - 12) & (yy < line) & ~wall
    mixed[fringe] = (pose + under * (1 - pose[..., 3:]))[fringe]
    mixed[wall] = (pose + under * (1 - pose[..., 3:]))[wall]
    patch = mixed[FRAME[1]:FRAME[3], FRAME[0]:FRAME[2]]
    rgba = np.dstack([patch[..., :3] / np.maximum(patch[..., 3:], 1e-3), patch[..., 3]]).clip(0, 1) * 255
    x, y = 4 + (index % across) * (wide + 8), tall + 4 + (index // across) * (high + 8)
    large[y:y + high, x:x + wide] = rgba.astype(np.uint8)
    tiles.append([round(x / K, 4), round(y / K, 4)])
    piece = Image.fromarray(rgba.astype(np.uint8), 'RGBA'); show.paste(piece, ((index % 4) * wide, (index // 4) * high), piece)
own = large[box[3]:box[3] + box[5], box[2]:box[2] + box[4]]
gone = (yy < line - 1) & ~wall & (yy > FRAME[1] + 2) & (xx < FRAME[2] - 2) & (xx > FRAME[0] + 2)
own[gone, 3] = 0
Image.fromarray(large, 'RGBA').save('public/paint/drive/pieces.webp', quality=88, alpha_quality=95, method=6, exact=True)
plan['bare'] = plan.get('bare', plan['size'][1]); plan['size'][1] = round(large.shape[0] / K, 4)
plan['dog'] = {'frame': [round(v / K, 4) for v in (FRAME[0], FRAME[1], wide, high)], 'tiles': tiles}
json.dump(plan, open('src/drive/road.json', 'w'), separators=(',', ':'))
show.save(f'{sys.argv[1]}/dog.jpg', quality=92)
