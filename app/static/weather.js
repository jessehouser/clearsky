'use strict';
/* ================= WEATHER: NEXRAD composite radar + NWS warning polygons (Leaflet, vendored) ================= */
const WX_COLORS = { // standard NWS hazard colors
  'Tornado Warning': '#FF0000', 'Severe Thunderstorm Warning': '#FFA500', 'Flash Flood Warning': '#8B0000', 'Flood Warning': '#00FF00',
  'Flood Advisory': '#00FF7F', 'Special Marine Warning': '#FFA500', 'Tornado Watch': '#FFFF00', 'Severe Thunderstorm Watch': '#DB7093',
  'Flash Flood Watch': '#2E8B57', 'Flood Watch': '#2E8B57', 'Winter Storm Warning': '#FF69B4', 'Winter Storm Watch': '#4682B4',
  'Winter Weather Advisory': '#7B68EE', 'Blizzard Warning': '#FF4500', 'Ice Storm Warning': '#8B008B', 'Lake Effect Snow Warning': '#008B8B',
  'High Wind Warning': '#DAA520', 'Wind Advisory': '#D2B48C', 'Extreme Wind Warning': '#FF8C00', 'Red Flag Warning': '#FF1493',
  'Dust Storm Warning': '#FFE4C4', 'Hurricane Warning': '#DC143C', 'Tropical Storm Warning': '#B22222', 'Storm Surge Warning': '#B524F7',
  'Special Weather Statement': '#FFE4B5', 'Dense Fog Advisory': '#708090', 'Freeze Warning': '#483D8B', 'Frost Advisory': '#6495ED',
  'Heat Advisory': '#FF7F50', 'Excessive Heat Warning': '#C71585', 'Small Craft Advisory': '#D8BFD8', 'Gale Warning': '#DDA0DD',
};
const WI = {'usa': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M2.5 6l5.5-.2V4.8l7.4.2 1.8 1.8 2.8-.3-.3 3.4-1.2 3.2-2 2-.8 3.8-2.3 1.2-1.3-3.2-4.8.2-1.6 2.6L3.6 15 2.5 6z"/></svg>', 'pin': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.6"/></svg>', 'play': '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>', 'pause': '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4.2" height="14" rx="1.2"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2"/></svg>', 'warn': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5L2.8 19.5h18.4L12 3.5z"/><path d="M12 10v4.5M12 17.2v.1"/></svg>'};
const wxColor = ev => WX_COLORS[ev] || '#9fb0d0';
const wxRank = ev => /Tornado Warning|Extreme Wind|Hurricane Warning/.test(ev) ? 5 : /Warning/.test(ev) ? 4 : /Watch/.test(ev) ? 2 : /Advisory/.test(ev) ? 1 : 3;
const wxCT = (d, o) => new Date(d).toLocaleString('en-US', { timeZone: CFG.tz || undefined, ...(o || { hour: 'numeric', minute: '2-digit' }) });
const wxTZL = () => { try { const p = new Intl.DateTimeFormat('en-US', { timeZone: CFG.tz || undefined, timeZoneName: 'shortGeneric' }).formatToParts(new Date()).find(x => x.type === 'timeZoneName'); return p ? p.value : ''; } catch (e) { return ''; } }; // 'CT' for America/Chicago
const RADAR_TILE = '/api/weather/radar/tile/'; // v=43: radar tiles come from the hub's cache (NEXRAD via Iowa Environmental Mesonet); basemap stays upstream OSM
const RADAR_STOPS = [['#04e9e7', 5], ['#019ff4', 10], ['#0300f4', 15], ['#02fd02', 20], ['#01c501', 25], ['#008e00', 30], ['#fdf802', 35], ['#e5bc00', 40], ['#fd9500', 45], ['#fd0000', 50], ['#d40000', 55], ['#bc0000', 60], ['#f800fd', 65], ['#9854c6', 70]];

