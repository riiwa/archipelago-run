// Input: keyboard and mouse. One clear job: turn key presses and pointer
// movement into the stick the flight model reads, and report the buttons
// (start, pause, restart, mission pick) the game loop acts on.

export function newInput() {
  return {
    keys: new Set(),
    mouseX: 0.5, // 0..1 across the screen; mouse steering
    mouseActive: false,
    pressed: new Set(), // keys pressed since last read, edge-triggered
  };
}

export function attachInput(input, element) {
  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.key.toLowerCase());
    input.keys.add(e.key.toLowerCase());
  };
  const up = (e) => input.keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  element.addEventListener('pointermove', (e) => {
    const rect = element.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) / rect.width;
    input.mouseActive = true;
  });
  element.addEventListener('pointerdown', () => {
    input.mouseActive = true;
    input.pressed.add('click');
  });
  window.addEventListener('blur', () => input.keys.clear());
}

// Edge-triggered: true once per press. Callers consume it each frame.
export function wasPressed(input, key) {
  if (input.pressed.has(key)) {
    input.pressed.delete(key);
    return true;
  }
  return false;
}

export function clearPressed(input) {
  input.pressed.clear();
}

// The stick, read fresh every frame: pitch, roll, throttle nudges.
export function readStick(input) {
  const k = input.keys;
  const pitch = (k.has('arrowup') ? 1 : 0) - (k.has('arrowdown') ? 1 : 0);
  let roll = (k.has('arrowright') ? 1 : 0) - (k.has('arrowleft') ? 1 : 0);
  // Mouse: holding the pointer off-centre banks the plane toward it.
  if (input.mouseActive && Math.abs(input.mouseX - 0.5) > 0.08) {
    roll = Math.max(-1, Math.min(1, (input.mouseX - 0.5) * 3));
  }
  const throttleDelta = (k.has('w') || k.has('shift') ? 0.5 : 0) - (k.has('s') || k.has('control') ? 0.5 : 0);
  return {
    pitch,
    roll,
    throttleDelta,
    brake: k.has(' '),
  };
}
