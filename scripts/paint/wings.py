import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

WING, FOLD, K = 256, 48, 1.5
wide = np.asarray(Image.open('art/plates/island/wide.webp').convert('RGB')).astype(float)
island = np.asarray(Image.open('public/paint/island@2.webp').convert('RGB').resize((2304, 1536), Image.LANCZOS)).astype(float)
w, f = round(WING * K), round(FOLD * K)
inner = wide.shape[1] - 2 * w
assert inner == 2304, wide.shape

def drift(side):
    ours = island[:, :f] if side == 'left' else island[:, -f:]
    theirs = wide[:, w:w + f] if side == 'left' else wide[:, -w - f:-w]
    blur = lambda x: nd.gaussian_filter(x, (60, 0, 0)).mean(1, keepdims=True)
    print(side, 'difference', np.abs(ours - theirs).mean())
    return blur(ours) - blur(theirs)

sides = []
for side in ('left', 'right'):
    part = (wide[:, :w + f] if side == 'left' else wide[:, -w - f:]).copy()
    ramp = np.linspace(0, 1, w + f) ** 1.5
    if side == 'right': ramp = ramp[::-1]
    part += drift(side) * ramp[None, :, None]
    alpha = np.ones(w + f)
    alpha[-f:] = np.linspace(1, 0, f)
    if side == 'right': alpha = alpha[::-1]
    sides.append(np.dstack([np.clip(part, 0, 255), np.broadcast_to(alpha * 255, part.shape[:2])]))
Image.fromarray(np.hstack(sides).round().astype(np.uint8), 'RGBA').save('public/paint/island-wings.webp', quality=84, method=6)
