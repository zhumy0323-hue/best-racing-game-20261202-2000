// Ember Ridge Grand Prix — shared constants: world size, race format and the three cars.
// Everything here is original: a made-up ridge circuit and made-up cars.

export const WORLD = { width: 2600, height: 1700 };

export const RACE = {
  laps: 3,
  cars: 4,
  countdownSeconds: 3,
  // Track half-width in world units; the asphalt is twice this wide.
  halfWidth: 52,
  // Checkpoints split the lap into this many sectors; a lap only counts
  // after the car has passed every sector in order.
  sectors: 8,
};

// The circuit: control points for a closed Catmull-Rom loop around Ember Ridge.
// Start/finish sits on the long south straight. The loop runs clockwise and
// mixes a fast sweeper, a tight hairpin, an S-bend and a downhill kink.
export const TRACK_POINTS = [
  [420, 1330],
  [1180, 1420],
  [1980, 1360],
  [2330, 1080],
  [2220, 700],
  [2380, 380],
  [1980, 210],
  [1380, 300],
  [1150, 560],
  [820, 420],
  [420, 300],
  [210, 640],
  [330, 1010],
];

// Three cars to pick from on the title screen. Each plays differently:
// top speed, acceleration, grip and how much grass slows it down.
export const CAR_SPECS = [
  {
    id: 'comet',
    name: 'Comet RS',
    colour: '#e5484d',
    dark: '#8f1d22',
    topSpeed: 335,
    accel: 235,
    grip: 3.4,
    grassGrip: 0.55,
    blurb: 'Balanced all-rounder',
  },
  {
    id: 'falcon',
    name: 'Falcon GT',
    colour: '#2f9e8f',
    dark: '#14655c',
    topSpeed: 368,
    accel: 198,
    grip: 4.1,
    grassGrip: 0.5,
    blurb: 'Top-speed king',
  },
  {
    id: 'badger',
    name: 'Badger Rally',
    colour: '#f5a524',
    dark: '#9a6206',
    topSpeed: 308,
    accel: 268,
    grip: 3.0,
    grassGrip: 0.72,
    blurb: 'Quick off the line',
  },
];

// The three rivals, each with a fixed spec and a personality for the AI:
// how far ahead they look and how cleanly they hold their line.
export const RIVALS = [
  { name: 'Nova', colour: '#7c5cff', dark: '#4630a8', spec: 1, lookAhead: 150, wobble: 0.05 },
  { name: 'Pip', colour: '#4cc38a', dark: '#22784e', spec: 0, lookAhead: 125, wobble: 0.1 },
  { name: 'Rex', colour: '#e07ec8', dark: '#8f3d80', spec: 2, lookAhead: 110, wobble: 0.14 },
];

// Speed shown to the player is world units scaled to feel like km/h.
export const KMH = 0.62;
