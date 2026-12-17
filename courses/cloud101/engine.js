/* Uptime · Cloud 101 — AWS CLI, Azure CLI et commandes FinOps d’Aurora. Les trois partagent l’état de la console. */
(function (G) {
'use strict';
const CL = G.CL; const U = CL.util; const { eur, num, pct, r2 } = U; const { TYPES, REG, FAMS } = CL;
const VERSION = 'cloud 3.8.1 (Aurora · organisation aurora-management · API 2026-11)';
const HOST = 'adm-ql01';

// ===================================================================== analyse de la ligne
function tokenize(S, line) {
  const out = []; let i = 0; const n = line.length;
  const sub = s => s.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*|\?)\}?/g, (m, k) => k === '?' ? String(S.status || 0) : (S.L.shell.env[k] != null ? S.L.shell.env[k] : ''));
  while (i < n) {
    const c = line[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') break;
    if (c === '|' || c === ';' || c === '&' || c === '>') {
      let op = c; if (line.startsWith('&&', i)) op = '&&'; else if (line.startsWith('||', i)) op = '||'; else if (line.startsWith('>>', i)) op = '>>';
      if (c === '&' && op === '&') throw new Error('syntax error near unexpected token `&\'');
      out.push({ op }); i += op.length; continue;
    }
    if (line.startsWith('2>&1', i)) { out.push({ op: '2>&1' }); i += 4; continue; }
    let w = '', quoted = false;
    while (i < n && !/[\s|;&>]/.test(line[i])) {
      const ch = line[i];
      if (ch === "'") { const j = line.indexOf("'", i + 1); if (j < 0) throw new Error('unexpected EOF while looking for matching `\'\''); w += line.slice(i + 1, j); i = j + 1; quoted = true; }
      else if (ch === '"') { let j = i + 1, s = ''; while (j < n && line[j] !== '"') { if (line[j] === '\\' && /["\\$]/.test(line[j + 1] || '')) { s += line[j + 1]; j += 2; } else s += line[j++]; } if (j >= n) throw new Error('unexpected EOF while looking for matching `"\''); w += sub(s); i = j + 1; quoted = true; }
      else if (ch === '\\' && i + 1 < n) { w += line[i + 1]; i += 2; }
      else { let j = i; while (j < n && !/[\s|;&>'"\\]/.test(line[j])) j++; w += sub(line.slice(i, j)); i = j; }
    }
    out.push(w === '' && !quoted ? '' : w);
  }
  return out;
}
// drapeaux : --k v | --k=v | -o v | booléens déclarés
const SHORT = { o: 'output', n: 'limit', y: 'yes', a: 'account', t: 'tag', q: 'query', h: 'help' };
function parseArgs(args, spec) {
  const A = { _: [] }; spec = spec || {}; const bools = spec.bool || []; const multi = spec.multi || ['tag', 'alert', 'notify', 'id'];
  const set = (k, v) => { if (multi.includes(k)) (A[k] = A[k] || []).push(v); else A[k] = v; };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { A._.push(...args.slice(i + 1)); break; }
    if (/^--no-[a-z-]+$/.test(a) && bools.includes(a.slice(5))) { A[a.slice(5)] = false; continue; }
    if (/^--[a-z][a-z0-9-]*(=|$)/.test(a)) { const eq = a.indexOf('='); const k = (eq < 0 ? a.slice(2) : a.slice(2, eq)); if (eq >= 0) set(k, a.slice(eq + 1)); else if (bools.includes(k)) A[k] = true; else { if (i + 1 >= args.length) throw new Error(`flag --${k} requires a value`); set(k, args[++i]); } continue; }
    if (/^-[a-zA-Z]$/.test(a)) { const k = SHORT[a[1]]; if (!k) throw new Error(`unknown shorthand flag: '${a[1]}' in ${a}`); if (bools.includes(k)) A[k] = true; else { if (i + 1 >= args.length) throw new Error(`flag needs an argument: ${a}`); set(k, args[++i]); } continue; }
    A._.push(a);
  }
  return A;
}
// ===================================================================== sorties tabulaires
const pad = (s, n) => { s = String(s); const l = [...s.replace(/\u001b\[[0-9;]*m/g, '')].length; return l >= n ? s : s + ' '.repeat(n - l); };
const strip = s => String(s).replace(/\u001b\[[0-9;]*m/g, '');
function render(S, A, cols, rows, raw) {
  const fmt = (A && A.output) || 'table';
  if (!['table', 'json', 'csv', 'text', 'yaml'].includes(fmt)) throw new CLIError('InvalidArgument', `format de sortie inconnu : ${fmt} (table, json, csv, text, yaml)`);
  const rawRows = raw || rows;
  if (fmt === 'json') return JSON.stringify(rawRows.map(o => { const r = {}; cols.forEach((c, i) => { r[c[0]] = Array.isArray(o) ? o[i] : o[c[0]]; }); return r; }), null, 2);
  const cells = rows.map(r => cols.map((c, i) => Array.isArray(r) ? r[i] : (c[2] ? c[2](r) : r[c[0]])));
  if (fmt === 'csv') return [cols.map(c => c[0]).join(',')].concat(cells.map(r => r.map(x => /[,"]/.test(String(x)) ? '"' + String(x).replace(/"/g, '""') + '"' : x).join(','))).join('\n');
  if (fmt === 'text') return cells.map(r => r.join('\t')).join('\n');
  if (fmt === 'yaml') return rawRows.map(o => '- ' + cols.map((c, i) => `${c[0]}: ${Array.isArray(o) ? o[i] : o[c[0]]}`).join('\n  ')).join('\n');
  if (!rows.length) return '(aucun résultat)';
  const w = cols.map((c, i) => Math.max(c[1].length, ...cells.map(r => strip(String(r[i] == null ? '' : r[i])).length)));
  return [cols.map((c, i) => pad(c[1], w[i])).join('  ').replace(/\s+$/, '')].concat(cells.map(r => r.map((x, i) => pad(x == null ? '' : x, w[i])).join('  ').replace(/\s+$/, ''))).join('\n');
}
class CLIError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const E = (code, msg) => { throw new CLIError(code, msg); };
const kv = (arr, what) => { const o = {}; for (const t of arr || []) { const i = t.indexOf('='); if (i <= 0) E('InvalidArgument', `${what || 'tag'} « ${t} » : format clé=valeur attendu`); o[t.slice(0, i)] = t.slice(i + 1); } return o; };
const glob = (p, s) => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(s);
const acctName = (L, id) => (L.d.accounts.find(a => a.id === id) || { name: id }).name;
const acctId = (L, ref) => { const a = CL.accOf(L.d, ref); if (!a) E('NotFound', `compte introuvable : ${ref}`); return a.id; };
const mo = (n, dec) => eur(n, dec == null ? 2 : dec);
const cost = (L, r) => CL.cost1(L.d, r);
const tagStr = r => Object.keys(r.tags).map(k => `${k}=${r.tags[k]}`).join(',') || '-';
// sélection de ressources : identifiants positionnels ou sélecteurs (--account, --tag, --name, --state, --type, --env, --region, --missing-tag)
function select(S, A, type, o) {
  const L = S.L, d = L.d; o = o || {};
  const hasSel = A.account || A.tag || A.name || A.state || A.type || A.env || A.region || A['missing-tag'] || A.unattached || A['older-than'] != null || A.all;
  let list;
  if (A._.length && !hasSel) list = A._.map(ref => { try { return CL.find(d, ref, type); } catch (e) { throw new CLIError(e.code, e.message); } });
  else {
    list = d.res.filter(r => r.type === type);
    if (A.account) { const id = acctId(L, A.account); list = list.filter(r => r.acct === id); }
    if (A.region) list = list.filter(r => r.region === A.region);
    if (A.state) list = list.filter(r => r.state === A.state);
    if (A.type) list = list.filter(r => r.size === A.type || (TYPES[r.size] && TYPES[r.size].fam === A.type));
    if (A.env) list = list.filter(r => r.tags.env === A.env);
    if (A.name) list = list.filter(r => glob(A.name, r.name));
    if (A.tag) { const t = kv(A.tag); list = list.filter(r => Object.keys(t).every(k => r.tags[k] === t[k])); }
    if (A['missing-tag']) list = list.filter(r => !r.tags[A['missing-tag']]);
    if (A.unattached) list = list.filter(r => !r.attach);
    if (A['older-than'] != null) list = list.filter(r => r.ageDays > +A['older-than']);
    if (A._.length) list = list.filter(r => A._.includes(r.id) || A._.includes(r.name));
  }
  return list;
}
function guardBulk(A, list, verb) {
  if (!list.length) E('NotFound', 'aucune ressource ne correspond à la sélection.');
  if (list.length > 1 && !A.yes && !A['dry-run'] && !A._.length) E('SafetyCheck', `${verb} concernerait ${list.length} ressources. Relancez avec --yes pour confirmer, ou --dry-run pour simuler.`);
}
function withDelta(S, A, list, verb, fn) {
  const L = S.L; const before = CL.costs(L).total; const lines = [];
  if (A['dry-run']) return list.map(r => `[dry-run] ${verb} ${r.id} (${r.name})`).join('\n') + `\n${list.length} ressource(s) concernée(s). Aucune modification.`;
  for (const r of list) { try { const msg = fn(r); lines.push(msg || `${r.id} (${r.name}) : ${verb}`); } catch (e) { if (e instanceof CL.Err) lines.push(`Error (${e.code}) ${r.name}: ${e.message}`); else throw e; } }
  const after = CL.costs(L).total; const dlt = before - after;
  if (Math.abs(dlt) >= 0.005) lines.push(`${dlt > 0 ? 'Économie' : 'Surcoût'} mensuel estimé : ${mo(Math.abs(dlt))} (${dlt > 0 ? '−' : '+'}${pct(Math.abs(dlt) / Math.max(1, before), 1)} de la facture)`);
  return lines.join('\n');
}
const act = (S, op, a) => { try { return CL.act(S.L, op, a); } catch (e) { if (e instanceof CL.Err) throw new CLIError(e.code, e.message); throw e; } };
CL.cli = { tokenize, parseArgs, render, CLIError, E, kv, glob, acctName, acctId, mo, cost, tagStr, select, guardBulk, withDelta, act, pad, strip, VERSION, HOST };

// ===================================================================== filtres de tube (grep, head, tail, sort, wc, cut, awk, jq…)
function jq(text, expr, raw) {
  let v; try { v = JSON.parse(text); } catch (e) { return { out: 'jq: error (at <stdin>:0): Cannot parse input as JSON', err: 2 }; }
  const get = (x, path) => { for (const p of path) { if (x == null) return null; if (p === '[]') { x = Array.isArray(x) ? x : Object.values(x); } else if (Array.isArray(x) && !/^\d+$/.test(p) && x.__spread) x = x.map(e => e == null ? null : e[p]); else x = x[p]; } return x; };
  const steps = (expr || '.').trim(); const outs = [];
  const m = steps.match(/^(\.[A-Za-z_\[\]0-9.]*)(?:\s*\|\s*(length|keys|add|sort|first|last))?$/); if (!m) return { out: `jq: error: ${expr} : syntax non pris en charge par le simulateur (essayez .[].name, .[0], length)`, err: 3 };
  const path = m[1] === '.' ? [] : m[1].slice(1).split(/\.(?![^\[]*\])/).flatMap(s => { const mm = s.match(/^([A-Za-z_0-9]*)((?:\[\d*\])*)$/); const r = []; if (mm[1]) r.push(mm[1]); (mm[2].match(/\[\d*\]/g) || []).forEach(b => r.push(b === '[]' ? '[]' : b.slice(1, -1))); return r; });
  let cur = [v]; for (const p of path) { const nx = []; for (const x of cur) { if (p === '[]') { if (Array.isArray(x)) nx.push(...x); else if (x && typeof x === 'object') nx.push(...Object.values(x)); else return { out: `jq: error (at <stdin>:0): Cannot iterate over ${x === null ? 'null' : typeof x}`, err: 5 }; } else nx.push(x == null ? null : x[p]); } cur = nx; }
  if (m[2]) { const x = cur.length === 1 ? cur[0] : cur; const f = { length: a => Array.isArray(a) ? a.length : typeof a === 'string' ? a.length : Object.keys(a || {}).length, keys: a => Object.keys(a || {}).sort(), add: a => a.reduce((s, y) => s + y, 0), sort: a => a.slice().sort(), first: a => a[0], last: a => a[a.length - 1] }[m[2]]; cur = [f(x)]; }
  return { out: cur.map(x => typeof x === 'string' && raw ? x : JSON.stringify(x, null, 2)).join('\n') };
}
function filt(cmd, args, text) {
  const lines = text.split('\n'); const opts = args.filter(a => /^-/.test(a)); const rest = args.filter(a => !/^-/.test(a));
  switch (cmd) {
    case 'grep': case 'egrep': { const pat = rest[0]; if (pat == null) return { out: 'Usage: grep [OPTION]... PATTERNS [FILE]...', err: 2 }; let re; try { re = new RegExp(pat, opts.some(o => /i/.test(o)) ? 'i' : ''); } catch (e) { return { out: `grep: Invalid regular expression`, err: 2 }; } const inv = opts.some(o => /v/.test(o)); const m = lines.filter(l => re.test(l) !== inv); if (opts.some(o => /c/.test(o))) return { out: String(m.length), err: m.length ? 0 : 1 }; return { out: m.join('\n'), err: m.length ? 0 : 1 }; }
    case 'head': { const n = +(args.find(a => /^-\d+$/.test(a)) || '-10').slice(1) || +(args[args.indexOf('-n') + 1]) || 10; return { out: lines.slice(0, n).join('\n') }; }
    case 'tail': { const i = args.indexOf('-n'); const n = i >= 0 ? +args[i + 1] : +(args.find(a => /^-\d+$/.test(a)) || '-10').slice(1); return { out: lines.slice(-n).join('\n') }; }
    case 'wc': { const body = text.replace(/\n$/, ''); const l = body ? body.split('\n').length : 0; if (opts.includes('-l')) return { out: String(l) }; if (opts.includes('-w')) return { out: String(body.split(/\s+/).filter(Boolean).length) }; return { out: `${l} ${body.split(/\s+/).filter(Boolean).length} ${text.length}` }; }
    case 'sort': { const rev = opts.some(o => /r/.test(o)), numr = opts.some(o => /n/.test(o)); const ki = args.indexOf('-k'); const key = ki >= 0 ? (+args[ki + 1] || 1) - 1 : -1; const f = l => { const v = key >= 0 ? (l.trim().split(/\s+/)[key] || '') : l; return numr ? parseFloat(String(v).replace(/[^\d.,-]/g, '').replace(',', '.')) || 0 : v; }; const s = lines.slice().sort((a, b) => { const x = f(a), y = f(b); return numr ? x - y : String(x).localeCompare(String(y)); }); return { out: (rev ? s.reverse() : s).join('\n') }; }
    case 'uniq': { const o = []; for (const l of lines) if (o[o.length - 1] !== l) o.push(l); return { out: o.join('\n') }; }
    case 'cut': { const di = args.indexOf('-d'), fi = args.findIndex(a => /^-f/.test(a)); const d = di >= 0 ? args[di + 1] : '\t'; const fs = (args[fi].length > 2 ? args[fi].slice(2) : args[fi + 1] || '1').split(',').map(x => +x - 1); return { out: lines.map(l => l.split(d).filter((_, i) => fs.includes(i)).join(d)).join('\n') }; }
    case 'awk': { const fi = args.indexOf('-F'); const sep = fi >= 0 ? new RegExp(args[fi + 1]) : /\s+/; const prog = rest[rest.length - 1] || ''; const m = /\{\s*print\s*(.*?)\s*\}/.exec(prog); if (!m) return { out: 'awk: simulateur : seul « {print $N, …} » est pris en charge', err: 2 }; const cond = /^\/(.*)\/\s*\{/.exec(prog); const re = cond && new RegExp(cond[1]); return { out: lines.filter(l => !re || re.test(l)).map(l => { const f = l.trim().split(sep); return m[1].split(/\s*,\s*/).map(e => e === '$0' ? l : e.replace(/\$(\d+)/g, (_, k) => f[k - 1] || '')).join(' '); }).join('\n') }; }
    case 'tr': { const a = rest[0] || '', b = rest[1] || ''; if (opts.includes('-d')) return { out: text.split('').filter(c => !a.includes(c)).join('') }; return { out: text.replace(new RegExp('[' + a.replace(/[\]\\^-]/g, '\\$&') + ']', 'g'), c => b[a.indexOf(c)] || b[b.length - 1] || '') }; }
    case 'column': return { out: (() => { const rows = lines.map(l => l.split(/\s{2,}|\t/)); const w = []; rows.forEach(r => r.forEach((c, i) => { w[i] = Math.max(w[i] || 0, c.length); })); return rows.map(r => r.map((c, i) => pad(c, w[i])).join('  ').trimEnd()).join('\n'); })() };
    case 'jq': return jq(text, rest[0], opts.includes('-r'));
    case 'cat': case 'less': case 'more': case 'tee': return { out: text };
    case 'nl': return { out: lines.map((l, i) => `${String(i + 1).padStart(6)}\t${l}`).join('\n') };
    default: return null;
  }
}
CL.cli.filt = filt;

// ===================================================================== commandes `cloud <groupe> <commande>`
const A0 = act;
const DEF = {}; const GROUPS = {};
const def = (g, c, o) => { (DEF[g] = DEF[g] || {})[c] = o; };
const group = (g, d) => { GROUPS[g] = d; };
const evt = (S, name, data) => { try { CL.act(S.L, 'ev', { name, data }); } catch (e) { /* observation seulement */ } };
const rows = (S, A, cols, list, raw) => render(S, A, cols, list, raw);
const fl = (A, k, dflt) => A[k] == null ? dflt : A[k];
const sevcol = s => s;

group('account', 'Comptes (abonnements) de l\'organisation');
def('account', 'list', { d: 'Liste les comptes avec leur coût mensuel prévu.', u: 'cloud account list [-o table|json|csv]', run: (S, A) => { const L = S.L; const c = CL.costs(L); const list = L.d.accounts.map(a => ({ name: a.name, ou: a.ou, role: a.env, owner: a.owner, resources: L.d.res.filter(r => r.acct === a.id).length, fc: c.lines.filter(l => l.acct === a.id).reduce((s, l) => s + l.amount, 0) })); return rows(S, A, [['name', 'ACCOUNT'], ['ou', 'OU'], ['role', 'ROLE'], ['owner', 'OWNER'], ['resources', 'RES'], ['fc', 'EUR/MONTH', r => mo(r.fc)]], list); } });
def('account', 'show', { d: 'Détail d\'un compte.', u: 'cloud account show <nom>', run: (S, A) => { const a = CL.accOf(S.L.d, A._[0]); if (!a) throw new CLIError('NotFound', `compte introuvable : ${A._[0] || '(vide)'}`); const bs = S.L.d.budgets.filter(b => b.scope && b.scope.acct === a.id); return `Compte      ${a.name} (${a.id})\nUnité org.  ${a.ou}\nRôle        ${a.env}\nPropriétaire ${a.owner}\nDescription ${a.desc}\nBudgets     ${bs.length ? bs.map(b => b.name).join(', ') : 'aucun'}`; } });
def('account', 'create', { d: 'Crée un compte (landing zone).', u: 'cloud account create --name N --env prod|dev|test|sandbox|security --owner prenom.nom [--ou OU]', run: (S, A) => { const a = A0(S, 'account.create', { name: A.name, env: A.env, owner: A.owner, ou: A.ou }); return `Compte ${a.name} créé (${a.id}) dans « ${a.ou} ». Pensez au budget et à la politique de tags.`; } });

group('region', 'Régions et souveraineté');
def('region', 'list', { d: 'Régions disponibles, localisation, indice de prix et qualification.', u: 'cloud region list', run: (S, A) => { evt(S, 'region_list'); const al = S.L.d.gov.regions; return rows(S, A, [['region', 'REGION'], ['city', 'LOCATION'], ['eu', 'UE'], ['sov', 'SECNUMCLOUD'], ['price', 'PRICE-INDEX'], ['allowed', 'ALLOWED'], ['latency', 'LATENCY']], Object.keys(REG).map(k => ({ region: k, city: REG[k].name, eu: REG[k].eu ? 'oui' : 'non', sov: REG[k].sov ? 'oui' : 'non', price: REG[k].idx.toFixed(2), allowed: al.includes(k) ? 'oui' : 'non', latency: REG[k].lat }))); } });

// -------- instances
const vmRow = (L, r) => ({ id: r.id, name: r.name, type: r.size, state: r.state, account: acctName(L, r.acct), region: r.region, pricing: r.pricing === 'spot' ? 'spot' : r.sched ? 'planifiée' : 'à la demande', cpu95: r.cpuP95 + ' %', mem95: r.memP95 + ' %', monthly: cost(L, r) });
const VMC = [['id', 'ID'], ['name', 'NAME'], ['type', 'TYPE'], ['state', 'STATE'], ['account', 'ACCOUNT'], ['region', 'REGION'], ['pricing', 'PRICING'], ['cpu95', 'CPU95'], ['mem95', 'MEM95'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]];
group('vm', 'Machines virtuelles (instances)');
def('vm', 'list', { d: 'Liste les instances (filtres : --account, --state, --type, --tag, --name, --env, --region).', u: 'cloud vm list [--account A] [--state running|stopped] [--type T|famille] [--tag k=v] [--name \'web-*\'] [--missing-tag k] [-o ...]', bool: ['all'], run: (S, A) => { const L = S.L; return rows(S, A, VMC, select(S, A, 'vm').map(r => vmRow(L, r))); } });
def('vm', 'show', { d: 'Détail d\'une instance : type, tags, coûts.', u: 'cloud vm show <id|nom>', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'vm'); const t = TYPES[r.size]; return [`Instance     ${r.name} (${r.id})`, `Compte       ${acctName(S.L, r.acct)}   Région ${r.region}`, `Type         ${r.size}  (${t.vcpu} vCPU, ${t.mem} Go)   ${r.state}`, `Tarification ${r.pricing === 'spot' ? 'Spot' : 'À la demande'}${r.sched ? ' · planifiée (heures de bureau)' : ''}`, `Charge       CPU moyen ${r.cpuAvg} %, p95 ${r.cpuP95} % · mémoire p95 ${r.memP95} %`, `Sortie       ${num(r.egress || 0)} Go/mois vers Internet`, `Tags         ${tagStr(r)}`, `Coût         ${mo(cost(S.L, r))}/mois (avant engagements)`].join('\n'); } });
def('vm', 'metrics', { d: 'Métriques sur 14 jours et verdict de dimensionnement.', u: 'cloud vm metrics <id|nom>', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'vm'); evt(S, 'metrics_view', { id: r.id }); const tg = CL.rsTarget(r); const bar = v => '█'.repeat(Math.round(v / 5)) + '░'.repeat(20 - Math.round(v / 5)); return [`${r.name} (${r.size}) — 14 derniers jours`, `CPU moyen  ${bar(r.cpuAvg)} ${r.cpuAvg} %`, `CPU p95    ${bar(r.cpuP95)} ${r.cpuP95} %`, `Mémoire p95 ${bar(r.memP95)} ${r.memP95} %`, tg ? `Verdict : surdimensionnée. Cible ${tg} (pic projeté CPU ${r2(r.cpuP95 * TYPES[r.size].vcpu / TYPES[tg].vcpu)} %, mémoire ${r2(r.memP95 * TYPES[r.size].mem / TYPES[tg].mem)} %).` : r.memP95 > 70 ? 'Verdict : limitée par la mémoire. Réduire le CPU ne ferait rien gagner sans risque : changer de famille plutôt.' : r.cpuP95 > 60 ? 'Verdict : correctement dimensionnée (pics élevés).' : 'Verdict : déjà à la plus petite taille adaptée.'].join('\n'); } });
def('vm', 'types', { d: 'Catalogue des types d\'instance avec prix horaire et mensuel.', u: 'cloud vm types [--family gp|cpu|mem]', run: (S, A) => { const fam = A.family; const list = Object.keys(TYPES).filter(k => !fam || TYPES[k].fam === fam).map(k => ({ type: k, vcpu: TYPES[k].vcpu, mem: TYPES[k].mem, hourly: TYPES[k].p.toFixed(4) + ' €', monthly: TYPES[k].p * CL.HPM })); return rows(S, A, [['type', 'TYPE'], ['vcpu', 'VCPU'], ['mem', 'MEM-GB'], ['hourly', 'EUR/HOUR'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]], list); } });
def('vm', 'price', { d: 'Compare les modèles de prix pour une instance (demande, réservation, plan, Spot, planification).', u: 'cloud vm price <id|nom>', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'vm'); return rows(S, A, [['model', 'MODEL'], ['monthly', 'EUR/MONTH', x => mo(x.monthly)], ['saving', 'SAVING', x => pct(x.vs)], ['note', 'NOTE']], CL.priceCompare(S.L, r).map(x => ({ model: x.model, monthly: x.monthly, saving: x.vs, note: x.note }))); } });
def('vm', 'stop', { d: 'Arrête des instances (le disque reste facturé).', u: 'cloud vm stop <id|nom>... | --account A --tag k=v ... [--yes] [--dry-run]', bool: ['yes', 'dry-run'], run: (S, A) => { const l = select(S, A, 'vm'); guardBulk(A, l, 'L\'arrêt'); return withDelta(S, A, l, 'arrêtée', r => { const s = r.state; A0(S, 'vm.stop', { id: r.id }); return `${r.id} (${r.name}) : ${s} → stopped`; }); } });
def('vm', 'start', { d: 'Démarre des instances.', u: 'cloud vm start <id|nom>...', bool: ['yes', 'dry-run'], run: (S, A) => { const l = select(S, A, 'vm'); guardBulk(A, l, 'Le démarrage'); return withDelta(S, A, l, 'démarrée', r => { A0(S, 'vm.start', { id: r.id }); return `${r.id} (${r.name}) : stopped → running`; }); } });
def('vm', 'resize', { d: 'Change le type d\'instance (redémarrage nécessaire).', u: 'cloud vm resize <id|nom>... --type T [--yes]', bool: ['yes', 'dry-run'], run: (S, A) => { if (!A.type) throw new CLIError('MissingParameter', 'le paramètre --type est obligatoire'); const l = select(S, A, 'vm'); guardBulk(A, l, 'Le redimensionnement'); return withDelta(S, A, l, 'redimensionnée', r => { const o = A0(S, 'vm.resize', { id: r.id, type: A.type }); return `${r.id} (${r.name}) : ${o.from} → ${o.to}${o.fits ? '' : '  ⚠ attention : pic projeté au-dessus des seuils (CPU 70 % / mémoire 75 %)'}`; }); } });
def('vm', 'terminate', { d: 'Supprime définitivement des instances (volumes racine inclus).', u: 'cloud vm terminate <id|nom>... [--force] [--yes]', bool: ['force', 'yes', 'dry-run'], run: (S, A) => { const l = select(S, A, 'vm'); guardBulk(A, l, 'La terminaison'); return withDelta(S, A, l, 'terminée', r => { A0(S, 'vm.terminate', { id: r.id, force: !!A.force }); return `${r.id} (${r.name}) : terminated`; }); } });
def('vm', 'create', { d: 'Lance une instance (soumise à la politique de régions et de tags).', u: 'cloud vm create --name N [--type gp.large] [--account aurora-dev] [--region eu-west-3] --tag k=v...', run: (S, A) => { const v = A0(S, 'vm.create', { name: A.name, type: A.type, acct: A.account ? acctId(S.L, A.account) : 'acc-dev', region: A.region, tags: kv(A.tag) }); return `Instance ${v.name} créée (${v.id}) · ${v.size} · ${v.region}`; } });
def('vm', 'pricing', { d: 'Passe une instance en Spot ou à la demande.', u: 'cloud vm pricing <id|nom>... --model od|spot', bool: ['yes', 'dry-run'], run: (S, A) => { if (!A.model) throw new CLIError('MissingParameter', 'le paramètre --model est obligatoire (od|spot)'); const l = select(S, A, 'vm'); guardBulk(A, l, 'Le changement de modèle'); return withDelta(S, A, l, 'modèle changé', r => { A0(S, 'vm.pricing', { id: r.id, model: A.model }); return `${r.id} (${r.name}) : ${A.model === 'spot' ? 'Spot (interruptible : prévoir la reprise)' : 'à la demande'}${A.model === 'spot' && (r.stateful || r.tags.workload !== 'batch') ? '  ⚠ charge avec état ou hors lots : une interruption cassera le service' : ''}`; }); } });
def('vm', 'schedule', { d: 'Planifie une instance (heures de bureau) ou retire la planification.', u: 'cloud vm schedule <id|nom>... --office | --none', bool: ['office', 'none', 'yes', 'dry-run'], run: (S, A) => { if (!A.office && !A.none) throw new CLIError('MissingParameter', 'indiquez --office ou --none'); const l = select(S, A, 'vm'); guardBulk(A, l, 'La planification'); return withDelta(S, A, l, 'planifiée', r => { A0(S, 'vm.schedule', { id: r.id, sched: A.office ? 'office' : 'none' }); return `${r.id} (${r.name}) : ${A.office ? 'heures de bureau (220 h/mois)' : 'permanente (730 h/mois)'}`; }); } });

// -------- bases, réseau, volumes, instantanés, IP
group('db', 'Bases de données managées');
def('db', 'list', { d: 'Liste les bases managées.', u: 'cloud db list', run: (S, A) => rows(S, A, [['id', 'ID'], ['name', 'NAME'], ['size', 'SIZE'], ['multi', 'MULTI-AZ'], ['gb', 'GB'], ['account', 'ACCOUNT'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]], select(S, A, 'db').map(r => ({ id: r.id, name: r.name, size: r.size, multi: r.multiAz ? 'oui' : 'non', gb: r.gb, account: acctName(S.L, r.acct), monthly: cost(S.L, r) }))) });
def('db', 'schedule', { d: 'Planifie une base (heures de bureau) ou retire la planification.', u: 'cloud db schedule <id|nom> --office | --none', bool: ['office', 'none'], run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'db'); const b = CL.costs(S.L).total; A0(S, 'db.schedule', { id: r.id, sched: A.none ? 'none' : 'office' }); return `${r.id} (${r.name}) : ${A.none ? 'permanente' : 'heures de bureau'}\nÉconomie mensuelle estimée : ${mo(b - CL.costs(S.L).total)}`; } });
group('lb', 'Équilibreurs de charge'); def('lb', 'list', { d: 'Liste les équilibreurs de charge.', u: 'cloud lb list', run: (S, A) => rows(S, A, [['id', 'ID'], ['name', 'NAME'], ['account', 'ACCOUNT'], ['egress', 'EGRESS-GB'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]], select(S, A, 'lb').map(r => ({ id: r.id, name: r.name, account: acctName(S.L, r.acct), egress: r.egress, monthly: cost(S.L, r) }))) });
group('nat', 'Passerelles NAT'); def('nat', 'list', { d: 'Liste les passerelles NAT (coût horaire + données traitées).', u: 'cloud nat list', run: (S, A) => rows(S, A, [['id', 'ID'], ['name', 'NAME'], ['account', 'ACCOUNT'], ['gb', 'GB-PROCESSED'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]], select(S, A, 'nat').map(r => ({ id: r.id, name: r.name, account: acctName(S.L, r.acct), gb: r.gb, monthly: cost(S.L, r) }))) });
group('disk', 'Volumes de stockage bloc');
def('disk', 'list', { d: 'Liste les volumes (--unattached pour les orphelins).', u: 'cloud disk list [--unattached] [--account A]', bool: ['unattached'], run: (S, A) => rows(S, A, [['id', 'ID'], ['name', 'NAME'], ['gb', 'GB'], ['kind', 'KIND'], ['attached', 'ATTACHED-TO'], ['account', 'ACCOUNT'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]], select(S, A, 'disk').map(r => ({ id: r.id, name: r.name, gb: r.gb, kind: r.kind, attached: r.attach ? (S.L.d.res.find(x => x.id === r.attach) || { name: r.attach }).name : '-', account: acctName(S.L, r.acct), monthly: cost(S.L, r) }))) });
def('disk', 'delete', { d: 'Supprime des volumes non attachés.', u: 'cloud disk delete <id>... | --unattached [--account A] --yes', bool: ['unattached', 'yes', 'dry-run'], run: (S, A) => { const l = select(S, A, 'disk'); guardBulk(A, l, 'La suppression'); return withDelta(S, A, l, 'supprimé', r => { A0(S, 'res.delete', { id: r.id }); return `${r.id} (${r.name}, ${r.gb} Go) : supprimé`; }); } });
group('snapshot', 'Instantanés de volumes');
def('snapshot', 'list', { d: 'Liste les instantanés (--older-than JOURS).', u: 'cloud snapshot list [--older-than 180]', run: (S, A) => rows(S, A, [['id', 'ID'], ['name', 'NAME'], ['gb', 'GB'], ['age', 'AGE-DAYS'], ['account', 'ACCOUNT'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]], select(S, A, 'snap').map(r => ({ id: r.id, name: r.name, gb: r.gb, age: r.ageDays, account: acctName(S.L, r.acct), monthly: cost(S.L, r) }))) });
def('snapshot', 'delete', { d: 'Supprime des instantanés.', u: 'cloud snapshot delete <id>... | --older-than 180 --yes', bool: ['yes', 'dry-run'], run: (S, A) => { const l = select(S, A, 'snap'); guardBulk(A, l, 'La suppression'); return withDelta(S, A, l, 'supprimé', r => { A0(S, 'res.delete', { id: r.id }); return `${r.id} (${r.name}, ${r.ageDays} j) : supprimé`; }); } });
group('ip', 'Adresses IPv4 publiques');
def('ip', 'list', { d: 'Liste les adresses IP publiques.', u: 'cloud ip list [--unattached]', bool: ['unattached'], run: (S, A) => rows(S, A, [['id', 'ID'], ['name', 'NAME'], ['account', 'ACCOUNT'], ['attached', 'ATTACHED'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]], select(S, A, 'ip').map(r => ({ id: r.id, name: r.name, account: acctName(S.L, r.acct), attached: r.attach ? 'oui' : 'non', monthly: cost(S.L, r) }))) });
def('ip', 'release', { d: 'Libère des adresses non associées.', u: 'cloud ip release <id>... | --unattached --yes', bool: ['unattached', 'yes', 'dry-run'], run: (S, A) => { const l = select(S, A, 'ip'); guardBulk(A, l, 'La libération'); return withDelta(S, A, l, 'libérée', r => { A0(S, 'res.delete', { id: r.id }); return `${r.id} (${r.name}) : libérée`; }); } });

// -------- stockage objet et journaux
group('bucket', 'Stockage objet');
def('bucket', 'list', { d: 'Liste les compartiments.', u: 'cloud bucket list', run: (S, A) => rows(S, A, [['name', 'NAME'], ['region', 'REGION'], ['gb', 'GB'], ['tier', 'LIFECYCLE'], ['cold', 'COLD'], ['egress', 'EGRESS-GB'], ['pub', 'PUBLIC'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]], select(S, A, 'bucket').map(r => ({ name: r.name, region: r.region, gb: r.gb, tier: r.tier, cold: pct(r.coldPct), egress: r.egress, pub: r.pub ? 'oui' : 'non', monthly: cost(S.L, r) }))) });
def('bucket', 'tier', { d: 'Applique une règle de cycle de vie (std, ia, archive).', u: 'cloud bucket tier <nom> --class std|ia|archive', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'bucket'); const b = CL.costs(S.L).total; A0(S, 'bucket.tier', { id: r.id, tier: A.class }); return `${r.name} : cycle de vie « ${A.class} » appliqué\nÉconomie mensuelle estimée : ${mo(b - CL.costs(S.L).total)}`; } });
def('bucket', 'cdn', { d: 'Active ou désactive le CDN devant un compartiment.', u: 'cloud bucket cdn <nom> --on | --off', bool: ['on', 'off'], run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'bucket'); const b = CL.costs(S.L).total; A0(S, 'bucket.cdn', { id: r.id, on: !A.off }); return `${r.name} : CDN ${A.off ? 'désactivé' : 'activé'}\nÉconomie mensuelle estimée : ${mo(b - CL.costs(S.L).total)}`; } });
def('bucket', 'private', { d: 'Bloque l\'accès public d\'un compartiment.', u: 'cloud bucket private <nom>', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'bucket'); A0(S, 'bucket.private', { id: r.id }); return `${r.name} : accès public bloqué`; } });
def('bucket', 'move', { d: 'Migre un compartiment vers une autre région (frais de transfert inter-régions).', u: 'cloud bucket move <nom> --region R', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'bucket'); const gb = r.gb; const from = r.region; const b = CL.costs(S.L).total; A0(S, 'res.move', { id: r.id, region: A.region }); return `${r.name} : ${from} → ${A.region} (${num(gb)} Go)\nTransfert inter-régions unique : ${mo(CL.egressCost(gb, 3))}\nVariation du coût mensuel : ${mo(CL.costs(S.L).total - b)}`; } });
group('logs', 'Groupes de journaux');
def('logs', 'list', { d: 'Liste les groupes de journaux.', u: 'cloud logs list', run: (S, A) => rows(S, A, [['name', 'NAME'], ['ingest', 'INGEST-GB'], ['ret', 'RETENTION'], ['level', 'LEVEL'], ['account', 'ACCOUNT'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)]], select(S, A, 'logs').map(r => ({ name: r.name, ingest: r.ingest, ret: r.retention ? r.retention + ' j' : 'illimitée', level: r.verbose ? 'debug' : 'info', account: acctName(S.L, r.acct), monthly: cost(S.L, r) }))) });
def('logs', 'retention', { d: 'Définit la durée de conservation.', u: 'cloud logs retention <nom> --days N', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'logs'); const b = CL.costs(S.L).total; A0(S, 'logs.retention', { id: r.id, days: A.days }); return `${r.name} : rétention ${A.days} jours\nVariation mensuelle : ${mo(CL.costs(S.L).total - b)}`; } });
def('logs', 'level', { d: 'Change le niveau de journalisation applicatif.', u: 'cloud logs level <nom> --level info|debug', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || '', 'logs'); const b = CL.costs(S.L).total; A0(S, 'logs.level', { id: r.id, level: A.level }); return `${r.name} : niveau ${A.level}, ingestion ${num(r.ingest)} Go/mois\nVariation mensuelle : ${mo(CL.costs(S.L).total - b)}`; } });

