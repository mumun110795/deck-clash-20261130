// Deck Clash tuning: arena bounds, fighter stats and the move table.
// Every move lists its range, damage, startup, recovery and meter gain so the
// match-up can be read straight from this file.

export const ARENA = {
  minX: -7.4,
  maxX: 7.4,
  groundY: 0,
  minSeparation: 0.72,
};

export const FIGHTER_STATS = {
  health: 100,
  walkSpeed: 3.4,
  jumpVelocity: 8.4,
  gravity: -23,
  knockbackDecay: 7,
};

export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;
export const METER_MAX = 100;

// Move table. Times are seconds. `range` is the reach of the hit in world
// units measured from the attacker's centre. Meter is gained by dealing
// damage (per point) and by taking it, tuned in combat.js.
export const MOVES = {
  reyLight: {
    id: 'reyLight', name: 'Stretch Jab', owner: 'rey',
    startup: 0.08, active: 0.1, recovery: 0.16,
    range: 2.6, damage: 5, hitstun: 0.3, blockstun: 0.14,
    knockback: 1.7, hitstop: 0.06, chipRate: 0.1,
  },
  reyHeavy: {
    id: 'reyHeavy', name: 'Rubber Gatling', owner: 'rey',
    startup: 0.16, recovery: 0.32, hits: 5, hitInterval: 0.085,
    range: 1.95, damagePerHit: 3, hitstun: 0.24, blockstun: 0.1,
    knockback: 1.1, hitstop: 0.045, chipRate: 0.1,
  },
  reyUlt: {
    id: 'reyUlt', name: 'Colossal Fist', owner: 'rey',
    startup: 0.45, active: 0.12, recovery: 0.55,
    range: 2.9, damage: 26, hitstun: 0.7, blockstun: 0.3,
    knockback: 5.2, hitstop: 0.25, chipRate: 0.15,
  },
  kageLight: {
    id: 'kageLight', name: 'Kunai Slash', owner: 'kage',
    startup: 0.05, active: 0.08, recovery: 0.12,
    range: 1.4, damage: 4, hitstun: 0.26, blockstun: 0.12,
    knockback: 1.4, hitstop: 0.06, chipRate: 0.1,
  },
  kageHeavy: {
    id: 'kageHeavy', name: 'Clone Strike', owner: 'kage',
    startup: 0.14, recovery: 0.34, cloneSpeed: 9.5,
    range: 2.6, damage: 9, hitstun: 0.42, blockstun: 0.18,
    knockback: 2.6, hitstop: 0.09, chipRate: 0.1,
  },
  kageUlt: {
    id: 'kageUlt', name: 'Fox-Fire Clone Storm', owner: 'kage',
    startup: 0.5, active: 0.15, recovery: 0.6, orbSpeed: 7.5,
    range: 3.4, damage: 26, hitstun: 0.7, blockstun: 0.3,
    knockback: 5.2, hitstop: 0.25, chipRate: 0.15,
  },
};

export const MOVE_SETS = {
  rey: { light: 'reyLight', heavy: 'reyHeavy', ult: 'reyUlt' },
  kage: { light: 'kageLight', heavy: 'kageHeavy', ult: 'kageUlt' },
};
