// The Three.js scene: renderer, sky, lights, ground, and one mesh per physics
// body. Meshes are created and removed beside their bodies; every frame the
// meshes copy their body's position and quaternion.

import * as THREE from 'three';
import { FIELD, PALETTE, SIZES } from './config.js';

function makeWoodMaterial(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05 });
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.sky);
  scene.fog = new THREE.Fog(PALETTE.fog, 45, 95);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);

  // Sun + sky fill.
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.4);
  sun.position.set(18, 26, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.camera.far = 80;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x8a6b46, 1.1));

  // Ground: a big grass disc on a dirt base, plus a build grid.
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(FIELD.size, 64),
    new THREE.MeshStandardMaterial({ color: 0x6fae56, roughness: 1, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(FIELD.size, FIELD.size, 0xffffff, 0xffffff);
  grid.position.y = 0.02;
  grid.material.transparent = true;
  grid.material.opacity = 0.18;
  scene.add(grid);

  // A few soft hills on the horizon for depth.
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x7fb56e, roughness: 1 });
  for (const [hx, hz, hr] of [[-26, -18, 12], [24, -24, 15], [30, 14, 10], [-28, 16, 11]]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(hr, 24, 16), hillMat);
    hill.scale.y = 0.35;
    hill.position.set(hx, -0.5, hz);
    scene.add(hill);
  }
  // Clouds.
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.9 });
  for (const [cx, cy, cz, s] of [[-14, 16, -20, 3], [8, 19, -26, 4], [20, 15, 10, 2.5], [-20, 18, 14, 3.2]]) {
    const cloud = new THREE.Group();
    for (const [ox, oy, oz, r] of [[0, 0, 0, 1], [1.1, 0.2, 0.3, 0.75], [-1.1, 0.1, -0.2, 0.7]]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r * s, 16, 12), cloudMat);
      puff.position.set(ox * s, oy * s, oz * s);
      puff.scale.y = 0.6;
      cloud.add(puff);
    }
    cloud.position.set(cx, cy, cz);
    scene.add(cloud);
  }

  // The gold target ring for the tower challenge (hidden unless building).
  const targetRing = new THREE.Mesh(
    new THREE.TorusGeometry(7, 0.09, 10, 64),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }),
  );
  targetRing.rotation.x = Math.PI / 2;
  targetRing.position.y = 6;
  targetRing.visible = false;
  scene.add(targetRing);

  // Bomb flash: an expanding transparent sphere, shown briefly.
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xff9f1c, transparent: true, opacity: 0 }),
  );
  flash.visible = false;
  scene.add(flash);
  let flashT = 1;

  function showFlash(x, y, z) {
    flash.position.set(x, y, z);
    flash.scale.setScalar(0.5);
    flash.material.opacity = 0.85;
    flash.visible = true;
    flashT = 0;
  }

  const boxGeo = {};
  function geometryFor(kind) {
    if (kind === 'ball' || kind === 'balloon') {
      if (!boxGeo.ball) boxGeo.ball = new THREE.SphereGeometry(SIZES.ball.r, 24, 18);
      return boxGeo.ball;
    }
    if (kind === 'wheel') {
      if (!boxGeo.wheel) boxGeo.wheel = new THREE.CylinderGeometry(SIZES.wheel.r, SIZES.wheel.r, 0.5, 24);
      return boxGeo.wheel;
    }
    if (kind === 'plank') {
      if (!boxGeo.plank) boxGeo.plank = new THREE.BoxGeometry(SIZES.plank.x, SIZES.plank.y, SIZES.plank.z);
      return boxGeo.plank;
    }
    if (kind === 'ramp') {
      if (!boxGeo.ramp) boxGeo.ramp = new THREE.BoxGeometry(SIZES.ramp.x, SIZES.ramp.y, SIZES.ramp.z);
      return boxGeo.ramp;
    }
    if (kind === 'cart') {
      if (!boxGeo.cart) boxGeo.cart = new THREE.BoxGeometry(SIZES.cart.x, SIZES.cart.y, SIZES.cart.z);
      return boxGeo.cart;
    }
    if (!boxGeo.crate) boxGeo.crate = new THREE.BoxGeometry(SIZES.crate.x, SIZES.crate.y, SIZES.crate.z);
    return boxGeo.crate;
  }

  const matCache = {};
  function materialFor(kind) {
    if (matCache[kind]) return matCache[kind];
    let mat;
    if (kind === 'ball') mat = new THREE.MeshStandardMaterial({ color: PALETTE.ball, roughness: 0.35, metalness: 0 });
    else if (kind === 'balloon') mat = new THREE.MeshStandardMaterial({ color: PALETTE.balloon, roughness: 0.25, metalness: 0 });
    else if (kind === 'wheel') mat = new THREE.MeshStandardMaterial({ color: PALETTE.rubber, roughness: 0.9, metalness: 0.1 });
    else if (kind === 'cart') mat = new THREE.MeshStandardMaterial({ color: PALETTE.metal, roughness: 0.45, metalness: 0.55 });
    else if (kind === 'ramp' || kind === 'plank') mat = makeWoodMaterial(PALETTE.wood);
    else mat = makeWoodMaterial(PALETTE.crate);
    matCache[kind] = mat;
    return mat;
  }

  function makeMesh(entry) {
    const mesh = new THREE.Mesh(geometryFor(entry.kind), materialFor(entry.kind));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (entry.kind === 'wheel') mesh.rotation.x = Math.PI / 2;
    if (entry.kind === 'balloon') {
      // A string under the balloon.
      const string = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6),
        new THREE.MeshBasicMaterial({ color: 0x3c323c }),
      );
      string.position.y = -SIZES.balloon.r - 0.45;
      mesh.add(string);
    }
    if (entry.kind === 'crate') {
      // Dark edge frame so crates read as boxes at a glance.
      const edge = new THREE.LineSegments(
        new THREE.EdgesGeometry(mesh.geometry),
        new THREE.LineBasicMaterial({ color: 0x7a4d16 }),
      );
      mesh.add(edge);
    }
    scene.add(mesh);
    return mesh;
  }

  function removeMesh(mesh) {
    scene.remove(mesh);
  }

  // Raycast against the ground and the given block meshes; returns the
  // closest hit { point, normal, mesh } or null.
  const raycaster = new THREE.Raycaster();
  function pick(ndcX, ndcY, blockMeshes) {
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const targets = [ground, ...blockMeshes];
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;
    const hit = hits[0];
    return { point: hit.point, normal: hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0), mesh: hit.object };
  }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function render(dt) {
    if (flash.visible) {
      flashT += dt * 2.2;
      flash.scale.setScalar(0.5 + flashT * 7);
      flash.material.opacity = Math.max(0, 0.85 - flashT);
      if (flashT >= 1) flash.visible = false;
    }
    renderer.render(scene, camera);
  }

  return {
    renderer,
    scene,
    camera,
    targetRing,
    makeMesh,
    removeMesh,
    pick,
    resize,
    render,
    showFlash,
  };
}
