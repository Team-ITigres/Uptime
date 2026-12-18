/* Uptime · Ansible et CI/CD — deuxième partie du modèle : ansible-lint, yamllint, gitleaks, ansible-galaxy, git,
   projet GitLab (validation de .gitlab-ci.yml, rules, pipelines, exécution des tâches dans un runner, variables,
   environnements, approbations), monde initial et API des objectifs. S'appuie sur sim.js (G.CICD). */
(function (G) {
'use strict';
const CD = G.CICD;
const { FS, P, HOME, REPO, clone, pad, lpad, isObj, own, hash, yamlParse, YErr, yErrPsych, POS, KPOS, TASK_KW, BUILTIN, isVault, mkCtx, runPlaybook, runAdhoc, inventoryCli, kvParse, scalar, HOSTS, http, hostByAddr, loadInventory, hostVars, vaultDecrypt, newHost, aptInstall, nginxLoad, PGPW } = CD._;

// ===================================================================== ansible-lint (règles et profils réels)
const LINT_RULES = {
  'load-failure': ['min', 'core, unskippable'], 'syntax-check': ['min', 'core, unskippable'],
  'yaml': ['basic', 'formatting, yaml'], 'name': ['basic', 'idiom'], 'no-free-form': ['basic', 'syntax, risk'], 'command-instead-of-module': ['basic', 'command-shell, idiom'], 'literal-compare': ['basic', 'idiom'], 'jinja': ['basic', 'formatting'], 'partial-become': ['basic', 'unpredictability'], 'key-order': ['basic', 'formatting'],
  'name[casing]': ['moderate', 'idiom'], 'risky-octal': ['safety', 'formatting'], 'risky-file-permissions': ['safety', 'unpredictability'], 'package-latest': ['safety', 'idempotency'], 'risky-shell-pipe': ['safety', 'command-shell'],
  'no-changed-when': ['shared', 'command-shell, idempotency'], 'no-handler': ['shared', 'idiom'], 'ignore-errors': ['shared', 'unpredictability'], 'fqcn': ['production', 'formatting'],
};
const PROFILES = ['min', 'basic', 'moderate', 'safety', 'shared', 'production'];
const ruleMeta = id => LINT_RULES[id] || LINT_RULES[id.replace(/\[.*$/, '')] || ['basic', 'idiom'];
const CMD_MOD = { systemctl: 'systemd', service: 'service', 'apt-get': 'apt', apt: 'apt', yum: 'yum', dnf: 'dnf', git: 'git', curl: 'get_url', wget: 'get_url', chown: 'file', chmod: 'file', mkdir: 'file', rm: 'file', ln: 'file', useradd: 'user', unzip: 'unarchive', tar: 'unarchive' };
function lintFiles(fs, root) { return FS.walk(fs, root).filter(k => fs[k].t === 'f' && /\.ya?ml$/.test(k) && !/\/(\.git|\.ansible|ansible_collections|\.cache)\//.test(k)); }
function ansibleLint(ctx, root, targets) {
  const fs = ctx.fs; const all = lintFiles(fs, root); let files = all;
  if (targets && targets.length) { const set = new Set(); for (const t of targets) { const p = P.join(ctx.cwd, t); if (FS.isDir(fs, p)) lintFiles(fs, p).forEach(f => set.add(f)); else if (FS.isFile(fs, p)) set.add(p); } files = [...set]; const extra = []; for (const f of files) { const s = fs[f].c; for (const m of s.matchAll(/(?:^|\n)\s*-\s*(?:role:\s*)?([a-z_][\w]*)\s*$|roles:\s*\n((?:\s+-\s+.+\n?)+)/g)) { const names = (m[1] ? [m[1]] : (m[2] || '').split('\n').map(x => x.replace(/^\s*-\s*(role:\s*)?/, '').trim()).filter(Boolean)); for (const n of names) for (const rf of all) if (rf.startsWith(`${root}/roles/${n}/`)) extra.push(rf); } } extra.forEach(f => { if (!files.includes(f)) files.push(f); }); }
  const M = []; const add = (rule, file, line, col, msg, detail) => M.push({ rule, file: P.rel(root, file), line, col, msg, detail });
  for (const f of files.sort()) {
    const src = fs[f].c; if (isVault(src)) continue;
    const rel = P.rel(root, f);
    const lines = src.split('\n');
    lines.forEach((l, k) => {
      if (/\s+$/.test(l) && l.trim()) add('yaml[trailing-spaces]', f, k + 1, l.replace(/\s+$/, '').length + 1, 'Trailing spaces');
      if (l.length > 160) add('yaml[line-length]', f, k + 1, 161, `Line too long (${l.length} > 160 characters)`);
      const tm = /^(\s*(?:-\s+)?[\w.-]+:\s+|\s*-\s+)(yes|no|Yes|No|YES|NO|True|False|TRUE|FALSE|on|off|On|Off)\s*(#.*)?$/.exec(l);
      if (tm && !/^\s*#/.test(l) && !/\.github\//.test(f) && !/^\s*on:\s*$/.test(l)) add('yaml[truthy]', f, k + 1, tm[1].length + 1, 'Truthy value should be one of [false, true]');
    });
    let doc; try { doc = yamlParse(src).doc; } catch (e) { if (e instanceof YErr) { add('load-failure[yaml]', f, e.line, e.col, 'Failed to load YAML file', `${rel}:${e.line}:${e.col} ${e.py}`); } continue; }
    const kind = /\/roles\/[^/]+\/(tasks|handlers)\//.test(f) ? 'tasks' : (Array.isArray(doc) && doc.some(x => isObj(x) && (x.hosts != null || x.import_playbook))) ? 'playbook' : 'other';
    if (kind === 'other') continue;
    const checkTask = (t, isHandler) => {
      if (!isObj(t)) return;
      const pos = POS.get(t) || { line: 1, col: 1 }; const ln = pos.line;
      if (t.block) { (t.block || []).concat(t.rescue || [], t.always || []).forEach(x => checkTask(x, isHandler)); return; }
      const acts = Object.keys(t).filter(k => !TASK_KW.has(k)); const key = acts[0]; if (!key) return;
      const nm = t.name; const shown = nm ? nm : `${key} ${typeof t[key] === 'string' ? t[key] : ''}`.trim();
      if (nm == null && !/include_|import_/.test(key)) add('name[missing]', f, ln, null, 'All tasks should be named.', `Task/Handler: ${shown}`);
      if (typeof nm === 'string' && /^[a-zà-ÿ]/.test(nm)) add('name[casing]', f, ln, null, 'All names should start with an uppercase letter.', `Task/Handler: ${nm}`);
      const shortName = key.includes('.') ? key.split('.').pop() : key;
      if (!key.includes('.')) { if (BUILTIN.includes(key) || ['meta', 'set_fact', 'add_host', 'group_by', 'raw', 'script', 'unarchive', 'get_url', 'git', 'cron', 'systemd'].includes(key)) add('fqcn[action-core]', f, ln, (KPOS.get(t) || {})[key] ? pos.col : pos.col, `Use FQCN for builtin module actions (${key}).`, `Use \`ansible.builtin.${key}\` or \`ansible.legacy.${key}\` instead.`); else { const fq = /^win_/.test(key) ? 'ansible.windows.' + key : /^postgresql_/.test(key) ? 'community.postgresql.' + key : 'community.general.' + key; add('fqcn[action]', f, ln, pos.col, `Use FQCN for module actions, such \`${fq}\`.`, `Action \`${key}\` is not FQCN.`); } }
      const a = t[key];
      if (typeof a === 'string' && /\w=/.test(a) && !/^(command|shell|win_shell|win_command|raw)$/.test(shortName)) add('no-free-form', f, ln, null, `Avoid using free-form when calling module actions. (${key})`, `Task/Handler: ${shown}`);
      if (/^(command|shell)$/.test(shortName)) {
        const cmd = typeof a === 'string' ? a : isObj(a) ? (a.cmd || a._raw_params || '') : ''; const first = String(cmd).trim().split(/\s+/)[0];
        if (t.changed_when == null && !(isObj(a) && (a.creates || a.removes)) && !/creates=|removes=/.test(String(cmd))) add('no-changed-when', f, ln, null, 'Commands should not change things if nothing needs doing.', `Task/Handler: ${shown}`);
        if (CMD_MOD[first]) add('command-instead-of-module', f, ln, null, `${first} used in place of ${CMD_MOD[first]} module`, `Task/Handler: ${shown}`);
        if (shortName === 'shell' && /\|/.test(cmd) && !/pipefail/.test(cmd)) add('risky-shell-pipe', f, ln, null, 'Shells that use pipes should set the pipefail option.', `Task/Handler: ${shown}`);
      }
      if (/^(copy|template|file|lineinfile|blockinfile|replace|get_url|win_copy)$/.test(shortName) && isObj(a)) { const st = a.state; const need = shortName !== 'file' || ['directory', 'touch'].includes(st) || (!st && false); const lineCreate = shortName !== 'lineinfile' || a.create; if (need && lineCreate && a.mode == null && shortName !== 'win_copy') add('risky-file-permissions', f, ln, null, 'File permissions unset or incorrect.', `Task/Handler: ${shown}`); if (a.mode != null && typeof a.mode === 'number' && !/mode:\s*0/.test(lines[ln] || '') && !/mode:\s*0/.test(src.split('\n').slice(ln - 1, ln + 8).join('\n'))) add('risky-octal', f, ln, null, 'Octal file permissions must contain leading zero or be a string.', `Task/Handler: ${shown}`); }
      if (/^(apt|package|dnf|yum|pip)$/.test(shortName) && isObj(a) && a.state === 'latest') add('package-latest', f, ln, null, 'Package installs should not use latest.', `Task/Handler: ${shown}`);
      if (t.become_user != null && t.become == null && !isHandler && !playBecome) add('partial-become[task]', f, ln, null, 'become_user should have a corresponding become at the play or task level.', `Task/Handler: ${shown}`);
      const wh = [].concat(t.when == null ? [] : t.when).map(String).join(' ');
      if (/==\s*(True|False|true|false)\b/.test(wh)) add('literal-compare', f, ln, null, "Don't compare to literal True/False.", `Task/Handler: ${shown}`);
      if (/\.changed\b|is\s+changed/.test(wh) && !isHandler) add('no-handler', f, ln, null, 'Tasks that run when changed should likely be handlers.', `Task/Handler: ${shown}`);
      if (t.ignore_errors === true && !t.register) add('ignore-errors', f, ln, null, 'Use failed_when and specify error conditions instead of using ignore_errors.', `Task/Handler: ${shown}`);
      const flat = JSON.stringify(t); const jm = /\{\{[^ \-]|[^ \-]\}\}/.exec(flat.replace(/\\"/g, '"'));
      if (jm) { const ex = (/(\{\{[^}]*\}\})/.exec(flat) || [])[1] || ''; if (ex && !/^\{\{ .* \}\}$/.test(ex)) add('jinja[spacing]', f, ln, null, `Jinja2 spacing could be improved: ${ex} -> ${ex.replace(/^\{\{\s*/, '{{ ').replace(/\s*\}\}$/, ' }}')}`, `Task/Handler: ${shown}`); }
    };
    let playBecome = false;
    if (kind === 'playbook') { for (const pl of doc) { if (!isObj(pl)) continue; playBecome = !!pl.become; const pp = POS.get(pl) || { line: 1 }; if (pl.name == null && !pl.import_playbook) add('name[play]', f, pp.line, null, 'All plays should be named.', ''); for (const sec of ['pre_tasks', 'tasks', 'post_tasks']) (pl[sec] || []).forEach(t => checkTask(t, false)); (pl.handlers || []).forEach(t => checkTask(t, true)); } }
    else { playBecome = true; (Array.isArray(doc) ? doc : []).forEach(t => checkTask(t, /\/handlers\//.test(f))); }
  }
  M.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return { matches: M, files: files.length };
}
function lintReport(res, o = {}) {
  const M = res.matches; const out = [];
  const lastOk = (() => { let best = 'production'; for (let k = PROFILES.length - 1; k >= 0; k--) { if (M.some(m => PROFILES.indexOf(ruleMeta(m.rule)[0]) <= k)) best = PROFILES[k - 1] || null; } return M.length ? best : 'production'; })();
  if (!M.length) { out.push('', `Passed: 0 failure(s), 0 warning(s) on ${res.files} files. Last profile that met the validation criteria was 'production'.`); return { text: out.join('\n'), code: 0 }; }
  out.push(`WARNING  Listing ${M.length} violation(s) that are fatal`);
  for (const m of M) out.push(`${m.rule}: ${m.msg}`, `${m.file}:${m.line}${m.col ? ':' + m.col : ''}${m.detail ? ' ' + m.detail : ''}`, '');
  out.push('Read documentation for instructions on how to ignore specific rule violations.', '', '# Rule Violation Summary', '', '  count tag                         profile    rule associated tags');
  const cnt = {}; M.forEach(m => { cnt[m.rule] = (cnt[m.rule] || 0) + 1; });
  Object.keys(cnt).sort((a, b) => PROFILES.indexOf(ruleMeta(a)[0]) - PROFILES.indexOf(ruleMeta(b)[0]) || a.localeCompare(b)).forEach(r => out.push(`  ${lpad(cnt[r], 5)} ${pad(r, 27)} ${pad(ruleMeta(r)[0], 10)} ${ruleMeta(r)[1]}`));
  out.push('', `Failed: ${M.length} failure(s), 0 warning(s) on ${res.files} files. ${lastOk ? `Last profile that met the validation criteria was '${lastOk}'.` : 'None of the profiles met the validation criteria.'}`);
  return { text: out.join('\n'), code: 2 };
}
CD.lint = { run: ansibleLint, report: lintReport, PROFILES, RULES: LINT_RULES };

// ===================================================================== yamllint (configuration .yamllint, règles par défaut)
function yamllint(fs, root, targets, cwd) {
  let conf = { 'line-length': 80, truthy: ['true', 'false'], docStart: 'warning', truthyLevel: 'warning', ignore: [] };
  const cf = ['.yamllint', '.yamllint.yml', '.yamllint.yaml'].map(n => root + '/' + n).find(p => FS.isFile(fs, p));
  if (cf) { try { const c = yamlParse(FS.read(fs, cf)).doc || {}; const r = c.rules || {}; if (r['line-length'] === 'disable') conf['line-length'] = Infinity; else if (isObj(r['line-length']) && r['line-length'].max) conf['line-length'] = r['line-length'].max; if (r['document-start'] === 'disable') conf.docStart = null; if (isObj(r.truthy)) { if (r.truthy['allowed-values']) conf.truthy = r.truthy['allowed-values'].map(String); if (r.truthy.level) conf.truthyLevel = r.truthy.level; if (r.truthy['check-keys'] === false) conf.truthyKeys = false; } if (r.truthy === 'disable') conf.truthy = null; if (c.ignore) conf.ignore = String(c.ignore).split('\n').map(x => x.trim()).filter(Boolean); } catch (e) { return { text: `${P.rel(cwd, cf)}\n  1:1       error    syntax error: ${e.py || e.message} (syntax)`, code: 1 }; } }
  let files = []; for (const t of (targets && targets.length ? targets : ['.'])) { const p = P.join(cwd, t); if (FS.isDir(fs, p)) files.push(...FS.walk(fs, p).filter(k => fs[k].t === 'f' && /\.ya?ml$|\/\.yamllint$/.test(k) && !/\/(\.git|\.ansible|ansible_collections)\//.test(k))); else if (FS.isFile(fs, p)) files.push(p); }
  files = [...new Set(files)].filter(f => !conf.ignore.some(i => P.rel(root, f).startsWith(i.replace(/^\/|\*.*$/g, ''))));
  const out = []; let errs = 0;
  for (const f of files.sort()) {
    const src = fs[f].c; if (isVault(src)) continue; const P0 = []; const lines = src.split('\n');
    try { yamlParse(src); } catch (e) { if (e instanceof YErr) P0.push([e.line, e.col, 'error', `syntax error: ${e.py} (syntax)`]); }
    if (conf.docStart && !/^\s*(#.*\n|\s*\n)*---/.test(src) && src.trim()) P0.push([1, 1, conf.docStart, 'missing document start "---"  (document-start)']);
    lines.forEach((l, k) => { if (/[ \t]+$/.test(l)) P0.push([k + 1, l.replace(/[ \t]+$/, '').length + 1, 'error', 'trailing spaces  (trailing-spaces)']); if (l.length > conf['line-length']) P0.push([k + 1, conf['line-length'] + 1, 'error', `line too long (${l.length} > ${conf['line-length']} characters)  (line-length)`]); if (conf.truthy) { const m = /^(\s*(?:-\s+)?[^#:]+:\s+|\s*-\s+)([A-Za-z]+)\s*(#.*)?$/.exec(l); if (m && /^(yes|no|true|false|on|off)$/i.test(m[2]) && !conf.truthy.includes(m[2])) P0.push([k + 1, m[1].length + 1, conf.truthyLevel, `truthy value should be one of [${conf.truthy.slice().sort().join(', ')}]  (truthy)`]); } });
    if (src.length && !src.endsWith('\n')) P0.push([lines.length, lines[lines.length - 1].length + 1, 'error', 'no new line character at the end of file  (new-line-at-end-of-file)']);
    if (!P0.length) continue;
    P0.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    out.push(P.rel(cwd, f)); for (const [ln, c, lv, msg] of P0) { out.push(`  ${pad(ln + ':' + c, 9)} ${pad(lv, 8)} ${msg}`); if (lv === 'error') errs++; } out.push('');
  }
  return { text: out.join('\n').replace(/\n$/, ''), code: errs ? 1 : 0, errs };
}
CD.yamllint = yamllint;

// ===================================================================== gitleaks (détection de secrets en clair)
function entropy(s) { const f = {}; for (const c of s) f[c] = (f[c] || 0) + 1; return -Object.values(f).reduce((a, n) => a + (n / s.length) * Math.log2(n / s.length), 0); }
function gitleaks(fs, root) {
  const found = [];
  for (const f of FS.walk(fs, root)) {
    const n = fs[f]; if (n.t !== 'f' || /\/(\.git|\.ansible|ansible_collections)\//.test(f) || isVault(n.c)) continue;
    n.c.split('\n').forEach((l, k) => {
      if (/^\s*#/.test(l) || /\{\{|\$\{?[A-Z_]+\}?|!vault|\[MASKED\]/.test(l)) return;
      let m = /((?:[\w.-]*?)(?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key)[\w.-]*)\s*[:=]\s*["']?([^\s"'#]{8,})["']?/i.exec(l);
      if (m && entropy(m[2]) >= 3) found.push({ file: P.rel(root, f), line: k + 1, match: l.trim(), secret: m[2], rule: 'generic-api-key', ent: entropy(m[2]) });
      if (/-----BEGIN (RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----/.test(l)) found.push({ file: P.rel(root, f), line: k + 1, match: l.trim(), secret: l.trim(), rule: 'private-key', ent: 5.9 });
    });
  }
  return found;
}
function gitleaksReport(found, bytes, redact) {
  const out = [];
  for (const x of found) out.push(`Finding:     ${redact ? x.match.replace(x.secret, 'REDACTED') : x.match}`, `Secret:      ${redact ? 'REDACTED' : x.secret}`, `RuleID:      ${x.rule}`, `Entropy:     ${x.ent.toFixed(6)}`, `File:        ${x.file}`, `Line:        ${x.line}`, `Fingerprint: ${x.file}:${x.rule}:${x.line}`, '');
  out.push(`4:12PM INF scanned ~${bytes} bytes (${(bytes / 1000).toFixed(2)} KB) in 41.7ms`);
  out.push(found.length ? `4:12PM WRN leaks found: ${found.length}` : '4:12PM INF no leaks found');
  return { text: out.join('\n'), code: found.length ? 1 : 0 };
}
CD.gitleaks = { scan: gitleaks, report: gitleaksReport };

// ===================================================================== ansible-galaxy (rôles et collections)
const GALAXY = CD.GALAXY = { 'ansible.windows': '3.2.0', 'community.windows': '3.0.1', 'community.postgresql': '4.1.0', 'ansible.posix': '2.1.0', 'community.general': '11.4.1', 'community.proxmox': '1.4.0', 'amazon.aws': '10.1.1', 'community.crypto': '3.0.4' };
function roleInit(fs, cwd, path, L) {
  const p = P.join(cwd, path); const name = P.base(p);
  if (FS.exists(fs, p)) return { code: 1, text: `[ERROR]: - the directory ${path} already exists. You can use --force to re-initialize this directory,\nhowever it will reset any main.yml files that may have\nbeen modified there already.` };
  if (!/^[a-z][a-z0-9_]*$/.test(name)) return { code: 1, text: `[ERROR]: - ${name} is not a valid role name. It must only contain lowercase letters, numbers and underscores and start with a letter.` };
  const w = (rel, c) => FS.write(fs, `${p}/${rel}`, c);
  w('README.md', 'Role Name\n=========\n\nA brief description of the role goes here.\n\nRequirements\n------------\n\nAny pre-requisites that may not be covered by Ansible itself or the role should be mentioned here.\n\nRole Variables\n--------------\n\nA description of the settable variables for this role should go here.\n\nLicense\n-------\n\nBSD\n');
  w('defaults/main.yml', `#SPDX-License-Identifier: MIT-0\n---\n# defaults file for ${name}\n`); w('handlers/main.yml', `#SPDX-License-Identifier: MIT-0\n---\n# handlers file for ${name}\n`); w('tasks/main.yml', `#SPDX-License-Identifier: MIT-0\n---\n# tasks file for ${name}\n`); w('vars/main.yml', `#SPDX-License-Identifier: MIT-0\n---\n# vars file for ${name}\n`);
  w('meta/main.yml', `#SPDX-License-Identifier: MIT-0\ngalaxy_info:\n  author: your name\n  description: your role description\n  company: your company (optional)\n  license: license (GPL-2.0-or-later, MIT, etc)\n  min_ansible_version: 2.1\n  galaxy_tags: []\ndependencies: []\n`);
  w('tests/inventory', '#SPDX-License-Identifier: MIT-0\nlocalhost\n\n'); w('tests/test.yml', `#SPDX-License-Identifier: MIT-0\n---\n- hosts: localhost\n  remote_user: root\n  roles:\n    - ${name}\n`);
  FS.mkdirp(fs, `${p}/files`); FS.mkdirp(fs, `${p}/templates`);
  return { code: 0, text: `- Role ${path} was created successfully` };
}
function collPath(cfg, o) { return o.p ? P.join(o.cwd, o.p) : cfg.colls[0]; }
function collInstall(fs, cfg, names, o, L) {
  const out = []; const dest = collPath(cfg, o); const todo = [];
  for (const [n, req] of names) { if (!GALAXY[n]) return { code: 1, text: `Starting galaxy collection install process\nProcess install dependency map\n[ERROR]: Failed to resolve the requested dependencies map. Could not satisfy the following requirements:\n* ${n}:${req || '*'} (direct request)` }; const have = FS.read(fs, `${dest}/ansible_collections/${n.replace('.', '/')}/MANIFEST.json`); if (have && !o.force) continue; todo.push(n); }
  out.push('Starting galaxy collection install process');
  if (!todo.length) { out.push('Nothing to do. All requested collections are already installed. If you want to reinstall them, consider using `--force`.'); return { code: 0, text: out.join('\n') }; }
  out.push('Process install dependency map', 'Starting collection install process');
  for (const n of todo) { const v = GALAXY[n]; const tn = n.replace('.', '-') + '-' + v; out.push(`Downloading https://galaxy.ansible.com/api/v3/plugin/ansible/content/published/collections/artifacts/${tn}.tar.gz to ${o.home || HOME}/.ansible/tmp/ansible-local-${hash(n, 8)}/tmp${hash(v + n, 6)}/${tn}-${hash(tn, 8)}`, `Installing '${n}:${v}' to '${dest}/ansible_collections/${n.replace('.', '/')}'`, `${n}:${v} was installed successfully`); FS.write(fs, `${dest}/ansible_collections/${n.replace('.', '/')}/MANIFEST.json`, JSON.stringify({ collection_info: { namespace: n.split('.')[0], name: n.split('.')[1], version: v } }, null, 2) + '\n'); FS.mkdirp(fs, `${dest}/ansible_collections/${n.replace('.', '/')}/plugins/modules`); }
  if (L) L.ev.push({ n: 'galaxy', colls: todo.slice() });
  return { code: 0, text: out.join('\n') };
}
function collList(fs, cfg) {
  const out = [];
  for (const c of cfg.colls) { const base = `${c}/ansible_collections`; if (!FS.isDir(fs, base)) continue; const rows = []; for (const ns of FS.ls(fs, base)) for (const n of FS.ls(fs, `${base}/${ns}`)) { const m = FS.read(fs, `${base}/${ns}/${n}/MANIFEST.json`); let v = '*'; try { v = JSON.parse(m).collection_info.version; } catch (e) { /* inconnue */ } rows.push([`${ns}.${n}`, v]); } if (!rows.length) continue; const w = Math.max(20, ...rows.map(r => r[0].length)); out.push('', `# ${base}`, `${pad('Collection', w)} Version`, `${'-'.repeat(w)} -------`, ...rows.map(r => `${pad(r[0], w)} ${pad(r[1], 7)}`)); }
  return out.length ? out.join('\n') : '[WARNING]: - None of the provided paths were usable. Please specify a valid path with --collections-path';
}
CD.galaxy = { roleInit, collInstall, collList };

// ===================================================================== git (dépôt local ~/infra-serveurs, remote origin = projet GitLab)
const T0 = 1797580800; // 18/12/2026 09:00 (Europe/Paris, UTC+1)
const PEOPLE = CD.PEOPLE = {
  quentin: { name: 'Quentin', full: 'Quentin L.', email: 'quentin@aurora-sport.fr', role: 'Maintainer' },
  karim: { name: 'Karim', full: 'Karim B.', email: 'karim@aurora-sport.fr', role: 'Owner' },
  sofiane: { name: 'Sofiane', full: 'Sofiane M.', email: 'sofiane@aurora-sport.fr', role: 'Developer' },
  hugo: { name: 'Hugo', full: 'Hugo D.', email: 'hugo@aurora-sport.fr', role: 'Developer' },
  ondalis: { name: 'Ondalis', full: 'Ondalis (prestataire)', email: 'tech@ondalis.fr', role: 'Maintainer' },
};
const now = L => T0 + (L.clock || 0);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function gitDate(ts) { const d = new Date((ts + 3600) * 1000); return `${DAYS[d.getUTCDay()]} ${MONS[d.getUTCMonth()]} ${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')} ${d.getUTCFullYear()} +0100`; }
function frDate(ts, o = {}) { const d = new Date((ts + 3600) * 1000); const m = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][d.getUTCMonth()]; const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; return o.time === false ? `${d.getUTCDate()} ${m} ${d.getUTCFullYear()}` : `${d.getUTCDate()} ${m} ${d.getUTCFullYear()}, ${hm}`; }
function ago(L, ts) { const s = Math.max(0, now(L) - ts); if (s < 60) return 'à l\'instant'; if (s < 3600) return `il y a ${Math.round(s / 60)} min`; if (s < 86400) return `il y a ${Math.round(s / 3600)} h`; return `il y a ${Math.round(s / 86400)} j`; }
CD.time = { now, gitDate, frDate, ago, T0 };
const IGN_DEFAULT = [];
function ignored(L, rel) {
  const gi = FS.read(L.fs, REPO + '/.gitignore') || ''; const pats = gi.split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('#')).concat(IGN_DEFAULT);
  return pats.some(p => { const dir = p.endsWith('/'); const q = p.replace(/\/$/, '').replace(/^\//, ''); const re = new RegExp('(^|/)' + q.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '.') + (dir ? '(/|$)' : '($|/)')); return re.test(rel); });
}
function worktree(L) { const t = {}; for (const k of FS.walk(L.fs, REPO)) { const n = L.fs[k]; if (n.t !== 'f') continue; const rel = k.slice(REPO.length + 1); if (rel.startsWith('.git/')) continue; t[rel] = n.c; } return t; }
const G0 = { // opérations sur l'objet git L.git
  head: L => { const g = L.git; return g.detached || g.refs[g.branch] || null; },
  tree: (L, sha) => sha && L.git.objs[sha] ? L.git.objs[sha].tree : {},
  commit(L, msg, who, tree, parents, ts) { const g = L.git; const p = parents || (G0.head(L) ? [G0.head(L)] : []); ts = ts || now(L); const t = tree || Object.assign({}, g.index); const sha = hash(JSON.stringify(t) + p.join() + msg + ts + (who || 'quentin'), 40); g.objs[sha] = { tree: t, parents: p, msg, author: who || 'quentin', ts }; return sha; },
  status(L) {
    const g = L.git; const H = G0.tree(L, G0.head(L)); const I = g.index; const W = worktree(L);
    const staged = [], unstaged = [], untracked = [];
    for (const f of [...new Set([...Object.keys(H), ...Object.keys(I)])].sort()) { if (!(f in H)) staged.push(['new file', f]); else if (!(f in I)) staged.push(['deleted', f]); else if (H[f] !== I[f]) staged.push(['modified', f]); }
    for (const f of Object.keys(I).sort()) { if (!(f in W)) unstaged.push(['deleted', f]); else if (W[f] !== I[f]) unstaged.push(['modified', f]); }
    for (const f of Object.keys(W).sort()) if (!(f in I) && !ignored(L, f)) untracked.push(f);
    return { staged, unstaged, untracked };
  },
  log(L, sha, n) { const out = []; const seen = new Set(); let q = [sha]; while (q.length && out.length < (n || 1e9)) { q.sort((a, b) => L.git.objs[b].ts - L.git.objs[a].ts); const s = q.shift(); if (!s || seen.has(s) || !L.git.objs[s]) continue; seen.add(s); out.push(s); q.push(...L.git.objs[s].parents); } return out; },
  isAnc(L, a, b) { return !!a && G0.log(L, b).includes(a); },
  base(L, a, b) { const A = new Set(G0.log(L, a)); return G0.log(L, b).find(s => A.has(s)) || null; },
  merge3(L, base, ours, theirs) { const B = G0.tree(L, base), O = G0.tree(L, ours), T = G0.tree(L, theirs); const out = {}; const conf = []; for (const f of new Set([...Object.keys(B), ...Object.keys(O), ...Object.keys(T)])) { const b = B[f], o = O[f], t = T[f]; if (o === t) { if (o !== undefined) out[f] = o; } else if (o === b) { if (t !== undefined) out[f] = t; } else if (t === b) { if (o !== undefined) out[f] = o; } else conf.push(f); } return { tree: out, conf }; },
  short: s => String(s || '').slice(0, 8),
};
CD.git = G0; CD.worktree = worktree; CD.ignored = ignored;
function gitInit(L, files, msg, who, ts) {
  L.git = { root: REPO, objs: {}, refs: {}, branch: 'main', detached: null, index: {}, up: { main: 'origin/main' }, rt: {} };
  for (const [rel, c] of Object.entries(files)) FS.write(L.fs, REPO + '/' + rel, c);
  L.git.index = worktreeTracked(L);
  const sha = G0.commit(L, msg, who, null, [], ts); L.git.refs.main = sha; L.git.rt['origin/main'] = sha;
  return sha;
}
function worktreeTracked(L) { const W = worktree(L); const o = {}; for (const f of Object.keys(W)) if (!ignored(L, f)) o[f] = W[f]; return o; }
// commit direct (préparation des scénarios) : écrit les fichiers, indexe tout, commit
function gitCommitFiles(L, changes, msg, who, o = {}) {
  for (const [rel, c] of Object.entries(changes)) { if (c == null) { FS.rm(L.fs, REPO + '/' + rel); } else FS.write(L.fs, REPO + '/' + rel, c); }
  L.git.index = worktreeTracked(L); L.clock = (L.clock || 0) + (o.dt || 600);
  const sha = G0.commit(L, msg, who); L.git.refs[L.git.branch] = sha; return sha;
}
CD.gitInit = gitInit; CD.gitCommitFiles = gitCommitFiles; CD.worktreeTracked = worktreeTracked;

// ===================================================================== GitLab : projet infra/serveurs
const GL_URL = CD.GL_URL = 'https://gitlab.aurora.local';
const GL_SSH = CD.GL_SSH = 'git@gitlab.aurora.local:infra/serveurs.git';
const RUNNER_VER = CD.RUNNER_VER = '19.6.0';
const GL_VER = CD.GL_VER = '19.6.3';
function glInit(L) {
  L.gl = { path: 'infra/serveurs', id: 42, name: 'serveurs', default: 'main', refs: { main: L.git.refs.main },
    protected: [{ name: 'main', merge: 'maintainers', push: 'developers', force: false }],
    members: Object.keys(PEOPLE).map(u => ({ user: u, role: PEOPLE[u].role })),
    settings: { mustSucceed: false, approvals: 0, preventAuthor: true, resolveThreads: false, triggererApproves: false, removeSource: true },
    mrs: [], pipes: [], vars: [], envs: {}, protEnvs: [],
    runners: [
      { id: 7, token: 't3_N4kQpZ', desc: 'runner-ansible', tags: ['ansible'], untagged: false, protected: false, paused: false, executor: 'docker', host: 'srv-runner01', reach: ['recette'], ip: '10.10.20.95', shared: false },
    ],
    seq: { pipe: 1307, iid: 40, job: 8842, mr: 0, dep: 211 }, events: [], notes: [] };
}
CD.glInit = glInit;
const protRule = (L, ref) => L.gl.protected.find(p => p.name === ref || (p.name.includes('*') && new RegExp('^' + p.name.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(ref))) || null;
const isProt = (L, ref) => !!protRule(L, ref);
CD.isProt = isProt; CD.protRule = protRule;
const canPush = (L, ref, user) => { const r = protRule(L, ref); if (!r) return true; const role = (L.gl.members.find(m => m.user === user) || {}).role || 'Developer'; if (r.push === 'none') return false; if (r.push === 'maintainers') return /Maintainer|Owner/.test(role); return true; };
CD.canPush = canPush;
// --------------------------------------------------------------------- validation de .gitlab-ci.yml (messages réels de GitLab)
const CI_TOP = new Set('default include stages variables workflow image services cache before_script after_script spec pages'.split(' '));
const JOB_KEYS = new Set('after_script allow_failure artifacts before_script cache coverage dast_configuration dependencies environment extends hooks id_tokens identity image inherit interruptible manual_confirmation needs pages parallel release resource_group retry rules run script secrets services stage tags timeout trigger variables when only except'.split(' '));
const ENV_KEYS = new Set('name url action on_stop auto_stop_in kubernetes deployment_tier'.split(' '));
const RULE_KEYS = new Set('if changes exists when allow_failure variables needs start_in interruptible'.split(' '));
const WHENS = ['on_success', 'on_failure', 'always', 'manual', 'delayed', 'never'];
function ciLoad(src) {
  if (src == null) return { errors: ['Please provide content of .gitlab-ci.yml'], jobs: {} };
  let doc; try { doc = yamlParse(src).doc; } catch (e) { if (e instanceof YErr) return { errors: [yErrPsych(e)], jobs: {}, yaml: e }; throw e; }
  if (!isObj(doc)) return { errors: ['Invalid configuration format'], jobs: {} };
  const errors = []; const stages = Array.isArray(doc.stages) ? doc.stages.map(String) : ['build', 'test', 'deploy'];
  const all = ['.pre'].concat(stages, ['.post']);
  const raw = {}; for (const k of Object.keys(doc)) if (!CI_TOP.has(k)) raw[k] = doc[k];
  // extends + default
  const resolve = (name, depth = 0) => { const j = raw[name]; if (!isObj(j)) return j; if (!j.extends || depth > 10) return Object.assign({}, j); const bases = Array.isArray(j.extends) ? j.extends : [j.extends]; let out = {}; for (const b of bases) { if (!raw[b]) { errors.push(`${name}: unknown keys in \`extends\` (${b})`); continue; } out = Object.assign(out, resolve(b, depth + 1)); } return Object.assign(out, j); };
  const jobs = {};
  for (const name of Object.keys(raw)) {
    if (name.startsWith('.')) continue;
    const j0 = raw[name];
    if (!isObj(j0)) { errors.push(`jobs:${name} config should be a hash`); continue; }
    const j = resolve(name);
    const unk = Object.keys(j0).filter(k => !JOB_KEYS.has(k)); if (unk.length) errors.push(`jobs:${name} config contains unknown keys: ${unk.join(', ')}`);
    if (j.script == null && j.run == null && j.trigger == null) errors.push(`jobs:${name} config should implement the script:, run:, or trigger: keyword`);
    const stage = j.stage != null ? String(j.stage) : 'test';
    if (!all.includes(stage)) errors.push(`${name} job: chosen stage ${stage} does not exist; available stages are ${all.join(', ')}`);
    if (j.when != null && !WHENS.includes(j.when)) errors.push(`jobs:${name} when should be one of: ${WHENS.join(', ')}`);
    if (j.environment != null && isObj(j.environment)) { const ek = Object.keys(j.environment).filter(k => !ENV_KEYS.has(k)); if (ek.length) errors.push(`jobs:${name}:environment config contains unknown keys: ${ek.join(', ')}`); if (j.environment.name == null) errors.push(`jobs:${name}:environment name can't be blank`); }
    if (j.rules != null) { if (!Array.isArray(j.rules)) errors.push(`jobs:${name}:rules config should be an array of hashes`); else j.rules.forEach(r => { if (!isObj(r)) { errors.push(`jobs:${name}:rules:rule config should be a hash`); return; } const rk = Object.keys(r).filter(k => !RULE_KEYS.has(k)); if (rk.length) errors.push(`jobs:${name}:rules:rule config contains unknown keys: ${rk.join(', ')}`); if (r.when != null && !WHENS.includes(r.when)) errors.push(`jobs:${name}:rules:rule when unknown value: ${r.when}`); }); if (j.only || j.except) errors.push(`jobs:${name} may not use rules with only, except`); }
    if (j.script != null && !(typeof j.script === 'string' || Array.isArray(j.script))) errors.push(`jobs:${name}:script config should be a string or a nested array of strings up to 10 levels deep`);
    if (j.tags != null && !Array.isArray(j.tags)) errors.push(`jobs:${name} tags should be an array of strings`);
    if (j.allow_failure != null && typeof j.allow_failure !== 'boolean' && !isObj(j.allow_failure)) errors.push(`jobs:${name} allow_failure should be a hash or a boolean value`);
    jobs[name] = Object.assign({ name, stage }, j);
  }
  const visible = Object.keys(jobs);
  if (!visible.length && !errors.length) errors.push('jobs config should contain at least one visible job');
  for (const n of visible) { const nd = jobs[n].needs; if (Array.isArray(nd)) for (const x of nd) { const jn = isObj(x) ? x.job : x; if (!jobs[jn]) errors.push(`'${n}' job needs '${jn}' job, but '${jn}' does not exist in the pipeline. This might be because of the only, except, or rules keywords. To need a job that sometimes does not exist in the pipeline, use needs:optional.`); else if (all.indexOf(jobs[jn].stage) > all.indexOf(jobs[n].stage)) errors.push(`${n} job: need ${jn} is not defined in current or prior stages`); } }
  if (doc.workflow != null && (!isObj(doc.workflow) || (doc.workflow.rules != null && !Array.isArray(doc.workflow.rules)))) errors.push('workflow config contains unknown keys: ' + Object.keys(doc.workflow || {}).filter(k => !['rules', 'name', 'auto_cancel'].includes(k)).join(', '));
  if (isObj(doc.workflow)) { const wk = Object.keys(doc.workflow).filter(k => !['rules', 'name', 'auto_cancel'].includes(k)); if (wk.length) errors.push(`workflow config contains unknown keys: ${wk.join(', ')}`); }
  const dflt = isObj(doc.default) ? doc.default : {};
  for (const n of visible) { const j = jobs[n]; for (const k of ['image', 'tags', 'before_script', 'after_script', 'cache', 'services', 'interruptible', 'retry', 'timeout']) if (j[k] == null && dflt[k] != null) j[k] = dflt[k]; if (j.image == null && doc.image != null) j.image = doc.image; if (j.before_script == null && doc.before_script != null) j.before_script = doc.before_script; }
  return { errors: [...new Set(errors)], jobs, stages: all, doc, vars: isObj(doc.variables) ? doc.variables : {}, workflow: isObj(doc.workflow) ? doc.workflow : null };
}
CD.ci = { load: ciLoad };
// expressions des rules:if
function ciExpr(expr, V) {
  const s = String(expr); let k = 0;
  const ws = () => { while (/\s/.test(s[k] || '')) k++; };
  const val = () => { ws(); if (s[k] === '(') { k++; const v = or(); ws(); k++; return { b: v }; } if (s[k] === '$') { const m = /^\$\{?(\w+)\}?/.exec(s.slice(k)); k += m[0].length; const v = V[m[1]]; return { v: v === undefined || v === '' ? null : String(v) }; } if (s[k] === '"' || s[k] === "'") { const q = s[k]; const j = s.indexOf(q, k + 1); const v = s.slice(k + 1, j); k = j + 1; return { v }; } if (s[k] === '/') { const j = s.indexOf('/', k + 1); const re = s.slice(k + 1, j); k = j + 1; let fl = ''; while (/[imx]/.test(s[k] || '')) fl += s[k++]; return { re: new RegExp(re, fl.replace('x', '')) }; } if (/^null/.test(s.slice(k))) { k += 4; return { v: null }; } const m = /^\S+/.exec(s.slice(k)); k += m ? m[0].length : 1; return { v: m ? m[0] : null }; };
  const cmp = () => { const a = val(); if (a.b !== undefined) return a.b; ws(); const op = /^(==|!=|=~|!~)/.exec(s.slice(k)); if (!op) return a.v != null; k += 2; const b = val(); if (op[1] === '==') return a.v === b.v; if (op[1] === '!=') return a.v !== b.v; const t = b.re ? b.re.test(a.v || '') : false; return op[1] === '=~' ? t : !t; };
  const and = () => { let v = cmp(); ws(); while (s.slice(k, k + 2) === '&&') { k += 2; const w = cmp(); v = v && w; ws(); } return v; };
  const or = () => { let v = and(); ws(); while (s.slice(k, k + 2) === '||') { k += 2; const w = and(); v = v || w; ws(); } return v; };
  try { return !!or(); } catch (e) { return false; }
}
CD.ciExpr = ciExpr;
function changedFiles(L, sha, baseSha) { const A = G0.tree(L, baseSha), B = G0.tree(L, sha); return [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(f => A[f] !== B[f]); }
const globRe = g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*') + '$');
function evalRules(rules, V, files) { for (const r of rules) { let ok = true; if (r.if != null) ok = ciExpr(r.if, V); if (ok && r.changes != null) { const pats = Array.isArray(r.changes) ? r.changes : (r.changes.paths || []); ok = !files || files.some(f => pats.some(p => globRe(String(p)).test(f))); } if (ok && r.exists != null) ok = true; if (ok) return r; } return null; }
function predefVars(L, ref, sha, source, mr) {
  const tag = false; const V = { CI: 'true', GITLAB_CI: 'true', CI_SERVER_URL: GL_URL, CI_SERVER_VERSION: GL_VER, CI_PROJECT_PATH: 'infra/serveurs', CI_PROJECT_NAME: 'serveurs', CI_PROJECT_ID: '42', CI_PROJECT_DIR: '/builds/infra/serveurs', CI_DEFAULT_BRANCH: 'main', CI_PIPELINE_SOURCE: source, CI_COMMIT_SHA: sha, CI_COMMIT_SHORT_SHA: G0.short(sha), CI_COMMIT_REF_NAME: ref, CI_COMMIT_REF_SLUG: ref.toLowerCase().replace(/[^a-z0-9]+/g, '-'), CI_COMMIT_REF_PROTECTED: isProt(L, ref) && !mr ? 'true' : 'false', CI_COMMIT_MESSAGE: (L.git.objs[sha] || {}).msg || '', CI_COMMIT_AUTHOR: '' };
  if (mr) { V.CI_MERGE_REQUEST_IID = String(mr.iid); V.CI_MERGE_REQUEST_SOURCE_BRANCH_NAME = mr.src; V.CI_MERGE_REQUEST_TARGET_BRANCH_NAME = mr.tgt; V.CI_MERGE_REQUEST_TITLE = mr.title; V.CI_OPEN_MERGE_REQUESTS = `infra/serveurs!${mr.iid}`; }
  else if (!tag) V.CI_COMMIT_BRANCH = ref;
  return V;
}
CD.predefVars = predefVars;
// --------------------------------------------------------------------- création d'un pipeline
function createPipeline(L, ref, sha, source, mr, who) {
  const tree = G0.tree(L, sha); const src = tree['.gitlab-ci.yml'];
  if (src == null) return null;
  const cfg = ciLoad(src); const gl = L.gl;
  const V = predefVars(L, ref, sha, source, mr);
  for (const [k, v] of Object.entries(cfg.vars || {})) if (V[k] == null) V[k] = isObj(v) ? String(v.value) : String(v);
  const pipe = { id: ++gl.seq.pipe, iid: ++gl.seq.iid, ref, sha, source, mr: mr ? mr.iid : null, user: who || 'quentin', at: now(L), status: 'created', jobs: [], errors: cfg.errors, stages: cfg.stages || [], dur: 0 };
  if (cfg.errors.length) { pipe.status = 'failed'; pipe.yamlInvalid = true; gl.pipes.push(pipe); L.ev.push({ n: 'pipeline', id: pipe.id, ref, status: 'failed', invalid: true }); return pipe; }
  if (cfg.workflow && Array.isArray(cfg.workflow.rules)) { const r = evalRules(cfg.workflow.rules, V, null); if (!r || r.when === 'never') { L.ev.push({ n: 'pipeline-skip', ref, sha, source }); return null; } }
  const files = mr ? changedFiles(L, sha, G0.base(L, gl.refs[mr.tgt], sha)) : null;
  for (const name of Object.keys(cfg.jobs)) {
    const j = cfg.jobs[name]; let when = j.when || 'on_success'; let allow = j.allow_failure; let inc = true;
    if (Array.isArray(j.rules)) { const r = evalRules(j.rules, V, files); if (!r || r.when === 'never') inc = false; else { when = r.when || 'on_success'; if (r.allow_failure != null) allow = r.allow_failure; else if (when === 'manual') allow = false; } }
    else if (j.only || j.except) { const on = j.only ? [].concat(isObj(j.only) ? j.only.refs || [] : j.only) : null; const ex = j.except ? [].concat(isObj(j.except) ? j.except.refs || [] : j.except) : []; const m = x => x === ref || (x === 'branches' && !mr) || (x === 'merge_requests' && !!mr) || (x === 'main' && ref === 'main'); if (on && !on.some(m)) inc = false; if (ex.some(m)) inc = false; }
    if (!inc) continue;
    if (allow == null) allow = when === 'manual';
    const env = j.environment == null ? null : isObj(j.environment) ? j.environment : { name: String(j.environment) };
    pipe.jobs.push({ id: ++gl.seq.job, name, stage: j.stage, when, allow: !!(allow === true || isObj(allow)), status: 'created', log: '', tags: (j.tags || []).map(String), image: j.image ? (isObj(j.image) ? j.image.name : String(j.image)) : 'ruby:3.3', script: [].concat(j.before_script || [], j.script || []).flat(9).map(String), after: [].concat(j.after_script || []).flat(9).map(String), env: env ? { name: String(env.name), url: env.url || null, action: env.action || 'start' } : null, needs: Array.isArray(j.needs) ? j.needs.map(x => isObj(x) ? x.job : x) : null, vars: isObj(j.variables) ? j.variables : {}, artifacts: j.artifacts || null, cache: j.cache || null, runner: null, dur: 0, started: null, retried: false });
  }
  if (!pipe.jobs.length) { L.ev.push({ n: 'pipeline-skip', ref, sha, source }); return null; }
  gl.pipes.push(pipe);
  for (const jb of pipe.jobs) if (jb.env) mkDeployment(L, pipe, jb);
  advance(L, pipe);
  L.ev.push({ n: 'pipeline', id: pipe.id, ref, source, status: pipe.status, mr: pipe.mr });
  return pipe;
}
function mkDeployment(L, pipe, jb) {
  const gl = L.gl; const e = gl.envs[jb.env.name] || (gl.envs[jb.env.name] = { name: jb.env.name, url: jb.env.url, deps: [], created: now(L), tier: /prod/.test(jb.env.name) ? 'production' : /rec|stag/.test(jb.env.name) ? 'staging' : 'other' });
  if (jb.env.url) e.url = jb.env.url;
  const pe = gl.protEnvs.find(p => p.name === jb.env.name);
  const d = { id: ++gl.seq.dep, iid: e.deps.length + 1, env: e.name, job: jb.id, pipe: pipe.id, sha: pipe.sha, ref: pipe.ref, status: 'created', user: pipe.user, at: now(L), approvals: [], required: pe ? pe.required : 0 };
  if (pe && pe.required > 0) d.status = 'blocked';
  e.deps.push(d); jb.dep = d.id;
}
const jobById = (L, id) => { for (const p of L.gl.pipes) for (const j of p.jobs) if (j.id === Number(id)) return { pipe: p, job: j }; return null; };
const depById = (L, id) => { for (const e of Object.values(L.gl.envs)) for (const d of e.deps) if (d.id === Number(id)) return { env: e, dep: d }; return null; };
CD.jobById = jobById; CD.depById = depById;
// fait avancer un pipeline : exécute les tâches prêtes, étape par étape
function advance(L, pipe) {
  const order = pipe.stages;
  let guard = 0;
  for (;;) {
    if (guard++ > 50) break;
    let progressed = false;
    for (const jb of pipe.jobs) {
      if (jb.status !== 'created') continue;
      const deps = jb.needs ? pipe.jobs.filter(x => jb.needs.includes(x.name)) : pipe.jobs.filter(x => order.indexOf(x.stage) < order.indexOf(jb.stage));
      const done = s => ['success', 'failed', 'skipped', 'canceled'].includes(s.status) || (s.status === 'manual' && s.allow);
      if (!deps.every(done)) { if (deps.some(d => d.status === 'manual' && !d.allow) || deps.some(d => d.status === 'pending')) continue; continue; }
      const anyFail = deps.some(d => d.status === 'failed' && !d.allow) || (!jb.needs && pipe.jobs.some(x => order.indexOf(x.stage) < order.indexOf(jb.stage) && x.status === 'failed' && !x.allow));
      if (jb.when === 'on_success' && anyFail) { jb.status = 'skipped'; progressed = true; if (jb.dep) setDep(L, jb.dep, 'skipped'); continue; }
      if (jb.when === 'on_failure' && !anyFail) { jb.status = 'skipped'; progressed = true; continue; }
      if (jb.when === 'manual') { if (anyFail) { jb.status = 'skipped'; if (jb.dep) setDep(L, jb.dep, 'skipped'); } else jb.status = 'manual'; progressed = true; continue; }
      runJob(L, pipe, jb); progressed = true;
    }
    if (!progressed) break;
  }
  pipeStatus(pipe);
}
function setDep(L, id, st) { const x = depById(L, id); if (x) { x.dep.status = st; x.dep.at = now(L); } }
function pipeStatus(pipe) {
  const J = pipe.jobs; if (pipe.yamlInvalid) { pipe.status = 'failed'; return; }
  if (J.some(j => j.status === 'running')) pipe.status = 'running';
  else if (J.some(j => j.status === 'failed' && !j.allow)) pipe.status = 'failed';
  else if (J.some(j => j.status === 'pending')) pipe.status = 'pending';
  else if (J.some(j => j.status === 'manual' && !j.allow)) pipe.status = 'blocked';
  else if (J.some(j => j.status === 'created')) pipe.status = 'blocked';
  else if (J.every(j => j.status === 'skipped' || j.status === 'manual')) pipe.status = J.some(j => j.status === 'manual') ? 'success' : 'skipped';
  else pipe.status = 'success';
  pipe.warn = J.some(j => j.status === 'failed' && j.allow);
}
CD.pipeStatus = pipeStatus; CD.advance = advance; CD.createPipeline = createPipeline;
function pickRunner(L, pipe, jb) {
  const prot = isProt(L, pipe.ref) && !pipe.mr;
  return L.gl.runners.find(r => !r.paused && (jb.tags.length ? jb.tags.every(t => r.tags.includes(t)) : r.untagged) && (!r.protected || prot)) || null;
}
CD.pickRunner = pickRunner;
// variables CI/CD visibles par une tâche
function jobVars(L, pipe, jb) {
  const prot = isProt(L, pipe.ref) && !pipe.mr; const env = jb.env ? jb.env.name : null;
  return L.gl.vars.filter(v => (!v.protected || prot) && (v.scope === '*' || (env && (v.scope === env || (v.scope.includes('*') && new RegExp('^' + v.scope.replace(/\*/g, '.*') + '$').test(env))))));
}
CD.jobVars = jobVars;
function runJob(L, pipe, jb) {
  const gl = L.gl; const r = pickRunner(L, pipe, jb);
  jb.started = now(L);
  if (!r) { jb.status = 'pending'; jb.stuck = true; jb.log = ''; return; }
  if (jb.dep) { const x = depById(L, jb.dep); if (x && x.dep.status === 'blocked' && x.dep.approvals.length < x.dep.required) { jb.status = 'manual'; return; } }
  jb.runner = r.id; jb.status = 'running'; if (jb.dep) setDep(L, jb.dep, 'running');
  // espace de travail : arborescence du commit + variables
  const W = '/builds/infra/serveurs'; const fs = {}; const tree = G0.tree(L, pipe.sha);
  for (const [rel, c] of Object.entries(tree)) FS.write(fs, W + '/' + rel, c);
  for (const n of ['ansible.windows', 'community.postgresql', 'ansible.posix', 'community.general']) FS.write(fs, `/usr/share/ansible/collections/ansible_collections/${n.replace('.', '/')}/MANIFEST.json`, `{"collection_info":{"version":"${GALAXY[n]}"}}`);
  const env = predefVars(L, pipe.ref, pipe.sha, pipe.source, pipe.mr ? gl.mrs.find(m => m.iid === pipe.mr) : null);
  Object.assign(env, { CI_JOB_ID: String(jb.id), CI_JOB_NAME: jb.name, CI_JOB_STAGE: jb.stage, CI_PIPELINE_ID: String(pipe.id), CI_RUNNER_DESCRIPTION: r.desc, CI_RUNNER_TAGS: JSON.stringify(r.tags), HOME: '/root', ANSIBLE_FORCE_COLOR: '0' });
  if (jb.env) { env.CI_ENVIRONMENT_NAME = jb.env.name; if (jb.env.url) env.CI_ENVIRONMENT_URL = jb.env.url; }
  const masks = [];
  for (const v of jobVars(L, pipe, jb)) { if (v.type === 'file') { const p = `${W}.tmp/${v.key}`; FS.write(fs, p, v.value.endsWith('\n') ? v.value : v.value + '\n'); env[v.key] = p; } else env[v.key] = v.value; if (v.masked && v.value.length >= 8) masks.push(v.value); }
  const cfg = ciLoad(tree['.gitlab-ci.yml']); for (const [k, v] of Object.entries(cfg.vars || {})) if (env[k] == null) env[k] = isObj(v) ? String(v.value) : String(v);
  for (const [k, v] of Object.entries(jb.vars || {})) env[k] = String(isObj(v) ? v.value : v).replace(/\$\{?(\w+)\}?/g, (m, n) => env[n] != null ? env[n] : '');
  const log = [];
  const short = G0.short(pipe.sha);
  log.push(`Running with gitlab-runner ${RUNNER_VER} (b1c7f0e2)`, `  on ${r.desc} ${r.token}, system ID: s_${hash(r.desc, 12)}`);
  if (jb.dep) log.push(`  feature flags: FF_SCRIPT_SECTIONS:true`);
  log.push(`section_start:prepare_executor`, `Preparing the "${r.executor}" executor`, `Using Docker executor with image ${jb.image} ...`, `Using effective pull policy of [if-not-present] for container ${jb.image}`, `Using docker image sha256:${hash(jb.image, 64)} for ${jb.image} with digest ${jb.image.split(':')[0]}@sha256:${hash(jb.image + 'd', 64)} ...`, `section_end:prepare_executor`, 'Preparing environment', `Running on runner-${r.token.slice(3).toLowerCase()}-project-42-concurrent-0 via ${r.host}...`, 'Getting source from Git repository', `Fetching changes with git depth set to 20...`, `Initialized empty Git repository in ${W}/.git/`, 'Created fresh repository.', `Checking out ${short} as detached HEAD (ref is ${pipe.mr ? 'refs/merge-requests/' + pipe.mr + '/head' : pipe.ref})...`, '', 'Skipping Git submodules setup', `Executing "step_script" stage of the job script`);
  let code = 0;
  const reach = hk => r.reach.includes(HOSTS[hk].env);
  for (const line of jb.script) {
    log.push(`$ ${line}`);
    const res = ciExec(L, { fs, cwd: W, env, reach, pipe, jb }, line);
    if (res.out) log.push(res.out);
    if (res.code) { code = res.code; break; }
  }
  if (jb.after.length) { log.push('Running after_script', 'Running after script...'); for (const line of jb.after) { log.push(`$ ${line}`); const res = ciExec(L, { fs, cwd: W, env, reach, pipe, jb }, line); if (res.out) log.push(res.out); } }
  if (jb.artifacts && !code) { const paths = [].concat(jb.artifacts.paths || []); if (paths.length) log.push('Uploading artifacts for successful job', `Uploading artifacts...`, ...paths.map(p => `${p}: found ${1 + (p.length % 3)} matching artifact files and directories`), `Uploading artifacts as "archive" to coordinator... 201 Created  id=${jb.id} responseStatus=201 Created token=glcbt-6${hash(jb.name, 10)}`); }
  log.push('Cleaning up project directory and file based variables');
  log.push(code ? `ERROR: Job failed: exit code ${code}` : 'Job succeeded');
  let text = log.join('\n'); for (const m of masks) text = text.split(m).join('[MASKED]');
  jb.log = text; jb.status = code ? 'failed' : 'success'; jb.code = code; jb.dur = 9 + (jb.script.length * 7 + jb.name.length * 3) % 50 + (/playbook/.test(jb.script.join(' ')) ? 28 : 0);
  L.clock = (L.clock || 0) + jb.dur;
  if (jb.dep) setDep(L, jb.dep, code ? 'failed' : 'success');
  L.ev.push({ n: 'job', id: jb.id, name: jb.name, pipe: pipe.id, ref: pipe.ref, status: jb.status, env: jb.env && jb.env.name, runner: r.desc });
}
// mini-shell du conteneur de la tâche
function ciExec(L, J, line) {
  const env = J.env; const ex = s => s.replace(/\$\{?([A-Za-z_]\w*)\}?/g, (m, n) => env[n] != null ? env[n] : '');
  const words = []; const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g; let m; while ((m = re.exec(line))) words.push(m[1] != null ? ex(m[1]) : m[2] != null ? m[2] : ex(m[3]));
  const segs = []; let cur = []; for (const w of words) { if (w === '&&') { segs.push(cur); cur = []; } else cur.push(w); } segs.push(cur);
  let all = []; let code = 0;
  for (const w of segs) { const r = ciCmd(L, J, w); if (r.out) all.push(r.out); code = r.code; if (code) break; }
  return { out: all.join('\n'), code };
}
function ciCmd(L, J, w) {
  const c = w[0], a = w.slice(1); const fs = J.fs; const cwd = J.cwd;
  const run = (k, extra) => { const ctx = mkCtx(Object.assign({ L, fs, cwd, env: J.env, user: 'root', ci: true, reach: J.reach, base: cwd }, extra)); return { ctx }; };
  switch (c) {
    case 'echo': return { out: a.join(' '), code: 0 };
    case 'true': return { code: 0 }; case 'false': return { code: 1 };
    case 'export': return { code: 0 };
    case 'cat': { const s = FS.read(fs, P.join(cwd, a[0])); return s == null ? { out: `cat: ${a[0]}: No such file or directory`, code: 1 } : { out: s.replace(/\n$/, ''), code: 0 }; }
    case 'ls': return { out: FS.ls(fs, P.join(cwd, a.filter(x => !x.startsWith('-'))[0] || '.')).join('\n'), code: 0 };
    case 'ansible-lint': { const ctx = mkCtx({ L, fs, cwd, env: J.env, ci: true }); const res = ansibleLint(ctx, cwd, a.filter(x => !x.startsWith('-'))); const rep = lintReport(res); return { out: rep.text.replace(/^\n/, ''), code: rep.code }; }
    case 'yamllint': { const r = yamllint(fs, cwd, a.filter(x => !x.startsWith('-')), cwd); return { out: r.text, code: a.includes('-s') && r.text ? 2 : r.code }; }
    case 'gitleaks': { const f = gitleaks(fs, cwd); const bytes = Object.values(fs).filter(n => n.t === 'f').reduce((s, n) => s + n.c.length, 0); const rep = gitleaksReport(f, bytes, a.includes('--redact')); const banner0 = a.includes('--no-banner') ? '' : '\n    ○\n    │╲\n    │ ○\n    ○ ░\n    ░    gitleaks\n\n'; return { out: banner0 + rep.text, code: a.includes('--exit-code') ? (f.length ? Number(a[a.indexOf('--exit-code') + 1]) : 0) : rep.code }; }
    case 'ansible-galaxy': { if (a[0] === 'collection' && a[1] === 'install') { const ri = a.indexOf('-r'); const ctx = mkCtx({ L, fs, cwd, env: J.env, ci: true }); let names = []; if (ri >= 0) { let d; try { d = yamlParse(FS.read(fs, P.join(cwd, a[ri + 1])) || '').doc; } catch (e) { return { out: `[ERROR]: Failed to parse the requirements yml at '${a[ri + 1]}'`, code: 1 }; } names = ((d && d.collections) || []).map(x => typeof x === 'string' ? [x, null] : [x.name, x.version]); } else names = a.slice(2).filter(x => !x.startsWith('-')).map(x => x.split(':')); const r = collInstall(fs, ctx.cfg, names, { cwd, home: '/root' }, null); return { out: r.text, code: r.code }; } return { out: 'usage: ansible-galaxy [-h] [--version] [-v] TYPE ...', code: 2 }; }
    case 'ansible-playbook': { const o = parseAnsOpts(a); if (o.err) return { out: o.err, code: 5 }; const { ctx } = run(0, { check: o.check, diff: o.diff, limit: o.limit, tags: o.tags, skip: o.skip, extra: o.extra, inv: o.inv, vaultFile: o.vaultFile ? P.join(cwd, o.vaultFile) : null, syntax: o.syntax, become: o.become }); ctx.p0 = true; if (!o.args[0]) return { out: 'usage: ansible-playbook [-h] ... playbook [playbook ...]\nansible-playbook: error: the following arguments are required: playbook', code: 2 }; const code = runPlaybook(ctx, P.join(cwd, o.args[0])); return { out: ctx.out.join('\n'), code }; }
    case 'ansible': { const o = parseAnsOpts(a); const { ctx } = run(0, { check: o.check, diff: o.diff, inv: o.inv, vaultFile: o.vaultFile ? P.join(cwd, o.vaultFile) : null, become: o.become, becomeUser: o.becomeUser, limit: o.limit }); const code = runAdhoc(ctx, o.args[0] || 'all', o.module || 'ansible.builtin.command', o.margs || ''); return { out: ctx.out.join('\n'), code }; }
    case 'ansible-inventory': { const o = parseAnsOpts(a); const { ctx } = run(0, { inv: o.inv }); const code = inventoryCli(ctx, { graph: a.includes('--graph'), list: a.includes('--list'), pattern: o.args[0] }); return { out: ctx.out.join('\n'), code }; }
    case 'ansible-vault': return { out: 'ERROR! ansible-vault ne doit pas être utilisé dans une tâche de pipeline (aucun terminal interactif).', code: 1 };
    case 'curl': { const url = a.find(x => /^https?:/.test(x)) || ''; const mm = /^https?:\/\/([^/:]+)(\/.*)?$/.exec(url); const hk = mm && hostByAddr(mm[1]); if (!hk || !J.reach(hk)) return { out: `curl: (28) Failed to connect to ${mm ? mm[1] : url} port 80 after 30001 ms: Timeout was reached`, code: 28 }; const r0 = http(L, hk, (mm[2] || '/'), mm[1]); if (r0.err) return { out: `curl: (${r0.err}) ${r0.msg}`, code: r0.err }; if (a.includes('-f') || a.includes('--fail') || a.some(x => /^-\w*f/.test(x))) if (r0.code >= 400) return { out: `curl: (22) The requested URL returned error: ${r0.code}`, code: 22 }; return { out: a.includes('-o') ? String(r0.code) : r0.body.replace(/\n$/, ''), code: 0 }; }
    case 'test': return { code: (a[0] === '-f' ? FS.isFile(fs, P.join(cwd, a[1])) : a[0] === '-n' ? !!a[1] : a[0] === '-z' ? !a[1] : true) ? 0 : 1 };
    case 'sleep': return { code: 0 };
    default: return { out: `/usr/bin/bash: line ${140 + (c || '').length}: ${c}: command not found`, code: 127 };
  }
}
CD.ciExec = ciExec;
// options communes des commandes ansible / ansible-playbook
function parseAnsOpts(a) {
  const o = { args: [], extra: {}, inv: null, tags: null, skip: null };
  for (let k = 0; k < a.length; k++) {
    const x = a[k]; const nx = () => a[++k];
    const eq = /^(--[\w-]+)=(.*)$/.exec(x); const key = eq ? eq[1] : x; const val = () => eq ? eq[2] : nx();
    switch (key) {
      case '-i': case '--inventory': case '--inventory-file': (o.inv = o.inv || []).push(val()); break;
      case '-l': case '--limit': o.limit = val(); break;
      case '-t': case '--tags': o.tags = String(val()).split(','); break;
      case '--skip-tags': o.skip = String(val()).split(','); break;
      case '-C': case '--check': o.check = true; break;
      case '-D': case '--diff': o.diff = true; break;
      case '-b': case '--become': o.become = true; break;
      case '--become-user': o.becomeUser = val(); o.become = true; break;
      case '-K': case '--ask-become-pass': o.askBecome = true; break;
      case '-m': case '--module-name': o.module = val(); break;
      case '-a': case '--args': o.margs = val(); break;
      case '-e': case '--extra-vars': { const v = val(); if (v == null) break; if (v.startsWith('@')) o.extraFile = (o.extraFile || []).concat(v.slice(1)); else if (/^\s*\{/.test(v)) { try { Object.assign(o.extra, JSON.parse(v)); } catch (e) { o.err = `[ERROR]: Invalid extra vars data supplied. '${v}' could not be made into a dictionary`; } } else Object.assign(o.extra, Object.fromEntries(Object.entries(kvParse(v)).filter(([k2]) => k2 !== '_raw_params').map(([k2, v2]) => [k2, scalar(v2)]))); break; }
      case '--vault-password-file': case '--vault-pass-file': o.vaultFile = val(); break;
      case '--vault-id': { const v = val(); o.vaultFile = v.includes('@') ? v.split('@')[1] : v; break; }
      case '-J': case '--ask-vault-pass': case '--ask-vault-password': o.askVault = true; break;
      case '--syntax-check': o.syntax = true; break;
      case '--list-hosts': o.listHosts = true; break;
      case '--list-tasks': o.listTasks = true; break;
      case '--list-tags': o.listTasks = true; break;
      case '-v': case '-vv': case '-vvv': case '-vvvv': o.verbose = x.length - 1; break;
      case '-f': case '--forks': val(); break;
      case '-u': case '--user': o.user = val(); break;
      case '--graph': case '--list': case '--vars': case '--yaml': case '-y': case '--host': if (key === '--host') o.host = val(); break;
      case '--version': o.version = true; break;
      case '-h': case '--help': o.help = true; break;
      default: if (x.startsWith('-') && x.length > 1) { o.err = `usage: ansible-playbook [-h] [--version] [-v] [--private-key PRIVATE_KEY_FILE]\n                        [-u REMOTE_USER] [-c CONNECTION] [-T TIMEOUT] ...\nansible-playbook: error: unrecognized arguments: ${x}`; } else o.args.push(x);
    }
  }
  if (o.user) o.extra.ansible_user = o.user;
  return o;
}
CD.parseAnsOpts = parseAnsOpts;
// --------------------------------------------------------------------- actions sur GitLab (terminal glab, console, push)
function glPush(L, branch, sha, who, opts = {}) {
  const gl = L.gl; const old = gl.refs[branch]; gl.refs[branch] = sha;
  let mr = gl.mrs.find(m => m.src === branch && m.state === 'opened');
  if (!mr && opts.create) mr = mrCreate(L, branch, opts.target || 'main', opts.title || (L.git.objs[sha] || {}).msg.split('\n')[0], opts.desc || '', who, true);
  let pipe = null;
  if (mr) { mr.sha = sha; mr.updated = now(L); if (!opts.noPipe) { pipe = createPipeline(L, branch, sha, 'merge_request_event', mr, who); if (pipe) mr.pipes.push(pipe.id); } }
  else if (!opts.noPipe) pipe = createPipeline(L, branch, sha, 'push', null, who);
  afterPipeline(L, mr, pipe);
  return { mr, pipe, old };
}
function mrCreate(L, src, tgt, title, desc, who, noPipe) {
  const gl = L.gl; const sha = gl.refs[src];
  const mr = { iid: ++gl.seq.mr, title, desc: desc || '', src, tgt, state: 'opened', author: who || 'quentin', at: now(L), updated: now(L), approvals: [], pipes: [], sha, notes: [], removeSource: gl.settings.removeSource };
  gl.mrs.push(mr);
  if (!noPipe) { const p = createPipeline(L, src, sha, 'merge_request_event', mr, who); if (p) mr.pipes.push(p.id); afterPipeline(L, mr, p); }
  L.ev.push({ n: 'mr-create', iid: mr.iid, src, tgt });
  return mr;
}
function afterPipeline(L, mr, pipe) {
  if (!mr || !pipe || !L.gl.autoApprove) return;
  const rev = L.gl.autoApprove; if (pipe.status === 'success' && mr.author !== rev && !mr.approvals.includes(rev)) { mr.approvals.push(rev); mr.notes.push({ who: rev, at: now(L), body: `a approuvé cette requête de fusion`, sys: true }); }
}
const mrPipe = (L, mr) => { const ids = mr.pipes; for (let k = ids.length - 1; k >= 0; k--) { const p = L.gl.pipes.find(x => x.id === ids[k]); if (p && p.sha === mr.sha) return p; } return null; };
CD.mrPipe = mrPipe;
function mrBlockers(L, mr, who) {
  const gl = L.gl; const out = [];
  if (mr.state !== 'opened') out.push('La requête de fusion n\'est pas ouverte.');
  const p = mrPipe(L, mr);
  if (gl.settings.mustSucceed && (!p || p.status !== 'success')) out.push(p ? (p.status === 'failed' ? 'Le pipeline a échoué.' : 'Le pipeline doit réussir.') : 'Aucun pipeline n\'a réussi pour le dernier commit.');
  if (mr.approvals.length < gl.settings.approvals) out.push(`Approbations requises : ${mr.approvals.length} sur ${gl.settings.approvals}.`);
  const role = (gl.members.find(m => m.user === (who || 'quentin')) || {}).role; const r = protRule(L, mr.tgt); if (r && r.merge === 'maintainers' && !/Maintainer|Owner/.test(role || '')) out.push('Tu n\'es pas autorisé à fusionner dans cette branche protégée.');
  const base = G0.base(L, gl.refs[mr.tgt], gl.refs[mr.src]); const mg = G0.merge3(L, base, gl.refs[mr.tgt], gl.refs[mr.src]); if (mg.conf.length) out.push(`Conflits de fusion : ${mg.conf.join(', ')}`);
  return out;
}
function mrMerge(L, iid, who) {
  const gl = L.gl; const mr = gl.mrs.find(m => m.iid === Number(iid)); if (!mr) return { err: '404 Not Found' };
  const bl = mrBlockers(L, mr, who); if (bl.length) return { err: bl.join(' ') };
  const tgt = gl.refs[mr.tgt], src = gl.refs[mr.src]; const base = G0.base(L, tgt, src); const mg = G0.merge3(L, base, tgt, src);
  L.clock = (L.clock || 0) + 60;
  const msg = `Merge branch '${mr.src}' into '${mr.tgt}'\n\n${mr.title}\n\nSee merge request infra/serveurs!${mr.iid}`;
  const sha = G0.commit(L, msg, who || 'quentin', mg.tree, [tgt, src]);
  gl.refs[mr.tgt] = sha; mr.state = 'merged'; mr.mergedBy = who || 'quentin'; mr.mergeSha = sha; mr.mergedAt = now(L); mr.pipeAtMerge = (mrPipe(L, mr) || {}).status || null; mr.approvalsAtMerge = mr.approvals.slice();
  if (mr.removeSource) delete gl.refs[mr.src];
  const pipe = createPipeline(L, mr.tgt, sha, 'push', null, who || 'quentin');
  L.ev.push({ n: 'mr-merge', iid: mr.iid, sha, pipe: pipe && pipe.id });
  return { mr, sha, pipe };
}
function mrApprove(L, iid, who) { const mr = L.gl.mrs.find(m => m.iid === Number(iid)); if (!mr) return { err: '404 Not Found' }; if (mr.author === who && L.gl.settings.preventAuthor) return { err: '401 Unauthorized' }; if (mr.approvals.includes(who)) return { err: '401 Unauthorized' }; mr.approvals.push(who); mr.notes.push({ who, at: now(L), body: 'a approuvé cette requête de fusion', sys: true }); return { mr }; }
CD.glPush = glPush; CD.mrCreate = mrCreate; CD.mrMerge = mrMerge; CD.mrApprove = mrApprove; CD.mrBlockers = mrBlockers;
// lancer une tâche manuelle, relancer une tâche, approuver un déploiement
function jobPlay(L, id, who) {
  const x = jobById(L, id); if (!x) return { err: '404 Job Not Found' }; const { pipe, job } = x;
  if (job.status !== 'manual') return { err: `400 Bad request - Unplayable Job` };
  const d0 = job.dep && depById(L, job.dep); const pe0 = job.env && L.gl.protEnvs.find(p => p.name === job.env.name);
  if (d0 && pe0 && pe0.required > 0 && d0.dep.status === 'created' && d0.dep.approvals.filter(a => a.status === 'approved').length < pe0.required) { d0.dep.required = pe0.required; d0.dep.status = 'blocked'; }
  if (d0 && d0.dep.status === 'blocked' && L.gl.deployApprover && L.gl.deployApprover !== d0.dep.user && !d0.dep.approvals.some(a => a.user === L.gl.deployApprover)) { depApprove(L, d0.dep.id, L.gl.deployApprover, 'approved'); L.gl.events.push({ at: now(L), who: L.gl.deployApprover, text: `a approuvé le déploiement #${d0.dep.iid} vers ${d0.dep.env}` }); }
  if (job.env) { const pe = L.gl.protEnvs.find(p => p.name === job.env.name); const role = (L.gl.members.find(m => m.user === (who || 'quentin')) || {}).role || ''; if (pe && pe.deploy === 'maintainers' && !/Maintainer|Owner/.test(role)) return { err: `403 Forbidden - You are not authorized to deploy to the protected environment "${job.env.name}".` }; const d = job.dep && depById(L, job.dep); if (d && d.dep.required > d.dep.approvals.length) return { err: `This job deploys to the protected environment "${job.env.name}", which requires approvals. You can approve or reject the deployment on the deployment details page.`, approval: true }; }
  job.status = 'created'; job.when = 'on_success'; job.playedBy = who || 'quentin';
  runJob(L, pipe, job); advance(L, pipe);
  return { job, pipe };
}
function jobRetry(L, id, who) {
  const x = jobById(L, id); if (!x) return { err: '404 Job Not Found' }; const { pipe, job } = x;
  if (!['failed', 'success', 'canceled'].includes(job.status)) return { err: '403 Forbidden - Job is not retryable' };
  const nj = Object.assign(clone(job), { id: ++L.gl.seq.job, status: 'created', log: '', retried: false, runner: null, when: 'on_success' }); job.retried = true;
  pipe.jobs.splice(pipe.jobs.indexOf(job) + 1, 0, nj);
  if (nj.env) mkDeployment(L, pipe, nj);
  const d = nj.dep && depById(L, nj.dep); if (d && d.dep.status === 'blocked') { nj.status = 'manual'; pipeStatus(pipe); return { job: nj, pipe, blocked: true }; }
  runJob(L, pipe, nj); advance(L, pipe);
  return { job: nj, pipe };
}
function depApprove(L, id, who, status) {
  const x = depById(L, id); if (!x) return { err: '404 Not Found' }; const d = x.dep;
  if (d.status !== 'blocked') return { err: `400 Bad request - Deployment is not blocked` };
  const pe = L.gl.protEnvs.find(p => p.name === d.env); const role = (L.gl.members.find(m => m.user === who) || {}).role || '';
  if (pe && pe.approvers === 'maintainers' && !/Maintainer|Owner/.test(role)) return { err: '403 Forbidden - You do not have permission to approve this deployment' };
  if (d.user === who && !L.gl.settings.triggererApproves) return { err: '400 Bad request - You cannot approve your own deployment. This configuration can be adjusted in the protected environment settings.' };
  if (d.approvals.some(a => a.user === who)) return { err: '400 Bad request - You have already approved this deployment' };
  d.approvals.push({ user: who, status: status || 'approved', at: now(L) });
  if (status === 'rejected') { d.status = 'canceled'; const j = jobById(L, d.job); if (j) { j.job.status = 'canceled'; pipeStatus(j.pipe); } return { dep: d }; }
  if (d.approvals.filter(a => a.status === 'approved').length >= d.required) d.status = 'created';
  L.ev.push({ n: 'dep-approve', id: d.id, env: d.env, who });
  return { dep: d };
}
CD.jobPlay = jobPlay; CD.jobRetry = jobRetry; CD.depApprove = depApprove;

// ===================================================================== monde initial et dépôt de base
const BASE_FILES = {
  'README.md': '# infra-serveurs\n\nAutomatisation des serveurs d\'Aurora (billetterie web, PostgreSQL, serveur de fichiers) avec Ansible.\nLivraison par pipeline GitLab CI : toute modification passe par une requête de fusion relue.\n\n- `inventaires/` : un inventaire par environnement (recette, prod)\n- `playbooks/` : un playbook par service\n- `roles/` : rôles maison\n- `collections/requirements.yml` : collections Ansible Galaxy nécessaires\n\nContact : équipe infrastructure (Quentin, Sofiane).\n',
  'ansible.cfg': '[defaults]\ninventory = inventaires/recette/hosts.yml\nroles_path = roles\ncollections_path = ~/.ansible/collections\ninterpreter_python = auto_silent\nforks = 10\nretry_files_enabled = False\n\n[ssh_connection]\npipelining = True\n',
  '.gitignore': '*.retry\n.vault_pass*\n.ansible/\n__pycache__/\n',
  '.yamllint': '---\nextends: default\n\nrules:\n  line-length:\n    max: 160\n  document-start: disable\n  comments-indentation: disable\n  truthy:\n    allowed-values: ["true", "false"]\n    check-keys: false\n',
};
CD.BASE_FILES = BASE_FILES;
function world() {
  const L = { v: 1, fs: {}, H: {}, env: {}, ev: [], clock: 0, vault: {}, vseq: 0, runs: 0 };
  const w = (p, c, m) => FS.write(L.fs, p, c, m);
  w(HOME + '/.bashrc', '# ~/.bashrc\nexport EDITOR=nano\nexport PATH="$HOME/.local/bin:$PATH"\nalias ll=\'ls -alF\'\n');
  w(HOME + '/.gitconfig', '[user]\n\tname = Quentin L.\n\temail = quentin@aurora-sport.fr\n[init]\n\tdefaultBranch = main\n[pull]\n\tff = only\n');
  w(HOME + '/.ssh/id_ed25519.pub', 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK3q0b7mWZ1sVq8yJ4bJ1x7T2r9d0aQn3mE5uX8pL2cF ansible@aurora\n');
  w(HOME + '/.ssh/config', 'Host *.aurora.local 10.10.* 10.20.*\n  User ansible\n  IdentityFile ~/.ssh/id_ed25519\n', '0600');
  w(HOME + '/.config/glab-cli/config.yml', 'git_protocol: ssh\nhosts:\n  gitlab.aurora.local:\n    api_protocol: https\n    api_host: gitlab.aurora.local\n    token: "*****"\n    user: quentin\n', '0600');
  for (const h of Object.keys(HOSTS)) L.H[h] = newHost(h);
  aptInstall(L.H['pg-recette'], 'postgresql'); aptInstall(L.H['pg-recette'], 'python3-psycopg2'); L.H['pg-recette'].pg.roles.billetterie = { pw: 'Rct-4f9!kq2x' }; L.H['pg-recette'].pg.dbs.billetterie = 'billetterie';
  aptInstall(L.H.pg01, 'postgresql'); aptInstall(L.H.pg01, 'python3-psycopg2'); L.H.pg01.pg.roles.billetterie = { pw: PGPW }; L.H.pg01.pg.dbs.billetterie = 'billetterie';
  // production : installée à la main il y a deux ans, les deux frontaux ont divergé
  for (const h of ['web01', 'web02']) { const H = L.H[h]; aptInstall(H, 'nginx'); FS.write(H.fs, '/var/www/billetterie/index.html', 'Billetterie Aurora\n'); }
  FS.write(L.H.web01.fs, '/etc/nginx/sites-available/billetterie', 'server {\n\tlisten 80;\n\tserver_name billetterie.aurora-sport.fr;\n\troot /var/www/billetterie;\n\tindex index.html;\n}\n');
  L.H.web01.fs['/etc/nginx/sites-enabled/billetterie'] = { t: 'l', to: '/etc/nginx/sites-available/billetterie' };
  FS.write(L.H.web02.fs, '/etc/nginx/sites-available/billetterie', 'server {\n\tlisten 80;\n\tserver_name billetterie.aurora-sport.fr www.billetterie-aurora.fr;\n\troot /var/www/billetterie;\n\tclient_max_body_size 50m;\n}\n');
  L.H.web02.fs['/etc/nginx/sites-enabled/billetterie'] = { t: 'l', to: '/etc/nginx/sites-available/billetterie' };
  for (const h of ['web01', 'web02']) L.H[h].live = nginxLoad(L.H[h]).sites;
  gitInit(L, BASE_FILES, 'Initialisation du dépôt infra-serveurs', 'quentin', T0 - 86400 * 3);
  glInit(L);
  return L;
}
CD.world = world;
// application silencieuse d'un playbook pendant la préparation d'une mission (même moteur que le terminal)
function converge(L, playbook, o = {}) {
  const ctx = mkCtx(Object.assign({ L, fs: L.fs, cwd: REPO, env: {}, user: 'quentin' }, o)); const code = runPlaybook(ctx, P.join(REPO, playbook));
  L.ev = []; L.runs = 0; return { code, out: ctx.out.join('\n') };
}
CD.converge = converge;
function writeRepo(L, files) { for (const [rel, c] of Object.entries(files)) { if (c == null) FS.rm(L.fs, REPO + '/' + rel, true); else FS.write(L.fs, REPO + '/' + rel, c); } }
CD.writeRepo = writeRepo;
// commit + publication sur GitLab sans pipeline (historique des scénarios)
function histCommit(L, files, msg, who, o = {}) { const sha = gitCommitFiles(L, files, msg, who, o); if (L.git.branch === 'main') { L.gl.refs.main = sha; L.git.rt['origin/main'] = sha; } return sha; }
CD.histCommit = histCommit;

// ===================================================================== API des objectifs (prédicats c(L, api))
const api = {
  file: (L, rel) => FS.read(L.fs, rel.startsWith('/') ? rel : REPO + '/' + rel),
  exists: (L, rel) => FS.exists(L.fs, rel.startsWith('/') ? rel : REPO + '/' + rel),
  yaml: (L, rel) => { const s = api.file(L, rel); if (s == null || isVault(s)) return null; try { return yamlParse(s).doc; } catch (e) { return null; } },
  H: (L, h) => L.H[h],
  http: (L, h, path, host) => http(L, h, path || '/', host),
  ok200: (L, h, path, host) => { const r = http(L, h, path || '/', host); return !r.err && r.code === 200; },
  ev: (L, n, f) => (L.ev || []).some(e => e.n === n && (!f || f(e))),
  evs: (L, n, f) => (L.ev || []).filter(e => e.n === n && (!f || f(e))),
  head: L => G0.head(L),
  tree: (L, sha) => G0.tree(L, sha || G0.head(L)),
  status: L => G0.status(L),
  clean: L => { const s = G0.status(L); return !s.staged.length && !s.unstaged.length && !s.untracked.length; },
  committed: (L, rel, re) => { const t = G0.tree(L, G0.head(L)); return rel in t && (!re || re.test(t[rel])); },
  remote: (L, ref) => L.gl.refs[ref] || null,
  remoteTree: (L, ref) => G0.tree(L, L.gl.refs[ref || 'main']),
  pipes: (L, f) => L.gl.pipes.filter(p => !f || f(p)),
  lastPipe: (L, ref, f) => { const ps = L.gl.pipes.filter(p => p.ref === ref && (!f || f(p))); return ps[ps.length - 1] || null; },
  job: (p, name) => p ? p.jobs.filter(j => j.name === name).slice(-1)[0] || null : null,
  mr: (L, f) => L.gl.mrs.filter(m => !f || f(m)).slice(-1)[0] || null,
  mrPipe: (L, mr) => mrPipe(L, mr),
  v: (L, key) => L.gl.vars.find(x => x.key === key) || null,
  env: (L, n) => L.gl.envs[n] || null,
  lastDep: (L, n, st) => { const e = L.gl.envs[n]; if (!e) return null; const d = e.deps.filter(x => !st || x.status === st); return d[d.length - 1] || null; },
  protEnv: (L, n) => L.gl.protEnvs.find(p => p.name === n) || null,
  runner: (L, desc) => L.gl.runners.find(r => r.desc === desc) || null,
  prot: (L, ref) => protRule(L, ref),
  lint: (L, targets) => { const ctx = mkCtx({ L, fs: L.fs, cwd: REPO }); return ansibleLint(ctx, REPO, targets).matches; },
  lintTree: (L, sha) => { const fs = {}; const W = '/builds/infra/serveurs'; for (const [rel, c] of Object.entries(G0.tree(L, sha))) FS.write(fs, W + '/' + rel, c); const ctx = mkCtx({ L, fs, cwd: W }); return ansibleLint(ctx, W).matches; },
  leaks: (L, sha) => { if (!sha) return gitleaks(L.fs, REPO).filter(f => !ignored(L, f.file)); const fs = {}; for (const [rel, c] of Object.entries(G0.tree(L, sha))) FS.write(fs, '/w/' + rel, c); return gitleaks(fs, '/w'); },
  vaultPlain: (L, rel, pw, sha) => { const s = sha ? G0.tree(L, sha)[rel] : api.file(L, rel); if (!s || !isVault(s)) return null; try { return vaultDecrypt(L, s, [pw]); } catch (e) { return null; } },
  isVault: s => isVault(s),
  inv: (L, rel) => { const ctx = mkCtx({ L, fs: L.fs, cwd: REPO }); const inv = loadInventory(ctx, [rel]); return { inv, warns: ctx.warns, hostVars: h => { try { return hostVars(ctx, inv, h, REPO + '/playbooks').vars; } catch (e) { return null; } } }; },
  ci: (L, src) => ciLoad(src),
  coll: (L, n) => FS.isDir(L.fs, `${HOME}/.ansible/collections/ansible_collections/${n.replace('.', '/')}`),
  nginxOk: (L, h) => !nginxLoad(L.H[h]).err,
  svcUp: (L, h, s) => !!(L.H[h].svc[s] && L.H[h].svc[s].active === 'active'),
  winSvc: (L, n) => L.H['srv-fichiers01'].svc[n.toLowerCase()] || null,
};
CD.api = api;

// ===================================================================== cycle de vie (contrat G.ENGINE)
function createLab(spec) {
  const L = world(); L.lab = spec.id;
  if (spec.setup) spec.setup(L, CD);
  L.ev = []; L.R = {}; L.seen = {}; L.ui = { route: spec.route || 'projet' }; L.term = {}; L.runs = 0;
  L.clock = Math.max(L.clock || 0, 3600 * 7);
  return L;
}
// les arbres git répètent les mêmes contenus de commit en commit : on les mutualise dans un réservoir au moment de la sauvegarde
function snapshot(L) {
  const pool = [], idx = new Map(); const ref = c => { if (typeof c !== 'string' || c.length < 48) return c; let i = idx.get(c); if (i == null) { i = pool.length; pool.push(c); idx.set(c, i); } return { $b: i }; };
  const mapT = t => { const o = {}; for (const k of Object.keys(t || {})) o[k] = ref(t[k]); return o; };
  const git = Object.assign({}, L.git, { index: mapT(L.git.index), objs: {} }); for (const [k, v] of Object.entries(L.git.objs)) git.objs[k] = Object.assign({}, v, { tree: mapT(v.tree) });
  const o = Object.assign({}, L, { R: {}, git, $pool: pool }); return JSON.stringify(o);
}
function unpool(L) { const pool = L.$pool; if (!pool) return L; const de = t => { const o = {}; for (const k of Object.keys(t || {})) { const v = t[k]; o[k] = v && typeof v === 'object' && v.$b != null ? pool[v.$b] : v; } return o; }; L.git.index = de(L.git.index); for (const v of Object.values(L.git.objs)) v.tree = de(v.tree); delete L.$pool; return L; }
function restore(spec, snap) { let L; try { L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); } catch (e) { return createLab(spec); } if (!L || L.lab !== spec.id || !L.fs || !L.gl || !L.git) return createLab(spec); unpool(L); L.R = {}; L.ev = L.ev || []; L.ui = L.ui || {}; L.term = L.term || {}; return L; }
CD.createLab = createLab; CD.snapshot = snapshot; CD.restore = restore;
})(typeof window !== 'undefined' ? window : globalThis);
