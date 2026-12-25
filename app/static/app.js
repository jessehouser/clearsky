'use strict';
/* Clearsky kitchen kiosk — vanilla JS SPA */
const CFG = window.HUBCFG || { appName: 'Clearsky', tz: '', publicHost: '' };  // per-install values from /config.js (non-secret)
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const S = { tab: 'calendar', settings: null, members: [], pin: sessionStorage.getItem('hubpin') || '', cleanup: null };

async function api(method, url, body, signal) {  // v=83: optional AbortSignal
  const o = { method, headers: {} };
  if (S.pin) o.headers['X-Hub-Pin'] = S.pin;
  if (body instanceof FormData) o.body = body;
  else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
  if (signal) o.signal = signal;
  const r = await fetch(url, o);
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) throw new Error((j && j.detail) || `HTTP ${r.status}`);
  return j;
}
const GET = (u, signal) => api('GET', u, undefined, signal), POST = (u, b) => api('POST', u, b ?? {}), PUT = (u, b) => api('PUT', u, b), DEL = u => api('DELETE', u);

let toastT;
function toast(msg, action, fn) {
  const t = $('#toast'); t.innerHTML = esc(msg) + (action ? ` <button class="btn sm" id="toastAct">${esc(action)}</button>` : '');
  t.classList.remove('hidden'); clearTimeout(toastT);
  if (action) $('#toastAct').onclick = () => { t.classList.add('hidden'); fn(); };
  toastT = setTimeout(() => t.classList.add('hidden'), action ? 6000 : 3000);
}
const fail = e => toast('⚠️ ' + (e.message || e));

/* ---------- fanfare (chore done) ---------- */
const Fanfare = {
  cv: null, raf: 0,
  musicPlaying() { try { return (typeof P !== 'undefined' && P.a && !P.a.paused) || (typeof Sp !== 'undefined' && !!Sp.playing) || [...document.querySelectorAll('video')].some(v => !v.paused); } catch (e) { return false; } },
  chime(big) {
    if (localStorage.getItem('hubChime') === '0' || this.musicPlaying()) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ac || (this.ac = new AC()); if (c.state === 'suspended') c.resume();
      const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 987.77]; let t = c.currentTime + .01;
      notes.forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; const s = t + i * .09;
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.05, s + .02); g.gain.exponentialRampToValueAtTime(.0001, s + .35);
        o.connect(g); g.connect(c.destination); o.start(s); o.stop(s + .4); });
    } catch (e) {}
  },
  burst(big, el, small) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const W = innerWidth, H = innerHeight, r = el && el.getBoundingClientRect && el.getBoundingClientRect();
    const ox = r && r.width ? r.left + r.width / 2 : W / 2, oy = r && r.width ? r.top + r.height / 2 : H / 2;
    if (!this.cv) { const cv = document.createElement('canvas'); cv.className = 'fanfare'; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999'; document.body.appendChild(cv); this.cv = cv; }
    const cv = this.cv, dpr = Math.min(devicePixelRatio || 1, 1.5); cv.width = W * dpr; cv.height = H * dpr;
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = ['#ff5d73', '#ffb84d', '#ffe66d', '#4fd18b', '#4dc3ff', '#9b7bff', '#ff8fd1'];
    const n = small ? 22 : big ? 160 : 70, dur = small ? 1100 : big ? 2600 : 1800, P0 = [];
    const spawn = (px, py, k, spread) => { for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * spread, v = 4 + Math.random() * (big ? 11 : 8);
      P0.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[i % cols.length] }); } };
    if (big) { spawn(W * .2, H * .8, n / 2, 1.6); spawn(W * .8, H * .8, n / 2, 1.6); } else spawn(ox, oy, n, 2.6);
    const t0 = performance.now(); let last = t0; cancelAnimationFrame(this.raf);
    const step = now => {
      const t = now - t0, k = Math.min((now - last) / 16.7, 4); last = now; x.clearRect(0, 0, W, H);
      if (t > dur) { cv.remove(); this.cv = null; return; }
      const fade = t > dur - 500 ? (dur - t) / 500 : 1; x.globalAlpha = fade;
      for (const p of P0) { p.vy += .22 * k; p.vx *= Math.pow(.99, k); p.x += p.vx * k; p.y += p.vy * k; p.rot += p.vr * k; x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  },
  subtle(el) {
    const r = el && el.getBoundingClientRect && el.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const x = r && r.width ? r.left + r.width / 2 : W / 2, y = r && r.width ? r.top + r.height / 2 : H / 2;
    const d = document.createElement('div'); d.className = 'cpop'; d.style.left = x + 'px'; d.style.top = y + 'px';
    d.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 12.8l4.4 4.4L18.5 7.6"/></svg>';
    document.body.appendChild(d); setTimeout(() => d.remove(), 950); this.burst(false, el, true);
  },
  celebrate(tier, el, pts, mem) { const mode = (S.settings && S.settings.chore_celebration) || 'subtle'; if (mode === 'off') return; if (mode === 'subtle') return this.subtle(el); const big = tier !== 'single'; this.burst(big, big ? null : el); this.chime(big); try { FX.run({ tier, el, pts, mem }); } catch (e) {} },
};

/* ---------- icons ---------- */
const I = {
  person: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.6-3.6 3.2-5.5 6.5-5.5 1.4 0 2.6.3 3.6.9M18 14v6M15 17h6"/></svg>',
  weather: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a4.5 4.5 0 01-.4-9A6 6 0 0118 10.5 3.8 3.8 0 0117.5 18H7z"/><path d="M7.6 21l1-2M11.6 21l1-2M15.6 21l1-2"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="4.5" width="18" height="16.5" rx="4"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><circle cx="8" cy="14" r="1" fill="currentColor"/><circle cx="12" cy="14" r="1" fill="currentColor"/><circle cx="16" cy="14" r="1" fill="currentColor"/></svg>',
  chores: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M8 12.5l2.8 2.8L16.5 9"/></svg>',
  meals: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 3v8M4.5 3v5a2.5 2.5 0 005 0V3M7 11v10M17 21V3c-2.5 1.5-3.5 4-3.5 8h3.5"/></svg>',
  cameras: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="2.5" y="6" width="14" height="12" rx="3"/><path d="M16.5 10.5l5-3v9l-5-3z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 12a8 8 0 11-2.3-5.6M20 4v4.5h-4.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/></svg>',
  missedx: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><circle cx="17.25" cy="17.25" r="3.75"/></svg>',
  missed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>',
};

/* ---------- dates ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sameDay = (a, b) => ymd(a) === ymd(b);
const startOfWeek = d => { const ws = S.settings?.week_start ?? 0; const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() - ws + 7) % 7)); return x; };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function fmtTime(d) {
  if (S.settings?.clock24) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const h = d.getHours() % 12 || 12; return `${h}${d.getMinutes() ? ':' + pad(d.getMinutes()) : ''}${d.getHours() < 12 ? 'a' : 'p'}`;
}
const evStart = e => e.allDay ? parseYmd(e.start) : new Date(e.start);
const evEnd = e => e.allDay ? parseYmd(e.end || e.start) : new Date(e.end || e.start);
const memberById = id => S.members.find(m => m.id === id);
const avatar = (m, size = 44) => m ? `<span class="avatar" style="background:${esc(m.color)};width:${size / 16}rem;height:${size / 16}rem;font-size:${size * .5 / 16}rem">${esc(m.emoji || m.name[0])}</span>` : `<span class="avatar" style="background:rgba(var(--ink),.15);width:${size / 16}rem;height:${size / 16}rem;font-size:${size * .45 / 16}rem">?</span>`;

/* ---------- modal ---------- */
function modal(html, { wide = false, onClose, dialog = false } = {}) {
  // v=74: ui* dialogs mount on <body> in .uidlg (z-index 10000) so they sit above #setupRoot (appended after #modalRoot, same z-index 50) and regular modals
  const root = dialog ? document.body : $('#modalRoot'); const bg = document.createElement('div'); bg.className = dialog ? 'modal-bg uidlg' : 'modal-bg';
  const prevFocus = dialog ? document.activeElement : null;
  const oskWas = dialog && OSK.target && !OSK.el.classList.contains('hidden') ? OSK.target : null;
  bg.innerHTML = `<div class="modal glass ${wide ? 'wide' : ''}">${html}</div>`;
  root.appendChild(bg);
  const close = () => { bg.remove();
    if (!dialog) hideOsk();
    else { // keep the underlying modal/keyboard state intact
      if (oskWas && oskWas.isConnected) { if (oskEnabled()) showOsk(oskWas); else oskWas.focus({ preventScroll: true }); }
      else if (OSK.target && !OSK.target.isConnected) hideOsk();
      if (prevFocus && prevFocus !== oskWas && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true });
    }
    onClose && onClose(); };
  bg.addEventListener('pointerdown', e => { if (e.target === bg) bg._down = true; });
  bg.addEventListener('click', e => { if (e.target === bg && bg._down) close(); bg._down = false; });
  $$('[data-close]', bg).forEach(b => b.onclick = close);
  bg.close = close; return bg;
}
const closeAllModals = () => $$('#modalRoot .modal-bg').forEach(m => m.close());
// v=81: Escape closes the top regular modal (in-app confirm/alert/prompt dialogs handle Escape themselves in the capture phase)
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const all = $$('#modalRoot .modal-bg'); const top = all[all.length - 1];
  if (top && typeof top.close === 'function') { e.preventDefault(); top.close(); }
});

/* Shared in-app dialog helpers (v=73) — replace all native confirm/alert/prompt across Clearsky. */
function uiConfirm(message, { title = 'Confirm', okLabel = 'Confirm', cancelLabel = 'Cancel', danger = false } = {}) {
  return new Promise(resolve => {
    let done = false;
    const finish = val => { if (done) return; done = true; document.removeEventListener('keydown', onKey, true); resolve(val); };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); m.close(); } };
    const m = modal(`<div role="alertdialog" aria-modal="true"><h2>${esc(title)}</h2><div class="mbody"><p>${esc(message)}</p></div>
      <div class="mfoot"><div class="grow"></div><button type="button" class="btn" data-close>${esc(cancelLabel)}</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" id="uiDlgOk">${esc(okLabel)}</button></div></div>`,
      { dialog: true, onClose: () => finish(false) });
    document.addEventListener('keydown', onKey, true);
    $('#uiDlgOk', m).onclick = () => { finish(true); m.close(); };
    setTimeout(() => ($('#uiDlgOk', m) || m).focus?.(), 0);
  });
}
function uiAlert(message, { title = 'Notice', okLabel = 'OK' } = {}) {
  return new Promise(resolve => {
    let done = false;
    const finish = () => { if (done) return; done = true; document.removeEventListener('keydown', onKey, true); resolve(); };
    const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); m.close(); } };
    const m = modal(`<div role="alertdialog" aria-modal="true"><h2>${esc(title)}</h2><div class="mbody"><p>${esc(message)}</p></div>
      <div class="mfoot"><div class="grow"></div><button type="button" class="btn primary" id="uiDlgOk">${esc(okLabel)}</button></div></div>`,
      { dialog: true, onClose: finish });
    document.addEventListener('keydown', onKey, true);
    $('#uiDlgOk', m).onclick = () => m.close();
    setTimeout(() => ($('#uiDlgOk', m) || m).focus?.(), 0);
  });
}
function uiPrompt(message, { title = 'Enter value', value = '', placeholder = '', okLabel = 'OK', cancelLabel = 'Cancel' } = {}) {
  return new Promise(resolve => {
    let done = false;
    const finish = val => { if (done) return; done = true; document.removeEventListener('keydown', onKey, true); resolve(val); };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); m.close(); } };
    const m = modal(`<div role="dialog" aria-modal="true"><h2>${esc(title)}</h2><div class="mbody"><p>${esc(message)}</p><div class="field"><input id="uiDlgIn" class="inp" value="${esc(value)}" placeholder="${esc(placeholder)}"></div></div>
      <div class="mfoot"><div class="grow"></div><button type="button" class="btn" data-close>${esc(cancelLabel)}</button><button type="button" class="btn primary" id="uiDlgOk">${esc(okLabel)}</button></div></div>`,
      { dialog: true, onClose: () => finish(null) });
    document.addEventListener('keydown', onKey, true);
    const inp = $('#uiDlgIn', m);
    const submit = () => { finish(inp.value); m.close(); };
    $('#uiDlgOk', m).onclick = submit;
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
    setTimeout(() => inp.focus?.(), 0);
  });
}
window.uiConfirm = uiConfirm; window.uiAlert = uiAlert; window.uiPrompt = uiPrompt;

/* ---------- on-screen keyboard ---------- */
/* Keys act on pointerdown (preventDefault, so the input never loses focus). Layer changes re-render the keys,
   which detaches the tapped button; outside-tap detection therefore uses composedPath()/a flag, never closest()/contains(). */
const OSK = { el: null, target: null, shift: false, caps: false, sym: false, lastShift: 0 };
const ROWS = {
  abc: [['q','w','e','r','t','y','u','i','o','p'], ['a','s','d','f','g','h','j','k','l'], ['⇧','z','x','c','v','b','n','m','⌫'], ['?123',',','␣','.','⏎','Done']],
  sym: [['1','2','3','4','5','6','7','8','9','0'], ['-','/',':',';','(',')','$','&','@','"'], ['#','+','=','%','!','?',"'",'*','⌫'], ['ABC',',','␣','.','⏎','Done']],
};
const oskUpper = () => OSK.shift || OSK.caps;
function renderOsk() {
  const rows = OSK.sym ? ROWS.sym : ROWS.abc;
  OSK.el.innerHTML = rows.map(r => `<div class="kr">${r.map(k => {
    const cls = k === '␣' ? 'space' : ['⇧','⌫','?123','ABC','⏎','Done'].includes(k) ? 'w2' + (k === 'Done' || (k === '⇧' && oskUpper()) ? ' acc' : '') : '';
    const lab = k === '␣' ? 'space' : k === '⇧' && OSK.caps ? '⇪' : (oskUpper() && k.length === 1 ? k.toUpperCase() : k);
    return `<button type="button" tabindex="-1" class="${cls}" data-k="${esc(k)}">${esc(lab)}</button>`; }).join('')}</div>`).join('');
}
const inOsk = e => !!OSK.el && (e._osk || (e.composedPath ? e.composedPath().includes(OSK.el) : OSK.el.contains(e.target)));
function showOsk(t) {
  if (!oskEnabled()) return;
  const fresh = OSK.el.classList.contains('hidden') || OSK.target !== t;
  OSK.target = t;
  if (fresh) { OSK.sym = false; if (!OSK.caps) OSK.shift = true; OSK.el.classList.remove('hidden'); document.body.classList.add('osk-open'); renderOsk(); setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); }  // v=82: OSK starts capitalized
}
function hideOsk() { OSK.el?.classList.add('hidden'); document.body.classList.remove('osk-open'); OSK.target = null; }
function oskKey(k) {
  const t = OSK.target; if (!t || !t.isConnected) { hideOsk(); return; }
  if (document.activeElement !== t) t.focus({ preventScroll: true });
  // number inputs have no selection API (selectionStart throws): append / trim the end instead
  const noSel = () => { try { return t.selectionStart == null; } catch (e) { return true; } };
  const ins = s => { if (noSel()) { t.value += s; return; } const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? a; t.setRangeText(s, a, b, 'end'); };
  if (k === 'Done') { hideOsk(); t.blur(); return; }
  if (k === '⇧') { // tap = one-shot shift; double-tap = caps lock; tap while caps = off
    const now = Date.now();
    if (OSK.caps) { OSK.caps = false; OSK.shift = false; }
    else if (OSK.shift && now - OSK.lastShift < 450) { OSK.caps = true; OSK.shift = false; }
    else OSK.shift = !OSK.shift;
    OSK.lastShift = now; renderOsk(); return;
  }
  if (k === '?123' || k === 'ABC') { OSK.sym = k === '?123'; renderOsk(); return; }
  if (k === '⌫' && noSel()) { t.value = t.value.slice(0, -1); }
  else if (k === '⌫') { const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? a; if (a === b && a > 0) t.setRangeText('', a - 1, a, 'end'); else if (a !== b) t.setRangeText('', a, b, 'end'); }
  else if (k === '␣') ins(' ');
  else if (k === '⏎') { if (t.tagName === 'TEXTAREA') ins('\n'); else { t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return; } }
  else { ins(oskUpper() ? k.toUpperCase() : k); if (OSK.shift && !OSK.caps) { OSK.shift = false; renderOsk(); } }
  t.dispatchEvent(new Event('input', { bubbles: true }));
}
/* v=45 no OS keyboard on touch devices while the hub OSK is on. inputmode="none" tells iPadOS/Android not to show the system keyboard for a
   focused field (the caret and selection stay, a hardware keyboard still types). Applied to every text-like field, including ones added later
   (MutationObserver) and right before focus. Fields marked .nokb (number / PIN entry, read-only) get the hub OSK instead of nothing, so they
   are usable without the OS keyboard. Skipped when the hub keyboard is turned off on this device. */
const NOS_TYPES = ['text', 'search', 'url', 'email', 'password', 'tel', 'number', ''];
/* v=49 UI scale (per device, localStorage 'hubScale'): 'auto' (default) or a preset percent. Multiplies the v=40 auto-scaled root
   font size via --uscale (style.css). Applied before first paint by the inline head script in index.html; changed live here. Not stored on the server. */
const UiScale = {
  OPTS: [['auto', 'Auto'], ['50', '50%'], ['60', '60%'], ['70', '70%'], ['80', '80%'], ['90', '90%'], ['100', '100%'], ['110', '110%'], ['125', '125%'], ['150', '150%']],
  get() { try { const v = localStorage.getItem('hubScale'); return this.OPTS.some(o => o[0] === v) ? v : 'auto'; } catch (e) { return 'auto'; } },
  apply(v) {
    const r = document.documentElement;
    if (v === 'auto' || v === '100') r.style.removeProperty('--uscale'); else r.style.setProperty('--uscale', String(+v / 100));
    if (v === 'auto' || v === '100') delete r.dataset.uiscale; else r.dataset.uiscale = v;
    try { if (typeof MiniClear !== 'undefined') MiniClear.set(); } catch (e) {}
    window.dispatchEvent(new Event('resize'));
  },
  set(v) { if (!this.OPTS.some(o => o[0] === v)) v = 'auto'; try { if (v === 'auto') localStorage.removeItem('hubScale'); else localStorage.setItem('hubScale', v); } catch (e) {} this.apply(v); },
};
window.addEventListener('storage', e => { if (e.key === 'hubScale' || e.key === null) UiScale.apply(UiScale.get()); });

/* v=45 per-device preference (localStorage 'hubOsk'): 'on' (default: every hub screen is a touchscreen) or 'off'. No device detection.
   When on, text fields get inputmode="none" so the system keyboard stays closed and only the hub keyboard is used; a physical keyboard
   still types into the focused field. When off, fields keep their normal behaviour and the system keyboard may show. */
const oskPref = () => { try { return localStorage.getItem('hubOsk') === 'off' ? 'off' : 'on'; } catch (e) { return 'on'; } };
/* v=66 while the first-run wizard is open its own switch decides (default off); afterwards the per-device preference above does */
const oskEnabled = () => (document.body.classList.contains('setupmode') && window.Setup) ? !!Setup.kbDuring : oskPref() === 'on';
const nosOn = () => oskEnabled();
function nosField(t) {
  if (!t || t.nodeType !== 1) return false;
  if (t.tagName === 'TEXTAREA') return true;
  if (t.tagName === 'INPUT') return NOS_TYPES.includes((t.getAttribute('type') || '').toLowerCase());
  return t.isContentEditable;
}
function nosApply(root) {
  const on = nosOn(), list = [];
  if (root.nodeType === 1 && nosField(root)) list.push(root);
  if (root.querySelectorAll) root.querySelectorAll('input,textarea,[contenteditable]').forEach(n => { if (nosField(n)) list.push(n); });
  list.forEach(n => {
    if (on) { if (n.getAttribute('inputmode') !== 'none') { if (!n.hasAttribute('data-im0')) n.setAttribute('data-im0', n.getAttribute('inputmode') || ''); n.setAttribute('inputmode', 'none'); } }
    else if (n.hasAttribute('data-im0')) { const o = n.getAttribute('data-im0'); n.removeAttribute('data-im0'); if (o) n.setAttribute('inputmode', o); else n.removeAttribute('inputmode'); }
  });
}
function oskReapply() { if (!oskEnabled()) hideOsk(); nosApply(document.documentElement); }
function nosInit() {
  nosApply(document.documentElement);
  new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(n => { if (n.nodeType === 1) nosApply(n); }); }).observe(document.documentElement, { childList: true, subtree: true });
  // belt and braces: before the focus lands (touch/pen down, and focus itself)
  ['pointerdown', 'touchstart', 'focusin'].forEach(ev => document.addEventListener(ev, e => { if (nosField(e.target)) nosApply(e.target); }, true));
}
function initOsk() {
  OSK.el = $('#osk');
  OSK.el.addEventListener('pointerdown', e => {
    e.preventDefault(); e._osk = true;
    const b = e.target.closest('button'); if (b && e.isPrimary !== false) oskKey(b.dataset.k);
  });
  // swallow the follow-up mouse/touch/click events so nothing outside reacts and focus never moves
  ['mousedown', 'touchstart', 'touchend', 'click'].forEach(ev => OSK.el.addEventListener(ev, e => { if (e.cancelable) e.preventDefault(); e._osk = true; e.stopPropagation(); }, { passive: false }));
  document.addEventListener('focusin', e => {
    const t = e.target; const types = ['text', 'search', 'url', 'email', 'password', ''];
    if ((t.tagName === 'INPUT' && types.includes(t.getAttribute('type') || '')) || t.tagName === 'TEXTAREA') { if (!t.classList.contains('nokb')) showOsk(t); }
    else if (t.tagName === 'INPUT' && (t.getAttribute('type') || '') === 'number' && nosOn() && !t.readOnly) showOsk(t);  // v=45: number fields get the hub OSK when the OS keyboard is suppressed
    if (t.tagName === 'INPUT' && t.id === 'pinNew' && nosOn()) showOsk(t);
  });
  // blur caused by the keyboard itself: put focus back on the field
  document.addEventListener('focusout', e => {
    if (e.target === OSK.target && e.relatedTarget && OSK.el.contains(e.relatedTarget)) setTimeout(() => OSK.target?.focus({ preventScroll: true }), 0);
  });
  /* v=37 tapping a button while the keyboard is up. Old behaviour: pointerdown on any non-field hid the keyboard, the layout
     reflowed (body.osk-open), the button moved out from under the finger and the click never fired. Now: taps on controls leave the
     keyboard (and focus) alone, mousedown is cancelled so the field never blurs, and the keyboard is hidden AFTER the click only when it
     is no longer useful (field gone, or the field is outside a modal). Taps on empty background still hide it. */
  const CTRL = 'button,[role=button],a[href],summary,.btn,.fchip,.swatch,.seg button,[data-close],[data-tab],[data-action]';
  const isField = n => n.matches && n.matches('input,textarea,select,label,[contenteditable]');
  const path = e => e.composedPath ? e.composedPath() : [e.target];
  document.addEventListener('pointerdown', e => {
    if (!OSK.target || inOsk(e)) return;
    const p = path(e);
    if (p.some(isField)) return;
    if (p.some(n => n.matches && n.matches(CTRL))) return;  // a control: keep the keyboard for now
    hideOsk();
  });
  document.addEventListener('mousedown', e => {
    if (!OSK.target || inOsk(e)) return;
    const p = path(e);
    if (!p.some(isField) && p.some(n => n.matches && n.matches(CTRL)) && e.cancelable) e.preventDefault();  // keep focus in the field
  }, true);
  document.addEventListener('click', e => {
    if (!OSK.target || inOsk(e)) return;
    if (!path(e).some(n => n.matches && n.matches(CTRL))) return;
    setTimeout(() => { const t = OSK.target; if (t && (!t.isConnected || !t.closest('#modalRoot'))) hideOsk(); }, 0);
  }, true);
  // Enter in a text field inside a modal presses the modal's primary button (fields that handle Enter themselves are marked data-ownenter)
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing) return;
    const t = e.target; if (!t || t.tagName !== 'INPUT' || t.hasAttribute('data-ownenter')) return;
    if (!['text', 'search', 'url', 'email', 'number', 'tel', 'password', 'date', 'time', ''].includes(t.getAttribute('type') || '')) return;
    const modalEl = t.closest('.modal'); if (!modalEl) return;
    const b = [...modalEl.querySelectorAll('.mfoot .btn.primary, .btn.primary[id]')].find(x => !x.disabled && x.offsetParent !== null); if (!b) return;
    e.preventDefault(); b.click();
  });
}

