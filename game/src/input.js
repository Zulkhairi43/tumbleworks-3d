// Mouse and keyboard input. Pointer positions come back as normalized device
// coordinates, so the game never depends on the window size. Left click builds,
// right-drag orbits the camera, the wheel zooms. One-shot presses are queued
// and taken once by the loop, so a press between two frames is never lost and
// never counted twice.

import * as THREE from 'three';
import { TOOLS } from './config.js';

const KEY_TO_TOOL = {};
for (const tool of TOOLS) KEY_TO_TOOL[tool.key] = tool.id;

export function createInput(canvas) {
  let actions = [];
  let toolKey = null;
  let mouseDown = false;
  let mouseInside = false;
  let orbitDown = false;
  let lastOrbitX = 0;
  let lastOrbitY = 0;
  let orbitDX = 0;
  let orbitDY = 0;
  let wheelDelta = 0;
  const keys = new Set();
  const pointerNDC = new THREE.Vector2();

  const api = {
    onPointerDown: null,
    onPointerUp: null,
    /** Pointer in normalized device coordinates (-1..1), plus state. */
    mouse() {
      return { x: pointerNDC.x, y: pointerNDC.y, down: mouseDown, inside: mouseInside };
    },
    /** Orbit drag since the last call, in pixels. */
    takeOrbit() {
      const dx = orbitDX;
      const dy = orbitDY;
      orbitDX = 0;
      orbitDY = 0;
      return { dx, dy, active: orbitDown };
    },
    /** Wheel zoom since the last call, as a radius factor (0 when none). */
    takeWheel() {
      const d = wheelDelta;
      wheelDelta = 0;
      if (!d) return 0;
      return Math.exp(d * 0.001);
    },
    /** Arrow / A-D pan, as a {x, z} step for this frame. */
    panStep() {
      let x = 0;
      let z = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('ArrowUp')) z += 1;
      if (keys.has('ArrowDown')) z -= 1;
      return { x, z };
    },
    /** One-shot presses since the last call, as action-name strings. */
    takeActions() {
      const taken = actions;
      actions = [];
      return taken;
    },
    /** A Digit0..9 press since the last call, as a tool name or null. */
    takeToolKey() {
      const key = toolKey;
      toolKey = null;
      return key;
    },
  };

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointerNDC.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    mouseInside = true;
  }

  const ACTION_KEYS = {
    KeyP: 'pause',
    Escape: 'pause',
    KeyQ: 'quake',
    KeyG: 'gravity',
    KeyW: 'wind',
    KeyC: 'clear',
    KeyR: 'rotate',
    Space: 'confirm',
    Enter: 'confirm',
    KeyT: 'challenge',
    KeyV: 'resetView',
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      keys.add(event.code);
      return;
    }
    keys.add(event.code);
    if (ACTION_KEYS[event.code]) {
      actions.push(ACTION_KEYS[event.code]);
      event.preventDefault();
      return;
    }
    if (/^Digit[0-9]$/.test(event.code)) {
      const tool = KEY_TO_TOOL[event.code.slice(5)];
      if (tool) {
        toolKey = tool;
        event.preventDefault();
      }
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    updatePointer(event);
    if (event.button === 2) {
      orbitDown = true;
      lastOrbitX = event.clientX;
      lastOrbitY = event.clientY;
    } else if (event.button === 0) {
      mouseDown = true;
    }
    event.preventDefault();
    if (api.onPointerDown) api.onPointerDown(event);
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 2) orbitDown = false;
    else if (event.button === 0) mouseDown = false;
    if (api.onPointerUp) api.onPointerUp(event);
  });
  canvas.addEventListener('pointermove', (event) => {
    updatePointer(event);
    if (orbitDown) {
      orbitDX += event.clientX - lastOrbitX;
      orbitDY += event.clientY - lastOrbitY;
      lastOrbitX = event.clientX;
      lastOrbitY = event.clientY;
    }
  });
  canvas.addEventListener('pointerleave', () => {
    mouseInside = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    wheelDelta += event.deltaY;
    event.preventDefault();
  }, { passive: false });

  return api;
}
