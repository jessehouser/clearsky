'use strict';
/* ================= v=46 kitchen timers (Meals > Timers) =================
   Timers live on the server (end timestamps), so they survive reloads and are the same on every screen. This file polls /api/timers
   (every 3 s, 1 s while something is close to finishing) and ticks the countdowns locally every 250 ms using the server clock offset. */
const Timers = {
  list: [], offset: 0, poll: null, tick: null, keypad: '', name: '', audio: null, unlocked: false, blocked: false, alarmT: null, lastRing: '',
  now() { return Date.now() + this.offset; },
  left(t) { // ms remaining
    if (t.state === 'paused') return Math.max(0, t.remain_ms || 0);
    if (t.state === 'ringing') return 0;
    return Math.max(0, (t.end_ms || 0) - this.now());
  },
  fmt(ms) {
    const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(ss).padStart(2, '0');
  },
  async sync() {
    try {
      const t0 = Date.now(), r = await GET('/api/timers'), t1 = Date.now();
      this.offset = r.server_ms - (t0 + t1) / 2; this.list = r.timers || [];
    } catch (e) { /* offline: keep counting locally from the last known end times */ }
    this.paint();
  },
  async act(id, a, seconds) {
    try { const r = await POST(`/api/timers/${id}/${a}`, seconds == null ? {} : { seconds }); this.offset = r.server_ms - Date.now(); this.list = r.timers; }
    catch (e) { fail(e); }
    this.paint();
  },
  async create(seconds) {
    try { const r = await POST('/api/timers', { name: this.name.trim(), seconds }); this.list = r.timers; this.offset = r.server_ms - Date.now(); this.name = ''; this.keypad = ''; }
    catch (e) { return fail(e); }
    this.paint();
  },
  start() {
    this.sync();
    clearInterval(this.poll); this.poll = setInterval(() => this.sync(), 3000);
    clearInterval(this.tick); this.tick = setInterval(() => this.paintTick(), 250);
    // unlock audio on the first user gesture (autoplay rules on every browser)
    const unlock = () => { this.unlockAudio(); };
    ['pointerdown', 'touchend', 'keydown', 'mousedown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.sync(); });
  },
  unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!this.audio) this.audio = new AC();
      if (this.audio.state === 'suspended') this.audio.resume().then(() => { this.unlocked = this.audio.state === 'running'; this.paintAlarm(); }).catch(() => {});
      else this.unlocked = true;
    } catch (e) {}
  },
  // ---- alarm sound: generated, original two-tone bell pattern ----
  chime() {
    try {
      const c = this.audio; if (!c || c.state !== 'running') { this.blocked = true; return; }
      this.blocked = false;
      const t0 = c.currentTime + .02;
      [[0, 880], [.22, 1174.7], [.44, 880], [.66, 1174.7]].forEach(([d, f]) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f;
        const s = t0 + d; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.35, s + .015); g.gain.exponentialRampToValueAtTime(.0005, s + .5);
        o.connect(g); g.connect(c.destination); o.start(s); o.stop(s + .55);
      });
    } catch (e) { this.blocked = true; }
  },
  ringing() { return this.list.filter(t => t.state === 'ringing' || (t.state === 'running' && this.left(t) <= 0)); },
  alarmLoop() {
    const r = this.ringing();
    if (!r.length) { clearInterval(this.alarmT); this.alarmT = null; return; }
    this.chime();
  },
  // ---- header pill: soonest countdown ----
  pill() {
    let el = $('#tmPill');
    if (!el) { el = document.createElement('button'); el.id = 'tmPill'; el.type = 'button'; el.className = 'tmpill hidden'; el.setAttribute('aria-label', 'Timers');
      const top = $('#top'); top.insertBefore(el, $('#wx')); el.onclick = () => this.goto(); }
    const ring = this.ringing();
    const act = this.list.filter(t => t.state !== 'ringing');
    if (!this.list.length) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden'); el.classList.toggle('ring', ring.length > 0);
    if (ring.length) el.innerHTML = `<span class="tmico">${(window.FI && FI.get('timers')) || '⏰'}</span><b>${ring.length > 1 ? ring.length + ' timers done' : esc(ring[0].name || 'Timer') + ' done'}</b>`;
    else {
      const soon = act.slice().sort((a, b) => this.left(a) - this.left(b))[0];
      const more = act.length > 1 ? ` <span class="tmmore">+${act.length - 1}</span>` : '';
      el.innerHTML = `<span class="tmico">${(window.FI && FI.get('timers')) || '⏱'}</span><b>${this.fmt(this.left(soon))}</b>${soon.name ? `<span class="tmnm">${esc(soon.name)}</span>` : ''}${soon.state === 'paused' ? '<span class="tmnm">paused</span>' : ''}${more}`;
    }
  },
  goto() { Meals.sub = 'timers'; if (S.tab !== 'meals') go('meals'); else Meals.render(); },
  // ---- alarm banner ----
  paintAlarm() {
    const r = this.ringing(); let el = $('#tmAlarm');
    if (window.CamDuck) CamDuck.setReason('timer', r.length > 0);  // v=82: ringing timer ducks music and music video
    if (window.Timers) Timers.paintFull();
    if (!r.length) { if (el) el.remove(); document.body.classList.remove('tm-ringing'); clearInterval(this.alarmT); this.alarmT = null; this.lastRing = ''; return; }

    document.body.classList.add('tm-ringing');
    if (!el) { el = document.createElement('div'); el.id = 'tmAlarm'; el.className = 'tmalarm'; document.body.appendChild(el); }
    const key = r.map(t => t.id).join(',') + '|' + this.blocked;
    if (el.dataset.k !== key) {
      el.dataset.k = key;
      el.innerHTML = `<div class="tmalarmbox glass" role="alertdialog" aria-label="Timer finished"><div class="tmabell">${(window.FI && FI.get('timers')) || '⏰'}</div>
        ${r.map(t => `<div class="tmarow"><div class="tmaname">${esc(t.name || 'Timer')}</div><div class="tmadone">Time's up!</div>
          <div class="tmabtns"><button class="btn" data-tm="add" data-id="${t.id}" data-s="60">+1 min</button><button class="btn" data-tm="add" data-id="${t.id}" data-s="300">+5 min</button><button class="btn primary" data-tm="dismiss" data-id="${t.id}">Dismiss</button></div></div>`).join('')}
        ${this.blocked ? '<div class="tmasilent">🔇 Sound is blocked until you touch the screen</div>' : ''}</div>`;
      $$('[data-tm]', el).forEach(b => b.onclick = () => { this.unlockAudio(); this.act(+b.dataset.id, b.dataset.tm, b.dataset.s ? +b.dataset.s : null); });
    }
    if (!this.alarmT) { this.alarmLoop(); this.alarmT = setInterval(() => this.alarmLoop(), 2200); }
  },
  paint() { this.pill(); this.paintAlarm(); if (S.tab === 'meals' && Meals.sub === 'timers') this.panel(true); },
  paintTick() {
    // local expiry: a running timer that reached 0 shows as ringing before the next poll confirms it
    this.pill(); this.paintAlarm();
    $$('[data-tmleft]').forEach(el => { const t = this.list.find(x => x.id === +el.dataset.tmleft); if (t) el.textContent = t.state === 'ringing' || (t.state === 'running' && this.left(t) <= 0) ? '0:00' : this.fmt(this.left(t)); });
  },
  // ---- Meals > Timers panel ----
  keypadSeconds() { // digits typed right-to-left: "130" = 1:30, "90" = 0:90 -> 1:30, "10000" = 1:00:00
    const d = this.keypad.padStart(Math.max(2, this.keypad.length), '0');
    const ss = +d.slice(-2), mm = +d.slice(-4, -2) || 0, hh = +d.slice(0, -4) || 0;
    return hh * 3600 + mm * 60 + ss;
  },
  keypadLabel() {
    if (!this.keypad) return '0:00';
    return this.fmt(this.keypadSeconds() * 1000);
  },
  panel(soft) {
    const body = $('#mealBody'); if (!body) return;
    if (soft && $('#tmWrap')) { this.paintCards(); return; }
    body.innerHTML = `<div class="tmwrap" id="tmWrap"><div class="tmnew glass-soft">
        <div class="tmnewhead"><b>New timer</b><input class="inp" id="tmName" maxlength="40" placeholder="Name (optional), e.g. Pasta" value="${esc(this.name)}"></div>
        <div class="tmcustom"><div class="tmleft"><div class="tmdisplay" id="tmDisp">${this.keypadLabel()}</div>
          <div class="tmpresets">${[1, 3, 5, 10, 15, 30].map(m => `<button class="btn tmpreset" type="button" data-tmp="${m * 60}">${m} min</button>`).join('')}</div>
          <button class="btn primary tmstart" type="button" id="tmStart">Start custom timer</button></div>
          <div class="tmkeys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="btn tmkey" type="button" data-tmk="${n}">${n}</button>`).join('')}<button class="btn tmkey" type="button" data-tmk="c">C</button><button class="btn tmkey" type="button" data-tmk="0">0</button><button class="btn tmkey" type="button" data-tmk="b" aria-label="Backspace">⌫</button></div>
          </div>
      </div><div class="tmlist" id="tmList"></div></div>`;
    const nm = $('#tmName'); nm.oninput = () => { this.name = nm.value; };
    $$('[data-tmp]', body).forEach(b => b.onclick = () => { this.unlockAudio(); this.name = nm.value; this.create(+b.dataset.tmp); });
    $$('[data-tmk]', body).forEach(b => b.onpointerdown = e => { e.preventDefault(); const k = b.dataset.tmk;
      if (k === 'c') this.keypad = ''; else if (k === 'b') this.keypad = this.keypad.slice(0, -1); else if (this.keypad.length < 6) this.keypad = (this.keypad + k).replace(/^0+(?=\d)/, '');
      $('#tmDisp').textContent = this.keypadLabel(); });
    $('#tmStart').onclick = () => { const s = this.keypadSeconds(); if (s < 1) return toast('Enter a time first'); this.unlockAudio(); this.name = nm.value; this.create(s); };
    this.paintCards();
  },
  paintCards() {
    const el = $('#tmList'); if (!el) return;
    if (!this.list.length) { el.innerHTML = '<div class="empty tmempty">No timers running.<br><span class="muted">Pick a preset or enter a time.</span></div>'; return; }
    el.innerHTML = this.list.map(t => {
      const ring = t.state === 'ringing' || (t.state === 'running' && this.left(t) <= 0);
      const total = Math.max(1, t.duration_s * 1000), pct = ring ? 100 : Math.min(100, 100 - this.left(t) / total * 100);
      const ctl = ring ? `<button class="btn" data-tm="add" data-id="${t.id}" data-s="60">+1 min</button><button class="btn" data-tm="add" data-id="${t.id}" data-s="300">+5 min</button><button class="btn primary" data-tm="dismiss" data-id="${t.id}">Dismiss</button>`
        : `${t.state === 'running' ? `<button class="btn" data-tm="pause" data-id="${t.id}">Pause</button>` : `<button class="btn primary" data-tm="resume" data-id="${t.id}">Resume</button>`}
           <button class="btn" data-tm="add" data-id="${t.id}" data-s="-60" aria-label="Minus 1 minute">−1 min</button><button class="btn" data-tm="add" data-id="${t.id}" data-s="60" aria-label="Plus 1 minute">+1 min</button>
           <button class="btn" data-tm="restart" data-id="${t.id}">Restart</button><button class="btn danger" data-tm="cancel" data-id="${t.id}">Cancel</button>`;
      return `<div class="tmcard ${ring ? 'ring' : ''} ${t.state === 'paused' ? 'paused' : ''}"><div class="tmcardtop"><b class="tmcardname">${esc(t.name || 'Timer')}</b><span class="tmstate">${ring ? 'Done' : t.state === 'paused' ? 'Paused' : ''}</span></div>
        <div class="tmdigits" data-tmleft="${t.id}">${ring ? '0:00' : this.fmt(this.left(t))}</div><div class="tmbar"><i style="width:${pct.toFixed(1)}%"></i></div><div class="tmctl">${ctl}</div></div>`;
    }).join('');
    $$('[data-tm]', el).forEach(b => b.onclick = () => { this.unlockAudio(); this.act(+b.dataset.id, b.dataset.tm, b.dataset.s ? +b.dataset.s : null); });
  },
};
// v=82: active/ringing timers on the fullscreen music (Now Playing) view and the fullscreen video player
Timers.paintFull = function () {
  const hosts = [document.querySelector('.nowfull'), document.querySelector('.vidfull')].filter(Boolean);
  for (const host of hosts) {
    let el = host.querySelector(':scope > .nftime');
    const ring = this.ringing();
    const act = this.list.filter(t => t.state !== 'ringing' && !ring.includes(t));
    if (!ring.length && !act.length) { if (el) el.remove(); continue; }
    if (!el) { el = document.createElement('div'); el.className = 'nftime glass'; host.appendChild(el); }
    let html = '';
    if (ring.length) {
      html = ring.map(t => `<span class="nftrow ring"><span class="tmico">⏰</span><b>${esc(t.name || 'Timer')} done</b><button type="button" class="btn primary" data-tm="dismiss" data-id="${t.id}">Dismiss</button></span>`).join('');
    } else {
      const soon = act.slice().sort((a, b) => this.left(a) - this.left(b))[0];
      html = `<button type="button" class="nftrow" data-tmgo="1"><span class="tmico">⏱</span><b>${this.fmt(this.left(soon))}</b>${soon.name ? `<span class="tmnm">${esc(soon.name)}</span>` : ''}${soon.state === 'paused' ? '<span class="tmnm">paused</span>' : ''}${act.length > 1 ? ` <span class="tmmore">+${act.length - 1}</span>` : ''}</button>`;
    }
    if (el.dataset.k !== html) {
      el.dataset.k = html; el.innerHTML = html;
      el.querySelectorAll('[data-tm]').forEach(b => b.onclick = e => { e.stopPropagation(); this.unlockAudio(); this.act(+b.dataset.id, b.dataset.tm, null); });
      const g = el.querySelector('[data-tmgo]'); if (g) g.onclick = e => { e.stopPropagation(); this.goto(); };
    }
    el.classList.toggle('ring', ring.length > 0);
  }
};
window.Timers = Timers;
Timers.start();
