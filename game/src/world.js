// The race itself: screens, countdown, laps, positions, particles and
// skid marks. The world owns the four cars and the clock; rendering and
// input live in their own files.

import { CAR_SPECS, KMH, RACE, RIVALS } from './config.js';
import { aiDrive, angleDiff, CAR_LENGTH, CAR_WIDTH, collideCars, makeCar, stepCar } from './car.js';
import { makeRng } from './rng.js';
import { CENTRELINE, distanceAt, TRACK_LENGTH } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_RESULTS = 'results';

const STEP = 1 / 60;

function formatTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export { formatTime };

/** A fresh race world, waiting on the title screen. */
export function createWorld() {
  return {
    screen: SCREEN_TITLE,
    cars: [],
    playerIndex: 0,
    selectedCar: 0,
    raceTime: 0,
    countdown: RACE.countdownSeconds,
    countdownShown: 3,
    message: '',
    messageUntil: 0,
    particles: [],
    skids: [],
    rng: makeRng(20261202),
    raceOver: false,
    resultsAt: 0,
    finalLapAnnounced: false,
    beeped: 0,
  };
}

/** Place the four cars on the grid for the chosen player car. */
export function startRace(world, carIndex) {
  const cars = [];
  const playerSpec = CAR_SPECS[carIndex];
  cars.push(makeCar(playerSpec, playerSpec.colour, playerSpec.dark, 'You', 0));
  for (let i = 0; i < RIVALS.length; i += 1) {
    const r = RIVALS[i];
    const spec = CAR_SPECS[r.spec];
    cars.push(makeCar(spec, r.colour, r.dark, r.name, i + 1));
  }
  world.cars = cars;
  world.playerIndex = 0;
  world.selectedCar = carIndex;
  world.screen = SCREEN_COUNTDOWN;
  world.raceTime = 0;
  world.countdown = RACE.countdownSeconds;
  world.countdownShown = 3;
  world.particles = [];
  world.skids = [];
  world.raceOver = false;
  world.finalLapAnnounced = false;
  world.beeped = 0;
  world.message = '';
  world.rng = makeRng(20261202 + carIndex * 7919);
  return world;
}

/** Lap/sector bookkeeping for one car after it moves. */
function updateProgress(world, car, dt) {
  const prev = car.progress;
  let now = distanceAt(car.trackIndex);
  // Unwrap the wrap-around so progress grows monotonically through the line.
  if (now < prev - TRACK_LENGTH / 2) now += TRACK_LENGTH;
  if (now > prev + TRACK_LENGTH / 2) now -= TRACK_LENGTH;
  const delta = now - prev;
  car.progress = now;
  const sectorLength = TRACK_LENGTH / RACE.sectors;
  const sector = Math.floor(now / sectorLength) % RACE.sectors;
  if (sector === car.nextSector % RACE.sectors && delta >= 0) {
    car.nextSector += 1;
  }
  // Crossing the line with every sector visited completes a lap.
  if (prev > TRACK_LENGTH * 0.75 && now < TRACK_LENGTH * 0.25 + TRACK_LENGTH && delta > 0 && now >= TRACK_LENGTH && car.nextSector >= RACE.sectors) {
    car.progress -= TRACK_LENGTH;
    car.nextSector = 1;
    if (car.lap < RACE.laps) {
      const lapTime = world.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lastLap = lapTime;
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap += 1;
      car.lapStart = world.raceTime;
      if (car === world.cars[world.playerIndex]) {
        world.message = car.lap === RACE.laps ? 'FINAL LAP' : `LAP ${car.lap}`;
        world.messageUntil = world.raceTime + 2.2;
        if (car.lap === RACE.laps) world.finalLapAnnounced = true;
      }
    } else if (!car.finished) {
      const lapTime = world.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lastLap = lapTime;
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      car.finished = true;
      car.finishTime = world.raceTime;
    }
  }
  car.totalProgress = (car.lap - 1) * TRACK_LENGTH + car.progress + (car.finished ? TRACK_LENGTH : 0);
}