// -------- tags
group('tag', 'Tags (étiquettes) et conformité');
def('tag', 'list', { d: 'Liste les tags d\'une ressource, ou les clés utilisées sur l\'organisation.', u: 'cloud tag list [<id|nom>]', run: (S, A) => { if (A._[0]) { const r = CL.find(S.L.d, A._[0]); return Object.keys(r.tags).map(k => `${k.padEnd(14)} ${r.tags[k]}`).join('\n') || '(aucun tag)'; } const m = {}; S.L.d.res.forEach(r => Object.keys(r.tags).forEach(k => { m[k] = (m[k] || 0) + 1; })); return rows(S, A, [['key', 'KEY'], ['count', 'RESOURCES']], Object.keys(m).sort().map(k => ({ key: k, count: m[k] }))); } });
def('tag', 'set', { d: 'Pose des tags sur des ressources (ids ou sélecteurs).', u: 'cloud tag set <id|nom>... | --type vm --account A --missing-tag owner  --tag k=v [--tag k=v] --yes', bool: ['yes', 'dry-run'], run: (S, A) => { const t = kv(A.tag); if (!A.tag) throw new CLIError('MissingParameter', 'au moins un --tag clé=valeur est obligatoire'); let l; const ty = A.type && !TYPES[A.type] && !FAMS[A.type] ? A.type : null; const all = S.L.d.res; if (A._.length && !A.account && !A.name && !A['missing-tag'] && !ty) l = A._.map(x => CL.find(S.L.d, x)); else { const a2 = Object.assign({}, A); delete a2.type; l = all.filter(r => (!ty || r.type === ty) && (!A.account || r.acct === acctId(S.L, A.account)) && (!A.name || glob(A.name, r.name)) && (!A['missing-tag'] || !r.tags[A['missing-tag']]) && (!A.region || r.region === A.region)); if (!A._.length && !A.account && !A.name && !A['missing-tag'] && !ty) throw new CLIError('MissingParameter', 'indiquez des ressources ou un sélecteur (--account, --name, --missing-tag, --type)'); } if (!l.length) throw new CLIError('NotFound', 'aucune ressource ne correspond.'); if (l.length > 1 && !A.yes && !A['dry-run'] && !A._.length) throw new CLIError('SafetyCheck', `${l.length} ressources seraient modifiées. Relancez avec --yes ou --dry-run.`); if (A['dry-run']) return l.map(r => `[dry-run] tag ${r.id} (${r.name})`).join('\n') + `\n${l.length} ressource(s). Aucune modification.`; let ok = 0; const errs = []; for (const r of l) { try { CL.act(S.L, 'res.tag', { id: r.id, tags: t }); ok++; } catch (e) { if (e instanceof CL.Err) errs.push(`Error (${e.code}) ${r.name}: ${e.message}`); else throw e; } } return `${ok} ressource(s) balisée(s) : ${Object.keys(t).map(k => k + '=' + t[k]).join(', ')}` + (errs.length ? '\n' + errs.slice(0, 5).join('\n') + (errs.length > 5 ? `\n… ${errs.length - 5} autre(s) refus` : '') : ''); } });
def('tag', 'unset', { d: 'Retire des tags (clés).', u: 'cloud tag unset <id|nom> <clé>...', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || ''); A0(S, 'res.untag', { id: r.id, keys: A._.slice(1) }); return `${r.name} : tags retirés (${A._.slice(1).join(', ')})`; } });
def('tag', 'audit', { d: 'Audit de conformité du balisage vis-à-vis de la politique (ou de --keys).', u: 'cloud tag audit [--keys env,owner,service,cost-center] [--account A] [--summary]', bool: ['summary'], run: (S, A) => { const L = S.L, d = L.d; const keys = A.keys ? A.keys.split(',') : CL.reqKeys(d); const c = CL.compliance(d, keys); evt(S, 'tag_audit', { keys }); const al = CL.allocate(L, 'cost-center'); const head = `Clés contrôlées : ${keys.join(', ')}\nConformité : ${c.ok}/${c.total} ressources (${pct(c.ratio, 1)})\nCoût non attribuable (clé cost-center) : ${mo(al.unallocated)}/mois (${pct(al.unallocRatio, 1)} de la facture)`; if (A.summary) return head; const list = c.bad.filter(r => !A.account || r.acct === acctId(L, A.account)).slice(0, 60); return head + '\n\n' + rows(S, A, [['name', 'RESOURCE'], ['type', 'TYPE'], ['account', 'ACCOUNT'], ['why', 'PROBLEM']], list.map(r => ({ name: r.name, type: r.type, account: acctName(L, r.acct), why: CL.tagIssues(d, r, keys).map(i => i.k + ' : ' + i.why).join(' ; ') }))) + (c.bad.length > list.length ? `\n… ${c.bad.length - list.length} autre(s)` : ''); } });

