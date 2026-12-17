/* Uptime · Terraform — console « Atelier » (navigateur simulé) : explorateur de projets et éditeur .tf (coloration HCL,
   diagnostics en direct, formatage canonique), plan (calcul en lecture seule), état (liste, fiche, JSON), backend S3
   (versions, verrous), inventaire AWS (objets gérés / non gérés, dérive, modification « à la main »), graphe de dépendances
   et dépôt git. Partage l'état L avec le terminal adm-ql01 ; chaque mutation appelle ctx.changed(). */
(function (G) {
'use strict';
const TF = G.TF; const { FS, P } = TF; const { isUnk, eq, pad } = TF.util;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const INFRA = TF.HOME + '/infra';
const URL0 = 'https://atelier.aurora.local/';

// ===================================================================== icônes maison
const IC = {
  file: '<path d="M4 1.8h5.2L12.5 5v9.2H4z"/><path d="M9 1.8V5h3.5"/>', dir: '<path d="M1.8 4.2h4.4l1.4 1.6h6.6v7.4H1.8z"/>', dirOpen: '<path d="M1.8 4.2h4.4l1.4 1.6h6.6v1.6"/><path d="M1.8 13.2 3.4 7.4h11l-1.6 5.8z"/>',
  plan: '<path d="M2.5 3h11M2.5 8h7M2.5 13h9"/><circle cx="13" cy="8" r="1.2"/>', state: '<ellipse cx="8" cy="3.8" rx="5.2" ry="2"/><path d="M2.8 3.8v8.4c0 1.1 2.3 2 5.2 2s5.2-.9 5.2-2V3.8"/><path d="M2.8 8c0 1.1 2.3 2 5.2 2s5.2-.9 5.2-2"/>',
  cloud: '<path d="M4.4 12.6a3 3 0 0 1-.3-6 4 4 0 0 1 7.7-.9 2.9 2.9 0 0 1 .4 6.9z"/>', lock: '<rect x="3.2" y="7" width="9.6" height="7" rx="1.2"/><path d="M5.4 7V5a2.6 2.6 0 0 1 5.2 0v2"/>', unlock: '<rect x="3.2" y="7" width="9.6" height="7" rx="1.2"/><path d="M5.4 7V5a2.6 2.6 0 0 1 5-1"/>',
  graph: '<circle cx="3.6" cy="8" r="1.8"/><circle cx="12.4" cy="3.6" r="1.8"/><circle cx="12.4" cy="12.4" r="1.8"/><path d="m5.2 7.2 5.6-2.8M5.2 8.8l5.6 2.8"/>', git: '<circle cx="4" cy="3.6" r="1.6"/><circle cx="4" cy="12.4" r="1.6"/><circle cx="12" cy="6.4" r="1.6"/><path d="M4 5.2v5.6M12 8c0 2.4-2.6 2.8-6.6 3.4"/>',
  save: '<path d="M2.6 2.6h8.6l2.2 2.2v8.6H2.6z"/><path d="M5 2.6v3.6h5V2.6M5 13.4V9.2h6v4.2"/>', wand: '<path d="m2.4 13.6 8-8M9.2 2.4v2M12.8 6.8h2M11.6 3.6l1.4-1.4"/>', plus: '<path d="M8 3v10M3 8h10"/>', trash: '<path d="M3 4.4h10M6.2 4.4V2.6h3.6v1.8M4.4 4.4l.6 9h6l.6-9"/>',
  edit: '<path d="m10.6 2.6 2.8 2.8-7.6 7.6H3v-2.8z"/>', ok: '<circle cx="8" cy="8" r="6"/><path d="m5.2 8.2 1.9 1.9 3.8-4"/>', warn: '<path d="M8 2 14.6 13.6H1.4z"/><path d="M8 6.4v3.4M8 11.6v.1"/>', err: '<circle cx="8" cy="8" r="6"/><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4"/>',
  info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.2v4M8 5v.1"/>', x: '<path d="m4 4 8 8M12 4l-8 8"/>', play: '<path d="M5 3.2v9.6L12.6 8z"/>', search: '<circle cx="7" cy="7" r="4.4"/><path d="m10.4 10.4 3.4 3.4"/>', eye: '<path d="M1.6 8S4 3.6 8 3.6 14.4 8 14.4 8 12 12.4 8 12.4 1.6 8 1.6 8z"/><circle cx="8" cy="8" r="2"/>',
  back: '<path d="M10 3 5 8l5 5"/>', files: '<path d="M5.2 4.4V1.8h5.4l2.8 2.8v7.2h-3"/><path d="M2.6 4.4h5.4l2.4 2.4v7.4H2.6z"/>', blocks: '<path d="M2 2.2h4.6v4.6H2zM9.4 2.2H14v4.6H9.4zM2 9.2h4.6v4.6H2z"/><path d="M9.4 9.2H14v4.6H9.4z" opacity=".55"/>', journal: '<path d="M3 2.4h8.4l1.6 1.6v9.6H3z"/><path d="M5.4 6h5.2M5.4 8.4h5.2M5.4 10.8h3"/>', branch: '<circle cx="4.4" cy="3.4" r="1.4"/><circle cx="4.4" cy="12.6" r="1.4"/><circle cx="11.6" cy="4.6" r="1.4"/><path d="M4.4 4.8v6.4M11.6 6c0 3-4.6 2.4-6.8 5.4"/>', chev: '<path d="m5.6 3.6 4.4 4.4-4.4 4.4"/>', bell: '<path d="M4 11.2V7.4a4 4 0 0 1 8 0v3.8l1.2 1.2H2.8z"/><path d="M6.6 13.8a1.6 1.6 0 0 0 2.8 0"/>', tag: '<path d="M2.2 8.4V2.8h5.6l6 6-5.6 5.6z"/><circle cx="5.2" cy="5.8" r="1"/>', drift: '<path d="M2 10c2-4 4 2 6-2s4 2 6-2"/><path d="M2 13.4h12"/>', sort: '<path d="M5 3v10M2.6 5.4 5 3l2.4 2.4M11 13V3M8.6 10.6 11 13l2.4-2.4"/>',
};
const ic = (n, c) => `<svg class="tf-ic ${c || ''}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
const btn = (label, act, o = {}) => `<button type="button" class="tf-btn${o.pri ? ' tf-pri' : ''}${o.dng ? ' tf-dng' : ''}${o.sm ? ' tf-sm' : ''}${o.ghost ? ' tf-ghost' : ''}" data-act="${act}"${o.x != null ? ` data-x="${esc(o.x)}"` : ''}${o.dis ? ' disabled' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''}>${o.ic ? ic(o.ic) : ''}${label ? `<span>${label}</span>` : ''}</button>`;
const badge = (t, k) => `<span class="tf-bdg tf-b-${k || 'n'}">${t}</span>`;
const alert = (k, html) => `<div class="tf-al tf-al-${k}" role="${k === 'err' ? 'alert' : 'status'}">${ic(k === 'err' ? 'err' : k === 'ok' ? 'ok' : k === 'warn' ? 'warn' : 'info')}<div>${html}</div></div>`;

// ===================================================================== coloration HCL (éditeur et aperçus)
const KW = /^(resource|data|variable|output|locals|module|provider|terraform|moved|import|removed|lifecycle|backend|required_providers|default_tags|validation|check|dynamic|for|in|if|true|false|null)$/;
function hlLine(l) {
  let o = '', i = 0; const n = l.length;
  while (i < n) {
    const c = l[i];
    if (c === '#' || (c === '/' && l[i + 1] === '/')) { o += `<span class="tf-h-cm">${esc(l.slice(i))}</span>`; break; }
    if (c === '"') { let j = i + 1; while (j < n && l[j] !== '"') { if (l[j] === '\\') j++; j++; } const s = l.slice(i, j + 1); o += `<span class="tf-h-st">${esc(s).replace(/\$\{([^}]*)\}/g, '<span class="tf-h-in">${$1}</span>')}</span>`; i = j + 1; continue; }
    if (/[A-Za-z_]/.test(c)) { const m = /^[A-Za-z_][\w-]*/.exec(l.slice(i))[0]; const rest = l.slice(i + m.length); let cls = KW.test(m) ? 'tf-h-kw' : /^\s*=(?!=)/.test(rest) ? 'tf-h-at' : /^\s*\(/.test(rest) ? 'tf-h-fn' : /^(var|local|module|data|each|count|path|terraform)$/.test(m) ? 'tf-h-rf' : ''; o += cls ? `<span class="${cls}">${esc(m)}</span>` : esc(m); i += m.length; continue; }
    if (/[0-9]/.test(c)) { const m = /^[0-9.]+/.exec(l.slice(i))[0]; o += `<span class="tf-h-nb">${m}</span>`; i += m.length; continue; }
    if (/[{}[\]()]/.test(c)) { o += `<span class="tf-h-br">${esc(c)}</span>`; i++; continue; }
    o += esc(c); i++;
  }
  return o;
}
const hl = src => String(src).split('\n').map(hlLine).join('\n');
TF.hlHcl = hl;
const planCls = l => /^\s*# /.test(l) ? 'tf-p-hd' : /^\s*(\+\/-|-\/\+) /.test(l) ? 'tf-p-rp' : /^\s*\+ /.test(l) ? 'tf-p-add' : /^\s*~ /.test(l) ? 'tf-p-chg' : /^\s*- /.test(l) ? 'tf-p-del' : /^(Plan:|Changes to Outputs:|No changes)/.test(l) ? 'tf-p-sum' : /^│ Error/.test(l) ? 'tf-p-err' : /^[╷│╵]/.test(l) ? 'tf-p-box' : '';
const planHtml = txt => String(txt).split('\n').map(l => `<span class="${planCls(l)}">${esc(l) || ' '}</span>`).join('\n');

// ===================================================================== modèle : projets, gestion, dérive
function projects(L) { return FS.ls(L, INFRA).filter(n => n[0] !== '.' && FS.isDir(L, INFRA + '/' + n)).map(n => INFRA + '/' + n); }
function curDir(L) { const ps = projects(L); if (L.ui.dir && FS.isDir(L, L.ui.dir) && L.ui.dir.startsWith(INFRA + '/')) return L.ui.dir; const t = L.term && Object.values(L.term)[0]; const c = (t && t.cwd) || L.cwd0; const p = ps.find(x => c === x || c.startsWith(x + '/')); return p || ps[0] || INFRA; }
function managedMap(L) {
  const m = {};
  for (const d of projects(L)) { const wss = FS.isDir(L, d + '/.terraform') || FS.isFile(L, d + '/terraform.tfstate') ? TF.workspaces(L, d) : ['default'];
    for (const ws of wss) { let st; try { st = TF.readState(L, d, ws).st; } catch (e) { st = null; } for (const i of TF.instances(st)) { if (i.mode !== 'managed' || !TF.RT[i.type] || TF.RT[i.type].local) continue; const k = i.type + '|' + (TF.RT[i.type].imp === 'bucket' ? (i.attrs.bucket || i.attrs.id) : i.attrs.id); m[k] = { dir: d, ws, addr: i.addr, attrs: i.attrs }; } } }
  return m;
}
function driftOf(L, type, obj, man) { if (!man) return []; const sch = TF.RT[type]; const a = Object.assign({}, man.attrs); const keys = Object.keys(sch.args).concat(Object.keys(sch.blocks || {})).filter(k => k !== 'tags'); const out = keys.filter(k => !eq(a[k] == null ? null : a[k], obj[k] == null ? null : obj[k])); if (!sch.notags && !eq(a.tags_all || {}, obj.tags_all || {})) out.push('tags_all'); return out; }
const TYPES = [['aws_vpc', 'VPC'], ['aws_subnet', 'Sous-réseaux'], ['aws_security_group', 'Groupes de sécurité'], ['aws_vpc_security_group_ingress_rule', 'Règles entrantes'], ['aws_instance', 'Instances EC2'], ['aws_s3_bucket', 'Compartiments S3'], ['aws_db_instance', 'Bases RDS']];
const nameOf = (t, o) => (o.tags_all && o.tags_all.Name) || o.name || o.bucket || o.identifier || (t === 'aws_vpc_security_group_ingress_rule' ? `${o.ip_protocol} ${o.from_port == null ? '' : o.from_port}${o.to_port !== o.from_port ? '-' + o.to_port : ''} ← ${o.cidr_ipv4 || o.referenced_security_group_id || ''}` : '') || o.id;
TF.console = { projects, managedMap, driftOf, curDir };

// ===================================================================== montage de la console
/* Cadre à la manière d'un éditeur web (code-server hébergé par Aurora) : barre d'activité, volet latéral, groupe
   d'éditeurs avec onglet et fil d'Ariane, barre d'état. Les sections gardent leurs libellés (cités par les indices). */
const NAV = [['files', 'Fichiers', 'file'], ['search', 'Recherche', 'search'], ['git', 'Dépôt git', 'git'], ['plan', 'Plan', 'plan'], ['state', 'État', 'state'], ['vars', 'Entrées / sorties', 'tag'], ['deps', 'Dépendances', 'sort'], ['graph', 'Graphe', 'graph'], ['review', 'Contrôles', 'ok'], ['cloud', 'Inventaire AWS', 'cloud'], ['backend', 'Backend S3', 'lock'], ['journal', 'Journal', 'plan'], ['help', 'Aide-mémoire', 'info']];
const NAVL = Object.fromEntries(NAV.map(n => [n[0], n]));
const ACTS = {
  explorer: { label: 'Explorateur', ic: 'files', secs: ['files'] },
  search: { label: 'Rechercher', ic: 'search', secs: ['search'] },
  scm: { label: 'Contrôle de code source', ic: 'git', secs: ['git'] },
  terraform: { label: 'Terraform', ic: 'blocks', secs: ['plan', 'state', 'vars', 'deps', 'graph', 'review'] },
  aws: { label: 'AWS', ic: 'cloud', secs: ['cloud', 'backend'] },
  atelier: { label: 'Journal et aide', ic: 'journal', secs: ['journal', 'help'], low: 1 },
};
const actOf = sec => Object.keys(ACTS).find(k => ACTS[k].secs.includes(sec)) || 'explorer';
const langOf = p => /\.tf$/.test(p) ? 'Terraform' : /\.tfvars$/.test(p) ? 'Terraform Vars' : /\.hcl$/.test(p) ? 'HCL' : /\.md$/.test(p) ? 'Markdown' : /\.(tfstate|json)(\.backup)?$/.test(p) ? 'JSON' : /(^|\/)\.gitignore$/.test(p) ? 'Ignore' : 'Texte brut';
const RO = p => /(\.tfstate(\.backup)?|\/tfplan)$/.test(p) || p.includes('/.terraform/');
function mount(el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; let alive = true; let timer = null;
  const V = { tb: {}, modal: null, ed: null, planPS: null, reveal: {}, json: false, gitSel: null, ws: null, cloudT: 'aws_instance', flt: L.ui.flt || 'all' };
  const route = () => L.ui.route || 'files';
  const nav = (r, noHist) => { L.ui.route = r; if (!noHist) ctx.setUrl(URL0 + r); render(); };
  const changed = () => { ctx.changed(); };
  const toast = h => ctx.toast(h);
  const tb = id => V.tb[id] || (V.tb[id] = { q: '', sort: null, page: 1 });
  // ---- tableau triable / filtrable / paginé
  function table(id, c) {
    const t = tb(id); let rows = c.rows.slice();
    if (t.q && c.search) rows = rows.filter(r => c.search(r).toLowerCase().includes(t.q.toLowerCase()));
    if (t.sort && c.cols[t.sort[0]] && c.cols[t.sort[0]].s) { const f = c.cols[t.sort[0]].s; rows.sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * (t.sort[1] ? -1 : 1); }); }
    const per = c.per || 12, pages = Math.max(1, Math.ceil(rows.length / per)); if (t.page > pages) t.page = pages; const cur = rows.slice((t.page - 1) * per, t.page * per);
    return `<div class="tf-tbw">${c.search ? `<div class="tf-tbbar"><label class="tf-srch">${ic('search')}<input data-f="q:${id}" value="${esc(t.q)}" placeholder="${esc(c.ph || 'Filtrer…')}" aria-label="Filtrer le tableau"></label><span class="tf-mut">${rows.length} élément${rows.length > 1 ? 's' : ''}</span>${c.extra || ''}</div>` : ''}
      <div class="tf-tscroll"><table class="tf-t"><thead><tr>${c.cols.map((col, i) => `<th scope="col">${col.s ? `<button type="button" class="tf-th" data-act="sort" data-x="${id}:${i}" aria-label="Trier par ${esc(col.h)}">${col.h}${t.sort && t.sort[0] === i ? (t.sort[1] ? ' ▾' : ' ▴') : ''}</button>` : col.h}</th>`).join('')}</tr></thead>
      <tbody>${cur.length ? cur.map(r => `<tr${c.rowAct ? ` class="tf-click" data-act="${c.rowAct}" data-x="${esc(c.key(r))}" tabindex="0"` : ''}${c.rowCls ? ` class="${c.rowCls(r)}"` : ''}>${c.cols.map(col => `<td>${col.f(r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${c.cols.length}" class="tf-empty-td">${c.empty || 'Aucun élément.'}</td></tr>`}</tbody></table></div>
      ${pages > 1 ? `<div class="tf-pg">${btn('', 'page', { x: id + ':' + (t.page - 1), ic: 'back', sm: 1, ghost: 1, dis: t.page <= 1, aria: 'Page précédente' })}<span>Page ${t.page} / ${pages}</span>${btn('Suivante', 'page', { x: id + ':' + (t.page + 1), sm: 1, ghost: 1, dis: t.page >= pages })}</div>` : ''}</div>`;
  }
  // ---- cadre général : barre de titre, barre d'activité, volet latéral, groupe d'éditeurs, barre d'état
  function gitInfo(dir) { const root = TF.git.root(L, dir); if (!root || !L.git[root]) return null; const s = TF.git.status(L, root); return { root, g: L.git[root], s, n: s.staged.length + s.unstaged.length + s.untracked.length }; }
  function problems() { if (!V.ed) return { e: 0, w: 0 }; const ds = quickDiag(); const all = ds.length ? ds : ((V.val && V.val.path === V.ed.path && V.val.ds) || []); return { e: all.filter(d => d.sev !== 'warning').length, w: all.filter(d => d.sev === 'warning').length }; }
  function render() {
    if (!alive) return; const r = route(); const dir = curDir(L); L.ui.dir = dir; const sec = r.split('/')[0];
    const ws = FS.isDir(L, dir + '/.terraform') ? TF.wsCur(L, dir) : null; const be = TF.backendOf(L, dir); const li = ws ? TF.lock.info(L, dir, ws) : null;
    if (!V.act || !(ACTS[V.act].secs.includes(sec) || (V.act === 'search' && sec === 'files'))) V.act = actOf(sec);
    const gi = gitInfo(dir); const isEd = sec === 'files' || sec === 'search';
    const main = isEd ? vFiles(dir, sec === 'files' ? r : 'files') : view(sec, r, dir);
    const actBtn = k => { const a = ACTS[k]; const on = V.act === k && !V.noSide; const bd = k === 'scm' && gi && gi.n ? `<i class="tf-abdg">${gi.n}</i>` : ''; return `<button type="button" class="tf-ab${V.act === k ? ' on' : ''}" data-act="act" data-x="${k}" aria-label="${esc(a.label)}" title="${esc(a.label)}" aria-pressed="${on}">${ic(a.ic)}${bd}</button>`; };
    const tabLbl = isEd && V.ed ? `${ic('file', 'tf-k-' + kindOf(V.ed.path))}<span>${esc(P.base(V.ed.path))}</span>` : isEd ? `${ic('files')}<span>Bienvenue</span>` : `${ic(NAVL[sec][2])}<span>${esc(NAVL[sec][1])}</span>`;
    const dirty = isEd && V.ed && V.ed.dirty;
    const crumbs = (isEd && V.ed ? ['infra'].concat(P.rel(INFRA, V.ed.path).split('/')) : isEd ? ['infra', P.base(dir)] : [ACTS[actOf(sec)].label, NAVL[sec][1]].concat(r.includes('/') ? [decodeURIComponent(r.split('/').slice(1).join('/')).replace(/^aws_[a-z_]+\//, '')] : []));
    const pb = problems();
    el.innerHTML = `<div class="tf-root${V.noSide ? ' tf-noside' : ''}" data-theme-scope>
      <header class="tf-top"><span class="tf-logo" aria-hidden="true">${ic('blocks')}</span><span class="tf-ttl">Atelier</span>
        <button type="button" class="tf-cc" data-act="act" data-x="search" title="Rechercher dans les fichiers (Ctrl+Maj+F)">${ic('search')}<span>${esc(P.base(dir))} [aurora]</span></button>
        <label class="tf-proj"><span>Projet</span><select data-f="dir" aria-label="Projet Terraform ouvert">${projects(L).map(p => `<option value="${esc(p)}"${p === dir ? ' selected' : ''}>${esc(p.replace(TF.HOME, '~'))}</option>`).join('')}</select></label></header>
      <div class="tf-wb">
        <nav class="tf-actbar" aria-label="Barre d'activités">${Object.keys(ACTS).filter(k => !ACTS[k].low).map(actBtn).join('')}<span class="tf-actsp"></span>${Object.keys(ACTS).filter(k => ACTS[k].low).map(actBtn).join('')}</nav>
        ${V.noSide ? '' : `<aside class="tf-side" aria-label="${esc(ACTS[V.act].label)}">${sideHtml(V.act, sec, dir, { ws, be, li, gi })}</aside>`}
        <section class="tf-edgrp" aria-label="Zone d'édition">
          <div class="tf-etabs" role="tablist" aria-label="Éditeurs ouverts"><div class="tf-etab on${dirty ? ' dirty' : ''}" role="tab" aria-selected="true">${tabLbl}${isEd && V.ed ? `<button type="button" class="tf-etx" data-act="closetab" aria-label="Fermer ${esc(P.base(V.ed.path))}" title="Fermer (Ctrl+W)">${ic('x')}</button>` : ''}</div></div>
          <div class="tf-crumbs" aria-label="Fil d'Ariane">${crumbs.map(c => `<span>${esc(c)}</span>`).join(ic('chev'))}</div>
          <main class="tf-main${isEd ? ' tf-main-ed' : ''}">${main}</main>
        </section>
      </div>
      <footer class="tf-status" aria-label="Barre d'état">
        <span class="tf-sb-l">${gi ? `<button type="button" data-act="act" data-x="scm" title="${esc(gi.g.branch)} : ${gi.n} modification${gi.n > 1 ? 's' : ''}">${ic('branch')}${esc(gi.g.branch)}${gi.n ? '*' : ''}</button>` : `<span title="Pas de dépôt git">${ic('branch')}aucun dépôt</span>`}
          <span class="tf-sb-pb" title="Problèmes">${ic('err')}${pb.e} ${ic('warn')}${pb.w}</span>
          <button type="button" data-act="nav" data-x="state" title="Espace de travail Terraform">${ic('blocks')}${ws ? 'espace : ' + esc(ws) : 'non initialisé'}</button>
          <button type="button" data-act="nav" data-x="backend" title="Backend de l'état">${ic('state')}backend : ${esc(be.type)}</button>${li ? `<button type="button" class="tf-sb-lock" data-act="nav" data-x="backend" title="Un verrou est posé sur cet état">${ic('lock')}verrouillé</button>` : ''}</span>
        <span class="tf-sb-r">${isEd && V.ed ? `<span>Espaces : 2</span><span>UTF-8</span><span>LF</span><span>${langOf(V.ed.path)}</span>` : ''}<span>Terraform ${esc(TF.TFV)}</span><span>aws · eu-west-3</span><span aria-hidden="true">${ic('bell')}</span></span>
      </footer>
      ${V.modal ? modalHtml() : ''}</div>`;
    after(sec);
  }
  // ---- volet latéral selon l'activité
  const kindOf = n => /\.tf$/.test(n) ? 'tf' : /\.tfvars$/.test(n) ? 'vars' : /\.tfstate/.test(n) ? 'st' : /\.hcl$/.test(n) ? 'lk' : /\.md$/.test(n) ? 'md' : 'o';
  const sItem = (k, sec, extra) => `<button type="button" class="tf-si${sec === k ? ' on' : ''}" data-act="nav" data-x="${k}" aria-current="${sec === k ? 'page' : 'false'}">${ic(NAVL[k][2])}<span>${esc(NAVL[k][1])}</span>${extra ? `<i>${extra}</i>` : ''}</button>`;
  const sSec = (t, body, act) => `<section class="tf-ssec"><h3 class="tf-ssh">${ic('chev', 'tf-chev')}<span>${t}</span>${act || ''}</h3>${body}</section>`;
  function sideHtml(act, sec, dir, o) {
    const head = (t, a) => `<div class="tf-sh"><span>${t}</span>${a ? `<span class="tf-sha">${a}</span>` : ''}</div>`;
    if (act === 'explorer') return head('Explorateur') + sSec(esc(P.base(dir)), treeHtml(dir), `<span class="tf-sha">${btn('', 'newfile', { ic: 'plus', sm: 1, ghost: 1, aria: 'Nouveau fichier', title: 'Nouveau fichier…' })}${btn('', 'act', { x: 'search', ic: 'search', sm: 1, ghost: 1, aria: 'Rechercher dans les fichiers', title: 'Rechercher dans les fichiers' })}</span>`) + sSec('Structure', outlineHtml() || '<p class="tf-sempty">Aucun symbole dans l\'éditeur actif.</p>');
    if (act === 'search') return head('Rechercher') + searchSide(dir);
    if (act === 'scm') {
      if (!o.gi) return head('Contrôle de code source') + `<p class="tf-sempty">Le dossier actuellement ouvert n'a pas de dépôt git. Au terminal : <code>git init</code>.</p>` + sSec('Vues', sItem('git', sec));
      const L2 = (arr, staged) => arr.map(x => { const f = Array.isArray(x) ? x[1] : x; const c = Array.isArray(x) ? ({ 'new file': 'A', deleted: 'D', modified: 'M' })[x[0]] || 'M' : 'U'; return `<button type="button" class="tf-si tf-scf" data-act="gitfile" data-x="${esc(f)}" title="${esc(f)}${staged ? ' (indexé)' : ''}">${ic('file', 'tf-k-' + kindOf(f))}<span>${esc(P.base(f))}</span><small>${esc(f.includes('/') ? P.dir(f) : '')}</small><b class="tf-sc-${c}">${c}</b></button>`; }).join('');
      const s = o.gi.s; return head('Contrôle de code source') + `<p class="tf-smeta">${ic('branch')} <b>${esc(o.gi.g.branch)}</b> · ${o.gi.g.commits.length} commit${o.gi.g.commits.length > 1 ? 's' : ''}</p>`
        + (s.staged.length ? sSec(`Modifications indexées <i class="tf-cnt">${s.staged.length}</i>`, L2(s.staged, 1)) : '')
        + sSec(`Modifications <i class="tf-cnt">${s.unstaged.length + s.untracked.length}</i>`, L2(s.unstaged).concat(L2(s.untracked)) || '<p class="tf-sempty">Aucune modification.</p>') + sSec('Vues', sItem('git', sec));
    }
    if (act === 'terraform') return head('Terraform') + sSec('Projet', ['plan', 'state', 'vars', 'deps', 'graph', 'review'].map(k => sItem(k, sec)).join(''))
      + sSec('Espace de travail', `<dl class="tf-sdl"><div><dt>Espace</dt><dd>${o.ws ? esc(o.ws) : 'non initialisé'}</dd></div><div><dt>Backend</dt><dd${o.be.type === 's3' ? ` title="s3://${esc(o.be.cfg && o.be.cfg.bucket || '')}/${esc(o.be.cfg && o.be.cfg.key || '')}"` : ''}>${o.be.type === 's3' ? `s3 · ${esc(o.be.cfg && o.be.cfg.key || '')}` : 'local'}</dd></div><div><dt>Verrou</dt><dd>${o.li ? badge('posé', 'err') : 'aucun'}</dd></div><div><dt>Version</dt><dd>${esc(TF.TFV)}</dd></div></dl>`);
    if (act === 'aws') { const man = managedMap(L); const cnt = t => Object.keys(L.cloud.r[t] || {}).length;
      return head('AWS') + `<p class="tf-smeta">${ic('cloud')} Connexion : <b>AuroraInfraAdmin</b></p>` + sSec('Vues', sItem('cloud', sec === 'cloud' && V.cloudT ? '' : sec) + sItem('backend', sec))
        + sSec('Europe (Paris) eu-west-3', TYPES.map(([t, l]) => `<button type="button" class="tf-si${sec === 'cloud' && V.cloudT === t ? ' on' : ''}" data-act="ctypenav" data-x="${t}">${ic('cloud')}<span>${esc(l)}</span><i>${cnt(t)}</i></button>`).join('') + `<p class="tf-sempty">${Object.keys(man).length} objet${Object.keys(man).length > 1 ? 's' : ''} suivi${Object.keys(man).length > 1 ? 's' : ''} par un état Terraform.</p>`); }
    return head('Journal et aide') + sSec('Atelier', sItem('journal', sec) + sItem('help', sec));
  }
  function view(sec, r, dir) {
    try {
      if (sec === 'files') return vFiles(dir, r);
      if (sec === 'plan') return vPlan(dir);
      if (sec === 'state') return vState(dir, r);
      if (sec === 'backend') return vBackend(r);
      if (sec === 'cloud') return vCloud(r);
      if (sec === 'graph') return vGraph(dir);
      if (sec === 'git') return vGit(dir);
      if (sec === 'vars') return vVars(dir);
      if (sec === 'review') return vReview(dir);
      if (sec === 'deps') return vDeps(dir);
      if (sec === 'help') return vHelp();
      if (sec === 'journal') return vJournal();
    } catch (e) { console.error(e); return alert('err', 'Cette vue n\'a pas pu s\'afficher : ' + esc(e.message)); }
    return alert('info', 'Section inconnue.');
  }
  // ===================================================================== Fichiers et éditeur
  function treeFiles(dir) { const out = []; const rec = (d, depth) => { const ns = FS.ls(L, d).filter(n => n !== '.terraform'); const dirs = ns.filter(n => FS.isDir(L, d + '/' + n)), files = ns.filter(n => FS.isFile(L, d + '/' + n)); for (const f of files.sort()) out.push({ p: d + '/' + f, n: f, depth, t: 'f' }); for (const s of dirs.sort()) { out.push({ p: d + '/' + s, n: s, depth, t: 'd' }); rec(d + '/' + s, depth + 1); } }; rec(dir, 0); return out; }
  function treeHtml(dir) {
    const tree = treeFiles(dir);
    return `<ul class="tf-tree" aria-label="Fichiers du projet">${tree.map(f => f.t === 'd' ? `<li class="tf-tdir" style="--d:${f.depth}">${ic('chev', 'tf-chev')}${ic('dirOpen')}<span>${esc(f.n)}</span></li>` : `<li style="--d:${f.depth}"><button type="button" data-act="open" data-x="${esc(f.p)}" class="tf-tf tf-k-${kindOf(f.n)}${V.ed && V.ed.path === f.p ? ' on' : ''}">${ic('file')}<span>${esc(f.n)}</span>${V.ed && V.ed.path === f.p && V.ed.dirty ? '<i class="tf-dot" aria-label="modifié"></i>' : ''}</button></li>`).join('') || '<li class="tf-sempty">Répertoire vide.</li>'}</ul>
      <p class="tf-sempty">Le dossier <code>.terraform/</code> (fournisseurs, modules installés) est masqué : il se régénère avec <code>terraform init</code>.</p>`;
  }
  function vFiles(dir, r) {
    const open = r.startsWith('files/') ? r.slice(6) : (L.ui.file && L.ui.file.startsWith(dir + '/') && FS.isFile(L, L.ui.file) ? L.ui.file : null);
    if (open && (!V.ed || V.ed.path !== open)) V.ed = { path: open, buf: FS.read(L, open) || '', dirty: false };
    if (open) L.ui.file = open; else if (V.ed && !V.ed.dirty) V.ed = null;
    if (!V.ed || !open) return `<section class="tf-ed-empty"><span class="tf-wm" aria-hidden="true">${ic('blocks')}</span><h2>Atelier</h2><p>Ouvre un fichier dans l'explorateur, ou crée-le. Les modifications enregistrées ici sont immédiatement visibles dans le terminal (<code>cat</code>, <code>terraform plan</code>) : c'est le même disque.</p><div class="tf-ed-start">${btn('Nouveau fichier', 'newfile', { ic: 'plus', pri: 1 })}${btn('Rechercher dans les fichiers', 'act', { x: 'search', ic: 'search' })}</div><dl class="tf-keys"><div><dt>Enregistrer</dt><dd><kbd>Ctrl</kbd>+<kbd>S</kbd></dd></div><div><dt>Indenter</dt><dd><kbd>Tab</kbd></dd></div><div><dt>Quitter l'éditeur</dt><dd><kbd>Échap</kbd></dd></div></dl></section>`;
    const ro = RO(V.ed.path); const isState = /\.tfstate/.test(V.ed.path); const isPlan = !!L.plans[V.ed.path];
    const n = V.ed.buf.split('\n').length;
    return `<section class="tf-ed" aria-label="Éditeur">
      <div class="tf-ed-h"><div class="tf-ed-path">${ro || isPlan ? badge('lecture seule', 'n') : ''}</div>
        <div class="tf-ed-a">${btn('Formater', 'fmt', { ic: 'wand', sm: 1, ghost: 1, dis: ro || !/\.(tf|tfvars)$/.test(V.ed.path), title: 'Mettre en forme le document (équivalent de terraform fmt sur ce fichier)' })}${btn('Valider', 'validate', { ic: 'ok', sm: 1, ghost: 1, dis: !/\.tf$/.test(V.ed.path), title: 'terraform validate sur le module de ce fichier' })}${btn('Renommer', 'rename', { ic: 'edit', sm: 1, ghost: 1, dis: ro })}${btn('', 'delfile', { ic: 'trash', sm: 1, ghost: 1, dng: 1, aria: 'Supprimer le fichier', title: 'Supprimer' })}${btn('Enregistrer', 'save', { ic: 'save', sm: 1, pri: 1, dis: ro || !V.ed.dirty, title: 'Ctrl+S' })}</div></div>
      ${isState ? alert('warn', '<b>Fichier d\'état : lecture seule.</b> On ne modifie jamais un état à la main. Pour déplacer, retirer ou importer, utilise <code>moved</code>, <code>removed</code>, <code>import</code> ou <code>terraform state</code>. Remarque : les secrets y sont stockés <b>en clair</b>.') : ''}
      ${isPlan ? alert('info', 'Plan enregistré (archive binaire). Affiche-le avec <code>terraform show ' + esc(P.base(V.ed.path)) + '</code>.') : ''}
      ${/\.terraform\.lock\.hcl$/.test(V.ed.path) ? alert('info', 'Fichier de verrouillage des dépendances : maintenu par <code>terraform init</code>, à committer, à ne pas éditer à la main.') : ''}
      <div class="tf-code${ro ? ' tf-ro' : ''}"><div class="tf-gut" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<span data-ln="${i + 1}">${i + 1}</span>`).join('')}</div>
        <div class="tf-area"><pre class="tf-hl" aria-hidden="true">${/\.(tf|tfvars|hcl)$/.test(V.ed.path) ? hl(V.ed.buf) : esc(V.ed.buf)}\n</pre><textarea class="tf-ta" data-f="buf" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Contenu de ${esc(P.base(V.ed.path))}"${ro || isPlan ? ' readonly' : ''}>${esc(isPlan ? '(plan binaire)' : V.ed.buf)}</textarea></div></div>
      <div class="tf-panel"><div class="tf-panel-h" role="tablist" aria-label="Panneau"><span class="on" role="tab" aria-selected="true">Problèmes <i class="tf-cnt">${(() => { const p = problems(); return p.e + p.w; })()}</i></span></div><div class="tf-diag" aria-live="polite">${diagHtml()}</div></div></section>`;
  }
  function quickDiag() { if (!V.ed || !/\.(tf|tfvars)$/.test(V.ed.path)) return []; try { TF.parseHcl(V.ed.buf, P.base(V.ed.path)); return []; } catch (e) { return e instanceof TF.HclErr ? [{ sev: 'error', sum: e.sum, det: e.det, line: e.line }] : []; } }
  function diagHtml() {
    const q = quickDiag(); const v = (V.val && V.val.path === (V.ed && V.ed.path)) ? V.val.ds : null; const ds = q.length ? q : (v || []);
    if (!ds.length) return `<p class="tf-ok">${ic('ok')} ${v ? 'Validation : aucune erreur dans ce module.' : 'Syntaxe HCL correcte.'} <span class="tf-mut">Ctrl+S enregistre, Tab insère deux espaces.</span></p>`;
    return `<ul class="tf-dl">${ds.map(d => `<li class="tf-d-${d.sev === 'warning' ? 'w' : 'e'}">${ic(d.sev === 'warning' ? 'warn' : 'err')}<div><b>${esc(d.sum)}</b>${d.line ? ` <button type="button" class="tf-lnk" data-act="goline" data-x="${d.line}">${esc(d.file || P.base(V.ed.path))}:${d.line}</button>` : ''}<p>${esc(d.det || '')}</p></div></li>`).join('')}</ul>`;
  }
  function edEvents() {
    const ta = el.querySelector('.tf-ta'); if (!ta) return; const pre = el.querySelector('.tf-hl'); const gut = el.querySelector('.tf-gut');
    const sync = () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; gut.scrollTop = ta.scrollTop; };
    ta.addEventListener('scroll', sync);
    ta.addEventListener('input', () => { V.ed.buf = ta.value; V.ed.dirty = V.ed.buf !== (FS.read(L, V.ed.path) || ''); pre.innerHTML = (/\.(tf|tfvars|hcl)$/.test(V.ed.path) ? hl(V.ed.buf) : esc(V.ed.buf)) + '\n'; const n = V.ed.buf.split('\n').length; if (gut.children.length !== n) gut.innerHTML = Array.from({ length: n }, (_, i) => `<span data-ln="${i + 1}">${i + 1}</span>`).join(''); sync(); clearTimeout(timer); timer = setTimeout(() => { if (!alive) return; const dz = el.querySelector('.tf-diag'); if (dz) dz.innerHTML = diagHtml(); const tab = el.querySelector('.tf-etab'); if (tab) tab.classList.toggle('dirty', V.ed.dirty); const pb = problems(); const pc = el.querySelector('.tf-panel-h .tf-cnt'); if (pc) pc.textContent = pb.e + pb.w; const sp = el.querySelector('.tf-sb-pb'); if (sp) sp.innerHTML = `${ic('err')}${pb.e} ${ic('warn')}${pb.w}`; const sb = el.querySelector('[data-act="save"]'); if (sb) sb.disabled = !V.ed.dirty || RO(V.ed.path); markErr(); }, 220); });
    ta.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; } if (e.key === 'Tab' && !e.shiftKey && !ta.readOnly) { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } if (e.key === 'Escape') ta.blur(); });
    markErr();
  }
  function markErr() { const gut = el.querySelector('.tf-gut'); if (!gut) return; const lines = quickDiag().concat((V.val && V.ed && V.val.path === V.ed.path && V.val.ds) || []).map(d => d.line); gut.querySelectorAll('span').forEach(s => s.classList.toggle('tf-gerr', lines.includes(+s.dataset.ln))); }
  function save() { if (!V.ed || RO(V.ed.path)) return; FS.write(L, V.ed.path, V.ed.buf); V.ed.dirty = false; V.val = null; L.ev.push({ n: 'console-save', path: V.ed.path }); changed(); toast(`<b>${esc(P.base(V.ed.path))}</b> enregistré`); render(); }
  function validate() { if (!V.ed) return; if (V.ed.dirty) save(); const dir = P.dir(V.ed.path); const m = TF.loadModule(L, dir); const ds = TF.validateModule(L, m).filter(d => d.file === P.base(V.ed.path) || !d.file); V.val = { path: V.ed.path, ds }; L.ev.push({ n: 'console-validate', dir, ok: !ds.some(d => d.sev === 'error') }); changed(); render(); }
  // ===================================================================== Plan (calcul en lecture seule)
  function vPlan(dir) {
    const lp = L.last && L.last.plan && L.last.plan.dir === dir ? L.last.plan : null; const PS = V.planPS && V.planPS.dir === dir ? V.planPS : null;
    let body = '';
    if (PS) {
      if (PS.askVar) body = alert('warn', `La variable <code>${esc(PS.askVar)}</code> n'a pas de valeur (ni défaut, ni <code>terraform.tfvars</code>). Au terminal, Terraform la demanderait de façon interactive.`);
      else if (PS.errors.length) body = alert('err', `<b>${PS.errors.length} erreur${PS.errors.length > 1 ? 's' : ''}</b> : le plan ne peut pas être calculé.`) + `<pre class="tf-pre">${planHtml(PS.errors.map(d => TF.renderDiag(L, d, dir)).join('\n'))}</pre>`;
      else {
        const c = TF.counts(PS); const acts = (PS.actions || []).filter(p => p.action !== 'noop' || p.imported || p.movedFrom); const flt = V.pflt || 'all';
        const label = p => p.action === 'noop' ? (p.imported ? 'import' : 'déplacement') : ({ create: 'création', update: 'modification', replace: 'remplacement', delete: 'destruction' })[p.action];
        const tone = p => ({ create: 'ok', update: 'w', replace: 'err', delete: 'err' })[p.action] || 'i';
        body = `<div class="tf-kpis">${[['À créer', c.add, 'ok'], ['À modifier', c.chg, 'w'], ['À détruire', c.del, 'err'], ['À importer', c.imp, 'i'], ['Déplacements', PS.moves.length, 'i'], ['Dérives', PS.drift.length, PS.drift.length ? 'w' : 'n']].map(([l, v, t]) => `<div class="tf-kpi tf-k-${t}"><small>${l}</small><b>${v}</b></div>`).join('')}</div>
          ${c.del ? alert('err', `<b>Attention : ${c.del} destruction${c.del > 1 ? 's' : ''}.</b> Lis chaque « must be replaced » et cherche l'attribut marqué <code># forces replacement</code> avant d'appliquer.`) : ''}
          ${acts.length ? `<div class="tf-seg" role="group" aria-label="Filtrer les actions">${[['all', 'Toutes'], ['danger', 'Destructives'], ['create', 'Créations'], ['update', 'Modifications']].map(([k, l]) => `<button type="button" data-act="pflt" data-x="${k}" class="${flt === k ? 'on' : ''}" aria-pressed="${flt === k}">${l}</button>`).join('')}</div>` + table('plan', { rows: acts.filter(p => flt === 'all' || (flt === 'danger' ? ['replace', 'delete'].includes(p.action) : p.action === flt)), key: p => p.addr, cols: [{ h: 'Adresse', f: p => `<code>${esc(p.addr)}</code>${p.movedFrom ? `<br><small class="tf-mut">depuis ${esc(p.movedFrom)}</small>` : ''}`, s: p => p.addr }, { h: 'Action', f: p => badge(label(p), tone(p)), s: p => p.action }, { h: 'Attributs en cause', f: p => (p.fnKeys && p.fnKeys.length ? p.fnKeys.map(k => `<code class="tf-fn">${esc(k)}</code>`).join(' ') + ' <small>force le remplacement</small>' : (p.changed || []).map(k => `<code>${esc(k)}</code>`).join(' ')) || '<span class="tf-mut">—</span>' }] }) : ''}
          ${acts.length ? orderHtml(acts) : ''}${acts.length ? checklistHtml(PS, acts) : ''}
          <details class="tf-det" open><summary>Sortie complète (identique à <code>terraform plan</code>)</summary><pre class="tf-pre">${planHtml(TF.renderPlan(PS, 'plan').join('\n'))}</pre></details>`;
      }
    } else if (lp) body = `<p class="tf-mut">Dernier plan affiché dans le terminal :</p><pre class="tf-pre">${planHtml(lp.text)}</pre>`;
    else body = `<div class="tf-empty">${ic('plan', 'tf-big')}<h2>Aucun plan calculé</h2><p>Le plan compare trois choses : ton <b>code</b>, l'<b>état</b> et les <b>objets réels</b>. Il ne modifie rien.</p></div>`;
    return `<div class="tf-ph"><div><h1>Plan d'exécution</h1><p>Projet <code>${esc(dir.replace(TF.HOME, '~'))}</code>. Le calcul ici est en lecture seule : l'application se fait au terminal avec <code>terraform apply</code>, qui prend le verrou d'état.</p></div><div>${btn('Calculer le plan', 'runplan', { ic: 'play', pri: 1 })}${btn('Plan refresh-only', 'runplanro', { ic: 'drift', ghost: 1 })}</div></div>${body}`;
  }

  // ===================================================================== ordre d'exécution et grille de relecture d'un plan
  function orderHtml(acts) {
    const todo = acts.filter(p => ['create', 'update', 'replace'].includes(p.action)); const dels = acts.filter(p => p.action === 'delete'); const lvl = {};
    const depth = p => { if (lvl[p.addr] != null) return lvl[p.addr]; lvl[p.addr] = 0; let d = 0; for (const q of todo) if (q !== p && (p.deps || []).some(x => q.addr === x || q.addr.startsWith(x + '[') || q.addr.startsWith(x + '.'))) d = Math.max(d, depth(q) + 1); lvl[p.addr] = d; return d; };
    todo.forEach(depth); const waves = {}; for (const p of todo) (waves[lvl[p.addr]] = waves[lvl[p.addr]] || []).push(p.addr);
    const w = Object.keys(waves).sort((a, b) => a - b);
    return `<details class="tf-det"><summary>Ordre d'exécution prévu (${w.length} vague${w.length > 1 ? 's' : ''}${dels.length ? ' + destructions' : ''})</summary><ol class="tf-waves">${w.map(k => `<li><b>Vague ${Number(k) + 1}</b> ${waves[k].map(a => `<code>${esc(a)}</code>`).join(' ')}</li>`).join('')}${dels.length ? `<li><b>Destructions</b> (ordre inverse des dépendances) ${dels.map(p => `<code>${esc(p.addr)}</code>`).join(' ')}</li>` : ''}</ol><p class="tf-mut tf-small">Dans une même vague, Terraform travaille en parallèle (10 opérations simultanées par défaut). Une valeur « (known after apply) » n'est connue qu'à la fin de la vague qui la produit.</p></details>`;
  }
  function checklistHtml(PS, acts) {
    const stateful = ['aws_db_instance', 'aws_s3_bucket'];
    const items = [
      [!acts.some(p => (p.action === 'replace' || p.action === 'delete') && stateful.includes((p.a || TF.parseAddr(p.addr)).type)), 'Aucune base ni aucun compartiment n\'est détruit ou remplacé', 'Une donnée persistante détruite ne revient qu\'à partir d\'une sauvegarde.'],
      [!acts.some(p => p.action === 'replace' && p.fnKeys && p.fnKeys.length), 'Aucun remplacement forcé par un attribut', 'Cherche « # forces replacement » : souvent un nom, une zone ou un identifiant modifié par inadvertance.'],
      [!PS.drift.length, 'Pas de dérive détectée', 'Une dérive signifie que quelqu\'un a agi hors Terraform : comprends-la avant de l\'écraser.'],
      [!acts.some(p => p.action === 'delete' && p.why && /not in configuration/.test(p.why)), 'Aucune ressource supprimée parce qu\'elle a disparu du code', 'Un renommage sans bloc moved apparaît comme une destruction suivie d\'une création.'],
      [!(PS.opts.targets || []).length, 'Plan complet (pas de -target)', '-target est réservé aux situations exceptionnelles : le reste du code n\'est pas vérifié.'],
    ];
    return `<div class="tf-card"><header><h2>Grille de relecture</h2></header><ul class="tf-check">${items.map(([ok, t, w]) => `<li class="${ok ? 'tf-rok' : 'tf-rko'}">${ic(ok ? 'ok' : 'warn')}<div><b>${t}</b>${ok ? '' : `<p>${w}</p>`}</div></li>`).join('')}</ul></div>`;
  }
  // ===================================================================== État
  function vState(dir, r) {
    const wss = FS.isDir(L, dir + '/.terraform') || FS.isFile(L, dir + '/terraform.tfstate') ? TF.workspaces(L, dir) : ['default']; const ws = V.ws && wss.includes(V.ws) ? V.ws : (FS.isDir(L, dir + '/.terraform') ? TF.wsCur(L, dir) : 'default');
    const rs = TF.readState(L, dir, ws); const loc = TF.stateLoc(L, dir, ws);
    const where = loc.type === 's3' ? `s3://${loc.bucket}/${loc.key}` : loc.path.replace(TF.HOME, '~');
    const head = `<div class="tf-ph"><div><h1>État Terraform</h1><p>Emplacement : <code>${esc(where)}</code>${rs.st ? ` · serial <b>${rs.st.serial}</b> · lineage <code>${esc(String(rs.st.lineage).slice(0, 8))}…</code> · Terraform ${esc(rs.st.terraform_version)}` : ''}</p></div><label class="tf-proj"><span>Espace de travail</span><select data-f="ws" aria-label="Espace de travail affiché">${wss.map(w => `<option${w === ws ? ' selected' : ''}>${esc(w)}</option>`).join('')}</select></label></div>`;
    if (rs.err) return head + alert('err', esc(rs.err));
    const insts = TF.instances(rs.st);
    if (r.startsWith('state/')) {
      const addr = decodeURIComponent(r.slice(6)); const i = insts.find(x => x.addr === addr);
      if (!i) return head + alert('warn', `Aucune instance <code>${esc(addr)}</code> dans cet état.`) + btn('Retour à la liste', 'nav', { x: 'state', ic: 'back' });
      const sch = (i.mode === 'data' ? TF.DT : TF.RT)[i.type] || { args: {}, comp: [] }; const sens = (i.sens || []).map(p => p[0] && p[0].value).concat(sch.sensComp || []);
      const keys = Object.keys(i.attrs).sort(); const rv = V.reveal[addr];
      const rows = keys.map(k => { const v = i.attrs[k]; const s = sens.includes(k); const kind = sch.args && sch.args[k] ? (sch.args[k].req ? 'requis' : 'optionnel') : (sch.blocks && sch.blocks[k]) ? 'bloc' : 'calculé'; return `<tr><th scope="row"><code>${esc(k)}</code></th><td>${badge(kind, kind === 'calculé' ? 'n' : 'i')}</td><td>${s && !rv ? `<span class="tf-sens">(sensitive value)</span>` : `<code class="tf-val">${esc(TF.hcl(v))}</code>`}</td></tr>`; }).join('');
      return head + `<div class="tf-bc">${btn('État', 'nav', { x: 'state', ic: 'back', sm: 1, ghost: 1 })}<code>${esc(addr)}</code></div>
        <div class="tf-card"><header><h2>${esc(i.type)} · ${esc(i.name)}${i.key !== undefined ? ` <small>${esc(TF.keyStr(i.key))}</small>` : ''}</h2><div>${sens.some(k => k in i.attrs) ? btn(rv ? 'Masquer les valeurs sensibles' : 'Voir la valeur brute dans l\'état', 'reveal', { x: addr, ic: 'eye', sm: 1, dng: !rv }) : ''}${btn(V.json ? 'Vue tableau' : 'JSON brut', 'json', { sm: 1, ghost: 1 })}</div></header>
        ${rv ? alert('warn', 'Voilà ce que lit <b>quiconque a accès à l\'état</b> : les valeurs « sensitive » ne sont masquées qu\'à l\'affichage, elles sont stockées en clair. D\'où : backend chiffré, accès restreint, versionnement.') : ''}
        ${V.json ? `<pre class="tf-pre">${esc(JSON.stringify(rv ? i.attrs : Object.fromEntries(keys.map(k => [k, sens.includes(k) ? '(sensitive value)' : i.attrs[k]])), null, 2))}</pre>` : `<div class="tf-tscroll"><table class="tf-t tf-kvt"><tbody>${rows}</tbody></table></div>`}
        <p class="tf-mut tf-small">Dépendances : ${(i.deps || []).length ? i.deps.map(d => `<code>${esc(d)}</code>`).join(', ') : 'aucune'} · fournisseur <code>${esc(i.r.provider)}</code>${i.i.status === 'tainted' ? ' · ' + badge('tainted', 'err') : ''}</p></div>`;
    }
    if (!rs.st || !insts.length) return head + `<div class="tf-empty">${ic('state', 'tf-big')}<h2>État vide</h2><p>Rien n'est encore géré par Terraform ${ws !== 'default' ? `dans l'espace « ${esc(ws)} »` : 'ici'}. Après un <code>terraform apply</code>, chaque objet créé ou importé apparaîtra avec son identifiant réel.</p></div>`;
    const outs = Object.entries(rs.st.outputs || {});
    return head + typeBars(insts) + table('state', { rows: insts, key: i => i.addr, rowAct: 'stateopen', search: i => i.addr + ' ' + (i.attrs.id || ''), ph: 'Filtrer par adresse ou identifiant…', cols: [{ h: 'Adresse', f: i => `<code>${esc(i.addr)}</code>`, s: i => i.addr }, { h: 'Type', f: i => esc(i.type), s: i => i.type }, { h: 'Identifiant réel', f: i => `<code>${esc(i.attrs.id || '')}</code>`, s: i => String(i.attrs.id || '') }, { h: 'Module', f: i => i.module ? `<code>${esc(i.module)}</code>` : '<span class="tf-mut">racine</span>', s: i => i.module }] })
      + (outs.length ? `<div class="tf-card"><header><h2>Sorties</h2></header><dl class="tf-kv">${outs.map(([k, o]) => `<div><dt><code>${esc(k)}</code></dt><dd>${o.sensitive ? '<span class="tf-sens">&lt;sensitive&gt;</span>' : `<code>${esc(TF.hcl(o.value))}</code>`}</dd></div>`).join('')}</dl></div>` : '');
  }
  // ===================================================================== Backend S3 (aurora-tfstate)
  function vBackend(r) {
    const b = 'aurora-tfstate'; const bm = L.s3[b] || { obj: {}, versioning: 'Disabled' }; const keys = Object.keys(bm.obj).filter(k => TF.s3.get(L, b, k)).sort();
    const head = `<div class="tf-ph"><div><h1>Backend S3 · <code>${b}</code></h1><p>Versionnement : ${badge(bm.versioning, bm.versioning === 'Enabled' ? 'ok' : 'err')} · région eu-west-3 · chiffrement SSE-S3. Ce compartiment a été créé au démarrage du compte, <b>hors</b> de tout projet Terraform (problème de l'œuf et de la poule).</p></div></div>`;
    if (r.startsWith('backend/')) {
      const key = decodeURIComponent(r.slice(8)); const vs = (bm.obj[key] || []).slice().reverse(); const isLock = /\.tflock$/.test(key); if (isLock) { L.seen = L.seen || {}; if (!L.seen.lock) { L.seen.lock = key; changed(); } }
      let li = null; if (isLock && vs[0] && !vs[0].del) try { li = JSON.parse(vs[0].body); } catch (e) { li = null; }
      const sel = V.ver != null && vs[V.ver] ? V.ver : 0; const cur = vs[sel];
      return head + `<div class="tf-bc">${btn('Objets', 'nav', { x: 'backend', ic: 'back', sm: 1, ghost: 1 })}<code>${esc(key)}</code></div>
        ${li ? `<div class="tf-card tf-lockc"><header><h2>${ic('lock')} Verrou d'état actif</h2></header><dl class="tf-kv">${[['ID', `<code>${esc(li.ID)}</code>`], ['Opération', esc(li.Operation)], ['Détenu par', `<b>${esc(li.Who)}</b>`], ['Depuis', esc(li.Created)], ['Version', esc(li.Version)], ['État protégé', `<code>${esc(li.Path)}</code>`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
          ${alert('warn', `Avant de lever un verrou : vérifie que <b>${esc(li.Who)}</b> ne travaille plus (job CI terminé, collègue joint). Ensuite, depuis le projet concerné : <code>terraform force-unlock ${esc(li.ID)}</code>. Supprimer ce fichier à la main contourne la vérification d'identifiant.`)}</div>` : ''}
        <div class="tf-card"><header><h2>Versions (${vs.length})</h2></header>${table('vers', { rows: vs.map((v, i) => Object.assign({ i }, v)), key: v => String(v.i), rowAct: 'ver', cols: [{ h: '#', f: v => v.i === 0 ? badge('actuelle', 'ok') : String(v.i) }, { h: 'Version', f: v => `<code>${esc(String(v.vid).slice(0, 16))}</code>` }, { h: 'Date', f: v => esc(v.t) }, { h: 'Taille', f: v => v.del ? badge('marqueur de suppression', 'w') : v.size + ' o' }] })}</div>
        ${cur && !cur.del ? `<div class="tf-card"><header><h2>Contenu ${sel === 0 ? 'actuel' : 'de la version ' + sel}</h2></header><pre class="tf-pre tf-json">${esc(isLock ? JSON.stringify(li, null, 2) : prettyState(cur.body))}</pre>${!isLock && vs[sel + 1] && !vs[sel + 1].del ? (() => { const dd = stateDiff(vs[sel + 1].body, cur.body); return dd ? `<h3>Différences avec la version précédente</h3>${dd.length ? `<ul class="tf-gl">${dd.map(([k, a, w]) => `<li>${badge(k, k === '+' ? 'ok' : k === '-' ? 'err' : 'w')} <code>${esc(a)}</code> <small>${esc(w)}</small></li>`).join('')}</ul>` : '<p class="tf-mut">Mêmes ressources, mêmes attributs (seul le numéro de série a changé).</p>'}` : ''; })() : ''}${!isLock && sel > 0 ? alert('info', 'Grâce au versionnement, une version antérieure de l\'état peut être restaurée en cas d\'écrasement accidentel : c\'est l\'assurance vie de l\'équipe.') : ''}</div>` : ''}`;
    }
    const locks = keys.filter(k => /\.tflock$/.test(k));
    const good = `<details class="tf-det"><summary>Règles d'Aurora pour le compartiment d'état</summary><ul class="tf-gl"><li>${badge('versionnement', 'ok')} chaque écriture crée une version : on peut revenir à l'état d'avant une erreur.</li><li>${badge('chiffrement', 'ok')} <code>encrypt = true</code> côté backend et chiffrement par défaut du compartiment : l'état contient des secrets en clair.</li><li>${badge('accès', 'ok')} lecture et écriture réservées au rôle d'infrastructure et au rôle de la CI ; personne d'autre, pas même en lecture.</li><li>${badge('verrou', 'ok')} <code>use_lockfile = true</code> (Terraform ≥ 1.10) : un fichier <code>.tflock</code> posé par écriture conditionnelle S3 ; la table DynamoDB n'est plus nécessaire.</li><li>${badge('isolation', 'ok')} une clé par projet et par environnement : une erreur sur la préproduction ne touche jamais l'état de la production.</li><li>${badge('amorçage', 'i')} ce compartiment est créé une fois, à la main ou par un petit projet dédié à état local : il ne peut pas stocker l'état qui le décrit.</li></ul></details>`;
    return head + (locks.length ? alert('warn', `<b>${locks.length} verrou${locks.length > 1 ? 's' : ''} actif${locks.length > 1 ? 's' : ''}</b> : ${locks.map(k => `<button type="button" class="tf-lnk" data-act="bkopen" data-x="${esc(k)}">${esc(k)}</button>`).join(', ')}. Un verrou qui dure plus que l'opération signale souvent un processus interrompu.`) : alert('ok', 'Aucun verrou en cours.')) + good
      + table('bk', { rows: keys, key: k => k, rowAct: 'bkopen', search: k => k, ph: 'Filtrer par clé…', rowCls: k => /\.tflock$/.test(k) ? 'tf-click tf-rlock' : 'tf-click', empty: 'Aucun objet : aucun projet n\'utilise encore ce backend.', cols: [{ h: 'Clé', f: k => `${/\.tflock$/.test(k) ? ic('lock') : ic('state')} <code>${esc(k)}</code>`, s: k => k }, { h: 'Type', f: k => /\.tflock$/.test(k) ? badge('verrou', 'err') : k.startsWith('env:/') ? badge('état · espace ' + esc(k.split('/')[1]), 'i') : badge('état', 'ok') }, { h: 'Versions', f: k => String(bm.obj[k].length), s: k => bm.obj[k].length }, { h: 'Modifié', f: k => esc(TF.s3.get(L, b, k).t), s: k => TF.s3.get(L, b, k).t }, { h: 'Ressources', f: k => { if (/\.tflock$/.test(k)) return '—'; try { return String(TF.instances(JSON.parse(TF.s3.get(L, b, k).body)).length); } catch (e) { return '?'; } } }] });
  }
  function prettyState(body) { try { const j = JSON.parse(body); return JSON.stringify(j, (k, v) => (k === 'password' || k === 'result' || k === 'bcrypt_hash') && typeof v === 'string' ? v.slice(0, 3) + '…(en clair dans l\'état)' : v, 2); } catch (e) { return body; } }
  // ===================================================================== Inventaire AWS (objets réels, gérés ou non, dérive)
  function vCloud(r) {
    const man = managedMap(L); const T = V.cloudT; const flt = V.flt;
    const objs = t => Object.values(L.cloud.r[t] || {});
    const st = (t, o) => { const k = t + '|' + (TF.RT[t].imp === 'bucket' ? (o.bucket || o.id) : o.id); const m = man[k]; const d = m ? driftOf(L, t, o, m) : []; return { m, d }; };
    const head = `<div class="tf-ph"><div><h1>Inventaire AWS · eu-west-3</h1><p>Compte <code>${TF.ACCOUNT}</code> · rôle <code>AuroraInfraAdmin</code>. Ce que contient <b>réellement</b> le compte, comparé aux états Terraform de tous les projets de <code>~/infra</code>.</p></div></div>`;
    if (r.startsWith('cloud/')) {
      const [, t, id] = r.split('/'); const o = (L.cloud.r[t] || {})[decodeURIComponent(id || '')];
      if (!o) return head + alert('warn', 'Cet objet n\'existe plus dans le compte.') + btn('Retour à l\'inventaire', 'nav', { x: 'cloud', ic: 'back' });
      L.seen = L.seen || {}; if (L.seen.cloudObj !== t + '/' + o.id) { L.seen.cloudObj = t + '/' + o.id; changed(); }
      const { m, d } = st(t, o); const sch = TF.RT[t];
      const rows = Object.keys(o).filter(k => k !== 'tags').sort().map(k => `<tr class="${d.includes(k) ? 'tf-rdrift' : ''}"><th scope="row"><code>${esc(k)}</code></th><td><code class="tf-val">${(sch.args[k] && sch.args[k].sens) ? '(sensitive value)' : esc(TF.hcl(o[k]))}</code></td><td>${d.includes(k) ? `${badge('dérive', 'w')}<br><small>état : <code>${esc(TF.hcl(m.attrs[k]))}</code></small>` : ''}</td></tr>`).join('');
      let form = '';
      if (t === 'aws_instance') form = `<div class="tf-card"><header><h2>${ic('edit')} Modifier dans la console AWS</h2></header>${alert('warn', 'Toute modification faite ici, hors Terraform, crée une <b>dérive</b> : le prochain <code>terraform plan</code> proposera de la défaire, sauf si le code change aussi ou si l\'attribut est dans <code>ignore_changes</code>.')}
        <div class="tf-form"><label class="tf-fld"><span>Type d'instance</span><select data-f="itype" aria-label="Type d'instance">${Object.keys(TF.ITYPES).map(x => `<option${x === o.instance_type ? ' selected' : ''}>${x}</option>`).join('')}</select><small>${Object.entries(TF.ITYPES).map(([k, [c, g]]) => `${k} : ${c} vCPU, ${g} Gio`).join(' · ')}</small></label>
        <label class="tf-fld"><span>Ajouter une étiquette</span><div class="tf-row"><input data-f="tk" placeholder="Clé" aria-label="Clé de l'étiquette" value="${esc(V.tk || '')}"><input data-f="tv" placeholder="Valeur" aria-label="Valeur de l'étiquette" value="${esc(V.tv || '')}"></div>${V.tErr ? `<em role="alert">${esc(V.tErr)}</em>` : ''}</label>
        <div class="tf-fa">${btn('Appliquer dans AWS', 'clickops', { x: o.id, dng: 1, ic: 'edit' })}</div></div></div>`;
      if (t === 'aws_vpc_security_group_ingress_rule') form = `<div class="tf-card"><header><h2>Règle entrante</h2></header><p>${o.cidr_ipv4 === '0.0.0.0/0' && o.from_port <= 22 && o.to_port >= 22 ? alert('err', '<b>SSH ouvert à tout Internet.</b> Exposition directe aux scans et au bourrage d\'identifiants ; l\'accès d\'administration passe par le bastion ou SSM Session Manager.') : ''}</p><div class="tf-fa">${btn('Révoquer la règle', 'revoke', { x: o.id, dng: 1, ic: 'trash' })}</div><p class="tf-mut tf-small">Équivalent CLI : <code>aws ec2 revoke-security-group-ingress --group-id ${esc(o.security_group_id)} --security-group-rule-ids ${esc(o.id)}</code></p></div>`;
      return head + `<div class="tf-bc">${btn('Inventaire', 'nav', { x: 'cloud', ic: 'back', sm: 1, ghost: 1 })}<code>${esc(o.id)}</code></div>
        <div class="tf-card"><header><h2>${esc((TYPES.find(x => x[0] === t) || [t, TF.RT[t] ? TF.RT[t].label : t])[1])} · ${esc(nameOf(t, o))}</h2><div>${m ? badge('géré : ' + esc(m.addr), 'ok') + ' ' + badge(esc(m.dir.replace(INFRA + '/', '')) + (m.ws !== 'default' ? ' · ' + esc(m.ws) : ''), 'i') : badge('non géré par Terraform', 'err')}${d.length ? ' ' + badge(d.length + ' écart' + (d.length > 1 ? 's' : ''), 'w') : ''}</div></header>
        ${!m ? alert('info', 'Aucun état ne référence cet objet. Pour l\'adopter sans le recréer : un bloc <code>import</code> (ou <code>terraform import</code>) vers une adresse de ressource déclarée dans le code.') : ''}
        <div class="tf-tscroll"><table class="tf-t tf-kvt"><tbody>${rows}</tbody></table></div></div>${cloudExtra(t, o)}${form}`;
    }
    const all = []; for (const [t] of TYPES) for (const o of objs(t)) { const s = st(t, o); all.push({ t, o, m: s.m, d: s.d }); }
    const counts = { all: all.length, managed: all.filter(x => x.m).length, unmanaged: all.filter(x => !x.m).length, drift: all.filter(x => x.d.length).length };
    const rows = all.filter(x => x.t === T || T === 'tous').filter(x => flt === 'all' || (flt === 'managed' ? x.m : flt === 'unmanaged' ? !x.m : x.d.length));
    return head + `<div class="tf-kpis">${[['Objets', counts.all, 'n'], ['Gérés', counts.managed, 'ok'], ['Non gérés', counts.unmanaged, counts.unmanaged ? 'err' : 'n'], ['En dérive', counts.drift, counts.drift ? 'w' : 'n']].map(([l, v, k]) => `<div class="tf-kpi tf-k-${k}"><small>${l}</small><b>${v}</b></div>`).join('')}</div>
      <div class="tf-tabs" role="tablist" aria-label="Type de ressource">${[['tous', 'Tous']].concat(TYPES).map(([k, l]) => `<button type="button" role="tab" aria-selected="${T === k}" class="${T === k ? 'on' : ''}" data-act="ctype" data-x="${k}">${l} <i>${k === 'tous' ? all.length : objs(k).length}</i></button>`).join('')}</div>
      <div class="tf-seg" role="group" aria-label="Filtrer">${[['all', 'Tous'], ['managed', 'Gérés'], ['unmanaged', 'Non gérés'], ['drift', 'En dérive']].map(([k, l]) => `<button type="button" data-act="cflt" data-x="${k}" class="${flt === k ? 'on' : ''}" aria-pressed="${flt === k}">${l}</button>`).join('')}</div>`
      + table('cloud', { rows, key: x => x.t + '/' + encodeURIComponent(TF.RT[x.t].imp === 'bucket' ? (x.o.bucket || x.o.id) : x.o.id), rowAct: 'copen', search: x => nameOf(x.t, x.o) + ' ' + x.o.id + ' ' + x.t, ph: 'Filtrer par nom, identifiant…', empty: 'Aucun objet pour ce filtre.', rowCls: x => 'tf-click' + (!x.m ? ' tf-runm' : x.d.length ? ' tf-rdrift' : ''),
        cols: [{ h: 'Nom', f: x => esc(nameOf(x.t, x.o)), s: x => nameOf(x.t, x.o) }, { h: 'Type', f: x => `<small>${esc(x.t.replace('aws_', ''))}</small>`, s: x => x.t }, { h: 'Identifiant', f: x => `<code>${esc(x.o.id)}</code>`, s: x => x.o.id }, { h: 'Terraform', f: x => x.m ? `${badge('géré', 'ok')} <small><code>${esc(x.m.addr)}</code></small>` : badge('non géré', 'err'), s: x => x.m ? 1 : 0 }, { h: 'Dérive', f: x => x.d.length ? badge(x.d.join(', '), 'w') : '<span class="tf-mut">—</span>', s: x => x.d.length }] });
  }
  // ===================================================================== Graphe de dépendances (références statiques)
  function graphOf(dir) {
    const m = TF.loadModule(L, dir); const nodes = {}; const edges = [];
    const add = (id, kind) => { if (!nodes[id]) nodes[id] = { id, kind, deps: new Set() }; return nodes[id]; };
    const scan = (from, body) => { for (const [e] of TF.bodyExprs(body, [])) TF.walkExprs(e, x => { const f = TF.flatRef(x); if (!f) return; const s = f.steps; let to = null; if (f.root === 'data' && s[1]) to = 'data.' + s[0].a + '.' + s[1].a; else if (f.root === 'var' && s[0]) to = 'var.' + s[0].a; else if (f.root === 'local' && s[0]) to = 'local.' + s[0].a; else if (f.root === 'module' && s[0]) to = 'module.' + s[0].a; else if (/^[a-z0-9]+_[a-z0-9_]+$/.test(f.root) && s[0] && s[0].k === 'get') to = f.root + '.' + s[0].a; if (to && to !== from) { from && nodes[from].deps.add(to); } return false; }); };
    for (const v of Object.keys(m.variables)) add('var.' + v, 'var');
    for (const r of Object.values(m.data)) add('data.' + r.type + '.' + r.name, 'data');
    for (const r of Object.values(m.resources)) add(r.type + '.' + r.name, 'res');
    for (const c of Object.values(m.modules)) add('module.' + c.name, 'mod');
    for (const o of Object.keys(m.outputs)) add('output.' + o, 'out');
    for (const [k, l] of Object.entries(m.locals)) add('local.' + k, 'loc');
    for (const r of Object.values(m.data)) scan('data.' + r.type + '.' + r.name, r.block.body);
    for (const r of Object.values(m.resources)) scan(r.type + '.' + r.name, r.block.body);
    for (const c of Object.values(m.modules)) scan('module.' + c.name, c.block.body);
    for (const o of Object.values(m.outputs)) scan('output.' + o.name, o.block.body);
    for (const [k, l] of Object.entries(m.locals)) TF.walkExprs(l.expr, x => { const f = TF.flatRef(x); if (!f) return; if (f.root === 'var' && f.steps[0]) nodes['local.' + k].deps.add('var.' + f.steps[0].a); else if (/^[a-z0-9]+_[a-z0-9_]+$/.test(f.root) && f.steps[0]) nodes['local.' + k].deps.add(f.root + '.' + f.steps[0].a); else if (f.root === 'local' && f.steps[0]) nodes['local.' + k].deps.add('local.' + f.steps[0].a); return false; });
    for (const n of Object.values(nodes)) for (const d of n.deps) if (nodes[d]) edges.push([n.id, d]);
    const depth = {}; const dfs = (id, seen) => { if (depth[id] != null) return depth[id]; if (seen.has(id)) return 0; seen.add(id); let dd = 0; for (const d of nodes[id].deps) if (nodes[d]) dd = Math.max(dd, dfs(d, seen) + 1); depth[id] = dd; return dd; };
    for (const id of Object.keys(nodes)) dfs(id, new Set());
    return { nodes, edges, depth, mod: m };
  }
  function vGraph(dir) {
    const g = graphOf(dir); const ids = Object.keys(g.nodes);
    if (!ids.length) return `<div class="tf-ph"><div><h1>Graphe de dépendances</h1></div></div><div class="tf-empty">${ic('graph', 'tf-big')}<h2>Aucune configuration</h2><p>Écris d'abord des fichiers .tf dans ce projet.</p></div>`;
    const cols = {}; for (const id of ids) (cols[g.depth[id]] = cols[g.depth[id]] || []).push(id);
    const ncol = Math.max(...Object.keys(cols).map(Number)) + 1; const W = 230, Hh = 34, gapX = 60, gapY = 14; const maxRows = Math.max(...Object.values(cols).map(c => c.length));
    const pos = {}; Object.entries(cols).forEach(([c, list]) => list.sort().forEach((id, i) => { pos[id] = { x: 16 + Number(c) * (W + gapX), y: 16 + i * (Hh + gapY) }; }));
    const svgW = 32 + ncol * W + (ncol - 1) * gapX, svgH = 32 + maxRows * (Hh + gapY);
    const kindCls = k => 'tf-g-' + k; const sel = V.gsel;
    const near = new Set(sel ? [sel].concat(g.edges.filter(e => e[0] === sel).map(e => e[1])).concat(g.edges.filter(e => e[1] === sel).map(e => e[0])) : []);
    const edges = g.edges.map(([a, b]) => { const p = pos[a], q = pos[b]; const x1 = p.x, y1 = p.y + Hh / 2, x2 = q.x + W, y2 = q.y + Hh / 2; const mx = (x1 + x2) / 2; return `<path class="tf-g-e${sel && (a === sel || b === sel) ? ' on' : ''}" d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" marker-end="url(#tfarr)"/>`; }).join('');
    const nodes = ids.map(id => { const p = pos[id]; const lbl = id.length > 30 ? id.slice(0, 29) + '…' : id; return `<g class="tf-g-n ${kindCls(g.nodes[id].kind)}${sel === id ? ' sel' : ''}${sel && !near.has(id) ? ' dim' : ''}" data-act="gsel" data-x="${esc(id)}" tabindex="0" role="button" aria-label="${esc(id)}"><rect x="${p.x}" y="${p.y}" width="${W}" height="${Hh}" rx="7"/><text x="${p.x + 10}" y="${p.y + 21}">${esc(lbl)}</text></g>`; }).join('');
    L.seen = L.seen || {}; if (L.seen.graph !== dir) { L.seen.graph = dir; setTimeout(changed, 0); }
    const info = sel && g.nodes[sel] ? `<div class="tf-card"><header><h2><code>${esc(sel)}</code></h2></header><p>Dépend de : ${Array.from(g.nodes[sel].deps).filter(d => g.nodes[d]).map(d => `<code>${esc(d)}</code>`).join(', ') || 'rien'}.</p><p>Utilisé par : ${g.edges.filter(e => e[1] === sel).map(e => `<code>${esc(e[0])}</code>`).join(', ') || 'personne'}.</p><p class="tf-mut tf-small">Terraform crée dans l'ordre des dépendances (de droite à gauche ici) et détruit dans l'ordre inverse ; ce qui est indépendant part en parallèle (10 opérations par défaut, <code>-parallelism</code>).</p></div>` : '';
    return `<div class="tf-ph"><div><h1>Graphe de dépendances</h1><p>Références entre blocs du module racine de <code>${esc(P.base(dir))}</code>, comme <code>terraform graph</code>. Clique un nœud pour voir ses voisins.</p></div></div>
      <div class="tf-leg">${[['res', 'ressource'], ['data', 'source de données'], ['mod', 'module'], ['var', 'variable'], ['loc', 'local'], ['out', 'sortie']].map(([k, l]) => `<span><i class="${kindCls(k)}"></i>${l}</span>`).join('')}</div>
      <div class="tf-gwrap"><svg class="tf-graph" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" role="img" aria-label="Graphe de dépendances"><defs><marker id="tfarr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 8 4 0 8z" class="tf-g-ah"/></marker></defs>${edges}${nodes}</svg></div>${info}`;
  }
  // ===================================================================== Dépôt git
  function vGit(dir) {
    const root = TF.git.root(L, dir); if (!root) return `<div class="tf-ph"><div><h1>Dépôt git</h1></div></div><div class="tf-empty">${ic('git', 'tf-big')}<h2>Pas de dépôt</h2><p>Ce projet n'est pas versionné. Au terminal : <code>git init</code>, un <code>.gitignore</code> adapté (<code>.terraform/</code>, <code>*.tfstate</code>, <code>*.tfstate.*</code>), puis un premier commit.</p></div>`;
    const g = L.git[root]; const s = TF.git.status(L, root); const sel = V.gitSel;
    const stList = (title, arr, tone) => arr.length ? `<h3>${title}</h3><ul class="tf-gl">${arr.map(x => `<li>${badge(Array.isArray(x) ? x[0] : 'non suivi', tone)} <button type="button" class="tf-lnk" data-act="gitfile" data-x="${esc(Array.isArray(x) ? x[1] : x)}">${esc(Array.isArray(x) ? x[1] : x)}</button></li>`).join('')}</ul>` : '';
    const risky = s.untracked.concat(s.staged.map(x => x[1])).filter(f => /\.tfstate|\.tfvars$|\.pem$/.test(f));
    let diff = '';
    if (sel && sel.f) { const W = TF.git.workTree(L, root); const a = g.index[sel.f] != null ? g.index[sel.f] : (TF.git.headTree(g)[sel.f] || ''); const b = W[sel.f] != null ? W[sel.f] : (FS.read(L, root + '/' + sel.f) || ''); diff = `<div class="tf-card"><header><h2>Différences · <code>${esc(sel.f)}</code></h2></header><pre class="tf-pre">${TF.unified(a, b, 3).map(l => `<span class="${/^\+/.test(l) ? 'tf-p-add' : /^-/.test(l) ? 'tf-p-del' : /^@@/.test(l) ? 'tf-p-hd' : ''}">${esc(l)}</span>`).join('\n') || '(aucune différence)'}</pre></div>`; }
    if (sel && sel.c != null) { const c = g.commits[sel.c]; const prev = sel.c > 0 ? g.commits[sel.c - 1].tree : {}; const files = Array.from(new Set(Object.keys(prev).concat(Object.keys(c.tree)))).filter(f => prev[f] !== c.tree[f]); diff = `<div class="tf-card"><header><h2>Commit <code>${c.id.slice(0, 7)}</code> · ${esc(c.msg)}</h2></header><p class="tf-mut">${esc(c.author)} · ${esc(c.t)}</p>${files.map(f => `<h3><code>${esc(f)}</code></h3><pre class="tf-pre">${TF.unified(prev[f] || '', c.tree[f] || '', 2).map(l => `<span class="${/^\+/.test(l) ? 'tf-p-add' : /^-/.test(l) ? 'tf-p-del' : /^@@/.test(l) ? 'tf-p-hd' : ''}">${esc(l)}</span>`).join('\n')}</pre>`).join('')}</div>`; }
    return `<div class="tf-ph"><div><h1>Dépôt git · <code>${esc(root.replace(TF.HOME, '~'))}</code></h1><p>Branche <b>${esc(g.branch)}</b> · ${g.commits.length} commit${g.commits.length > 1 ? 's' : ''}. Lecture seule : les commandes git se tapent au terminal.</p></div></div>
      ${risky.length ? alert('err', `<b>Ne committe pas :</b> ${risky.map(f => `<code>${esc(f)}</code>`).join(', ')}. Un état ou des variables peuvent contenir des secrets en clair ; complète le <code>.gitignore</code>.`) : ''}
      <div class="tf-cols"><div class="tf-card"><header><h2>Statut</h2></header>${stList('Prêt à être commité', s.staged, 'ok')}${stList('Modifié, non indexé', s.unstaged, 'w')}${stList('Non suivi', s.untracked, 'n')}${!s.staged.length && !s.unstaged.length && !s.untracked.length ? alert('ok', 'Arbre de travail propre.') : ''}</div>
      <div class="tf-card"><header><h2>Historique</h2></header>${g.commits.length ? `<ol class="tf-log">${g.commits.map((c, i) => [c, i]).reverse().map(([c, i]) => `<li><button type="button" class="tf-lnk" data-act="gitcommit" data-x="${i}"><code>${c.id.slice(0, 7)}</code></button> ${esc(c.msg)} <small class="tf-mut">${esc(c.author.split(' <')[0])}</small></li>`).join('')}</ol>` : '<p class="tf-mut">Aucun commit.</p>'}</div></div>${diff}`;
  }
  // ===================================================================== Variables, locals et sorties du module racine
  function vVars(dir) {
    const m = TF.loadModule(L, dir); const vs = Object.values(m.variables); let rv = null; try { rv = TF.rootVarValues(L, dir, m, { cwd: dir }); } catch (e) { rv = null; }
    const tfvars = FS.ls(L, dir).filter(n => /\.tfvars$/.test(n)); const envs = Object.keys(L.env).filter(k => k.startsWith('TF_VAR_'));
    const typ = v => { if (!v.typeE) return 'any'; const s = e => e.k === 'var' ? e.n : e.k === 'call' ? `${e.fn}(${e.args.map(s).join(', ')})` : e.k === 'obj' ? '{…}' : '?'; return s(v.typeE); };
    const src = n => rv && rv.src[n] ? (rv.src[n] === 'env' ? 'TF_VAR_' + n : rv.src[n] === 'cli' ? '-var' : rv.src[n]) : 'défaut';
    const valOf = n => { if (!rv) return '—'; if (rv.missing.includes(n)) return badge('aucune valeur', 'err'); const v = rv.vals[n]; return m.variables[n].sensitive ? '<span class="tf-sens">(sensitive value)</span>' : `<code>${esc(TF.hcl(v))}</code>`; };
    return `<div class="tf-ph"><div><h1>Entrées et sorties</h1><p>Ce que le module racine de <code>${esc(P.base(dir))}</code> attend (variables), calcule (locals) et publie (sorties).</p></div></div>
      ${alert('info', 'Ordre de priorité des valeurs, du plus faible au plus fort : défaut du bloc <code>variable</code> → variables d\'environnement <code>TF_VAR_*</code> → <code>terraform.tfvars</code> → <code>*.auto.tfvars</code> (ordre alphabétique) → <code>-var</code> et <code>-var-file</code> dans l\'ordre de la ligne de commande.')}
      <div class="tf-card"><header><h2>Variables (${vs.length})</h2><div>${tfvars.map(f => badge(f, 'i')).join(' ')}${envs.map(e => badge(e, 'n')).join(' ')}</div></header>
      ${table('vars', { rows: vs, key: v => v.name, cols: [{ h: 'Nom', f: v => `<code>var.${esc(v.name)}</code>${v.sensitive ? ' ' + badge('sensitive', 'w') : ''}`, s: v => v.name }, { h: 'Type', f: v => `<code>${esc(typ(v))}</code>` }, { h: 'Valeur retenue', f: v => valOf(v.name) }, { h: 'Source', f: v => esc(src(v.name)) }, { h: 'Validation', f: v => v.validations.length ? badge(v.validations.length + ' règle' + (v.validations.length > 1 ? 's' : ''), 'ok') : '<span class="tf-mut">aucune</span>' }, { h: 'Description', f: v => v.desc ? esc(v.desc) : badge('à documenter', 'w') }], empty: 'Aucune variable : tout est codé en dur (acceptable pour un petit projet, pas pour un module réutilisable).' })}</div>
      ${rv && rv.diags.length ? `<pre class="tf-pre">${planHtml(rv.diags.map(d => TF.renderDiag(L, d, dir)).join('\n'))}</pre>` : ''}
      <div class="tf-cols"><div class="tf-card"><header><h2>Locals (${Object.keys(m.locals).length})</h2></header>${Object.keys(m.locals).length ? `<dl class="tf-kv">${Object.entries(m.locals).map(([k, l]) => `<div><dt><code>local.${esc(k)}</code></dt><dd><small class="tf-mut">${esc(l.file)}:${l.line}</small></dd></div>`).join('')}</dl>` : '<p class="tf-mut">Aucune valeur locale.</p>'}</div>
      <div class="tf-card"><header><h2>Sorties (${Object.keys(m.outputs).length})</h2></header>${Object.keys(m.outputs).length ? `<dl class="tf-kv">${Object.values(m.outputs).map(o => `<div><dt><code>${esc(o.name)}</code></dt><dd>${o.sensitive ? badge('sensitive', 'w') : badge('publique', 'n')} <small class="tf-mut">${esc(o.desc || '')}</small></dd></div>`).join('')}</dl>` : '<p class="tf-mut">Aucune sortie.</p>'}</div></div>`;
  }
  // ===================================================================== Dépendances : fournisseurs verrouillés, modules, version de Terraform
  function vDeps(dir) {
    const m = TF.loadModule(L, dir); const lk = TF.lockFile(L, dir); const calls = TF.collectModuleCalls(L, m); let mj = null; try { mj = JSON.parse(FS.read(L, dir + '/.terraform/modules/modules.json') || 'null'); } catch (e) { mj = null; }
    const req = m.terraform.required_providers; const rv = m.terraform.required_version && m.terraform.required_version.v;
    const rows = Object.entries(req).map(([n, p]) => { const sel = lk && lk[p.source]; const reg = TF.REG[p.source]; const ok = sel && (!p.version || TF.vmatch(sel.version, p.version)); const cand = reg ? reg.versions.filter(v => !p.version || TF.vmatch(v, p.version)) : []; return { n, p, sel, ok, newest: cand[cand.length - 1], reg }; });
    return `<div class="tf-ph"><div><h1>Dépendances</h1><p>Terraform <b>${TF.TFV}</b> installé sur adm-ql01${rv ? ` · contrainte du projet <code>required_version = "${esc(rv)}"</code> ${TF.vmatch(TF.TFV, rv) ? badge('respectée', 'ok') : badge('non respectée', 'err')}` : ' · ' + badge('aucune contrainte required_version', 'w')}</p></div></div>
      <div class="tf-card"><header><h2>Fournisseurs</h2><div>${lk ? badge('.terraform.lock.hcl présent', 'ok') : badge('pas de fichier de verrouillage', 'w')}</div></header>
      ${table('deps', { rows, key: x => x.n, cols: [{ h: 'Nom local', f: x => `<code>${esc(x.n)}</code>` }, { h: 'Source', f: x => `<code>${esc(TF.PROV_ADDR(x.p.source))}</code>` }, { h: 'Contrainte', f: x => x.p.version ? `<code>${esc(x.p.version)}</code>` : badge('aucune', 'w') }, { h: 'Version verrouillée', f: x => x.sel ? `<code>${esc(x.sel.version)}</code> ${x.ok ? badge('conforme', 'ok') : badge('hors contrainte', 'err')}` : badge('non initialisé', 'w') }, { h: 'Plus récente admise', f: x => x.newest ? `<code>${esc(x.newest)}</code>${x.sel && x.newest !== x.sel.version ? ' ' + badge('init -upgrade', 'i') : ''}` : '—' }], empty: 'Aucun bloc required_providers : Terraform devinerait « hashicorp/<nom> » sans contrainte de version.' })}
      <p class="tf-mut tf-small">Opérateur <code>~&gt; 6.0</code> : toute 6.x, jamais 7.0. <code>~&gt; 6.24.0</code> : correctifs 6.24.x seulement. Le fichier de verrouillage fige la version <b>exacte</b> et ses empreintes (<code>h1:</code>, <code>zh:</code>) : on le committe pour que la CI et les collègues installent exactement le même binaire.</p></div>
      <div class="tf-card"><header><h2>Modules</h2></header>${calls.length ? table('mods', { rows: calls, key: c => c.key, cols: [{ h: 'Appel', f: c => `<code>module.${esc(c.key)}</code>` }, { h: 'Source', f: c => `<code>${esc(c.source)}</code> ${c.local ? badge('local', 'n') : badge('registre', 'i')}` }, { h: 'Installé', f: c => mj && mj.Modules.some(x => x.Key === c.key) ? badge('oui', 'ok') : badge('terraform init requis', 'w') }] }) : '<p class="tf-mut">Aucun appel de module.</p>'}</div>
      ${lk ? `<details class="tf-det"><summary>Contenu de .terraform.lock.hcl</summary><pre class="tf-pre">${hl(FS.read(L, dir + '/.terraform.lock.hcl'))}</pre></details>` : ''}`;
  }
  // ===================================================================== Aide-mémoire
  function vHelp() {
    const sec = (t, rows) => `<div class="tf-card"><header><h2>${t}</h2></header><dl class="tf-cheat">${rows.map(([c, d]) => `<div><dt><code>${esc(c)}</code></dt><dd>${d}</dd></div>`).join('')}</dl></div>`;
    return `<div class="tf-ph"><div><h1>Aide-mémoire</h1><p>Les commandes du quotidien, telles qu'on les tape au terminal adm-ql01.</p></div></div><div class="tf-cols">
      ${sec('Cycle de base', [['terraform init', 'Installe fournisseurs et modules, configure le backend, écrit .terraform.lock.hcl (à relancer après tout changement de module, de fournisseur ou de backend).'], ['terraform fmt -recursive', 'Format canonique (indentation, alignement des =). En CI : -check.'], ['terraform validate', 'Syntaxe, schémas, références. Ne contacte pas AWS.'], ['terraform plan -out=tfplan', 'Calcule et enregistre le plan à relire.'], ['terraform apply tfplan', 'Applique exactement ce plan, sans nouvelle question.']])}
      ${sec('Lire et interroger', [['terraform show', 'État lisible ; terraform show tfplan pour un plan enregistré.'], ['terraform output -raw nom', 'Valeur brute d\'une sortie, idéale dans un script.'], ['terraform state list / show ADDR', 'Inventaire de l\'état, fiche d\'une instance ; state pull affiche l\'état brut (JSON, format version 4).'], ['terraform console', 'Évaluer une expression (> local.env, > cidrsubnet(...)).'], ['terraform graph', 'Graphe des dépendances au format DOT.'], ['terraform providers', 'Arbre des fournisseurs exigés par le code et par l\'état.'], ['terraform validate -json', 'Diagnostics lisibles par une machine (annotations de revue en CI).']])}
      ${sec('Changer sans détruire', [['moved { from = … to = … }', 'Renommer ou déplacer dans un module, en le documentant.'], ['import { to = … id = … }', 'Adopter un objet existant ; plan -generate-config-out=… écrit le code.'], ['removed { from = … lifecycle { destroy = false } }', 'Ne plus gérer un objet sans le supprimer.'], ['terraform plan -replace=ADDR', 'Forcer le remplacement d\'une instance (remplace taint).'], ['terraform apply -refresh-only', 'Accepter une dérive dans l\'état, sans toucher au réel.']])}
      ${sec('Expressions HCL', [['"srv-${var.nom}"', 'Interpolation dans une chaîne.'], ['var.env == "prod" ? "t3.small" : "t3.micro"', 'Condition ternaire.'], ['[for s in aws_subnet.app : s.id]', 'Liste construite par expression for.'], ['{ for k, s in aws_subnet.app : k => s.id }', 'Objet (map) construit par expression for.'], ['aws_instance.web[*].id', 'Opérateur splat : un attribut de toutes les instances.'], ['lookup(local.taille, local.env, "t3.micro")', 'Lecture d\'une table avec valeur par défaut.']])}
      ${sec('Fonctions utiles', [['toset(["a", "b"])', 'Ensemble de chaînes : ce qu\'attend for_each (une liste brute est refusée).'], ['merge(local.tags, { Role = "front" })', 'Fusion de maps, la dernière gagne.'], ['cidrsubnet("10.40.0.0/16", 8, 2)', 'Découpe d\'un réseau : donne 10.40.2.0/24.'], ['format("%s-%02d", "web", 3)', 'Mise en forme : web-03.'], ['try(var.cfg.port, 443)', 'Valeur de repli si l\'accès échoue.'], ['coalesce(var.nom, "defaut")', 'Premier argument non nul et non vide.']])}
      ${sec('Méta-arguments et cycle de vie', [['count = 3', 'N instances indexées [0], [1], [2] ; retirer l\'élément du milieu décale les suivants.'], ['for_each = var.subnets', 'Instances indexées par clé ["a"] : stables quand on ajoute ou retire.'], ['depends_on = [aws_iam_role_policy.x]', 'Dépendance invisible dans les références (à utiliser rarement).'], ['lifecycle { create_before_destroy = true }', 'Créer le remplaçant avant de supprimer l\'ancien.'], ['lifecycle { prevent_destroy = true }', 'Le plan échoue s\'il prévoit de détruire cet objet.'], ['lifecycle { ignore_changes = [tags["X"]] }', 'Ne plus corriger un attribut géré ailleurs.']])}
      ${sec('Travail en équipe', [['backend "s3" { use_lockfile = true }', 'État partagé, chiffré, verrou natif S3 (Terraform ≥ 1.10).'], ['terraform init -migrate-state', 'Changer de backend en copiant l\'état.'], ['terraform force-unlock ID', 'Lever un verrou orphelin, après vérification.'], ['terraform workspace new|select|list', 'Plusieurs états pour un même code.'], ['terraform plan -detailed-exitcode', 'Code 2 s\'il y a des changements : détection de dérive en CI.']])}
    </div>`;
  }
  // ===================================================================== Contrôles (politique en code, à la manière de tflint / Checkov / Trivy)
  const RULES = [
    { id: 'AUR-001', sev: 'haute', t: 'Contrainte de version du fournisseur absente', why: 'Sans contrainte, un init sur un autre poste peut installer une version majeure incompatible (passage 5.x vers 6.x).', test: (m) => Object.entries(m.terraform.required_providers).filter(([, p]) => !p.version).map(([n]) => `required_providers.${n}`) },
    { id: 'AUR-002', sev: 'moyenne', t: 'required_version non déclaré', why: 'Fixer la version de Terraform évite qu\'un collègue sur une version plus ancienne réécrive l\'état dans un format qu\'il comprend mal.', test: (m) => Object.keys(m.files).length && !m.terraform.required_version ? ['terraform'] : [] },
    { id: 'AUR-010', sev: 'critique', t: 'Port d\'administration ouvert à Internet', why: 'SSH (22) ou RDP (3389) depuis 0.0.0.0/0 : cible immédiate des scans et du bourrage d\'identifiants. Passer par le bastion ou SSM.', test: (m, ev) => resList(m, 'aws_vpc_security_group_ingress_rule').filter(r => { const a = ev(r); return a.cidr_ipv4 === '0.0.0.0/0' && a.from_port != null && ((a.from_port <= 22 && a.to_port >= 22) || (a.from_port <= 3389 && a.to_port >= 3389)); }).map(r => r.type + '.' + r.name) },
    { id: 'AUR-011', sev: 'haute', t: 'IMDSv2 non imposé sur une instance', why: 'Sans http_tokens = "required", une faille SSRF dans l\'application peut lire les identifiants du rôle de l\'instance via le service de métadonnées (IMDSv1).', test: (m) => resList(m, 'aws_instance').filter(r => { const b = (r.blocks.metadata_options || [])[0]; if (!b) return true; const a = TF.attrsOf(b.body); return !a.http_tokens || (a.http_tokens.expr.k === 'lit' && a.http_tokens.expr.v !== 'required'); }).map(r => r.type + '.' + r.name) },
    { id: 'AUR-020', sev: 'haute', t: 'Compartiment S3 sans blocage de l\'accès public', why: 'Les quatre options de aws_s3_bucket_public_access_block empêchent qu\'une ACL ou une politique trop large rende les données publiques.', test: (m) => resList(m, 'aws_s3_bucket').filter(b => !resList(m, 'aws_s3_bucket_public_access_block').some(p => refersTo(p, b))).map(r => r.type + '.' + r.name) },
    { id: 'AUR-021', sev: 'moyenne', t: 'Compartiment S3 non versionné', why: 'Le versionnement permet de récupérer un objet écrasé ou supprimé ; indispensable pour un état Terraform ou des exports.', test: (m) => resList(m, 'aws_s3_bucket').filter(b => !resList(m, 'aws_s3_bucket_versioning').some(p => refersTo(p, b))).map(r => r.type + '.' + r.name) },
    { id: 'AUR-030', sev: 'critique', t: 'Base de données sans protection contre la suppression', why: 'Une base de production doit combiner deletion_protection (côté AWS) et lifecycle { prevent_destroy = true } (côté Terraform).', test: (m, ev) => resList(m, 'aws_db_instance').filter(r => !(ev(r).deletion_protection === true && r.lifecycle.prevent_destroy)).map(r => r.type + '.' + r.name) },
    { id: 'AUR-031', sev: 'haute', t: 'Stockage de base non chiffré', why: 'storage_encrypted force un remplacement s\'il est activé après coup : à décider dès la création.', test: (m, ev) => resList(m, 'aws_db_instance').filter(r => ev(r).storage_encrypted !== true).map(r => r.type + '.' + r.name) },
    { id: 'AUR-040', sev: 'haute', t: 'Secret en clair dans le code', why: 'Un mot de passe écrit en dur finit dans git et dans les journaux de CI. Utiliser random_password, un gestionnaire de secrets ou un argument write-only.', test: (m) => resList(m, 'aws_db_instance').filter(r => r.args.password && r.args.password.expr.k === 'lit').map(r => r.type + '.' + r.name) },
    { id: 'AUR-050', sev: 'basse', t: 'Variable non documentée', why: 'La description apparaît dans les invites et la documentation générée (terraform-docs) : c\'est l\'interface du module.', test: (m) => Object.values(m.variables).filter(v => !v.desc).map(v => 'var.' + v.name) },
    { id: 'AUR-051', sev: 'basse', t: 'Fichier non formaté', why: 'Un code au format canonique rend les revues lisibles : seules les vraies modifications apparaissent dans le diff.', test: (m) => Object.entries(m.files).filter(([f, s]) => { try { return TF.fmt(s, f) !== s; } catch (e) { return false; } }).map(([f]) => f) },
  ];
  function resList(m, t) { return Object.values(m.resources).filter(r => r.type === t); }
  function refersTo(p, b) { const a = p.args.bucket; if (!a) return false; let hit = false; TF.walkExprs(a.expr, x => { const f = TF.flatRef(x); if (f && f.root === b.type && f.steps[0] && f.steps[0].a === b.name) hit = true; }); if (a.expr.k === 'lit' && b.args.bucket && b.args.bucket.expr.k === 'lit' && a.expr.v === b.args.bucket.expr.v) hit = true; return hit; }
  function vReview(dir) {
    const m = TF.loadModule(L, dir); const lit = r => { const o = {}; for (const [k, a] of Object.entries(r.args)) if (a.expr.k === 'lit') o[k] = a.expr.v; return o; };
    if (m.diags.some(d => d.sev === 'error')) return `<div class="tf-ph"><div><h1>Contrôles</h1></div></div>` + alert('err', 'Le code ne s\'analyse pas (erreur de syntaxe). Corrige d\'abord les erreurs signalées par l\'éditeur ou <code>terraform validate</code>.');
    const res = RULES.map(r => ({ r, hits: r.test(m, lit) }));
    const bad = res.filter(x => x.hits.length); const score = Math.round(100 * (res.length - bad.length) / res.length);
    const sevTone = s => ({ critique: 'err', haute: 'err', moyenne: 'w', basse: 'n' })[s];
    L.seen = L.seen || {}; if (L.seen.review !== dir + bad.length) { L.seen.review = dir + bad.length; L.ui.reviewBad = bad.length; setTimeout(changed, 0); }
    return `<div class="tf-ph"><div><h1>Contrôles du code</h1><p>Analyse statique de <code>${esc(P.base(dir))}</code>, comme le ferait un outil de politique en code dans la chaîne CI (tflint, Checkov, Trivy, OPA). Elle lit le code, pas l'infrastructure.</p></div><div class="tf-score" aria-label="Score ${score} sur 100"><b>${score}</b><small>/100</small></div></div>
      ${bad.length ? '' : alert('ok', 'Aucun écart sur les règles d\'Aurora. Pense quand même à relire le plan : une règle ne remplace pas un relecteur.')}
      <ul class="tf-rules">${res.map(({ r, hits }) => `<li class="${hits.length ? 'tf-rko' : 'tf-rok'}"><div class="tf-rh">${hits.length ? ic('warn') : ic('ok')}<b>${r.id}</b> ${badge(r.sev, hits.length ? sevTone(r.sev) : 'ok')} <span>${esc(r.t)}</span></div>${hits.length ? `<p>${esc(r.why)}</p><p>Concerné : ${hits.map(h => `<code>${esc(h)}</code>`).join(', ')}</p>` : ''}</li>`).join('')}</ul>`;
  }

  // ===================================================================== plan du fichier ouvert (blocs de premier niveau)
  function outlineHtml() {
    if (!V.ed || !/\.tf$/.test(V.ed.path)) return ''; let body; try { body = TF.parseHcl(V.ed.buf, P.base(V.ed.path)); } catch (e) { return ''; }
    const blocks = body.filter(b => b.type === 'block'); if (!blocks.length) return '';
    const kindTone = { resource: 'ok', data: 'i', module: 'i', variable: 'n', output: 'n', locals: 'n', moved: 'w', import: 'w', removed: 'w', terraform: 'n', provider: 'n' };
    return `<ol class="tf-outline">${blocks.map(b => `<li><button type="button" class="tf-si" data-act="goline" data-x="${b.line}" title="${esc(b.btype)} · lignes ${b.line}–${b.end}"><b class="tf-ob tf-ob-${kindTone[b.btype] || 'n'}">${esc(b.btype.slice(0, 3))}</b><span>${esc(b.labels.join('.') || b.btype)}</span><i>${b.line}</i></button></li>`).join('')}</ol>`;
  }
  // ===================================================================== recherche dans les fichiers du projet
  function searchSide(dir) {
    const q = V.sq || ''; const hits = [];
    if (q.length >= 2) { let re; try { re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); } catch (e) { re = null; }
      if (re) for (const k of FS.walk(L, dir)) { if (L.fs[k].t !== 'f' || k.includes('/.terraform/') || /\.tfstate/.test(k) || L.plans[k]) continue; L.fs[k].c.split('\n').forEach((ln, i) => { if (re.test(ln)) hits.push({ f: k, n: i + 1, ln }); }); } }
    const mark = ln => esc(ln.trim()).replace(new RegExp('(' + esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>');
    const byF = {}; for (const h of hits.slice(0, 120)) (byF[h.f] = byF[h.f] || []).push(h);
    return `<div class="tf-sfind"><label class="tf-srch">${ic('search')}<input data-f="sq" value="${esc(q)}" placeholder="Rechercher" aria-label="Rechercher dans ${esc(P.base(dir))}"></label><p class="tf-sempty">Dans <code>./${esc(P.base(dir))}</code>, hors <code>.terraform/</code> et <code>*.tfstate</code></p></div>
      ${q.length < 2 ? '<p class="tf-sempty">Tape au moins deux caractères (<code>aws_instance</code>, <code>var.env</code>, <code>10.40.</code>…).</p>' : !hits.length ? '<p class="tf-sempty">Aucun résultat. Vérifie l\'orthographe ou le dossier ouvert.</p>' : `<p class="tf-sempty">${hits.length} résultat${hits.length > 1 ? 's' : ''} dans ${Object.keys(byF).length} fichier${Object.keys(byF).length > 1 ? 's' : ''}</p><ul class="tf-hits">${Object.entries(byF).map(([f, hs]) => `<li><div class="tf-hf">${ic('chev', 'tf-chev')}${ic('file', 'tf-k-' + kindOf(f))}<b>${esc(P.base(f))}</b><small>${P.dir(f) === dir ? '' : esc(P.rel(dir, P.dir(f)))}</small><i class="tf-cnt">${hs.length}</i></div>${hs.map(h => `<button type="button" class="tf-hl1" data-act="hit" data-x="${esc(h.f)}#${h.n}" title="${esc(P.rel(dir, h.f))}:${h.n}">${mark(h.ln)}</button>`).join('')}</li>`).join('')}</ul>`}`;
  }
  // ===================================================================== comparaison de deux versions d'un état (backend)
  function stateDiff(a, b) {
    let x, y; try { x = TF.instances(JSON.parse(a)); y = TF.instances(JSON.parse(b)); } catch (e) { return null; }
    const ka = Object.fromEntries(x.map(i => [i.addr, i])), kb = Object.fromEntries(y.map(i => [i.addr, i])); const out = [];
    for (const k of Object.keys(kb)) { if (!ka[k]) out.push(['+', k, 'ajoutée']); else { const ch = Object.keys(kb[k].attrs).filter(z => !eq(ka[k].attrs[z], kb[k].attrs[z])); if (ch.length) out.push(['~', k, ch.slice(0, 6).join(', ') + (ch.length > 6 ? '…' : '')]); } }
    for (const k of Object.keys(ka)) if (!kb[k]) out.push(['-', k, 'retirée']);
    return out;
  }
  // ===================================================================== répartition de l'état par type (mini-graphique)
  function typeBars(insts) {
    const c = {}; for (const i of insts) c[i.type] = (c[i.type] || 0) + 1; const rows = Object.entries(c).sort((a, b) => b[1] - a[1]); const mx = Math.max(1, ...rows.map(r => r[1]));
    return `<div class="tf-bars" role="img" aria-label="Répartition des ressources par type">${rows.map(([t, n]) => `<div class="tf-bar"><span>${esc(t.replace(/^aws_/, ''))}</span><i style="--w:${Math.round(n / mx * 100)}%"></i><b>${n}</b></div>`).join('')}</div>`;
  }
  // ===================================================================== fiches détaillées complémentaires de l'inventaire
  function cloudExtra(t, o) {
    const T = x => Object.values(L.cloud.r[x] || {});
    if (t === 'aws_vpc') { const subs = T('aws_subnet').filter(s => s.vpc_id === o.id), sgs = T('aws_security_group').filter(g => g.vpc_id === o.id); const c = TF.cidr.parse(o.cidr_block); const used = subs.reduce((a, s) => a + (TF.cidr.parse(s.cidr_block) || { size: 0 }).size, 0);
      return `<div class="tf-card"><header><h2>Contenu du VPC</h2><div>${badge(Math.round(100 * used / (c ? c.size : 1)) + ' % de l\'espace d\'adressage attribué', 'i')}</div></header><h3>Sous-réseaux (${subs.length})</h3><ul class="tf-gl">${subs.map(s => `<li><button type="button" class="tf-lnk" data-act="copen" data-x="aws_subnet/${esc(s.id)}"><code>${esc(s.cidr_block)}</code></button> ${esc(s.availability_zone)} · ${esc(nameOf('aws_subnet', s))}</li>`).join('') || '<li class="tf-mut">aucun</li>'}</ul><h3>Groupes de sécurité (${sgs.length})</h3><ul class="tf-gl">${sgs.map(g => `<li><button type="button" class="tf-lnk" data-act="copen" data-x="aws_security_group/${esc(g.id)}"><code>${esc(g.id)}</code></button> ${esc(g.name)}</li>`).join('') || '<li class="tf-mut">aucun</li>'}</ul></div>`; }
    if (t === 'aws_security_group') { const rules = T('aws_vpc_security_group_ingress_rule').filter(r => r.security_group_id === o.id); const man = managedMap(L);
      return `<div class="tf-card"><header><h2>Règles entrantes (${rules.length})</h2></header>${rules.length ? `<table class="tf-t"><thead><tr><th scope="col">Règle</th><th scope="col">Protocole / ports</th><th scope="col">Source</th><th scope="col">Terraform</th></tr></thead><tbody>${rules.map(r => `<tr class="tf-click${r.cidr_ipv4 === '0.0.0.0/0' && r.from_port <= 22 && r.to_port >= 22 ? ' tf-runm' : ''}" data-act="copen" data-x="aws_vpc_security_group_ingress_rule/${esc(r.id)}" tabindex="0"><td><code>${esc(r.id)}</code><br><small>${esc(r.description || '')}</small></td><td>${esc(r.ip_protocol)} ${r.from_port == null ? '' : r.from_port === r.to_port ? r.from_port : r.from_port + '-' + r.to_port}</td><td><code>${esc(r.cidr_ipv4 || r.referenced_security_group_id || '')}</code></td><td>${man['aws_vpc_security_group_ingress_rule|' + r.id] ? badge('géré', 'ok') : badge('non géré', 'err')}</td></tr>`).join('')}</tbody></table>` : '<p class="tf-mut">Aucune règle : tout le trafic entrant est refusé.</p>'}</div>`; }
    if (t === 'aws_s3_bucket') { const bm = L.s3[o.id] || { obj: {}, versioning: 'Disabled' }; const keys = Object.keys(bm.obj).filter(k => TF.s3.get(L, o.id, k)); const pab = (L.cloud.r.aws_s3_bucket_public_access_block || {})[o.id];
      return `<div class="tf-card"><header><h2>Compartiment</h2><div>${badge('versionnement : ' + bm.versioning, bm.versioning === 'Enabled' ? 'ok' : 'w')} ${pab && pab.block_public_acls && pab.block_public_policy && pab.ignore_public_acls && pab.restrict_public_buckets ? badge('accès public bloqué', 'ok') : badge('accès public non bloqué', 'err')}</div></header><h3>Objets (${keys.length})</h3>${keys.length ? `<ul class="tf-gl">${keys.slice(0, 30).map(k => `<li><code>${esc(k)}</code> <small class="tf-mut">${TF.s3.get(L, o.id, k).size} o</small></li>`).join('')}</ul>` : '<p class="tf-mut">Compartiment vide.</p>'}${keys.length ? alert('warn', 'Ce compartiment contient des données : une suppression échouerait (<code>BucketNotEmpty</code>) sauf avec <code>force_destroy = true</code>, ce qui effacerait tout. Le recréer reviendrait à les perdre.') : ''}</div>`; }
    if (t === 'aws_instance') { const sg = (o.vpc_security_group_ids || []).map(g => (L.cloud.r.aws_security_group || {})[g]).filter(Boolean); const ami = TF.AMIS[o.ami];
      return `<div class="tf-card"><header><h2>Instance</h2><div>${badge('IMDS : ' + (o.metadata_options && o.metadata_options[0] ? o.metadata_options[0].http_tokens : '?'), o.metadata_options && o.metadata_options[0] && o.metadata_options[0].http_tokens === 'required' ? 'ok' : 'err')}</div></header><dl class="tf-kv"><div><dt>Image</dt><dd><code>${esc(o.ami)}</code> ${ami ? esc(ami.name) : ''}</dd></div><div><dt>Gabarit</dt><dd>${esc(o.instance_type)} · ${(TF.ITYPES[o.instance_type] || [])[0] || '?'} vCPU · ${(TF.ITYPES[o.instance_type] || [])[1] || '?'} Gio</dd></div><div><dt>Groupes</dt><dd>${sg.map(g => `<button type="button" class="tf-lnk" data-act="copen" data-x="aws_security_group/${esc(g.id)}">${esc(g.name)}</button>`).join(', ') || '—'}</dd></div><div><dt>Adresse privée</dt><dd><code>${esc(o.private_ip)}</code></dd></div></dl></div>`; }
    return '';
  }

  // ===================================================================== journal des opérations de la session
  function vJournal() {
    const lab = { tf: 'commande terraform', init: 'initialisation', plan: 'plan', apply: 'application', destroy: 'destruction', 'apply-planfile': 'application d\'un plan enregistré', fmt: 'formatage', validate: 'validation', 'force-unlock': 'levée de verrou', 'state-mv': 'déplacement dans l\'état', 'state-rm': 'retrait de l\'état', 'import-cli': 'import (commande)', 'ws-new': 'nouvel espace de travail', 'ws-select': 'changement d\'espace', 'git-commit': 'commit git', clickops: 'modification hors Terraform', 'console-save': 'enregistrement (Atelier)', 'console-plan': 'plan (Atelier)', migrate: 'migration d\'état', 'lock-blocked': 'bloqué par un verrou', s3rm: 'suppression S3 manuelle', 'aws-revoke': 'révocation de règle (CLI)', 'console-revoke': 'révocation de règle (Atelier)' };
    const evs = (L.ev || []).filter(e => e.n !== 'tf' && lab[e.n]).slice(-80).reverse();
    const det = e => e.n === 'plan' ? `${e.ok ? (e.changes ? (e.acts || []).filter(a => a[1] !== 'noop').length + ' action(s)' : 'aucun changement') : 'erreur : ' + (e.errs || []).join(', ')}${e.refreshOnly ? ' · refresh-only' : ''}${e.drift ? ' · ' + e.drift + ' dérive(s)' : ''}` : e.n === 'apply' || e.n === 'destroy' ? (e.ok ? (e.counts ? `${e.counts.add} ajout(s), ${e.counts.chg} modif., ${e.counts.del} destr.${e.counts.imp ? ', ' + e.counts.imp + ' import(s)' : ''}` : e.noop ? 'aucun changement' : 'ok') : (e.cancelled ? 'annulée' : 'échec : ' + (e.errs || []).join(', '))) : e.n === 'git-commit' ? esc(e.msg) : e.n === 'force-unlock' ? `verrou ${esc(e.id)} (${esc(e.who || '')})` : e.n === 'state-mv' ? `${esc(e.from)} → ${esc(e.to)}` : e.path ? `<code>${esc(String(e.path).replace(TF.HOME, '~'))}</code>` : e.dir ? `<code>${esc(String(e.dir).replace(TF.HOME, '~'))}</code>` : '';
    return `<div class="tf-ph"><div><h1>Journal de la session</h1><p>Les opérations significatives, de la plus récente à la plus ancienne. En entreprise, c'est la CI (journaux de pipeline) et CloudTrail qui gardent cette trace.</p></div></div>
      ${evs.length ? `<ol class="tf-journal">${evs.map(e => `<li class="${e.ok === false || e.n === 'clickops' || e.n === 's3rm' || e.n === 'lock-blocked' ? 'tf-jw' : ''}"><b>${esc(lab[e.n])}</b> <span>${det(e)}</span></li>`).join('')}</ol>` : `<div class="tf-empty">${ic('plan', 'tf-big')}<h2>Rien pour l'instant</h2><p>Lance une commande Terraform au terminal ou enregistre un fichier.</p></div>`}`;
  }
  // ===================================================================== fenêtres modales (création, renommage, suppression)
  function modalHtml() {
    const md = V.modal; let body = '', foot = '';
    if (md.k === 'new' || md.k === 'rename') { body = `<label class="tf-fld"><span>Nom du fichier</span><input data-f="mname" value="${esc(md.v || '')}" placeholder="variables.tf" aria-describedby="tf-mh" autocomplete="off"><small id="tf-mh">Relatif au projet. Exemples : <code>outputs.tf</code>, <code>modules/serveur/main.tf</code>.</small>${md.err ? `<em role="alert">${esc(md.err)}</em>` : ''}</label>${md.k === 'new' ? `<fieldset class="tf-rad"><legend>Contenu de départ</legend>${[['vide', 'Fichier vide'], ['variables', 'Modèle de variable documentée'], ['outputs', 'Modèle de sortie'], ['backend', 'Bloc backend S3 d\'Aurora']].map(([k, l]) => `<label><input type="radio" name="tpl" data-f="tpl" value="${k}"${(md.tpl || 'vide') === k ? ' checked' : ''}> ${l}</label>`).join('')}</fieldset>` : ''}`; foot = btn('Annuler', 'mclose', { ghost: 1 }) + btn(md.k === 'new' ? 'Créer' : 'Renommer', 'mok', { pri: 1 }); }
    if (md.k === 'del') { body = `<p>Supprimer <code>${esc(P.base(md.path))}</code> ? Si ce fichier contient des ressources déjà appliquées, le prochain plan proposera de les <b>détruire</b>.</p>`; foot = btn('Annuler', 'mclose', { ghost: 1 }) + btn('Supprimer', 'mok', { dng: 1 }); }
    if (md.k === 'clickops') { body = `<p>Tu vas modifier <code>${esc(md.id)}</code> directement dans AWS, sans passer par Terraform. C'est exactement ce que Hugo a fait cette nuit.</p>${alert('warn', 'Le prochain <code>terraform plan</code> détectera cette dérive.')}`; foot = btn('Annuler', 'mclose', { ghost: 1 }) + btn('Modifier quand même', 'mok', { dng: 1 }); }
    if (md.k === 'unsaved') { body = `<p>Le fichier <code>${esc(P.base(V.ed.path))}</code> a des modifications non enregistrées.</p>`; foot = btn('Rester', 'mclose', { ghost: 1 }) + btn('Abandonner les modifications', 'mdiscard', { dng: 1 }) + btn('Enregistrer', 'msave', { pri: 1 }); }
    const title = { new: 'Nouveau fichier', rename: 'Renommer le fichier', del: 'Supprimer le fichier', clickops: 'Modification hors Terraform', unsaved: 'Modifications non enregistrées' }[md.k];
    return `<div class="tf-mbg" data-act="mclose"></div><div class="tf-modal" role="dialog" aria-modal="true" aria-labelledby="tf-mt"><header><h2 id="tf-mt">${title}</h2>${btn('', 'mclose', { ic: 'x', ghost: 1, sm: 1, aria: 'Fermer' })}</header><div class="tf-mb">${body}</div><footer>${foot}</footer></div>`;
  }
  const TPL = { vide: '', variables: 'variable "nom" {\n  description = "À quoi sert cette valeur, qui la fournit"\n  type        = string\n\n  validation {\n    condition     = length(var.nom) > 0\n    error_message = "La valeur ne peut pas être vide."\n  }\n}\n', outputs: 'output "nom" {\n  description = "Ce que les autres équipes peuvent consommer"\n  value       = null\n}\n', backend: 'terraform {\n  backend "s3" {\n    bucket       = "aurora-tfstate"\n    key          = "<projet>/terraform.tfstate"\n    region       = "eu-west-3"\n    encrypt      = true\n    use_lockfile = true\n  }\n}\n' };
  function modalOk() {
    const md = V.modal; const dir = curDir(L);
    if (md.k === 'new' || md.k === 'rename') {
      const v = String(md.v || '').trim();
      if (!v) { md.err = 'Indique un nom de fichier.'; return render(); }
      if (!/^[\w.\-/]+$/.test(v) || v.includes('..') || v.startsWith('/')) { md.err = 'Caractères autorisés : lettres, chiffres, « . », « - », « _ » et « / » pour un sous-dossier.'; return render(); }
      const p = P.join(dir, v); if (FS.get(L, p)) { md.err = 'Un fichier ou un dossier porte déjà ce nom.'; return render(); }
      if (md.k === 'new') { FS.write(L, p, TPL[md.tpl || 'vide'] || ''); L.ev.push({ n: 'console-new', path: p }); V.modal = null; changed(); toast(`<b>${esc(v)}</b> créé`); return nav('files/' + p); }
      FS.write(L, p, FS.read(L, md.path)); FS.rm(L, md.path); if (V.ed && V.ed.path === md.path) V.ed = null; V.modal = null; changed(); toast(`Renommé en <b>${esc(v)}</b>`); return nav('files/' + p);
    }
    if (md.k === 'del') { FS.rm(L, md.path); L.ev.push({ n: 'console-del', path: md.path }); V.ed = null; L.ui.file = null; V.modal = null; changed(); toast('Fichier supprimé'); return nav('files'); }
    if (md.k === 'clickops') { const o = L.cloud.r.aws_instance[md.id]; if (o) { if (md.itype) o.instance_type = md.itype; if (md.tk) o.tags_all = Object.assign({}, o.tags_all, { [md.tk]: md.tv || '' }); L.ev.push({ n: 'clickops', id: md.id, itype: md.itype, tag: md.tk }); } V.tk = V.tv = ''; V.modal = null; changed(); toast('Instance modifiée dans AWS (hors Terraform)'); return render(); }
  }
  // ===================================================================== actions
  function guard(fn) { if (V.ed && V.ed.dirty) { V.modal = { k: 'unsaved', then: fn }; render(); focusModal(); return; } fn(); }
  const ACT = {
    nav: x => guard(() => nav(x)),
    act: x => { const A = ACTS[x]; if (!A) return; if (V.act === x && !V.noSide) { V.noSide = true; render(); return; } V.noSide = false; const sec = route().split('/')[0]; if (A.secs.includes(sec) || (x === 'search' && sec === 'files')) { V.act = x; render(); if (x === 'search') { const n = el.querySelector('[data-f="sq"]'); if (n) n.focus(); } return; } guard(() => { V.act = x; nav(A.secs[0]); if (x === 'search') { const n = el.querySelector('[data-f="sq"]'); if (n) n.focus(); } }); },
    closetab: () => guard(() => { V.ed = null; L.ui.file = null; V.val = null; nav(route().split('/')[0] === 'search' ? 'search' : 'files'); }),
    ctypenav: x => { V.cloudT = x; tb('cloud').page = 1; if (route() !== 'cloud') nav('cloud'); else render(); },
    open: x => guard(() => nav('files/' + x)),
    newfile: () => { V.modal = { k: 'new', v: '', tpl: 'vide' }; render(); focusModal(); },
    rename: () => { if (!V.ed) return; V.modal = { k: 'rename', path: V.ed.path, v: P.rel(curDir(L), V.ed.path) }; render(); focusModal(); },
    delfile: () => { if (!V.ed) return; V.modal = { k: 'del', path: V.ed.path }; render(); focusModal(); },
    save: () => save(),
    fmt: () => { if (!V.ed) return; try { const out = TF.fmt(V.ed.buf, P.base(V.ed.path)); if (out === V.ed.buf) { toast('Déjà au format canonique'); return; } V.ed.buf = out; V.ed.dirty = out !== (FS.read(L, V.ed.path) || ''); L.ev.push({ n: 'console-fmt', path: V.ed.path }); render(); toast('Formaté : pense à enregistrer'); } catch (e) { toast(`Formatage impossible : <b>${esc(e.sum || e.message)}</b> ligne ${e.line || '?'}`); } },
    validate: () => validate(),
    goline: x => { const ta = el.querySelector('.tf-ta'); if (!ta) return; const n = Number(x); const lines = ta.value.split('\n'); let pos = 0; for (let i = 0; i < n - 1 && i < lines.length; i++) pos += lines[i].length + 1; ta.focus(); ta.setSelectionRange(pos, pos + (lines[n - 1] || '').length); ta.scrollTop = Math.max(0, (n - 4) * 19); },
    mclose: () => { V.modal = null; render(); },
    mok: () => modalOk(),
    msave: () => { const then = V.modal.then; V.modal = null; save(); then && then(); },
    mdiscard: () => { const then = V.modal.then; V.modal = null; V.ed.dirty = false; V.ed.buf = FS.read(L, V.ed.path) || ''; V.ed = null; then && then(); },
    sort: x => { const [id, i] = x.split(':'); const t = tb(id); const n = Number(i); t.sort = t.sort && t.sort[0] === n ? [n, !t.sort[1]] : [n, false]; render(); },
    page: x => { const [id, p] = x.split(':'); tb(id).page = Math.max(1, Number(p)); render(); },
    runplan: () => { V.planPS = TF.plan(L, curDir(L), { input: false }); L.ev.push({ n: 'console-plan', dir: curDir(L) }); render(); },
    runplanro: () => { const PS = TF.plan(L, curDir(L), { input: false, refreshOnly: true }); PS.actions = []; V.planPS = PS; L.ev.push({ n: 'console-plan', dir: curDir(L), refreshOnly: true, drift: PS.drift.length }); changed(); render(); },
    pflt: x => { V.pflt = x; render(); },
    stateopen: x => nav('state/' + encodeURIComponent(x)),
    reveal: x => { V.reveal[x] = !V.reveal[x]; if (V.reveal[x]) { L.seen = L.seen || {}; L.seen.reveal = x; changed(); } render(); },
    json: () => { V.json = !V.json; render(); },
    bkopen: x => { V.ver = 0; nav('backend/' + encodeURIComponent(x)); },
    ver: x => { V.ver = Number(x); render(); },
    copen: x => nav('cloud/' + x),
    ctype: x => { V.cloudT = x; tb('cloud').page = 1; render(); },
    cflt: x => { V.flt = x; L.ui.flt = x; tb('cloud').page = 1; changed(); render(); },
    clickops: x => { const o = L.cloud.r.aws_instance[x]; if (!o) return; const it = el.querySelector('[data-f="itype"]'); const itype = it ? it.value : o.instance_type; V.tErr = null; if (V.tk && !/^[\w.:/=+@ -]{1,128}$/.test(V.tk)) { V.tErr = 'Clé d\'étiquette invalide (1 à 128 caractères : lettres, chiffres, espaces et _ . : / = + - @).'; return render(); } if (V.tk && /^aws:/i.test(V.tk)) { V.tErr = 'Le préfixe « aws: » est réservé à AWS.'; return render(); } if (itype === o.instance_type && !V.tk) { toast('Rien à modifier'); return; } V.modal = { k: 'clickops', id: x, itype: itype !== o.instance_type ? itype : null, tk: V.tk, tv: V.tv }; render(); focusModal(); },
    revoke: x => { const t = L.cloud.r.aws_vpc_security_group_ingress_rule || {}; if (!t[x]) return; delete t[x]; L.ev.push({ n: 'console-revoke', id: x }); changed(); toast('Règle révoquée dans AWS'); nav('cloud'); },
    hit: x => { const [f, n] = x.split('#'); guard(() => { nav('files/' + f); setTimeout(() => ACT.goline(n), 0); }); },
    gsel: x => { V.gsel = V.gsel === x ? null : x; if (V.gsel) { L.seen = L.seen || {}; L.seen.gsel = x; changed(); } render(); },
    gitfile: x => { V.gitSel = { f: x }; render(); },
    gitcommit: x => { V.gitSel = { c: Number(x) }; render(); },
  };
  function focusModal() { const m = el.querySelector('.tf-modal'); if (!m) return; const f = m.querySelector('input,button.tf-pri,button.tf-dng'); if (f) f.focus(); }
  el.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t || !el.contains(t) || t.disabled) return; const a = t.dataset.act; if (ACT[a]) { e.preventDefault(); ACT[a](t.dataset.x); } });
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape' && V.modal) { e.preventDefault(); V.modal = null; render(); return; }
    if (e.key === 'Enter' && V.modal && e.target.matches('input')) { e.preventDefault(); modalOk(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-act], g[data-act]')) { e.preventDefault(); ACT[e.target.dataset.act](e.target.dataset.x); }
  });
  el.addEventListener('input', e => { const f = e.target.dataset && e.target.dataset.f; if (!f) return;
    if (f.startsWith('q:')) { const id = f.slice(2); tb(id).q = e.target.value; tb(id).page = 1; const pos = e.target.selectionStart; render(); const n = el.querySelector(`[data-f="${f}"]`); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (f === 'mname') { V.modal.v = e.target.value; V.modal.err = null; return; }
    if (f === 'sq') { V.sq = e.target.value; const pos = e.target.selectionStart; render(); const n = el.querySelector('[data-f="sq"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (f === 'tk') { V.tk = e.target.value; return; } if (f === 'tv') { V.tv = e.target.value; return; } });
  el.addEventListener('change', e => { const f = e.target.dataset && e.target.dataset.f; if (!f) return;
    if (f === 'dir') { guard(() => { L.ui.dir = e.target.value; V.ed = null; L.ui.file = null; V.planPS = null; V.gsel = null; V.gitSel = null; V.ws = null; const sec = route().split('/')[0]; L.ui.route = sec; ctx.setUrl(URL0 + sec); changed(); render(); }); return; }
    if (f === 'ws') { V.ws = e.target.value; render(); return; }
    if (f === 'tpl') { V.modal.tpl = e.target.value; return; } });
  function after(sec) { if (sec === 'files') edEvents(); if (V.modal) { /* focus géré à l'ouverture */ } }
  ctx.setUrl(URL0 + route()); render();
  return { destroy() { alive = false; clearTimeout(timer); }, go(r) { L.ui.route = r || 'files'; V.ed = null; render(); } };
}
TF.consoles = L => [{ id: 'atelier', label: 'Atelier Terraform', url: URL0 + ((L.ui && L.ui.route) || 'files'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h7v5H4zM13 12h7v5h-7zM4 14h7v5H4zM13 3h7v5h-7z"/></svg>', mount }];
})(typeof window !== 'undefined' ? window : globalThis);
