import colorsys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

NAMES = (('baker', 'fisher', 'gardener', 'postie'), ('florist', 'teacher', 'farmer', 'student'))
DYES = {
    'coral': ((92, 12, 62), (196, 28, 62), (244, 62, 70), (255, 148, 112)),
    'blue': ((26, 22, 112), (28, 58, 190), (40, 104, 236), (120, 178, 252)),
    'amber': ((150, 72, 48), (236, 148, 24), (255, 194, 34), (255, 232, 118)),
    'ivory': ((122, 100, 172), (214, 188, 210), (252, 238, 216), (255, 250, 234)),
}
HIGH = 460

def garment(pixels):
    rgb = pixels[..., :3].astype(float) / 255
    high, low = rgb.max(-1), rgb.min(-1)
    spread = high - low + 1e-6
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.where(high == b, 240 + 60 * (r - g) / spread, np.where(high == g, 120 + 60 * (b - r) / spread, 60 * (g - b) / spread % 360))
    sat = spread / (high + 1e-6)
    near = np.clip(1 - np.maximum(0, np.abs(hue - 226) - 26) / 16, 0, 1) * np.clip((sat - 0.28) / 0.22, 0, 1) * np.clip((high - 0.1) / 0.12, 0, 1)
    near[:int(len(near) * 0.36)] = 0
    names, _ = nd.label(near > 0.35)
    sizes = np.bincount(names.ravel())
    sizes[0] = 0
    body = nd.binary_dilation(sizes[names] > 260, iterations=2)
    inside = nd.binary_closing(np.pad(body, 14), iterations=11)[14:-14, 14:-14]
    skin = (np.abs((hue + 180) % 360 - 180 - 26) < 24) & (sat > 0.5)
    pale = (sat < 0.5) & (high < 0.86) & (high > 0.2) & ~skin
    edge = np.zeros_like(body)
    edge[:, :round(body.shape[1] * 0.42)] = True
    patch = inside & pale & edge & (nd.gaussian_filter(body.astype(float), 7) > 0.3)
    return nd.gaussian_filter(np.maximum(near * body, patch), 0.6), rgb

def dyed(pixels, dye):
    cover, rgb = garment(pixels)
    light = rgb @ (0.25, 0.45, 0.3)
    chosen = light[cover > 0.6]
    low, high = np.percentile(chosen, (4, 97))
    t = np.clip((light - low) / (high - low), 0, 1) ** (0.62 if dye in ('amber', 'ivory') else 0.85)
    stops = np.array(DYES[dye], float) / 255
    out = np.stack([np.interp(t, (0, 0.38, 0.72, 1), stops[:, c]) for c in range(3)], -1)
    done = pixels.copy()
    done[..., :3] = np.clip((rgb * (1 - cover[..., None]) + out * cover[..., None]) * 255, 0, 255)
    return done

for number, names in enumerate(NAMES, 1):
    sheet = np.asarray(Image.open(f'art/plates/cast/sheet-{number}.webp').convert('RGBA')).copy()
    sheet[sheet[..., 3] < 12] = 0
    marks, _ = nd.label(nd.binary_dilation(sheet[..., 3] > 160, iterations=2))
    parts = [part for i, part in enumerate(nd.find_objects(marks), 1) if (marks[part] == i).sum() > 20000]
    solid = (sheet[..., 3] > 160).sum(0)
    split = []
    for part in parts:
        left, right = part[1].start, part[1].stop
        if right - left < 560:
            split.append(part)
            continue
        middle = (left + right) // 2
        seam = middle - 90 + int(np.argmin(solid[middle - 90:middle + 90]))
        split += [(part[0], slice(left, seam)), (part[0], slice(seam, right))]
    parts = sorted(split, key=lambda part: part[1].start)
    parts = [(slice(rows[0], rows[-1] + 1), part[1]) for part in parts for rows in [np.flatnonzero((sheet[:, part[1], 3] > 60).any(1))]]
    for name, part in zip(names, parts, strict=True):
        piece = sheet[part].copy()
        marks, _ = nd.label(piece[..., 3] > 60)
        sizes = np.bincount(marks.ravel())
        sizes[0] = 0
        piece[~nd.binary_dilation(marks == sizes.argmax(), iterations=3)] = 0
        whole = Image.fromarray(piece)
        whole = whole.crop(whole.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())
        piece = np.asarray(whole.resize((round(whole.width * HIGH / whole.height), HIGH), Image.LANCZOS))
        for dye in DYES:
            image = Image.fromarray(dyed(piece, dye))
            image.save(f'public/paint/cast/{name}-{dye}.webp', quality=86, method=4)
