import json, sys
import numpy as np
from PIL import Image, ImageDraw

KINDS = ['any', 'brick', 'grain', 'lumber', 'ore', 'wool']
TALL = 236
INK = (46, 22, 92)

def digit(n, crop=None):
    image = Image.open(f'public/paint/number-{n}.webp').convert('RGBA')
    if crop: image = image.crop((0, 0, round(image.width * crop), image.height))
    cover = np.asarray(image)[..., 3]
    light = np.asarray(image.convert('L'))
    mask = np.where(light > 150, cover, 0).astype(np.uint8)
    rows, cols = np.flatnonzero(mask.max(1) > 90), np.flatnonzero(mask.max(0) > 90)
    return Image.fromarray(mask[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1])

def label(ratio, high):
    left, one = digit(ratio), digit(12, 0.42)
    left, one = [glyph.resize((round(glyph.width * high / glyph.height), high), Image.LANCZOS) for glyph in (left, one)]
    gap = round(high * 0.42)
    page = Image.new('L', (left.width + gap + one.width, high))
    page.paste(left, (0, 0)); page.paste(one, (left.width + gap, 0))
    pen = ImageDraw.Draw(page)
    r = high * 0.085
    for y in (0.36, 0.72): pen.ellipse((left.width + gap / 2 - r, high * y - r, left.width + gap / 2 + r, high * y + r), fill=255)
    return page

sheet = Image.open('public/paint/living.webp').convert('RGBA')
plan = json.load(open('src/life/art.json'))
floor = max(box[1] + box[3] for name, box in plan.items() if isinstance(box, list) and len(box) == 4 and not name.startswith('quay')) + 10
large = Image.new('RGBA', (sheet.width, floor + TALL + 10))
large.paste(sheet.crop((0, 0, sheet.width, floor)))
across = 10
for kind in KINDS:
    boat = Image.open(f'public/paint/boat-{kind}.webp').convert('RGBA')
    mark = label(3 if kind == 'any' else 2, 112 if kind == 'any' else 84)
    ink = Image.new('RGBA', mark.size, INK + (0,)); ink.putalpha(mark)
    ink = ink.rotate(3, expand=True, resample=Image.BICUBIC)
    boat.alpha_composite(ink, (round((256 if kind == 'any' else 270) - ink.width / 2), 160 if kind == 'any' else 64))
    small = boat.resize((round(boat.width * TALL / boat.height), TALL), Image.LANCZOS)
    large.paste(small, (across, floor)); plan[f'quay-{kind}'] = [across, floor, small.width, small.height]
    across += small.width + 10
large.save('public/paint/living.webp', quality=88, method=6)
json.dump(plan, open('src/life/art.json', 'w'))
back = Image.new('RGBA', (across, TALL), (70, 100, 190, 255)); back.alpha_composite(large.crop((0, floor, across, floor + TALL)))
back.convert('RGB').save(sys.argv[1])
print(large.size, across)
