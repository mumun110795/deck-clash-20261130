// Combat core: fighter state, physics, and hit resolution.
// A hit tests range in moves.js; when it connects, resolveHit applies
// damage or chip damage, hit-stun, knockback, combo counting, meter gain,
// hit-stop and the K.O. check.

import { ARENA, FIGHTER_STATS, METER_MAX } from './config.js';

export function createFighter(id, name, model, x, facing) {
  return {
    id, name, model,
    phase: Math.random() * Math.PI * 2,
    x, y: 0, z: 0, vx: 0, vy: 0, facing,
    health: FIGHTER_STATS.health, meter: 0,
    state: 'idle', stateT: 0, stunT: 0,
    move: null, pose: null,
    combo: 0, comboTimer: 0,
    flashT: 0, koFall: 0, walkCycle: 0,
    blocking: false, roundsWon: 0,
    stats: { damageDealt: 0, hits: 0, maxCombo: 0, ultsUsed: 0 },
  };
}

/** Reset one fighter for a new round; meter carries over between rounds. */
export function resetFighterForRound(f, x, facing) {
  f.x = x;
  f.y = 0;
  f.vx = 0;
  f.vy = 0;
  f.facing = facing;
  f.health = FIGHTER_STATS.health;
  f.state = 'idle';
  f.stateT = 0;
  f.stunT = 0;
  f.move = null;
  f.pose = null;
  f.combo = 0;
  f.comboTimer = 0;
  f.flashT = 0;
  f.koFall = 0;
  f.blocking = false;
}

/** Reset the per-match stat line for the fight report. */
export function resetMatchStats(f) {
  f.stats = { damageDealt: 0, hits: 0, maxCombo: 0, ultsUsed: 0 };
  f.roundsWon = 0;
  f.meter = 0;
}

/** Gravity, knockback slide and the arena walls. */
export function updatePhysics(f, dt) {
  if (f.y > 0 || f.vy > 0) {
    f.vy += FIGHTER_STATS.gravity * dt;
    f.y += f.vy * dt;
    if (f.y <= 0) {
      f.y = 0;
      f.vy = 0;
    }
  }
  if (f.vx !== 0) {
    f.x += f.vx * dt;
    const decay = FIGHTER_STATS.knockbackDecay * dt;
    f.vx = Math.abs(f.vx) <= decay ? 0 : f.vx - Math.sign(f.vx) * decay;
  }
  f.x = Math.min(ARENA.maxX, Math.max(ARENA.minX, f.x));
}

/** Keep the two fighters from walking through each other. */
export function separateFighters(a, b) {
  const dx = b.x - a.x;
  if (Math.abs(dx) < ARENA.minSeparation && a.y < 0.6 && b.y < 0.6) {
    const push = (ARENA.minSeparation - Math.abs(dx)) / 2;
    const dir = dx === 0 ? 1 : Math.sign(dx);
    a.x -= dir * push;
    b.x += dir * push;
    a.x = Math.min(ARENA.maxX, Math.max(ARENA.minX, a.x));
    b.x = Math.min(ARENA.maxX, Math.max(ARENA.minX, b.x));
  }
}

/** Face the opponent while free to act. */
export function faceOpponent(f, opponent) {
  if (f.state === 'idle' || f.state === 'walk') {
    f.facing = opponent.x >= f.x ? 1 : -1;
  }
}

function gainMeter(f, amount) {
  f.meter = Math.min(METER_MAX, f.meter + amount);
}

/**
 * Apply one connecting hit. `hit` carries damage, stuns, knockback,
 * hit-stop seconds and chip rate. ctx supplies effects, sfx, addHitstop
 * and onKO. Returns true when the hit connected (blocked counts).
 */
export function resolveHit(attacker, defender, hit, ctx) {
  if (defender.state === 'ko' || defender.health <= 0) return false;
  const contactX = defender.x - defender.facing * 0.3;
  const contactY = 1.25 + defender.y;
  const blocked = defender.blocking
    && defender.y === 0
    && (defender.state === 'idle' || defender.state === 'walk'
      || defender.state === 'block' || defender.state === 'blockstun');

  if (blocked) {
    const chip = Math.max(1, Math.round(hit.damage * hit.chipRate));
    defender.health = Math.max(0, defender.health - chip);
    defender.state = 'blockstun';
    defender.stateT = 0;
    defender.stunT = hit.blockstun;
    defender.vx = attacker.facing * hit.knockback * 0.35;
    ctx.effects.spawnGuardSparks(contactX, contactY, 0.3);
    ctx.effects.spawnDamageNumber(contactX, contactY + 0.6, 0.4, `${chip}`, '#bfe3ff');
    ctx.sfx.block();
    ctx.addHitstop(hit.hitstop * 0.5);
    gainMeter(attacker, 2);
    if (defender.health <= 0) ctx.onKO(defender, attacker);
    return true;
  }

  const damage = hit.damage;
  defender.health = Math.max(0, defender.health - damage);
  defender.state = 'hitstun';
  defender.stateT = 0;
  defender.stunT = hit.hitstun;
  defender.vx = attacker.facing * hit.knockback;
  defender.flashT = 0.55;
  if (defender.y > 0) defender.vy = Math.max(defender.vy, 1.5);

  attacker.combo += 1;
  attacker.comboTimer = 0.9;
  attacker.stats.hits += 1;
  attacker.stats.maxCombo = Math.max(attacker.stats.maxCombo, attacker.combo);
  attacker.stats.damageDealt += damage;
  gainMeter(attacker, damage * 0.9);
  gainMeter(defender, damage * 0.55);

  ctx.effects.spawnSparks(contactX, contactY, 0.35, hit.big);
  ctx.effects.spawnDamageNumber(contactX, contactY + 0.65, 0.4, `${damage}`, hit.big ? '#ff9c4b' : '#ffd76b');
  if (hit.big) ctx.effects.shake(0.3);
  ctx.sfx.hit(hit.big ? 1 : Math.min(0.7, 0.25 + damage * 0.04));
  ctx.addHitstop(hit.hitstop);

  if (defender.health <= 0) ctx.onKO(defender, attacker);
  return true;
}
