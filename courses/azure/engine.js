/* Uptime · Azure — terminal du poste d'administration adm-ql01 : shell bash (variables, $(…), heredoc, tubes, redirections),
   Azure CLI (az, sortie json/table/tsv/yaml, --query JMESPath, --subscription) et PowerShell 7 avec les modules Az (pwsh).
   Tout passe par les opérations AZ.op.* : le portail simulé voit immédiatement le même état. */
(function (G) {
'use strict';
const AZ = G.AZ; const { eq, lc, guid, hex } = AZ.util; const OP = AZ.op, ARM = AZ.arm;
const HOST = 'adm-ql01', USER = 'infra', HOME = '/home/infra';
const CLI_VER = '2.80.0';

class CliErr extends Error { constructor(msg, code) { super(msg); this.cli = true; this.code = code || 2; } }
const cerr = (m, c) => { throw new CliErr(m, c); };
const fmtAz = e => e instanceof AZ.Err ? `ERROR: (${e.code}) ${e.message}\nCode: ${e.code}\nMessage: ${e.message.split('\n')[0]}${e.inner ? `\nInner error: {\n    "code": "${e.inner}"\n}` : ''}` : 'ERROR: ' + (e && e.message || String(e));

// ===================================================================== bash : découpage, substitutions, variables
function splitTop(s, seps) {
  const out = []; let cur = '', q = null, depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === '\\' && q === '"' && i + 1 < s.length) { cur += s[++i]; continue; } if (c === q) q = null; continue; }
    if (c === "'" || c === '"') { q = c; cur += c; continue; }
    if (c === '$' && s[i + 1] === '(') { depth++; cur += '$('; i++; continue; }
    if (c === '(' && depth) { depth++; cur += c; continue; }
    if (c === ')' && depth) { depth--; cur += c; continue; }
    if (!depth) { const sep = seps.find(x => s.startsWith(x, i) && !(x === '|' && (s[i + 1] === '|' || s[i - 1] === '|'))); if (sep) { out.push({ text: cur, sep }); cur = ''; i += sep.length - 1; continue; } }
    cur += c;
  }
  if (q) throw new CliErr(`unexpected EOF while looking for matching \`${q}'`, 2);
  if (depth) throw new CliErr("syntax error: unexpected end of file (missing ')')", 2);
  out.push({ text: cur, sep: null }); return out;
}
function expandVars(S, s) {
  return s.replace(/\$(\{[A-Za-z_][A-Za-z0-9_]*\}|[A-Za-z_][A-Za-z0-9_]*|\?)/g, (m, k) => { k = k.replace(/[{}]/g, ''); if (k === '?') return String(S.status || 0); if (k === 'HOME') return HOME; if (k === 'USER') return USER; const v = S.L.shell.env[k]; return v == null ? '' : v; });
}
function findClose(s, i) { let d = 1, j = i + 2, q = null; for (; j < s.length; j++) { const c = s[j]; if (q) { if (c === q) q = null; continue; } if (c === "'" || c === '"') q = c; else if (c === '(') d++; else if (c === ')') { d--; if (!d) break; } } return j; }
// substitution de commande $(…) exécutée au moment du découpage
function cmdSubst(S, s) {
  let out = '', i = 0;
  while (i < s.length) {
    if (s[i] === '$' && s[i + 1] === '(') { const j = findClose(s, i); const r = runLine(S, s.slice(i + 2, j)); if (r.err) S.subErr = (S.subErr ? S.subErr + '\n' : '') + r.err; out += String(r.out || '').replace(/\n+$/, ''); i = j + 1; continue; }
    out += s[i++];
  }
  return out;
}
function words(S, text) {
  const W = []; let i = 0, cur = null; const n = text.length; const push = () => { if (cur !== null) W.push(cur); cur = null; };
  while (i < n) {
    const c = text[i];
    if (/\s/.test(c)) { push(); i++; continue; }
    if (c === '#' && cur === null) break;
    if (c === "'") { const j = text.indexOf("'", i + 1); cur = (cur || '') + text.slice(i + 1, j); i = j + 1; continue; }
    if (c === '"') { let j = i + 1, b = ''; while (j < n && text[j] !== '"') { if (text[j] === '\\' && /["\\$`]/.test(text[j + 1] || '')) { b += text[j + 1]; j += 2; } else b += text[j++]; } cur = (cur || '') + cmdSubst(S, expandVars(S, b)); i = j + 1; continue; }
    if (c === '$' && text[i + 1] === '(') { const j = findClose(text, i); const sub = cmdSubst(S, text.slice(i, j + 1)); const parts = sub.split(/\s+/).filter(Boolean); if (parts.length > 1 && cur === null) { W.push(...parts.slice(0, -1)); cur = parts[parts.length - 1]; } else cur = (cur || '') + sub; i = j + 1; continue; }
    if (c === '\\' && i + 1 < n) { cur = (cur || '') + text[i + 1]; i += 2; continue; }
    let j = i; while (j < n && !/[\s'"\\]/.test(text[j]) && !(text[j] === '$' && text[j + 1] === '(')) j++;
    cur = (cur || '') + expandVars(S, text.slice(i, j)).replace(/^~(?=\/|$)/, HOME); i = j;
  }
  push(); return W;
}
function runLine(S, line) {
  const outs = []; const errs = []; let status = 0;
  let parts; try { parts = splitTop(line, ['&&', '||', ';']); } catch (e) { return { out: '', err: `bash: ${e.message}`, status: 2 }; }
  let skip = false;
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k]; const prev = k ? parts[k - 1].sep : null;
    if (prev === '&&') skip = status !== 0; else if (prev === '||') skip = status === 0; else skip = false;
    if (skip || !p.text.trim()) continue;
    const r = runPipeline(S, p.text); status = r.status; if (r.out) outs.push(r.out); if (r.err) errs.push(r.err);
  }
  S.status = status;
  return { out: outs.join('\n'), err: errs.join('\n'), status };
}
function runPipeline(S, text) {
  let segs; try { segs = splitTop(text, ['|']); } catch (e) { return { out: '', err: 'bash: ' + e.message, status: 2 }; }
  let data = null, err = '', status = 0;
  for (let i = 0; i < segs.length; i++) {
    let w; S.subErr = '';
    try { w = words(S, segs[i].text); } catch (e) { return { out: '', err: 'bash: ' + e.message, status: 2 }; }
    if (S.subErr) err += (err ? '\n' : '') + S.subErr;
    let redir = null, quietErr = false, mergeErr = false;
    for (let j = 0; j < w.length; j++) {
      if (w[j] === '2>/dev/null' || (w[j] === '2>' && w[j + 1] === '/dev/null')) { quietErr = true; w.splice(j, w[j] === '2>' ? 2 : 1); j--; continue; }
      if (w[j] === '2>&1') { mergeErr = true; w.splice(j, 1); j--; continue; }
      const m = w[j].match(/^(>>?)(.*)$/); if (m) { const f = m[2] || w[j + 1]; if (!f) return { out: '', err: 'bash: syntax error near unexpected token `newline\'', status: 2 }; redir = { append: m[1] === '>>', file: f }; w.splice(j, m[2] ? 1 : 2); j--; }
    }
    if (!w.length) continue;
    const r = runCmd(S, w, data);
    let out = r.out == null ? '' : String(r.out); let e = r.err || '';
    if (mergeErr && e) { out = out ? out + '\n' + e : e; e = ''; }
    if (quietErr) e = '';
    status = r.status || 0; if (e) err += (err ? '\n' : '') + e;
    if (redir) { const f = path(redir.file); const prev = S.L.shell.files[f]; S.L.shell.files[f] = (redir.append && prev ? prev : '') + out + (out && !out.endsWith('\n') ? '\n' : ''); out = ''; }
    data = out;
  }
  return { out: data || '', err, status };
}
const path = f => { f = String(f).replace(/^~(?=\/|$)/, HOME); return f.startsWith('/') ? f : HOME + '/' + f.replace(/^\.\//, ''); };
const rel = f => f.startsWith(HOME + '/') ? f.slice(HOME.length + 1) : f;

// ----------------------------------------------------------------- commandes bash
const BASH = {
  echo: (S, a) => ({ out: (a[0] === '-n' || a[0] === '-e' ? a.slice(1) : a).join(' ').replace(/\\n/g, a[0] === '-e' ? '\n' : '\\n') }),
  printf: (S, a) => { const args = a.slice(1); return { out: (a[0] || '').replace(/%s/g, () => args.shift() || '').replace(/\\n/g, '\n').replace(/\n$/, '') }; },
  export: (S, a) => { for (const x of a) { const m = x.match(/^([A-Za-z_]\w*)=([\s\S]*)$/); if (m) S.L.shell.env[m[1]] = m[2]; } return { out: '' }; },
  unset: (S, a) => { for (const x of a) delete S.L.shell.env[x]; return { out: '' }; },
  env: S => ({ out: [`HOME=${HOME}`, `USER=${USER}`, `HOSTNAME=${HOST}`, 'SHELL=/bin/bash', 'AZURE_CORE_COLLECT_TELEMETRY=no'].concat(Object.entries(S.L.shell.env).map(([k, v]) => `${k}=${v}`)).join('\n') }),
  whoami: () => ({ out: USER }), hostname: () => ({ out: HOST }), pwd: () => ({ out: HOME }), cd: () => ({ out: '' }), true: () => ({ out: '' }), false: () => ({ out: '', status: 1 }), sleep: () => ({ out: '' }),
  date: (S, a) => ({ out: a.includes('-u') || a.includes('--utc') ? 'Wed Dec 16 08:00:00 UTC 2026' : 'mer. 16 déc. 2026 09:00:00 CET' }),
  clear: () => ({ out: '' }),
  history: S => ({ out: S.L.shell.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join('\n') }),
  which: (S, a) => { const k = { az: '/usr/bin/az', pwsh: '/usr/bin/pwsh', jq: '/usr/bin/jq', cat: '/usr/bin/cat', grep: '/usr/bin/grep' }; return { out: a.map(x => k[x] || '').filter(Boolean).join('\n'), status: a.every(x => k[x]) ? 0 : 1 }; },
  ls: (S, a) => { const all = a.some(x => /^-\w*a/.test(x)); let list = Object.keys(S.L.shell.files).map(rel).filter(f => all || !f.startsWith('.')).sort(); if (all) list = ['.', '..', '.azure'].concat(list); if (a.some(x => /^-\w*l/.test(x))) return { out: `total ${list.length * 4}\n` + list.map(f => `-rw-r--r-- 1 infra infra ${String((S.L.shell.files[path(f)] || '').length).padStart(5)} déc. 16 09:00 ${f}`).join('\n') }; return { out: list.join('  ') }; },
  cat: (S, a, input) => { if (!a.length) return { out: input || '' }; const out = [], err = []; for (const f of a) { const c = S.L.shell.files[path(f)]; if (c == null) err.push(`cat: ${f}: No such file or directory`); else out.push(c.replace(/\n$/, '')); } return { out: out.join('\n'), err: err.join('\n'), status: err.length ? 1 : 0 }; },
  rm: (S, a) => { const err = []; for (const f of a.filter(x => !x.startsWith('-'))) { if (S.L.shell.files[path(f)] == null) { if (!a.includes('-f')) err.push(`rm: cannot remove '${f}': No such file or directory`); } else delete S.L.shell.files[path(f)]; } return { out: '', err: err.join('\n'), status: err.length ? 1 : 0 }; },
  touch: (S, a) => { for (const f of a) if (S.L.shell.files[path(f)] == null) S.L.shell.files[path(f)] = ''; return { out: '' }; },
  grep: (S, a, input) => { const fl = a.filter(x => /^-[a-zA-Z]+$/.test(x)).join(''); const rest = a.filter(x => !/^-[a-zA-Z]+$/.test(x)); const pat = rest[0]; if (pat == null) return { out: '', err: 'Usage: grep [OPTION]... PATTERNS [FILE]...', status: 2 }; let re; try { re = new RegExp(pat, fl.includes('i') ? 'i' : ''); } catch (e) { re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), fl.includes('i') ? 'i' : ''); } const src = rest[1] ? (S.L.shell.files[path(rest[1])] || '') : (input || ''); const lines = src.split('\n').filter(l => fl.includes('v') ? !re.test(l) : re.test(l)); if (fl.includes('c')) return { out: String(lines.length), status: lines.length ? 0 : 1 }; return { out: lines.join('\n'), status: lines.length ? 0 : 1 }; },
  head: (S, a, input) => { const n = +(a.find((x, i) => a[i - 1] === '-n') || (a.find(x => /^-\d+$/.test(x)) || '-10').slice(1)); return { out: (input || '').split('\n').slice(0, n).join('\n') }; },
  tail: (S, a, input) => { const n = +(a.find((x, i) => a[i - 1] === '-n') || (a.find(x => /^-\d+$/.test(x)) || '-10').slice(1)); const l = (input || '').split('\n'); return { out: l.slice(Math.max(0, l.length - n)).join('\n') }; },
  wc: (S, a, input) => { const s = input || ''; const l = s ? s.split('\n').length : 0; if (a.includes('-l')) return { out: String(l) }; return { out: `${String(l).padStart(7)} ${String(s.split(/\s+/).filter(Boolean).length).padStart(7)} ${String(s.length + (s ? 1 : 0)).padStart(7)}` }; },
  sort: (S, a, input) => { let l = (input || '').split('\n').filter(x => x !== ''); l.sort((x, y) => x.localeCompare(y)); if (a.includes('-r')) l.reverse(); if (a.includes('-u')) l = [...new Set(l)]; return { out: l.join('\n') }; },
  uniq: (S, a, input) => { const o = []; for (const x of (input || '').split('\n')) { if (o.length && o[o.length - 1].v === x) o[o.length - 1].n++; else o.push({ v: x, n: 1 }); } return { out: o.map(x => a.includes('-c') ? `${String(x.n).padStart(7)} ${x.v}` : x.v).join('\n') }; },
  jq: (S, a, input) => jq(a, input),
  man: (S, a) => ({ out: '', err: `No manual entry for ${a[0] || ''}\n(astuce : « az <groupe> --help » ou « Get-Help <cmdlet> » sous pwsh)`, status: 16 }),
  ssh: (S, a) => ({ out: '', err: `ssh: connect to host ${a[a.length - 1] || ''} port 22: Connection timed out\n(Les VM d'Aurora n'exposent pas SSH sur Internet : passe par « az network bastion ssh » ou « az ssh vm ».)`, status: 255 }),
  curl: (S, a) => ({ out: '', err: `curl: (28) Failed to connect to ${(a.find(x => /^https?:/.test(x)) || '').replace(/^https?:\/\//, '').split('/')[0] || 'host'} port 443 after 10001 ms: Timeout was reached\n(Le poste d'administration n'a pas de chemin direct vers les VM ; pour tester depuis une VM : az vm run-command invoke.)`, status: 28 }),
  help: () => ({ out: HELP }),
  exit: () => ({ out: 'logout\n(Ferme l\'onglet du terminal pour quitter : la session est conservée.)' }),
};
const HELP = `Poste d'administration adm-ql01 — commandes disponibles
  az ...                 Azure CLI ${CLI_VER} (« az --help », « az <groupe> --help »)
  pwsh                   PowerShell 7.5 avec les modules Az (« exit » pour revenir à bash)
  echo, export, env, cat, ls, rm, touch, grep, head, tail, wc, sort, uniq, jq, history, clear
  Syntaxe bash : VAR=valeur, $VAR, $(commande), cmd1 | cmd2, cmd1 && cmd2, > fichier, cat > f <<'EOF' … EOF
Astuces : --query 'expression JMESPath', -o table|tsv|json|yaml, --subscription <nom|id>, Tab complète.`;

function jq(a, input) {
  const raw = a.includes('-r'); const expr = a.filter(x => !x.startsWith('-'))[0] || '.';
  let v; try { v = JSON.parse(input || 'null'); } catch (e) { return { out: '', err: 'jq: error (at <stdin>:1): Cannot parse input as JSON', status: 2 }; }
  if (!/^\.((?:\[\d*\]|[A-Za-z_]\w*|\.)*)$/.test(expr)) return { out: '', err: `jq: error: syntax not supported by this simulator: ${expr} (utilise plutôt az --query)`, status: 3 };
  let cur = [v];
  for (const s of (expr.slice(1).match(/\[\d*\]|[A-Za-z_]\w*/g) || [])) { const nx = []; for (const x of cur) { if (s === '[]') { if (Array.isArray(x)) nx.push(...x); else return { out: '', err: `jq: error (at <stdin>:0): Cannot iterate over ${x === null ? 'null' : typeof x}`, status: 5 }; } else if (s.startsWith('[')) nx.push(Array.isArray(x) ? x[+s.slice(1, -1)] : null); else nx.push(x && typeof x === 'object' ? (x[s] === undefined ? null : x[s]) : null); } cur = nx; }
  return { out: cur.map(x => raw && typeof x === 'string' ? x : JSON.stringify(x, null, 2)).join('\n') };
}

function runCmd(S, w, input) {
  const L = S.L;
  const asg = w[0].match(/^([A-Za-z_]\w*)=([\s\S]*)$/);
  if (asg && w.length === 1) { L.shell.env[asg[1]] = asg[2]; return { out: '', status: S.subErr ? 1 : 0 }; }
  const c = w[0], a = w.slice(1);
  if (c === 'az') { try { return az(S, a); } catch (e) { if (!(e instanceof AZ.Err) && !e.cli) throw e; return { out: '', err: fmtAz(e), status: e.cli ? e.code : 1 }; } }
  if (c === 'pwsh' || c === 'powershell') { if (a[0] === '-c' || a[0] === '-Command') { const r = psRun(S, a.slice(1).join(' ')); return { out: r.out || '', err: r.err || '', status: r.err ? 1 : 0 }; } L.shell.pwsh = true; return { out: 'PowerShell 7.5.4\nModules Az chargés à la demande : Az.Accounts 5.3.0, Az.Resources 8.1.0, Az.Network 7.21.0, Az.Compute 10.4.0, Az.KeyVault 6.4.0, Az.PolicyInsights 1.7.2, Az.Monitor 6.0.3\nContexte Az : ' + (L.d.login ? `${L.d.login.user} · ${(AZ.curSub(L) || {}).name || '-'}` : 'aucun (Connect-AzAccount)') + '\nTape « exit » pour revenir à bash.' }; }
  if (BASH[c]) return BASH[c](S, a, input);
  if (/^[A-Z][a-z]+-[A-Z]/.test(c)) return { out: '', err: `bash: ${c}: command not found\n(c'est une cmdlet PowerShell : lance d'abord « pwsh »)`, status: 127 };
  return { out: '', err: `bash: ${c}: command not found`, status: 127 };
}

// ===================================================================== Azure CLI
const CMDS = {}; const GROUPS = {};
const grp = (p, d) => { GROUPS[p] = d; };
// spécification d'argument : 'name|n', '+' = multiple, '!' = obligatoire, '?' = drapeau booléen, '~' = booléen avec valeur facultative
function def(p, d, args, run, o = {}) {
  const spec = {}; const req = [];
  for (const a of args) { const m = a.match(/^([a-z][a-z0-9-]*)(?:\|([a-zA-Z]))?([+!?~]*)$/); if (!m) throw new Error('spec ' + a); const n = m[1]; spec[n] = { short: m[2] || null, multi: m[3].includes('+'), req: m[3].includes('!'), flag: m[3].includes('?'), tri: m[3].includes('~') }; if (spec[n].req) req.push(n); }
  CMDS[p] = Object.assign({ p, d, spec, req, run }, o);
}
const GLOBAL = { subscription: {}, output: { short: 'o' }, query: {}, 'only-show-errors': { flag: true }, verbose: { flag: true }, debug: { flag: true }, help: { short: 'h', flag: true }, 'no-wait': { flag: true } };
function parseAz(cmd, args) {
  const spec = Object.assign({}, GLOBAL, cmd.spec); const A = { _: [] }; const bad = [];
  const byShort = {}; for (const [k, v] of Object.entries(spec)) if (v.short) byShort[v.short] = k;
  for (let i = 0; i < args.length; i++) {
    let t = args[i]; let val = null;
    if (/^--[a-z]/i.test(t)) { const eqi = t.indexOf('='); if (eqi > 0) { val = t.slice(eqi + 1); t = t.slice(0, eqi); } t = t.slice(2); }
    else if (/^-[a-zA-Z]$/.test(t)) { t = byShort[t[1]]; if (!t) { bad.push(args[i]); continue; } }
    else { A._.push(t); continue; }
    const k = Object.keys(spec).find(x => x === lc(t)); if (!k) { bad.push('--' + t); if (val == null && args[i + 1] != null && !args[i + 1].startsWith('-')) bad.push(args[++i]); continue; }
    const sp = spec[k]; const key = sp.alias || k;
    if (sp.flag) { A[key] = val == null ? true : !/^(false|0|no)$/i.test(val); continue; }
    if (sp.tri) { if (val != null) A[key] = !/^(false|0|no)$/i.test(val); else if (/^(true|false|yes|no)$/i.test(args[i + 1] || '')) A[key] = /^(true|yes)$/i.test(args[++i]); else A[key] = true; continue; }
    if (sp.multi) { const vals = val != null ? [val] : []; while (val == null && i + 1 < args.length && !/^--?[a-zA-Z]/.test(args[i + 1])) vals.push(args[++i]); if (!vals.length && !sp.opt) cerr(`argument --${k}${sp.short ? '/-' + sp.short : ''}: expected at least one argument`); A[key] = (A[key] || []).concat(vals); continue; }
    if (val == null) { if (i + 1 >= args.length || /^--?[a-zA-Z]/.test(args[i + 1])) cerr(`argument --${k}${sp.short ? '/-' + sp.short : ''}: expected one argument`); val = args[++i]; }
    A[key] = val;
  }
  if (A._.length && !cmd.pos) bad.push(...A._);
  if (bad.length) cerr(`unrecognized arguments: ${bad.join(' ')}`);
  return A;
}
const argName = (cmd, k) => `--${k}${cmd.spec[k].short ? '/-' + cmd.spec[k].short : ''}`;

function az(S, args) {
  const L = S.L;
  if (!args.length || args[0] === '--help' || args[0] === '-h') return { out: AZ_BANNER };
  if (args[0] === '--version' || args[0] === 'version') return { out: `azure-cli                         ${CLI_VER}\n\ncore                              ${CLI_VER}\ntelemetry                          1.1.0\n\nExtensions:\nbastion                            1.4.0\nssh                                2.0.6\n\nDependencies:\nmsal                              1.33.0\nazure-mgmt-resource               23.3.0\n\nPython location '/opt/az/bin/python3'\nConfig directory '/home/infra/.azure'\nPython (Linux) 3.12.10\n\nLegal docs and information: aka.ms/AzureCliLegal\n\nYour CLI is up-to-date.` };
  let n = args.length; let key = null;
  for (; n > 0; n--) { const k = args.slice(0, n).join(' '); if (CMDS[k]) { key = k; break; } if (GROUPS[k] && (args.length === n || /^-/.test(args[n]))) return { out: groupHelp(k) }; }
  if (!key) {
    let g = ''; for (let i = 0; i < args.length; i++) { const k = args.slice(0, i + 1).join(' '); if (GROUPS[k]) g = k; else break; }
    const bad = args[g ? g.split(' ').length : 0];
    return { out: '', err: `ERROR: '${bad}' is misspelled or not recognized by the system.\n\nSee '${g ? 'az ' + g : 'az'} --help'.`, status: 2 };
  }
  const cmd = CMDS[key]; const rest = args.slice(n);
  if (rest.includes('--help') || rest.includes('-h')) return { out: cmdHelp(cmd) };
  const A = parseAz(cmd, rest);
  if (cmd.rgAsName && A.name == null && A['resource-group'] != null) A.name = A['resource-group'];
  if (!cmd.noLogin) AZ.needLogin(L);
  if (!cmd.rgAsName && A['resource-group'] == null && L.d.config.group && cmd.spec['resource-group']) A['resource-group'] = L.d.config.group;
  const miss = cmd.req.filter(k => A[k] == null);
  if (miss.length) cerr(`the following arguments are required: ${miss.map(k => cmd.rgAsName && k === 'name' ? '--name/--resource-group/-n/-g' : argName(cmd, k)).join(', ')}`);
  const ctx = { S, L, A, warn: [], sub: null, pos: A._ };
  ctx.subObj = () => ctx.sub || (ctx.sub = AZ.needSub(L, A.subscription));
  let res = cmd.run(ctx, A);
  const warn = ctx.warn.length && !A['only-show-errors'] ? ctx.warn.map(x => 'WARNING: ' + x).join('\n') : '';
  if (res && res.raw != null) return { out: res.raw, err: warn, status: res.status || 0 };
  if (res === undefined) res = null;
  if (A.query) res = AZ.jmes.search(A.query, JSON.parse(JSON.stringify(res)));
  const fmt = A.output || L.d.config.output || 'json';
  if (!['json', 'jsonc', 'table', 'tsv', 'yaml', 'yamlc', 'none'].includes(fmt)) cerr(`argument --output/-o: invalid choice: '${fmt}' (choose from 'json', 'jsonc', 'none', 'table', 'tsv', 'yaml', 'yamlc')`);
  return { out: render(res, fmt, A.query ? null : cmd.table), err: warn, status: 0 };
}
const cap = k => k.charAt(0).toUpperCase() + k.slice(1);
const scal = v => v == null ? '' : typeof v === 'object' ? (Array.isArray(v) ? v.join(',') : '') : String(v);
function render(v, fmt, table) {
  if (fmt === 'none' || v == null) return '';
  if (fmt === 'json' || fmt === 'jsonc') return JSON.stringify(v, null, 2);
  if (fmt === 'yaml' || fmt === 'yamlc') return yaml(v, 0).replace(/^\n/, '');
  if (fmt === 'tsv') { const row = x => x != null && typeof x === 'object' && !Array.isArray(x) ? Object.values(x).filter(y => y == null || typeof y !== 'object').map(y => y == null ? '' : String(y)).join('\t') : Array.isArray(x) ? x.map(y => typeof y === 'object' ? '' : String(y)).join('\t') : String(x); return Array.isArray(v) ? v.map(row).join('\n') : row(v); }
  let rows = Array.isArray(v) ? v : [v]; if (!rows.length) return '';
  let cols;
  if (table) { rows = rows.map(r => table(r)); cols = Object.keys(rows[0]); }
  else if (rows.every(r => r == null || typeof r !== 'object')) { cols = ['Result']; rows = rows.map(r => ({ Result: r })); }
  else { cols = []; for (const r of rows) for (const [k, x] of Object.entries(r || {})) if (!cols.includes(k) && (x == null || typeof x !== 'object') && !['id', 'etag', 'resourceGuid'].includes(k)) cols.push(k); rows = rows.map(r => Object.fromEntries(cols.map(k => [k, (r || {})[k]]))); }
  const heads = cols.map(c => table ? c : cap(c));
  const w = cols.map((c, i) => Math.max(heads[i].length, ...rows.map(r => scal(r[c]).length)));
  return [heads.map((h, i) => h.padEnd(w[i])).join('  ').trimEnd(), w.map(x => '-'.repeat(x)).join('  ')].concat(rows.map(r => cols.map((c, i) => scal(r[c]).padEnd(w[i])).join('  ').trimEnd())).join('\n');
}
function yaml(v, ind) {
  const p = ' '.repeat(ind);
  if (v == null) return 'null'; if (typeof v !== 'object') return typeof v === 'string' && /[:#{}[\],&*?|<>=!%@`'"]|^\s|\s$|^$/.test(v) ? `'${v.replace(/'/g, "''")}'` : String(v);
  if (Array.isArray(v)) return v.length ? v.map(x => `\n${p}- ${typeof x === 'object' && x ? yaml(x, ind + 2).replace(/^\n\s*/, '') : yaml(x, ind + 2)}`).join('') : ' []';
  const ks = Object.keys(v); if (!ks.length) return ' {}';
  return ks.map(k => { const x = v[k]; return `\n${p}${k}:${x != null && typeof x === 'object' ? yaml(x, ind + 2) : ' ' + yaml(x, ind + 2)}`; }).join('');
}
const AZ_BANNER = `
Welcome to Azure CLI!
---------------------
Use \`az -h\` to see available commands or go to https://aka.ms/cli.

Here are the base commands:

    account     : Manage Azure subscription information.
    ad          : Manage Microsoft Entra ID (formerly known as Azure Active Directory, Azure AD,
                  AAD) entities needed for Azure role-based access control (Azure RBAC) through
                  Microsoft Graph API.
    config      : Manage Azure CLI configuration.
    configure   : Manage Azure CLI configuration. This command is interactive.
    group       : Manage resource groups and template deployments.
    identity    : Managed Identities.
    keyvault    : Manage KeyVault keys, secrets, and certificates.
    lock        : Manage Azure locks.
    login       : Log in to Azure.
    logout      : Log out to remove access to Azure subscriptions.
    monitor     : Manage the Azure Monitor Service.
    network     : Manage Azure Network resources.
    policy      : Manage resource policies.
    provider    : Manage resource providers.
    resource    : Manage Azure resources.
    role        : Manage Azure role-based access control (Azure RBAC).
    ssh         : SSH into resources (Azure VMs, Arc servers, etc) using AAD issued openssh
                  certificates.
    tag         : Tag Management on a resource.
    version     : Show the versions of Azure CLI modules and extensions in JSON format by default
                  or format configured by --output.
    vm          : Manage Linux or Windows virtual machines.`;
function groupHelp(g) {
  const depth = g.split(' ').length + 1;
  const subs = Object.keys(GROUPS).filter(k => k.startsWith(g + ' ') && k.split(' ').length === depth);
  const cmds = Object.keys(CMDS).filter(k => k.startsWith(g + ' ') && k.split(' ').length === depth);
  const line = (k, d) => `    ${k.split(' ').pop().padEnd(20)}: ${d}`;
  return `\nGroup\n    az ${g} : ${GROUPS[g]}\n${subs.length ? `\nSubgroups:\n${subs.map(k => line(k, GROUPS[k])).join('\n')}\n` : ''}${cmds.length ? `\nCommands:\n${cmds.map(k => line(k, CMDS[k].d)).join('\n')}\n` : ''}\nTo search AI knowledge base for examples, use: az find "az ${g}"`;
}
function cmdHelp(c) {
  const ks = Object.keys(c.spec).filter(k => !c.spec[k].alias);
  const one = k => `    --${k}${c.spec[k].short ? ' -' + c.spec[k].short : ''}${c.spec[k].req ? ' [Required]' : ''}`;
  return `\nCommand\n    az ${c.p} : ${c.d}\n\nArguments\n${ks.filter(k => c.spec[k].req).map(one).concat(ks.filter(k => !c.spec[k].req).map(one)).join('\n')}\n\nGlobal Arguments\n    --debug             : Increase logging verbosity to show all debug logs.\n    --help -h           : Show this help message and exit.\n    --only-show-errors  : Only show errors, suppressing warnings.\n    --output -o         : Output format.  Allowed values: json, jsonc, none, table, tsv, yaml, yamlc.\n    --query             : JMESPath query string. See http://jmespath.org/ for more information and examples.\n    --subscription      : Name or ID of subscription.\n    --verbose           : Increase logging verbosity.${c.ex ? `\n\nExamples\n${c.ex}` : ''}`;
}

// ----------------------------------------------------------------- aides de résolution
const R = {
  res: (c, type, name, rg) => { const s = c.subObj(); const r = AZ.resOf(c.L, type, s.id, rg, name); if (!r) { AZ.needRg(c.L, s.id, rg); throw new AZ.Err('ResourceNotFound', `The Resource '${type}/${name}' under resource group '${rg}' was not found. For more details please go to https://aka.ms/ARMResourceNotFoundFix`); } return r; },
  vnet: (c, A, k) => R.res(c, 'Microsoft.Network/virtualNetworks', A[k || 'vnet-name'], A['resource-group']),
  nsg: (c, A, k) => R.res(c, 'Microsoft.Network/networkSecurityGroups', A[k || 'nsg-name'], A['resource-group']),
  vm: (c, A, k) => R.res(c, 'Microsoft.Compute/virtualMachines', A[k || 'name'], A['resource-group']),
  kv: (c, name) => { const r = c.L.d.res.find(x => x.type === 'Microsoft.KeyVault/vaults' && eq(x.name, name)); if (!r) throw new AZ.Err('ResourceNotFound', `The Resource 'Microsoft.KeyVault/vaults/${name}' was not found.`); return r; },
  nsgRef: (c, A, v) => { if (v == null) return undefined; if (v === '' || v === '""' || lc(v) === 'null') return null; if (/^\/subscriptions\//i.test(v)) { const r = AZ.byId(c.L, v); if (!r) throw new AZ.Err('ResourceNotFound', `Resource ${v} not found.`); return r.id; } return R.res(c, 'Microsoft.Network/networkSecurityGroups', v, A['resource-group']).id; },
  principal: (c, A) => {
    const L = c.L; if (A['assignee-object-id']) { const p = AZ.principal(L, A['assignee-object-id']); if (p.type === 'Unknown') throw new AZ.Err('PrincipalNotFound', `Principal ${A['assignee-object-id']} does not exist in the directory ${AZ.TENANT.id}.`); return p.id; }
    const x = A.assignee; if (!x) return null; const u = AZ.userOf(L, x) || AZ.groupOf(L, x) || AZ.spOf(L, x);
    if (!u) cerr(`Cannot find user or service principal in graph database for '${x}'. If the assignee is an appId, make sure the corresponding service principal is created with 'az ad sp create --id ${x}'.`, 1);
    return u.id;
  },
  scope: (c, A) => { if (A.scope) return A.scope.replace(/\/$/, ''); const s = c.subObj(); if (A['resource-group']) return AZ.rgIdOf(s.id, AZ.needRg(c.L, s.id, A['resource-group']).name); return `/subscriptions/${s.id}`; },
  tags: arr => { if (!arr) return undefined; const o = {}; for (const t of arr) { if (t === '' || t === '""') continue; const i = t.indexOf('='); if (i < 0) o[t] = ''; else o[t.slice(0, i)] = t.slice(i + 1); } return o; },
  json: (c, v) => { let s = v; if (/^@/.test(s)) { s = c.L.shell.files[path(s.slice(1))]; if (s == null) cerr(`[Errno 2] No such file or directory: '${v.slice(1)}'`, 1); } try { return JSON.parse(s); } catch (e) { cerr(`Failed to parse string as JSON:\n${String(s).slice(0, 200)}\nError detail: ${e.message}`); } },
};

// ----------------------------------------------------------------- login, account, config
grp('account', 'Manage Azure subscription information.'); grp('account management-group', 'Manage Azure Management Groups.'); grp('account management-group subscription', 'Subscription operations for Management Groups.');
grp('config', 'Manage Azure CLI configuration.');
def('login', 'Log in to Azure.', ['use-device-code?', 'tenant|t', 'allow-no-subscriptions?', 'identity?', 'username|u', 'password|p', 'service-principal?'], (c, A) => {
  if (A.identity) cerr('Failed to connect to MSI. Please make sure MSI is configured correctly.\nGet Token request returned: <Response [400]>', 1);
  if (A['service-principal'] || A.password) cerr('Aurora interdit les secrets en clair pour les comptes humains : authentifie-toi de façon interactive (az login --use-device-code). La MFA est obligatoire.', 1);
  if (A.tenant && !eq(A.tenant, AZ.TENANT.id) && !eq(A.tenant, AZ.TENANT.domain) && !eq(A.tenant, AZ.TENANT.initial)) cerr(`AADSTS90002: Tenant '${A.tenant}' not found. Check to make sure you have the correct tenant ID and are signing into the correct cloud.`, 1);
  const subs = OP.login(c.L); const cur = AZ.curSub(c.L);
  const t = render(subs.map((s, i) => ({ No: `[${i + 1}]${s.id === cur.id ? ' *' : ''}`, 'Subscription name': s.name, 'Subscription ID': s.id, Tenant: 'Aurora' })), 'table', x => x);
  return { raw: `${A['use-device-code'] ? 'To sign in, use a web browser to open the page https://microsoft.com/devicelogin and enter the code ' + hex('dc' + c.L.d.clock, 9).toUpperCase() + ' to authenticate.\n' : 'A web browser has been opened at https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize. Please continue the login in the web browser.\n'}(simulé : authentification Entra ID et MFA validées pour ${AZ.who(c.L)})\n\nRetrieving tenants and subscriptions for the selection...\n\n[Tenant and subscription selection]\n\n${t}\n\nThe default is marked with an *; the default tenant is 'Aurora' and subscription is '${cur.name}' (${cur.id}).\n\nTenant: Aurora\nSubscription: ${cur.name} (${cur.id})\n\n[Announcements]\nWith the new Azure CLI login experience, you can select the subscription you want to use more easily. Learn more about it and its configuration at https://go.microsoft.com/fwlink/?linkid=2271236\n\nIf you encounter any problem, please open an issue at https://aka.ms/azclibug` };
}, { noLogin: true });
def('logout', 'Log out to remove access to Azure subscriptions.', ['username'], c => { if (!c.L.d.login) cerr('There are no active accounts.', 1); OP.logout(c.L); return null; }, { noLogin: true });
def('account show', 'Get the details of a subscription.', ['name|n'], (c, A) => ARM.sub(c.L, A.name ? AZ.needSub(c.L, A.name) : c.subObj()));
def('account list', 'Get a list of subscriptions for the logged in account.', ['all?', 'refresh?'], c => { c.L.ev.push({ n: 'account_list' }); return c.L.d.subs.map(s => ARM.sub(c.L, s)); }, { table: r => ({ Name: r.name, CloudName: r.cloudName, SubscriptionId: r.id, TenantId: r.tenantId, State: r.state, IsDefault: r.isDefault }) });
def('account set', 'Set a subscription to be the current active subscription.', ['name|n'], (c, A) => { if (!A.name && !A.subscription) cerr('the following arguments are required: --name/-n/--subscription/-s'); OP.setSub(c.L, A.name || A.subscription); return null; });
CMDS['account set'].spec.subscription = { short: 's' };
def('account list-locations', 'List supported regions for the current subscription.', [], c => Object.entries(AZ.REGIONS).map(([k, r]) => ({ displayName: r.name, id: `/subscriptions/${c.subObj().id}/locations/${k}`, metadata: { geographyGroup: r.geo === 'États-Unis' ? 'US' : 'Europe', pairedRegion: [{ name: r.pair }], physicalLocation: r.city, regionCategory: r.restricted ? 'Other' : 'Recommended', regionType: 'Physical' }, name: k, regionalDisplayName: `(${r.geo === 'États-Unis' ? 'US' : 'Europe'}) ${r.name}`, type: 'Region' })), { table: r => ({ DisplayName: r.displayName, Name: r.name, RegionalDisplayName: r.regionalDisplayName }) });
const mgNF = n => new AZ.Err('NotFound', `Management group '${n}' not found.`);
def('account management-group create', 'Create a new management group.', ['name|n!', 'display-name|d', 'parent|p'], (c, A) => ARM.mg(c.L, OP.mgCreate(c.L, A.name, A['display-name'], A.parent)));
def('account management-group update', 'Update a management group.', ['name|n!', 'display-name|d', 'parent|p'], (c, A) => { const m = AZ.mgOf(c.L, A.name); if (!m) throw mgNF(A.name); return ARM.mg(c.L, OP.mgCreate(c.L, m.name, A['display-name'], A.parent || m.parent)); });
def('account management-group list', 'List all management groups.', ['no-register?'], c => { c.L.ev.push({ n: 'mg_list' }); return c.L.d.mgs.map(m => ({ displayName: m.display, id: AZ.mgId(m.name), name: m.name, tenantId: AZ.TENANT.id, type: 'Microsoft.Management/managementGroups' })); }, { table: r => ({ DisplayName: r.displayName, Name: r.name, TenantId: r.tenantId }) });
def('account management-group show', 'Get a specific management group.', ['name|n!', 'expand|e?', 'recurse|r?'], (c, A) => { const m = AZ.mgOf(c.L, A.name); if (!m) throw mgNF(A.name); c.L.ev.push({ n: 'mg_show', name: m.name }); return ARM.mg(c.L, m, A.recurse ? 'recurse' : A.expand ? 'expand' : null); });
def('account management-group delete', 'Delete an existing management group.', ['name|n!'], (c, A) => { OP.mgDelete(c.L, A.name); return null; });
def('account management-group subscription add', 'Add a subscription to a management group.', ['name|n!', 'subscription|s!'], (c, A) => { OP.mgMoveSub(c.L, A.name, A.subscription); return null; });
def('account management-group subscription remove', 'Remove an existing subscription from a management group.', ['name|n!', 'subscription|s!'], (c, A) => { const root = c.L.d.mgs.find(m => !m.parent); OP.mgMoveSub(c.L, root.name, A.subscription); return null; });
def('config set', 'Set a configuration.', [], c => { if (!c.pos.length) cerr('the following arguments are required: key_value'); for (const kv of c.pos) { const i = kv.indexOf('='); if (i < 0) cerr(`usage error: Please specify a key=value pair: '${kv}'`); OP.config(c.L, kv.slice(0, i), kv.slice(i + 1)); } c.warn.push("Command group 'config' is experimental and under development. Reference and support levels: https://aka.ms/CLI_refstatus"); return null; }, { noLogin: true, pos: true });
def('config get', 'Get a configuration.', [], c => { const k = c.pos[0]; const cf = c.L.d.config; const src = '/home/infra/.azure/config'; const all = { core: [{ name: 'output', source: src, value: cf.output }], defaults: [cf.group ? { name: 'group', source: src, value: cf.group } : null, cf.location ? { name: 'location', source: src, value: cf.location } : null].filter(Boolean) }; if (!k) return all; const [s, n] = k.split('.'); const x = (all[s] || []).find(y => y.name === n); if (!x) cerr(`Configuration '${k}' is not set.`, 1); return x; }, { noLogin: true, pos: true });
def('configure', 'Manage Azure CLI configuration. This command is interactive.', ['defaults|d+', 'list-defaults|l?'], (c, A) => { const cf = c.L.d.config; if (A['list-defaults']) return [cf.group ? { name: 'group', value: cf.group } : null, cf.location ? { name: 'location', value: cf.location } : null].filter(Boolean); if (!A.defaults) cerr('Le mode interactif n\'est pas disponible dans ce terminal : utilise « az configure --defaults group=<rg> location=<région> » ou « az config set core.output=table ».', 1); for (const kv of A.defaults) { const [k, v] = kv.split('='); OP.config(c.L, 'defaults.' + k, v || ''); } return null; }, { noLogin: true });

// ----------------------------------------------------------------- groupes, balises, verrous, ressources, fournisseurs
grp('group', 'Manage resource groups and template deployments.'); grp('tag', 'Tag Management on a resource.'); grp('lock', 'Manage Azure locks.'); grp('resource', 'Manage Azure resources.'); grp('provider', 'Manage resource providers.');
const rgTable = r => ({ Name: r.name, Location: r.location, Status: r.properties.provisioningState });
const rgA = extra => ['name|n!', 'resource-group|g'].concat(extra || []);
def('group create', 'Create a new resource group.', rgA(['location|l', 'tags+', 'managed-by']), (c, A) => { const loc = A.location || c.L.d.config.location; if (!loc) cerr('the following arguments are required: --location/-l'); return ARM.rg(c.L, OP.rgCreate(c.L, c.subObj().id, A.name, loc, R.tags(A.tags))); }, { rgAsName: true, table: rgTable, ex: '    Create a new resource group in the France Central region.\n        az group create -l francecentral -n MyResourceGroup' });
def('group list', 'List resource groups.', ['tag'], (c, A) => { let l = c.L.d.rgs.filter(g => g.sub === c.subObj().id); if (A.tag) { const [k, v] = A.tag.split('='); l = l.filter(g => g.tags[k] != null && (v == null || g.tags[k] === v)); } c.L.ev.push({ n: 'group_list' }); return l.map(g => ARM.rg(c.L, g)); }, { table: rgTable });
def('group show', 'Gets a resource group.', rgA(), (c, A) => ARM.rg(c.L, AZ.needRg(c.L, c.subObj().id, A.name)), { rgAsName: true, table: rgTable });
def('group exists', 'Check if a resource group exists.', rgA(), (c, A) => !!AZ.rgOf(c.L, c.subObj().id, A.name), { rgAsName: true });
def('group delete', 'Delete a resource group.', rgA(['yes|y?', 'force-deletion-types|f']), (c, A) => { if (!A.yes) return { raw: 'Are you sure you want to perform this operation? (y/n): \nERROR: Operation cancelled. (ajoute --yes : ce terminal n\'accepte pas de saisie interactive)', status: 1 }; OP.rgDelete(c.L, c.subObj().id, A.name); return null; }, { rgAsName: true });
def('group update', 'Update a resource group.', rgA(['tags+', 'set+']), (c, A) => { const s = c.subObj().id; let tags = R.tags(A.tags); if (A.set) { tags = tags || {}; for (const x of A.set) { const m = x.match(/^tags\.([^=]+)=(.*)$/); if (!m) cerr(`Couldn't find '${x.split('=')[0]}' in ''. Available options: ['id', 'location', 'managedBy', 'name', 'properties', 'tags', 'type']`); tags[m[1]] = m[2]; } return ARM.rg(c.L, OP.rgTags(c.L, s, A.name, tags, 'merge')); } return ARM.rg(c.L, OP.rgTags(c.L, s, A.name, tags || {}, 'replace')); }, { rgAsName: true });
def('tag update', 'Selectively updates the set of tags on a resource or subscription.', ['resource-id!', 'operation!', 'tags+'], (c, A) => {
  const op = lc(A.operation); if (!['merge', 'replace', 'delete'].includes(op)) cerr(`argument --operation: invalid choice: '${A.operation}' (choose from 'Merge', 'Replace', 'Delete')`);
  const p = AZ.parseId(A['resource-id']); if (!p) cerr(`Invalid resource id: ${A['resource-id']}`); const tags = R.tags(A.tags) || {};
  if (p.kind === 'rg') { const g = OP.rgTags(c.L, p.sub, p.rg, tags, op); return { id: A['resource-id'] + '/providers/Microsoft.Resources/tags/default', name: 'default', properties: { tags: g.tags }, type: 'Microsoft.Resources/tags' }; }
  const r = AZ.byId(c.L, A['resource-id']); if (!r) throw new AZ.Err('ResourceNotFound', `The Resource '${p.type}/${p.name}' under resource group '${p.rg}' was not found.`); OP.resTags(c.L, r, tags, op); return { id: r.id + '/providers/Microsoft.Resources/tags/default', name: 'default', properties: { tags: r.tags }, type: 'Microsoft.Resources/tags' };
});
def('tag list', 'List the entire set of tags on a resource or subscription.', ['resource-id'], (c, A) => { if (A['resource-id']) { const p = AZ.parseId(A['resource-id']); const t = p && p.kind === 'rg' ? (AZ.rgOf(c.L, p.sub, p.rg) || {}).tags : (AZ.byId(c.L, A['resource-id']) || {}).tags; return { id: A['resource-id'] + '/providers/Microsoft.Resources/tags/default', name: 'default', properties: { tags: t || {} }, type: 'Microsoft.Resources/tags' }; } const all = {}; for (const g of c.L.d.rgs.filter(x => x.sub === c.subObj().id)) for (const [k, v] of Object.entries(g.tags)) (all[k] = all[k] || new Set()).add(v); return Object.entries(all).map(([k, s]) => ({ count: { type: 'Total', value: s.size }, id: `/subscriptions/${c.subObj().id}/tagNames/${k}`, tagName: k, values: [...s].map(v => ({ tagValue: v })) })); });
const lockScope = (c, A) => { const s = c.subObj(); if (A.resource) { const r = c.L.d.res.find(x => eq(x.name, A.resource) && eq(x.rg, A['resource-group']) && x.sub === s.id && (!A['resource-type'] || eq(x.type, A['resource-type']))); if (!r) throw new AZ.Err('ResourceNotFound', `The Resource '${A['resource-type'] || ''}/${A.resource}' under resource group '${A['resource-group']}' was not found.`); return r.id; } if (A['resource-group']) return AZ.rgIdOf(s.id, AZ.needRg(c.L, s.id, A['resource-group']).name); return `/subscriptions/${s.id}`; };
def('lock create', 'Create a lock.', ['name|n!', 'lock-type|t!', 'resource-group|g', 'resource', 'resource-type', 'notes'], (c, A) => ARM.lock(c.L, OP.lockCreate(c.L, lockScope(c, A), A.name, A['lock-type'], A.notes)), { ex: '    Create a read-only subscription level lock.\n        az lock create --name lockName --lock-type ReadOnly\n    Create a deletion lock on a resource group.\n        az lock create --name lockName --resource-group group --lock-type CanNotDelete' });
def('lock list', 'List lock information.', ['resource-group|g', 'resource', 'resource-type'], (c, A) => { const sc = lockScope(c, A); c.L.ev.push({ n: 'lock_list' }); return c.L.d.locks.filter(k => AZ.scopeCovers(c.L, sc, k.scope) || AZ.scopeCovers(c.L, k.scope, sc)).map(k => ARM.lock(c.L, k)); }, { table: r => ({ Name: r.name, ResourceGroup: r.resourceGroup || '', Level: r.level, Notes: r.notes || '' }) });
def('lock show', 'Show the properties of a lock.', ['name|n!', 'resource-group|g', 'resource', 'resource-type'], (c, A) => { const k = c.L.d.locks.find(x => eq(x.scope, lockScope(c, A)) && eq(x.name, A.name)); if (!k) throw new AZ.Err('LockNotFound', `The lock '${A.name}' could not be found.`); return ARM.lock(c.L, k); });
def('lock delete', 'Delete a lock.', ['name|n!', 'resource-group|g', 'resource', 'resource-type'], (c, A) => { OP.lockDelete(c.L, lockScope(c, A), A.name); return null; });
const resLite = r => ({ changedTime: AZ.iso(-1000), createdTime: AZ.iso(-20000), extendedLocation: null, id: r.id, identity: null, kind: null, location: r.location, managedBy: null, name: r.name, plan: null, properties: null, provisioningState: 'Succeeded', resourceGroup: r.rg, sku: null, tags: Object.keys(r.tags || {}).length ? r.tags : null, type: r.type });
def('resource list', 'List resources.', ['resource-group|g', 'location|l', 'resource-type', 'name|n', 'tag'], (c, A) => { const s = c.subObj(); if (A['resource-group']) AZ.needRg(c.L, s.id, A['resource-group']); let l = c.L.d.res.filter(r => r.sub === s.id && (!A['resource-group'] || eq(r.rg, A['resource-group'])) && (!A.location || eq(r.location, A.location)) && (!A['resource-type'] || eq(r.type, A['resource-type'])) && (!A.name || eq(r.name, A.name))); if (A.tag) { const [k, v] = A.tag.split('='); l = l.filter(r => r.tags[k] != null && (v == null || r.tags[k] === v)); } c.L.ev.push({ n: 'resource_list', rg: A['resource-group'] || null, location: A.location || null }); return l.map(resLite); }, { table: r => ({ Name: r.name, ResourceGroup: r.resourceGroup, Location: r.location, Type: r.type, Status: '' }) });
def('resource show', 'Get the details of a resource.', ['ids+', 'resource-group|g', 'name|n', 'resource-type'], (c, A) => { const ids = A.ids || [AZ.resId(c.subObj().id, A['resource-group'], A['resource-type'], A.name)]; const out = ids.map(id => { const r = AZ.byId(c.L, id); if (!r) throw new AZ.Err('ResourceNotFound', `The Resource '${id.split('/providers/')[1] || id}' was not found.`); return ARM.res(c.L, r); }); return out.length === 1 ? out[0] : out; });
def('resource delete', 'Delete a resource.', ['ids+!'], (c, A) => { for (const id of A.ids) { const r = AZ.byId(c.L, id); if (!r) throw new AZ.Err('ResourceNotFound', `The Resource '${id}' was not found.`); delRes(c, r); } return null; });
function delRes(c, r) {
  const L = c.L;
  switch (r.type) {
    case 'Microsoft.Compute/virtualMachines': OP.vmDelete(L, r); break;
    case 'Microsoft.Network/networkInterfaces': OP.nicDelete(L, r); break;
    case 'Microsoft.Network/publicIPAddresses': OP.pipDelete(L, r); break;
    case 'Microsoft.Network/networkSecurityGroups': OP.nsgDelete(L, r); break;
    case 'Microsoft.Network/virtualNetworks': OP.vnetDelete(L, r); break;
    case 'Microsoft.KeyVault/vaults': OP.kvDelete(L, r); break;
    default: AZ.guardLock(L, r.id, 'delete'); L.d.res = L.d.res.filter(x => x !== r); AZ.log(L.d, r.type + '/delete', r.id);
  }
}
def('provider list', 'Gets all resource providers for a subscription.', ['expand'], c => Object.entries(c.L.d.providers[c.subObj().id]).map(([k, v]) => ({ id: `/subscriptions/${c.subObj().id}/providers/${k}`, namespace: k, registrationPolicy: 'RegistrationRequired', registrationState: v, resourceTypes: [] })), { table: r => ({ Namespace: r.namespace, RegistrationPolicy: r.registrationPolicy, RegistrationState: r.registrationState }) });
def('provider show', 'Gets the specified resource provider.', ['namespace|n!'], (c, A) => { const p = c.L.d.providers[c.subObj().id]; const k = Object.keys(p).find(x => eq(x, A.namespace)); if (!k) throw new AZ.Err('InvalidResourceNamespace', `The resource namespace '${A.namespace}' is invalid.`); return { id: `/subscriptions/${c.subObj().id}/providers/${k}`, namespace: k, registrationPolicy: 'RegistrationRequired', registrationState: p[k], resourceTypes: [] }; });
def('provider register', 'Register a provider.', ['namespace|n!', 'wait?'], (c, A) => { const k = OP.providerRegister(c.L, c.subObj().id, A.namespace); return A.wait ? null : { raw: `Registering is still on-going. You can monitor using 'az provider show -n ${k}'` }; });

// ----------------------------------------------------------------- Entra ID (Microsoft Graph)
grp('ad', 'Manage Microsoft Entra ID (formerly known as Azure Active Directory, Azure AD, AAD) entities needed for Azure role-based access control (Azure RBAC) through Microsoft Graph API.'); grp('ad user', 'Manage Microsoft Entra users.'); grp('ad group', 'Manage Microsoft Entra groups.'); grp('ad group member', 'Manage Microsoft Entra group membership.'); grp('ad signed-in-user', 'Show graph information about current signed-in user in CLI.'); grp('ad sp', 'Manage Microsoft Entra service principals.');
const gNF = x => new AZ.Err('Request_ResourceNotFound', `Resource '${x}' does not exist or one of its queried reference-property objects are not present.`);
def('ad signed-in-user show', 'Get the details for the currently logged-in user.', [], c => ARM.user(AZ.userOf(c.L, AZ.who(c.L))));
def('ad user show', 'Get the details of a user.', ['id!'], (c, A) => { const u = c.L.d.users.find(x => eq(x.upn, A.id) || eq(x.id, A.id)); if (!u) throw gNF(A.id); return ARM.user(u); });
def('ad user list', 'List users.', ['display-name', 'upn', 'filter'], (c, A) => { let l = c.L.d.users; if (A['display-name']) l = l.filter(u => lc(u.name).startsWith(lc(A['display-name']))); if (A.upn) l = l.filter(u => eq(u.upn, A.upn)); if (A.filter) { const m = A.filter.match(/userType eq '(\w+)'/i); if (m) l = l.filter(u => eq(u.type, m[1])); const s = A.filter.match(/startswith\((\w+),\s*'([^']*)'\)/i); if (s) l = l.filter(u => lc(/displayName/i.test(s[1]) ? u.name : /mail/i.test(s[1]) ? u.mail : u.upn).startsWith(lc(s[2]))); } return l.map(ARM.user); }, { table: r => ({ DisplayName: r.displayName, UserPrincipalName: r.userPrincipalName, UserType: r.userType, Id: r.id }) });
def('ad group show', 'Get the details of a group.', ['group|g!'], (c, A) => { const g = AZ.groupOf(c.L, A.group); if (!g) throw gNF(A.group); return ARM.group(c.L, g); });
def('ad group list', 'List groups in the directory.', ['display-name', 'filter'], (c, A) => c.L.d.groups.filter(g => !A['display-name'] || lc(g.name).startsWith(lc(A['display-name']))).map(g => ARM.group(c.L, g)), { table: r => ({ DisplayName: r.displayName, Description: r.description, Id: r.id }) });
def('ad group member list', 'Get the members of a group.', ['group|g!'], (c, A) => { const g = AZ.groupOf(c.L, A.group); if (!g) throw gNF(A.group); return g.members.map(m => ARM.user(c.L.d.users.find(u => u.id === m))); }, { table: r => ({ DisplayName: r.displayName, UserPrincipalName: r.userPrincipalName }) });
def('ad sp show', 'Get the details of a service principal.', ['id!'], (c, A) => { const s = AZ.spOf(c.L, A.id); if (!s) throw gNF(A.id); return { accountEnabled: true, alternativeNames: ['isExplicit=False', s.alt], appId: s.appId, displayName: s.name, id: s.id, servicePrincipalType: 'ManagedIdentity' }; });

// ----------------------------------------------------------------- RBAC
grp('role', 'Manage Azure role-based access control (Azure RBAC).'); grp('role assignment', 'Manage role assignments.'); grp('role definition', 'Manage role definitions.');
def('role assignment list', 'List role assignments.', ['assignee', 'role', 'scope', 'resource-group|g', 'all?', 'include-inherited?', 'include-groups?', 'assignee-object-id'], (c, A) => {
  const L = c.L; let l = L.d.ras.slice();
  const pid = R.principal(c, A);
  if (pid) { const ids = A['include-groups'] ? AZ.principalsOf(L, pid) : [pid]; l = l.filter(a => ids.some(i => eq(i, a.pid))); }
  if (A.role) { const d = AZ.roleOf(L, A.role); if (!d) cerr(`Role '${A.role}' doesn't exist.`, 1); l = l.filter(a => a.role === d.id); }
  if (!A.all) { const sc = R.scope(c, A); l = l.filter(a => eq(a.scope, sc) || (A['include-inherited'] && AZ.scopeCovers(L, a.scope, sc))); }
  L.ev.push({ n: 'ra_list', assignee: pid, all: !!A.all, scope: A.scope || null });
  return l.map(a => ARM.ra(L, a));
}, { table: r => ({ Principal: r.principalName, Role: r.roleDefinitionName, Scope: r.scope }) });
def('role assignment create', 'Create a new role assignment for a user, group, or service principal.', ['assignee', 'assignee-object-id', 'assignee-principal-type', 'role!', 'scope', 'resource-group|g', 'description', 'condition', 'condition-version'], (c, A) => {
  if (!A.assignee && !A['assignee-object-id']) cerr('usage error: --assignee STRING | --assignee-object-id GUID');
  if (A['assignee-principal-type'] && !['User', 'Group', 'ServicePrincipal', 'ForeignGroup', 'Device'].includes(A['assignee-principal-type'])) cerr(`argument --assignee-principal-type: invalid choice: '${A['assignee-principal-type']}' (choose from 'User', 'Group', 'ServicePrincipal', 'ForeignGroup', 'Device')`);
  if (!A.scope && !A['resource-group']) cerr('--scope is required. Specify the scope at which the role assignment applies (for example a subscription, a resource group or a resource ID).');
  return ARM.ra(c.L, OP.raCreate(c.L, R.principal(c, A), A['assignee-principal-type'], A.role, R.scope(c, A), A.description));
});
def('role assignment delete', 'Delete role assignments.', ['ids+', 'assignee', 'assignee-object-id', 'role', 'scope', 'resource-group|g', 'yes|y?'], (c, A) => {
  const L = c.L; let l;
  if (A.ids) l = A.ids.map(id => { const g = id.split('/').pop(); const a = L.d.ras.find(x => eq(x.id, g)); if (!a) cerr('No matched assignments were found to delete', 1); return a; });
  else { const pid = R.principal(c, A); if (!pid && !A.role && !A.scope) cerr('Please provide at least one of these parameters: --assignee, --role, --ids, --scope.'); const d = A.role ? AZ.roleOf(L, A.role) : null; const sc = (A.scope || A['resource-group']) ? R.scope(c, A) : null; l = L.d.ras.filter(a => (!pid || eq(a.pid, pid)) && (!d || a.role === d.id) && (!sc || eq(a.scope, sc))); if (!sc && !A.yes && l.length > 1) cerr('Ce filtre supprimerait plusieurs attributions sur des portées différentes : précise --scope (ou ajoute --yes).', 1); }
  if (!l.length) c.warn.push('No matched assignments were found to delete');
  for (const a of l) OP.raDelete(L, a); return null;
});
def('role definition list', 'List role definitions.', ['name|n', 'custom-role-only?', 'scope', 'resource-group|g'], (c, A) => { let l = A['custom-role-only'] ? c.L.d.defs.slice() : AZ.ROLES.concat(c.L.d.defs); if (A.name) l = l.filter(d => eq(d.roleName, A.name) || eq(d.id, A.name)); c.L.ev.push({ n: 'role_list', name: A.name || null }); return l.map(d => ARM.role(c.L, d)); }, { table: r => ({ Name: r.roleName, Type: r.roleType, Description: (r.description || '').slice(0, 70) }) });
def('role definition create', 'Create a custom role definition.', ['role-definition!'], (c, A) => ARM.role(c.L, OP.roleCreate(c.L, R.json(c, A['role-definition']))), { ex: '    Create a role with the ability to start or restart VMs.\n        az role definition create --role-definition @vm-operator.json' });
def('role definition update', 'Update a role definition.', ['role-definition!'], (c, A) => { const j = R.json(c, A['role-definition']); if (!c.L.d.defs.some(d => eq(d.roleName, j.Name || j.roleName))) cerr(`Role '${j.Name || j.roleName}' doesn't exist.`, 1); return ARM.role(c.L, OP.roleCreate(c.L, j)); });
def('role definition delete', 'Delete a role definition.', ['name|n!', 'scope'], (c, A) => { OP.roleDelete(c.L, A.name); return null; });

// ----------------------------------------------------------------- réseau
grp('network', 'Manage Azure Network resources.'); grp('network vnet', 'Manage Azure Virtual Networks.'); grp('network vnet subnet', 'Manage subnets in an Azure Virtual Network.'); grp('network vnet peering', 'Manage peering connections between Azure Virtual Networks.');
grp('network nsg', 'Manage Azure Network Security Groups (NSGs).'); grp('network nsg rule', 'Manage network security group rules.'); grp('network nic', 'Manage network interfaces.'); grp('network nic ip-config', 'Manage IP configurations of a network interface.'); grp('network public-ip', 'Manage public IP addresses.'); grp('network bastion', 'Manage Azure Bastion host machines.'); grp('network watcher', 'Manage network watchers.');
const alias = (p, a, k) => { CMDS[p].spec[a] = { alias: k, multi: CMDS[p].spec[k].multi }; };
def('network vnet create', 'Create a virtual network.', ['resource-group|g!', 'name|n!', 'address-prefixes+', 'subnet-name', 'subnet-prefixes+', 'location|l', 'tags+'], (c, A) => {
  const s = c.subObj(); const sn = A['subnet-name'] ? { name: A['subnet-name'], prefix: (A['subnet-prefixes'] || ['10.0.0.0/24'])[0] } : null;
  return { newVNet: ARM.res(c.L, OP.vnetCreate(c.L, s.id, A['resource-group'], A.name, A.location, A['address-prefixes'] || ['10.0.0.0/16'], sn, R.tags(A.tags))) };
}, { ex: '    Create a virtual network with a specific address prefix and one subnet.\n        az network vnet create -g MyResourceGroup -n MyVnet --address-prefix 10.0.0.0/16 --subnet-name MySubnet --subnet-prefixes 10.0.0.0/24' });
alias('network vnet create', 'address-prefix', 'address-prefixes'); alias('network vnet create', 'subnet-prefix', 'subnet-prefixes');
def('network vnet list', 'List virtual networks.', ['resource-group|g'], (c, A) => { const s = c.subObj(); c.L.ev.push({ n: 'vnet_list' }); return AZ.vnets(c.L).filter(v => v.sub === s.id && (!A['resource-group'] || eq(v.rg, A['resource-group']))).map(v => ARM.res(c.L, v)); }, { table: r => ({ Name: r.name, ResourceGroup: r.resourceGroup, Location: r.location, NumSubnets: r.subnets.length, Prefixes: r.addressSpace.addressPrefixes.join(', '), DnsServers: '', DDOSProtection: false }) });
def('network vnet show', 'Get the details of a virtual network.', ['resource-group|g!', 'name|n!'], (c, A) => ARM.res(c.L, R.vnet(c, A, 'name')));
def('network vnet delete', 'Delete a virtual network.', ['resource-group|g!', 'name|n!'], (c, A) => { OP.vnetDelete(c.L, R.vnet(c, A, 'name')); return null; });
def('network vnet subnet create', 'Create a subnet and associate an existing NSG and route table.', ['resource-group|g!', 'vnet-name!', 'name|n!', 'address-prefixes+', 'network-security-group'], (c, A) => { const v = R.vnet(c, A); if (!A['address-prefixes']) cerr('usage error: --address-prefixes is required'); if (v.p.subnets.some(s => eq(s.name, A.name))) throw new AZ.Err('Conflict', `Subnet ${A.name} already exists in virtual network ${v.name}. Use 'az network vnet subnet update'.`); const sn = OP.subnetCreate(c.L, v, A.name, A['address-prefixes'][0], R.nsgRef(c, A, A['network-security-group'])); return ARM.subnet(c.L, v, sn); });
alias('network vnet subnet create', 'address-prefix', 'address-prefixes'); alias('network vnet subnet create', 'nsg', 'network-security-group');
def('network vnet subnet list', 'List the subnets in a virtual network.', ['resource-group|g!', 'vnet-name!'], (c, A) => { const v = R.vnet(c, A); return v.p.subnets.map(s => ARM.subnet(c.L, v, s)); }, { table: r => ({ AddressPrefix: r.addressPrefix, Name: r.name, NetworkSecurityGroup: r.networkSecurityGroup ? r.networkSecurityGroup.id.split('/').pop() : '', ProvisioningState: r.provisioningState, ResourceGroup: r.resourceGroup }) });
def('network vnet subnet show', 'Show details of a subnet.', ['resource-group|g!', 'vnet-name!', 'name|n!'], (c, A) => { const v = R.vnet(c, A); const s = v.p.subnets.find(x => eq(x.name, A.name)); if (!s) throw new AZ.Err('NotFound', `Resource ${v.id}/subnets/${A.name} not found.`); return ARM.subnet(c.L, v, s); });
def('network vnet subnet update', 'Update a subnet.', ['resource-group|g!', 'vnet-name!', 'name|n!', 'address-prefixes+', 'network-security-group', 'remove'], (c, A) => {
  const v = R.vnet(c, A); const s = v.p.subnets.find(x => eq(x.name, A.name)); if (!s) throw new AZ.Err('NotFound', `Resource ${v.id}/subnets/${A.name} not found.`);
  if (A['address-prefixes']) OP.subnetCreate(c.L, v, A.name, A['address-prefixes'][0]);
  if (A.remove != null) { if (lc(A.remove) === 'networksecuritygroup') OP.subnetNsg(c.L, v, A.name, null); else cerr(`Couldn't find '${A.remove}' in ''. Available options: ['networkSecurityGroup', 'routeTable', 'natGateway']`); }
  if (A['network-security-group'] !== undefined) OP.subnetNsg(c.L, v, A.name, R.nsgRef(c, A, A['network-security-group']));
  return ARM.subnet(c.L, v, v.p.subnets.find(x => eq(x.name, A.name)));
});
alias('network vnet subnet update', 'nsg', 'network-security-group');
def('network vnet subnet delete', 'Delete a subnet.', ['resource-group|g!', 'vnet-name!', 'name|n!'], (c, A) => { OP.subnetDelete(c.L, R.vnet(c, A), A.name); return null; });
def('network vnet peering create', 'Create a virtual network peering connection.', ['resource-group|g!', 'name|n!', 'vnet-name!', 'remote-vnet!', 'allow-vnet-access~', 'allow-forwarded-traffic~', 'allow-gateway-transit~', 'use-remote-gateways~'], (c, A) => {
  const v = R.vnet(c, A); let rid = A['remote-vnet'];
  if (!/^\/subscriptions\//i.test(rid)) { const r = AZ.resOf(c.L, 'Microsoft.Network/virtualNetworks', v.sub, v.rg, rid); if (!r) throw new AZ.Err('ResourceNotFound', `The Resource 'Microsoft.Network/virtualNetworks/${rid}' under resource group '${v.rg}' was not found. For a virtual network in another resource group or subscription, pass its full resource ID to --remote-vnet.`); rid = r.id; }
  const pe = OP.peeringCreate(c.L, v, A.name, rid, { access: A['allow-vnet-access'] !== false, fwd: !!A['allow-forwarded-traffic'], gwTransit: !!A['allow-gateway-transit'], useRemote: !!A['use-remote-gateways'] });
  return ARM.peering(c.L, v, pe);
});
def('network vnet peering list', 'List peerings.', ['resource-group|g!', 'vnet-name!'], (c, A) => { const v = R.vnet(c, A); c.L.ev.push({ n: 'peering_list', vnet: v.name }); return v.p.peerings.map(pe => ARM.peering(c.L, v, pe)); }, { table: r => ({ AllowForwardedTraffic: r.allowForwardedTraffic, AllowGatewayTransit: r.allowGatewayTransit, AllowVirtualNetworkAccess: r.allowVirtualNetworkAccess, Name: r.name, PeeringState: r.peeringState, PeeringSyncLevel: r.peeringSyncLevel, ResourceGroup: r.resourceGroup, UseRemoteGateways: r.useRemoteGateways }) });
def('network vnet peering show', 'Show details of a peering.', ['resource-group|g!', 'name|n!', 'vnet-name!'], (c, A) => { const v = R.vnet(c, A); const pe = v.p.peerings.find(x => eq(x.name, A.name)); if (!pe) throw new AZ.Err('NotFound', `Resource ${v.id}/virtualNetworkPeerings/${A.name} not found.`); return ARM.peering(c.L, v, pe); });
def('network vnet peering delete', 'Delete a peering.', ['resource-group|g!', 'name|n!', 'vnet-name!'], (c, A) => { OP.peeringDelete(c.L, R.vnet(c, A), A.name); return null; });
def('network nsg create', 'Create a network security group.', ['resource-group|g!', 'name|n!', 'location|l', 'tags+'], (c, A) => ({ NewNSG: ARM.res(c.L, OP.nsgCreate(c.L, c.subObj().id, A['resource-group'], A.name, A.location, R.tags(A.tags))) }));
def('network nsg list', 'List network security groups.', ['resource-group|g'], (c, A) => c.L.d.res.filter(r => r.type === 'Microsoft.Network/networkSecurityGroups' && r.sub === c.subObj().id && (!A['resource-group'] || eq(r.rg, A['resource-group']))).map(r => ARM.res(c.L, r)), { table: r => ({ Location: r.location, Name: r.name, ProvisioningState: r.provisioningState, ResourceGroup: r.resourceGroup, Subnets: r.subnets.map(s => s.id.split('/').pop()).join(','), NICs: r.networkInterfaces.map(s => s.id.split('/').pop()).join(',') }) });
def('network nsg show', 'Get information about a network security group.', ['resource-group|g!', 'name|n!'], (c, A) => ARM.res(c.L, R.nsg(c, A, 'name')));
def('network nsg delete', 'Delete a network security group.', ['resource-group|g!', 'name|n!'], (c, A) => { OP.nsgDelete(c.L, R.nsg(c, A, 'name')); return null; });
const ruleTable = r => ({ Name: r.name, ResourceGroup: r.resourceGroup, Priority: r.priority, SourcePortRanges: r.sourcePortRange || r.sourcePortRanges.join(' '), SourceAddressPrefixes: r.sourceAddressPrefix || r.sourceAddressPrefixes.join(' '), SourceASG: 'None', Access: r.access, Protocol: r.protocol, Direction: r.direction, DestinationPortRanges: r.destinationPortRange || r.destinationPortRanges.join(' '), DestinationAddressPrefixes: r.destinationAddressPrefix || r.destinationAddressPrefixes.join(' '), DestinationASG: 'None' });
const ruleArgs = ['resource-group|g!', 'nsg-name!', 'name|n!', 'priority', 'direction', 'access', 'protocol', 'source-address-prefixes+', 'source-port-ranges+', 'destination-address-prefixes+', 'destination-port-ranges+', 'description'];
const capW = s => s == null ? s : s === '*' ? '*' : String(s).charAt(0).toUpperCase() + String(s).slice(1).toLowerCase();
def('network nsg rule create', 'Create a network security group rule.', ruleArgs, (c, A) => {
  const nsg = R.nsg(c, A); if (A.priority == null) cerr('the following arguments are required: --priority');
  if (nsg.p.rules.some(r => eq(r.name, A.name))) throw new AZ.Err('Conflict', `Security rule ${A.name} already exists in ${nsg.name}. Use 'az network nsg rule update'.`);
  const r = AZ.rule(A.name, +A.priority, capW(A.direction || 'Inbound'), capW(A.access || 'Allow'), capW(A.protocol || '*'), (A['source-address-prefixes'] || ['*']).join(','), (A['source-port-ranges'] || ['*']).join(','), (A['destination-address-prefixes'] || ['*']).join(','), (A['destination-port-ranges'] || ['80']).join(','), A.description);
  OP.ruleSet(c.L, nsg, r); return ARM.rule(r, nsg);
}, { ex: '    Create a basic "Allow" NSG rule with the highest priority.\n        az network nsg rule create -g MyResourceGroup --nsg-name MyNsg -n MyNsgRule --priority 100' });
def('network nsg rule update', 'Update a network security group rule.', ruleArgs, (c, A) => {
  const nsg = R.nsg(c, A); const old = nsg.p.rules.find(r => eq(r.name, A.name)); if (!old) throw new AZ.Err('NotFound', `Resource ${nsg.id}/securityRules/${A.name} not found.`);
  const j = (k, d) => A[k] ? A[k].join(',') : d;
  const r = Object.assign({}, old, { priority: A.priority != null ? +A.priority : old.priority, direction: capW(A.direction) || old.direction, access: capW(A.access) || old.access, protocol: capW(A.protocol) || old.protocol, src: j('source-address-prefixes', old.src), srcPort: j('source-port-ranges', old.srcPort), dst: j('destination-address-prefixes', old.dst), dstPort: j('destination-port-ranges', old.dstPort), desc: A.description != null ? A.description : old.desc });
  OP.ruleSet(c.L, nsg, r); return ARM.rule(r, nsg);
});
def('network nsg rule list', 'List all rules in a network security group.', ['resource-group|g!', 'nsg-name!', 'include-default?'], (c, A) => { const nsg = R.nsg(c, A); c.L.ev.push({ n: 'rule_list', nsg: nsg.name }); const l = nsg.p.rules.slice().sort((a, b) => a.priority - b.priority).map(r => ARM.rule(r, nsg)); return A['include-default'] ? l.concat(AZ.DEFAULT_RULES.map(r => ARM.rule(r, nsg, true))) : l; }, { table: ruleTable });
def('network nsg rule show', 'Get the details of a network security group rule.', ['resource-group|g!', 'nsg-name!', 'name|n!'], (c, A) => { const nsg = R.nsg(c, A); const r = nsg.p.rules.find(x => eq(x.name, A.name)) || AZ.DEFAULT_RULES.find(x => eq(x.name, A.name)); if (!r) throw new AZ.Err('NotFound', `Resource ${nsg.id}/securityRules/${A.name} not found.`); return ARM.rule(r, nsg, AZ.DEFAULT_RULES.includes(r)); });
def('network nsg rule delete', 'Delete a network security group rule.', ['resource-group|g!', 'nsg-name!', 'name|n!'], (c, A) => { const nsg = R.nsg(c, A); OP.ruleDelete(c.L, nsg, A.name); return null; });
const nicOf = (c, A, k) => R.res(c, 'Microsoft.Network/networkInterfaces', A[k || 'name'], A['resource-group']);
def('network nic list', 'List network interfaces.', ['resource-group|g'], (c, A) => c.L.d.res.filter(r => r.type === 'Microsoft.Network/networkInterfaces' && r.sub === c.subObj().id && (!A['resource-group'] || eq(r.rg, A['resource-group']))).map(r => ARM.res(c.L, r)), { table: r => ({ Name: r.name, ResourceGroup: r.resourceGroup, Location: r.location, PrivateIp: r.ipConfigurations[0].privateIPAddress, PublicIp: r.ipConfigurations[0].publicIPAddress ? r.ipConfigurations[0].publicIPAddress.id.split('/').pop() : '', Nsg: r.networkSecurityGroup ? r.networkSecurityGroup.id.split('/').pop() : '' }) });
def('network nic show', 'Get the details of a network interface.', ['resource-group|g!', 'name|n!'], (c, A) => ARM.res(c.L, nicOf(c, A)));
def('network nic update', 'Update a network interface.', ['resource-group|g!', 'name|n!', 'network-security-group', 'remove'], (c, A) => { const n = nicOf(c, A); if (A.remove != null) { if (lc(A.remove) === 'networksecuritygroup') OP.nicNsg(c.L, n, null); else cerr(`Couldn't find '${A.remove}' in ''. Available options: ['networkSecurityGroup', 'ipConfigurations', 'dnsSettings']`); } if (A['network-security-group'] !== undefined) OP.nicNsg(c.L, n, R.nsgRef(c, A, A['network-security-group'])); return ARM.res(c.L, n); });
def('network nic delete', 'Delete a network interface.', ['resource-group|g!', 'name|n!'], (c, A) => { OP.nicDelete(c.L, nicOf(c, A)); return null; });
def('network nic ip-config update', 'Update an IP configuration.', ['resource-group|g!', 'nic-name!', 'name|n!', 'public-ip-address', 'remove'], (c, A) => {
  const n = nicOf(c, A, 'nic-name'); if (!eq(A.name, n.p.ipcfg)) throw new AZ.Err('NotFound', `Resource ${n.id}/ipConfigurations/${A.name} not found.`);
  if (A.remove != null) { if (lc(A.remove) === 'publicipaddress') OP.nicPip(c.L, n, null); else cerr(`Couldn't find '${A.remove}' in ''. Available options: ['publicIpAddress', 'subnet', 'loadBalancerBackendAddressPools']`); }
  if (A['public-ip-address'] !== undefined) { const v = A['public-ip-address']; OP.nicPip(c.L, n, v === '' || v === '""' || lc(v) === 'null' ? null : R.res(c, 'Microsoft.Network/publicIPAddresses', v, A['resource-group']).id); }
  return ARM.res(c.L, n).ipConfigurations[0];
});
def('network nic list-effective-nsg', 'List all effective network security groups applied to a network interface.', ['resource-group|g', 'name|n'], (c, A) => {
  const n = nicOf(c, A); const vm = n.p.vm && AZ.byId(c.L, n.p.vm); if (!vm || vm.p.power !== 'running') throw new AZ.Err('NetworkInterfaceNotAttachedToRunningVm', `Network interface ${n.id} is not attached to a running virtual machine. Effective security rules are only available for running VMs.`);
  const loc = AZ.subnetOfNic(c.L, n); const out = [];
  const one = (nsg, assoc) => ({ association: assoc, effectiveSecurityRules: nsg.p.rules.slice().sort((a, b) => a.priority - b.priority).concat(AZ.DEFAULT_RULES).map(r => ({ access: r.access, destinationAddressPrefix: r.dst, destinationPortRange: r.dstPort === '*' ? '0-65535' : r.dstPort, direction: r.direction, name: (AZ.DEFAULT_RULES.includes(r) ? 'defaultSecurityRules/' : 'securityRules/') + r.name, priority: r.priority, protocol: r.protocol === '*' ? 'All' : r.protocol, sourceAddressPrefix: r.src, sourcePortRange: r.srcPort === '*' ? '0-65535' : r.srcPort })), networkSecurityGroup: { id: nsg.id, resourceGroup: nsg.rg } });
  if (loc.sn.nsg) out.push(one(AZ.byId(c.L, loc.sn.nsg), { subnet: { id: `${loc.vnet.id}/subnets/${loc.sn.name}` } }));
  if (n.p.nsg) out.push(one(AZ.byId(c.L, n.p.nsg), { networkInterface: { id: n.id } }));
  c.L.ev.push({ n: 'effective_nsg', nic: n.name }); return { value: out };
});
def('network public-ip create', 'Create a public IP address.', ['resource-group|g!', 'name|n!', 'sku', 'allocation-method', 'zone|z+', 'location|l', 'version'], (c, A) => { if (A['allocation-method'] && lc(A['allocation-method']) === 'dynamic') throw new AZ.Err('StandardSkuPublicIPAddressesCannotHaveDynamicAllocation', `Standard sku publicIp /subscriptions/${c.subObj().id}/resourceGroups/${A['resource-group']}/providers/Microsoft.Network/publicIPAddresses/${A.name} must have AllocationMethod set to Static.`); return { publicIp: ARM.res(c.L, OP.pipCreate(c.L, c.subObj().id, A['resource-group'], A.name, A.location, A.sku, A.zone)) }; });
def('network public-ip list', 'List public IP addresses.', ['resource-group|g'], (c, A) => c.L.d.res.filter(r => r.type === 'Microsoft.Network/publicIPAddresses' && r.sub === c.subObj().id && (!A['resource-group'] || eq(r.rg, A['resource-group']))).map(r => ARM.res(c.L, r)), { table: r => ({ Name: r.name, ResourceGroup: r.resourceGroup, Location: r.location, Zones: (r.zones || []).join(','), Address: r.ipAddress, AllocationMethod: r.publicIPAllocationMethod, AssociatedTo: r.ipConfiguration ? r.ipConfiguration.id.split('/')[8] : '' }) });
def('network public-ip show', 'Get the details of a public IP address.', ['resource-group|g!', 'name|n!'], (c, A) => ARM.res(c.L, R.res(c, 'Microsoft.Network/publicIPAddresses', A.name, A['resource-group'])));
def('network public-ip delete', 'Delete a public IP address.', ['resource-group|g!', 'name|n!'], (c, A) => { OP.pipDelete(c.L, R.res(c, 'Microsoft.Network/publicIPAddresses', A.name, A['resource-group'])); return null; });
def('network bastion create', 'Create a Azure Bastion host machine.', ['resource-group|g!', 'name|n!', 'vnet-name!', 'public-ip-address!', 'location|l', 'sku', 'scale-units', 'enable-tunneling~'], (c, A) => ARM.res(c.L, OP.bastionCreate(c.L, c.subObj().id, A['resource-group'], A.name, A['vnet-name'], A['public-ip-address'], A.sku, A.location)));
def('network bastion list', 'List all Azure Bastion host machines.', ['resource-group|g'], (c, A) => c.L.d.res.filter(r => r.type === 'Microsoft.Network/bastionHosts' && r.sub === c.subObj().id && (!A['resource-group'] || eq(r.rg, A['resource-group']))).map(r => ARM.res(c.L, r)), { table: r => ({ Name: r.name, ResourceGroup: r.resourceGroup, Location: r.location, Sku: r.sku.name, DnsName: r.dnsName }) });
def('network bastion show', 'Show a Azure Bastion host machine.', ['resource-group|g!', 'name|n!'], (c, A) => ARM.res(c.L, R.res(c, 'Microsoft.Network/bastionHosts', A.name, A['resource-group'])));
def('network watcher test-ip-flow', 'Test IP flow to/from a VM given the currently configured network security group rules.', ['resource-group|g', 'vm!', 'direction!', 'protocol!', 'local!', 'remote!', 'nic'], (c, A) => {
  const L = c.L; const s = c.subObj();
  const vm = /^\/subscriptions\//i.test(A.vm) ? AZ.byId(L, A.vm) : AZ.resOf(L, 'Microsoft.Compute/virtualMachines', s.id, A['resource-group'], A.vm);
  if (!vm) throw new AZ.Err('ResourceNotFound', `The Resource 'Microsoft.Compute/virtualMachines/${A.vm}' under resource group '${A['resource-group'] || ''}' was not found.`);
  if (!['Inbound', 'Outbound'].includes(capW(A.direction))) cerr(`argument --direction: invalid choice: '${A.direction}' (choose from 'Inbound', 'Outbound')`);
  if (!['TCP', 'UDP'].includes(String(A.protocol).toUpperCase())) cerr(`argument --protocol: invalid choice: '${A.protocol}' (choose from 'TCP', 'UDP')`);
  const lp = String(A.local).split(':'), rp = String(A.remote).split(':'); if (lp.length !== 2 || rp.length !== 2 || AZ.ip.ip2n(lp[0]) == null || AZ.ip.ip2n(rp[0]) == null) cerr('usage error: --local and --remote must be in the form IP:PORT (for example 10.0.0.4:22).');
  const nic = AZ.nicOfVm(L, vm); if (lp[0] !== nic.p.ip) throw new AZ.Err('InvalidLocalIpAddress', `Local IP address ${lp[0]} is not assigned to any NIC of VM ${vm.name} (${nic.p.ip}).`);
  if (vm.p.power !== 'running') throw new AZ.Err('VmNotRunning', `The VM ${vm.name} is not in a running state. IP flow verify requires a running VM.`);
  const dir = capW(A.direction); const proto = capW(A.protocol);
  const f = dir === 'Inbound' ? { dir, proto, srcIp: rp[0], srcPort: +rp[1], dstIp: lp[0], dstPort: +lp[1] } : { dir, proto, srcIp: lp[0], srcPort: +lp[1], dstIp: rp[0], dstPort: +rp[1] };
  const r = AZ.flow(L, vm, f); L.ev.push({ n: 'ipflow', vm: vm.name, dir, remote: rp[0], port: dir === 'Inbound' ? +lp[1] : +rp[1], access: r.access });
  return { access: r.access, ruleName: r.rule };
});

// ----------------------------------------------------------------- machines virtuelles
grp('vm', 'Manage Linux or Windows virtual machines.'); grp('vm identity', 'Manage service identities of a VM.'); grp('vm extension', 'Manage extensions on VMs.'); grp('vm run-command', 'Manage run commands on a Virtual Machine.'); grp('identity', 'Managed Identities.');
const vmDetail = (L, r) => { const nic = AZ.nicOfVm(L, r); const pip = nic && nic.p.pip && AZ.byId(L, nic.p.pip); return Object.assign(ARM.res(L, r), { fqdns: '', macAddresses: nic ? ARM.res(L, nic).macAddress : '', powerState: 'VM ' + r.p.power, privateIps: nic ? nic.p.ip : '', publicIps: pip ? pip.p.ip : '' }); };
def('vm create', 'Create an Azure Virtual Machine.', ['resource-group|g!', 'name|n!', 'image!', 'size', 'location|l', 'vnet-name', 'subnet', 'public-ip-address', 'public-ip-sku', 'nsg', 'nsg-rule', 'zone|z', 'admin-username', 'admin-password', 'authentication-type', 'generate-ssh-keys?', 'ssh-key-values+', 'assign-identity+', 'tags+', 'os-disk-delete-option', 'nic-delete-option', 'security-type', 'storage-sku'], (c, A) => {
  const L = c.L; const s = c.subObj(); const img = Object.keys(AZ.IMAGES).find(k => eq(k, A.image)) || A.image;
  const isWin = AZ.IMAGES[img] && AZ.IMAGES[img].os === 'Windows';
  if (AZ.IMAGES[img] && !isWin && !A['generate-ssh-keys'] && !A['ssh-key-values'] && A['authentication-type'] !== 'password' && !L.shell.files[HOME + '/.ssh/id_rsa.pub']) cerr('An RSA key file or key value must be supplied to SSH Key Value. You can use --generate-ssh-keys to let CLI generate one for you', 1);
  if (isWin && !A['admin-password']) cerr('Please specify --admin-password when --authentication-type is password.', 1);
  const noPip = A['public-ip-address'] === '' || A['public-ip-address'] === '""'; const noNsg = A.nsg === '' || A.nsg === '""';
  const ids = A['assign-identity']; const sys = Array.isArray(ids) && (!ids.length || ids.some(x => /^\[?system\]?$/i.test(x))); const users = Array.isArray(ids) ? ids.filter(x => !/^\[?system\]?$/i.test(x)) : [];
  const vm = OP.vmCreate(L, s.id, A['resource-group'], A.name, { image: img, size: A.size || 'Standard_D2s_v5', location: A.location, vnet: A['vnet-name'], subnet: A.subnet, zone: A.zone, pip: !noPip, nicNsg: !noNsg, tags: R.tags(A.tags), admin: A['admin-username'] || 'azureuser', auth: A['authentication-type'] || (isWin ? 'password' : 'ssh'), password: A['admin-password'], identity: sys, userIdentities: users });
  if (A['generate-ssh-keys'] && !L.shell.files[HOME + '/.ssh/id_rsa.pub']) { L.shell.files[HOME + '/.ssh/id_rsa'] = '-----BEGIN OPENSSH PRIVATE KEY-----\n(clé privée simulée)\n-----END OPENSSH PRIVATE KEY-----\n'; L.shell.files[HOME + '/.ssh/id_rsa.pub'] = `ssh-rsa AAAAB3NzaC1yc2E${hex('k', 40)} infra@adm-ql01\n`; c.warn.push(`SSH key files '${HOME}/.ssh/id_rsa' and '${HOME}/.ssh/id_rsa.pub' have been generated under ~/.ssh to allow SSH access to the VM. If using machines without permanent storage, back up your keys to a safe location.`); }
  if (!noNsg) c.warn.push(`Un NSG ${A.name}NSG a été créé sur la carte réseau avec la règle ${isWin ? 'rdp (3389)' : 'default-allow-ssh (22)'} ouverte à toutes les sources : à revoir avant la production (passe --nsg "" pour ne pas en créer).`);
  const d = vmDetail(L, vm); const out = { fqdns: '', id: vm.id, location: vm.location, macAddress: d.macAddresses, powerState: d.powerState, privateIpAddress: d.privateIps, publicIpAddress: d.publicIps, resourceGroup: vm.rg }; if (vm.p.zone) out.zones = vm.p.zone; if (sys) out.identity = { systemAssignedIdentity: vm.p.identity.system, userAssignedIdentities: {} };
  return out;
}, { ex: '    Create a VM from Ubuntu 24.04 with no public IP, in an existing subnet, in zone 2.\n        az vm create -n MyVm -g MyResourceGroup --image Ubuntu2404 --size Standard_D2s_v5 --vnet-name MyVnet --subnet MySubnet --public-ip-address "" --nsg "" --zone 2 --generate-ssh-keys' });
CMDS['vm create'].spec['assign-identity'].opt = true;
def('vm list', 'List details of Virtual Machines.', ['resource-group|g', 'show-details|d?'], (c, A) => { const s = c.subObj(); if (A['resource-group']) AZ.needRg(c.L, s.id, A['resource-group']); const l = c.L.d.res.filter(r => r.type === 'Microsoft.Compute/virtualMachines' && r.sub === s.id && (!A['resource-group'] || eq(r.rg, A['resource-group']))); c.L.ev.push({ n: 'vm_list', details: !!A['show-details'] }); return l.map(r => A['show-details'] ? vmDetail(c.L, r) : ARM.res(c.L, r)); }, { table: r => r.powerState ? ({ Name: r.name, ResourceGroup: r.resourceGroup, PowerState: r.powerState, PublicIps: r.publicIps, Fqdns: r.fqdns, Location: r.location, Zones: (r.zones || []).join(',') }) : ({ Name: r.name, ResourceGroup: r.resourceGroup, Location: r.location, Zones: (r.zones || []).join(',') }) });
def('vm show', 'Get the details of a VM.', ['resource-group|g!', 'name|n!', 'show-details|d?'], (c, A) => { const vm = R.vm(c, A); return A['show-details'] ? vmDetail(c.L, vm) : ARM.res(c.L, vm); });
def('vm get-instance-view', 'Get instance information about a VM.', ['resource-group|g!', 'name|n!'], (c, A) => { const vm = R.vm(c, A); const o = ARM.res(c.L, vm); o.instanceView = { computerName: vm.name, osName: vm.p.os === 'Linux' ? 'ubuntu' : 'Windows Server 2022 Datacenter', statuses: [{ code: 'ProvisioningState/succeeded', displayStatus: 'Provisioning succeeded', level: 'Info' }, { code: 'PowerState/' + vm.p.power, displayStatus: 'VM ' + vm.p.power, level: 'Info' }], vmAgent: { vmAgentVersion: '2.13.1.1' } }; return o; });
for (const [verb, d] of [['start', 'Start a stopped VM.'], ['stop', 'Power off (stop) a running VM.'], ['deallocate', 'Deallocate a VM so that computing resources are no longer allocated (charges no longer apply). The status will change from \'Stopped\' to \'Stopped (Deallocated)\'.'], ['restart', 'Restart VMs.']]) def('vm ' + verb, d, ['resource-group|g!', 'name|n!', 'skip-shutdown?'], (c, A) => { const vm = R.vm(c, A); OP.vmPower(c.L, vm, verb); if (verb === 'stop') c.warn.push('VM stop: the operating system is shut down but the VM remains allocated and you will continue to be billed for compute. Use \'az vm deallocate\' to release compute resources.'); return null; });
def('vm delete', 'Delete a VM.', ['resource-group|g!', 'name|n!', 'yes|y?', 'force-deletion?'], (c, A) => { if (!A.yes) return { raw: 'Are you sure you want to perform this operation? (y/n): \nERROR: Operation cancelled. (ajoute --yes)', status: 1 }; OP.vmDelete(c.L, R.vm(c, A)); c.warn.push('La carte réseau, le disque du système et l\'éventuelle IP publique de la VM ne sont pas supprimés (deleteOption: Detach) : supprime-les explicitement s\'ils ne servent plus.'); return null; });
def('vm resize', 'Update a VM\'s size.', ['resource-group|g!', 'name|n!', 'size!'], (c, A) => ARM.res(c.L, OP.vmResize(c.L, R.vm(c, A), A.size)));
def('vm list-sizes', 'List available sizes for VMs.', ['location|l!'], (c, A) => { c.warn.push("This command has been deprecated and will be removed in a future release. Use 'az vm list-skus' instead."); return Object.entries(AZ.SIZES).map(([k, s]) => ({ maxDataDiskCount: s.disks, memoryInMB: s.mem * 1024, name: k, numberOfCores: s.vcpu, osDiskSizeInMB: 1047552, resourceDiskSizeInMB: s.temp * 1024 })); }, { table: r => ({ MaxDataDiskCount: r.maxDataDiskCount, MemoryInMB: r.memoryInMB, Name: r.name, NumberOfCores: r.numberOfCores, OsDiskSizeInMB: r.osDiskSizeInMB, ResourceDiskSizeInMB: r.resourceDiskSizeInMB }) });
def('vm list-skus', 'Get details for compute-related resource SKUs.', ['location|l', 'size|s', 'zone?', 'resource-type|r'], (c, A) => { const loc = lc(A.location || 'francecentral'); const z = AZ.REGIONS[loc] ? AZ.REGIONS[loc].zones : 0; return Object.keys(AZ.SIZES).filter(k => !A.size || lc(k).includes(lc(A.size))).map(k => ({ family: `standard${AZ.SIZES[k].fam}Family`, locations: [loc], name: k, resourceType: 'virtualMachines', restrictions: k.startsWith('Standard_NC') ? [{ reasonCode: 'NotAvailableForSubscription', type: 'Location', values: [loc] }] : [], zones: z ? ['1', '2', '3'] : [] })); }, { table: r => ({ ResourceType: r.resourceType, Locations: r.locations.join(','), Name: r.name, Zones: r.zones.join(','), Restrictions: r.restrictions.length ? 'NotAvailableForSubscription, type: Location, locations: ' + r.locations[0] : 'None' }) });
def('vm list-ip-addresses', 'List IP addresses associated with a VM.', ['resource-group|g', 'name|n'], (c, A) => { const s = c.subObj(); return c.L.d.res.filter(r => r.type === 'Microsoft.Compute/virtualMachines' && r.sub === s.id && (!A['resource-group'] || eq(r.rg, A['resource-group'])) && (!A.name || eq(r.name, A.name))).map(r => { const nic = AZ.nicOfVm(c.L, r); const pip = nic.p.pip && AZ.byId(c.L, nic.p.pip); return { virtualMachine: { name: r.name, network: { privateIpAddresses: [nic.p.ip], publicIpAddresses: pip ? [{ id: pip.id, ipAddress: pip.p.ip, ipAllocationMethod: 'Static', name: pip.name, resourceGroup: pip.rg, zone: pip.p.zones.join(',') || null }] : [] }, resourceGroup: r.rg } }; }); }, { table: r => ({ VirtualMachine: r.virtualMachine.name, PublicIPAddresses: r.virtualMachine.network.publicIpAddresses.map(x => x.ipAddress).join(','), PrivateIPAddresses: r.virtualMachine.network.privateIpAddresses.join(',') }) });
def('vm identity assign', 'Enable managed service identity on a VM.', ['resource-group|g!', 'name|n!', 'identities+', 'role', 'scope'], (c, A) => { const vm = R.vm(c, A); const ids = A.identities || ['[system]']; const sys = ids.some(x => /^\[?system\]?$/i.test(x)); OP.vmIdentity(c.L, vm, sys, ids.filter(x => !/^\[?system\]?$/i.test(x))); if (A.role) { if (!A.scope) cerr('usage error: please specify both --role and --scope when assigning a role to the managed identity', 1); OP.raCreate(c.L, vm.p.identity.system, 'ServicePrincipal', A.role, A.scope); } return { systemAssignedIdentity: vm.p.identity.system || '', userAssignedIdentities: Object.fromEntries(vm.p.identity.user.map(u => [u, { clientId: AZ.byId(c.L, u).p.clientId, principalId: AZ.byId(c.L, u).p.principalId }])) }; });
def('vm identity show', 'Display VM\'s managed identity info.', ['resource-group|g!', 'name|n!'], (c, A) => ARM.res(c.L, R.vm(c, A)).identity);
def('vm identity remove', 'Remove managed service identities from a VM.', ['resource-group|g!', 'name|n!', 'identities+'], (c, A) => { OP.vmIdentityRemove(c.L, R.vm(c, A)); return null; });
def('vm extension set', 'Set extensions for a VM.', ['resource-group|g!', 'vm-name!', 'name|n!', 'publisher!', 'version', 'settings', 'protected-settings', 'no-auto-upgrade-minor-version?'], (c, A) => { const vm = R.vm(c, A, 'vm-name'); const e = OP.vmExtension(c.L, vm, A.name, A.publisher); return { autoUpgradeMinorVersion: true, enableAutomaticUpgrade: null, id: `${vm.id}/extensions/${A.name}`, location: vm.location, name: A.name, provisioningState: 'Succeeded', publisher: e.publisher, resourceGroup: vm.rg, type: 'Microsoft.Compute/virtualMachines/extensions', typeHandlerVersion: e.ver, typePropertiesType: A.name }; });
def('vm extension list', 'List the extensions attached to a VM.', ['resource-group|g!', 'vm-name!'], (c, A) => { const vm = R.vm(c, A, 'vm-name'); return vm.p.ext.map(e => ({ name: e, provisioningState: 'Succeeded', publisher: AZ.EXT[e].publisher, typeHandlerVersion: AZ.EXT[e].ver, location: vm.location })); }, { table: r => ({ Name: r.name, ProvisioningState: r.provisioningState, Publisher: r.publisher, Version: r.typeHandlerVersion, AutoUpgradeMinorVersion: true }) });
def('vm run-command invoke', 'Execute a specific run command on a vm.', ['resource-group|g!', 'name|n!', 'command-id!', 'scripts+', 'parameters+'], (c, A) => {
  const L = c.L; const vm = R.vm(c, A); if (vm.p.power !== 'running') throw new AZ.Err('OperationNotAllowed', `Operation 'RunCommand' is not allowed on VM '${vm.name}' since the VM is not running.`);
  if (!['RunShellScript', 'RunPowerShellScript'].includes(A['command-id'])) throw new AZ.Err('NotFound', `The entity was not found in this Azure location.`);
  if ((A['command-id'] === 'RunShellScript') !== (vm.p.os === 'Linux')) throw new AZ.Err('BadRequest', `Run command '${A['command-id']}' is not supported for OS type ${vm.p.os}.`);
  AZ.log(L.d, 'Microsoft.Compute/virtualMachines/runCommand/action', vm.id);
  const out = runInVm(L, vm, (A.scripts || []).join(' '));
  return { value: [{ code: 'ProvisioningState/succeeded', displayStatus: 'Provisioning succeeded', level: 'Info', message: `Enable succeeded: \n[stdout]\n${out.stdout}\n\n[stderr]\n${out.stderr}\n`, time: null }] };
}, { ex: "    Get a token from the VM managed identity.\n        az vm run-command invoke -g MyResourceGroup -n MyVm --command-id RunShellScript --scripts \"curl -s -H Metadata:true 'http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://vault.azure.net'\"" });
// ce que voit un script lancé dans la VM : IMDS, jeton d'identité managée, lecture d'un secret Key Vault
function runInVm(L, vm, script) {
  const ev = x => L.ev.push(Object.assign({ n: 'runcmd', vm: vm.name }, x));
  const miPid = clientId => clientId ? ((vm.p.identity.user.map(u => AZ.byId(L, u)).find(u => u && eq(u.p.clientId, clientId)) || { p: {} }).p.principalId) : (vm.p.identity.system || (vm.p.identity.user.length === 1 ? AZ.byId(L, vm.p.identity.user[0]).p.principalId : null));
  let token = null;
  if (/169\.254\.169\.254\/metadata\/identity/.test(script)) {
    if (!/metadata:\s*true/i.test(script)) { ev({ kind: 'token', ok: false }); return { stdout: '{"error":"bad_request","error_description":"Required metadata header not specified"}', stderr: '' }; }
    const res = decodeURIComponent((script.match(/resource=([^&'"\s)]+)/) || [])[1] || '');
    const pid = miPid((script.match(/client_id=([0-9a-f-]{36})/i) || [])[1]);
    if (!pid) { ev({ kind: 'token', ok: false }); return { stdout: '{"error":"invalid_request","error_description":"Identity not found"}', stderr: '' }; }
    ev({ kind: 'token', ok: true, resource: res, pid }); token = pid;
    if (!/vault\.azure\.net\/secrets/.test(script)) return { stdout: JSON.stringify({ access_token: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiIsIng1dCI6' + hex('tok' + pid, 24) + '…', client_id: guid('cid' + pid), expires_in: '86399', expires_on: '1797495600', ext_expires_in: '86399', not_before: '1797408900', resource: res, token_type: 'Bearer' }), stderr: '' };
  }
  const kvm = script.match(/https:\/\/([a-z0-9-]+)\.vault\.azure\.net\/secrets\/([A-Za-z0-9-]+)/i);
  if (kvm) {
    const kv = L.d.res.find(r => r.type === 'Microsoft.KeyVault/vaults' && eq(r.name, kvm[1])); if (!kv) return { stdout: '', stderr: `curl: (6) Could not resolve host: ${kvm[1]}.vault.azure.net` };
    const pid = token || (/Authorization:\s*Bearer/i.test(script) ? miPid(null) : null);
    if (!pid) { ev({ kind: 'secret', ok: false, kv: kv.name, why: 'unauthenticated' }); return { stdout: '{"error":{"code":"Unauthorized","message":"AKV10000: Request is missing a Bearer or PoP token."}}', stderr: '' }; }
    try { const s = OP.secretGet(L, kv, kvm[2], pid); ev({ kind: 'secret', ok: true, kv: kv.name, name: s.name, pid }); return { stdout: JSON.stringify({ value: s.value, id: `${kv.p.uri}secrets/${s.name}/${s.ver}`, attributes: { enabled: true, recoveryLevel: kv.p.purge ? 'Recoverable' : 'Recoverable+Purgeable', recoverableDays: kv.p.days } }), stderr: '' }; }
    catch (e) { if (!(e instanceof AZ.Err)) throw e; ev({ kind: 'secret', ok: false, kv: kv.name, why: e.inner || e.code }); return { stdout: JSON.stringify({ error: { code: 'Forbidden', message: e.message.split('\n')[0], innererror: { code: e.inner || 'Forbidden' } } }), stderr: '' }; }
  }
  const nic = AZ.nicOfVm(L, vm);
  if (/\bhostname\b/.test(script)) return { stdout: vm.name, stderr: '' };
  if (/\bip (a|addr)\b|ifconfig/.test(script)) return { stdout: `2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500\n    inet ${nic.p.ip}/24 metric 100 brd ${nic.p.ip.replace(/\d+$/, '255')} scope global eth0`, stderr: '' };
  if (/systemctl\s+is-active/.test(script)) return { stdout: 'active', stderr: '' };
  if (/uptime/.test(script)) return { stdout: ' 09:12:44 up 3 days,  2:01,  0 users,  load average: 0.08, 0.05, 0.01', stderr: '' };
  if (/os-release/.test(script)) return { stdout: 'PRETTY_NAME="Ubuntu 24.04.3 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"', stderr: '' };
  return { stdout: '', stderr: '' };
}
AZ.runInVm = runInVm;
def('identity create', 'Create Identities.', ['resource-group|g!', 'name|n!', 'location|l', 'tags+'], (c, A) => ARM.res(c.L, OP.identityCreate(c.L, c.subObj().id, A['resource-group'], A.name, A.location)));
def('identity show', 'Show an identity.', ['resource-group|g!', 'name|n!'], (c, A) => ARM.res(c.L, R.res(c, 'Microsoft.ManagedIdentity/userAssignedIdentities', A.name, A['resource-group'])));
def('identity list', 'List all identities.', ['resource-group|g'], (c, A) => c.L.d.res.filter(r => r.type === 'Microsoft.ManagedIdentity/userAssignedIdentities' && r.sub === c.subObj().id && (!A['resource-group'] || eq(r.rg, A['resource-group']))).map(r => ARM.res(c.L, r)), { table: r => ({ ClientId: r.clientId, Location: r.location, Name: r.name, PrincipalId: r.principalId, ResourceGroup: r.resourceGroup }) });
grp('ssh', 'SSH into resources (Azure VMs, Arc servers, etc) using AAD issued openssh certificates.');
def('ssh vm', 'SSH into Azure VMs or Arc Servers.', ['resource-group|g!', 'name|n!', 'ip', 'local-user'], (c, A) => {
  const L = c.L; const vm = R.vm(c, A); const nic = AZ.nicOfVm(L, vm);
  if (!vm.p.ext.includes('AADSSHLoginForLinux')) throw new AZ.Err('AADSSHLoginForLinuxNotInstalled', `The AADSSHLoginForLinux extension is not installed on ${vm.name}. Run 'az vm extension set --publisher Microsoft.Azure.ActiveDirectory --name AADSSHLoginForLinux -g ${vm.rg} --vm-name ${vm.name}'.`);
  if (!nic.p.pip) return { raw: `ssh: connect to host ${nic.p.ip} port 22: Connection timed out\n(La VM n'a pas d'IP publique : utilise « az network bastion ssh --name bas-hub-frc --resource-group rg-hub-network-frc --target-resource-id ${vm.id} --auth-type AAD --subscription sub-aurora-connectivity ».)`, status: 255 };
  if (!AZ.can(L, AZ.mePid(L), 'Microsoft.Compute/virtualMachines/login/action', vm.id, true)) return { raw: `${AZ.who(L)}@${nic.p.ip}: Permission denied (publickey).`, status: 255 };
  return { raw: `Welcome to Ubuntu 24.04.3 LTS (GNU/Linux 6.8.0-1041-azure x86_64)\n${AZ.who(L).split('@')[0]}@${vm.name}:~$ logout` };
});
def('network bastion ssh', 'SSH to a virtual machine using Tunneling from Azure Bastion.', ['resource-group|g!', 'name|n!', 'target-resource-id!', 'auth-type!', 'username', 'ssh-key'], (c, A) => {
  const L = c.L; const b = R.res(c, 'Microsoft.Network/bastionHosts', A.name, A['resource-group']); const vm = AZ.byId(L, A['target-resource-id']); if (!vm) throw new AZ.Err('ResourceNotFound', `Resource ${A['target-resource-id']} not found.`);
  if (b.p.sku === 'Basic' || b.p.sku === 'Developer') throw new AZ.Err('BastionSkuNotSupported', 'Native client support requires the Standard or Premium SKU of Azure Bastion.');
  const nic = AZ.nicOfVm(L, vm); const f = AZ.flow(L, vm, { dir: 'Inbound', proto: 'Tcp', srcIp: '10.40.1.4', srcPort: 50000, dstIp: nic.p.ip, dstPort: 22 });
  const ko = why => { L.ev.push({ n: 'bastion_ssh', vm: vm.name, ok: false, why }); };
  if (f.access !== 'Allow') { ko('nsg'); return { raw: `kex_exchange_identification: Connection closed by remote host\n(le flux Bastion → ${vm.name}:22 est refusé par ${f.rule} du NSG ${f.nsg || ''})`, status: 255 }; }
  if (lc(A['auth-type']) === 'aad') { if (!vm.p.ext.includes('AADSSHLoginForLinux')) { ko('ext'); return { raw: `${AZ.who(L)}@${vm.name}: Permission denied (publickey).\n(extension AADSSHLoginForLinux absente)`, status: 255 }; } if (!AZ.can(L, AZ.mePid(L), 'Microsoft.Compute/virtualMachines/login/action', vm.id, true)) { ko('rbac'); return { raw: `${AZ.who(L)}@${vm.name}: Permission denied (publickey).\n(aucun rôle de connexion VM pour ton compte)`, status: 255 }; } }
  L.ev.push({ n: 'bastion_ssh', vm: vm.name, ok: true, auth: lc(A['auth-type']) });
  return { raw: `Welcome to Ubuntu 24.04.3 LTS (GNU/Linux 6.8.0-1041-azure x86_64)\n${(A.username || AZ.who(L).split('@')[0])}@${vm.name}:~$ logout\nConnection closed.` };
});

// ----------------------------------------------------------------- Key Vault
grp('keyvault', 'Manage KeyVault keys, secrets, and certificates.'); grp('keyvault secret', 'Manage secrets.');
def('keyvault create', 'Create a Vault or HSM.', ['name|n!', 'resource-group|g!', 'location|l', 'enable-rbac-authorization~', 'enable-purge-protection~', 'retention-days', 'public-network-access', 'sku', 'tags+'], (c, A) => ARM.res(c.L, OP.kvCreate(c.L, c.subObj().id, A['resource-group'], A.name, { location: A.location, rbac: A['enable-rbac-authorization'] !== false, purge: !!A['enable-purge-protection'], days: A['retention-days'], publicAccess: A['public-network-access'], tags: R.tags(A.tags) })));
def('keyvault list', 'List Vaults and/or HSMs.', ['resource-group|g', 'resource-type'], (c, A) => c.L.d.res.filter(r => r.type === 'Microsoft.KeyVault/vaults' && r.sub === c.subObj().id && (!A['resource-group'] || eq(r.rg, A['resource-group']))).map(r => ({ id: r.id, location: r.location, name: r.name, resourceGroup: r.rg, tags: r.tags, type: r.type })), { table: r => ({ Location: r.location, Name: r.name, ResourceGroup: r.resourceGroup }) });
def('keyvault show', 'Show details of a Vault or HSM.', ['name|n!', 'resource-group|g'], (c, A) => ARM.res(c.L, R.kv(c, A.name)));
def('keyvault update', 'Update the properties of a Vault.', ['name|n!', 'resource-group|g', 'enable-rbac-authorization~', 'enable-purge-protection~', 'retention-days', 'public-network-access', 'default-action', 'bypass'], (c, A) => { const kv = R.kv(c, A.name); const o = {}; if (A['enable-purge-protection'] != null) o.purge = A['enable-purge-protection']; if (A['enable-rbac-authorization'] != null) o.rbac = A['enable-rbac-authorization']; if (A['public-network-access']) o.publicAccess = A['public-network-access']; if (A['retention-days'] != null) o.days = A['retention-days']; const wasRbac = kv.p.rbac; OP.kvUpdate(c.L, kv, o); if (!wasRbac && kv.p.rbac && kv.p.policies.length) c.warn.push(`Le coffre ${kv.name} utilise désormais le modèle RBAC : ses ${kv.p.policies.length} stratégie(s) d'accès sont ignorées. Attribue des rôles « Key Vault * » aux identités qui doivent lire ou écrire les secrets.`); return ARM.res(c.L, kv); });
def('keyvault delete', 'Delete a Vault or HSM.', ['name|n!', 'resource-group|g'], (c, A) => { OP.kvDelete(c.L, R.kv(c, A.name)); c.warn.push('If you have soft-delete protection enabled on this key vault, you will not be able to reuse this key vault name until the key vault has been purged from the soft deleted state. Please see the following documentation for additional guidance.\nhttps://docs.microsoft.com/azure/key-vault/general/soft-delete-overview'); return null; });
def('keyvault list-deleted', 'Get information about the deleted Vaults or HSMs in a subscription.', [], c => (c.L.d.kvDeleted || []).map(k => ({ id: k.id, name: k.name, properties: { deletionDate: AZ.iso(k.t), location: k.location, purgeProtectionEnabled: k.purgeProtected || null, scheduledPurgeDate: AZ.iso(k.t + k.days * 1440), vaultId: k.id }, type: 'Microsoft.KeyVault/deletedVaults' })));
def('keyvault purge', 'Permanently delete the specified Vault or HSM.', ['name|n!', 'location|l'], (c, A) => { const k = (c.L.d.kvDeleted || []).find(x => eq(x.name, A.name)); if (!k) throw new AZ.Err('ResourceNotFound', `The Resource 'Microsoft.KeyVault/locations/deletedVaults/${A.name}' was not found.`); if (k.purgeProtected) throw new AZ.Err('MethodNotAllowed', `Operation 'DeletedVaultPurge' is not allowed. The vault ${A.name} has purge protection enabled and can only be purged after its scheduled purge date.`); c.L.d.kvDeleted = c.L.d.kvDeleted.filter(x => x !== k); return null; });
const secretOut = (kv, s, full) => Object.assign({ attributes: { created: AZ.iso(s.t || 0), enabled: s.enabled, expires: null, notBefore: null, recoverableDays: kv.p.days, recoveryLevel: kv.p.purge ? 'Recoverable' : 'Recoverable+Purgeable', updated: AZ.iso(s.t || 0) }, contentType: null, id: `${kv.p.uri}secrets/${s.name}${full ? '/' + s.ver : ''}`, kid: null, managed: null, name: s.name, tags: {} }, full ? { value: s.value } : {});
def('keyvault secret set', 'Create a secret (if one doesn\'t exist) or update a secret in a KeyVault.', ['vault-name!', 'name|n!', 'value', 'file|f', 'description', 'content-type'], (c, A) => { const kv = R.kv(c, A['vault-name']); let v = A.value; if (v == null && A.file) { v = c.L.shell.files[path(A.file)]; if (v == null) cerr(`[Errno 2] No such file or directory: '${A.file}'`, 1); } if (v == null) cerr('usage error: --value VALUE | --file PATH'); return secretOut(kv, OP.secretSet(c.L, kv, A.name, v), true); });
def('keyvault secret show', 'Get a specified secret from a given key vault.', ['vault-name!', 'name|n!', 'version'], (c, A) => { const kv = R.kv(c, A['vault-name']); return secretOut(kv, OP.secretGet(c.L, kv, A.name), true); });
def('keyvault secret list', 'List secrets in a specified key vault.', ['vault-name!', 'include-managed?'], (c, A) => { const kv = R.kv(c, A['vault-name']); return OP.secretList(c.L, kv).map(s => secretOut(kv, s, false)); }, { table: r => ({ Name: r.name, Id: r.id, Enabled: r.attributes.enabled }) });

// ----------------------------------------------------------------- Azure Policy
grp('policy', 'Manage resource policies.'); grp('policy definition', 'Manage resource policy definitions.'); grp('policy assignment', 'Manage resource policy assignments.'); grp('policy state', 'Manage policy compliance states.');
def('policy definition list', 'Retrieve policy definitions.', ['management-group', 'name|n'], (c, A) => { c.L.ev.push({ n: 'policy_defs' }); return AZ.POLICIES.filter(d => !A.name || eq(d.id, A.name) || eq(d.name, A.name)).map(ARM.pdef); }, { table: r => ({ Name: r.name, DisplayName: r.displayName, PolicyType: r.policyType, Mode: r.mode }) });
def('policy definition show', 'Retrieve a policy definition.', ['name|n!', 'management-group'], (c, A) => { const d = AZ.polDef(A.name); if (!d) throw new AZ.Err('PolicyDefinitionNotFound', `The policy definition '${A.name}' could not be found.`); return ARM.pdef(d); });
const paScope = (c, A) => { if (A.scope) return A.scope.replace(/\/$/, ''); if (A['resource-group']) { const s = c.subObj(); return AZ.rgIdOf(s.id, AZ.needRg(c.L, s.id, A['resource-group']).name); } return `/subscriptions/${c.subObj().id}`; };
const unwrap = params => Object.fromEntries(Object.entries(params || {}).map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) && 'value' in v ? v.value : v]));
def('policy assignment create', 'Create a policy assignment.', ['name|n', 'display-name', 'scope', 'resource-group|g', 'policy', 'policy-set-definition|d', 'params|p', 'enforcement-mode|e', 'mi-system-assigned?', 'location|l', 'not-scopes+', 'description'], (c, A) => {
  if (!A.policy) cerr(A['policy-set-definition'] ? 'Les initiatives (policy-set) ne sont pas fournies dans ce laboratoire : assigne une définition avec --policy.' : 'usage error: --policy NAME_OR_ID | --policy-set-definition NAME_OR_ID');
  if (A['enforcement-mode'] && !['Default', 'DoNotEnforce'].includes(A['enforcement-mode'])) cerr(`argument --enforcement-mode/-e: invalid choice: '${A['enforcement-mode']}' (choose from 'Default', 'DoNotEnforce')`);
  if (A['mi-system-assigned'] && !A.location) cerr('usage error: --location is required when assigning a managed identity to a policy assignment.');
  const pa = OP.paCreate(c.L, { name: A.name || hex('pa' + c.L.d.clock, 24), display: A['display-name'], scope: paScope(c, A), def: A.policy, params: A.params ? unwrap(R.json(c, A.params)) : {}, enforcement: A['enforcement-mode'], identity: !!A['mi-system-assigned'], location: A.location, notScopes: A['not-scopes'], message: A.description });
  return ARM.pa(c.L, pa);
}, { ex: "    Restrict the locations allowed under a management group.\n        az policy assignment create -n allowed-locations --scope /providers/Microsoft.Management/managementGroups/MyMg --policy e56962a6-4747-49cd-b67b-bf8b01975c4c --params '{\"listOfAllowedLocations\":{\"value\":[\"francecentral\",\"francesouth\"]}}'" });
def('policy assignment list', 'List policy assignments.', ['scope', 'resource-group|g', 'disable-scope-strict-match?'], (c, A) => { const sc = paScope(c, A); c.L.ev.push({ n: 'pa_list' }); return c.L.d.pas.filter(p => A['disable-scope-strict-match'] ? AZ.scopeCovers(c.L, p.scope, sc) || AZ.scopeCovers(c.L, sc, p.scope) : AZ.scopeCovers(c.L, p.scope, sc)).map(p => ARM.pa(c.L, p)); }, { table: r => ({ Name: r.name, DisplayName: r.displayName, EnforcementMode: r.enforcementMode, Scope: r.scope }) });
def('policy assignment show', 'Show a policy assignment.', ['name|n!', 'scope', 'resource-group|g'], (c, A) => { const sc = paScope(c, A); const p = c.L.d.pas.find(x => eq(x.name, A.name) && eq(x.scope, sc)); if (!p) throw new AZ.Err('PolicyAssignmentNotFound', `The policy assignment '${A.name}' is not found.`); return ARM.pa(c.L, p); });
def('policy assignment delete', 'Delete a policy assignment.', ['name|n!', 'scope', 'resource-group|g'], (c, A) => { const sc = paScope(c, A); const p = c.L.d.pas.find(x => eq(x.name, A.name) && eq(x.scope, sc)); if (!p) throw new AZ.Err('PolicyAssignmentNotFound', `The policy assignment '${A.name}' is not found.`); OP.paDelete(c.L, p); return null; });
const stateScope = (c, A) => A['management-group'] ? AZ.mgId(A['management-group']) : A['resource-group'] ? AZ.rgIdOf(c.subObj().id, A['resource-group']) : `/subscriptions/${c.subObj().id}`;
function states(c, A) {
  const L = c.L; const sc = stateScope(c, A); if (A['management-group'] && !AZ.mgOf(L, A['management-group'])) throw new AZ.Err('NotFound', `Management group '${A['management-group']}' not found.`);
  if (!A['management-group'] && L.d.providers[c.subObj().id]['Microsoft.PolicyInsights'] !== 'Registered') throw new AZ.Err('MissingSubscriptionRegistration', "The subscription is not registered to use namespace 'Microsoft.PolicyInsights'. See https://aka.ms/rps-not-found for how to register subscriptions.");
  const out = [];
  for (const pa of L.d.pas) { if (A['policy-assignment'] && !eq(pa.name, A['policy-assignment'])) continue; for (const r of AZ.compliance(L, pa)) if (AZ.scopeCovers(L, sc, r.id)) out.push({ pa, r }); }
  return out;
}
def('policy state list', 'List policy compliance states.', ['management-group|m', 'resource-group|g', 'policy-assignment|a', 'filter', 'top'], (c, A) => {
  let l = states(c, A); if (A.filter) { const m = A.filter.match(/complianceState\s+eq\s+'(\w+)'/i); if (m) l = l.filter(x => (x.r.ok ? 'compliant' : 'noncompliant') === lc(m[1])); }
  c.L.ev.push({ n: 'policy_state', scope: stateScope(c, A), non: l.filter(x => !x.r.ok).length });
  return l.slice(0, A.top ? +A.top : 1000).map(({ pa, r }) => { const p = AZ.parseId(r.id) || {}; return { complianceState: r.ok ? 'Compliant' : 'NonCompliant', isCompliant: r.ok, policyAssignmentId: AZ.paId(pa), policyAssignmentName: pa.name, policyDefinitionAction: AZ.effectOf(pa), policyDefinitionId: `/providers/Microsoft.Authorization/policyDefinitions/${pa.def}`, policyDefinitionName: pa.def, resourceGroup: p.rg, resourceId: r.id, resourceLocation: (AZ.byId(c.L, r.id) || AZ.rgOf(c.L, p.sub, p.rg) || {}).location, resourceType: r.type, subscriptionId: p.sub, timestamp: AZ.iso(c.L.d.clock) }; });
}, { table: r => ({ Resource: r.resourceId.split('/').pop(), ResourceType: r.resourceType.split('/').pop(), ComplianceState: r.complianceState, PolicyAssignmentName: r.policyAssignmentName, Effect: r.policyDefinitionAction }) });
def('policy state summarize', 'Summarize policy compliance states.', ['management-group|m', 'resource-group|g', 'policy-assignment|a'], (c, A) => {
  const l = states(c, A); const byPa = {}; for (const x of l) { const k = x.pa.name; byPa[k] = byPa[k] || { pa: x.pa, non: 0, tot: 0 }; byPa[k].tot++; if (!x.r.ok) byPa[k].non++; }
  c.L.ev.push({ n: 'policy_summary', scope: stateScope(c, A), non: l.filter(x => !x.r.ok).length });
  return { policyAssignments: Object.values(byPa).map(x => ({ policyAssignmentId: AZ.paId(x.pa), results: { nonCompliantPolicies: x.non ? 1 : 0, nonCompliantResources: x.non, resourceDetails: [{ complianceState: 'compliant', count: x.tot - x.non }, { complianceState: 'noncompliant', count: x.non }] } })), results: { nonCompliantPolicies: Object.values(byPa).filter(x => x.non).length, nonCompliantResources: new Set(l.filter(x => !x.r.ok).map(x => x.r.id)).size, resourceDetails: [{ complianceState: 'compliant', count: l.filter(x => x.r.ok).length }, { complianceState: 'noncompliant', count: l.filter(x => !x.r.ok).length }] } };
});
def('policy state trigger-scan', 'Trigger a policy compliance evaluation for a scope.', ['resource-group|g'], (c, A) => { c.L.ev.push({ n: 'policy_scan' }); return { raw: A['no-wait'] ? '' : '(simulé : évaluation terminée ; en production, compte plusieurs minutes, et jusqu\'à 30 min après une nouvelle attribution)' }; });

// ----------------------------------------------------------------- journal d'activité
grp('monitor', 'Manage the Azure Monitor Service.'); grp('monitor activity-log', 'Manage activity logs.');
const parseOffset = s => { const m = String(s || '6h').match(/^(\d+)([dhm])$/); if (!m) cerr("usage error: --offset must be a number followed by 'd', 'h' or 'm' (for example 7d, 12h)"); return +m[1] * { d: 1440, h: 60, m: 1 }[m[2]]; };
def('monitor activity-log list', 'List and query activity log events.', ['resource-group|g', 'caller', 'offset', 'start-time', 'end-time', 'status', 'max-events', 'resource-id', 'namespace', 'correlation-id'], (c, A) => {
  const L = c.L; const s = c.subObj(); const from = A['start-time'] ? -1e9 : L.d.clock - parseOffset(A.offset || '6h');
  let l = L.d.act.filter(a => a.t >= from && (a.sub === s.id || (!a.sub && !A['resource-group'])) && (!A['resource-group'] || eq(a.rg, A['resource-group'])) && (!A.caller || eq(a.caller, A.caller)) && (!A.status || eq(a.status, A.status)) && (!A['resource-id'] || lc(a.rid).startsWith(lc(A['resource-id']))) && (!A.namespace || lc(a.op).startsWith(lc(A.namespace))));
  l = l.slice().sort((a, b) => b.t - a.t).slice(0, A['max-events'] ? +A['max-events'] : 50);
  L.ev.push({ n: 'activity', rg: A['resource-group'] || null, caller: A.caller || null, count: l.length, offset: A.offset || '6h' });
  return l.map(a => ARM.act(L, a));
}, { table: r => ({ EventTimestamp: r.eventTimestamp.slice(0, 19), Caller: r.caller, Operation: r.operationName.value.replace(/^Microsoft\./, ''), Status: r.status.value, ResourceGroup: r.resourceGroupName || '' }) });

// ===================================================================== PowerShell 7 + modules Az
class PsErr extends Error { constructor(cat, msg) { super(msg); this.cat = cat; } }
function psSplit(s, sep) { const out = []; let cur = '', q = null, d = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { cur += c; if (c === q) q = null; continue; } if (c === "'" || c === '"') { q = c; cur += c; continue; } if ('({['.includes(c)) d++; if (')}]'.includes(c)) d--; if (c === sep && !d) { out.push(cur); cur = ''; continue; } cur += c; } if (q) throw new PsErr('ParserError', `ParserError: The string is missing the terminator: ${q}.`); out.push(cur); return out; }
const psVars = L => L.shell.ps || (L.shell.ps = {});
function psGet(o, k) { if (o == null) return null; if (Array.isArray(o)) { if (/^(count|length)$/i.test(k)) return o.length; const r = o.map(x => psGet(x, k)).filter(x => x != null); return r.length === 1 ? r[0] : r; } if (typeof o !== 'object') return /^length$/i.test(k) ? String(o).length : null; const key = Object.keys(o).find(x => eq(x, k)); return key ? o[key] : null; }
function psToken(S, str) {
  const L = S.L; const s = String(str).trim();
  if (s === '') return null;
  if (/^\$true$/i.test(s)) return true; if (/^\$false$/i.test(s)) return false; if (/^\$null$/i.test(s)) return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return +s;
  if (/^'(?:[^']|'')*'$/.test(s)) return s.slice(1, -1).replace(/''/g, "'");
  if (/^"[^"]*"$/.test(s)) return psInterp(S, s.slice(1, -1));
  if (/^@\{[\s\S]*\}$/.test(s)) { const o = {}; for (const part of psSplit(s.slice(2, -1), ';')) { if (!part.trim()) continue; const i = part.indexOf('='); if (i < 0) throw new PsErr('ParserError', "ParserError: Missing '=' operator after key in hash literal."); o[part.slice(0, i).trim().replace(/^['"]|['"]$/g, '')] = psToken(S, part.slice(i + 1)); } return o; }
  if (/^@\([\s\S]*\)$/.test(s)) { const inner = s.slice(2, -1).trim(); if (!inner) return []; return psSplit(inner, ',').map(x => psToken(S, x)); }
  if (psSplit(s, ',').length > 1) return psSplit(s, ',').map(x => psToken(S, x));
  const m = s.match(/^(\$[A-Za-z_]\w*|\(([\s\S]*)\))((?:\.[A-Za-z_]\w*(?:\(\))?)*)$/);
  if (m) { let v; if (m[2] != null) { const r = psPipeline(S, m[2]); v = r.length === 1 ? r[0] : r; } else { const n = m[1].slice(1); if (n === '_') v = S._cur; else { const vs = psVars(L); const k = Object.keys(vs).find(x => eq(x, n)); if (!k) return null; v = vs[k]; } } for (const p of (m[3].match(/\.[A-Za-z_]\w*(\(\))?/g) || [])) { const nm = p.replace(/^\.|\(\)$/g, ''); v = /^ToString$/i.test(nm) ? String(v) : psGet(v, nm); } return v; }
  return s;
}
function psInterp(S, s) { return s.replace(/\$\(([^)]*)\)/g, (m, e) => psPipeline(S, e).map(fmtScalar).join(' ')).replace(/\$[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*/g, m => fmtScalar(psToken(S, m))).replace(/`n/g, '\n').replace(/`t/g, '\t'); }
const fmtScalar = v => v == null ? '' : typeof v === 'object' ? (Array.isArray(v) ? v.map(fmtScalar).join(' ') : v.__t ? (v.Name || v.DisplayName || v.__t) : 'System.Collections.Hashtable') : String(v);
function psArgs(S, s) {
  const toks = []; let cur = '', q = null, d = 0;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { cur += c; if (c === q) q = null; continue; } if (c === "'" || c === '"') { q = c; cur += c; continue; } if ('({['.includes(c)) d++; if (')}]'.includes(c)) d--; if (/\s/.test(c) && !d) { if (cur) toks.push(cur); cur = ''; continue; } cur += c; } if (cur) toks.push(cur);
  const P = {}, pos = [];
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k]; const m = t.match(/^-([A-Za-z]\w*)(?::(.*))?$/);
    if (m) { if (m[2] != null) P[lc(m[1])] = psToken(S, m[2]); else if (k + 1 < toks.length && !/^-[A-Za-z]/.test(toks[k + 1])) P[lc(m[1])] = psToken(S, toks[++k]); else P[lc(m[1])] = true; }
    else pos.push(/^\{/.test(t) ? t : psToken(S, t));
  }
  return { P, pos };
}
const ALIAS = { where: 'Where-Object', '?': 'Where-Object', select: 'Select-Object', ft: 'Format-Table', fl: 'Format-List', foreach: 'ForEach-Object', '%': 'ForEach-Object', sort: 'Sort-Object', measure: 'Measure-Object', echo: 'Write-Output', cls: 'Clear-Host', clear: 'Clear-Host', gcm: 'Get-Command', help: 'Get-Help', ls: 'Get-ChildItem', dir: 'Get-ChildItem', cat: 'Get-Content', gc: 'Get-Content' };
const CMDLET_KEY = n => Object.keys(CMDLETS).find(k => eq(k, n));
function psPipeline(S, text) {
  const segs = psSplit(text, '|').map(x => x.trim()).filter(Boolean); let data = [];
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i]; const m = seg.match(/^([A-Za-z?%][\w-]*)(\s+[\s\S]*)?$/);
    if (m && /^[A-Za-z?%]/.test(seg)) {
      const name = CMDLET_KEY(m[1]) || ALIAS[lc(m[1])]; if (!name) throw new PsErr('CommandNotFoundException', `${m[1]}: The term '${m[1]}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`);
      const { P, pos } = psArgs(S, (m[2] || '').trim());
      S._cmd = name; const r = CMDLETS[name](S, P, pos, i > 0 ? data : null); data = r == null ? [] : Array.isArray(r) && !r.__clear ? r : [r];
    } else { if (i > 0) throw new PsErr('ParserError', 'ParserError: Expressions are only allowed as the first element of a pipeline.'); const v = psToken(S, seg); data = v == null ? [] : Array.isArray(v) ? v : [v]; }
  }
  return data;
}
function psRun(S, line) {
  const L = S.L; const outs = [];
  try {
    for (const st of psSplit(line, ';')) {
      const t = st.trim(); S._cmd = null; if (!t || t.startsWith('#')) continue;
      if (/^exit$/i.test(t)) { L.shell.pwsh = false; continue; }
      const asg = t.match(/^\$([A-Za-z_]\w*)\s*=\s*([\s\S]+)$/);
      if (asg) { const r = psPipeline(S, asg[2]); psVars(L)[asg[1]] = r.length === 1 ? r[0] : r; continue; }
      const r = psPipeline(S, t); if (r.length === 1 && r[0] && r[0].__clear) return { clear: true }; const txt = psFormat(r); if (txt) outs.push(txt);
    }
    return { out: outs.join('\n') };
  } catch (e) {
    let msg;
    if (e instanceof PsErr) msg = (e.cat === 'CommandNotFoundException' || e.cat === 'ParserError') ? e.message : `${S._cmd || 'pwsh'}: ${e.message}`;
    else if (e instanceof AZ.Err) msg = `${S._cmd || 'pwsh'}: ${e.message.split('\nTarget')[0]}\nErrorCode: ${e.code}`;
    else msg = `${S._cmd || 'pwsh'}: ${e.message}`;
    return { out: outs.join('\n'), err: msg };
  }
}
const VIEWS = { PSAzureSubscription: ['Name', 'Id', 'TenantId', 'State'], PSAzureContext: ['Name', 'Account', 'SubscriptionName', 'Environment', 'TenantId'], PSVirtualMachine: ['ResourceGroupName', 'Name', 'Location', 'VmSize', 'OsType', 'NIC', 'ProvisioningState', 'Zone'], PSVirtualMachineListStatus: ['ResourceGroupName', 'Name', 'PowerState'], PSSecurityRule: ['Name', 'Priority', 'Direction', 'Access', 'Protocol', 'SourceAddressPrefix', 'DestinationPortRange'], MicrosoftGraphGroup: ['DisplayName', 'Id', 'SecurityEnabled'], MicrosoftGraphUser: ['DisplayName', 'Id', 'UserPrincipalName', 'UserType'], PSKeyVaultSecretIdentityItem: ['VaultName', 'Name', 'Enabled', 'Updated'], PsPolicyState: ['ResourceId', 'ComplianceState', 'PolicyAssignmentName'], PsActivityLog: ['EventTimestamp', 'Caller', 'OperationName', 'Status', 'ResourceGroupName'], PSLocation: ['Location', 'DisplayName'], PSManagementGroupInfo: ['Name', 'DisplayName', 'Type'], PSIPFlowVerifyResult: ['Access', 'RuleName'], CommandInfo: ['CommandType', 'Name', 'Version', 'Source'], PSModuleInfo: ['ModuleType', 'Version', 'Name'] };
function psFormat(arr, mode, props) {
  if (!arr.length) return '';
  if (arr.every(x => x == null || typeof x !== 'object')) return arr.map(x => x == null ? '' : typeof x === 'boolean' ? (x ? 'True' : 'False') : String(x)).join('\n');
  if (arr[0] && arr[0].__fmt != null) return arr.map(x => x.__fmt).join('\n');
  const view = VIEWS[arr[0].__t];
  const keys = props || (mode !== 'list' && view ? view : Object.keys(arr[0]).filter(k => !k.startsWith('__')));
  const asList = mode === 'list' || (!mode && !view && !props && keys.length > 4);
  if (asList) { const w = Math.max(...keys.map(k => k.length)); return arr.map(o => '\n' + keys.map(k => `${k.padEnd(w)} : ${psCell(psGet(o, k), w)}`).join('\n')).join('\n') + '\n'; }
  const cells = arr.map(o => keys.map(k => psCell(psGet(o, k))));
  const w = keys.map((k, i) => Math.min(60, Math.max(k.length, ...cells.map(r => r[i].length))));
  return '\n' + [keys.map((k, i) => k.padEnd(w[i])).join(' ').trimEnd(), keys.map((k, i) => '-'.repeat(k.length).padEnd(w[i])).join(' ').trimEnd()].concat(cells.map(r => r.map((x, i) => (x.length > w[i] ? x.slice(0, w[i] - 1) + '…' : x).padEnd(w[i])).join(' ').trimEnd())).join('\n') + '\n';
}
function psCell(v, w) {
  if (v == null) return ''; if (Array.isArray(v)) return '{' + v.map(x => typeof x === 'object' && x ? (x.Name || x.__t || '…') : String(x)).join(', ') + '}';
  if (typeof v === 'object') { if (v.__t) return v.Name || v.__t; const ks = Object.keys(v); if (!ks.length) return ''; if (w != null) { const kw = Math.max(4, ...ks.map(k => k.length)); const pad = ' '.repeat(w + 3); return '\n' + pad + 'Name'.padEnd(kw) + '  Value\n' + pad + '='.repeat(kw) + '  =====\n' + ks.map(k => pad + k.padEnd(kw) + '  ' + fmtScalar(v[k])).join('\n'); } return '{[' + ks.map(k => `${k}, ${fmtScalar(v[k])}`).join('], [') + ']}'; }
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  return String(v);
}
const PO = {
  sub: (L, s) => ({ __t: 'PSAzureSubscription', Name: s.name, Id: s.id, TenantId: AZ.TENANT.id, State: s.state, SubscriptionId: s.id }),
  ctx: L => { const s = AZ.curSub(L); return { __t: 'PSAzureContext', Name: s ? `${s.name} (${s.id}) - ${AZ.TENANT.id} - ${AZ.who(L)}` : '', Account: AZ.who(L), SubscriptionName: s ? s.name : '', Environment: 'AzureCloud', TenantId: AZ.TENANT.id, Subscription: s ? PO.sub(L, s) : null, Tenant: { Id: AZ.TENANT.id, Name: 'Aurora' } }; },
  rg: (L, g) => ({ __t: 'PSResourceGroup', ResourceGroupName: g.name, Location: g.location, ProvisioningState: 'Succeeded', Tags: Object.assign({}, g.tags), ResourceId: AZ.rgIdOf(g.sub, g.name) }),
  mg: (L, m) => { const par = m.parent ? L.d.mgs.find(x => x.name === m.parent) : null; return { __t: 'PSManagementGroup', Id: AZ.mgId(m.name), Type: 'Microsoft.Management/managementGroups', Name: m.name, TenantId: AZ.TENANT.id, DisplayName: m.display, UpdatedTime: AZ.iso(m.t || 0).slice(0, 19).replace('T', ' '), UpdatedBy: m.by, ParentId: par ? AZ.mgId(par.name) : null, ParentName: par ? par.name : null, ParentDisplayName: par ? par.display : null }; },
  ra: (L, a) => { const d = AZ.roleOf(L, a.role) || {}; const p = AZ.principal(L, a.pid); return { __t: 'PSRoleAssignment', RoleAssignmentName: a.id, RoleAssignmentId: `${a.scope}/providers/Microsoft.Authorization/roleAssignments/${a.id}`, Scope: a.scope, DisplayName: p.display, SignInName: p.type === 'User' ? p.name : null, RoleDefinitionName: d.roleName, RoleDefinitionId: d.id, ObjectId: a.pid, ObjectType: p.type, CanDelegate: false, Description: a.desc || null, ConditionVersion: null, Condition: null, __ra: a.id }; },
  role: (L, d) => ({ __t: 'PSRoleDefinition', Name: d.roleName, Id: d.id, IsCustom: d.roleType === 'CustomRole', Description: d.description, Actions: d.actions, NotActions: d.notActions, DataActions: d.dataActions, NotDataActions: d.notDataActions, AssignableScopes: d.scopes }),
  user: u => ({ __t: 'MicrosoftGraphUser', DisplayName: u.name, Id: u.id, Mail: u.mail, UserPrincipalName: u.upn, UserType: u.type }),
  group: g => ({ __t: 'MicrosoftGraphGroup', DisplayName: g.name, Id: g.id, Description: g.desc, SecurityEnabled: true }),
  vnet: (L, v) => ({ __t: 'PSVirtualNetwork', Name: v.name, ResourceGroupName: v.rg, Location: v.location, Id: v.id, AddressSpace: { AddressPrefixes: v.p.prefixes }, Subnets: v.p.subnets.map(s => ({ __t: 'PSSubnet', Name: s.name, AddressPrefix: [s.prefix], NetworkSecurityGroup: s.nsg ? { Id: s.nsg } : null })), VirtualNetworkPeerings: v.p.peerings.map(pe => ({ __t: 'PSVirtualNetworkPeering', Name: pe.name, PeeringState: AZ.peeringState(L, v, pe), AllowForwardedTraffic: pe.fwd })) }),
  rule: r => ({ __t: 'PSSecurityRule', Name: r.name, Protocol: r.protocol, SourcePortRange: AZ.listOf(r.srcPort), DestinationPortRange: AZ.listOf(r.dstPort), SourceAddressPrefix: AZ.listOf(r.src), DestinationAddressPrefix: AZ.listOf(r.dst), Access: r.access, Priority: r.priority, Direction: r.direction, Description: r.desc || null }),
  nsg: (L, n) => ({ __t: 'PSNetworkSecurityGroup', Name: n.name, ResourceGroupName: n.rg, Location: n.location, Id: n.id, SecurityRules: n.p.rules.slice().sort((a, b) => a.priority - b.priority).map(PO.rule), DefaultSecurityRules: AZ.DEFAULT_RULES.map(PO.rule), __draft: JSON.parse(JSON.stringify(n.p.rules)) }),
  vm: (L, r, status) => { const o = { __t: status ? 'PSVirtualMachineListStatus' : 'PSVirtualMachine', ResourceGroupName: r.rg, Name: r.name, Location: r.location, VmSize: r.p.size, OsType: r.p.os, NIC: (r.p.nic || '').split('/').pop(), ProvisioningState: 'Succeeded', Zone: r.p.zone || '', Id: r.id, Identity: r.p.identity.system ? { PrincipalId: r.p.identity.system, Type: 'SystemAssigned' } : null }; if (status) o.PowerState = 'VM ' + r.p.power; return o; },
  kv: (L, k) => ({ __t: 'PSKeyVault', VaultName: k.name, ResourceGroupName: k.rg, Location: k.location, ResourceId: k.id, VaultUri: k.p.uri, EnableRbacAuthorization: k.p.rbac, EnableSoftDelete: true, SoftDeleteRetentionInDays: k.p.days, EnablePurgeProtection: k.p.purge || null, PublicNetworkAccess: k.p.publicAccess }),
  lock: (L, k) => { const a = ARM.lock(L, k); return { __t: 'PSResourceLock', Name: k.name, ResourceId: a.id, ResourceType: 'Microsoft.Authorization/locks', ResourceGroupName: a.resourceGroup, Properties: { level: k.level, notes: k.notes }, LockId: a.id }; },
  pa: (L, pa) => ({ __t: 'PsPolicyAssignment', Name: pa.name, DisplayName: pa.display, Scope: pa.scope, PolicyDefinitionId: `/providers/Microsoft.Authorization/policyDefinitions/${pa.def}`, EnforcementMode: pa.enforcement, Id: AZ.paId(pa), Parameter: pa.params }),
  pdef: d => ({ __t: 'PsPolicyDefinition', Name: d.id, DisplayName: d.name, PolicyType: 'BuiltIn', Mode: d.mode, Id: `/providers/Microsoft.Authorization/policyDefinitions/${d.id}`, Metadata: { category: d.cat }, Description: d.desc }),
};
const need = (P, k) => { if (P[lc(k)] == null) throw new PsErr('ParameterBindingException', `Cannot process command because of one or more missing mandatory parameters: ${k}.`); return P[lc(k)]; };
const psLogin = S => { if (!S.L.d.login) throw new PsErr('AzPSInvalidOperation', 'Run Connect-AzAccount to login.'); };
const psSub = S => AZ.needSub(S.L);
const psRg = (S, n) => { const g = AZ.rgOf(S.L, psSub(S).id, n); if (!g) throw new PsErr('ResourceGroupNotFound', 'Provided resource group does not exist.'); return g; };
const psResOf = (S, type, rg, n) => { const r = AZ.resOf(S.L, type, psSub(S).id, rg, n); if (!r) throw new PsErr('ResourceNotFound', `The Resource '${type}/${n}' under resource group '${rg}' was not found.`); return r; };
const psPrincipal = (S, P) => { const L = S.L; if (P.objectid) { const p = AZ.principal(L, P.objectid); if (p.type === 'Unknown') throw new PsErr('PrincipalNotFound', `Principal ${P.objectid} does not exist in the directory ${AZ.TENANT.id}.`); return p.id; } if (P.signinname) { const u = AZ.userOf(L, P.signinname); if (!u) throw new PsErr('PrincipalNotFound', `User '${P.signinname}' was not found.`); return u.id; } return null; };
const psScope = (S, P) => P.scope ? String(P.scope) : P.resourcegroupname ? AZ.rgIdOf(psSub(S).id, psRg(S, P.resourcegroupname).name) : `/subscriptions/${psSub(S).id}`;
function psCond(S, e) {
  e = e.trim(); const ors = e.split(/\s+-or\s+/i); if (ors.length > 1) return ors.some(x => psCond(S, x));
  const ands = e.split(/\s+-and\s+/i); if (ands.length > 1) return ands.every(x => psCond(S, x));
  const neg = e.match(/^-not\s+(.*)$/i); if (neg) return !psCond(S, neg[1]);
  const m = e.match(/^(.+?)\s+-(eq|ne|like|notlike|match|notmatch|gt|ge|lt|le|contains|notcontains|in)\s+(.+)$/i);
  if (!m) { const v = psToken(S, e); return !!v && !(Array.isArray(v) && !v.length); }
  const a = psToken(S, m[1]), b = psToken(S, m[3]); const A0 = a == null ? '' : a;
  const like = (x, p) => new RegExp('^' + String(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(String(x));
  switch (lc(m[2])) { case 'eq': return Array.isArray(A0) ? A0.some(x => eq(x, b)) : typeof A0 === 'boolean' || typeof b === 'boolean' ? A0 === b : eq(A0, b); case 'ne': return !eq(A0, b); case 'like': return like(A0, b); case 'notlike': return !like(A0, b); case 'match': return new RegExp(b, 'i').test(String(A0)); case 'notmatch': return !new RegExp(b, 'i').test(String(A0)); case 'gt': return A0 > b; case 'ge': return A0 >= b; case 'lt': return A0 < b; case 'le': return A0 <= b; case 'contains': return [].concat(A0).some(x => eq(x, b)); case 'notcontains': return ![].concat(A0).some(x => eq(x, b)); case 'in': return [].concat(b).some(x => eq(x, A0)); }
  return false;
}
const ruleFrom = P => AZ.rule(need(P, 'Name'), +need(P, 'Priority'), capW(need(P, 'Direction')), capW(need(P, 'Access')), capW(need(P, 'Protocol')), [].concat(need(P, 'SourceAddressPrefix')).join(','), [].concat(need(P, 'SourcePortRange')).join(','), [].concat(need(P, 'DestinationAddressPrefix')).join(','), [].concat(need(P, 'DestinationPortRange')).join(','), P.description);
const nsgIn = (P, input) => { const nsg = P.networksecuritygroup || (input && input[0]); if (!nsg || nsg.__t !== 'PSNetworkSecurityGroup') throw new PsErr('ParameterBindingException', 'Cannot process command because of one or more missing mandatory parameters: NetworkSecurityGroup.'); return nsg; };
const kvByName = (S, n) => { const k = S.L.d.res.find(r => r.type === 'Microsoft.KeyVault/vaults' && eq(r.name, n)); if (!k) throw new PsErr('ResourceNotFound', `Vault '${n}' not found.`); return k; };
const lockScopePs = (S, P) => P.resourcegroupname ? AZ.rgIdOf(psSub(S).id, psRg(S, P.resourcegroupname).name) : `/subscriptions/${psSub(S).id}`;
const CMDLETS = {
  'Connect-AzAccount': (S, P) => { if (P.identity) throw new PsErr('AuthenticationFailed', 'ManagedIdentityCredential authentication unavailable. No Managed Identity endpoint found.'); OP.login(S.L); const s = AZ.curSub(S.L); return { __fmt: `${P.usedeviceauthentication ? `WARNING: To sign in, use a web browser to open the page https://microsoft.com/devicelogin and enter the code ${hex('pdc' + S.L.d.clock, 9).toUpperCase()} to authenticate.\n` : ''}(simulé : authentification Entra ID et MFA validées)\n\n[Tenant and subscription selection]\n\nNo     Subscription name        Subscription ID                       Tenant name\n----   -----------------------  ------------------------------------  -----------\n${S.L.d.subs.map((x, i) => `[${i + 1}]${x.id === s.id ? ' *' : '  '}  ${x.name.padEnd(23)}  ${x.id}  Aurora`).join('\n')}\n\nSubscription name        Tenant\n-----------------        ------\n${s.name.padEnd(23)}  Aurora\n` }; },
  'Disconnect-AzAccount': S => { OP.logout(S.L); return null; },
  'Get-AzContext': S => S.L.d.login ? PO.ctx(S.L) : null,
  'Set-AzContext': (S, P, pos) => { psLogin(S); const ref = P.subscription || P.subscriptionid || P.subscriptionname || pos[0]; if (!ref) throw new PsErr('ParameterBindingException', 'Cannot process command because of one or more missing mandatory parameters: Subscription.'); OP.setSub(S.L, typeof ref === 'object' ? ref.Id : ref); return PO.ctx(S.L); },
  'Get-AzSubscription': (S, P) => { psLogin(S); let l = S.L.d.subs; if (P.subscriptionname) l = l.filter(s => eq(s.name, P.subscriptionname)); if (P.subscriptionid) l = l.filter(s => eq(s.id, P.subscriptionid)); if ((P.subscriptionname || P.subscriptionid) && !l.length) throw new PsErr('CloudException', `Unable to find subscription with id/name '${P.subscriptionname || P.subscriptionid}'.`); return l.map(s => PO.sub(S.L, s)); },
  'Get-AzLocation': () => Object.entries(AZ.REGIONS).map(([k, r]) => ({ __t: 'PSLocation', Location: k, DisplayName: r.name })),
  'Get-AzManagementGroup': (S, P, pos) => { psLogin(S); const n = P.groupid || P.groupname || pos[0]; if (n) { const m = AZ.mgOf(S.L, n); if (!m) throw new PsErr('ManagementGroupNotFound', `'${n}' not found`); const o = PO.mg(S.L, m); if (P.expand) o.Children = S.L.d.mgs.filter(x => x.parent === m.name).map(x => ({ __t: 'PSManagementGroupChildInfo', Type: 'Microsoft.Management/managementGroups', Id: AZ.mgId(x.name), Name: x.name, DisplayName: x.display })).concat(S.L.d.subs.filter(s => s.mg === m.name).map(s => ({ __t: 'PSManagementGroupChildInfo', Type: '/subscriptions', Id: `/subscriptions/${s.id}`, Name: s.id, DisplayName: s.name }))); S.L.ev.push({ n: 'mg_show', name: m.name }); return o; } S.L.ev.push({ n: 'mg_list' }); return S.L.d.mgs.map(m => ({ __t: 'PSManagementGroupInfo', Id: AZ.mgId(m.name), Type: 'Microsoft.Management/managementGroups', Name: m.name, TenantId: AZ.TENANT.id, DisplayName: m.display })); },
  'New-AzManagementGroup': (S, P, pos) => { psLogin(S); const n = P.groupid || P.groupname || pos[0]; if (!n) throw new PsErr('ParameterBindingException', 'Cannot process command because of one or more missing mandatory parameters: GroupId.'); const par = P.parentid || (P.parentobject && P.parentobject.Id) || null; return PO.mg(S.L, OP.mgCreate(S.L, n, P.displayname, par ? String(par).split('/').pop() : null)); },
  'Update-AzManagementGroup': (S, P) => { psLogin(S); const n = P.groupid || P.groupname; const m = AZ.mgOf(S.L, n); if (!m) throw new PsErr('ManagementGroupNotFound', `'${n}' not found`); return PO.mg(S.L, OP.mgCreate(S.L, m.name, P.displayname, P.parentid ? String(P.parentid).split('/').pop() : m.parent)); },
  'Remove-AzManagementGroup': (S, P, pos) => { psLogin(S); OP.mgDelete(S.L, P.groupid || P.groupname || pos[0]); return null; },
  'New-AzManagementGroupSubscription': (S, P) => { psLogin(S); const g = P.groupid || P.groupname; if (!g) throw new PsErr('ParameterBindingException', 'Cannot process command because of one or more missing mandatory parameters: GroupId.'); const sid = need(P, 'SubscriptionId'); OP.mgMoveSub(S.L, g, typeof sid === 'object' ? sid.Id : sid); return null; },
  'Remove-AzManagementGroupSubscription': (S, P) => { psLogin(S); const root = S.L.d.mgs.find(m => !m.parent); OP.mgMoveSub(S.L, root.name, need(P, 'SubscriptionId')); return null; },
  'Get-AzResourceGroup': (S, P, pos) => { psLogin(S); const n = P.name || P.resourcegroupname || pos[0]; let l = S.L.d.rgs.filter(g => g.sub === psSub(S).id); if (n) { l = l.filter(g => new RegExp('^' + String(n).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i').test(g.name)); if (!l.length) throw new PsErr('ResourceGroupNotFound', 'Provided resource group does not exist.'); } if (P.location) l = l.filter(g => eq(g.location, P.location)); if (P.tag) l = l.filter(g => Object.entries(P.tag).every(([k, v]) => g.tags[k] === v)); S.L.ev.push({ n: 'group_list' }); return l.map(g => PO.rg(S.L, g)); },
  'New-AzResourceGroup': (S, P) => { psLogin(S); return PO.rg(S.L, OP.rgCreate(S.L, psSub(S).id, need(P, 'Name'), need(P, 'Location'), P.tag || {})); },
  'Set-AzResourceGroup': (S, P) => { psLogin(S); return PO.rg(S.L, OP.rgTags(S.L, psSub(S).id, need(P, 'Name'), P.tag || {}, 'replace')); },
  'Remove-AzResourceGroup': (S, P) => { psLogin(S); if (!P.force) throw new PsErr('PromptRequired', 'Confirmation requise : ajoute -Force (ce terminal n\'accepte pas de saisie interactive).'); OP.rgDelete(S.L, psSub(S).id, need(P, 'Name')); return true; },
  'Get-AzResource': (S, P) => { psLogin(S); return S.L.d.res.filter(r => r.sub === psSub(S).id && (!P.resourcegroupname || eq(r.rg, P.resourcegroupname)) && (!P.resourcetype || eq(r.type, P.resourcetype)) && (!P.name || eq(r.name, P.name))).map(r => ({ __t: 'PSResource', Name: r.name, ResourceGroupName: r.rg, ResourceType: r.type, Location: r.location, ResourceId: r.id })); },
  'Get-AzTag': (S, P) => { psLogin(S); const id = need(P, 'ResourceId'); const p = AZ.parseId(id); const t = p && p.kind === 'rg' ? (AZ.rgOf(S.L, p.sub, p.rg) || {}).tags : (AZ.byId(S.L, id) || {}).tags; return { __t: 'PSTagResource', Id: id + '/providers/Microsoft.Resources/tags/default', Name: 'default', Type: 'Microsoft.Resources/tags', Properties: t || {} }; },
  'Update-AzTag': (S, P) => { psLogin(S); const id = need(P, 'ResourceId'); const op = lc(need(P, 'Operation')); const p = AZ.parseId(id); if (p && p.kind === 'rg') OP.rgTags(S.L, p.sub, p.rg, need(P, 'Tag'), op); else { const r = AZ.byId(S.L, id); if (!r) throw new PsErr('ResourceNotFound', `Resource '${id}' not found.`); OP.resTags(S.L, r, need(P, 'Tag'), op); } return CMDLETS['Get-AzTag'](S, { resourceid: id }); },
  'Get-AzRoleAssignment': (S, P) => { psLogin(S); const L = S.L; let l = L.d.ras.slice(); const pid = psPrincipal(S, P); if (pid) { const ids = P.expandprincipalgroups ? AZ.principalsOf(L, pid) : [pid]; l = l.filter(a => ids.some(i => eq(i, a.pid))); } if (P.roledefinitionname) l = l.filter(a => eq((AZ.roleOf(L, a.role) || {}).roleName, P.roledefinitionname)); if (P.scope || P.resourcegroupname) { const sc = psScope(S, P); l = l.filter(a => AZ.scopeCovers(L, a.scope, sc)); } else if (!pid) { const sc = `/subscriptions/${psSub(S).id}`; l = l.filter(a => AZ.scopeCovers(L, a.scope, sc) || AZ.scopeCovers(L, sc, a.scope)); } L.ev.push({ n: 'ra_list', assignee: pid, all: false, scope: P.scope || null }); return l.map(a => PO.ra(L, a)); },
  'New-AzRoleAssignment': (S, P) => { psLogin(S); const pid = psPrincipal(S, P); if (!pid) throw new PsErr('ParameterBindingException', 'Parameter set cannot be resolved using the specified named parameters. Use -ObjectId or -SignInName.'); return PO.ra(S.L, OP.raCreate(S.L, pid, P.objecttype || null, need(P, 'RoleDefinitionName'), psScope(S, P), P.description)); },
  'Remove-AzRoleAssignment': (S, P, pos, input) => { psLogin(S); const L = S.L; let l; if (input && input.length) l = input.map(o => L.d.ras.find(a => a.id === o.__ra)).filter(Boolean); else { const pid = psPrincipal(S, P); const d = P.roledefinitionname ? AZ.roleOf(L, P.roledefinitionname) : null; const sc = psScope(S, P); l = L.d.ras.filter(a => (!pid || eq(a.pid, pid)) && (!d || a.role === d.id) && eq(a.scope, sc)); } if (!l.length) throw new PsErr('RoleAssignmentNotFound', 'The provided information does not map to a role assignment.'); for (const a of l) OP.raDelete(L, a); return null; },
  'Get-AzRoleDefinition': (S, P, pos) => { const n = P.name || pos[0]; let l = P.custom ? S.L.d.defs.slice() : AZ.ROLES.concat(S.L.d.defs); if (n) { l = l.filter(d => eq(d.roleName, n)); if (!l.length) return null; } S.L.ev.push({ n: 'role_list', name: n || null }); return l.map(d => PO.role(S.L, d)); },
  'New-AzRoleDefinition': (S, P) => { psLogin(S); let spec; if (P.inputfile) { const t = S.L.shell.files[path(P.inputfile)]; if (t == null) throw new PsErr('FileNotFound', `Cannot find path '${path(P.inputfile)}' because it does not exist.`); try { spec = JSON.parse(t); } catch (e) { throw new PsErr('InvalidJson', e.message); } } else if (P.role) { const r = P.role; spec = { Name: r.Name, Description: r.Description, Actions: r.Actions, NotActions: r.NotActions, DataActions: r.DataActions, AssignableScopes: r.AssignableScopes }; } else throw new PsErr('ParameterBindingException', 'Cannot process command because of one or more missing mandatory parameters: InputFile.'); return PO.role(S.L, OP.roleCreate(S.L, spec)); },
  'Get-AzADUser': (S, P) => { psLogin(S); const L = S.L; if (P.signedin) return PO.user(AZ.userOf(L, AZ.who(L))); let l = L.d.users; if (P.userprincipalname) l = l.filter(u => eq(u.upn, P.userprincipalname)); if (P.displayname) l = l.filter(u => lc(u.name).startsWith(lc(P.displayname))); if (P.objectid) l = l.filter(u => eq(u.id, P.objectid)); if (P.mail) l = l.filter(u => eq(u.mail, P.mail)); if (P.filter) { const m = String(P.filter).match(/userType eq '(\w+)'/i); if (m) l = l.filter(u => eq(u.type, m[1])); } return l.map(PO.user); },
  'Get-AzADGroup': (S, P) => { psLogin(S); let l = S.L.d.groups; if (P.displayname) l = l.filter(g => eq(g.name, P.displayname) || (String(P.displayname).endsWith('*') && lc(g.name).startsWith(lc(String(P.displayname).slice(0, -1))))); if (P.objectid) l = l.filter(g => eq(g.id, P.objectid)); return l.map(PO.group); },
  'Get-AzADGroupMember': (S, P) => { psLogin(S); const g = AZ.groupOf(S.L, P.groupdisplayname || P.groupobjectid); if (!g) throw new PsErr('ResourceNotFound', 'Group not found.'); return g.members.map(m => PO.user(S.L.d.users.find(u => u.id === m))); },
  'Get-AzVirtualNetwork': (S, P) => { psLogin(S); return AZ.vnets(S.L).filter(v => v.sub === psSub(S).id && (!P.name || eq(v.name, P.name)) && (!P.resourcegroupname || eq(v.rg, P.resourcegroupname))).map(v => PO.vnet(S.L, v)); },
  'Get-AzNetworkSecurityGroup': (S, P) => { psLogin(S); const l = S.L.d.res.filter(r => r.type === 'Microsoft.Network/networkSecurityGroups' && r.sub === psSub(S).id && (!P.name || eq(r.name, P.name)) && (!P.resourcegroupname || eq(r.rg, P.resourcegroupname))); if (P.name && !l.length) throw new PsErr('ResourceNotFound', `The Resource 'Microsoft.Network/networkSecurityGroups/${P.name}' under resource group '${P.resourcegroupname}' was not found.`); return l.map(r => PO.nsg(S.L, r)); },
  'Add-AzNetworkSecurityRuleConfig': (S, P, pos, input) => { const nsg = nsgIn(P, input); const r = ruleFrom(P); AZ.validRule(r); if (nsg.__draft.some(x => eq(x.name, r.name))) throw new PsErr('ArgumentException', 'Rule with the specified name already exists'); nsg.__draft.push(r); nsg.SecurityRules = nsg.__draft.slice().sort((a, b) => a.priority - b.priority).map(PO.rule); return nsg; },
  'Remove-AzNetworkSecurityRuleConfig': (S, P, pos, input) => { const nsg = nsgIn(P, input); nsg.__draft = nsg.__draft.filter(x => !eq(x.name, need(P, 'Name'))); nsg.SecurityRules = nsg.__draft.map(PO.rule); return nsg; },
  'Set-AzNetworkSecurityGroup': (S, P, pos, input) => { psLogin(S); const o = nsgIn(P, input); const n = AZ.byId(S.L, o.Id); if (!n) throw new PsErr('ResourceNotFound', 'Network security group not found.'); AZ.guardLock(S.L, n.id, 'write'); for (const r of o.__draft) AZ.validRule(r); const before = n.p.rules.map(r => r.name); for (const nm of before) if (!o.__draft.some(r => eq(r.name, nm))) OP.ruleDelete(S.L, n, nm); for (const r of o.__draft) OP.ruleSet(S.L, n, Object.assign({}, r)); return PO.nsg(S.L, n); },
  'Test-AzNetworkWatcherIPFlow': (S, P) => { psLogin(S); const L = S.L; const vid = need(P, 'TargetVirtualMachineId'); const vm = AZ.byId(L, typeof vid === 'object' ? vid.Id : vid); if (!vm) throw new PsErr('ResourceNotFound', 'Target virtual machine not found.'); const nic = AZ.nicOfVm(L, vm); const dir = capW(need(P, 'Direction')); const proto = capW(need(P, 'Protocol')); const f = dir === 'Inbound' ? { dir, proto, srcIp: need(P, 'RemoteIPAddress'), srcPort: +need(P, 'RemotePort'), dstIp: P.localipaddress || nic.p.ip, dstPort: +need(P, 'LocalPort') } : { dir, proto, srcIp: P.localipaddress || nic.p.ip, srcPort: +need(P, 'LocalPort'), dstIp: need(P, 'RemoteIPAddress'), dstPort: +need(P, 'RemotePort') }; const r = AZ.flow(L, vm, f); L.ev.push({ n: 'ipflow', vm: vm.name, dir, remote: P.remoteipaddress, port: dir === 'Inbound' ? f.dstPort : f.dstPort, access: r.access }); return { __t: 'PSIPFlowVerifyResult', Access: r.access, RuleName: r.rule }; },
  'Get-AzVM': (S, P) => { psLogin(S); const l = S.L.d.res.filter(r => r.type === 'Microsoft.Compute/virtualMachines' && r.sub === psSub(S).id && (!P.resourcegroupname || eq(r.rg, P.resourcegroupname)) && (!P.name || eq(r.name, P.name))); if (P.name && !l.length) throw new PsErr('ResourceNotFound', `The Resource 'Microsoft.Compute/virtualMachines/${P.name}' under resource group '${P.resourcegroupname}' was not found.`); S.L.ev.push({ n: 'vm_list', details: !!P.status }); return l.map(r => PO.vm(S.L, r, !!P.status)); },
  'Start-AzVM': (S, P) => psPower(S, P, 'start'), 'Restart-AzVM': (S, P) => psPower(S, P, 'restart'),
  'Stop-AzVM': (S, P) => { if (!P.force) throw new PsErr('PromptRequired', 'Virtual machine stopping operation. This cmdlet will stop the specified virtual machine. Do you want to continue? (ajoute -Force : pas de saisie interactive ici)'); return psPower(S, P, P.stayprovisioned ? 'stop' : 'deallocate'); },
  'Remove-AzVM': (S, P) => { psLogin(S); if (!P.force) throw new PsErr('PromptRequired', 'Ajoute -Force.'); OP.vmDelete(S.L, psResOf(S, 'Microsoft.Compute/virtualMachines', need(P, 'ResourceGroupName'), need(P, 'Name'))); return { __t: 'PSComputeLongRunningOperation', OperationId: guid('op' + S.L.d.clock), Status: 'Succeeded', Error: null }; },
  'Update-AzVM': (S, P) => { psLogin(S); const vmo = need(P, 'VM'); const vm = AZ.byId(S.L, vmo.Id); if (!vm) throw new PsErr('ResourceNotFound', 'VM not found.'); if (P.identitytype && /SystemAssigned/i.test(P.identitytype)) OP.vmIdentity(S.L, vm, true, []); return { __t: 'PSAzureOperationResponse', RequestId: guid('rq' + S.L.d.clock), IsSuccessStatusCode: true, StatusCode: 'OK', ReasonPhrase: 'OK' }; },
  'Get-AzKeyVault': (S, P) => { psLogin(S); if (P.inremovedstate) return (S.L.d.kvDeleted || []).map(k => ({ __t: 'PSDeletedKeyVault', VaultName: k.name, Location: k.location, DeletionDate: AZ.iso(k.t), ScheduledPurgeDate: AZ.iso(k.t + k.days * 1440), EnablePurgeProtection: !!k.purgeProtected })); return S.L.d.res.filter(r => r.type === 'Microsoft.KeyVault/vaults' && r.sub === psSub(S).id && (!P.vaultname || eq(r.name, P.vaultname)) && (!P.resourcegroupname || eq(r.rg, P.resourcegroupname))).map(k => PO.kv(S.L, k)); },
  'Update-AzKeyVault': (S, P) => { psLogin(S); const k = kvByName(S, need(P, 'VaultName')); const o = {}; if (P.enablepurgeprotection) o.purge = true; if (P.enablerbacauthorization != null) o.rbac = !!P.enablerbacauthorization; if (P.publicnetworkaccess) o.publicAccess = P.publicnetworkaccess; OP.kvUpdate(S.L, k, o); return PO.kv(S.L, k); },
  'ConvertTo-SecureString': (S, P, pos) => { const v = P.string || pos[0]; if (!P.asplaintext) throw new PsErr('ArgumentException', 'Input string was not in a correct format (ajoute -AsPlainText -Force pour convertir du texte clair).'); return { __t: 'SecureString', Length: String(v).length, __v: String(v) }; },
  'Set-AzKeyVaultSecret': (S, P) => { psLogin(S); const k = kvByName(S, need(P, 'VaultName')); const sv = need(P, 'SecretValue'); if (!sv || sv.__t !== 'SecureString') throw new PsErr('ParameterBindingException', 'Cannot bind parameter \'SecretValue\'. Cannot convert the value of type "System.String" to type "System.Security.SecureString".'); const s = OP.secretSet(S.L, k, need(P, 'Name'), sv.__v); return { __t: 'PSKeyVaultSecret', VaultName: k.name, Name: s.name, Version: s.ver, Id: `${k.p.uri}secrets/${s.name}/${s.ver}`, Enabled: true, Updated: AZ.iso(s.t).slice(0, 19), SecretValue: 'System.Security.SecureString' }; },
  'Get-AzKeyVaultSecret': (S, P) => { psLogin(S); const k = kvByName(S, need(P, 'VaultName')); if (P.name) { const s = OP.secretGet(S.L, k, P.name); return P.asplaintext ? s.value : { __t: 'PSKeyVaultSecret', VaultName: k.name, Name: s.name, Version: s.ver, Enabled: true, Updated: AZ.iso(s.t).slice(0, 19), SecretValue: 'System.Security.SecureString' }; } return OP.secretList(S.L, k).map(s => ({ __t: 'PSKeyVaultSecretIdentityItem', VaultName: k.name, Name: s.name, Enabled: true, Updated: AZ.iso(s.t).slice(0, 19) })); },
  'Get-AzResourceLock': (S, P) => { psLogin(S); const sc = lockScopePs(S, P); S.L.ev.push({ n: 'lock_list' }); return S.L.d.locks.filter(k => AZ.scopeCovers(S.L, sc, k.scope) || AZ.scopeCovers(S.L, k.scope, sc)).map(k => PO.lock(S.L, k)); },
  'New-AzResourceLock': (S, P) => { psLogin(S); const lvl = need(P, 'LockLevel'); if (!P.force) throw new PsErr('PromptRequired', 'Are you sure you want to create the following lock? (ajoute -Force)'); return PO.lock(S.L, OP.lockCreate(S.L, lockScopePs(S, P), need(P, 'LockName'), lvl, P.locknotes)); },
  'Remove-AzResourceLock': (S, P) => { psLogin(S); if (!P.force) throw new PsErr('PromptRequired', 'Ajoute -Force.'); OP.lockDelete(S.L, lockScopePs(S, P), need(P, 'LockName')); return true; },
  'Get-AzPolicyDefinition': (S, P) => { const n = P.name || P.id; const l = AZ.POLICIES.filter(d => !n || eq(d.id, String(n).split('/').pop()) || eq(d.name, n)); if (n && !l.length) throw new PsErr('PolicyDefinitionNotFound', `The policy definition '${n}' could not be found.`); S.L.ev.push({ n: 'policy_defs' }); return n ? PO.pdef(l[0]) : l.map(PO.pdef); },
  'Get-AzPolicyAssignment': (S, P) => { psLogin(S); const sc = P.scope ? String(P.scope) : `/subscriptions/${psSub(S).id}`; S.L.ev.push({ n: 'pa_list' }); return S.L.d.pas.filter(p => AZ.scopeCovers(S.L, p.scope, sc) && (!P.name || eq(p.name, P.name))).map(p => PO.pa(S.L, p)); },
  'New-AzPolicyAssignment': (S, P) => { psLogin(S); const d = need(P, 'PolicyDefinition'); const params = P.policyparameterobject || (P.policyparameter ? JSON.parse(P.policyparameter) : {}); return PO.pa(S.L, OP.paCreate(S.L, { name: need(P, 'Name'), display: P.displayname, scope: need(P, 'Scope'), def: typeof d === 'object' ? d.Id : d, params: unwrap(params), enforcement: P.enforcementmode, identity: !!P.identitytype, location: P.location, notScopes: P.notscope ? [].concat(P.notscope) : [] })); },
  'Remove-AzPolicyAssignment': (S, P) => { psLogin(S); const p = S.L.d.pas.find(x => eq(x.name, need(P, 'Name')) && eq(x.scope, need(P, 'Scope'))); if (!p) throw new PsErr('PolicyAssignmentNotFound', `The policy assignment '${P.name}' is not found.`); OP.paDelete(S.L, p); return true; },
  'Get-AzPolicyState': (S, P) => { psLogin(S); const A = { 'management-group': P.managementgroupname, 'resource-group': P.resourcegroupname }; const c = { L: S.L, subObj: () => psSub(S) }; let l = states(c, A); if (P.filter) { const m = String(P.filter).match(/complianceState\s+eq\s+'(\w+)'/i); if (m) l = l.filter(x => (x.r.ok ? 'compliant' : 'noncompliant') === lc(m[1])); } S.L.ev.push({ n: 'policy_state', scope: stateScope(c, A), non: l.filter(x => !x.r.ok).length }); return l.map(({ pa, r }) => ({ __t: 'PsPolicyState', ResourceId: r.id, ComplianceState: r.ok ? 'Compliant' : 'NonCompliant', PolicyAssignmentName: pa.name, IsCompliant: r.ok, ResourceType: r.type })); },
  'Start-AzPolicyComplianceScan': S => { S.L.ev.push({ n: 'policy_scan' }); return null; },
  'Get-AzActivityLog': (S, P) => { psLogin(S); const L = S.L; const s = psSub(S); const l = L.d.act.filter(a => a.sub === s.id && (!P.resourcegroupname || eq(a.rg, P.resourcegroupname)) && (!P.caller || eq(a.caller, P.caller))).sort((a, b) => b.t - a.t).slice(0, P.maxrecord ? +P.maxrecord : 50); L.ev.push({ n: 'activity', rg: P.resourcegroupname || null, caller: P.caller || null, count: l.length }); return l.map(a => ({ __t: 'PsActivityLog', EventTimestamp: AZ.iso(a.t).slice(0, 19).replace('T', ' '), Caller: a.caller, OperationName: a.op, Status: a.status, ResourceGroupName: a.rg || '', ResourceId: a.rid })); },
  'Get-Date': () => ({ __fmt: 'mercredi 16 décembre 2026 09:00:00' }),
  'Get-Command': (S, P) => Object.keys(CMDLETS).filter(k => !P.module || /-Az/.test(k)).filter(k => !P.noun || new RegExp('^' + String(P.noun).replace(/\*/g, '.*') + '$', 'i').test(k.split('-')[1])).map(k => ({ __t: 'CommandInfo', CommandType: 'Cmdlet', Name: k, Version: /-Az/.test(k) ? '8.1.0' : '7.0.0.0', Source: /KeyVault/.test(k) ? 'Az.KeyVault' : /Network|IPFlow/.test(k) ? 'Az.Network' : /AzVM/.test(k) ? 'Az.Compute' : /PolicyState|ComplianceScan/.test(k) ? 'Az.PolicyInsights' : /Activity/.test(k) ? 'Az.Monitor' : /Context|Account|Subscription$/.test(k) ? 'Az.Accounts' : /-Az/.test(k) ? 'Az.Resources' : 'Microsoft.PowerShell.Utility' })),
  'Get-Help': (S, P, pos) => { const n = CMDLET_KEY(pos[0] || P.name || ''); if (!n) return { __fmt: 'Get-Help <cmdlet> : aide de la cmdlet (exemple : Get-Help New-AzRoleAssignment).\nListe des cmdlets Az : Get-Command -Module Az.*' }; return { __fmt: `\nNAME\n    ${n}\n\nSYNTAX\n    ${n} ${PSHELP[n] || '[<CommonParameters>]'}\n\nREMARKS\n    Get-Help ${n} -Online : documentation Microsoft Learn (hors ligne dans ce laboratoire).` }; },
  'Get-Module': () => ['Az.Accounts 5.3.0', 'Az.Resources 8.1.0', 'Az.Network 7.21.0', 'Az.Compute 10.4.0', 'Az.KeyVault 6.4.0', 'Az.PolicyInsights 1.7.2', 'Az.Monitor 6.0.3'].map(x => ({ __t: 'PSModuleInfo', ModuleType: 'Script', Version: x.split(' ')[1], Name: x.split(' ')[0] })),
  'Get-ChildItem': S => ({ __fmt: Object.keys(S.L.shell.files).map(rel).filter(f => !f.startsWith('.')).join('\n') }),
  'Get-Content': (S, P, pos) => { const f = P.path || pos[0]; const c = S.L.shell.files[path(f)]; if (c == null) throw new PsErr('ItemNotFound', `Cannot find path '${path(f)}' because it does not exist.`); return c.replace(/\n$/, '').split('\n'); },
  'Write-Output': (S, P, pos) => pos.length > 1 ? pos : pos[0], 'Write-Host': (S, P, pos) => ({ __fmt: pos.map(fmtScalar).join(' ') }),
  'Clear-Host': () => ({ __clear: true, __fmt: '' }),
  'Where-Object': (S, P, pos, input) => { const arr = input || []; if (pos[0] && /^\{/.test(String(pos[0]))) { const e = String(pos[0]).replace(/^\{|\}$/g, ''); return arr.filter(x => { S._cur = x; return psCond(S, e); }); } const prop = pos[0]; const op = ['eq', 'ne', 'like', 'notlike', 'match', 'contains'].find(o => P[o] != null); if (prop && op) return arr.filter(x => { S._cur = x; return psCond(S, `$_.${prop} -${op} '${P[op]}'`); }); return arr; },
  'Select-Object': (S, P, pos, input) => { let arr = (input || []).slice(); if (P.first != null) arr = arr.slice(0, +P.first); if (P.last != null) arr = arr.slice(-P.last); if (P.expandproperty) return arr.map(x => psGet(x, P.expandproperty)).flat(); const props = P.property || pos[0]; if (!props) return arr; const ks = [].concat(props).flatMap(x => String(x).split(',')).map(x => x.trim()); if (ks.length === 1 && ks[0] === '*') return arr; return arr.map(x => { const o = { __t: 'Selected.' + (x && x.__t) }; for (const k of ks) o[k] = psGet(x, k); return o; }); },
  'Sort-Object': (S, P, pos, input) => { const k = P.property || pos[0]; const arr = (input || []).slice().sort((a, b) => { const x = k ? psGet(a, k) : a, y = k ? psGet(b, k) : b; return x < y ? -1 : x > y ? 1 : 0; }); return P.descending ? arr.reverse() : arr; },
  'ForEach-Object': (S, P, pos, input) => { const b = String(pos[0] || P.process || '').replace(/^\{|\}$/g, '').trim(); return (input || []).map(x => { S._cur = x; return psToken(S, b); }); },
  'Measure-Object': (S, P, pos, input) => ({ __t: 'GenericMeasureInfo', Count: (input || []).length, Average: null, Sum: null, Maximum: null, Minimum: null, Property: null }),
  'Format-Table': (S, P, pos, input) => ({ __fmt: psFormat(input || [], 'table', (P.property || pos[0]) ? [].concat(P.property || pos[0]).flatMap(x => String(x).split(',')) : null) }),
  'Format-List': (S, P, pos, input) => ({ __fmt: psFormat(input || [], 'list', (P.property || pos[0]) && (P.property || pos[0]) !== '*' ? [].concat(P.property || pos[0]).flatMap(x => String(x).split(',')) : null) }),
  'ConvertTo-Json': (S, P, pos, input) => { const strip = o => o && typeof o === 'object' ? Array.isArray(o) ? o.map(strip) : Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('__')).map(([k, v]) => [k, strip(v)])) : o; const v = input && input.length === 1 ? input[0] : input; return { __fmt: JSON.stringify(strip(v), null, 2) }; },
};
const PSHELP = { 'New-AzRoleAssignment': '-ObjectId <String> -RoleDefinitionName <String> -Scope <String> [-ObjectType <String>] [-Description <String>]', 'Get-AzRoleAssignment': '[-ObjectId <String>] [-SignInName <String>] [-RoleDefinitionName <String>] [-Scope <String>] [-ResourceGroupName <String>] [-ExpandPrincipalGroups]', 'New-AzManagementGroup': '-GroupId <String> [-DisplayName <String>] [-ParentId <String>]', 'New-AzManagementGroupSubscription': '-GroupId <String> -SubscriptionId <Guid>', 'Add-AzNetworkSecurityRuleConfig': '-Name <String> -NetworkSecurityGroup <PSNetworkSecurityGroup> -Access <Allow|Deny> -Protocol <Tcp|Udp|Icmp|*> -Direction <Inbound|Outbound> -Priority <Int32> -SourceAddressPrefix <String[]> -SourcePortRange <String[]> -DestinationAddressPrefix <String[]> -DestinationPortRange <String[]>', 'New-AzPolicyAssignment': '-Name <String> -Scope <String> -PolicyDefinition <PsPolicyDefinition> [-PolicyParameterObject <Hashtable>] [-EnforcementMode <Default|DoNotEnforce>]', 'New-AzResourceLock': '-LockName <String> -LockLevel <CanNotDelete|ReadOnly> -ResourceGroupName <String> [-LockNotes <String>] [-Force]', 'Update-AzKeyVault': '-VaultName <String> -ResourceGroupName <String> [-EnablePurgeProtection] [-EnableRbacAuthorization <Boolean>] [-PublicNetworkAccess <String>]', 'Get-AzVM': '[-ResourceGroupName <String>] [-Name <String>] [-Status]', 'Stop-AzVM': '-ResourceGroupName <String> -Name <String> [-StayProvisioned] [-Force]', 'Set-AzContext': '-Subscription <String>' };
function psPower(S, P, verb) { psLogin(S); const vm = psResOf(S, 'Microsoft.Compute/virtualMachines', need(P, 'ResourceGroupName'), need(P, 'Name')); OP.vmPower(S.L, vm, verb); return { __t: 'PSComputeLongRunningOperation', OperationId: guid('op' + S.L.d.clock + verb), Status: 'Succeeded', StartTime: AZ.iso(S.L.d.clock).slice(0, 19).replace('T', ' '), EndTime: AZ.iso(S.L.d.clock + 1).slice(0, 19).replace('T', ' '), Error: null }; }

// ===================================================================== complétion (Tab)
const BASH_CMDS = Object.keys(BASH).concat(['az', 'pwsh']);
function common(arr) { if (!arr.length) return ''; let p = arr[0]; for (const x of arr) while (!x.startsWith(p)) p = p.slice(0, -1); return p; }
function complete(S, line) {
  const L = S.L;
  if (L.shell.pwsh) {
    const pm = line.match(/^(.*\s)(-[A-Za-z]*)$/);
    if (pm) { const cm = line.match(/([A-Z][a-z]+-[A-Za-z]+)/g); const cmd = cm && CMDLET_KEY(cm[cm.length - 1]); const opts = cmd && PSHELP[cmd] ? (PSHELP[cmd].match(/-[A-Za-z]+/g) || []) : ['-Name', '-ResourceGroupName', '-Scope', '-Force']; const c = [...new Set(opts)].filter(o => lc(o).startsWith(lc(pm[2]))); if (c.length === 1) return pm[1] + c[0] + ' '; if (c.length > 1) return pm[1] + common(c); return null; }
    const m = line.match(/^(.*?)([A-Za-z][\w-]*)$/);
    if (m) { const c = Object.keys(CMDLETS).filter(k => lc(k).startsWith(lc(m[2]))); if (c.length === 1) return m[1] + c[0] + ' '; if (c.length > 1) { const p = common(c.map(lc)); return m[1] + c[0].slice(0, p.length); } }
    return null;
  }
  const toks = line.split(/\s+/); const last = toks[toks.length - 1]; const before = toks.slice(0, -1); const pre = before.length ? before.join(' ') + ' ' : '';
  const pick = vals => { const c = [...new Set(vals)].filter(v => v.startsWith(last)); if (c.length === 1) return pre + c[0] + ' '; if (c.length > 1) return pre + common(c); return null; };
  if (toks.length === 1) return pick(BASH_CMDS);
  if (toks[0] !== 'az') return pick(Object.keys(L.shell.files).map(rel));
  const path0 = before.slice(1).filter(t => !t.startsWith('-')); let gp = path0.join(' '); while (gp && !GROUPS[gp] && !CMDS[gp]) gp = gp.split(' ').slice(0, -1).join(' ');
  const prevOpt = before[before.length - 1];
  if (last.startsWith('-')) { const cmd = CMDS[gp]; if (!cmd) return null; return pick(Object.keys(cmd.spec).map(k => '--' + k).concat(['--output', '--query', '--subscription', '--help'])); }
  if (prevOpt && /^-/.test(prevOpt)) {
    const k = prevOpt.replace(/^-+/, ''); const cs = AZ.curSub(L); let vals = [];
    if (/^(resource-group|g)$/.test(k)) vals = L.d.rgs.filter(g => !cs || g.sub === cs.id).map(g => g.name);
    else if (/^(subscription|s)$/.test(k)) vals = L.d.subs.map(s => s.name);
    else if (/^(location|l)$/.test(k)) vals = Object.keys(AZ.REGIONS);
    else if (k === 'image') vals = Object.keys(AZ.IMAGES); else if (k === 'size') vals = Object.keys(AZ.SIZES);
    else if (k === 'vnet-name') vals = AZ.vnets(L).map(v => v.name); else if (k === 'nsg-name') vals = L.d.res.filter(r => r.type === 'Microsoft.Network/networkSecurityGroups').map(r => r.name);
    else if (k === 'vault-name') vals = L.d.res.filter(r => r.type === 'Microsoft.KeyVault/vaults').map(r => r.name);
    else if (/^(output|o)$/.test(k)) vals = ['json', 'jsonc', 'none', 'table', 'tsv', 'yaml', 'yamlc'];
    else if (k === 'lock-type') vals = ['CanNotDelete', 'ReadOnly']; else if (k === 'direction') vals = ['Inbound', 'Outbound']; else if (k === 'access') vals = ['Allow', 'Deny']; else if (k === 'protocol') vals = ['Tcp', 'Udp', 'Icmp', '*'];
    else if (/^(name|n|vm|vm-name)$/.test(k)) vals = L.d.res.map(r => r.name).concat(L.d.mgs.map(m => m.name));
    return pick(vals);
  }
  const depth = gp ? gp.split(' ').length + 1 : 1; const prefix = gp ? gp + ' ' : '';
  return pick(Object.keys(GROUPS).concat(Object.keys(CMDS)).filter(k => k.startsWith(prefix) && k.split(' ').length === depth).map(k => k.split(' ').pop()));
}

// ===================================================================== adaptateur ENGINE
function mkSession(L, name) { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return { L, name, status: 0, noHelpKey: true, pending: null }; }
function exec(S, line) {
  const L = S.L; line = String(line == null ? '' : line);
  try {
    if (S.pending) {
      const p = S.pending; if (line.replace(/^\t+/, '').trim() === p.term) { S.pending = null; const body = p.lines.join('\n') + '\n'; return runHere(S, p.cmd, p.quoted ? body : expandVars(S, cmdSubst(S, body))); }
      p.lines.push(line); return { out: '' };
    }
    if (!line.trim()) return { out: '' };
    L.shell.history.push(line); if (L.shell.history.length > 300) L.shell.history.shift();
    L.rev = (L.rev || 0) + 1;
    if (L.shell.pwsh) { const r = psRun(S, line); return r.clear ? { clear: true } : { out: [r.out, r.err].filter(Boolean).join('\n') }; }
    if (/^\s*clear\s*$/.test(line)) return { clear: true };
    const hd = line.match(/<<(-?)\s*(['"]?)([A-Za-z_]\w*)\2/);
    if (hd) { S.pending = { term: hd[3], quoted: !!hd[2], cmd: line.replace(hd[0], '').trim(), lines: [] }; return { out: '' }; }
    const r = runLine(S, line);
    return { out: [r.out, r.err].filter(Boolean).join('\n') };
  } catch (e) { return { out: `bash: ${e && e.message || e}` }; }
}
function runHere(S, cmd, content) {
  const m = cmd.match(/^cat\s*(>>?)\s*(\S+)\s*$/) || cmd.match(/^tee\s+(-a\s+)?(\S+)/);
  if (m) { const f = path(m[2]); S.L.shell.files[f] = (/>>|-a/.test(m[1] || '') && S.L.shell.files[f] ? S.L.shell.files[f] : '') + content; return { out: cmd.startsWith('tee') ? content.replace(/\n$/, '') : '' }; }
  if (/^cat\s*$/.test(cmd)) return { out: content.replace(/\n$/, '') };
  const r = runCmd(S, words(S, cmd), content); return { out: [r.out, r.err].filter(Boolean).join('\n') };
}
const classify = t => {
  if (/^(ERROR:|bash: |az: |cat: |rm: |jq: |curl: |ssh: |kex_|Code: |Message: |Inner error)/.test(t) || /^[A-Z][a-z]+-[A-Za-z]+: /.test(t) || /Permission denied/.test(t)) return 'err';
  if (/^WARNING:/.test(t)) return 'chg';
  if (/^(Tenant:|Subscription:|\[Tenant and|\[Announcements\]|PowerShell 7|Welcome to)/.test(t)) return 'sys';
  if (/"access": "Allow"|"peeringState": "Connected"/.test(t)) return 'okk';
  if (/"access": "Deny"|"peeringState": "Initiated"/.test(t)) return 'err';
  return null;
};
G.ENGINE = {
  createLab: spec => AZ.createLab(spec),
  api: AZ.api,
  session: mkSession,
  prompt: S => S.pending ? '> ' : S.L.shell.pwsh ? `PS ${HOME}> ` : `${USER}@${HOST}:~$ `,
  exec,
  complete,
  help: () => HELP,
  classify,
  noHelpKey: true,
  tabInfo: L => { const s = AZ.curSub(L); return { ok: !!L.d.login, label: L.d.login ? (s ? s.name : 'connecté') : 'non connecté (az login)' }; },
  consoles: L => (AZ.consoles ? AZ.consoles(L) : []),
  snapshot: L => AZ.snapshot(L),
  restore: (spec, snap) => AZ.restore(spec, snap),
};
// rejoue un script (une commande par ligne) : utilisé par les mises en place des missions et les solve()
AZ.replay = (L, script) => { const S = mkSession(L, 'adm-ql01'); for (const l of String(script).split('\n')) exec(S, l); return S; };
AZ.cli = { exec, render, CMDS, GROUPS, CMDLETS, psRun, runLine };
})(typeof window !== 'undefined' ? window : globalThis);
