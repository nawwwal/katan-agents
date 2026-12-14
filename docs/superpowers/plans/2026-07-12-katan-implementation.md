# Katan Browser Game Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and visually verify a polished local-first 3D base-game implementation with human, bot, spectator, and localhost-agent controllers.

**Architecture:** A pure TypeScript action reducer owns authoritative serializable state. React renders DOM HUD from that state; React Three Fiber renders the board and maps pointer input to the same action union. A Node-stdlib localhost bridge can return one validated external-agent action without exposing process control to the browser.

**Tech Stack:** React 19, TypeScript, Vite, Three.js, React Three Fiber, Drei, Node standard library, CSS.

---

### Task 1: Project shell and generated assets

**Files:**
- Create: `package.json`, `index.html`, `vite.config.ts`, `tsconfig*.json`
- Create: `src/main.tsx`, `src/styles.css`
- Use: `public/assets/*.png`

- [ ] Scaffold the smallest React 19 + Vite TypeScript app.
- [ ] Install only React, React DOM, Three.js, React Three Fiber, and Drei.
- [ ] Add scripts for dev, test, typecheck, lint, build, preview, and bridge.
- [ ] Render the game shell as the first screen and load the generated ocean/resource assets.
- [ ] Run `pnpm typecheck`; expect exit 0.

### Task 2: Board topology and rule types

**Files:**
- Create: `src/game/types.ts`
- Create: `src/game/board.ts`
- Create: `src/game/board.check.ts`

- [ ] Define resource, terrain, player, piece, phase, action, event, and state types.
- [ ] Generate 19 axial hexes in 3-4-5-4-3 rows.
- [ ] Deduplicate the 54 vertices and 72 edges from hex corners.
- [ ] Derive vertex neighbors, incident edges, adjacent hexes, coastal edges, and harbor anchors.
- [ ] Add a runnable check for counts, symmetric adjacency, terrain multiset, token multiset, and no 6/8 adjacency.
- [ ] Run the check once before implementation to observe the missing-module failure, then again after implementation; expect pass.

### Task 3: Deterministic rules engine

**Files:**
- Create: `src/game/engine.ts`
- Create: `src/game/engine.check.ts`

- [ ] Implement seeded initialization, snake setup, and second-settlement resources.
- [ ] Implement revisioned action application and legal-action projection.
- [ ] Implement dice, production, bank shortage, seven discard, robber, victim selection, and steal.
- [ ] Implement costs, piece limits, roads, settlements, cities, and development-card draws.
- [ ] Implement domestic proposals and maritime trade rates.
- [ ] Implement Knight, Road Building, Year of Plenty, Monopoly, and victory cards.
- [ ] Implement Longest Road, Largest Army, score, and active-turn win.
- [ ] Run one scenario check covering every branch above; expect pass.

### Task 4: Human and bot controllers

**Files:**
- Create: `src/game/bot.ts`
- Create: `src/game/useGame.ts`

- [ ] Expose a React hook around the reducer with one `submit(action)` entry point.
- [ ] Create redacted player views and concrete legal-action descriptors.
- [ ] Implement a deterministic heuristic bot that chooses only from legal actions.
- [ ] Add bounded bot delays and cancellation when state changes.
- [ ] Verify a bot-only game advances without illegal-action errors.

### Task 5: 3D board

**Files:**
- Create: `src/scene/GameScene.tsx`
- Create: `src/scene/TerrainTile.tsx`
- Create: `src/scene/Pieces.tsx`

- [ ] Build a fixed orthographic camera with bounded zoom and reset.
- [ ] Render raised hex slabs with terrain-specific geometry, color, texture detail, and shared materials.
- [ ] Render tokens, harbors, robber, roads, settlements, and cities from engine state.
- [ ] Render legal vertex/edge/hex targets with accessible hover and click behavior.
- [ ] Add restrained tile lift, token pulse, resource flight, and agent intent cues.
- [ ] Respect reduced motion and use on-demand rendering outside animations.

### Task 6: HUD and game dialogs

**Files:**
- Create: `src/App.tsx`
- Create: `src/ui/Hud.tsx`
- Create: `src/ui/Dialogs.tsx`
- Create: `src/ui/Icons.tsx`

- [ ] Implement the concept's title/turn plaque, player rail, event log, resource wallet, and action tray.
- [ ] Implement build, trade, card, discard, robber, victim, rules, and victory surfaces.
- [ ] Give every control real state behavior, focus styling, labels, and minimum 44 px targets.
- [ ] Add spectator mode and responsive desktop/mobile layouts without obscuring the board.

### Task 7: Local agent bridge

**Files:**
- Create: `server/agent-bridge.mjs`
- Create: `docs/AGENTS.md`

- [ ] Bind to `127.0.0.1` and validate exact localhost origins.
- [ ] Accept only versioned redacted views and return one JSON action.
- [ ] Ship an allowlisted heuristic runner and an external-runner adapter contract.
- [ ] Enforce timeout, output size, JSON validation, and process cleanup.
- [ ] Document how a local Codex/Claude adapter consumes `PlayerView` and returns `GameAction`.
- [ ] Smoke-test the heuristic endpoint with `curl`; expect one legal action.

### Task 8: Browser verification and handoff

**Files:**
- Create: `outputs/katan-game.png`
- Create: `README.md`

- [ ] Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build`; expect exit 0.
- [ ] Start the app and use the in-app browser for the full core loop.
- [ ] Verify desktop, 1440x900 concept-sized, and mobile viewports.
- [ ] Capture a fresh browser screenshot and inspect it with `view_image` beside the concept.
- [ ] Fix all material fidelity, overflow, interaction, and readability defects.
- [ ] Document local play, agent bridge, static hosting, and remote-room architecture.

