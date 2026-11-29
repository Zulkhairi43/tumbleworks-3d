// Boot, the fixed-step loop, the HUD/toolbar wiring, and the shot mode.
// The world owns the rules; this file owns the screen.

import * as THREE from 'three';
import { FIELD, SIZES, TARGET_Y } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOOM, EVENT_QUAKE, EVENT_RESULT } from './world.js';
import { createScene } from './scene.js';
import { createCamera } from './camera.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createShots } from './shots.js';

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const seed = Number(params.get('seed') || 7);
const rng = createRandom(seed);

const canvas = document.getElementById('game-canvas');
const scene = createScene(canvas);
const camera = createCamera(scene.camera);
const world = createWorld(rng);
const input = createInput(canvas);
const audio = createAudio();
const shots = createShots(world, scene, camera);

// ---- DOM ----
const $ = (id) => document.getElementById(id);
const titleEl = $('title');
const hudEl = $('hud');
const toolbarEl = $('toolbar');
const bannerEl = $('banner');
const resultEl = $('result');
const pausedEl = $('paused');

let screen = 'title'; // title | playing | paused
let best = 0;
try {
  best = Number(localStorage.getItem('tumbleworks3d.best') || 0) || 0;
} catch {
  best = 0;
}

// ---- Meshes: one Three.js mesh per physics body ----
const meshes = new Map();
function syncMeshes() {
  const alive = new Set();
  for (const entry of world.physics.bodies) {
    alive.add(entry);
    let mesh = meshes.get(entry);
    if (!mesh) {
      mesh = scene.makeMesh(entry);
      meshes.set(entry, mesh);
    }
    mesh.position.set(entry.body.position.x, entry.body.position.y, entry.body.position.z);
    mesh.quaternion.set(entry.body.quaternion.x, entry.body.quaternion.y, entry.body.quaternion.z, entry.body.quaternion.w);
  }
  for (const [entry, mesh] of [...meshes]) {
    if (!alive.has(entry)) {
      scene.removeMesh(mesh);
      meshes.delete(entry);
    }
  }
}

// ---- Ghost preview ----
const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.45, depthWrite: false });
let ghost = null;
function rebuildGhost() {
  if (ghost) scene.removeMesh(ghost);
  ghost = null;
  const tool = world.state.tool;
  if (tool === 'erase' || tool === 'grab' || tool === 'bomb') return;
  ghost = scene.makeMesh({ kind: tool });
  ghost.material = ghostMat;
  ghost.castShadow = false;
  ghost.receiveShadow = false;
}

function halfHeightFor(tool) {
  if (tool === 'crate') return SIZES.crate.y / 2;
  if (tool === 'plank') return SIZES.plank.y / 2;
  if (tool === 'ball' || tool === 'balloon') return SIZES.ball.r;
  if (tool === 'wheel') return SIZES.wheel.r;
  if (tool === 'ramp') return SIZES.ramp.y / 2;
  if (tool === 'cart') return 0;
  return 0.7;
}

function snap(v) {
  return Math.round(v / 0.25) * 0.25;
}

function placementPoint() {
  const m = input.mouse();
  const hit = scene.pick(m.x, m.y, [...meshes.values()]);
  if (!hit) return null;
  const tool = world.state.tool;
  const half = halfHeightFor(tool);
  const x = snap(hit.point.x + hit.normal.x * half);
  const y = hit.point.y + hit.normal.y * half;
  const z = snap(hit.point.z + hit.normal.z * half);
  if (Math.abs(x) > FIELD.size / 2 || Math.abs(z) > FIELD.size / 2) return null;
  return { x, y: Math.max(y, half), z };
}

function updateGhost() {
  if (!ghost || screen !== 'playing') {
    if (ghost) ghost.visible = false;
    return;
  }
  const p = placementPoint();
  if (!p) {
    ghost.visible = false;
    return;
  }
  ghost.visible = true;
  ghost.position.set(p.x, p.y, p.z);
  ghost.rotation.set(0, world.state.ghostAngle, 0);
  if (world.state.tool === 'ramp') ghost.rotation.z = -0.35;
}

// ---- Grab ----
let grabbed = null;
function grabPoint() {
  // The point under the mouse on a horizontal plane at the grabbed height.
  const m = input.mouse();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(m.x, m.y), scene.camera);
  const origin = ray.ray.origin;
  const dir = ray.ray.direction;
  if (Math.abs(dir.y) < 0.001) return null;
  const t = (grabbed.body.position.y - origin.y) / dir.y;
  if (t < 0) return null;
  return { x: origin.x + dir.x * t, y: grabbed.body.position.y, z: origin.z + dir.z * t };
}

