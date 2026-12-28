#!/usr/bin/env python3
"""Usage: match.py compare <view> <capture> | match.py stack <view> <layer, bottom first> ... [--fix FOLDER] | match.py test

A view is a name in art/reference/drawn (lane, island) or a path to its JSON:
    {"target": picture, "lines": {name: [[x, y], ...]}, "areas": {name: [[x, y], ...]}}
Every picture has to be the size of its target. Pictures and report.json go to outputs/match/<view>.

A straight edge only shows the part of a shift that is square to it, curves and corners show all of it.
Shift is read at the middle of the frame. A layer is only measured where nothing above covers it.
"""
import argparse
import json
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
VIEWS = ROOT / "art/reference/drawn"
OUT = ROOT / "outputs/match"
TILE = 48
REACH = 64
HALF = 10
WITHIN = 2.0


def lab(rgb):
    c = rgb.astype(float) / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    xyz = c @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]]) / [0.95047, 1, 1.08883]
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def sample(image, x, y):
    high, wide = image.shape[:2]
    x, y = np.clip(x, 0, wide - 1.001), np.clip(y, 0, high - 1.001)
    i, j = x.astype(int), y.astype(int)
    u, v = (x - i)[..., None], (y - j)[..., None]
    return (image[j, i] * (1 - u) + image[j, i + 1] * u) * (1 - v) + (image[j + 1, i] * (1 - u) + image[j + 1, i + 1] * u) * v


def peak(before, at, after):
    bend = before - 2 * at + after
    return 0.0 if bend >= 0 else float(np.clip(0.5 * (before - after) / bend, -0.5, 0.5))


def view_of(name):
    path = Path(name) if name.endswith(".json") else VIEWS / f"{name}.json"
    view = json.loads(path.read_text())
    target = Image.open(path.parent / view["target"]).convert("RGB")
    return path.stem, view, np.asarray(target)


def sized(path, target, mode):
    image = Image.open(path)
    high, wide = target.shape[:2]
    if image.size != (wide, high):
        sys.exit(f"{path} is {image.width}x{image.height}, the target is {wide}x{high}")
    return np.asarray(image.convert(mode))


def seek(piece, w, ground):
    """Score of every place the masked piece could sit in the ground, 1 for a perfect match, judged on the part inside the frame."""
    high, wide = ground.shape[:2]
    rows, columns = high - piece.shape[0] + 1, wide - piece.shape[1] + 1
    w = w.astype(float)
    t = (piece - (piece * w[..., None]).sum((0, 1)) / w.sum()) * w[..., None]
    real = ~np.isnan(ground[..., 0])
    ground = np.where(real[..., None], ground - np.nanmean(ground, (0, 1)), 0)
    wave = lambda a: np.fft.rfft2(a, (high, wide), axes=(0, 1))
    back = lambda a: np.fft.irfft2(a, (high, wide), axes=(0, 1))[:rows, :columns]
    there, inside, ft, fw = wave(ground), wave(real.astype(float)), np.conj(wave(t)), np.conj(wave(w))
    shared = back(inside * fw)
    count = np.maximum(shared, 1)
    own, other = back(inside[..., None] * ft), back(there * fw[..., None])
    top = back((there * ft).sum(-1)) - (own * other).sum(-1) / count
    mine = back(inside * np.conj(wave((t ** 2).sum(-1)))) - (own ** 2).sum(-1) / count
    theirs = back(wave((ground ** 2).sum(-1)) * fw) - (other ** 2).sum(-1) / count
    mine = np.maximum(mine, (t ** 2).sum() * 0.05)
    score = top / np.sqrt(mine * np.maximum(theirs, mine * 0.05))
    score[shared < w.sum() * 0.75] = -1
    return score


