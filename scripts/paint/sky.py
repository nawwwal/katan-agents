import json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
plan = json.load(open('src/drive/road.json'))
x, y, w, h = plan['far']
sea = np.asarray(Image.open('public/paint/drive/sea.webp').convert('RGB'))[..., 0]
high, wide = sea.shape
CREST = [(-200, 200), (536, 200), (548, 112), (640, 104), (664, 74), (752, 50), (884, 42), (900, 62), (984, 66), (1060, 88), (1150, 116), (1172, 200), (2000, 200), (2000, -400), (-200, -400)]
page = Image.new('L', (wide * 4, high * 4))
ImageDraw.Draw(page).polygon([((px / 1536 - x) / w * wide * 4, (py / 1024 - y) / h * high * 4) for px, py in CREST], fill=255)
sky = np.asarray(page.resize((wide, high), Image.LANCZOS)).astype(np.float32)
sky = nd.gaussian_filter(nd.grey_erosion(sky, size=(3, 3)), 2)
Image.fromarray(np.dstack([sea, sky.clip(0, 255).astype('uint8'), np.zeros_like(sea)])).save('public/paint/drive/sea.webp', quality=92)
