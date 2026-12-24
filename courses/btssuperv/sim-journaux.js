/* Uptime · Superviser (BTS SIO SISR) — simulateur, partie 5 : les journaux qui voyagent.
   rsyslog 8.2504 (modules, entrées UDP et TCP, sélecteurs, modèles, filtres, envoi vers un autre serveur), logger, logrotate 3.22.
   Chaque ligne écrite dans le journal d'une machine passe par ses règles rsyslog, puis par celles du serveur qui la reçoit. */
(function (G) {
'use strict';
const X = G.BSU;
const { BIN, C, KINDS, PK, PRIO, SBIN, basename, can, dirname, fmt, globRe, hash, isRoot, kids, loc, lines, mkProc, node, opts, p2, pkg, pw, readFile, real, gr, svcOf, norm } = X._;
const { ev, joint, target, resolve, svcOn, nameOf, doc, lc, conf, isIp } = X, jlog = X.jlog;

const FAC = ['kern', 'user', 'mail', 'daemon', 'auth', 'syslog', 'lpr', 'news', 'uucp', 'cron', 'authpriv', 'ftp', 'ntp', 'security', 'console', 'solaris-cron', 'local0', 'local1', 'local2', 'local3', 'local4', 'local5', 'local6', 'local7'];
const SEV = PRIO, ALIAS_SEV = { error: 'err', warn: 'warning', panic: 'emerg' }; X.FAC = FAC; X.SEV = SEV;
const facOf = (id, o) => o && o.fac ? o.fac : id === 'kernel' ? 'kern' : /^(sudo|su|login|passwd|useradd|userdel|usermod)$/.test(id) ? 'authpriv' : /^sshd/.test(id) ? 'auth' : id === 'CRON' || id === 'cron' ? 'cron' : /^(systemd|snmpd|nginx|centengine|ifup|rsyslogd|materiel|chronyd)/.test(id) || /^systemd/.test(id) ? (id === 'rsyslogd' ? 'syslog' : 'daemon') : 'user';
const iso = t => { const d = loc(t); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${fmt.hms(t)}.${String(100000 + hash(String(t)) % 899999)}+01:00`; };
const ligne = m => `${iso(m.t)} ${m.host} ${m.tag}${m.pid != null ? `[${m.pid}]` : ''}: ${m.msg}`;
X.ligneSyslog = ligne;

// ===================================================================== lecture de la configuration
const RCONF = '/etc/rsyslog.conf', V = '8.2504.0';
const MODS = ['imuxsock', 'imklog', 'imudp', 'imtcp', 'imfile', 'immark', 'imjournal', 'omfwd', 'omfile', 'omusrmsg', 'mmjsonparse'];
function rparse(H) {
  const o = { mods: [], inputs: [], tpl: {}, rules: [], sets: {}, err: [], own: { u: 'root', g: 'root', m: 0o644 } }; const E = (f, l, m, n = 2207) => { o.err.push(`rsyslogd: error during parsing file ${f}, on or before line ${l}: ${m} [v${V} try https://www.rsyslog.com/e/${n} ]`); };
  const attrs = s => { const r = {}; for (const m of s.matchAll(/([\w.$-]+)\s*=\s*"((?:[^"\\]|\\.)*)"/g)) r[lc(m[1])] = m[2]; return r; };
  function action(a, f, l) {
    a = a.trim(); if (!a) { E(f, l, 'no action defined'); return null; } if (a === 'stop' || a === '~') return { k: 'stop' }; let m;
    if ((m = /^(@@?)(?:\([^)]*\))?(\[[^\]]+\]|[\w.-]+)(?::(\d+))?(?:;(\w+))?$/.exec(a))) return { k: 'fwd', tcp: m[1] === '@@', host: m[2].replace(/[[\]]/g, ''), port: +(m[3] || 514) };
    if ((m = /^-?\?(\w+)(?:;\w+)?$/.exec(a))) { return { k: 'dyn', tpl: m[1], f, l }; } if ((m = /^-?(\/[^\s;]+)(?:;\w+)?$/.exec(a))) return { k: 'file', p: m[1] }; if (/^:omusrmsg:|^\*$|^[a-z]\w*(,[a-z]\w*)*$/.test(a)) return { k: 'usr' };
    if ((m = /^action\s*\(([\s\S]*)\)$/.exec(a))) { const t = attrs(m[1]); if (t.type === 'omfile') { if (t.dynafile) return { k: 'dyn', tpl: t.dynafile, f, l }; if (t.file) return { k: 'file', p: t.file }; E(f, l, "parameter 'file' required but not specified"); return null; } if (t.type === 'omfwd') { if (!t.target) { E(f, l, "parameter 'target' required but not specified"); return null; } return { k: 'fwd', tcp: lc(t.protocol || 'udp') === 'tcp', host: t.target, port: +(t.port || 514), q: !!t['queue.type'] }; } if (t.type === 'omusrmsg') return { k: 'usr' }; E(f, l, `module name '${t.type || ''}' is unknown`, 2209); return null; }
    E(f, l, `syntax error on token '${a.split(/\s+/)[0]}'`); return null;
  }
  function selector(s, f, l) { const parts = s.split(';').map(p => { const i = p.lastIndexOf('.'); if (i < 0) return null; const fs = p.slice(0, i).split(','), pr = p.slice(i + 1); let op = '>=', v = pr; if (v[0] === '!') { op = '!'; v = v.slice(1); } if (v[0] === '=') { op = op === '!' ? '!=' : '='; v = v.slice(1); } v = ALIAS_SEV[lc(v)] || lc(v); if (fs.some(x => x !== '*' && !FAC.includes(x) && x !== 'security') || !(v === '*' || v === 'none' || SEV.includes(v))) return null; return { fs, op, v }; }); if (parts.some(p => !p)) { E(f, l, `unknown priority name "${s.split('.').pop()}"`, 3000); return null; } return { sel: parts }; }
  function load(p, set) {
    const n = node(H, p); if (!n) return; const L2 = (n.c || '').split('\n'); let last = null;
    const push = (r, cur) => { cur.push(r); };
    function block(i, cur, inner) { // lit des instructions jusqu'à la fin, ou jusqu'à « } »
      for (; i < L2.length; i++) { let l = L2[i].replace(/^\s*#.*/, '').trim(), l0 = i + 1; if (!l) continue; if (inner && l === '}') return i;
        while (/^(module|input|template|global|action|include|ruleset|main_queue)\s*\(/.test(l) && (l.match(/\(/g) || []).length > (l.match(/\)/g) || []).length && i + 1 < L2.length) l += ' ' + L2[++i].replace(/^\s*#.*/, '').trim();
        l = l.replace(/\s+#.*$/, ''); let m;
        if ((m = /^module\s*\((.*)\)$/.exec(l))) { const t = attrs(m[1]); if (!t.load) { E(p, l0, "parameter 'load' required but not specified"); continue; } if (!MODS.includes(t.load)) { E(p, l0, `could not load module '${t.load}'`, 2066); continue; } o.mods.push(t.load); continue; }
        if ((m = /^\$ModLoad\s+(\S+)$/i.exec(l))) { const k = m[1].replace(/\.so$/, ''); if (!MODS.includes(k)) { E(p, l0, `could not load module '${k}'`, 2066); continue; } o.mods.push(k); continue; }
        if ((m = /^input\s*\((.*)\)$/.exec(l))) { const t = attrs(m[1]); if (!o.mods.includes(t.type)) { E(p, l0, `input module name '${t.type || ''}' is unknown`, 2209); continue; } if (/^im(udp|tcp)$/.test(t.type)) { if (!/^\d+$/.test(t.port || '')) { E(p, l0, `${t.type}: parameter 'port' ${t.port ? 'is invalid' : 'required but not specified'}`); continue; } o.inputs.push({ tcp: t.type === 'imtcp', port: +t.port, set: t.ruleset || null }); } continue; }
        if ((m = /^\$(UDPServerRun|InputTCPServerRun)\s+(\d+)$/i.exec(l))) { const tcp = /tcp/i.test(m[1]); if (!o.mods.includes(tcp ? 'imtcp' : 'imudp')) { E(p, l0, `invalid or yet-unknown config file command '${m[1]}' - have you forgotten to load a module?`, 3003); continue; } o.inputs.push({ tcp, port: +m[2] }); continue; }
        if ((m = /^template\s*\((.*)\)$/.exec(l))) { const t = attrs(m[1]); if (!t.name || t.string == null) { E(p, l0, `parameter '${t.name ? 'string' : 'name'}' required but not specified`); continue; } o.tpl[t.name] = t.string; continue; } if ((m = /^\$template\s+(\w+)\s*,\s*"([^"]*)"/i.exec(l))) { o.tpl[m[1]] = m[2]; continue; }
        if ((m = /^include\s*\((.*)\)$/.exec(l)) || (m = /^\$IncludeConfig\s+(\S+)$/i.exec(l))) { const pat = m[1].includes('=') ? attrs(m[1]).file : m[1]; const d = dirname(pat || '/'), re = globRe(basename(pat || '')); for (const k of kids(H, d).sort()) if (re.test(k)) load(d + '/' + k, cur); continue; }
        if ((m = /^ruleset\s*\((.*)\)\s*\{?\s*$/.exec(l))) { const t = attrs(m[1]), r = []; if (!l.endsWith('{')) { i++; } i = block(i + 1, r, true); o.sets[t.name] = r; continue; }
        if (/^(global|main_queue)\s*\(/.test(l)) continue;
        if ((m = /^\$(\w+)\s+(.*)$/.exec(l))) { const k = lc(m[1]); if (k === 'filegroup') o.own.g = m[2]; else if (k === 'fileowner') o.own.u = m[2]; else if (k === 'filecreatemode') o.own.m = parseInt(m[2], 8); else if (!/^(dircreatemode|umask|workdirectory|actionfiledefaulttemplate|privdropto\w+|repeatedmsgreduction|actionqueue\w+|actionresumeretrycount|maxmessagesize)$/.test(k)) E(p, l0, `invalid or yet-unknown config file command '${m[1]}' - have you forgotten to load a module?`, 3003); continue; }
        if ((m = /^&\s*(.*)$/.exec(l))) { if (!last) { E(p, l0, 'syntax error on token \'&\''); continue; } const a = action(m[1], p, l0); if (a) last.act.push(a); continue; }
        if ((m = /^if\s+(.*?)\s+then\s*(.*)$/i.exec(l))) { const x = expr(m[1]); if (x.err) { E(p, l0, x.err); continue; } if (m[2] === '{' || m[2] === '') { const r = []; if (m[2] === '') { i++; if (!/^\s*\{\s*$/.test(L2[i] || '')) { E(p, i + 1, 'syntax error on token \'then\''); continue; } } i = block(i + 1, r, true); if (i >= L2.length) E(p, L2.length, 'syntax error on token \'EOF\''); last = { x, sub: r, act: [] }; push(last, cur); } else if (/^\{.*\}$/.test(m[2])) { last = { x, act: m[2].slice(1, -1).split(/\s{2,}|;\s*/).map(z => z.trim()).filter(Boolean).map(z => action(z, p, l0)).filter(Boolean) }; push(last, cur); } else { const a = action(m[2], p, l0); if (a) { last = { x, act: [a] }; push(last, cur); } } continue; }
        if ((m = /^:([\w-]+)\s*,\s*(!?)(isequal|contains|startswith|regex)\s*,\s*"([^"]*)"\s+(.*)$/.exec(l))) { const a = action(m[5], p, l0); if (a) { last = { x: { t: 'cmp', v: '$' + m[1], op: m[3] === 'isequal' ? '==' : m[3], s: m[4], not: !!m[2] }, act: [a] }; push(last, cur); } continue; }
        if (l === 'stop' || l === '~' || /^action\s*\(/.test(l)) { const a = action(l, p, l0); if (a) { last = { act: [a] }; push(last, cur); } continue; }
        if ((m = /^(\S+)\s+(\S.*)$/.exec(l)) && m[1].includes('.')) { const s = selector(m[1], p, l0), a = s && action(m[2], p, l0); if (s && a) { last = { sel: s.sel, act: [a] }; push(last, cur); } continue; }
        E(p, l0, `syntax error on token '${l.split(/\s+/)[0]}'`); }
      return i; }
    block(0, set, false);
  }
  load(RCONF, o.rules); const all = r => r.flatMap(x => [...x.act, ...(x.sub ? all(x.sub) : [])]); for (const a of [...all(o.rules), ...Object.values(o.sets).flatMap(all)]) if (a.k === 'dyn' && o.tpl[a.tpl] == null) E(a.f, a.l, `Could not find template 1 '${a.tpl}' - action disabled`, 3003);
  return o;
}
X.rsyslogParse = rparse;
// expressions des « if » : $propriété == 'texte', contains, startswith, and, or, not, parenthèses
function expr(s) {
  const tk = s.match(/\(|\)|==|!=|<=|>=|<|>|'[^']*'|"[^"]*"|\$[!\w.-]+|\w+/g) || []; let i = 0;
  const or = () => { let a = and(); while (lc(tk[i]) === 'or') { i++; a = { t: 'or', a, b: and() }; } return a; }, and = () => { let a = un(); while (lc(tk[i]) === 'and') { i++; a = { t: 'and', a, b: un() }; } return a; };
  const un = () => { if (lc(tk[i]) === 'not') { i++; return { t: 'not', a: un() }; } if (tk[i] === '(') { i++; const a = or(); if (tk[i++] !== ')') throw 0; return a; } const v = tk[i++], op = lc(tk[i++]), x = tk[i++]; if (!/^\$/.test(v || '') || !['==', '!=', '<=', '>=', '<', '>', 'contains', 'startswith', 'isequal'].includes(op) || x == null) throw 0; return { t: 'cmp', v, op, s: x.replace(/^['"]|['"]$/g, '') }; };
  try { const r = or(); if (i < tk.length) throw 0; return r; } catch (e) { return { err: `syntax error on token '${tk[Math.max(0, i - 1)] || 'then'}'` }; }
}
const prop = (m, k) => ({ 'fromhost-ip': m.ip, fromhost: m.fh, hostname: m.host, source: m.host, programname: m.tag, syslogtag: m.tag + (m.pid != null ? `[${m.pid}]:` : ':'), msg: ' ' + m.msg, rawmsg: m.msg, syslogseverity: m.sev, 'syslogseverity-text': SEV[m.sev], syslogfacility: FAC.indexOf(m.fac), 'syslogfacility-text': m.fac, inputname: m.input })[lc(k).replace(/^\$/, '')];
function vrai(x, m) { if (x.t === 'or') return vrai(x.a, m) || vrai(x.b, m); if (x.t === 'and') return vrai(x.a, m) && vrai(x.b, m); if (x.t === 'not') return !vrai(x.a, m); const v = prop(m, x.v), n = /^-?\d+$/.test(x.s) ? +x.s : NaN; let r; switch (x.op) { case '==': r = String(v) === x.s; break; case '!=': r = String(v) !== x.s; break; case '<=': r = v <= n; break; case '>=': r = v >= n; break; case '<': r = v < n; break; case '>': r = v > n; break; case 'contains': r = String(v).includes(x.s); break; case 'startswith': r = String(v).trimStart().startsWith(x.s); break; default: r = String(v) === x.s; } return x.not ? !r : r; }
const selOk = (sel, m) => { let r = false; for (const p of sel) { if (!p.fs.includes('*') && !p.fs.includes(m.fac)) continue; const n = SEV.indexOf(p.v); if (p.v === 'none') r = false; else if (p.op === '!') { if (m.sev <= n) r = false; } else if (p.v === '*' || (p.op === '=' ? m.sev === n : p.op === '!=' ? m.sev !== n : m.sev <= n)) r = true; } return r; };
X.selOk = (txt, fac, sev) => selOk(txt.split(';').map(p => { const i = p.lastIndexOf('.'); return { fs: p.slice(0, i).split(','), op: '>=', v: p.slice(i + 1) }; }), { fac, sev });
const rendre = (tpl, m) => { const d = loc(m.t); return tpl.replace(/%([^%]+)%/g, (z, k0) => { const k = lc(k0.split(':')[0]); return k === '$year' ? d.getUTCFullYear() : k === '$month' ? p2(d.getUTCMonth() + 1) : k === '$day' ? p2(d.getUTCDate()) : prop(m, k) != null ? String(prop(m, k)) : ''; }); };

// ===================================================================== un message traverse les règles d'une machine
function ecrire(L, H, p, m, own) {
  if (X._.mountOf && X.disk.diskFull(L, H, p, 'root')) return; let d = dirname(p); const mk = []; while (d !== '/' && !H.fs[real(H, d) || d]) { mk.push(d); d = dirname(d); } for (const x of mk.reverse()) H.fs[x] = { t: 'd', m: 0o755, u: 0, g: (gr(H, own.g) || { gid: 0 }).gid, mt: L.now };
  const r = real(H, p) || p; let n = H.fs[r]; if (n && n.t !== 'f') return; if (!n) n = H.fs[r] = { t: 'f', m: own.m, u: (pw(H, own.u) || { uid: 0 }).uid, g: (gr(H, own.g) || { gid: 0 }).gid, c: '', mt: L.now }; const s = ligne(m) + '\n'; if (n.sz != null) { n.sz += s.length; } n.c = (n.c || '') + s; if (n.c.length > 120000) n.c = n.c.slice(n.c.indexOf('\n', 30000) + 1); n.mt = m.t;
}
function traiter(L, H, m, set, depth = 0) {
  const cfg = H.rsl; if (!cfg || depth > 3) return; const run = rules => { for (const r of rules) { if (r.sel ? !selOk(r.sel, m) : r.x ? !vrai(r.x, m) : false) continue; if (r.sub && run(r.sub) === 'stop') return 'stop'; for (const a of r.act) { if (a.k === 'stop') return 'stop'; if (a.k === 'file') ecrire(L, H, a.p, m, cfg.own); else if (a.k === 'dyn' && cfg.tpl[a.tpl] != null) ecrire(L, H, rendre(cfg.tpl[a.tpl], m), m, cfg.own); else if (a.k === 'fwd') envoyer(L, H, a, m, depth); } } };
  run(set && cfg.sets[set] ? cfg.sets[set] : cfg.rules);
}
// envoi vers un autre serveur ; renvoie vrai si quelqu'un écoute là-bas
function envoyer(L, D, a, m, depth = 0) { const ip = isIp(a.host) ? a.host : D.os === 'debian' ? (resolve(L, D, a.host) || {}).ip : null; if (!ip || !joint(L, D, ip)) return false; const T = target(L, D, ip); if (!T || T === D || T.os !== 'debian' || !svcOn(T, 'rsyslog')) return false; const i = T.rsl.inputs.find(x => x.port === a.port && x.tcp === a.tcp); if (!i) return false; if (m) traiter(L, T, Object.assign({}, m, { ip: conf(L, D).ip, fh: D.name, input: i.tcp ? 'imtcp' : 'imudp' }), i.set, depth + 1); return true; }
X.syslogEnvoi = envoyer;
X.onLog = (L, H, e, o) => { if (!H.rsl || !svcOn(H, 'rsyslog')) return; traiter(L, H, { t: e.t, host: H.name, tag: e.ident, pid: e.pid, msg: e.msg, sev: e.prio, fac: facOf(e.ident, o), ip: '127.0.0.1', fh: H.name, input: 'imuxsock' }); };

// ===================================================================== paquet, service, commandes
const RSDEF = `# /etc/rsyslog.conf configuration file for rsyslog
#
# For more information install rsyslog-doc and see
# /usr/share/doc/rsyslog-doc/html/configuration/index.html


#################
#### MODULES ####
#################

module(load="imuxsock") # provides support for local system logging
module(load="imklog")   # provides kernel logging support
#module(load="immark")  # provides --MARK-- message capability

# provides UDP syslog reception
#module(load="imudp")
#input(type="imudp" port="514")

# provides TCP syslog reception
#module(load="imtcp")
#input(type="imtcp" port="514")


###########################
#### GLOBAL DIRECTIVES ####
###########################

#
# Set the default permissions for all log files.
#
$FileOwner root
$FileGroup adm
$FileCreateMode 0640
$DirCreateMode 0755
$Umask 0022

#
# Where to place spool and state files
#
$WorkDirectory /var/spool/rsyslog

#
# Include all config files in /etc/rsyslog.d/
#
$IncludeConfig /etc/rsyslog.d/*.conf


###############
#### RULES ####
###############

#
# Log anything besides private authentication messages to a single log file
#
*.*;auth,authpriv.none		-/var/log/syslog

#
# Log commonly used facilities to their own log file
#
auth,authpriv.*			/var/log/auth.log
cron.*				-/var/log/cron.log
kern.*				-/var/log/kern.log
mail.*				-/var/log/mail.log
user.*				-/var/log/user.log

#
# Emergencies are sent to everybody logged in.
#
*.emerg				:omusrmsg:*
`;
X.UNIT['rsyslog.service'] = ['System Logging Service', 'man:rsyslogd(8)', '/usr/sbin/rsyslogd -n -iNONE', 'multi-user.target'];
pkg('rsyslog', '8.2504.0-1', 'reliable system and kernel logging daemon', [SBIN + 'rsyslogd'], { units: ['rsyslog.service'], size: 2100, conf: ['/etc/rsyslog.conf', '/etc/rsyslog.d'] });
X.PF.rsyslog = ({ D, F }) => { D('/etc/rsyslog.d'); D('/var/spool/rsyslog', 0o700); F(RCONF, RSDEF); D('/etc/logrotate.d'); F('/etc/logrotate.d/rsyslog', '/var/log/syslog\n/var/log/mail.log\n/var/log/kern.log\n/var/log/auth.log\n/var/log/user.log\n/var/log/cron.log\n{\n\trotate 4\n\tweekly\n\tmissingok\n\tnotifempty\n\tcompress\n\tdelaycompress\n\tsharedscripts\n\tpostrotate\n\t\t/usr/lib/rsyslog/rsyslog-rotate\n\tendscript\n}\n'); };
KINDS['rsyslog.service'] = { ident: 'rsyslogd', start(L, H, name) { const c = rparse(H), pid = H.nextPid, boot = L.now < L.t0 - 6e5; H.rsl = c; const s = svcOf(H, name); s.active = 'active'; mkProc(H, { cmd: '/usr/sbin/rsyslogd -n -iNONE', comm: 'rsyslogd', svc: name, rss: 5800, mem: 0.1, ports: c.inputs.map(i => ({ proto: i.tcp ? 'tcp' : 'udp', addr: '0.0.0.0', port: i.port })) });
  if (boot) for (const e of H.journal.slice()) X.onLog(L, H, e); for (const e of c.err) jlog(L, H, 'rsyslogd', e.replace(/^rsyslogd: /, ''), 3, { unit: name, pid }); jlog(L, H, 'rsyslogd', `[origin software="rsyslogd" swVersion="${V}" x-pid="${pid}" x-info="https://www.rsyslog.com"] start`, 6, { unit: name, pid }); return { ok: true, pid }; }, stop(L, H, name) { jlog(L, H, 'rsyslogd', `[origin software="rsyslogd" swVersion="${V}" x-pid="${(svcOf(H, name) || {}).mainPid}" x-info="https://www.rsyslog.com"] exiting on signal 15.`, 6, { unit: name }); } };
C.rsyslogd = (c, a) => { if (!a.some(x => /^-N\d?$/.test(x))) { c.err('(simulation) rsyslogd se pilote avec systemctl (service rsyslog). rsyslogd -N1 vérifie sa configuration.\n'); return 1; } if (!isRoot(c) && !can(c.H, c.user, RCONF, 'r')) { c.err('rsyslogd: could not open config file\n'); return 1; } const r = rparse(c.H); ev(c.L, 'rsyslog-N', { h: c.H.name, ok: !r.err.length }); c.err(`rsyslogd: version ${V}, config validation run (level 1), master config ${RCONF}\n${r.err.map(e => e + '\n').join('')}rsyslogd: End of config validation run. Bye.\n`); return r.err.length ? 1 : 0; };
C.logger = (c, a) => {
  const o = opts(a, 'tpnPf', { tag: 't', priority: 'p', server: 'n' }), msg = o.args.join(' ') || (c.inp || '').trim(); let f = 'user', s = 'notice'; if (o.v.p) { const i = o.v.p.lastIndexOf('.'); if (i >= 0) f = o.v.p.slice(0, i); s = o.v.p.slice(i + 1); s = ALIAS_SEV[s] || s; if (!FAC.includes(f)) { c.err(`logger: unknown facility name: ${f}\n`); return 1; } if (!SEV.includes(s)) { c.err(`logger: unknown priority name: ${s}\n`); return 1; } }
  if (o.v.n) { c.err('(simulation) laisse rsyslog faire le transport : écris le message sans -n.\n'); return 1; } if (!msg) return 0; jlog(c.L, c.H, o.v.t || c.user, msg, SEV.indexOf(s), { fac: f, nopid: true }); if (c.S) ev(c.L, 'logger', { h: c.H.name, msg, f, s }); return 0; };
doc('logger', 'enter messages into the system log', 'logger [options] [<message>]', 'logger écrit une ligne dans le journal de la machine. -p facilité.gravité, -t : le nom affiché devant le message. Parfait pour un essai.', [['-p, --priority <prio>', 'mark given message with this priority'], ['-t, --tag <tag>', 'mark every line with this tag']], 1);
doc('rsyslogd', 'reliable and extended syslogd', 'rsyslogd [ -N level ]', 'rsyslogd -N1 relit toute la configuration sans l\'appliquer. Rien entre « version » et « End » : aucune faute.', [['-N level', 'do a config check']]);

// ===================================================================== logrotate
const JF = { daily: 1, weekly: 7, monthly: 30, yearly: 365 };
const LRKW = ['daily', 'weekly', 'monthly', 'yearly', 'hourly', 'rotate', 'maxage', 'compress', 'nocompress', 'delaycompress', 'nodelaycompress', 'missingok', 'nomissingok', 'notifempty', 'ifempty', 'create', 'nocreate', 'copytruncate', 'dateext', 'nodateext', 'size', 'minsize', 'maxsize', 'sharedscripts', 'nosharedscripts', 'su', 'olddir', 'include', 'shred', 'start', 'dateformat', 'extension'];
function lrParse(H, path, depth = 0) {
  const o = { blocs: [], err: [] }, base = { days: 7, freq: 'weekly', rotate: 0 }; const n = node(H, path); if (!n) { o.err.push(`error: cannot stat ${path}: No such file or directory`); return o; } const L2 = (n.c || '').split('\n'); let pats = [], cur = null, script = false;
  const dir = (w, t, i) => { const k = w[0]; if (JF[k]) { t.days = JF[k]; t.freq = k; } else if (k === 'rotate') { if (!/^\d+$/.test(w[1] || '')) { o.err.push(`error: ${path}:${i} bad rotation count '${w[1] || ''}'`); return; } t.rotate = +w[1]; } else if (k === 'maxage') t.maxage = +w[1]; else if (k === 'create') t.create = w.slice(1); else if (k === 'size' || k === 'maxsize') t[k] = w[1]; else t[k.replace(/^no(?=compress|missingok|delay|date)/, 'x')] = true; };
  L2.forEach((l0, i) => { let l = l0.replace(/#.*/, '').trim(); if (!l) return; if (script) { if (l === 'endscript') script = false; return; } if (/^(postrotate|prerotate|firstaction|lastaction)$/.test(l)) { script = true; return; }
    if (l === '}') { if (!cur) { o.err.push(`error: ${path}:${i + 1} unexpected }`); return; } o.blocs.push(cur); cur = null; pats = []; return; }
    if (!cur) { const w = l.split(/\s+/); if (w[0] === 'include' && depth < 2) { for (const k of kids(H, w[1]).sort()) { const r = lrParse(H, w[1] + '/' + k, depth + 1); for (const b of r.blocs) o.blocs.push(Object.assign({}, base, b)); o.err.push(...r.err); } return; } if (/^["/]/.test(l) || l === '{') { const open = l.endsWith('{'); pats.push(...l.replace(/\{$/, '').trim().split(/\s+/).filter(Boolean).map(x => x.replace(/"/g, ''))); if (open) { if (!pats.length) o.err.push(`error: ${path}:${i + 1} missing log file name`); cur = { pats, f: path, days: base.days, freq: base.freq, rotate: base.rotate }; } return; } if (!LRKW.includes(w[0])) { o.err.push(`error: ${path}:${i + 1} unknown option '${w[0]}' -- ignoring line`); return; } dir(w, base, i + 1); return; }
    const w = l.split(/\s+/); if (!LRKW.includes(w[0])) { o.err.push(`error: ${path}:${i + 1} unknown option '${w[0]}' -- ignoring line`); return; } dir(w, cur, i + 1); });
  if (cur) o.err.push(`error: ${path}:${L2.length} unexpected end of file, missing '}'`); return o;
}
X.lrParse = lrParse; X.lrJours = b => { const j = b.days * b.rotate; return b.maxage ? Math.min(j, b.maxage) : j; };
const files = (H, p) => X.glob(H, p, '/').filter(f => (node(H, f) || {}).t === 'f');
pkg('logrotate', '3.22.0-1', 'Log rotation utility', [SBIN + 'logrotate'], { size: 152, conf: ['/etc/logrotate.conf'] });
X.PF.logrotate = ({ D, F }) => { D('/etc/logrotate.d'); D('/var/lib/logrotate'); F('/etc/logrotate.conf', '# see "man logrotate" for details\n\n# global options do not affect preceding include directives\n\n# rotate log files weekly\nweekly\n\n# keep 4 weeks worth of backlogs\nrotate 4\n\n# create new (empty) log files after rotating old ones\ncreate\n\n# packages drop log rotation information into this directory\ninclude /etc/logrotate.d\n'); };
C.logrotate = (c, a) => {
  const H = c.H, L = c.L, dbg = a.some(x => /^-\w*d/.test(x) || x === '--debug'), force = a.some(x => /^-\w*f/.test(x) || x === '--force'), verb = dbg || a.some(x => /^-\w*v/.test(x)), f = a.filter(x => x[0] !== '-')[0]; if (!f) { c.err('logrotate 3.22.0 - Copyright (C) 1995-2001 Red Hat, Inc.\nThis may be freely redistributed under the terms of the GNU General Public License\n\nUsage: logrotate [-dfv?V] [-d|--debug] [-f|--force] [-v|--verbose] <configfile>\n'); return 1; }
  const p = norm(f, c.cwd); if (!can(H, c.user, p, 'r')) { c.err(`error: ${node(H, p) ? 'cannot open' : 'cannot stat'} ${f}: ${node(H, p) ? 'Permission denied' : 'No such file or directory'}\n`); return 1; } if (!dbg && !isRoot(c)) { c.err('error: error opening state file /var/lib/logrotate/status: Permission denied\n'); return 1; }
  const r = lrParse(H, p); ev(L, 'logrotate', { h: H.name, f: p, dbg, force, ok: !r.err.length }); let o = ''; if (dbg) o += 'warning: logrotate in debug mode does nothing except printing debug messages!  Consider using verbose mode (-v) instead if this is not what you want.\n\n'; if (verb) o += `reading config file ${f}\n`; for (const e of r.err) o += e + '\n'; if (r.err.some(e => /unexpected|missing|bad/.test(e))) { c.err(o + `error: found error in file ${f}, skipping\n`); return 1; } if (verb) o += `\nHandling ${r.blocs.length} logs\n`;
  for (const b of r.blocs) { const fs = b.pats.flatMap(x => files(H, x)), T = `rotating pattern: ${b.pats.join(' ')}  ${force ? 'forced from command line' : `after ${b.days} days`} (${b.rotate} rotations)`; if (verb) { o += `\n${T}\n${b.notifempty ? 'empty log files are not rotated' : 'empty log files are rotated'}, ${b.maxage ? `log files older than ${b.maxage} days are removed` : 'old logs are removed'}\n`; if (!fs.length) o += `considering log ${b.pats[0]}\n  ${b.missingok ? 'log' : 'error: stat of'} ${b.pats[0]} ${b.missingok ? 'does not exist -- skipping' : 'failed: No such file or directory'}\n`; }
    for (const x of fs) { const n = node(H, x), vide = !(n.sz || (n.c || '').length); H.lr = H.lr || {}; const last = H.lr[x], due = force || (last && L.now - last >= b.days * 864e5), now = `${fmt.iso(L.now)} ${fmt.hm(L.now)}`; if (verb) o += `considering log ${x}\n${last ? '' : `Creating new state\n`}  Now: ${now}\n  Last rotated at ${last ? `${fmt.iso(last)} ${fmt.hm(last)}` : now}\n  log ${due && !(vide && b.notifempty) ? 'needs rotating' : 'does not need rotating ' + (vide && b.notifempty ? '(log is empty)' : '(log has already been rotated)')}\n`;
      if (dbg) continue; if (!last) H.lr[x] = L.now; if (!due || (vide && b.notifempty)) continue; for (let k = b.rotate; k >= 1; k--) for (const z of ['', '.gz']) { const s = `${x}.${k}${z}`; if (!H.fs[s]) continue; if (k >= b.rotate) delete H.fs[s]; else { H.fs[`${x}.${k + 1}${z || (b.compress ? '.gz' : '')}`] = Object.assign({}, H.fs[s], b.compress ? { gz: true } : {}); delete H.fs[s]; } }
      const src = real(H, x), nn = H.fs[src]; if (b.rotate) H.fs[`${x}.1${b.compress && !b.delaycompress ? '.gz' : ''}`] = Object.assign({}, nn, b.compress && !b.delaycompress ? { gz: true } : {}); H.fs[src] = Object.assign({}, nn, { c: '', mt: L.now }); delete H.fs[src].sz; if (b.create && b.create[0]) { const q = H.fs[src]; q.m = parseInt(b.create[0], 8); if (b.create[1]) q.u = (pw(H, b.create[1]) || { uid: 0 }).uid; if (b.create[2]) q.g = (gr(H, b.create[2]) || { gid: 0 }).gid; } H.lr[x] = L.now; } }
  c.err(o); return r.err.length ? 1 : 0; };
doc('logrotate', 'rotates, compresses, and mails system logs', 'logrotate [-dfv] <configfile>', 'logrotate fait tourner les journaux : il renomme, compresse et supprime les anciens. -d : essai à blanc, rien n\'est touché. -f : fait tourner tout de suite.', [['-d, --debug', 'Don\'t do anything, just test and print debug messages'], ['-f, --force', 'Force file rotation'], ['-v, --verbose', 'Display messages during rotation']]);
C.zcat = (c, a) => { let k = 0; for (const f of a.filter(x => x[0] !== '-')) { const p = norm(f, c.cwd), n = node(c.H, p); if (!n) { c.err(`gzip: ${f}: No such file or directory\n`); k = 1; continue; } if (!can(c.H, c.user, real(c.H, p), 'r')) { c.err(`gzip: ${f}: Permission denied\n`); k = 1; continue; } if (!n.gz) { c.err(`gzip: ${f}: not in gzip format\n`); k = 1; continue; } c.out(n.c || ''); } return k; };
pkg('gzip', '1.13-1', 'GNU compression utilities', [BIN + 'zcat']); X.BASEPKG.push('gzip', 'logrotate'); doc('zcat', 'decompress files and write to standard output', 'zcat file.gz', 'zcat affiche un fichier compressé, sans le décompresser sur le disque.', [], 1);
})(typeof window !== 'undefined' ? window : globalThis);
