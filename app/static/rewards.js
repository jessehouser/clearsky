'use strict';
/* Weekly rewards UI (v=35). Globals from app.js: $, $$, esc, GET/POST/PUT/DEL, S, modal, toast, fail, avatar, fmtPts, go, Fanfare, FX, Night. */
const RWP = {
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8C9.5 8 8 7 8 5.5S9.5 3 12 8zM12 8c2.5 0 4-1 4-2.5S14.5 3 12 8z"/>',
  cupcake: '<path d="M5 12h14l-1.8 8H6.8L5 12z"/><path d="M6 12a6 6 0 0112 0M12 4V3"/>',
  icecream: '<path d="M8 11l4 10 4-10"/><path d="M7.5 11a4.5 4.5 0 119 0z"/>',
  pizza: '<path d="M12 21L3.5 6c5-3 12-3 17 0L12 21z"/><circle cx="10" cy="9" r="1"/><circle cx="14" cy="11" r="1"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.3l1.1-6.2L3 9.7l6.2-.9L12 3z"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 01-10 0V4zM7 6H4v1.5A3.5 3.5 0 007.5 11M17 6h3v1.5A3.5 3.5 0 0116.5 11M12 14v4M8.5 21h7M9.5 18h5"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.2 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"/>',
  gamepad: '<rect x="3" y="8" width="18" height="10" rx="5"/><path d="M8 11v4M6 13h4M16 12h.01M18 14h.01"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  movie: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M10 9.5v5l4.5-2.5-4.5-2.5z"/>',
  music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 016.5 3H20v16H6.5A2.5 2.5 0 004 21.5v-16z"/><path d="M4 19h16"/>',
  bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-8h5l3 8M10 8l2 8M9 6h3"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.5 5.5c4 3 9 3 13 0M5.5 18.5c4-3 9-3 13 0"/>',
  tree: '<path d="M12 21v-5M12 3l6 8h-3l4 6H5l4-6H6l6-8z"/>',
  car: '<path d="M4 16v-4l2-5h12l2 5v4M4 16h16M4 16v2M20 16v2"/><circle cx="8" cy="16" r="1"/><circle cx="16" cy="16" r="1"/>',
  plane: '<path d="M21 3L3 11l7 3 3 7 8-18zM10 14L21 3"/>',
  ticket: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2C14 8.4 13.2 8 12 8c-1.5 0-2.5.8-2.5 1.8 0 2.6 5 1.2 5 3.9 0 1-1 1.8-2.5 1.8-1.3 0-2.2-.5-2.7-1.3M12 6.5V8M12 16v1.5"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/>',
  moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
  skip: '<path d="M4 6l8 6-8 6V6zM12 6l8 6-8 6V6z"/>',
  sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/>',
  paint: '<path d="M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2-.6-1.2.3-2.5 1.7-2.5H17a4 4 0 004-4c0-5-4-9.5-9-9.5z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7" r="1"/><circle cx="16" cy="10" r="1"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4V8z"/><circle cx="12" cy="13" r="3.5"/>',
  home: '<path d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  paw: '<circle cx="7" cy="10" r="1.8"/><circle cx="11" cy="6.5" r="1.8"/><circle cx="16" cy="7.5" r="1.8"/><circle cx="19" cy="12" r="1.6"/><path d="M12 12c-3 0-6 3-5 6 .8 2 3 2 5 1 2 1 4.2 1 5-1 1-3-2-6-5-6z"/>',
  key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l9-8M16 6l3 3M14 8l2 2"/>',
};
const rwIc = (k, col, sz) => RWP[k] ? `<svg class="rwic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="${col ? 'color:' + esc(col) + ';' : ''}${sz ? 'width:' + sz + 'px;height:' + sz + 'px' : ''}">${RWP[k]}</svg>` : `<span class="rwemo" style="${sz ? 'font-size:' + Math.round(sz * .8) + 'px' : ''}">${esc(k || '')}</span>`;
const RW_COLORS = ['#ff8fb1', '#ff7a90', '#ffb36b', '#ffc857', '#f2d36b', '#8fd36b', '#7be0a6', '#5ec8ff', '#7c9cff', '#9aa4ff', '#c39bff', '#e0e4ff'];
const RW_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const rwAgo = sec => { sec = Math.max(0, Math.floor(sec)); const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; };
const rwDate = iso => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

