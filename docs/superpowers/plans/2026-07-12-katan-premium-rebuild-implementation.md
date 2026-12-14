# KATAN Premium Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild KATAN into a detailed, understandable, rules-correct Three.js game with a complete title-to-victory journey, verified real local-agent play, spectator controls, responsive UI, and adversarial browser evidence.

**Architecture:** Keep the pure TypeScript reducer as the only game-state authority after repairing its trust boundaries. Add a thin React journey and presentation queue above it, then replace the primitive R3F scene with a hybrid procedural-authored island using continuous coastline geometry, generated material maps, instanced props, real water, and a responsive camera rig. DOM owns accessible menus and HUD; animation acknowledges accepted reducer events and never decides legality.

**Tech Stack:** React 19, TypeScript, Vite, Three.js 0.180, React Three Fiber 9, Drei 10, Node standard library, CSS, ImageMagick, built-in image generation, in-app browser.

**Repository note:** This directory is not a Git repository, so the plan does not invent commit steps. Validate and capture evidence after every self-contained slice.

---

### Task 1: Repair the shared controller and privacy contract

**Files:**
- Modify: `src/game/types.ts`
- Modify: `src/game/engine.ts`
- Modify: `src/game/bot.ts`
- Create: `src/game/integrity.check.ts`
- Modify: `package.json`

- [ ] **Step 1: Add explicit public-view types**

Define public players field-by-field rather than cloning `Player` and erasing a few fields:

```ts
export type PublicPlayer = Pick<Player, 'id' | 'name' | 'color' | 'controller' | 'playedKnights' | 'roads' | 'settlements' | 'cities' | 'ports'> & {
  resourceCount: number
  developmentCount: number
  publicScore: number
}

export type PublicGameState = Omit<GameState, 'players' | 'developmentDeck' | 'legalActions'> & {
  players: PublicPlayer[]
  developmentDeckCount: number
}
```

- [ ] **Step 2: Build `PlayerView` from an allowlist**

`getPlayerView` must return `PublicGameState`, the viewer's exact `privateState`, and concrete legal actions. Add `publicScorePlayer` that excludes hidden victory cards until the player wins.

- [ ] **Step 3: Make the bot consume only `PlayerView`**

Change the entry point to:

```ts
export const chooseBotAction = (view: PlayerView): GameAction | undefined
```

Use `view.resourceCounts` for victim ranking and a non-cheating deterministic Monopoly preference derived from the bot's own shortages.

- [ ] **Step 4: Reject malformed parameterized actions**

Domestic-trade and discard maps accept only finite non-negative integers. The engine must reject negative, fractional, unknown, empty, self-trade, overlapping, and unaffordable transfers.

- [ ] **Step 5: Leave one runnable integrity check**

The check must assert:

```ts
assert.equal(JSON.stringify(getPlayerView(secretState, 'p0')).includes('knight'), false)
assert.equal(chooseBotAction(oreView), chooseBotAction(brickView))
assert.equal(applyAction(actionState, negativeTrade).ok, false)
assert.equal(publicScorePlayer(hiddenVictoryState, 'p1'), 2)
```

Run: `npm run check:integrity`
Expected: `integrity check passed`

### Task 2: Add the product journey and configurable match lifecycle

**Files:**
- Create: `src/ui/Journey.tsx`
- Modify: `src/App.tsx`
- Modify: `src/game/useGame.ts`
- Modify: `src/styles.css`

- [ ] **Step 1: Add one shell lifecycle**

```ts
type JourneyStage = 'title' | 'configure' | 'introduction' | 'match' | 'summary'
```

Keep it in `App`. Do not put journey state in the reducer.

- [ ] **Step 2: Make `useGame` start explicitly**

Expose `start(options: CreateGameOptions)`, `reset()`, and `automationEnabled`; do not create a live match before the title action.

- [ ] **Step 3: Build the title and configuration surfaces**

Start game opens three configurable seats. Watch agents opens three automated seats. Each seat has name, controller, color preview, and one-sentence controller explanation. Three seats is the default; four is optional.

- [ ] **Step 4: Build the board introduction**

Show the 10-point objective, actual starting order, seat colors/controllers, snake setup, and the first required action. Continue enters the match and enables automation.