// -------- politiques
group('policy', 'Politiques d\'organisation (tags, régions, garde-fous)');
def('policy', 'show', { d: 'Affiche la politique de tags, les régions autorisées et les garde-fous.', u: 'cloud policy show', run: S => { const d = S.L.d; return [`Tags obligatoires : ${d.tagPolicy.required.join(', ') || '(aucun)'}  · mode : ${d.tagPolicy.mode === 'deny' ? 'REFUS (les créations non conformes échouent)' : 'AUDIT (signalement seulement)'}`, `Régions autorisées : ${d.gov.regions.join(', ')}`, `Blocage accès public stockage : ${d.gov.denyPublic ? 'oui' : 'non'}`, `MFA obligatoire : ${d.gov.mfa ? 'oui' : 'non'}  ·  Déploiement IaC seul : ${d.gov.iac ? 'oui' : 'non'}`, `Bac à sable : durée de vie ${d.gov.sbxTtl ? d.gov.sbxTtl + ' j' : 'illimitée'}`, `Rétention d'audit verrouillée ≥ 365 j : ${d.gov.auditMin ? 'oui' : 'non'}`].join('\n'); } });
def('policy', 'tags', { d: 'Définit les clés de tags obligatoires et le mode (audit|deny).', u: 'cloud policy tags --require env,owner,service,cost-center --mode audit|deny', run: (S, A) => { const d = S.L.d; A0(S, 'policy.tags', { required: A.require != null ? A.require.split(',').filter(Boolean) : d.tagPolicy.required, mode: A.mode || d.tagPolicy.mode }); return `Politique de tags mise à jour : ${d.tagPolicy.required.join(', ') || '(aucun)'} · ${d.tagPolicy.mode}`; } });
def('policy', 'regions', { d: 'Définit les régions autorisées.', u: 'cloud policy regions --allow eu-west-3,eu-west-1,eu-central-1,fr-sov-1', run: (S, A) => { if (!A.allow) throw new CLIError('MissingParameter', 'le paramètre --allow est obligatoire'); A0(S, 'gov.regions', { regions: A.allow.split(',') }); const pl = CL.placement(S.L).filter(p => p.kind === 'region'); return `Régions autorisées : ${A.allow}` + (pl.length ? `\n⚠ ${pl.length} ressource(s) hors périmètre : ${pl.map(p => p.res.name).join(', ')}` : ''); } });
def('policy', 'set', { d: 'Active un garde-fou : mfa, iac, deny-public, audit-lock.', u: 'cloud policy set --mfa true --iac true --deny-public true --audit-lock true', run: (S, A) => { const m = { mfa: 'mfa', iac: 'iac', 'deny-public': 'denyPublic', 'audit-lock': 'auditMin' }; const ks = Object.keys(m).filter(k => A[k] != null); if (!ks.length) throw new CLIError('MissingParameter', 'indiquez au moins --mfa, --iac, --deny-public ou --audit-lock'); ks.forEach(k => A0(S, 'gov.set', { key: m[k], value: /^(true|oui|1|on)$/i.test(A[k]) })); return ks.map(k => `${k} = ${A[k]}`).join('\n'); } });
def('policy', 'sandbox', { d: 'Durée de vie maximale des ressources de bac à sable.', u: 'cloud policy sandbox --ttl 14', run: (S, A) => { A0(S, 'gov.sbx', { days: A.ttl }); return `Bac à sable : suppression automatique après ${A.ttl} jours (0 = illimité)`; } });
group('gov', 'Gouvernance de la landing zone');
def('gov', 'check', { d: 'Contrôle les 10 garde-fous de la landing zone.', u: 'cloud gov check', run: S => { const cs = CL.controls(S.L); evt(S, 'gov_check'); return cs.map(c => `${c.ok ? '✔' : '✘'} ${c.t}\n    ${c.detail}`).join('\n') + `\n\n${cs.filter(c => c.ok).length}/${cs.length} garde-fous en place.`; } });
def('gov', 'placement', { d: 'Liste les ressources mal placées (région, données personnelles, données sensibles).', u: 'cloud gov placement', run: (S, A) => { const pl = CL.placement(S.L); return pl.length ? rows(S, A, [['name', 'RESOURCE'], ['region', 'REGION'], ['cls', 'DATA-CLASS'], ['why', 'PROBLEM']], pl.map(p => ({ name: p.res.name, region: p.res.region, cls: p.res.dataClass, why: p.why }))) : 'Toutes les ressources respectent les contraintes de localisation.'; } });
def('gov', 'move', { d: 'Déplace une ressource vers une autre région.', u: 'cloud gov move <id|nom> --region R', run: (S, A) => { const r = CL.find(S.L.d, A._[0] || ''); const from = r.region; A0(S, 'res.move', { id: r.id, region: A.region }); return `${r.name} : ${from} → ${A.region}${r.gb ? `\nTransfert inter-régions : ${mo(CL.egressCost(r.gb, 3))}` : ''}`; } });
def('gov', 'delete', { d: 'Supprime une ressource (bucket, journal, volume…).', u: 'cloud gov delete <id|nom> [--force]', bool: ['force'], run: (S, A) => { const r = CL.find(S.L.d, A._[0] || ''); A0(S, r.type === 'vm' ? 'vm.terminate' : 'res.delete', { id: r.id, force: !!A.force }); return `${r.name} supprimé`; } });
def('gov', 'exit', { d: 'Checklist de réversibilité (sortie du fournisseur).', u: 'cloud gov exit [set <critère> true|false]', run: (S, A) => { if (A._[0] === 'set') { A0(S, 'exit.set', { key: A._[1], value: /^(true|oui|1)$/i.test(A._[2] || '') }); } const d = S.L.d; return CL.EXIT.map(e => `${d.exit[e[0]] ? '✔' : '✘'} ${e[0].padEnd(9)} ${e[1]}`).join('\n') + `\n\n${CL.EXIT.filter(e => d.exit[e[0]]).length}/${CL.EXIT.length} critères satisfaits.`; } });

