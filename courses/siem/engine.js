/* Uptime · Journaux et SIEM — Terminal collecteur Linux (log01.aurora.local : rsyslog, journalctl,
   systemctl, chronyc, timedatectl, openssl, Azure CLI « az ») et adaptateur G.ENGINE.
   Partage l'état L avec la console Microsoft Sentinel (portail Microsoft Defender). */
(function (G) {
'use strict';
const SM = G.SM;
const { fmtSyslogT, fmtHMS, deepClone } = SM.util;

// ===================================================================== Parseur shell simplifié (guillemets, pipes, redirections)
function splitPipes(line) {
  const out = []; let cur = '', q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { cur += c; if (c === q && line[i - 1] !== '\\') q = null; continue; }
    if (c === '"' || c === '\'') { q = c; cur += c; continue; }
    if (c === '|') { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function tokenize(str) {
  const out = []; let i = 0;
  while (i < str.length) {
    while (i < str.length && /\s/.test(str[i])) i++;
    if (i >= str.length) break;
    if (str[i] === '>' && str[i + 1] === '>') { out.push({ v: '>>', op: true }); i += 2; continue; }
    if (str[i] === '>') { out.push({ v: '>', op: true }); i++; continue; }
    let v = '', q = null;
    while (i < str.length) {
      const c = str[i];
      if (q) {
        if (c === q) { q = null; i++; continue; }
        if (c === '\\' && q === '"' && i + 1 < str.length) { v += str[++i]; i++; continue; }
        v += c; i++; continue;
      }
      if (c === '"' || c === '\'') { q = c; i++; continue; }
      if (/\s/.test(c) || c === '>') break;
      v += c; i++;
    }
    out.push({ v });
  }
  return out;
}

function resolvePath(cwd, p) {
  if (!p) return cwd;
  if (p === '~') return '/home/quentin';
  let full = p.startsWith('/') ? p : (cwd === '/' ? '/' + p : cwd + '/' + p);
  const parts = [];
  for (const seg of full.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return '/' + parts.join('/');
}

// ===================================================================== Commandes Linux du collecteur log01
const CMDS = [
  'auditctl', 'ausearch', 'az', 'cat', 'cd', 'chronyc', 'clear', 'date', 'df', 'echo', 'free',
  'grep', 'head', 'help', 'hostname', 'journalctl', 'logger', 'logrotate', 'ls', 'man',
  'openssl', 'ps', 'pwd', 'rsyslogd', 'sed', 'ss', 'stat', 'systemctl',
  'tail', 'tcpdump', 'tee', 'timedatectl', 'uptime', 'wc', 'whoami',
];

// ===================================================================== Azure CLI (az) : Log Analytics, Microsoft Sentinel, DCR, Graph
const AZ = SM.AZ;
const SEV_AZ = { 'Élevée': 'High', 'Moyenne': 'Medium', 'Faible': 'Low', 'Informative': 'Informational' };
const SEV_FR = { high: 'Élevée', medium: 'Moyenne', low: 'Faible', informational: 'Informative' };
const INC_ST = { new: 'New', investigating: 'Active', contained: 'Active', closed: 'Closed' };
const AL_ST = { open: 'new', ack: 'inProgress', fp: 'resolved', closed: 'resolved' };
const PB_LA = { 'PB-01': 'pb-enrichissement-ti', 'PB-02': 'pb-revoquer-sessions-entra', 'PB-03': 'pb-bloquer-ip-fw01', 'PB-04': 'pb-isoler-poste-edr' };
const SHORT = { '-g': '--resource-group', '-n': '--name', '-o': '--output', '-t': '--timespan', '-h': '--help' };
const wsPath = () => `/subscriptions/${AZ.subId}/resourceGroups/${AZ.rg}/providers/Microsoft.OperationalInsights/workspaces/${AZ.ws}`;
const siPath = () => `${wsPath()}/providers/Microsoft.SecurityInsights`;
const azErr = m => `ERROR: ${m}`;

// Commandes connues (chemin le plus long d'abord) -> utilisé aussi pour la complétion
const AZ_CMDS = [
  'login', 'account show', 'account list', 'configure', 'version', 'rest',
  'monitor log-analytics query', 'monitor log-analytics workspace show', 'monitor log-analytics workspace list',
  'monitor log-analytics workspace table list', 'monitor log-analytics workspace table show', 'monitor log-analytics workspace table update',
  'monitor log-analytics workspace saved-search create', 'monitor log-analytics workspace saved-search list', 'monitor log-analytics workspace saved-search show',
  'monitor data-collection rule list', 'monitor data-collection rule show', 'monitor data-collection rule update',
  'sentinel alert-rule list', 'sentinel alert-rule show', 'sentinel alert-rule create', 'sentinel alert-rule update',
  'sentinel incident list', 'sentinel incident show', 'sentinel incident create', 'sentinel incident update', 'sentinel incident run-playbook',
  'sentinel incident relation create', 'sentinel incident relation list',
  'sentinel data-connector list', 'sentinel watchlist list', 'logic workflow list', 'logic workflow show',
];
const AZ_GROUPS = {
  '': ['account', 'configure', 'login', 'logic', 'monitor', 'rest', 'sentinel', 'version'],
  monitor: ['data-collection', 'log-analytics'], 'monitor log-analytics': ['query', 'workspace'],
  'monitor log-analytics workspace': ['list', 'saved-search', 'show', 'table'], 'monitor log-analytics workspace table': ['list', 'show', 'update'],
  'monitor log-analytics workspace saved-search': ['create', 'list', 'show'], 'monitor data-collection': ['rule'], 'monitor data-collection rule': ['list', 'show', 'update'],
  sentinel: ['alert-rule', 'data-connector', 'incident', 'watchlist'], 'sentinel alert-rule': ['create', 'list', 'show', 'update'],
  'sentinel incident': ['create', 'list', 'relation', 'run-playbook', 'show', 'update'], 'sentinel incident relation': ['create', 'list'],
  'sentinel data-connector': ['list'], 'sentinel watchlist': ['list'], logic: ['workflow'], 'logic workflow': ['list', 'show'], account: ['list', 'show'],
};
const AZ_DESC = {
  account: 'Manage Azure subscription information.', configure: 'Manage Azure CLI configuration.', login: 'Log in to Azure.',
  logic: 'Manage Logic Apps (playbooks Microsoft Sentinel).', monitor: 'Manage the Azure Monitor Service.', rest: 'Invoke a custom request.',
  sentinel: 'Manage Security Insight (Microsoft Sentinel).', version: 'Show the versions of Azure CLI modules and extensions.',
  'data-collection': 'Manage data collection rules.', 'log-analytics': 'Manage Azure log analytics.', query: 'Query a Log Analytics workspace.',
  workspace: 'Manage Azure log analytics workspace.', table: 'Manage tables for log analytics workspace.', 'saved-search': 'Manage saved search for log analytics workspace.',
  rule: 'Manage data collection rules.', 'alert-rule': 'Manage alert rule with Microsoft Sentinel.', incident: 'Manage incident with Microsoft Sentinel.',
  'data-connector': 'Manage data connector with Microsoft Sentinel.', watchlist: 'Manage watchlist with Microsoft Sentinel.', relation: 'Manage incident relation.',
  'run-playbook': 'Run a playbook on an incident.', workflow: 'Manage workflow.', list: 'List resources.', show: 'Show a resource.', create: 'Create a resource.', update: 'Update a resource.',
};

function parseAzArgs(toks) {
  const path = []; let i = 0;
  while (i < toks.length && !toks[i].startsWith('-')) path.push(toks[i++]);
  const o = {};
  while (i < toks.length) {
    let k = toks[i];
    if (k.startsWith('--') && k.includes('=')) { const j = k.indexOf('='); o[k.slice(0, j)] = k.slice(j + 1); i++; continue; }
    if (SHORT[k]) k = SHORT[k];
    const nx = toks[i + 1];
    if (nx != null && !/^--?[a-zA-Z]/.test(nx)) { o[k] = o[k] != null && k === '--defaults' ? o[k] + ' ' + nx : nx; i += 2; while (k === '--defaults' && toks[i] && !toks[i].startsWith('-')) { o[k] += ' ' + toks[i]; i++; } }
    else { o[k] = true; i++; }
  }
  return { path, o };
}

// Syntaxe abrégée Azure CLI ({clé:valeur,...}, [..]) ou JSON -> objet
function parseShorthand(str) {
  const s = String(str || '').trim();
  try { return JSON.parse(s); } catch (e) { /* abrégé */ }
  let i = 0;
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const val = () => {
    ws();
    if (s[i] === '{') { i++; const ob = {}; ws(); if (s[i] === '}') { i++; return ob; } for (;;) { ws(); let k = ''; while (i < s.length && s[i] !== ':' && s[i] !== '=') k += s[i++]; i++; ob[k.trim()] = val(); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === '}') { i++; break; } if (i >= s.length) break; } return ob; }
    if (s[i] === '[') { i++; const arr = []; ws(); if (s[i] === ']') { i++; return arr; } for (;;) { arr.push(val()); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === ']') { i++; break; } if (i >= s.length) break; } return arr; }
    if (s[i] === '"' || s[i] === '\'') { const q = s[i++]; let v = ''; while (i < s.length && s[i] !== q) { if (s[i] === '\\' && s[i + 1] === q) { v += q; i += 2; continue; } v += s[i++]; } i++; return v; }
    let v = ''; while (i < s.length && !/[,}\]]/.test(s[i])) v += s[i++];
    v = v.trim(); if (v === 'true') return true; if (v === 'false') return false; if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v); return v;
  };
  const out = val();
  if (out == null || typeof out !== 'object') throw new Error('invalid shorthand syntax');
  return out;
}
const pick = (ob, ...keys) => { for (const k of keys) if (ob && ob[k] != null) return ob[k]; return undefined; };
const capFirst = k => k ? k[0].toUpperCase() + k.slice(1) : k;

