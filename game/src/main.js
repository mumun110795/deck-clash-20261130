// Deck Clash boot and game loop: the state machine
// (title → round intro → fight → round end → match end), hit-stop and
// slow-motion timing, the camera, and the CPU opponent for solo play.
// With ?shot=<name> it stages a screenshot scene instead of playing.

import { FIGHTER_STATS, MOVE_SETS, ROUND_TIME, ROUNDS_TO_WIN } from './config.js';
import { initInput, isDown, wasPressed, clearPressed, P1_KEYS, P2_KEYS, MENU_KEYS } from './input.js';
import { buildRey, buildKage, updateFighterVisual } from './fighters.js';
import { createArena } from './arena.js';
import { createEffects } from './effects.js';
import {
  createFighter, resetFighterForRound, resetMatchStats,
  updatePhysics, separateFighters, faceOpponent, resolveHit,
} from './combat.js';
import { startMove, updateMove, updateEntities } from './moves.js';
import { createUI } from './ui.js';
import { ensureAudio, sfx } from './audio.js';
import { stageShot } from './shots.js';

const THREE = window.THREE;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const arena = createArena(scene);
const effects = createEffects(scene, camera, document.getElementById('fx'));
const ui = createUI();

const p1 = createFighter('rey', 'REY', buildRey(), -2.6, 1);
const p2 = createFighter('kage', 'KAGE', buildKage(), 2.6, -1);
scene.add(p1.model.group);
scene.add(p2.model.group);

const game = {
  state: 'title',
  stateT: 0,
  round: 1,
  timeLeft: ROUND_TIME,
  matchTime: 0,
  cpuMode: false,
  hitstopT: 0,
  slowmoT: 0,
  introStage: 0,
  roundWinner: null,
  entities: [],
  shotFxTick: null,
  shotFxT: 0,
};

const ctx = {
  scene, effects, sfx,
  entities: game.entities,
  addHitstop(t) { game.hitstopT = Math.max(game.hitstopT, t); },
  tryHit(att, def, hit) { return resolveHit(att, def, hit, ctx); },
  opponentOf(f) { return f === p1 ? p2 : p1; },
  onKO(loser, winner) { handleKO(loser, winner); },
};

initInput();
window.addEventListener('keydown', () => ensureAudio(), { once: false });
ui.showTitle(game.cpuMode);

// ---- dynamic 3/4 camera ----
// The camera rides off the fight line at ~30° from the side axis, front
// and above, so the deck's depth reads as real 3D space. It eases after
// the fighters' midpoint, breathes in and out with their separation,
// sways a few degrees on a slow orbit the whole time, and punches in
// (with the effects shake on top) on heavy hits and the K.O.
const cam = {
  midX: 0, dist: 11, punch: 0, lastHitstop: 0, lastState: '',
};
const CAM_AZIMUTH = 0.52; // ~30° off the side-on axis

function updateCamera(dt, time) {
  const midX = (p1.x + p2.x) / 2;
  const sep = Math.abs(p1.x - p2.x);
  cam.midX += (midX - cam.midX) * Math.min(1, dt * 3.5);
  // game.shotCam is set only by the staged title shot (shots.js) to
  // frame the cover tighter; live play never sets it.
  const targetDist = game.shotCam ? game.shotCam.dist : 8.2 + sep * 0.6;
  cam.dist += (targetDist - cam.dist) * Math.min(1, dt * 2.2);
  // A fresh hitstop spike means a hit just landed; heavier hits stop
  // time for longer, so the punch scales with the spike.
  if (game.hitstopT > cam.lastHitstop + 0.002) {
    cam.punch = Math.min(1, cam.punch + game.hitstopT * 3.4);
  }
  cam.lastHitstop = game.hitstopT;
  if (game.state !== cam.lastState) {
    if (game.state === 'roundEnd' || game.state === 'matchEnd') cam.punch = 1;
    cam.lastState = game.state;
  }
  cam.punch = Math.max(0, cam.punch - dt * 2.0);
  const az = CAM_AZIMUTH + Math.sin(time * 0.21) * 0.055;
  const dist = cam.dist * (1 - cam.punch * 0.14);
  const shake = effects.shakeOffset();
  const camHeight = game.shotCam ? game.shotCam.height : 3.15 - cam.punch * 0.3;
  const lookY = game.shotCam ? game.shotCam.lookY : 1.15;
  camera.position.set(
    cam.midX + Math.sin(az) * dist + shake.x,
    camHeight + shake.y,
    Math.cos(az) * dist,
  );
  camera.lookAt(cam.midX + shake.x * 0.5, lookY, 0);
}

// ---- flow ----

function toTitle() {
  resetMatchStats(p1);
  resetMatchStats(p2);
  resetFighterForRound(p1, -2.6, 1);
  resetFighterForRound(p2, 2.6, -1);
  clearEntities();
  game.state = 'title';
  game.stateT = 0;
  ui.hideReport();
  ui.hideBanner();
  ui.showTitle(game.cpuMode);
}

