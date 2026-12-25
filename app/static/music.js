'use strict';
/* ================= MUSIC (Plex, proxied by the hub; no token in the browser) ================= */
const SRCB = { spotify: `<span class="srcbadge sp" title="Playing from Spotify"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1.5a10.5 10.5 0 100 21 10.5 10.5 0 000-21zm4.8 15.15a.65.65 0 01-.9.22c-2.45-1.5-5.5-1.84-9.1-1.01a.65.65 0 11-.29-1.26c3.95-.9 7.35-.52 10.07 1.16.31.19.4.59.22.89zm1.28-2.85a.82.82 0 01-1.13.27c-2.8-1.72-7.07-2.22-10.38-1.22a.82.82 0 11-.47-1.57c3.78-1.15 8.48-.59 11.7 1.38.39.24.5.74.28 1.14zm.11-2.97C14.9 8.9 9.3 8.7 6.1 9.7a.98.98 0 11-.57-1.88c3.68-1.12 9.8-.9 13.67 1.4a.98.98 0 01-1 1.69z"/></svg><i>Spotify</i></span>`, plex: `<span class="srcbadge px" title="Playing from Plex"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 2h6.2l7.8 10-7.8 10H5l7.8-10z"/></svg><i>Plex</i></span>`, jellyfin: `<span class="srcbadge jf" title="Playing from Jellyfin"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C9.3 2 1.6 16 2.9 18.6 4.3 21.3 19.8 21.2 21.1 18.6 22.4 16 14.7 2 12 2zm0 5.2c1.8 0 6.4 8.3 5.6 10-.9 1.7-10.4 1.7-11.2 0-.8-1.7 3.8-10 5.6-10zm0 3.6c-.9 0-3.2 4.2-2.8 5 .4.9 5.2.9 5.6 0 .4-.8-1.9-5-2.8-5z"/></svg><i>Jellyfin</i></span>`, ha: `<span class="srcbadge ha" title="Playing on a Home Assistant speaker"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5 2 11.2h2.8V21h14.4v-9.8H22zm0 6.2a2.3 2.3 0 110 4.6 2.3 2.3 0 010-4.6zm-4 9.3c.5-2 2.1-3.3 4-3.3s3.5 1.3 4 3.3z"/></svg><i>Speaker</i></span>` };
const MI = {
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 5v14l10-7zM16.5 5h2.5v14h-2.5z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 5v14L9 12zM5 5h2.5v14H5z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3.5c4 0 6 10 10 10H21M3 17h3.5c1.6 0 2.8-1.6 3.9-3.6M13.6 9.6C14.7 8 15.8 7 17 7h4M18 4l3 3-3 3M18 14l3 3-3 3"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 004-4v-1"/></svg>',
  vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="5.5" width="13" height="13" rx="2.5"/></svg>',
  film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/></svg>',
  queue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h13M4 11h13M4 16h8M17 14v6l4-3z"/></svg>',
  chevDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  chevUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
};
I.music = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5.5l11-2.5v12.5"/><circle cx="6.5" cy="18" r="2.8"/><circle cx="17.5" cy="15.5" r="2.8"/></svg>';
const fmtDur = ms => { if (!ms && ms !== 0) return ''; const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };

/* ---------- player (lives outside #main, so tab changes, idle-return and night dim never touch it) ---------- */
const P = {
  a: new Audio(), q: [], order: [], pos: -1, shuffle: localStorage.getItem('hubShuffle') === '1', repeat: localStorage.getItem('hubRepeat') || 'off', retried: false, txOff: 0, seeking: false, seekTo: 0, shuffleSrc: null, pausedByDim: false,
  get cur() { return this.pos >= 0 ? this.q[this.order[this.pos]] : null; },
  canDirect(t) {
    const c = (t.codec || '').toLowerCase(), k = (t.container || '').toLowerCase(), a = this.a;
    const m = { mp3: 'audio/mpeg', aac: k === 'mp4' || k === 'm4a' ? 'audio/mp4; codecs="mp4a.40.2"' : 'audio/aac', flac: 'audio/flac', opus: 'audio/ogg; codecs="opus"', vorbis: 'audio/ogg; codecs="vorbis"', alac: 'audio/mp4; codecs="alac"', pcm: 'audio/wav' }[c];
    if (!m || ['dsf', 'dff', 'ape', 'wma', 'asf'].includes(k)) return false;
    return !!a.canPlayType(m).replace('no', '');
  },
  src(t, forceTx, offset) {
    const b = t.src === 'jellyfin' ? '/api/jellyfin' : '/api/plex';  // v=59: both libraries share the hub player
    if (!forceTx && this.canDirect(t)) { this.txOff = 0; return `${b}/direct/${t.key}`; }
    this.txOff = Math.max(0, Math.floor(offset || 0));
    return `${b}/transcode/${t.key}` + (this.txOff ? `?offset=${this.txOff}` : '');
  },
  dur() {
    const meta = (this.cur?.duration || 0) / 1000;
    if (meta) return meta; // prefer Plex duration so transcode streams (whose audio.duration is remaining, and may be short while buffering) seek correctly
    if (this.txOff) return (this.a.duration || 0) + this.txOff;
    const d = this.a.duration;
    return (d && isFinite(d) && d > 0) ? d : 0;
  },
  posTime() { return (this.txOff || 0) + (this.a.currentTime || 0); },
  seek(sec) {
    const t = this.cur; if (!t) return;
    const d = this.dur();
    sec = Math.max(0, d ? Math.min(sec, Math.max(0, d - 0.25)) : sec);
    if (!(this.a.getAttribute('src') || this.a.src || '').includes('/transcode/')) {
      try { this.a.currentTime = sec; } catch (e) {}
      this.txOff = 0; Scrub.draw(); return;
    }
    const play = !this.a.paused;
    this._ignoreErr = true;
    this.a.src = this.src(t, true, sec);
    if (play) this.a.play().catch(() => {});
    setTimeout(() => { this._ignoreErr = false; }, 3000);
    Scrub.draw();
  },
  setQueue(tracks, start = 0, shuffle = this.shuffle) {
    const want = tracks[start]; const ok = tracks.filter(t => t.key && t.playable !== false);
    if (!ok.length) { toast('⚠️ No playable tracks here (the files have no audio in Plex)'); return; }
    start = Math.max(0, ok.indexOf(want)); this.q = ok; this.fails = 0; this.shuffleSrc = null;
    this.shuffle = shuffle; this.pos = this.mkOrder(Math.min(start, this.q.length - 1)); this.load(true);
  },
  mkOrder(first) { // returns the position of `first` in the new order
    const idx = this.q.map((_, i) => i);
    if (!this.shuffle) { this.order = idx; return first; }
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const f = idx.indexOf(first); if (f > 0) [idx[0], idx[f]] = [idx[f], idx[0]];
    this.order = idx; return 0;
  },
  load(play) {
    const t = this.cur; if (!t) return;
    this.retried = false; this.txOff = 0; this.pausedByDim = false; this.a.src = this.src(t); if (play) this.a.play().catch(() => {});
    document.body.classList.add('playing'); MiniBar.render(); Music.markNow();
    if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: t.thumb ? [{ src: t.thumb }] : [] }); } catch (e) {} }
    this.maybeRefill();
  },
  toggle() { if (!this.cur) return; this.pausedByDim = false; this.a.paused ? this.a.play().catch(fail) : this.a.pause(); },
  next(auto) {
    if (!this.q.length) return;
    if (auto && this.repeat === 'one') { this.a.currentTime = 0; this.txOff = 0; return this.a.play().catch(() => {}); }
    this.maybeRefill();
    if (this.pos + 1 < this.order.length) this.pos++;
    else if (this.repeat === 'all' || this.shuffleSrc || !auto) { if (this.shuffle) this.mkOrder(Math.floor(Math.random() * this.q.length)); this.pos = 0; }
    else { this.a.pause(); MiniBar.render(); return; }
    this.load(true);
  },
  prev() { if (this.posTime() > 4 || this.pos <= 0) { this.seek(0); return; } this.pos--; this.load(true); },
  jump(i) { this.pos = i; this.load(true); },
  stop() { // stop playback, clear the queue, hide the mini player / Now Playing until something plays again
    this.a.pause(); this.a.removeAttribute('src'); this.a.load(); this.q = []; this.order = []; this.pos = -1; this.txOff = 0; this.shuffleSrc = null; this.pausedByDim = false;
    if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; } catch (e) {} }
    if ($('#npCtl')) closeAllModals(); MiniBar.render(); Music.markNow();
    if (S.tab === 'music' && $('[data-mm=np]')) $('[data-mm=np]').remove();
  },
  setShuffle(on) { const cur = this.order[this.pos] ?? 0; this.shuffle = on; localStorage.setItem('hubShuffle', on ? '1' : '0'); this.pos = this.mkOrder(cur); MiniBar.render(); Music.npRefresh(); },
  cycleRepeat() { this.repeat = { off: 'all', all: 'one', one: 'off' }[this.repeat]; localStorage.setItem('hubRepeat', this.repeat); MiniBar.render(); Music.npRefresh(); },
  addNext(tracks) { tracks = tracks.filter(t => t.playable !== false); if (!tracks.length) return; if (!this.cur) return this.setQueue(tracks); const base = this.q.length; this.q.push(...tracks); this.order.splice(this.pos + 1, 0, ...tracks.map((_, i) => base + i)); toast(`Playing next: ${tracks.length} track${tracks.length > 1 ? 's' : ''}`); Music.npRefresh(); },
  removeAt(ordIdx) {
    if (ordIdx < 0 || ordIdx >= this.order.length) return;
    const wasCur = ordIdx === this.pos, qi = this.order[ordIdx];
    this.order.splice(ordIdx, 1);
    this.order = this.order.map(x => x > qi ? x - 1 : x);
    this.q.splice(qi, 1);
    if (this.pos > ordIdx) this.pos--;
    if (!this.order.length) return this.stop();
    if (wasCur) { this.pos = Math.min(this.pos, this.order.length - 1); this.load(true); }
    else { MiniBar.render(); Music.npRefresh(); }
  },
  move(ordIdx, dir) {
    const j = ordIdx + dir; if (j < 0 || j >= this.order.length) return;
    [this.order[ordIdx], this.order[j]] = [this.order[j], this.order[ordIdx]];
    if (this.pos === ordIdx) this.pos = j; else if (this.pos === j) this.pos = ordIdx;
    Music.npRefresh();
  },
  maybeRefill() {
    const s = this.shuffleSrc; if (!s || s.filling || s.more === false) return;
    if (this.pos < this.order.length - 8) return;
    s.filling = true;
    GET((s.api || '/api/plex') + '/shuffle-tracks?size=60').then(r => {
      const add = (r.items || []).filter(t => t.key && !s.seen.has(String(t.key)));
      add.forEach(t => s.seen.add(String(t.key)));
      if (add.length) { const base = this.q.length; this.q.push(...add); this.order.push(...add.map((_, i) => base + i)); Music.npRefresh(); }
      if (!add.length) s.more = false;
      s.filling = false;
    }).catch(() => { s.filling = false; });
  },
  pauseForDim() { if (this.cur && !this.a.paused) { this.a.pause(); this.pausedByDim = true; } },
  resumeFromDim() { if (this.pausedByDim && this.cur) { this.pausedByDim = false; this.a.play().catch(() => {}); } },
  paused() { return this.a.paused; },
  volume() { return this.a.volume; },
  setVolume(v) { this.a.volume = +v; localStorage.setItem('hubVol', this.a.volume); },
};

P.a.preload = 'auto';
P.a.volume = +(localStorage.getItem('hubVol') ?? .7);
P.a.addEventListener('ended', () => P.next(true));
P.a.addEventListener('play', () => { if (typeof Now !== 'undefined') Now.set('plex'); if (typeof Sp !== 'undefined') Sp.pauseForPlex(); MiniBar.render(); }); P.a.addEventListener('pause', () => MiniBar.render());
P.a.addEventListener('timeupdate', () => MiniBar.progress());
P.a.addEventListener('error', () => {
  const t = P.cur; if (!t || !P.a.getAttribute('src')) return;
  if (P._ignoreErr) { P._ignoreErr = false; return; }
  if (!P.retried && P.a.src.includes('/direct/')) { P.retried = true; P.a.src = P.src(t, true); P.a.play().catch(() => {}); return; } // direct failed → transcode
  P.fails = (P.fails || 0) + 1;
  if (P.fails >= Math.min(5, P.q.length)) { toast('⚠️ Several tracks in a row could not play — stopped'); P.stop(); return; }
  toast('⚠️ Skipped ' + t.title + ' (could not play)'); setTimeout(() => P.next(false), 400);
});
if ('mediaSession' in navigator) { try { navigator.mediaSession.setActionHandler('nexttrack', () => P.next()); navigator.mediaSession.setActionHandler('previoustrack', () => P.prev()); navigator.mediaSession.setActionHandler('seekto', e => { if (e.seekTime != null) P.seek(e.seekTime); }); } catch (e) {} }


function artUrl(t, w) {
  if (!t?.thumb) return '';
  const u = t.thumb;
  if (u.startsWith('/api/spotify/img')) return u.replace(/&w=\d+/, '') + '&w=' + w;
  if (u.startsWith('/api/plex') || u.includes('/api/plex/') || u.startsWith('/api/jellyfin')) return u + (u.includes('?') ? '&' : '?') + 'w=' + w;
  return u;
}

/* ---------- music providers (v=58) ----------
   Each provider names its player object (the hub's own audio player P, or a remote such as Spotify Connect) and says whether
   it is set up. The Music tab shows a source tab per set-up provider; Now / MiniBar / NowFull talk to whichever player is active.
   ready() is null while its status is still loading (treated as shown, so tabs don't flicker). */
const MP = {
  order: ['spotify', 'plex', 'jellyfin', 'ha'],
  defs: {
    spotify: { label: 'Spotify', player: () => Sp, ready: () => Sp.mock || Sp.status?.configured || Sp.status?.connected ? true : (Sp._loaded ? false : null) },
    plex: { label: 'Plex', player: () => P, ready: () => Music.status && !Music.status.err ? !!Music.status.linked : null },
    jellyfin: { label: 'Jellyfin', player: () => P, lib: '/api/jellyfin', ready: () => Music.jf && !Music.jf.err ? !!Music.jf.linked : null },
    ha: { label: 'Speakers', player: () => Ha, ready: () => Ha.status && !Ha.status.err ? !!Ha.status.linked : null },
  },
  reg(id, def) { this.defs[id] = def; if (!this.order.includes(id)) this.order.push(id); },
  has(id) { return !!this.defs[id]; },
  player(id) { return (this.defs[id] || this.defs.plex).player(); },
  shown() { return this.order.filter(k => this.defs[k].ready() !== false); },
  known() { return this.order.every(k => this.defs[k].ready() !== null); },
};

/* ---------- Home Assistant media players (v=60): a remote like Spotify Connect; HA does the playing, the hub sends commands ---------- */
const Ha = {
  status: null, st: null, at: 0, cur: null, seeking: false, seekTo: 0, players: [], _t: null, _vt: null,
  get shuffle() { return !!this.st?.shuffle; },
  get repeat() { return this.st?.repeat || 'off'; },
  async loadStatus() { try { this.status = await GET('/api/ha/status'); } catch (e) { this.status = { linked: false, err: true }; } return this.status; },
  apply(st) {
    this.st = st; this.at = Date.now();
    const on = st && !['off', 'idle', 'standby', 'unavailable', 'unknown'].includes(st.state) && (st.title || st.app);
    this.cur = on ? { title: st.title || st.app || st.name, artist: st.artist || st.name, album: st.album || '', thumb: st.art, duration: st.duration, src: 'ha', key: st.id + '|' + (st.title || '') } : null;
  },
  async poll() {
    if (!this.status?.linked || !this.status.entity) return;
    const was = this.cur?.key + '|' + this.st?.state + '|' + this.st?.shuffle + '|' + this.st?.repeat;
    try { this.apply(await GET('/api/ha/state')); } catch (e) { return; }
    const now = this.cur?.key + '|' + this.st?.state + '|' + this.st?.shuffle + '|' + this.st?.repeat;
    if (Now.src === 'ha') { if (was !== now) MiniBar.render(); else Scrub.draw(); }
    if (Now.src === 'ha' && this.st?.state === 'playing' && String(was).split('|')[1] !== 'playing' && typeof Vid !== 'undefined' && Vid.el) Vid.close();  // v=83: HA speaker started/resumed closes the music video
    if (S.tab === 'music' && Music.source === 'ha') Music.haNow();
    if (Now.src !== 'ha' && !(S.tab === 'music' && Music.source === 'ha')) this.halt();
  },
  start() { if (this._t) return; this._t = setInterval(() => this.poll(), 2000); this.poll(); },
  halt() { clearInterval(this._t); this._t = null; },
  dur() { return (this.st?.duration || 0) / 1000; },
  posTime() { if (this.seeking) return this.seekTo; const s = this.st; if (!s) return 0; return ((s.position || 0) + (s.state === 'playing' ? Date.now() - this.at : 0)) / 1000; },
  paused() { return this.st?.state !== 'playing'; },
  volume() { return this.st?.volume ?? 0.5; },
  async c(cmd, value, extra) { try { await POST('/api/ha/cmd', { cmd, value, ...(extra || {}) }); setTimeout(() => this.poll(), 500); } catch (e) { fail(e); } },
  toggle() { const wasPaused = this.paused(); if (this.st) this.st.state = wasPaused ? 'playing' : 'paused'; this.at = Date.now(); if (wasPaused && this.st) if (typeof Vid !== 'undefined' && Vid.el) Vid.close();  // v=83
    MiniBar.render(); return this.c('toggle'); },
  next() { return this.c('next'); },
  prev() { return this.c('prev'); },
  stop() { this.c('stop'); this.cur = null; if (this.st) this.st.state = 'idle'; Now.set(P.cur ? 'plex' : (Sp.cur ? 'spotify' : 'plex')); MiniBar.render(); },
  seek(sec) { if (this.st) { this.st.position = sec * 1000; this.at = Date.now(); } Scrub.draw(); return this.c('seek', sec); },
  setShuffle(on) { if (this.st) this.st.shuffle = on; MiniBar.render(); return this.c('shuffle', on); },
  cycleRepeat() { const n = { off: 'all', all: 'one', one: 'off' }[this.repeat]; if (this.st) this.st.repeat = n; MiniBar.render(); return this.c('repeat', n); },
  setVolume(v) { if (this.st) this.st.volume = +v; clearTimeout(this._vt); this._vt = setTimeout(() => this.c('volume', +v), 250); },
  take() { if (P.cur && !P.a.paused) P.a.pause(); Now.set('ha'); this.start(); MiniBar.render(); },  // the hub's own speaker stops so only one thing plays  // the user chose an HA speaker: the media bar follows it
};

/* ---------- unified now-playing source (hub player vs remote players) ---------- */
const Now = {
  src: localStorage.getItem('hubNowSrc') || 'plex',
  set(s) { this.src = MP.has(s) ? s : 'plex'; localStorage.setItem('hubNowSrc', this.src); },
  p() { return MP.player(this.src); },
  get cur() { return this.p().cur; },
  get shuffle() { return !!this.p().shuffle; },
  get repeat() { return this.p().repeat || 'off'; },
  get seeking() { return this.p().seeking; },
  set seeking(v) { this.p().seeking = v; },
  get seekTo() { return this.p().seekTo; },
  set seekTo(v) { this.p().seekTo = v; },
  dur() { return this.p().dur(); },
  posTime() { return this.p().posTime(); },
  seek(sec) { return this.p().seek(sec); },
  toggle() { return this.p().toggle(); },
  next(a) { return this.p().next(a); },
  prev() { return this.p().prev(); },
  stop() { return this.p().stop(); },
  setShuffle(on) { return this.p().setShuffle(on); },
  cycleRepeat() { return this.p().cycleRepeat(); },
  paused() { return this.p().paused(); },
  volume() { return this.p().volume(); },
  setVolume(v) { this.p().setVolume(v); },
};

