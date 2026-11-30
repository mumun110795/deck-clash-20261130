// The arena: a pirate ship's deck at golden sunset.
// Plank deck with a marked centre line, main mast with a furled sail,
// railings, barrels, crates, rope coils, two lantern posts and the ship's
// wheel; beyond the rails a sea plane, warm gradient sky, low sun and
// distant island silhouettes. Warm key light plus a cool rim light keep
// both fighters readable against the mid-tone deck.

const THREE = window.THREE;

function mat(color, emissive = 0x000000) {
  return new THREE.MeshLambertMaterial({ color, emissive });
}

function box(w, h, d, material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

/** A vertical gradient sky painted on a canvas (generated, never fetched). */
function makeSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  // Soft pastel sunset, canvas top = top of the sky: pale lavender
  // melting through soft pink into peach and a cream horizon. Many
  // close stops keep the blend smooth, with no banding.
  grad.addColorStop(0, '#9d8fc7');
  grad.addColorStop(0.22, '#b89fd0');
  grad.addColorStop(0.42, '#d9a9c6');
  grad.addColorStop(0.58, '#f0b3c0');
  grad.addColorStop(0.72, '#ffc2a4');
  grad.addColorStop(0.85, '#ffdcae');
  grad.addColorStop(1, '#ffecca');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

/** A gentle depth gradient for the sea (generated, never fetched). */
function makeSeaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  // Canvas top maps to the far edge of the plane: pale and hazy where
  // the sea meets the sky, deepening to a soft blue-teal at the hull.
  grad.addColorStop(0, '#bcd6e4');
  grad.addColorStop(0.35, '#93bfd4');
  grad.addColorStop(0.7, '#6fa6c2');
  grad.addColorStop(1, '#5892b4');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

export function createArena(scene) {
  const wood = mat(0x90643f);
  const woodDark = mat(0x755134);
  const woodLight = mat(0xa9774c);
  const rope = mat(0xc9a86a);
  const cream = mat(0xf2e3c6);
  const iron = mat(0x474c58);

  // Gentle distance fog in the horizon tone: the background melts
  // softly into the sky instead of ending on a hard edge. The near
  // distance keeps the fighters and the lane completely clear of it.
  scene.fog = new THREE.Fog(0xf8cfb2, 16, 46);
  // Peach backdrop colour: any sliver of frame the sky plane cannot
  // cover from the angled camera melts into the sunset instead of
  // showing through as black.
  scene.background = new THREE.Color(0xf3c39c);

  // Sky backdrop, sun and islands.
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(230, 90),
    new THREE.MeshBasicMaterial({ map: makeSkyTexture(), fog: false }),
  );
  sky.position.set(0, 10, -34);
  scene.add(sky);
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe9bb, fog: false }),
  );
  sun.position.set(-9, 4.6, -33);
  scene.add(sun);
  const islandM = mat(0x6b5878);
  for (const [x, w, h] of [[-16, 9, 1.3], [13, 11, 1.7], [24, 7, 1.0]]) {
    const island = box(w, h, 1, islandM);
    island.position.set(x, h / 2 - 0.85, -28);
    scene.add(island);
  }

  // Sea: a broad gradient plane that runs under the hull, so water
  // fills the view below the deck's front edge as well as beyond the
  // stern rail.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 40),
    new THREE.MeshLambertMaterial({ map: makeSeaTexture() }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.55, -13);
  scene.add(sea);

  // Deck: individual planks in varied warm browns, so the floor has
  // tonal life instead of one flat orange slab. The top surface sits
  // at y = 0.
  const plankTones = [0x9a6a44, 0x8f6240, 0xa2714b, 0x96684a, 0x87603e, 0x9e6e47];
  for (let i = 0; i < 10; i += 1) {
    const plank = box(21, 0.5, 0.84, mat(plankTones[(i * 7 + 3) % plankTones.length]));
    plank.position.set(0, -0.25, -3.78 + i * 0.84);
    scene.add(plank);
  }
  for (let i = 1; i < 10; i += 1) {
    const seam = box(21, 0.02, 0.05, woodDark);
    seam.position.set(0, 0.005, -4.2 + i * 0.84);
    scene.add(seam);
  }
  for (const x of [-6.4, -3.2, 3.2, 6.4]) {
    const strip = box(0.06, 0.02, 8.4, woodDark);
    strip.position.set(x, 0.005, 0);
    scene.add(strip);
  }
  // Marked centre line the fighters start across.
  const centre = box(0.14, 0.03, 8.4, cream);
  centre.position.set(0, 0.01, 0);
  scene.add(centre);
  const edge = box(21, 0.56, 0.3, woodLight);
  edge.position.set(0, -0.24, 4.2);
  scene.add(edge);

  // Main mast with a furled sail, set back from the fighting lane.
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 11, 10), woodDark);
  mast.position.set(-4.8, 5.5, -2.6);
  scene.add(mast);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6.4, 8), woodDark);
  yard.rotation.z = Math.PI / 2;
  yard.position.set(-4.8, 8.6, -2.6);
  scene.add(yard);
  const sail = box(5.6, 0.85, 0.3, cream);
  sail.position.set(-4.8, 8.05, -2.6);
  scene.add(sail);
  for (const x of [-7.0, -4.8, -2.6]) {
    const tie = box(0.09, 1.0, 0.36, rope);
    tie.position.set(x, 8.05, -2.6);
    scene.add(tie);
  }
  const crowsNest = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.6, 10), wood);
  crowsNest.position.set(-4.8, 9.9, -2.6);
  scene.add(crowsNest);

  // Railings along the back and both ends.
  const railM = woodDark;
  for (let x = -10; x <= 10; x += 2) {
    const post = box(0.14, 1.1, 0.14, railM);
    post.position.set(x, 0.55, -3.9);
    scene.add(post);
  }
  const railTop = box(21, 0.12, 0.18, railM);
  railTop.position.set(0, 1.12, -3.9);
  scene.add(railTop);
  const railMid = box(21, 0.09, 0.12, railM);
  railMid.position.set(0, 0.6, -3.9);
  scene.add(railMid);
  for (const side of [-1, 1]) {
    for (let z = -3; z <= 3.6; z += 2.2) {
      const post = box(0.14, 1.1, 0.14, railM);
      post.position.set(side * 10.2, 0.55, z);
      scene.add(post);
    }
    const endRail = box(0.18, 0.12, 8.4, railM);
    endRail.position.set(side * 10.2, 1.12, 0);
    scene.add(endRail);
  }

  // Barrels, crates and rope coils dress the edges of the lane, each
  // with its own slight tonal shift instead of one shared flat colour.
  function barrel(x, z, tone) {
    const g = new THREE.Group();
    const bodyB = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 12), mat(tone));
    bodyB.position.y = 0.48;
    g.add(bodyB);
    for (const y of [0.2, 0.76]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.07, 12), iron);
      band.position.y = y;
      g.add(band);
    }
    g.position.set(x, 0, z);
    scene.add(g);
  }
  barrel(-6.8, -3.0, 0x96684a);
  barrel(-7.6, -2.8, 0x86603e);
  barrel(7.4, -3.0, 0x9c6c46);
  function crate(x, z, s, ry, tone) {
    const c = box(s, s, s, mat(tone));
    c.position.set(x, s / 2, z);
    c.rotation.y = ry;
    scene.add(c);
    const lid = box(s * 1.04, 0.07, s * 1.04, woodDark);
    lid.position.set(x, s + 0.03, z);
    lid.rotation.y = ry;
    scene.add(lid);
  }
  crate(6.6, -3.1, 0.95, 0.3, 0xa9774c);
  crate(6.7, -3.0, 0.62, -0.2, 0x9a6c42);
  crate(-6.2, 2.9, 0.8, 0.5, 0x8f6240);
  for (const [x, z] of [[-8.6, 1.8], [8.8, 2.2], [4.9, -3.3]]) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 8, 18), rope);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(x, 0.08, z);
    scene.add(coil);
  }

  // Ship's wheel on a stand at the back.
  const wheel = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 20), woodDark);
  wheel.add(rim);
  for (let i = 0; i < 4; i += 1) {
    const spoke = box(0.08, 1.55, 0.08, woodDark);
    spoke.rotation.z = (i * Math.PI) / 4;
    wheel.add(spoke);
  }
  wheel.position.set(5.7, 1.5, -3.4);
  scene.add(wheel);
  const wheelStand = box(0.5, 1.0, 0.4, woodDark);
  wheelStand.position.set(5.7, 0.5, -3.4);
  scene.add(wheelStand);

  // Two lantern posts; their flames flicker in update().
  const flames = [];
  for (const x of [-8.8, 8.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 8), iron);
    post.position.set(x, 1.3, -2.4);
    scene.add(post);
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc46b }),
    );
    flame.position.set(x, 2.75, -2.4);
    scene.add(flame);
    flames.push(flame);
    const glow = new THREE.PointLight(0xffa64d, 0.7, 9);
    glow.position.set(x, 2.75, -2.0);
    scene.add(glow);
  }

  // Lighting: a warm hemisphere (peach sky, warm deck bounce) under a
  // warm directional key that throws soft shadows, plus a cool rim
  // from behind so both fighters sit in the same soft sunset light.
  scene.add(new THREE.HemisphereLight(0xffe7c4, 0x8a6a52, 1.0));
  const key = new THREE.DirectionalLight(0xffc38a, 1.1);
  key.position.set(-6, 9, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -11;
  key.shadow.camera.right = 11;
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -4;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 32;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const rimLight = new THREE.DirectionalLight(0xa9c6ff, 0.45);
  rimLight.position.set(3, 5, -8);
  scene.add(rimLight);

  // Every solid (Lambert) mesh in the arena casts and catches the key
  // light's soft shadows; the sky, sun and flames are unlit basics and
  // stay out of the shadow pass.
  scene.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshLambertMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return {
    update(time) {
      for (let i = 0; i < flames.length; i += 1) {
        const s = 1 + Math.sin(time * 11 + i * 2.4) * 0.15;
        flames[i].scale.setScalar(s);
      }
    },
  };
}
