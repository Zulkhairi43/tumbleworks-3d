// Staged scenes for the four screenshots, driven by ?shot=start|play|flight|build.
// Each setup builds a scene with the same tools the player uses, then tick()
// advances it until the dramatic moment and sets window.__shotReady so the
// screenshot runner knows the frame is ready to capture.

export function createShots(world, scene, camera) {
  let mode = null;
  let t = 0;
  let bombed = false;
  let ready = false;

  function tower(x, z, n) {
    for (let i = 0; i < n; i += 1) world.placePart('crate', x, 0.7 + i * 1.4, z, 0);
  }

  function setupStart() {
    mode = 'start';
    t = 0;
    // A tower flanking the title panel on the left, a cart on the right.
    tower(-7, -2, 5);
    world.placePart('plank', -7, 7.7, -2, 0);
    world.placePart('ball', -7, 9.2, -2, 0);
    world.placeCart(7, 0.6, -2, -0.4);
    world.placePart('balloon', 2, 5, -5, 0);
    world.placePart('ramp', 0, 1.4, 4, 0.3);
    world.placePart('ball', -2, 3, 4, 0);
    camera.setView([0, 2.2, 0], 0.65, 1.02, 24);
  }

  function setupPlay() {
    mode = 'play';
    t = 0;
    bombed = false;
    // Two towers joined by a bridge, a ball on top: dense, so the collapse
    // fills the frame instead of a single lonely tower.
    tower(-4, -3, 5);
    tower(4, -3, 5);
    world.placePart('plank', 0, 7.5, -3, 0);
    world.placePart('ball', 0, 8.6, -3, 0);
    world.placePart('crate', -4, 7.7, -3, 0);
    world.placePart('crate', 4, 7.7, -3, 0);
    world.placePart('balloon', 6, 6, -5, 0);
    world.startQuake();
    camera.setView([0, 3, 0], 0.6, 1.0, 26);
  }

  function setupFlight() {
    mode = 'flight';
    t = 0;
    // A cart launched off a ramp: captured at peak flight, clearly airborne.
    // A crate tower, a plank and a balloon in the background show the variety.
    world.placePart('ramp', -2, 1.2, 0, 0.5);
    tower(6, -4, 4);
    world.placePart('plank', 6, 5.9, -4, 0);
    world.placePart('ball', 6, 7.2, -4, 0);
    world.placePart('balloon', -7, 5, -5, 0);
    world.placePart('ball', 2, 1, 5, 0);
    const cart = world.placeCart(-6, 0.6, 0, 0);
    // Launch mostly upward so the cart peaks high in the centre of the frame
    // (and clears the ramp instead of hitting it).
    const launch = (entry) => {
      entry.body.velocity.set(6, 16, 0);
      entry.body.angularVelocity.set(0, 0, -0.5);
    };
    launch(cart);
    for (const wheel of cart.wheels ?? []) launch(wheel);
    camera.setView([0, 2, 0], 0.5, 1.0, 24);
  }

  function setupBuild() {
    mode = 'build';
    t = 0;
    // A bridge with a middle support, so it partly survives the quake and the
    // result panel shows a real, positive score instead of 0%.
    tower(-5, 0, 3);
    tower(5, 0, 3);
    world.placePart('crate', 0, 0.7, 0, 0);
    world.placePart('plank', -2.5, 4.5, 0, 0);
    world.placePart('plank', 2.5, 4.5, 0, 0);
    world.placePart('balloon', -7, 5, -4, 0);
    world.startChallenge();
    world.startQuake();
    camera.setView([0, 2.5, 0], 0.6, 1.0, 24);
  }

  function tick(dt) {
    if (ready || !mode) return false;
    t += dt;
    if (mode === 'start') {
      if (t > 1.0) ready = true;
    } else if (mode === 'play') {
      if (t > 0.8 && !bombed) {
        bombed = true;
        world.bombAt(0, 5, -3);
        scene.showFlash(0, 5, -3);
      }
      if (t > 1.3) ready = true;
    } else if (mode === 'flight') {
      if (t > 0.7) ready = true;
    } else if (mode === 'build') {
      if (world.state.challenge === 'done') ready = true;
      if (t > 9) ready = true;
    }
    if (ready) {
      window.__shotReady = true;
      return true;
    }
    return false;
  }

  return { setupStart, setupPlay, setupFlight, setupBuild, tick };
}