// -------- coûts
group('cost', 'Facture, explorateur de coûts, prévisions, économie unitaire');
const FILTER_OF = (S, A) => { const L = S.L; const f = {}; if (A.account) f.acct = [acctId(L, A.account)]; if (A.service) { const s = CL.SVC.find(x => x.toLowerCase() === String(A.service).toLowerCase()); if (!s) throw new CLIError('InvalidArgument', `service inconnu : ${A.service} (${CL.SVC.join(', ')})`); f.svc = [s]; } if (A.region) f.region = [A.region]; if (A.tag) f.tag = kv(A.tag); return f; };
def('cost', 'summary', { d: 'Cumul du mois et prévision, groupés par service, compte, région, usage, ressource ou tag.', u: 'cloud cost summary [--group-by service|account|region|usage|resource|type|tag:CLÉ] [--account A] [--service S] [--tag k=v] [--region R] [--top N]', run: (S, A) => {
  const L = S.L; const by = A['group-by'] || 'service'; if (!/^(service|account|region|usage|resource|type|tag:[A-Za-z][\w.-]*)$/.test(by)) throw new CLIError('InvalidArgument', `--group-by « ${by} » inconnu (service, account, region, usage, resource, type, tag:CLÉ)`);
  const f = FILTER_OF(S, A); const x = CL.explore(L, { groupBy: by, filter: f }); evt(S, 'cost_summary', { groupBy: by, filter: f }); evt(S, 'explorer', { groupBy: by, filter: f });
  const top = A.top ? +A.top : x.rows.length; const list = x.rows.slice(0, top);
  return `Novembre 2026 · 1–${L.d.day} (cumul) · prévision fin de mois\nCumul ${mo(x.mtd)}   Prévision ${mo(x.fc)}   (HT)\n\n` + rows(S, A, [['key', by.toUpperCase().replace('TAG:', 'TAG ')], ['mtd', 'MTD', r => mo(r.mtd)], ['fc', 'FORECAST', r => mo(r.fc)], ['share', 'SHARE', r => pct(r.share, 1)]], list);
} });
def('cost', 'top', { d: 'Les ressources les plus coûteuses.', u: 'cloud cost top [-n 10] [--account A]', run: (S, A) => { const x = CL.explore(S.L, { groupBy: 'resource', filter: FILTER_OF(S, A) }); evt(S, 'cost_top'); return rows(S, A, [['key', 'RESOURCE'], ['fc', 'EUR/MONTH', r => mo(r.fc)], ['share', 'SHARE', r => pct(r.share, 1)]], x.rows.slice(0, +(A.limit || 10))); } });
def('cost', 'forecast', { d: 'Historique, cumul et prévision du mois face aux budgets.', u: 'cloud cost forecast', run: S => { const L = S.L; const s = CL.forecastSeries(L); const mx = Math.max(...s.map(x => x.total)); const lines = s.map(x => `${x.m}  ${'█'.repeat(Math.round(x.total / mx * 30)).padEnd(30)} ${mo(x.total).padStart(14)}${x.fc ? '  (prévision)' : ''}`); const bs = L.d.budgets.map(b => { const st = CL.budgetStatus(L, b); return `  ${b.name.padEnd(28)} ${mo(st.actual).padStart(13)} / ${mo(b.amount)}  prévu ${pct(st.pctF)}  ${st.state}`; }); return lines.join('\n') + '\n\nBudgets\n' + (bs.length ? bs.join('\n') : '  aucun budget défini'); } });
def('cost', 'invoice', { d: 'Facture détaillée du mois (ligne par ligne), en tableau ou CSV pour redirection.', u: 'cloud cost invoice [--account A] [--service S] [--sort amount] [--limit N] [--csv]', bool: ['csv'], run: (S, A) => { const L = S.L; const f = FILTER_OF(S, A); evt(S, 'invoice_view', { filter: f }); if (A.csv) return CL.invoiceCsv(L, { filter: f }); const inv = CL.invoice(L, { filter: f, sort: A.sort }); const n = +(A.limit || 25); const head = `Facture ${inv.no} · ${inv.period} · compte payeur ${inv.payer}\nPrévision HT ${mo(inv.ht)} · TVA 20 % ${mo(inv.tva)} · TTC ${mo(inv.ttc)}\nEngagements : ${mo(inv.saved)} d'économies nettes ce mois\n`; return head + '\n' + rows(S, A, [['acct', 'ACCOUNT'], ['name', 'RESOURCE'], ['svc', 'SERVICE'], ['usage', 'USAGE'], ['qty', 'QTY'], ['amount', 'EUR/MONTH', l => mo(l.amount)]], inv.lines.slice(0, n).map(l => ({ acct: acctName(L, l.acct), name: l.name, svc: l.svc, usage: l.usage.slice(0, 44), qty: num(l.qty, l.qty < 100 ? 2 : 0) + ' ' + l.unit, amount: l.amount }))) + `\n… ${inv.nFiltered} lignes (${inv.nTotal} au total) ; --limit pour en voir plus, --csv pour exporter.`; } });
def('cost', 'unit', { d: 'Économie unitaire : coût par 1 000 billets vendus, par commande boutique.', u: 'cloud cost unit', run: S => { const u = CL.unit(S.L); evt(S, 'unit_view'); return `Billetterie : ${mo(u.cost)}/mois pour ${num(u.tickets)} billets → ${mo(u.per1000)} par 1 000 billets\nBoutique : ${mo(u.perOrder)} par commande (${num(S.L.d.kpi.orders)} commandes)\n(Une facture qui baisse ne prouve rien si le volume baisse aussi : suivez le coût unitaire.)`; } });
def('cost', 'anomalies', { d: 'Constats automatiques : dérives, gaspillages, expositions.', u: 'cloud cost anomalies', run: S => { const f = CL.findings(S.L); evt(S, 'findings_view'); return f.length ? f.map(x => `[${x.sev.toUpperCase()}] ${x.t}\n    ${x.w}`).join('\n') : 'Aucun constat.'; } });
group('alloc', 'Allocation des coûts : showback et chargeback');
def('alloc', 'show', { d: 'Répartition des coûts selon la clé d\'allocation (cost-center par défaut).', u: 'cloud alloc show [--key cost-center|service|env|owner]', run: (S, A) => { const a = CL.allocate(S.L, A.key); evt(S, 'alloc_view', { key: a.key }); return `Clé ${a.key} · mode ${S.L.d.alloc.mode} · coûts partagés ${S.L.d.alloc.shared}\n\n` + rows(S, A, [['key', a.key.toUpperCase()], ['direct', 'DIRECT', r => mo(r.direct)], ['share', 'SHARED', r => mo(r.share)], ['total', 'TOTAL', r => mo(r.total)]], a.rows) + `\n\nNon alloué (tag absent ou invalide) : ${mo(a.unallocated)} (${pct(a.unallocRatio, 1)})\nCoûts partagés (réseau commun, support, engagements) : ${mo(a.shared)}`; } });
def('alloc', 'set', { d: 'Configure l\'allocation : clé, mode (showback|chargeback), partage des coûts communs.', u: 'cloud alloc set [--key K] [--mode showback|chargeback] [--shared proportional|even|none]', run: (S, A) => { A0(S, 'alloc.set', { key: A.key, mode: A.mode, shared: A.shared }); const a = S.L.d.alloc; return `Allocation : clé ${a.key}, mode ${a.mode}, partage ${a.shared}`; } });
def('alloc', 'publish', { d: 'Publie le rapport mensuel de refacturation aux responsables de centres de coûts.', u: 'cloud alloc publish', run: S => { const r = A0(S, 'report.publish', {}); return `Rapport publié (clé ${r.key}, mode ${r.mode}) : ${r.rows} centres, ${pct(r.unalloc, 1)} non alloué sur ${mo(r.total)}.${r.unalloc > 0.05 ? '\n⚠ Plus de 5 % non alloué : les responsables contesteront les chiffres.' : ''}`; } });

// -------- budgets
group('budget', 'Budgets et alertes');
const alertsOf = (A, notify) => (A.alert || []).map(x => { const [p, t] = String(x).split(':'); if (!/^\d+(\.\d+)?$/.test(p)) throw new CLIError('InvalidArgument', `--alert « ${x} » : format POURCENT[:actual|forecast]`); return { pct: +p, type: t || 'actual', to: notify }; });
def('budget', 'list', { d: 'Liste les budgets, leur consommation et leur état.', u: 'cloud budget list', run: (S, A) => { const L = S.L; return rows(S, A, [['id', 'ID'], ['name', 'NAME'], ['scope', 'SCOPE'], ['amount', 'AMOUNT', r => mo(r.amount)], ['actual', 'ACTUAL', r => mo(r.actual)], ['fc', 'FORECAST', r => mo(r.fc)], ['alerts', 'ALERTS'], ['state', 'STATE']], L.d.budgets.map(b => { const s = CL.budgetStatus(L, b); return { id: b.id, name: b.name, scope: CL.scopeLabel(L.d, b.scope), amount: b.amount, actual: s.actual, fc: s.fc, alerts: b.alerts.map(a => a.pct + '%' + (a.type === 'forecast' ? 'p' : '')).join(','), state: s.state }; })); } });
def('budget', 'create', { d: 'Crée un budget mensuel avec seuils d\'alerte.', u: 'cloud budget create --name N --amount EUR [--account A] [--service S] [--tag k=v] --alert 80:actual --alert 100:forecast --notify a@b.fr[,c@d.fr]', run: (S, A) => { const notify = (A.notify || []).flatMap(x => x.split(',')).map(x => x.trim()).filter(Boolean); const sc = {}; if (A.account) sc.acct = A.account; if (A.service) sc.svc = A.service; if (A.tag) { const t = kv(A.tag); const k = Object.keys(t)[0]; sc.tag = { k, v: t[k] }; } const b = A0(S, 'budget.create', { name: A.name, amount: +A.amount, scope: sc, alerts: alertsOf(A, notify) }); return `Budget ${b.name} créé (${b.id}) : ${mo(b.amount)}/mois · ${CL.scopeLabel(S.L.d, b.scope)} · ${b.alerts.length} seuil(s)`; } });
def('budget', 'delete', { d: 'Supprime un budget.', u: 'cloud budget delete <id|nom>', run: (S, A) => { A0(S, 'budget.delete', { id: A._[0] }); return `Budget ${A._[0]} supprimé`; } });
def('budget', 'show', { d: 'Détail d\'un budget et des alertes déclenchées.', u: 'cloud budget show <id|nom>', run: (S, A) => { const L = S.L; const b = L.d.budgets.find(x => x.id === A._[0] || x.name === A._[0]); if (!b) throw new CLIError('NotFound', `budget introuvable : ${A._[0] || '(vide)'}`); const s = CL.budgetStatus(L, b); return [`${b.name} (${b.id}) · ${CL.scopeLabel(L.d, b.scope)}`, `Montant ${mo(b.amount)} · cumul ${mo(s.actual)} (${pct(s.pctA)}) · prévision ${mo(s.fc)} (${pct(s.pctF)})`].concat(b.alerts.map(a => `  seuil ${a.pct} % ${a.type === 'forecast' ? 'prévu' : 'réel'} → ${a.to.join(', ')}  ${s.fired.includes(a) ? '🔔 déclenché' : 'non atteint'}`)).join('\n'); } });

// -------- recommandations
group('advisor', 'Recommandations d\'optimisation');
const recRow = r => ({ id: r.id, kind: CL.REC_KIND[r.kind], saving: r.saving, risk: r.risk, title: r.title });
def('advisor', 'list', { d: 'Liste les recommandations triées par économie mensuelle.', u: 'cloud advisor list [--kind rightsize|idle|schedule|spot|orphan|oldsnap|ip|tier|cdn|loglevel|logret] [--account A] [--min-saving EUR] [--limit N]', run: (S, A) => { evt(S, 'advisor_view'); let l = CL.recs(S.L); if (A.kind) l = l.filter(r => r.kind === A.kind); if (A.account) l = l.filter(r => r.acct === acctId(S.L, A.account)); if (A['min-saving']) l = l.filter(r => r.saving >= +A['min-saving']); const n = +(A.limit || 20); return rows(S, A, [['id', 'ID'], ['kind', 'KIND'], ['saving', 'SAVING/MO', r => mo(r.saving)], ['risk', 'RISK'], ['title', 'ACTION']], l.slice(0, n).map(recRow)) + (l.length > n ? `\n… ${l.length - n} autre(s) ; --limit pour en voir plus.` : ''); } });
def('advisor', 'summary', { d: 'Potentiel d\'économie par catégorie.', u: 'cloud advisor summary', run: (S, A) => { const s = CL.savingsSummary(S.L); evt(S, 'advisor_view'); return rows(S, A, [['kind', 'KIND', r => CL.REC_KIND[r.kind]], ['n', 'COUNT'], ['saving', 'SAVING/MO', r => mo(r.saving)]], s.items) + `\n\nTotal : ${mo(s.total)}/mois (${pct(s.ratio, 1)} de la facture) sur ${s.count} recommandations.`; } });
def('advisor', 'apply', { d: 'Applique des recommandations (ids, --kind, ou --all). Le risque max par défaut est « faible ».', u: 'cloud advisor apply <id>... | --kind K | --all [--max-risk faible|moyen|élevé] [--account A] --yes', bool: ['all', 'yes', 'dry-run'], run: (S, A) => { let l = CL.recs(S.L); const ord = { faible: 0, moyen: 1, 'élevé': 2 }; const mx = ord[A['max-risk'] || 'faible']; if (mx == null) throw new CLIError('InvalidArgument', '--max-risk : faible, moyen ou élevé'); if (A._.length) { l = A._.map(id => { const r = l.find(x => x.id === id); if (!r) throw new CLIError('NotFound', `recommandation introuvable ou déjà traitée : ${id}`); return r; }); } else if (A.kind || A.all) { if (A.kind) l = l.filter(r => r.kind === A.kind); if (A.account) l = l.filter(r => r.acct === acctId(S.L, A.account)); l = l.filter(r => ord[r.risk] <= mx); } else throw new CLIError('MissingParameter', 'indiquez des identifiants, --kind K ou --all'); if (!l.length) throw new CLIError('NotFound', 'aucune recommandation ne correspond.'); if (l.length > 1 && !A.yes && !A['dry-run'] && !A._.length) throw new CLIError('SafetyCheck', `${l.length} recommandations seraient appliquées (économie ${mo(l.reduce((a, r) => a + r.saving, 0))}/mois). Relancez avec --yes ou --dry-run.`); const L = S.L; const before = CL.costs(L).total; if (A['dry-run']) return l.map(r => `[dry-run] ${r.title}  (${mo(r.saving)}/mois)`).join('\n'); const out = []; for (const r of l) { try { CL.act(L, 'rec.apply', { id: r.id }); out.push(`✔ ${r.title}`); } catch (e) { if (e instanceof CL.Err) out.push(`Error (${e.code}) ${r.name}: ${e.message}`); else throw e; } } return out.join('\n') + `\n\nÉconomie mensuelle réalisée : ${mo(before - CL.costs(L).total)}`; } });
def('advisor', 'dismiss', { d: 'Ignore une recommandation (elle ne sera plus proposée).', u: 'cloud advisor dismiss <id>', run: (S, A) => { A0(S, 'rec.dismiss', { id: A._[0] }); return `Recommandation ${A._[0]} ignorée`; } });

