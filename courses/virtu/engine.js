/* Uptime · Virtualisation — interpréteurs de terminal et adaptateur officiel G.ENGINE.
   - adm-ql01 : bash 5.2 (Debian 13), govc 0.52 vers vcsa.aurora.local ;
   - pve01    : shell root d'un nœud Proxmox VE 9.1 (qm, pct, pvesm, pvesh, pvecm, pveam, ha-manager, vzdump,
                qemu-img, ceph) et ssh vers pve02 / pve03 ;
   - HV01     : Windows PowerShell 5.1 sur Windows Server 2025 avec le module Hyper-V.
   Toutes les commandes lisent et modifient l'état L de sim.js (G.VZ). */
(function (G) {
'use strict';
const VZ = G.VZ;
if (!VZ) throw new Error('virtu : sim.js doit être chargé avant engine.js');
const { table, pad, lpad, human, GiB, ctime, iso, two, hex, uuid } = VZ.util;
const FS = VZ.fs;
const HOMES = { 'adm-ql01': '/home/quentin', pve01: '/root', pve02: '/root', pve03: '/root' };
const evp = (L, e) => { L.ev = L.ev || []; L.ev.push(Object.assign({ at: L.clock }, e)); };

// =====================================================================================  session et invite
function session(L, host) {
  L.R = L.R || {}; L.R[host] = { out: [] };
  if (host === 'HV01') return { L, host, kind: 'ps', cwd: 'C:\\Users\\adm-quentin', hist: [], code: 0 };
  const home = HOMES[host] || '/root', user = host === 'adm-ql01' ? 'quentin' : 'root';
  return { L, host, node: host, kind: 'bash', cwd: home, home, user, env: { HOME: home, USER: user, HOSTNAME: host, SHELL: '/bin/bash', PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', LANG: 'fr_FR.UTF-8', TERM: 'xterm-256color' }, code: 0, here: null, cont: '', hist: [] };
}
function cwdShow(S) { return S.cwd === S.home ? '~' : S.cwd.startsWith(S.home + '/') ? '~' + S.cwd.slice(S.home.length) : S.cwd; }
function prompt(S) {
  if (S.kind === 'ps') return S.cont ? '>> ' : `PS ${S.cwd}> `;
  if (S.here || S.cont) return '> ';
  return S.user === 'root' ? `root@${S.host}:${cwdShow(S)}# ` : `${S.user}@${S.host}:${cwdShow(S)}$ `;
}

// =====================================================================================  bash : analyse lexicale et syntaxique
function lex(line, S) {
  const toks = []; let cur = null, i = 0, quoted = false;
  const push = () => { if (cur !== null) toks.push({ w: cur, q: quoted }); cur = null; quoted = false; };
  const add = s => { cur = (cur || '') + s; };
  const varAt = j => {
    if (line[j + 1] === '{') { const e = line.indexOf('}', j); const k = line.slice(j + 2, e); return [S.env[k] != null ? S.env[k] : '', e + 1]; }
    if (line[j + 1] === '?') return [String(S.code), j + 2];
    if (line[j + 1] === '(') { let d = 0, e = j + 1; for (; e < line.length; e++) { if (line[e] === '(') d++; if (line[e] === ')' && --d === 0) break; } const r = runLine(S, line.slice(j + 2, e), true); return [String(r.out || '').replace(/\n+$/, ''), e + 1]; }
    const m = line.slice(j + 1).match(/^[A-Za-z_][A-Za-z0-9_]*/); if (!m) return ['$', j + 1];
    return [S.env[m[0]] != null ? S.env[m[0]] : '', j + 1 + m[0].length];
  };
  while (i < line.length) {
    const c = line[i];
    if (c === "'") { const e = line.indexOf("'", i + 1); if (e < 0) return { err: "bash: unexpected EOF while looking for matching `''" }; add(line.slice(i + 1, e)); quoted = true; i = e + 1; continue; }
    if (c === '"') {
      let j = i + 1, s = '';
      while (j < line.length && line[j] !== '"') { if (line[j] === '\\' && /["\\$`]/.test(line[j + 1])) { s += line[j + 1]; j += 2; continue; } if (line[j] === '$') { const [v, nj] = varAt(j); s += v; j = nj; continue; } s += line[j++]; }
      if (j >= line.length) return { err: 'bash: unexpected EOF while looking for matching `"\'' };
      add(s); quoted = true; i = j + 1; continue;
    }
    if (c === '\\') { add(line[i + 1] || ''); i += 2; continue; }
    if (c === '$') { const [v, nj] = varAt(i); add(v); i = nj; continue; }
    if (c === ' ' || c === '\t') { push(); i++; continue; }
    if (c === '#' && cur === null) break;
    const t2 = line.slice(i, i + 2), t4 = line.slice(i, i + 4);
    if (t4 === '2>&1') { push(); toks.push({ op: '2>&1' }); i += 4; continue; }
    if (t2 === '<<') { push(); toks.push({ op: '<<' }); i += line[i + 2] === '-' ? 3 : 2; continue; }
    if (t2 === '&&' || t2 === '||' || t2 === '>>' || t2 === '2>') { push(); toks.push({ op: t2 }); i += 2; continue; }
    if (c === '|' || c === ';' || c === '>' || c === '<' || c === '&') { push(); toks.push({ op: c }); i++; continue; }
    if (c === '~' && cur === null && (line[i + 1] === undefined || line[i + 1] === '/' || line[i + 1] === ' ')) { add(S.home); i++; continue; }
    add(c); i++;
  }
  push();
  return { toks };
}
function parse(toks) {
  const lists = []; let pipe = [], cmd = { argv: [], redir: [] };
  const endCmd = () => { if (cmd.argv.length || cmd.redir.length || cmd.here) pipe.push(cmd); cmd = { argv: [], redir: [] }; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!t.op) { cmd.argv.push(t.w); continue; }
    if (t.op === '|') { endCmd(); if (!pipe.length) return { err: "bash: syntax error near unexpected token `|'" }; continue; }
    if (t.op === '&&' || t.op === '||' || t.op === ';' || t.op === '&') { endCmd(); if (pipe.length) lists.push({ pipe, op: t.op }); else if (t.op !== ';') return { err: `bash: syntax error near unexpected token \`${t.op}'` }; pipe = []; continue; }
    if (t.op === '<<') { const d = toks[++i]; if (!d || d.op) return { err: "bash: syntax error near unexpected token `newline'" }; cmd.here = { delim: d.w, quoted: d.q }; continue; }
    if (['>', '>>', '2>', '<'].includes(t.op)) { const f = toks[++i]; if (!f || f.op) return { err: "bash: syntax error near unexpected token `newline'" }; cmd.redir.push({ op: t.op, f: f.w }); continue; }
    if (t.op === '2>&1') cmd.redir.push({ op: '2>&1' });
  }
  endCmd(); if (pipe.length) lists.push({ pipe, op: null });
  return { lists };
}

// =====================================================================================  exécution
function exec(S, line) {
  line = String(line == null ? '' : line);
  if (S.kind === 'ps') return psExec(S, line);
  if (S.here) {
    const h = S.here;
    if (line.replace(/^\t+/, '') === h.delim) { S.here = null; const r = runLine(S, h.line, false, h.body.join('\n') + (h.body.length ? '\n' : '')); return finish(S, r); }
    h.body.push(h.quoted ? line : line.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (m, k) => S.env[k] != null ? S.env[k] : '')); return { out: '' };
  }
  if (/\\$/.test(line)) { S.cont += line.slice(0, -1) + ' '; return { out: '' }; }
  if (S.cont) { line = S.cont + line; S.cont = ''; }
  if (!line.trim()) return { out: '' };
  S.hist.push(line);
  const lx = lex(line, S); if (lx.err) return finish(S, { out: lx.err, code: 2 });
  const hd = lx.toks.findIndex(t => t.op === '<<');
  if (hd >= 0 && lx.toks[hd + 1]) { S.here = { delim: lx.toks[hd + 1].w, quoted: lx.toks[hd + 1].q, line, body: [] }; return { out: '' }; }
  const r = runLine(S, line, false);
  return finish(S, r);
}
function finish(S, r) { S.code = r.code || 0; return r.clear ? { clear: true } : { out: (r.out || '').replace(/\n+$/, '') }; }
function runLine(S, line, sub, stdin) {
  const lx = lex(line, S); if (lx.err) return { out: lx.err, code: 2 };
  const ps = parse(lx.toks); if (ps.err) return { out: ps.err, code: 2 };
  let out = '', code = 0, skip = false;
  for (const l of ps.lists) {
    if (!skip) {
      let data = stdin != null && l === ps.lists[0] ? stdin : null; let r = { out: '', code: 0 };
      for (let k = 0; k < l.pipe.length; k++) {
        const c = l.pipe[k];
        r = runCmd(S, c.argv, data);
        if (r.clear) return r;
        let o = r.out || '', e = r.err || '';
        if (k < l.pipe.length - 1) { data = o; out += e; continue; }
        for (const rd of c.redir) {
          if (rd.op === '2>&1') { o += e; e = ''; continue; }
          if (rd.op === '<') continue;
          const p = FS.norm(rd.f, S.cwd);
          if (p === '/dev/null') { if (rd.op === '2>') e = ''; else o = ''; continue; }
          const target = rd.op === '2>' ? e : o;
          if (S.host === 'pve01' && p.startsWith('/etc/pve/')) { e += `bash: ${rd.f}: Permission denied\n`; r.code = 1; continue; }
          const prev = rd.op === '>>' ? (FS.read(S.L, S.host, p) || '') : '';
          if (!FS.write(S.L, S.host, p, prev + target)) { e += `bash: ${rd.f}: No such file or directory\n`; r.code = 1; }
          else evp(S.L, { t: 'write', host: S.host, path: p });
          if (rd.op === '2>') e = ''; else o = '';
        }
        out += o + e;
      }
      code = r.code || 0;
    }
    if (l.op === '&&') skip = code !== 0; else if (l.op === '||') skip = code === 0; else skip = false;
  }
  if (!sub) S.L.clock += 1;
  return { out, code };
}
const R = (out, code) => ({ out: out == null ? '' : (String(out) + (String(out) && !String(out).endsWith('\n') ? '\n' : '')), code: code || 0 });
const E = (err, code) => ({ out: '', err: String(err) + (String(err).endsWith('\n') ? '' : '\n'), code: code == null ? 1 : code });

// =====================================================================================  commandes communes (coreutils minimal)
function readAny(S, p) {
  if (/^pve0\d$/.test(S.host) && p.startsWith('/etc/pve/')) { const v = VZ.pveFile(S.L, S.node, p); if (v !== undefined) return v; }
  return FS.read(S.L, S.host, p);
}
function isDir(S, p) { if (/^pve0\d$/.test(S.host) && VZ.pveDirs[p]) return true; const n = FS.get(S.L, S.host, p); return !!(n && n.dir); }
function listDir(S, p) {
  if (/^pve0\d$/.test(S.host) && VZ.pveDirs[p]) return VZ.pveDirs[p];
  if (/^pve0\d$/.test(S.host) && p === '/etc/pve/qemu-server') return Object.values(S.L.pve.guests).filter(g => g.type === 'qemu' && g.node === S.node).map(g => g.vmid + '.conf');
  if (/^pve0\d$/.test(S.host) && p === '/etc/pve/lxc') return Object.values(S.L.pve.guests).filter(g => g.type === 'lxc' && g.node === S.node).map(g => g.vmid + '.conf');
  return FS.list(S.L, S.host, p);
}
function sz(n) { if (n.sizeG) return Math.round(n.sizeG * GiB); return (n.data || '').length; }
function hsz(b) { if (b < 1024) return String(b); const u = ['K', 'M', 'G', 'T']; let i = -1, v = b; while (v >= 1024 && i < 3) { v /= 1024; i++; } return (v < 10 ? v.toFixed(1) : Math.round(v)) + u[i]; }
function lsDate(t) { const d = new Date((t || VZ.T0) * 1000 + 3600000); return `${['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][d.getUTCMonth()].padEnd(5)} ${lpad(d.getUTCDate(), 2)} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; }
function grepFn(argv, input, S) {
  let flags = '', pat = null; const files = [];
  for (const a of argv) { if (/^-[a-zA-Z]+$/.test(a) && pat === null) flags += a.slice(1); else if (pat === null) pat = a; else files.push(a); }
  if (pat === null) return E("Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.", 2);
  let re; try { re = new RegExp(flags.includes('F') ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : (flags.includes('E') ? pat : pat.replace(/\\\|/g, '|').replace(/\\([(){}+?])/g, '$1')), flags.includes('i') ? 'i' : ''); } catch (e) { return E(`grep: Unmatched ( or \\(`, 2); }
  if (flags.includes('w')) re = new RegExp('\\b(?:' + re.source + ')\\b', re.flags);
  const srcs = files.length ? files.map(f => { const t = readAny(S, FS.norm(f, S.cwd)); return t == null ? { f, err: true } : { f, t }; }) : [{ t: input || '' }];
  let out = '', err = '', n = 0;
  for (const s of srcs) {
    if (s.err) { err += `grep: ${s.f}: No such file or directory\n`; continue; }
    const lines = s.t.replace(/\n$/, '').split('\n').filter(l => re.test(l) !== flags.includes('v'));
    n += lines.length;
    if (!flags.includes('c')) out += lines.map(l => (files.length > 1 ? s.f + ':' : '') + l).join('\n') + (lines.length ? '\n' : '');
  }
  if (flags.includes('c')) out = n + '\n';
  return { out, err, code: n ? 0 : (err ? 2 : 1) };
}
function headTail(argv, input, S, tail) {
  let n = 10; const files = [];
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '-n') n = +argv[++i]; else if (/^-n\d+$/.test(a)) n = +a.slice(2); else if (/^-\d+$/.test(a)) n = +a.slice(1); else files.push(a); }
  const t = files.length ? readAny(S, FS.norm(files[0], S.cwd)) : input || '';
  if (t == null) return E(`${tail ? 'tail' : 'head'}: cannot open '${files[0]}' for reading: No such file or directory`);
  const lines = t.replace(/\n$/, '').split('\n');
  return R((tail ? lines.slice(-n) : lines.slice(0, n)).join('\n'));
}
function common(S, a, input) {
  const L = S.L, cmd = a[0], args = a.slice(1);
  switch (cmd) {
    case 'echo': { const n = args[0] === '-n'; const e = args[0] === '-e'; const t = args.slice(n || e ? 1 : 0).join(' '); return { out: (e ? t.replace(/\\n/g, '\n').replace(/\\t/g, '\t') : t) + (n ? '' : '\n'), code: 0 }; }
    case 'pwd': return R(S.cwd);
    case 'cd': { const p = FS.norm(args[0] ? args[0].replace(/^~/, S.home) : S.home, S.cwd); if (!isDir(S, p)) return E(`bash: cd: ${args[0]}: ${readAny(S, p) != null ? 'Not a directory' : 'No such file or directory'}`); S.cwd = p; return R(''); }
    case 'ls': {
      const fl = args.filter(x => /^-/.test(x)).join(''), ps = args.filter(x => !/^-/.test(x)); const lng = /l/.test(fl), all = /a/.test(fl), hum = /h/.test(fl);
      const targets = ps.length ? ps : ['.']; let out = '', err = '', code = 0;
      targets.forEach((t, ti) => {
        const p = FS.norm(t, S.cwd);
        if (!isDir(S, p)) { const f = readAny(S, p); if (f == null) { err += `ls: cannot access '${t}': No such file or directory\n`; code = 2; return; } out += (lng ? `-rw-r--r-- 1 ${S.user} ${S.user} ${lpad(hum ? hsz(f.length) : f.length, 6)} ${lsDate(L.clock)} ${t}` : t) + '\n'; return; }
        const names = listDir(S, p).filter(n => all || !n.startsWith('.'));
        if (targets.length > 1) out += (ti ? '\n' : '') + t + ':\n';
        if (!lng) { out += names.join('  ') + (names.length ? '\n' : ''); return; }
        out += `total ${names.length * 4}\n` + names.map(n => { const q = p === '/' ? '/' + n : p + '/' + n; const node = FS.get(L, S.host, q) || { dir: isDir(S, q), data: readAny(S, q) || '' }; const b = node.dir ? 4096 : sz(node); const own = /^\/mnt\//.test(q) ? 'nobody nogroup' : `${S.user} ${S.user}`; return `${node.dir ? 'drwxr-xr-x' : node.mode === '0600' ? '-rw-------' : '-rw-r--r--'} 1 ${own} ${lpad(hum ? hsz(b) : b, hum ? 5 : 11)} ${lsDate(node.mt)} ${n}`; }).join('\n') + '\n';
      });
      return { out, err, code };
    }
    case 'cat': case 'less': case 'more': {
      if (!args.length) return R(input || '');
      let out = '', err = '', code = 0;
      for (const f of args) { const p = FS.norm(f, S.cwd); if (isDir(S, p)) { err += `cat: ${f}: Is a directory\n`; code = 1; continue; } const t = readAny(S, p); if (t == null) { err += `cat: ${f}: No such file or directory\n`; code = 1; continue; } const n = FS.get(L, S.host, p); if (n && n.sizeG && !t) { out += `[simulateur] ${f} : fichier binaire de ${hsz(sz(n))}\n`; continue; } out += t; evp(L, { t: 'cat', host: S.host, path: p }); }
      return { out, err, code };
    }
    case 'mkdir': { const p = args.includes('-p'); for (const d of args.filter(x => !/^-/.test(x))) { const q = FS.norm(d, S.cwd); if (!p && !isDir(S, q.slice(0, q.lastIndexOf('/')) || '/')) return E(`mkdir: cannot create directory '${d}': No such file or directory`); if (!p && isDir(S, q)) return E(`mkdir: cannot create directory '${d}': File exists`); FS.mkdirp(L, S.host, q); } return R(''); }
    case 'touch': for (const f of args) { const q = FS.norm(f, S.cwd); if (readAny(S, q) == null && !FS.write(L, S.host, q, '')) return E(`touch: cannot touch '${f}': No such file or directory`); } return R('');
    case 'rm': { for (const f of args.filter(x => !/^-/.test(x))) { const q = FS.norm(f, S.cwd); if (q.startsWith('/etc/pve')) return E(`rm: cannot remove '${f}': Permission denied`); if (isDir(S, q) && !args.some(x => /r/.test(x) && /^-/.test(x))) return E(`rm: cannot remove '${f}': Is a directory`); if (!FS.rm(L, S.host, q) && !args.some(x => /f/.test(x) && /^-/.test(x))) return E(`rm: cannot remove '${f}': No such file or directory`); } return R(''); }
    case 'cp': case 'mv': { const ps = args.filter(x => !/^-/.test(x)); if (ps.length < 2) return E(`${cmd}: missing destination file operand after '${ps[0] || ''}'`); const src = FS.norm(ps[0], S.cwd); let dst = FS.norm(ps[1], S.cwd); const n = FS.get(L, S.host, src); if (!n || n.dir) return E(`${cmd}: cannot stat '${ps[0]}': No such file or directory`); if (isDir(S, dst)) dst += '/' + src.split('/').pop(); if (!FS.write(L, S.host, dst, n.data || '', Object.assign({}, n))) return E(`${cmd}: cannot create regular file '${ps[1]}': No such file or directory`); if (cmd === 'mv') FS.rm(L, S.host, src); return R(''); }
    case 'head': return headTail(args, input, S, false);
    case 'tail': return headTail(args, input, S, true);
    case 'grep': return grepFn(args, input, S);
    case 'wc': { const t = args.filter(x => !/^-/.test(x)).length ? readAny(S, FS.norm(args.filter(x => !/^-/.test(x))[0], S.cwd)) : input || ''; if (t == null) return E(`wc: ${args[args.length - 1]}: No such file or directory`); const l = (t.match(/\n/g) || []).length, w = t.split(/\s+/).filter(Boolean).length; return R(args.includes('-l') ? String(l) + (args.filter(x => !/^-/.test(x)).length ? ' ' + args.filter(x => !/^-/.test(x))[0] : '') : `${lpad(l, 7)} ${lpad(w, 7)} ${lpad(t.length, 7)}`); }
    case 'sort': { const t = input || ''; const ls = t.replace(/\n$/, '').split('\n'); ls.sort((x, y) => args.includes('-n') ? parseFloat(x) - parseFloat(y) : x.localeCompare(y)); if (args.includes('-r')) ls.reverse(); return R(ls.join('\n')); }
    case 'uniq': { const ls = (input || '').replace(/\n$/, '').split('\n'); return R(ls.filter((x, i) => x !== ls[i - 1]).join('\n')); }
    case 'tee': { const f = args.filter(x => !/^-/.test(x))[0]; if (f) { const q = FS.norm(f, S.cwd); const prev = args.includes('-a') ? (FS.read(L, S.host, q) || '') : ''; if (!FS.write(L, S.host, q, prev + (input || ''))) return E(`tee: ${f}: No such file or directory`); evp(L, { t: 'write', host: S.host, path: q }); } return { out: input || '', code: 0 }; }
    case 'export': for (const kv of args) { const i = kv.indexOf('='); if (i > 0) S.env[kv.slice(0, i)] = kv.slice(i + 1); } return R('');
    case 'unset': args.forEach(k => delete S.env[k]); return R('');
    case 'env': case 'printenv': return R(Object.keys(S.env).sort().filter(k => !args.length || args.includes(k)).map(k => args.length ? S.env[k] : `${k}=${S.env[k]}`).join('\n'));
    case 'source': case '.': {
      const p = FS.norm((args[0] || '').replace(/^~/, S.home), S.cwd); const t = readAny(S, p);
      if (t == null) return E(`bash: ${args[0] || ''}: No such file or directory`);
      let out = ''; for (const ln of t.split('\n')) { if (!ln.trim() || /^\s*#/.test(ln)) continue; const r = runLine(S, ln, true); out += r.out || ''; }
      evp(L, { t: 'source', path: p }); return R(out.replace(/\n$/, ''));
    }
    case 'hostname': return R(args.includes('-f') ? S.host + '.aurora.local' : args.includes('-I') ? (S.host === 'adm-ql01' ? '10.10.0.51' : VZ.NODES[S.host].ip + ' ' + VZ.NODES[S.host].ring) : S.host);
    case 'whoami': return R(S.user);
    case 'date': return R(ctime(L.clock).replace(/^(\w+ \w+ +\d+ [\d:]+) (\d+)$/, '$1 CET $2'));
    case 'uptime': return R(` ${iso(L.clock, true).slice(11)} up 21 days,  3:12,  1 user,  load average: 2.14, 2.31, 2.40`);
    case 'clear': return { clear: true };
    case 'history': return R(S.hist.map((h, i) => `${lpad(i + 1, 5)}  ${h}`).join('\n'));
    case 'sleep': { const n = parseFloat(args[0]); if (isNaN(n)) return E(`sleep: invalid time interval '${args[0] || ''}'`); L.clock += Math.round(n); return R(''); }
    case 'true': return R('');
    case 'false': return { out: '', code: 1 };
    case 'which': return { out: args.map(x => TOPS[S.host].includes(x) ? (/^(qm|pct|pvesm|pvesh|pvecm|pveam|ha-manager|vzdump|pveversion)$/.test(x) ? '/usr/sbin/' : '/usr/bin/') + x : '').filter(Boolean).join('\n') + '\n', code: args.every(x => TOPS[S.host].includes(x)) ? 0 : 1 };
    case 'man': return E(`[simulateur] pas de pages de manuel ici : « ${args[0] || 'commande'} help » ou « help » listent les usages.`);
    case 'nproc': return R(S.host === 'adm-ql01' ? '8' : '64');
    case 'df': return R(S.host === 'adm-ql01' ? `Sys. de fichiers                  Taille Utilisé Dispo Uti% Monté sur\n/dev/nvme0n1p2                       468G     71G  374G  16% /\nnas01.aurora.local:/volume1/migration 7,3T  ${(VZ.storeUsedG(L, 'migration') / 1024 || 0.1).toFixed(1).replace('.', ',')}T  7,2T   1% /mnt/migration` : `Filesystem                              Size  Used Avail Use% Mounted on\n/dev/mapper/pve-root                     94G   11G   79G  12% /\n/dev/fuse                               128M   72K  128M   1% /etc/pve\n${L.pve.storages.migration ? `10.20.0.40:/volume1/migration           7.3T  ${(VZ.storeUsedG(L, 'migration') / 1024).toFixed(1)}T  7.2T   1% /mnt/pve/migration\n` : ''}tmpfs                                    26G  2.1M   26G   1% /run`);
    case 'free': { if (S.host === 'adm-ql01') return R(`               total        utilisé      libre     partagé tamp/cache   disponible\nMem:            31Gi        6,2Gi       19Gi       412Mi       6,1Gi        24Gi\nÉchange:       8,0Gi           0B      8,0Gi`); const r = VZ.resources(L, 'node', S.node).find(x => x.node === S.node); const tot = 251, used = Math.round(r.mem / GiB); return R(`               total        used        free      shared  buff/cache   available\nMem:           ${tot}Gi       ${used}Gi       ${tot - used - 9}Gi       118Mi       9.2Gi       ${tot - used}Gi\nSwap:          8.0Gi          0B       8.0Gi`); }
    case 'lscpu': { if (S.host === 'adm-ql01') return R('Architecture:             x86_64\nCPU(s):                   8\nModel name:               13th Gen Intel(R) Core(TM) i7-1365U\nVirtualization:           VT-x'); const N = L.pve.nodes[S.node]; return R(`Architecture:             x86_64\n  CPU op-mode(s):         32-bit, 64-bit\n  Address sizes:          52 bits physical, 57 bits virtual\nCPU(s):                   ${N.sockets * N.cores * 2}\n  On-line CPU(s) list:    0-${N.sockets * N.cores * 2 - 1}\nVendor ID:                AuthenticAMD\n  Model name:             ${N.cpu}\n    CPU family:           26\n    Thread(s) per core:   2\n    Core(s) per socket:   ${N.cores}\n    Socket(s):            ${N.sockets}\nVirtualization features:\n  Virtualization:         AMD-V\nNUMA:\n  NUMA node(s):           ${N.sockets}\n  NUMA node0 CPU(s):      0-${N.cores - 1},${N.cores * 2}-${N.cores * 3 - 1}\n  NUMA node1 CPU(s):      ${N.cores}-${N.cores * 2 - 1},${N.cores * 3}-${N.cores * 4 - 1}`.replace('CPU family:           26', S.node === 'pve03' ? 'CPU family:           26' : 'CPU family:           25')); }
    case 'ip': {
      if (args[0] === 'a' || args[0] === 'addr' || args.includes('-br')) { if (S.host === 'adm-ql01') return R('lo               UNKNOWN        127.0.0.1/8 ::1/128\nenp0s31f6        UP             10.10.0.51/24'); const N = VZ.NODES[S.node]; return R(`lo               UNKNOWN        127.0.0.1/8 ::1/128\nnic1             UP             ${N.ring}/24\nnic2             UP\nnic3             UP\nbond0            UP\nvmbr0            UP\nvmbr0.10@vmbr0   UP             ${N.ip}/24`); }
      return E(`Object "${args[0] || ''}" is unknown, try "ip help".`, 255);
    }
    case 'ping': { const h = args.filter(x => !/^-/.test(x) && !/^\d+$/.test(x)).pop() || ''; const known = { 'vcsa.aurora.local': '10.10.0.40', 'nas01.aurora.local': '10.20.0.40', '10.20.0.40': '10.20.0.40', 'pve01': '10.10.0.11', 'pve02': '10.10.0.12', 'pve03': '10.10.0.13', '10.10.0.20': '10.10.0.20' }; if (!known[h]) return E(`ping: ${h}: Nom ou service inconnu`, 2); return R(`PING ${h} (${known[h]}) 56(84) bytes of data.\n64 bytes from ${known[h]}: icmp_seq=1 ttl=64 time=0.31 ms\n64 bytes from ${known[h]}: icmp_seq=2 ttl=64 time=0.28 ms\n\n--- ${h} ping statistics ---\n2 packets transmitted, 2 received, 0% packet loss, time 1001ms`); }
    case 'du': { const p = FS.norm(args.filter(x => !/^-/.test(x))[0] || '.', S.cwd); const [k, q] = [S.host, p]; let tot = 0; listDir(S, p).forEach(n => { const f = FS.get(L, k, q + '/' + n); if (f && !f.dir) tot += sz(f); }); return R(`${args.some(x => /h/.test(x)) ? hsz(tot) : Math.round(tot / 1024)}\t${args.filter(x => !/^-/.test(x))[0] || '.'}`); }
  }
  return null;
}

// =====================================================================================  qemu-img (pve01)
function qemuImg(S, a) {
  const L = S.L, sub = a[0];
  if (sub === 'info') {
    const f = a.filter(x => !/^-/.test(x))[1]; const p = FS.norm(f || '', S.cwd); const n = FS.get(L, S.host, p);
    if (!n || n.dir) return E(`qemu-img: Could not open '${f || ''}': Could not open '${f || ''}': No such file or directory`);
    const vm = n.vmdk; const virt = vm ? vm.size : Math.round(n.sizeG || 1), fmt = /\.vhdx$/.test(p) ? 'vhdx' : /\.qcow2$/.test(p) ? 'qcow2' : vm ? 'vmdk' : 'raw';
    evp(L, { t: 'qemu-img-info', path: p });
    return R(`image: ${f}\nfile format: ${fmt}\nvirtual size: ${virt} GiB (${virt * GiB} bytes)\ndisk size: ${(n.sizeG || 0).toFixed(1)} GiB\ncluster_size: 65536\nFormat specific information:\n${fmt === 'vmdk' ? `    cid: ${parseInt(hex(virt, 8), 16)}\n    parent cid: 4294967295\n    create type: streamOptimized\n    extents:\n        [0]:\n            compressed: true\n            virtual size: ${virt * GiB}\n            filename: ${f}\n            cluster size: 65536\n            format:` : fmt === 'vhdx' ? '    log size: 1048576' : '    compat: 1.1'}\nChild node '/file':\n    filename: ${f}\n    protocol type: file\n    file length: ${(n.sizeG || 0).toFixed(1)} GiB (${Math.round((n.sizeG || 0) * GiB)} bytes)\n    disk size: ${(n.sizeG || 0).toFixed(1)} GiB`);
  }
  if (sub === 'convert') {
    const ps = []; let O = null; for (let i = 1; i < a.length; i++) { if (a[i] === '-O') O = a[++i]; else if (a[i] === '-f' || a[i] === '-o') i++; else if (!/^-/.test(a[i])) ps.push(a[i]); }
    if (ps.length < 2 || !O) return E(`qemu-img: Expecting one image file name\nTry 'qemu-img --help' for more information`);
    const src = FS.get(L, S.host, FS.norm(ps[0], S.cwd)); if (!src || src.dir) return E(`qemu-img: Could not open '${ps[0]}': Could not open '${ps[0]}': No such file or directory`);
    if (!['raw', 'qcow2', 'vhdx', 'vmdk', 'vpc'].includes(O)) return E(`qemu-img: Unknown file format '${O}'`);
    const dst = FS.norm(ps[1], S.cwd);
    if (!FS.write(L, S.host, dst, '', { sizeG: src.vmdk ? src.vmdk.size * 0.5 : src.sizeG, vmdk: src.vmdk ? Object.assign({}, src.vmdk) : undefined, conv: O })) return E(`qemu-img: ${ps[1]}: error while converting ${O}: Could not create '${ps[1]}': No such file or directory`);
    L.clock += 60; evp(L, { t: 'qemu-img-convert', to: O, path: dst });
    return R(a.includes('-p') ? '    (100.00/100%)' : '');
  }
  return E(`qemu-img: Command not found: ${sub || ''}\nTry 'qemu-img --help' for more information`);
}

// =====================================================================================  govc (adm-ql01 → vCenter)
const GV = 'govc';
// Horodatage du journal de progression de govc : heure locale, format Go « 02-01-06 15:04:05 ».
function govcTs(t) { const x = iso(t, true); return `${x.slice(8, 10)}-${x.slice(5, 7)}-${x.slice(2, 4)} ${x.slice(11)}`; }
function vmPath(V, v) { return `/${V.dc}/vm/${v.folder}/${v.name}`; }
function hostPath(V, h) { return `/${V.dc}/host/${V.cluster}/${h.name}`; }
function inventory(V) {
  const items = [{ p: `/${V.dc}`, t: 'Datacenter' }, { p: `/${V.dc}/vm`, t: 'Folder' }, { p: `/${V.dc}/host`, t: 'Folder' }, { p: `/${V.dc}/datastore`, t: 'Folder' }, { p: `/${V.dc}/network`, t: 'Folder' }, { p: `/${V.dc}/host/${V.cluster}`, t: 'ClusterComputeResource' }];
  [...new Set(V.vms.map(v => v.folder))].forEach(f => items.push({ p: `/${V.dc}/vm/${f}`, t: 'Folder' }));
  V.vms.forEach(v => items.push({ p: vmPath(V, v), t: 'VirtualMachine', o: v }));
  V.hosts.forEach(h => items.push({ p: hostPath(V, h), t: 'HostSystem', o: h }));
  V.ds.forEach(d => items.push({ p: `/${V.dc}/datastore/${d.name}`, t: 'Datastore', o: d }));
  V.nets.forEach(n => items.push({ p: `/${V.dc}/network/${n}`, t: 'DistributedVirtualPortgroup' }));
  return items;
}
function globRe(p) { return new RegExp('^' + p.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$'); }
function resolveVms(S, V, args) {
  const out = [], miss = [];
  for (const a of args) {
    if (a.includes('/')) { const re = globRe(a.startsWith('/') ? a : `/${V.dc}/vm/${a}`); const m = V.vms.filter(v => re.test(vmPath(V, v))); if (m.length) out.push(...m); else miss.push(a); }
    else { const re = globRe(a); const m = V.vms.filter(v => re.test(v.name)); if (m.length) out.push(...m); else miss.push(a); }
  }
  return { vms: out, miss };
}
function govcAuth(S) {
  const env = S.env;
  if (!env.GOVC_URL) return `${GV}: specify an ESX or vCenter URL`;
  const host = String(env.GOVC_URL).replace(/^https?:\/\//, '').replace(/[:/].*$/, '').replace(/^.*@/, '');
  if (host !== 'vcsa.aurora.local' && host !== '10.10.0.40') return `${GV}: Post "https://${host}/sdk": dial tcp: lookup ${host} on 10.10.0.2:53: no such host`;
  if (!env.GOVC_TLS_CA_CERTS && !/^(1|true)$/i.test(env.GOVC_INSECURE || '')) return `${GV}: Post "https://${host}/sdk": tls: failed to verify certificate: x509: certificate signed by unknown authority`;
  if (env.GOVC_TLS_CA_CERTS && !FS.read(S.L, S.host, FS.norm(env.GOVC_TLS_CA_CERTS, S.cwd))) return `${GV}: open ${env.GOVC_TLS_CA_CERTS}: no such file or directory`;
  const user = env.GOVC_USERNAME || (String(env.GOVC_URL).match(/\/\/([^:@]+)(?::([^@]+))?@/) || [])[1];
  const pass = env.GOVC_PASSWORD || (String(env.GOVC_URL).match(/\/\/[^:@]+:([^@]+)@/) || [])[1];
  if (user !== 'svc-migration@vsphere.local' || pass !== 'Tr0p-L0ng-P0ur-Etre-Devine!2027') return `${GV}: ServerFaultCode: Cannot complete login due to an incorrect user name or password.`;
  return null;
}
function gflags(argv, bools) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; const m = a.match(/^-{1,2}([\w.]+)(?:=(.*))?$/); if (m && !/^-\d/.test(a)) { if (m[2] != null) o[m[1]] = m[2]; else if ((bools || []).includes(m[1])) o[m[1]] = true; else o[m[1]] = argv[++i]; } else o._.push(a); }
  return o;
}
function snapTree(v, o) {
  const kids = p => v.snaps.filter(s => (s.parent || null) === p);
  const lines = []; const walk = (p, d) => kids(p).forEach(s => { lines.push(`${'  '.repeat(d)}${o.i ? '[' + s.id + ']  ' : ''}${o.s ? `[${s.size.toFixed(1)}GB]  ` : ''}${o.D ? `[${iso(s.t)}]  ` : ''}${s.name}${o.d && s.desc ? '  ' + s.desc : ''}`); walk(s.id, d + 1); });
  walk(null, 0); return lines.join('\n');
}
function govc(S, a) {
  const L = S.L, V = L.vmw, sub = a[0], rest = a.slice(1);
  if (!sub || sub === '-h' || sub === 'help') return R('Usage of govc:\n  about                 datastore.info        device.cdrom.eject   device.ls\n  env                   export.ovf            find                 host.info\n  license.ls            ls                    object.rename        snapshot.remove\n  snapshot.tree         version               vm.info              vm.power');
  if (sub === 'version') return R('govc 0.52.0');
  if (sub === 'env') return R(Object.keys(S.env).filter(k => k.startsWith('GOVC_')).sort().map(k => `${k}=${k === 'GOVC_PASSWORD' ? '********' : S.env[k]}`).join('\n'));
  const known = ['about', 'ls', 'find', 'vm.info', 'host.info', 'datastore.info', 'license.ls', 'snapshot.tree', 'snapshot.remove', 'device.ls', 'device.info', 'device.cdrom.eject', 'vm.power', 'export.ovf', 'object.rename', 'vm.change', 'snapshot.create', 'events', 'metric.sample', 'vm.destroy', 'tags.ls'];
  if (!known.includes(sub)) return E(`${GV}: unknown command "${sub}"`);
  const auth = govcAuth(S); if (auth) { evp(L, { t: 'govc-fail', why: auth }); return E(auth); }
  evp(L, { t: 'govc', sub, tls: S.env.GOVC_TLS_CA_CERTS ? 'ca' : 'insecure' });
  if (sub === 'about') return R(`FullName:     VMware vCenter Server ${V.ver} build-${V.build}\nName:         VMware vCenter Server\nVendor:       VMware, Inc.\nVersion:      ${V.ver}\nBuild:        ${V.build}\nOS type:      linux-x64\nAPI type:     VirtualCenter\nAPI version:  8.0.3.0\nProduct ID:   vpx\nUUID:         ${uuid(4242)}`);
  if (sub === 'ls') {
    const o = gflags(rest, ['l', 'i']); const base = (o._[0] || '/').replace(/\/+$/, '') || '/';
    const inv = inventory(V); let rows;
    if (base.includes('*')) { const re = globRe(base); rows = inv.filter(x => re.test(x.p)); }
    else { const pre = base === '/' ? '/' : base + '/'; rows = inv.filter(x => x.p.startsWith(pre) && !x.p.slice(pre.length).includes('/')); if (!rows.length && !inv.some(x => x.p === base) && base !== '/') return E(`${GV}: ${base} not found`); }
    if (o.t) rows = rows.filter(x => x.t === o.t);
    evp(L, { t: 'govc-ls', path: base });
    return R(rows.map(x => o.l ? `${x.p} (${x.t})` : x.p).join('\n'));
  }
  if (sub === 'find') {
    const o = gflags(rest); const root = o._[0] || '.'; const map = { m: 'VirtualMachine', h: 'HostSystem', s: 'Datastore', n: 'DistributedVirtualPortgroup', c: 'ClusterComputeResource', f: 'Folder', d: 'Datacenter' };
    let rows = inventory(V).filter(x => x.p !== '/');
    const rootP = root === '/' || root === '.' ? '' : root.replace(/\/+$/, '');
    rows = rows.filter(x => !rootP || x.p.startsWith(rootP + '/'));
    if (o.type) { if (!map[o.type]) return E(`${GV}: invalid type "${o.type}"`); rows = rows.filter(x => x.t === map[o.type]); }
    if (o.name) { const re = globRe(o.name); rows = rows.filter(x => re.test(x.p.split('/').pop())); }
    if (o['runtime.powerState']) rows = rows.filter(x => x.o && x.o.power === o['runtime.powerState']);
    evp(L, { t: 'govc-find', type: o.type || null, n: rows.length });
    return R(rows.map(x => root === '.' ? '.' + x.p.slice(V.dc.length + 1) : x.p).join('\n'));
  }
  if (sub === 'vm.info') {
    const o = gflags(rest, ['r', 'e', 'g', 'json']); if (!o._.length) return R('');
    const { vms, miss } = resolveVms(S, V, o._);
    const out = vms.map(v => {
      const hostUse = v.power === 'poweredOn' ? Math.round(v.mem * (0.55 + v.memPk / (v.mem / 1024) * 0.3)) : 0;
      let s = `Name:           ${v.name}\n  Path:         ${vmPath(V, v)}\n  UUID:         ${v.uuid}\n  Guest name:   ${v.guest}\n  Memory:       ${v.mem}MB\n  CPU:          ${v.cpu} vCPU(s)\n  Power state:  ${v.power}\n  Boot time:    ${v.power === 'poweredOn' ? iso(v.boot) + ' +0000 UTC' : '<nil>'}\n  IP address:   ${v.power === 'poweredOn' ? v.ip : ''}\n  Host:         ${v.host}`;
      if (o.r) {
        const comm = v.disks.reduce((x, d) => x + (d.thin ? d.size * 0.55 : d.size), 0) + v.snaps.reduce((x, k) => x + k.size, 0);
        s += `\n  CPU usage:    ${v.power === 'poweredOn' ? Math.round(v.cpu * 2900 * v.cpuPk / 100 * 0.6) : 0}MHz\n  Host memory usage:   ${hostUse}MB\n  Guest memory usage:  ${v.power === 'poweredOn' ? Math.round(v.memPk * 1024 * 0.8) : 0}MB\n  Storage committed:   ${comm.toFixed(1)}GB\n  Storage uncommitted: ${v.disks.reduce((x, d) => x + (d.thin ? d.size * 0.45 : 0), 0).toFixed(1)}GB\n  Storage unshared:    ${comm.toFixed(1)}GB\n  Storage:      ${[...new Set(v.disks.map(d => d.ds))].join(', ')}\n  Network:      ${v.net}`;
      }
      if (o.e) s += `\n  ExtraConfig:\n    firmware:         ${v.fw}\n    tools.guest.desktop.autolock: TRUE\n    guestinfo.vmware.components.available: ${v.win ? 'none' : 'open-vm-tools'}`;
      return s;
    });
    if (miss.length) return { out: out.join('\n') + (out.length ? '\n' : ''), err: `${GV}: vm '${miss[0]}' not found\n`, code: 1 };
    evp(L, { t: 'govc-vminfo', names: vms.map(v => v.name), r: !!o.r });
    return R(out.join('\n'));
  }
  if (sub === 'host.info') {
    const o = gflags(rest, ['r']); let hs = V.hosts;
    if (o._.length) { const sel = []; for (const x of o._) { const re = globRe(x.includes('/') ? x : `/${V.dc}/host/${V.cluster}/${x}`); const m = V.hosts.filter(h => re.test(hostPath(V, h)) || re.test(`/${V.dc}/host/${V.cluster}/${h.name.split('.')[0]}`)); if (!m.length) return E(`${GV}: host '${x}' not found`); sel.push(...m); } hs = sel; }
    else if (!o.host) return E(`${GV}: default host resolves to multiple instances, please specify`);
    const used = h => V.vms.filter(v => v.host === h.name && v.power === 'poweredOn');
    evp(L, { t: 'govc-hostinfo', n: hs.length });
    return R(hs.map(h => { const u = used(h); const mu = u.reduce((x, v) => x + Math.round(v.mem * (0.55 + v.memPk / (v.mem / 1024) * 0.3)), 0) + 9800; const cu = u.reduce((x, v) => x + Math.round(v.cpu * 2900 * v.cpuPk / 100 * 0.6), 0) + 1400; return `Name:              ${h.name}\n  Path:            ${hostPath(V, h)}\n  Manufacturer:    Dell Inc.\n  Logical CPUs:    ${h.sockets * h.cores * 2} CPUs @ ${h.mhz}MHz\n  Processor type:  ${h.cpu}\n  CPU usage:       ${cu} MHz (${(100 * cu / (h.sockets * h.cores * h.mhz)).toFixed(1)}%)\n  Memory:          ${h.memMB}MB\n  Memory usage:    ${mu} MB (${(100 * mu / h.memMB).toFixed(1)}%)\n  Boot time:       2026-09-14 02:11:05 +0000 UTC\n  State:           connected`; }).join('\n'));
  }
  if (sub === 'datastore.info') { const o = gflags(rest); const ds = o._.length ? V.ds.filter(d => o._.some(x => globRe(x.split('/').pop()).test(d.name))) : V.ds; if (!ds.length) return E(`${GV}: datastore '${o._[0]}' not found`); return R(ds.map(d => `Name:        ${d.name}\n  Path:      /${V.dc}/datastore/${d.name}\n  Type:      ${d.type}\n  URL:       ${d.type === 'VMFS' ? 'ds:///vmfs/volumes/6512a9f4-3c1b0e22-91d7-3cecef410a10/' : 'ds:///vmfs/volumes/9a3e21c0-77b1e4f2/'}\n  Capacity:  ${d.cap.toFixed(1)} GB\n  Free:      ${d.free.toFixed(1)} GB`).join('\n')); }
  if (sub === 'license.ls') { evp(L, { t: 'govc-license' }); return R(table(V.licences.map(l => [l.key, l.product, l.used, l.total]), ['Key', 'Product', 'Used', 'Total'], { sep: '  ' })); }
  const vmArg = o => { if (!o.vm) return [null, E(`${GV}: please specify a vm`)]; const { vms } = resolveVms(S, V, [o.vm]); if (!vms.length) return [null, E(`${GV}: vm '${o.vm}' not found`)]; return [vms[0], null]; };
  if (sub === 'snapshot.tree') {
    const o = gflags(rest, ['D', 'i', 's', 'd', 'f', 'C', 'c']); const [v, e] = vmArg(o); if (e) return e;
    evp(L, { t: 'govc-snaptree', vm: v.name }); return R(snapTree(v, o));
  }
  if (sub === 'snapshot.remove') {
    const o = gflags(rest, ['r', 'c']); const [v, e] = vmArg(o); if (e) return e;
    const name = o._[0]; if (!name) return E(`${GV}: snapshot.remove: invalid argument (missing name)`);
    if (name === '*') { if (!v.snaps.length) return R(''); v.snaps = []; L.clock += 30; return R(`[${govcTs(L.clock)}] Removing all snapshots... OK`); }
    const s = v.snaps.find(x => x.name === name || x.id === name); if (!s) return E(`${GV}: snapshot "${name}" not found`);
    const drop = [s.id]; if (o.r) { let more = true; while (more) { more = false; v.snaps.forEach(x => { if (x.parent && drop.includes(x.parent) && !drop.includes(x.id)) { drop.push(x.id); more = true; } }); } }
    else v.snaps.forEach(x => { if (x.parent === s.id) x.parent = s.parent; });
    v.snaps = v.snaps.filter(x => !drop.includes(x.id)); L.clock += 20;
    return R(`[${govcTs(L.clock)}] Removing snapshot ${s.name}... OK`);
  }
  if (sub === 'device.ls') {
    const o = gflags(rest); const [v, e] = vmArg(o); if (e) return e;
    const rows = [['ide-200', 'VirtualIDEController', 'IDE 0'], ['ide-201', 'VirtualIDEController', 'IDE 1'], ['pci-100', 'VirtualPCIController', 'PCI controller 0'], [v.scsi === 'pvscsi' ? 'pvscsi-1000' : 'lsilogic-sas-1000', v.scsi === 'pvscsi' ? 'ParaVirtualSCSIController' : 'VirtualLsiLogicSASController', v.scsi === 'pvscsi' ? 'VMware paravirtual SCSI' : 'LSI Logic SAS']];
    rows.push(['cdrom-3000', 'VirtualCdrom', v.cdrom && v.cdrom.connected ? `ISO ${v.cdrom.iso}` : 'Remote device']);
    v.disks.forEach((d, i) => rows.push([`disk-1000-${i}`, 'VirtualDisk', `${(d.size * 1048576).toLocaleString('en-US')} KB`]));
    rows.push(['ethernet-0', 'VirtualVmxnet3', v.net]);
    evp(L, { t: 'govc-devls', vm: v.name });
    return R(table(rows, ['', '', ''], { sep: '  ' }).split('\n').slice(1).join('\n'));
  }
  if (sub === 'device.info') {
    const o = gflags(rest); const [v, e] = vmArg(o); if (e) return e;
    const want = o._.length ? o._ : ['ethernet-0', 'cdrom-3000'].concat(v.disks.map((d, i) => `disk-1000-${i}`));
    const out = [];
    for (const d of want) {
      if (d === 'ethernet-0') out.push(`Name:               ethernet-0\n  Type:             VirtualVmxnet3\n  Label:            Network adapter 1\n  Summary:          ${v.net}\n  Key:              4000\n  Controller:       pci-100\n  Unit number:      7\n  Connected:        ${v.power === 'poweredOn'}\n  Start connected:  true\n  Guest control:    true\n  Status:           ok\n  MAC Address:      ${v.mac}\n  Address type:     assigned`);
      else if (d === 'cdrom-3000') out.push(`Name:               cdrom-3000\n  Type:             VirtualCdrom\n  Label:            CD/DVD drive 1\n  Summary:          ${v.cdrom && v.cdrom.connected ? 'ISO ' + v.cdrom.iso : 'Remote device'}\n  Key:              3000\n  Controller:       ide-200\n  Unit number:      0\n  Connected:        ${!!(v.cdrom && v.cdrom.connected)}\n  Start connected:  ${!!(v.cdrom && v.cdrom.connected)}`);
      else if (/^disk-1000-\d+$/.test(d) && v.disks[+d.split('-')[2]]) { const k = v.disks[+d.split('-')[2]]; out.push(`Name:               ${d}\n  Type:             VirtualDisk\n  Label:            Hard disk ${+d.split('-')[2] + 1}\n  Summary:          ${(k.size * 1048576).toLocaleString('en-US')} KB\n  Key:              ${2000 + +d.split('-')[2]}\n  Controller:       ${v.scsi === 'pvscsi' ? 'pvscsi-1000' : 'lsilogic-sas-1000'}\n  Unit number:      ${d.split('-')[2]}\n  File:             ${k.file}\n  Thin provisioned: ${k.thin}`); }
      else return E(`${GV}: device '${d}' not found`);
    }
    evp(L, { t: 'govc-devinfo', vm: v.name, dev: want.join(',') });
    return R(out.join('\n'));
  }
  if (sub === 'device.cdrom.eject') { const o = gflags(rest); const [v, e] = vmArg(o); if (e) return e; if (o.device && o.device !== 'cdrom-3000') return E(`${GV}: device '${o.device}' not found`); if (v.cdrom) v.cdrom.connected = false; v.cdrom = v.cdrom ? { iso: null, connected: false } : null; evp(L, { t: 'govc-eject', vm: v.name }); return R(''); }
  if (sub === 'vm.power') {
    const o = gflags(rest, ['on', 'off', 's', 'r', 'suspend', 'reset', 'force', 'M']); const { vms, miss } = resolveVms(S, V, o._);
    if (miss.length) return E(`${GV}: vm '${miss[0]}' not found`);
    if (!vms.length) return E(`${GV}: vm.power: invalid argument (need exactly one power operation)`);
    const op = o.on ? 'on' : o.off ? 'off' : o.s ? 's' : o.r ? 'r' : o.suspend ? 'suspend' : null; if (!op) return E(`${GV}: vm.power: invalid argument (need exactly one power operation)`);
    const out = []; let err = '';
    for (const v of vms) {
      if (op === 'on') { if (v.power === 'poweredOn' && !o.force) { err += `${GV}: The attempted operation cannot be performed in the current state (Powered on).\n`; continue; } v.power = 'poweredOn'; out.push(`Powering on VirtualMachine:${v.moid}... OK`); }
      if (op === 'off') { if (v.power === 'poweredOff') { err += `${GV}: The attempted operation cannot be performed in the current state (Powered off).\n`; continue; } v.power = 'poweredOff'; v.hard = true; out.push(`Powering off VirtualMachine:${v.moid}... OK`); }
      if (op === 's') { if (v.power !== 'poweredOn') { err += `${GV}: The attempted operation cannot be performed in the current state (Powered off).\n`; continue; } if (v.tools !== 'toolsOk') { err += `${GV}: Cannot complete operation because VMware Tools is not running in this virtual machine.\n`; continue; } v.power = 'poweredOff'; v.hard = false; L.clock += 25; out.push(`Shutdown guest VirtualMachine:${v.moid}... OK`); }
      if (op === 'r') { out.push(`Reboot guest VirtualMachine:${v.moid}... OK`); }
      if (op === 'suspend') { v.power = 'suspended'; out.push(`Suspending VirtualMachine:${v.moid}... OK`); }
      evp(L, { t: 'govc-power', vm: v.name, op });
    }
    return { out: out.join('\n') + (out.length ? '\n' : ''), err, code: err ? 1 : 0 };
  }
  if (sub === 'export.ovf') {
    const o = gflags(rest, ['sha', 'f', 'i']); const [v, e] = vmArg(o); if (e) return e;
    const dir = o._[0]; if (!dir) return E(`${GV}: export.ovf: invalid argument (missing target directory)`);
    if (v.power !== 'poweredOff') return E(`${GV}: The operation is not allowed in the current state.`);
    const base = FS.norm(dir.replace(/^~/, S.home), S.cwd);
    if (!isDir(S, base)) return E(`${GV}: mkdir ${base}/${v.name}: no such file or directory`);
    if (!base.startsWith('/mnt/migration')) return E(`[simulateur] exporte sur le partage NAS (/mnt/migration) : le poste n'a pas la place pour ${v.disks.reduce((x, d) => x + d.size, 0)} Go de disques.`);
    if (FS.get(L, S.host, base + '/' + v.name + '/' + v.name + '.ovf') && !o.f) return E(`${GV}: File ${base}/${v.name}/${v.name}.ovf already exists`);
    VZ.exportNas(L, v.name);
    // govc réécrit sa ligne de progression (\r) : à la fin, il reste une ligne « ... OK » par disque, horodatée à sa fin.
    evp(L, { t: 'export', vm: v.name, clean: !v.hard });
    return R(v.disks.map((d, i) => { L.clock += Math.round((d.thin ? d.size * 0.55 : d.size) * 2); return `[${govcTs(L.clock)}] Downloading ${v.name}-disk-${i}.vmdk... OK`; }).join('\n'));
  }
  if (sub === 'object.rename') {
    const [p, nn] = rest; if (!p || !nn) return E(`${GV}: object.rename: invalid argument`);
    const { vms } = resolveVms(S, V, [p]); if (!vms.length) return E(`${GV}: object '${p}' not found`);
    if (V.vms.some(v => v.name === nn)) return E(`${GV}: The name '${nn}' already exists.`);
    vms[0].name = nn; evp(L, { t: 'govc-rename', to: nn }); return R('');
  }
  return E(`[simulateur] « govc ${sub} » n'est pas nécessaire dans ce scénario.`);
}

// =====================================================================================  ssh entre nœuds du cluster
function sshCmd(S, a) {
  if (S.host !== 'pve01') return E(`ssh: connect to host ${(a[1] || '').replace(/^.*@/, '')} port 22: Connection refused`, 255);
  const args = a.slice(1).filter(x => !/^-/.test(x)); const target = (args[0] || '').replace(/^root@/, '');
  const nodes = { pve02: 'pve02', pve03: 'pve03', '10.10.0.12': 'pve02', '10.10.0.13': 'pve03', pve01: 'pve01', '10.10.0.11': 'pve01' };
  if (!nodes[target]) return E(`ssh: Could not resolve hostname ${target}: Name or service not known`, 255);
  const cmd = args.slice(1).join(' ');
  if (!cmd) return E(`[simulateur] pas de session interactive : passe la commande en argument, par exemple « ssh ${target} 'qm list' ».`);
  const S2 = { L: S.L, host: nodes[target], node: nodes[target], kind: 'bash', cwd: '/root', home: '/root', user: 'root', env: Object.assign({}, S.env, { HOSTNAME: nodes[target] }), code: 0, hist: [] };
  const r = runLine(S2, cmd, true);
  return { out: r.out, code: r.code };
}

// =====================================================================================  aiguillage bash
const TOPS = {
  'adm-ql01': ['govc', 'cat', 'ls', 'cd', 'pwd', 'echo', 'export', 'unset', 'env', 'source', 'mkdir', 'touch', 'rm', 'cp', 'mv', 'head', 'tail', 'grep', 'wc', 'sort', 'uniq', 'tee', 'less', 'hostname', 'whoami', 'date', 'df', 'free', 'ping', 'ip', 'clear', 'history', 'help', 'sleep', 'which', 'du'],
  pve01: ['qm', 'pct', 'pvesm', 'pvesh', 'pvecm', 'pveam', 'pveversion', 'ha-manager', 'vzdump', 'qemu-img', 'ceph', 'ssh', 'cat', 'ls', 'cd', 'pwd', 'echo', 'export', 'env', 'mkdir', 'touch', 'rm', 'cp', 'head', 'tail', 'grep', 'wc', 'sort', 'tee', 'less', 'hostname', 'date', 'uptime', 'df', 'free', 'lscpu', 'nproc', 'ip', 'ping', 'clear', 'history', 'help', 'sleep', 'which', 'du'],
};
TOPS.pve02 = TOPS.pve01; TOPS.pve03 = TOPS.pve01;
const HELP = {
  'adm-ql01': `Poste d'administration de Quentin (Debian 13, bash 5.2). Commandes disponibles :
  govc about | ls | find | vm.info [-r] | host.info | datastore.info | license.ls
       snapshot.tree | snapshot.remove | device.ls | device.info | device.cdrom.eject | vm.power | export.ovf | object.rename | env
  source <fichier>, export, env, cat, ls, cd, grep, head, tail, wc, sort, tee, mkdir, cp, mv, rm, df, ping…
Rappels : govc lit sa configuration dans les variables GOVC_* ; le partage NFS de migration est monté sur /mnt/migration.`,
  pve01: `Nœud pve01 du cluster aurora-pve (Proxmox VE 9.1, shell root). Commandes disponibles :
  qm      list | config | create | set | start | shutdown | stop | reboot | status | pending | guest cmd
          importovf | disk import | disk move | disk resize | migrate | snapshot | listsnapshot | destroy
  pct     list | create | start | stop | config | set | exec | status
  pvesm   status | list | add nfs | set | scan nfs        pveam  update | available | download | list
  pvesh   get | set | create | delete <chemin API>       pvecm  status | nodes
  ha-manager status | config | add | set | remove | crm-command | rules add|set|config|remove
  vzdump, qemu-img info|convert, ceph -s, pveversion, ssh pve02|pve03 '<commande>'
  cat (y compris /etc/pve/…), ls, cd, grep, head, tail, df, free, lscpu, ip -br a…`,
};
function runCmd(S, argv, input) {
  if (!argv.length) return R('');
  const L = S.L, cmd = argv[0];
  if (/^[A-Za-z_]\w*=/.test(cmd) && argv.length === 1) { const i = cmd.indexOf('='); S.env[cmd.slice(0, i)] = cmd.slice(i + 1); return R(''); }
  if (cmd === 'help') return R(HELP[S.host] || HELP.pve01);
  if (cmd === 'sudo') return S.user === 'root' ? runCmd(S, argv.slice(1), input) : E(`[simulateur] sudo n'est pas nécessaire : govc parle au vCenter avec le compte de service.`);
  const c = common(S, argv, input); if (c) return c;
  if (S.host === 'adm-ql01') {
    if (cmd === 'govc') return govc(S, argv.slice(1));
    if (VZ.tools[cmd] || ['ssh', 'qemu-img'].includes(cmd)) return E(`bash: ${cmd}: command not found\n(indice : cette commande se lance sur un nœud Proxmox, pas sur le poste d'administration)`, 127);
  } else {
    if (cmd === 'ssh') return sshCmd(S, argv);
    if (cmd === 'qemu-img') return qemuImg(S, argv.slice(1));
    if (cmd === 'govc') return E(`-bash: govc: command not found`, 127);
    if (VZ.tools[cmd]) {
      const r = VZ.tools[cmd]({ L, node: S.node, ev: e => evp(L, Object.assign({ node: S.node }, e)) }, argv.slice(1));
      return r.code ? { out: '', err: r.out + (r.out.endsWith('\n') ? '' : '\n'), code: r.code } : R(r.out);
    }
  }
  if (/^[A-Z][a-z]+-[A-Z]/.test(cmd)) return E(`-bash: ${cmd}: command not found\n(indice : c'est une cmdlet PowerShell — elle se lance sur HV01)`, 127);
  return E(`-bash: ${cmd}: command not found`, 127);
}

// =====================================================================================  Windows PowerShell 5.1 + module Hyper-V (HV01)
const MB = 1048576, GBy = 1073741824;
function psTok(src) {
  const toks = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === '#') break;
    if (c === "'") { let j = i + 1, s = ''; while (j < src.length) { if (src[j] === "'" && src[j + 1] === "'") { s += "'"; j += 2; continue; } if (src[j] === "'") break; s += src[j++]; } if (j >= src.length) return { err: "The string is missing the terminator: '." }; toks.push({ t: 's', v: s, q: 1 }); i = j + 1; continue; }
    if (c === '"') { let j = i + 1, s = ''; while (j < src.length && src[j] !== '"') { if (src[j] === '`') { s += src[j + 1] || ''; j += 2; continue; } s += src[j++]; } if (j >= src.length) return { err: 'The string is missing the terminator: ".' }; toks.push({ t: 's', v: s, q: 2 }); i = j + 1; continue; }
    if (c === '{') { let d = 0, j = i; for (; j < src.length; j++) { if (src[j] === '{') d++; if (src[j] === '}' && --d === 0) break; } if (j >= src.length) return { err: "Missing closing '}' in statement block or type definition." }; toks.push({ t: 'b', v: src.slice(i + 1, j).trim() }); i = j + 1; continue; }
    if (c === '(') { let d = 0, j = i; for (; j < src.length; j++) { if (src[j] === '(') d++; if (src[j] === ')' && --d === 0) break; } if (j >= src.length) return { err: "Missing closing ')' in expression." }; toks.push({ t: 'x', v: src.slice(i + 1, j).trim() }); i = j + 1; continue; }
    if (c === ',') { toks.push({ t: ',' }); i++; continue; }
    let j = i; while (j < src.length && !/[\s,'"{}()]/.test(src[j])) j++;
    const w = src.slice(i, j); i = j;
    if (/^-[A-Za-z][\w]*:?$/.test(w) && w !== '-eq' && w !== '-ne' && w !== '-like' && w !== '-match' && w !== '-gt' && w !== '-lt' && w !== '-ge' && w !== '-le') { const m = w.match(/^-([\w]+)(:?)$/); toks.push({ t: 'p', n: m[1], colon: !!m[2] }); continue; }
    toks.push({ t: 's', v: w, q: 0 });
  }
  return { toks };
}
function psVal(tok) {
  if (!tok) return undefined;
  if (tok.t === 'b') return { block: tok.v };
  if (tok.t === 'x') return { expr: tok.v };
  if (tok.q) return tok.v;
  const v = tok.v;
  if (/^\$true$/i.test(v)) return true;
  if (/^\$false$/i.test(v)) return false;
  if (/^\$null$/i.test(v)) return null;
  const m = v.match(/^(\d+(?:\.\d+)?)(KB|MB|GB|TB)$/i);
  if (m) return Math.round(+m[1] * { kb: 1024, mb: MB, gb: GBy, tb: GBy * 1024 }[m[2].toLowerCase()]);
  if (/^\d+$/.test(v)) return +v;
  return v;
}
// regroupe « a,b,c » en tableaux puis lie paramètres nommés et positionnels
function psBind(toks) {
  const items = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === ',') { const prev = items[items.length - 1]; const nx = toks[++i]; if (!prev || !nx || nx.t === 'p') return { err: 'Missing expression after \',\'.' }; const val = psVal(nx); prev.v = Array.isArray(prev.v) ? prev.v.concat([val]) : [prev.v, val]; continue; }
    if (t.t === 'p') { items.push({ p: t.n, colon: t.colon }); continue; }
    items.push({ v: psVal(t) });
  }
  const named = {}, pos = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.p) { const nx = items[i + 1]; if (it.colon) { named[it.p.toLowerCase()] = { n: it.p, v: nx ? nx.v : true }; i++; } else if (nx && !nx.p) { named[it.p.toLowerCase()] = { n: it.p, v: nx.v, maybeSwitch: true }; i++; } else named[it.p.toLowerCase()] = { n: it.p, v: true, sw: true }; continue; }
    pos.push(it.v);
  }
  return { named, pos };
}
const HOSTMAP = { hv01: 'HV01', 'hv01.aurora.local': 'HV01', localhost: 'HV01', '.': 'HV01', hv02: 'HV02', 'hv02.aurora.local': 'HV02', 'hv-dr01': 'HV-DR01', 'hv-dr01.aurora.local': 'HV-DR01' };
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
class PsErr { constructor(msg, cat, id) { this.msg = msg; this.cat = cat || 'InvalidOperation'; this.id = id || 'InvalidOperation'; } }
const fail = (msg, cat, id) => { throw new PsErr(msg, cat, id); };
function hostsOf(S, p) { const cn = p.computername ? arr(p.computername.v) : ['HV01']; return cn.map(c => { const h = HOSTMAP[String(c).toLowerCase()]; if (!h) fail(`Hyper-V was unable to find the computer '${c}'. Verify the computer name and that the Hyper-V Virtual Machine Management service is running.`, 'ObjectNotFound', 'ObjectNotFound'); return h; }); }
function findVms(S, p, input, opts = {}) {
  const hosts = hostsOf(S, p), L = S.L;
  const names = arr((p.vmname || p.name || {}).v).concat(opts.pos || []).filter(x => x != null);
  if (!names.length && input && input.length && input[0].__t === 'VM') return input.map(o => [o.__h, L.hv[o.__h].vms.find(v => v.name === o.Name)]).filter(x => x[1]);
  if (!names.length) { if (opts.all) return hosts.flatMap(h => L.hv[h].vms.map(v => [h, v])); fail(`Cannot validate argument on parameter 'VMName'. The argument is null or empty.`, 'InvalidData', 'ParameterArgumentValidationError'); }
  const res = [];
  for (const n of names) {
    const re = new RegExp('^' + String(n).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
    const m = hosts.flatMap(h => L.hv[h].vms.filter(v => re.test(v.name)).map(v => [h, v]));
    if (!m.length && !String(n).includes('*')) fail(`Hyper-V was unable to find a virtual machine with name "${n}".`, 'InvalidArgument', 'InvalidParameter');
    res.push(...m);
  }
  return res;
}
const bytesMB = b => Math.round(b / MB);
function vmObj(L, h, v) {
  const run = v.state === 'Running'; const boot = VZ.hvBoot(L.hv[h], v);
  return { __t: 'VM', __h: h, Name: v.name, State: v.state, CPUUsage: run ? (boot.st === 'ok' ? 3 : 0) : 0, MemoryAssigned: run ? v.mem.start * MB : 0, Uptime: run ? `${v.up >= 86400 ? Math.floor(v.up / 86400) + '.' : ''}${two(Math.floor(v.up % 86400 / 3600))}:${two(Math.floor(v.up % 3600 / 60))}:${two(v.up % 60)}.${'4170000'}` : '00:00:00', Status: v.repl && v.repl.mode === 'Replica' ? 'Operating normally' : 'Operating normally', Version: v.ver, Generation: v.gen, ProcessorCount: v.cpu, MemoryStartup: v.mem.start * MB, DynamicMemoryEnabled: v.mem.dyn, MemoryMinimum: v.mem.min * MB, MemoryMaximum: v.mem.max * MB, Path: `${v.path}\\${v.name}`, CheckpointType: v.ck, AutomaticStartAction: v.autoStart, AutomaticStartDelay: v.autoDelay, AutomaticStopAction: v.autoStop, ComputerName: h, VMId: v.id, ReplicationState: v.repl ? v.repl.state : 'Disabled', ReplicationHealth: v.repl ? v.repl.health : 'NotApplicable', ReplicationMode: v.repl ? v.repl.mode : 'None', Heartbeat: run && boot.st === 'ok' ? 'OkApplicationsUnknown' : null, Notes: v.notes || '' };
}
const VIEWS = {
  VM: [['Name', 'Name'], ['State', 'State'], ['CPUUsage(%)', 'CPUUsage', 1], ['MemoryAssigned(M)', o => bytesMB(o.MemoryAssigned), 1], ['Uptime', 'Uptime'], ['Status', 'Status'], ['Version', 'Version']],
  Switch: [['Name', 'Name'], ['SwitchType', 'SwitchType'], ['NetAdapterInterfaceDescription', 'NetAdapterInterfaceDescription']],
  NetAdapter: [['Name', 'Name'], ['InterfaceDescription', 'InterfaceDescription'], ['ifIndex', 'ifIndex', 1], ['Status', 'Status'], ['MacAddress', 'MacAddress'], ['LinkSpeed', 'LinkSpeed', 1]],
  Proc: [['VMName', 'VMName'], ['Count', 'Count', 1], ['CompatibilityForMigrationEnabled', 'CompatibilityForMigrationEnabled'], ['CompatibilityForOlderOperatingSystemsEnabled', 'CompatibilityForOlderOperatingSystemsEnabled']],
  Mem: [['VMName', 'VMName'], ['DynamicMemoryEnabled', 'DynamicMemoryEnabled'], ['Minimum(M)', o => bytesMB(o.Minimum), 1], ['Startup(M)', o => bytesMB(o.Startup), 1], ['Maximum(M)', o => bytesMB(o.Maximum), 1]],
  NA: [['Name', 'Name'], ['IsManagementOs', 'IsManagementOs'], ['VMName', 'VMName'], ['SwitchName', 'SwitchName'], ['MacAddress', 'MacAddress'], ['Status', 'Status'], ['IPAddresses', o => `{${o.IPAddresses.join(', ')}}`]],
  Vlan: [['VMName', 'VMName'], ['VMNetworkAdapterName', 'VMNetworkAdapterName'], ['Mode', 'OperationMode'], ['VlanList', 'AccessVlanId']],
  Fw: [['VMName', 'VMName'], ['SecureBoot', 'SecureBoot'], ['SecureBootTemplate', 'SecureBootTemplate'], ['PreferredNetworkBootProtocol', 'PreferredNetworkBootProtocol'], ['BootOrder', o => '{' + o.BootOrder.join(', ') + '}']],
  Hdd: [['VMName', 'VMName'], ['ControllerType', 'ControllerType'], ['ControllerNumber', 'ControllerNumber', 1], ['ControllerLocation', 'ControllerLocation', 1], ['DiskNumber', 'DiskNumber'], ['Path', 'Path']],
  Ckpt: [['VMName', 'VMName'], ['Name', 'Name'], ['SnapshotType', 'SnapshotType'], ['CreationTime', 'CreationTime'], ['ParentSnapshotName', 'ParentSnapshotName']],
  Host: [['Name', 'Name'], ['LogicalProcessorCount', 'LogicalProcessorCount', 1], ['MemoryCapacity(M)', o => bytesMB(o.MemoryCapacity), 1], ['VirtualMachineMigrationEnabled', 'VirtualMachineMigrationEnabled']],
  MigNet: [['Subnet', 'Subnet'], ['Priority', 'Priority', 1], ['CimSession', 'ComputerName']],
  ReplSrv: [['RepEnabled', 'ReplicationEnabled'], ['AuthType', 'AllowedAuthenticationType'], ['KerbAuthPort', 'KerberosAuthenticationPort', 1], ['CertAuthPort', 'CertificateAuthenticationPort', 1], ['AllowAnyServer', 'ReplicationAllowedFromAnyServer']],
  Repl: [['VMName', 'VMName'], ['State', 'State'], ['Health', 'Health'], ['Mode', 'Mode'], ['FrequencySec', 'FrequencySec', 1], ['PrimaryServer', 'PrimaryServer'], ['ReplicaServer', 'ReplicaServer'], ['ReplicaPort', 'ReplicaPort', 1], ['AuthType', 'AuthType']],
  ReplM: [['VMName', 'VMName'], ['State', 'State'], ['Health', 'Health'], ['LReplTime', 'LastReplicationTime'], ['PReplSize(M)', 'PendingReplicationSize', 1], ['AvgLatency', 'AverageReplicationLatency'], ['AvgReplSize(M)', 'AverageReplicationSize', 1], ['Relationship', 'Relationship']],
  Int: [['VMName', 'VMName'], ['Name', 'Name'], ['Enabled', 'Enabled'], ['PrimaryStatusDescription', 'PrimaryStatusDescription'], ['SecondaryStatusDescription', 'SecondaryStatusDescription']],
  Sec: [['TpmEnabled', 'TpmEnabled'], ['KsdEnabled', 'KsdEnabled'], ['Shielded', 'Shielded'], ['EncryptStateAndVmMigrationTraffic', 'EncryptStateAndVmMigrationTraffic'], ['VirtualizationBasedSecurityOptOut', 'VirtualizationBasedSecurityOptOut']],
  Fwr: [['Name', 'Name'], ['DisplayName', 'DisplayName'], ['Enabled', 'Enabled'], ['Direction', 'Direction'], ['Action', 'Action'], ['PSComputerName', 'PSComputerName']],
  Item: [['Mode', 'Mode'], ['LastWriteTime', 'LastWriteTime'], ['Length', 'Length', 1], ['Name', 'Name']],
  Tnc: [['ComputerName', 'ComputerName'], ['RemoteAddress', 'RemoteAddress'], ['RemotePort', 'RemotePort', 1], ['TcpTestSucceeded', 'TcpTestSucceeded']],
};
function show(v) { if (v === true) return 'True'; if (v === false) return 'False'; if (v == null) return ''; if (Array.isArray(v)) return '{' + v.join(', ') + '}'; return String(v); }
function fmtTable(objs, cols) {
  if (!objs.length) return '';
  const heads = cols.map(c => c[0]), get = (o, c) => show(typeof c[1] === 'function' ? c[1](o) : o[c[1]]);
  const rows = objs.map(o => cols.map(c => get(o, c)));
  const w = heads.map((h, i) => Math.max(h.length, ...rows.map(r => r[i].length)));
  const line = r => r.map((x, i) => cols[i][2] ? lpad(x, w[i]) : pad(x, w[i])).join(' ').replace(/\s+$/, '');
  // Windows PowerShell 5.1 : les tirets sous l'en-tête ont la longueur du libellé, pas celle de la colonne.
  const dash = heads.map((h, i) => cols[i][2] ? lpad('-'.repeat(h.length), w[i]) : pad('-'.repeat(h.length), w[i]));
  return '\n' + [line(heads), dash.join(' ').replace(/\s+$/, '')].concat(rows.map(line)).join('\n') + '\n';
}
// Vue FileSystem de PowerShell 5.1 (Mode 8, LastWriteTime 25 à droite, Length 14 à droite), culture fr-FR.
function fmtItems(objs) {
  const lwt = t => { const m = String(t).match(/^(\S+) (\d+:\d+)/); return m ? m[1] + ' ' + lpad(m[2], 8) : String(t); };
  const row = o => pad(o.Mode, 8) + lpad(lwt(o.LastWriteTime), 25) + ' ' + lpad(String(o.Length), 14) + ' ' + o.Name;
  return '\n\n' + ['Mode                LastWriteTime         Length Name', '----                -------------         ------ ----'].concat(objs.map(row)).join('\n') + '\n';
}
function fmtList(objs, props) {
  return '\n' + objs.map(o => { const ks = props && props.length && props[0] !== '*' ? props.map(p => Object.keys(o).find(k => k.toLowerCase() === String(p).toLowerCase()) || p) : Object.keys(o).filter(k => !k.startsWith('__')); const w = Math.max(...ks.map(k => k.length)); return ks.map(k => `${pad(k, w)} : ${show(o[k])}`).join('\n'); }).join('\n\n') + '\n';
}
function fmtDefault(objs) {
  objs = objs.filter(o => o != null);
  if (!objs.length) return '';
  if (typeof objs[0] !== 'object') return objs.map(show).join('\n');
  const t = objs[0].__t;
  if (t === 'Item') return fmtItems(objs);
  if (VIEWS[t]) return fmtTable(objs, VIEWS[t]);
  const ks = Object.keys(objs[0]).filter(k => !k.startsWith('__'));
  return ks.length <= 4 ? fmtTable(objs, ks.map(k => [k, k])) : fmtList(objs);
}
function psErr(cmd, e, line) {
  const nr = /not recognized/.test(e.msg), core = /,Microsoft\.PowerShell\./.test(e.id);
  const exc = nr ? 'CommandNotFoundException' : e.cat === 'InvalidArgument' && /parameter name/.test(e.msg) ? 'ParameterBindingException' : /^PathNotFound/.test(e.id) ? 'ItemNotFoundException' : core ? 'IOException' : 'VirtualizationException';
  const target = nr ? `(${cmd}:String) []` : /^PathNotFound/.test(e.id) ? `(${(e.msg.match(/'([^']+)'/) || [, ''])[1]}:String) [${cmd}]` : `(:) [${cmd}]`;
  // Erreur de liaison : PowerShell souligne le paramètre fautif, pas toute la commande.
  const pm = exc === 'ParameterBindingException' && (e.msg.match(/parameter name '([^']+)'/) || [])[1], at = pm ? line.toLowerCase().indexOf('-' + pm.toLowerCase()) : -1;
  const under = nr ? cmd.length : at >= 0 ? pm.length + 1 : line.split('|')[0].replace(/\s+$/, '').length, col = at >= 0 ? at : 0;
  return `${cmd} : ${e.msg}\nAt line:1 char:${col + 1}\n+ ${line}\n+ ${' '.repeat(col)}${'~'.repeat(Math.max(1, under))}\n    + CategoryInfo          : ${e.cat}: ${target}, ${exc}\n    + FullyQualifiedErrorId : ${e.id}${nr || e.id.includes(',') ? '' : ',Microsoft.HyperV.PowerShell.Commands.' + cmd.replace(/-/g, '')}`;
}
// filtres de pipeline : Where-Object { $_.Prop -eq 'x' } ou Where-Object Prop -eq x
function whereTest(o, expr) {
  const m = String(expr).match(/^\$_\.(\w+)\s+-(eq|ne|like|match|gt|lt|ge|le)\s+(.+)$/i) || String(expr).match(/^(\w+)\s+-(eq|ne|like|match|gt|lt|ge|le)\s+(.+)$/i);
  if (!m) fail(`Unexpected token in expression or statement.`, 'ParserError', 'UnexpectedToken');
  const k = Object.keys(o).find(x => x.toLowerCase() === m[1].toLowerCase()); const a = k ? o[k] : null;
  let b = m[3].trim().replace(/^['"]|['"]$/g, ''); if (/^\$true$/i.test(b)) b = true; else if (/^\$false$/i.test(b)) b = false; else if (/^\d+$/.test(b)) b = +b;
  const sa = String(show(a)).toLowerCase(), sb = String(show(b)).toLowerCase();
  switch (m[2].toLowerCase()) {
    case 'eq': return sa === sb; case 'ne': return sa !== sb;
    case 'like': return new RegExp('^' + sb.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(sa);
    case 'match': return new RegExp(sb, 'i').test(sa);
    case 'gt': return +a > +b; case 'lt': return +a < +b; case 'ge': return +a >= +b; case 'le': return +a <= +b;
  }
  return false;
}
function pick(o, props) { const r = { __t: 'Sel' }; props.forEach(p => { const k = Object.keys(o).find(x => x.toLowerCase() === String(p).toLowerCase()); r[k || p] = k ? o[k] : null; }); return r; }

// --- cmdlets Hyper-V et utilitaires
function winPath(S, p) { p = String(p || '').replace(/\//g, '\\'); if (/^[A-Za-z]:\\?/.test(p)) return p.replace(/\\+$/, '') || p; return (S.cwd + '\\' + p).replace(/\\+$/, ''); }
function wfiles(L, h) { return L.hv[h].files; }
function wdirExists(L, h, p) { return L.hv[h].dirs.some(d => d.toLowerCase() === p.toLowerCase()) || /^[CD]:\\?$/i.test(p); }
function wmkdir(L, h, p) { const parts = p.split('\\'); let cur = parts[0]; for (const s of parts.slice(1)) { cur += '\\' + s; if (!wdirExists(L, h, cur)) L.hv[h].dirs.push(cur); } }
function migrationOk(L, src, dst, v) {
  const A = L.hv[src], B = L.hv[dst];
  if (!A.mig.enabled) fail(`Virtual machine migration operation for '${v.name}' failed at migration source '${src}'. (Virtual machine ID ${v.id})\nThe Virtual Machine Management Service failed to establish a connection for a Virtual Machine migration with host '${dst}': Migration is not enabled on the source host.`, 'NotEnabled', 'Unspecified');
  if (!B.mig.enabled) fail(`Virtual machine migration operation for '${v.name}' failed at migration source '${src}'. (Virtual machine ID ${v.id})\nThe Virtual Machine Management Service failed to establish a connection for a Virtual Machine migration with host '${dst}': No connection could be made because the target machine actively refused it. (0x8007274D).\nThe Virtual Machine Management Service on the target host '${dst}' is not configured to accept virtual machine migrations.`, 'ConnectionRefused', 'Unspecified');
  if ((!A.mig.any && !A.mig.nets.length) || (!B.mig.any && !B.mig.nets.length)) fail(`Virtual machine migration operation for '${v.name}' failed at migration source '${src}'. (Virtual machine ID ${v.id})\nThere are no networks available for live migration on '${A.mig.any ? dst : src}'.`, 'InvalidOperation', 'Unspecified');
  if (A.mig.auth !== B.mig.auth) fail(`Virtual machine migration operation for '${v.name}' failed at migration source '${src}'.\nThe authentication types configured on the source and destination hosts do not match (${A.mig.auth} / ${B.mig.auth}).`, 'AuthenticationError', 'Unspecified');
  if (v.state === 'Running' && A.cpu !== B.cpu && !v.compat) fail(`The virtual machine '${v.name}' is using processor-specific features not supported on physical computer '${dst}'. To allow for migration of this virtual machine to physical computers with different processors, modify the virtual machine settings to limit the processor features used by the virtual machine.`, 'InvalidOperation', 'Unspecified');
  if (!v.nics.every(n => !n.sw || B.switches.some(s => s.name === n.sw))) fail(`Virtual machine migration operation for '${v.name}' failed at migration destination '${dst}'.\nCould not find Ethernet switch '${v.nics[0].sw}'.`, 'ObjectNotFound', 'Unspecified');
}
const CMD = {};
const def = (names, spec, run) => names.forEach(n => { CMD[n.toLowerCase()] = Object.assign({ name: names[0], run }, spec); });
const offOnly = (v, dev) => { if (v.state !== 'Off') fail(`Failed to modify device '${dev}'. (Virtual machine '${v.name}' ID ${v.id})\nThe operation cannot be performed while the virtual machine is in its current state.`, 'InvalidState', 'InvalidState'); };

def(['Get-VM'], { p: ['name', 'vmname', 'computername', 'id'] }, (S, p, pos) => findVms(S, p, null, { all: true, pos }).map(([h, v]) => vmObj(S.L, h, v)));
def(['Start-VM'], { p: ['name', 'vmname', 'computername', 'passthru', 'asjob'] }, (S, p, pos, input) => { const r = []; for (const [h, v] of findVms(S, p, input, { pos })) { if (v.state === 'Running') { S.warn.push(`WARNING: The virtual machine '${v.name}' is already in the specified state.`); continue; } if (v.repl && v.repl.mode === 'Replica') fail(`'${v.name}' failed to start. (Virtual machine ID ${v.id})\nThe Replica virtual machine cannot be started: use Start-VMFailover.`, 'InvalidOperation', 'InvalidOperation'); if (v.mem.start > 1024 * 400) fail(`'${v.name}' failed to start.\nNot enough memory in the system to start the virtual machine ${v.name}.`, 'OutOfMemory', 'OutOfMemory'); v.state = 'Running'; v.up = 12; S.L.clock += 8; evp(S.L, { t: 'hv-start', vm: v.name, host: h }); if (p.passthru) r.push(vmObj(S.L, h, v)); } return r; });
def(['Stop-VM'], { p: ['name', 'vmname', 'computername', 'force', 'turnoff', 'save', 'passthru', 'confirm'] }, (S, p, pos, input) => { for (const [h, v] of findVms(S, p, input, { pos })) { if (v.state !== 'Running') { S.warn.push(`WARNING: The virtual machine '${v.name}' is already in the specified state.`); continue; } v.state = p.save ? 'Saved' : 'Off'; v.up = 0; S.L.clock += p.turnoff ? 1 : 20; evp(S.L, { t: 'hv-stop', vm: v.name, host: h, hard: !!p.turnoff }); } return []; });
def(['New-VM'], { p: ['name', 'generation', 'memorystartupbytes', 'vhdpath', 'newvhdpath', 'newvhdsizebytes', 'switchname', 'path', 'version', 'computername', 'bootdevice', 'novhd'] }, (S, p, pos) => {
  const L = S.L, h = hostsOf(S, p)[0], H = L.hv[h], name = (p.name || {}).v || pos[0];
  if (!name) fail(`Cannot validate argument on parameter 'Name'. The argument is null or empty.`, 'InvalidData', 'ParameterArgumentValidationError');
  if (H.vms.some(v => v.name.toLowerCase() === String(name).toLowerCase())) S.warn.push(`WARNING: A virtual machine named '${name}' already exists on '${h}'. Hyper-V allows duplicate names, but they make every script ambiguous.`);
  const gen = p.generation ? +p.generation.v : 1;
  if (![1, 2].includes(gen)) fail(`Cannot validate argument on parameter 'Generation'. The ${gen} argument is greater than the maximum allowed range of 2.`, 'InvalidData', 'ParameterArgumentValidationError');
  const mem = p.memorystartupbytes ? +p.memorystartupbytes.v : 1024 * MB;
  if (mem % (2 * MB)) fail(`Failed to modify device 'Memory'.\nInvalid startup memory amount assigned for '${name}'. The amount must be a multiple of 2 MB.`, 'InvalidArgument', 'InvalidParameter');
  const vmPath = winPath(S, (p.path || {}).v || 'C:\\ProgramData\\Microsoft\\Windows\\Hyper-V');
  const vm = VZ.hvVm(String(name), { gen, mem: { start: bytesMB(mem), dyn: gen === 1 ? false : false, min: 512, max: 1048576, buf: 20 }, path: vmPath, fw: gen === 2 ? { sb: true, tpl: 'MicrosoftWindows' } : null });
  if (p.vhdpath) {
    const vp = winPath(S, p.vhdpath.v); const f = Object.keys(wfiles(L, h)).find(k => k.toLowerCase() === vp.toLowerCase());
    if (!f) fail(`Failed to add device 'Virtual Hard Disk'.\nThe system cannot find the file specified. (0x80070002)`, 'ObjectNotFound', 'ObjectNotFound');
    if (gen === 2 && /\.vhd$/i.test(vp)) fail(`Failed to add device 'Virtual Hard Disk'.\nThe VHD format is not supported by generation 2 virtual machines: convert the disk to VHDX (Convert-VHD).`, 'InvalidArgument', 'InvalidParameter');
    if (H.vms.some(v => v.hdds.some(d => d.path.toLowerCase() === vp.toLowerCase()))) fail(`Failed to add device 'Virtual Hard Disk'.\nThe process cannot access the file because it is being used by another process. (0x80070020)`, 'ResourceBusy', 'ResourceBusy');
    vm.hdds.push({ path: f, num: 0, sizeGB: wfiles(L, h)[f].sizeGB }); vm.guest = wfiles(L, h)[f].guest || null;
  } else if (p.newvhdpath) {
    if (!p.newvhdsizebytes) fail(`Parameter set cannot be resolved using the specified named parameters. NewVHDPath requires NewVHDSizeBytes.`, 'InvalidArgument', 'AmbiguousParameterSet');
    const vp = winPath(S, p.newvhdpath.v); if (wfiles(L, h)[vp]) fail(`Failed to create the virtual hard disk.\nThe file exists. (0x80070050)`, 'ResourceExists', 'ResourceExists');
    wmkdir(L, h, vp.slice(0, vp.lastIndexOf('\\'))); wfiles(L, h)[vp] = { sizeGB: Math.round(+p.newvhdsizebytes.v / GBy) };
    vm.hdds.push({ path: vp, num: 0, sizeGB: Math.round(+p.newvhdsizebytes.v / GBy) });
  }
  if (p.switchname) { const sw = H.switches.find(s => s.name.toLowerCase() === String(p.switchname.v).toLowerCase()); if (!sw) fail(`Hyper-V was unable to find a virtual switch with name "${p.switchname.v}".`, 'InvalidArgument', 'InvalidParameter'); vm.nics.push({ name: 'Network Adapter', sw: sw.name, vlan: 0, mac: '00155D0A' + hex(H.vms.length + 7, 4).toUpperCase() }); }
  else vm.nics.push({ name: 'Network Adapter', sw: null, vlan: 0, mac: '000000000000' });
  wmkdir(L, h, vmPath + '\\' + name + '\\Virtual Machines');
  H.vms.push(vm); L.clock += 3; evp(L, { t: 'hv-new', vm: vm.name, host: h });
  return [vmObj(L, h, vm)];
});
def(['Remove-VM'], { p: ['name', 'vmname', 'computername', 'force', 'confirm'] }, (S, p, pos, input) => { for (const [h, v] of findVms(S, p, input, { pos })) { if (v.state === 'Running') fail(`Virtual machine '${v.name}' is running. Stop it first.`, 'InvalidState', 'InvalidState'); if (!p.force) fail(`[simulateur] confirmation interactive non disponible : ajoute -Force si tu es certain de supprimer ${v.name}.`, 'InvalidOperation', 'Confirm'); S.L.hv[h].vms = S.L.hv[h].vms.filter(x => x !== v); } return []; });
def(['Set-VM'], { p: ['name', 'vmname', 'computername', 'processorcount', 'checkpointtype', 'automaticstopaction', 'automaticstartaction', 'automaticstartdelay', 'notes', 'memorystartupbytes', 'staticmemory', 'dynamicmemory', 'snapshotfilelocation', 'smartpagingfilepath', 'passthru'] }, (S, p, pos, input) => {
  const enums = { checkpointtype: ['Disabled', 'Production', 'ProductionOnly', 'Standard'], automaticstopaction: ['TurnOff', 'Save', 'ShutDown'], automaticstartaction: ['Nothing', 'StartIfRunning', 'Start'] };
  for (const k in enums) if (p[k]) { const ok = enums[k].find(x => x.toLowerCase() === String(p[k].v).toLowerCase()); if (!ok) fail(`Cannot bind parameter '${p[k].n}'. Cannot convert value "${p[k].v}" to type "Microsoft.HyperV.PowerShell.${k === 'checkpointtype' ? 'CheckpointType' : k === 'automaticstopaction' ? 'StopAction' : 'StartAction'}". Error: "Unable to match the identifier name ${p[k].v} to a valid enumerator name. Specify one of the following enumerator names and try again:\n${enums[k].join(', ')}"`, 'InvalidArgument', 'CannotConvertArgumentNoMessage'); p[k].v = ok; }
  for (const [h, v] of findVms(S, p, input, { pos })) {
    if (p.processorcount) { offOnly(v, 'Processor'); v.cpu = +p.processorcount.v; }
    if (p.memorystartupbytes) { if (v.state !== 'Off' && v.mem.dyn) offOnly(v, 'Memory'); v.mem.start = bytesMB(+p.memorystartupbytes.v); }
    if (p.staticmemory) { offOnly(v, 'Memory'); v.mem.dyn = false; }
    if (p.dynamicmemory) { offOnly(v, 'Memory'); v.mem.dyn = true; }
    if (p.checkpointtype) v.ck = p.checkpointtype.v;
    if (p.automaticstopaction) { if (v.state !== 'Off') offOnly(v, 'Automatic Stop Action'); v.autoStop = p.automaticstopaction.v; }
    if (p.automaticstartaction) v.autoStart = p.automaticstartaction.v;
    if (p.automaticstartdelay) v.autoDelay = +p.automaticstartdelay.v;
    if (p.notes) v.notes = String(p.notes.v);
    evp(S.L, { t: 'hv-set', vm: v.name });
  }
  return [];
});
def(['Get-VMProcessor'], { p: ['vmname', 'name', 'computername'] }, (S, p, pos, input) => findVms(S, p, input, { pos }).map(([h, v]) => ({ __t: 'Proc', VMName: v.name, Count: v.cpu, CompatibilityForMigrationEnabled: v.compat, CompatibilityForMigrationMode: v.compat ? 'MinimumFeatureSet' : 'MinimumFeatureSet', CompatibilityForOlderOperatingSystemsEnabled: false, ExposeVirtualizationExtensions: false, Maximum: 100, Reserve: 0, RelativeWeight: 100, ComputerName: h })));
def(['Set-VMProcessor'], { p: ['vmname', 'name', 'computername', 'count', 'compatibilityformigrationenabled', 'compatibilityformigrationmode', 'exposevirtualizationextensions', 'reserve', 'maximum', 'relativeweight', 'passthru'] }, (S, p, pos, input) => {
  for (const [h, v] of findVms(S, p, input, { pos })) {
    if (p.count) { offOnly(v, 'Processor'); const n = +p.count.v; if (n < 1 || n > S.L.hv[h].cores * S.L.hv[h].sockets * 2) fail(`Failed to modify device 'Processor'.\nThe virtual machine '${v.name}' cannot have ${n} virtual processors: the host has ${S.L.hv[h].cores * S.L.hv[h].sockets * 2} logical processors.`, 'InvalidArgument', 'InvalidParameter'); v.cpu = n; }
    if (p.compatibilityformigrationenabled) { offOnly(v, 'Processor'); v.compat = p.compatibilityformigrationenabled.v === true || /^\$?true$/i.test(String(p.compatibilityformigrationenabled.v)); }
    if (p.exposevirtualizationextensions) offOnly(v, 'Processor');
    evp(S.L, { t: 'hv-proc', vm: v.name });
  }
  return [];
});
def(['Get-VMMemory'], { p: ['vmname', 'name', 'computername'] }, (S, p, pos, input) => findVms(S, p, input, { pos }).map(([h, v]) => ({ __t: 'Mem', VMName: v.name, DynamicMemoryEnabled: v.mem.dyn, Minimum: v.mem.min * MB, Startup: v.mem.start * MB, Maximum: v.mem.max * MB, Buffer: v.mem.buf, Priority: 50, ComputerName: h })));
def(['Set-VMMemory'], { p: ['vmname', 'name', 'computername', 'dynamicmemoryenabled', 'minimumbytes', 'maximumbytes', 'startupbytes', 'buffer', 'priority', 'passthru'] }, (S, p, pos, input) => {
  for (const [h, v] of findVms(S, p, input, { pos })) {
    const dyn = p.dynamicmemoryenabled ? p.dynamicmemoryenabled.v === true : v.mem.dyn;
    if (p.dynamicmemoryenabled && dyn !== v.mem.dyn) offOnly(v, 'Memory');
    const nmin = p.minimumbytes ? bytesMB(+p.minimumbytes.v) : v.mem.min, nmax = p.maximumbytes ? bytesMB(+p.maximumbytes.v) : v.mem.max, nst = p.startupbytes ? bytesMB(+p.startupbytes.v) : v.mem.start;
    if (dyn && (nmin > nst || nst > nmax)) fail(`Failed to modify device 'Memory'.\nInvalid memory configuration for '${v.name}': the minimum (${nmin} MB) must be less than or equal to the startup memory (${nst} MB), which must be less than or equal to the maximum (${nmax} MB).`, 'InvalidArgument', 'InvalidParameter');
    if (p.buffer && (+p.buffer.v < 5 || +p.buffer.v > 2000)) fail(`Cannot validate argument on parameter 'Buffer'. The ${p.buffer.v} argument is less than the minimum allowed range of 5.`, 'InvalidData', 'ParameterArgumentValidationError');
    if (dyn && !v.mem.dyn === false && v.gen === 1) { /* génération 1 : mémoire dynamique possible aussi */ }
    v.mem = { start: nst, dyn, min: nmin, max: nmax, buf: p.buffer ? +p.buffer.v : v.mem.buf };
    evp(S.L, { t: 'hv-mem', vm: v.name });
  }
  return [];
});
def(['Get-NetAdapter'], { p: ['name', 'cimsession', 'physical'] }, (S, p) => S.L.hv.HV01.nics.map((n, i) => ({ __t: 'NetAdapter', Name: n.name, InterfaceDescription: n.desc, ifIndex: [4, 7, 12, 13][i], Status: 'Up', MacAddress: n.mac, LinkSpeed: n.speed })).filter(o => !p.name || new RegExp('^' + String(p.name.v).replace(/\*/g, '.*') + '$', 'i').test(o.Name)));
def(['Get-VMSwitch'], { p: ['name', 'computername', 'switchtype'] }, (S, p, pos) => hostsOf(S, p).flatMap(h => S.L.hv[h].switches.filter(s => !(p.name || pos[0]) || s.name.toLowerCase() === String((p.name || {}).v || pos[0]).toLowerCase()).map(s => ({ __t: 'Switch', Name: s.name, SwitchType: s.type, NetAdapterInterfaceDescription: s.set ? 'Teamed-Interface' : (S.L.hv[h].nics.find(n => n.name === s.nics[0]) || {}).desc || '', EmbeddedTeamingEnabled: !!s.set, NetAdapterInterfaceDescriptions: s.nics.map(n => (S.L.hv[h].nics.find(x => x.name === n) || {}).desc), AllowManagementOS: s.mgmt, ComputerName: h }))));
def(['New-VMSwitch'], { p: ['name', 'netadaptername', 'enableembeddedteaming', 'allowmanagementos', 'switchtype', 'computername', 'minimumbandwidthmode'] }, (S, p, pos) => {
  const L = S.L, h = hostsOf(S, p)[0], H = L.hv[h], name = (p.name || {}).v || pos[0];
  if (!name) fail(`Cannot validate argument on parameter 'Name'. The argument is null or empty.`, 'InvalidData', 'ParameterArgumentValidationError');
  if (H.switches.some(s => s.name.toLowerCase() === String(name).toLowerCase())) fail(`Failed while adding virtual Ethernet switch connections.\nA virtual switch named '${name}' already exists.`, 'ResourceExists', 'ResourceExists');
  let sw;
  if (p.netadaptername) {
    const nics = arr(p.netadaptername.v).map(String);
    nics.forEach(n => { if (!H.nics.some(x => x.name.toLowerCase() === n.toLowerCase())) fail(`No MSFT_NetAdapter objects found with property 'Name' equal to '${n}'. Verify the value of the property and retry.`, 'ObjectNotFound', 'CmdletizationQuery_NotFound_Name'); if (H.switches.some(s => s.nics.includes(n))) fail(`Failed while adding virtual Ethernet switch connections.\nThe network adapter '${n}' is already bound to a virtual switch.`, 'ResourceBusy', 'ResourceBusy'); });
    const set = p.enableembeddedteaming ? p.enableembeddedteaming.v === true : nics.length > 1;
    if (nics.length > 1 && !set) fail(`Cannot create a switch on multiple network adapters without enabling Switch Embedded Teaming (-EnableEmbeddedTeaming $true).`, 'InvalidArgument', 'InvalidParameter');
    if (nics.some(n => /^MGMT$/i.test(n))) S.warn.push(`WARNING: '${nics.find(n => /^MGMT$/i.test(n))}' porte l'adresse d'administration de l'hôte : le basculer dans un vSwitch coupe ta session si AllowManagementOS vaut $false.`);
    sw = { name: String(name), type: 'External', set, nics: nics.map(n => H.nics.find(x => x.name.toLowerCase() === n.toLowerCase()).name), mgmt: p.allowmanagementos ? p.allowmanagementos.v === true : true };
  } else {
    const t = String((p.switchtype || {}).v || ''); if (!/^(Internal|Private)$/i.test(t)) fail(`Parameter set cannot be resolved using the specified named parameters. Specify -NetAdapterName (External) or -SwitchType Internal|Private.`, 'InvalidArgument', 'AmbiguousParameterSet');
    sw = { name: String(name), type: t[0].toUpperCase() + t.slice(1).toLowerCase(), set: false, nics: [], mgmt: /internal/i.test(t) };
  }
  H.switches.push(sw); L.clock += 6; evp(L, { t: 'hv-switch', name: sw.name, host: h });
  return [{ __t: 'Switch', Name: sw.name, SwitchType: sw.type, NetAdapterInterfaceDescription: sw.set ? 'Teamed-Interface' : '' }];
});
def(['Remove-VMSwitch'], { p: ['name', 'computername', 'force'] }, (S, p, pos) => { const h = hostsOf(S, p)[0], H = S.L.hv[h], n = String((p.name || {}).v || pos[0] || ''); if (H.vms.some(v => v.nics.some(x => (x.sw || '').toLowerCase() === n.toLowerCase()))) fail(`Failed while removing virtual Ethernet switch.\nThe virtual switch '${n}' cannot be deleted because it is being used by running virtual machines or assigned to child pools.`, 'ResourceBusy', 'ResourceBusy'); H.switches = H.switches.filter(s => s.name.toLowerCase() !== n.toLowerCase()); return []; });
def(['Get-VMNetworkAdapter'], { p: ['vmname', 'name', 'computername', 'managementos', 'all'] }, (S, p, pos, input) => findVms(S, p, input, { pos, all: !!p.all }).flatMap(([h, v]) => v.nics.map(n => ({ __t: 'NA', Name: n.name, IsManagementOs: false, VMName: v.name, SwitchName: n.sw || '', MacAddress: n.mac, Status: v.state === 'Running' ? '{Ok}' : '', IPAddresses: v.state === 'Running' && VZ.hvBoot(S.L.hv[h], v).st === 'ok' && n.vlan === 20 ? ['10.20.0.' + (60 + v.name.length)] : [] }))));
def(['Connect-VMNetworkAdapter'], { p: ['vmname', 'name', 'switchname', 'computername'] }, (S, p, pos, input) => { for (const [h, v] of findVms(S, p, input, { pos })) { const sw = S.L.hv[h].switches.find(s => s.name.toLowerCase() === String((p.switchname || {}).v).toLowerCase()); if (!sw) fail(`Hyper-V was unable to find a virtual switch with name "${(p.switchname || {}).v}".`, 'InvalidArgument', 'InvalidParameter'); v.nics.forEach(n => { n.sw = sw.name; }); } return []; });
def(['Set-VMNetworkAdapterVlan'], { p: ['vmname', 'computername', 'access', 'vlanid', 'untagged', 'trunk', 'allowedvlanidlist', 'nativevlanid', 'vmnetworkadaptername'] }, (S, p, pos, input) => {
  if (!p.access && !p.untagged && !p.trunk) fail(`Parameter set cannot be resolved using the specified named parameters.`, 'InvalidArgument', 'AmbiguousParameterSet');
  if (p.access && !p.vlanid) fail(`Cannot process command because of one or more missing mandatory parameters: VlanId.`, 'InvalidArgument', 'MissingMandatoryParameter');
  if (p.vlanid && (+p.vlanid.v < 1 || +p.vlanid.v > 4094)) fail(`Cannot validate argument on parameter 'VlanId'. The ${p.vlanid.v} argument is greater than the maximum allowed range of 4094.`, 'InvalidData', 'ParameterArgumentValidationError');
  for (const [, v] of findVms(S, p, input, { pos })) { v.nics.forEach(n => { n.vlan = p.untagged ? 0 : +(p.vlanid || p.nativevlanid || { v: 0 }).v; }); evp(S.L, { t: 'hv-vlan', vm: v.name }); }
  return [];
});
def(['Get-VMNetworkAdapterVlan'], { p: ['vmname', 'computername'] }, (S, p, pos, input) => findVms(S, p, input, { pos, all: true }).flatMap(([, v]) => v.nics.map(n => ({ __t: 'Vlan', VMName: v.name, VMNetworkAdapterName: n.name, OperationMode: n.vlan ? 'Access' : 'Untagged', AccessVlanId: n.vlan || '' }))));
def(['Get-VMHardDiskDrive'], { p: ['vmname', 'computername'] }, (S, p, pos, input) => findVms(S, p, input, { pos }).flatMap(([, v]) => v.hdds.map(d => ({ __t: 'Hdd', VMName: v.name, ControllerType: v.gen === 2 ? 'SCSI' : 'IDE', ControllerNumber: 0, ControllerLocation: d.num, DiskNumber: '', Path: d.path }))));
def(['New-VHD'], { p: ['path', 'sizebytes', 'dynamic', 'fixed', 'computername'] }, (S, p, pos) => { const h = hostsOf(S, p)[0], vp = winPath(S, (p.path || {}).v || pos[0]); if (!p.sizebytes) fail(`Cannot process command because of one or more missing mandatory parameters: SizeBytes.`, 'InvalidArgument', 'MissingMandatoryParameter'); if (!wdirExists(S.L, h, vp.slice(0, vp.lastIndexOf('\\')))) fail(`Failed to create the virtual hard disk.\nThe system cannot find the path specified. (0x80070003)`, 'ObjectNotFound', 'ObjectNotFound'); wfiles(S.L, h)[vp] = { sizeGB: Math.round(+p.sizebytes.v / GBy) }; return [{ __t: 'VHD', ComputerName: h, Path: vp, VhdFormat: /\.vhdx$/i.test(vp) ? 'VHDX' : 'VHD', VhdType: p.fixed ? 'Fixed' : 'Dynamic', Size: +p.sizebytes.v, FileSize: 4194304 }]; });
def(['Add-VMHardDiskDrive'], { p: ['vmname', 'path', 'controllertype', 'computername'] }, (S, p, pos, input) => { for (const [h, v] of findVms(S, p, input, { pos })) { const vp = winPath(S, (p.path || {}).v); const f = Object.keys(wfiles(S.L, h)).find(k => k.toLowerCase() === vp.toLowerCase()); if (!f) fail(`Failed to add device 'Virtual Hard Disk'.\nThe system cannot find the file specified. (0x80070002)`, 'ObjectNotFound', 'ObjectNotFound'); v.hdds.push({ path: f, num: v.hdds.length, sizeGB: wfiles(S.L, h)[f].sizeGB }); if (!v.guest && wfiles(S.L, h)[f].guest) v.guest = wfiles(S.L, h)[f].guest; } return []; });
def(['Get-VMFirmware'], { p: ['vmname', 'computername'] }, (S, p, pos, input) => findVms(S, p, input, { pos }).map(([, v]) => { if (v.gen !== 2) fail(`The virtual machine '${v.name}' is a generation 1 virtual machine: it has no UEFI firmware settings (use Get-VMBios).`, 'InvalidOperation', 'InvalidOperation'); return { __t: 'Fw', VMName: v.name, SecureBoot: v.fw.sb ? 'On' : 'Off', SecureBootTemplate: v.fw.tpl, PreferredNetworkBootProtocol: 'IPv4', BootOrder: v.hdds.length ? ['Drive', 'Network'] : ['Network'] }; }));
def(['Set-VMFirmware'], { p: ['vmname', 'computername', 'enablesecureboot', 'secureboottemplate', 'firstbootdevice'] }, (S, p, pos, input) => {
  for (const [, v] of findVms(S, p, input, { pos })) {
    if (v.gen !== 2) fail(`The virtual machine '${v.name}' is a generation 1 virtual machine.`, 'InvalidOperation', 'InvalidOperation');
    offOnly(v, 'Firmware');
    if (p.enablesecureboot) { const val = String(p.enablesecureboot.v); if (!/^(On|Off)$/i.test(val)) fail(`Cannot bind parameter 'EnableSecureBoot'. Cannot convert value "${val}" to type "Microsoft.HyperV.PowerShell.OnOffState". Specify one of the following enumerator names and try again:\nOn, Off`, 'InvalidArgument', 'CannotConvertArgumentNoMessage'); v.fw.sb = /^on$/i.test(val); }
    if (p.secureboottemplate) { const ok = ['MicrosoftWindows', 'MicrosoftUEFICertificateAuthority', 'OpenSourceShieldedVM'].find(x => x.toLowerCase() === String(p.secureboottemplate.v).toLowerCase()); if (!ok) fail(`The secure boot template '${p.secureboottemplate.v}' was not found. Valid templates: MicrosoftWindows, MicrosoftUEFICertificateAuthority, OpenSourceShieldedVM.`, 'InvalidArgument', 'InvalidParameter'); v.fw.tpl = ok; }
    evp(S.L, { t: 'hv-fw', vm: v.name });
  }
  return [];
});
def(['Set-VMKeyProtector'], { p: ['vmname', 'computername', 'newlocalkeyprotector'] }, (S, p, pos, input) => { for (const [, v] of findVms(S, p, input, { pos })) { if (v.gen !== 2) fail(`Virtual TPM and key protectors require a generation 2 virtual machine.`, 'InvalidOperation', 'InvalidOperation'); if (!p.newlocalkeyprotector) fail(`Parameter set cannot be resolved using the specified named parameters.`, 'InvalidArgument', 'AmbiguousParameterSet'); v.kp = true; evp(S.L, { t: 'hv-kp', vm: v.name }); } return []; });
def(['Enable-VMTPM'], { p: ['vmname', 'computername'] }, (S, p, pos, input) => { for (const [, v] of findVms(S, p, input, { pos })) { if (v.gen !== 2) fail(`Virtual TPM requires a generation 2 virtual machine.`, 'InvalidOperation', 'InvalidOperation'); offOnly(v, 'Security'); if (!v.kp) fail(`Failed to update the security settings of '${v.name}'.\nThe key protector for the virtual machine '${v.name}' could not be found: run Set-VMKeyProtector -NewLocalKeyProtector first.`, 'InvalidOperation', 'InvalidOperation'); v.tpm = true; evp(S.L, { t: 'hv-tpm', vm: v.name }); } return []; });
def(['Get-VMSecurity'], { p: ['vmname', 'computername'] }, (S, p, pos, input) => findVms(S, p, input, { pos }).map(([, v]) => ({ __t: 'Sec', TpmEnabled: v.tpm, KsdEnabled: false, Shielded: false, EncryptStateAndVmMigrationTraffic: false, VirtualizationBasedSecurityOptOut: false })));
def(['Checkpoint-VM'], { p: ['name', 'vmname', 'snapshotname', 'computername', 'passthru'] }, (S, p, pos, input) => {
  for (const [h, v] of findVms(S, p, input, { pos: pos.slice(0, 1) })) {
    if (v.ck === 'Disabled') fail(`Checkpoint operation failed for '${v.name}'.\nCheckpoints are disabled for this virtual machine.`, 'InvalidOperation', 'InvalidOperation');
    const prodOk = v.state !== 'Running' || VZ.hvBoot(S.L.hv[h], v).st === 'ok';
    if (v.ck === 'ProductionOnly' && !prodOk) fail(`Checkpoint operation failed for '${v.name}'.\nProduction checkpoints cannot be created for '${v.name}': the guest is not responding (Volume Shadow Copy unavailable).`, 'InvalidOperation', 'InvalidOperation');
    const type = v.ck === 'Standard' || !prodOk ? 'Standard' : 'Production';
    const name = (p.snapshotname || {}).v || pos[1] || `${v.name} - (${new Date((S.L.clock + 3600) * 1000).toISOString().slice(0, 19).replace('T', ' - ').replace(/-(\d\d):/, ' $1:')})`;
    v.ckpts.push({ name: String(name), t: S.L.clock, type, parent: v.ckpts.length ? v.ckpts[v.ckpts.length - 1].name : '' });
    S.L.clock += 6; evp(S.L, { t: 'hv-ckpt', vm: v.name, type });
  }
  return [];
});
def(['Get-VMCheckpoint', 'Get-VMSnapshot'], { p: ['vmname', 'name', 'computername'] }, (S, p, pos, input) => { const pp = Object.assign({}, p); if (!pp.vmname && pp.name && !pos.length) { pp.vmname = pp.name; delete pp.name; } return findVms(S, pp.vmname ? { vmname: pp.vmname, computername: pp.computername } : p, input, { pos }).flatMap(([, v]) => v.ckpts.filter(c => !pp.name || pp.vmname && c.name === pp.name.v).map(c => ({ __t: 'Ckpt', VMName: v.name, Name: c.name, SnapshotType: c.type, CreationTime: frWin(c.t), ParentSnapshotName: c.parent }))); });
def(['Remove-VMCheckpoint', 'Remove-VMSnapshot'], { p: ['vmname', 'name', 'computername', 'includeallchildsnapshots', 'confirm'] }, (S, p, pos, input) => { for (const [, v] of findVms(S, { vmname: p.vmname, computername: p.computername }, input, { pos: pos.slice(0, 1) })) { const n = (p.name || {}).v; const i = v.ckpts.findIndex(c => c.name === n); if (i < 0) fail(`Hyper-V was unable to find a checkpoint with name "${n}".`, 'InvalidArgument', 'InvalidParameter'); v.ckpts.splice(i, 1); } return []; });
def(['Get-VMIntegrationService'], { p: ['vmname', 'name', 'computername'] }, (S, p, pos, input) => findVms(S, { vmname: p.vmname, computername: p.computername }, input, { pos }).flatMap(([h, v]) => { const ok = v.state === 'Running' && VZ.hvBoot(S.L.hv[h], v).st === 'ok'; return ['Guest Service Interface', 'Heartbeat', 'Key-Value Pair Exchange', 'Shutdown', 'Time Synchronization', 'VSS'].map(n => ({ __t: 'Int', VMName: v.name, Name: n, Enabled: n === 'Guest Service Interface' ? v.gsi : true, PrimaryStatusDescription: (n !== 'Guest Service Interface' || v.gsi) && ok ? 'OK' : '', SecondaryStatusDescription: '' })); }).filter(o => !p.name || o.Name.toLowerCase() === String(p.name.v).toLowerCase()));
def(['Enable-VMIntegrationService'], { p: ['vmname', 'name', 'computername'] }, (S, p, pos, input) => { for (const [, v] of findVms(S, { vmname: p.vmname, computername: p.computername }, input, { pos })) { if (/guest service/i.test(String((p.name || {}).v))) v.gsi = true; } return []; });
def(['Get-VMHost'], { p: ['computername'] }, (S, p) => hostsOf(S, p).map(h => { const H = S.L.hv[h]; return { __t: 'Host', Name: h, LogicalProcessorCount: H.sockets * H.cores * 2, MemoryCapacity: H.memGB * GBy, VirtualMachineMigrationEnabled: H.mig.enabled, VirtualMachineMigrationAuthenticationType: H.mig.auth, VirtualMachineMigrationPerformanceOption: H.mig.perf, MaximumVirtualMachineMigrations: H.mig.max, UseAnyNetworkForMigration: H.mig.any, VirtualHardDiskPath: 'D:\\Hyper-V\\Virtual Hard Disks', VirtualMachinePath: 'D:\\Hyper-V', FullyQualifiedDomainName: H.fqdn }; }));
def(['Set-VMHost'], { p: ['computername', 'virtualmachinemigrationauthenticationtype', 'virtualmachinemigrationperformanceoption', 'usenetworkformigration', 'useanynetworkformigration', 'maximumvirtualmachinemigrations', 'maximumstoragemigrations', 'virtualharddiskpath', 'virtualmachinepath', 'enableenhancedsessionmode'] }, (S, p) => {
  for (const h of hostsOf(S, p)) {
    const H = S.L.hv[h];
    if (p.virtualmachinemigrationauthenticationtype) { const v = ['CredSSP', 'Kerberos'].find(x => x.toLowerCase() === String(p.virtualmachinemigrationauthenticationtype.v).toLowerCase()); if (!v) fail(`Cannot bind parameter 'VirtualMachineMigrationAuthenticationType'. Cannot convert value "${p.virtualmachinemigrationauthenticationtype.v}" to type "Microsoft.HyperV.PowerShell.MigrationAuthenticationType". Specify one of the following enumerator names and try again:\nCredSSP, Kerberos`, 'InvalidArgument', 'CannotConvertArgumentNoMessage'); H.mig.auth = v; }
    if (p.virtualmachinemigrationperformanceoption) { const v = ['TCPIP', 'Compression', 'SMB'].find(x => x.toLowerCase() === String(p.virtualmachinemigrationperformanceoption.v).toLowerCase()); if (!v) fail(`Cannot bind parameter 'VirtualMachineMigrationPerformanceOption'. Specify one of the following enumerator names and try again:\nTCPIP, Compression, SMB`, 'InvalidArgument', 'CannotConvertArgumentNoMessage'); H.mig.perf = v; }
    if (p.useanynetworkformigration) H.mig.any = p.useanynetworkformigration.v === true;
    if (p.maximumvirtualmachinemigrations) H.mig.max = +p.maximumvirtualmachinemigrations.v;
    evp(S.L, { t: 'hv-host', host: h });
  }
  return [];
});
def(['Enable-VMMigration'], { p: ['computername'] }, (S, p) => { hostsOf(S, p).forEach(h => { S.L.hv[h].mig.enabled = true; evp(S.L, { t: 'hv-migen', host: h }); }); return []; });
def(['Disable-VMMigration'], { p: ['computername'] }, (S, p) => { hostsOf(S, p).forEach(h => { S.L.hv[h].mig.enabled = false; }); return []; });
def(['Add-VMMigrationNetwork'], { p: ['subnet', 'priority', 'computername'] }, (S, p, pos) => { const sub = String((p.subnet || {}).v || pos[0] || ''); if (!/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(sub)) fail(`Cannot validate argument on parameter 'Subnet'. The subnet '${sub}' is not in CIDR notation (for example 10.30.0.0/24).`, 'InvalidData', 'ParameterArgumentValidationError'); hostsOf(S, p).forEach(h => { const H = S.L.hv[h]; if (!H.mig.nets.includes(sub)) H.mig.nets.push(sub); H.mig.any = false; }); return []; });
def(['Get-VMMigrationNetwork'], { p: ['computername'] }, (S, p) => hostsOf(S, p).flatMap(h => S.L.hv[h].mig.nets.map((n, i) => ({ __t: 'MigNet', Subnet: n, Priority: i, ComputerName: h }))));
def(['Move-VM'], { p: ['name', 'vmname', 'destinationhost', 'includestorage', 'destinationstoragepath', 'computername', 'passthru', 'asjob'] }, (S, p, pos, input) => {
  const L = S.L, dstRaw = (p.destinationhost || {}).v || pos[1]; const dst = HOSTMAP[String(dstRaw || '').toLowerCase()];
  if (!dst) fail(`Cannot validate argument on parameter 'DestinationHost'. The argument is null or empty, or the host '${dstRaw || ''}' cannot be resolved.`, 'InvalidData', 'ParameterArgumentValidationError');
  for (const [h, v] of findVms(S, p, input, { pos: pos.slice(0, 1) })) {
    if (h === dst) fail(`The virtual machine '${v.name}' is already on host '${dst}'.`, 'InvalidOperation', 'InvalidOperation');
    migrationOk(L, h, dst, v);
    if (!p.includestorage && !p.destinationstoragepath) fail(`Virtual machine migration operation for '${v.name}' failed at migration source '${h}'. (Virtual machine ID ${v.id})\nThe virtual machine's files are on local storage of '${h}' (D:\\Hyper-V) and are not accessible from '${dst}': use -IncludeStorage with -DestinationStoragePath for a shared-nothing live migration.`, 'InvalidOperation', 'Unspecified');
    const base = winPath(S, (p.destinationstoragepath || {}).v || `D:\\Hyper-V\\${v.name}`);
    v.hdds = v.hdds.map(d => { const fn = d.path.split('\\').pop(); const np = `${base}\\Virtual Hard Disks\\${fn}`; L.hv[dst].files[np] = Object.assign({}, L.hv[h].files[d.path] || { sizeGB: d.sizeGB }); delete L.hv[h].files[d.path]; return Object.assign({}, d, { path: np }); });
    wmkdir(L, dst, base + '\\Virtual Hard Disks'); v.path = base.slice(0, base.lastIndexOf('\\')) || 'D:\\Hyper-V';
    L.hv[h].vms = L.hv[h].vms.filter(x => x !== v); L.hv[dst].vms.push(v);
    L.clock += 95; evp(L, { t: 'hv-move', vm: v.name, from: h, to: dst, live: v.state === 'Running' });
  }
  return [];
});
def(['Get-VMReplicationServer'], { p: ['computername'] }, (S, p) => hostsOf(S, p).map(h => { const R2 = S.L.hv[h].repl; return { __t: 'ReplSrv', ReplicationEnabled: R2.enabled, AllowedAuthenticationType: R2.auth || 'Kerberos', KerberosAuthenticationPort: 80, CertificateAuthenticationPort: 443, ReplicationAllowedFromAnyServer: R2.any, DefaultStorageLocation: R2.store, ComputerName: h }; }));
def(['Set-VMReplicationServer'], { p: ['computername', 'replicationenabled', 'allowedauthenticationtype', 'replicationallowedfromanyserver', 'defaultstoragelocation', 'kerberosauthenticationport', 'certificatethumbprint', 'force'] }, (S, p, pos) => {
  for (const h of hostsOf(S, p)) {
    const R2 = S.L.hv[h].repl;
    if (p.replicationenabled || pos[0] != null) R2.enabled = (p.replicationenabled ? p.replicationenabled.v : pos[0]) === true;
    if (p.allowedauthenticationtype) { const v = ['Kerberos', 'Certificate', 'CertificateAndKerberos'].find(x => x.toLowerCase() === String(p.allowedauthenticationtype.v).toLowerCase()); if (!v) fail(`Cannot bind parameter 'AllowedAuthenticationType'. Specify one of the following enumerator names and try again:\nKerberos, Certificate, CertificateAndKerberos`, 'InvalidArgument', 'CannotConvertArgumentNoMessage'); if (/certificate/i.test(v) && !p.certificatethumbprint) fail(`A certificate thumbprint is required for certificate-based authentication (-CertificateThumbprint).`, 'InvalidArgument', 'InvalidParameter'); R2.auth = v; }
    if (p.replicationallowedfromanyserver) R2.any = p.replicationallowedfromanyserver.v === true;
    if (p.defaultstoragelocation) { const d = winPath(S, p.defaultstoragelocation.v); R2.store = d; wmkdir(S.L, h, d); }
    if (R2.enabled && R2.any && !R2.store) fail(`The default storage location must be specified when replication is allowed from any server (-DefaultStorageLocation).`, 'InvalidArgument', 'InvalidParameter');
    evp(S.L, { t: 'hv-replsrv', host: h });
  }
  return [];
});
const FWR = 'Hyper-V Replica HTTP Listener (TCP-In)';
def(['Get-NetFirewallRule'], { p: ['displayname', 'name', 'cimsession'] }, (S, p) => { const hs = p.cimsession ? arr(p.cimsession.v).map(c => HOSTMAP[String(c).toLowerCase()] || fail(`The WinRM client cannot process the request: '${c}' cannot be resolved.`, 'ConnectionError', 'HRESULT 0x80338012')) : ['HV01']; const re = new RegExp('^' + String((p.displayname || {}).v || '*').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'); return hs.flatMap(h => [{ __t: 'Fwr', Name: 'VIRT-HVRHTTPL-In-TCP-NoScope', DisplayName: FWR, Enabled: S.L.hv[h].repl.fw ? 'True' : 'False', Direction: 'Inbound', Action: 'Allow', PSComputerName: p.cimsession ? h : '' }, { __t: 'Fwr', Name: 'VIRT-HVRHTTPSL-In-TCP-NoScope', DisplayName: 'Hyper-V Replica HTTPS Listener (TCP-In)', Enabled: 'False', Direction: 'Inbound', Action: 'Allow', PSComputerName: p.cimsession ? h : '' }].filter(o => re.test(o.DisplayName))); });
def(['Enable-NetFirewallRule'], { p: ['displayname', 'name', 'cimsession'] }, (S, p) => { const n = String((p.displayname || p.name || {}).v || ''); const hs = p.cimsession ? arr(p.cimsession.v).map(c => HOSTMAP[String(c).toLowerCase()]) : ['HV01']; if (hs.some(h => !h)) fail(`The WinRM client cannot process the request because the server name cannot be resolved.`, 'ConnectionError', 'HRESULT 0x80338012'); if (!/^Hyper-V Replica HTTP Listener \(TCP-In\)$|^VIRT-HVRHTTPL-In-TCP-NoScope$/i.test(n)) fail(`No MSFT_NetFirewallRule objects found with property 'DisplayName' equal to '${n}'. Verify the value of the property and retry.`, 'ObjectNotFound', 'CmdletizationQuery_NotFound_DisplayName'); hs.forEach(h => { S.L.hv[h].repl.fw = true; evp(S.L, { t: 'hv-fw', host: h }); }); return []; });
def(['Enable-VMReplication'], { p: ['vmname', 'computername', 'replicaservername', 'replicaserverport', 'authenticationtype', 'replicationfrequencysec', 'recoveryhistory', 'compressionenabled', 'vsssnapshotfrequencyhour', 'autoresynchronizeenabled'] }, (S, p, pos, input) => {
  const L = S.L, rsRaw = String((p.replicaservername || {}).v || pos[1] || ''); const rs = HOSTMAP[rsRaw.toLowerCase()];
  const port = p.replicaserverport ? +p.replicaserverport.v : 80, auth = String((p.authenticationtype || {}).v || '');
  const freq = p.replicationfrequencysec ? +p.replicationfrequencysec.v : 300;
  if (![30, 300, 900].includes(freq)) fail(`Cannot validate argument on parameter 'ReplicationFrequencySec'. The argument "${freq}" does not belong to the set "30,300,900" specified by the ValidateSet attribute.`, 'InvalidData', 'ParameterArgumentValidationError');
  if (!/^(Kerberos|Certificate)$/i.test(auth)) fail(`Cannot process command because of one or more missing mandatory parameters: AuthenticationType.`, 'InvalidArgument', 'MissingMandatoryParameter');
  if (!rs) fail(`Hyper-V could not resolve the Replica server name '${rsRaw}'.`, 'ObjectNotFound', 'ObjectNotFound');
  for (const [h, v] of findVms(S, { vmname: p.vmname, computername: p.computername }, input, { pos: pos.slice(0, 1) })) {
    if (h === rs) fail(`The Replica server cannot be the primary server.`, 'InvalidArgument', 'InvalidParameter');
    if (v.repl) fail(`Replication is already enabled for virtual machine '${v.name}'.`, 'InvalidOperation', 'InvalidOperation');
    const T2 = L.hv[rs].repl;
    if (!T2.enabled || !T2.fw || port !== 80 || /certificate/i.test(auth) !== /certificate/i.test(T2.auth || '') || (T2.auth && !/kerberos/i.test(T2.auth) && /kerberos/i.test(auth))) fail(`Hyper-V cannot connect to the specified Replica server '${rsRaw}'. Error: A connection with the server could not be established (0x00002EFD). Verify that the specified server is enabled as a Replica server, allows inbound traffic on the specified port, and supports the same authentication scheme.`, 'ConnectionError', 'ConnectionError');
    v.repl = { mode: 'Primary', server: rs, port, auth: 'Kerberos', freq, history: p.recoveryhistory ? +p.recoveryhistory.v : 0, comp: p.compressionenabled ? p.compressionenabled.v === true : true, state: 'ReadyForInitialReplication', health: 'Warning', last: null };
    const rv = VZ.hvVm(v.name, { gen: v.gen, cpu: v.cpu, mem: Object.assign({}, v.mem), hdds: v.hdds.map(d => ({ path: `${T2.store || 'D:\\Hyper-V\\Replica'}\\Hyper-V Replica\\Virtual hard disks\\${v.id}\\${d.path.split('\\').pop()}`, num: d.num, sizeGB: d.sizeGB })), nics: v.nics.map(n => Object.assign({}, n)), guest: v.guest, tpm: v.tpm, kp: v.kp, path: T2.store || 'D:\\Hyper-V\\Replica' });
    rv.id = v.id; rv.repl = { mode: 'Replica', server: h, state: 'ReadyForInitialReplication', health: 'Warning' }; L.hv[rs].vms.push(rv);
    evp(L, { t: 'hv-repl', vm: v.name, to: rs });
  }
  return [];
});
def(['Start-VMInitialReplication'], { p: ['vmname', 'computername', 'destinationpath', 'initialreplicationstarttime'] }, (S, p, pos, input) => { for (const [h, v] of findVms(S, { vmname: p.vmname, computername: p.computername }, input, { pos })) { if (!v.repl || v.repl.mode !== 'Primary') fail(`Replication is not enabled for virtual machine '${v.name}'.`, 'InvalidOperation', 'InvalidOperation'); v.repl.state = 'Replicating'; v.repl.health = 'Normal'; v.repl.last = S.L.clock + 610; const [, rv] = VZ.hvFind(S.L, v.name, v.repl.server); if (rv) { rv.repl.state = 'Replicating'; rv.repl.health = 'Normal'; } S.L.clock += 620; evp(S.L, { t: 'hv-initrepl', vm: v.name, host: h }); } return []; });
function replObjs(S, p, input, pos) { return findVms(S, { vmname: p.vmname, computername: p.computername }, input, { pos, all: true }).filter(([, v]) => v.repl).map(([h, v]) => ({ __t: 'Repl', VMName: v.name, State: v.repl.state, Health: v.repl.health, Mode: v.repl.mode, FrequencySec: v.repl.mode === 'Primary' ? v.repl.freq : '', PrimaryServer: v.repl.mode === 'Primary' ? S.L.hv[h].fqdn : S.L.hv[v.repl.server].fqdn, ReplicaServer: v.repl.mode === 'Primary' ? S.L.hv[v.repl.server].fqdn : S.L.hv[h].fqdn, ReplicaPort: 80, AuthType: 'Kerb', __h: h })); }
def(['Get-VMReplication'], { p: ['vmname', 'computername', 'replicaservername'] }, (S, p, pos, input) => replObjs(S, p, input, pos));
def(['Measure-VMReplication'], { p: ['vmname', 'computername'] }, (S, p, pos, input) => { const r = replObjs(S, p, input, pos).map(o => ({ __t: 'ReplM', VMName: o.VMName, State: o.State, Health: o.Health, LastReplicationTime: o.State === 'Replicating' ? frWin(S.L.clock - 140) : '', PendingReplicationSize: o.State === 'Replicating' ? '4,51' : '', AverageReplicationLatency: o.State === 'Replicating' ? '00:00:03' : '', AverageReplicationSize: o.State === 'Replicating' ? '211,43' : '', Relationship: 'Simple' })); evp(S.L, { t: 'hv-measure' }); return r; });
def(['Start-VMFailover'], { p: ['vmname', 'computername', 'astest', 'prepare', 'confirm'] }, (S, p, pos, input) => {
  for (const [h, v] of findVms(S, { vmname: p.vmname, computername: p.computername }, input, { pos })) {
    if (!v.repl) fail(`Replication is not enabled for virtual machine '${v.name}'.`, 'InvalidOperation', 'InvalidOperation');
    if (p.astest) {
      if (v.repl.mode !== 'Replica') fail(`Test failover can only be started on the Replica virtual machine: run the command against the Replica server (-ComputerName ${v.repl.server}).`, 'InvalidOperation', 'InvalidOperation');
      if (v.repl.state !== 'Replicating') fail(`Test failover is not possible for '${v.name}': initial replication has not completed.`, 'InvalidOperation', 'InvalidOperation');
      if (S.L.hv[h].vms.some(x => x.name === v.name + ' - Test')) fail(`A test failover is already in progress for '${v.name}'.`, 'InvalidOperation', 'InvalidOperation');
      const t = VZ.hvVm(v.name + ' - Test', { gen: v.gen, cpu: v.cpu, mem: Object.assign({}, v.mem), hdds: v.hdds.map(d => Object.assign({}, d)), nics: v.nics.map(n => Object.assign({}, n, { sw: null })), guest: v.guest, path: v.path });
      S.L.hv[h].vms.push(t); evp(S.L, { t: 'hv-testfo', vm: v.name, host: h });
      continue;
    }
    if (p.prepare) { if (v.repl.mode !== 'Primary') fail(`Planned failover must be prepared on the primary virtual machine.`, 'InvalidOperation', 'InvalidOperation'); if (v.state !== 'Off') fail(`The virtual machine '${v.name}' must be turned off before preparing a planned failover.`, 'InvalidState', 'InvalidState'); v.repl.state = 'PreparedForFailover'; continue; }
    fail(`[simulateur] une bascule réelle (non test) n'est pas au programme : utilise -AsTest sur le réplica.`, 'InvalidOperation', 'InvalidOperation');
  }
  return [];
});
def(['Stop-VMFailover'], { p: ['vmname', 'computername', 'confirm'] }, (S, p, pos, input) => { for (const [h, v] of findVms(S, { vmname: p.vmname, computername: p.computername }, input, { pos })) { const n = S.L.hv[h].vms.length; S.L.hv[h].vms = S.L.hv[h].vms.filter(x => x.name !== v.name + ' - Test'); if (S.L.hv[h].vms.length === n) fail(`No test failover is in progress for '${v.name}'.`, 'InvalidOperation', 'InvalidOperation'); evp(S.L, { t: 'hv-stopfo', vm: v.name }); } return []; });
def(['Test-NetConnection', 'tnc'], { p: ['computername', 'port', 'informationlevel'] }, (S, p, pos) => { const c = String((p.computername || {}).v || pos[0] || ''); const h = HOSTMAP[c.toLowerCase()]; const port = p.port ? +p.port.v : null; const ok = !!h && (port == null || port === 5985 || port === 445 || port === 6600 || (port === 80 && h && S.L.hv[h].repl.fw && S.L.hv[h].repl.enabled)); evp(S.L, { t: 'tnc', host: h, port }); return [{ __t: 'Tnc', ComputerName: c, RemoteAddress: h ? S.L.hv[h].ip : '', RemotePort: port || '', TcpTestSucceeded: port == null ? '' : ok }]; });
def(['New-Item', 'mkdir', 'md'], { p: ['itemtype', 'path', 'name', 'force'] }, (S, p, pos) => { const L = S.L, d = winPath(S, (p.path || {}).v || pos[0]); if (!p.itemtype && !/^(mkdir|md)$/i.test(S.cur)) fail(`[simulateur] précise -ItemType Directory.`, 'InvalidArgument', 'InvalidParameter'); if (wdirExists(L, 'HV01', d) && !p.force) fail(`An item with the specified name ${d} already exists.`, 'ResourceExists', 'DirectoryExist,Microsoft.PowerShell.Commands.NewItemCommand'); wmkdir(L, 'HV01', d); S.dirHeader = `\n    Directory: ${d.slice(0, d.lastIndexOf('\\'))}\n`; return [{ __t: 'Item', Mode: 'd-----', LastWriteTime: frWin(L.clock), Length: '', Name: d.split('\\').pop(), __dir: d.slice(0, d.lastIndexOf('\\')) }]; });
def(['Copy-Item', 'copy', 'cp'], { p: ['path', 'destination', 'force'] }, (S, p, pos) => { const L = S.L, F = L.hv.HV01.files, src = winPath(S, (p.path || {}).v || pos[0]); let dst = winPath(S, (p.destination || {}).v || pos[1]); const k = Object.keys(F).find(x => x.toLowerCase() === src.toLowerCase()); if (!k) fail(`Cannot find path '${src}' because it does not exist.`, 'ObjectNotFound', 'PathNotFound,Microsoft.PowerShell.Commands.CopyItemCommand'); if (wdirExists(L, 'HV01', dst)) dst += '\\' + k.split('\\').pop(); else if (!wdirExists(L, 'HV01', dst.slice(0, dst.lastIndexOf('\\')))) fail(`Could not find a part of the path '${dst}'.`, 'WriteError', 'System.IO.DirectoryNotFoundException,Microsoft.PowerShell.Commands.CopyItemCommand'); F[dst] = JSON.parse(JSON.stringify(F[k])); L.clock += Math.round((F[k].sizeGB || 1) * 2); evp(L, { t: 'win-copy', to: dst }); return []; });
def(['Get-ChildItem', 'dir', 'ls', 'gci'], { p: ['path', 'recurse', 'filter'] }, (S, p, pos) => { const L = S.L, d = winPath(S, (p.path || {}).v || pos[0] || S.cwd), H = L.hv.HV01; if (!wdirExists(L, 'HV01', d)) fail(`Cannot find path '${d}' because it does not exist.`, 'ObjectNotFound', 'PathNotFound,Microsoft.PowerShell.Commands.GetChildItemCommand'); const pre = d.replace(/\\$/, '') + '\\', kids = new Map(); H.dirs.forEach(x => { if (x.toLowerCase().startsWith(pre.toLowerCase()) && x.length > pre.length) { const n = x.slice(pre.length).split('\\')[0]; if (!kids.has(n)) kids.set(n, { dir: true }); } }); Object.keys(H.files).forEach(x => { if (x.toLowerCase().startsWith(pre.toLowerCase())) { const r = x.slice(pre.length); if (!r.includes('\\')) kids.set(r, H.files[x]); else if (!kids.has(r.split('\\')[0])) kids.set(r.split('\\')[0], { dir: true }); } }); S.dirHeader = `\n    Directory: ${d.replace(/\\$/, '')}\n`; return [...kids.entries()].sort().map(([n, f]) => ({ __t: 'Item', Mode: f.dir ? 'd-----' : '-a----', LastWriteTime: frWin(L.clock - 3600), Length: f.dir ? '' : Math.round((f.sizeGB || 0) * GBy), Name: n })); });
def(['Test-Path'], { p: ['path'] }, (S, p, pos) => { const d = winPath(S, (p.path || {}).v || pos[0]); return [wdirExists(S.L, 'HV01', d) || Object.keys(S.L.hv.HV01.files).some(k => k.toLowerCase() === d.toLowerCase())]; });
def(['Set-Location', 'cd', 'sl'], { p: ['path'] }, (S, p, pos) => { const d = winPath(S, (p.path || {}).v || pos[0] || 'C:\\Users\\adm-quentin'); if (!wdirExists(S.L, 'HV01', d)) fail(`Cannot find path '${d}' because it does not exist.`, 'ObjectNotFound', 'PathNotFound,Microsoft.PowerShell.Commands.SetLocationCommand'); S.cwd = d.length === 2 ? d + '\\' : d; return []; });
def(['Get-Location', 'pwd'], { p: [] }, S => [{ __t: 'Sel', Path: S.cwd }]);
def(['hostname'], { p: [] }, () => ['HV01']);
def(['Clear-Host', 'cls', 'clear'], { p: [] }, S => { S.clear = true; return []; });
def(['Get-Help', 'help'], { p: ['name'] }, () => [PS_HELP]);
def(['Get-WindowsFeature'], { p: ['name'] }, (S, p, pos) => [{ __t: 'Feat', 'Display Name': '[X] Hyper-V', Name: 'Hyper-V', 'Install State': 'Installed' }, { __t: 'Feat', 'Display Name': '[X] Hyper-V Module for Windows PowerShell', Name: 'Hyper-V-PowerShell', 'Install State': 'Installed' }, { __t: 'Feat', 'Display Name': '[ ] Failover Clustering', Name: 'Failover-Clustering', 'Install State': 'Available' }].filter(o => !(p.name || pos[0]) || new RegExp('^' + String((p.name || {}).v || pos[0]).replace(/\*/g, '.*') + '$', 'i').test(o.Name)));
function frWin(t) { const d = new Date((t + 3600) * 1000); return `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; }
const PS_HELP = `HV01 — Windows Server 2025 Datacenter, Windows PowerShell 5.1, module Hyper-V. Cmdlets disponibles :
  Get-VM, New-VM, Set-VM, Start-VM, Stop-VM, Remove-VM, Move-VM
  Get-/Set-VMProcessor, Get-/Set-VMMemory, Get-VMHardDiskDrive, Add-VMHardDiskDrive, New-VHD
  Get-NetAdapter, Get-/New-/Remove-VMSwitch, Get-VMNetworkAdapter, Connect-VMNetworkAdapter, Get-/Set-VMNetworkAdapterVlan
  Get-/Set-VMFirmware, Set-VMKeyProtector, Enable-VMTPM, Get-VMSecurity, Get-/Enable-VMIntegrationService
  Checkpoint-VM, Get-VMCheckpoint, Remove-VMCheckpoint
  Get-/Set-VMHost, Enable-/Disable-VMMigration, Add-/Get-VMMigrationNetwork
  Get-/Set-VMReplicationServer, Enable-VMReplication, Start-VMInitialReplication, Get-/Measure-VMReplication
  Start-VMFailover, Stop-VMFailover, Get-/Enable-NetFirewallRule, Test-NetConnection
  New-Item, Copy-Item, Get-ChildItem, Test-Path, Set-Location, Get-WindowsFeature
Pipeline : | Format-Table, Format-List, Select-Object, Where-Object, Sort-Object. -ComputerName vise HV02 ou HV-DR01.`;

function splitTop(src, ch) {
  const out = []; let d = 0, q = null, cur = '';
  for (const c of src) { if (q) { cur += c; if (c === q) q = null; continue; } if (c === "'" || c === '"') { q = c; cur += c; continue; } if (c === '{' || c === '(') d++; if (c === '}' || c === ')') d--; if (c === ch && d === 0) { out.push(cur); cur = ''; continue; } cur += c; }
  out.push(cur); return out.map(s => s.trim());
}
function psExec(S, line) {
  if (/`\s*$/.test(line)) { S.cont = (S.cont || '') + line.replace(/`\s*$/, ' '); return { out: '' }; }
  if (S.cont) { line = S.cont + line; S.cont = ''; }
  if (!line.trim()) return { out: '' };
  S.hist.push(line); S.L.clock += 1;
  let out = '';
  for (const stmt of splitTop(line, ';')) {
    if (!stmt) continue;
    S.warn = []; S.clear = false; S.dirHeader = '';
    const segs = splitTop(stmt, '|'); let objs = null, fmt = null;
    try {
      for (let k = 0; k < segs.length; k++) {
        const tk = psTok(segs[k]); if (tk.err) throw new PsErr(tk.err, 'ParserError', 'TerminatorExpectedAtEndOfString');
        if (!tk.toks.length) throw new PsErr('An empty pipe element is not allowed.', 'ParserError', 'EmptyPipeElement');
        const name = tk.toks[0].v, lname = String(name).toLowerCase(), b = psBind(tk.toks.slice(1));
        if (b.err) throw new PsErr(b.err, 'ParserError', 'MissingExpressionAfterToken');
        S.cur = name;
        if (/^\$/.test(name)) throw new PsErr(`[simulateur] les variables PowerShell ne sont pas prises en charge : passe les valeurs directement aux cmdlets.`, 'NotImplemented', 'NotImplemented');
        if (['format-table', 'ft', 'format-list', 'fl', 'select-object', 'select', 'where-object', 'where', '?', 'sort-object', 'sort', 'measure-object', 'measure', 'out-string', 'out-host'].includes(lname)) {
          const list = objs || []; const props = arr(b.named.property ? b.named.property.v : b.pos[0] && !b.pos[0].block ? b.pos : null).flat().filter(x => x != null);
          if (/^(format-table|ft)$/.test(lname)) { fmt = { k: 't', props: props.length ? props : null, auto: !!b.named.autosize }; continue; }
          if (/^(format-list|fl)$/.test(lname)) { fmt = { k: 'l', props: props.length ? props : ['*'] }; continue; }
          if (/^(select-object|select)$/.test(lname)) { const first = b.named.first ? +b.named.first.v : null; const exp = b.named.expandproperty ? b.named.expandproperty.v : null; let r = list; if (first) r = r.slice(0, first); if (exp) r = r.map(o => o[Object.keys(o).find(x => x.toLowerCase() === String(exp).toLowerCase())]); else if (props.length) r = r.map(o => pick(o, props)); objs = r; continue; }
          if (/^(where-object|where|\?)$/.test(lname)) { const blk = b.pos[0] && b.pos[0].block ? b.pos[0].block : null; const expr = blk || segs[k].replace(/^\S+\s+/, ''); objs = list.filter(o => whereTest(o, expr)); continue; }
          if (/^(sort-object|sort)$/.test(lname)) { const pr = props[0]; objs = list.slice().sort((x, y) => { const kx = Object.keys(x).find(z => z.toLowerCase() === String(pr).toLowerCase()); return String(x[kx]).localeCompare(String(y[kx]), 'fr', { numeric: true }); }); if (b.named.descending) objs.reverse(); continue; }
          if (/^(measure-object|measure)$/.test(lname)) { objs = [{ __t: 'Sel', Count: list.length }]; continue; }
          continue;
        }
        const C = CMD[lname];
        if (!C) throw Object.assign(new PsErr(`The term '${name}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.`, 'ObjectNotFound', 'CommandNotFoundException'), { cmd: name });
        for (const k2 in b.named) {
          if (['verbose', 'whatif', 'erroraction', 'confirm', 'debug'].includes(k2)) { if (k2 === 'whatif') throw new PsErr('[simulateur] -WhatIf n\'est pas simulé : relis ta commande puis lance-la sans.', 'NotImplemented', 'NotImplemented'); continue; }
          if (!C.p.includes(k2)) { const m = C.p.filter(x => x.startsWith(k2)); if (m.length === 1) { b.named[m[0]] = b.named[k2]; delete b.named[k2]; continue; } throw Object.assign(new PsErr(`A parameter cannot be found that matches parameter name '${b.named[k2].n}'.`, 'InvalidArgument', 'NamedParameterNotFound,Microsoft.HyperV.PowerShell.Commands.' + C.name.replace(/-/g, '')), { cmd: C.name }); }
        }
        // un paramètre de type switch suivi d'un positionnel : rendre la valeur aux positionnels
        for (const k2 in b.named) { const x = b.named[k2]; if (x.maybeSwitch && SWITCHES.includes(k2) && typeof x.v !== 'boolean') { b.pos.unshift(x.v); x.v = true; } }
        const named = {}; for (const k2 in b.named) named[k2] = b.named[k2];
        try { objs = C.run(S, named, b.pos, objs); } catch (e) { if (e instanceof PsErr) { e.cmd = C.name; } throw e; }
      }
      if (S.clear) return { clear: true };
      let txt = S.warn.join('\n') + (S.warn.length ? '\n' : '');
      const list = (objs || []).filter(o => o !== undefined);
      if (list.length) {
        if (fmt && fmt.k === 'l') txt += fmtList(list, fmt.props);
        else if (fmt && fmt.k === 't' && fmt.props) txt += fmtTable(list, fmt.props.map(pp => { const k = Object.keys(list[0]).find(x => x.toLowerCase() === String(pp).toLowerCase()) || pp; return [k, k]; }));
        else if (typeof list[0] === 'object' && list[0].__t === 'Sel') { const ks = Object.keys(list[0]).filter(k => !k.startsWith('__')); txt += ks.length <= 4 ? fmtTable(list, ks.map(k => [k, k])) : fmtList(list); }
        else txt += (S.dirHeader || '') + fmtDefault(list);
      }
      out += txt;
    } catch (e) {
      if (!(e instanceof PsErr)) { out += `[simulateur] erreur interne : ${e.message}\n`; continue; }
      out += (S.warn || []).join('\n') + (S.warn && S.warn.length ? '\n' : '') + psErr(e.cmd || S.cur, e, stmt) + '\n';
      evp(S.L, { t: 'ps-err', cmd: e.cmd || S.cur });
      break;
    }
  }
  return { out: out.replace(/\n+$/, '') };
}
const SWITCHES = ['access', 'untagged', 'trunk', 'includestorage', 'force', 'turnoff', 'save', 'passthru', 'astest', 'prepare', 'newlocalkeyprotector', 'dynamic', 'fixed', 'recurse', 'all', 'managementos', 'asjob', 'staticmemory', 'dynamicmemory', 'autosize', 'descending', 'includeallchildsnapshots', 'physical'];

// =====================================================================================  complétion, coloration, onglets
const SUBS = {
  qm: ['list', 'config', 'create', 'set', 'start', 'shutdown', 'stop', 'reboot', 'status', 'pending', 'guest', 'importovf', 'disk', 'migrate', 'snapshot', 'listsnapshot', 'delsnapshot', 'destroy', 'help'],
  'qm disk': ['import', 'move', 'resize'], 'qm guest': ['cmd'],
  pct: ['list', 'create', 'start', 'stop', 'shutdown', 'config', 'set', 'exec', 'status', 'destroy'],
  pvesm: ['status', 'list', 'add', 'set', 'remove', 'scan'], 'pvesm add': ['nfs'], 'pvesm scan': ['nfs'],
  pvesh: ['get', 'set', 'create', 'delete', 'ls', 'usage'], pvecm: ['status', 'nodes', 'expected'], pveam: ['update', 'available', 'download', 'list'],
  'ha-manager': ['status', 'config', 'add', 'set', 'remove', 'crm-command', 'rules'], 'ha-manager crm-command': ['migrate', 'relocate', 'node-maintenance'], 'ha-manager rules': ['add', 'set', 'config', 'remove'],
  'qemu-img': ['info', 'convert'], ceph: ['-s', 'health', 'status'], ssh: ['pve02', 'pve03'],
  govc: ['about', 'ls', 'find', 'vm.info', 'host.info', 'datastore.info', 'license.ls', 'snapshot.tree', 'snapshot.remove', 'device.ls', 'device.info', 'device.cdrom.eject', 'vm.power', 'export.ovf', 'object.rename', 'env', 'version'],
};
const PVESH_PATHS = ['/cluster/resources', '/cluster/status', '/cluster/backup', '/cluster/backup-info/not-backed-up', '/cluster/ha/status/current', '/cluster/ha/resources', '/cluster/ha/rules', '/nodes', '/nodes/pve01/status', '/nodes/pve02/status', '/nodes/pve03/status', '/nodes/pve01/qemu', '/nodes/pve02/qemu', '/nodes/pve03/qemu', '/storage', '/version'];
const OPTS = ['--memory', '--cores', '--sockets', '--cpu', '--name', '--ostype', '--scsihw', '--scsi0', '--scsi1', '--sata0', '--ide2', '--efidisk0', '--net0', '--bios', '--boot', '--agent', '--balloon', '--numa', '--cpuunits', '--delete', '--storage', '--mode', '--online', '--with-local-disks', '--type', '--output-format', '--noborder', '--state', '--max_restart', '--max_relocate', '--resources', '--nodes', '--strict', '--affinity', '--schedule', '--vmid', '--all', '--prune-backups', '--notes-template', '--comment', '--hostname', '--rootfs', '--unprivileged', '--features', '--swap', '--server', '--export', '--content', '--current', '--verbose', '--dryrun'];
const GOVC_FLAGS = ['-vm', '-r', '-type', '-name', '-D', '-i', '-s', '-on', '-off', '-device', '-l', '-t', '-e'];
function complete(S, line) {
  const L = S.L, m = line.match(/^(.*?)(\S*)$/), before = m[1], word = m[2];
  let cands = [];
  if (S.kind === 'ps') {
    const words = before.trim().split(/\s+/).filter(Boolean);
    const cur = (splitTop(before, '|').pop() || '').trim().split(/\s+/).filter(Boolean);
    if (!cur.length) cands = Object.values(CMD).map(c => c.name).filter((x, i, a) => a.indexOf(x) === i).concat(['Format-Table', 'Format-List', 'Select-Object', 'Where-Object', 'Sort-Object']);
    else if (word.startsWith('-')) { const C = CMD[cur[0].toLowerCase()]; cands = C ? C.p.map(x => '-' + (PARAM_CASE[x] || x)) : []; }
    else { const last = (cur[cur.length - 1] || '').toLowerCase(); if (/^-(vmname|name)$/.test(last) || (cur.length === 1 && /-vm|vm$/i.test(cur[0]))) cands = Object.values(L.hv).flatMap(h => h.vms.map(v => v.name)); else if (last === '-computername' || last === '-destinationhost' || last === '-cimsession' || last === '-replicaservername') cands = ['HV01', 'HV02', 'HV-DR01', 'HV-DR01.aurora.local']; else if (last === '-switchname') cands = ['vSwitch-Prod']; void words; }
    const hits = [...new Set(cands)].filter(c => c.toLowerCase().startsWith(word.toLowerCase()));
    if (!hits.length) return null;
    if (hits.length === 1) return before + (/\s/.test(hits[0]) ? `'${hits[0]}'` : hits[0]) + ' ';
    let p = hits[0]; for (const h of hits) while (!h.toLowerCase().startsWith(p.toLowerCase())) p = p.slice(0, -1);
    return p.length > word.length ? before + p : null;
  }
  const words = before.trim().split(/\s+/).filter(Boolean);
  if (!words.length) cands = TOPS[S.host] || [];
  else if (/\//.test(word) && !(words[0] === 'pvesh') || /^(cat|cd|ls|source|\.|head|tail|grep|less|rm|cp|mv|du)$/.test(words[words.length - 1]) || word.startsWith('~') || word.startsWith('.')) {
    const raw = word.replace(/^~/, S.home), dir = raw.includes('/') ? raw.slice(0, raw.lastIndexOf('/') + 1) : '', p = FS.norm(dir || '.', S.cwd);
    cands = listDir(S, p).filter(n => !n.startsWith('.') || raw.slice(dir.length).startsWith('.')).map(n => (word.startsWith('~') ? word.slice(0, word.lastIndexOf('/') + 1) : dir) + n + (isDir(S, p + (p === '/' ? '' : '/') + n) ? '/' : ''));
  } else if (words[0] === 'pvesh' && words.length >= 2) cands = PVESH_PATHS;
  else {
    const k2 = words.slice(0, 2).join(' '), k1 = words[0];
    if (word.startsWith('-')) cands = k1 === 'govc' ? GOVC_FLAGS : OPTS;
    else if (words.length === 1 && SUBS[k1]) cands = SUBS[k1];
    else if (words.length === 2 && SUBS[k2]) cands = SUBS[k2];
    else if (k1 === 'qm' || k1 === 'pct' || k1 === 'vzdump') cands = Object.values(L.pve.guests).filter(g => g.node === S.node).map(g => String(g.vmid)).concat(k1 === 'qm' && words[1] === 'migrate' ? ['pve01', 'pve02', 'pve03'] : []);
    else if (k1 === 'ha-manager') cands = Object.keys(L.pve.guests).map(x => 'vm:' + x).concat(['pve01', 'pve02', 'pve03', 'enable', 'disable', 'node-affinity', 'resource-affinity']);
    else if (k1 === 'govc') { const last = words[words.length - 1]; cands = last === '-vm' || /^vm\.|^snapshot|^device|^export/.test(words[1] || '') ? L.vmw.vms.map(v => v.name) : ['/DC-AURORA/vm', '/DC-AURORA/host', '/DC-AURORA/datastore', '/DC-AURORA/network']; }
  }
  const hits = [...new Set(cands)].filter(c => c.startsWith(word));
  if (!hits.length) return null;
  if (hits.length === 1) return before + hits[0] + (hits[0].endsWith('/') ? '' : ' ');
  let p = hits[0]; for (const h of hits) while (!h.startsWith(p)) p = p.slice(0, -1);
  return p.length > word.length ? before + p : null;
}
const PARAM_CASE = {}; ['Name', 'VMName', 'ComputerName', 'Generation', 'MemoryStartupBytes', 'VHDPath', 'NewVHDPath', 'NewVHDSizeBytes', 'SwitchName', 'Path', 'Count', 'CompatibilityForMigrationEnabled', 'DynamicMemoryEnabled', 'MinimumBytes', 'MaximumBytes', 'StartupBytes', 'Buffer', 'NetAdapterName', 'EnableEmbeddedTeaming', 'AllowManagementOS', 'SwitchType', 'Access', 'VlanId', 'Untagged', 'NewLocalKeyProtector', 'CheckpointType', 'AutomaticStopAction', 'AutomaticStartAction', 'AutomaticStartDelay', 'SnapshotName', 'DestinationHost', 'IncludeStorage', 'DestinationStoragePath', 'VirtualMachineMigrationAuthenticationType', 'VirtualMachineMigrationPerformanceOption', 'UseAnyNetworkForMigration', 'MaximumVirtualMachineMigrations', 'Subnet', 'ReplicationEnabled', 'AllowedAuthenticationType', 'ReplicationAllowedFromAnyServer', 'DefaultStorageLocation', 'ReplicaServerName', 'ReplicaServerPort', 'AuthenticationType', 'ReplicationFrequencySec', 'RecoveryHistory', 'CompressionEnabled', 'AsTest', 'DisplayName', 'CimSession', 'Destination', 'ItemType', 'Force', 'TurnOff', 'EnableSecureBoot', 'SecureBootTemplate', 'Port', 'Notes', 'ProcessorCount', 'Passthru'].forEach(x => { PARAM_CASE[x.toLowerCase()] = x; });
function classify(line) {
  if (/^[A-Z][a-z]+-[A-Z][A-Za-z]+ : |^At line:\d|^\+ |^\s+\+ (CategoryInfo|FullyQualifiedErrorId)|^The term '/.test(line)) return 'err';
  if (/^(400 |500 |govc: |-?bash: |ERROR|can't |unable to |Unknown option|qemu-img: |ssh: |kvm: |start failed|import failed|VM quit|No QEMU guest agent|QEMU guest agent is not running|Configuration file '.*' does not exist|No '\w+' handler|cat: |ls: |grep: |rm: |mkdir: |cp: |mv: |head: |tail: |create storage failed|delete storage failed|update storage failed|storage '.*' does not exist|.* - destroy failed|.*already (running|defined|exists)|.*not running$|no such (resource|rule|VM|CT)|service '.*' not managed|ping: )/.test(line)) return 'err';
  if (/^(WARN|WARNING|TASK WARNINGS|HEALTH_WARN|\s+health: HEALTH_WARN|\s+Device data integrity|lrm .*maintenance mode|.*\(Powered (on|off)\))/.test(line) || /\bpending\b|^new \w+:|^del \w+:|INACCESSIBLE_BOOT_DEVICE|skipping guest-agent/.test(line)) return 'pb';
  if (/successfully|Requesting HA|^update VM|\.\.\. OK$|OK, checksum verified|^update successful|Backup job finished successfully|migration finished successfully|Completed successfully|Image resized|HEALTH_OK|Quorate:\s+Yes|^quorum OK|TcpTestSucceeded\s*:\s*True/.test(line)) return 'okk';
  if (/^(\s*VMID |Name\s+Type\s+Status|Cluster information|Quorum information|Votequorum information|Membership information|NAME\s+SIZE|Volid\s+Format|Key\s+Product|VMID\s+Status|Name\s+State\s+CPUUsage|Name\s+SwitchType|VMName\s+|Name\s+InterfaceDescription|-{3,}|[┌╞└])/.test(line)) return 'sys';
  if (/^(INFO: |  transferred|transferred |\d{4}-\d\d-\d\d \d\d:\d\d:\d\d )/.test(line)) return 'chg';
  return null;
}
function tabInfo(L, host) {
  if (host === 'HV01') { const n = L.hv.HV01.vms.filter(v => v.state === 'Running').length; return { ok: true, label: `Hyper-V · WS2025 · ${n} VM en marche` }; }
  if (host === 'adm-ql01') { const ok = (L.ev || []).some(e => e.t === 'govc'); return { ok, label: ok ? 'govc → vcsa.aurora.local' : 'govc non configuré' }; }
  const P = L.pve, run = Object.values(P.guests).filter(g => g.status === 'running').length, maint = Object.keys(P.nodes).filter(n => P.nodes[n].maint);
  return { ok: !maint.length || true, label: `PVE 9.1 · ${run} invité${run > 1 ? 's' : ''} actif${run > 1 ? 's' : ''}${maint.length ? ' · ' + maint.join(', ') + ' en maintenance' : ''}` };
}

// =====================================================================================  topologie (SVG 760 × 300)
function drawTopo(svg, lab, L, sel, ROUTER, esc) {
  const routers = Object.keys(lab.routers || {}), P = L.pve;
  // Mise en page 760 × 300 : sources à gauche, cible Proxmox à droite, NAS de transit entre les deux en bas.
  const box = (x, y, w, h, title, sub, cls) => `<g class="vz-tbox ${cls || ''}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/><text x="${x + 12}" y="${y + 21}" class="vz-tt">${esc(title)}</text><text x="${x + 12}" y="${y + 38}" class="vz-ts">${esc(sub)}</text></g>`;
  const term = (name, x, y, label, w = 132) => routers.includes(name) ? `<g data-r="${name}" class="vz-term${sel === name ? ' vz-sel' : ''}" role="button" tabindex="0" aria-label="Ouvrir le terminal ${name}"><rect x="${x}" y="${y}" width="${w}" height="32" rx="8"/><text x="${x + w / 2}" y="${y + 20}" text-anchor="middle">${esc(label)}</text></g>` : '';
  const V = L.vmw, on = V.vms.filter(v => v.power === 'poweredOn').length;
  let s = '';
  s += `<path class="vz-link" d="M314 120 C 370 120, 392 160, 392 206"/><path class="vz-link" d="M446 120 C 390 120, 470 160, 470 206"/><path class="vz-link vz-dash" d="M120 166 L120 196"/>`;
  s += box(14, 16, 300, 150, 'VMware vSphere 8 (source)', `vCenter · CL-PROD · ${V.hosts.length} ESXi · ${on}/${V.vms.length} VM allumées`, 'vz-src');
  V.hosts.forEach((h, i) => { s += `<g class="vz-node"><rect x="${26 + i * 94}" y="64" width="86" height="40" rx="6"/><text x="${69 + i * 94}" y="89" text-anchor="middle">${h.name.split('.')[0]}</text></g>`; });
  s += box(446, 16, 300, 150, 'Proxmox VE 9 · aurora-pve', `Ceph RBD · PBS · ${Object.values(P.guests).filter(g => g.status === 'running').length} invités en marche`, 'vz-pve');
  Object.keys(P.nodes).forEach((n, i) => { const N = P.nodes[n]; const cnt = Object.values(P.guests).filter(g => g.node === n && g.status === 'running').length; s += `<g class="vz-node${N.maint ? ' vz-maint' : ''}"><rect x="${458 + i * 94}" y="64" width="86" height="44" rx="6"/><text x="${501 + i * 94}" y="83" text-anchor="middle">${n}</text><text x="${501 + i * 94}" y="99" text-anchor="middle" class="vz-ts">${N.maint ? 'maintenance' : cnt + ' en marche'}</text></g>`; });
  s += box(330, 206, 200, 62, 'nas01 · NFS', '/volume1/migration', 'vz-nas');
  s += box(14, 196, 300, 90, 'Hyper-V · Windows Server 2025', `HV01 · HV02 · HV-DR01 (stade) · ${Object.values(L.hv).reduce((a, h) => a + h.vms.length, 0)} VM`, 'vz-hv');
  s += term('adm-ql01', 26, 120, 'adm-ql01 (govc)') + term('pve01', 458, 120, 'pve01 (root)') + term('HV01', 26, 244, 'HV01 (PowerShell)', 160);
  svg.innerHTML = s;
}
const legend = '<span class="vz-lg vz-src">VMware (à quitter)</span> <span class="vz-lg vz-pve">Proxmox VE 9</span> <span class="vz-lg vz-hv">Hyper-V 2025</span> <span class="vz-lg vz-nas">NAS de migration</span>';

G.ENGINE = VZ.engine = {
  createLab: VZ.createLab,
  api: VZ.api,
  snapshot: L => VZ.snapshot(L),
  restore: (spec, snap) => VZ.restore(spec, snap),
  session, prompt, exec, complete, classify, tabInfo, drawTopo, legend,
  help: S => S && S.kind === 'ps' ? PS_HELP : 'Tape « help » pour la liste des commandes disponibles sur cet hôte.',
  noHelpKey: true,
  termBanner: 'bash 5.2 / PowerShell 5.1 · « help » liste les commandes de l\'hôte, Tab complète, ↑ ↓ parcourent l\'historique.',
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
