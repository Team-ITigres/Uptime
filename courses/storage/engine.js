/* Uptime · Stockage — interpréteur des terminaux et adaptateur officiel G.ENGINE.
   Linux (Debian 13) : bash minimal (variables, guillemets, globs, pipes, redirections, heredocs, scripts), coreutils,
   lsblk, blkid, wipefs, smartctl, mdadm, LVM, mkfs/xfs_growfs/resize2fs, mount/fstab/findmnt, fio, rsync, ssh,
   targetcli (cible LIO), iscsiadm et multipath (initiateur), exportfs/showmount (NFS), zpool/zfs (OpenZFS 2.3).
   Windows Server 2025 (SRV-FICHIERS01) : PowerShell 5.1 (iSCSI, MPIO, Storage, SMB) et vssadmin.
   Toutes les commandes lisent et modifient l'état L de sim.js (G.STO) : les objectifs vérifient cet état. */
(function (G) {
'use strict';
const ST = G.STO;
if (!ST) throw new Error('storage : sim.js doit être chargé avant engine.js');
const U = ST.util, FS = ST.fs;
const { table, lsz, dfh, lvsz, lvsz2, zsz, wsz, dec, parseSize, ctime, lsTime, isoT, zdate, hex, uuid, clone, KiB, MiB, GiB, TiB, p2 } = U;
const WIN = 'SRV-FICHIERS01';
const CMD = {};          // commandes Linux : CMD[nom] = (S, argv, stdin, piped) => résultat
const ONLY = {           // commandes installées sur certains hôtes seulement
  zpool: ['nas01', 'nas02'], zfs: ['nas01', 'nas02'], targetcli: ['stor01'],
  iscsiadm: ['pg01'], multipath: ['pg01'], multipathd: ['pg01'],
};
const R = (out, code, x) => Object.assign({ out: out == null ? '' : String(out), code: code || 0 }, x || {});
const E = (err, code, x) => Object.assign({ out: '', err: String(err), code: code == null ? 1 : code }, x || {});
const H = S => S.L.h[S.host];
function ev(S, o) { ST.ev(S.L, Object.assign({ host: S.host }, o)); }

// =====================================================================================  session et invite
function baseEnv(h) { return { HOME: '/root', USER: 'root', LOGNAME: 'root', HOSTNAME: h, SHELL: '/bin/bash', PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', LANG: 'C.UTF-8', TERM: 'xterm-256color' }; }
function session(L, name) {
  L.R = L.R || {}; L.R[name] = { out: [] };
  if (name === WIN) return { L, host: WIN, name, win: true, cwd: 'C:\\Users\\Administrateur', vars: {}, hist: [], code: 0, noHelpKey: true };
  return { L, host: name, name, cwd: '/root', env: baseEnv(name), code: 0, here: null, cont: '', hist: [], stack: [], mode: null, tcli: '/', pending: null, setu: false, sete: false, noHelpKey: true };
}
function cwdShow(S) { return S.cwd === '/root' ? '~' : S.cwd.startsWith('/root/') ? '~' + S.cwd.slice(5) : S.cwd; }
function prompt(S) {
  if (S.win) return ST.ps.prompt(S);
  if (S.here || S.cont) return '> ';
  if (S.mode === 'targetcli') return S.tcli + '> ';
  return `root@${S.host}:${cwdShow(S)}# `;
}

// =====================================================================================  analyse lexicale
// Jetons : { w: mot, q: guillemets présents, g: caractères de glob non protégés } ou { op }
function lex(S, line, noExp) {
  const toks = [], env = S.env; let cur = null, q = false, g = false, i = 0;
  const push = () => { if (cur !== null) toks.push({ w: cur, q, g }); cur = null; q = false; g = false; };
  const add = s => { cur = (cur || '') + s; };
  const unb = (n, msg) => { throw { unbound: n, msg }; };
  const varAt = j => {
    if (line[j + 1] === '{') {
      const e = line.indexOf('}', j); if (e < 0) return ['${', j + 2];
      const m = line.slice(j + 2, e).match(/^([A-Za-z_]\w*|[0-9#?])(?:(:?[-?=+])(.*))?$/);
      if (!m) throw { bad: line.slice(j, e + 1) };
      const v = /^\d$/.test(m[1]) ? (S.args || [])[+m[1]] : m[1] === '#' ? String((S.args || []).length - 1) : m[1] === '?' ? String(S.code) : env[m[1]];
      const op = m[2] || '', empty = v == null || (op[0] === ':' && v === '');
      if (op.endsWith('?')) { if (empty) unb(m[1], m[3] || (op === ':?' ? 'parameter null or not set' : 'parameter not set')); return [v, e + 1]; }
      if (op.endsWith('-')) return [empty ? m[3] : v, e + 1];
      if (op.endsWith('=')) { if (empty) env[m[1]] = m[3]; return [env[m[1]], e + 1]; }
      if (op.endsWith('+')) return [empty ? '' : m[3], e + 1];
      if (v == null && S.setu) unb(m[1]);
      return [v == null ? '' : v, e + 1];
    }
    if (line[j + 1] === '?') return [String(S.code), j + 2];
    if (line[j + 1] === '(') {
      let d = 0, e = j + 1; for (; e < line.length; e++) { if (line[e] === '(') d++; if (line[e] === ')' && --d === 0) break; }
      const r = run(S, line.slice(j + 2, e), null, true); return [String(r.out || '').replace(/\n+$/, ''), e + 1];
    }
    if (/[0-9]/.test(line[j + 1] || '')) return [(S.args || [])[+line[j + 1]] || '', j + 2];
    if (line[j + 1] === '#') return [String(Math.max(0, (S.args || []).length - 1)), j + 2];
    const m = line.slice(j + 1).match(/^[A-Za-z_]\w*/); if (!m) return ['$', j + 1];
    const v = env[m[0]]; if (v == null && S.setu) unb(m[0]);
    return [v == null ? '' : v, j + 1 + m[0].length];
  };
  while (i < line.length) {
    const c = line[i];
    if (c === "'") { const e = line.indexOf("'", i + 1); if (e < 0) return { err: "-bash: unexpected EOF while looking for matching `''" }; add(line.slice(i + 1, e)); q = true; i = e + 1; continue; }
    if (c === '"') {
      let j = i + 1, s = '';
      while (j < line.length && line[j] !== '"') {
        if (line[j] === '\\' && /["\\$`]/.test(line[j + 1])) { s += line[j + 1]; j += 2; continue; }
        if (line[j] === '$' && !noExp) { const [v, nj] = varAt(j); s += v; j = nj; continue; }
        s += line[j++];
      }
      if (j >= line.length) return { err: '-bash: unexpected EOF while looking for matching `"\'' };
      add(s); q = true; i = j + 1; continue;
    }
    if (c === '\\') { add(line[i + 1] || ''); q = true; i += 2; continue; }
    if (c === '$' && !noExp) { const [v, nj] = varAt(i); add(v); i = nj; continue; }
    if (c === ' ' || c === '\t') { push(); i++; continue; }
    if (c === '#' && cur === null) break;
    const two = line.slice(i, i + 2), three = line.slice(i, i + 3), four = line.slice(i, i + 4);
    if (four === '2>&1') { push(); toks.push({ op: '2>&1' }); i += 4; continue; }
    if (three === '<<-' || two === '<<') { push(); toks.push({ op: '<<', strip: three === '<<-' }); i += three === '<<-' ? 3 : 2; continue; }
    if (two === '&&' || two === '||' || two === '>>' || two === '2>') { push(); toks.push({ op: two }); i += 2; continue; }
    if (c === '|' || c === ';' || c === '>' || c === '<' || c === '&') { push(); toks.push({ op: c }); i++; continue; }
    if (c === '~' && cur === null && (line[i + 1] === undefined || line[i + 1] === '/' || line[i + 1] === ' ')) { add(env.HOME || '/root'); i++; continue; }
    if (/[*?[{]/.test(c)) g = true;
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
    if (!t.op) { cmd.argv.push(t); continue; }
    if (t.op === '|') { endCmd(); if (!pipe.length) return { err: "-bash: syntax error near unexpected token `|'" }; continue; }
    if (t.op === '&&' || t.op === '||' || t.op === ';' || t.op === '&') { endCmd(); if (pipe.length) lists.push({ pipe, op: t.op }); else if (t.op !== ';') return { err: `-bash: syntax error near unexpected token \`${t.op}'` }; pipe = []; continue; }
    if (t.op === '<<') { const d = toks[++i]; if (!d || d.op) return { err: "-bash: syntax error near unexpected token `newline'" }; cmd.here = { delim: d.w, quoted: d.q }; continue; }
    if (['>', '>>', '2>', '<'].includes(t.op)) { const f = toks[++i]; if (!f || f.op) return { err: "-bash: syntax error near unexpected token `newline'" }; cmd.redir.push({ op: t.op, f: f.w }); continue; }
    if (t.op === '2>&1') cmd.redir.push({ op: '2>&1' });
  }
  endCmd(); if (pipe.length) lists.push({ pipe, op: null });
  return { lists };
}

// =====================================================================================  globs ({a,b}, {b..f}, *, ?, [b-f])
function braces(w) {
  const m = w.match(/^(.*?)\{([^{}]*)\}(.*)$/); if (!m) return [w];
  let items;
  const r = m[2].match(/^([a-z0-9])\.\.([a-z0-9])$/i);
  if (r) { const a = r[1].charCodeAt(0), b = r[2].charCodeAt(0), out = []; for (let k = a; a <= b ? k <= b : k >= b; k += a <= b ? 1 : -1) out.push(String.fromCharCode(k)); items = out; }
  else if (m[2].includes(',')) items = m[2].split(',');
  else return [w];
  return items.flatMap(x => braces(m[1] + x + m[3]));
}
function globRe(p) { return new RegExp('^' + p.replace(/[.+^$()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\[!/g, '[^') + '$'); }
function expandGlob(S, w) {
  if (!/[*?[]/.test(w)) return [w];
  const abs = w.startsWith('/'), parts = (abs ? w.slice(1) : w).split('/');
  let bases = [abs ? '/' : ''];
  for (let k = 0; k < parts.length; k++) {
    const seg = parts[k], next = [];
    for (const b of bases) {
      const full = b === '' ? seg : (b.endsWith('/') ? b : b + '/') + seg;
      if (!/[*?[]/.test(seg)) { next.push(full); continue; }
      const dir = b === '' ? S.cwd : FS.norm(b, S.cwd), re = globRe(seg);
      (listDir(S, dir) || []).filter(n => re.test(n) && (seg[0] === '.' || n[0] !== '.')).sort().forEach(n => next.push((b === '' ? '' : (b.endsWith('/') ? b : b + '/')) + n));
    }
    bases = next;
  }
  const ok = bases.filter(p => exists(S, FS.norm(p, S.cwd)));
  return ok.length ? ok : [w];
}
function words(S, argv) {
  const out = [];
  for (const t of argv) {
    if (!t.g || t.q) { out.push(t.w); continue; }
    for (const b of braces(t.w)) out.push(...expandGlob(S, b));
  }
  return out;
}

// =====================================================================================  /dev, /sys : arborescences virtuelles
function devEntries(S) {
  const L = S.L, h = H(S), out = {};
  for (const d of ST.blockDevs(L, S.host)) if (d.type !== 'lvm' && d.type !== 'mpath') out[d.name] = { blk: d };
  out.disk = { d: 1 }; out.mapper = { d: 1 }; out.null = { chr: '1, 3' }; out.zero = { chr: '1, 5' }; out.urandom = { chr: '1, 9' };
  if (Object.keys(h.md).length) out.md = { d: 1 };
  for (const vg of Object.keys(h.vg)) out[vg] = { d: 1 };
  Object.entries(h.dm).forEach(([, n]) => { out['dm-' + n] = { blk: true }; });
  return out;
}
function byIdEntries(S) {
  const h = H(S), out = {};
  for (const d of Object.values(h.disks)) {
    if (!d.present) continue;
    const ids = [];
    if (d.byid) ids.push(d.byid);
    else if (d.tran === 'nvme') ids.push('nvme-' + d.model.replace(/\s+/g, '_') + '_' + d.serial);
    else if (d.tran === 'iscsi') ids.push('scsi-' + d.wwn.replace(/^0x/, '3'));
    else if (d.tran === 'usb') ids.push('usb-WD_Elements_25A3_' + d.serial + '-0:0');
    else if (d.serial && d.tran) ids.push('scsi-' + d.wwn.replace(/^0x/, '3'));
    if (d.wwn && /^0x/.test(d.wwn)) ids.push('wwn-' + d.wwn);
    for (const id of ids) {
      out[id] = '../../' + d.name;
      for (const p of Object.values(h.parts)) if (p.parent === d.name && !p.gone) out[id + '-part' + p.num] = '../../' + p.name;
    }
  }
  for (const md of Object.values(h.md)) if (md.state !== 'stopped') { out['md-uuid-' + md.uuid] = '../../' + md.name; out['md-name-' + md.hname] = '../../' + md.name; }
  for (const [k, n] of Object.entries(h.dm)) out[k.startsWith('mp:') ? 'dm-name-' + k.slice(3) : 'dm-name-' + k.replace('/', '-')] = '../../dm-' + n;
  return out;
}
function listDir(S, abs) {
  const h = H(S);
  if (abs === '/dev') return Object.keys(devEntries(S)).sort();
  if (abs === '/dev/disk') return ['by-id', 'by-label', 'by-uuid'];
  if (abs === '/dev/disk/by-id') return Object.keys(byIdEntries(S)).sort();
  if (abs === '/dev/disk/by-uuid' || abs === '/dev/disk/by-label') { const k = abs.endsWith('uuid') ? 'uuid' : 'label'; return ST.blockDevs(S.L, S.host).map(d => ST.sigOf(S.L, d.key)).filter(s => s && s[k] && s.t !== 'linux_raid_member' && s.t !== 'zfs_member').map(s => s[k]).sort(); }
  if (abs === '/dev/mapper') return ['control'].concat(ST.blockDevs(S.L, S.host).filter(d => d.type === 'lvm' || d.type === 'mpath').map(d => d.name)).sort();
  if (abs === '/dev/md') return Object.values(h.md).filter(m => m.state !== 'stopped').map(m => m.hname.split(':')[1]);
  const vm = abs.match(/^\/dev\/([^/]+)$/); if (vm && h.vg[vm[1]]) return Object.values(h.vg[vm[1]].lvs).filter(l => l.active).map(l => l.name).sort();
  return FS.list(S.L, S.host, abs);
}
function exists(S, abs) {
  if (abs.startsWith('/dev/')) return !!ST.resolveDev(S.L, S.host, abs) || listDir(S, '/dev').includes(abs.slice(5)) || ['/dev/disk', '/dev/mapper', '/dev/md', '/dev/disk/by-id', '/dev/disk/by-uuid', '/dev/disk/by-label'].includes(abs) || !!byIdEntries(S)[abs.replace('/dev/disk/by-id/', '')];
  if (/^\/sys\/block\/[^/]+$/.test(abs)) { const d = H(S).disks[abs.slice(11)]; return !!(d && d.present); }
  return !!FS.stat(S.L, S.host, abs);
}
function isDir(S, abs) {
  if (['/dev', '/dev/disk', '/dev/mapper', '/dev/md', '/dev/disk/by-id', '/dev/disk/by-uuid', '/dev/disk/by-label'].includes(abs)) return true;
  const vm = abs.match(/^\/dev\/([^/]+)$/); if (vm && H(S).vg[vm[1]]) return true;
  if (/^\/sys\/block\/[^/]+$/.test(abs)) return exists(S, abs);
  const n = FS.stat(S.L, S.host, abs); return !!(n && n.d);
}

// =====================================================================================  exécution d'une ligne
function exec(S, line) {
  if (S.win) return ST.ps.exec(S, line);
  line = String(line == null ? '' : line);
  if (S.pending) { const f = S.pending; S.pending = null; return finish(S, f(line.trim())); }
  if (S.here) {
    const h = S.here;
    if ((h.strip ? line.replace(/^\t+/, '') : line) === h.delim) { S.here = null; return finish(S, run(S, h.line, h.body.join('\n') + (h.body.length ? '\n' : ''))); }
    h.body.push(h.quoted ? line : hereExpand(S, line)); return { out: '' };
  }
  if (/\\$/.test(line) && !/\\\\$/.test(line)) { S.cont += line.slice(0, -1) + ' '; return { out: '' }; }
  if (S.cont) { line = S.cont + line; S.cont = ''; }
  if (!line.trim()) return { out: '' };
  S.hist.push(line);
  if (S.mode === 'targetcli') return finish(S, ST.tcli.shell(S, line));
  let lx; try { lx = lex(S, line, true); } catch (e) { lx = { toks: [] }; }
  if (lx.err) return finish(S, { out: lx.err, code: 2 });
  const hi = lx.toks.findIndex(t => t.op === '<<');
  if (hi >= 0) { const d = lx.toks[hi + 1]; if (!d || d.op) return finish(S, { out: "-bash: syntax error near unexpected token `newline'", code: 2 }); S.here = { delim: d.w, quoted: d.q, strip: lx.toks[hi].strip, body: [], line }; return { out: '' }; }
  return finish(S, run(S, line, null));
}
function hereExpand(S, l) { return l.replace(/\$\{([A-Za-z_]\w*)\}|\$([A-Za-z_]\w*)/g, (m, a, b) => S.env[a || b] != null ? S.env[a || b] : ''); }
function finish(S, r) {
  r = r || {};
  S.code = r.code || 0;
  S.L.clock += Math.max(1, Math.round(r.dt || 2));
  if (r.pending) S.pending = r.pending;
  if (r.clear) return { clear: true, out: '' };
  const o = { out: [r.out, r.err].filter(x => x != null && x !== '').join('\n').replace(/\n+$/, '') };
  if (r.ask) { o.ask = r.ask; if (r.secret) o.secret = true; }
  return o;
}
function errLine(S, msg) { return (S.script ? `${S.script}: line ${S.lineNo}: ` : '-bash: ') + msg; }
// exécute une ligne (pipes, listes, redirections) ; capture = substitution $( )
function run(S, line, hereBody, capture, stdin0) {
  let lx;
  try { lx = lex(S, line); }
  catch (e) {
    if (e.unbound) return { out: errLine(S, `${e.unbound}: ${e.msg || 'unbound variable'}`), code: 1, fatal: true };
    if (e.bad) return { out: errLine(S, `${e.bad}: bad substitution`), code: 1 };
    throw e;
  }
  if (lx.err) return { out: lx.err, code: 2 };
  const P = parse(lx.toks); if (P.err) return { out: P.err, code: 2 };
  const out = []; let code = 0, dt = 0, last = null, clear = false, ask = null, pending = null, secret = false;
  let first = true;
  for (const { pipe, op } of P.lists) {
    if (last === '&&' && code !== 0) { last = op; continue; }
    if (last === '||' && code === 0) { last = op; continue; }
    let stdin = first && stdin0 != null ? stdin0 : ''; first = false;
    for (let k = 0; k < pipe.length; k++) {
      const c = pipe[k];
      if (c.here) stdin = hereBody != null ? hereBody : '';
      const inR = c.redir.find(x => x.op === '<');
      if (inR) { const t = FS.read(S.L, S.host, FS.norm(inR.f, S.cwd)); if (t == null) { out.push(errLine(S, `${inR.f}: No such file or directory`)); code = 1; break; } stdin = t; }
      const argv = words(S, c.argv);
      const toFile = c.redir.find(x => x.op === '>' || x.op === '>>');
      if (!argv.length) { if (toFile) { const e = FS.write(S.L, S.host, FS.norm(toFile.f, S.cwd), stdin, toFile.op === '>>'); if (e) out.push(errLine(S, `${toFile.f}: ${e}`)); } continue; }
      const r = cmd(S, argv, stdin, k < pipe.length - 1 || !!toFile || !!capture) || R('');
      if (r.clear) clear = true;
      if (r.ask) { ask = r.ask; pending = r.pending; secret = !!r.secret; }
      dt += r.dt || 0;
      let so = r.out == null ? '' : String(r.out), se = r.err == null ? '' : String(r.err);
      if (c.redir.some(x => x.op === '2>&1')) { so = [so, se].filter(Boolean).join('\n'); se = ''; }
      const e2 = c.redir.find(x => x.op === '2>'); if (e2) { if (e2.f !== '/dev/null') FS.write(S.L, S.host, FS.norm(e2.f, S.cwd), se + (se ? '\n' : '')); se = ''; }
      if (toFile) {
        if (toFile.f !== '/dev/null') { const e = FS.write(S.L, S.host, FS.norm(toFile.f, S.cwd), so + (so && !so.endsWith('\n') ? '\n' : ''), toFile.op === '>>'); if (e) se = (se ? se + '\n' : '') + errLine(S, `${toFile.f}: ${e}`); }
        so = '';
      }
      code = r.code || 0;
      if (k < pipe.length - 1) stdin = so; else if (so) out.push(so.replace(/\n$/, ''));
      if (se) out.push(se.replace(/\n$/, ''));
      if (r.fatal) return { out: out.join('\n'), code, dt, fatal: true };
    }
    last = op;
    if (S.script && S.sete && code !== 0 && op !== '||' && op !== '&&') return { out: out.join('\n'), code, dt, fatal: true };
  }
  return { out: out.join('\n'), code, dt, clear, ask, pending, secret };
}
// options façon getopt : vals = options qui attendent une valeur (formes courtes et longues)
function opts(args, vals) {
  const o = { _: [] }, V = new Set(vals || []);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { o._.push(...args.slice(i + 1)); break; }
    if (/^--[^=]+=/.test(a)) { const k = a.slice(2, a.indexOf('=')); o[k] = a.slice(a.indexOf('=') + 1); continue; }
    if (a.startsWith('--') && a.length > 2) { const k = a.slice(2); if (V.has(k)) o[k] = args[++i]; else o[k] = true; continue; }
    if (a.startsWith('-') && a.length > 1 && !/^-\d/.test(a)) {
      for (let j = 1; j < a.length; j++) { const k = a[j]; if (V.has(k)) { o[k] = a.slice(j + 1) || args[++i]; break; } o[k] = true; }
      continue;
    }
    o._.push(a);
  }
  return o;
}

// =====================================================================================  aiguillage
function cmd(S, argv, stdin, piped) {
  const a = argv.slice();
  while (a[0] === 'sudo') a.shift();
  if (!a.length) return R('');
  if (/^[A-Za-z_]\w*=/.test(a[0]) && a.every(x => /^[A-Za-z_]\w*=/.test(x))) { a.forEach(x => { const k = x.indexOf('='); S.env[x.slice(0, k)] = x.slice(k + 1); }); return R(''); }
  const n = a[0];
  if (/^(\.{0,2}\/|\/)/.test(n) && n !== '/') {
    const p = FS.norm(n, S.cwd), st = FS.stat(S.L, S.host, p);
    if (!st) return E(errLine(S, `${n}: No such file or directory`), 127);
    if (st.d) return E(errLine(S, `${n}: Is a directory`), 126);
    if (!st.x) return E(errLine(S, `${n}: Permission denied`), 126);
    return script(S, p, a.slice(1));
  }
  if (ONLY[n] && !ONLY[n].includes(S.host)) return E(errLine(S, `${n}: command not found`), 127);
  const f = CMD[n];
  if (!f) return E(errLine(S, `${n}: command not found`), 127);
  try { return f(S, a.slice(1), stdin, piped) || R(''); }
  catch (e) { if (e && (e.unbound || e.bad)) throw e; return E(`${n}: ${e && e.message ? e.message : 'error'}`, 1); }
}
// exécution d'un script bash ligne par ligne (set -e / set -u / ${VAR:?} pris en charge)
function script(S, path, args) {
  const body = FS.read(S.L, S.host, path);
  if (body == null) return E(`bash: ${path}: No such file or directory`, 127);
  const C = Object.assign({}, S, { env: Object.assign({}, S.env), script: path, args: [path].concat(args), setu: false, sete: false, cwd: S.cwd });
  const out = []; let code = 0, dt = 0;
  const lines = body.split('\n');
  ev(S, { t: 'script', path, snaps: snapsOf(S) });
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; C.lineNo = i + 1;
    if (!l.trim() || /^\s*#/.test(l)) continue;
    const sm = l.trim().match(/^set\s+(.+)$/);
    if (sm) { const f = sm[1]; if (/-[a-z]*e/.test(f)) C.sete = true; if (/-[a-z]*u/.test(f) || /nounset/.test(f)) C.setu = true; continue; }
    const r = run(C, l, null);
    if (r.out) out.push(r.out);
    dt += r.dt || 0; code = r.code || 0;
    if (r.fatal) break;
  }
  ev(S, { t: 'script-end', path, code, snaps: snapsOf(S) });
  return { out: out.join('\n'), code, dt };
}
function snapsOf(S) { const h = H(S), o = []; for (const vg of Object.values(h.vg || {})) for (const lv of Object.values(vg.lvs)) if (lv.snap && lv.snap.valid) o.push(vg.name + '/' + lv.name + '>' + lv.snap.origin); return o; }

// =====================================================================================  bash : builtins et coreutils
const B = CMD;
B.bash = B.sh = B.source = B['.'] = (S, a) => {
  const f = a.filter(x => !/^-/.test(x));
  if (!f.length) return E('-bash: le shell interactif est déjà ouvert : passe un script en argument (bash script.sh).', 2);
  const p = FS.norm(f[0], S.cwd), st = FS.stat(S.L, S.host, p);
  if (!st) return E(`bash: ${f[0]}: No such file or directory`, 127);
  if (st.d) return E(`bash: ${f[0]}: Is a directory`, 126);
  return script(S, p, f.slice(1));
};
B.cd = (S, a) => {
  const t = a[0] == null || a[0] === '~' ? '/root' : a[0] === '-' ? (S.oldpwd || S.cwd) : a[0];
  const p = FS.norm(t, S.cwd);
  if (!exists(S, p)) return E(errLine(S, `cd: ${a[0]}: No such file or directory`));
  if (!isDir(S, p)) return E(errLine(S, `cd: ${a[0]}: Not a directory`));
  S.oldpwd = S.cwd; S.cwd = p; S.env.PWD = p; return R('');
};
B.pwd = S => R(S.cwd);
B.export = (S, a) => { a.forEach(x => { const k = x.indexOf('='); if (k > 0) S.env[x.slice(0, k)] = x.slice(k + 1); }); return R(''); };
B.unset = (S, a) => { a.forEach(k => delete S.env[k]); return R(''); };
B.set = (S, a) => { const f = a.join(' '); if (/-[a-z]*u/.test(f)) S.setu = true; if (/\+[a-z]*u/.test(f)) S.setu = false; if (/-[a-z]*e/.test(f)) S.sete = true; return R(''); };
B.true = () => R(''); B.false = () => R('', 1); B[':'] = () => R('');
B.clear = () => R('', 0, { clear: true });
B.history = S => R(S.hist.map((l, i) => `${String(i + 1).padStart(5)}  ${l}`).join('\n'));
B.echo = (S, a) => { let n = false, e = false; while (a[0] && /^-[neE]+$/.test(a[0])) { if (a[0].includes('n')) n = true; if (a[0].includes('e')) e = true; a = a.slice(1); } let s = a.join(' '); if (e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); return R(s + (n ? '' : '\n')); };
B.printf = (S, a) => { let i = 1; const s = String(a[0] || '').replace(/%[sd]/g, () => a[i++] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); return R(s); };
B.sleep = (S, a) => { const v = parseFloat(a[0]); if (!(v >= 0)) return E(`sleep: invalid time interval '${a[0] || ''}'\nTry 'sleep --help' for more information.`); const m = /m$/.test(a[0]) ? 60 : /h$/.test(a[0]) ? 3600 : 1; return R('', 0, { dt: v * m }); };
B.exit = B.logout = (S) => {
  if (S.stack.length) { const p = S.stack.pop(); const from = S.host; S.host = p.host; S.cwd = p.cwd; S.env = p.env; return R(`logout\nConnection to ${from} closed.`); }
  return R('logout\n(Le terminal de la mission reste ouvert.)');
};
B.hostname = S => R(S.host);
B.whoami = () => R('root');
B.id = () => R('uid=0(root) gid=0(root) groups=0(root)');
B.uname = (S, a) => R(a.includes('-r') ? '6.12.57+deb13-amd64' : a.includes('-a') ? `Linux ${S.host} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64 GNU/Linux` : 'Linux');
B.date = S => R(ctime(S.L.clock).replace(/ (\d{4})$/, ' CET $1'));
B.uptime = S => R(` ${isoT(S.L.clock).slice(11, 19)} up 41 days,  3:12,  1 user,  load average: 0.31, 0.28, 0.22`);
B.which = (S, a) => { const o = a.filter(x => CMD[x] && !(ONLY[x] && !ONLY[x].includes(S.host))).map(x => (/^(mdadm|pv|vg|lv|mkfs|wipefs|zpool|zfs|exportfs|iscsiadm|multipath|targetcli|smartctl|blkid|xfs_|resize2fs|update-initramfs|fdisk|sgdisk|blockdev|partprobe)/.test(x) ? '/usr/sbin/' : '/usr/bin/') + x); return R(o.join('\n'), o.length === a.length ? 0 : 1); };
B.cat = (S, a, stdin) => {
  const f = a.filter(x => !/^-/.test(x)); if (!f.length) return R(stdin);
  const out = [], errs = [];
  for (const x of f) {
    const p = FS.norm(x, S.cwd);
    if (isDir(S, p)) { errs.push(`cat: ${x}: Is a directory`); continue; }
    const t = FS.read(S.L, S.host, p);
    if (t == null) { errs.push(`cat: ${x}: No such file or directory`); continue; }
    if (p === '/proc/mdstat') ev(S, { t: 'mdstat' });
    out.push(t.length > 20000 ? t.slice(0, 2000) + '\n[…]\n' : t);
  }
  return Object.assign(R(out.join('')), errs.length ? { err: errs.join('\n'), code: 1 } : {});
};
function readInput(S, files, stdin, name) {
  if (!files.length) return { t: stdin || '' };
  const p = FS.norm(files[0], S.cwd), t = FS.read(S.L, S.host, p);
  return t == null ? { err: `${name}: ${files[0]}: No such file or directory` } : { t };
}
function nlines(a, def) { let n = def; const out = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-n') n = parseInt(a[++i], 10); else if (/^-n\d+$/.test(a[i])) n = parseInt(a[i].slice(2), 10); else if (/^-\d+$/.test(a[i])) n = parseInt(a[i].slice(1), 10); else if (/^-/.test(a[i])) continue; else out.push(a[i]); } return { n, files: out }; }
B.head = (S, a, stdin) => { const { n, files } = nlines(a, 10); const r = readInput(S, files, stdin, 'head'); if (r.err) return E(r.err); return R(r.t.replace(/\n$/, '').split('\n').slice(0, n).join('\n')); };
B.tail = (S, a, stdin) => { const { n, files } = nlines(a, 10); const r = readInput(S, files, stdin, 'tail'); if (r.err) return E(r.err); const l = r.t.replace(/\n$/, '').split('\n'); return R(l.slice(Math.max(0, l.length - n)).join('\n')); };
B.wc = (S, a, stdin) => { const f = a.filter(x => !x.startsWith('-')); const r = readInput(S, f, stdin, 'wc'); if (r.err) return E(r.err); const t = r.t, l = t ? t.split('\n').length - (t.endsWith('\n') ? 1 : 0) : 0; if (a.includes('-l')) return R(f.length ? `${l} ${f[0]}` : String(l)); return R(`${String(l).padStart(7)} ${String(t.split(/\s+/).filter(Boolean).length).padStart(7)} ${String(t.length).padStart(7)}${f.length ? ' ' + f[0] : ''}`); };
B.sort = (S, a, stdin) => { const f = a.filter(x => !x.startsWith('-')); const r = readInput(S, f, stdin, 'sort'); if (r.err) return E(r.err); let l = r.t.replace(/\n$/, '').split('\n').sort(); if (a.includes('-r')) l.reverse(); if (a.includes('-u')) l = [...new Set(l)]; return R(l.join('\n')); };
B.uniq = (S, a, stdin) => { const r = readInput(S, a.filter(x => !x.startsWith('-')), stdin, 'uniq'); if (r.err) return E(r.err); return R(r.t.replace(/\n$/, '').split('\n').filter((x, i, l) => x !== l[i - 1]).join('\n')); };
B.grep = (S, a, stdin) => {
  const o = opts(a, ['e', 'm', 'A', 'B']); const pat = o.e != null ? o.e : o._.shift();
  if (pat == null) return E("Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.", 2);
  let re; try { re = new RegExp(o.F ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : (o.E ? pat : pat.replace(/\\\|/g, '|').replace(/\\([(){}+?])/g, '$1')), o.i ? 'i' : ''); } catch (e) { return E('grep: Unmatched ( or \\(', 2); }
  const srcs = o._.length ? o._ : [null], out = [], errs = []; let cnt = 0;
  for (const f of srcs) {
    let t = stdin || '';
    if (f != null) { const p = FS.norm(f, S.cwd); t = FS.read(S.L, S.host, p); if (t == null) { errs.push(`grep: ${f}: ${isDir(S, p) ? 'Is a directory' : 'No such file or directory'}`); continue; } }
    t.replace(/\n$/, '').split('\n').forEach((l, i) => { if (re.test(l) !== !!o.v) { cnt++; out.push((srcs.length > 1 ? f + ':' : '') + (o.n ? (i + 1) + ':' : '') + l); } });
  }
  if (o.q) return R('', cnt ? 0 : 1);
  const res = R(o.c ? String(cnt) : out.join('\n'), cnt ? 0 : 1); if (errs.length) { res.err = errs.join('\n'); res.code = 2; } return res;
};
B.awk = (S, a, stdin) => {
  const o = opts(a, ['F']); const prog = o._.shift() || ''; const r = readInput(S, o._, stdin, 'awk'); if (r.err) return E(r.err, 2);
  const m = prog.match(/^\s*(?:\/(.*)\/\s*)?\{\s*print\s+(.*?)\s*;?\s*\}\s*$/); if (!m) return E(`awk: cmd. line:1: ${prog}\nawk: cmd. line:1: ^ syntax error`, 2);
  const re = m[1] ? new RegExp(m[1]) : null, fs = o.F ? new RegExp(o.F.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : /\s+/;
  const out = r.t.replace(/\n$/, '').split('\n').filter(l => !re || re.test(l)).map(l => { const f = l.trim().split(fs); return m[2].split(/\s*,\s*/).map(x => x === '$0' ? l : /^\$\d+$/.test(x) ? (f[+x.slice(1) - 1] || '') : x === '$NF' ? f[f.length - 1] : x.replace(/^"|"$/g, '')).join(' '); });
  return R(out.join('\n'));
};
B.cut = (S, a, stdin) => { const o = opts(a, ['d', 'f']); const r = readInput(S, o._, stdin, 'cut'); if (r.err) return E(r.err); const d = o.d || '\t', fs = String(o.f || '1').split(',').map(Number); return R(r.t.replace(/\n$/, '').split('\n').map(l => fs.map(k => l.split(d)[k - 1] || '').join(d)).join('\n')); };
B.tee = (S, a, stdin) => { const app = a.includes('-a'); for (const f of a.filter(x => !x.startsWith('-'))) { const e = FS.write(S.L, S.host, FS.norm(f, S.cwd), stdin, app); if (e) return E(`tee: ${f}: ${e}`); } return R(stdin); };
B.sed = (S, a, stdin) => {
  const o = opts(a, ['e']); const progs = o.e != null ? [o.e] : [o._.shift()]; const inplace = !!o.i;
  const files = o._; const r = readInput(S, files, stdin, 'sed'); if (r.err) return E(`sed: can't read ${files[0]}: No such file or directory`, 2);
  let t = r.t;
  for (const pr of progs) {
    if (pr == null) return E('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', 1);
    const sm = pr.match(/^s(.)(.*?)\1(.*?)\1([gi]*)$/);
    if (sm) { let re; try { re = new RegExp(sm[2].replace(/\\([(){}+?|])/g, '$1'), (sm[4].includes('g') ? 'g' : '') + 'm' + (sm[4].includes('i') ? 'i' : '')); } catch (e) { return E(`sed: -e expression #1, char ${pr.length}: unterminated \`s' command`); } t = t.replace(re, sm[3].replace(/\\n/g, '\n').replace(/\\(\d)/g, '$$$1').replace(/(^|[^\\])&/g, '$1$$&')); continue; }
    const dm = pr.match(/^(\d+)d$/); if (dm) { const l = t.split('\n'); l.splice(+dm[1] - 1, 1); t = l.join('\n'); continue; }
    const pm = pr.match(/^(\d+)(?:,(\d+))?p$/); if (pm && o.n) { const l = t.split('\n'); t = l.slice(+pm[1] - 1, +(pm[2] || pm[1])).join('\n'); continue; }
    const gm = pr.match(/^\/(.*)\/d$/); if (gm) { const re = new RegExp(gm[1]); t = t.split('\n').filter(l => !re.test(l)).join('\n'); continue; }
    return E(`sed: -e expression #1, char ${pr.length}: unknown command: \`${pr.slice(-1)}'`);
  }
  if (inplace && files.length) { const e = FS.write(S.L, S.host, FS.norm(files[0], S.cwd), t); if (e) return E(`sed: couldn't open temporary file ${files[0]}: ${e}`, 4); return R(''); }
  return R(t);
};
B.touch = (S, a) => { for (const f of a.filter(x => !x.startsWith('-'))) { const p = FS.norm(f, S.cwd); const st = FS.stat(S.L, S.host, p); if (!st) { const e = FS.write(S.L, S.host, p, ''); if (e) return E(`touch: cannot touch '${f}': ${e}`); } else st.m = S.L.clock; } return R(''); };
B.mkdir = (S, a) => { const o = opts(a, ['m']); if (!o._.length) return E("mkdir: missing operand\nTry 'mkdir --help' for more information."); for (const f of o._) { const e = FS.mkdir(S.L, S.host, FS.norm(f, S.cwd), !!o.p); if (e) return E(`mkdir: cannot create directory '${f}': ${e}`); } return R(''); };
B.rmdir = (S, a) => { for (const f of a) { const p = FS.norm(f, S.cwd), l = FS.list(S.L, S.host, p); if (!l) return E(`rmdir: failed to remove '${f}': No such file or directory`); if (l.length) return E(`rmdir: failed to remove '${f}': Directory not empty`); FS.rm(S.L, S.host, p, true); } return R(''); };
B.rm = (S, a) => {
  const o = opts(a, []); const rec = o.r || o.R || o.recursive, force = o.f || o.force;
  if (!o._.length) return force ? R('') : E("rm: missing operand\nTry 'rm --help' for more information.");
  const errs = [];
  for (const f of o._) {
    const p = FS.norm(f, S.cwd);
    if (p === '/') { errs.push("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe"); continue; }
    const st = FS.stat(S.L, S.host, p);
    if (!st) { if (!force) errs.push(`rm: cannot remove '${f}': No such file or directory`); continue; }
    if (st.d && !rec) { errs.push(`rm: cannot remove '${f}': Is a directory`); continue; }
    if (st.mnt) { errs.push(`rm: cannot remove '${f}': Device or resource busy`); continue; }
    const e = FS.rm(S.L, S.host, p, true);
    if (e) errs.push(`rm: cannot remove '${f}': ${e}`); else if (o.v) errs.push(`removed '${f}'`);
  }
  ev(S, { t: 'rm', paths: o._.map(f => FS.norm(f, S.cwd)) });
  return errs.length ? E(errs.join('\n')) : R('');
};
function copyTree(S, src, dst, keep) { const t = FS.tree(S.L, S.host, src); if (!t) return 'No such file or directory'; return FS.put(S.L, S.host, dst, t, keep); }
B.cp = (S, a) => {
  const o = opts(a, []); if (o._.length < 2) return E(`cp: missing destination file operand after '${o._[0] || ''}'\nTry 'cp --help' for more information.`);
  const dst = FS.norm(o._.pop(), S.cwd); let bytes = 0;
  for (const f of o._) {
    const p = FS.norm(f, S.cwd), st = FS.stat(S.L, S.host, p);
    if (!st) return E(`cp: cannot stat '${f}': No such file or directory`);
    if (st.d && !(o.r || o.R || o.a)) return E(`cp: -r not specified; omitting directory '${f}'`);
    const target = isDir(S, dst) ? dst + '/' + p.split('/').pop() : dst;
    const e = copyTree(S, p, target, !!o.a); if (e) return E(`cp: cannot create regular file '${target}': ${e}`);
    bytes += FS.size(S.L, S.host, p);
  }
  return R('', 0, { dt: bytes / (240 * MiB) });
};
B.mv = (S, a) => {
  const o = opts(a, []); if (o._.length < 2) return E("mv: missing file operand\nTry 'mv --help' for more information.");
  const dst = FS.norm(o._.pop(), S.cwd);
  for (const f of o._) {
    const p = FS.norm(f, S.cwd); if (!FS.stat(S.L, S.host, p)) return E(`mv: cannot stat '${f}': No such file or directory`);
    const target = isDir(S, dst) ? dst + '/' + p.split('/').pop() : dst;
    const e = copyTree(S, p, target, true); if (e) return E(`mv: cannot move '${f}' to '${target}': ${e}`);
    FS.rm(S.L, S.host, p, true);
  }
  return R('');
};
B.chmod = (S, a) => { const o = a.filter(x => !/^-/.test(x)); const md = o.shift() || ''; for (const f of o) { const st = FS.stat(S.L, S.host, FS.norm(f, S.cwd)); if (!st) return E(`chmod: cannot access '${f}': No such file or directory`); if (/\+x/.test(md) || /^[0-7]?[1357][0-7]{2}$/.test(md)) st.x = true; else if (/-x/.test(md) || /^[0-7]?[0246][0-7]{2}$/.test(md)) delete st.x; } return R(''); };
B.chown = (S, a) => { const o = a.filter(x => !/^-/.test(x)); const who = (o.shift() || '').split(':')[0]; for (const f of o) { const st = FS.stat(S.L, S.host, FS.norm(f, S.cwd)); if (!st) return E(`chown: cannot access '${f}': No such file or directory`); st.o = who; } return R(''); };
B.sync = () => R('');
B.stat = (S, a) => { const f = a.filter(x => !x.startsWith('-'))[0]; const p = FS.norm(f || '', S.cwd), st = FS.stat(S.L, S.host, p); if (!st) return E(`stat: cannot statx '${f}': No such file or directory`); return R(`  File: ${f}\n  Size: ${st.d ? 4096 : st.sz || 0}\tBlocks: ${Math.ceil((st.sz || 0) / 512)}\tIO Block: 4096   ${st.d ? 'directory' : 'regular file'}\nAccess: (${st.d ? '0755/drwxr-xr-x' : '0644/-rw-r--r--'})  Uid: (    0/    ${st.o || 'root'})   Gid: (    0/    root)\nModify: ${isoT(st.m || S.L.clock)}.000000000 +0100`); };
function mode(st) { return st.d ? 'drwxr-xr-x' : st.x ? '-rwxr-xr-x' : '-rw-r--r--'; }
B.ls = (S, a) => {
  const o = opts(a, []); const long = o.l, all = o.a || o.A, hum = o.h;
  const targets = o._.length ? o._ : ['.'], out = [], errs = [];
  const sz = n => hum ? lsz(n).replace(/B$/, '') : String(Math.round(n));
  const devLine = (dir, name) => {
    const p = (dir === '/' ? '' : dir) + '/' + name, ids = byIdEntries(S);
    if (dir === '/dev/disk/by-id') return `lrwxrwxrwx 1 root root ${String(ids[name].length).padStart(2)} ${lsTime(S.L.clock - 3600 * 5)} ${name} -> ${ids[name]}`;
    if (dir === '/dev/mapper') { if (name === 'control') return `crw------- 1 root root 10, 236 ${lsTime(S.L.clock - 86400)} control`; const d = ST.resolveDev(S.L, S.host, p); return `lrwxrwxrwx 1 root root       7 ${lsTime(S.L.clock - 3600)} ${name} -> ../${d ? ST.fsys.dmName(H(S), d) : 'dm-0'}`; }
    if (H(S).vg[dir.slice(5)]) { const d = ST.resolveDev(S.L, S.host, p); return `lrwxrwxrwx 1 root root       7 ${lsTime(S.L.clock - 3600)} ${name} -> ../${d ? ST.fsys.dmName(H(S), d) : 'dm-0'}`; }
    const e = devEntries(S)[name] || {};
    if (e.d) return `drwxr-xr-x 2 root root      60 ${lsTime(S.L.clock - 86400)} ${name}`;
    if (e.chr) return `crw-rw-rw- 1 root root  ${e.chr} ${lsTime(S.L.clock - 86400)} ${name}`;
    const d = e.blk && e.blk.maj != null ? e.blk : null;
    return `brw-rw---- 1 root disk ${String(d ? d.maj : 254).padStart(3)}, ${String(d ? d.min : 0).padStart(3)} ${lsTime(S.L.clock - 3600)} ${name}`;
  };
  for (const t of targets) {
    const p = FS.norm(t, S.cwd);
    if (!exists(S, p)) { errs.push(`ls: cannot access '${t}': No such file or directory`); continue; }
    const virt = p === '/dev' || p.startsWith('/dev/');
    if (!isDir(S, p) || o.d) {
      if (virt) { out.push(long ? devLine(FS.parentOf(p), p.split('/').pop()).replace(/ (\S+)( -> \S+)?$/, ` ${t}$2`) : t); continue; }
      const st = FS.stat(S.L, S.host, p) || { d: 1 };
      out.push(long ? `${mode(st)} 1 ${(st.o || 'root').padEnd(4)} root ${sz(st.d ? 4096 : st.sz || 0).padStart(hum ? 4 : 10)} ${lsTime(st.m || S.L.clock)} ${t}` : t);
      continue;
    }
    let names = listDir(S, p) || [];
    if (!all) names = names.filter(n => !n.startsWith('.'));
    if (targets.length > 1) out.push(t + ':');
    if (!long) { if (names.length) out.push(names.join('  ')); continue; }
    if (virt) { out.push('total 0'); names.forEach(n => out.push(devLine(p, n))); continue; }
    const rows = names.map(n => { const st = FS.stat(S.L, S.host, (p === '/' ? '' : p) + '/' + n) || { d: 1 }; return [mode(st), st.d ? '2' : '1', st.o || 'root', 'root', sz(st.d ? 4096 : st.sz || 0), lsTime(st.m || S.L.clock - 86400), n]; });
    const tot = names.reduce((x, n) => { const st = FS.stat(S.L, S.host, (p === '/' ? '' : p) + '/' + n) || {}; return x + (st.d ? 4096 : st.sz || 0); }, 0);
    if (all) { rows.unshift(['drwxr-xr-x', '2', 'root', 'root', hum ? '4.0K' : '4096', lsTime(S.L.clock - 86400), '..']); rows.unshift(['drwxr-xr-x', '3', 'root', 'root', hum ? '4.0K' : '4096', lsTime(S.L.clock - 86400), '.']); }
    out.push('total ' + (hum ? lsz(tot).replace(/B$/, '') : Math.ceil(tot / 1024)));
    if (rows.length) out.push(table(rows, 1, [1, 4]));
  }
  const r = R(out.join('\n')); if (errs.length) { r.err = errs.join('\n'); r.code = 2; } return r;
};
B.du = (S, a) => {
  const o = opts(a, ['d']); const t = o._.length ? o._ : ['.'], out = [];
  for (const f of t) { const p = FS.norm(f, S.cwd); if (!exists(S, p)) return E(`du: cannot access '${f}': No such file or directory`); const b = FS.size(S.L, S.host, p); out.push(`${o.h ? dfh(b) : Math.ceil(b / 1024)}\t${f}`); }
  return R(out.join('\n'));
};

// =====================================================================================  périphériques : aides communes
const dev = (S, p) => ST.resolveDev(S.L, S.host, p);
const sigOf = (S, d) => d ? ST.sigOf(S.L, d.key) : null;
const fsOf = (S, d) => d ? ST.fsys.on(S.L, d.key) : null;
const mountsOf = (S, d) => H(S).mounts.filter(m => m.key === d.key || m.src === d.path);
function storeOfMount(S, m) {
  if (m.kind === 'root') return H(S).root;
  if (m.kind === 'zfs') { const ds = ST.zfs.ds(H(S), m.ds); return ds ? { size: ds.used / ST.zfs.ratio(H(S), m.ds) + ST.zfs.avail(H(S), m.ds), used: ds.used / ST.zfs.ratio(H(S), m.ds), zfs: true } : { size: 0, used: 0 }; }
  return S.L.fsx[m.fsid] || { size: 0, used: 0 };
}
function fstabChanged(S) { const t = FS.read(S.L, S.host, '/etc/fstab') || ''; return t !== (H(S).fstabSeen || ''); }
const HINT = "mount: (hint) your fstab has been modified, but systemd still uses\n       the old version; use 'systemctl daemon-reload' to reload.";

// =====================================================================================  df, mount, umount, findmnt
B.df = (S, a) => {
  const o = opts(a, ['t']); const hum = o.h || o.H, typ = o.T;
  let ms = H(S).mounts.slice();
  if (o._.length) { for (const p of o._) if (!exists(S, FS.norm(p, S.cwd))) return E(`df: ${p}: No such file or directory`); ms = o._.map(x => FS.mountAt(S.L, S.host, FS.norm(x, S.cwd))); }
  // largeurs minimales de coreutils : Filesystem 14, Size/Used/Avail 5, Use% 4 (d'où « Filesystem      Size  Used »)
  const rows = [['Filesystem'.padEnd(14)].concat(typ ? ['Type'] : []).concat([hum ? ' Size' : '1K-blocks', hum ? ' Used' : 'Used', hum ? 'Avail' : 'Available', 'Use%', 'Mounted on'])];
  const f = b => hum ? dfh(b) : String(Math.round(b / 1024));
  if (!o._.length) { rows.push(['udev'].concat(typ ? ['devtmpfs'] : []).concat([f(7.8 * GiB), '0', f(7.8 * GiB), '0%', '/dev'])); rows.push(['tmpfs'].concat(typ ? ['tmpfs'] : []).concat([f(1.6 * GiB), f(1.3 * MiB), f(1.6 * GiB), '1%', '/run'])); }
  for (const m of ms) {
    const st = storeOfMount(S, m), size = st.size || 0, used = st.used || 0;
    const avail = Math.max(0, m.type === 'ext4' ? size * 0.95 - used : size - used);
    const pct = size ? Math.min(100, Math.ceil(used / (used + avail || 1) * 100)) : 0;
    rows.push([m.src].concat(typ ? [m.type] : []).concat([f(size), f(used), f(avail), pct + '%', m.dir]));
  }
  ev(S, { t: 'df' });
  return R(table(rows, 1, typ ? [2, 3, 4, 5] : [1, 2, 3, 4]));
};
const BADFS = (p, d) => `mount: ${p}: wrong fs type, bad option, bad superblock on ${d.path}, missing codepage or helper program, or other error.\n       dmesg(1) may have more information after failed mount system call.`;
function mountOne(S, spec, dir, o) {
  const L = S.L, h = H(S), optList = (o.o ? String(o.o).split(',') : []);
  const p = FS.norm(dir, S.cwd);
  if (!exists(S, p)) return { err: `mount: ${p}: mount point does not exist.`, code: 32 };
  if (!isDir(S, p)) return { err: `mount: ${p}: mount point is not a directory.`, code: 32 };
  if (/^[\w.-]+:\//.test(spec)) { if (h.mounts.some(m => m.dir === p)) return { err: `mount: ${p}: ${spec} already mounted on ${p}.`, code: 32 }; return { err: `mount: ${p}: bad option; for several filesystems (e.g. nfs, cifs) you might need a /sbin/mount.<type> helper program.`, code: 32 }; }
  const d = dev(S, spec);
  if (!d) return { err: /^(UUID|LABEL)=/.test(spec) ? `mount: ${p}: can't find ${spec}.` : `mount: ${p}: special device ${spec} does not exist.`, code: 32 };
  const s = sigOf(S, d);
  const r = ST.fsys.mount(L, S.host, d, p, optList, o.t);
  if (r.err === 'already') return { err: `mount: ${p}: ${d.path} already mounted on ${p}.`, code: 32 };
  if (r.err) {
    if (s && (s.t === 'linux_raid_member' || s.t === 'LVM2_member' || s.t === 'zfs_member')) return { err: `mount: ${p}: unknown filesystem type '${s.t}'.\n       dmesg(1) may have more information after failed mount system call.`, code: 32 };
    return { err: BADFS(p, d), code: 32 };
  }
  return { ok: true };
}
B.mount = (S, a) => {
  const o = opts(a, ['o', 't']), h = H(S);
  if (!o._.length && !o.a) {
    const ms = h.mounts.filter(m => !o.t || m.type === o.t);
    return R(ms.map(m => `${m.src} on ${m.dir} type ${m.type} (${m.opts || 'rw,relatime'})`).join('\n'));
  }
  const hint = fstabChanged(S) ? HINT : '';
  if (o.a) {
    const errs = [], tab = ST.fsys.parseFstab(FS.read(S.L, S.host, '/etc/fstab'));
    for (const e of tab) {
      if (e.type === 'swap' || e.dir === 'none' || e.opts.includes('noauto')) continue;
      if (h.mounts.some(m => m.dir === e.dir)) continue;
      if (e.type === 'nfs' || e.type === 'nfs4') continue;
      const r = mountOne(S, e.spec, e.dir, { o: e.opts.join(','), t: e.type });
      if (r.err) errs.push(r.err);
    }
    ev(S, { t: 'mount-a', ok: !errs.length });
    const out = [hint].concat(errs).filter(Boolean).join('\n');
    return errs.length ? E(out, 32) : R(out);
  }
  let spec, dir;
  if (o._.length >= 2) { spec = o._[0]; dir = o._[1]; }
  else {
    const x = o._[0], tab = ST.fsys.parseFstab(FS.read(S.L, S.host, '/etc/fstab')), xp = FS.norm(x, S.cwd);
    const e = tab.find(t => t.dir === xp || t.spec === x);
    if (!e) return E(`mount: ${x}: can't find in /etc/fstab.`, 1);
    spec = e.spec; dir = e.dir; o.o = [e.opts.join(','), o.o].filter(Boolean).join(','); o.t = o.t || e.type;
  }
  const r = mountOne(S, spec, dir, o);
  if (r.err) return E([hint, r.err].filter(Boolean).join('\n'), r.code);
  return R(hint);
};
B.umount = (S, a) => {
  const o = opts(a, []), h = H(S), errs = [];
  if (!o._.length) return E("umount: bad usage\nTry 'umount --help' for more information.");
  for (const x of o._) {
    const p = FS.norm(x, S.cwd), d = x.startsWith('/dev/') || /^(UUID|LABEL)=/.test(x) ? dev(S, x) : null;
    const m = d ? h.mounts.find(z => z.key === d.key) : h.mounts.find(z => z.dir === p);
    if (!m) { errs.push(`umount: ${x}: ${d || exists(S, p) ? 'not mounted' : 'no mount point specified'}.`); continue; }
    if (m.dir === '/') { errs.push('umount: /: target is busy.'); continue; }
    if (S.cwd === m.dir || S.cwd.startsWith(m.dir + '/') || h.mounts.some(z => z !== m && z.dir.startsWith(m.dir + '/'))) { errs.push(`umount: ${m.dir}: target is busy.`); continue; }
    h.mounts.splice(h.mounts.indexOf(m), 1);
    if (m.type === 'xfs') { const fx = S.L.fsx[m.fsid], d2 = dev(S, m.src); ST.kmsg(S.L, S.host, `XFS (${d2 ? ST.fsys.dmName(h, d2) : m.src}): Unmounting Filesystem ${fx ? fx.uuid : ''}`); }
    ev(S, { t: 'umount', dir: m.dir, key: m.key });
  }
  return errs.length ? E(errs.join('\n'), 32) : R('');
};
B.findmnt = (S, a) => {
  const o = opts(a, ['t', 'o']), h = H(S);
  if (o.verify || o.x) {
    const tab = ST.fsys.parseFstab(FS.read(S.L, S.host, '/etc/fstab')), out = []; let errs = 0, warns = 0;
    for (const e of tab) {
      const msgs = [];
      if (e.type !== 'swap' && e.dir !== 'none') {
        if (!exists(S, e.dir)) { msgs.push('   [E] target does not exist'); errs++; }
        if (!/^[\w.-]+:\//.test(e.spec)) {
          const d = dev(S, e.spec);
          if (!d) { msgs.push(`   [E] unreachable source: ${e.spec}: No such file or directory`); errs++; }
          else { const s = sigOf(S, d); if (s && e.type !== 'auto' && s.t !== e.type) { msgs.push(`   [E] ${e.type} does not match with on-disk ${s.t}`); errs++; } }
          if (!['ext4', 'xfs', 'vfat', 'swap', 'nfs', 'nfs4', 'auto', 'zfs'].includes(e.type)) { msgs.push(`   [W] ${e.type} seems unsupported by the current kernel`); warns++; }
        }
      }
      if (msgs.length) out.push(e.dir, ...msgs);
    }
    ev(S, { t: 'findmnt-verify', ok: !errs, warns });
    out.push(!errs && !warns ? 'Success, no errors or warnings detected' : `0 parse errors, ${errs} error${errs > 1 ? 's' : ''}, ${warns} warning${warns > 1 ? 's' : ''}`);
    return errs ? E(out.join('\n'), 1) : R(out.join('\n'));
  }
  let ms = h.mounts.slice().sort((x, y) => x.dir.localeCompare(y.dir));
  if (o.t) ms = ms.filter(m => m.type === o.t);
  if (o._.length) { const p = FS.norm(o._[0], S.cwd); ms = ms.filter(m => m.dir === p || m.src === o._[0]); if (!ms.length) return R('', 1); }
  return R(table([['TARGET', 'SOURCE', 'FSTYPE', 'OPTIONS']].concat(ms.map(m => [m.dir, m.src, m.type, m.opts || 'rw,relatime'])), 1));
};

// =====================================================================================  lsblk, blkid, wipefs, fdisk, blockdev
const FSVER = { xfs: '', ext4: '1.0', LVM2_member: 'LVM2 001', linux_raid_member: '1.2', zfs_member: '5000', vfat: 'FAT32', swap: '1' };
function mpOf(S, d) {
  const dirs = H(S).mounts.filter(m => m.key === d.key).map(m => m.dir);
  const s = sigOf(S, d); if (s && s.t === 'swap') dirs.push('[SWAP]');
  return dirs;
}
function lsblkTree(S, devs, o) {
  const roots = devs.filter(d => d.type === 'disk').sort((x, y) => (/^nvme/.test(x.name) ? 1 : 0) - (/^nvme/.test(y.name) ? 1 : 0) || x.name.localeCompare(y.name));
  const kids = d => devs.filter(x => x !== d && (x.parents || []).includes(d.name)).sort((x, y) => (x.type === 'lvm' && y.type === 'lvm' && x.min != null && y.min != null ? x.min - y.min : 0) || x.name.localeCompare(y.name)); // volumes dm dans l'ordre des mineurs, comme le noyau
  const out = [];
  const walk = (d, pre, last, depth) => { out.push({ d, label: depth === 0 ? d.name : pre + (last ? '└─' : '├─') + d.name }); if (o.d) return; const k = kids(d); k.forEach((c, i) => walk(c, depth === 0 ? '' : pre + (last ? '  ' : '│ '), i === k.length - 1, depth + 1)); };
  roots.forEach(r => walk(r, '', true, 0));
  return out;
}
const LSCOLS = ['NAME', 'KNAME', 'PATH', 'MAJ:MIN', 'RM', 'RO', 'SIZE', 'TYPE', 'MOUNTPOINT', 'MOUNTPOINTS', 'FSTYPE', 'FSVER', 'LABEL', 'UUID', 'FSAVAIL', 'FSUSE%', 'MODEL', 'VENDOR', 'REV', 'SERIAL', 'ROTA', 'TRAN', 'HCTL', 'WWN', 'STATE', 'PHY-SEC', 'LOG-SEC'];
B.lsblk = (S, a) => {
  const o = opts(a, ['o', 'e']), L = S.L;
  let devs = ST.blockDevs(L, S.host);
  let cols = o.f ? ['NAME', 'FSTYPE', 'FSVER', 'LABEL', 'UUID', 'FSAVAIL', 'FSUSE%', 'MOUNTPOINTS'] : o.S ? ['NAME', 'HCTL', 'TYPE', 'VENDOR', 'MODEL', 'REV', 'SERIAL', 'TRAN'] : ['NAME', 'MAJ:MIN', 'RM', 'SIZE', 'RO', 'TYPE', 'MOUNTPOINTS'];
  if (o.o) cols = (String(o.o).startsWith('+') ? cols.join(',') + ',' + String(o.o).slice(1) : String(o.o)).toUpperCase().split(',').filter(Boolean);
  const bad = cols.find(c => !LSCOLS.includes(c)); if (bad) return E(`lsblk: unknown column: ${bad}`, 1);
  let list;
  if (o._.length) {
    const sel = []; for (const p of o._) { const d = dev(S, p); if (!d) return E(`lsblk: ${p}: not a block device`, 32); sel.push(d); }
    list = [];
    const kids = d => devs.filter(x => x !== d && (x.parents || []).includes(d.name)).sort((x, y) => (x.type === 'lvm' && y.type === 'lvm' && x.min != null && y.min != null ? x.min - y.min : 0) || x.name.localeCompare(y.name)); // volumes dm dans l'ordre des mineurs, comme le noyau
    const walk = (d, pre, last, depth) => { list.push({ d, label: depth === 0 ? d.name : pre + (last ? '└─' : '├─') + d.name }); if (o.d) return; const k = kids(d); k.forEach((c, i) => walk(c, depth === 0 ? '' : pre + (last ? '  ' : '│ '), i === k.length - 1, depth + 1)); };
    sel.forEach(d => walk(d, '', true, 0));
  } else if (o.d || o.S) list = devs.filter(d => d.type === 'disk' && (!o.S || (d.disk && d.disk.tran !== 'nvme'))).sort((x, y) => x.name.localeCompare(y.name)).map(d => ({ d, label: d.name }));
  else list = lsblkTree(S, devs, o);
  const val = (x, c) => {
    const d = x.d, s = sigOf(S, d), fx = fsOf(S, d), m = mountsOf(S, d)[0], disk = d.disk;
    const label = s && s.t !== 'PMBR' && s.t !== 'gpt' ? (s.label || '') : '';
    switch (c) {
      case 'NAME': return o.p ? x.label.replace(d.name, d.path) : x.label;
      case 'KNAME': return d.type === 'lvm' || d.type === 'mpath' ? ST.fsys.dmName(H(S), d) : d.name;
      case 'PATH': return d.path;
      case 'MAJ:MIN': return `${String(d.maj).padStart(3)}:${d.min || 0}`;
      case 'RM': return disk && disk.tran === 'usb' ? '1' : '0';
      case 'RO': return '0';
      case 'SIZE': return o.b ? String(d.size) : lsz(d.size).replace(/B$/, '');
      case 'TYPE': return d.type;
      case 'MOUNTPOINT': return mpOf(S, d)[0] || '';
      case 'MOUNTPOINTS': return mpOf(S, d).join(',');
      case 'FSTYPE': return s && s.t !== 'PMBR' && s.t !== 'gpt' ? s.t : '';
      case 'FSVER': return s && FSVER[s.t] != null ? FSVER[s.t] : '';
      case 'LABEL': return label;
      case 'UUID': return s && s.uuid && s.t !== 'PMBR' && s.t !== 'gpt' ? s.uuid : '';
      case 'FSAVAIL': if (!fx || !m) return ''; return lsz(Math.max(0, fx.size - fx.used)).replace(/B$/, '');
      case 'FSUSE%': if (!fx || !m) return ''; return Math.ceil(fx.used / fx.size * 100) + '%';
      case 'MODEL': return disk ? (disk.model || '').replace(/^LIO-ORG /, '') : '';
      case 'VENDOR': return disk ? (disk.vendor || (disk.tran === 'sas' ? 'SEAGATE' : disk.tran === 'sata' ? 'ATA' : '')) : '';
      case 'REV': return disk ? String(disk.fw || '4.0').slice(0, 4) : '';
      case 'SERIAL': return disk ? disk.serial || '' : '';
      case 'ROTA': return String(d.rota ? 1 : 0);
      case 'TRAN': return disk ? disk.tran || '' : '';
      case 'HCTL': return disk ? disk.hctl || '' : '';
      case 'WWN': return disk ? disk.wwn || '' : '';
      case 'STATE': return d.type === 'disk' || d.type === 'lvm' || d.type === 'mpath' ? 'running' : '';
      case 'PHY-SEC': return String(disk ? disk.psec : 512);
      case 'LOG-SEC': return String(disk ? disk.lsec : 512);
      default: return '';
    }
  };
  const rows = list.map(x => cols.map(c => val(x, c)));
  if (!o.n) rows.unshift(cols);
  const right = cols.map((c, i) => ['SIZE', 'RM', 'RO', 'MAJ:MIN', 'FSAVAIL', 'FSUSE%', 'ROTA'].includes(c) ? i : -1).filter(i => i >= 0);
  ev(S, { t: 'lsblk', f: !!o.f, cols: cols.join(',') });
  return R(table(rows, 1, right));
};
function blkLine(S, d, s) {
  const kv = [];
  if (s.t === 'PMBR' || s.t === 'gpt') return `${d.path}: PTUUID="${uuid('pt' + d.key)}" PTTYPE="gpt"`;
  if (s.label && s.t !== 'linux_raid_member') kv.push(['LABEL', s.label]);
  if (s.uuid) kv.push(['UUID', s.uuid]);
  if (s.sub) kv.push(['UUID_SUB', s.sub]);
  if (s.t === 'linux_raid_member' && s.label) kv.push(['LABEL', s.label]);
  if (['xfs', 'ext4', 'zfs_member', 'vfat'].includes(s.t)) kv.push(['BLOCK_SIZE', s.t === 'vfat' ? '512' : '4096']);
  kv.push(['TYPE', s.t]);
  if (d.type === 'part') kv.push(['PARTUUID', uuid('part' + d.key)]);
  return `${d.path}: ` + kv.map(([k, v]) => `${k}="${v}"`).join(' ');
}
B.blkid = (S, a) => {
  const o = opts(a, ['s', 'o', 't']);
  let devs = o._.length ? o._.map(p => dev(S, p)) : ST.blockDevs(S.L, S.host);
  if (o._.length && devs.some(d => !d)) return R('', 2);
  devs = devs.filter(d => sigOf(S, d));
  if (o.t) { const [k, v] = String(o.t).split('='); devs = devs.filter(d => { const s = sigOf(S, d); return (k === 'TYPE' && s.t === v) || (k === 'LABEL' && s.label === v) || (k === 'UUID' && s.uuid === v); }); }
  if (!devs.length) return R('', 2);
  const out = devs.map(d => {
    const s = sigOf(S, d), line = blkLine(S, d, s);
    if (o.o === 'value' || o.o === 'export') {
      const pairs = [...line.matchAll(/(\w+)="([^"]*)"/g)].map(m => [m[1], m[2]]).filter(([k]) => !o.s || k === o.s);
      return o.o === 'value' ? pairs.map(p => p[1]).join('\n') : ['DEVNAME=' + d.path].concat(pairs.map(p => p.join('='))).join('\n') + '\n';
    }
    if (o.s) { const m = line.match(new RegExp(`\\b${o.s}="([^"]*)"`)); return m ? `${d.path}: ${o.s}="${m[1]}"` : ''; }
    return line;
  }).filter(Boolean);
  ev(S, { t: 'blkid' });
  return R(out.join('\n'));
};
const MAGIC = { xfs: ['0x0', '58 46 53 42', 4], ext4: ['0x438', '53 ef', 2], LVM2_member: ['0x218', '4c 56 4d 32 20 30 30 31', 8], linux_raid_member: ['0x1000', 'fc 4e 2b a9', 4], swap: ['0xff6', '53 57 41 50 53 50 41 43 45 32', 10], vfat: ['0x52', '46 41 54 33 32', 5], zfs_member: ['0x3f000', '0c b1 ba 00 00 00 00 00', 8], PMBR: ['0x1fe', '55 aa', 2], gpt: ['0x200', '45 46 49 20 50 41 52 54', 8] };
function sigOff(s) { return s.off || (MAGIC[s.t] || ['0x0'])[0]; }
B.wipefs = (S, a) => {
  const o = opts(a, ['t', 'o']); if (!o._.length) return E("wipefs: bad usage\nTry 'wipefs --help' for more information.");
  const out = [];
  for (const p of o._) {
    const d = dev(S, p); if (!d) return E(`wipefs: error: ${p}: probing initialization failed: No such file or directory`);
    const b = S.L.blk[d.key], sigs = b && b.sigs ? b.sigs : [];
    if (!o.a && !o.all) {
      if (!sigs.length) continue;
      if (!out.length) out.push('DEVICE OFFSET        TYPE              UUID                                 LABEL');
      sigs.forEach(s => out.push(`${d.name.padEnd(6)} ${sigOff(s).padEnd(13)} ${s.t.padEnd(17)} ${(s.uuid || '').padEnd(36)} ${s.label || ''}`.replace(/\s+$/, '')));
      continue;
    }
    if (ST.holders(S.L, S.host, d) || mountsOf(S, d).length) return E(`wipefs: error: ${p}: probing initialization failed: Device or resource busy`);
    sigs.forEach(s => { const off = sigOff(s); out.push(`${p}: ${(MAGIC[s.t] || [0, '', 8])[2]} bytes ${o.n ? 'would be' : 'were'} erased at offset ${'0x' + off.replace(/^0x/, '').padStart(8, '0')} (${s.t}): ${(MAGIC[s.t] || [0, '00'])[1]}`); });
    if (o.n) continue;
    ST.setSig(S.L, d.key, null);
    if (d.type === 'disk' && sigs.some(s => s.t === 'gpt' || s.t === 'PMBR')) {
      for (const pt of Object.values(H(S).parts)) if (pt.parent === d.name) { delete S.L.blk[ST.keyOf(S.host, '/dev/' + pt.name)]; delete H(S).parts[pt.name]; }
      out.push(`${p}: calling ioctl to re-read partition table: Success`);
    }
    ev(S, { t: 'wipefs', dev: d.name });
  }
  return R(out.join('\n'));
};
B.fdisk = (S, a) => {
  const o = opts(a, []); if (!o.l) return E('fdisk: le mode interactif n\'est pas simulé ici : utilise fdisk -l, ou sgdisk/parted en mode script.');
  const ds = (o._.length ? o._.map(p => dev(S, p)) : ST.blockDevs(S.L, S.host).filter(d => d.type === 'disk')).filter(Boolean);
  if (o._.length && !ds.length) return E(`fdisk: cannot open ${o._[0]}: No such file or directory`);
  return R(ds.map(d => {
    const dk = d.disk || {}, parts = Object.values(H(S).parts).filter(p => p.parent === d.name && !p.gone);
    const l = [`Disk ${d.path}: ${lsz(d.size).replace(/([KMGT])$/, ' $1iB')}, ${d.size} bytes, ${Math.floor(d.size / 512)} sectors`];
    if (dk.model) l.push(`Disk model: ${dk.model.slice(0, 16)}`);
    l.push('Units: sectors of 1 * 512 = 512 bytes', `Sector size (logical/physical): ${dk.lsec || 512} bytes / ${dk.psec || 512} bytes`, `I/O size (minimum/optimal): ${d.type.startsWith('raid') ? '524288 bytes / 1572864 bytes' : (dk.psec || 512) + ' bytes / ' + (dk.psec || 512) + ' bytes'}`);
    if (parts.length) {
      l.push('Disklabel type: gpt', `Disk identifier: ${uuid('pt' + d.key).toUpperCase()}`, '', 'Device' + ' '.repeat(Math.max(1, d.path.length - 4)) + '     Start         End     Sectors  Size Type');
      let st = 2048;
      parts.sort((x, y) => x.num - y.num).forEach(p => { const n = Math.floor(p.size / 512), ps = sigOf(S, dev(S, '/dev/' + p.name)); l.push(`/dev/${p.name}  ${String(st).padStart(10)} ${String(st + n - 1).padStart(11)} ${String(n).padStart(11)} ${lsz(p.size).replace(/B$/, '').padStart(5)} ${p.num === 9 ? 'Solaris reserved 1' : ps && ps.t === 'zfs_member' ? 'Solaris /usr & Apple ZFS' : ps && ps.t === 'vfat' ? 'EFI System' : ps && ps.t === 'LVM2_member' ? 'Linux LVM' : 'Linux filesystem'}`); st += n; });
    }
    return l.join('\n');
  }).join('\n\n'));
};
B.blockdev = (S, a) => { const o = opts(a, []); const d = dev(S, o._[0] || ''); if (!d) return E(`blockdev: cannot open ${o._[0] || ''}: No such file or directory`); if (o.getsize64) return R(String(d.size)); if (o.getss) return R(String(d.disk ? d.disk.lsec : 512)); if (o.getpbsz) return R(String(d.disk ? d.disk.psec : 512)); if (o.rereadpt) return R(''); return E('blockdev: no command specified'); };
B.partprobe = () => R('');

// =====================================================================================  smartctl, dmesg
const SMH = 'smartctl 7.4 2023-08-01 r5530 [x86_64-linux-6.12.57+deb13-amd64] (local build)\nCopyright (C) 2002-23, Bruce Allen, Christian Franke, www.smartmontools.org';
B.smartctl = (S, a) => {
  const o = opts(a, ['d', 't', 'l', 'T']); const L = S.L;
  if (o.scan) return R(Object.values(H(S).disks).filter(d => d.present && !d.backing).map(d => `/dev/${d.name} -d ${d.tran === 'nvme' ? 'nvme' : d.tran === 'sata' ? 'sat' : 'scsi'} # /dev/${d.name}, ${d.tran === 'nvme' ? 'NVMe device' : d.tran === 'sata' ? 'ATA device' : 'SCSI device'}`).join('\n'));
  const p = o._[0]; if (!p) return E(`${SMH}\n\nERROR: smartctl requires a device name as the final command-line argument.\n\n\nUse smartctl -h to get a usage summary`, 1);
  const name = p.replace(/^\/dev\//, ''), d = H(S).disks[name];
  if (!d || !d.present) return E(`${SMH}\n\nSmartctl open device: ${p} failed: No such device`, 2);
  if (o.t) {
    const kind = o.t === 'long' ? 'long' : 'short', mins = kind === 'long' ? Math.round(d.size / 1e12 * 105) : 2;
    d.smart.tests.push({ kind, start: L.clock, end: L.clock + mins * 60 });
    ev(S, { t: 'smart-test', dev: name, kind });
    return R(`${SMH}\n\n=== START OF OFFLINE IMMEDIATE AND SELF-TEST SECTION ===\nSending command: "Execute SMART ${kind === 'long' ? 'Extended' : 'Short'} self-test routine immediately in off-line mode".\nDrive command "Execute SMART ${kind === 'long' ? 'Extended' : 'Short'} self-test routine immediately in off-line mode" successful.\nTesting has begun.\nPlease wait ${mins} minutes for test to complete.\nTest will complete after ${ctime(L.clock + mins * 60)}\n\nUse smartctl -X to abort test.`);
  }
  const all = o.a || o.x;
  const what = { info: all || o.i, health: all || o.H, attr: all || o.A, log: all || o.l === 'selftest' };
  if (!what.info && !what.health && !what.attr && !what.log) what.info = true;
  const rep = ST.smartReport(L, S.host, d, what), failed = d.smart.health !== 'PASSED' && !d.backing;
  ev(S, { t: 'smart', dev: name, failed, health: !!(what.health || what.attr) });
  return R(rep, failed ? (what.attr ? 24 : 8) : 0);
};
B.dmesg = (S, a) => { const o = opts(a, ['l']); let l = H(S).dmesg.slice(); if (o.T) l = l.map(x => x.replace(/^\[\s*([\d.]+)\]/, (m, t) => '[' + ctime(Math.round(ST.T0 - 412.3 + +t)) + ']')); ev(S, { t: 'dmesg' }); return R(l.join('\n')); };

// =====================================================================================  systemctl, journalctl
const UNITS = {
  'nfs-server': 'NFS server and services', 'rtslib-fb-targetctl': 'Restore LIO kernel target configuration', smartmontools: 'Self Monitoring and Reporting Technology (SMART) Daemon',
  mdmonitor: 'MD array monitor', ssh: 'OpenBSD Secure Shell server', 'zfs-zed': 'ZFS Event Daemon (zed)', postgresql: 'PostgreSQL RDBMS', iscsid: 'iSCSI initiator daemon (iscsid)',
  'open-iscsi': 'Login to default iSCSI targets', multipathd: 'Device-Mapper Multipath Device Controller',
};
const ALIAS = { 'nfs-kernel-server': 'nfs-server', target: 'rtslib-fb-targetctl', smartd: 'smartmontools', zed: 'zfs-zed', sshd: 'ssh' };
function unitName(u) { const n = String(u || '').replace(/\.service$/, ''); return ALIAS[n] || n; }
function svcRestart(S, n) {
  const h = H(S), L = S.L;
  if (n === 'multipathd' && h.mp) { h.mp.conf = ST.mp.conf(FS.read(L, S.host, '/etc/multipath.conf')); if (!h.mp.conf.ok) { h.mp.running = false; h.svc.multipathd.active = false; return 'Job for multipathd.service failed because the control process exited with error code.\nSee "systemctl status multipathd.service" and "journalctl -xeu multipathd.service" for details.'; } h.mp.running = true; ST.mp.rebuild(L, S.host); }
  if (n === 'nfs-server' && h.nfs) nfsReexport(S, true);
  if (n === 'rtslib-fb-targetctl' && h.lio) { const sv = JSON.parse(h.lio.saved || '{"bs":{"block":{},"fileio":{}},"targets":{}}'); h.lio.bs = sv.bs; h.lio.targets = sv.targets; ev(S, { t: 'lio-restore' }); }
  if (n === 'open-iscsi' && h.iscsi) { for (const s of h.iscsi.sessions.slice()) ST.iscsi.logout(L, S.host, s); for (const nd of Object.values(h.iscsi.nodes)) if (nd.startup === 'automatic') ST.iscsi.login(L, S.host, nd); }
  return '';
}
B.systemctl = (S, a) => {
  const o = opts(a, []), h = H(S), verb = o._[0], units = o._.slice(1).map(unitName);
  if (!verb || verb === 'list-units') return R(table([['UNIT', 'LOAD', 'ACTIVE', 'SUB', 'DESCRIPTION']].concat(Object.entries(h.svc).map(([k, v]) => [k + '.service', 'loaded', v.active ? 'active' : 'inactive', v.active ? 'running' : 'dead', UNITS[k] || k])), 1));
  if (verb === 'daemon-reload') { h.fstabSeen = FS.read(S.L, S.host, '/etc/fstab') || ''; ev(S, { t: 'daemon-reload' }); return R(''); }
  if (!units.length) return E('Too few arguments.', 1);
  const out = [];
  for (const n of units) {
    const s = h.svc[n];
    if (!s) { if (verb === 'status') return E(`Unit ${n}.service could not be found.`, 4); return E(`Failed to ${verb === 'is-active' ? 'get unit file state for' : verb} ${n}.service: Unit ${n}.service not found.`, verb === 'is-active' ? 3 : 5); }
    switch (verb) {
      case 'status': {
        const since = s.since || ST.T0 - 86400 * 41, dd = U.locd(since);
        out.push(`${s.active ? '●' : '○'} ${n}.service - ${UNITS[n] || n}`, `     Loaded: loaded (/usr/lib/systemd/system/${n}.service; ${s.enabled ? 'enabled' : 'disabled'}; preset: enabled)`, `     Active: ${s.active ? `active (running) since ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dd.getUTCDay()]} ${isoT(since)} CET` : 'inactive (dead)'}`);
        if (n === 'multipathd' && h.mp) out.push(`     Status: "${h.mp.running ? 'up' : 'down'}"`);
        if (n === 'mdmonitor' && s.active) out.push('   Main PID: 612 (mdadm)', '     CGroup: /system.slice/mdmonitor.service', '             └─612 /sbin/mdadm --monitor --scan --syslog -f --pid-file=/run/mdadm/mdadm.pid');
        ev(S, { t: 'svc-status', svc: n });
        return R(out.join('\n'), s.active ? 0 : 3);
      }
      case 'start': if (!s.active) { s.active = true; s.since = S.L.clock; const e = svcRestart(S, n); if (e) return E(e, 1); } break;
      case 'stop': s.active = false; if (n === 'multipathd' && h.mp) h.mp.running = false; break;
      case 'restart': case 'reload': case 'reload-or-restart': { s.active = true; s.since = S.L.clock; const e = svcRestart(S, n); if (e) return E(e, 1); break; }
      case 'enable': s.enabled = true; if (o.now && !s.active) { s.active = true; s.since = S.L.clock; svcRestart(S, n); } if (!o.q) out.push(`Synchronizing state of ${n}.service with SysV service script with /usr/lib/systemd/systemd-sysv-install.`, `Executing: /usr/lib/systemd/systemd-sysv-install enable ${n}`); break;
      case 'disable': s.enabled = false; if (o.now) s.active = false; break;
      case 'is-active': out.push(s.active ? 'active' : 'inactive'); if (!s.active) return R(out.join('\n'), 3); break;
      case 'is-enabled': out.push(s.enabled ? 'enabled' : 'disabled'); if (!s.enabled) return R(out.join('\n'), 1); break;
      default: return E(`Unknown command verb '${verb}'.`, 1);
    }
    ev(S, { t: 'svc', svc: n, verb });
  }
  return R(out.join('\n'));
};
B.journalctl = (S, a) => {
  const o = opts(a, ['u', 'n']), n = unitName(o.u), h = H(S);
  if (n === 'multipathd' && h.mp && h.mp.conf && !h.mp.conf.ok) return R(`${lsTime(S.L.clock)}:12 ${S.host} multipathd[811]: /etc/multipath.conf: ${h.mp.conf.err}\n${lsTime(S.L.clock)}:12 ${S.host} systemd[1]: multipathd.service: Main process exited, code=exited, status=1/FAILURE`);
  const lines = h.dmesg.slice(-Math.min(+(o.n || 10), 20)).map(l => `${lsTime(S.L.clock - 60)}:00 ${S.host} kernel: ${l.replace(/^\[[^\]]*\]\s*/, '')}`);
  return R(lines.length ? lines.join('\n') : '-- No entries --');
};

// =====================================================================================  réseau : ip, ping, ssh
const NAMES = { stor01: '10.10.10.40', nas01: '10.10.10.41', nas02: '10.30.10.41', pg01: '10.10.10.31', 'srv-fichiers01': '10.10.10.21', 'srv-backup01': '10.10.10.45' };
function hostOf(S, x) {
  const n = String(x || '').replace(/^[^@]*@/, '').replace(/\.aurora\.local$/, '').toLowerCase();
  if (S.L.h[n]) return n;
  for (const [k, v] of Object.entries(S.L.h)) if (v.ips.includes(n)) return k;
  if (n === 'srv-fichiers01' || (S.L.win && S.L.win.ips.includes(n))) return WIN;
  return null;
}
function ipOf(S, x) { const n = String(x).replace(/\.aurora\.local$/, '').toLowerCase(); if (/^\d+\.\d+\.\d+\.\d+$/.test(n)) return n; return NAMES[n] || null; }
function reach(S, ip) {
  const mine = H(S).ips; if (mine.includes(ip)) return true;
  const net = x => x.split('.').slice(0, 3).join('.');
  if (mine.some(m => net(m) === net(ip))) return true;
  const lan = x => /^10\.(10|30)\.10\./.test(x);
  return lan(ip) && mine.some(lan);
}
B.ip = (S, a) => {
  const h = H(S), ifs = h.ips.map((ip, i) => [`ens${18 + i}`, ip]);
  if (a.includes('-br') || a.includes('-brief')) return R(['lo               UNKNOWN        127.0.0.1/8 ::1/128'].concat(ifs.map(([n, ip]) => `${n.padEnd(16)} UP             ${ip}/24 fe80::be24:11ff:fe${hex(n + S.host, 2)}:${hex(ip, 4)}/64`)).join('\n'));
  if (/^r/.test(a[0] || '')) return R([`default via ${h.ips[0].replace(/\.\d+$/, '.1')} dev ens18 proto static`].concat(ifs.map(([n, ip]) => `${ip.replace(/\.\d+$/, '.0')}/24 dev ${n} proto kernel scope link src ${ip}`)).join('\n'));
  return R(['1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000', '    inet 127.0.0.1/8 scope host lo'].concat(ifs.flatMap(([n, ip], i) => [`${i + 2}: ${n}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu ${i ? 9000 : 1500} qdisc mq state UP group default qlen 1000`, `    link/ether bc:24:11:${hex(n + S.host, 2)}:${hex(ip, 2)}:${hex(ip + 'x', 2)} brd ff:ff:ff:ff:ff:ff`, `    inet ${ip}/24 brd ${ip.replace(/\.\d+$/, '.255')} scope global ${n}`])).join('\n'));
};
B.ping = (S, a) => {
  const o = opts(a, ['c', 'W', 'i', 's', 'M']), t = o._[0]; if (!t) return E('ping: usage error: Destination address required', 1);
  const ip = ipOf(S, t); if (!ip) return E(`ping: ${t}: Name or service not known`, 2);
  const n = +(o.c || 4), ok = reach(S, ip), sz = +(o.s || 56), out = [`PING ${t} (${ip}) ${sz}(${sz + 28}) bytes of data.`];
  if (ok && o.M === 'do' && sz > 1472 && !/^10\.2[01]\./.test(ip)) return E('ping: local error: message too long, mtu=1500', 1);
  if (ok) for (let i = 1; i <= n; i++) out.push(`${sz + 8} bytes from ${ip}: icmp_seq=${i} ttl=64 time=0.${200 + ((i * 97 + ip.length * 13) % 600)} ms`);
  out.push('', `--- ${t} ping statistics ---`, `${n} packets transmitted, ${ok ? n : 0} received, ${ok ? 0 : 100}% packet loss, time ${n * 1000 - 1}ms`);
  if (ok) out.push('rtt min/avg/max/mdev = 0.211/0.418/0.774/0.121 ms');
  ev(S, { t: 'ping', ip, ok });
  return R(out.join('\n'), ok ? 0 : 1, { dt: n });
};
B.ssh = (S, a, stdin) => {
  let k = 0; while (k < a.length && a[k].startsWith('-')) k += /^-[opilFJ]$/.test(a[k]) ? 2 : 1;
  const o = { _: a.slice(k) }; const t = o._[0];
  if (!t) return E('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]\n           [-J destination] [-L address] [-l login_name] [-m mac_spec]\n           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]\n           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]\n           destination [command [argument ...]]', 255);
  const tgt = hostOf(S, t), bare = t.replace(/^[^@]*@/, '');
  if (!tgt) return E(`ssh: Could not resolve hostname ${bare}: Name or service not known`, 255);
  if (tgt === WIN) return E(`ssh: connect to host ${bare} port 22: Connection refused`, 255);
  if (tgt === S.host || !(H(S).ssh || []).includes(tgt)) return E(`root@${bare}: Permission denied (publickey).`, 255);
  const rest = o._.slice(1);
  if (!rest.length) {
    S.stack.push({ host: S.host, cwd: S.cwd, env: S.env });
    const from = H(S).ips[0];
    S.host = tgt; S.cwd = '/root'; S.env = baseEnv(tgt);
    ev(S, { t: 'ssh', to: tgt });
    return R(`Linux ${tgt} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64\n\nThe programs included with the Debian GNU/Linux system are free software;\nthe exact distribution terms for each program are described in the\nindividual files in /usr/share/doc/*/copyright.\n\nLast login: ${ctime(S.L.clock - 86400 * 3)} from ${from}`);
  }
  const C = Object.assign({}, S, { host: tgt, cwd: '/root', env: baseEnv(tgt), stack: [], script: null, args: null });
  const r = run(C, rest.join(' '), null, true, stdin || '');
  ev(S, { t: 'ssh', to: tgt, cmd: rest.join(' ') });
  return { out: r.out, code: r.code, dt: r.dt };
};

// =====================================================================================  rsync, update-initramfs
function fmtN(n) { return Math.round(n).toLocaleString('en-US'); }
B.rsync = (S, a) => {
  const o = opts(a, ['exclude', 'info', 'e']);
  if (o._.length < 2) return E('rsync  version 3.4.1  protocol version 32\nUsage: rsync [OPTION]... SRC [SRC]... DEST\nrsync error: syntax or usage error (code 1) at main.c(1820) [client=3.4.1]', 1);
  const dstRaw = o._.pop(), dst = FS.norm(dstRaw, S.cwd), files = [], L = S.L; let bytes = 0;
  for (const srcRaw of o._) {
    const src = FS.norm(srcRaw, S.cwd), contents = /\/$/.test(srcRaw);
    const st = FS.stat(L, S.host, src);
    if (!st) return E(`rsync: [sender] change_dir "${src}" failed: No such file or directory (2)\nrsync error: some files/attrs were not transferred (see previous errors) (code 23) at main.c(1338) [sender=3.4.1]`, 23);
    if (!exists(S, dst)) { if (!exists(S, FS.parentOf(dst))) return E(`rsync: [Receiver] mkdir "${dst}" failed: No such file or directory (2)\nrsync error: error in file IO (code 11) at main.c(791) [Receiver=3.4.1]`, 11); if (!o.n) FS.mkdir(L, S.host, dst, false); files.push('created directory ' + dstRaw.replace(/\/$/, '')); }
    let target = st.d && !contents ? dst + '/' + src.split('/').pop() : dst;
    let tree = FS.tree(L, S.host, src);
    if (o.exclude) { const re = globRe(String(o.exclude).replace(/\/$/, '')); tree = tree.filter(x => !x.r.split('/').some(seg => re.test(seg))); }
    if (!st.d) { target = isDir(S, dst) ? dst + '/' + src.split('/').pop() : dst; tree = [{ r: '', n: tree[0].n }]; }
    if (!o.n) {
      for (const it of tree) {
        const pth = it.r ? target + '/' + it.r : target;
        if (it.n.d) { const e = FS.mkdir(L, S.host, pth, true); if (e && e !== 'File exists') return E(`rsync: [Receiver] mkdir "${pth}" failed: ${e} (2)`, 11); continue; }
        const cur = FS.stat(L, S.host, pth);
        if (cur && !cur.d && cur.sz === it.n.sz && cur.c === it.n.c) continue;
        const e = FS.write(L, S.host, pth, it.n.c || '', false, { sz: it.n.sz || 0, o: it.n.o });
        if (e) return E(`rsync: [receiver] write failed on "${pth}": ${e} (28)\nrsync error: error in file IO (code 11) at receiver.c(380) [receiver=3.4.1]`, 11);
        bytes += it.n.sz || 0;
      }
      if (o.delete) { const want = new Set(tree.map(x => x.r)); const have = FS.tree(L, S.host, target) || []; have.filter(x => x.r && !want.has(x.r)).sort((x, y) => y.r.length - x.r.length).forEach(x => { FS.rm(L, S.host, target + '/' + x.r, true); files.push('deleting ' + x.r + (x.n.d ? '/' : '')); }); }
    } else bytes = tree.reduce((x, it) => x + (it.n.sz || 0), 0);
    tree.forEach(x => files.push((st.d && !contents ? src.split('/').pop() + '/' : '') + (x.r ? x.r + (x.n.d ? '/' : '') : (st.d ? (contents ? './' : '') : src.split('/').pop()))));
  }
  const m = FS.mountAt(L, S.host, dst), speed = m && m.kind === 'nfs' ? 112 * MiB : m && m.kind === 'zfs' ? 410 * MiB : 240 * MiB;
  const secs = bytes / speed;
  ev(S, { t: 'rsync', src: o._.map(x => FS.norm(x, S.cwd)), dst, bytes, dry: !!o.n });
  const out = [];
  if (o.v) out.push('sending incremental file list', ...files.filter((x, i, l) => x && l.indexOf(x) === i).slice(0, 40));
  if (o.info && /progress2/.test(o.info)) out.push(`${fmtN(bytes).padStart(16)} 100%  ${(speed / MiB).toFixed(2)}MB/s    ${Math.floor(secs / 3600)}:${p2(Math.floor(secs % 3600 / 60))}:${p2(Math.floor(secs % 60))} (xfr#${files.length}, to-chk=0/${files.length})`);
  if (o.v || o.stats) out.push('', `sent ${fmtN(bytes + files.length * 120)} bytes  received ${fmtN(files.length * 38)} bytes  ${fmtN(speed)}.00 bytes/sec`, `total size is ${fmtN(bytes)}  speedup is 1.00${o.n ? ' (DRY RUN)' : ''}`);
  return R(out.join('\n'), 0, { dt: o.n ? 1 : secs });
};
B['update-initramfs'] = (S, a) => {
  if (!a.includes('-u') && !a.includes('-c')) return E('Usage: update-initramfs {-c|-d|-u} [-k version] [-v] [-b directory]', 1);
  H(S).initramfs = S.L.clock; ev(S, { t: 'initramfs' });
  return R('update-initramfs: Generating /boot/initrd.img-6.12.57+deb13-amd64', 0, { dt: 14 });
};

// =====================================================================================  fio : mesures d'IOPS et de latence
function fioTarget(S, o) {
  if (o.filename) {
    const p = FS.norm(o.filename, S.cwd);
    if (p.startsWith('/dev/')) { const d = dev(S, p); return d ? { d, raw: true, path: p } : { err: `fio: pid=0, err=2/file:filesetup.c:805, func=open(${p}), error=No such file or directory` }; }
    if (!exists(S, FS.parentOf(p))) return { err: `fio: pid=0, err=2/file:filesetup.c:174, func=open(${p}), error=No such file or directory` };
    const m = FS.mountAt(S.L, S.host, p);
    return { d: ST.blockDevs(S.L, S.host).find(x => x.key === m.key) || { type: 'disk', name: 'sda' }, path: p, mount: m };
  }
  if (o.directory) { const p = FS.norm(o.directory, S.cwd); if (!isDir(S, p)) return { err: `fio: ${p} is not a directory\nfio: failed parsing directory=${o.directory}` }; const m = FS.mountAt(S.L, S.host, p); return { d: ST.blockDevs(S.L, S.host).find(x => x.key === m.key) || { type: 'disk', name: 'sda' }, path: p + '/' + (o.name || 'fio') + '.0.0', mount: m }; }
  return { err: 'fio: no filename or directory given\nfio: job init failed' };
}
function bsParse(s) { const p = parseSize(String(s || '4k')); return p ? p.bytes : 4096; }
function fbw(b) { const u = [['GiB', GiB], ['MiB', MiB], ['KiB', KiB]].find(x => b >= x[1]) || ['B', 1]; return (b / u[1]).toFixed(b / u[1] >= 100 ? 0 : 1).replace(/\.0$/, '') + u[0]; }
function fbwd(b) { const u = [['GB', 1e9], ['MB', 1e6], ['kB', 1e3]].find(x => b >= x[1]) || ['B', 1]; return (b / u[1]).toFixed(b / u[1] >= 100 ? 0 : 1).replace(/\.0$/, '') + u[0]; }
// percentiles de fio : 17 seuils, valeurs entières entre crochets, quatre par ligne (comme fio 3.x)
const PCT = [[1, 0.34], [5, 0.42], [10, 0.5], [20, 0.62], [30, 0.72], [40, 0.8], [50, 0.88], [60, 0.96], [70, 1.06], [80, 1.2], [90, 1.45], [95, 1.7], [99, 2.25], [99.5, 2.45], [99.9, 2.75], [99.95, 2.85], [99.99, 3.0]];
function pctLines(lat, unit) {
  const v = f => Math.round(unit === 'msec' ? lat * f : lat * f * 1000);
  const cells = PCT.map(([p, f]) => `${p.toFixed(2).padStart(5)}th=[${String(v(f)).padStart(5)}]`), out = [];
  for (let i = 0; i < cells.length; i += 4) out.push('     | ' + cells.slice(i, i + 4).join(', ') + (i + 4 < cells.length ? ',' : ''));
  return out;
}
B.fio = (S, a) => {
  const o = opts(a, []);
  if (o.version) return R('fio-3.39');
  const rw = o.rw || o.readwrite || 'read';
  if (!/^(read|write|randread|randwrite|rw|randrw|readwrite)$/.test(rw)) return E(`fio: failed parsing rw=${rw}`, 1);
  const T = fioTarget(S, o); if (T.err) return E(T.err, 1);
  const bs = bsParse(o.bs), qd = +(o.iodepth || 1), nj = +(o.numjobs || 1), rt = +(String(o.runtime || '60').replace(/s$/, '')), size = (parseSize(String(o.size || '1g')) || { bytes: GiB }).bytes;
  const mix = o.rwmixread != null ? +o.rwmixread : 50;
  const r = ST.perf.fio(S.L, S.host, T.d, { rw, bs, iodepth: qd, numjobs: nj, rwmixread: mix });
  const name = o.name || 'job1', eng = o.ioengine || 'psync', dur = rt * 1000 + 1, rp = r.rp;
  const dir = [];
  if (rp > 0) dir.push(['read', 'READ', Math.max(1, Math.round(r.iops * rp))]);
  if (rp < 1) dir.push(['write', 'WRITE', Math.max(1, Math.round(r.iops * (1 - rp)))]);
  const lat = r.lat, latU = lat >= 10 ? 'msec' : 'usec', lv = v => latU === 'msec' ? v.toFixed(2) : (v * 1000).toFixed(2);
  const out = [`${name}: (g=0): rw=${rw}, bs=(R) ${bs}B-${bs}B, (W) ${bs}B-${bs}B, (T) ${bs}B-${bs}B, ioengine=${eng}, iodepth=${qd}`];
  if (nj > 1) out.push('...');
  out.push('fio-3.39', `Starting ${nj} process${nj > 1 ? 'es' : ''}`);
  if (T.path && !T.raw) out.push(`${name}: Laying out IO file (1 file / ${Math.round(size / MiB)}MiB)`);
  out.push(`${name}: (groupid=0, jobs=${nj}): err= 0: pid=${4100 + (S.L.clock % 800)}: ${ctime(S.L.clock + rt)}`);
  for (const [lo, , iops] of dir) {
    const bw = iops * bs;
    out.push(`  ${lo}: IOPS=${iops >= 10000 ? (iops / 1000).toFixed(1) + 'k' : iops}, BW=${fbw(bw)}/s (${fbwd(bw)}/s)(${fbw(bw * rt)}/${dur}msec)`);
    out.push(`    slat (usec): min=2, max=${Math.round(80 + lat * 3)}, avg=${(4 + lat / 50).toFixed(2)}, stdev=${(2 + lat / 90).toFixed(2)}`);
    out.push(`    clat (${latU}): min=${latU === 'msec' ? Math.max(1, Math.round(lat / 9)) : Math.round(lat * 300)}, max=${latU === 'msec' ? Math.round(lat * 3.1) : Math.round(lat * 4200)}, avg=${lv(lat)}, stdev=${lv(lat * 0.36)}`);
    out.push(`     lat (${latU}): min=${latU === 'msec' ? Math.max(1, Math.round(lat / 9)) : Math.round(lat * 310)}, max=${latU === 'msec' ? Math.round(lat * 3.1) : Math.round(lat * 4210)}, avg=${lv(lat * 1.004)}, stdev=${lv(lat * 0.36)}`);
    out.push(`    clat percentiles (${latU}):`, ...pctLines(lat, latU));
    const p5 = v => String(Math.round(v)).padStart(5);
    out.push(`   bw (  KiB/s): min=${p5(bw / 1024 * 0.4)}, max=${p5(bw / 1024 * 1.9)}, per=100.00%, avg=${(bw / 1024).toFixed(2)}, stdev=${(bw / 1024 * 0.08).toFixed(2)}, samples=${rt * 2 * nj}`);
    out.push(`   iops        : min=${p5(iops * 0.4)}, max=${p5(iops * 1.9)}, avg=${iops.toFixed(2)}, stdev=${(iops * 0.08).toFixed(2)}, samples=${rt * 2 * nj}`);
  }
  const rd = dir.find(x => x[0] === 'read'), wr = dir.find(x => x[0] === 'write');
  out.push(`  cpu          : usr=${(r.iops / 90000).toFixed(2)}%, sys=${(r.iops / 30000 + 0.1).toFixed(2)}%, ctx=${Math.round(r.iops * rt) + 1021}, majf=0, minf=${41 + nj * 11}`);
  out.push(`  IO depths    : 1=${qd === 1 ? '100.0' : '0.1'}%, 2=0.1%, 4=0.1%, 8=0.1%, 16=0.1%, 32=${qd >= 32 && qd < 64 ? '99.6' : '0.0'}%, >=64=${qd >= 64 ? '99.8' : '0.0'}%`);
  out.push(`     issued rwts: total=${rd ? rd[2] * rt : 0},${wr ? wr[2] * rt : 0},0,0 short=0,0,0,0 dropped=0,0,0,0`);
  out.push(`     latency   : target=0, window=0, percentile=100.00%, depth=${qd}`, '', 'Run status group 0 (all jobs):');
  for (const [, up, iops] of dir) { const bw = iops * bs; out.push(`${up.padStart(7)}: bw=${fbw(bw)}/s (${fbwd(bw)}/s), ${fbw(bw)}/s-${fbw(bw)}/s (${fbwd(bw)}/s-${fbwd(bw)}/s), io=${fbw(bw * rt)} (${fbwd(bw * rt)}), run=${dur}-${dur}msec`); }
  const dn = T.d && (T.d.type === 'lvm' || T.d.type === 'mpath') ? ST.fsys.dmName(H(S), T.d) : T.d ? T.d.name : 'sda';
  out.push('', 'Disk stats (read/write):', `  ${dn}: ios=${rd ? rd[2] * rt : 0}/${wr ? wr[2] * rt : 0}, sectors=${rd ? rd[2] * rt * bs / 512 : 0}/${wr ? wr[2] * rt * bs / 512 : 0}, merge=0/0, ticks=0/0, in_queue=0, util=${r.P.flash ? '61.20' : '99.40'}%`);
  if (T.path && !T.raw) FS.write(S.L, S.host, T.path, '', false, { sz: size });
  if (T.raw && rp < 1 && sigOf(S, T.d)) { ST.setSig(S.L, T.d.key, null); ST.kmsg(S.L, S.host, `Buffer I/O error on dev ${T.d.name}: existing signature overwritten by raw writes`); }
  ev(S, { t: 'fio', rw, bs, qd: qd * nj, iops: r.iops, lat: r.lat, raw: !!T.raw, path: T.path, dev: T.d ? T.d.name : '', key: T.d ? T.d.key : '', flash: !!r.P.flash, pen: r.P.pen || 0 });
  return R(out.join('\n'), 0, { dt: rt });
};

// =====================================================================================  mdadm (RAID logiciel)
const MD = ST.md;
function mdByPath(S, p) { const m = String(p || '').match(/^\/dev\/(md\d+)$/) || String(p || '').match(/^(md\d+)$/); if (m) return H(S).md[m[1]] || null; const n = String(p || '').match(/^\/dev\/md\/(.+)$/); if (n) return Object.values(H(S).md).find(x => x.hname.split(':')[1] === n[1]) || null; return null; }
function memberOf(md, p) { const n = String(p).replace(/^\/dev\//, ''); return md.members.find(x => x.dev === n && x.st !== 'removed') || null; }
function mdCreateCmd(S, a) {
  const o = opts(a, ['level', 'l', 'raid-devices', 'n', 'spare-devices', 'x', 'chunk', 'c', 'bitmap', 'metadata', 'e', 'name', 'N', 'homehost']);
  const target = o._.shift(); const h = H(S);
  if (!target || !/^\/dev\/md(\d+|\/.+)$/.test(target)) return E(`mdadm: ${target || 'an md device'} is an invalid name for an md device.  Try /dev/md/${(target || 'x').split('/').pop()}`, 1);
  const name = /^\/dev\/md\d+$/.test(target) ? target.slice(5) : 'md127';
  if (h.md[name] && h.md[name].state !== 'stopped') return E(`mdadm: ${target} is already in use.`, 1);
  const lvRaw = String(o.level || o.l || ''); const level = +lvRaw.replace(/^raid/, '').replace(/^mirror$/, '1').replace(/^stripe$/, '0');
  if (!lvRaw) return E('mdadm: a RAID level is needed to create an array.', 2);
  if (![0, 1, 4, 5, 6, 10].includes(level) || !/^(raid)?\d+$|^mirror$|^stripe$/.test(lvRaw)) return E(`mdadm: invalid raid level: ${lvRaw}`, 2);
  const n = +(o['raid-devices'] || o.n || 0), x = +(o['spare-devices'] || o.x || 0);
  if (!n) return E('mdadm: no raid-devices specified.', 2);
  const min = { 0: 1, 1: 2, 4: 3, 5: 3, 6: 4, 10: 2 }[level];
  if (n < min) return E(`mdadm: at least ${min} raid-devices needed for level ${level}`, 2);
  const devs = o._;
  if (devs.length > n + x) return E(`mdadm: You have listed more devices (${devs.length}) than are in the array(${n + x})!`, 2);
  if (devs.length < n + x) return E('mdadm: You haven\'t given enough devices (real or missing) to create this array', 2);
  const warn = [], names = [];
  for (const p of devs) {
    const d = dev(S, p);
    if (!d) return E(`mdadm: cannot open ${p}: No such file or directory`, 1);
    if (ST.holders(S.L, S.host, d) || mountsOf(S, d).length) return E(`mdadm: cannot open ${p}: Device or resource busy`, 1);
    const sg = S.L.blk[d.key] && S.L.blk[d.key].sigs || [], s0 = sg[0];
    if (s0 && (s0.t === 'PMBR' || s0.t === 'gpt')) warn.push(`mdadm: partition table exists on ${p} but will be lost or\n       meaningless after creating array`);
    else if (s0 && s0.t === 'linux_raid_member') warn.push(`mdadm: ${p} appears to be part of a raid array:\n       level=raid5 devices=4 ctime=Tue Mar 12 10:41:07 2019`);
    else if (s0) warn.push(`mdadm: ${p} appears to contain ${s0.t === 'xfs' ? 'an xfs' : s0.t === 'LVM2_member' ? 'an LVM2_member' : 'an ext2fs'} file system\n       size=${Math.floor(d.size / 1024)}K  mtime=${ctime(S.L.clock - 86400 * 90)}`);
    names.push(d.name);
  }
  const head = [];
  if (level === 1) head.push('mdadm: Note: this array has metadata at the start and\n    may not be suitable as a boot device.  If you plan to\n    store \'/boot\' on this device please ensure that\n    your boot-loader understands md/v1.x metadata, or use\n    --metadata=0.90');
  if (level === 5 || level === 6) head.push('mdadm: layout defaults to left-symmetric');
  if ([0, 4, 5, 6, 10].includes(level) && !(o.chunk || o.c)) head.push('mdadm: chunk size defaults to 512K');
  const chunk = parseInt(o.chunk || o.c || 512, 10);
  const doIt = () => {
    const md = MD.create(S.L, S.host, { name, level, n, devs: names.slice(0, n), spares: names.slice(n), chunk, bitmap: o.bitmap === 'internal' });
    if (name === 'md127' && !/^\/dev\/md\d+$/.test(target)) md.hname = S.host + ':' + target.split('/').pop();
    ev(S, { t: 'md-create', md: name, level, n, bitmap: md.bitmap });
    return R('mdadm: Defaulting to version 1.2 metadata\nmdadm: array ' + target + ' started.', 0, { dt: 3 });
  };
  if (warn.length && !(o.run || o.R)) return R(head.concat(warn).join('\n'), 0, { ask: 'Continue creating array? ', pending: ans => /^y(es)?$/i.test(ans) ? doIt() : E('mdadm: create aborted.', 1) });
  const r = doIt(); r.out = head.concat(warn, [r.out]).filter(Boolean).join('\n'); return r;
}
function mdManage(S, md, toks) {
  const out = [], L = S.L, h = H(S); let op = null;
  for (const t of toks) {
    if (/^(--fail|-f|--set-faulty)$/.test(t)) { op = 'fail'; continue; }
    if (/^(--remove|-r)$/.test(t)) { op = 'remove'; continue; }
    if (/^(--add|-a|--re-add)$/.test(t)) { op = 'add'; continue; }
    if (t === '--manage') continue;
    if (!op) return E(`mdadm: ${t} does not appear to be an md device`, 1);
    if (op === 'fail') {
      const x = memberOf(md, t);
      if (!x) { out.push(`mdadm: set device faulty failed for ${t}:  No such device`); continue; }
      if (x.st !== 'faulty') MD.fail(L, S.host, md, x, false);
      out.push(`mdadm: set ${t} faulty in /dev/${md.name}`);
    } else if (op === 'remove') {
      const list = t === 'failed' || t === 'detached' ? md.members.filter(x => x.st === 'faulty' && (t === 'failed' || !(h.disks[x.dev] && h.disks[x.dev].present))) : [memberOf(md, t)];
      if (!list.length || !list[0]) { if (/^\/dev\//.test(t) && !dev(S, t)) out.push(`mdadm: stat failed for ${t}: No such file or directory`); else out.push(`mdadm: hot remove failed for ${t}: No such device or address`); continue; }
      for (const x of list) {
        if (x.st === 'active' || x.st === 'rebuild') { out.push(`mdadm: hot remove failed for /dev/${x.dev}: Device or resource busy`); continue; }
        x.st = 'removed'; md.events++; md.updated = L.clock;
        out.push(`mdadm: hot removed /dev/${x.dev} from /dev/${md.name}`);
        ev(S, { t: 'md-remove', md: md.name, dev: x.dev });
      }
    } else if (op === 'add') {
      const d = dev(S, t);
      if (!d) { out.push(`mdadm: cannot find ${t}: No such file or directory`); continue; }
      if ((memberOf(md, t) && memberOf(md, t).st !== 'faulty') || ST.holders(S.L, S.host, d)) { out.push(`mdadm: Cannot open ${t}: Device or resource busy`); continue; }
      if (d.size < MD.per(L, S.host, md)) { out.push(`mdadm: ${t} not large enough to join array`); continue; }
      MD.add(L, S.host, md, d.name);
      out.push(`mdadm: added ${t}`);
      ev(S, { t: 'md-add', md: md.name, dev: d.name });
    }
  }
  return R(out.join('\n'), out.some(l => /failed|Cannot|cannot|not large/.test(l)) ? 1 : 0);
}
B.mdadm = (S, a) => {
  const L = S.L, h = H(S);
  if (!a.length) return E('Usage: mdadm --help\n  for help', 2);
  if (a.includes('--create') || a.includes('-C')) return mdCreateCmd(S, a.filter(x => !['--create', '-C', '--verbose', '-v'].includes(x)));
  if (a.includes('--detail') || a.includes('-D')) {
    if (a.includes('--scan') || a.includes('-s')) { ev(S, { t: 'md-scan' }); return R(Object.values(h.md).filter(m => m.state !== 'stopped').map(MD.scanLine).join('\n')); }
    const out = [];
    for (const p of a.filter(x => !x.startsWith('-'))) { const md = mdByPath(S, p); if (!md || md.state === 'stopped') return E(`mdadm: cannot open ${p}: No such file or directory`, 1); out.push(MD.detail(L, S.host, md)); ev(S, { t: 'md-detail', md: md.name }); }
    return R(out.join('\n\n'));
  }
  if (a.includes('--examine') || a.includes('-E')) {
    if (a.includes('--scan') || a.includes('-s')) return R(Object.values(h.md).map(MD.scanLine).join('\n'));
    const out = [];
    for (const p of a.filter(x => !x.startsWith('-'))) {
      const d = dev(S, p); if (!d) return E(`mdadm: cannot open ${p}: No such file or directory`, 1);
      const s = sigOf(S, d);
      if (!s || s.t !== 'linux_raid_member') { out.push(`mdadm: No md superblock detected on ${p}.`); continue; }
      const md = Object.values(h.md).find(m => m.members.some(x => x.dev === d.name && x.st !== 'removed'));
      const mem = md && md.members.find(x => x.dev === d.name);
      out.push(`${p}:\n          Magic : a92b4efc\n        Version : 1.2\n    Feature Map : ${md && md.bitmap ? '0x1' : '0x0'}\n     Array UUID : ${md ? md.uuid : s.uuid.replace(/-/g, '').replace(/^(.{8})(.{8})(.{8})(.{8})$/, '$1:$2:$3:$4')}\n           Name : ${s.label}${md ? '  (local to host ' + S.host + ')' : ''}\n  Creation Time : ${md ? ctime(md.created) : 'Tue Mar 12 10:41:07 2019'}\n     Raid Level : raid${md ? md.level : 5}\n   Raid Devices : ${md ? md.n : 4}\n\n    Device UUID : ${s.sub || ''}\n         Events : ${md ? md.events : 18214}\n\n   Device Role : ${md ? (mem.slot >= 0 ? 'Active device ' + mem.slot : 'spare') : 'Active device 3'}\n   Array State : ${md ? Array.from({ length: md.n }, (_, i) => md.members.some(y => y.slot === i && y.st === 'active') ? 'A' : '.').join('') : 'AAAA'} ('A' == active, '.' == missing, 'R' == replacing)`);
    }
    return R(out.join('\n'));
  }
  if (a.includes('--stop') || a.includes('-S')) {
    const out = [];
    for (const p of a.filter(x => !x.startsWith('-'))) {
      const md = mdByPath(S, p); if (!md || md.state === 'stopped') return E(`mdadm: error opening ${p}: No such file or directory`, 1);
      const d = dev(S, '/dev/' + md.name);
      if (d && (ST.holders(L, S.host, d) || mountsOf(S, d).length)) return E(`mdadm: Cannot get exclusive access to /dev/${md.name}:Perhaps a running process, mounted filesystem or active volume group?`, 1);
      md.state = 'stopped'; out.push(`mdadm: stopped /dev/${md.name}`);
    }
    return R(out.join('\n'));
  }
  if (a.includes('--assemble') || a.includes('-A')) { const out = []; Object.values(h.md).filter(m => m.state === 'stopped').forEach(m => { m.state = 'active'; out.push(`mdadm: /dev/md/${m.hname.split(':')[1]} has been started with ${MD.active(m)} drives.`); }); return R(out.join('\n'), out.length ? 0 : 1); }
  if (a.includes('--zero-superblock')) {
    for (const p of a.filter(x => !x.startsWith('-'))) { const d = dev(S, p); if (!d || ST.holders(L, S.host, d)) return E(`mdadm: Couldn't open ${p} for write - not zeroing`, 1); const s = sigOf(S, d); if (!s || s.t !== 'linux_raid_member') return E(`mdadm: Unrecognised md component device - ${p}`, 1); ST.setSig(L, d.key, null); }
    return R('');
  }
  if (a.includes('--monitor') || a.includes('--grow') || a.includes('-G')) return E('mdadm: ce mode n\'est pas disponible dans ce terminal (la surveillance tourne déjà : systemctl status mdmonitor).', 1);
  const md = mdByPath(S, a[0]);
  if (!md) return E(`mdadm: ${a[0]} does not appear to be an md device`, 1);
  if (a.length === 1) return R(`/dev/${md.name}: ${lvmSzL(MD.size(L, S.host, md))} raid${md.level} ${md.n} devices, ${md.members.filter(x => x.st === 'spare').length} spare. Use mdadm --detail for more detail.`);
  return mdManage(S, md, a.slice(1));
};

// =====================================================================================  LVM
const LV = ST.lvm, EXT = LV.EXT;
function unitOf(b) { const u = ['', 'k', 'm', 'g', 't', 'p']; let v = b, i = 0; while (v >= 1024 && i < 5) { v /= 1024; i++; } return [v, u[i]]; }
function lvmSz(b) { if (!b) return '0 '; const [v, u] = unitOf(b); const r = Math.round(v * 100) / 100; return (r > v + 1e-9 ? '<' : '') + r.toFixed(2) + u; }
function lvmSzL(b) { const [v, u] = unitOf(b); const r = Math.round(v * 100) / 100; return (r > v + 1e-9 ? '<' : '') + r.toFixed(2) + ' ' + u.toUpperCase() + 'iB'; }
const indent = t => t.split('\n').map(l => '  ' + l).join('\n');
// rapports lvm2 : en-têtes toujours alignés à gauche, valeurs numériques à droite, Data%/Meta% sur 6 colonnes au moins
function lvmTable(rows, right) {
  const w = []; rows.forEach(r => r.forEach((c, i) => { w[i] = Math.max(w[i] || 0, String(c).length, /^(Data%|Meta%)$/.test(rows[0][i]) ? 6 : 0); }));
  return rows.map((r, k) => r.map((c, i) => { const v = String(c); return k && right.includes(i) ? v.padStart(w[i]) : v.padEnd(w[i]); }).join(' ').replace(/\s+$/, '')).map(l => '  ' + l).join('\n');
}
function lvRef(S, ref) { // « vg/lv », « /dev/vg/lv », « /dev/mapper/vg-lv »
  const h = H(S); const m = String(ref || '').match(/^(?:\/dev\/)?([\w.+-]+)\/([\w.+-]+)$/);
  if (!m) { const mm = String(ref || '').match(/^\/dev\/mapper\/(.+)$/); if (mm) { for (const vg of Object.values(h.vg)) for (const lv of Object.values(vg.lvs)) if (`${vg.name}-${lv.name}` === mm[1]) return { vg, lv }; } return { err: `  "${ref}": Invalid path for Logical Volume.` }; }
  const vg = h.vg[m[1]]; if (!vg) return { err: `  Volume group "${m[1]}" not found\n  Cannot process volume group ${m[1]}` };
  const lv = vg.lvs[m[2]]; if (!lv) return { err: `  Failed to find logical volume "${m[1]}/${m[2]}"`, vg };
  return { vg, lv };
}
function sizeArg(o, vg, S, cur) { // -L / -l → octets
  const Lz = o.L != null ? o.L : o.size, l = o.l != null ? o.l : o.extents;
  if (Lz != null && Lz !== true) {
    const s = parseSize(String(Lz), MiB); if (!s) return { err: `  Invalid argument for --size: ${Lz}\n  Error during parsing of command line.` };
    let b = s.bytes; if (s.sign === '+') b = cur + b; else if (s.sign === '-') b = cur - b;
    const r = Math.ceil(b / EXT) * EXT; return { bytes: r, rounded: r !== b };
  }
  if (l != null && l !== true) {
    const m = String(l).match(/^([+-]?)(\d+(?:\.\d+)?)(%(FREE|VG|ORIGIN|PVS))?$/i); if (!m) return { err: `  Invalid argument for --extents: ${l}\n  Error during parsing of command line.` };
    let b;
    if (m[3]) { const base = /FREE/i.test(m[4]) ? LV.vgFree(S.L, S.host, vg) : LV.vgSize(S.L, S.host, vg); b = Math.floor(base * +m[2] / 100 / EXT) * EXT; }
    else b = +m[2] * EXT;
    if (m[1] === '+') b = cur + b; else if (m[1] === '-') b = cur - b;
    return { bytes: b };
  }
  return { err: '  Please specify either size or extents.' };
}
function pvCreate1(S, p, force) {
  const h = H(S), d = dev(S, p);
  if (!d) return { err: `  Cannot use ${p}: device not found` };
  const s = sigOf(S, d);
  if (h.pv[d.path]) return h.pv[d.path].vg ? { err: `  Can't initialize physical volume "${d.path}" of volume group "${h.pv[d.path].vg}" without -ff\n  ${d.path}: physical volume not initialized.` } : { out: `  Physical volume "${d.path}" successfully created.` };
  if (mountsOf(S, d).length) return { err: `  Can't open ${d.path} exclusively.  Mounted filesystem?\n  Cannot use ${p}: device is mounted` };
  const hold = ST.holders(S.L, S.host, d); if (hold) return { err: `  Cannot use ${p}: device is ${hold.startsWith('md') ? 'an md component' : 'in use'}` };
  if (d.type === 'disk' && Object.values(h.parts).some(x => x.parent === d.name)) return { err: `  Cannot use ${p}: device is partitioned` };
  const mk = () => { h.pv[d.path] = { vg: null, size: LV.pvSize(d.size), uuid: U.lvmUuid(S.host + d.path + S.L.clock) }; ST.setSig(S.L, d.key, { t: 'LVM2_member', uuid: h.pv[d.path].uuid }); };
  if (s && !force) return { ask: `WARNING: ${s.t} signature detected on ${d.path} at offset ${sigOff(s)}. Wipe it? [y/n]: `, d, s, mk };
  mk(); return { out: (s ? `  Wiping ${s.t} signature on ${d.path}.\n` : '') + `  Physical volume "${d.path}" successfully created.` };
}
B.pvcreate = (S, a) => {
  const o = opts(a, []); if (!o._.length) return E('  No devices to process. Use --help for usage.', 3);
  const out = [];
  for (let i = 0; i < o._.length; i++) {
    const r = pvCreate1(S, o._[i], o.y || o.f || o.yes);
    if (r.err) return E(out.concat([r.err]).join('\n'), 5);
    if (r.ask) { const rest = o._.slice(i + 1); return R(out.join('\n'), 0, { ask: r.ask, pending: ans => { if (!/^y/i.test(ans)) return E(`  ${r.d.path}: physical volume not initialized.`, 5); r.mk(); const nx = rest.length ? B.pvcreate(S, rest.concat(['-y'])) : R(''); return R([`  Wiping ${r.s.t} signature on ${r.d.path}.`, `  Physical volume "${r.d.path}" successfully created.`, nx.out].filter(Boolean).join('\n')); } }); }
    out.push(r.out);
  }
  ev(S, { t: 'pvcreate', devs: o._ });
  return R(out.join('\n'));
};
B.vgcreate = (S, a) => {
  const o = opts(a, ['s']), h = H(S), name = o._.shift();
  if (!name || !o._.length) return E('  Please provide volume group name and physical volumes', 3);
  if (h.vg[name]) return E(`  A volume group called ${name} already exists.`, 5);
  const out = [], pvs = [];
  for (const p of o._) {
    const d = dev(S, p); if (!d) return E(`  No device found for ${p}.`, 5);
    if (h.pv[d.path] && h.pv[d.path].vg) return E(`  Physical volume '${d.path}' is already in volume group '${h.pv[d.path].vg}'\n  Unable to add physical volume '${d.path}' to volume group '${name}'\n  ${d.path}: physical volume not initialized.`, 5);
    if (!h.pv[d.path]) { const r = pvCreate1(S, p, true); if (r.err) return E(r.err, 5); out.push(r.out); }
    pvs.push(d.path);
  }
  h.vg[name] = { name, uuid: U.lvmUuid(S.host + name + S.L.clock), pvs, lvs: {} };
  pvs.forEach(p => { h.pv[p].vg = name; });
  out.push(`  Volume group "${name}" successfully created`);
  ev(S, { t: 'vgcreate', vg: name, pvs });
  return R(out.join('\n'));
};
B.vgextend = (S, a) => {
  const o = opts(a, []), h = H(S), name = o._.shift(), vg = h.vg[name];
  if (!vg) return E(`  Volume group "${name}" not found\n  Cannot process volume group ${name}`, 5);
  const out = [];
  for (const p of o._) { const d = dev(S, p); if (!d) return E(`  No device found for ${p}.`, 5); if (h.pv[d.path] && h.pv[d.path].vg) return E(`  Physical volume '${d.path}' is already in volume group '${h.pv[d.path].vg}'`, 5); if (!h.pv[d.path]) { const r = pvCreate1(S, p, true); if (r.err) return E(r.err, 5); out.push(r.out); } h.pv[d.path].vg = name; vg.pvs.push(d.path); }
  out.push(`  Volume group "${name}" successfully extended`);
  return R(out.join('\n'));
};
B.pvs = (S) => {
  const h = H(S), rows = [['PV', 'VG', 'Fmt', 'Attr', 'PSize', 'PFree']];
  for (const [p, x] of Object.entries(h.pv).sort((x, y) => x[0].localeCompare(y[0]))) { const vg = x.vg && h.vg[x.vg]; const used = vg ? Math.min(x.size, LV.vgUsed(vg) * x.size / LV.vgSize(S.L, S.host, vg)) : 0; rows.push([p, x.vg || '', 'lvm2', x.vg ? 'a--' : '---', lvmSz(x.size), lvmSz(x.size - used)]); }
  ev(S, { t: 'pvs' });
  return R(lvmTable(rows, [4, 5]));
};
B.vgs = (S, a) => {
  const h = H(S), sel = a.filter(x => !x.startsWith('-')), rows = [['VG', '#PV', '#LV', '#SN', 'Attr', 'VSize', 'VFree']];
  for (const vg of Object.values(h.vg).sort((x, y) => x.name.localeCompare(y.name))) { if (sel.length && !sel.includes(vg.name)) continue; const lvs = Object.values(vg.lvs); rows.push([vg.name, String(vg.pvs.length), String(lvs.length), String(lvs.filter(l => l.snap).length), 'wz--n-', lvmSz(LV.vgSize(S.L, S.host, vg)), lvmSz(LV.vgFree(S.L, S.host, vg))]); }
  if (sel.length && rows.length === 1) return E(`  Volume group "${sel[0]}" not found\n  Cannot process volume group ${sel[0]}`, 5);
  ev(S, { t: 'vgs' });
  return R(lvmTable(rows, [1, 2, 3, 5, 6]));
};
B.lvs = (S, a) => {
  const o = opts(a, ['o', 'O']), h = H(S), sel = o._, extra = String(o.o || '').replace(/^\+/, '').split(',').filter(Boolean);
  const rows = [['LV', 'VG', 'Attr', 'LSize', 'Pool', 'Origin', 'Data%', 'Meta%', 'Move', 'Log', 'Cpy%Sync', 'Convert'].concat(extra.map(x => x === 'devices' ? 'Devices' : x))];
  for (const vg of Object.values(h.vg).sort((x, y) => x.name.localeCompare(y.name))) for (const lv of Object.values(vg.lvs).sort((x, y) => x.name.localeCompare(y.name))) {
    if (sel.length && !sel.some(s => s === vg.name || s === vg.name + '/' + lv.name)) continue;
    const data = lv.snap ? (lv.snap.valid ? (lv.snap.used / lv.snap.cow * 100) : 100).toFixed(2) : '';
    rows.push([lv.snap && lv.snap.merge ? `[${lv.name}]` : lv.name, vg.name, LV.attr(S.L, S.host, vg, lv), lvmSz(lv.snap ? lv.snap.cow : lv.size), '', lv.snap ? lv.snap.origin : '', data, '', '', '', '', ''].concat(extra.map(x => x === 'devices' ? vg.pvs[0] + '(0)' : '')));
  }
  ev(S, { t: 'lvs' });
  return R(lvmTable(rows, [3, 6, 7]));
};
B.vgdisplay = (S, a) => {
  const h = H(S), sel = a.filter(x => !x.startsWith('-'));
  return R(Object.values(h.vg).filter(v => !sel.length || sel.includes(v.name)).map(vg => {
    const sz = LV.vgSize(S.L, S.host, vg), used = LV.vgUsed(vg), lvs = Object.values(vg.lvs);
    return ['  --- Volume group ---', `  VG Name               ${vg.name}`, '  System ID             ', '  Format                lvm2', `  Metadata Areas        ${vg.pvs.length}`, `  Metadata Sequence No  ${3 + lvs.length * 2}`, '  VG Access             read/write', '  VG Status             resizable', '  MAX LV                0', `  Cur LV                ${lvs.length}`, `  Open LV               ${lvs.filter(l => LV.open(S.L, S.host, vg, l)).length}`, '  Max PV                0', `  Cur PV                ${vg.pvs.length}`, `  Act PV                ${vg.pvs.length}`, `  VG Size               ${lvmSzL(sz)}`, '  PE Size               4.00 MiB', `  Total PE              ${sz / EXT}`, `  Alloc PE / Size       ${used / EXT} / ${lvmSzL(used)}`, `  Free  PE / Size       ${(sz - used) / EXT} / ${lvmSzL(sz - used)}`, `  VG UUID               ${vg.uuid}`, ''].join('\n');
  }).join('\n'));
};
B.lvdisplay = (S, a) => {
  const h = H(S), sel = a.filter(x => !x.startsWith('-')), out = [];
  for (const vg of Object.values(h.vg).sort((x, y) => x.name.localeCompare(y.name))) for (const lv of Object.values(vg.lvs).sort((x, y) => x.name.localeCompare(y.name))) {
    if (sel.length && !sel.some(s => s === vg.name || s === vg.name + '/' + lv.name || s === `/dev/${vg.name}/${lv.name}`)) continue;
    const snaps = Object.values(vg.lvs).filter(x => x.snap && x.snap.origin === lv.name), size = lv.snap ? vg.lvs[lv.snap.origin].size : lv.size;
    out.push('  --- Logical volume ---', `  LV Path                /dev/${vg.name}/${lv.name}`, `  LV Name                ${lv.name}`, `  VG Name                ${vg.name}`, `  LV UUID                ${lv.uuid}`, '  LV Write Access        read/write', `  LV Creation host, time ${S.host}, ${isoT(lv.created || ST.T0)} +0100`);
    if (lv.snap) out.push(`  LV snapshot status     ${lv.snap.valid ? 'active' : 'INACTIVE'} destination for ${lv.snap.origin}`);
    else if (snaps.length) out.push('  LV snapshot status     source of', ...snaps.map(s => `                         ${s.name} [active]`));
    out.push(`  LV Status              ${lv.active ? 'available' : 'NOT available'}`, `  # open                 ${LV.open(S.L, S.host, vg, lv) ? 1 : 0}`, `  LV Size                ${lvmSzL(size)}`, `  Current LE             ${size / EXT}`);
    if (lv.snap) out.push(`  COW-table size         ${lvmSzL(lv.snap.cow)}`, `  COW-table LE           ${lv.snap.cow / EXT}`, `  Allocated to snapshot  ${(lv.snap.valid ? lv.snap.used / lv.snap.cow * 100 : 100).toFixed(2)}%`, '  Snapshot chunk size    4.00 KiB');
    out.push('  Segments               1', '  Allocation             inherit', '  Read ahead sectors     auto', `  Block device           254:${h.dm[vg.name + '/' + lv.name]}`, '');
  }
  return R(out.join('\n'));
};
B.pvdisplay = (S) => R(Object.entries(H(S).pv).map(([p, x]) => ['  --- Physical volume ---', `  PV Name               ${p}`, `  VG Name               ${x.vg || ''}`, `  PV Size               ${lvmSzL(x.size)} / not usable 3.00 MiB`, `  Allocatable           ${x.vg ? 'yes' : 'NO'}`, '  PE Size               4.00 MiB', `  Total PE              ${x.size / EXT}`, `  PV UUID               ${x.uuid}`, ''].join('\n')).join('\n'));
B.lvcreate = (S, a) => {
  const o = opts(a, ['L', 'size', 'l', 'extents', 'n', 'name', 'W', 'Z']);
  const h = H(S), L = S.L, name = o.n || o.name;
  if (o.s || o.snapshot) {
    const ref = typeof o.snapshot === 'string' ? o.snapshot : o._.shift();
    const r = lvRef(S, ref); if (r.err) return E(r.err, 5);
    if (r.lv.snap) return E('  Snapshots of snapshots are not supported.', 5);
    const sz = sizeArg(o, r.vg, S, 0); if (sz.err) return E(sz.err.includes('Please specify') ? '  Please specify either size or extents with snapshots.' : sz.err, 3);
    const nm = name || 'lvol' + Object.keys(r.vg.lvs).length;
    if (r.vg.lvs[nm]) return E(`  Logical Volume "${nm}" already exists in volume group "${r.vg.name}"`, 5);
    const free = LV.vgFree(L, S.host, r.vg);
    if (sz.bytes > free) return E(`  Volume group "${r.vg.name}" has insufficient free space (${free / EXT} extents): ${sz.bytes / EXT} required.`, 5);
    LV.create(L, S.host, r.vg, nm, sz.bytes, r.lv.name);
    ev(S, { t: 'lv-snap', vg: r.vg.name, lv: nm, origin: r.lv.name, cow: sz.bytes });
    return R(`${sz.rounded ? '  Rounding up size to full physical extent ' + lvmSzL(sz.bytes) + '\n' : ''}  Logical volume "${nm}" created.`);
  }
  const vgn = o._.shift(); if (!vgn) return E('  Please specify a volume group name or a path for the LV.', 3);
  const vg = h.vg[vgn.replace(/^\/dev\//, '')]; if (!vg) return E(`  Volume group "${vgn}" not found\n  Cannot process volume group ${vgn}`, 5);
  const sz = sizeArg(o, vg, S, 0); if (sz.err) return E(sz.err, 3);
  const nm = name || 'lvol' + Object.keys(vg.lvs).length;
  if (vg.lvs[nm]) return E(`  Logical Volume "${nm}" already exists in volume group "${vg.name}"`, 5);
  const free = LV.vgFree(L, S.host, vg);
  if (sz.bytes > free) return E(`  Volume group "${vg.name}" has insufficient free space (${free / EXT} extents): ${sz.bytes / EXT} required.`, 5);
  if (sz.bytes <= 0) return E('  Unable to create new logical volume with no extents.', 5);
  LV.create(L, S.host, vg, nm, sz.bytes);
  ev(S, { t: 'lvcreate', vg: vg.name, lv: nm, size: sz.bytes });
  return R(`${sz.rounded ? '  Rounding up size to full physical extent ' + lvmSzL(sz.bytes) + '\n' : ''}  Logical volume "${nm}" created.`);
};
function growFs(S, vg, lv, newSize) { // lvextend -r : agrandit le système de fichiers posé sur le LV
  const d = dev(S, `/dev/${vg.name}/${lv.name}`), fx = fsOf(S, d), m = d && mountsOf(S, d)[0];
  if (!fx) return {};
  const ob = Math.floor(fx.size / 4096), nb = Math.floor(newSize / 4096), p = `/dev/${vg.name}/${lv.name}`;
  if (fx.type === 'xfs') {
    if (!m) return { err: `  File system xfs found on ${vg.name}/${lv.name}.\n  File system mount is needed for extend.\n  File system xfs extend is required but not supported (unmounted).` };
    const geo = xfsGeom(S, m.src, fx); fx.size = newSize;
    ev(S, { t: 'growfs', fs: fx.id, size: newSize });
    return { pre: `  File system xfs found on ${vg.name}/${lv.name} mounted at ${m.dir}.`, mid: `  Extending file system xfs to ${lvmSzL(newSize)} (${newSize} bytes) on ${vg.name}/${lv.name}...\nxfs_growfs ${p}\n${geo}\ndata blocks changed from ${ob} to ${nb}\nxfs_growfs done`, post: `  Extended file system xfs on ${vg.name}/${lv.name}.` };
  }
  fx.size = newSize; ev(S, { t: 'growfs', fs: fx.id, size: newSize });
  return { pre: `  File system ext4 found on ${vg.name}/${lv.name}${m ? ' mounted at ' + m.dir : ''}.`, mid: `  Extending file system ext4 to ${lvmSzL(newSize)} (${newSize} bytes) on ${vg.name}/${lv.name}...\nresize2fs ${p}\nresize2fs 1.47.2 (1-Jan-2025)\n${m ? `Filesystem at ${p} is mounted on ${m.dir}; on-line resizing required\nold_desc_blocks = ${Math.ceil(ob / 2097152) || 1}, new_desc_blocks = ${Math.ceil(nb / 2097152) || 1}\n` : ''}The filesystem on ${p} is now ${nb} (4k) blocks long.\n\nresize2fs done`, post: `  Extended file system ext4 on ${vg.name}/${lv.name}.` };
}
function lvResize(S, a, mode) {
  const o = opts(a, ['L', 'size', 'l', 'extents']);
  if (!o._[0]) return E('  Please specify a logical volume path.', 3);
  const r = lvRef(S, o._[0]); if (r.err) return E(r.err, 5);
  const { vg, lv } = r, cur = lv.snap ? lv.snap.cow : lv.size, L = S.L;
  const sz = sizeArg(o, vg, S, cur); if (sz.err) return E(sz.err, 3);
  if (sz.bytes === cur) return E(`  New size (${cur / EXT} extents) matches existing size (${cur / EXT} extents).`, 5);
  if (mode === 'extend' && sz.bytes < cur) return E(`  New size given (${sz.bytes / EXT} extents) not larger than existing size (${cur / EXT} extents)`, 5);
  if (sz.bytes < cur) {
    const d = dev(S, `/dev/${vg.name}/${lv.name}`), fx = fsOf(S, d), m = d && mountsOf(S, d)[0];
    if (fx) return E(`  File system ${fx.type} found on ${vg.name}/${lv.name}${m ? ' mounted at ' + m.dir : ''}.\n  File system size (${lvmSzL(fx.size)}) is larger than the requested size (${lvmSzL(sz.bytes)}).\n  File system reduce is required ${fx.type === 'xfs' ? 'and not supported (xfs).' : 'using resize2fs (see --resizefs).'}`, 5);
  }
  const free = LV.vgFree(L, S.host, vg);
  if (sz.bytes - cur > free) return E(`  Insufficient free space: ${(sz.bytes - cur) / EXT} extents needed, but only ${free / EXT} available`, 5);
  let g = {};
  if ((o.r || o.resizefs) && !lv.snap) { g = growFs(S, vg, lv, sz.bytes); if (g.err) return E(g.err, 5); }
  if (lv.snap) lv.snap.cow = sz.bytes; else lv.size = sz.bytes;
  ev(S, { t: 'lvresize', vg: vg.name, lv: lv.name, from: cur, to: sz.bytes, fs: !!(o.r || o.resizefs) });
  return R([g.pre, `  Size of logical volume ${vg.name}/${lv.name} changed from ${lvmSzL(cur)} (${cur / EXT} extents) to ${lvmSzL(sz.bytes)} (${sz.bytes / EXT} extents).`, g.mid, g.post, `  Logical volume ${vg.name}/${lv.name} successfully resized.`].filter(Boolean).join('\n'), 0, { dt: 4 });
}
B.lvextend = (S, a) => lvResize(S, a, 'extend');
B.lvresize = (S, a) => lvResize(S, a, 'resize');
B.lvreduce = (S, a) => lvResize(S, a, 'reduce');
function lvRemove1(S, ref) {
  const r = lvRef(S, ref); if (r.err) return { err: r.err };
  const { vg, lv } = r, h = H(S), L = S.L, d = dev(S, `/dev/${vg.name}/${lv.name}`);
  if (d && mountsOf(S, d).length) return { err: `  Logical volume ${vg.name}/${lv.name} contains a filesystem in use.` };
  if (h.lio && ST.lio.uses(L, S.host, `/dev/${vg.name}/${lv.name}`)) return { err: `  Logical volume ${vg.name}/${lv.name} in use.` };
  if (Object.values(vg.lvs).some(x => x.snap && x.snap.origin === lv.name)) return { err: `  Logical volume ${vg.name}/${lv.name} has dependent snapshots: remove or merge them first.` };
  return { vg, lv, go: () => { const sg = ST.sigOf(L, ST.lvKey(S.host, vg.name, lv.name)); if (sg && sg.fsid && L.fsx[sg.fsid] && L.fsx[sg.fsid].snapOf) delete L.fsx[sg.fsid]; delete L.blk[ST.lvKey(S.host, vg.name, lv.name)]; delete vg.lvs[lv.name]; delete h.dm[vg.name + '/' + lv.name]; ev(S, { t: 'lvremove', vg: vg.name, lv: lv.name, snap: !!lv.snap }); return `  Logical volume "${lv.name}" successfully removed.`; } };
}
B.lvremove = (S, a) => {
  const o = opts(a, []); if (!o._.length) return E('  Please enter one or more logical volume paths.', 3);
  const out = [];
  for (let i = 0; i < o._.length; i++) {
    const r = lvRemove1(S, o._[i]); if (r.err) return E(out.concat([r.err]).join('\n'), 5);
    if (!(o.y || o.f || o.yes || o.force) && r.lv.active) { const rest = o._.slice(i + 1); return R(out.join('\n'), 0, { ask: `Do you really want to remove active logical volume ${r.vg.name}/${r.lv.name}? [y/n]: `, pending: ans => { if (!/^y/i.test(ans)) return E(`  Logical volume ${r.lv.name} not removed.`, 5); const m = r.go(); const nx = rest.length ? B.lvremove(S, rest.concat(['-y'])) : R(''); return R([m, nx.out].filter(Boolean).join('\n')); } }); }
    out.push(r.go());
  }
  return R(out.join('\n'));
};
B.lvconvert = (S, a) => {
  const o = opts(a, []); if (!(o.merge || o.mergesnapshot)) return E('  No command with matching syntax recognised.  Run \'lvconvert --help\' for more information.', 3);
  const r = lvRef(S, o._[0]); if (r.err) return E(r.err, 5);
  const { vg, lv } = r;
  if (!lv.snap) return E(`  Command on LV ${vg.name}/${lv.name} does not accept LV type linear.\n  Command not permitted on LV ${vg.name}/${lv.name}.`, 5);
  if (!lv.snap.valid) return E(`  Unable to merge invalidated snapshot LV "${lv.name}".`, 5);
  if (lv.snap.merge) return E(`  Snapshot ${vg.name}/${lv.name} is already merging.`, 5);
  const org = vg.lvs[lv.snap.origin];
  if (LV.open(S.L, S.host, vg, org) || LV.open(S.L, S.host, vg, lv)) {
    lv.snap.merge = true; ev(S, { t: 'lv-merge-delayed', vg: vg.name, snap: lv.name });
    return R(`  Delaying merge since origin is open.\n  Merging of snapshot ${vg.name}/${lv.name} will occur on next activation of ${vg.name}/${org.name}.`);
  }
  LV.merge(S.L, S.host, vg, lv);
  return R(`  Merging of volume ${vg.name}/${lv.name} started.\n  ${vg.name}/${org.name}: Merged: 100.00%`, 0, { dt: 40 });
};
function activate(S, vg, lv, on) {
  if (!on) { if (LV.open(S.L, S.host, vg, lv)) return `  Logical volume ${vg.name}/${lv.name} in use.`; lv.active = false; return null; }
  lv.active = true;
  const sn = Object.values(vg.lvs).find(x => x.snap && x.snap.origin === lv.name && x.snap.merge);
  if (sn) LV.merge(S.L, S.host, vg, sn);
  return null;
}
B.lvchange = (S, a) => {
  const o = opts(a, ['a']); const v = o.a;
  if (v == null || v === true) return E('  No command with matching syntax recognised.  Run \'lvchange --help\' for more information.', 3);
  const r = lvRef(S, o._[0]); if (r.err) return E(r.err, 5);
  const e = activate(S, r.vg, r.lv, /y/.test(v)); if (e) return E(e, 5);
  ev(S, { t: 'lvchange', vg: r.vg.name, lv: r.lv.name, on: /y/.test(v) });
  return R('');
};
B.vgchange = (S, a) => {
  const o = opts(a, ['a']); const vg = H(S).vg[o._[0]]; if (!vg) return E(`  Volume group "${o._[0]}" not found`, 5);
  const on = /y/.test(o.a || ''), errs = [];
  for (const lv of Object.values(vg.lvs)) { if (lv.snap && !on) continue; const e = activate(S, vg, lv, on); if (e) errs.push(e); }
  const act = Object.values(vg.lvs).filter(l => l.active).length;
  return errs.length ? E(errs.concat([`  Can't deactivate volume group "${vg.name}" with ${act} open logical volume(s)`]).join('\n'), 5) : R(`  ${act} logical volume(s) in volume group "${vg.name}" now active`);
};

// =====================================================================================  mkfs, xfs_growfs, resize2fs, xfs_info, xfs_admin, e2fsck
function geomOf(S, d) { // géométrie RAID vue par mkfs.xfs (sunit/swidth en blocs de 4 Kio)
  let md = d.md;
  if (!md && d.type === 'lvm') { const pd = dev(S, d.vg.pvs[0]); md = pd && pd.md; }
  if (!md || !md.chunk) return { sunit: 0, swidth: 0 };
  const data = md.level === 10 ? md.n / 2 : md.n - ({ 5: 1, 6: 2 }[md.level] || 0);
  const su = md.chunk * 1024 / 4096; return { sunit: su, swidth: su * data };
}
function xfsGeom(S, path, fx) {
  const blocks = Math.floor(fx.size / 4096), agc = fx.agcount || 4, ag = Math.floor(blocks / agc);
  return `meta-data=${path.padEnd(22)} isize=512    agcount=${agc}, agsize=${ag} blks\n         =                       sectsz=4096  attr=2, projid32bit=1\n         =                       crc=1        finobt=1, sparse=1, rmapbt=1\n         =                       reflink=1    bigtime=1 inobtcount=1 nrext64=1\ndata     =                       bsize=4096   blocks=${blocks}, imaxpct=${fx.size > 1e14 ? 1 : 5}\n         =                       sunit=${fx.sunit || 0}    swidth=${fx.swidth || 0} blks\nnaming   =version 2              bsize=4096   ascii-ci=0, ftype=1, parent=0\nlog      =internal log           bsize=4096   blocks=${Math.min(521728, Math.max(16384, Math.floor(blocks / 4096)))}, version=2\n         =                       sectsz=4096  sunit=${fx.sunit ? 1 : 0} blks, lazy-count=1\nrealtime =none                   extsz=4096   blocks=0, rtextents=0`;
}
function mkfsCheck(S, d, p, type, force) {
  if (mountsOf(S, d).length) return { err: type === 'xfs' ? `mkfs.xfs: ${p} contains a mounted filesystem\nUsage: mkfs.xfs\n/* blocksize */\t\t[-b size=num]` : `mke2fs 1.47.2 (1-Jan-2025)\n${p} is mounted; will not make a filesystem here!` };
  if (ST.holders(S.L, S.host, d)) return { err: type === 'xfs' ? `mkfs.xfs: cannot open ${p}: Device or resource busy` : `mke2fs 1.47.2 (1-Jan-2025)\n${p} is apparently in use by the system; will not make a filesystem here!` };
  const s = sigOf(S, d);
  if (s && !force) {
    if (type === 'xfs') return { err: s.t === 'PMBR' || s.t === 'gpt' ? `mkfs.xfs: ${p} appears to contain a partition table (gpt).\nmkfs.xfs: Use the -f option to force overwrite.` : `mkfs.xfs: ${p} appears to contain an existing filesystem (${s.t}).\nmkfs.xfs: Use the -f option to force overwrite.` };
    return { ask: `mke2fs 1.47.2 (1-Jan-2025)\n${p} contains a ${s.t} file system${s.label ? ` labelled '${s.label}'` : ''}` };
  }
  return {};
}
function mkfsDo(S, d, p, type, label) {
  if (d.type === 'disk') for (const pt of Object.values(H(S).parts)) if (pt.parent === d.name) { delete S.L.blk[ST.keyOf(S.host, '/dev/' + pt.name)]; delete H(S).parts[pt.name]; }
  const fx = ST.fsys.mkfs(S.L, S.host, d, type, label);
  if (type === 'xfs') { const g = geomOf(S, d); fx.sunit = g.sunit; fx.swidth = g.swidth; fx.agcount = d.size > 4 * TiB ? Math.ceil(d.size / TiB) : g.sunit ? 16 : 4; }
  ev(S, { t: 'mkfs', type, dev: d.name, key: d.key, label: label || '', fsid: fx.id });
  if (type === 'xfs') return `${xfsGeom(S, p, fx)}\nDiscarding blocks...Done.`;
  const blocks = Math.floor(d.size / 4096), inodes = Math.floor(d.size / 16384);
  const bk = [32768, 98304, 163840, 229376, 294912, 819200, 884736, 1605632, 2654208, 4096000, 7962624, 11239424, 20480000, 23887872].filter(x => x < blocks);
  return `Discarding device blocks: done                            \nCreating filesystem with ${blocks} 4k blocks and ${inodes} inodes\nFilesystem UUID: ${fx.uuid}\nSuperblock backups stored on blocks: \n\t${bk.join(', ')}\n\nAllocating group tables: done                            \nWriting inode tables: done                            \nCreating journal (${blocks > 4194304 ? 262144 : 65536} blocks): done\nWriting superblocks and filesystem accounting information: done   `;
}
function mkfsCmd(S, a, type) {
  const o = opts(a, ['L', 'm', 'b', 'd', 'n', 'i', 'E', 'N']), p = o._[0];
  if (!p) return E(type === 'xfs' ? 'mkfs.xfs: no device name given in argument list\nUsage: mkfs.xfs' : 'Usage: mke2fs [-c|-l filename] [-b block-size] [-C cluster-size]\n\t[-i bytes-per-inode] [-I inode-size] [-J journal-options]', 1);
  const d = dev(S, p); if (!d) return E(type === 'xfs' ? `mkfs.xfs: cannot open ${p}: No such file or directory` : `mke2fs 1.47.2 (1-Jan-2025)\nThe file ${p} does not exist and no size was specified.`, 1);
  if (type === 'xfs' && o.L && String(o.L).length > 12) return E(`label ${o.L} is too long, max 12 characters\nUsage: mkfs.xfs`, 1);
  const c = mkfsCheck(S, d, p, type, type === 'xfs' ? o.f : o.F);
  if (c.err) return E(c.err, 1);
  if (c.ask) return R(c.ask, 0, { ask: 'Proceed anyway? (y,N) ', pending: ans => /^y/i.test(ans) ? R(mkfsDo(S, d, p, type, o.L)) : R('', 1) });
  return R((type === 'xfs' ? '' : 'mke2fs 1.47.2 (1-Jan-2025)\n') + mkfsDo(S, d, p, type, o.L), 0, { dt: 6 });
}
B['mkfs.xfs'] = (S, a) => mkfsCmd(S, a, 'xfs');
B['mkfs.ext4'] = (S, a) => mkfsCmd(S, a, 'ext4');
B.mkfs = (S, a) => { const i = a.indexOf('-t'); const t = i >= 0 ? a[i + 1] : 'ext2'; const rest = a.filter((x, k) => k !== i && k !== i + 1); if (!['xfs', 'ext4'].includes(t)) return E(`mkfs: failed to execute mkfs.${t}: No such file or directory`, 1); return mkfsCmd(S, rest, t); };
function mountedFs(S, x) { const p = FS.norm(x, S.cwd), h = H(S), d0 = x.startsWith('/dev/') ? dev(S, x) : null; const m = h.mounts.find(z => z.dir === p) || (d0 && h.mounts.find(z => z.key === d0.key)); return m && S.L.fsx[m.fsid] ? { m, fx: S.L.fsx[m.fsid], d: dev(S, m.src) } : null; }
B.xfs_growfs = (S, a) => {
  const o = opts(a, ['D', 'L']), x = o._[0]; if (!x) return E('Usage: xfs_growfs [options] mountpoint', 1);
  const mf = mountedFs(S, x); if (!mf || mf.fx.type !== 'xfs') return E(`xfs_growfs: ${x} is not a mounted XFS filesystem`, 1);
  const { fx, d, m } = mf, ob = Math.floor(fx.size / 4096), geo = xfsGeom(S, m.src, fx);
  if (!d || d.size <= fx.size + 4096 * 16) return R(geo + '\ndata size unchanged, skipping');
  fx.size = d.size; ev(S, { t: 'growfs', fs: fx.id, size: d.size, tool: 'xfs_growfs' });
  return R(`${geo}\ndata blocks changed from ${ob} to ${Math.floor(fx.size / 4096)}`);
};
B.xfs_info = (S, a) => { const mf = mountedFs(S, a[0] || ''); if (!mf || mf.fx.type !== 'xfs') return E(`xfs_info: ${a[0] || ''} is not a mounted XFS filesystem`, 1); return R(xfsGeom(S, mf.m.src, mf.fx)); };
B.resize2fs = (S, a) => {
  const o = opts(a, []), p = o._[0]; if (!p) return E('Usage: resize2fs [-d debug_flags] [-f] [-F] [-M] [-P] [-p] device [-b|-s|new_size] [-S RAID-stride] [-z undo_file]', 1);
  const d = dev(S, p), fx = fsOf(S, d);
  if (!d) return E(`resize2fs 1.47.2 (1-Jan-2025)\nopen: No such file or directory while opening ${p}`, 1);
  if (!fx || fx.type !== 'ext4') return E(`resize2fs 1.47.2 (1-Jan-2025)\nresize2fs: Bad magic number in super-block while trying to open ${p}\nCouldn't find valid filesystem superblock.`, 1);
  const m = mountsOf(S, d)[0];
  if (!m && !fx.checked && !o.f) return E(`resize2fs 1.47.2 (1-Jan-2025)\nPlease run 'e2fsck -f ${p}' first.\n`, 1);
  const ob = Math.floor(fx.size / 4096);
  if (d.size <= fx.size + 4096 * 16) return R(`resize2fs 1.47.2 (1-Jan-2025)\nThe filesystem is already ${ob} (4k) blocks long.  Nothing to do!\n`);
  fx.size = d.size; const nb = Math.floor(fx.size / 4096); ev(S, { t: 'growfs', fs: fx.id, size: d.size, tool: 'resize2fs' });
  return R(`resize2fs 1.47.2 (1-Jan-2025)\n${m ? `Filesystem at ${p} is mounted on ${m.dir}; on-line resizing required\nold_desc_blocks = ${Math.ceil(ob / 2097152) || 1}, new_desc_blocks = ${Math.ceil(nb / 2097152) || 1}\n` : `Resizing the filesystem on ${p} to ${nb} (4k) blocks.\n`}The filesystem on ${p} is now ${nb} (4k) blocks long.\n`, 0, { dt: 5 });
};
B.e2fsck = B['fsck.ext4'] = (S, a) => {
  const o = opts(a, []), p = o._[0], d = dev(S, p || ''), fx = fsOf(S, d);
  if (!d || !fx) return E(`e2fsck 1.47.2 (1-Jan-2025)\ne2fsck: No such file or directory while trying to open ${p}\nPossibly non-existent device?`, 8);
  if (mountsOf(S, d).length) return E(`e2fsck 1.47.2 (1-Jan-2025)\n${p} is mounted.\ne2fsck: Cannot continue, aborting.\n\n`, 8);
  fx.checked = true;
  return R(`e2fsck 1.47.2 (1-Jan-2025)\nPass 1: Checking inodes, blocks, and sizes\nPass 2: Checking directory structure\nPass 3: Checking directory connectivity\nPass 4: Checking reference counts\nPass 5: Checking group summary information\n${p}: ${Object.keys(fx.files).length + 11}/${Math.floor(fx.size / 16384)} files (0.2% non-contiguous), ${Math.floor(fx.used / 4096)}/${Math.floor(fx.size / 4096)} blocks`, 0, { dt: 30 });
};
B.xfs_admin = (S, a) => {
  const o = opts(a, ['U', 'L']), p = o._[0], d = dev(S, p || ''), fx = fsOf(S, d);
  if (!d || !fx || fx.type !== 'xfs') return E(`xfs_admin: ${p || ''} is not a valid XFS filesystem (unexpected SB magic number 0x00000000)`, 1);
  if (mountsOf(S, d).length) return E(`xfs_admin: ${p} contains a mounted filesystem\n\nfatal error -- couldn't initialize XFS library`, 1);
  if (o.U) { fx.uuid = uuid(fx.id + S.L.clock); const s = sigOf(S, d); if (s) s.uuid = fx.uuid; ev(S, { t: 'xfs-uuid', fs: fx.id }); return R(`Clearing log and setting UUID\nwriting all SBs\nnew UUID = ${fx.uuid}`); }
  if (o.l) return R(`label = "${fx.label}"`);
  if (o.u) return R(`UUID = ${fx.uuid}`);
  return E('Usage: xfs_admin [-efjlpuV] [-c 0|1] [-L label] [-O v5_feature] [-r rtdev] [-U uuid] device [logdev]', 1);
};

// =====================================================================================  NFS : exportfs, showmount
function nfsReexport(S, quiet) {
  const h = H(S), txt = FS.read(S.L, S.host, '/etc/exports') || '', out = [], act = [];
  for (const e of ST.nfs.parse(txt)) {
    if (!exists(S, e.path)) { out.push(`exportfs: Failed to stat ${e.path}: No such file or directory`); continue; }
    for (const c of e.clients) {
      if (!c.opts.includes('subtree_check') && !c.opts.includes('no_subtree_check')) out.push(`exportfs: /etc/exports [${e.line}]: Neither 'subtree_check' or 'no_subtree_check' specified for export "${c.host}:${e.path}".\n  Assuming default behaviour ('no_subtree_check').\n  NOTE: this default has changed since nfs-utils version 1.0.x\n`);
      act.push({ path: e.path, host: c.host, opts: ST.nfs.opts(c.opts), raw: c.opts });
    }
  }
  h.nfs.active = act;
  ev(S, { t: 'exportfs', n: act.length });
  return quiet ? '' : out.join('\n');
}
B.exportfs = (S, a) => {
  const o = opts(a, ['o', 'i']), h = H(S);
  if (!h.nfs) return E(errLine(S, 'exportfs: command not found'), 127);
  if (o.r || o.a) return R(nfsReexport(S, false));
  if (o.u) { const [host, path] = String(o._[0] || '').split(':'); h.nfs.active = h.nfs.active.filter(x => !(x.host === host && x.path === path)); return R(''); }
  if (o.s) return R(h.nfs.active.map(x => `${x.path}  ${x.host}(${x.opts.join(',')})`).join('\n'));
  const who = x => x.host === '*' ? '<world>' : x.host; // exportfs affiche « <world> » pour le joker *
  if (o.v) { ev(S, { t: 'exportfs-v' }); return R(h.nfs.active.map(x => `${x.path}${' '.repeat(Math.max(1, 16 - x.path.length))}\t${who(x)}(${x.opts.join(',')})`).join('\n')); }
  return R(h.nfs.active.map(x => `${x.path}${' '.repeat(Math.max(1, 16 - x.path.length))}\t${who(x)}`).join('\n'));
};
B.showmount = (S, a) => {
  const o = opts(a, []); const t = o._[0] || S.host, tgt = hostOf(S, t);
  if (!tgt || tgt === WIN) return E('clnt_create: RPC: Unknown host', 1);
  const T = S.L.h[tgt];
  if (tgt !== S.host && !reach(S, T.ips[0])) return E('clnt_create: RPC: Unable to receive', 1);
  if (!T.nfs || !(T.svc['nfs-server'] || {}).active) return E('clnt_create: RPC: Program not registered', 1);
  const by = {}; for (const x of T.nfs.active) (by[x.path] = by[x.path] || []).push(x.host);
  ev(S, { t: 'showmount', target: tgt, exports: T.nfs.active.map(x => x.path + ' ' + x.host) });
  return R([`Export list for ${t}:`].concat(Object.entries(by).map(([p, hs]) => `${p} ${hs.join(',')}`)).join('\n'));
};

// =====================================================================================  targetcli (cible iSCSI LIO, stor01)
const IQN_RE = /^(iqn\.\d{4}-\d{2}\.[a-z0-9][a-z0-9.-]*(:[^\s]+)?|naa\.[0-9a-f]{16}|eui\.[0-9a-f]{16})$/i;
const TCLI_SAVE = 'Last 10 configs saved in /etc/rtslib-fb-target/backup/.\nConfiguration saved to /etc/rtslib-fb-target/saveconfig.json';
function tcliSplit(line) { const out = []; String(line).replace(/"([^"]*)"|'([^']*)'|(\S+)/g, (m, a, b, c) => { out.push(a != null ? a : b != null ? b : c); }); return out; }
function tcliPath(cwd, p) {
  if (!p) return cwd;
  const parts = (p.startsWith('/') ? p : (cwd === '/' ? '' : cwd) + '/' + p).split('/'), out = [];
  for (const s of parts) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return '/' + out.join('/');
}
function tcliNode(T, path) {
  const s = path.split('/').filter(Boolean);
  if (!s.length) return { k: 'root' };
  if (s[0] === 'backstores') {
    if (s.length === 1) return { k: 'backstores' };
    if (!['block', 'fileio', 'pscsi', 'ramdisk'].includes(s[1])) return null;
    if (s.length === 2) return { k: 'bstype', type: s[1] };
    const so = (T.bs[s[1]] || {})[s[2]]; if (!so) return null;
    return s.length === 3 ? { k: 'so', type: s[1], name: s[2], so } : null;
  }
  if (s[0] === 'loopback' || s[0] === 'vhost') return s.length === 1 ? { k: 'other', name: s[0] } : null;
  if (s[0] !== 'iscsi') return null;
  if (s.length === 1) return { k: 'iscsi' };
  const t = T.targets[s[1]]; if (!t) return null;
  if (s.length === 2) return { k: 'target', iqn: s[1], t };
  if (s[2] !== 'tpg1') return null;
  const tpg = t.tpgs[1];
  if (s.length === 3) return { k: 'tpg', iqn: s[1], tpg };
  if (s.length === 4 && ['luns', 'acls', 'portals'].includes(s[3])) return { k: s[3], iqn: s[1], tpg };
  if (s[3] === 'acls' && s.length >= 5) { const acl = tpg.acls[s[4]]; if (!acl) return null; if (s.length === 5) return { k: 'acl', iqn: s[1], tpg, init: s[4], acl }; const mm = s[5].match(/^mapped_lun(\d+)$/); return mm && s.length === 6 ? { k: 'mlun', acl, n: +mm[1] } : null; }
  if (s[3] === 'luns' && s.length === 5) { const mm = s[4].match(/^lun(\d+)$/); const l = mm && tpg.luns.find(x => x.n === +mm[1]); return l ? { k: 'lun', tpg, lun: l } : null; }
  if (s[3] === 'portals' && s.length === 5) return tpg.portals.includes(s[4]) ? { k: 'portal', tpg, portal: s[4] } : null;
  return null;
}
function tcliKV(args) { const o = { _: [] }; args.forEach(x => { const m = x.match(/^([\w-]+)=(.*)$/); if (m) o[m[1]] = m[2]; else o._.push(x); }); return o; }
function soSize(S, so) { const d = dev(S, so.dev); return d ? d.size : 0; }
function soUsed(T, name) { return Object.values(T.targets).some(t => t.tpgs[1].luns.some(l => l.bs === name)); }
function tcliTree(S, T, path) {
  const W = 98, lines = [];
  const line = (pre, name, info) => { const head = `${pre}o- ${name} `, tail = ` [${info}]`; lines.push(head + '.'.repeat(Math.max(3, W - head.length - tail.length)) + tail); };
  const kids = node => {
    switch (node.k) {
      case 'root': return [['backstores', { k: 'backstores' }], ['iscsi', { k: 'iscsi' }], ['loopback', { k: 'other' }], ['vhost', { k: 'other' }]];
      case 'backstores': return ['block', 'fileio', 'pscsi', 'ramdisk'].map(t => [t, { k: 'bstype', type: t }]);
      case 'bstype': return Object.entries(T.bs[node.type] || {}).map(([n, so]) => [n, { k: 'so', type: node.type, name: n, so }]);
      case 'so': return [['alua', { k: 'alua' }]];
      case 'alua': return [['default_tg_pt_gp', { k: 'tgpt' }]];
      case 'iscsi': return Object.entries(T.targets).map(([iqn, t]) => [iqn, { k: 'target', iqn, t }]);
      case 'target': return [['tpg1', { k: 'tpg', iqn: node.iqn, tpg: node.t.tpgs[1] }]];
      case 'tpg': return ['acls', 'luns', 'portals'].map(x => [x, { k: x, iqn: node.iqn, tpg: node.tpg }]);
      case 'acls': return Object.entries(node.tpg.acls).map(([i, acl]) => [i, { k: 'acl', acl, init: i, tpg: node.tpg }]);
      case 'acl': return node.acl.mapped.map(m => ['mapped_lun' + m.n, { k: 'mlun', m, tpg: node.tpg }]);
      case 'luns': return node.tpg.luns.map(l => ['lun' + l.n, { k: 'lun', lun: l, tpg: node.tpg }]);
      case 'portals': return node.tpg.portals.map(p => [p, { k: 'portal' }]);
      default: return [];
    }
  };
  const info = node => {
    switch (node.k) {
      case 'root': case 'backstores': return '...';
      case 'bstype': return `Storage Objects: ${Object.keys(T.bs[node.type] || {}).length}`;
      case 'so': return `${node.so.dev} (${(soSize(S, node.so) / GiB).toFixed(1)}GiB) write-thru ${soUsed(T, node.name) ? 'activated' : 'deactivated'}`;
      case 'alua': return 'ALUA Groups: 1';
      case 'tgpt': return 'ALUA state: Active/optimized';
      case 'iscsi': return `Targets: ${Object.keys(T.targets).length}`;
      case 'other': return 'Targets: 0';
      case 'target': return 'TPGs: 1';
      case 'tpg': { const t = node.tpg, anyAcl = Object.values(t.acls).some(x => x.auth && x.auth.userid); return `${t.attr.generate_node_acls ? 'gen-acls' : 'no-gen-acls'}, ${t.attr.authentication ? (anyAcl ? 'auth per-acl' : 'tpg-auth') : 'no-auth'}`; }
      case 'acls': return `ACLs: ${Object.keys(node.tpg.acls).length}`;
      case 'acl': return `${node.acl.auth && node.acl.auth.userid ? 'Auth: CHAP, ' : ''}Mapped LUNs: ${node.acl.mapped.length}`;
      case 'mlun': { const l = node.tpg.luns.find(x => x.n === node.m.lun); return `lun${node.m.lun} block/${l ? l.bs : '?'} (rw)`; }
      case 'luns': return `LUNs: ${node.tpg.luns.length}`;
      case 'lun': { const so = T.bs.block[node.lun.bs]; return `block/${node.lun.bs} (${so ? so.dev : '?'}) (default_tg_pt_gp)`; }
      case 'portals': return `Portals: ${node.tpg.portals.length}`;
      case 'portal': return 'OK';
      default: return '...';
    }
  };
  const walk = (name, node, pre, last, root) => {
    line(pre, name, info(node));
    const k = kids(node), cp = root ? pre + '  ' : pre + (last ? '  ' : '| ');
    k.forEach(([n, c], i) => walk(n, c, cp, i === k.length - 1, false));
  };
  const node = tcliNode(T, path); if (!node) return null;
  walk(path === '/' ? '/' : path.split('/').pop(), node, '', true, true);
  return lines.join('\n');
}
const TVERBS = /^(ls|cd|create|delete|set|get|saveconfig|clearconfig|exit|pwd|help|info|status|enable|disable|bookmarks)$/;
function tcliRun(S, cwd, toks) {
  const T = H(S).lio;
  let path = cwd, i = 0;
  if (toks[0] && !TVERBS.test(toks[0])) { path = tcliPath(cwd, toks[0]); i = 1; }
  const node = tcliNode(T, path);
  if (!node) return { out: `No such path ${path}`, code: 1 };
  const verb = toks[i] || (i ? 'cd' : 'ls'), kv = tcliKV(toks.slice(i + 1));
  const ok = (out, x) => Object.assign({ out, code: 0 }, x || {}), ko = out => ({ out, code: 1 });
  switch (verb) {
    case 'ls': { const pp = kv._[0] ? tcliPath(path, kv._[0]) : path; const t = tcliTree(S, T, pp); ev(S, { t: 'tcli-ls' }); return t == null ? ko(`No such path ${pp}`) : ok(t); }
    case 'pwd': return ok(path);
    case 'cd': { const pp = kv._[0] ? tcliPath(path, kv._[0]) : path; return tcliNode(T, pp) ? ok('', { cwd: pp }) : ko(`No such path ${pp}`); }
    case 'help': return ok('GENERALITIES\n============\nThis is a shell in which you can create, delete and configure\nconfiguration objects.\n\nAVAILABLE COMMANDS\n==================\n  - cd [path]\n  - create ...\n  - delete ...\n  - exit\n  - get [group] [parameter...]\n  - help [topic]\n  - ls [path] [depth]\n  - pwd\n  - saveconfig [savefile]\n  - set [group] [parameter=value...]');
    case 'saveconfig': T.saved = JSON.stringify({ bs: T.bs, targets: T.targets }); ev(S, { t: 'lio-save' }); return ok(TCLI_SAVE);
    case 'clearconfig': if (!/^true$/i.test(kv.confirm || '')) return ko('You must use confirm=True to clear the configuration'); T.bs = { block: {}, fileio: {} }; T.targets = {}; return ok('All configuration cleared');
    case 'exit': return ok('', { exit: true });
  }
  if (verb === 'create') {
    switch (node.k) {
      case 'bstype': {
        if (node.type !== 'block') return ko(`Missing required parameters for ${node.type}: chez Aurora, les volumes sont publiés en backstore block.`);
        const name = kv.name || kv._[0], devp = kv.dev || kv._[1];
        if (!name || !devp) return ko('Missing required parameters name, dev');
        if (T.bs.block[name]) return ko(`Storage object block/${name} exists`);
        const d = dev(S, devp); if (!d) return ko(`Device path ${devp} does not exist`);
        if (mountsOf(S, d).length || ST.holders(S.L, S.host, d)) return ko(`Cannot configure StorageObject because device ${devp} is already in use`);
        T.bs.block[name] = { dev: devp, wwn: hex(name + devp, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'), wc: false };
        ev(S, { t: 'lio-bs', name, dev: devp });
        return ok(`Created block storage object ${name} using ${devp}.`);
      }
      case 'iscsi': {
        const iqn = kv.wwn || kv._[0]; if (!iqn) return ko('Missing required parameter wwn');
        if (!IQN_RE.test(iqn)) return ko('WWN not valid as: iqn, naa, eui');
        if (T.targets[iqn]) return ko('This Target already exists in configFS');
        T.targets[iqn] = { tpgs: { 1: { enable: 1, luns: [], acls: {}, portals: ['0.0.0.0:3260'], attr: { authentication: 0, generate_node_acls: 0 } } } };
        ev(S, { t: 'lio-target', iqn });
        return ok(`Created target ${iqn}.\nCreated TPG 1.\nGlobal pref auto_add_default_portal=true\nCreated default portal listening on all IPs (0.0.0.0), port 3260.`);
      }
      case 'luns': {
        const so = kv.storage_object || kv._[0]; if (!so) return ko('Missing required parameter storage_object');
        const m = so.match(/^\/backstores\/(block|fileio)\/(.+)$/); if (!m || !(T.bs[m[1]] || {})[m[2]]) return ko(`No storage object named ${so}.`);
        if (node.tpg.luns.some(l => l.bs === m[2])) return ko(`Storage object ${so} already mapped to this TPG`);
        const n = kv.lun != null ? +kv.lun : (node.tpg.luns.length ? Math.max(...node.tpg.luns.map(l => l.n)) + 1 : 0);
        node.tpg.luns.push({ n, bs: m[2] });
        const out = [`Created LUN ${n}.`];
        for (const [init, acl] of Object.entries(node.tpg.acls)) if (!acl.mapped.some(x => x.lun === n)) { const mn = acl.mapped.length; acl.mapped.push({ n: mn, lun: n }); out.push(`Created LUN ${n}->${mn} mapping in node ACL ${init}`); }
        ev(S, { t: 'lio-lun', iqn: node.iqn, bs: m[2] });
        return ok(out.join('\n'));
      }
      case 'acls': {
        const init = kv.wwn || kv._[0]; if (!init) return ko('Missing required parameter wwn');
        if (!IQN_RE.test(init)) return ko('WWN not valid as: iqn, naa, eui');
        if (node.tpg.acls[init]) return ko('This NodeACL already exists in configFS');
        node.tpg.acls[init] = { mapped: node.tpg.luns.map((l, k) => ({ n: k, lun: l.n })), auth: {} };
        ev(S, { t: 'lio-acl', iqn: node.iqn, init });
        return ok([`Created Node ACL for ${init}`].concat(node.tpg.luns.map((l, k) => `Created mapped LUN ${k}.`)).join('\n'));
      }
      case 'portals': {
        const ip = kv.ip_address || kv._[0] || '0.0.0.0', port = +(kv.ip_port || kv._[1] || 3260), key = `${ip}:${port}`;
        if (node.tpg.portals.includes(key)) return ko('This NetworkPortal already exists in configFS');
        if (ip !== '0.0.0.0' && (!H(S).ips.includes(ip) || node.tpg.portals.includes(`0.0.0.0:${port}`))) return ko('Could not create NetworkPortal in configFS');
        node.tpg.portals.push(key);
        ev(S, { t: 'lio-portal', iqn: node.iqn, portal: key });
        return ok(`${kv._[1] || kv.ip_port ? '' : 'Using default IP port 3260\n'}Created network portal ${key}.`);
      }
      default: return ko('Command not found create');
    }
  }
  if (verb === 'delete') {
    switch (node.k) {
      case 'bstype': { const name = kv.name || kv._[0]; if (!(T.bs[node.type] || {})[name]) return ko(`No storage object named ${name}.`); for (const t of Object.values(T.targets)) t.tpgs[1].luns = t.tpgs[1].luns.filter(l => l.bs !== name); delete T.bs[node.type][name]; return ok(`Deleted storage object ${name}.`); }
      case 'iscsi': { const iqn = kv.wwn || kv._[0]; if (!T.targets[iqn]) return ko(`No such Target in configfs: /sys/kernel/config/target/iscsi/${iqn}`); delete T.targets[iqn]; return ok(`Deleted Target ${iqn}.`); }
      case 'luns': { const n = +String(kv.lun || kv._[0] || '').replace(/^lun/, ''); if (!node.tpg.luns.some(l => l.n === n)) return ko(`No LUN with index ${n}`); node.tpg.luns = node.tpg.luns.filter(l => l.n !== n); Object.values(node.tpg.acls).forEach(x => { x.mapped = x.mapped.filter(y => y.lun !== n); }); return ok(`Deleted LUN ${n}.`); }
      case 'acls': { const init = kv.wwn || kv._[0]; if (!node.tpg.acls[init]) return ko(`No such NodeACL in configfs: ${init}`); delete node.tpg.acls[init]; return ok(`Deleted Node ACL ${init}.`); }
      case 'portals': { const ip = kv.ip_address || kv._[0], port = +(kv.ip_port || kv._[1] || 3260), key = `${ip}:${port}`; if (!node.tpg.portals.includes(key)) return ko(`No such NetworkPortal in configfs: ${key}`); node.tpg.portals = node.tpg.portals.filter(p => p !== key); ev(S, { t: 'lio-portal-del', portal: key }); return ok(`Deleted network portal ${key}`); }
      default: return ko('Command not found delete');
    }
  }
  if (verb === 'set' || verb === 'get') {
    const grp = kv._[0], pairs = Object.entries(kv).filter(([k]) => k !== '_');
    if (node.k === 'tpg' && grp === 'attribute') {
      if (verb === 'get') return ok(kv._.slice(1).map(k => `${k}=${node.tpg.attr[k] != null ? node.tpg.attr[k] : 0}`).join('\n'));
      const out = []; for (const [k, v] of pairs) { if (!['authentication', 'generate_node_acls', 'demo_mode_write_protect', 'cache_dynamic_acls'].includes(k)) return ko(`Unknown attribute: ${k}`); node.tpg.attr[k] = +v; out.push(`Parameter ${k} is now '${v}'.`); }
      ev(S, { t: 'lio-attr', iqn: node.iqn }); return ok(out.join('\n'));
    }
    if ((node.k === 'acl' || node.k === 'tpg') && grp === 'auth') {
      const tg = node.k === 'acl' ? (node.acl.auth = node.acl.auth || {}) : (node.tpg.auth = node.tpg.auth || {});
      if (verb === 'get') return ok(['userid', 'password', 'mutual_userid', 'mutual_password'].map(k => `${k}=${tg[k] || ''}`).join('\n'));
      const out = []; for (const [k, v] of pairs) { if (!['userid', 'password', 'mutual_userid', 'mutual_password'].includes(k)) return ko(`Unknown auth parameter: ${k}`); tg[k] = v; out.push(`Parameter ${k} is now '${v}'.`); }
      ev(S, { t: 'lio-auth', init: node.init }); return ok(out.join('\n'));
    }
    if (node.k === 'root' && grp === 'global') return ok(pairs.map(([k, v]) => `Parameter ${k} is now '${v}'.`).join('\n'));
    return ko(`No such configuration group: ${grp || ''}`);
  }
  if (verb === 'enable' || verb === 'disable') { if (node.k !== 'tpg') return ko(`Command not found ${verb}`); node.tpg.enable = verb === 'enable' ? 1 : 0; return ok(`The TPGT has been ${verb}d.`); }
  return ko(`Command not found ${verb}`);
}
ST.tcli = {
  shell(S, line) {
    const r = tcliRun(S, S.tcli, tcliSplit(line));
    if (r.cwd) S.tcli = r.cwd;
    if (r.exit) { S.mode = null; const T = H(S).lio; T.saved = JSON.stringify({ bs: T.bs, targets: T.targets }); ev(S, { t: 'lio-save', auto: true }); return { out: 'Global pref auto_save_on_exit=true\n' + TCLI_SAVE, code: 0 }; }
    return { out: r.out, code: r.code };
  },
};
B.targetcli = (S, a) => {
  if (!a.length) { S.mode = 'targetcli'; S.tcli = '/'; return R('targetcli shell version 2.1.58\nCopyright 2011-2013 by Datera, Inc and others.\nFor help on commands, type \'help\'.\n'); }
  const r = tcliRun(S, '/', a);
  return r.code ? E(r.out, r.code) : R(r.out);
};

// =====================================================================================  iscsiadm (open-iscsi 2.1.11, pg01)
const portalOf = p => /:\d+$/.test(p) ? p : p + ':3260';
const nodeKey = (t, p) => t + ',' + p;
function iscsiRec(nd) {
  return ['# BEGIN RECORD 2.1.11', `node.name = ${nd.target}`, 'node.tpgt = 1', `node.startup = ${nd.startup}`, 'node.leading_login = No', 'iface.iscsi_ifacename = default', 'iface.transport_name = tcp', `node.discovery_address = ${nd.portal.split(':')[0]}`, 'node.discovery_port = 3260', 'node.discovery_type = send_targets', 'node.session.cmds_max = 128', 'node.session.queue_depth = 32', `node.session.auth.authmethod = ${nd.auth.method}`, `node.session.auth.username = ${nd.auth.user || '<empty>'}`, `node.session.auth.password = ${nd.auth.pass ? '********' : '<empty>'}`, 'node.session.timeo.replacement_timeout = 120', `node.conn[0].address = ${nd.portal.split(':')[0]}`, `node.conn[0].port = ${nd.portal.split(':')[1]}`, 'node.conn[0].startup = manual', '# END RECORD'].join('\n');
}
const LTXT = nd => `[iface: default, target: ${nd.target}, portal: ${nd.portal.replace(':', ',')}]`;
B.iscsiadm = (S, a) => {
  const o = opts(a, ['m', 'mode', 't', 'type', 'p', 'portal', 'T', 'targetname', 'o', 'op', 'n', 'name', 'v', 'value', 'P', 'print', 'L', 'loginall', 'I', 'interface', 'r', 'sid']);
  const h = H(S), I = h.iscsi, L = S.L, mode = o.m || o.mode;
  const target = o.T || o.targetname, portal = (o.p || o.portal) ? portalOf(o.p || o.portal) : null, op = o.o || o.op;
  if (!mode) return E('iscsiadm: no mode specified\nTry `iscsiadm --help\' for more information.', 7);
  if (!(h.svc.iscsid || {}).active) return E('iscsiadm: can not connect to iSCSI daemon (111)!\niscsiadm: Cannot perform discovery. Initiatorname required.', 20);
  if (/^discovery(db)?$/.test(mode)) {
    const type = o.t || o.type;
    if (!/^(st|sendtargets)$/.test(type || '')) return E(`iscsiadm: Unsupported discovery type: ${type || '(none)'}`, 7);
    if (!portal) return E('iscsiadm: portal ip is required for discovery', 7);
    const ip = portal.split(':')[0], tHost = Object.keys(L.h).find(k => L.h[k].lio && L.h[k].ips.includes(ip));
    const fail = `iscsiadm: cannot make connection to ${ip}: ${reach(S, ip) ? 'Connection refused' : 'No route to host'}\n`.repeat(3) + 'iscsiadm: connection login retries (reopen_max) 5 exceeded\niscsiadm: Could not perform SendTargets discovery: encountered connection failure';
    if (!tHost || !reach(S, ip)) return E(fail, 4, { dt: 15 });
    const T = L.h[tHost].lio, lst = ST.lio.listening(T, ip);
    if (!lst.length) return E(fail, 4, { dt: 15 });
    const out = [], startup = /^\s*node\.startup\s*=\s*automatic/m.test(FS.read(L, S.host, '/etc/iscsi/iscsid.conf') || '') ? 'automatic' : 'manual';
    for (const iqn of [...new Set(lst.map(x => x.iqn))]) {
      const ps = T.targets[iqn].tpgs[1].portals.flatMap(p => p.startsWith('0.0.0.0:') ? L.h[tHost].ips.map(x => x + ':' + p.split(':')[1]) : [p]);
      for (const p of ps) { out.push(`${p},1 ${iqn}`); const k = nodeKey(iqn, p); if (!I.nodes[k]) I.nodes[k] = { target: iqn, portal: p, startup, auth: { method: 'None' } }; }
    }
    ev(S, { t: 'iscsi-discovery', portal, targets: out });
    return R(out.join('\n'), 0, { dt: 2 });
  }
  if (mode === 'session') {
    if (!I.sessions.length) return E('iscsiadm: No active sessions.', 21);
    const P = +(o.P || o.print || 0);
    ev(S, { t: 'iscsi-session' });
    if (!P) return R(I.sessions.map(s => `tcp: [${s.sid}] ${s.portal},1 ${s.target} (non-flash)`).join('\n'));
    const out = ['iSCSI Transport Class version 2.0-870', 'version 2.1.11'];
    for (const s of I.sessions) {
      out.push(`Target: ${s.target} (non-flash)`, `\tCurrent Portal: ${s.portal},1`, `\tPersistent Portal: ${s.portal},1`, '\t\t**********', '\t\tInterface:', '\t\t**********', '\t\tIface Name: default', '\t\tIface Transport: tcp', `\t\tIface Initiatorname: ${I.iqn}`, `\t\tIface IPaddress: ${h.ips.find(x => ST.iscsi.sameNet(x, s.portal.split(':')[0])) || h.ips[0]}`, `\t\tSID: ${s.sid}`, '\t\tiSCSI Connection State: LOGGED IN', '\t\tiSCSI Session State: LOGGED_IN', '\t\tInternal iscsid Session State: NO CHANGE');
      if (P >= 3) { out.push('\t\t************************', '\t\tAttached SCSI devices:', '\t\t************************', `\t\tHost Number: ${s.hostNo}\tState: running`); s.disks.forEach((n, k) => out.push(`\t\tscsi${s.hostNo} Channel 00 Id 0 Lun: ${k}`, `\t\t\tAttached scsi disk ${n}\t\tState: running`)); }
    }
    return R(out.join('\n'));
  }
  if (mode !== 'node') return E(`iscsiadm: Invalid mode '${mode}'`, 7);
  const la = o.L || o.loginall;
  let nodes = Object.values(I.nodes).filter(n => (!target || n.target === target) && (!portal || n.portal === portal));
  if (la) nodes = Object.values(I.nodes).filter(n => la === 'all' || n.startup === la);
  if (!nodes.length && (target || portal || op || o.l || o.login || o.u || o.logout || la)) return E('iscsiadm: No records found', 21);
  if (op === 'update') {
    const key = o.n || o.name, val = o.v != null ? o.v : o.value;
    if (!key || val == null) return E('iscsiadm: update requires name and value', 7);
    for (const nd of nodes) {
      if (key === 'node.startup') { if (!/^(automatic|manual|onboot)$/.test(val)) return E(`iscsiadm: Cannot modify node/iface record. Invalid value '${val}' for node.startup`, 7); nd.startup = val; }
      else if (key === 'node.session.auth.authmethod') nd.auth.method = val;
      else if (key === 'node.session.auth.username') nd.auth.user = val;
      else if (key === 'node.session.auth.password') nd.auth.pass = val;
      else if (!/^node\./.test(key)) return E(`iscsiadm: Cannot modify ${key}. Invalid param name.\niscsiadm: Could not execute operation on all records: invalid parameter`, 7);
    }
    ev(S, { t: 'iscsi-update', key, val, n: nodes.length });
    return R('');
  }
  if (op === 'show') return R(nodes.map(iscsiRec).join('\n'));
  if (op === 'delete') { nodes.forEach(nd => { delete I.nodes[nodeKey(nd.target, nd.portal)]; }); return R(''); }
  if (o.l || o.login || la) {
    const out = [], errs = [];
    for (const nd of nodes) {
      out.push(`Logging in to ${LTXT(nd)}`);
      const r = ST.iscsi.login(L, S.host, nd);
      if (r.ok) { out.push(`Login to ${LTXT(nd)} successful.`); ev(S, { t: 'iscsi-login', target: nd.target, portal: nd.portal }); continue; }
      if (r.err === 'exists') { out.pop(); if (!la) errs.push('iscsiadm: default: 1 session requested, but 1 already present.'); continue; }
      const why = { auth: '24 - iSCSI login failed due to authorization failure', notfound: '19 - encountered non-retryable iSCSI login failure', conn: '8 - connection timed out' }[r.err] || '19 - encountered non-retryable iSCSI login failure';
      errs.push(`iscsiadm: Could not login to ${LTXT(nd)}.`, `iscsiadm: initiator reported error (${why})`);
      ev(S, { t: 'iscsi-login-fail', target: nd.target, portal: nd.portal, why: r.err });
    }
    if (errs.length) { errs.push('iscsiadm: Could not log into all portals'); return { out: out.join('\n'), err: errs.join('\n'), code: errs.some(e => /authorization/.test(e)) ? 24 : errs.some(e => /already present/.test(e)) ? 15 : 8, dt: 3 }; }
    return R(out.join('\n'), 0, { dt: 3 });
  }
  if (o.u || o.logout) {
    const out = [];
    for (const nd of nodes) {
      const s = I.sessions.find(x => x.target === nd.target && x.portal === nd.portal); if (!s) continue;
      out.push(`Logging out of session [sid: ${s.sid}, target: ${s.target}, portal: ${s.portal.replace(':', ',')}]`);
      ST.iscsi.logout(L, S.host, s);
      out.push(`Logout of [sid: ${s.sid}, target: ${s.target}, portal: ${s.portal.replace(':', ',')}] successful.`);
    }
    if (!out.length) return E('iscsiadm: No matching sessions found', 21);
    return R(out.join('\n'));
  }
  if (!Object.keys(I.nodes).length) return E('iscsiadm: No records found', 21);
  return R(nodes.map(nd => `${nd.portal},1 ${nd.target}`).join('\n'));
};

// =====================================================================================  multipath / multipathd (pg01)
function mpLines(S, mp) {
  const h = H(S);
  const head = mp.name === mp.wwid ? `${mp.wwid} dm-${h.dm['mp:' + mp.name]} LIO-ORG,${mp.prod}` : `${mp.name} (${mp.wwid}) dm-${h.dm['mp:' + mp.name]} LIO-ORG,${mp.prod}`;
  const out = [head, `size=${lsz(mp.size).replace(/B$/, '').replace(/\.0([KMGT])$/, '$1')} features='0' hwhandler='1 alua' wp=rw`, "`-+- policy='service-time 0' prio=50 status=active"];
  mp.paths.forEach((p, i) => { const d = h.disks[p.dev] || {}; out.push(`  ${i === mp.paths.length - 1 ? '`-' : '|-'} ${d.hctl || '?'} ${p.dev} ${d.maj}:${d.min} active ready running`); });
  return out.join('\n');
}
B.multipath = (S, a) => {
  const h = H(S), o = opts(a, ['v']), L = S.L;
  if (o.a) { const d = dev(S, o._[0] || ''); if (!d || !d.disk || !d.disk.backing) return E(`${o._[0] || ''} is not a valid argument`, 1); if (!h.mp.wwids.includes(d.disk.backing)) h.mp.wwids.push(d.disk.backing); return R(`wwid '3${String(d.disk.wwn).replace(/^0x/, '')}' added`); }
  if (o.F) { for (const [n, mp] of Object.entries(h.mp.maps)) if (!h.mounts.some(m => m.key === mp.key) && !h.pv['/dev/mapper/' + n]) { delete h.mp.maps[n]; delete h.dm['mp:' + n]; } return R(''); }
  h.mp.conf = ST.mp.conf(FS.read(L, S.host, '/etc/multipath.conf'));
  if (!h.mp.conf.ok) return E(`${lsTime(L.clock)}:12 | /etc/multipath.conf line 1, ${h.mp.conf.err}`, 1);
  if (!h.mp.running) return E(`${lsTime(L.clock)}:12 | DM multipath kernel driver not loaded`, 1);
  if (!o.l && !o.ll) { const before = Object.keys(h.mp.maps).length; ST.mp.rebuild(L, S.host); const after = Object.values(h.mp.maps); return R(after.slice(before).map(mp => 'create: ' + mpLines(S, mp).replace(/ dm-\d+ /, ' undef ')).join('\n')); }
  ev(S, { t: 'multipath-ll', maps: Object.values(h.mp.maps).map(m => ({ name: m.name, paths: m.paths.length })) });
  return R(Object.values(h.mp.maps).filter(m => m.paths.length).map(mp => mpLines(S, mp)).join('\n'));
};
B.multipathd = (S, a) => {
  const h = H(S), L = S.L, c = a.join(' ').replace(/^-k\s*/, '');
  if (!h.mp.running) return E('error -104 receiving packet', 1);
  if (c === 'reconfigure') { h.mp.conf = ST.mp.conf(FS.read(L, S.host, '/etc/multipath.conf')); if (!h.mp.conf.ok) return E('fail', 1); ST.mp.rebuild(L, S.host); return R('ok'); }
  if (c === 'show paths') { const rows = [['hcil', 'dev', 'dev_t', 'pri', 'dm_st', 'chk_st', 'dev_st', 'next_check']]; for (const d of Object.values(h.disks)) if (d.present && d.backing) { const inMap = Object.values(h.mp.maps).some(m => m.paths.some(p => p.dev === d.name)); rows.push([d.hctl, d.name, `${d.maj}:${d.min}`, '50', inMap ? 'active' : 'undef', 'ready', 'running', 'XXXXXX.... 12/20']); } return R(table(rows, 1)); }
  if (c === 'show maps') return R(table([['name', 'sysfs', 'uuid']].concat(Object.values(h.mp.maps).map(m => [m.name, 'dm-' + h.dm['mp:' + m.name], m.wwid])), 1));
  if (/^show config/.test(c)) return R(`defaults {\n\tuser_friendly_names "${h.mp.conf && h.mp.conf.ufn ? 'yes' : 'no'}"\n\tfind_multipaths "${h.mp.conf ? h.mp.conf.find : 'strict'}"\n\tpath_grouping_policy "group_by_prio"\n\tpath_selector "service-time 0"\n\tfailback "immediate"\n\tno_path_retry "queue"\n}`);
  return E(`multipathd: unknown command '${c}'`, 1);
};

// =====================================================================================  OpenZFS 2.3 : zpool
const Z = ST.zfs;
function zHist(S, pool, line) { const pl = H(S).zfs.pools[pool]; if (pl) (pl.hist = pl.hist || []).push(`${isoT(S.L.clock).replace(' ', '.')} ${line}`); }
function zScanTick(S, pl) { Z.resilver(S.L, S.host, pl); if (pl.scan && pl.scan.kind === 'scrub' && !pl.scan.done && S.L.clock >= pl.scan.start + pl.scan.dur) pl.scan.done = true; }
function zPoolAlloc(S, pl) { const v = pl.vdevs[0], n = v.disks.filter(d => !d.replacedBy).length, p = v.t.startsWith('raidz') ? +(v.t.slice(5) || 1) : 0; const u = Z.used(H(S), pl.name); return v.t === 'mirror' ? u * n : u * n / Math.max(1, n - p); }
function zDur(s) { s = Math.max(0, Math.round(s)); return `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s % 3600 / 60))}:${p2(s % 60)}`; }
function zStatus(S, pl) {
  zScanTick(S, pl);
  const health = Z.health(S.L, S.host, pl), out = [`  pool: ${pl.name}`, ` state: ${health}`];
  const faulted = pl.vdevs.some(v => v.disks.some(d => d.st === 'FAULTED' && !d.replacedBy));
  const resil = pl.scan && pl.scan.kind === 'resilver' && !pl.scan.done;
  if (resil) out.push('status: One or more devices is currently being resilvered.  The pool will', '\tcontinue to function, possibly in a degraded state.', 'action: Wait for the resilver to complete.');
  else if (faulted) out.push('status: One or more devices are faulted in response to persistent errors.', '\tSufficient replicas exist for the pool to continue functioning in a', '\tdegraded state.', 'action: Replace the faulted device, or use \'zpool clear\' to mark the device', '\trepaired.');
  else if (pl.vdevs.some(v => v.disks.some(d => d.st === 'OFFLINE'))) out.push('status: One or more devices has been taken offline by the administrator.', '\tSufficient replicas exist for the pool to continue functioning in a', '\tdegraded state.', 'action: Online the device using \'zpool online\' or replace the device with', '\t\'zpool replace\'.');
  const sc = pl.scan, alloc = zPoolAlloc(S, pl), nd = pl.vdevs[0].disks.length;
  if (sc) {
    const f = Math.min(0.999, Math.max(0, (S.L.clock - sc.start) / sc.dur));
    if (sc.kind === 'scrub' && sc.done) out.push(`  scan: scrub repaired 0B in ${zDur(sc.dur)} with ${sc.errs || 0} errors on ${ctime(sc.start + sc.dur)}`);
    else if (sc.kind === 'scrub') out.push(`  scan: scrub in progress since ${ctime(sc.start)}`, `\t${zsz(alloc * f * 1.1)} / ${zsz(alloc)} scanned at ${zsz(alloc / sc.dur * 1.1)}/s, ${zsz(alloc * f)} / ${zsz(alloc)} issued at ${zsz(alloc / sc.dur)}/s`, `\t0B repaired, ${(f * 100).toFixed(2)}% done, ${zDur(sc.dur * (1 - f))} to go`);
    else if (sc.done) out.push(`  scan: resilvered ${zsz(alloc / nd)} in ${zDur(sc.dur)} with 0 errors on ${ctime(sc.start + sc.dur)}`);
    else out.push(`  scan: resilver in progress since ${ctime(sc.start)}`, `\t${zsz(alloc * f * 1.2)} / ${zsz(alloc)} scanned at ${zsz(alloc / sc.dur * 1.2)}/s, ${zsz(alloc * f)} / ${zsz(alloc)} issued at ${zsz(alloc / sc.dur)}/s`, `\t${zsz(alloc * f / nd)} resilvered, ${(f * 100).toFixed(2)}% done, ${zDur(sc.dur * (1 - f))} to go`);
  }
  out.push('config:');
  const rows = [['NAME', 'STATE', 'READ', 'WRITE', 'CKSUM', ''], [pl.name, health, '0', '0', '0', '']];
  pl.vdevs.forEach((v, vi) => {
    const vb = v.disks.some(d => (d.st !== 'ONLINE' && d.st !== 'RESILVERING') || d.replacedBy || d.st === 'RESILVERING');
    if (v.t !== 'disk') rows.push([`  ${v.t}-${vi}`, vb ? 'DEGRADED' : 'ONLINE', '0', '0', '0', '']);
    const ind = v.t !== 'disk' ? '    ' : '  ';
    v.disks.forEach((d, di) => {
      if (d.replacedBy) {
        const nw = v.disks.find(x => x.id === d.replacedBy);
        rows.push([`${ind}replacing-${di}`, 'DEGRADED', '0', '0', '0', '']);
        rows.push([`${ind}  ${d.id}`, d.st, String(d.r || 0), String(d.w || 0), String(d.c || 0), d.why || '']);
        if (nw) rows.push([`${ind}  ${nw.id}`, 'ONLINE', '0', '0', '0', resil ? '(resilvering)' : '']);
        return;
      }
      if (d.replacing && v.disks.some(x => x.replacedBy === d.id)) return;
      rows.push([`${ind}${d.id}`, d.st === 'RESILVERING' ? 'ONLINE' : d.st, String(d.r || 0), String(d.w || 0), String(d.c || 0), d.why || '']);
    });
  });
  // format de zpool status : nom, deux espaces, état sur 8, compteurs sur 5, puis la note éventuelle
  const nw = Math.max(10, ...rows.map(r => r[0].length));
  const zl = r => `\t${r[0].padEnd(nw)}  ${r[1].padEnd(8)} ${r[2].padStart(5)} ${r[3].padStart(5)} ${r[4].padStart(5)}${r[5] ? '  ' + r[5] : ''}`.replace(/\s+$/, '');
  out.push('', rows.map(zl).join('\n'), '', 'errors: No known data errors');
  return out.join('\n');
}
function zDisk(S, p) { const q = p.startsWith('/') ? p : (/^(ata|wwn|scsi|nvme|usb)-/.test(p) ? '/dev/disk/by-id/' + p : '/dev/' + p); const d = dev(S, q); return d ? { d, id: q.startsWith('/dev/disk/by-id/') ? q.slice(16) : d.name } : null; }
const ZPOOL_USAGE = 'usage: zpool command args ...\nwhere \'command\' is one of the following:\n\n\tcreate [-fnd] [-o property=value] ... \n\t    [-O file-system-property=value] ... \n\t    [-m mountpoint] [-R root] <pool> <vdev> ...\n\tdestroy [-f] <pool>\n\n\tlist [-gHLpPv] [-o property[,...]] [-T d|u] [pool] ... [interval [count]]\n\tstatus [-DegiLpPstvx] [-T d|u] [pool] ... [interval [count]]\n\n\tonline [-e] <pool> <device> ...\n\toffline [-f] [-t] <pool> <device> ...\n\tclear [-nF] <pool> [device]\n\treplace [-fsw] [-o property=value] <pool> <device> [new-device]\n\tscrub [-s | -p] [-w] [-e] <pool> ...\n\thistory [-il] [<pool>] ...\n\tget [-Hp] [-o "all" | field[,...]] <"all" | property[,...]> <pool> ...';
B.zpool = (S, a) => {
  const h = H(S), L = S.L, sub = a[0], rest = a.slice(1);
  if (!sub) return E(ZPOOL_USAGE, 2);
  const pools = Object.values(h.zfs.pools);
  const getPool = n => h.zfs.pools[n] ? { pl: h.zfs.pools[n] } : { err: `cannot open '${n}': no such pool` };
  switch (sub) {
    case 'create': {
      const o = { o: {}, O: {}, f: false, m: null, n: false }, args = [];
      for (let i = 0; i < rest.length; i++) { const x = rest[i]; if (x === '-o' || x === '-O') { const pr = String(rest[++i] || ''), k = pr.slice(0, pr.indexOf('=')); o[x[1]][k] = pr.slice(pr.indexOf('=') + 1); } else if (x === '-f') o.f = true; else if (x === '-n') o.n = true; else if (x === '-m') o.m = rest[++i]; else args.push(x); }
      const name = args.shift();
      if (!name) return E('missing pool name argument', 2);
      if (h.zfs.pools[name]) return E(`cannot create '${name}': pool already exists`, 1);
      if (!args.length) return E('missing vdev specification', 2);
      if (o.o.ashift != null && !/^(9|1[0-6])$/.test(o.o.ashift)) return E(`property 'ashift' number ${o.o.ashift} is invalid.`, 1);
      let cur = null; const vdevs = [];
      for (const x of args) {
        if (/^(mirror|raidz[123]?)$/.test(x)) { cur = { t: x === 'raidz' ? 'raidz1' : x, disks: [] }; vdevs.push(cur); continue; }
        if (/^(log|cache|spare|special)$/.test(x)) { cur = { t: 'disk', role: x, disks: [] }; vdevs.push(cur); continue; }
        if (!cur) { cur = { t: 'disk', disks: [] }; vdevs.push(cur); }
        const zd = zDisk(S, x);
        if (!zd) return E(`cannot open '${x}': no such device in /dev\nmust be a full path or shorthand device name`, 1);
        const d = zd.d, parts = Object.values(h.parts).filter(p => p.parent === d.name), mm = h.mounts.find(m => m.key === d.key || parts.some(p => m.src === '/dev/' + p.name));
        if (mm) return E(`invalid vdev specification\nuse '-f' to override the following errors:\n${mm.src} is currently mounted on ${mm.dir}. Please see umount(8).`, 1);
        const hz = ST.holders(L, S.host, d);
        if (hz && hz.startsWith('zfs:')) return E(`invalid vdev specification\nuse '-f' to override the following errors:\n/dev/${d.name}1 is part of active pool '${hz.slice(4)}'`, 1);
        if (hz) return E(`cannot open '${x}': Device or resource busy`, 1);
        if (vdevs.some(v => v.disks.some(y => y.dev === d.name))) return E(`invalid vdev specification\nuse '-f' to override the following errors:\n/dev/${d.name} is part of active pool '${name}'`, 1);
        const s = sigOf(S, d);
        if (s && !o.f) return E(`invalid vdev specification\nuse '-f' to override the following errors:\n/dev/${d.name} contains a ${s.t === 'gpt' || s.t === 'PMBR' ? 'corrupt primary EFI label' : 'filesystem of type \'' + s.t + '\''}.`, 1);
        cur.disks.push({ id: zd.id, dev: d.name, size: d.size, st: 'ONLINE', r: 0, w: 0, c: 0 });
      }
      for (const v of vdevs) { const min = v.t === 'mirror' ? 2 : v.t === 'raidz1' ? 2 : v.t === 'raidz2' ? 3 : v.t === 'raidz3' ? 4 : 1; if (v.disks.length < min) return E(`invalid vdev specification: ${v.t} requires at least ${min} devices`, 1); }
      const main = vdevs.filter(v => !v.role); if (main.length > 1 && main.some(v => v.t !== main[0].t) && !o.f) return E(`invalid vdev specification\nuse '-f' to override the following errors:\nmismatched replication level: both ${main[0].t} and ${main.find(v => v.t !== main[0].t).t} vdevs are present`, 1);
      for (const [k, v] of Object.entries(o.O)) { const e = zValidate(k, v); if (e) return E(`cannot create '${name}': ${e}`, 1); }
      if (o.n) return R(`would create '${name}' with the following layout:\n\n\t${name}\n` + vdevs.map(v => (v.t !== 'disk' ? `\t  ${v.t}\n` : '') + v.disks.map(d => `\t    ${d.id}`).join('\n')).join('\n'));
      const pl = { name, guid: U.zguid(S.host + name + L.clock), ashift: +(o.o.ashift || 12), aprop: o.o.ashift ? +o.o.ashift : 0, created: L.clock, scan: null, vdevs, hist: [] };
      h.zfs.pools[name] = pl;
      for (const v of vdevs) for (const d of v.disks) {
        const dd = h.disks[d.dev]; h.parts[d.dev + '1'] = { name: d.dev + '1', parent: d.dev, num: 1, size: dd.size - 9 * MiB }; h.parts[d.dev + '9'] = { name: d.dev + '9', parent: d.dev, num: 9, size: 8 * MiB };
        ST.setSig(L, ST.keyOf(S.host, '/dev/' + d.dev), { t: 'gpt' });
        ST.setSig(L, ST.keyOf(S.host, '/dev/' + d.dev + '1'), { t: 'zfs_member', label: name, uuid: pl.guid, sub: U.zguid(d.id) });
      }
      const props = Object.assign({}, o.O); if (o.m) props.mountpoint = o.m;
      Z.createDs(L, S.host, name, props);
      zHist(S, name, 'zpool ' + a.join(' '));
      ev(S, { t: 'zpool-create', pool: name, vdevs: vdevs.map(v => ({ t: v.t, n: v.disks.length, ids: v.disks.map(d => d.id) })), ashift: pl.ashift });
      return R('', 0, { dt: 4 });
    }
    case 'status': {
      const o = opts(rest, ['T']);
      if (!pools.length) return R('no pools available');
      let sel = o._.length ? o._.map(n => h.zfs.pools[n]) : pools;
      if (sel.some(x => !x)) return E(`cannot open '${o._.find(n => !h.zfs.pools[n])}': no such pool`, 1);
      if (o.x) { sel = sel.filter(pl => Z.health(L, S.host, pl) !== 'ONLINE' || (pl.scan && !pl.scan.done && pl.scan.kind === 'resilver')); if (!sel.length) return R('all pools are healthy'); }
      ev(S, { t: 'zpool-status', pools: sel.map(p => ({ name: p.name, health: Z.health(L, S.host, p) })) });
      return R(sel.map(pl => zStatus(S, pl)).join('\n\n'));
    }
    case 'list': {
      const o = opts(rest, ['o']); const sel = o._.length ? o._.map(n => h.zfs.pools[n]) : pools;
      if (sel.some(x => !x)) return E(`cannot open '${o._.find(n => !h.zfs.pools[n])}': no such pool`, 1);
      if (!sel.length) return R('no pools available');
      const rows = [['NAME', ' SIZE', 'ALLOC', ' FREE', 'CKPOINT', 'EXPANDSZ', ' FRAG', '  CAP', 'DEDUP', '  HEALTH', 'ALTROOT']]; // largeurs minimales d'OpenZFS
      for (const pl of sel) {
        zScanTick(S, pl); const raw = Z.usable(pl).raw, al = zPoolAlloc(S, pl);
        rows.push([pl.name, zsz(raw), zsz(al), zsz(raw - al), '-', '-', `${Math.min(99, Math.round(al / raw * 30))}%`, `${Math.round(al / raw * 100)}%`, '1.00x', Z.health(L, S.host, pl), '-']);
        if (o.v) pl.vdevs.forEach((v, i) => { rows.push([`  ${v.t === 'disk' ? v.disks[0].id : v.t + '-' + i}`, zsz(v.disks.filter(d => !d.replacing).reduce((x, d) => x + d.size, 0)), zsz(al), zsz(raw - al), '-', '-', '0%', `${Math.round(al / raw * 100)}%`, '-', 'ONLINE', '']); if (v.t !== 'disk') v.disks.filter(d => !d.replacing).forEach(d => rows.push([`    ${d.id}`, zsz(d.size), '-', '-', '-', '-', '-', '-', '-', d.st === 'RESILVERING' ? 'ONLINE' : d.st, ''])); });
      }
      ev(S, { t: 'zpool-list' });
      return R(o.H ? rows.slice(1).map(r => r.join('\t')).join('\n') : table(rows, 2, [1, 2, 3, 4, 5, 6, 7, 8, 9]));
    }
    case 'replace': {
      const o = opts(rest, []), [pn, oldp, newp] = o._;
      const g = getPool(pn); if (g.err) return E(g.err, 1); const pl = g.pl;
      if (!oldp) return E('missing <device> specification', 2);
      let old = null, vd = null;
      for (const v of pl.vdevs) for (const d of v.disks) if (d.id === oldp || d.dev === oldp || '/dev/' + d.dev === oldp || '/dev/disk/by-id/' + d.id === oldp) { old = d; vd = v; }
      if (!old) return E(`cannot replace ${oldp} with ${newp || oldp}: no such device in pool`, 1);
      if (old.replacedBy) return E(`cannot replace ${oldp} with ${newp}: already in replacing/spare config; wait for completion or use 'zpool detach'`, 1);
      const zd = zDisk(S, newp || oldp); if (!zd) return E(`cannot open '${newp}': no such device in /dev\nmust be a full path or shorthand device name`, 1);
      if (pl.vdevs.some(v => v.disks.some(d => d.dev === zd.d.name && !d.replacedBy))) return E(`cannot replace ${oldp} with ${newp}: ${newp} is busy, or device removal is in progress`, 1);
      if (zd.d.size < old.size) return E(`cannot replace ${oldp} with ${newp}: device is too small`, 1);
      if (sigOf(S, zd.d) && !o.f) return E(`invalid vdev specification\nuse '-f' to override the following errors:\n/dev/${zd.d.name} contains a filesystem of type '${sigOf(S, zd.d).t}'.`, 1);
      const nw = { id: zd.id, dev: zd.d.name, size: zd.d.size, st: 'RESILVERING', replacing: true, r: 0, w: 0, c: 0 };
      old.replacedBy = nw.id; vd.disks.splice(vd.disks.indexOf(old) + 1, 0, nw);
      h.parts[nw.dev + '1'] = { name: nw.dev + '1', parent: nw.dev, num: 1, size: zd.d.size - 9 * MiB }; h.parts[nw.dev + '9'] = { name: nw.dev + '9', parent: nw.dev, num: 9, size: 8 * MiB };
      ST.setSig(L, ST.keyOf(S.host, '/dev/' + nw.dev + '1'), { t: 'zfs_member', label: pl.name, uuid: pl.guid, sub: U.zguid(nw.id) });
      const per = zPoolAlloc(S, pl) / Math.max(1, vd.disks.length - 1);
      pl.scan = { kind: 'resilver', start: L.clock, dur: Math.max(600, Math.round(per / (195 * MiB))), done: false };
      zHist(S, pl.name, 'zpool ' + a.join(' '));
      ev(S, { t: 'zpool-replace', pool: pl.name, old: old.id, nw: nw.id });
      return R('');
    }
    case 'scrub': {
      const o = opts(rest, []); const g = getPool(o._[0]); if (g.err) return E(g.err, 1); const pl = g.pl;
      zScanTick(S, pl);
      if (o.s) { if (!pl.scan || pl.scan.kind !== 'scrub' || pl.scan.done) return E(`cannot cancel scrubbing ${pl.name}: there is no active scrub`, 1); pl.scan = null; return R(''); }
      if (pl.scan && pl.scan.kind === 'resilver' && !pl.scan.done) return E(`cannot scrub ${pl.name}: currently resilvering`, 1);
      if (pl.scan && pl.scan.kind === 'scrub' && !pl.scan.done) return E(`cannot scrub ${pl.name}: currently scrubbing; use 'zpool scrub -s' to cancel the current scrub`, 1);
      pl.scan = { kind: 'scrub', start: L.clock, dur: Math.max(300, Math.round(zPoolAlloc(S, pl) / (690 * MiB))), done: false, errs: 0 };
      zHist(S, pl.name, 'zpool ' + a.join(' ')); ev(S, { t: 'zpool-scrub', pool: pl.name });
      return R('');
    }
    case 'clear': { const g = getPool(rest[0]); if (g.err) return E(g.err, 1); g.pl.vdevs.forEach(v => v.disks.forEach(d => { d.r = d.w = d.c = 0; if (d.st === 'FAULTED' && h.disks[d.dev] && h.disks[d.dev].smart.health === 'PASSED') { d.st = 'ONLINE'; delete d.why; } })); return R(''); }
    case 'offline': case 'online': {
      const ps = rest.filter(x => !x.startsWith('-')); const g = getPool(ps[0]); if (g.err) return E(g.err, 1);
      const d = g.pl.vdevs.flatMap(v => v.disks).find(x => x.id === ps[1] || x.dev === ps[1] || '/dev/' + x.dev === ps[1]);
      if (!d) return E(`cannot ${sub} ${ps[1]}: no such device in pool`, 1);
      d.st = sub === 'offline' ? 'OFFLINE' : 'ONLINE'; zHist(S, g.pl.name, 'zpool ' + a.join(' ')); return R('');
    }
    case 'history': { const sel = rest.length ? rest.map(n => h.zfs.pools[n]) : pools; if (sel.some(x => !x)) return E(`cannot open '${rest[0]}': no such pool`, 1); return R(sel.map(pl => `History for '${pl.name}':\n` + (pl.hist || []).join('\n')).join('\n\n')); }
    case 'get': {
      const o = opts(rest, ['o']); const props = String(o._[0] || 'all').split(','), sel = o._.slice(1).length ? o._.slice(1).map(n => h.zfs.pools[n]) : pools;
      if (sel.some(x => !x)) return E(`cannot open '${o._[1]}': no such pool`, 1);
      const rows = [['NAME', 'PROPERTY', 'VALUE', 'SOURCE']];
      for (const pl of sel) { const raw = Z.usable(pl).raw, al = zPoolAlloc(S, pl); const P = { size: [zsz(raw), '-'], capacity: [Math.round(al / raw * 100) + '%', '-'], health: [Z.health(L, S.host, pl), '-'], ashift: [String(pl.ashift), pl.aprop ? 'local' : 'default'], autoreplace: ['off', 'default'], autotrim: ['off', 'default'], guid: [pl.guid, '-'], allocated: [zsz(al), '-'], free: [zsz(raw - al), '-'] }; for (const k of props[0] === 'all' ? Object.keys(P) : props) { if (!P[k]) return E(`bad property list: invalid property '${k}'`, 2); rows.push([pl.name, k, P[k][0], P[k][1]]); } }
      return R(o.H ? rows.slice(1).map(r => r.join('\t')).join('\n') : table(rows, 2));
    }
    case 'import': return R('no pools available to import');
    case 'iostat': return R(table([['', 'capacity', '', 'operations', '', 'bandwidth', ''], ['pool', 'alloc', 'free', 'read', 'write', 'read', 'write']].concat(pools.map(pl => { const raw = Z.usable(pl).raw, al = zPoolAlloc(S, pl); return [pl.name, zsz(al), zsz(raw - al), '41', '12', '5.11M', '1.42M']; })), 2));
    default: return E(`unrecognized command '${sub}'\n${ZPOOL_USAGE}`, 2);
  }
};

// =====================================================================================  OpenZFS 2.3 : zfs
const ZPROPS = ['type', 'creation', 'used', 'available', 'referenced', 'compressratio', 'mounted', 'quota', 'reservation', 'recordsize', 'mountpoint', 'sharenfs', 'checksum', 'compression', 'atime', 'devices', 'exec', 'setuid', 'readonly', 'snapdir', 'aclmode', 'canmount', 'xattr', 'copies', 'version', 'utf8only', 'normalization', 'casesensitivity', 'refquota', 'refreservation', 'guid', 'primarycache', 'secondarycache', 'usedbysnapshots', 'usedbydataset', 'usedbychildren', 'logbias', 'dedup', 'sync', 'dnodesize', 'refcompressratio', 'written', 'logicalused', 'logicalreferenced', 'acltype', 'relatime', 'encryption', 'sharesmb', 'snapshot_count'];
function zValidate(k, v) {
  const sizeOk = x => x === 'none' || !!parseSize(x);
  switch (k) {
    case 'compression': return /^(on|off|lz4|lzjb|zle|gzip(-[1-9])?|zstd(-([1-9]|1[0-9]))?|zstd-fast(-\d+)?)$/.test(v) ? null : "'compression' must be one of 'on | off | lzjb | gzip | gzip-[1-9] | zle | lz4 | zstd | zstd-[1-19] | zstd-fast | zstd-fast-[1-10,20,30,40,50,60,70,80,90,100,500,1000]'";
    case 'atime': case 'relatime': case 'readonly': case 'dedup': case 'devices': case 'exec': case 'setuid': return /^(on|off)$/.test(v) ? null : `'${k}' must be one of 'on | off'`;
    case 'recordsize': { const p = parseSize(v); const b = p && p.bytes; return b && b >= 512 && b <= 16 * MiB && (b & (b - 1)) === 0 ? null : "'recordsize' must be power of 2 from 512B to 16M"; }
    case 'quota': case 'refquota': case 'reservation': case 'refreservation': return sizeOk(v) ? null : `bad numeric value '${v}'`;
    case 'mountpoint': return v === 'none' || v === 'legacy' || v.startsWith('/') ? null : "'mountpoint' must be an absolute path, 'none', or 'legacy'";
    case 'snapdir': return /^(hidden|visible|disabled)$/.test(v) ? null : "'snapdir' must be one of 'hidden | visible | disabled'";
    case 'xattr': return /^(on|off|sa|dir)$/.test(v) ? null : "'xattr' must be one of 'on | off | dir | sa'";
    case 'acltype': return /^(off|nfsv4|posix|posixacl|noacl)$/.test(v) ? null : "'acltype' must be one of 'off | nfsv4 | posix'";
    case 'sync': return /^(standard|always|disabled)$/.test(v) ? null : "'sync' must be one of 'standard | always | disabled'";
    case 'copies': return /^[123]$/.test(v) ? null : "'copies' must be one of '1 | 2 | 3'";
    case 'sharenfs': case 'sharesmb': case 'canmount': case 'primarycache': case 'logbias': return null;
    default: return `invalid property '${k}'`;
  }
}
function zSnapUniq(ds) { // octets propres à chaque instantané (absents de l'état suivant)
  const list = ds.snaps || [];
  list.forEach((s, i) => { const next = i < list.length - 1 ? list[i + 1].files : ds.files; let u = 0; for (const [k, f] of Object.entries(s.files)) { const n = next[k]; if (!f.d && (!n || n.sz !== f.sz || n.c !== f.c)) u += f.sz || 0; } s.uniq = u; });
}
function zRefresh(S) { for (const ds of Object.values(H(S).zfs.ds)) zSnapUniq(ds); }
function zGet(S, name, snap, k) { // [valeur affichée, source]
  const h = H(S), ds = Z.ds(h, name), sn = snap ? ds.snaps.find(x => x.name === snap) : null, r = Z.ratio(h, name);
  switch (k) {
    case 'name': return [snap ? name + '@' + snap : name, '-'];
    case 'type': return [snap ? 'snapshot' : 'filesystem', '-'];
    case 'creation': return [zdate(sn ? sn.t : ds.created), '-'];
    case 'used': return [zsz(sn ? sn.uniq || 0 : Z.used(h, name)), '-'];
    case 'available': case 'avail': return [sn ? '-' : zsz(Z.avail(h, name)), '-'];
    case 'referenced': case 'refer': return [zsz((sn ? sn.used : ds.used) / r), '-'];
    case 'compressratio': case 'refcompressratio': return [r.toFixed(2) + 'x', '-'];
    case 'mounted': return [sn ? '-' : (h.mounts.some(m => m.kind === 'zfs' && m.ds === name) ? 'yes' : 'no'), '-'];
    case 'mountpoint': return sn ? ['-', '-'] : [Z.mountpoint(h, name), Z.prop(h, name, 'mountpoint')[1]];
    case 'guid': return [sn ? sn.guid : ds.guid, '-'];
    case 'usedbysnapshots': return [zsz((ds.snaps || []).reduce((x, s) => x + (s.uniq || 0), 0)), '-'];
    case 'usedbydataset': return [zsz(ds.used / r), '-'];
    case 'usedbychildren': return [zsz(Math.max(0, Z.used(h, name) - ds.used / r - (ds.snaps || []).reduce((x, s) => x + (s.uniq || 0), 0))), '-'];
    case 'logicalused': case 'logicalreferenced': return [zsz(ds.used), '-'];
    case 'written': return [zsz(ds.mod ? 2.7 * MiB : 0), '-'];
    case 'version': return ['5', '-'];
    case 'utf8only': return ['off', '-'];
    case 'normalization': return ['none', '-'];
    case 'casesensitivity': return ['sensitive', '-'];
    case 'checksum': return ['on', 'default'];
    case 'aclmode': return ['discard', 'default'];
    case 'dnodesize': return ['legacy', 'default'];
    case 'secondarycache': return ['all', 'default'];
    case 'snapshot_count': return ['none', 'default'];
    default: { const [v, s] = Z.prop(h, name, k); return [String(v), s]; }
  }
}
function zParse(ref) { const m = String(ref || '').match(/^([^@]+)(?:@(.+))?$/); return m ? { ds: m[1], snap: m[2] || null } : { ds: '', snap: null }; }
const STREAM = '\u0001ZSTREAM ';
const ZFS_USAGE = 'usage: zfs command args ...\nwhere \'command\' is one of the following:\n\n\tversion\n\n\tcreate [-Pnpuv] [-o property=value] ... <filesystem>\n\tdestroy [-fnpRrv] <filesystem|volume>\n\tdestroy [-dnpRrv] <filesystem|volume>@<snap>[%<snap>][,...]\n\n\tsnapshot [-r] [-o property=value] ... <filesystem|volume>@<snap> ...\n\trollback [-rRf] <snapshot>\n\n\tlist [-Hp] [-r|-d max] [-o property[,...]] [-s property]...\n\t    [-S property]... [-t type[,...]] [filesystem|volume|snapshot] ...\n\n\tset <property=value> ... <filesystem|volume|snapshot> ...\n\tget [-rHp] [-d max] [-o "all" | field[,...]]\n\t    [-t type[,...]] [-s source[,...]]\n\t    <"all" | property[,...]> [filesystem|volume|snapshot|bookmark] ...\n\tinherit [-rS] <property> <filesystem|volume|snapshot> ...\n\n\tsend [-DLPbcehnpsVvw] [-i|-I snapshot]\n\t     [-R [-X dataset[,dataset]...]]     <snapshot>\n\treceive [-vMnsFhu] [-o <property>=<value>] ... [-x <property>] ...\n\t    <filesystem|volume|snapshot>\n\n\tdiff [-FHth] <snapshot> [snapshot|filesystem]';
B.zfs = (S, a, stdin, piped) => {
  const h = H(S), L = S.L, sub = a[0], rest = a.slice(1);
  if (!sub) return E(ZFS_USAGE, 2);
  zRefresh(S);
  const noDs = n => `cannot open '${n}': dataset does not exist`;
  switch (sub) {
    case 'version': return R('zfs-2.3.4-1\nzfs-kmod-2.3.4-1');
    case 'list': {
      const o = opts(rest, ['o', 't', 'd', 's']);
      const types = String(o.t || 'filesystem').split(','), withSnap = types.some(t => /^(snapshot|snap|all)$/.test(t)), withFs = types.some(t => /^(filesystem|all)$/.test(t));
      for (const n of o._) { const z = zParse(n); if (!Z.ds(h, z.ds) || (z.snap && !Z.ds(h, z.ds).snaps.some(s => s.name === z.snap))) return E(noDs(n), 1); }
      const items = [];
      for (const n of Object.keys(h.zfs.ds).sort()) {
        const inSel = !o._.length || o._.some(x => { const z = zParse(x); return !z.snap && (z.ds === n || ((o.r || o.d) && n.startsWith(z.ds + '/'))); });
        const explicit = o._.filter(x => zParse(x).snap && zParse(x).ds === n).map(x => zParse(x).snap);
        if (inSel && withFs) items.push({ name: n });
        if ((inSel && withSnap) || explicit.length) for (const s of Z.ds(h, n).snaps) if (!explicit.length || explicit.includes(s.name)) items.push({ name: n, snap: s.name });
      }
      const cols = String(o.o || 'name,used,avail,refer,mountpoint').split(',');
      const rows = items.map(it => cols.map(c => zGet(S, it.name, it.snap, c)[0]));
      ev(S, { t: 'zfs-list', snaps: withSnap });
      if (!rows.length) return R(o._.length ? '' : 'no datasets available');
      if (o.H) return R(rows.map(r => r.join('\t')).join('\n'));
      return R(table([cols.map(c => c.toUpperCase())].concat(rows), 2, cols.map((c, i) => ['used', 'avail', 'available', 'refer', 'referenced', 'quota', 'compressratio', 'written'].includes(c) ? i : -1).filter(i => i >= 0)));
    }
    case 'get': {
      const o = opts(rest, ['o', 't', 'd', 's']);
      const plist = String(o._[0] || ''), targets = o._.slice(1);
      if (!plist) return E('missing property argument\nusage:\n\tget [-rHp] [-d max] [-o "all" | field[,...]]\n\t    [-t type[,...]] [-s source[,...]]\n\t    <"all" | property[,...]> [filesystem|volume|snapshot|bookmark] ...', 2);
      const props = plist === 'all' ? ZPROPS : plist.split(',');
      for (const p of props) if (!ZPROPS.includes(p) && !['avail', 'refer', 'name'].includes(p)) return E(`bad property list: invalid property '${p}'\nusage:\n\tget [-rHp] [-d max] [-o "all" | field[,...]]`, 2);
      let refs = targets.length ? targets : Object.keys(h.zfs.ds).sort();
      if (o.r) refs = refs.flatMap(r => [r].concat(Object.keys(h.zfs.ds).filter(n => n.startsWith(zParse(r).ds + '/')).sort()));
      const rows = [];
      for (const r of refs) { const z = zParse(r); const ds = Z.ds(h, z.ds); if (!ds || (z.snap && !ds.snaps.some(s => s.name === z.snap))) return E(noDs(r), 1); for (const p of props) { const [v, s] = zGet(S, z.ds, z.snap, p); rows.push([r, p, v, s]); } }
      ev(S, { t: 'zfs-get', props });
      if (o.H) return R(rows.map(r => (o.o === 'value' ? [r[2]] : r).join('\t')).join('\n'));
      return R(table([['NAME', 'PROPERTY', 'VALUE', 'SOURCE']].concat(rows), 2));
    }
    case 'set': {
      const pairs = rest.filter(x => x.includes('=')), targets = rest.filter(x => !x.includes('='));
      if (!pairs.length || !targets.length) return E('missing property=value argument(s)\nusage:\n\tset <property=value> ... <filesystem|volume|snapshot> ...', 2);
      for (const t of targets) {
        const ds = Z.ds(h, t); if (!ds) return E(noDs(t), 1);
        for (const pr of pairs) { const i = pr.indexOf('='), e = zValidate(pr.slice(0, i), pr.slice(i + 1)); if (e) return E(`cannot set property for '${t}': ${e}`, 1); }
        for (const pr of pairs) {
          const i = pr.indexOf('='), k = pr.slice(0, i), v = pr.slice(i + 1); ds.props[k] = v;
          if (k === 'mountpoint') { h.mounts = h.mounts.filter(m => !(m.kind === 'zfs' && (m.ds === t || m.ds.startsWith(t + '/')))); Object.keys(h.zfs.ds).filter(n => n === t || n.startsWith(t + '/')).sort().forEach(n => Z.mount(L, S.host, n)); }
          if (k === 'atime') h.mounts.filter(m => m.ds === t).forEach(m => { m.opts = m.opts.replace(/relatime|noatime/, v === 'off' ? 'noatime' : 'relatime'); });
        }
        zHist(S, t.split('/')[0], 'zfs ' + a.join(' '));
        ev(S, { t: 'zfs-set', ds: t, pairs });
      }
      return R('');
    }
    case 'inherit': { const [k, t] = rest.filter(x => !x.startsWith('-')); const ds = Z.ds(h, t); if (!ds) return E(noDs(t), 1); delete ds.props[k]; return R(''); }
    case 'create': {
      const props = {}, args = []; let parents = false, nomount = false;
      for (let i = 0; i < rest.length; i++) { const x = rest[i]; if (x === '-o') { const pr = String(rest[++i] || ''), k = pr.slice(0, pr.indexOf('=')); props[k] = pr.slice(pr.indexOf('=') + 1); } else if (x === '-p') parents = true; else if (x === '-u') nomount = true; else args.push(x); }
      const name = args[0]; if (!name) return E('missing filesystem argument\nusage:\n\tcreate [-Pnpuv] [-o property=value] ... <filesystem>', 2);
      if (Z.ds(h, name)) return E(`cannot create '${name}': dataset already exists`, 1);
      if (!h.zfs.pools[name.split('/')[0]]) return E(`cannot create '${name}': no such pool '${name.split('/')[0]}'`, 1);
      for (const [k, v] of Object.entries(props)) { const e = zValidate(k, v); if (e) return E(`cannot create '${name}': ${e}`, 1); }
      const parent = name.slice(0, name.lastIndexOf('/'));
      if (!Z.ds(h, parent)) { if (!parents) return E(`cannot create '${name}': parent does not exist`, 1); const segs = name.split('/'); for (let k = 2; k < segs.length; k++) { const n = segs.slice(0, k).join('/'); if (!Z.ds(h, n)) Z.createDs(L, S.host, n, {}); } }
      Z.createDs(L, S.host, name, props, { nomount });
      zHist(S, name.split('/')[0], 'zfs ' + a.join(' '));
      ev(S, { t: 'zfs-create', ds: name, props });
      return R('');
    }
    case 'destroy': {
      const o = opts(rest, []), ref = o._[0], z = zParse(ref), ds = Z.ds(h, z.ds);
      if (!ds) return E(noDs(ref), 1);
      if (z.snap) {
        const names = z.snap.split(','); for (const sn of names) if (!ds.snaps.some(s => s.name === sn)) return E('could not find any snapshots to destroy; check snapshot names.', 1);
        if (o.n) return R(names.map(sn => `would destroy ${z.ds}@${sn}`).join('\n'));
        ds.snaps = ds.snaps.filter(s => !names.includes(s.name)); zHist(S, z.ds.split('/')[0], 'zfs ' + a.join(' ')); ev(S, { t: 'zfs-destroy', ds: z.ds, snap: z.snap });
        return R(o.v ? names.map(sn => `will destroy ${z.ds}@${sn}`).join('\n') : '');
      }
      const kids = Object.keys(h.zfs.ds).filter(n => n.startsWith(z.ds + '/'));
      if ((kids.length || ds.snaps.length) && !o.r && !o.R) return E(`cannot destroy '${z.ds}': filesystem has children\nuse '-r' to destroy the following datasets:\n` + kids.concat(ds.snaps.map(s => z.ds + '@' + s.name)).join('\n'), 1);
      if (!z.ds.includes('/')) return E(`cannot destroy '${z.ds}': operation does not apply to pools\nuse 'zfs destroy -r ${z.ds}' to destroy all datasets in the pool\nuse 'zpool destroy ${z.ds}' to destroy the pool itself`, 1);
      if (o.n) return R(kids.concat([z.ds]).map(n => `would destroy ${n}`).join('\n'));
      for (const n of kids.concat([z.ds])) { h.mounts = h.mounts.filter(m => !(m.kind === 'zfs' && m.ds === n)); delete h.zfs.ds[n]; }
      zHist(S, z.ds.split('/')[0], 'zfs ' + a.join(' ')); ev(S, { t: 'zfs-destroy', ds: z.ds });
      return R('');
    }
    case 'snapshot': case 'snap': {
      const o = opts(rest, ['o']);
      if (!o._.length) return E('missing snapshot argument\nusage:\n\tsnapshot [-r] [-o property=value] ... <filesystem|volume>@<snap> ...', 2);
      for (const ref of o._) {
        const z = zParse(ref); if (!z.snap) return E(`cannot create snapshot '${ref}': empty component or misplaced '@' or '#' delimiter in name`, 1);
        if (!/^[\w.:-]+$/.test(z.snap)) return E(`cannot create snapshot '${ref}': invalid character '${(z.snap.match(/[^\w.:-]/) || ['?'])[0]}' in name`, 1);
        const ds = Z.ds(h, z.ds); if (!ds) return E(`cannot open '${z.ds}': dataset does not exist\nusage:\n\tsnapshot [-r] [-o property=value] ... <filesystem|volume>@<snap> ...`, 2);
        const all = [z.ds].concat(o.r ? Object.keys(h.zfs.ds).filter(n => n.startsWith(z.ds + '/')) : []);
        for (const n of all) if (Z.ds(h, n).snaps.some(s => s.name === z.snap)) return E(`cannot create snapshot '${n}@${z.snap}': dataset already exists`, 1);
        for (const n of all) Z.snapshot(L, S.host, Z.ds(h, n), z.snap);
        zHist(S, z.ds.split('/')[0], 'zfs ' + a.join(' '));
        ev(S, { t: 'zfs-snap', ds: z.ds, snap: z.snap, r: !!o.r });
      }
      return R('');
    }
    case 'rollback': {
      const o = opts(rest, []), z = zParse(o._[0]), ds = Z.ds(h, z.ds);
      if (!ds || !z.snap || !ds.snaps.some(s => s.name === z.snap)) return E(noDs(o._[0] || ''), 1);
      const i = ds.snaps.findIndex(s => s.name === z.snap), later = ds.snaps.slice(i + 1);
      if (later.length && !o.r && !o.R) return E(`cannot rollback to '${o._[0]}': more recent snapshots or bookmarks exist\nuse '-r' to force deletion of the following snapshots and bookmarks:\n` + later.map(s => z.ds + '@' + s.name).join('\n'), 1);
      const sn = ds.snaps[i]; ds.files = clone(sn.files); ds.used = sn.used; ds.mod = false; ds.snaps = ds.snaps.slice(0, i + 1);
      zHist(S, z.ds.split('/')[0], 'zfs ' + a.join(' ')); ev(S, { t: 'zfs-rollback', ds: z.ds, snap: z.snap });
      return R('');
    }
    case 'diff': {
      const o = opts(rest, []), z1 = zParse(o._[0]), ds = Z.ds(h, z1.ds);
      if (!o._[0]) return E('must provide at least one snapshot name', 2);
      if (!z1.snap) return E(`Badly formed snapshot name ${o._[0]}`, 1);
      const s1 = ds && ds.snaps.find(s => s.name === z1.snap); if (!s1) return E(noDs(o._[0]), 1);
      const z2 = o._[1] ? zParse(o._[1]) : { ds: z1.ds, snap: null }; const B2 = z2.snap ? (ds.snaps.find(s => s.name === z2.snap) || {}).files : ds.files;
      if (!B2) return E(noDs(o._[1]), 1);
      const A = s1.files, mp = Z.mountpoint(h, z1.ds), out = [], dirs = new Set();
      for (const k of [...new Set(Object.keys(A).concat(Object.keys(B2)))].sort()) {
        const x = A[k], y = B2[k]; if (x && x.d && y && y.d) continue;
        let t = null; if (x && !y) t = '-'; else if (!x && y) t = '+'; else if (!x.d && (x.sz !== y.sz || x.c !== y.c)) t = 'M';
        if (!t) continue; out.push(`${t}\t${mp}/${k}`); if (k.includes('/')) dirs.add(k.slice(0, k.lastIndexOf('/'))); else dirs.add('');
      }
      dirs.forEach(dd => out.push(`M\t${mp}${dd ? '/' + dd : ''}`));
      ev(S, { t: 'zfs-diff', ds: z1.ds, snap: z1.snap });
      return R(out.sort((p, q) => p.slice(2).localeCompare(q.slice(2))).join('\n'));
    }
    case 'send': {
      const o = opts(rest, ['i', 'I', 'X']), z = zParse(o._[0]), ds = Z.ds(h, z.ds);
      if (!o._[0]) return E('missing snapshot argument\nusage:\n\tsend [-DLPbcehnpsVvw] [-i|-I snapshot]\n\t     [-R [-X dataset[,dataset]...]]     <snapshot>', 2);
      if (!z.snap) return E(`Error: Unsupported flag with filesystem or bookmark.\ncannot send '${o._[0]}': operation not supported on this type of dataset`, 1);
      const sn = ds && ds.snaps.find(s => s.name === z.snap); if (!sn) return E(noDs(o._[0]), 1);
      let from = null; const fromRef = o.i || o.I;
      if (fromRef) { const fz = zParse(fromRef.startsWith('@') ? z.ds + fromRef : fromRef); from = ds.snaps.find(s => s.name === fz.snap); if (!from || fz.ds !== z.ds) return E(`cannot send '${o._[0]}': incremental source (${fromRef}) does not exist`, 1); if (ds.snaps.indexOf(from) >= ds.snaps.indexOf(sn)) return E(`cannot send '${o._[0]}': not an earlier snapshot from the same fs`, 1); }
      let bytes = sn.used; if (from) { bytes = 312 * KiB; for (const [k, f] of Object.entries(sn.files)) { const p = from.files[k]; if (!f.d && (!p || p.sz !== f.sz || p.c !== f.c)) bytes += f.sz || 0; } }
      const est = `${from ? 'incremental' : 'full'} send of ${o._[0]}${from ? ` from @${from.name}` : ''} estimated size is ${zsz(bytes)}\ntotal estimated size is ${zsz(bytes)}`;
      if (o.n) return R(o.v || o.P ? est : '');
      if (!piped) return E('Error: Stream can not be written to a terminal.\nYou must redirect standard output.', 1);
      ev(S, { t: 'zfs-send', ds: z.ds, snap: z.snap, from: from && from.name, bytes });
      return { out: STREAM + JSON.stringify({ src: S.host, ds: z.ds, snap: z.snap, from: from && from.name, bytes }) + '\n', err: o.v ? est : '', code: 0 };
    }
    case 'receive': case 'recv': {
      const o = opts(rest, ['o', 'x']); const tgt0 = o._[0];
      if (!tgt0) return E('missing snapshot argument\nusage:\n\treceive [-vMnsFhu] [-o <property>=<value>] ... [-x <property>] ...\n\t    <filesystem|volume|snapshot>', 2);
      const sIn = stdin || '';
      if (!sIn.startsWith(STREAM)) return E('cannot receive: failed to read from stream', 1);
      const st = JSON.parse(sIn.slice(STREAM.length).split('\n')[0]), srcH = L.h[st.src], sds = srcH && Z.ds(srcH, st.ds), sn = sds && sds.snaps.find(x => x.name === st.snap);
      if (!sn) return E('cannot receive: invalid stream (bad magic number)', 1);
      const tgtName = o.e ? tgt0 + '/' + st.ds.split('/').pop() : zParse(tgt0).ds;
      const speed = st.src === S.host ? 600 * MiB : 112 * MiB, secs = Math.max(1, st.bytes / speed);
      let tds = Z.ds(h, tgtName);
      const fin = () => { tds.files = clone(sn.files); tds.used = sn.used; tds.snaps.push({ name: sn.name, t: sn.t, guid: sn.guid, files: clone(sn.files), used: sn.used, uniq: 0, txg: sn.txg }); tds.mod = false; tds.recvFrom = st.src + ':' + st.ds; zHist(S, tgtName.split('/')[0], 'zfs receive ' + rest.join(' ')); ev(S, { t: 'zfs-recv', ds: tgtName, snap: sn.name, guid: sn.guid, from: st.from, src: st.src + ':' + st.ds }); };
      const verbose = kind => o.v ? `receiving ${kind} stream of ${st.ds}@${sn.name} into ${tgtName}@${sn.name}\nreceived ${zsz(st.bytes)} stream in ${secs.toFixed(2)} seconds (${zsz(speed)}/sec)` : '';
      if (!st.from) {
        if (tds && !o.F) return E(`cannot receive new filesystem stream: destination '${tgtName}' exists\nmust specify -F to overwrite it`, 1);
        const parent = tgtName.slice(0, tgtName.lastIndexOf('/'));
        if (!tgtName.includes('/')) return E('cannot receive new filesystem stream: destination is a pool; use -d or -e', 1);
        if (!Z.ds(h, parent)) return E(`cannot receive new filesystem stream: parent of '${tgtName}' does not exist`, 1);
        if (tds) tds.snaps = []; else tds = Z.createDs(L, S.host, tgtName, {}, { nomount: !!o.u });
        fin();
        return { out: '', err: verbose('full'), code: 0, dt: secs };
      }
      if (!tds) return E(`cannot receive incremental stream: destination '${tgtName}' does not exist`, 1);
      const fromSn = sds.snaps.find(x => x.name === st.from), last = tds.snaps[tds.snaps.length - 1];
      if (!last || !fromSn || last.guid !== fromSn.guid) return E(`cannot receive incremental stream: most recent snapshot of ${tgtName} does not\nmatch incremental source`, 1);
      if (tds.mod && !o.F) return E(`cannot receive incremental stream: destination ${tgtName} has been modified\nsince most recent snapshot`, 1);
      fin();
      return { out: '', err: verbose('incremental'), code: 0, dt: secs };
    }
    case 'mount': { if (rest.includes('-a') || !rest.length) { Object.keys(h.zfs.ds).forEach(n => Z.mount(L, S.host, n)); return R(rest.length ? '' : h.mounts.filter(m => m.kind === 'zfs').map(m => `${m.ds.padEnd(28)} ${m.dir}`).join('\n')); } if (!Z.ds(h, rest[0])) return E(noDs(rest[0]), 1); if (h.mounts.some(m => m.ds === rest[0])) return E(`cannot mount '${rest[0]}': filesystem already mounted`, 1); Z.mount(L, S.host, rest[0]); return R(''); }
    case 'unmount': case 'umount': { const n = rest.filter(x => !x.startsWith('-'))[0]; const m = h.mounts.find(x => x.kind === 'zfs' && (x.ds === n || x.dir === n)); if (!m) return E(`cannot unmount '${n}': not currently mounted`, 1); if (S.cwd === m.dir || S.cwd.startsWith(m.dir + '/')) return E(`cannot unmount '${m.dir}': pool or dataset is busy`, 1); h.mounts.splice(h.mounts.indexOf(m), 1); return R(''); }
    default: return E(`unrecognized command '${sub}'\n${ZFS_USAGE}`, 2);
  }
};

// =====================================================================================  aide Linux
B.help = S => R([`Commandes disponibles sur ${S.host} (Debian 13, bash 5.2) :`,
  '  Fichiers  : ls cd pwd cat head tail grep awk cut sort wc tee sed touch mkdir rm cp mv chmod du stat',
  '  Disques   : lsblk blkid wipefs fdisk -l smartctl dmesg blockdev',
  '  RAID      : mdadm cat /proc/mdstat update-initramfs',
  '  LVM       : pvcreate pvs pvdisplay vgcreate vgextend vgs vgdisplay lvcreate lvs lvdisplay lvextend lvremove lvconvert lvchange vgchange',
  '  Systèmes de fichiers : mkfs.xfs mkfs.ext4 xfs_growfs xfs_info xfs_admin resize2fs e2fsck mount umount findmnt df',
  '  Services  : systemctl journalctl',
  '  Réseau    : ip ping ssh rsync showmount' + (H(S).nfs ? ' exportfs' : ''),
  '  Mesure    : fio',
  ONLY.targetcli.includes(S.host) ? '  iSCSI (cible) : targetcli (mode interactif ou chemin + commande)' : '',
  ONLY.iscsiadm.includes(S.host) ? '  iSCSI (initiateur) : iscsiadm multipath multipathd' : '',
  ONLY.zfs.includes(S.host) ? '  ZFS       : zpool zfs' : '',
  'Tab complète les commandes et les chemins ; ↑ ↓ parcourent l\'historique.'].filter(Boolean).join('\n'));

// =====================================================================================  Windows Server 2025 : PowerShell 5.1
const PS = ST.ps = {};
const WD = (L) => L.win;
const ACCOUNTS = /^(AURORA\\(GG-[\w-]+|Admins du domaine|Utilisateurs du domaine|Domain Admins|Domain Users|svc-[\w-]+)|BUILTIN\\Administrators|BUILTIN\\Administrateurs|Everyone|Tout le monde|NT AUTHORITY\\Authenticated Users|Authenticated Users|CREATOR OWNER)$/i;
PS.prompt = S => `PS ${S.cwd}> `;
function psTok(line) { // jetons PowerShell : chaînes, blocs { }, opérateurs | ; , =
  const out = []; let i = 0;
  while (i < line.length) {
    const c = line[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') break;
    if (c === "'" || c === '"') { let j = i + 1, s = ''; while (j < line.length && line[j] !== c) { if (c === '"' && line[j] === '`') { s += line[j + 1]; j += 2; continue; } s += line[j++]; } out.push({ s, q: c }); i = j + 1; continue; }
    if (c === '{') { let d = 0, j = i; for (; j < line.length; j++) { if (line[j] === '{') d++; if (line[j] === '}' && --d === 0) break; } out.push({ block: line.slice(i + 1, j).trim() }); i = j + 1; continue; }
    if (c === '|' || c === ';' || c === ',') { out.push({ op: c }); i++; continue; }
    if (c === '=' && !out.length) { out.push({ op: '=' }); i++; continue; }
    let j = i; while (j < line.length && !/[\s|;,]/.test(line[j]) && !(line[j] === '=' && out.length === 1 && out[0].s && out[0].s.startsWith('$') && j === i)) j++;
    const w = line.slice(i, j);
    if (/^\$\w+$/.test(w) && line.slice(j).trim().startsWith('=') && !out.length) { out.push({ s: w, v: true }); i = j; const k = line.indexOf('=', j); out.push({ op: '=' }); i = k + 1; continue; }
    out.push({ s: w }); i = j;
  }
  return out;
}
function psVal(S, t) {
  if (t.block != null) return { block: t.block };
  if (t.q) return t.q === '"' ? t.s.replace(/\$(\w+)/g, (m, n) => S.vars[n.toLowerCase()] != null ? String(S.vars[n.toLowerCase()]) : '') : t.s;
  const w = t.s;
  if (/^\$true$/i.test(w)) return true; if (/^\$false$/i.test(w)) return false; if (/^\$null$/i.test(w)) return null;
  if (/^\$\w+$/.test(w)) return S.vars[w.slice(1).toLowerCase()];
  const m = w.match(/^(\d+(?:\.\d+)?)(KB|MB|GB|TB)?$/i); if (m) return +m[1] * ({ KB: KiB, MB: MiB, GB: GiB, TB: TiB }[(m[2] || '').toUpperCase()] || 1);
  return w;
}
function psErr(cmd, msg, line, cat, fq) {
  return `${cmd} : ${msg}\nAt line:1 char:1\n+ ${line}\n+ ${'~'.repeat(Math.min(80, Math.max(3, line.length)))}\n    + CategoryInfo          : ${cat || `NotSpecified: (:) [${cmd}], CimException`}\n    + FullyQualifiedErrorId : ${fq && /,/.test(fq) ? fq : (fq || 'HRESULT 0x80070057') + ',' + cmd}`;
}
// ---------------------------------------------------------------------------------- objets et vues
const psSize = b => b == null ? '' : wsz(b);
function diskObj(L, d) { return { _t: 'Disk', Number: d.num, FriendlyName: d.name, SerialNumber: d.serial, HealthStatus: d.health, OperationalStatus: d.online ? 'Online' : 'Offline', Size: d.size, PartitionStyle: d.style, IsOffline: !d.online, IsReadOnly: d.ro, IsBoot: d.boot, IsSystem: !!d.sys, BusType: d.bus, NumberOfPartitions: (d.parts || []).length, OfflineReason: d.online ? null : (d.dup ? 'Redundant Path' : 'Policy'), _d: d }; }
function volObj(v) { return { _t: 'Volume', DriveLetter: v.letter, FriendlyName: v.label, FileSystemType: v.fs, DriveType: 'Fixed', HealthStatus: 'Healthy', OperationalStatus: 'OK', SizeRemaining: v.free, Size: v.size, AllocationUnitSize: v.au || 4096, _v: v }; }
function partObj(dk, p) { return { _t: 'Partition', DiskNumber: dk.num, PartitionNumber: p.num, DriveLetter: p.letter || '', Offset: p.off, Size: p.size, Type: p.type, _dk: dk, _p: p }; }
const VIEWS = {
  Disk: { kind: 'table', cols: [['Number', o => o.Number, 1], ['Friendly Name', o => o.FriendlyName.length > 34 ? o.FriendlyName.slice(0, 31) + '...' : o.FriendlyName], ['Serial Number', o => String(o.SerialNumber).slice(0, 15)], ['HealthStatus', o => o.HealthStatus], ['OperationalStatus', o => o.OperationalStatus], ['Total Size', o => psSize(o.Size), 1], ['Partition Style', o => o.PartitionStyle]] },
  Volume: { kind: 'table', cols: [['DriveLetter', o => o.DriveLetter], ['FriendlyName', o => o.FriendlyName], ['FileSystemType', o => o.FileSystemType], ['DriveType', o => o.DriveType], ['HealthStatus', o => o.HealthStatus], ['OperationalStatus', o => o.OperationalStatus], ['SizeRemaining', o => psSize(o.SizeRemaining), 1], ['Size', o => psSize(o.Size), 1]] },
  Partition: { kind: 'table', head: o => `\n   DiskPath: \\\\?\\scsi#disk&ven_lio-org&prod_${String(o._dk.name).split(' ')[1] || 'disk'}#1&1c121344&0&000000#{53f56307-b6bf-11d0-94f2-00a0c91efb8b}\n`, cols: [['PartitionNumber', o => o.PartitionNumber], ['DriveLetter', o => o.DriveLetter], ['Offset', o => o.Offset, 1], ['Size', o => psSize(o.Size), 1], ['Type', o => o.Type]] },
  Service: { kind: 'table', cols: [['Status', o => o.Status], ['Name', o => o.Name], ['DisplayName', o => o.DisplayName]] },
  SmbShare: { kind: 'table', cols: [['Name', o => o.Name], ['ScopeName', o => o.ScopeName], ['Path', o => o.Path], ['Description', o => o.Description]] },
  SmbShareAccess: { kind: 'table', cols: [['Name', o => o.Name], ['ScopeName', o => o.ScopeName], ['AccountName', o => o.AccountName], ['AccessControlType', o => o.AccessControlType], ['AccessRight', o => o.AccessRight]] },
  IscsiTarget: { kind: 'table', cols: [['IsConnected', o => show(o.IsConnected), 1], ['NodeAddress', o => o.NodeAddress], ['PSComputerName', () => '']] },
  Feature: { kind: 'table', cols: [['Display Name', o => `[${o.Installed ? 'X' : ' '}] ${o.DisplayName}`], ['Name', o => o.Name], ['Install State', o => o.InstallState, 1]] },
  ClaimSettings: { kind: 'table', cols: [['Name', o => o.Name], ['Value', o => show(o.Value)]] },
};
function fmtTable(objs, cols) {
  const rows = objs.map(o => cols.map(c => { const v = c[1](o); return v == null ? '' : typeof v === 'boolean' ? (v ? 'True' : 'False') : String(v); }));
  const w = cols.map((c, i) => Math.max(c[0].length, ...rows.map(r => r[i].length)));
  const fmt = r => r.map((x, i) => cols[i][2] ? x.padStart(w[i]) : (i === r.length - 1 ? x : x.padEnd(w[i]))).join(' ').replace(/\s+$/, '');
  return '\n' + [fmt(cols.map(c => c[0])), fmt(cols.map((c, i) => '-'.repeat(c[0].length).padEnd(cols[i][2] ? 0 : 0))), ...rows.map(fmt)].join('\n') + '\n';
}
function propsOf(o) { return Object.keys(o).filter(k => !k.startsWith('_')); }
function show(v) { return v == null ? '' : typeof v === 'boolean' ? (v ? 'True' : 'False') : Array.isArray(v) ? '{' + v.join(', ') + '}' : String(v); }
function fmtList(objs, props) { return '\n' + objs.map(o => { const ks = props || propsOf(o), w = Math.max(...ks.map(k => k.length)); return ks.map(k => `${k.padEnd(w)} : ${show(o[k])}`).join('\n'); }).join('\n\n') + '\n'; }
function psFormat(objs) {
  if (!objs.length) return '';
  if (objs.every(o => typeof o !== 'object' || o === null)) return objs.map(show).join('\n');
  const t = objs[0]._t, V = VIEWS[t];
  if (V && objs.every(o => o._t === t)) { const head = V.head ? V.head(objs[0]) : ''; return head + fmtTable(objs, V.cols); }
  const ks = propsOf(objs[0]);
  if (ks.length <= 4 && !objs[0]._list) return fmtTable(objs, ks.map(k => [k, o => show(o[k]), typeof objs[0][k] === 'number']));
  return fmtList(objs);
}
// ---------------------------------------------------------------------------------- évaluation d'un filtre Where-Object
function psCond(S, expr, o) {
  const m = String(expr).trim().match(/^\$_\.(\w+)\s+-(eq|ne|like|notlike|gt|lt|ge|le|match)\s+(.+)$/i) || String(expr).trim().match(/^(\w+)\s+-(eq|ne|like|notlike|gt|lt|ge|le|match)\s+(.+)$/i);
  if (!m) return true;
  let v = m[3].trim().replace(/^['"]|['"]$/g, ''); const a = o[Object.keys(o).find(k => k.toLowerCase() === m[1].toLowerCase())];
  if (/^\$true$/i.test(v)) v = true; else if (/^\$false$/i.test(v)) v = false; else if (/^\d+$/.test(v)) v = +v;
  const s = x => String(x).toLowerCase();
  switch (m[2].toLowerCase()) {
    case 'eq': return typeof v === 'boolean' ? a === v : s(a) === s(v);
    case 'ne': return typeof v === 'boolean' ? a !== v : s(a) !== s(v);
    case 'like': return new RegExp('^' + s(v).replace(/[.+^$()|\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(s(a));
    case 'notlike': return !new RegExp('^' + s(v).replace(/[.+^$()|\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(s(a));
    case 'match': return new RegExp(v, 'i').test(String(a));
    case 'gt': return +a > +v; case 'lt': return +a < +v; case 'ge': return +a >= +v; case 'le': return +a <= +v;
  }
  return true;
}
// ---------------------------------------------------------------------------------- cmdlets
const sw = 's', vl = 'v';
const COMMON = { Confirm: sw, Force: sw, Verbose: sw, WhatIf: sw, ErrorAction: vl, CimSession: vl, ThrottleLimit: vl, AsJob: sw };
const CM = {};
function cm(name, params, pos, fn) { CM[name.toLowerCase()] = { name, p: Object.assign({}, params, COMMON), pos: pos || [], fn }; }
const ALI = { ls: 'get-childitem', dir: 'get-childitem', gci: 'get-childitem', cls: 'clear-host', clear: 'clear-host', where: 'where-object', '?': 'where-object', select: 'select-object', ft: 'format-table', fl: 'format-list', sort: 'sort-object', cd: 'set-location', sl: 'set-location', echo: 'write-output', md: 'mkdir', gsv: 'get-service', sasv: 'start-service' };
function svcObj(W, n) { const s = W.svc[n]; return { _t: 'Service', Status: s.status, Name: n, DisplayName: s.disp, StartType: s.start }; }
function findSvc(W, n) { return Object.keys(W.svc).find(k => k.toLowerCase() === String(n || '').toLowerCase() || W.svc[k].disp.toLowerCase() === String(n || '').toLowerCase()); }
cm('Get-Service', { Name: vl, DisplayName: vl }, ['Name'], (S, P) => { const W = WD(S.L); if (!P.Name) return { objs: Object.keys(W.svc).map(n => svcObj(W, n)) }; const n = findSvc(W, P.Name); if (!n) return { err: `Cannot find any service with service name '${P.Name}'.`, cat: `ObjectNotFound: (${P.Name}:String) [Get-Service], ServiceCommandException`, fq: 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.GetServiceCommand' }; ev(S, { t: 'ps-svc', svc: n }); return { objs: [svcObj(W, n)] }; });
cm('Set-Service', { Name: vl, StartupType: vl, Status: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findSvc(W, P.Name); if (!n) return { err: `Service ${P.Name} was not found on computer '.'.`, cat: `ObjectNotFound: (.:String) [Set-Service], InvalidOperationException` }; if (P.StartupType) { if (!/^(Automatic|Manual|Disabled|AutomaticDelayedStart)$/i.test(P.StartupType)) return { err: `Cannot bind parameter 'StartupType'. Cannot convert value "${P.StartupType}" to type "System.ServiceProcess.ServiceStartMode". Error: "Unable to match the identifier name ${P.StartupType} to a valid enumerator name. Specify one of the following enumerator names and try again:\nBoot, System, Automatic, Manual, Disabled"`, cat: 'InvalidArgument: (:) [Set-Service], ParameterBindingException' }; W.svc[n].start = P.StartupType.replace(/^./, c => c.toUpperCase()); } if (P.Status) W.svc[n].status = /run/i.test(P.Status) ? 'Running' : 'Stopped'; ev(S, { t: 'ps-set-service', svc: n }); return {}; });
for (const [v, st] of [['Start', 'Running'], ['Stop', 'Stopped'], ['Restart', 'Running']]) cm(v + '-Service', { Name: vl, DisplayName: vl, PassThru: sw }, ['Name'], (S, P) => { const W = WD(S.L), n = findSvc(W, P.Name || P.DisplayName); if (!n) return { err: `Cannot find any service with service name '${P.Name}'.`, cat: `ObjectNotFound: (${P.Name}:String) [${v}-Service], ServiceCommandException` }; if (v === 'Start' && W.svc[n].start === 'Disabled') return { err: `Service '${W.svc[n].disp} (${n})' cannot be started due to the following error: Cannot start service ${n} on computer '.'.`, cat: `OpenError: (System.ServiceProcess.ServiceController:ServiceController) [Start-Service], ServiceCommandException` }; W.svc[n].status = st; ev(S, { t: 'ps-svc-' + v.toLowerCase(), svc: n }); return { text: v === 'Start' ? `WARNING: Waiting for service '${W.svc[n].disp} (${n})' to start...` : '', objs: P.PassThru ? [svcObj(W, n)] : [] }; });
cm('Get-WindowsFeature', { Name: vl }, ['Name'], (S, P) => { const W = WD(S.L); const F = [{ _t: 'Feature', DisplayName: 'File and Storage Services', Name: 'FileAndStorage-Services', Installed: true, InstallState: 'Installed' }, { _t: 'Feature', DisplayName: 'Multipath I/O', Name: 'Multipath-IO', Installed: W.mpio.installed, InstallState: W.mpio.installed ? 'Installed' : 'Available' }, { _t: 'Feature', DisplayName: 'SMB 1.0/CIFS File Sharing Support', Name: 'FS-SMB1', Installed: false, InstallState: 'Available' }]; return { objs: F.filter(f => !P.Name || new RegExp('^' + String(P.Name).replace(/\*/g, '.*') + '$', 'i').test(f.Name)) }; });
cm('Install-WindowsFeature', { Name: vl, IncludeManagementTools: sw, Restart: sw }, ['Name'], (S, P) => { const W = WD(S.L); if (!/^Multipath-IO$/i.test(P.Name || '')) return { err: `ArgumentNotValid: Role, role service, or feature not found: '${P.Name}'.`, cat: 'InvalidArgument: (:) [Install-WindowsFeature], Exception' }; const was = W.mpio.installed; W.mpio.installed = true; return { objs: [{ Success: true, 'Restart Needed': was ? 'No' : 'Yes', 'Exit Code': was ? 'NoChangeNeeded' : 'SuccessRestartRequired', 'Feature Result': was ? '{}' : '{Multipath I/O}' }] }; });
cm('Get-MSDSMAutomaticClaimSettings', {}, [], S => { const W = WD(S.L); ev(S, { t: 'ps-mpio-claim' }); return { objs: [{ _t: 'ClaimSettings', Name: 'SAS', Value: false }, { _t: 'ClaimSettings', Name: 'iSCSI', Value: !!W.mpio.claim }] }; });
cm('Enable-MSDSMAutomaticClaim', { BusType: vl }, ['BusType'], (S, P) => { const W = WD(S.L); if (!/^(iSCSI|SAS)$/i.test(P.BusType || '')) return { err: `Cannot validate argument on parameter 'BusType'. The argument "${P.BusType}" does not belong to the set "iSCSI,SAS" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Enable-MSDSMAutomaticClaim], ParameterBindingValidationException' }; const was = W.mpio.claim; W.mpio.claim = true; return { text: was ? '' : 'WARNING: The changes will take effect after the computer is restarted.' }; });
cm('Get-MSDSMGlobalDefaultLoadBalancePolicy', {}, [], S => ({ objs: [WD(S.L).mpio.lb || 'None'] }));
cm('Set-MSDSMGlobalDefaultLoadBalancePolicy', { Policy: vl }, ['Policy'], (S, P) => { if (!/^(None|FOO|RR|LQD|LB)$/i.test(P.Policy || '')) return { err: `Cannot validate argument on parameter 'Policy'. The argument "${P.Policy}" does not belong to the set "None,FOO,RR,LQD,LB" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Set-MSDSMGlobalDefaultLoadBalancePolicy], ParameterBindingValidationException' }; WD(S.L).mpio.lb = P.Policy.toUpperCase(); return {}; });
cm('Get-MPIOSetting', {}, [], () => ({ objs: [{ _list: true, PathVerificationState: 'Disabled', PathVerificationPeriod: 30, PDORemovePeriod: 20, RetryCount: 3, RetryInterval: 1, UseCustomPathRecoveryTime: 'Disabled', CustomPathRecoveryTime: 40, DiskTimeoutValue: 60 }] }));
// ---------------------------------------------------------------------------------- iSCSI côté Windows
const LIOH = 'stor01';
function needIscsi(S, cmd) { const W = WD(S.L); return W.svc.MSiSCSI.status !== 'Running' ? { err: 'The Microsoft iSCSI initiator service has not been started.', cat: `NotSpecified: (MSFT_iSCSITargetPortal:ROOT/Microsoft/...TargetPortal) [${cmd}], CimException`, fq: 'HRESULT 0x80070426' } : null; }
function winReach(W, ip) { return W.ips.some(x => x.split('.').slice(0, 3).join('.') === ip.split('.').slice(0, 3).join('.')); }
function portalObj(W, p) { return { _list: true, InitiatorInstanceName: p.init ? 'ROOT\\ISCSIPRT\\0000_0' : '', InitiatorPortalAddress: p.init || '', IsDataDigest: false, IsHeaderDigest: false, TargetPortalAddress: p.addr, TargetPortalPortNumber: 3260, PSComputerName: '' }; }
function discovered(S) { const W = WD(S.L), T = S.L.h[LIOH].lio, set = new Set(); for (const p of W.portals) ST.lio.listening(T, p.addr).forEach(x => set.add(x.iqn)); return [...set]; }
function sessObj(W, c) { return { _list: true, AuthenticationType: c.auth ? 'ONEWAYCHAP' : 'NONE', InitiatorInstanceName: 'ROOT\\ISCSIPRT\\0000_0', InitiatorNodeAddress: W.iqn, InitiatorPortalAddress: c.init || '0.0.0.0', InitiatorSideIdentifier: '400001370' + String(c.sid).padStart(3, '0'), IsConnected: true, IsDataDigest: false, IsDiscovered: true, IsHeaderDigest: false, IsPersistent: !!c.persistent, NumberOfConnections: 1, SessionIdentifier: `ffffe30d1c8b2010-400001370000${String(c.sid).padStart(4, '0')}`, TargetNodeAddress: c.target, TargetSideIdentifier: '0' + c.sid + '00', PSComputerName: '' }; }
cm('New-IscsiTargetPortal', { TargetPortalAddress: vl, TargetPortalPortNumber: vl, InitiatorPortalAddress: vl, InitiatorInstanceName: vl, AuthenticationType: vl, ChapUsername: vl, ChapSecret: vl }, ['TargetPortalAddress'], (S, P) => {
  const W = WD(S.L), e = needIscsi(S, 'New-IscsiTargetPortal'); if (e) return e;
  const ip = P.TargetPortalAddress; if (!ip) return { err: 'Cannot process command because of one or more missing mandatory parameters: TargetPortalAddress.', cat: 'InvalidArgument: (:) [New-IscsiTargetPortal], ParameterBindingException', fq: 'MissingMandatoryParameter' };
  if (P.InitiatorPortalAddress && !W.ips.includes(P.InitiatorPortalAddress)) return { err: 'The specified initiator portal address is not valid.', fq: 'HRESULT 0xefff0013' };
  const T = S.L.h[LIOH].lio;
  if (!winReach(W, ip) || !ST.lio.listening(T, ip).length) return { err: 'Connection Failed.', fq: 'HRESULT 0xefff0003' };
  if (W.portals.some(p => p.addr === ip)) return { err: 'The target portal already exists.', fq: 'HRESULT 0xefff0033' };
  const p = { addr: ip, init: P.InitiatorPortalAddress || '' }; W.portals.push(p);
  ev(S, { t: 'win-portal', ip });
  return { objs: [portalObj(W, p)] };
});
cm('Get-IscsiTargetPortal', {}, [], S => ({ objs: WD(S.L).portals.map(p => portalObj(WD(S.L), p)) }));
cm('Remove-IscsiTargetPortal', { TargetPortalAddress: vl }, ['TargetPortalAddress'], (S, P) => { const W = WD(S.L); W.portals = W.portals.filter(p => p.addr !== P.TargetPortalAddress); return {}; });
cm('Update-IscsiTarget', { NodeAddress: vl }, [], () => ({}));
cm('Get-IscsiTarget', { NodeAddress: vl }, [], S => { const W = WD(S.L), e = needIscsi(S, 'Get-IscsiTarget'); if (e) return e; ev(S, { t: 'win-targets' }); return { objs: discovered(S).map(iqn => ({ _t: 'IscsiTarget', IsConnected: W.conns.some(c => c.target === iqn), NodeAddress: iqn })) }; });
cm('Connect-IscsiTarget', { NodeAddress: vl, TargetPortalAddress: vl, TargetPortalPortNumber: vl, InitiatorPortalAddress: vl, IsMultipathEnabled: vl, IsPersistent: vl, AuthenticationType: vl, ChapUsername: vl, ChapSecret: vl, InitiatorInstanceName: vl }, ['NodeAddress'], (S, P) => {
  const W = WD(S.L), L = S.L, e = needIscsi(S, 'Connect-IscsiTarget'); if (e) return e;
  const iqn = P.NodeAddress; if (!iqn) return { err: 'Cannot process command because of one or more missing mandatory parameters: NodeAddress.', cat: 'InvalidArgument: (:) [Connect-IscsiTarget], ParameterBindingException', fq: 'MissingMandatoryParameter' };
  if (!discovered(S).includes(iqn)) return { err: 'The target name is not found or is marked as hidden from login.', fq: 'HRESULT 0xefff003c' };
  const ip = P.TargetPortalAddress || W.portals[0].addr;
  if (W.conns.some(c => c.target === iqn && c.portal === ip)) return { err: 'The target has already been logged in via an iSCSI session.', fq: 'HRESULT 0xefff003f' };
  if (!winReach(W, ip)) return { err: 'Connection Failed.', fq: 'HRESULT 0xefff0003' };
  const auth = /chap/i.test(P.AuthenticationType || '') ? { method: 'CHAP', user: P.ChapUsername || W.iqn, pass: P.ChapSecret } : { method: 'None' };
  if (auth.pass && (auth.pass.length < 12 || auth.pass.length > 16)) return { err: 'The CHAP secret is invalid.', fq: 'HRESULT 0xefff0015' };
  const r = ST.lio.login(L, LIOH, iqn, ip, { iqn: W.iqn, auth });
  if (r.err) return { err: r.err === 'auth' ? 'Authentication Failure.' : r.err === 'notfound' ? 'The target name is not found or is marked as hidden from login.' : 'Connection Failed.', fq: r.err === 'auth' ? 'HRESULT 0xefff0024' : 'HRESULT 0xefff0003' };
  const c = { target: iqn, portal: ip, init: P.InitiatorPortalAddress || W.ips.find(x => winReach({ ips: [x] }, ip)), mpio: P.IsMultipathEnabled === true, persistent: P.IsPersistent === true, luns: r.luns, sid: W.conns.length + 1, auth: auth.method === 'CHAP' };
  W.conns.push(c);
  ev(S, { t: 'win-connect', iqn, portal: ip, mpio: c.mpio, persistent: c.persistent });
  return { objs: [sessObj(W, c)] };
});
cm('Disconnect-IscsiTarget', { NodeAddress: vl, SessionIdentifier: vl }, ['NodeAddress'], (S, P) => { const W = WD(S.L); const n = W.conns.length; W.conns = W.conns.filter(c => !(c.target === P.NodeAddress)); if (n === W.conns.length) return { err: 'The session does not exist.', fq: 'HRESULT 0xefff0040' }; return {}; });
cm('Get-IscsiSession', {}, [], S => { const W = WD(S.L); ev(S, { t: 'win-sessions' }); return { objs: W.conns.map(c => sessObj(W, c)) }; });
cm('Get-IscsiConnection', {}, [], S => ({ objs: WD(S.L).conns.map(c => ({ _list: true, ConnectionIdentifier: `ffffe30d1c8b2010-${c.sid}`, InitiatorAddress: c.init, InitiatorPortNumber: 51000 + c.sid, TargetAddress: c.portal, TargetPortNumber: 3260, PSComputerName: '' })) }));
cm('Register-IscsiSession', { SessionIdentifier: vl, IsMultipathEnabled: vl }, [], S => { WD(S.L).conns.forEach(c => { c.persistent = true; }); return {}; });
// ---------------------------------------------------------------------------------- disques, partitions, volumes
function getDisk(S, n) { return ST.win.disks(S.L).find(d => d.num === +n) || null; }
const noDisk = (cmd, n) => ({ err: `No MSFT_Disk objects found with property 'Number' equal to '${n}'.  Verify the value of the property and retry.`, cat: `ObjectNotFound: (${n}:UInt32) [${cmd}], CimJobException`, fq: `CmdletizationQuery_NotFound_Number,${cmd}` });
cm('Get-Disk', { Number: vl, FriendlyName: vl, SerialNumber: vl, UniqueId: vl }, ['Number'], (S, P) => { const ds = ST.win.disks(S.L); ev(S, { t: 'win-getdisk' }); if (P.Number != null) { const d = ds.find(x => x.num === +P.Number); return d ? { objs: [diskObj(S.L, d)] } : noDisk('Get-Disk', P.Number); } return { objs: ds.map(d => diskObj(S.L, d)) }; });
cm('Set-Disk', { Number: vl, IsOffline: vl, IsReadOnly: vl, InputObject: vl }, ['Number'], (S, P, inp) => {
  const d = inp && inp[0] && inp[0]._d ? inp[0]._d : getDisk(S, P.Number); if (!d) return noDisk('Set-Disk', P.Number);
  if (d.sys) return { err: 'The requested access path is already in use.', fq: 'StorageWMI 42002' };
  if (d.dup && P.IsOffline === false) return { err: 'The disk is a redundant path to a disk that is already online. Enable MPIO to aggregate paths.', fq: 'StorageWMI 40001' };
  if (P.IsOffline != null) d.st.online = !P.IsOffline;
  if (P.IsReadOnly != null) { if (!d.st.online) return { err: 'The disk is offline.', fq: 'StorageWMI 40001' }; d.st.ro = !!P.IsReadOnly; }
  ev(S, { t: 'win-setdisk', num: d.num }); return {};
});
cm('Initialize-Disk', { Number: vl, PartitionStyle: vl, InputObject: vl }, ['Number'], (S, P, inp) => {
  const d = inp && inp[0] && inp[0]._d ? inp[0]._d : getDisk(S, P.Number); if (!d) return noDisk('Initialize-Disk', P.Number);
  if (!d.online) return { err: 'The disk is offline.', fq: 'StorageWMI 41001' };
  if (d.ro) return { err: 'The media is write protected.', fq: 'StorageWMI 40001' };
  if (d.style !== 'RAW') return { err: 'The disk has already been initialized.', fq: 'StorageWMI 41001' };
  const ps = String(P.PartitionStyle || 'GPT').toUpperCase(); if (!/^(GPT|MBR)$/.test(ps)) return { err: `Cannot validate argument on parameter 'PartitionStyle'. The argument "${P.PartitionStyle}" does not belong to the set "Unknown,MBR,GPT" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Initialize-Disk], ParameterBindingValidationException' };
  if (ps === 'MBR' && d.size > 2 * TiB) return { err: 'The disk is too large to be initialized as MBR: use GPT for disks larger than 2 TB.', fq: 'StorageWMI 41006' };
  d.st.style = ps; d.st.parts = ps === 'GPT' ? [{ num: 1, type: 'Reserved', size: 16 * MiB - 16 * KiB, off: 17408 }] : [];
  ev(S, { t: 'win-init', num: d.num, style: ps }); return {};
});
cm('Get-Partition', { DiskNumber: vl, DriveLetter: vl }, ['DiskNumber'], (S, P) => { const out = []; for (const d of ST.win.disks(S.L)) { if (P.DiskNumber != null && d.num !== +P.DiskNumber) continue; if (d.dup) continue; for (const p of (d.parts || [])) if (!P.DriveLetter || p.letter === String(P.DriveLetter).toUpperCase()) out.push(partObj(d, p)); } return { objs: out }; });
cm('New-Partition', { DiskNumber: vl, UseMaximumSize: sw, Size: vl, DriveLetter: vl, AssignDriveLetter: sw, InputObject: vl, GptType: vl }, ['DiskNumber'], (S, P, inp) => {
  const d = inp && inp[0] && inp[0]._d ? inp[0]._d : getDisk(S, P.DiskNumber); if (!d) return noDisk('New-Partition', P.DiskNumber);
  if (d.style === 'RAW') return { err: 'The disk has not been initialized.', fq: 'StorageWMI 41008' };
  if (!d.online || d.ro) return { err: !d.online ? 'The disk is offline.' : 'The media is write protected.', fq: 'StorageWMI 40001' };
  const used = d.st.parts.reduce((x, p) => x + p.size, 0) + MiB, free = d.size - used;
  if (free < 16 * MiB) return { err: 'Not enough available capacity', fq: 'StorageWMI 40000' };
  const size = P.UseMaximumSize ? free : Math.min(free, +P.Size || free);
  let letter = P.DriveLetter ? String(P.DriveLetter).replace(':', '').toUpperCase() : P.AssignDriveLetter ? 'E' : '';
  if (letter && ST.win.volumes(S.L).some(v => v.letter === letter)) return { err: 'The requested access path is already in use.', fq: 'StorageWMI 42002' };
  const p = { num: d.st.parts.length + 1, type: 'Basic', size, letter, off: 16777216 + (d.st.parts.length - 1) * 0, vol: null };
  d.st.parts.push(p);
  ev(S, { t: 'win-part', num: d.num, letter }); return { objs: [partObj(d, p)] };
});
cm('Format-Volume', { DriveLetter: vl, FileSystem: vl, NewFileSystemLabel: vl, AllocationUnitSize: vl, Partition: vl, Full: sw }, ['DriveLetter'], (S, P, inp) => {
  let part = inp && inp[0] && inp[0]._p ? inp[0]._p : null;
  if (!part) { const letter = String(P.DriveLetter || '').replace(':', '').toUpperCase(); for (const st of Object.values(WD(S.L).lun)) for (const p of st.parts) if (p.letter === letter) part = p; if (!part) return { err: `No MSFT_Volume objects found with property 'DriveLetter' equal to '${letter}'.  Verify the value of the property and retry.`, cat: `ObjectNotFound: (${letter}:Char) [Format-Volume], CimJobException`, fq: 'CmdletizationQuery_NotFound_DriveLetter,Format-Volume' }; }
  const fs = String(P.FileSystem || 'NTFS').toUpperCase().replace('REFS', 'ReFS');
  if (!/^(NTFS|ReFS|FAT32|exFAT)$/i.test(fs)) return { err: `Cannot validate argument on parameter 'FileSystem'. The argument "${P.FileSystem}" does not belong to the set "FAT,FAT32,exFAT,NTFS,ReFS" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Format-Volume], ParameterBindingValidationException' };
  const au = +(P.AllocationUnitSize || 4096);
  if (![4096, 8192, 16384, 32768, 65536, 131072, 262144, 524288, 1048576, 2097152].includes(au) || (fs === 'ReFS' && ![4096, 65536].includes(au))) return { err: 'Invalid Parameter', fq: 'StorageWMI 5' };
  if (fs === 'FAT32' && part.size > 32 * GiB) return { err: 'The volume size is too big.', fq: 'StorageWMI 43' };
  part.vol = { label: P.NewFileSystemLabel || '', fs: fs === 'NTFS' ? 'NTFS' : fs, au, used: Math.round(part.size * (fs === 'ReFS' ? 0.009 : 0.0006)), files: {} };
  ev(S, { t: 'win-format', letter: part.letter, fs: part.vol.fs, au });
  return { objs: [volObj(ST.win.volumes(S.L).find(v => v.part === part))], dt: 8 };
});
cm('Get-Volume', { DriveLetter: vl, FileSystemLabel: vl }, ['DriveLetter'], (S, P) => { const vs = ST.win.volumes(S.L).filter(v => !P.DriveLetter || v.letter === String(P.DriveLetter).replace(':', '').toUpperCase()); if (P.DriveLetter && !vs.length) return { err: `No MSFT_Volume objects found with property 'DriveLetter' equal to '${P.DriveLetter}'.  Verify the value of the property and retry.`, cat: `ObjectNotFound: (${P.DriveLetter}:Char) [Get-Volume], CimJobException` }; ev(S, { t: 'win-getvol' }); return { objs: vs.map(volObj) }; });
// ---------------------------------------------------------------------------------- fichiers
function winResolve(S, p) { const abs = /^[A-Za-z]:/.test(p) ? p : S.cwd.replace(/\\$/, '') + '\\' + p; return ST.win.path(S.L, abs.replace(/\//g, '\\')); }
cm('New-Item', { Path: vl, ItemType: vl, Name: vl, Value: vl }, ['Path'], (S, P) => {
  const full = P.Name ? String(P.Path).replace(/\\$/, '') + '\\' + P.Name : P.Path, r = winResolve(S, full);
  if (!r) return { err: `Could not find a part of the path '${full}'.`, cat: `WriteError: (${full}:String) [New-Item], DirectoryNotFoundException`, fq: 'CreateDirectoryIOError,Microsoft.PowerShell.Commands.NewItemCommand' };
  if (r.vol.files[r.rel]) return { err: `An item with the specified name ${full} already exists.`, cat: `ResourceExists: (${full}:String) [New-Item], IOException`, fq: 'DirectoryExist,Microsoft.PowerShell.Commands.NewItemCommand' };
  const par = r.rel.includes('\\') ? r.rel.slice(0, r.rel.lastIndexOf('\\')) : '';
  if (par && !r.vol.files[par]) return { err: `Could not find a part of the path '${full}'.`, cat: `WriteError: (${full}:String) [New-Item], DirectoryNotFoundException` };
  const dir = /^dir/i.test(P.ItemType || 'File'); r.vol.files[r.rel] = dir ? { d: 1, m: S.L.clock } : { c: P.Value || '', sz: String(P.Value || '').length, m: S.L.clock };
  ev(S, { t: 'win-mkdir', path: full });
  const d = U.locd(S.L.clock);
  return { text: `\n\n    Directory: ${r.letter}:\\${par}\n\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\n${dir ? 'd-----' : '-a----'}        ${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}     ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}${dir ? '                ' : '              0 '}${r.rel.split('\\').pop()}\n` };
});
cm('Get-ChildItem', { Path: vl }, ['Path'], (S, P) => { const r = winResolve(S, P.Path || S.cwd); if (!r) return { err: `Cannot find path '${P.Path}' because it does not exist.`, cat: `ObjectNotFound: (${P.Path}:String) [Get-ChildItem], ItemNotFoundException` }; const pre = r.rel ? r.rel + '\\' : ''; const names = Object.keys(r.vol.files).filter(k => k.startsWith(pre) && !k.slice(pre.length).includes('\\') && k !== r.rel); return { text: names.length ? `\n\n    Directory: ${r.letter}:\\${r.rel}\n\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\n` + names.map(n => `${r.vol.files[n].d ? 'd-----' : '-a----'}        14/12/2026     09:12                ${n.slice(pre.length)}`).join('\n') + '\n' : '' }; });
cm('Set-Location', { Path: vl }, ['Path'], (S, P) => { const r = winResolve(S, P.Path || 'C:\\'); if (!r || (r.rel && !(r.vol.files[r.rel] || {}).d && r.letter !== 'C')) return { err: `Cannot find path '${P.Path}' because it does not exist.`, cat: `ObjectNotFound: (${P.Path}:String) [Set-Location], ItemNotFoundException` }; S.cwd = `${r.letter}:\\${r.rel}`; return {}; });
// ---------------------------------------------------------------------------------- partages SMB
function shareObj(n, s) { return { _t: 'SmbShare', Name: n, ScopeName: '*', Path: s.path, Description: s.desc || '', FolderEnumerationMode: s.abe ? 'AccessBased' : 'Unrestricted', EncryptData: !!s.enc, CachingMode: s.cache || 'Manual', CurrentUsers: 0 }; }
function findShare(W, n) { return Object.keys(W.shares).find(k => k.toLowerCase() === String(n || '').toLowerCase()); }
const noShare = (cmd, n) => ({ err: `No MSFT_SMBShare objects found with property 'Name' equal to '${n}'.  Verify the value of the property and retry.`, cat: `ObjectNotFound: (${n}:String) [${cmd}], CimJobException`, fq: `CmdletizationQuery_NotFound_Name,${cmd}` });
function accList(v) { return v == null ? [] : (Array.isArray(v) ? v : [v]).map(String); }
cm('New-SmbShare', { Name: vl, Path: vl, Description: vl, FullAccess: vl, ChangeAccess: vl, ReadAccess: vl, NoAccess: vl, FolderEnumerationMode: vl, EncryptData: vl, CachingMode: vl, ContinuouslyAvailable: vl, ConcurrentUserLimit: vl }, ['Name', 'Path'], (S, P) => {
  const W = WD(S.L);
  if (!P.Name || !P.Path) return { err: 'Cannot process command because of one or more missing mandatory parameters: ' + (!P.Name ? 'Name' : 'Path') + '.', cat: 'InvalidArgument: (:) [New-SmbShare], ParameterBindingException', fq: 'MissingMandatoryParameter' };
  if (findShare(W, P.Name)) return { err: 'The name has already been shared.', fq: 'Windows System Error 2118' };
  const r = winResolve(S, P.Path); if (!r || (r.rel && !(r.vol.files[r.rel] || {}).d)) return { err: 'The system cannot find the file specified.', fq: 'Windows System Error 2' };
  const acc = []; const add = (list, right) => { for (const a of accList(list)) { if (!ACCOUNTS.test(a)) return a; acc.push({ a, right, type: 'Allow' }); } return null; };
  const bad = add(P.FullAccess, 'Full') || add(P.ChangeAccess, 'Change') || add(P.ReadAccess, 'Read') || accList(P.NoAccess).find(a => !ACCOUNTS.test(a));
  if (bad) return { err: 'No mapping between account names and security IDs was done.', fq: 'Windows System Error 1332' };
  accList(P.NoAccess).forEach(a => acc.push({ a, right: 'Full', type: 'Deny' }));
  if (!acc.length) acc.push({ a: 'Everyone', right: 'Read', type: 'Allow' });
  if (P.FolderEnumerationMode && !/^(AccessBased|Unrestricted)$/i.test(P.FolderEnumerationMode)) return { err: `Cannot bind parameter 'FolderEnumerationMode'. Cannot convert value "${P.FolderEnumerationMode}" to type "Microsoft.Management.Infrastructure.CimInstance#ROOT/Microsoft/Windows/SMB/MSFT_SmbShare.FolderEnumerationMode".`, cat: 'InvalidArgument: (:) [New-SmbShare], ParameterBindingException' };
  W.shares[P.Name] = { path: `${r.letter}:\\${r.rel}`, desc: P.Description || '', abe: /^AccessBased$/i.test(P.FolderEnumerationMode || ''), enc: P.EncryptData === true, cache: P.CachingMode || 'Manual', acc };
  ev(S, { t: 'win-share', name: P.Name });
  return { objs: [shareObj(P.Name, W.shares[P.Name])] };
});
cm('Get-SmbShare', { Name: vl, Special: vl }, ['Name'], (S, P) => { const W = WD(S.L); if (P.Name) { const n = findShare(W, P.Name); if (!n) return noShare('Get-SmbShare', P.Name); return { objs: [shareObj(n, W.shares[n])] }; } return { objs: Object.keys(W.shares).sort().map(n => shareObj(n, W.shares[n])) }; });
cm('Set-SmbShare', { Name: vl, FolderEnumerationMode: vl, EncryptData: vl, CachingMode: vl, Description: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Set-SmbShare', P.Name); const s = W.shares[n]; if (P.FolderEnumerationMode) s.abe = /^AccessBased$/i.test(P.FolderEnumerationMode); if (P.EncryptData != null) s.enc = P.EncryptData === true; if (P.CachingMode) s.cache = P.CachingMode; if (P.Description != null) s.desc = P.Description; ev(S, { t: 'win-share-set', name: n }); return { confirm: `Performing operation 'Modify' on Target '*,${n}'.` }; });
cm('Remove-SmbShare', { Name: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Remove-SmbShare', P.Name); if (W.shares[n].special) return { err: 'Access is denied.', fq: 'Windows System Error 5' }; return { confirm: `Performing operation 'Delete' on Target '*,${n}'.`, then: () => { delete W.shares[n]; } }; });
function accObj(n, x) { return { _t: 'SmbShareAccess', Name: n, ScopeName: '*', AccountName: x.a, AccessControlType: x.type, AccessRight: x.right }; }
cm('Get-SmbShareAccess', { Name: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Get-SmbShareAccess', P.Name); const s = W.shares[n]; ev(S, { t: 'win-share-acc', name: n }); return { objs: (s.acc || [{ a: 'BUILTIN\\Administrators', right: 'Full', type: 'Allow' }]).map(x => accObj(n, x)) }; });
cm('Grant-SmbShareAccess', { Name: vl, AccountName: vl, AccessRight: vl }, ['Name'], (S, P) => {
  const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Grant-SmbShareAccess', P.Name);
  if (!/^(Full|Change|Read|Custom)$/i.test(P.AccessRight || '')) return { err: `Cannot validate argument on parameter 'AccessRight'. The argument "${P.AccessRight}" does not belong to the set "Full,Change,Read,Custom" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Grant-SmbShareAccess], ParameterBindingValidationException' };
  const list = accList(P.AccountName); if (list.some(a => !ACCOUNTS.test(a))) return { err: 'No mapping between account names and security IDs was done.', fq: 'Windows System Error 1332' };
  const s = W.shares[n]; s.acc = s.acc || [];
  return { confirm: `Performing operation 'Modify' on Target '*,${n}'.`, then: () => { for (const a of list) { s.acc = s.acc.filter(x => x.a.toLowerCase() !== a.toLowerCase() || x.type !== 'Allow'); s.acc.push({ a, right: P.AccessRight.replace(/^./, c => c.toUpperCase()), type: 'Allow' }); } ev(S, { t: 'win-grant', name: n }); return s.acc.map(x => accObj(n, x)); } };
});
cm('Revoke-SmbShareAccess', { Name: vl, AccountName: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Revoke-SmbShareAccess', P.Name); const s = W.shares[n]; const list = accList(P.AccountName).map(x => x.toLowerCase()); return { confirm: `Performing operation 'Modify' on Target '*,${n}'.`, then: () => { s.acc = (s.acc || []).filter(x => !list.includes(x.a.toLowerCase())); ev(S, { t: 'win-revoke', name: n }); return s.acc.map(x => accObj(n, x)); } }; });
cm('Get-SmbServerConfiguration', {}, [], S => { const W = WD(S.L); return { objs: [{ _list: true, AnnounceServer: false, AuditSmb1Access: false, EnableSMB1Protocol: !!W.smb1, EnableSMB2Protocol: true, EncryptData: !!W.smbEnc, RejectUnencryptedAccess: true, RequireSecuritySignature: true, EnableSecuritySignature: true, EnableLeasing: true, EnableMultiChannel: true, ServerHidden: true }] }; });
cm('Set-SmbServerConfiguration', { EnableSMB1Protocol: vl, EncryptData: vl, RequireSecuritySignature: vl }, [], (S, P) => { const W = WD(S.L); return { confirm: "Performing operation 'Modify' on Target 'SMB Server Configuration'.", then: () => { if (P.EnableSMB1Protocol != null) W.smb1 = P.EnableSMB1Protocol === true; if (P.EncryptData != null) W.smbEnc = P.EncryptData === true; } }; });
// ---------------------------------------------------------------------------------- réseau et divers
cm('Test-NetConnection', { ComputerName: vl, Port: vl, InformationLevel: vl }, ['ComputerName'], (S, P) => {
  const W = WD(S.L), ip = ipOf(S, P.ComputerName || '') || P.ComputerName, port = +(P.Port || 0);
  const same = winReach(W, String(ip)), lan = /^10\.(10|30)\.10\./.test(ip);
  let ok = same || lan;
  if (ok && port === 3260) ok = !!S.L.h[LIOH].lio && ST.lio.listening(S.L.h[LIOH].lio, ip).length > 0;
  else if (ok && port && port !== 22 && port !== 445 && port !== 2049) ok = false;
  const src = W.ips.find(x => x.split('.').slice(0, 3).join('.') === String(ip).split('.').slice(0, 3).join('.')) || W.ips[0];
  const alias = src.startsWith('10.20.') ? 'SAN-A' : src.startsWith('10.21.') ? 'SAN-B' : 'Ethernet';
  ev(S, { t: 'win-tnc', ip, port, ok });
  const o = { _list: true, ComputerName: P.ComputerName, RemoteAddress: ip, RemotePort: port || undefined, InterfaceAlias: alias, SourceAddress: src };
  if (port) o.TcpTestSucceeded = ok; else o.PingSucceeded = same || lan;
  if (o.RemotePort === undefined) delete o.RemotePort;
  return { text: port && !ok ? `WARNING: TCP connect to (${ip} : ${port}) failed` : '', objs: [o] };
});
cm('Get-NetIPAddress', { AddressFamily: vl, InterfaceAlias: vl }, [], S => ({ objs: WD(S.L).ips.map(ip => ({ IPAddress: ip, InterfaceAlias: ip.startsWith('10.20.') ? 'SAN-A' : ip.startsWith('10.21.') ? 'SAN-B' : 'Ethernet', PrefixLength: 24, AddressFamily: 'IPv4' })) }));
cm('Clear-Host', {}, [], () => ({ clear: true }));
cm('Get-Date', {}, [], S => { const d = U.locd(S.L.clock); return { text: `\n${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][d.getUTCDay()]} ${d.getUTCDate()} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][d.getUTCMonth()]} ${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}\n` }; });
cm('Write-Output', { InputObject: vl }, ['InputObject'], (S, P) => ({ objs: [P.InputObject] }));
cm('Get-Command', { Name: vl, Module: vl }, ['Name'], (S, P) => ({ text: '\nCommandType     Name                                               Version    Source\n-----------     ----                                               -------    ------\n' + Object.values(CM).map(c => c.name).filter(n => !P.Name || new RegExp('^' + String(P.Name).replace(/\*/g, '.*') + '$', 'i').test(n)).sort().map(n => `Cmdlet          ${n.padEnd(50)} ${'1.0.0.0'.padEnd(10)} ${/Iscsi/.test(n) ? 'iSCSI' : /Smb/.test(n) ? 'SmbShare' : /MSDSM|MPIO/.test(n) ? 'MPIO' : /Disk|Partition|Volume/.test(n) ? 'Storage' : 'Microsoft.PowerShell.Management'}`).join('\n') + '\n' }));
cm('Get-Help', { Name: vl }, ['Name'], () => ({ text: 'Cmdlets disponibles sur SRV-FICHIERS01 : tape Get-Command (ou Get-Command *Iscsi*, *Smb*, *Disk*).\nOutils natifs : vssadmin, mpclaim, ipconfig, hostname.\nTab complète les noms de cmdlets et de paramètres.' }));
// pipeline : filtres et mise en forme
cm('Where-Object', { FilterScript: vl, Property: vl, EQ: sw, Value: vl }, ['FilterScript'], (S, P, inp, raw) => ({ objs: (inp || []).filter(o => psCond(S, raw, o)) }));
cm('Select-Object', { Property: vl, First: vl, ExpandProperty: vl, Last: vl }, ['Property'], (S, P, inp) => { let a = inp || []; if (P.First) a = a.slice(0, +P.First); if (P.Last) a = a.slice(-P.Last); if (P.ExpandProperty) return { objs: a.map(o => o[Object.keys(o).find(k => k.toLowerCase() === P.ExpandProperty.toLowerCase())]) }; if (!P.Property) return { objs: a }; const props = accList(P.Property); return { objs: a.map(o => { const n = { _list: props.length > 4 }; props.forEach(p => { const k = Object.keys(o).find(x => x.toLowerCase() === p.toLowerCase()); n[k || p] = k ? o[k] : ''; }); return n; }) }; });
cm('Format-Table', { Property: vl, AutoSize: sw }, ['Property'], (S, P, inp) => { const a = inp || []; if (!a.length) return {}; const props = P.Property ? accList(P.Property) : (VIEWS[a[0]._t] ? null : propsOf(a[0])); if (!props) return { text: psFormat(a) }; return { text: fmtTable(a, props.map(p => [p, o => show(o[Object.keys(o).find(k => k.toLowerCase() === p.toLowerCase())])])) }; });
cm('Format-List', { Property: vl }, ['Property'], (S, P, inp) => { const a = inp || []; const props = P.Property && P.Property !== '*' ? accList(P.Property) : null; return { text: fmtList(a, props ? props.map(p => Object.keys(a[0] || {}).find(k => k.toLowerCase() === p.toLowerCase()) || p) : null) }; });
cm('Sort-Object', { Property: vl, Descending: sw }, ['Property'], (S, P, inp) => { const a = (inp || []).slice(); if (P.Property) a.sort((x, y) => String(x[P.Property]).localeCompare(String(y[P.Property]), 'fr', { numeric: true })); if (P.Descending) a.reverse(); return { objs: a }; });
cm('Measure-Object', {}, [], (S, P, inp) => ({ text: `\n\nCount    : ${(inp || []).length}\nAverage  :\nSum      :\nMaximum  :\nMinimum  :\nProperty :\n` }));
// ---------------------------------------------------------------------------------- outils natifs : vssadmin, mpclaim, ipconfig, hostname
const VSSH = 'vssadmin 1.1 - Volume Shadow Copy Service administrative command-line tool\n(C) Copyright 2001-2013 Microsoft Corp.\n';
function vssadmin(S, args) {
  const W = WD(S.L), a = args.map(x => x.toLowerCase()), kv = {}; args.forEach(x => { const m = x.match(/^\/(\w+)=(.+)$/); if (m) kv[m[1].toLowerCase()] = m[2]; });
  const vol = x => String(x || '').replace(/\\$/, '').toUpperCase().replace(/^([A-Z]):?$/, '$1');
  const volOk = l => l === 'C' || ST.win.volumes(S.L).some(v => v.letter === l && v.fs);
  const verb = a.slice(0, 2).join(' ');
  if (verb === 'list shadows') {
    const sh = W.vss.shadows.filter(x => !kv.for || x.for === vol(kv.for));
    ev(S, { t: 'vss-list' });
    if (!sh.length) return VSSH + '\nNo items found that satisfy the query.';
    return VSSH + '\n' + sh.map((x, i) => `Contents of shadow copy set ID: {${x.set}}\n   Contained 1 shadow copies at creation time: ${isoT(x.t).replace(/^(\d+)-(\d+)-(\d+)/, '$3/$2/$1')}\n      Shadow Copy ID: {${x.id}}\n         Original Volume: (${x.for}:)\\\\?\\Volume{${uuid('vol' + x.for)}}\\\n         Shadow Copy Volume: \\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy${i + 1}\n         Originating Machine: SRV-FICHIERS01.aurora.local\n         Service Machine: SRV-FICHIERS01.aurora.local\n         Provider: 'Microsoft Software Shadow Copy provider 1.0'\n         Type: ClientAccessible\n         Attributes: Persistent, Client-accessible, No auto release, No writers, Differential`).join('\n\n');
  }
  if (verb === 'list shadowstorage') { if (!W.vss.storage.length) return VSSH + '\nNo items found that satisfy the query.'; return VSSH + '\n' + W.vss.storage.map(x => { const v = ST.win.volumes(S.L).find(y => y.letter === x.on) || { size: 0 }; const max = /%$/.test(x.max) ? v.size * parseFloat(x.max) / 100 : x.max === 'UNBOUNDED' ? v.size : parseSize(x.max).bytes; return `Shadow Copy Storage association\n   For volume: (${x.for}:)\\\\?\\Volume{${uuid('vol' + x.for)}}\\\n   Shadow Copy Storage volume: (${x.on}:)\\\\?\\Volume{${uuid('vol' + x.on)}}\\\n   Used Shadow Copy Storage space: ${wsz(W.vss.shadows.filter(s => s.for === x.for).length * 312 * MiB)} (0%)\n   Allocated Shadow Copy Storage space: ${wsz(W.vss.shadows.filter(s => s.for === x.for).length * 320 * MiB)} (0%)\n   Maximum Shadow Copy Storage space: ${wsz(max)} (${/%$/.test(x.max) ? x.max : Math.round(max / v.size * 100) + '%'})`; }).join('\n\n'); }
  if (verb === 'add shadowstorage' || verb === 'resize shadowstorage') {
    const f = vol(kv.for), on = vol(kv.on || kv.for), max = String(kv.maxsize || 'UNBOUNDED').toUpperCase();
    if (!f || !volOk(f) || !volOk(on)) return { err: VSSH + '\nError: Invalid option value.' };
    if (!/^(UNBOUNDED|\d+%|\d+(KB|MB|GB|TB))$/.test(max)) return { err: VSSH + '\nError: Invalid option value.' };
    const ex = W.vss.storage.find(x => x.for === f);
    if (verb === 'add shadowstorage' && ex) return { err: VSSH + '\nError: The specified shadow copy storage association already exists.' };
    if (verb === 'resize shadowstorage' && !ex) return { err: VSSH + '\nError: The specified shadow copy storage association was not found.' };
    if (ex) ex.max = max; else W.vss.storage.push({ for: f, on, max });
    ev(S, { t: 'vss-storage', for: f, on, max });
    return VSSH + (verb === 'add shadowstorage' ? '\nSuccessfully added the shadow copy storage association' : '\nSuccessfully resized the shadow copy storage association');
  }
  if (verb === 'create shadow') {
    const f = vol(kv.for); if (!f || !volOk(f)) return { err: VSSH + '\nError: Invalid option value.' };
    W.svc.VSS.status = 'Running';
    const id = uuid('shadow' + f + S.L.clock), set = uuid('set' + f + S.L.clock), v = ST.win.volumes(S.L).find(y => y.letter === f);
    W.vss.shadows.push({ id, set, for: f, t: S.L.clock, files: v && v.vol ? clone(v.vol.files) : {} });
    ev(S, { t: 'vss-create', for: f });
    return VSSH + `\nSuccessfully created shadow copy for '${f}:\\'\n    Shadow Copy ID: {${id}}\n    Shadow Copy Volume Name: \\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy${W.vss.shadows.length}`;
  }
  if (verb === 'delete shadows') { const f = vol(kv.for); const n = W.vss.shadows.length; W.vss.shadows = a.includes('/oldest') ? W.vss.shadows.filter((x, i, l) => !(x.for === f && i === l.findIndex(y => y.for === f))) : W.vss.shadows.filter(x => x.for !== f && !a.includes('/all')); return VSSH + `\nSuccessfully deleted the ${n - W.vss.shadows.length} specified shadow copies.`; }
  return { err: VSSH + '\nError: Invalid command.\n\n---- Commands Supported ----\n\nAdd ShadowStorage     - Add a new volume shadow copy storage association\nCreate Shadow         - Create a new volume shadow copy\nDelete Shadows        - Delete volume shadow copies\nList Shadows          - List volume shadow copies\nList ShadowStorage    - List volume shadow copy storage associations\nResize ShadowStorage  - Resize a volume shadow copy storage association' };
}
function mpclaim(S, args) {
  const W = WD(S.L), disks = ST.win.disks(S.L).filter(d => d.mpio);
  if (args[0] === '-s' && args[1] === '-d' && args[2] != null) {
    const d = disks[+args[2]]; if (!d) return { err: `MPIO Disk${args[2]} not found.` };
    return `MPIO Disk${args[2]}: ${p2(d.paths)} Paths, ${({ RR: 'Round Robin', LQD: 'Least Queue Depth', FOO: 'Fail Over Only', LB: 'Least Blocks', NONE: 'Round Robin' })[(W.mpio.lb || 'RR').toUpperCase()]}, Symmetric Access\n    SN: ${d.serial}\n    Supported Load Balance Policies: FOO RR RRWS LQD WP LB\n\n    Path ID          State              SCSI Address      Weight\n    ---------------------------------------------------------------------------\n` + Array.from({ length: d.paths }, (_, i) => `    000000007703000${d.paths - 1 - i} Active/Optimized   003|000|00${d.paths - 1 - i}|000   0\n        TPG_State : Active/Optimized  , TPG_Id: 0, : 0`).join('\n\n');
  }
  if (args[0] === '-s' && args[1] === '-d') { ev(S, { t: 'win-mpclaim' }); return `For more information about a particular disk, use 'mpclaim -s -d #' where # is the MPIO disk number.\n\nMPIO Disk    System Disk  LB Policy    DSM Name\n-------------------------------------------------------------------------------\n` + (disks.length ? disks.map((d, i) => `MPIO Disk${i}   Disk ${d.num}       ${(W.mpio.lb || 'RR').padEnd(12)} Microsoft DSM`).join('\n') : 'No MPIO disks are present.'); }
  if (args[0] === '-h') return 'Hardware IDs claimed by MSDSM:\n-------------------------------------------------------------------------------\n' + (W.mpio.claim ? '"MSFT2005iSCSIBusType_0x9"' : '');
  return { err: 'mpclaim: usage : mpclaim -s -d [#] | mpclaim -h | mpclaim -r -i -a "" (requires a restart)' };
}
function ipconfig(S) { const W = WD(S.L); return '\nWindows IP Configuration\n\n' + W.ips.map(ip => `\nEthernet adapter ${ip.startsWith('10.20.') ? 'SAN-A' : ip.startsWith('10.21.') ? 'SAN-B' : 'Ethernet'}:\n\n   Connection-specific DNS Suffix  . : ${ip.startsWith('10.10.') ? 'aurora.local' : ''}\n   IPv4 Address. . . . . . . . . . . : ${ip}\n   Subnet Mask . . . . . . . . . . . : 255.255.255.0\n   Default Gateway . . . . . . . . . : ${ip.startsWith('10.10.') ? '10.10.10.1' : ''}`).join('\n'); }
const NATIVE = { vssadmin, mpclaim, 'mpclaim.exe': mpclaim, 'vssadmin.exe': vssadmin, ipconfig, hostname: () => WIN, whoami: () => 'aurora\\adm-ql01' };
// ---------------------------------------------------------------------------------- exécution PowerShell
function psConfirm(S, text, then) {
  return { ask: 'Confirm\nAre you sure you want to perform this action?\n' + text + '\n[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y"): ', then };
}
function psRun(S, line) {
  const toks = psTok(line);
  if (!toks.length) return { out: '' };
  let assign = null;
  if (toks[0].v && toks[1] && toks[1].op === '=') { assign = toks[0].s.slice(1).toLowerCase(); toks.splice(0, 2); }
  const segs = [[]]; for (const t of toks) { if (t.op === '|') segs.push([]); else segs[segs.length - 1].push(t); }
  let objs = null, text = [], dt = 0;
  for (let si = 0; si < segs.length; si++) {
    const seg = segs[si]; if (!seg.length) return { out: "At line:1 char:" + (line.indexOf('|') + 2) + "\n+ " + line + "\nAn empty pipe element is not allowed.\n    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException\n    + FullyQualifiedErrorId : EmptyPipeElement" };
    const name0 = seg[0].s || '';
    if (seg.length === 1 && /^\$\w+$/.test(name0)) { const v = S.vars[name0.slice(1).toLowerCase()]; objs = v == null ? [] : Array.isArray(v) ? v : [v]; continue; }
    const nat = NATIVE[name0.toLowerCase()];
    if (nat) { const r = nat(S, seg.slice(1).map(t => t.s != null ? t.s : '')); if (r && r.err) return { out: r.err }; text.push(String(r)); objs = null; continue; }
    const key = ALI[name0.toLowerCase()] || name0.toLowerCase();
    if (key === 'mkdir') { const p = seg[1] ? psVal(S, seg[1]) : ''; const r = CM['new-item'].fn(S, { Path: p, ItemType: 'Directory' }); if (r.err) return { out: psErr('New-Item', r.err, line, r.cat, r.fq) }; text.push(r.text); continue; }
    const c = CM[key];
    if (!c) return { out: `${name0} : The term '${name0}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.\nAt line:1 char:1\n+ ${line}\n+ ${'~'.repeat(Math.max(1, name0.length))}\n    + CategoryInfo          : ObjectNotFound: (${name0}:String) [], CommandNotFoundException\n    + FullyQualifiedErrorId : CommandNotFoundException` };
    // paramètres
    const P = {}; let pi = 0; const rawRest = [];
    for (let i = 1; i < seg.length; i++) {
      const t = seg[i];
      if (t.s && !t.q && /^-[A-Za-z]/.test(t.s) && !/^-\d/.test(t.s)) {
        const mm = t.s.slice(1).match(/^([A-Za-z0-9]+)(?::(.*))?$/); const pn = mm ? mm[1] : t.s.slice(1);
        const cands = Object.keys(c.p).filter(k => k.toLowerCase() === pn.toLowerCase());
        const pref = cands.length ? cands : Object.keys(c.p).filter(k => k.toLowerCase().startsWith(pn.toLowerCase()));
        if (key === 'where-object') { rawRest.push(t.s); continue; }
        if (pref.length !== 1) return { out: psErr(c.name, pref.length ? `Parameter cannot be processed because the parameter name '${pn}' is ambiguous. Possible matches include: ${pref.map(x => '-' + x).join(' ')}.` : `A parameter cannot be found that matches parameter name '${pn}'.`, line, `InvalidArgument: (:) [${c.name}], ParameterBindingException`, (pref.length ? 'AmbiguousParameter' : 'NamedParameterNotFound') + `,${c.name}`) };
        const k = pref[0];
        if (mm && mm[2] != null) { P[k] = psVal(S, { s: mm[2] }); continue; }
        if (c.p[k] === sw) { P[k] = true; continue; }
        const vals = []; let j = i + 1;
        while (j < seg.length) { vals.push(psVal(S, seg[j])); if (seg[j + 1] && seg[j + 1].op === ',') j += 2; else break; }
        if (!vals.length) return { out: psErr(c.name, `Missing an argument for parameter '${k}'. Specify a parameter of type 'System.String' and try again.`, line, `InvalidArgument: (:) [${c.name}], ParameterBindingException`, `MissingArgument,${c.name}`) };
        P[k] = vals.length > 1 ? vals : vals[0]; i = j; continue;
      }
      if (t.op === ',') continue;
      if (key === 'where-object') { rawRest.push(t.block != null ? t.block : t.q ? `'${t.s}'` : t.s); continue; }
      const vals = [psVal(S, t)]; let j = i; while (seg[j + 1] && seg[j + 1].op === ',' && seg[j + 2]) { vals.push(psVal(S, seg[j + 2])); j += 2; } i = j;
      const pk = c.pos[pi++]; if (!pk) return { out: psErr(c.name, `A positional parameter cannot be found that accepts argument '${t.s || t.block}'.`, line, `InvalidArgument: (:) [${c.name}], ParameterBindingException`, `PositionalParameterNotFound,${c.name}`) };
      P[pk] = vals.length > 1 ? vals : vals[0];
    }
    const r = c.fn(S, P, objs, rawRest.join(' ')) || {};
    if (r.err) return { out: (text.concat([psErr(c.name, r.err, line, r.cat, r.fq)])).filter(Boolean).join('\n') };
    if (r.clear) return { clear: true };
    dt += r.dt || 0;
    if (r.confirm) {
      const run2 = () => { const res = r.then ? r.then() : null; return res && res.length ? psFormat(res) : ''; };
      if (P.Force || P.Confirm === false) { const t2 = run2(); if (t2) text.push(t2); objs = null; continue; }
      const cf = psConfirm(S, r.confirm, run2); return { out: text.join('\n'), ask: cf.ask, pending: ans => ({ out: /^(y|a|)$/i.test(ans) ? cf.then() : '' }) };
    }
    if (r.text) text.push(r.text);
    objs = r.objs || null;
  }
  if (assign) { S.vars[assign] = objs && objs.length === 1 ? objs[0] : objs; return { out: text.join('\n'), dt }; }
  if (objs && objs.length) text.push(psFormat(objs));
  return { out: text.filter(x => x !== '').join('\n'), dt };
}
PS.exec = (S, line) => {
  line = String(line == null ? '' : line);
  if (S.pending) { const f = S.pending; S.pending = null; const r = f(line.trim()) || {}; S.L.clock += 2; return { out: String(r.out || '').replace(/\n+$/, '') }; }
  if (!line.trim()) return { out: '' };
  S.hist.push(line);
  const outs = []; let res = {};
  for (const part of line.split(/;(?=(?:[^'"]*['"][^'"]*['"])*[^'"]*$)/)) { if (!part.trim()) continue; res = psRun(S, part.trim()); if (res.clear) { S.L.clock += 1; return { clear: true, out: '' }; } if (res.out) outs.push(res.out); if (res.ask) break; }
  S.L.clock += Math.max(1, Math.round(res.dt || 2));
  const o = { out: outs.join('\n').replace(/^\n+/, '').replace(/\n+$/, '') };
  if (res.ask) { S.pending = res.pending; o.ask = res.ask.split('\n').pop(); o.out = (o.out ? o.out + '\n' : '') + res.ask.split('\n').slice(0, -1).join('\n'); }
  return o;
};

// =====================================================================================  complétion, coloration, onglets, topologie
const SUBS = {
  mdadm: ['--create', '--detail', '--examine', '--stop', '--assemble', '--scan', '--level=', '--raid-devices=', '--spare-devices=', '--bitmap=internal', '--fail', '--remove', '--add', '--zero-superblock'],
  zpool: ['create', 'status', 'list', 'replace', 'scrub', 'clear', 'offline', 'online', 'history', 'get', 'iostat'],
  zfs: ['create', 'list', 'get', 'set', 'inherit', 'snapshot', 'rollback', 'destroy', 'diff', 'send', 'receive', 'mount', 'unmount', 'version'],
  systemctl: ['status', 'start', 'stop', 'restart', 'reload', 'enable', 'disable', 'is-active', 'is-enabled', 'daemon-reload', 'list-units'],
  iscsiadm: ['-m', 'discovery', 'node', 'session', '-t', 'sendtargets', '-p', '-T', '-o', 'update', 'show', '-n', '-v', '--login', '--logout', '-P'],
  multipath: ['-ll', '-r', '-a', '-F', '-v2'], multipathd: ['show', 'paths', 'maps', 'config', 'reconfigure'],
  smartctl: ['-a', '-H', '-i', '-A', '-x', '-t', 'short', 'long', '-l', 'selftest', '--scan'],
  lvcreate: ['-L', '-l', '-n', '-s', '--snapshot', '100%FREE'], lvextend: ['-L', '-l', '-r', '--resizefs'], lvconvert: ['--merge'], lvchange: ['-an', '-ay'],
  targetcli: ['/backstores/block', '/iscsi', 'saveconfig', 'ls', 'create', 'delete', 'set', 'attribute', 'auth', 'userid=', 'password=', 'authentication=1', 'generate_node_acls=0'],
  exportfs: ['-ra', '-v', '-s', '-u'], fio: ['--name=', '--filename=', '--rw=', '--bs=', '--iodepth=', '--numjobs=', '--size=', '--runtime=', '--time_based', '--direct=1', '--ioengine=libaio', '--group_reporting', 'randread', 'randwrite', 'randrw'],
};
function complete(S, line) {
  const m = String(line).match(/^(.*?)(\S*)$/), before = m[1], word = m[2], words = before.trim().split(/\s+/).filter(Boolean);
  let cands = [];
  if (S.win) {
    if (!words.length || /[|;]\s*$/.test(before)) cands = Object.values(CM).map(c => c.name).concat(Object.keys(NATIVE).filter(n => !n.includes('.')));
    else if (word.startsWith('-')) { const c = CM[ALI[words[0].toLowerCase()] || words[0].toLowerCase()]; if (c) cands = Object.keys(c.p).map(p => '-' + p); }
    const lw = word.toLowerCase(), hits = [...new Set(cands)].filter(c => c.toLowerCase().startsWith(lw));
    if (!hits.length) return null; if (hits.length === 1) return before + hits[0] + ' ';
    let p = hits[0]; for (const h of hits) while (!h.toLowerCase().startsWith(p.toLowerCase())) p = p.slice(0, -1);
    return p.length > word.length ? before + p : null;
  }
  if (S.mode === 'targetcli') cands = ['ls', 'cd', 'create', 'delete', 'set', 'get', 'saveconfig', 'exit', 'pwd', '/backstores/block', '/iscsi'].concat(Object.keys(H(S).lio.targets).map(i => '/iscsi/' + i + '/tpg1'));
  else if (!words.length) cands = Object.keys(CMD).filter(n => !(ONLY[n] && !ONLY[n].includes(S.host)) && /^[a-z]/.test(n));
  else if (word.includes('/') || /^(cd|cat|ls|rm|cp|mv|head|tail|tee|touch|mkdir|bash|sh|chmod|du|df|mount|umount|wipefs|blkid|lsblk|smartctl|pvcreate|vgcreate|mkfs\.xfs|mkfs\.ext4|xfs_growfs|resize2fs|rsync|sed|grep)$/.test(words[0])) {
    if (word.includes('/') || word.startsWith('.') || words.length >= 1) {
      const dir = word.includes('/') ? word.slice(0, word.lastIndexOf('/') + 1) : '', p = FS.norm(dir || '.', S.cwd);
      cands = (listDir(S, p) || []).filter(n => !n.startsWith('.') || word.slice(dir.length).startsWith('.')).map(n => dir + n + (isDir(S, (p === '/' ? '' : p) + '/' + n) ? '/' : ''));
    }
  } else if (SUBS[words[0]]) cands = SUBS[words[0]];
  if (word.startsWith('/dev/disk/by-id/')) cands = Object.keys(byIdEntries(S)).map(x => '/dev/disk/by-id/' + x);
  if (words[0] === 'zfs' || words[0] === 'zpool') { const h = H(S); if (h.zfs) cands = cands.concat(Object.keys(h.zfs.ds), ...Object.values(h.zfs.ds).map(d => d.snaps.map(s => d.name + '@' + s.name))); }
  if (/^(lv|vg)/.test(words[0] || '')) { const h = H(S); for (const vg of Object.values(h.vg)) { cands.push(vg.name); Object.keys(vg.lvs).forEach(l => cands.push(vg.name + '/' + l)); } }
  if (words[0] === 'systemctl' && words.length >= 2) cands = cands.concat(Object.keys(H(S).svc || {}));
  const hits = [...new Set(cands)].filter(c => c.startsWith(word));
  if (!hits.length) return null;
  if (hits.length === 1) return before + hits[0] + (hits[0].endsWith('/') || hits[0].endsWith('=') ? '' : ' ');
  let p = hits[0]; for (const h of hits) while (!h.startsWith(p)) p = p.slice(0, -1);
  return p.length > word.length ? before + p : null;
}
function classify(line) {
  const l = String(line);
  if (/^(-bash: |bash: |mdadm: (cannot|Cannot|You |at least|invalid|create aborted|hot remove failed|set device faulty failed|stat failed)|mount: .*(does not exist|wrong fs type|can't find|unknown filesystem|already mounted|bad option|not a directory)|umount: |rm: cannot|cp: cannot|mkfs\.xfs: |mke2fs: |wipefs: error|iscsiadm: (Could not|cannot|initiator reported|No records|No active|Cannot)|cannot |invalid vdev|Error: |rsync: \[|rsync error|xfs_growfs: |resize2fs: |findmnt: |  \[E\]|clnt_create: |ssh: |exportfs: Failed|Could not create NetworkPortal|No such path|WWN not valid|Cannot configure StorageObject|No storage object|Storage object .* exists|fio: (pid|failed|no )|smartctl open device|Smartctl open device|Job for .* failed|Failed to |Unit .* could not be found|Please run 'e2fsck)/.test(l)) return 'err';
  if (/^  (Volume group ".*" (not found|has insufficient)|Insufficient free space|Failed to find|Can't |Cannot use|Logical volume .* (contains a filesystem in use|in use|has dependent)|File system reduce|Unable to merge|New size)/.test(l)) return 'err';
  if (/^[A-Z][a-z]+-[A-Za-z]+ : |^    \+ (CategoryInfo|FullyQualifiedErrorId)|is not recognized as the name of a cmdlet|^\+ ~/.test(l)) return 'err';
  if (/FAILED!|FAILING_NOW|SAVE ALL DATA|\bDEGRADED\b|\bFAULTED\b|\bUNAVAIL\b|degraded|\(F\)|\[U+_U*\]|faulty|removed$|resilver in progress|recovery =|resync =|^WARNING|Warning:|mount: \(hint\)|Delaying merge|  \[W\]|exportfs: \/etc\/exports|Assuming default behaviour|appears to (contain|be part)|partition table exists|Neither 'subtree_check'|Medium Error|I\/O error|Unrecovered read error|Invalidating snapshot|TcpTestSucceeded : False|Offline\s+\d|too many errors/.test(l)) return 'pb';
  if (/successfully|Successfully| started\.$|^mdadm: (added|hot removed|set .* faulty|array .* started)|Login to .* successful|Logout of .* successful|^Created |^Deleted |Parameter .* is now|Configuration saved|Merged: 100|resized\.$|created\.$|removed\.$|data blocks changed|is now \d+ \(4k\) blocks long|Success, no errors|all pools are healthy|SMART overall-health self-assessment test result: PASSED|\bONLINE\b.*0\s+0\s+0$|TcpTestSucceeded : True|update-initramfs: Generating|Extended file system|Discarding blocks\.\.\.Done|Writing superblocks and filesystem accounting information: done|^wwid '.*' added|^create: |Completed without error|errors: No known data errors|Allocated to snapshot/.test(l)) return 'okk';
  if (/^(NAME|  PV |  VG |  LV |Filesystem|DEVICE|TARGET|Personalities|Number|Disk |Device |MPIO Disk |DriveLetter|PartitionNumber|Status|ID#|=== START|------|  pool:| state:|config:|\tNAME|Export list|Run status group|Disk stats|o- \/|Display Name|CommandType|hcil|name |IsConnected|AccountName)/.test(l)) return 'sys';
  return null;
}
function tabInfo(L, name) {
  if (name === WIN) { const W = L.win, n = W.conns.length; return { ok: n >= 2 || n === 0, label: `PowerShell 5.1 · ${n} session${n > 1 ? 's' : ''} iSCSI` }; }
  const h = L.h[name]; if (!h) return { ok: true, label: name };
  if (name === 'stor01') { const md = h.md.md0; if (!md) return { ok: true, label: 'Debian 13 · pas de grappe md' }; const st = ST.md.state(L, name, md); return { ok: !/degraded|FAILED/.test(st), label: `md0 raid${md.level} · ${st}` }; }
  if (h.zfs) { const pl = Object.values(h.zfs.pools)[0]; if (!pl) return { ok: true, label: 'OpenZFS 2.3 · aucun pool' }; const st = ST.zfs.health(L, name, pl); return { ok: st === 'ONLINE', label: `zpool ${pl.name} · ${st}` }; }
  if (h.iscsi) { const n = h.iscsi.sessions.length, mp = Object.values(h.mp.maps).find(m => m.paths.length); return { ok: !n || (mp && mp.paths.length >= 2), label: `${n} session${n > 1 ? 's' : ''} iSCSI${mp ? ` · ${mp.name} ${mp.paths.length} chemin${mp.paths.length > 1 ? 's' : ''}` : ''}` }; }
  return { ok: true, label: name };
}
// cadre de l'application : viewBox 760 × 300. Zone du siège à gauche-centre, NAS à droite.
const POS = { 'SRV-FICHIERS01': [118, 70], pg01: [118, 222], stor01: [365, 150], nas01: [612, 60], nas02: [612, 222] };
const legend = '<span class="sto-lg ok">sain</span><span class="sto-lg warn">dégradé / reconstruction</span><span class="sto-lg bad">en panne</span><span class="sto-lg san">SAN iSCSI (10.20 / 10.21)</span><span class="sto-lg wan">réplication inter-sites</span>';
function nodeState(L, n) { const t = tabInfo(L, n); return { cls: t.ok ? 'ok' : /FAILED|UNAVAIL/.test(t.label) ? 'bad' : 'warn', label: t.label }; }
function drawTopo(svg, lab, L, sel, RT, esc) {
  esc = esc || (s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));
  const on = new Set((L.spec && L.spec.routers) || Object.keys((lab && lab.routers) || {}));
  const [sx, sy] = POS.stor01, [ax, ay] = POS.nas01, [bx, by] = POS.nas02; let s = '<g class="sto-topo">';
  s += `<rect x="240" y="16" width="250" height="268" rx="16" class="sto-zone"/><text x="254" y="36" class="sto-zl h">Siège · réseaux de stockage</text><text x="254" y="51" class="sto-zl b">SAN A 10.20.0.0/24 · SAN B 10.21.0.0/24</text>`;
  for (const n of ['SRV-FICHIERS01', 'pg01']) { const [x, y] = POS[n]; s += `<path d="M${x + 46},${y - 6} C${x + 140},${y - 6} ${sx - 140},${sy - 8} ${sx - 48},${sy - 8}" class="sto-link san"/><path d="M${x + 46},${y + 6} C${x + 140},${y + 6} ${sx - 140},${sy + 8} ${sx - 48},${sy + 8}" class="sto-link san b"/>`; }
  s += `<line x1="${sx + 46}" y1="${sy - 12}" x2="${ax - 46}" y2="${ay + 10}" class="sto-link lan"/><text x="540" y="140" class="sto-lt" text-anchor="middle">LAN</text><text x="540" y="154" class="sto-lt" text-anchor="middle">10.10.10.0/24</text>`;
  s += `<line x1="${ax}" y1="${ay + 72}" x2="${bx}" y2="${by - 30}" class="sto-link wan"/><text x="${ax + 12}" y="157" class="sto-lt">zfs send | ssh</text><text x="${ax + 12}" y="171" class="sto-lt">1 Gbit/s</text>`;
  for (const [n, [x, y]] of Object.entries(POS)) {
    const st = nodeState(L, n), click = on.has(n);
    s += `<g class="sto-node ${st.cls} ${sel === n ? 'sel' : ''} ${click ? 'live' : 'off'}"${click ? ` data-r="${n}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${n}"` : ''}><rect x="${x - 46}" y="${y - 26}" width="92" height="52" rx="8" class="sto-box"/>`;
    for (let k = 0; k < 3; k++) s += `<rect x="${x - 36}" y="${y - 18 + k * 13}" width="72" height="9" rx="2" class="sto-slot"/><circle cx="${x + 28}" cy="${y - 13.5 + k * 13}" r="2.2" class="sto-led"/>`;
    s += `<text x="${x}" y="${y + 42}" class="sto-nm">${esc(n)}</text><text x="${x}" y="${y + 56}" class="sto-st">${esc(st.label.length > 34 ? st.label.slice(0, 33) + '…' : st.label)}</text></g>`;
  }
  svg.innerHTML = s + '</g>';
}

G.ENGINE = ST.engine = {
  createLab: spec => ST.createLab(spec),
  api: ST.api,
  snapshot: L => ST.snapshot(L),
  restore: (spec, snap) => ST.restore(spec, snap),
  session, prompt, exec, complete, classify, tabInfo, legend, drawTopo,
  help: () => 'Tape « help » (Linux) ou « Get-Command » (PowerShell) pour la liste des commandes.',
  noHelpKey: true,
  termBanner: '« help » (bash) ou « Get-Command » (PowerShell) · Tab complète · ↑ ↓ historique.',
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