// -------- engagements
group('commitment', 'Réservations et savings plans');
def('commitment', 'list', { d: 'Engagements actifs, utilisation et couverture.', u: 'cloud commitment list', run: (S, A) => { const c = CL.costs(S.L); const L = S.L; const st = id => c.stat.ri.concat(c.stat.sp).find(x => x.id === id); const body = rows(S, A, [['id', 'ID'], ['kind', 'KIND'], ['detail', 'DETAIL'], ['term', 'TERM'], ['pay', 'PAYMENT'], ['monthly', 'EUR/MONTH', r => mo(r.monthly)], ['util', 'UTILIZATION']], L.d.commits.map(m => ({ id: m.id, kind: m.kind === 'ri' ? 'réservation' : 'savings plan', detail: m.kind === 'ri' ? `${m.count} × ${m.type}` : `${num(m.hourly, 2)} €/h`, term: m.term + ' an' + (m.term > 1 ? 's' : ''), pay: CL.PAYNAME[m.pay], monthly: c.lines.find(l => l.res === m.id).amount, util: pct((st(m.id) || { util: 0 }).util) }))); return body + `\n\nCouverture du calcul à la demande : ${pct(c.stat.coverage, 1)} · économie nette ce mois : ${mo(c.stat.saved)}`; } });
def('commitment', 'advice', { d: 'Base stable éligible et suggestions d\'achat.', u: 'cloud commitment advice', run: (S, A) => { const a = CL.reservationAdvice(S.L); evt(S, 'commit_advice'); return `Base stable (instances 24 h/24, hors Spot, pics, dev et batch) : ${a.steady.count} instances ≈ ${num(a.steady.hourly, 2)} €/h à la demande\nCouverture actuelle : ${pct(a.coverage, 1)}\n\n` + (a.ri.length ? rows(S, A, [['type', 'TYPE'], ['count', 'UNCOVERED'], ['od', 'ON-DEMAND/MO', r => mo(r.od)], ['saving', 'SAVING-1Y/MO', r => mo(r.saving)]], a.ri) : 'Rien à réserver : la base stable est déjà couverte.') + `\n\nRègle de prudence : n'engagez que le socle dont vous êtes sûr dans 12 mois, jamais les pics ni les environnements amenés à disparaître.`; } });
def('commitment', 'simulate', { d: 'Simule un achat (économie, utilisation, cash immédiat) sans l\'acheter.', u: 'cloud commitment simulate --kind ri|sp --term 1|3 --pay none|partial|all [--type T --count N | --hourly EUR]', run: (S, A) => { const spec = { kind: A.kind, term: +(A.term || 1), pay: A.pay || 'none' }; if (A.kind === 'ri') { spec.type = A.type; spec.count = +A.count; if (!TYPES[spec.type] || !(spec.count >= 1)) throw new CLIError('MissingParameter', 'pour une réservation : --type T --count N'); } else if (A.kind === 'sp') { spec.hourly = +A.hourly; if (!(spec.hourly >= 0.1)) throw new CLIError('MissingParameter', 'pour un savings plan : --hourly EUR (≥ 0,10)'); } else throw new CLIError('MissingParameter', '--kind ri|sp est obligatoire'); const x = CL.commitSim(S.L, spec); evt(S, 'commit_simulate', spec); return `Engagement simulé : ${mo(x.monthly)}/mois · total ferme ${mo(x.commitTotal, 0)} · cash immédiat ${mo(x.upfront, 0)}\nFacture mensuelle : ${mo(x.before)} → ${mo(x.after)}  (économie ${mo(x.saved)})\nUtilisation de l'engagement : ${pct(x.util, 1)} · couverture globale : ${pct(x.coverage, 1)}\nRisque : ${x.risk}`; } });
def('commitment', 'buy', { d: 'Achète un engagement (ferme : annulation seulement le jour même).', u: 'cloud commitment buy --kind ri|sp --term 1|3 --pay none|partial|all [--type T --count N | --hourly EUR] [--region R] [--yes]', bool: ['yes'], run: (S, A) => { const spec = { kind: A.kind, term: +(A.term || 1), pay: A.pay || 'none', region: A.region }; if (A.kind === 'ri') { spec.type = A.type; spec.count = +A.count; } else spec.hourly = +A.hourly; const x = CL.commitSim(S.L, Object.assign({}, spec, { region: spec.region || 'eu-west-3' })); const go = () => { const c = A0(S, 'commit.buy', spec); return `Engagement ${c.id} acheté. Facture mensuelle prévue : ${mo(CL.costs(S.L).total)}`; }; if (A.yes) return go(); S.pending = ans => /^(o|oui|y|yes)$/i.test(ans.trim()) ? { out: go() } : { out: 'Achat annulé.' }; return { ask: `Engagement ferme de ${mo(x.commitTotal, 0)} sur ${spec.term} an(s) (utilisation estimée ${pct(x.util)}).\nAnnulable uniquement aujourd'hui. Confirmer ? [oui/non] ` }; } });
def('commitment', 'cancel', { d: 'Annule un engagement acheté le jour même.', u: 'cloud commitment cancel <id>', run: (S, A) => { A0(S, 'commit.cancel', { id: A._[0] }); return `Engagement ${A._[0]} annulé`; } });

// -------- décision cloud vs on-prem, indicateurs
group('tco', 'Coût total de possession : sur site, cloud, hybride');
def('tco', 'show', { d: 'Compare les trois stratégies sur la durée choisie.', u: 'cloud tco show', run: (S, A) => { const L = S.L; const t = CL.tco(L); evt(S, 'tco_view'); const p = L.d.tco; const f = (n, y) => [n, mo(y.yearly || 0, 0), mo(y.total, 0)]; return `Hypothèses : base ${p.base} unités toute l'année, pic ${p.peak} unités pendant ${p.peakMonths} mois/an, horizon ${p.years} ans, couverture d'engagement ${pct(p.cover)}\n` + rows(S, A, [['s', 'STRATEGY'], ['y', 'EUR/YEAR'], ['t', 'TOTAL-' + p.years + 'Y']], [f('sur site (dimensionné pour le pic)', t.onprem), f('cloud (base + pic à la demande)', t.cloud), f('hybride (base sur site, pic cloud)', t.hybrid)]) + `\n\nLa moins chère : ${t.best}. Taux d'utilisation moyen d'une capacité dimensionnée pour le pic : ${pct(t.util)}.${p.decision ? `\nDécision enregistrée : ${p.decision}` : ''}`; } });
def('tco', 'set', { d: 'Modifie une hypothèse (base, peak, peakMonths, years, capex, perServer, serverOpex, licencePct, fte, fteCost, egressGb, cloudFte, cover).', u: 'cloud tco set <clé> <valeur>', run: (S, A) => { A0(S, 'tco.set', { key: A._[0], value: A._[1] }); return `${A._[0]} = ${A._[1]}`; } });
def('tco', 'decide', { d: 'Enregistre la stratégie retenue (onprem, cloud, hybrid).', u: 'cloud tco decide <onprem|cloud|hybrid>', run: (S, A) => { A0(S, 'tco.decide', { strategy: A._[0] }); const b = CL.tco(S.L).best; return `Décision enregistrée : ${A._[0]}${A._[0] === b ? ' (la moins chère sur les hypothèses actuelles)' : ` — attention, ${b} est moins chère sur ces hypothèses`}`; } });
group('kpi', 'Indicateurs d\'activité pour l\'économie unitaire'); def('kpi', 'set', { d: 'Met à jour les volumes d\'activité du mois (billets, commandes).', u: 'cloud kpi set [--tickets N] [--orders N]', run: (S, A) => { A0(S, 'kpi.set', { tickets: +A.tickets || 0, orders: +A.orders || 0 }); const k = S.L.d.kpi; return `Billets : ${num(k.tickets)} · commandes : ${num(k.orders)}`; } });
def('kpi', 'show', { d: 'Affiche les indicateurs.', u: 'cloud kpi show', run: S => { const k = S.L.d.kpi; return `Billets vendus/mois : ${num(k.tickets)}\nCommandes boutique/mois : ${num(k.orders)}`; } });

const GLOSSARY = Object.assign({}, CL.GLOSS, { FinOps: 'Pratique de gestion financière du cloud : Inform, Optimize, Operate. Responsabilité partagée entre finance, technique et métier.', showback: 'Montrer à chaque équipe ce qu\'elle consomme, sans la facturer.', chargeback: 'Refacturer réellement la consommation au budget de l\'équipe.', rightsizing: 'Ajuster la taille des ressources à la charge réellement mesurée (p95).', landingzone: 'Socle de comptes, réseau, identités et garde-fous préparé avant d\'héberger des charges.' });
def('cost', 'glossary', { d: 'Définitions des termes FinOps.', u: 'cloud cost glossary [terme]', run: (S, A) => { if (A._[0]) { const k = Object.keys(GLOSSARY).find(x => x.toLowerCase() === A._[0].toLowerCase()); if (!k) throw new CLIError('NotFound', `terme inconnu : ${A._[0]}`); return `${k} : ${GLOSSARY[k]}`; } return Object.keys(GLOSSARY).map(k => `${k.padEnd(12)} ${GLOSSARY[k]}`).join('\n'); } });

// ===================================================================== aide, sous-commandes
const GORDER = ['cost', 'budget', 'advisor', 'commitment', 'vm', 'db', 'disk', 'snapshot', 'ip', 'lb', 'nat', 'bucket', 'logs', 'tag', 'policy', 'gov', 'alloc', 'tco', 'kpi', 'account', 'region'];
const rootHelp = () => `${VERSION}\n\nUsage : cloud [--output table|json|csv|text|yaml] <groupe> <commande> [options]\n\nGroupes :\n` + GORDER.map(g => `  ${g.padEnd(11)} ${GROUPS[g]}`).join('\n') + `\n\nAutres : cloud whoami · cloud version · cloud <groupe> --help · cloud <groupe> <commande> --help\nFiltres de tube disponibles : grep, head, tail, sort, uniq, wc, cut, awk, tr, column, jq. Redirection > et >> vers des fichiers locaux (ls, cat).`;
const groupHelp = g => `cloud ${g} — ${GROUPS[g]}\n\nCommandes :\n` + Object.keys(DEF[g]).map(c => `  ${c.padEnd(11)} ${DEF[g][c].d}`).join('\n') + `\n\nDétail : cloud ${g} <commande> --help`;
function suggest(word, list) { const w = word.toLowerCase(); const cand = list.filter(x => x.startsWith(w) || w.startsWith(x) || lev(x, w) <= 2); return cand.length ? `\n\nVouliez-vous dire :\n${cand.slice(0, 4).map(x => '    ' + x).join('\n')}` : ''; }
function lev(a, b) { const m = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) m[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return m[a.length][b.length]; }
function runCloud(S, args) {
  if (!args.length || args[0] === '--help' || args[0] === '-h' || args[0] === 'help') return { out: rootHelp() };
  if (args[0] === 'version' || args[0] === '--version') return { out: VERSION };
  if (args[0] === 'whoami') return { out: `quentin.magnan@aurora-sport.fr · rôle FinOps-Admin · organisation aurora-management · SSO + MFA` };
  const pre = []; while (args[0] && /^(-o|--output)$/.test(args[0])) { pre.push(args[0], args[1]); args = args.slice(2); }
  args = pre.concat(args); const gi = pre.length; const g = args[gi];
  if (!DEF[g]) return { out: `Error (InvalidCommand): « ${g} » n'est pas un groupe de commandes. Voir « cloud --help ».${suggest(g || '', GORDER)}`, err: 2 };
  const c = args[gi + 1];
  if (!c || c === '--help' || c === '-h') return { out: groupHelp(g) };
  if (!DEF[g][c]) return { out: `Error (InvalidCommand): « cloud ${g} ${c} » n'existe pas.${suggest(c, Object.keys(DEF[g]))}\n\n${groupHelp(g)}`, err: 2 };
  const rest = pre.concat(args.slice(gi + 2));
  if (rest.includes('--help') || rest.includes('-h')) return { out: `${DEF[g][c].d}\n\nUsage : ${DEF[g][c].u}` };
  const cmd = DEF[g][c]; let A; try { A = parseArgs(rest, cmd); } catch (e) { return { out: `Error (InvalidArgument): ${e.message}\nUsage : ${cmd.u}`, err: 2 }; }
  try { const r = cmd.run(S, A); if (r && typeof r === 'object' && (r.ask || r.out != null)) return r; return { out: r == null ? '' : String(r) }; }
  catch (e) { if (e instanceof CLIError || e instanceof CL.Err) return { out: `Error (${e.code}): ${e.message}`, err: e.code === 'InvalidArgument' || e.code === 'MissingParameter' ? 2 : 1 }; throw e; }
}
CL.cli.DEF = DEF; CL.cli.GROUPS = GROUPS; CL.cli.runCloud = runCloud; CL.cli.GORDER = GORDER;

// Adaptateurs des API de fournisseur sur le même inventaire FinOps.
const subscription = '00000000-0000-4000-8000-000000000101';
const azScope = '/subscriptions/' + subscription;
const accountNumbers = { 'acc-mgmt': '111122223333', 'acc-prod': '111122223334', 'acc-tick': '111122223335',
  'acc-data': '111122223336', 'acc-dev': '111122223337', 'acc-sbx': '111122223338', 'acc-security': '111122223339' };
const sku = {
  'gp.medium': 't3.medium', 'gp.large': 'm6i.large', 'gp.xlarge': 'm6i.xlarge', 'gp.2xlarge': 'm6i.2xlarge', 'gp.4xlarge': 'm6i.4xlarge',
  'cpu.large': 'c6i.large', 'cpu.xlarge': 'c6i.xlarge', 'cpu.2xlarge': 'c6i.2xlarge',
  'mem.large': 'r6i.large', 'mem.xlarge': 'r6i.xlarge', 'mem.2xlarge': 'r6i.2xlarge',
};
const azureSku = { 'gp.medium': 'Standard_B1ms', 'gp.large': 'Standard_D2s_v5', 'gp.xlarge': 'Standard_D4s_v5' };
const isAzure = r => r.acct === 'acc-dev' && ['vm', 'disk'].includes(r.type);
const awsId = r => r.type === 'ip' ? r.id.replace(/^eip-/, 'eipalloc-') : r.id;
const azureId = r => azScope + '/resourceGroups/aurora-dev/providers/Microsoft.Compute/' +
  (r.type === 'vm' ? 'virtualMachines/' : 'disks/') + r.name;
