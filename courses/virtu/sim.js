/* Uptime · Virtualisation — modèle du monde d'Aurora (sans DOM).
   Trois plateformes partagent l'état L :
   - VMware vSphere 8 (vCenter vcsa.aurora.local, cluster CL-PROD, 3 ESXi) : la source à quitter ;
   - Proxmox VE 9 (cluster aurora-pve, pve01..pve03, Ceph RBD, Proxmox Backup Server) : la cible Linux ;
   - Hyper-V sur Windows Server 2025 (HV01, HV02 au siège, HV-DR01 au stade) : la cible Windows.
   Un NAS (nas01, export NFS /volume1/migration) relie les deux mondes : govc y exporte, qm y importe.
   Toutes les règles qui décident si une VM démarre (firmware, contrôleur disque, pilotes), si le plan de
   capacité tient la perte d'un nœud ou si la HA est cohérente sont ici : les objectifs lisent ce modèle. */
(function (G) {
'use strict';
const VZ = G.VZ = {};

// =====================================================================================  utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const pad = (s, n) => { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); };
const lpad = (s, n) => { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; };
function table(rows, heads, o = {}) {
  const w = heads.map((h, i) => Math.max(String(h).length, ...rows.map(r => String(r[i] == null ? '' : r[i]).length)));
  const right = o.right || [];
  const line = r => r.map((c, i) => right.includes(i) ? lpad(c == null ? '' : c, w[i]) : pad(c == null ? '' : c, w[i])).join(o.sep || '   ').replace(/\s+$/, '');
  const out = [line(heads)];
  if (o.dash) out.push(w.map(n => '-'.repeat(n)).join(o.sep || '   '));
  rows.forEach(r => out.push(line(r)));
  return out.join('\n');
}
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function hex(seed, n) { const r = rng(seed * 2654435761); let s = ''; while (s.length < n) s += Math.floor(r() * 16).toString(16); return s; }
function uuid(seed) { const h = hex(seed, 32); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; }
const GiB = 1024 ** 3;
function human(bytes) { const u = ['B', 'KiB', 'MiB', 'GiB', 'TiB']; let i = 0, v = bytes; while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; } return `${v.toFixed(i ? 1 : 0)} ${u[i]}`; }
const T0 = Date.UTC(2027, 0, 11, 8, 0, 0) / 1000; // lundi 11 janvier 2027, 9 h à Paris
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = n => String(n).padStart(2, '0');
function dt(t) { const d = new Date(t * 1000); return d; }
function ctime(t) { const d = dt(t + 3600); return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, " ")} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} ${d.getUTCFullYear()}`; }
function iso(t, local) { const d = dt(t + (local ? 3600 : 0)); return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; }
function isoZ(t) { return iso(t).replace(' ', 'T') + 'Z'; }
function frDate(t) { const d = dt(t + 3600); return `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; }
VZ.util = { clone, pad, lpad, table, rng, hex, uuid, human, GiB, ctime, iso, isoZ, frDate, two };

// =====================================================================================  systèmes de fichiers (Linux) et partage NFS
// Chaque hôte Linux a son arbre ; le NAS est monté sur adm-ql01 (/mnt/migration) et sur pve01 (/mnt/pve/migration).
const MOUNTS = { 'adm-ql01': [['/mnt/migration', 'nas', '/volume1/migration']], pve01: [['/mnt/pve/migration', 'nas', '/volume1/migration']] };
function norm(p, cwd) {
  if (!p) return cwd || '/';
  const parts = (p.startsWith('/') ? p : (cwd || '/') + '/' + p).split('/');
  const out = [];
  for (const s of parts) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return '/' + out.join('/');
}
function where(L, host, p) {
  for (const [mp, fsk, base] of (MOUNTS[host] || [])) {
    if (mp === '/mnt/pve/migration' && !(L.pve && L.pve.storages.migration)) continue;
    if (p === mp || p.startsWith(mp + '/')) return [fsk, norm(base + p.slice(mp.length))];
  }
  return [host, p];
}
function fsOf(L, k) { L.fs = L.fs || {}; return L.fs[k] = L.fs[k] || { '/': { dir: true } }; }
const FS = {
  norm,
  get(L, host, p) { const [k, q] = where(L, host, p); return fsOf(L, k)[q] || null; },
  read(L, host, p) { const n = FS.get(L, host, p); return n && !n.dir ? (n.data != null ? n.data : '') : null; },
  mkdirp(L, host, p) { const [k, q] = where(L, host, p); const F = fsOf(L, k); let cur = ''; for (const s of q.split('/').filter(Boolean)) { cur += '/' + s; if (!F[cur]) F[cur] = { dir: true, mt: L.clock }; } },
  write(L, host, p, data, extra) {
    const [k, q] = where(L, host, p); const F = fsOf(L, k); const dir = q.slice(0, q.lastIndexOf('/')) || '/';
    if (!F[dir] || !F[dir].dir) return false;
    F[q] = Object.assign({ data: String(data), mt: L.clock, size: String(data).length }, extra || {}); return true;
  },
  rm(L, host, p) { const [k, q] = where(L, host, p); const F = fsOf(L, k); if (!F[q]) return false; Object.keys(F).forEach(x => { if (x === q || x.startsWith(q + '/')) delete F[x]; }); return true; },
  list(L, host, p) {
    const [k, q] = where(L, host, p); const F = fsOf(L, k); const pre = q === '/' ? '/' : q + '/';
    const names = new Set();
    Object.keys(F).forEach(x => { if (x !== q && x.startsWith(pre)) names.add(x.slice(pre.length).split('/')[0]); });
    (MOUNTS[host] || []).forEach(([mp]) => { if (mp.startsWith(pre) && (mp !== '/mnt/pve/migration' || (L.pve && L.pve.storages.migration))) names.add(mp.slice(pre.length).split('/')[0]); });
    return [...names].sort();
  },
};
VZ.fs = FS;

// =====================================================================================  VMware vSphere 8 (source)
// mem en Mo, disques en Go. use = consommation observée sur 30 jours (pic CPU en MHz, pic mémoire invité en Go).
const VM_SRC = [
  // nom, dossier, OS invité, firmware, vCPU, mémoire (Go), disques (Go), hôte, pic CPU %, pic mémoire Go, guestId
  ['srv-erp01', 'Production', 'Debian GNU/Linux 12 (64-bit)', 'efi', 16, 64, [60, 200], 1, 18, 21, 'debian12_64Guest'],
  ['srv-web01', 'Production', 'Debian GNU/Linux 12 (64-bit)', 'bios', 4, 16, [40], 1, 12, 5, 'debian12_64Guest'],
  ['srv-web02', 'Production', 'Debian GNU/Linux 12 (64-bit)', 'bios', 4, 16, [40], 2, 11, 5, 'debian12_64Guest'],
  ['srv-intranet01', 'Production', 'Debian GNU/Linux 12 (64-bit)', 'efi', 2, 8, [40], 2, 9, 3, 'debian12_64Guest'],
  ['srv-pg01', 'Production', 'Debian GNU/Linux 12 (64-bit)', 'efi', 16, 64, [80, 500], 3, 41, 52, 'debian12_64Guest'],
  ['srv-ged01', 'Production', 'Ubuntu Linux (64-bit)', 'efi', 8, 48, [60, 900], 3, 14, 14, 'ubuntu64Guest'],
  ['srv-app02', 'Production', 'Microsoft Windows Server 2019 (64-bit)', 'bios', 4, 8, [60], 1, 22, 5, 'windows2019srv_64Guest'],
  ['SRV-RDS01', 'Windows', 'Microsoft Windows Server 2022 (64-bit)', 'efi', 8, 32, [120], 2, 47, 19, 'windows2019srvNext_64Guest'],
  ['SRV-APP03', 'Windows', 'Microsoft Windows Server 2022 (64-bit)', 'efi', 4, 8, [80], 3, 15, 5, 'windows2019srvNext_64Guest'],
  ['srv-mon01', 'Supervision', 'Rocky Linux 9 (64-bit)', 'efi', 8, 32, [100], 1, 20, 9, 'rockylinux_64Guest'],
  ['srv-gitlab01', 'Outils', 'Ubuntu Linux (64-bit)', 'efi', 8, 64, [250], 2, 23, 21, 'ubuntu64Guest'],
  ['vm-test-sofiane', 'Bac-a-sable', 'Debian GNU/Linux 12 (64-bit)', 'bios', 2, 4, [20], 3, 1, 1, 'debian12_64Guest'],
];
const ESX = [
  { name: 'esx01.aurora.local', ip: '10.10.0.31', model: 'PowerEdge R650', cpu: 'Intel(R) Xeon(R) Gold 6326 CPU @ 2.90GHz', sockets: 2, cores: 16, mhz: 2900, memMB: 523955 },
  { name: 'esx02.aurora.local', ip: '10.10.0.32', model: 'PowerEdge R650', cpu: 'Intel(R) Xeon(R) Gold 6326 CPU @ 2.90GHz', sockets: 2, cores: 16, mhz: 2900, memMB: 523955 },
  { name: 'esx03.aurora.local', ip: '10.10.0.33', model: 'PowerEdge R650', cpu: 'Intel(R) Xeon(R) Gold 6326 CPU @ 2.90GHz', sockets: 2, cores: 16, mhz: 2900, memMB: 523955 },
];
function buildVmware() {
  const vms = VM_SRC.map((r, i) => {
    const [name, folder, guest, fw, cpu, memG, disks, h, cpuPk, memPk, gid] = r;
    const win = /Windows/.test(guest);
    return {
      name, folder, guest, guestId: gid, fw, cpu, mem: memG * 1024, host: ESX[h - 1].name, moid: 'vm-' + (1040 + i), uuid: uuid(900 + i),
      power: name === 'vm-test-sofiane' ? 'poweredOff' : 'poweredOn', ip: `10.20.0.${30 + i}`,
      mac: `00:50:56:8a:${two((0x10 + i).toString(16))}:${two((0x21 + i * 7 % 200).toString(16))}`.toLowerCase(),
      net: name === 'vm-test-sofiane' ? 'VLAN99-Labo' : 'VLAN20-Serveurs', nic: 'vmxnet3', scsi: win ? 'lsilogic-sas' : 'pvscsi',
      disks: disks.map((g, k) => ({ size: g, thin: k > 0 || g < 100, ds: 'DS-SAN01', file: `[DS-SAN01] ${name}/${name}${k ? '_' + k : ''}.vmdk` })),
      tools: 'toolsOk', toolsVer: win ? '12.5.0' : 'open-vm-tools 12.2.0', cpuPk, memPk, cdrom: null, snaps: [],
      win, virtio: false, qga: !win, boot: T0 - 86400 * (20 + i * 3),
    };
  });
  const V = n => vms.find(v => v.name === n);
  V('srv-web01').snaps = [
    { id: 'snapshot-2101', name: 'avant-maj-php8.2', t: T0 - 86400 * 412, size: 14.2 },
    { id: 'snapshot-2187', name: 'apres-maj-php8.2', t: T0 - 86400 * 411, size: 9.6, parent: 'snapshot-2101' },
    { id: 'snapshot-2290', name: 'test-certbot', t: T0 - 86400 * 260, size: 21.8, parent: 'snapshot-2187' },
  ];
  V('srv-ged01').snaps = [{ id: 'snapshot-2311', name: 'avant-maj-alfresco', t: T0 - 86400 * 97, size: 188.4 }];
  V('srv-erp01').snaps = [{ id: 'snapshot-2398', name: 'avant-patch-erp', t: T0 - 3600 * 3, size: 2.1, desc: 'Sofiane : patch ERP 11.4.2 ce matin, à garder 48 h' }];
  V('srv-intranet01').cdrom = { iso: '[DS-ISO] debian-12.8.0-amd64-netinst.iso', connected: true };
  V('srv-app02').cdrom = { iso: '[DS-ISO] SW_DVD9_Win_Server_STD_CORE_2019_64Bit_French.iso', connected: true };
  V('srv-app02').qga = true; // Ondalis a installé le MSI qemu-ga… mais pas les pilotes de stockage VirtIO
  return {
    vc: 'vcsa.aurora.local', ver: '8.0.3', build: '24322831', dc: 'DC-AURORA', cluster: 'CL-PROD', hosts: clone(ESX), vms,
    ds: [{ name: 'DS-SAN01', type: 'VMFS', cap: 12288, free: 3011.2 }, { name: 'DS-ISO', type: 'NFS', cap: 2048, free: 1630.5 }],
    nets: ['VLAN10-Admin', 'VLAN20-Serveurs', 'VLAN30-vMotion', 'VLAN99-Labo'],
    licences: [
      { key: 'J40JH-4Z00K-08Y8V-0A9AK-0U8K4', product: 'VMware vCenter Server 8 Standard', used: 1, total: 1, unit: 'Instance' },
      { key: 'N52J0-0AH03-H8Y8E-0A1AH-2K0N1', product: 'VMware vSphere 8 Enterprise Plus', used: 6, total: 6, unit: 'CPU' },
    ],
  };
}

// =====================================================================================  Proxmox VE 9 (cible Linux)
const NODES = {
  pve01: { ip: '10.10.0.11', ring: '10.99.0.11', cpu: 'AMD EPYC 9124 16-Core Processor', sockets: 2, cores: 16, memG: 256 },
  pve02: { ip: '10.10.0.12', ring: '10.99.0.12', cpu: 'AMD EPYC 9124 16-Core Processor', sockets: 2, cores: 16, memG: 256 },
  pve03: { ip: '10.10.0.13', ring: '10.99.0.13', cpu: 'AMD EPYC 9135 16-Core Processor', sockets: 2, cores: 16, memG: 256 },
};
VZ.RESERVE_G = 32; // par nœud : Debian + pmxcfs + 4 OSD Ceph à 4 Gio (osd_memory_target) + marge
VZ.NODES = NODES;
function buildPve() {
  const nodes = {};
  for (const n in NODES) nodes[n] = Object.assign({ online: true, maint: false, kernel: '6.17.2-2-pve', uptime: 86400 * 21 }, clone(NODES[n]));
  return {
    cluster: 'aurora-pve', ver: '9.1.2', cfgVer: 3, nodes,
    storages: {
      local: { type: 'dir', path: '/var/lib/vz', content: ['iso', 'vztmpl', 'backup'], shared: false, totalG: 94 },
      'local-lvm': { type: 'lvmthin', vgname: 'pve', thinpool: 'data', content: ['images', 'rootdir'], shared: false, totalG: 794 },
      'ceph-vm': { type: 'rbd', pool: 'vm', content: ['images', 'rootdir'], shared: true, krbd: false, totalG: 14234 },
      'pbs-aurora': { type: 'pbs', server: '10.10.0.20', datastore: 'main', content: ['backup'], shared: true, totalG: 40960, fingerprint: '7c:1e:aa:43:9b:52:0d:6f:e1:30:22:9a:bb:c4:51:08:f3:9e:6a:71:d2:0b:44:c5:91:3a:6e:58:12:ff:0e:9d' },
    },
    guests: {}, vols: [], ha: { res: {}, rules: {} }, jobs: [], backups: [],
    templates: { available: ['debian-13-standard_13.1-2_amd64.tar.zst', 'debian-12-standard_12.12-1_amd64.tar.zst', 'ubuntu-24.04-standard_24.04-2_amd64.tar.zst', 'rockylinux-9-default_20240912_amd64.tar.xz', 'alpine-3.22-default_20250617_amd64.tar.xz'], updated: false, local: [] },
    nextId: 100,
  };
}
// chaînes de propriétés Proxmox : "virtio=AA:BB,bridge=vmbr0,tag=20" -> { _: 'virtio', mac: 'AA:BB', bridge: 'vmbr0', tag: '20' }
const NIC_MODELS = ['virtio', 'e1000', 'e1000e', 'vmxnet3', 'rtl8139'];
function parseProp(s) {
  const o = {}; String(s || '').split(',').forEach((kv, i) => {
    if (!kv) return; const j = kv.indexOf('=');
    if (j < 0) { if (i === 0) o._ = kv; else o[kv] = '1'; return; }
    const k = kv.slice(0, j), v = kv.slice(j + 1);
    if (i === 0 && NIC_MODELS.includes(k)) { o._ = k; o.mac = v; } else o[k] = v;
  });
  return o;
}
function netModel(p) { return parseProp(p)._ || null; }
function netMac(p) { return (parseProp(p).mac || '').toUpperCase() || null; }
const DISK_RE = /^(scsi|sata|ide|virtio)(\d+)$/;
function diskKeys(conf) { return Object.keys(conf).filter(k => DISK_RE.test(k) && !/media=cdrom/.test(conf[k])).sort(); }
function volOf(conf, k) { return String(conf[k] || '').split(',')[0]; }
VZ.parseProp = parseProp; VZ.netModel = netModel; VZ.netMac = netMac; VZ.diskKeys = diskKeys; VZ.volOf = volOf; VZ.NIC_MODELS = NIC_MODELS; VZ.DISK_RE = DISK_RE;

function storeOfVol(volid) { return String(volid).split(':')[0]; }
function volName(L, store, vmid, kind) {
  const P = L.pve; let i = 0; const pre = kind === 'subvol' ? `subvol-${vmid}-disk-` : `vm-${vmid}-disk-`;
  while (P.vols.some(v => v.volid === `${store}:${pre}${i}`)) i++;
  return `${store}:${pre}${i}`;
}
function alloc(L, store, vmid, sizeG, kind) {
  const volid = volName(L, store, vmid, kind);
  L.pve.vols.push({ volid, vmid: +vmid, sizeG: +sizeG, fmt: 'raw' });
  return volid;
}
function volSize(L, volid) { const v = L.pve.vols.find(x => x.volid === volid); return v ? v.sizeG : 0; }
function nasG(L) { const F = (L.fs && L.fs.nas) || {}; return Math.round(Object.values(F).reduce((a, n) => a + (n.sizeG || 0), 0) + 2.5); }
function storeUsedG(L, s) {
  const base = { 'ceph-vm': 2860, local: 11, 'pbs-aurora': 9120 }[s] || 0;
  const vols = L.pve.vols.filter(v => storeOfVol(v.volid) === s).reduce((a, v) => a + v.sizeG, 0);
  const bk = s === 'pbs-aurora' ? L.pve.backups.reduce((a, b) => a + b.sizeG * 0.35, 0) : 0;
  return base + vols + bk + (s === 'migration' ? nasG(L) : 0);
}
VZ.alloc = alloc; VZ.volSize = volSize; VZ.storeUsedG = storeUsedG; VZ.storeOfVol = storeOfVol;

