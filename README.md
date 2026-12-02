[![Competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/zhumy0323-hue/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/zhumy0323-hue/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Ember Ridge Grand Prix

A complete, original top-down racing game for the [Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000) bounty. Pick one of three cars — the balanced Comet RS, the straight-line-fast Falcon GT, or the punchy Badger Rally — and race three laps around the Ember Ridge circuit against three rivals. Brake early for the hairpin, drift the S-bends, stay on the asphalt or the grass will eat your speed.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No network, no build step.

- **↑ / W** accelerate, **← → / A D** steer, **↓ / S / Space** brake
- **1 / 2 / 3** or click to pick a car on the title screen, **Enter** or **START RACE** to go
- **P** pause, **R** restart, **M** mute

The race has a 3-2-1 countdown start, live lap counter, best-lap tracking, race position, speed readout, minimap, checkpoints that stop shortcutting, off-track slowdown, drifting with skid marks and dust, car-to-car bumps, and a results table when you cross the line.

## Layout

- `game/` — the playable game as static files (`index.html` + `src/*.js`, no libraries)
- `game/src/config.js` — cars, circuit control points, race format
- `game/src/track.js` — circuit spline, distance table, nearest-point lookup
- `game/src/car.js` — car physics and the rival AI driver
- `game/src/world.js` — race state: countdown, laps, sectors, positions, particles
- `game/src/render.js` — canvas drawing, HUD, minimap, title and results screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — generated WebAudio engine hum, beeps and fanfare
- `game/src/shots.js` — staged screenshot scenes (real simulated play)
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — four real renders of the game (cover first)

## License

MIT — see `LICENSE`.
