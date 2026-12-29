# The painted island: decision log

Written 29 Dec 2026, on the local branch `village-drawn`. It covers the walkable painted world, the moving island, the rules shown in the scene, and the characters.

## What "done" means

Someone in the middle of a turn can read the board and act at a glance. They can walk into any lane of the board they are playing, in the same paint, with no cut, and the frame stays under 16.7 ms.

Rigor was set high for the world and the server, because both are hard to change later, and lower for blossom, cloth and copy, which are quick to change.

## The shape

Two shapes were sketched for the walkable world.

- A. Repaint the old three.js village. Dropped: 11,000 lines, scanned textures, and game state tangled with the interface.
- B. Picked. The live game owns the layout. `survey(layout)` turns it into a plain `Country` in a worker. `painter` knows only brushes and light, `walker` only where you stand, `stir` only what moves.

The idea that made B work: paint is geometry. Every surface is made of single-colour strokes fixed to real ground, and light chooses between a sunny paint and a shaded paint. Both were mixed from the approved lane painting.

Sources:

- Strokes that stick to surfaces: Meier, Painterly Rendering for Animation, 1996. https://doi.org/10.1145/237170.237288
- Strokes that keep their size on screen: Bénard, Bousseau and Thollot, Dynamic Solid Textures, 2009. https://doi.org/10.1145/1507149.1507169
- Fewer, larger leaves far away: Cook, Halstead, Planck and Ryu, Stochastic Simplification of Aggregate Detail, 2007. https://doi.org/10.1145/1276377.1276476

## Decisions

| Decision | Passed over |
| --- | --- |
| The painted board tears open into the 3D island at the same spot | A fade or a separate mode |
| Land at your own house | Land in the middle |
| Lane hedges flower in the owner's colour | Coloured roads |
| On the board, what you own blooms in your colour | Coloured ribbons and tokens |
| Free corners are small flags in your colour, open lanes are dashes in your colour | Blue squares, white dashes |
| A building goes up in stages: goods fly in, timber frame, finished paint | It appears |
| Trade happens on two cloths in the truck bed, with neighbours leaning over the side | Three blackboards |
| Ask a neighbour by tapping them, or a tag in their colour | A list of names |
| Costs are always on the tags as small painted goods, and missing ones fade | Hidden until affordable |
| Discard, year of plenty, monopoly and stealing reuse the trade table | One dialog each |
| Eight people, each paintable in any player's colour | One person per colour |
| Pick your person in the lobby, where you see who is taken | Eight faces on the join board |
| If two people want the same person, the second gets the next free one | An error |
| The robber is a masked burglar with a sack of stolen goods, as tall as the hill he blocks, in 16 drawn poses | A chalk outline of a giant |
| He tiptoes across the island with each foot planted, in front of everything, in under two seconds | Sliding or fading to the new field |
| The numbers are cut into each field: mown wheat, chalk in turf, a clearing in the pines, carved rock, a dug step in clay | Number tokens standing on the hill |
| A paying field and its number light up together | The number swelling |
| Depth from air: far fields melt into peach and lilac, near ones go darker, and the steps between are printed dots | Every field equally strong; camera blur |
| A seven turns the whole island to dusk until the robber is placed. His own field stays in violet shade | A message only |
| The launch shot never settles: slow camera, sliding sky, gusts, petals, gulls, smoke, a dog in eight drawn wind poses | Quiet after it arrives |
| One flash of two flat colours as the truck passes and as it pulls away | Shaking the camera harder |
| A real body for the boy: a rigged model reshaped into a child, 25 drawings baked from real run, idle and wave moves, painted by the same brush as the walls | A flat painted cutout; a model with its own smooth shading; bones moving live in the browser |
| The boy runs at 12 drawings a second while his body glides. Each drawing has its own step length, so a planted foot holds | One steady speed, where feet slid 10 to 13 cm; smooth 60 a second, which looked like another game |
| He waves when you land, jogs just ahead at your pace, skids, turns and waves you on | Running a fixed loop past you; walking behind you |
| A thin warm edge on him in the shade and a darker shadow under him | Plain shade, where he sank into the violet lane |
| Two small puffs behind each push | One big cloud, which hid his feet |
| People, animals and props come from ready packs that are free to share, then get our brush | A dog modelled and rigged by hand, kept on the local branch `village-dog`; packs whose files can't sit in a public repo |
| The dog is the pack's shiba: 41 drawings from its own gallop, walk, jump, idle and eating moves | The husky, which was as good but greyer against violet; another maker's dogs that can sit but need a credit |
| His strides are lengthened so each paw holds its spot at the boy's speed. The tail wag is ours, since the pack has none | The pack's gallop as it is: it covers 1.7 m a second, the boy runs 4.4 |
| He runs beside the boy, skids in dust, trots back, wags and hops at you, then sniffs the lane | Following behind the boy; sitting, which the pack has no move for |
| An orange coat that stays orange in shade | A browner shade, which read as a collie |
| An X where the thief will stand | A second whole thief, which read as two thieves |
| Sheep, trees and diggers move at 12 poses a second; clouds, water and the camera stay smooth | Everything smooth, which looked like sliding cutouts |

