import heapq, json, math, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
topology, truck, proof = sys.argv[1:4]
A, OUT, WIDE = 'art/plates/island', 'public/paint', 1536
shape = json.load(open(topology))
label = np.asarray(Image.open(f'{A}/fields.png'))
full_h, full_w = label.shape
load = lambda name: np.asarray(Image.open(name if '/' in name else f'{A}/{name}.webp').convert('RGB')).astype(np.float32)
empty, lanes = load('empty'), load('roads-a')

K = 4
unit = WIDE * K / full_w
small = label[K // 2::K, K // 2::K]
H, W = small.shape
near, spot = nd.distance_transform_edt(small == 0, return_indices=True)
band = np.interp(np.arange(H), [40, 110, 330], [3, 6, 12])[:, None]
filled = np.where(near < band, small[tuple(spot)], 0)
solid = nd.binary_fill_holes(nd.binary_closing(np.pad(filled > 0, 12), iterations=8))[12:-12, 12:-12]
filled = np.where(solid, small[tuple(spot)], 0)
index = {field['id']: k + 1 for k, field in enumerate(shape['fields'])}
far = {k: nd.distance_transform_edt(filled != k) for k in range(1, 20)}
rim = solid & ~nd.binary_erosion(solid)

pale = lanes.min(2)
fresh = np.abs(lanes - empty).mean(2)
lane = (fresh > 34) & (pale > 118) & (lanes[..., 0] > 190)
lane = nd.binary_opening(lane, iterations=1)
zone = nd.distance_transform_edt(~solid) < 16
lane &= np.kron(zone, np.ones((K, K), bool))[:full_h, :full_w]
parts, count = nd.label(nd.binary_dilation(lane, iterations=5))
sizes = nd.sum(lane, parts, range(1, count + 1))
lane &= np.isin(parts, 1 + np.flatnonzero(sizes > 1500))
thin = lane.reshape(H, K, W, K).mean((1, 3))

ys, xs = np.nonzero(solid)
mid = (xs.mean(), ys.mean())
turn = lambda x, y: math.atan2((y - mid[1]) * 1.75, x - mid[0])
corner = {}
def least(cost, where):
    masked = np.where(where, cost, np.inf); y, x = np.unravel_index(np.argmin(masked), masked.shape); return [float(x), float(y)]
for item in shape['corners']:
    ids = [index[f] for f in item['fields']]
    if len(ids) > 1: corner[item['id']] = least(np.max([far[k] for k in ids], 0), solid if len(ids) == 3 else rim)
ry, rx = np.nonzero(rim)
order = np.argsort([turn(x, y) for x, y in zip(rx, ry)]); rx, ry = rx[order].astype(float), ry[order].astype(float)
rx, ry = (nd.uniform_filter1d(v, 9, mode='wrap') for v in (rx, ry))
run = np.concatenate([[0], np.cumsum(np.hypot(np.diff(rx), np.diff(ry)))]); total = run[-1]
coast = sorted((c for c in shape['corners'] if len(c['fields']) < 3), key=lambda c: math.atan2(c['z'], c['x']))
known = [k for k, c in enumerate(coast) if c['id'] in corner]
where = lambda c: run[np.argmin(np.hypot(rx - corner[c['id']][0], ry - corner[c['id']][1]))]
for a, b in zip(known, known[1:] + [known[0] + len(coast)]):
    start, end = where(coast[a]), where(coast[b % len(coast)]); span = (end - start) % total
    for step in range(a + 1, b):
        at = np.searchsorted(run, (start + span * (step - a) / (b - a)) % total) % len(rx)
        corner[coast[step % len(coast)]['id']] = [float(rx[at]), float(ry[at])]
ly, lx = np.nonzero(thin > 0.45)
for item in shape['corners']:
    x, y = corner[item['id']]; gap = np.hypot(lx - x, ly - y); best = int(np.argmin(gap))
    if gap[best] < 15: corner[item['id']] = [float(lx[best]), float(ly[best])]

def walk(a, b, ids):
    start, goal = tuple(int(v) for v in a[::-1]), tuple(int(v) for v in b[::-1])
    both = np.max([far[k] for k in ids], 0) if len(ids) == 2 else np.maximum(far[ids[0]], np.minimum(9, nd.distance_transform_edt(~rim)))
    cost = np.where(thin > 0.3, 0.35, 1.6) + np.clip(both - 3, 0, 40) * 0.25
    best, back, queue = {start: 0.0}, {}, [(0.0, start)]
    while queue:
        d, at = heapq.heappop(queue)
        if at == goal: break
        if d > best[at]: continue
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                to = (at[0] + dy, at[1] + dx)
                if to == at or not (0 <= to[0] < H and 0 <= to[1] < W): continue
                n = d + cost[to] * math.hypot(dx, dy)
                if n < best.get(to, 1e9): best[to] = n; back[to] = at; heapq.heappush(queue, (n, to))
    path = [goal]
    while path[-1] != start: path.append(back[path[-1]])
    p = np.array(path[::-1], float)[:, ::-1]
    smooth = nd.uniform_filter1d(p, min(9, max(1, len(p) // 3 * 2 - 1)), axis=0, mode='nearest'); smooth[0], smooth[-1] = p[0], p[-1]
    return smooth[np.unique(np.linspace(0, len(smooth) - 1, 11).round().astype(int))]
scale = lambda p: [round((float(p[0]) + 0.5) * unit, 1), round((float(p[1]) + 0.5) * unit, 1)]
fields = {}
for item in shape['fields']:
    k = index[item['id']]; y, x = np.nonzero(small == k); wide = np.ptp(x) + 1; tall = np.ptp(y) + 1
    fields[item['id']] = {'at': scale((np.median(x), np.median(y))), 'wide': round(float(wide) * unit), 'tall': round(float(tall) * unit)}
borders = {b['id']: [scale(p) for p in walk(corner[b['ends'][0]], corner[b['ends'][1]], [index[f] for f in b['fields']])] for b in shape['borders']}
soft = 2; pack, x0, y0, row = [], 0, 0, 0
half = label[::2, ::2]
atlas = Image.new('L', (1536, 1400), 0)
for item in shape['fields']:
    k = index[item['id']]; m = nd.gaussian_filter((half == k).astype(np.float32), 0.8); y, x = np.nonzero(m > 0.01)
    box = [int(x.min()), int(y.min()), int(x.max()) + 1, int(y.max()) + 1]; w, h = box[2] - box[0], box[3] - box[1]
    if x0 + w + 2 > 1536: x0, y0, row = 0, y0 + row + 2, 0
    atlas.paste(Image.fromarray((m[box[1]:box[3], box[0]:box[2]] * 255).astype('uint8')), (x0, y0))
    fields[item['id']]['mask'] = [x0, y0, w, h, box[0], box[1]]; x0 += w + 2; row = max(row, h)
atlas = atlas.crop((0, 0, 1536, y0 + row)); clear = Image.new('RGBA', atlas.size, (255, 255, 255, 0)); clear.putalpha(atlas); clear.save(f'{OUT}/field-masks.webp', lossless=True, exact=True)
Image.fromarray(filled.astype('uint8')).save(f'{OUT}/field-map.png', optimize=True)
json.dump({'map': [W, H], 'fields': fields, 'corners': {k: scale(v) for k, v in corner.items()}, 'borders': borders}, open('src/painted/island.json', 'w'), separators=(',', ':'))

bare = np.asarray(Image.open(truck).convert('RGB').resize((full_w, full_h))).astype(np.float32)
swap = np.zeros((full_h, full_w), np.float32); s = full_w / 1536
change = nd.gaussian_filter(np.abs(bare - empty).mean(2), 6) > 26
yy, xx = np.mgrid[0:full_h, 0:full_w]
bed = (xx > 40 * s) & (xx < 1336 * s) & (yy > 700 * s)
swap[bed & (nd.binary_dilation(change & bed, iterations=10) | (yy > 812 * s))] = 1
swap = nd.gaussian_filter(swap, 5)[..., None]
base = empty * (1 - swap) + bare * swap
reach = nd.binary_dilation(label > 0, iterations=6)
def save(pixels, name, blank=False):
    im = Image.fromarray(pixels.clip(0, 255).astype('uint8'))
    if blank: im = Image.composite(im, Image.new('RGB', im.size, (70, 80, 60)), Image.fromarray((reach * 255).astype('uint8')))
    im.save(f'{OUT}/{name}@2.webp', quality=84, method=6); im.resize((1536, 1024), Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=88, method=6)
save(base, 'island')
for name in ('wheat', 'pasture', 'forest', 'clay', 'ore'): save(load(name), f'land-{name}', True)
paint = np.dstack([lanes, nd.gaussian_filter(lane.astype(np.float32), 1.1).clip(0, 1) * 255]).astype('uint8')
Image.fromarray(paint, 'RGBA').save(f'{OUT}/lanes.webp', quality=88, method=6)

from PIL import ImageDraw
im = Image.fromarray(base.astype('uint8')).resize((1536, 1024)); d = ImageDraw.Draw(im)
rng = np.random.RandomState(3); tint = rng.randint(60, 255, (20, 3)); tint[0] = 0
im = Image.blend(im, Image.fromarray(tint[filled].astype('uint8')).resize((1536, 1024), 0), 0.35); d = ImageDraw.Draw(im)
for p in borders.values(): d.line([tuple(q) for q in p], fill=(0, 255, 255), width=3)
for p in corner.values(): x, y = scale(p); d.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(255, 0, 0))
im.save(f'{proof}/borders.jpg', quality=88)
Image.fromarray(base.astype('uint8')).resize((1536, 1024), Image.LANCZOS).save(f'{proof}/base.jpg', quality=88)
g = Image.new('RGBA', (full_w, full_h), (40, 60, 40, 255)); g.alpha_composite(Image.fromarray(paint, 'RGBA')); g.convert('RGB').resize((1536, 1024)).save(f'{proof}/lanes.jpg', quality=85)
