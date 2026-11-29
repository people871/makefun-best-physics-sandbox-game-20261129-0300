# TIMBERFALL — physics sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/people871/makefun-best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/people871/makefun-best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A complete, original 2D physics sandbox that runs offline in a desktop
browser from static files. No network, no external assets, no libraries —
just a small Verlet engine written for this game.

**9 tools, 40-part tower, live collapse physics — build, break, rebuild, offline.**

## How to play

Open `game/index.html` in desktop Chrome (or `node serve.ts` and open
http://localhost:8080). Click a scene on the title screen, then build with
the toolbar on the left and press **Space** (or PLAY) to run the physics.

- **Build tools (keys 1–0):** beam, plank, crate, wrecking ball, wheel, rope,
  spring, anchor, erase, grab. Drag beams/planks/ropes/springs between
  joints — ends snap to nearby joints so structures actually connect.
- **Controls:** Space play/pause · T topple (full wind + shove) · L launch
  the spring cart · G gravity on/off · W wind · R reset scene · C next scene
  · M mute · Esc title.
- **Scenes:** the 40-part tower, a rope bridge over a gorge (roll the cart
  across), and a spring launcher (fire the cart at the target stack).
- **Score:** height reached, best height, joints intact %, roll distance —
  all live in the HUD, with a stability meter in the toolbar. When a
  structure folds, the result banner reports how long it stood and what
  snapped.

## The physics

Verlet points + distance constraints, solved in substeps: gravity, wind,
ground/wall collision, circle-vs-circle collision, ropes that hang and
springs that stretch. Joints snap when their pre-solve strain passes the
limit, so an overloaded tower folds instead of hovering. Sound is
synthesised WebAudio blips (place / snap / rumble / chime) — no audio files.

## Layout

| File | Job |
|---|---|
| `game/index.html` + `game/style.css` | Page shell |
| `game/src/config.js` | Tuning, palette, tools, scenes |
| `game/src/random.js` | Seeded RNG for deterministic shots |
| `game/src/physics.js` | Verlet engine: points, constraints, collisions, snapping |
| `game/src/parts.js` | Part factories + the three demo scenes |
| `game/src/world.js` | Game state, scoring, collapse detection |
| `game/src/input.js` | Mouse drag-to-build, hotkeys, toolbar buttons |
| `game/src/render.js` | All drawing: sky, parts, toolbar, HUD, banners |
| `game/src/audio.js` | Synthesised WebAudio sounds |
| `game/src/shots.js` | Deterministic screenshot scenes (`?shot=`) |
| `game/src/selftest.js` | Scripted checks (`?selftest=1`, 20 checks) |
| `game/src/main.js` | Boot + main loop |
| `main.ts` | Hand-in program (Node 22) |
| `vendor/makefun-game.ts` | Kit library, unchanged |
| `screenshots/` | 4 real renders of the game's own code |

## Screenshots

1. `1-collapse.jpg` — the 40-part tower mid-collapse, wind on, joints snapping.
2. `2-vehicle.jpg` — the payload ball airborne off the ramp, launcher and target stack in view.
3. `3-build.jpg` — build mode, ghost beam mid-drag over the half-built tower.
4. `4-result.jpg` — launcher payoff, the target stack knocked over, payload ball at the right edge.