/* ---------- Spotify Connect remote control (no Web Playback SDK — it does not work in mobile Chrome) ---------- */
const Sp = {
  mock: false, status: { connected: false }, cur: null, playing: false, shuffle: false, repeat: 'off',
  progress: 0, duration: 0, devices: [], device: null, noDevice: false, queue: [],
  seeking: false, seekTo: 0, pausedByDim: false, _timer: null, _busy: false, _pauseSent: false, lastErr: '',
  enableMock() {
    this.mock = true;
    this.status = { connected: true, account: 'Demo account', preferred_device: CFG.appName, configured: true };
    this.devices = [
      { id: 'dev-kitchen', name: 'Kitchen phone', type: 'Smartphone', active: true, volume: 72 },
      { id: 'dev-living', name: 'Living room speaker', type: 'Speaker', active: false, volume: 40 },
    ];
    this.device = this.devices[0];
    this.noDevice = false;
    this.shuffle = true; this.repeat = 'off'; this.playing = true;
    this.cur = this.mockTrack(0); this.progress = 42000; this.duration = this.cur.duration;
    this.queue = [1, 2, 3, 4, 5].map(i => this.mockTrack(i));
    Now.set('spotify'); MiniBar.render(); this.start();
  },
  mockLib() {
    const cov = (c, l) => `https://via.placeholder.com/400x400/${c}/ffffff?text=${encodeURIComponent(l)}`;
    const pl = (title, n, c) => ({ key: 'pl-' + title, uri: 'spotify:playlist:' + title, title, artist: 'You', thumb: cov(c, title[0]), type: 'playlist', source: 'spotify', count: n });
    const al = (title, artist, year, c) => ({ key: 'al-' + title, uri: 'spotify:album:' + title, title, artist, year, thumb: cov(c, title[0]), type: 'album', source: 'spotify', count: 10 });
    const ar = (title, c) => ({ key: 'ar-' + title, uri: 'spotify:artist:' + title, title, thumb: cov(c, title[0]), type: 'artist', source: 'spotify' });
    return {
      playlists: [pl('Kitchen mix', 48, '3d5a80'), pl('Saturday cleanup', 32, '5b3d80'), pl('Dinner', 22, '80401a'), pl('Favorites', 18, '2a6b4a')],
      albums: [al('Red Headed Stranger', 'Willie Nelson', '1975', '6b4a2a'), al('Rumours', 'Fleetwood Mac', '1977', '4a6b8c'), al('After the Gold Rush', 'Neil Young', '1970', '3a5a3a'), al('Legend', 'Bob Marley', '1984', '2a6b3a'), al('Blue', 'Joni Mitchell', '1971', '2a4a8c'), al('Aja', 'Steely Dan', '1977', '5a3a2a')],
      artists: [ar('Willie Nelson', '6b4a2a'), ar('Fleetwood Mac', '4a6b8c'), ar('The Beatles', '3a3a8c'), ar('Adele', '5a2a3a')],
      tracks: [0, 1, 2, 3, 4, 5, 6, 7].map(i => this.mockTrack(i)),
      recent: [2, 0, 5, 1, 3].map(i => this.mockTrack(i)),
    };
  },
  mockTrack(i) {
    const rows = [
      ['On the Road Again', 'Willie Nelson', 'Honeysuckle Rose', '6b4a2a'],
      ['Dreams', 'Fleetwood Mac', 'Rumours', '4a6b8c'],
      ['Harvest Moon', 'Neil Young', 'Harvest Moon', '3a5a3a'],
      ['Three Little Birds', 'Bob Marley & The Wailers', 'Exodus', '2a6b3a'],
      ['A Case of You', 'Joni Mitchell', 'Blue', '2a4a8c'],
      ['Peg', 'Steely Dan', 'Aja', '5a3a2a'],
      ['Here Comes the Sun', 'The Beatles', 'Abbey Road', '3a3a8c'],
      ['Rolling in the Deep', 'Adele', '21', '5a2a3a'],
    ];
    const [title, artist, album, c] = rows[i % rows.length];
    return { key: 'trk-' + i, uri: 'spotify:track:mock' + i, title, artist, album, albumId: 'al-' + album, year: '1977', thumb: `https://via.placeholder.com/400x400/${c}/ffffff?text=${encodeURIComponent(title[0])}`, duration: 180000 + i * 15000, source: 'spotify', playable: true };
  },
  async loadStatus() {
    if (this.mock) return this.status;
    try { this.status = await GET('/api/spotify/status'); this._loaded = true; } catch (e) { this.status = { connected: false }; }
    return this.status;
  },
  start() {
    if (this._timer) return;
    this._timer = setInterval(() => this.poll(), 1500);
    this.poll();
  },
  stopPoll() { /* keep the timer; poll itself no-ops when idle */ },
  wantPoll() {
    if (window.Tabs && !Tabs.on('music')) return false;
    if (this.mock) return true;
    if (!this.status?.connected) return false;
    if (Now.src === 'spotify' && this.cur) return true;
    if (typeof S !== 'undefined' && S.tab === 'music' && Music.source === 'spotify') return true;
    return false;
  },
  async poll() {
    if (!this.wantPoll() || this._busy) return;
    if (this.mock) {
      if (this.playing && !this.seeking && this.cur) {
        this.progress = Math.min((this.duration || 1) - 1, this.progress + 1500);
        if (this.progress >= (this.duration || 1) - 50) { this.next(true); }
      }
      if (Now.src === 'spotify') MiniBar.progress();
      return;
    }
    try {
      const st = await GET('/api/spotify/player');
      this.apply(st);
    } catch (e) { this.lastErr = e.message || String(e); }
  },
  apply(st) {
    if (!st) return;
    this.devices = st.devices || [];
    this.device = st.device || null;
    this.noDevice = !!st.no_device;
    this.status.preferred_device = st.preferred || this.status.preferred_device;
    const was = this.cur?.key, playing = !!st.is_playing;
    this.shuffle = !!st.shuffle; this.repeat = st.repeat || 'off';
    if (st.track) {
      this.cur = st.track;
      this.duration = st.track.duration || 0;
      if (!this.seeking) this.progress = st.progress_ms || 0;
      this._wasPlaying = this.playing;
      if (!playing) this._vidPause = false;
      this.playing = playing;
      if (playing) {
        Now.set('spotify');
        if (!P.a.paused) P.a.pause();
        if (!this._wasPlaying && !this._vidPause && typeof Vid !== 'undefined' && Vid.el) Vid.close();  // v=83: Spotify newly started/resumed closes the music video
      }
    } else if (Now.src === 'spotify') {
      this.playing = false;
    }
    if (Now.src === 'spotify') {
      if (this.cur?.key !== was) MiniBar.render();
      else { MiniBar.progress(); NowFull.refresh(); }
    }
    if (S.tab === 'music' && Music.source === 'spotify') Music.paintDevices();
  },
  dur() { return (this.duration || this.cur?.duration || 0) / 1000; },
  posTime() { return (this.seeking ? this.seekTo : (this.progress || 0) / 1000); },
  paused() { return !this.playing; },
  volume() { const v = this.device?.volume; return v == null ? +(localStorage.getItem('hubSpVol') ?? .7) : v / 100; },
  setVolume(v) {
    v = Math.max(0, Math.min(1, +v));
    localStorage.setItem('hubSpVol', v);
    if (this.device) this.device.volume = Math.round(v * 100);
    if (this.mock) return;
    PUT('/api/spotify/player/volume?percent=' + Math.round(v * 100) + (this.device?.id ? '&device_id=' + encodeURIComponent(this.device.id) : '')).catch(fail);
  },
  async cmd(method, path, body) {
    if (this.mock) return { ok: true };
    try {
      const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: body != null ? JSON.stringify(body) : undefined });
      if (r.status === 409) { this.noDevice = true; Music.paintDevices(); throw Object.assign(new Error('no_active_device'), { noDevice: true }); }
      if (!r.ok) {
        let d = r.statusText;
        try { d = (await r.json()).detail || d; } catch (e) {}
        if (d === 'no_active_device') { this.noDevice = true; Music.paintDevices(); throw Object.assign(new Error('no_active_device'), { noDevice: true }); }
        throw new Error(d);
      }
      return r.status === 204 ? { ok: true } : r.json().catch(() => ({ ok: true }));
    } catch (e) {
      if (e.noDevice) { toast('No active Spotify device. Pick one under Play on another device.'); throw e; }
      throw e;
    }
  },
  async playContext(body, again) {
    this._busy = true;
    try {
      await this.cmd('PUT', '/api/spotify/player/play' + (this.device?.id ? '?device_id=' + encodeURIComponent(this.device.id) : ''), body);
      Now.set('spotify'); this.playing = true; this.pausedByDim = false;
      if (!P.a.paused) P.a.pause();
      if (typeof Vid !== 'undefined' && Vid.el) Vid.close();  // v=83: starting/resuming regular music closes the music video
      if (this.mock) {
        if (body?.uris?.[0]) {
          const i = Number(String(body.uris[0]).replace(/\D/g, '') || 0);
          this.cur = this.mockTrack(i); this.progress = 0; this.duration = this.cur.duration;
        } else if (body?.context_uri) {
          this.cur = this.mockTrack(0); this.progress = 0; this.duration = this.cur.duration;
        }
        this.playing = true;
      }
      MiniBar.render(); this.start(); setTimeout(() => this.poll(), 400);
    } catch (e) {
      const m = (e && e.message) || '';
      if (!again && !this.mock && this.sdkOn() && !this.remote && /device_not_found|no_active_device|could not find/i.test(m)) {
        this._busy = false; toast('Reconnecting Spotify…');
        const ok = await this.heal('force');
        if (ok) { try { await this.cmd('PUT', '/api/spotify/player/transfer', { device_id: this.sdk.id, play: false }); } catch (x) {} return this.playContext(body, true); }
        fail('Spotify lost the browser player and could not reconnect. Refresh the page.'); return;
      }
      fail(m === 'device_not_found' ? 'Spotify lost the browser player. Refresh the page.' : (e.noDevice ? 'No active Spotify device. Pick one under Play on another device.' : e));
    }
    finally { this._busy = false; }
  },
  playUris(uris, i = 0) { return this.playContext({ uris: uris.slice(i, i + 50) }); },
  playUri(uri, offset) { return this.playContext({ context_uri: uri, offset }); },
  async toggle() {
    if (!this.cur && !this.mock) return this.poll();
    if (this.mock) { this.playing = !this.playing; if (this.playing) if (typeof Vid !== 'undefined' && Vid.el) Vid.close(); MiniBar.render(); NowFull.refresh(); return; }
    try {
      if (!this.playing) { this._vidPause = false; if (typeof Vid !== 'undefined' && Vid.el) Vid.close(); }  // v=83: resuming Spotify closes the music video
      if (this.playing) await this.cmd('PUT', '/api/spotify/player/pause');
      else await this.cmd('PUT', '/api/spotify/player/play');
      this.playing = !this.playing; MiniBar.render(); NowFull.refresh(); setTimeout(() => this.poll(), 400);
    } catch (e) { fail(e); }
  },
  async next() {
    if (this.mock) { const i = (Number(String(this.cur?.key).replace(/\D/g, '') || 0) + 1); this.cur = this.mockTrack(i); this.progress = 0; this.duration = this.cur.duration; this.playing = true; MiniBar.render(); return; }
    try { await this.cmd('POST', '/api/spotify/player/next'); setTimeout(() => this.poll(), 400); } catch (e) { fail(e); }
  },
  async prev() {
    if (this.posTime() > 4) return this.seek(0);
    if (this.mock) { const i = Math.max(0, Number(String(this.cur?.key).replace(/\D/g, '') || 0) - 1); this.cur = this.mockTrack(i); this.progress = 0; this.duration = this.cur.duration; MiniBar.render(); return; }
    try { await this.cmd('POST', '/api/spotify/player/previous'); setTimeout(() => this.poll(), 400); } catch (e) { fail(e); }
  },
  async seek(sec) {
    sec = Math.max(0, sec || 0);
    this.progress = sec * 1000;
    if (this.mock) { Scrub.draw(Now); return; }
    try { await this.cmd('PUT', `/api/spotify/player/seek?position_ms=${Math.round(sec * 1000)}`); } catch (e) { fail(e); }
  },
  async setShuffle(on) {
    this.shuffle = !!on;
    if (!this.mock) { try { await this.cmd('PUT', '/api/spotify/player/shuffle?state=' + (on ? 'true' : 'false')); } catch (e) { fail(e); } }
    MiniBar.render(); Music.npRefresh();
  },
  async cycleRepeat() {
    this.repeat = { off: 'all', all: 'one', one: 'off' }[this.repeat] || 'off';
    if (!this.mock) { try { await this.cmd('PUT', '/api/spotify/player/repeat?state=' + this.repeat); } catch (e) { fail(e); } }
    MiniBar.render(); Music.npRefresh();
  },
  async stop() {
    this.playing = false; this.pausedByDim = false;
    if (!this.mock) { try { await this.cmd('PUT', '/api/spotify/player/pause'); } catch (e) {} }
    this.cur = null; this.queue = [];
    if (Now.src === 'spotify') { Now.set(P.cur ? 'plex' : 'spotify'); }
    MiniBar.render(); Music.markNow();
  },
  async pauseForPlex() {
    if (this._pauseSent) return;
    if (this.mock) { if (this.playing) { this.playing = false; this._pauseSent = true; setTimeout(() => this._pauseSent = false, 800); } return; }
    if (!this.status?.connected || !this.playing) return;
    this._pauseSent = true;
    try { await this.cmd('PUT', '/api/spotify/player/pause'); this.playing = false; } catch (e) {}
    setTimeout(() => this._pauseSent = false, 800);
  },
  pauseForDim() {
    if (this.playing) { this.pausedByDim = true; this.playing = false; if (!this.mock) this.cmd('PUT', '/api/spotify/player/pause').catch(() => {}); MiniBar.render(); }
  },
  resumeFromDim() {
    if (this.pausedByDim) { this.pausedByDim = false; this.playing = true; this._vidPause = false; if (typeof Vid !== 'undefined' && Vid.el) Vid.close(); if (!this.mock) this.cmd('PUT', '/api/spotify/player/play').catch(() => {}); MiniBar.render(); }
  },
  async transfer(id, play = true) {
    if (this.mock) {
      this.devices.forEach(d => d.active = d.id === id);
      this.device = this.devices.find(d => d.id === id) || this.device;
      this.noDevice = false; MiniBar.render(); Music.paintDevices(); toast('Playing on ' + (this.device?.name || 'device'));
      return;
    }
    try {
      await this.cmd('PUT', '/api/spotify/player/transfer', { device_id: id, play });
      this.noDevice = false; toast('Sent to that device'); setTimeout(() => this.poll(), 500);
    } catch (e) { fail(e); }
  },
  async addQueue(uri) {
    if (this.mock) { toast('Added to Spotify queue'); return; }
    try { await this.cmd('POST', '/api/spotify/player/queue', { uri }); toast('Added to Spotify queue'); } catch (e) { fail(e); }
  },
  async loadQueue() {
    if (this.mock) return this.queue;
    try {
      const r = await GET('/api/spotify/queue');
      this.queue = r.items || [];
      return this.queue;
    } catch (e) { return this.queue; }
  },
};

/* ---------- Spotify Web Playback SDK: this browser is a Connect device (v=22) ---------- */
Object.assign(Sp, {
  sdk: { player: null, id: '', ready: false, err: null, loading: false, activated: false, pos: 0, at: 0, vol: null, waiters: [] },
  remote: null, _n: 0,
  deviceName() { return (this.status?.device_name || this.status?.preferred_device || '').trim() || CFG.appName; },
  needsReauth() { return !!(this.status?.connected && !this.status.has_streaming); },
  sdkOn() { return !this.mock && !!this.status?.connected && !!this.status.has_streaming; },
  local() { return !this.mock && this.sdk.ready && !this.remote; },
  sdkError(kind, msg, hard) {
    this.sdk.err = { kind, msg }; if (hard) { this.sdk.ready = false; }
    if (S.tab === 'music') Music.paintDevices();
    if (typeof toast === 'function') toast('⚠️ ' + msg);
  },
  initSdk() {
    if (!this.sdkOn() || this.sdk.player || this.sdk.loading) return;
    if (!window.isSecureContext) { this.sdk.loading = true; this.sdk.err = { kind: 'insecure_context', msg: 'Spotify needs the hub opened over HTTPS.' + (CFG.publicHost ? ' Open https://' + CFG.publicHost + ' instead.' : '') + ' Playing in the browser is blocked on plain http://' + location.host + '.' }; return; }
    this.sdk.loading = true;
    const make = () => {
      const pl = new window.Spotify.Player({
        name: this.deviceName(), volume: +(localStorage.getItem('hubSpVol') ?? .7),
        getOAuthToken: cb => { GET('/api/spotify/token').then(r => cb(r.access_token)).catch(e => this.sdkError('authentication_error', e.message === 'reauth' ? 'Spotify needs a reconnect (new permissions).' : 'Spotify login problem. Reconnect in Settings.', true)); },
      });
      this.sdk.player = pl;
      pl.addListener('ready', ({ device_id }) => {
        if (this.sdk.player !== pl) return; this.sdk.readyAt = Date.now(); this._healFails = 0;
        this.sdk.ready = true; this.sdk.id = device_id; this.sdk.err = null; this.noDevice = false;
        if (!this.remote) this.device = { id: device_id, name: this.deviceName(), type: 'Computer', active: false, volume: Math.round((+(localStorage.getItem('hubSpVol') ?? .7)) * 100) };
        this.sdk.waiters.splice(0).forEach(f => f(true));
        if (S.tab === 'music') Music.paintDevices();
      });
      pl.addListener('not_ready', () => { if (this.sdk.player !== pl) return; this.sdk.ready = false; if (S.tab === 'music') Music.paintDevices(); this.healLater(); });
      pl.addListener('player_state_changed', st => { if (this.sdk.player === pl) this.onSdkState(st); });
      pl.addListener('initialization_error', e => this.sdkError('initialization_error', window.isSecureContext ? 'Use Google Chrome or enable DRM in Firefox' : 'Spotify needs the hub opened over HTTPS (or localhost).', true));
      pl.addListener('authentication_error', e => { if (this.sdk.player !== pl) return; this.sdk.ready = false; this.heal('auth').then(ok => { if (ok) return; setTimeout(() => { if (this.sdk.player === pl) this.heal('force').then(ok2 => { if (!ok2) this.sdkError('authentication_error', 'Spotify login expired. Reconnect in Settings.', true); }); }, 21000); }); });
      pl.addListener('account_error', e => this.sdkError('account_error', 'Spotify Premium is required to play in the browser.', true));
      pl.addListener('playback_error', e => { if (typeof toast === 'function') toast('⚠️ Spotify playback error: ' + (e?.message || 'unknown')); });
      pl.connect().then(ok => { if (ok === false && !this.sdk.err) this.sdkError('initialization_error', 'Could not start the Spotify player. Use Google Chrome or enable DRM in Firefox', true); }).catch(() => {});
    };
    if (window.Spotify && window.Spotify.Player) make();
    else {
      window.onSpotifyWebPlaybackSDKReady = make;
      const sc = document.createElement('script'); sc.src = 'https://sdk.scdn.co/spotify-player.js'; sc.async = true;
      sc.onerror = () => this.sdkError('load_error', "Couldn't load Spotify's player (sdk.scdn.co). Check the internet connection.", true);
      document.head.appendChild(sc);
    }
  },
  sdkReady(ms = 8000) {
    if (this.sdk.ready) return Promise.resolve(true);
    if (this.sdk.err) return Promise.resolve(false);
    return new Promise(res => { const t = setTimeout(() => res(false), ms); this.sdk.waiters.push(v => { clearTimeout(t); res(v); }); });
  },
  activate() { if (this.sdk.player && !this.sdk.activated) { this.sdk.activated = true; try { this.sdk.player.activateElement(); } catch (e) {} } },
  sdkTrack(t) {
    const im = (t.album && t.album.images) || [];
    return { key: t.id || t.uri, uri: t.uri, title: t.name, artist: (t.artists || []).map(a => a.name).join(', '), album: (t.album && t.album.name) || '', albumId: ((t.album && t.album.uri) || '').split(':').pop(), thumb: im[0] && im[0].url ? '/api/spotify/img?u=' + encodeURIComponent(im[0].url) + '&w=300' : '', duration: t.duration_ms || 0, source: 'spotify', playable: true };
  },
  onSdkState(st) {
    if (!st) return; // playback moved to another device
    const t = st.track_window && st.track_window.current_track; if (!t) return;
    const was = this.cur && this.cur.key;
    this.cur = this.sdkTrack(t); this.duration = st.duration || t.duration_ms || 0;
    this.sdk.pos = st.position || 0; this.sdk.at = Date.now(); if (!this.seeking) this.progress = this.sdk.pos;
    if (st.paused) this._vidPause = false;
    this.playing = !st.paused; this.shuffle = !!st.shuffle; this.repeat = ['off', 'all', 'one'][st.repeat_mode] || 'off';
    this.remote = null; if (this.sdk.id) this.device = { ...(this.device || {}), id: this.sdk.id, name: this.deviceName(), active: true };
    if (this.playing) {
      Now.set('spotify');
      if (!P.a.paused) P.a.pause();
      if (!this._wasSdkPlaying && !this._vidPause && typeof Vid !== 'undefined' && Vid.el) Vid.close();  // v=83: Spotify newly started/resumed closes the music video
    }
    this._wasSdkPlaying = this.playing;
    if (Now.src === 'spotify') { if (this.cur.key !== was) MiniBar.render(); else { MiniBar.progress(); NowFull.refresh(); } }
  },
});

Object.assign(Sp, {
  accounts() { return (this.status && this.status.accounts) || []; },
  async switchAccount(id) {
    if (!id || this.switching) return;
    const cur = this.accounts().find(a => a.active);
    if (cur && cur.id === id) return;
    this.switching = true;
    try {
      const pl = this.sdk.player;
      if (pl) { try { await pl.pause(); } catch (e) {} try { pl.disconnect(); } catch (e) {} }
      this.sdk = { player: null, id: '', ready: false, err: null, loading: false, activated: false, pos: 0, at: 0, vol: null, waiters: [] };
      this.remote = null; this.playing = false; this.cur = null; this.queue = []; this.devices = []; this.device = null; this.noDevice = false;
      if (Now.src === 'spotify') { Now.set(P.cur ? 'plex' : 'spotify'); }
      MiniBar.render();
      if (!this.mock) {
        const r = await POST('/api/spotify/accounts/active', { id });
        await this.loadStatus();
        if (this.status) this.status.accounts = r.accounts;
      } else { this.accounts().forEach(a => a.active = a.id === id); }
      toast('Switched to ' + ((this.accounts().find(a => a.id === id) || {}).name || 'account'));
      if (S.tab === 'music' && Music.source === 'spotify') { Music.stack = []; Music.spBrowse(); }
    } catch (e) { fail(e); }
    finally { this.switching = false; }
  },
});
(() => {
  const o = {}; ['toggle', 'next', 'prev', 'seek', 'setVolume', 'volume', 'stop', 'pauseForPlex', 'pauseForDim', 'resumeFromDim', 'poll', 'loadStatus', 'playContext', 'transfer', 'apply'].forEach(k => o[k] = Sp[k]);
  const pl = () => Sp.sdk.player;
  Sp.loadStatus = async function () { const r = await o.loadStatus.apply(this, arguments); this.initSdk(); return r; };
  Sp.playContext = async function (body, again) {
    if (this.sdkOn() && !this.remote) {
      this.activate();
      if (!this.sdk.player) this.initSdk();
      const ok = await this.sdkReady();
      if (!ok) { fail(this.sdk.err ? this.sdk.err.msg : 'Spotify player is not ready yet. Try again in a moment.'); return; }
      this.device = { ...(this.device || {}), id: this.sdk.id, name: this.deviceName() };
    }
    this._stopped = false;
    return o.playContext.call(this, body, again);
  };
  Sp.toggle = function () { if (!this.local()) return o.toggle.apply(this, arguments); this.activate(); if (!this.cur) return; this.playing = !this.playing; if (this.playing) { this._vidPause = false; if (typeof Vid !== 'undefined' && Vid.el) Vid.close(); } MiniBar.render(); NowFull.refresh(); pl().togglePlay().catch(fail); };
  Sp.next = function () { if (!this.local()) return o.next.apply(this, arguments); pl().nextTrack().catch(fail); };
  Sp.prev = function () { if (!this.local()) return o.prev.apply(this, arguments); if (this.posTime() > 4) return this.seek(0); pl().previousTrack().catch(fail); };
  Sp.seek = function (sec) { if (!this.local()) return o.seek.apply(this, arguments); sec = Math.max(0, sec || 0); this.progress = sec * 1000; this.sdk.pos = this.progress; this.sdk.at = Date.now(); pl().seek(Math.round(sec * 1000)).catch(fail); };
  Sp.setVolume = function (v) { if (!this.local()) return o.setVolume.apply(this, arguments); v = Math.max(0, Math.min(1, +v)); localStorage.setItem('hubSpVol', v); if (this.device) this.device.volume = Math.round(v * 100); pl().setVolume(v).catch(() => {}); };
  Sp.volume = function () { if (!this.local()) return o.volume.apply(this, arguments); return +(localStorage.getItem('hubSpVol') ?? .7); };
  Sp.stop = function () { if (!this.local()) return o.stop.apply(this, arguments); this.playing = false; this.pausedByDim = false; pl().pause().catch(() => {}); this.cur = null; this.queue = []; if (Now.src === 'spotify') Now.set(P.cur ? 'plex' : 'spotify'); MiniBar.render(); Music.markNow(); };
  Sp.pauseForPlex = function () { if (!this.local()) return o.pauseForPlex.apply(this, arguments); if (this.playing) { this.playing = false; pl().pause().catch(() => {}); } };
  Sp.pauseForDim = function () { if (!this.local()) return o.pauseForDim.apply(this, arguments); if (this.playing) { this.pausedByDim = true; this.playing = false; pl().pause().catch(() => {}); MiniBar.render(); } };
  Sp.resumeFromDim = function () { if (!this.local()) return o.resumeFromDim.apply(this, arguments); if (this.pausedByDim) { this.pausedByDim = false; this.playing = true; this._vidPause = false; if (typeof Vid !== 'undefined' && Vid.el) Vid.close(); pl().resume().catch(() => {}); MiniBar.render(); } };
  Sp.poll = async function () {
    if (window.Tabs && !Tabs.on('music')) return;
    if (!this.local()) return o.poll.apply(this, arguments);
    const active = Now.src === 'spotify' && this.cur;
    if (active) {
      if (this.playing && !this.seeking) this.progress = Math.min(this.duration || 1e12, this.sdk.pos + (Date.now() - this.sdk.at));
      MiniBar.progress();
      if (++this._n % 4 === 0) { try { const st = await pl().getCurrentState(); if (st) this.onSdkState(st); } catch (e) {} }
    }
    if ((active || (S.tab === 'music' && Music.source === 'spotify')) && ++this._m % 5 === 0) {
      try { // device list for "Play on another device"; switch to remote view if it is playing elsewhere
        const st = await GET('/api/spotify/player'); this.devices = st.devices || [];
        if (st.device && st.device.id !== this.sdk.id && st.is_playing && st.track) { this.remote = st.device.id; return o.apply.call(this, st); }
        if (S.tab === 'music') Music.paintDevices();
      } catch (e) {}
    }
  };
  Sp._m = 0;
  Sp.wantPoll = (w => function () { return (this.local() ? true : w.apply(this, arguments)); })(Sp.wantPoll);
  Sp.apply = function (st) {
    o.apply.apply(this, arguments);
    if (st && st.device && this.sdk.id && st.device.id === this.sdk.id) { this.remote = null; }
  };
  Sp.transfer = async function (id, play = true) {
    if (this.mock) return o.transfer.apply(this, arguments);
    if (id === 'local' || id === this.sdk.id) {
      this.activate(); this.remote = null;
      if (!this.sdk.ready) return fail('Browser player is not ready.');
      this.device = { ...(this.device || {}), id: this.sdk.id, name: this.deviceName() };
      try { await this.cmd('PUT', '/api/spotify/player/transfer', { device_id: this.sdk.id, play }); toast('Playing on this browser'); } catch (e) { fail(e); }
      if (S.tab === 'music') Music.paintDevices(); return;
    }
    this.remote = id; if (this.playing && pl()) pl().pause().catch(() => {});
    await o.transfer.apply(this, arguments);
    if (S.tab === 'music') Music.paintDevices();
  };
  // first tap: satisfy the browser autoplay policy
  document.addEventListener('pointerdown', () => Sp.activate(), true);
})();

