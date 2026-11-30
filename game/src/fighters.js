// The two fighters, built from primitives with code-driven limb animation.
// REY is a broad rubber captain with oversized fists and a tricorn hat; KAGE
// is a slim indigo ninja with a headband, two long tails and a kunai.
// Models are built facing +x; the parent group flips them with rotation.y.
// Poses read the fighter state each frame: idle, walk, jump, block, hurt,
// victory, KO fall, and the attack poses moves.js drives through f.pose.

const THREE = window.THREE;

// Standard materials with a per-surface roughness, so the hemisphere +
// key + rim lights shade the fighters with soft gradients and a gentle
// specular sheen instead of flat Lambert colour.
function mat(color, rough = 0.78, metal = 0.0) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function box(w, h, d, material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

function ball(r, material, wSeg = 20, hSeg = 16, squash = null) {
  const geo = new THREE.SphereGeometry(r, wSeg, hSeg);
  if (squash) geo.scale(squash[0], squash[1], squash[2]);
  return new THREE.Mesh(geo, material);
}

function cyl(rTop, rBot, h, material, seg = 20) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), material);
}

function capsule(r, len, material) {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), material);
}

/** One arm: shoulder pivot, upper arm, elbow pivot, forearm and fist. */
function buildArm(mats, { upper, fore, fist, fistR, kunai = null, knuckles = false, guard = null }) {
  const shoulder = new THREE.Group();
  // Rounded shoulder ball flowing into a tapered capsule upper arm.
  shoulder.add(ball(0.105, upper, 18, 14));
  const upperMesh = capsule(0.088, 0.32, upper);
  upperMesh.position.y = -0.25;
  shoulder.add(upperMesh);
  const elbow = new THREE.Group();
  elbow.position.y = -0.5;
  elbow.add(ball(0.078, fore, 16, 12));
  // The forearm is a group (capsule + optional guard sleeve) because
  // poseArm stretches it by scaling y around the group's centre; the
  // capsule spans the same 0.46 the pose math expects.
  const foreMesh = new THREE.Group();
  foreMesh.add(capsule(0.068, 0.32, fore));
  if (guard) {
    const sleeve = cyl(0.09, 0.096, 0.3, guard, 16);
    sleeve.position.y = -0.03;
    foreMesh.add(sleeve);
    const bandRing = cyl(0.099, 0.099, 0.05, guard, 16);
    bandRing.position.y = 0.1;
    foreMesh.add(bandRing);
  }
  foreMesh.position.y = -0.23;
  elbow.add(foreMesh);
  // Slightly squashed sphere: a fist, not a billiard ball.
  const fistMesh = ball(fistR, fist, 20, 16, [1, 0.92, 1.06]);
  fistMesh.position.y = -0.52;
  elbow.add(fistMesh);
  // Optional fist gear: four knuckle bumps across the punching face (the
  // -y side of the ball, which leads when the arm drives forward) and a
  // thumb bulge on the camera side. Children of the fist mesh, so they
  // inherit its scale; hidden unless a pose asks for them (Colossal Fist).
  let fistGear = null;
  if (knuckles) {
    fistGear = new THREE.Group();
    const knuckleZ = [-0.115, -0.04, 0.04, 0.115];
    knuckleZ.forEach((z, i) => {
      const mid = i === 1 || i === 2;
      const bump = ball(mid ? 0.08 : 0.07, fist);
      bump.position.set(0, mid ? -0.155 : -0.145, z);
      fistGear.add(bump);
    });
    const thumb = ball(0.085, fist);
    thumb.scale.set(1.55, 0.78, 0.9);
    thumb.position.set(0.055, -0.075, 0.15);
    fistGear.add(thumb);
    fistGear.visible = false;
    fistMesh.add(fistGear);
  }
  let kunaiMesh = null;
  if (kunai) {
    // Kunai: a short dark grip in the fist and a steel blade pointing
    // forward along the punch line.
    kunaiMesh = new THREE.Group();
    const grip = cyl(0.02, 0.02, 0.16, guard || fore, 10);
    grip.rotation.z = Math.PI / 2;
    grip.position.x = -0.02;
    kunaiMesh.add(grip);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 10), kunai);
    blade.rotation.z = -Math.PI / 2;
    blade.position.x = 0.2;
    kunaiMesh.add(blade);
    kunaiMesh.position.set(0.06, -0.52, 0);
    elbow.add(kunaiMesh);
  }
  shoulder.add(elbow);
  return { shoulder, elbow, foreMesh, fistMesh, kunaiMesh, fistGear };
}