function jmes(v, q) {
  if (!q || q === true) return v;
  const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
  const om = /^\{(.+)\}$/.exec(q);
  if (om && v && !Array.isArray(v)) { const r = {}; for (const [a, b] of om[1].split(',').map(x => x.split(':').map(y => y.trim()))) r[a] = get(v, b || a); return r; }
  const m = /^([\w.]*)\[\](?:\.(.+))?$/.exec(q);
  if (m) {
    const arr = m[1] ? get(v, m[1]) : v;
    if (!Array.isArray(arr)) return null;
    const proj = m[2] || '';
    const pm = /^\{(.+)\}$/.exec(proj);
    if (pm) { const fs = pm[1].split(',').map(x => x.split(':').map(y => y.trim())); return arr.map(o => { const r = {}; for (const [a, b] of fs) r[a] = get(o, b || a); return r; }); }
    return proj ? arr.map(o => get(o, proj)) : arr;
  }
  return get(v, q);
}
function fmtAz(v, o) {
  if (o['--query']) v = jmes(v, o['--query']);
  const out = String(o['--output'] || 'json').toLowerCase();
  if (out === 'none') return '';
  if (v === undefined || v === null) return out === 'json' || out === 'jsonc' ? 'null' : '';
  if (out === 'tsv') {
    const line = x => (x && typeof x === 'object') ? Object.values(x).filter(y => y == null || typeof y !== 'object').map(y => y == null ? '' : String(y)).join('\t') : String(x);
    return Array.isArray(v) ? v.map(line).join('\n') : line(v);
  }
  if (out === 'table') {
    const rows = (Array.isArray(v) ? v : [v]).filter(x => x != null);
    if (!rows.length) return '';
    if (typeof rows[0] !== 'object') return ['Result', '--------', ...rows.map(String)].join('\n');
    const cols = []; for (const r of rows) for (const k of Object.keys(r)) if (!cols.includes(k) && (r[k] == null || typeof r[k] !== 'object')) cols.push(k);
    const cell = (r, c) => r[c] == null ? '' : String(r[c]);
    const w = cols.map(c => Math.min(60, Math.max(capFirst(c).length, ...rows.map(r => cell(r, c).length))));
    const fit = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t).padEnd(n);
    return [cols.map((c, i) => fit(capFirst(c), w[i])).join('  ').trimEnd(), w.map(n => '-'.repeat(n)).join('  '), ...rows.map(r => cols.map((c, i) => fit(cell(r, c), w[i])).join('  ').trimEnd())].join('\n');
  }
  return JSON.stringify(v, null, 2);
}

const findRule = (L, k) => L.rules.find(r => r.id === k || r.armName === k);
const findInc = (L, k) => L.incidents.find(i => i.id === k || i.armName === k || String(i.number) === String(k));
const ruleJson = r => ({
  id: `${siPath()}/alertRules/${r.armName || r.id}`, name: r.armName || r.id, kind: 'Scheduled',
  displayName: r.name, enabled: r.enabled, severity: SEV_AZ[r.severity] || 'Medium', query: r.kql,
  queryFrequency: 'PT1H', queryPeriod: `PT${Math.max(1, Math.round((r.windowMin || 60) / 60))}H`, triggerOperator: 'GreaterThan', triggerThreshold: 0,
  suppressionDuration: 'PT5H', suppressionEnabled: false,
  tactics: [((SM.MITRE[r.tactic] || {}).name || 'CredentialAccess').replace(/\s/g, '')], techniques: [String(r.technique || '').split('.')[0]],
  type: 'Microsoft.SecurityInsights/alertRules',
});
const incJson = (L, i) => ({
  id: `${siPath()}/incidents/${i.armName || i.id}`, name: i.armName || i.id, incidentNumber: Number(i.id.replace(/\D/g, '')),
  title: i.title, severity: SEV_AZ[i.severity] || 'Medium', status: INC_ST[i.status] || 'Active',
  classification: i.classification || null, owner: { assignedTo: i.assignee, userPrincipalName: `${i.assignee}@aurora-sport.fr` },
  labels: (i.tags || []).map(t => ({ labelName: t, labelType: 'User' })), relatedAnalyticRuleIds: i.alerts.map(aid => { const a = L.alerts.find(x => x.id === aid); return a ? `${siPath()}/alertRules/${a.ruleId}` : null; }).filter(Boolean),
  additionalData: { alertsCount: i.alerts.length, tactics: [] }, createdTimeUtc: i.created, type: 'Microsoft.SecurityInsights/Incidents',
});
const alertJson = a => ({
  id: a.id, providerAlertId: a.id, title: a.title, severity: (SEV_AZ[a.severity] || 'medium').toLowerCase(), status: AL_ST[a.status] || 'new',
  classification: a.status === 'fp' ? 'falsePositive' : (a.classification || null), determination: a.status === 'fp' ? 'other' : null,
  serviceSource: 'microsoftSentinel', detectionSource: 'scheduledAlerts', incidentId: a.incidentId, mitreTechniques: [a.technique],
  createdDateTime: a.created, comments: (a.notes || a.fpReason) ? [{ comment: a.fpReason || a.notes, createdByDisplayName: 'adm-quentin@aurora-sport.fr' }] : [],
  evidence: [{ '@odata.type': /\d+\.\d+\.\d+\.\d+/.test(a.entity) ? '#microsoft.graph.security.ipEvidence' : '#microsoft.graph.security.userEvidence', value: a.entity }],
});
const tableJson = (L, t, srcs) => {
  const s = srcs[0];
  return { name: t, plan: 'Analytics', retentionInDays: s.hotDays, totalRetentionInDays: s.coldDays, archiveRetentionInDays: Math.max(0, s.coldDays - s.hotDays), retentionInDaysAsDefault: false, totalRetentionInDaysAsDefault: false, provisioningState: 'Succeeded', resourceGroup: AZ.rg, id: `${wsPath()}/tables/${t}` };
};
const tableSources = (L, t) => L.sources.filter(s => (SM.SRC_META[s.id] || {}).table.toLowerCase() === String(t).toLowerCase());
const dcrList = L => {
  const by = {};
  for (const s of L.sources) { const m = SM.SRC_META[s.id] || {}; if (!m.dcr) continue; (by[m.dcr] = by[m.dcr] || []).push(s); }
  return Object.keys(by).map(n => {
    const srcs = by[n]; const m = SM.SRC_META[srcs[0].id];
    const tf = srcs.some(s => s.noisyFilter) ? (srcs[0].id === 'src-proxy' ? 'source | where Url !has "/healthz" and Category != "cdn"' : 'source | where DestinationPort != 5353 and Activity !has "healthcheck"') : 'source';
    return { name: n, location: AZ.region, kind: n.includes('windows') ? 'Windows' : 'Linux', provisioningState: 'Succeeded', resourceGroup: AZ.rg,
      dataFlows: [{ streams: [m.table === 'SquidProxy_CL' ? 'Custom-SquidProxy_CL' : 'Microsoft-' + m.table], destinations: [AZ.ws], transformKql: tf }] };
  });
};

function needs(o, list) {
  const miss = list.filter(([k]) => o[k] == null || o[k] === true);
  return miss.length ? azErr(`the following arguments are required: ${miss.map(([k, s]) => k + (s ? '/' + s : '')).join(', ')}`) : null;
}

