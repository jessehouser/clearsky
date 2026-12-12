/* Backup & restore card (v=37): export / import the whole site as JSON. Replace mode only. */
const Backup = {
  opt: { history: false, images: true },
  inject() {
    const host = $('.settings'); if (!host || $('#bkCard')) return;
    const c = document.createElement('div'); c.className = 'card'; c.id = 'bkCard';
    c.innerHTML = `<h3>Backup &amp; restore</h3>
      <p class="muted" style="margin-top:0">Save everything to a file, or restore from one. Passwords, tokens and logins (Spotify, Google, Plex, the PIN) are never included and are never changed by an import.</p>
      <div class="field"><label>Export</label><div class="pick" id="bkOpts"><button class="fchip ${Backup.opt.history ? 'on' : ''}" data-o="history">Include history</button><button class="fchip ${Backup.opt.images ? 'on' : ''}" data-o="images">Include images</button></div>
        <div class="muted rwnote2">Always included: settings, people, chores, calendar events, recipes, meals, grocery, the rewards list. History adds chore logs and points plus reward weeks and picks.</div>
        <div style="margin-top:.625rem"><button class="btn primary" id="bkExport">Download export</button></div></div>
      <div class="field"><label>Import</label><div><button class="btn" id="bkPick">Choose export file…</button><input type="file" id="bkFile" accept=".json,application/json" class="hidden"></div>
        <div class="muted rwnote2">You’ll see a preview first. Import replaces what’s in the file; an automatic backup of the hub’s database is saved before anything changes.</div></div>`;
    host.appendChild(c);
    $$('#bkOpts [data-o]', c).forEach(b => b.onclick = () => { const k = b.dataset.o; Backup.opt[k] = !Backup.opt[k]; b.classList.toggle('on', Backup.opt[k]); });
    $('#bkExport', c).onclick = () => { const a = document.createElement('a'); a.href = `/api/backup/export?history=${Backup.opt.history ? 1 : 0}&images=${Backup.opt.images ? 1 : 0}`; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); toast('Export downloading…'); };
    $('#bkPick', c).onclick = () => $('#bkFile', c).click();
    $('#bkFile', c).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) Backup.preview(f); };
  },
  async preview(file) {
    let data; try { data = JSON.parse(await file.text()); } catch (e) { return toast('⚠️ That file is not valid JSON.'); }
    let r; try { r = await POST('/api/backup/preview', data); } catch (e) { return fail(e); }
    const s = r.summary || {}, N = { members: 'People', chores: 'Chores', chore_assignees: 'Chore assignees', events: 'Calendar events', recipes: 'Recipes', meal_plan: 'Meal plan', prep_tasks: 'Prep tasks', prep_notes: 'Prep notes', grocery: 'Grocery', rewards: 'Rewards', reward_categories: 'Legacy reward categories', chore_log: 'Chore log', chore_log_share: 'Chore point shares', reward_weeks: 'Reward weeks', reward_claims: 'Reward picks' };
    const rows = Object.entries(s.counts || {}).map(([k, n]) => `<div class="bkrow"><span>${esc(N[k] || k)}</span><b>${n}</b></div>`).join('');
    const m = modal(`<h2>Import preview</h2><div class="mbody">
      ${r.ok ? `<div class="muted" style="margin-bottom:.5rem">Exported ${esc(s.exported_at || '')} · format v${s.version} · mode: <b>Replace</b></div>
        <div class="bkgrid"><div class="bkrow"><span>Settings</span><b>${s.settings_keys}</b></div>${rows}<div class="bkrow"><span>Images</span><b>${s.images}</b></div></div>
        <p class="rwnote2">${esc(s.note)}</p>
        ${(s.warnings || []).length ? `<p class="rwnote2">⚠️ ${esc(s.warnings.join(' '))}</p>` : ''}` : `<p style="color:#ffb4a8;font-size:1.125rem">${esc((r.errors || []).join(' '))}</p>`}</div>
      <div class="mfoot"><div class="grow"></div><button class="btn" data-close>Cancel</button>${r.ok ? '<button class="btn danger" id="bkGo">Import &amp; replace</button>' : ''}</div>`, { wide: true });
    if (r.ok) $('#bkGo', m).onclick = async () => {
      $('#bkGo', m).disabled = true;
      try { await POST('/api/backup/import', { data, mode: 'replace', confirm: true }); } catch (e) { $('#bkGo', m).disabled = false; return fail(e); }
      m.close(); toast('Imported. Reloading…'); setTimeout(() => location.reload(), 1200);
    };
  },
};
(() => { const sr = Settings.render; Settings.render = async function () { await sr.apply(Settings, arguments); if (S.tab === 'settings') Backup.inject(); }; })();
window.Backup = Backup;

/* v=47: Clearsky About card, wrapped before uitheme.js paints the categories */ (() => { const sr = Settings.render; Settings.render = async function () { await sr.apply(Settings, arguments); if (S.tab === 'settings') Brand.inject(); }; })();
