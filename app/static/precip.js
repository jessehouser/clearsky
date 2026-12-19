'use strict';
/* Clearsky precipitation: canvas particle system driven by open-meteo current weather.
   3 depth layers (far/mid/near) on separate canvases; near layer gets a CSS blur (depth of field / bokeh).
   Each layer is drawn as ONE path + ONE stroke/fill per frame (cheap). DPR capped, particle count adapts to measured FPS.
   Preview: ?rain=light|moderate|heavy|freezing|<mm/h>  ?snow=light|moderate|heavy|<cm/h>  ?wind=<mph>  ?winddir=<deg>  ?sleet=1  ?fps=1 */
const Precip = (() => {
  const LAYERS = [{ z: .25 }, { z: .6 }, { z: 1 }];
  let host = null, cv = [], ctx = [], W = 0, H = 0, dpr = 1, parts = [[], [], []], raf = 0, last = 0, t = 0;
  const isGlass = () => (document.documentElement.dataset.theme || 'glass') === 'glass';
  let state = { rain: 0, snow: 0, freezing: false, wind: 0, gust: 0 }; // rain mm/h, snow cm/h, wind px-ish (east +)
  let enabled = true, quality = 1, fpsAcc = [0, 0], fpsShown = 0, live = null, drawMs = 0, fpsAcc2 = 0, lastCost = 0;
  const q = new URLSearchParams(location.search);
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function init() {
    host = document.createElement('div'); host.className = 'precip'; host.style.display = 'none';
    LAYERS.forEach((L, i) => { const c = document.createElement('canvas'); c.className = 'pl' + i; host.appendChild(c); cv.push(c); ctx.push(c.getContext('2d', { alpha: true })); });
    document.querySelector('.bg').after(host);
    addEventListener('resize', resize); resize();
    document.addEventListener('visibilitychange', check);
    const dim = document.getElementById('dim'); if (dim) new MutationObserver(check).observe(dim, { attributes: true, attributeFilter: ['class'] });
    if (q.get('fps') === '1') { live = document.createElement('div'); live.style.cssText = 'position:fixed;right:.5rem;bottom:.5rem;z-index:99;font:.75rem monospace;color:#fff;background:#0008;padding:2px .375rem;border-radius:.375rem'; document.body.appendChild(live); }
    window.__precipStats = () => ({ fps: fpsShown, msPerFrame: +lastCost.toFixed(3), quality, counts: parts.map(p => p.length), state, running: !!raf });
  }
  function resize() {
    if (!isGlass() || !enabled) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.25); W = innerWidth; H = innerHeight;
    cv.forEach(c => { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px'; });
    ctx.forEach(c => c.setTransform(dpr, 0, 0, dpr, 0, 0)); fill();
  }
  // ---- intensity from weather ----
  const RAIN_CODE = { 51: .4, 53: 1.2, 55: 2.5, 56: .6, 57: 2, 61: 1.5, 63: 5, 65: 10, 66: 1.5, 67: 6, 80: 2, 81: 6, 82: 14, 95: 8, 96: 12, 99: 18 };
  const SNOW_CODE = { 71: .3, 73: 1, 75: 2.5, 77: .2, 85: .5, 86: 2 };
  const named = (v, map) => v == null ? null : map[v] ?? (isFinite(+v) ? +v : null);
  function fromWeather(w) {
    const c = w?.current || {}; const code = c.weather_code;
    let rain = (c.rain || 0) + (c.showers || 0), snow = c.snowfall || 0;           // mm/h, cm/h
    if (!rain && !snow) { rain = RAIN_CODE[code] || 0; snow = SNOW_CODE[code] || 0; } // model code says precipitating but rates are 0
    if (!(code >= 51)) { rain = 0; snow = 0; }                                       // no precipitation -> no particles
    const tF = c.temperature_2m, tC = tF != null ? (w.current_units?.temperature_2m === '°C' ? tF : (tF - 32) * 5 / 9) : 5;
    let freezing = [56, 57, 66, 67].includes(code);
    if (rain && !snow && tC <= 1.5 && tC >= -2) { snow = rain * .06; }               // sleet near 0 °C: mix in ice pellets
    if (snow && !rain && tC >= 1 && tC <= 3) { rain = snow * 3; }                    // wet snow
    const mph = (w.current_units?.wind_speed_10m === 'km/h' ? (c.wind_speed_10m || 0) / 1.609 : (c.wind_speed_10m || 0));
    const gmph = (w.current_units?.wind_speed_10m === 'km/h' ? (c.wind_gusts_10m || 0) / 1.609 : (c.wind_gusts_10m || 0)) || mph * 1.4;
    const dir = (c.wind_direction_10m ?? 270) * Math.PI / 180;                       // direction wind comes FROM
    const east = -Math.sin(dir);                                                     // + = blowing toward the east (screen right)
    return { rain, snow, freezing, wind: east * mph, gust: Math.max(0, gmph - mph) * Math.sign(east || 1) };
  }
  function applyPreview(s) {
    const theme = (q.get('theme') || '').split('-')[1];
    const r = named(q.get('rain'), { light: 1, moderate: 4, heavy: 12, freezing: 2 }), sn = named(q.get('snow'), { light: .3, moderate: 1, heavy: 3 });
    if (r != null || sn != null || theme) { s = { ...s, rain: 0, snow: 0 };
      if (r != null) s.rain = r; if (sn != null) s.snow = sn;
      if (r == null && sn == null) { if (theme === 'rain' || theme === 'drizzle') s.rain = 3; if (theme === 'storm' || theme === 'thunder') s.rain = 9; if (theme === 'snow') s.snow = 1; }
      s.freezing = q.get('rain') === 'freezing'; }
    if (q.get('wind') != null) { const d = (+(q.get('winddir') ?? 270)) * Math.PI / 180, e = -Math.sin(d), m = +q.get('wind'); s = { ...s, wind: e * m, gust: m * .4 * Math.sign(e || 1) }; }
    if (q.get('sleet') === '1') s.snow = Math.max(s.snow, .3), s.rain = Math.max(s.rain, 2);
    return s;
  }
  // ---- particles ----
  const target = () => {
    const area = W * H / (1280 * 800);
    const rainN = state.rain ? Math.min(1000, 60 + 240 * Math.sqrt(state.rain)) : 0;     // ~300 light, ~540 moderate, ~890 heavy
    const snowN = state.snow ? Math.min(700, 90 + 260 * Math.sqrt(state.snow)) : 0;
    return { rain: Math.round(rainN * area * quality), snow: Math.round(snowN * area * quality) };
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  function spawn(kind, li, anywhere) {
    const z = LAYERS[li].z * rnd(.85, 1.15);
    const lead = -(state.wind * 9) * (H / 700); // start upwind so slanted rain covers the screen
    const p = { k: kind, z, x: rnd(-.2 * W, 1.2 * W) + (anywhere ? 0 : lead * (kind === 'r' ? 1 : .4)), y: anywhere ? rnd(-H, H) : rnd(-H * .3, -10), ph: rnd(0, 6.28), f: rnd(.4, 1.2) };
    if (kind === 'r') { p.v = (state.freezing ? 700 : 900) * (.55 + .6 * z) * rnd(.9, 1.1); p.len = (state.freezing ? .5 : 1) * rnd(10, 22) * (.5 + z); p.a = rnd(.6, 1); }
    else { p.v = rnd(28, 55) * (.5 + .9 * z); p.r = (state.rain && state.snow < .5 ? rnd(.8, 1.6) : rnd(1, 2.6)) * (.6 + 1.6 * z); p.a = rnd(.5, 1); }
    return p;
  }
  function fill() {
    const tg = target();
    for (let li = 0; li < 3; li++) {
      const share = [.45, .35, .2][li];
      const want = { r: Math.round(tg.rain * share), s: Math.round(tg.snow * share) };
      const arr = parts[li]; const have = { r: 0, s: 0 }; arr.forEach(p => have[p.k]++);
      for (const k of ['r', 's']) {
        if (have[k] < want[k]) for (let n = have[k]; n < want[k]; n++) arr.push(spawn(k, li, true));
        else if (have[k] > want[k]) { let drop = have[k] - want[k]; for (let i = arr.length - 1; i >= 0 && drop; i--) if (arr[i].k === k) { arr.splice(i, 1); drop--; } }
      }
    }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - (last || now)) / 1000); last = now; t += dt;
    // adaptive quality from measured FPS (2 s windows)
    fpsAcc[0] += dt; fpsAcc[1]++; const c0 = performance.now();
    if (fpsAcc[0] >= 2) { fpsShown = Math.round(fpsAcc[1] / fpsAcc[0]); fpsAcc = [0, 0];
      const cost = drawMs / Math.max(1, fpsAcc2); drawMs = 0; fpsAcc2 = 0; lastCost = cost;
      // only shed particles when frames are slow AND our own drawing is a meaningful share of the frame budget
      if (fpsShown < 45 && cost > 2.5 && quality > .25) { quality = Math.max(.25, quality * .75); fill(); } else if (fpsShown > 57 && quality < 1) { quality = Math.min(1, quality + .1); fill(); }
      if (live) live.textContent = `${fpsShown} fps · ${lastCost.toFixed(2)} ms/frame · q ${quality.toFixed(2)} · ${parts.reduce((a, p) => a + p.length, 0)} particles`; }
    const gust = state.gust * (.5 + .5 * Math.sin(t * .7) * Math.sin(t * .23 + 1.3));     // slow gusty variation
    const wind = (state.wind + gust) * 9;                                                  // mph -> px/s horizontal for rain
    for (let li = 0; li < 3; li++) {
      const c = ctx[li], arr = parts[li], z = LAYERS[li].z; c.clearRect(0, 0, W, H);
      // rain: motion-blur streaks along the velocity vector
      c.beginPath(); let anyR = false;
      for (const p of arr) { if (p.k !== 'r') continue; anyR = true;
        const vx = wind * (.6 + .5 * p.z), vy = p.v; p.x += vx * dt; p.y += vy * dt;
        const s = p.len / Math.hypot(vx, vy); c.moveTo(p.x, p.y); c.lineTo(p.x - vx * s, p.y - vy * s);
        if (p.y - p.len > H || p.x < -.3 * W || p.x > 1.3 * W) Object.assign(p, spawn('r', li, false)); }
      if (anyR) { c.lineCap = 'round'; c.lineWidth = (.8 + 1.4 * z) * (state.freezing ? 1.3 : 1); c.strokeStyle = `rgba(215,228,248,${(.13 + .22 * z).toFixed(3)})`; c.stroke(); }
      // snow: sway/tumble + wind drift
      c.beginPath(); let anyS = false;
      for (const p of arr) { if (p.k !== 's') continue; anyS = true;
        p.x += (wind * .35 * (.5 + p.z) + Math.sin(t * p.f + p.ph) * 18 * p.f) * dt; p.y += p.v * dt;
        const r = p.r * (.85 + .15 * Math.sin(t * 2 * p.f + p.ph)); // tumbling flakes flicker in apparent size
        c.moveTo(p.x + r, p.y); c.arc(p.x, p.y, r, 0, 6.2832);
        if (p.y - p.r > H || p.x < -.3 * W || p.x > 1.3 * W) Object.assign(p, spawn('s', li, false)); }
      if (anyS) { c.fillStyle = `rgba(242,247,255,${(.35 + .35 * z).toFixed(3)})`; c.fill(); }
    }
    drawMs += performance.now() - c0; fpsAcc2++;
  }
  function running() {
    if (!isGlass()) return false;
    const dim = document.getElementById('dim'); const dimmed = dim && !dim.classList.contains('hidden');
    const video = typeof Vid !== 'undefined' && Vid.playing();
    return enabled && !reduced() && !document.hidden && !dimmed && !video && (state.rain > 0 || state.snow > 0);
  }
  function check() {
    const go = running();
    if (host) host.style.display = go ? '' : 'none';
    if (go && !raf) { resize(); last = 0; fill(); raf = requestAnimationFrame(frame); }
    if (!go) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      ctx.forEach(c => c.clearRect(0, 0, W, H));
      parts = [[], [], []];
    }
    document.body.classList.toggle('precip-on', go); document.body.classList.toggle('precip-snowy', go && state.snow * 4 > state.rain);
  }
  return {
    init, check, get isRunning() { return !!raf; },
    weather(w) { state = applyPreview(fromWeather(w)); if (running()) fill(); check(); },
    enable(on) { enabled = on !== false && q.get('anim') !== '0' && isGlass(); check(); },
  };
})();
