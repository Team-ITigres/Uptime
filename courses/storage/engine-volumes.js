/* Uptime · Stockage — commandes Linux des volumes et du stockage réseau (partie de engine.js, chargée après lui).
   mdadm (RAID logiciel), LVM, mkfs/xfs_growfs/resize2fs/xfs_info/xfs_admin/e2fsck, NFS (exportfs, showmount),
   targetcli (cible LIO, stor01), iscsiadm et multipath (initiateur, pg01), zpool/zfs (OpenZFS 2.3, nas01/nas02).
   Chaque commande s'enregistre dans la table CMD du noyau (ST.sh.CMD). */
(function (G) {
'use strict';
const ST = G.STO;
if (!ST || !ST.sh) throw new Error('storage : sim.js et engine.js doivent être chargés avant engine-volumes.js');
const U = ST.util, FS = ST.fs;
const { table, lsz, zsz, parseSize, ctime, lsTime, isoT, zdate, hex, uuid, clone, KiB, MiB, GiB, TiB, p2 } = U;
const { CMD: B, WIN, R, E, H, ev, opts, errLine, exists, dev, sigOf, sigOff, fsOf, mountsOf, hostOf, reach } = ST.sh;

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

ST.sh.nfsReexport = nfsReexport; // rappelé par systemctl restart nfs-server (noyau)
})(typeof window !== 'undefined' ? window : globalThis);
