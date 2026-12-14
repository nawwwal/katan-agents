# Rebuild acceptance record

## Final visual evidence

- Final title: `final-title-1280x720.png`, `final-title-390x844.png`
- Latest production title after the accessibility pass: `final-title-production-1440x900.png`, `final-title-after-a11y-390x844.png`
- Rebuilt island geometry at native desktop sizes: `island-grid-polished-1440x900.png`, `island-grid-polished-1280x720.png`
- Latest live production setup with the fitted island unobscured: `final-live-setup-production-1440x900.png`
- Final desktop History control without wallet overlap: `final-desktop-history-control-1440x900.png`
- Rebuilt island geometry and unobstructed setup controls at 390×844: `island-grid-polished-final-390x844.png`
- Human match at 1440×900: `human-action-1440x900-pbr.png`
- Final human road phase at 1440×900: `final-human-road-1440x900.png`
- Final mobile human setup at 390×844: `final-human-setup-390x844.png`
- Final mobile controller history at 390×844: `final-mobile-history-390x844.png`
- Live real local-agent decision at 1280×720: `final-live-real-agent-1280x720.png`
- Automated match at 1280×720: `match-final-1280x720.png`
- Human match at 390×844: `human-action-390x844-v2.png`
- Four-player spectator layout at 390×844: `four-player-390x844.png`
- Guided placement preview: `placement-preview-1280x720.png`, `placement-preview-390x844.png`
- Production choreography: `match-final-1440x900-v2.png`, `production-choreography-1280x720.png`
- Multi-card trade composer and exchange: `multi-card-trade-1280x720.png`, `trade-choreography-1280x720.png`
- Victory: `final-four-player-victory-1280x720.png`, `victory-summary-390x844.png`
- Reduced-motion comparison: `reduced-motion-final-a.png`, `reduced-motion-final-b.png`

## Browser scenarios exercised

- title → Play configuration → introduction → guided two-settlement snake setup → first roll → action phase;
- human seat → Spectate → pause with unchanged revision → Take seat without losing the match;
- title → Watch Agents → external Codex setup action → pause during the live child process → healthy bridge → resume and apply;
- bridge unavailable → the exact visible status `Fallback used · Bot chose roll dice` → bridge restored → `Connected · Heuristic bridge` without losing the match;
- deliberately slow local-agent request → Pause → child abort → truthful `Waiting · Decision stopped before completion` status with revision unchanged;
- stale-bridge trade-loop reproduction → bridge restart from current source → end-turn priority restored → uninterrupted spectator victory at 10 VP;
- pending settlement, road, city, and robber placement preview with confirm/cancel;
- production roll with tile-to-building particles and per-player public allocation summary;
- seven, discard path, robber move, victim selection, and random steal;
- deterministic desktop seven-roll regression: the suggested robber shortcut remained the center hit target, the contextual coach cleared the complete dice-plus-suggestion turn panel by 10 px, confirmation opened, a victim was selectable, and the steal reached the public event log;
- arbitrary 1-for-2 domestic offer, automated response, multi-card exchange animation, maritime trade, and counteroffer engine checks;
- build, development purchase/play reveal, Longest Road/Largest Army scoring, and active-turn victory;
- full all-bot game to the 390×844 victory screen, rematch, and return to title;
- mobile History dialog with durable public timeline and controller/local-agent status;
- zero-human Play configuration guard;
- reduced-motion emulation: CSS animation/transition durations resolved to one microsecond, the scene motion flags updated, and two native frames 1.6 seconds apart were byte-for-byte identical.
- accessibility-tree inspection after hiding the decorative WebGL/HTML token layer: title output contains one `KATAN` region, heading, primary actions, summary, and footer, with no terrain-token noise; an empty live setup exposes all 54 legal settlement corners as labelled board-target buttons.

## Measured rendering

Measured in the in-app browser on Apple M5 Pro with native viewport captures:

| Viewport | Average | p95 frame | Heap |
|---|---:|---:|---:|
| 1440×900 | 119.9 FPS | 10.3 ms | 34.2 MB |
| 1280×720 | 119.9 FPS | 9.3 ms | 44.9 MB |
| 390×844 | 119.9 FPS | 9.2 ms | 22.8 MB |