- [ ] **Step 5: Verify the first journey slice**

In the in-app browser, verify fresh load -> title -> configure -> introduction -> first legal placement at 1440×900, 1280×720, and 390×844. Capture each state before continuing.

### Task 3: Add event-driven presentation and placement confirmation

**Files:**
- Create: `src/presentation/types.ts`
- Create: `src/presentation/derivePresentation.ts`
- Modify: `src/game/useGame.ts`
- Modify: `src/App.tsx`
- Modify: `src/scene/GameScene.tsx`
- Modify: `src/ui/Hud.tsx`

- [ ] **Step 1: Retain reducer events and before/after deltas**

Use one presentation union:

```ts
type PresentationBeat =
  | { type: 'dice'; dice: [number, number] }
  | { type: 'production'; hexIds: string[]; gains: Record<string, Partial<Resources>> }
  | { type: 'construction'; action: GameAction; playerId: string }
  | { type: 'agent'; playerId: string; status: AgentStatus; action?: GameAction }
  | { type: 'award'; award: 'longest-road' | 'largest-army'; playerId?: string }
  | { type: 'victory'; playerId: string }
```

- [ ] **Step 2: Add one pending board action**

Board targets set `pendingAction`; the scene renders a preview; Confirm submits; Cancel clears. Setup copy explains the location's adjacent resources and production pips.

- [ ] **Step 3: Gate only ambiguous input**

Dice, construction, robber, and victory beats may briefly gate dispatch. Resource and award feedback stays non-blocking. Reduced motion uses fades without camera travel or object flights.

- [ ] **Step 4: Verify no duplicate or stale action**

During browser play, click a target once, cancel, select another, confirm, and verify revision increments exactly once and the preview disappears.

### Task 4: Generate and package original terrain materials

**Files:**
- Create: `public/assets/terrain/*.webp`
- Create: `public/assets/terrain/*.png`
- Create: `work/assets/terrain-source-atlas.png`
- Create: `work/assets/terrain-license-notes.md`

- [ ] **Step 1: Generate one original six-material atlas**

Use built-in image generation for seamless hand-painted forest floor, golden field, pasture grass, red clay, slate rock, and pale sand. No proprietary assets or recognizable game trade dress.

- [ ] **Step 2: Crop deterministic material inputs**

Use ImageMagick to crop six square albedos and derive restrained grayscale height, normal, roughness, and AO maps. Compress runtime albedo to WebP; keep normal maps lossless where artifacts are visible.

- [ ] **Step 3: Record provenance**

Record the final generation prompt, generated source, crop coordinates, and ImageMagick commands in `work/assets/terrain-license-notes.md`.

- [ ] **Step 4: Check dimensions and loadability**

Run `sips -g pixelWidth -g pixelHeight public/assets/terrain/*` and load every URL in the browser network panel with no failed requests.

### Task 5: Replace the camera, water, and island foundation

**Files:**
- Create: `src/scene/CameraRig.tsx`
- Create: `src/scene/Water.tsx`
- Create: `src/scene/Island.tsx`
- Modify: `src/scene/GameScene.tsx`

- [ ] **Step 1: Install no new renderer dependency**

Use existing Three.js primitives, `ShaderMaterial`, R3F `useFrame`, and Drei controls. Do not add a physics or post-processing package unless a measured defect requires it.

- [ ] **Step 2: Build a responsive perspective camera rig**

Fit the board into the HUD safe rectangle with 42–50 degree elevation. Keep bounded rotate, pan, and zoom; add Camera reset; prevent controls under dialogs.

- [ ] **Step 3: Build the continuous island shell**

Derive coastal boundary segments from board edges with one adjacent hex. Create layered cliff, beach, turf, and shallow-water rings, then place gameplay terrain above the shell.

- [ ] **Step 4: Build real animated water**

Use a subdivided plane, time uniform, two-direction normal distortion, depth color, restrained specular light, and shoreline foam segments. Pause non-essential movement for reduced motion.

- [ ] **Step 5: Measure the foundation**

Capture frame pacing for 90 frames at 1440×900. Expected: p95 below 20 ms on the available machine and no WebGL warnings.

