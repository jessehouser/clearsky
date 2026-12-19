/* Design-language themes (v=39/v=75/v=77). Sets <html data-theme>; styles live in themes.css. 'glass' (Liquid Glass) is the default and
   is exactly the original look. Saved server-side as settings.ui_theme (plus ui_theme_auto / ui_theme_day / ui_theme_night) and cached in localStorage
   so the inline <head> script paints the right theme before CSS loads. */
const UITheme = {
  list: [
    { id: 'glass', name: 'Liquid Glass', d: 'Frosted glass over a live sky. Can be resource-intensive.' },
    { id: 'flat', name: 'Flat', d: 'Solid dark surfaces, crisp color, no blur.' },
    { id: 'flat-light', name: 'Flat Light', d: 'Crisp light surfaces, clean borders, no blur.' },
    { id: 'paper', name: 'Paper', d: 'Warm planner paper with ink-like type.' },
    { id: 'terminal', name: 'Ship Terminal', d: 'Green phosphor on black, 1979 ship-computer vibe.' },
    { id: 'pipboy', name: 'Wasteland', d: 'Amber CRT wrist-computer with bracketed buttons.' },
    { id: 'freighter', name: 'Freighter', d: 'Worn beige panels, red frames and safety-sign icons.' },
    { id: 'contrast', name: 'High Contrast', d: 'Black, white and yellow. Easiest to read.' },
  ],
  meta: { glass: '#0d1030', flat: '#11151d', 'flat-light': '#f1f4f9', paper: '#eae1cc', terminal: '#010703', pipboy: '#0b0700', contrast: '#000000', freighter: '#9fa19e' },
  cur: document.documentElement.dataset.theme || 'glass',
  sun: { rise: 420, set: 1140, source: 'fallback' }, // 7:00 AM / 7:00 PM fallback
  cfg: { auto: false, day: 'flat-light', night: 'flat', manual: 'glass' },
  _autoTimer: 0,
  valid(t) { return this.list.some(x => x.id === t) ? t : 'glass'; },
  isDay(now = new Date()) {
    const m = now.getHours() * 60 + now.getMinutes();
    return m >= this.sun.rise && m < this.sun.set;
  },
  resolved(now = new Date()) {
    if (this.cfg.auto) return this.valid(this.isDay(now) ? this.cfg.day : this.cfg.night);
    return this.valid(this.cfg.manual || this.cur);
  },
  fmtMin(m) {
    const h24 = Math.floor(m / 60) % 24, mm = String(m % 60).padStart(2, '0');
    if (window.S && S.settings && S.settings.clock24) return `${String(h24).padStart(2, '0')}:${mm}`;
    const ap = h24 >= 12 ? 'PM' : 'AM', h12 = h24 % 12 || 12;
    return `${h12}:${mm} ${ap}`;
  },
  weather(w) {
    let rise = 420, set = 1140, source = 'fallback';
    try {
      if (w && w.daily && w.daily.sunrise && w.daily.sunset) {
        const today = (w.daily.time || []).indexOf(w.current?.time?.slice(0, 10));
        const i = today >= 0 ? today : 0;
        const tm = s => { const d = new Date(s); return isNaN(d) ? null : d.getHours() * 60 + d.getMinutes(); };
        const r = tm(w.daily.sunrise[i]), s = tm(w.daily.sunset[i]);
        if (r != null && s != null && s > r) { rise = r; set = s; source = 'weather'; }
      }
    } catch (e) {}
    this.sun = { rise, set, source };
    try { localStorage.setItem('hubSun', JSON.stringify({ rise, set })); } catch (e) {}
    if (this.cfg.auto) this.apply(this.resolved());
    this.syncAutoOpts();
  },
  syncFromSettings(settings) {
    const s = settings || {};
    this.cfg = {
      auto: !!s.ui_theme_auto,
      day: this.valid(s.ui_theme_day || 'flat-light'),
      night: this.valid(s.ui_theme_night || 'flat'),
      manual: this.valid(s.ui_theme || this.cur),
    };
    try { localStorage.setItem('hubThemeAuto', JSON.stringify({ auto: this.cfg.auto, day: this.cfg.day, night: this.cfg.night })); } catch (e) {}
    this._syncAutoTimer();
    this.apply(this.resolved());
    this.syncAutoOpts();
  },
  _syncAutoTimer() {
    if (this.cfg.auto && !this._autoTimer) {
      this._autoTimer = setInterval(() => {
        if (!this.cfg.auto) return;
        const want = this.resolved();
        if (want !== this.cur) this.apply(want);
      }, 60000);
    } else if (!this.cfg.auto && this._autoTimer) {
      clearInterval(this._autoTimer); this._autoTimer = 0;
    }
  },
  apply(t) {
    t = this.valid(t); const r = document.documentElement, was = this.cur; this.cur = t;
    if (t === 'glass' && was !== 'glass') { r.style.setProperty('--fade', '0s'); requestAnimationFrame(() => requestAnimationFrame(() => r.style.setProperty('--fade', '45s'))); }
    r.dataset.theme = t;
    const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.setAttribute('content', this.meta[t]);
    try { localStorage.setItem('hubTheme', t); } catch (e) {}
    if (t !== was && typeof renderRail === 'function' && document.getElementById('rail')) { renderRail(); if (window.Ring) Ring.paint(); if (window.Timers) { Timers.pill(); $('#tmAlarm') && ($('#tmAlarm').dataset.k = ''); Timers.paintAlarm(); } } // v=53: Freighter icons swap
    const animOn = !(window.S && S.settings && S.settings.theme_anim === false);
    if (window.Theme && Theme.sync) Theme.sync(animOn);
    if (window.Precip) Precip.enable(animOn);  // precip only runs in glass
    $$('.thopt').forEach(b => b.classList.toggle('on', b.dataset.th === this.cur));
    this.syncGlassOpts();
  },
  syncGlassOpts() {
    const box = $('#thGlassOpts'); if (!box) return;
    const isG = this.cur === 'glass';
    box.classList.toggle('dimmed', !isG);
    const note = $('#thGlassNote');
    if (note) note.textContent = isG
      ? 'Live rain, snow, clouds, and lightning in the background (Liquid Glass only).'
      : 'Only used by Liquid Glass — completely stopped on other themes to save CPU/GPU.';
  },
  syncAutoOpts() {
    const box = $('#thAutoOpts'); if (!box) return;
    $$('#thAutoSeg button', box).forEach(b => b.classList.toggle('on', (b.dataset.v === 'true') === this.cfg.auto));
    const pair = $('#thAutoPair'); if (pair) pair.classList.toggle('dimmed', !this.cfg.auto);
    const note = $('#thAutoNote');
    if (note) {
      const sch = this.sun.source === 'weather'
        ? `Sunrise ${this.fmtMin(this.sun.rise)} · Sunset ${this.fmtMin(this.sun.set)} (from local weather).`
        : `Default 7:00 AM / 7:00 PM — set a location in Settings → Weather to use local sunrise and sunset.`;
      note.textContent = this.cfg.auto ? `Active · ${sch}` : sch;
    }
  },
  async set(t) {
    const prev = this.cur, prevCfg = { ...this.cfg };
    const patch = { ui_theme: this.valid(t) };
    if (this.cfg.auto) patch.ui_theme_auto = false;
    this.cfg.manual = patch.ui_theme; this.cfg.auto = false; this._syncAutoTimer();
    this.apply(patch.ui_theme); this.syncAutoOpts();
    try {
      S.settings = await PUT('/api/settings', patch);
      this.syncFromSettings(S.settings);
      if (prevCfg.auto) toast('Auto sunrise/sunset theme turned off');
    } catch (x) {
      this.cfg = prevCfg; this._syncAutoTimer(); this.apply(prev); this.syncAutoOpts(); fail(x);
    }
  },
  async setAuto(patch) {
    const prevCfg = { ...this.cfg }, prev = this.cur;
    try {
      S.settings = await PUT('/api/settings', patch);
      this.syncFromSettings(S.settings);
      toast('Saved');
    } catch (x) {
      this.cfg = prevCfg; this._syncAutoTimer(); this.apply(prev); this.syncAutoOpts(); fail(x);
    }
  },
  card() {
    const host = $('.settings'); if (!host || $('#thCard')) return;
    if (window.S && S.settings) {
      this.cfg = {
        auto: !!S.settings.ui_theme_auto,
        day: this.valid(S.settings.ui_theme_day || 'flat-light'),
        night: this.valid(S.settings.ui_theme_night || 'flat'),
        manual: this.valid(S.settings.ui_theme || this.cur),
      };
    }
    const animOn = !(window.S && S.settings && S.settings.theme_anim === false);
    const opts = sel => this.list.map(t => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    const c = document.createElement('div'); c.className = 'card'; c.id = 'thCard';
    c.innerHTML = `<h3>Theme</h3><p class="muted" style="margin-top:0">Pick the look for the whole hub. Changes instantly.</p><div class="thgrid">${this.list.map(t => `
      <button class="thopt ${t.id === this.cur ? 'on' : ''}" data-th="${t.id}"><div class="thsw" data-t="${t.id}"><i class="r"></i><div class="p"><i class="l"></i><i class="l s"></i><i class="a"></i></div></div><b>${esc(t.name)}</b><span>${esc(t.d)}</span></button>`).join('')}</div>
      <div class="th-auto-opts" id="thAutoOpts">
        <div class="field" style="margin:0"><label>Auto switch at sunrise &amp; sunset</label>
          <div class="seg" id="thAutoSeg"><button type="button" data-v="false" class="${!this.cfg.auto ? 'on' : ''}">Off</button><button type="button" data-v="true" class="${this.cfg.auto ? 'on' : ''}">On</button></div>
        </div>
        <div class="row th-auto-pair ${!this.cfg.auto ? 'dimmed' : ''}" id="thAutoPair">
          <div class="field" style="margin:0"><label>Day theme</label><select class="inp" id="thDaySel">${opts(this.cfg.day)}</select></div>
          <div class="field" style="margin:0"><label>Night theme</label><select class="inp" id="thNightSel">${opts(this.cfg.night)}</select></div>
        </div>
        <p class="faint" id="thAutoNote" style="margin:.375rem 0 0"></p>
      </div>
      <div class="th-glass-opts" id="thGlassOpts">
        <div class="field" style="margin:0"><label>Liquid Glass · Weather effects</label>
          <div class="seg" id="wxFxSeg"><button type="button" data-v="true" class="${animOn ? 'on' : ''}">On</button><button type="button" data-v="false" class="${!animOn ? 'on' : ''}">Off</button></div>
          <p class="faint" id="thGlassNote" style="margin:.375rem 0 0"></p>
        </div>
      </div>`;
    host.prepend(c);
    $$('.thopt', c).forEach(b => b.onclick = () => { if (b.dataset.th !== this.cur || this.cfg.auto) this.set(b.dataset.th); });
    $$('#thAutoSeg button', c).forEach(b => b.onclick = () => this.setAuto({ ui_theme_auto: b.dataset.v === 'true' }));
    $('#thDaySel', c).onchange = e => this.setAuto({ ui_theme_day: e.target.value });
    $('#thNightSel', c).onchange = e => this.setAuto({ ui_theme_night: e.target.value });
    $$('#wxFxSeg button', c).forEach(b => b.onclick = async () => {
      const on = b.dataset.v === 'true';
      $$('#wxFxSeg button', c).forEach(x => x.classList.toggle('on', x === b));
      try {
        S.settings = await PUT('/api/settings', { theme_anim: on });
        if (window.Theme && Theme.sync) Theme.sync(on); else if (window.Theme) Theme.setAnim(on);
        if (window.Precip) Precip.enable(on);
        toast('Saved');
      } catch (x) { fail(x); }
    });
    this.syncAutoOpts();
    this.syncGlassOpts();
  },
  // another screen (or an import) changed it: follow within a minute
  async poll() {
    try {
      const r = await GET('/api/ui-theme');
      const next = { ui_theme: r.theme, ui_theme_auto: !!r.auto, ui_theme_day: r.day || 'flat-light', ui_theme_night: r.night || 'flat' };
      if (S.settings) Object.assign(S.settings, next);
      const changed = next.ui_theme_auto !== this.cfg.auto || next.ui_theme_day !== this.cfg.day || next.ui_theme_night !== this.cfg.night || next.ui_theme !== this.cfg.manual;
      if (changed) this.syncFromSettings(next);
      else if (this.cfg.auto) { const want = this.resolved(); if (want !== this.cur) this.apply(want); }
    } catch (e) {}
  },
};
(() => { const pe = Precip.enable; Precip.enable = function (on) { return pe.call(Precip, on !== false && UITheme.cur === 'glass'); }; })();
(() => { const sr = Settings.render; Settings.render = async function () { await sr.apply(Settings, arguments); if (S.tab === 'settings') UITheme.card(); }; })();
window.UITheme = UITheme; // exposed for diagnostics/tests
/* v=44: settings categories, after every injected card */ (() => { const sr = Settings.render; Settings.render = async function () { await sr.apply(Settings, arguments); if (S.tab === "settings") Settings.paint(); }; })();