def edge(target, capture, points, reach=REACH):
    """Where the capture's edge lies: found as a whole first, then square to the line every 6 px of it."""
    high, wide = target.shape[:2]
    points = np.array(points, float)
    spots, normals = [], []
    for a, b in zip(points[:-1], points[1:]):
        long = np.hypot(*(b - a))
        way = (b - a) / long
        for t in np.arange(min(3, long / 2), long, 6):
            spots.append(a + way * t)
            normals.append((-way[1], way[0]))
    spots, normals = np.array(spots), np.array(normals)
    ways = np.stack([normals[:, 1], -normals[:, 0]], -1)

    band = Image.new("L", (wide, high))
    ImageDraw.Draw(band).line([tuple(p) for p in points], fill=1, width=2 * HALF + 1, joint="curve")
    band = np.asarray(band) > 0
    down, across = np.flatnonzero(band.any(1)), np.flatnonzero(band.any(0))
    y0, y1, x0, x1 = down[0], down[-1] + 1, across[0], across[-1] + 1
    ground = np.full((y1 - y0 + 2 * reach, x1 - x0 + 2 * reach, 3), np.nan)
    top, left = max(0, y0 - reach), max(0, x0 - reach)
    part = capture[top:y1 + reach, left:x1 + reach]
    ground[top - y0 + reach:, left - x0 + reach:][:part.shape[0], :part.shape[1]] = part
    score = seek(target[y0:y1, x0:x1], band[y0:y1, x0:x1], ground)
    j, i = np.mgrid[-reach:reach + 1, -reach:reach + 1]
    j, i = np.unravel_index((score - 0.001 * np.hypot(i, j)).argmax(), score.shape)
    if score[j, i] < 0.4:
        return np.array([]), [], len(spots)
    rough = np.array([i - reach, j - reach], float)

    slack = HALF + 4

    def strips(image, far, shift):
        t = np.arange(-far, far + 1)
        at = spots[:, None, None] + shift + normals[:, None, None] * t[None, :, None, None] + ways[:, None, None] * np.arange(-6, 7, 2)[None, None, :, None]
        return sample(image, at[..., 0], at[..., 1]).mean(2), ((at >= 0) & (at < [wide, high])).all(-1).all(2)

    known, _ = strips(target, HALF, 0)
    seen, inside = strips(capture, slack + HALF, rough)
    known = known - known.mean(1, keepdims=True)
    power = (known ** 2).sum((1, 2))
    found, at, flat = [], [], 0
    for k in range(len(spots)):
        if power[k] < 1500:
            flat += 1
            continue
        windows = np.lib.stride_tricks.sliding_window_view(seen[k], 2 * HALF + 1, 0).transpose(0, 2, 1)
        windows = windows - windows.mean(1, keepdims=True)
        score = (windows * known[k]).sum((1, 2)) / np.sqrt(power[k] * np.maximum((windows ** 2).sum((1, 2)), power[k] * 0.05))
        score[~np.lib.stride_tricks.sliding_window_view(inside[k], 2 * HALF + 1).all(1)] = -1
        best = int(score.argmax())
        if score[best] < 0.7:
            continue
        found.append(rough @ normals[k] + best - slack + (peak(*score[best - 1:best + 2]) if 0 < best < len(score) - 1 else 0))
        at.append((spots[k], normals[k]))
    return np.array(found), at, len(spots) - flat


def slide(offsets, normals):
    """The one shift that explains offsets measured square to a line. A straight line gives only the part square to it."""
    normals, w = np.array(normals), np.ones(len(offsets))
    for _ in range(20):
        turn, size, back = np.linalg.svd(normals * w[:, None], full_matrices=False)
        keep = size > size[0] * 0.2
        shift = back[keep].T @ ((turn[:, keep].T @ (offsets * w)) / size[keep])
        w = np.sqrt(1 / np.maximum(1, np.abs(offsets - normals @ shift)))
    return shift


