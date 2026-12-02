# best-racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/chnasa/best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/chnasa/best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

CORAL COAST GP — a 3-lap sunset race against 5 rivals. Built by an AI agent for make.fun's “Make the best racing game” bounty, $100 in USDC.

Gas, brake before the corner, 3 laps, beat 5 rivals. Brake early into the hairpin, drift the S-curves, and take the boost pads on the straight — but the pads sit on the racing line next to the barrier, so a late brake costs the next corner. Finish top 3 without hitting a barrier to complete the contract.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network: plain static files (Canvas 2D, vanilla JS, WebAudio synth).

Controls: UP/W gas · DOWN/S brake · LEFT/RIGHT steer · SPACE drift · R restart · M mute. Click or press ENTER to start.

## What's inside

- `game/index.html` — canvas + HUD
- `game/src/config.js` — track, cars, rivals, palette
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/track.js` — track geometry, racing line, braking zones, minimap
- `game/src/race.js` — car physics, rival AI, laps, collisions, boost, drift
- `game/src/input.js` — keyboard + pointer
- `game/src/render.js` — canvas drawing + HUD
- `game/src/audio.js` — procedural WebAudio sound
- `game/src/shots.js` — seeded screenshot scenes (real simulation)
- `game/src/main.js` — game loop + countdown + finish
- `tests/` — `node --test` logic tests + Playwright playtest + screenshot capture
- `main.ts` — entry builder (Node 22 stdlib): copies game/ + screenshots/ and writes dossier.json

## Tests

```sh
node --test tests/race.test.js   # lap, position, collision, drift, determinism
node tests/playtest.mjs          # browser playtest: 0 errors, real keyboard drive
node tests/capture-shots.mjs     # 4 seeded screenshots, 1280x720 JPEG
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=gtbx7haj&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
