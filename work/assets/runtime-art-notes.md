# Runtime art packaging

The original lossless ocean and resource-card PNGs are preserved under `work/assets/source-maps/runtime-originals/`. Runtime copies use WebP because these assets are painted textures displayed well below source resolution:

- ocean: ImageMagick quality 90;
- resource and development cards: ImageMagick quality 92.

The conversion changes only delivery format. Geometry, crop, dimensions, color profile, and UI layout remain unchanged. The original generation prompt for this first-pass ocean/resource set was not preserved in the workspace; the later terrain-material generation prompt and source path are recorded separately in `work/assets/terrain-license-notes.md`.
