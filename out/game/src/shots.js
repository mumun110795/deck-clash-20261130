// Screenshot staging: deterministic scenes behind ?shot=<name>.
// Each scene poses the real fighters and HUD at the money frame and
// returns an effects tick (or null) that main.js re-fires so sparks and
// damage numbers are alive whenever the frame is captured.
//   title     — title screen, both fighters facing off on the deck
//   ult-rey   — Rey's Colossal Fist at the impact frame
//   ult-kage  — Kage's Fox-Fire Clone Storm at the impact frame
//   ko        — K.O. scene with the FIGHT REPORT panel up

import { poseColossalImpact, poseCloneStormImpact } from './moves.js';

export function stageShot(name, { game, p1, p2, ui, effects, scene }) {
  ui.hideTitle();
  ui.hideReport();
  p1.x = -2.6;
  p1.facing = 1;
  p2.x = 2.6;
  p2.facing = -1;

  if (name === 'ult-rey') {
    p1.x = -1.6;
    p2.x = 1.0;
    p2.health = 48;
    p1.health = 86;
    p1.meter = 0;
    p2.meter = 40;
    p1.combo = 3;
    p2.x = p1.x + 2.85;
    game.timeLeft = 41;
    const contact = poseColossalImpact(p1, p2);
    return () => {
      effects.spawnSparks(contact.x, contact.y, contact.z, true);
      effects.spawnDamageNumber(contact.x, contact.y + 0.75, 0.4, '26', '#ff9c4b');
    };
  }

  if (name === 'ult-kage') {
    p2.x = 1.9;
    p1.x = -1.6;
    p1.health = 44;
    p2.health = 92;
    p2.meter = 0;
    p1.meter = 25;
    p2.combo = 4;
    game.timeLeft = 35;
    const { visual, contact } = poseCloneStormImpact(p2, p1, scene);
    return () => {
      visual.orb.rotation.y += 0.3;
      visual.rings[0].rotation.z += 0.25;
      visual.rings[1].rotation.z -= 0.2;
      visual.spiral.rotation.y -= 0.26;
      visual.fire.rotation.y += 0.11;
      visual.fire.rotation.x += 0.04;
      effects.spawnSparks(contact.x, contact.y, contact.z, true);
      effects.spawnDamageNumber(contact.x, contact.y + 0.75, 0.4, '26', '#ff9c4b');
    };
  }

  if (name === 'ko') {
    // Staged layout: the report card shrinks and shifts left of centre
    // (body.shot-ko CSS), the winner celebrates on the right of the
    // frame and the loser lies flat mid-deck, with the K.O. banner up.
    document.body.classList.add('shot-ko');
    p1.x = 2.45;
    p1.facing = -1;
    p1.state = 'win';
    p1.health = 37;
    p1.roundsWon = 2;
    p2.x = 0.35;
    p2.state = 'ko';
    p2.koFall = 1;
    p2.health = 0;
    p2.roundsWon = 1;
    p1.stats = { damageDealt: 214, hits: 26, maxCombo: 6, ultsUsed: 1 };
    p2.stats = { damageDealt: 168, hits: 19, maxCombo: 4, ultsUsed: 1 };
    game.timeLeft = 23;
    ui.showBanner('K.O.!', '', 999);
    ui.showReport(p1, p2, 187);
    return null;
  }

  // title (and any unknown name): the title screen scene.
  // This shot is the entry's cover, so it frames tighter than a live
  // fight: the fighters step in toward the centre line and the camera
  // rides closer and lower (main.js honours game.shotCam for this
  // staged scene only; the live-game camera never sees it).
  p1.x = -1.5;
  p2.x = 1.5;
  game.shotCam = { dist: 6.35, height: 2.42, lookY: 0.72 };
  ui.showTitle(false);
  return null;
}
