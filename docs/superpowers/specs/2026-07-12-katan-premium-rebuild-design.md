# KATAN Premium Rebuild Design

## Decision

Rebuild the product shell, presentation layer, and 3D scene around the existing pure TypeScript rules reducer. Keep board topology and rules code only after integrity checks prove them. The selected world approach is a hybrid procedural-authored island: deterministic terrain meshes and coastline geometry, instanced terrain props, generated PBR-style texture sets, physical board objects, animated water, and a state-directed camera.

The attached rebuild brief is the approved product and art-direction source. This document converts it into implementation boundaries and measurable evidence. It does not lower the brief's completion bar.

## Evidence behind the route

The current scene is a primitive renderer: flat hex cylinders, sparse cones and boxes, no coastline shell, no 3D water, no material maps, and no state-driven action choreography. The camera starts at a readable elevation but `MapControls` clamps it to a much flatter angle, which compresses silhouettes. The current browser baseline reaches the match immediately and has no title, configuration, introduction, spectator pause, or complete victory journey.

The engine also needs a narrow integrity repair before it can remain authoritative:

- opponent `boughtDevelopment` identities leak through `PlayerView`;
- public scores reveal hidden victory cards;
- the built-in bot reads full hidden hands;
- domestic trade bypasses `legalActions` and accepts negative values;
- agent failures are silently converted to bot actions;
- spectator mode exposes one human wallet and conflates watching with automated control.

## Explored world families

### Authored modular GLB kit

This would provide the strongest hand-modeled silhouettes, but no Blender or equivalent DCC is installed. Building the whole kit through raw glTF JSON would create more production risk than value. Reopen this route only if a DCC tool or licensed asset kit becomes available.

### Generated displacement tiles

Generated height maps can add surface detail quickly, but six isolated displaced hexes still read as separate board slabs and produce unreliable coast seams. Use height and normal maps as material inputs, not as the whole world.

### Hybrid procedural-authored island — selected

Create one continuous coast, cliff, beach, and shallow-water silhouette from the board boundary. Keep gameplay hex borders readable inside that island. Give every terrain a deterministic mesh archetype, material set, and instanced prop kit. This route works in the installed R3F stack, preserves exact board targets, and can reach concept-level depth without pretending a generated screenshot is geometry.

## Product journey

The application owns a lifecycle above the engine:

```text
title -> configure -> introduction -> match -> summary
```

- **Title:** animated island reveal with Start game and Watch agents.
- **Configure:** three or four seats; each seat selects Human, Bot, or Local agent and a name. Spectator entry defaults to automated seats.
- **Introduction:** objective, colors, controller types, real starting order, and the first setup action.
- **Match:** engine phase drives contextual coaching, progressive controls, action preview, and presentation choreography.
- **Summary:** winner, standings, awards, decisive events, rematch, and return to title.

No router or state library is needed. Journey state is local application state. The reducer remains the only authority for rules, random outcomes, and legal actions.

## Integrity and controller contract

All controllers consume one allowlisted `PlayerView`. Public players expose identity, controller, color, public resource-card count, development-card count, public score, played knights, pieces, ports, and awards. Only the viewing player receives exact resources and development identities. Spectators receive no private hand.

The built-in bot chooses from `PlayerView.legalActions`; it cannot read the full state. The external bridge receives the same view. The engine validates every submitted action at the trust boundary.

Domestic trade becomes a real state transition:

```text
action -> propose trade -> target accepts or rejects -> action
```

The offer specifies positive integer resource maps. The target controller decides using only its own view. The engine applies cards only after acceptance and revalidates both hands. Discard selection remains parameterized but is checked by one shared validator.

Agent lifecycle is explicit:

```text
disconnected -> connecting -> connected -> thinking -> selected -> applied
                                             |-> timeout -> fallback
                                             |-> invalid -> fallback
                                             |-> fatal
```

The bridge uses a fixed operator command, strict field allowlisting, one in-flight process, bounded streams, timeout cleanup, generic client errors, and exact revision/action validation. A real Codex CLI process must complete at least one browser-observed action before acceptance.

## Presentation event boundary

`applyAction` continues to return the authoritative next state and events. `useGame` retains those events and computes presentation deltas from the before/after states. A small queue choreographs:

- dice throw and result;
- producing tiles, buildings, and resource wallet deltas;
- road, settlement, and city construction;
- trade offers, responses, and transfer;
- development-card purchase and play;
- robber, victim, and steal;
- award changes;
- agent intent and result;
- victory.

Animations never dispatch follow-up rules decisions. They acknowledge already-accepted state. Input is gated only while an action's visual confirmation would otherwise be ambiguous. Reduced motion replaces flights and camera easing with short fades and highlights.

