// A small orbit camera: drag with the right mouse button to orbit, wheel to
// zoom, WASD / arrows to pan the target across the ground, R to reset the
// view. No library; the angles are clamped so the camera never goes under
// the ground.

import * as THREE from 'three';

export function createCamera(camera) {
  const target = new THREE.Vector3(0, 2.2, 0);
  let theta = 0.65; // around the target, radians
  let phi = 1.02; // down from vertical, radians
  let radius = 24;
  let shake = 0;

  function apply() {
    const sp = Math.sin(phi);
    const x = target.x + radius * sp * Math.sin(theta);
    const y = target.y + radius * Math.cos(phi);
    const z = target.z + radius * sp * Math.cos(theta);
    camera.position.set(x, y, z);
    camera.lookAt(target);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
    }
  }

  function orbit(dx, dy) {
    theta -= dx * 0.005;
    phi = Math.min(1.45, Math.max(0.25, phi - dy * 0.004));
    apply();
  }

  function zoom(factor) {
    radius = Math.min(42, Math.max(9, radius * factor));
    apply();
  }

  function pan(dx, dz) {
    // Move the target in camera-relative ground directions.
    const fx = -Math.sin(theta);
    const fz = -Math.cos(theta);
    const rx = Math.cos(theta);
    const rz = -Math.sin(theta);
    target.x += (fx * dz + rx * dx) * 0.6;
    target.z += (fz * dz + rz * dx) * 0.6;
    target.x = Math.max(-16, Math.min(16, target.x));
    target.z = Math.max(-16, Math.min(16, target.z));
    apply();
  }

  function reset() {
    target.set(0, 2.2, 0);
    theta = 0.65;
    phi = 1.02;
    radius = 24;
    apply();
  }

  function setView(t, th, ph, r) {
    target.set(t[0], t[1], t[2]);
    theta = th;
    phi = ph;
    radius = r;
    apply();
  }

  function setShake(amount) {
    shake = amount;
  }

  apply();
  return { target, orbit, zoom, pan, reset, setView, setShake, apply };
}