function guest(L, id) { return L.pve.guests[String(id)] || null; }
function memOf(g) { return +(g.conf.memory || 512) / 1024; }
function cpusOf(g) { return g.type === 'lxc' ? +(g.conf.cores || 1) : (+(g.conf.cores || 1)) * (+(g.conf.sockets || 1)); }
VZ.guest = guest; VZ.memOf = memOf; VZ.cpusOf = cpusOf;
function addVm(L, id, node, conf, extra) {
  const g = Object.assign({ vmid: +id, type: 'qemu', node, status: 'stopped', conf: Object.assign({ name: 'vm' + id, memory: '2048', cores: '1', sockets: '1', ostype: 'other', smbios1: 'uuid=' + uuid(id), vmgenid: uuid(id + 7000), meta: `creation-qemu=10.1.2,ctime=${T0 - 86400 * 30}` }, conf), pending: {}, meta: null, use: null, snaps: [], up: 0 }, extra || {});
  L.pve.guests[String(id)] = g; return g;
}
VZ.addVm = addVm;

// --- le cœur du réalisme : la VM démarre-t-elle vraiment, avec quels pilotes ?
function bootDisk(conf) {
  const order = (parseProp(conf.boot || '').order || '').split(';').filter(Boolean);
  const cands = order.length ? order : diskKeys(conf);
  for (const k of cands) if (conf[k] && !/media=cdrom/.test(conf[k])) return k;
  return null;
}
function bootState(L, g) {
  if (!g || g.type !== 'qemu' || g.status !== 'running') return { st: 'off' };
  const c = g.conf, m = g.meta;
  if (!m) { // VM neuve : elle démarre sur l'ISO d'installation si l'ordre de démarrage l'atteint
    const iso = Object.keys(c).find(k => /media=cdrom/.test(c[k]) && /iso\//.test(c[k]));
    const ord = (parseProp(c.boot || '').order || '');
    return iso && (!ord || ord.split(';').includes(iso)) ? { st: 'installer', iso } : { st: 'noboot', why: 'Aucun système installé sur le disque et pas d\'ISO dans l\'ordre de démarrage.' };
  }
  const d = bootDisk(c);
  if (!d) return { st: 'noboot', why: 'Aucun disque amorçable dans l\'ordre de démarrage.' };
  const efi = c.bios === 'ovmf';
  if (m.fw === 'efi' && !efi) return { st: 'noboot', why: 'SeaBIOS : « Boot failed: not a bootable disk ». Le disque est en GPT avec une partition système EFI : il faut OVMF.' };
  if (m.fw === 'bios' && efi) return { st: 'noboot', why: 'OVMF : aucune entrée de démarrage UEFI, le shell UEFI s\'ouvre. Ce disque MBR attend un BIOS (SeaBIOS).' };
  const bus = d.replace(/\d+$/, '');
  if (m.os === 'windows' && !m.virtio && (bus === 'virtio' || bus === 'scsi'))
    return { st: 'bsod', why: bus === 'scsi' && !/virtio/.test(c.scsihw || 'lsi') ? 'Windows : arrêt INACCESSIBLE_BOOT_DEVICE (0x7B), aucun pilote pour le contrôleur LSI 53C895A émulé.' : 'Windows : arrêt INACCESSIBLE_BOOT_DEVICE (0x7B), le pilote vioscsi/viostor n\'est pas installé dans l\'invité.' };
  const nm = netModel(c.net0 || '');
  const net = !!c.net0 && !(m.os === 'windows' && !m.virtio && nm === 'virtio');
  return { st: 'ok', net, agent: !!m.agent && /(^|,)enabled=1|^1$/.test(String(c.agent || '')) };
}
VZ.bootState = bootState;

// --- capacité : ce qui doit tenir si un nœud tombe (N+1)
function capa(L) {
  const P = L.pve, per = {};
  for (const n in P.nodes) { const N = P.nodes[n]; per[n] = { cores: N.sockets * N.cores, threads: N.sockets * N.cores * 2, memG: N.memG, usableG: N.memG - VZ.RESERVE_G, vcpu: 0, vmemG: 0 }; }
  const live = Object.values(P.guests).filter(g => g.status === 'running');
  for (const g of live) { const p = per[g.node]; if (!p) continue; p.vcpu += cpusOf(g); p.vmemG += memOf(g); }
  const usable = Object.values(per).reduce((a, p) => a + p.usableG, 0), biggest = Math.max(...Object.values(per).map(p => p.usableG));
  const memG = live.reduce((a, g) => a + memOf(g), 0), vcpu = live.reduce((a, g) => a + cpusOf(g), 0);
  const cores = Object.values(per).reduce((a, p) => a + p.cores, 0), biggestCores = Math.max(...Object.values(per).map(p => p.cores));
  return { per, memG, vcpu, n1G: usable - biggest, n1Cores: cores - biggestCores, ratio: vcpu / (cores - biggestCores) };
}
VZ.capa = capa;

// --- haute disponibilité (PVE 9 : ressources + règles node-affinity / resource-affinity)
function haOf(L, vmid) { return L.pve.ha.res['vm:' + vmid] || L.pve.ha.res['ct:' + vmid] || null; }
function haTarget(L, sid, exclude) {
  const P = L.pve;
  let cands = Object.keys(P.nodes).filter(n => P.nodes[n].online && !P.nodes[n].maint && n !== exclude);
  let prio = null;
  for (const r of Object.values(P.ha.rules).filter(r => r.type === 'node-affinity' && r.resources.includes(sid))) { if (r.strict) cands = cands.filter(n => n in r.nodes); prio = r.nodes; }
  const busy = new Set();
  Object.values(P.ha.rules).filter(r => r.type === 'resource-affinity' && r.affinity === 'negative' && r.resources.includes(sid))
    .forEach(r => r.resources.filter(x => x !== sid).forEach(x => { const g = guest(L, x.split(':')[1]); if (g) busy.add(g.node); }));
  const load = n => Object.values(P.guests).filter(g => g.node === n && g.status === 'running').reduce((a, g) => a + memOf(g), 0);
  const pr = n => (prio ? +(prio[n] || 0) : 0);
  cands.sort((a, b) => (pr(b) - pr(a)) || ((busy.has(a) ? 1 : 0) - (busy.has(b) ? 1 : 0)) || (load(a) - load(b)) || a.localeCompare(b));
  return cands[0] || null;
}
function sharedOnly(L, g) { const k = g.type === 'qemu' ? diskKeys(g.conf).concat(g.conf.efidisk0 ? ['efidisk0'] : []) : ['rootfs']; return k.every(x => { const s = storeOfVol(volOf(g.conf, x)); return L.pve.storages[s] && L.pve.storages[s].shared; }); }
VZ.haOf = haOf; VZ.haTarget = haTarget; VZ.sharedOnly = sharedOnly;
function maintenance(L, node, on) {
  const P = L.pve; P.nodes[node].maint = on; const moved = [];
  if (on) for (const sid in P.ha.res) { const g = guest(L, sid.split(':')[1]); if (g && g.node === node && P.ha.res[sid].state === 'started') { const t = haTarget(L, sid, node); if (t && sharedOnly(L, g)) { g.node = t; moved.push([sid, t]); } } }
  return moved;
}
VZ.maintenance = maintenance;

// =====================================================================================  Hyper-V (Windows Server 2025)
function buildHv() {
  const host = (name, ip, cpu, extra) => Object.assign({
    name, fqdn: name + '.aurora.local', ip, os: 'Microsoft Windows Server 2025 Datacenter', build: '26100', cpu, sockets: 2, cores: 16, memGB: 512,
    nics: [{ name: 'MGMT', desc: 'Intel(R) Ethernet Controller X710 for 10GbE SFP+', speed: '10 Gbps', mac: '3C-EC-EF-41-0A-10', ip }, { name: 'LM', desc: 'Intel(R) Ethernet Controller X710 for 10GbE SFP+ #2', speed: '10 Gbps', mac: '3C-EC-EF-41-0A-11', ip: ip.replace(/^10\.\d+\./, '10.30.') }, { name: 'SLOT 3 Port 1', desc: 'Mellanox ConnectX-6 Lx Ethernet Adapter', speed: '25 Gbps', mac: 'B8-3F-D2-77-1C-20' }, { name: 'SLOT 3 Port 2', desc: 'Mellanox ConnectX-6 Lx Ethernet Adapter #2', speed: '25 Gbps', mac: 'B8-3F-D2-77-1C-21' }],
    switches: [], vms: [], files: {}, dirs: ['C:\\', 'D:\\', 'D:\\Hyper-V', 'C:\\Users', 'C:\\Users\\adm-ql01'],
    mig: { enabled: false, auth: 'CredSSP', perf: 'Compression', max: 2, any: true, nets: [] },
    repl: { enabled: false, auth: null, any: false, store: '', fw: false },
  }, extra || {});
  return {
    HV01: host('HV01', '10.10.0.21', 'Intel(R) Xeon(R) Gold 6326 CPU @ 2.90GHz'),
    HV02: host('HV02', '10.10.0.22', 'INTEL(R) XEON(R) GOLD 6526Y'),
    'HV-DR01': host('HV-DR01', '10.40.0.21', 'Intel(R) Xeon(R) Gold 6326 CPU @ 2.90GHz', { site: 'stade' }),
  };
}
function hvVm(name, o) {
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Object.assign({
    name, id: uuid(h).toUpperCase(), gen: 2, ver: '12.0', state: 'Off', cpu: 1, compat: false, mem: { start: 1024, dyn: false, min: 512, max: 1048576, buf: 20 },
    hdds: [], nics: [], fw: { sb: true, tpl: 'MicrosoftWindows' }, tpm: false, kp: false, ck: 'Production', ckpts: [],
    autoStart: 'StartIfRunning', autoDelay: 0, autoStop: 'Save', path: 'D:\\Hyper-V', repl: null, guest: null, gsi: false, up: 0,
  }, o || {});
}
VZ.hvVm = hvVm;
function hvBoot(H, vm) {
  if (vm.state !== 'Running') return { st: 'off' };
  const g = vm.guest; if (!g) return { st: vm.hdds.length ? 'noos' : 'pxe' };
  if (g.fw === 'efi' && vm.gen !== 2) return { st: 'noboot', why: 'Génération 1 = BIOS hérité : le disque GPT/EFI n\'est pas amorçable.' };
  if (g.fw === 'bios' && vm.gen !== 1) return { st: 'noboot', why: 'Génération 2 = UEFI : « No UEFI-compatible file system was found ».' };
  if (vm.gen === 2 && vm.fw.sb && g.os === 'linux' && vm.fw.tpl === 'MicrosoftWindows') return { st: 'noboot', why: 'Secure Boot : le chargeur shim n\'est pas signé par le modèle « MicrosoftWindows ».' };
  return { st: 'ok' };
}
VZ.hvBoot = hvBoot;
function hvFind(L, name, host) {
  for (const h of host ? [host] : Object.keys(L.hv)) { if (!L.hv[h]) continue; const v = L.hv[h].vms.find(x => x.name.toLowerCase() === String(name).toLowerCase()); if (v) return [h, v]; }
  return [null, null];
}
VZ.hvFind = hvFind;

// =====================================================================================  monde initial
function world() {
  const L = { clock: T0, n: 0, vmw: buildVmware(), pve: buildPve(), hv: buildHv(), fs: {}, ev: [], seen: {}, ui: {}, R: {}, ad: { kcd: true } };
  // poste d'administration de Quentin
  const A = 'adm-ql01', H = '/home/quentin';
  ['/etc', '/tmp', '/usr/local/share/ca-certificates', H + '/.config/govc', H + '/migration', '/mnt/migration'].forEach(d => FS.mkdirp(L, A, d));
  FS.write(L, A, H + '/.govc.env', `# Accès vCenter pour la migration (compte de service : lecture, export, alimentation)\nexport GOVC_URL=https://vcsa.aurora.local/sdk\nexport GOVC_USERNAME=svc-migration@vsphere.local\nexport GOVC_PASSWORD="$(cat ~/.config/govc/secret)"\nexport GOVC_DATACENTER=DC-AURORA\nexport GOVC_TLS_CA_CERTS=/usr/local/share/ca-certificates/aurora-root-ca.crt\n`);
  FS.write(L, A, H + '/.config/govc/secret', 'Tr0p-L0ng-P0ur-Etre-Devine!2027\n', { mode: '0600' });
  FS.write(L, A, '/usr/local/share/ca-certificates/aurora-root-ca.crt', '-----BEGIN CERTIFICATE-----\nMIIFazCCA1OgAwIBAgIUQm9vdC1BdXJvcmEtMjAyNC1DQTAeFw0yNDA5MTYwODAw\n(…Aurora Root CA, émise par la PKI interne…)\n-----END CERTIFICATE-----\n');
  FS.write(L, A, H + '/migration/LISEZMOI.txt', `Projet « Sortie de VMware » — dossier de travail\n- vms.txt     : liste exhaustive des VM (chemins d'inventaire vCenter)\n- hotes.txt   : fiche matérielle des ESXi (CPU, mémoire)\nÉchéance du support VMware : 31/03/2027.\n`);
  FS.write(L, A, '/etc/hostname', 'adm-ql01\n');
  // NAS de migration (export NFS)
  FS.mkdirp(L, 'nas', '/volume1/migration/template/iso');
  FS.write(L, 'nas', '/volume1/migration/template/iso/debian-13.2.0-amd64-netinst.iso', '', { sizeG: 0.8 });
  FS.write(L, 'nas', '/volume1/migration/template/iso/virtio-win-0.1.285.iso', '', { sizeG: 0.7 });
  FS.mkdirp(L, 'nas', '/volume1/migration/import');
  // nœud Proxmox pve01
  ['/etc/pve/qemu-server', '/etc/pve/lxc', '/root/.ssh', '/var/lib/vz/template/cache', '/var/lib/vz/template/iso', '/var/lib/vz/dump', '/mnt/pve', '/etc/network'].forEach(d => FS.mkdirp(L, 'pve01', d));
  FS.write(L, 'pve01', '/etc/hostname', 'pve01\n');
  FS.write(L, 'pve01', '/root/.ssh/id_ed25519.pub', 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK8pQ2aUr0r4x1Wm3n7Hc6o0fL9Jt2vQyZ5bS3dE7kXa root@pve01\n');
  FS.write(L, 'pve01', '/etc/network/interfaces', `auto lo\niface lo inet loopback\n\nauto bond0\niface bond0 inet manual\n\tbond-slaves nic2 nic3\n\tbond-miimon 100\n\tbond-mode 802.3ad\n\tbond-xmit-hash-policy layer3+4\n\nauto vmbr0\niface vmbr0 inet manual\n\tbridge-ports bond0\n\tbridge-stp off\n\tbridge-fd 0\n\tbridge-vlan-aware yes\n\tbridge-vids 2-4094\n\nauto vmbr0.10\niface vmbr0.10 inet static\n\taddress 10.10.0.11/24\n\tgateway 10.10.0.1\n\nauto nic1\niface nic1 inet static\n\taddress 10.99.0.11/24\n#corosync (lien dédié)\n`);
  FS.write(L, 'pve01', '/etc/pve/corosync.conf', `logging {\n  debug: off\n  to_syslog: yes\n}\n\nnodelist {\n  node {\n    name: pve01\n    nodeid: 1\n    quorum_votes: 1\n    ring0_addr: 10.99.0.11\n    ring1_addr: 10.10.0.11\n  }\n  node {\n    name: pve02\n    nodeid: 2\n    quorum_votes: 1\n    ring0_addr: 10.99.0.12\n    ring1_addr: 10.10.0.12\n  }\n  node {\n    name: pve03\n    nodeid: 3\n    quorum_votes: 1\n    ring0_addr: 10.99.0.13\n    ring1_addr: 10.10.0.13\n  }\n}\n\nquorum {\n  provider: corosync_votequorum\n}\n\ntotem {\n  cluster_name: aurora-pve\n  config_version: 3\n  interface {\n    linknumber: 0\n  }\n  interface {\n    linknumber: 1\n  }\n  ip_version: ipv4-6\n  link_mode: passive\n  secauth: on\n  version: 2\n}\n`);
  // Hyper-V : disque converti prêt à être raccroché, ISO d'installation
  const HV = L.hv.HV01;
  HV.dirs.push('D:\\Migration', 'D:\\ISO');
  HV.files['D:\\Migration\\SRV-RDS01.vhdx'] = { sizeGB: 120, guest: { os: 'windows', fw: 'efi', name: 'SRV-RDS01' } };
  HV.files['D:\\ISO\\fr-fr_windows_server_2025_x64_dvd.iso'] = { sizeGB: 6.1 };
  return L;
}

// =====================================================================================  préréglages des missions
function exportNas(L, name) {
  const v = L.vmw.vms.find(x => x.name === name), d = `/volume1/migration/${name}`;
  FS.mkdirp(L, 'nas', d);
  FS.write(L, 'nas', `${d}/${name}.ovf`, ovfXml(v), { ovf: v.moid, vmname: name, sizeG: 0 });
  v.disks.forEach((k, i) => FS.write(L, 'nas', `${d}/${name}-disk-${i}.vmdk`, '', { sizeG: k.thin ? Math.round(k.size * 0.55) : k.size, vmdk: { vm: v.moid, idx: i, size: k.size } }));
  FS.write(L, 'nas', `${d}/${name}.mf`, v.disks.map((k, i) => `SHA256(${name}-disk-${i}.vmdk)= ${hex(i + name.length * 17, 64)}`).concat([`SHA256(${name}.ovf)= ${hex(name.length * 3, 64)}`]).join('\n') + '\n');
}
VZ.exportNas = exportNas;
function ovfXml(v) {
  const files = v.disks.map((d, i) => `    <File ovf:href="${v.name}-disk-${i}.vmdk" ovf:id="file${i + 1}" ovf:size="${Math.round((d.thin ? d.size * 0.55 : d.size) * GiB)}"/>`).join('\n');
  const disks = v.disks.map((d, i) => `    <Disk ovf:capacity="${d.size}" ovf:capacityAllocationUnits="byte * 2^30" ovf:diskId="vmdisk${i + 1}" ovf:fileRef="file${i + 1}" ovf:format="http://www.vmware.com/interfaces/specifications/vmdk.html#streamOptimized"/>`).join('\n');
  const items = v.disks.map((d, i) => `      <Item><rasd:AddressOnParent>${i}</rasd:AddressOnParent><rasd:ElementName>Hard disk ${i + 1}</rasd:ElementName><rasd:HostResource>ovf:/disk/vmdisk${i + 1}</rasd:HostResource><rasd:InstanceID>${10 + i}</rasd:InstanceID><rasd:Parent>3</rasd:Parent><rasd:ResourceType>17</rasd:ResourceType></Item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Envelope xmlns="http://schemas.dmtf.org/ovf/envelope/1" xmlns:ovf="http://schemas.dmtf.org/ovf/envelope/1" xmlns:rasd="http://schemas.dmtf.org/wbem/wscim/1/cim-schema/2/CIM_ResourceAllocationSettingData" xmlns:vmw="http://www.vmware.com/schema/ovf">
  <References>
${files}
  </References>
  <DiskSection>
${disks}
  </DiskSection>
  <VirtualSystem ovf:id="${v.name}">
    <Name>${v.name}</Name>
    <OperatingSystemSection ovf:id="96" vmw:osType="${v.guestId}"/>
    <VirtualHardwareSection>
      <Item><rasd:ElementName>${v.cpu} virtual CPU(s)</rasd:ElementName><rasd:InstanceID>1</rasd:InstanceID><rasd:ResourceType>3</rasd:ResourceType><rasd:VirtualQuantity>${v.cpu}</rasd:VirtualQuantity></Item>
      <Item><rasd:AllocationUnits>byte * 2^20</rasd:AllocationUnits><rasd:ElementName>${v.mem}MB of memory</rasd:ElementName><rasd:InstanceID>2</rasd:InstanceID><rasd:ResourceType>4</rasd:ResourceType><rasd:VirtualQuantity>${v.mem}</rasd:VirtualQuantity></Item>
      <Item><rasd:ElementName>SCSI controller 0</rasd:ElementName><rasd:InstanceID>3</rasd:InstanceID><rasd:ResourceSubType>${v.scsi === 'pvscsi' ? 'VirtualSCSI' : 'lsilogicsas'}</rasd:ResourceSubType><rasd:ResourceType>6</rasd:ResourceType></Item>
${items}
      <Item><rasd:Connection>${v.net}</rasd:Connection><rasd:ElementName>Network adapter 1</rasd:ElementName><rasd:InstanceID>20</rasd:InstanceID><rasd:ResourceSubType>VmxNet3</rasd:ResourceSubType><rasd:ResourceType>10</rasd:ResourceType></Item>
      <vmw:Config ovf:required="false" vmw:key="firmware" vmw:value="${v.fw}"/>
    </VirtualHardwareSection>
  </VirtualSystem>
</Envelope>
`;
}
function nasStorage(L) { L.pve.storages.migration = { type: 'nfs', server: '10.20.0.40', export: '/volume1/migration', path: '/mnt/pve/migration', content: ['import', 'iso'], shared: true, totalG: 7450, options: 'vers=4.2' }; }
VZ.nasStorage = nasStorage;
// VM déjà migrées : métadonnées « invité » cohérentes avec leur source VMware
function migrated(L, id, node, src, conf, use) {
  const v = L.vmw.vms.find(x => x.name === src);
  const c0 = Object.assign({}, conf || {}), nod = c0._nodisk; delete c0._nodisk;
  const c = Object.assign({ name: src, memory: String(v.mem), cores: String(v.cpu), cpu: 'x86-64-v2-AES', ostype: v.win ? 'win10' : 'l26', scsihw: 'virtio-scsi-single', agent: 'enabled=1', net0: `virtio=${v.mac.toUpperCase()},bridge=vmbr0,tag=20`, boot: 'order=scsi0' }, c0);
  if (v.fw === 'efi' && !c.bios) c.bios = 'ovmf';
  const g = addVm(L, id, node, c, { status: 'running', up: 86400 * 6 });
  g.meta = { os: v.win ? 'windows' : 'linux', fw: v.fw, virtio: !v.win, agent: true, src };
  g.use = use;
  const gc = g.conf;
  if (!nod) v.disks.forEach((d, i) => { if (!gc['scsi' + i]) gc['scsi' + i] = alloc(L, 'ceph-vm', id, d.size) + `,discard=on,iothread=1,size=${d.size}G`; });
  if (gc.bios === 'ovmf' && !gc.efidisk0) gc.efidisk0 = alloc(L, 'ceph-vm', id, 0.001) + ',efitype=4m,pre-enrolled-keys=0,size=1M';
  v.power = 'poweredOff';
  return g;
}
function fleet(L) {
  // mission 4 : état après la première vague, reporté tel quel depuis VMware (surdimensionné)
  nasStorage(L);
  const list = [
    [101, 'pve01', 'srv-web01', { memory: '16384', cores: '4' }, { memPkG: 5, cpuPk: 12 }],
    [102, 'pve01', 'srv-web02', { memory: '16384', cores: '4' }, { memPkG: 5, cpuPk: 11 }],
    [103, 'pve02', 'srv-intranet01', { memory: '8192', cores: '2' }, { memPkG: 3, cpuPk: 9 }],
    [104, 'pve01', 'srv-pg01', { memory: '65536', cores: '16', cpu: 'host' }, { memPkG: 52, cpuPk: 41 }],
    [105, 'pve02', 'srv-pg02', { memory: '65536', cores: '16', cpu: 'host' }, { memPkG: 50, cpuPk: 35 }],
    [106, 'pve03', 'srv-mon01', { memory: '32768', cores: '8' }, { memPkG: 9, cpuPk: 20 }],
    [107, 'pve03', 'srv-gitlab01', { memory: '65536', cores: '8' }, { memPkG: 21, cpuPk: 23 }],
    [108, 'pve02', 'srv-ged01', { memory: '49152', cores: '8' }, { memPkG: 14, cpuPk: 14 }],
    [109, 'pve03', 'srv-elk01', { memory: '131072', cores: '32', cpu: 'host' }, { memPkG: 101, cpuPk: 38 }],
    [110, 'pve01', 'srv-build01', { memory: '65536', cores: '32' }, { memPkG: 18, cpuPk: 25 }],
    [111, 'pve02', 'srv-proxy01', { memory: '8192', cores: '2' }, { memPkG: 2, cpuPk: 6 }],
    [112, 'pve03', 'srv-bi01', { memory: '98304', cores: '24' }, { memPkG: 30, cpuPk: 17 }],
  ];
  list.forEach(([id, node, name, conf, use]) => {
    if (L.vmw.vms.some(v => v.name === name)) { migrated(L, id, node, name, conf, use); return; }
    const mac = `BC:24:11:${two((id % 256).toString(16)).toUpperCase()}:4E:${two(((id * 7) % 256).toString(16)).toUpperCase()}`;
    const g = addVm(L, id, node, Object.assign({ name, ostype: 'l26', scsihw: 'virtio-scsi-single', agent: 'enabled=1', cpu: 'x86-64-v2-AES', bios: 'ovmf', boot: 'order=scsi0', net0: `virtio=${mac},bridge=vmbr0,tag=20` }, conf), { status: 'running', up: 86400 * 6 });
    g.conf.scsi0 = alloc(L, 'ceph-vm', id, 100) + ',discard=on,iothread=1,size=100G';
    g.conf.efidisk0 = alloc(L, 'ceph-vm', id, 0.001) + ',efitype=4m,pre-enrolled-keys=1,size=1M';
    g.meta = { os: 'linux', fw: 'efi', virtio: true, agent: true }; g.use = use;
  });
  L.pve.nextId = 113;
}
function haBase(L) {
  // missions 6 et 8 : flotte redimensionnée (mission 4 faite), sans HA ni sauvegarde planifiée cohérente
  fleet(L);
  const sz = { 101: 8192, 102: 8192, 103: 4096, 106: 16384, 107: 32768, 108: 24576, 110: 32768, 111: 4096, 112: 49152 };
  for (const id in sz) guest(L, id).conf.memory = String(sz[id]);
  ['104', '105', '109'].forEach(id => { guest(L, id).conf.cpu = 'x86-64-v3'; });
  guest(L, 109).conf.numa = '1'; guest(L, 110).conf.cores = '16'; guest(L, 112).conf.cores = '12';
  // srv-intranet01 a été importé sur le stockage local du nœud : aucune bascule HA possible
  const g = guest(L, 103); const old = volOf(g.conf, 'scsi0'), oe = volOf(g.conf, 'efidisk0');
  L.pve.vols = L.pve.vols.filter(v => v.volid !== old && v.volid !== oe);
  g.conf.scsi0 = alloc(L, 'local-lvm', 103, 40) + ',discard=on,iothread=1,size=40G';
  g.conf.efidisk0 = alloc(L, 'local-lvm', 103, 0.004) + ',efitype=4m,pre-enrolled-keys=0,size=4M';
  guest(L, 102).node = 'pve01'; guest(L, 105).node = 'pve01';
  // srv-app02 (Windows Server 2019) migré en mission 5 : Windows doit rester sur des nœuds licenciés Datacenter
  const src = L.vmw.vms.find(v => v.name === 'srv-app02');
  const w = migrated(L, 131, 'pve03', 'srv-app02', { memory: '8192', cores: '4', ostype: 'win10', net0: `e1000e=${src.mac.toUpperCase()},bridge=vmbr0,tag=20`, boot: 'order=sata0', cpu: 'x86-64-v3', _nodisk: 1 }, { memPkG: 5, cpuPk: 22 });
  w.conf.sata0 = alloc(L, 'ceph-vm', 131, 60) + ',size=60G'; w.meta.virtio = false;
  L.pve.jobs.push({ id: 'backup-5d1e0a3c-9f21', schedule: '21:30', storage: 'pbs-aurora', vmid: '101,102,104,105', mode: 'snapshot', enabled: 1, 'prune-backups': 'keep-last=3', comment: 'Sauvegarde nocturne (à revoir)', 'notes-template': '{{guestname}}' });
  const lastNight = L.clock - 41280; // job de la veille, 21 h 32 à Paris
  L.pve.backups.push({ volid: 'pbs-aurora:backup/vm/104/' + isoZ(lastNight), vmid: 104, ctime: lastNight, sizeG: 580, notes: 'srv-pg01' });
  L.pve.nextId = 132;
}
const PRESET = {
  // Chronologie : M4 lundi 25 janvier (après la première vague de M5), M6 lundi 8 février, M7 lundi 1er mars, M8 vendredi 26 mars.
  4: L => { fleet(L); L.clock = T0 + 14 * 86400; },
  5: L => { nasStorage(L); L.pve.nextId = 130; L.clock = T0 + 11 * 3600; },
  6: L => { L.clock = T0 + 28 * 86400; haBase(L); },
  7: L => {
    L.clock = T0 + 49 * 86400;
    const H = L.hv.HV01;
    const sw = () => ({ name: 'vSwitch-Prod', type: 'External', set: true, nics: ['SLOT 3 Port 1', 'SLOT 3 Port 2'], mgmt: false });
    Object.values(L.hv).forEach(h => h.switches.push(sw()));
    const p1 = 'D:\\Hyper-V\\SRV-RDS01\\Virtual Hard Disks\\SRV-RDS01.vhdx', p2 = 'D:\\Hyper-V\\SRV-APP03\\Virtual Hard Disks\\SRV-APP03.vhdx';
    H.files[p1] = { sizeGB: 120 }; H.files[p2] = { sizeGB: 80 };
    H.vms.push(hvVm('SRV-RDS01', { state: 'Running', up: 86400 * 3, cpu: 8, mem: { start: 32768, dyn: false, min: 512, max: 1048576, buf: 20 }, hdds: [{ path: p1, num: 0, sizeGB: 120 }], nics: [{ name: 'Network Adapter', sw: 'vSwitch-Prod', vlan: 20, mac: '00155D0A1401' }], tpm: true, kp: true, ck: 'ProductionOnly', autoStop: 'ShutDown', autoStart: 'Start', guest: { os: 'windows', fw: 'efi' } }));
    H.vms.push(hvVm('SRV-APP03', { state: 'Running', up: 86400 * 3, cpu: 4, mem: { start: 8192, dyn: false, min: 512, max: 1048576, buf: 20 }, hdds: [{ path: p2, num: 0, sizeGB: 80 }], nics: [{ name: 'Network Adapter', sw: 'vSwitch-Prod', vlan: 20, mac: '00155D0A1402' }], ck: 'ProductionOnly', autoStop: 'ShutDown', guest: { os: 'windows', fw: 'efi' } }));
    L.hv.HV02.dirs.push('D:\\Hyper-V'); L.hv['HV-DR01'].dirs.push('D:\\Hyper-V');
  },
  8: L => {
    L.clock = Date.UTC(2027, 2, 26, 21, 0, 0) / 1000; // vendredi 26 mars 2027, 22 h à Paris
    haBase(L);
    // état atteint en mission 6 : disques partagés, HA, règles, sauvegarde corrigée
    const P = L.pve, g = guest(L, 103);
    [volOf(g.conf, 'scsi0'), volOf(g.conf, 'efidisk0')].forEach(o => { P.vols = P.vols.filter(v => v.volid !== o); });
    g.conf.scsi0 = alloc(L, 'ceph-vm', 103, 40) + ',discard=on,iothread=1,size=40G';
    g.conf.efidisk0 = alloc(L, 'ceph-vm', 103, 0.001) + ',efitype=4m,pre-enrolled-keys=0,size=1M';
    guest(L, 102).node = 'pve02'; guest(L, 105).node = 'pve02'; guest(L, 131).node = 'pve02';
    [101, 102, 103, 104, 105, 106, 107, 109, 131].forEach(id => { P.ha.res['vm:' + id] = { state: 'started', max_restart: 1, max_relocate: 1 }; });
    P.ha.rules['sep-web'] = { type: 'resource-affinity', affinity: 'negative', resources: ['vm:101', 'vm:102'] };
    P.ha.rules['sep-pg'] = { type: 'resource-affinity', affinity: 'negative', resources: ['vm:104', 'vm:105'] };
    P.ha.rules['windows-licence'] = { type: 'node-affinity', resources: ['vm:131'], nodes: { pve01: 1, pve02: 1 }, strict: 1 };
    P.jobs[0].vmid = '101,102,103,104,105,106,107,108,109,131'; P.jobs[0]['prune-backups'] = 'keep-daily=7,keep-monthly=6,keep-weekly=4'; P.jobs[0].comment = 'Sauvegarde nocturne';
    const erp = L.vmw.vms.find(v => v.name === 'srv-erp01'); erp.cpu = 8; erp.mem = 32768; erp.snaps = [];
    P.nodes.pve03.alert = 'SMART nvme2n1 (osd.11) : « Media and Data Integrity Errors: 37 » — remplacement du disque ce soir';
    P.nextId = 140;
  },
};
function createLab(spec) {
  const L = world();
  L.n = (spec && spec.n) || 0;
  L.spec = { id: spec && spec.id, n: L.n, routers: Object.keys((spec && spec.routers) || {}) };
  if (PRESET[L.n]) PRESET[L.n](L);
  L.ev = []; L.seen = {}; L.ui = {}; L.R = {};
  return L;
}
function snapshot(L) { const R = L.R; L.R = {}; const s = JSON.stringify(L); L.R = R; return s; }
function restore(spec, snap) {
  try { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || !L.pve || !L.vmw || !L.hv) return createLab(spec); L.R = {}; return L; }
  catch (e) { return createLab(spec); }
}
VZ.createLab = createLab; VZ.snapshot = snapshot; VZ.restore = restore; VZ.T0 = T0; VZ.world = world;

// =====================================================================================  assistants pour les objectifs (labs.js, story.js)
VZ.api = {
  ev: (L, t, f) => (L.ev || []).some(e => e.t === t && (!f || f(e))),
  vm: (L, name) => L.vmw.vms.find(v => v.name === name) || null,
  g: (L, id) => guest(L, id),
  boot: (L, id) => bootState(L, guest(L, id)),
  capa: L => capa(L),
  ha: (L, id) => haOf(L, id),
  shared: (L, id) => { const g = guest(L, id); return !!g && sharedOnly(L, g); },
  hv: (L, name, host) => hvFind(L, name, host)[1],
  hvHost: (L, name) => hvFind(L, name)[0],
  hvBoot: (L, name) => { const [h, v] = hvFind(L, name); return v ? hvBoot(L.hv[h], v) : { st: 'absent' }; },
  file: (L, host, p) => FS.read(L, host, p),
  prop: parseProp, netModel, netMac, diskKeys, volOf, storeOfVol, memOf, cpusOf,
};

// =====================================================================================  outils Proxmox VE (qm, pct, pvesm, pvesh, pvecm, pveam, ha-manager, vzdump, ceph)
// Chaque outil reçoit ctx = { L, node, ev(e) } et argv ; il retourne { out, code }. Sorties et erreurs reprennent
// celles de Proxmox VE 9 (messages en anglais, codes 400/500 de l'API pour les erreurs de paramètres).
const T = VZ.tools = {};
const OK = (out, extra) => Object.assign({ out: out == null ? '' : String(out), code: 0 }, extra || {});
const KO = (out, code) => ({ out: String(out), code: code == null ? 255 : code });
function popts(argv, flags) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (/^--?[a-z]/i.test(a)) {
      let k = a.replace(/^--?/, ''), v; const j = k.indexOf('=');
      if (j > 0) { v = k.slice(j + 1); k = k.slice(0, j); }
      else if ((flags || []).includes(k)) v = (i + 1 < argv.length && /^(0|1|true|false)$/.test(argv[i + 1])) ? argv[++i] : '1';
      else if (i + 1 < argv.length) v = argv[++i];
      else { o._missing = k; continue; }
      o[k] = v;
    } else o._.push(a);
  }
  return o;
}
VZ.popts = popts;
const usage = { create: 'qm create <vmid> [OPTIONS]', set: 'qm set <vmid> [OPTIONS]', importovf: 'qm importovf <vmid> <manifest> <storage> [OPTIONS]', 'disk import': 'qm disk import <vmid> <source> <storage> [OPTIONS]', migrate: 'qm migrate <vmid> <target> [OPTIONS]', 'disk move': 'qm disk move <vmid> <disk> [<storage>] [OPTIONS]', pctcreate: 'pct create <vmid> <ostemplate> [OPTIONS]' };
const bad = (lines, u) => KO(`400 Parameter verification failed.\n${lines.join('\n')}\n\n${u}`);
const notConf = (ctx, id, kind) => KO(`Configuration file 'nodes/${ctx.node}/${kind || 'qemu-server'}/${id}.conf' does not exist`, 2);
const CPU_TYPES = ['host', 'kvm64', 'qemu64', 'x86-64-v2', 'x86-64-v2-AES', 'x86-64-v3', 'x86-64-v4', 'EPYC-Genoa', 'EPYC-Milan', 'EPYC-Rome', 'Cascadelake-Server', 'Icelake-Server', 'SapphireRapids', 'Skylake-Server'];
const OSTYPES = ['other', 'wxp', 'w2k', 'w2k3', 'w2k8', 'wvista', 'win7', 'win8', 'win10', 'win11', 'l24', 'l26', 'solaris'];
const SCSIHW = ['lsi', 'lsi53c810', 'virtio-scsi-pci', 'virtio-scsi-single', 'megasas', 'pvscsi'];
const QM_KEYS = ['name', 'memory', 'balloon', 'shares', 'cores', 'sockets', 'vcpus', 'cpu', 'cpuunits', 'cpulimit', 'numa', 'ostype', 'scsihw', 'bios', 'machine', 'boot', 'agent', 'onboot', 'startup', 'description', 'tags', 'protection', 'tablet', 'vga', 'efidisk0', 'tpmstate0', 'hotplug', 'serial0', 'kvm', 'acpi', 'localtime', 'smbios1', 'vmgenid'];
VZ.CPU_TYPES = CPU_TYPES; VZ.OSTYPES = OSTYPES; VZ.SCSIHW = SCSIHW; VZ.QM_KEYS = QM_KEYS;
const isDiskKey = k => /^(scsi|sata|ide|virtio)\d+$/.test(k);
const isNetKey = k => /^net\d+$/.test(k);
function sortedConf(conf) { return Object.keys(conf).sort().map(k => `${k}: ${conf[k]}`).join('\n'); }
VZ.sortedConf = sortedConf;
function stamp(L) { return iso(L.clock, true); }
function tick(L, s) { L.clock += s; }
function randMac(L, id) { const h = hex(id * 13 + Object.keys(L.pve.guests).length * 7 + (L.clock % 997), 6).toUpperCase(); return `BC:24:11:${h.slice(0, 2)}:${h.slice(2, 4)}:${h.slice(4, 6)}`; }