/** One leg: hip pivot, thigh, knee pivot, shin and a booted foot. */
function buildLeg(mats, { thigh, shin, foot }) {
  const hip = new THREE.Group();
  hip.add(ball(0.1, thigh, 18, 14));
  const thighMesh = capsule(0.102, 0.31, thigh);
  thighMesh.position.y = -0.26;
  hip.add(thighMesh);
  const knee = new THREE.Group();
  knee.position.y = -0.52;
  knee.add(ball(0.082, shin, 16, 12));
  const shinMesh = capsule(0.08, 0.32, shin);
  shinMesh.position.y = -0.24;
  knee.add(shinMesh);
  // Boot: a cuff ring at the shin top, a heel block and a rounded toe.
  const cuff = cyl(0.102, 0.108, 0.13, foot, 16);
  cuff.position.y = -0.38;
  knee.add(cuff);
  const footMesh = box(0.3, 0.1, 0.19, foot);
  footMesh.position.set(0.05, -0.5, 0);
  knee.add(footMesh);
  const toe = ball(0.095, foot, 16, 12, [1.2, 0.55, 1.0]);
  toe.position.set(0.19, -0.5, 0);
  knee.add(toe);
  hip.add(knee);
  return { hip, knee };
}

function collectMats(root) {
  const mats = [];
  root.traverse((o) => {
    if (o.isMesh) mats.push(o.material);
  });
  return mats;
}

/** Shared skeleton; `paint` supplies the per-fighter meshes and extras. */
function buildBody(paint) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const legNear = buildLeg(null, paint.leg);
  legNear.hip.position.set(0, 1.0, 0.16);
  body.add(legNear.hip);
  const legFar = buildLeg(null, paint.leg);
  legFar.hip.position.set(0, 1.0, -0.16);
  body.add(legFar.hip);

  // Rounded, tapered trunk: an elliptical cylinder (wider at the chest,
  // narrower at the waist) instead of the old slab box.
  const pelvis = cyl(paint.pelvisR * 0.95, paint.pelvisR, 0.26, paint.pelvis);
  pelvis.scale.x = 0.72;
  pelvis.position.y = 1.06;
  body.add(pelvis);
  const belt = cyl(paint.pelvisR + 0.025, paint.pelvisR + 0.025, 0.1, paint.belt);
  belt.scale.x = 0.72;
  belt.position.y = 1.18;
  body.add(belt);
  const buckle = box(0.05, 0.075, 0.13, paint.buckle);
  buckle.position.set(paint.pelvisR * 0.72 + 0.015, 1.18, 0);
  body.add(buckle);
  const torso = cyl(paint.torsoTop, paint.torsoBot, 0.62, paint.torso);
  torso.scale.x = paint.torsoSquash;
  torso.position.y = 1.44;
  body.add(torso);

  const neck = cyl(0.07, 0.085, 0.16, paint.skin, 14);
  neck.position.y = 1.76;
  body.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.82, 0);
  const skull = ball(0.21, paint.skin, 26, 20);
  skull.position.y = 0.08;
  head.add(skull);
  // A softer jaw/chin mass under the skull so the head is not a bare ball.
  const jaw = ball(0.155, paint.skin, 20, 14, [1.05, 0.78, 0.92]);
  jaw.position.set(0.035, -0.015, 0);
  head.add(jaw);
  body.add(head);

  const armNear = buildArm(null, paint.armNear);
  armNear.shoulder.position.set(0, 1.62, paint.shoulderZ);
  body.add(armNear.shoulder);
  const armFar = buildArm(null, paint.armFar);
  armFar.shoulder.position.set(0, 1.62, -paint.shoulderZ);
  body.add(armFar.shoulder);

  // Fighters throw soft shadows onto the deck from the key light.
  group.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });

  return { group, body, head, legNear, legFar, armNear, armFar };
}

