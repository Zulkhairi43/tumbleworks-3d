// The physics world, on cannon-es: gravity, a static ground plane, boxes,
// spheres and pin-jointed carts, sleeping bodies, radial blasts and quakes.
// The game never touches cannon-es directly; it uses the helpers here.

import * as CANNON from 'cannon-es';
import { FIELD, GRAVITY, SIZES, WIND } from './config.js';

export function createPhysics() {
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, GRAVITY.normal.y, 0),
  });
  world.allowSleep = true;
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.defaultContactMaterial.friction = 0.5;
  world.defaultContactMaterial.restitution = 0.15;

  const matGround = new CANNON.Material('ground');
  const matWood = new CANNON.Material('wood');
  const matRubber = new CANNON.Material('rubber');
  const matMetal = new CANNON.Material('metal');
  world.addContactMaterial(new CANNON.ContactMaterial(matGround, matWood, { friction: 0.7, restitution: 0.05 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matGround, matRubber, { friction: 0.9, restitution: 0.3 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matGround, matMetal, { friction: 0.4, restitution: 0.1 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matWood, matWood, { friction: 0.6, restitution: 0.05 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matWood, matRubber, { friction: 0.7, restitution: 0.1 }));

  const bodies = []; // {body, kind, mesh, placed, isBalloon}
  const joints = [];
  const groundBody = new CANNON.Body({
    type: CANNON.Body.STATIC,
    shape: new CANNON.Plane(),
    material: matGround,
  });
  groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(groundBody);

  // Invisible walls around the field so pieces stay in view.
  const wallDefs = [
    { pos: [0, 8, -FIELD.size / 2], quat: [0, 0, 0] },
    { pos: [0, 8, FIELD.size / 2], quat: [0, Math.PI, 0] },
    { pos: [-FIELD.size / 2, 8, 0], quat: [0, Math.PI / 2, 0] },
    { pos: [FIELD.size / 2, 8, 0], quat: [0, -Math.PI / 2, 0] },
  ];
  for (const w of wallDefs) {
    const wall = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane(), material: matGround });
    wall.position.set(w.pos[0], w.pos[1], w.pos[2]);
    wall.quaternion.setFromEuler(0, w.quat[1], 0);
    world.addBody(wall);
  }

  function materialFor(kind) {
    if (kind === 'ball' || kind === 'wheel') return matRubber;
    if (kind === 'cart') return matMetal;
    return matWood;
  }

  function shapeFor(kind) {
    if (kind === 'ball' || kind === 'balloon') return new CANNON.Sphere(SIZES.ball.r);
    if (kind === 'wheel') return new CANNON.Sphere(SIZES.wheel.r);
    if (kind === 'plank') return new CANNON.Box(new CANNON.Vec3(SIZES.plank.x / 2, SIZES.plank.y / 2, SIZES.plank.z / 2));
    if (kind === 'ramp') return new CANNON.Box(new CANNON.Vec3(SIZES.ramp.x / 2, SIZES.ramp.y / 2, SIZES.ramp.z / 2));
    if (kind === 'cart') return new CANNON.Box(new CANNON.Vec3(SIZES.cart.x / 2, SIZES.cart.y / 2, SIZES.cart.z / 2));
    return new CANNON.Box(new CANNON.Vec3(SIZES.crate.x / 2, SIZES.crate.y / 2, SIZES.crate.z / 2));
  }

  function addPart(kind, x, y, z, angleY = 0) {
    const body = new CANNON.Body({
      mass: kind === 'balloon' ? 0.4 : kind === 'ball' ? 1.2 : kind === 'wheel' ? 1.5 : kind === 'cart' ? 3 : 2,
      shape: shapeFor(kind),
      position: new CANNON.Vec3(x, y, z),
      material: materialFor(kind),
      allowSleep: true,
      sleepSpeedLimit: 0.5,
      sleepTimeLimit: 0.6,
    });
    if (angleY) body.quaternion.setFromEuler(0, angleY, 0);
    if (kind === 'ramp') body.quaternion.setFromEuler(0, angleY, -0.35);
    world.addBody(body);
    const entry = { body, kind, mesh: null, placed: true, isBalloon: kind === 'balloon' };
    bodies.push(entry);
    return entry;
  }

  /** A cart: a metal chassis with two rolling wheel bodies pinned to it. */
  function addCart(x, y, z, angleY = 0) {
    const chassis = addPart('cart', x, y + 0.9, z, angleY);
    const wheelL = addPart('wheel', x - 0.9, y + 0.7, z + 0.55, angleY);
    const wheelR = addPart('wheel', x + 0.9, y + 0.7, z + 0.55, angleY);
    const wheelL2 = addPart('wheel', x - 0.9, y + 0.7, z - 0.55, angleY);
    const wheelR2 = addPart('wheel', x + 0.9, y + 0.7, z - 0.55, angleY);
    const pins = [
      [-0.9, -0.1, 0.55, wheelL],
      [0.9, -0.1, 0.55, wheelR],
      [-0.9, -0.1, -0.55, wheelL2],
      [0.9, -0.1, -0.55, wheelR2],
    ];
    for (const [px, py, pz, wheel] of pins) {
      const c = new CANNON.PointToPointConstraint(
        chassis.body,
        new CANNON.Vec3(px, py, pz),
        wheel.body,
        new CANNON.Vec3(0, 0, 0),
      );
      world.addConstraint(c);
      joints.push(c);
    }
    chassis.wheels = [wheelL, wheelR, wheelL2, wheelR2];
    return chassis;
  }

  function removeEntry(entry) {
    const at = bodies.indexOf(entry);
    if (at !== -1) bodies.splice(at, 1);
    for (let i = joints.length - 1; i >= 0; i -= 1) {
      const j = joints[i];
      if (j.bodyA === entry.body || j.bodyB === entry.body) {
        world.removeConstraint(j);
        joints.splice(i, 1);
      }
    }
    world.removeBody(entry.body);
  }

  function removeAllPlaced() {
    for (const entry of [...bodies]) {
      if (entry.placed) removeEntry(entry);
    }
  }

  function wakeAll() {
    for (const entry of bodies) entry.body.wakeUp();
  }

  function radialBlast(x, y, z, radius, power) {
    for (const entry of bodies) {
      const b = entry.body;
      if (b.type === CANNON.Body.STATIC) continue;
      const dx = b.position.x - x;
      const dy = b.position.y - y;
      const dz = b.position.z - z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      if (d > radius) continue;
      const fall = 1 - d / radius;
      b.wakeUp();
      const imp = power * fall;
      b.velocity.x += (dx / d) * imp;
      b.velocity.y += (dy / d) * imp + imp * 0.55;
      b.velocity.z += (dz / d) * imp;
      b.angularVelocity.x += (Math.random() - 0.5) * 4 * fall;
      b.angularVelocity.z += (Math.random() - 0.5) * 4 * fall;
    }
  }

  function setGravity(mode) {
    const g = GRAVITY[mode];
    world.gravity.set(g.x, g.y, g.z);
  }

  function step(dt, windMode, quakeStrength, time) {
    // Balloons pull upward against gravity.
    for (const entry of bodies) {
      if (!entry.isBalloon) continue;
      const b = entry.body;
      b.applyForce(new CANNON.Vec3(0, 26 * b.mass, 0));
      if (b.velocity.y > 3.5) b.velocity.y = 3.5;
    }
    // Wind pushes sideways.
    const windX = WIND[windMode];
    if (windX !== 0) {
      for (const entry of bodies) {
        const b = entry.body;
        if (b.type === CANNON.Body.STATIC) continue;
        b.applyForce(new CANNON.Vec3(windX * b.mass * 0.6, 0, 0));
      }
    }
    // Quake shakes everything sideways.
    if (quakeStrength > 0) {
      const shake = Math.sin(time * 22) * quakeStrength;
      for (const entry of bodies) {
        const b = entry.body;
        if (b.type === CANNON.Body.STATIC) continue;
        b.velocity.x += shake * dt * (b.position.y < 2 ? 1 : 0.5);
      }
    }
    world.step(1 / 60, dt, 3);
    // Safety: drop anything that fell out of the world.
    for (const entry of [...bodies]) {
      if (entry.body.position.y < -30) removeEntry(entry);
    }
  }

  return {
    world,
    bodies,
    joints,
    addPart,
    addCart,
    removeEntry,
    removeAllPlaced,
    wakeAll,
    radialBlast,
    setGravity,
    step,
  };
}