const arn = r => `arn:aws:ec2:${r.region}:${accountNumbers[r.acct]}:${{ vm: 'instance', disk: 'volume', snap: 'snapshot', ip: 'elastic-ip' }[r.type]}/${awsId(r)}`;
const awsTags = r => Object.entries({ Name: r.name, ...r.tags }).map(([Key, Value]) => ({ Key, Value }));
const offeringId = type => 'e0000000-0000-4000-8000-' + String(Object.keys(sku).indexOf(type) + 1).padStart(12, '0');
const requireValue = (x, label) => { if (!x || (Array.isArray(x) && !x.length)) E('MissingParameter', 'Missing required parameter: ' + label); return x; };
const shorthand = s => Object.fromEntries([...s.matchAll(/(?:^|,)(\w+)=([^=]*?)(?=,\w+=|$)/g)].map(m => [m[1], m[2]]));
const jsonArg = (S, s, label) => {
  requireValue(s, label);
  const local = /^(file:\/\/|@)(.+)$/.exec(s);
  try { return JSON.parse(local ? files(S)[local[2].replace(/^\.\//, '')] : s); }
  catch (_) { E('ValidationException', 'Invalid JSON for ' + label); }
};
const arr = (A, k) => A[k] || [];
function vendorOptions(args) {
  const options = {};
  const short = { '-o': '--output', '-n': '--name', '-g': '--resource-group', '-s': '--start-date', '-e': '--end-date' };
  const flags = ['--yes', '--show-details', '--no-include-marketplace', '--dry-run'];
  for (let i = 0; i < args.length;) {
    const token = short[args[i]] || args[i];
    i++;
    if (!token.startsWith('--')) E('ValidationException', 'Unknown argument: ' + token);
    const eq = token.indexOf('=');
    const k = token.slice(2, eq < 0 ? undefined : eq);
    const values = eq < 0 ? [] : [token.slice(eq + 1)];
    if (!flags.includes(token)) {
      while (i < args.length && !args[i].startsWith('-')) values.push(args[i++]);
      requireValue(values, '--' + k);
    }
    options[k] = values;
  }
  return options;
}
function cliQuery(data, expr) {
  if (!expr) return data;
  // Sous-ensemble JMESPath des exercices : chemin, projection et filtre d’égalité.
  const path = /^([\w.]*)(\[\?([\w.]+)\s*==\s*['`]([^'`]+)['`]\]|\[\]|\[\*\])(?:\.(.+))?$/.exec(expr);
  if (path) {
    const list = path[1] ? cliQuery(data, path[1].replace(/\.$/, '')) : data;
    if (!Array.isArray(list)) return null;
    const filtered = path[3] ? list.filter(r => String(cliQuery(r, path[3])) === path[4]) : list;
    return path[5] ? filtered.flatMap(r => {
      const result = cliQuery(r, path[5]);
      return result == null ? [] : result;
    }) : filtered;
  }
  if (/^[\w.]+$/.test(expr)) return expr.split('.').reduce((value, k) => value == null ? null : value[k], data);
  E('ValidationException', 'Unsupported JMESPath expression: ' + expr);
}
const AWS = {};
const AZ = {};
const vendor = (table, name, options, run) => { table[name] = { options: options.split(' ').filter(Boolean), run }; };
function runVendor(S, cmd, args) {
  const table = cmd === 'aws' ? AWS : AZ;
  const i = args.findIndex(a => a.startsWith('-') || a === 'help');
  const words = args.slice(0, i < 0 ? args.length : i);
  const name = words.join(' ');
  const command = table[name];
  if (!name || args.includes('--help') || args.includes('help') || (!command && Object.keys(table).some(k => k.startsWith(name + ' ')))) {
    const matches = Object.keys(table).filter(k => !name || k === name || k.startsWith(name + ' '));
    return { out: matches.map(k => cmd + ' ' + k + ' ' + table[k].options.map(x => '[--' + x + ' …]').join(' ')).join('\n') };
  }
  try {
    if (!command) E('InvalidCommand', 'Invalid choice: ' + name);
    const A = vendorOptions(args.slice(words.length));
    for (const k of Object.keys(A)) {
      if (!command.options.includes(k) && !['query', 'output', 'region', 'subscription'].includes(k)) E('ValidationException', 'Unknown options: --' + k);
    }
    const arg = k => A[k] && A[k][0];
    const data = cliQuery(command.run(S, A, arg), arg('query'));
    if (data === undefined || arg('output') === 'none') return { out: '' };
    if (['text', 'tsv'].includes(arg('output'))) {
      const row = x => x && typeof x === 'object' ? Object.values(x).join('\t') : String(x ?? 'None');
      return { out: Array.isArray(data) ? data.map(row).join('\n') : row(data) };
    }
    if (arg('output') === 'table' && Array.isArray(data) && data.length && typeof data[0] === 'object') {
      return { out: render(S, {}, Object.keys(data[0]).map(k => [k, k]), data) };
    }
    return { out: JSON.stringify(data ?? null, null, 2) };
  } catch (e) {
    if (!(e instanceof CLIError || e instanceof CL.Err)) throw e;
    if (cmd === 'az' && e.code === 'InvalidCommand') return { out: `ERROR: '${words[words.length - 1]}' is misspelled or not recognized by the system.`, err: 2 };
    if (cmd === 'az') return { out: `ERROR: (${e.code}) ${e.message}`, err: 1 };
    if (['MissingParameter', 'ValidationException', 'InvalidCommand'].includes(e.code)) return { out: 'aws: error: ' + e.message, err: 2 };
    return { out: `An error occurred (${e.code}) when calling the ${words.at(-1).split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('')} operation: ${e.message}`, err: 1 };
  }
}
function awsInventory(S, A, type, ids, fields) {
  let list = S.L.d.res.filter(r => r.type === type && !isAzure(r) && (!A.region || r.region === A.region[0]));
  if (ids.length) list = ids.map(id => {
    const r = list.find(x => awsId(x) === id);
    if (!r) E(({ vm: 'InvalidInstanceID.NotFound', disk: 'InvalidVolume.NotFound', snap: 'InvalidSnapshot.NotFound', ip: 'InvalidAllocationID.NotFound' })[type], 'The ID ' + id + ' does not exist');
    return r;
  });
  for (const item of arr(A, 'filters')) {
    const { Name, Values } = shorthand(item);
    const get = Name && (Name.startsWith('tag:') ? r => Name === 'tag:Name' ? r.name : r.tags[Name.slice(4)] : fields[Name]);
    if (!get || !Values) E('InvalidParameterValue', 'Invalid filter: ' + item);
    list = list.filter(r => Values.split(',').some(v => glob(v, String(get(r)))));
  }
  return list;
}
const instances = (S, A) => awsInventory(S, A, 'vm', arr(A, 'instance-ids'), { 'instance-state-name': r => r.state, 'instance-type': r => sku[r.size] });
const instance = r => ({ InstanceId: awsId(r), InstanceType: sku[r.size], State: { Name: r.state, Code: r.state === 'running' ? 16 : 80 },
  InstanceLifecycle: r.pricing === 'spot' ? 'spot' : undefined, Tags: awsTags(r) });
const volumeFields = { status: r => r.attach ? 'in-use' : 'available' };
vendor(AWS, 'ec2 describe-instances', 'instance-ids filters', (S, A) => ({ Reservations: instances(S, A).map(r => ({ OwnerId: accountNumbers[r.acct], Instances: [instance(r)] })) }));
vendor(AWS, 'ec2 describe-volumes', 'volume-ids filters', (S, A) => ({
  Volumes: awsInventory(S, A, 'disk', arr(A, 'volume-ids'), volumeFields).map(r => ({ VolumeId: awsId(r), State: volumeFields.status(r),
    Size: r.gb, Attachments: r.attach ? [{ InstanceId: r.attach }] : [], Tags: awsTags(r) })),
}));
vendor(AWS, 'ec2 describe-snapshots', 'owner-ids snapshot-ids filters', (S, A) => ({
  Snapshots: awsInventory(S, A, 'snap', arr(A, 'snapshot-ids'), { status: r => r.state }).map(r => ({ SnapshotId: awsId(r), State: r.state,
    StartTime: new Date(Date.parse(S.L.d.now) - r.ageDays * 86400000).toISOString(), VolumeSize: r.gb, Tags: awsTags(r) })),
}));
vendor(AWS, 'ec2 describe-addresses', 'allocation-ids filters', (S, A) => ({
  Addresses: awsInventory(S, A, 'ip', arr(A, 'allocation-ids'), { 'association-id': r => r.attach }).map(r => ({ AllocationId: awsId(r),
    AssociationId: r.attach || undefined, Domain: 'vpc', Tags: awsTags(r) })),
}));
for (const [command, label, type] of [['delete-volume', 'volume-id', 'disk'], ['delete-snapshot', 'snapshot-id', 'snap'], ['release-address', 'allocation-id', 'ip']]) {
  vendor(AWS, 'ec2 ' + command, label, (S, A, arg) => {
    const [r] = awsInventory(S, A, type, [requireValue(arg(label), label)], {});
    act(S, 'res.delete', { id: r.id });
  });
}
for (const [command, result, state] of [['stop', 'Stopping', 'stopped'], ['start', 'Starting', 'running'], ['terminate', 'Terminating', 'terminated']]) {
  vendor(AWS, 'ec2 ' + command + '-instances', 'instance-ids dry-run', (S, A) => {
    requireValue(A['instance-ids'], 'instance-ids');
    const list = instances(S, A);
    if (A['dry-run']) E('DryRunOperation', 'Request would have succeeded, but DryRun flag is set.');
    return { [result + 'Instances']: list.map(r => {
      const PreviousState = instance(r).State;
      if (r.state !== state) act(S, 'vm.' + command, { id: r.id });
      return { InstanceId: awsId(r), PreviousState, CurrentState: { Name: state, Code: { stopped: 80, running: 16, terminated: 48 }[state] } };
    }) };
  });
}
vendor(AWS, 'ec2 modify-instance-attribute', 'instance-id instance-type', (S, A, arg) => {
  const [r] = instances(S, { ...A, 'instance-ids': [requireValue(arg('instance-id'), 'instance-id')] });
  if (r.state !== 'stopped') E('IncorrectInstanceState', 'The instance must be stopped before changing its instance type.');
  const value = requireValue(arg('instance-type'), 'instance-type');
  const type = Object.keys(sku).find(k => sku[k] === (shorthand(value).Value || value));
  act(S, 'vm.resize', { id: r.id, type });
});
vendor(AWS, 'ec2 wait instance-stopped', 'instance-ids', (S, A) => {
  if (instances(S, A).some(r => r.state !== 'stopped')) E('WaiterError', 'Waiter InstanceStopped failed: Max attempts exceeded');
});
const awsEc2 = r => ['vm', 'disk', 'snap', 'ip'].includes(r.type) && !isAzure(r);
vendor(AWS, 'ec2 create-tags', 'resources tags', (S, A) => {
  const targets = requireValue(A.resources, 'resources').map(id => {
    const r = S.L.d.res.find(r => awsEc2(r) && awsId(r) === id);
    if (!r) E('InvalidID', 'The ID ' + id + ' does not exist');
    return r;
  });
  const tags = Object.fromEntries(requireValue(A.tags, 'tags').map(entry => {
    const { Key, Value } = shorthand(entry);
    return [requireValue(Key, 'Key'), Value ?? ''];
  }));
  targets.forEach(r => act(S, 'res.tag', { id: r.id, tags, cascade: false }));
});
vendor(AWS, 'resourcegroupstaggingapi get-resources', 'tag-filters', (S, A) => ({
  ResourceTagMappingList: S.L.d.res.filter(awsEc2).filter(r => arr(A, 'tag-filters').every(item => {
    const { Key, Values } = shorthand(item);
    return Key in r.tags && (!Values || Values.split(',').includes(r.tags[Key]));
  })).map(r => ({ ResourceARN: arn(r), Tags: awsTags(r) })),
}));
const azureResources = (S, type) => S.L.d.res.filter(r => isAzure(r) && r.type === type);
const azureResource = r => ({ id: azureId(r), name: r.name, resourceGroup: 'aurora-dev', location: 'francecentral', tags: r.tags });
function azureTarget(S, A, arg, type) {
  const id = arg('ids') || arg('resource-id');
  const r = S.L.d.res.find(r => isAzure(r) && (!type || r.type === type) &&
    (id ? azureId(r).toLowerCase() === id.toLowerCase() : r.name === arg('name') && arg('resource-group') === 'aurora-dev'));
  if (!r) E('ResourceNotFound', 'The requested resource was not found.');
  return r;
}
const azVM = r => ({ ...azureResource(r), hardwareProfile: { vmSize: azureSku[r.size] }, powerState: r.state === 'running' ? 'VM running' : 'VM deallocated' });
vendor(AZ, 'vm list', 'resource-group show-details', (S, A, arg) =>
  azureResources(S, 'vm').filter(() => !arg('resource-group') || arg('resource-group') === 'aurora-dev').map(azVM));
vendor(AZ, 'disk list', 'resource-group', (S, A, arg) =>
  azureResources(S, 'disk').filter(() => !arg('resource-group') || arg('resource-group') === 'aurora-dev')
    .map(r => ({ ...azureResource(r), diskState: r.attach ? 'Attached' : 'Unattached', diskSizeGb: r.gb })));
for (const [command, op] of [['deallocate', 'stop'], ['start', 'start']]) {
  vendor(AZ, 'vm ' + command, 'name resource-group ids', (S, A, arg) => {
    const r = azureTarget(S, A, arg, 'vm');
    if ((r.state === 'running') === (op === 'stop')) act(S, 'vm.' + op, { id: r.id });
  });
}
vendor(AZ, 'vm resize', 'name resource-group ids size', (S, A, arg) => {
  const r = azureTarget(S, A, arg, 'vm');
  const type = Object.keys(azureSku).find(k => azureSku[k] === arg('size'));
  act(S, 'vm.resize', { id: r.id, type });
  return azVM(r);
});
vendor(AZ, 'disk delete', 'name resource-group ids yes', (S, A, arg) => {
  if (!A.yes) E('ConfirmationRequired', 'Use --yes to confirm deletion.');
  act(S, 'res.delete', { id: azureTarget(S, A, arg, 'disk').id });
});
vendor(AZ, 'tag update', 'resource-id operation tags', (S, A, arg) => {
  const r = azureTarget(S, A, arg);
  if (arg('operation') !== 'Merge') E('InvalidArgumentValue', 'This simulation supports --operation Merge.');
  act(S, 'res.tag', { id: r.id, tags: kv(requireValue(A.tags, 'tags')), cascade: false });
  return { id: azureId(r) + '/providers/Microsoft.Resources/tags/default', properties: { tags: r.tags } };
});
const serviceAlias = { 'Amazon Elastic Compute Cloud - Compute': 'Calcul', 'Amazon Virtual Private Cloud': 'Réseau',
  'Amazon Simple Storage Service': 'Stockage objet', 'Amazon Relational Database Service': 'Base de données',
  'AmazonCloudWatch': 'Journalisation', 'EC2 - Other': 'Stockage bloc', 'AWS Support (Business)': 'Support' };
const awsAccount = id => Object.keys(accountNumbers).find(k => accountNumbers[k] === id);
const total = (list, fn) => r2(list.reduce((sum, item) => sum + fn(item), 0));
vendor(AWS, 'sts get-caller-identity', '', () => ({
  Account: accountNumbers['acc-mgmt'], UserId: 'AROAEXAMPLE:quentin',
  Arn: 'arn:aws:sts::111122223333:assumed-role/FinOpsAdmin/quentin',
}));
vendor(AWS, 'organizations list-accounts', '', S => ({
  Accounts: S.L.d.accounts.filter(a => a.id !== 'acc-dev').map(a => ({ Id: accountNumbers[a.id], Name: a.name, State: 'ACTIVE' })),
}));
vendor(AZ, 'account show', '', () => ({ id: subscription, name: 'aurora-dev', state: 'Enabled', isDefault: true }));
vendor(AWS, 'ce get-cost-and-usage', 'time-period granularity metrics group-by filter', (S, A, arg) => {
  const period = shorthand(requireValue(arg('time-period'), 'time-period'));
  if (!period.Start || !period.End || period.Start >= period.End || arg('granularity') !== 'MONTHLY' || arg('metrics') !== 'UnblendedCost') {
    E('ValidationException', 'Expected a valid time period, MONTHLY granularity and UnblendedCost metric.');
  }
  const filter = {};
  if (A.filter) {
    const { Dimensions } = jsonArg(S, arg('filter'), 'filter');
    if (Dimensions?.Key === 'LINKED_ACCOUNT') filter.acct = Dimensions.Values.map(id => awsAccount(id) || id);
    else if (Dimensions?.Key === 'SERVICE') filter.svc = Dimensions.Values.map(s => serviceAlias[s] || s);
    else E('ValidationException', 'Unsupported filter dimension.');
  }
  const group = shorthand(arg('group-by') || '');
  const groupBy = group.Type === 'TAG' ? 'tag:' + group.Key : { LINKED_ACCOUNT: 'account', SERVICE: 'service' }[group.Key];
  if (A['group-by'] && !groupBy) E('ValidationException', 'Unsupported group by dimension.');
  if (groupBy) evt(S, 'explorer', { groupBy, filter });
  const metric = amount => ({ UnblendedCost: { Amount: amount.toFixed(2), Unit: 'EUR' } });
  // La facture de novembre est le jeu de données de l’exercice.
  const lines = CL.filterLines(S.L, filter).filter(l => l.acct !== 'acc-dev');
  const results = new Map();
  for (const l of lines) {
    const key = groupBy === 'account' ? accountNumbers[l.acct] : groupBy === 'service'
      ? Object.keys(serviceAlias).find(k => serviceAlias[k] === l.svc) || l.svc
      : group.Type === 'TAG' ? group.Key + '$' + (l.tags?.[group.Key] || '') : '';
    results.set(key, (results.get(key) || 0) + CL.mtdOf(l, S.L.d));
  }
  const inPeriod = period.Start <= S.L.d.now && period.End > S.L.d.now.slice(0, 7) + '-01';
  return { GroupDefinitions: groupBy ? [{ Type: group.Type, Key: group.Key }] : [], ResultsByTime: inPeriod ? [{
    TimePeriod: { Start: period.Start, End: period.End }, Estimated: true,
    Total: groupBy ? {} : metric(total(lines, l => CL.mtdOf(l, S.L.d))),
    Groups: groupBy ? [...results].map(([key, amount]) => ({ Keys: [key], Metrics: metric(amount) })) : [],
  }] : [] };
});
// Seules les ressources de l'abonnement Azure aurora-dev (VM et disques managés) sont facturées par Azure ; le reste du compte aurora-dev est sur AWS.
const azService = { Calcul: 'Virtual Machines', 'Stockage bloc': 'Storage' }; // ServiceName / meterCategory côté Azure
const azureCosts = S => { const ids = new Set(S.L.d.res.filter(isAzure).map(r => r.id)); return CL.costs(S.L).lines.filter(l => ids.has(l.res)); };
vendor(AZ, 'consumption usage list', 'start-date end-date', (S, A, arg) => {
  if ((arg('start-date') || '') > S.L.d.now || (arg('end-date') || '9999') < S.L.d.now.slice(0, 7) + '-01') return [];
  return azureCosts(S).map(l => ({ instanceName: l.name, consumedService: 'Microsoft.Compute', meterDetails: { meterCategory: azService[l.svc] || l.svc }, usageQuantity: l.qty,
    pretaxCost: r2(CL.mtdOf(l, S.L.d)), currency: 'EUR' }));
});
vendor(AZ, 'rest', 'method url body', (S, A, arg) => {
  if (arg('method')?.toLowerCase() !== 'post' || !requireValue(arg('url'), 'url').includes(azScope + '/providers/Microsoft.CostManagement/query?api-version=')) {
    E('InvalidArgumentValue', 'Expected the subscription Cost Management Query endpoint.');
  }
  const body = jsonArg(S, arg('body'), 'body');
  if (body.type !== 'ActualCost' || body.timeframe !== 'MonthToDate') E('InvalidQueryDefinition', 'Expected ActualCost for MonthToDate.');
  const groups = new Map();
  for (const l of azureCosts(S)) { const k = azService[l.svc] || l.svc; groups.set(k, (groups.get(k) || 0) + CL.mtdOf(l, S.L.d)); }
  return { properties: { columns: [{ name: 'PreTaxCost', type: 'Number' }, { name: 'ServiceName', type: 'String' }, { name: 'Currency', type: 'String' }],
    rows: [...groups].map(([name, value]) => [r2(value), name, 'EUR']) } };
});
const awsBudget = b => ({ BudgetName: b.name, BudgetType: 'COST', TimeUnit: 'MONTHLY', BudgetLimit: { Amount: String(b.amount), Unit: 'EUR' } });
vendor(AWS, 'budgets create-budget', 'account-id budget notifications-with-subscribers', (S, A, arg) => {
  const owner = awsAccount(requireValue(arg('account-id'), 'account-id'));
  if (!owner) E('NotFoundException', 'The billing account does not exist.');
  const b = jsonArg(S, arg('budget'), 'budget');
  if (b.TimeUnit !== 'MONTHLY' || b.BudgetType !== 'COST' || b.BudgetLimit?.Unit !== 'EUR') {
    E('InvalidParameterException', 'Expected a monthly EUR cost budget.');
  }
  const scope = owner === 'acc-mgmt' ? {} : { acct: owner };
  const filter = b.CostFilters || {};
  if (filter.LinkedAccount) scope.acct = requireValue(awsAccount(filter.LinkedAccount[0]), 'LinkedAccount');
  if (filter.TagKeyValue) {
    const [k, v] = filter.TagKeyValue[0].replace(/^user:/, '').split('$');
    scope.tag = { k, v };
  }
  const alerts = jsonArg(S, arg('notifications-with-subscribers'), 'notifications-with-subscribers').map(({ Notification: n, Subscribers }) => ({
    pct: n.Threshold, type: { ACTUAL: 'actual', FORECASTED: 'forecast' }[n.NotificationType], to: Subscribers.map(s => s.Address),
  }));
  act(S, 'budget.create', { name: b.BudgetName, amount: Number(b.BudgetLimit.Amount), scope, alerts });
});
vendor(AWS, 'budgets describe-budgets', 'account-id', (S, A, arg) => ({
  Budgets: S.L.d.budgets.filter(b => arg('account-id') === accountNumbers['acc-mgmt'] && b.provider !== 'azure').map(awsBudget),
}));
vendor(AZ, 'consumption budget create', 'amount budget-name category end-date start-date time-grain', (S, A, arg) => {
  if (arg('category') !== 'cost' || arg('time-grain') !== 'monthly' || !arg('start-date') || !arg('end-date') || arg('start-date') >= arg('end-date')) {
    E('InvalidArgumentValue', 'Expected a monthly cost budget with a valid start and end date.');
  }
  const b = act(S, 'budget.create', { name: arg('budget-name'), amount: Number(arg('amount')), scope: { acct: 'acc-dev' }, alerts: [], provider: 'azure' });
  return { name: b.name, amount: b.amount, category: 'Cost', timeGrain: 'Monthly', notifications: {} };
});
vendor(AZ, 'consumption budget list', '', S => S.L.d.budgets.filter(b => b.provider === 'azure').map(b => ({ name: b.name, amount: b.amount })));
const policyId = 'p-abcd1234';
const policyRoot = 'r-abcd';
const requireTagPolicy = '/providers/Microsoft.Authorization/policyDefinitions/871b6d14-10aa-478d-b590-94f262ecfa99';
vendor(AWS, 'organizations create-policy', 'name description type content', (S, A, arg) => {
  const d = S.L.d;
  if (arg('type') !== 'SERVICE_CONTROL_POLICY') E('InvalidInputException', 'Expected SERVICE_CONTROL_POLICY.');
  if (d.awsTagSCP) E('DuplicatePolicyException', 'A tag SCP already exists in this lab.');
  const content = jsonArg(S, arg('content'), 'content');
  const keys = (Array.isArray(content.Statement) ? content.Statement : []).flatMap(s => {
    const actions = [s.Action].flat();
    return s.Effect === 'Deny' && [s.Resource].flat().some(r => r === '*' || r === 'arn:aws:ec2:*:*:instance/*') && actions.includes('ec2:RunInstances')
      ? Object.entries(s.Condition?.Null || {}).filter(([k, v]) => k.startsWith('aws:RequestTag/') && String(v) === 'true').map(([k]) => k.split('/')[1])
      : [];
  });
  if (!keys.length) E('MalformedPolicyDocumentException', 'Expected a Deny statement for ec2:RunInstances with a Null request tag condition.');
  d.awsTagSCP = { id: policyId, name: requireValue(arg('name'), 'name'), content, keys, attached: false };
  return { Policy: { PolicySummary: { Id: policyId, Name: d.awsTagSCP.name, Type: 'SERVICE_CONTROL_POLICY' }, Content: JSON.stringify(content) } };
});
vendor(AWS, 'organizations list-roots', '', () => ({ Roots: [{ Id: policyRoot, Name: 'Root', PolicyTypes: [{ Type: 'SERVICE_CONTROL_POLICY', Status: 'ENABLED' }] }] }));
vendor(AWS, 'organizations attach-policy', 'policy-id target-id', (S, A, arg) => {
  const p = S.L.d.awsTagSCP;
  if (!p || arg('policy-id') !== p.id) E('PolicyNotFoundException', 'The specified policy does not exist.');
  if (arg('target-id') !== policyRoot) E('TargetNotFoundException', 'The specified root does not exist.');
  if (p.attached) E('DuplicatePolicyAttachmentException', 'The policy is already attached.');
  act(S, 'policy.tags', { required: p.keys, mode: 'deny' });
  p.attached = true;
});
vendor(AWS, 'organizations list-policies-for-target', 'target-id filter', (S, A, arg) => {
  const p = S.L.d.awsTagSCP;
  return { Policies: p?.attached && arg('target-id') === policyRoot && arg('filter') === 'SERVICE_CONTROL_POLICY'
    ? [{ Id: p.id, Name: p.name, Type: 'SERVICE_CONTROL_POLICY' }] : [] };
});
vendor(AWS, 'ec2 run-instances', 'image-id instance-type count tag-specifications', (S, A, arg) => {
  if (!/^ami-[0-9a-f]{8,17}$/.test(arg('image-id') || '')) E('InvalidAMIID.Malformed', 'Invalid AMI ID.');
  const type = Object.keys(sku).find(k => sku[k] === arg('instance-type'));
  if (!type || Number(arg('count') || 1) !== 1) E('InvalidParameterValue', 'Expected one instance and a supported instance type.');
  const specs = A['tag-specifications'] ? jsonArg(S, arg('tag-specifications'), 'tag-specifications') : [];
  const tags = Object.fromEntries((specs.find(s => s.ResourceType === 'instance')?.Tags || []).map(x => [x.Key, x.Value]));
  try {
    const r = act(S, 'vm.create', { acct: 'acc-sbx', name: tags.Name || 'ec2-test-' + S.L.d.seq, type, tags });
    return { Instances: [instance(r)] };
  } catch (e) {
    if (e.code === 'TagPolicyViolation') E('UnauthorizedOperation', 'You are not authorized to perform this operation with an explicit deny in a service control policy.');
    throw e;
  }
});
vendor(AZ, 'policy assignment create', 'name scope policy params', (S, A, arg) => {
  if (arg('scope') !== azScope || arg('policy') !== requireTagPolicy) E('PolicyDefinitionNotFound', 'Expected the built-in Require a tag on resources policy.');
  const name = requireValue(arg('name'), 'name');
  const parameters = jsonArg(S, arg('params'), 'params');
  const key = requireValue(parameters.tagName?.value, 'tagName.value');
  const assignments = S.L.d.azureAssignments || (S.L.d.azureAssignments = {});
  const assignment = { name, id: azScope + '/providers/Microsoft.Authorization/policyAssignments/' + name,
    scope: azScope, policyDefinitionId: requireTagPolicy, parameters };
  act(S, 'policy.tags', { required: [...new Set([...S.L.d.tagPolicy.required, key])], mode: 'deny' });
  assignments[name] = assignment;
  return assignment;
});
vendor(AZ, 'policy assignment list', 'scope', S => Object.values(S.L.d.azureAssignments || {}));
vendor(AWS, 'compute-optimizer get-ec2-instance-recommendations', 'instance-arns', (S, A) => ({
  instanceRecommendations: S.L.d.res.filter(r => r.type === 'vm' && !isAzure(r) && r.state === 'running')
    .filter(r => !A['instance-arns'] || A['instance-arns'].includes(arn(r))).map(r => {
      const target = CL.rsTarget(r);
      return { instanceArn: arn(r), instanceName: r.name, currentInstanceType: sku[r.size], finding: target ? 'OVER_PROVISIONED' : 'OPTIMIZED',
        recommendationOptions: target ? [{ instanceType: sku[target], rank: 1 }] : [] };
    }),
}));
vendor(AZ, 'advisor recommendation list', 'category', (S, A, arg) => arg('category') && arg('category') !== 'Cost' ? [] :
  CL.recs(S.L).filter(rec => S.L.d.res.some(r => r.id === rec.res && isAzure(r))).map(rec => ({ category: 'Cost', impact: 'Medium',
    impactedValue: rec.name, shortDescription: { problem: rec.why, solution: rec.title }, extendedProperties: { savingsAmount: rec.saving } })));
// Commandes de réservation : « az reservations reservation-order list » (il n'existe pas de « az reservations list »).
vendor(AZ, 'reservations reservation-order list', '', S => (S.L.d.azureReservations || []));
vendor(AWS, 'savingsplans describe-savings-plans', '', S => ({ savingsPlans: S.L.d.commits.filter(c => c.kind === 'sp')
  .map(c => ({ savingsPlanId: c.id, state: 'active', commitment: String(c.hourly), currency: 'EUR', termDurationInSeconds: c.term * 31536000 })) }));
vendor(AWS, 'ce get-reservation-purchase-recommendation', 'service term-in-years payment-option lookback-period-in-days', (S, A, arg) => {
  if (arg('service') !== 'Amazon Elastic Compute Cloud - Compute') E('ValidationException', 'Expected the EC2 compute service.');
  return { Recommendations: [{ AccountScope: 'PAYER', TermInYears: arg('term-in-years'), PaymentOption: arg('payment-option'),
    LookbackPeriodInDays: arg('lookback-period-in-days'), RecommendationDetails: Object.entries(CL.steady(S.L).types).map(([type, count]) => ({
      InstanceDetails: { EC2InstanceDetails: { InstanceType: sku[type], Region: 'EU (Paris)' } }, RecommendedNumberOfInstancesToPurchase: String(count) })) }] };
});
vendor(AWS, 'ec2 describe-reserved-instances-offerings', 'instance-type offering-type offering-class no-include-marketplace', (S, A, arg) => ({
  ReservedInstancesOfferings: Object.entries(sku).filter(([, name]) => !arg('instance-type') || arg('instance-type') === name)
    .filter(() => !arg('offering-type') || arg('offering-type') === 'No Upfront')
    .map(([type, InstanceType]) => ({ ReservedInstancesOfferingId: offeringId(type), InstanceType, Duration: 31536000,
      OfferingType: 'No Upfront', OfferingClass: 'standard', Scope: 'Region', FixedPrice: 0 })),
}));
vendor(AWS, 'ec2 purchase-reserved-instances-offering', 'reserved-instances-offering-id instance-count', (S, A, arg) => {
  const type = Object.keys(sku).find(k => offeringId(k) === arg('reserved-instances-offering-id'));
  if (!type) E('InvalidReservedInstancesOfferingId.NotFound', 'The reserved instance offering does not exist.');
  const c = act(S, 'commit.buy', { kind: 'ri', term: 1, pay: 'none', type, count: +arg('instance-count'), region: arg('region') });
  return { ReservedInstancesId: c.id };
});
vendor(AWS, 'ec2 describe-reserved-instances', '', S => ({ ReservedInstances: S.L.d.commits.filter(c => c.kind === 'ri').map(c => ({
  ReservedInstancesId: c.id, InstanceType: sku[c.type], InstanceCount: c.count, State: 'active', Duration: c.term * 31536000, OfferingType: 'No Upfront',
})) }));
vendor(AWS, 'ce get-reservation-utilization', 'time-period', (S, A, arg) => ({
  UtilizationsByTime: [{ TimePeriod: shorthand(requireValue(arg('time-period'), 'time-period')),
    Groups: CL.costs(S.L).stat.ri.map(c => ({ Utilization: { UtilizationPercentage: String(r2(c.util * 100)) } })) }],
}));
vendor(AWS, 'rds describe-db-instances', 'db-instance-identifier', (S, A, arg) => ({
  DBInstances: S.L.d.res.filter(r => r.type === 'db' && (!arg('db-instance-identifier') || r.name === arg('db-instance-identifier')))
    .map(r => ({ DBInstanceIdentifier: r.name, DBInstanceStatus: r.state === 'running' ? 'available' : r.state, AllocatedStorage: r.gb })),
}));
vendor(AWS, 'logs describe-log-groups', 'log-group-name-prefix', (S, A, arg) => ({
  logGroups: S.L.d.res.filter(r => r.type === 'logs' && r.name.startsWith(arg('log-group-name-prefix') || ''))
    .map(r => ({ logGroupName: r.name, retentionInDays: r.retention || undefined })),
}));
vendor(AWS, 'logs put-retention-policy', 'log-group-name retention-in-days', (S, A, arg) => {
  act(S, 'logs.retention', { id: requireValue(arg('log-group-name'), 'log-group-name'), days: Number(arg('retention-in-days')) });
});
vendor(AWS, 's3api list-buckets', '', S => ({ Buckets: S.L.d.res.filter(r => r.type === 'bucket').map(r => ({ Name: r.name })) }));
vendor(AWS, 's3api put-public-access-block', 'bucket public-access-block-configuration', (S, A, arg) => {
  const keys = ['BlockPublicAcls', 'IgnorePublicAcls', 'BlockPublicPolicy', 'RestrictPublicBuckets'];
  const settings = shorthand(requireValue(arg('public-access-block-configuration'), 'public-access-block-configuration'));
  if (!keys.every(k => settings[k] === 'true')) E('InvalidArgument', 'Enable all four public access block settings for this lab.');
  act(S, 'bucket.private', { id: requireValue(arg('bucket'), 'bucket') });
});
vendor(AWS, 's3api put-bucket-lifecycle-configuration', 'bucket lifecycle-configuration', (S, A, arg) => {
  const r = CL.find(S.L.d, requireValue(arg('bucket'), 'bucket'), 'bucket');
  const { Rules } = jsonArg(S, arg('lifecycle-configuration'), 'lifecycle-configuration');
  if (!Array.isArray(Rules) || !Rules.length) E('MalformedXML', 'Expected lifecycle rules.');
  const transition = Rules.find(rule => rule.Status === 'Enabled' && rule.Filter?.Prefix === '')?.Transitions?.[0];
  const tier = { STANDARD_IA: 'ia', GLACIER: 'archive', DEEP_ARCHIVE: 'archive' }[transition?.StorageClass];
  if (!tier || !Number.isInteger(transition.Days) || transition.Days < 30) E('InvalidArgument', 'Expected an enabled whole-bucket transition after at least 30 days.');
  act(S, 'bucket.tier', { id: r.id, tier });
  r.lifecycle = Rules;
});
vendor(AWS, 's3api get-bucket-lifecycle-configuration', 'bucket', (S, A, arg) => {
  const r = CL.find(S.L.d, requireValue(arg('bucket'), 'bucket'), 'bucket');
  if (!r.lifecycle) E('NoSuchLifecycleConfiguration', 'The lifecycle configuration does not exist');
  return { Rules: r.lifecycle };
});
const providerCommands = { aws: AWS, az: AZ };
CL.provider = { sku, azureSku, subscription, azScope, accountNumbers, isAzure, awsId, azureId, arn, offeringId, policyId, policyRoot, requireTagPolicy };

// ===================================================================== mini-shell
const files = S => S.L.shell.files || (S.L.shell.files = {});
const BUILTIN = {
  echo: (S, a) => { const n = a[0] === '-n'; return { out: (n ? a.slice(1) : a).join(' ') }; },
  clear: () => ({ out: '', clear: true }),
  pwd: () => ({ out: '/home/quentin' }),
  whoami: () => ({ out: 'quentin' }),
  hostname: () => ({ out: HOST }),
  date: () => ({ out: 'ven. 20 nov. 2026 09:14:07 CET' }),
  history: S => ({ out: S.L.shell.history.slice(-50).map((l, i, arr) => `${String(S.L.shell.history.length - arr.length + i + 1).padStart(5)}  ${l}`).join('\n') }),
  env: S => ({ out: Object.keys(S.L.shell.env).map(k => `${k}=${S.L.shell.env[k]}`).concat(['USER=quentin', 'HOME=/home/quentin', 'CLOUD_ORG=aurora-management', 'CLOUD_REGION=eu-west-3']).join('\n') }),
  export: (S, a) => { for (const x of a) { const i = x.indexOf('='); if (i > 0) S.L.shell.env[x.slice(0, i)] = x.slice(i + 1); } return { out: '' }; },
  unset: (S, a) => { a.forEach(k => delete S.L.shell.env[k]); return { out: '' }; },
  ls: S => ({ out: Object.keys(files(S)).sort().join('\n') }),
  cat: (S, a) => { if (!a.length) return { out: '' }; const o = []; let e = 0; for (const f of a) { if (files(S)[f] == null) { o.push(`cat: ${f}: No such file or directory`); e = 1; } else o.push(files(S)[f]); } return { out: o.join('\n'), err: e }; },
  rm: (S, a) => { let e = 0; const o = []; for (const f of a.filter(x => !/^-/.test(x))) { if (files(S)[f] == null) { o.push(`rm: cannot remove '${f}': No such file or directory`); e = 1; } else delete files(S)[f]; } return { out: o.join('\n'), err: e }; },
  sleep: () => ({ out: '' }), true: () => ({ out: '' }), false: () => ({ out: '', err: 1 }),
  which: (S, a) => ({ out: a.map(x => x === 'cloud' ? '/usr/local/bin/cloud' : BUILTIN[x] || ['grep', 'jq', 'awk', 'sort', 'head', 'tail', 'wc', 'cut', 'uniq', 'tr', 'column'].includes(x) ? '/usr/bin/' + x : `${x} not found`).join('\n'), err: a.length && a.every(x => x !== 'cloud' && !BUILTIN[x]) ? 1 : 0 }),
  exit: () => ({ out: 'logout\n(Fermez l\'onglet terminal pour quitter : la session est conservée.)' }),
  help: () => ({ out: 'Terminal FinOps d\'Aurora (simulé) — bash, AWS CLI et Azure CLI.\n  aws --help · az --help    commandes disponibles\n  cloud --help               tous les groupes de commandes\n  cloud cost summary         où part l\'argent ?\n  cloud advisor list         recommandations triées par économie\n  cloud vm list --tag k=v    inventaire filtré\n  Tab complète les commandes, options, ressources ; ↑↓ historique.\n  Tubes : | grep | sort -k | head | wc -l | jq ; redirection > fichier ; enchaînement && ;\n  Les actions de masse demandent --yes (ou simulez avec --dry-run).' }),
};
const FILTERS = ['grep', 'egrep', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut', 'awk', 'tr', 'column', 'jq', 'nl', 'tee', 'less', 'more'];

function runCmd(S, words, input) {
  const [cmd, ...args] = words; if (cmd == null) return { out: '' };
  if (providerCommands[cmd]) return runVendor(S, cmd, args);
  if (cmd === 'cloud') return runCloud(S, args);
  if (cmd === 'cat' && input != null && !args.length) return { out: input };
  if (BUILTIN[cmd]) return BUILTIN[cmd](S, args);
  if (FILTERS.includes(cmd)) {
    const fileArg = args.find(a => !/^-/.test(a) && files(S)[a] != null && ['grep', 'head', 'tail', 'wc', 'sort', 'cat', 'uniq', 'nl', 'cut', 'awk', 'jq', 'column'].includes(cmd));
    const inp = input != null ? input : fileArg ? files(S)[fileArg] : null; if (inp == null) return { out: cmd === 'grep' ? 'Usage: grep [OPTION]... PATTERNS [FILE]...' : `${cmd}: lecture sur l'entrée standard : utilisez un tube (cloud … | ${cmd} …)`, err: 2 };
    const r = CL.cli.filt(cmd, fileArg ? args.filter(a => a !== fileArg) : args, inp); return r || { out: `bash: ${cmd}: command not found`, err: 127 };
  }
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(cmd)) { const i = cmd.indexOf('='); S.L.shell.env[cmd.slice(0, i)] = cmd.slice(i + 1); return { out: '' }; }
  return { out: `bash: ${cmd}: command not found${suggest(cmd, ['cloud', 'clear', 'cat', 'grep', 'help'])}`, err: 127 };
}
function runLine(S, line) {
  let toks; try { toks = tokenize(S, line); } catch (e) { S.status = 2; return { out: `bash: ${e.message}`, err: 2 }; }
  if (!toks.length) return { out: '' };
  // découpe en listes (; && ||), tubes et redirection
  const outs = []; let seq = [[]]; const ops = [];
  for (const t of toks) { if (typeof t === 'object' && (t.op === ';' || t.op === '&&' || t.op === '||')) { ops.push(t.op); seq.push([]); } else seq[seq.length - 1].push(t); }
  let clear = false, ask = null;
  for (let si = 0; si < seq.length; si++) {
    if (si > 0 && ((ops[si - 1] === '&&' && S.status) || (ops[si - 1] === '||' && !S.status))) continue;
    const parts = [[]]; for (const t of seq[si]) { if (typeof t === 'object' && t.op === '|') parts.push([]); else parts[parts.length - 1].push(t); }
    let text = null, status = 0, redir = null, merge = false;
    for (let pi = 0; pi < parts.length; pi++) {
      const w = []; const p = parts[pi];
      for (let k = 0; k < p.length; k++) { const t = p[k]; if (typeof t === 'object') { if (t.op === '>' || t.op === '>>') { redir = { mode: t.op, f: p[k + 1] }; k++; } else if (t.op === '2>&1') merge = true; else if (t.op === '&') { return { out: 'bash: syntax error near unexpected token `&\'', err: 2 }; } } else w.push(t); }
      if (!w.length && !redir) { S.status = 2; return { out: "bash: syntax error near unexpected token `|'", err: 2 }; }
      const r = runCmd(S, w, text); status = r.err ? (typeof r.err === 'number' ? r.err : 1) : 0; text = r.out == null ? '' : r.out; if (r.clear) clear = true; if (r.ask) ask = r.ask;
      if (pi < parts.length - 1 && status && !/^(grep)$/.test(w[0])) { /* le tube continue, comme sans pipefail */ }
    }
    if (redir) { if (!redir.f || typeof redir.f !== 'string') { S.status = 2; return { out: "bash: syntax error near unexpected token `newline'", err: 2 }; } const f = redir.f.replace(/^\.\//, ''); const err = /^Error \(/.test(text) && !merge; if (err) { outs.push(text); } else { files(S)[f] = redir.mode === '>>' && files(S)[f] ? files(S)[f] + '\n' + text : text; text = ''; } }
    S.status = status; if (text) outs.push(text);
  }
  return { out: outs.join('\n'), clear, ask, err: S.status ? S.status : 0 };
}

// ===================================================================== complétion
const FLAGVAL = { output: ['table', 'json', 'csv', 'text', 'yaml'], model: ['od', 'spot'], class: ['std', 'ia', 'archive'], mode: ['audit', 'deny', 'showback', 'chargeback'], level: ['info', 'debug'], kind: ['rightsize', 'idle', 'schedule', 'spot', 'orphan', 'oldsnap', 'ip', 'tier', 'cdn', 'loglevel', 'logret', 'ri', 'sp'], state: ['running', 'stopped'], shared: ['proportional', 'even', 'none'], pay: ['none', 'partial', 'all'], term: ['1', '3'], 'max-risk': ['faible', 'moyen', 'élevé'], key: ['cost-center', 'service', 'env', 'owner'], service: CL.SVC, family: ['gp', 'cpu', 'mem'], env: CL.ENVS, 'group-by': ['service', 'account', 'region', 'usage', 'resource', 'type', 'tag:env', 'tag:service', 'tag:cost-center', 'tag:owner'], 'missing-tag': ['env', 'owner', 'service', 'cost-center'], require: ['env,owner,service,cost-center'], allow: ['eu-west-3,eu-west-1,eu-central-1,fr-sov-1'] };
function common(c) { let p = c[0]; for (const x of c) while (!x.startsWith(p)) p = p.slice(0, -1); return p; }
function complete(S, line) {
  const L = S.L; const m = /^(.*?)(\S*)$/.exec(line); let head = m[1], last = m[2]; const before = head.trim().split(/\s+/).filter(Boolean); const tail = before.slice(Math.max(0, before.lastIndexOf('|') + 1)); const words = tail.filter(x => x !== '&&' && x !== ';');
  let cands = [];
  const resNames = type => L.d.res.filter(r => !type || r.type === type).flatMap(r => [r.name]);
  if (!words.length) cands = Object.keys(BUILTIN).concat('aws', 'az', 'cloud', FILTERS);
  else if (providerCommands[words[0]]) {
    const table = providerCommands[words[0]];
    const path = words.slice(1).join(' ');
    if (table[path]) cands = table[path].options.map(x => '--' + x).concat('--help', '--output', '--query');
    else cands = [...new Set(Object.keys(table).filter(k => !path || k.startsWith(path + ' '))
      .map(k => k.split(' ')[words.length - 1]))];
  } else if (words[0] === 'cloud') {
    const rest = words.slice(1); const prev = rest[rest.length - 1]; const pos = rest.filter((x, i) => !/^-/.test(x) && !/^(-o|--output)$/.test(rest[i - 1] || ''));
    const g = pos[0], c = pos[1];
    if (/^-/.test(last)) { const u = c && DEF[g] && DEF[g][c] ? DEF[g][c].u : ''; cands = (u.match(/--[a-z][a-z-]*/g) || []).concat(['--output', '--help']).filter((x, i, a) => a.indexOf(x) === i); }
    else if (prev === '-o' || prev === '--output') cands = FLAGVAL.output;
    else if (prev && /^--[a-z-]+$/.test(prev) && FLAGVAL[prev.slice(2)]) cands = FLAGVAL[prev.slice(2)];
    else if (prev === '--type') cands = Object.keys(TYPES).concat(['vm', 'disk', 'bucket', 'db', 'lb', 'logs', 'ip', 'nat']);
    else if (prev === '--account') cands = L.d.accounts.map(a => a.name);
    else if (prev === '--region') cands = Object.keys(REG);
    else if (prev === '--tag') cands = ['env=', 'owner=', 'service=', 'cost-center=', 'workload='];
    else if (pos.length === 0) cands = CL.cli.GORDER.concat(['whoami', 'version', 'help']);
    else if (pos.length === 1) cands = DEF[g] ? Object.keys(DEF[g]) : [];
    else if (DEF[g] && DEF[g][c]) {
      if (g === 'advisor' && (c === 'apply' || c === 'dismiss')) cands = CL.recs(L).map(r => r.id);
      else if (g === 'budget') cands = L.d.budgets.map(b => b.name);
      else if (g === 'commitment' && c === 'cancel') cands = L.d.commits.map(x => x.id);
      else if (g === 'account') cands = L.d.accounts.map(a => a.name);
      else if (g === 'tco' && c === 'set') cands = Object.keys(L.d.tco).filter(k => k !== 'decision');
      else if (g === 'tco' && c === 'decide') cands = ['onprem', 'cloud', 'hybrid'];
      else if (g === 'tag' || g === 'gov') cands = resNames();
      else { const ty = { snapshot: 'snap', ip: 'ip', disk: 'disk', vm: 'vm', bucket: 'bucket', logs: 'logs', db: 'db' }[g]; if (ty) cands = resNames(ty); }
    }
  } else if (['cat', 'rm', 'wc', 'grep', 'head', 'tail', 'sort'].includes(words[0]) && words.length >= 1 && !/^-/.test(last)) cands = Object.keys(files(S));
  else if (words.length >= 1 && /\|\s*$/.test(head)) cands = FILTERS;
  if (!words.length) cands = Object.keys(BUILTIN).concat('aws', 'az', 'cloud', FILTERS);
  cands = cands.filter(x => x.startsWith(last) && x !== last || (x === last && false));
  if (cands.length === 1) return head + cands[0] + ' ';
  if (cands.length > 1) { const p = common(cands); return p.length > last.length ? head + p : null; }
  return null;
}
function suggestWords(S, line) { return null; }

// ===================================================================== adaptateur ENGINE
function mkSession(L, name) { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; L.shell.files = L.shell.files || {}; return { L, name, status: 0, noHelpKey: true, pending: null }; }
G.ENGINE = {
  writeText(S, file, value) {
    files(S)[file.replace(/^\.\//, '')] = value;
  },
  createLab: spec => CL.createLab(spec),
  api: CL.api,
  session: mkSession,
  prompt: S => S.pending ? '' : `quentin@${HOST}:~$ `,
  exec: (S, line) => {
    const L = S.L; if (S.pending) { const p = S.pending; S.pending = null; let r; try { r = p(line); } catch (e) { r = { out: e instanceof CL.Err || e instanceof CLIError ? `Error (${e.code}): ${e.message}` : '[Simulation] erreur interne : ' + e.message, err: 1 }; } return { out: r.out || '', err: r.err ? true : undefined }; }
    if (String(line).trim()) { L.shell.history.push(line); if (L.shell.history.length > 500) L.shell.history.shift(); }
    let r; try { r = runLine(S, line); } catch (e) { console.error(e); S.status = 1; r = { out: '[Simulation] Erreur interne : ' + e.message, err: 1 }; }
    return { out: r.out || '', clear: r.clear || undefined, ask: r.ask || undefined, err: r.err ? true : undefined };
  },
  help: () => '',
  complete,
  classify: t => /^(An error occurred|aws: error|ERROR:|Error \(|bash: |cat: |rm: |cloud: |jq: |grep: |awk: )/.test(t) ? 'err' : /^(✔|Économie mensuelle|Engagement .* acheté|Rapport publié|Compte .* créé|Budget .* créé)/.test(t) ? 'okk' : /^(✘|⚠|\[HAUTE\])/.test(t) ? 'err' : /^\[dry-run\]|→/.test(t) ? 'chg' : /^(Usage|Cumul|Facture|Clés|Hypothèses|Commandes :)/.test(t) ? 'sys' : null,
  noHelpKey: true,
  tabInfo: L => ({ ok: true, label: `${eur(CL.costs(L).total, 0)}/mois prévus` }),
  termBanner: 'Terminal FinOps d\'Aurora (simulé) · AWS CLI et Azure CLI partagent l\'état de la console. « aws --help », « az --help » et Tab.',
  consoles: L => (CL.consoles ? CL.consoles(L) : []),
  snapshot: L => CL.snapshot(L),
  restore: (spec, snap) => CL.restore(spec, snap),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
