# The village

The board is a chalk island in a present-day English summer. It is one world at one scale: the same houses, lanes and fields are there whether you look at the whole island or stand in a lane. One hex is 72 metres across its long side, and the plateau stands 38 metres above the sea.

## How it is put together

The rules engine already splits the board into fields, edges and corners. The village uses the same three parts, and one file owns each.

| Part | Owner | Decides |
| --- | --- | --- |
| Field | `src/village/blocks/<terrain>.ts` | shape of the ground, where the number sits, trees, crops, rock, props |
| Edge | `src/village/lanes.ts` | what stands on each side of a lane: wall, headland, wood edge, fence, scree, heather or cliff |
| Corner | `src/village/corners.ts` | how a settlement is laid out: round a green, at a crossroads, or in a row |

`plant.ts` puts the three together. `ink.ts` paints numbers, lanes and wear into the ground. `play.ts` turns moves in the game into things that happen.

Every field has the same flat seven-metre rim. That is the only thing two neighbours have to agree on, so any field can sit beside any other. The strip between them belongs to the edge, never to either field.

Variety comes from the board seed plus the name of the part, such as `<seed>/field/<hex>` or `<seed>/homes/<corner>`. The same room always grows the same village, and changing one field does not move anything in another.

To add a kind of field, write one file that exports a `Block` and list it in `blocks/index.ts`. Nothing else should need to change.

## The bar

The painted concepts in `art/reference/chalk-country/` are the reference for every moment, and `moments.json` there names the view that shows each one. Capture the views and compare:

```bash
npm run look -- <folder of captures>
```

It puts each capture beside its concept and prints the brightness of both. The numbers can only fail a picture. To pass, someone who did not build it looks at the two pictures and says what is worse in the game.

## Choices, and what was turned down

These are the choices that shaped the look, with what was turned down.

| Choice | Turned down | Why |
| --- | --- | --- |
| A block owns its own ground, trees and props | One terrain function with a branch for each kind | Adding a field would mean editing every branch |
| Chalk numerals cut in the turf | Coins, posts, floating labels | They read from the air and belong on a chalk hill |
| No odds marks in the turf; the gate boards keep theirs | Chalk dots under every number | From the air they were noise beside the number, and the concepts leave them out |
| The sea bends down behind the island until the horizon sits just above it | A true flat sea | With a true sea the horizon is far off the top of the screen whenever the numbers are readable |
| Gorse and may on lanes nobody owns | Bare lanes | The hexes need drawing before anyone builds, and an owned lane is told by its solid flower hedge |
| Family colour on doors, shutters, some walls and the flowers | Coloured roofs, banners, whole villages in one colour | The owner shows from the air and the street still looks lived in |
| Stronger colour from the air, softer up close | One strength everywhere | Each distance needs a different amount |
| Flowering hedges on stone walls for owned roads | Painted roads, fences | A lane you would like to walk down |
| The robber is a chalk giant and its field goes dull | A thundercloud, a masked figure | It belongs to the hill and it hides the number it blocks |
| Paying fields catch the sun while the rest goes into shade | Outlines, glows | The weather already exists |
| Controls are goods and tools on the bed of a van | Cargo bike, porch rail, cart, floating panels | One place that holds everything and can fold away |
| The build signs stand by the van | Signs planted at the chosen corner | At the corner they covered the numbers you were choosing by |
| A number looks for the clearest place in its field, and houses keep off it | Numbers always in the middle | A village on the south corner hid the number |
| From the air walls grow, roofs shrink and go grey, flower hedges widen | One set of sizes for every height | Whose village it is has to read from the truck |
| The front harbour is a stone quay, the other front cove a round beach | A ramp of sand at each | A harbour should look like one |
| Fields tilt a little to the south | Flat fields | Numbers face the player |
| Green number boards on gates and poles when low down | Numbers only in the turf | Turf numbers stop reading near the ground |
| Trees and grass from scanned photographs, everything else modelled in code | Downloaded models | One hand drew the houses, so they belong together |
| Materials give plain light and `picture.ts` prints the whole frame: contact shadow, distance haze, glow, sun shafts, one grade | One drawing pass with tone in each material, which is what this used to be | A material only sees itself, so nothing could make a shadow deep or hold the eye. Beside the concepts it was flat |
| One daylight in `daylight.ts`: sun, sky, bounce, haze, exposure and grade | Light colours spread through the materials | The island, the lane and the truck have to stand in the same sun |
| Plain three.js mounted once by React | Every object as a React component | The world changes every frame and the interface does not |
| Six houses to a settlement | One house | A place, not a playing piece |
| Steeper camera on phones | The same angle as desktop | The island fills a tall screen |

Scanned plants, rock and ground come from [Poly Haven](https://polyhaven.com) under CC0.
