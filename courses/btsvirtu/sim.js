/* Uptime · Machines virtuelles (BTS SIO SISR) — modèle du monde, sans DOM.
   Un seul serveur Proxmox VE 9.3 (pve-labo), ses machines virtuelles, leurs systèmes Debian, et le poste de l'apprenant.
   La console web et le terminal passent par les mêmes outils (qm, pvesm, pveum, pvesh) : une seule vérité, L.
   Base : le moteur du cours « virtu » (copié, réduit à un nœud), complété par l'installateur, les systèmes invités,
   les instantanés qui reviennent vraiment en arrière, les modèles et les clones. */
(function (G) {
'use strict';
const X = G.BVM = {};

// ===================================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const pad = (s, n) => { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); };
const lpad = (s, n) => { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; };
const two = n => String(n).padStart(2, '0');
function table(rows, heads, o = {}) {
  const w = heads.map((h, i) => Math.max(String(h).length, ...rows.map(r => String(r[i] == null ? '' : r[i]).length))), right = o.right || [];
  const line = r => r.map((c, i) => right.includes(i) ? lpad(c == null ? '' : c, w[i]) : pad(c == null ? '' : c, w[i])).join(o.sep || '  ').replace(/\s+$/, '');
  return [line(heads)].concat(rows.map(line)).join('\n');
}
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function hex(seed, n) { const r = rng(Math.imul(seed + 11, 2654435761)); let s = ''; while (s.length < n) s += Math.floor(r() * 16).toString(16); return s; }
function uuid(seed) { const h = hex(seed, 32); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; }
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function fp(seed) { const r = rng(Math.imul(seed + 5, 1597334677)); let s = ''; while (s.length < 43) s += B64[Math.floor(r() * 64)]; return 'SHA256:' + s; }
const GiB = 1024 ** 3;
const T0 = Date.UTC(2027, 1, 1, 8, 0, 0) / 1000; // lundi 1er février 2027, 9 h à Paris
const D = t => new Date((t + 3600) * 1000);
const iso = t => { const d = D(t); return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; };
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], MEN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], JEN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const frT = t => { const d = D(t); return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; };
const cT = t => { const d = D(t); return `${JEN[d.getUTCDay()]} ${MEN[d.getUTCMonth()]} ${lpad(d.getUTCDate(), 2)} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} CET ${d.getUTCFullYear()}`; };
const gfmt = g => g >= 10 ? `${Math.round(g)}G` : g >= 1 ? `${g.toFixed(1)}G` : `${Math.round(g * 1024)}M`;
X.util = { clone, pad, lpad, two, table, rng, hex, uuid, fp, GiB, iso, frT, cT, gfmt, T0 };

const PW = X.PW = 'Velo-Bleu-42';
const ISO_DEB = X.ISO_DEB = 'debian-13.8.0-amd64-netinst.iso';
const ev = (L, t, o) => { (L.ev = L.ev || []).push(Object.assign({ t, at: L.clock }, o || {})); if (L.ev.length > 600) L.ev.splice(0, L.ev.length - 600); };
X.ev = ev;

