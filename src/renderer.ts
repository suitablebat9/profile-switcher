type Result = { ok: boolean; value?: any; error?: string };
declare global { interface Window { profiles: Record<string, (...args: any[]) => Promise<Result>>; } }
const api = window.profiles;
api.onNewProfile((id: string) => { selected = id; draft = null; renaming = false; creating = true; creatingName = ''; render(); document.getElementById('new-name')?.focus(); });
api.onSetup((value: any) => { draft = { ...value, names: ['Personal', 'Work'] }; error = ''; render(); document.getElementById('name0')?.focus(); });
api.onUpdated((value: any) => { state = value; render(); });
let state: any = { apps: [] }, selected = '', busy = false, message = '', error = '', query = '';
let draft: any = null, renaming = false, creating = false, creatingName = '';
const root = document.querySelector('#app')!;
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const short = (v: string) => v.replace(/^\/Users\/[^/]+\//, '~/');
const shapes: Record<string, string> = {
  search: '<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3.5 3.5"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  arrow: '<path d="M3 8h10m-4-4 4 4-4 4"/>',
  switch: '<path d="M2 5h12m-3-3 3 3-3 3M14 11H2m3-3-3 3 3 3"/>',
  user: '<circle cx="8" cy="5" r="2.4"/><path d="M3 14v-1a5 5 0 0 1 10 0v1"/>',
  check: '<path d="m3 8 3.3 3.3L13 4.5"/>',
  close: '<path d="m4 4 8 8M12 4l-8 8"/>',
  chevron: '<path d="m4 6 4 4 4-4"/>',
  folder: '<path d="M2 13h12V5H8L6 3H2z"/>',
  rename: '<path d="m3 11-1 3 3-1 8-8-2-2zM9 5l2 2"/>',
  info: '<circle cx="8" cy="8" r="6"/><path d="M8 7v4M8 4.5v.1"/>',
  open: '<path d="M9 2h5v5M14 2l-8 8M6 3H2v11h11v-4"/>',
  lock: '<rect x="3" y="7" width="10" height="7" rx="1.3"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/>'
};
const svg = (name: string) => `<svg viewBox="0 0 16 16" aria-hidden="true">${shapes[name] || shapes.info}</svg>`;
const icon = (entry: any) => entry.icon ? `<img class="app-icon" src="${esc(entry.icon)}" alt="">` : `<span class="app-icon fallback" aria-hidden="true">${esc(entry.name?.[0] || '+')}</span>`;
function render() {
  const focusedId = (document.activeElement as HTMLElement)?.id;
  const apps = state.apps || [], current = apps.find((a: any) => a.id === selected) || apps[0];
  if (current) selected = current.id;
  const shown = apps.filter((a: any) => a.name.toLowerCase().includes(query.toLowerCase()));
  root.innerHTML = `<div class="shell"><aside><div class="sidebar-heading">Applications</div><label class="search">${svg('search')}<input id="search" placeholder="Search" value="${esc(query)}" aria-label="Find an application"></label><nav aria-label="Applications">${shown.map((a: any) => `<button class="nav-app ${a.id === selected ? 'selected' : ''}" data-select="${esc(a.id)}" ${a.id === selected ? 'aria-current="true"' : ''}>${icon(a)}<span>${esc(a.name)}<small>${esc(a.profiles[a.active].name)}</small></span></button>`).join('')}${apps.length && !shown.length ? '<p class="nav-empty">No matching apps.</p>' : ''}</nav><div class="bottom-bar"><button data-action="add" title="Add an application">${svg('plus')} Add app</button></div></aside><main><div class="titlebar"></div><div class="content">${state.fixture ? '<div class="fixture-note">Test data</div>' : ''}${error ? `<div class="notice error" role="alert">${svg('info')}<span>${esc(error)}</span><button data-action="dismiss" aria-label="Dismiss error">${svg('close')}</button></div>` : ''}${state.recovery ? `<div class="notice success" role="status">${svg('check')}<span>${esc(state.recovery)}</span></div>` : ''}${state.fatal ? `<div class="notice error" role="alert">${svg('info')}<span>${esc(state.fatal)}<p>Switching is paused. Saved profiles are retained.</p></span></div>` : ''}${current ? detail(current) : empty()}</div><div class="bottom-bar"><button data-action="backups" title="Open saved profiles">${svg('folder')} Backups</button>${current ? `<button data-action="rename">${svg('rename')} Rename</button>` : ''}</div></main></div>${draft ? setup() : ''}${renaming && current ? renameDialog(current) : ''}${busy ? '<div class="busy" role="status" aria-live="polite"><div class="spinner"></div><strong>Working…</strong><span>Respond to any app save or macOS permission dialog.</span></div>' : ''}`;
  if (current) {
    const button = document.createElement('button'); button.className = 'text-button'; button.textContent = '+ Add profile'; button.dataset.action = 'new-profile'; button.disabled = !!state.fatal;
    root.querySelector('.profiles')?.after(button);
  }
  if (creating && current) root.insertAdjacentHTML('beforeend', `<div class="overlay"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="new-profile-title"><div class="dialog-top"><h2 id="new-profile-title">Add profile</h2><button class="close" data-action="cancel" aria-label="Close setup">${svg('close')}</button></div><label class="field">Profile name<input id="new-name" maxlength="40" placeholder="New profile"></label><p class="setup-note">Starts fresh. Your current profile stays active.</p><div class="dialog-actions"><button class="secondary" data-action="cancel">Cancel</button><button class="primary" data-action="save-profile">Add profile</button></div></section></div>`);
  const nameField = document.getElementById('new-name') as HTMLInputElement;
  if (nameField) { nameField.value = creatingName; nameField.oninput = () => { creatingName = nameField.value; }; }
  if (creating && error) { const notice = document.createElement('p'); notice.className = 'notice error'; notice.setAttribute('role', 'alert'); notice.textContent = error; root.querySelector('.dialog-top')?.after(notice); }
  bind();
  if (!busy && focusedId) document.getElementById(focusedId)?.focus();
}
function empty() { return `<section class="empty"><div class="empty-symbol">${svg('switch')}</div><h1>Add an application</h1><p>Choose an app to create profiles.</p><button class="primary" data-action="add">${svg('plus')} Add app</button></section>`; }
function detail(a: any) { return `<section><div class="app-heading">${icon(a)}<h1>${esc(a.name)}</h1></div><div class="profiles" aria-label="Profiles">${a.profiles.map((p: any, i: number) => `<div class="profile-row ${a.active === i ? 'active' : ''}"><div class="profile-indicator">${svg('user')}</div><div class="profile-info"><h2>${esc(p.name)}</h2><p class="profile-state">${a.active === i ? svg('check') + ' Active' : p.snapshot ? 'Saved' : 'Starts fresh'}</p></div><button class="${a.active === i ? 'secondary' : 'primary'}" data-${a.active === i ? 'open' : 'switch'}="${i}" aria-label="${a.active === i ? `Open ${esc(a.name)} with ${esc(p.name)}` : `Switch to ${esc(p.name)}`}" ${state.fatal ? 'disabled' : ''}>${a.active === i ? `Open ${svg('open')}` : `Switch ${svg('arrow')}`}</button></div>`).join('')}</div><details class="locations"><summary><span>Data & compatibility</span>${svg('chevron')}</summary>${a.paths.map((p: string) => `<code>${esc(short(p))}</code>`).join('')}${a.compatibilityNote ? `<p>${esc(a.compatibilityNote)}</p>` : ''}<p>Only these locations are switched. Keychain credentials, cloud settings, macOS preference files, and data elsewhere remain shared.</p><p>Apps with shared sign-ins or persistent background services may be incompatible. Stop using any other switch command for these folders.</p><p>Switching quits the app and saves its current profile. Interrupted changes are recovered before the next switch. Backups are retained.</p></details></section>`; }
function setup() { return `<div class="overlay"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="setup-title"><div class="dialog-top"><h2 id="setup-title">Add application</h2><button class="close" data-action="cancel" aria-label="Close setup">${svg('close')}</button></div><div class="dialog-body"><div class="chosen-app">${icon(draft)}<div><strong>${esc(draft.name)}</strong><small>${esc(short(draft.appPath))}</small></div></div>${draft.sandboxed ? '<div class="notice error">This app uses the macOS sandbox. Its containers and credentials cannot be switched safely in this version.</div>' : `<label class="field">First profile <span>current settings</span><input id="name0" maxlength="40" value="${esc(draft.names[0])}" placeholder="Personal"></label><label class="field">Second profile <span>starts fresh</span><input id="name1" maxlength="40" value="${esc(draft.names[1])}" placeholder="Work"></label><div class="folder-heading"><strong>Data locations</strong><button class="text-button" data-action="folder">${svg('plus')} Add location</button></div><div class="folder-list">${draft.paths.length ? draft.paths.map((p: string, i: number) => `<div><code>${esc(short(p))}</code><button class="remove" data-remove="${i}" aria-label="Remove folder ${esc(short(p))}" title="Remove folder">${svg('close')}</button></div>`).join('') : '<p>No supported data found. Choose this app’s settings file or folder inside Library/Application Support.</p>'}</div><p class="setup-note">${draft.compatibilityNote ? esc(draft.compatibilityNote) + ' ' : ''}Include only this app’s own files and folders. Keychain, cloud settings, and macOS preference files stay shared. The app will quit to save its current settings.</p>`}</div><div class="dialog-actions"><button class="secondary" data-action="cancel">Cancel</button>${!draft.sandboxed ? `<button class="primary" data-action="save" ${!draft.paths.length ? 'disabled' : ''}>Add app</button>` : ''}</div></section></div>`; }
function renameDialog(a: any) { return `<div class="overlay"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="rename-title"><div class="dialog-top"><h2 id="rename-title">Rename profiles</h2><button class="close" data-action="cancel" aria-label="Close rename">${svg('close')}</button></div><div class="dialog-body">${a.profiles.map((p: any, i: number) => `<label class="field">Profile ${i + 1}<input id="rename${i}" maxlength="40" value="${esc(p.name)}"></label>`).join('')}</div><div class="dialog-actions"><button class="secondary" data-action="cancel">Cancel</button><button class="primary" data-action="save-names">Save</button></div></section></div>`; }
const input = (id: string) => (document.getElementById(id) as HTMLInputElement)?.value || '';
function syncDraft() { if (draft && !draft.sandboxed && document.getElementById('name0')) draft.names = [input('name0'), input('name1')]; }
async function run(work: () => Promise<void>) {
  if (busy) return; syncDraft(); busy = true; error = ''; message = ''; render();
  try { await work(); } catch (e: any) { error = e.message; } finally { busy = false; render(); }
}
async function call(name: string, ...args: any[]) { const r = await api[name](...args); if (!r.ok) throw new Error(r.error); return r.value; }
function bind() {
  root.querySelectorAll<HTMLElement>('[data-select]').forEach(b => b.onclick = () => { selected = b.dataset.select!; error = ''; message = ''; render(); });
  root.querySelectorAll<HTMLElement>('[data-remove]').forEach(b => b.onclick = () => { syncDraft(); draft.paths.splice(Number(b.dataset.remove), 1); render(); });
  root.querySelectorAll<HTMLElement>('[data-switch]').forEach(b => b.onclick = () => run(async () => { const v = await call('switch', selected, Number(b.dataset.switch)); if (v) { state = v.state; if (!v.launched) error = v.message; } }));
  root.querySelectorAll<HTMLElement>('[data-open]').forEach(b => b.onclick = () => run(async () => { await call('openActive', selected); }));
  const search = document.getElementById('search') as HTMLInputElement;
  if (search) search.oninput = () => { const pos = search.selectionStart; query = search.value; render(); const s = document.getElementById('search') as HTMLInputElement; s.focus(); s.setSelectionRange(pos, pos); };
  root.querySelectorAll<HTMLElement>('[data-action]').forEach(b => b.onclick = () => {
    const action = b.dataset.action;
    if (action === 'cancel') { draft = null; renaming = false; creating = false; render(); return; }
    if (action === 'new-profile') { creating = true; creatingName = ''; error = ''; render(); document.getElementById('new-name')?.focus(); return; }
    if (action === 'save-profile') { const name = input('new-name'); run(async () => { state = await call('addProfile', selected, name); creating = false; }); return; }
    if (action === 'dismiss') { error = ''; render(); return; }
    if (action === 'dismiss-message') { message = ''; render(); return; }
    if (action === 'rename') { renaming = true; render(); document.getElementById('rename0')?.focus(); return; }
    if (action === 'save-names') { const names = state.apps.find((a: any) => a.id === selected).profiles.map((_: any, i: number) => input(`rename${i}`)); run(async () => { state = await call('rename', selected, names); renaming = false; message = 'Names saved.'; }); return; }
    run(async () => {
      if (action === 'add') { const v = await call('chooseApp'); if (v) draft = { ...v, names: ['Personal', 'Work'] }; }
      if (action === 'folder') { const p = await call('chooseData'); if (p && !draft.paths.includes(p)) draft.paths.push(p); }
      if (action === 'save') { const v = await call('add', { names: draft.names, paths: draft.paths }); if (v) { state = v; selected = state.apps.at(-1).id; draft = null; message = 'Profiles created.'; } }
      if (action === 'backups') await call('backups');
    });
  });
}
document.addEventListener('keydown', e => {
  if (busy) { if (e.key === 'Tab') e.preventDefault(); return; }
  if (e.key === 'Escape') { draft = null; renaming = false; creating = false; render(); return; }
  if (e.key === 'Tab' && (draft || renaming || creating)) {
    const controls = [...root.querySelectorAll<HTMLElement>('.dialog button:not(:disabled), .dialog input')];
    const first = controls[0], last = controls.at(-1);
    if (e.shiftKey && (document.activeElement === first || !document.activeElement?.closest('.dialog'))) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !document.activeElement?.closest('.dialog'))) { e.preventDefault(); first?.focus(); }
  }
});
call('state').then(v => { state = v; render(); }).catch(e => { error = e.message; render(); });
export {};