function runAz(S, args) {
  const L = S.L;
  const { path, o } = parseAzArgs(args);
  L.az = L.az || { logged: false, defaults: {} };
  const def = L.az.defaults;
  if (o['--resource-group'] == null && def.group) o['--resource-group'] = def.group;
  let cmd = '';
  for (let n = path.length; n > 0; n--) { const c = path.slice(0, n).join(' '); if (AZ_CMDS.includes(c)) { cmd = c; break; } }
  const grpKey = path.join(' ');
  if (o['-w'] != null) { if (cmd === 'monitor log-analytics query') o['--workspace'] = o['-w']; else o['--workspace-name'] = o['-w']; }
  if (cmd.startsWith('sentinel incident relation')) { if (o['--name'] == null) o['--name'] = o['--relation-name']; }
  else if (cmd.startsWith('sentinel incident')) { if (o['--name'] == null) o['--name'] = o['--incident-id']; }
  if (cmd.startsWith('sentinel alert-rule') && o['--name'] == null) o['--name'] = o['--rule-name'];
  if (cmd === 'monitor log-analytics workspace show' && o['--name'] == null) o['--name'] = o['--workspace-name'];
  if (o['--name'] === undefined) delete o['--name'];
  if (!cmd || o['--help']) {
    if (!path.length && !o['--help']) return 'Welcome to Azure CLI!\n---------------------\nUse `az -h` to see available commands or go to https://aka.ms/cli.';
    const g = AZ_GROUPS[cmd && o['--help'] ? '__' : grpKey];
    if (g) return `\nGroup\n    az${grpKey ? ' ' + grpKey : ''}${grpKey ? ' : ' + (AZ_DESC[path[path.length - 1]] || '') : ''}\n\n${g.length ? 'Subgroups and commands:\n' + g.map(x => `    ${x.padEnd(16)}: ${AZ_DESC[x] || ''}`).join('\n') : ''}\n\nFor more specific examples, use: az find "az ${grpKey}"`;
    if (cmd && o['--help']) return `\nCommand\n    az ${cmd} : ${AZ_DESC[path[path.length - 1]] || ''}\n\nGlobal Arguments\n    --output -o : Output format.  Allowed values: json, jsonc, none, table, tsv, yaml, yamlc.\n    --query     : JMESPath query string.`;
    let pn = 0; while (pn < path.length && AZ_GROUPS[path.slice(0, pn + 1).join(' ')]) pn++;
    const parent = path.slice(0, pn).join(' '); const bad = path[pn] || path[path.length - 1];
    const near = (AZ_GROUPS[parent] || []).find(x => x.startsWith(bad.slice(0, 2)));
    return `az${parent ? ' ' + parent : ''}: '${bad}' is not in the 'az${parent ? ' ' + parent : ''}' command group. See 'az${parent ? ' ' + parent : ''} --help'.${near ? `\n\nThe most similar choice to '${bad}' is:\n    ${near}` : ''}`;
  }
  const out = v => fmtAz(v, o);
  SM.logEv(L, 'az', { cmd });
  const rg = o['--resource-group'];
  const wsName = o['--workspace-name'];
  const checkWs = () => {
    if (rg && rg !== AZ.rg) return azErr(`(ResourceGroupNotFound) Resource group '${rg}' could not be found.\nCode: ResourceGroupNotFound`);
    if (wsName && wsName !== AZ.ws) return azErr(`(ResourceNotFound) The Resource 'Microsoft.OperationalInsights/workspaces/${wsName}' under resource group '${AZ.rg}' was not found.\nCode: ResourceNotFound`);
    return null;
  };
  const sentNeeds = () => needs({ '--resource-group': rg, '--workspace-name': wsName }, [['--resource-group', '-g'], ['--workspace-name', '-w']]) || checkWs();

  if (cmd === 'login') {
    if (!o['--identity']) return 'To sign in, use a web browser to open the page https://microsoft.com/devicelogin and enter the code to authenticate.\n(log01 est un serveur sans navigateur : utilise « az login --identity » avec son identité managée.)';
    L.az.logged = true;
    return out([{ cloudName: 'AzureCloud', id: AZ.subId, isDefault: true, name: AZ.sub, state: 'Enabled', tenantId: AZ.tenantId, user: { assignedIdentityInfo: 'MSI', name: 'systemAssignedIdentity', type: 'servicePrincipal' } }]);
  }
  if (cmd === 'version') return out({ 'azure-cli': '2.67.0', 'azure-cli-core': '2.67.0', extensions: { 'log-analytics': '0.2.2', sentinel: '0.2.0' } });
  if (cmd === 'configure') {
    const d = String(o['--defaults'] || '');
    if (!d) return 'Azure CLI configuration: run « az configure --defaults group=<rg> » to set defaults.';
    for (const kv of d.split(/\s+/)) { const [k, v] = kv.split('='); if (k && v != null) def[k] = v; }
    return '';
  }
  if (!L.az.logged && cmd !== 'login') return azErr("Please run 'az login' to setup account.");
  if (cmd === 'account show') return out({ environmentName: 'AzureCloud', id: AZ.subId, isDefault: true, name: AZ.sub, state: 'Enabled', tenantId: AZ.tenantId, tenantDefaultDomain: AZ.tenant, user: { assignedIdentityInfo: 'MSI', name: 'systemAssignedIdentity', type: 'servicePrincipal' } });
  if (cmd === 'account list') return out([{ cloudName: 'AzureCloud', id: AZ.subId, isDefault: true, name: AZ.sub, state: 'Enabled', tenantId: AZ.tenantId }]);

  // ---- Log Analytics
  if (cmd === 'monitor log-analytics query') {
    const e = needs(o, [['--workspace', '-w'], ['--analytics-query']]); if (e) return e;
    const w = o['--workspace'] || o['-w'];
    if (w !== AZ.wsId) return azErr(/^[0-9a-f-]{36}$/i.test(w) ? '(PathNotFoundError) The requested path does not exist\nCode: PathNotFoundError' : `(BadArgumentError) The request had some invalid properties\nCode: BadArgumentError\nMessage: '${w}' n'est pas un ID d'espace de travail (GUID). Récupère-le avec : az monitor log-analytics workspace show -g ${AZ.rg} -n ${AZ.ws} --query customerId -o tsv`);
    let res;
    try { res = SM.act(L, 'kql', { query: o['--analytics-query'] }); } catch (err) { return azErr(`(BadArgumentError) The request had some invalid properties\nCode: BadArgumentError\nMessage: ${err.message}`); }
    return out(res.rows.slice(0, 60).map(r => { const x = {}; for (const c of res.cols) x[c] = r[c] == null ? '' : String(r[c]); x.TableName = 'PrimaryResult'; return x; }));
  }
  if (cmd === 'monitor log-analytics workspace show' || cmd === 'monitor log-analytics workspace list') {
    if (cmd.endsWith('show')) { const e = needs(o, [['--resource-group', '-g'], ['--name', '-n']]); if (e) return e.replace('--name/-n', '--workspace-name/-n'); if (o['--name'] !== AZ.ws) return azErr(`(ResourceNotFound) The Resource 'Microsoft.OperationalInsights/workspaces/${o['--name']}' under resource group '${rg}' was not found.\nCode: ResourceNotFound`); }
    const w = { customerId: AZ.wsId, id: wsPath(), location: AZ.region, name: AZ.ws, provisioningState: 'Succeeded', publicNetworkAccessForIngestion: 'Enabled', resourceGroup: AZ.rg, retentionInDays: 90, sku: { name: 'PerGB2018' }, workspaceCapping: { dailyQuotaGb: -1.0 } };
    return out(cmd.endsWith('show') ? w : [w]);
  }
  if (cmd.startsWith('monitor log-analytics workspace table')) {
    const e = needs(o, [['--resource-group', '-g'], ['--workspace-name']]) || checkWs(); if (e) return e;
    const tabs = [...new Set(L.sources.map(s => SM.SRC_META[s.id].table))];
    if (cmd.endsWith('list')) return out(tabs.map(t => tableJson(L, t, tableSources(L, t))));
    const e2 = needs(o, [['--name', '-n']]); if (e2) return e2;
    const srcs = tableSources(L, o['--name']);
    if (!srcs.length) return azErr(`(ResourceNotFound) The table '${o['--name']}' was not found in workspace '${AZ.ws}'.\nCode: ResourceNotFound`);
    const t = SM.SRC_META[srcs[0].id].table;
    if (cmd.endsWith('show')) return out(tableJson(L, t, srcs));
    const rt = o['--retention-time'] != null ? Number(o['--retention-time']) : null, tot = o['--total-retention-time'] != null ? Number(o['--total-retention-time']) : null;
    if (rt == null && tot == null) return azErr('Please specify at least one of --retention-time, --total-retention-time, --plan.');
    if (rt != null && (!(rt >= 4) || rt > 730)) return azErr(`(InvalidParameter) RetentionInDays must be between 4 and 730. Value: ${o['--retention-time']}\nCode: InvalidParameter`);
    if (tot != null && (!(tot >= 4) || tot > 4383)) return azErr(`(InvalidParameter) TotalRetentionInDays must be between 4 and 4383. Value: ${o['--total-retention-time']}\nCode: InvalidParameter`);
    for (const s of srcs) {
      const hot = rt != null ? rt : s.hotDays; const cold = Math.max(hot, tot != null ? tot : s.coldDays);
      SM.act(L, 'source.update', { id: s.id, hotDays: hot, warmDays: hot, coldDays: cold });
    }
    return out(tableJson(L, t, tableSources(L, t)));
  }
  if (cmd.startsWith('monitor log-analytics workspace saved-search')) {
    const e = needs(o, [['--resource-group', '-g'], ['--workspace-name']]) || checkWs(); if (e) return e;
    L.savedSearches = L.savedSearches || [];
    if (cmd.endsWith('list')) return out(L.savedSearches);
    const e2 = needs(o, [['--name', '-n']]); if (e2) return e2;
    if (cmd.endsWith('show')) { const f = L.savedSearches.find(x => x.name === o['--name']); return f ? out(f) : azErr(`(ResourceNotFound) Saved search '${o['--name']}' was not found.`); }
    const e3 = needs(o, [['--category'], ['--display-name'], ['--saved-query', '-q']]); if (e3) return e3;
    try { SM.kql(L, o['--saved-query']); } catch (err) { return azErr(`(BadRequest) Query is invalid. ${err.message}\nCode: BadRequest`); }
    const ss = { category: o['--category'], displayName: o['--display-name'], functionAlias: o['--func-alias'] || null, name: o['--name'], query: o['--saved-query'], etag: 'W/"datetime\'2026-11-18T20%3A00%3A00Z\'"', id: `${wsPath()}/savedSearches/${o['--name']}`, resourceGroup: AZ.rg, version: 2 };
    L.savedSearches = L.savedSearches.filter(x => x.name !== ss.name).concat([ss]);
    // Un analyseur (fonction) qui normalise le flux PAN-OS de fw01 vers ECS active la normalisation de la source
    if (ss.functionAlias && /fw01|PAN-OS|CommonSecurityLog|Firewall/i.test(ss.name + ' ' + ss.query + ' ' + ss.displayName) && /source\.ip|event\.|ECS/i.test(ss.query + ' ' + ss.category + ' ' + ss.displayName)) SM.act(L, 'source.update', { id: 'src-fw', ecs: true });
    SM.logEv(L, 'az.savedsearch', { name: ss.name, alias: ss.functionAlias });
    return out(ss);
  }
  if (cmd.startsWith('monitor data-collection rule')) {
    const e = needs(o, [['--resource-group', '-g']]) || checkWs(); if (e) return e;
    const list = dcrList(L);
    if (cmd.endsWith('list')) return out(list);
    const e2 = needs(o, [['--name', '-n']]); if (e2) return e2;
    const d = list.find(x => x.name === o['--name']);
    if (!d) return azErr(`(ResourceNotFound) The Resource 'Microsoft.Insights/dataCollectionRules/${o['--name']}' under resource group '${rg}' was not found.\nCode: ResourceNotFound`);
    if (cmd.endsWith('show')) return out(d);
    if (!o['--data-flows']) return azErr('the following arguments are required: --data-flows (or another property to update)');
    let flows; try { flows = parseShorthand(o['--data-flows']); } catch (err) { return azErr(`argument --data-flows: invalid shorthand syntax: ${err.message}`); }
    const f0 = Array.isArray(flows) ? flows[0] : flows;
    const tk = String(pick(f0 || {}, 'transformKql', 'transform-kql', 'transform_kql') || '');
    if (tk && !/^\s*source\b/.test(tk)) return azErr('(InvalidPayload) Data flow transformation KQL must start with the virtual table \'source\'.\nCode: InvalidPayload');
    const filt = /\|\s*where\b/i.test(tk);
    for (const s of L.sources) if (SM.SRC_META[s.id].dcr === d.name && s.id !== 'src-ad' && s.id !== 'src-sysmon') SM.act(L, 'source.update', { id: s.id, noisyFilter: filt });
    return out(dcrList(L).find(x => x.name === d.name));
  }

  // ---- Microsoft Sentinel
  if (cmd.startsWith('sentinel')) { const e = sentNeeds(); if (e) return e; }
  if (cmd === 'sentinel data-connector list') return out(L.sources.map(s => ({ name: s.id, kind: s.id === 'src-entra' ? 'AzureActiveDirectory' : s.id === 'src-aws' ? 'AmazonWebServicesCloudTrail' : 'GenericUI', displayName: SM.SRC_META[s.id].connector, dataTypes: SM.SRC_META[s.id].table, state: s.status === 'ok' ? 'Connected' : 'Disconnected' })));
  if (cmd === 'sentinel watchlist list') return out([{ name: 'ComptesDeService', displayName: 'Comptes de service Aurora', itemsSearchKey: 'Compte', provider: 'Aurora SOC' }, { name: 'ActifsCritiques', displayName: 'Actifs critiques (Tier 0/1)', itemsSearchKey: 'Hote', provider: 'Aurora SOC' }]);
  if (cmd === 'sentinel alert-rule list') return out(L.rules.map(ruleJson));
  if (cmd === 'sentinel alert-rule show' || cmd === 'sentinel alert-rule update') {
    const e = needs(o, [['--name', '-n']]); if (e) return e.replace('--name/-n', '--rule-name/-n');
    const r = findRule(L, o['--name']);
    if (!r) return azErr(`(NotFound) Alert rule '${o['--name']}' was not found.\nCode: NotFound`);
    if (cmd.endsWith('show')) return out(ruleJson(r));
    if (!o['--scheduled']) return azErr('the following arguments are required: --scheduled (propriétés de la règle planifiée à modifier)');
    let p; try { p = parseShorthand(o['--scheduled']); } catch (err) { return azErr(`argument --scheduled: invalid shorthand syntax: ${err.message}`); }
    const upd = { id: r.id };
    const q = pick(p, 'query'); if (q != null) upd.kql = String(q);
    const en = pick(p, 'enabled'); if (en != null) upd.enabled = en === true || en === 'true';
    const sv = pick(p, 'severity'); if (sv) { if (!SEV_FR[String(sv).toLowerCase()]) return azErr(`argument severity: invalid choice: '${sv}' (choose from 'High', 'Informational', 'Low', 'Medium')`); upd.severity = SEV_FR[String(sv).toLowerCase()]; }
    const dn = pick(p, 'display-name', 'displayName'); if (dn) upd.name = dn;
    try { SM.act(L, 'rule.update', upd); } catch (err) { return azErr(`(BadRequest) Invalid query: ${err.message}\nCode: BadRequest`); }
    return out(ruleJson(r));
  }
  if (cmd === 'sentinel alert-rule create') {
    const e = needs(o, [['--name', '-n']]); if (e) return e.replace('--name/-n', '--rule-name/-n');
    if (!o['--scheduled']) return azErr('the following arguments are required: one of --scheduled, --fusion, --ms-security-incident, --nrt');
    if (findRule(L, o['--name'])) return azErr(`(Conflict) Alert rule '${o['--name']}' already exists.\nCode: Conflict`);
    let p; try { p = parseShorthand(o['--scheduled']); } catch (err) { return azErr(`argument --scheduled: invalid shorthand syntax: ${err.message}`); }
    const dn = pick(p, 'display-name', 'displayName'), q = pick(p, 'query'), sv = pick(p, 'severity');
    const miss = [['display-name', dn], ['query', q], ['severity', sv]].filter(x => x[1] == null).map(x => x[0]);
    if (miss.length) return azErr(`(BadRequest) Missing required property: ${miss.join(', ')}\nCode: BadRequest`);
    if (!SEV_FR[String(sv).toLowerCase()]) return azErr(`argument severity: invalid choice: '${sv}' (choose from 'High', 'Informational', 'Low', 'Medium')`);
    const techs = [].concat(pick(p, 'techniques') || []).map(String);
    const tech = techs[0] ? (Object.keys(SM.TECHNIQUES).find(t => t === techs[0] || t.split('.')[0] === techs[0]) || techs[0]) : (/4769/.test(q) ? 'T1558.003' : /EncodedCommand/i.test(q) ? 'T1059.001' : 'T1078.004');
    let r; try { r = SM.act(L, 'rule.create', { name: dn, kql: String(q), severity: SEV_FR[String(sv).toLowerCase()], technique: tech, tactic: (SM.TECHNIQUES[tech] || {}).tactic, enabled: pick(p, 'enabled') !== false }); } catch (err) { return azErr(`(BadRequest) Invalid query: ${err.message}\nCode: BadRequest`); }
    r.armName = o['--name'];
    return out(ruleJson(r));
  }
  if (cmd === 'sentinel incident list') return out(L.incidents.map(i => incJson(L, i)));
  if (cmd === 'sentinel incident show') { const e = needs(o, [['--name', '-n']]); if (e) return e.replace('--name/-n', '--incident-id/-n'); const i = findInc(L, o['--name']); return i ? out(incJson(L, i)) : azErr(`(NotFound) Incident '${o['--name']}' was not found.\nCode: NotFound`); }
  if (cmd === 'sentinel incident create') {
    const e = needs(o, [['--name', '-n'], ['--title'], ['--severity'], ['--status']]); if (e) return e.replace('--name/-n', '--incident-id/-n');
    if (!SEV_FR[String(o['--severity']).toLowerCase()]) return azErr(`argument --severity: invalid choice: '${o['--severity']}' (choose from 'High', 'Informational', 'Low', 'Medium')`);
    if (!/^(new|active|closed)$/i.test(o['--status'])) return azErr(`argument --status: invalid choice: '${o['--status']}' (choose from 'Active', 'Closed', 'New')`);
    if (findInc(L, o['--name'])) return azErr(`(Conflict) Incident '${o['--name']}' already exists.\nCode: Conflict`);
    const inc = SM.act(L, 'incident.create', { title: o['--title'], severity: SEV_FR[String(o['--severity']).toLowerCase()], alertIds: [], entities: [], armName: o['--name'], desc: o['--description'] || '' });
    if (/^new$/i.test(o['--status'])) inc.status = 'new';
    return out(incJson(L, inc));
  }
  if (cmd === 'sentinel incident update') {
    const e = needs(o, [['--name', '-n']]); if (e) return e.replace('--name/-n', '--incident-id/-n');
    const i = findInc(L, o['--name']); if (!i) return azErr(`(NotFound) Incident '${o['--name']}' was not found.\nCode: NotFound`);
    const st = o['--status'];
    if (st && !/^(new|active|closed)$/i.test(st)) return azErr(`argument --status: invalid choice: '${st}' (choose from 'Active', 'Closed', 'New')`);
    if (st && /^closed$/i.test(st) && !o['--classification']) return azErr('(BadRequest) Classification is required when closing an incident.\nCode: BadRequest');
    let labels = null;
    if (o['--labels']) { try { labels = [].concat(parseShorthand(o['--labels'])).map(x => String(pick(x, 'label-name', 'labelName') || '')).filter(Boolean); } catch (err) { return azErr(`argument --labels: invalid shorthand syntax: ${err.message}`); } }
    const upd = { id: i.id };
    if (o['--severity']) upd.severity = SEV_FR[String(o['--severity']).toLowerCase()];
    if (o['--title']) upd.title = o['--title'];
    if (o['--classification']) upd.classification = o['--classification'];
    if (labels) upd.tags = labels;
    SM.act(L, 'incident.update', upd);
    const note = o['--classification-comment'] || '';
    if (st && /^closed$/i.test(st)) SM.act(L, 'incident.status', { id: i.id, status: 'closed', note, classification: o['--classification'] });
    else if (labels && labels.some(t => /^contenu$/i.test(t))) SM.act(L, 'incident.status', { id: i.id, status: 'contained', note: note || 'Étiquette « Contenu » posée après confinement.' });
    else if (st) SM.act(L, 'incident.status', { id: i.id, status: /^new$/i.test(st) ? 'new' : 'investigating', note });
    return out(incJson(L, i));
  }
  if (cmd.startsWith('sentinel incident relation')) {
    const e = needs(o, [['--incident-id']]); if (e) return e;
    const i = findInc(L, o['--incident-id']); if (!i) return azErr(`(NotFound) Incident '${o['--incident-id']}' was not found.\nCode: NotFound`);
    if (cmd.endsWith('list')) return out(i.alerts.map((aid, n) => ({ name: `rel-${n + 1}`, relatedResourceId: aid, relatedResourceKind: 'SecurityAlert', relatedResourceType: 'Microsoft.SecurityInsights/entities' })));
    const e2 = needs(o, [['--name', '-n'], ['--related-resource-id']]); if (e2) return e2.replace('--name/-n', '--relation-name/-n');
    const rid = String(o['--related-resource-id']).split('/').pop();
    const al = L.alerts.find(a => a.id === rid);
    if (!al) return azErr(`(BadRequest) Related resource '${o['--related-resource-id']}' was not found.\nCode: BadRequest`);
    SM.act(L, 'incident.link', { id: i.id, alertId: al.id });
    return out({ name: o['--name'], relatedResourceId: al.id, relatedResourceKind: 'SecurityAlert', relatedResourceName: al.title, type: 'Microsoft.SecurityInsights/Incidents/relations' });
  }
  if (cmd === 'sentinel incident run-playbook') {
    const e = needs(o, [['--incident-identifier'], ['--logic-apps-resource-id']]); if (e) return e;
    const i = findInc(L, o['--incident-identifier']); if (!i) return azErr(`(NotFound) Incident '${o['--incident-identifier']}' was not found.\nCode: NotFound`);
    const la = String(o['--logic-apps-resource-id']).split('/').pop();
    const pbId = Object.keys(PB_LA).find(k => PB_LA[k] === la || k === la);
    if (!pbId) return azErr(`(NotFound) Logic App '${la}' was not found or has no Microsoft Sentinel incident trigger.\nCode: NotFound`);
    const ents = i.entities || [];
    const target = pbId === 'PB-03' ? (ents.find(x => /^\d+\.\d+\.\d+\.\d+$/.test(x) && !/^10\./.test(x)) || (L.scenario === 'spray' ? '185.220.101.47' : '91.214.124.88'))
      : pbId === 'PB-04' ? (ents.find(x => /^(PC|SRV)-/.test(x)) || 'PC-TDURAND') : pbId === 'PB-02' ? (ents.find(x => /^[a-z]+[.-][a-z]+$/.test(x)) || 't.durand') : (ents[0] || i.title);
    SM.act(L, 'playbook.run', { incidentId: i.id, playbookId: pbId, target });
    return '';
  }
  if (cmd.startsWith('logic workflow')) {
    const e = needs(o, [['--resource-group', '-g']]) || checkWs(); if (e) return e;
    const list = L.playbooks.map(p => ({ name: PB_LA[p.id], location: AZ.region, state: 'Enabled', resourceGroup: AZ.rg, id: `/subscriptions/${AZ.subId}/resourceGroups/${AZ.rg}/providers/Microsoft.Logic/workflows/${PB_LA[p.id]}`, tags: { 'hidden-SentinelTemplateName': p.name } }));
    if (cmd.endsWith('list')) return out(list);
    const e2 = needs(o, [['--name', '-n']]); if (e2) return e2;
    const w = list.find(x => x.name === o['--name']); return w ? out(w) : azErr(`(ResourceNotFound) The Resource 'Microsoft.Logic/workflows/${o['--name']}' under resource group '${rg}' was not found.`);
  }

  // ---- az rest : API Microsoft Graph Security (alertes unifiées Defender XDR / Sentinel)
  if (cmd === 'rest') {
    if (!o['--url'] && !o['--uri']) return azErr('the following arguments are required: --url/--uri/-u');
    const url = String(o['--url'] || o['--uri']);
    const method = String(o['--method'] || o['-m'] || 'get').toLowerCase();
    const m = /^https:\/\/graph\.microsoft\.com\/(v1\.0|beta)\/security\/alerts_v2(?:\/([^/?]+))?(\/comments)?(?:\?.*)?$/.exec(url);
    if (!m) return azErr(`Not Found({"error":{"code":"ResourceNotFound","message":"Resource not found for the segment '${url.split('/').pop()}'."}})`);
    const id = m[2];
    if (!id) { if (method !== 'get') return azErr('Method Not Allowed({"error":{"code":"BadRequest","message":"Unsupported request."}})'); return out({ '@odata.context': 'https://graph.microsoft.com/v1.0/$metadata#security/alerts_v2', value: L.alerts.map(alertJson) }); }
    const al = L.alerts.find(a => a.id === id);
    if (!al) return azErr(`Not Found({"error":{"code":"NotFound","message":"Alert '${id}' not found."}})`);
    let body = {};
    if (o['--body']) { try { body = JSON.parse(o['--body']); } catch (err) { return azErr('Bad Request({"error":{"code":"BadRequest","message":"Invalid JSON body."}})'); } }
    if (method === 'get') return out(Object.assign({ '@odata.context': 'https://graph.microsoft.com/v1.0/$metadata#security/alerts_v2/$entity' }, alertJson(al)));
    if (m[3]) {
      if (method !== 'post') return azErr('Method Not Allowed');
      const c = String(body.comment || '').trim();
      if (!c) return azErr('Bad Request({"error":{"code":"BadRequest","message":"The comment property is required."}})');
      al.notes = c; if (al.status === 'fp') al.fpReason = c;
      SM.logEv(L, 'alert.comment', { id: al.id });
      return out([{ '@odata.type': '#microsoft.graph.security.alertComment', comment: c, createdByDisplayName: 'log01 (identité managée)', createdDateTime: SM.util.fmtISO(L.now) }]);
    }
    if (method !== 'patch') return azErr('Method Not Allowed({"error":{"code":"BadRequest","message":"Unsupported request."}})');
    const st = body.status, cl = body.classification;
    if (st && !['new', 'inProgress', 'resolved'].includes(st)) return azErr(`Bad Request({"error":{"code":"BadRequest","message":"Invalid value '${st}' for status."}})`);
    if (cl && !['falsePositive', 'truePositive', 'informationalExpectedActivity', 'unknown'].includes(cl)) return azErr(`Bad Request({"error":{"code":"BadRequest","message":"Invalid value '${cl}' for classification."}})`);
    if (cl === 'falsePositive') SM.act(L, 'alert.status', { id: al.id, status: 'fp' });
    else if (st === 'resolved') SM.act(L, 'alert.status', { id: al.id, status: 'closed' });
    else if (st === 'inProgress') SM.act(L, 'alert.status', { id: al.id, status: 'ack' });
    else if (st === 'new') SM.act(L, 'alert.status', { id: al.id, status: 'open' });
    if (cl && cl !== 'falsePositive') al.classification = cl;
    return '';
  }
  return azErr(`'${cmd}' n'est pas disponible dans cette simulation.`);
}

