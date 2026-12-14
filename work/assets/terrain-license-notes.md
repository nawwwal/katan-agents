# Terrain material provenance

The current terrain atlas was generated on July 13, 2026 with Codex built-in image generation. It is original generated artwork; no downloaded third-party texture or proprietary game asset is shipped.

Runtime source:

`work/assets/terrain-source-atlas-stylized.png`

Original generated file:

`/Users/aditya.nawal/.codex/generated_images/019f5716-20e2-7e50-b434-e2632c5f967e/exec-1ec3a29f-3176-4bbf-bf3f-a2c2a9afabe1.png`

Final prompt:

```text
Use case: game-production asset. Create one landscape 3-by-2 atlas containing six exact equal square terrain albedo swatches, in this precise order: top row enchanted pine forest floor, golden wheat farmland, bright emerald pasture; bottom row warm terracotta clay quarry, cool blue-gray mountain stone, honey-colored desert sand. Art direction: original premium stylized mobile strategy game, polished toy-diorama materials, bold saturated color blocks, broad hand-painted forms, rounded chunky surface marks, strong visual readability at small isometric scale, playful but sophisticated, cohesive warm sunlight palette. The swatches should feel crafted and dimensional but remain flat orthographic surface textures with soft diffuse shading only. Each terrain must be instantly distinguishable without tiny photographic noise. Composition: perfect orthographic flat atlas; exact 3 columns by 2 rows; every cell fills its rectangle edge-to-edge; clean crop at 1/3 and 1/2 boundaries; no perspective, horizon, dividers, gutters, margins, borders, labels, text, icons, hex outlines, objects, trees, buildings, animals, tokens, roads, watermarks, or logos. Avoid photorealism, gritty microtexture, busy random detail, dark muddy colors, baked directional shadows, recognizable proprietary game assets, and screenshot composition.
```

Crop map for the 1536×1024 source:

- forest: `512x512+0+0`
- grain: `512x512+512+0`
- pasture: `512x512+1024+0`
- brick: `512x512+0+512`
- ore: `512x512+512+512`
- desert: `512x512+1024+512`

Runtime albedos are quality-90 WebP. The material intentionally uses albedo plus a constant physical roughness. The earlier mechanically derived normal, roughness, and AO maps treated painted luminance as physical height and made the island look embossed and noisy; those unused v1 derivatives are preserved under `work/assets/source-maps/terrain-pbr-v1/` rather than shipped. The earlier photographic source atlas remains at `work/assets/terrain-source-atlas.png` for provenance only.