// ---- HUD ----
const toolButtons = [...document.querySelectorAll('[data-tool]')];
function refreshToolbar() {
  for (const btn of toolButtons) {
    btn.classList.toggle('active', btn.dataset.tool === world.state.tool);
  }
  $('btn-gravity').textContent =
    world.state.gravityMode === 'normal' ? 'Gravitasi ↓' : world.state.gravityMode === 'flip' ? 'Gravitasi ↑' : 'Gravitasi 0';
  $('btn-wind').textContent =
    world.state.windMode === 'off' ? 'Angin –' : world.state.windMode === 'right' ? 'Angin →' : 'Angin ←';
  $('btn-sound').textContent = audioMuted ? 'Suara: Mati' : 'Suara: Nyala';
}
let audioMuted = false;

function refreshHud() {
  const stats = world.towerStats();
  $('hud-height').textContent = `Tinggi: ${stats.height.toFixed(1)} m`;
  $('hud-parts').textContent = `Bagian: ${world.physics.bodies.filter((e) => e.placed).length}`;
  const score = Math.round(1000 * Math.min(1, stats.height / TARGET_Y) * (0.35 + 0.65 * stats.stability));
  $('hud-score').textContent = `Skor: ${score}`;
  $('hud-best').textContent = `Terbaik: ${Math.max(best, world.state.challengeBest)}`;
  scene.targetRing.visible = world.state.challenge === 'building' || world.state.challenge === 'shaking';
  bannerEl.classList.toggle('show', world.state.quakeActive);
  bannerEl.textContent = world.state.quakeActive ? 'GEMPA!' : '';
}

function showResult() {
  const s = world.state;
  $('result-score').textContent = `${s.challengeScore}`;
  $('result-height').textContent = `${s.challengeHeight.toFixed(1)} m`;
  $('result-stability').textContent = `${Math.round(s.challengeStability * 100)}%`;
  $('result-best').textContent = `${Math.max(best, s.challengeBest)}`;
  const good = s.challengeScore >= 500;
  $('result-title').textContent = good ? 'Menara Bertahan!' : 'Menara Runtuh!';
  resultEl.classList.add('show');
  audio.result(good);
  if (s.challengeScore > best) {
    best = s.challengeScore;
    try {
      localStorage.setItem('tumbleworks3d.best', String(best));
    } catch {
      /* storage unavailable */
    }
  }
}

function hideResult() {
  resultEl.classList.remove('show');
}

function setScreen(next) {
  screen = next;
  titleEl.classList.toggle('show', next === 'title');
  pausedEl.classList.toggle('show', next === 'paused');
  hudEl.classList.toggle('show', next !== 'title');
  toolbarEl.classList.toggle('show', next !== 'title');
  if (next === 'playing') rebuildGhost();
}

function startPlaying() {
  audio.unlock();
  hideResult();
  setScreen('playing');
}

// ---- Input wiring ----
function setTool(tool) {
  world.setTool(tool);
  refreshToolbar();
  rebuildGhost();
  audio.click();
}

for (const btn of toolButtons) {
  btn.addEventListener('click', () => setTool(btn.dataset.tool));
}
$('btn-gravity').addEventListener('click', () => {
  world.cycleGravity();
  refreshToolbar();
  audio.click();
});
$('btn-wind').addEventListener('click', () => {
  world.cycleWind();
  refreshToolbar();
  audio.click();
});
$('btn-quake').addEventListener('click', () => {
  if (world.startQuake()) audio.quake();
});
$('btn-challenge').addEventListener('click', () => {
  world.startChallenge();
  hideResult();
  audio.click();
});
$('btn-clear').addEventListener('click', () => {
  world.clearAll();
  hideResult();
  audio.click();
});
$('btn-sound').addEventListener('click', () => {
  audioMuted = audio.toggleMute();
  refreshToolbar();
});
$('title-play').addEventListener('click', startPlaying);
$('paused-resume').addEventListener('click', () => setScreen('playing'));
$('result-again').addEventListener('click', () => {
  hideResult();
  world.clearAll();
  world.startChallenge();
});
$('result-close').addEventListener('click', hideResult);

input.onPointerDown = (e) => {
  audio.unlock();
  if (screen !== 'playing') return;
  const tool = world.state.tool;
  if (tool === 'grab') {
    const m = input.mouse();
    const hit = scene.pick(m.x, m.y, [...meshes.values()]);
    if (hit) {
      grabbed = world.nearestEntry(hit.point.x, hit.point.y, hit.point.z, 3);
      if (grabbed) grabbed.body.wakeUp();
    }
    return;
  }
  if (tool === 'erase') {
    const m = input.mouse();
    const hit = scene.pick(m.x, m.y, [...meshes.values()]);
    if (hit && world.eraseAt(hit.point.x, hit.point.y, hit.point.z, 2.2)) audio.erase();
    return;
  }
  if (tool === 'bomb') {
    const p = placementPoint();
    if (p) {
      world.bombAt(p.x, p.y, p.z);
      scene.showFlash(p.x, p.y, p.z);
      audio.boom();
    }
    return;
  }
  const p = placementPoint();
  if (!p) return;
  if (tool === 'cart') world.placeCart(p.x, p.y, p.z, world.state.ghostAngle);
  else world.placePart(tool, p.x, p.y, p.z, world.state.ghostAngle);
  audio.place();
};