### Task 6: Author terrain archetypes, props, ports, and pieces

**Files:**
- Create: `src/scene/Terrain.tsx`
- Create: `src/scene/Props.tsx`
- Create: `src/scene/Pieces.tsx`
- Modify: `src/scene/Island.tsx`
- Modify: `src/scene/GameScene.tsx`

- [ ] **Step 1: Build six readable terrain archetypes**

Use deterministic seeded variation and terrain-specific elevation. Keep borders flat enough for roads and targets while central silhouettes carry the terrain identity.

- [ ] **Step 2: Instance repeated props**

Trees, crops, grass, sheep, rocks, and foam use shared geometries/materials and `InstancedMesh`. Update instance matrices once per board seed.

- [ ] **Step 3: Add one landmark per terrain family**

Logging shed, windmill, shepherd shelter, kiln, mine entrance, and desert ruin establish authored identity without filling every tile with unique meshes.

- [ ] **Step 4: Rebuild gameplay objects**

Render beveled roads, detailed settlements/cities, physical ports and tokens, robber, dice, boats, and award plaques at a consistent scale. Keep hit targets separate from visual meshes.

- [ ] **Step 5: Compare against the concept**

At native 1440×900 inspect silhouette, depth, coastline, material separation, scale, label size, and camera. Fix every high-impact drift before UI work continues.

### Task 7: Rebuild the match HUD, coaching, dialogs, and feedback

**Files:**
- Modify: `src/ui/Hud.tsx`
- Modify: `src/ui/Dialogs.tsx`
- Create: `src/ui/Coach.tsx`
- Create: `src/ui/Notifications.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Make phase and next action literal**

Show active player, setup round/turn phase, next required action, and one contextual why line. Reveal controls progressively.

- [ ] **Step 2: Preserve essential public state on mobile**

Keep last roll, public score, hand counts, awards, agent state, and reachable event history. Reflow into compact strips/drawers; do not hide the information.

- [ ] **Step 3: Fix the shared modal once**

Add initial focus, Escape close when allowed, focus trap, background inertness, and focus restoration. Keep locked reducer phases non-dismissable.

- [ ] **Step 4: Add causal feedback**

Animate changed wallet counts, producing tiles, accepted/rejected trade, build completion, card play, robber steal, awards, invalid reasons, and agent status.

- [ ] **Step 5: Validate all three viewports**

At 1440×900, 1280×720, and 390×844 confirm zero overflow, no obscured target, 44 px touch targets, visible focus, and understandable disabled states.

### Task 8: Implement real domestic offers and spectator control

**Files:**
- Modify: `src/game/types.ts`
- Modify: `src/game/engine.ts`
- Modify: `src/game/bot.ts`
- Modify: `src/game/useGame.ts`
- Modify: `src/ui/Dialogs.tsx`
- Modify: `src/ui/Hud.tsx`

- [ ] **Step 1: Add pending trade state and actions**

```ts
| { type: 'propose-domestic-trade'; trade: DomesticTrade }
| { type: 'accept-domestic-trade' }
| { type: 'reject-domestic-trade' }
```

The reducer changes actor to the target while the offer is pending, then returns to the proposer after response.

- [ ] **Step 2: Let every controller respond through legal actions**

Human, bot, and local agent see the same accept/reject actions in their view. The UI never probes another hand to decide availability.

- [ ] **Step 3: Separate spectator mode from playback state**

Use `spectatorMode` plus `spectatorPaused`. Pause cancels pending automation before every controller. A pace selector changes delay only; it never changes reducer state.

- [ ] **Step 4: Prove pause/resume**

Pause during a bot turn and agent turn, wait longer than the selected pace, and verify revision does not change. Resume and verify exactly one action advances.

### Task 9: Harden and verify the local-agent bridge

**Files:**
- Modify: `server/agent-bridge.mjs`
- Create: `server/agent-bridge.check.mjs`
- Modify: `src/game/useGame.ts`
- Modify: `src/ui/Hud.tsx`
- Modify: `docs/LOCAL_AGENTS.md`

- [ ] **Step 1: Strictly allowlist the incoming view**

Reject unknown top-level fields, invalid phase/controller values, oversized arrays, missing legal action shapes, and requests without an allowed Origin.

- [ ] **Step 2: Bound the process lifecycle**

Allow one in-flight agent process, cap stdout/stderr by bytes, kill on timeout and request close, delete the temporary directory, and return generic stable error codes.

- [ ] **Step 3: Expose explicit client status**

`useGame` records disconnected, connecting, connected, thinking, selected, applied, timeout, invalid, fallback, and fatal. HUD and event log make each transition visible.

- [ ] **Step 4: Verify a real Codex CLI process**

Resolve the current installed CLI and mandated `gpt-5.6-sol` model before launch. Start the bridge with a fixed read-only/no-tool Codex command, capture external health, process identity, redacted stdin, selected legal action, matching revision, and the browser-applied event.

- [ ] **Step 5: Verify failures**

Run fixed timeout, invalid JSON/illegal action, and non-zero exit runners. Browser must show the specific failure and fallback or fatal result without silently stalling.

### Task 10: Finish victory, rematch, accessibility, and sound

**Files:**
- Create: `src/audio/useGameAudio.ts`
- Modify: `src/ui/Journey.tsx`
- Modify: `src/ui/Dialogs.tsx`
- Modify: `src/ui/Hud.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Build the victory sequence**

