/* Uptime · EDR et durcissement — console « Microsoft Defender » simulée (portail security.microsoft.com, localisé en français).
   Cadre du portail (barre du haut, navigation de gauche, fil d'Ariane, volets, boîtes de dialogue, notifications), puis pages :
   Accueil, Incidents, Alertes, Repérage avancé, Règles de détection personnalisées, Centre de notifications, Appareils,
   Session de réponse en direct, Gestion des vulnérabilités (tableau de bord, recommandations, évaluation des bases de référence),
   Stratégies de sécurité des points de terminaison, Paramètres.
   Aucune image distante, aucun logo officiel : on reproduit la structure et le vocabulaire du portail, pas son identité visuelle.
   Toute mutation passe par le modèle G.EDR (sim.js), partagé avec le terminal PowerShell. */
(function (G) {
  'use strict';
  const PW = (G.EDR = G.EDR || {});
  const { fmtFr, norm } = PW.util;

  // ===================================================================== utilitaires
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const pad = (n) => String(n).padStart(2, '0');
  // Format du portail : « 15 déc. 2026 09:18:12 » (heure de Paris, hiver)
  function fdt(ms, sec = true) {
    if (!ms) return '—';
    const d = new Date(ms + 3600000);
    return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${sec ? ':' + pad(d.getUTCSeconds()) : ''}`;
  }
  function ago(L, t) {
    const s = Math.max(0, (L.now - t) / 1000);
    if (s < 60) return 'il y a quelques secondes';
    if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
    if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
    return `il y a ${Math.round(s / 86400)} j`;
  }
  const TICKET_RE = /\b(?:INC|CHG)-\d{3}\b/i;
  const ticketOf = (txt) => ((String(txt || '').match(TICKET_RE) || [])[0] || String(txt || '').trim()).toUpperCase();

  // ===================================================================== icônes maison (SVG 20×20, trait)
  const IC = {
    home: '<path d="M3 9.2 10 3l7 6.2V17a.8.8 0 0 1-.8.8H12.5v-5h-5v5H3.8A.8.8 0 0 1 3 17z"/>',
    shield: '<path d="M10 2.6l6 2.2v4.6c0 3.8-2.6 6.6-6 7.8-3.4-1.2-6-4-6-7.8V4.8z"/>',
    shieldok: '<path d="M10 2.6l6 2.2v4.6c0 3.8-2.6 6.6-6 7.8-3.4-1.2-6-4-6-7.8V4.8z"/><path d="M7.4 10l1.8 1.8L13 8"/>',
    incident: '<path d="M10 2.8l7.4 13H2.6z"/><path d="M10 8v3.6M10 13.6v.2"/>',
    alert: '<path d="M5.2 13.8V9a4.8 4.8 0 0 1 9.6 0v4.8l1.4 1.6H3.8z"/><path d="M8.2 16.8a1.9 1.9 0 0 0 3.6 0"/>',
    hunt: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3l4.4 4.4M6.5 8.5h4M8.5 6.5v4"/>',
    rule: '<path d="M5 2.8h7.2L15.5 6v11.2H5z"/><path d="M12 2.8V6h3.5M7.5 10l1.5 1.5 3-3"/>',
    action: '<rect x="3" y="4" width="14" height="12" rx="1.5"/><path d="M6.5 8.5l2 2 5-5"/><path d="M6.5 13h7"/>',
    device: '<rect x="3.5" y="4" width="13" height="9" rx="1"/><path d="M1.8 16h16.4"/>',
    user: '<circle cx="10" cy="6.4" r="3.3"/><path d="M3.6 17.2c.8-3.5 3.3-5.2 6.4-5.2s5.6 1.7 6.4 5.2"/>',
    vuln: '<path d="M10 2.6l6 2.2v4.6c0 3.8-2.6 6.6-6 7.8-3.4-1.2-6-4-6-7.8V4.8z"/><path d="M10 6.5v4M10 13v.2"/>',
    config: '<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
    gear: '<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
    report: '<path d="M3.5 16.5h13M5.5 13.5V9M9 13.5V5.5M12.5 13.5V8M16 13.5V11"/>',
    help: '<circle cx="10" cy="10" r="7.3"/><path d="M7.8 7.8a2.3 2.3 0 0 1 4.4.8c0 1.6-2.2 1.9-2.2 3.4"/><path d="M10 14.4v.2"/>',
    smile: '<circle cx="10" cy="10" r="7.3"/><path d="M7 11.8c1.6 1.7 4.4 1.7 6 0M7.5 8h.01M12.5 8h.01"/>',
    bell: '<path d="M5.2 13.8V9a4.8 4.8 0 0 1 9.6 0v4.8l1.4 1.6H3.8z"/><path d="M8.2 16.8a1.9 1.9 0 0 0 3.6 0"/>',
    menu: '<path d="M3 5.5h14M3 10h14M3 14.5h14"/>',
    search: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3l4.4 4.4"/>',
    chev: '<path d="M5.5 8l4.5 4.5L14.5 8"/>',
    chevr: '<path d="M8 5.5l4.5 4.5L8 14.5"/>',
    x: '<path d="M5 5l10 10M15 5L5 15"/>',
    refresh: '<path d="M15.8 9.5a5.8 5.8 0 1 1-1.9-4.3"/><path d="M15.6 2.8v3.6H12"/>',
    filter: '<path d="M3 4.5h14l-5.3 6.2v5l-3.4 1.6v-6.6z"/>',
    export: '<path d="M10 3v9.5M6 9l4 4 4-4M3.5 16.5h13"/>',
    cols: '<rect x="3" y="3.5" width="14" height="13" rx="1"/><path d="M7.7 3.5v13M12.3 3.5v13"/>',
    more: '<circle cx="4.5" cy="10" r=".9"/><circle cx="10" cy="10" r=".9"/><circle cx="15.5" cy="10" r=".9"/>',
    flag: '<path d="M5 17.5V3M5 3.5h9.5l-2 3.5 2 3.5H5"/>',
    isolate: '<rect x="6" y="6" width="8" height="8" rx="1"/><path d="M2.5 10h2M15.5 10h2M10 2.5v2M10 15.5v2"/><path d="M3 3l14 14"/>',
    release: '<rect x="6" y="6" width="8" height="8" rx="1"/><path d="M2.5 10h3.5M14 10h3.5M10 2.5V6M10 14v3.5"/>',
    restrict: '<circle cx="10" cy="10" r="7.3"/><path d="M4.8 15.2L15.2 4.8"/>',
    scan: '<path d="M3 6.5V4a1 1 0 0 1 1-1h2.5M13.5 3H16a1 1 0 0 1 1 1v2.5M17 13.5V16a1 1 0 0 1-1 1h-2.5M6.5 17H4a1 1 0 0 1-1-1v-2.5M3 10h14"/>',
    package: '<path d="M10 2.8l6.5 3.4v7.6L10 17.2l-6.5-3.4V6.2z"/><path d="M3.5 6.2L10 9.6l6.5-3.4M10 9.6v7.6"/>',
    terminal: '<rect x="2.5" y="3.5" width="15" height="13" rx="1.2"/><path d="M5.5 8l2.5 2-2.5 2M9.5 13h4"/>',
    tag: '<path d="M3 10.6V3.8a.8.8 0 0 1 .8-.8h6.8l6.4 6.4-7.6 7.6z"/><circle cx="7" cy="7" r="1.2"/>',
    power: '<path d="M10 2.8v6.4"/><path d="M6 5.2a6.2 6.2 0 1 0 8 0"/>',
    play: '<path d="M6.5 4.5l9 5.5-9 5.5z"/>',
    save: '<path d="M4 3.5h10l2.5 2.5v10.5H4z"/><path d="M7 3.5v4h6v-4M7 16.5v-5h6v5"/>',
    plus: '<path d="M10 4v12M4 10h12"/>',
    trash: '<path d="M4 5.5h12M8 5.5V3.8h4v1.7M5.6 5.5l.8 11.2h7.2l.8-11.2"/>',
    ok: '<circle cx="10" cy="10" r="7.3"/><path d="M6.8 10.2l2.2 2.2 4.4-4.6"/>',
    err: '<circle cx="10" cy="10" r="7.3"/><path d="M7.3 7.3l5.4 5.4M12.7 7.3l-5.4 5.4"/>',
    warn: '<path d="M10 3l7.6 13.4H2.4z"/><path d="M10 8.2v3.8M10 14v.2"/>',
    info: '<circle cx="10" cy="10" r="7.3"/><path d="M10 9v5M10 6.3v.2"/>',
    clock: '<circle cx="10" cy="10" r="7.3"/><path d="M10 5.8V10l2.8 1.8"/>',
    process: '<rect x="3" y="3" width="14" height="14" rx="2"/><path d="M6.5 8l2.5 2-2.5 2M10.5 12.5h3"/>',
    file: '<path d="M5 2.8h7.2L15.5 6v11.2H5z"/><path d="M12 2.8V6h3.5"/>',
    net: '<circle cx="10" cy="10" r="7.3"/><path d="M2.7 10h14.6M10 2.7c2 2.1 2.9 4.5 2.9 7.3s-.9 5.2-2.9 7.3c-2-2.1-2.9-4.5-2.9-7.3s.9-5.2 2.9-7.3z"/>',
    reg: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>',
    copy: '<rect x="6.5" y="6.5" width="10" height="10" rx="1"/><path d="M13.5 6.5V4.5a1 1 0 0 0-1-1h-8a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2"/>',
    ring: '<circle cx="10" cy="10" r="7.3"/><circle cx="10" cy="10" r="4"/><circle cx="10" cy="10" r=".9"/>',
    bulb: '<path d="M7.2 14.2h5.6M7.8 16.8h4.4M6.6 12c-1.3-1-2.1-2.5-2.1-4.2a5.5 5.5 0 0 1 11 0c0 1.7-.8 3.2-2.1 4.2l-.4 2.2H7z"/>',
    link: '<path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-1 1"/><path d="M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l1-1"/>',
    graph: '<circle cx="4.5" cy="10" r="2"/><circle cx="15.5" cy="5" r="2"/><circle cx="15.5" cy="15" r="2"/><path d="M6.3 9.1l7.4-3.2M6.3 10.9l7.4 3.2"/>',
    list: '<path d="M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01"/>',
    star: '<path d="M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z"/>',
    copilot: '<path d="M10 2.5l1.5 4.5 4.5 1.5-4.5 1.5L10 14.5 8.5 10 4 8.5l4.5-1.5z"/>',
  };
  const ic = (n, cls = '') => `<svg class="ed-ic ${cls}" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${IC[n] || IC.info}</svg>`;

  // ===================================================================== composants
  const h = {
    btn: (label, act, o = {}) => `<button type="button" class="ed-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${o.go ? `data-dgo="${esc(o.go)}"` : `data-dact="${esc(act)}"`} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}"` : ''}>${o.icon ? ic(o.icon) : ''}<span>${label}</span></button>`,
    cmd: (items) => `<div class="ed-cmd" role="toolbar">${items.filter(Boolean).map((it) => (it === '|' ? '<span class="ed-cmd-sep"></span>' : `<button type="button" class="ed-cbtn ${it.cls || ''}" ${it.go ? `data-dgo="${esc(it.go)}"` : `data-dact="${esc(it.a || 'noop')}"`} ${it.x != null ? `data-x="${esc(it.x)}"` : ''} ${it.dis ? 'disabled' : ''} ${it.title ? `title="${esc(it.title)}"` : ''}>${ic(it.i || 'info')}<span>${it.t}</span></button>`)).join('')}</div>`,
    tabs: (list, active, act) => `<div class="ed-tabs" role="tablist">${list.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === active}" class="${k === active ? 'on' : ''}" data-dact="${act}" data-x="${esc(k)}">${t}</button>`).join('')}</div>`,
    link: (t, go) => `<a class="ed-link" href="javascript:void 0" data-dgo="${esc(go)}">${t}</a>`,
    alink: (t, act, x) => `<a class="ed-link" href="javascript:void 0" data-dact="${esc(act)}" data-x="${esc(x)}">${t}</a>`,
    banner: (kind, html, act = '') => `<div class="ed-bar ${kind}" role="${kind === 'err' ? 'alert' : 'status'}">${ic(kind === 'warn' ? 'warn' : kind === 'err' ? 'err' : kind === 'ok' ? 'ok' : 'info')}<div class="ed-bart">${html}</div>${act ? `<div class="ed-bara">${act}</div>` : ''}</div>`,
    // Gravité façon Defender : trois barres + libellé
    sev: (s) => {
      const fr = PW.sevToFr(s);
      const n = fr === 'Élevé' ? 3 : fr === 'Moyen' ? 2 : 1;
      const k = fr === 'Élevé' ? 'high' : fr === 'Moyen' ? 'med' : 'low';
      return `<span class="ed-sev ${k}"><span class="ed-sevb">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>${fr}</span>`;
    },
    st: (kind, t) => `<span class="ed-st ${kind}">${ic(kind === 'ok' ? 'ok' : kind === 'err' ? 'err' : kind === 'warn' ? 'warn' : kind === 'off' ? 'restrict' : 'info')}<span>${t}</span></span>`,
    chip: (t, kind = '') => `<span class="ed-chip ${kind}">${t}</span>`,
    kv: (rows) => `<dl class="ed-kv">${rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '<span class="ed-mut">—</span>' : v}</dd>`).join('')}</dl>`,
    card: (title, body, o = {}) => `<section class="ed-card ${o.cls || ''}">${title ? `<header><h3>${title}</h3>${o.right || ''}</header>` : ''}<div class="ed-cardb">${body}</div></section>`,
    pill: (label, act, v, opts) => `<label class="ed-pill"><span>${label} :</span><select data-dsel="${esc(act)}" aria-label="${esc(label)}">${opts.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${ic('chev', 'sm')}</label>`,
    table(o) {
      const { cols, rows, empty = 'Aucun élément à afficher.', go, act } = o;
      const head = `<tr>${cols.map((c) => `<th ${c.w ? `style="width:${c.w}"` : ''}>${c.t}</th>`).join('')}</tr>`;
      const body = rows.length
        ? rows.map((r) => `<tr class="${go || act ? 'ed-rowgo' : ''} ${r._cls || ''}" ${go ? `data-dgo="${esc(go(r))}"` : ''} ${act ? `data-dact="${act}" data-x="${esc(r._x)}"` : ''}>${cols.map((c) => `<td>${c.r(r)}</td>`).join('')}</tr>`).join('')
        : `<tr class="ed-empty"><td colspan="${cols.length}">${empty}</td></tr>`;
      return `<div class="ed-tablew"><table class="ed-table ${o.cls || ''}"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
    },
    avatar: (name) => `<span class="ed-av" aria-hidden="true">${esc(String(name || '?').slice(0, 1).toUpperCase())}</span>`,
  };

  // Statut d'un contrôle de conformité → pastille
  const ctlSt = (s) => (s === 'Conforme' ? h.st('ok', 'Conforme') : s === 'En attente' ? h.st('warn', 'Redémarrage en attente') : s === 'Inconnu' ? h.st('off', 'Données manquantes') : h.st('err', 'Non conforme'));
  const alertSt = (a) => {
    const s = PW.statusToFr(a);
    return `<span class="ed-astat ${s === 'Résolu' ? 'res' : s === 'Nouveau' ? 'new' : 'prog'}">${s}</span>`;
  };
  const sensorSt = (L, x) => (PW.observed(L, x) ? h.st('ok', 'Actif') : h.st('err', 'Communication altérée'));
  const ruleOf = (a) => ({ R17: 'Exécution', R24: 'Persistance', R31: 'Commande et contrôle' })[a.rule] || 'Exécution';
  const mitreName = { 'T1059.001': 'Interpréteur de commandes et de scripts : PowerShell', 'T1547.001': 'Exécution au démarrage : clés Run du registre / dossier Démarrage', 'T1059.003': 'Interpréteur de commandes et de scripts : Windows Command Shell', 'Non établi': 'Non établi' };
  const evIcon = (code) => (code === 1 || code === 4688 ? 'process' : code === 3 || code === 22 ? 'net' : code === 13 ? 'reg' : code === 11 ? 'file' : code === 1122 ? 'shield' : 'info');
  const evType = (r) => ({ 1: 'Processus créé', 4688: 'Processus créé (4688)', 3: 'Connexion réseau', 22: 'Requête DNS', 13: 'Valeur de registre définie', 11: 'Fichier créé', 1122: 'ASR : règle déclenchée (audit)', 12: 'Démarrage protégé de LSASS' })[r.code] || r.label;
  const hostFq = (n) => PW.fqdn(n);
  const alertOfHost = (L, n) => Object.values(L.alerts).find((a) => a.host === n);

  // ===================================================================== registres de pages et d'actions
  const PG = {};
  const ACT = {};
  const ROUTE_URL = {};
  const LEGACY = { postes: 'appareils', chasse: 'reperage', anneaux: 'strategies', referentiel: 'baselines', journal: 'actions' };
  function routeOf(r) {
    let raw = String(r || 'accueil').replace(/^https?:\/\//i, '').replace(/^(postes\.aurora\.local|security\.microsoft\.com)\/?/i, '').replace(/^\/+/, '');
    const p = raw.split('/');
    if (LEGACY[p[0]]) p[0] = LEGACY[p[0]];
    raw = p.join('/');
    return raw || 'accueil';
  }

  // ===================================================================== navigation de gauche (libellés du portail)
  const NAV = [
    { k: 'accueil', t: 'Accueil', i: 'home', go: 'accueil' },
    { sec: 'ir', t: 'Investigation et réponse', items: [
      { grp: 'ia', t: 'Incidents et alertes', i: 'incident', items: [{ k: 'incidents', t: 'Incidents', go: 'incidents' }, { k: 'alertes', t: 'Alertes', go: 'alertes' }] },
      { grp: 'rep', t: 'Repérage', i: 'hunt', items: [{ k: 'reperage', t: 'Repérage avancé', go: 'reperage' }, { k: 'regles', t: 'Règles de détection personnalisées', go: 'regles' }] },
      { grp: 'act', t: 'Actions et envois', i: 'action', items: [{ k: 'actions', t: 'Centre de notifications', go: 'actions' }] },
    ] },
    { sec: 'res', t: 'Ressources', items: [{ k: 'appareils', t: 'Appareils', i: 'device', go: 'appareils' }] },
    { sec: 'pdt', t: 'Points de terminaison', items: [
      { grp: 'tvm', t: 'Gestion des vulnérabilités', i: 'vuln', items: [{ k: 'tvm', t: 'Tableau de bord', go: 'tvm' }, { k: 'recos', t: 'Recommandations', go: 'recos' }, { k: 'baselines', t: 'Évaluation des bases de référence', go: 'baselines' }] },
      { grp: 'cfg', t: 'Gestion de la configuration', i: 'config', items: [{ k: 'strategies', t: 'Stratégies de sécurité des points de terminaison', go: 'strategies' }] },
    ] },
    { sec: 'sys', t: 'Système', items: [{ k: 'parametres', t: 'Paramètres', i: 'gear', go: 'parametres' }] },
  ];
  const NAV_KEY = (r) => {
    const p = r.split('/');
    return { live: 'appareils', parametres: 'parametres' }[p[0]] || p[0];
  };

  // ===================================================================== montage
  PW.mount = function mount(el, ctx) {
    const L = ctx.L;
    L.ui = L.ui || {};
    L.ui.route = routeOf(L.ui.route || 'accueil');
    const ui = {
      open: { ir: true, ia: true, rep: true, act: true, res: true, pdt: true, tvm: true, cfg: true, sys: true },
      navc: false, toasts: [], notifs: [], menu: null, search: '',
      panel: null, dialog: null,
      tab: {}, f: {}, sel: {},
      hunt: { mode: 'requete', q: '', res: null, err: '', sel: null, g: { host: 'Tous', table: 'DeviceProcessEvents', text: '' } },
      live: {}, ruleWin: {}, replay: {}, base: { profile: 'Socle', family: 'Toutes', tab: 'profils', a: '', b: '' },
    };
    const root = document.createElement('div');
    root.className = 'ed';
    el.innerHTML = '';
    el.appendChild(root);
    const V = { L, ui, ctx, h, root };
    V.route = () => L.ui.route;
    V.go = (r, o = {}) => {
      const clean = routeOf(r);
      ui.panel = null;
      ui.menu = null;
      ui.search = '';
      L.ui.route = clean;
      observeRoute(clean);
      render();
      emitUrl();
      if (ctx.changed) ctx.changed();
      if (!o.keepScroll) { const c = root.querySelector('.ed-content'); if (c) c.scrollTop = 0; }
    };
    V.toast = (title, body, kind = 'info') => {
      const t = { id: Math.random().toString(36).slice(2), title, body, kind, at: L.now };
      ui.toasts.push(t);
      if (ui.toasts.length > 3) ui.toasts.shift();
      ui.notifs.unshift(t);
      if (ui.notifs.length > 30) ui.notifs.length = 30;
      renderToasts();
      setTimeout(() => { ui.toasts = ui.toasts.filter((x) => x !== t); renderToasts(); }, kind === 'err' ? 8000 : 5000);
    };
    V.run = (fn, okTitle, okBody) => {
      try {
        const r = fn();
        if (okTitle) V.toast(okTitle, okBody || '', 'ok');
        if (ctx.changed) ctx.changed();
        render();
        return r === undefined ? true : r;
      } catch (e) {
        V.toast('L’opération a échoué', esc(e.message || String(e)), 'err');
        render();
        return false;
      }
    };
    V.observe = (kind, id) => {
      try { PW.observe(L, kind, id); if (ctx.changed) ctx.changed(); } catch (_) { /* objet absent */ }
    };
    V.open = (kind, arg) => { ui.panel = { kind, arg }; if (kind === 'policy') V.observe('contrôle', arg); render(); };
    V.close = () => { ui.panel = null; ui.dialog = null; render(); };
    V.render = () => render();

    function observeRoute(r) {
      const p = r.split('/');
      if ((p[0] === 'alertes' || p[0] === 'incidents') && p[1] && L.alerts[p[1]]) V.observe('alerte', p[1]);
      if ((p[0] === 'appareils' || p[0] === 'live') && p[1] && L.hosts[p[1]]) V.observe('poste', p[1]);
    }
    function emitUrl() {
      const p = L.ui.route.split('/');
      const f = ROUTE_URL[p[0]];
      const tail = typeof f === 'function' ? f(p) : f || 'homepage';
      if (ctx.setUrl) ctx.setUrl('security.microsoft.com/' + tail);
    }

    // ---------------------------------------------------------------- rendu du cadre
    function navHTML(active) {
      const item = (it, depth) => `<button type="button" class="ed-ni d${depth} ${it.k === active ? 'on' : ''}" data-dgo="${esc(it.go)}" ${it.k === active ? 'aria-current="page"' : ''}>${it.i ? ic(it.i) : '<span class="ed-nidot"></span>'}<span>${it.t}</span></button>`;
      return NAV.map((n) => {
        if (!n.sec) return item(n, 0);
        const open = ui.open[n.sec];
        const inner = n.items.map((it) => {
          if (!it.grp) return item(it, 0);
          const o = ui.open[it.grp];
          const hasOn = it.items.some((x) => x.k === active);
          return `<button type="button" class="ed-ni d0 ed-ngrp ${hasOn && !o ? 'on' : ''}" data-dact="navgrp" data-x="${it.grp}" aria-expanded="${!!o}">${ic(it.i)}<span>${it.t}</span>${ic('chev', 'sm ed-chev ' + (o ? 'open' : ''))}</button>${o ? it.items.map((x) => item(x, 1)).join('') : ''}`;
        }).join('');
        return `<div class="ed-nsec"><button type="button" class="ed-nhead" data-dact="navgrp" data-x="${n.sec}" aria-expanded="${!!open}"><span>${n.t}</span>${ic('chev', 'sm ed-chev ' + (open ? 'open' : ''))}</button>${open ? inner : ''}</div>`;
      }).join('') + `<div class="ed-nsec ed-nfoot"><button type="button" class="ed-ni d0" data-dact="noop">${ic('star')}<span>Personnaliser la navigation</span></button></div>`;
    }
    function globalSearch(q) {
      const n = norm(q);
      const out = [];
      for (const name of PW.hosts) if (norm(name + ' ' + hostFq(name)).includes(n)) out.push({ t: name, s: 'Appareil · ' + hostFq(name), go: 'appareils/' + name, i: 'device' });
      for (const a of Object.values(L.alerts)) {
        const d = PW.defender[a.id];
        if (norm(`${a.id} ${d.name} ${d.incident} ${a.host} ${a.ticket}`).includes(n)) out.push({ t: d.name, s: `Alerte · ${a.host} · incident ${d.incident}`, go: 'alertes/' + a.id, i: 'alert' });
      }
      for (const [t, go, i] of [['Repérage avancé', 'reperage', 'hunt'], ['Centre de notifications', 'actions', 'action'], ['Évaluation des bases de référence', 'baselines', 'vuln'], ['Stratégies de sécurité des points de terminaison', 'strategies', 'config'], ['Règles de détection personnalisées', 'regles', 'rule'], ['Paramètres', 'parametres', 'gear'], ['Ajustement des alertes', 'parametres/ajustement', 'gear']]) if (norm(t).includes(n)) out.push({ t, s: 'Page', go, i });
      return out.slice(0, 8);
    }
    function headerHTML() {
      const n = ui.notifs.length;
      const sugg = ui.search.trim().length > 1 ? globalSearch(ui.search) : null;
      return `<header class="ed-top">
        <button type="button" class="ed-ib" data-dact="burger" aria-label="Afficher ou masquer la navigation">${ic('menu')}</button>
        <div class="ed-brand"><span class="ed-brandt">Microsoft Defender</span><span class="ed-simtag" title="Console simulée dans Uptime : aucune donnée réelle, aucune connexion à Microsoft.">Simulation</span></div>
        <div class="ed-gsearch">${ic('search')}<input type="search" data-dinp="gsearch" value="${esc(ui.search)}" placeholder="Rechercher" aria-label="Rechercher des appareils, des alertes et des pages" autocomplete="off" spellcheck="false">${sugg ? `<div class="ed-gsugg" role="listbox">${sugg.length ? sugg.map((s) => `<button type="button" role="option" data-dgo="${esc(s.go)}">${ic(s.i)}<span><b>${esc(s.t)}</b><small>${esc(s.s)}</small></span></button>`).join('') : '<div class="ed-mut ed-gs-none">Aucun résultat.</div>'}</div>` : ''}</div>
        <div class="ed-topr">
          <button type="button" class="ed-ib ed-topi" data-dact="notifs" aria-label="Notifications">${ic('bell')}${n ? `<span class="ed-badge">${Math.min(9, n)}</span>` : ''}</button>
          <button type="button" class="ed-ib ed-topi" data-dgo="parametres" aria-label="Paramètres">${ic('gear')}</button>
          <button type="button" class="ed-ib ed-topi" data-dact="noop" aria-label="Aide">${ic('help')}</button>
          <button type="button" class="ed-ib ed-topi" data-dact="noop" aria-label="Commentaires">${ic('smile')}</button>
          <div class="ed-acct" title="${esc(PW.people.Quentin)}"><span class="ed-accttx"><b>${esc(PW.people.Quentin)}</b><small>AURORA SPORT</small></span><span class="ed-av lg">QL</span></div>
        </div>
        ${ui.menu === 'notifs' ? `<div class="ed-notifs" role="dialog" aria-label="Notifications"><header><b>Notifications</b>${n ? h.alink('Tout ignorer', 'clearnotifs', '') : ''}</header>${n ? ui.notifs.map((t) => `<div class="ed-notif ${t.kind}">${ic(t.kind === 'ok' ? 'ok' : t.kind === 'err' ? 'err' : 'info')}<div><b>${t.title}</b><p>${t.body || ''}</p><small>${ago(L, t.at)}</small></div></div>`).join('') : '<p class="ed-mut">Aucune nouvelle notification.</p>'}</div>` : ''}
      </header>`;
    }
    function crumbsHTML(cr) {
      if (!cr || !cr.length) return '';
      return `<nav class="ed-crumbs" aria-label="Fil d'Ariane">${cr.map(([t, go], i) => (i ? ic('chevr', 'sm') : '') + (go ? `<a href="javascript:void 0" data-dgo="${esc(go)}">${esc(t)}</a>` : `<span>${esc(t)}</span>`)).join('')}</nav>`;
    }
    function pageOf(r) {
      const p = r.split('/');
      const f = PG[p[0]] || PG.accueil;
      try { return f(V, p); } catch (e) { if (G.console) G.console.error(e); return { title: 'Erreur', body: h.banner('err', 'Cette page n’a pas pu s’afficher : ' + esc(e.message)) }; }
    }
    function render() {
      const r = L.ui.route;
      const pg = pageOf(r);
      const scroll = root.querySelector('.ed-content');
      const st = scroll ? scroll.scrollTop : 0;
      const focusSel = document.activeElement && root.contains(document.activeElement) && document.activeElement.getAttribute('data-dinp');
      root.className = 'ed' + (ui.navc ? ' navc' : '');
      root.innerHTML = `${headerHTML()}<div class="ed-body"><nav class="ed-nav" aria-label="Navigation du portail">${navHTML(NAV_KEY(r))}</nav>
        <main class="ed-main">${crumbsHTML(pg.crumbs)}<div class="ed-content ${pg.wide ? 'wide' : ''}">
          ${pg.title ? `<div class="ed-phead"><div class="ed-ptitle">${pg.icon ? `<span class="ed-picon">${ic(pg.icon)}</span>` : ''}<div><h1>${pg.title}</h1>${pg.sub ? `<p>${pg.sub}</p>` : ''}</div></div>${pg.right || ''}</div>` : ''}
          ${pg.body}</div></main>${panelHTML()}</div>${dialogHTML()}<div class="ed-toasts" aria-live="polite"></div>`;
      const c = root.querySelector('.ed-content');
      if (c && st) c.scrollTop = st;
      if (focusSel) {
        const f = root.querySelector(`[data-dinp="${focusSel}"]`);
        if (f) { f.focus(); const v = f.value; if (f.setSelectionRange && f.type !== 'number') try { f.setSelectionRange(v.length, v.length); } catch (_) { /* */ } }
      }
      root.querySelectorAll('.ed-live').forEach((x) => { x.scrollTop = x.scrollHeight; });
      renderToasts();
    }
    function renderToasts() {
      const z = root.querySelector('.ed-toasts');
      if (!z) return;
      z.innerHTML = ui.toasts.map((t) => `<div class="ed-toast ${t.kind}">${ic(t.kind === 'ok' ? 'ok' : t.kind === 'err' ? 'err' : 'info')}<div><b>${t.title}</b>${t.body ? `<p>${t.body}</p>` : ''}</div><button type="button" class="ed-ib" data-dact="toastx" data-x="${t.id}" aria-label="Fermer">${ic('x')}</button></div>`).join('');
    }
    function panelHTML() {
      if (!ui.panel) return '';
      const f = PANEL[ui.panel.kind];
      if (!f) return '';
      const p = f(V, ui.panel.arg);
      return `<div class="ed-scrim" data-dact="closepanel"></div><aside class="ed-panel ${p.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="ed-ptl"><header><div><h2 id="ed-ptl">${p.title}</h2>${p.sub ? `<p>${p.sub}</p>` : ''}</div><button type="button" class="ed-ib" data-dact="closepanel" aria-label="Fermer le volet">${ic('x')}</button></header><div class="ed-panelb">${p.body}</div>${p.foot ? `<footer>${p.foot}</footer>` : ''}</aside>`;
    }
    function dialogHTML() {
      const d = ui.dialog;
      if (!d) return '';
      const f = DIALOG[d.kind];
      if (!f) return '';
      const p = f(V, d);
      return `<div class="ed-scrim dlg" data-dact="closedlg"></div><div class="ed-dlg" role="dialog" aria-modal="true" aria-labelledby="ed-dtl"><header><h2 id="ed-dtl">${p.title}</h2><button type="button" class="ed-ib" data-dact="closedlg" aria-label="Fermer">${ic('x')}</button></header><div class="ed-dlgb">${p.body}</div><footer>${p.foot}</footer></div>`;
    }

    // ---------------------------------------------------------------- événements
    function onClick(e) {
      const t = e.target;
      if (ui.menu === 'notifs' && !t.closest('.ed-notifs') && !t.closest('[data-dact="notifs"]')) { ui.menu = null; render(); }
      let a = t.closest('[data-dact]');
      let g = t.closest('[data-dgo]');
      if (a && !root.contains(a)) a = null;
      if (g && !root.contains(g)) g = null;
      if (a && g && a.contains(g)) a = null;
      if (g && (!a || g.contains(a) === false)) { e.preventDefault(); V.go(g.getAttribute('data-dgo')); return; }
      if (!a || a.disabled) return;
      if (a.tagName === 'SELECT' || a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') return;
      e.preventDefault();
      const f = ACT[a.getAttribute('data-dact')];
      if (f) f(V, a.getAttribute('data-x'), a, e);
    }
    function onChange(e) {
      const s = e.target.closest('[data-dsel]');
      if (s && root.contains(s)) { const f = ACT['sel:' + s.getAttribute('data-dsel')]; if (f) f(V, s.value, s); }
    }
    function onInput(e) {
      const i = e.target.closest('[data-dinp]');
      if (!i || !root.contains(i)) return;
      const k = i.getAttribute('data-dinp');
      if (k === 'gsearch') { ui.search = i.value; render(); return; }
      const f = ACT['inp:' + k];
      if (f) f(V, i.value, i);
    }
    function onKey(e) {
      if (e.key === 'Escape' && (ui.panel || ui.dialog || ui.menu)) { ui.panel = null; ui.dialog = null; ui.menu = null; render(); }
      if (e.key === 'Enter') {
        const i = e.target.closest && e.target.closest('[data-denter]');
        if (i && root.contains(i)) { e.preventDefault(); const f = ACT[i.getAttribute('data-denter')]; if (f) f(V, i.value, i); }
      }
    }
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
    root.addEventListener('keydown', onKey);
    observeRoute(L.ui.route);
    render();
    emitUrl();
    return {
      go(r) { V.go(r, { keepScroll: false }); },
      destroy() { root.removeEventListener('click', onClick); root.removeEventListener('change', onChange); root.removeEventListener('input', onInput); root.removeEventListener('keydown', onKey); },
    };
  };

  // ===================================================================== actions du cadre
  ACT.noop = () => {};
  ACT.burger = (V) => { V.ui.navc = !V.ui.navc; V.render(); };
  ACT.navgrp = (V, x) => { V.ui.open[x] = !V.ui.open[x]; V.render(); };
  ACT.notifs = (V) => { V.ui.menu = V.ui.menu === 'notifs' ? null : 'notifs'; V.render(); };
  ACT.clearnotifs = (V) => { V.ui.notifs = []; V.ui.menu = null; V.render(); };
  ACT.toastx = (V, x) => { V.ui.toasts = V.ui.toasts.filter((t) => t.id !== x); V.render(); };
  ACT.closepanel = (V) => { V.ui.panel = null; V.render(); };
  ACT.closedlg = (V) => { V.ui.dialog = null; V.render(); };
  ACT.tab = (V, x) => { V.ui.tab[V.route().split('/').slice(0, 2).join('/')] = x; V.render(); };
  ACT.policy = (V, x) => V.open('policy', x);
  const PANEL = {};
  const DIALOG = {};
  const tabOf = (V, def) => V.ui.tab[V.route().split('/').slice(0, 2).join('/')] || def;

  PW.console = { PG, ACT, PANEL, DIALOG, ROUTE_URL, h, ic, esc, fdt, ago, ticketOf, ctlSt, alertSt, sensorSt, ruleOf, mitreName, evIcon, evType, hostFq, alertOfHost, tabOf };
})(typeof window !== 'undefined' ? window : globalThis);