## Checks

| Claim | Result |
| --- | --- |
| The layout follows the board | VERIFIED on 20 boards: 380 fields, 220 roads, 120 buildings, 1,080 corners reachable. One miss: seed 6, corner 49 has one home where it should have two |
| Paint sticks to the ground while you walk | VERIFIED: 7.8 to 10.5 of 255 difference following the ground, 21 to 31 without it |
| Walking stays smooth | VERIFIED at 1440x900 @2x: median 8.3 ms, p95 8.5 ms. Measured before the last props were added |
| The boy's planted foot holds the ground | VERIFIED: under 0.5 cm of slide while a foot is down, from 10 to 13 cm before |
| Walking stays smooth with the boy | VERIFIED at 1440x900: median 8.3 ms, p95 9.4 ms, with one long frame at the start |
| The dog's paws hold the ground | VERIFIED on the baked drawings: 0.1 cm of slide in the gallop, 0.8 cm at worst in the walk |
| Walking stays smooth with the dog | NOT VERIFIED |
| Building, paying out and trading stay smooth | VERIFIED at 1440x900 @2x while recording: median 8.3 ms, p95 10.3 ms, worst 83 ms |
| A real match works with characters | VERIFIED in a local room with two test players: lobby, setup, rolls, roads, a seven, discard, moving the robber (still drawn as the chalk giant then) |
| The launch screen and board stay smooth with the new air | VERIFIED at 1301x847 @2x: median 8.3 ms, p95 10.3 ms, worst 10.4 ms. While recording a payout and two robber moves: worst 25 ms |
| Trade works | VERIFIED in the preview with the real rules: offer, wait, accept. Counter-offers and refusals were not played by hand |
| Rules, rooms and MCP still work | VERIFIED: every `npm test` check up to `check:agent`, which times out on this Mac on `main` too |
| It looks like the approved paintings | INCONCLUSIVE until Adi says so |
| Reduced motion, no WebGL, screen reader, phone | NOT VERIFIED |

## Still open

- The boy and his dog live in the walking world. The woman with the bike and the gardener are next.
- The boy walks through nothing but does not dodge you, and a player on fast walk leaves him behind until he comes back into range.
- Harbours are not built in the 3D island.
- There is no switch in the game to pause the motion. Only the system setting for reduced motion is honoured.
- The old three.js village is still in the repo and should be deleted once this look is final.

## Credits

The boy's body and moves start from the free Universal Base Characters and Universal Animation Library by Quaternius (CC0 1.0). `scripts/paint/boy.py` turns them into `public/paint/walk/boy.bin`; the packs themselves are not in the repo.

The dog is the Shiba Inu from the Animated Animal Pack by Quaternius (CC0 1.0), from https://poly.pizza/bundle/Animated-Animal-Pack-ILAPXeUYiS. `scripts/paint/shiba.py` turns it into `public/paint/walk/dog.bin`.