if (typeof location !== 'undefined' && /(?:\?|&)mockSpotify=1(?:&|$)/.test(location.search)) {
  setTimeout(() => Sp.enableMock(), 0);
}


const Scrub = {
  html() { return `<div class="scrub" data-scrub><span class="t0">0:00</span><div class="scrub-hit"><div class="scrub-track"><i class="scrub-fill"></i><b class="scrub-thumb"></b></div><span class="scrub-tip hidden">0:00</span></div><span class="t1"></span></div>`; },
  bind(root, src) {
    src = src || Now;
    const el = root.matches?.('[data-scrub]') ? root : $('[data-scrub]', root);
    if (!el || el._scrubBound) return;
    el._scrubBound = true; el._scrubSrc = src;
    const hit = $('.scrub-hit', el);
    const frac = ev => { const r = hit.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); };
    const update = ev => { const d = src.dur() || 0, f = frac(ev); src.seekTo = f * d; this.paint(el, f, src.seekTo, d, src.seekTo, src); };
    hit.addEventListener('pointerdown', ev => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      ev.preventDefault();
      try { hit.setPointerCapture(ev.pointerId); } catch (e) {}
      src.seeking = true; update(ev);
      if (src === (typeof Vid !== 'undefined' && Vid.media) && Vid.showUi) Vid.showUi();
    });
    hit.addEventListener('pointermove', ev => { if (src.seeking) update(ev); });
    const up = ev => { if (!src.seeking) return; try { if (hit.hasPointerCapture?.(ev.pointerId)) hit.releasePointerCapture(ev.pointerId); } catch (e) {} src.seeking = false; update(ev); src.seek(src.seekTo); this.draw(src); if (src === (typeof Vid !== 'undefined' && Vid.media) && Vid.showUi) Vid.showUi(); };
    hit.addEventListener('pointerup', up); hit.addEventListener('pointercancel', up);
  },
  draw(src) {
    src = src || Now;
    if (src.seeking) return;
    const d = src.dur() || 0, t = src.posTime(), f = d ? Math.min(1, t / d) : 0;
    $$('[data-scrub]').forEach(el => { if ((el._scrubSrc || Now) === src) this.paint(el, f, t, d, undefined, src); });
  },
  paint(el, f, t, d, preview, src) {
    const show = preview ?? t;
    const fill = $('.scrub-fill', el), thumb = $('.scrub-thumb', el);
    if (fill) fill.style.width = (f * 100) + '%';
    if (thumb) thumb.style.left = (f * 100) + '%';
    const t0 = $('.t0', el), t1 = $('.t1', el);
    if (t0) t0.textContent = fmtDur(show * 1000) || '0:00';
    if (t1) t1.textContent = d ? '−' + (fmtDur(Math.max(0, d - show) * 1000) || '0:00') : '';
    const tip = $('.scrub-tip', el);
    if (tip) { if (src && src.seeking) { tip.classList.remove('hidden'); tip.textContent = fmtDur(show * 1000) || '0:00'; tip.style.left = (f * 100) + '%'; } else tip.classList.add('hidden'); }
  },
};

/* v=48: room for the mini player bar. The bar's height and position change with the layout (scrub row, portrait bottom nav,
   container sizes, safe-area insets) and body.playing is only set for Plex, so measure how much of the viewport bottom the visible
   bar covers and publish it as --mbar on <html>. style.css keeps main, toasts, PiP and the timer alarm above it. 0px when hidden. */
const MiniClear = {
  ro: null, el: null,
  set() {
    const el = MiniBar.el, root = document.documentElement;
    const on = el && el.isConnected && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
    const h = on ? Math.max(0, Math.ceil(innerHeight - el.getBoundingClientRect().top)) : 0;
    const v = h + 'px';
    if (root.style.getPropertyValue('--mbar') !== v) root.style.setProperty('--mbar', v);
  },
  watch() {
    const el = MiniBar.el;
    if (el !== this.el) { if (this.ro) this.ro.disconnect(); this.ro = null; this.el = el; if (el && 'ResizeObserver' in window) { this.ro = new ResizeObserver(() => this.set()); this.ro.observe(el); } }
    this.set();
  },
};
addEventListener('resize', () => MiniClear.set());
addEventListener('orientationchange', () => setTimeout(() => MiniClear.set(), 50));
if (window.visualViewport) visualViewport.addEventListener('resize', () => MiniClear.set());

const MiniBar = {
  el: null,
  render() {
    const t = (window.Tabs && !Tabs.on('music')) || (typeof Vid !== 'undefined' && Vid.el) ? null : Now.cur;  // v=56: Music hidden = no mini player; v=80: hidden while a video is open
    if (!t) { this.el?.remove(); this.el = null; document.body.classList.remove('playing'); NowFull.close(); MiniClear.watch(); return; }
    if (!this.el) { this.el = document.createElement('div'); this.el.className = 'mini glass'; document.body.appendChild(this.el); }
    const playing = !Now.paused();
    const srcTag = Now.src === 'spotify' ? SRCB.spotify : (SRCB[t?.src] || SRCB.plex);
    this.el.innerHTML = `<div class="mini-row">
      <div class="art" data-malbum style="background-image:url('${esc(artUrl(t, 160))}')" title="Open album"></div>
      <div class="meta" data-malbum title="Open album"><b>${esc(t.title)}</b><span class="mline"><span class="mtx">${esc(t.artist)}${t.album ? ' · ' + esc(t.album) : ''}</span>${srcTag}</span></div>
      <div class="mini-ctl">
        <button class="pbtn ${Now.shuffle ? 'on' : ''}" data-mp="shuffle" title="Shuffle">${MI.shuffle}</button>
        <button class="pbtn" data-mp="prev">${MI.prev}</button>
        <button class="pbtn big" data-mp="toggle">${playing ? MI.pause : MI.play}</button>
        <button class="pbtn" data-mp="next">${MI.next}</button>
        <button class="pbtn" data-mp="stop" title="Stop">${MI.stop}</button>
        <button class="pbtn ${Now.repeat !== 'off' ? 'on' : ''}" data-mp="repeat" title="Repeat ${Now.repeat}" style="position:relative">${MI.repeat}${Now.repeat === 'one' ? '<small style="position:absolute;font-size:.75rem;font-weight:800;bottom:.5rem;right:.75rem">1</small>' : ''}</button>
        <button class="pbtn" data-mm="np" title="Up next">${MI.queue}</button>
        <span class="volwrap"><span style="color:var(--muted);display:inline-flex">${MI.vol}</span><input type="range" class="vol nokb" min="0" max="1" step="0.02" value="${Now.volume()}" data-mvol></span>
        <button class="pbtn mini-vol" data-mvolbtn aria-haspopup="true" aria-expanded="false" title="Volume" aria-label="Volume">${MI.vol}</button>
        <button class="pbtn mini-more" data-mmore aria-haspopup="true" aria-expanded="false" title="More" aria-label="More controls">${MI.more}</button>
        <button class="pbtn" data-nf="open" title="Expand" aria-label="Expand">${MI.chevUp}</button>
      </div>
      <div class="mini-menu glass hidden" role="menu">
        <button class="pbtn ${Now.shuffle ? 'on' : ''}" data-mp="shuffle" title="Shuffle" aria-label="Shuffle">${MI.shuffle}</button>
        <button class="pbtn" data-mp="prev" aria-label="Previous">${MI.prev}</button>
        <button class="pbtn" data-mp="stop" title="Stop" aria-label="Stop">${MI.stop}</button>
        <button class="pbtn ${Now.repeat !== 'off' ? 'on' : ''}" data-mp="repeat" title="Repeat ${Now.repeat}" aria-label="Repeat ${Now.repeat}" style="position:relative">${MI.repeat}${Now.repeat === 'one' ? '<small style="position:absolute;font-size:.75rem;font-weight:800;bottom:.5rem;right:.75rem">1</small>' : ''}</button>
        ${S.tab === 'music' ? '' : `<button class="pbtn" data-mm="np" title="Up next" aria-label="Up next">${MI.queue}</button>`}
        <span class="volwrap"><span style="color:var(--muted);display:inline-flex">${MI.vol}</span><input type="range" class="vol nokb" min="0" max="1" step="0.02" value="${Now.volume()}" data-mvol aria-label="Volume"></span>
      </div>
    </div>${Scrub.html()}`;
    $$('[data-mvol]', this.el).forEach(v => v.oninput = e => { Now.setVolume(+e.target.value); NowFull.syncVol(); $$('[data-mvol]', this.el).forEach(o => { if (o !== e.target) o.value = e.target.value; }); });
    if (this.menuOpen && this.canMenu()) { const m = $('.mini-menu', this.el); if (m) m.classList.remove('hidden'); const b = $('[data-mmore]', this.el); if (b) b.setAttribute('aria-expanded', 'true'); } else this.menuOpen = false;
    Scrub.bind(this.el); Scrub.draw();
    NowFull.refresh();
    MiniClear.watch();
  },
  menuOpen: false,
  compact() { const b = this.el && $('[data-mmore]', this.el); return !!b && getComputedStyle(b).display !== 'none'; },
  // v=51: the overflow menu can also be opened from the portrait volume button
  volBtn() { const b = this.el && $('[data-mvolbtn]', this.el); return !!b && getComputedStyle(b).display !== 'none'; },
  canMenu() { return this.compact() || this.volBtn(); },
  setMenu(open) {
    this.menuOpen = !!open && this.canMenu();
    const m = this.el && $('.mini-menu', this.el), b = this.el && $('[data-mmore]', this.el), v = this.el && $('[data-mvolbtn]', this.el);
    if (m) m.classList.toggle('hidden', !this.menuOpen);
    if (b) b.setAttribute('aria-expanded', String(this.menuOpen));
    if (v) v.setAttribute('aria-expanded', String(this.menuOpen));
  },
  progress() { Scrub.draw(); if (Now.src === 'plex') P.maybeRefill(); },
};


/* ---------- fullscreen now playing (in-app overlay over rail + content; never the browser Fullscreen API) ---------- */
const NowFull = {
  el: null, key: null, showQ: false,
  isOpen() { return !!this.el; },
  open() {
    if (!Now.cur) return;
    closeAllModals(); hideOsk();
    if (!this.el) {
      this.el = document.createElement('div'); this.el.className = 'nowfull'; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Now playing');
      document.body.appendChild(this.el); document.body.classList.add('nf-open'); MiniClear.set();
      this.bindSwipe();
    }
    this.key = null; this.refresh(); Precip.check?.();
    if (window.Timers) Timers.paintFull();  // v=82
  },
  close() {
    if (!this.el) return;
    this.el.remove(); this.el = null; this.key = null; this.showQ = false; this._qOnce = false;
    document.body.classList.remove('nf-open'); Precip.check?.(); MiniClear.set();
  },
  refresh() {
    if (!this.el) return;
    const t = Now.cur; if (!t) return this.close();
    const art = artUrl(t, 900);
    if (this.key !== String(t.key)) {
      this.key = String(t.key);
      this.el.innerHTML = `<div class="nf-bg" style="${art ? `background-image:url('${esc(art)}')` : ''}"></div><div class="nf-shade"></div>
        <button class="pbtn nf-min" data-nf="close" title="Minimize" aria-label="Minimize">${MI.chevDown}</button>
        <div class="nf-body">
          <div class="nf-art" data-malbum style="${art ? `background-image:url('${esc(art)}')` : ''}" title="Open album">${art ? '' : '💿'}</div>
          <div class="nf-info">
            <div class="nf-meta"><h2 id="nfTitle">${esc(t.title)}</h2><p class="nf-artist">${esc(t.artist || '')}${Now.src === 'spotify' ? SRCB.spotify : (SRCB[t.src] || SRCB.plex)}</p><p class="nf-album" data-malbum>${esc(t.album || '')}${t.year ? ' · ' + t.year : ''}</p></div>
            <div class="nf-scrub">${Scrub.html()}</div>
            <div class="nf-ctl" id="nfCtl"></div>
            <div class="nf-row2"><span class="volwrap"><span aria-hidden="true">${MI.vol}</span><input type="range" class="vol nokb" min="0" max="1" step="0.02" value="${Now.volume()}" data-nfvol aria-label="Volume"></span>
              <button class="btn" data-nf="queue">${MI.queue} Up next</button></div>
          </div>
        </div>
        <div class="nf-q glass ${this.showQ ? '' : 'hidden'}"><div class="nf-qhead"><h3>Up next</h3><button class="btn" data-nf="queue">${I.close}</button></div><div class="scroll nf-qlist" id="nfQ"></div></div>`;
      $('[data-nfvol]', this.el).oninput = e => { Now.setVolume(+e.target.value); const mv = MiniBar.el && $('[data-mvol]', MiniBar.el); if (mv) mv.value = Now.volume(); };
      Scrub.bind($('.nf-scrub', this.el));
    }
    $('#nfCtl', this.el).innerHTML = `<button class="pbtn ${Now.shuffle ? 'on' : ''}" data-mp="shuffle" title="Shuffle" aria-label="Shuffle">${MI.shuffle}</button>
      <button class="pbtn" data-mp="prev" aria-label="Previous">${MI.prev}</button>
      <button class="pbtn big" data-mp="toggle" aria-label="Play/pause">${Now.paused() ? MI.play : MI.pause}</button>
      <button class="pbtn" data-mp="next" aria-label="Next">${MI.next}</button>
      <button class="pbtn" data-mp="stop" title="Stop" aria-label="Stop">${MI.stop}</button>
      <button class="pbtn ${Now.repeat !== 'off' ? 'on' : ''}" data-mp="repeat" title="Repeat ${Now.repeat}" aria-label="Repeat ${Now.repeat}" style="position:relative">${MI.repeat}${Now.repeat === 'one' ? '<small class="r1">1</small>' : ''}</button>`;
    this.renderQ(); Scrub.draw();
  },
  renderQ() {
    const q = this.el && $('#nfQ', this.el); if (!q) return;
    $('.nf-q', this.el).classList.toggle('hidden', !this.showQ);
    if (!this.showQ) return;
    if (Now.src === 'spotify') {
      const rows = [Sp.cur, ...(Sp.queue || [])].filter(Boolean);
      if (!this._qOnce) { this._qOnce = true; Sp.loadQueue().then(() => { if (this.showQ && this.el && Now.src === 'spotify') this.renderQ(); }); }
      q.innerHTML = rows.length ? `<div class="tracks">${rows.map((x, j) => `<div class="tr ${j === 0 ? 'now' : ''}"><span class="n">${j === 0 ? '▶' : j}</span><div class="tt">${esc(x.title)}<span>${esc(x.artist)}</span></div><span class="d">${fmtDur(x.duration)}</span></div>`).join('')}</div>` : `<div class="empty">Spotify does not always share the rest of the queue. What’s playing still shows here.</div>`;
      return;
    }
    q.innerHTML = `<div class="tracks">${P.order.slice(P.pos).slice(0, 200).map((qi, j) => { const x = P.q[qi], i = P.pos + j; return `<div class="tr ${j === 0 ? 'now' : ''}" data-mq="${i}"><span class="n">${j === 0 ? '▶' : j}</span><div class="tt">${esc(x.title)}<span>${esc(x.artist)}</span></div><span class="d">${fmtDur(x.duration)}</span><span class="qact">${j ? `<button class="icon" data-qup="${i}" title="Move up">↑</button>` : ''}${i < P.order.length - 1 ? `<button class="icon" data-qdn="${i}" title="Move down">↓</button>` : ''}<button class="icon" data-qrm="${i}" title="Remove">×</button></span></div>`; }).join('')}</div>`;
  },
  syncVol() { const v = this.el && $('[data-nfvol]', this.el); if (v) v.value = Now.volume(); },
  bindSwipe() {
    const el = this.el; let y0 = null, x0 = 0, id = null;
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('button,input,.scrub,.nf-q,[data-malbum]')) return;
      y0 = e.clientY; x0 = e.clientX; id = e.pointerId;
    });
    el.addEventListener('pointermove', e => {
      if (y0 == null || e.pointerId !== id) return;
      const dy = e.clientY - y0; const b = $('.nf-body', el);
      if (dy > 0 && Math.abs(e.clientX - x0) < dy) { if (b) { b.style.transform = `translateY(${Math.min(dy, 260) * .6}px)`; b.style.opacity = String(1 - Math.min(dy, 260) / 600); } }
    });
    const end = e => {
      if (y0 == null || e.pointerId !== id) return;
      const dy = e.clientY - y0, dx = Math.abs(e.clientX - x0); y0 = null;
      const b = $('.nf-body', el); if (b) { b.style.transform = ''; b.style.opacity = ''; }
      if (dy > 110 && dx < dy) this.close();
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  },
};