/* ===================================================================== pages : Accueil, Incidents, Alertes */
(function (G) {
  'use strict';
  const PW = G.EDR;
  const { PG, ACT, PANEL, ROUTE_URL, h, ic, esc, fdt, alertSt, sensorSt, ruleOf, mitreName, evIcon, evType, hostFq, tabOf } = PW.console;
  const D = PW.defender;

  ROUTE_URL.accueil = 'homepage';
  ROUTE_URL.incidents = (p) => (p[1] ? `incidents/${D[p[1]] ? D[p[1]].incident : p[1]}/overview` : 'incidents');
  ROUTE_URL.alertes = (p) => (p[1] ? `alerts/${p[1]}` : 'alerts');

  const owner = (a) => (a.owner === 'Non attribuée' ? '<span class="ed-mut">Non attribué</span>' : esc(PW.people[a.owner] || a.owner));
  const cls = (a) => (a.classification === 'À vérifier' ? '<span class="ed-mut">Non défini</span>' : esc(PW.verdictToFr[a.classification]));
  const firstAct = (L, a) => { const r = PW.trace(L, a).find((x) => x.pid === a.pid && x.code === 1); return r ? r.time : L.now; };
  const lastAct = (L, a) => { const rows = PW.trace(L, a).filter((x) => x.pid === a.pid); return rows.length ? Math.max(...rows.map((x) => x.time)) : L.now; };

  // ---------------------------------------------------------------- Accueil
  PG.accueil = (V) => {
    const { L } = V;
    const alerts = Object.values(L.alerts);
    const open = alerts.filter((a) => a.status !== 'Clôturée');
    const hostsList = PW.hosts.map((n) => L.hosts[n]);
    const ok = hostsList.filter((x) => PW.observed(L, x)).length;
    const iso = hostsList.filter((x) => x.isolated).length;
    const all = hostsList.flatMap((x) => PW.findings(L, x, 'Renforcé'));
    const sc = PW.score(all);
    const exp = Math.max(8, 100 - (sc.rate || 0));
    const tile = (t, v, s, go, kind = '') => `<button type="button" class="ed-tile ${kind}" data-dgo="${go}"><span class="ed-tilet">${t}</span><b>${v}</b><span class="ed-tilesub">${s}</span></button>`;
    const body = `
      <div class="ed-tiles">
        ${tile('Incidents actifs', open.length, `${open.filter((a) => PW.sevToFr(a.severity) === 'Élevé').length} de gravité élevée`, 'incidents', open.length ? 'warnk' : '')}
        ${tile('Appareils intégrés', `${ok}/${hostsList.length}`, ok < hostsList.length ? 'Communication altérée sur un appareil' : 'Capteurs actifs', 'appareils', ok < hostsList.length ? 'errk' : '')}
        ${tile('Appareils isolés', iso, iso ? 'Isolement réseau en cours' : 'Aucun isolement en cours', 'appareils', iso ? 'errk' : '')}
        ${tile('Score d’exposition', exp + '/100', exp >= 70 ? 'Élevé' : exp >= 30 ? 'Moyen' : 'Faible', 'tvm')}
        ${tile('Configurations conformes', (sc.rate || 0) + ' %', `${sc.pass}/${sc.total} sur le parc (profil Renforcé)`, 'baselines')}
      </div>
      <div class="ed-grid2">
        ${h.card('Incidents récents', h.table({ cols: [
          { t: 'Nom de l’incident', r: (a) => `<b>${esc(D[a.id].incidentName)}</b><small class="ed-cell2">Incident ${D[a.id].incident} · ${esc(a.host)}</small>` },
          { t: 'Gravité', r: (a) => h.sev(a.severity) },
          { t: 'État', r: alertSt },
        ], rows: alerts.slice().sort((a, b) => D[b.id].priority - D[a.id].priority), go: (a) => 'incidents/' + a.id }), { right: h.link('Afficher tous les incidents', 'incidents') })}
        ${h.card('Intégrité des appareils', h.table({ cols: [
          { t: 'Nom de l’appareil', r: (x) => `<b>${esc(x.name)}</b><small class="ed-cell2">${esc(x.role)} · groupe ${esc(x.ring)}</small>` },
          { t: 'État du capteur', r: (x) => sensorSt(L, x) },
          { t: 'Réponse', r: (x) => (x.isolated ? h.chip('Isolé', 'err') : x.restricted ? h.chip('Exécution restreinte', 'warn') : '<span class="ed-mut">—</span>') },
        ], rows: hostsList, go: (x) => 'appareils/' + x.name }), { right: h.link('Inventaire des appareils', 'appareils') })}
      </div>
      ${h.card('Activité récente du Centre de notifications', L.actions.length ? `<ul class="ed-feed">${L.actions.slice(0, 6).map((x) => `<li>${ic('action')}<div><b>${esc(x.action)}</b> · ${esc(x.name)}<small>${esc(x.detail)} — ${fdt(x.time)}</small></div></li>`).join('')}</ul>` : '<p class="ed-mut">Aucune action dans cette session.</p>', { right: h.link('Ouvrir le Centre de notifications', 'actions') })}`;
    return { title: 'Accueil', sub: 'Vue d’ensemble de la sécurité du parc Aurora (Microsoft Defender XDR)', body };
  };

  // ---------------------------------------------------------------- Incidents (file)
  function filterAlerts(V) {
    const f = V.ui.f;
    return Object.values(V.L.alerts).filter((a) => {
      if (f.st && f.st !== 'tous' && PW.statusToFr(a) !== f.st) return false;
      if (f.sev && f.sev !== 'tous' && PW.sevToFr(a.severity) !== f.sev) return false;
      return true;
    });
  }
  const filters = (V) => `<div class="ed-filters">${h.pill('État', 'fst', V.ui.f.st || 'tous', [['tous', 'Tous'], ['Nouveau', 'Nouveau'], ['En cours', 'En cours'], ['Résolu', 'Résolu']])}${h.pill('Gravité', 'fsev', V.ui.f.sev || 'tous', [['tous', 'Toutes'], ['Élevé', 'Élevé'], ['Moyen', 'Moyen'], ['Faible', 'Faible']])}${h.pill('Période', 'noop', '30', [['30', '30 derniers jours']])}</div>`;
  ACT['sel:fst'] = (V, v) => { V.ui.f.st = v; V.render(); };
  ACT['sel:fsev'] = (V, v) => { V.ui.f.sev = v; V.render(); };
  ACT['sel:noop'] = () => {};

  PG.incidents = (V, p) => (p[1] && V.L.alerts[p[1]] ? incidentPage(V, V.L.alerts[p[1]]) : incidentQueue(V));
  function incidentQueue(V) {
    const { L } = V;
    const rows = filterAlerts(V).sort((a, b) => D[b.id].priority - D[a.id].priority);
    const body = `${h.cmd([{ t: 'Exporter', i: 'export' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, '|', { t: 'Personnaliser les colonnes', i: 'cols' }])}
      ${filters(V)}
      <p class="ed-count">${rows.length} incident(s) · trié par score de priorité</p>
      ${h.table({ cols: [
        { t: 'Nom de l’incident', w: '30%', r: (a) => `<b>${esc(D[a.id].incidentName)}</b><small class="ed-cell2">sur un point de terminaison</small>` },
        { t: 'ID', r: (a) => String(D[a.id].incident) },
        { t: 'Score de priorité', r: (a) => `<span class="ed-prio" style="--p:${D[a.id].priority}"><i></i>${D[a.id].priority}</span>` },
        { t: 'Gravité', r: (a) => h.sev(a.severity) },
        { t: 'État de l’enquête', r: (a) => (a.status === 'Clôturée' ? 'Correction effectuée' : a.evidence.length ? 'En cours' : 'Non pris en charge') },
        { t: 'Catégories', r: (a) => D[a.id].categories.map((c) => h.chip(c)).join(' ') },
        { t: 'Ressources touchées', r: (a) => `${ic('device', 'sm')} ${esc(a.host)}<br>${ic('user', 'sm')} ${esc(a.user)}` },
        { t: 'Dernière activité', r: (a) => fdt(lastAct(L, a)) },
        { t: 'Affecté à', r: owner },
        { t: 'Classification', r: cls },
        { t: 'État', r: alertSt },
      ], rows, go: (a) => 'incidents/' + a.id, empty: 'Aucun incident ne correspond aux filtres.' })}`;
    return { title: 'Incidents', icon: 'incident', crumbs: [['Investigation et réponse'], ['Incidents et alertes'], ['Incidents']], body, wide: true };
  }
  ACT.refresh = (V) => { V.toast('Données actualisées', 'La file a été rechargée.', 'info'); };

  // Graphe d'incident : utilisateur → appareil → fichier → processus → destination
  function attackGraph(L, a) {
    const rows = PW.trace(L, a);
    const proc = rows.find((r) => r.pid === a.pid && r.code === 1);
    const parent = proc && rows.find((r) => r.pid === proc.parent && r.code === 1);
    const net = rows.find((r) => r.pid === a.pid && r.code === 3);
    const reg = rows.find((r) => r.pid === a.pid && r.code === 13);
    const nodes = [
      { id: 'u', x: 70, y: 150, i: 'user', t: a.user, s: 'Utilisateur' },
      { id: 'd', x: 220, y: 150, i: 'device', t: a.host, s: L.hosts[a.host].isolated ? 'Isolé' : 'Appareil', bad: true },
      parent && { id: 'f', x: 380, y: 80, i: 'file', t: parent.detail, s: parent.image },
      proc && { id: 'p', x: 380, y: 220, i: 'process', t: proc.image, s: 'PID ' + proc.pid, bad: a.classification !== 'Activité autorisée' },
      net && { id: 'n', x: 560, y: 150, i: 'net', t: net.ip, s: net.ip === '192.0.2.44' ? 'invitation.example' : 'intranet.aurora.local', bad: net.ip === '192.0.2.44' },
      reg && { id: 'r', x: 560, y: 250, i: 'reg', t: 'Clé Run', s: reg.detail.split('•').pop().trim() },
    ].filter(Boolean);
    const edges = [['u', 'd', 'Connecté'], ['d', 'f', 'Ouvert'], ['f', 'p', 'Créé'], ['d', 'p', ''], ['p', 'n', 'Connexion'], ['p', 'r', 'Écrit']].filter(([x, y]) => nodes.some((n) => n.id === x) && nodes.some((n) => n.id === y));
    const N = Object.fromEntries(nodes.map((n) => [n.id, n]));
    return `<svg class="ed-graph" viewBox="0 0 640 300" role="img" aria-label="Graphique de l'incident">
      ${edges.map(([x, y, t]) => { const A = N[x], B = N[y]; return `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" class="ed-gedge"/>${t ? `<text x="${(A.x + B.x) / 2}" y="${(A.y + B.y) / 2 - 6}" class="ed-gel">${t}</text>` : ''}`; }).join('')}
      ${nodes.map((n) => `<g class="ed-gnode ${n.bad ? 'bad' : ''}" transform="translate(${n.x},${n.y})"><circle r="24"/><svg x="-11" y="-11" width="22" height="22" viewBox="0 0 20 20" class="ed-gic">${IC_SVG(n.i)}</svg><text y="40" class="ed-gt">${esc(String(n.t).slice(0, 22))}</text><text y="54" class="ed-gs">${esc(String(n.s).slice(0, 24))}</text></g>`).join('')}
    </svg>`;
  }
  const IC_SVG = (n) => ic(n).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

  function incidentPage(V, a) {
    const { L } = V;
    const d = D[a.id];
    const x = L.hosts[a.host];
    const rule = L.rules[a.rule];
    const tab = tabOf(V, 'histoire');
    const rows = PW.trace(L, a);
    const ev = rows.filter((r) => a.evidence.includes(r.uid));
    let content = '';
    if (tab === 'histoire') {
      content = `<div class="ed-story">
        <div class="ed-storyl">${h.card('Alertes', `<button type="button" class="ed-alertrow" data-dgo="alertes/${a.id}"><span class="ed-tl">${fdt(firstAct(L, a), false)}</span>${h.sev(a.severity)}<b>${esc(d.name)}</b><small>${esc(a.host)} · ${esc(a.user)} · ${PW.statusToFr(a)}</small></button>`)}</div>
        <div class="ed-storyc">${h.card('Graphique de l’incident', attackGraph(L, a), { right: `<span class="ed-mut">${ic('graph', 'sm')} Disposition automatique</span>` })}</div>
        <div class="ed-storyr">${h.card('Détails de l’incident', h.kv([
          ['État', alertSt(a)], ['Gravité', h.sev(a.severity)], ['Score de priorité', String(d.priority)],
          ['Catégories', d.categories.map((c) => h.chip(c)).join(' ')],
          ['Techniques MITRE ATT&amp;CK', `<code>${esc(rule.technique)}</code> ${esc(mitreName[rule.technique] || '')}`],
          ['Classification', cls(a)], ['Affecté à', owner(a)], ['Balises', a.mapping ? h.chip(esc(a.mapping)) : ''],
          ['Première activité', fdt(firstAct(L, a))], ['Ticket ITSM', `<code>${esc(a.ticket)}</code>`],
        ]) + `<div class="ed-ctx">${ic('info', 'sm')} <span>${esc(a.context)}</span></div>`, { right: h.btn('Gérer l’incident', 'manage', { x: a.id, icon: 'config' }) })}</div>
      </div>`;
    } else if (tab === 'alertes') {
      content = alertTable(V, [a]);
    } else if (tab === 'ressources') {
      content = `${h.card('Appareils (1)', h.table({ cols: [
        { t: 'Nom de l’appareil', r: (y) => `<b>${esc(y.name)}</b><small class="ed-cell2">${esc(hostFq(y.name))}</small>` },
        { t: 'Niveau de risque', r: (y) => (a.status === 'Clôturée' ? h.chip('Aucun', 'ok') : h.chip(PW.sevToFr(a.severity), PW.sevToFr(a.severity) === 'Élevé' ? 'err' : 'warn')) },
        { t: 'État du capteur', r: (y) => sensorSt(L, y) },
        { t: 'Isolement', r: (y) => (y.isolated ? h.chip('Isolé', 'err') : 'Non isolé') },
        { t: 'Groupe d’appareils', r: (y) => esc(y.ring) },
      ], rows: [x], go: (y) => 'appareils/' + y.name }))}
      ${h.card('Utilisateurs (1)', h.table({ cols: [{ t: 'Nom', r: () => esc(a.user) }, { t: 'Domaine', r: () => 'AURORA' }, { t: 'Source', r: () => esc(a.source) }], rows: [a] }))}`;
    } else if (tab === 'preuves') {
      const auto = rows.filter((r) => r.pid === a.pid && (r.code === 1 || r.code === 3));
      content = `${h.banner('info', 'Les entités ci-dessous sont celles que la détection a associées à l’incident et les événements <b>marqués</b> par un analyste dans l’histoire de l’alerte, la chronologie de l’appareil ou le repérage avancé. Seuls les événements marqués comptent comme preuves de ta qualification.')}
      ${h.table({ cols: [
        { t: 'Entité', r: (r) => `${ic(evIcon(r.code), 'sm')} <b>${esc(r.code === 3 ? r.ip + ':' + r.port : r.image)}</b><small class="ed-cell2">${esc(evType(r))} · PID ${r.pid}</small>` },
        { t: 'Verdict', r: (r) => (a.classification === 'Activité autorisée' ? h.chip('Aucune menace trouvée', 'ok') : r.code === 3 && r.ip !== '192.0.2.44' ? h.chip('Aucune menace trouvée', 'ok') : h.chip('Suspect', 'warn')) },
        { t: 'État de la correction', r: () => (a.status === 'Clôturée' ? 'Corrigé' : x.isolated ? 'Contenu (appareil isolé)' : 'Aucune') },
        { t: 'Source', r: (r) => (a.evidence.includes(r.uid) ? h.chip(`${ic('flag', 'sm')} Marqué`, 'info') : 'Détection automatique') },
      ], rows: [...new Map([...auto, ...ev].map((r) => [r.uid, r])).values()] })}
      ${h.card('Actions de réponse sur ' + esc(a.host), x.response.length ? h.table({ cols: [
        { t: 'Action', r: (r) => `<b>${esc(r.action)}</b>` }, { t: 'Commentaire', r: (r) => esc(r.detail) }, { t: 'Date', r: (r) => fdt(r.time) }, { t: 'Demandé par', r: () => esc(PW.people.Quentin) }, { t: 'État', r: () => h.st('ok', 'Terminé') },
      ], rows: x.response }) : '<p class="ed-mut">Aucune action de réponse. Elles se lancent depuis la page de l’appareil.</p>', { right: h.link('Ouvrir la page de l’appareil', 'appareils/' + a.host) })}`;
    } else if (tab === 'resume') {
      content = h.card('Commentaires et historique', notesHTML(a) + `<p class="ed-mut">Ajoute un commentaire depuis « Gérer l’incident ».</p>`);
    }
    return {
      title: esc(d.incidentName),
      sub: `Incident n° ${d.incident} · ${esc(a.host)} · ${PW.statusToFr(a)}`,
      icon: 'incident', wide: true,
      crumbs: [['Incidents et alertes'], ['Incidents', 'incidents'], [String(d.incident)]],
      right: `<div class="ed-hbadges">${h.sev(a.severity)}${alertSt(a)}</div>`,
      body: `${h.cmd([{ t: 'Gérer l’incident', i: 'config', a: 'manage', x: a.id }, { t: 'Commentaires et historique', i: 'list', a: 'tab', x: 'resume' }, '|', { t: 'Ouvrir la page de l’appareil', i: 'device', go: 'appareils/' + a.host }, { t: 'Repérer les activités associées', i: 'hunt', a: 'huntfor', x: a.id }])}
        ${h.tabs([['histoire', 'Histoire d’attaque'], ['alertes', 'Alertes (1)'], ['ressources', 'Ressources (2)'], ['preuves', `Preuves et réponse (${ev.length})`], ['resume', 'Commentaires et historique']], tab, 'tab')}${content}`,
    };
  }
  const notesHTML = (a) => (a.notes.length ? `<ul class="ed-notes">${a.notes.map((n) => `<li>${h.avatar(n.author)}<div><b>${esc(PW.people[n.author] || n.author)}</b> <small>${fdt(n.time)}</small><p>${esc(n.text)}</p></div></li>`).join('')}</ul>` : '<p class="ed-mut">Aucun commentaire.</p>');
  ACT.huntfor = (V, x) => {
    const a = V.L.alerts[x];
    V.ui.hunt.mode = 'requete';
    V.ui.hunt.q = `DeviceProcessEvents\n| where DeviceName =~ "${hostFq(a.host)}" and ProcessId == ${a.pid}`;
    V.ui.hunt.res = null;
    V.go('reperage');
  };

  // ---------------------------------------------------------------- Alertes (file)
  function alertTable(V, list) {
    const { L } = V;
    return h.table({ cols: [
      { t: 'Nom de l’alerte', w: '28%', r: (a) => `<b>${esc(D[a.id].name)}</b><small class="ed-cell2">ID ${esc(a.id)}</small>` },
      { t: 'Balises', r: (a) => (a.mapping ? h.chip(esc(a.mapping)) : '') },
      { t: 'Gravité', r: (a) => h.sev(a.severity) },
      { t: 'État de l’enquête', r: (a) => (a.status === 'Clôturée' ? 'Correction effectuée' : 'Non pris en charge') },
      { t: 'État', r: alertSt },
      { t: 'Catégorie', r: (a) => esc(ruleOf(a)) },
      { t: 'Techniques MITRE', r: (a) => `<code>${esc(L.rules[a.rule].technique)}</code>` },
      { t: 'Sources de détection', r: () => 'EDR' },
      { t: 'Ressources touchées', r: (a) => `${ic('device', 'sm')} ${esc(a.host)}` },
      { t: 'Première activité', r: (a) => fdt(firstAct(L, a)) },
      { t: 'Affecté à', r: owner },
    ], rows: list, go: (a) => 'alertes/' + a.id, empty: 'Aucune alerte ne correspond aux filtres.' });
  }
  PG.alertes = (V, p) => (p[1] && V.L.alerts[p[1]] ? alertPage(V, V.L.alerts[p[1]]) : {
    title: 'Alertes', icon: 'alert', wide: true, crumbs: [['Investigation et réponse'], ['Incidents et alertes'], ['Alertes']],
    body: `${h.cmd([{ t: 'Exporter', i: 'export' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, '|', { t: 'Ajuster les alertes', i: 'config', go: 'parametres/ajustement' }])}${filters(V)}<p class="ed-count">${filterAlerts(V).length} alerte(s)</p>${alertTable(V, filterAlerts(V).sort((a, b) => D[b.id].priority - D[a.id].priority))}`,
  });

  // ---------------------------------------------------------------- page d'alerte : histoire de l'alerte (arbre de processus)
  function buildTree(rows) {
    const procs = rows.filter((r) => r.code === 1).sort((x, y) => x.time - y.time);
    const by = new Map(procs.map((p) => [p.pid, { p, kids: [], evs: [] }]));
    rows.filter((r) => r.code !== 1).forEach((r) => { const n = by.get(r.pid); if (n) n.evs.push(r); });
    const roots = [];
    procs.forEach((p) => { const n = by.get(p.pid); const par = by.get(p.parent); if (par && par !== n) par.kids.push(n); else roots.push(n); });
    return roots;
  }
  function onPath(rows, a) {
    const keep = new Set();
    let cur = rows.find((r) => r.pid === a.pid && r.code === 1);
    while (cur) { keep.add(cur.pid); const par = cur.parent; cur = rows.find((r) => r.pid === par && r.code === 1); }
    return keep;
  }
  function treeHTML(V, a, nodes, depth, path) {
    const ex = V.ui.sel['xp' + a.id] || {};
    return nodes.map((n) => {
      const p = n.p;
      const important = path.has(p.pid) || n.kids.some((k) => path.has(k.p.pid));
      if (!important && depth > 1 && !ex.all) return '';
      const sel = V.ui.sel['ev' + a.id] === p.uid;
      const flagged = a.evidence.includes(p.uid);
      const target = p.pid === a.pid;
      const open = ex[p.uid] !== false && (important || ex[p.uid]);
      return `<div class="ed-tnode" style="--dp:${depth}">
        <div class="ed-trow ${target ? 'target' : ''} ${sel ? 'sel' : ''}" data-dact="evsel" data-x="${esc(a.id + '|' + p.uid)}">
          <span class="ed-tline"></span>${ic('process', 'ed-tic')}
          <span class="ed-tmain"><b>${esc(p.image)}</b> <span class="ed-mut">${esc(p.pid)}</span> ${target ? h.chip('Processus de l’alerte', 'err') : ''}${flagged ? h.chip(ic('flag', 'sm') + ' Marqué', 'info') : ''}<small>${esc(p.detail)}${p.signer ? ' · Signé par ' + esc(p.signer) : ''}</small></span>
          <span class="ed-ttime">${fdt(p.time).split(' ').pop()}</span>
          <button type="button" class="ed-ib sm ${flagged ? 'on' : ''}" data-dact="flag" data-x="${esc(a.id + '|' + p.uid)}" title="${flagged ? 'Événement marqué' : 'Marquer l’événement'}" aria-label="Marquer l’événement ${esc(p.image)}">${ic('flag')}</button>
        </div>
        ${open ? n.evs.map((r) => { const f = a.evidence.includes(r.uid); const s = V.ui.sel['ev' + a.id] === r.uid; return `<div class="ed-trow ev ${s ? 'sel' : ''}" style="--dp:${depth + 1}" data-dact="evsel" data-x="${esc(a.id + '|' + r.uid)}"><span class="ed-tline"></span>${ic(evIcon(r.code), 'ed-tic')}<span class="ed-tmain">${esc(evType(r))} ${f ? h.chip(ic('flag', 'sm') + ' Marqué', 'info') : ''}<small>${esc(r.detail)} · ${esc(r.origin)} ${esc(r.code)}</small></span><span class="ed-ttime">${fdt(r.time).split(' ').pop()}</span><button type="button" class="ed-ib sm ${f ? 'on' : ''}" data-dact="flag" data-x="${esc(a.id + '|' + r.uid)}" title="Marquer l’événement" aria-label="Marquer l’événement ${esc(evType(r))}">${ic('flag')}</button></div>`; }).join('') : ''}
        ${open ? treeHTML(V, a, n.kids, depth + 1, path) : ''}
      </div>`;
    }).join('');
  }
  ACT.evsel = (V, x) => {
    const [id, uid] = x.split('|');
    V.ui.sel['ev' + id] = uid;
    V.observe('ligne', uid);
    V.render();
  };
  ACT.flag = (V, x) => {
    const [id, uid] = x.split('|');
    const a = V.L.alerts[id];
    if (a.evidence.includes(uid)) { V.toast('Déjà marqué', 'Cet événement fait déjà partie des preuves de l’incident.', 'info'); return; }
    V.run(() => PW.pin(V.L, id, uid), 'Événement marqué', `L’événement ${esc(uid)} est ajouté aux preuves de l’incident ${D[id].incident}.`);
  };
  ACT.treeall = (V, x) => { const k = 'xp' + x; V.ui.sel[k] = Object.assign({}, V.ui.sel[k], { all: !(V.ui.sel[k] || {}).all }); V.render(); };

  function evDetail(V, r) {
    const chain = PW.parentChain(V.L, r);
    return h.kv([
      ['Type d’événement', `${ic(evIcon(r.code), 'sm')} ${esc(evType(r))}`],
      ['Horodatage', fdt(r.time)], ['Reçu par le service', fdt(r.received)],
      ['Source', `${esc(r.origin)} · ID ${esc(r.code)}`],
      ['Processus', `<code>${esc(r.image)}</code> (PID ${esc(r.pid)}, parent ${esc(r.parent)})`],
      ['Détail', esc(r.detail)],
      r.signer && ['Signataire', esc(r.signer)], r.scriptSigner && ['Signataire du script', esc(r.scriptSigner)],
      r.ip && ['Adresse distante', `<code>${esc(r.ip)}:${esc(r.port)}</code>`],
      ['ID de rapport', `<code>${esc(r.uid)}</code>`],
    ]) + `<h4 class="ed-h4">Arborescence du processus</h4><ol class="ed-chain">${chain.map((c) => `<li><code>${esc(c.image)}</code> <span class="ed-mut">PID ${esc(c.pid)}</span> — ${esc(c.detail)}</li>`).join('')}</ol>`;
  }
  PW.console.evDetail = evDetail;

  function alertPage(V, a) {
    const { L } = V;
    const d = D[a.id];
    const rule = L.rules[a.rule];
    const rows = PW.trace(L, a);
    const path = onPath(rows, a);
    const selUid = V.ui.sel['ev' + a.id];
    const sel = rows.find((r) => r.uid === selUid);
    const ex = V.ui.sel['xp' + a.id] || {};
    const right = `${sel ? h.card('Détails de l’événement', evDetail(V, sel), { right: h.btn(a.evidence.includes(sel.uid) ? 'Marqué' : 'Marquer l’événement', 'flag', { x: a.id + '|' + sel.uid, icon: 'flag', dis: a.evidence.includes(sel.uid) }) }) : ''}
      ${h.card('Détails de l’alerte', h.kv([
        ['Gravité', h.sev(a.severity)], ['État', alertSt(a)], ['Catégorie', esc(ruleOf(a))],
        ['Techniques MITRE ATT&amp;CK', `<code>${esc(rule.technique)}</code> ${esc(mitreName[rule.technique] || '')}`],
        ['Source de détection', 'EDR'], ['Service source', 'Microsoft Defender for Endpoint'],
        ['Détecté par', `Règle de détection personnalisée ${h.link(esc(rule.id), 'regles/' + rule.id)}`],
        ['Incident', h.link(String(d.incident) + ' — ' + esc(d.incidentName), 'incidents/' + a.id)],
        ['Classification', cls(a)], ['Affecté à', owner(a)], ['Première activité', fdt(firstAct(L, a))],
      ]), { right: h.btn('Gérer l’alerte', 'manage', { x: a.id, icon: 'config', pri: true }) })}
      ${h.card('Description de l’alerte', `<p>${esc(rule.text)}</p><div class="ed-ctx">${ic('info', 'sm')}<span><b>Contexte Aurora :</b> ${esc(a.context)}</span></div>`)}
      ${h.card('Commentaires et historique', notesHTML(a))}`;
    return {
      title: esc(d.name), sub: `${esc(a.host)} · ${esc(a.user)} · ID ${esc(a.id)}`, icon: 'alert', wide: true,
      crumbs: [['Incidents et alertes'], ['Alertes', 'alertes'], [d.name]],
      right: `<div class="ed-hbadges">${h.sev(a.severity)}${alertSt(a)}</div>`,
      body: `${h.cmd([{ t: 'Gérer l’alerte', i: 'config', a: 'manage', x: a.id }, { t: 'Ouvrir la page de l’incident', i: 'incident', go: 'incidents/' + a.id }, { t: 'Ouvrir la page de l’appareil', i: 'device', go: 'appareils/' + a.host }, '|', { t: 'Ajuster l’alerte', i: 'filter', go: 'parametres/ajustement' }])}
      <div class="ed-alertl">
        <div>${h.card('Histoire de l’alerte', `<div class="ed-tree">${treeHTML(V, a, buildTree(rows), 0, path)}</div>`, { right: `<button type="button" class="ed-link" data-dact="treeall" data-x="${a.id}">${ex.all ? 'Réduire aux nœuds de l’alerte' : 'Développer tout'}</button>` })}
        <p class="ed-mut ed-hint">${ic('flag', 'sm')} Sélectionne un nœud pour afficher ses détails ; utilise « Marquer l’événement » pour le rattacher aux preuves de l’incident.</p></div>
        <div class="ed-alertr">${right}</div>
      </div>`,
    };
  }

  // ---------------------------------------------------------------- volet « Gérer l'alerte / l'incident »
  const VERDICTS = [['À vérifier', 'Non défini'], ['Incident', 'Vrai positif — Logiciel malveillant'], ['Activité autorisée', 'Informatif, activité attendue — Activité métier'], ['Faux positif', 'Faux positif — Logique de détection inexacte']];
  const MITRE = [['', 'Aucune'], ['T1059.001', 'T1059.001 · PowerShell'], ['T1547.001', 'T1547.001 · Clés Run / dossier Démarrage'], ['T1059.003', 'T1059.003 · Windows Command Shell'], ['Non établi', 'Non établi']];
  PANEL.manage = (V, id) => {
    const a = V.L.alerts[id];
    const f = V.ui.sel['mf' + id] || (V.ui.sel['mf' + id] = { owner: a.owner === 'Non attribuée' ? '' : a.owner, status: PW.statusToFr(a), verdict: a.classification, mapping: a.mapping, note: '' });
    const sel = (k, v, opts) => `<div class="ed-selw"><select class="ed-sel" data-dsel="mf" data-k="${k}" data-x="${id}">${opts.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${ic('chev', 'sm')}</div>`;
    return {
      title: 'Gérer l’alerte', sub: esc(D[id].name),
      body: `${h.banner('info', `Incident ${D[id].incident} · ticket <code>${esc(a.ticket)}</code>. Une classification exige un responsable et au moins un événement marqué ; la résolution exige un commentaire.`)}
        <div class="ed-form">
          <label class="ed-flabel">Affecter à</label>${sel('owner', f.owner, [['', 'Non attribué'], ...Object.keys(PW.people).map((k) => [k, PW.people[k]])])}
          <label class="ed-flabel">État</label>${sel('status', f.status, [['Nouveau', 'Nouveau'], ['En cours', 'En cours'], ['Résolu', 'Résolu']])}
          <label class="ed-flabel">Classification</label>${sel('verdict', f.verdict, VERDICTS)}
          <label class="ed-flabel">Balise de technique MITRE ATT&amp;CK</label>${sel('mapping', f.mapping, MITRE)}
          <label class="ed-flabel" for="ed-note-${id}">Commentaire</label><textarea id="ed-note-${id}" class="ed-inp ed-area" rows="4" data-dinp="mfnote" data-x="${id}" placeholder="Résume ce que tu as établi (12 à 480 caractères), ex. : Invitation.docm → powershell.exe (PID 4312) → 192.0.2.44:443.">${esc(f.note)}</textarea>
        </div>
        <h4 class="ed-h4">Commentaires et historique</h4>${notesHTML(a)}`,
      foot: `${h.btn('Enregistrer', 'mfsave', { x: id, pri: true })}${h.btn('Annuler', 'closepanel')}`,
    };
  };
  ACT.manage = (V, x) => { delete V.ui.sel['mf' + x]; V.open('manage', x); };
  ACT['sel:mf'] = (V, v, s) => { V.ui.sel['mf' + s.getAttribute('data-x')][s.getAttribute('data-k')] = v; };
  ACT['inp:mfnote'] = (V, v, i) => { V.ui.sel['mf' + i.getAttribute('data-x')].note = v; };
  ACT.mfsave = (V, id) => {
    const { L } = V;
    const a = L.alerts[id];
    const f = V.ui.sel['mf' + id];
    const done = [];
    const ok = V.run(() => {
      if (f.owner && f.owner !== a.owner) { PW.assign(L, id, f.owner); done.push('affectée à ' + PW.people[f.owner]); }
      const wantClass = f.verdict !== a.classification || (f.mapping && f.mapping !== a.mapping);
      if (wantClass && !(f.verdict === 'À vérifier' && a.classification === 'À vérifier')) {
        if (!f.mapping) throw new Error('Choisis la balise de technique MITRE ATT&CK qui étaye la classification.');
        PW.classify(L, id, f.verdict, f.mapping);
        done.push('classée « ' + PW.verdictToFr[f.verdict] + ' »');
      }
      if (f.note.trim()) { PW.comment(L, id, f.note); f.note = ''; done.push('commentaire ajouté'); }
      if (f.status === 'Résolu' && a.status !== 'Clôturée') { PW.close(L, id); done.push('résolue'); }
      if (f.status === 'En cours' && a.status === 'Nouvelle' && !done.length) throw new Error('Affecte l’alerte à un analyste pour la passer « En cours ».');
    });
    if (ok) {
      V.toast('Alerte mise à jour', done.length ? 'Alerte ' + done.join(', ') + '.' : 'Aucune modification.', done.length ? 'ok' : 'info');
      if (done.length) { V.ui.panel = null; delete V.ui.sel['mf' + id]; V.render(); }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* ===================================================================== pages : Appareils, page d'appareil, réponse en direct */
(function (G) {
  'use strict';
  const PW = G.EDR;
  const { PG, ACT, PANEL, DIALOG, ROUTE_URL, h, ic, esc, fdt, ago, ticketOf, ctlSt, sensorSt, evIcon, evType, hostFq, alertOfHost, tabOf, alertSt } = PW.console;
  const D = PW.defender;
  ROUTE_URL.appareils = (p) => (p[1] ? `machines/${hostFq(p[1])}/${p[2] || 'overview'}` : 'machines');
  ROUTE_URL.live = (p) => `live-response/${hostFq(p[1] || '')}`;

  const risk = (L, x) => { const a = alertOfHost(L, x.name); if (!a || a.status === 'Clôturée') return h.chip('Aucun', 'ok'); const s = PW.sevToFr(a.severity); return h.chip(s, s === 'Élevé' ? 'err' : s === 'Moyen' ? 'warn' : ''); };
  const expo = (L, x) => { const s = PW.score(PW.findings(L, x, 'Renforcé')); const r = s.rate || 0; return r >= 85 ? h.chip('Faible', 'ok') : r >= 50 ? h.chip('Moyen', 'warn') : h.chip('Élevé', 'err'); };

  // ---------------------------------------------------------------- inventaire
  PG.appareils = (V, p) => (p[1] && V.L.hosts[p[1]] ? devicePage(V, V.L.hosts[p[1]], p[2]) : inventory(V));
  function inventory(V) {
    const { L } = V;
    const list = PW.hosts.map((n) => L.hosts[n]);
    return {
      title: 'Inventaire des appareils', icon: 'device', wide: true, crumbs: [['Ressources'], ['Appareils']],
      body: `${h.cmd([{ t: 'Exporter', i: 'export' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, '|', { t: 'Personnaliser les colonnes', i: 'cols' }])}
        <div class="ed-filters">${h.pill('Plateforme', 'noop', 'win', [['win', 'Windows 11']])}${h.pill('Intégrité du capteur', 'noop', 'all', [['all', 'Toutes']])}</div>
        <p class="ed-count">${list.length} appareils · points de terminaison intégrés à Microsoft Defender for Endpoint</p>
        ${h.table({ cols: [
          { t: 'Nom', w: '18%', r: (x) => `<b>${esc(x.name)}</b><small class="ed-cell2">${esc(hostFq(x.name))}</small>` },
          { t: 'Domaine', r: () => 'aurora.local' },
          { t: 'Niveau de risque', r: (x) => risk(L, x) },
          { t: 'Niveau d’exposition', r: (x) => expo(L, x) },
          { t: 'Plateforme du système d’exploitation', r: () => 'Windows 11' },
          { t: 'Intégrité du capteur', r: (x) => sensorSt(L, x) },
          { t: 'Dernière vue', r: (x) => fdt(x.last, false) },
          { t: 'Groupe d’appareils', r: (x) => esc(x.ring) },
          { t: 'Balises', r: (x) => [x.isolated && h.chip('Isolé', 'err'), x.restricted && h.chip('Exécution restreinte', 'warn'), x.exclusions.length && h.chip(x.exclusions.length + ' exclusion(s)', 'warn')].filter(Boolean).join(' ') },
        ], rows: list, go: (x) => 'appareils/' + x.name })}`,
    };
  }

  // ---------------------------------------------------------------- page d'appareil
  function devicePage(V, x, tabArg) {
    const { L } = V;
    const obs = PW.observed(L, x);
    const a = alertOfHost(L, x.name);
    const pend = Object.keys(x.pending);
    const tab = tabArg && TABS.some(([k]) => k === tabArg) ? tabArg : tabOf(V, 'apercu');
    const banners = [
      !obs && h.banner('err', `<b>Communication altérée.</b> Le capteur n’a rien transmis depuis ${Math.round((L.now - x.last) / 60000)} min : la chronologie et la conformité ne reflètent plus l’état réel. Vérifie le service <code>Sense</code> sur le poste.`, h.btn('Resynchroniser le capteur', 'sensorfix', { x: x.name })),
      x.isolated && h.banner('warn', `<b>Appareil isolé du réseau.</b> Seule la communication avec le service Microsoft Defender for Endpoint est autorisée.${x.cleared ? ' La correction est validée : tu peux le libérer.' : ''}`),
      x.restricted && h.banner('warn', '<b>Exécution des applications restreinte.</b> Seuls les binaires signés par Microsoft peuvent démarrer.'),
      pend.length && h.banner('info', `<b>Redémarrage en attente</b> pour appliquer : ${pend.map((k) => esc(PW.policies[k].name)).join(', ')}.`, h.btn('Redémarrer maintenant', 'resp', { x: x.name + '|restart' })),
    ].filter(Boolean).join('');
    const cmd = h.cmd([
      { t: 'Gérer les balises', i: 'tag', a: 'noop' },
      '|',
      x.isolated ? { t: 'Libérer de l’isolement', i: 'release', a: 'resp', x: x.name + '|unisolate' } : { t: 'Isoler l’appareil', i: 'isolate', a: 'resp', x: x.name + '|isolate' },
      { t: x.restricted ? 'Supprimer la restriction d’applications' : 'Restreindre l’exécution des applications', i: 'restrict', a: 'resp', x: x.name + '|restrict' },
      { t: 'Lancer une analyse antivirus', i: 'scan', a: 'resp', x: x.name + '|scan' },
      { t: 'Collecter le package d’examen', i: 'package', a: 'resp', x: x.name + '|package' },
      { t: 'Lancer une session de réponse en direct', i: 'terminal', a: 'resp', x: x.name + '|live' },
      '|',
      { t: 'Redémarrer', i: 'power', a: 'resp', x: x.name + '|restart', dis: !pend.length, title: pend.length ? '' : 'Aucun changement en attente de redémarrage' },
    ]);
    const content = (TAB_RENDER[tab] || TAB_RENDER.apercu)(V, x, a);
    return {
      title: esc(x.name), sub: `${esc(hostFq(x.name))} · ${esc(x.role)} · ${esc(x.owner)}`, icon: 'device', wide: true,
      crumbs: [['Ressources'], ['Appareils', 'appareils'], [x.name]],
      right: `<div class="ed-hbadges">${risk(L, x)}${sensorSt(L, x)}${x.isolated ? h.chip('Isolé', 'err') : ''}</div>`,
      body: `${cmd}${banners}${h.tabs(TABS.map(([k, t]) => [k, typeof t === 'function' ? t(x) : t]), tab, 'devtab')}${content}`,
    };
  }
  const TABS = [
    ['apercu', 'Vue d’ensemble'],
    ['alertes', 'Incidents et alertes'],
    ['chrono', 'Chronologie'],
    ['recos', 'Recommandations de sécurité'],
    ['base', 'Conformité aux bases de référence'],
    ['asr', 'Contrôle des applications'],
    ['config', (x) => `Configuration de sécurité${x.exclusions.length ? ` (${x.exclusions.length})` : ''}`],
  ];
  ACT.devtab = (V, x) => { const p = V.route().split('/'); V.ui.tab['appareils/' + p[1]] = x; if (p[2]) V.go('appareils/' + p[1]); else V.render(); };

  const TAB_RENDER = {};
  TAB_RENDER.apercu = (V, x, a) => {
    const { L } = V;
    const ds = PW.deviceStatus(L, x);
    const sc = PW.score(PW.findings(L, x, 'Socle'));
    return `<div class="ed-grid3">
      ${h.card('Détails de l’appareil', h.kv([['Domaine', 'aurora.local'], ['Système d’exploitation', esc(x.os.version) + ' 24H2'], ['Adresse IP', `<code>${esc(x.ip)}</code>`], ['Groupe d’appareils', esc(x.ring)], ['Utilisateur principal', esc(x.owner)], ['Rôle', esc(x.role)], ['État d’intégration', 'Intégré'], ['Première vue', '3 sept. 2026']]))}
      ${h.card('État de l’appareil', h.kv([['Intégrité du capteur', sensorSt(L, x)], ['Dernière vue', `${fdt(x.last)} (${ago(L, x.last)})`], ['Niveau de risque', risk(L, x)], ['Niveau d’exposition', expo(L, x)], ['Isolement', x.isolated ? h.chip('Isolé', 'err') : 'Non isolé'], ['Exécution des applications', x.restricted ? h.chip('Restreinte', 'warn') : 'Non restreinte']]))}
      ${h.card('Antivirus Microsoft Defender', h.kv([['Mode', 'Actif'], ['Protection en temps réel', ds.RealTimeProtectionEnabled ? h.st('ok', 'Activée') : h.st('err', 'Désactivée')], ['Protection contre la falsification', ds.IsTamperProtected ? h.st('ok', 'Activée') : h.st('err', 'Désactivée')], ['Version des renseignements de sécurité', ds.AntivirusSignatureVersion], ['Âge des renseignements', ds.AntivirusSignatureAge ? h.st('err', ds.AntivirusSignatureAge + ' jour(s)') : h.st('ok', 'À jour')], ['Exclusions', x.exclusions.length ? h.st('warn', x.exclusions.length + ' chemin(s)') : h.st('ok', 'Aucune')]]))}
    </div>
    <div class="ed-grid2">
      ${h.card('Alertes actives', a && a.status !== 'Clôturée' ? `<button type="button" class="ed-alertrow" data-dgo="alertes/${a.id}">${h.sev(a.severity)}<b>${esc(D[a.id].name)}</b><small>${alertSt(a)} · incident ${D[a.id].incident}</small></button>` : '<p class="ed-mut">Aucune alerte active sur cet appareil.</p>')}
      ${h.card('Conformité (base de référence Socle)', `<div class="ed-donut" style="--v:${sc.rate || 0}"><b>${sc.rate || 0} %</b><span>${sc.pass}/${sc.total} configurations conformes</span></div>`, { right: h.link('Détails', 'appareils/' + x.name + '/base') })}
    </div>`;
  };
  TAB_RENDER.alertes = (V, x) => {
    const list = Object.values(V.L.alerts).filter((a) => a.host === x.name);
    return h.table({ cols: [
      { t: 'Nom de l’alerte', r: (a) => `<b>${esc(D[a.id].name)}</b>` }, { t: 'Incident', r: (a) => String(D[a.id].incident) },
      { t: 'Gravité', r: (a) => h.sev(a.severity) }, { t: 'État', r: alertSt }, { t: 'Classification', r: (a) => (a.classification === 'À vérifier' ? '<span class="ed-mut">Non défini</span>' : esc(PW.verdictToFr[a.classification])) },
    ], rows: list, go: (a) => 'alertes/' + a.id, empty: 'Aucune alerte n’a été déclenchée sur cet appareil.' });
  };
  TAB_RENDER.chrono = (V, x) => {
    const { L } = V;
    const f = V.ui.f['tl' + x.name] || 'tous';
    const a = alertOfHost(L, x.name);
    const rows = L.timeline.filter((r) => r.name === x.name).filter((r) => f === 'tous' || (f === 'proc' ? r.code === 1 || r.code === 4688 : f === 'net' ? r.code === 3 || r.code === 22 : f === 'reg' ? r.code === 13 : f === 'av' ? r.code === 1122 : f === 'flag' ? a && a.evidence.includes(r.uid) : true)).sort((p, q) => q.time - p.time);
    const selUid = V.ui.sel['tl' + x.name];
    const sel = rows.find((r) => r.uid === selUid);
    return `<div class="ed-filters">${h.pill('Type d’événement', 'tlf:' + x.name, f, [['tous', 'Tous'], ['proc', 'Processus'], ['net', 'Réseau'], ['reg', 'Registre'], ['av', 'Protection antivirus / ASR'], ['flag', 'Événements marqués']])}<span class="ed-mut">${rows.length} événement(s) · ${PW.observed(L, x) ? 'données à jour' : 'flux interrompu, données anciennes'}</span></div>
      <div class="ed-split">${h.table({ cols: [
        { t: 'Horodatage', w: '120px', r: (r) => fdt(r.time) },
        { t: 'Événement', r: (r) => `${ic(evIcon(r.code), 'sm')} <b>${esc(evType(r))}</b><small class="ed-cell2">${esc(r.image)} · ${esc(r.detail)}</small>` },
        { t: 'Source', r: (r) => `${esc(r.origin)} · ${esc(r.code)}` },
        { t: 'PID', r: (r) => esc(r.pid) },
        { t: '', w: '44px', r: (r) => { const can = a && PW.trace(L, a).some((y) => y.uid === r.uid) && a.status !== 'Clôturée'; const on = a && a.evidence.includes(r.uid); return can ? `<button type="button" class="ed-ib sm ${on ? 'on' : ''}" data-dact="flag" data-x="${esc(a.id + '|' + r.uid)}" title="${on ? 'Événement marqué' : 'Marquer l’événement'}" aria-label="Marquer l’événement">${ic('flag')}</button>` : ''; } },
      ], rows: rows.map((r) => Object.assign({ _x: x.name + '|' + r.uid, _cls: r.uid === selUid ? 'sel' : '' }, r)), act: 'tlsel', empty: 'Aucun événement pour ce filtre.' })}
      ${sel ? `<div class="ed-splitr">${h.card('Détails de l’événement', PW.console.evDetail(V, sel))}</div>` : ''}</div>`;
  };
  ACT.tlsel = (V, x) => { const [n, uid] = x.split('|'); V.ui.sel['tl' + n] = uid; V.observe('ligne', uid); V.render(); };
  PW.hosts.forEach((n) => { ACT['sel:tlf:' + n] = (V, v) => { V.ui.f['tl' + n] = v; V.render(); }; });

  // Recommandations de sécurité de l'appareil : écarts du profil Renforcé
  TAB_RENDER.recos = (V, x) => {
    const { L } = V;
    const obs = PW.observed(L, x);
    const rows = PW.findings(L, x, 'Renforcé').filter((r) => r.status !== 'Conforme' && (obs || r.id === 'sensor'));
    return `${obs ? '' : h.banner('warn', 'L’appareil ne transmet plus de télémétrie : seules les recommandations qui ne dépendent pas de ses données sont affichées. Les autres réapparaîtront dès que le capteur communiquera de nouveau.')}${h.banner('info', '« Corriger » applique la valeur cible approuvée via la gestion des paramètres de sécurité de Defender for Endpoint ; les stratégies applicatives passent par la recette de l’onglet Contrôle des applications.')}
    ${h.table({ cols: [
      { t: 'Recommandation de sécurité', r: (r) => `<b>${esc(recoName(r))}</b><small class="ed-cell2">${esc(r.family)} · ${esc(r.source || '')}</small>` },
      { t: 'Valeur actuelle', r: (r) => esc(r.value) + (r.pending ? ` <small class="ed-mut">→ ${esc(r.pending)} au redémarrage</small>` : '') },
      { t: 'Cible', r: (r) => esc(r.target) },
      { t: 'État', r: (r) => ctlSt(r.status) },
      { t: 'Action', r: (r) => recoAction(L, x, r) },
    ], rows, empty: 'Aucune recommandation : la configuration de l’appareil est conforme au profil Renforcé.' })}`;
  };
  const recoName = (r) => ({ sensor: 'Rétablir la communication du capteur EDR', av: 'Activer la protection en temps réel', cloud: 'Activer la protection fournie par le cloud', signatures: 'Mettre à jour les renseignements de sécurité', tamper: 'Activer la protection contre la falsification', sysmon: 'Déployer la configuration Sysmon ciblée', forward: 'Transférer les journaux vers le collecteur central', audit: 'Auditer la création de processus (4688)', asr: 'Bloquer la création de processus enfants par les applications Office', applocker: 'Appliquer la stratégie AppLocker des exécutables', wdac: 'Appliquer la stratégie App Control for Business', guard: 'Activer Credential Guard', lsa: 'Activer la protection LSA (RunAsPPL)', escrow: 'Sauvegarder la clé de récupération BitLocker', bitlocker: 'Reprendre la protection BitLocker du volume système', firewall: 'Activer le pare-feu Windows sur tous les profils', smb: 'Exiger la signature SMB côté client', screen: 'Verrouiller la session après 10 minutes d’inactivité', updates: 'Installer les mises à jour de sécurité', recovery: 'Valider l’exercice de restauration', paths: 'Supprimer les exclusions antivirus trop larges' })[r.id] || r.name;
  PW.console.recoName = recoName;
  function recoAction(L, x, r) {
    if (r.id === 'paths') return h.link('Gérer les exclusions', 'appareils/' + x.name + '/config');
    if (r.pending) return '<span class="ed-mut">Redémarrage requis</span>';
    if (PW.modes.includes(r.id)) return h.link('Recette', 'appareils/' + x.name + '/asr');
    const blk = PW.ready(L, x, r.id);
    return `${h.btn('Corriger', 'fix', { x: x.name + '|' + r.id, title: blk || 'Appliquer la valeur cible' })} ${h.alink('Détails', 'policy', r.id)}`;
  }
  ACT.fix = (V, x) => { const [n, k] = x.split('|'); const p = PW.policies[k]; V.run(() => PW.set(V.L, PW.machine(V.L, n), k, p.target), 'Correction appliquée', `${esc(recoName({ id: k, name: p.name }))} sur ${esc(n)}${PW.reboot.includes(k) ? ' — effective au prochain redémarrage' : ''}.`); };
  ACT.sensorfix = (V, n) => V.run(() => PW.set(V.L, PW.machine(V.L, n), 'sensor', 'Actif'), 'Capteur resynchronisé', `Le service Sense de ${esc(n)} transmet de nouveau sa télémétrie.`);

  // Conformité aux bases de référence (Socle / Renforcé) + mesure datée
  TAB_RENDER.base = (V, x) => {
    const { L } = V;
    const prof = V.ui.base.profile;
    const fam = V.ui.base.family;
    const rows = PW.findings(L, x, prof);
    const sc = PW.score(rows);
    const fams = ['Toutes', ...new Set(rows.map((r) => r.family))];
    const last = L.reports.find((r) => r.host === x.name && r.profile === prof);
    return `<div class="ed-filters">${h.pill('Profil', 'bprof', prof, [['Socle', 'Aurora · Socle (CIS L1 + ANSSI)'], ['Renforcé', 'Aurora · Renforcé (CIS L2)']])}${h.pill('Catégorie', 'bfam', fam, fams.map((f) => [f, f]))}${h.btn('Lancer l’évaluation', 'measure', { x: x.name, icon: 'play', pri: true })}</div>
      <div class="ed-kpis"><div><span>Conformité</span><b>${sc.rate || 0} %</b></div><div><span>Configurations conformes</span><b>${sc.pass}/${sc.total}</b></div><div><span>Non conformes</span><b>${sc.fail}</b></div><div><span>En attente / inconnues</span><b>${sc.waiting} / ${sc.unknown}</b></div><div><span>Dernière évaluation</span><b class="sm">${last ? `${esc(last.id)} · ${last.rate} %` : 'Jamais'}</b></div></div>
      ${h.table({ cols: [
        { t: 'Configuration', r: (r) => `<b>${esc(r.name)}</b><small class="ed-cell2"><code>${esc(r.id)}</code> · ${esc(r.source || '')}</small>` },
        { t: 'Catégorie', r: (r) => esc(r.family) },
        { t: 'Valeur actuelle', r: (r) => esc(r.value) },
        { t: 'Valeur attendue', r: (r) => esc(r.target) },
        { t: 'État', r: (r) => ctlSt(r.status) },
        { t: '', r: (r) => (r.id === 'paths' ? '' : h.alink('Détails', 'policy', r.id)) },
      ], rows: rows.filter((r) => fam === 'Toutes' || r.family === fam) })}`;
  };
  ACT['sel:bprof'] = (V, v) => { V.ui.base.profile = v; V.render(); };
  ACT['sel:bfam'] = (V, v) => { V.ui.base.family = v; V.render(); };
  ACT.measure = (V, n) => {
    let rep;
    if (V.run(() => { rep = PW.audit(V.L, PW.machine(V.L, n), V.ui.base.profile); })) V.toast('Évaluation enregistrée', `Mesure ${esc(rep.id)} (${esc(rep.profile)}) : ${rep.pass}/${rep.total} conformes (${rep.rate} %).`, rep.pass === rep.total ? 'ok' : 'info');
  };

  // Contrôle des applications : recette Audit → correction → blocage (ASR, AppLocker, WDAC)
  TAB_RENDER.asr = (V, x) => `<p class="ed-lead">Chaque stratégie passe d’abord en <b>mode audit</b> : la recette rejoue les usages métier et lit les événements d’audit (Defender 1122, AppLocker 8003, Code Integrity 3076). On ne passe en blocage qu’après une recette sans conflit.</p>
    <div class="ed-grid3">${PW.modes.map((k) => {
      const p = PW.policies[k];
      const t = x.tests[k];
      const mode = x.settings[k];
      return h.card(esc(p.name), `${h.kv([['Mode', mode === p.target ? h.st('ok', mode) : mode === 'Audit' ? h.st('warn', 'Audit') : h.st('off', mode)], ['Dernière recette', t ? (t.ok ? h.st('ok', 'Réussie') : h.st('err', 'Conflit')) : '<span class="ed-mut">Aucune</span>'], ['Résultat', t ? esc(t.reason) : '—'], ['Groupe d’appareils', esc(x.ring)]])}
        <div class="ed-btnrow">${h.btn('Tester en mode audit', 'apptest', { x: x.name + '|' + k, dis: mode !== 'Audit' })}${h.btn('Corriger le conflit', 'apprepair', { x: x.name + '|' + k, dis: !(t && t.ok === false) })}${h.btn(k === 'asr' ? 'Passer en mode bloc' : 'Appliquer', 'appset', { x: x.name + '|' + k, pri: true, dis: !(t && t.ok) || mode === p.target })}</div>`, { right: h.alink('Détails', 'policy', k) });
    }).join('')}</div>`;
  ACT.apptest = (V, x) => { const [n, k] = x.split('|'); let r; if (V.run(() => { r = PW.test(V.L, PW.machine(V.L, n), k); })) V.toast(r.ok ? 'Recette réussie' : 'Conflit détecté', esc(r.reason), r.ok ? 'ok' : 'err'); };
  ACT.apprepair = (V, x) => { const [n, k] = x.split('|'); V.run(() => PW.repair(V.L, PW.machine(V.L, n), k), 'Correction déployée', 'Relance la recette : la correction efface l’ancien résultat.'); };
  ACT.appset = (V, x) => { const [n, k] = x.split('|'); V.run(() => PW.set(V.L, PW.machine(V.L, n), k, PW.policies[k].target), 'Stratégie appliquée', `${esc(PW.policies[k].name)} → ${esc(PW.policies[k].target)} sur ${esc(n)}.`); };

  // Configuration de sécurité : antivirus, exclusions, BitLocker, Device Guard, historique
  TAB_RENDER.config = (V, x) => {
    const { L } = V;
    const ds = PW.deviceStatus(L, x);
    const pref = PW.preference(x);
    const vol = PW.volume(x);
    const dg = PW.guard(x);
    const asr = { 0: 'Désactivé (0)', 1: 'Bloquer (1)', 2: 'Audit (2)' }[pref.AttackSurfaceReductionRules_Actions[0]] || '—';
    return `${h.card('Exclusions de l’antivirus Microsoft Defender', x.exclusions.length ? h.table({ cols: [
        { t: 'Chemin exclu', r: (e) => `<code>${esc(e.path)}</code>` }, { t: 'Origine', r: (e) => esc(e.origin) }, { t: 'Risque', r: (e) => esc(e.risk) },
        { t: '', r: (e) => h.btn('Supprimer', 'exrm', { x: x.name + '|' + e.path, icon: 'trash' }) },
      ], rows: x.exclusions }) : h.banner('ok', 'Aucune exclusion de chemin : l’antivirus analyse tout le disque.'), { right: '<span class="ed-mut">Get-MpPreference · ExclusionPath</span>' })}
      <div class="ed-grid2">
      ${h.card('Antivirus et réduction de la surface d’attaque', h.kv([['AntivirusEnabled', String(ds.AntivirusEnabled)], ['RealTimeProtectionEnabled', String(ds.RealTimeProtectionEnabled)], ['IsTamperProtected', String(ds.IsTamperProtected)], ['AntivirusSignatureAge', String(ds.AntivirusSignatureAge)], ['MAPSReporting', pref.MAPSReporting === 2 ? 'Avancé (2)' : 'Désactivé (0)'], ['ASR ' + PW.office.slice(0, 8) + '…', asr]]))}
      ${h.card('Chiffrement et protection des identifiants', h.kv([['Volume', `C: · ${esc(vol.EncryptionMethod)} · ${vol.EncryptionPercentage} %`], ['ProtectionStatus', vol.ProtectionStatus === 'On' ? h.st('ok', 'On') : h.st('err', 'Off')], ['Clé de récupération sauvegardée', x.settings.escrow === 'Vérifié' ? h.st('ok', 'Microsoft Entra ID') : h.st('err', 'Non sauvegardée')], ['SecurityServicesRunning', `<code>{${dg.SecurityServicesRunning.join(', ')}}</code> ${dg.SecurityServicesRunning.includes(1) ? '(Credential Guard actif)' : ''}`], ['Protection LSA (RunAsPPL)', x.settings.lsa === 'Actif' ? h.st('ok', 'Activée') : x.pending.lsa ? h.st('warn', 'Au redémarrage') : h.st('err', 'Désactivée')]]))}
      </div>
      ${h.card(`Historique de configuration (${x.history.length})`, x.history.length ? h.table({ cols: [{ t: 'Date', r: (y) => fdt(y.time) }, { t: 'Paramètre', r: (y) => `${esc(PW.policies[y.key] ? PW.policies[y.key].name : y.key)}` }, { t: 'Nouvelle valeur', r: (y) => esc(y.value) }, { t: 'Application', r: (y) => (y.pending ? h.chip('Au redémarrage', 'warn') : h.chip('Immédiate', 'ok')) }], rows: x.history }) : '<p class="ed-mut">Aucun changement de configuration dans cette session.</p>')}`;
  };
  ACT.exrm = (V, x) => { const i = x.indexOf('|'); const n = x.slice(0, i), path = x.slice(i + 1); V.run(() => PW.removePath(V.L, PW.machine(V.L, n), path), 'Exclusion supprimée', `<code>${esc(path)}</code> n’est plus exclu de l’analyse sur ${esc(n)}.`); };

  // ---------------------------------------------------------------- actions de réponse (boîtes de dialogue)
  const RESP = {
    isolate: { t: 'Isoler l’appareil', d: 'L’appareil sera déconnecté du réseau. Seule sa connexion au service Microsoft Defender for Endpoint est conservée, pour poursuivre l’investigation.', ok: 'Confirmer' },
    unisolate: { t: 'Libérer de l’isolement', d: 'L’appareil retrouvera sa connectivité réseau complète. Vérifie que la correction a été validée.', ok: 'Confirmer' },
    restrict: { t: 'Restreindre l’exécution des applications', d: 'Seuls les fichiers signés par un certificat émis par Microsoft pourront s’exécuter.', ok: 'Confirmer' },
    unrestrict: { t: 'Supprimer la restriction d’applications', d: 'Toutes les applications autorisées par les stratégies du poste pourront de nouveau s’exécuter.', ok: 'Confirmer' },
    scan: { t: 'Lancer une analyse antivirus', d: 'Une analyse Microsoft Defender Antivirus est lancée sur l’appareil. Une analyse complète sans menace active valide la correction d’un appareil isolé.', ok: 'Confirmer' },
    package: { t: 'Collecter le package d’examen', d: 'Le package contient les clés d’exécution automatique, les programmes installés, les connexions réseau, les processus, les tâches planifiées et les journaux d’événements. Il est collecté par le canal de réponse.', ok: 'Confirmer' },
    restart: { t: 'Redémarrer l’appareil', d: 'Redémarrage dans la fenêtre de maintenance pour appliquer les paramètres en attente.', ok: 'Redémarrer' },
  };
  ACT.resp = (V, x) => {
    const [n, k] = x.split('|');
    const dev = V.L.hosts[n];
    if (k === 'live') { V.ui.dialog = { kind: 'live', n }; V.render(); return; }
    const kind = k === 'restrict' && dev.restricted ? 'unrestrict' : k;
    V.ui.dialog = { kind: 'resp', n, k: kind, comment: '', type: kind === 'scan' ? 'Full' : 'Full' };
    V.render();
  };
  DIALOG.resp = (V, d) => {
    const r = RESP[d.k];
    const a = alertOfHost(V.L, d.n);
    return {
      title: `${r.t} · ${esc(d.n)}`,
      body: `<p>${r.d}</p>
        ${d.k === 'isolate' ? `<div class="ed-rads" role="radiogroup" aria-label="Type d'isolement">${[['Full', 'Isolement complet'], ['Selective', 'Isolement sélectif (Outlook, Teams et Skype restent connectés)']].map(([v, t]) => `<label class="ed-rad"><input type="radio" name="isot" data-dsel="dtype" value="${v}" ${d.type === v ? 'checked' : ''}><span class="ed-dot"></span><span>${t}</span></label>`).join('')}</div>` : ''}
        ${d.k === 'scan' ? `<div class="ed-rads" role="radiogroup" aria-label="Type d'analyse">${[['Quick', 'Analyse rapide'], ['Full', 'Analyse complète']].map(([v, t]) => `<label class="ed-rad"><input type="radio" name="scant" data-dsel="dtype" value="${v}" ${d.type === v ? 'checked' : ''}><span class="ed-dot"></span><span>${t}</span></label>`).join('')}</div>` : ''}
        ${d.k !== 'restart' ? `<label class="ed-flabel" for="ed-dcom">Commentaire <span class="ed-req">*</span></label><textarea id="ed-dcom" class="ed-inp ed-area" rows="3" data-dinp="dcom" placeholder="${a ? 'Référence du ticket, ex. : ' + esc(a.ticket) + ' — motif de l’action' : 'Motif de l’action'}">${esc(d.comment)}</textarea><p class="ed-fhelp">Le commentaire est enregistré dans le Centre de notifications. Indique la référence du ticket qui autorise l’action.</p>` : ''}`,
      foot: `${h.btn(r.ok, 'respok', { pri: true })}${h.btn('Annuler', 'closedlg')}`,
    };
  };
  ACT['sel:dtype'] = (V, v) => { V.ui.dialog.type = v; };
  ACT['inp:dcom'] = (V, v) => { V.ui.dialog.comment = v; };
  ACT.respok = (V) => {
    const d = V.ui.dialog;
    const { L } = V;
    const dev = PW.machine(L, d.n);
    const t = ticketOf(d.comment);
    if (d.k !== 'restart' && d.comment.trim().length < 3) { V.toast('Commentaire obligatoire', 'Saisis le motif de l’action et la référence du ticket.', 'err'); return; }
    const msg = { isolate: 'Isolement de l’appareil demandé', unisolate: 'Libération de l’isolement demandée', restrict: 'Restriction de l’exécution demandée', unrestrict: 'Restriction supprimée', scan: 'Analyse antivirus lancée', package: 'Package d’examen collecté', restart: 'Redémarrage effectué' }[d.k];
    let res;
    const ok = V.run(() => {
      if (d.k === 'isolate') PW.respond(L, dev, 'Isoler', t);
      else if (d.k === 'unisolate') PW.respond(L, dev, 'Reconnecter', t);
      else if (d.k === 'restrict') PW.restrictApps(L, dev, true, d.comment);
      else if (d.k === 'unrestrict') PW.restrictApps(L, dev, false, d.comment);
      else if (d.k === 'scan') res = PW.scan(L, dev, d.type === 'Full' ? 'Complète' : 'Rapide', d.type === 'Full' ? t : '');
      else if (d.k === 'package') PW.investigationPackage(L, dev, t);
      else if (d.k === 'restart') PW.restart(L, dev);
    });
    if (ok) {
      V.ui.dialog = null;
      V.toast(msg, d.k === 'scan' ? (res === 'validation' ? 'Analyse complète terminée sans menace active : correction validée.' : 'Analyse terminée : aucune menace active.') : `${esc(d.n)} · ${esc(d.comment || 'fenêtre de maintenance')}`, 'ok');
      V.render();
    }
  };

  // ---------------------------------------------------------------- session de réponse en direct
  DIALOG.live = (V, d) => ({
    title: 'Lancer une session de réponse en direct',
    body: `<p>Une session ouvre un accès distant à l’interpréteur de commandes de <b>${esc(d.n)}</b>. Toutes les commandes sont journalisées dans le Centre de notifications.</p><label class="ed-flabel" for="ed-lcom">Référence du ticket <span class="ed-req">*</span></label><input id="ed-lcom" class="ed-inp" data-dinp="dcom" value="${esc(d.comment || '')}" placeholder="ex. : ${esc((alertOfHost(V.L, d.n) || {}).ticket || 'INC-000')}">`,
    foot: `${h.btn('Lancer la session', 'liveok', { pri: true })}${h.btn('Annuler', 'closedlg')}`,
  });
  ACT.liveok = (V) => {
    const d = V.ui.dialog;
    const t = ticketOf(d.comment);
    if (V.run(() => PW.respond(V.L, PW.machine(V.L, d.n), 'Ouvrir', t))) {
      V.ui.dialog = null;
      V.ui.live[d.n] = { ticket: t, lines: [`Connexion à ${hostFq(d.n)}…`, 'Session établie. Tape « help » pour la liste des commandes.'], inp: '' };
      V.go('live/' + d.n);
    }
  };
  PG.live = (V, p) => {
    const { L } = V;
    const x = L.hosts[p[1]];
    if (!x) return PG.appareils(V, ['appareils']);
    const s = V.ui.live[x.name] || (V.ui.live[x.name] = { ticket: (alertOfHost(L, x.name) || {}).ticket || '', lines: [], inp: '' });
    const body = `${h.cmd([{ t: 'Déconnecter la session', i: 'x', a: 'livebye', x: x.name, dis: !x.session }, '|', { t: 'Charger un fichier dans la bibliothèque', i: 'export', dis: true }, { t: 'Ouvrir la page de l’appareil', i: 'device', go: 'appareils/' + x.name }])}
      <div class="ed-livehead">${h.kv([['Appareil', esc(hostFq(x.name))], ['État de la session', x.session ? h.st('ok', 'Connecté') : h.st('off', 'Déconnecté')], ['Ticket', `<code>${esc(s.ticket)}</code>`], ['Package collecté', x.capture ? `<code>${esc(x.capture.ref)}</code> · ${x.capture.items.length} éléments` : 'Aucun']])}</div>
      <div class="ed-live" role="log" aria-live="polite"><pre>${s.lines.map(esc).join('\n')}</pre>${x.session ? `<div class="ed-liveinp"><span>C:\\&gt;</span><input type="text" data-dinp="livecmd" data-denter="liverun" data-x="${esc(x.name)}" value="${esc(s.inp)}" aria-label="Commande de réponse en direct" autocomplete="off" spellcheck="false"></div>` : ''}</div>
      <p class="ed-mut">Commandes : <code>help</code>, <code>processes</code>, <code>connections</code>, <code>persistence</code>, <code>getfile &lt;chemin&gt;</code>, <code>collect</code>, <code>exit</code>.</p>`;
    return { title: 'Session de réponse en direct', sub: esc(x.name), icon: 'terminal', wide: true, crumbs: [['Ressources'], ['Appareils', 'appareils'], [x.name, 'appareils/' + x.name], ['Réponse en direct']], body };
  };
  ACT['inp:livecmd'] = (V, v, i) => { V.ui.live[i.getAttribute('data-x')].inp = v; };
  ACT.liverun = (V, v, i) => {
    const n = i.getAttribute('data-x');
    const { L } = V;
    const x = L.hosts[n];
    const s = V.ui.live[n];
    const cmd = String(v || '').trim();
    s.inp = '';
    s.lines.push('C:\\> ' + cmd);
    const [verb] = cmd.split(/\s+/);
    const a = alertOfHost(L, n);
    const out = (l) => s.lines.push(...[].concat(l));
    try {
      switch ((verb || '').toLowerCase()) {
        case '': break;
        case 'help': out(['analyze, connections, dir, fileinfo, getfile, help, library, persistence, processes, putfile, registry, remediate, run, scheduledtasks, services, collect, exit']); break;
        case 'processes': out(['   PID  PPID  Name']); PW.processes(L, x).forEach((pr) => out(`${String(pr.Id).padStart(6)} ${String(pr.ParentId).padStart(5)}  ${pr.ProcessName}.exe`)); break;
        case 'connections': out(['Proto  Local                 Remote               State        PID']); L.timeline.filter((r) => r.name === n && r.code === 3).forEach((r) => out(`TCP    ${x.ip}:5${String(r.pid).slice(-4)}    ${(r.ip + ':' + r.port).padEnd(20)} ${/refus/.test(r.detail) ? 'SYN_SENT   ' : 'ESTABLISHED'}  ${r.pid}`)); break;
        case 'persistence': { const rr = L.timeline.filter((r) => r.name === n && r.code === 13); out(rr.length ? rr.map((r) => `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run  ${r.detail}`) : ['No persistence entries found.']); break; }
        case 'getfile': case 'collect':
          PW.respond(L, x, 'Collecter', s.ticket);
          out([verb.toLowerCase() === 'getfile' ? `Downloading ${cmd.split(/\s+/).slice(1).join(' ') || 'file'}… done.` : 'Collecting investigation data…', `Package ${x.capture.ref} : ${x.capture.items.length} éléments figés sous ${s.ticket}.`]);
          if (a) V.toast('Traces collectées', `Package ${esc(x.capture.ref)} rattaché au ticket ${esc(s.ticket)}.`, 'ok');
          break;
        case 'exit': PW.respond(L, x, 'Fermer', s.ticket); out('Session closed.'); break;
        default: out(`'${verb}' is not recognized as a live response command. Type 'help' for the list of commands.`);
      }
    } catch (e) { out('Error: ' + e.message); }
    if (V.ctx.changed) V.ctx.changed();
    V.render();
  };
  ACT.livebye = (V, n) => { const s = V.ui.live[n]; if (V.run(() => PW.respond(V.L, PW.machine(V.L, n), 'Fermer', s.ticket), 'Session fermée', 'La session de réponse en direct est déconnectée.')) s.lines.push('Session closed.'); V.render(); };
})(typeof window !== 'undefined' ? window : globalThis);

/* ===================================================================== pages : Repérage, Règles, Centre de notifications, Vulnérabilités, Stratégies, Paramètres */
(function (G) {
  'use strict';
  const PW = G.EDR;
  const { PG, ACT, PANEL, DIALOG, ROUTE_URL, h, ic, esc, fdt, ctlSt, hostFq, tabOf, recoName } = PW.console;
  ROUTE_URL.reperage = 'v2/advanced-hunting';
  ROUTE_URL.regles = (p) => (p[1] ? `custom_detection/${p[1]}` : 'custom_detection');
  ROUTE_URL.actions = 'action-center/history';
  ROUTE_URL.tvm = 'tvm_dashboard';
  ROUTE_URL.recos = 'security-recommendations';
  ROUTE_URL.baselines = 'baseline-assessment/profiles';
  ROUTE_URL.strategies = 'policy-inventory';
  ROUTE_URL.parametres = (p) => (p[1] === 'ajustement' ? 'alert-tuning' : 'preferences2/integration');

  // ---------------------------------------------------------------- Repérage avancé
  const PRESETS = [
    ['PowerShell lancé par Office', 'DeviceProcessEvents\n| where FileName =~ "powershell.exe" and InitiatingProcessFileName in~ ("WINWORD.EXE", "EXCEL.EXE")\n| project Timestamp, DeviceName, FileName, ProcessId, InitiatingProcessFileName, ProcessCommandLine'],
    ['Connexions vers 192.0.2.44', 'DeviceNetworkEvents\n| where RemoteIP == "192.0.2.44"\n| project Timestamp, DeviceName, ActionType, RemoteIP, RemotePort, InitiatingProcessFileName, InitiatingProcessId'],
    ['Clés d’exécution automatique', 'DeviceRegistryEvents\n| where RegistryKey has "CurrentVersion\\\\Run"\n| project Timestamp, DeviceName, RegistryValueName, RegistryValueData, InitiatingProcessFileName'],
    ['Audits ASR (enfants Office)', 'DeviceEvents\n| where ActionType == "AsrOfficeChildProcessAudited"\n| project Timestamp, DeviceName, FileName, InitiatingProcessFileName'],
    ['Processus d’un appareil', 'DeviceProcessEvents\n| where DeviceName =~ "com-th01.aurora.local"\n| order by Timestamp desc\n| take 20'],
  ];
  PG.reperage = (V) => {
    const { L } = V;
    const H = V.ui.hunt;
    if (!H.q) H.q = PRESETS[0][1];
    const res = H.res;
    const sel = res && res.rows.find((r) => r._uid === H.sel);
    const row = sel && L.timeline.find((r) => r.uid === sel._uid);
    const a = row && Object.values(L.alerts).find((x) => x.host === row.name && x.status !== 'Clôturée' && PW.trace(L, x).some((y) => y.uid === row.uid));
    const schema = Object.entries(PW.huntTables).map(([t, cols]) => `<details class="ed-schema"><summary>${ic('list', 'sm')} ${t}</summary><ul>${cols.map((c) => `<li><code>${c}</code></li>`).join('')}</ul></details>`).join('');
    const body = `<div class="ed-hunt">
      <aside class="ed-huntl">${h.tabs([['schema', 'Schéma'], ['requetes', 'Requêtes']], H.left || 'requetes', 'huntleft')}
        ${(H.left || 'requetes') === 'schema' ? `<div class="ed-schemas">${schema}</div>` : `<div class="ed-presets">${PRESETS.map(([t], i) => `<button type="button" data-dact="hpreset" data-x="${i}">${ic('hunt', 'sm')}<span>${esc(t)}</span></button>`).join('')}</div>`}</aside>
      <div class="ed-huntm">
        ${h.cmd([{ t: 'Exécuter la requête', i: 'play', a: 'hrun', cls: 'pri' }, { t: 'Enregistrer', i: 'save' }, { t: 'Partager le lien', i: 'link' }, '|', { t: 'Créer une règle de détection', i: 'rule', go: 'regles' }])}
        <textarea class="ed-kql" data-dinp="hq" spellcheck="false" aria-label="Éditeur de requête KQL" rows="7">${esc(H.q)}</textarea>
        ${H.err ? h.banner('err', esc(H.err)) : ''}
        ${res ? `<div class="ed-hres"><div class="ed-hresh"><b>Résultats</b><span class="ed-mut">${res.rows.length} élément(s) · ${esc(res.table)}</span>${sel && a ? h.btn('Lier à l’incident', 'hlink', { icon: 'link', x: sel._uid }) : ''}</div>
          ${h.table({ cols: res.cols.map((c) => ({ t: c, r: (r) => (c === 'Timestamp' ? esc(fdt(Date.parse(r[c]))) : `<span class="ed-cellv">${esc(r[c])}</span>`) })), rows: res.rows.map((r) => Object.assign({ _x: r._uid || '', _cls: r._uid && r._uid === H.sel ? 'sel' : '' }, r)), act: 'hsel', cls: 'dense', empty: 'Aucun résultat pour cette requête.' })}</div>` : '<p class="ed-mut">Écris une requête KQL ou choisis une requête dans la liste, puis clique sur « Exécuter la requête ».</p>'}
      </div>
      ${row ? `<aside class="ed-huntr">${h.card('Inspecter l’enregistrement', PW.console.evDetail(V, row) + (a ? `<p class="ed-fhelp">${ic('link', 'sm')} Cet enregistrement appartient à l’alerte ${h.link(esc(a.id), 'alertes/' + a.id)} : « Lier à l’incident » l’ajoute à ses preuves.</p>` : ''))}</aside>` : ''}
    </div>`;
    return { title: 'Repérage avancé', icon: 'hunt', wide: true, crumbs: [['Investigation et réponse'], ['Repérage'], ['Repérage avancé']], body };
  };
  ACT.huntleft = (V, x) => { V.ui.hunt.left = x; V.render(); };
  ACT.hpreset = (V, x) => { V.ui.hunt.q = PRESETS[+x][1]; V.ui.hunt.res = null; V.ui.hunt.err = ''; V.ui.hunt.sel = null; V.render(); };
  ACT['inp:hq'] = (V, v) => { V.ui.hunt.q = v; };
  ACT.hrun = (V) => {
    const H = V.ui.hunt;
    try { H.res = PW.hunt(V.L, H.q); H.err = ''; H.sel = null; if (V.ctx.changed) V.ctx.changed(); } catch (e) { H.err = e.message; H.res = null; }
    V.render();
  };
  ACT.hsel = (V, x) => { if (!x) return; V.ui.hunt.sel = x; V.observe('ligne', x); V.render(); };
  ACT.hlink = (V, uid) => {
    const r = V.ui.hunt.res.rows.find((y) => y._uid === uid);
    let linked = [];
    if (V.run(() => { linked = PW.linkEvidence(V.L, [r]); })) V.toast(linked.length ? 'Lié à l’incident' : 'Déjà lié', linked.length ? `L’enregistrement ${esc(uid)} est ajouté aux preuves de l’alerte ${esc(linked[0].alert)}.` : 'Cet enregistrement fait déjà partie des preuves (ou ne porte pas le processus de l’alerte).', linked.length ? 'ok' : 'info');
  };

  // ---------------------------------------------------------------- Règles de détection personnalisées
  const kqlOf = (r, win) => ({
    R17: `DeviceProcessEvents\n| where FileName =~ "powershell.exe"\n| where InitiatingProcessFileName in~ ("WINWORD.EXE", "EXCEL.EXE")`,
    R24: `DeviceRegistryEvents\n| where ActionType == "RegistryValueSet"\n| where RegistryKey has @"CurrentVersion\\Run"`,
    R31: `let window = ${win}s;\nDeviceProcessEvents\n| where FileName =~ "powershell.exe" and InitiatingProcessFileName in~ ("WINWORD.EXE", "EXCEL.EXE")\n| join kind=inner (DeviceNetworkEvents) on DeviceId, $left.ProcessId == $right.InitiatingProcessId\n| where Timestamp1 between (Timestamp .. window)`,
  })[r.id] + (r.id !== 'R31' ? `\n// corrélation : ${win} s` : '');
  PG.regles = (V, p) => {
    const { L } = V;
    if (p[1] && L.rules[p[1]]) return rulePage(V, L.rules[p[1]]);
    return {
      title: 'Règles de détection personnalisées', icon: 'rule', wide: true, crumbs: [['Investigation et réponse'], ['Repérage'], ['Règles de détection personnalisées']],
      body: `${h.cmd([{ t: 'Créer une règle de détection', i: 'plus', go: 'reperage' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }])}
        ${h.table({ cols: [
          { t: 'Nom', w: '34%', r: (r) => `<b>${esc(PW.ruleNames[r.id])}</b><small class="ed-cell2">${esc(r.id)}</small>` },
          { t: 'Gravité', r: (r) => h.sev(r.id === 'R31' ? 'Critique' : r.id === 'R17' ? 'Haute' : 'Basse') },
          { t: 'Technique MITRE', r: (r) => `<code>${esc(r.technique)}</code>` },
          { t: 'Fenêtre de corrélation', r: (r) => r.window + ' s' },
          { t: 'Fréquence', r: () => 'Toutes les heures' },
          { t: 'Dernière exécution', r: (r) => (r.result ? 'Réussie · ' + r.result.length + ' résultat(s)' : 'Réussie') },
          { t: 'État', r: (r) => (r.enabled ? h.st('ok', 'Activée') : h.st('off', 'Désactivée')) },
        ], rows: Object.values(L.rules), go: (r) => 'regles/' + r.id })}`,
    };
  };
  function rulePage(V, r) {
    const { L } = V;
    const win = V.ui.ruleWin[r.id] != null ? V.ui.ruleWin[r.id] : r.window;
    const hits = V.ui.replay[r.id] || r.result || null;
    const tuned = L.exceptions.filter((e) => e.rule === r.id);
    const body = `${h.cmd([{ t: 'Exécuter la requête', i: 'play', a: 'rreplay', x: r.id }, { t: 'Enregistrer', i: 'save', a: 'rpublish', x: r.id }, '|', { t: 'Ajustement des alertes', i: 'filter', go: 'parametres/ajustement' }])}
      <div class="ed-grid2">
        ${h.card('Requête', `<pre class="ed-kqlro">${esc(kqlOf(r, win))}</pre><div class="ed-form row"><label class="ed-flabel" for="ed-win">Fenêtre de corrélation (secondes)</label><input id="ed-win" class="ed-inp sm" type="number" min="1" max="300" data-dinp="rwin" data-x="${r.id}" value="${esc(win)}"><span class="ed-fhelp">Entre 1 et 300 s. « Exécuter la requête » rejoue la règle sur la télémétrie collectée ; « Enregistrer » la publie si au moins un vrai positif reste en alerte.</span></div>`)}
        ${h.card('Détails de la règle', h.kv([['Nom', esc(PW.ruleNames[r.id])], ['ID', esc(r.id)], ['Technique MITRE ATT&amp;CK', `<code>${esc(r.technique)}</code>`], ['Logique', esc(r.text)], ['Fenêtre publiée', r.window + ' s'], ['Ajustements actifs', tuned.length ? tuned.map((e) => `<code>${esc(e.ref)}</code> sur ${esc(e.host)}`).join(', ') : 'Aucun']]))}
      </div>
      ${h.card('Résultats de la requête' + (hits ? ` (${hits.length})` : ''), hits ? h.table({ cols: [
        { t: 'Appareil', r: (x) => `<b>${esc(x.host)}</b>` }, { t: 'ID de rapport', r: (x) => `<code>${esc(x.uid)}</code>` },
        { t: 'Parent → processus', r: (x) => `<code>${esc(x.parent)}</code> → <code>${esc(x.image)}</code>` },
        { t: 'Délai réseau', r: (x) => (x.elapsed != null ? x.elapsed + ' s' : '—') },
        { t: 'Décision', r: (x) => (x.decision === 'Alerte' ? h.chip('Génère une alerte', 'err') : h.chip('Supprimée par ajustement', 'ok')) },
        { t: 'Référence', r: (x) => `<code>${esc(x.ref)}</code>` },
      ], rows: hits, empty: 'Aucun résultat avec cette fenêtre.' }) : '<p class="ed-mut">Lance « Exécuter la requête » pour mesurer l’impact de la règle avant de l’enregistrer.</p>')}`;
    return { title: esc(PW.ruleNames[r.id]), sub: `Règle de détection personnalisée ${esc(r.id)}`, icon: 'rule', wide: true, crumbs: [['Repérage'], ['Règles de détection personnalisées', 'regles'], [r.id]], body };
  }
  ACT['inp:rwin'] = (V, v, i) => { V.ui.ruleWin[i.getAttribute('data-x')] = Number(v); };
  ACT.rreplay = (V, id) => {
    const w = V.ui.ruleWin[id] != null ? V.ui.ruleWin[id] : V.L.rules[id].window;
    if (V.run(() => { V.ui.replay[id] = PW.replay(V.L, id, w); })) V.toast('Requête exécutée', `${V.ui.replay[id].length} résultat(s) avec une fenêtre de ${w} s.`, 'info');
  };
  ACT.rpublish = (V, id) => {
    const w = V.ui.ruleWin[id] != null ? V.ui.ruleWin[id] : V.L.rules[id].window;
    if (V.run(() => PW.publish(V.L, id, w), 'Règle enregistrée', `${esc(PW.ruleNames[id])} est publiée avec une fenêtre de ${w} s.`)) { V.ui.replay[id] = null; V.render(); }
  };

  // ---------------------------------------------------------------- Centre de notifications
  PG.actions = (V) => {
    const { L } = V;
    const tab = tabOf(V, 'historique');
    const pending = PW.hosts.map((n) => L.hosts[n]).filter((x) => Object.keys(x.pending).length);
    const body = `${h.tabs([['attente', `En attente (${pending.length})`], ['historique', `Historique (${L.actions.length})`]], tab, 'tab')}
      ${tab === 'attente' ? h.table({ cols: [{ t: 'Appareil', r: (x) => `<b>${esc(x.name)}</b>` }, { t: 'Action', r: () => 'Redémarrage requis' }, { t: 'Paramètres', r: (x) => Object.keys(x.pending).map((k) => esc(PW.policies[k].name)).join(', ') }], rows: pending, go: (x) => 'appareils/' + x.name, empty: 'Aucune action en attente.' })
        : h.table({ cols: [
          { t: 'Date de l’action', w: '150px', r: (x) => fdt(x.time) },
          { t: 'Type d’action', r: (x) => `<b>${esc(x.action)}</b>` },
          { t: 'Entité', r: (x) => esc(x.name) },
          { t: 'Détails', r: (x) => esc(x.detail) },
          { t: 'Demandé par', r: () => esc(PW.people.Quentin) },
          { t: 'État', r: () => h.st('ok', 'Terminé') },
        ], rows: L.actions, empty: 'Aucune action dans cette session.' })}`;
    return { title: 'Centre de notifications', sub: 'Actions de réponse, de correction et de configuration (console et API)', icon: 'action', wide: true, crumbs: [['Investigation et réponse'], ['Actions et envois'], ['Centre de notifications']], body };
  };

  // ---------------------------------------------------------------- Gestion des vulnérabilités
  PG.tvm = (V) => {
    const { L } = V;
    const list = PW.hosts.map((n) => L.hosts[n]);
    const all = list.flatMap((x) => PW.findings(L, x, 'Renforcé'));
    const sc = PW.score(all);
    const top = Object.values(PW.policies).map((p) => ({ p, n: list.filter((x) => PW.findings(L, x, 'Renforcé').find((f) => f.id === p.id && f.status !== 'Conforme')).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 6);
    return { title: 'Tableau de bord', sub: 'Gestion des vulnérabilités Microsoft Defender', icon: 'vuln', wide: true, crumbs: [['Points de terminaison'], ['Gestion des vulnérabilités'], ['Tableau de bord']],
      body: `<div class="ed-grid3">
        ${h.card('Score d’exposition', `<div class="ed-donut warn" style="--v:${Math.max(8, 100 - (sc.rate || 0))}"><b>${Math.max(8, 100 - (sc.rate || 0))}/100</b><span>Plus le score est bas, moins le parc est exposé</span></div>`)}
        ${h.card('Microsoft Secure Score pour les appareils', `<div class="ed-donut" style="--v:${sc.rate || 0}"><b>${sc.rate || 0} %</b><span>${sc.pass} configurations conformes sur ${sc.total}</span></div>`)}
        ${h.card('Appareils exposés', `<div class="ed-donut err" style="--v:${Math.round((100 * list.filter((x) => PW.score(PW.findings(L, x, 'Renforcé')).fail).length) / list.length)}"><b>${list.filter((x) => PW.score(PW.findings(L, x, 'Renforcé')).fail).length}/${list.length}</b><span>avec au moins une configuration non conforme</span></div>`)}
      </div>
      ${h.card('Principales recommandations de sécurité', h.table({ cols: [{ t: 'Recommandation', r: (x) => `<b>${esc(recoName(x.p))}</b>` }, { t: 'Appareils exposés', r: (x) => `${x.n}/${list.length}` }, { t: 'Catégorie', r: (x) => esc(x.p.family) }], rows: top.map((x) => Object.assign({ _x: x.p.id }, x)), act: 'policyrow', empty: 'Aucune recommandation ouverte.' }), { right: h.link('Afficher toutes les recommandations', 'recos') })}` };
  };
  PG.recos = (V) => {
    const { L } = V;
    const list = PW.hosts.map((n) => L.hosts[n]);
    const rows = Object.values(PW.policies).map((p) => ({ p, exp: list.filter((x) => (PW.findings(L, x, 'Renforcé').find((f) => f.id === p.id) || {}).status !== 'Conforme') }));
    return { title: 'Recommandations de sécurité', icon: 'bulb', wide: true, crumbs: [['Points de terminaison'], ['Gestion des vulnérabilités'], ['Recommandations']],
      body: `${h.cmd([{ t: 'Exporter', i: 'export' }, '|', { t: 'Profils de référence', i: 'vuln', go: 'baselines' }])}${h.table({ cols: [
        { t: 'Recommandation de sécurité', w: '40%', r: (x) => `<b>${esc(recoName(x.p))}</b><small class="ed-cell2">${esc(x.p.name)} · ${esc(x.p.source)}</small>` },
        { t: 'Catégorie', r: (x) => esc(x.p.family) }, { t: 'Profil', r: (x) => esc(x.p.scope) },
        { t: 'Appareils exposés', r: (x) => (x.exp.length ? `${x.exp.length}/${list.length} <small class="ed-cell2">${x.exp.map((y) => esc(y.name)).join(', ')}</small>` : h.st('ok', 'Aucun')) },
        { t: 'État', r: (x) => (x.exp.length ? h.chip('Actif', 'warn') : h.chip('Terminé', 'ok')) },
      ], rows: rows.map((x) => Object.assign({ _x: x.p.id }, x)), act: 'policy' })}` };
  };
  ACT.policyrow = (V, x) => V.open('policy', x);

  PG.baselines = (V) => {
    const { L } = V;
    const B = V.ui.base;
    const list = PW.hosts.map((n) => L.hosts[n]);
    const tab = tabOf(V, 'profils');
    let content = '';
    if (tab === 'profils') {
      content = h.table({ cols: [
        { t: 'Nom du profil', r: (x) => `<b>${x.n}</b><small class="ed-cell2">${x.d}</small>` },
        { t: 'Benchmark', r: (x) => x.b }, { t: 'Configurations', r: (x) => String(x.c) },
        { t: 'Appareils conformes', r: (x) => `${list.filter((y) => PW.score(PW.findings(L, y, x.k)).fail === 0 && PW.score(PW.findings(L, y, x.k)).unknown === 0).length}/${list.length}` },
        { t: 'Conformité moyenne', r: (x) => `${Math.round(list.reduce((s, y) => s + (PW.score(PW.findings(L, y, x.k)).rate || 0), 0) / list.length)} %` },
      ], rows: [
        { k: 'Socle', n: 'Aurora · Socle', d: 'Minimum exigé sur tout poste Aurora', b: 'CIS Microsoft Windows 11 Enterprise · Level 1 + guide ANSSI', c: PW.findings(L, list[0], 'Socle').length },
        { k: 'Renforcé', n: 'Aurora · Renforcé', d: 'Postes d’administration et postes exposés', b: 'CIS Microsoft Windows 11 Enterprise · Level 2 + BitLocker', c: PW.findings(L, list[0], 'Renforcé').length },
      ] });
    } else if (tab === 'configs') {
      const pols = Object.values(PW.policies).filter((p) => B.family === 'Toutes' || p.family === B.family);
      content = `<div class="ed-filters">${h.pill('Catégorie', 'bfam', B.family, [['Toutes', 'Toutes'], ...[...new Set(Object.values(PW.policies).map((p) => p.family))].map((f) => [f, f])])}</div>${h.table({ cols: [
        { t: 'Configuration', w: '26%', r: (p) => `<b>${esc(p.name)}</b><small class="ed-cell2"><code>${esc(p.id)}</code> · ${esc(p.scope)}</small>` },
        { t: 'Valeur attendue', r: (p) => esc(p.target) },
        ...list.map((x) => ({ t: esc(x.name), r: (p) => { const f = PW.findings(L, x, 'Renforcé').find((y) => y.id === p.id); return f ? `<span class="ed-dotst ${f.status === 'Conforme' ? 'ok' : f.status === 'En attente' ? 'warn' : f.status === 'Inconnu' ? 'off' : 'err'}" title="${esc(f.status)} · ${esc(f.value)}"></span>` : ''; } })),
        { t: '', r: (p) => h.alink('Lire', 'policy', p.id) },
      ], rows: pols.map((p) => Object.assign({ _x: p.id }, p)), cls: 'dense' })}<p class="ed-mut ed-legend"><span class="ed-dotst ok"></span> Conforme <span class="ed-dotst err"></span> Non conforme <span class="ed-dotst warn"></span> Redémarrage en attente <span class="ed-dotst off"></span> Données manquantes</p>`;
    } else {
      const A = L.reports.find((r) => r.id === B.a) || L.reports[1];
      const Bb = L.reports.find((r) => r.id === B.b) || L.reports[0];
      const diff = A && Bb && A.id !== Bb.id ? PW.delta(A, Bb) : null;
      const repOpts = L.reports.map((r) => [r.id, `${r.id} · ${r.host} · ${r.profile}`]);
      const diffT = diff ? h.table({ cols: [
        { t: 'Configuration', r: (d) => `<code>${esc(d.id)}</code>` },
        { t: 'Avant', r: (d) => `${esc(d.previous)} <small class="ed-cell2">${esc(d.before)}</small>` },
        { t: 'Après', r: (d) => `${esc(d.value)} <small class="ed-cell2">${esc(d.status)}</small>` },
        { t: 'Évolution', r: (d) => h.chip(esc(d.change), d.change === 'Corrigé' ? 'ok' : d.change === 'Régression' ? 'err' : '') },
      ], rows: diff }) : '<p class="ed-mut">Choisis deux évaluations différentes.</p>';
      const cmp = L.reports.length >= 2 ? h.card('Comparer deux évaluations', '<div class="ed-filters">' + h.pill('Avant', 'bda', A ? A.id : '', repOpts) + h.pill('Après', 'bdb', Bb ? Bb.id : '', repOpts) + '</div>' + diffT) : '';
      const hist = h.table({ cols: [
        { t: 'Mesure', r: (r) => `<code>${esc(r.id)}</code>` }, { t: 'Date', r: (r) => fdt(r.time) }, { t: 'Appareil', r: (r) => `<b>${esc(r.host)}</b>` }, { t: 'Profil', r: (r) => esc(r.profile) },
        { t: 'Résultat', r: (r) => (r.pass === r.total ? h.st('ok', `${r.pass}/${r.total} (${r.rate} %)`) : h.st('warn', `${r.pass}/${r.total} (${r.rate} %)`)) },
      ], rows: L.reports, empty: 'Aucune évaluation figée. Lance-la depuis la page d’un appareil (onglet Conformité aux bases de référence) ou avec HardeningKitty au terminal.' });
      content = hist + cmp;
    }
    return { title: 'Évaluation des bases de référence', icon: 'vuln', wide: true, crumbs: [['Points de terminaison'], ['Gestion des vulnérabilités'], ['Évaluation des bases de référence']],
      body: `${h.tabs([['profils', 'Profils'], ['configs', 'Configurations'], ['mesures', `Historique des évaluations (${L.reports.length})`]], tab, 'tab')}${content}` };
  };
  ACT['sel:bda'] = (V, v) => { V.ui.base.a = v; V.render(); };
  ACT['sel:bdb'] = (V, v) => { V.ui.base.b = v; V.render(); };

  // ---------------------------------------------------------------- Stratégies de sécurité des points de terminaison (déploiement par anneaux)
  PG.strategies = (V) => {
    const { L } = V;
    const POL = { asr: 'Règles de réduction de la surface d’attaque', applocker: 'Contrôle d’application · AppLocker', wdac: 'App Control for Business' };
    const body = `${h.banner('info', 'Chaque stratégie est attribuée aux groupes d’appareils dans l’ordre <b>Pilote → Siège → Stade</b>. Un groupe n’est promu en blocage que si le précédent l’est déjà et si sa recette en mode audit est sans conflit.')}
      ${PW.modes.map((k) => { const p = PW.policies[k]; return h.card(`${POL[k]} <small class="ed-mut">· ${esc(p.name)} · cible « ${esc(p.target)} »</small>`, `<div class="ed-rings">${PW.rings.map((ring, i) => {
        const m = Object.values(L.hosts).filter((x) => x.ring === ring);
        const all = m.every((x) => x.settings[k] === p.target);
        const conf = m.some((x) => x.tests[k] && x.tests[k].ok === false);
        const ready = m.every((x) => x.tests[k] && x.tests[k].ok);
        const st = all ? h.st('ok', 'Promu (blocage)') : conf ? h.st('err', 'Conflit en recette') : ready ? h.st('warn', 'Prêt à promouvoir') : h.st('off', 'Mode audit');
        return `<div class="ed-ring ${all ? 'ok' : conf ? 'err' : ''}"><header><b>${i + 1}. Groupe ${esc(ring)}</b>${st}</header><ul>${m.map((x) => `<li><a class="ed-link" href="javascript:void 0" data-dgo="appareils/${x.name}">${esc(x.name)}</a><span>${esc(x.settings[k])}${x.tests[k] ? (x.tests[k].ok ? ' · recette OK' : ' · conflit') : ''}</span></li>`).join('')}</ul><div class="ed-btnrow">${h.btn('Tester', 'ring', { x: `${k}|${ring}|Tester`, dis: all })}${h.btn('Corriger', 'ring', { x: `${k}|${ring}|Corriger`, dis: !conf })}${h.btn('Promouvoir', 'ring', { x: `${k}|${ring}|Promouvoir`, pri: true, dis: all })}</div></div>`;
      }).join('')}</div>`, { right: h.alink('Détails', 'policy', k) }); }).join('')}`;
    return { title: 'Stratégies de sécurité des points de terminaison', icon: 'config', wide: true, crumbs: [['Points de terminaison'], ['Gestion de la configuration'], ['Stratégies de sécurité des points de terminaison']], body };
  };
  ACT.ring = (V, x) => { const [k, ring, mode] = x.split('|'); V.run(() => PW.rollout(V.L, k, ring, mode), `${mode === 'Tester' ? 'Recette' : mode === 'Corriger' ? 'Correction' : 'Promotion'} terminée`, `${esc(PW.policies[k].name)} · groupe ${esc(ring)}.`); };

  // ---------------------------------------------------------------- Paramètres (fonctionnalités avancées, ajustement des alertes)
  PG.parametres = (V, p) => {
    const { L } = V;
    const list = PW.hosts.map((n) => L.hosts[n]);
    const side = `<nav class="ed-setnav">${[['', 'Fonctionnalités avancées'], ['ajustement', 'Ajustement des alertes']].map(([k, t]) => `<button type="button" class="${(p[1] || '') === k ? 'on' : ''}" data-dgo="parametres${k ? '/' + k : ''}">${t}</button>`).join('')}</nav>`;
    let main;
    if (p[1] === 'ajustement') {
      const f = V.ui.sel.tune || (V.ui.sel.tune = { alert: 'A21', ref: 'CHG-221', days: 7 });
      main = `<h2 class="ed-h2">Ajustement des alertes</h2><p class="ed-lead">Une règle d’ajustement supprime une alerte <b>précise</b> (appareil, processus parent, processus enfant, document signé) jusqu’à sa date de révision. Elle ne désactive jamais la règle de détection.</p>
        ${h.card('Ajouter une règle d’ajustement', `<div class="ed-form grid3"><div><label class="ed-flabel" for="ed-t1">Alerte source</label><input id="ed-t1" class="ed-inp" data-dinp="tune1" value="${esc(f.alert)}"></div><div><label class="ed-flabel" for="ed-t2">Référence du changement</label><input id="ed-t2" class="ed-inp" data-dinp="tune2" value="${esc(f.ref)}"></div><div><label class="ed-flabel" for="ed-t3">Révision sous (jours, 7 max)</label><input id="ed-t3" class="ed-inp" type="number" min="1" max="7" data-dinp="tune3" value="${esc(f.days)}"></div></div><div class="ed-btnrow">${h.btn('Enregistrer la règle', 'tunesave', { pri: true, icon: 'save' })}</div>`)}
        ${h.card(`Règles d’ajustement (${L.exceptions.length})`, h.table({ cols: [{ t: 'Appareil', r: (e) => `<b>${esc(e.host)}</b>` }, { t: 'Règle', r: (e) => `<code>${esc(e.rule)}</code>` }, { t: 'Conditions', r: (e) => `<code>${esc(e.process)}</code> → <code>${esc(e.child)}</code> · ${esc(e.document)} · signé ${esc(e.signer)}` }, { t: 'Référence', r: (e) => `<code>${esc(e.ref)}</code>` }, { t: 'Révision', r: (e) => fdt(e.expires, false) }, { t: 'État', r: () => h.st('ok', 'Actif') }], rows: L.exceptions, empty: 'Aucune règle d’ajustement.' }))}`;
    } else {
      const on = list.every((x) => x.settings.tamper === 'Actif');
      const feats = [['tamper', 'Protection contre la falsification', 'Empêche la désactivation de Microsoft Defender Antivirus, de la protection en temps réel et de la surveillance du comportement, même par un administrateur local.', on],
        ['lr', 'Réponse en direct', 'Autorise les utilisateurs disposant des autorisations appropriées à démarrer une session de réponse en direct sur les appareils.', true],
        ['lru', 'Réponse en direct pour les appareils non gérés par la sécurité', 'Réservé aux serveurs ; désactivé chez Aurora.', false],
        ['block', 'Autoriser ou bloquer un fichier', 'Assurez-vous que Microsoft Defender Antivirus est activé pour utiliser les indicateurs de fichier.', true],
        ['net', 'Indicateurs réseau personnalisés', 'Bloque les adresses IP, domaines et URL des listes d’indicateurs (requiert la protection réseau).', true]];
      main = `<h2 class="ed-h2">Fonctionnalités avancées</h2><p class="ed-lead">Paramètres de Microsoft Defender for Endpoint appliqués à tout le locataire Aurora.</p>
        ${feats.map(([k, t, d, v]) => `<div class="ed-feat"><div><b>${t}</b><p>${d}${k === 'tamper' ? ` <span class="ed-mut">(${list.filter((x) => x.settings.tamper === 'Actif').length}/${list.length} appareils protégés)</span>` : ''}</p></div><label class="ed-tgl"><input type="checkbox" ${v ? 'checked' : ''} ${k === 'tamper' && !on ? '' : 'disabled'} data-dact="${k === 'tamper' ? 'tamper' : 'noop'}"><span class="ed-track"><span class="ed-thumb"></span></span><span>${v ? 'Activé' : 'Désactivé'}</span></label></div>`).join('')}`;
    }
    return { title: 'Paramètres', sub: 'Points de terminaison', icon: 'gear', wide: true, crumbs: [['Système'], ['Paramètres', 'parametres'], [p[1] === 'ajustement' ? 'Ajustement des alertes' : 'Fonctionnalités avancées']], body: `<div class="ed-settings">${side}<div>${main}</div></div>` };
  };
  ACT.tamper = (V) => {
    const { L } = V;
    const done = [], skip = [];
    for (const n of PW.hosts) {
      const x = L.hosts[n];
      if (x.settings.tamper === 'Actif') continue;
      try { PW.set(L, x, 'tamper', 'Actif'); done.push(n); } catch (e) { skip.push(n); }
    }
    if (V.ctx.changed) V.ctx.changed();
    V.toast(skip.length ? 'Protection partiellement appliquée' : 'Protection contre la falsification activée', done.length ? `Activée sur ${done.map(esc).join(', ')}.` + (skip.length ? ` Non appliquée sur ${skip.map(esc).join(', ')} : appareil sans communication (rétablis d’abord le capteur).` : '') : `Aucun appareil joignable : ${skip.map(esc).join(', ')}.`, skip.length ? 'err' : 'ok');
    V.render();
  };
  ACT['inp:tune1'] = (V, v) => { V.ui.sel.tune.alert = v.trim().toUpperCase(); };
  ACT['inp:tune2'] = (V, v) => { V.ui.sel.tune.ref = v.trim().toUpperCase(); };
  ACT['inp:tune3'] = (V, v) => { V.ui.sel.tune.days = Number(v); };
  ACT.tunesave = (V) => { const f = V.ui.sel.tune; V.run(() => PW.exception(V.L, f.alert, f.days, f.ref), 'Règle d’ajustement enregistrée', `Alerte ${esc(f.alert)} · ${esc(f.ref)} · révision sous ${f.days} jour(s).`); };

  // ---------------------------------------------------------------- volet « Détails d'une configuration »
  PANEL.policy = (V, id) => {
    const p = PW.policies[id];
    if (!p) return { title: 'Configuration', body: '<p>Configuration inconnue.</p>' };
    const list = PW.hosts.map((n) => V.L.hosts[n]);
    return {
      title: esc(p.name), sub: `<code>${esc(p.id)}</code> · ${esc(p.family)} · profil ${esc(p.scope)}`,
      body: `${h.kv([['Valeurs possibles', p.values.map((v) => `<code>${esc(v)}</code>`).join(' / ')], ['Valeur attendue', `<b>${esc(p.target)}</b>`], ['Source de vérification', `<code>${esc(p.source)}</code>`], ['Redémarrage requis', PW.reboot.includes(p.id) ? 'Oui' : 'Non']])}
        <h4 class="ed-h4">Pourquoi</h4><p>${esc(p.rationale)}</p><h4 class="ed-h4">Comment vérifier</h4><p>${esc(p.check)}</p><h4 class="ed-h4">Impact opérationnel</h4><p>${esc(p.impact)}</p>
        <h4 class="ed-h4">État sur le parc</h4>${h.table({ cols: [{ t: 'Appareil', r: (x) => `<b>${esc(x.name)}</b>` }, { t: 'Valeur', r: (x) => esc(x.settings[p.id]) + (x.pending[p.id] ? ` → ${esc(x.pending[p.id])}` : '') }, { t: 'État', r: (x) => ctlSt((PW.findings(V.L, x, 'Renforcé').find((f) => f.id === p.id) || {}).status) }], rows: list, go: (x) => 'appareils/' + x.name })}`,
      foot: h.btn('Fermer', 'closepanel'),
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
