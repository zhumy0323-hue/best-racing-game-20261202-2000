// Car physics and the rival AI driver. One arcade model for every car:
// a velocity vector, engine force along the nose, steering that turns the
// nose, and lateral grip that bleeds off sideways slide — loose grip is a
// drift, with skid marks and dust to show for it.

import { RACE } from './config.js';
import { bendAhead, nearestOnTrack, pointAhead, roadHeading, TRACK_LENGTH } from './track.js';

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

/** A fresh car sitting on the grid, facing along the road. */
export function makeCar(spec, colour, dark, name, gridSlot) {
  const back = (TRACK_LENGTH - gridSlot * 46) % TRACK_LENGTH;
  const start = pointAhead(back, 0);
  const heading = roadHeading(start.index);
  // Grid slots stagger two abreast behind the line.
  const side = gridSlot % 2 === 0 ? -22 : 22;
  const nx = -Math.sin(heading);
  const ny = Math.cos(heading);
  return {
    spec,
    colour,
    dark,
    name,
    x: start.x + nx * side,
    y: start.y + ny * side,
    heading,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    braking: false,
    drifting: false,
    offTrack: false,
    trackIndex: start.index,
    progress: back,
    lap: 1,
    nextSector: 1,
    totalProgress: back,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    lapTimes: [],
    shake: 0,
  };
}

/** Wrap an angle to (-PI, PI]. */
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Advance one car a step. `drive` is { steer: -1..1, throttle: 0..1,
 * brake: bool }. Returns true while the car is sliding sideways hard
 * enough to lay rubber.
 */
export function stepCar(car, drive, dt) {
  const s = car.spec;
  const forwardX = Math.cos(car.heading);
  const forwardY = Math.sin(car.heading);
  const fwdSpeed = car.vx * forwardX + car.vy * forwardY;

  // Engine and brakes along the nose.
  let accel = 0;
  if (drive.throttle > 0) accel += s.accel * drive.throttle * (1 - Math.max(0, fwdSpeed) / (s.topSpeed * 1.12));
  if (drive.brake) accel -= fwdSpeed > 8 ? 420 : 170;
  const drag = 0.28 + Math.abs(fwdSpeed) * 0.0009 + (car.offTrack ? 0.9 : 0);
  const top = car.offTrack ? s.topSpeed * s.grassGrip : s.topSpeed;
  let nextFwd = fwdSpeed + accel * dt - fwdSpeed * drag * dt;
  if (nextFwd > top) nextFwd = top;
  if (nextFwd < -95) nextFwd = -95;

  // Steering: sharper at low speed, and a hard steer at speed breaks grip.
  const steerAuthority = clamp(1.15 - Math.abs(fwdSpeed) / 420, 0.42, 1.15);
  const hardSteer = Math.abs(drive.steer) > 0.85 && Math.abs(fwdSpeed) > 190;
  car.steer = drive.steer;
  car.heading += drive.steer * 2.35 * steerAuthority * (fwdSpeed >= 0 ? 1 : -1) * dt * (hardSteer ? 1.25 : 1);

  // Rebuild velocity: keep the forward part, damp the sideways part by grip.
  const newForwardX = Math.cos(car.heading);
  const newForwardY = Math.sin(car.heading);
  const sideX = -newForwardY;
  const sideY = newForwardX;
  const sideSpeed = car.vx * sideX + car.vy * sideY;
  const grip = (car.offTrack ? s.grip * 0.55 : s.grip) * (hardSteer ? 0.45 : 1);
  const keptSide = sideSpeed * Math.exp(-grip * dt);
  car.vx = newForwardX * nextFwd + sideX * keptSide;
  car.vy = newForwardY * nextFwd + sideY * keptSide;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.drifting = hardSteer && Math.abs(keptSide) > 55;
  car.braking = drive.brake;

  // Track position: nearest centreline sample, kept near the last one so
  // the car never teleports across the loop.
  const near = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  const half = RACE.halfWidth;
  const lateral = near.lateral;
  car.offTrack = Math.abs(lateral) > half;
  // Soft wall: past the kerb the car is pushed back onto the road.
  if (Math.abs(lateral) > half + 14) {
    const push = Math.abs(lateral) - (half + 14);
    const nx = -Math.sin(roadHeading(near.index));
    const ny = Math.cos(roadHeading(near.index));
    const sign = lateral > 0 ? -1 : 1;
    car.x += nx * sign * push;
    car.y += ny * sign * push;
    car.vx *= 0.82;
    car.vy *= 0.82;
    car.shake = Math.min(9, car.shake + 4);
  }
  if (car.shake > 0) car.shake = Math.max(0, car.shake - 26 * dt);
  return car.drifting;
}

/**
 * The rival driver: chase a point ahead on the centreline, brake for
 * bends, and wobble a little so no two rivals drive the same line.
 */
export function aiDrive(car, rival, raceTime, rng) {
  const d = car.progress;
  const look = rival.lookAhead + Math.min(140, car.speed * 0.45);
  const target = pointAhead(d, look);
  const wantHeading = Math.atan2(target.y - car.y, target.x - car.x);
  let steer = clamp(angleDiff(wantHeading, car.heading) * 2.2, -1, 1);
  // Wobble: a slow sine per rival so their lines separate on the straight.
  steer += Math.sin(raceTime * 0.7 + rival.wobble * 40) * rival.wobble * 0.35;
  steer = clamp(steer, -1, 1);

  // Corner speed: the sharper the bend ahead, the slower the target.
  const bend = Math.abs(bendAhead(d, 210));
  const cornerSpeed = 345 - Math.min(190, bend * 620);
  const throttle = car.speed < cornerSpeed ? 1 : 0.25;
  const brake = car.speed > cornerSpeed + 55;
  return { steer, throttle, brake };
}

/** Push two overlapping cars apart and trade a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 30;
  if (d >= min || d === 0) return false;
  const push = (min - d) / 2;
  const ux = dx / d;
  const uy = dy / d;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  const swap = 0.35;
  const avx = a.vx;
  const avy = a.vy;
  a.vx = a.vx * (1 - swap) + b.vx * swap;
  a.vy = a.vy * (1 - swap) + b.vy * swap;
  b.vx = b.vx * (1 - swap) + avx * swap;
  b.vy = b.vy * (1 - swap) + avy * swap;
  a.shake = Math.min(9, a.shake + 5);
  b.shake = Math.min(9, b.shake + 5);
  return true;
}
