'use strict';
/* Chore-done celebration (v=21): creatures + rainbow trails, sparkles, fireworks, points pop. No assets, pointer-events none. */
const FX = (() => {
  const RB = ['#ff3b3b', '#ff9a1f', '#ffe13b', '#34d96b', '#2fb4ff', '#6a5cff', '#c35cff'];
  const GOLD = ['#fff3a0', '#ffe066', '#ffd23b', '#ffc107', '#ffb300', '#ffd23b', '#ffe066'];
  // f: direction the glyph natively faces (1 right, -1 left); rocket points up-right.
  const CRE = [
    { e: '🦄', f: -1, n: 'unicorn' }, { e: '🐉', f: -1, n: 'dragon' }, { e: '🚀', rocket: 1, n: 'rocket' },
    { e: '🐬', f: -1, n: 'dolphin' }, { e: '🐱', f: -1, n: 'cat' }, { e: '🦖', f: -1, n: 'trex' },
    { e: '🐳', f: -1, n: 'narwhal' }, { e: '🛸', f: 0, n: 'ufo' }, { e: '🐴', f: -1, n: 'pegasus', wings: 1 },
    { e: '🦄', f: -1, n: 'unicorn' }, { e: '🐙', f: 0, n: 'octopus' }, { e: '🦋', f: 0, n: 'butterfly' },
  ];
  const PHR = ['NAILED IT!', 'LEGEND!', 'CHORE SLAYER!', 'UNSTOPPABLE!', 'SPARKLE POWER!', 'WOOHOO!', 'SUPERSTAR!', 'BOOM! 💥', 'YOU ROCK!', 'MAGICAL!', 'EPIC WIN!', 'HIGH FIVE! ✋'];
  const PHR_M = ['DAY CRUSHED!', 'ALL DONE! 🏅', 'CHORE CHAMPION!', 'FLAWLESS!'];
  const PHR_A = ['ALL CAUGHT UP! ✨', 'HOUSE = SPOTLESS! 🏆', 'ULTIMATE VICTORY!', 'NOTHING LEFT! 🎉'];
  const EMO = ['✨', '⭐', '💖', '🎉', '🌟', '💫'];
  const pick = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a);
  let cur = null;
  const level = () => (localStorage.getItem('hubFanfare') === 'normal' ? 'normal' : 'crazy');

  function mkPath(W, H) {
    const dir = Math.random() < .5 ? 1 : -1, m = 90, x0 = dir > 0 ? -m : W + m, x1 = dir > 0 ? W + m : -m;
    const type = pick(['arc', 'swoop', 'loop', 'wave', 'dive']);
    const yA = H * rnd(.2, .8), yB = H * rnd(.15, .85), amp = H * rnd(.12, .25), ph = rnd(0, 6.28), R = H * rnd(.12, .18), flipY = Math.random() < .5 ? -1 : 1;
    return u => {
      let x = x0 + (x1 - x0) * u, y;
      if (type === 'arc') y = H * (flipY > 0 ? .95 : .1) - flipY * Math.sin(u * Math.PI) * H * .7;
      else if (type === 'swoop') y = yA + (yB - yA) * u + Math.sin(u * 9 + ph) * amp * .4;
      else if (type === 'wave') y = H * .5 + Math.sin(u * 7 + ph) * H * .3;
      else if (type === 'dive') y = H * .05 + (H * .95 - H * .05) * u * u * (flipY > 0 ? 1 : -1) + (flipY > 0 ? 0 : H * .9);
      else { y = yA + (yB - yA) * u; if (u > .3 && u < .7) { const a = (u - .3) / .4 * 6.2832; x += dir * R * Math.sin(a); y -= R * (1 - Math.cos(a)); } }
      return [x, y];
    };
  }

  function stop() { if (cur) { cancelAnimationFrame(cur.raf); cur.layer.remove(); document.getElementById('main')?.classList.remove('fxshake'); cur = null; } }

  function run(o) {
    stop();
    const lv = level(), crazy = lv === 'crazy', rm = matchMedia('(prefers-reduced-motion: reduce)').matches, tier = o.tier || 'single';
    const W = innerWidth, H = innerHeight, layer = document.createElement('div'); layer.className = 'fxlayer';
    const gold = o.golden != null ? o.golden : Math.random() < 1 / 20;
    const r = o.el && o.el.getBoundingClientRect && o.el.getBoundingClientRect();
    const px = r && r.width && tier === 'single' ? Math.max(120, Math.min(W - 120, r.left + r.width / 2)) : W / 2;
    const py = r && r.width && tier === 'single' ? Math.max(150, Math.min(H - 220, r.top + r.height / 2)) : H * .42;
    // points pop + phrase
    const phrase = gold ? 'GOLDEN UNICORN! 🌟 RARE!' : tier === 'all' ? pick(PHR_A) : tier === 'member' ? pick(PHR_M) : pick(PHR);
    const pop = document.createElement('div'); pop.className = 'fxpop ' + tier + (rm ? ' calm' : '');
    pop.style.left = px + 'px'; pop.style.top = py + 'px';
    pop.innerHTML = (o.pts ? `<div class="pts">+${o.pts}</div>` : '') + `<div class="ph">${phrase}</div>`;
    layer.appendChild(pop);
    document.body.appendChild(layer);
    if (rm) { // toned-down: only pop + one static creature fade
      const c = document.createElement('div'); c.className = 'fxcre calm'; c.textContent = gold ? '🦄' : pick(CRE).e; c.style.left = px + 'px'; c.style.top = (py - 90) + 'px'; layer.appendChild(c);
      cur = { layer, raf: 0 }; setTimeout(() => { if (cur && cur.layer === layer) stop(); }, 1900); return;
    }
    const cv = document.createElement('canvas'), dpr = Math.min(devicePixelRatio || 1, 1.25); cv.width = W * dpr; cv.height = H * dpr; layer.insertBefore(cv, pop);
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    // plan
    let n, stag, fw, sweep, total, flashes;
    if (tier === 'all') { n = crazy ? Math.floor(rnd(9, 12)) : 4; stag = .22; fw = crazy ? 8 : 0; sweep = 'all'; total = crazy ? 4800 : 3400; flashes = crazy ? 2 : 0; }
    else if (tier === 'member') { n = crazy ? Math.floor(rnd(4, 7)) : 2; stag = .17; fw = crazy ? 3 : 0; sweep = crazy ? 'member' : null; total = crazy ? 3600 : 2800; flashes = crazy ? 1 : 0; }
    else { n = crazy ? (Math.random() < .5 ? 2 : 1) : 1; stag = .3; fw = 0; sweep = null; total = 2600; flashes = 0; }
    if (gold) { fw += crazy ? 2 : 0; flashes = Math.max(flashes, crazy ? 1 : 0); total += 400; }
    const cs = [], now0 = performance.now();
    const mkC = (spec, i, isGold) => {
      const el = document.createElement('div'); el.className = 'fxcre' + (isGold ? ' gold' : ''); el.innerHTML = `<span>${spec.e}</span>` + (spec.wings ? '<i class="wing">🦋</i>' : '');
      const sz = isGold ? 92 : tier === 'all' ? rnd(58, 78) : rnd(54, 70); el.style.fontSize = sz + 'px'; el.style.opacity = 0; layer.appendChild(el);
      return { spec, el, path: mkPath(W, H), t0: i * stag * 1000 + rnd(0, 120), dur: rnd(1700, 2500) * (tier === 'all' ? .95 : 1), pts: [], gold: isGold, sz, px: 0, py: 0 };
    };
    for (let i = 0; i < n; i++) cs.push(mkC(isGold0(i), i, false));
    function isGold0(i) { return o.creature ? CRE.find(c => c.n === o.creature) || CRE[0] : pick(CRE); }
    if (gold) { const gc = mkC(CRE[0], Math.floor(n / 2), true); gc.dur = 2800; cs.push(gc); }
    const parts = []; let fwDone = 0; const fwTimes = Array.from({ length: fw }, (_, i) => 350 + i * (total - 1200) / Math.max(1, fw));
    const burst = (cx, cy, k) => {
      const col = RB[Math.floor(Math.random() * RB.length)];
      for (let i = 0; i < k && parts.length < 300; i++) { const a = rnd(0, 6.283), sp = rnd(2, 7); parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, l: 0, m: rnd(900, 1500), ch: Math.random() < .45 ? pick(EMO) : null, c: Math.random() < .5 ? col : pick(RB), s: rnd(14, 26), g: .09 }); }
    };
    const sparkle = (cx, cy, goldc) => { if (parts.length < 300) parts.push({ x: cx + rnd(-8, 8), y: cy + rnd(-8, 8), vx: rnd(-.8, .8), vy: rnd(-.6, 1.2), l: 0, m: rnd(500, 900), ch: Math.random() < .5 ? '✦' : '★', c: goldc ? '#ffe066' : pick(RB), s: rnd(10, 20), g: .02 }); };
    // screen effects
    const fl = () => { const f = document.createElement('div'); f.className = 'fxflash'; layer.appendChild(f); setTimeout(() => f.remove(), 500); };
    const shake = () => { const m = document.getElementById('main'); if (!m) return; m.classList.remove('fxshake'); void m.offsetWidth; m.classList.add('fxshake'); setTimeout(() => m.classList.remove('fxshake'), 520); };
    if (crazy && (tier !== 'single' || gold)) { fl(); shake(); }
    let fl2 = flashes > 1 ? 1300 : 1e9;
    cur = { layer, raf: 0 };
    let last = now0;
    const step = now => {
      if (!cur || cur.layer !== layer) return;
      const t = now - now0, k = Math.min((now - last) / 16.7, 4); last = now;
      x.clearRect(0, 0, W, H);
      if (t > fl2) { fl2 = 1e9; fl(); shake(); }
      // rainbow sweep
      if (sweep) {
        const t0 = sweep === 'all' ? 150 : 300, p = Math.min(1, (t - t0) / (sweep === 'all' ? 1100 : 800)), fade = Math.max(0, Math.min(1, (total - 500 - t) / 700));
        if (p > 0 && fade > 0) {
          const bw = sweep === 'all' ? Math.max(24, H * .06) : Math.max(16, H * .035), R0 = sweep === 'all' ? Math.min(W * .62, H * 1.25) : H * .75;
          x.save(); x.globalAlpha = (sweep === 'all' ? .9 : .7) * fade; x.lineWidth = bw + 1; x.lineCap = 'butt';
          for (let i = 0; i < 7; i++) { x.beginPath(); x.strokeStyle = RB[i]; x.arc(W / 2, H * 1.08, R0 - i * bw, Math.PI, Math.PI + Math.PI * p); x.stroke(); }
          x.restore();
        }
      }
      // creatures + trails
      for (const c of cs) {
        const u = (t - c.t0) / c.dur;
        if (u < 0) continue;
        if (u > 1.0) { if (c.el) { c.el.remove(); c.el = null; } if (c.pts.length) c.pts.shift(); if (c.pts.length) c.pts.shift(); }
        else {
          const [cx, cy] = c.path(u); c.pts.push([cx, cy]); if (c.pts.length > (c.gold ? 40 : 30)) c.pts.shift();
          const pv = c.pts.length > 3 ? c.pts[c.pts.length - 4] : [cx - 1, cy]; const dx = cx - pv[0], dy = cy - pv[1];
          const ang = Math.atan2(dy, dx) * 180 / Math.PI; let sx = 1, rot;
          if (c.spec.rocket) rot = ang + 45;
          else if (c.spec.f === 0) { rot = Math.sin(t / 130) * 12; }
          else { const right = dx >= 0, aa = Math.atan2(dy, Math.abs(dx) || 1) * 180 / Math.PI; sx = (right ? 1 : -1) === c.spec.f ? 1 : -1; rot = Math.max(-35, Math.min(35, right ? aa : -aa)); }
          c.el.style.opacity = 1; c.el.style.transform = `translate3d(${cx}px,${cy}px,0) translate(-50%,-50%) rotate(${rot}deg) scale(${sx},1)`;
          if (crazy && Math.random() < .6) sparkle(cx, cy, c.gold);
          if (crazy && c.gold && Math.random() < .5) sparkle(cx, cy, true);
        }
        if (c.pts.length > 2) {
          const bw = c.gold ? 9 : tier === 'all' ? 8 : 7, cols = c.gold ? GOLD : RB; x.save(); x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = bw + 1; x.globalAlpha = .92;
          for (let i = 0; i < 7; i++) { x.beginPath(); x.strokeStyle = cols[i]; const off = (i - 3) * bw; c.pts.forEach((p, j) => { j ? x.lineTo(p[0], p[1] + off) : x.moveTo(p[0], p[1] + off); }); x.stroke(); }
          x.restore();
        }
      }
      // fireworks schedule
      while (fwDone < fwTimes.length && t > fwTimes[fwDone]) { burst(rnd(W * .15, W * .85), rnd(H * .15, H * .6), 30); fwDone++; }
      // particles
      x.textAlign = 'center'; x.textBaseline = 'middle';
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.l += (now - (p.pt || now - 16)) ; p.pt = now;
        if (p.l > p.m) { parts.splice(i, 1); continue; }
        p.vy += p.g * k; p.x += p.vx * k; p.y += p.vy * k; p.vx *= Math.pow(.985, k);
        x.globalAlpha = Math.max(0, 1 - Math.pow(p.l / p.m, 2));
        if (p.ch) { x.font = p.s + 'px sans-serif'; x.fillStyle = p.c; x.fillText(p.ch, p.x, p.y); }
        else { x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.s / 6, 0, 6.283); x.fill(); }
      }
      x.globalAlpha = 1;
      if (t > total && !parts.length && cs.every(c => !c.el)) { stop(); return; }
      if (t > total + 2500) { stop(); return; }
      cur.raf = requestAnimationFrame(step);
    };
    cur.raf = requestAnimationFrame(step);
  }
  return { run, stop, level, CRE };
})();
window.FX = FX;
