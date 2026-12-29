import json, struct, sys
import numpy as np

def pack(out, grid, order, coats, poses, paints, **extra):
    span = max(np.abs(at).max() for at, _ in poses) * 1.001
    meta = {'points': len(grid), 'order': len(order), 'poses': len(poses), 'span': float(span), 'paints': paints, **extra}
    text = json.dumps(meta).encode(); text += b' ' * (-(len(text) + 4) % 4)
    with open(out, 'wb') as f:
        f.write(struct.pack('<I', len(text))); f.write(text)
        f.write((grid * 8000).round().astype('<i2').tobytes())
        f.write(order.astype('<u2').tobytes()); f.write(b'\0' * (-(len(order) * 2) % 4))
        for at, _ in poses: f.write((at / span * 32767).round().astype('<i2').tobytes()); f.write(b'\0' * (-(len(grid) * 6) % 4))
        f.write(coats.astype('u1').tobytes())
        for _, n in poses: f.write((n * 127).round().astype('i1').tobytes())
    if '--look' in sys.argv: np.savez(out + '.npz', points=np.array([at for at, _ in poses]), normals=np.array([n for _, n in poses]), order=order, coats=coats)