export function buildRey() {
  const skin = mat(0xe8a06a, 0.55);
  const vest = mat(0xb3312c, 0.8);
  const shirt = mat(0xf2e3c6, 0.85);
  const cloth = mat(0x2b2f3a, 0.85);
  const hatM = mat(0x4a3220, 0.72);
  const gold = mat(0xd9a441, 0.32, 0.75);
  const model = buildBody({
    leg: { thigh: cloth, shin: cloth, foot: hatM },
    pelvis: cloth, belt: mat(0x7a4a21, 0.7), buckle: gold,
    torso: shirt, torsoTop: 0.30, torsoBot: 0.245, torsoSquash: 0.62,
    pelvisR: 0.27, shoulderZ: 0.30,
    skin,
    armNear: { upper: vest, fore: skin, fist: skin, fistR: 0.17, knuckles: true },
    armFar: { upper: vest, fore: skin, fist: skin, fistR: 0.17, knuckles: true },
  });
  // Open vest: two angled crimson panels over the cream shirt, plus a
  // back panel, so the chest reads as layered clothing.
  for (const side of [1, -1]) {
    const panel = box(0.045, 0.58, 0.21, vest);
    panel.position.set(0.155, 1.44, 0.145 * side);
    panel.rotation.y = -0.28 * side;
    model.body.add(panel);
  }
  const backPanel = box(0.045, 0.58, 0.46, vest);
  backPanel.position.set(-0.165, 1.44, 0);
  model.body.add(backPanel);
  // Face hint: two dark eyes and a small nose on the +x face.
  const eyeM = mat(0x2a1c12, 0.4);
  for (const side of [1, -1]) {
    const eye = ball(0.027, eyeM, 10, 8);
    eye.position.set(0.175, 0.14, 0.078 * side);
    model.head.add(eye);
  }
  const nose = ball(0.032, skin, 10, 8);
  nose.position.set(0.2, 0.07, 0);
  model.head.add(nose);
  // Tricorn captain's hat: a wide brim disc with a gold trim ring, a low
  // tapered crown and a gold cockade pinned at the brim's edge.
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.05, 26), hatM);
  brim.position.y = 0.24;
  model.head.add(brim);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.013, 8, 32), gold);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.245;
  model.head.add(trim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.2, 20), hatM);
  crown.position.y = 0.34;
  model.head.add(crown);
  const cockade = ball(0.048, gold, 12, 10);
  cockade.position.set(0.15, 0.28, 0.27);
  model.head.add(cockade);
  // Teal sash across the torso.
  const sash = box(0.4, 0.13, 0.62, mat(0x2e6f6a, 0.85));
  sash.position.y = 1.44;
  sash.rotation.z = 0.5;
  model.body.add(sash);
  model.mats = collectMats(model.group);
  return model;
}

