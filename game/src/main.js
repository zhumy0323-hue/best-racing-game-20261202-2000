// Ember Ridge Grand Prix — bootstrap and game loop. Wires input, audio
// and rendering together, runs the world on a fixed 60 Hz step, and
// stages a screenshot scene when the page opens with ?shot=.

import { CAR_SPECS } from './config.js';
import { createAudio } from './audio.js';
import { createInput, hit } from './input.js';
import { render, resultsLayout, titleLayout } from './render.js';
import { stageShot } from './shots.js';
import { createWorld, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, startRace, STEP, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const world = createWorld();
// Debug handle for automated play-tests; the game never reads it.
window.__ember = world;
const input = createInput(canvas);
const audio = createAudio();
world.paused = false;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function view() {
  return { width: canvas.clientWidth, height: canvas.clientHeight };
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function handleSound(event) {
  if (event === 'beep') audio.beep(false);
  else if (event === 'go') audio.beep(true);
  else if (event === 'bump') audio.thud();
  else if (event === 'finish') audio.fanfare();
}

/** Start a race with the currently selected car. */
function launch() {
  audio.ensure();
  startRace(world, world.selectedCar);
  announce(`Race started in the ${CAR_SPECS[world.selectedCar].name}. Three laps.`);
}

function handleTitleKeys(code) {
  if (code === 'Digit1' || code === 'Numpad1') world.selectedCar = 0;
  else if (code === 'Digit2' || code === 'Numpad2') world.selectedCar = 1;
  else if (code === 'Digit3' || code === 'Numpad3') world.selectedCar = 2;
  else if (code === 'Enter' || code === 'Space') launch();
}

function handleTitleClicks(clicks) {
  const layout = titleLayout(view());
  for (const click of clicks) {
    for (let i = 0; i < layout.cards.length; i += 1) {
      const card = layout.cards[i];
      if (hit(click, card.x, card.y, card.w, card.h)) world.selectedCar = i;
    }
    if (hit(click, layout.start.x, layout.start.y, layout.start.w, layout.start.h)) launch();
  }
}

function handleResultsClicks(clicks) {
  const again = resultsLayout(view()).again;
  for (const click of clicks) {
    if (hit(click, again.x, again.y, again.w, again.h)) launch();
  }
}

// One-off keys: drain the press queue input.js fills on keydown.
function freshKeys() {
  const fresh = input.pressedQueue;
  input.pressedQueue = [];
  return fresh;
}

let lastTime = 0;
let accumulator = 0;

function frame(now) {
  if (!lastTime) lastTime = now;
  let elapsed = (now - lastTime) / 1000;
  lastTime = now;
  if (elapsed > 0.25) elapsed = 0.25;
  accumulator += elapsed;
  const clicks = input.takeClicks();
  world.hover = { x: input.mouseX, y: input.mouseY };
  for (const code of freshKeys()) {
    if (code === 'KeyM') {
      audio.muted = !audio.muted;
      announce(audio.muted ? 'Sound muted.' : 'Sound on.');
    }
    if (world.screen === SCREEN_TITLE) handleTitleKeys(code);
    else if (code === 'KeyP' && (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN)) {
      world.paused = !world.paused;
      announce(world.paused ? 'Paused.' : 'Resumed.');
    } else if (code === 'KeyR' && (world.screen === SCREEN_RACE || world.screen === SCREEN_RESULTS || world.screen === SCREEN_COUNTDOWN)) {
      launch();
    }
  }
  if (world.screen === SCREEN_TITLE) handleTitleClicks(clicks);
  else if (world.screen === SCREEN_RESULTS) handleResultsClicks(clicks);

  if (!world.paused) {
    // Fixed 60 Hz steps, at most five per frame, so the race runs at the
    // same speed on any display.
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      accumulator -= STEP;
      steps += 1;
      const drive = input.drive();
      const event = stepWorld(world, drive, STEP);
      handleSound(event);
    }
    if (steps === 5) accumulator = 0;
  } else {
    accumulator = 0;
  }
  const player = world.cars[world.playerIndex];
  audio.engine(player ? player.speed : 0, world.screen === SCREEN_RACE);
  render(ctx, world, view());
  requestAnimationFrame(frame);
}

// Screenshot mode: stage one fixed scene, draw it once, and stop — the
// frame a headless browser captures is exactly the staged race.
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) {
  resize();
  stageShot(shot, world);
  render(ctx, world, view());
  window.__shotReady = true;
} else {
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', () => audio.ensure(), { once: true });
  window.addEventListener('click', () => audio.ensure(), { once: true });
  announce('Ember Ridge Grand Prix. Pick a car and start the race.');
  requestAnimationFrame(frame);
}