function runSingle(S, seg, stdinText) {
  const L = S.L, C = L.collector;
  const rawToks = tokenize(seg);
  if (!rawToks.length) return { out: '' };

  // Extraction redirection > ou >>
  let redir = null, redirFile = null;
  const toks = [];
  for (let i = 0; i < rawToks.length; i++) {
    if (rawToks[i].op && (rawToks[i].v === '>' || rawToks[i].v === '>>')) {
      redir = rawToks[i].v;
      redirFile = rawToks[i + 1] ? rawToks[i + 1].v : null;
      i++;
      continue;
    }
    toks.push(rawToks[i].v);
  }

  let cmd = toks[0];
  let args = toks.slice(1);
  if (cmd === 'sudo' && args.length) { cmd = args[0]; args = args.slice(1); }

  let out = '';
  const writeOut = txt => {
    if (redir && redirFile) {
      const fp = resolvePath(S.cwd, redirFile);
      const prev = C.files[fp] || '';
      C.files[fp] = redir === '>>' ? prev + txt + '\n' : txt + '\n';
      SM.act(L, 'collector.sync');
      return '';
    }
    return txt;
  };

  if (cmd === 'clear') return { clear: true, out: '' };
  if (cmd === 'whoami') return { out: writeOut('quentin') };
  if (cmd === 'hostname') return { out: writeOut(args.includes('-f') ? C.fqdn : C.host) };
  if (cmd === 'pwd') return { out: writeOut(S.cwd) };
  if (cmd === 'date') {
    const off = C.ntpSynced ? 0 : C.ntpOffsetMs;
    return { out: writeOut(new Date(L.now + off).toUTCString() + (C.ntpSynced ? '' : '  [DÉRIVE HORLOGE +' + (off / 1000).toFixed(1) + 's]')) };
  }
  if (cmd === 'cd') {
    S.cwd = resolvePath(S.cwd, args[0] || '/home/quentin');
    return { out: '' };
  }
  if (cmd === 'echo') {
    const raw = args.join(' ').replace(/\\n/g, '\n');
    return { out: writeOut(raw) };
  }
  if (cmd === 'ls') {
    const target = resolvePath(S.cwd, args.find(a => !a.startsWith('-')) || S.cwd);
    const prefix = target === '/' ? '/' : target + '/';
    const items = new Set();
    for (const k of Object.keys(C.files)) {
      if (k.startsWith(prefix)) {
        const rest = k.slice(prefix.length);
        items.add(rest.includes('/') ? rest.split('/')[0] + '/' : rest);
      }
    }
    if (!items.size && C.files[target] != null) return { out: writeOut(target) };
    return { out: writeOut(Array.from(items).sort().join('\n') || '(répertoire vide)') };
  }
  if (cmd === 'cat') {
    if (!args.length && stdinText != null) return { out: writeOut(stdinText) };
    const chunks = [];
    for (const f of args) {
      const fp = resolvePath(S.cwd, f);
      if (C.files[fp] == null) return { out: `cat: ${f}: No such file or directory` };
      chunks.push(C.files[fp].replace(/\n$/, ''));
    }
    return { out: writeOut(chunks.join('\n')) };
  }
  if (cmd === 'tee') {
    const append = args.includes('-a');
    const f = args.find(a => !a.startsWith('-'));
    if (!f) return { out: 'tee: missing file operand' };
    const fp = resolvePath(S.cwd, f);
    const data = (stdinText || '') + '\n';
    C.files[fp] = append ? (C.files[fp] || '') + data : data;
    SM.act(L, 'collector.sync');
    return { out: stdinText || '' };
  }
  if (cmd === 'sed') {
    const inplace = args.includes('-i');
    const expr = args.find(a => a.startsWith('s/'));
    const f = args[args.length - 1];
    if (!expr) return { out: 'sed: usage: sed [-i] "s/motif/remplacement/g" <fichier>' };
    const parts = expr.split('/');
    const re = new RegExp(parts[1], parts[3] || '');
    const repl = parts[2] || '';
    if (inplace && f && C.files[resolvePath(S.cwd, f)] != null) {
      const fp = resolvePath(S.cwd, f);
      C.files[fp] = C.files[fp].replace(re, repl);
      SM.act(L, 'collector.sync');
      return { out: '' };
    }
    const src = stdinText != null ? stdinText : (C.files[resolvePath(S.cwd, f)] || '');
    return { out: writeOut(src.replace(re, repl)) };
  }
  if (cmd === 'grep') {
    const ci = args.includes('-i');
    const pos = args.filter(a => !a.startsWith('-'));
    const pat = pos[0];
    if (!pat) return { out: 'grep: motif manquant' };
    const src = pos[1] ? (C.files[resolvePath(S.cwd, pos[1])] || '') : (stdinText || '');
    const re = new RegExp(pat, ci ? 'i' : '');
    const lines = src.split('\n').filter(l => re.test(l));
    return { out: writeOut(lines.join('\n')) };
  }
  if (cmd === 'head' || cmd === 'tail') {
    let n = 10;
    const ni = args.indexOf('-n');
    if (ni >= 0 && args[ni + 1]) n = parseInt(args[ni + 1], 10) || 10;
    const follow = args.includes('-f');
    const f = args.find(a => !a.startsWith('-') && a !== String(n));
    let src = f ? (C.files[resolvePath(S.cwd, f)] || '') : (stdinText || '');
    if (f && !src && resolvePath(S.cwd, f) === '/var/log/syslog') {
      src = C.journal.map(j => `${fmtSyslogT(j.ts)} ${C.host} ${j.unit}[1482]: [${j.prio.toUpperCase()}] ${j.msg}`).join('\n');
    }
    const lines = src.split('\n').filter(Boolean);
    const sliced = cmd === 'head' ? lines.slice(0, n) : lines.slice(-n);
    if (follow) sliced.push('-- (mode suivi -f simulé : fin du flux courant) --');
    return { out: writeOut(sliced.join('\n')) };
  }
  if (cmd === 'wc') {
    const src = stdinText || '';
    const lines = src ? src.split('\n').length : 0;
    return { out: writeOut(args.includes('-l') ? String(lines) : `${lines} ${src.split(/\s+/).filter(Boolean).length} ${src.length}`) };
  }

  // ---- rsyslogd -N1 (validation de configuration)
  if (cmd === 'rsyslogd') {
    if (args.includes('-N1') || args.includes('-N')) {
      const conf = C.files['/etc/rsyslog.d/10-tls-forward.conf'] || '';
      const hasTls = /port="6514"/i.test(conf) && /gtls/i.test(conf) && /protocol="tcp"/i.test(conf) && /aurora-siem-ca\.crt/i.test(conf);
      SM.logEv(L, 'cli.rsyslogd_check', { ok: hasTls });
      if (!hasTls) {
        return { out: 'rsyslogd: version 8.2402.0, config validation run (level 1)\nrsyslogd: warning: /etc/rsyslog.d/10-tls-forward.conf uses cleartext UDP/514 or missing gtls/CAFile\nrsyslogd: End of config validation run. Bye.' };
      }
      return { out: 'rsyslogd: version 8.2402.0, config validation run (level 1), master config /etc/rsyslog.conf\nrsyslogd: End of config validation run. Bye. [OK TLS 6514]' };
    }
    return { out: 'Usage: rsyslogd -N1   (valide la syntaxe et les modules de /etc/rsyslog.conf)' };
  }

  // ---- systemctl
  if (cmd === 'systemctl') {
    const sub = args[0], unit = (args[1] || '').replace(/\.service$/, '');
    if (!sub || !unit) return { out: 'Usage: systemctl {status|restart|reload|start|stop|is-active} <rsyslog|chronyd|systemd-journald>' };
    if (!Object.prototype.hasOwnProperty.call(C.services, unit)) {
      return { out: `Unit ${unit}.service could not be found.` };
    }
    if (sub === 'is-active') return { out: C.services[unit] };
    if (sub === 'status') {
      const st = C.services[unit];
      const badge = st === 'active' ? 'active (running)' : st === 'failed' ? 'failed (Result: exit-code)' : 'inactive (dead)';
      return { out: `● ${unit}.service — ${unit} daemon (Aurora ${C.host})\n     Loaded: loaded (/lib/systemd/system/${unit}.service; enabled)\n     Active: ${badge}\n   Main PID: ${st === 'active' ? '1482' : '0'}` };
    }
    if (sub === 'restart' || sub === 'start' || sub === 'reload') {
      if (unit === 'rsyslog') {
        const conf = C.files['/etc/rsyslog.d/10-tls-forward.conf'] || '';
        const hasTls = /port="6514"/i.test(conf) && /gtls/i.test(conf) && /protocol="tcp"/i.test(conf) && /aurora-siem-ca\.crt/i.test(conf);
        if (!hasTls) {
          C.services.rsyslog = 'failed';
          C.journal.push({ ts: L.now, unit: 'rsyslog', prio: 'err', msg: 'Refused to start forwarding: TLS (gtls, port 6514, CAFile) required.' });
          SM.act(L, 'collector.sync');
          return { out: 'Job for rsyslog.service failed because the SIEM collector requires TLS 6514.\nSee "journalctl -u rsyslog" for details.' };
        }
        C.services.rsyslog = 'active';
        C.journal.push({ ts: L.now, unit: 'rsyslog', prio: 'info', msg: 'rsyslogd restarted — TLS 6514/TCP forwarding active to siem.aurora-sport.fr' });
        SM.act(L, 'collector.sync');
        return { out: '[OK] rsyslog.service redémarré — transfert TLS 6514 actif vers siem.aurora-sport.fr.' };
      }
      if (unit === 'chronyd') {
        const cconf = C.files['/etc/chrony/chrony.conf'] || '';
        if (!/^\s*server\s+ntp[12]\.aurora\.local/m.test(cconf)) {
          C.services.chronyd = 'active';
          C.ntpSynced = false;
          return { out: 'chronyd démarré mais aucune source NTP active dans /etc/chrony/chrony.conf.' };
        }
        C.services.chronyd = 'active';
        C.ntpSynced = true;
        C.ntpOffsetMs = 1.1;
        C.journal.push({ ts: L.now, unit: 'chronyd', prio: 'info', msg: 'System clock synchronized with ntp1.aurora.local (offset +0.0011s)' });
        SM.act(L, 'collector.sync');
        return { out: '[OK] chronyd.service actif — horloge synchronisée avec ntp1.aurora.local (+1.1 ms).' };
      }
      C.services[unit] = 'active';
      SM.act(L, 'collector.sync');
      return { out: `[OK] ${unit}.service redémarré.` };
    }
    if (sub === 'stop') {
      C.services[unit] = 'stopped';
      SM.act(L, 'collector.sync');
      return { out: `${unit}.service arrêté.` };
    }
    return { out: `systemctl: commande inconnue « ${sub} »` };
  }

  // ---- journalctl
  if (cmd === 'journalctl') {
    const ui = args.indexOf('-u');
    const unit = ui >= 0 ? (args[ui + 1] || '').replace(/\.service$/, '') : null;
    const pi = args.indexOf('-p');
    const prio = pi >= 0 ? args[pi + 1] : null;
    const ni = args.indexOf('-n');
    const limit = ni >= 0 ? parseInt(args[ni + 1], 10) || 20 : 25;
    if (args.includes('--disk-usage')) {
      return { out: 'Archived and active journals take up 214.0M in the file system.' };
    }
    let items = C.journal.slice();
    if (unit) items = items.filter(j => j.unit === unit);
    if (prio) items = items.filter(j => j.prio === prio || (prio === 'err' && j.prio === 'err'));
    items = items.slice(-limit);
    SM.logEv(L, 'cli.journalctl', { unit, prio });
    if (!items.length) return { out: '-- No entries --' };
    return { out: writeOut(items.map(j => `${fmtSyslogT(j.ts)} ${C.host} ${j.unit}[1482]: [${j.prio.toUpperCase()}] ${j.msg}`).join('\n')) };
  }

  // ---- chronyc & timedatectl
  if (cmd === 'chronyc') {
    const sub = args[0] || 'tracking';
    if (sub === 'tracking') {
      SM.logEv(L, 'cli.chronyc', { sub: 'tracking', synced: C.ntpSynced });
      return { out: `Reference ID    : ${C.ntpSynced ? '0A0A0A0A (ntp1.aurora.local)' : '00000000 ()'}\nStratum         : ${C.ntpSynced ? '3' : '0 (unsynchronised)'}\nSystem time     : ${(C.ntpOffsetMs / 1000).toFixed(4)} seconds fast of NTP time\nLeap status     : ${C.ntpSynced ? 'Normal' : 'Not synchronised'}` };
    }
    if (sub === 'sources') {
      SM.logEv(L, 'cli.chronyc', { sub: 'sources', synced: C.ntpSynced });
      return { out: C.ntpSynced
        ? 'MS Name/IP address         Stratum Poll Reach LastRx Last sample\n===============================================================================\n^* ntp1.aurora.local             2   6   377    14   +1102us[+1240us] +/-   4ms\n^+ ntp2.aurora.local             2   6   377    18   +1380us[+1410us] +/-   5ms'
        : 'MS Name/IP address         Stratum Poll Reach LastRx Last sample\n===============================================================================\n(aucune source NTP configurée — vérifiez /etc/chrony/chrony.conf)' };
    }
    if (sub === 'makestep') {
      const cconf = C.files['/etc/chrony/chrony.conf'] || '';
      if (!/^\s*server\s+ntp[12]\.aurora\.local/m.test(cconf)) return { out: '506 Cannot talk to daemon / no NTP server configured.' };
      C.services.chronyd = 'active';
      C.ntpSynced = true;
      C.ntpOffsetMs = 0.8;
      SM.logEv(L, 'cli.chronyc', { sub: 'makestep', synced: true });
      SM.act(L, 'collector.sync');
      return { out: '200 OK — horloge resynchronisée (+0.8 ms).' };
    }
    return { out: 'Usage: chronyc {tracking|sources|makestep}' };
  }
  if (cmd === 'timedatectl') {
    return { out: `               Local time: Wed 2026-11-18 20:00:00 UTC\n           Universal time: Wed 2026-11-18 20:00:00 UTC\n                 Time zone: UTC (UTC, +0000)\nSystem clock synchronized: ${C.ntpSynced ? 'yes' : 'no'}\n              NTP service: ${C.services.chronyd === 'active' ? 'active' : 'inactive'}` };
  }

  // ---- logger (envoi d'un événement test)
  if (cmd === 'logger') {
    const ti = args.indexOf('-t');
    const tag = (ti >= 0 && args[ti + 1]) ? args[ti + 1] : 'logger';
    const msgParts = [];
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-t' || args[i] === '-p') { i++; continue; }
      if (args[i].startsWith('-')) continue;
      msgParts.push(args[i]);
    }
    const msg = msgParts.join(' ') || 'Test syslog Aurora';
    C.journal.push({ ts: L.now, unit: tag, prio: 'info', msg });
    const syslogLine = `${fmtSyslogT(L.now)} ${C.host} ${tag}[1482]: ${msg}\n`;
    C.files['/var/log/syslog'] = (C.files['/var/log/syslog'] || '') + syslogLine;
    if (C.forwardingOk) {
      L.events.push({
        id: `ev-cli-${L.events.length + 1}`, _table: 'Syslog', timestamp: SM.util.fmtISO(L.now), _ts: L.now,
        Host: C.host, Facility: 'user', Severity: 'info', Program: tag, User: 'quentin',
        SourceIP: '10.10.20.14', Outcome: 'success', Message: msg,
      });
    }
    SM.logEv(L, 'cli.logger', { msg, tag, forwarded: C.forwardingOk });
    return { out: C.forwardingOk ? `[OK] Message journalisé et transmis au SIEM : "${msg}"` : `[LOCAL] Message journalisé localement (non transmis : rsyslog hors service).` };
  }

  // ---- ss & openssl s_client
  if (cmd === 'ss') {
    SM.logEv(L, 'cli.ss', { forwardingOk: C.forwardingOk, tlsEnabled: C.tlsEnabled });
    return { out: `Netid State  Local Address:Port   Peer Address:Port\ntcp   LISTEN 0.0.0.0:514          0.0.0.0:*        users:(("rsyslogd"))\n${C.forwardingOk ? 'tcp   ESTAB  10.10.20.14:49214    10.10.20.50:6514 users:(("rsyslogd"))' : 'udp   UNCONN 10.10.20.14:41200    10.10.20.50:514  [BLOQUÉ PAR POLITIQUE SIEM]'}` };
  }
  if (cmd === 'openssl') {
    if (args[0] === 's_client') {
      const target = args[args.indexOf('-connect') + 1] || 'siem.aurora-sport.fr:6514';
      SM.logEv(L, 'cli.openssl', { target, tlsOk: true });
      return { out: `CONNECTED(00000003) -> ${target}\ndepth=1 CN = Aurora Internal SIEM CA\nverify return:1\ndepth=0 CN = siem.aurora-sport.fr\nverify return:1\nProtocol  : TLSv1.3\nCipher    : TLS_AES_256_GCM_SHA384\nVerify return code: 0 (ok)` };
    }
    return { out: 'Usage: openssl s_client -connect siem.aurora-sport.fr:6514 -CAfile /etc/ssl/certs/aurora-siem-ca.crt' };
  }

  // ---- az : Azure CLI 2.x (extensions sentinel et log-analytics) connectée par identité managée de log01
  if (cmd === 'az') return { out: writeOut(runAz(S, args)) };

  // ---- Commandes système et diagnostic réseau/audit du collecteur log01
  if (cmd === 'uptime') {
    return { out: ' 20:00:00 up 42 days, 11:18,  1 user,  load average: 0.24, 0.19, 0.15' };
  }
  if (cmd === 'df') {
    const used = C.forwardingOk ? '18%' : '47%';
    return { out: `Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda1        40G  9.2G   29G  25% /\n/dev/sdb1       200G  ${C.forwardingOk ? '36G' : '94G'}  ${C.forwardingOk ? '164G' : '106G'}  ${used} /var/spool/rsyslog` };
  }
  if (cmd === 'free') {
    return { out: '               total        used        free      shared  buff/cache   available\nMem:           7.8Gi       1.9Gi       3.4Gi        42Mi       2.5Gi       5.6Gi\nSwap:          2.0Gi          0B       2.0Gi' };
  }
  if (cmd === 'ps') {
    return { out: `  PID TTY          TIME CMD\n    1 ?        00:01:12 systemd\n  412 ?        00:04:08 systemd-journald\n  918 ?        00:00:44 ${C.services.chronyd === 'active' ? 'chronyd' : '[chronyd stopped]'}\n 1482 ?        00:12:31 ${C.services.rsyslog === 'active' ? 'rsyslogd -n -iNONE' : '[rsyslogd failed]'}` };
  }
  if (cmd === 'stat') {
    const f = args[0];
    if (!f) return { out: 'stat: opérande fichier manquant' };
    const fp = resolvePath(S.cwd, f);
    if (C.files[fp] == null) return { out: `stat: impossible d'évaluer '${f}': Aucun fichier ou dossier de ce type` };
    return { out: `  Fichier : ${fp}\n   Taille : ${C.files[fp].length} octets   Type : fichier régulier\n    Accès : (0644/-rw-r--r--)  Uid : (    0/    root)   Gid : (    0/    root)` };
  }
  if (cmd === 'auditctl') {
    if (args.includes('-l')) {
      return { out: '-w /etc/sudoers -p wa -k aurora_priv_esc\n-w /etc/rsyslog.d/ -p wa -k siem_tampering\n-a always,exit -F arch=b64 -S execve -k aurora_exec' };
    }
    return { out: 'Usage: auditctl -l   (liste les règles auditd actives sur log01)' };
  }
  if (cmd === 'ausearch') {
    return { out: `----\ntime->${new Date(L.now).toUTCString()}\ntype=SYSCALL msg=audit(1795032000.142:981): arch=c000003e syscall=59 success=yes exe="/usr/sbin/rsyslogd" key="siem_tampering"` };
  }
  if (cmd === 'logrotate') {
    return { out: 'logrotate 3.21.0 — rotation /etc/logrotate.d/rsyslog vérifiée (compress, rotate 30, notifempty).' };
  }
  if (cmd === 'tcpdump') {
    const port = C.tlsEnabled ? 6514 : 514;
    const proto = C.tlsEnabled ? 'TCP [TLSv1.3 Application Data]' : 'UDP [CLEARTEXT SYSLOG - REJECTED]';
    SM.logEv(L, 'cli.tcpdump', { port, tlsEnabled: C.tlsEnabled });
    return { out: `listening on eth0, capture size 262144 bytes\n20:00:01.104 IP 10.10.20.14.49214 > 10.10.20.50.${port}: ${proto} length 412\n20:00:01.418 IP 10.10.20.14.49214 > 10.10.20.50.${port}: ${proto} length 388\n2 packets captured` };
  }
  if (cmd === 'man') {
    const page = (args[0] || '').toLowerCase();
    const pages = {
      rsyslogd: 'RSYSLOGD(8) — Démon de transfert Syslog Aurora\n  -N1 : valide la syntaxe de /etc/rsyslog.conf et /etc/rsyslog.d/*.conf sans démarrer le service.\n  Politique Aurora : TCP 6514 + driver gtls + CA /etc/ssl/certs/aurora-siem-ca.crt.\n  File tampon : queue.type="LinkedList" queue.filename="siem_fwd" action.resumeRetryCount="-1".',
      journalctl: 'JOURNALCTL(1) — Interrogation du journal systemd-journald\n  -u <unit> : filtre sur un service (ex. rsyslog, chronyd, systemd-journald).\n  -p <prio> : filtre par sévérité (err, warning, info).\n  -n <N>    : limite aux N dernières lignes.\n  --disk-usage : affiche l\'espace disque occupé par le journal binaire.',
      chronyc: 'CHRONYC(1) — Client de contrôle NTP chrony\n  tracking : affiche la dérive horloge (System time) et le stratum.\n  sources  : liste les serveurs NTP internes (ntp1.aurora.local, ntp2.aurora.local).\n  makestep : recale immédiatement l\'horloge système en cas de dérive importante.',
      systemctl: 'SYSTEMCTL(1) — Contrôle des services systemd sur log01\n  status <unit>   : affiche l\'état courant (active, failed, inactive).\n  restart <unit>  : recharge la configuration et redémarre le démon.\n  is-active <u>   : renvoie un code simple pour les scripts de supervision.',
      openssl: 'OPENSSL(1) — Diagnostic TLS vers le point de collecte SIEM\n  openssl s_client -connect siem.aurora-sport.fr:6514 -CAfile /etc/ssl/certs/aurora-siem-ca.crt\n  Vérifie la chaîne de certification, le protocole TLS 1.3 et Verify return code: 0 (ok).',
      auditctl: 'AUDITCTL(8) — Règles d\'audit noyau Linux (auditd)\n  -l : liste les règles actives surveillant /etc/sudoers, /etc/rsyslog.d/ et execve.',
      tcpdump: 'TCPDUMP(8) — Vérification du flux Syslog sur eth0\n  Permet de confirmer que les paquets sortent bien chiffrés en TCP/6514 (et non en clair UDP/514).',
    };
    if (!page) return { out: 'What manual page do you want?\nFor example, try \'man man\'.' };
    return { out: pages[page] || `No manual entry for ${page}${page === 'az' ? '\n(Azure CLI : utilise « az --help » ou « az <groupe> --help »)' : ''}` };
  }

  if (cmd === 'help') {
    return { out: 'Commandes disponibles sur log01 (redirecteur de journaux Aurora) :\n  rsyslogd -N1                       Valider la configuration rsyslog\n  systemctl status|restart <unité>   Gérer rsyslog, chronyd, systemd-journald\n  journalctl [-u unité] [-p prio] [-n N]  Consulter le journal systemd\n  chronyc tracking|sources|makestep  Vérifier / forcer la synchro NTP\n  timedatectl                        État de l\'horloge système\n  logger -t <tag> "message"          Envoyer un événement syslog de test\n  openssl s_client / ss / tcpdump    Contrôler la chaîne TLS 6514\n  az login --identity                Ouvrir la session Azure CLI (identité managée de log01)\n  az monitor log-analytics query     Requête KQL sur l\'espace law-aurora-soc\n  az sentinel …                      Règles d\'analyse, incidents, playbooks\n  az monitor data-collection rule …  Règles de collecte (DCR) et transformations\n  az rest …                          API Microsoft Graph (alertes)\n  cat, ls, grep, sed, tee, echo, head, tail, wc, df, ps, date, clear' };
  }

  return { out: `bash: ${cmd}: command not found` };
}