export function buildKage() {
  const garb = mat(0x33408f, 0.82);
  const dark = mat(0x232c5e, 0.85);
  const skin = mat(0xf0bd8a, 0.55);
  const band = mat(0xd8d3c3, 0.85);
  const steel = mat(0xb9c2cc, 0.32, 0.7);
  const guardM = mat(0x1d2447, 0.5, 0.25);
  const beltM = mat(0x8f2f2f, 0.8);
  const model = buildBody({
    leg: { thigh: dark, shin: dark, foot: dark },
    pelvis: dark, belt: beltM, buckle: steel,
    torso: garb, torsoTop: 0.255, torsoBot: 0.21, torsoSquash: 0.62,
    pelvisR: 0.235, shoulderZ: 0.26,
    skin,
    armNear: { upper: garb, fore: garb, fist: skin, fistR: 0.115, kunai: steel, guard: guardM },
    armFar: { upper: garb, fore: garb, fist: skin, fistR: 0.115, guard: guardM },
  });
  // Wrapped garb: a lighter diagonal wrap band across the chest, and a
  // knot where the crimson belt ties at the back.
  const wrapBand = box(0.36, 0.1, 0.53, mat(0x46539f, 0.85));
  wrapBand.position.y = 1.46;
  wrapBand.rotation.z = 0.5;
  model.body.add(wrapBand);
  const knot = box(0.09, 0.13, 0.13, beltM);
  knot.position.set(-0.19, 1.16, 0);
  model.body.add(knot);
  // Eyes in the gap between the face wrap and the headband.
  const eyeM = mat(0x1a1420, 0.4);
  for (const side of [1, -1]) {
    const eye = ball(0.025, eyeM, 10, 8);
    eye.position.set(0.18, 0.075, 0.075 * side);
    model.head.add(eye);
  }
  // Headband: a cream band around the skull, a metal plate, two long tails.
  const bandMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.228, 0.228, 0.1, 22), band);
  bandMesh.position.y = 0.16;
  model.head.add(bandMesh);
  const plate = box(0.05, 0.09, 0.17, steel);
  plate.position.set(0.215, 0.16, 0);
  model.head.add(plate);
  const tails = [];
  for (const z of [0.09, -0.09]) {
    const pivot = new THREE.Group();
    pivot.position.set(-0.18, 0.14, z);
    const tail = box(0.04, 0.52, 0.07, band);
    tail.position.y = -0.26;
    pivot.add(tail);
    model.head.add(pivot);
    tails.push(pivot);
  }
  // Face wrap below the eyes.
  const wrap = box(0.3, 0.12, 0.34, dark);
  wrap.position.set(0.03, -0.02, 0);
  model.head.add(wrap);
  model.tails = tails;
  model.mats = collectMats(model.group);
  return model;
}

/** A translucent shadow copy of Kage for Clone Strike and the Clone Storm. */
export function buildClone() {
  const model = buildKage();
  model.group.traverse((o) => {
    if (o.isMesh) {
      o.material = new THREE.MeshStandardMaterial({
        color: 0x4a63b8, emissive: 0x3a55c8, emissiveIntensity: 1.1,
        roughness: 0.4, transparent: true, opacity: 0.62,
      });
      // Translucent clones are apparitions: they cast no shadow.
      o.castShadow = false;
    }
  });
  model.mats = collectMats(model.group);
  return model;
}

/** Position one arm: shoulder/elbow angles, forearm stretch, fist scale. */
function poseArm(arm, shoulderAngle, elbowAngle, stretch = 0, fistScale = 1) {
  arm.shoulder.rotation.z = shoulderAngle;
  arm.elbow.rotation.z = elbowAngle;
  // The knuckle/thumb gear only ever shows on the Colossal Fist pose,
  // which turns it back on after posing the arm.
  if (arm.fistGear) arm.fistGear.visible = false;
  arm.foreMesh.scale.y = (0.46 + stretch) / 0.46;
  // A stretching forearm also thins, like rubber pulled taut.
  const thin = Math.max(0.55, 1 - stretch * 0.16);
  arm.foreMesh.scale.x = thin;
  arm.foreMesh.scale.z = thin;
  arm.foreMesh.position.y = -(0.46 + stretch) / 2;
  arm.fistMesh.position.y = -(0.52 + stretch);
  arm.fistMesh.scale.setScalar(fistScale);
  if (arm.kunaiMesh) arm.kunaiMesh.position.y = -(0.52 + stretch);
}