function startMatch() {
  resetMatchStats(p1);
  resetMatchStats(p2);
  game.round = 1;
  game.matchTime = 0;
  ui.hideTitle();
  ui.hideReport();
  startRound();
}

function startRound() {
  resetFighterForRound(p1, -2.6, 1);
  resetFighterForRound(p2, 2.6, -1);
  clearEntities();
  game.timeLeft = ROUND_TIME;
  game.roundWinner = null;
  game.state = 'intro';
  game.stateT = 0;
  game.introStage = 0;
  ui.showBanner(`ROUND ${game.round}`, 'FIRST TO TAKE 2 ROUNDS', 1.15);
  sfx.click();
}

function handleKO(loser, winner) {
  loser.state = 'ko';
  loser.stateT = 0;
  loser.move = null;
  loser.pose = null;
  winner.roundsWon += 1;
  game.roundWinner = winner;
  game.state = 'roundEnd';
  game.stateT = 0;
  game.slowmoT = 1.3;
  effects.shake(0.35);
  ui.showBanner('K.O.!', `${winner.name} TAKES THE ROUND`, 1.9);
  sfx.ko();
}

function handleTimeout() {
  const winner = p1.health === p2.health ? null : (p1.health > p2.health ? p1 : p2);
  const loser = winner === p1 ? p2 : p1;
  game.roundWinner = winner;
  game.state = 'roundEnd';
  game.stateT = 0;
  if (winner) {
    winner.roundsWon += 1;
    loser.state = 'ko';
    loser.stateT = 0;
    ui.showBanner('TIME UP', `${winner.name} WINS ON HEALTH`, 1.9);
  } else {
    ui.showBanner('TIME UP', 'A DRAW — THE ROUND IS REPLAYED', 1.9);
  }
  sfx.bell();
}

function finishRoundEnd() {
  const winner = game.roundWinner;
  if (winner && winner.roundsWon >= ROUNDS_TO_WIN) {
    const loser = winner === p1 ? p2 : p1;
    winner.state = 'win';
    game.state = 'matchEnd';
    game.stateT = 0;
    ui.showReport(winner, loser, game.matchTime);
  } else {
    if (winner) game.round += 1;
    startRound();
  }
}

function clearEntities() {
  for (const e of game.entities) {
    if (e.model) scene.remove(e.model.group);
    if (e.visual) scene.remove(e.visual.group);
  }
  game.entities.length = 0;
}

// ---- per-fighter update ----

function humanInput(keys) {
  return {
    left: isDown(keys.left), right: isDown(keys.right),
    jump: wasPressed(keys.jump), block: isDown(keys.block),
    light: wasPressed(keys.light), heavy: wasPressed(keys.heavy), ult: wasPressed(keys.ult),
  };
}

const ai = { thinkT: 0, moveDir: 0, blockT: 0, press: null };
function cpuInput(f, opp) {
  ai.thinkT -= 1 / 60;
  ai.blockT = Math.max(0, ai.blockT - 1 / 60);
  const input = { left: false, right: false, jump: false, block: false, light: false, heavy: false, ult: false };
  if (ai.thinkT <= 0) {
    ai.thinkT = 0.22;
    ai.press = null;
    const dist = Math.abs(opp.x - f.x);
    const toward = opp.x > f.x ? 1 : -1;
    ai.moveDir = 0;
    if (opp.state === 'attack' && dist < 2.3 && Math.random() < 0.5) {
      ai.blockT = 0.35;
    } else if (f.meter >= 100 && dist < 3.1) {
      ai.press = 'ult';
    } else if (dist > 2.6) {
      ai.moveDir = toward;
      if (Math.random() < 0.14) input.jump = true;
    } else if (dist > 1.5) {
      const r = Math.random();
      if (r < 0.45) ai.press = 'heavy';
      else if (r < 0.6) ai.moveDir = toward;
      else if (r < 0.72) ai.blockT = 0.3;
    } else {
      const r = Math.random();
      if (r < 0.45) ai.press = 'light';
      else if (r < 0.65) ai.press = 'heavy';
      else if (r < 0.8) ai.moveDir = -toward;
      else ai.blockT = 0.3;
    }
  }
  if (ai.blockT > 0) input.block = true;
  else if (ai.moveDir < 0) input.left = true;
  else if (ai.moveDir > 0) input.right = true;
  if (ai.press) {
    input[ai.press] = true;
    ai.press = null;
  }
  return input;
}

