#!/usr/bin/env python3
"""Put captured pictures beside their concept and fail the ones whose light is wrong.

    npm run look -- <folder of captures> [name ...]

Captures are named after a moment in art/reference/chalk-country/moments.json, such as
island.jpg. Side-by-sides go to outputs/look. The numbers can only fail a picture. A picture
that is not failed still has to be looked at by someone who did not make it.
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CONCEPTS = ROOT / "art/reference/chalk-country"
GOLDEN = ROOT / "art/reference/golden-hour"
OUT = ROOT / "outputs/look"
WIDE = 960
MARKS = {"p2": 0.02, "p15": 0.15, "p50": 0.50, "p85": 0.85, "p98": 0.98}
BRIGHTER = {"p2": 16, "p15": 18, "p50": 18, "p85": 20, "p98": 20}
DARKER = {"p2": 12, "p15": 16, "p50": 18, "p85": 20, "p98": 20}
COLOURFUL = 16
STRENGTH = 0.14
SUNLIT = 18


def light(image):
    small = image.convert("RGB").resize((320, 200))
    levels = sorted(0.2126 * r + 0.7152 * g + 0.0722 * b for r, g, b in small.get_flattened_data())
    return {name: round(levels[int(at * (len(levels) - 1))]) for name, at in MARKS.items()}


def colour(image):
    pixels = list(image.convert("RGB").resize((320, 200)).get_flattened_data())
    spread = sum(max(p) - min(p) for p in pixels) / len(pixels)
    strengths = sorted((max(p) - min(p)) / max(max(p), 1) for p in pixels)
    pixels.sort(key=lambda p: 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2])
    top = pixels[int(len(pixels) * 0.90):]
    r, g, b = (sum(p[at] for p in top) / len(top) for at in range(3))
    return {"spread": round(spread), "strength": round(strengths[len(strengths) // 2], 2), "sunlit": (round(r), round(g), round(b)), "warmth": round(r - b)}


def fitted(path):
    image = Image.open(path).convert("RGB")
    return image.resize((WIDE, round(image.height * WIDE / image.width)), Image.LANCZOS)


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    shots = Path(sys.argv[1]).expanduser()
    moments = json.loads((CONCEPTS / "moments.json").read_text())
    wanted = sys.argv[2:] or list(moments)
    OUT.mkdir(parents=True, exist_ok=True)
    failed, seen = [], 0
    for name in wanted:
        shot = next((shots / f"{name}{end}" for end in (".png", ".jpg", ".jpeg", ".webp") if (shots / f"{name}{end}").exists()), None)
        if not shot:
            continue
        seen += 1
        concept, game = fitted(next(folder / f"{moments[name]['concept']}.webp" for folder in (GOLDEN, CONCEPTS) if (folder / f"{moments[name]['concept']}.webp").exists())), fitted(shot)
        sheet = Image.new("RGB", (WIDE * 2 + 10, max(concept.height, game.height)), "white")
        sheet.paste(concept, (0, 0))
        sheet.paste(game, (WIDE + 10, 0))
        sheet.save(OUT / f"{name}.jpg", quality=90)
        want, got = light(concept), light(game)
        off = [mark for mark in MARKS if got[mark] - want[mark] > BRIGHTER[mark] or want[mark] - got[mark] > DARKER[mark]]
        hue, tint = colour(concept), colour(game)
        off += [mark for mark, room in (("spread", COLOURFUL), ("strength", STRENGTH), ("warmth", SUNLIT)) if abs(hue[mark] - tint[mark]) > room]
        if off:
            failed.append(name)
        print(f"{name:9} {'FAIL ' + ' '.join(off) if off else 'not failed'}")
        print(f"          concept {' '.join(f'{mark} {want[mark]:3}' for mark in MARKS)}  colourful {hue['spread']:3}  strength {hue['strength']:.2f}  brightest tenth {hue['sunlit']}")
        print(f"          game    {' '.join(f'{mark} {got[mark]:3}' for mark in MARKS)}  colourful {tint['spread']:3}  strength {tint['strength']:.2f}  brightest tenth {tint['sunlit']}")
    if not seen:
        print(f"no captures found in {shots}")
        return 2
    print(f"\nside by side in {OUT.relative_to(ROOT)}. {'The light is wrong in ' + ', '.join(failed) if failed else 'Nothing failed on light. Now have someone who did not build it look.'}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
