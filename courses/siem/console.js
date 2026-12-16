/* Uptime · Journaux et SIEM — Console web « Sentinelle SIEM » (classes .sm-*).
   8 vues complètes : Tableau de bord SOC, Recherche KQL, Règles & Sigma, Alertes,
   Incidents & SOAR, Collecte & Normalisation (ECS/OCSF), UEBA & MITRE ATT&CK,
   Rétention & Coûts (NIS2). Partage l'état L avec le terminal log01. */
(function (G) {
'use strict';
const SM = G.SM;
const { fmtHM, fmtHMS, fmtDT } = SM.util;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ===================================================================== Icônes SVG maison
const ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  rule: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  inc: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  src: '<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M8 7.5h.01M8 16.5h.01"/>',
  ueba: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  cost: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  filter: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/>',
  warn: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5h.01"/>',
};
const ic = (k, cls = '') => `<svg class="sm-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ICONS.shield}</svg>`;

const SEV_CLS = { 'Élevée': 'hi', 'Moyenne': 'me', 'Faible': 'lo', 'Informative': 'in' };
const sevBadge = s => `<span class="sm-sev ${SEV_CLS[s] || 'in'}"><i></i>${esc(s)}</span>`;
const statusPill = st => {
  const map = {
    open: ['Ouverte', 'hi'], ack: ['Acquittée', 'me'], fp: ['Faux positif', 'muted'], closed: ['Clôturée', 'ok'],
    new: ['Nouveau', 'hi'], investigating: ['Investigation', 'me'], contained: ['Contenu', 'ok'],
    ok: ['Actif', 'ok'], error: ['Erreur', 'hi'],
  };
  const [lbl, cls] = map[st] || [st, 'in'];
  return `<span class="sm-pill ${cls}">${esc(lbl)}</span>`;
};

const NAV = [
  ['home', 'Tableau de bord', 'home'],
  ['search', 'Recherche KQL', 'search'],
  ['hunt', 'Cahiers de chasse', 'bolt'],
  ['rules', 'Règles & Sigma', 'rule'],
  ['alerts', 'Alertes', 'alert'],
  ['incidents', 'Incidents & SOAR', 'inc'],
  ['sources', 'Collecte & ECS', 'src'],
  ['ueba', 'UEBA & MITRE', 'ueba'],
  ['graph', 'Graphe d\'entités', 'bolt'],
  ['dac', 'Detection-as-Code', 'check'],
  ['soc', 'Exploitation SOC', 'clock'],
  ['audit', 'Santé & Audit', 'shield'],
  ['retention', 'Rétention & NIS2', 'cost'],
  ['guide', 'Référentiel SOC', 'code'],
];

const KQL_SNIPPETS = [
  { label: 'Échecs 4625 par IP', q: 'SecurityEvent\n| where EventID == 4625\n| summarize tentatives = count(), comptes = dcount(User) by SourceIP\n| sort by tentatives desc' },
  { label: 'Entra ID sans MFA', q: 'SigninLogs\n| where MFA == "none"\n| project timestamp, User, SourceIP, Country, ClientApp, Outcome' },
  { label: 'Kerberoasting (4769 RC4)', q: 'SecurityEvent\n| where EventID == 4769 and TicketEncryption == "0x17"\n| project timestamp, Host, User, SourceIP, ServiceName' },
  { label: 'PowerShell encodé (Sysmon 1)', q: 'Sysmon\n| where EventID == 1 and CommandLine contains "EncodedCommand"\n| project timestamp, Host, User, ParentImage, CommandLine' },
  { label: 'Corrélation Entra + Proxy (join)', q: 'SigninLogs\n| where RiskLevel == "high"\n| join kind=inner (Proxy | where BytesOut > 10000000) on User\n| project User, Country, SourceIP, Domain, BytesOut' },
  { label: 'Histogramme horaire (bin)', q: 'AllEvents\n| summarize events = count() by bin(@timestamp, 1h)\n| sort by @timestamp asc' },
  { label: 'Vue unifiée ECS (AllEvents)', q: 'AllEvents\n| where event.outcome == "failure"\n| summarize total = count() by event.dataset, user.name\n| sort by total desc' },
  { label: 'Exfiltration Pare-feu (> 10 Mo)', q: 'Firewall\n| where BytesOut > 10000000\n| project timestamp, SourceIP, DestinationIP, DestinationPort, App, BytesOut' },
  { label: 'Échecs AWS CloudTrail (eu-west-3)', q: 'CloudAudit\n| where Outcome == "failure"\n| project timestamp, User, Service, EventName, SourceIP, ErrorCode, Resource' },
];

const SIGMA_TEMPLATES = [
  {
    name: 'Kerberoasting RC4 (4769)',
    tactic: 'TA0006', technique: 'T1558.003',
    yaml: 'title: Kerberoasting RC4-HMAC (EventID 4769)\nlogsource:\n  product: windows\n  service: security\ndetection:\n  selection:\n    EventID: 4769\n    TicketEncryption: 0x17\n  condition: selection\nlevel: high',
  },
  {
    name: 'PowerShell EncodedCommand (Sysmon 1)',
    tactic: 'TA0002', technique: 'T1059.001',
    yaml: 'title: PowerShell EncodedCommand via Sysmon\nlogsource:\n  product: windows\n  service: sysmon\ndetection:\n  selection:\n    EventID: 1\n    CommandLine|contains: EncodedCommand\n  condition: selection\nlevel: high',
  },
  {
    name: 'Connexion Entra ID à haut risque',
    tactic: 'TA0001', technique: 'T1078.004',
    yaml: 'title: Connexion Entra ID a haut risque\nlogsource:\n  product: azure\n  service: signinlogs\ndetection:\n  selection:\n    RiskLevel: high\n  condition: selection\nlevel: high',
  },
  {
    name: 'Effacement journal Security (1102)',
    tactic: 'TA0005', technique: 'T1070.001',
    yaml: 'title: Effacement du journal de securite Windows (1102)\nlogsource:\n  product: windows\n  service: security\ndetection:\n  selection:\n    EventID: 1102\n  condition: selection\nlevel: critical',
  },
  {
    name: 'Installation service Windows PowerShell (7045)',
    tactic: 'TA0003', technique: 'T1543.003',
    yaml: 'title: Installation service Windows avec PowerShell (7045)\nlogsource:\n  product: windows\n  service: security\ndetection:\n  selection:\n    EventID: 7045\n    CommandLine|contains: powershell\n  condition: selection\nlevel: high',
  },
];

// ===================================================================== Graphiques SVG
function renderBarChartSVG(items, opts = {}) {
  const w = opts.w || 560, h = opts.h || 140;
  if (!items.length) return '<div class="sm-empty">Aucune donnée à tracer.</div>';
  const maxV = Math.max(1, ...items.map(x => x.val));
  const padL = 34, padB = 26, padT = 12, padR = 10;
  const cw = w - padL - padR, ch = h - padT - padB;
  const bw = Math.max(8, Math.floor(cw / items.length) - 6);
  const bars = items.map((it, i) => {
    const x = padL + i * (cw / items.length) + 3;
    const bh = Math.max(2, Math.round((it.val / maxV) * ch));
    const y = padT + ch - bh;
    return `<g>
      <rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="3" class="sm-bar ${it.cls || ''}">
        <title>${esc(it.label)} : ${it.val}</title>
      </rect>
      <text x="${x + bw / 2}" y="${h - 8}" text-anchor="middle" class="sm-axis-lbl">${esc(it.short || it.label)}</text>
    </g>`;
  }).join('');
  return `<svg class="sm-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(opts.aria || 'Graphique')}">
    <line x1="${padL}" y1="${padT + ch}" x2="${w - padR}" y2="${padT + ch}" class="sm-axis"/>
    <text x="${padL - 6}" y="${padT + 8}" text-anchor="end" class="sm-axis-lbl">${maxV}</text>
    <text x="${padL - 6}" y="${padT + ch}" text-anchor="end" class="sm-axis-lbl">0</text>
    ${bars}
  </svg>`;
}

// ===================================================================== Panneaux analytiques avancés Sentinelle SIEM
function renderNis2Checklist(checks) {
  return `<ul class="sm-checklist">
    ${checks.map(c => `<li class="${c.ok ? 'is-ok' : 'is-ko'}">
      <span class="sm-chk-dot" aria-hidden="true">${c.ok ? '&#10003;' : '!'}</span>
      <span>${esc(c.label)}</span>
      <span class="sm-pill ${c.ok ? 'ok' : 'hi'}">${c.ok ? 'OK' : 'À corriger'}</span>
    </li>`).join('')}
  </ul>`;
}

function renderEquivalenceBox(kql) {
  const spl = SM.kqlToSPL(kql);
  const luc = SM.kqlToLucene(kql);
  return `
    <div class="sm-equiv-grid">
      <div class="sm-equiv-card">
        <div class="sm-equiv-h"><b>Équivalent Splunk SPL</b><span class="sm-tag">stats / search</span></div>
        <pre class="sm-json sm-json-sm">${esc(spl || '// Saisissez une requête KQL')}</pre>
      </div>
      <div class="sm-equiv-card">
        <div class="sm-equiv-h"><b>Équivalent Elastic Lucene (KQL/Kibana)</b><span class="sm-tag">ECS filter</span></div>
        <pre class="sm-json sm-json-sm">${esc(luc || '// Saisissez une requête KQL')}</pre>
      </div>
    </div>`;
}

function renderKqlHistory(hist) {
  if (!hist || !hist.length) return '<div class="sm-muted sm-tiny">Aucune requête dans l\'historique de cette session.</div>';
  return `<div class="sm-hist-list">
    ${hist.slice(0, 6).map((h, i) => `
      <button type="button" class="sm-hist-item" data-act="runHist" data-id="${i}">
        <span class="sm-mono sm-tiny">${esc(h.at)}</span>
        <span class="sm-hist-q sm-mono">${esc(h.query.replace(/\s+/g, ' ').slice(0, 74))}</span>
        <span class="sm-pill muted">${h.total} ligne(s)</span>
      </button>`).join('')}
  </div>`;
}

function renderWefAndSysmon() {
  return `
    <div class="sm-grid2">
      <section class="sm-card">
        <div class="sm-card-h"><h2>Abonnements WEF (Windows Event Forwarding)</h2><span class="sm-pill ok">WinRM HTTPS</span></div>
        <table class="sm-tbl">
          <thead><tr><th>Abonnement</th><th>Cibles</th><th>Event IDs</th><th>État</th></tr></thead>
          <tbody>
            ${SM.WEF_SUBSCRIPTIONS.map(w => `<tr>
              <td><b>${esc(w.name)}</b><div class="sm-tiny sm-muted">${esc(w.mode)}</div></td>
              <td class="sm-mono sm-tiny">${esc(w.targets)}</td>
              <td class="sm-mono sm-tiny">${esc(w.events)}</td>
              <td><span class="sm-pill ok">Actif</span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </section>
      <section class="sm-card">
        <div class="sm-card-h"><h2>Profil Sysmon XML déployé (GPO Aurora)</h2><span class="sm-pill ok">Filtré</span></div>
        <table class="sm-tbl">
          <thead><tr><th>ID</th><th>Événement</th><th>Politique de filtrage</th></tr></thead>
          <tbody>
            ${SM.SYSMON_PROFILES.map(p => `<tr>
              <td class="sm-mono"><b>${p.id}</b></td>
              <td><b>${esc(p.name)}</b></td>
              <td class="sm-tiny sm-muted">${esc(p.filter)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </section>
    </div>`;
}

function renderPlaybookLog(log) {
  return `
    <div class="sm-grid2">
      <section class="sm-card">
        <div class="sm-card-h"><h2>Journal d'exécution SOAR (${log.length})</h2><span class="sm-muted sm-tiny">Traçabilité des actions automatisées</span></div>
        <table class="sm-tbl">
          <thead><tr><th>Heure</th><th>Playbook</th><th>Cible</th><th>Incident</th><th>Résultat</th></tr></thead>
          <tbody>
            ${log.slice(0, 12).map(p => `<tr>
              <td class="sm-mono">${esc(p.at)}</td>
              <td><b>${esc(p.playbookId)}</b> — ${esc(p.name)}</td>
              <td class="sm-mono">${esc(p.target)}</td>
              <td class="sm-mono">${esc(p.incidentId || '—')}</td>
              <td><span class="sm-pill ok">Succès</span></td>
            </tr>`).join('') || '<tr><td colspan="5" class="sm-empty">Aucun playbook SOAR exécuté pour le moment.</td></tr>'}
          </tbody>
        </table>
      </section>
      <section class="sm-card">
        <div class="sm-card-h"><h2>Spécifications des playbooks SOAR</h2><span class="sm-muted sm-tiny">Gouvernance &amp; SLA</span></div>
        <div class="sm-pb-specs">
          ${Object.entries(SM.PLAYBOOK_SPECS).map(([id, sp]) => `
            <div class="sm-pb-spec">
              <div class="sm-pb-spec-h"><b>${esc(id)}</b><span class="sm-tag">${esc(sp.mode)}</span><span class="sm-mono sm-tiny">SLA ${sp.slaSec}s</span></div>
              <ol class="sm-pb-steps">${sp.steps.map(st => `<li>${esc(st)}</li>`).join('')}</ol>
            </div>`).join('')}
        </div>
      </section>
    </div>`;
}

function renderThreatIntelPanel() {
  return `
    <section class="sm-card">
      <div class="sm-card-h"><h2>Flux Threat Intelligence (IOC observés sur Aurora)</h2><span class="sm-pill hi">4 indicateurs actifs</span></div>
      <div class="sm-ti-grid">
        ${Object.entries(SM.THREAT_INTEL).map(([ioc, info]) => `
          <div class="sm-ti-card">
            <div class="sm-ti-h">
              <span class="sm-mono"><b>${esc(ioc)}</b></span>
              <span class="sm-pill hi">Score ${info.score}/100</span>
            </div>
            <div class="sm-tiny sm-muted">${esc(info.country)} · ${esc(info.asn)} · Vu depuis ${esc(info.firstSeen)}</div>
            <p class="sm-tiny">${esc(info.summary)}</p>
            <div class="sm-ti-foot">
              <div class="sm-chips">${info.tags.map(t => `<span class="sm-tag">${esc(t)}</span>`).join('')}</div>
              <button type="button" class="sm-btn sm-btn-sm" data-act="pivotEntity" data-id="${esc(ioc)}">${ic('search')}<span>Chasser</span></button>
            </div>
          </div>`).join('')}
      </div>
    </section>`;
}

function renderFieldExplorer(res) {
  if (!res || !res.rows || !res.rows.length) return '';
  const interesting = res.cols.filter(c => !['id', 'timestamp', '@timestamp', 'Message', 'CommandLine', 'Url'].includes(c)).slice(0, 4);
  if (!interesting.length) return '';
  return `
    <section class="sm-card">
      <div class="sm-card-h"><h2>Explorateur de champs (Top valeurs)</h2><span class="sm-muted sm-tiny">Distribution sur les ${res.total} ligne(s) retournées</span></div>
      <div class="sm-fexp-grid">
        ${interesting.map(col => {
          const stats = SM.fieldStats(res.rows, col);
          return `<div class="sm-fexp-col">
            <div class="sm-fexp-h"><b>${esc(col)}</b><button type="button" class="sm-link sm-tiny" data-act="addGroupBy" data-id="${esc(col)}">+ summarize</button></div>
            ${stats.map(st => `<div class="sm-fexp-row">
              <div class="sm-fexp-lbl"><span class="sm-mono sm-tiny">${esc(st.val.slice(0, 22))}</span><span class="sm-tiny sm-muted">${st.count} (${st.pct}%)</span></div>
              <div class="sm-fexp-bar"><i style="width:${st.pct}%"></i></div>
            </div>`).join('')}
          </div>`;
        }).join('')}
      </div>
    </section>`;
}

function renderCollectorFiles(L) {
  const files = [
    '/etc/rsyslog.d/10-tls-forward.conf',
    '/etc/chrony/chrony.conf',
    '/etc/systemd/journald.conf',
  ];
  return `
    <section class="sm-card">
      <div class="sm-card-h"><h2>Fichiers de configuration en direct sur log01</h2><span class="sm-muted sm-tiny">Synchronisés avec le terminal Linux</span></div>
      <div class="sm-grid3">
        ${files.map(fp => `<div>
          <div class="sm-mono sm-tiny sm-muted" style="margin-bottom:4px">${esc(fp)}</div>
          <pre class="sm-json sm-json-sm">${esc((L.collector && L.collector.files && L.collector.files[fp]) || '(absent)')}</pre>
        </div>`).join('')}
      </div>
    </section>`;
}

function renderRuleInspector(L, ruleId) {
  const r = L.rules.find(x => x.id === ruleId) || L.rules[0];
  if (!r) return '';
  let preview = null, err = '';
  try { preview = SM.kql(L, r.kql); } catch (e) { err = e.message; }
  const tech = SM.TECHNIQUES[r.technique] || { name: r.technique, tactic: r.tactic };
  const tac = SM.MITRE[r.tactic] || { fr: r.tactic };
  return `
    <section class="sm-card">
      <div class="sm-card-h">
        <h2>Inspecteur de règle : ${esc(r.id)} — ${esc(r.name)}</h2>
        <div class="sm-acts">
          <button type="button" class="sm-btn sm-btn-sm" data-act="openRuleInSearch" data-id="${esc(r.id)}">${ic('search')}<span>Ouvrir en Recherche KQL</span></button>
          <button type="button" class="sm-btn sm-btn-sm" data-act="tuneRule" data-id="${esc(r.id)}">${ic('filter')}<span>Affiner</span></button>
        </div>
      </div>
      <div class="sm-grid2">
        <div>
          <dl class="sm-dl">
            <div><dt>Tactique MITRE</dt><dd>${esc(tac.fr)} (${esc(r.tactic)})</dd></div>
            <div><dt>Technique MITRE</dt><dd><span class="sm-tag">${esc(r.technique)}</span> ${esc(tech.name)}</dd></div>
            <div><dt>Fenêtre / Seuil</dt><dd>${r.windowMin} min · seuil &ge; ${r.threshold}</dd></div>
            <div><dt>Exclusions actives</dt><dd>${r.exclusions.length ? r.exclusions.map(x => `<code>${esc(x)}</code>`).join(', ') : '<span class="sm-muted">Aucune</span>'}</dd></div>
          </dl>
          <h3>Requête KQL</h3>
          <pre class="sm-json sm-json-sm">${esc(r.kql)}</pre>
        </div>
        <div>
          <h3>Définition Sigma YAML</h3>
          <pre class="sm-json sm-json-sm">${esc(r.sigma || '# Règle KQL native sans source Sigma YAML')}</pre>
        </div>
      </div>
      <h3>Aperçu test à blanc (Dry-Run : ${preview ? preview.total : 0} correspondance(s))</h3>
      ${err ? `<div class="sm-banner err">${esc(err)}</div>` : (preview && preview.rows.length ? `
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr>${preview.cols.slice(0, 6).map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
            <tbody>${preview.rows.slice(0, 5).map(row => `<tr>${preview.cols.slice(0, 6).map(c => `<td class="sm-mono">${esc(row[c])}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>` : '<div class="sm-muted sm-tiny">Aucun événement ne déclenche cette règle dans la fenêtre actuelle.</div>')}
    </section>`;
}

// ===================================================================== Montage principal de la console Sentinelle SIEM
function mountSIEM(el, ctx) {
  const L = ctx.L;
  L.ui = L.ui || { route: 'home' };
  const root = document.createElement('div');
  root.className = 'sm-root';
  el.innerHTML = '';
  el.appendChild(root);

  const S = {
    route: L.ui.route || 'home',
    kqlText: L.ui.kqlText || KQL_SNIPPETS[0].q,
    kqlRes: null,
    kqlErr: '',
    kqlTab: 'table', // table | ecs | ocsf
    kqlSelRow: 0,
    alertFilterSev: 'all',
    alertFilterSt: 'all',
    selAlert: null,
    selRule: 'R-001',
    selIncident: null,
    selSource: 'src-fw',
    modal: null, // null | { kind: 'newRule' | 'sigma' | 'newInc' | 'fp' | 'tune', data }
    form: {},
  };

  // Exécute une première requête KQL silencieuse pour peupler la vue Recherche si ouverte
  const runSearch = (q, record = true) => {
    S.kqlText = q;
    L.ui.kqlText = q;
    S.kqlErr = '';
    S.kqlSelRow = 0;
    try {
      S.kqlRes = record ? SM.act(L, 'kql', { query: q }) : SM.kql(L, q);
      if (record) ctx.changed && ctx.changed();
    } catch (e) {
      S.kqlErr = e.message;
      S.kqlRes = null;
    }
  };

  const toast = (msg, kind = 'ok') => {
    const t = document.createElement('div');
    t.className = `sm-toast ${kind}`;
    t.setAttribute('role', 'status');
    t.innerHTML = `${ic(kind === 'err' ? 'warn' : 'check')}<span>${msg}</span>`;
    let box = root.querySelector('.sm-toasts');
    if (!box) { box = document.createElement('div'); box.className = 'sm-toasts'; root.appendChild(box); }
    box.appendChild(t);
    setTimeout(() => t.remove(), kind === 'err' ? 5000 : 3200);
  };

  const go = route => {
    const valid = NAV.some(n => n[0] === route);
    S.route = valid ? route : 'home';
    L.ui.route = S.route;
    ctx.setUrl && ctx.setUrl(`https://siem.aurora-sport.fr/${S.route === 'home' ? '' : S.route}`);
    render();
  };

  // =================================================================== Rendus des 8 vues
  function viewHome() {
    const openAlerts = L.alerts.filter(a => a.status === 'open');
    const hiAlerts = openAlerts.filter(a => a.severity === 'Élevée');
    const totalEps = L.sources.reduce((a, s) => a + s.eps, 0);
    const ret = SM.calcRetentionStats(L);
    const avgFp = Math.round(L.rules.reduce((a, r) => a + r.fpRate, 0) / Math.max(1, L.rules.length));
    const mttd = L.incidents.length ? Math.round(L.incidents.reduce((a, i) => a + i.mttdMin, 0) / L.incidents.length) : 18;

    // Distribution horaire des événements
    const buckets = new Map();
    for (const e of L.events) {
      const h = fmtHM(Math.floor(e._ts / SM.util.H) * SM.util.H).slice(0, 2) + 'h';
      buckets.set(h, (buckets.get(h) || 0) + 1);
    }
    const barItems = Array.from(buckets.entries()).map(([k, v]) => ({ label: k, short: k, val: v }));

    return `
      <div class="sm-head">
        <div>
          <h1>Tableau de bord SOC — Aurora</h1>
          <p class="sm-sub">Vue temps réel de l'ingestion, des détections actives et de la santé des collecteurs.</p>
        </div>
        <div class="sm-head-actions">
          <button type="button" class="sm-btn" data-act="openModal" data-id="report">${ic('inc')}<span>Rapport SOC</span></button>
          <button type="button" class="sm-btn sm-btn-pri" data-nav="search">${ic('search')}<span>Ouvrir Recherche KQL</span></button>
        </div>
      </div>

      ${!L.collector.forwardingOk || !L.collector.ntpSynced ? `
        <div class="sm-banner warn" role="alert">
          ${ic('warn')}
          <div>
            <b>Anomalie d'infrastructure de collecte détectée :</b>
            ${!L.collector.forwardingOk ? 'Collecteur Linux <code>log01</code> hors ligne (TLS 6514 requis). ' : ''}
            ${!L.collector.ntpSynced ? `Dérive horloge NTP de +${(L.collector.ntpOffsetMs / 1000).toFixed(1)} s sur <code>log01</code>.` : ''}
          </div>
          <button type="button" class="sm-btn" data-nav="sources">Voir Collecte</button>
        </div>` : ''}

      <div class="sm-kpis">
        <div class="sm-kpi"><span class="sm-kpi-l">Débit d'ingestion</span><strong>${totalEps.toLocaleString('fr-FR')} EPS</strong><small>${ret.totalGbDay} Go / jour</small></div>
        <div class="sm-kpi ${hiAlerts.length ? 'is-hi' : ''}"><span class="sm-kpi-l">Alertes ouvertes</span><strong>${openAlerts.length}</strong><small>${hiAlerts.length} sévérité élevée</small></div>
        <div class="sm-kpi"><span class="sm-kpi-l">MTTD moyen</span><strong>${mttd} min</strong><small>Objectif SOC : &le; ${L.mttdTargetMin} min</small></div>
        <div class="sm-kpi"><span class="sm-kpi-l">Taux de faux positifs</span><strong>${avgFp} %</strong><small>${L.rules.filter(r => r.enabled).length} règles actives</small></div>
      </div>

      <div class="sm-grid2">
        <section class="sm-card">
          <div class="sm-card-h"><h2>Volume d'événements par heure (UTC)</h2><span class="sm-muted">${L.events.length} événements en fenêtre</span></div>
          ${renderBarChartSVG(barItems, { aria: 'Volume horaire des événements' })}
        </section>
        <section class="sm-card">
          <div class="sm-card-h"><h2>Santé des sources de journaux</h2><button type="button" class="sm-link" data-nav="sources">Détails &rarr;</button></div>
          <table class="sm-tbl">
            <thead><tr><th>Source</th><th>Protocole</th><th>EPS</th><th>État</th></tr></thead>
            <tbody>
              ${L.sources.map(s => `<tr>
                <td><b>${esc(s.name)}</b></td>
                <td><span class="sm-mono">${esc(s.protocol)}</span></td>
                <td>${s.eps}</td>
                <td>${statusPill(s.status)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </section>
      </div>

      <section class="sm-card">
        <div class="sm-card-h"><h2>Dernières alertes générées</h2><button type="button" class="sm-link" data-nav="alerts">Toute la file &rarr;</button></div>
        <table class="sm-tbl">
          <thead><tr><th>ID</th><th>Sévérité</th><th>Titre</th><th>Entité</th><th>Occurrences</th><th>Statut</th><th></th></tr></thead>
          <tbody>
            ${L.alerts.slice(0, 6).map(a => `<tr>
              <td class="sm-mono">${esc(a.id)}</td>
              <td>${sevBadge(a.severity)}</td>
              <td><b>${esc(a.title)}</b></td>
              <td class="sm-mono">${esc(a.entity)}</td>
              <td>${a.count}</td>
              <td>${statusPill(a.status)}</td>
              <td><button type="button" class="sm-btn sm-btn-sm" data-act="openAlert" data-id="${esc(a.id)}">Trier</button></td>
            </tr>`).join('') || '<tr><td colspan="7" class="sm-empty">Aucune alerte active.</td></tr>'}
          </tbody>
        </table>
      </section>

      <div class="sm-grid2">
        <section class="sm-card">
          <div class="sm-card-h"><h2>Contrôles de conformité NIS2 &amp; Hygiène SIEM</h2><button type="button" class="sm-link" data-nav="retention">Optimiser &rarr;</button></div>
          ${renderNis2Checklist(SM.socMetrics(L).nis2Checks)}
        </section>
        <section class="sm-card">
          <div class="sm-card-h"><h2>Modèle opérationnel SOC Aurora</h2><span class="sm-pill ok">Hybride MSSP 24/7</span></div>
          <dl class="sm-dl">
            <div><dt>Couverture horaire</dt><dd>24/7 (Veille MSSP N1/N2 + Esc. Aurora)</dd></div>
            <div><dt>Objectif MTTD</dt><dd>&le; ${L.mttdTargetMin} minutes</dd></div>
            <div><dt>Propriété des journaux</dt><dd>100 % interne Aurora (eu-west-3)</dd></div>
            <div><dt>Playbooks SOAR exécutés</dt><dd>${L.playbookLog.length} action(s) tracée(s)</dd></div>
          </dl>
        </section>
      </div>
    `;
  }

  function viewSearch() {
    const res = S.kqlRes;
    const selRow = res && res.rows[S.kqlSelRow] ? res.rows[S.kqlSelRow] : null;
    const rawEv = selRow && selRow.id ? L.events.find(e => e.id === selRow.id) : null;

    return `
      <div class="sm-head">
        <div>
          <h1>Recherche &amp; Chasse KQL</h1>
          <p class="sm-sub">Interrogez les 7 tables Aurora ou la vue unifiée <code>AllEvents</code> (ECS) avec <code>where</code>, <code>project</code>, <code>summarize</code>, <code>bin</code> et <code>join</code>.</p>
        </div>
        <div class="sm-head-actions">
          <button type="button" class="sm-btn" data-act="openModal" data-id="exportKql">${ic('code')}<span>Exporter CSV / JSON</span></button>
          <button type="button" class="sm-btn" data-act="promoteRule">${ic('rule')}<span>Créer une règle depuis cette requête</span></button>
        </div>
      </div>

      <section class="sm-card">
        <div class="sm-chips" role="group" aria-label="Exemples de requêtes KQL">
          ${KQL_SNIPPETS.map((sn, i) => `<button type="button" class="sm-chip" data-act="snippet" data-id="${i}">${esc(sn.label)}</button>`).join('')}
        </div>
        <div class="sm-kql-box">
          <label class="sm-sr" for="sm-kql-input">Requête KQL</label>
          <textarea id="sm-kql-input" class="sm-kql-ta" rows="4" spellcheck="false" data-bind="kqlText">${esc(S.kqlText)}</textarea>
          <div class="sm-kql-bar">
            <span class="sm-muted">Tables : <code>SecurityEvent</code>, <code>Sysmon</code>, <code>Syslog</code>, <code>Firewall</code>, <code>Proxy</code>, <code>SigninLogs</code>, <code>CloudAudit</code>, <code>AllEvents</code></span>
            <button type="button" class="sm-btn sm-btn-pri" data-act="runKql">${ic('play')}<span>Exécuter (Ctrl+Entrée)</span></button>
          </div>
        </div>
        ${S.kqlErr ? `<div class="sm-banner err" role="alert">${ic('warn')}<span>${esc(S.kqlErr)}</span></div>` : ''}
      </section>

      ${res ? `
        <section class="sm-card">
          <div class="sm-card-h">
            <h2>Résultats : ${res.total} ligne(s) <span class="sm-muted">(${res.elapsedMs} ms · table ${esc(res.table)})</span></h2>
            <div class="sm-tabs" role="tablist">
              <button type="button" class="sm-tab ${S.kqlTab === 'table' ? 'is-on' : ''}" data-act="kqlTab" data-id="table">Tableau</button>
              <button type="button" class="sm-tab ${S.kqlTab === 'ecs' ? 'is-on' : ''}" data-act="kqlTab" data-id="ecs">JSON ECS</button>
              <button type="button" class="sm-tab ${S.kqlTab === 'ocsf' ? 'is-on' : ''}" data-act="kqlTab" data-id="ocsf">JSON OCSF</button>
            </div>
          </div>
          ${S.kqlTab === 'table' ? `
            <div class="sm-tbl-wrap">
              <table class="sm-tbl">
                <thead><tr>${res.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
                <tbody>
                  ${res.rows.slice(0, 60).map((r, idx) => `<tr class="${idx === S.kqlSelRow ? 'is-sel' : ''}" data-act="selKqlRow" data-id="${idx}">
                    ${res.cols.map(c => `<td class="sm-mono">${esc(r[c] == null ? '' : r[c])}</td>`).join('')}
                  </tr>`).join('') || `<tr><td colspan="${Math.max(1, res.cols.length)}" class="sm-empty">Aucun événement ne correspond à cette requête.</td></tr>`}
                </tbody>
              </table>
            </div>
          ` : `
            <pre class="sm-json">${esc(JSON.stringify(rawEv ? (S.kqlTab === 'ecs' ? SM.normalizeECS(rawEv) : SM.normalizeOCSF(rawEv)) : (selRow || {}), null, 2))}</pre>
          `}
        </section>
      ` : ''}
      ${renderFieldExplorer(res)}

      <div class="sm-grid2">
        <section class="sm-card">
          <div class="sm-card-h"><h2>Équivalents multi-SIEM (SPL &amp; Lucene)</h2><span class="sm-muted sm-tiny">Traduction en direct</span></div>
          ${renderEquivalenceBox(S.kqlText)}
        </section>
        <section class="sm-card">
          <div class="sm-card-h"><h2>Historique de session (${L.kqlHistory.length})</h2><span class="sm-muted sm-tiny">Cliquer pour rejouer</span></div>
          ${renderKqlHistory(L.kqlHistory)}
        </section>
      </div>
    `;
  }

  function viewRules() {
    return `
      <div class="sm-head">
        <div>
          <h1>Règles de détection &amp; Sigma</h1>
          <p class="sm-sub">Écrivez des règles KQL, importez des règles Sigma YAML et affinez les exclusions pour maîtriser les faux positifs.</p>
        </div>
        <div class="sm-head-actions">
          <input type="search" class="sm-inp" placeholder="Filtrer règle ou technique…" value="${esc(S.ruleFilter || '')}" data-bind="ruleFilter" data-rerender="1" aria-label="Filtrer les règles">
          <button type="button" class="sm-btn" data-act="openModal" data-id="sigma">${ic('code')}<span>Importer Sigma YAML</span></button>
          <button type="button" class="sm-btn sm-btn-pri" data-act="openModal" data-id="newRule">${ic('plus')}<span>Nouvelle règle KQL</span></button>
        </div>
      </div>

      <section class="sm-card">
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>ID</th><th>Règle</th><th>Sévérité</th><th>MITRE</th><th>Hits</th><th>FP %</th><th>Statut</th><th>Actions</th></tr></thead>
            <tbody>
              ${L.rules.filter(r => {
                const q = String(S.ruleFilter || '').toLowerCase();
                return !q || r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q) || r.technique.toLowerCase().includes(q) || r.kql.toLowerCase().includes(q);
              }).map(r => `<tr class="${S.selRule === r.id ? 'is-sel' : ''}" data-act="selRule" data-id="${esc(r.id)}">
                <td class="sm-mono">${esc(r.id)}</td>
                <td>
                  <b>${esc(r.name)}</b>
                  <div class="sm-mono sm-tiny sm-muted">${esc(r.kql.slice(0, 92))}${r.kql.length > 92 ? '…' : ''}</div>
                </td>
                <td>${sevBadge(r.severity)}</td>
                <td><span class="sm-tag">${esc(r.technique)}</span></td>
                <td><b>${r.hits}</b></td>
                <td><span class="${r.fpRate > 30 ? 'sm-txt-hi' : 'sm-txt-ok'}">${r.fpRate} %</span></td>
                <td>${r.enabled ? '<span class="sm-pill ok">Active</span>' : '<span class="sm-pill muted">Désactivée</span>'}</td>
                <td class="sm-acts">
                  <button type="button" class="sm-btn sm-btn-sm" data-act="tuneRule" data-id="${esc(r.id)}">Affiner</button>
                  <button type="button" class="sm-btn sm-btn-sm" data-act="toggleRule" data-id="${esc(r.id)}">${r.enabled ? 'Désactiver' : 'Activer'}</button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>
      ${renderRuleInspector(L, S.selRule)}
    `;
  }

  function viewAlerts() {
    const filtered = L.alerts.filter(a =>
      (S.alertFilterSev === 'all' || a.severity === S.alertFilterSev) &&
      (S.alertFilterSt === 'all' || a.status === S.alertFilterSt)
    );
    const cur = L.alerts.find(a => a.id === S.selAlert) || filtered[0] || null;

    return `
      <div class="sm-head">
        <div>
          <h1>File d'alertes SOC</h1>
          <p class="sm-sub">Triez les détections, qualifiez les faux positifs documentés et promouvez les vrais positifs en incidents.</p>
        </div>
        <div class="sm-filters">
          <select class="sm-sel" aria-label="Filtrer par sévérité" data-bind="alertFilterSev" data-rerender="1">
            <option value="all">Toutes sévérités</option>
            <option value="Élevée" ${S.alertFilterSev === 'Élevée' ? 'selected' : ''}>Élevée</option>
            <option value="Moyenne" ${S.alertFilterSev === 'Moyenne' ? 'selected' : ''}>Moyenne</option>
            <option value="Faible" ${S.alertFilterSev === 'Faible' ? 'selected' : ''}>Faible</option>
          </select>
          <select class="sm-sel" aria-label="Filtrer par statut" data-bind="alertFilterSt" data-rerender="1">
            <option value="all">Tous statuts</option>
            <option value="open" ${S.alertFilterSt === 'open' ? 'selected' : ''}>Ouverte</option>
            <option value="ack" ${S.alertFilterSt === 'ack' ? 'selected' : ''}>Acquittée</option>
            <option value="fp" ${S.alertFilterSt === 'fp' ? 'selected' : ''}>Faux positif</option>
          </select>
          <button type="button" class="sm-btn sm-btn-sm" data-act="resetAlertFilters">Réinitialiser</button>
        </div>
      </div>

      <div class="sm-split">
        <section class="sm-card">
          <table class="sm-tbl">
            <thead><tr><th>ID</th><th>Sévérité</th><th>Alerte</th><th>Entité</th><th>Statut</th></tr></thead>
            <tbody>
              ${filtered.map(a => `<tr class="${cur && cur.id === a.id ? 'is-sel' : ''}" data-act="selAlert" data-id="${esc(a.id)}">
                <td class="sm-mono">${esc(a.id)}</td>
                <td>${sevBadge(a.severity)}</td>
                <td><b>${esc(a.title)}</b><div class="sm-tiny sm-muted">${esc(a.technique)} · ${a.count} hit(s)</div></td>
                <td class="sm-mono">${esc(a.entity)}</td>
                <td>${statusPill(a.status)}</td>
              </tr>`).join('') || '<tr><td colspan="5" class="sm-empty">Aucune alerte pour ce filtre.</td></tr>'}
            </tbody>
          </table>
        </section>

        <section class="sm-card">
          ${cur ? `
            <div class="sm-card-h"><h2>${esc(cur.id)} — ${esc(cur.title)}</h2>${sevBadge(cur.severity)}</div>
            <dl class="sm-dl">
              <div><dt>Règle source</dt><dd class="sm-mono">${esc(cur.ruleId)}</dd></div>
              <div><dt>Technique MITRE</dt><dd><span class="sm-tag">${esc(cur.technique)}</span> ${esc((SM.TECHNIQUES[cur.technique] || {}).name || '')}</dd></div>
              <div><dt>Entité principale</dt><dd class="sm-mono">${esc(cur.entity)}</dd></div>
              <div><dt>Hôte</dt><dd class="sm-mono">${esc(cur.host)}</dd></div>
              <div><dt>Occurrences</dt><dd>${cur.count}</dd></div>
              <div><dt>Statut</dt><dd>${statusPill(cur.status)}${cur.fpReason ? ` — <em>${esc(cur.fpReason)}</em>` : ''}</dd></div>
            </dl>
            <div class="sm-btn-row">
              <button type="button" class="sm-btn" data-act="alertAck" data-id="${esc(cur.id)}">${ic('check')}<span>Acquitter</span></button>
              <button type="button" class="sm-btn" data-act="alertFpModal" data-id="${esc(cur.id)}">${ic('x')}<span>Faux positif</span></button>
              <button type="button" class="sm-btn sm-btn-pri" data-act="alertPromote" data-id="${esc(cur.id)}">${ic('inc')}<span>Promouvoir en incident</span></button>
              <button type="button" class="sm-btn" data-act="pivotEntity" data-id="${esc(cur.entity)}">${ic('search')}<span>Chasser ${esc(cur.entity)}</span></button>
            </div>
          ` : '<div class="sm-empty">Sélectionnez une alerte à inspecter.</div>'}
        </section>
      </div>
    `;
  }

  function viewIncidents() {
    const cur = L.incidents.find(i => i.id === S.selIncident) || L.incidents[0] || null;
    return `
      <div class="sm-head">
        <div>
          <h1>Incidents corrélés &amp; SOAR</h1>
          <p class="sm-sub">Centralisez les alertes liées, suivez le MTTD et déclenchez des playbooks d'enrichissement et de confinement.</p>
        </div>
        <div class="sm-head-actions">
          <button type="button" class="sm-btn sm-btn-pri" data-act="openModal" data-id="newInc">${ic('plus')}<span>Nouvel incident</span></button>
        </div>
      </div>

      <div class="sm-split">
        <section class="sm-card">
          <h2>Incidents actifs (${L.incidents.length})</h2>
          <table class="sm-tbl">
            <thead><tr><th>ID</th><th>Titre</th><th>Sévérité</th><th>MTTD</th><th>Statut</th></tr></thead>
            <tbody>
              ${L.incidents.map(inc => `<tr class="${cur && cur.id === inc.id ? 'is-sel' : ''}" data-act="selInc" data-id="${esc(inc.id)}">
                <td class="sm-mono">${esc(inc.id)}</td>
                <td><b>${esc(inc.title)}</b></td>
                <td>${sevBadge(inc.severity)}</td>
                <td>${inc.mttdMin} min</td>
                <td>${statusPill(inc.status)}</td>
              </tr>`).join('') || '<tr><td colspan="5" class="sm-empty">Aucun incident ouvert. Promouvez une alerte ou créez un incident.</td></tr>'}
            </tbody>
          </table>
        </section>

        <section class="sm-card">
          ${cur ? `
            <div class="sm-card-h"><h2>${esc(cur.id)} — ${esc(cur.title)}</h2>${statusPill(cur.status)}</div>
            <p class="sm-muted">Assigné à <b>${esc(cur.assignee)}</b> · MTTD : <b>${cur.mttdMin} min</b> · Alertes liées : ${cur.alerts.length ? cur.alerts.map(a => `<code>${esc(a)}</code>`).join(', ') : 'aucune'}</p>
            <h3>Playbooks SOAR disponibles</h3>
            <div class="sm-pb-grid">
              ${L.playbooks.map(pb => {
                const ran = cur.playbookRun.includes(pb.id);
                return `<div class="sm-pb-card">
                  <div><b>${esc(pb.name)}</b><p class="sm-tiny sm-muted">${esc(pb.desc)}</p></div>
                  <button type="button" class="sm-btn sm-btn-sm ${ran ? '' : 'sm-btn-pri'}" data-act="runPb" data-id="${esc(cur.id)}::${esc(pb.id)}">${ic('bolt')}<span>${ran ? 'Relancer' : 'Exécuter'}</span></button>
                </div>`;
              }).join('')}
            </div>
            <h3>Chronologie</h3>
            <ul class="sm-tl">
              ${cur.timeline.map(t => `<li><span class="sm-mono">${esc(t.at)}</span> ${esc(t.text)}</li>`).join('')}
            </ul>
            <div class="sm-btn-row">
              <button type="button" class="sm-btn" data-act="incStatus" data-id="${esc(cur.id)}::contained">Marquer Contenu</button>
              <button type="button" class="sm-btn sm-btn-pri" data-act="incStatus" data-id="${esc(cur.id)}::closed">Clôturer l'incident</button>
              <button type="button" class="sm-btn" data-act="openModal" data-id="report">${ic('inc')}<span>Exporter synthèse SOC</span></button>
            </div>
          ` : '<div class="sm-empty">Sélectionnez ou créez un incident pour exécuter des playbooks SOAR.</div>'}
        </section>
      </div>
      ${renderPlaybookLog(L.playbookLog)}
    `;
  }

  function viewSources() {
    const sampleEv = L.events.find(e => e._table === (L.sources.find(s => s.id === S.selSource) || L.sources[0]).table) || L.events[0];
    return `
      <div class="sm-head">
        <div>
          <h1>Collecte, NTP &amp; Normalisation (ECS / OCSF)</h1>
          <p class="sm-sub">Supervisez les connecteurs Aurora, l'état du collecteur Linux <code>log01</code> et le mapping vers le schéma ECS.</p>
        </div>
      </div>

      <div class="sm-kpis">
        <div class="sm-kpi ${L.collector.forwardingOk ? '' : 'is-hi'}"><span class="sm-kpi-l">Collecteur log01</span><strong>${L.collector.forwardingOk ? 'TLS 6514 OK' : 'HORS LIGNE'}</strong><small>Service rsyslog : ${esc(L.collector.services.rsyslog)}</small></div>
        <div class="sm-kpi ${L.collector.ntpSynced ? '' : 'is-hi'}"><span class="sm-kpi-l">Horloge NTP (log01)</span><strong>${L.collector.ntpSynced ? 'Synchronisée' : 'Dérive !'}</strong><small>Écart : +${(L.collector.ntpOffsetMs / 1000).toFixed(2)} s</small></div>
        <div class="sm-kpi"><span class="sm-kpi-l">Sources normalisées ECS</span><strong>${L.sources.filter(s => s.ecs).length} / ${L.sources.length}</strong><small>Schéma commun AllEvents</small></div>
      </div>

      <section class="sm-card">
        <h2>Connecteurs de journaux</h2>
        <table class="sm-tbl">
          <thead><tr><th>Source</th><th>Table</th><th>Protocole</th><th>EPS</th><th>Parseur ECS</th><th>État</th></tr></thead>
          <tbody>
            ${L.sources.map(s => `<tr class="${S.selSource === s.id ? 'is-sel' : ''}" data-act="selSrc" data-id="${esc(s.id)}">
              <td><b>${esc(s.name)}</b></td>
              <td class="sm-mono">${esc(s.table)}</td>
              <td class="sm-mono">${esc(s.protocol)}</td>
              <td>${s.eps}</td>
              <td>
                <button type="button" class="sm-btn sm-btn-sm ${s.ecs ? '' : 'sm-btn-pri'}" data-act="toggleEcs" data-id="${esc(s.id)}">${s.ecs ? 'ECS actif' : 'Activer ECS'}</button>
              </td>
              <td>${statusPill(s.status)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </section>

      <div class="sm-grid3">
        <section class="sm-card">
          <h2>Événement brut (${esc(sampleEv._table)})</h2>
          <pre class="sm-json sm-json-sm">${esc(JSON.stringify(sampleEv, null, 2))}</pre>
        </section>
        <section class="sm-card">
          <h2>Normalisé ECS</h2>
          <pre class="sm-json sm-json-sm">${esc(JSON.stringify(SM.normalizeECS(sampleEv), null, 2))}</pre>
        </section>
        <section class="sm-card">
          <h2>Normalisé OCSF (v1.3)</h2>
          <pre class="sm-json sm-json-sm">${esc(JSON.stringify(SM.normalizeOCSF(sampleEv), null, 2))}</pre>
        </section>
      </div>
      ${renderWefAndSysmon()}
      <section class="sm-card">
        <div class="sm-card-h"><h2>Diagnostics bas niveau du collecteur log01</h2><span class="sm-mono sm-tiny">${esc(L.collector.fqdn)}</span></div>
        ${(() => {
          const d = SM.collectorDiagnostics(L);
          return `<div class="sm-diag-grid">
            <div class="sm-diag-box">
              <h3>Transport TLS</h3>
              <dl class="sm-dl">
                <div><dt>Port cible</dt><dd class="sm-mono">${d.tls.port}/TCP</dd></div>
                <div><dt>Chiffrement</dt><dd class="sm-mono sm-tiny">${esc(d.tls.cipher)}</dd></div>
                <div><dt>Certificat CA</dt><dd class="sm-mono sm-tiny">${esc(d.tls.caFile)}</dd></div>
                <div><dt>Validité CA</dt><dd>${d.tls.certDaysLeft} jours restants</dd></div>
              </dl>
            </div>
            <div class="sm-diag-box">
              <h3>File tampon (Queue) &amp; NTP</h3>
              <dl class="sm-dl">
                <div><dt>Type de queue</dt><dd>${esc(d.queue.type)}</dd></div>
                <div><dt>Événements en attente</dt><dd class="${d.queue.queuedEvents ? 'sm-txt-hi' : 'sm-txt-ok'}">${d.queue.queuedEvents.toLocaleString('fr-FR')}</dd></div>
                <div><dt>Disque tampon</dt><dd>${d.queue.usedDiskMb} / ${d.queue.maxDiskMb} Mo</dd></div>
                <div><dt>Stratum NTP</dt><dd>${d.ntp.stratum} (${esc(d.ntp.server)})</dd></div>
              </dl>
            </div>
          </div>`;
        })()}
      </section>
      ${renderCollectorFiles(L)}
      <section class="sm-card">
        <div class="sm-card-h"><h2>Flux temps réel normalisé (Live Tail — 12 derniers événements ECS)</h2><span class="sm-pill ok">UTC ISO 8601</span></div>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>@timestamp</th><th>Source</th><th>Action</th><th>Utilisateur</th><th>Hôte</th><th>IP source</th><th>Résultat</th></tr></thead>
            <tbody>
              ${L.events.slice(-12).reverse().map(e => {
                const ecs = SM.normalizeECS(e);
                return `<tr>
                  <td class="sm-mono sm-tiny">${esc(ecs['@timestamp'].slice(11, 19))}</td>
                  <td><span class="sm-tag">${esc(ecs['event.dataset'])}</span></td>
                  <td class="sm-mono sm-tiny">${esc(ecs['event.action'])}</td>
                  <td class="sm-mono sm-tiny">${esc(ecs['user.name'] || '—')}</td>
                  <td class="sm-mono sm-tiny">${esc(ecs['host.name'] || '—')}</td>
                  <td class="sm-mono sm-tiny">${esc(ecs['source.ip'] || '—')}</td>
                  <td>${ecs['event.outcome'] === 'failure' ? '<span class="sm-pill hi">failure</span>' : '<span class="sm-pill ok">success</span>'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function viewUEBA() {
    const activeTechs = new Set(L.rules.filter(r => r.enabled).map(r => r.technique));
    return `
      <div class="sm-head">
        <div>
          <h1>UEBA &amp; Couverture MITRE ATT&amp;CK</h1>
          <p class="sm-sub">Repérez les dérives comportementales par entité (utilisateurs, hôtes) et mesurez la couverture de détection ATT&amp;CK.</p>
        </div>
      </div>

      <section class="sm-card">
        <h2>Scores de risque comportemental (UEBA)</h2>
        <div class="sm-ueba-list">
          ${L.ueba.slice().sort((a, b) => b.score - a.score).map(u => `
            <div class="sm-ueba-row">
              <div class="sm-ueba-id">
                <b>${esc(u.entity)}</b>
                <span class="sm-tiny sm-muted">${esc(u.kind === 'user' ? 'Utilisateur' : 'Hôte')} · ${esc(u.dept)}</span>
              </div>
              <div class="sm-ueba-bar-wrap">
                <div class="sm-ueba-bar ${u.score >= 70 ? 'hi' : u.score >= 35 ? 'me' : 'ok'}" style="width:${u.score}%"></div>
              </div>
              <div class="sm-ueba-score ${u.score >= 70 ? 'sm-txt-hi' : ''}">${u.score} / 100</div>
              <div class="sm-ueba-sig">${u.signals.map(s => `<span class="sm-tag">${esc(s)}</span>`).join(' ')}</div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="sm-card">
        <h2>Couverture MITRE ATT&amp;CK (${activeTechs.size} / ${Object.keys(SM.TECHNIQUES).length} techniques prioritaires)</h2>
        <div class="sm-mitre-grid">
          ${Object.entries(SM.TECHNIQUES).map(([tid, info]) => {
            const cov = activeTechs.has(tid);
            const tac = SM.MITRE[info.tactic] || { fr: info.tactic };
            return `<div class="sm-mitre-cell ${cov ? 'is-cov' : ''}">
              <div class="sm-tiny sm-muted">${esc(tac.fr)}</div>
              <b>${esc(tid)}</b>
              <div>${esc(info.name)}</div>
              <span class="sm-pill ${cov ? 'ok' : 'muted'}">${cov ? 'Couvert' : 'Non couvert'}</span>
            </div>`;
          }).join('')}
        </div>
      </section>

      <section class="sm-card">
        <div class="sm-card-h"><h2>Inventaire des actifs critiques (CMDB Aurora — Tier 0 / 1 / 2)</h2><span class="sm-muted sm-tiny">Priorisation des alertes</span></div>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>Hôte</th><th>FQDN</th><th>IP</th><th>OS</th><th>Rôle</th><th>Tier</th><th></th></tr></thead>
            <tbody>
              ${Object.entries(SM.HOSTS).map(([h, info]) => `<tr>
                <td class="sm-mono"><b>${esc(h)}</b></td>
                <td class="sm-mono sm-tiny">${esc(info.fqdn)}</td>
                <td class="sm-mono sm-tiny">${esc(info.ip)}</td>
                <td class="sm-tiny">${esc(info.os)}</td>
                <td class="sm-tiny sm-muted">${esc(info.role)}</td>
                <td><span class="sm-pill ${info.tier === 0 ? 'hi' : info.tier === 1 ? 'me' : 'muted'}">Tier ${info.tier}</span></td>
                <td><button type="button" class="sm-btn sm-btn-sm" data-act="pivotEntity" data-id="${esc(h)}">Chasser</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="sm-card">
        <div class="sm-card-h"><h2>Annuaire des identités surveillées (Aurora)</h2><span class="sm-muted sm-tiny">Baseline UEBA</span></div>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>Compte</th><th>Nom affiché</th><th>Département</th><th>Rôle</th><th>UPN</th><th></th></tr></thead>
            <tbody>
              ${Object.entries(SM.USERS).map(([u, info]) => `<tr>
                <td class="sm-mono"><b>${esc(u)}</b></td>
                <td>${esc(info.display)}</td>
                <td class="sm-tiny">${esc(info.dept)}</td>
                <td class="sm-tiny sm-muted">${esc(info.role)}</td>
                <td class="sm-mono sm-tiny">${esc(info.upn)}</td>
                <td><button type="button" class="sm-btn sm-btn-sm" data-act="pivotEntity" data-id="${esc(u)}">Chasser</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function viewRetention() {
    const st = SM.calcRetentionStats(L);
    const overBudget = st.monthlyCost > st.budgetMax;
    return `
      <div class="sm-head">
        <div>
          <h1>Rétention, Coûts &amp; Conformité NIS2</h1>
          <p class="sm-sub">Arbitrez les paliers Hot / Warm / Cold et filtrez le bruit réseau pour respecter NIS2 (&ge; 365 j d'archive, &ge; 30 j Hot) dans le budget Aurora.</p>
        </div>
      </div>

      <div class="sm-kpis">
        <div class="sm-kpi ${overBudget ? 'is-hi' : ''}"><span class="sm-kpi-l">Coût mensuel estimé</span><strong>${st.monthlyCost.toLocaleString('fr-FR')} € / mois</strong><small>Budget max : ${st.budgetMax.toLocaleString('fr-FR')} €</small></div>
        <div class="sm-kpi ${st.nis2Ok ? '' : 'is-hi'}"><span class="sm-kpi-l">Conformité NIS2</span><strong>${st.nis2Ok ? 'Conforme' : 'Non conforme'}</strong><small>Exigence : Hot &ge; 30 j, Archive &ge; 365 j</small></div>
        <div class="sm-kpi"><span class="sm-kpi-l">Volume ingéré</span><strong>${st.totalGbDay} Go / j</strong><small>Après filtres de bruit</small></div>
      </div>

      <section class="sm-card">
        <h2>Politiques de rétention par source</h2>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>Source</th><th>Go / j</th><th>Filtre bruit</th><th>Hot (j)</th><th>Warm (j)</th><th>Cold / Archive (j)</th><th>Coût / mois</th><th>NIS2</th></tr></thead>
            <tbody>
              ${L.sources.map(s => {
                const det = st.details.find(d => d.id === s.id);
                return `<tr>
                  <td><b>${esc(s.name)}</b></td>
                  <td>${det.effGbDay}</td>
                  <td><button type="button" class="sm-btn sm-btn-sm ${s.noisyFilter ? 'sm-btn-pri' : ''}" data-act="toggleNoise" data-id="${esc(s.id)}">${s.noisyFilter ? 'Filtré (-42%)' : 'Brut'}</button></td>
                  <td><input type="number" class="sm-num" min="7" max="365" value="${s.hotDays}" data-ret="${esc(s.id)}:hotDays" aria-label="Jours Hot ${esc(s.name)}"></td>
                  <td><input type="number" class="sm-num" min="30" max="730" value="${s.warmDays}" data-ret="${esc(s.id)}:warmDays" aria-label="Jours Warm ${esc(s.name)}"></td>
                  <td><input type="number" class="sm-num" min="30" max="1825" value="${s.coldDays}" data-ret="${esc(s.id)}:coldDays" aria-label="Jours Cold ${esc(s.name)}"></td>
                  <td class="sm-mono">${det.cost.toFixed(0)} €</td>
                  <td>${det.compliant ? '<span class="sm-pill ok">OK</span>' : '<span class="sm-pill hi">KO</span>'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <div class="sm-grid2">
        <section class="sm-card">
          <div class="sm-card-h"><h2>Répartition du coût mensuel par source (€)</h2><span class="sm-muted sm-tiny">Total : ${st.monthlyCost} €</span></div>
          ${renderBarChartSVG(st.details.map(d => ({ label: d.name, short: d.id.replace('src-', ''), val: Math.round(d.cost), cls: d.compliant ? '' : 'is-hi' })), { aria: 'Coût mensuel par source' })}
        </section>
        <section class="sm-card">
          <div class="sm-card-h"><h2>Audit de conformité NIS2</h2><span class="sm-pill ${st.nis2Ok ? 'ok' : 'hi'}">${st.nis2Ok ? 'Conforme' : 'Écart'}</span></div>
          ${renderNis2Checklist(SM.socMetrics(L).nis2Checks)}
        </section>
      </div>

      <section class="sm-card">
        <div class="sm-card-h"><h2>Dimensionnement d'infrastructure SIEM (Estimation EPS &rarr; Stockage)</h2><span class="sm-tag">Architecture Aurora</span></div>
        ${(() => {
          const totalEps = L.sources.reduce((a, s) => a + s.eps, 0);
          const sz = SM.sizeCluster(totalEps, 680, 45, 365);
          return `<div class="sm-kpis">
            <div class="sm-kpi"><span class="sm-kpi-l">Événements / jour</span><strong>${(sz.eventsDay / 1e6).toFixed(1)} M</strong><small>À ${sz.eps} EPS moyens</small></div>
            <div class="sm-kpi"><span class="sm-kpi-l">Stockage Hot indexé</span><strong>${(sz.hotGb / 1000).toFixed(1)} To</strong><small>Facteur indexation 1,35x</small></div>
            <div class="sm-kpi"><span class="sm-kpi-l">Archive Cold (WORM)</span><strong>${(sz.coldGb / 1000).toFixed(1)} To</strong><small>Compression 4:1 sur 365 j</small></div>
            <div class="sm-kpi"><span class="sm-kpi-l">Nœuds Hot recommandés</span><strong>${sz.nodesHot} nœuds</strong><small>Haute disponibilité active</small></div>
          </div>`;
        })()}
      </section>
    `;
  }

  function viewHunt() {
    const nb = SM.HUNT_NOTEBOOKS.find(n => n.id === S.selNb) || SM.HUNT_NOTEBOOKS[0];
    return `
      <div class="sm-head">
        <div>
          <h1>Cahiers de chasse SOC (Hunting Notebooks)</h1>
          <p class="sm-sub">Exécutez pas à pas des procédures d'investigation guidées sur les journaux Aurora et pivotez vers KQL en un clic.</p>
        </div>
      </div>

      <div class="sm-split">
        <section class="sm-card">
          <h2>Cahiers disponibles (${SM.HUNT_NOTEBOOKS.length})</h2>
          <div class="sm-nb-list">
            ${SM.HUNT_NOTEBOOKS.map(n => `
              <button type="button" class="sm-nb-item ${nb.id === n.id ? 'is-on' : ''}" data-act="selNb" data-id="${esc(n.id)}">
                <div class="sm-nb-h"><b>${esc(n.id)} — ${esc(n.title)}</b><span class="sm-tag">${esc(n.technique)}</span></div>
                <p class="sm-tiny sm-muted">${esc(n.summary)}</p>
              </button>`).join('')}
          </div>
        </section>

        <section class="sm-card">
          <div class="sm-card-h"><h2>${esc(nb.title)}</h2><span class="sm-tag">${esc(nb.tactic)} · ${esc(nb.technique)}</span></div>
          <p class="sm-muted">${esc(nb.summary)}</p>
          <div class="sm-nb-steps">
            ${nb.steps.map((st, idx) => {
              let hits = 0;
              try { hits = SM.kql(L, st.kql).total; } catch (e) { hits = 0; }
              return `<div class="sm-nb-step">
                <div class="sm-nb-step-h">
                  <b>${esc(st.title)}</b>
                  <span class="sm-pill ${hits > 0 ? 'hi' : 'muted'}">${hits} résultat(s)</span>
                </div>
                <pre class="sm-json sm-json-sm">${esc(st.kql)}</pre>
                <div class="sm-acts">
                  <button type="button" class="sm-btn sm-btn-sm sm-btn-pri" data-act="runNbStep" data-id="${esc(nb.id)}::${idx}">${ic('play')}<span>Exécuter dans Recherche KQL</span></button>
                </div>
              </div>`;
            }).join('')}
          </div>
        </section>
      </div>
    `;
  }

  function viewGraph() {
    const g = SM.correlateEntities(L);
    const w = 680, h = 300;
    const cols = { user: '#2563eb', host: '#7c3aed', ip: '#d97706', alert: '#dc2626' };
    const pos = new Map();
    const cx = w / 2, cy = h / 2, rx = 250, ry = 108;
    g.nodes.forEach((n, i) => {
      const ang = (i / Math.max(1, g.nodes.length)) * Math.PI * 2 - Math.PI / 2;
      pos.set(n.id, { x: Math.round(cx + Math.cos(ang) * rx), y: Math.round(cy + Math.sin(ang) * ry) });
    });
    const sel = g.nodes.find(n => n.id === S.selGraphNode) || g.nodes[0] || null;
    const relEdges = sel ? g.edges.filter(e => e.from === sel.id || e.to === sel.id) : [];

    return `
      <div class="sm-head">
        <div>
          <h1>Graphe d'entités &amp; Corrélation</h1>
          <p class="sm-sub">Visualisez les liens entre utilisateurs, hôtes Aurora, adresses IP externes et alertes actives.</p>
        </div>
      </div>

      <div class="sm-split">
        <section class="sm-card">
          <div class="sm-card-h">
            <h2>Topologie relationnelle (${g.nodes.length} entités, ${g.edges.length} liens)</h2>
            <div class="sm-legend">
              <span class="sm-leg"><i style="background:#2563eb"></i>Utilisateur</span>
              <span class="sm-leg"><i style="background:#7c3aed"></i>Hôte</span>
              <span class="sm-leg"><i style="background:#d97706"></i>IP</span>
              <span class="sm-leg"><i style="background:#dc2626"></i>Alerte</span>
            </div>
          </div>
          <svg class="sm-graph-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Graphe de corrélation d'entités">
            ${g.edges.map(e => {
              const a = pos.get(e.from), b = pos.get(e.to);
              if (!a || !b) return '';
              const hi = sel && (e.from === sel.id || e.to === sel.id);
              return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="sm-edge ${hi ? 'is-hi' : ''}"/>`;
            }).join('')}
            ${g.nodes.map(n => {
              const p = pos.get(n.id);
              const isSel = sel && sel.id === n.id;
              return `<g class="sm-gnode ${isSel ? 'is-sel' : ''}" data-act="selGraph" data-id="${esc(n.id)}" style="cursor:pointer">
                <circle cx="${p.x}" cy="${p.y}" r="${isSel ? 16 : 12}" fill="${cols[n.kind] || '#475569'}"/>
                <text x="${p.x}" y="${p.y + 24}" text-anchor="middle" class="sm-gnode-lbl">${esc(n.id.slice(0, 18))}</text>
              </g>`;
            }).join('')}
          </svg>
        </section>

        <section class="sm-card">
          ${sel ? `
            <div class="sm-card-h"><h2>Entité : ${esc(sel.id)}</h2><span class="sm-tag">${esc(sel.kind)}</span></div>
            <dl class="sm-dl">
              <div><dt>Score de risque</dt><dd class="${sel.risk >= 70 ? 'sm-txt-hi' : ''}">${sel.risk} / 100</dd></div>
              <div><dt>Liens corrélés</dt><dd>${relEdges.length}</dd></div>
            </dl>
            <h3>Relations observées</h3>
            <ul class="sm-tl">
              ${relEdges.map(e => `<li><span class="sm-mono">${esc(e.from)}</span> &rarr; <b>${esc(e.rel)}</b> &rarr; <span class="sm-mono">${esc(e.to)}</span> (${e.weight}x)</li>`).join('') || '<li class="sm-muted">Aucun lien direct.</li>'}
            </ul>
            <div class="sm-btn-row">
              <button type="button" class="sm-btn sm-btn-pri" data-act="pivotEntity" data-id="${esc(sel.id)}">${ic('search')}<span>Pivoter en Recherche KQL</span></button>
            </div>
          ` : '<div class="sm-empty">Aucune entité corrélée.</div>'}
        </section>
      </div>
      ${renderThreatIntelPanel()}
    `;
  }

  function viewDaC() {
    const suite = SM.runSigmaSuite(L);
    const passCount = suite.filter(s => s.verdict === 'pass').length;
    const avgF1 = Math.round(suite.reduce((a, s) => a + s.f1, 0) / Math.max(1, suite.length));
    return `
      <div class="sm-head">
        <div>
          <h1>Detection-as-Code &amp; Qualité des règles</h1>
          <p class="sm-sub">Évaluez la précision, le rappel et le score F1 de chaque règle Sigma/KQL sur le jeu de référence Aurora avant déploiement Git.</p>
        </div>
        <div class="sm-head-actions">
          <button type="button" class="sm-btn sm-btn-pri" data-nav="rules">${ic('rule')}<span>Gérer les règles</span></button>
        </div>
      </div>

      <div class="sm-kpis">
        <div class="sm-kpi"><span class="sm-kpi-l">Règles validées (CI)</span><strong>${passCount} / ${suite.length}</strong><small>Syntaxe KQL + FP &le; 30 %</small></div>
        <div class="sm-kpi"><span class="sm-kpi-l">Score F1 moyen</span><strong>${avgF1} %</strong><small>Équilibre Précision / Rappel</small></div>
        <div class="sm-kpi"><span class="sm-kpi-l">Règles bruyantes</span><strong>${suite.filter(s => s.verdict === 'noisy').length}</strong><small>Nécessitent un tuning</small></div>
      </div>

      <section class="sm-card">
        <h2>Résultats du banc de test Detection-as-Code</h2>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>ID</th><th>Règle</th><th>Technique</th><th>Hits</th><th>Précision</th><th>Rappel</th><th>F1</th><th>Verdict CI</th></tr></thead>
            <tbody>
              ${suite.map(s => `<tr>
                <td class="sm-mono">${esc(s.id)}</td>
                <td><b>${esc(s.name)}</b></td>
                <td><span class="sm-tag">${esc(s.technique)}</span></td>
                <td>${s.hits}</td>
                <td>${s.precision} %</td>
                <td>${s.recall} %</td>
                <td><b>${s.f1} %</b></td>
                <td>${s.verdict === 'pass' ? '<span class="sm-pill ok">PASS</span>' : s.verdict === 'noisy' ? '<span class="sm-pill me">BRUYANTE</span>' : '<span class="sm-pill hi">' + esc(s.verdict.toUpperCase()) + '</span>'}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="sm-card">
        <div class="sm-card-h"><h2>Pipeline CI/CD Detection-as-Code Aurora (Git &rarr; Sentinelle SIEM)</h2><span class="sm-pill ok">pySigma v0.11</span></div>
        <div class="sm-val-steps">
          <div class="sm-val-step"><span class="sm-chk-dot">1</span><div><b>Lint YAML &amp; Schéma Sigma</b><div class="sm-tiny sm-muted">Vérifie <code>title</code>, <code>logsource</code>, <code>detection.condition</code> et les tags MITRE ATT&amp;CK.</div></div></div>
          <div class="sm-val-step"><span class="sm-chk-dot">2</span><div><b>Compilation pySigma &rarr; KQL</b><div class="sm-tiny sm-muted">Traduit automatiquement chaque règle vers le backend KQL / ECS d'Aurora.</div></div></div>
          <div class="sm-val-step"><span class="sm-chk-dot">3</span><div><b>Rejeu sur jeu d'événements (Backtest)</b><div class="sm-tiny sm-muted">Vérifie que les scénarios d'attaque déclenchent (Rappel) et que le bruit reste sous 30 % (Précision).</div></div></div>
          <div class="sm-val-step"><span class="sm-chk-dot">4</span><div><b>Déploiement contrôlé &amp; Revue</b><div class="sm-tiny sm-muted">Validation par un pair SOC sur Pull Request avant activation en production.</div></div></div>
        </div>
      </section>
    `;
  }

  function viewSoc() {
    const m = SM.socMetrics(L);
    const notes = L.shiftNotes || [
      { at: '08:00', author: 'MSSP N1 (Nuit)', text: 'RAS sur la tranche 00h-08h. Ingestion stable à 1 320 EPS. Sonde Centreon mon01 toujours bruyante sur R-003.' },
      { at: '14:15', author: 'adm-quentin', text: 'Revue trimestrielle NIS2 prévue avec Karim : vérifier la rétention Cold 365 j sur fw01 et proxy01.' },
    ];
    const slas = [
      { sev: 'Élevée (P1/P2)', target: '≤ 15 min', current: `${m.mttd} min`, ok: m.mttd <= 25, pct: Math.min(100, Math.round((m.mttd / 30) * 100)) },
      { sev: 'Moyenne (P3)', target: '≤ 120 min', current: '42 min', ok: true, pct: 35 },
      { sev: 'Faible (P4)', target: '≤ 24 h', current: '4 h 10', ok: true, pct: 18 },
    ];
    const raci = [
      { act: 'Surveillance 24/7 & triage N1/N2 des alertes', mssp: 'Responsable (R)', aurora: 'Informé (I)' },
      { act: 'Enrichissement Threat Intel & ouverture de ticket', mssp: 'Responsable (R)', aurora: 'Informé (I)' },
      { act: 'Révocation session Entra ID / Blocage IP fw01', mssp: 'Exécutant sur accord (C)', aurora: 'Approbateur (A)' },
      { act: 'Propriété des journaux, rétention NIS2 & budget', mssp: 'Consulté (C)', aurora: 'Responsable & Approbateur (R/A)' },
      { act: 'Maintenance des collecteurs (log01, WEF, NTP)', mssp: 'Informé (I)', aurora: 'Responsable (R)' },
      { act: 'Développement & revue Git des règles Sigma métier', mssp: 'Contributeur (C)', aurora: 'Approbateur (A)' },
    ];
    return `
      <div class="sm-head">
        <div>
          <h1>Exploitation SOC, SLA &amp; Gouvernance MSSP</h1>
          <p class="sm-sub">Pilotez les engagements MTTD/MTTR, la matrice RACI entre Aurora et le MSSP 24/7, et le journal de relève d'astreinte.</p>
        </div>
      </div>

      <div class="sm-grid2">
        <section class="sm-card">
          <div class="sm-card-h"><h2>Respect des SLA (MTTD / Prise en charge)</h2><span class="sm-pill ok">Contrat 2026</span></div>
          <div class="sm-sla-list">
            ${slas.map(s => `
              <div class="sm-sla-row">
                <div class="sm-sla-h"><b>${esc(s.sev)}</b><span class="sm-mono sm-tiny">Actuel : ${esc(s.current)} / Cible ${esc(s.target)}</span></div>
                <div class="sm-ueba-bar-wrap"><div class="sm-ueba-bar ${s.ok ? 'ok' : 'hi'}" style="width:${s.pct}%"></div></div>
              </div>`).join('')}
          </div>
          <h3>Comparatif des modèles d'exploitation</h3>
          <table class="sm-tbl">
            <thead><tr><th>Modèle</th><th>Couverture</th><th>Coût annuel</th><th>Pertinence Aurora (400 pers.)</th></tr></thead>
            <tbody>
              <tr><td><b>SOC 100 % interne</b></td><td>24/7 (6-8 ETP)</td><td>Élevé (600 k€+)</td><td><span class="sm-pill muted">Surdimensionné</span></td></tr>
              <tr><td><b>MSSP boîte noire</b></td><td>24/7</td><td>Modéré</td><td><span class="sm-pill me">Perte de maîtrise</span></td></tr>
              <tr><td><b>Hybride (SIEM interne + MSSP)</b></td><td>24/7</td><td>Optimisé</td><td><span class="sm-pill ok">Retenu par Aurora</span></td></tr>
            </tbody>
          </table>
        </section>

        <section class="sm-card">
          <div class="sm-card-h"><h2>Journal de relève d'astreinte (Shift Handover)</h2><span class="sm-muted sm-tiny">${notes.length} entrée(s)</span></div>
          <ul class="sm-tl">
            ${notes.map(n => `<li><span class="sm-mono">${esc(n.at)}</span> <b>${esc(n.author)}</b> — ${esc(n.text)}</li>`).join('')}
          </ul>
          <div class="sm-handover-form">
            <label class="sm-sr" for="sm-shift-note">Ajouter une note de relève</label>
            <input id="sm-shift-note" type="text" class="sm-inp" placeholder="Consigne pour l'équipe suivante (ex. surveiller IP 185.220.101.47)…" value="${esc(S.shiftInput || '')}" data-bind="shiftInput">
            <button type="button" class="sm-btn sm-btn-pri" data-act="addShiftNote">${ic('plus')}<span>Consigner</span></button>
          </div>
        </section>
      </div>

      <section class="sm-card">
        <div class="sm-card-h"><h2>Matrice RACI — Partage des responsabilités Aurora / MSSP</h2><span class="sm-tag">Gouvernance NIS2</span></div>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>Activité SOC / SIEM</th><th>MSSP 24/7</th><th>Équipe Infra Aurora</th></tr></thead>
            <tbody>
              ${raci.map(r => `<tr>
                <td><b>${esc(r.act)}</b></td>
                <td><span class="sm-tag">${esc(r.mssp)}</span></td>
                <td><span class="sm-tag">${esc(r.aurora)}</span></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function viewAudit() {
    const byTable = new Map();
    const byHost = new Map();
    for (const e of L.events) {
      byTable.set(e._table, (byTable.get(e._table) || 0) + 1);
      if (e.Host) byHost.set(e.Host, (byHost.get(e.Host) || 0) + 1);
    }
    const tableBars = Array.from(byTable.entries()).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, short: k.slice(0, 7), val: v }));
    const topHosts = Array.from(byHost.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const m = SM.socMetrics(L);
    return `
      <div class="sm-head">
        <div>
          <h1>Santé de la plateforme &amp; Audit d'ingestion</h1>
          <p class="sm-sub">Contrôlez la volumétrie par table, les hôtes les plus verbeux et la complétude de la journalisation Aurora.</p>
        </div>
      </div>

      <div class="sm-kpis">
        <div class="sm-kpi"><span class="sm-kpi-l">Sources actives</span><strong>${m.healthySources} / ${m.totalSources}</strong><small>Collecte nominale</small></div>
        <div class="sm-kpi"><span class="sm-kpi-l">Normalisation ECS</span><strong>${m.ecsSources} / ${m.totalSources}</strong><small>Tables mappées</small></div>
        <div class="sm-kpi"><span class="sm-kpi-l">Événements indexés</span><strong>${L.events.length}</strong><small>Fenêtre 12 h Aurora</small></div>
        <div class="sm-kpi"><span class="sm-kpi-l">Couverture ATT&amp;CK</span><strong>${m.coveredTechs.length} / ${Object.keys(SM.TECHNIQUES).length}</strong><small>Techniques actives</small></div>
      </div>

      <div class="sm-grid2">
        <section class="sm-card">
          <div class="sm-card-h"><h2>Répartition des événements par table</h2><span class="sm-muted sm-tiny">7 sources Aurora</span></div>
          ${renderBarChartSVG(tableBars, { aria: 'Répartition des événements par table' })}
        </section>
        <section class="sm-card">
          <div class="sm-card-h"><h2>Top hôtes producteurs de journaux</h2><span class="sm-muted sm-tiny">Détection de sources verbeuses</span></div>
          <table class="sm-tbl">
            <thead><tr><th>Hôte</th><th>Rôle</th><th>Événements</th><th>Action</th></tr></thead>
            <tbody>
              ${topHosts.map(([h, cnt]) => `<tr>
                <td class="sm-mono"><b>${esc(h)}</b></td>
                <td class="sm-tiny sm-muted">${esc((SM.HOSTS[h] || {}).role || 'Source cloud / externe')}</td>
                <td><b>${cnt}</b></td>
                <td><button type="button" class="sm-btn sm-btn-sm" data-act="pivotEntity" data-id="${esc(h)}">Inspecter</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </section>
      </div>

      <section class="sm-card">
        <div class="sm-card-h"><h2>Journal d'audit des actions administrateur SIEM (${L.ev.length})</h2><span class="sm-muted sm-tiny">Immuabilité &amp; traçabilité opérateur</span></div>
        <table class="sm-tbl">
          <thead><tr><th>Horodatage</th><th>Action</th><th>Détails</th></tr></thead>
          <tbody>
            ${L.ev.slice(-10).reverse().map(a => `<tr>
              <td class="sm-mono sm-tiny">${esc(fmtHMS(a.t))}</td>
              <td><span class="sm-tag">${esc(a.type)}</span></td>
              <td class="sm-mono sm-tiny">${esc(JSON.stringify(a).slice(0, 110))}</td>
            </tr>`).join('') || '<tr><td colspan="3" class="sm-empty">Aucune action enregistrée dans cette session.</td></tr>'}
          </tbody>
        </table>
      </section>

      <section class="sm-card">
        <div class="sm-card-h"><h2>Matrice de criticité des journaux Aurora (Plan de journalisation)</h2><span class="sm-tag">Référentiel ANSSI / NIS2</span></div>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>Source</th><th>Priorité SOC</th><th>Exigence transport</th><th>Détections clés couvertes</th><th>Rétention cible</th></tr></thead>
            <tbody>
              <tr><td><b>Windows Event Log (AD)</b></td><td><span class="sm-pill hi">Critique</span></td><td class="sm-mono sm-tiny">WEF / WinRM HTTPS</td><td class="sm-tiny">4625 spray, 4769 Kerberoasting, 7045 service, 1102 effacement</td><td class="sm-mono sm-tiny">30-90j Hot / 365j Cold</td></tr>
              <tr><td><b>Sysmon</b></td><td><span class="sm-pill hi">Critique</span></td><td class="sm-mono sm-tiny">WEF / Agent TLS</td><td class="sm-tiny">ID 1 PowerShell encodé, ID 3 C2, ID 10 LSASS, ID 22 DNS</td><td class="sm-mono sm-tiny">30-60j Hot / 365j Cold</td></tr>
              <tr><td><b>Entra ID / M365</b></td><td><span class="sm-pill hi">Critique</span></td><td class="sm-mono sm-tiny">API Graph HTTPS</td><td class="sm-tiny">Voyage impossible, connexion sans MFA, consentement OAuth</td><td class="sm-mono sm-tiny">90j Hot / 365j Cold</td></tr>
              <tr><td><b>Pare-feu PA-3410 (fw01)</b></td><td><span class="sm-pill me">Élevée</span></td><td class="sm-mono sm-tiny">Syslog TLS 6514</td><td class="sm-tiny">Exfiltration volumétrique, ports C2, mouvements inter-zones</td><td class="sm-mono sm-tiny">30j Hot / 365j Cold (filtré)</td></tr>
              <tr><td><b>Proxy HTTP (proxy01)</b></td><td><span class="sm-pill me">Élevée</span></td><td class="sm-mono sm-tiny">Syslog TLS 6514</td><td class="sm-tiny">POST vers domaines .xyz récents, User-Agent curl/script</td><td class="sm-mono sm-tiny">30j Hot / 365j Cold (filtré)</td></tr>
              <tr><td><b>Collecteur Linux (log01)</b></td><td><span class="sm-pill me">Élevée</span></td><td class="sm-mono sm-tiny">rsyslog TLS 6514</td><td class="sm-tiny">SSH bastion, sudo, auditd execve, santé systemd</td><td class="sm-mono sm-tiny">30-60j Hot / 365j Cold</td></tr>
              <tr><td><b>AWS CloudTrail</b></td><td><span class="sm-pill hi">Critique</span></td><td class="sm-mono sm-tiny">S3 + SQS chiffré</td><td class="sm-tiny">GetBucketPolicy, CreateAccessKey, désactivation CloudTrail</td><td class="sm-mono sm-tiny">90j Hot / 365j Cold</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function viewGuide() {
    const q = String(S.guideFilter || '').toLowerCase();
    const evRows = Object.entries(SM.EVENT_IDS).filter(([id, info]) =>
      !q || id.includes(q) || info.label.toLowerCase().includes(q) || info.src.toLowerCase().includes(q) || info.cat.toLowerCase().includes(q)
    );
    const kqlRef = [
      { op: 'where', kql: 'where EventID == 4625 and SourceIP != "10.10.20.12"', spl: 'search EventID=4625 SourceIP!="10.10.20.12"', desc: 'Filtre les événements dès le début du pipeline.' },
      { op: 'project', kql: 'project timestamp, User, SourceIP, Host', spl: 'table timestamp, User, SourceIP, Host', desc: 'Sélectionne et renomme les colonnes affichées.' },
      { op: 'extend', kql: 'extend heure = bin(timestamp, 1h)', spl: 'eval heure=relative_time(_time, "@h")', desc: 'Calcule une nouvelle colonne dérivée.' },
      { op: 'summarize', kql: 'summarize essais = count(), cibles = dcount(User) by SourceIP', spl: 'stats count as essais, dc(User) as cibles by SourceIP', desc: 'Agrège par clé (count, dcount, sum, avg, min, max, make_set).' },
      { op: 'bin()', kql: 'summarize total = count() by bin(@timestamp, 1h)', spl: 'timechart span=1h count', desc: 'Découpe l\'axe temporel en tranches régulières.' },
      { op: 'join', kql: 'SigninLogs | join kind=inner (Proxy | where BytesOut > 10000000) on User', spl: 'join type=inner User [search index=proxy BytesOut>10000000]', desc: 'Corrèle deux sources sur une colonne pivot.' },
      { op: 'sort / top', kql: 'sort by essais desc | take 10', spl: 'sort -essais | head 10', desc: 'Trie les résultats et limite le nombre de lignes.' },
    ];
    const ecsRef = [
      { concept: 'Horodatage UTC', ecs: '@timestamp', ocsf: 'time', win: 'TimeCreated', fw: 'receive_time', entra: 'CreatedDateTime' },
      { concept: 'Utilisateur', ecs: 'user.name', ocsf: 'actor.user.name', win: 'TargetUserName', fw: 'srcuser', entra: 'UserPrincipalName' },
      { concept: 'IP source', ecs: 'source.ip', ocsf: 'src_endpoint.ip', win: 'IpAddress', fw: 'src', entra: 'IPAddress' },
      { concept: 'IP destination', ecs: 'destination.ip', ocsf: 'dst_endpoint.ip', win: 'DestinationIp', fw: 'dst', entra: '—' },
      { concept: 'Hôte / Machine', ecs: 'host.name', ocsf: 'device.hostname', win: 'Computer', fw: 'device_name', entra: 'DeviceDetail' },
      { concept: 'Résultat', ecs: 'event.outcome', ocsf: 'status', win: 'Status / 4624-4625', fw: 'action', entra: 'ResultType' },
      { concept: 'Ligne de commande', ecs: 'process.command_line', ocsf: 'process.cmd_line', win: 'CommandLine', fw: '—', entra: '—' },
    ];
    return `
      <div class="sm-head">
        <div>
          <h1>Référentiel Analyste SOC — Aurora</h1>
          <p class="sm-sub">Aide-mémoire opérationnel : Event IDs Windows &amp; Sysmon, syntaxe KQL / SPL et table de correspondance ECS / OCSF.</p>
        </div>
        <div class="sm-filters">
          <input type="search" class="sm-inp" placeholder="Filtrer Event ID (ex. 4625, Sysmon)…" value="${esc(S.guideFilter || '')}" data-bind="guideFilter" data-rerender="1" aria-label="Filtrer les Event IDs">
        </div>
      </div>

      <section class="sm-card">
        <h2>Event IDs Windows &amp; Sysmon prioritaires (${evRows.length})</h2>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>Event ID</th><th>Source</th><th>Catégorie</th><th>Signification</th><th></th></tr></thead>
            <tbody>
              ${evRows.map(([id, info]) => `<tr>
                <td class="sm-mono"><b>${esc(id)}</b></td>
                <td><span class="sm-tag">${esc(info.src)}</span></td>
                <td class="sm-mono sm-tiny">${esc(info.cat)}</td>
                <td>${esc(info.label)}</td>
                <td><button type="button" class="sm-btn sm-btn-sm" data-act="pivotEventId" data-id="${esc(info.src)}::${esc(id)}">Chasser</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="sm-card">
        <h2>Opérateurs KQL &amp; équivalents Splunk SPL</h2>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>Opérateur</th><th>KQL (Sentinelle / Sentinel)</th><th>Splunk SPL</th><th>Usage</th></tr></thead>
            <tbody>
              ${kqlRef.map(r => `<tr>
                <td><b>${esc(r.op)}</b></td>
                <td class="sm-mono sm-tiny">${esc(r.kql)}</td>
                <td class="sm-mono sm-tiny">${esc(r.spl)}</td>
                <td class="sm-tiny sm-muted">${esc(r.desc)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="sm-card">
        <h2>Table de normalisation ECS vs OCSF</h2>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>Concept</th><th>ECS</th><th>OCSF</th><th>Windows</th><th>Pare-feu</th><th>Entra ID</th></tr></thead>
            <tbody>
              ${ecsRef.map(r => `<tr>
                <td><b>${esc(r.concept)}</b></td>
                <td class="sm-mono">${esc(r.ecs)}</td>
                <td class="sm-mono">${esc(r.ocsf)}</td>
                <td class="sm-mono sm-tiny">${esc(r.win)}</td>
                <td class="sm-mono sm-tiny">${esc(r.fw)}</td>
                <td class="sm-mono sm-tiny">${esc(r.entra)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="sm-card">
        <h2>Commandes Linux du collecteur log01 (Aide-mémoire terminal)</h2>
        <div class="sm-tbl-wrap">
          <table class="sm-tbl">
            <thead><tr><th>Commande</th><th>Usage opérationnel sur log01</th></tr></thead>
            <tbody>
              <tr><td class="sm-mono">journalctl -u rsyslog -p err</td><td>Affiche les erreurs du démon rsyslog (ex. refus UDP 514, erreur certificat TLS).</td></tr>
              <tr><td class="sm-mono">rsyslogd -N1</td><td>Valide la syntaxe de <code>/etc/rsyslog.conf</code> et <code>/etc/rsyslog.d/*.conf</code> avant redémarrage.</td></tr>
              <tr><td class="sm-mono">systemctl restart rsyslog</td><td>Redémarre le transfert chiffré TLS 6514 vers Sentinelle SIEM.</td></tr>
              <tr><td class="sm-mono">chronyc tracking / sources</td><td>Contrôle la dérive horaire (System time) et les serveurs NTP internes <code>ntp1.aurora.local</code>.</td></tr>
              <tr><td class="sm-mono">openssl s_client -connect siem.aurora-sport.fr:6514</td><td>Vérifie la poignée de main TLS 1.3 et la chaîne de confiance CA Aurora.</td></tr>
              <tr><td class="sm-mono">logger "Test collecte TLS Aurora"</td><td>Génère un événement syslog de test immédiatement traçable dans la table <code>Syslog</code>.</td></tr>
              <tr><td class="sm-mono">siem-cli status / siem-cli kql "..."</td><td>Vérifie la santé du collecteur ou lance une requête KQL depuis le terminal Linux.</td></tr>
              <tr><td class="sm-mono">auditctl -l / tcpdump</td><td>Liste les règles auditd actives ou vérifie le trafic chiffré sur le port 6514/TCP.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  // =================================================================== Modales accessibles
  function renderModal() {
    if (!S.modal) return '';
    const { kind, data } = S.modal;
    let title = '', body = '', foot = '';
    if (kind === 'newRule') {
      title = 'Créer une règle de détection KQL';
      body = `
        <label class="sm-fld"><span>Nom de la règle</span><input type="text" class="sm-inp" data-f="name" value="${esc(S.form.name || '')}" placeholder="Ex. Kerberoasting RC4-HMAC"></label>
        <div class="sm-row2">
          <label class="sm-fld"><span>Sévérité</span><select class="sm-sel" data-f="severity"><option>Élevée</option><option>Moyenne</option><option>Faible</option></select></label>
          <label class="sm-fld"><span>Technique MITRE</span><input type="text" class="sm-inp" data-f="technique" value="${esc(S.form.technique || 'T1558.003')}"></label>
        </div>
        <label class="sm-fld"><span>Requête KQL</span><textarea class="sm-kql-ta" rows="4" data-f="kql">${esc(S.form.kql || S.kqlText)}</textarea></label>`;
      foot = `<button type="button" class="sm-btn" data-act="closeModal">Annuler</button><button type="button" class="sm-btn sm-btn-pri" data-act="saveRule">Créer et activer</button>`;
    } else if (kind === 'sigma') {
      title = 'Importer & convertir une règle Sigma (YAML → KQL)';
      body = `
        <div class="sm-chips">${SIGMA_TEMPLATES.map((t, i) => `<button type="button" class="sm-chip" data-act="sigmaTpl" data-id="${i}">${esc(t.name)}</button>`).join('')}</div>
        <label class="sm-fld"><span>Règle Sigma YAML</span><textarea class="sm-kql-ta" rows="8" data-f="yaml">${esc(S.form.yaml || SIGMA_TEMPLATES[0].yaml)}</textarea></label>`;
      foot = `<button type="button" class="sm-btn" data-act="closeModal">Annuler</button><button type="button" class="sm-btn sm-btn-pri" data-act="importSigma">Convertir &amp; déployer</button>`;
    } else if (kind === 'tune') {
      const r = L.rules.find(x => x.id === data.id);
      title = `Affiner la règle ${r.id} — ${r.name}`;
      body = `
        <p class="sm-muted">Ajoutez une exclusion ciblée (compte de service ou IP de sonde interne) pour éliminer les faux positifs sans désactiver la détection.</p>
        <label class="sm-fld"><span>Requête KQL actuelle</span><textarea class="sm-kql-ta" rows="3" data-f="kql">${esc(S.form.kql != null ? S.form.kql : r.kql)}</textarea></label>
        <label class="sm-fld"><span>Exclure un compte ou une IP (ex. svc-backup, svc-centreon, 10.10.20.12)</span><input type="text" class="sm-inp" data-f="exclusion" value="${esc(S.form.exclusion || '')}"></label>`;
      foot = `<button type="button" class="sm-btn" data-act="closeModal">Annuler</button><button type="button" class="sm-btn sm-btn-pri" data-act="saveTune" data-id="${esc(r.id)}">Enregistrer l'affinage</button>`;
    } else if (kind === 'fp') {
      title = `Qualifier ${data.id} en Faux Positif`;
      body = `<label class="sm-fld"><span>Motif documenté (traçabilité SOC)</span><input type="text" class="sm-inp" data-f="reason" value="${esc(S.form.reason || '')}" placeholder="Ex. Script planifié svc-backup / Sonde Centreon mon01"></label>`;
      foot = `<button type="button" class="sm-btn" data-act="closeModal">Annuler</button><button type="button" class="sm-btn sm-btn-pri" data-act="saveFp" data-id="${esc(data.id)}">Confirmer Faux Positif</button>`;
    } else if (kind === 'newInc') {
      title = 'Ouvrir un incident corrélé';
      body = `
        <label class="sm-fld"><span>Titre de l'incident</span><input type="text" class="sm-inp" data-f="title" value="${esc(S.form.title || '')}" placeholder="Ex. Compromission compte t.durand & exfiltration"></label>
        <label class="sm-fld"><span>Sévérité</span><select class="sm-sel" data-f="severity"><option>Élevée</option><option>Moyenne</option><option>Faible</option></select></label>`;
      foot = `<button type="button" class="sm-btn" data-act="closeModal">Annuler</button><button type="button" class="sm-btn sm-btn-pri" data-act="saveInc">Ouvrir l'incident</button>`;
    } else if (kind === 'exportKql') {
      const res = S.kqlRes || { cols: [], rows: [] };
      const csv = [res.cols.join(','), ...res.rows.slice(0, 25).map(r => res.cols.map(c => JSON.stringify(r[c] == null ? '' : r[c])).join(','))].join('\n');
      title = `Exporter les résultats KQL (${res.rows.length} ligne(s))`;
      body = `
        <p class="sm-muted">Aperçu CSV des 25 premières lignes (prêt pour pièce jointe d'incident ou post-mortem).</p>
        <pre class="sm-json sm-json-sm">${esc(csv || '(aucun résultat à exporter)')}</pre>`;
      foot = `<button type="button" class="sm-btn sm-btn-pri" data-act="closeModal">Fermer</button>`;
    } else if (kind === 'report') {
      const m = SM.socMetrics(L);
      title = 'Rapport exécutif SOC — Aurora';
      body = `
        <div class="sm-rep-box">
          <p class="sm-muted">Synthèse prête à transmettre à Karim (DSI) — état courant du SIEM Aurora.</p>
          <dl class="sm-dl">
            <div><dt>Débit d'ingestion</dt><dd>${m.totalEps} EPS (${m.ret.totalGbDay} Go/j)</dd></div>
            <div><dt>MTTD moyen</dt><dd>${m.mttd} min (objectif &le; ${L.mttdTargetMin} min)</dd></div>
            <div><dt>Couverture MITRE ATT&amp;CK</dt><dd>${m.coveredTechs.length} / ${Object.keys(SM.TECHNIQUES).length} techniques</dd></div>
            <div><dt>Coût mensuel / NIS2</dt><dd>${m.ret.monthlyCost} € (${m.ret.nis2Ok ? 'Conforme NIS2' : 'Non conforme'})</dd></div>
          </dl>
          ${renderNis2Checklist(m.nis2Checks)}
        </div>`;
      foot = `<button type="button" class="sm-btn sm-btn-pri" data-act="closeModal">Fermer</button>`;
    }
    return `
      <div class="sm-backdrop" data-act="closeModal">
        <div class="sm-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}" data-stop="1">
          <div class="sm-modal-h"><h2>${esc(title)}</h2><button type="button" class="sm-x" aria-label="Fermer" data-act="closeModal">${ic('x')}</button></div>
          <div class="sm-modal-b">${body}</div>
          <div class="sm-modal-f">${foot}</div>
        </div>
      </div>`;
  }

  // =================================================================== Rendu global
  function render() {
    const openCount = L.alerts.filter(a => a.status === 'open').length;
    const views = { home: viewHome, search: viewSearch, hunt: viewHunt, rules: viewRules, alerts: viewAlerts, incidents: viewIncidents, sources: viewSources, ueba: viewUEBA, graph: viewGraph, dac: viewDaC, soc: viewSoc, audit: viewAudit, retention: viewRetention, guide: viewGuide };
    root.innerHTML = `
      <aside class="sm-side" aria-label="Navigation Sentinelle SIEM">
        <div class="sm-brand">${ic('shield')}<span>Sentinelle <b>SIEM</b></span></div>
        <nav class="sm-nav">
          ${NAV.map(([id, lbl, icon]) => `
            <button type="button" class="sm-nav-btn ${S.route === id ? 'is-on' : ''}" data-nav="${id}">
              ${ic(icon)}<span>${esc(lbl)}</span>
              ${id === 'alerts' && openCount ? `<span class="sm-badge">${openCount}</span>` : ''}
            </button>`).join('')}
        </nav>
        <div class="sm-side-foot">
          <div class="sm-tiny sm-muted">Tenant : <b>aurora-sport.fr</b></div>
          <div class="sm-tiny sm-muted">Opérateur : <code>adm-quentin</code></div>
        </div>
      </aside>
      <main class="sm-main">${(views[S.route] || viewHome)()}</main>
      ${renderModal()}
    `;
  }

  // =================================================================== Gestion des événements UI
  root.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]');
    if (nav) { go(nav.dataset.nav); return; }
    const actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    if (actEl.classList.contains('sm-backdrop') && e.target !== actEl) return;
    const a = actEl.dataset.act, id = actEl.dataset.id;

    try {
      if (a === 'closeModal') { S.modal = null; S.form = {}; render(); }
      else if (a === 'openModal') { S.modal = { kind: id, data: {} }; S.form = {}; render(); }
      else if (a === 'snippet') { const sn = KQL_SNIPPETS[Number(id)]; if (sn) { runSearch(sn.q, true); render(); } }
      else if (a === 'runKql') { runSearch(S.kqlText, true); render(); }
      else if (a === 'selRule') { S.selRule = id; render(); }
      else if (a === 'selGraph') { S.selGraphNode = id; render(); }
      else if (a === 'selNb') { S.selNb = id; render(); }
      else if (a === 'addShiftNote') {
        const txt = String(S.shiftInput || '').trim();
        if (!txt) throw new Error('Saisissez une note de relève avant de consigner.');
        L.shiftNotes = L.shiftNotes || [
          { at: '08:00', author: 'MSSP N1 (Nuit)', text: 'RAS sur la tranche 00h-08h. Ingestion stable à 1 320 EPS.' },
        ];
        L.shiftNotes.unshift({ at: fmtHMS(L.now).slice(0, 5), author: 'adm-quentin', text: txt });
        S.shiftInput = '';
        SM.logEv(L, 'soc.shift_note', { text: txt });
        ctx.changed && ctx.changed(); render();
        toast('Note consignée dans le journal de relève SOC.');
      }
      else if (a === 'runNbStep') {
        const [nbId, idx] = id.split('::');
        const nb = SM.HUNT_NOTEBOOKS.find(n => n.id === nbId);
        if (nb && nb.steps[Number(idx)]) { runSearch(nb.steps[Number(idx)].kql, true); go('search'); }
      }
      else if (a === 'openRuleInSearch') {
        const r = L.rules.find(x => x.id === id);
        if (r) { runSearch(r.kql, true); go('search'); }
      } else if (a === 'runHist') {
        const h = L.kqlHistory[Number(id)];
        if (h) { runSearch(h.query, false); render(); }
      } else if (a === 'pivotEntity') {
        const q = `AllEvents\n| where user.name == "${id}" or source.ip == "${id}" or host.name == "${id}"\n| project @timestamp, event.dataset, event.action, user.name, source.ip, host.name`;
        runSearch(q, true); go('search');
      } else if (a === 'pivotEventId') {
        const [tbl, eid] = id.split('::');
        runSearch(`${tbl}\n| where EventID == ${eid}\n| take 25`, true); go('search');
      } else if (a === 'addGroupBy') {
        const base = S.kqlText.split('|')[0].trim() || 'AllEvents';
        runSearch(`${base}\n| summarize total = count() by ${id}\n| sort by total desc`, true); render();
      }
      else if (a === 'kqlTab') { S.kqlTab = id; render(); }
      else if (a === 'selKqlRow') { S.kqlSelRow = Number(id); render(); }
      else if (a === 'promoteRule') { S.modal = { kind: 'newRule', data: {} }; S.form = { kql: S.kqlText }; render(); }
      else if (a === 'sigmaTpl') { const t = SIGMA_TEMPLATES[Number(id)]; S.form.yaml = t.yaml; S.form.tactic = t.tactic; S.form.technique = t.technique; render(); }
      else if (a === 'saveRule') {
        const r = SM.act(L, 'rule.create', { name: S.form.name, kql: S.form.kql || S.kqlText, severity: S.form.severity || 'Élevée', technique: S.form.technique || 'T1558.003' });
        S.modal = null; S.form = {}; ctx.changed && ctx.changed(); render();
        toast(`Règle ${r.id} créée (${r.hits} événement(s) détecté(s)).`);
      } else if (a === 'importSigma') {
        const conv = SM.sigmaToKQL(S.form.yaml || SIGMA_TEMPLATES[0].yaml);
        const r = SM.act(L, 'rule.create', { name: conv.title, kql: conv.kql, severity: conv.severity, sigma: S.form.yaml, tactic: S.form.tactic || 'TA0006', technique: S.form.technique || 'T1558.003' });
        S.modal = null; S.form = {}; ctx.changed && ctx.changed(); render();
        toast(`Sigma convertie et déployée : ${r.id} (${r.hits} hit(s)).`);
      } else if (a === 'toggleRule') {
        const r = L.rules.find(x => x.id === id);
        SM.act(L, 'rule.update', { id, enabled: !r.enabled });
        ctx.changed && ctx.changed(); render();
      } else if (a === 'tuneRule') {
        S.modal = { kind: 'tune', data: { id } }; S.form = {}; render();
      } else if (a === 'saveTune') {
        SM.act(L, 'rule.update', { id, kql: S.form.kql, exclusion: S.form.exclusion });
        S.modal = null; S.form = {}; ctx.changed && ctx.changed(); render();
        toast(`Règle ${id} affinée.`);
      } else if (a === 'openAlert') { S.selAlert = id; go('alerts'); }
      else if (a === 'selAlert') { S.selAlert = id; render(); }
      else if (a === 'resetAlertFilters') { S.alertFilterSev = 'all'; S.alertFilterSt = 'all'; render(); }
      else if (a === 'alertAck') { SM.act(L, 'alert.status', { id, status: 'ack' }); ctx.changed && ctx.changed(); render(); toast(`Alerte ${id} acquittée.`); }
      else if (a === 'alertFpModal') { S.modal = { kind: 'fp', data: { id } }; S.form = {}; render(); }
      else if (a === 'saveFp') {
        SM.act(L, 'alert.status', { id, status: 'fp', fpReason: S.form.reason || 'Activité légitime vérifiée' });
        S.modal = null; S.form = {}; ctx.changed && ctx.changed(); render();
        toast(`Alerte ${id} classée faux positif.`);
      } else if (a === 'alertPromote') {
        const al = L.alerts.find(x => x.id === id);
        const inc = SM.act(L, 'incident.create', { title: `Incident : ${al.title} (${al.entity})`, severity: al.severity, alertIds: [al.id], entities: [al.entity, al.host] });
        S.selIncident = inc.id; ctx.changed && ctx.changed(); go('incidents');
        toast(`Incident ${inc.id} ouvert.`);
      } else if (a === 'saveInc') {
        const inc = SM.act(L, 'incident.create', { title: S.form.title, severity: S.form.severity || 'Élevée' });
        S.selIncident = inc.id; S.modal = null; S.form = {}; ctx.changed && ctx.changed(); render();
        toast(`Incident ${inc.id} créé.`);
      } else if (a === 'selInc') { S.selIncident = id; render(); }
      else if (a === 'runPb') {
        const [incId, pbId] = id.split('::');
        SM.act(L, 'playbook.run', { incidentId: incId, playbookId: pbId });
        ctx.changed && ctx.changed(); render();
        toast(`Playbook ${pbId} exécuté.`);
      } else if (a === 'incStatus') {
        const [incId, status] = id.split('::');
        SM.act(L, 'incident.status', { id: incId, status });
        ctx.changed && ctx.changed(); render();
        toast(`Incident ${incId} passé à « ${status} ».`);
      } else if (a === 'selSrc') { S.selSource = id; render(); }
      else if (a === 'toggleEcs') {
        const s = L.sources.find(x => x.id === id);
        SM.act(L, 'source.update', { id, ecs: !s.ecs });
        ctx.changed && ctx.changed(); render();
        toast(`Parseur ECS ${!s.ecs ? 'désactivé' : 'activé'} sur ${s.name}.`);
      } else if (a === 'toggleNoise') {
        const s = L.sources.find(x => x.id === id);
        SM.act(L, 'source.update', { id, noisyFilter: !s.noisyFilter });
        ctx.changed && ctx.changed(); render();
      }
    } catch (err) {
      toast(esc(err.message), 'err');
    }
  });

  root.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.bind) { S[t.dataset.bind] = t.value; if (t.dataset.rerender) render(); }
    if (t.dataset.f) S.form[t.dataset.f] = t.value;
  });

  root.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.bind && t.dataset.rerender) { S[t.dataset.bind] = t.value; render(); }
    if (t.dataset.f) S.form[t.dataset.f] = t.value;
    if (t.dataset.ret) {
      const [sid, field] = t.dataset.ret.split(':');
      SM.act(L, 'source.update', { id: sid, [field]: Number(t.value) });
      ctx.changed && ctx.changed(); render();
    }
  });

  root.addEventListener('keydown', e => {
    if (e.key === 'Escape' && S.modal) { S.modal = null; S.form = {}; render(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && e.target.id === 'sm-kql-input') {
      e.preventDefault(); runSearch(S.kqlText, true); render();
    }
  });

  // Synchronisation automatique si le terminal log01 modifie L
  let lastOps = L.ops.length;
  const timer = setInterval(() => {
    if (!root.isConnected) { clearInterval(timer); return; }
    if (L.ops.length !== lastOps) {
      lastOps = L.ops.length;
      const a = document.activeElement;
      if (!(a && root.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) render();
    }
  }, 1000);

  runSearch(S.kqlText, false);
  render();
  return {
    go: route => go(route),
    destroy: () => clearInterval(timer),
  };
}

SM.mountSIEM = mountSIEM;
})(typeof window !== 'undefined' ? window : globalThis);