def drift(target, moving, mask, reach=REACH, tiles=240):
    """Shift and scale that carry the target onto the moving picture, from many small windows that vote."""
    high, wide = target.shape[:2]
    spots = []
    for y in range(0, high - TILE + 1, TILE // 2):
        for x in range(0, wide - TILE + 1, TILE // 2):
            w = mask[y:y + TILE, x:x + TILE]
            if w.mean() < 0.35:
                continue
            p = moving[y:y + TILE, x:x + TILE][w]
            spots.append((p.var(0).sum() * w.mean(), x, y))
    spots = [s for s in sorted(spots, reverse=True) if s[0] > 12][:tiles]
    size = TILE + 2 * reach
    wideness = 2 * reach + 1
    padded = np.pad(target, ((reach, reach), (reach, reach), (0, 0)), mode="constant", constant_values=np.nan)
    pairs = []
    for _, x, y in spots:
        score = seek(moving[y:y + TILE, x:x + TILE], mask[y:y + TILE, x:x + TILE], padded[y:y + size, x:x + size])
        j, i = np.unravel_index(score.argmax(), score.shape)
        if score[j, i] < 0.6:
            continue
        u = peak(*score[j, i - 1:i + 2]) if 0 < i < wideness - 1 else 0
        v = peak(*score[j - 1:j + 2, i]) if 0 < j < wideness - 1 else 0
        middle = np.array([x + TILE / 2, y + TILE / 2])
        pairs.append((middle + [i - reach + u, j - reach + v], middle))
    result = {"windows": len(spots), "agree": 0, "sure": False, "shift": [0.0, 0.0], "scale": 1.0}
    if len(pairs) < 3:
        return result
    centre = np.array([wide / 2, high / 2])
    p, q = np.array([a for a, _ in pairs]) - centre, np.array([b for _, b in pairs]) - centre

    def fit(rows):
        a, b = p[rows], q[rows]
        middle = a.mean(0)
        room = ((a - middle) ** 2).sum()
        scale = ((a - middle) * (b - b.mean(0))).sum() / room if room > 1 else 1.0
        return scale, b.mean(0) - scale * middle

    chance = np.random.default_rng(1)
    best = np.zeros(len(p), bool)
    for _ in range(600):
        scale, shift = fit(chance.choice(len(p), 2, replace=False))
        if not 0.8 < scale < 1.25:
            continue
        near = np.hypot(*(q - p * scale - shift).T) < WITHIN
        if near.sum() > best.sum():
            best = near
    if best.sum() < 3:
        return result
    for _ in range(3):
        scale, shift = fit(best)
        near = np.hypot(*(q - p * scale - shift).T) < WITHIN
        if near.sum() < 3:
            break
        best = near
    apart = float(np.sqrt(((q[best] - p[best] * scale - shift) ** 2).sum(1).mean()))
    return {"windows": len(spots), "agree": int(best.sum()), "sure": bool(best.sum() >= 6 and best.sum() >= 0.3 * len(spots)), "shift": [float(s) for s in shift], "scale": float(scale), "apart": apart}


def undone(layer, moved):
    """The layer with a measured shift and scale taken out."""
    high, wide = layer.shape[:2]
    s, (dx, dy) = moved["scale"], moved["shift"]
    matrix = (s, 0, wide / 2 * (1 - s) + dx, 0, s, high / 2 * (1 - s) + dy)
    thick = layer[..., 3:].astype(float) / 255
    bands = [Image.fromarray((layer[..., b] * thick[..., 0]).astype(np.float32)) for b in range(3)] + [Image.fromarray(thick[..., 0].astype(np.float32))]
    r, g, b, a = (np.asarray(band.transform((wide, high), Image.AFFINE, matrix, Image.BICUBIC)) for band in bands)
    a = np.clip(a, 0, 1)
    colour = np.stack([r, g, b], -1) / np.maximum(a, 1e-3)[..., None]
    return np.dstack([np.clip(colour, 0, 255), a * 255]).round().astype(np.uint8)


def stacked(layers):
    colour, cover = np.zeros(layers[0].shape[:2] + (3,)), np.zeros(layers[0].shape[:2])
    for layer in layers:
        a = layer[..., 3] / 255
        colour = layer[..., :3] * a[..., None] + colour * (1 - a[..., None])
        cover = a + cover * (1 - a)
    return colour, cover


def patches(empty, least=30):
    """Connected empty areas as (pixels, x0, y0, x1, y1), largest first."""
    boxes, parent, above = [], [], []

    def root(k):
        while parent[k] != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k

    for y, row in enumerate(empty):
        steps = np.flatnonzero(np.diff(np.concatenate([[0], row.astype(np.int8), [0]])))
        runs = []
        for x0, x1 in zip(steps[::2].tolist(), steps[1::2].tolist()):
            touching = {root(k) for a, b, k in above if a < x1 and b > x0}
            here = min(touching) if touching else len(parent)
            if not touching:
                parent.append(here)
                boxes.append([0, x0, y, x1, y + 1])
            for other in touching - {here}:
                parent[other] = here
                m, n = boxes[here], boxes[other]
                boxes[here] = [m[0] + n[0], min(m[1], n[1]), min(m[2], n[2]), max(m[3], n[3]), max(m[4], n[4])]
            m = boxes[here]
            boxes[here] = [m[0] + x1 - x0, min(m[1], x0), min(m[2], y), max(m[3], x1), y + 1]
            runs.append((x0, x1, here))
        above = runs
    return sorted((tuple(boxes[k]) for k in range(len(parent)) if parent[k] == k and boxes[k][0] >= least), reverse=True)


def hexed(rgb):
    return "#%02x%02x%02x" % tuple(int(round(v)) for v in rgb)


def compare(name, view, target, capture, out, say=print):
    out.mkdir(parents=True, exist_ok=True)
    high, wide = target.shape[:2]
    aim, got = lab(target), lab(capture)
    report = {"view": name, "whole": drift(aim, got, np.ones((high, wide), bool)), "lines": {}, "areas": {}}
    whole = report["whole"]
    say(f"whole picture: {told(whole)}")
    blend = Image.fromarray(((target.astype(int) + capture) // 2).astype(np.uint8))
    draw = ImageDraw.Draw(blend)
    say(f"\n{'edge':<20}{'across':>9}{'down':>9}{'% wide':>8}{'worst 10%':>11}{'found':>7}")
    for line, points in view["lines"].items():
        found, at, asked = edge(aim, got, points)
        draw.line([tuple(p) for p in points], fill=(0, 255, 255), width=1)
        for off, (spot, normal) in zip(found, at):
            x, y = spot + normal * off
            draw.rectangle((x - 1, y - 1, x + 1, y + 1), fill=(255, 0, 160))
        share = len(found) / asked if asked else 0
        if share < 0.2:
            report["lines"][line] = {"found": share}
            say(f"{line:<20}{'lost':>9}{share:>35.0%}")
            continue
        x, y = slide(found, [n for _, n in at])
        percent, worst = float(np.hypot(x, y)) / wide * 100, float(np.percentile(np.abs(found), 90))
        report["lines"][line] = {"across": float(x), "down": float(y), "percent": percent, "worst": worst, "found": share}
        say(f"{line:<20}{x:>+7.1f}px{y:>+7.1f}px{percent:>8.2f}{worst:>9.1f}px{share:>7.0%}")
    say(f"\n{'area':<20}{'painting':>10}{'capture':>10}{'apart':>8}")
    for area, points in view["areas"].items():
        mask = Image.new("1", (wide, high))
        ImageDraw.Draw(mask).polygon([tuple(p) for p in points], fill=1)
        mask = np.asarray(mask)
        a, b = target[mask].mean(0), capture[mask].mean(0)
        apart = float(np.linalg.norm(lab(a[None]) - lab(b[None])))
        report["areas"][area] = {"painting": hexed(a), "capture": hexed(b), "apart": apart}
        say(f"{area:<20}{hexed(a):>10}{hexed(b):>10}{apart:>8.1f}")
    gap = np.linalg.norm(aim - got, axis=-1)
    report["difference"] = float(gap.mean())
    say(f"\nmean colour difference {gap.mean():.1f} (0 is the same, about 2 is just visible)")
    blend.save(out / "overlay.png")
    Image.fromarray(np.hstack([target, capture])).save(out / "side.png")
    Image.fromarray(np.clip(gap * 2.55, 0, 255).astype(np.uint8)).save(out / "difference.png")
    (out / "report.json").write_text(json.dumps(report, indent=1))
    say(f"pictures in {out}")
    return report


def told(moved):
    if not moved["sure"]:
        return f"cannot tell, {moved['agree']} of {moved['windows']} windows agree"
    return f"shift {moved['shift'][0]:+.1f}, {moved['shift'][1]:+.1f} px, scale {(moved['scale'] - 1) * 100:+.2f}%, {moved['agree']} of {moved['windows']} windows agree to {moved['apart']:.1f} px"


def stack(name, view, target, layers, names, out, fix=None, say=print):
    aim = lab(target)
    above = np.zeros(target.shape[:2])
    moves = [None] * len(layers)
    for k in range(len(layers) - 1, -1, -1):
        layer = layers[k]
        cover = layer[..., 3] / 255
        moves[k] = drift(aim, lab(layer[..., :3]), (cover > 0.95) & (above < 0.05))
        above = np.maximum(above, cover)
    report = {"layers": {}}
    for label, layer, moved in zip(names, layers, moves):
        cover = layer[..., 3] / 255
        high, wide = cover.shape
        inner = [p for p in patches(cover < 0.02) if p[1] > 0 and p[2] > 0 and p[3] < wide and p[4] < high]
        report["layers"][label] = {**moved, "covers": float((cover > 0.5).mean()), "gaps": inner}
        say(f"{label:<20}{told(moved)}; covers {(cover > 0.5).mean():.0%}")
        if inner:
            say(f"{'':<20}{len(inner)} see-through gaps inside it, largest {inner[0][0]} px at x {inner[0][1]}-{inner[0][3]}, y {inner[0][2]}-{inner[0][4]}")
    whole = lambda which, where: finish(name, view, target, which, where, say)
    say("\nas given")
    report["given"] = whole(layers, out)
    if fix:
        fix.mkdir(parents=True, exist_ok=True)
        fixed = [undone(layer, moved) if moved["sure"] else layer for layer, moved in zip(layers, moves)]
        for label, layer, moved in zip(names, fixed, moves):
            Image.fromarray(layer, "RGBA").save(fix / f"{label}.png")
            if not moved["sure"]:
                say(f"{label} is written unchanged, its drift could not be told")
        say(f"\ncorrected, layers in {fix}")
        report["fixed"] = whole(fixed, out / "fixed")
    (out / "stack.json").write_text(json.dumps(report, indent=1))
    return report


def finish(name, view, target, layers, out, say):
    colour, cover = stacked(layers)
    holes = patches(cover < 0.98)
    say(f"nothing painted on {(cover < 0.98).mean():.2%} of the frame" + "".join(f"\n  {n} px at x {a}-{c}, y {b}-{d}" for n, a, b, c, d in holes[:6]))
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.where(cover < 0.98, 255, 0).astype(np.uint8)).save(out / "holes.png")
    whole = colour.round().astype(np.uint8)
    Image.fromarray(whole).save(out / "stacked.png")
    return {**compare(name, view, target, whole, out, say), "bare": float((cover < 0.98).mean()), "holes": holes}


def moved_copy(picture, dx=0.0, dy=0.0, scale=1.0):
    solid = picture if picture.shape[-1] == 4 else np.dstack([picture, np.full(picture.shape[:2], 255, np.uint8)])
    return undone(solid, {"scale": 1 / scale, "shift": [-dx / scale, -dy / scale]})


def test():
    quiet = lambda *_: None
    wrong = []

    def check(what, got, want, slack):
        good = abs(got - want) <= slack
        print(f"{'ok  ' if good else 'FAIL'} {what:<52} reads {got:8.3f}, should be {want:g}")
        if not good:
            wrong.append(what)

    with tempfile.TemporaryDirectory() as folder:
        out = Path(folder)
        for name in ("lane", "island"):
            _, view, target = view_of(name)
            high, wide = target.shape[:2]
            cases = {"itself": (0, 0, 1), "12 px right": (12, 0, 1), "12 px down": (0, 12, 1), "2% larger": (0, 0, 1.02), "5 left, 9 down, 1.5% smaller": (-5, 9, 0.985)}
            for case, (dx, dy, scale) in cases.items():
                copy = target if case == "itself" else moved_copy(target, dx, dy, scale)[..., :3]
                report = compare(name, view, target, copy, out, quiet)
                whole = report["whole"]
                print(f"\n{name}, {case}")
                check("shift across, px", whole["shift"][0], dx, 0.15)
                check("shift down, px", whole["shift"][1], dy, 0.15)
                check("scale, %", (whole["scale"] - 1) * 100, (scale - 1) * 100, 0.03)
                if case == "itself":
                    check("colour difference", report["difference"], 0, 0)
                    check("largest area difference", max(a["apart"] for a in report["areas"].values()), 0, 0)
                aim, got = lab(target), lab(copy)
                worst, where = 0, ""
                for line, points in view["lines"].items():
                    found, at, asked = edge(aim, got, points)
                    if len(found) < 0.6 * asked:
                        wrong.append(line)
                        print(f"FAIL {line} was found on only {len(found)} of {asked} spots")
                        continue
                    due = np.array([float(((s + 0.5 - [wide / 2, high / 2]) * (scale - 1) + [dx, dy]) @ n) for s, n in at])
                    off = float(np.median(np.abs(found - due)))
                    if scale == 1:
                        read = report["lines"][line]
                        off = max(off, float(np.hypot(*(slide(due, [n for _, n in at]) - [read["across"], read["down"]]))))
                    if off >= worst:
                        worst, where = off, line
                check(f"edge furthest from the truth, px ({where})", worst, 0, 0.6)
                curved = "number 8"
                read = next(value for line, value in report["lines"].items() if line.startswith(curved))
                if scale == 1:
                    check(f"{curved}, across, px", read["across"], dx, 0.5)
                    check(f"{curved}, down, px", read["down"], dy, 0.5)

        _, view, target = view_of("lane")
        high, wide = target.shape[:2]
        shapes = {"hill": [[440, 200], [1110, 200], [1110, 600], [440, 600]], "house": [[1230, 180], [1500, 180], [1500, 700], [1230, 700]]}
        base = np.dstack([target, np.full((high, wide), 255, np.uint8)])
        base[100:140, 700:760, 3] = 0
        layers, truth = [base], {"base": (0, 0, 1), "hill": (12, -7, 1), "house": (0, 0, 1.02)}
        for label, points in shapes.items():
            mask = Image.new("L", (wide, high))
            ImageDraw.Draw(mask).polygon([tuple(p) for p in points], fill=255)
            layers.append(moved_copy(np.dstack([target, np.asarray(mask)]), *truth[label]))
        report = stack("lane", view, target, layers, list(truth), out, out / "fixed-layers", quiet)
        print("\nthree layers cut from the lane, one pushed, one enlarged, one hole")
        for label, (dx, dy, scale) in truth.items():
            moved = report["layers"][label]
            check(f"{label}, shift across, px", moved["shift"][0], dx, 0.3)
            check(f"{label}, shift down, px", moved["shift"][1], dy, 0.3)
            check(f"{label}, scale, %", (moved["scale"] - 1) * 100, (scale - 1) * 100, 0.06)
        check("hole, px", report["given"]["holes"][0][0], 2400, 0)
        check("holes counted", len(report["given"]["holes"]), 1, 0)
        print(f"     colour difference {report['given']['difference']:.2f} as given, {report['fixed']['difference']:.2f} corrected")
        if report["fixed"]["difference"] > 0.25 * report["given"]["difference"]:
            wrong.append("correcting the layers")
    print(f"\n{'all readings are right' if not wrong else 'wrong: ' + ', '.join(wrong)}")
    return 1 if wrong else 0


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    kinds = ask.add_subparsers(dest="kind", required=True)
    one = kinds.add_parser("compare")
    one.add_argument("view")
    one.add_argument("capture")
    many = kinds.add_parser("stack")
    many.add_argument("view")
    many.add_argument("layers", nargs="+")
    many.add_argument("--fix", type=Path)
    kinds.add_parser("test")
    told_to = ask.parse_args()
    if told_to.kind == "test":
        return test()
    name, view, target = view_of(told_to.view)
    if told_to.kind == "compare":
        compare(name, view, target, sized(told_to.capture, target, "RGB"), OUT / name)
        return 0
    names = [Path(p).stem for p in told_to.layers]
    if len(set(names)) < len(names):
        sys.exit("two layers share a file name")
    if told_to.fix and told_to.fix.resolve() in {Path(p).resolve().parent for p in told_to.layers}:
        sys.exit("--fix would write over the layers, name another folder")
    stack(name, view, target, [sized(p, target, "RGBA") for p in told_to.layers], names, OUT / name, told_to.fix)
    return 0


if __name__ == "__main__":
    sys.exit(main())
