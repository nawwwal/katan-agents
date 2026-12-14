# Katan Browser Game Design

## Product decision

Build the real playable table first. The opening screen is a live 3D game with one human seat, two autonomous seats, and one spectator-capable seat. The local codename is **KATAN**. A public deployment should use an original final name and original rules wording because CATAN's published IP policy does not treat a hosted clone as personal use.

The attached fifth-edition 2020 rulebook is the gameplay source of truth. Its printed pages 2-14 define the board, setup, production, trading, building, robber, development cards, awards, and victory conditions.

## Selected concept

Visual source of truth: `work/design/katan-primary-concept.png`.

The user delegated art direction and architecture, so this concept is selected without a separate approval pause. It establishes:

- a fixed 42-52 degree diorama camera over a floating 19-hex island;
- chunky terrain silhouettes with hand-painted materials and deep contact shadows;
- compact perimeter HUD that preserves the board center;
- wood, hammered brass, parchment, teal ocean, and four strong player colors;
- one interaction language for humans and agents: legal targets glow, hover lifts, accepted actions animate;
- a visible but quiet agent state: thinking ring, short intent telegraph, then the same action animation a human receives.

Generated production assets:

- `public/assets/ocean.webp`
- `public/assets/resource-grain.webp`
- `public/assets/resource-lumber.webp`
- `public/assets/resource-brick.webp`
- `public/assets/resource-ore.webp`
- `public/assets/resource-wool.webp`
- `public/assets/resource-development.webp`

## Stack

- React 19 + TypeScript + Vite
- Three.js through React Three Fiber
- Drei only for compact camera/control helpers and crisp scene labels where DOM is unsuitable
- DOM for HUD, dialogs, event log, setup, and accessibility
- Node standard library for the optional localhost agent bridge
- No physics engine, router, state library, CSS framework, WebSocket layer, or database in the local-first build

The rules engine is a pure reducer outside React and Three.js. Rendering consumes serializable state and never decides legality.

## Core game loop

### Setup

1. Create a seeded board with the base terrain and number multisets.
2. Players place settlement then road in clockwise order.
3. Placement reverses for the second round.
4. Second settlements grant adjacent starting resources.
5. The original first player begins normal play.

### Turn

`pre-roll -> roll -> produce or resolve seven -> trade/build -> end`

A Knight or progress card may be played once per turn, including before rolling, if it was not bought that turn. The advanced combined trade/build phase is used because it preserves all base rules while producing a better digital interaction loop.

### Win

The engine checks victory only for the active player and ends immediately at 10 or more points.

## Engine boundary

```ts
type ActionEnvelope = {
  v: 1
  clientActionId: string
  expectedRevision: number
  action: GameAction
}

type EngineResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; code: "stale" | "illegal"; message: string }
```

All controllers submit the same `GameAction` union. Randomness is host-owned and injected through a small RNG interface. Dice values and development-card identities are outcomes, never action inputs.

The client build keeps authoritative state locally. The bridge-compatible view shape is already redacted per seat so the engine can move to a room host without rewriting controllers.

## Rules coverage

The first build covers the 3-4 player base game:

- 19-hex board, number tokens, robber, harbors, and bank;
- snake-order setup and starting resources;
- dice production and exact bank-shortage behavior by resource;
- road, settlement, city, and development-card costs and piece limits;
- distance rule, connectivity, and opponent-building road interruption;
- domestic proposals plus 4:1, 3:1, and 2:1 maritime trades;
- seven discard, robber movement, victim selection, and random steal;
- Knight, Road Building, Year of Plenty, Monopoly, and hidden victory cards;
- Largest Army and an edge-simple Longest Road search;
- active-turn victory at 10 points.

Explicit policies for rulebook gaps:

- tied initial rollers reroll among tied players;
- unavailable bank cards reject maritime trade and Year of Plenty choices;
- Road Building places up to two legal roads and ends early when none remain;
- seven discards are collected before the robber moves;
- a road cycle may use each edge once, and opponent buildings terminate traversal.

## Controllers and local agents

### Human

The HUD and board convert clicks into legal actions. Invalid targets are never offered; stale or rejected actions produce a concise visible reason.

### Built-in bot

A small heuristic controller scores only actions already present in `legalActions`. It prefers immediate wins, productive settlements/cities, longest-road progress, development cards, and bank trades that unlock construction. It is deterministic for a given seed.

### Local sub-agent

The optional bridge binds to `127.0.0.1` and accepts a redacted `PlayerView`. It exposes one `/v1/decision` endpoint and returns one JSON action. The bridge owns any external process, timeout, output limit, schema validation, and submission. The model never receives a seat token.

The initial bridge ships with an allowlisted heuristic preset and a documented adapter point for a local Codex or Claude runner. The browser cannot launch arbitrary commands or pass paths, arguments, or environment variables.

MCP is a later adapter, not the game protocol. WebSocket is deferred until a hosted room service demonstrates a need for lower latency than conditional HTTP polling.

## Hosting

- **Local agent play:** run Vite and the localhost bridge together. This is the only mode that may launch local processes.
- **Static human play:** deploy the built client to any static host. It supports same-device human/bot games and spectator playback.
- **Fair remote multiplayer:** add one authoritative room host that stores full state, redacts views, checks `If-Match` revisions, and polls with ETags. A static-only host cannot safely keep private hands from other browsers.

## UI surfaces

- top-left: title, active controller, phase, roll state;
- top-right: compact player rail with points, resource counts, army/road status, and agent state;
- left: collapsible event log;
- bottom: generated resource wallet;
- bottom-right: Roll, Trade, Build, Cards, End Turn;
- temporary surfaces: build chooser, trade drawer, development-card drawer, discard picker, robber victim picker, rules/help;
- spectator mode: hide action tray and expose timeline, speed, and camera-reset controls.

## Visual tokens

- ocean: `#087c8e` / `#034b66`
- walnut: `#2b1a12`
- parchment: `#f1dfb0`
- brass: `#d49a3a`
- coral player: `#c84f35`
- royal player: `#2572c9`
- amber player: `#d99a21`
- ivory player: `#e8dfc8`
- UI radius: 10-14 px, with 2 px dark inner keyline
- control minimum: 44 px
- normal transition: 160-220 ms
- production sequence: under 750 ms total

## Accessibility and performance

- player ownership has color plus crest/pattern;
- terrain has distinct silhouette plus color;
- all DOM controls have labels, focus rings, and 44 px targets;
- reduced motion disables pulses, hover lift, camera easing, and resource flights;
- orthographic camera zoom is bounded and resettable;
- R3F uses on-demand rendering outside active animation windows;
- repeated props use shared geometry/materials where practical;
- WebGL fallback shows a clear message and keeps the event/state UI readable.

## Validation

- one compact engine check covers setup invariants, production, building, robber, awards, and win;
- typecheck, lint, and production build must pass;
- in-app browser playtest covers setup, roll, build, trade, cards, robber, agent turns, spectator state, resize, and mobile layout;
- final QA compares the selected concept and a fresh browser screenshot with `view_image`.
