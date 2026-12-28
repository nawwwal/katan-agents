import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

proof = sys.argv[1]
WIDE, HIGH = 1536, 1024
grid = np.asarray(Image.open('public/paint/field-map.png').convert('L'))
art = np.asarray(Image.open('art/plates/life/pasture-flock.webp').convert('RGB')).astype(np.float32)
fields = nd.binary_opening(np.abs(art - art[4, 4]).max(2) > 14, iterations=2)
base = np.asarray(Image.open('public/paint/island@2.webp').convert('RGB')).astype(np.float32)

hi, lo = art.max(2), art.min(2)
wool = (lo > 112) & (hi > 170) & (hi - lo < 105)
dark = (hi < 104)
inside = nd.binary_erosion(fields, iterations=9)
seed = nd.binary_opening(wool & inside, iterations=3)
near = nd.binary_dilation(seed, iterations=34)
flock = nd.binary_dilation(seed | (dark & near & inside), iterations=12)
flock = nd.binary_closing(flock, iterations=8) & nd.binary_dilation(fields, iterations=2)
labels, count = nd.label(flock)
soft = nd.gaussian_filter(nd.binary_dilation(flock, iterations=4).astype(np.float32), 4)[..., None]
grass = (fields & ~nd.binary_dilation(flock, iterations=6)).astype(np.float32)
def local(image):
    weight = nd.gaussian_filter(grass, 26) + 1e-4
    return np.stack([nd.gaussian_filter(image[..., c] * grass, 26) / weight for c in range(3)], 2)
patch = np.clip(base - local(base) + local(art), 0, 255)
clean = (art * (1 - soft) + patch * soft).clip(0, 255).astype(np.uint8)
large = Image.fromarray(clean)
large.save('public/paint/land-pasture@2.webp', quality=82, method=6)
large.resize((WIDE, HIGH), Image.LANCZOS).save('public/paint/land-pasture.webp', quality=82, method=6)

plate = np.asarray(Image.open('public/paint/island@2.webp').convert('RGB').resize((WIDE, HIGH), Image.LANCZOS)).astype(np.float32)
hue = np.asarray(Image.fromarray(plate.astype(np.uint8)).convert('HSV')).astype(np.float32)
yy, xx = np.mgrid[0:HIGH, 0:WIDE].astype(np.float32)
land = fields[::2, ::2]
red, green, blue = plate[..., 0], plate[..., 1], plate[..., 2]
bed = (yy > 778) & (xx > 0) & (xx < 1420)
bright = plate.mean(2)
leaf = (bright < 96) & (blue < 132) & (yy > 74) & (yy < 772) & ~land
hull = nd.binary_fill_holes(nd.binary_closing(land, iterations=26) | nd.binary_dilation(land, iterations=34))
leaf &= hull & (xx > 66) & (xx < 1432)
leaf = nd.binary_opening(leaf, iterations=1)
leaf = nd.binary_closing(leaf, iterations=3)
names, total = nd.label(leaf)
sizes = nd.sum(leaf, names, range(1, total + 1))
sway = np.zeros((HIGH, WIDE), np.float32)
for index, size in enumerate(sizes, 1):
    if size < 60: continue
    ys, xs = np.nonzero(names == index)
    left, right = xs.min(), xs.max()
    foot = np.zeros(right - left + 1)
    np.maximum.at(foot, xs - left, ys)
    foot = nd.maximum_filter1d(foot, 25)
    rise = np.clip((foot[xs - left] - ys) / 42.0, 0, 1)
    sway[ys, xs] = rise
tuft = ((yy > 730) & (((xx > 88) & (xx < 262) & (yy < 790)) | ((xx > 1392) & (yy > 760)))) & (hue[..., 0] < 45) & (hue[..., 1] > 110)
tuft = nd.binary_closing(tuft, iterations=4)
ground = np.where(xx < 700, 792, 1024)
sway = np.where(tuft, np.clip((ground - yy) / 120, 0, 0.8), sway)
near = nd.distance_transform_edt(sway <= 0.02, return_indices=True)
spread, (iy, ix) = near
wide = np.where(spread < 14, sway[iy, ix] * (1 - spread / 14), 0)
sway = nd.gaussian_filter(np.maximum(sway, wide), 2.2)
truck = (yy > 782) | ((xx < 104) & (yy > 652))
sway[truck & ~tuft] = 0
wet = (blue > red * 1.12) & (blue > 108) | ((xx < 330) & (yy > 112) & (yy < 640) & (red > 150))
isle = nd.binary_dilation(hull, iterations=2)
wet &= ~isle & (yy > 104) & ~truck & (bright < 236)
wet = nd.binary_opening(nd.binary_closing(wet, iterations=2), iterations=3)
wet = nd.gaussian_filter(wet.astype(np.float32), 2)
small = Image.fromarray(grid).resize((WIDE, HIGH), 0)
labels = np.asarray(small)
inner = np.zeros((HIGH, WIDE), np.float32)
sky = (yy < 60) & (bright > 100) | (yy >= 60) & (yy < 104) & (red > blue * 1.02) & (bright > 120)
sky = nd.binary_opening(nd.binary_closing(sky, iterations=2), iterations=2) & (np.hypot(xx - 57, yy - 108) > 60)
sky = nd.binary_erosion(sky, iterations=2, border_value=1)
for value in range(1, 20): inner = np.maximum(inner, np.clip(nd.distance_transform_edt(labels == value) / 16, 0, 1))
shore = nd.gaussian_filter((hull & (yy < 800)).astype(np.float32), 3)
inner = np.maximum(inner, nd.gaussian_filter(sky.astype(np.float32), 1.5) * (yy < 108) * (labels == 0))
stack = np.stack([sway, np.clip(0.5 + wet * 0.5 - shore * 0.5, 0, 1), inner], 2)
Image.fromarray((stack * 255).clip(0, 255).astype(np.uint8)).resize((768, 512), Image.LANCZOS).save('public/paint/life-map.webp', quality=88, method=6)

