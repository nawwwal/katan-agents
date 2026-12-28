import numpy as np
from PIL import Image
from scipy import ndimage as nd

def boxes(name):
    sheet = Image.open(f'art/plates/play/{name}.webp').convert('RGBA')
    pixels = np.asarray(sheet).copy()
    pixels[pixels[..., 3] < 10] = 0
    names, _ = nd.label(nd.binary_dilation(pixels[..., 3] > 200, iterations=6 if name != 'raise' else 26))
    found = [part for index, part in enumerate(nd.find_objects(names), 1) if (names[part] == index).sum() > 3000]
    return Image.fromarray(pixels), found

def cut(sheet, part):
    piece = sheet.crop((part[1].start, part[0].start, part[1].stop, part[0].stop))
    return piece.crop(piece.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())

SEATS = ('coral', 'blue', 'amber', 'ivory')
sheet, found = boxes('bloom')
page = Image.new('RGBA', (4 * 132, 4 * 72))
for index, part in enumerate(sorted(found, key=lambda part: (part[0].stop // 245, part[1].start))):
    piece = cut(sheet, part)
    piece.thumbnail((128, 68), Image.LANCZOS)
    page.paste(piece, ((index % 4) * 132 + (132 - piece.width) // 2, (index // 4) * 72 + 70 - piece.height))
page.save('public/paint/bloom.webp', quality=90, method=6)

sheet, found = boxes('cloth')
for name, part in zip(('plain', *SEATS), sorted(found, key=lambda part: part[0].start)):
    piece = cut(sheet, part)
    piece.resize((960, round(piece.height * 960 / piece.width)), Image.LANCZOS).save(f'public/paint/cloth-{name}.webp', quality=88, method=6)

sheet, found = boxes('raise')
for name, part in zip(('house', 'town'), sorted(found, key=lambda part: part[1].start)):
    piece = cut(sheet, part)
    piece.thumbnail((500, 560), Image.LANCZOS)
    piece.save(f'public/paint/frame-{name}.webp', quality=88, method=6)
    print(name, piece.size)