/** Current running order: finished cars by finish time, the rest by progress. */
export function runningOrder(world) {
  return [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
}

export function playerPosition(world) {
  const order = runningOrder(world);
  return order.indexOf(world.cars[world.playerIndex]) + 1;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export { ordinal };

function spawnDust(world, car) {
  const backX = car.x - Math.cos(car.heading) * CAR_LENGTH * 0.5;
  const backY = car.y - Math.sin(car.heading) * CAR_LENGTH * 0.5;
  for (let i = 0; i < 2; i += 1) {
    world.particles.push({
      x: backX + (world.rng() - 0.5) * 14,
      y: backY + (world.rng() - 0.5) * 14,
      vx: (world.rng() - 0.5) * 30,
      vy: (world.rng() - 0.5) * 30,
      life: 0.55,
      max: 0.55,
      size: 5 + world.rng() * 7,
      colour: car.offTrack ? '#c9b18a' : '#8a8f96',
    });
  }
  if (world.particles.length > 420) world.particles.splice(0, world.particles.length - 420);
}

function addSkid(world, car) {
  const backX = car.x - Math.cos(car.heading) * CAR_LENGTH * 0.5;
  const backY = car.y - Math.sin(car.heading) * CAR_LENGTH * 0.5;
  const px = -Math.sin(car.heading);
  const py = Math.cos(car.heading);
  for (const side of [-1, 1]) {
    world.skids.push({
      x: backX + px * side * (CAR_WIDTH * 0.36),
      y: backY + py * side * (CAR_WIDTH * 0.36),
      heading: car.heading,
      life: 5,
    });
  }
  if (world.skids.length > 900) world.skids.splice(0, world.skids.length - 900);
}

/**
 * Advance the world one fixed step. `drive` is the player's input; the
 * rivals drive themselves. Returns an event string for sound cues:
 * 'beep', 'go', 'finish' or ''.
 */
export function stepWorld(world, drive, dt) {
  let event = '';
  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdown -= dt;
    const shown = Math.ceil(world.countdown);
    if (shown !== world.countdownShown && shown > 0) {
      world.countdownShown = shown;
      event = 'beep';
    }
    // Epsilon: 180 fixed steps of 1/60 never land exactly on zero.
    if (world.countdown <= 1e-6) {
      world.screen = SCREEN_RACE;
      world.raceTime = 0;
      for (const car of world.cars) car.lapStart = 0;
      event = 'go';
    }
    return event;
  }
  if (world.screen !== SCREEN_RACE) return event;

  world.raceTime += dt;
  const player = world.cars[world.playerIndex];
  for (let i = 0; i < world.cars.length; i += 1) {
    const car = world.cars[i];
    if (car.finished) continue;
    const input = i === world.playerIndex ? drive : aiDrive(car, RIVALS[i - 1], world.raceTime, world.rng);
    const drifting = stepCar(car, input, dt);
    updateProgress(world, car, dt);
    if (drifting) addSkid(world, car);
    if (car.offTrack && car.speed > 60) spawnDust(world, car);
    if (car.drifting && car.speed > 120) spawnDust(world, car);
  }
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      if (collideCars(world.cars[i], world.cars[j])) event = 'bump';
    }
  }
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const s of world.skids) s.life -= dt;
  world.skids = world.skids.filter((s) => s.life > 0);

  if (player.finished && !world.raceOver) {
    world.raceOver = true;
    world.resultsAt = world.raceTime + 1.6;
    event = 'finish';
  }
  if (world.raceOver && world.raceTime >= world.resultsAt) {
    world.screen = SCREEN_RESULTS;
  }
  return event;
}

/** Speed of the player's car in km/h, for the HUD. */
export function playerKmh(world) {
  const player = world.cars[world.playerIndex];
  if (!player) return 0;
  return Math.round(Math.abs(player.speed) * KMH);
}

export { STEP, CENTRELINE };