## 3D world

### Composition and camera

Use a perspective tabletop camera at roughly 42–50 degrees elevation. A camera rig fits the island into a safe rectangle that excludes active HUD surfaces at 1440×900, 1280×720, and 390×844. The player may make bounded orbit, pan, and zoom adjustments; Camera reset restores the directed view. Phase transitions can briefly focus dice, a producing tile, a building target, the robber, or the winner, then return to the board overview.

### Island geometry

- Build a continuous base silhouette from coastal boundary edges.
- Layer deep cliff, beach, turf, and gameplay surfaces with small deterministic height variation.
- Keep each legal hex, edge, and vertex target aligned to board topology.
- Use terrain-specific central elevation: forest canopy, rolling fields, pasture mounds, quarry cuts, mountain ridges, and desert dunes.
- Add authored seam treatment so adjacent tiles read as one island while borders remain playable.

### Props and pieces

- Forest: trunks, varied crowns, stumps, and a logging shed.
- Grain: crop rows, hay stacks, mill, and restrained wind motion.
- Wool: grass tufts, sheep, fences, and a shepherd shelter.
- Brick: cut clay, rock stacks, carts, and kiln smoke.
- Ore: ridges, boulders, mine entrance, rails, and ore cart.
- Desert: dunes, rocks, dead shrubs, and heat shimmer.
- Coast: docks, boats, buoys, lighthouse, foam, and shallow-water color shift.
- Pieces: beveled roads, settlements, cities, ports, physical number tokens, robber, dice, and award plaques.

Repeated trees, crops, grass, sheep, rocks, and foam segments use instancing. Materials are shared by archetype. The scene keeps simulation state outside render components and uses `useFrame` only for isolated high-frequency animation.

### Materials and lighting

Generate original terrain albedo atlases, then derive normal, roughness, and ambient-occlusion inputs where useful. Use `MeshStandardMaterial` for terrain and pieces. One warm shadow-casting sun, cool hemisphere fill, contact shadows, fog, tone mapping, and restrained color grading create depth. Ambient light cannot flatten the scene.

Water is real geometry with shader-driven normal distortion, depth-color falloff, shoreline foam, and slow directional motion. The existing ocean image may remain below the water as distant texture, not as a substitute for the interactive surface.

## Interface system

Keep the board central. Warm walnut, carved edges, parchment, brass, and restrained player colors form one component system. Persistent desktop UI stays at the perimeter and below roughly 25% viewport coverage. Mobile retains essential public state in compact strips and moves history/details into reachable drawers instead of hiding them.

Every control has hover, pressed, disabled, focus, selected, loading, success, and error states. Disabled actions explain why. Board placement uses preview, confirm, and cancel. Modals own focus, close with Escape when allowed, restore focus, and make the background inert.

The action tray reveals controls progressively: setup shows placement guidance; pre-roll shows Roll and relevant cards; action phase reveals Trade, Build, Cards, and End turn. Icons always have text or a tooltip.

## Spectator behavior

Spectator matches start with automated seats and a public-only view. Playback has Running and Paused states plus a pace selector. Pause prevents every controller from advancing before the next action. The spectator can inspect board objects, players, events, and rules, leave safely, and reach the same summary screen.

## Sound

Use a small original or generated sound set only where it improves causality: dice, resource gain, build placement, card play, robber, trade response, award, and victory. Sound has a visible mute control and starts only after user interaction.

## Performance contract

- Initial target: 60 fps on the available Mac at 1440×900 and no material collapse on mobile emulation.
- Keep normal-play frame p95 below 20 ms on the available machine.
- Repeated props must be instanced when they would otherwise create dozens of draw calls.
- Use measured adaptive DPR before adding LOD. Add LOD only when frame or memory evidence demands it.
- No texture exceeds its visible need; generated maps are compressed for shipping.
- The production build must have no failed asset requests, runtime errors, React warnings, or WebGL context failures.

## Acceptance evidence

The goal closes only with:

- native-resolution screenshots for title, onboarding, active game, agent state, spectator state, victory, and mobile;
- a complete browser journey from title through rematch or return to title;
- browser exercise of every required rules interaction and every agent failure state;
- one real external Codex process applying a legal redacted action;
- privacy probes proving no hidden hand or victory-card leakage;
- deterministic checks for topology, core rules, action validation, trade, discard, awards, victory, and view redaction;
- typecheck, lint, production build, bridge checks, and measured frame pacing;
- repeated concept-versus-runtime visual comparisons;
- an independent adversarial audit with no high-severity finding.

