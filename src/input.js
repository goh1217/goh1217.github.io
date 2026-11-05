// Shared low-level input state, read every frame (kept out of React to avoid re-renders).
export const input = {
  forward: 0, // -1..1
  strafe: 0, // -1..1
  // camera look deltas accumulated from mouse drag / touch
  lookYaw: Math.PI, // start facing into the map (toward the statue / NPCs)
  lookPitch: 0,
};

const keys = {};

function updateFromKeys() {
  let f = 0;
  let s = 0;
  if (keys['KeyW'] || keys['ArrowUp']) f += 1;
  if (keys['KeyS'] || keys['ArrowDown']) f -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) s += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) s -= 1;
  input.forward = f;
  input.strafe = s;
}

export function installInput(getBusy, onInteract) {
  const onKeyDown = (e) => {
    // when a dialogue/panel is open, E/Space/Enter advance it instead of moving
    if (['KeyE', 'Space', 'Enter'].includes(e.code)) {
      if (e.target.closest('button, a, input, select, textarea')) return;
      e.preventDefault();
      if (e.repeat) return;
      onInteract();
      return;
    }
    keys[e.code] = true;
    updateFromKeys();
  };
  const onKeyUp = (e) => {
    keys[e.code] = false;
    updateFromKeys();
  };
  const onBlur = () => {
    Object.keys(keys).forEach((key) => { keys[key] = false; });
    input.forward = 0;
    input.strafe = 0;
    dragging = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  // Mouse drag to look
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const onDown = (e) => {
    if (e.target.closest('.ui-layer')) return; // don't rotate when clicking UI
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onMove = (e) => {
    if (!dragging) return;
    input.lookYaw -= (e.clientX - lastX) * 0.005;
    input.lookPitch -= (e.clientY - lastY) * 0.005;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onUp = () => (dragging = false);
  const canvasEl = document.getElementById('root');
  canvasEl.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  return () => {
    onBlur();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvasEl.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };
}

// Mobile joystick writes here.
export function setTouchMove(forward, strafe) {
  input.forward = forward;
  input.strafe = strafe;
}
export function addTouchLook(dx, dy) {
  input.lookYaw -= dx * 0.005;
  input.lookPitch -= dy * 0.005;
}
