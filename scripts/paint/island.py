import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
plates, sheets, out = sys.argv[1], sys.argv[2], 'public/paint'
points = json.load(open(sys.argv[3]))
os.makedirs(out, exist_ok=True)
book = json.load(open(f'{out}/book.json'))
base = Image.open(f'{sheets}/base.png').convert('RGB')
base.save(f'{out}/island.webp', quality=92, method=6)
mask = Image.new('L', base.size, 0)
draw = ImageDraw.Draw(mask)
for corners in points: draw.polygon([tuple(p) for p in corners], fill=255)
mask = mask.filter(ImageFilter.MaxFilter(5))
for name, plate in (('wheat', 'p-wheat'), ('pasture', 'p-pasture'), ('forest', 'p-forest'), ('clay', 'p-clay'), ('ore', 'p-ore'), ('down', None)):
    im = (Image.open(f'{plates}/{plate}.png').convert('RGB') if plate else base).resize(base.size)
    im.putalpha(mask); im.save(f'{out}/land-{name}.webp', quality=90, method=6)
seats = ['coral', 'blue', 'amber', 'ivory']
SHEETS = {
    'numbers': (2, 5, [f'number-{n}' for n in (2, 3, 4, 5, 6, 8, 9, 10, 11, 12)], 260),
    'giant': (1, 1, ['giant'], 900),
    'signs': (2, 3, ['tag', 'slate', 'pennant-coral', 'pennant-blue', 'pennant-amber', 'pennant-ivory'], 700),
    'houses': (2, 2, [f'house-{s}' for s in seats], 460),
    'towns': (2, 2, [f'town-{s}' for s in seats], 560),
    'strips': (4, 1, [f'road-{s}' for s in seats], 1024),
    'dice': (2, 3, [f'die-{n}' for n in range(1, 7)], 240),
    'folk4': (1, 4, [f'neighbour-{s}' for s in seats], 900),
    'boats': (2, 3, ['boat-any', 'boat-grain', 'boat-wool', 'boat-lumber', 'boat-brick', 'boat-ore'], 480),
}
def bands(line, count):
    size = len(line); smooth = np.convolve(line, np.ones(9), 'same'); cuts = [0]
    for k in range(1, count):
        mid = size * k // count; reach = size // (count * 3)
        window = smooth[mid - reach:mid + reach]; low = np.flatnonzero(window == window.min())
        cuts.append(mid - reach + int(low[len(low) // 2]))
    return list(zip(cuts, cuts[1:] + [size]))
for sheet, (rows, cols, names, most) in SHEETS.items():
    im = Image.open(f'{sheets}/{sheet}.png').convert('RGBA'); solid = np.asarray(im)[:, :, 3] > 90; names = iter(names)
    ys = np.flatnonzero(solid.sum(1) > 3); xs = np.flatnonzero(solid.sum(0) > 3); y0, x0 = int(ys[0]), int(xs[0])
    for top, bottom in bands(solid[ys[0]:ys[-1] + 1].sum(1), rows):
        row = solid[y0 + top:y0 + bottom]; xs = np.flatnonzero(row.sum(0) > 2); left = int(xs[0])
        for a, b in bands(row[:, xs[0]:xs[-1] + 1].sum(0), cols):
            cell = row[:, left + a:left + b]; yy = np.flatnonzero(cell.sum(1) > 2); xx = np.flatnonzero(cell.sum(0) > 2)
            piece = im.crop((left + a + int(xx[0]) - 1, y0 + top + int(yy[0]) - 1, left + a + int(xx[-1]) + 2, y0 + top + int(yy[-1]) + 2))
            piece.thumbnail((most, most), Image.LANCZOS); name = next(names); piece.save(f'{out}/{name}.webp', quality=92, method=6)
            book[name] = {'aspect': round(piece.width / piece.height, 4), 'cut': True} if isinstance(next(iter(book.values())), dict) else round(piece.width / piece.height, 4)
json.dump(book, open(f'{out}/book.json', 'w'))