function resetPose(model) {
  model.body.rotation.z = 0;
  model.body.position.y = 0;
  model.head.rotation.z = 0;
  for (const leg of [model.legNear, model.legFar]) {
    leg.hip.rotation.z = 0;
    leg.knee.rotation.z = 0;
  }
  poseArm(model.armNear, 0.12, 0.25);
  poseArm(model.armFar, -0.12, 0.25);
}

/**
 * Animate a fighter's model for this frame. `f` is the fighter state:
 * state, moveT, walkCycle, flashT, koFall (0..1), pose (set by moves.js).
 */
export function updateFighterVisual(f, dt, time) {
  const model = f.model;
  const m = model;
  model.group.position.set(f.x, f.y, f.z || 0);
  model.group.rotation.y = f.facing === 1 ? 0 : Math.PI;
  resetPose(m);

  // Hit flash: wash the materials white-hot for a few frames.
  const flash = Math.max(0, f.flashT || 0);
  for (const material of m.mats) {
    if (material.emissive) material.emissive.setRGB(flash * 2.2, flash * 1.6, flash * 1.2);
  }

  if (f.state === 'ko') {
    // Fallen flat on the deck: body tipped back, limbs sprawled.
    const fall = Math.min(1, f.koFall || 0);
    m.body.rotation.z = fall * 1.5;
    m.body.position.y = fall * 0.12;
    m.legNear.hip.rotation.z = 0.25;
    m.legFar.hip.rotation.z = -0.35;
    poseArm(m.armNear, -2.6, 0.2);
    poseArm(m.armFar, 2.4, 0.2);
    return;
  }

  const bob = Math.sin(time * 2.3 + f.phase) * 0.03;
  m.body.position.y = bob;

  if (f.state === 'walk') {
    const swing = Math.sin(f.walkCycle) * 0.5;
    m.legNear.hip.rotation.z = swing;
    m.legFar.hip.rotation.z = -swing;
    m.legNear.knee.rotation.z = Math.max(0, -swing) * 0.7;
    m.legFar.knee.rotation.z = Math.max(0, swing) * 0.7;
    poseArm(m.armNear, swing * 0.4 + 0.1, 0.3);
    poseArm(m.armFar, -swing * 0.4 - 0.1, 0.3);
  } else if (f.y > 0.01) {
    // Airborne: legs tucked, arms up for balance.
    m.legNear.hip.rotation.z = 0.55;
    m.legNear.knee.rotation.z = 0.8;
    m.legFar.hip.rotation.z = -0.3;
    m.legFar.knee.rotation.z = 0.5;
    poseArm(m.armNear, -0.7, 0.5);
    poseArm(m.armFar, 0.6, 0.5);
  } else if (f.state === 'block') {
    // Guard: crouched, both forearms crossed in front of the face.
    m.body.position.y = -0.09;
    m.legNear.hip.rotation.z = 0.18;
    m.legFar.hip.rotation.z = -0.22;
    poseArm(m.armNear, 1.85, -0.7);
    poseArm(m.armFar, 1.6, -0.9);
    m.head.rotation.z = 0.12;
  } else if (f.state === 'hitstun' || f.state === 'blockstun') {
    // Rocked back: torso tips away, arms flail, head snaps.
    const lean = f.state === 'hitstun' ? 0.3 : 0.14;
    m.body.rotation.z = lean;
    m.head.rotation.z = 0.3;
    poseArm(m.armNear, -2.3, 0.4);
    poseArm(m.armFar, 1.9, 0.3);
  } else if (f.state === 'win') {
    // Victory: near fist punched at the sky, bouncing on the spot.
    m.body.position.y = Math.abs(Math.sin(time * 5 + f.phase)) * 0.07;
    poseArm(m.armNear, -3.0, 0.1);
    poseArm(m.armFar, 0.9, 0.9);
    m.head.rotation.z = -0.1;
  } else if (f.state === 'attack' && f.pose) {
    applyAttackPose(m, f.pose);
  } else {
    // Idle stance: fists up in a loose guard, gentle sway.
    poseArm(m.armNear, 0.5, 0.9);
    poseArm(m.armFar, 0.35, 1.0);
    m.legNear.hip.rotation.z = 0.07;
    m.legFar.hip.rotation.z = -0.09;
  }

  // Kage's headband tails trail and sway.
  if (m.tails) {
    const sway = Math.sin(time * 3.1 + f.phase) * 0.16 + (f.state === 'walk' ? 0.25 : 0);
    m.tails[0].rotation.z = -0.35 - sway;
    m.tails[1].rotation.z = -0.35 + sway * 0.7;
  }
}