function execLine(S, line) {
  const trimmed = String(line || '').trim();
  if (!trimmed || trimmed.startsWith('#')) return { out: '' };
  const pipes = splitPipes(trimmed);
  let stdin = null, lastRes = { out: '' };
  for (const seg of pipes) {
    lastRes = runSingle(S, seg, stdin);
    if (lastRes.clear) return lastRes;
    stdin = lastRes.out;
  }
  return lastRes;
}

// ===================================================================== Topologie SVG interactive
function drawTopo(svgEl, lab, L, selectedRouter, ROUTER_SVG, esc) {
  const okCol = L.collector && L.collector.forwardingOk ? '#16a34a' : '#dc2626';
  const ntpCol = L.collector && L.collector.ntpSynced ? '#16a34a' : '#d97706';
  const node = (x, y, id, title, sub, col, clickable) => `
    <g ${clickable ? `data-r="${id}" style="cursor:pointer"` : ''} class="sm-topo-node ${selectedRouter === id ? 'is-sel' : ''}">
      <rect x="${x}" y="${y}" width="150" height="62" rx="10" fill="var(--bg2,#fff)" stroke="${col}" stroke-width="${selectedRouter === id ? 2.5 : 1.5}"/>
      <circle cx="${x + 16}" cy="${y + 20}" r="5" fill="${col}"/>
      <text x="${x + 28}" y="${y + 24}" font-size="12" font-weight="700" fill="currentColor">${esc(title)}</text>
      <text x="${x + 14}" y="${y + 45}" font-size="10.5" opacity="0.78" fill="currentColor">${esc(sub)}</text>
    </g>`;
  svgEl.innerHTML = `
    <defs>
      <marker id="sm-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" opacity="0.5"/>
      </marker>
    </defs>
    <line x1="170" y1="62" x2="295" y2="128" stroke="currentColor" stroke-opacity="0.4" stroke-width="1.6" marker-end="url(#sm-arr)"/>
    <line x1="170" y1="150" x2="295" y2="150" stroke="currentColor" stroke-opacity="0.4" stroke-width="1.6" marker-end="url(#sm-arr)"/>
    <line x1="170" y1="238" x2="295" y2="172" stroke="${ntpCol}" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#sm-arr)"/>
    <line x1="450" y1="150" x2="585" y2="150" stroke="${okCol}" stroke-width="2.2" marker-end="url(#sm-arr)"/>
    <text x="518" y="138" text-anchor="middle" font-size="10" fill="${okCol}" font-weight="600">${L.collector && L.collector.tlsEnabled ? 'TLS 6514/TCP' : 'UDP 514 (KO)'}</text>
    ${node(20, 30, 'ad', 'SRV-AD01 + Sysmon', 'WEF / Event Log', '#2563eb', false)}
    ${node(20, 120, 'fw', 'fw01 + proxy01', 'PAN-OS / Squid', '#2563eb', false)}
    ${node(20, 210, 'ntp', 'ntp1.aurora.local', L.collector && L.collector.ntpSynced ? 'NTP sync (+1 ms)' : 'Dérive +47.2 s !', ntpCol, false)}
    ${node(300, 120, 'log01', 'log01 (Collecteur)', 'rsyslog · journald · chrony', okCol, true)}
    ${node(590, 120, 'siem', 'Microsoft Sentinel', 'law-aurora-soc · KQL', '#7c3aed', false)}
  `;
}

