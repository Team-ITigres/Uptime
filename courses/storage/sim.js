/* Uptime · Stockage — modèle métier pur (sans DOM) : G.STO.
   État partagé L : disques physiques et SMART, grappes mdadm, LVM (dont instantanés copy-on-write),
   systèmes de fichiers XFS/ext4 et leurs fichiers, montages et fstab, pools et datasets ZFS (instantanés,
   send/receive), cible iSCSI LIO (targetcli), initiateurs open-iscsi, multipath, exports NFS,
   et côté Windows Server : initiateur iSCSI, MPIO, disques, volumes, partages SMB, clichés VSS.
   Les terminaux (engine.js) et les objectifs (labs.js) lisent et modifient ce même état. */
(function (G) {
'use strict';
const ST = G.STO = {};

// =====================================================================================  outils
function h32(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
function fmix(h) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
function hex(s, n) { let o = '', k = 0, x = h32(s); while (o.length < n) { x = fmix(x + Math.imul(++k, 0x9e3779b9)); o += x.toString(16).padStart(8, '0'); } return o.slice(0, n); }
const UPPER = 'ABCDEFGHJKLMNPQRSTVWXYZ0123456789';
function ser(s, n) { let o = '', x = h32(s); for (let i = 0; i < n; i++) { x = fmix(x + Math.imul(i + 1, 0x9e3779b9)); o += UPPER[x % UPPER.length]; } return o; }
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const KiB = 1024, MiB = KiB * 1024, GiB = MiB * 1024, TiB = GiB * 1024;
function uuid(s) { const x = hex(s, 32); return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-${'89ab'[parseInt(x[16], 16) % 4]}${x.slice(17, 20)}-${x.slice(20, 32)}`; }
function mdUuid(s) { const x = hex(s, 32); return [0, 8, 16, 24].map(i => x.slice(i, i + 8)).join(':'); }
function lvmUuid(s) { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let o = '', x = h32(s); for (let i = 0; i < 32; i++) { x = fmix(x + Math.imul(i + 1, 0x9e3779b9)); o += A[x % A.length]; } return [o.slice(0, 6), o.slice(6, 10), o.slice(10, 14), o.slice(14, 18), o.slice(18, 22), o.slice(22, 26), o.slice(26, 32)].join('-'); }
function zguid(s) { let a = BigInt(h32(s)), b = BigInt(fmix(h32(s) + 7)); return String((a << 32n | b) % 18446744073709551557n); }
function unit(b, base) { const u = 'KMGTPE'; let v = b / base, i = 0; while (v >= base && i < 5) { v /= base; i++; } return [v, u[i]]; }
function lsz(b) { if (b < 1024) return b + 'B'; const [v, u] = unit(b, 1024); const r = Math.round(v * 10) / 10; return (r % 1 ? r.toFixed(1) : String(r)) + u; }
function dfh(b) { if (b <= 0) return '0'; if (b < 1024) return b + ''; const [v, u] = unit(b, 1024); if (v < 10) { const c = Math.ceil(v * 10) / 10; return (c >= 10 ? '10' : c.toFixed(1)) + u; } return Math.ceil(v) + u; }
function lvsz(b) { const [v, u] = unit(b, 1024); return v.toFixed(2) + u.toLowerCase(); }
function lvsz2(b) { const [v, u] = unit(b, 1024); return v.toFixed(2) + ' ' + u + 'iB'; }
function zsz(b) { if (b < 1024) return Math.round(b) + 'B'; const [v, u] = unit(b, 1024); return (v < 10 ? (Math.round(v * 100) / 100).toString() : v < 100 ? (Math.round(v * 10) / 10).toString() : String(Math.round(v))) + u; }
function wsz(b) { const U = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']; let v = b, i = 0; while (v >= 1024 && i < 5) { v /= 1024; i++; } const r = v < 10 ? Math.round(v * 100) / 100 : v < 100 ? Math.round(v * 10) / 10 : Math.round(v); return r + ' ' + U[i]; }
function dec(b) { const [v, u] = unit(b, 1000); return (Math.round(v * 100) / 100) + ' ' + u + 'B'; }
function parseSize(s, def) { // LVM, zfs, fio : suffixes binaires (k, m, g, t, p), insensibles à la casse
  const m = String(s).trim().match(/^([+-]?)(\d+(?:\.\d+)?)([kmgtpe]?)(?:i?b)?$/i); if (!m) return null;
  const mul = { '': def || 1, k: KiB, m: MiB, g: GiB, t: TiB, p: TiB * 1024, e: TiB * 1048576 }[m[3].toLowerCase()];
  return { sign: m[1], bytes: Math.round(+m[2] * mul) };
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = n => String(n).padStart(2, '0');
function locd(sec) { return new Date((sec + 3600) * 1000); } // Europe/Paris en décembre : UTC+1
function ctime(sec) { const d = locd(sec); return `${DAYS[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} ${d.getUTCFullYear()}`; }
function lsTime(sec) { const d = locd(sec); return `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; }
function isoT(sec) { const d = locd(sec); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`; }
function zdate(sec) { const d = locd(sec); return `${DAYS[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} ${d.getUTCFullYear()}`; }
function table(rows, gap = 2, right = []) {
  if (!rows.length) return '';
  const w = []; rows.forEach(r => r.forEach((c, i) => { w[i] = Math.max(w[i] || 0, String(c).length); }));
  return rows.map(r => r.map((c, i) => { const s = String(c); if (right.includes(i)) return s.padStart(w[i]); return i === r.length - 1 ? s : s.padEnd(w[i]); }).join(' '.repeat(gap)).replace(/\s+$/, '')).join('\n');
}
function R(out, code, x) { return Object.assign({ out: out == null ? '' : String(out), code: code || 0 }, x || {}); }
function E(err, code, x) { return Object.assign({ out: '', err: String(err), code: code == null ? 1 : code }, x || {}); }
ST.util = { h32, hex, ser, clone, uuid, mdUuid, lvmUuid, zguid, lsz, dfh, lvsz, lvsz2, zsz, wsz, dec, parseSize, ctime, lsTime, isoT, zdate, table, R, E, KiB, MiB, GiB, TiB, p2, locd };

const T0 = Date.UTC(2026, 11, 14, 8, 0, 0) / 1000; // lundi 14 décembre 2026, 9 h (Paris)
ST.T0 = T0;

// =====================================================================================  journal
function ev(L, o) { L.ev.push(Object.assign({ at: L.clock }, o)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); }
function kmsg(L, host, msg) { const H = L.h[host]; if (!H || !H.dmesg) return; const t0 = L.clock - T0 + 412.3, t = Math.max(t0, (H.klast || 0) + 0.000184 + (H.dmesg.length % 7) * 0.000031).toFixed(6); H.klast = +t; /* horodatage strictement croissant, comme le noyau */ H.dmesg.push(`[${t.padStart(12)}] ${msg}`); if (H.dmesg.length > 300) H.dmesg.splice(0, H.dmesg.length - 300); }
ST.ev = ev; ST.kmsg = kmsg;

// =====================================================================================  systèmes de fichiers et arborescences
// Chaque « store » (racine de l'hôte, système de fichiers XFS/ext4, dataset ZFS) porte ses fichiers :
// files[chemin relatif] = { d: 1 } pour un répertoire, { c: texte, sz: octets, m: horodatage, o: propriétaire } pour un fichier.
function norm(p, cwd) {
  if (p == null || p === '') return cwd || '/';
  if (p[0] !== '/') p = (cwd === '/' ? '' : (cwd || '')) + '/' + p;
  const out = [];
  for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return '/' + out.join('/');
}
function storeOf(L, host, m) {
  const H = L.h[host];
  if (m.kind === 'root') return H.root;
  if (m.kind === 'zfs') { const ds = H.zfs && H.zfs.ds[m.ds]; return ds || { files: {}, size: 0, used: 0, id: 'void' }; }
  return L.fsx[m.fsid] || { files: {}, size: 0, used: 0, id: 'void' };
}
function mountAt(L, host, abs) {
  let best = null;
  for (const m of L.h[host].mounts) if (m.dir === '/' || abs === m.dir || abs.startsWith(m.dir + '/')) if (!best || m.dir.length > best.dir.length) best = m;
  return best;
}
function at(L, host, abs) {
  const m = mountAt(L, host, abs), st = storeOf(L, host, m);
  const rel = m.dir === '/' ? abs.slice(1) : abs.slice(m.dir.length + 1);
  if (m.kind === 'zfs') {
    const mm = rel.match(/^\.zfs\/snapshot\/([^/]+)(?:\/(.*))?$/);
    if (mm) { const sn = (st.snaps || []).find(s => s.name === mm[1]); if (sn) return { store: { files: sn.files, ro: true, id: st.id + '@' + sn.name, used: 0, size: 0 }, rel: mm[2] || '', m, snap: true }; }
  }
  return { store: st, rel, m };
}
function fstat(L, host, abs) {
  if (abs === '/') return { d: 1 };
  const H = L.h[host];
  if (H.mounts.some(m => m.dir === abs)) return { d: 1, mnt: true };
  const { store, rel, m } = at(L, host, abs);
  if (rel === '') return { d: 1 };
  if (m.kind === 'zfs' && (rel === '.zfs' || rel === '.zfs/snapshot')) return { d: 1, virt: true };
  const vf = vfile(L, host, abs); if (vf != null) return { c: vf, sz: vf.length, virt: true };
  return store.files[rel] || null;
}
function fread(L, host, abs) { const n = fstat(L, host, abs); return n && !n.d ? (n.c != null ? n.c : '') : null; }
function parentOf(abs) { const i = abs.lastIndexOf('/'); return i <= 0 ? '/' : abs.slice(0, i); }
function flist(L, host, abs) {
  const n = fstat(L, host, abs); if (!n || !n.d) return null;
  const { store, rel, m } = at(L, host, abs), names = new Set();
  if (m.kind === 'zfs' && rel === '.zfs') return ['snapshot'];
  if (m.kind === 'zfs' && rel === '.zfs/snapshot') return (store.snaps || []).map(s => s.name);
  const pre = rel === '' ? '' : rel + '/';
  for (const k of Object.keys(store.files)) if (k.startsWith(pre)) { const r = k.slice(pre.length); if (r) names.add(r.split('/')[0]); }
  for (const mm of L.h[host].mounts) if (mm.dir !== '/' && parentOf(mm.dir) === abs) names.add(mm.dir.slice(abs === '/' ? 1 : abs.length + 1));
  if (abs === '/sys/block') Object.values(L.h[host].disks || {}).filter(d => d.present).forEach(d => names.add(d.name));
  return [...names].sort();
}
function usedAdd(st, delta) { if (typeof st.used === 'number') st.used = Math.max(0, st.used + delta); }
function isRo(store, m) { return store.ro || (m.opts || '').split(',').includes('ro'); }
function fwrite(L, host, abs, content, append, opt) {
  opt = opt || {};
  const sp = sysWrite(L, host, abs, content); if (sp !== undefined) return sp;
  const par = fstat(L, host, parentOf(abs));
  if (!par || !par.d) return 'No such file or directory';
  const cur = fstat(L, host, abs);
  if (cur && cur.d) return 'Is a directory';
  const { store, rel, m } = at(L, host, abs);
  if (isRo(store, m)) return 'Read-only file system';
  const text = append && cur ? (cur.c || '') + content : content;
  const sz = opt.sz != null ? opt.sz : text.length, old = cur && !cur.virt ? (cur.sz || 0) : 0;
  if (store.size && store.used + sz - old > store.size) return 'No space left on device';
  store.files[rel] = { c: text, sz, m: L.clock, o: opt.o || (cur && cur.o) || 'root' };
  if (cur && cur.x) store.files[rel].x = true;
  usedAdd(store, sz - old); dirty(L, host, store, Math.max(sz, 4096));
  return null;
}
function fmkdir(L, host, abs, parents) {
  const ex = fstat(L, host, abs);
  if (ex) return parents && ex.d ? null : 'File exists';
  const par = parentOf(abs);
  if (!fstat(L, host, par)) { if (!parents) return 'No such file or directory'; const e = fmkdir(L, host, par, true); if (e) return e; }
  const { store, rel, m } = at(L, host, abs);
  if (isRo(store, m)) return 'Read-only file system';
  store.files[rel] = { d: 1, m: L.clock, o: 'root' }; dirty(L, host, store, 4096);
  return null;
}
function frm(L, host, abs, recursive) {
  const n = fstat(L, host, abs); if (!n) return 'No such file or directory';
  if (L.h[host].mounts.some(m => m.dir === abs || m.dir.startsWith(abs + '/'))) return 'Device or resource busy';
  if (n.d && !recursive) return 'Is a directory';
  const { store, rel, m } = at(L, host, abs);
  if (isRo(store, m)) return 'Read-only file system';
  let freed = 0;
  for (const k of Object.keys(store.files)) if (k === rel || k.startsWith(rel + '/')) { freed += store.files[k].sz || 0; delete store.files[k]; }
  usedAdd(store, -freed); dirty(L, host, store, 4096 + Math.round(freed * 0.0002));
  return null;
}
function ftree(L, host, abs) { // copie profonde d'un sous-arbre : [{ r: chemin relatif, n: nœud }]
  const n = fstat(L, host, abs); if (!n) return null;
  if (!n.d) return [{ r: '', n: clone(n) }];
  const { store, rel } = at(L, host, abs), out = [{ r: '', n: { d: 1 } }], pre = rel === '' ? '' : rel + '/';
  for (const k of Object.keys(store.files).sort()) if (k.startsWith(pre)) out.push({ r: k.slice(pre.length), n: clone(store.files[k]) });
  return out;
}
function fput(L, host, abs, items, keepOwner) { // écrit un sous-arbre (cp -a, rsync, tar -x)
  for (const it of items) {
    const p = it.r ? abs + '/' + it.r : abs;
    if (it.n.d) { const e = fmkdir(L, host, p, true); if (e && e !== 'File exists') return e; continue; }
    const e = fwrite(L, host, p, it.n.c || '', false, { sz: it.n.sz || 0, o: keepOwner ? it.n.o : 'root' }); if (e) return e;
  }
  return null;
}
function fsizeTree(L, host, abs) { const t = ftree(L, host, abs); return t ? t.reduce((a, x) => a + (x.n.sz || 0), 0) : 0; }
ST.fs = { norm, stat: fstat, read: fread, write: fwrite, mkdir: fmkdir, rm: frm, list: flist, tree: ftree, put: fput, size: fsizeTree, at, mountAt, parentOf };
function seed(store, rel, c, x) { // pose un fichier et ses répertoires parents (états initiaux)
  const parts = rel.split('/');
  for (let i = 1; i < parts.length; i++) { const d = parts.slice(0, i).join('/'); if (!store.files[d]) store.files[d] = { d: 1, m: T0 - 86400 * 30, o: (x && x.o) || 'root' }; }
  if (c === null) store.files[rel] = { d: 1, m: T0 - 86400 * 30, o: (x && x.o) || 'root' };
  else store.files[rel] = { c, sz: x && x.sz != null ? x.sz : c.length, m: (x && x.m) || T0 - 86400 * 30, o: (x && x.o) || 'root' };
}
ST.seed = seed;

// fichiers virtuels (/proc, /sys)
function vfile(L, host, abs) {
  const H = L.h[host];
  if (abs === '/proc/mdstat') return mdstat(L, host);
  if (abs === '/proc/mounts' || abs === '/etc/mtab') return H.mounts.map(m => `${m.src} ${m.dir} ${m.type} ${m.opts || 'rw,relatime'} 0 0`).join('\n') + '\n';
  if (abs === '/proc/partitions') return 'major minor  #blocks  name\n\n' + blockDevs(L, host).filter(d => d.type === 'disk' || d.type === 'part' || d.type.startsWith('raid')).map(d => `${String(d.maj).padStart(4)} ${String(d.min).padStart(7)} ${String(Math.floor(d.size / 1024)).padStart(10)} ${d.name}`).join('\n') + '\n';
  let m = abs.match(/^\/sys\/block\/([^/]+)\/queue\/rotational$/); if (m) { const d = H.disks[m[1]]; return d && d.present ? (d.rota ? '1\n' : '0\n') : null; }
  m = abs.match(/^\/sys\/block\/([^/]+)\/device\/model$/); if (m) { const d = H.disks[m[1]]; return d && d.present ? d.model + '\n' : null; }
  return null;
}
function sysWrite(L, host, abs, content) {
  const H = L.h[host];
  let m = abs.match(/^\/sys\/block\/([^/]+)\/device\/delete$/);
  if (m) { const d = H.disks[m[1]]; if (!d || !d.present) return 'No such file or directory'; if (String(content).trim() !== '1') return 'Invalid argument'; diskRemove(L, host, d); return null; }
  m = abs.match(/^\/sys\/class\/scsi_host\/host\d+\/scan$/);
  if (m) { scsiRescan(L, host); return null; }
  if (/^\/(proc|sys)\//.test(abs)) return 'Permission denied';
  return undefined;
}
function dirty(L, host, store, bytes) {
  if (!store || !store.id) return;
  if (store.zfs) store.mod = true;
  for (const hn of Object.keys(L.h)) {
    const H = L.h[hn]; if (!H.vg) continue;
    for (const vg of Object.values(H.vg)) for (const lv of Object.values(vg.lvs)) {
      if (!lv.snap || !lv.snap.valid) continue;
      const org = vg.lvs[lv.snap.origin]; if (!org) continue;
      const sig = sigOf(L, lvKey(hn, vg.name, org.name));
      if (sig && sig.fsid === store.id) {
        lv.snap.used += bytes;
        if (lv.snap.used > lv.snap.cow) { lv.snap.valid = false; lv.snap.used = lv.snap.cow; kmsg(L, hn, 'device-mapper: snapshots: Invalidating snapshot: Unable to allocate exception.'); ev(L, { t: 'snap-invalid', host: hn, lv: vg.name + '/' + lv.name }); }
      }
    }
  }
}

// =====================================================================================  périphériques blocs
function newHost(name, o) {
  return Object.assign({ name, kind: 'linux', ips: [], root: { id: 'root:' + name, type: 'ext4', size: 40 * GiB, used: 6.2 * GiB, files: {} },
    mounts: [{ dir: '/', kind: 'root', src: '/dev/mapper/vg_sys-lv_root', type: 'ext4', opts: 'rw,relatime,errors=remount-ro' }],
    disks: {}, parts: {}, md: {}, vg: {}, pv: {}, dmSeq: 0, dm: {}, dmesg: [], svc: {}, fstabSeen: '' }, o || {});
}
function addDisk(H, o) {
  const i = Object.keys(H.disks).filter(n => /^sd/.test(n)).length;
  H.disks[o.name] = Object.assign({ present: true, rota: 1, tran: 'sas', lsec: 512, psec: 4096, smart: { health: 'PASSED', realloc: 0, pending: 0, unc: 0, hours: 120, temp: 33, crc: 0, tests: [] },
    maj: /^nvme/.test(o.name) ? 259 : 8, min: /^nvme/.test(o.name) ? 0 : 16 * (o.name.charCodeAt(2) - 97), hctl: `0:0:${i}:0` }, o);
  return H.disks[o.name];
}
const keyOf = (host, canon) => host + ':' + canon;
const lvKey = (host, vg, lv) => keyOf(host, `/dev/mapper/${vg}-${lv}`);
function sigOf(L, key) { const b = L.blk[key]; return b && b.sigs && b.sigs[0] || null; }
function setSig(L, key, sig) { L.blk[key] = { sigs: sig ? [sig] : [] }; }
function addSig(L, key, sig) { (L.blk[key] = L.blk[key] || { sigs: [] }).sigs.push(sig); }
ST.sigOf = sigOf; ST.setSig = setSig; ST.keyOf = keyOf; ST.lvKey = lvKey;

// liste de tous les périphériques blocs visibles sur un hôte (pour lsblk, blkid, résolutions)
function blockDevs(L, host) {
  const H = L.h[host], out = [];
  for (const d of Object.values(H.disks)) if (d.present) out.push({ name: d.name, path: '/dev/' + d.name, type: 'disk', size: d.size, key: d.backing || keyOf(host, '/dev/' + d.name), maj: d.maj, min: d.min, model: d.model, serial: d.serial, rota: d.rota, tran: d.tran, wwn: d.wwn, disk: d, parents: [] });
  for (const p of Object.values(H.parts)) { const d = H.disks[p.parent]; if (d && d.present) out.push({ name: p.name, path: '/dev/' + p.name, type: 'part', size: p.size, key: keyOf(host, '/dev/' + p.name), maj: d.maj, min: d.min + p.num, parents: [p.parent], rota: d.rota }); }
  for (const md of Object.values(H.md)) if (md.state !== 'stopped') out.push({ name: md.name, path: '/dev/' + md.name, type: 'raid' + md.level, size: mdSize(L, host, md), key: keyOf(host, '/dev/' + md.name), maj: 9, min: +md.name.slice(2), parents: md.members.filter(x => x.st !== 'removed' && x.st !== 'faulty').map(x => x.dev), md, rota: 1 });
  for (const mp of Object.values(H.mp ? H.mp.maps : {})) { if (!mp.paths.length) continue; out.push({ name: mp.name, path: '/dev/mapper/' + mp.name, type: 'mpath', size: mp.size, key: mp.key, maj: 254, min: H.dm['mp:' + mp.name], parents: mp.paths.map(p => p.dev), mp, rota: 1 }); }
  for (const vg of Object.values(H.vg)) for (const lv of Object.values(vg.lvs)) {
    if (!lv.active) continue;
    out.push({ name: `${vg.name}-${lv.name}`, path: `/dev/mapper/${vg.name}-${lv.name}`, type: 'lvm', size: lv.snap ? vg.lvs[lv.snap.origin].size : lv.size, key: lvKey(host, vg.name, lv.name), maj: 254, min: H.dm[vg.name + '/' + lv.name], parents: vg.pvs.map(p => p.replace('/dev/', '').replace('mapper/', '')), lv, vg, rota: 1 });
  }
  return out;
}
function resolveDev(L, host, p) {
  if (!p) return null;
  const H = L.h[host], devs = blockDevs(L, host);
  let m = p.match(/^(UUID|LABEL)=["']?([^"']+)["']?$/);
  if (m) { const pri = t => t === 'mpath' ? 0 : t === 'lvm' ? 1 : t.startsWith('raid') ? 2 : 3; for (const d of devs.slice().sort((x, y) => pri(x.type) - pri(y.type))) { const s = sigOf(L, d.key); if (s && ((m[1] === 'UUID' && s.uuid === m[2]) || (m[1] === 'LABEL' && s.label === m[2]))) return d; } return null; }
  m = p.match(/^\/dev\/dm-(\d+)$/); if (m) { const k = Object.keys(H.dm).find(x => H.dm[x] === +m[1]); if (k) { if (k.startsWith('mp:')) return devs.find(d => d.type === 'mpath' && d.name === k.slice(3)) || null; const [vg, lv] = k.split('/'); return devs.find(d => d.name === `${vg}-${lv}`) || null; } return null; }
  m = p.match(/^\/dev\/disk\/by-id\/(.+)$/); if (m) { const base = m[1].replace(/-part\d+$/, ''), pn = (m[1].match(/-part(\d+)$/) || [])[1]; const d = Object.values(H.disks).find(x => x.present && x.byid === base); if (!d) return null; return devs.find(x => x.name === d.name + (pn || '')) || null; }
  m = p.match(/^\/dev\/md\/(.+)$/); if (m) { const md = Object.values(H.md).find(x => x.name === 'md' + m[1] || x.hname === m[1] || x.hname === host + ':' + m[1]); return md ? devs.find(d => d.name === md.name) || null : null; }
  m = p.match(/^\/dev\/([^/]+)\/([^/]+)$/); if (m && H.vg[m[1]]) return devs.find(d => d.name === `${m[1]}-${m[2]}`) || null;
  return devs.find(d => d.path === p) || null;
}
ST.blockDevs = blockDevs; ST.resolveDev = resolveDev;
function holders(L, host, d) { // qui utilise ce périphérique ? (md, PV, multipath, montage, zfs)
  const H = L.h[host];
  for (const md of Object.values(H.md)) if (md.state !== 'stopped' && md.members.some(x => x.dev === d.name && x.st !== 'removed' && x.st !== 'faulty')) return 'md:' + md.name;
  if (H.pv[d.path] && H.pv[d.path].vg) return 'vg:' + H.pv[d.path].vg;
  if (H.mp) for (const mp of Object.values(H.mp.maps)) if (mp.paths.some(p => p.dev === d.name)) return 'mp:' + mp.name;
  if (H.mounts.some(m => m.key === d.key)) return 'mnt';
  if (H.lio && lioUses(L, host, d.path)) return 'lio';
  if (H.zfs) for (const pl of Object.values(H.zfs.pools)) for (const v of pl.vdevs) if (v.disks.some(x => x.dev === d.name || x.dev + '1' === d.name)) return 'zfs:' + pl.name;
  if (d.type === 'disk') for (const p of Object.values(H.parts)) if (p.parent === d.name) { const h = holders(L, host, { name: p.name, path: '/dev/' + p.name, key: keyOf(host, '/dev/' + p.name), type: 'part' }); if (h) return h; }
  return null;
}
ST.holders = holders;
function diskRemove(L, host, d) {
  const H = L.h[host];
  kmsg(L, host, `sd ${d.hctl}: [${d.name}] Synchronizing SCSI cache`);
  if (d.rota) kmsg(L, host, `sd ${d.hctl}: [${d.name}] Stopping disk`);
  d.present = false;
  for (const p of Object.keys(H.parts)) if (H.parts[p].parent === d.name) H.parts[p].gone = true;
  for (const md of Object.values(H.md)) { const x = md.members.find(y => y.dev === d.name && y.st !== 'removed'); if (x && x.st !== 'faulty') mdFail(L, host, md, x, true); }
  ev(L, { t: 'disk-delete', host, dev: d.name });
}
function scsiRescan(L, host) {
  const H = L.h[host];
  for (const d of Object.values(H.disks)) if (!d.present && d.inSlot !== false && !d.backing) { d.present = true; kmsg(L, host, `scsi ${d.hctl}: Direct-Access     ${(d.model || '').padEnd(16).slice(0, 16)} SN04 PQ: 0 ANSI: 7`); kmsg(L, host, `sd ${d.hctl}: [${d.name}] ${Math.floor(d.size / 512)} 512-byte logical blocks: (${dec(d.size)}/${lsz(d.size).replace(/([KMGT])$/, ' $1iB')})`); }
  ev(L, { t: 'scsi-rescan', host });
}

// =====================================================================================  SMART
function smartAttrs(d) {
  const s = d.smart, bad = s.realloc > 1000;
  const pc = v => String(v).padStart(3, '0');
  const poh = pc(Math.max(1, 100 - Math.floor(s.hours / 1000)));
  return [
    [1, 'Raw_Read_Error_Rate', '0x000f', bad ? '062' : '083', bad ? '055' : '064', '044', 'Pre-fail', 'Always', '-', String(bad ? 184227119 : 0)],
    [3, 'Spin_Up_Time', '0x0003', '091', '091', '000', 'Pre-fail', 'Always', '-', '0'],
    [4, 'Start_Stop_Count', '0x0032', '100', '100', '020', 'Old_age', 'Always', '-', String(Math.max(12, Math.round(s.hours / 700)))],
    [5, 'Reallocated_Sector_Ct', '0x0033', bad ? '008' : '100', bad ? '008' : '100', '010', 'Pre-fail', 'Always', bad ? 'FAILING_NOW' : '-', String(s.realloc)],
    [7, 'Seek_Error_Rate', '0x000f', '088', '060', '045', 'Pre-fail', 'Always', '-', '682140237'],
    [9, 'Power_On_Hours', '0x0032', poh, poh, '000', 'Old_age', 'Always', '-', String(s.hours)],
    [10, 'Spin_Retry_Count', '0x0013', '100', '100', '097', 'Pre-fail', 'Always', '-', '0'],
    [187, 'Reported_Uncorrect', '0x0032', bad ? '001' : '100', bad ? '001' : '100', '000', 'Old_age', 'Always', '-', String(s.unc)],
    [190, 'Airflow_Temperature_Cel', '0x0022', pc(100 - s.temp), '058', '040', 'Old_age', 'Always', '-', `${s.temp} (Min/Max 21/42)`],
    [194, 'Temperature_Celsius', '0x0022', pc(s.temp), '042', '000', 'Old_age', 'Always', '-', `${s.temp} (0 21 0 0 0)`],
    [197, 'Current_Pending_Sector', '0x0012', bad ? '091' : '100', bad ? '091' : '100', '000', 'Old_age', 'Always', '-', String(s.pending)],
    [198, 'Offline_Uncorrectable', '0x0010', bad ? '091' : '100', bad ? '091' : '100', '000', 'Old_age', 'Offline', '-', String(s.pending)],
    [199, 'UDMA_CRC_Error_Count', '0x003e', '200', '200', '000', 'Old_age', 'Always', '-', String(s.crc)],
  ];
}
const SMART_HEAD = 'smartctl 7.4 2023-08-01 r5530 [x86_64-linux-6.12.57+deb13-amd64] (local build)\nCopyright (C) 2002-23, Bruce Allen, Christian Franke, www.smartmontools.org\n';
function smartReport(L, host, d, what) {
  const s = d.smart, out = [SMART_HEAD], failed = s.health !== 'PASSED';
  if (d.name.startsWith('nvme')) {
    if (what.info) out.push('=== START OF INFORMATION SECTION ===', `Model Number:                       ${d.model}`, `Serial Number:                      ${d.serial}`, 'Firmware Version:                   GDC7502Q', `Total NVM Capacity:                 ${d.size.toLocaleString('en-US')} [${dec(d.size)}]`, 'Namespace 1 Formatted LBA Size:     512', `Local Time is:                      ${ctime(L.clock)} CET`, '');
    out.push('=== START OF SMART DATA SECTION ===', 'SMART overall-health self-assessment test result: PASSED');
    if (what.attr) out.push('', 'SMART/Health Information (NVMe Log 0x02)', 'Critical Warning:                   0x00', 'Temperature:                        38 Celsius', 'Available Spare:                    100%', 'Available Spare Threshold:          10%', 'Percentage Used:                    4%', 'Data Units Read:                    61,224,904 [31.3 TB]', 'Data Units Written:                 48,113,527 [24.6 TB]', `Power On Hours:                     ${s.hours.toLocaleString('en-US')}`, 'Unsafe Shutdowns:                   7', 'Media and Data Integrity Errors:    0', 'Error Information Log Entries:      0');
    return out.join('\n');
  }
  if (d.backing) return SMART_HEAD + `\n/dev/${d.name}: Unknown USB bridge or SCSI device\nSMART support is: Unavailable - device lacks SMART capability.\n\nA mandatory SMART command failed: exiting. To continue, add one or more '-T permissive' options.`;
  if (what.info) out.push('=== START OF INFORMATION SECTION ===', `Device Model:     ${d.model}`, `Serial Number:    ${d.serial}`, `LU WWN Device Id: ${String(d.wwn).replace(/^0x/, '').replace(/^(.)(.{6})(.*)$/, '$1 $2 $3')}`, `Firmware Version: ${d.fw || 'SN04'}`, `User Capacity:    ${d.size.toLocaleString('en-US')} bytes [${dec(d.size)}]`, `Sector Sizes:     ${d.lsec} bytes logical, ${d.psec} bytes physical`, `Rotation Rate:    ${d.rpm || 7200} rpm`, 'Form Factor:      3.5 inches', 'ATA Version is:   ACS-4 (minor revision not indicated)', 'SATA Version is:  SATA 3.3, 6.0 Gb/s (current: 6.0 Gb/s)', `Local Time is:    ${ctime(L.clock)} CET`, 'SMART support is: Available - device has SMART capability.', 'SMART support is: Enabled', '');
  out.push('=== START OF READ SMART DATA SECTION ===');
  out.push('SMART overall-health self-assessment test result: ' + (failed ? 'FAILED!' : 'PASSED'));
  if (failed) out.push('Drive failure expected in less than 24 hours. SAVE ALL DATA.', 'See vendor-specific Attribute list for failed Attributes.');
  if (what.attr || (failed && what.health)) {
    const rows = smartAttrs(d).filter(r => what.attr || r[8] !== '-');
    out.push('', 'SMART Attributes Data Structure revision number: 10', 'Vendor Specific SMART Attributes with Thresholds:', 'ID# ATTRIBUTE_NAME          FLAG     VALUE WORST THRESH TYPE      UPDATED  WHEN_FAILED RAW_VALUE');
    rows.forEach(r => out.push(`${String(r[0]).padStart(3)} ${r[1].padEnd(23)} ${r[2]}   ${r[3]}   ${r[4]}   ${r[5]}    ${r[6].padEnd(9)} ${r[7].padEnd(8)} ${r[8].padEnd(11)} ${r[9]}`));
  }
  if (what.log) {
    out.push('', 'SMART Self-test log structure revision number 1');
    if (!s.tests.length) out.push('No self-tests have been logged.  [To run self-tests, use: smartctl -t]');
    else { out.push('Num  Test_Description    Status                  Remaining  LifeTime(hours)  LBA_of_first_error'); s.tests.slice().reverse().forEach((t, i) => { const done = L.clock >= t.end; out.push(`# ${String(i + 1).padStart(2)}  ${(t.kind === 'long' ? 'Extended offline' : 'Short offline').padEnd(19)} ${(done ? (failed ? 'Completed: read failure' : 'Completed without error') : 'Self-test routine in progress').padEnd(23)} ${done ? (failed ? '      90%' : '      00%') : '      90%'}     ${String(s.hours).padStart(9)}         ${done && failed ? '2917744112' : '-'}`); }); }
  }
  return out.join('\n');
}
ST.smartReport = smartReport;

// =====================================================================================  RAID logiciel (mdadm)
const parity = { 0: 0, 5: 1, 6: 2 };
function mdPer(L, host, md) { const H = L.h[host]; const sizes = md.members.map(x => (H.disks[x.dev] || H.parts[x.dev] || { size: 0 }).size).filter(Boolean); const min = sizes.length ? Math.min(...sizes) : 0; const ch = (md.chunk || 512) * KiB; return Math.floor((min - 264192 * 512) / ch) * ch; }
function mdSize(L, host, md) { const per = md.per || mdPer(L, host, md); if (md.level === 1) return per; if (md.level === 10) return per * md.n / 2; return per * (md.n - (parity[md.level] || 0)); }
function mdTol(md) { return md.level === 1 ? md.n - 1 : md.level === 10 ? 1 : parity[md.level] || 0; }
function mdTick(L, host, md) {
  if (md.sync && L.clock >= md.sync.start + md.sync.dur) {
    md.members.forEach(x => { if (x.st === 'rebuild') x.st = 'active'; });
    kmsg(L, host, `md: ${md.sync.kind === 'resync' ? 'resync' : 'recovery'} of RAID array ${md.name} done`);
    md.sync = null; md.events += 2;
  }
}
function mdActive(md) { return md.members.filter(x => x.st === 'active').length; }
function mdState(L, host, md) {
  mdTick(L, host, md);
  const act = mdActive(md), s = ['clean'];
  if (act + md.members.filter(x => x.st === 'rebuild').length < md.n - mdTol(md)) return 'clean, FAILED';
  if (act < md.n) s.push('degraded');
  if (md.sync) s.push(md.sync.kind === 'resync' ? 'resyncing' : 'recovering');
  return s.join(', ');
}
function syncPct(L, md) { return md.sync ? Math.min(99.9, Math.max(0, (L.clock - md.sync.start) / md.sync.dur * 100)) : 100; }
function mdstat(L, host) {
  const H = L.h[host], out = ['Personalities : [raid1] [raid0] [raid6] [raid5] [raid4] [raid10] '];
  for (const md of Object.values(H.md || {}).sort((a, b) => b.name.localeCompare(a.name))) {
    if (md.state === 'stopped') continue;
    mdTick(L, host, md);
    const mem = md.members.filter(x => x.st !== 'removed').slice().sort((a, b) => b.idx - a.idx).map(x => `${x.dev}[${x.idx}]${x.st === 'faulty' ? '(F)' : x.st === 'spare' ? '(S)' : ''}`).join(' ');
    const slots = []; for (let i = 0; i < md.n; i++) slots.push(md.members.some(y => y.slot === i && y.st === 'active') ? 'U' : '_');
    const blocks = Math.floor(mdSize(L, host, md) / 1024);
    out.push(`${md.name} : active raid${md.level} ${mem}`);
    out.push(md.level === 1 ? `      ${blocks} blocks super 1.2 [${md.n}/${mdActive(md)}] [${slots.join('')}]` : `      ${blocks} blocks super 1.2 level ${md.level}, ${md.chunk}k chunk, algorithm 2 [${md.n}/${mdActive(md)}] [${slots.join('')}]`);
    if (md.sync) {
      const pct = syncPct(L, md), done = Math.floor(pct * 20 / 100), per = Math.floor(mdPer(L, host, md) / 1024), left = Math.max(1, md.sync.dur - (L.clock - md.sync.start));
      out.push(`      [${'='.repeat(done)}>${'.'.repeat(Math.max(0, 20 - done))}]  ${md.sync.kind} = ${pct.toFixed(1).padStart(4)}% (${Math.floor(per * pct / 100)}/${per}) finish=${(left / 60).toFixed(1)}min speed=${md.sync.speed || 189740}K/sec`);
    }
    if (md.bitmap) out.push(`      bitmap: ${md.sync ? 30 : 0}/30 pages [${md.sync ? 120 : 0}KB], 65536KB chunk`);
    out.push('');
  }
  out.push('unused devices: <none>');
  return out.join('\n') + '\n';
}
function mdDetail(L, host, md) {
  const H = L.h[host], st = mdState(L, host, md), size = mdSize(L, host, md), per = mdPer(L, host, md);
  const work = md.members.filter(x => x.st !== 'faulty' && x.st !== 'removed').length, failed = md.members.filter(x => x.st === 'faulty').length, spares = md.members.filter(x => x.st === 'spare' || x.st === 'rebuild').length;
  const kib = b => `${Math.floor(b / 1024)} (${(b / TiB).toFixed(2)} TiB ${(b / 1e12).toFixed(2)} TB)`;
  const o = [`/dev/${md.name}:`, '           Version : 1.2', `     Creation Time : ${ctime(md.created)}`, `        Raid Level : raid${md.level}`, `        Array Size : ${kib(size)}`, `     Used Dev Size : ${kib(per)}`, `      Raid Devices : ${md.n}`, `     Total Devices : ${md.members.filter(x => x.st !== 'removed').length}`, '       Persistence : Superblock is persistent', ''];
  if (md.bitmap) o.push('     Intent Bitmap : Internal', '');
  o.push(`       Update Time : ${ctime(md.updated || md.created)}`, `             State : ${st} `, `    Active Devices : ${mdActive(md)}`, `   Working Devices : ${work}`, `    Failed Devices : ${failed}`, `     Spare Devices : ${spares}`, '');
  if (md.level !== 1) o.push('            Layout : left-symmetric', `        Chunk Size : ${md.chunk}K`, '');
  o.push(`Consistency Policy : ${md.bitmap ? 'bitmap' : 'resync'}`, '');
  if (md.sync) o.push(`    ${md.sync.kind === 'resync' ? ' Resync' : 'Rebuild'} Status : ${Math.floor(syncPct(L, md))}% complete`, '');
  o.push(`              Name : ${md.hname}  (local to host ${host})`, `              UUID : ${md.uuid}`, `            Events : ${md.events}`, '', '    Number   Major   Minor   RaidDevice State');
  const dv = x => H.disks[x.dev] || { maj: 8, min: 0 };
  // printf de mdadm (Detail.c) : "   %5d   %5d    %5d    %5d     ", emplacements vides listés à leur rang
  const row = (n, ma, mi, rd, st) => `   ${String(n).padStart(5)}   ${String(ma).padStart(5)}    ${String(mi).padStart(5)}    ${String(rd).padStart(5)}      ${st}`;
  for (let i = 0; i < md.n; i++) {
    const x = md.members.find(y => y.slot === i && (y.st === 'active' || y.st === 'rebuild'));
    o.push(x ? row(x.idx, dv(x).maj, dv(x).min, i, `${x.st === 'rebuild' ? 'spare rebuilding' : 'active sync'}   /dev/${x.dev}`) : row('-', 0, 0, i, 'removed'));
  }
  const rest = md.members.filter(x => x.st === 'spare' || x.st === 'faulty');
  if (rest.length) { o.push(''); rest.forEach(x => o.push(row(x.idx, dv(x).maj, dv(x).min, '-', `${x.st === 'spare' ? 'spare' : 'faulty'}   /dev/${x.dev}`))); }
  return o.join('\n');
}
function mdScanLine(md) { const sp = md.members.filter(x => x.st === 'spare').length; return `ARRAY /dev/${md.name} metadata=1.2${sp ? ' spares=' + sp : ''} name=${md.hname} UUID=${md.uuid}`; }
function raidSig(md, dev) { return { t: 'linux_raid_member', uuid: md.uuid.replace(/:/g, '').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'), label: md.hname, sub: uuid(dev + md.uuid) }; }
function mdCreate(L, host, o) { // o : { name, level, n, devs, spares, chunk, bitmap }
  const H = L.h[host], md = { name: o.name, level: o.level, n: o.n, chunk: o.level === 1 ? 0 : (o.chunk || 512), uuid: mdUuid(host + o.name + L.clock), hname: host + ':' + o.name.replace(/^md/, ''), created: L.clock, updated: L.clock, events: 2, bitmap: !!o.bitmap, members: [], state: 'active', sync: null };
  o.devs.forEach((d, i) => md.members.push({ dev: d, slot: i, idx: i, st: 'active' }));
  (o.spares || []).forEach((d, i) => md.members.push({ dev: d, slot: -1, idx: o.devs.length + i, st: 'spare' }));
  md.per = mdPer(L, host, md);
  if (o.level !== 0) md.sync = { kind: 'resync', start: L.clock, dur: Math.round(md.per / (189740 * 1024)), speed: 189740 };
  H.md[o.name] = md;
  o.devs.concat(o.spares || []).forEach(d => setSig(L, keyOf(host, '/dev/' + d), raidSig(md, d)));
  setSig(L, keyOf(host, '/dev/' + o.name), null);
  kmsg(L, host, `md/raid:${o.name}: raid level ${o.level} active with ${o.n} out of ${o.n} devices, algorithm 2`);
  kmsg(L, host, `${o.name}: detected capacity change from 0 to ${mdSize(L, host, md)}`);
  if (md.sync) kmsg(L, host, `md: resync of RAID array ${o.name}`);
  return md;
}
function mdFail(L, host, md, x, auto) {
  x.st = 'faulty'; md.events += 1; md.updated = L.clock;
  kmsg(L, host, `md/raid:${md.name}: Disk failure on ${x.dev}, disabling device.`);
  kmsg(L, host, `md/raid:${md.name}: Operation continuing on ${mdActive(md)} devices.`);
  const slot = x.slot; x.slot = -1;
  const sp = md.members.find(y => y.st === 'spare');
  if (sp && slot >= 0) { sp.st = 'rebuild'; sp.slot = slot; md.sync = { kind: 'recovery', start: L.clock, dur: Math.round(md.per / (172000 * 1024)), speed: 172000 }; kmsg(L, host, `md: recovery of RAID array ${md.name}`); }
  ev(L, { t: 'md-fail', host, md: md.name, dev: x.dev, auto: !!auto });
}
function mdAdd(L, host, md, dev) {
  const idx = Math.max(-1, ...md.members.map(y => y.idx)) + 1, free = [];
  for (let i = 0; i < md.n; i++) if (!md.members.some(x => x.slot === i && (x.st === 'active' || x.st === 'rebuild'))) free.push(i);
  const x = { dev, slot: -1, idx, st: 'spare' };
  md.members.push(x); md.events += 1; md.updated = L.clock;
  setSig(L, keyOf(host, '/dev/' + dev), raidSig(md, dev));
  if (free.length && !md.sync) { x.st = 'rebuild'; x.slot = free[0]; md.sync = { kind: 'recovery', start: L.clock, dur: Math.round(md.per / (172000 * 1024)), speed: 172000 }; kmsg(L, host, `md: recovery of RAID array ${md.name}`); }
  return x;
}
ST.md = { size: mdSize, per: mdPer, state: mdState, mdstat, detail: mdDetail, scanLine: mdScanLine, create: mdCreate, fail: mdFail, add: mdAdd, active: mdActive, tick: mdTick, syncPct, tol: mdTol };

// =====================================================================================  LVM
const EXT = 4 * MiB;
function pvSize(dsize) { return Math.floor((dsize - MiB) / EXT) * EXT; }
function vgSize(L, host, vg) { const H = L.h[host]; return vg.pvs.reduce((a, p) => a + (H.pv[p] ? H.pv[p].size : 0), 0); }
function vgUsed(vg) { return Object.values(vg.lvs).reduce((a, lv) => a + (lv.snap ? lv.snap.cow : lv.size), 0); }
function vgFree(L, host, vg) { return vgSize(L, host, vg) - vgUsed(vg); }
function lvOpen(L, host, vg, lv) { const k = lvKey(host, vg.name, lv.name); return L.h[host].mounts.some(m => m.key === k) || lioUses(L, host, `/dev/${vg.name}/${lv.name}`); }
function lvAttr(L, host, vg, lv) {
  const hasSnap = Object.values(vg.lvs).some(x => x.snap && x.snap.origin === lv.name);
  const merging = Object.values(vg.lvs).some(x => x.snap && x.snap.origin === lv.name && x.snap.merge);
  if (lv.snap) return `${lv.snap.merge ? 'S' : 's'}wi-${lv.active ? (lv.snap.valid ? 'a' : 'I') : '-'}${lvOpen(L, host, vg, lv) ? 'o' : '-'}s---`;
  return `${merging ? 'O' : hasSnap ? 'o' : '-'}wi-${lv.active ? 'a' : '-'}${lvOpen(L, host, vg, lv) ? 'o' : '-'}${hasSnap ? 's' : '-'}---`;
}
function lvCreate(L, host, vg, name, size, snapOf) {
  const H = L.h[host];
  const lv = { name, size, uuid: lvmUuid(host + vg.name + name + L.clock), active: true, created: L.clock };
  if (snapOf) {
    const org = vg.lvs[snapOf];
    lv.size = org.size; lv.snap = { origin: snapOf, cow: size, used: Math.round(size * 0.0001), valid: true, merge: false, at: L.clock };
    // l'instantané fige le contenu : copie logique du système de fichiers, avec le même UUID
    const sig = sigOf(L, lvKey(host, vg.name, snapOf));
    if (sig && sig.fsid && L.fsx[sig.fsid]) { const fid = 'fs-' + hex(host + name + L.clock, 8); L.fsx[fid] = Object.assign(clone(L.fsx[sig.fsid]), { id: fid, snapOf: sig.fsid }); setSig(L, lvKey(host, vg.name, name), Object.assign({}, sig, { fsid: fid })); }
    else setSig(L, lvKey(host, vg.name, name), sig ? Object.assign({}, sig) : null);
  } else setSig(L, lvKey(host, vg.name, name), null);
  vg.lvs[name] = lv; H.dm[vg.name + '/' + name] = H.dmSeq++;
  return lv;
}
function lvMerge(L, host, vg, snap) {
  const H = L.h[host], org = vg.lvs[snap.snap.origin];
  const sSig = sigOf(L, lvKey(host, vg.name, snap.name)), oSig = sigOf(L, lvKey(host, vg.name, org.name));
  if (sSig && oSig && L.fsx[sSig.fsid] && L.fsx[oSig.fsid]) {
    const src = L.fsx[sSig.fsid], dst = L.fsx[oSig.fsid];
    dst.files = clone(src.files); dst.used = src.used; dst.size = src.size;
  }
  if (sSig && sSig.fsid) delete L.fsx[sSig.fsid];
  delete L.blk[lvKey(host, vg.name, snap.name)];
  delete vg.lvs[snap.name]; delete H.dm[vg.name + '/' + snap.name];
  kmsg(L, host, `device-mapper: snapshots: Merge of ${vg.name}-${snap.name} into ${vg.name}-${org.name} complete`);
  ev(L, { t: 'lv-merged', host, vg: vg.name, origin: org.name, snap: snap.name });
}
ST.lvm = { EXT, pvSize, vgSize, vgUsed, vgFree, attr: lvAttr, create: lvCreate, merge: lvMerge, open: lvOpen };

// =====================================================================================  systèmes de fichiers
function mkfs(L, host, d, type, label) {
  const fid = 'fs-' + hex(host + d.key + type + L.clock + (label || ''), 8), u = uuid(fid);
  L.fsx[fid] = { id: fid, type, uuid: u, label: label || '', size: d.size, used: type === 'xfs' ? Math.round(d.size * 0.0059) + 72 * MiB : Math.round(d.size * 0.016), files: {}, created: L.clock, dev: d.key };
  if (type === 'ext4') L.fsx[fid].files['lost+found'] = { d: 1, m: L.clock, o: 'root' };
  setSig(L, d.key, { t: type, uuid: u, label: label || '', fsid: fid });
  return L.fsx[fid];
}
function fsOn(L, key) { const s = sigOf(L, key); return s && s.fsid ? L.fsx[s.fsid] : null; }
function dmName(H, d) { if (d.type === 'lvm') return 'dm-' + H.dm[d.vg.name + '/' + d.lv.name]; if (d.type === 'mpath') return 'dm-' + H.dm['mp:' + d.name]; return d.name; }
function doMount(L, host, d, dir, opts, type) {
  const H = L.h[host], s = sigOf(L, d.key);
  if (!s || !s.fsid || !L.fsx[s.fsid]) return { err: 'badfs' };
  const fsx = L.fsx[s.fsid];
  if (type && type !== 'auto' && type !== fsx.type) return { err: 'badfs' };
  const already = H.mounts.find(m => m.key === d.key);
  if (already && already.dir === dir) return { err: 'already', m: already };
  if (fsx.type === 'xfs' && !(opts || []).includes('nouuid') && H.mounts.some(m => m.fsid && m.fsid !== fsx.id && L.fsx[m.fsid] && L.fsx[m.fsid].type === 'xfs' && L.fsx[m.fsid].uuid === fsx.uuid)) {
    kmsg(L, host, `XFS (${dmName(H, d)}): Filesystem has duplicate UUID ${fsx.uuid} - can't mount`);
    return { err: 'badfs' };
  }
  const ro = (opts || []).includes('ro');
  const o = [ro ? 'ro' : 'rw', 'relatime'].concat(fsx.type === 'xfs' ? ['attr2', 'inode64', 'logbufs=8', 'logbsize=32k'] : []).concat((opts || []).filter(x => !['ro', 'rw', 'defaults', 'auto', 'nofail', 'noauto', '_netdev'].includes(x) && !/^x-/.test(x)));
  if (fsx.type === 'xfs' && fsx.sunit) o.push('sunit=' + fsx.sunit * 8, 'swidth=' + fsx.swidth * 8);
  o.push('noquota');
  H.mounts.push({ dir, kind: 'fs', src: d.path, key: d.key, fsid: fsx.id, type: fsx.type, opts: fsx.type === 'xfs' ? o.join(',') : o.filter(x => x !== 'noquota').join(',') });
  kmsg(L, host, fsx.type === 'xfs' ? `XFS (${dmName(H, d)}): Mounting V5 Filesystem ${fsx.uuid}` : `EXT4-fs (${dmName(H, d)}): mounted filesystem ${fsx.uuid} ${ro ? 'ro' : 'r/w'} with ordered data mode. Quota mode: none.`);
  if (fsx.type === 'xfs') kmsg(L, host, `XFS (${dmName(H, d)}): Ending clean mount`);
  ev(L, { t: 'mount', host, dir, key: d.key, ro, fsid: fsx.id, snap: !!fsx.snapOf });
  return { ok: true };
}
function parseFstab(txt) {
  return String(txt || '').split('\n').map((l, i) => ({ l, i: i + 1 })).filter(x => x.l.trim() && !x.l.trim().startsWith('#')).map(x => { const f = x.l.trim().split(/\s+/); return { spec: f[0], dir: f[1], type: f[2], opts: (f[3] || 'defaults').split(','), dump: f[4], pass: f[5], line: x.i, raw: x.l }; });
}
ST.fsys = { mkfs, on: fsOn, mount: doMount, parseFstab, dmName };

// =====================================================================================  ZFS
function zpoolUsable(pl) {
  let raw = 0, usable = 0;
  for (const v of pl.vdevs) {
    if (v.role) continue;
    const ok = v.disks.filter(d => !d.replacedBy), n = ok.length, sz = Math.min(...ok.map(d => d.size)) - 10 * MiB;
    raw += n * sz;
    usable += v.t === 'mirror' ? sz : v.t.startsWith('raidz') ? (n - (+(v.t.slice(5) || 1))) * sz * 0.958 : sz;
  }
  return { raw, usable: Math.floor(usable * 0.968) };
}
function zds(H, name) { return H.zfs && H.zfs.ds[name]; }
const ZDEF = { compression: 'off', atime: 'on', recordsize: '128K', quota: 'none', refquota: 'none', reservation: 'none', xattr: 'on', acltype: 'off', sharenfs: 'off', sharesmb: 'off', readonly: 'off', dedup: 'off', copies: '1', snapdir: 'hidden', canmount: 'on', sync: 'standard', primarycache: 'all', logbias: 'latency', relatime: 'on', encryption: 'off', mountpoint: null };
function zprop(H, name, p) { // [valeur, source]
  let cur = name;
  while (cur) {
    const ds = zds(H, cur);
    if (ds && ds.props[p] != null) return [ds.props[p], cur === name ? (ds.recv && ds.recv[p] ? 'received' : 'local') : 'inherited from ' + cur];
    if (['quota', 'refquota', 'reservation', 'canmount', 'encryption'].includes(p)) break;
    cur = cur.includes('/') ? cur.slice(0, cur.lastIndexOf('/')) : null;
  }
  if (p === 'mountpoint') return ['/' + name, 'default'];
  return [ZDEF[p] != null ? ZDEF[p] : '-', 'default'];
}
function zused(H, name) { // espace consommé (enfants et instantanés compris)
  const ds = zds(H, name); if (!ds) return 0;
  let u = ds.used / zratio(H, name) + (ds.snaps || []).reduce((a, s) => a + (s.uniq || 0), 0);
  for (const k of Object.keys(H.zfs.ds)) if (k.startsWith(name + '/') && !k.slice(name.length + 1).includes('/')) u += zused(H, k);
  return Math.round(u);
}
function zavail(H, name) {
  const pool = name.split('/')[0], pl = H.zfs.pools[pool]; if (!pl) return 0;
  let av = zpoolUsable(pl).usable - zused(H, pool);
  let cur = name;
  while (cur) { const ds = zds(H, cur); if (ds && ds.props.quota && ds.props.quota !== 'none') { const qb = parseSize(ds.props.quota).bytes; av = Math.min(av, qb - zused(H, cur)); } cur = cur.includes('/') ? cur.slice(0, cur.lastIndexOf('/')) : null; }
  return Math.max(0, av);
}
function zratio(H, name) { const c = zprop(H, name, 'compression')[0]; const ds = zds(H, name); if (c === 'off' || !ds) return 1; const media = ds.kind === 'media' || Object.keys(ds.files).some(k => /\.(mkv|mov|mp4)$|\/\.lot-/.test(k)); return media ? 1.01 : c.startsWith('zstd') ? 1.62 : c === 'lz4' || c === 'on' ? 1.48 : c.startsWith('gzip') ? 1.71 : 1; }
function zcreateDs(L, host, name, props, opt) {
  const H = L.h[host];
  const ds = { name, id: 'zfs:' + host + ':' + name, zfs: true, props: Object.assign({}, props || {}), files: {}, used: 96 * KiB, size: 0, snaps: [], created: L.clock, guid: zguid(host + name + L.clock), mod: false, kind: (opt && opt.kind) || '' };
  H.zfs.ds[name] = ds;
  if (!(opt && opt.nomount)) zmount(L, host, name);
  return ds;
}
function zmountpoint(H, name) { const mp = zprop(H, name, 'mountpoint'); if (mp[1] === 'local' || mp[1] === 'received') return mp[0]; if (mp[1].startsWith('inherited from ')) { const par = mp[1].slice(15); return mp[0].replace(/\/$/, '') + name.slice(par.length); } return '/' + name; }
function zmount(L, host, name) {
  const H = L.h[host], dir = zmountpoint(H, name);
  if (dir === 'none' || dir === 'legacy') return;
  if (!H.mounts.some(m => m.kind === 'zfs' && m.ds === name)) H.mounts.push({ dir, kind: 'zfs', ds: name, src: name, type: 'zfs', opts: 'rw,' + (zprop(H, name, 'atime')[0] === 'off' ? 'noatime' : 'relatime') + ',xattr,posixacl,casesensitive', key: 'zfs:' + host + ':' + name });
}
function zfsSnapshot(L, host, ds, snap) {
  const s = { name: snap, t: L.clock, guid: zguid(host + ds.name + snap + L.clock), files: clone(ds.files), used: ds.used, uniq: 0, txg: 1000 + Math.floor((L.clock - T0) / 5) };
  ds.snaps.push(s); ds.mod = false;
  return s;
}
function zresilver(L, host, pl) { if (pl.scan && pl.scan.kind === 'resilver' && !pl.scan.done && L.clock >= pl.scan.start + pl.scan.dur) { pl.scan.done = true; pl.vdevs.forEach(v => { v.disks = v.disks.filter(d => !d.replacedBy); v.disks.forEach(d => { if (d.st === 'RESILVERING') d.st = 'ONLINE'; delete d.replacing; }); }); } }
function zhealth(L, host, pl) {
  zresilver(L, host, pl);
  let worst = 'ONLINE';
  for (const v of pl.vdevs) {
    const bad = v.disks.filter(d => (d.st !== 'ONLINE' && d.st !== 'RESILVERING') || d.replacedBy).length;
    const tol = v.t === 'mirror' ? v.disks.length - 1 : v.t.startsWith('raidz') ? +(v.t.slice(5) || 1) : 0;
    const realBad = v.disks.filter(d => d.st !== 'ONLINE' && d.st !== 'RESILVERING' && !d.replacedBy).length;
    if (realBad > tol) return 'UNAVAIL';
    if (bad > 0 || v.disks.some(d => d.st === 'RESILVERING')) worst = 'DEGRADED';
  }
  return worst;
}
ST.zfs = { usable: zpoolUsable, ds: zds, prop: zprop, used: zused, avail: zavail, ratio: zratio, createDs: zcreateDs, mount: zmount, mountpoint: zmountpoint, snapshot: zfsSnapshot, health: zhealth, resilver: zresilver, DEF: ZDEF };

// =====================================================================================  cible iSCSI (LIO / targetcli)
function lioUses(L, host, devPath) {
  const T = L.h[host].lio; if (!T) return false;
  const a = resolveDev(L, host, devPath); if (!a) return false;
  return Object.values(T.bs.block).some(b => { const x = resolveDev(L, host, b.dev); return x && x.key === a.key; });
}
function lioListening(T, ip) { // portails qui écoutent sur cette IP
  const out = [];
  for (const [iqn, t] of Object.entries(T.targets)) for (const [n, tpg] of Object.entries(t.tpgs)) if (tpg.enable) for (const p of tpg.portals) { const [a, port] = p.split(':'); if (a === ip || a === '0.0.0.0') out.push({ iqn, tpg: n, portal: p, ip: a === '0.0.0.0' ? ip : a, port: +port }); }
  return out;
}
function lioLogin(L, tHost, iqn, ip, init) { // init : { iqn, auth: { method, user, pass } }
  const T = L.h[tHost].lio, t = T.targets[iqn];
  if (!t) return { err: 'notfound' };
  const tpg = t.tpgs[1];
  if (!tpg.enable || !tpg.portals.some(p => p.split(':')[0] === ip || p.split(':')[0] === '0.0.0.0')) return { err: 'conn' };
  const acl = tpg.acls[init.iqn];
  if (!acl && !tpg.attr.generate_node_acls) return { err: 'auth' };
  const needAuth = acl && acl.auth && acl.auth.userid;
  if (needAuth && (init.auth.method !== 'CHAP' || init.auth.user !== acl.auth.userid || init.auth.pass !== acl.auth.password)) return { err: 'auth' };
  const luns = acl ? acl.mapped.map(m => tpg.luns.find(l => l.n === m.lun)).filter(Boolean) : tpg.luns;
  return { ok: true, luns: luns.map(l => { const bs = T.bs.block[l.bs]; const d = bs && resolveDev(L, tHost, bs.dev); return { lun: l.n, bs: l.bs, key: d ? d.key : keyOf(tHost, bs ? bs.dev : '?'), size: d ? d.size : 0, wwn: bs ? bs.wwn : '' }; }) };
}
ST.lio = { uses: lioUses, listening: lioListening, login: lioLogin };

// =====================================================================================  initiateur iSCSI et multipath (Linux)
function nextSd(H) { for (let i = 0; i < 26; i++) { const n = 'sd' + String.fromCharCode(97 + i); if (!H.disks[n]) return n; } return 'sdz'; }
function sameNet(a, b) { return a.split('.').slice(0, 3).join('.') === b.split('.').slice(0, 3).join('.'); }
function iscsiLogin(L, host, node) {
  const H = L.h[host], I = H.iscsi, ip = node.portal.split(':')[0];
  if (I.sessions.some(s => s.target === node.target && s.portal === node.portal)) return { err: 'exists' };
  const tHost = Object.keys(L.h).find(h => L.h[h].lio && L.h[h].ips.includes(ip));
  if (!tHost || !H.ips.some(x => sameNet(x, ip))) return { err: 'conn' };
  const r = lioLogin(L, tHost, node.target, ip, { iqn: I.iqn, auth: node.auth });
  if (r.err) return r;
  const sid = ++I.sidSeq, hostNo = 1 + sid;
  const s = { sid, target: node.target, portal: node.portal, tHost, hostNo, disks: [] };
  for (const l of r.luns) {
    const n = nextSd(H);
    // NAA LIO : 6001405 + les 25 premiers chiffres hexadécimaux du numéro de série de l'unité
    H.disks[n] = { name: n, present: true, size: l.size, model: 'LIO-ORG ' + l.bs, vendor: 'LIO-ORG', serial: String(l.wwn).replace(/-/g, '').slice(0, 32), wwn: '0x6001405' + String(l.wwn).replace(/-/g, '').slice(0, 25), backing: l.key, rota: 1, tran: 'iscsi', lsec: 512, psec: 512, maj: 8, min: 16 * (n.charCodeAt(2) - 97), hctl: `${hostNo}:0:0:${l.lun}`, smart: { health: 'PASSED', realloc: 0, pending: 0, unc: 0, hours: 0, temp: 0, crc: 0, tests: [] }, sid };
    s.disks.push(n);
    kmsg(L, host, `scsi host${hostNo}: iSCSI Initiator over TCP/IP`);
    kmsg(L, host, `scsi ${hostNo}:0:0:${l.lun}: Direct-Access     LIO-ORG  ${l.bs.padEnd(16).slice(0, 16)} 4.0  PQ: 0 ANSI: 6`);
    kmsg(L, host, `sd ${hostNo}:0:0:${l.lun}: [${n}] ${Math.floor(l.size / 512)} 512-byte logical blocks: (${dec(l.size)}/${lsz(l.size).replace(/([KMGT])$/, ' $1iB')})`);
    kmsg(L, host, `sd ${hostNo}:0:0:${l.lun}: [${n}] Attached SCSI disk`);
  }
  I.sessions.push(s);
  mpRebuild(L, host);
  return { ok: true, s };
}
function iscsiLogout(L, host, s) {
  const H = L.h[host], I = H.iscsi;
  s.disks.forEach(n => { delete H.disks[n]; });
  I.sessions = I.sessions.filter(x => x !== s);
  if (H.mp) for (const mp of Object.values(H.mp.maps)) mp.paths = mp.paths.filter(p => !s.disks.includes(p.dev));
  mpRebuild(L, host);
}
function mpConf(txt) {
  const c = { ufn: false, find: 'strict', ok: true, err: null, black: [] };
  if (txt == null) return c;
  const t = String(txt);
  if ((t.match(/\{/g) || []).length !== (t.match(/\}/g) || []).length) { c.ok = false; c.err = 'missing closing brace'; return c; }
  const m1 = t.match(/^\s*user_friendly_names\s+"?(yes|no)"?/m); if (m1) c.ufn = m1[1] === 'yes';
  const m2 = t.match(/^\s*find_multipaths\s+"?(yes|no|on|off|strict|greedy|smart)"?/m); if (m2) c.find = m2[1];
  return c;
}
function mpRebuild(L, host) {
  const H = L.h[host]; if (!H.mp || !H.mp.running) return;
  const conf = H.mp.conf || mpConf(null);
  const groups = {};
  for (const d of Object.values(H.disks)) if (d.present && d.backing) (groups[d.backing] = groups[d.backing] || []).push(d);
  for (const [key, ds] of Object.entries(groups)) {
    let mp = Object.values(H.mp.maps).find(m => m.key === key);
    const allowed = ['yes', 'on'].includes(conf.find) ? ds.length >= 2 : conf.find === 'greedy' ? true : conf.find === 'smart' ? ds.length >= 2 : (H.mp.wwids || []).includes(key);
    if (!mp && !allowed) continue;
    if (ds.some(d => H.mounts.some(m => m.key === d.backing && m.src === '/dev/' + d.name))) continue;
    if (!mp) {
      const wwid = '3' + String(ds[0].wwn).replace(/^0x/, ''); // même identifiant que lsblk -o WWN et /dev/disk/by-id/wwn-*
      let name = wwid;
      if (conf.ufn) { const used = Object.keys(H.mp.maps); let i = 0; while (used.includes('mpath' + String.fromCharCode(97 + i))) i++; name = 'mpath' + String.fromCharCode(97 + i); }
      mp = H.mp.maps[name] = { name, wwid, key, size: ds[0].size, prod: ds[0].model.replace('LIO-ORG ', ''), paths: [] };
      H.dm['mp:' + name] = H.dmSeq++;
      if (!(H.mp.wwids || []).includes(key)) (H.mp.wwids = H.mp.wwids || []).push(key);
      kmsg(L, host, `device-mapper: multipath: ${H.dm['mp:' + name]}: ${name}: load table [0 ${Math.floor(ds[0].size / 512)} multipath 1 queue_if_no_path 1 alua 1 1 service-time 0 ${ds.length} 1 ${ds.map(d => d.maj + ':' + d.min + ' 1').join(' ')}]`);
    }
    for (const d of ds) if (!mp.paths.some(p => p.dev === d.name)) mp.paths.push({ dev: d.name, hctl: d.hctl, st: 'active' });
  }
}
ST.iscsi = { login: iscsiLogin, logout: iscsiLogout, sameNet };
ST.mp = { conf: mpConf, rebuild: mpRebuild };

// =====================================================================================  NFS
function parseExports(txt) {
  const out = [];
  String(txt || '').split('\n').forEach((l, i) => {
    const t = l.replace(/#.*$/, '').trim(); if (!t) return;
    const m = t.match(/^(\S+)\s+(.*)$/); if (!m) { out.push({ path: t, clients: [{ host: '*', opts: [] }], line: i + 1 }); return; }
    const clients = [];
    for (const c of m[2].trim().split(/\s+/)) { const mm = c.match(/^([^()]*)(?:\(([^)]*)\))?$/); if (!mm) continue; clients.push({ host: mm[1] || '*', opts: mm[2] ? mm[2].split(',').filter(Boolean) : [] }); }
    out.push({ path: m[1], clients, line: i + 1 });
  });
  return out;
}
function exportOpts(opts) {
  const has = o => opts.includes(o);
  return [has('async') ? 'async' : 'sync', 'wdelay', 'hide', has('subtree_check') ? 'subtree_check' : 'no_subtree_check', 'sec=sys', has('rw') ? 'rw' : 'ro', has('insecure') ? 'insecure' : 'secure', has('no_root_squash') ? 'no_root_squash' : 'root_squash', has('all_squash') ? 'all_squash' : 'no_all_squash'];
}
ST.nfs = { parse: parseExports, opts: exportOpts };

// =====================================================================================  Windows Server (SRV-FICHIERS01)
function winDisks(L) {
  const W = L.win, out = [{ num: 0, key: 'win:disk0', name: 'QEMU QEMU HARDDISK', serial: 'QM00001', bus: 'SAS', size: 127 * GiB, style: 'GPT', online: true, ro: false, boot: true, health: 'Healthy', parts: W.disk0.parts, sys: true }];
  const byKey = {};
  for (const c of W.conns) for (const l of c.luns) (byKey[l.key] = byKey[l.key] || []).push({ c, l });
  let n = 1;
  for (const [key, paths] of Object.entries(byKey)) {
    const st = W.lun[key] = W.lun[key] || { online: false, ro: true, style: 'RAW', parts: [] };
    const mpio = W.mpio.claim && paths.every(p => p.c.mpio);
    const list = mpio ? [paths] : paths.map(p => [p]);
    list.forEach((ps, i) => out.push({ num: n++, key, name: mpio ? `LIO-ORG ${ps[0].l.bs} Multi-Path Disk Device` : `LIO-ORG ${ps[0].l.bs} SCSI Disk Device`, serial: String(ps[0].l.wwn).replace(/-/g, '').slice(0, 32), bus: 'iSCSI', size: ps[0].l.size, style: st.style, online: i === 0 ? st.online : false, ro: i === 0 ? st.ro : true, boot: false, health: 'Healthy', parts: st.parts, st, mpio, paths: ps.length, dup: i > 0 }));
  }
  return out;
}
function winVolumes(L) {
  const out = [{ letter: 'C', label: '', fs: 'NTFS', type: 'Fixed', size: 126.4 * GiB, free: 88.1 * GiB, key: 'win:c', vol: L.win.cvol }];
  for (const [key, st] of Object.entries(L.win.lun)) for (const p of st.parts) if (p.vol) out.push({ letter: p.letter || '', label: p.vol.label, fs: p.vol.fs, type: 'Fixed', size: p.size, free: p.size - p.vol.used, key, au: p.vol.au, part: p, st, vol: p.vol });
  return out;
}
function winPath(L, p) { // C:\..., S:\... → { vol, rel, letter }
  const m = String(p).match(/^([A-Za-z]):(?:\\(.*))?$/); if (!m) return null;
  const letter = m[1].toUpperCase(), rel = (m[2] || '').replace(/\//g, '\\').replace(/\\+$/, '');
  if (letter === 'C') return { vol: L.win.cvol, rel, letter };
  for (const st of Object.values(L.win.lun)) for (const pt of st.parts) if (pt.letter === letter && pt.vol) return { vol: pt.vol, rel, letter };
  return null;
}
ST.win = { disks: winDisks, volumes: winVolumes, path: winPath };

// =====================================================================================  performances (fio) : modèle simple et réaliste
const HDD = { rr: 190, rw: 180, seq: 250 * MiB, lat: 5.6 };
function perfOf(L, host, d) {
  if (d.type === 'disk' && d.disk && /^nvme/.test(d.name)) return { rr: 780000, rw: 165000, seq: 6400 * MiB, lat: 0.08, flash: true };
  if (d.disk && d.disk.backing || d.type === 'mpath') {
    const tHost = (d.key || '').split(':')[0], td = L.h[tHost] && blockDevs(L, tHost).find(x => x.key === d.key);
    const base = td ? perfOf(L, tHost, td) : { rr: 760, rw: 190, seq: 500 * MiB, lat: 6 };
    const paths = d.type === 'mpath' ? d.mp.paths.filter(p => p.st === 'active').length : 1;
    return Object.assign({}, base, { seq: Math.min(base.seq, paths * 1150 * MiB), lat: base.lat + 0.12, net: true });
  }
  if (d.type === 'disk' || d.type === 'part') return Object.assign({}, HDD);
  let md = d.md;
  if (d.type === 'lvm') { const pd = resolveDev(L, host, d.vg.pvs[0]); if (pd && pd.md) md = pd.md; else if (pd && /^nvme/.test(pd.name)) return { rr: 780000, rw: 165000, seq: 6400 * MiB, lat: 0.08, flash: true }; }
  if (md) { const pen = { 0: 1, 1: 2, 5: 4, 6: 6, 10: 2 }[md.level]; const act = mdActive(md); return { rr: act * HDD.rr, rw: Math.round(md.n * HDD.rw / pen), seq: (md.n - (parity[md.level] || 0)) * HDD.seq, lat: HDD.lat, pen }; }
  return Object.assign({}, HDD);
}
function fio(L, host, d, o) { // o : { rw, bs, iodepth, numjobs, rwmixread }
  const P = perfOf(L, host, d), qd = o.iodepth * o.numjobs, bs = o.bs;
  const rand = /rand/.test(o.rw), rp = (o.rw === 'randrw' || o.rw === 'rw') ? (o.rwmixread != null ? o.rwmixread : 50) / 100 : /read/.test(o.rw) ? 1 : 0;
  let iops;
  if (rand) {
    const cap = 1 / (rp / P.rr + (1 - rp) / P.rw);
    const need = P.flash ? 128 : Math.max(4, P.rr / HDD.rr * 4);
    iops = Math.round(cap * Math.min(1, Math.max(0.2, qd / need)) * (bs > 16 * KiB ? Math.max(0.3, 1 - (bs / KiB - 4) / 400) : 1));
  } else iops = Math.round(P.seq / bs * (rp ? 1 : P.pen ? 0.78 : 0.92));
  return { iops: Math.max(1, iops), bw: Math.max(1, iops) * bs, lat: qd / Math.max(1, iops) * 1000, rp, P };
}
ST.perf = { of: perfOf, fio, HDD };

// =====================================================================================  monde initial d'Aurora
const TRAY = ['sdb', 'sdc', 'sdd', 'sde', 'sdf', 'sdg'];
function rootFiles(H, host, extra) {
  const r = H.root;
  seed(r, 'etc/hostname', host + '\n');
  seed(r, 'etc/hosts', `127.0.0.1\tlocalhost\n${H.ips[0]}\t${host}.aurora.local\t${host}\n10.10.10.40\tstor01.aurora.local\tstor01\n10.10.10.41\tnas01.aurora.local\tnas01\n10.30.10.41\tnas02.aurora.local\tnas02\n10.10.10.31\tpg01.aurora.local\tpg01\n10.10.10.45\tsrv-backup01.aurora.local\tsrv-backup01\n`);
  seed(r, 'etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n');
  seed(r, 'etc/debian_version', '13.2\n');
  ['root', 'tmp', 'mnt', 'srv', 'opt', 'var/lib', 'home', 'dev', 'proc', 'sys/block', 'sys/class/scsi_host/host0', 'run', 'boot', 'var/log'].forEach(d => seed(r, d, null));
  Object.entries(extra || {}).forEach(([p, c]) => seed(r, p.replace(/^\//, ''), c));
}
function world() {
  const L = { v: 1, clock: T0, ev: [], seen: {}, ui: {}, R: {}, n: 0, h: {}, fsx: {}, blk: {}, win: null };
  // ---------- stor01 : serveur de stockage Linux du siège (tiroir SAS de 6 disques de 8 To)
  const S = L.h.stor01 = newHost('stor01', { ips: ['10.10.10.40', '10.20.0.10', '10.21.0.10'] });
  addDisk(S, { name: 'nvme0n1', size: 960197124096, model: 'SAMSUNG MZQL2960HCJR-00A07', serial: 'S64F' + ser('nvme-stor01', 8), wwn: 'eui.36344830' + hex('nv', 8), rota: 0, tran: 'nvme', hctl: '' });
  S.parts = { nvme0n1p1: { name: 'nvme0n1p1', parent: 'nvme0n1', num: 1, size: 512 * MiB }, nvme0n1p2: { name: 'nvme0n1p2', parent: 'nvme0n1', num: 2, size: 1 * GiB }, nvme0n1p3: { name: 'nvme0n1p3', parent: 'nvme0n1', num: 3, size: 960197124096 - 1.5 * GiB - 2 * MiB } };
  TRAY.forEach((n, i) => addDisk(S, { name: n, size: 8001563222016, model: 'ST8000NM017B-2TJ103', serial: 'WWZ' + ser('stor01' + n, 5), wwn: '0x5000c500' + hex('wwn' + n, 8), rota: 1, tran: 'sas', rpm: 7200, fw: 'SN04', hctl: `0:0:${i}:0`, smart: { health: 'PASSED', realloc: 0, pending: 0, unc: 0, hours: 22000 + i * 311, temp: 33 + (i % 3), crc: 0, tests: [] } }));
  Object.assign(S.disks.sdg.smart, { health: 'FAILED', realloc: 3912, pending: 88, unc: 41, hours: 39871 });
  S.disks.sdh = { name: 'sdh', present: false, inSlot: false, size: 8001563222016, model: 'ST8000NM017B-2TJ103', serial: 'WWZ' + ser('stor01sdh', 5), wwn: '0x5000c500' + hex('wwnsdh', 8), rota: 1, tran: 'sas', rpm: 7200, fw: 'SN04', lsec: 512, psec: 4096, maj: 8, min: 112, hctl: '0:0:7:0', smart: { health: 'PASSED', realloc: 0, pending: 0, unc: 0, hours: 3, temp: 31, crc: 0, tests: [] } };
  S.pv = { '/dev/nvme0n1p3': { vg: 'vg_sys', size: pvSize(S.parts.nvme0n1p3.size), uuid: lvmUuid('pv-sys') } };
  S.vg = { vg_sys: { name: 'vg_sys', uuid: lvmUuid('vg-sys'), pvs: ['/dev/nvme0n1p3'], lvs: {} } };
  [['lv_root', 40 * GiB], ['lv_logs', 10 * GiB], ['lv_swap', 8 * GiB]].forEach(([n, s]) => { S.vg.vg_sys.lvs[n] = { name: n, size: s, uuid: lvmUuid('lv' + n), active: true, created: T0 - 86400 * 400 }; S.dm['vg_sys/' + n] = S.dmSeq++; });
  rootFiles(S, 'stor01', {
    '/etc/fstab': `# /etc/fstab: static file system information.\n#\n# <file system>             <mount point>  <type>  <options>          <dump>  <pass>\n/dev/mapper/vg_sys-lv_root  /              ext4    errors=remount-ro  0       1\nUUID=${uuid('boot-stor01')}  /boot  ext4  defaults  0  2\nUUID=7C1A-3F02  /boot/efi  vfat  umask=0077  0  1\n/dev/mapper/vg_sys-lv_logs  /var/log       ext4    defaults           0       2\n/dev/mapper/vg_sys-lv_swap  none           swap    sw                 0       0\n`,
    '/etc/mdadm/mdadm.conf': '# mdadm.conf\n#\n# !NB! Run update-initramfs -u after updating this file.\n# !NB! This will ensure that initramfs has an uptodate copy.\n#\n# Please refer to mdadm.conf(5) for information about this file.\n#\n\n# by default (built-in), scan all partitions (/proc/partitions) and all\n# containers for MD superblocks. alternatively, specify devices to scan, using\n# wildcards if desired.\n#DEVICE partitions containers\n\n# automatically tag new arrays as belonging to the local system\nHOMEHOST <system>\n\n# instruct the monitoring daemon where to send mail alerts\nMAILADDR root\n\n# definitions of existing MD arrays\n\n# This configuration was auto-generated on Mon, 03 Nov 2025 10:12:44 +0100 by mkconf\n',
    '/etc/exports': '# /etc/exports: the access control list for filesystems which may be exported\n#\t\tto NFS clients.  See exports(5).\n#\n# Ajouté lors de la mise en service (à revoir)\n/srv/partages *(rw,async,no_root_squash)\n',
  });
  S.svc = { 'nfs-server': { active: true, enabled: true }, 'rtslib-fb-targetctl': { active: true, enabled: true }, smartmontools: { active: true, enabled: true }, mdmonitor: { active: true, enabled: true }, ssh: { active: true, enabled: true } };
  S.fstabSeen = S.root.files['etc/fstab'].c;
  S.initramfs = T0 - 86400 * 40;
  S.lio = { bs: { block: {}, fileio: {} }, targets: {}, saved: null };
  S.lio.saved = JSON.stringify({ bs: S.lio.bs, targets: S.lio.targets });
  S.nfs = { active: [] };
  S.ssh = ['nas01', 'nas02', 'pg01'];
  // anciennes signatures : cinq disques viennent de l'ancien NAS (pool ZFS « ancien-nas »), sdg d'une vieille grappe md
  TRAY.slice(0, 5).forEach(n => {
    setSig(L, keyOf('stor01', '/dev/' + n), { t: 'PMBR', off: '0x000001fe' }); addSig(L, keyOf('stor01', '/dev/' + n), { t: 'gpt', off: '0x00000200' }); addSig(L, keyOf('stor01', '/dev/' + n), { t: 'gpt', off: '0x746a5255e00' });
    S.parts[n + '1'] = { name: n + '1', parent: n, num: 1, size: 8001563222016 - 9 * MiB }; S.parts[n + '9'] = { name: n + '9', parent: n, num: 9, size: 8 * MiB };
    setSig(L, keyOf('stor01', '/dev/' + n + '1'), { t: 'zfs_member', label: 'ancien-nas', uuid: zguid('ancien-nas'), sub: zguid('vdev' + n), off: '0x3f000' });
  });
  setSig(L, keyOf('stor01', '/dev/sdg'), { t: 'linux_raid_member', uuid: uuid('old-md'), label: 'srv-video01:0', sub: uuid('old-md-sdg'), off: '0x1000' });
  S.mounts[0].key = lvKey('stor01', 'vg_sys', 'lv_root');
  seed(S.root, 'boot/efi', null);
  L.fsx['fs-efi-stor01'] = { id: 'fs-efi-stor01', type: 'vfat', uuid: '7C1A-3F02', label: '', size: 511 * MiB, used: 6 * MiB, files: { EFI: { d: 1 }, 'EFI/debian': { d: 1 }, 'EFI/debian/grubx64.efi': { c: '', sz: 4 * MiB } } };
  S.mounts.push({ dir: '/boot/efi', kind: 'fs', src: '/dev/nvme0n1p1', key: keyOf('stor01', '/dev/nvme0n1p1'), fsid: 'fs-efi-stor01', type: 'vfat', opts: 'rw,relatime,fmask=0077,dmask=0077,codepage=437,iocharset=ascii,shortname=mixed,utf8,errors=remount-ro' });
  S.mounts.push({ dir: '/boot', kind: 'fs', src: '/dev/nvme0n1p2', key: keyOf('stor01', '/dev/nvme0n1p2'), fsid: 'fs-boot-stor01', type: 'ext4', opts: 'rw,relatime' });
  S.mounts.push({ dir: '/var/log', kind: 'fs', src: '/dev/mapper/vg_sys-lv_logs', key: lvKey('stor01', 'vg_sys', 'lv_logs'), fsid: 'fs-logs-stor01', type: 'ext4', opts: 'rw,relatime' });
  L.fsx['fs-boot-stor01'] = { id: 'fs-boot-stor01', type: 'ext4', uuid: uuid('boot-stor01'), label: '', size: 1 * GiB - 64 * MiB, used: 118 * MiB, files: { 'lost+found': { d: 1 }, 'vmlinuz-6.12.57+deb13-amd64': { c: '', sz: 11 * MiB, m: T0 - 86400 * 20 }, 'initrd.img-6.12.57+deb13-amd64': { c: '', sz: 71 * MiB, m: T0 - 86400 * 40 } } };
  L.fsx['fs-logs-stor01'] = { id: 'fs-logs-stor01', type: 'ext4', uuid: uuid('logs-stor01'), label: '', size: 10 * GiB - 160 * MiB, used: Math.round(9.04 * GiB), files: { 'lost+found': { d: 1 }, syslog: { c: 'Dec 14 08:59:58 stor01 systemd[1]: Started cron.service - Regular background program processing daemon.\n', sz: 6.1 * GiB }, 'syslog.1': { c: '', sz: 2.2 * GiB }, 'kern.log': { c: '', sz: 390 * MiB }, journal: { d: 1 } } };
  setSig(L, keyOf('stor01', '/dev/nvme0n1p2'), { t: 'ext4', uuid: uuid('boot-stor01'), fsid: 'fs-boot-stor01' });
  setSig(L, lvKey('stor01', 'vg_sys', 'lv_logs'), { t: 'ext4', uuid: uuid('logs-stor01'), fsid: 'fs-logs-stor01' });
  setSig(L, lvKey('stor01', 'vg_sys', 'lv_root'), { t: 'ext4', uuid: uuid('root-stor01') });
  setSig(L, lvKey('stor01', 'vg_sys', 'lv_swap'), { t: 'swap', uuid: uuid('swap-stor01') });
  setSig(L, keyOf('stor01', '/dev/nvme0n1p3'), { t: 'LVM2_member', uuid: lvmUuid('pv-sys') });
  setSig(L, keyOf('stor01', '/dev/nvme0n1p1'), { t: 'vfat', uuid: '7C1A-3F02', label: '', fsid: 'fs-efi-stor01' });
  kmsg(L, 'stor01', 'Linux version 6.12.57+deb13-amd64 (debian-kernel@lists.debian.org) (x86_64-linux-gnu-gcc-14 (Debian 14.2.0-19) 14.2.0, GNU ld (GNU Binutils for Debian) 2.44) #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05)');
  kmsg(L, 'stor01', 'mpt3sas_cm0: LSISAS3008: FWVersion(16.00.12.00), ChipRevision(0x02)');
  TRAY.forEach(n => { const d = S.disks[n]; kmsg(L, 'stor01', `sd ${d.hctl}: [${n}] 15628053168 512-byte logical blocks: (8.00 TB/7.28 TiB)`); });
  kmsg(L, 'stor01', 'sd 0:0:5:0: [sdg] tag#412 FAILED Result: hostbyte=DID_OK driverbyte=DRIVER_OK cmd_age=3s');
  kmsg(L, 'stor01', 'sd 0:0:5:0: [sdg] tag#412 Sense Key : Medium Error [current] [descriptor]');
  kmsg(L, 'stor01', 'sd 0:0:5:0: [sdg] tag#412 Add. Sense: Unrecovered read error - auto reallocate failed');
  kmsg(L, 'stor01', 'I/O error, dev sdg, sector 2917744112 op 0x0:(READ) flags 0x0 phys_seg 1 prio class 2');

  // ---------- nas01 (siège) et nas02 (stade, site de secours) : OpenZFS 2.3
  const N1 = L.h.nas01 = newHost('nas01', { ips: ['10.10.10.41'] });
  const N2 = L.h.nas02 = newHost('nas02', { ips: ['10.30.10.41'] });
  [[N1, 'nas01'], [N2, 'nas02']].forEach(([H, hn]) => {
    addDisk(H, { name: 'nvme0n1', size: 500107862016, model: 'Samsung SSD 990 PRO 500GB', serial: 'S7DL' + ser('nv' + hn, 8), wwn: 'eui.002538' + hex(hn, 10), rota: 0, tran: 'nvme', hctl: '' });
    for (let i = 0; i < 6; i++) { const n = 'sd' + String.fromCharCode(97 + i); const d = addDisk(H, { name: n, size: 12000138625024, model: 'WDC WD121KFBX-68EF5N0', serial: (hn === 'nas01' ? '5QG' : '8HK') + ser(hn + n, 5), wwn: '0x5000cca2' + hex(hn + 'w' + n, 8), rota: 1, tran: 'sata', rpm: 7200, lsec: 512, psec: 4096, fw: '83.00A83', hctl: `0:0:${i}:0`, smart: { health: 'PASSED', realloc: 0, pending: 0, unc: 0, hours: hn === 'nas01' ? 210 + i : 9100 + i * 13, temp: 35, crc: 0, tests: [] } }); d.byid = 'ata-WDC_WD121KFBX-68EF5N0_' + d.serial; }
    H.zfs = { pools: {}, ds: {} };
    H.svc = { 'zfs-zed': { active: true, enabled: true }, 'nfs-server': { active: true, enabled: true }, ssh: { active: true, enabled: true }, smartmontools: { active: true, enabled: true } };
    rootFiles(H, hn, { '/etc/fstab': '# /etc/fstab: static file system information.\n/dev/mapper/vg_sys-lv_root  /  ext4  errors=remount-ro  0  1\n' });
    H.fstabSeen = H.root.files['etc/fstab'].c;
  });
  const sg = N1.disks.sdg = { name: 'sdg', present: false, inSlot: false, size: 12000138625024, model: 'WDC WD121KFBX-68EF5N0', serial: '5QG' + ser('nas01sdg', 5), wwn: '0x5000cca2' + hex('nas01wsdg', 8), rota: 1, tran: 'sata', rpm: 7200, lsec: 512, psec: 4096, fw: '83.00A83', maj: 8, min: 96, hctl: '0:0:6:0', smart: { health: 'PASSED', realloc: 0, pending: 0, unc: 0, hours: 2, temp: 31, crc: 0, tests: [] } };
  sg.byid = 'ata-WDC_WD121KFBX-68EF5N0_' + sg.serial;
  const bpool = { name: 'backup', guid: zguid('backup-pool'), ashift: 12, aprop: 12, created: T0 - 86400 * 220, scan: { kind: 'scrub', start: T0 - 86400 * 6, dur: 9 * 3600, done: true, errs: 0 }, vdevs: [{ t: 'raidz2', disks: Object.values(N2.disks).filter(d => d.name.startsWith('sd')).map(d => ({ id: d.byid, dev: d.name, size: d.size, st: 'ONLINE', r: 0, w: 0, c: 0 })) }] };
  N2.zfs.pools.backup = bpool;
  N2.zfs.ds.backup = { name: 'backup', id: 'zfs:nas02:backup', zfs: true, props: { compression: 'zstd', atime: 'off', xattr: 'sa', acltype: 'posixacl' }, files: {}, used: 96 * KiB, size: 0, snaps: [], created: T0 - 86400 * 220, guid: zguid('nas02backup'), mod: false };
  N2.zfs.ds['backup/erp'] = { name: 'backup/erp', id: 'zfs:nas02:backup/erp', zfs: true, props: {}, files: { 'LISEZMOI.txt': { c: 'Réplica de SRV-ERP01, ne pas modifier.\n', sz: 41 } }, used: 2.6 * TiB, size: 0, snaps: [], created: T0 - 86400 * 200, guid: zguid('nas02erp'), mod: false };
  Object.values(N2.disks).filter(d => d.name.startsWith('sd')).forEach(d => { N2.parts[d.name + '1'] = { name: d.name + '1', parent: d.name, num: 1, size: d.size - 9 * MiB }; N2.parts[d.name + '9'] = { name: d.name + '9', parent: d.name, num: 9, size: 8 * MiB }; setSig(L, keyOf('nas02', '/dev/' + d.name + '1'), { t: 'zfs_member', label: 'backup', uuid: bpool.guid, sub: zguid('v' + d.name) }); });
  zmount(L, 'nas02', 'backup'); zmount(L, 'nas02', 'backup/erp');
  // nas01 : disque USB d'import (archives de l'ancien NAS de la Communication)
  const imp = L.fsx['fs-import'] = { id: 'fs-import', type: 'ext4', uuid: uuid('import'), label: 'IMPORT', size: 16.3 * TiB, used: 0, files: {} };
  const P = (rel, sz, c) => { seed(imp, rel, c || '', { sz }); imp.used += sz; };
  P('partages/Compta/2026/Bilan-provisoire-2026.xlsx', 4.1 * MiB, 'PK… bilan provisoire 2026'); P('partages/Compta/2026/Grand-livre-2026.pdf', 61 * MiB); P('partages/Compta/2025/Liasse-fiscale-2025.pdf', 18 * MiB);
  P('partages/Commercial/Tarifs-2027.xlsx', 2.7 * MiB, 'PK… Tarifs abonnements 2027 — version validée par Thomas le 11/12'); P('partages/Commercial/Contrats/Partenaire-Velocia-2026.pdf', 3.3 * MiB); P('partages/Commercial/Contrats/Sponsor-Maillot-2027.pdf', 5.2 * MiB);
  P('partages/Direction/CODIR-2026-12-08.docx', 820 * KiB); P('partages/RH/Plannings/Stade-decembre.xlsx', 1.4 * MiB);
  P('partages/Communication/Charte/Charte-graphique-2026.pdf', 96 * MiB); P('partages/.archives-ancien-nas', 380 * GiB);
  P('video/Matchs/2026-11-29_Aurora-Lyon_4K.mkv', 61 * GiB); P('video/Matchs/2026-12-06_Aurora-Nantes_4K.mkv', 58 * GiB); P('video/Interviews/2026-12-07_coach.mov', 14 * GiB); P('video/Rushes/.lot-2025', 1.9 * TiB);
  N1.disks.sdh = { name: 'sdh', present: true, size: 18000207937536, model: 'WD Elements 25A3', serial: '3RG' + ser('usb', 5), wwn: '0x5000cca2' + hex('usb', 8), rota: 1, tran: 'usb', maj: 8, min: 112, hctl: '7:0:0:0', lsec: 512, psec: 4096, smart: { health: 'PASSED', realloc: 0, pending: 0, unc: 0, hours: 1880, temp: 40, crc: 0, tests: [] } };
  N1.parts.sdh1 = { name: 'sdh1', parent: 'sdh', num: 1, size: 18000207937536 - MiB };
  setSig(L, keyOf('nas01', '/dev/sdh1'), { t: 'ext4', uuid: uuid('import'), label: 'IMPORT', fsid: 'fs-import' });
  N1.mounts.push({ dir: '/mnt/import', kind: 'fs', src: '/dev/sdh1', key: keyOf('nas01', '/dev/sdh1'), fsid: 'fs-import', type: 'ext4', opts: 'ro,relatime' });
  seed(N1.root, 'mnt/import', null);
  N1.ssh = ['nas02']; N2.ssh = [];

  // ---------- pg01 : PostgreSQL 17 de la billetterie, initiateur iSCSI
  const P1 = L.h.pg01 = newHost('pg01', { ips: ['10.10.10.31', '10.20.0.31', '10.21.0.31'] });
  addDisk(P1, { name: 'sda', size: 64 * GiB, model: 'QEMU HARDDISK', vendor: 'QEMU', fw: '2.5+', serial: 'drive-scsi0', wwn: '0x' + hex('pgsda', 16), rota: 1, tran: '', hctl: '0:0:0:0' });
  rootFiles(P1, 'pg01', {
    '/etc/fstab': '# /etc/fstab: static file system information.\n/dev/sda1  /     ext4  errors=remount-ro  0  1\n/dev/sda5  none  swap  sw                 0  0\n',
    '/etc/iscsi/initiatorname.iscsi': '## DO NOT EDIT OR REMOVE THIS FILE!\n## If you remove this file, the iSCSI daemon will not start.\n## If you change the InitiatorName, existing access control lists\n## may reject this initiator.  The InitiatorName must be unique\n## for each iSCSI initiator.  Do NOT duplicate iSCSI InitiatorNames.\nInitiatorName=iqn.1993-08.org.debian:01:' + hex('pg01-init', 12) + '\n',
    '/etc/iscsi/iscsid.conf': '# Open-iSCSI : extrait des réglages par défaut (Debian)\nnode.startup = manual\nnode.session.auth.authmethod = None\nnode.session.timeo.replacement_timeout = 120\nnode.conn[0].timeo.noop_out_interval = 5\nnode.conn[0].timeo.noop_out_timeout = 5\n',
  });
  P1.root.size = 62 * GiB; P1.root.used = 9.8 * GiB;
  P1.mounts[0].src = '/dev/sda1'; P1.mounts[0].key = keyOf('pg01', '/dev/sda1');
  seed(P1.root, 'var/lib/postgresql/17/main/PG_VERSION', '17\n', { o: 'postgres' });
  seed(P1.root, 'var/lib/postgresql/17/main/base/16384/billets', '', { sz: 3.4 * GiB, o: 'postgres' });
  seed(P1.root, 'var/lib/postgresql/17/main/global/pg_control', '', { sz: 8192, o: 'postgres' });
  seed(P1.root, 'var/lib/postgresql/17/main/pg_wal/000000010000004A00000091', '', { sz: 16 * MiB, o: 'postgres' });
  for (const k of Object.keys(P1.root.files)) if (k.startsWith('var/lib/postgresql')) P1.root.files[k].o = 'postgres';
  P1.root.used += 3.4 * GiB;
  P1.parts.sda1 = { name: 'sda1', parent: 'sda', num: 1, size: 62 * GiB }; P1.parts.sda5 = { name: 'sda5', parent: 'sda', num: 5, size: 2 * GiB - MiB };
  setSig(L, keyOf('pg01', '/dev/sda1'), { t: 'ext4', uuid: uuid('pg01-root') });
  setSig(L, keyOf('pg01', '/dev/sda5'), { t: 'swap', uuid: uuid('pg01-swap') });
  P1.svc = { postgresql: { active: true, enabled: true }, iscsid: { active: true, enabled: true }, 'open-iscsi': { active: true, enabled: true }, multipathd: { active: true, enabled: true }, ssh: { active: true, enabled: true } };
  P1.iscsi = { iqn: 'iqn.1993-08.org.debian:01:' + hex('pg01-init', 12), nodes: {}, sessions: [], sidSeq: 0 };
  P1.mp = { running: true, conf: mpConf(null), maps: {}, wwids: [] };
  P1.fstabSeen = P1.root.files['etc/fstab'].c;
  P1.ssh = [];
  // ---------- SRV-FICHIERS01 : Windows Server 2025, serveur de fichiers
  L.win = {
    host: 'SRV-FICHIERS01', iqn: 'iqn.1991-05.com.microsoft:srv-fichiers01.aurora.local', ips: ['10.10.10.21', '10.20.0.21', '10.21.0.21'],
    svc: { MSiSCSI: { status: 'Stopped', start: 'Manual', disp: 'Microsoft iSCSI Initiator Service' }, LanmanServer: { status: 'Running', start: 'Automatic', disp: 'Server' }, VSS: { status: 'Stopped', start: 'Manual', disp: 'Volume Shadow Copy' } },
    mpio: { installed: true, claim: true }, portals: [], conns: [], lun: {}, disk0: { parts: [] },
    cvol: { label: '', fs: 'NTFS', files: { 'Users': { d: 1 }, 'Windows': { d: 1 }, 'Partages-old': { d: 1 } }, used: 38 * GiB },
    shares: { 'ADMIN$': { path: 'C:\\Windows', desc: 'Remote Admin', special: true }, 'C$': { path: 'C:\\', desc: 'Default share', special: true }, 'IPC$': { path: '', desc: 'Remote IPC', special: true } },
    vss: { storage: [], shadows: [] }, smb1: false,
  };
  return L;
}
ST.world = world; ST.TRAY = TRAY;

// =====================================================================================  préparations spécifiques aux missions
// Chaque mission n démarre sur l'état obtenu en rejouant les solutions des missions précédentes (comme un
// administrateur qui enchaîne les chantiers), plus d'éventuels événements extérieurs (SETUP[n]).
const MIGRATION = `#!/bin/bash
# Réorganisation de l'arborescence des partages (Sofiane, v3 — testée sur ma VM)
# 1. archive l'exercice 2024 de la compta
# 2. purge l'ancienne arborescence 2024
SOURCE=/srv/partages
ARCHIVE=$SOURCE/Archives
mkdir -p $ARCHIVE
cp -a $SOURCE/Compta/2024 $ARCHIVE/Compta-2024
echo "Archive 2024 copiée"
rm -rf $SOURCE/$ANNEE_A_PURGER*
echo "Purge terminée"
`;
ST.MIGRATION = MIGRATION;
const SETUP = {
  3(L) {
    L.clock = Math.max(L.clock + 12 * 3600, T0 + 86400); const md = L.h.stor01.md.md0; if (md) mdTick(L, 'stor01', md);
    // l'export hérité a été chargé au démarrage de nfs-server : exportfs -v doit le montrer tel quel (ouvert à « * »)
    const S = L.h.stor01, txt = fread(L, 'stor01', '/etc/exports') || '';
    if (S.nfs && !S.nfs.active.length && S.mounts.some(m => m.dir === '/srv/partages')) for (const e of parseExports(txt)) for (const c of e.clients) S.nfs.active.push({ path: e.path, host: c.host, opts: exportOpts(c.opts), raw: c.opts });
  },
  4(L) {
    L.clock = Math.max(L.clock, T0 + 2 * 86400);
    const S = L.h.stor01;
    const sig = sigOf(L, lvKey('stor01', 'vg_data', 'lv_partages')); if (!sig || !L.fsx[sig.fsid]) return;
    const fx = L.fsx[sig.fsid];
    const P = (rel, sz, c) => { seed(fx, rel, c || '', { sz, m: L.clock - 86400 * 2 }); fx.used += sz; };
    P('Compta/2026/Bilan-provisoire-2026.xlsx', 4.1 * MiB, 'PK… bilan provisoire 2026'); P('Compta/2026/Grand-livre-2026.pdf', 61 * MiB); P('Compta/2026/Rapprochements/novembre.xlsx', 2.2 * MiB);
    P('Compta/2025/Liasse-fiscale-2025.pdf', 18 * MiB); P('Compta/2025/.donnees', 210 * GiB); P('Compta/2024/.donnees', 118 * GiB); P('Compta/2024/Liasse-fiscale-2024.pdf', 17 * MiB);
    P('Commercial/Tarifs-2027.xlsx', 2.7 * MiB, 'PK… Tarifs abonnements 2027'); P('Commercial/Contrats/2025/Sponsor-Maillot-2025.pdf', 4.9 * MiB); P('Commercial/Contrats/2026/Partenaire-Velocia-2026.pdf', 3.3 * MiB); P('Commercial/.donnees', 420 * GiB);
    P('Communication/Charte/Charte-graphique-2026.pdf', 96 * MiB); P('Communication/.donnees', 1.1 * TiB);
    P('RH/Plannings/Stade-decembre.xlsx', 1.4 * MiB); P('RH/.donnees', 160 * GiB);
    fmkdir(L, 'stor01', '/root/migration', true);
    fwrite(L, 'stor01', '/root/migration/renommer-arborescence.sh', MIGRATION, false);
    S.root.files['root/migration/renommer-arborescence.sh'].x = true;
    fmkdir(L, 'stor01', '/mnt/sauvegardes', true);
    L.fsx['fs-nfs-bkp'] = { id: 'fs-nfs-bkp', type: 'nfs4', uuid: '', label: '', size: 40 * TiB, used: 21.7 * TiB, files: { 'stor01': { d: 1 } } };
    S.mounts.push({ dir: '/mnt/sauvegardes', kind: 'nfs', src: 'srv-backup01.aurora.local:/sauvegardes', key: 'nfs:srv-backup01', fsid: 'fs-nfs-bkp', type: 'nfs4', opts: 'rw,relatime,vers=4.2,rsize=1048576,wsize=1048576,hard,proto=tcp,sec=sys' });
  },
  5(L) { L.clock = Math.max(L.clock, T0 + 3 * 86400); },
  6(L) { L.clock = Math.max(L.clock, T0 + 3 * 86400 + 5 * 3600); },
  7(L) {
    L.clock = Math.max(L.clock, T0 + 4 * 86400);
    const S = L.h.stor01;
    if (!S.vg.vg_data) return;
    lvCreate(L, 'stor01', S.vg.vg_data, 'lv_fichiers', 2 * TiB);
    const T = S.lio, iqn = 'iqn.2026-12.fr.aurora-sport:stor01.fichiers';
    T.bs.block.fichiers = { dev: '/dev/vg_data/lv_fichiers', wwn: hex('fichiers-wwn', 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'), wc: false };
    T.targets[iqn] = { tpgs: { 1: { enable: 1, luns: [{ n: 0, bs: 'fichiers' }], acls: { [L.win.iqn]: { mapped: [{ n: 0, lun: 0 }], auth: {} } }, portals: ['10.20.0.10:3260', '10.21.0.10:3260'], attr: { authentication: 0, generate_node_acls: 0 } } } };
    T.saved = JSON.stringify({ bs: T.bs, targets: T.targets });
    fmkdir(L, 'stor01', '/srv/partages/media', true);
    const fs = fsOn(L, lvKey('stor01', 'vg_data', 'lv_partages'));
    if (fs) { seed(fs, 'media/affiches/Aurora-Bordeaux-A3.pdf', '', { sz: 48 * MiB }); seed(fs, 'media/photos/.lot-2026', '', { sz: 92 * GiB }); }
  },
  8(L) {
    // vendredi 18 décembre, 21 h 40 : veille du match contre Bordeaux
    L.clock = Math.max(L.clock, T0 + 4 * 86400 + 12 * 3600 + 40 * 60);
    const S = L.h.stor01, md = S.md.md0;
    if (md) {
      mdTick(L, 'stor01', md);
      const x = md.members.find(y => y.dev === 'sdd');
      if (x && x.st === 'active') { L.clock -= 14 * 3600; mdFail(L, 'stor01', md, x, true); L.clock += 14 * 3600; mdTick(L, 'stor01', md); }
      Object.assign(S.disks.sdd.smart, { health: 'FAILED', realloc: 2210, pending: 312, unc: 57 });
    }
    S.disks.sdh.inSlot = true; S.disks.sdh.present = true; kmsg(L, 'stor01', 'sd 0:0:7:0: [sdh] 15628053168 512-byte logical blocks: (8.00 TB/7.28 TiB)');
    const fs = fsOn(L, lvKey('stor01', 'vg_data', 'lv_partages')); if (fs) fs.used = Math.round(fs.size * 0.972);
    const N1 = L.h.nas01, pl = N1.zfs.pools.tank;
    if (pl) { const bad = pl.vdevs[0].disks[2]; Object.assign(bad, { st: 'FAULTED', r: 37, w: 0, c: 0, why: 'too many errors' }); N1.disks.sdg.inSlot = true; N1.disks.sdg.present = true; Object.assign(N1.disks[bad.dev].smart, { health: 'FAILED', realloc: 1480, pending: 96 }); }
    const ds = N1.zfs.ds['tank/partages'];
    if (ds) {
      L.clock -= 3600 * 21 + 2400; seed(ds, 'Commercial/Abonnements-2027-relances.xlsx', 'PK… relances abonnés', { sz: 1.1 * MiB, m: L.clock - 3600 }); ds.used += 1.1 * MiB; zfsSnapshot(L, 'nas01', ds, 'zfs-auto-snap_daily-2026-12-18-0000'); L.clock += 3600 * 21 + 2400;
      delete ds.files['Commercial/Tarifs-2027.xlsx']; ds.used -= 2.7 * MiB; ds.mod = true;
      seed(ds, 'Direction/CODIR-2026-12-17.docx', 'PK… CODIR', { sz: 790 * KiB, m: L.clock - 3600 * 12 }); ds.used += 790 * KiB;
    }
    const P1 = L.h.pg01, I = P1.iscsi;
    const s2 = I.sessions.find(s => s.portal.startsWith('10.21.'));
    if (s2) { iscsiLogout(L, 'pg01', s2); const nd = Object.values(I.nodes).find(n => n.portal.startsWith('10.21.')); if (nd) nd.startup = 'manual'; kmsg(L, 'pg01', ' connection2:0: detected conn error (1020)'); }
  },
};
function replay(L, k) {
  const lab = (ST.labs || G.LABS || []).find(l => l.n === k), E = ST.engine || G.ENGINE; // app/loader.js supprime G.LABS et G.ENGINE après chargement
  if (!lab || !lab.solution || !E) return;
  for (const r of (lab.solOrder || Object.keys(lab.solution))) { const S = E.session(L, r); for (const ln of String(lab.solution[r]).split('\n')) E.exec(S, ln); }
}
function createLab(spec) {
  const L = world();
  const n = spec && spec.n || 0;
  for (let k = 1; k <= n; k++) { if (SETUP[k]) SETUP[k](L); if (k < n) replay(L, k); }
  L.spec = { id: spec && spec.id, n, routers: Object.keys((spec && spec.routers) || {}) };
  L.n = n; L.t0 = L.clock;
  L.ev = []; L.seen = {}; L.ui = {}; L.R = {};
  return L;
}
function snapshot(L) { const R = L.R; L.R = {}; const s = JSON.stringify(L); L.R = R; return s; }
function restore(spec, snap) {
  try { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || !L.h || !L.h.stor01) return createLab(spec); L.R = {}; return L; }
  catch (e) { return createLab(spec); }
}
ST.createLab = createLab; ST.snapshot = snapshot; ST.restore = restore;

// =====================================================================================  assistants pour les objectifs (labs.js) et les ateliers
ST.api = {
  ev: (L, t, f) => (L.ev || []).some(e => e.t === t && (!f || f(e))),
  file: (L, host, p) => fread(L, host, p),
  stat: (L, host, p) => fstat(L, host, p),
  dev: (L, host, p) => resolveDev(L, host, p),
  sig: (L, host, p) => { const d = resolveDev(L, host, p); return d ? sigOf(L, d.key) : null; },
  md: (L, host, n) => L.h[host].md[n] || null,
  vg: (L, host, n) => L.h[host].vg[n] || null,
  lv: (L, host, vg, lv) => (L.h[host].vg[vg] || { lvs: {} }).lvs[lv] || null,
  fsAt: (L, host, dir) => { const m = L.h[host].mounts.find(x => x.dir === dir); return m ? { m, fs: storeOf(L, host, m) } : null; },
  mounted: (L, host, dir) => L.h[host].mounts.find(x => x.dir === dir) || null,
  fstab: (L, host) => parseFstab(fread(L, host, '/etc/fstab')),
  pool: (L, host, n) => L.h[host].zfs && L.h[host].zfs.pools[n] || null,
  ds: (L, host, n) => zds(L.h[host], n) || null,
  prop: (L, host, n, p) => zprop(L.h[host], n, p),
  lio: L => L.h.stor01.lio,
  sessions: (L, host) => L.h[host].iscsi ? L.h[host].iscsi.sessions : [],
  maps: (L, host) => L.h[host].mp ? Object.values(L.h[host].mp.maps) : [],
  svc: (L, host, n) => (L.h[host].svc || {})[n] || null,
  win: L => L.win,
  winDisks: L => winDisks(L), winVols: L => winVolumes(L),
};
})(typeof window !== 'undefined' ? window : globalThis);
