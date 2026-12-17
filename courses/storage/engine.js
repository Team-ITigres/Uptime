/* Uptime · Stockage — noyau de l'interpréteur des terminaux et adaptateur officiel G.ENGINE.
   Linux (Debian 13) : bash minimal (variables, guillemets, globs, pipes, redirections, heredocs, scripts), coreutils,
   lsblk, blkid, wipefs, smartctl, systemctl, mount/fstab/findmnt, ip/ping/ssh, rsync, fio.
   Le reste des commandes vit dans des parties chargées juste après (liste files de catalog.js) :
   engine-volumes.js (mdadm, LVM, mkfs, NFS, targetcli, iscsiadm, multipath, zpool/zfs) et
   engine-pwsh.js (Windows Server 2025, SRV-FICHIERS01 : PowerShell 5.1 et vssadmin).
   Les parties partagent les aides du noyau par ST.sh (G.STO.sh) ; elles y déposent ce que le noyau rappelle.
   Toutes les commandes lisent et modifient l'état L de sim.js (G.STO) : les objectifs vérifient cet état. */
(function (G) {
'use strict';
const ST = G.STO;
if (!ST) throw new Error('storage : sim.js doit être chargé avant engine.js');
const U = ST.util, FS = ST.fs;
const { table, lsz, dfh, parseSize, ctime, lsTime, isoT, hex, uuid, KiB, MiB, GiB, p2 } = U;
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
  if (n === 'nfs-server' && h.nfs) X.nfsReexport(S, true);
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


// =====================================================================================  partage avec engine-volumes.js et engine-pwsh.js
// Aides du noyau lues par les parties ; elles y ajoutent nfsReexport (volumes) et CM, ALI, NATIVE (pwsh).
const X = ST.sh = { CMD, ONLY, WIN, R, E, H, ev, opts, cmd, errLine, exists, dev, sigOf, sigOff, fsOf, mountsOf, mode, hostOf, ipOf, reach };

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
    if (!words.length || /[|;]\s*$/.test(before)) cands = Object.values(X.CM).map(c => c.name).concat(Object.keys(X.NATIVE).filter(n => !n.includes('.')));
    else if (word.startsWith('-')) { const c = X.CM[X.ALI[words[0].toLowerCase()] || words[0].toLowerCase()]; if (c) cands = Object.keys(c.p).map(p => '-' + p); }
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