// --- validation et application d'une option de configuration qm
function checkOpt(L, ctx, id, k, v, errs) {
  const P = L.pve;
  if (k === 'memory' || k === 'balloon' || k === 'cores' || k === 'sockets' || k === 'cpuunits') {
    if (!/^\d+$/.test(v)) { errs.push(`${k}: type check ('integer') failed - got '${v}'`); return; }
    if (k === 'memory' && +v < 16) errs.push(`memory: value must have a minimum value of 16`);
    if (k === 'cores' && (+v < 1 || +v > 1024)) errs.push(`cores: value must have a minimum value of 1`);
    if (k === 'cpuunits' && (+v < 1 || +v > 262144)) errs.push(`cpuunits: value must have a maximum value of 262144`);
    return;
  }
  if (k === 'cpu') { const t = v.split(',')[0].replace(/^cputype=/, ''); if (!CPU_TYPES.includes(t)) errs.push(`cpu: value '${t}' does not have a value in the enumeration '${CPU_TYPES.slice(0, 10).join(', ')}, ...'`); return; }
  if (k === 'ostype' && !OSTYPES.includes(v)) { errs.push(`ostype: value '${v}' does not have a value in the enumeration '${OSTYPES.join(', ')}'`); return; }
  if (k === 'scsihw' && !SCSIHW.includes(v)) { errs.push(`scsihw: value '${v}' does not have a value in the enumeration '${SCSIHW.join(', ')}'`); return; }
  if (k === 'bios' && !['seabios', 'ovmf'].includes(v)) { errs.push(`bios: value '${v}' does not have a value in the enumeration 'seabios, ovmf'`); return; }
  if (k === 'numa' || k === 'onboot' || k === 'protection') { if (!/^[01]$/.test(v)) errs.push(`${k}: type check ('boolean') failed - got '${v}'`); return; }
  if (k === 'agent' && !/^(0|1|enabled=[01])(,.*)?$/.test(v)) { errs.push(`agent: invalid format - format error\nagent.enabled: type check ('boolean') failed - got '${v}'`); return; }
  if (isNetKey(k)) { const o = parseProp(v); if (!o._ || !NIC_MODELS.includes(o._)) errs.push(`${k}: invalid format - format error\n${k}.model: property is missing and it is not optional`); else if (o.bridge && !/^vmbr\d+$/.test(o.bridge)) errs.push(`${k}: invalid format - bridge '${o.bridge}' does not exist`); else if (o.tag && !/^\d+$/.test(o.tag)) errs.push(`${k}: invalid format - format error\n${k}.tag: type check ('integer') failed - got '${o.tag}'`); else if (o.mac && !/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/i.test(o.mac)) errs.push(`${k}: invalid format - format error\n${k}.macaddr: value does not match the regex pattern`); return; }
  if (isDiskKey(k) || k === 'efidisk0' || k === 'tpmstate0') {
    const vol = v.split(',')[0];
    if (/media=cdrom/.test(v)) { if (vol !== 'none' && vol !== 'cdrom') { const [s, rest] = vol.split(':'); if (!P.storages[s]) errs.push(`${k}: storage '${s}' does not exist`); else if (!rest || !isoExists(L, s, rest)) errs.push(`${k}: volume '${vol}' does not exist`); } return; }
    const m = vol.match(/^([\w-]+):(.+)$/);
    if (!m) { errs.push(`${k}: invalid format - format error\n${k}.file: property is missing and it is not optional`); return; }
    const S = P.storages[m[1]];
    if (!S) { errs.push(`${k}: storage '${m[1]}' does not exist`); return; }
    if (/^\d+(\.\d+)?$/.test(m[2])) { if (!S.content.includes('images')) errs.push(`${k}: storage '${m[1]}' does not support vm images`); return; }
    if (!P.vols.some(x => x.volid === vol)) errs.push(`${k}: unable to parse volume ID '${vol}'`);
    else { const own = P.vols.find(x => x.volid === vol).vmid; if (own !== +id) errs.push(`${k}: volume '${vol}' is owned by VM ${own}`); }
    return;
  }
  if (k === 'boot') { const ord = (parseProp(v).order || ''); if (!/^order=/.test(v) && !/^[cdn]+$/.test(v)) errs.push(`boot: invalid format - format error\nboot.legacy: value does not match the regex pattern`); else if (ord && ord.split(';').some(x => !/^(scsi|sata|ide|virtio|net)\d+$/.test(x))) errs.push(`boot: invalid format - format error\nboot.order: invalid format - invalid boot device '${ord.split(';').find(x => !/^(scsi|sata|ide|virtio|net)\d+$/.test(x))}'`); return; }
  if (!QM_KEYS.includes(k) && !isDiskKey(k) && !isNetKey(k) && !/^unused\d+$/.test(k)) errs.push(`${k}: property is not defined in schema and the schema does not allow additional properties`);
}
function isoExists(L, s, rest) {
  const S = L.pve.storages[s]; if (!S) return false;
  const name = rest.replace(/^iso\//, '');
  if (S.type === 'nfs') return !!FS.get(L, 'pve01', `/mnt/pve/${s}/template/iso/${name}`);
  if (s === 'local') return !!FS.get(L, 'pve01', `/var/lib/vz/template/iso/${name}`);
  return false;
}
// applique une valeur (allocation de disque « stockage:taille », rattachement d'un volume inutilisé, MAC auto)
function applyOpt(L, g, k, v) {
  const P = L.pve;
  if (isNetKey(k)) { const o = parseProp(v), parts = v.split(','); parts[0] = `${o._}=${o.mac ? o.mac.toUpperCase() : randMac(L, g.vmid)}`; return parts.join(','); }
  if (isDiskKey(k) || k === 'efidisk0' || k === 'tpmstate0') {
    const parts = v.split(','), vol = parts[0], m = vol.match(/^([\w-]+):(\d+(?:\.\d+)?)$/);
    if (m && !/media=cdrom/.test(v)) {
      const size = k === 'efidisk0' ? 0.001 : k === 'tpmstate0' ? 0.004 : +m[2];
      const volid = alloc(L, m[1], g.vmid, size);
      const sz = k === 'efidisk0' ? (P.storages[m[1]].type === 'lvmthin' ? '4M' : '1M') : k === 'tpmstate0' ? '4M' : `${+m[2]}G`;
      return [volid].concat(parts.slice(1)).concat([`size=${sz}`]).join(',');
    }
    if (!/media=cdrom/.test(v)) {
      for (const u of Object.keys(g.conf).filter(x => /^unused\d+$/.test(x))) if (g.conf[u] === vol) delete g.conf[u];
      if (!/size=/.test(v)) return v + `,size=${volSize(L, vol)}G`;
    }
  }
  return v;
}
const HOT = k => isNetKey(k) || isDiskKey(k) || ['name', 'description', 'tags', 'onboot', 'startup', 'protection', 'agent', 'boot', 'cpuunits', 'cpulimit', 'balloon'].includes(k);
function applyPending(g) { for (const k in g.pending) { if (g.pending[k] === null) delete g.conf[k]; else g.conf[k] = g.pending[k]; } g.pending = {}; }
VZ.applyPending = applyPending;
const NOT_OPTS = ['_', 'delete', 'revert', 'skiplock', 'digest', '_missing', 'force', 'noborder', 'noheader', 'output-format'];
function qmSet(ctx, g, o, verb) {
  const L = ctx.L, errs = [], keys = Object.keys(o).filter(k => !NOT_OPTS.includes(k) && o[k] !== undefined);
  for (const k of keys) checkOpt(L, ctx, g.vmid, k, String(o[k]), errs);
  if (o.delete) o.delete.split(/[,;\s]+/).forEach(k => { if (!(k in g.conf) && !(k in g.pending)) errs.push(`delete: unable to delete '${k}' - no such option`); });
  if (errs.length) return bad(errs, usage[verb] || usage.set);
  const shown = [];
  for (const k of keys) {
    const v = applyOpt(L, g, k, String(o[k]));
    if (g.status === 'running' && !HOT(k) && g.conf[k] !== v) g.pending[k] = v; else { g.conf[k] = v; delete g.pending[k]; }
    shown.push(`-${k} ${o[k]}`);
  }
  if (o.delete) o.delete.split(/[,;\s]+/).forEach(k => {
    if (/^unused\d+$/.test(k)) { const vol = g.conf[k]; L.pve.vols = L.pve.vols.filter(x => x.volid !== vol); delete g.conf[k]; }
    else if (g.status === 'running' && !HOT(k)) g.pending[k] = null; else delete g.conf[k];
    shown.push(`-delete ${k}`);
  });
  return OK(verb === 'create' ? '' : `update VM ${g.vmid}: ${shown.join(' ')}`);
}
VZ.qmSet = qmSet;
function pveGuestCheck(ctx, id, type) {
  const g = guest(ctx.L, id);
  if (!/^\d+$/.test(String(id))) return [null, bad([`vmid: type check ('integer') failed - got '${id == null ? '' : id}'`], type === 'lxc' ? 'pct <command> <vmid>' : 'qm <command> <vmid>')];
  if (!g || g.type !== (type || 'qemu') || g.node !== ctx.node) return [null, notConf(ctx, id, type === 'lxc' ? 'lxc' : 'qemu-server')];
  return [g, null];
}
function startGuest(L, g) { applyPending(g); g.status = 'running'; g.up = 1; tick(L, 4); }
VZ.startGuest = startGuest;
function haReq(ctx, g, what, target) {
  const H = haOf(ctx.L, g.vmid); if (!H) return null;
  if (what === 'start') { H.state = 'started'; startGuest(ctx.L, g); return OK(`Requesting HA start for VM ${g.vmid}`); }
  if (what === 'stop') { H.state = 'stopped'; g.status = 'stopped'; return OK(`Requesting HA stop for VM ${g.vmid}`); }
  if (what === 'migrate') { g.node = target; tick(ctx.L, 15); return OK(`Requesting HA migration for VM ${g.vmid} to node ${target}`); }
  return null;
}
function bootDiskOf(g) { const ord = (parseProp(g.conf.boot || '').order || '').split(';').filter(Boolean); for (const k of ord.concat(diskKeys(g.conf))) if (g.conf[k] && !/media=cdrom/.test(g.conf[k])) return k; return null; }
function volSizeFromConf(L, s) { const m = String(s).match(/size=(\d+(?:\.\d+)?)([GMT])/); if (m) return m[2] === 'G' ? +m[1] : m[2] === 'T' ? +m[1] * 1024 : +m[1] / 1024; return volSize(L, String(s).split(',')[0]); }
VZ.volSizeFromConf = volSizeFromConf;

T.qm = (ctx, argv) => {
  const L = ctx.L, P = L.pve, sub = argv[0], rest = argv.slice(1);
  if (!sub || sub === 'help') return OK('USAGE: qm <COMMAND> [ARGS] [OPTIONS]\n\n       qm config <vmid> [OPTIONS]\n       qm create <vmid> [OPTIONS]\n       qm delsnapshot <vmid> <snapname> [OPTIONS]\n       qm destroy <vmid> [OPTIONS]\n       qm disk import <vmid> <source> <storage> [OPTIONS]\n       qm disk move <vmid> <disk> [<storage>] [OPTIONS]\n       qm disk resize <vmid> <disk> <size> [OPTIONS]\n       qm guest cmd <vmid> <command>\n       qm importovf <vmid> <manifest> <storage> [OPTIONS]\n       qm list  [OPTIONS]\n       qm listsnapshot <vmid>\n       qm migrate <vmid> <target> [OPTIONS]\n       qm pending <vmid>\n       qm reboot <vmid> [OPTIONS]\n       qm set <vmid> [OPTIONS]\n       qm shutdown <vmid> [OPTIONS]\n       qm snapshot <vmid> <snapname> [OPTIONS]\n       qm start <vmid> [OPTIONS]\n       qm status <vmid> [OPTIONS]\n       qm stop <vmid> [OPTIONS]\n\n       qm help [<extra-args>] [OPTIONS]');
  if (sub === 'list') {
    const rows = Object.values(P.guests).filter(g => g.type === 'qemu' && g.node === ctx.node).sort((a, b) => a.vmid - b.vmid);
    return OK(`      VMID NAME                 STATUS     MEM(MB)    BOOTDISK(GB) PID       \n` + rows.map(g => { const d = bootDiskOf(g); return `${lpad(g.vmid, 10)} ${pad(g.conf.name, 20)} ${pad(g.status, 10)} ${pad(g.conf.memory, 10)} ${lpad(d ? volSizeFromConf(L, g.conf[d]).toFixed(2) : '0.00', 12)} ${pad(g.status === 'running' ? 4100 + g.vmid * 7 : 0, 10)}`; }).join('\n'));
  }
  if (sub === 'create') {
    const o = popts(rest, ['start']); const id = o._[0];
    if (o._missing || !id) return KO(`400 not enough arguments\n${usage.create}`);
    if (!/^\d+$/.test(id) || +id < 100) return bad([`vmid: value must have a minimum value of 100`], usage.create);
    if (guest(L, id)) return KO(`unable to create VM ${id} - VM ${id} already exists on node '${guest(L, id).node}'`);
    const start = o.start === '1'; delete o.start;
    const g = addVm(L, +id, ctx.node, {}, { status: 'stopped' });
    g.conf = { name: 'VM' + id, memory: '2048', cores: '1', sockets: '1', smbios1: g.conf.smbios1, vmgenid: g.conf.vmgenid, meta: `creation-qemu=10.1.2,ctime=${L.clock}` };
    const r = qmSet(ctx, g, o, 'create');
    if (r.code) { delete P.guests[id]; P.vols = P.vols.filter(x => x.vmid !== +id); return r; }
    if (!('scsihw' in o) && Object.keys(g.conf).some(k => /^scsi\d/.test(k))) g.conf.scsihw = 'lsi';
    ctx.ev({ t: 'qm-create', id: +id }); tick(L, 2);
    if (start) startGuest(L, g);
    return OK('');
  }
  if (sub === 'config' || sub === 'pending' || sub === 'status' || sub === 'listsnapshot') {
    const o = popts(rest, ['current', 'verbose']); const [g, e] = pveGuestCheck(ctx, o._[0]); if (e) return e;
    ctx.ev({ t: 'qm-' + sub, id: g.vmid });
    if (sub === 'config') { const c = Object.assign({}, g.conf); if (o.current !== '1') for (const k in g.pending) { if (g.pending[k] === null) delete c[k]; else c[k] = g.pending[k]; } return OK(sortedConf(c)); }
    if (sub === 'pending') {
      const keys = [...new Set(Object.keys(g.conf).concat(Object.keys(g.pending)))].sort(); const out = [];
      for (const k of keys) { if (k in g.pending) { if (g.pending[k] === null) out.push(`del ${k}: ${g.conf[k]}`); else { if (k in g.conf) out.push(`cur ${k}: ${g.conf[k]}`); out.push(`new ${k}: ${g.pending[k]}`); } } else out.push(`cur ${k}: ${g.conf[k]}`); }
      return OK(out.join('\n'));
    }
    if (sub === 'listsnapshot') return OK(g.snaps.map((s, i) => `${'  '.repeat(i)}\`-> ${pad(s.name, 24)} ${iso(s.t, true)}     ${s.desc || 'no-description'}`).concat([`${'  '.repeat(g.snaps.length)}\`-> current                                              You are here!`]).join('\n'));
    if (o.verbose !== '1') return OK(`status: ${g.status}`);
    const run = g.status === 'running';
    return OK(`balloon: ${(+g.conf.memory) * 1048576}\ncpus: ${cpusOf(g)}\ndisk: 0\ndiskread: ${run ? 1834201088 : 0}\nmaxdisk: ${Math.round(volSizeFromConf(L, g.conf[bootDiskOf(g)] || '') * GiB)}\nmaxmem: ${(+g.conf.memory) * 1048576}\nname: ${g.conf.name}\n${run ? `pid: ${4100 + g.vmid * 7}\n` : ''}qmpstatus: ${g.status}\n${run ? `running-machine: ${g.conf.machine || 'pc-i440fx-10.1+pve0'}\nrunning-qemu: 10.1.2\n` : ''}status: ${g.status}\nuptime: ${run ? g.up * 37 : 0}\nvmid: ${g.vmid}`);
  }
  if (sub === 'set') {
    const o = popts(rest); if (o._missing) return KO(`400 not enough arguments\n${usage.set}`);
    const [g, e] = pveGuestCheck(ctx, o._[0]); if (e) return e;
    const r = qmSet(ctx, g, o, 'set'); if (!r.code) { ctx.ev({ t: 'qm-set', id: g.vmid }); tick(L, 1); } return r;
  }
  if (sub === 'start') {
    const [g, e] = pveGuestCheck(ctx, rest[0]); if (e) return e;
    if (g.status === 'running') return KO(`VM ${g.vmid} already running`);
    const h = haReq(ctx, g, 'start'); if (h) return h;
    startGuest(L, g); ctx.ev({ t: 'qm-start', id: g.vmid });
    return OK(g.conf.bios === 'ovmf' && !g.conf.efidisk0 ? 'WARN: no efidisk configured! Using temporary efivars disk.\nTASK WARNINGS: 1' : '');
  }
  if (sub === 'stop' || sub === 'shutdown' || sub === 'reboot') {
    const o = popts(rest, ['skiplock', 'forceStop']); const [g, e] = pveGuestCheck(ctx, o._[0]); if (e) return e;
    if (g.status !== 'running') return KO(`VM ${g.vmid} not running`);
    if (sub !== 'reboot') { const h = haReq(ctx, g, 'stop'); if (h) return h; }
    const b = bootState(L, g).st;
    if (sub !== 'stop' && b !== 'ok' && b !== 'installer' && o.forceStop !== '1') { tick(L, 180); return KO(`VM quit/powerdown failed - got timeout`); }
    tick(L, sub === 'stop' ? 1 : 25);
    if (sub === 'reboot') { applyPending(g); g.up = 1; ctx.ev({ t: 'qm-reboot', id: g.vmid }); return OK(''); }
    g.status = 'stopped'; ctx.ev({ t: 'qm-' + sub, id: g.vmid }); return OK('');
  }
  if (sub === 'guest' || sub === 'agent') {
    if (sub === 'guest' && rest[0] !== 'cmd') return KO(`400 unknown command 'qm guest ${rest[0] || ''}'\nqm guest cmd <vmid> <command>`);
    const a = sub === 'guest' ? rest.slice(1) : rest;
    const [g, e] = pveGuestCheck(ctx, a[0]); if (e) return e;
    const cmd = a[1]; if (!cmd) return KO('400 not enough arguments\nqm guest cmd <vmid> <command>');
    if (g.status !== 'running') return KO(`VM ${g.vmid} is not running`);
    if (!/(^|,)enabled=1|^1$/.test(String(g.conf.agent || ''))) return KO('No QEMU guest agent configured');
    const b = bootState(L, g);
    if (b.st !== 'ok' || !b.agent) return KO('QEMU guest agent is not running');
    ctx.ev({ t: 'qga', id: g.vmid, cmd });
    const m = g.meta, win = m.os === 'windows';
    if (cmd === 'ping') return OK('');
    if (cmd === 'get-host-name') return OK(`{\n   "host-name" : "${g.conf.name}"\n}`);
    if (cmd === 'get-osinfo') return OK(win ? `{\n   "id" : "mswindows",\n   "kernel-release" : "17763",\n   "kernel-version" : "10.0",\n   "machine" : "x86_64",\n   "name" : "Microsoft Windows",\n   "pretty-name" : "Windows Server 2019 Standard",\n   "variant" : "server",\n   "variant-id" : "server",\n   "version" : "Microsoft Windows Server 2019",\n   "version-id" : "2019"\n}` : `{\n   "id" : "debian",\n   "kernel-release" : "6.1.0-28-amd64",\n   "kernel-version" : "#1 SMP PREEMPT_DYNAMIC Debian 6.1.119-1 (2024-11-22)",\n   "machine" : "x86_64",\n   "name" : "Debian GNU/Linux",\n   "pretty-name" : "Debian GNU/Linux 12 (bookworm)",\n   "version" : "12 (bookworm)",\n   "version-id" : "12"\n}`);
    if (cmd === 'network-get-interfaces') {
      const src = L.vmw.vms.find(v => v.name === m.src || v.name === g.conf.name); const ip = src ? src.ip : '10.20.0.' + (g.vmid % 200); const mac = (netMac(g.conf.net0 || '') || '').toLowerCase();
      return OK(`[\n   {\n      "hardware-address" : "00:00:00:00:00:00",\n      "ip-addresses" : [ { "ip-address" : "127.0.0.1", "ip-address-type" : "ipv4", "prefix" : 8 } ],\n      "name" : "${win ? 'Loopback Pseudo-Interface 1' : 'lo'}"\n   },\n   {\n      "hardware-address" : "${mac}",\n      "ip-addresses" : [ ${b.net ? `{ "ip-address" : "${ip}", "ip-address-type" : "ipv4", "prefix" : 24 }` : `{ "ip-address" : "169.254.12.7", "ip-address-type" : "ipv4", "prefix" : 16 }`} ],\n      "name" : "${win ? 'Ethernet0' : 'ens18'}"\n   }\n]`);
    }
    if (cmd === 'fsfreeze-status') return OK('thawed');
    return KO(`400 Parameter verification failed.\ncommand: value '${cmd}' does not have a value in the enumeration 'fsfreeze-freeze, fsfreeze-status, fsfreeze-thaw, fstrim, get-fsinfo, get-host-name, get-memory-block-info, get-memory-blocks, get-osinfo, get-time, get-timezone, get-users, get-vcpus, info, network-get-interfaces, ping, shutdown, suspend-disk, suspend-hybrid, suspend-ram'`);
  }
  if (sub === 'importovf') {
    const o = popts(rest, ['dryrun']); const [id, man, store] = o._;
    if (!id || !man || !store) return KO(`400 not enough arguments\n${usage.importovf}`);
    if (guest(L, id)) return KO(`import failed - config file already exists: '/etc/pve/qemu-server/${id}.conf'`);
    const f = FS.get(L, ctx.node, norm(man, '/root'));
    if (!f || !f.ovf) return KO(`Error: ${man} does not exist or is not an OVF manifest\nimport failed - failed to parse OVF file '${man}'`);
    if (!P.storages[store]) return bad([`storage: storage '${store}' does not exist`], usage.importovf);
    if (!P.storages[store].content.includes('images')) return KO(`import failed - storage '${store}' does not support vm images`);
    const v = L.vmw.vms.find(x => x.moid === f.ovf || x.name === f.ovf);
    if (o.dryrun === '1') return OK(`{\n   "disks" : [\n${v.disks.map((d, i) => `      {\n         "backing_file" : "${norm(man, '/root').replace(/[^/]+$/, '')}${v.name}-disk-${i}.vmdk",\n         "disk_address" : "scsi${i}",\n         "virtual_size" : ${d.size * GiB}\n      }`).join(',\n')}\n   ],\n   "qm" : {\n      "cores" : "${v.cpu}",\n      "memory" : "${v.mem}",\n      "name" : "${v.name}"\n   }\n}`);
    const g = addVm(L, +id, ctx.node, {}, { status: 'stopped' });
    g.conf = { name: f.vmname || v.name, memory: String(v.mem), cores: String(v.cpu), sockets: '1', smbios1: g.conf.smbios1, vmgenid: g.conf.vmgenid, meta: `creation-qemu=10.1.2,ctime=${L.clock}` };
    const out = [];
    v.disks.forEach((d, i) => {
      const volid = alloc(L, store, id, d.size); g.conf['scsi' + i] = `${volid},size=${d.size}G`;
      out.push(`  transferred 0.0 B of ${d.size}.0 GiB (0.00%)`, `  transferred ${(d.size / 2).toFixed(1)} GiB of ${d.size}.0 GiB (50.00%)`, `  transferred ${d.size}.0 GiB of ${d.size}.0 GiB (100.00%)`);
      tick(L, Math.round(d.size / 2));
    });
    g.conf.boot = 'order=scsi0'; g.conf.scsihw = 'lsi';
    g.meta = { os: v.win ? 'windows' : 'linux', fw: v.fw, virtio: !v.win, agent: !!v.qga, src: f.vmname || v.name };
    g.use = { memPkG: v.memPk, cpuPk: v.cpuPk };
    ctx.ev({ t: 'importovf', id: +id, src: v.name, store });
    return OK(out.join('\n'));
  }
  if (sub === 'disk' || sub === 'importdisk') {
    const op = sub === 'importdisk' ? 'import' : rest[0], a = sub === 'importdisk' ? rest : rest.slice(1);
    if (op === 'import') {
      const o = popts(a); const [id, src, store] = o._;
      if (!id || !src || !store) return KO(`400 not enough arguments\n${usage['disk import']}`);
      const [g, e] = pveGuestCheck(ctx, id); if (e) return e;
      const f = FS.get(L, ctx.node, norm(src, '/root'));
      if (!f || f.dir) return KO(`import-from: source '${src}' does not exist or is not a regular file\nimport failed - unable to parse image '${src}'`);
      if (!P.storages[store]) return bad([`storage: storage '${store}' does not exist`], usage['disk import']);
      if (!P.storages[store].content.includes('images')) return KO(`import failed - storage '${store}' does not support vm images`);
      const size = f.vmdk ? f.vmdk.size : Math.max(1, Math.round(f.sizeG || 1));
      const volid = alloc(L, store, id, size);
      let u = 0; while (g.conf['unused' + u]) u++;
      g.conf['unused' + u] = volid; tick(L, Math.round(size / 2));
      if (f.vmdk && f.vmdk.idx === 0) { const v = L.vmw.vms.find(x => x.moid === f.vmdk.vm || x.name === f.vmdk.vm); if (v) { g.meta = { os: v.win ? 'windows' : 'linux', fw: v.fw, virtio: !v.win, agent: !!v.qga, src: v.name }; g.use = { memPkG: v.memPk, cpuPk: v.cpuPk }; } }
      ctx.ev({ t: 'disk-import', id: g.vmid, volid });
      return OK(`importing disk '${norm(src, '/root')}' to VM ${g.vmid} ...\ntransferred 0.0 B of ${size}.0 GiB (0.00%)\ntransferred ${(size / 2).toFixed(1)} GiB of ${size}.0 GiB (50.00%)\ntransferred ${size}.0 GiB of ${size}.0 GiB (100.00%)\nunused${u}: successfully imported disk '${volid}'`);
    }
    if (op === 'move') {
      const o = popts(a); const [id, disk, store] = o._;
      if (!id || !disk || !store) return KO(`400 not enough arguments\n${usage['disk move']}`);
      const [g, e] = pveGuestCheck(ctx, id); if (e) return e;
      if (!g.conf[disk] || !(isDiskKey(disk) || disk === 'efidisk0')) return KO(`disk '${disk}' does not exist`);
      if (!P.storages[store]) return bad([`storage: storage '${store}' does not exist`], usage['disk move']);
      const old = volOf(g.conf, disk); if (storeOfVol(old) === store) return KO(`you can't move to the same storage with same format`);
      const size = volSize(L, old) || 1, nv = alloc(L, store, g.vmid, size);
      g.conf[disk] = [nv].concat(g.conf[disk].split(',').slice(1)).join(',');
      if (o.delete === '1') P.vols = P.vols.filter(x => x.volid !== old); else { let u = 0; while (g.conf['unused' + u]) u++; g.conf['unused' + u] = old; }
      tick(L, Math.round(size) + 2); ctx.ev({ t: 'disk-move', id: g.vmid, disk, store });
      const sz = size < 1 ? '528.0 KiB' : size + '.0 GiB';
      return OK(g.status === 'running' ? `create full clone of drive ${disk} (${old})\ndrive mirror is starting for drive-${disk}\ndrive-${disk}: transferred 0.0 B of ${sz} (0.00%) in 0s\ndrive-${disk}: transferred ${sz} of ${sz} (100.00%) in ${Math.max(1, Math.round(size))}s, ready\nall 'mirror' jobs are ready\ndrive-${disk}: Completing block job...\ndrive-${disk}: Completed successfully.\ndrive-${disk}: mirror-job finished` : `create full clone of drive ${disk} (${old})\ntransferred 0.0 B of ${sz} (0.00%)\ntransferred ${sz} of ${sz} (100.00%)`);
    }
    if (op === 'resize') {
      const [id, disk, size] = a; const [g, e] = pveGuestCheck(ctx, id); if (e) return e;
      const m = String(size || '').match(/^\+?(\d+)G$/); if (!m || !g.conf[disk]) return KO(`400 Parameter verification failed.\nsize: value does not match the regex pattern`);
      const vv = P.vols.find(x => x.volid === volOf(g.conf, disk)); const ns = size.startsWith('+') ? vv.sizeG + +m[1] : +m[1];
      if (ns < vv.sizeG) return KO(`shrinking disks is not supported`);
      vv.sizeG = ns; g.conf[disk] = g.conf[disk].replace(/size=[^,]+/, `size=${ns}G`); return OK('');
    }
    return KO(`400 unknown command 'qm disk ${op || ''}'\nqm disk <import|move|resize|rescan|unlink> ...`);
  }
  if (sub === 'migrate') {
    const o = popts(rest, ['online', 'with-local-disks', 'force']); const [id, target] = o._;
    if (!id || !target) return KO(`400 not enough arguments\n${usage.migrate}`);
    const [g, e] = pveGuestCheck(ctx, id); if (e) return e;
    if (!P.nodes[target]) return bad([`target: no such cluster node '${target}'`], usage.migrate);
    if (target === ctx.node) return KO(`target is local node.`);
    const h = haReq(ctx, g, 'migrate', target); if (h) return h;
    if (g.status === 'running' && o.online !== '1') return KO(`can't migrate running VM without --online`);
    const local = diskKeys(g.conf).concat(g.conf.efidisk0 ? ['efidisk0'] : []).filter(k => !P.storages[storeOfVol(volOf(g.conf, k))].shared);
    if (local.length && g.status === 'running' && o['with-local-disks'] !== '1') return KO(`${stamp(L)} ERROR: migration aborted (duration 00:00:00): can't live migrate attached local disks without with-local-disks option\nmigration aborted`);
    const t0 = L.clock, dur = 13 + local.length * 20; tick(L, dur);
    const lines = [`starting migration of VM ${g.vmid} to node '${target}' (${P.nodes[target].ip})`];
    local.forEach(k => lines.push(`found local disk '${volOf(g.conf, k)}' (attached)`, `drive-${k}: transferred ${volSize(L, volOf(g.conf, k))} GiB of ${volSize(L, volOf(g.conf, k))} GiB (100.00%) in 18s, ready`));
    if (g.status === 'running') lines.push(`starting VM ${g.vmid} on remote node '${target}'`, `start remote tunnel`, `ssh tunnel ver 1`, `starting online/live migration on unix:/run/qemu-server/${g.vmid}.migrate`, `set migration capabilities`, `migration downtime limit: 100 ms`, `migration cachesize: ${Math.max(1, Math.round(memOf(g) / 8))}.0 GiB`, `set migration parameters`, `start migrate command to unix:/run/qemu-server/${g.vmid}.migrate`, `migration active, transferred ${(memOf(g) * 0.4).toFixed(1)} GiB of ${memOf(g)}.0 GiB VM-state, 1.1 GiB/s`, `migration status: completed`);
    lines.push(`migration finished successfully (duration 00:00:${two(Math.min(59, dur))})`);
    g.node = target; ctx.ev({ t: 'qm-migrate', id: g.vmid, target, online: g.status === 'running' });
    return OK(lines.map((l, i) => `${iso(t0 + Math.round(i * dur / lines.length), true)} ${l}`).join('\n'));
  }
  if (sub === 'snapshot' || sub === 'delsnapshot' || sub === 'rollback') {
    const o = popts(rest, ['vmstate']); const [id, name] = o._; const [g, e] = pveGuestCheck(ctx, id); if (e) return e;
    if (!name) return KO(`400 not enough arguments\nqm ${sub} <vmid> <snapname> [OPTIONS]`);
    if (sub === 'snapshot') { if (g.snaps.some(s => s.name === name)) return KO(`snapshot name '${name}' already used`); if (diskKeys(g.conf).some(k => P.storages[storeOfVol(volOf(g.conf, k))].type === 'nfs')) return KO(`snapshot feature is not available`); g.snaps.push({ name, t: L.clock, desc: o.description || '' }); tick(L, 3); return OK(bootState(L, g).agent ? `issuing guest-agent 'fs-freeze' command\nissuing guest-agent 'fs-thaw' command` : ''); }
    const i = g.snaps.findIndex(s => s.name === name); if (i < 0) return KO(`snapshot '${name}' does not exist`);
    if (sub === 'delsnapshot') g.snaps.splice(i, 1);
    tick(L, 2); return OK('');
  }
  if (sub === 'destroy') {
    const o = popts(rest, ['purge', 'destroy-unreferenced-disks']); const [g, e] = pveGuestCheck(ctx, o._[0]); if (e) return e;
    if (g.status === 'running') return KO(`VM ${g.vmid} is running - destroy failed`);
    if (g.conf.protection === '1') return KO(`can't remove VM ${g.vmid} - protection mode enabled`);
    if (haOf(L, g.vmid) && o.purge !== '1') return KO(`unable to remove VM ${g.vmid} - used in HA resources and purge parameter not set.`);
    const n = P.vols.filter(x => x.vmid === g.vmid).length;
    P.vols = P.vols.filter(x => x.vmid !== g.vmid); delete P.guests[String(g.vmid)]; delete P.ha.res['vm:' + g.vmid];
    return OK(Array.from({ length: n }, () => 'Removing image: 100% complete...done.').join('\n'));
  }
  return KO(`400 unknown command 'qm ${sub}'\nqm <COMMAND> [ARGS] [OPTIONS]`);
};

// --- conteneurs LXC
T.pct = (ctx, argv) => {
  const L = ctx.L, P = L.pve, sub = argv[0], rest = argv.slice(1);
  if (!sub || sub === 'help') return OK('USAGE: pct <COMMAND> [ARGS] [OPTIONS]\n\n       pct config <vmid> [OPTIONS]\n       pct create <vmid> <ostemplate> [OPTIONS]\n       pct destroy <vmid> [OPTIONS]\n       pct enter <vmid>\n       pct exec <vmid> [<extra-args>]\n       pct list\n       pct set <vmid> [OPTIONS]\n       pct shutdown <vmid> [OPTIONS]\n       pct start <vmid> [OPTIONS]\n       pct status <vmid> [OPTIONS]\n       pct stop <vmid> [OPTIONS]');
  if (sub === 'list') return OK(table(Object.values(P.guests).filter(g => g.type === 'lxc' && g.node === ctx.node).map(g => [g.vmid, g.status, '', g.conf.hostname]), ['VMID', 'Status', 'Lock', 'Name'], { sep: '       ' }));
  if (sub === 'create') {
    const o = popts(rest, ['unprivileged', 'start', 'onboot']); const [id, tpl] = o._;
    if (!id || !tpl) return KO(`400 not enough arguments\n${usage.pctcreate}`);
    if (guest(L, id)) return KO(`unable to create CT ${id} - CT ${id} already exists on node '${guest(L, id).node}'`);
    const tname = String(tpl).replace(/^local:vztmpl\//, '');
    if (!/^local:vztmpl\//.test(tpl) || !P.templates.local.includes(tname)) return KO(`unable to create CT ${id} - volume '${tpl}' does not exist`);
    const errs = [], rf = o.rootfs ? o.rootfs.match(/^([\w-]+):(\d+)/) : null;
    if (!o.rootfs) errs.push(`rootfs: property is missing and it is not optional`);
    else if (!rf || !P.storages[rf[1]]) errs.push(`rootfs: storage '${(o.rootfs || '').split(':')[0]}' does not exist`);
    else if (!P.storages[rf[1]].content.includes('rootdir')) errs.push(`rootfs: storage '${rf[1]}' does not support container directories`);
    ['memory', 'swap', 'cores'].forEach(k => { if (o[k] != null && !/^\d+$/.test(o[k])) errs.push(`${k}: type check ('integer') failed - got '${o[k]}'`); });
    if (o.net0) { const n = parseProp(o.net0); if (!n.name) errs.push(`net0: invalid format - format error\nnet0.name: property is missing and it is not optional`); if (n.ip && n.ip !== 'dhcp' && !/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(n.ip)) errs.push(`net0: invalid format - format error\nnet0.ip: invalid format - value does not look like a valid CIDR network`); }
    if (errs.length) return bad(errs, usage.pctcreate);
    if (o['ssh-public-keys'] && !FS.get(L, ctx.node, norm(o['ssh-public-keys'], '/root'))) return KO(`unable to open file '${o['ssh-public-keys']}' - No such file or directory`);
    const vol = alloc(L, rf[1], id, +rf[2]);
    const conf = { arch: 'amd64', hostname: o.hostname || 'CT' + id, memory: o.memory || '512', swap: o.swap || '512', cores: o.cores || '1', ostype: tname.split('-')[0], rootfs: `${vol},size=${rf[2]}G` };
    if (o.net0) { const parts = o.net0.split(',').filter(x => !/^hwaddr=/.test(x)); const nm = parts.find(x => x.startsWith('name=')); conf.net0 = [nm].concat(['bridge', 'firewall', 'gw', 'ip', 'tag', 'type'].map(k => parts.find(x => x.startsWith(k + '='))).filter(Boolean)).concat([`hwaddr=${randMac(L, +id)}`]).join(','); }
    ['features', 'nameserver', 'searchdomain'].forEach(k => { if (o[k]) conf[k] = o[k]; });
    if (o.unprivileged === '1') conf.unprivileged = '1';
    if (o.onboot === '1') conf.onboot = '1';
    const g = { vmid: +id, type: 'lxc', node: ctx.node, status: 'stopped', conf, pending: {}, meta: { os: 'linux', ssh: !!o['ssh-public-keys'] }, snaps: [], up: 0 };
    P.guests[String(id)] = g; tick(L, 20); ctx.ev({ t: 'pct-create', id: +id });
    if (o.start === '1') { g.status = 'running'; g.up = 1; }
    return OK(`extracting archive '/var/lib/vz/template/cache/${tname}'\nTotal bytes read: 523755520 (500MiB, 287MiB/s)\nDetected container architecture: amd64\nCreating SSH host key 'ssh_host_rsa_key' - this may take some time ...\ndone: SHA256:${hex(+id, 43)} root@${conf.hostname}\nCreating SSH host key 'ssh_host_ed25519_key' - this may take some time ...\ndone: SHA256:${hex(+id + 1, 43)} root@${conf.hostname}`);
  }
  const o = popts(rest, ['unprivileged']); const [g, e] = pveGuestCheck(ctx, o._[0], 'lxc');
  if (e) return sub === 'enter' || sub === 'exec' || ['config', 'status', 'start', 'stop', 'shutdown', 'set', 'destroy'].includes(sub) ? e : KO(`400 unknown command 'pct ${sub}'\npct <COMMAND> [ARGS] [OPTIONS]`);
  if (sub === 'config') return OK(sortedConf(g.conf));
  if (sub === 'status') return OK(`status: ${g.status}`);
  if (sub === 'start') { if (g.status === 'running') return KO(`CT ${g.vmid} already running`); g.status = 'running'; g.up = 1; tick(L, 3); ctx.ev({ t: 'pct-start', id: g.vmid }); return OK(''); }
  if (sub === 'stop' || sub === 'shutdown') { if (g.status !== 'running') return KO(`CT ${g.vmid} not running`); g.status = 'stopped'; tick(L, 3); return OK(''); }
  if (sub === 'set') {
    for (const k of Object.keys(o).filter(k => k !== '_')) { if (!['memory', 'swap', 'cores', 'hostname', 'onboot', 'features', 'net0', 'nameserver', 'searchdomain', 'description', 'startup', 'tags'].includes(k)) return bad([`${k}: property is not defined in schema and the schema does not allow additional properties`], 'pct set <vmid> [OPTIONS]'); g.conf[k] = o[k]; }
    return OK('');
  }
  if (sub === 'exec') {
    if (g.status !== 'running') return KO(`CT ${g.vmid} not running`);
    const i = argv.indexOf('--'); const cmd = i >= 0 ? argv.slice(i + 1) : argv.slice(2);
    const n = parseProp(g.conf.net0 || '');
    ctx.ev({ t: 'pct-exec', id: g.vmid, cmd: cmd.join(' ') });
    if (cmd[0] === 'hostname') return OK(g.conf.hostname);
    if (cmd[0] === 'ip') return OK(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    inet 127.0.0.1/8 scope host lo\n2: eth0@if${40 + g.vmid % 50}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP group default qlen 1000\n    link/ether ${(n.hwaddr || '').toLowerCase()} brd ff:ff:ff:ff:ff:ff link-netnsid 0\n    inet ${n.ip === 'dhcp' ? '10.20.0.187/24' : n.ip} brd 10.20.0.255 scope global eth0`);
    if (cmd[0] === 'cat' && cmd[1] === '/etc/os-release') return OK('PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian');
    if (cmd[0] === 'ping') { const ok = n.gw && n.tag === '20'; return ok ? OK(`PING ${cmd[cmd.length - 1]} (${cmd[cmd.length - 1]}) 56(84) bytes of data.\n64 bytes from ${cmd[cmd.length - 1]}: icmp_seq=1 ttl=64 time=0.412 ms\n\n--- ${cmd[cmd.length - 1]} ping statistics ---\n1 packets transmitted, 1 received, 0% packet loss, time 0ms`) : KO(`PING ${cmd[cmd.length - 1]} (${cmd[cmd.length - 1]}) 56(84) bytes of data.\nFrom ${(n.ip || '').split('/')[0]} icmp_seq=1 Destination Host Unreachable\n\n--- ${cmd[cmd.length - 1]} ping statistics ---\n1 packets transmitted, 0 received, +1 errors, 100% packet loss, time 0ms`, 1); }
    return KO(`[simulateur] dans le conteneur, seules « hostname », « ip a », « cat /etc/os-release » et « ping » sont disponibles.`);
  }
  if (sub === 'enter') return KO(`[simulateur] pct enter ouvre un shell interactif : utilise « pct exec ${g.vmid} -- <commande> ».`);
  if (sub === 'destroy') { if (g.status === 'running') return KO(`CT ${g.vmid} is running - destroy failed`); P.vols = P.vols.filter(x => x.vmid !== g.vmid); delete P.guests[String(g.vmid)]; return OK(`  Removing image: 100% complete...done.`); }
  return KO(`400 unknown command 'pct ${sub}'\npct <COMMAND> [ARGS] [OPTIONS]`);
};

// --- stockages
function storeRows(L) {
  return Object.keys(L.pve.storages).sort().map(s => { const S = L.pve.storages[s]; const tot = S.totalG * 1048576, used = Math.round(storeUsedG(L, s) * 1048576); return [s, S.type, 'active', tot, used, tot - used, (100 * used / tot).toFixed(2) + '%']; });
}
T.pvesm = (ctx, argv) => {
  const L = ctx.L, P = L.pve, sub = argv[0], o = popts(argv.slice(1), ['disable', 'shared']);
  if (!sub || sub === 'help') return OK('USAGE: pvesm <COMMAND> [ARGS] [OPTIONS]\n\n       pvesm add <type> <storage> [OPTIONS]\n       pvesm list <storage> [OPTIONS]\n       pvesm remove <storage> [OPTIONS]\n       pvesm scan nfs <server>\n       pvesm set <storage> [OPTIONS]\n       pvesm status  [OPTIONS]');
  if (sub === 'status') { ctx.ev({ t: 'pvesm-status' }); const rows = storeRows(L).filter(r => !o.storage || r[0] === o.storage); return OK(table(rows, ['Name', 'Type', 'Status', 'Total', 'Used', 'Available', '%'], { right: [3, 4, 5, 6], sep: '  ' })); }
  if (sub === 'scan') { if (o._[0] !== 'nfs') return KO(`400 unknown command 'pvesm scan ${o._[0] || ''}'`); if (o._[1] !== '10.20.0.40' && o._[1] !== 'nas01.aurora.local') return KO(`command '/sbin/showmount --no-headers --exports ${o._[1] || ''}' failed: exit code 1\nclnt_create: RPC: Unable to receive`); ctx.ev({ t: 'nfs-scan' }); return OK('/volume1/migration 10.10.0.0/24,10.20.0.0/24\n/volume1/archives  10.10.0.20'); }
  if (sub === 'add') {
    const [type, id] = o._; if (!type || !id) return KO('400 not enough arguments\npvesm add <type> <storage> [OPTIONS]');
    if (P.storages[id]) return KO(`create storage failed: storage ID '${id}' already defined`);
    const types = ['btrfs', 'cephfs', 'cifs', 'dir', 'esxi', 'iscsi', 'iscsidirect', 'lvm', 'lvmthin', 'nfs', 'pbs', 'rbd', 'zfs', 'zfspool'];
    if (!types.includes(type)) return bad([`type: value '${type}' does not have a value in the enumeration '${types.join(', ')}'`], 'pvesm add <type> <storage> [OPTIONS]');
    if (type !== 'nfs') return KO(`[simulateur] seul l'ajout d'un stockage NFS est prévu dans ce scénario (le reste du cluster est déjà en place).`);
    const errs = []; if (!o.server) errs.push('server: property is missing and it is not optional'); if (!o.export) errs.push('export: property is missing and it is not optional');
    const cts = String(o.content || 'images').split(','), valid = ['images', 'rootdir', 'vztmpl', 'iso', 'backup', 'snippets', 'import'];
    cts.forEach(c => { if (!valid.includes(c)) errs.push(`content: invalid format - invalid content type '${c}'`); });
    if (errs.length) return bad(errs, 'pvesm add <type> <storage> [OPTIONS]');
    if (o.server !== '10.20.0.40' && o.server !== 'nas01.aurora.local') { tick(L, 30); return KO(`create storage failed: mount error: mount.nfs: Connection timed out`); }
    if (o.export !== '/volume1/migration') return KO(`create storage failed: mount error: mount.nfs: access denied by server while mounting ${o.server}:${o.export}`);
    if (id !== 'migration') return KO(`[simulateur] nomme ce stockage « migration » : c'est le nom attendu par la suite du projet.`);
    P.storages[id] = { type: 'nfs', server: o.server, export: o.export, path: '/mnt/pve/' + id, content: cts, shared: true, totalG: 7450, options: o.options || 'vers=4.2' };
    ctx.ev({ t: 'pvesm-add', id }); return OK('');
  }
  if (sub === 'set') { const id = o._[0]; const S = P.storages[id]; if (!S) return KO(`update storage failed: storage '${id || ''}' does not exist`); if (o.content) S.content = o.content.split(','); return OK(''); }
  if (sub === 'remove') { const id = o._[0]; if (!P.storages[id]) return KO(`delete storage failed: storage '${id || ''}' does not exist`); if (['ceph-vm', 'local', 'local-lvm', 'pbs-aurora'].includes(id)) return KO(`[simulateur] ce stockage porte la production : suppression refusée.`); delete P.storages[id]; return OK(''); }
  if (sub === 'list') {
    const id = o._[0]; const S = P.storages[id]; if (!S) return KO(`storage '${id || ''}' does not exist`);
    let rows = [];
    if (S.type === 'nfs') {
      const walk = (dir, ct, fmt) => FS.list(L, ctx.node, `/mnt/pve/${id}/${dir}`).forEach(n => { const f = FS.get(L, ctx.node, `/mnt/pve/${id}/${dir}/${n}`); if (f && !f.dir) rows.push([`${id}:${ct}/${n}`, fmt(n), ct, Math.round((f.sizeG || 0) * GiB), '']); });
      if (S.content.includes('iso')) walk('template/iso', 'iso', () => 'iso');
      if (S.content.includes('import')) walk('import', 'import', n => n.split('.').pop());
    } else if (S.type === 'pbs') rows = P.backups.filter(b => !o.vmid || b.vmid === +o.vmid).map(b => [b.volid, 'pbs-vm', 'backup', Math.round(b.sizeG * GiB), b.vmid]);
    else if (id === 'local') rows = P.templates.local.map(t => [`local:vztmpl/${t}`, 'tzst', 'vztmpl', 132518912, '']);
    else rows = P.vols.filter(v => storeOfVol(v.volid) === id && (!o.vmid || v.vmid === +o.vmid)).map(v => [v.volid, 'raw', 'images', Math.round(v.sizeG * GiB), v.vmid]);
    if (o.content) rows = rows.filter(r => r[2] === o.content);
    return OK(table(rows, ['Volid', 'Format', 'Type', 'Size', 'VMID'], { right: [3], sep: ' ' }));
  }
  return KO(`400 unknown command 'pvesm ${sub}'\npvesm <COMMAND> [ARGS] [OPTIONS]`);
};

T.pveam = (ctx, argv) => {
  const L = ctx.L, P = L.pve, sub = argv[0], o = popts(argv.slice(1));
  if (sub === 'update') { P.templates.updated = true; tick(L, 3); return OK('update successful'); }
  if (sub === 'available') { if (!P.templates.updated) return OK(''); return OK(P.templates.available.filter(() => !o.section || o.section === 'system').map(t => `${pad('system', 15)}${t}`).concat(o.section && o.section !== 'turnkeylinux' ? [] : ['turnkeylinux   debian-12-turnkey-nextcloud_18.1-1_amd64.tar.gz']).join('\n')); }
  if (sub === 'list') { if (o._[0] !== 'local') return KO(`storage '${o._[0] || ''}' does not support content type 'vztmpl'`); return OK(`NAME                                                         SIZE  \n` + P.templates.local.map(t => `${pad('local:vztmpl/' + t, 60)} 126.37MB`).join('\n')); }
  if (sub === 'download') {
    const [st, t] = o._; if (st !== 'local') return KO(`400 Parameter verification failed.\nstorage: storage '${st || ''}' does not support content type 'vztmpl'\n\npveam download <storage> <template>`);
    if (!P.templates.updated || !P.templates.available.includes(t)) return KO(`400 Parameter verification failed.\ntemplate: no such template\n\npveam download <storage> <template>`);
    if (!P.templates.local.includes(t)) P.templates.local.push(t);
    FS.write(L, ctx.node, '/var/lib/vz/template/cache/' + t, '', { sizeG: 0.12 }); tick(L, 12);
    return OK(`downloading http://download.proxmox.com/images/system/${t} to /var/lib/vz/template/cache/${t}\n--${iso(L.clock, true)}--  http://download.proxmox.com/images/system/${t}\nLength: 132518912 (126M) [application/octet-stream]\nSaving to: '/var/lib/vz/template/cache/${t}.tmp_dwnl.${4000 + t.length}'\n     0K ........ ........ ........ ........ 25% 42.1M 2s\n 98304K ........ ........ ........ ........ 100% 61.3M=2.4s\ndownload of 'http://download.proxmox.com/images/system/${t}' to '/var/lib/vz/template/cache/${t}' finished\ncalculating checksum...OK, checksum verified`);
  }
  return KO(`400 unknown command 'pveam ${sub || ''}'\npveam <available|download|list|remove|update> ...`);
};

// --- cluster
T.pvecm = (ctx, argv) => {
  const L = ctx.L, P = L.pve, sub = argv[0];
  const on = Object.keys(P.nodes).filter(n => P.nodes[n].online), nid = n => '0x0000000' + (Object.keys(P.nodes).indexOf(n) + 1);
  if (sub === 'status') {
    ctx.ev({ t: 'pvecm-status' });
    const q = on.length >= 2;
    return OK(`Cluster information\n-------------------\nName:             ${P.cluster}\nConfig Version:   ${P.cfgVer}\nTransport:        knet\nSecure auth:      on\n\nQuorum information\n------------------\nDate:             ${ctime(L.clock)}\nQuorum provider:  corosync_votequorum\nNodes:            ${on.length}\nNode ID:          ${nid(ctx.node)}\nRing ID:          1.2c\nQuorate:          ${q ? 'Yes' : 'No'}\n\nVotequorum information\n----------------------\nExpected votes:   3\nHighest expected: 3\nTotal votes:      ${on.length}\nQuorum:           2 ${q ? '' : ' Activity blocked'}\nFlags:            ${q ? 'Quorate ' : ''}\n\nMembership information\n----------------------\n    Nodeid      Votes Name\n` + on.map(n => `${nid(n)}          1 ${P.nodes[n].ring}${n === ctx.node ? ' (local)' : ''}`).join('\n'));
  }
  if (sub === 'nodes') { ctx.ev({ t: 'pvecm-status' }); return OK(`\nMembership information\n----------------------\n    Nodeid      Votes Name\n` + on.map((n, i) => `${lpad(i + 1, 10)} ${lpad(1, 10)} ${n}${n === ctx.node ? ' (local)' : ''}`).join('\n')); }
  if (sub === 'expected') return on.length >= 2 ? KO(`Unable to set expected votes: CS_ERR_INVALID_PARAM`) : OK('');
  return KO(`400 unknown command 'pvecm ${sub || ''}'\npvecm <add|addnode|delnode|expected|nodes|qdevice|status|updatecerts> ...`);
};
T.pveversion = (ctx, argv) => OK(argv.includes('-v') || argv.includes('--verbose') ? `proxmox-ve: 9.1.0 (running kernel: 6.17.2-2-pve)\npve-manager: 9.1.2 (running version: 9.1.2/8b0d3ad1f6a7e1c4)\nproxmox-kernel-helper: 9.0.4\nceph: 19.2.3-pve2\ncorosync: 3.1.9-pve2\nlibpve-cluster-perl: 9.0.7\nlibpve-storage-perl: 9.0.14\nlxc-pve: 6.0.5-3\nproxmox-backup-client: 4.1.0-1\nqemu-server: 9.1.1\npve-qemu-kvm: 10.1.2-4\npve-ha-manager: 5.0.8\nzfsutils-linux: 2.3.4-pve1` : `pve-manager/9.1.2/8b0d3ad1f6a7e1c4 (running kernel: 6.17.2-2-pve)`);
T.ceph = (ctx, argv) => {
  const L = ctx.L, warn = !!L.pve.nodes.pve03.alert, u = storeUsedG(L, 'ceph-vm');
  if (!['-s', 'status', 'health'].includes(argv[0])) return KO(`[simulateur] « ceph -s » et « ceph health » sont disponibles ; le cluster Ceph est géré par l'équipe stockage.`);
  ctx.ev({ t: 'ceph' });
  if (argv[0] === 'health') return OK(warn ? 'HEALTH_WARN Device data integrity errors on osd.11' : 'HEALTH_OK');
  return OK(`  cluster:\n    id:     ${uuid(77)}\n    health: ${warn ? 'HEALTH_WARN\n            Device data integrity errors on osd.11 (pve03:nvme2n1)' : 'HEALTH_OK'}\n\n  services:\n    mon: 3 daemons, quorum pve01,pve02,pve03 (age 3w)\n    mgr: pve01(active, since 3w), standbys: pve02, pve03\n    osd: 12 osds: 12 up (since 3w), 12 in (since 5w)\n\n  data:\n    pools:   2 pools, 513 pgs\n    objects: ${Math.round(u * 0.256)}k objects, ${(u / 1024).toFixed(1)} TiB\n    usage:   ${(u * 3 / 1024).toFixed(1)} TiB used, ${(41.7 - u * 3 / 1024).toFixed(1)} TiB / 41.7 TiB avail\n    pgs:     513 active+clean\n\n  io:\n    client:   38 MiB/s rd, 61 MiB/s wr, 1.21k op/s rd, 2.48k op/s wr`);
};

// --- haute disponibilité
function haStatus(L) {
  const P = L.pve, lines = [`quorum OK`, `master pve02 (active, ${ctime(L.clock - 4)})`];
  for (const n in P.nodes) { const has = Object.keys(P.ha.res).some(sid => { const g = guest(L, sid.split(':')[1]); return g && g.node === n; }); lines.push(`lrm ${n} (${P.nodes[n].maint ? 'maintenance mode' : has ? 'active' : 'idle'}, ${ctime(L.clock - 2)})`); }
  Object.keys(P.ha.res).sort((a, b) => +a.split(':')[1] - +b.split(':')[1]).forEach(sid => { const g = guest(L, sid.split(':')[1]); lines.push(`service ${sid} (${g ? g.node : '?'}, ${P.ha.res[sid].state})`); });
  return lines.join('\n');
}
VZ.haStatus = haStatus;
function nodesProp(s) { const o = {}; String(s || '').split(',').filter(Boolean).forEach(x => { const [n, p] = x.split(':'); o[n] = +(p || 0); }); return o; }
T['ha-manager'] = (ctx, argv) => {
  const L = ctx.L, P = L.pve, sub = argv[0];
  const o = popts(argv.slice(1), ['strict', 'disable']);
  if (!sub || sub === 'help') return OK('USAGE: ha-manager <COMMAND> [ARGS] [OPTIONS]\n\n       ha-manager add <sid> [OPTIONS]\n       ha-manager config [OPTIONS]\n       ha-manager crm-command migrate <sid> <node>\n       ha-manager crm-command relocate <sid> <node>\n       ha-manager crm-command node-maintenance enable|disable <node>\n       ha-manager remove <sid>\n       ha-manager rules add <type> <rule> [OPTIONS]\n       ha-manager rules config [OPTIONS]\n       ha-manager rules remove <rule>\n       ha-manager rules set <type> <rule> [OPTIONS]\n       ha-manager set <sid> [OPTIONS]\n       ha-manager status  [OPTIONS]');
  if (sub === 'status') { ctx.ev({ t: 'ha-status' }); return OK(haStatus(L)); }
  if (sub === 'config') return OK(Object.keys(P.ha.res).map(sid => { const r = P.ha.res[sid]; return `${sid}\n\tstate ${r.state}\n\tmax_relocate ${r.max_relocate}\n\tmax_restart ${r.max_restart}${r.comment ? '\n\tcomment ' + r.comment : ''}`; }).join('\n\n'));
  const sidOk = sid => /^(vm|ct):\d+$/.test(sid || '') || /^\d+$/.test(sid || '');
  const full = sid => /^\d+$/.test(sid) ? (guest(L, sid) && guest(L, sid).type === 'lxc' ? 'ct:' : 'vm:') + sid : sid;
  if (sub === 'add' || sub === 'set') {
    const raw = o._[0]; if (!sidOk(raw)) return KO(`400 Parameter verification failed.\nsid: unable to parse service id '${raw || ''}'\n\nha-manager ${sub} <sid> [OPTIONS]`);
    const sid = full(raw), g = guest(L, sid.split(':')[1]);
    if (o.group) return KO(`400 Parameter verification failed.\ngroup: HA groups have been migrated to HA rules, use 'ha-manager rules'\n\nha-manager ${sub} <sid> [OPTIONS]`);
    if (sub === 'add' && P.ha.res[sid]) return KO(`resource ID '${sid}' already defined`);
    if (sub === 'set' && !P.ha.res[sid]) return KO(`no such resource '${sid}'`);
    if (!g) return KO(`no such ${sid.startsWith('ct') ? 'CT' : 'VM'} '${sid.split(':')[1]}'`);
    const st = o.state || (sub === 'add' ? 'started' : P.ha.res[sid].state);
    if (!['started', 'stopped', 'disabled', 'ignored'].includes(st)) return KO(`400 Parameter verification failed.\nstate: value '${st}' does not have a value in the enumeration 'started, stopped, enabled, disabled, ignored'`);
    for (const k of ['max_restart', 'max_relocate']) if (o[k] != null && !/^\d+$/.test(o[k])) return KO(`400 Parameter verification failed.\n${k}: type check ('integer') failed - got '${o[k]}'`);
    const r = P.ha.res[sid] = Object.assign(P.ha.res[sid] || { max_restart: 1, max_relocate: 1 }, { state: st });
    if (o.max_restart != null) r.max_restart = +o.max_restart;
    if (o.max_relocate != null) r.max_relocate = +o.max_relocate;
    if (o.comment) r.comment = o.comment;
    if (st === 'started' && g.status !== 'running') startGuest(L, g);
    if ((st === 'stopped' || st === 'disabled') && g.status === 'running') g.status = 'stopped';
    ctx.ev({ t: 'ha-' + sub, sid }); return OK('');
  }
  if (sub === 'remove') { const sid = full(o._[0] || ''); if (!P.ha.res[sid]) return KO(`no such resource '${sid}'`); delete P.ha.res[sid]; Object.values(P.ha.rules).forEach(r => { r.resources = r.resources.filter(x => x !== sid); }); return OK(''); }
  if (sub === 'migrate' || sub === 'relocate' || sub === 'crm-command') {
    const a = sub === 'crm-command' ? o._ : [sub].concat(o._); const op = a[0];
    if (op === 'node-maintenance') {
      const [, act, node] = a;
      if (!['enable', 'disable'].includes(act || '')) return KO(`400 unknown command 'ha-manager crm-command node-maintenance ${act || ''}'`);
      if (!P.nodes[node]) return KO(`400 Parameter verification failed.\nnode: no such cluster node '${node || ''}'`);
      const moved = maintenance(L, node, act === 'enable'); tick(L, 20 + moved.length * 12); ctx.ev({ t: 'maint', node, on: act === 'enable' });
      return OK('');
    }
    if (op === 'migrate' || op === 'relocate') {
      const sid = full(a[1] || ''), node = a[2];
      if (!P.ha.res[sid]) return KO(`service '${sid}' not managed by HA`);
      if (!P.nodes[node]) return KO(`400 Parameter verification failed.\nnode: no such cluster node '${node || ''}'`);
      const g = guest(L, sid.split(':')[1]);
      if (P.nodes[node].maint) { ctx.ev({ t: 'ha-refused', sid, node }); return OK(''); }
      const strict = Object.values(P.ha.rules).find(r => r.type === 'node-affinity' && r.strict && r.resources.includes(sid) && !(node in r.nodes));
      if (strict) { ctx.ev({ t: 'ha-refused', sid, node }); return OK(''); }
      if (!sharedOnly(L, g)) { ctx.ev({ t: 'ha-refused', sid, node, local: true }); return OK(''); }
      g.node = node; tick(L, op === 'migrate' ? 15 : 40); ctx.ev({ t: 'ha-migrate', sid, node }); return OK('');
    }
    return KO(`400 unknown command 'ha-manager crm-command ${op || ''}'`);
  }
  if (sub === 'rules') {
    const op = o._[0];
    if (op === 'config' || op === 'list') {
      const R = P.ha.rules; ctx.ev({ t: 'ha-rules' }); if (!Object.keys(R).length) return OK('');
      return OK(Object.keys(R).map(k => { const r = R[k]; return `${r.type}: ${k}\n\tresources ${r.resources.join(',')}` + (r.type === 'node-affinity' ? `\n\tnodes ${Object.keys(r.nodes).map(n => r.nodes[n] ? `${n}:${r.nodes[n]}` : n).join(',')}\n\tstrict ${r.strict ? 1 : 0}` : `\n\taffinity ${r.affinity}`); }).join('\n\n'));
    }
    if (op === 'remove') { if (!P.ha.rules[o._[1]]) return KO(`no such rule '${o._[1] || ''}'`); delete P.ha.rules[o._[1]]; return OK(''); }
    if (op === 'add' || op === 'set') {
      const type = o._[1], name = o._[2];
      if (!['node-affinity', 'resource-affinity'].includes(type || '')) return KO(`400 Parameter verification failed.\ntype: value '${type || ''}' does not have a value in the enumeration 'node-affinity, resource-affinity'\n\nha-manager rules ${op} <type> <rule> [OPTIONS]`);
      if (!name || !/^[A-Za-z][\w.-]*$/.test(name)) return KO(`400 Parameter verification failed.\nrule: invalid format - rule ID '${name || ''}' contains illegal characters\n\nha-manager rules ${op} <type> <rule> [OPTIONS]`);
      if (op === 'add' && P.ha.rules[name]) return KO(`rule '${name}' already defined`);
      if (op === 'set' && !P.ha.rules[name]) return KO(`no such rule '${name}'`);
      const prev = P.ha.rules[name] || {};
      const res = (o.resources ? String(o.resources).split(',') : (prev.resources || [])).filter(Boolean).map(full);
      const errs = [];
      if (!res.length) errs.push('resources: property is missing and it is not optional');
      res.forEach(r => { if (!P.ha.res[r]) errs.push(`resources: resource '${r}' is not configured as HA resource`); });
      if (type === 'node-affinity') { if (!o.nodes && op === 'add') errs.push('nodes: property is missing and it is not optional'); Object.keys(nodesProp(o.nodes)).forEach(x => { if (!P.nodes[x]) errs.push(`nodes: no such cluster node '${x}'`); }); }
      if (type === 'resource-affinity') { const af = o.affinity || prev.affinity; if (!['positive', 'negative'].includes(af || '')) errs.push(`affinity: value '${af || ''}' does not have a value in the enumeration 'positive, negative'`); if (res.length < 2) errs.push('resources: a resource affinity rule needs at least two resources'); }
      if (errs.length) return KO(`400 Parameter verification failed.\n${errs.join('\n')}\n\nha-manager rules ${op} <type> <rule> [OPTIONS]`);
      P.ha.rules[name] = type === 'node-affinity' ? { type, resources: res, nodes: o.nodes ? nodesProp(o.nodes) : prev.nodes, strict: o.strict != null ? (o.strict === '1' ? 1 : 0) : (prev.strict || 0) } : { type, resources: res, affinity: o.affinity || prev.affinity };
      const R = P.ha.rules[name];
      // le CRM applique une règle stricte : une ressource hors des nœuds autorisés est déplacée
      if (type === 'node-affinity' && R.strict) res.forEach(sid => { const g = guest(L, sid.split(':')[1]); if (g && !(g.node in R.nodes)) { const t = haTarget(L, sid); if (t && sharedOnly(L, g)) g.node = t; } });
      ctx.ev({ t: 'ha-rule', name, type }); return OK('');
    }
    return KO(`400 unknown command 'ha-manager rules ${op || ''}'`);
  }
  return KO(`400 unknown command 'ha-manager ${sub}'\nha-manager <COMMAND> [ARGS] [OPTIONS]`);
};

// --- sauvegarde
T.vzdump = (ctx, argv) => {
  const L = ctx.L, P = L.pve, o = popts(argv, ['all', 'stop', 'quiet']);
  const store = o.storage || 'local', mode = o.mode || 'snapshot';
  if (!P.storages[store]) return KO(`400 Parameter verification failed.\nstorage: storage '${store}' does not exist\n\nvzdump {<vmid>} [OPTIONS]`);
  if (!P.storages[store].content.includes('backup')) return KO(`400 Parameter verification failed.\nstorage: storage '${store}' does not support backups\n\nvzdump {<vmid>} [OPTIONS]`);
  if (!['snapshot', 'suspend', 'stop'].includes(mode)) return KO(`400 Parameter verification failed.\nmode: value '${mode}' does not have a value in the enumeration 'snapshot, suspend, stop'`);
  let ids = o.all === '1' ? Object.values(P.guests).filter(g => g.node === ctx.node).map(g => g.vmid) : o._.join(',').split(',').filter(Boolean).map(Number);
  if (!ids.length) return KO('400 Parameter verification failed.\nvmid: property is missing and it is not optional\n\nvzdump {<vmid>} [OPTIONS]');
  const ext = ids.filter(i => !guest(L, i) || guest(L, i).node !== ctx.node), out = [`INFO: starting new backup job: vzdump ${argv.join(' ')}`];
  if (ext.length) out.push(`INFO: skip external VMs: ${ext.join(', ')}`);
  ids = ids.filter(i => !ext.includes(i));
  for (const id of ids) {
    const g = guest(L, id), t0 = L.clock, keys = g.type === 'qemu' ? diskKeys(g.conf) : ['rootfs'];
    const total = Math.round(keys.reduce((a, k) => a + volSizeFromConf(L, g.conf[k]), 0)), secs = Math.max(8, Math.round(total / 6));
    out.push(`INFO: Starting Backup of VM ${id} (${g.type})`, `INFO: Backup started at ${iso(t0, true)}`, `INFO: status = ${g.status}`, `INFO: VM Name: ${g.conf.name || g.conf.hostname}`);
    keys.forEach(k => out.push(`INFO: include disk '${k}' '${volOf(g.conf, k)}' ${volSizeFromConf(L, g.conf[k])}G`));
    out.push(`INFO: backup mode: ${mode}`, `INFO: ionice priority: 7`);
    if (P.storages[store].type === 'pbs') out.push(`INFO: creating Proxmox Backup Server archive 'vm/${id}/${isoZ(t0)}'`);
    const b = bootState(L, g);
    if (g.type === 'qemu' && g.status === 'running' && mode === 'snapshot') { if (b.agent) out.push(`INFO: issuing guest-agent 'fs-freeze' command`, `INFO: issuing guest-agent 'fs-thaw' command`); else if (/enabled=1/.test(g.conf.agent || '')) out.push(`INFO: skipping guest-agent 'fs-freeze', agent configured but not running?`); }
    out.push(`INFO: started backup task '${uuid(id + t0 % 1000)}'`);
    if (g.status === 'running') out.push(`INFO: resuming VM again`);
    const inc = P.backups.some(x => x.vmid === id);
    keys.forEach(k => { const dz = Math.round(volSizeFromConf(L, g.conf[k])); out.push(`INFO: ${k}: dirty-bitmap status: ${inc ? 'OK (' + (dz * 0.03).toFixed(1) + ' GiB of ' + dz + '.0 GiB dirty)' : 'created new'}`); });
    out.push(`INFO: 100% (${total}.0 GiB of ${total}.0 GiB) in ${secs}s, read: ${(total / secs).toFixed(1)} GiB/s, write: 412.0 MiB/s`, `INFO: backup is sparse: ${(total * 0.6).toFixed(2)} GiB (60%) total zero data`, `INFO: backup was done incrementally, reused ${inc ? (total * 0.97).toFixed(2) + ' GiB (97%)' : '0 B (0%)'}`, `INFO: transferred ${total}.00 GiB in ${secs} seconds (${(total / secs).toFixed(1)} GiB/s)`, `INFO: Finished Backup of VM ${id} (${two(Math.floor((secs + 1) / 3600))}:${two(Math.floor((secs + 1) % 3600 / 60))}:${two((secs + 1) % 60)})`, `INFO: Backup finished at ${iso(t0 + secs + 1, true)}`);
    tick(L, secs + 1);
    P.backups.push({ volid: `${store}:backup/vm/${id}/${isoZ(t0)}`, vmid: id, ctime: t0, sizeG: total, notes: g.conf.name || g.conf.hostname, mode, consistent: g.type !== 'qemu' || g.status !== 'running' || !!b.agent });
    ctx.ev({ t: 'vzdump', id, store });
  }
  out.push('INFO: Backup job finished successfully');
  return OK(out.join('\n'));
};

// --- API REST en ligne de commande
function boxTable(rows, heads, o = {}) {
  if (o.noborder) return table(rows, heads, { sep: ' ' }).split('\n').slice(o.noheader ? 1 : 0).join('\n');
  const w = heads.map((h, i) => Math.max(String(h).length, ...rows.map(r => String(r[i] == null ? '' : r[i]).length)));
  const ln = (l, m, r, f) => l + w.map(n => f.repeat(n + 2)).join(m) + r;
  const row = r => '│ ' + r.map((c, i) => pad(c == null ? '' : c, w[i])).join(' │ ') + ' │';
  const out = [ln('┌', '┬', '┐', '─')];
  if (!o.noheader) out.push(row(heads), ln('╞', '╪', '╡', '═'));
  rows.forEach((r, i) => { out.push(row(r)); if (i < rows.length - 1) out.push(ln('├', '┼', '┤', '─')); });
  out.push(ln('└', '┴', '┘', '─'));
  return out.join('\n');
}
VZ.boxTable = boxTable;
const humanCol = (k, v) => (/^(maxmem|mem|maxdisk|disk)$/.test(k) && typeof v === 'number') ? human(v) : (k === 'cpu' && typeof v === 'number') ? (v * 100).toFixed(2) + '%' : (k === 'uptime' && typeof v === 'number') ? `${Math.floor(v / 86400)}d ${two(Math.floor(v % 86400 / 3600))}h ${two(Math.floor(v % 3600 / 60))}m ${two(v % 60)}s` : v;
function fmtOut(data, o, cols) {
  const f = o['output-format'] || 'text';
  if (f === 'json') return JSON.stringify(data);
  if (f === 'json-pretty') return JSON.stringify(data, null, 3);
  if (f === 'yaml') return '---\n' + (Array.isArray(data) ? data.map(d => '- ' + Object.keys(d).map((k, i) => `${i ? '  ' : ''}${k}: ${d[k]}`).join('\n')).join('\n') : Object.keys(data).map(k => `${k}: ${typeof data[k] === 'object' ? JSON.stringify(data[k]) : data[k]}`).join('\n'));
  const bo = { noborder: o.noborder === '1', noheader: o.noheader === '1' };
  if (Array.isArray(data)) { const c = cols || [...new Set(data.flatMap(Object.keys))]; return boxTable(data.map(d => c.map(k => humanCol(k, d[k]))), c, bo); }
  return boxTable(Object.keys(data).sort().map(k => [k, typeof data[k] === 'object' ? JSON.stringify(data[k]) : humanCol(k, data[k])]), ['key', 'value'], bo);
}
function resources(L, type, node) {
  const P = L.pve, out = [], C = capa(L);
  if (!type || type === 'node') for (const n in P.nodes) { const N = P.nodes[n], c = C.per[n]; out.push({ id: 'node/' + n, type: 'node', node: n, status: N.online ? 'online' : 'offline', maxcpu: c.threads, cpu: +(0.04 + c.vcpu / c.threads / 7).toFixed(4), maxmem: N.memG * GiB, mem: Math.round((Object.values(P.guests).filter(g => g.node === n && g.status === 'running').reduce((a, g) => a + ((g.use && g.use.memPkG) || memOf(g) * 0.3) * 0.9, 0) + 21) * GiB), uptime: N.uptime }); }
  if (!type || type === 'vm') Object.values(P.guests).sort((a, b) => a.vmid - b.vmid).forEach(g => { const u = g.use || {}; out.push({ id: `${g.type}/${g.vmid}`, type: g.type, vmid: g.vmid, name: g.conf.name || g.conf.hostname, node: g.node, status: g.status, maxcpu: cpusOf(g), cpu: g.status === 'running' ? +((u.cpuPk || 5) / 100 * 0.55).toFixed(4) : 0, maxmem: memOf(g) * GiB, mem: g.status === 'running' ? Math.round((u.memPkG || memOf(g) * 0.3) * 0.9 * GiB) : 0, hastate: haOf(L, g.vmid) ? haOf(L, g.vmid).state : '' }); });
  if (!type || type === 'storage') for (const s in P.storages) for (const n of (P.storages[s].shared ? Object.keys(P.nodes) : [node])) out.push({ id: `storage/${n}/${s}`, type: 'storage', storage: s, node: n, status: 'available', maxdisk: P.storages[s].totalG * GiB, disk: Math.round(storeUsedG(L, s) * GiB), shared: P.storages[s].shared ? 1 : 0 });
  return out;
}
VZ.resources = resources;
T.pvesh = (ctx, argv) => {
  const L = ctx.L, P = L.pve, verb = argv[0], path = String(argv[1] || '').replace(/\/+$/, ''), o = popts(argv.slice(2), ['noborder', 'noheader', 'all', 'enabled', 'current']);
  if (!['get', 'set', 'create', 'delete', 'ls', 'usage'].includes(verb || '')) return KO(`ERROR: unknown command 'pvesh ${verb || ''}'\nUSAGE: pvesh <COMMAND> [ARGS] [OPTIONS]\n       pvesh create|delete|get|ls|set|usage <api_path> [OPTIONS]`);
  if (!path.startsWith('/')) return KO(`400 Parameter verification failed.\napi_path: invalid path '${path}'`);
  const seg = path.split('/').filter(Boolean);
  const nf = () => KO(`No '${verb}' handler defined for '${path}'`);
  const of = o['output-format']; if (of && !['text', 'json', 'json-pretty', 'yaml'].includes(of)) return KO(`400 Parameter verification failed.\noutput-format: value '${of}' does not have a value in the enumeration 'text, json, json-pretty, yaml'`);
  ctx.ev({ t: 'pvesh', verb, path, type: o.type || null });
  const qconf = (n, id) => { const g = guest(L, id); return g && g.node === n && g.type === 'qemu' ? g : null; };
  const noConf = (n, id) => KO(`Configuration file 'nodes/${n}/qemu-server/${id}.conf' does not exist`);
  if (verb === 'get' || verb === 'ls') {
    if (path === '/cluster/resources') { const t = o.type; if (t && !['vm', 'node', 'storage', 'sdn'].includes(t)) return KO(`400 Parameter verification failed.\ntype: value '${t}' does not have a value in the enumeration 'vm, storage, node, sdn'`); const d = resources(L, t, ctx.node); return OK(fmtOut(d, o, t === 'vm' ? ['id', 'name', 'node', 'status', 'maxcpu', 'cpu', 'maxmem', 'mem', 'hastate'] : t === 'node' ? ['id', 'node', 'status', 'maxcpu', 'cpu', 'maxmem', 'mem', 'uptime'] : t === 'storage' ? ['id', 'storage', 'node', 'status', 'maxdisk', 'disk', 'shared'] : ['id', 'type', 'node', 'status', 'name', 'maxcpu', 'maxmem'])); }
    if (path === '/cluster/status') return OK(fmtOut([{ id: 'cluster', type: 'cluster', name: P.cluster, nodes: 3, quorate: 1, version: P.cfgVer }].concat(Object.keys(P.nodes).map((n, i) => ({ id: 'node/' + n, type: 'node', name: n, nodeid: i + 1, ip: P.nodes[n].ip, online: P.nodes[n].online ? 1 : 0, local: n === ctx.node ? 1 : 0 }))), o, ['id', 'type', 'name', 'nodeid', 'ip', 'online', 'local', 'quorate']));
    if (path === '/nodes') return OK(fmtOut(resources(L, 'node', ctx.node).map(r => ({ node: r.node, status: r.status, maxcpu: r.maxcpu, cpu: r.cpu, maxmem: r.maxmem, mem: r.mem, uptime: r.uptime })), o, ['node', 'status', 'maxcpu', 'cpu', 'maxmem', 'mem', 'uptime']));
    if (seg[0] === 'nodes' && P.nodes[seg[1]] && seg[2] === 'status' && seg.length === 3) { const N = P.nodes[seg[1]], r = resources(L, 'node', ctx.node).find(x => x.node === seg[1]); return OK(fmtOut({ cpuinfo: { cores: N.cores, cpus: N.cores * N.sockets * 2, model: N.cpu, sockets: N.sockets }, kversion: `Linux ${N.kernel} #1 SMP PREEMPT_DYNAMIC PMX ${N.kernel} (2025-11-28T10:12Z)`, memory: { total: N.memG * GiB, used: r.mem, free: N.memG * GiB - r.mem }, pveversion: 'pve-manager/9.1.2/8b0d3ad1f6a7e1c4', uptime: N.uptime, loadavg: ['2.14', '2.31', '2.40'] }, o)); }
    if (seg[0] === 'nodes' && P.nodes[seg[1]] && (seg[2] === 'qemu' || seg[2] === 'lxc') && seg.length === 3) return OK(fmtOut(Object.values(P.guests).filter(g => g.node === seg[1] && g.type === (seg[2] === 'qemu' ? 'qemu' : 'lxc')).sort((a, b) => a.vmid - b.vmid).map(g => ({ vmid: g.vmid, name: g.conf.name || g.conf.hostname, status: g.status, cpus: cpusOf(g), maxmem: memOf(g) * GiB })), o, ['vmid', 'name', 'status', 'cpus', 'maxmem']));
    if (seg[0] === 'nodes' && P.nodes[seg[1]] && seg[2] === 'qemu' && seg[4] === 'config') { const g = qconf(seg[1], seg[3]); if (!g) return noConf(seg[1], seg[3]); const c = Object.assign({}, g.conf); if (o.current !== '1') for (const k in g.pending) { if (g.pending[k] === null) delete c[k]; else c[k] = g.pending[k]; } c.digest = hex(g.vmid + Object.keys(c).length, 40); return OK(fmtOut(c, o)); }
    if (seg[0] === 'nodes' && P.nodes[seg[1]] && seg[2] === 'qemu' && seg[4] === 'pending') { const g = qconf(seg[1], seg[3]); if (!g) return noConf(seg[1], seg[3]); return OK(fmtOut([...new Set(Object.keys(g.conf).concat(Object.keys(g.pending)))].sort().map(k => ({ key: k, value: g.conf[k] == null ? '' : g.conf[k], pending: g.pending[k] == null ? '' : g.pending[k], delete: g.pending[k] === null ? 1 : '' })), o, ['key', 'value', 'pending', 'delete'])); }
    if (path === '/cluster/backup') return OK(fmtOut(P.jobs.map(j => Object.assign({}, j)), o, ['id', 'schedule', 'storage', 'vmid', 'all', 'mode', 'enabled', 'prune-backups']));
    if (seg[0] === 'cluster' && seg[1] === 'backup' && seg[2]) { const j = P.jobs.find(x => x.id === seg[2]); if (!j) return KO(`500 job '${seg[2]}' does not exist`); return OK(fmtOut(Object.assign({ type: 'vzdump' }, j), o)); }
    if (path === '/cluster/backup-info/not-backed-up') { const inc = included(L); return OK(fmtOut(Object.values(P.guests).filter(g => !inc.has(g.vmid)).sort((a, b) => a.vmid - b.vmid).map(g => ({ vmid: g.vmid, name: g.conf.name || g.conf.hostname, type: g.type })), o, ['vmid', 'name', 'type'])); }
    if (path === '/cluster/ha/status/current') return OK(fmtOut([{ id: 'quorum', type: 'quorum', status: 'OK' }].concat(Object.keys(P.ha.res).map(sid => { const g = guest(L, sid.split(':')[1]); return { id: 'service:' + sid, type: 'service', sid, node: g ? g.node : '', state: P.ha.res[sid].state, status: `${sid} (${g ? g.node : '?'}, ${P.ha.res[sid].state})` }; })), o, ['id', 'type', 'sid', 'node', 'state', 'status']));
    if (path === '/cluster/ha/resources') return OK(fmtOut(Object.keys(P.ha.res).map(sid => Object.assign({ sid }, P.ha.res[sid])), o, ['sid', 'state', 'max_restart', 'max_relocate']));
    if (path === '/cluster/ha/rules') return OK(fmtOut(Object.keys(P.ha.rules).map(k => { const r = P.ha.rules[k]; return { rule: k, type: r.type, resources: r.resources.join(','), nodes: r.nodes ? Object.keys(r.nodes).join(',') : '', strict: r.strict == null ? '' : r.strict, affinity: r.affinity || '' }; }), o, ['rule', 'type', 'resources', 'nodes', 'strict', 'affinity']));
    if (path === '/storage') return OK(fmtOut(Object.keys(P.storages).map(s => ({ storage: s, type: P.storages[s].type, content: P.storages[s].content.join(','), shared: P.storages[s].shared ? 1 : 0 })), o, ['storage', 'type', 'content', 'shared']));
    if (path === '/version') return OK(fmtOut({ release: '9.1', repoid: '8b0d3ad1f6a7e1c4', version: '9.1.2' }, o));
    return nf();
  }
  if (verb === 'set' && seg[0] === 'nodes' && P.nodes[seg[1]] && seg[2] === 'qemu' && seg[4] === 'config') {
    const g = qconf(seg[1], seg[3]); if (!g) return noConf(seg[1], seg[3]);
    const r = qmSet(Object.assign({}, ctx, { node: seg[1] }), g, Object.assign({}, o, { noborder: undefined, noheader: undefined, all: undefined, enabled: undefined, current: undefined }), 'set');
    if (!r.code) ctx.ev({ t: 'qm-set', id: g.vmid });
    return r.code ? r : OK('');
  }
  if (verb === 'create' && seg[0] === 'nodes' && P.nodes[seg[1]] && seg[2] === 'qemu' && seg[4] === 'status') {
    const g = qconf(seg[1], seg[3]); if (!g) return noConf(seg[1], seg[3]);
    const act = seg[5], upid = `UPID:${seg[1]}:000${hex(g.vmid, 5).toUpperCase()}:0${hex(g.vmid + 1, 7).toUpperCase()}:${L.clock.toString(16).toUpperCase()}:qm${act}:${g.vmid}:root@pam:`;
    if (act === 'reboot') { if (g.status !== 'running') return KO(`VM ${g.vmid} not running`); applyPending(g); g.up = 1; tick(L, 25); ctx.ev({ t: 'qm-reboot', id: g.vmid }); return OK(upid); }
    if (act === 'start') { if (g.status === 'running') return KO(`VM ${g.vmid} already running`); if (haOf(L, g.vmid)) haOf(L, g.vmid).state = 'started'; startGuest(L, g); return OK(upid); }
    if (act === 'shutdown' || act === 'stop') { if (g.status !== 'running') return KO(`VM ${g.vmid} not running`); g.status = 'stopped'; tick(L, 20); return OK(upid); }
    return nf();
  }
  if ((verb === 'create' && path === '/cluster/backup') || (verb === 'set' && seg[0] === 'cluster' && seg[1] === 'backup' && seg[2])) {
    const j = verb === 'set' ? P.jobs.find(x => x.id === seg[2]) : {};
    if (!j) return KO(`500 job '${seg[2]}' does not exist`);
    const errs = [], st = o.storage || j.storage;
    if (!st) errs.push('storage: property is missing and it is not optional'); else if (!P.storages[st] || !P.storages[st].content.includes('backup')) errs.push(`storage: storage '${st}' does not support backups`);
    if (verb === 'create' && !o.schedule) errs.push('schedule: property is missing and it is not optional');
    if (o.schedule && !/^(daily|weekly|monthly|hourly|(mon|tue|wed|thu|fri|sat|sun)(\.\.(mon|tue|wed|thu|fri|sat|sun))?(,(mon|tue|wed|thu|fri|sat|sun))*( \d{1,2}:\d{2})?|\d{1,2}:\d{2}|\*\/\d+|\d{1,2}(,\d{1,2})*:\d{2})$/.test(o.schedule)) errs.push(`schedule: value does not match the regex pattern`);
    if (o.mode && !['snapshot', 'suspend', 'stop'].includes(o.mode)) errs.push(`mode: value '${o.mode}' does not have a value in the enumeration 'snapshot, suspend, stop'`);
    if (o['prune-backups'] && !/^keep-(last|hourly|daily|weekly|monthly|yearly)=\d+(,keep-(last|hourly|daily|weekly|monthly|yearly)=\d+)*$/.test(o['prune-backups'])) errs.push(`prune-backups: invalid format - format error`);
    if (o.vmid && !/^\d+(,\d+)*$/.test(o.vmid)) errs.push(`vmid: invalid format - value does not look like a valid VM ID list`);
    if (verb === 'create' && !o.vmid && o.all !== '1' && !o.pool) errs.push(`vmid: property is missing and it is not optional`);
    if (errs.length) return KO(`400 Parameter verification failed.\n${errs.join('\n')}\n\npvesh ${verb} ${path} [OPTIONS]`);
    if (verb === 'create') { j.id = 'backup-' + hex(L.clock % 9973 + P.jobs.length, 8) + '-' + hex(P.jobs.length + 3, 4); j.enabled = 1; P.jobs.push(j); }
    ['schedule', 'storage', 'mode', 'prune-backups', 'comment', 'notes-template', 'exclude', 'notification-mode'].forEach(k => { if (o[k] != null) j[k] = o[k]; });
    if (o.vmid) { j.vmid = o.vmid; delete j.all; }
    if (o.all === '1') { j.all = 1; delete j.vmid; }
    if (o.enabled != null) j.enabled = +o.enabled;
    if (!j.mode) j.mode = 'snapshot';
    ctx.ev({ t: 'backup-job', id: j.id }); return OK('');
  }
  if (verb === 'delete' && seg[0] === 'cluster' && seg[1] === 'backup' && seg[2]) { const i = P.jobs.findIndex(x => x.id === seg[2]); if (i < 0) return KO(`500 job '${seg[2]}' does not exist`); P.jobs.splice(i, 1); return OK(''); }
  if (verb === 'usage') return OK(path.includes('backup') ? `USAGE: pvesh create /cluster/backup --schedule <string> --storage <storage-id> [--vmid <string> | --all <boolean>] [--mode <snapshot|suspend|stop>] [--prune-backups <keep-...>] [--notes-template <string>] [--comment <string>]` : `USAGE: pvesh get ${path} [OPTIONS] [FORMAT_OPTIONS]`);
  return nf();
};
// VM couvertes par une tâche de sauvegarde planifiée active
function included(L) {
  const inc = new Set();
  L.pve.jobs.filter(j => j.enabled).forEach(j => { if (j.all) Object.keys(L.pve.guests).forEach(x => { if (!String(j.exclude || '').split(',').includes(x)) inc.add(+x); }); else String(j.vmid || '').split(',').forEach(x => inc.add(+x)); });
  return inc;
}
VZ.included = included;

// --- fichiers dynamiques de /etc/pve (pmxcfs) : ce que cat montre reflète l'état du cluster
VZ.pveFile = (L, node, p) => {
  const P = L.pve;
  const m = p.match(/^\/etc\/pve\/(?:nodes\/([\w-]+)\/)?(qemu-server|lxc)\/(\d+)\.conf$/);
  if (m) { const g = guest(L, m[3]); const n = m[1] || node; if (!g || g.node !== n || (m[2] === 'lxc') !== (g.type === 'lxc')) return null; let s = sortedConf(g.conf); if (Object.keys(g.pending).length) s += '\n\n[PENDING]\n' + Object.keys(g.pending).sort().map(k => g.pending[k] === null ? `delete: ${k}` : `${k}: ${g.pending[k]}`).join('\n'); return s + '\n'; }
  if (p === '/etc/pve/storage.cfg') return Object.keys(P.storages).map(s => { const S = P.storages[s]; const kv = {}; Object.keys(S).forEach(k => { if (!['type', 'totalG', 'shared', 'content'].includes(k)) kv[k] = S[k]; }); kv.content = S.content.join(','); if (S.type === 'pbs') kv.username = 'prox@pbs!backup'; return `${S.type}: ${s}\n` + Object.keys(kv).map(k => `\t${k} ${kv[k] === true ? 1 : kv[k] === false ? 0 : kv[k]}`).join('\n'); }).join('\n\n') + '\n';
  if (p === '/etc/pve/jobs.cfg') return P.jobs.map(j => `vzdump: ${j.id}\n` + Object.keys(j).filter(k => k !== 'id').map(k => `\t${k} ${j[k]}`).join('\n')).join('\n\n') + (P.jobs.length ? '\n' : '');
  if (p === '/etc/pve/ha/resources.cfg') return Object.keys(P.ha.res).map(sid => `${sid.split(':')[0]}: ${sid.split(':')[1]}\n\tmax_relocate ${P.ha.res[sid].max_relocate}\n\tmax_restart ${P.ha.res[sid].max_restart}\n\tstate ${P.ha.res[sid].state}`).join('\n\n') + '\n';
  if (p === '/etc/pve/ha/rules.cfg') return Object.keys(P.ha.rules).map(k => { const r = P.ha.rules[k]; return `${r.type}: ${k}\n\tresources ${r.resources.join(',')}\n` + (r.type === 'node-affinity' ? `\tnodes ${Object.keys(r.nodes).map(n => r.nodes[n] ? n + ':' + r.nodes[n] : n).join(',')}\n\tstrict ${r.strict}` : `\taffinity ${r.affinity}`); }).join('\n\n') + '\n';
  return undefined;
};
VZ.pveDirs = { '/etc/pve': ['corosync.conf', 'ha', 'jobs.cfg', 'lxc', 'nodes', 'qemu-server', 'storage.cfg'], '/etc/pve/ha': ['resources.cfg', 'rules.cfg'] };
})(typeof window !== 'undefined' ? window : globalThis);
