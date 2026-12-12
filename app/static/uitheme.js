/* Design-language themes (v=39). Sets <html data-theme>; styles live in themes.css. 'glass' (Liquid Glass) is the default and
   is exactly the original look. Saved server-side as settings.ui_theme (so it's in Backup & restore) and cached in localStorage
   so the inline <head> script paints the right theme before CSS loads. */
const UITheme = {
  list: [
    { id: 'glass', name: 'Liquid Glass', d: 'Frosted glass over a live sky. The default.' },
    { id: 'flat', name: 'Flat', d: 'Solid surfaces, crisp color, no blur.' },
    { id: 'paper', name: 'Paper', d: 'Warm planner paper with ink-like type.' },
    { id: 'terminal', name: 'Ship Terminal', d: 'Green phosphor on black, 1979 ship-computer vibe.' },
    { id: 'pipboy', name: 'Wasteland', d: 'Amber CRT wrist-computer with bracketed buttons.' },
    { id: 'freighter', name: 'Freighter', d: 'Worn beige panels, red frames and safety-sign icons.' },
    { id: 'contrast', name: 'High Contrast', d: 'Black, white and yellow. Easiest to read.' },
  ],
  meta: { glass: '#0d1030', flat: '#11151d', paper: '#eae1cc', terminal: '#010703', pipboy: '#0b0700', contrast: '#000000', freighter: '#9fa19e' },
  cur: document.documentElement.dataset.theme || 'glass',
  valid(t) { return this.list.some(x => x.id === t) ? t : 'glass'; },
  apply(t) {
    t = this.valid(t); const r = document.documentElement, was = this.cur; this.cur = t;
    if (t === 'glass' && was !== 'glass') { r.style.setProperty('--fade', '0s'); requestAnimationFrame(() => requestAnimationFrame(() => r.style.setProperty('--fade', '45s'))); }
    r.dataset.theme = t;
    const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.setAttribute('content', this.meta[t]);
    try { localStorage.setItem('hubTheme', t); } catch (e) {}
    if (t !== was && typeof renderRail === 'function' && document.getElementById('rail')) { renderRail(); if (window.Ring) Ring.paint(); if (window.Timers) { Timers.pill(); $('#tmAlarm') && ($('#tmAlarm').dataset.k = ''); Timers.paintAlarm(); } } // v=53: Freighter icons swap
    if (window.S && S.settings) Precip.enable(S.settings.theme_anim !== false);  // precip only renders in glass (see wrapper below)
  },
  async set(t) {
    const prev = this.cur; this.apply(t); $$('.thopt').forEach(b => b.classList.toggle('on', b.dataset.th === this.cur));
    try { S.settings = await PUT('/api/settings', { ui_theme: this.cur }); } catch (x) { this.apply(prev); $$('.thopt').forEach(b => b.classList.toggle('on', b.dataset.th === prev)); fail(x); }
  },
  card() {
    const host = $('.settings'); if (!host || $('#thCard')) return;
    const c = document.createElement('div'); c.className = 'card'; c.id = 'thCard';
    c.innerHTML = `<h3>Theme</h3><p class="muted" style="margin-top:0">Pick the look for the whole hub. Changes instantly.</p><div class="thgrid">${this.list.map(t => `
      <button class="thopt ${t.id === this.cur ? 'on' : ''}" data-th="${t.id}"><div class="thsw" data-t="${t.id}"><i class="r"></i><div class="p"><i class="l"></i><i class="l s"></i><i class="a"></i></div></div><b>${esc(t.name)}</b><span>${esc(t.d)}</span></button>`).join('')}</div>`;
    host.prepend(c);
    $$('.thopt', c).forEach(b => b.onclick = () => { if (b.dataset.th !== this.cur) this.set(b.dataset.th); });
  },
  // another screen (or an import) changed it: follow within a minute
  async poll() { try { const r = await GET('/api/ui-theme'); if (r.theme !== this.cur) { this.apply(r.theme); if (S.settings) S.settings.ui_theme = r.theme; } } catch (e) {} },
};
(() => { const pe = Precip.enable; Precip.enable = function (on) { return pe.call(Precip, on !== false && UITheme.cur === 'glass'); }; })();
(() => { const sr = Settings.render; Settings.render = async function () { await sr.apply(Settings, arguments); if (S.tab === 'settings') UITheme.card(); }; })();
window.UITheme = UITheme; // exposed for diagnostics/tests
/* v=44: settings categories, after every injected card */ (() => { const sr = Settings.render; Settings.render = async function () { await sr.apply(Settings, arguments); if (S.tab === "settings") Settings.paint(); }; })();
