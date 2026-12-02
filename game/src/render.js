// All canvas drawing: the ridge, the cars, the dust and rubber, and the
// HUD — lap counter, speed, position, minimap, countdown and results.
// Nothing here touches game state; it only reads the world.

import { CAR_SPECS, RACE, WORLD } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { CENTRELINE, nearestOnTrack, roadHeading, TRACK_LENGTH } from './track.js';
import { formatTime, ordinal, playerPosition, runningOrder, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './world.js';
import { makeRng, range } from './rng.js';

const HALF = RACE.halfWidth;

// ---- trackside dressing, built once from a fixed seed --------------------

let dressing = null;

function buildDressing() {
  const rng = makeRng(77);
  const trees = [];
  const rocks = [];
  const tufts = [];
  let guard = 0;
  while (trees.length < 90 && guard < 4000) {
    guard += 1;
    const x = range(rng, 60, WORLD.width - 60);
    const y = range(rng, 60, WORLD.height - 60);
    const near = nearestOnTrack(x, y, 0);
    if (near.distance < HALF + 95) continue;
    trees.push({ x, y, r: 13 + rng() * 12, shade: rng() });
  }
  guard = 0;
  while (rocks.length < 40 && guard < 2000) {
    guard += 1;
    const x = range(rng, 60, WORLD.width - 60);
    const y = range(rng, 60, WORLD.height - 60);
    if (nearestOnTrack(x, y, 0).distance < HALF + 70) continue;
    rocks.push({ x, y, r: 5 + rng() * 8 });
  }
  guard = 0;
  while (tufts.length < 260 && guard < 4000) {
    guard += 1;
    const x = range(rng, 40, WORLD.width - 40);
    const y = range(rng, 40, WORLD.height - 40);
    if (nearestOnTrack(x, y, 0).distance < HALF + 24) continue;
    tufts.push({ x, y });
  }
  // Kerb blocks where the road bends hard: red/white blocks on both edges.
  const kerbs = [];
  const n = CENTRELINE.length;
  for (let i = 0; i < n; i += 8) {
    const h0 = roadHeading((i - 8 + n) % n);
    const h1 = roadHeading((i + 8) % n);
    let dh = h1 - h0;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    if (Math.abs(dh) < 0.16) continue;
    const p = CENTRELINE[i];
    const h = roadHeading(i);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    kerbs.push({ x: p[0] + nx * HALF, y: p[1] + ny * HALF, heading: h, red: (i / 8) % 2 === 0 });
    kerbs.push({ x: p[0] - nx * HALF, y: p[1] - ny * HALF, heading: h, red: (i / 8) % 2 === 0 });
  }
  dressing = { trees, rocks, tufts, kerbs };
}

// ---- small drawing helpers ------------------------------------------------

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function traceCentreline(ctx) {
  ctx.beginPath();
  ctx.moveTo(CENTRELINE[0][0], CENTRELINE[0][1]);
  for (let i = 1; i < CENTRELINE.length; i += 1) ctx.lineTo(CENTRELINE[i][0], CENTRELINE[i][1]);
  ctx.closePath();
}

function offsetPath(ctx, side) {
  ctx.beginPath();
  for (let i = 0; i < CENTRELINE.length; i += 1) {
    const p = CENTRELINE[i];
    const h = roadHeading(i);
    const x = p[0] + -Math.sin(h) * side * HALF;
    const y = p[1] + Math.cos(h) * side * HALF;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawCarShape(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  // Body.
  ctx.fillStyle = car.colour;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  // Nose stripe and cabin.
  ctx.fillStyle = car.dark;
  roundRect(ctx, CAR_LENGTH / 2 - 10, -CAR_WIDTH / 2 + 3, 7, CAR_WIDTH - 6, 3);
  ctx.fill();
  ctx.fillStyle = '#1c2430';
  roundRect(ctx, -4, -CAR_WIDTH / 2 + 3, 13, CAR_WIDTH - 6, 4);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.dark;
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 4, CAR_WIDTH + 2);
  // Wheels.
  ctx.fillStyle = '#14181d';
  for (const [wx, wy] of [[9, -CAR_WIDTH / 2 - 2], [9, CAR_WIDTH / 2 - 2], [-10, -CAR_WIDTH / 2 - 2], [-10, CAR_WIDTH / 2 - 2]]) {
    roundRect(ctx, wx, wy, 9, 5, 2);
    ctx.fill();
  }
  // Headlights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 + 4, 2, 3);
  ctx.fillRect(CAR_LENGTH / 2 - 1, CAR_WIDTH / 2 - 7, 2, 3);
  ctx.restore();
  if (isPlayer) {
    // A small marker so the eye finds your car in the pack.
    ctx.save();
    ctx.translate(car.x, car.y - CAR_WIDTH);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawStartLine(ctx) {
  const p = CENTRELINE[0];
  const h = roadHeading(0);
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(h);
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f5f5f5' : '#16181c';
      ctx.fillRect(-7 + row * 7, -HALF + col * (HALF * 2 / 8), 7, HALF * 2 / 8);
    }
  }
  ctx.restore();
}

// ---- the world ------------------------------------------------------------

function drawWorld(ctx, world) {
  if (!dressing) buildDressing();
  // Grass.
  ctx.fillStyle = '#5d8a4a';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (const t of dressing.tufts) {
    ctx.fillRect(t.x, t.y, 3, 3);
  }
  // Asphalt.
  traceCentreline(ctx);
  ctx.strokeStyle = '#3a3f47';
  ctx.lineWidth = HALF * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  traceCentreline(ctx);
  ctx.strokeStyle = '#434a55';
  ctx.lineWidth = HALF * 2 - 10;
  ctx.stroke();
  // Worn racing lines.
  for (const side of [-18, 18]) {
    offsetPath(ctx, side / HALF);
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 9;
    ctx.stroke();
  }
  // Edge lines.
  for (const side of [-1, 1]) {
    offsetPath(ctx, side * 0.98);
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Kerbs on the corners.
  for (const k of dressing.kerbs) {
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(k.heading);
    ctx.fillStyle = k.red ? '#d33' : '#f5f5f5';
    ctx.fillRect(-9, -5, 18, 10);
    ctx.restore();
  }
  drawStartLine(ctx);
  // Rocks and trees sit on the grass, off the road.
  for (const r of dressing.rocks) {
    ctx.fillStyle = '#8d9299';
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of dressing.trees) {
    ctx.fillStyle = t.shade > 0.5 ? '#2f6b2f' : '#3a7d33';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  // Skid marks, then dust, then the cars.
  for (const s of world.skids) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.heading);
    ctx.fillStyle = `rgba(15,15,18,${Math.min(0.5, s.life * 0.12)})`;
    ctx.fillRect(-7, -2, 14, 4);
    ctx.restore();
  }
  for (const p of world.particles) {
    ctx.fillStyle = p.colour;
    ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.55;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < world.cars.length; i += 1) {
    drawCarShape(ctx, world.cars[i], i === world.playerIndex);
  }
}

// ---- HUD ------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,16,22,0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap(ctx, world, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const pad = 12;
  const sx = (w - pad * 2) / WORLD.width;
  const sy = (h - pad * 2) / WORLD.height;
  const s = Math.min(sx, sy);
  const ox = x + (w - WORLD.width * s) / 2;
  const oy = y + (h - WORLD.height * s) / 2;
  ctx.beginPath();
  for (let i = 0; i < CENTRELINE.length; i += 6) {
    const px = ox + CENTRELINE[i][0] * s;
    const py = oy + CENTRELINE[i][1] * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = '#9aa3ad';
  ctx.lineWidth = 5;
  ctx.stroke();
  for (let i = 0; i < world.cars.length; i += 1) {
    const car = world.cars[i];
    ctx.fillStyle = i === world.playerIndex ? '#ffffff' : car.colour;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, i === world.playerIndex ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (i === world.playerIndex) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawHud(ctx, world, view) {
  const player = world.cars[world.playerIndex];
  const w = view.width;
  const h = view.height;
  ctx.textBaseline = 'alphabetic';
  // Lap panel, top left.
  panel(ctx, 16, 14, 208, 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${player.lap}/${RACE.laps}`, 30, 50);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = '#c7d0da';
  ctx.fillText(`Lap  ${formatTime(world.raceTime - player.lapStart)}`, 30, 74);
  ctx.fillText(`Best  ${formatTime(player.bestLap)}`, 30, 94);
  // Position panel, top right.
  const pos = playerPosition(world);
  panel(ctx, w - 224, 14, 208, 92);
  ctx.textAlign = 'right';
  ctx.fillStyle = pos === 1 ? '#ffd34d' : '#ffffff';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText(ordinal(pos), w - 30, 54);
  ctx.fillStyle = '#c7d0da';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`of ${world.cars.length}  •  ${formatTime(world.raceTime)}`, w - 30, 78);
  ctx.fillText(player.finished ? 'FINISHED' : 'EMBER RIDGE GP', w - 30, 98);
  // Speed, bottom right.
  panel(ctx, w - 224, h - 104, 208, 88);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px system-ui, sans-serif';
  const kmh = Math.round(Math.abs(player.speed) * 0.62);
  ctx.fillText(`${kmh}`, w - 78, h - 44);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#c7d0da';
  ctx.fillText('km/h', w - 32, h - 44);
  const ratio = Math.min(1, Math.abs(player.speed) / player.spec.topSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, w - 208, h - 30, 176, 8, 4);
  ctx.fill();
  ctx.fillStyle = ratio > 0.85 ? '#ff5a4d' : '#ffd34d';
  roundRect(ctx, w - 208, h - 30, 176 * ratio, 8, 4);
  ctx.fill();
  // Minimap, bottom left.
  drawMinimap(ctx, world, 16, h - 156, 216, 140);
  ctx.fillStyle = '#c7d0da';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER RIDGE — 3 LAPS', 30, h - 166);
  // Centre messages.
  if (world.message && world.raceTime < world.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillStyle = '#ffd34d';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 6;
    const cx = w / 2;
    ctx.strokeText(world.message, cx, 150);
    ctx.fillText(world.message, cx, 150);
  }
  if (world.screen === SCREEN_COUNTDOWN) {
    ctx.textAlign = 'center';
    const shown = Math.ceil(world.countdown);
    ctx.font = '800 110px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 10;
    ctx.strokeText(String(Math.max(1, shown)), w / 2, h / 2 + 30);
    ctx.fillText(String(Math.max(1, shown)), w / 2, h / 2 + 30);
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffd34d';
    ctx.fillText('GET READY — HOLD ↑ TO LAUNCH', w / 2, h / 2 + 80);
  }
  if (world.paused) {
    ctx.fillStyle = 'rgba(8,10,14,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.fillText('PAUSED', w / 2, h / 2);
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillStyle = '#c7d0da';
    ctx.fillText('Press P to resume  •  R to restart', w / 2, h / 2 + 40);
  }
}

// ---- title screen ---------------------------------------------------------

export function titleLayout(view) {
  const w = view.width;
  const h = view.height;
  const cardW = 250;
  const cardH = 190;
  const gap = 26;
  const totalW = cardW * 3 + gap * 2;
  const x0 = (w - totalW) / 2;
  const y0 = h / 2 - 40;
  const cards = CAR_SPECS.map((spec, i) => ({ spec, x: x0 + i * (cardW + gap), y: y0, w: cardW, h: cardH }));
  return {
    cards,
    start: { x: w / 2 - 130, y: y0 + cardH + 34, w: 260, h: 58 },
  };
}

function statBar(ctx, x, y, w, label, ratio) {
  ctx.fillStyle = '#c7d0da';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 11);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x + 64, y, w - 64, 10, 5);
  ctx.fill();
  ctx.fillStyle = '#ffd34d';
  roundRect(ctx, x + 64, y, (w - 64) * ratio, 10, 5);
  ctx.fill();
}

function drawTitle(ctx, world, view, hover) {
  const w = view.width;
  const h = view.height;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#1d2b1f');
  grad.addColorStop(0.55, '#141a20');
  grad.addColorStop(1, '#0c0f13');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // A hint of the circuit behind the title.
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.translate(w / 2 - WORLD.width * 0.18, h - 40 - WORLD.height * 0.18);
  ctx.scale(0.36, 0.36);
  traceCentreline(ctx);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 60;
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText('3 LAPS  •  4 CARS  •  ONE RIDGE', w / 2, 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('EMBER RIDGE', w / 2, 162);
  ctx.fillStyle = '#ffb347';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('GRAND PRIX', w / 2, 232);
  ctx.fillStyle = '#c7d0da';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Pick your car, then beat three rivals around the ridge. Brake early, drift the hairpin.', w / 2, 268);
  const layout = titleLayout(view);
  for (let i = 0; i < layout.cards.length; i += 1) {
    const card = layout.cards[i];
    const spec = card.spec;
    const selected = world.selectedCar === i;
    const isHover = hover && hover.x >= card.x && hover.x <= card.x + card.w && hover.y >= card.y && hover.y <= card.y + card.h;
    ctx.fillStyle = selected ? 'rgba(255,211,77,0.16)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, card.x, card.y, card.w, card.h, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd34d' : isHover ? '#ffffff' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.stroke();
    // Mini top-down car.
    ctx.save();
    ctx.translate(card.x + card.w / 2, card.y + 52);
    ctx.rotate(Math.PI / 2);
    drawCarShape(ctx, { x: 0, y: 0, heading: 0, colour: spec.colour, dark: spec.dark }, false);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(spec.name, card.x + card.w / 2, card.y + 112);
    ctx.fillStyle = '#c7d0da';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(spec.blurb, card.x + card.w / 2, card.y + 134);
    statBar(ctx, card.x + 18, card.y + 148, card.w - 36, 'SPEED', spec.topSpeed / 380);
    statBar(ctx, card.x + 18, card.y + 166, card.w - 36, 'ACCEL', spec.accel / 280);
  }
  const start = layout.start;
  ctx.fillStyle = '#ffd34d';
  roundRect(ctx, start.x, start.y, start.w, start.h, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1405';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START RACE', w / 2, start.y + 38);
  ctx.fillStyle = '#8b98a5';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('Drive: ↑ / W accelerate  •  ← → steer  •  ↓ / Space brake  •  P pause  •  R restart  •  M mute', w / 2, h - 28);
  ctx.fillText('Click a car or press 1 / 2 / 3, then Enter or START RACE.', w / 2, h - 52);
}

// ---- results screen -------------------------------------------------------

export function resultsLayout(view) {
  return { again: { x: view.width / 2 - 130, y: view.height - 118, w: 260, h: 56 } };
}

function drawResults(ctx, world, view) {
  const w = view.width;
  const h = view.height;
  ctx.fillStyle = 'rgba(8,10,14,0.72)';
  ctx.fillRect(0, 0, w, h);
  const order = runningOrder(world);
  const player = world.cars[world.playerIndex];
  const pos = order.indexOf(player) + 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.fillText('RACE COMPLETE', w / 2, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`You finished ${ordinal(pos)} — ${formatTime(player.finishTime)}`, w / 2, 152);
  const tableW = 560;
  const tableX = (w - tableW) / 2;
  const rowH = 52;
  const tableY = 190;
  panel(ctx, tableX, tableY, tableW, rowH * 4 + 44);
  ctx.textAlign = 'left';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = '#8b98a5';
  ctx.fillText('POS', tableX + 24, tableY + 30);
  ctx.fillText('DRIVER', tableX + 90, tableY + 30);
  ctx.fillText('BEST LAP', tableX + 330, tableY + 30);
  ctx.fillText('TIME', tableX + 450, tableY + 30);
  for (let i = 0; i < order.length; i += 1) {
    const car = order[i];
    const y = tableY + 58 + i * rowH;
    if (car === player) {
      ctx.fillStyle = 'rgba(255,211,77,0.14)';
      roundRect(ctx, tableX + 8, y - 30, tableW - 16, 40, 8);
      ctx.fill();
    }
    ctx.fillStyle = i === 0 ? '#ffd34d' : '#ffffff';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(ordinal(i + 1), tableX + 24, y);
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(tableX + 76, y - 8, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText(car.name, tableX + 96, y);
    ctx.fillStyle = '#c7d0da';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(formatTime(car.bestLap), tableX + 330, y);
    ctx.fillText(car.finished ? formatTime(car.finishTime) : '—', tableX + 450, y);
  }
  const again = resultsLayout(view).again;
  ctx.fillStyle = '#ffd34d';
  roundRect(ctx, again.x, again.y, again.w, again.h, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1405';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE AGAIN', w / 2, again.y + 36);
  ctx.fillStyle = '#8b98a5';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('Press R or click RACE AGAIN', w / 2, h - 36);
}

// ---- top-level render -----------------------------------------------------

/** Draw the current screen. `view` is { width, height } in CSS pixels. */
export function render(ctx, world, view) {
  const w = view.width;
  const h = view.height;
  if (world.screen === SCREEN_TITLE) {
    drawTitle(ctx, world, view, world.hover || null);
    return;
  }
  const player = world.cars[world.playerIndex];
  const scale = 1;
  const shakeX = player && player.shake > 0 ? (Math.random() - 0.5) * player.shake : 0;
  const shakeY = player && player.shake > 0 ? (Math.random() - 0.5) * player.shake : 0;
  // Grass under everything, so the edge of the world never shows void.
  ctx.fillStyle = '#5d8a4a';
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2 - player.x * scale + shakeX, h / 2 - player.y * scale + shakeY);
  ctx.scale(scale, scale);
  drawWorld(ctx, world);
  ctx.restore();
  drawHud(ctx, world, view);
  if (world.screen === SCREEN_RESULTS) drawResults(ctx, world, view);
}

export { TRACK_LENGTH };