Show winner, final standings, Longest Road, Largest Army, decisive events, controller identities, Rematch, and Return to title. The scene focuses the winner and plays a reduced-motion-safe celebration.

- [ ] **Step 2: Add a minimal sound set**

Use original/generated dice, resource, build, card, robber, trade, award, and victory cues. Start audio only after a user gesture and provide a persistent mute control.

- [ ] **Step 3: Complete keyboard and reduced-motion behavior**

Primary actions, menus, dialogs, placement confirmation, Camera reset, spectator pause, and rules remain keyboard reachable. Reduced motion disables camera travel, flights, pulses, and decorative water displacement while preserving state feedback.

### Task 11: Complete browser playthrough and visual convergence

**Files:**
- Create/update: `work/rebuild-audit/*.png`
- Create: `work/rebuild-audit/issue-registry.md`
- Create/update: `outputs/katan-*.png`

- [ ] **Step 1: Exercise the required desktop journey**

Title, configuration, introduction, setup, roll, production, road, settlement, city, domestic trade, maritime trade, development purchase, every active card, seven, discard, robber, victim, steal, real agent, failure fallback, spectator pause/resume, victory, summary, rematch, and return to title.

- [ ] **Step 2: Repeat essential mobile interactions**

At 390×844 repeat title/configuration, setup placement, roll, build, modal use, spectator pause, and victory summary.

- [ ] **Step 3: Run native-resolution concept comparisons**

Compare composition, camera, scale, terrain silhouette, materials, coastline, water, lighting, typography, hierarchy, interaction state, and responsive behavior. Record every defect and close all high-severity items.

- [ ] **Step 4: Capture final screenshots**

Save desktop title, onboarding, active-game, agent, spectator, victory, and mobile screenshots under `outputs/`.

### Task 12: Final validation and independent audit

**Files:**
- Modify: `README.md`
- Modify: `docs/LOCAL_AGENTS.md`
- Create: `work/rebuild-audit/final-audit.md`

- [ ] **Step 1: Run the validation commands**

```bash
npm test
npm run check:integrity
npm run typecheck
npm run lint
npm run build
npm audit --omit=dev
node server/agent-bridge.check.mjs
```

Expected: all exit 0 with no warning promoted by the audit.

- [ ] **Step 2: Measure final runtime**

Record load resources, JS heap, WebGL renderer, drawing buffer, 90-frame mean/p95/max, console warnings/errors, failed requests, and overflow at all viewports.

- [ ] **Step 3: Run an independent adversarial audit**

The reviewer inspects the actual browser and source for concept fidelity, flat geometry, scale/material drift, target projection, resize, UI overlap, onboarding dead ends, rules, animation/state races, privacy, agent failures, spectator pacing, missing assets, draw-call pressure, and frame collapse.

- [ ] **Step 4: Close only with complete evidence**

Update `README.md` with exact commands and URL. Keep the goal active if any explicit requirement lacks direct evidence or any high-severity defect remains.