GAP = 10
page, plan, down = Image.new('RGBA', (560, 1800)), {}, GAP
def shelf(pieces):
    global down
    across, tallest = GAP, 0
    for name, piece in pieces:
        if across + piece.width + GAP > page.width: down += tallest + GAP; across, tallest = GAP, 0
        page.paste(piece, (across, down)); plan[name] = [across, down, piece.width, piece.height]
        across += piece.width + GAP; tallest = max(tallest, piece.height)
    down += tallest + GAP
def cut(sheet, box, scale, lone=False):
    piece = sheet.crop(box); left, top, right, foot = piece.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    piece = piece.crop((left, top, right, foot))
    if lone:
        dots = np.asarray(piece).copy(); names, many = nd.label(dots[..., 3] > 30)
        keep = nd.binary_dilation(names == 1 + np.argmax(nd.sum(names > 0, names, range(1, many + 1))), iterations=2)
        dots[~keep] = 0; piece = Image.fromarray(dots)
    return piece.resize((round(piece.width * scale), round(piece.height * scale)), Image.LANCZOS), (box[0] + left, box[1] + top)
kit = Image.open('art/plates/life/sheep.webp').convert('RGBA')
shelf([(name, cut(kit, box, 0.29)[0]) for name, box in {'body': (90, 10, 912, 600), 'tail': (916, 160, 1010, 350), 'head': (1090, 130, 1480, 490), 'fore': (370, 625, 520, 990), 'hind': (1000, 595, 1190, 990)}.items()])
gulls = Image.open('art/plates/life/gulls.webp').convert('RGBA')
beaks, found = [(243, 515), (533, 518), (856, 499), (1224, 506), (1499, 515)], []
edges = [0, 280, 566, 1010, 1272, 1536]
for index, (x, y) in enumerate(beaks):
    piece, (left, top) = cut(gulls, (edges[index], 0, edges[index + 1], 1024), 0.36)
    found.append((f'gull{index}', piece)); plan[f'beak{index}'] = [round((x - left) * 0.36, 1), round((y - top) * 0.36, 1)]
shelf(found)
sky = Image.open('art/plates/life/clouds.webp').convert('RGBA')
for index, box in enumerate(((0, 0, 900, 512), (900, 0, 1536, 512), (0, 512, 772, 1024), (772, 512, 1536, 1024))): shelf([(f'cloud{index}', cut(sky, box, 0.62)[0])])
props = Image.open('art/plates/life/pieces.webp').convert('RGBA')
clear = np.asarray(props).copy(); clear[clear[..., 3] < 12] = 0; props = Image.fromarray(clear)
shelf([(name, cut(props, box, scale, True)[0]) for name, box, scale in (('bucket', (20, 205, 245, 430), 0.3), ('stick', (285, 125, 540, 415), 0.3), ('boom', (518, 75, 1008, 404), 0.3), ('digger', (1034, 126, 1512, 460), 0.3))])
shelf([(f'boat{index}', cut(props, box, 0.34)[0]) for index, box in enumerate(((48, 432, 492, 964), (580, 460, 1000, 964), (1084, 525, 1484, 962)))])
giant = Image.open('art/plates/life/giant.webp').convert('RGBA')
staff = giant.crop((0, round(giant.height * 0.29), round(giant.width * 0.12), giant.height)).rotate(-82.6, expand=True, resample=Image.BICUBIC)
box = staff.getchannel('A').point(lambda v: 255 if v > 200 else 0).getbbox()
staff = staff.crop((box[0], (box[1] + box[3]) // 2 - 13 * giant.height // 700, box[2], (box[1] + box[3]) // 2 + 13 * giant.height // 700))
shelf([('chalk', staff.resize((400, 20), Image.LANCZOS))])
page.crop((0, 0, page.width, down)).save('public/paint/living.webp', quality=88, method=6)
plan['page'] = [page.width, down]
json.dump(plan, open('src/life/art.json', 'w'))
view = Image.new('RGB', (1536 * 2, 1024))
view.paste(large.resize((1536, 1024)), (0, 0)); view.paste(Image.fromarray((stack * 255).clip(0, 255).astype(np.uint8)), (1536, 0))
view.resize((2048, 683)).save(f'{proof}/life-proof.jpg', quality=88)
back = Image.new('RGBA', page.size, (60, 90, 150, 255)); back.alpha_composite(page); back.crop((0, 0, page.width, down)).convert('RGB').save(f'{proof}/atlas.jpg')
print(plan)