/* ---------- rail / clock / weather ---------- */
/* v=53: Freighter theme swaps in its own pictograms (ficons.js); every other theme uses I */
const ico = (k, std) => (window.FI && FI.get(k)) || I[std || k];
/* v=56 tab registry: the one list that the nav, deep links, go(), Settings → Tabs and the setup wizard read.
   Household setting 'tabs' = {order, hidden} (server: tabs.py, /api/tabs). Settings is not in the registry and can never be hidden.
   Hiding is a UI choice that also stops the tab's background work (start/stop); it is not access control. */
const TAB_REG = [
  { id: 'calendar', label: 'Calendar', render: () => Cal.render() },
  { id: 'chores', label: 'Chores', render: () => Chores.render(), stop() { Ring.st = null; } },
  { id: 'meals', label: 'Meals', render: () => Meals.render() },
  { id: 'cameras', label: 'Cameras', render: () => Cams.render() },
  { id: 'music', label: 'Music', render: () => Music.render(), stop() { try { if (typeof Sp !== 'undefined' && Sp.cur) Sp.stop(); if (typeof P !== 'undefined' && P.cur) P.stop(); MiniBar.render(); } catch (e) {} } },
  { id: 'weather', label: 'Weather', render: () => Wx.render() },
];
const SUBVIEWS = { rewards: { parent: 'chores', render: () => Rewards.render() } };
const Tabs = {
  reg: TAB_REG,
  def: id => TAB_REG.find(t => t.id === id),
  cfg() {  // normalised {order, hidden}; mirrors tabs.clean() on the server (unknown ids dropped, new tabs appended, never all hidden)
    const t = (S.settings && S.settings.tabs) || {}, ids = TAB_REG.map(x => x.id);
    let o = (Array.isArray(t.order) ? t.order : []).filter((x, i, a) => ids.includes(x) && a.indexOf(x) === i); o = o.concat(ids.filter(x => !o.includes(x)));
    let h = (Array.isArray(t.hidden) ? t.hidden : []).filter(x => o.includes(x)); if (h.length >= o.length) h = [];
    return { order: o, hidden: h };
  },
  visible() { const c = Tabs.cfg(); return c.order.filter(x => !c.hidden.includes(x)); },
  on(id) { if (id === 'settings') return true; const p = SUBVIEWS[id] ? SUBVIEWS[id].parent : id; return !!Tabs.def(p) && !Tabs.cfg().hidden.includes(p); },
  known: id => id === 'settings' || !!Tabs.def(id) || !!SUBVIEWS[id],
  home() { return Tabs.visible()[0] || 'settings'; },
  label: id => id === 'settings' ? 'Settings' : (Tabs.def(id) || (SUBVIEWS[id] && Tabs.def(SUBVIEWS[id].parent)) || { label: id }).label,
  render(id) { if (id === 'settings') return Settings.render(); (SUBVIEWS[id] || Tabs.def(id) || Tabs.def(Tabs.home()) || { render: () => Settings.render() }).render(); },
  /* wizard / Settings API: save({order, hidden}) or save({preset: 'everything'|'organizer'|'calendar'|'cameras'}); returns the server's view */
  async save(cfg) { const r = await PUT('/api/tabs', cfg); Tabs.apply({ order: r.order, hidden: r.hidden }); return r; },
  presets: async () => (await GET('/api/tabs')).presets,
  apply(t) {  // a new household setting (Settings save, another device via poll): re-render nav, stop/start modules, leave a hidden tab
    const was = JSON.stringify(Tabs.cfg()); S.settings.tabs = t; if (JSON.stringify(Tabs.cfg()) === was) return;
    Tabs.sync(); renderRail(); Ring.paint(); if (!Tabs.on(S.tab)) go(Tabs.home()); else if (Tabs.on('chores') && !Ring.st) Ring.refresh();
  },
  sync() { TAB_REG.forEach(t => { const on = Tabs.on(t.id); if (!on && t._on === true && t.stop) t.stop(); else if (on && t._on === false && t.start) t.start(); t._on = on; }); },
  async poll() { try { const r = await GET('/api/tabs'); Tabs.apply({ order: r.order, hidden: r.hidden }); } catch (e) {} },
};
/* Adaptive nav (v=56): render every visible tab; if the rail / bottom bar can't fit them at a usable touch size, the last ones
   move into a More button (sheet). All 6 tabs fit at every supported size, so More never shows there. */
const Nav = {
  over: 0,
  cur: () => SUBVIEWS[S.tab] ? SUBVIEWS[S.tab].parent : S.tab,
  draw() {
    const vis = Tabs.visible(), n = Math.min(Nav.over, Math.max(0, vis.length - 1)), shown = vis.slice(0, vis.length - n), more = vis.slice(vis.length - n), cur = Nav.cur();
    $('#rail').innerHTML =
      (window.Brand ? Brand.rail() : '') +
      shown.map(k => { const l = Tabs.label(k); return `<button class="tab ${cur === k ? 'active' : ''}" data-tab="${k}" aria-label="${l}" title="${l}">${k === 'chores' ? Ring.html() : ico(k)}<span>${l}</span></button>`; }).join('') +
      (more.length ? `<button class="tab tabmore ${more.includes(cur) ? 'active' : ''}" data-action="tabmore" aria-label="More tabs" title="More: ${esc(more.map(Tabs.label).join(', '))}">${ico('more')}<span>More</span></button>` : '') +
    `<div class="spacer"></div><button class="tab" data-action="dimnow">${ico('dim', 'moon')}<span>Dim</span></button>` +
    `<button class="tab ${S.tab === 'settings' ? 'active' : ''}" data-tab="settings" aria-label="Settings" title="Settings">${ico('settings')}<span>Settings</span></button>`;
    Nav.more = more;
  },
  tight() {  // true if the nav can't show its buttons at a usable touch size
    const r = $('#rail'); if (!r || !r.offsetParent) return false;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, row = getComputedStyle(r).flexDirection === 'row';
    const tabs = [...r.querySelectorAll('.tab[data-tab], .tab.tabmore')];
    if (row) return r.scrollWidth > r.clientWidth + 1 || tabs.some(b => b.getBoundingClientRect().width < 2.75 * rem);
    return r.scrollHeight > r.clientHeight + 1 || tabs.some(b => b.getBoundingClientRect().height < 2.5 * rem);
  },
  fit() {
    const vis = Tabs.visible().length; Nav.over = 0; Nav.draw();
    while (Nav.tight() && Nav.over < vis - 1) { Nav.over = Nav.over ? Nav.over + 1 : 2; Nav.draw(); }  // More replaces at least 2 tabs (else it saves nothing)
    if (Nav.over > vis - 1) { Nav.over = vis - 1; Nav.draw(); }
  },
  watch() {
    if (Nav._ro || typeof ResizeObserver === 'undefined') return; let q = 0, last = '';
    Nav._ro = new ResizeObserver(() => { cancelAnimationFrame(q); q = requestAnimationFrame(() => { const r = $('#rail'), k = r.clientWidth + 'x' + r.clientHeight; if (k !== last) { last = k; Nav.fit(); Ring.paint(); } }); });
    Nav._ro.observe($('#rail'));
  },
  sheet() {
    const m = modal(`<h2>More</h2><div class="moregrid">${Nav.more.map(k => `<button type="button" class="morebtn ${Nav.cur() === k ? 'active' : ''}" data-more="${k}">${ico(k)}<span>${esc(Tabs.label(k))}</span></button>`).join('')}</div><div class="mfoot"><button class="btn" data-close>Close</button></div>`);
    $$('[data-more]', m).forEach(b => b.onclick = () => { m.close(); go(b.dataset.more); });
  },
};
function renderRail() { Nav.fit(); Nav.watch(); }
/* progress ring around the Chores rail icon: resolved-today / (resolved-today + still open).
   Open = due today or overdue (not done/missed). Resolved = done or missed with done_at today. Anytime (undated) chores are ignored. */
const Ring = {
  R: 21, st: null, check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 12.8l4.4 4.4L18.5 7.6"/></svg>', // st = { done, total }
  html() { const C = 2 * Math.PI * Ring.R;
    if (window.FI && FI.on()) { const rr = a => `<rect class="${a}" x="8.1" y="8.1" width="31.8" height="31.8" rx="5.9"`; // Freighter: progress runs round the plate's frame
      return `<span class="ringwrap fring" id="chRing"><svg class="ring" viewBox="0 0 48 48" aria-hidden="true">${rr('rtrack')}/>${rr('rbar')} pathLength="${C.toFixed(2)}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(Ring.st ? C * (1 - (Ring.st.total ? Math.min(1, Ring.st.done / Ring.st.total) : 1)) : C).toFixed(2)}"/></svg>${FI.choresGlyph}</span>`; }
    return `<span class="ringwrap" id="chRing"><svg class="ring" viewBox="0 0 48 48" aria-hidden="true"><circle class="rtrack" cx="24" cy="24" r="${Ring.R}"/><circle class="rbar" cx="24" cy="24" r="${Ring.R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(Ring.st ? C * (1 - (Ring.st.total ? Math.min(1, Ring.st.done / Ring.st.total) : 1)) : C).toFixed(2)}" transform="rotate(-90 24 24)"/></svg>${Ring.check}</span>`; },
  calc(list, hist) {
    const today = ymd(new Date());
    const open = (list || []).filter(c => c.active !== 0 && (c.status === 'today' || c.status === 'overdue')).length;
    const done = (hist || []).filter(h => h.done_at && ymd(new Date(h.done_at)) === today).length;
    return { done, total: done + open };
  },
  set(list, hist) { const n = Ring.calc(list, hist), was = Ring.st; Ring.st = n; Ring.paint(was && !(was.total === 0 || was.done >= was.total) && (n.total === 0 || n.done >= n.total)); },
  paint(pop) {
    const el = $('#chRing'); if (!el || !Ring.st) return;
    const { done, total } = Ring.st, full = total === 0 || done >= total, C = 2 * Math.PI * Ring.R;
    const bar = $('.rbar', el); bar.setAttribute('stroke-dashoffset', (C * (1 - (total ? Math.min(1, done / total) : 1))).toFixed(2));
    el.classList.toggle('done', full);
    el.parentElement.title = total ? `${done} of ${total} chores done today` : 'No chores today';
    if (pop) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  },
  async refresh() {
    if (!Tabs.on('chores')) return;  // v=56: Chores hidden = no ring polling
    try { const [l, h] = await Promise.all([GET('/api/chores'), GET('/api/chores/history?days=2')]); Ring.set(l, h); } catch (e) {}
  },
};
function tickClock() {
  const d = new Date();
  let t;
  if (S.settings?.clock24) t = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  else t = `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}<small>${d.getHours() < 12 ? 'AM' : 'PM'}</small>`;
  $('#clockTime').innerHTML = t;
  $('#clockDate').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const dm = $('#dim'); if (!dm.classList.contains('hidden')) dm.innerHTML = `<div class="t">${t.replace(/<small>.*<\/small>/, '')}</div><div class="d">${$('#clockDate').textContent}</div><div class="d" style="margin-top:1.875rem;font-size:1.125rem">Tap to wake</div>`;
}
const WX = { 0: ['☀️', 'Clear'], 1: ['🌤️', 'Mostly clear'], 2: ['⛅', 'Partly cloudy'], 3: ['☁️', 'Overcast'], 45: ['🌫️', 'Fog'], 48: ['🌫️', 'Fog'], 51: ['🌦️', 'Drizzle'], 53: ['🌦️', 'Drizzle'], 55: ['🌧️', 'Drizzle'],
  56: ['🌧️', 'Freezing drizzle'], 57: ['🌧️', 'Freezing drizzle'], 61: ['🌧️', 'Light rain'], 63: ['🌧️', 'Rain'], 65: ['🌧️', 'Heavy rain'], 66: ['🌧️', 'Freezing rain'], 67: ['🌧️', 'Freezing rain'],
  71: ['🌨️', 'Light snow'], 73: ['🌨️', 'Snow'], 75: ['❄️', 'Heavy snow'], 77: ['🌨️', 'Snow grains'], 80: ['🌦️', 'Showers'], 81: ['🌧️', 'Showers'], 82: ['⛈️', 'Heavy showers'], 85: ['🌨️', 'Snow showers'],
  86: ['❄️', 'Snow showers'], 95: ['⛈️', 'Thunderstorm'], 96: ['⛈️', 'Thunderstorm'], 99: ['⛈️', 'Thunderstorm'] };
const wxi = (c, day = 1) => { const w = WX[c] || ['🌡️', '']; return (!day && c <= 2) ? ['🌙', w[1]] : w; };
async function loadWeather() {
  try {
    const w = await GET('/api/weather');
    if (w.configured === false) { S.weather = null; if (window.UITheme && UITheme.weather) UITheme.weather(null); $('#wx').innerHTML = '<div class="meta">Set your location in<br>Settings → Weather</div>'; return; }  // v=68: no location yet
    S.weather = w; const c = w.current, dl = w.daily;
    Theme.weather(w); Precip.weather(w); if (window.UITheme && UITheme.weather) UITheme.weather(w);
    const [ico, txt] = wxi(c.weather_code, c.is_day);
    const days = [1, 2, 3].map(i => `<div class="d"><b>${DOW[parseYmd(dl.time[i]).getDay()]}</b><span class="ico">${wxi(dl.weather_code[i])[0]}</span>${Math.round(dl.temperature_2m_max[i])}° / ${Math.round(dl.temperature_2m_min[i])}°</div>`).join('');
    $('#wx').innerHTML = `<div class="now"><span class="ico">${ico}</span>${Math.round(c.temperature_2m)}°</div><div class="meta">${esc(txt)}<br>H ${Math.round(dl.temperature_2m_max[0])}° · L ${Math.round(dl.temperature_2m_min[0])}°<br>${esc(w.name)}</div><div class="days">${days}</div>`;
  } catch (e) { $('#wx').innerHTML = '<div class="meta">Weather unavailable</div>'; }
}
function weatherDetail() {
  const w = S.weather; if (!w) { Settings.cat = 'weather'; return go('settings'); } const d = w.daily;
  modal(`<h2>${esc(w.name)} — 7 days</h2><div class="mbody"><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:.625rem">${d.time.map((t, i) => `<div class="card" style="text-align:center;padding:.875rem .375rem">
    <b>${DOW[parseYmd(t).getDay()]}</b><div style="font-size:2.75rem;margin:.5rem 0">${wxi(d.weather_code[i])[0]}</div><div style="font-size:1.375rem">${Math.round(d.temperature_2m_max[i])}°</div><div class="muted">${Math.round(d.temperature_2m_min[i])}°</div>
    <div class="muted" style="margin-top:.375rem">💧 ${d.precipitation_probability_max[i] ?? 0}%</div></div>`).join('')}</div>
    <p class="muted">Feels like ${Math.round(w.current.apparent_temperature)}° · Humidity ${w.current.relative_humidity_2m}% · Wind ${Math.round(w.current.wind_speed_10m)} · Sunrise ${fmtTime(new Date(d.sunrise[0]))} · Sunset ${fmtTime(new Date(d.sunset[0]))}</p></div>
    <div class="mfoot"><button class="btn" data-close>Close</button></div>`, { wide: true });
}

/* ---------- navigation ---------- */
function go(tab) {
  if (S.cleanup) { try { S.cleanup(); } catch (e) {} S.cleanup = null; }
  closeAllModals(); hideOsk();
  if (typeof Vid !== 'undefined' && Vid.el && Vid.mode !== 'pip') Vid.toPip();
  if (tab === 'settings' && S.tab === 'settings') Settings.cat = '';  // tapping Settings again while in it = back to the category list
  if (!Tabs.known(tab)) tab = Tabs.home();
  else if (!Tabs.on(tab)) { toast(`${Tabs.label(tab)} is turned off. Turn it on in Settings → Appearance → Tabs.`); tab = Tabs.home(); }
  S.tab = tab; renderRail(); Ring.paint(); history.replaceState(null, '', '#' + (tab === 'settings' && Settings.cat ? 'settings/' + Settings.cat : tab));
  Tabs.render(tab);
}