/* ---------- library views ---------- */
const Music = {
  view: 'albums', stack: [], items: [], total: 0, section: '', sections: [], sectionKey: '', _secSrc: '', list: null, status: null,
  source: localStorage.getItem('hubMusicSrc') || 'plex',
  spView: localStorage.getItem('hubSpView') || 'playlists',
  activeSec() {
    return Music.sections.find(s => String(s.key) === String(Music.sectionKey)) || Music.sections[0] || null;
  },
  secKind(sec) {
    if (!sec) return 'music';
    const t = String(sec.type || '').toLowerCase();
    if (t === 'artist' || t === 'music') return 'music';
    if (t === 'show' || t === 'tvshows') return 'show';
    if (t === 'photo' || t === 'photos') return 'photo';
    if (t === 'clip' || t === 'musicvideos' || t === 'homevideos' || /music\s*-?\s*videos?|musikvideos?|clips?|home\s*videos?|youtube/i.test(sec.title || '')) return 'clip';
    return 'movie';
  },
  async loadSections() {
    try {
      const r = await GET(Music.lib() + '/sections');
      Music.sections = Array.isArray(r) ? r : [];
    } catch (e) { Music.sections = []; }
    Music._secSrc = Music.source;
    const keys = new Set(Music.sections.map(s => String(s.key)));
    const saved = localStorage.getItem('hubMusicSec_' + Music.source) || '';
    if (!keys.has(String(Music.sectionKey))) {
      Music.sectionKey = keys.has(saved) ? saved : (Music.sections[0] ? String(Music.sections[0].key) : '');
    }
    if (Music.sectionKey) localStorage.setItem('hubMusicSec_' + Music.source, Music.sectionKey);
  },
  setSource(s) {
    Music.source = MP.has(s) ? s : 'plex';
    localStorage.setItem('hubMusicSrc', Music.source);
    Music.stack = []; Music.items = []; Music.q = ''; Music.sections = []; Music.sectionKey = '';
    if (Music.source === 'spotify' && !['playlists','albums','tracks','artists','recent','search'].includes(Music.spView)) Music.spView = 'playlists';
    if ((Music.source === 'plex' || Music.source === 'jellyfin') && !['albums','artists','playlists','recent'].includes(Music.view)) Music.view = 'albums';
    Music.render();
  },
  async render() {
    $('#main').innerHTML = `<section class="view"><div class="panel glass"><div class="empty">Loading music…</div></div></section>`;
    const plexP = GET('/api/plex/status').then(r => { Music.status = r; }, () => { Music.status = { linked: false, err: true }; });
    const jfP = Promise.all([GET('/api/jellyfin/status').then(r => { Music.jf = r; }, () => { Music.jf = { linked: false, err: true }; }), Ha.loadStatus()]);
    if (Music.source === 'spotify') { await Sp.loadStatus(); plexP.then(() => {}); }
    else await Promise.all([plexP, jfP, Sp.loadStatus()]);
    if (S.tab !== 'music') return;
    Promise.all([plexP, jfP]).then(() => { const seg = $('.srcseg'); if (S.tab === 'music' && seg) seg.outerHTML = Music.srcTabs(); });
    const shown = MP.shown();
    if (MP.known() && !shown.length) return Music.setup();
    if (MP.known() && !shown.includes(Music.source)) { Music.source = shown[0]; localStorage.setItem('hubMusicSrc', Music.source); }
    if (Music.source === 'spotify') return Music.spBrowse();
    if (Music.source === 'ha') return Music.haView();
    if (Music.source === 'jellyfin') {
      await Music.loadSections();
      if (S.tab !== 'music' || Music.source !== 'jellyfin') return;
      if (Music.stack.length) return Music.showDetail(Music.stack[Music.stack.length - 1], true);
      return Music.browse();
    }
    if (!Music.status.linked) {
      Music.sections = []; Music.sectionKey = '';
      Music.shell(`<div class="empty" style="text-align:center"><div style="font-size:4rem">🎵</div><h2 style="margin:.75rem 0 0">Plex isn't linked yet</h2><p class="muted" style="max-width:35rem;margin:.5rem auto">Link the hub to Plex once and your music library will show up here. The link stays on the hub server; this screen never sees your Plex password or token.</p>
        <button class="btn primary" data-mm="link">Link Plex</button></div>`);
      return;
    }
    await Music.loadSections();
    if (S.tab !== 'music' || Music.source !== 'plex') return;
    if (Music.stack.length) return Music.showDetail(Music.stack[Music.stack.length - 1], true);
    Music.browse();
  },
  haStack: [],
  async haView() {
    Music.shell(`<div class="haplayers" id="haPl"><span class="muted">Finding speakers…</span></div><div id="haNow"></div><div id="haBr"></div>`);
    Ha.start();
    let r; try { r = await GET('/api/ha/players'); } catch (e) { $('#haPl').innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; return; }
    Ha.players = r.players || [];
    if (!Ha.status.entity && Ha.players[0]) { await PUT('/api/ha/player', { entity: Ha.players[0].id }).catch(() => {}); Ha.status.entity = Ha.players[0].id; }
    Music.haPlayers(); Ha.poll(); Music.haBrowse();
  },
  haPlayers() {
    const el = $('#haPl'); if (!el) return;
    el.innerHTML = Ha.players.length ? Ha.players.map(p => `<button class="fchip hachip ${p.id === Ha.status.entity ? 'on' : ''}" data-haent="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(p.state)}</small></button>`).join('')
      : '<div class="empty">No media players found in Home Assistant.</div>';
  },
  haNow() {
    const el = $('#haNow'); if (!el) return; const st = Ha.st;
    if (!st) { el.innerHTML = ''; return; }
    const t = Ha.cur;
    el.innerHTML = `<div class="hanow"><div class="cv" ${t?.thumb ? `style="background-image:url('${esc(t.thumb)}')"` : ''}>${t?.thumb ? '' : '🔈'}</div><div class="hameta"><b>${esc(t ? t.title : st.name)}</b><span class="muted">${esc(t ? [t.artist, t.album].filter(Boolean).join(' · ') : 'Nothing playing')} · ${esc(st.state)}</span></div>
      ${Now.src === 'ha' ? '' : `<button class="btn primary" data-hatake>${MI.play} Control here</button>`}</div>`;
  },
  async haBrowse(node) {
    const el = $('#haBr'); if (!el) return;
    if (node === undefined) Music.haStack = [];
    const cur = Music.haStack[Music.haStack.length - 1];
    el.innerHTML = '<div class="empty">Loading…</div>';
    let r; try { r = await GET('/api/ha/browse' + (cur ? `?id=${encodeURIComponent(cur.id)}&type=${encodeURIComponent(cur.type)}` : '')); }
    catch (e) { el.innerHTML = `<div class="empty muted">${esc(e.message)}<br><span class="muted">Start music in the speaker's own app, then control it from the bar below.</span></div>`; return; }
    Music.haItems = r.children || [];
    el.innerHTML = `<div class="habar">${Music.haStack.length ? `<button class="btn" data-haback>${I.left} Back</button>` : ''}<h3>${esc(r.title || 'Browse')}</h3></div>` +
      (Music.haItems.length ? `<div class="mgrid">${Music.haItems.map((c, i) => `<div class="mcard" data-hai="${i}"><div class="cv" ${c.thumb ? `style="background-image:url('${esc(c.thumb)}')"` : ''}>${c.thumb ? '' : (c.can_expand ? '📁' : '🎵')}</div><b>${esc(c.title)}</b><span>${c.can_play ? 'Play' : 'Open'}</span></div>`).join('')}</div>` : '<div class="empty">Nothing here.</div>');
  },
  srcTabs() {
    const ks = MP.shown();
    return `<div class="seg srcseg${ks.length < 2 ? ' one' : ''}">${ks.map(k => `<button class="${Music.source === k ? 'on' : ''}" data-msrc="${k}">${esc(MP.defs[k].label)}</button>`).join('')}</div>`;
  },
  setup() {  // nothing set up yet: one friendly starting point instead of a provider-specific error
    $('#main').innerHTML = `<section class="view"><div class="toolbar musictb"><h1>Music</h1></div><div class="panel glass scroll" id="mBody" style="display:block">
      <div class="empty" style="text-align:center"><div style="font-size:4rem">🎵</div><h2 style="margin:.75rem 0 0">Set up music</h2>
      <p class="muted" style="max-width:35rem;margin:.5rem auto">Connect a music library once and it shows up here. Plex links with a short code; nothing is typed on this screen. Jellyfin and Spotify are in Settings → Music.</p>
      <div class="row" style="justify-content:center;flex-wrap:wrap;gap:.5rem"><button class="btn primary" data-mm="link">Link Plex</button><button class="btn" data-tab="settings" data-scat="music">Open Settings</button></div></div></div></section>`;
  },
  subTabs(back) {
    if (Music.source === 'ha') return '';
    if (Music.source === 'spotify') {
      const v = Music.spView;
      return `<div class="seg">${[['playlists','Playlists'],['albums','Albums'],['tracks','Liked songs'],['artists','Artists'],['recent','Recently played'],['search','Search']].map(([k,l]) => `<button class="${!back && v === k ? 'on' : ''}" data-sv="${k}">${l}</button>`).join('')}</div>`;
    }
    if (!Music.sections.length) return '';
    return `<div class="seg libseg">${Music.sections.map(s => `<button class="${!back && String(Music.sectionKey) === String(s.key) ? 'on' : ''}" data-mlib="${esc(s.key)}">${esc(s.title)}</button>`).join('')}</div>`;
  },
  shell(inner, back) {
    const sp = Music.source === 'spotify', ha = Music.source === 'ha';
    const sec = Music.activeSec();
    const ph = sec ? `Search ${sec.title}…` : 'Search music…';
    $('#main').innerHTML = `<section class="view"><div class="toolbar musictb">${back ? `<button class="btn" data-mm="back">${I.left} Back</button>` : ''}<h1>Music</h1>
      ${Music.srcTabs()}${Music.subTabs(back)}
      <div class="grow"></div>${sp || ha ? '' : `<input class="inp" id="mSearch" placeholder="${esc(ph)}" style="width:16.25rem" value="${esc(Music.q || '')}"><button class="btn" data-mm="search">Search</button>`}${Now.cur ? `<button class="btn" data-mm="np">${MI.queue} Now playing</button>` : ''}${sp ? `<div class="sprow"><div class="spaccs" id="spAcc"></div><div class="devwrap" id="spDevBtn"></div></div>` : ''}<div id="spDev" class="spdevhost"></div></div>
      <div class="panel glass scroll" id="mBody" style="display:block">${inner}</div></section>`;
    Music.bindSearch();
    Music.paintDevices();
    if (sp) Sp.start();
  },
  paintDevices() {
    const host = $('#spDev'); if (!host) return; const ah = $('#spAcc');
    if (Music.source !== 'spotify') { host.innerHTML = ''; if (ah) ah.innerHTML = ''; const dh = $('#spDevBtn'); if (dh) dh.innerHTML = ''; return; }
    if (!Sp.status?.connected && !Sp.mock) { host.innerHTML = ''; if (ah) ah.innerHTML = ''; const dh = $('#spDevBtn'); if (dh) dh.innerHTML = ''; return; }
    const banner = (title, msg, btn) => `<div class="spbanner glass"><div><b>${esc(title)}</b><div class="muted">${esc(msg)}</div></div>${btn || ''}</div>`;
    const toSet = '<button class="btn primary" data-tab="settings" data-scat="music">Reconnect in Settings</button>';
    if (Sp.needsReauth()) { host.innerHTML = banner('Reconnect Spotify', 'Playing in this browser needs new permissions. Reconnect once in Settings.', toSet); return; }
    const er = Sp.sdk && Sp.sdk.err;
    let msg = '';
    if (er) {
      const t = { initialization_error: ['Browser playback unavailable', ''], account_error: ['Spotify Premium needed', ''], authentication_error: ['Spotify login expired', ''], load_error: ['Spotify player did not load', ''], insecure_context: ['Open the hub over HTTPS', ''] }[er.kind] || ['Spotify player problem', ''];
      msg = banner(t[0], er.msg, er.kind === 'authentication_error' ? toSet : '');
    }
    const devs = (Sp.devices || []).filter(d => d.id !== Sp.sdk.id && (d.name || '') !== Sp.deviceName());
    const pref = (Sp.status.preferred_device || '').toLowerCase();
    const nm = d => esc(d.name);
    let here = '';
    if (Sp.sdk.ready) here = `<button class="devitem ${!Sp.remote ? 'on' : ''}" data-sdev="local">${MI.speaker}<span>This browser · ${esc(Sp.deviceName())}</span></button>`;
    else if (!er && Sp.sdkOn()) here = '<div class="muted devnote">Starting browser player…</div>';
    const isOn = d => Sp.remote === d.id || (Sp.remote == null && !Sp.sdk.ready && (d.active || Sp.device?.id === d.id));
    const others = devs.length ? `<div class="muted devnote">Play on another device</div>` + devs.map(d => `<button class="devitem ${isOn(d) ? 'on' : ''}" data-sdev="${esc(d.id)}">${MI.speaker}<span>${nm(d)}</span></button>`).join('') : '';
    const curDev = Sp.remote ? (devs.find(d => d.id === Sp.remote) || { name: 'Other device' }) : null;
    const short = curDev ? curDev.name : (Sp.sdk.ready ? 'This browser' : (Sp.sdkOn() && !er ? 'Starting…' : 'No device'));
    const dbtn = $('#spDevBtn');
    if (dbtn) dbtn.innerHTML = `<button class="devbtn ${Music._devOpen ? 'on' : ''}" data-sdevtog title="Playing on: ${esc(curDev ? curDev.name : Sp.deviceName())}" aria-label="Choose playback device">${MI.speaker}<span class="devlbl">${esc(short)}</span></button>${Music._devOpen ? `<div class="devpop glass">${here}${others || (here ? '' : '<div class="muted devnote">No devices found</div>')}</div>` : ''}`;
    const accts = Sp.accounts();
    const acc = accts.length ? accts.map(a => `<button class="fchip acct ${a.active ? 'on' : ''}" data-sacct="${esc(a.id)}">${a.avatar ? `<img class="acav" src="${esc(a.avatar)}" alt="">` : `<span class="acav ph">${esc((a.name || '?')[0].toUpperCase())}</span>`}${esc(a.name)}</button>`).join('') : '';
    if (ah) ah.innerHTML = acc;
    host.innerHTML = msg;
  },
  card(it, opts) {
    const poster = !!(opts && opts.poster);
    if (it.type === 'show') {
      const sub = [it.year, it.seasons ? `${it.seasons} season${it.seasons === 1 ? '' : 's'}` : (it.count ? `${it.count} episodes` : '')].filter(Boolean).join(' · ');
      return `<div class="mcard poster" data-mo="show:${esc(it.key)}"><div class="cv" ${it.thumb ? `style="background-image:url('${esc(it.thumb)}&w=400')"` : ''}>${it.thumb ? '' : '📺'}</div><b>${esc(it.title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
    }
    if (it.type === 'season') {
      const sub = it.count ? `${it.count} episode${it.count === 1 ? '' : 's'}` : (it.year ? String(it.year) : '');
      return `<div class="mcard poster" data-mo="season:${esc(it.key)}"><div class="cv" ${it.thumb ? `style="background-image:url('${esc(it.thumb)}&w=400')"` : ''}>${it.thumb ? '' : '📺'}</div><b>${esc(it.title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
    }
    if (it.type === 'photo') {
      return `<div class="mcard" data-mphoto="${esc(it.key)}"><div class="cv" ${it.thumb ? `style="background-image:url('${esc(it.thumb)}&w=480')"` : ''}>${it.thumb ? '' : '📷'}</div><b>${esc(it.title)}</b>${it.year ? `<span>${esc(it.year)}</span>` : ''}</div>`;
    }
    if (it.type === 'video') {
      const sub = poster
        ? [it.year, it.duration ? fmtDur(it.duration) : ''].filter(Boolean).join(' · ')
        : [it.artist, it.year, it.duration ? fmtDur(it.duration) : ''].filter(Boolean).join(' · ');
      return `<div class="mcard vcard${poster ? ' poster' : ''}" data-mvid="${esc(it.key)}"><div class="cv" ${it.thumb ? `style="background-image:url('${esc(it.thumb)}&w=480')"` : ''}>${it.thumb ? '' : '🎬'}<i class="vplay">${MI.play}</i></div><b>${esc(it.title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
    }
    const round = it.type === 'artist';
    const sub = it.type === 'album' ? (it.artist || '') + (it.year ? ' · ' + it.year : '') : it.type === 'playlist' ? `${it.count || 0} tracks` : '';
    return `<div class="mcard ${round ? 'round' : ''}" data-mo="${it.type}:${esc(it.key)}"><div class="cv" ${it.thumb ? `style="background-image:url('${esc(it.thumb)}')"` : ''}>${it.thumb ? '' : (round ? '🎤' : '💿')}</div><b>${esc(it.title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
  },
  lib() { return (MP.defs[Music.source] || {}).lib || '/api/plex'; },
  async browse(more) {
    const sec = Music.activeSec();
    Music.stack = []; Music.q = '';
    if (!sec) {
      const act = Music.source === 'jellyfin' ? 'jflibs' : 'plexlibs';
      Music.shell(`<div class="empty" style="text-align:center"><p>No libraries are selected yet.</p><button class="btn primary" data-mm="${act}">Choose libraries</button></div>`);
      return;
    }
    const secKey = String(sec.key), kind = Music.secKind(sec);
    const v = kind === 'music' ? (['albums','artists','playlists','recent'].includes(Music.view) ? Music.view : 'albums') : kind;
    if (!more) { Music.items = []; Music.shell(`<div class="empty">Loading…</div>`); }
    try {
      if (kind === 'music') {
        if (v === 'playlists') { Music.items = await GET(Music.lib() + '/playlists'); Music.total = Music.items.length; }
        else {
          const url = Music.lib() + (v === 'artists' ? '/artists' : '/albums');
          const r = await GET(`${url}?section=${encodeURIComponent(secKey)}&start=${Music.items.length}&size=120${v === 'recent' ? '&sort=addedAt:desc' : ''}`);
          Music.items = Music.items.concat(r.items || []); Music.total = v === 'recent' ? Math.min(r.total || 0, 120) : (r.total || 0);
        }
      } else {
        const r = await GET(`${Music.lib()}/library/${encodeURIComponent(secKey)}/items?start=${Music.items.length}&size=120`);
        Music.items = Music.items.concat(r.items || []); Music.total = r.total ?? Music.items.length;
        if (kind === 'movie' || kind === 'clip') Music.vlist = Music.items;
      }
    } catch (e) { $('#mBody').innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; return; }
    if (S.tab !== 'music' || String(Music.sectionKey) !== secKey || (kind === 'music' && Music.view !== v)) return;
    const body = $('#mBody'), y = body.scrollTop;
    let bar = '';
    if (kind === 'music') {
      const subSeg = `<div class="seg msubseg">${[['albums','Albums'],['artists','Artists'],['playlists','Playlists'],['recent','Recently added']].map(([k,l]) => `<button class="${v === k ? 'on' : ''}" data-mv="${k}">${l}</button>`).join('')}</div>`;
      const shuf = v === 'albums' ? `<button class="btn primary" data-mm="shufflib">${MI.shuffle} Shuffle all</button><span class="muted">${Music.total || ''} albums</span>` : (Music.total ? `<span class="muted">${Music.total} ${v === 'artists' ? 'artists' : v === 'playlists' ? 'playlists' : 'albums'}</span>` : '');
      bar = `<div class="msubbar">${subSeg}<div class="mlibact">${shuf}</div></div>`;
    } else if (kind === 'clip' && Music.source === 'plex') {
      bar = `<div class="mlibbar"><button class="btn primary" data-mm="shuffvid">${MI.shuffle} Shuffle all</button><span class="muted">${Music.total || ''} videos</span></div>`;
    } else if (Music.total) {
      const base = kind === 'show' ? 'show' : kind === 'photo' ? 'item' : kind === 'movie' ? 'movie' : 'video'; const unit = Music.total === 1 ? base : base + 's';
      bar = `<div class="mlibbar"><span class="muted">${Music.total} ${unit}</span></div>`;
    }
    const posterGrid = kind === 'movie' || kind === 'show';
    body.innerHTML = bar + (Music.items.length ? `<div class="mgrid${posterGrid ? ' pgrid' : ''}">${Music.items.map(it => Music.card(it, { poster: posterGrid })).join('')}</div>` + (Music.items.length < Music.total ? `<div style="text-align:center;margin:1.125rem"><button class="btn" data-mm="more">Load more (${Music.total - Music.items.length} left)</button></div>` : '') : `<div class="empty">Nothing here yet.</div>`);
    body.scrollTop = y;
  },
  bindSearch(focus) { const i = $('#mSearch'); if (!i) return; i.onkeydown = e => { if (e.key === 'Enter') Music.search(); }; if (focus) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) {} } },
  spSearchPage(q, res) {
    Music.spView = 'search'; Music.stack = [];
    Music.shell(`<div class="spsearch"><input class="inp" id="mSearch" autofocus autocomplete="off" placeholder="Search Spotify for songs, albums, artists, playlists…" value="${esc(q || '')}"><button class="btn primary" data-mm="search">${MI.search} Search</button></div><div id="spRes">${res}</div>`);
    Music.bindSearch(true);
  },
  async search() {
    const q = ($('#mSearch')?.value || '').trim(); if (!q) return Music.source === 'spotify' ? Music.spBrowse() : Music.browse(); Music.q = q; hideOsk();
    if (Music.source === 'spotify') return Music.spSearch(q);
    const active = Music.activeSec(), kind = active ? Music.secKind(active) : 'music', secParam = active ? '&section=' + encodeURIComponent(active.key) : '';
    $('#mBody').innerHTML = `<div class="empty">Searching…</div>`;
    const sec = (h, x) => x.length ? `<h3 style="margin:.5rem .25rem .75rem">${h}</h3>${x}` : '';
    if (kind !== 'music') {
      let shows = [], vids = [];
      if (Music.source === 'plex') {
        const res = await GET('/api/plex/video-search?q=' + encodeURIComponent(q) + secParam).catch(() => []);
        shows = res.filter(x => x.type === 'show'); vids = res.filter(x => x.type === 'video');
      } else {
        const r = await GET('/api/jellyfin/search?q=' + encodeURIComponent(q) + secParam);
        shows = r.show || []; vids = r.video || [];
      }
      const isMovie = kind === 'movie';
      $('#mBody').innerHTML = (sec('Shows', shows.length ? `<div class="mgrid pgrid">${shows.map(it => Music.card(it, { poster: true })).join('')}</div>` : '') +
        sec(isMovie ? 'Movies' : 'Videos', vids.length ? `<div class="mgrid${isMovie ? ' pgrid' : ' vgrid'}">${vids.map(it => Music.card(it, { poster: isMovie })).join('')}</div>` : '')) || `<div class="empty">No matches for “${esc(q)}”.</div>`;
      Music.vlist = vids; return;
    }
    const r = await GET(Music.lib() + '/search?q=' + encodeURIComponent(q) + secParam); Music.lastSearch = r.track;
    $('#mBody').innerHTML = (sec('Artists', r.artist.length ? `<div class="mgrid">${r.artist.map(Music.card).join('')}</div>` : '') + sec('Albums', r.album.length ? `<div class="mgrid">${r.album.map(Music.card).join('')}</div>` : '') +
      sec('Songs', r.track.length ? Music.trackList(r.track, true) : '')) || `<div class="empty">No matches for “${esc(q)}”.</div>`;
    Music.list = r.track; Music.markNow();
  },
  trackList(tr, showArtist) {
    const discs = new Set(tr.filter(t => t.playable !== false).map(t => t.disc || 1));
    let lastDisc = null, badHead = false;
    return `<div class="tracks">${tr.map((t, i) => {
      let head = '';
      if (!showArtist && discs.size > 1 && t.playable !== false && (t.disc || 1) !== lastDisc) { lastDisc = t.disc || 1; head = `<div class="dischead">Disc ${lastDisc}</div>`; }
      if (t.playable === false && !badHead) { badHead = true; head += `<div class="dischead">Unplayable in ${Music.source === 'jellyfin' ? 'Jellyfin' : 'Plex'} (file has no audio — re-download it)</div>`; }
      const bad = t.playable === false;
      return head + `<div class="tr${bad ? ' bad' : ''}" data-mt="${i}" data-key="${t.key}"><span class="n">${bad ? '⚠' : showArtist ? '♪' : (t.index || i + 1)}</span><div class="tt">${esc(t.title)}${showArtist || t.artist !== Music.detailArtist ? `<span>${esc(t.artist)}${showArtist && t.album ? ' · ' + esc(t.album) : ''}</span>` : ''}</div><span class="d">${bad ? 'no audio' : fmtDur(t.duration)}</span></div>`; }).join('')}</div>`;
  },
  async open(ref) { Music.stack.push(ref); Music.showDetail(ref); },
  async showDetail(ref, re) {
    const sep = ref.indexOf(':'), type = ref.slice(0, sep), key = ref.slice(sep + 1);
    Music.shell(`<div class="empty">Loading…</div>`, true);
    let d;
    try {
      if (type === 'show') d = await GET(Music.lib() + '/shows/' + encodeURIComponent(key) + '/seasons');
      else if (type === 'season') d = await GET(Music.lib() + '/seasons/' + encodeURIComponent(key) + '/episodes');
      else if (type === 'playlist') d = await GET(Music.lib() + '/playlist/' + encodeURIComponent(key));
      else d = await GET(Music.lib() + '/children/' + encodeURIComponent(key));
    } catch (e) { $('#mBody').innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; return; }
    if (S.tab !== 'music') return;
    const p = d.parent || {};
    if (type === 'show') {
      Music.list = null;
      const meta = [p.year, `${d.items.length} season${d.items.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
      $('#mBody').innerHTML = `<div class="mhead"><div class="cv poster-thumb" ${p.thumb ? `style="background-image:url('${esc(p.thumb)}&w=400')"` : ''}>${p.thumb ? '' : '📺'}</div><div><h2>${esc(p.title)}</h2><p class="muted">${esc(meta)}</p>${p.summary ? `<p class="muted msummary">${esc(p.summary)}</p>` : ''}</div></div>` +
        (d.items.length ? `<div class="mgrid pgrid">${d.items.map(it => Music.card(it, { poster: true })).join('')}</div>` : '<div class="empty">No seasons found.</div>');
      return;
    }
    if (type === 'season') {
      Music.list = null; Music.vlist = d.items || [];
      const title = p.show ? `${p.show} — ${p.title}` : (p.title || 'Season');
      $('#mBody').innerHTML = `<div class="mhead"><div class="cv poster-thumb" ${p.thumb ? `style="background-image:url('${esc(p.thumb)}&w=400')"` : ''}>${p.thumb ? '' : '📺'}</div><div><h2>${esc(title)}</h2><p class="muted">${d.items.length} episode${d.items.length === 1 ? '' : 's'}</p></div></div>` +
        (d.items.length ? `<div class="eplist">${d.items.map(ep => `<div class="eprow" data-mvid="${esc(ep.key)}"><div class="epthumb" ${ep.thumb ? `style="background-image:url('${esc(ep.thumb)}&w=400')"` : ''}>${ep.thumb ? '' : '🎬'}<i class="vplay">${MI.play}</i></div><div class="epinfo"><div class="eptop">${ep.code ? `<span class="epcode">${esc(ep.code)}</span>` : ''}<b>${esc(ep.title)}</b>${ep.duration ? `<span class="epdur">${fmtDur(ep.duration)}</span>` : ''}</div>${ep.summary ? `<p class="epsum">${esc(ep.summary)}</p>` : ''}</div></div>`).join('')}</div>` : '<div class="empty">No episodes found.</div>');
      return;
    }
    if (type === 'artist') {
      $('#mBody').innerHTML = `<div class="mhead"><div class="cv" style="border-radius:50%;${p.thumb ? `background-image:url('${esc(p.thumb)}&w=400')` : ''}"></div><div><h2>${esc(p.title)}</h2><p class="muted">${d.items.length} albums</p>
        <div class="dact"><button class="btn primary" data-mm="artistplay" data-k="${key}">${MI.play} Play all</button><button class="btn" data-mm="artistshuffle" data-k="${key}">${MI.shuffle} Shuffle</button></div></div></div><div class="mgrid">${d.items.map(Music.card).join('')}</div><div id="artVids"></div>`;
      Music.list = null;
      if (Music.source === 'plex') GET('/api/plex/artist-videos/' + key).then(v => { if (v.length && $('#artVids')) { Music.vlist = v; $('#artVids').innerHTML = `<h3 style="margin:1.375rem .25rem .75rem">Music videos</h3><div class="mgrid vgrid">${v.map(Music.card).join('')}</div>`; } }).catch(() => {});
      return;
    }
    Music.list = d.items; Music.detailArtist = type === 'album' ? p.artist || p.title : '';
    const total = d.items.reduce((a, t) => a + (t.duration || 0), 0), nBad = d.items.filter(t => t.playable === false).length;
    $('#mBody').innerHTML = `<div class="mhead"><div class="cv" ${p.thumb ? `style="background-image:url('${esc(p.thumb)}&w=400')"` : ''}></div><div><h2>${esc(p.title)}</h2><p class="muted">${type === 'album' ? esc(d.items[0]?.artist || p.artist || '') + (p.year ? ' · ' + p.year : '') + ' · ' : 'Playlist · '}${d.items.length - nBad} songs${nBad ? ` (+${nBad} unplayable)` : ''} · ${Math.round(total / 60000)} min</p>
      <div class="dact"><button class="btn primary" data-mm="playall">${MI.play} Play</button><button class="btn" data-mm="shuffleall">${MI.shuffle} Shuffle</button><button class="btn" data-mm="playnext">Play next</button></div></div></div>${Music.trackList(d.items, type === 'playlist')}`;
    Music.markNow();
  },

  async spBrowse(more) {
    if (!Sp.mock && !(Sp.status && Sp.status.connected)) {
      Music.stack = []; Music.shell(`<div class="empty" style="text-align:center"><div style="font-size:4rem">🎧</div><h2 style="margin:.75rem 0 0">Connect Spotify</h2>
        <p class="muted" style="max-width:38.75rem;margin:.5rem auto">Spotify plays right in this browser: the hub becomes a Spotify Connect speaker (needs Spotify Premium and Google Chrome, or Firefox with DRM enabled). You can also send music to another device.</p>
        <p class="muted" style="max-width:38.75rem;margin:.5rem auto">Add the Spotify app in Settings (client ID and secret stay on the hub). Open Settings from a laptop — Spotify only allows HTTPS or a 127.0.0.1 redirect URI, not ${esc(location.origin)}.</p>
        <button class="btn primary" data-tab="settings" data-scat="music">Open Settings</button></div>`);
      return;
    }
    const v = Music.spView; const keepQ = Music.q; Music.q = '';
    if (v === 'search') { if (keepQ) return Music.spSearch(keepQ); Music.spSearchPage('', '<div class="empty">Type something above and press Search.</div>'); return; }
    if (Music.stack.length && !more) return Music.spDetail(Music.stack[Music.stack.length - 1], true);
    if (!more) { Music.items = []; if (!Music._swr) Music.shell(Music.skel()); }
    try {
      if (Sp.mock) {
        const L = Sp.mockLib();
        const map = { playlists: L.playlists, albums: L.albums, tracks: L.tracks, artists: L.artists, recent: L.recent };
        Music.items = map[v] || []; Music.total = Music.items.length;
      } else if (v === 'playlists') {
        const r = await Music.spGet('/api/spotify/playlists', () => Music.spBrowse());
        Music.items = r.items || r; Music.total = r.total ?? Music.items.length;
        if (r.sort) Music.spPlSort = r.sort;
        if (r.prefs) Music.spPlPrefs = r.prefs;
      } else if (v === 'artists') {
        const r = await Music.spGet('/api/spotify/artists', () => Music.spBrowse()); Music.items = r.items || []; Music.total = r.total ?? Music.items.length;
      } else if (v === 'recent') {
        const r = await Music.spGet('/api/spotify/recent', () => Music.spBrowse()); Music.items = r.items || []; Music.total = r.total ?? Music.items.length;
      } else if (v === 'tracks') {
        const r = await Music.spGet(`/api/spotify/tracks?start=${Music.items.length}&size=50`, () => Music.spBrowse());
        Music.items = Music.items.concat(r.items || []); Music.total = r.total;
      } else {
        const r = await Music.spGet(`/api/spotify/albums?start=${Music.items.length}&size=50`, () => Music.spBrowse());
        Music.items = Music.items.concat(r.items || []); Music.total = r.total;
      }
    } catch (e) { $('#mBody').innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; return; }
    if (S.tab !== 'music' || Music.source !== 'spotify') return;
    if (v === 'tracks' || v === 'recent') {
      Music.list = Music.items;
      $('#mBody').innerHTML = Music.trackList(Music.items, true) + (Music.items.length < Music.total && v === 'tracks' ? `<div style="text-align:center;margin:1rem"><button class="btn" data-mm="spmore">More</button></div>` : '');
      Music.markNow();
    } else if (v === 'playlists') {
      Music.renderSpPlaylists();
    } else {
      $('#mBody').innerHTML = Music.items.length ? `<div class="mgrid">${Music.items.map(Music.card).join('')}</div>` + (Music.items.length < Music.total ? `<div style="text-align:center;margin:1rem"><button class="btn" data-mm="spmore">More</button></div>` : '') : `<div class="empty">Nothing here yet.</div>`;
    }
  },
  spPlSort: 'default',
  spPlPrefs: {},
  spShowHidden: false,
  spPrefOf(it) {
    const p = (Music.spPlPrefs && Music.spPlPrefs[it.key]) || {};
    return {
      favorite: p.favorite !== undefined ? !!p.favorite : !!it.favorite,
      hidden: p.hidden !== undefined ? !!p.hidden : !!it.hidden,
      sort_order: p.sort_order !== undefined ? p.sort_order : (it.sort_order ?? null),
      last_played_at: p.last_played_at !== undefined ? p.last_played_at : (it.last_played_at || ''),
    };
  },
  sortSpPlaylists(items) {
    const mode = Music.spPlSort || 'default';
    const tagged = (items || []).map((it, i) => ({ it, i, p: Music.spPrefOf(it) }));
    const vis = tagged.filter(x => !x.p.hidden);
    const hid = tagged.filter(x => x.p.hidden);
    vis.sort((a, b) => {
      if (a.p.favorite !== b.p.favorite) return a.p.favorite ? -1 : 1;
      if (mode === 'manual') {
        const ao = a.p.sort_order == null ? 1e9 : a.p.sort_order;
        const bo = b.p.sort_order == null ? 1e9 : b.p.sort_order;
        if (ao !== bo) return ao - bo;
      } else if (mode === 'last_played') {
        const al = a.p.last_played_at || '';
        const bl = b.p.last_played_at || '';
        if (al !== bl) return al > bl ? -1 : 1;
      }
      return a.i - b.i;
    });
    return { visible: vis, hidden: hid };
  },
  spPlCard(entry, idx, total, mode, isHidden) {
    const { it, p } = entry;
    let sub = `${it.count || 0} tracks`;
    if (mode === 'last_played' && p.last_played_at) {
      try { const d = new Date(p.last_played_at); if (!isNaN(d)) sub += ' · ' + d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); } catch (e) {}
    }
    const moveBtns = (mode === 'manual' && !isHidden)
      ? `<button type="button" class="sppl-btn" data-spmove="${esc(it.key)}:-1" ${idx === 0 ? 'disabled' : ''} title="Move earlier" aria-label="Move earlier">←</button><button type="button" class="sppl-btn" data-spmove="${esc(it.key)}:1" ${idx === total - 1 ? 'disabled' : ''} title="Move later" aria-label="Move later">→</button>`
      : '';
    return `<div class="mcard sppl ${p.favorite ? 'is-fav' : ''} ${isHidden ? 'is-hid' : ''}" data-mo="playlist:${esc(it.key)}">
      <div class="cv" ${it.thumb ? `style="background-image:url('${esc(it.thumb)}')"` : ''}>${it.thumb ? '' : '💿'}</div>
      <b>${p.favorite ? '<span class="sppl-star">★</span> ' : ''}${esc(it.title)}</b>
      <span>${esc(sub)}</span>
      <div class="sppl-acts">
        <button type="button" class="sppl-btn ${p.favorite ? 'on' : ''}" data-spfav="${esc(it.key)}" title="${p.favorite ? 'Unfavorite' : 'Favorite'}" aria-label="${p.favorite ? 'Unfavorite' : 'Favorite'}">${p.favorite ? '★' : '☆'}</button>
        ${moveBtns}
        <button type="button" class="sppl-btn" data-sphide="${esc(it.key)}" title="${isHidden ? 'Unhide' : 'Hide'}" aria-label="${isHidden ? 'Unhide' : 'Hide'}">${isHidden ? 'Unhide' : 'Hide'}</button>
      </div>
    </div>`;
  },
  renderSpPlaylists() {
    const host = $('#mBody'); if (!host) return;
    const mode = Music.spPlSort || 'default';
    const { visible, hidden } = Music.sortSpPlaylists(Music.items);
    const bar = `<div class="spbar">
      <div class="seg" aria-label="Sort playlists">
        <button type="button" data-spsort="default" class="${mode === 'default' ? 'on' : ''}">Spotify order</button>
        <button type="button" data-spsort="manual" class="${mode === 'manual' ? 'on' : ''}">Manual</button>
        <button type="button" data-spsort="last_played" class="${mode === 'last_played' ? 'on' : ''}">Last played</button>
      </div>
      ${hidden.length ? `<button type="button" class="btn sm ${Music.spShowHidden ? 'primary' : ''}" data-spshwhid>${Music.spShowHidden ? 'Hide' : 'Show'} hidden (${hidden.length})</button>` : ''}
    </div>`;
    const mainGrid = visible.length
      ? `<div class="mgrid">${visible.map((e, i) => Music.spPlCard(e, i, visible.length, mode, false)).join('')}</div>`
      : (hidden.length ? '<div class="empty">All playlists are hidden. Tap “Show hidden” above to unhide them.</div>' : '<div class="empty">Nothing here yet.</div>');
    const hidBlock = (Music.spShowHidden && hidden.length)
      ? `<div class="sppl-hidden-hdr"><h3>Hidden playlists (${hidden.length})</h3></div><div class="mgrid">${hidden.map((e, i) => Music.spPlCard(e, i, hidden.length, mode, true)).join('')}</div>`
      : '';
    host.innerHTML = bar + mainGrid + hidBlock;
  },
  async spSearch(q) {
    Music.q = q;
    if ($('#spRes') && Music.spView === 'search') { $('#spRes').innerHTML = Music.skel(); } else Music.spSearchPage(q, Music.skel());
    try {
      let r;
      if (Sp.mock) {
        const L = Sp.mockLib();
        const hit = s => (s.title || '').toLowerCase().includes(q.toLowerCase()) || (s.artist || '').toLowerCase().includes(q.toLowerCase());
        r = { tracks: L.tracks.filter(hit), albums: L.albums.filter(hit), artists: L.artists.filter(hit), playlists: L.playlists.filter(hit) };
      } else r = await GET('/api/spotify/search?q=' + encodeURIComponent(q));
      const sec = (h, x, grid=true) => x.length ? `<h3 style="margin:.5rem .25rem .75rem">${h}</h3>${grid ? `<div class="mgrid">${x.map(Music.card).join('')}</div>` : Music.trackList(x, true)}` : '';
      const tgt = $('#spRes') || $('#mBody');
      tgt.innerHTML = (sec('Artists', r.artists || []) + sec('Albums', r.albums || []) + sec('Playlists', r.playlists || []) + sec('Songs', r.tracks || [], false)) || `<div class="empty">No matches for “${esc(q)}”.</div>`;
      Music.list = r.tracks || []; Music.markNow();
    } catch (e) { ($('#spRes') || $('#mBody')).innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; }
  },
  async spDetail(key, keep) {
    if (!keep) Music.q = '';
    const [kind, id] = key.split(':');
    if (!Music._swr) Music.shell(Music.skel(), true);
    try {
      let meta, items = [];
      if (Sp.mock) {
        const L = Sp.mockLib();
        if (kind === 'sp-album') { meta = L.albums.find(a => a.key === id) || L.albums[0]; items = L.tracks.map((tr, i) => ({ ...tr, album: meta.title, albumId: meta.key, key: 'trk-' + i })); }
        else if (kind === 'sp-artist') { meta = L.artists.find(a => a.key === id) || L.artists[0]; items = L.albums; }
        else { meta = L.playlists.find(a => a.key === id) || L.playlists[0]; items = L.tracks; }
      } else if (kind === 'sp-album') {
        const r = await Music.spGet('/api/spotify/albums/' + encodeURIComponent(id), () => Music.spDetail(key, true)); meta = r.album; items = r.items;
      } else if (kind === 'sp-artist') {
        const r = await Music.spGet('/api/spotify/artists/' + encodeURIComponent(id), () => Music.spDetail(key, true)); meta = r.artist; items = r.items;
      } else {
        const r = await Music.spGet('/api/spotify/playlists/' + encodeURIComponent(id), () => Music.spDetail(key, true)); meta = r.playlist; items = r.items;
      }
      Music.list = items; Music._ctxCount = (meta && meta.count) || items.length;
      const isTracks = kind !== 'sp-artist';
      const playUri = meta?.uri;
      $('#mBody').innerHTML = `<div class="mdetail"><div class="bigart" style="${meta?.thumb ? `background-image:url('${esc(meta.thumb)}')` : ''}"></div>
        <div><h2 style="margin:0 0 .375rem">${esc(meta?.title || '')}</h2><p class="muted">${esc(meta?.artist || '')}${meta?.year ? ' · ' + meta.year : ''}${meta?.count ? ' · ' + meta.count + ' tracks' : ''}</p>
        <div class="dact">${isTracks ? `<button class="btn primary" data-spplay="${esc(playUri || '')}">${MI.play} Play</button><button class="btn" data-spshuff="${esc(playUri || '')}">${MI.shuffle} Shuffle</button>` : ''}</div></div></div>
        ${isTracks ? Music.trackList(items, true) : (items.length ? `<div class="mgrid">${items.map(Music.card).join('')}</div>` : '<div class="empty">No albums found.</div>')}`;
      Music.markNow();
    } catch (e) { $('#mBody').innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; }
  },
  async spPlayFrom(i) {
    const list = Music.list || [];
    const uris = list.map(x => x.uri).filter(Boolean);
    if (!uris.length) return toast('Nothing playable here');
    await Sp.playUris(uris, i);
  },

  markNow() { const k = Now.cur?.key; $$('.tracks .tr').forEach(r => r.classList.toggle('now', r.dataset.key === String(k))); },
  nowPlaying() {
    const t = Now.cur; if (!t) return;
    if (Now.src === 'ha') return Music.openAlbum();
    modal(`<div class="np"><div><div class="bigart" data-malbum style="${t.thumb ? `background-image:url('${esc(artUrl(t, 800))}')` : ''}" title="Open album"></div>
      <h2 style="margin:1.125rem 0 .25rem;font-size:1.75rem" id="npTitle">${esc(t.title)}</h2><p class="muted" style="margin:0;font-size:1.125rem" data-malbum>${esc(t.artist)} · ${esc(t.album)}</p>
      <div id="npScrub">${Scrub.html()}</div>
      <div class="ctl" id="npCtl"></div></div>
      <div style="display:flex;flex-direction:column;min-height:0"><h3 style="margin:0 0 .625rem">Up next</h3><div class="scroll" style="flex:1;max-height:62vh" id="npQ"></div></div></div>
      <div class="mfoot"><button class="btn" data-close>Close</button></div>`, { wide: true });
    Scrub.bind($('#npScrub')); Music.npRefresh(); Scrub.draw();
  },
  npRefresh() {
    NowFull.refresh();
    const c = $('#npCtl'); if (!c) return; const t = Now.cur; if (!t) { closeAllModals(); return; }
    if ($('#npTitle')?.textContent !== t?.title) { closeAllModals(); return Music.nowPlaying(); }
    c.innerHTML = `<button class="pbtn ${Now.shuffle ? 'on' : ''}" data-mp="shuffle">${MI.shuffle}</button><button class="pbtn" data-mp="prev">${MI.prev}</button><button class="pbtn big" data-mp="toggle">${Now.paused() ? MI.play : MI.pause}</button><button class="pbtn" data-mp="next">${MI.next}</button><button class="pbtn" data-mp="stop">${MI.stop}</button><button class="pbtn ${Now.repeat !== 'off' ? 'on' : ''}" data-mp="repeat">${MI.repeat}${Now.repeat === 'one' ? '¹' : ''}</button>`;
    if (Now.src === 'spotify') {
      const rows = [Sp.cur, ...(Sp.queue || [])].filter(Boolean);
      $('#npQ').innerHTML = rows.length ? `<div class="tracks">${rows.map((x, j) => `<div class="tr ${j === 0 ? 'now' : ''}"><span class="n">${j === 0 ? '▶' : j}</span><div class="tt">${esc(x.title)}<span>${esc(x.artist)}</span></div><span class="d">${fmtDur(x.duration)}</span></div>`).join('')}</div>` : '<div class="empty">Queue not shared by Spotify.</div>';
    } else {
    $('#npQ').innerHTML = `<div class="tracks">${P.order.slice(P.pos).slice(0, 200).map((qi, j) => { const x = P.q[qi], i = P.pos + j; return `<div class="tr ${j === 0 ? 'now' : ''}" data-mq="${i}"><span class="n">${j === 0 ? '▶' : j}</span><div class="tt">${esc(x.title)}<span>${esc(x.artist)}</span></div><span class="d">${fmtDur(x.duration)}</span><span class="qact">${j ? `<button class="icon" data-qup="${i}" title="Move up">↑</button>` : ''}${i < P.order.length - 1 ? `<button class="icon" data-qdn="${i}" title="Move down">↓</button>` : ''}<button class="icon" data-qrm="${i}" title="Remove">×</button></span></div>`; }).join('')}</div>`;
    }
    Scrub.draw();
  },
  openAlbum() {
    const t = Now.cur; if (!t) return;
    if (Now.src === 'ha') { NowFull.close(); closeAllModals(); Music.source = 'ha'; localStorage.setItem('hubMusicSrc', 'ha'); return S.tab === 'music' ? Music.render() : go('music'); }
    if (t.source === 'spotify' || Now.src === 'spotify') {
      if (!t.albumId) return NowFull.isOpen() ? null : Music.nowPlaying();
      NowFull.close(); closeAllModals(); hideOsk();
      Music.source = 'spotify'; localStorage.setItem('hubMusicSrc', 'spotify');
      Music.spView = 'albums'; Music.stack = ['sp-album:' + t.albumId];
      if (S.tab !== 'music') go('music');
      else Music.spDetail(Music.stack[0]);
      return;
    }
    if (!t?.albumKey) return NowFull.isOpen() ? null : Music.nowPlaying();
    NowFull.close(); closeAllModals(); hideOsk();
    Music.source = t.src === 'jellyfin' ? 'jellyfin' : 'plex'; localStorage.setItem('hubMusicSrc', Music.source);
    Music.view = 'albums'; Music.stack = ['album:' + t.albumKey];
    if (S.tab !== 'music') go('music');
    else Music.showDetail(Music.stack[0]);
  },
  async shuffleLibrary() {
    if (Music._shufBusy) return; Music._shufBusy = true;
    toast('Shuffling the library…');
    try {
      const api = Music.lib();
      const sp = Music.sectionKey ? '&section=' + encodeURIComponent(Music.sectionKey) : '';
      const r = await GET(api + '/shuffle-tracks?size=80' + sp);
      const ok = (r.items || []).filter(t => t.playable !== false);
      if (!ok.length) { toast('⚠️ No playable tracks to shuffle'); return; }
      P.setQueue(ok, 0, true);
      P.shuffleSrc = { api, seen: new Set(ok.map(t => String(t.key))), filling: false, more: r.more !== false };
      P.maybeRefill();
      toast(`Shuffling the library (${ok.length} up first)`);
    } catch (e) { fail(e); }
    finally { Music._shufBusy = false; }
  },
  async shuffleVideos() {
    if (Music._vshufBusy) return; Music._vshufBusy = true;
    toast('Shuffling music videos…');
    try {
      const sp = Music.sectionKey ? '&section=' + encodeURIComponent(Music.sectionKey) : '';
      const r = await GET('/api/plex/shuffle-videos?size=80' + sp);
      const ok = r.items || [];
      if (!ok.length) { toast('⚠️ No music videos to shuffle'); return; }
      Music.vlist = ok;
      await Vid.open(ok[0].key, ok);
      Vid.shuffleSrc = { seen: new Set(ok.map(v => String(v.key))), filling: false, more: r.more !== false };
      Vid.maybeRefill();
    } catch (e) { fail(e); }
    finally { Music._vshufBusy = false; }
  },
};

/* ---------- link Plex (PIN flow: code entered at plex.tv/link; token stays on the server) ---------- */

const SpotifyLink = {
  async card() {
    const el = $('#spCard'); if (!el) return;
    let st = {};
    try { st = await GET('/api/spotify/status'); } catch (e) { st = S.settings?.spotify || {}; }
    const loop = st.loopback || 'http://127.0.0.1:8765/callback';
    if (st.connected && st.has_streaming) {
      el.innerHTML = `<h3>Spotify <span class="advtag">Advanced</span></h3><p>✅ Connected${st.account ? ' as <b>' + esc(st.account) + '</b>' : ''}</p>
        <p class="muted" style="margin-top:0">Music plays in this browser as the Spotify device named below. Other devices can be picked on the Music screen (Play on another device).</p>
        <div class="field"><label>Spotify device name for this browser</label><input class="inp" id="spDevName" value="${esc(st.preferred_device || '')}" placeholder="${esc(CFG.appName)}"></div>
        <div class="mfoot" style="justify-content:flex-start"><button class="btn" id="spDevSave">Save device</button></div>
        <h4 style="margin:.875rem 0 .375rem">Accounts</h4>
        <div id="spAccts">${(st.accounts || []).map(a => `<div class="acrow">${a.avatar ? `<img class="acav lg" src="${esc(a.avatar)}" alt="">` : `<span class="acav lg ph">${esc((a.name || '?')[0].toUpperCase())}</span>`}<span class="acname"><b>${esc(a.name)}</b>${a.active ? '<span class="acbadge">Active</span>' : ''}${a.streaming ? '' : '<span class="acbadge warn">Needs reconnect</span>'}</span>${a.active ? '' : `<button class="btn sm" data-spsw="${esc(a.id)}">Switch</button>`}<button class="btn danger sm" data-spdel="${esc(a.id)}">Remove</button></div>`).join('')}</div>
        <div class="mfoot" style="justify-content:flex-start"><button class="btn" id="spAdd">Add another account</button></div>
        <p class="muted" style="margin:.25rem 0 0">Extra accounts must be added under User Management in your Spotify developer dashboard first (development mode allows 5 users, and the app owner needs Premium).</p>
        <div id="spStep2" class="hidden"><p>1. A Spotify sign-in tab opened (or <a id="spLink" target="_blank" rel="noopener" style="color:var(--accent2)">open it here</a>). Sign in as the other account and approve.<br>2. Spotify then sends you to a <code>127.0.0.1</code> page that won't load. That's expected. Copy that page's full address and paste it here.</p>
        <div class="row"><input class="inp" id="spCode" placeholder="http://127.0.0.1:8765/callback?code=…"><button class="btn primary" style="flex:none" id="spEx">Finish</button></div></div>`;
      $('#spAdd').onclick = async () => { try { const r = await GET('/api/spotify/auth-url?add=true'); if (r.auto) { location.href = r.url; return; } $('#spStep2').classList.remove('hidden'); $('#spLink').href = r.url; window.open(r.url, '_blank', 'noopener'); } catch (x) { fail(x); } };
      $('#spEx').onclick = async () => { try { const r = await POST('/api/spotify/exchange', { code: $('#spCode').value }); toast('Added ' + (r.account || '')); SpotifyLink.card(); } catch (x) { fail(x); } };
      el.querySelectorAll('[data-spsw]').forEach(b => b.onclick = async () => { await Sp.switchAccount(b.dataset.spsw); SpotifyLink.card(); });
      el.querySelectorAll('[data-spdel]').forEach(b => b.onclick = async () => { if (!(await uiConfirm('Remove this Spotify account from the hub?', { title: 'Remove Spotify account', okLabel: 'Remove', danger: true }))) return; try { await api('DELETE', '/api/spotify/accounts/' + encodeURIComponent(b.dataset.spdel)); SpotifyLink.card(); if (Sp.status) { await Sp.loadStatus(); } } catch (x) { fail(x); } });
      $('#spDevSave').onclick = async () => { try { await POST('/api/spotify/config', { preferred_device: $('#spDevName').value.trim() }); toast('Saved'); } catch (x) { fail(x); } };
      return;
    }
    const open = st.connected || st.has_id || st.has_secret || SpotifyLink.open;
    el.innerHTML = `<details class="spadv" ${open ? 'open' : ''}><summary><h3>Spotify <span class="advtag">Advanced</span></h3></summary><p class="muted spreq">Spotify needs your own app from <b>developer.spotify.com</b>, a Premium account for the app's owner, and each listener added under User Management (development mode allows 5). Plex is the simpler choice for most homes.</p>
      <p class="muted" style="margin-top:0">Play Spotify (Premium) in this browser from the Music tab. Easiest to connect from a laptop at <code>${esc(location.origin)}/#settings</code>.</p>
      ${st.connected ? '<p class="err" style="margin:.375rem 0"><b>⚠️ Reconnect needed:</b> browser playback needs new permissions. Press Connect below and approve once.</p>' : ''}
      <p class="muted">Create an app at <b>developer.spotify.com</b> and tick <b>Web API</b> and <b>Web Playback SDK</b>. Add this exact Redirect URI, then paste the client ID and secret here. The secret stays on the hub.</p>
      <div class="field"><label>Redirect URI to enter in the Spotify app</label><input class="inp nokb" readonly id="spRedir" value="${esc(st.redirect_uri || loop)}"></div>${st.public_redirect ? `<p class="muted" style="margin-top:0">On <b>${esc(CFG.publicHost)}</b> add <code>${esc(st.public_redirect)}</code> as a Redirect URI too. Connecting from that address then needs no paste step.</p>` : ''}
      <p class="muted" style="margin-top:0">Default is the loopback address <code>${esc(loop)}</code> (Spotify allows http only on 127.0.0.1). <code>${esc(location.origin)}</code> will be rejected. A custom HTTPS URL on this hub also works if you add a trusted certificate later (for example <code>https://your-hub.example.com/api/spotify/callback</code>).</p>
      <div class="field"><label>Client ID</label><input class="inp" id="spId" value="${esc(st.from_env ? '' : '')}${st.has_id && st.from_env ? '' : ''}" placeholder="${st.has_id ? (st.from_env ? 'Set on the server (env)' : 'saved — leave to keep') : 'from the Spotify dashboard'}" ${st.from_env ? 'disabled' : ''}></div>
      <div class="field"><label>Client secret ${st.has_secret ? '(saved; leave blank to keep)' : ''}</label><input class="inp" id="spSec" type="password" autocomplete="new-password" data-lpignore="true" placeholder="${st.has_secret ? '••••••••' : 'from the Spotify dashboard'}" ${st.from_env ? 'disabled' : ''}></div>
      <div class="field"><label>Spotify device name for this browser</label><input class="inp" id="spDevName" value="${esc(st.preferred_device || '')}" placeholder="${esc(CFG.appName)}"></div>
      <div class="mfoot" style="justify-content:flex-start"><button class="btn" id="spSave">Save</button><button class="btn primary" id="spConn" ${st.has_id && st.has_secret ? '' : 'disabled style="opacity:.4"'}>Connect Spotify account</button></div>
      <div id="spStep2" class="hidden"><p>1. A Spotify sign-in tab opened (or <a id="spLink" target="_blank" rel="noopener" style="color:var(--accent2)">open it here</a>). Approve access.<br>2. Spotify then sends you to a <code>127.0.0.1</code> page that won't load. That's expected. Copy that page's full address from the address bar and paste it here:</p>
      <div class="row"><input class="inp" id="spCode" placeholder="http://127.0.0.1:8765/callback?code=…"><button class="btn primary" style="flex:none" id="spEx">Finish</button></div></div></details>`;
    el.querySelector('.spadv').ontoggle = e => { SpotifyLink.open = e.target.open; };
    if (!st.from_env && st.has_id) { /* keep empty so we don't echo the id? actually client_id is not secret and status doesn't return it. Fine. */ }
    $('#spSave').onclick = async () => {
      try {
        const b = { preferred_device: $('#spDevName').value.trim() };
        if ($('#spId').value.trim()) b.client_id = $('#spId').value.trim();
        if ($('#spSec').value.trim()) b.client_secret = $('#spSec').value.trim();
        await POST('/api/spotify/config', b); toast('Saved'); SpotifyLink.card();
      } catch (x) { fail(x); }
    };
    $('#spConn').onclick = async () => {
      try {
        const r = await GET('/api/spotify/auth-url');
        if (r.auto) { location.href = r.url; return; }
        $('#spStep2').classList.remove('hidden');
        $('#spLink').href = r.url;
        window.open(r.url, '_blank', 'noopener');
      } catch (x) { fail(x); }
    };
    const ex = $('#spEx');
    if (ex) ex.onclick = async () => {
      try { const r = await POST('/api/spotify/exchange', { code: $('#spCode').value }); toast('Connected ' + (r.account || '')); SpotifyLink.card(); }
      catch (x) { fail(x); }
    };
  },
};

const MusicLibs = {
  async open(svc) {
    const label = svc === 'jellyfin' ? 'Jellyfin' : 'Plex';
    const m = modal(`<h2>${label} libraries</h2><div class="mbody" id="mlBody"><div class="empty">Loading libraries…</div></div>
      <div class="mfoot"><button type="button" class="btn" id="mlDef">Use default (music)</button><div class="grow"></div><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" id="mlSave" disabled>Save libraries</button></div>`);
    let r;
    try { r = await GET(`/api/${svc}/libraries`); } catch (e) { $('#mlBody', m).innerHTML = `<p class="err">⚠️ ${esc(e.message)}</p>`; return; }
    const libs = r.libraries || [];
    if (!libs.length) { $('#mlBody', m).innerHTML = '<p class="muted">No libraries found on this server.</p>'; return; }
    const picked = new Set(r.selected || []);
    const paint = () => {
      $('#mlBody', m).innerHTML = `<p class="muted" style="margin-top:0">Choose which libraries from your ${label} server to include in Clearsky.</p>
        <div class="libpick-list">${libs.map(l => `<button type="button" class="libpick-row ${picked.has(l.key) ? 'on' : ''}" data-libk="${esc(l.key)}">
          <span class="libpick-chk">${picked.has(l.key) ? '✓' : ''}</span>
          <span class="libpick-name"><b>${esc(l.title)}</b></span>
          <span class="libtype-badge">${esc(l.type || 'library')}</span>
        </button>`).join('')}</div>`;
      $$('[data-libk]', m).forEach(b => b.onclick = () => {
        const k = b.dataset.libk;
        if (picked.has(k)) picked.delete(k); else picked.add(k);
        paint();
      });
      $('#mlSave', m).disabled = false;
    };
    paint();
    $('#mlDef', m).onclick = async () => {
      try {
        await PUT(`/api/${svc}/libraries`, { libraries: [] });
        toast(`${label} set to default music libraries`);
        Music.sections = []; Music.sectionKey = ''; Music.vlist = []; Music.items = []; Music.stack = [];
        m.close();
        if (S.tab === 'settings') { if (svc === 'plex') PlexLink.card(); else JellyfinLink.card(); }
        else if (S.tab === 'music') Music.render();
      } catch (e) { fail(e); }
    };
    $('#mlSave', m).onclick = async () => {
      try {
        await PUT(`/api/${svc}/libraries`, { libraries: [...picked] });
        toast(`${label} libraries saved`);
        Music.sections = []; Music.sectionKey = ''; Music.vlist = []; Music.items = []; Music.stack = [];
        m.close();
        if (S.tab === 'settings') { if (svc === 'plex') PlexLink.card(); else JellyfinLink.card(); }
        else if (S.tab === 'music') Music.render();
      } catch (e) { fail(e); }
    };
  },
};

const PlexLink = {
  async start() {
    let r; try { r = await POST('/api/plex/link/start'); } catch (e) { return fail(e); }
    let alive = true;
    const m = modal(`<h2>Link Plex</h2><div class="mbody" style="text-align:center">
      <p style="font-size:1.1875rem">On a phone or computer signed in to Plex, open <b>plex.tv/link</b> and enter:</p>
      <div style="font-size:4.5rem;font-weight:700;letter-spacing:.18em;margin:.875rem 0">${esc(r.code)}</div>
      <p class="muted" id="plStat">Waiting for Plex… (code is good for about ${Math.round((r.expires || 900) / 60)} minutes)</p></div>
      <div class="mfoot"><button class="btn" data-close>Cancel</button></div>`, { onClose: () => { alive = false; } });
    const poll = async () => {
      if (!alive) return;
      try { const p = await GET('/api/plex/link/poll'); if (p.linked) { alive = false; m.close(); toast(`✅ Plex linked${p.account ? ' (' + p.account + ')' : ''}`); if (S.tab === 'music') Music.render(); else if (S.tab === 'settings') PlexLink.card(); MusicLibs.open('plex'); return; } }
      catch (e) { $('#plStat', m).textContent = '⚠️ ' + e.message; if (/expired/i.test(e.message)) return; }
      setTimeout(poll, 3000);
    };
    setTimeout(poll, 3000);
  },
  async servers() {  // v=58: pick one of the account's servers that plex.tv lists (no typing an address)
    const m = modal(`<h2>Plex server</h2><div class="mbody" id="plSrv"><div class="empty">Looking for your Plex servers…</div></div><div class="mfoot"><button class="btn" data-close>Close</button></div>`);
    let r; try { r = await GET('/api/plex/servers'); } catch (e) { $('#plSrv', m).innerHTML = `<p class="err">⚠️ ${esc(e.message)}</p>`; return; }
    const rows = (r.servers || []).flatMap(sv => sv.connections.filter(c => !c.relay).map(c => ({ sv, c })));
    $('#plSrv', m).innerHTML = rows.length ? `<p class="muted" style="margin-top:0">Servers on your Plex account. A local address that answers is best.${r.from_env ? ' The current address comes from the server config.' : ''}</p>` + rows.map(({ sv, c }) => {
      const ok = sv.reachable === c.uri, cur = r.current === c.uri;
      return `<button class="btn plpick${cur ? ' on' : ''}" data-pluri="${esc(c.uri)}"><span><b>${esc(sv.name)}</b>${sv.owned ? '' : ' <span class="muted">(shared)</span>'}<br><small class="muted">${esc(c.uri)}</small></span><small>${cur ? '✓ In use' : ok ? 'Answers' : c.local ? 'Local' : 'Remote'}</small></button>`;
    }).join('') : '<p class="muted">No servers found on this Plex account.</p>';
    m.querySelectorAll('[data-pluri]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { const x = await PUT('/api/plex/server', { uri: b.dataset.pluri }); toast('Using ' + x.server); m.close(); PlexLink.card(); }
      catch (e) { b.disabled = false; fail(e); }
    });
  },
  async card() {
    const el = $('#plexCard'); if (!el) return;
    let st; try { st = await GET('/api/plex/status'); } catch (e) { st = { linked: false }; }
    const libInfo = (st.libraries && st.libraries.length) ? `${st.libraries.length} selected` : 'Default (music)';
    el.innerHTML = `<h3>Music (Plex)</h3>${st.linked ? `<p>✅ Linked${st.account ? ' as <b>' + esc(st.account) + '</b>' : ''}${st.server ? ' · server <b>' + esc(st.server) + '</b>' : ''}</p><div class="plsrv"><span class="muted">Server address: <code>${esc(st.url || 'not set')}</code></span><button class="btn" data-mm="plexsrv">Change server</button></div><div class="plsrv"><span class="muted">Libraries: <b>${esc(libInfo)}</b></span><button class="btn" data-mm="plexlibs">Choose libraries</button></div><p class="muted" style="margin-top:0">Music streams through this hub; the Plex token never reaches the browser. Revoke anytime in Plex → Settings → Authorized Devices (“${esc(CFG.appName)}”).</p><button class="btn danger" data-mm="unlink">Unlink Plex</button>`
      : `<p class="muted" style="margin-top:0">Not linked. Linking shows a 4-character code to enter at plex.tv/link — no password is typed here.</p><button class="btn primary" data-mm="link">Link Plex</button>`}`;
  },
};

/* ---------- Jellyfin (v=59): Quick Connect code, or username + password; the token stays on the hub ---------- */
const JellyfinLink = {
  url() { return ($('#jfUrl')?.value || '').trim(); },
  async quick() {
    const url = JellyfinLink.url(); if (!url) return toast('Enter the server address first');
    let r; try { r = await POST('/api/jellyfin/quickconnect/start', { url }); } catch (e) { return fail(e); }
    let alive = true;
    const m = modal(`<h2>Connect Jellyfin</h2><div class="mbody" style="text-align:center">
      <p style="font-size:1.1875rem">In a Jellyfin app that's signed in${r.server ? ' to <b>' + esc(r.server) + '</b>' : ''}, open <b>Settings → Quick Connect</b> and enter:</p>
      <div style="font-size:4rem;font-weight:700;letter-spacing:.14em;margin:.875rem 0">${esc(r.code)}</div>
      <p class="muted" id="jfStat">Waiting for approval… (good for about 10 minutes)</p></div>
      <div class="mfoot"><button class="btn" data-close>Cancel</button></div>`, { onClose: () => { alive = false; } });
    const poll = async () => {
      if (!alive) return;
      try { const p = await GET('/api/jellyfin/quickconnect/poll'); if (p.linked) { alive = false; m.close(); toast(`✅ Jellyfin connected${p.account ? ' (' + p.account + ')' : ''}`); JellyfinLink.card(); MusicLibs.open('jellyfin'); return; } }
      catch (e) { $('#jfStat', m).textContent = '⚠️ ' + e.message; if (/expired/i.test(e.message)) return; }
      setTimeout(poll, 3000);
    };
    setTimeout(poll, 3000);
  },
  async login() {
    const url = JellyfinLink.url(), username = ($('#jfUser')?.value || '').trim(), password = $('#jfPw')?.value || '';
    if (!url || !username) return toast('Enter the server address and username');
    try { const r = await POST('/api/jellyfin/login', { url, username, password }); toast(`✅ Jellyfin connected (${r.account})`); JellyfinLink.card(); MusicLibs.open('jellyfin'); } catch (e) { fail(e); }
  },
  async card() {
    const el = $('#jfCard'); if (!el) return;
    let st; try { st = await GET('/api/jellyfin/status'); } catch (e) { st = { linked: false }; }
    if (st.linked) {
      const jfLibInfo = (st.libraries && st.libraries.length) ? `${st.libraries.length} selected` : 'Default (music)';
      el.innerHTML = `<h3>Music (Jellyfin)</h3><p>✅ Connected${st.account ? ' as <b>' + esc(st.account) + '</b>' : ''}${st.server ? ' · server <b>' + esc(st.server) + '</b>' : ''}</p>
        <div class="plsrv"><span class="muted">Server address: <code>${esc(st.url)}</code></span></div>
        <div class="plsrv"><span class="muted">Libraries: <b>${esc(jfLibInfo)}</b></span><button class="btn" data-mm="jflibs">Choose libraries</button></div>
        <p class="muted" style="margin-top:0">Music streams through this hub; the Jellyfin sign-in never reaches the browser. Disconnecting also signs the hub out on the server.</p><button class="btn danger" id="jfOff">Disconnect Jellyfin</button>`;
      $('#jfOff').onclick = async () => { if (!(await uiConfirm('Disconnect Jellyfin?', { title: 'Disconnect Jellyfin', okLabel: 'Disconnect', danger: true }))) return; try { await POST('/api/jellyfin/unlink'); if (P.cur?.src === 'jellyfin') P.stop(); JellyfinLink.card(); } catch (e) { fail(e); } };
      return;
    }
    el.innerHTML = `<h3>Music (Jellyfin)</h3><p class="muted" style="margin-top:0">Use your own Jellyfin server (10.9 or newer). Quick Connect needs no password here: approve a code in any signed-in Jellyfin app.</p>
      <div class="field"><label>Server address</label><input class="inp" id="jfUrl" inputmode="url" autocomplete="off" placeholder="http://192.168.1.20:8096" value="${esc(st.url || '')}"></div>
      <div class="jfbtns"><button class="btn primary" id="jfQc">Connect with Quick Connect</button><button class="btn" id="jfPwBtn">Use a password instead</button></div>
      <div id="jfPwBox" class="hidden"><div class="field"><label>Username</label><input class="inp" id="jfUser" autocomplete="off"></div>
      <div class="field"><label>Password</label><input class="inp" id="jfPw" type="password" autocomplete="off"></div><p class="muted" style="margin-top:0">The password goes straight to your server and is not saved.</p>
      <button class="btn primary" id="jfLogin">Sign in</button></div>`;
    $('#jfQc').onclick = () => JellyfinLink.quick();
    $('#jfPwBtn').onclick = () => $('#jfPwBox').classList.toggle('hidden');
    $('#jfLogin').onclick = () => JellyfinLink.login();
  },
};

/* ---------- Home Assistant speakers (v=60): address + long-lived token, stored encrypted on the hub ---------- */
const HaLink = {
  async card() {
    const el = $('#haCard'); if (!el) return;
    const st = await Ha.loadStatus();
    if (st.linked) {
      let pl = []; try { pl = (await GET('/api/ha/players')).players || []; } catch (e) {}
      el.innerHTML = `<h3>Speakers (Home Assistant)</h3><p>✅ Connected to <b>${esc(st.server || 'Home Assistant')}</b>${st.version ? ' · ' + esc(st.version) : ''}</p>
        <div class="plsrv"><span class="muted">Address: <code>${esc(st.url)}</code></span></div>
        <div class="field"><label>Speaker the media bar controls</label><select class="inp" id="haEnt">${pl.length ? '' : '<option value="">No media players found</option>'}${pl.map(p => `<option value="${esc(p.id)}" ${p.id === st.entity ? 'selected' : ''}>${esc(p.name)} (${esc(p.state)})</option>`).join('')}</select></div>
        <p class="muted" style="margin-top:0">Plays on speakers Home Assistant knows (Sonos, Cast, AirPlay, Music Assistant…); pick and browse them on the Music screen under Speakers. The access token stays on the hub.</p>
        <button class="btn danger" id="haOff">Disconnect Home Assistant</button>`;
      $('#haEnt').onchange = async e => { if (!e.target.value) return; try { await PUT('/api/ha/player', { entity: e.target.value }); Ha.status.entity = e.target.value; toast('Saved'); } catch (x) { fail(x); } };
      $('#haOff').onclick = async () => { if (!(await uiConfirm('Disconnect Home Assistant?', { title: 'Disconnect Home Assistant', okLabel: 'Disconnect', danger: true }))) return; try { await DEL('/api/ha/config'); if (Now.src === 'ha') { Ha.cur = null; Ha.halt(); Now.set('plex'); MiniBar.render(); } HaLink.card(); } catch (x) { fail(x); } };
      return;
    }
    el.innerHTML = `<h3>Speakers (Home Assistant)</h3><p class="muted" style="margin-top:0">Control the speakers Home Assistant knows from the Music screen and the media bar. In Home Assistant open your profile → Security → Long-lived access tokens → Create token, then paste it here.</p>
      <div class="field"><label>Home Assistant address</label><input class="inp" id="haUrl" inputmode="url" autocomplete="off" placeholder="http://192.168.1.10:8123" value="${esc(st.url || '')}"></div>
      <div class="field"><label>Long-lived access token</label><input class="inp" id="haTok" type="password" autocomplete="off"></div>
      <button class="btn primary" id="haSave">Connect</button>`;
    $('#haSave').onclick = async () => { try { const r = await POST('/api/ha/config', { url: $('#haUrl').value.trim(), token: $('#haTok').value.trim() }); toast('✅ Connected to ' + (r.server || 'Home Assistant')); HaLink.card(); } catch (x) { fail(x); } };
  },
};

/* ---------- taps ---------- */
document.addEventListener('click', async e => {
  if (MiniBar.menuOpen && !e.target.closest('.mini-menu,[data-mmore],[data-mvolbtn]')) MiniBar.setMenu(false);  // v=50
  const t = e.target.closest('[data-haent],[data-hatake],[data-haback],[data-hai],[data-mvolbtn],[data-mmore],[data-nf],[data-mp],[data-mm],[data-mlib],[data-mphoto],[data-mv],[data-mo],[data-mt],[data-qrm],[data-qup],[data-qdn],[data-mq],[data-malbum],[data-mnp],[data-mvid],[data-msrc],[data-sv],[data-sacct],[data-sdev],[data-sdevtog],[data-sxfer],[data-spplay],[data-spshuff],[data-spsort],[data-spshwhid],[data-spfav],[data-sphide],[data-spmove]'); if (!t) return;
  const d = t.dataset;
  if (d.mvolbtn !== undefined) { MiniBar.setMenu(!MiniBar.menuOpen); return; }
  if (d.mmore !== undefined) { MiniBar.setMenu(!MiniBar.menuOpen); return; }
  if (MiniBar.menuOpen && t.closest('.mini-menu') && !t.closest('.volwrap')) MiniBar.setMenu(false);  // v=50: an action chosen from the compact overflow closes it (not the volume slider)
  try {
    if (d.msrc) return Music.setSource(d.msrc);
    if (d.haent) { await PUT('/api/ha/player', { entity: d.haent }); Ha.status.entity = d.haent; Music.haPlayers(); Ha.take(); Ha.poll(); return Music.haBrowse(); }
    if (d.hatake !== undefined) { Ha.take(); return Music.haNow(); }
    if (d.haback !== undefined) { Music.haStack.pop(); return Music.haBrowse(true); }
    if (d.hai !== undefined) { const c = Music.haItems[+d.hai]; if (!c) return; if (c.can_play && !c.can_expand) { await Ha.c('play_media', null, { id: c.id, type: c.type }); Ha.take(); toast('Playing on ' + ((Ha.players.find(p => p.id === Ha.status.entity) || {}).name || 'speaker')); return; } Music.haStack.push(c); return Music.haBrowse(true); }
    if (d.sv === 'search') { const q = ($('#mSearch')?.value || Music.q || '').trim(); if (q) return Music.spSearch(q); return Music.spSearchPage('', '<div class="empty">Type something above and press Search.</div>'); }
    if (d.sv) { Music.spView = d.sv; localStorage.setItem('hubSpView', d.sv); Music.stack = []; return Music.spBrowse(); }
    if (d.sacct) return Sp.switchAccount(d.sacct);
    if (d.sdevtog !== undefined) { Music._devOpen = !Music._devOpen; return Music.paintDevices(); }
    if (d.sdev) { Music._devOpen = false; Music.paintDevices(); return Sp.transfer(d.sdev, true); }
    if (d.sxfer !== undefined) {
      const pref = (Sp.status.preferred_device || '').toLowerCase();
      const hit = (Sp.devices || []).find(x => pref && (x.name || '').toLowerCase().includes(pref)) || (Sp.devices || [])[0];
      if (hit) return Sp.transfer(hit.id, true);
      return toast('No other Spotify device found. Open Spotify on a Premium device first.');
    }
    if (d.spsort) {
      const mode = d.spsort;
      Music.spPlSort = mode; Music.renderSpPlaylists();
      try { await PUT('/api/spotify/playlists/prefs/sort', { sort: mode }); } catch (x) { fail(x); }
      return;
    }
    if (d.spshwhid !== undefined) { Music.spShowHidden = !Music.spShowHidden; return Music.renderSpPlaylists(); }
    if (d.spfav) {
      e.stopPropagation();
      const id = d.spfav, cur = Music.spPrefOf({ key: id });
      const next = { ...cur, favorite: !cur.favorite };
      Music.spPlPrefs = { ...Music.spPlPrefs, [id]: next };
      Music.renderSpPlaylists();
      try { await PUT('/api/spotify/playlists/prefs/' + encodeURIComponent(id), { favorite: next.favorite }); } catch (x) { fail(x); }
      return;
    }
    if (d.sphide) {
      e.stopPropagation();
      const id = d.sphide, cur = Music.spPrefOf({ key: id });
      const next = { ...cur, hidden: !cur.hidden };
      Music.spPlPrefs = { ...Music.spPlPrefs, [id]: next };
      Music.renderSpPlaylists();
      try { await PUT('/api/spotify/playlists/prefs/' + encodeURIComponent(id), { hidden: next.hidden }); } catch (x) { fail(x); }
      return;
    }
    if (d.spmove) {
      e.stopPropagation();
      const [id, dirS] = d.spmove.split(':'), dir = +dirS;
      const { visible } = Music.sortSpPlaylists(Music.items);
      const ids = visible.map(x => x.it.key), i = ids.indexOf(id), j = i + dir;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      const nextPrefs = { ...Music.spPlPrefs };
      ids.forEach((pid, idx) => { nextPrefs[pid] = { ...Music.spPrefOf({ key: pid }), sort_order: idx }; });
      Music.spPlPrefs = nextPrefs; Music.spPlSort = 'manual';
      Music.renderSpPlaylists();
      try { await PUT('/api/spotify/playlists/prefs/order', { order: ids, set_manual: true }); } catch (x) { fail(x); }
      return;
    }
    if (d.spplay !== undefined) {
      if (d.spplay && String(d.spplay).startsWith('spotify:playlist:')) POST('/api/spotify/playlists/prefs/played', { uri: d.spplay }).catch(() => {});
      if (d.spplay) return Sp.playUri(d.spplay, 0);
      return Music.spPlayFrom(0);
    }
    if (d.spshuff !== undefined) {
      if (d.spshuff && String(d.spshuff).startsWith('spotify:playlist:')) POST('/api/spotify/playlists/prefs/played', { uri: d.spshuff }).catch(() => {});
      return Sp.shuffleStart(d.spshuff);
    }
    if (d.nf) { if (d.nf === 'open') NowFull.open(); else if (d.nf === 'close') NowFull.close(); else if (d.nf === 'queue') { NowFull.showQ = !NowFull.showQ; NowFull.renderQ(); } return; }
    if (d.mp) { ({ toggle: () => Now.toggle(), next: () => Now.next(), prev: () => Now.prev(), shuffle: () => Now.setShuffle(!Now.shuffle), repeat: () => Now.cycleRepeat(), stop: () => Now.stop() })[d.mp](); return; }
    if (d.malbum !== undefined) return Music.openAlbum();
    if (d.mnp !== undefined) return Music.nowPlaying();
    if (d.qrm !== undefined) { e.stopPropagation(); return P.removeAt(+d.qrm); }
    if (d.qup !== undefined) { e.stopPropagation(); return P.move(+d.qup, -1); }
    if (d.qdn !== undefined) { e.stopPropagation(); return P.move(+d.qdn, 1); }
    if (d.mvid) return Vid.open(d.mvid, Music.vlist || []);
    if (d.mphoto) {
      const ph = (Music.items || []).find(x => String(x.key) === String(d.mphoto));
      if (ph && ph.thumb) modal(`<h2>${esc(ph.title || 'Photo')}</h2><div class="mbody" style="text-align:center"><img src="${esc(ph.thumb)}&w=1000" alt="${esc(ph.title || '')}" style="max-width:100%;max-height:70vh;border-radius:.75rem"></div><div class="mfoot"><button class="btn" data-close>Close</button></div>`, { wide: true });
      return;
    }
    if (d.mlib) { Music.sectionKey = d.mlib; localStorage.setItem('hubMusicSec_' + Music.source, d.mlib); Music.stack = []; Music.q = ''; return Music.browse(); }
    if (d.mv) { Music.view = d.mv; return Music.browse(); }
    if (d.mo) {
      if (Music.source === 'spotify') {
        const [typ, ...rest] = d.mo.split(':'); const id = rest.join(':');
        const key = typ === 'album' ? 'sp-album:' + id : typ === 'artist' ? 'sp-artist:' + id : 'sp-playlist:' + id;
        Music.stack.push(key); return Music.spDetail(key);
      }
      return Music.open(d.mo);
    }
    if (d.mt !== undefined) {
      const tk = Music.list?.[+d.mt];
      if (Music.source === 'spotify' || tk?.source === 'spotify') return Music.spPlayFrom(+d.mt);
      if (tk && tk.playable === false) return toast(`⚠️ “${tk.title}” has no audio in Plex (file ${tk.file || '?'} looks like a failed download)`);
      return P.setQueue(Music.list, +d.mt, false);
    }
    if (d.mq !== undefined) { P.jump(+d.mq); return; }
    switch (d.mm) {
      case 'link': return PlexLink.start();
      case 'plexsrv': return PlexLink.servers();
      case 'plexlibs': return MusicLibs.open('plex');
      case 'jflibs': return MusicLibs.open('jellyfin');
      case 'unlink': if (!(await uiConfirm('Unlink Plex? Music will stop working until it is linked again.', { title: 'Unlink Plex', okLabel: 'Unlink', danger: true }))) return; await POST('/api/plex/unlink'); P.a.pause(); P.q = []; P.pos = -1; MiniBar.render(); return PlexLink.card();
      case 'back': Music.stack.pop(); if (Music.source === 'spotify') return Music.stack.length ? Music.spDetail(Music.stack[Music.stack.length - 1], true) : Music.spBrowse(); return Music.stack.length ? Music.showDetail(Music.stack[Music.stack.length - 1]) : Music.browse();
      case 'more': return Music.browse(true);
      case 'search': return Music.search();
      case 'spmore': return Music.spBrowse(true);
      case 'np': if (NowFull.isOpen()) { NowFull.showQ = true; return NowFull.renderQ(); } return Music.nowPlaying();
      case 'shufflib': return Music.shuffleLibrary();
      case 'shuffvid': return Music.shuffleVideos();
      case 'playall': return P.setQueue(Music.list, 0, false);
      case 'shuffleall': { const ok = Music.list.filter(t => t.playable !== false); return P.setQueue(ok, Math.floor(Math.random() * ok.length), true); }
      case 'playnext': return P.addNext(Music.list);
      case 'artistplay': case 'artistshuffle': { const r = await GET(Music.lib() + '/artist-tracks/' + d.k); const sh = d.mm === 'artistshuffle'; const ok = r.items.filter(t => t.playable !== false); return P.setQueue(ok, sh ? Math.floor(Math.random() * ok.length) : 0, sh); }
    }
  } catch (x) { fail(x); }
});
P.a.addEventListener('play', () => {
  if (typeof Now !== 'undefined') Now.set('plex');
  if (typeof Sp !== 'undefined') Sp.pauseForPlex();
  if (typeof Vid !== 'undefined' && Vid.el) Vid.close();  // v=83: starting/resuming regular music closes the music video
  Music.npRefresh();
});
P.a.addEventListener('pause', () => Music.npRefresh());
P.a.addEventListener('loadstart', () => Music.npRefresh());

/* ---------- music video player (overlay outside #main; pauses the music player) ---------- */
let hlsLoading = null;
const loadHls = () => window.Hls ? Promise.resolve() : (hlsLoading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/hls.min.js?v=1.5.20'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }));
const Vid = {
  el: null, hls: null, session: null, seq: 0, ac: null, list: [], i: 0, mode: 'full', corner: localStorage.getItem('hubPipCorner') || 'br',  // v=83: seq/ac = monotonic load token + AbortController
  isOpen() { return !!this.el; },
  isFull() { return !!(this.el && this.mode !== 'pip'); },
  playing() { const v = this.el && $('video', this.el); return !!(v && !v.paused); },
  canDirect(v) {
    const c = (v.container || '').toLowerCase(), vc = (v.vcodec || '').toLowerCase(), ac = (v.acodec || '').toLowerCase();
    if (!['mp4', 'm4v', 'mov'].includes(c) || vc !== 'h264' || !['aac', 'mp3', ''].includes(ac)) return false;
    return !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"').replace('no', '');
  },
  media: {
    seeking: false, seekTo: 0,
    _v() { return Vid.el && $('video', Vid.el); },
    dur() { const v = this._v(), meta = (Vid.list[Vid.i]?.duration || 0) / 1000, d = v && isFinite(v.duration) && v.duration > 0 ? v.duration : 0; return d || meta || 0; },
    posTime() { const v = this._v(); return (v && v.currentTime) || 0; },
    seek(sec) {
      const v = this._v(); if (!v) return;
      const d = this.dur();
      sec = Math.max(0, d ? Math.min(sec, Math.max(0, d - 0.25)) : sec);
      try { v.currentTime = sec; } catch (e) {}
    },
  },
  chrome() {
    const it = this.list[this.i] || {};
    const v = this.el && $('video', this.el);
    const tog = (v && !v.paused) ? MI.pause : MI.play;
    const vol = v ? v.volume : +(localStorage.getItem('hubVidVol') ?? .8);
    // The kiosk is always in browser fullscreen; "fullscreen" here is the in-app expanded view (vidfull).
    if (this.mode === 'pip') return `<div class="vt"><b>${esc(it.title || '')}</b><span>${esc(it.artist || '')}</span></div>
      <button class="pbtn" data-vv="prev" title="Previous" aria-label="Previous">${MI.prev}</button>
      <button class="pbtn" data-vv="toggle" title="Play/pause" aria-label="Play/pause">${tog}</button>
      <button class="pbtn" data-vv="next" title="Next" aria-label="Next">${MI.next}</button>
      <button class="pbtn" data-vv="expand" title="Expand" aria-label="Expand">${MI.chevUp}</button>
      <button class="btn" data-vv="close" title="Close" aria-label="Close">${I.close}</button>`;
    return `<div class="vbar-main">
      <div class="vt"><b>${esc(it.title || '')}</b><span>${esc(it.artist || '')}</span></div>
      <button class="pbtn" data-vv="prev" title="Previous" aria-label="Previous">${MI.prev}</button>
      <button class="pbtn big" data-vv="toggle" title="Play/pause" aria-label="Play/pause">${tog}</button>
      <button class="pbtn" data-vv="next" title="Next" aria-label="Next">${MI.next}</button>
      <span class="volwrap"><span style="color:var(--muted);display:inline-flex" aria-hidden="true">${MI.vol}</span><input type="range" class="vol nokb" min="0" max="1" step="0.02" value="${vol}" data-vvol aria-label="Volume"></span>
      <button class="pbtn" data-vv="pip" title="Minimize" aria-label="Minimize">${MI.chevDown}</button>
      <button class="btn" data-vv="close">${I.close} Close</button>
    </div>${Scrub.html()}`;
  },
  applyMode() {
    if (!this.el) return;
    this.el.className = this.mode === 'pip' ? ('vidpip pip-' + (this.corner || 'br')) : 'vidfull';
    this.el.style.left = this.el.style.top = this.el.style.right = this.el.style.bottom = this.el.style.width = this.el.style.height = '';
    const bar = $('.vbar', this.el); if (bar) bar.innerHTML = this.chrome();
    this.bindFullChrome();
    this.syncNav();
    if (this.mode === 'full') this.showUi(); else this.clearHide();
    Precip.check();
  },
  bindFullChrome() {
    if (!this.el || this.mode !== 'full') return;
    const bar = $('.vbar', this.el); if (!bar) return;
    const sc = $('[data-scrub]', bar);
    if (sc) { sc._scrubBound = false; Scrub.bind(bar, this.media); Scrub.draw(this.media); }
    const vol = $('[data-vvol]', bar);
    if (vol) vol.oninput = e => { const v = $('video', this.el); if (v) { v.volume = +e.target.value; localStorage.setItem('hubVidVol', v.volume); if (CamDuck.active()) CamDuck.userSet('video', +e.target.value); } };  // v=82
  },
  hideTimer: 0,
  clearHide() { clearTimeout(this.hideTimer); this.hideTimer = 0; if (this.el) this.el.classList.remove('vid-hideui'); },
  showUi() {
    this.clearHide();
    if (!this.el || this.mode !== 'full') return;
    const v = $('video', this.el);
    if (v && !v.paused && !this.media.seeking) {
      this.hideTimer = setTimeout(() => { if (this.el && this.mode === 'full' && !this.media.seeking) this.el.classList.add('vid-hideui'); }, 3500);
    }
  },
  syncNav() {
    if (!this.el) return;
    const prev = this.el.querySelector('[data-vv=prev]'), next = this.el.querySelector('[data-vv=next]');
    if (prev) prev.style.visibility = this.i > 0 ? '' : 'hidden';
    if (next) next.style.visibility = (this.i + 1 < this.list.length || this.shuffleSrc) ? '' : 'hidden';
  },
  prev() { if (this.i > 0) this.go(this.i - 1); },
  next(auto) {
    this.maybeRefill();
    if (this.i + 1 < this.list.length) return this.go(this.i + 1);
    if (this.shuffleSrc && this.list.length) return this.go(0);
    if (!auto && this.list.length) return this.go(0);
  },
  maybeRefill() {
    const s = this.shuffleSrc; if (!s || s.filling || s.more === false) return;
    if (this.i < this.list.length - 4) return;
    s.filling = true;
    GET('/api/plex/shuffle-videos?size=40').then(r => {
      const add = (r.items || []).filter(v => v.key && !s.seen.has(String(v.key)));
      add.forEach(v => s.seen.add(String(v.key)));
      if (add.length) this.list = this.list.concat(add);
      if (!add.length) s.more = false;
      s.filling = false;
      this.syncNav();
    }).catch(() => { s.filling = false; });
  },
  toPip() { if (!this.el || this.mode === 'pip') return; this.mode = 'pip'; this.applyMode(); },
  expand() { if (!this.el) return; this.mode = 'full'; this.applyMode(); },
  bindPipDrag() {
    const el = this.el; if (!el || el._pipDrag) return; el._pipDrag = true;
    let sx, sy, sl, st, dragging = false, moved = false;
    el.addEventListener('pointerdown', ev => {
      if (this.mode !== 'pip') return;
      if (ev.target.closest('button, video')) return;
      ev.preventDefault(); el.setPointerCapture(ev.pointerId);
      const r = el.getBoundingClientRect();
      sx = ev.clientX; sy = ev.clientY; sl = r.left; st = r.top; dragging = true; moved = false;
      el.classList.add('dragging');
      el.style.left = sl + 'px'; el.style.top = st + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto';
    });
    el.addEventListener('pointermove', ev => {
      if (!dragging) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 8) moved = true;
      el.style.left = (sl + dx) + 'px'; el.style.top = (st + dy) + 'px';
    });
    const end = ev => {
      if (!dragging) return; dragging = false; el.classList.remove('dragging');
      if (el.hasPointerCapture?.(ev.pointerId)) el.releasePointerCapture(ev.pointerId);
      if (!moved) return;
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const midX = (window.innerWidth + (parseFloat(getComputedStyle(document.body).getPropertyValue('--rail')) || 128)) / 2;
      this.corner = (cy < window.innerHeight / 2 ? 't' : 'b') + (cx < midX ? 'l' : 'r');
      localStorage.setItem('hubPipCorner', this.corner);
      this.applyMode();
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  },
  async open(key, list) {
    this.list = list.length ? list : [{ key }]; this.i = Math.max(0, this.list.findIndex(x => String(x.key) === String(key)));
    this.shuffleSrc = null;
    if (!this.el) {
      this.el = document.createElement('div'); this.el.className = 'vidfull';
      this.el.innerHTML = `<video playsinline autoplay disablePictureInPicture controlslist="nodownload noplaybackrate noremoteplayback"></video><div class="vbar glass"></div>`;
      document.body.appendChild(this.el);
      const v = $('video', this.el);
      v.controls = false; v.removeAttribute('controls');
      v.disablePictureInPicture = true;
      try { v.disableRemotePlayback = true; } catch (e) {}
      v.controlsList && (v.controlsList.value = 'nodownload noplaybackrate noremoteplayback');
      v.volume = +(localStorage.getItem('hubVidVol') ?? .8);
      if (CamDuck.active()) { if (CamDuck.saved && CamDuck.saved.video == null) CamDuck.saved.video = v.volume; v.volume = Math.min(CamDuck.saved?.video ?? v.volume, CamDuck.LEVEL); }  // v=82: a video started while ducked starts ducked
      if (window.Timers && Timers.paintFull) Timers.paintFull();  // v=82
      v.addEventListener('play', () => { if (!Vid.el || !Vid.el.contains(v)) { v.pause(); return; }  // v=83: ignore late play after close
        Vid.takeOver(); const b = this.el && $('[data-vv=toggle]', this.el); if (b) b.innerHTML = MI.pause; this.showUi(); Precip.check(); });
      v.addEventListener('pause', () => { const b = this.el && $('[data-vv=toggle]', this.el); if (b) b.innerHTML = MI.play; this.clearHide(); Precip.check(); });
      v.addEventListener('ended', () => { if (Vid.el && Vid.el.contains(v)) this.next(true); });
      v.addEventListener('timeupdate', () => Scrub.draw(this.media));
      v.addEventListener('durationchange', () => Scrub.draw(this.media));
      v.addEventListener('pointerup', ev => {
        if (this.mode !== 'full') return;
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        ev.preventDefault(); ev.stopPropagation();
        if (this.el.classList.contains('vid-hideui')) this.showUi();
        else { v.paused ? v.play().catch(() => {}) : v.pause(); this.showUi(); }
      });
      this.el.addEventListener('pointerdown', ev => { if (this.mode === 'full' && ev.target.closest('.vbar')) this.showUi(); }, true);
      this.el.addEventListener('click', e => { const b = e.target.closest('[data-vv]'); if (!b) return; e.stopPropagation();
        const v = $('video', this.el);
        ({ prev: () => this.prev(), next: () => this.next(false), toggle: () => v.paused ? v.play().catch(() => {}) : v.pause(),
           pip: () => this.toPip(), expand: () => this.expand(), close: () => this.close() })[b.dataset.vv]();
        this.showUi(); });
      this.bindPipDrag();
    }
    this.mode = 'full'; this.applyMode();
    Vid.takeOver();  // v=80: stop regular music and hide the music bar so the video takes over
    this.go(this.i); Precip.check();
  },
  stale(seq, v) { return seq !== this.seq || !this.el || !v || !this.el.contains(v); },  // v=83
  unload(v) {
    if (!v) return;
    try { v.pause(); } catch (e) {}
    v.onerror = null; v.oncanplay = null; v.onloadedmetadata = null; v.onplay = null; v.onloadeddata = null;
    if (this.hls) { try { this.hls.stopLoad(); } catch (e) {} try { this.hls.detachMedia(); } catch (e) {} try { this.hls.destroy(); } catch (e) {} this.hls = null; }
    try { v.removeAttribute('src'); v.srcObject = null; v.load(); } catch (e) {}
  },
  async teardown() {
    if (this.hls) { try { this.hls.stopLoad(); } catch (e) {} try { this.hls.detachMedia(); } catch (e) {} try { this.hls.destroy(); } catch (e) {} this.hls = null; }
    if (this.session) { POST('/api/plex/vstop/' + this.session).catch(() => {}); this.session = null; }
  },
  async go(i) {
    const seq = ++this.seq;  // v=83: any older load that resolves later is ignored
    if (this.ac) { try { this.ac.abort(); } catch (e) {} }
    const ac = this.ac = (typeof AbortController === 'function') ? new AbortController() : null;
    const signal = ac ? ac.signal : undefined;
    this.i = i; await this.teardown();
    if (this.stale(seq, this.el && $('video', this.el))) return;
    const v = $('video', this.el); let it = this.list[i];
    const isJf = it.src === 'jellyfin' || Music.source === 'jellyfin';
    try {
      if (isJf) { if (!it.duration) { const m = await GET('/api/jellyfin/vmeta/' + encodeURIComponent(it.key), signal); if (this.stale(seq, v)) return; it = this.list[i] = { ...it, ...m }; } }
      else if (!it.vcodec) { const m = await GET('/api/plex/vmeta/' + it.key, signal); if (this.stale(seq, v)) return; it = this.list[i] = { ...it, ...m }; }
    } catch (e) { if (this.stale(seq, v)) return; }
    if (this.stale(seq, v)) return;
    const tb = $('.vt b', this.el), ts = $('.vt span', this.el);
    const titleText = (it.show && it.code) ? `${it.show} — ${it.code} · ${it.title || ''}` : (it.code ? `${it.code} · ${it.title || ''}` : (it.title || ''));
    const subText = (it.show && it.code) ? (it.year ? String(it.year) : '') : (it.artist || (it.year ? String(it.year) : ''));
    if (tb) tb.textContent = titleText; if (ts) ts.textContent = subText;
    this.syncNav();
    v.poster = it.thumb ? it.thumb + '&w=1280' : '';
    try {
      if (isJf) {
        let retried = false;
        v.onerror = () => { if (this.stale(seq, v)) return; if (!retried) { retried = true; v.src = '/api/jellyfin/vtranscode/' + encodeURIComponent(it.key); v.play().catch(() => {}); } };
        v.src = '/api/jellyfin/vstream/' + encodeURIComponent(it.key);
      } else if (this.canDirect(it)) {
        v.onerror = null;
        v.src = `/api/plex/direct/${it.key}`;
      } else {
        v.onerror = null;
        const r = await GET('/api/plex/vplay/' + it.key, signal);
        if (this.stale(seq, v)) { if (r && r.session) POST('/api/plex/vstop/' + r.session).catch(() => {}); return; }  // v=83: closed mid-load: stop the transcode session
        this.session = r.session;
        if (v.canPlayType('application/vnd.apple.mpegurl')) v.src = r.url;
        else { await loadHls(); if (this.stale(seq, v)) return;
          this.hls = new Hls({ maxBufferLength: 30 }); this.hls.loadSource(r.url); this.hls.attachMedia(v);
          this.hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal && !this.stale(seq, v)) toast('⚠️ Video stream error: ' + d.details); }); }
      }
      if (this.stale(seq, v)) return;
      v.play().catch(() => {});
    } catch (e) { if (this.stale(seq, v) || (e && e.name === 'AbortError')) return; fail(e); }
  },
  async close() {
    this.seq++;  // v=83: invalidate any in-flight open/metadata/stream setup
    if (this.ac) { try { this.ac.abort(); } catch (e) {} this.ac = null; }
    this.clearHide();
    if (typeof CamDuck !== 'undefined' && CamDuck._raf) { cancelAnimationFrame(CamDuck._raf.video); CamDuck._raf.video = 0; CamDuck._cur.video = null; }
    const v = this.el && $('video', this.el);
    this.unload(v);
    await this.teardown();
    this.el?.remove(); this.el = null; Precip.check();
    MiniBar.render();  // v=80: music bar comes back once the video is closed
  },
  takeOver(keepGoing) {
    // v=80: regular music stops (paused, queue kept) and its bar hides while a video is open
    if (!P.a.paused) P.a.pause();
    P.pausedByDim = false;
    if (typeof Sp !== 'undefined' && Sp.playing) { Sp.pausedByDim = false; Sp._vidPause = true; Sp.pauseForPlex(); }  // v=83: ignore stale 'playing' reports until Spotify reports paused
    if (typeof Ha !== 'undefined' && Ha.st && Ha.st.state === 'playing' && Now.src === 'ha') Ha.toggle();
    if (!keepGoing) MiniBar.render();
  },
};
// v=83: Escape closes the music video player (full or PiP) unless a modal/dialog is open above it
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || !Vid.el) return;
  if (document.querySelector('#modalRoot .modal-bg, .uidlg')) return;
  e.preventDefault(); Vid.close();
});
window.SpotifyLink = SpotifyLink; window.NowFull = NowFull; window.Now = Now; window.Sp = Sp; window.P = P; window.Vid = Vid; window.Music = Music; window.MiniBar = MiniBar;