/** Attack poses, driven by the pose packet moves.js computes each frame. */
function applyAttackPose(m, pose) {
  const a = pose.amount;
  if (pose.kind === 'jab') {
    // One arm spears forward, stretching to full reach at amount 1.
    const arm = pose.side === 0 ? m.armNear : m.armFar;
    const other = pose.side === 0 ? m.armFar : m.armNear;
    poseArm(arm, 1.5 * a, 0.05, pose.stretch * a, 1);
    poseArm(other, -0.5 * a, 0.5);
    m.body.rotation.z = -0.14 * a;
  } else if (pose.kind === 'gatling') {
    // Alternating piston punches; `side` flips with every hit of the flurry.
    const arm = pose.side === 0 ? m.armNear : m.armFar;
    const other = pose.side === 0 ? m.armFar : m.armNear;
    poseArm(arm, 1.5, 0.05, pose.stretch * a, 1);
    poseArm(other, 0.7, 0.9, pose.stretch * 0.3, 1);
    m.body.rotation.z = -0.1 + Math.sin(a * Math.PI) * -0.05;
  } else if (pose.kind === 'colossal') {
    // Windup pulls the arm back while the fist inflates; the slam drives it
    // down across the opponent with the fist at full giant size.
    if (pose.phase === 'windup') {
      poseArm(m.armNear, -2.2, 0.35, 0, pose.fistScale);
      poseArm(m.armFar, 0.4, 0.6);
      m.body.rotation.z = 0.16;
    } else {
      // 1.72 here reads as ~1.42 in world space once the body's forward
      // lean (-0.3) is added: a near-horizontal drive at chest height.
      poseArm(m.armNear, 1.72, 0.02, pose.stretch, pose.fistScale);
      poseArm(m.armFar, 0.7, 0.4);
      m.body.rotation.z = -0.3;
    }
    // The giant fist reads as a fist, not a ball: knuckles and thumb on.
    if (m.armNear.fistGear) m.armNear.fistGear.visible = true;
  } else if (pose.kind === 'slash') {
    // Kunai sweep: the near arm chops down across in a fast arc.
    poseArm(m.armNear, 2.4 - 1.7 * a, 0.25, 0, 1);
    poseArm(m.armFar, 0.45, 0.5);
    m.body.rotation.z = -0.18 * a;
  } else if (pose.kind === 'cloneCast') {
    // One palm thrust forward to send the clone out.
    poseArm(m.armNear, 1.65, 0.1, 0, 1);
    poseArm(m.armFar, 0.3, 0.5);
    m.body.rotation.z = -0.12;
  } else if (pose.kind === 'orbCast') {
    // Both palms forward, feeding the orb; body braced and leaning in.
    poseArm(m.armNear, 1.45, 0.15, 0, 1);
    poseArm(m.armFar, 1.45, 0.15, 0, 1);
    m.body.rotation.z = -0.2;
    m.legNear.hip.rotation.z = 0.22;
    m.legFar.hip.rotation.z = -0.3;
  }
}