input.onPointerUp = () => {
  grabbed = null;
};

// ---- Main loop ----
let last = performance.now();
let acc = 0;
let shotFrozen = false;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000;
  // In shot mode the frames can be slow (software WebGL), so let the
  // simulation and the shot timer follow real time instead of lagging behind
  // the 0.1s cap; in normal play the cap keeps a hitch from jumping the sim.
  const dt = shotMode ? Math.min(1, rawDt) : Math.min(0.1, rawDt);
  last = now;

  // Camera controls.
  const orbit = input.takeOrbit();
  if (orbit.dx || orbit.dy) camera.orbit(orbit.dx, orbit.dy);
  const wheel = input.takeWheel();
  if (wheel) camera.zoom(wheel);
  const pan = input.panStep();
  if (pan.x || pan.z) camera.pan(pan.x, pan.z);

  // Keyboard actions.
  for (const action of input.takeActions()) {
    if (action === 'pause') {
      if (screen === 'playing') setScreen('paused');
      else if (screen === 'paused') setScreen('playing');
    } else if (action === 'quake') {
      if (world.startQuake()) audio.quake();
    } else if (action === 'gravity') {
      world.cycleGravity();
      refreshToolbar();
      audio.click();
    } else if (action === 'wind') {
      world.cycleWind();
      refreshToolbar();
      audio.click();
    } else if (action === 'clear') {
      world.clearAll();
      hideResult();
      audio.click();
    } else if (action === 'rotate') {
      world.state.ghostAngle += Math.PI / 4;
      audio.click();
    } else if (action === 'confirm') {
      if (screen === 'title') startPlaying();
      else if (screen === 'paused') setScreen('playing');
      else if (resultEl.classList.contains('show')) hideResult();
    } else if (action === 'challenge') {
      world.startChallenge();
      hideResult();
      audio.click();
    } else if (action === 'resetView') {
      camera.reset();
      audio.click();
    }
  }
  const toolKey = input.takeToolKey();
  if (toolKey) setTool(toolKey);

  // Grab: pull the held body toward the mouse.
  if (grabbed) {
    const target = grabPoint();
    if (target) {
      const b = grabbed.body;
      b.wakeUp();
      const k = 60;
      b.velocity.x += (target.x - b.position.x) * k * dt;
      b.velocity.y += (target.y - b.position.y) * k * dt;
      b.velocity.z += (target.z - b.position.z) * k * dt;
    }
  }

  // Fixed-step physics.
  if ((screen === 'playing' || shotMode) && !shotFrozen) {
    acc += dt;
    let guard = 0;
    const maxSteps = shotMode ? 60 : 5;
    while (acc >= STEP && guard < maxSteps) {
      const events = world.step(STEP, now / 1000);
      if (events & EVENT_RESULT) showResult();
      acc -= STEP;
      guard += 1;
    }
    if (guard >= maxSteps) acc = 0;
  }

  if (shotMode && !shotFrozen) {
    // Once the staged moment is ready, freeze the simulation so the frame
    // stays exactly at the dramatic moment no matter how slow the renderer
    // is or how long the screenshot runner takes to capture it.
    if (shots.tick(dt)) shotFrozen = true;
  }

  updateGhost();
  syncMeshes();
  camera.setShake(world.state.shake);
  camera.apply();
  scene.render(dt);
  refreshHud();
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  scene.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

// ---- Shot staging ----
// Start the staged scene only once the page has loaded: the libraries are
// ~1 MB, so the game loop would otherwise run through the staged action
// before the screenshot runner can observe it.
if (shotMode) {
  const setupShot = () => {
    // The cover shows the title screen over the live scene (tower and cart
    // flank the panel); the other shots show the playing screen.
    if (shotMode === 'start') {
      setScreen('title');
      shots.setupStart();
    } else {
      setScreen('playing');
      if (shotMode === 'play') shots.setupPlay();
      else if (shotMode === 'flight') shots.setupFlight();
      else if (shotMode === 'build') shots.setupBuild();
    }
    window.__shotReady = false;
  };
  if (document.readyState === 'complete') setupShot();
  else window.addEventListener('load', setupShot);
} else {
  setScreen('title');
}

refreshToolbar();
rebuildGhost();
requestAnimationFrame(frame);
