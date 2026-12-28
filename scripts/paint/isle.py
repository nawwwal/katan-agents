import json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
A, OUT = 'art/plates/dive', 'public/paint/lane'
load = lambda p: np.asarray(Image.open(p).convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(np.float32)
real, i1, i2, ids = load('public/paint/island@2.webp'), load(f'{A}/i1.webp'), load(f'{A}/i2.webp'), load(f'{A}/im.webp')
yy, xx = np.mgrid[0:1024, 0:1536]
truck = (ids[..., 0] > 128) & (ids[..., 1] < 100) & (ids[..., 2] < 100)
truck = nd.binary_fill_holes(nd.binary_closing(truck, iterations=4) | (yy > 1000) | ((yy > 815) & (xx > 60) & (xx < 1400)))
land = (ids[..., 1] > 128) & (ids[..., 0] < 100)
parts, n = nd.label(land); land = nd.binary_fill_holes(parts == 1 + np.argmax(nd.sum(land, parts, range(1, n + 1))))
under = nd.binary_opening(nd.gaussian_filter(np.abs(i1 - i2).mean(2), 3) > 42, iterations=3) & (yy > 700) & (yy < 842) & (xx > 200) & (xx < 1180)
land |= nd.binary_fill_holes(under | land) & (yy > 700) & (yy < 842)
soft = lambda m, s=0.8: nd.gaussian_filter(m.astype(np.float32), s)
away = soft(nd.binary_dilation(land | truck, iterations=2), 1.0)[..., None]
drop = real * (1 - away) + i2 * away
Image.fromarray(drop.clip(0, 255).astype('uint8')).save(f'{OUT}/isle-drop.webp', quality=86, method=6)
Image.fromarray(i1.clip(0, 255).astype('uint8')[640:900]).save(f'{OUT}/isle-under.webp', quality=86, method=6)
mask = np.dstack([soft(nd.binary_dilation(land)), soft(truck), np.zeros_like(real[..., 0])]) * 255
Image.fromarray(mask.clip(0, 255).astype('uint8')).save(f'{OUT}/isle-mask.webp', lossless=True, method=6)
field = np.asarray(Image.open('public/paint/field-map.png')); field = np.asarray(Image.fromarray(field).resize((1536, 1024), 0))
swell = np.zeros((1024, 1536), np.float32)
for k in range(1, 20):
    m = field == k
    if m.any(): d = nd.distance_transform_edt(m); swell = np.maximum(swell, np.sqrt(d / d.max()) * m)
swell = nd.gaussian_filter(swell, 10)
grid = np.asarray(Image.fromarray(swell).resize((72, 48), Image.BILINEAR))
json.dump([[round(float(v), 2) for v in r] for r in grid], open('src/dive/swell.json', 'w'), separators=(',', ':'))
Image.open(f'{A}/ear.webp').convert('RGBA').resize((768, 512), Image.LANCZOS).save(f'{OUT}/ear.webp', quality=88, method=6)
for name in ('field', 'hedge', 'gate', 'brake', 'start', 'bend', 'middle', 'stop'): Image.open(f'{A}/at-{name}.webp').convert('RGB').save(f'{OUT}/at-{name}.webp', quality=88, method=6)
