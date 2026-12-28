import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SCALE = 0.62
ink = lambda image: np.asarray(image.getchannel('A')) > 60

def poses(path):
    sheet = np.asarray(Image.open(path).convert('RGBA')).copy()
    sheet[sheet[..., 3] < 14] = 0
    names, many = nd.label(nd.binary_dilation(sheet[..., 3] > 60, iterations=5))
    large = [i for i in range(1, many + 1) if (names == i).sum() > 14000]
    middles = nd.center_of_mass(names > 0, names, large)
    order = sorted(zip(middles, large), key=lambda at: (at[0][0] > sheet.shape[0] / 2, at[0][1]))
    spots = nd.distance_transform_edt(~np.isin(names, large), return_indices=True)[1]
    owner = names[tuple(spots)]
    found = []
    for _, name in order:
        own = sheet.copy(); own[owner != name] = 0
        bits, count = nd.label(own[..., 3] > 60); size = np.bincount(bits.ravel()); size[0] = 0
        floor = np.flatnonzero((bits == size.argmax()).any(1))[-1]
        own[floor + 1:] = 0; own[nd.binary_dilation(np.isin(bits, np.flatnonzero((size > 0) & (size < 90))), iterations=2) & (bits != size.argmax())] = 0
        image = Image.fromarray(own); found.append(image.crop(image.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()))
    assert len(found) == 8, len(found)
    return found

def shoes(image):
    solid = ink(image); low = solid[round(len(solid) * 0.955):].any(0)
    names, many = nd.label(nd.binary_closing(np.pad(low, 6), iterations=5)[6:-6])
    return [float(np.mean(np.flatnonzero(names == i))) for i in range(1, many + 1) if (names == i).sum() > 9]

page = Image.open('public/paint/living.webp').convert('RGBA')
plan = json.load(open('src/life/art.json'))
base = page.crop((0, 0, *plan['page']))
walk, idle = poses('art/plates/cast/robber-walk.webp'), poses('art/plates/cast/robber-idle.webp')
across, down, tallest = base.width + 10, 10, 0
large = Image.new('RGBA', (base.width + 1100, 2048)); large.paste(base)
steps = []
for index, image in enumerate(walk + idle):
    feet = shoes(image)
    small = image.resize((round(image.width * SCALE), round(image.height * SCALE)), Image.LANCZOS)
    if across + small.width + 10 > large.width: across, down, tallest = base.width + 10, down + tallest + 10, 0
    large.paste(small, (across, down)); plan[f'robber{index}'] = [across, down, small.width, small.height]
    foot = (feet[-1] if index % 4 < 2 else feet[0]) if index < 8 else sum((feet[0], feet[-1])) / 2
    steps.append([round(foot * SCALE, 1), round(feet[0] * SCALE, 1)])
    across += small.width + 10; tallest = max(tallest, small.height)
plan['steps'] = steps
large.crop((0, 0, large.width, max(base.height, down + tallest + 10))).save('public/paint/living.webp', quality=88, method=6)
json.dump(plan, open('src/life/art.json', 'w'))
idle[0].save('public/paint/robber.webp', quality=88, method=6)
strip = Image.new('RGBA', (1536, 1024))
for index, image in enumerate(idle):
    feet = shoes(image); strip.paste(image, (round(192 + 384 * (index % 4) - (feet[0] + feet[-1]) / 2), 500 + 512 * (index // 4) - image.height))
strip.save('public/paint/walk/robber.webp', quality=88, method=6)
back = Image.new('RGBA', large.size, (150, 110, 180, 255)); back.alpha_composite(large); back.convert('RGB').save(f'{sys.argv[1]}/robbers.jpg', quality=85)
print(steps, large.size, down + tallest)
