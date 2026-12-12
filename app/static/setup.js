/* First-run setup wizard (v=63). Runs only when the server says setup is needed (a brand-new database); every existing
   install is marked complete by migration 2, so this never appears there. Steps save as you go, so a reload resumes. */
const Setup = {
  st: null, i: 0, tok: '', members: [], v: {}, geo: [], err: '', kbDuring: false, kbAfter: false,
  TITLES: { welcome: 'Welcome', household: 'Your household', time: 'Time and units', weather: 'Weather location', members: 'Who lives here',
    pin: 'Settings PIN', network: 'Who can open it', screens: 'Screens', integrations: 'Where things live', finish: 'All set' },
  hdr() { const h = {}; if (this.tok) h['X-Setup-Token'] = this.tok; if (S.pin) h['X-Hub-Pin'] = S.pin; return h; },
  async call(method, url, body) {
    const r = await fetch(url, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, this.hdr()), body: body === undefined ? undefined : JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.detail || j.error || ('Error ' + r.status)); e.status = r.status; throw e; }
    return j;
  },
  /* v=66 keyboard switches (step 1). During setup: off unless switched on (kept for this tab only). After setup: the device's own
     on-screen keyboard preference, the same one Settings -> Appearance edits (localStorage 'hubOsk'), defaulting to on only for a
     device whose every pointer is coarse. A capability query, not device detection. */
  touchOnly() { try { return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; } catch (e) { return false; } },
  kbInit() {
    try { this.kbDuring = sessionStorage.getItem('hubSetupKb') === 'on'; } catch (e) {}
    let pref = null; try { pref = localStorage.getItem('hubOsk'); } catch (e) {}
    this.kbAfter = pref ? pref === 'on' : this.touchOnly();
    if (!pref) { try { localStorage.setItem('hubOsk', this.kbAfter ? 'on' : 'off'); } catch (e) {} }
  },
  kbSwitches() {
    const row = (k, on, t, d) => `<button type="button" class="sswitch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-kb="${k}"><span><b>${t}</b><i>${d}</i></span><em aria-hidden="true"></em></button>`;
    return `<div class="skb">${row('during', this.kbDuring, 'Use on-screen keyboard during setup', 'Off: type with this device’s own keyboard.')}
      ${row('after', this.kbAfter, 'Use on-screen keyboard after setup', 'Saved for this device. Change it any time in Settings → Appearance.')}</div>`;
  },
  async start() {
    document.body.classList.add('setupmode'); this.kbInit();
    this.tok = new URLSearchParams(location.search).get('token') || sessionStorage.getItem('hubSetupTok') || '';
    this.st = await GET('/api/setup/status'); this.v = this.st.values;
    if (!this.st.needed) { location.replace('/'); return; }
    this.members = await GET('/api/members');
    const done = (this.st.progress.done || []), steps = this.st.steps;
    this.i = Math.min(steps.length - 1, Math.max(0, steps.indexOf(this.st.progress.step) + (this.st.progress.step ? 1 : 0)));
    if (this.tok && !(await POST('/api/setup/token', { token: this.tok })).ok) { this.tok = ''; sessionStorage.removeItem('hubSetupTok'); }
    if (!this.tok && !done.length) this.i = 0;
    if (!this.v.weather.lat && !this.v.weather.name) this.v.weather = Object.assign({}, this.v.weather);
    const tzb = Intl.DateTimeFormat().resolvedOptions().timeZone; if (!this.v.timezone_locked && this.v.timezone === 'UTC' && tzb) this.v.timezone = tzb;
    if (!done.includes('screens')) { const def = this.v.registry.map(r => r[0]); this.v.tabs = { order: def, hidden: ['cameras', 'music'] }; }
    this.paint();
  },
  step() { return this.st.steps[this.i]; },
  dots() { return `<div class="sdots">${this.st.steps.map((s, k) => `<span class="${k < this.i ? 'done' : k === this.i ? 'on' : ''}"></span>`).join('')}</div>`; },
  body() {
    const v = this.v, s = this.step();
    if (s === 'welcome') return `<div class="slogo">${window.Brand ? Brand.mark() : ''}</div><p class="slead">Let's set up ${esc(APP_NAME())} for your home. It takes about two minutes, and you can change everything later in Settings.</p>
      ${this.tok ? '<p class="muted">Setup token accepted.</p>' : `<div class="field"><label>Setup token</label><input id="sTok" class="inp" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="From the install output or server log"></div>
      <p class="muted sm">Docker: <code>docker logs clearsky</code>. Installed service: <code>journalctl -u clearsky</code>. It is also in the <code>setup-token</code> file next to the database.</p>`}`;
    if (s === 'household') return `<div class="field"><label>Household name</label><input id="sName" class="inp" maxlength="60" placeholder="The Smith family" value="${esc(v.household_name)}"></div><p class="muted">Used as the page title on your screens. Optional.</p>`;
    if (s === 'time') {
      const zones = (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [v.timezone]);
      if (!zones.includes(v.timezone)) zones.unshift(v.timezone);
      return `<div class="field"><label>Timezone</label>${v.timezone_locked ? `<p>${esc(v.timezone)} <span class="muted">(set by HUB_TZ on the server)</span></p>` : `<select id="sTz" class="inp">${zones.map(z => `<option ${z === v.timezone ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select>`}</div>
        <div class="field"><label>Temperature</label><div class="seg" data-k="units">${[['fahrenheit', '°F'], ['celsius', '°C']].map(([k, l]) => `<button data-v="${k}" class="${v.weather.units === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="field"><label>Clock</label><div class="seg" data-k="clock24">${[[false, '12-hour'], [true, '24-hour']].map(([k, l]) => `<button data-v="${k}" class="${!!v.clock24 === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="field"><label>Week starts on</label><div class="seg" data-k="week_start">${[[0, 'Sunday'], [1, 'Monday']].map(([k, l]) => `<button data-v="${k}" class="${(v.week_start || 0) === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
    }
    if (s === 'weather') { const w = v.weather;
      return `<div class="field"><label>Search for your town</label><div class="srow"><input id="sGeo" class="inp" placeholder="City or postcode"><button class="btn" id="sGeoGo">Search</button></div></div>
        <div class="sgeo">${this.geo.map((g, k) => `<button class="btn sgeor" data-g="${k}">${esc(g.name)}</button>`).join('')}</div>
        <p>${w.lat != null && w.lat !== '' ? `Selected: <b>${esc(w.name || (w.lat + ', ' + w.lon))}</b>` : '<span class="muted">No location yet. Weather stays off until one is set.</span>'}</p>
        <details><summary class="muted">Enter latitude and longitude</summary><div class="srow"><input id="sLat" class="inp" inputmode="decimal" placeholder="Latitude" value="${w.lat ?? ''}"><input id="sLon" class="inp" inputmode="decimal" placeholder="Longitude" value="${w.lon ?? ''}"></div></details>`; }
    if (s === 'members') return `<div class="smembers">${this.members.map(m => `<div class="smem"><span class="sav" style="background:${esc(m.color)}">${esc(m.emoji || m.name[0] || '')}</span><b>${esc(m.name)}</b><button class="btn sm" data-delm="${m.id}">Remove</button></div>`).join('') || '<p class="muted">Add each person who will have chores or calendar events.</p>'}</div>
      <div class="field"><label>Name</label><div class="srow"><input id="sMem" class="inp" maxlength="40" placeholder="Name"><input id="sEmo" class="inp semo" maxlength="4" placeholder="🙂"></div></div>
      <div class="field"><label>Color</label><div class="swatches">${COLORS.map((c, k) => `<span class="sw ${k === (this.members.length % COLORS.length) ? 'on' : ''}" data-c="${c}" style="background:${c}"></span>`).join('')}</div></div>
      <button class="btn" id="sAddM">Add person</button>`;
    if (s === 'pin') return this.st.pin_set ? '<p>A Settings PIN is set. You can change it later in Settings → Security.</p>'
      : `<p>A PIN keeps Settings (accounts, cameras, this setup) from being changed by anyone at the screen. Optional.</p>
      <div class="srow"><input id="sPin1" class="inp" type="password" inputmode="numeric" maxlength="8" placeholder="4 to 8 digits" autocomplete="new-password"><input id="sPin2" class="inp" type="password" inputmode="numeric" maxlength="8" placeholder="Repeat" autocomplete="new-password"></div>`;
    if (s === 'network') return `<p>Your device: <b>${esc(v.client_ip || 'unknown')}</b></p>
      ${v.netguard_locked ? `<p>Set by HUB_NETGUARD on the server: <b>${esc(v.netguard)}</b></p>` : `<div class="sopts">
      <button class="sopt ${v.netguard !== 'off' ? 'on' : ''}" data-ng="lan"><b>Home network only</b><span>Recommended. Devices outside your home network get a "home network only" page.</span></button>
      <button class="sopt ${v.netguard === 'off' ? 'on' : ''}" data-ng="off"><b>Anyone who can reach it</b><span>Only if something else (a VPN or a proxy with sign-in) already protects it.</span></button></div>`}`;
    if (s === 'screens') { const t = v.tabs, P = { everything: 'Everything', organizer: 'Family organizer', calendar: 'Calendar only', cameras: 'Cameras kiosk' };
      return `<div class="schips">${Object.keys(v.presets).map(k => `<button class="btn sm" data-pre="${k}">${P[k] || k}</button>`).join('')}</div>
        <div class="stabs">${t.order.map(id => { const on = !t.hidden.includes(id), lab = (v.registry.find(r => r[0] === id) || [id, id])[1];
          return `<button class="stab ${on ? 'on' : ''}" data-tab="${id}"><span>${esc(lab)}</span><i>${on ? 'Shown' : 'Hidden'}</i></button>`; }).join('')}</div>
        <p class="muted">Cameras and Music start hidden until you connect them. Settings is always available.</p>`; }
    if (s === 'integrations') return `<div class="sorient"><div class="sologo">${window.Brand ? Brand.mark() : ''}</div><div>
      <p class="slead">Welcome! Nothing else needs connecting right now.</p>
      <p>Whenever you're ready, everything else is set up later in <b>Settings</b>:</p>
      <ul class="slist">
        <li><b>Calendar</b><span>Settings → Calendar &amp; Accounts: Google Calendar, plus iCloud, CalDAV and calendar links.</span></li>
        <li><b>Music</b><span>Settings → Music: Plex, Jellyfin, Home Assistant speakers and Spotify.</span></li>
        <li><b>Cameras</b><span>Settings → Cameras: your camera list and Connect Frigate.</span></li>
        <li><b>Weather</b><span>Settings → Weather: your location and units.</span></li>
        <li><b>Also there</b><span>Appearance, Chores &amp; Rewards, People, Security and Backup &amp; Restore.</span></li>
      </ul>
      <p class="muted sm">Tap Next to continue.</p></div></div>`;
    if (s === 'finish') return `<p class="slead">${esc(APP_NAME())} is ready.</p><p>Back up regularly: Settings → Backup &amp; Restore downloads your data. With Docker, also back up the <code>clearsky-data</code> volume, including <code>secret.key</code> (without it, saved sign-ins must be re-entered).</p>`;
    return '';
  },
  paint() {
    const s = this.step(), last = s === 'finish', first = s === 'welcome', skippable = ['household', 'weather', 'members', 'pin'].includes(s);
    let root = $('#setupRoot'); if (!root) { root = document.createElement('div'); root.id = 'setupRoot'; document.body.appendChild(root); }
    root.innerHTML = `<div class="setup"><div class="setupcard panel glass">${first ? this.kbSwitches() : ''}${this.dots()}<h2>${this.TITLES[s]}</h2><div class="sbody">${this.body()}</div>
      ${this.err ? `<p class="serr">${esc(this.err)}</p>` : ''}
      <div class="sfoot">${first ? '<span></span>' : '<button class="btn" id="sBack">Back</button>'}<span class="sgrow"></span>
      ${skippable ? `<button class="btn" id="sSkip">${s === 'pin' ? 'Skip (no PIN)' : 'Skip'}</button>` : ''}<button class="btn primary" id="sNext">${last ? 'Finish' : first ? 'Start' : 'Next'}</button></div></div></div>`;
    this.wire(root);
  },
  wire(root) {
    const v = this.v, q = s => root.querySelector(s), all = s => [...root.querySelectorAll(s)];
    all('.seg[data-k] button').forEach(b => b.onclick = () => { const k = b.parentNode.dataset.k, val = b.dataset.v;
      if (k === 'units') v.weather.units = val; else if (k === 'clock24') v.clock24 = val === 'true'; else v.week_start = +val; this.keep(); this.paint(); });
    all('[data-kb]').forEach(b => b.onclick = () => { const during = b.dataset.kb === 'during', on = !b.classList.contains('on');
      if (during) { this.kbDuring = on; try { sessionStorage.setItem('hubSetupKb', on ? 'on' : 'off'); } catch (e) {} }
      else { this.kbAfter = on; try { localStorage.setItem('hubOsk', on ? 'on' : 'off'); } catch (e) {} }
      b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); if (during) oskReapply(); });
    all('[data-ng]').forEach(b => b.onclick = () => { v.netguard = b.dataset.ng; this.paint(); });
    all('[data-tab]').forEach(b => b.onclick = () => { const h = v.tabs.hidden, id = b.dataset.tab, k = h.indexOf(id);
      if (k >= 0) h.splice(k, 1); else if (v.tabs.order.length - h.length > 1) h.push(id); else return toast('Keep at least one screen'); this.paint(); });
    all('[data-pre]').forEach(b => b.onclick = () => { const vis = v.presets[b.dataset.pre]; v.tabs = { order: vis.concat(v.tabs.order.filter(x => !vis.includes(x))), hidden: v.tabs.order.filter(x => !vis.includes(x)) }; this.paint(); });
    all('.sw').forEach(b => b.onclick = () => { all('.sw').forEach(x => x.classList.remove('on')); b.classList.add('on'); });
    all('[data-delm]').forEach(b => b.onclick = () => this.guard(async () => { await this.call('DELETE', '/api/setup/members/' + b.dataset.delm); this.members = await GET('/api/members'); this.paint(); }));
    all('[data-g]').forEach(b => b.onclick = () => { const g = this.geo[+b.dataset.g]; Object.assign(v.weather, { name: g.name, lat: g.lat, lon: g.lon }); this.paint(); });
    if (q('#sGeoGo')) { const go = () => this.guard(async () => { this.geo = (await GET('/api/setup/geocode?q=' + encodeURIComponent(q('#sGeo').value))).results; if (!this.geo.length) this.err = 'No matches. Try a larger town nearby.'; this.paint(); });
      q('#sGeoGo').onclick = go; q('#sGeo').onkeydown = e => { if (e.key === 'Enter') go(); }; }
    if (q('#sAddM')) q('#sAddM').onclick = () => this.guard(async () => { const name = q('#sMem').value.trim(); if (!name) throw new Error('Enter a name');
      await this.call('POST', '/api/setup/members', { name, emoji: q('#sEmo').value.trim(), color: (q('.sw.on') || {}).dataset?.c }); this.members = await GET('/api/members'); this.paint(); });
    if (q('#sBack')) q('#sBack').onclick = () => { this.keep(); this.err = ''; this.i--; this.paint(); };
    if (q('#sSkip')) q('#sSkip').onclick = () => this.guard(async () => { if (this.step() === 'pin' && !this.st.pin_set && !confirm('Without a PIN, anyone at the screen can change settings. Skip anyway?')) return;
      if (this.step() === 'weather') { Object.assign(v.weather, { name: '', lat: null, lon: null }); } await this.next(true); });
    q('#sNext').onclick = () => this.guard(() => this.next(false));
  },
  keep() { const q = s => $('#setupRoot ' + s), v = this.v;
    if (q('#sName')) v.household_name = q('#sName').value; if (q('#sTz')) v.timezone = q('#sTz').value;
    if (q('#sLat') && q('#sLat').value !== '' && q('#sLon').value !== '' && (String(v.weather.lat) !== q('#sLat').value || String(v.weather.lon) !== q('#sLon').value)) Object.assign(v.weather, { lat: q('#sLat').value, lon: q('#sLon').value, name: '' }); },
  async guard(fn) { this.err = ''; try { await fn(); } catch (e) { this.err = e.message; if (e.status === 409) return location.replace('/'); this.paint(); } },
  async save(s) { const v = this.v;
    const body = { household: { household_name: v.household_name }, time: { timezone: v.timezone, clock24: v.clock24, week_start: v.week_start, units: v.weather.units },
      weather: { name: v.weather.name, lat: v.weather.lat, lon: v.weather.lon }, network: { mode: v.netguard }, screens: { tabs: v.tabs } }[s] || {};
    return this.call('PUT', '/api/setup/step/' + s, body); },
  async next(skip) {
    const s = this.step(); this.keep();
    if (s === 'welcome') { if (!this.tok) { const t = ($('#sTok') || {}).value?.trim() || ''; if (!(await POST('/api/setup/token', { token: t })).ok) throw new Error('That setup token isn’t right. Check the server log.'); this.tok = t; sessionStorage.setItem('hubSetupTok', t); } }
    else if (s === 'pin' && !skip && !this.st.pin_set) { const a = $('#sPin1').value, b = $('#sPin2').value;
      if (!/^\d{4,8}$/.test(a)) throw new Error('Use 4 to 8 digits, or skip'); if (a !== b) throw new Error('The PINs don’t match');
      await this.call('PUT', '/api/setup/step/pin', { pin: a }); S.pin = a; sessionStorage.setItem('hubpin', a); this.st.pin_set = true; }
    else if (s === 'finish') return this.finish();
    else await this.save(s);
    this.i++; this.paint();
  },
  async finish() { await this.call('PUT', '/api/setup/step/finish', {}); sessionStorage.removeItem('hubSetupTok');
    location.replace('/'); }
};
function APP_NAME() { return (window.HUBCFG && HUBCFG.appName) || 'Clearsky'; }
window.Setup = Setup;
