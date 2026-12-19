'use strict';
/* Clearsky dynamic theme: palette from time of day (sunrise/sunset) x current weather.
   Sets CSS custom properties (registered with @property in style.css, so changes crossfade over --fade).
   Preview: ?theme=dusk-rain | ?theme=morning | ?theme=14:30-snow | add &anim=0. */
const Theme = (() => {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const toHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const lum = c => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const gray = c => { const l = .3 * c[0] + .59 * c[1] + .11 * c[2]; return [l, l, l]; };
  const desat = (c, t) => mix(c, gray(c), t);
  const scale = (c, f) => c.map(v => v * f);

  // phase palettes: sky1 (top), sky2 (mid), sky3 (bottom), 4 blobs, accent, accent2, glass tint, cloud
  const P = {
    night:   { sky: ['#0a0f2c', '#141a46', '#08203a'], blob: ['#4a3fc0', '#0f7f86', '#7a2c8a', '#2a58b0'], accent: '#8ea2ff', accent2: '#6ee7d8', tint: '#d6dcff', cloud: '#9aa6c8' },
    dawn:    { sky: ['#2a2258', '#7a3d72', '#c0645e'], blob: ['#ff8a7a', '#8a5cd6', '#ffb36b', '#4a6fd0'], accent: '#ffb4a2', accent2: '#ffd48a', tint: '#ffe4ea', cloud: '#ffd6d0' },
    morning: { sky: ['#1d5aa8', '#3a88cc', '#78b8dc'], blob: ['#5ab0ff', '#6fe0cc', '#ffd27a', '#8fa8ff'], accent: '#ffd36e', accent2: '#7de3ff', tint: '#eef6ff', cloud: '#ffffff' },
    midday:  { sky: ['#1466bc', '#2a92da', '#5cbcec'], blob: ['#48a8ff', '#4fe0c8', '#a0d8ff', '#7aa0ff'], accent: '#ffe07a', accent2: '#5ef0d8', tint: '#f2f9ff', cloud: '#ffffff' },
    golden:  { sky: ['#3a3a80', '#b86a3c', '#eaa24e'], blob: ['#ffb050', '#ff7a6a', '#ffd890', '#8a6ad0'], accent: '#ffc46b', accent2: '#ff9f86', tint: '#fff0d8', cloud: '#ffe2c0' },
    dusk:    { sky: ['#1c1d50', '#5a2f72', '#b0505e'], blob: ['#c05a9a', '#5a5ad6', '#ff7a6a', '#2a3f8a'], accent: '#ff9fbf', accent2: '#b9a2ff', tint: '#f0dcff', cloud: '#d8c0e0' },
  };
  // weather: desaturate, mix toward a color, brightness factor; accent desaturation; layer class
  const W = {
    clear:    { d: 0,   m: null,      mt: 0,   f: 1,   ad: 0,   layers: [] },
    partly:   { d: .15, m: '#9aa8bc', mt: .1,  f: .97, ad: .05, layers: ['clouds'] },
    overcast: { d: .62, m: '#5c6472', mt: .35, f: .82, ad: .35, layers: ['clouds'] },
    fog:      { d: .68, m: '#8a929e', mt: .45, f: .85, ad: .4,  layers: ['fog'] },
    rain:     { d: .58, m: '#3c4452', mt: .38, f: .78, ad: .35, layers: ['clouds', 'rain'] },
    snow:     { d: .45, m: '#dce6f4', mt: .42, f: .95, ad: .3,  layers: ['clouds', 'snow'], accent2: '#bfe3ff', cloud: '#f2f7ff', tint: '#eef4ff' },
    storm:    { d: .55, m: '#151826', mt: .55, f: .6,  ad: .25, layers: ['clouds', 'rain', 'storm'], accent2: '#c9b8ff' },
  };
  const wxKind = code => code == null ? 'clear' : code <= 1 ? 'clear' : code === 2 ? 'partly' : code === 3 ? 'overcast' : code <= 48 ? 'fog'
    : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : code >= 95 ? 'storm' : 'rain';

  // keyframes (minutes since midnight) from sunrise/sunset
  const mins = d => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  function keys(rise, set) {
    const noon = (rise + set) / 2;
    return [[0, 'night'], [rise - 70, 'night'], [rise - 15, 'dawn'], [rise + 25, 'dawn'], [rise + 90, 'morning'], [noon - 120, 'morning'],
      [noon - 45, 'midday'], [noon + 90, 'midday'], [set - 100, 'golden'], [set - 25, 'golden'], [set + 10, 'dusk'], [set + 35, 'dusk'], [set + 90, 'night'], [1440, 'night']]
      .sort((a, b) => a[0] - b[0]);
  }
  const blendPal = (a, b, t) => {
    const out = {}; for (const k of ['accent', 'accent2', 'tint', 'cloud']) out[k] = mix(hex(a[k]), hex(b[k]), t);
    out.sky = a.sky.map((c, i) => mix(hex(c), hex(b.sky[i]), t)); out.blob = a.blob.map((c, i) => mix(hex(c), hex(b.blob[i]), t)); return out;
  };
  function phaseAt(m, rise, set) {
    const k = keys(rise, set); let i = 0; while (i < k.length - 2 && k[i + 1][0] <= m) i++;
    const [t0, p0] = k[i], [t1, p1] = k[i + 1]; const t = t1 > t0 ? Math.min(1, Math.max(0, (m - t0) / (t1 - t0))) : 0;
    const s = t * t * (3 - 2 * t); // smoothstep
    return { pal: blendPal(P[p0], P[p1], s), name: s < .5 ? p0 : p1 };
  }
  const TEXT = hex('#f4f6ff');
  function compute(m, rise, set, kind) {
    const { pal, name } = phaseAt(m, rise, set); const w = W[kind];
    const bg = c => { let x = desat(c, w.d); if (w.m) x = mix(x, hex(w.m), w.mt); return scale(x, w.f); };
    let sky = pal.sky.map(bg), blob = pal.blob.map(bg);
    let accent = desat(pal.accent, w.ad), accent2 = w.accent2 ? hex(w.accent2) : desat(pal.accent2, w.ad);
    const tint = w.tint ? hex(w.tint) : pal.tint, cloud = w.cloud ? hex(w.cloud) : desat(pal.cloud, w.d * .5);
    // readability (WCAG AA): worst-case pixel = brightest sky stop, or sky under a blob (blobs render at <=0.55 after blur),
    // seen through a glass panel (tint 16%). Body text must stay >= 6:1 there; muted/faint text alphas are then raised as needed.
    const worst = () => { let wc = sky[0], wl = -1, fromBlob = false;
      for (const s of sky) for (const [b, isB] of [[s, false], ...blob.map(x => [mix(s, x, .55), true])]) { const g = mix(b, tint, .16); const l = lum(g); if (l > wl) { wl = l; wc = g; fromBlob = isB; } }
      return [wc, fromBlob]; };
    for (let n = 0; n < 60; n++) { const [wc, fb] = worst(); if (contrast(TEXT, wc) >= 6) break; if (fb) blob = blob.map(c => scale(c, .95)); else sky = sky.map(c => scale(c, .95)); }
    const MUT = hex('#ebf0ff'), fit = (lo, hi, need) => { const wc = worst()[0]; for (let a = lo; a <= hi; a += .02) if (contrast(mix(wc, MUT, a), wc) >= need) return +a.toFixed(2); return hi; };
    const mutedA = fit(.66, .95, 4.6), faintA = fit(.38, .8, 3.1);
    // accents are used as fills behind dark text (#081028) and as highlights: keep them light
    const dark = hex('#081028');
    for (const ac of [accent, accent2]) for (let n = 0; n < 40 && contrast(ac, dark) < 7; n++) ac.splice(0, 3, ...mix(ac, [255, 255, 255], .08));
    const wc = worst()[0];
    return { name, kind, sky, blob, accent, accent2, tint, cloud, layers: w.layers, mutedA, faintA,
      check: { text: +contrast(TEXT, wc).toFixed(2), muted: +contrast(mix(wc, MUT, mutedA), wc).toFixed(2), faint: +contrast(mix(wc, MUT, faintA), wc).toFixed(2), accentOnDark: +contrast(accent, dark).toFixed(2) } };
  }

  const PHASE_TIME = { dawn: -5, morning: 120, midday: 'noon', golden: -60, dusk: 22, night: 'midnight' };
  let preview = null, cur = null, sun = { rise: 7 * 60 + 20, set: 16 * 60 + 55 }, kind = 'clear', anim = true, timer = null, lightningTimer = null;
  const isGlass = () => (document.documentElement.dataset.theme || 'glass') === 'glass';
  function stopTimers() {
    if (timer) { clearInterval(timer); timer = null; }
    if (lightningTimer) { clearTimeout(lightningTimer); lightningTimer = null; }
  }
  try {
    const q = new URLSearchParams(location.search).get('theme');
    if (q) { const [p, w] = q.toLowerCase().split('-'); preview = { p, w: w ? ({ sunny: 'clear', cloudy: 'partly', drizzle: 'rain', thunder: 'storm', thunderstorm: 'storm' }[w] || w) : null }; }
  } catch (e) {}
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function previewMinutes(p) {
    if (/^\d{1,2}:\d{2}$/.test(p)) { const [h, m] = p.split(':').map(Number); return h * 60 + m; }
    const v = PHASE_TIME[p]; if (v == null) return null;
    if (v === 'noon') return (sun.rise + sun.set) / 2; if (v === 'midnight') return 23 * 60 + 30;
    return p === 'dawn' || p === 'morning' ? sun.rise + v : sun.set + v;
  }
  function apply(instant) {
    if (!isGlass()) { setAnim(anim); return; }
    let m = mins(new Date()), k = kind;
    if (preview) { const pm = previewMinutes(preview.p); if (pm != null) m = pm; if (preview.w && W[preview.w]) k = preview.w; }
    const t = compute(m, sun.rise, sun.set, k); cur = t;
    const r = document.documentElement.style;
    if (instant) r.setProperty('--fade', '0s');
    t.sky.forEach((c, i) => r.setProperty('--sky' + (i + 1), toHex(c)));
    t.blob.forEach((c, i) => r.setProperty('--blob' + (i + 1), toHex(c)));
    r.setProperty('--accent', toHex(t.accent)); r.setProperty('--accent2', toHex(t.accent2)); r.setProperty('--tint', toHex(t.tint)); r.setProperty('--cloud', toHex(t.cloud));
    r.setProperty('--muted', `rgba(235,240,255,${t.mutedA})`); r.setProperty('--faint', `rgba(235,240,255,${t.faintA})`);
    const b = document.body; if (!b) return;
    for (const c of ['clouds', 'rain', 'snow', 'fog', 'storm']) b.classList.toggle('wx-' + c, t.layers.includes(c));
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', toHex(t.sky[0]));
    if (instant) requestAnimationFrame(() => requestAnimationFrame(() => r.setProperty('--fade', '45s')));
    setAnim(anim);
  }
  function setAnim(on) {
    anim = on !== false; const b = document.body; if (!b) return;
    const glass = isGlass();
    const dimmed = !document.getElementById('dim')?.classList.contains('hidden');
    const active = glass && anim && !reduced() && !dimmed && !document.hidden;
    b.classList.toggle('noanim', !active);
    if (!glass) {
      stopTimers();
      for (const c of ['clouds', 'rain', 'snow', 'fog', 'storm']) b.classList.remove('wx-' + c);
      document.querySelector('.wxl.flash')?.classList.remove('on');
      return;
    }
    if (!timer) timer = setInterval(() => apply(false), 60000);
    if (active && !lightningTimer) lightningTimer = setTimeout(lightning, 20000);
    else if (!active && lightningTimer) { clearTimeout(lightningTimer); lightningTimer = null; }
  }
  function lightning() {
    lightningTimer = null;
    if (!isGlass() || !anim || reduced() || document.hidden) return;
    const el = document.querySelector('.wxl.flash');
    if (el && document.body.classList.contains('wx-storm') && !document.body.classList.contains('noanim')) { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
    lightningTimer = setTimeout(lightning, 25000 + Math.random() * 50000);
  }
  function sync(on) {
    if (on !== undefined) anim = on !== false;
    if (new URLSearchParams(location.search).get('anim') === '0') anim = false;
    if (isGlass()) apply(true);
    else setAnim(anim);
  }
  return {
    get current() { return cur; }, get active() { return isGlass() && anim; }, compute, wxKind, P, W,
    start(settings) {
      anim = settings?.theme_anim !== false; if (new URLSearchParams(location.search).get('anim') === '0') anim = false;
      if (isGlass()) apply(true); else setAnim(anim);
      document.addEventListener('visibilitychange', () => setAnim(anim));
      new MutationObserver(() => setAnim(anim)).observe(document.getElementById('dim'), { attributes: true, attributeFilter: ['class'] });
    },
    weather(w) { // from /api/weather (open-meteo)
      try {
        const today = (w.daily.time || []).indexOf(w.current.time?.slice(0, 10)); const i = today >= 0 ? today : 0;
        const tm = s => { const d = new Date(s); return d.getHours() * 60 + d.getMinutes(); };
        if (w.daily.sunrise?.[i]) sun = { rise: tm(w.daily.sunrise[i]), set: tm(w.daily.sunset[i]) };
        kind = wxKind(w.current.weather_code);
      } catch (e) {}
      if (isGlass()) apply(false);
    },
    setAnim(on) { setAnim(on); },
    sync(on) { sync(on); },
  };
})();
