// Staged screenshot scenes behind ?shot=race|start|drift|finish. Each one
// plays the real rules forward from a fresh race for a fixed number of
// steps, steered by the same rival driver that plays the game, so the
// frame is what real play looks like — and the same seed always gives the
// same frame.

import { RACE } from './config.js';
import { aiDrive } from './car.js';
import { SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS, startRace, stepWorld } from './world.js';

const STEP = 1 / 60;
const DRIVER = { lookAhead: 150, wobble: 0.05 };
/** The finish scene's driver takes the quicker line, so the player wins it. */
const FINISH_DRIVER = { lookAhead: 175, wobble: 0.02 };

/** Drive the player's car with the rival driver, as a competent player would. */
function autopilot(world) {
  const player = world.cars[world.playerIndex];
  return aiDrive(player, DRIVER, world.raceTime, world.rng);
}

/** A showboat driver: flat out, steering hard — it drifts every corner. */
function showboat(world) {
  const player = world.cars[world.playerIndex];
  const base = aiDrive(player, DRIVER, world.raceTime, world.rng);
  return { steer: Math.max(-1, Math.min(1, base.steer * 1.6)), throttle: 1, brake: false };
}

/** Run the countdown, then race `seconds` with `drive` steering the player. */
function runRace(world, seconds, drive) {
  let guard = 0;
  while (world.screen === SCREEN_COUNTDOWN && guard < 400) {
    guard += 1;
    stepWorld(world, { steer: 0, throttle: 0, brake: false }, STEP);
  }
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.screen !== SCREEN_RACE) break;
    stepWorld(world, drive(world), STEP);
  }
}

function settle(world) {
  for (const car of world.cars) car.shake = 0;
  world.message = '';
}

/**
 * Set `world` to the named scene and return the screen to draw.
 * Unknown names stage the cover race scene.
 */
export function stageShot(name, world) {
  if (name === 'start') {
    startRace(world, 0);
    runRace(world, 1.4, autopilot);
    world.message = '';
    settle(world);
    return SCREEN_RACE;
  }
  if (name === 'drift') {
    startRace(world, 1);
    // Race on until the player is sliding through a corner at speed.
    runRace(world, 20, autopilot);
    let guard = 0;
    while (guard < 60 * 40) {
      guard += 1;
      stepWorld(world, showboat(world), STEP);
      const player = world.cars[world.playerIndex];
      if (player.drifting && player.speed > 170) break;
      if (world.screen !== SCREEN_RACE) break;
    }
    settle(world);
    return SCREEN_RACE;
  }
  if (name === 'finish') {
    startRace(world, 1);
    const finishDrive = (w) => aiDrive(w.cars[w.playerIndex], FINISH_DRIVER, w.raceTime, w.rng);
    runRace(world, 600, finishDrive);
    // If the autopilot has not finished in ten minutes of race time,
    // force the results screen from wherever the race stands.
    if (world.screen !== SCREEN_RESULTS) {
      const player = world.cars[world.playerIndex];
      if (!player.finished) {
        player.finished = true;
        player.finishTime = world.raceTime;
        player.lap = RACE.laps;
      }
      world.raceOver = true;
      world.screen = SCREEN_RESULTS;
    }
    settle(world);
    return SCREEN_RESULTS;
  }
  // Cover: lap two, up to speed, a rival close by if one is.
  startRace(world, 2);
  runRace(world, 24, autopilot);
  let guard = 0;
  while (guard < 60 * 75) {
    guard += 1;
    stepWorld(world, autopilot(world), STEP);
    const player = world.cars[world.playerIndex];
    if (player.lap >= 2 && player.speed > 180) break;
    if (world.screen !== SCREEN_RACE) break;
  }
  settle(world);
  return SCREEN_RACE;
}
