# Architecture

Three layers with one-way dependencies: `ui -> core -> data`. The `electron/` shell only wraps `ui`.

```
src/
  core/   pure simulation, no DOM, no Date.now, no Math.random
  data/   content tables (plain objects), no logic beyond lookups
  ui/     DOM rendering and input, reads state, sends actions
electron/ main.js, preload.js, steam.js (bridge, optional at runtime)
tools/    sim.js (balance sim), build.js (validate and copy to dist)
tests/    node:test files
docs/
```

## core

- `rng.js`: seeded PRNG (mulberry32). `createRng(seed)` returns `{ next(), int(min,max), pick(arr), chance(p), getState(), setState(s) }`. The RNG state is stored in the save so reloads are deterministic.
- `state.js`: `createState(seed)` returns a plain JSON-serializable object. No classes, no functions inside state.
- `tick.js`: `tick(state, dtSeconds, ctx)` advances the game by a fixed step. `ctx` holds `{ rng, data }`. Offline progress calls `tick` in coarse steps with a cap.
- `economy.js`: production, costs, cost scaling (`base * growth^owned`), layoffs, unrest, heat.
- `actions.js`: player commands (buy, deploy, layoff, reboot, play poker hand, spin slots). Each returns `{ ok, reason }` and mutates state only on success.
- `gamble.js`: Venture Poker and Token Slots, using the injected RNG and the odds in `data/gamble.js`.
- `endings.js`: evaluates ending conditions each tick.
- `save.js`: `serialize(state)`, `deserialize(json)` with a `version` field and migration table.

## data

`models.js`, `jobs.js`, `upgrades.js`, `events.js`, `endings.js`, `gamble.js`, `branding.js`. All content is data so balance changes need no logic changes. `branding.js` maps internal ids (`claude`, `codex`, `grok`, `gemini`) to display names, so names can be swapped for parody names with one flag (see `RISKS.md`).

## RNG injection

No core function may call `Math.random` or `Date.now`. Every function that needs randomness takes `ctx.rng`. Every function that needs time takes `dt` or `now` as an argument. Consequences:

- Tests build a `ctx` with a fixed seed and assert exact outcomes.
- The balance simulator runs many seeds and reports distributions.
- Gambling outcomes cannot be influenced by save scumming, because the RNG state is in the save file.

## ui

`ui/main.js` creates state, runs a `requestAnimationFrame` loop that accumulates real elapsed time and calls `tick` with a fixed 0.25 s step. Rendering is throttled to 4 per second. UI modules take a document-like object as a parameter so a minimal fake DOM can drive smoke tests.

## Testing strategy

- Unit tests per core module.
- Data validation tests (every id referenced exists, costs positive, four mandatory models present).
- Determinism test: same seed and same actions give identical state.
- `npm run sim` plays a full run with a scripted strategy and writes `docs/BALANCE_REPORT.md`.
