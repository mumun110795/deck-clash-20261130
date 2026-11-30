// Fight feel: hit sparks, guard sparks, floating damage numbers, Kage's
// fox-fire aura particles and screen shake. Sparks are a pooled set of
// small tetrahedra with velocity and gravity; damage numbers are DOM
// elements projected from the contact point so they stay crisp.

const THREE = window.THREE;

const SPARK_POOL = 150;

export function createEffects(scene, camera, fxLayer) {
  const sparks = [];
  const sparkGeo = new THREE.TetrahedronGeometry(0.09);
  for (let i = 0; i < SPARK_POOL; i += 1) {
    const mesh = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffcc66 }));
    mesh.visible = false;
    scene.add(mesh);
    sparks.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.4, gravity: -9 });
  }
  let sparkCursor = 0;

  // Kage's fox-fire aura: orange motes that rise and curl around him.
  const AURA_COUNT = 42;
  const auraGeo = new THREE.BufferGeometry();
  const auraPos = new Float32Array(AURA_COUNT * 3);
  auraGeo.setAttribute('position', new THREE.BufferAttribute(auraPos, 3));
  const aura = new THREE.Points(auraGeo, new THREE.PointsMaterial({
    color: 0xff8c3a, size: 0.14, transparent: true, opacity: 0.9,
  }));
  aura.frustumCulled = false;
  scene.add(aura);
  const auraSeeds = [];
  for (let i = 0; i < AURA_COUNT; i += 1) {
    auraSeeds.push({ angle: Math.random() * Math.PI * 2, speed: 0.6 + Math.random() * 1.4, phase: Math.random() });
  }

  // Additive point sprites: a soft glowing cloud that backs up the hard
  // tetra sparks and reads as dust/embers around every impact. Colour
  // fades to black over the life, which additive blending shows as a
  // fade-out.
  const POINT_POOL = 260;
  const pointPos = new Float32Array(POINT_POOL * 3);
  const pointCol = new Float32Array(POINT_POOL * 3);
  const pointGeo = new THREE.BufferGeometry();
  pointGeo.setAttribute('position', new THREE.BufferAttribute(pointPos, 3));
  pointGeo.setAttribute('color', new THREE.BufferAttribute(pointCol, 3));
  const pointCloud = new THREE.Points(pointGeo, new THREE.PointsMaterial({
    size: 0.09, vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  pointCloud.frustumCulled = false;
  scene.add(pointCloud);
  const pointData = [];
  for (let i = 0; i < POINT_POOL; i += 1) {
    pointPos[i * 3 + 1] = -999;
    pointData.push({ vel: new THREE.Vector3(), life: 0, maxLife: 1, r: 0, g: 0, b: 0, gravity: -2 });
  }
  let pointCursor = 0;
  const tmpColor = new THREE.Color();
  function burstPoints(x, y, z, colorHex, count, speed, life, gravity) {
    tmpColor.setHex(colorHex);
    for (let n = 0; n < count; n += 1) {
      const idx = pointCursor;
      pointCursor = (pointCursor + 1) % POINT_POOL;
      const p = pointData[idx];
      pointPos[idx * 3] = x;
      pointPos[idx * 3 + 1] = y;
      pointPos[idx * 3 + 2] = z;
      const angle = Math.random() * Math.PI * 2;
      const up = Math.random() * 0.8 + 0.1;
      p.vel.set(Math.cos(angle) * speed * Math.random(), up * speed, (Math.random() - 0.5) * speed * 0.8);
      p.life = life * (0.6 + Math.random() * 0.7);
      p.maxLife = p.life;
      p.gravity = gravity;
      const jitter = 0.75 + Math.random() * 0.4;
      p.r = tmpColor.r * jitter;
      p.g = tmpColor.g * jitter;
      p.b = tmpColor.b * jitter;
    }
  }

  // Expanding ring shockwaves for ultimate impacts.
  const waves = [];
  const waveGeo = new THREE.RingGeometry(0.86, 1.0, 42);
  for (let i = 0; i < 3; i += 1) {
    const mesh = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({
      color: 0xffd9a0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
    }));
    mesh.visible = false;
    scene.add(mesh);
    waves.push({ mesh, t: 1, dur: 0.45, max: 4 });
  }
  let waveCursor = 0;
  function spawnShockwave(x, y, z, max = 4, color = 0xffd9a0) {
    const w = waves[waveCursor];
    waveCursor = (waveCursor + 1) % waves.length;
    w.mesh.position.set(x, y, z);
    w.mesh.material.color.setHex(color);
    w.mesh.visible = true;
    w.t = 0;
    w.max = max;
  }

  const numbers = [];
  let shakeAmount = 0;

  function burst(x, y, z, color, count, speed, life = 0.4, gravity = -9, size = 1) {
    for (let n = 0; n < count; n += 1) {
      const s = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % SPARK_POOL;
      s.mesh.visible = true;
      s.mesh.material.color.setHex(color);
      s.mesh.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const up = Math.random() * 0.9 + 0.2;
      s.vel.set(Math.cos(angle) * speed * Math.random(), up * speed, (Math.random() - 0.5) * speed * 0.7);
      s.life = life * (0.6 + Math.random() * 0.7);
      s.maxLife = s.life;
      s.gravity = gravity;
      s.mesh.scale.setScalar((0.7 + Math.random() * 0.9) * size);
      s.size = size;
    }
  }

  return {
    /** Bright star burst where a hit lands. */
    spawnSparks(x, y, z, big = false) {
      burst(x, y, z, 0xffd76b, big ? 40 : 18, big ? 4.2 : 2.8, big ? 0.55 : 0.38, -9, big ? 1.8 : 1);
      burst(x, y, z, 0xff8c3a, big ? 22 : 10, big ? 3.2 : 2.0, 0.45, -9, big ? 1.5 : 1);
      burstPoints(x, y, z, 0xffc46b, big ? 26 : 12, big ? 3.6 : 2.2, big ? 0.6 : 0.4, -3);
      if (big) spawnShockwave(x, y, z, 3.4);
    },
    /** Pale blue-white burst for a blocked hit. */
    spawnGuardSparks(x, y, z) {
      burst(x, y, z, 0xbfe3ff, 14, 2.2, 0.3, -4);
      burstPoints(x, y, z, 0xbfe3ff, 8, 1.8, 0.35, -2);
    },
    /** Orange explosion for the Clone Storm orb. */
    spawnOrbBurst(x, y, z) {
      burst(x, y, z, 0xff8c3a, 44, 4.6, 0.6);
      burst(x, y, z, 0xffd76b, 26, 3.4, 0.5);
      burstPoints(x, y, z, 0xff9a3c, 34, 4.0, 0.65, -2.5);
      spawnShockwave(x, y, z, 3.8, 0xffa64d);
    },
    /** A floating damage number at a world position. */
    spawnDamageNumber(x, y, z, text, color = '#ffd76b') {
      camera.updateMatrixWorld();
      const v = new THREE.Vector3(x, y, z).project(camera);
      const el = document.createElement('div');
      el.className = 'dmg-number';
      el.textContent = text;
      el.style.color = color;
      el.style.left = `${((v.x * 0.5 + 0.5) * 100).toFixed(2)}%`;
      el.style.top = `${((-v.y * 0.5 + 0.5) * 100).toFixed(2)}%`;
      fxLayer.appendChild(el);
      numbers.push({ el, life: 0.85 });
    },
    /** Add screen shake (decays in update). */
    shake(amount) {
      shakeAmount = Math.min(0.5, shakeAmount + amount);
    },
    /** Current camera shake offset; main.js adds it to the camera. */
    shakeOffset() {
      if (shakeAmount < 0.005) return { x: 0, y: 0 };
      return {
        x: (Math.random() - 0.5) * 2 * shakeAmount,
        y: (Math.random() - 0.5) * 2 * shakeAmount,
      };
    },
    update(dt, time, kage) {
      shakeAmount = Math.max(0, shakeAmount - dt * 1.6);
      for (const s of sparks) {
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
          continue;
        }
        s.vel.y += s.gravity * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.scale.setScalar(Math.max(0.05, (s.life / s.maxLife) * 1.1 * (s.size || 1)));
        s.mesh.rotation.x += dt * 9;
        s.mesh.rotation.y += dt * 7;
      }
      // Point-sprite bursts drift, fall and fade to black (invisible
      // under additive blending).
      for (let i = 0; i < POINT_POOL; i += 1) {
        const p = pointData[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          pointPos[i * 3 + 1] = -999;
          pointCol[i * 3] = 0;
          pointCol[i * 3 + 1] = 0;
          pointCol[i * 3 + 2] = 0;
          continue;
        }
        p.vel.y += p.gravity * dt;
        pointPos[i * 3] += p.vel.x * dt;
        pointPos[i * 3 + 1] += p.vel.y * dt;
        pointPos[i * 3 + 2] += p.vel.z * dt;
        const fade = p.life / p.maxLife;
        pointCol[i * 3] = p.r * fade;
        pointCol[i * 3 + 1] = p.g * fade;
        pointCol[i * 3 + 2] = p.b * fade;
      }
      pointGeo.attributes.position.needsUpdate = true;
      pointGeo.attributes.color.needsUpdate = true;
      // Shockwave rings expand with an ease-out and fade away.
      for (const w of waves) {
        if (w.t >= 1) {
          w.mesh.visible = false;
          continue;
        }
        w.t = Math.min(1, w.t + dt / w.dur);
        const ease = 1 - (1 - w.t) * (1 - w.t);
        w.mesh.scale.setScalar(0.3 + ease * w.max);
        w.mesh.material.opacity = 0.8 * (1 - w.t);
      }
      // Aura motes orbit Kage and rise like embers.
      if (kage) {
        for (let i = 0; i < AURA_COUNT; i += 1) {
          const seed = auraSeeds[i];
          const rise = (time * seed.speed + seed.phase) % 1;
          const angle = seed.angle + time * 1.7;
          const radius = 0.42 - rise * 0.12;
          auraPos[i * 3] = kage.x + Math.cos(angle) * radius;
          auraPos[i * 3 + 1] = 0.25 + rise * 1.9 + (kage.y || 0);
          auraPos[i * 3 + 2] = Math.sin(angle) * radius;
        }
        auraGeo.attributes.position.needsUpdate = true;
        aura.visible = kage.state !== 'ko';
      } else {
        aura.visible = false;
      }
      for (let i = numbers.length - 1; i >= 0; i -= 1) {
        const n = numbers[i];
        n.life -= dt;
        n.el.style.transform = `translate(-50%, ${-((0.85 - n.life) * 46)}px)`;
        n.el.style.opacity = String(Math.max(0, Math.min(1, n.life * 2.4)));
        if (n.life <= 0) {
          n.el.remove();
          numbers.splice(i, 1);
        }
      }
    },
  };
}
