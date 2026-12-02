// Keyboard and mouse input. The keyboard drives; the mouse picks a car
// and presses the on-screen buttons. Both feed the same drive state.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    // Every non-repeat keydown, in order, for one-off actions.
    pressedQueue: [],
    // Mouse position in canvas CSS pixels, and a click queue the game drains.
    mouseX: 0,
    mouseY: 0,
    clicks: [],
    /** Drive state for this frame: steer -1..1, throttle 0..1, brake. */
    drive() {
      let steer = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;
      const throttle = keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0;
      const brake = keys.has('ArrowDown') || keys.has('KeyS') || keys.has('Space');
      return { steer, throttle, brake };
    },
    pressed(code) {
      return keys.has(code);
    },
    /** Take and clear the clicks since last frame. */
    takeClicks() {
      const taken = input.clicks;
      input.clicks = [];
      return taken;
    },
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressedQueue.push(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - rect.left;
    input.mouseY = e.clientY - rect.top;
  });
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.clicks.push({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  });
  return input;
}

/** True when a click landed inside the rectangle. */
export function hit(click, x, y, w, h) {
  return click.x >= x && click.x <= x + w && click.y >= y && click.y <= y + h;
}