/* ================= CALENDAR ================= */
const timedSingle = e => !e.allDay && sameDay(evStart(e), new Date(Math.max(evEnd(e) - 1, evStart(e))));
const Cal = {
  view: 'month', cursor: new Date(), events: [], errors: [],
  range() {
    const c = this.cursor;
    if (this.view === 'month') { const s = startOfWeek(new Date(c.getFullYear(), c.getMonth(), 1)); return [s, addDays(s, 42)]; }
    if (this.view === 'week') { const s = startOfWeek(c); return [s, addDays(s, 7)]; }
    if (this.view === 'day') { const s = new Date(c.getFullYear(), c.getMonth(), c.getDate()); return [s, addDays(s, 1)]; }
    const s = new Date(c.getFullYear(), c.getMonth(), c.getDate()); return [s, addDays(s, 21)];
  },
  title() {
    const c = this.cursor, [s, e] = this.range();
    if (this.view === 'month') return `${MON[c.getMonth()]} ${c.getFullYear()}`;
    if (this.view === 'day') return c.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    const e1 = addDays(e, -1);
    return `${MON[s.getMonth()].slice(0, 3)} ${s.getDate()} – ${s.getMonth() !== e1.getMonth() ? MON[e1.getMonth()].slice(0, 3) + ' ' : ''}${e1.getDate()}, ${e1.getFullYear()}`;
  },
  render() {
    const v = Cal.view;
    $('#main').innerHTML = `<section class="view"><div class="toolbar">
      <button class="btn icon" data-action="calprev">${I.left}</button><button class="btn" data-action="caltoday">Today</button><button class="btn icon" data-action="calnext">${I.right}</button>
      <h1>${esc(Cal.title())}</h1><div class="grow"></div>
      <div class="seg">${[['month', 'Month'], ['week', 'Week'], ['day', 'Day'], ['agenda', 'Agenda']].map(([k, l]) => `<button class="${v === k ? 'on' : ''}" data-calview="${k}">${l}</button>`).join('')}</div>
      <button class="btn icon" data-action="calrefresh">${I.refresh}</button>
      <button class="btn primary" data-action="newevent">${I.plus} Event</button></div>
      <div class="panel glass" id="calBody"><div class="empty">Loading…</div></div></section>`;
    Cal.load();
  },
  async load() {
    const [s, e] = Cal.range();
    try { const r = await GET(`/api/events?start=${ymd(s)}&end=${ymd(e)}`); Cal.events = r.events.filter(ev => ev.source !== 'chore').map(ev => { const m = ev.memberId && memberById(ev.memberId); return (m && !ev.customColor) ? { ...ev, color: m.color } : ev; }); Cal.errors = r.errors; } catch (x) { Cal.events = []; Cal.errors = [x.message]; }
    if (S.tab !== 'calendar') return;
    Cal.draw();
    if (Cal.errors.length) toast('Calendar: ' + Cal.errors[0]);
  },
  onDay(d) {
    const key = ymd(d);
    return Cal.events.filter(e => { const s = ymd(evStart(e)); let en = e.allDay ? ymd(evEnd(e)) : ymd(new Date(Math.max(evEnd(e) - 1, evStart(e)))); if (en < s) en = s; return s <= key && key <= en; })
      .sort((a, b) => (b.allDay - a.allDay) || (evStart(a) - evStart(b)));
  },
  draw() {
    const body = $('#calBody'); if (!body) return;
    if (Cal.view === 'month') Cal.drawMonth(body);
    else if (Cal.view === 'agenda') Cal.drawAgenda(body);
    else Cal.drawGrid(body, Cal.view === 'week' ? 7 : 1);
  },
  evChip(e, forceBlock) {
    const timed = !forceBlock && timedSingle(e);
    return `<div class="ev ${timed ? 'timed' : ''}" style="--c:${esc(e.color)};background:${esc(e.color)}cc" data-ev="${esc(e.source)}|${esc(e.id)}">${timed ? `<span class="faint">${fmtTime(evStart(e))}</span> ` : ''}${esc(e.title)}</div>`;
  },
  dotsHtml(evs, maxDots) {
    const lim = Math.max(1, maxDots || 8);
    const shown = evs.length > lim ? evs.slice(0, Math.max(1, lim - 1)) : evs;
    const extra = evs.length - shown.length;
    return '<div class="mdots">' + shown.map(e => `<span class="mdot" style="background:${esc(e.color)}" title="${esc(e.title)}"></span>`).join('') +
      (extra > 0 ? `<span class="mdot-more">+${extra}</span>` : '') + '</div>';
  },
  drawMonth(body) {
    const [s] = Cal.range(), today = new Date(), m = Cal.cursor.getMonth();
    const ws = S.settings.week_start;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const dowH = rem * 1.85, gap = rem * 0.375;
    const cellH = Math.max(0, (body.clientHeight - dowH - gap * 5) / 6);
    const cellW = Math.max(0, (body.clientWidth - gap * 6) / 7);
    const headH = rem * 1.9 + 6;
    const pillH = Math.max(18, rem * 1.55) + 3;
    const fitCount = Math.floor((cellH - headH) / pillH);
    const dotStep = Math.max(10, rem * 0.85);
    const dotsPerRow = Math.max(3, Math.floor((cellW - rem * 0.9) / dotStep));
    const dotRows = Math.max(1, Math.min(3, Math.floor(Math.max(dotStep, cellH - headH) / dotStep)));
    const maxDots = Math.max(4, dotsPerRow * dotRows);
    let html = `<div class="month" style="flex:none">${[0, 1, 2, 3, 4, 5, 6].map(i => `<div class="dow">${DOW[(i + ws) % 7]}</div>`).join('')}</div><div class="mcells" style="grid-template-rows:repeat(6,1fr)">`;
    const dayEvs = [];
    for (let i = 0; i < 42; i++) {
      const d = addDays(s, i), evs = Cal.onDay(d);
      dayEvs.push(evs);
      const useDots = evs.length > 0 && (fitCount < 1 || evs.length > fitCount);
      html += `<div class="mcell ${d.getMonth() !== m ? 'other' : ''} ${sameDay(d, today) ? 'today' : ''}${useDots ? ' has-dots' : ''}" data-day="${ymd(d)}"><div class="n">${d.getDate()}</div>` +
        (useDots ? Cal.dotsHtml(evs, maxDots) : evs.map(e => Cal.evChip(e)).join('')) + '</div>';
    }
    body.innerHTML = html + '</div>';
    // Safety pass: if any rendered pill cell still clips vertically, switch that cell cleanly to colored dots.
    const cells = $$('.mcell', body);  // v=81: $ returns one element; the safety pass needs every cell
    cells.forEach((cell, idx) => {
      const evs = dayEvs[idx];
      if (!evs || !evs.length || cell.classList.contains('has-dots')) return;
      if (cell.scrollHeight > cell.clientHeight + 1) {
        const dNum = cell.querySelector('.n');
        cell.classList.add('has-dots');
        cell.innerHTML = (dNum ? dNum.outerHTML : '') + Cal.dotsHtml(evs, maxDots);
      }
    });
    if (!Cal._ro && typeof ResizeObserver !== 'undefined') {
      let rafId = 0, lastSize = '';
      Cal._ro = new ResizeObserver(() => {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          const b = $('#calBody');
          if (!b || S.tab !== 'calendar' || Cal.view !== 'month') return;
          const sz = b.clientWidth + 'x' + b.clientHeight;
          if (sz !== lastSize) { lastSize = sz; Cal.drawMonth(b); }
        });
      });
    }
    if (Cal._ro) { Cal._ro.disconnect(); Cal._ro.observe(body); }
  },
  drawAgenda(body) {
    const [s] = Cal.range(); let html = '<div class="agenda scroll" style="flex:1">'; let any = false;
    for (let i = 0; i < 21; i++) {
      const d = addDays(s, i), evs = Cal.onDay(d); if (!evs.length) continue; any = true;
      html += `<div class="day"><div class="dl"><b>${d.getDate()}</b><span>${DOW[d.getDay()]} · ${MON[d.getMonth()].slice(0, 3)}</span></div><div class="items">` +
        evs.map(e => `<div class="arow" data-ev="${esc(e.source)}|${esc(e.id)}"><span class="dot" style="background:${esc(e.color)}"></span><span class="t">${e.allDay ? 'All day' : fmtTime(evStart(e)) + ' – ' + fmtTime(evEnd(e))}</span><span style="flex:1">${esc(e.title)}</span><span class="muted" style="font-size:.9375rem">${esc(e.calendarName || '')}</span></div>`).join('') + '</div></div>';
    }
    body.innerHTML = html + (any ? '' : '<div class="empty">Nothing in the next three weeks 🎉</div>') + '</div>';
  },
  drawGrid(body, n) {
    const [s] = Cal.range(), H0 = S.settings.day_start_hour ?? 6, H1 = S.settings.day_end_hour ?? 23, PX = 64, today = new Date();
    const cols = `4.5rem repeat(${n},1fr)`;
    let head = `<div class="thead" style="grid-template-columns:${cols}"><div></div>`, all = `<div class="allday" style="grid-template-columns:${cols}"><div class="faint" style="font-size:.8125rem;text-align:right;padding-right:.5rem">all-day</div>`, grid = '';
    for (let i = 0; i < n; i++) {
      const d = addDays(s, i);
      head += `<div class="h ${sameDay(d, today) ? 'today' : ''}" data-day="${ymd(d)}"><div class="w">${DOW[d.getDay()]}</div><div class="dnum">${d.getDate()}</div></div>`;
      const evs = Cal.onDay(d);
      all += `<div class="col">${evs.filter(e => !timedSingle(e)).map(e => Cal.evChip(e, true)).join('')}</div>`;
      const timed = evs.filter(timedSingle).sort((a, b) => evStart(a) - evStart(b));
      const lanes = []; timed.forEach(e => { let l = lanes.findIndex(end => end <= evStart(e)); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = evEnd(e); e._lane = l; });
      const nl = Math.max(1, lanes.length);
      grid += `<div class="tcol" style="height:${(H1 - H0) * PX / 16}rem">` + Array.from({ length: H1 - H0 }, (_, k) => `<div class="slot" style="top:${k * PX / 16}rem;height:${PX / 16}rem" data-slot="${ymd(d)}T${pad(H0 + k)}:00"></div>`).join('') +
        timed.map(e => { const st = evStart(e), en = evEnd(e); const top = Math.max(0, (st.getHours() + st.getMinutes() / 60 - H0) * PX), ht = Math.max(30, ((en - st) / 3.6e6) * PX - 2);
          return `<div class="tev" data-ev="${esc(e.source)}|${esc(e.id)}" style="--c:${esc(e.color)};top:${top / 16}rem;height:${ht / 16}rem;background:${esc(e.color)}d9;left:calc(${e._lane / nl * 100}% + 3px);width:calc(${100 / nl}% - .375rem);right:auto"><b>${esc(e.title)}</b>${fmtTime(st)} – ${fmtTime(en)}${e.location ? ' · ' + esc(e.location) : ''}</div>`; }).join('') +
        (sameDay(d, today) && today.getHours() >= H0 && today.getHours() < H1 ? `<div class="nowline" style="top:${(today.getHours() + today.getMinutes() / 60 - H0) * PX / 16}rem"></div>` : '') + '</div>';
    }
    const hours = `<div class="hours" style="height:${(H1 - H0) * PX / 16}rem">${Array.from({ length: H1 - H0 }, (_, k) => k ? `<div class="hl" style="top:${k * PX / 16}rem">${fmtTime(new Date(2000, 0, 1, H0 + k))}</div>` : '').join('')}</div>`;
    body.innerHTML = `<div class="tgrid">${head}</div>${all}</div><div class="tbody scroll"><div class="tinner" style="grid-template-columns:${cols};padding-top:.5rem">${hours}${grid}</div></div></div>`;
    const tb = $('.tbody', body); tb.scrollTop = Math.max(0, (Math.max(today.getHours() - 1, H0) - H0) * PX - 20);
  },
  find(key) { const i = key.indexOf('|'); const src = key.slice(0, i), id = key.slice(i + 1); return Cal.events.find(e => e.source === src && String(e.id) === id); },
  detail(e) {
    if (e.source === 'chore') { go('chores'); return; }
    if (!e.editable) {
      modal(`<h2>${esc(e.title)}</h2><div class="mbody" style="font-size:1.1875rem;line-height:1.6">
        <div><span class="dot" style="background:${esc(e.color)}"></span> ${esc(e.calendarName || '')}</div>
        <div>${e.allDay ? 'All day · ' + evStart(e).toLocaleDateString() + (ymd(evStart(e)) !== ymd(evEnd(e)) ? ' – ' + evEnd(e).toLocaleDateString() : '') : evStart(e).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' – ' + fmtTime(evEnd(e))}</div>
        ${e.location ? `<div>📍 ${esc(e.location)}</div>` : ''}${e.notes ? `<div class="card" style="margin-top:.75rem;white-space:pre-wrap">${esc(e.notes)}</div>` : ''}
        <p class="muted">${e.recurring ? 'Repeating Google event — edit the series in Google Calendar.' : 'Read-only calendar.'}</p></div><div class="mfoot"><button class="btn" data-close>Close</button></div>`);
      return;
    }
    Cal.edit(e);
  },
  async edit(e, preset = {}) {
    const isNew = !e, hasGoogle = !!S.settings.google?.connected;
    const d = preset.date || ymd(Cal.cursor);
    e = e || { title: '', allDay: !!preset.allDay, start: preset.start || `${d}T${pad(Math.min(new Date().getHours() + 1, 22))}:00`, end: '', location: '', notes: '', source: hasGoogle ? 'google' : 'local', customColor: '' };
    let src = e.source || (hasGoogle ? 'google' : 'local'), customCol = e.customColor || '';
    const st = evStart(e), en = e.end ? evEnd(e) : new Date(st.getTime() + 3.6e6);
    const m = modal(`<h2>${isNew ? 'New event' : 'Edit event'}</h2><div class="mbody">
      <div class="field"><label>Title</label><input class="inp" id="evTitle" value="${esc(e.title)}" placeholder="What's happening?"></div>
      ${isNew && hasGoogle ? `<div class="field"><label>Calendar</label><div class="seg" id="evSrc"><button data-src="google" class="${src === 'google' ? 'on' : ''}">Google</button><button data-src="local" class="${src === 'local' ? 'on' : ''}">Local</button></div></div>` : ''}
      <div class="field"><div class="seg"><button data-ad="0" class="${e.allDay ? '' : 'on'}">Timed</button><button data-ad="1" class="${e.allDay ? 'on' : ''}">All day</button></div></div>
      <div class="row"><div class="field"><label>Date</label><input class="inp" type="date" id="evDate" value="${ymd(st)}"></div>
        <div class="field tonly"><label>Start</label><input class="inp" type="time" id="evStart" value="${pad(st.getHours())}:${pad(st.getMinutes())}"></div>
        <div class="field tonly"><label>End</label><input class="inp" type="time" id="evEnd" value="${pad(en.getHours())}:${pad(en.getMinutes())}"></div>
        <div class="field donly"><label>Last day</label><input class="inp" type="date" id="evEndDate" value="${ymd(en)}"></div></div>
      <div class="field" id="evWhoF"><label>Who</label><div class="pick" id="evWho"><button class="fchip ${!e.memberId ? 'on' : ''}" data-m="">Everyone</button>${S.members.map(mm => `<button class="fchip ${e.memberId === mm.id ? 'on' : ''}" data-m="${mm.id}"><span class="dot" style="background:${esc(mm.color)}"></span>${esc(mm.name)}</button>`).join('')}</div></div>
      <div class="field" id="evColF"><label>Color</label><div class="swatches" id="evCol"><button type="button" class="fchip ${!customCol ? 'on' : ''}" data-c="">Auto</button>${COLORS.map(c => `<span class="sw ${c === customCol ? 'on' : ''}" data-c="${c}" style="background:${c}"></span>`).join('')}</div></div>
      <div class="field"><label>Location</label><input class="inp" id="evLoc" value="${esc(e.location || '')}"></div>
      <div class="field"><label>Notes</label><textarea class="inp" id="evNotes">${esc(e.notes || '')}</textarea></div></div>
      <div class="mfoot">${isNew ? '' : '<button class="btn danger" id="evDel">Delete</button>'}<div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="evSave">Save</button></div>`);
    let allDay = !!e.allDay;
    const sync = () => {
      $$('.tonly', m).forEach(x => x.classList.toggle('hidden', allDay));
      $$('.donly', m).forEach(x => x.classList.toggle('hidden', !allDay));
      const cf = $('#evColF', m); if (cf) cf.classList.toggle('hidden', src !== 'local');
    };
    sync();
    $$('[data-ad]', m).forEach(b => b.onclick = () => { allDay = b.dataset.ad === '1'; $$('[data-ad]', m).forEach(x => x.classList.toggle('on', x === b)); sync(); });
    $$('#evSrc [data-src]', m).forEach(b => b.onclick = () => { src = b.dataset.src; $$('#evSrc [data-src]', m).forEach(x => x.classList.toggle('on', x === b)); sync(); });
    $$('#evWho .fchip', m).forEach(b => b.onclick = () => { $$('.fchip', b.parentNode).forEach(x => x.classList.toggle('on', x === b)); sync(); });
    $$('#evCol [data-c]', m).forEach(b => b.onclick = () => { customCol = b.dataset.c; $$('#evCol [data-c]', m).forEach(x => x.classList.toggle('on', x === b)); });
    if (isNew) setTimeout(() => $('#evTitle', m).focus(), 150);
    $('#evSave', m).onclick = async () => {
      const date = $('#evDate', m).value;
      const body = { title: $('#evTitle', m).value.trim(), allDay, location: $('#evLoc', m).value, notes: $('#evNotes', m).value };
      if (!body.title) return toast('Give it a title');
      if (allDay) { body.start = date; body.end = $('#evEndDate', m).value < date ? date : $('#evEndDate', m).value; }
      else { body.start = `${date}T${$('#evStart', m).value}:00`; let endT = $('#evEnd', m).value; if (endT <= $('#evStart', m).value) endT = $('#evStart', m).value; body.end = `${date}T${endT}:00`; }
      const mw = $('#evWho .on', m)?.dataset.m; body.memberId = mw ? Number(mw) : null;
      if (src === 'local') body.color = customCol;
      if (isNew) body.source = src;
      try {
        if (isNew) await POST('/api/events', body); else await PUT(`/api/events/${e.source}/${encodeURIComponent(e.id)}`, body);
        m.close(); toast('Saved'); Cal.load();
      } catch (x) { fail(x); }
    };
    if (!isNew) $('#evDel', m).onclick = async () => {
      if (!(await uiConfirm('Delete this event?', { title: 'Delete event', okLabel: 'Delete', danger: true }))) return;
      try { await DEL(`/api/events/${e.source}/${encodeURIComponent(e.id)}`); m.close(); toast('Deleted'); Cal.load(); } catch (x) { fail(x); }
    };
  },
};

