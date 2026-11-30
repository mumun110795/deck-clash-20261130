// Move execution: timelines for every move, the stretching arm, the gatling
// flurry, the lunging shadow clone, the fox-fire orb and the colossal fist.
// Moves set the attacker's pose packet (read by fighters.js) each frame and
// call ctx.tryHit when a strike connects. Clones and the orb are entities
// that travel and hit on their own.

import { MOVES } from './config.js';
import { buildClone, updateFighterVisual } from './fighters.js';

const THREE = window.THREE;

export function moveDuration(def) {
  if (def.hits) return def.startup + def.hits * def.hitInterval + def.recovery;
  return def.startup + (def.active || 0) + def.recovery;
}

function inRange(attacker, defender, range) {
  const dx = (defender.x - attacker.x) * attacker.facing;
  return dx > 0.05 && dx <= range && Math.abs(defender.y - attacker.y) < 1.3;
}

/** Begin a move if the fighter is free; ultimates need a full meter. */
export function startMove(f, moveId, ctx) {
  const def = MOVES[moveId];
  if (!def) return false;
  const isUlt = moveId === 'reyUlt' || moveId === 'kageUlt';
  if (isUlt) {
    if (f.meter < 100) return false;
    f.meter = 0;
    f.stats.ultsUsed += 1;
    ctx.sfx.charge();
  }
  f.state = 'attack';
  f.stateT = 0;
  f.move = { def, t: 0, hitsDone: 0, connected: false, spawned: false, swung: false };
  f.pose = null;
  return true;
}

function hitFromDef(def, damageOverride = null, big = false) {
  return {
    damage: damageOverride ?? def.damage,
    hitstun: def.hitstun, blockstun: def.blockstun,
    knockback: def.knockback, hitstop: def.hitstop,
    chipRate: def.chipRate, big,
  };
}

/** Advance the current move: poses, hit checks and spawns. */
export function updateMove(f, opponent, dt, ctx) {
  const move = f.move;
  if (!move) return;
  const def = move.def;
  move.t += dt;
  const t = move.t;

  if (def.id === 'reyLight' || def.id === 'kageLight') {
    const total = moveDuration(def);
    let amount;
    if (t < def.startup) amount = (t / def.startup) * 0.55;
    else if (t < def.startup + def.active) amount = 1;
    else amount = Math.max(0, 1 - (t - def.startup - def.active) / def.recovery);
    f.pose = def.id === 'reyLight'
      ? { kind: 'jab', amount, side: 0, stretch: 1.55 }
      : { kind: 'slash', amount, side: 0, stretch: 0 };
    if (!move.swung && t >= def.startup * 0.6) {
      move.swung = true;
      ctx.sfx.swing(def.id === 'kageLight' ? 1.5 : 1);
    }
    if (!move.connected && t >= def.startup && t <= def.startup + def.active) {
      if (inRange(f, opponent, def.range)) {
        move.connected = ctx.tryHit(f, opponent, hitFromDef(def));
      }
    }
    if (t >= total) endMove(f);
    return;
  }

  if (def.id === 'reyHeavy') {
    // Rubber Gatling: five piston punches, each checked on its own beat.
    const total = moveDuration(def);
    const sinceStart = t - def.startup;
    const hitIndex = Math.floor(sinceStart / def.hitInterval);
    const local = sinceStart < 0 ? 0 : (sinceStart % def.hitInterval) / def.hitInterval;
    f.pose = {
      kind: 'gatling',
      amount: sinceStart < 0 ? 0.3 : Math.sin(Math.min(1, local) * Math.PI),
      side: Math.max(0, hitIndex) % 2,
      stretch: 0.95,
    };
    if (sinceStart >= 0 && move.hitsDone < def.hits && hitIndex >= move.hitsDone) {
      move.hitsDone += 1;
      ctx.sfx.swing(1.6);
      if (inRange(f, opponent, def.range)) {
        ctx.tryHit(f, opponent, hitFromDef(def, def.damagePerHit));
      }
    }
    if (t >= total) endMove(f);
    return;
  }

  if (def.id === 'reyUlt') {
    const total = moveDuration(def);
    if (t < def.startup) {
      f.pose = { kind: 'colossal', phase: 'windup', amount: t / def.startup, stretch: 0, fistScale: 1 + (t / def.startup) * 2.4 };
    } else {
      const slamT = Math.min(1, (t - def.startup) / 0.14);
      const recover = t > def.startup + def.active ? Math.max(0, 1 - (t - def.startup - def.active) / def.recovery) : 1;
      f.pose = {
        kind: 'colossal', phase: 'slam', amount: slamT,
        stretch: 1.35 * recover, fistScale: 1 + 2.4 * recover,
      };
    }
    if (!move.connected && t >= def.startup && t <= def.startup + def.active) {
      if (inRange(f, opponent, def.range)) {
        move.connected = ctx.tryHit(f, opponent, hitFromDef(def, null, true));
      }
    }
    if (t >= total) endMove(f);
    return;
  }

  if (def.id === 'kageHeavy') {
    const total = moveDuration(def);
    f.pose = { kind: 'cloneCast', amount: t < def.startup ? t / def.startup : Math.max(0, 1 - (t - def.startup) / def.recovery), side: 0, stretch: 0 };
    if (!move.spawned && t >= def.startup) {
      move.spawned = true;
      spawnCloneStrike(f, ctx);
    }
    if (t >= total) endMove(f);
    return;
  }

  if (def.id === 'kageUlt') {
    const total = moveDuration(def);
    f.pose = { kind: 'orbCast', amount: t < def.startup ? 0.4 + (t / def.startup) * 0.6 : Math.max(0, 1 - (t - def.startup) / (def.recovery + 0.2)), side: 0, stretch: 0 };
    if (!move.spawned && t >= def.startup) {
      move.spawned = true;
      spawnOrbStorm(f, ctx);
    }
    if (t >= total) endMove(f);
  }
}