const Wx = {
  map: null, radar: null, alerts: null, frames: [], loop: { on: false, i: 0, t: null }, timers: [], legendOpen: null,
  radarAt: 0, alertAt: 0, data: null, showWarn: true, err: '', rd: null, radarTs: 0, rdAt: 0,
  located() { const w = (S.settings && S.settings.weather) || {}; return w.lat != null && w.lon != null; },
  home() { const w = (S.settings && S.settings.weather) || {}; return this.located() ? [w.lat, w.lon] : [39.5, -98.35]; },  // no location set: centre of the USA
  render() {
    $('#main').innerHTML = `<section class="view wxview"><div class="wxwrap glass"><div id="wxmap"></div>
      <div class="wxbtns"><button class="wxb" data-wxm="home">${WI.usa}<span>USA</span></button><button class="wxb" data-wxm="local">${WI.pin}<span>Local</span></button><button class="wxb" data-wxm="play">${WI.play}<span>Loop</span></button><button class="wxb on" data-wxm="warn">${WI.warn}<span>Warnings</span></button></div>
      <div class="wxstat" id="wxStat">Loading…</div><div class="wxloop hidden" id="wxLoopT"></div>
      <div class="wxleg" id="wxLeg"></div>${this.located() ? '' : '<button class="wxstat wxnote" id="wxNote">Set your location in Settings → Weather</button>'}</div></section>`;
    S.cleanup = () => Wx.destroy();
    if (typeof L === 'undefined') { $('#wxStat').textContent = 'Map library failed to load'; return; }
    const m = this.map = L.map('wxmap', { zoomControl: true, preferCanvas: true, minZoom: 3, maxZoom: 10, zoomSnap: 0.25, zoomDelta: 1, worldCopyJump: false, attributionControl: true, tap: true, inertia: true });
    m.attributionControl.setPrefix(false);
    m.createPane('wxbase').style.zIndex = 200; // OSM tiles, darkened with a CSS filter (CARTO's free dark tiles now need an API key)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { pane: 'wxbase', maxZoom: 10, maxNativeZoom: 10, attribution: '© OpenStreetMap contributors · NEXRAD: Iowa Environmental Mesonet · Alerts: NWS' }).addTo(m);
    m.createPane('wxradar').style.zIndex = 250; m.createPane('wxalerts').style.zIndex = 450; m.createPane('wxhome').style.zIndex = 460;
    this.home1();
    const h = this.home(); L.circleMarker(h, { pane: 'wxhome', radius: 8, color: '#fff', weight: 3, fillColor: '#6e78ff', fillOpacity: 1 }).addTo(m);
    this.alerts = L.layerGroup().addTo(m);
    this.loadRadar(); this.loadAlerts();
    this.timers.push(setInterval(() => this.tick(), 20000));
    this._vis = () => { if (!document.hidden) this.tick(true); }; document.addEventListener('visibilitychange', this._vis);
    $$('[data-wxm]').forEach(b => b.onclick = () => this.act(b.dataset.wxm, b));
    const wn = $('#wxNote'); if (wn) wn.onclick = () => { Settings.cat = 'weather'; go('settings'); };  // v=68: no location yet
    this.legend();
    setTimeout(() => m.invalidateSize(), 80);
  },
  home1() { this.map.fitBounds([[24.3, -125], [49.8, -66.5]], { padding: [6, 6] }); },
  act(a, b) {
    if (a === 'home') this.home1();
    else if (a === 'local') this.map.flyTo(this.home(), 8, { duration: .6 });
    else if (a === 'play') this.toggleLoop(b);
    else if (a === 'warn') { this.showWarn = !this.showWarn; b.classList.toggle('on', this.showWarn); if (this.showWarn) this.alerts.addTo(this.map); else this.map.removeLayer(this.alerts); }
  },
  tick(force) { // refresh only while this tab is showing and visible
    if (document.hidden || S.tab !== 'weather' || !this.map) return;
    const now = Date.now();
    if (force || now - this.radarAt > 2 * 60000) { if (!this.loop.on) this.loadRadar(); else this.radarAt = now; }
    if (force || now - this.alertAt > 60000) this.loadAlerts();
  },
  layerFor(ts) { return L.tileLayer(`${RADAR_TILE}${ts}/{z}/{x}/{y}.png`, { pane: 'wxradar', opacity: 0.7, maxNativeZoom: 9, maxZoom: 10, tileSize: 256, crossOrigin: false, keepBuffer: 2 }); },
  async radarList() { // frame list from the hub (newest last); on error keep what we had
    try { this.rd = await GET('/api/weather/radar'); this.rdAt = Date.now(); this.rdErr = ''; } catch (e) { this.rdErr = 'Radar unavailable'; }
    return (this.rd && this.rd.frames) || [];
  },
  async loadRadar() {
    const fr = await this.radarList(); this.radarAt = Date.now();
    if (!this.map || S.tab !== 'weather') return;
    const last = fr[fr.length - 1];
    if (last && last.ts !== this.radarTs) { // new frame: swap the layer once its tiles are in
      const old = this.radar, nl = this.layerFor(last.ts); this.radarTs = last.ts;
      if (this.loop.on) nl.setOpacity(0);
      nl.once('load', () => { if (old && this.map) this.map.removeLayer(old); });
      nl.addTo(this.map); this.radar = nl;
    }
    this.stat();
  },
  async loadAlerts() {
    this.alertAt = Date.now();
    try { this.data = await GET('/api/weather/alerts'); this.err = ''; } catch (e) { this.err = 'Warnings unavailable'; }
    if (S.tab !== 'weather' || !this.map) return;
    this.drawAlerts(); this.stat(); this.legend();
  },
  drawAlerts() {
    this.alerts.clearLayers();
    const fs = ((this.data && this.data.features) || []).slice().sort((a, b) => wxRank(a.properties.event || '') - wxRank(b.properties.event || ''));
    L.geoJSON({ type: 'FeatureCollection', features: fs }, {
      pane: 'wxalerts',
      style: f => { const ev = f.properties.event || '', c = wxColor(ev), watch = /Watch/.test(ev), adv = /Advisory|Statement/.test(ev); return { color: c, weight: watch ? 2 : 3, dashArray: watch ? '6 6' : null, fillColor: c, fillOpacity: watch ? 0.08 : adv ? 0.14 : 0.3, opacity: 0.95 }; },
      onEachFeature: (f, ly) => {
        const p = f.properties;
        ly.bindPopup(`<div class="wxpop"><b style="color:${wxColor(p.event)}">${esc(p.event || 'Alert')}</b><div>${esc(p.area || '')}</div>${p.expires ? `<div class="muted">Expires ${esc(wxCT(p.expires, { weekday: 'short', hour: 'numeric', minute: '2-digit' }))} CT</div>` : ''}${p.headline ? `<div class="wxhl">${esc(p.headline)}</div>` : ''}</div>`, { maxWidth: 320, autoPanPadding: [20, 20] });
      },
    }).addTo(this.alerts);
  },
  stat() {
    const el = $('#wxStat'); if (!el) return;
    const n = this.data ? this.data.features.length : 0;
    const rd = this.rd, newest = rd && rd.updated ? rd.updated * 1000 : 0, stale = !rd || rd.stale || (this.data && this.data.stale);
    const asof = newest ? wxCT(newest) : '—';
    el.innerHTML = `<b>Radar</b> ${esc(asof)}${wxTZL() ? ' ' + wxTZL() : ''} · <b>${n}</b> warning polygon${n === 1 ? '' : 's'}${stale ? ` · <span class="err" title="Upstream (NWS / Iowa Mesonet) unreachable; showing the last data the hub saved">stale</span>` : ''}${this.err || this.rdErr ? ` · <span class="err">${esc(this.err || this.rdErr)}</span>` : ''}`;
  },
  legend() {
    const el = $('#wxLeg'); if (!el) return;
    if (this.legendOpen == null) this.legendOpen = window.innerHeight >= 700;
    const grad = 'linear-gradient(90deg,' + RADAR_STOPS.map(([c], i) => `${c} ${Math.round(i / (RADAR_STOPS.length - 1) * 100)}%`).join(',') + ')';
    const cnt = {}; ((this.data && this.data.features) || []).forEach(f => { const e = f.properties.event || 'Alert'; cnt[e] = (cnt[e] || 0) + 1; });
    const rows = Object.entries(cnt).sort((a, b) => wxRank(b[0]) - wxRank(a[0]) || b[1] - a[1]);
    el.innerHTML = `<button class="wxlh" data-wxl>Legend ${this.legendOpen ? '▾' : '▸'}</button>${this.legendOpen ? `<div class="wxlb"><div class="wxlt">Radar reflectivity (dBZ)</div><div class="wxbar" style="background:${grad}"></div><div class="wxticks"><span>5</span><span>20</span><span>35</span><span>50</span><span>65+</span></div>
      <div class="wxlt" style="margin-top:.5rem">Warnings &amp; watches</div>${rows.length ? rows.slice(0, 7).map(([e, n]) => `<div class="wxrow"><i style="background:${wxColor(e)}"></i><span>${esc(e)}</span><b>${n}</b></div>`).join('') + (rows.length > 7 ? `<div class="muted">+${rows.length - 7} more types</div>` : '') : '<div class="muted">None with map areas right now</div>'}</div>` : ''}`;
    $('[data-wxl]', el).onclick = () => { this.legendOpen = !this.legendOpen; this.legend(); };
  },
  async toggleLoop(btn) {
    const lp = this.loop;
    if (lp.on) return this.stopLoop(btn);
    lp.on = true; btn.innerHTML = WI.pause + '<span>Stop</span>'; btn.classList.add('on');
    const fr = await this.radarList(); if (!lp.on || !this.map) return;
    if (!fr.length) { this.stopLoop(btn); this.rdErr = 'No radar frames yet'; this.stat(); return; }
    const nowS = (this.rd.now || Date.now() / 1000) + (Date.now() - this.rdAt) / 1000;
    this.frames = fr.map(f => { const ly = this.layerFor(f.ts); ly.setOpacity(0); ly.addTo(this.map); return { ly, ts: f.ts, off: -Math.round((nowS - f.ts) / 300) * 5 }; }); // minutes before now, in 5s
    if (this.radar) this.radar.setOpacity(0);
    lp.i = 0; $('#wxLoopT').classList.remove('hidden');
    const step = () => {
      if (!lp.on) return;
      this.frames.forEach((f, i) => f.ly.setOpacity(i === lp.i ? 0.7 : 0));
      const f = this.frames[lp.i]; $('#wxLoopT').textContent = f.off >= -5 && lp.i === this.frames.length - 1 ? (this.rd.stale ? `${wxCT(f.ts * 1000)}${wxTZL() ? ' ' + wxTZL() : ''}` : 'Now') : `${-f.off} min ago`;
      lp.i = (lp.i + 1) % this.frames.length; lp.t = setTimeout(step, lp.i === 0 ? 1400 : 550);
    };
    setTimeout(step, 1200); // let tiles start loading
  },
  stopLoop(btn) {
    const lp = this.loop; lp.on = false; clearTimeout(lp.t);
    (this.frames || []).forEach(f => { try { this.map.removeLayer(f.ly); } catch (e) {} }); this.frames = [];
    if (this.radar) this.radar.setOpacity(0.7);
    const b = btn || $('[data-wxm=play]'); if (b) { b.innerHTML = WI.play + '<span>Loop</span>'; b.classList.remove('on'); }
    const t = $('#wxLoopT'); if (t) t.classList.add('hidden');
    this.loadRadar();
  },
  destroy() {
    this.loop.on = false; clearTimeout(this.loop.t); this.timers.splice(0).forEach(clearInterval);
    if (this._vis) document.removeEventListener('visibilitychange', this._vis); this._vis = null;
    if (this.map) { try { this.map.remove(); } catch (e) {} this.map = null; } this.frames = []; this.radar = null;
  },
};
window.Wx = Wx;