const Rewards = {
  sub: sessionStorage.getItem('hubRwSub') || 'board', st: null, stAt: 0, enabled: true, cat: null, showArch: false, timer: null, poll: null,
  seen() { try { return new Set(JSON.parse(localStorage.getItem('rwSeen') || '[]')); } catch (e) { return new Set(); } },
  markSeen(ids) { const s = Rewards.seen(); ids.forEach(i => s.add(i)); localStorage.setItem('rwSeen', JSON.stringify([...s].slice(-200))); },
  async loadState() { try { Rewards.st = await GET('/api/rewards/state'); Rewards.stAt = Date.now(); Rewards.enabled = Rewards.st.enabled !== false; } catch (e) {} },
  waiting() { return Rewards.enabled && Rewards.st ? (Rewards.st.pending || []).length : 0; },
  count() { return Rewards.enabled && Rewards.st ? (Rewards.st.pending || []).length + (Rewards.st.owed || 0) : 0; },
  btnHtml() {
    if (!Rewards.enabled) return '';
    const w = Rewards.waiting(), n = Rewards.count(), rem = w && Rewards.st.cfg.reminder_banner !== false;
    return `<button class="btn rwbtn ${rem ? 'gold' : ''}" data-action="rewards" aria-label="Rewards">${rwIc('trophy')}<span>${rem ? 'Pick your reward!' : 'Rewards'}</span>${n && !rem ? `<i class="dotbadge">${n}</i>` : ''}</button>`;
  },
  syncBtn() { const h = $('#rwBtnHost'); if (h) h.innerHTML = Rewards.btnHtml(); },
  watch() { const tick = async () => { if (window.Tabs && !Tabs.on('chores')) return; await Rewards.loadState(); Rewards.syncBtn(); Rewards.announce(); }; tick(); Rewards.poll = setInterval(tick, 30000); },
  fanfare() { const mode = (S.settings && S.settings.chore_celebration) || 'subtle'; if (mode !== 'full') return; try { Fanfare.burst(true, null); Fanfare.chime(true); FX.run({ tier: 'all', el: null, pts: 0, mem: null }); } catch (e) {} },
  announce() {
    if (!Rewards.ready || !Rewards.enabled || !Rewards.st || $('#modalRoot').children.length) return;
    const seen = Rewards.seen(), fresh = (Rewards.st.pending || []).filter(p => !seen.has(p.id)); if (!fresh.length) return;
    Rewards.markSeen(fresh.map(p => p.id));
    try { if (!$('#dim').classList.contains('hidden')) Night.wake(); } catch (e) {}
    const names = fresh.map(p => p.member ? p.member.name : '?').filter((v, i, a) => a.indexOf(v) === i).join(' & ');
    const wk = Rewards.st.pending[0];
    const m = modal(`<div class="rwwin"><div class="rwtrophy">${rwIc('trophy')}</div><h2>${esc(names)} won the week!</h2><div class="muted" style="font-size:1.1875rem;margin-bottom:1rem">Most points last week. Time to pick a reward.</div>
      <div class="rwwinners">${fresh.map(p => `<div class="rwwrow">${avatar(p.member, 56)}<b>${esc(p.member ? p.member.name : '')}</b><div class="grow"></div><button class="btn primary" data-wpick="${p.id}">Pick your reward</button></div>`).join('')}</div></div>
      <div class="mfoot"><div class="grow"></div><button class="btn" data-close>Later</button></div>`);
    $$('[data-wpick]', m).forEach(b => b.onclick = () => { m.close(); const c = fresh.find(x => x.id === +b.dataset.wpick); setTimeout(() => Rewards.pick(c), 200); });
    if (Rewards.st.cfg.announce_fanfare !== false) Rewards.fanfare();
  },
  /* ---------- screen ---------- */
  setSub(v) { Rewards.sub = v; sessionStorage.setItem('hubRwSub', v); Rewards.paint(); },
  async render() {
    if (Rewards.timer) clearInterval(Rewards.timer);
    $('#main').innerHTML = `<section class="view rwview"><div class="toolbar"><button class="btn" data-rw="back">← Chores</button><h1>Rewards</h1>
      <div class="seg" id="rwSub"><button data-rs="board">Leaderboard</button><button data-rs="catalog">Rewards</button><button data-rs="history">History</button><button data-rs="settings">Settings</button></div></div>
      <div class="panel glass"><div class="scroll" style="flex:1" id="rwBody"></div></div></section>`;
    $$('#rwSub [data-rs]').forEach(b => b.onclick = () => Rewards.setSub(b.dataset.rs));
    $('[data-rw=back]').onclick = () => go('chores');
    S.cleanup = () => { clearInterval(Rewards.timer); Rewards.timer = null; };
    await Rewards.loadState(); Rewards.paint();
    Rewards.timer = setInterval(() => { if (S.tab === 'rewards' && Rewards.sub === 'board' && !$('#modalRoot').children.length) Rewards.loadState().then(() => Rewards.paint()); }, 30000);
  },
  async paint() {
    if (S.tab !== 'rewards' || !$('#rwBody')) return;
    $$('#rwSub [data-rs]').forEach(b => b.classList.toggle('on', b.dataset.rs === Rewards.sub));
    if (!Rewards.enabled && Rewards.sub !== 'settings') { $('#rwBody').innerHTML = `<div class="empty">Rewards are turned off.<br><br><button class="btn primary" data-rs2="settings">Open rewards settings</button></div>`; $('[data-rs2]').onclick = () => Rewards.setSub('settings'); return; }
    const f = { board: Rewards.board, catalog: Rewards.catalog, history: Rewards.history, settings: Rewards.settingsView }[Rewards.sub] || Rewards.board;
    try { await f.call(Rewards); } catch (e) { $('#rwBody').innerHTML = `<div class="empty">⚠️ ${esc(e.message || e)}</div>`; }
  },
  /* ---------- leaderboard ---------- */
  async board() {
    const st = Rewards.st; if (!st || !st.week) return;
    const owed = await GET('/api/rewards/owed'), rows = st.leaderboard, max = Math.max(1, ...rows.map(r => r.points)), mp = st.week.min_points;
    const rem = st.week.remaining_s - (Date.now() - Rewards.stAt) / 1000;
    const lead = rows.length && rows[0].points >= Math.max(mp, .0001) ? rows.filter(r => r.points === rows[0].points).map(r => r.member_id) : [];
    if (S.tab !== 'rewards' || Rewards.sub !== 'board') return;
    $('#rwBody').innerHTML = `<div class="rwhead"><div><div class="rwh1">This week</div><div class="muted rwclose" id="rwClose">Closes ${esc(st.week.closes_label)} · ${rwAgo(rem)}</div></div><div class="grow"></div><button class="btn" data-rw="closenow">Close week now</button></div>
      <div class="rwboard">${rows.map(r => { const m = S.members.find(x => x.id === r.member_id) || { id: r.member_id, name: r.name, color: r.color, emoji: r.emoji };
        return `<div class="rwrow ${lead.includes(r.member_id) ? 'lead' : ''}"><div class="rwrank">${lead.includes(r.member_id) ? rwIc('crown') : r.rank}</div>${avatar(m, 56)}<div class="rwmid"><div class="rwname">${esc(r.name)}</div><div class="rwbar"><i style="width:${r.points / max * 100}%;background:${esc(r.color || '#9aa4ff')}"></i></div><div class="muted" style="font-size:.9375rem">${r.done} chore${r.done === 1 ? '' : 's'}</div></div><div class="rwpts">${fmtPts(r.points)}<small>pts</small></div></div>`; }).join('')}</div>
      <div class="muted rwnote">The most points when the week closes wins a reward. ${mp > 0 ? `Minimum ${fmtPts(mp)} pt to qualify.` : ''} Missed chores never count against anyone.</div>
      ${owed.length ? `<div class="group-h">Rewards waiting</div><div class="rwwait">${owed.map(Rewards.claimRow).join('')}</div>` : ''}`;
    $('[data-rw=closenow]').onclick = Rewards.closeNow; Rewards.bindClaims();
  },
  claimRow(c) {
    const m = c.member || {};
    const st = c.status === 'entitled' ? `<span class="rwpill gold">Choose a reward</span>` : c.status === 'owed' ? `<span class="rwpill">Owed</span>` : `<span class="rwpill ok">Delivered ${c.delivered_at ? esc(rwDate(c.delivered_at + 'T12:00')) : ''}</span>`;
    const title = c.status === 'entitled' ? 'Hasn’t picked yet' : esc(c.title_snapshot) + (c.detail ? ' · <span class="rwdet">' + esc(c.detail) + '</span>' : '') + (c.custom ? ' <span class="muted">(custom)</span>' : '');
    const acts = c.status === 'entitled' ? `<button class="btn primary" data-cpick="${c.id}">Pick your reward</button>` : c.status === 'owed' ? `<button class="btn" data-cpick="${c.id}">Change</button><button class="btn primary" data-cdel="${c.id}">Mark delivered</button>` : `<button class="btn" data-cundo="${c.id}">Undo delivered</button>`;
    return `<div class="rwclaim" data-claim='${esc(JSON.stringify({ id: c.id, member: c.member, status: c.status, reward_id: c.reward_id, detail: c.detail, custom: c.custom, title: c.title_snapshot }))}'>${avatar(m, 48)}<div class="rwcl"><div><b>${esc(m.name || '')}</b> ${st}</div><div class="rwtitle">${title}</div></div><div class="rwacts">${acts}</div></div>`;
  },
  bindClaims() {
    const get = el => JSON.parse(el.closest('.rwclaim').dataset.claim);
    $$('[data-cpick]').forEach(b => b.onclick = () => Rewards.pick(get(b)));
    $$('[data-cdel]').forEach(b => b.onclick = () => Rewards.deliver(+b.dataset.cdel));
    $$('[data-cundo]').forEach(b => b.onclick = async () => { try { await POST(`/api/rewards/claims/${b.dataset.cundo}/undeliver`); } catch (e) { return fail(e); } await Rewards.refresh(); });
  },
  async refresh() { await Rewards.loadState(); Rewards.syncBtn(); Rewards.paint(); },
  closeNow() {
    const m = modal(`<h2>Close the week now?</h2><div class="mbody"><p style="font-size:1.1875rem;line-height:1.5">Standings freeze right now, the winner is announced, and a new week starts immediately. Use this when dinner happens early. It can’t be undone.</p></div><div class="mfoot"><div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="cnGo">Close week &amp; announce</button></div>`);
    $('#cnGo', m).onclick = async () => { try { await POST('/api/rewards/close-now', { confirm: true }); } catch (e) { return fail(e); } m.close(); await Rewards.refresh(); Rewards.announce(); };
  },
  async deliver(id) {
    const m = modal(`<h2>Mark delivered</h2><div class="mbody"><div class="field"><label>Delivered on</label><input class="inp" type="date" id="dvD" value="${ymd(new Date())}"></div></div><div class="mfoot"><div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="dvGo">Delivered</button></div>`);
    $('#dvGo', m).onclick = async () => { try { await POST(`/api/rewards/claims/${id}/deliver`, { date: $('#dvD', m).value }); } catch (e) { return fail(e); } m.close(); toast('Marked delivered'); await Rewards.refresh(); };
  },
  /* ---------- pick a reward ---------- */
  async pick(c) {
    let o; try { o = await GET('/api/rewards/claims/options/' + c.id); } catch (e) { return fail(e); }
    const name = c.member ? c.member.name : o.claim.member.name, cur = c.status === 'owed' ? c : null;
    const m = modal(`<h2>${esc(name)}, pick your reward</h2><div class="mbody" id="pkBody"><div class="rwgrid">${o.rewards.map(r => `<button class="rwtile ${r.blocked ? 'blocked' : ''} ${cur && cur.reward_id === r.id ? 'on' : ''}" data-rid="${r.id}" ${r.blocked ? 'disabled' : ''}>${Rewards.thumb(r)}<div class="rwtt"><b>${esc(r.title)}</b>${r.description ? `<span>${esc(r.description)}</span>` : ''}${r.blocked ? `<em>${esc(r.blocked)}</em>` : ''}</div></button>`).join('')}</div>${o.rewards.length ? '' : '<div class="empty">No rewards to choose from yet.</div>'}
      ${o.allow_custom ? `<div class="rwcathead">${rwIc('sparkles', '#e0e4ff', 26)}<span>Something else</span></div><div class="row" style="align-items:center"><input class="inp" data-ownenter id="pkCustom" maxlength="120" placeholder="Type your own reward…" value="${cur && cur.custom ? esc(cur.title) : ''}"><button class="btn primary" id="pkGo" style="flex:none">Pick this</button></div>` : ''}</div>
      <div class="mfoot"><div class="grow"></div><button class="btn" data-close>Cancel</button></div>`, { wide: true });
    $$('.rwtile:not(.blocked)', m).forEach(t => t.onclick = () => { const r = o.rewards.find(x => x.id === +t.dataset.rid); m.close(); setTimeout(() => Rewards.detailSheet(c, r, cur && cur.reward_id === r.id ? cur.detail : ''), 150); });
    const ci = $('#pkCustom', m); if (ci) { const go = async () => { const v = ci.value.trim(); if (!v) return toast('Type a reward first'); try { await POST(`/api/rewards/claims/${c.id}/pick`, { custom_title: v }); } catch (e) { return fail(e); } m.close(); toast('Reward picked. It’s on the list!'); await Rewards.refresh(); }; $('#pkGo', m).onclick = go; ci.onkeydown = e => { if (e.key === 'Enter') go(); }; }
  },
  thumb(r) { return `<div class="rwthumb" style="${r.image_url ? `background-image:url(${r.image_url})` : 'background:#9aa4ff33;color:#9aa4ff'}">${r.image_url ? '' : rwIc('gift', '#9aa4ff', 34)}</div>`; },
  detailSheet(c, r, val) {
    const req = !!r.detail_required, prompt = r.detail_prompt || 'Anything to add? (optional)';
    const m = modal(`<div class="rwsheet"><div class="rwsh"><h2>${esc(r.title)}</h2><div class="grow"></div><button class="btn" id="dtBack">← Back</button><button class="btn" data-close>Cancel</button></div>
      <label class="rwshl">${esc(prompt)}${req ? ' <span class="muted" style="font-weight:400">· required</span>' : ''}</label>
      <div class="rwshrow"><input class="inp rwdetin" data-ownenter id="dtIn" maxlength="200" autocomplete="off" value="${esc(val || '')}" placeholder="${esc(r.detail_prompt ? 'Type here…' : 'e.g. a note for whoever delivers it')}"><button class="btn primary" id="dtGo" ${req && !(val || '').trim() ? 'disabled' : ''}>Confirm</button></div></div>`);
    const inp = $('#dtIn', m), go = $('#dtGo', m);
    inp.oninput = () => { go.disabled = req && !inp.value.trim(); };
    $('#dtBack', m).onclick = () => { m.close(); setTimeout(() => Rewards.pick(c), 150); };
    const send = async () => { if (go.disabled) return; try { await POST(`/api/rewards/claims/${c.id}/pick`, { reward_id: r.id, detail: inp.value.trim() }); } catch (e) { return fail(e); } m.close(); toast('Reward picked. It’s on the list!'); await Rewards.refresh(); };
    go.onclick = send; inp.onkeydown = e => { if (e.key === 'Enter') send(); };
    setTimeout(() => { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }, 200);
  },
  /* ---------- catalog ---------- */
  async catalog() {
    Rewards.cat = await GET('/api/rewards/catalog?all=1'); const C = Rewards.cat, arch = Rewards.showArch, ro = Rewards.reorder;
    if (S.tab !== 'rewards' || Rewards.sub !== 'catalog') return;
    const rs = C.rewards.filter(r => arch || r.active);
    const tile = (r, i) => { const inner = `${Rewards.thumb(r)}<div class="rwtt"><b>${esc(r.title)}</b>${r.description ? `<span>${esc(r.description)}</span>` : ''}<span class="rwmeta">${r.detail_prompt ? `<i>asks: ${esc(r.detail_prompt)}</i>` : ''}${r.eligible.length ? r.eligible.map(id => { const mm = C.members.find(x => x.id === id); return mm ? avatar(mm, 22) : ''; }).join('') : ''}${r.cooldown_weeks > 1 ? `<i>1 per ${r.cooldown_weeks} wks</i>` : ''}${r.active ? '' : '<i>archived</i>'}</span></div>`;
      return ro ? `<div class="rwtile ${r.active ? '' : 'dim'}">${inner}<div class="rwarrows"><button class="btn sq" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button class="btn sq" data-dn="${i}" ${i === rs.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button></div></div>` : `<button class="rwtile ${r.active ? '' : 'dim'}" data-redit="${r.id}">${inner}</button>`; };
    $('#rwBody').innerHTML = `<div class="rwtools"><button class="btn primary" data-rw="newr">${I.plus} Reward</button><button class="fchip ${ro ? 'on' : ''}" data-rw="ro">Reorder</button><div class="grow"></div><button class="fchip ${arch ? 'on' : ''}" data-rw="arch">Show archived</button></div>
      <div class="rwgrid">${rs.map(tile).join('') || '<div class="empty">No rewards yet. Tap Reward to add one.</div>'}</div>`;
    $('[data-rw=newr]').onclick = () => Rewards.editReward(null);
    $('[data-rw=ro]').onclick = () => { Rewards.reorder = !Rewards.reorder; Rewards.paint(); };
    $('[data-rw=arch]').onclick = () => { Rewards.showArch = !Rewards.showArch; Rewards.paint(); };
    $$('[data-redit]').forEach(b => b.onclick = () => Rewards.editReward(C.rewards.find(r => r.id === +b.dataset.redit)));
    const mv = async (i, d) => { const ids = rs.map(r => r.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; try { await PUT('/api/rewards/items/reorder', { ids }); } catch (e) { return fail(e); } Rewards.paint(); };
    $$('[data-up]').forEach(b => b.onclick = () => mv(+b.dataset.up, -1)); $$('[data-dn]').forEach(b => b.onclick = () => mv(+b.dataset.dn, 1));
  },
  editReward(r) {
    const C = Rewards.cat, isNew = !r; r = r || { title: '', description: '', detail_prompt: '', detail_required: 0, eligible: [], cooldown_weeks: 0, active: 1, image_url: '' };
    const st = { detail_required: r.detail_required ? 1 : 0, eligible: [...r.eligible], cooldown_weeks: r.cooldown_weeks, active: r.active ? 1 : 0, file: null, rmimg: false };
    const cd = [0, 2, 3, 4, 6, 8];
    const m = modal(`<h2>${isNew ? 'New reward' : 'Edit reward'}</h2><div class="mbody">
      <div class="field"><label>Reward</label><input class="inp" id="rwT" maxlength="80" value="${esc(r.title)}" placeholder="e.g. Pick the movie for movie night"></div>
      <div class="field"><label>Details (optional)</label><input class="inp" id="rwD" maxlength="300" value="${esc(r.description)}"></div>
      <div class="field"><label>Detail prompt <span class="muted" style="font-weight:400">· optional, asked when it is picked</span></label><input class="inp" id="rwP" maxlength="80" value="${esc(r.detail_prompt || '')}" placeholder="e.g. Which movie?"></div>
      <div class="field"><label>Detail required</label><div class="seg" id="rwQ"><button class="${!st.detail_required ? 'on' : ''}" data-q="0">Optional</button><button class="${st.detail_required ? 'on' : ''}" data-q="1">Required</button></div></div>
      <div class="field"><label>Who can pick it <span class="muted" style="font-weight:400">· none selected = everyone</span></label><div class="pick" id="rwE">${C.members.map(mm => `<button class="fchip ${st.eligible.includes(mm.id) ? 'on' : ''}" data-m="${mm.id}">${avatar(mm, 30)} ${esc(mm.name)}</button>`).join('')}</div></div>
      <div class="row"><div class="field"><label>Cooldown (once per…)</label><div class="seg" id="rwCd">${cd.map(n => `<button class="${st.cooldown_weeks === n ? 'on' : ''}" data-n="${n}">${n ? n + ' wks' : 'Off'}</button>`).join('')}</div></div>
      <div class="field"><label>Status</label><div class="seg" id="rwA"><button class="${st.active ? 'on' : ''}" data-a="1">Active</button><button class="${!st.active ? 'on' : ''}" data-a="0">Archived</button></div></div></div>
      <div class="field"><label>Picture (optional)</label><div class="rwimgrow"><div class="rwthumb big" id="rwPrev" style="${r.image_url ? `background-image:url(${r.image_url})` : ''}">${r.image_url ? '' : rwIc('camera', '#9aa4ff', 34)}</div><button class="btn" id="rwPick">Choose picture</button><button class="btn" id="rwRm">Remove</button><input type="file" id="rwF" accept="image/*" class="hidden"></div></div></div>
      <div class="mfoot">${isNew ? '' : '<button class="btn danger" id="rwDel">Delete</button>'}<div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn primary" id="rwSave">Save</button></div>`, { wide: true });
    const one = (sel, attr, key, conv) => $$(sel + ' [data-' + attr + ']', m).forEach(b => b.onclick = () => { $$(sel + ' [data-' + attr + ']', m).forEach(x => x.classList.toggle('on', x === b)); st[key] = conv(b.dataset[attr]); });
    one('#rwQ', 'q', 'detail_required', Number); one('#rwCd', 'n', 'cooldown_weeks', Number); one('#rwA', 'a', 'active', Number);
    $$('#rwE [data-m]', m).forEach(b => b.onclick = () => { const id = +b.dataset.m; st.eligible = st.eligible.includes(id) ? st.eligible.filter(x => x !== id) : [...st.eligible, id]; b.classList.toggle('on'); });
    $('#rwPick', m).onclick = () => $('#rwF', m).click();
    $('#rwF', m).onchange = e => { const f = e.target.files[0]; if (!f) return; st.file = f; st.rmimg = false; const u = URL.createObjectURL(f); $('#rwPrev', m).style.backgroundImage = `url(${u})`; $('#rwPrev', m).innerHTML = ''; };
    $('#rwRm', m).onclick = () => { st.file = null; st.rmimg = true; $('#rwPrev', m).style.backgroundImage = ''; $('#rwPrev', m).innerHTML = rwIc('camera', '#9aa4ff', 34); };
    $('#rwSave', m).onclick = async () => {
      const b = { title: $('#rwT', m).value.trim(), description: $('#rwD', m).value.trim(), detail_prompt: $('#rwP', m).value.trim(), detail_required: st.detail_required, eligible: st.eligible, cooldown_weeks: st.cooldown_weeks, active: st.active };
      if (!b.title) return toast('Name the reward');
      try {
        const id = isNew ? (await POST('/api/rewards/items', b)).id : (await PUT('/api/rewards/items/' + r.id, b), r.id);
        if (st.file) { const fd = new FormData(); fd.append('file', st.file); const res = await fetch(`/api/rewards/items/${id}/image`, { method: 'POST', body: fd }); if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Picture upload failed'); }
        else if (st.rmimg && !isNew) await DEL(`/api/rewards/items/${id}/image`);
      } catch (e) { return fail(e); }
      m.close(); Rewards.paint();
    };
    if (!isNew) $('#rwDel', m).onclick = async () => { if (!(await uiConfirm('Delete this reward? Past picks keep their name in History.', { title: 'Delete reward', okLabel: 'Delete', danger: true }))) return; try { await DEL('/api/rewards/items/' + r.id); } catch (e) { return fail(e); } m.close(); Rewards.paint(); };
    if (isNew) setTimeout(() => $('#rwT', m).focus(), 150);
  },
  /* ---------- history ---------- */
  async history() {
    const W = await GET('/api/rewards/weeks?limit=52'); if (S.tab !== 'rewards' || Rewards.sub !== 'history') return;
    $('#rwBody').innerHTML = W.length ? W.map(w => { const win = w.winners;
      return `<div class="rwweek"><div class="rwwh"><b>${esc(rwDate(w.start_ts))} – ${esc(rwDate(w.end_ts))}</b><span class="muted">closed ${esc(new Date(w.end_ts).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}${w.closed_by === 'manual' ? ' · closed early' : ''}</span></div>
        <div class="rwst">${w.standings.map(s => { const m = S.members.find(x => x.id === s.member_id) || { name: s.name, color: s.color, emoji: s.emoji }; return `<span class="rwchip ${win.includes(s.member_id) ? 'win' : ''}">${win.includes(s.member_id) ? rwIc('trophy') : ''}${avatar(m, 26)}<b>${esc(s.name)}</b> ${fmtPts(s.points)}</span>`; }).join('')}</div>
        ${win.length ? `<div class="rwwait">${w.claims.map(Rewards.claimRow).join('')}</div>` : `<div class="muted" style="padding:.375rem .25rem">No winner this week${w.standings.every(s => s.points < w.min_points) ? ` (nobody reached ${fmtPts(w.min_points)} pt)` : ' (tie rule)'}.</div>`}</div>`; }).join('') : `<div class="empty">No weeks closed yet.${Rewards.st && Rewards.st.week ? `<br>The first week closes ${esc(Rewards.st.week.closes_label)}.` : ''}</div>`;
    Rewards.bindClaims();
  },
  /* ---------- settings (used on the Rewards screen AND in main Settings) ---------- */
  async settingsView() { $('#rwBody').innerHTML = '<div class="rwsetbox" id="rwSetHost2"></div>'; await Rewards.mountSettings($('#rwSetHost2')); },
  async mountSettings(host) {
    const R = await GET('/api/rewards/settings'), c = R.cfg; Rewards.cfg = c;
    const seg = (key, opts) => `<div class="seg" data-rk="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(c[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const tf = [['12:00', '12:00 PM'], ['15:00', '3:00 PM'], ['17:00', '5:00 PM'], ['18:00', '6:00 PM'], ['19:00', '7:00 PM']];
    host.innerHTML = `<div class="field"><label>Rewards</label>${seg('enabled', [[true, 'Enabled'], [false, 'Off']])}<div class="muted rwnote2">${c.enabled ? 'Weekly winners pick a reward.' : 'Rewards are hidden and nothing closes. Your categories, rewards and history are kept.'}</div></div>
      <div class="rwsetopts ${c.enabled ? '' : 'dim'}">
      <div class="field"><label>Week closes on</label><div class="pick" id="rkDay">${RW_DAYS.map((d, i) => `<button class="fchip ${c.close_day === i ? 'on' : ''}" data-d="${i}" style="min-width:4.75rem;justify-content:center">${d}</button>`).join('')}</div></div>
      <div class="field"><label>…at (${esc(R.tz)})</label><div class="row" style="align-items:center;flex-wrap:wrap"><input class="inp" type="time" id="rkTime" value="${esc(c.close_time)}" style="max-width:13.125rem">${tf.map(([v, l]) => `<button class="fchip ${c.close_time === v ? 'on' : ''}" data-t="${v}">${l}</button>`).join('')}</div>
        <div class="muted rwnote2" id="rkNext"></div></div>
      <div class="field"><label>If there’s a tie</label>${seg('tie_rule', [['all', 'All tied winners pick'], ['most_done', 'Most chores done'], ['none', 'Nobody wins']])}</div>
      <div class="field"><label>Minimum points to qualify</label><div class="stepper"><button class="btn sq" data-mp="-1" aria-label="Less">−</button><b id="rkMp">${fmtPts(c.min_points)}</b><button class="btn sq" data-mp="1" aria-label="More">+</button></div></div>
      <div class="row"><div class="field"><label>Winner fanfare at close</label>${seg('announce_fanfare', [[true, 'On'], [false, 'Off']])}</div><div class="field"><label>“Pick your reward” reminder</label>${seg('reminder_banner', [[true, 'On'], [false, 'Off']])}</div></div>
      <div class="row"><div class="field"><label>Enforce reward cooldowns</label>${seg('cooldown_enforce', [[true, 'On'], [false, 'Off']])}</div><div class="field"><label>Allow custom free-text rewards</label>${seg('allow_custom', [[true, 'Yes'], [false, 'No']])}</div></div>
      <div class="muted rwnote2">Changing the close day or time applies to the open week: it closes at the next matching moment from now. Weeks already closed are never changed, and the next week starts exactly when this one closes. Turning rewards off and on again starts fresh from that moment (no winners for the time it was off).</div></div>`;
    host.insertAdjacentHTML('beforeend', `<div class="field rwdanger"><label>History</label><button class="btn danger" id="rkClear">Clear history…</button><div class="muted rwnote2">Deletes all closed weeks, standings and reward picks (including any still owed). Keeps your rewards list, these settings and the current week. Chore points history is not touched.</div></div>`);
    $('#rkClear', host).onclick = Rewards.clearHistory;
    const save = async body => { try { const st = await PUT('/api/rewards/settings', body); Rewards.st = st; Rewards.stAt = Date.now(); Rewards.enabled = st.enabled !== false; Rewards.syncBtn(); } catch (e) { fail(e); } await Rewards.mountSettings(host); };
    $$('[data-rk]', host).forEach(sg => $$('button', sg).forEach(b => b.onclick = () => { const k = sg.dataset.rk; let v = b.dataset.v; v = v === 'true' ? true : v === 'false' ? false : v; save({ [k]: v }); }));
    $$('#rkDay [data-d]', host).forEach(b => b.onclick = () => save({ close_day: +b.dataset.d }));
    $$('[data-t]', host).forEach(b => b.onclick = () => save({ close_time: b.dataset.t }));
    $('#rkTime', host).onchange = e => { if (/^\d\d:\d\d$/.test(e.target.value)) save({ close_time: e.target.value }); };
    $$('[data-mp]', host).forEach(b => b.onclick = () => save({ min_points: Math.max(0, (+c.min_points || 0) + (+b.dataset.mp) * .5) }));
    if (c.enabled) { Rewards.loadState().then(() => { const n = $('#rkNext', host); if (n && Rewards.st && Rewards.st.week) n.textContent = `Next close: ${Rewards.st.week.closes_label} (${rwAgo(Rewards.st.week.remaining_s)} from now)`; }); }
  },
  async clearHistory() {
    let n; try { n = await GET('/api/rewards/history-counts'); } catch (e) { return fail(e); }
    const what = `<ul class="rwlist"><li><b>${n.weeks}</b> closed week${n.weeks === 1 ? '' : 's'} with their standings and winners</li><li><b>${n.claims}</b> reward pick${n.claims === 1 ? '' : 's'}, including <b>${n.owed}</b> still owed or not yet chosen</li></ul>`;
    const m1 = modal(`<h2>Clear rewards history?</h2><div class="mbody"><p style="font-size:1.1875rem;margin-top:0">This permanently deletes:</p>${what}<p class="rwnote2" style="font-size:1.0625rem"><b>Rewards that are owed will be lost</b>, so mark them delivered first if you still want a record.</p><p class="rwnote2" style="font-size:1.0625rem">Kept: your rewards list, rewards settings, the current week, and all chore points and chore history. A backup of the database is saved automatically first.</p></div>
      <div class="mfoot"><div class="grow"></div><button class="btn" data-close>Cancel</button><button class="btn danger" id="clNext">Continue…</button></div>`, { wide: true });
    $('#clNext', m1).onclick = () => { m1.close(); setTimeout(() => {
      const m2 = modal(`<h2>Really delete it?</h2><div class="mbody"><p style="font-size:1.1875rem;margin-top:0">Last chance. ${n.weeks} week${n.weeks === 1 ? '' : 's'} and ${n.claims} pick${n.claims === 1 ? '' : 's'} (${n.owed} owed) will be deleted. This can’t be undone from the app.</p></div>
        <div class="mfoot"><div class="grow"></div><button class="btn" data-close>Keep my history</button><button class="btn danger" id="clGo">Yes, delete history</button></div>`);
      $('#clGo', m2).onclick = async () => { $('#clGo', m2).disabled = true; try { await POST('/api/rewards/clear-history', { confirm: true }); } catch (e) { $('#clGo', m2).disabled = false; return fail(e); } m2.close(); toast('Rewards history cleared. Backup saved.'); await Rewards.refresh(); };
    }, 150); };
  },
  /* ---------- main Settings screen cards ---------- */
  injectSettings() {
    const host = $('.settings'); if (!host || $('#rwCard')) return;
    const first = host.querySelector('.card'), mk = html => { const d = document.createElement('div'); d.className = 'card'; d.innerHTML = html; return d; };
    const cel = (S.settings && S.settings.chore_celebration) || 'subtle';
    const c1 = mk(`<h3>Celebrations</h3><p class="muted" style="margin-top:0">Controls animations for chore completions and weekly winner fanfare. The “done” message and winner card always show.</p>
      <div class="seg" id="celSeg">${[['full', 'Full'], ['subtle', 'Subtle'], ['off', 'Off']].map(([v, l]) => `<button data-v="${v}" class="${cel === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="muted" id="celHint" style="margin-bottom:0"></p>`);
    c1.id = 'celCard';
    const c2 = mk(`<h3>${rwIc('trophy', null, 24)} Rewards</h3><div id="rwSetHost"></div>`); c2.id = 'rwCard';
    first ? (first.after(c2), c2.after(c1)) : (host.prepend(c2), host.prepend(c1));
    const hint = v => ({ full: 'Big celebration: creatures, rainbow trails, confetti and a chime for chores and weekly winners.', subtle: 'A quick check-mark pop with a small confetti burst on chores; clean understated weekly winner card. No sound.', off: 'No animation or sound for chores or weekly winners.' }[v]);
    $('#celHint', c1).textContent = hint(cel);
    $$('#celSeg button', c1).forEach(b => b.onclick = async () => { const v = b.dataset.v; try { await PUT('/api/settings', { chore_celebration: v }); } catch (e) { return fail(e); } S.settings.chore_celebration = v; $$('#celSeg button', c1).forEach(x => x.classList.toggle('on', x === b)); $('#celHint', c1).textContent = hint(v); toast('Saved'); });
    Rewards.mountSettings($('#rwSetHost', c2));
  },
};
(() => { const sr = Settings.render; Settings.render = async function () { await sr.apply(Settings, arguments); if (S.tab === 'settings') Rewards.injectSettings(); }; })();
window.Rewards = Rewards;
Rewards.watch();