function updateFighter(f, opp, input, dt) {
  f.stateT += dt;
  f.flashT = Math.max(0, f.flashT - dt * 3.2);
  if (f.comboTimer > 0) {
    f.comboTimer -= dt;
    if (f.comboTimer <= 0) f.combo = 0;
  }
  f.blocking = input.block && f.y === 0
    && (f.state === 'idle' || f.state === 'walk' || f.state === 'block' || f.state === 'blockstun');

  if (f.state === 'hitstun' || f.state === 'blockstun') {
    f.stunT -= dt;
    updatePhysics(f, dt);
    if (f.stunT <= 0) {
      f.state = 'idle';
      f.stateT = 0;
    }
    return;
  }
  if (f.state === 'attack') {
    updateMove(f, opp, dt, ctx);
    updatePhysics(f, dt);
    return;
  }
  if (f.state === 'ko' || f.state === 'win') {
    updatePhysics(f, dt);
    return;
  }

  // Free states: idle / walk / block.
  if (input.block && f.y === 0) {
    f.state = 'block';
  } else {
    let dir = 0;
    if (input.left) dir -= 1;
    if (input.right) dir += 1;
    if (dir !== 0) {
      f.x += dir * FIGHTER_STATS.walkSpeed * dt;
      f.state = 'walk';
      f.walkCycle += dt * 9;
    } else {
      f.state = 'idle';
    }
    if (input.jump && f.y === 0) {
      f.vy = FIGHTER_STATS.jumpVelocity;
      f.y = 0.01;
    }
    if (input.light) startMove(f, MOVE_SETS[f.id].light, ctx);
    else if (input.heavy) startMove(f, MOVE_SETS[f.id].heavy, ctx);
    else if (input.ult) startMove(f, MOVE_SETS[f.id].ult, ctx);
  }
  faceOpponent(f, opp);
  updatePhysics(f, dt);
}

// ---- state machine step ----

function stepGame(dt) {
  game.stateT += dt;
  if (game.state === 'title') {
    if (wasPressed(MENU_KEYS.cpu)) {
      game.cpuMode = !game.cpuMode;
      ui.showTitle(game.cpuMode);
      sfx.click();
    }
    if (wasPressed(MENU_KEYS.start)) {
      ensureAudio();
      startMatch();
    }
    return;
  }
  if (wasPressed(MENU_KEYS.back) && game.state !== 'title') {
    toTitle();
    return;
  }
  if (game.state === 'intro') {
    if (game.introStage === 0 && game.stateT >= 1.2) {
      game.introStage = 1;
      ui.showBanner('FIGHT!', '', 0.55);
      sfx.bell();
    } else if (game.introStage === 1 && game.stateT >= 1.8) {
      game.state = 'fight';
      game.stateT = 0;
    }
    return;
  }
  if (game.state === 'fight') {
    game.matchTime += dt;
    game.timeLeft -= dt;
    updateFighter(p1, p2, humanInput(P1_KEYS), dt);
    updateFighter(p2, p1, game.cpuMode ? cpuInput(p2, p1) : humanInput(P2_KEYS), dt);
    updateEntities(game.entities, dt, ctx, animTime);
    separateFighters(p1, p2);
    if (game.timeLeft <= 0 && game.state === 'fight') handleTimeout();
    return;
  }
  if (game.state === 'roundEnd') {
    const loser = game.roundWinner === p1 ? p2 : p1;
    if (loser.state === 'ko') loser.koFall = Math.min(1, loser.koFall + dt * 2.4);
    updatePhysics(p1, dt);
    updatePhysics(p2, dt);
    if (game.stateT >= 2.5) finishRoundEnd();
    return;
  }
  if (game.state === 'matchEnd') {
    if (wasPressed(MENU_KEYS.start)) startMatch();
  }
}

// ---- boot: screenshot staging or live play ----

let animTime = 0;
if (shotName) {
  game.state = 'shot';
  game.shotFxTick = stageShot(shotName, { game, p1, p2, ui, effects, scene, ctx });
  // Start the camera already framed on the staged fighters, so the
  // first effects tick projects through the real shot framing.
  cam.midX = (p1.x + p2.x) / 2;
  cam.dist = game.shotCam ? game.shotCam.dist : 8.2 + Math.abs(p1.x - p2.x) * 0.6;
  game.shotFxT = 1; // fire the first effects tick on the first frame
  ui.updateHUD(p1, p2, game.timeLeft);
}

let last = performance.now();
let frameCount = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  let dt = rawDt;
  if (game.state !== 'shot') {
    if (game.hitstopT > 0) {
      game.hitstopT -= rawDt;
      dt = 0;
    } else if (game.slowmoT > 0) {
      game.slowmoT -= rawDt;
      dt *= 0.25;
    }
    animTime += dt;
    stepGame(dt);
    if (game.state === 'fight' || game.state === 'intro') ui.updateHUD(p1, p2, game.timeLeft);
  } else {
    animTime += rawDt;
    // Position the camera before firing effects ticks, so damage numbers
    // project through the real camera even on the very first frame.
    updateCamera(rawDt, animTime);
    if (game.shotFxTick) {
      game.shotFxT += rawDt;
      if (game.shotFxT > 0.25) {
        game.shotFxT = 0;
        game.shotFxTick();
      }
    }
  }
  ui.update(rawDt);
  arena.update(animTime);
  effects.update(rawDt, animTime, p2);
  updateFighterVisual(p1, rawDt, animTime);
  updateFighterVisual(p2, rawDt, animTime);

  updateCamera(rawDt, animTime);
  renderer.render(scene, camera);
  clearPressed();
  frameCount += 1;
  if (shotName && frameCount === 15) window.__shotReady = true;
}
requestAnimationFrame(frame);