function endMove(f) {
  f.state = 'idle';
  f.stateT = 0;
  f.move = null;
  f.pose = null;
}

// ---- travelling entities: the lunging clone and the orb storm ----

function spawnCloneStrike(f, ctx) {
  const model = buildClone();
  ctx.scene.add(model.group);
  ctx.entities.push({
    kind: 'clone', owner: f, target: ctx.opponentOf(f),
    model, x: f.x, dir: f.facing, traveled: 0, hitDone: false,
    def: MOVES.kageHeavy,
  });
}

/** The orb storm visual: a spinning fire orb ringed by four clones. */
export function createOrbGroup() {
  const group = new THREE.Group();
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xff8c3a }),
  );
  group.add(orb);
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffedb0 }),
  );
  group.add(core);
  // Gyroscope tilts, so the rings read as hoops circling a solid ball
  // in 3D, never as one flat donut seen face-on.
  const rings = [];
  for (const tilt of [[1.05, 0.55, 0], [-0.5, -0.85, 0.4]]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.045, 8, 26),
      new THREE.MeshBasicMaterial({ color: 0xffa64d }),
    );
    ring.rotation.set(tilt[0], tilt[1], tilt[2]);
    group.add(ring);
    rings.push(ring);
  }
  // Spiral arms: two interleaved helices of bright beads winding around
  // the core, tilted toward the viewer, so the orb reads as a spinning
  // spiral of fox-fire, not a plain ball.
  const spiral = new THREE.Group();
  const beadGeo = new THREE.SphereGeometry(0.08, 10, 8);
  const beadMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const TURNS = Math.PI * 4.4;
  for (let arm = 0; arm < 2; arm += 1) {
    for (let i = 0; i < 15; i += 1) {
      const t = i / 14;
      const th = t * TURNS + arm * Math.PI;
      const bead = new THREE.Mesh(beadGeo, beadMat);
      bead.position.set(
        Math.cos(th) * (0.3 + t * 0.44),
        (t - 0.5) * 0.66,
        Math.sin(th) * (0.3 + t * 0.44),
      );
      bead.scale.setScalar(1.2 - t * 0.5);
      spiral.add(bead);
    }
  }
  spiral.rotation.set(0.55, 0, 0.2);
  group.add(spiral);
  // Fire motes: points scattered on a shell around the orb, swirling
  // with it so the storm always has embers in the air.
  const FIRE_COUNT = 36;
  const firePos = new Float32Array(FIRE_COUNT * 3);
  for (let i = 0; i < FIRE_COUNT; i += 1) {
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    const r = 0.78 + Math.random() * 0.22;
    firePos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    firePos[i * 3 + 1] = r * Math.cos(ph);
    firePos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const fireGeo = new THREE.BufferGeometry();
  fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3));
  const fire = new THREE.Points(fireGeo, new THREE.PointsMaterial({
    color: 0xff9a3c, size: 0.15, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  fire.frustumCulled = false;
  group.add(fire);
  const clones = [];
  for (let i = 0; i < 4; i += 1) {
    const clone = buildClone();
    group.add(clone.group);
    clones.push(clone);
  }
  return { group, orb, rings, clones, spiral, fire };
}

function spawnOrbStorm(f, ctx) {
  const visual = createOrbGroup();
  ctx.scene.add(visual.group);
  ctx.entities.push({
    kind: 'orb', owner: f, target: ctx.opponentOf(f),
    visual, x: f.x + f.facing * 0.9, dir: f.facing, traveled: 0, hitDone: false,
    def: MOVES.kageUlt,
  });
}

/** Move clones and orbs, test their hits, and clean up spent ones. */
export function updateEntities(entities, dt, ctx, time) {
  for (let i = entities.length - 1; i >= 0; i -= 1) {
    const e = entities[i];
    let dead = false;
    if (e.kind === 'clone') {
      const step = e.def.cloneSpeed * dt;
      e.x += e.dir * step;
      e.traveled += step;
      const fake = {
        model: e.model, x: e.x, y: 0, z: 0.25, facing: e.dir,
        state: 'attack', pose: { kind: 'jab', amount: 1, side: 0, stretch: 0.9 },
        flashT: 0, phase: 0, walkCycle: 0,
      };
      updateFighterVisual(fake, dt, time);
      if (!e.hitDone && Math.abs(e.target.x - e.x) < 0.55 && e.target.y < 1.2) {
        e.hitDone = true;
        ctx.tryHit(e.owner, e.target, hitFromDef(e.def));
      }
      if (e.traveled > e.def.range) dead = true;
      if (dead) ctx.scene.remove(e.model.group);
    } else if (e.kind === 'orb') {
      const step = e.def.orbSpeed * dt;
      e.x += e.dir * step;
      e.traveled += step;
      e.visual.group.position.set(e.x, 1.3, 0.25);
      e.visual.orb.rotation.y += dt * 9;
      e.visual.rings[0].rotation.z += dt * 7;
      e.visual.rings[1].rotation.z -= dt * 6;
      e.visual.spiral.rotation.y -= dt * 7.5;
      e.visual.fire.rotation.y += dt * 3.2;
      e.visual.fire.rotation.x += dt * 1.1;
      // The four clones ring the orb, all lunging the same way.
      for (let c = 0; c < 4; c += 1) {
        const angle = (c / 4) * Math.PI * 2 + time * 2.2;
        const fake = {
          model: e.visual.clones[c],
          x: Math.cos(angle) * 0.95, y: Math.sin(angle) * 0.85 - 1.0, z: Math.sin(angle) * 0.3,
          facing: e.dir, state: 'attack',
          pose: { kind: 'jab', amount: 1, side: 0, stretch: 0.7 },
          flashT: 0, phase: 0, walkCycle: 0,
        };
        updateFighterVisual(fake, dt, time);
      }
      if (!e.hitDone && Math.abs(e.target.x - e.x) < 1.0 && e.target.y < 1.4) {
        e.hitDone = true;
        ctx.effects.spawnOrbBurst(e.target.x, 1.3, 0.3);
        ctx.tryHit(e.owner, e.target, hitFromDef(e.def, null, true));
        dead = true;
      }
      if (e.traveled > e.def.range + 1.2) dead = true;
      if (dead) ctx.scene.remove(e.visual.group);
    }
    if (dead) entities.splice(i, 1);
  }
}

// ---- screenshot staging poses (also used by shots.js) ----

/** Freeze Rey's Colossal Fist at the impact frame against Kage. */
export function poseColossalImpact(rey, kage) {
  rey.state = 'attack';
  rey.pose = { kind: 'colossal', phase: 'slam', amount: 1, stretch: 1.35, fistScale: 3.4 };
  kage.state = 'hitstun';
  return { x: rey.x + rey.facing * 2.8, y: 1.35, z: 0.35 };
}

/** Freeze Kage's Clone Storm at the impact frame against Rey. */
export function poseCloneStormImpact(kage, rey, scene) {
  kage.state = 'attack';
  kage.pose = { kind: 'orbCast', amount: 1, side: 0, stretch: 0 };
  rey.state = 'hitstun';
  const visual = createOrbGroup();
  // The orb strikes beside Rey (toward Kage, toward the camera) so Rey
  // stays visible recoiling at the storm's edge. The four clones hold a
  // wide arc around the orb — upper-left, upper-right, lower-left,
  // lower-right — far enough apart that every silhouette reads on its
  // own and none of them covers the orb.
  visual.group.position.set(rey.x + 1.05, 1.25, 0.5);
  // Depth (z) is staggered too: from the 3/4 camera the upper and lower
  // clone on each side would otherwise stack into one column.
  const spots = [
    { x: -1.6, y: -0.3, z: -0.55 },
    { x: 1.6, y: -0.3, z: 0.45 },
    { x: -1.6, y: -1.25, z: 0.5 },
    { x: 1.6, y: -1.25, z: -0.45 },
  ];
  for (let c = 0; c < 4; c += 1) {
    const s = spots[c];
    const clone = visual.clones[c];
    const fake = {
      model: clone,
      x: s.x, y: s.y, z: s.z,
      facing: kage.facing, state: 'attack',
      pose: { kind: 'jab', amount: 1, side: 0, stretch: 0.45 },
      flashT: 0, phase: 0, walkCycle: 0,
    };
    updateFighterVisual(fake, 0, 0);
  }
  scene.add(visual.group);
  return { visual, contact: { x: rey.x + 1.0, y: 1.35, z: 0.55 } };
}
