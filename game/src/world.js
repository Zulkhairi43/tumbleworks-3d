// The game's rules and state, with no drawing and no browser in it: the
// physics world, the build tools, the tower challenge. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react
// (sounds, announcements) without the world knowing about screens or sound.

import * as CANNON from 'cannon-es';
import { FIELD, MAX_BODIES, QUAKE_SECONDS, SETTLE_SECONDS, SIZES, TARGET_Y } from './config.js';
import { createPhysics } from './physics.js';

export const EVENT_PLACE = 1;
export const EVENT_BOOM = 2;
export const EVENT_QUAKE = 4;
export const EVENT_RESULT = 8;

export function createWorld(random) {
  const physics = createPhysics();
  const state = {
    tool: 'crate',
    ghostAngle: 0,
    gravityMode: 'normal',
    windMode: 'off',
    quakeTime: 0,
    quakeActive: false,
    challenge: 'idle', // idle | building | shaking | done
    challengeBest: 0,
    challengeScore: 0,
    challengeStability: 0,
    challengeHeight: 0,
    resultTimer: 0,
    placedCount: 0,
    elapsed: 0,
    shake: 0,
  };

  function halfHeight(entry) {
    const b = entry.body;
    if (entry.kind === 'ball' || entry.kind === 'balloon') return SIZES.ball.r;
    if (entry.kind === 'wheel') return SIZES.wheel.r;
    const s = entry.kind === 'plank' ? SIZES.plank : entry.kind === 'ramp' ? SIZES.ramp : entry.kind === 'cart' ? SIZES.cart : SIZES.crate;
    return Math.max(s.x, s.y, s.z) / 2;
  }

  function bodyTop(entry) {
    const b = entry.body;
    if (entry.kind === 'ball' || entry.kind === 'balloon') return b.position.y + SIZES.ball.r;
    if (entry.kind === 'wheel') return b.position.y + SIZES.wheel.r;
    const s = entry.kind === 'plank' ? SIZES.plank : entry.kind === 'ramp' ? SIZES.ramp : entry.kind === 'cart' ? SIZES.cart : SIZES.crate;
    const hx = s.x / 2;
    const hy = s.y / 2;
    const hz = s.z / 2;
    let top = -Infinity;
    for (const sx of [1, -1]) {
      for (const sy of [1, -1]) {
        for (const sz of [1, -1]) {
          const v = b.quaternion.vmult(new CANNON.Vec3(sx * hx, sy * hy, sz * hz));
          top = Math.max(top, b.position.y + v.y);
        }
      }
    }
    return top;
  }

  function placePart(kind, x, y, z, angleY) {
    if (physics.bodies.length >= MAX_BODIES + 4) {
      const oldest = physics.bodies.find((e) => e.placed);
      if (oldest) physics.removeEntry(oldest);
    }
    const entry = physics.addPart(kind, x, y, z, angleY ?? state.ghostAngle);
    state.placedCount += 1;
    return entry;
  }

  function placeCart(x, y, z, angleY) {
    if (physics.bodies.length >= MAX_BODIES + 4) {
      const oldest = physics.bodies.find((e) => e.placed);
      if (oldest) physics.removeEntry(oldest);
    }
    const chassis = physics.addCart(x, y, z, angleY ?? state.ghostAngle);
    state.placedCount += 5;
    return chassis;
  }

  function eraseAt(x, y, z, maxDist = 2.2) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const entry of physics.bodies) {
      if (!entry.placed) continue;
      const dx = entry.body.position.x - x;
      const dy = entry.body.position.y - y;
      const dz = entry.body.position.z - z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = entry;
      }
    }
    if (best !== null) {
      physics.removeEntry(best);
      return true;
    }
    return false;
  }

  function nearestEntry(x, y, z, maxDist) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const entry of physics.bodies) {
      if (!entry.placed) continue;
      const dx = entry.body.position.x - x;
      const dy = entry.body.position.y - y;
      const dz = entry.body.position.z - z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = entry;
      }
    }
    return best;
  }

  function bombAt(x, y, z) {
    physics.radialBlast(x, y, z, 7, 14);
    return true;
  }

  function setTool(tool) {
    state.tool = tool;
  }

  function cycleGravity() {
    state.gravityMode =
      state.gravityMode === 'normal' ? 'flip' : state.gravityMode === 'flip' ? 'zero' : 'normal';
    physics.setGravity(state.gravityMode);
    physics.wakeAll();
    return state.gravityMode;
  }

  function cycleWind() {
    state.windMode = state.windMode === 'off' ? 'right' : state.windMode === 'right' ? 'left' : 'off';
    physics.wakeAll();
    return state.windMode;
  }

  function startQuake() {
    if (state.quakeActive) return false;
    state.quakeActive = true;
    state.quakeTime = 0;
    physics.wakeAll();
    return true;
  }

  function startChallenge() {
    state.challenge = 'building';
    state.challengeScore = 0;
    state.challengeStability = 0;
    state.challengeHeight = 0;
    state.resultTimer = 0;
  }

  function towerStats() {
    // Height reached: the highest top of any placed structural body (balloons
    // float up and do not count). Stability: the share of placed mass still
    // standing on the ground (above it, inside the field, barely moving).
    let top = FIELD.groundY;
    let placed = 0;
    let standing = 0;
    for (const entry of physics.bodies) {
      if (!entry.placed || entry.isBalloon) continue;
      placed += 1;
      const t = bodyTop(entry);
      if (t > top) top = t;
      const b = entry.body;
      const speed = Math.sqrt(b.velocity.x ** 2 + b.velocity.y ** 2 + b.velocity.z ** 2);
      const inside = Math.abs(b.position.x) < FIELD.size / 2 && Math.abs(b.position.z) < FIELD.size / 2;
      if (b.position.y > 0.3 && inside && speed < 1.2) standing += 1;
    }
    const height = placed === 0 ? 0 : Math.max(0, Math.min(FIELD.groundY + 12, top) - FIELD.groundY);
    const stability = placed === 0 ? 0 : standing / placed;
    return { height, stability, placed, standing };
  }

  function finishChallenge() {
    const { height, stability } = towerStats();
    const heightFrac = Math.min(1, height / TARGET_Y);
    const score = Math.round(1000 * heightFrac * (0.35 + 0.65 * stability));
    state.challengeHeight = height;
    state.challengeStability = stability;
    state.challengeScore = score;
    state.challenge = 'done';
    state.resultTimer = 0;
    if (score > state.challengeBest) state.challengeBest = score;
    return { height, stability, score };
  }

  function clearAll() {
    physics.removeAllPlaced();
    state.placedCount = 0;
    state.quakeActive = false;
    state.quakeTime = 0;
    if (state.challenge === 'building') state.challenge = 'idle';
  }

  function step(dt, time) {
    let events = 0;
    state.elapsed += dt;
    let quakeStrength = 0;
    if (state.quakeActive) {
      state.quakeTime += dt;
      const t = state.quakeTime;
      quakeStrength = 14 * Math.min(1, t * 2);
      state.shake = Math.sin(t * 22) * 0.25;
      if (t < dt + 0.001) events |= EVENT_QUAKE;
      if (t >= QUAKE_SECONDS) {
        state.quakeActive = false;
        state.shake = 0;
        if (state.challenge === 'building') {
          state.challenge = 'shaking';
          state.resultTimer = 0;
        }
      }
    }
    if (state.challenge === 'shaking') {
      state.resultTimer += dt;
      if (state.resultTimer >= SETTLE_SECONDS) {
        finishChallenge();
        events |= EVENT_RESULT;
      }
    }
    if (state.challenge === 'done') state.resultTimer += dt;
    physics.step(dt, state.windMode, quakeStrength, time);
    return events;
  }

  return {
    state,
    physics,
    placePart,
    placeCart,
    eraseAt,
    nearestEntry,
    bombAt,
    setTool,
    cycleGravity,
    cycleWind,
    startQuake,
    startChallenge,
    towerStats,
    clearAll,
    step,
  };
}
