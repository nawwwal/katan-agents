import sys
from pathlib import Path
from PIL import Image

HOME = Path(__file__).resolve().parent.parent / "public" / "village"
SMALL = HOME / "small"
QUALITY = {"trees": 68, "trees-n": 70, "sprays": 72}


def save(image, path, quality):
    path.parent.mkdir(exist_ok=True)
    image.save(path, quality=quality, method=6, alpha_quality=82, exact=False)


for path in sorted(HOME.glob("*.webp")):
    name = path.stem
    if not name.startswith(("surface-", "trees", "sprays")):
        continue
    image = Image.open(path)
    image.load()
    quality = QUALITY.get(name, 66 if name.endswith("-n") else 68)
    save(image.resize((image.width // 2, image.height // 2), Image.LANCZOS), SMALL / path.name, quality)
    if "--full" in sys.argv:
        full = image.resize((1536, 1536), Image.LANCZOS) if name == "trees-n" else image
        save(full, path, quality)