Mobile disables the ongoing 1024-pixel directional shadow pass while retaining the one-frame contact grounding, authored materials, lighting, and every gameplay object.

The pointy-top board uses an exact `sqrt(3)` neighbor-center distance. The radius-`0.997` tile bodies leave a 0.005196-world-unit seam; the inset radius-`0.994` textured caps leave 0.010392, projected at roughly 0.50–0.99 desktop pixels and 0.29–0.57 mobile pixels. All 42 neighbor pairs share exactly one edge, the radius-`1` base closes the body beneath them, and the coast keeps at least a 0.253-world-unit shoulder around every boundary vertex. This avoids z-fighting without the malformed gaps or overlap present in the discarded grid.

## Runtime and rules acceptance

- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npm audit --omit=dev`
- `npx tsx work/qa/randomized-engine-soak.ts`
- 24 deterministic 3/4-player simulations, 12,471 engine-validated actions, resource conservation, piece limits, and victory;
- 200 randomized 3/4-player matches and 239,752 additional validated actions across setup, discard, robber/victim, Road Building, Year of Plenty, Monopoly, maritime trade, development, build, award, and victory phases;
- five consecutive strict bridge regression passes;
- real Codex CLI `0.144.3` bridge child observed live with model `gpt-5.6-sol`, read-only/ephemeral isolation, and all execution/browser/memory/multi-agent tools disabled;
- three isolated real-agent decisions returned legal revision `0` setup actions, including `place-settlement` at `v18`, `v34`, and `v14`; the final child command and native process were captured while in flight;
- live pause aborted the Codex child, left the bridge `ready`, and resume advanced exactly one current revision.
- `restart` is rejected before `game-over`, so a client cannot reset a live match through the otherwise legal-action contract.
- adversarial inherited-pipe grandchild reproduction now returns `504 agent_timeout` in 1,313 ms, immediately restores bridge health to `ready`, and leaves later decisions unwedged;
- desktop History opens from the visible Event log header; at ≤1100 px the log hides and the separate 44 px History control remains clear of the stacked, left-aligned resource wallet;
- every visible non-board control passed a center-point hit test with zero horizontal overflow at 1280×720 and 390×844; the mobile action controls measure 66×62 px and all five utility controls measure 44×48 px;
- adversarial breakpoint passes at 520×844, 521×844, 600×844, 820×844, 821×844, and 844×844 found and closed the narrow dice/panel collision, intermediate wallet/control collision, three- and four-seat local-agent-card overlap, and mobile confirmation/transition overlap; a follow-up 22-width sweep from 320 through 1440 px found no clipped, covered, or overflowing utility control, including the wrapped extreme-width spectator row and its 76×44 px pace select;
- at 320×844 the rules modal keeps 9.6 px side margins, a reachable 44 px close control, and an internally scrollable body with no page overflow;
- while a mobile dice result is visible, the next local-agent decision card is temporarily suppressed and returns when the 1.45-second dice presentation ends, so the two status layers never cover each other;
- domestic-trade selects, quantity fields, counteroffer controls, and close/send actions remain at least 44 px tall on mobile;
- the current human seat uses the grammatically correct live status `You are thinking`; named automated seats retain `<name> is thinking`;
- legal mobile settlement and road meshes use larger invisible raycast-only volumes while retaining the authored small visual markers; Three.js confirms invisible materials remain raycastable without an added render pass.

Independent visual, accessibility, rules, bridge-security, UI-source, and production-readiness audits reported no remaining reproducible high- or medium-severity defect after remediation. The production build is intentionally root-hosted: its absolute `/assets` and `/agent-api` paths require equivalent root routing when deployed.

The final production payload is 2,199,317 bytes across 16 files (2.44 MB of filesystem allocation). The main JavaScript is 1,182,769 bytes raw and 322,555 bytes through Node zlib; the CSS is 45,204 bytes raw and 10,758 bytes through Node zlib. Vite's build report rounds its own gzip calculation to 325.50 kB and 10.87 kB respectively. All 16 built files served with correct MIME types; a fresh CDP reload observed the document, CSS, JavaScript, ocean, and six terrain albedos with no failed requests, console entries, or runtime exceptions.
