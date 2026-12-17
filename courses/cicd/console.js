/* Uptime · Ansible et CI/CD — console GitLab simulée (navigateur du cours) : projet infra/serveurs, dépôt (arbre, fichiers,
   commits, branches), requêtes de fusion (widget de fusion, approbations, pipelines, modifications), pipelines (graphe des
   étapes, relance, exécution), journaux de tâches, éditeur de pipeline (validation, visualisation, commit sur branche),
   environnements (historique des déploiements, approbations, redéploiement), paramètres (dépôt, requêtes de fusion, CI/CD :
   variables, environnements protégés, runners) et membres. Interface en français comme l'instance d'Aurora.
   Partage l'état L avec le terminal adm-ql01 ; chaque mutation appelle ctx.changed(). */
(function (G) {
'use strict';
const CD = G.CICD; const G0 = CD.git; const T = CD.time;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const URL0 = 'https://gitlab.aurora.local/infra/serveurs';
const ME = 'quentin';

// ===================================================================== icônes maison (16 px, trait)
const IC = {
  hex: '<path d="M8 1.6 13.6 4.8v6.4L8 14.4 2.4 11.2V4.8z"/><path d="M8 5.2v5.6M5.6 6.6 8 8l2.4-1.4"/>',
  search: '<circle cx="7" cy="7" r="4.4"/><path d="m10.4 10.4 3.4 3.4"/>', chev: '<path d="m6 4 4 4-4 4"/>', chevd: '<path d="m4 6 4 4 4-4"/>',
  mr: '<circle cx="4" cy="3.6" r="1.6"/><circle cx="4" cy="12.4" r="1.6"/><circle cx="12" cy="12.4" r="1.6"/><path d="M4 5.2v5.6M12 10.8V6.4a2 2 0 0 0-2-2H7.4"/><path d="m9 2.8-1.6 1.6L9 6"/>',
  code: '<path d="m5.4 4.4-3.4 3.6 3.4 3.6M10.6 4.4 14 8l-3.4 3.6"/>', rocket: '<path d="M9.6 2.4c2.4 0 4 1.6 4 4-1.2 2.8-3.4 4.8-6 5.6L4.4 8.8c.8-2.6 2.8-4.8 5.2-6.4z"/><circle cx="10" cy="6" r="1.2"/><path d="M4.4 8.8 2.4 9.6l1.2 2.8 2.8 1.2.8-2"/>',
  build: '<rect x="2" y="2.6" width="12" height="10.8" rx="1.4"/><path d="m5 6.4 2 1.6-2 1.6M8.6 10h2.6"/>', cloud: '<path d="M4.4 12.6a3 3 0 0 1-.3-6 4 4 0 0 1 7.7-.9 2.9 2.9 0 0 1 .4 6.9z"/>',
  gear: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.8M8 12.6v1.8M1.6 8h1.8M12.6 8h1.8M3.5 3.5l1.3 1.3M11.2 11.2l1.3 1.3M3.5 12.5l1.3-1.3M11.2 4.8l1.3-1.3"/>',
  users: '<circle cx="6" cy="5.4" r="2.4"/><path d="M1.6 13.6c.6-2.4 2.2-3.6 4.4-3.6s3.8 1.2 4.4 3.6"/><path d="M10.6 3.2a2.2 2.2 0 0 1 0 4.4M12 10.2c1.4.4 2.2 1.6 2.6 3.4"/>',
  file: '<path d="M4 1.8h5.2L12.5 5v9.2H4z"/><path d="M9 1.8V5h3.5"/>', dir: '<path d="M1.8 4.2h4.4l1.4 1.6h6.6v7.4H1.8z"/>',
  commit: '<circle cx="8" cy="8" r="2.6"/><path d="M1.6 8h3.8M10.6 8h3.8"/>', branch: '<circle cx="4.4" cy="3.4" r="1.6"/><circle cx="4.4" cy="12.6" r="1.6"/><circle cx="11.6" cy="5" r="1.6"/><path d="M4.4 5v6M11.6 6.6c0 2.6-2 3.2-5.6 4.4"/>',
  lock: '<rect x="3.2" y="7" width="9.6" height="7" rx="1.2"/><path d="M5.4 7V5a2.6 2.6 0 0 1 5.2 0v2"/>', ok: '<circle cx="8" cy="8" r="6.2"/><path d="m5.2 8.2 1.9 1.9 3.8-4"/>',
  fail: '<circle cx="8" cy="8" r="6.2"/><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4"/>', run: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.4V8h2.8"/>', pend: '<circle cx="8" cy="8" r="6.2"/><path d="M6.2 5.6v4.8M9.8 5.6v4.8"/>',
  manual: '<circle cx="8" cy="8" r="6.2"/><circle cx="8" cy="8" r="1.8"/><path d="M8 4v1.4M8 10.6V12M4 8h1.4M10.6 8H12"/>', skip: '<circle cx="8" cy="8" r="6.2"/><path d="m4.6 11.4 6.8-6.8"/>',
  created: '<circle cx="8" cy="8" r="6.2" stroke-dasharray="2.2 1.8"/>', blocked: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6v4M8 11v.2"/>',
  play: '<path d="M5 3.2v9.6L12.6 8z"/>', retry: '<path d="M13 8a5 5 0 1 1-1.6-3.6"/><path d="M13.2 2.4v2.8h-2.8"/>', cancel: '<circle cx="8" cy="8" r="6.2"/><path d="m4.6 11.4 6.8-6.8"/>',
  x: '<path d="m4 4 8 8M12 4l-8 8"/>', plus: '<path d="M8 3v10M3 8h10"/>', edit: '<path d="m10.6 2.6 2.8 2.8-7.6 7.6H3v-2.8z"/>', trash: '<path d="M3 4.4h10M6.2 4.4V2.6h3.6v1.8M4.4 4.4l.8 9.2h5.6l.8-9.2"/>',
  eye: '<path d="M1.6 8S4 3.6 8 3.6 14.4 8 14.4 8 12 12.4 8 12.4 1.6 8 1.6 8z"/><circle cx="8" cy="8" r="2"/>', eyeoff: '<path d="M2 2l12 12M6.4 4A6.8 6.8 0 0 1 8 3.6c4 0 6.4 4.4 6.4 4.4a11 11 0 0 1-1.8 2.4M4 5.4A11 11 0 0 0 1.6 8S4 12.4 8 12.4a6.6 6.6 0 0 0 2.6-.5"/>',
  info: '<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4M8 5v.1"/>', warn: '<path d="M8 2 14.6 13.6H1.4z"/><path d="M8 6.4v3.4M8 11.6v.1"/>', copy: '<rect x="5" y="5" width="8.4" height="8.4" rx="1"/><path d="M3 10.6V3h7.6"/>',
  thumb: '<path d="M5 7.4 7.6 2.6c1 0 1.6.6 1.4 1.8L8.6 6.6h4c.8 0 1.4.8 1.2 1.6l-1 4.4c-.2.6-.8 1-1.4 1H5zM2 7.4h3v6.2H2z"/>', env: '<path d="M2.2 4.4 8 1.8l5.8 2.6v7.2L8 14.2l-5.8-2.6z"/><path d="M2.2 4.4 8 7l5.8-2.6M8 7v7.2"/>',
  bell: '<path d="M4 11V7.4a4 4 0 0 1 8 0V11l1.2 1.2H2.8z"/><path d="M6.6 13.6a1.6 1.6 0 0 0 2.8 0"/>', help: '<circle cx="8" cy="8" r="6.2"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.2v.4M8 11.4v.1"/>',
  ext: '<path d="M9.4 2.6h4v4M13.4 2.6 7.6 8.4M12 9.6v3.8H2.6V4h3.8"/>', star: '<path d="m8 2 1.8 3.8 4.2.5-3.1 2.9.8 4.2L8 11.3l-3.7 2.1.8-4.2L2 6.3l4.2-.5z"/>', doc: '<path d="M3.4 1.8h9.2v12.4H3.4zM5.6 5h4.8M5.6 8h4.8M5.6 11h3"/>',
  runner: '<rect x="2" y="3" width="12" height="7.6" rx="1.2"/><path d="M5 13.4h6M8 10.6v2.8M5 6.4l1.6 1.2L5 8.8"/>', key: '<circle cx="5" cy="8" r="2.8"/><path d="M7.8 8h6.4M12 8v2.4M10.2 8v1.6"/>',
  sidebar: '<rect x="2" y="2.6" width="12" height="10.8" rx="1.4"/><path d="M6 2.6v10.8"/>',
};
const ic = (n, c) => `<svg class="cd-ic ${c || ''}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
const ST = { success: ['Réussi', 'ok', 'ok'], failed: ['Échec', 'fail', 'fail'], running: ['En cours', 'run', 'run'], pending: ['En attente', 'pend', 'pend'], manual: ['Manuel', 'manual', 'manual'], skipped: ['Ignoré', 'skip', 'skip'], canceled: ['Annulé', 'skip', 'cancel'], created: ['Créé', 'skip', 'created'], blocked: ['Bloqué', 'warn', 'blocked'] };
const stOf = s => ST[s] || [s, 'skip', 'created'];
const ciIc = (s, big) => `<span class="cd-ci cd-ci-${stOf(s)[1]}${big ? ' cd-ci-lg' : ''}" title="${esc(stOf(s)[0])}" aria-label="${esc(stOf(s)[0])}">${ic(stOf(s)[2])}</span>`;
const badge = (s, txt) => `<span class="cd-stb cd-stb-${stOf(s)[1]}">${ic(stOf(s)[2])}${esc(txt || stOf(s)[0])}</span>`;
const pill = (t, k) => `<span class="cd-pill cd-pill-${k || 'n'}">${t}</span>`;
const btn = (label, act, o = {}) => `<button type="button" class="cd-btn${o.k ? ' cd-btn-' + o.k : ''}${o.sm ? ' cd-sm' : ''}" data-act="${act}"${o.x != null ? ` data-x="${esc(o.x)}"` : ''}${o.dis ? ' disabled' : ''}${o.aria ? ` aria-label="${esc(o.aria)}" title="${esc(o.aria)}"` : ''}>${o.ic ? ic(o.ic) : ''}${label ? `<span>${label}</span>` : ''}</button>`;
const alertBox = (k, html, o = {}) => `<div class="cd-al cd-al-${k}" role="${k === 'danger' ? 'alert' : 'status'}">${ic(k === 'danger' ? 'fail' : k === 'success' ? 'ok' : k === 'warning' ? 'warn' : 'info')}<div>${html}</div>${o.x ? btn('', 'dismiss', { x: o.x, sm: 1, k: 'ghost', ic: 'x', aria: 'Fermer' }) : ''}</div>`;
const av = u => { const p = CD.PEOPLE[u] || { full: u }; const hue = { quentin: 262, karim: 18, sofiane: 168, hugo: 205, ondalis: 330 }[u] || 220; return `<span class="cd-av" style="--hue:${hue}" title="${esc(p.full)}" aria-hidden="true">${esc((p.full || u)[0])}</span>`; };
const who = u => `${av(u)}<span class="cd-who">${esc((CD.PEOPLE[u] || { full: u }).full)}</span>`;
const short = s => String(s || '').slice(0, 8);
const ROLE_FR = { Owner: 'Propriétaire', Maintainer: 'Mainteneur', Developer: 'Développeur', Reporter: 'Rapporteur', Guest: 'Invité' };
const LEVEL_FR = { none: 'Personne', developers: 'Développeurs + mainteneurs', maintainers: 'Mainteneurs' };
const dur = s => s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s || 0} s`;

// ===================================================================== coloration YAML et Markdown minimal
function hlYaml(src) {
  return String(src).split('\n').map(l => {
    if (/^\s*#/.test(l)) return `<span class="cd-y-cm">${esc(l)}</span>`;
    const m = /^(\s*)(- )?([\w./$-]+|"[^"]*")(:)(\s.*|$)/.exec(l);
    const val = v => { const e = esc(v); if (/^\s*(true|false|null|~)\s*$/.test(v)) return `<span class="cd-y-kw">${e}</span>`; if (/^\s*-?\d+(\.\d+)?\s*$/.test(v)) return `<span class="cd-y-nb">${e}</span>`; if (/^\s*!vault/.test(v)) return `<span class="cd-y-vt">${e}</span>`; if (/\{\{.*\}\}|\$\{?\w+/.test(v)) return e.replace(/(\{\{.*?\}\}|\$\{?[A-Z_][A-Z0-9_]*\}?)/g, '<span class="cd-y-in">$1</span>'); return `<span class="cd-y-st">${e}</span>`; };
    if (m) return `${m[1]}${m[2] ? '<span class="cd-y-pu">- </span>' : ''}<span class="cd-y-k">${esc(m[3])}</span><span class="cd-y-pu">:</span>${m[5] ? val(m[5]) : ''}`;
    const s = /^(\s*)(- )(.*)$/.exec(l); if (s) return `${s[1]}<span class="cd-y-pu">- </span>${val(s[3])}`;
    if (/^\s*\$ANSIBLE_VAULT|^\s*[0-9a-f]{40,}$/.test(l)) return `<span class="cd-y-vt">${esc(l)}</span>`;
    return esc(l);
  });
}
function md(src) {
  const out = []; let list = false;
  const inline = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  for (const l of String(src).split('\n')) {
    if (/^#\s/.test(l)) { if (list) { out.push('</ul>'); list = false; } out.push(`<h2>${inline(l.slice(2))}</h2>`); continue; }
    if (/^##\s/.test(l)) { if (list) { out.push('</ul>'); list = false; } out.push(`<h3>${inline(l.slice(3))}</h3>`); continue; }
    if (/^- /.test(l)) { if (!list) { out.push('<ul>'); list = true; } out.push(`<li>${inline(l.slice(2))}</li>`); continue; }
    if (list) { out.push('</ul>'); list = false; }
    if (l.trim()) out.push(`<p>${inline(l)}</p>`);
  }
  if (list) out.push('</ul>');
  return out.join('');
}
// journal de tâche : sections repliables, commandes, erreurs
function jobLog(text) {
  const lines = String(text || '').split('\n'); const out = []; let n = 0;
  for (const l of lines) {
    n++;
    if (/^section_start:/.test(l)) { out.push(`<div class="cd-lsec"><span class="cd-lno">${n}</span>${ic('chevd')}<span class="cd-l-sys">Préparation de l'exécuteur</span></div>`); continue; }
    if (/^section_end:/.test(l)) continue;
    let cls = '';
    if (/^\$ /.test(l)) cls = 'cd-l-cmd'; else if (/^(ERROR: Job failed|fatal:|\[ERROR\]|.*FAILED!|failed=[1-9]|4:12PM WRN|Failed: |curl: \()/.test(l) || /\bfailed=[1-9]/.test(l)) cls = 'cd-l-err';
    else if (/^(Job succeeded|ok: \[|Passed: |✓|4:12PM INF no leaks)/.test(l)) cls = 'cd-l-ok'; else if (/^changed: \[/.test(l)) cls = 'cd-l-chg';
    else if (/^(Running with|  on |Preparing|Using|Running on|Getting source|Fetching|Initialized|Created fresh|Checking out|Skipping Git|Executing|Cleaning up|Uploading|  feature flags)/.test(l)) cls = 'cd-l-sys';
    else if (/^(PLAY|TASK|RUNNING HANDLER) \[|^PLAY RECAP/.test(l)) cls = 'cd-l-pb'; else if (/^\[WARNING\]|^WARNING /.test(l)) cls = 'cd-l-warn';
    out.push(`<div class="cd-ll"><span class="cd-lno">${n}</span><span class="${cls}">${esc(l) || '&nbsp;'}</span></div>`);
  }
  return out.join('');
}
// diff unifié en tableau (onglet Modifications)
function diffHtml(a, b, file) {
  const d = CD.udiff(a || '', b || ''); if (!d) return '';
  const rows = []; let la = 0, lb = 0;
  for (const l of d.split('\n')) {
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(l); if (h) { la = Number(h[1]); lb = Number(h[2]); rows.push(`<tr class="cd-dhk"><td></td><td></td><td>${esc(l)}</td></tr>`); continue; }
    if (l[0] === '+') rows.push(`<tr class="cd-dadd"><td></td><td>${lb++}</td><td>${esc(l)}</td></tr>`);
    else if (l[0] === '-') rows.push(`<tr class="cd-ddel"><td>${la++}</td><td></td><td>${esc(l)}</td></tr>`);
    else rows.push(`<tr><td>${la++}</td><td>${lb++}</td><td>${esc(l)}</td></tr>`);
  }
  const st = (() => { let ins = 0, del = 0; for (const l of d.split('\n')) { if (/^\+/.test(l)) ins++; else if (/^-/.test(l)) del++; } return `<span class="cd-add">+${ins}</span> <span class="cd-del">−${del}</span>`; })();
  return `<div class="cd-diff"><div class="cd-diffh">${ic('file')}<b>${esc(file)}</b>${a == null || a === '' ? pill('Nouveau fichier', 'info') : b == null ? pill('Supprimé', 'danger') : ''}<span class="cd-sp"></span>${st}</div><div class="cd-diffs"><table><tbody>${rows.join('')}</tbody></table></div></div>`;
}

// ===================================================================== navigation (menu latéral « Projet »)
const NAV = [
  ['projet', 'Vue d\'ensemble du projet', null, 'hex'],
  ['gerer', 'Gérer', [['membres', 'Membres'], ['activite', 'Activité']], 'users'],
  ['code', 'Code', [['mr', 'Requêtes de fusion'], ['arbre', 'Dépôt'], ['branches', 'Branches'], ['commits', 'Commits']], 'code'],
  ['compil', 'Compilation', [['pipelines', 'Pipelines'], ['jobs', 'Tâches'], ['editeur', 'Éditeur de pipeline']], 'build'],
  ['operer', 'Opérer', [['envs', 'Environnements']], 'cloud'],
  ['params', 'Paramètres', [['set-gen', 'Général'], ['set-repo', 'Dépôt'], ['set-mr', 'Requêtes de fusion'], ['set-cicd', 'CI/CD']], 'gear'],
];
const SEC_OF = r => { const k = r.split('/')[0]; if (k === 'jobs' || k === 'pipelines' || k === 'editeur') return 'compil'; if (k === 'mr' || k === 'arbre' || k === 'blob' || k === 'branches' || k === 'commits' || k === 'commit') return 'code'; if (k === 'envs') return 'operer'; if (/^set-|^runners/.test(k)) return 'params'; if (k === 'membres' || k === 'activite') return 'gerer'; return 'projet'; };
const ITEM_OF = r => { const k = r.split('/')[0]; if (k === 'blob') return 'arbre'; if (k === 'commit') return 'commits'; if (k === 'runners') return 'set-cicd'; return k; };
const URL_OF = r => { const [k, ...rest] = r.split('/'); const x = rest.join('/');
  return URL0 + ({ projet: '', membres: '/-/project_members', activite: '/activity', mr: x ? `/-/merge_requests/${x}` : '/-/merge_requests', arbre: '/-/tree/main', blob: `/-/blob/${x}`, branches: '/-/branches', commits: '/-/commits/main', commit: `/-/commit/${x}`, pipelines: x ? `/-/pipelines/${x}` : '/-/pipelines', jobs: x ? `/-/jobs/${x}` : '/-/jobs', editeur: '/-/ci/editor?branch_name=main', envs: x ? `/-/environments/${x}` : '/-/environments', 'set-gen': '/edit', 'set-repo': '/-/settings/repository', 'set-mr': '/-/settings/merge_requests', 'set-cicd': '/-/settings/ci_cd', runners: `/-/runners/${x}/edit` }[k] || ''); };
const CRUMB = { projet: [], membres: ['Membres'], activite: ['Activité'], mr: ['Requêtes de fusion'], arbre: ['Dépôt'], blob: ['Dépôt'], branches: ['Branches'], commits: ['Commits'], commit: ['Commits'], pipelines: ['Pipelines'], jobs: ['Tâches'], editeur: ['Éditeur de pipeline'], envs: ['Environnements'], 'set-gen': ['Paramètres', 'Général'], 'set-repo': ['Paramètres', 'Dépôt'], 'set-mr': ['Paramètres', 'Requêtes de fusion'], 'set-cicd': ['Paramètres', 'CI/CD'], runners: ['Paramètres', 'CI/CD', 'Runners'] };

// ===================================================================== montage
function mount(el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; let alive = true;
  const V = { open: { gerer: false, code: true, compil: true, operer: true, params: true }, tb: {}, modal: null, mrTab: 'apercu', pipeTab: 'graphe', mrList: 'opened', envTab: 'dispo', exp: { vars: true, penv: true, runners: true, pb: true, mrset: true, appr: true }, edTab: 'edit', ed: null, edBr: null, notice: null, side: true, collapsed: {}, logRaw: false, reveal: {} };
  const route = () => L.ui.route || 'projet';
  const nav = (r, noHist) => { L.ui.route = r; V.modal = null; V.notice = null; if (!noHist) ctx.setUrl(URL_OF(r)); render(); ctx.changed(); const m = el.querySelector('.cd-main'); if (m) m.scrollTop = 0; };
  const changed = () => ctx.changed();
  const toast = h => ctx.toast(h);
  const tb = id => V.tb[id] || (V.tb[id] = { q: '', sort: null });
  const gl = () => L.gl;
  const role = u => ((gl().members.find(m => m.user === u) || {}).role) || 'Developer';
  const isMaint = u => /Maintainer|Owner/.test(role(u));
  // ---- tableau triable / filtrable
  function table(id, c) {
    const t = tb(id); let rows = c.rows.slice();
    if (t.q && c.search) rows = rows.filter(r => c.search(r).toLowerCase().includes(t.q.toLowerCase()));
    if (t.sort && c.cols[t.sort[0]] && c.cols[t.sort[0]].s) { const f = c.cols[t.sort[0]].s; rows.sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * (t.sort[1] ? -1 : 1); }); }
    return `${c.search ? `<div class="cd-fbar"><label class="cd-srch">${ic('search')}<input data-f="q:${id}" value="${esc(t.q)}" placeholder="${esc(c.ph || 'Rechercher ou filtrer les résultats…')}" aria-label="Filtrer"></label>${c.extra || ''}</div>` : ''}
      <div class="cd-tw"><table class="cd-t"><thead><tr>${c.cols.map((col, i) => `<th scope="col"${col.w ? ` style="width:${col.w}"` : ''}>${col.s ? `<button type="button" class="cd-th" data-act="sort" data-x="${id}:${i}">${col.h}${t.sort && t.sort[0] === i ? (t.sort[1] ? ' ▾' : ' ▴') : ''}</button>` : col.h}</th>`).join('')}</tr></thead>
      <tbody>${rows.length ? rows.map(r => `<tr${c.rowCls ? ` class="${c.rowCls(r)}"` : ''}>${c.cols.map(col => `<td data-label="${esc(col.h.replace(/<[^>]+>/g, ''))}">${col.f(r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${c.cols.length}" class="cd-empty-td">${c.empty || 'Aucun résultat.'}</td></tr>`}</tbody></table></div>`;
  }
  const toggle = (f, on, label, help, dis) => `<label class="cd-tg${dis ? ' cd-dis' : ''}"><input type="checkbox" data-f="${f}"${on ? ' checked' : ''}${dis ? ' disabled' : ''}><span class="cd-tgk" aria-hidden="true"></span><span><b>${label}</b>${help ? `<small>${help}</small>` : ''}</span></label>`;
  const chk = (f, on, label, help, dis) => `<label class="cd-ck${dis ? ' cd-dis' : ''}"><input type="checkbox" data-f="${f}"${on ? ' checked' : ''}${dis ? ' disabled' : ''}><span><b>${label}</b>${help ? `<small>${help}</small>` : ''}</span></label>`;
  const sel = (f, opts, cur, lbl) => `<select class="cd-sel" data-f="${f}"${lbl ? ` aria-label="${esc(lbl)}"` : ''}>${opts.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(cur) ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  const section = (k, title, desc, body) => `<section class="cd-sec${V.exp[k] ? ' cd-open' : ''}"><header><button type="button" class="cd-sech" data-act="exp" data-x="${k}" aria-expanded="${!!V.exp[k]}"><span><h3>${title}</h3><p>${desc}</p></span><span class="cd-btn cd-btn-def cd-sm">${V.exp[k] ? 'Réduire' : 'Développer'}</span></button></header>${V.exp[k] ? `<div class="cd-secb">${body}</div>` : ''}</section>`;

  // ---------------------------------------------------------------- cadre
  function render() {
    if (!alive) return;
    const r = route(); const k = r.split('/')[0]; const sec = SEC_OF(r); const item = ITEM_OF(r);
    let main; try { main = view(k, r); } catch (e) { console.error(e); main = alertBox('danger', 'Erreur 500 : la page n\'a pas pu être affichée.'); }
    const openMr = gl().mrs.filter(m => m.state === 'opened').length;
    const side = NAV.map(([id, label, items, icn]) => {
      if (!items) return `<a href="#" class="cd-ni${sec === id ? ' cd-on' : ''}" data-act="nav" data-x="${id}" ${sec === id ? 'aria-current="page"' : ''}>${ic(icn)}<span>${label}</span></a>`;
      const open = V.open[id] || sec === id;
      return `<div class="cd-ng${open ? ' cd-open' : ''}"><button type="button" class="cd-ngh${sec === id ? ' cd-act' : ''}" data-act="grp" data-x="${id}" aria-expanded="${open}">${ic(icn)}<span>${label}</span>${ic(open ? 'chevd' : 'chev', 'cd-chv')}</button>${open ? `<div class="cd-ngi">${items.map(([iid, il]) => `<a href="#" class="cd-ni cd-sub${item === iid ? ' cd-on' : ''}" data-act="nav" data-x="${iid}" ${item === iid ? 'aria-current="page"' : ''}><span>${il}</span>${iid === 'mr' && openMr ? `<i class="cd-cnt">${openMr}</i>` : ''}</a>`).join('')}</div>` : ''}</div>`;
    }).join('');
    const crumbs = ['Infra', 'serveurs'].concat(CRUMB[k] || []).concat(extraCrumb(k, r));
    el.innerHTML = `<div class="cd-root${V.side ? '' : ' cd-noside'}">
      <header class="cd-top"><button type="button" class="cd-tb" data-act="side" aria-label="Afficher ou masquer la barre latérale" title="Barre latérale">${ic('sidebar')}</button><span class="cd-brand">${ic('hex', 'cd-logo')}<span>GitLab <small>Aurora</small></span></span>
        <label class="cd-gsrch">${ic('search')}<input placeholder="Rechercher ou aller à…" aria-label="Rechercher ou aller à" data-f="gsearch"></label><span class="cd-sp"></span>
        <button type="button" class="cd-tb" data-act="nav" data-x="mr" aria-label="Requêtes de fusion" title="Requêtes de fusion">${ic('mr')}${openMr ? `<i class="cd-tbc">${openMr}</i>` : ''}</button><button type="button" class="cd-tb" data-act="noop" aria-label="Aide" title="Aide">${ic('help')}</button><span class="cd-me" title="Quentin L. (@quentin)">${av('quentin')}</span></header>
      <div class="cd-body"><nav class="cd-side" aria-label="Projet"><div class="cd-proj"><span class="cd-pav">S</span><div><b>serveurs</b><small>Infra</small></div></div>${side}<div class="cd-sfoot"><small>GitLab ${esc(CD.GL_VER)} · instance interne</small></div></nav>
      <main class="cd-main" tabindex="-1"><nav class="cd-bc" aria-label="Fil d'Ariane">${crumbs.map((c, i) => i < crumbs.length - 1 ? `<a href="#" data-act="nav" data-x="${i === 0 || i === 1 ? 'projet' : bcRoute(k, i - 2)}">${esc(c)}</a><span aria-hidden="true">/</span>` : `<b>${esc(c)}</b>`).join('')}</nav>
      ${V.notice ? alertBox(V.notice[0], V.notice[1], { x: 'notice' }) : ''}${main}</main></div>
      ${V.modal ? modalHtml() : ''}</div>`;
    after(k);
  }
  function bcRoute(k, i) { if (k === 'runners') return 'set-cicd'; if (/^set-/.test(k)) return i === 0 ? 'set-gen' : k; if (k === 'blob') return 'arbre'; if (k === 'commit') return 'commits'; return k; }
  function extraCrumb(k, r) { const x = r.split('/').slice(1).join('/'); if (!x) return []; if (k === 'mr') return ['!' + x]; if (k === 'pipelines') return ['#' + x]; if (k === 'jobs') { const j = CD.jobById(L, x); return [j ? j.job.name : '#' + x]; } if (k === 'envs') return [decodeURIComponent(x)]; if (k === 'blob') return x.split('/').slice(1); if (k === 'commit') return [short(x)]; if (k === 'runners') { const rn = gl().runners.find(q => q.id === Number(x)); return [rn ? '#' + rn.id + ' (' + rn.desc + ')' : '#' + x]; } return []; }
  function view(k, r) {
    const x = r.split('/').slice(1).join('/');
    switch (k) {
      case 'projet': return vProject();
      case 'membres': return vMembers();
      case 'activite': return vActivity();
      case 'mr': return x ? vMr(Number(x)) : vMrList();
      case 'arbre': return vTree();
      case 'blob': return vBlob(x);
      case 'branches': return vBranches();
      case 'commits': return vCommits();
      case 'commit': return vCommit(x);
      case 'pipelines': return x ? vPipe(Number(x)) : vPipes();
      case 'jobs': return x ? vJob(Number(x)) : vJobs();
      case 'editeur': return vEditor();
      case 'envs': return x ? vEnv(decodeURIComponent(x)) : vEnvs();
      case 'set-gen': return vSetGen();
      case 'set-repo': return vSetRepo();
      case 'set-mr': return vSetMr();
      case 'set-cicd': return vSetCicd();
      case 'runners': return vRunner(Number(x));
      default: return `<div class="cd-empty"><h2>404 : page introuvable</h2><p>La page demandée n'existe pas ou tu n'as pas les droits pour la voir.</p>${btn('Retour au projet', 'nav', { x: 'projet', k: 'conf' })}</div>`;
    }
  }
  const head = (title, sub, actions) => `<div class="cd-ph"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="cd-pha">${actions}</div>` : ''}</div>`;
  const lastMain = () => { const ps = gl().pipes.filter(p => p.ref === 'main' && !p.mr); return ps[ps.length - 1] || null; };

  // ---------------------------------------------------------------- projet
  function vProject() {
    const main = gl().refs.main; const ob = L.git.objs[main] || { msg: '', author: 'quentin', ts: 0 }; const tree = G0.tree(L, main); const lp = lastMain();
    const top = [...new Set(Object.keys(tree).map(f => f.includes('/') ? f.split('/')[0] + '/' : f))].sort((a, b) => (b.endsWith('/') - a.endsWith('/')) || a.localeCompare(b));
    const nbCommits = G0.log(L, main).length; const nbBr = Object.keys(gl().refs).length;
    return `<div class="cd-projh"><span class="cd-pav cd-lg">S</span><div><h1>serveurs ${pill(ic('lock') + 'Privé', 'n')}</h1><p>ID du projet : 42 · Automatisation des serveurs d'Aurora (Ansible) et livraison par pipeline.</p></div><span class="cd-sp"></span>${btn('Étoile', 'noop', { ic: 'star', k: 'def', sm: 1 })}</div>
      <div class="cd-stats"><a href="#" data-act="nav" data-x="commits">${ic('commit')}<b>${nbCommits}</b> commits</a><a href="#" data-act="nav" data-x="branches">${ic('branch')}<b>${nbBr}</b> branche${nbBr > 1 ? 's' : ''}</a><span>${ic('doc')}<b>${Object.keys(tree).length}</b> fichiers</span><a href="#" data-act="nav" data-x="envs">${ic('env')}<b>${Object.keys(gl().envs).length}</b> environnement${Object.keys(gl().envs).length > 1 ? 's' : ''}</a></div>
      <div class="cd-repobar">${sel('brsel', Object.keys(gl().refs).sort().map(b => [b, b]), 'main', 'Branche')}<span class="cd-path">serveurs /</span><span class="cd-sp"></span>${btn('Code', 'clone', { k: 'conf', sm: 1, ic: 'chevd' })}</div>
      ${V.clone ? `<div class="cd-clone"><label>Cloner avec SSH<input readonly value="${esc(CD.GL_SSH)}" aria-label="Cloner avec SSH"></label><label>Cloner avec HTTPS<input readonly value="${URL0}.git" aria-label="Cloner avec HTTPS"></label></div>` : ''}
      <div class="cd-lastc">${av(ob.author)}<div><a href="#" data-act="nav" data-x="commit/${main}">${esc(ob.msg.split('\n')[0])}</a><small>${esc((CD.PEOPLE[ob.author] || {}).full || ob.author)} a rédigé ${esc(T.ago(L, ob.ts))}</small></div><span class="cd-sp"></span>${lp ? `<a href="#" data-act="nav" data-x="pipelines/${lp.id}" class="cd-plink">${ciIc(lp.status)}</a>` : ''}<code class="cd-sha">${short(main)}</code></div>
      <div class="cd-tw"><table class="cd-t cd-files"><thead><tr><th>Nom</th><th>Dernier commit</th><th>Dernière mise à jour</th></tr></thead><tbody>${top.map(f => { const dir = f.endsWith('/'); return `<tr><td><a href="#" data-act="nav" data-x="${dir ? 'arbre' : 'blob/main/' + f}" ${dir ? `data-dir="${esc(f.slice(0, -1))}"` : ''}>${ic(dir ? 'dir' : 'file')}${esc(dir ? f.slice(0, -1) : f)}</a></td><td class="cd-mut">${esc(lastTouch(main, f).msg)}</td><td class="cd-mut">${esc(T.ago(L, lastTouch(main, f).ts))}</td></tr>`; }).join('')}</tbody></table></div>
      ${tree['README.md'] ? `<article class="cd-readme"><header>${ic('doc')}<b>README.md</b></header><div class="cd-md">${md(tree['README.md'])}</div></article>` : ''}`;
  }
  function lastTouch(sha, f) { const log = G0.log(L, sha); for (const s of log) { const o = L.git.objs[s]; const p = L.git.objs[o.parents[0]]; const pick = t => f.endsWith('/') ? JSON.stringify(Object.entries(t).filter(([k]) => k.startsWith(f))) : t[f]; if (!p || pick(o.tree) !== pick(p.tree)) return { msg: o.msg.split('\n')[0], ts: o.ts }; } return { msg: '', ts: 0 }; }
  function vMembers() {
    return head('Membres du projet', 'Les membres ont accès au projet selon leur rôle. Le rôle conditionne qui peut pousser, fusionner, approuver et déployer.', btn('Inviter des membres', 'noop', { k: 'conf' })) +
      table('mem', { rows: gl().members, search: r => r.user + ' ' + (CD.PEOPLE[r.user] || {}).full, cols: [{ h: 'Compte', f: r => `${who(r.user)} <span class="cd-mut">@${esc(r.user)}</span>${r.user === ME ? pill('C\'est vous', 'info') : ''}`, s: r => r.user }, { h: 'Source', f: () => 'Membre direct' }, { h: 'Rôle', f: r => `<span class="cd-role">${ROLE_FR[r.role] || r.role}</span>`, s: r => r.role }, { h: 'Expiration', f: r => r.user === 'ondalis' ? '31 mars 2027' : '<span class="cd-mut">Pas de date d\'expiration</span>' }] });
  }
  function vActivity() {
    const ev = [];
    for (const s of G0.log(L, gl().refs.main).slice(0, 12)) { const o = L.git.objs[s]; ev.push({ ts: o.ts, html: `${who(o.author)} a poussé vers la branche <a href="#" data-act="nav" data-x="branches">main</a> <code class="cd-sha">${short(s)}</code> · ${esc(o.msg.split('\n')[0])}` }); }
    for (const m of gl().mrs) { ev.push({ ts: m.at, html: `${who(m.author)} a ouvert la requête de fusion <a href="#" data-act="nav" data-x="mr/${m.iid}">!${m.iid}</a> · ${esc(m.title)}` }); if (m.state === 'merged') ev.push({ ts: m.mergedAt || m.updated, html: `${who(m.mergedBy || 'quentin')} a fusionné la requête <a href="#" data-act="nav" data-x="mr/${m.iid}">!${m.iid}</a>` }); }
    for (const e of (gl().events || [])) ev.push({ ts: e.at, html: `${who(e.who)} ${esc(e.text)}` });
    ev.sort((a, b) => b.ts - a.ts);
    return head('Activité', 'Les dernières actions sur le projet.') + `<ul class="cd-feed">${ev.slice(0, 25).map(e => `<li>${e.html}<small>${esc(T.frDate(e.ts))}</small></li>`).join('')}</ul>`;
  }

  // ---------------------------------------------------------------- dépôt
  function vTree() {
    const br = V.br || 'main'; const sha = gl().refs[br] || gl().refs.main; const tree = G0.tree(L, sha); const dir = V.dir || '';
    const pre = dir ? dir + '/' : ''; const items = [...new Set(Object.keys(tree).filter(f => f.startsWith(pre)).map(f => { const rest = f.slice(pre.length); return rest.includes('/') ? rest.split('/')[0] + '/' : rest; }))].sort((a, b) => (b.endsWith('/') - a.endsWith('/')) || a.localeCompare(b));
    const parts = dir ? dir.split('/') : [];
    return head('Dépôt', '') + `<div class="cd-repobar">${sel('brsel', Object.keys(gl().refs).sort().map(b => [b, b]), br, 'Branche')}<nav class="cd-path"><a href="#" data-act="cd" data-x="">serveurs</a>${parts.map((p, i) => ` / <a href="#" data-act="cd" data-x="${esc(parts.slice(0, i + 1).join('/'))}">${esc(p)}</a>`).join('')} /</nav><span class="cd-sp"></span>${btn('Historique', 'nav', { x: 'commits', k: 'def', sm: 1 })}</div>
      <div class="cd-tw"><table class="cd-t cd-files"><thead><tr><th>Nom</th><th>Dernier commit</th><th>Dernière mise à jour</th></tr></thead><tbody>${dir ? `<tr><td><a href="#" data-act="cd" data-x="${esc(parts.slice(0, -1).join('/'))}">${ic('dir')}..</a></td><td></td><td></td></tr>` : ''}${items.map(f => { const d = f.endsWith('/'); const full = pre + (d ? f.slice(0, -1) : f); const lt = lastTouch(sha, d ? full + '/' : full); return `<tr><td><a href="#" data-act="${d ? 'cd' : 'nav'}" data-x="${d ? esc(full) : 'blob/' + esc(br) + '/' + esc(full)}">${ic(d ? 'dir' : 'file')}${esc(d ? f.slice(0, -1) : f)}</a></td><td class="cd-mut">${esc(lt.msg)}</td><td class="cd-mut">${esc(T.ago(L, lt.ts))}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  function vBlob(x) {
    const [br, ...p] = x.split('/'); const path = p.join('/'); const sha = gl().refs[br] || gl().refs.main; const s = G0.tree(L, sha)[path];
    if (s == null) return alertBox('danger', `Le fichier <code>${esc(path)}</code> n'existe pas sur la branche <code>${esc(br)}</code>.`);
    const vault = CD.vault.is(s); const lines = /\.(ya?ml)$|yamllint$/.test(path) || /\.gitlab-ci/.test(path) ? hlYaml(s.replace(/\n$/, '')) : s.replace(/\n$/, '').split('\n').map(esc);
    const lt = lastTouch(sha, path);
    return `<div class="cd-repobar">${pill(ic('branch') + esc(br), 'n')}<nav class="cd-path">serveurs / ${path.split('/').map(esc).join(' / ')}</nav></div>
      <div class="cd-lastc">${ic('commit')}<div><span>${esc(lt.msg)}</span><small>${esc(T.ago(L, lt.ts))}</small></div></div>
      ${path === '.gitlab-ci.yml' ? alertBox('info', `Ce fichier définit le pipeline du projet. ${btn('Modifier dans l\'éditeur de pipeline', 'nav', { x: 'editeur', k: 'link', sm: 1 })}`) : ''}
      ${vault ? alertBox('info', 'Fichier chiffré avec <b>ansible-vault</b> : son contenu n\'est lisible qu\'avec le mot de passe du coffre, jamais dans GitLab.') : ''}
      <div class="cd-blob"><div class="cd-blobh">${ic('file')}<b>${esc(path.split('/').pop())}</b><small>${s.length} octets</small><span class="cd-sp"></span>${btn('', 'copyblob', { sm: 1, k: 'def', ic: 'copy', aria: 'Copier le contenu du fichier' })}</div><pre class="cd-code">${lines.map((l, i) => `<span class="cd-cl"><i>${i + 1}</i>${l || ' '}</span>`).join('\n')}</pre></div>`;
  }
  function vBranches() {
    const rows = Object.keys(gl().refs).map(b => ({ b, sha: gl().refs[b] }));
    return head('Branches', '', btn('Nouvelle branche', 'noop', { k: 'conf' })) + table('br', { rows, search: r => r.b, cols: [
      { h: 'Branche', f: r => `${ic('branch')}<b>${esc(r.b)}</b> ${r.b === 'main' ? pill('par défaut', 'info') : ''}${CD.isProt(L, r.b) ? pill(ic('lock') + 'protégée', 'warn') : ''}`, s: r => r.b },
      { h: 'Dernier commit', f: r => `<a href="#" data-act="nav" data-x="commit/${r.sha}"><code class="cd-sha">${short(r.sha)}</code></a> ${esc((L.git.objs[r.sha] || { msg: '' }).msg.split('\n')[0])}` },
      { h: 'Mis à jour', f: r => esc(T.ago(L, (L.git.objs[r.sha] || {}).ts)), s: r => (L.git.objs[r.sha] || {}).ts },
      { h: 'Statut', f: r => { const p = gl().pipes.filter(x => x.ref === r.b).slice(-1)[0]; const m = gl().mrs.find(q => q.src === r.b && q.state === 'opened'); return `${p ? `<a href="#" data-act="nav" data-x="pipelines/${p.id}">${ciIc(p.status)}</a>` : ''}${m ? ` <a href="#" data-act="nav" data-x="mr/${m.iid}">!${m.iid}</a>` : ''}`; } },
    ] });
  }
  function vCommits() {
    const log = G0.log(L, gl().refs.main).slice(0, 40);
    return head('Commits', `Branche <code>main</code> · ${log.length} commits`) + `<ul class="cd-commits">${log.map(s => { const o = L.git.objs[s]; const p = gl().pipes.filter(x => x.sha === s).slice(-1)[0]; return `<li>${av(o.author)}<div><a href="#" data-act="nav" data-x="commit/${s}"><b>${esc(o.msg.split('\n')[0])}</b></a><small>${esc((CD.PEOPLE[o.author] || {}).full || o.author)} a rédigé ${esc(T.ago(L, o.ts))}</small></div><span class="cd-sp"></span>${p ? `<a href="#" data-act="nav" data-x="pipelines/${p.id}">${ciIc(p.status)}</a>` : ''}<code class="cd-sha">${short(s)}</code></li>`; }).join('')}</ul>`;
  }
  function vCommit(s) {
    const o = L.git.objs[s]; if (!o) return alertBox('danger', 'Commit introuvable.');
    const A = G0.tree(L, o.parents[0]), B = o.tree; const files = [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(f => A[f] !== B[f]).sort();
    return head(esc(o.msg.split('\n')[0]), `Commit <code class="cd-sha">${short(s)}</code> rédigé par ${esc((CD.PEOPLE[o.author] || {}).full)} · ${esc(T.frDate(o.ts))}${o.parents.length > 1 ? ' · commit de fusion' : ''}`) + (o.msg.includes('\n') ? `<pre class="cd-cmsg">${esc(o.msg)}</pre>` : '') +
      `<p class="cd-mut">${files.length} fichier${files.length > 1 ? 's' : ''} modifié${files.length > 1 ? 's' : ''}</p>${files.map(f => CD.vault.is(B[f] || '') || CD.vault.is(A[f] || '') ? `<div class="cd-diff"><div class="cd-diffh">${ic('lock')}<b>${esc(f)}</b>${pill('chiffré (ansible-vault)', 'n')}</div></div>` : diffHtml(A[f], B[f], f)).join('')}`;
  }

  // ---------------------------------------------------------------- requêtes de fusion
  function vMrList() {
    const tabs = [['opened', 'Ouvertes'], ['merged', 'Fusionnées'], ['all', 'Toutes']];
    const rows = gl().mrs.filter(m => V.mrList === 'all' || m.state === V.mrList).slice().reverse();
    return head('Requêtes de fusion', '', btn('Nouvelle requête de fusion', 'newmr', { k: 'conf' })) + `<div class="cd-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="cd-tab${V.mrList === k ? ' cd-on' : ''}" data-act="mrlist" data-x="${k}" aria-selected="${V.mrList === k}">${l} <i class="cd-cnt">${gl().mrs.filter(m => k === 'all' || m.state === k).length}</i></button>`).join('')}</div>` +
      (rows.length ? `<ul class="cd-mrl">${rows.map(m => { const p = CD.mrPipe(L, m); return `<li><div><a href="#" data-act="nav" data-x="mr/${m.iid}" class="cd-mrt">${esc(m.title)}</a><small>!${m.iid} · créée ${esc(T.ago(L, m.at))} par ${esc((CD.PEOPLE[m.author] || {}).full)} · ${ic('branch')}${esc(m.src)} → ${esc(m.tgt)}</small></div><span class="cd-sp"></span>${m.state === 'merged' ? pill('Fusionnée', 'info') : ''}${m.approvals.length ? `<span class="cd-mut" title="Approbations">${ic('thumb')}${m.approvals.length}</span>` : ''}${p ? `<a href="#" data-act="nav" data-x="pipelines/${p.id}">${ciIc(p.status)}</a>` : ''}<small class="cd-mut">mise à jour ${esc(T.ago(L, m.updated))}</small></li>`; }).join('')}</ul>` : `<div class="cd-empty"><h2>Aucune requête de fusion</h2><p>Pousse une branche puis crée une requête de fusion pour proposer une modification.</p></div>`);
  }
  function vMr(iid) {
    const m = gl().mrs.find(x => x.iid === iid); if (!m) return alertBox('danger', 'Requête de fusion introuvable.');
    const tabs = [['apercu', 'Vue d\'ensemble'], ['commits', 'Commits'], ['pipelines', 'Pipelines'], ['diff', 'Modifications']];
    const base = G0.base(L, gl().refs[m.tgt] || m.mergeSha, m.sha); const commits = G0.log(L, m.sha).filter(s => !G0.isAnc(L, s, base) || s === m.sha && s !== base).filter(s => s !== base);
    const A = G0.tree(L, base), B = G0.tree(L, m.sha); const files = [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(f => A[f] !== B[f]).sort();
    const st = m.state === 'opened' ? pill('Ouverte', 'ok') : m.state === 'merged' ? pill('Fusionnée', 'info') : pill('Fermée', 'danger');
    const cnt = { commits: commits.length, pipelines: m.pipes.length, diff: files.length };
    let body = '';
    if (V.mrTab === 'apercu') body = mrOverview(m);
    else if (V.mrTab === 'commits') body = `<ul class="cd-commits">${commits.map(s => { const o = L.git.objs[s]; return `<li>${av(o.author)}<div><a href="#" data-act="nav" data-x="commit/${s}"><b>${esc(o.msg.split('\n')[0])}</b></a><small>${esc((CD.PEOPLE[o.author] || {}).full)} a rédigé ${esc(T.ago(L, o.ts))}</small></div><span class="cd-sp"></span><code class="cd-sha">${short(s)}</code></li>`; }).join('')}</ul>`;
    else if (V.mrTab === 'pipelines') body = pipeTable(gl().pipes.filter(p => m.pipes.includes(p.id)).slice().reverse(), 'mrp');
    else body = files.map(f => CD.vault.is(B[f] || '') || CD.vault.is(A[f] || '') ? `<div class="cd-diff"><div class="cd-diffh">${ic('lock')}<b>${esc(f)}</b>${pill('chiffré (ansible-vault)', 'n')}</div></div>` : diffHtml(A[f], B[f], f)).join('') || '<p class="cd-mut">Aucune modification.</p>';
    return `<div class="cd-ph"><div><h1>${esc(m.title)} <small class="cd-mut">!${m.iid}</small></h1><p>${st} ${esc((CD.PEOPLE[m.author] || {}).full)} demande à fusionner <code class="cd-ref">${esc(m.src)}</code> dans <code class="cd-ref">${esc(m.tgt)}</code></p></div><div class="cd-pha">${btn('Code', 'noop', { k: 'def', sm: 1, ic: 'chevd' })}</div></div>
      <div class="cd-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="cd-tab${V.mrTab === k ? ' cd-on' : ''}" data-act="mrtab" data-x="${k}" aria-selected="${V.mrTab === k}">${l}${cnt[k] != null ? ` <i class="cd-cnt">${cnt[k]}</i>` : ''}</button>`).join('')}</div>${body}`;
  }
  function mrOverview(m) {
    const p = CD.mrPipe(L, m); const s = gl().settings; const bl = m.state === 'opened' ? CD.mrBlockers(L, m, ME) : [];
    const need = s.approvals; const got = m.approvals.length;
    const checks = [];
    if (s.mustSucceed) checks.push([p && p.status === 'success', p ? (p.status === 'success' ? 'Le pipeline a réussi.' : p.status === 'failed' ? 'Le pipeline a échoué.' : 'Le pipeline doit réussir.') : 'Le pipeline doit réussir.']);
    checks.push([got >= need, need ? `Approbations : ${got} sur ${need}.` : 'Aucune approbation requise.']);
    const base = G0.base(L, gl().refs[m.tgt], gl().refs[m.src] || m.sha); const conf = m.state === 'opened' && gl().refs[m.src] ? G0.merge3(L, base, gl().refs[m.tgt], gl().refs[m.src]).conf : [];
    checks.push([!conf.length, conf.length ? `Conflits de fusion : ${conf.map(esc).join(', ')}.` : 'Aucun conflit de fusion.']);
    if (s.resolveThreads) checks.push([true, 'Tous les fils de discussion sont résolus.']);
    const canApprove = m.state === 'opened' && m.author !== ME && !m.approvals.includes(ME);
    const ready = m.state === 'opened' && !bl.length;
    const notes = m.notes.slice().sort((a, b) => a.at - b.at);
    return `<div class="cd-mrd">${m.desc ? `<div class="cd-mrdesc">${md(m.desc)}</div>` : '<p class="cd-mut">Aucune description.</p>'}</div>
      <div class="cd-widget">
        ${p ? `<div class="cd-wrow">${ciIc(p.status, 1)}<div><b>Pipeline <a href="#" data-act="nav" data-x="pipelines/${p.id}">#${p.id}</a> ${({ success: 'a réussi', failed: 'a échoué', running: 'en cours', pending: 'en attente', blocked: 'en attente d\'une action manuelle', canceled: 'annulé', skipped: 'ignoré', created: 'créé' })[p.status] || p.status}</b><small>pour <code class="cd-sha">${short(p.sha)}</code> ${p.mr ? 'sur la requête de fusion' : ''} · ${p.yamlInvalid ? 'configuration invalide' : stagesMini(p)}</small></div></div>` : `<div class="cd-wrow">${ciIc('created', 1)}<div><b>Aucun pipeline</b><small>Aucun pipeline n'a été exécuté pour le dernier commit.</small></div></div>`}
        <div class="cd-wrow">${ic(got >= need && need ? 'ok' : 'thumb', got >= need ? 'cd-okc' : '')}<div><b>${need ? (got >= need ? 'Approuvée' : `Approbation requise : ${need - got} restante${need - got > 1 ? 's' : ''}`) : got ? 'Approuvée (facultatif)' : 'Approbation facultative'}</b><small>${m.approvals.length ? 'Approuvée par ' + m.approvals.map(u => esc((CD.PEOPLE[u] || {}).full)).join(', ') : need ? `Règle : ${need} approbation${need > 1 ? 's' : ''} d'un membre ayant au moins le rôle Développeur${s.preventAuthor ? ', hors auteur' : ''}.` : 'Aucune règle d\'approbation sur ce projet.'}</small></div><span class="cd-sp"></span>${m.state === 'opened' ? (m.approvals.includes(ME) ? btn('Révoquer l\'approbation', 'mrunapprove', { x: m.iid, k: 'def', sm: 1 }) : btn('Approuver', 'mrapprove', { x: m.iid, k: 'conf', sm: 1, dis: !canApprove, aria: m.author === ME ? 'L\'auteur ne peut pas approuver sa propre requête' : null })) : ''}</div>
        ${m.state === 'opened' ? `<div class="cd-wrow cd-wchecks">${ic(ready ? 'ok' : 'fail', ready ? 'cd-okc' : 'cd-koc')}<div><b>${ready ? 'Prête à fusionner !' : `Fusion bloquée : ${checks.filter(c => !c[0]).length} vérification${checks.filter(c => !c[0]).length > 1 ? 's' : ''} en échec`}</b><ul>${checks.map(c => `<li class="${c[0] ? 'cd-cok' : 'cd-cko'}">${ic(c[0] ? 'ok' : 'fail')}${c[1]}</li>`).join('')}${bl.filter(b => /autorisé/.test(b)).map(b => `<li class="cd-cko">${ic('fail')}${esc(b)}</li>`).join('')}</ul></div></div>
        <div class="cd-wmerge">${chk('mrrm', m.removeSource, 'Supprimer la branche source')}${chk('mrsq', !!m.squash, 'Écraser les commits')}<span class="cd-sp"></span>${p && p.status === 'running' ? btn('Définir pour fusion automatique', 'mrauto', { x: m.iid, k: 'conf' }) : btn('Fusionner', 'mrmerge', { x: m.iid, k: 'conf', dis: !ready })}</div>` : `<div class="cd-wrow">${ic('mr', 'cd-infoc')}<div><b>Fusionnée par ${esc((CD.PEOPLE[m.mergedBy] || {}).full || m.mergedBy)} ${esc(T.ago(L, m.mergedAt || m.updated))}</b><small>Les modifications ont été fusionnées dans <code class="cd-ref">${esc(m.tgt)}</code> avec <code class="cd-sha">${short(m.mergeSha)}</code>.${m.removeSource ? ' La branche source a été supprimée.' : ''}</small></div></div>`}
      </div>
      <h3 class="cd-h3">Activité</h3><ul class="cd-notes">${notes.map(n => `<li class="${n.sys ? 'cd-nsys' : ''}">${av(n.who)}<div><b>${esc((CD.PEOPLE[n.who] || {}).full)}</b> ${n.sys ? esc(n.body) : ''}<small>${esc(T.ago(L, n.at))}</small>${n.sys ? '' : `<p>${esc(n.body)}</p>`}</div></li>`).join('') || '<li class="cd-nsys cd-mut">Aucune activité pour le moment.</li>'}</ul>
      ${m.state === 'opened' ? `<div class="cd-comment"><textarea data-f="note" rows="3" placeholder="Écris un commentaire ou glisse tes fichiers ici…" aria-label="Commentaire">${esc(V.note || '')}</textarea>${btn('Commenter', 'mrnote', { x: m.iid, k: 'conf', sm: 1 })}</div>` : ''}`;
  }
  const stagesMini = p => `<span class="cd-mini">${p.stages.filter(s => p.jobs.some(j => j.stage === s && !j.retried)).map(s => { const js = p.jobs.filter(j => j.stage === s && !j.retried); const stt = js.some(j => j.status === 'failed' && !j.allow) ? 'failed' : js.some(j => j.status === 'running') ? 'running' : js.some(j => j.status === 'manual') ? 'manual' : js.some(j => j.status === 'pending') ? 'pending' : js.every(j => j.status === 'skipped') ? 'skipped' : js.some(j => j.status === 'created') ? 'created' : 'success'; return `<span title="${esc(s)} : ${esc(stOf(stt)[0])}">${ciIc(stt)}</span>`; }).join('<i></i>')}</span>`;

  // ---------------------------------------------------------------- pipelines
  function pipeTable(rows, id) {
    return table(id, { rows, cols: [
      { h: 'Statut', f: p => `<a href="#" data-act="nav" data-x="pipelines/${p.id}">${badge(p.status === 'blocked' ? 'blocked' : p.status)}</a><small class="cd-mut">${p.yamlInvalid ? 'yaml invalide' : dur(p.jobs.reduce((a, j) => a + (j.dur || 0), 0))}</small>`, w: '150px' },
      { h: 'Pipeline', f: p => `<a href="#" data-act="nav" data-x="pipelines/${p.id}"><b>${esc((L.git.objs[p.sha] || { msg: '' }).msg.split('\n')[0])}</b></a><small>#${p.id} ${p.mr ? `${pill('requête de fusion', 'n')}` : ''}${p.ref === 'main' && !p.mr ? pill('branche', 'n') : ''} ${ic('branch')}${esc(p.ref)} · ${ic('commit')}<code>${short(p.sha)}</code></small>` },
      { h: 'Déclenché par', f: p => `${av(p.user)} <small class="cd-mut">${esc({ push: 'push', merge_request_event: 'requête de fusion', web: 'web' }[p.source] || p.source)}</small>` },
      { h: 'Étapes', f: p => p.yamlInvalid ? `<span class="cd-ko">${ic('warn')}configuration invalide</span>` : stagesMini(p) },
      { h: '', f: p => `${p.jobs.some(j => j.status === 'failed' && !j.retried) ? btn('', 'piperetry', { x: p.id, sm: 1, k: 'def', ic: 'retry', aria: 'Relancer les tâches en échec' }) : ''}${p.jobs.some(j => j.status === 'manual') ? btn('', 'nav', { x: 'pipelines/' + p.id, sm: 1, k: 'def', ic: 'play', aria: 'Tâches manuelles' }) : ''}`, w: '90px' },
    ], empty: 'Aucun pipeline.' });
  }
  function vPipes() {
    const tabs = [['all', 'Tous'], ['main', 'Branches'], ['mr', 'Requêtes de fusion']]; V.pf = V.pf || 'all';
    const rows = gl().pipes.filter(p => V.pf === 'all' || (V.pf === 'mr' ? !!p.mr : !p.mr)).slice().reverse();
    return head('Pipelines', '', `${btn('Éditeur de pipeline', 'nav', { x: 'editeur', k: 'def' })}${btn('Exécuter le pipeline', 'runpipe', { k: 'conf' })}`) +
      `<div class="cd-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="cd-tab${V.pf === k ? ' cd-on' : ''}" data-act="pf" data-x="${k}" aria-selected="${V.pf === k}">${l}</button>`).join('')}</div>` + pipeTable(rows, 'pl');
  }
  function jobCard(j, p) {
    const acts = j.status === 'manual' ? btn('', 'play', { x: j.id, sm: 1, k: 'ghost', ic: 'play', aria: `Lancer ${j.name}` }) : ['failed', 'success', 'canceled'].includes(j.status) && !j.retried ? btn('', 'retry', { x: j.id, sm: 1, k: 'ghost', ic: 'retry', aria: `Relancer ${j.name}` }) : '';
    const dep = j.dep && CD.depById(L, j.dep); const wait = dep && dep.dep.status === 'blocked';
    return `<div class="cd-job cd-job-${stOf(j.status)[1]}"><a href="#" data-act="nav" data-x="jobs/${j.id}">${ciIc(j.status)}<span>${esc(j.name)}</span>${j.allow && j.status === 'failed' ? `<i class="cd-allow" title="Échec autorisé">${ic('warn')}</i>` : ''}</a>${acts}${wait ? `<small class="cd-wait">${ic('lock')}Approbation requise</small>` : ''}</div>`;
  }
  function vPipe(id) {
    const p = gl().pipes.find(x => x.id === id); if (!p) return alertBox('danger', 'Pipeline introuvable.');
    const o = L.git.objs[p.sha] || { msg: '' }; const tabs = [['graphe', 'Pipeline'], ['taches', 'Tâches'], ['echecs', 'Tâches en échec']];
    const fails = p.jobs.filter(j => j.status === 'failed' && !j.retried);
    let body = '';
    if (p.yamlInvalid) body = alertBox('danger', `<b>Impossible de créer le pipeline : configuration invalide.</b><ul>${p.errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>Corrige <code>.gitlab-ci.yml</code> puis pousse un nouveau commit. ${btn('Ouvrir l\'éditeur de pipeline', 'nav', { x: 'editeur', k: 'link', sm: 1 })}`);
    else if (V.pipeTab === 'graphe') { const stages = p.stages.filter(s => p.jobs.some(j => j.stage === s)); body = `<div class="cd-graph">${stages.map(s => `<div class="cd-stage"><h4>${esc(s)}</h4>${p.jobs.filter(j => j.stage === s && !j.retried).map(j => jobCard(j, p)).join('')}</div>`).join('')}</div>${p.jobs.some(j => j.needs) ? '<p class="cd-mut cd-small">Les tâches avec <code>needs</code> démarrent dès que leurs dépendances sont terminées, sans attendre toute l\'étape précédente.</p>' : ''}`; }
    else body = table('pj' + (V.pipeTab === 'echecs' ? 'f' : ''), { rows: (V.pipeTab === 'echecs' ? fails : p.jobs).slice(), cols: [
      { h: 'Statut', f: j => badge(j.status), w: '130px' }, { h: 'Tâche', f: j => `<a href="#" data-act="nav" data-x="jobs/${j.id}"><b>${esc(j.name)}</b></a><small class="cd-mut">#${j.id}${j.retried ? ' · relancée' : ''}${j.tags.length ? ' · ' + j.tags.map(esc).join(', ') : ''}</small>` },
      { h: 'Étape', f: j => esc(j.stage) }, { h: 'Durée', f: j => j.dur ? dur(j.dur) : '—' }, { h: 'Runner', f: j => { const r = gl().runners.find(x => x.id === j.runner); return r ? `#${r.id} (${esc(r.desc)})` : '<span class="cd-mut">—</span>'; } },
      { h: '', f: j => j.status === 'manual' ? btn('', 'play', { x: j.id, sm: 1, k: 'def', ic: 'play', aria: 'Lancer' }) : ['failed', 'success', 'canceled'].includes(j.status) && !j.retried ? btn('', 'retry', { x: j.id, sm: 1, k: 'def', ic: 'retry', aria: 'Relancer' }) : '' }], empty: 'Aucune tâche en échec.' });
    return `<div class="cd-ph"><div><h1>${esc(o.msg.split('\n')[0])}</h1><p>${badge(p.status)} Pipeline <b>#${p.id}</b> déclenché ${esc(T.ago(L, p.at))} par ${who(p.user)} · ${p.mr ? `requête de fusion <a href="#" data-act="nav" data-x="mr/${p.mr}">!${p.mr}</a> · ` : ''}${ic('branch')}<code class="cd-ref">${esc(p.ref)}</code> ${ic('commit')}<a href="#" data-act="nav" data-x="commit/${p.sha}"><code class="cd-sha">${short(p.sha)}</code></a></p></div><div class="cd-pha">${fails.length ? btn('Relancer les tâches en échec', 'piperetry', { x: p.id, k: 'def' }) : ''}</div></div>
      <div class="cd-pinfo"><span>${ic('build')}${p.jobs.length} tâche${p.jobs.length > 1 ? 's' : ''}</span><span>${ic('run')}${dur(p.jobs.reduce((a, j) => a + (j.dur || 0), 0))}</span>${p.warn ? `<span class="cd-warnc">${ic('warn')}réussi avec avertissements</span>` : ''}${p.source === 'merge_request_event' ? `<span>${pill('pipeline de requête de fusion', 'n')}</span>` : ''}</div>
      ${p.yamlInvalid ? '' : `<div class="cd-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="cd-tab${V.pipeTab === k ? ' cd-on' : ''}" data-act="pipetab" data-x="${k}" aria-selected="${V.pipeTab === k}">${l}${k === 'taches' ? ` <i class="cd-cnt">${p.jobs.length}</i>` : k === 'echecs' ? ` <i class="cd-cnt">${fails.length}</i>` : ''}</button>`).join('')}</div>`}${body}`;
  }
  function vJobs() {
    const rows = []; for (const p of gl().pipes) for (const j of p.jobs) rows.push({ p, j }); rows.reverse();
    return head('Tâches', '') + table('jl', { rows, search: r => r.j.name + ' ' + r.p.ref + ' ' + r.j.stage, cols: [
      { h: 'Statut', f: r => badge(r.j.status), w: '130px' }, { h: 'Tâche', f: r => `<a href="#" data-act="nav" data-x="jobs/${r.j.id}"><b>${esc(r.j.name)}</b></a><small class="cd-mut">#${r.j.id} · ${ic('branch')}${esc(r.p.ref)}</small>`, s: r => r.j.name },
      { h: 'Étape', f: r => esc(r.j.stage), s: r => r.j.stage }, { h: 'Pipeline', f: r => `<a href="#" data-act="nav" data-x="pipelines/${r.p.id}">#${r.p.id}</a> ${av(r.p.user)}` }, { h: 'Durée', f: r => r.j.dur ? dur(r.j.dur) : '—', s: r => r.j.dur || 0 } ] });
  }
  function vJob(id) {
    const x = CD.jobById(L, id); if (!x) return alertBox('danger', 'Tâche introuvable.');
    const { job: j, pipe: p } = x; const r = gl().runners.find(q => q.id === j.runner); const dep = j.dep && CD.depById(L, j.dep);
    const blocked = dep && dep.dep.status === 'blocked';
    let top = '';
    if (j.status === 'manual') top = blocked ? alertBox('warning', `<b>Cette tâche déploie vers l'environnement protégé « ${esc(j.env.name)} », qui nécessite des approbations.</b> Tu peux approuver ou rejeter le déploiement sur la page de l'environnement. ${btn('Voir l\'environnement', 'nav', { x: 'envs/' + encodeURIComponent(j.env.name), k: 'link', sm: 1 })}`) : `<div class="cd-manual">${ic('manual')}<div><h2>Cette tâche nécessite une action manuelle</h2><p>Elle n'est lancée que sur demande${j.env ? ` et déploie vers <b>${esc(j.env.name)}</b>` : ''}. Tu peux ajouter des variables avant de la lancer.</p>${btn('Lancer la tâche', 'play', { x: j.id, k: 'conf' })}</div></div>`;
    if (j.status === 'pending') top = alertBox('warning', `<b>Cette tâche est bloquée : aucun runner en ligne ne correspond.</b> ${j.tags.length ? `Elle demande les étiquettes ${j.tags.map(t => `<code>${esc(t)}</code>`).join(', ')}.` : 'Elle n\'a aucune étiquette et aucun runner n\'accepte les tâches non étiquetées.'} ${CD.isProt(L, p.ref) && !p.mr ? '' : 'Un runner <b>protégé</b> ne prend que les tâches des branches protégées.'} ${btn('Paramètres CI/CD', 'nav', { x: 'set-cicd', k: 'link', sm: 1 })}`);
    return `<div class="cd-jobpg"><div class="cd-jobmain"><div class="cd-ph"><div><h1>${esc(j.name)}</h1><p>${badge(j.status)} Tâche <b>#${j.id}</b> ${j.started ? `démarrée ${esc(T.ago(L, j.started))}` : 'créée'} par ${who(j.playedBy || p.user)}${r ? ` · runner <b>#${r.id} (${esc(r.desc)})</b>` : ''}</p></div><div class="cd-pha">${['failed', 'success', 'canceled'].includes(j.status) && !j.retried ? btn('Relancer', 'retry', { x: j.id, k: 'def', ic: 'retry' }) : ''}${j.status === 'manual' && !blocked ? btn('Lancer', 'play', { x: j.id, k: 'conf', ic: 'play' }) : ''}</div></div>
      ${top}${j.log ? `<div class="cd-logbar"><span>${esc(j.image)}</span><span class="cd-sp"></span>${btn('', 'lograw', { sm: 1, k: 'ghost', ic: 'doc', aria: 'Afficher le journal brut' })}</div><div class="cd-log" role="log" tabindex="0" aria-label="Journal de la tâche">${V.logRaw ? `<pre>${esc(j.log)}</pre>` : jobLog(j.log)}</div>` : j.status === 'manual' || j.status === 'pending' ? '' : `<div class="cd-empty"><p>Aucun journal : la tâche est à l'état « ${esc(stOf(j.status)[0].toLowerCase())} ».</p></div>`}</div>
      <aside class="cd-jobside"><dl><dt>Durée</dt><dd>${j.dur ? dur(j.dur) : '—'}</dd><dt>Délai d'attente</dt><dd>1 h (projet)</dd><dt>Runner</dt><dd>${r ? `#${r.id} (${esc(r.desc)})` : '—'}</dd><dt>Étiquettes</dt><dd>${j.tags.length ? j.tags.map(t => pill(esc(t), 'n')).join(' ') : '<span class="cd-mut">aucune</span>'}</dd>${j.env ? `<dt>Environnement</dt><dd><a href="#" data-act="nav" data-x="envs/${encodeURIComponent(j.env.name)}">${esc(j.env.name)}</a>${dep ? ` · déploiement #${dep.dep.iid} ${pill(esc(depLabel(dep.dep.status)), depKind(dep.dep.status))}` : ''}</dd>` : ''}<dt>Commit</dt><dd><a href="#" data-act="nav" data-x="commit/${p.sha}"><code class="cd-sha">${short(p.sha)}</code></a> ${esc((L.git.objs[p.sha] || { msg: '' }).msg.split('\n')[0])}</dd><dt>Pipeline</dt><dd><a href="#" data-act="nav" data-x="pipelines/${p.id}">#${p.id}</a> pour ${esc(p.ref)}</dd></dl>
      <h4>${esc(j.stage)}</h4><ul class="cd-sjobs">${p.jobs.filter(q => q.stage === j.stage && !q.retried).map(q => `<li class="${q.id === j.id ? 'cd-on' : ''}"><a href="#" data-act="nav" data-x="jobs/${q.id}">${ciIc(q.status)}${esc(q.name)}</a></li>`).join('')}</ul></aside></div>`;
  }
  // ---------------------------------------------------------------- éditeur de pipeline
  function vEditor() {
    const br = V.edBr || 'main'; const src0 = G0.tree(L, gl().refs[br] || gl().refs.main)['.gitlab-ci.yml'];
    if (V.ed == null || V.edFor !== br) { V.ed = src0 == null ? '' : src0; V.edFor = br; V.edVal = null; }
    const cfg = CD.ci.load(V.ed || null); const ok = !cfg.errors.length;
    const tabs = [['edit', 'Modifier'], ['viz', 'Visualiser'], ['merged', 'YAML complet']];
    let body = '';
    if (V.edTab === 'edit') body = `<div class="cd-edw"><div class="cd-edstat ${ok ? 'cd-eok' : 'cd-eko'}" role="status" aria-live="polite">${ic(ok ? 'ok' : 'fail')}${ok ? 'La configuration du pipeline est valide.' : `Ce fichier de configuration GitLab CI est invalide : ${esc(cfg.errors[0])}`}${cfg.errors.length > 1 ? ` <small>(+${cfg.errors.length - 1})</small>` : ''}</div><textarea class="cd-ed" data-f="ed" spellcheck="false" aria-label="Contenu de .gitlab-ci.yml">${esc(V.ed)}</textarea></div>`;
    else if (V.edTab === 'viz') body = ok ? `<div class="cd-graph cd-viz">${cfg.stages.filter(s => Object.values(cfg.jobs).some(j => j.stage === s)).map(s => `<div class="cd-stage"><h4>${esc(s)}</h4>${Object.values(cfg.jobs).filter(j => j.stage === s).map(j => `<div class="cd-job"><span>${esc(j.name)}</span>${j.environment ? `<small>${ic('env')}${esc(typeof j.environment === 'object' ? j.environment.name : j.environment)}</small>` : ''}${Array.isArray(j.rules) ? `<small>${ic('info')}rules : ${j.rules.length}</small>` : ''}</div>`).join('')}</div>`).join('')}</div>` : alertBox('danger', 'Corrige la configuration pour la visualiser.');
    else body = `<pre class="cd-code">${hlYaml(V.ed || '').map((l, i) => `<span class="cd-cl"><i>${i + 1}</i>${l || ' '}</span>`).join('\n')}</pre>`;
    const dirty = (V.ed || '') !== (src0 || '');
    return head('Éditeur de pipeline', 'Modifie, valide et visualise la configuration CI/CD du projet.') + `<div class="cd-repobar">${sel('edbr', Object.keys(gl().refs).sort().map(b => [b, b]), br, 'Branche')}${btn('Valider', 'edval', { k: 'def', sm: 1 })}<span class="cd-sp"></span><small class="cd-mut">.gitlab-ci.yml</small></div>
      <div class="cd-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="cd-tab${V.edTab === k ? ' cd-on' : ''}" data-act="edtab" data-x="${k}" aria-selected="${V.edTab === k}">${l}</button>`).join('')}</div>${body}
      ${V.edVal ? `<div class="cd-edval">${V.edVal}</div>` : ''}
      <form class="cd-form cd-edcommit" data-form="edcommit"><h3>Valider les modifications</h3><label>Message du commit<textarea data-f="edmsg" rows="2">${esc(V.edMsg || 'Mise à jour du fichier .gitlab-ci.yml')}</textarea></label><label>Branche<input data-f="edtarget" value="${esc(V.edTarget || (CD.isProt(L, br) ? 'ci/' + 'mise-a-jour-pipeline' : br))}"></label>${chk('edmr', V.edMr !== false, 'Créer une requête de fusion avec ces modifications')}<div class="cd-fact">${btn('Valider les modifications', 'edcommit', { k: 'conf', dis: !dirty })}${btn('Réinitialiser', 'edreset', { k: 'def', dis: !dirty })}</div></form>`;
  }
  // ---------------------------------------------------------------- environnements et déploiements
  const depLabel = s => ({ success: 'Réussi', failed: 'Échec', running: 'En cours', created: 'Créé', blocked: 'En attente d\'approbation', canceled: 'Annulé', skipped: 'Ignoré' }[s] || s);
  const depKind = s => ({ success: 'ok', failed: 'danger', running: 'info', blocked: 'warn', canceled: 'n', skipped: 'n', created: 'n' }[s] || 'n');
  function vEnvs() {
    const envs = Object.values(gl().envs);
    return head('Environnements', 'Les environnements sont les lieux où le code est déployé, par exemple la recette ou la production.', btn('Nouvel environnement', 'noop', { k: 'def' })) + (envs.length ? `<div class="cd-envs">${envs.map(e => { const last = e.deps[e.deps.length - 1]; const okd = e.deps.filter(d => d.status === 'success').slice(-1)[0]; const pe = gl().protEnvs.find(p => p.name === e.name); const pend = e.deps.filter(d => d.status === 'blocked'); return `<article class="cd-env"><header><a href="#" data-act="nav" data-x="envs/${encodeURIComponent(e.name)}"><b>${esc(e.name)}</b></a>${pe ? pill(ic('lock') + 'protégé', 'warn') : ''}${pill(esc({ production: 'Production', staging: 'Préproduction', other: 'Autre' }[e.tier] || e.tier), 'n')}<span class="cd-sp"></span>${e.url ? `<a class="cd-btn cd-btn-def cd-sm" href="#" data-act="noop" title="${esc(e.url)}">${ic('ext')}<span>Ouvrir</span></a>` : ''}</header>
        ${pend.length ? alertBox('warning', `${pend.length} déploiement${pend.length > 1 ? 's' : ''} en attente d'approbation. ${btn('Examiner', 'nav', { x: 'envs/' + encodeURIComponent(e.name), k: 'link', sm: 1 })}`) : ''}
        <div class="cd-envr"><div><small>Dernier déploiement</small>${last ? `<p>${pill(esc(depLabel(last.status)), depKind(last.status))} #${last.iid} · <code class="cd-sha">${short(last.sha)}</code> · ${esc(T.ago(L, last.at))} · ${av(last.user)}</p>` : '<p class="cd-mut">Aucun</p>'}</div><div><small>Dernier déploiement réussi</small>${okd ? `<p>#${okd.iid} · <code class="cd-sha">${short(okd.sha)}</code> ${esc((L.git.objs[okd.sha] || { msg: '' }).msg.split('\n')[0])}</p>` : '<p class="cd-mut">Aucun</p>'}</div></div></article>`; }).join('')}</div>` : `<div class="cd-empty"><h2>Aucun environnement</h2><p>Un environnement est créé automatiquement quand une tâche avec le mot-clé <code>environment</code> s'exécute.</p></div>`);
  }
  function vEnv(name) {
    const e = gl().envs[name]; if (!e) return alertBox('danger', 'Environnement introuvable.');
    const pe = gl().protEnvs.find(p => p.name === name);
    const deps = e.deps.slice().reverse();
    return `<div class="cd-ph"><div><h1>${esc(name)} ${pe ? pill(ic('lock') + 'protégé', 'warn') : ''}</h1><p>${e.url ? `URL : <code>${esc(e.url)}</code> · ` : ''}Niveau : ${esc({ production: 'production', staging: 'préproduction', other: 'autre' }[e.tier] || e.tier)}${pe ? ` · ${pe.required} approbation${pe.required > 1 ? 's' : ''} requise${pe.required > 1 ? 's' : ''} pour déployer` : ''}</p></div><div class="cd-pha">${btn('Arrêter', 'noop', { k: 'def', dis: true })}</div></div>
      <div class="cd-deps">${deps.map(d => { const jb = CD.jobById(L, d.job); const okA = d.approvals.filter(a => a.status === 'approved'); const canAct = d.status === 'blocked'; const canRedeploy = d.status === 'success' && jb && !jb.job.retried && e.deps[e.deps.length - 1] !== d; const o = L.git.objs[d.sha] || { msg: '' };
        return `<article class="cd-dep cd-dep-${depKind(d.status)}"><header>${pill(esc(depLabel(d.status)), depKind(d.status))}<b>#${d.iid}</b><code class="cd-sha">${short(d.sha)}</code><span class="cd-dmsg">${esc(o.msg.split('\n')[0])}</span><span class="cd-sp"></span>${jb ? `<a href="#" data-act="nav" data-x="jobs/${jb.job.id}">${esc(jb.job.name)} (#${jb.job.id})</a>` : ''}</header>
          <div class="cd-depb"><span>${ic('branch')}${esc(d.ref)}</span><span>Déclenché par ${who(d.user)}</span><span>${esc(T.ago(L, d.at))}</span>${d.required ? `<span>${ic('thumb')}Approbations : ${okA.length}/${d.required}${d.approvals.length ? ' (' + d.approvals.map(a => esc((CD.PEOPLE[a.user] || {}).full) + (a.status === 'rejected' ? ' a rejeté' : '')).join(', ') + ')' : ''}</span>` : ''}</div>
          ${canAct ? `<div class="cd-approve">${ic('lock')}<div><b>Approbation de déploiement requise</b><small>${d.user === ME && !gl().settings.triggererApproves ? 'Tu as déclenché ce déploiement : un autre approbateur doit le valider.' : 'Les mainteneurs peuvent approuver ou rejeter ce déploiement vers un environnement protégé.'}</small><label>Commentaire (facultatif)<input data-f="depnote" value="${esc(V.depNote || '')}" placeholder="Ex. : vérifié en recette, fenêtre de 18 h"></label></div><div class="cd-fact">${btn('Approuver', 'depok', { x: d.id, k: 'conf', sm: 1 })}${btn('Rejeter', 'depko', { x: d.id, k: 'danger', sm: 1 })}</div></div>` : ''}
          ${jb && jb.job.status === 'manual' && !canAct ? `<div class="cd-fact">${btn('Lancer ' + esc(jb.job.name), 'play', { x: jb.job.id, k: 'conf', sm: 1, ic: 'play' })}</div>` : ''}
          ${canRedeploy ? `<div class="cd-fact">${btn('Redéployer', 'redeploy', { x: d.id, k: 'def', sm: 1, ic: 'retry' })}<small class="cd-mut">Revenir à ce commit : relance la tâche de déploiement d'origine.</small></div>` : ''}</article>`; }).join('') || '<p class="cd-mut">Aucun déploiement.</p>'}</div>`;
  }
  // ---------------------------------------------------------------- paramètres
  function vSetGen() {
    return head('Général', '') + section('gen', 'Nommage, description, sujets', 'Mettre à jour le nom, la description et l\'avatar du projet.', `<div class="cd-form"><label>Nom du projet<input value="serveurs" readonly></label><label>ID du projet<input value="42" readonly></label><label>Description du projet (facultatif)<textarea rows="2" readonly>Automatisation des serveurs d'Aurora (Ansible) et livraison par pipeline.</textarea></label></div>`) +
      section('vis', 'Visibilité, fonctionnalités du projet, autorisations', 'Choisir la visibilité du projet et les fonctionnalités activées.', `<div class="cd-form"><label>Visibilité du projet${sel('vis', [['private', 'Privé : l\'accès au projet doit être accordé explicitement à chaque membre.']], 'private')}</label>${toggle('noop1', true, 'Dépôt', 'Afficher et modifier les fichiers de ce projet.', true)}${toggle('noop2', true, 'CI/CD', 'Compiler, tester et déployer les modifications.', true)}${toggle('noop3', true, 'Environnements', 'Toutes les tâches de déploiement d\'un environnement.', true)}</div>`);
  }
  function vSetRepo() {
    const rows = gl().protected;
    const add = V.pbForm || { name: '', merge: 'maintainers', push: 'maintainers', force: false };
    return head('Dépôt', '') + section('pb', 'Branches protégées', 'Empêche la création, la modification, le push forcé et la suppression des branches par des utilisateurs non autorisés.', `
      <div class="cd-card"><h4>Protéger une branche</h4><div class="cd-form cd-grid3"><label>Branche${sel('pbname', [['', 'Sélectionner une branche ou un motif'], ...Object.keys(gl().refs).filter(b => !rows.some(r => r.name === b)).map(b => [b, b]), ['release/*', 'release/* (motif)']], add.name)}</label><label>Autorisé à fusionner${sel('pbmerge', [['maintainers', 'Mainteneurs'], ['developers', 'Développeurs + mainteneurs'], ['none', 'Personne']], add.merge)}</label><label>Autorisé à pousser et fusionner${sel('pbpush', [['maintainers', 'Mainteneurs'], ['developers', 'Développeurs + mainteneurs'], ['none', 'Personne']], add.push)}</label></div>${toggle('pbforce', add.force, 'Autoriser le push forcé', 'Permet à tous les utilisateurs autorisés à pousser de forcer le push.')}<div class="cd-fact">${btn('Protéger', 'pbadd', { k: 'conf', dis: !add.name })}</div></div>
      ${table('pbt', { rows, cols: [
        { h: 'Branche', f: r => `<b>${esc(r.name)}</b> ${r.name === 'main' ? pill('par défaut', 'info') : ''}` },
        { h: 'Autorisé à fusionner', f: r => sel('pbm:' + r.name, [['maintainers', 'Mainteneurs'], ['developers', 'Développeurs + mainteneurs'], ['none', 'Personne']], r.merge, 'Autorisé à fusionner') },
        { h: 'Autorisé à pousser et fusionner', f: r => sel('pbp:' + r.name, [['maintainers', 'Mainteneurs'], ['developers', 'Développeurs + mainteneurs'], ['none', 'Personne']], r.push, 'Autorisé à pousser et fusionner') },
        { h: 'Autoriser le push forcé', f: r => `<label class="cd-tg cd-tg-sm"><input type="checkbox" data-f="pbf:${esc(r.name)}"${r.force ? ' checked' : ''} aria-label="Autoriser le push forcé sur ${esc(r.name)}"><span class="cd-tgk" aria-hidden="true"></span></label>` },
        { h: '', f: r => btn('Ne plus protéger', 'pbdel', { x: r.name, k: 'danger', sm: 1 }) }], empty: 'Aucune branche protégée.' })}`) +
      section('mirror', 'Mise en miroir des dépôts', 'Configure la mise en miroir automatique avec un autre dépôt (par exemple la copie GitHub d\'Ondalis).', `<p class="cd-mut">Aucun miroir configuré. La synchronisation avec la copie GitHub sera mise en place après validation du workflow GitHub Actions.</p>`);
  }
  function vSetMr() {
    const s = gl().settings;
    return head('Requêtes de fusion', '') + `<form class="cd-form" data-form="mrset">${section('mrset', 'Méthode de fusion et vérifications', 'Choisis la façon dont les requêtes de fusion sont fusionnées et les conditions à remplir.', `
      <fieldset><legend>Méthode de fusion</legend><label class="cd-rad"><input type="radio" name="mm" checked><span><b>Commit de fusion</b><small>Chaque fusion crée un commit de fusion.</small></span></label><label class="cd-rad"><input type="radio" name="mm" disabled><span><b>Commit de fusion avec historique semi-linéaire</b><small>La fusion n'est possible que si la branche source est à jour.</small></span></label></fieldset>
      <fieldset><legend>Vérifications avant fusion</legend>${chk('s_must', s.mustSucceed, 'Les pipelines doivent réussir', 'Les requêtes de fusion ne peuvent être fusionnées que si le dernier pipeline a réussi.')}${chk('s_threads', s.resolveThreads, 'Tous les fils de discussion doivent être résolus')}</fieldset>
      <fieldset><legend>Options de fusion</legend>${chk('s_rm', s.removeSource, 'Activer « Supprimer la branche source » par défaut')}</fieldset>`)}
      ${section('appr', 'Approbations des requêtes de fusion', 'Définis les approbations nécessaires avant de fusionner.', `<div class="cd-tw"><table class="cd-t"><thead><tr><th>Règle</th><th>Approbateurs</th><th>Approbations requises</th></tr></thead><tbody><tr><td><b>Tous les membres éligibles</b></td><td class="cd-mut">Développeurs, mainteneurs et propriétaires</td><td><input type="number" min="0" max="5" class="cd-num" data-f="s_appr" value="${esc(s.approvals)}" aria-label="Approbations requises"></td></tr></tbody></table></div>
      <fieldset><legend>Paramètres d'approbation</legend>${chk('s_author', s.preventAuthor, 'Empêcher l\'approbation par l\'auteur')}${chk('s_reset', true, 'Retirer toutes les approbations quand des commits sont ajoutés à la branche source', '', true)}</fieldset>`)}
      <div class="cd-fact">${btn('Enregistrer les modifications', 'savemr', { k: 'conf' })}</div></form>`;
  }
  function vSetCicd() {
    const vars = gl().vars; const rn = gl().runners;
    const varRows = table('vt', { rows: vars, search: r => r.key, ph: 'Rechercher une variable', cols: [
      { h: 'Clé', f: r => `<code class="cd-key">${esc(r.key)}</code>${r.desc ? `<small class="cd-mut">${esc(r.desc)}</small>` : ''}<div class="cd-attrs">${r.protected ? pill('Protégée', 'n') : ''}${r.masked ? pill(r.hidden ? 'Masquée et cachée' : 'Masquée', 'n') : pill('Visible', 'n')}${r.expand === false ? '' : pill('Développée', 'n')}</div>`, s: r => r.key },
      { h: 'Valeur', f: r => r.hidden ? '<span class="cd-mut">Cachée</span>' : `<code class="cd-val">${V.reveal[r.key] ? esc(r.value.length > 40 ? r.value.slice(0, 40) + '…' : r.value) : '*****'}</code>${btn('', 'reveal', { x: r.key, sm: 1, k: 'ghost', ic: V.reveal[r.key] ? 'eyeoff' : 'eye', aria: V.reveal[r.key] ? 'Masquer la valeur' : 'Afficher la valeur' })}` },
      { h: 'Type', f: r => r.type === 'file' ? 'Fichier' : 'Variable' },
      { h: 'Environnements', f: r => r.scope === '*' ? 'Tous (par défaut)' : `<code>${esc(r.scope)}</code>` },
      { h: 'Actions', f: r => `${btn('', 'varedit', { x: r.key + '|' + r.scope, sm: 1, k: 'def', ic: 'edit', aria: 'Modifier ' + r.key })}${btn('', 'vardel', { x: r.key + '|' + r.scope, sm: 1, k: 'def', ic: 'trash', aria: 'Supprimer ' + r.key })}` }], empty: 'Aucune variable n\'a encore été ajoutée.' });
    const pf = V.peForm || { name: '', deploy: 'maintainers', approvers: 'maintainers', required: 1 };
    const envOpts = Object.keys(gl().envs).filter(n => !gl().protEnvs.some(p => p.name === n));
    return head('CI/CD', '') +
      section('vars', `Variables <i class="cd-cnt">${vars.length}</i>`, 'Les variables stockent des informations (mots de passe, clés) utilisées par les tâches. Une variable <b>protégée</b> n\'est exposée qu\'aux pipelines des branches et étiquettes protégées ; une variable <b>masquée</b> est remplacée par [MASKED] dans les journaux.', `<div class="cd-secact">${btn('Ajouter une variable', 'varadd', { k: 'def', sm: 1 })}</div>${varRows}`) +
      section('penv', 'Environnements protégés', 'Seuls les utilisateurs autorisés peuvent déployer vers un environnement protégé ; des approbations peuvent être exigées avant chaque déploiement.', `
        <div class="cd-card"><h4>Protéger un environnement</h4><div class="cd-form cd-grid3"><label>Sélectionner un environnement${sel('pename', [['', 'Sélectionner un environnement'], ...envOpts.map(n => [n, n])], pf.name)}</label><label>Autorisé(s) à déployer${sel('pedeploy', [['maintainers', 'Mainteneurs'], ['developers', 'Développeurs + mainteneurs']], pf.deploy)}</label><label>Approbations requises${sel('pereq', [[0, '0'], [1, '1'], [2, '2']], pf.required)}</label></div><p class="cd-mut cd-small">Approbateurs : mainteneurs du projet. La personne qui déclenche un déploiement ne peut pas l'approuver elle-même.</p><div class="cd-fact">${btn('Protéger', 'peadd', { k: 'conf', dis: !pf.name })}</div></div>
        ${table('pet', { rows: gl().protEnvs, cols: [{ h: 'Environnement', f: r => `<b>${esc(r.name)}</b>` }, { h: 'Autorisé(s) à déployer', f: r => esc(LEVEL_FR[r.deploy] || r.deploy) }, { h: 'Approbateurs', f: r => esc(LEVEL_FR[r.approvers] || r.approvers) }, { h: 'Approbations requises', f: r => `<input type="number" min="0" max="5" class="cd-num" data-f="per:${esc(r.name)}" value="${esc(r.required)}" aria-label="Approbations requises pour ${esc(r.name)}">` }, { h: '', f: r => btn('Ne plus protéger', 'pedel', { x: r.name, k: 'danger', sm: 1 }) }], empty: 'Aucun environnement protégé.' })}`) +
      section('runners', `Runners <i class="cd-cnt">${rn.length}</i>`, 'Les runners exécutent les tâches. Un runner <b>protégé</b> ne prend que les tâches des branches protégées : c\'est lui qui doit porter les accès à la production.', `<div class="cd-runners">${rn.map(r => `<article class="cd-run"><header>${ic('runner')}<span class="cd-dot ${r.paused ? 'cd-doff' : 'cd-don'}" title="${r.paused ? 'Suspendu' : 'En ligne'}"></span><b>#${r.id} (${esc(r.desc)})</b>${r.protected ? pill(ic('lock') + 'protégé', 'warn') : ''}${r.paused ? pill('suspendu', 'n') : pill('en ligne', 'ok')}<span class="cd-sp"></span>${btn('', 'nav', { x: 'runners/' + r.id, sm: 1, k: 'def', ic: 'edit', aria: 'Modifier le runner ' + r.desc })}</header><p><small>Version ${esc(CD.RUNNER_VER)} · exécuteur ${esc(r.executor)} · ${esc(r.host)} (${esc(r.ip)})</small></p><p>${r.tags.map(t => pill(esc(t), 'n')).join(' ')}${r.untagged ? pill('tâches non étiquetées', 'n') : ''}</p><p class="cd-mut cd-small">Joint : ${r.reach.map(x => x === 'prod' ? 'production' : x).join(', ')}</p></article>`).join('')}</div>`) +
      section('gen2', 'Pipelines généraux', 'Personnalise la configuration CI/CD et le délai d\'expiration des tâches.', `<div class="cd-form"><label>Fichier de configuration CI/CD<input value=".gitlab-ci.yml" readonly></label><label>Délai d'expiration<input value="1h" readonly></label>${chk('noop4', true, 'Annuler automatiquement les pipelines redondants', '', true)}</div>`);
  }
  function vRunner(id) {
    const r = gl().runners.find(x => x.id === id); if (!r) return alertBox('danger', 'Runner introuvable.');
    const f = V.rf && V.rf.id === id ? V.rf : (V.rf = { id, desc: r.desc, paused: r.paused, protected: r.protected, untagged: r.untagged, tags: r.tags.join(', ') });
    return head(`Runner #${r.id} (${esc(r.desc)})`, `Runner de projet · ${esc(r.host)} · gitlab-runner ${esc(CD.RUNNER_VER)}`) + `<form class="cd-form cd-narrow" data-form="runner"><label>Description du runner<input data-f="rdesc" value="${esc(f.desc)}"></label>
      <fieldset><legend>Configuration (facultatif)</legend>${chk('rpaused', f.paused, 'Suspendu', 'Arrête le runner : il n\'accepte plus de nouvelles tâches.')}${chk('rprot', f.protected, 'Protégé', 'Utilise le runner uniquement sur les pipelines des branches protégées.')}${chk('runtag', f.untagged, 'Exécuter les tâches non étiquetées', 'Utilise le runner pour les tâches sans étiquette, en plus des tâches étiquetées.')}${chk('rlock', true, 'Verrouiller sur les projets actuels', 'Le runner ne peut pas être affecté à d\'autres projets.', true)}</fieldset>
      <label>Étiquettes<input data-f="rtags" value="${esc(f.tags)}" aria-describedby="rtaghelp"><small id="rtaghelp">Séparées par des virgules. Les tâches ne sont prises que si toutes leurs étiquettes sont présentes.</small></label>
      <label>Délai d'expiration maximal d'une tâche<input value="" placeholder="Ex. : 2h" readonly></label>
      <div class="cd-fact">${btn('Enregistrer les modifications', 'rsave', { x: id, k: 'conf' })}${btn('Annuler', 'nav', { x: 'set-cicd', k: 'def' })}</div></form>`;
  }

  // ---------------------------------------------------------------- fenêtres modales
  function modalHtml() {
    const m = V.modal; let title = '', body = '', foot = '';
    if (m.k === 'var') {
      const v = m.v; title = m.edit ? 'Modifier la variable' : 'Ajouter une variable';
      body = `<div class="cd-form">${m.err ? alertBox('danger', esc(m.err)) : ''}<label>Type${sel('mv_type', [['variable', 'Variable (par défaut)'], ['file', 'Fichier']], v.type)}</label><label>Environnements${sel('mv_scope', [['*', 'Tous (par défaut)'], ...Object.keys(gl().envs).map(n => [n, n])], v.scope)}</label>
        <fieldset><legend>Visibilité</legend><label class="cd-rad"><input type="radio" name="mvis" data-f="mv_vis" value="visible"${!v.masked ? ' checked' : ''}><span><b>Visible</b><small>Peut être vue dans les journaux des tâches.</small></span></label><label class="cd-rad"><input type="radio" name="mvis" data-f="mv_vis" value="masked"${v.masked && !v.hidden ? ' checked' : ''}><span><b>Masquée</b><small>Remplacée par [MASKED] dans les journaux. La valeur doit faire au moins 8 caractères sans espace.</small></span></label><label class="cd-rad"><input type="radio" name="mvis" data-f="mv_vis" value="hidden"${v.hidden ? ' checked' : ''}${m.edit ? ' disabled' : ''}><span><b>Masquée et cachée</b><small>Masquée dans les journaux et jamais révélée dans les paramètres après sa création.</small></span></label></fieldset>
        <fieldset><legend>Indicateurs</legend>${chk('mv_prot', v.protected, 'Protéger la variable', 'Exporte la variable uniquement vers les pipelines des branches et étiquettes protégées.')}${chk('mv_exp', v.expand !== false, 'Développer la référence de variable', 'Le caractère $ est traité comme le début d\'une référence à une autre variable.')}</fieldset>
        <label>Description (facultatif)<input data-f="mv_desc" value="${esc(v.desc || '')}" maxlength="255"></label><label>Clé<input data-f="mv_key" value="${esc(v.key)}" ${m.edit ? 'readonly' : ''} autocomplete="off" spellcheck="false"></label><label>Valeur<textarea data-f="mv_val" rows="3" spellcheck="false" autocomplete="off">${esc(v.value)}</textarea></label></div>`;
      foot = `${btn('Annuler', 'mclose', { k: 'def' })}${btn(m.edit ? 'Modifier la variable' : 'Ajouter une variable', 'varsave', { k: 'conf' })}`;
    } else if (m.k === 'confirm') { title = m.title; body = `<p>${m.text}</p>`; foot = `${btn('Annuler', 'mclose', { k: 'def' })}${btn(m.ok, 'mok', { k: m.danger ? 'danger' : 'conf' })}`; }
    else if (m.k === 'runpipe') { title = 'Exécuter le pipeline'; body = `<div class="cd-form"><label>Exécuter pour la branche ou l'étiquette${sel('rp_ref', Object.keys(gl().refs).sort().map(b => [b, b]), m.ref || 'main')}</label><p class="cd-mut cd-small">Les règles (<code>rules</code>) du fichier sont évaluées avec <code>CI_PIPELINE_SOURCE=web</code>.</p></div>`; foot = `${btn('Annuler', 'mclose', { k: 'def' })}${btn('Exécuter le pipeline', 'rpok', { k: 'conf' })}`; }
    else if (m.k === 'newmr') { const brs = Object.keys(gl().refs).filter(b => b !== 'main' && !gl().mrs.some(q => q.src === b && q.state === 'opened')); title = 'Nouvelle requête de fusion'; body = `<div class="cd-form">${brs.length ? `<label>Branche source${sel('nm_src', brs.map(b => [b, b]), m.src || brs[0])}</label><label>Branche cible${sel('nm_tgt', [['main', 'main']], 'main')}</label><label>Titre<input data-f="nm_title" value="${esc(m.title || '')}"></label>` : alertBox('info', 'Aucune branche sans requête de fusion ouverte. Pousse d\'abord une branche depuis le terminal (<code>git push -u origin …</code>).')}</div>`; foot = `${btn('Annuler', 'mclose', { k: 'def' })}${btn('Créer la requête de fusion', 'nmok', { k: 'conf', dis: !brs.length })}`; }
    return `<div class="cd-ovl" data-act="mbg"><div class="cd-modal" role="dialog" aria-modal="true" aria-labelledby="cd-mt"><header><h2 id="cd-mt">${title}</h2>${btn('', 'mclose', { k: 'ghost', sm: 1, ic: 'x', aria: 'Fermer' })}</header><div class="cd-mb">${body}</div><footer>${foot}</footer></div></div>`;
  }

  // ---------------------------------------------------------------- actions
  const guard = fn => { try { fn(); } catch (e) { console.error(e); V.notice = ['danger', 'Une erreur inattendue s\'est produite.']; render(); } };
  const notice = (k, h) => { V.notice = [k, h]; };
  const errMsg = e => esc(String(e).replace(/^\d{3} [A-Za-z ]+ - /, ''));
  const ACT = {
    noop: () => {}, side: () => { V.side = !V.side; render(); },
    nav: x => { if (x === 'arbre') V.dir = ''; if (/^mr\//.test(x)) V.mrTab = 'apercu'; if (/^pipelines\//.test(x)) V.pipeTab = 'graphe'; if (x === 'editeur') { V.ed = null; V.edVal = null; } if (/^runners\//.test(x)) V.rf = null; nav(x); },
    grp: x => { V.open[x] = !(V.open[x] || SEC_OF(route()) === x); render(); },
    exp: x => { V.exp[x] = !V.exp[x]; render(); },
    sort: x => { const [id, i] = x.split(':'); const t = tb(id); t.sort = t.sort && t.sort[0] === Number(i) ? [Number(i), !t.sort[1]] : [Number(i), false]; render(); },
    dismiss: () => { V.notice = null; render(); },
    clone: () => { V.clone = !V.clone; render(); },
    cd: x => { V.dir = x; if (route() !== 'arbre') nav('arbre'); else render(); },
    copyblob: () => toast('Contenu copié dans le presse-papiers'),
    mrlist: x => { V.mrList = x; render(); }, mrtab: x => { V.mrTab = x; render(); }, pipetab: x => { V.pipeTab = x; render(); }, pf: x => { V.pf = x; render(); }, edtab: x => { V.edTab = x; render(); },
    lograw: () => { V.logRaw = !V.logRaw; render(); },
    mrapprove: x => { const r = CD.mrApprove(L, x, ME); if (r.err) notice('danger', r.err === '401 Unauthorized' ? 'Tu ne peux pas approuver cette requête de fusion (auteur ou approbation déjà donnée).' : errMsg(r.err)); else { L.ev.push({ n: 'console-approve', iid: Number(x) }); toast(`Requête de fusion !${x} approuvée`); } changed(); render(); },
    mrunapprove: x => { const m = gl().mrs.find(q => q.iid === Number(x)); if (m) { m.approvals = m.approvals.filter(u => u !== ME); m.notes.push({ who: ME, at: T.now(L), body: 'a révoqué son approbation', sys: true }); } changed(); render(); },
    mrmerge: x => { const m = gl().mrs.find(q => q.iid === Number(x)); const rmEl = el.querySelector('[data-f="mrrm"]'); if (m && rmEl) m.removeSource = rmEl.checked; const r = CD.mrMerge(L, x, ME); if (r.err) notice('danger', `Fusion impossible : ${esc(r.err)}`); else { notice('success', `Requête de fusion !${x} fusionnée dans <code>${esc(r.mr.tgt)}</code>.${r.pipe ? ` Pipeline <a href="#" data-act="nav" data-x="pipelines/${r.pipe.id}">#${r.pipe.id}</a> lancé sur ${esc(r.mr.tgt)}.` : ''}`); L.ev.push({ n: 'console-merge', iid: Number(x) }); } changed(); render(); },
    mrauto: x => { const m = gl().mrs.find(q => q.iid === Number(x)); if (m) m.autoMerge = true; toast('Fusion automatique définie'); changed(); render(); },
    mrnote: x => { const m = gl().mrs.find(q => q.iid === Number(x)); const t = (V.note || '').trim(); if (!m || !t) return; m.notes.push({ who: ME, at: T.now(L), body: t }); V.note = ''; changed(); render(); },
    newmr: () => { V.modal = { k: 'newmr' }; render(); },
    nmok: () => { const src = (el.querySelector('[data-f="nm_src"]') || {}).value; const title = ((el.querySelector('[data-f="nm_title"]') || {}).value || '').trim() || (L.git.objs[gl().refs[src]] || { msg: src }).msg.split('\n')[0]; if (!src) return; const m = CD.mrCreate(L, src, 'main', title, '', ME); V.modal = null; changed(); nav('mr/' + m.iid); },
    play: x => { const r = CD.jobPlay(L, x, ME); if (r.err) { notice(r.approval ? 'warning' : 'danger', esc(r.err) + (r.approval ? ` ${btn('Voir l\'environnement', 'nav', { x: 'envs/' + encodeURIComponent(CD.jobById(L, x).job.env.name), k: 'link', sm: 1 })}` : '')); changed(); render(); return; } L.ev.push({ n: 'job-play', id: r.job.id, name: r.job.name, console: true }); changed(); nav('jobs/' + r.job.id); },
    retry: x => { const r = CD.jobRetry(L, x, ME); if (r.err) { notice('danger', esc(r.err)); render(); return; } L.ev.push({ n: 'job-retry', id: r.job.id, name: r.job.name, console: true }); changed(); nav('jobs/' + r.job.id); },
    piperetry: x => { const p = gl().pipes.find(q => q.id === Number(x)); if (!p) return; for (const j of p.jobs.filter(q => q.status === 'failed' && !q.retried)) CD.jobRetry(L, j.id, ME); changed(); render(); toast('Tâches en échec relancées'); },
    runpipe: () => { V.modal = { k: 'runpipe' }; render(); },
    rpok: () => { const ref = (el.querySelector('[data-f="rp_ref"]') || {}).value || 'main'; const p = CD.createPipeline(L, ref, gl().refs[ref], 'web', null, ME); V.modal = null; if (!p) { notice('warning', 'Le pipeline n\'a pas été créé : les règles (<code>rules</code> / <code>workflow</code>) n\'ont ajouté aucune tâche pour cette source.'); changed(); render(); return; } changed(); nav('pipelines/' + p.id); },
    depok: x => { const r = CD.depApprove(L, x, ME, 'approved'); if (r.err) notice('danger', errMsg(r.err)); else { if (V.depNote) r.dep.approvals[r.dep.approvals.length - 1].comment = V.depNote; V.depNote = ''; notice('success', `Déploiement #${r.dep.iid} approuvé.${r.dep.status === 'created' ? ' Tu peux maintenant lancer la tâche de déploiement.' : ''}`); L.ev.push({ n: 'console-dep-approve', id: r.dep.id }); } changed(); render(); },
    depko: x => { const r = CD.depApprove(L, x, ME, 'rejected'); if (r.err) notice('danger', errMsg(r.err)); else notice('info', `Déploiement #${r.dep.iid} rejeté.`); changed(); render(); },
    redeploy: x => { const d = CD.depById(L, x); if (!d) return; V.modal = { k: 'confirm', title: `Redéployer vers ${esc(d.env.name)} ?`, text: `Cette action relance la tâche qui avait déployé <code class="cd-sha">${short(d.dep.sha)}</code> (déploiement #${d.dep.iid}). C'est un <b>retour arrière</b> : la version actuellement en ligne sera remplacée.${gl().protEnvs.some(p => p.name === d.env.name) ? ' L\'environnement est protégé : le redéploiement devra être approuvé.' : ''}`, ok: 'Redéployer', danger: true, run: () => { const r = CD.jobRetry(L, d.dep.job, ME); if (r.err) { notice('danger', esc(r.err)); return; } L.ev.push({ n: 'redeploy', env: d.env.name, sha: d.dep.sha }); notice(r.blocked ? 'warning' : 'success', r.blocked ? `Redéploiement créé (tâche <a href="#" data-act="nav" data-x="jobs/${r.job.id}">#${r.job.id}</a>) : il attend une approbation.` : `Redéploiement lancé : tâche <a href="#" data-act="nav" data-x="jobs/${r.job.id}">#${r.job.id}</a>.`); } }; render(); },
    mclose: () => { V.modal = null; render(); }, mbg: () => {},
    mok: () => { const m = V.modal; V.modal = null; guard(() => m.run()); changed(); render(); },
    savemr: () => { const g = f => !!(el.querySelector(`[data-f="${f}"]`) || {}).checked; const s = gl().settings; const num = el.querySelector('[data-f="s_appr"]'); if (el.querySelector('[data-f="s_must"]')) { s.mustSucceed = g('s_must'); s.resolveThreads = g('s_threads'); s.removeSource = g('s_rm'); } if (num) { s.approvals = Math.max(0, Math.min(5, Number(num.value) || 0)); s.preventAuthor = g('s_author'); } L.ev.push({ n: 'settings', console: true }); changed(); notice('success', 'Les paramètres du projet « serveurs » ont bien été mis à jour.'); render(); },
    pbadd: () => { const f = V.pbForm; if (!f || !f.name) return; if (gl().protected.some(p => p.name === f.name)) { notice('danger', 'Cette branche est déjà protégée.'); render(); return; } gl().protected.push({ name: f.name, merge: f.merge, push: f.push, force: !!f.force }); V.pbForm = null; L.ev.push({ n: 'prot-branch', name: f.name }); changed(); notice('success', `Branche <code>${esc(f.name)}</code> protégée.`); render(); },
    pbdel: x => { V.modal = { k: 'confirm', title: 'Ne plus protéger la branche ?', text: `La branche <code>${esc(x)}</code> pourra être modifiée, poussée en force et supprimée par tout membre ayant le rôle Développeur.`, ok: 'Ne plus protéger', danger: true, run: () => { gl().protected = gl().protected.filter(p => p.name !== x); notice('info', `La branche <code>${esc(x)}</code> n'est plus protégée.`); } }; render(); },
    varadd: () => { V.modal = { k: 'var', v: { type: 'variable', scope: '*', masked: false, hidden: false, protected: true, expand: true, desc: '', key: '', value: '' } }; render(); },
    varedit: x => { const [k, s] = x.split('|'); const v = gl().vars.find(q => q.key === k && q.scope === s); if (!v) return; V.modal = { k: 'var', edit: true, orig: [k, s], v: Object.assign({}, v, { value: v.hidden ? '' : v.value }) }; render(); },
    vardel: x => { const [k, s] = x.split('|'); V.modal = { k: 'confirm', title: 'Supprimer la variable ?', text: `La variable <code>${esc(k)}</code> sera supprimée. Les tâches qui l'utilisent échoueront.`, ok: 'Supprimer', danger: true, run: () => { gl().vars = gl().vars.filter(q => !(q.key === k && q.scope === s)); notice('info', `Variable <code>${esc(k)}</code> supprimée.`); } }; render(); },
    varsave: () => {
      const m = V.modal; const v = m.v; const q = f => el.querySelector(`[data-f="${f}"]`);
      v.type = q('mv_type').value; v.scope = q('mv_scope').value; v.protected = q('mv_prot').checked; v.expand = q('mv_exp').checked; v.desc = q('mv_desc').value; v.key = q('mv_key').value.trim(); v.value = q('mv_val').value; const vis = (el.querySelector('[data-f="mv_vis"]:checked') || { value: 'visible' }).value; v.masked = vis !== 'visible'; v.hidden = vis === 'hidden' || (m.edit && v.hidden);
      if (!/^[A-Za-z0-9_]{1,255}$/.test(v.key)) { m.err = 'La clé ne peut contenir que des lettres, des chiffres et « _ ».'; render(); return; }
      if (!m.edit && gl().vars.some(x => x.key === v.key && x.scope === v.scope)) { m.err = `(${v.key}) a déjà été utilisée pour cette portée d'environnement.`; render(); return; }
      if (v.masked && (v.value.trim().length < 8 || /\s/.test(v.value.trim()))) { m.err = 'Impossible de masquer cette valeur : elle doit faire au moins 8 caractères, sur une seule ligne et sans espace.'; render(); return; }
      if (!v.value && !(m.edit && v.hidden)) { m.err = 'La valeur ne peut pas être vide.'; render(); return; }
      if (m.edit) { const o = gl().vars.find(x => x.key === m.orig[0] && x.scope === m.orig[1]); const keep = o.hidden && !v.value ? o.value : v.value.replace(/\n$/, ''); Object.assign(o, v, { value: keep }); } else gl().vars.push(Object.assign({}, v, { value: v.value.replace(/\n$/, '') }));
      L.ev.push({ n: 'var-set', key: v.key, protected: v.protected, masked: v.masked, scope: v.scope, type: v.type, console: true });
      V.modal = null; changed(); notice('success', `Variable <code>${esc(v.key)}</code> ${m.edit ? 'mise à jour' : 'ajoutée'}.`); render();
    },
    reveal: x => { V.reveal[x] = !V.reveal[x]; render(); },
    peadd: () => { const f = V.peForm; if (!f || !f.name) return; gl().protEnvs.push({ name: f.name, deploy: f.deploy, approvers: 'maintainers', required: Number(f.required) }); L.ev.push({ n: 'prot-env', name: f.name, required: Number(f.required), console: true }); V.peForm = null; changed(); notice('success', `Environnement <code>${esc(f.name)}</code> protégé.`); render(); },
    pedel: x => { V.modal = { k: 'confirm', title: 'Ne plus protéger l\'environnement ?', text: `Tout développeur pourra déployer vers <code>${esc(x)}</code> sans approbation.`, ok: 'Ne plus protéger', danger: true, run: () => { gl().protEnvs = gl().protEnvs.filter(p => p.name !== x); } }; render(); },
    rsave: x => { const r = gl().runners.find(q => q.id === Number(x)); const f = V.rf; if (!r || !f) return; Object.assign(r, { desc: f.desc.trim() || r.desc, paused: !!f.paused, protected: !!f.protected, untagged: !!f.untagged, tags: String(f.tags).split(',').map(t => t.trim()).filter(Boolean) }); L.ev.push({ n: 'runner-edit', id: r.id, console: true }); V.rf = null; changed(); nav('set-cicd'); notice('success', `Runner #${r.id} (${esc(r.desc)}) mis à jour.`); render(); },
    edval: () => { const cfg = CD.ci.load(V.ed || null); V.edVal = cfg.errors.length ? alertBox('danger', `<b>Invalide</b><ul>${cfg.errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`) : alertBox('success', `<b>Syntaxe correcte.</b> ${Object.keys(cfg.jobs).length} tâche${Object.keys(cfg.jobs).length > 1 ? 's' : ''} dans ${cfg.stages.filter(s => Object.values(cfg.jobs).some(j => j.stage === s)).length} étape${cfg.stages.length > 1 ? 's' : ''}. Simulation d'un pipeline sur <code>main</code> (source <code>push</code>) : ${Object.values(cfg.jobs).filter(j => !Array.isArray(j.rules) || CD.ciExpr && j.rules.some(r => r.if == null || CD.ciExpr(r.if, CD.predefVars(L, 'main', gl().refs.main, 'push', null)))).map(j => `<code>${esc(j.name)}</code>`).join(', ')}.`); L.ev.push({ n: 'ci-lint', ok: !cfg.errors.length, console: true }); changed(); render(); },
    edreset: () => { V.ed = null; V.edVal = null; render(); },
    edcommit: () => {
      const target = (V.edTarget || (CD.isProt(L, V.edBr || 'main') ? 'ci/mise-a-jour-pipeline' : (V.edBr || 'main'))).trim(); const msg = (V.edMsg || 'Mise à jour du fichier .gitlab-ci.yml').trim(); const from = gl().refs[V.edBr || 'main'];
      if (!/^[\w./-]+$/.test(target)) { notice('danger', 'Nom de branche invalide.'); render(); return; }
      if (!CD.canPush(L, target, ME)) { notice('danger', `Tu n'es pas autorisé à pousser vers la branche protégée <code>${esc(target)}</code>. Choisis une nouvelle branche et crée une requête de fusion.`); render(); return; }
      const base = gl().refs[target] || from; const tree = Object.assign({}, G0.tree(L, base), { '.gitlab-ci.yml': V.ed.endsWith('\n') ? V.ed : V.ed + '\n' });
      L.clock += 30; const sha = G0.commit(L, msg, ME, tree, [base]);
      const res = CD.glPush(L, target, sha, ME, { create: V.edMr !== false && target !== 'main', target: 'main', title: msg });
      L.ev.push({ n: 'console-commit', branch: target, sha }); V.ed = null; V.edBr = target; changed();
      notice('success', `Modifications validées sur <code>${esc(target)}</code>.${res.mr ? ` Requête de fusion <a href="#" data-act="nav" data-x="mr/${res.mr.iid}">!${res.mr.iid}</a> créée.` : ''}${res.pipe ? ` Pipeline <a href="#" data-act="nav" data-x="pipelines/${res.pipe.id}">#${res.pipe.id}</a>.` : ''}`); render();
    },
  };
  // ---------------------------------------------------------------- événements
  el.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t || !el.contains(t) || t.disabled) return; const a = t.dataset.act; if (a === 'mbg' && e.target !== t) return; if (a === 'mbg') { V.modal = null; render(); return; } if (ACT[a]) { e.preventDefault(); if (a === 'nav' && t.dataset.dir != null) { V.dir = t.dataset.dir; nav('arbre'); return; } guard(() => ACT[a](t.dataset.x)); } });
  el.addEventListener('keydown', e => { if (e.key === 'Escape' && V.modal) { e.preventDefault(); V.modal = null; render(); } if (e.key === 'Tab' && V.modal) { const m = el.querySelector('.cd-modal'); const f = m ? [...m.querySelectorAll('button:not([disabled]),input:not([disabled]),select,textarea')] : []; if (f.length) { const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } } } if (e.key === 'Enter' && e.target.matches('[data-f="gsearch"]')) { const q = e.target.value.toLowerCase(); const hit = [['pipelines', 'pipeline'], ['mr', 'fusion'], ['envs', 'environnement'], ['set-cicd', 'variable'], ['set-cicd', 'runner'], ['set-repo', 'branche protégée'], ['jobs', 'tâche'], ['editeur', 'éditeur'], ['membres', 'membre'], ['commits', 'commit']].find(([, w]) => q.includes(w) || w.includes(q)); if (hit) nav(hit[0]); } });
  el.addEventListener('input', e => { const f = e.target.dataset && e.target.dataset.f; if (!f) return;
    if (f.startsWith('q:')) { const id = f.slice(2); tb(id).q = e.target.value; const pos = e.target.selectionStart; render(); const n = el.querySelector(`[data-f="${f}"]`); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (f === 'ed') { V.ed = e.target.value; V.edVal = null; const st = el.querySelector('.cd-edstat'); if (st) { const cfg = CD.ci.load(V.ed || null); const ok = !cfg.errors.length; st.className = 'cd-edstat ' + (ok ? 'cd-eok' : 'cd-eko'); st.innerHTML = `${ic(ok ? 'ok' : 'fail')}${ok ? 'La configuration du pipeline est valide.' : `Ce fichier de configuration GitLab CI est invalide : ${esc(cfg.errors[0])}`}`; } const b = el.querySelector('[data-act="edcommit"]'); if (b) b.disabled = false; const b2 = el.querySelector('[data-act="edreset"]'); if (b2) b2.disabled = false; return; }
    if (f === 'note') { V.note = e.target.value; return; } if (f === 'depnote') { V.depNote = e.target.value; return; }
    if (f === 'edmsg') { V.edMsg = e.target.value; return; } if (f === 'edtarget') { V.edTarget = e.target.value; return; }
    if (f === 'rdesc') { V.rf.desc = e.target.value; return; } if (f === 'rtags') { V.rf.tags = e.target.value; return; }
  });
  el.addEventListener('change', e => { const f = e.target.dataset && e.target.dataset.f; if (!f) return;
    guard(() => {
      if (f === 'brsel') { V.br = e.target.value; V.dir = ''; nav('arbre'); return; }
      if (f === 'edbr') { V.edBr = e.target.value; V.ed = null; V.edVal = null; V.edTarget = null; render(); return; }
      if (f === 'edmr') { V.edMr = e.target.checked; return; }
      if (f === 'mrrm') { const m = gl().mrs.find(q => q.iid === Number(route().split('/')[1])); if (m) { m.removeSource = e.target.checked; changed(); } return; }
      if (f === 'mrsq') { const m = gl().mrs.find(q => q.iid === Number(route().split('/')[1])); if (m) { m.squash = e.target.checked; changed(); } return; }
      if (f === 'pbname' || f === 'pbmerge' || f === 'pbpush' || f === 'pbforce') { V.pbForm = V.pbForm || { name: '', merge: 'maintainers', push: 'maintainers', force: false }; const k = { pbname: 'name', pbmerge: 'merge', pbpush: 'push', pbforce: 'force' }[f]; V.pbForm[k] = f === 'pbforce' ? e.target.checked : e.target.value; render(); return; }
      if (/^pb[mpf]:/.test(f)) { const name = f.slice(4); const r = gl().protected.find(p => p.name === name); if (!r) return; if (f[2] === 'm') r.merge = e.target.value; else if (f[2] === 'p') r.push = e.target.value; else r.force = e.target.checked; L.ev.push({ n: 'prot-branch', name, console: true }); changed(); toast(`Branche protégée <b>${esc(name)}</b> mise à jour`); render(); return; }
      if (f === 'pename' || f === 'pedeploy' || f === 'pereq') { V.peForm = V.peForm || { name: '', deploy: 'maintainers', required: 1 }; V.peForm[{ pename: 'name', pedeploy: 'deploy', pereq: 'required' }[f]] = e.target.value; render(); return; }
      if (/^per:/.test(f)) { const p = gl().protEnvs.find(q => q.name === f.slice(4)); if (p) { p.required = Math.max(0, Math.min(5, Number(e.target.value) || 0)); changed(); toast(`Approbations requises pour <b>${esc(p.name)}</b> : ${p.required}`); } return; }
      if (f === 'rpaused' || f === 'rprot' || f === 'runtag') { V.rf[{ rpaused: 'paused', rprot: 'protected', runtag: 'untagged' }[f]] = e.target.checked; return; }
    });
  });
  function after(k) {
    if (V.modal) { const m = el.querySelector('.cd-modal input:not([readonly]),.cd-modal textarea,.cd-modal select,.cd-modal button.cd-btn-conf,.cd-modal button.cd-btn-danger'); if (m && !el.querySelector('.cd-modal').contains(document.activeElement)) m.focus(); }
    if (k === 'jobs') { const id = Number(route().split('/')[1]); const x = id && CD.jobById(L, id); if (x) { const key = 'job-' + id + '-' + x.job.status; L.seen = L.seen || {}; if (!L.seen[key]) { L.seen[key] = 1; L.ev.push({ n: 'job-view', id, name: x.job.name, status: x.job.status }); changed(); } } const lg = el.querySelector('.cd-log'); if (lg) lg.scrollTop = lg.scrollHeight; }
  }
  ctx.setUrl(URL_OF(route())); render();
  return { destroy() { alive = false; }, go(r) { L.ui.route = r || 'projet'; V.modal = null; V.notice = null; render(); } };
}
CD.consoles = L => [{ id: 'gitlab', label: 'GitLab · infra/serveurs', url: URL_OF((L.ui && L.ui.route) || 'projet'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.6 20.2 7.3v9.4L12 21.4l-8.2-4.7V7.3z"/><path d="M12 7.8v8.4M8.4 9.9 12 12l3.6-2.1"/></svg>', mount }];
})(typeof window !== 'undefined' ? window : globalThis);
