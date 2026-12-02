// Ember Ridge circuit geometry: a closed Catmull-Rom spline through the
// control points, sampled into a dense centreline with a distance table.
// Everything the race needs — where the road is, how far along it a car
// sits, how sharp the road ahead is — comes from this one table.

import { TRACK_POINTS, WORLD } from './config.js';

const SAMPLES_PER_SPAN = 48;

/** One Catmull-Rom step between p1 and p2, pulled by p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: points, per-point distance along the lap, total length. */
function buildCentreline() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SPAN; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SPAN));
    }
  }
  const dist = new Float64Array(points.length);
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    dist[i] = total;
  }
  total += Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]);
  return { points, dist, total };
}

const line = buildCentreline();

export const TRACK_LENGTH = line.total;
export const CENTRELINE = line.points;
export const CENTRE_DIST = line.dist;

/** Heading of the road at sample `i` (radians). */
export function roadHeading(i) {
  const a = CENTRELINE[i];
  const b = CENTRELINE[(i + 1) % CENTRELINE.length];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

/**
 * Find the centreline sample nearest to (x, y), searching outward from a
 * hint index so a car never snaps to the far side of the loop. Returns
 * { index, distance, lateral } where lateral is signed: positive is left
 * of the direction of travel.
 */
export function nearestOnTrack(x, y, hint) {
  const n = CENTRELINE.length;
  // Coarse sweep every 4th sample around the hint, then refine nearby.
  let best = hint % n;
  let bestD = Infinity;
  for (let k = 0; k < n; k += 4) {
    const i = (hint + k) % n;
    const dx = CENTRELINE[i][0] - x;
    const dy = CENTRELINE[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  for (let k = -6; k <= 6; k += 1) {
    const i = (best + k + n) % n;
    const dx = CENTRELINE[i][0] - x;
    const dy = CENTRELINE[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const p = CENTRELINE[best];
  const h = roadHeading(best);
  const dx = x - p[0];
  const dy = y - p[1];
  // Left of travel: cross product of road direction and offset.
  const lateral = -Math.sin(h) * dx + Math.cos(h) * dy;
  return { index: best, distance: Math.sqrt(bestD), lateral };
}

/** Distance along the lap (0..TRACK_LENGTH) at sample `i`. */
export function distanceAt(i) {
  return CENTRE_DIST[((i % CENTRELINE.length) + CENTRELINE.length) % CENTRELINE.length];
}

/** Centreline point `ahead` world units past distance `d` along the lap. */
export function pointAhead(d, ahead) {
  const target = (d + ahead) % TRACK_LENGTH;
  // Binary search the distance table for the target.
  let lo = 0;
  let hi = CENTRE_DIST.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (CENTRE_DIST[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const span = CENTRE_DIST[i + 1] - CENTRE_DIST[i] || 1;
  const f = (target - CENTRE_DIST[i]) / span;
  const a = CENTRELINE[i];
  const b = CENTRELINE[(i + 1) % CENTRELINE.length];
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, index: i };
}

/**
 * How sharply the road bends ahead: the heading change over the next
 * `ahead` units, in radians. Big values mean brake early.
 */
export function bendAhead(d, ahead) {
  const now = pointAhead(d, 0);
  const later = pointAhead(d, ahead);
  const h0 = roadHeading(now.index);
  const h1 = roadHeading(later.index);
  let dh = h1 - h0;
  while (dh > Math.PI) dh -= 2 * Math.PI;
  while (dh < -Math.PI) dh += 2 * Math.PI;
  return dh;
}

/** Is (x, y) on the grass (outside the asphalt)? */
export function isOffTrack(x, y, hint) {
  const near = nearestOnTrack(x, y, hint);
  return { off: Math.abs(near.lateral) > 52, near };
}

/** World bounds, for clamping a car that leaves the map entirely. */
export function clampToWorld(x, y) {
  return [Math.max(40, Math.min(WORLD.width - 40, x)), Math.max(40, Math.min(WORLD.height - 40, y))];
}
