# QA

## Checks

**Every rules or state question.** The engine is a pure reducer, so a thousand matches
cost a second. If the answer is derivable from `GameState`, it is answered here,
not in a browser.

| Check | Question |
|---|---|
| `check:board` | Board generation, adjacency constraints, harbours |
| `check:engine` | Setup deals two settlements and two roads, first roll produces |
| `check:rules` | Supply shortage, development timing, road interruption, maritime rates |
| `check:integrity` | Redaction: no seed, no opponent hand, no private stream |
| `check:simulation` | 24 complete matches, resource conservation, piece limits |
| `check:qa-rules` | Turn flow, four trades in one turn, discard-on-seven, robber and victim, determinism and replay, whole-match bookkeeping |
| `check:qa-assets` | Every sound id has a synth cue and every card image resolves to a real file |
| `check:dice-fairness` | The dice are fair |
| `check:budget` | Bytes per agent decision |

All of it runs in `npm test`.

## Playing by hand

A game needs three people. To fill the other seats with test players:

```bash
npm run rooms              # the room server
npm run dev                # the site
npm run mates -- ROOMCODE  # seats Marlow and Ansel, who play until you press Ctrl+C
```

Open a room in the browser first and use the code it shows. For a table of four, add `3`
after the code. `?ui=match`, `?ui=crowd`, `?ui=robbed` and the other stages in `App.tsx`
open a finished board without a game.

## Adding a check

- About the rules? Add it to `src/game/qa.check.ts`.
- About a file on disk? Add it to `scripts/qa/assets.check.ts`.
- About how it looks or feels? Open the game and look.
