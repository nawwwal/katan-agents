import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

proof = sys.argv[1]
WIDE, HIGH = 1536, 1024
labels = np.asarray(Image.open('public/paint/field-map.png').convert('L').resize((WIDE, HIGH), 0))

def patch(name, empty, mask):
    for suffix, scale in (('@2', 2), ('', 1)):
        art = Image.open(f'public/paint/{name}{suffix}.webp').convert('RGB')
        fresh = Image.open(f'art/plates/life/{empty}.webp').resize(art.size, Image.LANCZOS)
        hold = Image.fromarray((mask * 255).astype(np.uint8)).resize(art.size, Image.BICUBIC)
        Image.composite(fresh, art, hold).save(f'public/paint/{name}{suffix}.webp', quality=84, method=6)

BOXES = [(586, 166, 638, 204), (846, 166, 900, 204), (1050, 192, 1092, 222), (452, 246, 510, 286), (700, 272, 756, 312), (936, 282, 984, 318), (1144, 266, 1200, 304), (354, 362, 411, 402), (590, 372, 643, 408), (830, 372, 884, 408), (1046, 380, 1102, 418), (1296, 368, 1350, 406), (436, 490, 497, 532), (688, 482, 740, 518), (948, 490, 1007, 531), (1208, 498, 1268, 538), (548, 612, 611, 656), (808, 597, 871, 642), (1088, 627, 1156, 678)]
digs, mask = {}, np.zeros((HIGH, WIDE), np.float32)
for left, top, right, foot in BOXES:
    inside = labels[top:foot, left:right]
    field = int(np.bincount(inside[inside > 0]).argmax())
    mask[top - 5:foot + 6, left - 6:right + 8] = 1
    digs[str(field - 1)] = [round(right - (right - left) * 0.29), foot - 1, round((right - left) / 58, 2)]
soft = nd.gaussian_filter(mask, 3)
patch('land-clay', 'clay-empty', soft)

mask = np.zeros((HIGH, WIDE), np.float32)
for left, top, right, foot in ((104, 206, 208, 290), (266, 142, 334, 196), (1388, 176, 1498, 262), (1244, 664, 1322, 752), (1304, 650, 1376, 716)): mask[top:foot, left:right] = 1
patch('island', 'isle-empty', nd.gaussian_filter(mask, 4))
json.dump(digs, open('src/life/digs.json', 'w'))
print(len(digs), digs)
a = Image.open('public/paint/land-clay.webp').convert('RGB'); b = Image.open('public/paint/island.webp').convert('RGB')
view = Image.new('RGB', (WIDE, HIGH * 2)); view.paste(a, (0, 0)); view.paste(b, (0, HIGH)); view.save(f'{proof}/props-proof.jpg', quality=88)