/* ================= v=26: Spotify performance, self-healing player, volume sync ================= */
const SPC = { // stale-while-revalidate cache for Spotify library calls, per account (memory + IndexedDB)
  m: new Map(), idb: null, inflight: new Map(),
  key(p) { return ((Sp.status && Sp.status.active_account) || '') + '|' + p; },
  open() {
    try {
      const rq = indexedDB.open('hubspc', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => {
        this.idb = rq.result;
        const cur = this.idb.transaction('kv').objectStore('kv').openCursor();
        cur.onsuccess = () => { const c = cur.result; if (!c) return; const v = c.value; if (v && Date.now() - v.t < 14 * 864e5 && !this.m.has(c.key)) this.m.set(c.key, { d: v.d, j: JSON.stringify(v.d) }); c.continue(); };
      };
    } catch (e) {}
  },
  put(k, d) { try { this.idb && this.idb.transaction('kv', 'readwrite').objectStore('kv').put({ d, t: Date.now() }, k); } catch (e) {} },
  async get(path, onChange) {
    const k = this.key(path), hit = this.m.get(k);
    const go = () => {
      if (this.inflight.has(k)) return this.inflight.get(k);
      const p = GET(path).then(d => { const j = JSON.stringify(d); const old = this.m.get(k); this.m.set(k, { d, j }); if (!old || old.j !== j) this.put(k, d); return { d, changed: !old || old.j !== j }; }).finally(() => this.inflight.delete(k));
      this.inflight.set(k, p); return p;
    };
    if (hit) { go().then(r => { if (r.changed && onChange) onChange(); }).catch(() => {}); return hit.d; }
    return (await go()).d;
  },
};
SPC.open(); window.SPC = SPC;
Object.assign(Music, {
  skel() { return '<div class="mgrid skel">' + Array.from({ length: 12 }, () => '<div class="mcard"><div class="cv"></div><div class="sk1"></div><div class="sk2"></div></div>').join('') + '</div>'; },
  spGet(path, redo) {
    const cache = !/[?&]start=[1-9]/.test(path);
    if (!cache) return GET(path);
    Music._swrKey = path; Music._redo = redo;
    return SPC.get(path, () => Music.swr(path));
  },
  swr(path) {
    if (S.tab !== 'music' || Music.source !== 'spotify' || Music._swrKey !== path || !Music._redo || Music._swr) return;
    const b = $('#mBody'), top = b ? b.scrollTop : 0; Music._swr = true;
    Promise.resolve(Music._redo()).catch(() => {}).finally(() => { Music._swr = false; const n = $('#mBody'); if (n) n.scrollTop = top; });
  },
});

Object.assign(Sp, {
  _healAt: 0, _healing: null, _healFails: 0, _stopped: false, _stopAt: 0, _seekAt: 0, _volAt: 0, _volDrag: false,
  _anch: { pos: 0, at: 0 }, _lastPl: false,
  img(u, w) { return '/api/spotify/img?u=' + encodeURIComponent(u) + '&w=' + w; },
  rebuild() { // exactly one player: tear down the old one, create a new one with a fresh token
    if (this._healing) return this._healing;
    this._healing = (async () => {
      const old = this.sdk.player, waiters = this.sdk.waiters.splice(0);
      try { old && old.disconnect(); } catch (e) {}
      this.sdk = { player: null, id: '', ready: false, err: null, loading: false, activated: this.sdk.activated, pos: 0, at: 0, vol: null, waiters };
      this.remote = null; this._healAt = Date.now();
      this.initSdk();
      return await this.sdkReady(10000);
    })().finally(() => { this._healing = null; });
    return this._healing;
  },
  async heal(kind) {
    if (!this.sdkOn()) return false;
    if (kind !== 'force' && Date.now() - this._healAt < 20000) return false;
    const ok = await this.rebuild();
    if (ok) { this._healFails = 0; this.device = { ...(this.device || {}), id: this.sdk.id, name: this.deviceName() }; if (S.tab === 'music') Music.paintDevices(); }
    else this._healFails++;
    return ok;
  },
  healLater() { setTimeout(() => { if (this.sdk.player && !this.sdk.ready && !this._healing && !this.sdk.err) this.heal('not_ready'); }, 4000); },
  async health() { // is our device still known to Spotify?
    if (!this.sdkOn() || !this.sdk.player || !this.sdk.ready || this.remote || this._healing || this.switching) return;
    if (Date.now() - (this.sdk.readyAt || 0) < 15000 || Date.now() - this._healAt < 60000 || this._healFails >= 3) return;
    try {
      const r = await GET('/api/spotify/devices');
      if (!(r.devices || []).some(d => d.id === this.sdk.id)) await this.heal('health');
    } catch (e) {}
  },
  async shuffleStart(uri) { // shuffle on first, then start at a random position
    const n = Math.max(1, Math.min(Music._ctxCount || (Music.list || []).length || 1, 10000));
    const pos = Math.floor(Math.random() * n);
    this.shuffle = true;
    try { if (this.device && this.device.active !== false) await this.cmd('PUT', '/api/spotify/player/shuffle?state=true'); } catch (e) {}
    if (uri) await this.playContext({ context_uri: uri, offset: { position: pos } });
    else { const ok = (Music.list || []).filter(x => x.uri).slice(0, 100); await this.playContext({ uris: ok.map(x => x.uri), offset: { position: Math.floor(Math.random() * Math.max(1, ok.length)) } }); }
    this.shuffle = true; try { await this.cmd('PUT', '/api/spotify/player/shuffle?state=true'); } catch (e) {}
    MiniBar.render(); Music.npRefresh && Music.npRefresh();
  },
  prefetchNext(st) {
    try {
      const n = st.track_window.next_tracks[0], im = (n && n.album && n.album.images) || [], u = im[0] && im[0].url;
      if (u && u !== this._pf) { this._pf = u; [160, 900].forEach(w => { new Image().src = this.img(u, w); }); }
    } catch (e) {}
  },
  preloadScript() {
    if (window.Spotify || document.getElementById('spsdk') || !window.isSecureContext) return;
    if (!window.onSpotifyWebPlaybackSDKReady) window.onSpotifyWebPlaybackSDKReady = () => {};
    const sc = document.createElement('script'); sc.id = 'spsdk'; sc.src = 'https://sdk.scdn.co/spotify-player.js'; sc.async = true; document.head.appendChild(sc);
  },
  async volSync() { // keep sliders in step with changes made from other Spotify apps
    if (this._vsBusy || Now.src !== 'spotify' || !this.cur || this._volDrag || Date.now() - this._volAt < 1500) return;
    this._vsBusy = true;
    try {
      let v = null;
      if (this.local() && this.sdk.player) { try { v = await this.sdk.player.getVolume(); } catch (e) {} }
      else if (this.device && this.device.volume != null) v = this.device.volume / 100;
      if (v == null || isNaN(v) || this._volDrag || Date.now() - this._volAt < 1500) return;
      if (Math.abs(v - +(localStorage.getItem('hubSpVol') ?? .7)) < 0.01) return;
      localStorage.setItem('hubSpVol', v); if (this.device) this.device.volume = Math.round(v * 100);
      [MiniBar.el, NowFull.el].forEach(r => { const i = r && $('[data-mvol],[data-nfvol]', r); if (i) i.value = v; });
    } finally { this._vsBusy = false; }
  },
});
(() => {
  const oState = Sp.onSdkState, oApply = Sp.apply, oStop = Sp.stop, oSeek = Sp.seek, oVol = Sp.setVolume, oTransfer = Sp.transfer, oToggle = Sp.toggle;
  const reconcile = (self, pred, raw, same, playing) => {
    let pos = raw;
    if (!self.seeking && same && Date.now() - self._seekAt < 800) pos = self.progress;
    else if (same && playing && pred != null && Math.abs(raw - pred) < 1500) pos = pred + (raw - pred) * 0.25;
    return pos;
  };
  Sp.predicted = function () { return this._anch.pos + (Date.now() - this._anch.at); };
  Sp.onSdkState = function (st) {
    if (st && this._stopped) { if (!st.paused && Date.now() - this._stopAt > 1200) this._stopped = false; else return; }
    const t = st && st.track_window && st.track_window.current_track;
    const same = !!(t && this.cur && this.cur.key === (t.id || t.uri));
    const pred = same && this.playing ? this.predicted() : null;
    const r = oState.apply(this, arguments);
    if (st && t) {
      if (!this.seeking) { const pos = reconcile(this, pred, this.sdk.pos, same, !st.paused); this.progress = pos; this.sdk.pos = pos; this.sdk.at = Date.now(); this._anch = { pos, at: Date.now() }; }
      this.prefetchNext(st);
    }
    return r;
  };
  Sp.apply = function (st) {
    if (st && this._stopped) { if (st.is_playing && Date.now() - this._stopAt > 1500) this._stopped = false; else { this.devices = st.devices || this.devices; return; } }
    const same = !!(st && st.track && this.cur && this.cur.key === st.track.key);
    const pred = same && this.playing ? this.predicted() : null;
    const r = oApply.apply(this, arguments);
    if (st && st.track && !this.seeking) { const pos = reconcile(this, pred, st.progress_ms || 0, same, !!st.is_playing); this.progress = pos; this._anch = { pos, at: Date.now() }; }
    return r;
  };
  Sp.stop = function () {
    this._stopped = true; this._stopAt = Date.now();
    if (this.mock || this.local()) return oStop.apply(this, arguments);
    this.cmd('PUT', '/api/spotify/player/pause').catch(() => {}); // remote: hide right away, pause in the background
    this.playing = false; this.pausedByDim = false; this.cur = null; this.queue = [];
    if (Now.src === 'spotify') Now.set(P.cur ? 'plex' : 'spotify');
    MiniBar.render(); Music.markNow();
  };
  Sp.seek = function (sec) { this._seekAt = Date.now(); const r = oSeek.apply(this, arguments); this.progress = Math.max(0, sec || 0) * 1000; this._anch = { pos: this.progress, at: Date.now() }; this.sdk.pos = this.progress; this.sdk.at = Date.now(); return r; };
  Sp.toggle = function () { this._stopped = false; return oToggle.apply(this, arguments); };
  Sp.transfer = function () { this._stopped = false; return oTransfer.apply(this, arguments); };
  Sp.setVolume = function (v) {
    this._volAt = Date.now(); v = Math.max(0, Math.min(1, +v));
    if (this.mock || this.local()) return oVol.call(this, v);
    localStorage.setItem('hubSpVol', v); if (this.device) this.device.volume = Math.round(v * 100); // remote: debounce the Web API write
    clearTimeout(this._vt);
    this._vt = setTimeout(() => { PUT('/api/spotify/player/volume?percent=' + Math.round(v * 100) + (this.device && this.device.id ? '&device_id=' + encodeURIComponent(this.device.id) : '')).catch(fail); this._volAt = Date.now(); }, 250);
  };
  // smooth progress: interpolate locally every frame, SDK/API state only nudges it
  let lastDraw = 0;
  const frame = () => {
    requestAnimationFrame(frame);
    if (Sp.mock || document.hidden || Now.src !== 'spotify' || !Sp.cur || Sp.seeking) return;
    const now = Date.now();
    if (Sp.playing !== Sp._lastPl) { Sp._lastPl = Sp.playing; Sp._anch = { pos: Sp.progress || 0, at: now }; }
    if (!Sp.playing) return;
    Sp.progress = Math.min(Math.max(0, (Sp.duration || 1e12) - 50), Sp._anch.pos + (now - Sp._anch.at));
    if (now - lastDraw >= 33) { lastDraw = now; Scrub.draw(Now); }
  };
  requestAnimationFrame(frame);
  const stopDrag = () => { if (Sp._volDrag) { Sp._volDrag = false; Sp._volAt = Date.now(); } };
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('input.vol')) Sp._volDrag = true; }, true);
  document.addEventListener('pointerup', stopDrag, true); document.addEventListener('pointercancel', stopDrag, true); document.addEventListener('change', stopDrag, true);
  const musicOn = () => !window.Tabs || Tabs.on('music');  // v=56: Music hidden = no Spotify polling
  setInterval(() => { if (musicOn()) Sp.volSync(); }, 1000);
  setInterval(() => { if (musicOn()) Sp.health(); }, 30000);
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (Date.now() - hiddenAt > 60000) { Sp._healAt = 0; Sp.sdk.readyAt = 0; Sp.health(); } });
  window.addEventListener('online', () => { Sp._healAt = 0; Sp.sdk.readyAt = 0; setTimeout(() => Sp.health(), 1500); });
  // warm the Spotify player script early; the player itself connects on first Music visit or play
  setTimeout(() => { if (Sp.mock || !musicOn()) return; GET('/api/spotify/status').then(st => { if (st && st.connected && st.has_streaming) Sp.preloadScript(); }).catch(() => {}); }, 1200);
})();