/* ================= CHORES ================= */
const REC = [['none', 'Once'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['custom', 'Every N days'], ['monthly', 'Monthly']];
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const choreDueLabel = (d, today) => {
  if (!d) return '';
  if (d === today) return 'Today';
  const yest = ymd(addDays(parseYmd(today), -1));
  if (d === yest) return 'Yesterday';
  return parseYmd(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};
const fmtPts = n => { const v = Math.round((+n || 0) * 10) / 10; return String(v); };
const avStack = list => !list || !list.length ? avatar(null) : list.length === 1 ? avatar(list[0]) : `<span class="avstack">${list.slice(0, 3).map(m => avatar(m, 38)).join('')}${list.length > 3 ? `<span class="avmore">+${list.length - 3}</span>` : ''}</span>`;
const namesOf = list => list.map(m => m.name).join(' & ');
const Chores = {
  filter: 0, list: [], stats: [], hist: [], statDays: 7, view: sessionStorage.getItem('hubChView') || 'todo',
  setView(v) { Chores.view = v; sessionStorage.setItem('hubChView', v); Chores.paint(); },
  render() {
    $('#main').innerHTML = `<section class="view"><div class="toolbar"><h1>Chores</h1>
      <div class="seg chview" id="chView"><button data-chv="todo">To do</button><button data-chv="history">History</button><button data-chv="manage">Manage</button></div>
      <div class="filters" id="chFilter"></div><div class="grow"></div><span id="rwBtnHost">${Rewards.btnHtml()}</span><button class="btn primary" data-action="newchore">${I.plus} Chore</button></div>
      <div class="chores-wrap"><div class="panel glass"><div class="scroll" style="flex:1" id="chList"></div></div>
      <div class="panel glass"><div class="toolbar" style="margin-bottom:.625rem"><h1 style="font-size:1.375rem">Progress</h1><div class="grow"></div><div class="seg" id="chDays"><button data-d="7">Week</button><button data-d="30">Month</button></div></div><div class="scroll" style="flex:1" id="chStats"></div></div></div></section>`;
    $$('#chDays button').forEach(b => b.onclick = () => { Chores.statDays = +b.dataset.d; Chores.load(); });
    $$('#chView button').forEach(b => b.onclick = () => Chores.setView(b.dataset.chv));
    Chores.load();
  },
  async load() {
    try { [Chores.list, Chores.stats, Chores.hist] = await Promise.all([GET('/api/chores'), GET('/api/chores/stats?days=' + Chores.statDays), GET('/api/chores/history?days=14')]); } catch (x) { return fail(x); }
    Ring.set(Chores.list, Chores.hist);
    if (S.tab !== 'chores') return;
    Chores.paint();
  },
  paint() {
    if (S.tab !== 'chores' || !$('#chList')) return;
    $$('#chView button').forEach(b => b.classList.toggle('on', b.dataset.chv === Chores.view));
    $('.chores-wrap')?.classList.toggle('histmode', Chores.view === 'history');
    $$('#chDays button').forEach(b => b.classList.toggle('on', +b.dataset.d === Chores.statDays));
    $('#chFilter').innerHTML = `<button class="fchip ${!Chores.filter ? 'on' : ''}" data-chf="0">Everyone</button>` + S.members.map(m => `<button class="fchip ${Chores.filter === m.id ? 'on' : ''}" data-chf="${m.id}">${avatar(m, 30)} ${esc(m.name)}</button>`).join('');
    const today = ymd(new Date());
    const L = Chores.list.filter(c => (!Chores.filter || (c.member_ids || [c.member_id]).includes(Chores.filter)) && c.active !== 0 && c.status !== 'done' && c.status !== 'missed');
    const mg = Chores.view === 'manage';
    // main screen: only current chores (overdue / due today, plus undated 'Anytime'); Manage lists everything incl. upcoming
    const groups = mg ? [['Overdue', L.filter(c => c.status === 'overdue')], ['Today', L.filter(c => c.status === 'today')],
      ['Upcoming', L.filter(c => c.status === 'upcoming')], ['Anytime', L.filter(c => !c.due_date)]]
      : [['Overdue', L.filter(c => c.status === 'overdue')], ['Today', L.filter(c => c.status === 'today')], ['Anytime', L.filter(c => !c.due_date)]];
    let html = '';
    for (const [name, items] of groups) {
      if (!items.length) continue;
      html += `<div class="group-h">${name} · ${items.length}</div><div class="chore-list">` + items.map(c => {
        const rec = c.recurrence === 'weekly' && c.weekdays.length ? c.weekdays.map(d => WD[d]).join(' ') : c.recurrence === 'custom' ? `every ${c.interval_days} days` : (REC.find(r => r[0] === c.recurrence) || ['', ''])[1];
        const dueLbl = choreDueLabel(c.due_date, today);
        const due = c.status === 'missed' ? (dueLbl && dueLbl !== 'Today' ? 'Missed · ' + dueLbl : 'Missed') : dueLbl;
        const actions = mg ? '' : c.status === 'missed'
          ? `<div class="check missed on" data-unmiss="${c.last?.id || ''}" title="Undo missed">${I.missed}</div>`
          : `<div class="check" data-done="${c.id}" data-odue="${esc(c.due_date || '')}" title="Mark done">${I.check}</div>` + '';
        const canMiss = !mg && (c.status === 'today' || c.status === 'overdue');
        const missBtn = canMiss ? `<button class="misstop" data-missed="${c.id}" data-odue="${esc(c.due_date || '')}" title="Mark missed" aria-label="Mark ${esc(c.title)} missed">${I.missedx}</button>` : '';
        return `<div class="chore ${c.status}${canMiss ? ' hasmiss' : ''}">${missBtn}${actions}${avStack(c.members)}
          <div class="body" data-editchore="${c.id}"><div class="title">${esc(c.icon || '')} ${esc(c.title)}</div><div class="sub">${due ? `<span>${c.status === 'missed' ? due : '📅 ' + due}</span>` : ''}<span>🔁 ${esc(rec)}</span><span>⭐ ${c.points}${(c.members || []).length > 1 ? ` · ${fmtPts(c.points / c.members.length)} each` : ''}</span>${c.rotate ? '<span>🔄 rotates</span>' : ''}${(c.members || []).length ? `<span class="who">${esc(namesOf(c.members))}</span>` : ''}</div></div></div>`; }).join('') + '</div>';
    }
    if (Chores.view === 'history') html = Chores.historyHtml(today);
    else if (!html) html = Chores.list.length || Chores.hist.length ? `<div class="empty">🎉 All caught up. Nothing left to do${Chores.filter ? ' for ' + esc(memberById(Chores.filter)?.name || '') : ''}.</div>` : `<div class="empty">No chores yet. Tap <b>+ Chore</b> to add one.</div>`;
    $('#chList').innerHTML = html;
    const max = Math.max(1, ...Chores.stats.map(s => s.points));
    $('#chStats').innerHTML = Chores.stats.map(s => `<div class="person">${avatar(s.member, 54)}<div style="flex:1"><div style="font-size:1.25rem;font-weight:600">${esc(s.member.name)}</div>
      <div class="muted" style="font-size:.9375rem">${s.done} done${s.missed ? ` · <span>${s.missed} missed</span>` : ''} · ${s.due} due${s.overdue ? ` · <span class="amber">${s.overdue} overdue</span>` : ''}</div>
      <div class="bar"><i style="width:${s.points / max * 100}%;background:${esc(s.member.color)}"></i></div></div><div class="big">${fmtPts(s.points)}<div class="muted" style="font-size:.8125rem;font-weight:500">pts</div></div></div>`).join('');
  },
  historyHtml(today) {
    const H = Chores.hist.filter(h => !Chores.filter || h.member_id === Chores.filter || (h.shares || []).some(x => x.member_id === Chores.filter));
    if (!H.length) return `<div class="empty">No completed or missed chores in the last 14 days.</div>`;
    const byDay = new Map();
    for (const h of H) { const d = ymd(new Date(h.done_at)); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(h); }
    let out = '';
    for (const [d, items] of byDay) {
      const nd = items.filter(h => h.status !== 'missed').length, nm = items.length - nd;
      out += `<div class="group-h">${choreDueLabel(d, today)} · ${nd} done${nm ? ` · ${nm} missed` : ''}</div><div class="chore-list">` + items.map(h => {
        const miss = h.status === 'missed', mem = memberById(h.member_id), hm = (h.shares || []).length ? h.shares.map(x => memberById(x.member_id)).filter(Boolean) : (mem ? [mem] : []), each = (h.shares || []).length ? h.shares[0].points : (h.points || 0);
        const forLbl = h.due_date && h.due_date.slice(0, 10) !== d ? `<span>📅 for ${choreDueLabel(h.due_date.slice(0, 10), today)}</span>` : '';
        return `<div class="chore hist ${miss ? 'missed' : 'done'}"><div class="check ${miss ? 'missed on' : 'doneck'}" role="img" aria-label="${miss ? 'Missed' : 'Done'}">${miss ? I.missed : I.check}</div>${avStack(hm)}
          <div class="body"><div class="title">${esc(h.icon || '')} ${esc(h.title)}</div><div class="sub"><span class="${miss ? 'mutc' : 'okc'}">${miss ? 'Missed' : '✓ Done'}</span><span>${new Date(h.done_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>${forLbl}${hm.length ? `<span class="who">${esc(namesOf(hm))}</span>` : ''}<span>⭐ ${miss ? '0' : '+' + fmtPts(each) + (hm.length > 1 ? ' each' : '')}</span></div></div>
          <button class="btn hundo" data-undo="${h.id}" aria-label="${miss ? 'Restore' : 'Undo'} ${esc(h.title)}">↩ ${miss ? 'Restore' : 'Undo'}</button></div>`;
      }).join('') + '</div>';
    }
    return out;
  },
  drop(id, date) {
    Chores.list = Chores.list.filter(x => !(x.id === id && x.due_date === date));
    const el = $(`#chList [data-done="${id}"][data-odue="${date || ''}"]`)?.closest('.chore');
    if (el) { el.classList.add('leaving'); setTimeout(() => Chores.paint(), 220); } else Chores.paint();
  },
  pickDoers(c, mode = 'done') {
    const asg = mode === 'assign';
    return new Promise(res => {
      const sel = new Set((c.member_ids || []).filter(i => memberById(i))); let ok = false;
      const m = modal(`<h2>${asg ? 'Assign to' : 'Who did it?'}</h2><div class="muted" style="margin:-.375rem 0 .75rem;font-size:1.0625rem">${esc(c.icon || '')} ${esc(c.title)} · ⭐ ${c.points || 0}</div><div class="mbody"><div class="pick" id="dpM">${S.members.map(mm => `<button class="fchip" data-m="${mm.id}" aria-pressed="false">${avatar(mm, 30)} ${esc(mm.name)}</button>`).join('')}</div><div class="muted sharehint" id="dpHint"></div></div><div class="mfoot"><div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="dpOk">${asg ? 'Save' : 'Confirm'}</button></div>`, { onClose: () => { if (!ok) res(undefined); } });
      const paint = () => { const n = sel.size; $$('#dpM [data-m]', m).forEach(b => { const on = sel.has(+b.dataset.m); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
        $('#dpHint', m).textContent = n > 1 ? `Shared by ${n}: ${fmtPts((c.points || 0) / n)} pts each` : n === 1 ? `${fmtPts(c.points || 0)} pts` : asg ? 'Anyone (nobody assigned)' : 'Pick at least one person'; $('#dpOk', m).disabled = !asg && !n; };
      $$('#dpM [data-m]', m).forEach(b => b.onclick = () => { const i = +b.dataset.m; sel.has(i) ? sel.delete(i) : sel.add(i); paint(); });
      $('#dpOk', m).onclick = () => { if (!asg && !sel.size) return; ok = true; res(S.members.map(x => x.id).filter(i => sel.has(i))); m.close(); };
      paint(); setTimeout(() => $('#dpOk', m).focus(), 100);
    });
  },
  async done(id, date) {
    const c = Chores.list.find(x => x.id === id && (!date || x.due_date === date)); if (!c) return; const ids = S.members.length ? await Chores.pickDoers(c) : []; if (!ids) return;
    const team = ids.map(memberById).filter(Boolean), shared = team.length > 1, who = ids[0] || null;
    const rowEl = $(`#chList [data-done="${id}"][data-odue="${c.due_date || ''}"]`)?.closest('.chore');
    try { await POST(`/api/chores/${id}/done`, { member_id: who, member_ids: ids, due_date: c.due_date }); } catch (x) { return fail(x); }
    Chores.drop(id, c.due_date);
    const open = Chores.list.filter(x => x.status === 'today' || x.status === 'overdue');
    const mem = !shared && who ? memberById(who) : null, mineLeft = team.length ? team.some(t => open.some(x => (x.member_ids || []).includes(t.id))) : true;
    const allClear = !open.length, big = allClear || !mineLeft;
    try { Fanfare.celebrate(allClear ? 'all' : big ? 'member' : 'single', rowEl, c.points || 0, mem); } catch (e) {}
    const pts = c.points ? `+${shared ? fmtPts(c.points / team.length) + ' each' : c.points}` : '';
    const forWho = shared ? namesOf(team) : (mem ? mem.name : '');
    const msg = allClear ? `🏆 All caught up! ${pts ? pts + ' ' : ''}${forWho ? 'for ' + forWho + ' ' : ''}🎉` : !mineLeft && forWho ? `🌟 ${forWho} cleared today's chores! ${pts}` : `${pts ? pts + ' ' : '✅ '}${forWho ? 'for ' + forWho + ' ' : ''}🎉`;
    const h = await GET('/api/chores/history?days=1'); const last = h.find(x => x.chore_id === id && x.due_date === c.due_date);
    toast(msg.trim() + ' · ' + c.title, 'Undo', async () => { if (last) { await POST('/api/chores/undo/' + last.id); Chores.load(); } });
    Chores.load();
  },
  async missed(id, date) {
    const c = Chores.list.find(x => x.id === id && (!date || x.due_date === date)); if (!c || c.status === 'missed') return;
    try { await POST(`/api/chores/${id}/missed`, { member_id: (c.member_ids || [])[0] || c.member_id, due_date: c.due_date }); } catch (x) { return fail(x); }
    Chores.drop(id, c.due_date);
    const h = await GET('/api/chores/history?days=1'); const last = h.find(x => x.chore_id === id && x.due_date === c.due_date && x.status === 'missed');
    toast(`Marked missed: ${c.title}`, 'Undo', async () => { if (last) { await POST('/api/chores/undo/' + last.id); Chores.load(); } });
    Chores.load();
  },
  edit(c) {
    const isNew = !c; c = c || { title: '', member_id: null, member_ids: [], due_date: ymd(new Date()), recurrence: 'none', interval_days: 2, weekdays: [], points: 1, rotate: 0, notes: '', icon: '' };
    const icons = ['', '🧹', '🍽️', '🧺', '🗑️', '🐕', '🛏️', '🪴', '🚗', '🧽', '📚', '🛒'];
    const m = modal(`<h2>${isNew ? 'New chore' : 'Edit chore'}</h2><div class="mbody">
      <div class="field"><label>Chore</label><input class="inp" id="chT" value="${esc(c.title)}" placeholder="e.g. Unload dishwasher"></div>
      <div class="field"><label>Icon</label><div class="pick" id="chI">${icons.map(i => `<button class="fchip ${c.icon === i ? 'on' : ''}" data-i="${i}" style="min-width:3.5rem;font-size:1.375rem;justify-content:center">${i || '—'}</button>`).join('')}</div></div>
      <div class="field"><label>Assigned to <span class="muted" style="font-weight:400">· pick one or more; points are split evenly</span></label><div class="pick" id="chM"><button class="fchip ${!(c.member_ids || []).length ? 'on' : ''}" data-m="">Anyone</button>${S.members.map(mm => `<button class="fchip ${(c.member_ids || []).includes(mm.id) ? 'on' : ''}" data-m="${mm.id}" aria-pressed="${(c.member_ids || []).includes(mm.id)}">${avatar(mm, 30)} ${esc(mm.name)}</button>`).join('')}</div><div class="muted sharehint" id="chShare"></div></div>
      <div class="row"><div class="field"><label>Due</label><input class="inp" type="date" id="chD" value="${esc(c.start_date || c.due_date || '')}"></div>
        <div class="field"><label>Points</label><div class="seg" id="chP">${[1, 2, 3, 5].map(p => `<button class="${c.points === p ? 'on' : ''}" data-p="${p}">${p}</button>`).join('')}</div></div></div>
      <div class="field"><label>Repeats</label><div class="seg" id="chR">${REC.map(([k, l]) => `<button class="${c.recurrence === k ? 'on' : ''}" data-r="${k}">${l}</button>`).join('')}</div></div>
      <div class="field rw"><label>On these days</label><div class="pick" id="chW">${WD.map((d, i) => `<button class="fchip ${c.weekdays.includes(i) ? 'on' : ''}" data-w="${i}" style="min-width:4.75rem;justify-content:center">${d}</button>`).join('')}</div></div>
      <div class="field rc"><label>Every how many days?</label><div class="seg" id="chN">${[2, 3, 4, 5, 7, 10, 14, 30].map(n => `<button class="${c.interval_days === n ? 'on' : ''}" data-n="${n}">${n}</button>`).join('')}</div></div>
      <div class="field rr"><label>Rotation</label><div class="seg" id="chRot"><button class="${c.rotate ? '' : 'on'}" data-rot="0">Same person</button><button class="${c.rotate ? 'on' : ''}" data-rot="1">Rotate through household</button></div></div>
      <div class="field"><label>Notes</label><textarea class="inp" id="chNotes">${esc(c.notes || '')}</textarea></div></div>
      <div class="mfoot">${isNew ? '' : '<button class="btn danger" id="chDel">Delete</button>'}<div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="chSave">Save</button></div>`);
    const st = { icon: c.icon, member_ids: [...(c.member_ids || (c.member_id ? [c.member_id] : []))], points: c.points, recurrence: c.recurrence, weekdays: [...c.weekdays], interval_days: c.interval_days, rotate: c.rotate };
    const sync = () => { $('.rw', m).classList.toggle('hidden', st.recurrence !== 'weekly'); $('.rc', m).classList.toggle('hidden', st.recurrence !== 'custom'); const canRot = st.recurrence !== 'none' && st.member_ids.length === 1; $('.rr', m).classList.toggle('hidden', !canRot); if (!canRot && st.rotate) { st.rotate = 0; $$('#chRot [data-rot]', m).forEach(x => x.classList.toggle('on', x.dataset.rot === '0')); } };
    const one = (sel, attr, key, conv = v => v) => $$(sel + ' [data-' + attr + ']', m).forEach(b => b.onclick = () => { $$(sel + ' [data-' + attr + ']', m).forEach(x => x.classList.toggle('on', x === b)); st[key] = conv(b.dataset[attr]); sync(); });
    one('#chI', 'i', 'icon'); one('#chP', 'p', 'points', Number);
    const shareHint = () => { const n = st.member_ids.length; $('#chShare', m).textContent = n > 1 ? `Shared by ${n}: ${fmtPts(st.points / n)} pts each (${st.points} total)` : ''; $$('#chM [data-m]', m).forEach(b => { const id = b.dataset.m ? +b.dataset.m : null; const on = id ? st.member_ids.includes(id) : !st.member_ids.length; b.classList.toggle('on', on); if (id) b.setAttribute('aria-pressed', on); }); };
    $$('#chM [data-m]', m).forEach(b => b.onclick = () => { const id = b.dataset.m ? +b.dataset.m : null; st.member_ids = id ? (st.member_ids.includes(id) ? st.member_ids.filter(x => x !== id) : [...st.member_ids, id]) : []; shareHint(); sync(); });
    $$('#chP [data-p]', m).forEach(b => b.addEventListener('click', () => setTimeout(shareHint, 0))); shareHint(); one('#chR', 'r', 'recurrence'); one('#chN', 'n', 'interval_days', Number); one('#chRot', 'rot', 'rotate', Number);
    $$('#chW [data-w]', m).forEach(b => b.onclick = () => { const w = +b.dataset.w; st.weekdays = st.weekdays.includes(w) ? st.weekdays.filter(x => x !== w) : [...st.weekdays, w].sort(); b.classList.toggle('on'); });
    sync(); if (isNew) setTimeout(() => $('#chT', m).focus(), 150);
    $('#chSave', m).onclick = async () => {
      const b = { ...st, title: $('#chT', m).value.trim(), due_date: $('#chD', m).value, notes: $('#chNotes', m).value };
      if (!b.title) return toast('Name the chore');
      try { if (isNew) await POST('/api/chores', b); else await PUT('/api/chores/' + c.id, b); m.close(); Chores.load(); } catch (x) { fail(x); }
    };
    if (!isNew) $('#chDel', m).onclick = async () => { if (!(await uiConfirm('Delete this chore and its history?', { title: 'Delete chore', okLabel: 'Delete', danger: true }))) return; await DEL('/api/chores/' + c.id); m.close(); Chores.load(); };
  },
};
function pickMember(title) {
  return new Promise(res => {
    let done = false;
    const m = modal(`<h2>${esc(title)}</h2><div class="pick">${S.members.map(mm => `<button class="fchip" data-m="${mm.id}" style="min-height:4.375rem;font-size:1.25rem">${avatar(mm)} ${esc(mm.name)}</button>`).join('')}</div><div class="mfoot"><button class="btn" data-close>Cancel</button></div>`, { onClose: () => { if (!done) res(undefined); } });
    $$('[data-m]', m).forEach(b => b.onclick = () => { done = true; res(+b.dataset.m); m.close(); });
  });
}

/* ================= MEALS ================= */
const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];
const Meals = {
  sub: 'plan', week: null, recipes: [], q: '', tag: '', rows: [],
  render() {
    Meals.week = Meals.week || startOfWeek(new Date());
    if (Meals.sub === 'prep') Meals.sub = 'plan';
    const ws = Meals.week, we = addDays(ws, 6);
    $('#main').innerHTML = `<section class="view"><div class="toolbar"><h1>Meals</h1>
      <div class="seg">${[['plan', 'Meal plan'], ['recipes', 'Recipes'], ['grocery', 'Groceries'], ['timers', 'Timers']].map(([k, l]) => `<button class="${Meals.sub === k ? 'on' : ''}" data-msub="${k}">${l}</button>`).join('')}</div>
      <div class="grow"></div>
      ${Meals.sub === 'plan' ? `<button class="btn icon" data-action="mprev">${I.left}</button><div class="chip" style="font-size:1.0625rem;padding:.625rem 1rem">${MON[ws.getMonth()].slice(0, 3)} ${ws.getDate()} – ${MON[we.getMonth()].slice(0, 3)} ${we.getDate()}</div><button class="btn icon" data-action="mnext">${I.right}</button>` : ''}
      ${Meals.sub === 'recipes' ? `<button class="btn" data-action="importrecipe">Import from link</button><button class="btn primary" data-action="newrecipe">${I.plus} Recipe</button>` : ''}
      ${Meals.sub === 'plan' ? `<button class="btn" data-action="mealslots">Slots</button><button class="btn" data-action="plangrocery">🛒 Week to groceries</button>` : ''}
      </div><div class="panel glass" id="mealBody"><div class="empty">Loading…</div></div></section>`;
    ({ plan: Meals.plan, recipes: Meals.recipeList, grocery: Meals.grocery, timers: () => { Timers.panel(); return Promise.resolve(); } })[Meals.sub]().catch(fail);
  },
  activeSlots() {
    const cfg = S.settings && Array.isArray(S.settings.meal_slots) ? S.settings.meal_slots : SLOTS;
    const out = SLOTS.filter(s => cfg.includes(s));
    return out.length ? out : SLOTS;
  },
  slotSettings() {
    let sel = new Set(Meals.activeSlots());
    const m = modal(`<h2>Meal slots</h2><div class="mbody"><p class="muted" style="margin-top:0">Choose which meal slots appear on the Meal plan. Hiding a slot keeps any saved meals so turning it back on restores them.</p>
      <div class="pick" id="msPick">${SLOTS.map(s => `<button type="button" class="fchip ${sel.has(s) ? 'on' : ''}" data-ms="${s}" style="text-transform:capitalize">${s}</button>`).join('')}</div></div>
      <div class="mfoot"><div class="grow"></div><button class="btn primary" data-close>Done</button></div>`);
    $$('#msPick [data-ms]', m).forEach(b => b.onclick = async () => {
      const s = b.dataset.ms;
      if (sel.has(s) && sel.size <= 1) return toast('Keep at least one meal slot on');
      if (sel.has(s)) sel.delete(s); else sel.add(s);
      const next = SLOTS.filter(x => sel.has(x));
      try {
        const r = await PUT('/api/meals/slots', { slots: next });
        if (S.settings) S.settings.meal_slots = r.slots;
        sel = new Set(r.slots);
        $$('#msPick [data-ms]', m).forEach(x => x.classList.toggle('on', sel.has(x.dataset.ms)));
        if (S.tab === 'meals' && Meals.sub === 'plan') Meals.plan();
      } catch (x) { fail(x); }
    });
  },
  async loadRecipes() { Meals.recipes = await GET('/api/recipes'); return Meals.recipes; },
  async plan() {
    const ws = Meals.week; const rows = await GET(`/api/meals?start=${ymd(ws)}`); const today = ymd(new Date());
    const active = Meals.activeSlots();
    const getAll = (d, s) => rows.filter(r => r.date === d && r.slot === s);
    let html = `<div class="plan scroll" style="grid-template-rows:auto repeat(${active.length},minmax(6.875rem,1fr))"><div></div>`;
    for (let i = 0; i < 7; i++) { const d = addDays(ws, i); html += `<div class="hd ${ymd(d) === today ? 'today' : ''}">${DOW[d.getDay()]}<span>${MON[d.getMonth()].slice(0, 3)} ${d.getDate()}</span></div>`; }
    for (const s of active) {
      html += `<div class="sl">${s}</div>`;
      for (let i = 0; i < 7; i++) {
        const d = ymd(addDays(ws, i)), list = getAll(d, s);
        if (!list.length) { html += `<div class="meal" data-meal="${d}|${s}"><div class="add">+</div></div>`; continue; }
        if (list.length === 1 && !list[0].member_id) {
          const r = list[0], label = r.recipe_title || r.text;
          html += `<div class="meal filled ${r.recipe_photo ? 'photo' : ''}" data-meal="${d}|${s}" ${r.recipe_photo ? `style="background-image:url('${esc(r.recipe_photo)}')"` : ''}><span>${r.recipe_id ? '📖 ' : ''}${esc(label)}</span></div>`;
        } else {
          const items = list.map(r => { const mm = r.member_id ? memberById(r.member_id) : null; const lbl = r.recipe_title || r.text; const tag = mm ? `<span class="dot" style="background:${esc(mm.color)}" title="${esc(mm.name)}"></span><b class="meal-who">${esc(mm.name)}</b>` : `<span class="dot" style="background:var(--accent)" title="Everyone"></span><b class="meal-who">Everyone</b>`; return `<div class="meal-item"><div class="meal-head">${tag}</div><div class="meal-lbl">${r.recipe_id ? '📖 ' : ''}${esc(lbl)}</div></div>`; }).join('');
          html += `<div class="meal filled multi" data-meal="${d}|${s}"><div class="meal-items">${items}</div></div>`;
        }
      }
    }
    if ($('#mealBody')) $('#mealBody').innerHTML = html + '</div>'; Meals.rows = rows;
  },
  async pickMeal(date, slot) {
    const forSlot = () => Meals.rows.filter(r => r.date === date && r.slot === slot);
    const findCur = mid => forSlot().find(r => (r.member_id ?? null) === mid);
    let mid = null;
    const recipes = await Meals.loadRecipes();
    const m = modal(`<h2>${parseYmd(date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} · <span style="text-transform:capitalize">${slot}</span></h2><div class="mbody">
      ${S.members.length ? `<div class="field"><label>For</label><div class="pick" id="mWho"><button type="button" class="fchip on" data-m="">Everyone</button>${S.members.map(mm => `<button type="button" class="fchip" data-m="${mm.id}"><span class="dot" style="background:${esc(mm.color)}"></span>${esc(mm.name)}</button>`).join('')}</div><div class="muted" id="mCurSum" style="font-size:.875rem;margin-top:.375rem"></div></div>` : ''}
      <div class="field"><label>Quick entry (no recipe)</label><div class="row"><input class="inp" id="mText" value="" placeholder="e.g. Leftovers, Pizza night"><button class="btn primary" style="flex:none" id="mTextSave">Set</button></div></div>
      <div class="field"><label>Or pick a recipe</label><input class="inp" id="mQ" placeholder="Search recipes"></div>
      <div class="recipes" id="mList"></div></div>
      <div class="mfoot"><button class="btn danger hidden" id="mClear">Clear</button><div class="grow"></div><button class="btn" data-close>Close</button></div>`, { wide: true });
    const syncTarget = () => {
      const cur = findCur(mid);
      $('#mText', m).value = cur && !cur.recipe_id ? cur.text : '';
      const clr = $('#mClear', m); clr.classList.toggle('hidden', !cur);
      if (cur) { const mm = mid ? memberById(mid) : null; clr.textContent = mm ? `Clear for ${mm.name}` : 'Clear'; }
      $$('#mWho [data-m]', m).forEach(b => { const id = b.dataset.m ? +b.dataset.m : null; b.classList.toggle('on', id === mid); b.classList.toggle('hasmeal', !!findCur(id)); });
      const sum = $('#mCurSum', m);
      if (sum) { const list = forSlot(); sum.textContent = list.length ? 'Planned: ' + list.map(r => `${r.member_id ? (memberById(r.member_id)?.name || 'Member') : 'Everyone'}: ${r.recipe_title || r.text}`).join(' · ') : ''; }
    };
    $$('#mWho [data-m]', m).forEach(b => b.onclick = () => { mid = b.dataset.m ? +b.dataset.m : null; syncTarget(); });
    syncTarget();
    const draw = () => { const q = $('#mQ', m).value.toLowerCase(); $('#mList', m).innerHTML = recipes.filter(r => !q || (r.title + r.tags.join(' ')).toLowerCase().includes(q)).map(Meals.card).join('') || '<div class="empty">No recipes yet — add some in the Recipes tab.</div>'; };
    $('#mQ', m).oninput = draw; draw();
    const save = async (b, closeAfter = true) => { try { await PUT('/api/meals', { date, slot, member_id: mid, ...b }); await Meals.plan(); if (closeAfter) m.close(); else syncTarget(); } catch (x) { fail(x); } };
    $('#mList', m).onclick = e => { const c = e.target.closest('[data-recipe]'); if (c) save({ recipe_id: +c.dataset.recipe }); };
    $('#mTextSave', m).onclick = () => save({ text: $('#mText', m).value.trim() });
    $('#mText', m).setAttribute('data-ownenter', ''); $('#mText', m).addEventListener('keydown', e => { if (e.key === 'Enter') $('#mTextSave', m).click(); });
    $('#mClear', m).onclick = () => save({}, false);
  },
  card: r => `<div class="rcard" data-recipe="${r.id}"><div class="img" ${r.photo ? `style="background-image:url('${esc(r.photo)}')"` : ''}>${r.photo ? '' : '🍲'}</div><div class="info"><h3>${r.favorite ? '⭐ ' : ''}${esc(r.title)}</h3><div class="muted" style="font-size:.875rem">${[r.prep_min || r.cook_min ? `⏱ ${(r.prep_min || 0) + (r.cook_min || 0)} min` : '', r.servings ? `🍽 ${esc(r.servings)}` : ''].filter(Boolean).join(' · ')}</div><div style="margin-top:.375rem;display:flex;gap:.25rem;flex-wrap:wrap">${r.tags.slice(0, 3).map(t => `<span class="chip" style="font-size:.75rem">${esc(t)}</span>`).join('')}</div></div></div>`,
  async recipeList() {
    const recipes = await Meals.loadRecipes(); const tags = [...new Set(recipes.flatMap(r => r.tags))].sort().slice(0, 14);
    $('#mealBody').innerHTML = `<div class="toolbar" style="margin-bottom:.75rem"><input class="inp" id="rQ" style="max-width:26.25rem" placeholder="Search recipes or ingredients" value="${esc(Meals.q)}"><div class="filters">${['', ...tags].map(t => `<button class="fchip ${Meals.tag === t ? 'on' : ''}" data-rtag="${esc(t)}">${t ? esc(t) : 'All'}</button>`).join('')}</div></div><div class="scroll" style="flex:1"><div class="recipes" id="rList"></div></div>`;
    const draw = () => { const q = Meals.q.toLowerCase(); $('#rList').innerHTML = recipes.filter(r => (!Meals.tag || r.tags.includes(Meals.tag)) && (!q || (r.title + ' ' + r.tags.join(' ') + ' ' + r.ingredients.join(' ')).toLowerCase().includes(q))).map(Meals.card).join('') || '<div class="empty">No recipes yet. Import one from a link or add your own.</div>'; };
    $('#rQ').oninput = e => { Meals.q = e.target.value; draw(); };
    $$('[data-rtag]').forEach(b => b.onclick = () => { Meals.tag = b.dataset.rtag; $$('[data-rtag]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    draw();
  },
  async showRecipe(id) {
    const r = await GET('/api/recipes/' + id);
    const m = modal(`<h2>${r.favorite ? '⭐ ' : ''}${esc(r.title)}</h2><div class="mbody"><div class="rdetail"><div>${r.photo ? `<img src="${esc(r.photo)}">` : ''}
      <p class="muted" style="font-size:1.0625rem">${[r.servings ? `Serves ${esc(r.servings)}` : '', r.prep_min ? `Prep ${r.prep_min} min` : '', r.cook_min ? `Cook ${r.cook_min} min` : ''].filter(Boolean).join(' · ')}</p>
      <div style="display:flex;gap:.375rem;flex-wrap:wrap">${r.tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>
      <h3>Ingredients</h3><ul>${r.ingredients.map(i => `<li>${esc(i)}</li>`).join('')}</ul>${r.notes ? `<h3>Notes</h3><p style="white-space:pre-wrap;font-size:1.0625rem">${esc(r.notes)}</p>` : ''}
      ${r.source_url ? `<p class="faint" style="font-size:.8125rem;word-break:break-all">Source: ${esc(r.source_url)}</p>` : ''}</div>
      <div><h3>Steps</h3><ol>${r.steps.map(s => s.startsWith('—') ? `<h4 style="margin-left:-1.5rem">${esc(s)}</h4>` : `<li>${esc(s)}</li>`).join('')}</ol></div></div></div>
      <div class="mfoot"><button class="btn danger" id="rDel">Delete</button><button class="btn" id="rFav">${r.favorite ? 'Unfavorite' : '⭐ Favorite'}</button><div class="grow"></div><button class="btn" id="rGro">🛒 To groceries</button><button class="btn" id="rPlan">📅 Add to plan</button><button class="btn" id="rEdit">Edit</button><button class="btn primary" data-close>Close</button></div>`, { wide: true });
    $('#rEdit', m).onclick = () => { m.close(); Meals.editRecipe(r); };
    $('#rFav', m).onclick = async () => { await PUT('/api/recipes/' + r.id, { ...r, favorite: !r.favorite }); m.close(); Meals.showRecipe(r.id); if (S.tab === 'meals' && Meals.sub === 'recipes') Meals.recipeList(); };
    $('#rDel', m).onclick = async () => { if (!(await uiConfirm('Delete this recipe?', { title: 'Delete recipe', okLabel: 'Delete', danger: true }))) return; await DEL('/api/recipes/' + r.id); m.close(); Meals.render(); };
    $('#rGro', m).onclick = async () => { for (const i of r.ingredients) await POST('/api/grocery', { text: i, source: 'recipe', recipe: r.title }); toast(`Added ${r.ingredients.length} items to groceries`); };
    $('#rPlan', m).onclick = () => {
      const p = modal(`<h2>Add “${esc(r.title)}” to…</h2><div class="field"><label>Day</label><div class="pick" id="pD">${Array.from({ length: 14 }, (_, i) => addDays(new Date(), i)).map((d, i) => `<button class="fchip ${i === 0 ? 'on' : ''}" data-d="${ymd(d)}">${i === 0 ? 'Today' : DOW[d.getDay()] + ' ' + d.getDate()}</button>`).join('')}</div></div>
        <div class="field"><label>Meal</label><div class="seg" id="pS">${SLOTS.map(s => `<button class="${s === 'dinner' ? 'on' : ''}" data-s="${s}" style="text-transform:capitalize">${s}</button>`).join('')}</div></div>
        <div class="mfoot"><button class="btn" data-close>Cancel</button><button class="btn primary" id="pGo">Add</button></div>`);
      $$('[data-d],[data-s]', p).forEach(b => b.onclick = () => { $$('button', b.parentNode).forEach(x => x.classList.toggle('on', x === b)); });
      $('#pGo', p).onclick = async () => { await PUT('/api/meals', { date: $('#pD .on', p).dataset.d, slot: $('#pS .on', p).dataset.s, recipe_id: r.id }); p.close(); toast('Added to meal plan'); };
    };
  },
  editRecipe(r) {
    const isNew = !r || !r.id; r = r || { title: '', servings: '', prep_min: '', cook_min: '', tags: [], ingredients: [], steps: [], notes: '', photo: '', source_url: '' };
    const m = modal(`<h2>${isNew ? (r.source_url ? 'Review imported recipe' : 'New recipe') : 'Edit recipe'}</h2><div class="mbody">
      <div class="field"><label>Title</label><input class="inp" id="reT" value="${esc(r.title)}"></div>
      <div class="row"><div class="field"><label>Servings</label><input class="inp" id="reS" value="${esc(r.servings)}"></div><div class="field"><label>Prep (min)</label><input class="inp nokb" type="number" id="reP" value="${esc(r.prep_min ?? '')}"></div><div class="field"><label>Cook (min)</label><input class="inp nokb" type="number" id="reC" value="${esc(r.cook_min ?? '')}"></div></div>
      <div class="field"><label>Tags (comma separated)</label><input class="inp" id="reTags" value="${esc(r.tags.join(', '))}" placeholder="dinner, chicken, quick"></div>
      <div class="row"><div class="field"><label>Ingredients (one per line)</label><textarea class="inp" id="reI" style="min-height:13.75rem">${esc(r.ingredients.join('\n'))}</textarea></div>
      <div class="field"><label>Steps (one per line)</label><textarea class="inp" id="reSt" style="min-height:13.75rem">${esc(r.steps.join('\n'))}</textarea></div></div>
      <div class="field"><label>Notes / meal-prep tips</label><textarea class="inp" id="reN">${esc(r.notes)}</textarea></div>
      <div class="field"><label>Photo</label><div class="row" style="align-items:center"><div id="rePh" style="flex:none">${r.photo ? `<img src="${esc(r.photo)}" style="height:5.625rem;border-radius:.875rem">` : '<span class="muted">No photo</span>'}</div><label class="btn" style="flex:none">📷 Choose photo<input type="file" accept="image/*" id="reF" hidden></label><div></div></div></div></div>
      <div class="mfoot"><div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="reSave">Save</button></div>`, { wide: true });
    let photo = r.photo;
    $('#reF', m).onchange = async e => { const f = e.target.files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); try { photo = (await api('POST', '/api/photos', fd)).url; $('#rePh', m).innerHTML = `<img src="${esc(photo)}" style="height:5.625rem;border-radius:.875rem">`; } catch (x) { fail(x); } };
    $('#reSave', m).onclick = async () => {
      const lines = id => $(id, m).value.split('\n').map(s => s.trim()).filter(Boolean);
      const b = { ...r, title: $('#reT', m).value.trim() || 'Untitled', servings: $('#reS', m).value, prep_min: $('#reP', m).value, cook_min: $('#reC', m).value,
        tags: $('#reTags', m).value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean), ingredients: lines('#reI'), steps: lines('#reSt'), notes: $('#reN', m).value, photo };
      try { const saved = isNew ? await POST('/api/recipes', b) : await PUT('/api/recipes/' + r.id, b); m.close(); toast('Recipe saved'); if (S.tab === 'meals' && Meals.sub === 'recipes') Meals.recipeList(); Meals.showRecipe(saved.id); } catch (x) { fail(x); }
    };
  },
  importRecipe() {
    const m = modal(`<h2>Import a recipe from a link</h2><div class="mbody"><p class="muted">Works with most recipe sites (they publish schema.org recipe data). You can review and edit before saving.</p>
      <div class="field"><input class="inp" id="iU" type="url" placeholder="https://…"></div><div id="iMsg"></div></div>
      <div class="mfoot"><button class="btn" data-close>Cancel</button><button class="btn primary" id="iGo">Import</button></div>`);
    setTimeout(() => $('#iU', m).focus(), 150);
    $('#iGo', m).onclick = async () => {
      $('#iMsg', m).innerHTML = '<p class="muted">Fetching…</p>';
      try { const r = await POST('/api/recipes/import', { url: $('#iU', m).value }); m.close(); Meals.editRecipe(r); } catch (x) { $('#iMsg', m).innerHTML = `<p class="err">${esc(x.message)}</p>`; }
    };
  },
  async grocery() {
    const items = await GET('/api/grocery');
    $('#mealBody').innerHTML = `<div class="toolbar" style="margin-bottom:.75rem"><input class="inp" id="gNew" style="max-width:40rem" placeholder="Add an item"><button class="btn primary" id="gAdd">${I.plus} Add</button><div class="grow"></div>
      <button class="btn" data-action="plangrocery">From this week's plan</button><button class="btn" id="gClear">Clear checked</button></div>
      <div class="scroll glist" style="flex:1;columns:2;column-gap:.875rem">${items.map(g => `<div class="gi ${g.done ? 'done' : ''}" data-gro="${g.id}" data-gdone="${g.done}" style="break-inside:avoid"><span class="box ${g.done ? 'on' : ''}">${g.done ? I.check : ''}</span><span style="flex:1">${esc(g.text)}${g.recipe ? `<div class="faint" style="font-size:.8125rem">${esc(g.recipe)}</div>` : ''}</span><button class="btn sm icon" data-grodel="${g.id}">${I.close}</button></div>`).join('') || '<div class="empty">The list is empty.</div>'}</div>`;
    const add = async () => { const t = $('#gNew').value.trim(); if (!t) return; await POST('/api/grocery', { text: t }); await Meals.grocery(); $('#gNew').focus(); };
    $('#gAdd').onclick = add; $('#gNew').addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
    $('#gClear').onclick = async () => { await POST('/api/grocery/clear-done'); Meals.grocery(); };
  },
};

/* ================= CAMERAS ================= */
const CODECS = ['avc1.640029', 'avc1.64002A', 'avc1.640033', 'hvc1.1.6.L153.B0', 'mp4a.40.2', 'mp4a.40.5', 'flac', 'opus'];
function msePlayer(video, src, onFail) {
  if (!window.MediaSource) { onFail(); return () => {}; }
  let closed = false, got = false, sb = null; const q = []; const ms = new MediaSource(); video.src = URL.createObjectURL(ms);
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/cameras/ws?src=${encodeURIComponent(src)}`);
  ws.binaryType = 'arraybuffer';
  const pump = () => { if (sb && !sb.updating && q.length) { try { sb.appendBuffer(q.shift()); } catch (e) { q.length = 0; } } };
  let sent = false;
  const start = () => { if (!sent && ws.readyState === 1 && ms.readyState === 'open') { sent = true; ws.send(JSON.stringify({ type: 'mse', value: CODECS.filter(c => MediaSource.isTypeSupported(`video/mp4; codecs="${c}"`)).join(',') })); } };
  ms.addEventListener('sourceopen', start, { once: true }); ws.onopen = start;
  const stop = () => { closed = true; clearTimeout(tmo); try { ws.close(); } catch (e) {} try { video.removeAttribute('src'); video.load(); } catch (e) {} };
  const fallback = () => { if (closed) return; stop(); onFail(); };
  ws.onmessage = ev => {
    if (typeof ev.data === 'string') {
      const m = JSON.parse(ev.data);
      if (m.type === 'mse' && !sb) {
        if (!/avc1|hvc1|hev1/.test(m.value)) return fallback();
        try { sb = ms.addSourceBuffer(m.value); sb.mode = 'segments'; } catch (e) { return fallback(); }
        sb.addEventListener('updateend', () => {
          try { const b = sb.buffered; if (b.length) { const end = b.end(b.length - 1); if (end - video.currentTime > 2.5) video.currentTime = end - 0.4;
            if (!sb.updating && video.currentTime - b.start(0) > 30) sb.remove(b.start(0), video.currentTime - 10); } } catch (e) {}
          pump(); });
      } else if (m.type === 'error') fallback();
      return;
    }
    got = true; q.push(ev.data); pump(); if (video.paused) video.play().catch(() => {});
  };
  ws.onclose = () => { if (!closed) setTimeout(fallback, 500); };
  const tmo = setTimeout(() => { if (!got) fallback(); }, 9000);
  return stop;
}
function snapPlayer(img, cam, h, ms) {
  let alive = true, t;
  const tick = () => { if (!alive) return; const n = new Image(); n.onload = () => { if (alive) { img.src = n.src; t = setTimeout(tick, ms); } }; n.onerror = () => { if (alive) t = setTimeout(tick, ms * 3); }; n.src = `/api/cameras/${encodeURIComponent(cam)}/latest.jpg?h=${h}&t=${Date.now()}`; };
  tick(); return () => { alive = false; clearTimeout(t); };
}
function mjpegPlayer(img, cam, h, fps) {
  img.src = `/api/cameras/${encodeURIComponent(cam)}/mjpeg?h=${h}&fps=${fps}&t=${Date.now()}`;
  let alive = true; img.onerror = () => { if (alive) setTimeout(() => { if (alive) img.src = `/api/cameras/${encodeURIComponent(cam)}/mjpeg?h=${h}&fps=${fps}&t=${Date.now()}`; }, 4000); };
  return () => { alive = false; img.onerror = null; img.removeAttribute('src'); };
}
const CAMLAYOUTS = [['auto', 'Auto'], ['1', '1'], ['2x1', '2 × 1'], ['2x2', '2 × 2'], ['3x3', '3 × 3'], ['big', '1 big + side']];
const camAuto = n => n <= 1 ? '1' : n === 2 ? '2x1' : n <= 4 ? '2x2' : '3x3';
const Cams = {
  stops: [],
  init() { matchMedia('(max-aspect-ratio:1/1)').addEventListener('change', () => { if (S.tab === 'cameras' && !$('.camfull') && !$('#ceBody')) { Cams.stopAll(); Cams.render(); } }); },
  mount(el, cam, full) {
    const mode = cam.live && cam.live !== 'inherit' ? cam.live : S.settings.camera_mode, src = cam.source || 'frigate';
    const live = src === 'go2rtc' ? true : src === 'url' ? cam.url_kind === 'mjpeg' || mode === 'live' : mode === 'live';
    el.dataset.fit = cam.fit || 'cover'; if (cam.rotate) el.dataset.rot = cam.rotate; else delete el.dataset.rot;
    el.innerHTML = `<video muted autoplay playsinline class="hidden"></video><img alt=""><div class="label">${esc(cam.name)}</div><div class="st">${live ? '● LIVE' : 'snapshot'}</div>${full ? '<button class="btn camsnd hidden" type="button" aria-label="Sound"></button>' : ''}`;
    const v = $('video', el), img = $('img', el), st = $('.st', el), snd = $('.camsnd', el);
    const main = cam.stream || cam.frigate || cam.id, sub = cam.sub || main;
    const showVid = () => { v.classList.remove('hidden'); img.classList.add('hidden'); if (snd) { snd.classList.remove('hidden'); setSnd(); } };
    const showImg = () => { v.classList.add('hidden'); img.classList.remove('hidden'); if (snd) snd.classList.add('hidden'); if (window.CamDuck) CamDuck.drop(v); };  // v=80: fell back to MJPEG/snapshot, no camera audio
    const setSnd = () => { if (snd) snd.textContent = v.muted ? '🔇 Sound off' : '🔊 Sound on'; };
    if (snd) {
      v.muted = !cam.audio; setSnd();
      snd.onclick = e => { e.stopPropagation(); v.muted = !v.muted; setSnd(); v.play().catch(() => {}); if (window.CamDuck) CamDuck.sync(v, cam.id); };  // v=80: camera sound ducks music
      if (cam.audio) setTimeout(() => { if (v.isConnected && v.paused && !v.classList.contains('hidden')) { v.muted = true; setSnd(); v.play().catch(() => {}); } if (window.CamDuck) CamDuck.sync(v, cam.id); }, 1500);
      v.addEventListener('volumechange', () => { if (window.CamDuck) CamDuck.sync(v, cam.id); });
      if (window.CamDuck) CamDuck.sync(v, cam.id);  // fullscreen opened with sound already on
    }
    const vid = (stream, fb) => { showVid(); Cams.stops.push(msePlayer(v, stream, fb)); };
    if (src === 'url') {  // custom LAN image/MJPEG URL, fetched server-side (no credentials allowed in it)
      st.classList.toggle('live', cam.url_kind === 'mjpeg'); st.textContent = cam.url_kind === 'mjpeg' ? '● LIVE' : 'snapshot';
      Cams.stops.push(cam.url_kind === 'mjpeg' ? mjpegPlayer(img, cam.id, 0, 0) : snapPlayer(img, cam.id, 0, mode === 'live' ? 1000 : 3000)); return;
    }
    if (src === 'go2rtc') {  // go2rtc stream only exists as live video (via Frigate's relay): tiles use the sub stream, full screen the main/sub choice
      st.classList.add('live');
      vid(full ? (cam.full === 'sub' ? sub : main) : sub, () => { showImg(); img.removeAttribute('src'); st.textContent = 'video unavailable'; st.classList.remove('live'); });
      return;
    }
    const q = { standard: [480, 4], high: [720, 6], smooth: [480, 4] }[cam.tile || 'standard'] || [480, 4];
    const toImg = () => { showImg();
      Cams.stops.push(live ? mjpegPlayer(img, cam.id, full ? 1080 : q[0], full ? 6 : q[1]) : snapPlayer(img, cam.id, full ? 1080 : 540, full ? 800 : 2000)); };
    if (!live) { st.classList.remove('live'); return toImg(); }
    st.classList.add('live');
    if (full || cam.tile === 'smooth') vid(full && cam.full !== 'sub' ? main : sub, () => { st.textContent = '● LIVE (MJPEG)'; toImg(); });  // main stream as real video via go2rtc MSE; falls back to MJPEG (e.g. H.265 cameras)
    else toImg();
  },
  stopAll() { Cams.stops.forEach(s => s()); Cams.stops = []; if (window.CamDuck) CamDuck.clear(); },  // v=80: camera streams stop -> restore music volume
  render() {
    const sig = JSON.stringify([S.settings.cameras, S.settings.camera_layout, S.settings.camera_mode]);
    const cams = S.settings.cameras || [], vis = cams.map((c, i) => ({ c, i })).filter(x => x.c.enabled !== false);
    const gear = `<button class="btn iconbtn" id="camGear" type="button" aria-label="Camera settings" title="Camera settings">${I.settings}</button>`;
    if (!S.settings.frigate && !cams.some(c => c.source === 'url')) { $('#main').innerHTML = `<section class="view"><div class="toolbar"><h1>Cameras</h1><div class="grow"></div>${gear}</div><div class="panel glass"><div class="empty">No cameras yet. Tap the gear to connect Frigate or add a camera.</div></div></section>`; $('#camGear').onclick = () => Cams.edit(); return; }
    const lay = S.settings.camera_layout || {}; let eff = lay.preset && lay.preset !== 'auto' ? lay.preset : camAuto(vis.length);
    let list = vis; if (eff === 'big') { if (vis.length < 2) eff = '1'; else { const k = vis.findIndex(x => x.c.id === lay.big); if (k > 0) list = [vis[k], ...vis.slice(0, k), ...vis.slice(k + 1)]; } }
    const portrait = matchMedia('(max-aspect-ratio:1/1)').matches;
    const cols = eff === '2x1' && portrait ? 1 : { 1: 1, '2x1': 2, '2x2': 2, '3x3': 3 }[eff] || 1, rows = { 1: 1, '2x1': 1, '2x2': 2, '3x3': 3 }[eff] || 1, n = Math.max(1, list.length - 1), rr = eff === 'big' ? 1 : Math.max(rows, Math.ceil(list.length / cols));
    const tile = x => { const t = x.c.tap ? cams.findIndex(c => c.id === x.c.tap) : -1; return `<div class="cam" data-self="${x.i}" data-cam="${t >= 0 ? t : x.i}"></div>`; };
    $('#main').innerHTML = `<section class="view"><div class="toolbar"><h1>Cameras</h1><div class="grow"></div><span class="muted camhint">Tap a camera for full screen</span>${gear}</div>
      ${list.length ? `<div class="cams" data-layout="${eff}" style="--cc:${cols};--rr:${rr};--n:${n};--tc:${Math.min(n, 4)}">${list.map(tile).join('')}</div>` : `<div class="panel glass"><div class="empty">No cameras are shown. Tap the gear to add or show cameras.</div></div>`}</section>`;
    $$('.cam').forEach(el => Cams.mount(el, cams[+el.dataset.self], false));
    $('#camGear').onclick = () => Cams.edit();
    if (!Cams._inited) { Cams._inited = 1; Cams.init(); }
    S.cleanup = () => { Cams.stopAll(); $('.camfull')?.remove(); };
    if (!Cams._fresh) { Cams._fresh = 1; setTimeout(() => { Cams._fresh = 0; }, 3000);  // pick up edits made on another device
      GET('/api/settings').then(s => { if (S.tab === 'cameras' && !$('.camfull') && JSON.stringify([s.cameras, s.camera_layout, s.camera_mode]) !== sig) { S.settings = { ...S.settings, cameras: s.cameras, camera_layout: s.camera_layout, camera_mode: s.camera_mode }; Cams.stopAll(); Cams.render(); } }).catch(() => {}); }
  },
  full(i) {
    const cam = S.settings.cameras[i]; Cams.stopAll();
    const f = document.createElement('div'); f.className = 'camfull'; f.innerHTML = `<div class="cam"></div><button class="btn close glass">${I.close} Close</button>`; document.body.appendChild(f);
    Cams.mount($('.cam', f), cam, true);
    $('.close', f).onclick = () => { f.remove(); Cams.stopAll(); if (S.tab === 'cameras') Cams.render(); };
  },
  /* ---- editor: opened from the gear on the Cameras tab and from Settings → Cameras ---- */
  async edit() {
    if (S.settings.pin_set && !(await POST('/api/pin/check', { pin: S.pin })).ok) { toast('Enter the Settings PIN first'); return go('settings'); }
    const d = { cams: JSON.parse(JSON.stringify(S.settings.cameras || [])), layout: { preset: 'auto', big: '', ...(S.settings.camera_layout || {}) }, mode: S.settings.camera_mode };
    let open = d.cams.length === 1 ? 0 : -1, disc = null, discBusy = false, add = null, delAsk = -1; const tests = {};  // add: the v=55 add-camera flow (type → fields → test → add)
    const m = modal(`<h2>Cameras &amp; layout</h2><div class="mbody" id="ceBody"></div><div class="mfoot"><span class="muted" id="ceMsg"></span><div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="ceSave">Save</button></div>`, { wide: true });
    const body = $('#ceBody', m);
    const seg = (f, i, opts, val) => `<div class="seg" data-f="${f}"${i == null ? '' : ` data-i="${i}"`}>${opts.map(([v, l]) => `<button type="button" data-v="${esc(v)}" class="${String(val) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
    const fld = (label, inner) => `<div class="field"><label>${label}</label>${inner}</div>`;
    const txt = (f, i, val, ph) => `<input class="inp" data-ownenter data-f="${f}" data-i="${i}" value="${esc(val || '')}" placeholder="${esc(ph || '')}" autocomplete="off" autocapitalize="off" spellcheck="false">`;
    const detail = (c, i) => {
      const src = c.source || 'frigate', t = c.type || ({ go2rtc: 'rtsp', url: c.url_kind === 'mjpeg' ? 'mjpeg' : 'snapshot' }[src] || 'frigate'), chips = disc && disc.ok && src !== 'url' ? `<div class="cechips">${(src === 'frigate' ? disc.cameras.map(x => x.name) : disc.streams).map(n => `<button type="button" class="btn sm" data-act="pick" data-i="${i}" data-n="${esc(n)}" data-k="${src === 'frigate' ? 'frigate' : 'stream'}">${esc(n)}</button>`).join('')}</div>` : '';
      return `<div class="cedetail">
        ${fld('Type', seg('type', i, [['frigate', 'Frigate camera'], ...(t === 'rtsp' ? [['rtsp', 'go2rtc stream']] : []), ['snapshot', 'Snapshot URL'], ['mjpeg', 'MJPEG URL']], t))}
        ${src === 'frigate' ? fld('Frigate camera name', txt('frigate', i, c.frigate, 'e.g. front_door') + chips) : ''}
        ${src !== 'url' ? `<div class="two2">${fld('Main stream (go2rtc)', txt('stream', i, c.stream, 'main stream name'))}${fld('Sub stream (go2rtc)', txt('sub', i, c.sub, 'optional sub stream'))}</div>` + (src === 'go2rtc' ? chips : '') : ''}
        ${src === 'url' ? fld(t === 'mjpeg' ? 'MJPEG video URL' : 'Snapshot URL', txt('url', i, c.url, t === 'mjpeg' ? 'http://192.168.x.x/video.mjpg' : 'http://192.168.x.x/snapshot.jpg') + '<div class="faint" style="margin-top:.375rem">No usernames or passwords in the URL. Use the login boxes below.</div>')
          + (c.login && c.login.clear ? `<div class="field"><span class="muted">Login will be removed when you save.</span> <button type="button" class="btn sm" data-act="lundo" data-i="${i}">Undo</button></div>`
          : `<div class="two2">${fld('Username', `<input class="inp" data-ownenter data-f="luser" data-i="${i}" value="${esc((c.login || {}).user || '')}" placeholder="${c.has_credentials ? 'saved' : 'if needed'}" autocomplete="off" autocapitalize="off" spellcheck="false">`)}${fld('Password' + (c.has_credentials ? ' <span class="muted">(saved)</span>' : ''), `<input class="inp" type="password" data-ownenter data-f="lpass" data-i="${i}" value="${esc((c.login || {}).password || '')}" placeholder="${c.has_credentials ? '•••••••• leave blank to keep' : ''}" autocomplete="new-password">`)}</div>${c.has_credentials ? `<div style="margin:-.25rem 0 .75rem"><button type="button" class="btn sm" data-act="lclear" data-i="${i}">Remove saved login</button></div>` : ''}`) : ''}
        ${src === 'frigate' ? fld('Grid quality', seg('tile', i, [['standard', 'Standard'], ['high', 'High'], ['smooth', 'Smooth (live sub stream)']], c.tile)) + fld('Video', seg('live', i, [['inherit', 'Default'], ['live', 'Live'], ['snapshot', 'Snapshots']], c.live)) : ''}
        ${src !== 'url' ? fld('Full screen stream', seg('full', i, [['main', 'Main'], ['sub', 'Sub']], c.full)) + fld('Sound in full screen', seg('audio', i, [['false', 'Off'], ['true', 'On']], c.audio)) : ''}
        ${fld('Picture', seg('fit', i, [['cover', 'Fill tile'], ['contain', 'Fit whole picture']], c.fit))}
        ${fld('Rotate', seg('rotate', i, [[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']], c.rotate || 0))}
        <div class="row" style="flex-wrap:wrap;align-items:center;margin:.25rem 0 .625rem"><button type="button" class="btn" data-act="ctest" data-i="${i}">Test</button><button type="button" class="btn" data-act="dup" data-i="${i}">Duplicate</button></div>
        ${tres(tests[c.id])}
        ${fld('Tapping this tile opens', `<select class="inp" data-f="tap" data-i="${i}"><option value="">This camera</option>${d.cams.filter((x, k) => k !== i).map(x => `<option value="${esc(x.id)}" ${c.tap === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`)}
      </div>`;
    };
    const TYPES = [['frigate', 'Frigate camera', 'A camera Frigate already records'], ['snapshot', 'Snapshot URL', 'A still-picture address, refreshed every few seconds'],
      ['mjpeg', 'MJPEG video URL', 'A motion-JPEG video address']];
    const tres = r => !r ? '' : r.busy ? '<div class="cetest muted">Testing…</div>' : r.ok
      ? `<div class="cetest">${r.image ? `<img src="${r.image}" alt="Camera preview">` : ''}<div>✅ ${r.width && r.height ? `${r.width} × ${r.height} · ` : ''}${esc(r.codec || '')}${r.note ? ' · ' + esc(r.note) : ''}</div>${r.warning ? `<div class="err">⚠️ ${esc(r.warning)}</div>` : ''}</div>`
      : `<div class="cetest err">⚠️ ${esc(r.error || 'Test failed')}</div>`;
    const runTest = async (cam, login, set) => {
      set({ busy: true }); draw();
      try { set(await POST('/api/cameras/test', { camera: cam, login: login || {} })); } catch (x) { set({ ok: false, error: x.message }); }
      draw();
    };
    const addView = () => {
      if (add.step === 'type') return `<div class="cesec"><b>Add a camera</b><p class="faint" style="margin:0 0 .625rem">Pick the kind of camera.</p><div class="cetypes">
        ${TYPES.map(([t, l, h]) => { const off = t === 'frigate' && !S.settings.frigate; return `<button type="button" class="cetype" data-act="atype" data-t="${t}" ${off ? 'disabled' : ''}><b>${l}</b><span class="muted">${off ? 'Connect Frigate first (Settings → Cameras)' : h}</span></button>`; }).join('')}
        <button type="button" class="cetype" disabled><b>RTSP, ONVIF or HLS</b><span class="muted">Coming in a later update</span></button></div>
        <div class="row" style="margin-top:.75rem"><button type="button" class="btn" data-act="acancel">‹ Back to cameras</button></div></div>`;
      const c = add.cam, t = c.type, chips = t === 'frigate' && disc && disc.ok ? `<div class="cechips">${disc.cameras.map(x => `<button type="button" class="btn sm ${c.frigate === x.name ? 'on' : ''}" data-act="apick" data-n="${esc(x.name)}">${esc(x.name)}</button>`).join('')}</div>` : t === 'frigate' && disc && !disc.ok ? `<div class="faint" style="margin-top:.375rem">${esc(disc.error)}</div>` : '';
      const af = (f, val, ph, type) => `<input class="inp" data-ownenter data-af="${f}" ${type ? `type="${type}" autocomplete="new-password"` : 'autocomplete="off"'} value="${esc(val || '')}" placeholder="${esc(ph || '')}" autocapitalize="off" spellcheck="false">`;
      return `<div class="cesec"><b>Add a camera · ${esc(TYPES.find(x => x[0] === t)[1])}</b>
        ${fld('Name', af('name', c.name, 'e.g. Front door'))}
        ${t === 'frigate' ? fld('Frigate camera', af('frigate', c.frigate, 'e.g. front_door') + chips) : ''}
        ${t !== 'frigate' ? fld(t === 'mjpeg' ? 'MJPEG video URL' : 'Snapshot URL', af('url', c.url, t === 'mjpeg' ? 'http://192.168.x.x/video.mjpg' : 'http://192.168.x.x/snapshot.jpg') + '<div class="faint" style="margin-top:.375rem">No usernames or passwords in the URL. Use the boxes below.</div>')
          + `<div class="two2">${fld('Username <span class="muted">(if needed)</span>', af('user', add.login.user, ''))}${fld('Password', af('password', add.login.password, '', 'password'))}</div>` : ''}
        ${tres(add.test)}
        <div class="row" style="margin-top:.75rem;flex-wrap:wrap"><button type="button" class="btn" data-act="aback">‹ Back</button><div class="grow"></div><button type="button" class="btn" data-act="atest">Test</button><button type="button" class="btn primary" data-act="aadd">Add camera</button></div></div>`;
    };
    const draw = () => {
      const sc = body.scrollTop;
      const sv = $('#ceSave', m); if (sv) sv.hidden = !!add;
      if (add) { body.innerHTML = addView(); body.scrollTop = sc; return; }
      body.innerHTML = `
        <div class="cesec"><div class="cegrid">${fld('Layout', seg('preset', null, CAMLAYOUTS, d.layout.preset))}${fld('Default video', seg('mode', null, [['live', 'Live video'], ['snapshot', 'Snapshots (lighter)']], d.mode))}
          ${d.layout.preset === 'big' ? fld('Big camera', `<select class="inp" data-f="big"><option value="">First in the list</option>${d.cams.filter(c => c.enabled !== false).map(c => `<option value="${esc(c.id)}" ${d.layout.big === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`) : ''}</div>
          <div class="faint cehint">Auto picks 1, 2 × 1, 2 × 2 or 3 × 3 from the cameras shown. On a phone the cameras stack in one column.</div></div>
        <div class="cesec"><div class="row" style="align-items:center"><b>Cameras</b><div class="grow"></div><button type="button" class="btn sm" data-act="import">${discBusy ? 'Looking…' : 'Import from Frigate'}</button><button type="button" class="btn sm primary" data-act="add">+ Add camera</button></div>
        ${disc ? (disc.ok ? `<div class="cefound"><div class="muted">Found in Frigate:</div>${disc.cameras.map(x => { const have = d.cams.some(c => (c.frigate || c.id) === x.name && (c.source || 'frigate') === 'frigate'); return `<div class="row" style="align-items:center"><span style="flex:1">${esc(x.name)}${x.enabled ? '' : ' <span class="faint">(disabled in Frigate)</span>'}</span>${have ? '<span class="faint">Added</span>' : `<button type="button" class="btn sm" data-act="addf" data-n="${esc(x.name)}">Add</button>`}</div>`; }).join('') || '<div class="faint">No cameras found.</div>'}</div>` : `<div class="cefound faint">${esc(disc.error)}</div>`) : ''}
        <div id="ceList">${d.cams.map((c, i) => `<div class="cerow ${c.enabled === false ? 'off' : ''} ${open === i ? 'open' : ''}">
          <div class="cehead"><div class="cemv"><button type="button" class="btn sm" data-act="up" data-i="${i}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="btn sm" data-act="down" data-i="${i}" aria-label="Move down" ${i === d.cams.length - 1 ? 'disabled' : ''}>↓</button></div>
            <input class="inp cename" data-ownenter data-f="name" data-i="${i}" value="${esc(c.name)}" maxlength="60" aria-label="Camera name">
            <button type="button" class="btn sm ${c.enabled === false ? '' : 'on'}" data-act="vis" data-i="${i}" aria-pressed="${c.enabled !== false}">${c.enabled === false ? 'Hidden' : 'Shown'}</button>
            <button type="button" class="btn sm" data-act="open" data-i="${i}" aria-expanded="${open === i}">${open === i ? 'Close ▴' : 'Settings ▾'}</button>
            ${delAsk === i ? `<button type="button" class="btn sm danger" data-act="del" data-i="${i}">Remove?</button>` : `<button type="button" class="btn sm" data-act="delask" data-i="${i}" aria-label="Remove camera" title="Remove">${I.close}</button>`}</div>
          ${open === i ? detail(c, i) : ''}</div>`).join('') || '<div class="empty">No cameras yet. Add one, or import from Frigate.</div>'}</div></div>`;
      body.scrollTop = sc;
    };
    const nextId = base => { let id = base, k = 2; while (d.cams.some(c => c.id === id)) id = base + '_' + k++; return id; };
    const blank = (name, fr) => ({ id: nextId(fr || 'cam'), name: name || 'Camera', enabled: true, type: 'frigate', source: 'frigate', frigate: fr || '', stream: fr || '', sub: fr ? fr + '_sub' : '', url: '', url_kind: 'jpeg', tile: 'standard', full: 'main', fit: 'cover', live: 'inherit', audio: false, rotate: 0, tap: '' });
    const setMsg = t => { $('#ceMsg', m).textContent = t || ''; };
    body.addEventListener('click', async e => {
      const sg = e.target.closest('.seg button'); if (sg) {
        const f = sg.parentNode.dataset.f, i = sg.parentNode.dataset.i, v = sg.dataset.v;
        if (f === 'preset') d.layout.preset = v; else if (f === 'mode') d.mode = v;
        else { const c = d.cams[+i]; c[f] = f === 'rotate' ? +v : f === 'audio' ? v === 'true' : v;
          if (f === 'type') { c.source = { frigate: 'frigate', rtsp: 'go2rtc', snapshot: 'url', mjpeg: 'url' }[v]; if (c.source === 'url') c.url_kind = v === 'mjpeg' ? 'mjpeg' : 'jpeg'; if (v === 'frigate' && !c.frigate) c.frigate = c.id; delete tests[c.id]; } }
        return draw();
      }
      const b = e.target.closest('[data-act]'); if (!b) return; const i = +b.dataset.i, a = b.dataset.act;
      if (a !== 'del' && a !== 'delask') delAsk = -1;
      if (a === 'up' || a === 'down') { const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= d.cams.length) return; [d.cams[i], d.cams[j]] = [d.cams[j], d.cams[i]]; if (open === i) open = j; else if (open === j) open = i; }
      else if (a === 'vis') d.cams[i].enabled = d.cams[i].enabled === false;
      else if (a === 'open') open = open === i ? -1 : i;
      else if (a === 'delask') delAsk = i;
      else if (a === 'lclear') d.cams[i].login = { clear: true };
      else if (a === 'lundo') delete d.cams[i].login;
      else if (a === 'ctest') { const c = d.cams[i]; return runTest(c, c.login && c.login.password ? c.login : (c.login && c.login.clear ? { clear: true } : ('user' in (c.login || {}) ? { user: c.login.user } : {})), r => { tests[c.id] = r; }); }
      else if (a === 'dup') { if (d.cams.length >= 16) return setMsg('That is the most cameras (16).'); const c = JSON.parse(JSON.stringify(d.cams[i])), had = c.has_credentials || (c.login && c.login.password); delete c.login; c.has_credentials = false; c.id = nextId(c.id); c.name = (c.name + ' copy').slice(0, 60); d.cams.splice(i + 1, 0, c); open = i + 1; draw(); return setMsg(had ? 'Copied. Enter the login for the copy.' : 'Copied.'); }
      else if (a === 'del') { delAsk = -1; const was = d.cams[i]; d.cams.splice(i, 1); d.cams.forEach(c => { if (c.tap === was.id) c.tap = ''; }); if (d.layout.big === was.id) d.layout.big = ''; open = -1; }
      else if (a === 'add') { if (d.cams.length >= 16) return setMsg('That is the most cameras (16).'); add = { step: 'type' }; body.scrollTop = 0; }
      else if (a === 'acancel') add = null;
      else if (a === 'aback') add = { step: 'type' };
      else if (a === 'atype') {
        const t = b.dataset.t, c = blank('Camera ' + (d.cams.length + 1)); c.type = t; c.source = t === 'frigate' ? 'frigate' : 'url'; c.url_kind = t === 'mjpeg' ? 'mjpeg' : 'jpeg'; c.frigate = '';
        add = { step: 'fields', cam: c, login: { user: '', password: '' }, test: null };
        if (t === 'frigate' && !disc) { draw(); try { disc = await GET('/api/cameras/discover'); } catch (x) { disc = { ok: false, error: 'Could not reach Frigate right now.' }; } }
      }
      else if (a === 'apick') { const c = add.cam, n = b.dataset.n; c.frigate = n; if (!c.name || /^Camera \d+$/.test(c.name)) c.name = n.replace(/_/g, ' '); add.test = null; }
      else if (a === 'atest') { const c = add.cam; return runTest({ ...c, id: 'new_' + Date.now().toString(36) }, add.login.password ? add.login : {}, r => { add.test = r; }); }
      else if (a === 'aadd') {
        const c = add.cam; c.name = String(c.name || '').trim();
        if (!c.name) return setMsg('Give the camera a name.');
        if (c.type === 'frigate') { if (!c.frigate.trim()) return setMsg('Pick or type the Frigate camera name.'); c.frigate = c.frigate.trim(); c.id = nextId(c.frigate); c.stream = c.frigate; c.sub = disc && disc.ok && disc.streams.includes(c.frigate + '_sub') ? c.frigate + '_sub' : ''; }
        else { if (!String(c.url || '').trim()) return setMsg('Enter the camera URL.'); c.url = c.url.trim(); c.id = nextId('cam'); if (add.login.password) c.login = { user: add.login.user.trim(), password: add.login.password }; }
        d.cams.push(c); open = -1; add = null; draw(); return setMsg('Added. Tap Save to keep it.');
      }
      else if (a === 'addf') { if (d.cams.length >= 16) return setMsg('That is the most cameras (16).'); d.cams.push(blank(b.dataset.n.replace(/_/g, ' '), b.dataset.n)); }
      else if (a === 'pick') { const c = d.cams[i]; c[b.dataset.k] = b.dataset.n; if (b.dataset.k === 'frigate') { if (!c.stream || c.stream === c.id) c.stream = b.dataset.n; if (!c.sub && disc.streams.includes(b.dataset.n + '_sub')) c.sub = b.dataset.n + '_sub'; } }
      else if (a === 'import') {
        if (discBusy) return; discBusy = true; draw();
        try { disc = await GET('/api/cameras/discover'); } catch (x) { disc = { ok: false, error: 'Could not reach Frigate right now.' }; }
        discBusy = false;
      }
      setMsg(''); draw();
    });
    body.addEventListener('input', e => { const t = e.target;
      if (add && t.dataset.af) { const k = t.dataset.af; if (k === 'user' || k === 'password') add.login[k] = t.value; else add.cam[k] = t.value; add.test = null; return; }
      const f = t.dataset.f;
      if ((f === 'luser' || f === 'lpass') && t.dataset.i != null) { const c = d.cams[+t.dataset.i]; c.login = { ...(c.login || {}), [f === 'luser' ? 'user' : 'password']: t.value }; delete tests[c.id]; return; } if (!f || t.dataset.i == null || t.tagName === 'SELECT') return; d.cams[+t.dataset.i][f] = t.value; });
    body.addEventListener('change', e => { const t = e.target; if (t.tagName !== 'SELECT') return; if (t.dataset.f === 'big') d.layout.big = t.value; else d.cams[+t.dataset.i][t.dataset.f] = t.value; });
    $('#ceSave', m).onclick = async () => {
      const bad = d.cams.find(c => !String(c.name || '').trim()); if (bad) { setMsg('Every camera needs a name.'); return; }
      d.cams.forEach(c => { c.name = c.name.trim(); if (c.source === 'frigate' && !String(c.frigate || '').trim()) c.frigate = c.id; });
      try { S.settings = await PUT('/api/settings', { cameras: d.cams, camera_layout: d.layout, camera_mode: d.mode }); } catch (x) { setMsg(x.message); return; }
      m.close(); toast('Cameras saved');
      if (S.tab === 'cameras') { Cams.stopAll(); Cams.render(); } else if (S.tab === 'settings') Settings.render();
    };
    draw();
  },
};

/* ---- Settings → Appearance → Tabs (v=56): household tab order + visibility; Settings itself is always shown ---- */
const TabsCard = {
  mount(el) { if (!el) return; TabsCard.el = el; TabsCard.d = JSON.parse(JSON.stringify(Tabs.cfg())); TabsCard.msg = ''; TabsCard.draw(); },
  draw() {
    const el = TabsCard.el, d = TabsCard.d, vis = d.order.filter(x => !d.hidden.includes(x)), dirty = JSON.stringify(d) !== JSON.stringify(Tabs.cfg());
    el.innerHTML = `<h3>Tabs</h3><p class="muted" style="margin-top:0">Choose which tabs show, and their order, on every screen in the house. A hidden tab stops its background work. It hides the tab only: it doesn’t lock anyone out.</p>
      <div class="tbprev" aria-label="Preview">${vis.map(k => `<span class="tbp">${ico(k)}<small>${esc(Tabs.label(k))}</small></span>`).join('')}<span class="tbp lock">${ico('settings')}<small>Settings</small></span></div>
      <div class="tblist">${d.order.map((k, i) => { const on = !d.hidden.includes(k), last = on && vis.length === 1; return `<div class="tbrow ${on ? '' : 'off'}">
        <div class="cemv"><button type="button" class="btn sm" data-tb="up" data-i="${i}" aria-label="Move ${esc(Tabs.label(k))} up" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="btn sm" data-tb="down" data-i="${i}" aria-label="Move ${esc(Tabs.label(k))} down" ${i === d.order.length - 1 ? 'disabled' : ''}>↓</button></div>
        <span class="tbico">${ico(k)}</span><b class="tbname">${esc(Tabs.label(k))}</b>
        <button type="button" class="btn tbtog ${on ? 'on' : ''}" data-tb="tog" data-i="${i}" role="switch" aria-checked="${on}" ${last ? 'disabled title="At least one tab must stay on"' : ''}>${on ? 'Shown' : 'Hidden'}</button></div>`; }).join('')}
        <div class="tbrow locked"><div class="cemv"></div><span class="tbico">${ico('settings')}</span><b class="tbname">Settings</b><span class="muted tblock">Always shown</span></div></div>
      ${vis.length === 1 ? '<p class="faint" style="margin:.5rem 0 0">At least one tab must stay on.</p>' : ''}
      <div class="row" style="margin-top:.875rem;align-items:center;flex-wrap:wrap"><button type="button" class="btn" data-tb="all">Show all</button><div class="grow"></div><button type="button" class="btn primary" data-tb="save" ${dirty ? '' : 'disabled'}>Save tabs</button></div>
      <p class="grow2 ${TabsCard.err ? 'err' : 'muted'}" style="margin:.5rem 0 0" aria-live="polite">${esc(TabsCard.msg || '')}</p>`;
    $$('[data-tb]', el).forEach(b => b.onclick = () => TabsCard.act(b.dataset.tb, +b.dataset.i));
  },
  async act(a, i) {
    const d = TabsCard.d; TabsCard.msg = ''; TabsCard.err = false;
    if (a === 'up' || a === 'down') { const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= d.order.length) return; [d.order[i], d.order[j]] = [d.order[j], d.order[i]]; }
    else if (a === 'tog') { const k = d.order[i]; if (d.hidden.includes(k)) d.hidden = d.hidden.filter(x => x !== k); else if (d.order.length - d.hidden.length > 1) d.hidden.push(k); }
    else if (a === 'all') d.hidden = [];
    else if (a === 'save') {
      try { await Tabs.save({ order: d.order, hidden: d.hidden }); TabsCard.d = JSON.parse(JSON.stringify(Tabs.cfg())); TabsCard.msg = 'Saved. Every screen updates within a minute.'; }
      catch (x) { TabsCard.msg = x.message; TabsCard.err = true; }
    }
    TabsCard.draw();
  },
};

/* ---- Settings → Cameras → Connect Frigate (v=55): address + viewer login; password stored encrypted, env file wins ---- */
const Frig = {
  body(f) {
    const env = f.env || {}, all = env.url && env.user && env.password, lock = k => env[k] ? 'disabled' : '';
    return `<p class="gstat" style="margin-top:0">${f.configured ? '✅ Connected' : '⚪ Not connected'}${all ? '<span class="muted">Set in the hub’s env file, so it can’t be changed here.</span>' : (env.url || env.user || env.password) ? '<span class="muted">Some fields are set in the hub’s env file.</span>' : ''}</p>
      <div class="field"><label>Frigate address</label><input class="inp" id="fgU" value="${esc(f.url || '')}" placeholder="http://192.168.x.x:5000" autocomplete="off" autocapitalize="off" spellcheck="false" ${lock('url')}></div>
      <div class="two2"><div class="field"><label>Viewer username</label><input class="inp" id="fgN" value="${esc(f.user || '')}" autocomplete="off" autocapitalize="off" spellcheck="false" ${lock('user')}></div>
        <div class="field"><label>Password${f.has_password && !env.password ? ' <span class="muted">(saved)</span>' : ''}</label><input class="inp" id="fgP" type="password" autocomplete="new-password" placeholder="${env.password ? '•••••••• (env file)' : f.has_password ? '•••••••• (saved)' : ''}" ${lock('password')}></div></div>
      <p class="faint" style="margin:.125rem 0 .75rem">Use a Frigate viewer account. The password is stored encrypted on the hub and never shown again.${f.has_password && !env.password ? ' Leave it blank to keep the saved one.' : ''}</p>
      <div class="row" style="align-items:center;flex-wrap:wrap"><button class="btn" id="fgTest" type="button">Test connection</button>${all ? '' : '<button class="btn primary" id="fgSave" type="button">Save</button>'}</div>
      <p id="fgMsg" class="grow2" style="margin:.625rem 0 0" aria-live="polite"></p>`;
  },
  wire(f) {
    const msg = (t, cls) => { const el = $('#fgMsg'); if (el) { el.className = 'grow2 ' + (cls || ''); el.textContent = t; } };
    const vals = () => ({ url: $('#fgU').value.trim(), user: $('#fgN').value.trim(), password: $('#fgP').value });
    $('#fgTest').onclick = async () => {
      msg('Testing…', 'muted');
      try { const r = await POST('/api/frigate/test', vals()); r.ok ? msg(`✅ Frigate answered: ${r.cameras} camera${r.cameras === 1 ? '' : 's'} found.${r.warning ? ' ⚠️ ' + r.warning : ''}`) : msg('⚠️ ' + r.error, 'err'); }
      catch (x) { msg('⚠️ ' + x.message, 'err'); }
    };
    if ($('#fgSave')) $('#fgSave').onclick = async () => {
      try { await PUT('/api/frigate/config', vals()); toast('Frigate connection saved'); Settings.render(); } catch (x) { msg('⚠️ ' + x.message, 'err'); }
    };
  },
};

/* ================= SETTINGS ================= */
/* v=57 calendar connections (Settings → Calendar & Accounts → Other calendars). Rendered from the provider catalog
   (/api/integrations/providers): every provider declares its steps and fields, so this code has no per-provider screens.
   New providers are read-only. Links, usernames and passwords go to the hub's encrypted store and never come back. */
const CalAcc = {
  el: null, list: [], cat: null, st: null,
  REFRESH: [[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 hr'], [180, '3 hr']],
  async mount(el, list) {
    CalAcc.el = el; CalAcc.list = list || []; CalAcc.draw();
    if (!CalAcc.cat) { try { CalAcc.cat = (await GET('/api/integrations/providers?kind=calendar')).providers.filter(p => p.id !== 'google'); } catch (x) { CalAcc.cat = []; } }
  },
  sub(c) {
    if (c.provider === 'ics') return c.host ? esc(c.host) : 'Calendar link';
    const n = (c.calendars || []).filter(k => k.on).length;
    return `${esc(c.provider_name)} · ${n} calendar${n === 1 ? '' : 's'}`;
  },
  draw() {
    const el = CalAcc.el; if (!el || !el.isConnected) return;
    $('#ccList', el).innerHTML = CalAcc.list.map(c => `<button type="button" class="ccrow" data-cc="${esc(c.id)}"><span class="dot" style="background:${esc(c.color)}"></span>
      <span class="ccmain"><b>${esc(c.name)}</b><span class="faint">${CalAcc.sub(c)}${c.on ? '' : ' · hidden'}</span>${c.status && !c.status.ok ? `<span class="err">⚠️ ${esc(c.status.error)}</span>` : ''}</span><span class="muted">Edit ›</span></button>`).join('')
      || '<span class="muted">None yet. Add iCloud, a CalDAV server or any calendar link.</span>';
    $$('[data-cc]', el).forEach(b => b.onclick = () => CalAcc.open(CalAcc.list.find(c => c.id === b.dataset.cc)));
    $('#ccAdd', el).onclick = () => CalAcc.open(null);
  },
  async reload() {
    try { CalAcc.list = (await GET('/api/calendar/connections')).connections; S.settings.cal_connections = CalAcc.list; } catch (x) {}
    CalAcc.draw();
  },
  open(conn) {
    if (!CalAcc.cat) return toast('One moment…');
    const st = CalAcc.st = { conn, step: conn ? 'form' : 'type', p: conn ? CalAcc.cat.find(p => p.id === conn.provider) : null, v: {}, test: null, cals: conn ? (conn.calendars || []).map(k => ({ ...k })) : [], adv: false, del: 0 };
    if (conn) st.v = { name: conn.name, color: conn.color, refresh_min: conn.refresh_min, on: conn.on, server: conn.server || '' };
    st.m = modal('<div id="ccM"></div>', { wide: true, onClose: () => { CalAcc.st = null; } });
    CalAcc.paint();
  },
  fieldsOf(p) { return (p.setup.fields || []); },
  paint() {
    const st = CalAcc.st; if (!st) return; const box = $('#ccM', st.m); const p = st.p;
    if (st.step === 'type') {
      box.innerHTML = `<h2>Add a calendar</h2><div class="mbody"><p class="faint" style="margin-top:0">These calendars are read-only on the hub. New events still go to Google Calendar.</p><div class="cetypes">
        ${CalAcc.cat.map(x => `<button type="button" class="cetype" data-pt="${x.id}"><b>${esc(x.name)}</b><span class="muted">${esc(x.blurb || '')}</span></button>`).join('')}</div></div>
        <div class="mfoot"><button class="btn" data-close>Cancel</button></div>`;
      $$('[data-pt]', box).forEach(b => b.onclick = () => { st.p = CalAcc.cat.find(x => x.id === b.dataset.pt); st.step = 'form'; st.v = { color: COLORS[(CalAcc.list.length + 6) % COLORS.length], refresh_min: 15, on: true }; CalAcc.paint(); });
      $$('[data-close]', box).forEach(b => b.onclick = () => st.m.close());
      return;
    }
    const edit = !!st.conn, fs = CalAcc.fieldsOf(p), adv = fs.filter(f => f.advanced), main = fs.filter(f => !f.advanced);
    const savedPh = f => edit && f.secret && (f.key === 'password' ? st.conn.has_login : f.key === 'url' ? st.conn.has_link : f.key === 'username' && st.conn.has_login) ? 'Saved. Leave blank to keep' : (f.placeholder || '');
    const inp = f => `<div class="field"><label>${esc(f.label)}</label><input class="inp" data-ownenter data-cf="${f.key}" type="${f.type === 'password' ? 'password' : f.type === 'url' ? 'url' : f.type === 'email' ? 'email' : 'text'}" ${f.type === 'password' ? 'autocomplete="new-password"' : 'autocomplete="off"'} autocapitalize="off" spellcheck="false" value="${esc(f.secret ? (st.v[f.key] || '') : (st.v[f.key] ?? ''))}" placeholder="${esc(savedPh(f))}"></div>`;
    const steps = (p.setup.steps || []).map(s => `<li>${esc(s.text)}${s.link ? ` <a href="${esc(s.link)}" target="_blank" rel="noopener">Open ›</a>` : ''}</li>`).join('');
    const t = st.test;
    const tres = !t ? '' : t.busy ? '<div class="cetest muted">Testing…</div>' : t.ok ? `<div class="cetest">✅ ${esc(t.summary || 'Works')}</div>` : `<div class="cetest err">⚠️ ${esc(t.error || 'Test failed')}</div>`;
    const picker = p.setup.picker && st.cals.length ? `<div class="field"><label>Calendars to show</label><div class="cclist">${st.cals.map((k, i) => `<button type="button" class="btn ccpick ${k.on ? 'on' : ''}" data-ck="${i}"><span class="dot" style="background:${esc(k.color || st.v.color)}"></span>${esc(k.name)}</button>`).join('')}</div></div>` : '';
    box.innerHTML = `<h2>${edit ? esc(st.conn.name) : 'Add · ' + esc(p.name)}</h2>
      <div class="mbody">${steps ? `<details class="ccsteps" ${edit ? '' : 'open'}><summary>What you need</summary><ol>${steps}</ol></details>` : ''}${main.map(inp).join('')}
      ${adv.length ? (st.adv || (edit && st.conn.has_login) ? adv.map(inp).join('') + (edit && st.conn.has_login ? '<button type="button" class="btn sm" data-ca="clear">Remove saved login</button>' : '') : '<button type="button" class="btn sm" data-ca="adv">Needs a login?</button>') : ''}
      ${tres}${picker}
      <div class="field"><label>Name</label><input class="inp" data-ownenter data-cv="name" value="${esc(st.v.name || '')}" placeholder="${esc((t && t.name) || 'e.g. School')}"></div>
      <div class="field"><label>Color</label><div class="swatches">${COLORS.map(c => `<span class="sw ${c === st.v.color ? 'on' : ''}" data-c="${c}" style="background:${c}"></span>`).join('')}</div></div>
      <div class="field"><label>Check for changes every</label><div class="seg" id="ccRef">${CalAcc.REFRESH.map(([v, l]) => `<button type="button" data-r="${v}" class="${st.v.refresh_min === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${edit ? `<div class="field"><label>On the calendar</label><div class="seg" id="ccOn"><button type="button" data-o="1" class="${st.v.on ? 'on' : ''}">Shown</button><button type="button" data-o="0" class="${st.v.on ? '' : 'on'}">Hidden</button></div></div>` : ''}
      </div>
      <div class="mfoot" style="flex-wrap:wrap">${edit ? `<button class="btn danger" data-ca="del">${st.del ? 'Tap again to remove' : 'Remove'}</button>` : `<button class="btn" data-ca="back">‹ Back</button>`}<div class="grow"></div>
        <button class="btn" data-ca="test">Test</button><button class="btn primary" data-ca="save">${edit ? 'Save' : 'Add calendar'}</button></div>`;
    const keep = () => { $$('[data-cf]', box).forEach(i => st.v[i.dataset.cf] = i.value); $$('[data-cv]', box).forEach(i => st.v[i.dataset.cv] = i.value); };
    $$('.sw', box).forEach(x => x.onclick = () => { keep(); st.v.color = x.dataset.c; CalAcc.paint(); });
    $$('#ccRef button', box).forEach(b => b.onclick = () => { keep(); st.v.refresh_min = +b.dataset.r; CalAcc.paint(); });
    $$('#ccOn button', box).forEach(b => b.onclick = () => { keep(); st.v.on = b.dataset.o === '1'; CalAcc.paint(); });
    $$('[data-ck]', box).forEach(b => b.onclick = () => { keep(); const k = st.cals[+b.dataset.ck]; k.on = !k.on; CalAcc.paint(); });
    const body = () => { keep(); const b = { provider: p.id, name: st.v.name || (t && t.name) || '', color: st.v.color, refresh_min: st.v.refresh_min, on: st.v.on !== false };
      if (edit) b.id = st.conn.id;
      fs.forEach(f => { if (st.v[f.key] !== undefined && st.v[f.key] !== '') b[f.key] = st.v[f.key].trim(); });
      if (st.clear) b.clear_login = true;
      if (p.setup.picker) b.calendars = st.cals; return b; };
    $$('[data-ca]', box).forEach(b => b.onclick = async () => {
      const a = b.dataset.ca;
      if (a === 'back') { keep(); st.step = 'type'; st.test = null; st.cals = []; return CalAcc.paint(); }
      if (a === 'adv') { keep(); st.adv = true; return CalAcc.paint(); }
      if (a === 'clear') { keep(); st.clear = true; st.v.username = st.v.password = ''; toast('Login will be removed when you save'); return; }
      if (a === 'del') { if (!st.del) { st.del = 1; CalAcc.paint(); setTimeout(() => { if (CalAcc.st === st) { st.del = 0; CalAcc.paint(); } }, 4000); return; }
        try { await DEL('/api/calendar/connections/' + encodeURIComponent(st.conn.id)); st.m.close(); toast('Calendar removed'); CalAcc.reload(); } catch (x) { toast(x.message); } return; }
      if (a === 'test') {
        const q = body(); st.test = { busy: true }; CalAcc.paint();
        try { st.test = await POST('/api/calendar/connections/test', q); } catch (x) { st.test = { ok: false, error: x.message }; }
        if (st.test.ok && p.setup.picker) { const was = new Map(st.cals.map(k => [k.id, k.on])); st.cals = (st.test.calendars || []).map(k => ({ ...k, on: was.has(k.id) ? was.get(k.id) : true })); }
        return CalAcc.paint();
      }
      if (a === 'save') {
        const q = body();
        if (p.setup.picker && !st.cals.length) { st.test = { ok: false, error: 'Tap Test first so the hub can find your calendars.' }; return CalAcc.paint(); }
        try { await POST('/api/calendar/connections', q); st.m.close(); toast(edit ? 'Saved' : 'Calendar added'); CalAcc.reload(); } catch (x) { st.test = { ok: false, error: x.message }; CalAcc.paint(); }
      }
    });
  },
};
window.CalAcc = CalAcc;

/* v=57 Google Calendar guided setup (shown only while Google is not connected). Default path: a service account, whose JSON key
   is pasted here and kept in the hub's encrypted store (a key file at GOOGLE_SA_FILE still wins). Option: the household's
   own Google Cloud OAuth client, with the Publish-to-production step spelled out. Steps come from the provider catalog. */
const GSetup = {
  path: 'service_account', key: '', cal: '',
  async mount(el, g) {
    GSetup.el = el; GSetup.g = g; GSetup.cal = GSetup.cal || g.sa_calendar_id || '';
    if (!GSetup.meta) { try { GSetup.meta = (await GET('/api/integrations/providers?kind=calendar')).providers.find(p => p.id === 'google'); } catch (x) { GSetup.meta = null; } }
    GSetup.draw();
  },
  steps(p) { const x = GSetup.meta && GSetup.meta.setup.paths[p]; return x ? `<ol class="gsteps">${x.steps.map(s => `<li>${esc(s.text)}${s.link ? ` <a href="${esc(s.link)}" target="_blank" rel="noopener">Open ›</a>` : ''}</li>`).join('')}</ol>` : ''; },
  draw() {
    const el = GSetup.el, g = GSetup.g; if (!el || !el.isConnected) return;
    const sa = GSetup.path === 'service_account';
    el.innerHTML = `<p class="muted" style="margin-top:0">Two-way: the hub shows and adds events on one Google calendar. Easiest from a laptop: open <code>${esc(location.origin)}/#settings</code>.</p>
      <div class="seg gpath"><button type="button" data-gp="service_account" class="${sa ? 'on' : ''}">Service account</button><button type="button" data-gp="oauth" class="${sa ? '' : 'on'}">Own Google sign-in</button></div>
      ${sa ? `<p class="faint"><b>Recommended.</b> No sign-in screen and it never expires. Takes about 10 minutes in Google Cloud.</p>${GSetup.steps('service_account')}
        ${g.key_file ? `<p class="err">A key file is on the hub at <code>${esc(g.key_path || 'google-sa.json')}</code>, so a pasted key is not used. Fix or remove that file.</p>` : `
        <div class="field"><label>Service-account key (.json)</label><textarea class="inp" id="gKey" rows="4" data-ownenter autocomplete="off" autocapitalize="off" spellcheck="false" placeholder='{"type": "service_account", …}'>${esc(GSetup.key)}</textarea>
          <div class="row" style="margin-top:.5rem"><label class="btn sm" style="flex:none">Load .json file<input type="file" id="gKeyFile" accept=".json,application/json" hidden></label><span class="faint">The key is stored encrypted and never shown again.</span></div></div>
        <div class="field"><label>Calendar ID</label><input class="inp" id="gCal" data-ownenter autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(GSetup.cal)}" placeholder="…@group.calendar.google.com"></div>
        <div class="mfoot" style="justify-content:flex-start"><button class="btn primary" id="gKeySave">Save key and connect</button></div>`}`
      : `<p class="faint">Uses a sign-in client from your own Google Cloud project.</p>${GSetup.steps('oauth')}
        <div class="field"><label>OAuth client ID</label><input class="inp" id="gId" value="${esc(g.client_id)}" placeholder="xxxx.apps.googleusercontent.com"></div>
        <div class="field"><label>OAuth client secret ${g.has_secret ? '(saved; leave blank to keep)' : ''}</label><input class="inp" id="gSec" type="password" autocomplete="new-password" placeholder="${g.has_secret ? '••••••••' : 'GOCSPX-…'}"></div>
        <div class="mfoot" style="justify-content:flex-start"><button class="btn" id="gSave">Save</button><button class="btn primary" id="gConn" ${g.client_id && g.has_secret ? '' : 'disabled style="opacity:.4"'}>Connect Google account</button></div>
        <div id="gStep2" class="hidden"><p>1. A Google sign-in tab opened (or <a id="gLink" target="_blank" rel="noopener" style="color:var(--accent2)">open it here</a>). Approve access.<br>2. Google then sends you to a <code>127.0.0.1</code> page that won't load. That's expected. Copy that page's full address from the address bar and paste it here:</p>
        <div class="row"><input class="inp" id="gCode" placeholder="http://127.0.0.1:8765/?state=…&code=…"><button class="btn primary" style="flex:none" id="gEx">Finish</button></div></div>`}`;
    $$('[data-gp]', el).forEach(b => b.onclick = () => { GSetup.keep(); GSetup.path = b.dataset.gp; GSetup.draw(); });
    if ($('#gKeyFile', el)) $('#gKeyFile', el).onchange = e => { const f = e.target.files[0]; if (!f) return; if (f.size > 20000) return toast('That file is too big to be a key'); const r = new FileReader(); r.onload = () => { GSetup.keep(); GSetup.key = String(r.result); GSetup.draw(); toast('Key loaded'); }; r.readAsText(f); };
    if ($('#gKeySave', el)) $('#gKeySave', el).onclick = async () => { GSetup.keep(); if (!GSetup.key.trim()) return toast('Paste the key first');
      try { const r = await POST('/api/google/sa-key', { key: GSetup.key, calendar_id: GSetup.cal }); GSetup.key = ''; toast('Connected as ' + r.sa_email); Settings.render(); } catch (x) { fail(x); } };
    if ($('#gSave', el)) {
      $('#gSave', el).onclick = async () => { try { await POST('/api/google/config', { client_id: $('#gId').value, client_secret: $('#gSec').value }); toast('Saved'); Settings.render(); } catch (x) { fail(x); } };
      $('#gConn', el).onclick = async () => { try { const r = await GET('/api/google/auth-url'); $('#gLink').href = r.url; $('#gStep2').classList.remove('hidden'); window.open(r.url, '_blank'); } catch (x) { fail(x); } };
      $('#gEx', el).onclick = async () => { try { const r = await POST('/api/google/exchange', { code: $('#gCode').value }); toast('Connected ' + (r.account || '')); Settings.render(); } catch (x) { fail(x); } };
    }
  },
  keep() { const k = $('#gKey', GSetup.el), c = $('#gCal', GSetup.el); if (k) GSetup.key = k.value; if (c) GSetup.cal = c.value; },
  /* picker for the one Google calendar the hub uses, offered when the name lookup can't decide */
  async pick() {
    let cals; try { cals = (await GET('/api/google/calendars')).calendars.filter(c => c.writable); } catch (x) { return fail(x); }
    const m = modal(`<h2>Choose the hub’s Google calendar</h2><div class="mbody"><p class="faint" style="margin-top:0">Events are shown from and added to this calendar.</p><div class="cclist2">${cals.map((c, i) => `<button type="button" class="ccrow" data-gk="${i}"><span class="dot" style="background:${esc(c.color)}"></span><span class="ccmain"><b>${esc(c.name)}</b></span></button>`).join('') || '<span class="muted">No calendars this login can change. Share one with “Make changes to events”.</span>'}</div></div><div class="mfoot"><button class="btn" data-close>Cancel</button></div>`);
    $$('[data-gk]', m).forEach(b => b.onclick = async () => { try { await PUT('/api/google/home', { id: cals[+b.dataset.gk].id }); m.close(); toast('Saved'); Settings.render(); } catch (x) { fail(x); } });
  },
};
window.GSetup = GSetup;

const COLORS = ['#ff7a90', '#ff9f5a', '#ffc857', '#7be0a6', '#5ec8ff', '#7c9cff', '#b388ff', '#ff8ad8', '#4dd4c6', '#c9d36a'];
const EMOJI = ['🦊', '🐻', '🐱', '🐶', '🐼', '🦁', '🐸', '🐵', '🦄', '🐙', '🐢', '🦉', '🐰', '🐨', '⭐', '🌸'];
const Settings = {
  async render() {
    if (S.settings.pin_set && !(await POST('/api/pin/check', { pin: S.pin })).ok) return Settings.askPin();
    const s = S.settings = await GET('/api/settings'); S.members = await GET('/api/members'); const g = s.google;
    if (S.tab !== 'settings') return;
    $('#main').innerHTML = `<section class="view"><div class="toolbar" id="setBar"><h1>Settings</h1></div><div class="panel glass scroll" style="display:block"><div class="setcats" id="setCats"></div><div class="settings">
      <div class="card" id="hhCard"><h3>Household</h3><div id="memList">${S.members.map(m => `<div class="person" data-mem="${m.id}" style="cursor:pointer">${avatar(m)}<div style="flex:1;font-size:1.25rem;font-weight:600">${esc(m.name)}</div><span class="muted">Edit ›</span></div>`).join('')}</div><button class="btn" data-action="addmember">${I.plus} Add person</button></div>
      <div class="card" id="gcalCard"><h3>Google Calendar</h3>${g.key_error ? `<p class="err">⚠️ ${esc(g.key_error)}</p>` : ''}${g.connected ? `<p class="gstat">${g.mode === 'service_account' ? '✅ Connected with a <b>service account</b> (never expires)<br><span class="muted">' + esc(g.sa_email) + '</span>' : '✅ Connected with Google sign-in' + (g.account ? ' as <b>' + esc(g.account) + '</b>' : '') + '<br><span class="muted">Sign-in mode. If Google signs the hub out every 7 days, publish your Google app to production, or use a service account.</span>'}</p><p id="gHome" class="grow2">📅 Calendar: <b>${esc(g.home?.name || '…')}</b></p><p class="muted grow2">All events are read from and saved to this one Google calendar.</p><p id="gCheck" class="muted grow2">Checking access…</p><div class="mfoot" style="justify-content:flex-start"><button class="btn" id="gRecheck">Re-check</button>${g.oauth_connected && g.mode !== 'service_account' ? '<button class="btn danger" id="gDisc">Disconnect sign-in</button>' : ''}${g.sa_source === 'stored' ? '<button class="btn danger" id="gKeyDel">Remove key</button>' : ''}</div>` :
        `<div id="gSetup"></div>`}</div>
      <div class="card" id="calsCard"><h3>Other calendars</h3><p class="muted" style="margin-top:0">iCloud, CalDAV and calendar links. Read-only, shown alongside Google.</p><div id="ccList" class="cclist2"></div><button class="btn" id="ccAdd">${I.plus} Add calendar</button></div>
      <div class="card" id="wxCard"><h3>Weather</h3><p>📍 ${s.weather.lat == null ? '<span class="muted">No location set — search for your city below</span>' : `<b>${esc(s.weather.name)}</b> <span class="muted">(${Number(s.weather.lat).toFixed(2)}, ${Number(s.weather.lon).toFixed(2)})</span>`}</p><div class="row"><input class="inp" id="wxQ" placeholder="Search a city"><button class="btn" style="flex:none" id="wxGo">Search</button></div><div id="wxRes" class="pick" style="margin-top:.625rem"></div>
        <div class="field" style="margin-top:.75rem"><label>Units</label><div class="seg" id="wxU"><button data-u="fahrenheit" class="${s.weather.units === 'fahrenheit' ? 'on' : ''}">°F</button><button data-u="celsius" class="${s.weather.units === 'celsius' ? 'on' : ''}">°C</button></div></div></div>
      <div class="card" id="dispCard"><h3>Display</h3>
        <div class="field"><label>Clock</label><div class="seg" data-set="clock24"><button data-v="false" class="${!s.clock24 ? 'on' : ''}">12-hour</button><button data-v="true" class="${s.clock24 ? 'on' : ''}">24-hour</button></div></div>
        <div class="field"><label>Week starts</label><div class="seg" data-set="week_start"><button data-v="0" class="${s.week_start === 0 ? 'on' : ''}">Sunday</button><button data-v="1" class="${s.week_start === 1 ? 'on' : ''}">Monday</button></div></div>
        <div class="field"><label>On-screen keyboard <span class="muted">(this device only)</span></label><div class="seg" id="oskPref">${[['on', 'On'], ['off', 'Off']].map(([v, l]) => `<button type="button" data-op="${v}" class="${oskPref() === v ? 'on' : ''}">${l}</button>`).join('')}</div><p class="faint" style="margin:.375rem 0 0">On: the hub keyboard opens for text fields and the device's own keyboard stays closed. Off: no hub keyboard; the device's own keyboard is used.</p></div>
        <div class="field"><label>UI scale <span class="muted">(this device only)</span></label><div class="seg" id="scalePref">${UiScale.OPTS.map(([v, l]) => `<button type="button" data-us="${v}" class="${UiScale.get() === v ? 'on' : ''}">${l}</button>`).join('')}</div><p class="faint" style="margin:.375rem 0 0">Auto scales the whole screen to fit. A preset makes everything bigger or smaller than Auto.</p></div>
        <div class="row"><div class="field"><label>Week/day view from (hour)</label><input class="inp nokb" type="number" min="0" max="12" id="dsh" value="${s.day_start_hour}"></div><div class="field"><label>to (hour)</label><input class="inp nokb" type="number" min="13" max="24" id="deh" value="${s.day_end_hour}"></div></div>
        <div class="field"><label>Return to calendar after idle (minutes, 0 = never)</label><input class="inp nokb" type="number" min="0" id="idle" value="${s.idle_return_min}"></div>
        <div class="field"><label>Meal slots</label><div class="pick" id="setMealSlots">${SLOTS.map(sl => `<button type="button" class="fchip ${Meals.activeSlots().includes(sl) ? 'on' : ''}" data-sms="${sl}" style="text-transform:capitalize">${sl}</button>`).join('')}</div></div></div>
      <div class="card" id="tabsCard"></div>
      <div class="card" id="nightCard"><h3>Night mode</h3>
        <div class="field"><div class="seg" id="nEn"><button data-v="1" class="${s.night.enabled ? 'on' : ''}">Auto-dim on</button><button data-v="0" class="${!s.night.enabled ? 'on' : ''}">Off</button></div></div>
        <div class="night-times"><div class="field"><label>Dim from</label><input class="inp" type="time" id="nS" value="${esc(s.night.start)}"></div><div class="field"><label>Until</label><input class="inp" type="time" id="nE" value="${esc(s.night.end)}"></div></div>
        <div class="field"><label>Darkness</label><div class="seg" id="nL">${[.5, .65, .75, .85, .95].map(l => `<button data-v="${l}" class="${s.night.level === l ? 'on' : ''}">${Math.round(l * 100)}%</button>`).join('')}</div></div>
        <button class="btn primary" id="nSave">Save display &amp; night settings</button></div>
      <div class="card" id="camCard"><h3>Cameras</h3><p class="muted" style="margin-top:0">${s.frigate ? 'Streaming from Frigate through this hub (read-only viewer account).' : 'Frigate isn’t connected. Connect it below, or add cameras by URL.'}</p>
        <div class="field"><label>Default video</label><div class="seg" data-set="camera_mode"><button data-v="&quot;live&quot;" class="${s.camera_mode === 'live' ? 'on' : ''}">Live video</button><button data-v="&quot;snapshot&quot;" class="${s.camera_mode === 'snapshot' ? 'on' : ''}">Snapshots (lighter)</button></div></div>
        <div class="camsum">${(s.cameras || []).map(c => `<div class="row" style="align-items:center"><span style="flex:1">${esc(c.name)}</span><span class="faint">${c.enabled === false ? 'hidden' : esc((c.source || 'frigate') === 'frigate' ? 'Frigate' : c.source === 'go2rtc' ? 'go2rtc' : 'URL')}</span></div>`).join('') || '<div class="faint">No cameras yet.</div>'}</div>
        <p class="faint" style="margin:.5rem 0">Layout: ${esc((CAMLAYOUTS.find(x => x[0] === (s.camera_layout || {}).preset) || CAMLAYOUTS[0])[1])}</p>
        <button class="btn primary" id="camEdit" type="button">Edit cameras &amp; layout</button></div>
      <div class="card" id="frigCard"><h3>Connect Frigate</h3>${Frig.body(s.frigate_cfg || {})}</div>
      <div class="card" id="plexCard"><h3>Music (Plex)</h3></div>
      <div class="card" id="jfCard"><h3>Music (Jellyfin)</h3></div>
      <div class="card" id="haCard"><h3>Speakers (Home Assistant)</h3></div>
      <div class="card" id="spCard"><h3>Spotify</h3></div>
      <div class="card" id="pinCard"><h3>Settings PIN</h3><p class="muted" style="margin-top:0">${s.pin_set ? 'A PIN protects this page.' : 'Optional: require a PIN to open Settings.'}</p><div class="row"><input class="inp nokb" type="password" inputmode="numeric" id="pinNew" autocomplete="new-password" data-lpignore="true" placeholder="New PIN (blank = none)"><button class="btn" style="flex:none" id="pinSave">Set PIN</button></div></div>
    </div></div></section>`;
    Settings.wire(s); PlexLink.card(); JellyfinLink.card(); HaLink.card(); SpotifyLink.card();
  },
  askPin() {
    $('#main').innerHTML = `<section class="view"><div class="panel glass" style="align-items:center;justify-content:center"><h2>Enter settings PIN</h2><div id="pinDots" style="font-size:2.5rem;letter-spacing:.75rem;min-height:3.5rem">&nbsp;</div>
      <div style="display:grid;grid-template-columns:repeat(3,6rem);gap:.75rem">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '✓'].map(k => `<button class="btn" style="height:5.375rem;font-size:1.875rem" data-pk="${k}">${k}</button>`).join('')}</div></div></section>`;
    let v = '';
    $$('[data-pk]').forEach(b => b.onclick = async () => {
      const k = b.dataset.pk;
      if (k === 'C') v = ''; else if (k === '✓') { const r = await POST('/api/pin/check', { pin: v }); if (r.ok) { S.pin = v; sessionStorage.setItem('hubpin', v); return Settings.render(); } v = ''; toast(r.locked ? 'Too many wrong tries. Wait a minute and try again.' : 'Wrong PIN'); } else v += k;
      $('#pinDots').textContent = '•'.repeat(v.length) || '\u00a0';
    });
  },
  async wire(s) {
    const save = async b => { try { S.settings = await PUT('/api/settings', b); toast('Saved'); } catch (x) { fail(x); } };
    $$('#scalePref [data-us]').forEach(b => b.onclick = () => { UiScale.set(b.dataset.us); $$('#scalePref [data-us]').forEach(x => x.classList.toggle('on', x === b)); });
    $$('#oskPref [data-op]').forEach(b => b.onclick = () => { try { localStorage.setItem('hubOsk', b.dataset.op); } catch (e) {} $$('#oskPref [data-op]').forEach(x => x.classList.toggle('on', x === b)); nosApply(document.documentElement); if (!oskEnabled()) hideOsk(); });
    $$('[data-set]').forEach(seg => $$('button', seg).forEach(b => b.onclick = async () => { $$('button', seg).forEach(x => x.classList.toggle('on', x === b)); await save({ [seg.dataset.set]: JSON.parse(b.dataset.v) }); tickClock(); nosApply(document.documentElement); Theme.setAnim(S.settings.theme_anim !== false); Precip.enable(S.settings.theme_anim !== false); }));
    $$('[data-mem]').forEach(el => el.onclick = () => Settings.editMember(S.members.find(m => m.id === +el.dataset.mem)));
    CalAcc.mount($('#calsCard'), s.cal_connections || []);
    $('#wxGo').onclick = async () => {
      try { const r = await GET('/api/geocode?q=' + encodeURIComponent($('#wxQ').value)); $('#wxRes').innerHTML = r.map((x, i) => `<button class="fchip" data-wx="${i}">${esc(x.name)} <span class="faint">${esc(x.country)}</span></button>`).join('') || '<span class="muted">No matches</span>';
        $$('[data-wx]').forEach(b => b.onclick = async () => { const x = r[+b.dataset.wx]; await save({ weather: { ...S.settings.weather, name: x.name, lat: x.lat, lon: x.lon } }); loadWeather(); Settings.render(); }); } catch (x) { fail(x); }
    };
    $$('#wxU button').forEach(b => b.onclick = async () => { $$('#wxU button').forEach(x => x.classList.toggle('on', x === b)); await save({ weather: { ...S.settings.weather, units: b.dataset.u } }); loadWeather(); });
    const pickSeg = (sel, conv) => { $$(sel + ' button').forEach(b => b.onclick = () => $$(sel + ' button').forEach(x => x.classList.toggle('on', x === b))); return () => conv($(sel + ' .on')?.dataset.v); };
    const nEn = pickSeg('#nEn', v => v === '1'), nL = pickSeg('#nL', Number);
    $$('#setMealSlots [data-sms]').forEach(b => b.onclick = async () => { const cur = new Set(Meals.activeSlots()); const sl = b.dataset.sms; if (cur.has(sl) && cur.size <= 1) return toast('Keep at least one meal slot on'); if (cur.has(sl)) cur.delete(sl); else cur.add(sl); try { const r = await PUT('/api/meals/slots', { slots: SLOTS.filter(x => cur.has(x)) }); S.settings.meal_slots = r.slots; $$('#setMealSlots [data-sms]').forEach(x => x.classList.toggle('on', r.slots.includes(x.dataset.sms))); toast('Meal slots updated'); } catch (x) { fail(x); } });
    $('#nSave').onclick = () => save({ day_start_hour: +$('#dsh').value, day_end_hour: +$('#deh').value, idle_return_min: +$('#idle').value, night: { enabled: nEn(), start: $('#nS').value, end: $('#nE').value, level: nL() || .75 } });
    $('#camEdit').onclick = () => Cams.edit();
    TabsCard.mount($('#tabsCard'));
    Frig.wire(s.frigate_cfg || {});
    $('#pinSave').onclick = async () => { const p = $('#pinNew').value; await save({ pin: p }); S.pin = p; sessionStorage.setItem('hubpin', p); };
    const g = s.google;
    if (g.connected) {
      const chk = async () => { const el = $('#gCheck'); if (!el) return; el.className = 'muted'; el.textContent = 'Checking access…'; try { const r = await GET('/api/google/check'); el.className = r.ok ? '' : 'err'; el.innerHTML = r.ok ? `✅ Read ${r.write === false ? '' : '& write '}OK${r.calendar ? ' — ' + esc(r.calendar) : ''}` : '⚠️ ' + esc(r.error || 'Calendar check failed'); } catch (x) { el.className = 'err'; el.textContent = '⚠️ ' + x.message; } };
      chk(); $('#gRecheck').onclick = chk;
      if ($('#gDisc')) $('#gDisc').onclick = async () => { if (!(await uiConfirm('Disconnect Google Calendar?', { title: 'Disconnect Google Calendar', okLabel: 'Disconnect', danger: true }))) return; try { await POST('/api/google/disconnect'); Settings.render(); } catch (x) { fail(x); } };
      if (!g.home) GET('/api/google/home').then(h => { $('#gHome').innerHTML = `📅 Calendar: <b>${esc(h.name)}</b>`; }).catch(x => { $('#gHome').innerHTML = `<span class="err">${esc(x.message)}</span> <button class="btn sm" id="gPick">Choose calendar</button>`; $('#gPick').onclick = () => GSetup.pick(); });
      if ($('#gKeyDel')) $('#gKeyDel').onclick = async () => { if (!(await uiConfirm('Remove the saved service-account key? Google Calendar will disconnect.', { title: 'Remove key', okLabel: 'Remove', danger: true }))) return; try { await DEL('/api/google/sa-key'); Settings.render(); } catch (x) { fail(x); } };
    } else GSetup.mount($('#gSetup'), g);
  },
  editMember(mm) {
    const isNew = !mm; mm = mm || { name: '', color: COLORS[S.members.length % COLORS.length], emoji: EMOJI[S.members.length % EMOJI.length], sort: S.members.length };
    const m = modal(`<h2>${isNew ? 'Add person' : 'Edit ' + esc(mm.name)}</h2><div class="mbody"><div class="field"><label>Name</label><input class="inp" id="mN" value="${esc(mm.name)}"></div>
      <div class="field"><label>Color</label><div class="swatches">${COLORS.map(c => `<span class="sw ${c === mm.color ? 'on' : ''}" data-c="${c}" style="background:${c}"></span>`).join('')}</div></div>
      <div class="field"><label>Avatar</label><div class="pick">${EMOJI.map(e => `<button class="fchip ${e === mm.emoji ? 'on' : ''}" data-e="${e}" style="font-size:1.625rem;min-width:3.75rem;justify-content:center">${e}</button>`).join('')}</div></div></div>
      <div class="mfoot">${isNew ? '' : '<button class="btn danger" id="mDel">Remove</button>'}<div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="mOk">Save</button></div>`);
    let col = mm.color, emo = mm.emoji;
    $$('.sw', m).forEach(x => x.onclick = () => { col = x.dataset.c; $$('.sw', m).forEach(y => y.classList.toggle('on', y === x)); });
    $$('[data-e]', m).forEach(x => x.onclick = () => { emo = x.dataset.e; $$('[data-e]', m).forEach(y => y.classList.toggle('on', y === x)); });
    $('#mOk', m).onclick = async () => { const b = { name: $('#mN', m).value.trim() || 'Someone', color: col, emoji: emo, sort: mm.sort }; try { if (isNew) await POST('/api/members', b); else await PUT('/api/members/' + mm.id, b); m.close(); Settings.render(); } catch (x) { fail(x); } };
    if (!isNew) $('#mDel', m).onclick = async () => { if (!(await uiConfirm(`Remove ${mm.name}?`, { title: 'Remove person', okLabel: 'Remove', danger: true }))) return; await DEL('/api/members/' + mm.id); m.close(); Settings.render(); };
  },
};

/* ---------- global taps ---------- */
document.addEventListener('click', async e => {
  if (e.target.closest('#modalRoot') && !e.target.closest('[data-ev],[data-recipe]')) return;
  const t = e.target.closest('[data-tab],[data-action],[data-calview],[data-ev],[data-day],[data-slot],[data-done],[data-missed],[data-unmiss],[data-editchore],[data-undo],[data-chf],[data-msub],[data-meal],[data-recipe],[data-grodel],[data-gro],[data-cam]');
  if (!t) return; const d = t.dataset;
  try {
    if (d.tab) { if (d.tab === 'settings' && d.scat) Settings.cat = Settings.resolve(d.scat); return go(d.tab); }
    if (d.calview) { Cal.view = d.calview; return Cal.render(); }
    if (d.ev) { const ev = Cal.find(d.ev); if (ev) Cal.detail(ev); return; }
    if (d.slot && S.tab === 'calendar') return Cal.edit(null, { date: d.slot.slice(0, 10), start: d.slot });
    if (d.day && S.tab === 'calendar') { Cal.cursor = parseYmd(d.day); Cal.view = 'day'; return Cal.render(); }
    if (d.done && S.tab === 'chores') return Chores.done(+d.done, d.odue);
    if (d.missed && S.tab === 'chores') return Chores.missed(+d.missed, d.odue);
    if (d.unmiss) { await POST('/api/chores/undo/' + d.unmiss); return Chores.load(); }
    if (d.editchore) return Chores.edit(Chores.list.find(c => c.id === +d.editchore));
    if (d.undo) { t.disabled = true; await POST('/api/chores/undo/' + d.undo); toast('↩ Restored to To do'); return Chores.load(); }
    if (d.chf !== undefined) { Chores.filter = +d.chf; return Chores.load(); }
    if (d.msub) { Meals.sub = d.msub; return Meals.render(); }
    if (d.meal) { const [dd, s] = d.meal.split('|'); return Meals.pickMeal(dd, s); }
    if (d.recipe) { if (t.closest('#mList')) return; return Meals.showRecipe(+d.recipe); }
    if (d.grodel) { await DEL('/api/grocery/' + d.grodel); return Meals.grocery(); }
    if (d.gro) { await PUT('/api/grocery/' + d.gro, { done: d.gdone !== '1' }); return Meals.grocery(); }
    if (d.cam !== undefined && !t.closest('.camfull')) return Cams.full(+d.cam);
    switch (d.action) {
      case 'calprev': case 'calnext': { const k = d.action === 'calprev' ? -1 : 1, c = Cal.cursor;
        Cal.cursor = Cal.view === 'month' ? new Date(c.getFullYear(), c.getMonth() + k, 1) : addDays(c, k * (Cal.view === 'week' ? 7 : Cal.view === 'agenda' ? 21 : 1)); return Cal.render(); }
      case 'caltoday': Cal.cursor = new Date(); return Cal.render();
      case 'calrefresh': await POST('/api/calendar/refresh').catch(() => {}); return Cal.load();
      case 'newevent': return Cal.edit(null, { date: ymd(Cal.view === 'month' ? new Date() : Cal.cursor) });
      case 'newchore': return Chores.edit(null);
      case 'rewards': return go('rewards');
      case 'mprev': Meals.week = addDays(Meals.week, -7); return Meals.render();
      case 'mnext': Meals.week = addDays(Meals.week, 7); return Meals.render();
      case 'newrecipe': return Meals.editRecipe(null);
      case 'importrecipe': return Meals.importRecipe();
      case 'mealslots': return Meals.slotSettings();
      case 'plangrocery': { const r = await POST('/api/grocery/from-plan', { start: ymd(Meals.week), days: 7 }); toast(r.recipes ? `Added ${r.added} items from ${r.recipes} planned recipes` : 'No recipes planned this week'); if (Meals.sub === 'grocery') Meals.grocery(); return; }
      case 'addmember': return Settings.editMember(null);
      case 'wxdetail': return weatherDetail();
      case 'dimnow': return Night.dim(true);
      case 'tabmore': return Nav.sheet();
      case 'undim': return Night.wake();
    }
  } catch (x) { fail(x); }
});
$('#wx').addEventListener('click', weatherDetail);
$('#dim').addEventListener('click', () => Night.wake());

/* ---------- night dim + idle ---------- */
const Night = {
  snoozeUntil: 0, manual: false,
  inWindow() { const n = S.settings?.night; if (!n || !n.enabled) return false; const d = new Date(), cur = pad(d.getHours()) + ':' + pad(d.getMinutes()); return n.start < n.end ? (cur >= n.start && cur < n.end) : (cur >= n.start || cur < n.end); },
  dim(manual) { const el = $('#dim'); el.style.opacity = manual ? .94 : (S.settings?.night?.level ?? .75); el.classList.remove('hidden'); this.manual = !!manual; tickClock(); if (typeof P !== 'undefined') P.pauseForDim(); if (typeof Sp !== 'undefined') Sp.pauseForDim(); if (S.tab === 'cameras') go('calendar'); },
  wake() { $('#dim').classList.add('hidden'); this.snoozeUntil = Date.now() + 10 * 60 * 1000; this.manual = false; if (typeof P !== 'undefined') P.resumeFromDim(); if (typeof Sp !== 'undefined') Sp.resumeFromDim(); },
  check() { const on = !$('#dim').classList.contains('hidden'); if (this.inWindow()) { if (!on && Date.now() > this.snoozeUntil && Date.now() - lastTouch > 120000 && !(typeof Vid !== 'undefined' && (Vid.playing() || Vid.isFull()))) this.dim(false); } else if (on && !this.manual) { $('#dim').classList.add('hidden'); if (typeof P !== 'undefined') P.resumeFromDim(); if (typeof Sp !== 'undefined') Sp.resumeFromDim(); } },
};
let lastTouch = 0;
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { lastTouch = Date.now(); }, true));
setInterval(() => {
  const m = S.settings?.idle_return_min || 0;
  if (m && lastTouch && Date.now() - lastTouch > m * 60000 && !(typeof Vid !== 'undefined' && Vid.isFull()) && !(typeof NowFull !== 'undefined' && NowFull.isOpen() && P.cur && !P.a.paused) && (S.tab !== Tabs.home() || $('#modalRoot').children.length || (S.tab === 'calendar' && Cal.view !== 'month') || !sameDay(Cal.cursor, new Date()))) {
    closeAllModals(); $('.camfull')?.remove(); if (typeof NowFull !== 'undefined') NowFull.close(); Cal.view = 'month'; Cal.cursor = new Date(); go(Tabs.home()); lastTouch = 0;
  }
  Night.check();
}, 15000);

/* ================= v=44 settings categories ================= */
const SI = { // category icons (stroke style of I)
  appearance: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 100 18c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.1 0-.9.7-1.6 1.6-1.6H16a5 5 0 005-5c0-4-4-7.4-9-7.4z"/><circle cx="7.5" cy="11" r="1.1" fill="currentColor"/><circle cx="10.5" cy="7.3" r="1.1" fill="currentColor"/><circle cx="15" cy="7.6" r="1.1" fill="currentColor"/></svg>',
  rewards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 01-10 0V4zM7 6H4v1.5A3.5 3.5 0 007.5 11M17 6h3v1.5a3.5 3.5 0 01-3.5 3.5M12 14v4M8.5 21h7M9.5 18h5"/></svg>',
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0112.4 0"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.6a5 5 0 015.2 5.4"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  security: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 018 0v3"/><circle cx="12" cy="15.5" r="1.3" fill="currentColor"/></svg>',
  backup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
};
// order = list order. cards = ids of the .card elements that belong here; anything unclaimed lands in "Other" so no card is lost.
const SETCATS = [
  { id: 'appearance', name: 'Appearance', hint: 'Theme, clock, tabs, night mode', ico: SI.appearance, cards: ['thCard', 'dispCard', 'tabsCard', 'nightCard'] },
  { id: 'rewards', name: 'Chores & Rewards', hint: 'Rewards list, points, celebration', ico: SI.rewards, cards: ['rwCard', 'celCard'] },
  { id: 'people', name: 'People', hint: 'Household members, colors and avatars', ico: SI.people, cards: ['hhCard'] },
  { id: 'calendar', name: 'Calendar & Accounts', hint: 'Google, iCloud, CalDAV and calendar links', ico: I.calendar, cards: ['gcalCard', 'calsCard'] },
  { id: 'cameras', name: 'Cameras', hint: 'Camera list, layout and default video', ico: I.cameras, cards: ['camCard', 'frigCard'] },
  { id: 'music', name: 'Music', hint: 'Plex, Jellyfin, Home Assistant speakers, Spotify (Advanced)', ico: SI.music, cards: ['plexCard', 'jfCard', 'haCard', 'spCard'] },
  { id: 'weather', name: 'Weather', hint: 'Location and units', ico: I.weather, cards: ['wxCard'] },
  { id: 'security', name: 'Security', hint: 'Settings PIN', ico: SI.security, cards: ['pinCard'] },
  { id: 'backup', name: 'Backup & Restore', hint: 'Export or restore everything', ico: SI.backup, cards: ['bkCard'] },
  { id: 'about', name: 'About', hint: 'Clearsky version', ico: (window.Brand ? Brand.icon() : ''), cards: ['abCard'] },
];
const SETCAT_ALIAS = { theme: 'appearance', display: 'appearance', night: 'appearance', chores: 'rewards', members: 'people', household: 'people', accounts: 'calendar', google: 'calendar', spotify: 'music', plex: 'music', pin: 'security', restore: 'backup' };
Object.assign(Settings, {
  cat: '',
  catOf(c) {
    const map = {}; SETCATS.forEach(k => k.cards.forEach(id => { map[id] = k.id; }));
    return map[c] || '';
  },
  resolve(x) { x = (x || '').toLowerCase(); if (SETCATS.some(k => k.id === x) || x === 'other') return x; return SETCAT_ALIAS[x] || ''; },
  openCat(id) { Settings.cat = id; history.replaceState(null, '', '#' + (id ? 'settings/' + id : 'settings')); Settings.paint(); const p = $('.panel.scroll'); if (p) p.scrollTop = 0; },
  paint() { // after all cards (also the injected ones) exist: group them, draw the list or one category
    const host = $('.settings'), list = $('#setCats'), bar = $('#setBar'); if (!host || !list || !bar) return;
    const cards = [...host.children].filter(c => c.classList.contains('card'));
    const known = new Set(SETCATS.flatMap(k => k.cards));
    const orphan = cards.filter(c => !c.id || !known.has(c.id));
    const cats = SETCATS.map(k => ({ ...k, els: k.cards.map(id => cards.find(c => c.id === id)).filter(Boolean) }));
    if (orphan.length) cats.push({ id: 'other', name: 'Other', hint: 'More settings', ico: I.settings, els: orphan });
    const live = cats.filter(k => k.els.length);
    const cat = live.find(k => k.id === Settings.resolve(Settings.cat));
    cards.forEach(c => { c.hidden = true; });
    if (!cat) {
      host.hidden = true; list.hidden = false;
      bar.innerHTML = '<h1>Settings</h1>';
      list.innerHTML = live.map(k => `<button class="setcat" type="button" data-scat="${k.id}"><span class="sci">${k.ico}</span><span class="sct"><b>${esc(k.name)}</b><span>${esc(k.hint)}</span></span><span class="scc">${SI.chev}</span></button>`).join('');
      $$('[data-scat]', list).forEach(b => b.onclick = () => Settings.openCat(b.dataset.scat));
    } else {
      list.hidden = true; host.hidden = false;
      cat.els.forEach(c => { c.hidden = false; });
      bar.innerHTML = `<button class="btn iconbtn setback" type="button" id="setBack" aria-label="Back to Settings" title="Back to Settings">${SI.back}</button><h1>${esc(cat.name)}</h1>`;
      $('#setBack').onclick = () => Settings.openCat('');
    }
  },
});
window.addEventListener('hashchange', () => {
  const m = /^#settings(?:\/([a-z-]+))?$/.exec(location.hash);
  if (!m || S.tab !== 'settings') return;
  const c = Settings.resolve(m[1] || ''); if (c !== Settings.cat) { Settings.cat = c; Settings.paint(); }
});

/* ---------- boot ---------- */
(async function boot() {
  initOsk(); nosInit(); Theme.start({}); Precip.init();
  try { S.settings = await GET('/api/settings'); S.members = await GET('/api/members'); } catch (e) { $('#main').innerHTML = `<div class="empty">Can't reach the hub server: ${esc(e.message)}</div>`; setTimeout(() => location.reload(), 15000); return; }
  try { UITheme.syncFromSettings(S.settings); setInterval(() => UITheme.poll(), 60000); } catch (e) {}
  if (S.settings.household_name) document.title = S.settings.household_name + ' · ' + ((window.HUBCFG && HUBCFG.appName) || 'Clearsky');
  if (S.settings.setup_needed === true && window.Setup) { Setup.start().catch(e => toast(e.message)); return; }  // v=63 first-run wizard (new databases only)
  Theme.setAnim(S.settings.theme_anim !== false && new URLSearchParams(location.search).get('anim') !== '0'); Precip.enable(S.settings.theme_anim !== false);
  (() => { const c = $('#clockTime'); if (!c) return; let t = 0; const clear = () => clearTimeout(t);  // 2-second press on the clock opens Settings (fallback)
    c.addEventListener('pointerdown', () => { clear(); t = setTimeout(() => go('settings'), 2000); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => c.addEventListener(ev, clear)); })();
  Tabs.sync(); renderRail(); Ring.refresh(); setInterval(Ring.refresh, 2 * 60000); setInterval(() => Tabs.poll(), 60000); tickClock(); setInterval(tickClock, 5000); loadWeather(); setInterval(loadWeather, 15 * 60000);
  const h = location.hash.slice(1).split('/')[0], hm = /^settings\/([a-z-]+)$/.exec(location.hash.slice(1)); if (hm) Settings.cat = hm[1];
  go(Tabs.known(h) ? h : Tabs.home());
  setInterval(() => { if (S.tab === 'calendar' && !$('#modalRoot').children.length) Cal.load(); else if (S.tab === 'chores' && !$('#modalRoot').children.length) Chores.load(); }, 5 * 60000);
  let lastDay = ymd(new Date()); setInterval(() => { if (ymd(new Date()) !== lastDay) { lastDay = ymd(new Date()); Ring.refresh(); if (S.tab === 'calendar') { Cal.cursor = new Date(); Cal.render(); } } }, 60000);
  Night.check(); try { Rewards.ready = true; Rewards.syncBtn(); Rewards.announce(); } catch (e) {}
})();
window.Tabs = Tabs; window.Nav = Nav; window.TabsCard = TabsCard; window.Ring = Ring; window.Chores = Chores; window.Fanfare = Fanfare; window.HubS = S; window.Cams = Cams; // exposed for diagnostics/tests

/* v=82: keep browser autofill/history popups from opening over text fields (password/PIN fields keep their own autocomplete) */
(() => {
  const skip = new Set(['password', 'checkbox', 'radio', 'range', 'file', 'hidden', 'button', 'submit', 'color']);
  const fix = el => {
    if (!el || el.nodeType !== 1) return;
    const tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') return;
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (tag === 'INPUT' && skip.has(type)) return;
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
    if (ac && ac !== 'off' && ac !== 'on') return;  // explicit tokens such as new-password stay
    el.setAttribute('autocomplete', 'off');
    el.setAttribute('data-lpignore', 'true');
    el.setAttribute('data-1p-ignore', 'true');
    el.setAttribute('data-form-type', 'other');
    if (!el.hasAttribute('autocorrect')) el.setAttribute('autocorrect', 'off');
  };
  const scan = root => { if (!root || root.nodeType !== 1 && root.nodeType !== 9) return; if (root.nodeType === 1) fix(root); root.querySelectorAll && root.querySelectorAll('input,textarea').forEach(fix); };
  const start = () => {
    scan(document);
    new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(scan); }).observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('focusin', e => fix(e.target), true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