// ===================================================================== Adaptateur officiel G.ENGINE
G.ENGINE = {
  writeText(S, file, value) {
    S.L.collector.files[resolvePath(S.cwd, file)] = value;
    SM.act(S.L, 'collector.sync');
  },
  noHelpKey: true,
  createLab(labSpec) {
    return SM.createState(labSpec);
  },
  api: {
    kql: (L, q) => SM.kql(L, q),
    act: (L, op, a) => SM.act(L, op, a),
    retention: L => SM.calcRetentionStats(L),
    ev: (L, type, pred) => (L.ev || []).some(e => e.type === type && (!pred || pred(e))),
  },
  snapshot(L) {
    return JSON.stringify({
      labId: L.labId, now: L.now, scenario: L.scenario,
      rules: L.rules, alerts: L.alerts, incidents: L.incidents,
      sources: L.sources, collector: L.collector, playbookLog: L.playbookLog,
      ueba: L.ueba, budgetMax: L.budgetMax, mttdTargetMin: L.mttdTargetMin,
      kqlHistory: L.kqlHistory, ev: L.ev, ui: L.ui, ops: L.ops,
      az: L.az, savedSearches: L.savedSearches,
    });
  },
  restore(labSpec, snap) {
    const L = SM.createState(labSpec);
    const data = typeof snap === 'string' ? JSON.parse(snap) : snap;
    if (data && typeof data === 'object') {
      Object.assign(L, deepClone(data));
      L.R = {};
      SM.evaluateRules(L);
    }
    return L;
  },
  session(L, routerName) {
    L.R = L.R || {};
    L.R[routerName] = { out: [] };
    return { L, router: routerName, cwd: '/home/quentin', noHelpKey: true };
  },
  prompt(S) {
    const dir = S.cwd === '/home/quentin' ? '~' : S.cwd;
    return `quentin@${S.router}:${dir}$ `;
  },
  exec(S, line) {
    return execLine(S, line);
  },
  complete(S, line) {
    const parts = String(line || '').split(/\s+/);
    const last = parts[parts.length - 1] || '';
    if (parts.length <= 1) {
      const hit = CMDS.find(c => c.startsWith(last));
      return hit ? hit + ' ' : null;
    }
    if (parts[0] === 'az' && !last.startsWith('-')) {
      const grp = parts.slice(1, -1).join(' ');
      const opts = AZ_GROUPS[grp] || [];
      const hits = opts.filter(x => x.startsWith(last));
      if (hits.length === 1) { parts[parts.length - 1] = hits[0]; return parts.join(' ') + ' '; }
      return null;
    }
    const files = Object.keys(S.L.collector.files || {});
    const fhit = files.find(f => f.startsWith(last));
    if (fhit) { parts[parts.length - 1] = fhit; return parts.join(' '); }
    return null;
  },
  help() {
    return 'Tapez « help » pour afficher les commandes du collecteur log01.';
  },
  classify(line) {
    if (/^\[OK\]|Verify return code: 0|active \(running\)/i.test(line)) return 'okk';
    if (/^ERROR:|^az[ :][^\n]*is not in the|erreur|error|failed|refused|bloqué|dérive|warning|not found/i.test(line)) return 'err';
    if (/^●|^Reference ID|^Group$|^Command$|^Welcome to Azure CLI/i.test(line)) return 'sys';
    return null;
  },
  tabInfo(L, routerName) {
    const ok = !!(L.collector && L.collector.forwardingOk && L.collector.ntpSynced);
    return { ok, label: ok ? `${routerName} · TLS+NTP OK` : `${routerName} · anomalie` };
  },
  consoles(L) {
    return [{
      id: 'siem',
      label: 'Microsoft Defender',
      url: 'https://security.microsoft.com/homepage',
      mount: (el, ctx) => SM.mountSIEM(el, ctx),
    }];
  },
  drawTopo,
  legend: '<span><b>Vert</b> : transfert TLS 6514 &amp; NTP synchronisé</span> · <span><b>Rouge/Orange</b> : panne collecte ou dérive horloge</span> · <span>Cliquez sur <code>log01</code> pour ouvrir le terminal</span>',
};
})(typeof window !== 'undefined' ? window : globalThis);