document.addEventListener('pointerdown', e => { if (!Music._devOpen) return; const p = e.composedPath ? e.composedPath() : []; if (p.some(n => n && n.classList && n.classList.contains('devwrap'))) return; Music._devOpen = false; Music.paintDevices(); }, true);

/* v=60: resume following a Home Assistant speaker after a reload */
if (Now.src === 'ha') Ha.loadStatus().then(s => { if (s.linked) Ha.start(); });

/* ================= v=80: camera sound ducks music to 5% (never pauses it) ================= */
const CamDuck = {
  LEVEL: 0.05,
  RAMP: 400,           // v=82: duck/restore ramps smoothly over ~400 ms
  cams: new Set(),     // camera <video> elements currently playing sound
  reasons: new Set(),  // v=82: 'camera' (a camera is unmuted) and/or 'timer' (a timer is ringing)
  saved: null,         // pre-duck volumes { plex, spotify, ha, video }, captured once when ducking starts
  _raf: {}, _cur: {},
  active() { return this.reasons.size > 0; },
  sync(v, id) {
    if (!v) return;
    const on = v.isConnected && !v.muted && !v.classList.contains('hidden');
    if (on) this.cams.add(v); else this.cams.delete(v);
    this.apply();
  },
  drop(v) { if (this.cams.delete(v)) this.apply(); },
  clear() { if (this.cams.size) { this.cams.clear(); this.apply(); } },
  prune() { for (const v of [...this.cams]) if (!v.isConnected || v.muted || v.classList.contains('hidden')) this.cams.delete(v); },
  // v=82: timer alarm joins the same ducking state; stays ducked while any reason is active
  setReason(name, on) { const had = this.reasons.has(name); if (on) this.reasons.add(name); else this.reasons.delete(name); if (had !== !!on) this.apply(); },
  players() {
    const out = [['plex', P]];
    if (typeof Sp !== 'undefined') out.push(['spotify', Sp]);
    if (typeof Ha !== 'undefined') out.push(['ha', Ha]);
    return out;
  },
  vid() { return typeof Vid !== 'undefined' && Vid.el ? $('video', Vid.el) : null; },
  current(k) {
    if (this._cur[k] != null) return this._cur[k];
    try {
      if (k === 'video') { const v = this.vid(); return v ? v.volume : +(localStorage.getItem('hubVidVol') ?? .8); }
      const p = (this.players().find(([n]) => n === k) || [])[1];
      return p ? +p.volume() : null;
    } catch (e) { return null; }
  },
  apply() {
    this.prune();
    if (this.cams.size) this.reasons.add('camera'); else this.reasons.delete('camera');
    if (this.reasons.size) {
      if (!this.saved) {
        this.saved = {};
        for (const [k, p] of this.players()) { try { this.saved[k] = +p.volume(); } catch (e) {} }
        const v = this.vid(); if (v) this.saved.video = v.volume;
      } else if (this.saved.video == null) { const v = this.vid(); if (v) this.saved.video = +(localStorage.getItem('hubVidVol') ?? v.volume); }
      for (const [k, p] of this.players()) this.out(k, Math.min(this.saved[k] ?? 1, this.LEVEL));
      if (this.saved.video != null) this.out('video', Math.min(this.saved.video, this.LEVEL));
    } else if (this.saved) {
      const sv = this.saved; this.saved = null;
      for (const [k, p] of this.players()) if (sv[k] != null && isFinite(sv[k])) this.out(k, sv[k]);
      if (sv.video != null && isFinite(sv.video)) this.out('video', sv.video);
    }
  },
  // smooth ramp for local media elements; cancels any in-flight ramp for that target
  rampEl(k, el, to) {
    if (!el) return;
    cancelAnimationFrame(this._raf[k]); this._raf[k] = 0;
    const from = el.volume;
    if (Math.abs(from - to) < 0.001 || typeof requestAnimationFrame !== 'function') { el.volume = to; this._cur[k] = null; return; }
    const t0 = performance.now(), self = this;
    const step = now => {
      const f = Math.min(1, (now - t0) / self.RAMP), e = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      try { el.volume = Math.max(0, Math.min(1, from + (to - from) * e)); } catch (x) {}
      self._cur[k] = el.volume;
      if (f < 1) self._raf[k] = requestAnimationFrame(step); else { self._raf[k] = 0; self._cur[k] = null; }
    };
    this._raf[k] = requestAnimationFrame(step);
  },
  rampSdk(to) {
    const k = 'spotify', pl = Sp.sdk && Sp.sdk.player; if (!pl) return;
    cancelAnimationFrame(this._raf[k]); this._raf[k] = 0;
    const self = this;
    pl.getVolume().then(from => {
      const t0 = performance.now();
      const step = now => {
        const f = Math.min(1, (now - t0) / self.RAMP), e = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
        pl.setVolume(Math.max(0, Math.min(1, from + (to - from) * e))).catch(() => {});
        if (f < 1) self._raf[k] = requestAnimationFrame(step); else self._raf[k] = 0;
      };
      self._raf[k] = requestAnimationFrame(step);
    }).catch(() => { pl.setVolume(to).catch(() => {}); });
  },
  // set the audible volume without touching the user's saved preference (hubVol / hubSpVol / hubVidVol)
  out(k, v) {
    v = Math.max(0, Math.min(1, +v));
    try {
      if (k === 'plex') { this.rampEl(k, P.a, v); return; }
      if (k === 'video') { this.rampEl(k, this.vid(), v); return; }
      if (k === 'ha') {  // v=82: never call Home Assistant when it isn't linked (it answered 409 and toasted)
        if (!Ha.status || !Ha.status.linked) return;
        if (Ha.st) Ha.st.volume = v;
        clearTimeout(this._haT);
        this._haT = setTimeout(() => { Ha.c('volume', v); }, 300);
        return;
      }
      if (k === 'spotify') {
        if (Sp.local && Sp.local() && Sp.sdk && Sp.sdk.player) { this.rampSdk(v); return; }
        if (Sp.mock) return;
        if (!Sp.status?.connected) return;
        clearTimeout(this._spT);
        this._spT = setTimeout(() => { PUT('/api/spotify/player/volume?percent=' + Math.round(v * 100) + (Sp.device?.id ? '&device_id=' + encodeURIComponent(Sp.device.id) : '')).catch(() => {}); Sp._volAt = Date.now(); }, 300);
      }
    } catch (e) {}
  },
  // user moved the volume slider while ducked: remember it as the restore target, stay ducked unless set below 5%
  userSet(src, v) {
    if (!this.active() || !this.saved) return false;
    this.saved[src] = Math.max(0, Math.min(1, +v));
    this.out(src, Math.min(this.saved[src], this.LEVEL));
    return true;
  },
  shown(src, actual) { return this.active() && this.saved && this.saved[src] != null ? this.saved[src] : actual; },
};
window.CamDuck = CamDuck;
// keep the slider showing the user's chosen volume while ducked
(() => {
  const wrap = (obj, src) => {
    const ov = obj.volume, os = obj.setVolume;
    obj.volume = function () { return CamDuck.shown(src, ov.apply(this, arguments)); };
    obj.setVolume = function (v) {
      const r = os.apply(this, arguments);  // persist the user's choice normally
      if (CamDuck.active()) { CamDuck.userSet(src, v); }
      return r;
    };
  };
  wrap(P, 'plex');
  if (typeof Ha !== 'undefined') wrap(Ha, 'ha');
  if (typeof Sp !== 'undefined') {
    wrap(Sp, 'spotify');
    const vs = Sp.volSync;
    if (vs) Sp.volSync = function () { if (CamDuck.active()) return; return vs.apply(this, arguments); };
  }
})();
// a new song / resumed playback while a camera has sound stays ducked
P.a.addEventListener('play', () => { if (CamDuck.active()) CamDuck.apply(); });
P.a.addEventListener('loadeddata', () => { if (CamDuck.active()) CamDuck.apply(); });
