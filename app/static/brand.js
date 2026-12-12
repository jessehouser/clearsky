/* Clearsky branding (v=47): Sunrise mark, wordmark, About card, faint rail mark. v=65: About links to the source (AGPL section 13). */
var Brand = {
  name: 'Clearsky',
  markSvg: "<path class=\"bm-sun\" d=\"M18 42a14 14 0 0 1 28 0z\"/><rect class=\"bm-ink\" x=\"7\" y=\"46.5\" width=\"50\" height=\"5.5\" rx=\"2.75\"/><g class=\"bm-sunst\" fill=\"none\" stroke-width=\"5\" stroke-linecap=\"round\"><path d=\"M32 14.5V21\"/><path d=\"M12.6 22.6l4.6 4.6\"/><path d=\"M51.4 22.6l-4.6 4.6\"/></g>",
  version() { const s = document.querySelector('script[src*="app.js"]'); const m = s && /[?&]v=(\d+)/.exec(s.getAttribute('src') || ''); return m ? m[1] : ''; },
  mark() { return `<svg class="bmk" viewBox="0 0 64 64" aria-hidden="true">${Brand.markSvg}</svg>`; },
  icon() { return Brand.mark(); },
  rail() { return `<div class="brandmark" aria-hidden="true">${Brand.mark()}</div>`; },
  inject() {
    const host = document.querySelector('.settings'); if (!host || document.querySelector('#abCard')) return;
    const c = document.createElement('div'); c.className = 'card'; c.id = 'abCard';
    c.innerHTML = `<h3>About</h3><div class="abrow"><span class="abmark">${Brand.mark()}</span><div class="abtxt"><b class="abword">Clearsky</b><span class="muted">Hub · version ${Brand.version()}</span></div></div>
      <p class="muted abnote">A self-hosted family calendar and home dashboard.</p>
      <p class="abnote absrcrow"><a class="absrc" href="https://github.com/jessehouser/clearsky" target="_blank" rel="noopener noreferrer">Source</a><span class="muted"> · AGPL-3.0-or-later</span></p>`;
    host.appendChild(c);
  },
};