// ===================================================================================== fichiers d'une machine (poste, pve-labo, invités)
function norm(p, cwd) {
  const parts = (String(p || '').startsWith('/') ? p : (cwd || '/') + '/' + (p || '')).split('/'), out = [];
  for (const s of parts) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return '/' + out.join('/');
}
const up = p => p.slice(0, p.lastIndexOf('/')) || '/';
const FS = X.fs = {
  norm, up,
  mk(M, p, own) { let c = ''; for (const s of p.split('/').filter(Boolean)) { c += '/' + s; if (!M.fs[c]) M.fs[c] = { d: 1, o: own || 'root' }; } },
  put(M, p, c, own, t) { FS.mk(M, up(p), own); M.fs[p] = { c: String(c), o: own || 'root', t: t || 0 }; },
  ls(M, p) { const pre = p === '/' ? '/' : p + '/'; return Object.keys(M.fs).filter(k => k !== '/' && k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(k => k.slice(pre.length)).filter(Boolean).sort(); },
  rm(M, p) { Object.keys(M.fs).forEach(k => { if (k === p || k.startsWith(p + '/')) delete M.fs[k]; }); },
};
function machine(kind, host, users, o) {
  const M = Object.assign({ kind, host, users, fs: { '/': { d: 1, o: 'root' } }, pkgs: ['openssh-server', 'sudo', 'curl'], svc: { ssh: { on: 1, boot: 1 }, cron: { on: 1, boot: 1 } }, apt: 0, hk: 1, mid: '', drift: 0 }, o || {});
  ['/etc', '/tmp', '/var/log', '/srv', '/root', '/home', '/mnt'].forEach(d => FS.mk(M, d));
  FS.put(M, '/etc/hostname', host + '\n');
  users.forEach(u => { if (u.n !== 'root') FS.mk(M, '/home/' + u.n, u.n); M.fs['/home/' + u.n] && (M.fs['/home/' + u.n].o = u.n); });
  return M;
}
// système Debian d'une machine virtuelle. need = ce que l'application réclame pour bien tourner
function debian(host, o = {}) {
  const M = machine('deb', host, [{ n: 'alternant', pw: o.pw || PW, sudo: true }], { disks: { scsi0: { fs: 'ext4', mnt: '/', fsG: o.rootG || 18.6, used: o.used || 1.7 } }, need: o.need || { c: 0.2, m: 0.4 }, hk: o.hk || (host.length * 131 + host.charCodeAt(0)), mid: hex(host.length * 77 + host.charCodeAt(0), 32), app: o.app || null });
  FS.put(M, '/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${host}.aurora.local\t${host}\n`);
  FS.put(M, '/etc/debian_version', '13.8\n');
  FS.put(M, '/etc/machine-id', M.mid + '\n');
  FS.put(M, '/etc/network/interfaces', o.net || '# Carte principale : adresse demandée au serveur DHCP\nauto lo\niface lo inet loopback\n\nallow-hotplug ens18\niface ens18 inet dhcp\n');
  FS.mk(M, '/etc/network/interfaces.d'); FS.mk(M, '/etc/ssh');
  FS.put(M, '/etc/ssh/ssh_host_ed25519_key.pub', `ssh-ed25519 ${fp(M.hk)} root@${host}\n`);
  if (o.agent) { M.pkgs.push('qemu-guest-agent'); M.svc['qemu-guest-agent'] = { on: 1, boot: 1 }; }
  if (o.web) { M.pkgs.push('nginx'); M.svc.nginx = { on: 1, boot: 1 }; FS.put(M, '/var/www/html/index.html', o.web + '\n'); }
  return M;
}
X.debian = debian; X.machine = machine;

// ===================================================================================== chaînes de propriétés Proxmox
const NICS = ['virtio', 'e1000', 'e1000e', 'rtl8139', 'vmxnet3'];
function prop(s) {
  const o = {};
  String(s || '').split(',').forEach((kv, i) => { if (!kv) return; const j = kv.indexOf('='); if (j < 0) { if (i === 0) o._ = kv; else o[kv] = '1'; return; } const k = kv.slice(0, j), v = kv.slice(j + 1); if (i === 0 && NICS.includes(k)) { o._ = k; o.mac = v; } else o[k] = v; });
  return o;
}
const isDisk = k => /^(scsi|sata|ide|virtio)\d+$/.test(k), isNet = k => /^net\d+$/.test(k), isCd = v => /media=cdrom/.test(v || '');
const diskKeys = c => Object.keys(c).filter(k => isDisk(k) && !isCd(c[k])).sort();
const netKeys = c => Object.keys(c).filter(isNet).sort();
const cdKey = c => Object.keys(c).find(k => isDisk(k) && isCd(c[k])) || null;
const volOf = v => String(v || '').split(',')[0];
const cores = g => +(g.conf.cores || 1) * +(g.conf.sockets || 1), memG = g => +(g.conf.memory || 512) / 1024;
const sizeOf = v => { const m = String(v || '').match(/size=([\d.]+)([GMT])/); return m ? (m[2] === 'T' ? +m[1] * 1024 : m[2] === 'M' ? +m[1] / 1024 : +m[1]) : 0; };
Object.assign(X, { prop, isDisk, isNet, isCd, diskKeys, netKeys, cdKey, volOf, cores, memG, sizeOf, NICS });

// ===================================================================================== hôte Proxmox
const HOST = X.HOST = { name: 'pve-labo', ip: '10.10.20.30', cpu: 'Intel(R) Xeon(R) E-2388G CPU @ 3.20GHz', cores: 8, threads: 16, memG: 32, ownG: 2.6, ver: '9.3.2', kernel: '7.0.14-4-pve', qemu: '11.1.0' };
const guest = (L, id) => L.pve.guests[String(id)] || null;
const guests = L => Object.values(L.pve.guests).sort((a, b) => a.vmid - b.vmid);
const running = L => guests(L).filter(g => g.status === 'running');
const osUse = g => g.status !== 'running' ? 0 : Math.min(memG(g) * 0.96, g.os ? g.os.need.m + 0.25 : 0.2);
const memUsed = L => HOST.ownG + running(L).reduce((a, g) => a + osUse(g), 0);
const memPromised = L => running(L).reduce((a, g) => a + memG(g), 0);
function cpuLoad(g) { return g.status !== 'running' ? 0 : g.os ? Math.min(0.99, Math.max(0.01, g.os.need.c / cores(g) * 0.92)) : 0.03; }
const hostCpu = L => Math.min(1, 0.02 + running(L).reduce((a, g) => a + cpuLoad(g) * cores(g), 0) / HOST.threads);
const store = v => String(v).split(':')[0];
function volUsed(L, v) {
  const g = guest(L, v.vmid); if (!g) return v.usedG || 0; const k = Object.keys(g.conf).find(x => volOf(g.conf[x]) === v.volid); let u = 0;
  if (g.os && k && g.os.disks[k]) u = g.os.disks[k].used; if (v.base) u = Math.max(0.1, u - (v.baseUsed || 0));
  return Math.min(v.sizeG, u) + g.snaps.reduce((a, s) => a + (s.grow || 0), 0);
}
function storeUsed(L, s) {
  if (s === 'local') return 9.4 + L.pve.isos.reduce((a, i) => a + i.g, 0);
  return L.pve.vols.filter(v => store(v.volid) === s).reduce((a, v) => a + volUsed(L, v), 0);
}
Object.assign(X, { guest, guests, running, memUsed, memPromised, hostCpu, cpuLoad, osUse, storeUsed, volUsed });
function newVol(L, st, id, g, pre) { let i = 0; pre = pre || 'vm'; while (L.pve.vols.some(v => v.volid === `${st}:${pre}-${id}-disk-${i}` || v.volid === `${st}:base-${id}-disk-${i}`)) i++; const volid = `${st}:${pre}-${id}-disk-${i}`; L.pve.vols.push({ volid, vmid: +id, sizeG: g }); return volid; }
function mac(L, id) { L.n = (L.n || 0) + 1; const h = hex(+id * 31 + L.n * 7, 6).toUpperCase(); return `BC:24:11:${h.slice(0, 2)}:${h.slice(2, 4)}:${h.slice(4, 6)}`; }
X.mac = mac;
// ajoute une VM toute prête (préparation du monde et des missions)
function addVm(L, id, name, o = {}) {
  const c = Object.assign({ name, memory: String(o.mem || 2048), cores: String(o.cores || 1), sockets: '1', cpu: 'x86-64-v2-AES', ostype: o.ostype || 'l26', scsihw: 'virtio-scsi-single', boot: 'order=scsi0;ide2;net0', smbios1: 'uuid=' + uuid(id), vmgenid: uuid(id + 7000), meta: `creation-qemu=11.1.0,ctime=${T0 - 86400 * 60}`, numa: '0' }, o.conf || {});
  const g = { vmid: +id, status: 'stopped', conf: c, pending: {}, snaps: [], os: o.os || null, up: 0, boots: 0, inst: null, tpl: false };
  L.pve.guests[id] = g;
  (o.disks || [20]).forEach((s, i) => { c['scsi' + i] = `${newVol(L, 'local-lvm', id, s)},iothread=1,size=${s}G`; });
  if (!('ide2' in c)) c.ide2 = 'none,media=cdrom'; if (c.ide2 === null) delete c.ide2;
  if (!('net0' in c)) c.net0 = `virtio=${mac(L, id)},bridge=vmbr0,firewall=1`;
  if (o.agent !== false && o.os) c.agent = '1';
  if (o.run) { g.status = 'running'; g.up = L.clock - 86400 * (o.days || 6); g.boots = 1; g.agentOn = /^1|enabled=1/.test(c.agent || ''); netUp(L, g); }
  return g;
}
X.addVm = addVm;

// ===================================================================================== réseau : qui a quelle adresse, qui joint qui
const ip2 = s => { const p = String(s).split('.').map(Number); return p.length === 4 && p.every(n => n >= 0 && n < 256 && !isNaN(n)) ? ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3] : null; };
const sameNet = (a, b, l) => { const m = l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0; return ((ip2(a) & m) >>> 0) === ((ip2(b) & m) >>> 0); };
X.ip2 = ip2; X.sameNet = sameNet;
const devOf = k => 'ens' + (18 + +k.slice(3)); X.devOf = devOf;
const bridge = (L, n) => L.pve.net.find(b => b.if === n && b.type === 'bridge' && !b.neu) || null; X.bridge = bridge;
const DHCP = { '': '10.10.20', 10: '10.10.10', 50: '10.10.50', 60: '10.10.60' }; // VLAN connus du switch de la salle serveurs
// une carte est vivante si la VM tourne, le pont existe et le câble virtuel est branché
function nic(L, g, k) { const p = prop(g.conf[k]); if (g.status !== 'running' || !g.conf[k]) return null; return { k, dev: devOf(k), mac: p.mac, br: p.bridge, tag: p.tag || '', up: p.link_down !== '1' && !!bridge(L, p.bridge) }; }
const wired = (L, n) => { const b = bridge(L, n.br); return !!(b && b.ports); };
function lease(L, n) { const pre = DHCP[n.tag]; if (!pre || !n.up || !wired(L, n)) return null; const key = n.mac + '/' + n.tag; if (!L.pve.leases[key]) { L.pve.nextLease = (L.pve.nextLease || 150) + 1; L.pve.leases[key] = `${pre}.${L.pve.nextLease}`; } return L.pve.leases[key]; }
// ce que disent les fichiers /etc/network/interfaces de l'invité
function ifcfg(os) {
  const txt = [os.fs['/etc/network/interfaces']].concat(Object.keys(os.fs).filter(k => k.startsWith('/etc/network/interfaces.d/')).map(k => os.fs[k])).filter(f => f && !f.d).map(f => f.c).join('\n'); const out = {}; let cur = null, auto = {};
  txt.split('\n').forEach(l => { let m; if ((m = l.match(/^\s*(?:auto|allow-hotplug)\s+(.+)/))) m[1].trim().split(/\s+/).forEach(d => { auto[d] = 1; }); else if ((m = l.match(/^\s*iface\s+(\S+)\s+inet\s+(\S+)/))) cur = out[m[1]] = { mode: m[2] }; else if (cur && (m = l.match(/^\s*(address|gateway)\s+(\S+)/))) cur[m[1]] = m[2]; });
  Object.keys(out).forEach(d => { out[d].auto = !!auto[d]; }); return out;
}
X.ifcfg = ifcfg;
function ifUp(L, g, dev) { const c = ifcfg(g.os)[dev]; if (!c) return null; const n = netKeys(g.conf).map(k => nic(L, g, k)).find(x => x && x.dev === dev); if (!n) return null; if (c.mode === 'dhcp') g.addr[dev] = { dhcp: 1, ip: lease(L, n), l: 24 }; else if (c.mode === 'static' && c.address) { const [a, l] = c.address.split('/'); g.addr[dev] = { ip: a, l: +(l || 24), gw: c.gateway || null }; } return g.addr[dev]; }
function netUp(L, g) { g.addr = {}; if (!g.os || g.os.kind !== 'deb') return; const c = ifcfg(g.os); Object.keys(c).forEach(d => { if (d !== 'lo' && c[d].auto) ifUp(L, g, d); }); }
// branchement à chaud : une carte en DHCP garde son bail tant que la VM ne redemande rien, mais il ne sert plus sur un autre réseau
X.netUp = netUp; X.ifUp = ifUp; X.nic = nic;
function addrs(L, g) { if (!g || g.status !== 'running' || !g.addr) return []; return netKeys(g.conf).map(k => { const n = nic(L, g, k); const a = g.addr[n.dev]; return Object.assign({}, n, a && a.ip ? { ip: a.ip, l: a.l, gw: a.dhcp ? a.ip.replace(/\.\d+$/, '.1') : a.gw || null, dhcp: !!a.dhcp } : { ip: null }); }); }
X.addrs = addrs;
const mainIp = (L, g) => { const a = addrs(L, g).find(x => x.ip); return a ? a.ip : null; }; X.mainIp = mainIp;
const alive = g => g && g.status === 'running' && g.os && !g.inst;
// segment = même pont + même VLAN ; le LAN d'Aurora est ce qu'il y a derrière le port physique de vmbr0
const seg = (L, n) => wired(L, n) ? 'lan' + (n.tag || '') : n.br + '/' + n.tag;
const EXT = { '10.10.20.1': 'passerelle', '10.10.20.53': 'dns', '10.10.10.1': 'passerelle', '10.10.50.1': 'passerelle', '10.10.20.40': 'caisse de la boutique', '10.10.20.11': 'srv-docs' }; X.EXT = EXT;
// from : 'poste', 'pve' ou une VM ; retourne { ok, who } — aller ET retour sont exigés
function owner(L, ip, segs) { for (const g of guests(L)) for (const a of addrs(L, g)) if (a.ip === ip && a.up && (!segs || segs(a))) return { g, a }; return null; }
function reach(L, from, ip) {
  if (ip === '127.0.0.1') return { ok: true, who: from };
  const lanOk = a => /^lan/.test(seg(L, a)) && (() => { const pre = DHCP[a.tag]; return pre && sameNet(a.ip, pre + '.0', 24); })();
  if (from === 'poste' || from === 'pve') {
    if (from === 'pve') { for (const b of L.pve.net) if (b.type === 'bridge' && !b.neu && b.cidr && b.if !== 'vmbr0') { const [a, l] = b.cidr.split('/'); if (ip === a) return { ok: true, who: 'pve' }; if (sameNet(a, ip, +l)) { const o = owner(L, ip, x => x.br === b.if); return o ? { ok: true, who: o.g } : { ok: false }; } } }
    if (ip === HOST.ip) return { ok: true, who: 'pve' }; if (ip === '10.10.10.57') return { ok: true, who: 'poste' };
    const o = owner(L, ip, lanOk); if (o) return { ok: true, who: o.g }; return EXT[ip] ? { ok: true, who: 'ext' } : { ok: false };
  }
  const mine = addrs(L, from).filter(a => a.up && a.ip); if (mine.some(a => a.ip === ip)) return { ok: true, who: from };
  const dir = mine.find(a => sameNet(a.ip, ip, a.l));
  if (dir) { const s = seg(L, dir), o = owner(L, ip, a => seg(L, a) === s && sameNet(a.ip, dir.ip, a.l)); if (o) return { ok: true, who: o.g }; if (/^lan/.test(s)) { if (ip === HOST.ip) return { ok: true, who: 'pve' }; if (EXT[ip] && lanOk(dir)) return { ok: true, who: 'ext' }; } const b = bridge(L, dir.br); if (b && b.cidr && b.cidr.split('/')[0] === ip) return { ok: true, who: 'pve' }; return { ok: false }; }
  const via = mine.find(a => a.gw && lanOk(a)); if (!via) return { ok: false, noroute: !mine.some(a => a.gw) };
  const r = reach(L, 'poste', ip); return r;
}
X.reach = reach;
const online = (L, g) => addrs(L, g).some(a => a.up && a.gw && /^lan/.test(seg(L, a))); X.online = online;
// deux machines avec la même adresse sur le même réseau : la caisse de la boutique en souffre
function conflict(L, g) { return addrs(L, g).filter(a => a.up && a.ip && /^lan/.test(seg(L, a)) && (EXT[a.ip] || guests(L).some(h => h !== g && addrs(L, h).some(b => b.up && b.ip === a.ip && seg(L, b) === seg(L, a))))).map(a => a.ip); }
X.conflict = conflict;

// ===================================================================================== démarrage : que voit-on à l'écran ?
function bootState(L, g) {
  if (!g || g.status !== 'running') return { st: 'off' };
  if (g.inst) return { st: 'installer' };
  if (g.os) return { st: 'ok', agent: !!(g.agentOn && g.os.svc['qemu-guest-agent'] && g.os.svc['qemu-guest-agent'].on) };
  return { st: 'noboot' };
}
X.bootState = bootState;
function powerOn(L, g) { // l'ordre d'amorçage est suivi périphérique par périphérique
  g.status = 'running'; g.up = L.clock; g.boots++; g.agentOn = /^1|enabled=1/.test(g.conf.agent || ''); g.inst = null;
  const order = (prop(g.conf.boot).order || diskKeys(g.conf).concat(cdKey(g.conf) || []).join(';')).split(';');
  let from = null;
  for (const k of order) { const v = g.conf[k]; if (!v) continue; if (isCd(v)) { if (/iso\//.test(v)) { from = 'cd'; break; } continue; } if (isDisk(k) && g.os && g.os.disks[k] && g.os.disks[k].mnt === '/') { from = 'disk'; break; } }
  g.from = from;
  if (from === 'cd') { const n = volOf(g.conf[cdKey(g.conf)]); g.inst = { iso: n, step: 0, d: {} }; if (g.os) g.osHold = 1; }
  if (from === 'disk') { const tab = (g.os.fs['/etc/fstab'] || {}).c || ''; Object.values(g.os.disks).forEach(d => { if (d.mnt !== '/') { const l = tab.split('\n').find(x => !/^\s*#/.test(x) && x.trim() && x.split(/\s+/)[1] === (d.was || d.mnt)); d.was = d.was || d.mnt; d.mnt = l ? d.was : null; } }); Object.values(g.os.svc).forEach(s => { s.on = s.boot ? 1 : 0; }); netUp(L, g); const c = conflict(L, g); if (c.length) { ev(L, 'conflict', { id: g.vmid, ip: c[0] }); } } else g.addr = {};
  if (from === 'disk' && g.os.svc.nginx && g.os.broken) g.os.svc.nginx.on = 0;
}
function applyPending(g) { for (const k in g.pending) { if (g.pending[k] === null) delete g.conf[k]; else g.conf[k] = g.pending[k]; } g.pending = {}; }
function powerOff(g) { g.status = 'stopped'; g.up = 0; g.inst = null; g.addr = {}; applyPending(g); }
Object.assign(X, { powerOn, powerOff, applyPending });
// fin de l'installateur : le système arrive sur le premier disque
X.finishInstall = (L, g) => {
  const d = g.inst.d, k = diskKeys(g.conf)[0], size = sizeOf(g.conf[k]);
  g.os = debian(d.host || 'debian', { pw: d.pw, rootG: +(size * 0.93).toFixed(1), used: d.desktop ? 5.8 : 1.6, need: d.desktop ? { c: 0.6, m: 1.6 } : null, hk: g.vmid * 17 });
  g.os.users = [{ n: d.user || 'alternant', pw: d.pw, sudo: true }]; FS.mk(g.os, '/home/' + (d.user || 'alternant'), d.user || 'alternant'); g.os.fs['/home/' + (d.user || 'alternant')].o = d.user || 'alternant'; if (d.user && d.user !== 'alternant') FS.rm(g.os, '/home/alternant');
  if (d.ssh === false) { g.os.pkgs = g.os.pkgs.filter(p => p !== 'openssh-server'); delete g.os.svc.ssh; }
  L.clock += 540; ev(L, 'install', { id: g.vmid, host: d.host }); powerOn(L, g);
};

// ===================================================================================== monde de départ
function world() {
  const L = { clock: T0, n: 0, ev: [], ui: {}, R: {}, m: {}, pve: { guests: {}, vols: [], tasks: [], leases: {}, nextLease: 150, isos: [{ n: ISO_DEB, g: 0.8, b: 838860800 }, { n: 'virtio-win-0.1.285.iso', g: 0.7, b: 754991104 }],
    stores: { local: { type: 'dir', content: ['iso', 'vztmpl', 'backup', 'import'], g: 94 }, 'local-lvm': { type: 'lvmthin', content: ['images', 'rootdir'], g: 348 } },
    net: [{ if: 'nic0', type: 'eth', auto: 0 }, { if: 'nic1', type: 'eth', auto: 0 }, { if: 'vmbr0', type: 'bridge', auto: 1, ports: 'nic0', cidr: '10.10.20.30/24', gw: '10.10.20.1', vlan: 1, cmt: 'Réseau des serveurs' }], netDirty: false,
    users: [{ id: 'root@pam', on: 1, cmt: 'Administrateur', pw: PW }, { id: 'quentin@pve', on: 1, first: 'Quentin', cmt: 'Administrateur du labo', pw: 'x' }, { id: 'lea@pve', on: 1, first: 'Léa', cmt: 'Centre de services', pw: PW }], acl: [{ path: '/', ug: 'quentin@pve', role: 'PVEAdmin', prop: 1 }],
    notes: '**pve-labo** : serveur d\'essais du service informatique.\nAucune machine de production ici.' } };
  L.m.poste = machine('poste', 'poste-alt', [{ n: 'alternant', pw: PW, sudo: false }]);
  FS.put(L.m.poste, '/home/alternant/LISEZMOI.txt', 'Serveur de labo : ssh root@pve-labo (ta clé est déjà installée)\nConsole web    : https://pve-labo.aurora.local:8006\n', 'alternant');
  L.m.pve = machine('pve', 'pve-labo', [{ n: 'root', pw: 'x', sudo: true }]);
  FS.mk(L.m.pve, '/var/lib/vz/template/iso'); FS.mk(L.m.pve, '/etc/pve/qemu-server'); FS.mk(L.m.pve, '/etc/network');
  addVm(L, 101, 'intranet-test', { mem: 2048, cores: 2, run: true, days: 12, os: debian('intranet-test', { agent: true, need: { c: 0.3, m: 0.7 }, used: 3.4, web: '<h1>Intranet Aurora (test)</h1>' }), conf: { onboot: '1', tags: 'test' } });
  addVm(L, 102, 'compta-essai', { mem: 1024, cores: 1, run: true, days: 9, disks: [32], os: debian('compta-essai', { agent: true, rootG: 29.7, need: { c: 1.7, m: 2.6 }, used: 7.2, web: '<h1>Compta : version d\'essai</h1>' }), conf: { tags: 'test' } });
  addVm(L, 103, 'win11-essai', { mem: 8192, cores: 4, disks: [64], agent: false, conf: { ostype: 'win11', tags: 'windows', description: 'Essai de Windows 11. Version d\'évaluation : 90 jours, fin le 15/01/2027. Ne pas rallumer.', machine: 'pc-q35-11.1', bios: 'ovmf' } });
  L.pve.guests[103].os = { kind: 'win', need: { c: 1, m: 4 }, disks: { scsi0: { fs: 'ntfs', mnt: '/', used: 31 } }, svc: {}, fs: {}, users: [] };
  addVm(L, 104, 'vieux-wiki', { mem: 1024, cores: 1, os: debian('vieux-wiki', { agent: true, used: 2.6, web: '<h1>Ancien wiki du support</h1>' }), conf: { tags: 'archive' } });
  [[101, 'qmstart', 86400 * 12], [102, 'qmstart', 86400 * 9], [104, 'qmshutdown', 86400 * 5]].forEach(([id, t, d], i) => L.pve.tasks.push({ n: i + 1, type: t, id, user: 'quentin@pve', t0: L.clock - d, t1: L.clock - d + 3, status: 'OK', log: 'TASK OK' }));
  return L;
}
X.helpers = { debian, addVm, FS, guest, newVol, mac, netUp, T0, PW };
X.createLab = spec => {
  const L = world(); L.spec = { id: spec && spec.id }; if (spec && spec.t0) L.clock = spec.t0; guests(L).forEach(g => { if (g.status === 'running') g.up = L.clock - 86400 * 6; });
  if (spec && spec.prep) spec.prep(L, X.helpers);
  L.ev = []; L.ui = {}; L.R = {}; return L;
};
X.snapshot = L => { const R = L.R; L.R = {}; const s = JSON.stringify(L); L.R = R; return s; };
X.restore = (spec, snap) => { try { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || !L.pve || !L.m) return X.createLab(spec); L.R = {}; return L; } catch (e) { return X.createLab(spec); } };

// ===================================================================================== outils : qm, pvesm, pvesh, pveum
// Chaque outil reçoit (L, argv, user) et rend { out, code, aide? }. Les messages sont ceux de Proxmox VE, en anglais ;
// « aide » est la traduction en français que le terminal affiche à côté.
const OK = o => ({ out: o || '', code: 0 }), KO = (o, aide, code) => ({ out: o, code: code || 255, aide });
function opts(argv, flags) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (/^--?[a-z]/i.test(a) && a !== '--') { let k = a.replace(/^--?/, ''), v; const j = k.indexOf('='); if (j > 0) { v = k.slice(j + 1); k = k.slice(0, j); } else if (flags.includes(k)) v = /^[01]$/.test(argv[i + 1] || '') ? argv[++i] : '1'; else if (i + 1 < argv.length) v = argv[++i]; else { o._miss = k; continue; } o[k] = v; } else o._.push(a); }
  return o;
}
function task(L, type, id, f, user) { // toute action longue laisse une ligne dans l'historique des tâches
  const t0 = L.clock, r = f(); if (L.clock === t0) L.clock += 2;
  const n = (L.pve.tasks.length ? L.pve.tasks[L.pve.tasks.length - 1].n : 0) + 1, err = r.code ? String(r.out).split('\n').filter(Boolean).pop() : '';
  L.pve.tasks.push({ n, type, id, user: user || 'root@pam', t0, t1: L.clock, status: err || 'OK', log: (r.out ? r.out + '\n' : '') + (err ? 'TASK ERROR: ' + err : 'TASK OK') }); if (L.pve.tasks.length > 80) L.pve.tasks.shift(); return r;
}
const U = { create: 'qm create <vmid> [OPTIONS]', set: 'qm set <vmid> [OPTIONS]', clone: 'qm clone <vmid> <newid> [OPTIONS]' };
const bad = (l, u, aide) => KO(`400 Parameter verification failed.\n${l.join('\n')}\n${u}`, aide || 'un réglage n\'est pas accepté. La deuxième ligne dit lequel, et pourquoi.');
const KEYS = ['name', 'memory', 'balloon', 'cores', 'sockets', 'cpu', 'numa', 'ostype', 'scsihw', 'bios', 'machine', 'boot', 'agent', 'onboot', 'startup', 'description', 'tags', 'protection', 'vga', 'serial0', 'cpulimit', 'cpuunits', 'hotplug', 'tablet', 'template'];
const HOT = k => isNet(k) || isDisk(k) || ['name', 'description', 'tags', 'onboot', 'startup', 'protection', 'boot', 'cpulimit', 'cpuunits'].includes(k);
function check(L, id, k, v, errs) {
  if (['memory', 'balloon', 'cores', 'sockets'].includes(k)) { if (!/^\d+$/.test(v)) errs.push(`${k}: type check ('integer') failed - got '${v}'`); else if (k === 'memory' && +v < 16) errs.push('memory: value must have a minimum value of 16'); else if ((k === 'cores' || k === 'sockets') && +v < 1) errs.push(`${k}: value must have a minimum value of 1`); return; }
  if (['onboot', 'protection', 'numa'].includes(k)) { if (!/^[01]$/.test(v)) errs.push(`${k}: type check ('boolean') failed - got '${v}'`); return; }
  if (k === 'name' && !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9-]+)*$/i.test(v)) { errs.push(`name: invalid format - value does not look like a valid DNS name`); return; }
  if (k === 'agent' && !/^(0|1|enabled=[01])(,.*)?$/.test(v)) { errs.push('agent: invalid format - format error'); return; }
  if (k === 'ostype' && !['l24', 'l26', 'win10', 'win11', 'win8', 'win7', 'other', 'solaris'].includes(v)) { errs.push(`ostype: value '${v}' does not have a value in the enumeration 'other, wxp, w2k, w2k3, w2k8, wvista, win7, win8, win10, win11, l24, l26, solaris'`); return; }
  if (isNet(k)) { const o = prop(v); if (!NICS.includes(o._)) errs.push(`${k}: invalid format - format error\n${k}.model: property is missing and it is not optional`); else if (o.tag && !(+o.tag >= 1 && +o.tag <= 4094)) errs.push(`${k}: invalid format - format error\n${k}.tag: value must have a maximum value of 4094`); return; }
  if (isDisk(k)) {
    const vol = volOf(v); if (isCd(v)) { if (vol === 'none' || vol === 'cdrom') return; const m = vol.match(/^([\w-]+):iso\/(.+)$/); if (!m) errs.push(`${k}: unable to parse volume ID '${vol}'`); else if (!L.pve.stores[m[1]]) errs.push(`storage '${m[1]}' does not exist`); else if (!L.pve.isos.some(i => i.n === m[2])) errs.push(`volume '${vol}' does not exist`); return; }
    const m = vol.match(/^([\w-]+):(.+)$/); if (!m) { errs.push(`${k}: invalid format - format error\n${k}.file: property is missing and it is not optional`); return; }
    const S = L.pve.stores[m[1]]; if (!S) errs.push(`storage '${m[1]}' does not exist`); else if (/^\d+$/.test(m[2])) { if (!S.content.includes('images')) errs.push(`storage '${m[1]}' does not support vm images`); } else if (!L.pve.vols.some(x => x.volid === vol && x.vmid === +id)) errs.push(`unable to parse volume ID '${vol}'`); return;
  }
  if (!KEYS.includes(k) && !/^unused\d+$/.test(k)) errs.push(`${k}: property is not defined in schema and the schema does not allow additional properties`);
}
function qmSet(L, g, o, creating) {
  const errs = [], keys = Object.keys(o).filter(k => !['_', '_miss', 'delete', 'revert', 'start', 'storage'].includes(k)); keys.forEach(k => check(L, g.vmid, k, String(o[k]), errs));
  const del = o.delete ? o.delete.split(/[,;]+/) : []; if (errs.length) return bad(errs, creating ? U.create : U.set);
  if (o.revert) o.revert.split(',').forEach(k => delete g.pending[k]);
  const out = [];
  keys.forEach(k => {
    let v = String(o[k]);
    if (isNet(k)) { const p = prop(v), parts = v.split(','); if (!p.mac) parts[0] = `${p._}=${mac(L, g.vmid)}`; else parts[0] = `${p._}=${p.mac.toUpperCase()}`; v = parts.join(','); }
    if (isDisk(k) && !isCd(v)) { const m = volOf(v).match(/^([\w-]+):(\d+)$/); if (m) { const vol = newVol(L, m[1], g.vmid, +m[2]); v = [vol].concat(v.split(',').slice(1), `size=${+m[2]}G`).join(','); out.push(`  Logical volume "${vol.split(':')[1]}" created.`, `${k}: successfully created disk '${vol},size=${+m[2]}G'`); } }
    if (g.status === 'running' && !HOT(k) && g.conf[k] !== v) g.pending[k] = v; else { const old = g.conf[k]; g.conf[k] = v; delete g.pending[k]; if (isNet(k) && g.status === 'running' && g.os && old && !g.inst) { const d = devOf(k), a = g.addr && g.addr[d]; if (a && !a.dhcp) { const c = conflict(L, g); if (c.length) ev(L, 'conflict', { id: g.vmid, ip: c[0] }); } } }
    if (!creating) out.push(`update VM ${g.vmid}: -${k} ${o[k]}`);
  });
  del.forEach(k => { if (/^unused/.test(k)) { L.pve.vols = L.pve.vols.filter(v => v.volid !== g.conf[k]); delete g.conf[k]; } else if (isDisk(k) && !isCd(g.conf[k]) && g.conf[k]) { let u = 0; while (g.conf['unused' + u]) u++; g.conf['unused' + u] = volOf(g.conf[k]); delete g.conf[k]; if (g.os && g.os.disks) delete g.os.disks[k]; } else if (g.status === 'running' && !HOT(k)) g.pending[k] = null; else delete g.conf[k]; out.push(`update VM ${g.vmid}: -delete ${k}`); });
  return OK(out.join('\n'));
}
function startVm(L, g) {
  if (g.tpl) return KO(`you can't start a vm if it's a template`, 'un modèle ne démarre jamais : clone-le, puis démarre le clone.');
  if (g.status === 'running') return KO(`VM ${g.vmid} already running`, 'elle tourne déjà. Rien à faire.');
  const c = Object.assign({}, g.conf, g.pending), n = +(c.cores || 1) * +(c.sockets || 1), m = +c.memory / 1024;
  if (n > HOST.threads) return KO(`MAX ${HOST.threads} vcpus allowed per VM on this node`, `cette VM demande ${n} processeurs, le serveur n'en a que ${HOST.threads}. Baisse le nombre de cœurs.`);
  const cd = cdKey(c); if (cd && /iso\//.test(c[cd]) && !L.pve.isos.some(i => volOf(c[cd]).endsWith('iso/' + i.n))) return KO(`volume '${volOf(c[cd])}' does not exist`, 'le lecteur de CD virtuel contient une image ISO qui a été supprimée du stockage. Vide le lecteur, ou choisis une image présente.');
  for (const k of netKeys(c)) { const b = prop(c[k]).bridge; if (b && !bridge(L, b)) return KO(`bridge '${b}' does not exist\nkvm: -netdev type=tap,id=${k},ifname=tap${g.vmid}i${k.slice(3)},script=/usr/libexec/qemu-server/pve-bridge,downscript=/usr/libexec/qemu-server/pve-bridgedown,vhost=on: network script /usr/libexec/qemu-server/pve-bridge failed with status 512\nstart failed: QEMU exited with code 1`, `la carte réseau ${k} est branchée sur le pont ${b}, qui n'existe pas sur ce serveur.`); }
  if (m > HOST.memG + 6) return KO(`kvm: cannot set up guest memory 'pc.ram': Cannot allocate memory\nstart failed: QEMU exited with code 1`, `cette VM réclame à elle seule ${m} Gio de mémoire. Le serveur entier n'en a que ${HOST.memG}.`);
  applyPending(g); L.clock += 3; powerOn(L, g); ev(L, 'start', { id: g.vmid }); return OK('');
}
function stopVm(L, g, how) {
  if (g.status !== 'running') return KO(`VM ${g.vmid} not running`, 'elle est déjà éteinte.');
  if (how !== 'stop' && (!g.os || g.inst) ) { L.clock += 180; return KO('VM quit/powerdown failed - got timeout', 'aucun système n\'a répondu à la demande d\'arrêt. « stop » coupe le courant : ici, il n\'y a rien à abîmer.'); }
  L.clock += how === 'stop' ? 1 : 12; ev(L, how, { id: g.vmid }); if (how === 'reboot') { powerOff(g); powerOn(L, g); } else powerOff(g); return OK('');
}
const snapName = n => /^[a-z][a-z0-9_-]+$/i.test(n || '');
const HELP = `USAGE: qm <COMMAND> [ARGS] [OPTIONS]

       qm clone <vmid> <newid> [OPTIONS]
       qm config <vmid> [OPTIONS]
       qm create <vmid> [OPTIONS]
       qm delsnapshot <vmid> <snapname> [OPTIONS]
       qm destroy <vmid> [OPTIONS]
       qm disk resize <vmid> <disk> <size> [OPTIONS]
       qm disk rescan  [OPTIONS]
       qm guest cmd <vmid> <command>
       qm guest exec <vmid> [<extra-args>] [OPTIONS]
       qm list  [OPTIONS]
       qm listsnapshot <vmid>
       qm pending <vmid>
       qm reboot <vmid> [OPTIONS]
       qm reset <vmid> [OPTIONS]
       qm rollback <vmid> <snapname> [OPTIONS]
       qm set <vmid> [OPTIONS]
       qm shutdown <vmid> [OPTIONS]
       qm snapshot <vmid> <snapname> [OPTIONS]
       qm start <vmid> [OPTIONS]
       qm status <vmid> [OPTIONS]
       qm stop <vmid> [OPTIONS]
       qm template <vmid> [OPTIONS]`;
const SUBS = X.QM_SUBS = ['clone', 'config', 'create', 'delsnapshot', 'destroy', 'disk', 'guest', 'help', 'list', 'listsnapshot', 'pending', 'reboot', 'reset', 'rollback', 'set', 'shutdown', 'snapshot', 'start', 'status', 'stop', 'template'];
const FLAGS = ['full', 'start', 'vmstate', 'purge', 'destroy-unreferenced-disks', 'current', 'verbose', 'force', 'skiplock', 'overrule-shutdown', 'forceStop', 'onboot'];
const sorted = c => Object.keys(c).sort().map(k => `${k}: ${k === 'description' ? c[k].replace(/\n/g, '%0A') : c[k]}`).join('\n');
X.sorted = sorted;
function qm(L, argv, user) {
  const sub = argv[0], P = L.pve;
  if (!sub) return KO(`ERROR: no command specified\n${HELP}`, 'qm attend un verbe : list, start, config…'); if (sub === 'help') return OK(HELP);
  if (!SUBS.includes(sub)) return KO(`ERROR: unknown command 'qm ${sub}'\n${HELP}`, 'ce verbe n\'existe pas. La liste ci-dessus donne les verbes connus.');
  if (sub === 'list') { ev(L, 'list'); return OK('      VMID NAME                 STATUS     MEM(MB)    BOOTDISK(GB) PID       \n' + guests(L).map(g => { const k = diskKeys(g.conf)[0]; return `${lpad(g.vmid, 10)} ${pad(g.conf.name || '', 20)} ${pad(g.status, 10)} ${pad(g.conf.memory, 10)} ${lpad((k ? sizeOf(g.conf[k]) : 0).toFixed(2), 12)} ${pad(g.status === 'running' ? 1000 + g.vmid * 13 : 0, 10)}`; }).join('\n')); }
  const two2 = sub === 'disk' || sub === 'guest', s2 = two2 ? argv[1] : null, i0 = argv.indexOf('--');
  const o = opts((i0 > 0 ? argv.slice(0, i0) : argv).slice(two2 ? 2 : 1), FLAGS), id = o._[0];
  if (o._miss) return KO(`400 not enough arguments\nqm ${sub} <vmid> [OPTIONS]`, `l'option --${o._miss} attend une valeur.`);
  if (two2 && !((sub === 'disk' && ['resize', 'rescan'].includes(s2)) || (sub === 'guest' && ['cmd', 'exec'].includes(s2)))) return KO(`ERROR: unknown command 'qm ${sub} ${s2 || ''}'`, 'le simulateur connaît « qm disk resize », « qm guest cmd » et « qm guest exec ».');
  if (s2 === 'rescan') return OK('rescan volumes...');
  if (!id) return KO(`400 not enough arguments\nqm ${sub} <vmid> [OPTIONS]`, 'il manque le numéro de la machine. « qm list » les affiche.');
  if (!/^\d+$/.test(id)) return bad([`vmid: type check ('integer') failed - got '${id}'`], `qm ${sub} <vmid>`, 'qm attend le numéro de la VM, pas son nom.');
  if (sub === 'create') return task(L, 'qmcreate', +id, () => {
    if (+id < 100) return bad(['vmid: value must have a minimum value of 100'], U.create, 'les numéros commencent à 100.');
    if (guest(L, id)) return KO(`unable to create VM ${id} - VM ${id} already exists on node '${HOST.name}'`, 'ce numéro est pris. Un numéro ne sert qu\'une fois.');
    const g = P.guests[id] = { vmid: +id, status: 'stopped', conf: { memory: '512', cores: '1', sockets: '1', smbios1: 'uuid=' + uuid(+id), vmgenid: uuid(+id + 7000), meta: `creation-qemu=${HOST.qemu},ctime=${L.clock}` }, pending: {}, snaps: [], os: null, up: 0, boots: 0, inst: null, tpl: false };
    const r = qmSet(L, g, Object.assign({}, o, { _: undefined }), true); if (r.code) { delete P.guests[id]; P.vols = P.vols.filter(v => v.vmid !== +id); return r; }
    if (!g.conf.boot) g.conf.boot = 'order=' + [diskKeys(g.conf)[0], cdKey(g.conf), netKeys(g.conf)[0]].filter(Boolean).join(';');
    ev(L, 'create', { id: +id }); if (o.start === '1') { const s = startVm(L, g); if (s.code) return s; } return r;
  }, user);
  const g = guest(L, id); if (!g) return KO(`Configuration file 'nodes/${HOST.name}/qemu-server/${id}.conf' does not exist`, `aucune VM ne porte le numéro ${id}. « qm list » donne les numéros.`, 2);
  const T = (type, f) => task(L, type, g.vmid, f, user);
  switch (sub) {
    case 'status': ev(L, 'status', { id: g.vmid }); return OK(o.verbose === '1' ? `cpus: ${cores(g)}\nmaxmem: ${+g.conf.memory * 1048576}\nname: ${g.conf.name}\nstatus: ${g.status}\nuptime: ${g.up ? L.clock - g.up : 0}\nvmid: ${g.vmid}` : `status: ${g.status}`);
    case 'config': ev(L, 'config', { id: g.vmid }); return OK(sorted(Object.assign({}, g.conf, Object.fromEntries(Object.entries(g.pending).filter(([, v]) => v !== null)))));
    case 'pending': return OK([...new Set(Object.keys(g.conf).concat(Object.keys(g.pending)))].sort().map(k => (k in g.conf ? `${g.pending[k] === null ? 'del' : 'cur'} ${k}: ${g.conf[k]}` : '') + (g.pending[k] != null ? `${k in g.conf ? '\n' : ''}new ${k}: ${g.pending[k]}` : '')).join('\n'));
    case 'set': { const r = qmSet(L, g, o); if (!r.code) ev(L, 'set', { id: g.vmid }); if (!r.code && Object.keys(g.pending).length) r.aide = 'la VM tourne : ce réglage est en attente. Il s\'appliquera au prochain « qm reboot » ou après un arrêt complet.'; return r; }
    case 'start': return T('qmstart', () => startVm(L, g));
    case 'stop': return T('qmstop', () => stopVm(L, g, 'stop'));
    case 'shutdown': return T('qmshutdown', () => stopVm(L, g, 'shutdown'));
    case 'reboot': return T('qmreboot', () => stopVm(L, g, 'reboot'));
    case 'reset': return T('qmreset', () => { if (g.status !== 'running') return KO(`VM ${g.vmid} not running`, 'elle est éteinte.'); const p = g.pending; powerOn(L, g); g.pending = p; return OK(''); });
    case 'listsnapshot': ev(L, 'listsnap', { id: g.vmid }); return OK(g.snaps.map((s, i) => `${'  '.repeat(i)}\`-> ${pad(s.name, 27 - i * 2)} ${iso(s.t)}     ${s.desc || 'no-description'}`).concat(`${'  '.repeat(g.snaps.length)}\`-> ${pad('current', 27 - g.snaps.length * 2)}                         You are here!`).join('\n'));
    case 'snapshot': { const n = o._[1]; if (!n) return KO('400 not enough arguments\nqm snapshot <vmid> <snapname> [OPTIONS]', 'donne un nom à l\'instantané, par exemple avant-maj.'); if (!snapName(n)) return bad([`snapname: invalid format - invalid configuration ID '${n}'`], 'qm snapshot <vmid> <snapname> [OPTIONS]', 'un nom d\'instantané commence par une lettre. Ensuite : lettres sans accent, chiffres, tirets.');
      return T('qmsnapshot', () => { if (g.tpl) return KO(`you can't take a snapshot if it's a template`, 'un modèle est figé : il n\'a pas besoin d\'instantané.'); if (g.snaps.some(s => s.name === n)) return KO(`snapshot name '${n}' already used`, 'ce nom est déjà pris sur cette VM.'); const fz = bootState(L, g).agent;
        g.snaps.push({ name: n, t: L.clock, desc: o.description || '', ram: o.vmstate === '1' && g.status === 'running' ? 1 : 0, conf: clone(g.conf), os: g.os ? clone(g.os) : null, addr: clone(g.addr || {}), vols: P.vols.filter(v => v.vmid === g.vmid).map(v => clone(v)), grow: 0.1 }); L.clock += 3; ev(L, 'snapshot', { id: g.vmid, name: n, ram: o.vmstate === '1', drift: g.os ? g.os.drift : 0 });
        return OK((o.vmstate === '1' && g.status === 'running' ? `saving VM state and RAM using storage 'local-lvm'\ncompleted saving the VM state in 4s, saved ${(osUse(g)).toFixed(2)} GiB\n` : fz ? 'issuing guest agent \'fs-freeze\' command\nissuing guest agent \'fs-thaw\' command\n' : '') + diskKeys(g.conf).map(k => `  Logical volume "snap_${volOf(g.conf[k]).split(':')[1]}_${n}" created.`).join('\n')); }); }
    case 'rollback': return T('qmrollback', () => { const s = g.snaps.find(x => x.name === o._[1]); if (!s) return KO(`snapshot '${o._[1] || ''}' does not exist`, 'aucun instantané de ce nom. « qm listsnapshot » les affiche.');
      const run = g.status === 'running'; g.conf = clone(s.conf); g.pending = {}; g.os = s.os ? clone(s.os) : null; P.vols = P.vols.filter(v => v.vmid !== g.vmid).concat(s.vols.map(clone)); g.status = 'stopped'; g.addr = {}; g.up = 0; L.clock += 4; ev(L, 'rollback', { id: g.vmid, name: s.name });
      if (s.ram) { powerOn(L, g); g.addr = clone(s.addr); } else if (o.start === '1') powerOn(L, g);
      return Object.assign(OK(diskKeys(g.conf).map(k => `  Logical volume "${volOf(g.conf[k]).split(':')[1]}" successfully removed.\n  Logical volume "${volOf(g.conf[k]).split(':')[1]}" created.`).join('\n')), run && g.status !== 'running' ? { aide: 'le retour en arrière est fait. La VM est éteinte : démarre-la.' } : {}); });
    case 'delsnapshot': return T('qmdelsnapshot', () => { const i = g.snaps.findIndex(x => x.name === o._[1]); if (i < 0) return KO(`snapshot '${o._[1] || ''}' does not exist`, 'aucun instantané de ce nom. « qm listsnapshot » les affiche.'); g.snaps.splice(i, 1); L.clock += 3; ev(L, 'delsnapshot', { id: g.vmid, name: o._[1] }); return OK(diskKeys(g.conf).map(k => `  Logical volume "snap_${volOf(g.conf[k]).split(':')[1]}_${o._[1]}" successfully removed.`).join('\n')); });
    case 'template': return T('qmtemplate', () => { if (g.tpl) return KO(`you can't convert a template to a template`, 'c\'est déjà un modèle.'); if (g.snaps.length) return KO('unable to create template, because VM contains snapshots', 'supprime d\'abord ses instantanés.'); if (g.status === 'running') return KO(`you can't convert a VM to template if VM is running`, 'éteins d\'abord la VM.');
      g.tpl = true; g.conf.template = '1'; const out = []; diskKeys(g.conf).forEach(k => { const a = volOf(g.conf[k]), b = a.replace(':vm-', ':base-'); g.conf[k] = g.conf[k].replace(a, b); P.vols.forEach(v => { if (v.volid === a) v.volid = b; }); out.push(`  Renamed "${a.split(':')[1]}" to "${b.split(':')[1]}" in volume group "pve"`, `  Logical volume pve/${b.split(':')[1]} changed.`); }); ev(L, 'template', { id: g.vmid }); return OK(out.join('\n')); });
    case 'clone': { const nid = o._[1]; if (!nid) return KO(`400 not enough arguments\n${U.clone}`, 'il faut deux numéros : celui de l\'original, puis celui de la copie.'); if (!/^\d+$/.test(nid) || +nid < 100) return bad([`newid: type check ('integer') failed - got '${nid}'`], U.clone, 'le second argument est le numéro de la copie, à partir de 100.');
      return T('qmclone', () => { if (guest(L, nid)) return KO(`unable to create VM ${nid}: config file already exists`, 'ce numéro est déjà pris. Choisis-en un libre.'); if (o.name) { const e = []; check(L, nid, 'name', o.name, e); if (e.length) return bad(e, U.clone, 'un nom de VM ne contient que des lettres sans accent, des chiffres et des tirets.'); }
        const full = o.full != null ? o.full === '1' : !g.tpl; if (!full && !g.tpl) return KO(`Linked clone feature for '${diskKeys(g.conf)[0]}' is not available`, 'un clone lié s\'appuie sur un modèle. Cette VM n\'en est pas un.');
        const c = clone(g.conf); delete c.template; c.name = o.name || `Copy-of-VM-${g.conf.name}`; if (o.description) c.description = o.description; else delete c.description; c.smbios1 = 'uuid=' + uuid(+nid + L.n); c.vmgenid = uuid(+nid + 7000 + L.n); c.meta = `creation-qemu=${HOST.qemu},ctime=${L.clock}`; delete c.onboot; const n = { vmid: +nid, status: 'stopped', conf: c, pending: {}, snaps: [], os: g.os ? clone(g.os) : null, up: 0, boots: 0, inst: null, tpl: false, src: { id: g.vmid, full } }; if (n.os) { n.os.hk = g.os.hk; }
        P.guests[nid] = n; const out = []; netKeys(c).forEach(k => { c[k] = c[k].replace(/^(\w+)=[0-9A-F:]+/i, `$1=${mac(L, nid)}`); });
        diskKeys(g.conf).forEach(k => { const src = volOf(g.conf[k]), sz = sizeOf(g.conf[k]), vol = newVol(L, 'local-lvm', nid, sz), V = P.vols.find(v => v.volid === vol); c[k] = c[k].replace(src, vol); if (!full) { V.base = src; V.baseUsed = g.os && g.os.disks[k] ? g.os.disks[k].used : 0; } out.push(`create ${full ? 'full' : 'linked'} clone of drive ${k} (${src})`, `  Logical volume "${vol.split(':')[1]}" created.`); if (full) { out.push(`transferred 0.0 B of ${sz.toFixed(1)} GiB (0.00%)`, `transferred ${(sz / 2).toFixed(1)} GiB of ${sz.toFixed(1)} GiB (50.00%)`, `transferred ${sz.toFixed(1)} GiB of ${sz.toFixed(1)} GiB (100.00%)`); L.clock += Math.round(sz * 3); } });
        ev(L, 'clone', { id: g.vmid, to: +nid, full }); return OK(out.join('\n')); }); }
    case 'destroy': return T('qmdestroy', () => { if (g.status === 'running') return KO(`VM ${g.vmid} is running - destroy failed`, 'éteins-la d\'abord.'); if (g.conf.protection === '1') return KO(`can't remove VM ${g.vmid} - protection mode enabled`, 'la VM est protégée contre la suppression (page Options).'); const lk = P.vols.find(v => v.base && P.vols.some(b => b.volid === v.base && b.vmid === g.vmid)); if (lk) return KO(`base volume '${lk.base}' is still in use by linked clones`, `la VM ${lk.vmid} est un clone lié : sans ce modèle, son disque n'existe plus.`);
      const n = P.vols.filter(v => v.vmid === g.vmid); P.vols = P.vols.filter(v => v.vmid !== g.vmid); delete P.guests[String(g.vmid)]; ev(L, 'destroy', { id: g.vmid }); return OK(n.map(v => `  Logical volume "${v.volid.split(':')[1]}" successfully removed.`).join('\n')); });
    case 'disk': { const k = o._[1], s = String(o._[2] || ''); if (!k || !s) return KO('400 not enough arguments\nqm disk resize <vmid> <disk> <size> [OPTIONS]', 'il faut le numéro, le disque, puis la taille : qm disk resize 105 scsi1 +10G'); const m = s.match(/^(\+?)(\d+)([GMT]?)$/); if (!m) return bad(['size: value does not match the regex pattern'], 'qm disk resize <vmid> <disk> <size> [OPTIONS]', 'écris la taille comme +10G : dix gibioctets de plus.');
      return T('resize', () => { if (!g.conf[k] || isCd(g.conf[k]) || !isDisk(k)) return KO(`disk '${k}' does not exist`, '« qm config » montre les disques de cette VM.'); const V = P.vols.find(v => v.volid === volOf(g.conf[k])), a = V.sizeG, val = +m[2] * (m[3] === 'T' ? 1024 : m[3] === 'M' ? 1 / 1024 : m[3] === 'G' ? 1 : 1 / GiB), b = m[1] ? a + val : val; if (b < a) return KO('shrinking disks is not supported', 'un disque virtuel s\'agrandit, il ne rétrécit pas : on risquerait de couper des données.'); if (b === a) return OK(''); V.sizeG = b; g.conf[k] = g.conf[k].replace(/size=[^,]+/, `size=${+b.toFixed(2)}G`); ev(L, 'resize', { id: g.vmid, disk: k, to: b }); const x = V.volid.split(':')[1];
        return OK(`  Size of logical volume pve/${x} changed from ${a.toFixed(2)} GiB (${Math.round(a * 256)} extents) to ${b.toFixed(2)} GiB (${Math.round(b * 256)} extents).\n  Logical volume pve/${x} successfully resized.`); }); }
    case 'guest': { if (g.status !== 'running') return KO(`VM ${g.vmid} is not running`, 'la VM est éteinte.'); if (!/^1|enabled=1/.test(g.conf.agent || '')) return KO('No QEMU guest agent configured', 'l\'option « Agent QEMU » est désactivée pour cette VM (page Options, ou --agent 1).'); if (!bootState(L, g).agent) return KO('QEMU guest agent is not running', 'l\'option est activée, mais le programme qemu-guest-agent ne répond pas dans la VM. Installé ? Démarré ? VM relancée depuis l\'activation ?');
      if (s2 === 'cmd') { const c = o._[1]; ev(L, 'agent', { id: g.vmid, cmd: c }); if (c === 'ping') return OK(''); if (c === 'get-host-name') return OK(`{\n   "host-name" : "${g.os.host}"\n}`); if (c === 'network-get-interfaces') return OK('[\n' + [`   {\n      "hardware-address" : "00:00:00:00:00:00",\n      "ip-addresses" : [ { "ip-address" : "127.0.0.1", "prefix" : 8 } ],\n      "name" : "lo"\n   }`].concat(addrs(L, g).map(a => `   {\n      "hardware-address" : "${(a.mac || '').toLowerCase()}",\n      "ip-addresses" : [ ${a.ip ? `{ "ip-address" : "${a.ip}", "prefix" : ${a.l} }` : ''} ],\n      "name" : "${a.dev}"\n   }`)).join(',\n') + '\n]'); return bad([`command: value '${c || ''}' does not have a value in the enumeration 'fsfreeze-freeze, fsfreeze-status, fsfreeze-thaw, fstrim, get-host-name, get-osinfo, network-get-interfaces, ping, shutdown, ...'`], 'qm guest cmd <vmid> <command>', 'essaie ping, get-host-name ou network-get-interfaces.'); }
      const cmd = i0 > 0 ? argv.slice(i0 + 1) : o._.slice(1); if (!cmd.length) return KO('400 not enough arguments\nqm guest exec <vmid> [<extra-args>] [OPTIONS]', 'ajoute la commande après deux tirets : qm guest exec 121 -- hostname'); const r = X.guestExec(L, g, cmd); ev(L, 'agent', { id: g.vmid, cmd: cmd.join(' ') }); return OK(`{\n   "exitcode" : ${r.code},\n   "exited" : 1${r.out ? `,\n   "${r.code ? 'err' : 'out'}-data" : ${JSON.stringify(r.out)}` : ''}\n}`); }
  }
  return KO('400 bad request');
}
function pvesm(L, a) {
  const P = L.pve, s = a[0], o = opts(a.slice(1), []);
  if (s === 'status') { ev(L, 'storage'); return OK(table(Object.keys(P.stores).map(k => { const t = Math.round(P.stores[k].g * 1048576), u = Math.round(storeUsed(L, k) * 1048576); return [k, P.stores[k].type, 'active', t, u, t - u, (100 * u / t).toFixed(2) + '%']; }), ['Name', 'Type', 'Status', 'Total (KiB)', 'Used (KiB)', 'Available (KiB)', '%'], { right: [3, 4, 5, 6] })); }
  if (s === 'list') { const k = o._[0]; if (!P.stores[k]) return KO(`storage '${k || ''}' does not exist`, '« pvesm status » donne les noms des stockages.'); ev(L, 'storage', { s: k }); const rows = k === 'local' ? P.isos.map(i => [`local:iso/${i.n}`, 'iso', 'iso', i.b, '']) : P.vols.filter(v => store(v.volid) === k).map(v => [v.volid, 'raw', 'images', v.sizeG * GiB, v.vmid]); return OK(table(rows, ['Volid', 'Format', 'Type', 'Size', 'VMID'], { right: [3], sep: ' ' })); }
  return KO(`ERROR: unknown command 'pvesm ${s || ''}'\nUSAGE: pvesm <COMMAND> [ARGS] [OPTIONS]\n\n       pvesm list <storage> [OPTIONS]\n       pvesm status  [OPTIONS]`, 'deux verbes utiles ici : status et list.');
}
// ponts réseau : la création est en attente jusqu'à « Appliquer la configuration », comme dans l'interface
X.addBridge = (L, o) => {
  const P = L.pve; if (!/^vmbr\d{1,4}$/.test(o.if || '')) return KO(`400 Parameter verification failed.\niface: invalid interface name '${o.if || ''}'`, 'le nom d\'un pont est vmbr suivi d\'un numéro : vmbr1.'); if (P.net.some(b => b.if === o.if)) return KO(`interface already exists`, 'ce pont existe déjà.');
  if (o.cidr && !/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(o.cidr)) return KO('400 Parameter verification failed.\ncidr: invalid format - value does not look like a valid IPv4 network', 'écris l\'adresse avec son masque : 192.168.50.1/24.');
  if (o.ports && !P.net.some(b => b.if === o.ports && b.type === 'eth')) return KO(`400 Parameter verification failed.\nbridge_ports: unable to find bridge port '${o.ports}'`, 'le port doit être une carte physique du serveur : nic1.'); if (o.ports && P.net.some(b => b.ports === o.ports)) return KO(`iface ${o.if} - ip address can't be set on interface if bridged in ${P.net.find(b => b.ports === o.ports).if}`, 'cette carte physique sert déjà à un autre pont.');
  P.net.push({ if: o.if, type: 'bridge', auto: o.auto === 0 ? 0 : 1, ports: o.ports || '', cidr: o.cidr || '', gw: o.gw || '', vlan: o.vlan ? 1 : 0, cmt: o.cmt || '', neu: 1 }); P.netDirty = true; ev(L, 'bridge', { if: o.if }); return OK('');
};
X.applyNet = L => task(L, 'srvreload', 'networking', () => { L.pve.net = L.pve.net.filter(b => !b.del); L.pve.net.forEach(b => { delete b.neu; }); L.pve.netDirty = false; ev(L, 'netapply'); return OK(''); });
X.interfaces = (L, all) => `auto lo\niface lo inet loopback\n\n` + L.pve.net.filter(b => all || !b.neu).map(b => b.type === 'eth' ? `iface ${b.if} inet manual\n` : `auto ${b.if}\niface ${b.if} inet ${b.cidr ? 'static' : 'manual'}\n${b.cidr ? `\taddress ${b.cidr}\n` : ''}${b.gw ? `\tgateway ${b.gw}\n` : ''}\tbridge-ports ${b.ports || 'none'}\n\tbridge-stp off\n\tbridge-fd 0\n${b.vlan ? '\tbridge-vlan-aware yes\n\tbridge-vids 2-4094\n' : ''}${b.cmt ? '#' + b.cmt + '\n' : ''}`).join('\n');
function pvesh(L, a) {
  const [v, p] = a, o = opts(a.slice(2), []), N = `/nodes/${HOST.name}/network`; if (!v || !p) return KO('ERROR: no command specified\nUSAGE: pvesh <create|get|set|ls|usage> <api_path> [OPTIONS]', 'pvesh parle à l\'interface de programmation de Proxmox. Exemple : pvesh get /version');
  if (p === N && v === 'create') return X.addBridge(L, { if: o.iface, ports: o.bridge_ports, cidr: o.cidr, cmt: o.comments, vlan: o.bridge_vlan_aware === '1', auto: o.autostart === '0' ? 0 : 1 }); if (p === N && v === 'set') return X.applyNet(L);
  if (p === '/version' && v === 'get') return OK(`┌─────────┬────────┐\n│ key     │ value  │\n╞═════════╪════════╡\n│ release │ 9.3    │\n├─────────┼────────┤\n│ version │ ${HOST.ver}  │\n└─────────┴────────┘`);
  return KO(`No '${v}' handler defined for '${p}'`, 'ce chemin n\'est pas prévu dans le simulateur.');
}
const ROLES = X.ROLES = { Administrator: 'Tout, y compris les permissions', NoAccess: 'Rien : sert à interdire', PVEAdmin: 'Presque tout, sauf les réglages sensibles du nœud', PVEAuditor: 'Lecture seule', PVEDatastoreAdmin: 'Gère le stockage et ses contenus', PVEDatastoreUser: 'Utilise l\'espace de stockage', PVEPoolAdmin: 'Gère les pools', PVESysAdmin: 'Audit, console et journaux du nœud', PVETemplateUser: 'Voit et clone les modèles', PVEUserAdmin: 'Gère les utilisateurs', PVEVMAdmin: 'Gère entièrement les VM', PVEVMUser: 'Allume, éteint, ouvre la console, sans changer le matériel' };
X.addUser = (L, u) => { if (!/^[\w.-]+@(pve|pam)$/.test(u.id || '')) return KO(`400 Parameter verification failed.\nuserid: invalid format - value '${u.id || ''}' does not look like a valid user name`, 'un compte s\'écrit nom@royaume : thomas@pve.'); if (L.pve.users.some(x => x.id === u.id)) return KO(`create user failed: user '${u.id}' already exists`, 'ce compte existe déjà.'); L.pve.users.push({ id: u.id, on: 1, first: u.first || '', cmt: u.cmt || '', pw: u.pw || '' }); ev(L, 'user', { id: u.id }); return OK(''); };
// droits effectifs d'un compte sur un chemin : la permission la plus précise l'emporte, comme dans le produit
const RIGHTS = { Administrator: 'aupcke', PVEAdmin: 'aupcke', PVEVMAdmin: 'aupck', PVEVMUser: 'apc', PVEAuditor: 'a', PVETemplateUser: 'ak', PVESysAdmin: 'ac', PVEPoolAdmin: 'a', PVEDatastoreAdmin: 'a', PVEDatastoreUser: 'a', PVEUserAdmin: 'a', NoAccess: '' };
X.rights = (L, u, path) => { // a : voir, p : allumer et éteindre, c : console, u : modifier, k : cloner, e : administrer
  if (u === 'root@pam') return 'aupcke'; const m = L.pve.acl.filter(x => x.ug === u && (x.path === path || (x.prop && (x.path === '/' || path.startsWith(x.path + '/'))))).sort((x, y) => y.path.length - x.path.length)[0]; return m ? RIGHTS[m.role] || '' : '';
};
X.addAcl = (L, a) => { if (!L.pve.users.some(u => u.id === a.ug)) return KO(`update ACL failed: user '${a.ug}' does not exist`, 'crée d\'abord le compte.'); if (!ROLES[a.role]) return KO(`update ACL failed: role '${a.role}' does not exist`, '« pveum role list » donne les rôles.'); if (!/^\/(vms(\/\d+)?|storage(\/[\w-]+)?|nodes(\/[\w-]+)?|)$/.test(a.path)) return KO(`400 Parameter verification failed.\npath: invalid ACL path '${a.path}'`, 'pour une seule VM, écris /vms/110.'); L.pve.acl = L.pve.acl.filter(x => !(x.path === a.path && x.ug === a.ug)); L.pve.acl.push({ path: a.path, ug: a.ug, role: a.role, prop: a.prop === 0 ? 0 : 1 }); ev(L, 'acl', { ug: a.ug, path: a.path }); return OK(''); };
function box(rows, heads) { const w = heads.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length))), ln = (l, m, r, c) => l + w.map(n => c.repeat(n + 2)).join(m) + r, row = r => '│ ' + r.map((c, i) => pad(c, w[i])).join(' │ ') + ' │'; return [ln('┌', '┬', '┐', '─'), row(heads), ln('╞', '╪', '╡', '═')].concat(rows.flatMap((r, i) => i ? [ln('├', '┼', '┤', '─'), row(r)] : [row(r)]), ln('└', '┴', '┘', '─')).join('\n'); }
function pveum(L, a) {
  const [s, v] = a, o = opts(a.slice(2), []);
  if (s === 'user' && v === 'list') return OK(box(L.pve.users.map(u => [u.id, u.cmt, u.on]), ['userid', 'comment', 'enable'])); if (s === 'role' && v === 'list') return OK(box(Object.keys(ROLES).map(r => [r, '1']), ['roleid', 'special'])); if (s === 'acl' && v === 'list') return OK(box(L.pve.acl.map(x => [x.path, x.prop, x.role, 'user', x.ug]), ['path', 'propagate', 'roleid', 'type', 'ugid']));
  if (s === 'user' && v === 'add') return X.addUser(L, { id: o._[0], cmt: o.comment, first: o.firstname, pw: o.password });
  if (s === 'user' && v === 'delete') { if (!L.pve.users.some(u => u.id === o._[0]) || o._[0] === 'root@pam') return KO(`delete user failed: no such user ('${o._[0] || ''}')`, 'ce compte n\'existe pas, ou il est indispensable.'); L.pve.users = L.pve.users.filter(u => u.id !== o._[0]); L.pve.acl = L.pve.acl.filter(x => x.ug !== o._[0]); return OK(''); }
  if (s === 'acl' && (v === 'modify' || v === 'delete')) { const us = String(o.users || '').split(',').filter(Boolean), rs = String(o.roles || '').split(',').filter(Boolean); if (!o._[0] || !us.length || !rs.length) return KO(`400 not enough arguments\npveum acl ${v} <path> --roles <string> [OPTIONS]`, 'il faut un chemin, --users et --roles.'); if (v === 'delete') { L.pve.acl = L.pve.acl.filter(x => !(x.path === o._[0] && us.includes(x.ug) && rs.includes(x.role))); return OK(''); } for (const u of us) { const r = X.addAcl(L, { path: o._[0], ug: u, role: rs[0] }); if (r.code) return r; } return OK(''); }
  return KO(`ERROR: unknown command 'pveum ${a.slice(0, 2).join(' ')}'\nUSAGE: pveum <COMMAND> [ARGS] [OPTIONS]\n\n       pveum acl modify <path> --roles <string> [--users <string>]\n       pveum acl list\n       pveum role list\n       pveum user add <userid> [OPTIONS]\n       pveum user delete <userid>\n       pveum user list`, 'choisis un des verbes ci-dessus.');
}
const pct = (L, a) => a[0] === 'list' ? OK('') : KO(`ERROR: unknown command 'pct ${a[0] || ''}'`, 'pct gère les conteneurs. Ce cours ne travaille qu\'avec des machines virtuelles.');
X.tools = { qm, pvesm, pvesh, pveum, pct };
X.run = (L, line, user) => { const a = Array.isArray(line) ? line : line.split(/\s+/); return X.tools[a[0]](L, a.slice(1), user); };

// ===================================================================================== assistants des objectifs
const vmBy = (L, n) => guests(L).find(g => g.conf.name === n) || null;
X.api = {
  g: guest, vm: vmBy, list: guests, ev: (L, t, f) => (L.ev || []).some(e => e.t === t && (!f || f(e))), evs: (L, t, f) => (L.ev || []).filter(e => e.t === t && (!f || f(e))),
  boot: (L, id) => bootState(L, guest(L, id)), ip: (L, id) => { const g = guest(L, id); return g ? mainIp(L, g) : null; }, addrs: (L, id) => addrs(L, guest(L, id)), reach: (L, a, ip) => reach(L, typeof a === 'number' ? guest(L, a) : a, ip).ok,
  disk: (L, id, k) => { const g = guest(L, id); return g ? sizeOf(g.conf[k]) : 0; }, fsG: (L, id, k) => { const g = guest(L, id); return g && g.os && g.os.disks[k] ? g.os.disks[k].fsG : 0; },
  file: (L, id, p) => { const M = typeof id === 'number' ? (guest(L, id) || {}).os : L.m[id]; const f = M && M.fs[p]; return f && !f.d ? f.c : null; },
  net: (L, id, k) => { const g = guest(L, id); return g ? prop(g.conf[k || 'net0']) : {}; }, cores: (L, id) => cores(guest(L, id)), mem: (L, id) => +guest(L, id).conf.memory, pending: (L, id) => Object.keys(guest(L, id).pending).length > 0,
  web: (L, id) => { const g = guest(L, id); return !!(alive(g) && g.os.svc.nginx && g.os.svc.nginx.on && !g.os.broken); }, prop, bridge, sameNet, online: (L, id) => online(L, guest(L, id)),
  cmd: (L, re, on) => (L.ev || []).some(e => e.t === 'cmd' && re.test(e.c) && (!on || e.on === on) && !e.code),
};
})(typeof window !== 'undefined' ? window : globalThis);
