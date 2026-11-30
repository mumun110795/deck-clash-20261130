// DOM overlay UI: health bars, ultimate meters, round timer and pips,
// combo counters, centre banners (ROUND / FIGHT! / K.O.), the title screen
// and the end-of-match FIGHT REPORT panel. DOM keeps the text crisp at any
// size, which the screenshots depend on.

function el(id) {
  return document.getElementById(id);
}

export function createUI() {
  const hud = {
    p1Health: el('p1-health'), p2Health: el('p2-health'),
    p1Meter: el('p1-meter'), p2Meter: el('p2-meter'),
    p1Pips: el('p1-pips'), p2Pips: el('p2-pips'),
    timer: el('timer'),
    combo1: el('combo-p1'), combo2: el('combo-p2'),
  };
  const bannerEl = el('banner');
  const bannerMain = el('banner-main');
  const bannerSub = el('banner-sub');
  const titleEl = el('title-screen');
  const cpuState = el('cpu-state');
  const reportEl = el('report');
  let bannerTimer = 0;

  function pips(won) {
    return '●'.repeat(won) + '○'.repeat(Math.max(0, 2 - won));
  }

  return {
    updateHUD(p1, p2, timeLeft) {
      hud.p1Health.style.width = `${Math.max(0, p1.health)}%`;
      hud.p2Health.style.width = `${Math.max(0, p2.health)}%`;
      hud.p1Health.classList.toggle('low', p1.health <= 30);
      hud.p2Health.classList.toggle('low', p2.health <= 30);
      hud.p1Meter.style.width = `${p1.meter}%`;
      hud.p2Meter.style.width = `${p2.meter}%`;
      hud.p1Meter.classList.toggle('full', p1.meter >= 100);
      hud.p2Meter.classList.toggle('full', p2.meter >= 100);
      hud.p1Pips.textContent = pips(p1.roundsWon);
      hud.p2Pips.textContent = pips(p2.roundsWon);
      hud.timer.textContent = String(Math.max(0, Math.ceil(timeLeft)));
      hud.combo1.textContent = p1.combo >= 2 ? `${p1.combo} HITS!` : '';
      hud.combo2.textContent = p2.combo >= 2 ? `${p2.combo} HITS!` : '';
    },
    showBanner(main, sub = '', seconds = 1.1) {
      bannerMain.textContent = main;
      bannerSub.textContent = sub;
      bannerEl.classList.add('visible');
      bannerTimer = seconds;
    },
    hideBanner() {
      bannerEl.classList.remove('visible');
      bannerTimer = 0;
    },
    showTitle(cpuMode) {
      titleEl.classList.add('visible');
      document.getElementById('hud').style.opacity = '0';
      cpuState.textContent = cpuMode ? 'CPU MODE: ON — you are REY' : 'CPU MODE: OFF — two players, one keyboard';
    },
    hideTitle() {
      titleEl.classList.remove('visible');
      document.getElementById('hud').style.opacity = '1';
    },
    showReport(winner, loser, matchSeconds) {
      const mins = Math.floor(matchSeconds / 60);
      const secs = Math.floor(matchSeconds % 60).toString().padStart(2, '0');
      el('report-winner').textContent = `${winner.name} WINS THE MATCH`;
      el('report-score').textContent = `Rounds ${winner.roundsWon} — ${loser.roundsWon}`;
      const rows = [
        ['Damage dealt', winner.stats.damageDealt, loser.stats.damageDealt],
        ['Hits landed', winner.stats.hits, loser.stats.hits],
        ['Max combo', winner.stats.maxCombo, loser.stats.maxCombo],
        ['Ultimates used', winner.stats.ultsUsed, loser.stats.ultsUsed],
      ];
      el('report-rows').innerHTML = rows
        .map(([label, w, l]) => `<div class="report-row"><span>${label}</span><b>${w} · ${l}</b></div>`)
        .join('');
      el('report-time').textContent = `Total fight time ${mins}:${secs}`;
      reportEl.classList.add('visible');
    },
    hideReport() {
      reportEl.classList.remove('visible');
    },
    update(dt) {
      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) bannerEl.classList.remove('visible');
      }
    },
  };
}
