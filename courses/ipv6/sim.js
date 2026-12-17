/* Uptime — cours IPv6 : modèle du réseau d'Aurora (aucun DOM).
   Routeurs et commutateurs IOS-XE, hôtes Debian 13 : tout l'état persistant vit dans L.D (JSON pur, donc
   sérialisable tel quel). compute(L) en dérive L.c : adresses, annonces RA reçues, baux DHCPv6,
   adjacences OSPFv3, tables de routage, NAT64. Le terminal IOS est ici ; le shell Debian est dans engine.js. */
(function (G) {
'use strict';

// ================================================================ arithmétique IPv6 (BigInt)
const ALL = (1n << 128n) - 1n;
function p6(s) {
  if (typeof s !== 'string') return null;
  s = s.trim().toLowerCase().replace(/%[\w.-]+$/, '');
  if (!s || /[^0-9a-f:.]/.test(s) || /:::/.test(s)) return null;
  let v4 = [];
  const m = s.match(/^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (m) {
    const o = m[2].split('.').map(Number); if (o.some(x => x > 255)) return null;
    v4 = [o[0] * 256 + o[1], o[2] * 256 + o[3]];
    s = m[1].endsWith('::') ? m[1] : m[1].slice(0, -1);
  }
  const halves = s.split('::'); if (halves.length > 2) return null;
  const grp = x => x === '' ? [] : x.split(':');
  const h = grp(halves[0]), t = halves.length === 2 ? grp(halves[1]) : [];
  if ([...h, ...t].some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const hv = h.map(g => parseInt(g, 16)), tv = t.map(g => parseInt(g, 16)).concat(v4);
  let all;
  if (halves.length === 2) { const fill = 8 - hv.length - tv.length; if (fill < 1) return null; all = hv.concat(Array(fill).fill(0), tv); }
  else { all = hv.concat(v4); if (all.length !== 8) return null; }
  return all.reduce((a, g) => (a << 16n) | BigInt(g), 0n);
}
// RFC 5952 : minuscules, zéros de tête supprimés, plus longue suite (≥ 2 groupes) de zéros compressée
function f6(n) {
  const g = []; for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn));
  let bs = -1, bl = 0;
  for (let i = 0; i < 8;) { if (g[i] === 0) { let j = i; while (j < 8 && g[j] === 0) j++; if (j - i > bl && j - i > 1) { bs = i; bl = j - i; } i = j; } else i++; }
  const hx = a => a.map(x => x.toString(16)).join(':');
  return bs < 0 ? hx(g) : hx(g.slice(0, bs)) + '::' + hx(g.slice(bs + bl));
}
// forme développée (32 chiffres) : utile pour le DNS inverse et les explications
const full6 = n => { const g = []; for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn).toString(16).padStart(4, '0')); return g.join(':'); };
const mask = l => l <= 0 ? 0n : (ALL >> BigInt(128 - l)) << BigInt(128 - l);
const netOf = (n, l) => n & mask(l);
function pp(s) {
  if (typeof s !== 'string') return null; const m = s.trim().match(/^([^/\s]+)\/(\d{1,3})$/); if (!m) return null;
  const n = p6(m[1]), l = +m[2]; if (n == null || l > 128) return null; return { n, l };
}
const cn = s => { const n = p6(s); return n == null ? null : f6(n); };
const pfxStr = (n, l) => f6(netOf(n, l)) + '/' + l;
const inP = (a, p, l) => netOf(a, l) === netOf(p, l);
const UP = s => String(s).toUpperCase();
const isLL = n => (n >> 118n) === 0x3fan;
const isMC = n => (n >> 120n) === 0xffn;
const isULA = n => (n >> 121n) === 0x7en;
const scopeOf = n => n === 1n ? 'host' : isLL(n) ? 'link' : 'global';
const v4n = s => { const p = String(s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0); };
const v4s = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const commonLen = (a, b) => { let x = a ^ b, l = 128; while (x) { x >>= 1n; l--; } return l; };

// adresses MAC et identifiants d'interface
const macHex = m => String(m).toLowerCase().replace(/[^0-9a-f]/g, '');
const macCisco = m => { const h = macHex(m); return h.slice(0, 4) + '.' + h.slice(4, 8) + '.' + h.slice(8); };
const macLinux = m => macHex(m).match(/../g).join(':');
function eui64(m) { const b = macHex(m).match(/../g).map(x => parseInt(x, 16)); b[0] ^= 2; return [b[0], b[1], b[2], 0xff, 0xfe, b[3], b[4], b[5]].reduce((a, x) => (a << 8n) | BigInt(x), 0n); }
const LLof = m => (0xfe80n << 112n) | eui64(m);
const solNode = n => (0xff02n << 112n) | (1n << 32n) | (0xffn << 24n) | (n & 0xffffffn);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const iid64 = s => (BigInt(hash(s)) << 32n) | BigInt(hash(s + '#2'));
// identifiant « stable-privacy » (RFC 7217) : dépend du préfixe, de l'interface et d'un secret, pas de la MAC
const stableIid = (pfx, ifn, secret) => iid64(pfx + '|' + ifn + '|' + secret) & ~(1n << 57n);
// adresse temporaire (RFC 8981) : aléatoire, renouvelée ; ici dérivée de l'horloge simulée pour rester rejouable
const tempIid = (pfx, host, epoch) => iid64('tmp|' + pfx + '|' + host + '|' + epoch) & ~(1n << 57n);

// ================================================================ horloge simulée
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const T0 = Date.UTC(2026, 11, 16, 9, 30, 0);
const clk = L => new Date(T0 + Math.floor((L.t || 0) * 1000));
const two = n => String(n).padStart(2, '0');
function stamp(L) { const d = clk(L); L.seq = (L.seq || 0) + 1; return `*${MON[d.getUTCMonth()]} ${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}.${String(L.seq * 137 % 1000).padStart(3, '0')}: `; }
const dur = s => { s = Math.max(0, Math.floor(s)); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':'); };

// ================================================================ matériel et câblage d'Aurora
// Chaque interface est rattachée à un segment L2 (VLAN ou lien de transit). Les VLAN du siège :
// 10 utilisateurs, 20 serveurs, 30 invités ; 40 billetterie du stade ; 50 boutique.
const IOSHW = {
  'rt-siege': { model: 'C8300-1N1S-6T', mac: '0c1f.a3b2.4c', ifs: [['Gi0/0/0', 'wan'], ['Gi0/0/1', 'v10'], ['Gi0/0/2', 'v20'], ['Gi0/0/3', 'v30'], ['Gi0/0/4', 'tr-stade'], ['Gi0/0/5', 'tr-bout']] },
  'rt-stade': { model: 'C8200-1N-4T', mac: '6c8b.d3f0.91', ifs: [['Gi0/0/0', 'tr-stade'], ['Gi0/0/1', 'v40'], ['Gi0/0/2', null], ['Gi0/0/3', null]] },
  'rt-boutique': { model: 'C8200-1N-4T', mac: '6c8b.d3f0.a2', ifs: [['Gi0/0/0', 'tr-bout'], ['Gi0/0/1', 'v50'], ['Gi0/0/2', null], ['Gi0/0/3', null]] },
  'fai': { model: 'ASR1001-X', mac: '00a7.42c1.0e', ifs: [['Gi0/0/0', 'wan']], hidden: true },
  'sw-acces01': { model: 'C9200L-24P-4G', mac: '70d3.79e2.15', sw: true, ifs: [...Array.from({ length: 24 }, (_, i) => ['Gi1/0/' + (i + 1), 'v10']), ...[1, 2, 3, 4].map(i => ['Gi1/1/' + i, null])] },
};
const HOSTHW = {
  'adm-ql01': { mac: 'bc:24:11:5e:7a:01', seg: 'v10', port: 'Gi1/0/2', v4: '10.10.10.21/24', desc: 'poste d\'administration de Quentin' },
  'pc-stagiaire': { mac: 'bc:24:11:9d:20:33', seg: 'v10', port: 'Gi1/0/3', v4: '10.10.10.57/24', desc: 'portable du stagiaire' },
  'web01': { mac: 'bc:24:11:a1:00:80', seg: 'v20', v4: '10.10.20.80/24', desc: 'serveur web de la billetterie' },
  'srv-dns01': { mac: 'bc:24:11:a1:00:53', seg: 'v20', v4: '10.10.20.53/24', desc: 'résolveur DNS interne (Unbound)' },
  'srv-dhcp01': { mac: 'bc:24:11:a1:05:47', seg: 'v20', v4: '10.10.20.47/24', desc: 'serveur DHCPv6 central (Kea)' },
  'kiosk01': { mac: 'bc:24:11:40:00:10', seg: 'v40', v4: null, desc: 'borne de contrôle d\'accès du stade' },
  'inv-test01': { mac: 'bc:24:11:30:00:01', seg: 'v30', v4: null, desc: 'portable de test sur le Wi-Fi invités' },
};
// port du commutateur d'accès sur lequel est branchée chaque interface (si sw-acces01 fait partie du lab)
const SWPORT = { 'rt-siege|Gi0/0/1': 'Gi1/0/1', 'adm-ql01|ens18': 'Gi1/0/2', 'pc-stagiaire|ens18': 'Gi1/0/3' };
// Internet vu du laboratoire : noms publics (A seulement = service resté en IPv4)
const EXT = {
  'api.partenaire-paiement.example': { A: '203.0.113.25' },
  'www.example.net': { A: '192.0.2.80', AAAA: '2001:db8:ffff::80' },
  'billetterie.aurora-sport.fr': { A: '198.51.100.80', AAAA: '2001:db8:a0:20::80' },
};
const V4NET = { '203.0.113.25': 'api.partenaire-paiement.example', '192.0.2.80': 'www.example.net' };

const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['vlan', 'Vl', 'Vlan']];
function normIf(t) {
  const m = String(t || '').toLowerCase().match(/^([a-z]+)\s*(\d+(?:\/\d+)*)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifSort = (a, b) => { const k = s => s.replace(/\d+/g, d => d.padStart(4, '0')); return k(a) < k(b) ? -1 : 1; };

function mkIosIf(seg, mac, sw) {
  return { seg, mac, shut: false, desc: '', v6en: false, addrs: [], ll: null, mtu: 1500, v4: null,
    nd: { sup: false, M: false, O: false, int: 200, life: 1800, pref: 'Medium', pfx: {} },
    dhcp: { srv: null, rc: false, relay: [] }, o3: null, cost: null, p2p: false, tf: { in: null, out: null }, n64: false,
    sw: sw ? { mode: 'access', vlan: 10, rag: null, dhg: null } : null };
}
function mkIos(name) {
  const hw = IOSHW[name]; const d = { kind: 'ios', name, host: name, model: hw.model, sw: !!hw.sw, hidden: !!hw.hidden, v6r: false,
    ifs: {}, st: [], pools: {}, o3: {}, acl: {}, n64: { pfx: null, pools: {}, lists: [], tr: [] }, rag: {}, dhg: {}, log: [], saved: true };
  hw.ifs.forEach(([n, seg], k) => { d.ifs[n] = mkIosIf(seg, hw.mac + k.toString(16).padStart(2, '0'), hw.sw); });
  return d;
}

// ---------------------------------------------------------------- hôtes Debian
const SVCDESC = {
  'systemd-networkd': ['Network Configuration', '/usr/lib/systemd/system/systemd-networkd.service', 'systemd-networkd'],
  'systemd-resolved': ['Network Name Resolution', '/usr/lib/systemd/system/systemd-resolved.service', 'systemd-resolved'],
  ssh: ['OpenBSD Secure Shell server', '/usr/lib/systemd/system/ssh.service', 'sshd'],
  nginx: ['A high performance web server and a reverse proxy server', '/usr/lib/systemd/system/nginx.service', 'nginx'],
  unbound: ['Unbound DNS server', '/usr/lib/systemd/system/unbound.service', 'unbound'],
  'kea-dhcp6-server': ['Kea IPv6 DHCP daemon', '/usr/lib/systemd/system/kea-dhcp6-server.service', 'kea-dhcp6'],
  radvd: ['Router advertisement daemon for IPv6', '/usr/lib/systemd/system/radvd.service', 'radvd'],
};
const NETFILE = '/etc/systemd/network/10-ens18.network';
function baseFiles(n) {
  return {
    '/etc/hostname': n + '\n',
    '/etc/os-release': 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nDEBIAN_VERSION_FULL=13.2\nID=debian\nHOME_URL="https://www.debian.org/"\nSUPPORT_URL="https://www.debian.org/support"\nBUG_REPORT_URL="https://bugs.debian.org/"\n',
    '/etc/hosts': `127.0.0.1\tlocalhost\n127.0.1.1\t${n}.aurora.local\t${n}\n\n# The following lines are desirable for IPv6 capable hosts\n::1     localhost ip6-localhost ip6-loopback\nff02::1 ip6-allnodes\nff02::2 ip6-allrouters\n`,
    [NETFILE]: '[Match]\nName=ens18\n\n[Network]\nIPv6AcceptRA=yes\n',
    '/etc/sysctl.d/99-sysctl.conf': '# Paramètres noyau locaux (voir sysctl.d(5))\n',
    '/home/quentin/notes.txt': 'Plan d\'adressage IPv6 Aurora : 2001:db8:a0::/48 (attribué par l\'opérateur)\n  :10::/64 utilisateurs siège   :20::/64 serveurs   :30::/64 Wi-Fi invités\n  :40::/64 billetterie stade    :50::/64 boutique\n  :fff0::/64 réservé aux liens de transit (/127)   :ffff::/64 réservé aux loopbacks (/128)\n',
  };
}
function mkHost(name, o = {}) {
  const hw = HOSTHW[name];
  const d = { kind: 'linux', name, host: name, desc: hw.desc,
    ifs: { ens18: { up: true, mac: hw.mac, seg: hw.seg, port: hw.port || null, v4: hw.v4, man: [], ra: { rt: {}, pf: {} }, tmpEpoch: 0 } },
    files: Object.assign(baseFiles(name), o.files || {}), links: Object.assign({}, o.links || {}),
    sysctl: { 'net.ipv6.conf.all.forwarding': '0', 'net.ipv6.conf.default.forwarding': '0', 'net.ipv6.conf.ens18.forwarding': '0',
      'net.ipv6.conf.all.accept_ra': '1', 'net.ipv6.conf.default.accept_ra': '1', 'net.ipv6.conf.ens18.accept_ra': '1',
      'net.ipv6.conf.all.disable_ipv6': '0', 'net.ipv6.conf.default.disable_ipv6': '0', 'net.ipv6.conf.ens18.disable_ipv6': '0',
      'net.ipv6.conf.ens18.use_tempaddr': '0', 'net.ipv6.conf.default.use_tempaddr': '0', 'net.ipv6.conf.ens18.addr_gen_mode': '0',
      'net.ipv6.conf.ens18.autoconf': '1', 'net.ipv6.conf.all.accept_redirects': '1', 'net.ipv4.ip_forward': '0', ...(o.sysctl || {}) },
    svc: {}, mr: [], net: null, jr: {}, unb: null, ngx: null, kea: null, rad: null, pid: 700 + (hash(name) % 200) };
  const svcs = Object.assign({ 'systemd-networkd': true, 'systemd-resolved': true, ssh: true }, o.svc || {});
  for (const [s, on] of Object.entries(svcs)) d.svc[s] = { active: on ? 'active' : 'inactive', enabled: !!on, since: 0, pid: 0, err: null };
  return d;
}

// ================================================================ création, sérialisation
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, st: { adj: [], up: {}, dup: [], nort: [] }, quiet: true, c: null };
  for (const n of net.devs || []) {
    if (IOSHW[n]) L.D[n] = mkIos(n);
    else if (HOSTHW[n]) L.D[n] = mkHost(n, (net.hosts || {})[n] || {});
  }
  for (const [n, cfg] of Object.entries(net.ios || {})) {
    if (!L.D[n]) continue;
    const S = iosSession(L, n); S.mode = 'conf';
    for (const line of cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') iosExec(S, line); }
    L.D[n].saved = true;
  }
  for (const d of Object.values(L.D)) if (d.kind === 'linux') boot(L, d);
  L.quiet = false; L.st = { adj: [], up: {}, dup: [], nort: [] };
  compute(L);
  for (const r of Object.values(L.R)) r.out.length = 0;
  for (const d of Object.values(L.D)) if (d.kind === 'ios') d.log = d.log.filter(l => !/UPDOWN/.test(l));
  L.ev = [];
  return L;
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, seq: L.seq, st: L.st }); }
function restore(spec, snap) {
  const L = createLab(spec);
  let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.st = s.st || L.st;
  L.quiet = true; compute(L); L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); };
// sortie asynchrone vers un terminal (messages syslog, journaux)
function emit(L, dn, line) {
  const d = L.D[dn]; if (!d) return;
  if (d.kind === 'ios') { d.log.push(line); if (d.log.length > 200) d.log.splice(0, d.log.length - 200); }
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(line);
}

// ================================================================ fichiers de configuration des hôtes
const rd = (d, p) => { const q = d.links[p] || p; return Object.prototype.hasOwnProperty.call(d.files, q) ? d.files[q] : null; };
const glob = (d, dir, ext) => Object.keys(d.files).concat(Object.keys(d.links)).filter(p => p.startsWith(dir + '/') && !p.slice(dir.length + 1).includes('/') && (!ext || p.endsWith(ext))).sort();
const yes = v => /^(1|yes|true|on)$/i.test(String(v).trim());
const isBool = v => /^(1|0|yes|no|true|false|on|off)$/i.test(String(v).trim());

// --- systemd-networkd (.network)
const NKEYS = {
  Match: ['Name', 'MACAddress', 'Type'],
  Network: ['Description', 'Address', 'Gateway', 'DNS', 'Domains', 'IPv6AcceptRA', 'DHCP', 'IPv6PrivacyExtensions', 'LinkLocalAddressing', 'IPv6LinkLocalAddressGenerationMode', 'IPv6Forwarding', 'IPForward', 'LLMNR', 'MulticastDNS', 'IPv6SendRA', 'ConfigureWithoutCarrier'],
  Address: ['Address', 'PreferredLifetime'], Route: ['Destination', 'Gateway', 'Metric', 'GatewayOnLink'],
  IPv6AcceptRA: ['UseDNS', 'UseDomains', 'DHCPv6Client', 'Token', 'UseGateway', 'UseAutonomousPrefix', 'RouteMetric'],
  DHCPv6: ['UseDNS', 'UseDomains', 'WithoutRA', 'DUIDType'], Link: ['MTUBytes', 'RequiredForOnline'],
};
function parseNetwork(path, txt) {
  const r = { file: path, match: [], Address: [], Gateway: [], DNS: [], Domains: [], AcceptRA: null, DHCP: 'no', DHCPv6Client: 'yes', UseDNS: true, Routes: [], Privacy: 'no', Token: null, LL: 'ipv6', warn: [] };
  let sec = null, route = null;
  String(txt).split('\n').forEach((raw, k) => {
    const ln = raw.trim(); if (!ln || /^[#;]/.test(ln)) return;
    const s = ln.match(/^\[(\w+)\]$/);
    if (s) { sec = s[1]; if (!NKEYS[sec]) r.warn.push(`${path}:${k + 1}: Unknown section '${sec}'. Ignoring.`); if (sec === 'Route') { route = {}; r.Routes.push(route); } return; }
    const m = ln.match(/^([A-Za-z0-9]+)\s*=\s*(.*)$/);
    if (!m || !sec) { r.warn.push(`${path}:${k + 1}: Assignment outside of section. Ignoring.`); return; }
    const [, key, val] = m;
    if (!NKEYS[sec] || !NKEYS[sec].includes(key)) { if (NKEYS[sec]) r.warn.push(`${path}:${k + 1}: Unknown key '${key}' in section [${sec}], ignoring.`); return; }
    const bad = () => r.warn.push(`${path}:${k + 1}: Failed to parse ${key}=${val}, ignoring assignment: Invalid argument`);
    if (sec === 'Match' && key === 'Name') r.match.push(...val.split(/\s+/));
    else if ((sec === 'Network' || sec === 'Address') && key === 'Address') { for (const a of val.split(/\s+/)) { const q = pp(a); if (q) r.Address.push(pfxStr(q.n, 128).replace(/\/128$/, '') + '/' + q.l); else if (v4n(a.split('/')[0]) == null) bad(); } }
    else if (sec === 'Network' && key === 'Gateway') { const n = p6(val); if (n != null) r.Gateway.push(f6(n)); else if (v4n(val) == null) bad(); }
    else if (sec === 'Network' && key === 'DNS') { for (const a of val.split(/\s+/)) { const n = p6(a); if (n != null) r.DNS.push(f6(n)); else if (v4n(a) == null) bad(); } }
    else if (sec === 'Network' && key === 'Domains') r.Domains.push(...val.split(/\s+/).filter(Boolean));
    else if (sec === 'Network' && key === 'IPv6AcceptRA') { if (!isBool(val)) bad(); else r.AcceptRA = yes(val); }
    else if (sec === 'Network' && key === 'DHCP') { const v = val.toLowerCase(); if (!['yes', 'no', 'ipv4', 'ipv6', 'true', 'false'].includes(v)) bad(); else r.DHCP = v === 'true' ? 'yes' : v === 'false' ? 'no' : v; }
    else if (sec === 'Network' && key === 'IPv6PrivacyExtensions') r.Privacy = val.toLowerCase();
    else if (sec === 'Network' && key === 'LinkLocalAddressing') r.LL = val.toLowerCase();
    else if (sec === 'Route') { if (key === 'Destination') { const q = pp(val) || (val === '::/0' ? { n: 0n, l: 0 } : null); if (q) route.dst = pfxStr(q.n, q.l); else bad(); } else if (key === 'Gateway') { const n = p6(val); if (n != null) route.gw = f6(n); else bad(); } else if (key === 'Metric') route.metric = +val; }
    else if (sec === 'IPv6AcceptRA' && key === 'UseDNS') r.UseDNS = yes(val);
    else if (sec === 'IPv6AcceptRA' && key === 'DHCPv6Client') r.DHCPv6Client = val.toLowerCase() === 'always' ? 'always' : yes(val) ? 'yes' : 'no';
    else if (sec === 'IPv6AcceptRA' && key === 'Token') r.Token = val;
  });
  return r;
}
function netConfig(d, ifn) {
  for (const p of glob(d, '/etc/systemd/network', '.network')) {
    const c = parseNetwork(p, rd(d, p));
    if (c.match.some(g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(ifn))) return c;
  }
  return null;
}

// --- grammaire à accolades (radvd, nginx) avec numéros de ligne
function blocks(txt) {
  const toks = []; const re = /#[^\n]*|"[^"]*"|\{|\}|;|[^\s{};"#]+|\n/g; let m, line = 1;
  while ((m = re.exec(txt))) { const t = m[0]; if (t === '\n') { line++; continue; } if (t[0] === '#') continue; toks.push({ t: t[0] === '"' ? t.slice(1, -1) : t, line }); }
  let i = 0;
  const err = (msg, ln) => { const e = new Error(msg); e.line = ln; throw e; };
  function list(depth) {
    const out = [];
    while (i < toks.length) {
      if (toks[i].t === '}') { if (!depth) err('unexpected "}"', toks[i].line); i++; if (toks[i] && toks[i].t === ';') i++; return out; }
      const w = [], ln = toks[i].line;
      while (i < toks.length && !['{', '}', ';'].includes(toks[i].t)) w.push(toks[i++].t);
      if (i >= toks.length) err('unexpected end of file, expecting ";" or "}"', toks.length ? toks[toks.length - 1].line : 1);
      if (toks[i].t === ';') { i++; out.push({ w, ln }); continue; }
      if (toks[i].t === '{') { i++; out.push({ w, ln, kids: list(depth + 1) }); continue; }
      err('unexpected "}"', toks[i].line);
    }
    if (depth) err('unexpected end of file, expecting "}"', toks.length ? toks[toks.length - 1].line : 1);
    return out;
  }
  return list(0);
}
// --- radvd.conf
function parseRadvd(txt) {
  const out = { ifs: {}, err: null };
  let tree; try { tree = blocks(txt); } catch (e) { out.err = `syntax error in /etc/radvd.conf, line ${e.line}: ${e.message}`; return out; }
  for (const b of tree) {
    if (b.w[0] !== 'interface' || !b.kids) { out.err = `syntax error in /etc/radvd.conf, line ${b.ln}: ${b.w.join(' ')}`; return out; }
    const I = { send: false, pref: 'medium', life: 1800, M: false, O: false, mtu: 0, pfx: [], rdnss: [] };
    for (const s of b.kids) {
      const k = s.w[0], v = s.w[1];
      if (k === 'AdvSendAdvert') I.send = v === 'on'; else if (k === 'AdvDefaultPreference') I.pref = v; else if (k === 'AdvDefaultLifetime') I.life = +v;
      else if (k === 'AdvManagedFlag') I.M = v === 'on'; else if (k === 'AdvOtherConfigFlag') I.O = v === 'on'; else if (k === 'AdvLinkMTU') I.mtu = +v;
      else if (k === 'prefix' && s.kids) { const q = pp(v); if (!q) { out.err = `invalid prefix ${v} in /etc/radvd.conf, line ${s.ln}`; return out; } const P = { n: f6(netOf(q.n, q.l)), l: q.l, L: true, A: true, valid: 86400, pref: 14400 }; for (const x of s.kids) { if (x.w[0] === 'AdvOnLink') P.L = x.w[1] === 'on'; if (x.w[0] === 'AdvAutonomous') P.A = x.w[1] === 'on'; if (x.w[0] === 'AdvValidLifetime') P.valid = x.w[1] === 'infinity' ? 4294967295 : +x.w[1]; if (x.w[0] === 'AdvPreferredLifetime') P.pref = x.w[1] === 'infinity' ? 4294967295 : +x.w[1]; } I.pfx.push(P); }
      else if (k === 'RDNSS') { for (const a of s.w.slice(1)) { const n = p6(a); if (n != null) I.rdnss.push(f6(n)); } }
      else if (!/^(MinRtrAdvInterval|MaxRtrAdvInterval|AdvHomeAgentFlag|IgnoreIfMissing|AdvSourceLLAddress|AdvCurHopLimit|AdvReachableTime|AdvRetransTimer)$/.test(k)) { out.err = `syntax error in /etc/radvd.conf, line ${s.ln}: ${k}`; return out; }
    }
    out.ifs[b.w[1]] = I;
  }
  return out;
}
// --- nginx : directives listen des sites activés
function nginxSites(d) { return glob(d, '/etc/nginx/sites-enabled'); }
function parseNginx(d) {
  const out = { listen: [], err: null, file: '/etc/nginx/nginx.conf' };
  for (const p of nginxSites(d)) {
    const txt = rd(d, p); if (txt == null) { out.err = `nginx: [emerg] open() "${p}" failed (2: No such file or directory) in /etc/nginx/nginx.conf:60`; return out; }
    let tree; try { tree = blocks(txt); } catch (e) { out.err = `nginx: [emerg] ${e.message} in ${p}:${e.line}`; return out; }
    for (const b of tree) {
      if (b.w[0] !== 'server' || !b.kids) { out.err = `nginx: [emerg] "${b.w[0]}" directive is not allowed here in ${p}:${b.ln}`; return out; }
      for (const s of b.kids) {
        if (s.w[0] !== 'listen') continue;
        const a = s.w[1] || ''; let m;
        if ((m = a.match(/^\[([0-9a-fA-F:.]+)\]:(\d+)$/))) { if (p6(m[1]) == null) { out.err = `nginx: [emerg] invalid IPv6 address in "${a}" of the "listen" directive in ${p}:${s.ln}`; return out; } out.listen.push({ v6: true, addr: cn(m[1]), port: +m[2], ssl: s.w.includes('ssl'), file: p }); }
        else if ((m = a.match(/^(\d+)$/))) out.listen.push({ v6: false, addr: '0.0.0.0', port: +m[1], ssl: s.w.includes('ssl'), file: p });
        else if ((m = a.match(/^([\d.]+):(\d+)$/))) out.listen.push({ v6: false, addr: m[1], port: +m[2], ssl: s.w.includes('ssl'), file: p });
        else { out.err = `nginx: [emerg] invalid port in "${a}" of the "listen" directive in ${p}:${s.ln}`; return out; }
      }
    }
  }
  return out;
}
// --- Unbound
const UKEYS = ['interface', 'access-control', 'local-zone', 'local-data', 'local-data-ptr', 'module-config', 'dns64-prefix', 'dns64-synthall', 'do-ip6', 'do-ip4', 'verbosity', 'port', 'include', 'include-toplevel', 'auto-trust-anchor-file', 'control-enable', 'control-interface', 'prefer-ip6', 'hide-identity', 'hide-version', 'qname-minimisation', 'num-threads', 'domain-insecure', 'val-log-level', 'logfile', 'use-syslog', 'server', 'remote-control'];
function parseUnbound(d) {
  const out = { ifs: [], acl: [], zones: {}, data: [], modules: 'validator iterator', dns64: null, err: [], files: [] };
  const files = ['/etc/unbound/unbound.conf'];
  const main = rd(d, files[0]) || '';
  for (const m of main.matchAll(/^\s*include(?:-toplevel)?:\s*"?([^"\s]+)"?/gm)) { const g = m[1]; if (g.endsWith('*.conf')) files.push(...glob(d, g.slice(0, -7), '.conf')); else files.push(g); }
  for (const f of files) {
    const txt = rd(d, f); if (txt == null) continue; out.files.push(f);
    txt.split('\n').forEach((raw, k) => {
      const ln = raw.replace(/#.*$/, '').trim(); if (!ln) return;
      const m = ln.match(/^([a-z0-9-]+):\s*(.*)$/);
      if (!m || !UKEYS.includes(m[1])) { out.err.push(`${f}:${k + 1}: error: unknown keyword '${(ln.split(/[:\s]/)[0])}'`); return; }
      const key = m[1], v = m[2].trim().replace(/^"(.*)"$/, '$1');
      if (key === 'interface') out.ifs.push(v);
      else if (key === 'access-control') { const [p, act] = v.split(/\s+/); out.acl.push({ p, act }); }
      else if (key === 'local-zone') { const [z, t] = v.split(/\s+/); out.zones[z.toLowerCase().replace(/\.?$/, '.')] = t; }
      else if (key === 'local-data') { const t = v.split(/\s+/); const rr = { name: t[0].toLowerCase().replace(/\.?$/, '.'), ttl: 3600, type: '', val: '' }; let j = 1; if (/^\d+$/.test(t[j])) rr.ttl = +t[j++]; if (t[j] === 'IN') j++; rr.type = (t[j++] || '').toUpperCase(); rr.val = t.slice(j).join(' '); if (!['A', 'AAAA', 'CNAME', 'PTR', 'TXT', 'MX'].includes(rr.type) || !rr.val) out.err.push(`${f}:${k + 1}: error: Bad local-data RR ${v}`); else out.data.push(rr); }
      else if (key === 'module-config') { const mods = v.split(/\s+/); const okm = ['dns64', 'validator', 'iterator', 'respip', 'subnetcache']; if (mods.some(x => !okm.includes(x)) || mods[mods.length - 1] !== 'iterator') out.err.push(`${f}:${k + 1}: error: module-config "${v}" : unknown module or iterator not last`); else out.modules = v; }
      else if (key === 'dns64-prefix') { const q = pp(v); if (!q || ![32, 40, 48, 56, 64, 96].includes(q.l)) out.err.push(`${f}:${k + 1}: error: invalid dns64-prefix ${v}`); else out.dns64 = pfxStr(q.n, q.l); }
    });
  }
  return out;
}
// --- Kea DHCPv6 (JSON avec commentaires)
function parseKea(d) {
  const p = '/etc/kea/kea-dhcp6.conf', txt = rd(d, p);
  if (txt == null) return { err: `Syntax check failed with: Unable to open file ${p}` };
  const clean = txt.split('\n').map(l => l.replace(/^\s*(#|\/\/).*$/, '')).join('\n');
  let j; try { j = JSON.parse(clean); } catch (e) {
    const pos = +((String(e.message).match(/position (\d+)/) || [])[1] || 0); const ln = clean.slice(0, pos).split('\n').length;
    return { err: `Syntax check failed with: ${p}:${ln}.1: syntax error, unexpected constant string` };
  }
  const D6 = j.Dhcp6; if (!D6) return { err: `Syntax check failed with: ${p}: missing mandatory "Dhcp6" map` };
  const opt = (arr, n) => ((arr || []).find(o => o.name === n) || {}).data;
  const g = { dns: opt(D6['option-data'], 'dns-servers'), dom: opt(D6['option-data'], 'domain-search') };
  const subs = [];
  for (const s of D6.subnet6 || []) {
    const q = pp(s.subnet || ''); if (!q) return { err: `Syntax check failed with: ${p}: invalid subnet6 "${s.subnet}"` };
    const pools = [];
    for (const po of s.pools || []) {
      const m = String(po.pool || '').match(/^\s*([0-9a-f:]+)\s*-\s*([0-9a-f:]+)\s*$/i); const pr = pp(String(po.pool || ''));
      if (m && p6(m[1]) != null && p6(m[2]) != null) pools.push({ a: f6(p6(m[1])), b: f6(p6(m[2])) });
      else if (pr) pools.push({ a: f6(netOf(pr.n, pr.l)), b: f6(netOf(pr.n, pr.l) | (ALL >> BigInt(pr.l))) });
      else return { err: `Syntax check failed with: ${p}: bad pool definition: ${po.pool}` };
    }
    subs.push({ id: s.id, n: f6(netOf(q.n, q.l)), l: q.l, pools, dns: opt(s['option-data'], 'dns-servers') || g.dns, dom: opt(s['option-data'], 'domain-search') || g.dom });
  }
  const ifc = ((D6['interfaces-config'] || {}).interfaces || []);
  return { err: null, subs, ifs: ifc, valid: D6['valid-lifetime'] || 7200, pref: D6['preferred-lifetime'] || 3600 };
}

// ================================================================ services des hôtes
function jr(d, unit, line) { (d.jr[unit] ||= []).push(line); if (d.jr[unit].length > 60) d.jr[unit].splice(0, d.jr[unit].length - 60); }
const jts = L => { const t = clk(L); return `${MON[t.getUTCMonth()]} ${two(t.getUTCDate())} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}`; };
function loadService(L, d, s) {
  const x = d.svc[s]; const pid = ++d.pid; const host = d.host; const T = jts(L);
  const log = m => jr(d, s, `${T} ${host} ${SVCDESC[s] ? SVCDESC[s][2] : s}[${pid}]: ${m}`);
  if (s === 'systemd-networkd') { d.net = netConfig(d, 'ens18'); if (d.net) d.net.warn.forEach(w => jr(d, s, `${T} ${host} systemd-networkd[${pid}]: ${w}`)); jr(d, s, `${T} ${host} systemd-networkd[${pid}]: ens18: ${d.net ? 'Configuring with ' + d.net.file + '.' : 'Unmanaged (no matching .network file).'}`); return true; }
  if (s === 'nginx') { const n = parseNginx(d); if (n.err) { log(n.err.replace(/^nginx: /, '')); x.err = n.err; return false; } d.ngx = n; return true; }
  if (s === 'unbound') { const u = parseUnbound(d); if (u.err.length) { u.err.forEach(log); log('fatal error: Could not read config file: /etc/unbound/unbound.conf. Maybe try unbound -dd, it stays on the commandline to see more errors, or unbound-checkconf'); x.err = u.err[0]; return false; } d.unb = u; log(`[${pid}:0] notice: init module 0: ${u.modules.split(' ')[0]}`); log(`[${pid}:0] info: start of service (unbound 1.22.0).`); return true; }
  if (s === 'kea-dhcp6-server') { const k = parseKea(d); if (k.err) { log(`ERROR [kea-dhcp6.dhcp6/${pid}] DHCP6_CONFIG_LOAD_FAIL configuration error using file: /etc/kea/kea-dhcp6.conf, reason: ${k.err.replace(/^Syntax check failed with: /, '')}`); x.err = k.err; return false; } d.kea = k; log(`INFO  [kea-dhcp6.dhcp6/${pid}] DHCP6_STARTED Kea DHCPv6 server version 2.6.3 started`); return true; }
  if (s === 'radvd') {
    const r = parseRadvd(rd(d, '/etc/radvd.conf') || '');
    if (r.err) { log(r.err); log('Exiting, failed to read config file.'); x.err = r.err; return false; }
    if (d.sysctl['net.ipv6.conf.all.forwarding'] !== '1') { log('IPv6 forwarding setting is: 0, should be 1 or 2'); log('IPv6 forwarding seems to be disabled, exiting'); x.err = 'forwarding'; return false; }
    d.rad = r; log('version 2.20 started'); return true;
  }
  return true;
}
function svcStart(L, d, s) {
  const x = d.svc[s]; if (!x) return { ok: false };
  x.err = null; const ok = loadService(L, d, s);
  if (ok) { x.active = 'active'; x.since = L.t; x.pid = d.pid; jr(d, s, `${jts(L)} ${d.host} systemd[1]: Started ${s}.service - ${SVCDESC[s] ? SVCDESC[s][0] : s}.`); }
  else { x.active = 'failed'; x.pid = 0; jr(d, s, `${jts(L)} ${d.host} systemd[1]: ${s}.service: Main process exited, code=exited, status=1/FAILURE`); jr(d, s, `${jts(L)} ${d.host} systemd[1]: ${s}.service: Failed with result 'exit-code'.`); jr(d, s, `${jts(L)} ${d.host} systemd[1]: Failed to start ${s}.service - ${SVCDESC[s] ? SVCDESC[s][0] : s}.`); }
  if (s === 'radvd' && !ok) d.rad = null;
  return { ok };
}
function svcStop(L, d, s) {
  const x = d.svc[s]; if (!x) return; if (x.active === 'active') jr(d, s, `${jts(L)} ${d.host} systemd[1]: Stopped ${s}.service - ${SVCDESC[s] ? SVCDESC[s][0] : s}.`);
  x.active = 'inactive'; x.pid = 0;
  if (s === 'radvd') {
    if (d.rad) { jr(d, s, `${jts(L)} ${d.host} radvd[${d.pid}]: sending stop adverts`);
      const sp = swPort(L, d.name, 'ens18'), pol = sp && sp.sw.ifs[sp.port].sw.rag, role = pol && sp.sw.rag[pol] ? sp.sw.rag[pol].role : null;
      if (role !== 'host' && role !== 'monitor') { const ll = f6(LLof(d.ifs.ens18.mac)); for (const h of devs(L, 'linux')) if (h !== d && h.ifs.ens18.seg === d.ifs.ens18.seg) delete h.ifs.ens18.ra.rt[ll]; } }
    d.rad = null; }
  if (s === 'nginx') d.ngx = null; if (s === 'unbound') d.unb = null; if (s === 'kea-dhcp6-server') d.kea = null;
  if (s === 'systemd-networkd') d.net = null;
}
// démarrage du système : charge la configuration des services actifs
function boot(L, d) { for (const [s, x] of Object.entries(d.svc)) if (x.active === 'active') { if (!loadService(L, d, s)) x.active = 'failed'; else x.pid = d.pid; } d.jr = {}; }
// « networkctl reconfigure » ou redémarrage de networkd : oublie l'état dynamique (RA, SLAAC, DHCPv6)
function reconfigure(L, d) { d.net = netConfig(d, 'ens18'); for (const i of Object.values(d.ifs)) { i.ra = { rt: {}, pf: {} }; i.tmpEpoch = (i.tmpEpoch || 0) + 1; } }

// ================================================================ état dérivé : compute(L)
const devs = (L, k) => Object.values(L.D).filter(d => !k || d.kind === k);
const iosV6 = i => i.v6en || i.addrs.length > 0 || !!i.ll;
function swPort(L, dn, ifn) { const sw = L.D['sw-acces01']; const p = SWPORT[dn + '|' + ifn]; return sw && p ? { sw, port: p } : null; }
function iosUp(L, d, ifn) {
  const i = d.ifs[ifn]; if (!i || i.shut) return false; if (ifn.startsWith('Lo')) return true; if (!i.seg) return false;
  // lien physique (opérateur, transit) : il faut l'équipement d'en face dans le laboratoire, sinon pas de porteuse (down/down)
  if (!/^v\d/.test(i.seg) && !Object.values(L.D).some(o => o !== d && Object.values(o.ifs).some(x => x.seg === i.seg))) return false;
  const sp = swPort(L, d.name, ifn); return !(sp && sp.sw.ifs[sp.port].shut);
}
function hostUp(L, d, ifn) { const i = d.ifs[ifn]; if (!i || !i.up) return false; const sp = swPort(L, d.name, ifn); return !(sp && sp.sw.ifs[sp.port].shut); }
function iosAddrs(L, d, ifn) {
  const i = d.ifs[ifn], on = iosV6(i) && !d.sw;
  const ll = on ? (i.ll ? p6(i.ll) : LLof(i.mac)) : null;
  const gl = i.addrs.map(a => { const q = pp(a.a); const n = a.eui ? (netOf(q.n, q.l) | eui64(i.mac)) : q.n; return { n, l: q.l, eui: !!a.eui, any: !!a.any, dup: false }; });
  return { on, up: iosUp(L, d, ifn), ll, gl };
}
function addRoute(rib, e) {
  const x = rib.find(r => r.n === e.n && r.l === e.l);
  if (!x) { rib.push(e); return; }
  if (e.ad < x.ad || (e.ad === x.ad && e.code === x.code && e.m < x.m)) { rib.splice(rib.indexOf(x), 1, e); return; }
  if (e.ad === x.ad && e.code === x.code && e.m === x.m) for (const h of e.nh) if (!x.nh.some(y => y.via === h.via && y.ifn === h.ifn)) x.nh.push(h);
}
function lookupRib(rib, n, skip) { let b = null; for (const e of rib || []) { if (skip && skip(e)) continue; if (netOf(n, e.l) === e.n && (!b || e.l > b.l)) b = e; } return b; }
function connected(L, d) {
  const rib = [];
  for (const [ifn] of Object.entries(d.ifs)) {
    const A = L.c.A[d.name + '|' + ifn]; if (!A.on || !A.up) continue;
    for (const g of A.gl) { if (g.dup) continue;
      if (g.l === 128) { rib.push({ code: 'LC', n: g.n, l: 128, ad: 0, m: 0, nh: [{ via: null, ifn }], recv: true }); continue; }
      addRoute(rib, { code: 'C', n: netOf(g.n, g.l), l: g.l, ad: 0, m: 0, nh: [{ via: null, ifn }] });
      if (!g.any) rib.push({ code: 'L', n: g.n, l: 128, ad: 0, m: 0, nh: [{ via: null, ifn }], recv: true });
    }
  }
  rib.push({ code: 'L', n: 0xff00n << 112n, l: 8, ad: 0, m: 0, nh: [{ via: null, ifn: 'Nu0' }], recv: true, mc: true });
  return rib;
}
function statics(L, d) {
  const c = L.c; const rib = c.rib[d.name] = c.rib[d.name].filter(e => e.code !== 'S');
  for (const s of d.st) {
    const q = pp(s.p); if (!q) continue; let h = null;
    if (s.ifn === 'Nu0') h = { via: null, ifn: 'Nu0' };
    else if (s.ifn) { const A = c.A[d.name + '|' + s.ifn]; if (!A || !A.up || !A.on) continue; h = { via: s.nh ? p6(s.nh) : null, ifn: s.ifn }; }
    else if (s.nh) {
      const n = p6(s.nh); const r = lookupRib(rib, n, e => e.code === 'S' || e.mc); if (!r || r.recv) continue;
      h = r.code === 'C' ? { via: n, ifn: r.nh[0].ifn } : { via: r.nh[0].via, ifn: r.nh[0].ifn, rec: f6(n) };
    }
    if (h) addRoute(rib, { code: 'S', n: netOf(q.n, q.l), l: q.l, ad: s.ad || 1, m: 0, nh: [h], cfgNh: s.nh });
  }
}
// ---------------------------------------------------------------- OSPFv3
function o3ifs(L) {
  const c = L.c, out = [];
  for (const d of devs(L, 'ios')) {
    if (!d.v6r) continue;
    for (const [pid, p] of Object.entries(d.o3)) if (!p.ridAct) c.err.push({ d: d.name, kind: 'nortrid', pid, style: p.style });
    for (const [ifn, i] of Object.entries(d.ifs)) {
      if (!i.o3) continue; const p = d.o3[i.o3.pid]; const A = c.A[d.name + '|' + ifn];
      if (!p || !p.ridAct || !A.up || !A.on) continue;
      const pas = p.pasDef ? !(p.npas || []).includes(ifn) : (p.pas || []).includes(ifn);
      out.push({ d: d.name, ifn, pid: i.o3.pid, area: i.o3.area, pas, cost: i.cost || 1, p2p: i.p2p || ifn.startsWith('Lo'), lo: ifn.startsWith('Lo'), ll: A.ll, seg: i.seg, rid: p.ridAct, style: p.style, gl: A.gl.filter(g => !g.dup && !g.any) });
    }
  }
  return out;
}
function ospf3(L) {
  const c = L.c, OI = o3ifs(L); c.o3if = OI; c.adj = []; c.dr = {};
  const bySeg = {};
  for (const x of OI) if (!x.lo) (bySeg[x.seg] ||= []).push(x);
  for (const [seg, xs] of Object.entries(bySeg)) {
    for (let a = 0; a < xs.length; a++) for (let b = a + 1; b < xs.length; b++) {
      const X = xs[a], Y = xs[b]; if (X.d === Y.d || X.pas || Y.pas) continue;
      if (X.area !== Y.area) { c.err.push({ d: X.d, kind: 'area', ifn: X.ifn, from: Y.ll, style: X.style }, { d: Y.d, kind: 'area', ifn: Y.ifn, from: X.ll, style: Y.style }); continue; }
      if (X.rid === Y.rid) { c.err.push({ d: X.d, kind: 'duprid', ifn: X.ifn, rid: X.rid }, { d: Y.d, kind: 'duprid', ifn: Y.ifn, rid: Y.rid }); continue; }
      c.adj.push({ a: X, b: Y }, { a: Y, b: X });
    }
    const act = xs.filter(x => !x.pas && !x.p2p && c.adj.some(j => j.a === x));
    if (act.length) { const s = act.slice().sort((p, q) => v4n(q.rid) - v4n(p.rid)); c.dr[seg] = { dr: s[0].d + '|' + s[0].ifn, bdr: s[1] ? s[1].d + '|' + s[1].ifn : null }; }
  }
  const nodes = [...new Set(OI.map(x => x.d))];
  const adv = {}; for (const x of OI) for (const g of x.gl) (adv[x.d] ||= []).push({ n: x.lo ? g.n : netOf(g.n, g.l), l: x.lo ? 128 : g.l, area: x.area, cost: x.lo ? 0 : x.cost });
  for (const X of nodes) {
    const dist = { [X]: 0 }, first = { [X]: [] }, done = new Set();
    for (;;) {
      let u = null; for (const n of Object.keys(dist)) if (!done.has(n) && (u == null || dist[n] < dist[u])) u = n;
      if (u == null) break; done.add(u);
      for (const j of c.adj.filter(j => j.a.d === u)) {
        const v = j.b.d, w = dist[u] + j.a.cost, hop = u === X ? [{ via: j.b.ll, ifn: j.a.ifn }] : first[u];
        if (dist[v] == null || w < dist[v]) { dist[v] = w; first[v] = hop.slice(); }
        else if (w === dist[v]) for (const h of hop) if (!first[v].some(z => z.via === h.via)) first[v].push(h);
      }
    }
    const rib = c.rib[X], mine = new Set(OI.filter(x => x.d === X).map(x => x.area)), best = {};
    for (const Y of Object.keys(dist)) {
      if (Y === X) continue;
      for (const P of adv[Y] || []) {
        if (rib.some(e => (e.code === 'C' || e.code === 'LC') && e.n === P.n && e.l === P.l)) continue;
        const k = P.n + '/' + P.l, m = dist[Y] + P.cost, code = mine.has(P.area) ? 'O' : 'OI';
        if (!best[k] || m < best[k].m) best[k] = { code, n: P.n, l: P.l, ad: 110, m, nh: first[Y].slice() };
        else if (m === best[k].m) for (const h of first[Y]) if (!best[k].nh.some(z => z.via === h.via)) best[k].nh.push(h);
      }
      for (const p of Object.values(L.D[Y].o3)) {
        if (p.def && (p.def.always || (c.rib[Y] || []).some(e => e.l === 0 && e.code === 'S'))) { if (!best['0/0'] || best['0/0'].code !== 'OE2' || dist[Y] < best['0/0'].fwd) best['0/0'] = { code: 'OE2', n: 0n, l: 0, ad: 110, m: p.def.metric || 1, fwd: dist[Y], nh: first[Y].slice() }; }
        for (const kind of ['static', 'connected']) if (p.red && p.red[kind]) for (const e of c.rib[Y] || []) {
          if (e.l === 0 || e.recv || (kind === 'static' ? e.code !== 'S' : e.code !== 'C')) continue;
          const k = e.n + '/' + e.l; if (!best[k]) best[k] = { code: 'OE2', n: e.n, l: e.l, ad: 110, m: 20, fwd: dist[Y], nh: first[Y].slice() };
        }
      }
    }
    for (const e of Object.values(best)) if (!rib.some(r => r.n === e.n && r.l === e.l && r.ad < 110)) addRoute(rib, e);
  }
}
// ---------------------------------------------------------------- annonces RA (et RA Guard)
function iosRA(L, d, ifn) {
  const i = d.ifs[ifn], A = L.c.A[d.name + '|' + ifn], pfx = {};
  for (const g of A.gl) if (!g.dup && g.l <= 64) { const k = pfxStr(g.n, g.l); pfx[k] ||= { n: f6(netOf(g.n, g.l)), l: g.l, L: true, A: true, valid: 2592000, pref: 604800 }; }
  for (const [k, o] of Object.entries(i.nd.pfx)) {
    const q = pp(k); if (!q) continue; const e = pfx[k] ||= { n: f6(q.n), l: q.l, L: true, A: true, valid: 2592000, pref: 604800 };
    if (o.valid != null) e.valid = o.valid; if (o.pref != null) e.pref = o.pref; if (o.noAuto) e.A = false; if (o.noOnlink) e.L = false; if (o.noAdv) delete pfx[k];
  }
  return { from: d.name, ifn, ll: f6(A.ll), mac: i.mac, M: i.nd.M, O: i.nd.O, life: i.nd.life, pref: i.nd.pref.toLowerCase(), int: i.nd.int, mtu: i.mtu, pfx: Object.values(pfx), rdnss: [], src: 'ios' };
}
function ras(L) {
  const c = L.c; c.ra = {}; c.rag = {};
  for (const [seg, ms] of Object.entries(c.seg)) for (const m of ms) {
    const d = L.D[m.d]; let ra = null;
    if (d.kind === 'ios') { const i = d.ifs[m.ifn], A = c.A[d.name + '|' + m.ifn]; if (d.v6r && A.on && A.up && i.nd.sup !== "all") ra = iosRA(L, d, m.ifn); }
    else if (d.rad && d.svc.radvd && d.svc.radvd.active === 'active' && d.rad.ifs[m.ifn] && d.rad.ifs[m.ifn].send) {
      const R = d.rad.ifs[m.ifn], i = d.ifs[m.ifn];
      ra = { from: d.name, ifn: m.ifn, ll: f6(LLof(i.mac)), mac: i.mac, M: R.M, O: R.O, life: R.life, pref: R.pref, int: 600, mtu: R.mtu || 0, pfx: R.pfx.map(p => Object.assign({}, p)), rdnss: R.rdnss.slice(), src: 'radvd' };
    }
    if (!ra) continue;
    const sp = swPort(L, d.name, m.ifn);
    if (sp) { const pol = sp.sw.ifs[sp.port].sw.rag; const role = pol && sp.sw.rag[pol] ? sp.sw.rag[pol].role : null; if (role === 'host' || role === 'monitor') { const k = sp.port; c.rag[k] = c.rag[k] || { n: 0, from: ra.ll, mac: ra.mac }; c.rag[k].n++; continue; } }
    (c.ra[seg] ||= []).push(ra);
  }
}
function dhcpGuardBlocks(L, dn, ifn) { const sp = swPort(L, dn, ifn); if (!sp) return false; const pol = sp.sw.ifs[sp.port].sw.dhg; return !!(pol && sp.sw.dhg[pol] && sp.sw.dhg[pol].role === 'client'); }
// ---------------------------------------------------------------- hôtes Debian
const PREF = { high: 3, medium: 2, low: 1 };
const sys = (d, k) => d.sysctl[k];
function hostBase(L, d) {
  const c = L.c, i = d.ifs.ens18, up = hostUp(L, d, 'ens18');
  const managed = !!(d.net && d.svc['systemd-networkd'] && d.svc['systemd-networkd'].active === 'active');
  const H = c.H[d.name] = { up, managed, addrs: [], routes: [], dns: [], dom: [], want: null, accept: false };
  const dis = sys(d, 'net.ipv6.conf.all.disable_ipv6') === '1' || sys(d, 'net.ipv6.conf.ens18.disable_ipv6') === '1';
  if (!up || dis) return;
  const fwdOn = sys(d, 'net.ipv6.conf.ens18.forwarding') === '1';
  const ar = sys(d, 'net.ipv6.conf.ens18.accept_ra');
  const accept = H.accept = managed ? (d.net.AcceptRA !== null ? d.net.AcceptRA : !fwdOn) : (ar === '2' || (ar === '1' && !fwdOn));
  if (!managed || d.net.LL !== 'no') H.addrs.push({ n: LLof(i.mac), l: 64, scope: 'link', src: 'll', flags: managed ? 'noprefixroute' : '', valid: -1, pref: -1 });
  H.routes.push({ n: 0xfe80n << 112n, l: 64, dev: 'ens18', proto: 'kernel', metric: 256 });
  const stat = managed ? d.net.Address.map(pp).filter(Boolean) : [];
  for (const q of stat) { H.addrs.push({ n: q.n, l: q.l, scope: scopeOf(q.n), src: 'static', flags: '', valid: -1, pref: -1 }); if (q.l < 128) H.routes.push({ n: netOf(q.n, q.l), l: q.l, dev: 'ens18', proto: 'kernel', metric: 256 }); }
  for (const a of i.man) { const q = pp(a); if (!q) continue; H.addrs.push({ n: q.n, l: q.l, scope: scopeOf(q.n), src: 'manual', flags: '', valid: -1, pref: -1 }); if (q.l < 128) H.routes.push({ n: netOf(q.n, q.l), l: q.l, dev: 'ens18', proto: 'kernel', metric: 256 }); }
  if (!accept) i.ra = { rt: {}, pf: {}, ol: {} };
  if (accept) {
    for (const ra of c.ra[i.seg] || []) {
      if (ra.from === d.name) continue;
      if (ra.life === 0) delete i.ra.rt[ra.ll]; else i.ra.rt[ra.ll] = { ll: ra.ll, mac: ra.mac, pref: ra.pref, life: ra.life, exp: L.t + ra.life, M: ra.M, O: ra.O, mtu: ra.mtu, from: ra.from };
      for (const p of ra.pfx) {
        const k = p.n + '/' + p.l;
        if (p.L) (i.ra.ol ||= {})[k] = { exp: L.t + p.valid };
        if (p.A && p.l === 64 && sys(d, 'net.ipv6.conf.ens18.autoconf') !== '0') i.ra.pf[k] = { valid: p.valid, pref: p.pref, exp: L.t + p.valid, pexp: L.t + p.pref, from: ra.from };
      }
      if ((!managed || d.net.UseDNS) && ra.rdnss.length) H.dns.push(...ra.rdnss);
    }
  }
  for (const tab of [i.ra.rt, i.ra.pf, i.ra.ol || {}]) for (const [k, v] of Object.entries(tab)) if (v.exp <= L.t) delete tab[k];
  const gen = sys(d, 'net.ipv6.conf.ens18.addr_gen_mode'), tmp = (managed && /^(yes|prefer-public)$/.test(d.net.Privacy)) || +sys(d, 'net.ipv6.conf.ens18.use_tempaddr') >= 1;
  for (const [k, p] of Object.entries(i.ra.pf)) {
    const q = pp(k); const iid = gen === '2' || gen === '3' ? stableIid(k, 'ens18', d.name) : eui64(i.mac);
    const base = { l: 64, scope: 'global', src: 'slaac', valid: p.exp - L.t, pref: Math.max(0, p.pexp - L.t), from: p.from };
    H.addrs.push(Object.assign({ n: netOf(q.n, 64) | iid, flags: managed ? 'dynamic mngtmpaddr noprefixroute' : 'dynamic mngtmpaddr' }, base));
    if (tmp) H.addrs.push(Object.assign({}, base, { n: netOf(q.n, 64) | tempIid(k, d.name, i.tmpEpoch || 0), flags: 'temporary dynamic', src: 'temp', pref: Math.min(base.pref, 86400) }));
  }
  for (const [k, v] of Object.entries(i.ra.ol || {})) { const q = pp(k); if (!H.routes.some(r => r.n === q.n && r.l === q.l)) H.routes.push({ n: q.n, l: q.l, dev: 'ens18', proto: 'ra', metric: 1024, exp: v.exp - L.t, pref: 'medium' }); }
  const rts = Object.values(i.ra.rt).sort((a, b) => (PREF[b.pref] || 2) - (PREF[a.pref] || 2) || (a.ll < b.ll ? -1 : 1));
  for (const r of rts) H.routes.push({ n: 0n, l: 0, via: p6(r.ll), dev: 'ens18', proto: 'ra', metric: 1024, exp: r.exp - L.t, pref: r.pref });
  if (managed) {
    for (const g of d.net.Gateway) H.routes.push({ n: 0n, l: 0, via: p6(g), dev: 'ens18', proto: 'static', metric: 1024, pref: 'medium' });
    for (const r of d.net.Routes) if (r.dst || r.gw) { const q = pp(r.dst || '::/0') || { n: 0n, l: 0 }; H.routes.push({ n: q.n, l: q.l, via: r.gw ? p6(r.gw) : null, dev: 'ens18', proto: 'static', metric: r.metric || 1024, pref: 'medium' }); }
    H.dns.push(...d.net.DNS); H.dom.push(...d.net.Domains);
    let want = null; if (d.net.DHCP === 'yes' || d.net.DHCP === 'ipv6') want = 'M';
    if (accept && d.net.DHCPv6Client !== 'no') { const fl = Object.values(i.ra.rt); if (fl.some(r => r.M) || d.net.DHCPv6Client === 'always') want = 'M'; else if (!want && fl.some(r => r.O)) want = 'O'; }
    H.want = want;
  }
  for (const r of d.mr) H.routes.push({ n: p6(r.n), l: r.l, via: r.via ? p6(r.via) : null, dev: r.dev || 'ens18', proto: 'boot', metric: r.metric == null ? 1024 : r.metric, pref: 'medium' });
}
const duidOf = d => '00:02:00:00:ab:11:' + (iid64('duid|' + d.name).toString(16).padStart(16, '0').match(/../g).join(':'));
const iaidOf = d => (hash('iaid|' + d.name + d.ifs.ens18.mac) >>> 0);
function dhcp(L) {
  const c = L.c, used = {};
  for (const d of devs(L, 'linux')) {
    const H = c.H[d.name]; if (!H || !H.want) continue; const i = d.ifs.ens18;
    for (const m of c.seg[i.seg] || []) {
      const r = L.D[m.d]; if (r.kind !== 'ios') continue; const ri = r.ifs[m.ifn];
      const base = { client: d.name, cll: f6(LLof(i.mac)), duid: duidOf(d), iaid: iaidOf(d), want: H.want };
      if (ri.dhcp.srv) {
        if (dhcpGuardBlocks(L, r.name, m.ifn)) continue;
        if (aclCheck(L, r, m.ifn, 'in', { proto: 'udp', dport: 547, src: LLof(i.mac), dst: p6('ff02::1:2') }) === 'deny') continue;
        const pool = r.pools[ri.dhcp.srv]; if (!pool) continue;
        const ls = Object.assign({ kind: 'ios', srv: r.name, ifn: m.ifn, pool: ri.dhcp.srv, addr: null, dns: pool.dns.slice(), dom: pool.dom ? [pool.dom] : [], valid: 0, pref: 0 }, base);
        if (H.want === 'M' && pool.addr) { const q = pp(pool.addr.p); ls.addr = f6(netOf(q.n, q.l) | (iid64(ls.duid) & ((1n << 64n) - 1n) & ~(1n << 57n))); ls.valid = pool.addr.valid; ls.pref = pool.addr.pref; }
        c.lease.push(ls); break;
      }
      if (ri.dhcp.relay.length) {
        if (aclCheck(L, r, m.ifn, 'in', { proto: 'udp', dport: 547, src: LLof(i.mac), dst: p6('ff02::1:2') }) === 'deny') continue;
        const A = c.A[r.name + '|' + m.ifn]; const g = A.gl.find(x => !x.dup); if (!g || !r.v6r) continue;
        let got = null;
        for (const dst of ri.dhcp.relay) {
          const dn = p6(dst.a); const go = fwd(L, r.name, dn, { proto: 'udp', dport: 547, src: g.n, dst: dn }, {}); if (!go.ok) continue;
          const srv = L.D[go.at]; if (srv.kind !== 'linux' || !srv.kea || srv.svc['kea-dhcp6-server'].active !== 'active') continue;
          if (!fwd(L, srv.name, g.n, { proto: 'udp', dport: 547, src: dn, dst: g.n }, {}).ok) continue;
          const sub = srv.kea.subs.find(s => inP(g.n, p6(s.n), s.l)); if (!sub) { const msg = `WARN  [kea-dhcp6.dhcp6/${srv.svc['kea-dhcp6-server'].pid || srv.pid}] DHCP6_SUBNET_SELECTION_FAILED duid=[${duidOf(d)}], tid=0x5e21a0: failed to select subnet for the client (relay link-address ${f6(g.n)})`; const j = srv.jr['kea-dhcp6-server'] || []; if (!j.some(x => x.endsWith(msg))) jr(srv, 'kea-dhcp6-server', jts(L) + ' ' + srv.host + ' kea-dhcp6[' + srv.pid + ']: ' + msg); continue; }
          const ls = Object.assign({ kind: 'kea', srv: srv.name, relay: r.name, rifn: m.ifn, sub: sub.id, subnet: sub.n + '/' + sub.l, addr: null, dns: sub.dns ? String(sub.dns).split(/\s*,\s*/) : [], dom: sub.dom ? String(sub.dom).split(/\s*,\s*/) : [], valid: srv.kea.valid, pref: srv.kea.pref, link: f6(g.n) }, base);
          if (H.want === 'M' && sub.pools.length) { const k = srv.name + '|' + sub.id; const idx = used[k] || 0; used[k] = idx + 1; const a = p6(sub.pools[0].a) + BigInt(idx); if (a <= p6(sub.pools[0].b)) ls.addr = f6(a); }
          got = ls; break;
        }
        if (got) { c.lease.push(got); break; }
      }
    }
  }
}
function hostFinish(L, d) {
  const H = L.c.H[d.name]; if (!H) return;
  for (const ls of L.c.lease.filter(x => x.client === d.name)) {
    if (ls.addr) H.addrs.push({ n: p6(ls.addr), l: 128, scope: 'global', src: 'dhcp6', flags: 'dynamic noprefixroute', valid: ls.valid, pref: ls.pref });
    H.dns.push(...ls.dns); H.dom.push(...ls.dom);
  }
  H.dns = [...new Set(H.dns.map(cn).filter(Boolean))]; H.dom = [...new Set(H.dom)];
}
// ---------------------------------------------------------------- NAT64 (IOS-XE, mode stateful)
function nat64State(L, d) {
  const N = d.n64; if (!N.pfx) return null;
  const inside = Object.entries(d.ifs).filter(([n, i]) => i.n64 && L.c.A[d.name + '|' + n].on && L.c.A[d.name + '|' + n].up).map(([n]) => n);
  const outside = Object.entries(d.ifs).filter(([n, i]) => i.n64 && i.v4 && L.c.A[d.name + '|' + n].up).map(([n]) => n);
  const list = N.lists.find(x => N.pools[x.pool] && d.acl[x.acl]) || null;
  return { pfx: N.pfx, inside, outside, list, ok: !!(d.v6r && list && inside.length && outside.length) };
}
function dad(L) {
  const c = L.c;
  for (const ms of Object.values(c.seg)) {
    const seen = {};
    for (const m of ms) { const A = c.A[m.d + '|' + m.ifn]; if (!A) continue; for (const g of A.gl) { if (g.any) continue; const k = String(g.n); if (seen[k]) { g.dup = true; c.err.push({ d: m.d, kind: 'dup', ifn: m.ifn, a: g.n }); } else seen[k] = m.d; } }
  }
}
function compute(L) {
  const c = L.c = { A: {}, seg: {}, rib: {}, adj: [], dr: {}, ra: {}, rag: {}, H: {}, lease: [], n64: {}, err: [] };
  for (const d of devs(L, 'ios')) for (const ifn of Object.keys(d.ifs)) c.A[d.name + '|' + ifn] = iosAddrs(L, d, ifn);
  for (const d of devs(L)) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (d.kind === 'ios' && (d.sw || ifn.startsWith('Lo'))) continue;
    const up = d.kind === 'ios' ? c.A[d.name + '|' + ifn].up : hostUp(L, d, ifn);
    if (i.seg && up) (c.seg[i.seg] ||= []).push({ d: d.name, ifn });
  }
  dad(L);
  for (const d of devs(L, 'ios')) c.rib[d.name] = connected(L, d);
  for (const d of devs(L, 'ios')) statics(L, d);
  ospf3(L);
  for (const d of devs(L, 'ios')) statics(L, d);
  ras(L);
  for (const d of devs(L, 'linux')) hostBase(L, d);
  dhcp(L);
  for (const d of devs(L, 'linux')) hostFinish(L, d);
  for (const d of devs(L, 'ios')) c.n64[d.name] = nat64State(L, d);
  logs(L);
}
// ---------------------------------------------------------------- journaux syslog (changements d'état)
function logs(L) {
  const c = L.c, st = L.st, q = L.quiet;
  const say = (dn, m) => { if (!q) emit(L, dn, stamp(L) + m); };
  const up = {};
  for (const d of devs(L, 'ios')) for (const ifn of Object.keys(d.ifs)) {
    const k = d.name + '|' + ifn, A = c.A[k], i = d.ifs[ifn];
    const now = i.shut ? 'admin' : A.up ? 'up' : 'down'; up[k] = now;
    const was = st.up[k]; if (was == null || was === now) continue;
    if (now === 'admin') { say(d.name, `%LINK-5-CHANGED: Interface ${longIf(ifn)}, changed state to administratively down`); if (was === 'up') say(d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(ifn)}, changed state to down`); }
    else if (now === 'up') { say(d.name, `%LINK-3-UPDOWN: Interface ${longIf(ifn)}, changed state to up`); say(d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(ifn)}, changed state to up`); }
    else if (was === 'up') { say(d.name, `%LINK-3-UPDOWN: Interface ${longIf(ifn)}, changed state to down`); say(d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(ifn)}, changed state to down`); }
  }
  st.up = up;
  const adj = c.adj.map(j => `${j.a.d}|${j.a.ifn}|${j.b.d}|${j.b.rid}|${j.a.pid}`);
  for (const j of c.adj) { const k = `${j.a.d}|${j.a.ifn}|${j.b.d}|${j.b.rid}|${j.a.pid}`; if (!st.adj.includes(k)) say(j.a.d, `%OSPFv3-5-ADJCHG: Process ${j.a.pid}, ${j.a.style === 'v3' ? 'IPv6, ' : ''}Nbr ${j.b.rid} on ${longIf(j.a.ifn)} from LOADING to FULL, Loading Done`); }
  for (const k of st.adj) if (!adj.includes(k)) { const [a, ifn, , rid, pid] = k.split('|'); if (L.D[a]) say(a, `%OSPFv3-5-ADJCHG: Process ${pid}, Nbr ${rid} on ${longIf(ifn)} from FULL to DOWN, Neighbor Down: Interface down or detached`); }
  st.adj = adj;
  const errs = c.err.map(e => `${e.d}|${e.kind}|${e.ifn || e.pid}`);
  for (const e of c.err) {
    const k = `${e.d}|${e.kind}|${e.ifn || e.pid}`; if ((st.nort || []).includes(k)) continue;
    if (e.kind === 'nortrid') say(e.d, `%OSPFv3-4-NORTRID: Process OSPFv3-${e.pid}-IPv6 could not pick a router-id, please configure manually`);
    if (e.kind === 'area') say(e.d, `%OSPFv3-4-ERRRCV: Received invalid packet: mismatched area ID from ${UP(f6(e.from))}, ${longIf(e.ifn)}`);
    if (e.kind === 'duprid') say(e.d, `%OSPFv3-4-DUP_RTRID_NBR: OSPF detected duplicate router-id ${e.rid} from ${longIf(e.ifn)}`);
    if (e.kind === 'dup') say(e.d, `%IPV6_ND-4-DUPLICATE: Duplicate address ${UP(f6(e.a))} on ${longIf(e.ifn)}`);
  }
  st.nort = errs;
  const sw = L.D['sw-acces01'];
  if (sw) { const was = st.rag || {}; for (const [p, x] of Object.entries(c.rag)) if (!was[p]) say(sw.name, `%SISF-4-PAK_DROP: Message dropped A=${UP(x.from)} M=${macCisco(x.mac)} V=10 I=${p} P=NDP::RA Reason=Packet not authorized on port`); st.rag = Object.fromEntries(Object.keys(c.rag).map(k => [k, 1])); }
}

// ================================================================ acheminement des paquets
const ICMPALIAS = { unreachable: 'destination-unreachable' };
function addrMatch(sp, n) { if (sp.any) return true; if (sp.host) return p6(sp.host) === n; const q = pp(sp.p); return !!q && inP(n, q.n, q.l); }
function aceMatch(e, p) {
  if (e.rem) return false;
  if (e.proto !== 'ipv6' && e.proto !== p.proto) return false;
  if (!addrMatch(e.s, p.src) || !addrMatch(e.d, p.dst)) return false;
  if (e.proto === 'icmp' && e.icmp) { if ((ICMPALIAS[e.icmp] || e.icmp) !== (ICMPALIAS[p.type] || p.type)) return false; }
  if ((e.proto === 'tcp' || e.proto === 'udp') && e.op) {
    const v = p.dport;
    if (e.op === 'eq' && v !== e.port) return false; if (e.op === 'neq' && v === e.port) return false;
    if (e.op === 'gt' && !(v > e.port)) return false; if (e.op === 'lt' && !(v < e.port)) return false;
    if (e.op === 'range' && !(v >= e.port && v <= e.port2)) return false;
  }
  return true;
}
// liste IPv6 IOS : première entrée qui correspond ; à la fin, permit implicites nd-na/nd-ns puis deny ipv6 any any
function aclEval(acl, p, count) {
  for (const e of acl) if (aceMatch(e, p)) { if (count) e.hits = (e.hits || 0) + 1; return e.act; }
  if (p.proto === 'icmp' && (p.type === 'nd-na' || p.type === 'nd-ns')) return 'permit';
  return 'deny';
}
function aclCheck(L, d, ifn, dir, p, count) { const i = d.ifs[ifn]; const nm = i && i.tf[dir]; if (!nm || !d.acl[nm]) return 'permit'; return aclEval(d.acl[nm], p, count); }
function ndBlocked(L, d, ifn) {
  if (d.kind !== 'ios') return false; const A = L.c.A[d.name + '|' + ifn]; const dst = A && A.ll != null ? A.ll : 0n; const src = (0xfe80n << 112n) | 0x2n;
  return aclCheck(L, d, ifn, 'in', { proto: 'icmp', type: 'nd-na', src, dst }) === 'deny' || aclCheck(L, d, ifn, 'in', { proto: 'icmp', type: 'nd-ns', src, dst }) === 'deny';
}
function ownsIf(L, dn, ifn, t) {
  const d = L.D[dn]; if (!d) return false;
  if (d.kind === 'ios') { const A = L.c.A[dn + '|' + ifn]; return !!A && A.on && A.up && (A.ll === t || A.gl.some(g => g.n === t && !g.dup)); }
  const H = L.c.H[dn]; return !!H && H.addrs.some(a => a.n === t);
}
function owns(L, dn, t) { const d = L.D[dn]; if (t === 1n) return true; return Object.keys(d.ifs).some(ifn => ownsIf(L, dn, ifn, t)); }
function segOwner(L, dn, ifn, t) {
  const d = L.D[dn], seg = d.ifs[ifn] && d.ifs[ifn].seg; if (!seg) return null;
  for (const m of L.c.seg[seg] || []) { if (m.d === dn && m.ifn === ifn) continue; if (ownsIf(L, m.d, m.ifn, t)) return m; }
  return null;
}
function hostLookup(L, dn, n) {
  const H = L.c.H[dn]; if (!H) return null; let b = null;
  const pr = r => PREF[r.pref] || 2;
  for (const r of H.routes) { if (netOf(n, r.l) !== r.n) continue; if (!b || r.l > b.l || (r.l === b.l && (pr(r) > pr(b) || (pr(r) === pr(b) && r.metric < b.metric)))) b = r; }
  return b ? { ifn: b.dev, via: b.via != null ? b.via : null, r: b } : null;
}
function iosLookup(L, dn, n) {
  const e = lookupRib(L.c.rib[dn], n, x => x.recv && !x.mc); if (!e) return null;
  if (e.mc || e.nh[0].ifn === 'Nu0') return { nul: true, e };
  return { ifn: e.nh[0].ifn, via: e.nh[0].via, e };
}
function srcFor(L, dn, n, ifnHint) {
  const d = L.D[dn];
  if (d.kind === 'linux') {
    const H = L.c.H[dn]; if (!H) return null; const r = hostLookup(L, dn, n); if (!r) return null;
    const lla = H.addrs.find(a => a.scope === 'link');
    if (isLL(n)) return lla ? lla.n : null;
    const g = H.addrs.filter(a => a.scope === 'global'); if (!g.length) return lla ? lla.n : null;
    g.sort((a, b) => ((b.pref !== 0) - (a.pref !== 0)) || (commonLen(b.n, n) - commonLen(a.n, n)) || ((a.src === 'temp') - (b.src === 'temp')));
    return g[0].n;
  }
  const r = iosLookup(L, dn, n); const ifn = ifnHint || (r && r.ifn);
  const A = ifn && L.c.A[dn + '|' + ifn];
  if (A && A.on) { if (isLL(n)) return A.ll; const g = A.gl.find(x => !x.dup); if (g) return g.n; }
  for (const k of Object.keys(d.ifs).sort(ifSort)) { const B = L.c.A[dn + '|' + k]; if (B.on && B.up) { const g = B.gl.find(x => !x.dup); if (g) return g.n; } }
  return null;
}
// Suit un paquet de saut en saut. Retour : { ok, at, why, hops, ifn, nat64 }
function fwd(L, from, dst, p, o = {}) {
  let cur = from, inIf = null; const hops = [];
  for (let ttl = 0; ttl < 16; ttl++) {
    const d = L.D[cur];
    if (d.kind === 'ios' && inIf && aclCheck(L, d, inIf, 'in', p, o.count) === 'deny') return { ok: false, why: 'acl', at: cur, ifn: inIf, hops };
    if (owns(L, cur, dst)) return { ok: true, at: cur, hops };
    if (inIf && d.kind === 'linux' && sys(d, 'net.ipv6.conf.all.forwarding') !== '1') return { ok: false, why: 'drop', at: cur, hops };
    if (inIf && d.kind === 'ios' && !d.v6r) return { ok: false, why: 'drop', at: cur, hops };
    if (isLL(dst) && inIf) return { ok: false, why: 'scope', at: cur, hops };
    if (isLL(dst) && !inIf) { let nb = null, oi = null; for (const ifn of Object.keys(d.ifs)) { nb = segOwner(L, cur, ifn, dst); if (nb) { oi = ifn; break; } } if (!nb) return { ok: false, why: 'noroute', at: cur, hops }; if (ndBlocked(L, d, oi) || ndBlocked(L, L.D[nb.d], nb.ifn)) return { ok: false, why: 'nd', at: cur, ifn: oi, target: dst, hops }; hops.push({ d: nb.d, ifn: nb.ifn }); cur = nb.d; inIf = nb.ifn; continue; }
    const N = d.kind === 'ios' && L.c.n64[cur];
    if (N && inIf && d.ifs[inIf].n64) { const q = pp(N.pfx); if (inP(dst, q.n, q.l)) return nat64Fwd(L, d, N, dst, p, o, hops); }
    const r = d.kind === 'ios' ? iosLookup(L, cur, dst) : hostLookup(L, cur, dst);
    if (!r) return { ok: false, why: 'noroute', at: cur, hops };
    if (r.nul) return { ok: false, why: 'null', at: cur, hops };
    if (d.kind === 'ios' && aclCheck(L, d, r.ifn, 'out', p, o.count) === 'deny') return { ok: false, why: 'acl', at: cur, ifn: r.ifn, hops };
    const target = r.via != null ? r.via : dst;
    const nb = segOwner(L, cur, r.ifn, target);
    if (!nb || ndBlocked(L, d, r.ifn) || ndBlocked(L, L.D[nb.d], nb.ifn)) return { ok: false, why: 'nd', at: cur, ifn: r.ifn, target, hops };
    hops.push({ d: nb.d, ifn: nb.ifn });
    cur = nb.d; inIf = nb.ifn;
  }
  return { ok: false, why: 'loop', at: cur, hops };
}
function nat64Fwd(L, d, N, dst, p, o, hops) {
  if (!N.ok) return { ok: false, why: 'nat64', at: d.name, hops };
  if (aclEval(d.acl[N.list.acl], p, false) !== 'permit') return { ok: false, why: 'nat64', at: d.name, hops };
  const v4 = v4s(Number(dst & 0xffffffffn)), pool = d.n64.pools[N.list.pool];
  if (!V4NET[v4]) return { ok: false, why: 'v4', at: d.name, hops, v4 };
  if (o.count) { const pt = 1024 + d.n64.tr.length; d.n64.tr.push({ proto: p.proto, v4, port: p.dport || 1, v6dst: f6(dst), v6src: f6(p.src), out: pool.a, oport: pt }); if (d.n64.tr.length > 12) d.n64.tr.shift(); }
  return { ok: true, at: d.name, hops, nat64: true, v4, pool: pool.a };
}
function ping(L, dn, dst, o = {}) {
  const src = o.src != null ? o.src : srcFor(L, dn, dst, o.ifn);
  if (src == null) return { ok: false, why: 'nosrc' };
  if (owns(L, dn, dst)) return { ok: true, local: true, src, at: dn, hops: [] };
  const a = fwd(L, dn, dst, { proto: 'icmp', type: 'echo-request', src, dst }, { count: o.count });
  if (!a.ok) return Object.assign(a, { src });
  const b = fwd(L, a.at, src, { proto: 'icmp', type: 'echo-reply', src: a.nat64 ? dst : dst, dst: src }, { count: o.count });
  if (!b.ok) return Object.assign(b, { src, back: true });
  return { ok: true, src, at: a.at, hops: a.hops, nat64: a.nat64, v4: a.v4 };
}
// --- sockets à l'écoute (ss) et connexion TCP
function sockets(L, d) {
  const out = []; if (!d || d.kind !== 'linux') return out; const on = s => d.svc[s] && d.svc[s].active === 'active';
  const pid = s => d.svc[s].pid || (500 + hash(d.name + s) % 400);
  if (on('ssh')) { out.push({ proto: 'tcp', v6: false, addr: '0.0.0.0', port: 22, proc: 'sshd', pid: pid('ssh'), fd: 6 }, { proto: 'tcp', v6: true, addr: '[::]', port: 22, proc: 'sshd', pid: pid('ssh'), fd: 7 }); }
  if (on('systemd-resolved')) { out.push({ proto: 'udp', v6: false, addr: '127.0.0.53%lo', port: 53, proc: 'systemd-resolve', pid: pid('systemd-resolved'), fd: 14 }, { proto: 'tcp', v6: false, addr: '127.0.0.53%lo', port: 53, proc: 'systemd-resolve', pid: pid('systemd-resolved'), fd: 15 }); }
  if (on('nginx') && d.ngx) { const seen = new Set(); let fd = 5; for (const l of d.ngx.listen) { const k = l.v6 + '|' + l.addr + '|' + l.port; if (seen.has(k)) continue; seen.add(k); out.push({ proto: 'tcp', v6: l.v6, addr: l.v6 ? '[' + l.addr + ']' : l.addr, port: l.port, proc: 'nginx', pid: pid('nginx'), fd: fd++ }); } }
  if (on('unbound') && d.unb) { let fd = 3; for (const a of d.unb.ifs.length ? d.unb.ifs : ['127.0.0.1', '::1']) { const v6 = a.includes(':'); const ad = a === '::0' ? '[::]' : v6 ? '[' + a + ']' : a; for (const pr of ['udp', 'tcp']) out.push({ proto: pr, v6, addr: ad, port: 53, proc: 'unbound', pid: pid('unbound'), fd: fd++ }); } }
  if (on('kea-dhcp6-server') && d.kea) { for (const x of d.kea.ifs) { const m = String(x).split('/'); if (m[1]) out.push({ proto: 'udp', v6: true, addr: '[' + m[1] + ']', port: 547, proc: 'kea-dhcp6', pid: pid('kea-dhcp6-server'), fd: 16 }); } out.push({ proto: 'udp', v6: true, addr: '[ff02::1:2]%ens18', port: 547, proc: 'kea-dhcp6', pid: pid('kea-dhcp6-server'), fd: 17 }); }
  return out;
}
function tcp(L, dn, dst, port, o = {}) {
  const src = srcFor(L, dn, dst); if (src == null) return { ok: false, why: 'nosrc' };
  let at = dn, hops = [];
  if (!owns(L, dn, dst)) { const a = fwd(L, dn, dst, { proto: 'tcp', dport: port, src, dst }, { count: o.count }); if (!a.ok) return Object.assign(a, { src }); at = a.at; hops = a.hops; if (a.nat64) return { ok: false, why: 'refused', src, at }; }
  const T = L.D[at]; if (T.kind !== 'linux' || !sockets(L, T).some(s => s.proto === 'tcp' && s.port === port && s.v6)) return { ok: false, why: 'refused', at, src };
  if (at !== dn && !fwd(L, at, src, { proto: 'tcp', dport: 40000 + (port % 1000), src: dst, dst: src }, { count: o.count }).ok) return { ok: false, why: 'timeout', at, src };
  return { ok: true, at, src, hops };
}
// ---------------------------------------------------------------- DNS (Unbound + Internet simulé)
const INET = () => p6('2001:db8:ffff::1');
function unbLookup(L, srv, name, type, csrc) {
  const u = srv.unb;
  let act = csrc === 1n ? 'allow' : 'refuse', best = -1;
  for (const a of u.acl) { const q = pp(a.p); if (q && csrc !== 1n && inP(csrc, q.n, q.l) && q.l > best) { best = q.l; act = a.act; } }
  if (!/^allow/.test(act)) return { st: 'REFUSED', ans: [] };
  name = name.toLowerCase().replace(/\.?$/, '.');
  const recs = u.data.filter(r => r.name === name);
  const zone = Object.keys(u.zones).find(z => name === z || name.endsWith('.' + z));
  if (recs.length || (zone && u.zones[zone] !== 'transparent')) {
    if (!recs.length) return { st: 'NXDOMAIN', ans: [], zone };
    return { st: 'NOERROR', ans: recs.filter(r => r.type === type).map(r => ({ name, ttl: r.ttl, type: r.type, val: r.val })), zone };
  }
  const isrc = srcFor(L, srv.name, INET());
  if (isrc == null || !fwd(L, srv.name, INET(), { proto: 'udp', dport: 53, src: isrc, dst: INET() }, {}).ok || !fwd(L, 'fai', isrc, { proto: 'udp', dport: 53000, src: INET(), dst: isrc }, {}).ok) return { st: 'SERVFAIL', ans: [] };
  const ext = EXT[name.slice(0, -1)];
  if (!ext) return { st: 'NXDOMAIN', ans: [] };
  if (ext[type]) return { st: 'NOERROR', ans: [{ name, ttl: 300, type, val: ext[type] }] };
  if (type === 'AAAA' && ext.A && u.modules.split(' ').includes('dns64')) { const pf = pp(u.dns64 || '64:ff9b::/96'); return { st: 'NOERROR', ans: [{ name, ttl: 300, type: 'AAAA', val: f6(netOf(pf.n, pf.l) | BigInt(v4n(ext.A))), synth: true }] }; }
  return { st: 'NOERROR', ans: [] };
}
function resolve(L, dn, name, type, server) {
  const H = L.c.H[dn]; const servers = server ? [server] : (H ? H.dns : []);
  if (!servers.length) return { st: 'noserver', ans: [] };
  for (const s of servers) {
    const sn = p6(s); if (sn == null) continue;
    let srv, src;
    if (owns(L, dn, sn)) { srv = dn; src = sn === 1n ? 1n : sn; }
    else {
      src = srcFor(L, dn, sn); if (src == null) continue;
      const a = fwd(L, dn, sn, { proto: 'udp', dport: 53, src, dst: sn }, {}); if (!a.ok) continue;
      srv = a.at; if (!fwd(L, srv, src, { proto: 'udp', dport: 33000, src: sn, dst: src }, {}).ok) continue;
    }
    const d = L.D[srv]; if (d.kind !== 'linux' || !d.unb || !d.svc.unbound || d.svc.unbound.active !== 'active') return { st: 'refused-port', ans: [], server: s };
    const r = unbLookup(L, d, name, type, src); r.server = s; return r;
  }
  return { st: 'timeout', ans: [], server: servers[0] };
}
// getaddrinfo simplifié : AAAA d'abord (l'hôte a une adresse globale IPv6), domaines de recherche
function lookupName(L, dn, name) {
  if (p6(name) != null) return { addr: p6(name) };
  if (/^localhost$|^ip6-localhost$/.test(name)) return { addr: 1n };
  const H = L.c.H[dn] || { dom: [] }; const d = L.D[dn];
  if (name === d.host) { const g = (H.addrs || []).find(a => a.scope === 'global'); if (g) return { addr: g.n, name }; }
  const c = name.endsWith('.') ? [name] : name.includes('.') ? [name, ...H.dom.map(x => name + '.' + x)] : [...H.dom.map(x => name + '.' + x), name];
  let temp = false;
  for (const n of c) {
    const r = resolve(L, dn, n, 'AAAA');
    if (r.st === 'noserver' || r.st === 'timeout' || r.st === 'SERVFAIL' || r.st === 'REFUSED' || r.st === 'refused-port') { temp = true; continue; }
    if (r.st === 'NOERROR' && r.ans.length) return { addr: p6(r.ans[0].val), name: n, synth: r.ans[0].synth };
    if (r.st === 'NOERROR') { const r4 = resolve(L, dn, n, 'A'); if (r4.ans && r4.ans.length) return { v4: r4.ans[0].val, name: n }; }
  }
  return { err: temp ? 'Temporary failure in name resolution' : 'Name or service not known' };
}
// ---------------------------------------------------------------- horloge
function tick(L, ms) {
  L.t += ms / 1000;
  let due = false;
  for (const d of devs(L, 'linux')) for (const i of Object.values(d.ifs)) for (const tab of [i.ra.rt, i.ra.pf, i.ra.ol || {}]) for (const v of Object.values(tab)) if (v.exp <= L.t) due = true;
  if (!due && Math.floor(L.t) % 30 !== 0) return false;
  compute(L); return due ? true : null;
}
// ---------------------------------------------------------------- API des objectifs (lecture seule)
const api = {
  v6r: (L, r) => !!(L.D[r] && L.D[r].v6r),
  up: (L, r, ifn) => !!(L.c.A[r + '|' + ifn] || {}).up,
  hasAddr: (L, r, ifn, a) => { const A = L.c.A[r + '|' + ifn], q = pp(a); return !!(A && q) && A.gl.some(g => g.n === q.n && g.l === q.l && !g.dup); },
  ll: (L, r, ifn) => { const A = L.c.A[r + '|' + ifn]; return A && A.ll != null ? f6(A.ll) : null; },
  ra: (L, seg, from) => (L.c.ra[seg] || []).find(x => !from || x.from === from) || null,
  raPfx: (L, seg, from, pfx) => { const ra = api.ra(L, seg, from); return ra ? ra.pfx.find(p => p.n + '/' + p.l === pfx) || null : null; },
  haddrs: (L, h) => ((L.c.H[h] || {}).addrs || []).map(a => ({ a: f6(a.n), l: a.l, src: a.src, scope: a.scope })),
  hasIn: (L, h, pfx, src) => { const q = pp(pfx); return ((L.c.H[h] || {}).addrs || []).some(a => inP(a.n, q.n, q.l) && (!src || a.src === src)); },
  defs: (L, h) => ((L.c.H[h] || {}).routes || []).filter(r => r.l === 0 && r.via != null).map(r => f6(r.via)),
  bestDef: (L, h) => { const r = hostLookup(L, h, p6('2001:db8:ffff::1')); return r && r.r.l === 0 && r.via != null ? f6(r.via) : null; },
  route: (L, r, pfx) => { const q = pfx === '::/0' ? { n: 0n, l: 0 } : pp(pfx); if (!q) return null; const e = (L.c.rib[r] || []).find(x => x.n === netOf(q.n, q.l) && x.l === q.l); return e ? { code: e.code, ad: e.ad, m: e.m, via: e.nh.map(h => h.via != null ? f6(h.via) : null) } : null; },
  statics: (L, r) => L.D[r].st.length,
  adj: (L, a, b) => L.c.adj.some(j => j.a.d === a && j.b.d === b),
  rid: (L, r) => { const p = Object.values(L.D[r].o3)[0]; return p ? p.ridAct : null; },
  o3if: (L, r, ifn) => (L.c.o3if || []).find(x => x.d === r && x.ifn === ifn) || null,
  ping: (L, from, dst) => { const n = p6(dst); return n != null && !!ping(L, from, n, {}).ok; },
  tcp: (L, from, dst, port) => { const n = p6(dst); return n != null && !!tcp(L, from, n, port).ok; },
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
  svc: (L, h, s) => { const x = L.D[h] && L.D[h].svc[s]; return x ? { active: x.active, enabled: x.enabled } : null; },
  dns: (L, h) => ({ servers: (L.c.H[h] || {}).dns || [], dom: (L.c.H[h] || {}).dom || [] }),
  resolve: (L, h, name, type) => resolve(L, h, name, type || 'AAAA'),
  lease: (L, h) => L.c.lease.find(x => x.client === h) || null,
  acl: (L, r, ifn, dir, k) => aclCheck(L, L.D[r], ifn, dir, { proto: k.proto, type: k.type, dport: k.dport, src: p6(k.src), dst: p6(k.dst) }, false),
  nat64: (L, r) => L.c.n64[r] || null,
  listens: (L, h, port, v6) => sockets(L, L.D[h]).some(s => s.proto === 'tcp' && s.port === port && s.v6 === v6),
  ragRole: (L, port) => { const sw = L.D['sw-acces01']; if (!sw) return null; const p = sw.ifs[port].sw.rag; return p && sw.rag[p] ? sw.rag[p].role : null; },
  dhgRole: (L, port) => { const sw = L.D['sw-acces01']; if (!sw) return null; const p = sw.ifs[port].sw.dhg; return p && sw.dhg[p] ? sw.dhg[p].role : null; },
  file: (L, h, p) => rd(L.D[h], p),
  D: (L, n) => L.D[n],
  p6, f6, cn, pp, inP,
};

// ================================================================ CLI IOS-XE
const PMODE = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', ifr: '(config-if-range)#', rtr: '(config-rtr)#', r3: '(config-router)#', af: '(config-router-af)#', pool: '(config-dhcpv6)#', acl: '(config-ipv6-acl)#', rag: '(config-ra-guard)#', dhg: '(config-dhcp-guard)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const R = S => S.L.D[S.rn];
const INV = '__INV__';
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifs: [], ctx: null, pending: null }; }
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands',
  ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', exit: 'Exit from the EXEC', end: 'Exit from configure mode',
  interface: 'Select an interface to configure', range: 'interface range command', hostname: 'Set system\'s network name', ipv6: 'IPv6 configuration commands',
  'unicast-routing': 'Enable unicast routing', cef: 'Cisco Express Forwarding for IPv6', route: 'Configure static routes', router: 'Enable a routing process',
  ospf: 'OSPF information', ospfv3: 'OSPFv3 information', neighbor: 'Show OSPF neighbor list', neighbors: 'Show IPv6 neighbor cache entries', routers: 'Show local IPv6 routers',
  dhcp: 'IPv6 DHCP', pool: 'Configure IPv6 DHCP pool', binding: 'Show DHCPv6 bindings', 'access-list': 'Configure access lists', nd: 'IPv6 interface Neighbor Discovery subcommands',
  raguard: 'RA guard configuration', guard: 'DHCPv6 guard configuration', policy: 'Define a policy', 'attach-policy': 'Apply a policy to the interface',
  address: 'Configure IPv6 address on interface', enable_: 'Enable IPv6 on interface', 'link-local': 'Use link-local address', 'eui-64': 'Use eui-64 interface identifier', anycast: 'Configure as an anycast',
  prefix: 'Configure IPv6 Routing Prefix Advertisement', 'managed-config-flag': 'Hosts should use DHCP for address config', 'other-config-flag': 'Hosts should use DHCP for non-address config',
  ra: 'Router Advertisement control', suppress: 'Suppress IPv6 Router Advertisements', interval: 'Set IPv6 Router Advertisement Interval', lifetime: 'Set IPv6 Router Advertisement Lifetime',
  'router-preference': 'Set default router preference value', server: 'Enable IPv6 DHCP server on interface', relay: 'Enable IPv6 DHCP relay agent', destination: 'Configure relay destination',
  'traffic-filter': 'Access control list for packets', area: 'Set the OSPF area ID', cost: 'Interface cost', network: 'Network type', 'router-id': 'router-id for this OSPF process',
  'passive-interface': 'Suppress routing updates on an interface', 'default-information': 'Distribution of default information', originate: 'Distribute a default route',
  redistribute: 'Redistribute IPv6 prefixes from another routing protocol', 'address-family': 'Enter Address Family command mode', 'exit-address-family': 'Exit from Address Family configuration mode',
  'dns-server': 'DNS servers', 'domain-name': 'Domain name to complete unqualified host names', permit: 'Specify packets to forward', deny: 'Specify packets to reject', sequence: 'Sequence number for this entry', remark: 'Access list entry comment',
  'device-role': 'Sets the role of the device attached to the port', nat64: 'NAT64 configuration', stateful: 'Stateful NAT64 prefix', v4: 'IPv4 pool', v6v4: 'IPv6 to IPv4 translation', list: 'Access list',
  shutdown: 'Shutdown the selected interface', description: 'Interface specific description', mtu: 'Set IPv6 Maximum Transmission Unit', ip: 'Interface Internet Protocol config commands',
  switchport: 'Set switching mode characteristics', 'running-config': 'Current operating configuration', brief: 'Brief summary', protocols: 'IPv6 Routing Protocols', logging: 'Show the contents of logging buffers',
  interfaces: 'Interface status and configuration', version: 'System hardware and software status', clock: 'Display the system clock', translations: 'NAT64 translations', statistics: 'NAT64 statistics',
  copy: 'Copy from one file to another', write: 'Write running configuration to memory', terminal: 'Set terminal line parameters', debug: 'Debugging functions', undebug: 'Disable debugging functions',
  do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', process: 'Reset OSPF process', status: 'Show interface line status',
};
function C_(w, f, o = {}) { return { w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null }; }
const IFPH = '<interface>';
const SHOW = [
  C_('show running-config', (S, a) => showRun(S, a), { rest: 1, sub: [['interface', 'Show interface configuration']] }),
  C_('show version', S => showVersion(S)),
  C_('show clock', S => { const d = clk(S.L); return `*${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}.${String(S.L.seq * 37 % 1000).padStart(3, '0')} UTC Wed Dec 16 2026`; }),
  C_('show ipv6 interface brief', S => showV6Brief(S)),
  C_('show ipv6 interface', (S, a) => showV6If(S, a), { rest: 1, ph: IFPH }),
  C_('show ipv6 route', (S, a) => showV6Route(S, a), { rest: 1, sub: [['ospf', 'Open Shortest Path First (OSPFv3)'], ['static', 'Static routes'], ['connected', 'Connected'], ['local', 'Local'], ['X:X:X:X::X', 'IPv6 address']] }),
  C_('show ipv6 neighbors', (S, a) => showV6Nbr(S, a), { rest: 1 }),
  C_('show ipv6 routers', S => showV6Routers(S)),
  C_('show ipv6 ospf neighbor', S => showO3Nbr(S, 'legacy'), { rest: 1 }),
  C_('show ipv6 ospf interface', (S, a) => showO3If(S, a, 'legacy'), { rest: 1, sub: [['brief', 'Brief summary of OSPF interface']] }),
  C_('show ipv6 ospf', S => showO3(S, 'legacy')),
  C_('show ospfv3 neighbor', S => showO3Nbr(S, 'v3'), { rest: 1 }),
  C_('show ospfv3 interface', (S, a) => showO3If(S, a, 'v3'), { rest: 1, sub: [['brief', 'Brief summary of OSPFv3 interface']] }),
  C_('show ospfv3', S => showO3(S, 'v3')),
  C_('show ipv6 protocols', S => showV6Proto(S)),
  C_('show ipv6 dhcp pool', S => showDhcpPool(S), { rest: 1 }),
  C_('show ipv6 dhcp binding', S => showDhcpBind(S)),
  C_('show ipv6 dhcp interface', (S, a) => showDhcpIf(S, a), { rest: 1 }),
  C_('show ipv6 dhcp guard policy', (S, a) => showDhg(S, a), { rest: 1 }),
  C_('show ipv6 access-list', (S, a) => showAcl(S, a), { rest: 1, ph: 'WORD' }),
  C_('show ipv6 nd raguard policy', (S, a) => showRag(S, a), { rest: 1, ph: 'WORD' }),
  C_('show interfaces status', S => showIfStatus(S)),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1 }),
  C_('show nat64 translations', S => showN64Tr(S)),
  C_('show nat64 statistics', S => showN64St(S)),
  C_('show logging', S => showLog(S)),
];
const EXEC_COMMON = [
  ...SHOW,
  C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'X:X:X:X::X' }),
  C_('traceroute', (S, a) => doTrace(S, a), { rest: 1, ph: 'X:X:X:X::X' }),
  C_('terminal length', () => '', { rest: 1, ph: '<0-512>' }),
  C_('exit', S => { S.mode = 'exec'; return ''; }),
];
const IFCMD = [
  C_('ipv6 address', (S, a, n) => cfgV6Addr(S, a, n), { rest: 1, sub: [['autoconfig', 'Obtain address using autoconfiguration'], ['dhcp', 'Obtain IPv6 address from DHCP server']], ph: 'X:X:X:X::X/<0-128>' }),
  C_('ipv6 enable', (S, a, n) => eachIf(S, i => { i.v6en = !n; })),
  C_('ipv6 mtu', (S, a, n) => { if (n) return eachIf(S, i => { i.mtu = 1500; }); const v = +a[0]; if (!(v >= 1280 && v <= 9976)) return '% Invalid input: <1280-9976>'; return eachIf(S, i => { i.mtu = v; }); }, { rest: 1, ph: '<1280-9976>' }),
  C_('ipv6 nd prefix', (S, a, n) => cfgNdPrefix(S, a, n), { rest: 1, ph: 'X:X:X:X::X/<0-128> [<valid> <preferred>] [no-autoconfig] [no-onlink]' }),
  C_('ipv6 nd managed-config-flag', (S, a, n) => eachIf(S, i => { i.nd.M = !n; })),
  C_('ipv6 nd other-config-flag', (S, a, n) => eachIf(S, i => { i.nd.O = !n; })),
  C_('ipv6 nd ra suppress', (S, a, n) => eachIf(S, i => { i.nd.sup = n ? false : (/^a/i.test(a[0] || '') ? 'all' : 'periodic'); }), { rest: 1, sub: [['all', 'Suppress all IPv6 RA']] }),
  C_('ipv6 nd suppress-ra', (S, a, n) => eachIf(S, i => { i.nd.sup = n ? false : 'periodic'; })),
  C_('ipv6 nd ra interval', (S, a, n) => { if (n) return eachIf(S, i => { i.nd.int = 200; }); const v = +a[0]; if (!(v >= 4 && v <= 1800)) return INV; return eachIf(S, i => { i.nd.int = v; }); }, { rest: 1, ph: '<4-1800>' }),
  C_('ipv6 nd ra lifetime', (S, a, n) => { if (n) return eachIf(S, i => { i.nd.life = 1800; }); const v = +a[0]; if (!(Number.isInteger(v) && v >= 0 && v <= 9000)) return INV; return eachIf(S, i => { i.nd.life = v; }); }, { rest: 1, ph: '<0-9000>' }),
  C_('ipv6 nd router-preference', (S, a, n) => { if (n) return eachIf(S, i => { i.nd.pref = 'Medium'; }); const v = ['High', 'Medium', 'Low'].find(x => x.toLowerCase().startsWith((a[0] || '-').toLowerCase())); if (!v) return INV; return eachIf(S, i => { i.nd.pref = v; }); }, { rest: 1, sub: [['High', 'High default router preference'], ['Medium', 'Medium default router preference (default)'], ['Low', 'Low default router preference']] }),
  C_('ipv6 nd raguard attach-policy', (S, a, n) => { if (!R(S).sw) return INV; if (!n && !a[0]) return '% Incomplete command.'; return eachIf(S, i => { i.sw.rag = n ? null : a[0]; }); }, { rest: 1, ph: 'WORD' }),
  C_('ipv6 dhcp guard attach-policy', (S, a, n) => { if (!R(S).sw) return INV; if (!n && !a[0]) return '% Incomplete command.'; return eachIf(S, i => { i.sw.dhg = n ? null : a[0]; }); }, { rest: 1, ph: 'WORD' }),
  C_('ipv6 dhcp server', (S, a, n) => cfgDhcpSrv(S, a, n), { rest: 1, ph: 'WORD [rapid-commit]' }),
  C_('ipv6 dhcp relay destination', (S, a, n) => cfgRelay(S, a, n), { rest: 1, ph: 'X:X:X:X::X [<interface>]' }),
  C_('ipv6 ospf', (S, a, n) => cfgIfOspf(S, a, n, 'legacy'), { rest: 1, ph: '<1-65535> area <id>' }),
  C_('ipv6 ospf cost', (S, a, n) => cfgIfCost(S, a, n), { rest: 1, ph: '<1-65535>' }),
  C_('ipv6 ospf network', (S, a, n) => cfgIfNet(S, a, n), { rest: 1, sub: [['point-to-point', 'Specify OSPF point-to-point network'], ['broadcast', 'Specify OSPF broadcast multi-access network']] }),
  C_('ospfv3', (S, a, n) => cfgIfOspf(S, a, n, 'v3'), { rest: 1, ph: '<1-65535> ipv6 area <id>' }),
  C_('ospfv3 cost', (S, a, n) => cfgIfCost(S, a, n), { rest: 1, ph: '<1-65535>' }),
  C_('ospfv3 network', (S, a, n) => cfgIfNet(S, a, n), { rest: 1, sub: [['point-to-point', 'Specify OSPF point-to-point network'], ['broadcast', 'Specify OSPF broadcast multi-access network']] }),
  C_('ipv6 traffic-filter', (S, a, n) => cfgTf(S, a, n), { rest: 1, ph: 'WORD in|out' }),
  C_('nat64 enable', (S, a, n) => R(S).sw ? INV : eachIf(S, i => { i.n64 = !n; })),
  C_('ip address', (S, a, n) => { if (n) return eachIf(S, i => { i.v4 = null; }); const ip = v4n(a[0] || ''), m = v4n(a[1] || ''); if (ip == null || m == null) return a.length < 2 ? '% Incomplete command.' : INV; return eachIf(S, i => { i.v4 = a[0] + ' ' + a[1]; }); }, { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
  C_('shutdown', (S, a, n) => eachIf(S, i => { i.shut = !n; })),
  C_('description', (S, a, n) => eachIf(S, i => { i.desc = n ? '' : a.join(' '); }), { rest: 1, ph: 'LINE' }),
  C_('switchport mode', (S, a) => R(S).sw ? '' : INV, { rest: 1, sub: [['access', 'Set trunking mode to ACCESS unconditionally'], ['trunk', 'Set trunking mode to TRUNK unconditionally']] }),
  C_('switchport access vlan', (S, a) => { if (!R(S).sw) return INV; const v = +a[0]; if (!(v >= 1 && v <= 4094)) return INV; return eachIf(S, i => { i.sw.vlan = v; }); }, { rest: 1, ph: '<1-4094>' }),
  C_('spanning-tree portfast', () => '', { rest: 1 }),
  C_('negotiation auto', () => ''),
  C_('exit', S => { S.mode = 'conf'; S.ifs = []; return ''; }),
  C_('end', S => { S.mode = 'priv'; S.ifs = []; return ''; }),
];
const CMD = {
  exec: [...EXEC_COMMON, C_('enable', S => { S.mode = 'priv'; return ''; })],
  priv: [...EXEC_COMMON,
    C_('enable', () => ''),
    C_('disable', S => { S.mode = 'exec'; return ''; }),
    C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('clear ipv6 neighbors', S => { ev(S.L, 'clearnd', { d: S.rn }); return ''; }),
    C_('clear ipv6 ospf process', S => clearO3(S, 'Reset ALL OSPFv3 processes? [no]: ')),
    C_('clear ospfv3 process', S => clearO3(S, 'Reset selected OSPFv3 processes? [no]: ')),
    C_('copy running-config startup-config', S => { S.pending = () => { R(S).saved = true; return '\nBuilding configuration...\n[OK]'; }; return { ask: 'Destination filename [startup-config]? ' }; }),
    C_('write memory', S => { R(S).saved = true; return 'Building configuration...\n[OK]'; }),
    C_('debug ipv6 nd', () => '  ICMP Neighbor Discovery events debugging is on'),
    C_('undebug all', () => 'All possible debugging has been turned off'),
  ],
  conf: [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = 'Router'; return ''; } if (!a[0]) return '% Incomplete command.'; R(S).host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('ipv6 unicast-routing', (S, a, n) => { R(S).v6r = !n; return ''; }),
    C_('ipv6 cef', () => ''),
    C_('interface', (S, a) => cfgInterface(S, a), { rest: 1, ph: IFPH }),
    C_('interface range', (S, a) => cfgRange(S, a), { rest: 1, ph: '<interface> - <n>' }),
    C_('ipv6 route', (S, a, n) => cfgRoute(S, a, n), { rest: 1, ph: 'X:X:X:X::X/<0-128> [<interface>] [X:X:X:X::X] [<1-254>]' }),
    C_('ipv6 router ospf', (S, a, n) => cfgO3Proc(S, a, n, 'legacy'), { rest: 1, ph: '<1-65535>' }),
    C_('router ospfv3', (S, a, n) => cfgO3Proc(S, a, n, 'v3'), { rest: 1, ph: '<1-65535>' }),
    C_('ipv6 dhcp pool', (S, a, n) => { const d = R(S); if (!a[0]) return '% Incomplete command.'; if (n) { delete d.pools[a[0]]; return ''; } d.pools[a[0]] ||= { addr: null, dns: [], dom: null }; S.ctx = a[0]; S.mode = 'pool'; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('ipv6 access-list', (S, a, n) => { const d = R(S); if (!a[0]) return '% Incomplete command.'; if (n) { delete d.acl[a[0]]; return ''; } d.acl[a[0]] ||= []; S.ctx = a[0]; S.mode = 'acl'; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('ipv6 nd raguard policy', (S, a, n) => { const d = R(S); if (!d.sw) return INV; if (!a[0]) return '% Incomplete command.'; if (n) { delete d.rag[a[0]]; return ''; } d.rag[a[0]] ||= { role: 'host' }; S.ctx = a[0]; S.mode = 'rag'; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('ipv6 dhcp guard policy', (S, a, n) => { const d = R(S); if (!d.sw) return INV; if (!a[0]) return '% Incomplete command.'; if (n) { delete d.dhg[a[0]]; return ''; } d.dhg[a[0]] ||= { role: 'client' }; S.ctx = a[0]; S.mode = 'dhg'; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('nat64 prefix stateful', (S, a, n) => { const d = R(S); if (d.sw) return INV; if (n) { d.n64.pfx = null; return ''; } const q = pp(a[0] || ''); if (!q) return a[0] ? INV : '% Incomplete command.'; if (![32, 40, 48, 56, 64, 96].includes(q.l)) return '% Invalid prefix length, valid lengths are 32, 40, 48, 56, 64 and 96'; d.n64.pfx = pfxStr(q.n, q.l); return ''; }, { rest: 1, ph: 'X:X:X:X::X/<0-128>' }),
    C_('nat64 v4 pool', (S, a, n) => { const d = R(S); if (d.sw) return INV; if (n) { delete d.n64.pools[a[0]]; return ''; } if (a.length < 3) return '% Incomplete command.'; if (v4n(a[1]) == null || v4n(a[2]) == null) return INV; if (v4n(a[2]) < v4n(a[1])) return '% Invalid range'; d.n64.pools[a[0]] = { a: a[1], b: a[2] }; return ''; }, { rest: 1, ph: 'WORD A.B.C.D A.B.C.D' }),
    C_('nat64 v6v4 list', (S, a, n) => { const d = R(S); if (d.sw) return INV; const k = a.indexOf('pool'); if (n) { d.n64.lists = d.n64.lists.filter(x => x.acl !== a[0]); return ''; } if (!a[0] || k !== 1 || !a[2]) return '% Incomplete command.'; d.n64.lists = d.n64.lists.filter(x => x.acl !== a[0]); d.n64.lists.push({ acl: a[0], pool: a[2], overload: a.includes('overload') }); return ''; }, { rest: 1, ph: 'WORD pool WORD [overload]' }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
    C_('exit', S => { S.mode = 'priv'; return ''; }),
  ],
  if: IFCMD, ifr: IFCMD,
  rtr: [
    C_('router-id', (S, a, n) => cfgRid(S, a, n), { rest: 1, ph: 'A.B.C.D' }),
    C_('passive-interface', (S, a, n) => cfgPassive(S, a, n), { rest: 1, sub: [['default', 'Suppress routing updates on all interfaces']], ph: IFPH }),
    C_('default-information originate', (S, a, n) => cfgDefOrig(S, a, n), { rest: 1, sub: [['always', 'Always advertise default route'], ['metric', 'OSPF default metric'], ['metric-type', 'OSPF metric type for default routes']] }),
    C_('redistribute', (S, a, n) => cfgRedist(S, a, n), { rest: 1, sub: [['static', 'Static routes'], ['connected', 'Connected']] }),
    C_('log-adjacency-changes', () => '', { rest: 1 }),
    C_('auto-cost reference-bandwidth', () => '% OSPFv3: Reference bandwidth is changed.\n        Please ensure reference bandwidth is consistent across all routers.', { rest: 1 }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
  ],
  r3: [
    C_('router-id', (S, a, n) => cfgRid(S, a, n), { rest: 1, ph: 'A.B.C.D' }),
    C_('address-family ipv6', (S, a) => { if (a[0] && !'unicast'.startsWith(a[0].toLowerCase())) return INV; o3p(S).af = true; S.mode = 'af'; return ''; }, { rest: 1, sub: [['unicast', 'Address Family modifier']] }),
    C_('passive-interface', (S, a, n) => cfgPassive(S, a, n), { rest: 1, sub: [['default', 'Suppress routing updates on all interfaces']], ph: IFPH }),
    C_('log-adjacency-changes', () => '', { rest: 1 }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
  ],
  af: [
    C_('passive-interface', (S, a, n) => cfgPassive(S, a, n), { rest: 1, sub: [['default', 'Suppress routing updates on all interfaces']], ph: IFPH }),
    C_('default-information originate', (S, a, n) => cfgDefOrig(S, a, n), { rest: 1, sub: [['always', 'Always advertise default route'], ['metric', 'OSPF default metric'], ['metric-type', 'OSPF metric type for default routes']] }),
    C_('redistribute', (S, a, n) => cfgRedist(S, a, n), { rest: 1, sub: [['static', 'Static routes'], ['connected', 'Connected']] }),
    C_('maximum-paths', () => '', { rest: 1, ph: '<1-32>' }),
    C_('exit-address-family', S => { S.mode = 'r3'; return ''; }),
    C_('exit', S => { S.mode = 'r3'; return ''; }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
  ],
  pool: [
    C_('address prefix', (S, a, n) => cfgPoolAddr(S, a, n), { rest: 1, ph: 'X:X:X:X::X/<0-128> [lifetime <valid> <preferred>]' }),
    C_('dns-server', (S, a, n) => { const p = R(S).pools[S.ctx], v = p6(a[0] || ''); if (n) { p.dns = a[0] ? p.dns.filter(x => x !== cn(a[0])) : []; return ''; } if (v == null) return a[0] ? INV : '% Incomplete command.'; if (!p.dns.includes(f6(v))) p.dns.push(f6(v)); return ''; }, { rest: 1, ph: 'X:X:X:X::X' }),
    C_('domain-name', (S, a, n) => { const p = R(S).pools[S.ctx]; if (n) { p.dom = null; return ''; } if (!a[0]) return '% Incomplete command.'; p.dom = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
  ],
  acl: [
    C_('permit', (S, a, n) => cfgAce(S, ['permit', ...a], n), { rest: 1, sub: [['icmp', 'Internet Control Message Protocol'], ['ipv6', 'Any IPv6'], ['tcp', 'Transmission Control Protocol'], ['udp', 'User Datagram Protocol']] }),
    C_('deny', (S, a, n) => cfgAce(S, ['deny', ...a], n), { rest: 1, sub: [['icmp', 'Internet Control Message Protocol'], ['ipv6', 'Any IPv6'], ['tcp', 'Transmission Control Protocol'], ['udp', 'User Datagram Protocol']] }),
    C_('sequence', (S, a, n) => cfgAce(S, ['sequence', ...a], n), { rest: 1, ph: '<1-4294967295>' }),
    C_('remark', (S, a, n) => { if (n) return ''; const acl = R(S).acl[S.ctx]; acl.push({ seq: nextSeq(acl), rem: a.join(' ') }); acl.sort((x, y) => x.seq - y.seq); return ''; }, { rest: 1, ph: 'LINE' }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
  ],
  rag: [
    C_('device-role', (S, a) => { const v = ['host', 'router', 'monitor', 'switch'].find(x => x.startsWith((a[0] || '-').toLowerCase())); if (!v) return a[0] ? INV : '% Incomplete command.'; R(S).rag[S.ctx].role = v; return ''; }, { rest: 1, sub: [['host', 'Attached device is a host'], ['monitor', 'Attached device is a monitor'], ['router', 'Attached device is a router'], ['switch', 'Attached device is a switch']] }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
  ],
  dhg: [
    C_('device-role', (S, a) => { const v = ['client', 'server', 'monitor'].find(x => x.startsWith((a[0] || '-').toLowerCase())); if (!v) return a[0] ? INV : '% Incomplete command.'; R(S).dhg[S.ctx].role = v; return ''; }, { rest: 1, sub: [['client', 'Attached device is a client'], ['monitor', 'Attached device is a monitor'], ['server', 'Attached device is a server']] }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
  ],
};
// ---------------------------------------------------------------- gestionnaires de configuration
function eachIf(S, f) { const d = R(S); for (const n of S.ifs) if (d.ifs[n]) f(d.ifs[n], n); return ''; }
function mkLoop(d, n) { d.ifs[n] = mkIosIf('lo:' + d.name + ':' + n, IOSHW[d.name].mac + 'ff', false); }
function cfgInterface(S, a) {
  const d = R(S); const ifn = normIf(a.join('')); if (!ifn) return a.length ? INV : '% Incomplete command.';
  if (!d.ifs[ifn]) { if (ifn.startsWith('Lo') && !d.sw) mkLoop(d, ifn); else return INV; }
  S.ifs = [ifn]; S.mode = 'if'; return '';
}
function cfgRange(S, a) {
  const d = R(S), txt = a.join(' '), out = [];
  for (const part of txt.split(',')) {
    const m = part.trim().match(/^([a-z]+\s*[\d/]+?)(\d+)\s*(?:-\s*(\d+))?$/i); if (!m) return INV;
    const base = normIf(m[1] + m[2]); if (!base) return INV; const pre = base.slice(0, base.length - m[2].length);
    const lo = +m[2], hi = m[3] != null ? +m[3] : lo; if (hi < lo) return '% Invalid input: range must be ascending';
    for (let k = lo; k <= hi; k++) { const n = pre + k; if (!d.ifs[n]) return INV; out.push(n); }
  }
  S.ifs = out; S.mode = 'ifr'; return '';
}
function cfgV6Addr(S, a, n) {
  const d = R(S);
  if (d.sw) return '% IPv6 addresses may not be configured on L2 links.';
  if (n && !a.length) return eachIf(S, i => { i.addrs = []; i.ll = null; });
  if (!a.length) return '% Incomplete command.';
  if (/^autoconfig$|^dhcp$/i.test(a[0])) return n ? '' : '% (simulateur) Les routeurs d\'Aurora reçoivent des adresses statiques : autoconfig/dhcp non simulés ici.';
  const kw = (a[1] || '').toLowerCase();
  if (kw && kw.length >= 2 && 'link-local'.startsWith(kw)) {
    const v = p6(a[0]); if (v == null) return INV; if (!isLL(v)) return '% Invalid link-local address';
    return eachIf(S, i => { i.ll = n ? null : f6(v); });
  }
  const q = pp(a[0]); if (!q) return !kw && p6(a[0]) != null ? '% Incomplete command.' : INV;
  if (isLL(q.n) || isMC(q.n) || q.n === 0n) return '% Invalid address';
  if (kw && !(kw.length >= 2 && ('eui-64'.startsWith(kw) || 'anycast'.startsWith(kw)))) return INV;
  const eui = kw.startsWith('eu'), any = kw.startsWith('an');
  if (eui && q.l > 64) return '% Invalid prefix length for EUI-64';
  const key = f6(eui ? netOf(q.n, q.l) : q.n) + '/' + q.l;
  if (n) return eachIf(S, i => { i.addrs = i.addrs.filter(x => x.a !== key); });
  for (const ifn of S.ifs) for (const [on, oi] of Object.entries(d.ifs)) {
    if (on === ifn) continue;
    for (const x of oi.addrs) { const o = pp(x.a); const l = Math.min(o.l, q.l); if (l < 128 && netOf(o.n, l) === netOf(q.n, l)) return `% ${UP(pfxStr(q.n, q.l))} overlaps with ${longIf(on)}`; }
  }
  return eachIf(S, i => { if (!i.addrs.some(x => x.a === key)) i.addrs.push({ a: key, eui, any }); });
}
function lifeArg(v) { if (/^infinite$/i.test(v)) return 4294967295; const n = +v; return Number.isInteger(n) && n >= 0 && n <= 4294967295 ? n : null; }
function cfgNdPrefix(S, a, n) {
  if (!a.length) return '% Incomplete command.';
  const q = pp(a[0]); if (!q) return INV; const k = pfxStr(q.n, q.l);
  if (n) return eachIf(S, i => { delete i.nd.pfx[k]; });
  const o = { valid: null, pref: null, noAuto: false, noOnlink: false, noAdv: false };
  let j = 1;
  if (a[j] && lifeArg(a[j]) != null) { o.valid = lifeArg(a[j]); o.pref = lifeArg(a[j + 1] || ''); if (o.pref == null) return '% Incomplete command.'; if (o.pref > o.valid) return '% Preferred lifetime must not exceed valid lifetime'; j += 2; }
  for (; j < a.length; j++) { const w = a[j].toLowerCase(); if ('no-autoconfig'.startsWith(w) && w.length > 3) o.noAuto = true; else if ('no-onlink'.startsWith(w) && w.length > 3) o.noOnlink = true; else if ('no-advertise'.startsWith(w) && w.length > 4) o.noAdv = true; else if (w === 'off-link') o.noOnlink = true; else return INV; }
  return eachIf(S, i => { i.nd.pfx[k] = Object.assign({}, o); });
}
function cfgDhcpSrv(S, a, n) {
  if (R(S).sw) return INV;
  if (n) return eachIf(S, i => { i.dhcp.srv = null; i.dhcp.rc = false; });
  if (!a[0]) return '% Incomplete command.';
  const d = R(S); for (const ifn of S.ifs) if (d.ifs[ifn].dhcp.relay.length) return '% Interface is in DHCP relay mode';
  return eachIf(S, i => { i.dhcp.srv = a[0]; i.dhcp.rc = a.slice(1).some(x => /^rapid/i.test(x)); });
}
function cfgRelay(S, a, n) {
  if (R(S).sw) return INV;
  if (n && !a.length) return eachIf(S, i => { i.dhcp.relay = []; });
  const v = p6(a[0] || ''); if (v == null) return a[0] ? INV : '% Incomplete command.';
  const ifn = a[1] ? normIf(a.slice(1).join('')) : null; if (a[1] && !ifn) return INV;
  if (isLL(v) && !ifn) return '% Interface required for link-local destination';
  const d = R(S); if (!n) for (const x of S.ifs) if (d.ifs[x].dhcp.srv) return '% Interface is in DHCP server mode';
  return eachIf(S, i => { i.dhcp.relay = i.dhcp.relay.filter(r => r.a !== f6(v)); if (!n) i.dhcp.relay.push({ a: f6(v), ifn }); });
}
const areaArg = s => { if (s == null) return null; if (/^\d+$/.test(s)) return String(+s); const n = v4n(s); return n == null ? null : String(n); };
function o3p(S) { return R(S).o3[S.ctx]; }
function cfgO3Proc(S, a, n, style) {
  const d = R(S); const pid = +a[0]; if (!(Number.isInteger(pid) && pid >= 1 && pid <= 65535)) return a[0] ? INV : '% Incomplete command.';
  if (n) { delete d.o3[pid]; for (const i of Object.values(d.ifs)) if (i.o3 && i.o3.pid === String(pid)) i.o3 = null; return ''; }
  if (!d.v6r) return '% IPv6 routing not enabled';
  const p = d.o3[pid];
  if (p && p.style !== style) return `% Process ${pid} is already configured with "${p.style === 'v3' ? 'router ospfv3' : 'ipv6 router ospf'}"`;
  d.o3[pid] ||= { rid: null, ridAct: null, pas: [], npas: [], pasDef: false, def: null, red: {}, style, af: false };
  S.ctx = String(pid); S.mode = style === 'v3' ? 'r3' : 'rtr'; return '';
}
function cfgRid(S, a, n) {
  const p = o3p(S); if (n) { p.rid = null; return ''; }
  if (v4n(a[0] || '') == null) return a[0] ? INV : '% Incomplete command.';
  p.rid = a[0];
  if (!p.ridAct) { p.ridAct = a[0]; return ''; }
  if (p.ridAct !== a[0]) return `% OSPFv3-${S.ctx}-IPv6: Reload or use "clear ${p.style === 'v3' ? 'ospfv3' : 'ipv6 ospf'} process" command, for this to take effect`;
  return '';
}
function cfgPassive(S, a, n) {
  const p = o3p(S);
  if (a[0] && 'default'.startsWith(a[0].toLowerCase()) && a[0].length > 2) { p.pasDef = !n; p.npas = []; p.pas = []; return ''; }
  const ifn = normIf(a.join('')); if (!ifn || !R(S).ifs[ifn]) return a.length ? INV : '% Incomplete command.';
  if (p.pasDef) { p.npas = p.npas.filter(x => x !== ifn); if (n) p.npas.push(ifn); }
  else { p.pas = p.pas.filter(x => x !== ifn); if (!n) p.pas.push(ifn); }
  return '';
}
function cfgDefOrig(S, a, n) {
  const p = o3p(S); if (n) { p.def = null; return ''; }
  const o = { always: false, metric: 1, type: 2 };
  for (let j = 0; j < a.length; j++) { const w = a[j].toLowerCase(); if ('always'.startsWith(w)) o.always = true; else if (w === 'metric') o.metric = +a[++j] || 1; else if (w === 'metric-type') o.type = +a[++j] || 2; else return INV; }
  p.def = o; return '';
}
function cfgRedist(S, a, n) { const p = o3p(S); const k = ['static', 'connected'].find(x => x.startsWith((a[0] || '-').toLowerCase())); if (!k) return a[0] ? '% (simulateur) seules les redistributions static et connected sont modélisées' : '% Incomplete command.'; p.red[k] = !n; return ''; }
function cfgIfOspf(S, a, n, style) {
  const d = R(S); if (d.sw) return INV;
  if (n) return eachIf(S, i => { i.o3 = null; });
  const pid = +a[0]; if (!(Number.isInteger(pid) && pid >= 1 && pid <= 65535)) return a.length ? INV : '% Incomplete command.';
  let k = 1; if (style === 'v3') { if (!a[1] || !'ipv6'.startsWith(a[1].toLowerCase())) return a[1] ? INV : '% Incomplete command.'; k = 2; }
  if (!a[k] || !'area'.startsWith(a[k].toLowerCase())) return a[k] ? INV : '% Incomplete command.';
  const area = areaArg(a[k + 1]); if (area == null) return a[k + 1] ? INV : '% Incomplete command.';
  if (!d.v6r) return '% IPv6 routing not enabled';
  const p = d.o3[pid]; if (p && p.style !== style) return `% Process ${pid} is already configured with "${p.style === 'v3' ? 'router ospfv3' : 'ipv6 router ospf'}"`;
  d.o3[pid] ||= { rid: null, ridAct: null, pas: [], npas: [], pasDef: false, def: null, red: {}, style, af: style === 'v3' };
  return eachIf(S, i => { i.o3 = { pid: String(pid), area }; });
}
function cfgIfCost(S, a, n) { if (n) return eachIf(S, i => { i.cost = null; }); const v = +a[0]; if (!(Number.isInteger(v) && v >= 1 && v <= 65535)) return INV; return eachIf(S, i => { i.cost = v; }); }
function cfgIfNet(S, a, n) { if (n) return eachIf(S, i => { i.p2p = false; }); const w = (a[0] || '').toLowerCase(); if ('point-to-point'.startsWith(w) && w.length > 1) return eachIf(S, i => { i.p2p = true; }); if ('broadcast'.startsWith(w) && w) return eachIf(S, i => { i.p2p = false; }); return w ? INV : '% Incomplete command.'; }
function cfgTf(S, a, n) {
  if (R(S).sw) return INV;
  const dir = (a[1] || '').toLowerCase();
  if (n) return eachIf(S, i => { if (!dir || dir === 'in') i.tf.in = null; if (!dir || dir === 'out') i.tf.out = null; });
  if (!a[0] || !dir) return '% Incomplete command.'; if (dir !== 'in' && dir !== 'out') return INV;
  return eachIf(S, i => { i.tf[dir] = a[0]; });
}
function cfgRoute(S, a, n) {
  const d = R(S);
  const q = a[0] === '::/0' ? { n: 0n, l: 0 } : pp(a[0] || ''); if (!q) return a[0] ? INV : '% Incomplete command.';
  const p = pfxStr(q.n, q.l); let j = 1, ifn = null, nh = null, ad = 1;
  if (a[j] && !/^[0-9a-f:]+$/i.test(a[j])) { let x = normIf(a[j]); if (!x && a[j + 1] && /^\d/.test(a[j + 1])) { x = normIf(a[j] + a[j + 1]); j++; } ifn = x; if (!ifn || (!d.ifs[ifn] && ifn !== 'Nu0')) return INV; j++; }
  if (a[j] && /:/.test(a[j])) { const v = p6(a[j]); if (v == null) return INV; nh = f6(v); j++; }
  if (a[j] && /^\d+$/.test(a[j])) { ad = +a[j]; if (ad < 1 || ad > 254) return INV; j++; }
  if (a[j]) return INV;
  if (n) { const before = d.st.length; d.st = d.st.filter(s => !(s.p === p && (!nh || s.nh === nh) && (!ifn || s.ifn === ifn))); return before === d.st.length ? '%No matching route to delete' : ''; }
  if (!ifn && !nh) return '% Incomplete command.';
  if (nh && isLL(p6(nh)) && !ifn) return '% Interface has to be specified for a link-local nexthop';
  if (!d.st.some(s => s.p === p && s.nh === nh && s.ifn === ifn)) d.st.push({ p, ifn, nh, ad });
  else d.st.find(s => s.p === p && s.nh === nh && s.ifn === ifn).ad = ad;
  return '';
}
function cfgPoolAddr(S, a, n) {
  const p = R(S).pools[S.ctx]; if (n) { p.addr = null; return ''; }
  const q = pp(a[0] || ''); if (!q) return a[0] ? INV : '% Incomplete command.';
  if (q.l > 64) return '% Invalid prefix length, must be <= 64';
  let valid = 2592000, pref = 604800;
  if (a[1]) { if (!/^lifetime$/i.test(a[1])) return INV; valid = lifeArg(a[2] || ''); pref = lifeArg(a[3] || ''); if (valid == null || pref == null) return '% Incomplete command.'; if (pref > valid) return '% Preferred lifetime must not exceed valid lifetime'; }
  p.addr = { p: pfxStr(q.n, q.l), valid, pref }; return '';
}
// --- listes d'accès IPv6
const PORTN = { www: 80, domain: 53, telnet: 23, smtp: 25, ftp: 21, 'ftp-data': 20, pop3: 110, ntp: 123, syslog: 514, snmp: 161, bgp: 179 };
const PORTS = { 80: 'www', 53: 'domain', 23: 'telnet', 25: 'smtp', 21: 'ftp', 20: 'ftp-data', 110: 'pop3', 123: 'ntp', 514: 'syslog', 161: 'snmp', 179: 'bgp' };
const ICMPT = ['beyond-scope', 'destination-unreachable', 'echo-reply', 'echo-request', 'header', 'hop-limit', 'mld-query', 'mld-reduction', 'mld-report', 'nd-na', 'nd-ns', 'next-header', 'no-admin', 'no-route', 'packet-too-big', 'parameter-option', 'parameter-problem', 'port-unreachable', 'reassembly-timeout', 'router-advertisement', 'router-solicitation', 'time-exceeded', 'unreachable'];
const nextSeq = acl => (acl.length ? Math.max(...acl.map(e => e.seq)) : 0) + 10;
function parseAddrSpec(a, j) {
  const w = (a[j] || '').toLowerCase();
  if (w === 'any') return { sp: { any: true }, j: j + 1 };
  if (w === 'host') { const v = p6(a[j + 1] || ''); if (v == null) return { err: j + 1 }; return { sp: { host: f6(v) }, j: j + 2 }; }
  const q = pp(a[j] || ''); if (!q) return { err: j };
  return { sp: { p: pfxStr(q.n, q.l) }, j: j + 1 };
}
function parseAce(a) {
  let j = 0, seq = null;
  if ((a[0] || '').toLowerCase() === 'sequence') { seq = +a[1]; if (!(seq >= 1)) return { err: 1 }; j = 2; }
  const act = (a[j] || '').toLowerCase(); if (act !== 'permit' && act !== 'deny') return { err: j, inc: !a[j] }; j++;
  const proto = (a[j] || '').toLowerCase(); if (!['ipv6', 'icmp', 'tcp', 'udp'].includes(proto)) return { err: j, inc: !a[j] }; j++;
  const s = parseAddrSpec(a, j); if (s.err != null) return { err: s.err, inc: !a[s.err] }; j = s.j;
  const dd = parseAddrSpec(a, j); if (dd.err != null) return { err: dd.err, inc: !a[dd.err] }; j = dd.j;
  const e = { seq, act, proto, s: s.sp, d: dd.sp, icmp: null, op: null, port: null, port2: null, log: false, hits: 0 };
  if (proto === 'icmp' && a[j] && ICMPT.includes(a[j].toLowerCase())) e.icmp = a[j++].toLowerCase();
  if ((proto === 'tcp' || proto === 'udp') && a[j] && /^(eq|neq|gt|lt|range)$/i.test(a[j])) {
    e.op = a[j++].toLowerCase(); const pv = x => x == null ? null : /^\d+$/.test(x) ? +x : PORTN[x.toLowerCase()];
    e.port = pv(a[j]); if (e.port == null) return { err: j, inc: !a[j] }; j++;
    if (e.op === 'range') { e.port2 = pv(a[j]); if (e.port2 == null) return { err: j, inc: !a[j] }; j++; }
  }
  if (a[j] && /^log(-input)?$/i.test(a[j])) { e.log = true; j++; }
  if (a[j]) return { err: j };
  return { e };
}
const spTxt = sp => sp.any ? 'any' : sp.host ? 'host ' + UP(sp.host) : UP(sp.p);
const aceTxt = e => e.rem ? 'remark ' + e.rem : `${e.act} ${e.proto} ${spTxt(e.s)} ${spTxt(e.d)}${e.icmp ? ' ' + e.icmp : ''}${e.op ? ' ' + e.op + ' ' + (PORTS[e.port] || e.port) + (e.op === 'range' ? ' ' + (PORTS[e.port2] || e.port2) : '') : ''}${e.log ? ' log' : ''}`;
function cfgAce(S, a, n) {
  const acl = R(S).acl[S.ctx];
  if (n && (a[0] || '').toLowerCase() === 'sequence' && a.length === 2) { const s = +a[1]; const k = acl.findIndex(x => x.seq === s); if (k < 0) return ''; acl.splice(k, 1); return ''; }
  const r = parseAce(a); if (r.err != null) return r.inc ? '% Incomplete command.' : { caret: r.err };
  const e = r.e;
  if (n) { const t = aceTxt(e); const k = acl.findIndex(x => !x.rem && aceTxt(x) === t); if (k >= 0) acl.splice(k, 1); return ''; }
  const t = aceTxt(e); if (acl.some(x => !x.rem && aceTxt(x) === t)) return '% Duplicate access-list entry';
  if (e.seq == null) e.seq = nextSeq(acl); else if (acl.some(x => x.seq === e.seq)) return '% Duplicate sequence number';
  acl.push(e); acl.sort((x, y) => x.seq - y.seq); return '';
}
function clearO3(S, q) {
  S.pending = ans => {
    if (!/^y(es)?$/i.test(ans)) return '';
    const d = R(S); for (const p of Object.values(d.o3)) if (p.rid) p.ridAct = p.rid;
    S.L.st.adj = S.L.st.adj.filter(k => !k.startsWith(d.name + '|') && k.split('|')[2] !== d.name);
    compute(S.L); return '';
  };
  return { ask: q };
}
// ---------------------------------------------------------------- moteur de commandes (résolution d'abréviations, ?, Tab)
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(list, toks) {
  const lt = toks.map(t => t.toLowerCase());
  const exact = w => w.filter((x, k) => x === lt[k]).length;
  let best = null;
  for (const c of list) { const w = c.w; let i = 0; for (; i < w.length && i < lt.length; i++) if (!w[i].startsWith(lt[i])) break; if (i === w.length && (!best || w.length > best.w.length || (w.length === best.w.length && exact(w) > exact(best.w)))) best = c; }
  if (best) {
    for (let i = 0; i < best.w.length; i++) {
      if (best.w[i] === lt[i]) continue;
      const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i]));
      if (alts.size > 1) return { err: 'amb' };
    }
    if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length };
    return { c: best, args: toks.slice(best.w.length) };
  }
  let maxI = 0, partial = false;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) return { err: 'inc' };
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) {
  const toks = tokenize(line); let idx = 0, from = 0;
  for (let i = 0; i < toks.length; i++) { const j = line.indexOf(toks[i], from); if (i === pos) { idx = j; break; } from = j + toks[i].length; idx = from + 1; }
  return ' '.repeat(iosPrompt(S).length + Math.max(0, idx)) + '^\n% Invalid input detected at \'^\' marker.\n';
}
function applyPipes(text, pipes) {
  let lines = text.split('\n');
  for (const p of pipes) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); let re;
    try { re = new RegExp(t.slice(1).join(' '), 'i'); } catch (e) { re = /$^/; }
    if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l));
    else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l));
    else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); }
    else if ('section'.startsWith(k)) { const out = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) out.push(l); } lines = out; }
    else if ('count'.startsWith(k)) lines = ['Number of lines which match regexp = ' + lines.length];
  }
  return lines.join('\n');
}
function iosPrompt(S) { return R(S).host + PMODE[S.mode]; }
function iosExec(S, line) {
  const L = S.L;
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); return { out: o || '' }; }
  const [cmd, ...pipes] = line.split('|');
  let toks = tokenize(cmd); if (!toks.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) {
    const save = S.mode; S.mode = 'priv'; const r = iosExec(S, toks.slice(1).join(' ') + (pipes.length ? '|' + pipes.join('|') : '')); if (S.mode === 'priv') S.mode = save; return r;
  }
  let neg = false;
  if (toks[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: '% Incomplete command.' }; }
  let res = resolveCmd(CMD[mode], toks);
  if (!res.c && !['exec', 'priv', 'conf'].includes(mode)) {
    const r2 = resolveCmd(CMD.conf, toks); if (r2.c) { S.mode = 'conf'; S.ifs = []; res = r2; }
  }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(CMD.priv, toks); if (r3.c) return { out: caret(S, cmd, 0).replace(/\n$/, '') }; }
  if (!res.c) {
    if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` };
    if (res.err === 'inc') return { out: '% Incomplete command.\n' };
    return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)).replace(/\n$/, '') };
  }
  let o = res.c.f(S, res.args, neg);
  let ask = null;
  if (o && typeof o === 'object' && !Array.isArray(o)) { if (o.caret != null) o = caret(S, cmd, o.caret + res.c.w.length - (res.c.w[0] === 'permit' || res.c.w[0] === 'deny' || res.c.w[0] === 'sequence' ? 1 : 0) + (neg ? 1 : 0)).replace(/\n$/, ''); else { ask = o.ask; o = ''; } }
  if (o === INV) o = caret(S, (neg ? 'no ' : '') + cmd, tokenize(cmd).length - 1 + (neg ? 1 : 0)).replace(/\n$/, '');
  if (Array.isArray(o)) o = o.join('\n');
  o = o || '';
  if (pipes.length && o) o = applyPipes(o, pipes);
  if (isCfg(mode) || /^(clear|copy|write)/.test(res.c.w[0])) { R(S).saved = R(S).saved && !isCfg(mode); if (!L.quiet || true) compute(L); }
  return { out: o, ask };
}
function iosWords(S, line) {
  const ends = /\s$/.test(line) || line === '';
  let toks = tokenize(line), list = CMD[S.mode];
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = CMD.priv; }
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase();
  const opts = new Map();
  for (const c of list) {
    const w = c.w, n = Math.min(prev.length, w.length);
    let ok = true; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; }
    if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest && prev.length === w.length) { (c.sub || []).forEach(([s, dsc]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, dsc); }); if (c.ph && !part) opts.set(c.ph, ''); }
    if (prev.length === w.length && !part && !c.ph) opts.set('<cr>', '');
  }
  return opts;
}
function iosHelp(S, line) {
  const o = iosWords(S, line); if (!o.size) return '% Unrecognized command';
  const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b));
  const w = Math.max(...ks.map(k => k.length)) + 2;
  return ks.map(k => '  ' + k.padEnd(w) + (o.get(k) || '')).join('\n');
}
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null;
  const toks = tokenize(line), last = toks[toks.length - 1];
  const o = [...iosWords(S, line).keys()].filter(k => !/^[<A-Z]/.test(k) || /^(High|Medium|Low)$/.test(k));
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' ';
  const iff = normIf(last); if (iff && /\d/.test(last) && longIf(iff) !== last && R(S).ifs[iff]) return line.slice(0, line.length - last.length) + longIf(iff) + ' ';
  return null;
}

// ================================================================ sorties « show »
const U6 = n => UP(f6(n));
const ifStat = (S, ifn) => { const d = R(S), i = d.ifs[ifn], A = S.L.c.A[d.name + '|' + ifn]; if (i.shut) return ['administratively down', 'down']; return A.up ? ['up', 'up'] : ['down', 'down']; };
const ordIfs = d => Object.keys(d.ifs).sort(ifSort);
function showVersion(S) {
  const d = R(S);
  return [`Cisco IOS XE Software, Version 17.12.04`, `Cisco IOS Software [Dublin], ${d.sw ? 'Catalyst L3 Switch' : 'c8000be'} Software (${d.sw ? 'CAT9K_LITE_IOSXE' : 'X86_64_LINUX_IOSD-UNIVERSALK9-M'}), Version 17.12.4, RELEASE SOFTWARE (fc3)`,
    'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', '', `ROM: ${d.sw ? 'IOS-XE ROMMON' : '17.3(8r)'}`, '',
    `${d.host} uptime is 41 weeks, 2 days, 7 hours, 12 minutes`, 'System returned to ROM by Reload Command', 'System image file is "bootflash:packages.conf"', '',
    `cisco ${d.model} (${d.sw ? 'ARM' : '1RU'}) processor with 3758592K/6147K bytes of memory.`, `${Object.keys(d.ifs).filter(n => n.startsWith('Gi')).length} Gigabit Ethernet interfaces`, '', 'Configuration register is 0x2102'].join('\n');
}
function runIf(d, ifn) {
  const i = d.ifs[ifn], o = [`interface ${longIf(ifn)}`];
  if (i.desc) o.push(' description ' + i.desc);
  if (d.sw) { o.push(` switchport access vlan ${i.sw.vlan}`, ' switchport mode access'); if (i.sw.rag) o.push(' ipv6 nd raguard attach-policy ' + i.sw.rag); if (i.sw.dhg) o.push(' ipv6 dhcp guard attach-policy ' + i.sw.dhg); if (i.shut) o.push(' shutdown'); return o; }
  o.push(i.v4 ? ' ip address ' + i.v4 : ' no ip address'); if (i.shut) o.push(' shutdown'); if (!ifn.startsWith('Lo')) o.push(' negotiation auto');
  if (i.n64) o.push(' nat64 enable');
  if (i.ll) o.push(` ipv6 address ${UP(i.ll)} link-local`);
  for (const a of i.addrs) o.push(` ipv6 address ${UP(a.a)}${a.eui ? ' eui-64' : ''}${a.any ? ' anycast' : ''}`);
  if (i.v6en) o.push(' ipv6 enable');
  if (i.mtu !== 1500) o.push(' ipv6 mtu ' + i.mtu);
  for (const [k, p] of Object.entries(i.nd.pfx)) o.push(` ipv6 nd prefix ${UP(k)}${p.valid != null ? ' ' + p.valid + ' ' + p.pref : ''}${p.noAdv ? ' no-advertise' : ''}${p.noOnlink ? ' no-onlink' : ''}${p.noAuto ? ' no-autoconfig' : ''}`);
  if (i.nd.M) o.push(' ipv6 nd managed-config-flag'); if (i.nd.O) o.push(' ipv6 nd other-config-flag');
  if (i.nd.pref !== 'Medium') o.push(' ipv6 nd router-preference ' + i.nd.pref);
  if (i.nd.life !== 1800) o.push(' ipv6 nd ra lifetime ' + i.nd.life); if (i.nd.int !== 200) o.push(' ipv6 nd ra interval ' + i.nd.int);
  if (i.nd.sup) o.push(' ipv6 nd ra suppress' + (i.nd.sup === 'all' ? ' all' : ''));
  if (i.dhcp.srv) o.push(` ipv6 dhcp server ${i.dhcp.srv}${i.dhcp.rc ? ' rapid-commit' : ''}`);
  for (const r of i.dhcp.relay) o.push(` ipv6 dhcp relay destination ${UP(r.a)}${r.ifn ? ' ' + longIf(r.ifn) : ''}`);
  if (i.tf.in) o.push(` ipv6 traffic-filter ${i.tf.in} in`); if (i.tf.out) o.push(` ipv6 traffic-filter ${i.tf.out} out`);
  if (i.p2p && !ifn.startsWith('Lo')) o.push(d.o3[i.o3 && i.o3.pid] && d.o3[i.o3.pid].style === 'legacy' ? ' ipv6 ospf network point-to-point' : ' ospfv3 network point-to-point');
  if (i.cost) o.push((i.o3 && d.o3[i.o3.pid] && d.o3[i.o3.pid].style === 'legacy' ? ' ipv6 ospf cost ' : ' ospfv3 cost ') + i.cost);
  if (i.o3) { const p = d.o3[i.o3.pid]; o.push(p && p.style === 'legacy' ? ` ipv6 ospf ${i.o3.pid} area ${i.o3.area}` : ` ospfv3 ${i.o3.pid} ipv6 area ${i.o3.area}`); }
  return o;
}
function showRun(S, a) {
  const d = R(S), L = S.L;
  if (a[0] && /^int/i.test(a[0])) { const ifn = normIf(a.slice(1).join('')); if (!ifn || !d.ifs[ifn]) return INV; const b = runIf(d, ifn); return ['Building configuration...', '', `Current configuration : ${b.join('\n').length + 1} bytes`, '!', ...b, 'end'].join('\n'); }
  const o = ['!', `! Last configuration change at ${two(clk(L).getUTCHours())}:${two(clk(L).getUTCMinutes())}:${two(clk(L).getUTCSeconds())} UTC Wed Dec 16 2026 by quentin`, '!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + d.host, '!', 'boot-start-marker', 'boot-end-marker', '!', 'aaa new-model', '!'];
  if (d.v6r) o.push('ipv6 unicast-routing');
  for (const [n, p] of Object.entries(d.pools)) { o.push('ipv6 dhcp pool ' + n); if (p.addr) o.push(` address prefix ${UP(p.addr.p)}${p.addr.valid !== 2592000 || p.addr.pref !== 604800 ? ` lifetime ${p.addr.valid} ${p.addr.pref}` : ''}`); for (const x of p.dns) o.push(' dns-server ' + UP(x)); if (p.dom) o.push(' domain-name ' + p.dom); }
  for (const [n, p] of Object.entries(d.rag)) o.push('ipv6 nd raguard policy ' + n, ' device-role ' + p.role, '!');
  for (const [n, p] of Object.entries(d.dhg)) o.push('ipv6 dhcp guard policy ' + n, ' device-role ' + p.role, '!');
  o.push('!');
  for (const ifn of ordIfs(d)) o.push(...runIf(d, ifn), '!');
  for (const [pid, p] of Object.entries(d.o3)) {
    if (p.style === 'v3') {
      o.push('router ospfv3 ' + pid); if (p.rid) o.push(' router-id ' + p.rid); o.push(' !', ' address-family ipv6 unicast');
      if (p.pasDef) o.push('  passive-interface default'); for (const x of p.npas) o.push('  no passive-interface ' + longIf(x)); for (const x of p.pas) o.push('  passive-interface ' + longIf(x));
      if (p.def) o.push('  default-information originate' + (p.def.always ? ' always' : '') + (p.def.metric !== 1 ? ' metric ' + p.def.metric : ''));
      for (const [k, v] of Object.entries(p.red)) if (v) o.push('  redistribute ' + k);
      o.push(' exit-address-family', '!');
    } else {
      o.push('ipv6 router ospf ' + pid); if (p.rid) o.push(' router-id ' + p.rid);
      if (p.pasDef) o.push(' passive-interface default'); for (const x of p.npas) o.push(' no passive-interface ' + longIf(x)); for (const x of p.pas) o.push(' passive-interface ' + longIf(x));
      if (p.def) o.push(' default-information originate' + (p.def.always ? ' always' : '')); for (const [k, v] of Object.entries(p.red)) if (v) o.push(' redistribute ' + k);
      o.push('!');
    }
  }
  for (const s of d.st) o.push(`ipv6 route ${UP(s.p)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh ? ' ' + UP(s.nh) : ''}${s.ad !== 1 ? ' ' + s.ad : ''}`);
  if (d.st.length) o.push('!');
  for (const [n, acl] of Object.entries(d.acl)) { o.push('ipv6 access-list ' + n); acl.forEach((e, k) => o.push(' ' + (e.seq !== (k + 1) * 10 ? 'sequence ' + e.seq + ' ' : '') + aceTxt(e))); o.push('!'); }
  if (d.n64.pfx) o.push('nat64 prefix stateful ' + UP(d.n64.pfx)); for (const [n, p] of Object.entries(d.n64.pools)) o.push(`nat64 v4 pool ${n} ${p.a} ${p.b}`); for (const l of d.n64.lists) o.push(`nat64 v6v4 list ${l.acl} pool ${l.pool}${l.overload ? ' overload' : ''}`);
  o.push('!', 'line con 0', ' stopbits 1', 'line vty 0 4', ' transport input ssh', '!', 'end');
  const body = o.join('\n');
  return `Building configuration...\n\nCurrent configuration : ${body.length} bytes\n${body}`;
}
function showV6Brief(S) {
  const d = R(S), o = [];
  for (const ifn of ordIfs(d)) {
    const [l1, l2] = ifStat(S, ifn), A = S.L.c.A[d.name + '|' + ifn];
    o.push(longIf(ifn).padEnd(23) + `[${l1}/${l2}]`);
    if (!A.on) o.push('    unassigned'); else { o.push('    ' + U6(A.ll)); for (const g of A.gl) o.push('    ' + U6(g.n) + (g.dup ? ' [DUP]' : '')); }
  }
  return o.join('\n');
}
function groups(S, ifn) {
  const d = R(S), i = d.ifs[ifn], A = S.L.c.A[d.name + '|' + ifn], g = ['FF02::1'];
  if (d.v6r && !ifn.startsWith('Lo')) g.push('FF02::2');
  if (i.dhcp.srv || i.dhcp.relay.length) g.push('FF02::1:2');
  const x = (S.L.c.o3if || []).find(z => z.d === d.name && z.ifn === ifn); if (x && !x.pas) { g.push('FF02::5'); const dr = S.L.c.dr[i.seg]; if (dr && (dr.dr === d.name + '|' + ifn || dr.bdr === d.name + '|' + ifn)) g.push('FF02::6'); }
  const sn = new Set([U6(solNode(A.ll))]); for (const a of A.gl) sn.add(U6(solNode(a.n)));
  return g.concat([...sn]);
}
function showV6If(S, a) {
  const d = R(S), L = S.L;
  const list = a.length ? [normIf(a.join(''))] : ordIfs(d).filter(n => L.c.A[d.name + '|' + n].on);
  if (a.length && (!list[0] || !d.ifs[list[0]])) return INV;
  const out = [];
  for (const ifn of list) {
    const i = d.ifs[ifn], A = L.c.A[d.name + '|' + ifn], [l1, l2] = ifStat(S, ifn);
    out.push(`${longIf(ifn)} is ${l1}, line protocol is ${l2}`);
    if (!A.on) { out.push('  IPv6 is disabled'); continue; }
    out.push(`  IPv6 is ${A.up ? 'enabled' : 'tentative'}, link-local address is ${U6(A.ll)} ${A.up ? '' : '[TEN]'}`, '  No Virtual link-local address(es):');
    if (A.gl.length) { out.push('  Global unicast address(es):'); for (const g of A.gl) out.push(`    ${U6(g.n)}, subnet is ${UP(pfxStr(g.n, g.l))} ${g.eui ? '[EUI]' : ''}${g.any ? '[ANY]' : ''}${g.dup ? '[DUP]' : ''}`); }
    out.push('  Joined group address(es):', ...groups(S, ifn).map(x => '    ' + x));
    out.push(`  MTU is ${i.mtu} bytes`, '  ICMP error messages limited to one every 100 milliseconds', '  ICMP redirects are enabled', '  ICMP unreachables are sent');
    if (i.tf.in) out.push('  Inbound access list ' + i.tf.in); if (i.tf.out) out.push('  Outgoing access list ' + i.tf.out);
    if (i.n64) out.push('  Input features: NAT64');
    out.push('  ND DAD is enabled, number of DAD attempts: 1', '  ND reachable time is 30000 milliseconds (using 30000)', '  ND advertised reachable time is 0 (unspecified)', '  ND advertised retransmit interval is 0 (unspecified)');
    if (!d.v6r || ifn.startsWith('Lo')) continue;
    if (i.nd.sup === 'all') out.push('  ND RAs are suppressed (all)');
    else { if (i.nd.sup) out.push('  ND RAs are suppressed (periodic)'); else out.push(`  ND router advertisements are sent every ${i.nd.int} seconds`); out.push(`  ND router advertisements live for ${i.nd.life} seconds`, `  ND advertised default router preference is ${i.nd.pref}`); }
    out.push(i.nd.M ? '  Hosts use DHCP to obtain routable addresses.' : '  Hosts use stateless autoconfig for addresses.');
    if (i.nd.O || i.nd.M) out.push('  Hosts use DHCP to obtain other configuration.');
    if (i.dhcp.srv) out.push('  DHCPv6 server pool: ' + i.dhcp.srv); if (i.dhcp.relay.length) out.push('  DHCPv6 relay: ' + i.dhcp.relay.map(r => UP(r.a)).join(', '));
  }
  return out.join('\n');
}
const CODES6 = `Codes: C - Connected, L - Local, S - Static, U - Per-user Static route
       B - BGP, R - RIP, H - NHRP, HG - NHRP registered
       Hg - NHRP registration summary, HE - NHRP External, I1 - ISIS L1
       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP
       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination
       NDr - Redirect, RL - RPL, O - OSPF Intra, OI - OSPF Inter
       OE1 - OSPF ext 1, OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1
       ON2 - OSPF NSSA ext 2, la - LISP alt, lr - LISP site-registrations
       ld - LISP dyn-eid, lA - LISP away, le - LISP extranet-policy
       lp - LISP publications, ls - LISP destinations-summary, a - Application
       m - OMP`;
function routeTxt(e) {
  const o = [`${e.code.padEnd(4)}${UP(pfxStr(e.n, e.l))} [${e.ad}/${e.m}]${e.code === 'OE2' ? ', tag ' + e.m : ''}`];
  for (const h of e.nh) {
    if (h.ifn === 'Nu0') o.push('     via Null0, receive');
    else if (e.recv) o.push(`     via ${longIf(h.ifn)}, receive`);
    else if (e.code === 'C') o.push(`     via ${longIf(h.ifn)}, directly connected`);
    else if (e.code === 'S' && h.rec) o.push(`     via ${UP(h.rec)}`);
    else if (e.code === 'S' && h.via != null && !isLL(h.via) && !e.cfgIf) o.push(`     via ${U6(h.via)}`);
    else if (h.via == null) o.push(`     via ${longIf(h.ifn)}, directly connected`);
    else o.push(`     via ${U6(h.via)}, ${longIf(h.ifn)}`);
  }
  return o.join('\n');
}
function showV6Route(S, a) {
  const L = S.L, rib = (L.c.rib[S.rn] || []).slice().sort((x, y) => x.n < y.n ? -1 : x.n > y.n ? 1 : x.l - y.l);
  const f = (a[0] || '').toLowerCase();
  if (f && p6(a[0].replace(/\/\d+$/, '')) != null) {
    const n = p6(a[0].replace(/\/\d+$/, '')); const e = lookupRib(rib, n); if (!e) return '% Route not found';
    const known = { C: '"connected"', L: '"connected"', LC: '"connected"', S: '"static"', O: '"ospf ' + (Object.keys(R(S).o3)[0] || 1) + '"', OI: '"ospf ' + (Object.keys(R(S).o3)[0] || 1) + '"', OE2: '"ospf ' + (Object.keys(R(S).o3)[0] || 1) + '"' }[e.code];
    const typ = { O: ', type intra area', OI: ', type inter area', OE2: ', type extern 2' }[e.code] || '';
    return [`Routing entry for ${UP(pfxStr(e.n, e.l))}`, `  Known via ${known}, distance ${e.ad}, metric ${e.m}${typ}`, `  Route count is ${e.nh.length}/${e.nh.length}, share count 0`, '  Routing paths:', ...e.nh.map(h => `    ${h.via != null ? U6(h.via) + ', ' : ''}${longIf(h.ifn)}\n      Last updated ${dur(30 + (L.t | 0))} ago`)].join('\n');
  }
  const flt = { ospf: e => /^O/.test(e.code), static: e => e.code === 'S', connected: e => e.code === 'C', local: e => e.code === 'L' || e.code === 'LC' }[f];
  if (f && !flt) return INV;
  const list = flt ? rib.filter(flt) : rib;
  return [`IPv6 Routing Table - default - ${rib.length} entries`, CODES6, ...list.map(routeTxt)].join('\n');
}
function showV6Nbr(S) {
  const L = S.L, d = R(S), o = ['IPv6 Address                              Age Link-layer Addr State Interface'];
  for (const ifn of ordIfs(d)) {
    const i = d.ifs[ifn]; if (!L.c.A[d.name + '|' + ifn].up || !L.c.A[d.name + '|' + ifn].on || ifn.startsWith('Lo')) continue;
    const blocked = ndBlocked(L, d, ifn);
    for (const m of L.c.seg[i.seg] || []) {
      if (m.d === d.name) continue; const x = L.D[m.d];
      const list = x.kind === 'ios' ? (() => { const B = L.c.A[m.d + '|' + m.ifn]; return [B.ll, ...B.gl.filter(g => !g.dup).map(g => g.n)]; })() : (L.c.H[m.d] ? L.c.H[m.d].addrs.filter(z => z.src !== 'temp').map(z => z.n) : []);
      const mac = x.ifs[m.ifn].mac;
      for (const n of list) o.push(U6(n).padEnd(40) + (blocked ? '  0 -               INCMP ' : '  0 ' + macCisco(mac).padEnd(15) + ' ' + (x.kind === 'ios' ? 'REACH' : 'STALE') + ' ') + ifn);
    }
  }
  return o.join('\n');
}
function showV6Routers(S) {
  const L = S.L, d = R(S), o = [];
  for (const ifn of ordIfs(d)) {
    const i = d.ifs[ifn]; if (!i.seg || !L.c.A[d.name + '|' + ifn].up) continue;
    for (const ra of L.c.ra[i.seg] || []) {
      if (ra.from === d.name) continue;
      o.push(`Router ${UP(ra.ll)} on ${longIf(ifn)}, last update 0 min`, `  Hops 64, Lifetime ${ra.life} sec, AddrFlag=${+ra.M}, OtherFlag=${+ra.O}, MTU=${ra.mtu || 1500}`, `  HomeAgentFlag=0, Preference=${ra.pref[0].toUpperCase() + ra.pref.slice(1)}`, '  Reachable time 0 (unspecified), Retransmit time 0 (unspecified)');
      for (const p of ra.pfx) o.push(`  Prefix ${UP(p.n)}/${p.l}${p.L ? ' onlink' : ''}${p.A ? ' autoconfig' : ''}`, `    Valid lifetime ${p.valid}, preferred lifetime ${p.pref}`);
    }
  }
  return o.length ? o.join('\n') : '';
}
function o3hdr(S, style) {
  const d = R(S), pid = Object.keys(d.o3).find(k => d.o3[k].style === style);
  if (!pid) return { err: style === 'v3' ? '' : '' };
  const p = d.o3[pid];
  if (!p.ridAct) return { err: `%OSPFv3: Router process ${pid} is not running, please configure a router-id` };
  return { pid, p, h: style === 'v3' ? `\n          OSPFv3 ${pid} address-family ipv6 (router-id ${p.ridAct})\n` : `\n            OSPFv3 Router with ID (${p.ridAct}) (Process ID ${pid})\n` };
}
const ifIndex = (d, ifn) => ordIfs(d).indexOf(ifn) + (ifn.startsWith('Lo') ? 12 : 1);
function showO3Nbr(S, style) {
  const H = o3hdr(S, style); if (!H.pid) return H.err;
  const L = S.L, d = R(S), o = [H.h, 'Neighbor ID     Pri   State           Dead Time   Interface ID    Interface'];
  for (const j of L.c.adj.filter(j => j.a.d === d.name && j.a.pid === H.pid)) {
    const dr = L.c.dr[j.a.seg]; const k = j.b.d + '|' + j.b.ifn;
    const role = j.a.p2p ? '  -' : dr && dr.dr === k ? 'DR' : dr && dr.bdr === k ? 'BDR' : 'DROTHER';
    o.push(j.b.rid.padEnd(16) + '1'.padStart(3) + '   ' + ('FULL/' + role).padEnd(16) + dur(30 + 9 - ((L.t | 0) % 10)).padEnd(12) + String(ifIndex(L.D[j.b.d], j.b.ifn)).padEnd(16) + longIf(j.a.ifn));
  }
  return o.join('\n');
}
function showO3If(S, a, style) {
  const H = o3hdr(S, style); if (!H.pid) return H.err;
  const L = S.L, d = R(S), mine = (L.c.o3if || []).filter(x => x.d === d.name);
  const brief = a[0] && 'brief'.startsWith(a[0].toLowerCase());
  const st = x => x.lo ? 'LOOP' : x.p2p ? 'P2P' : (L.c.dr[x.seg] && L.c.dr[x.seg].dr === x.d + '|' + x.ifn) || x.pas || !L.c.adj.some(j => j.a === x) ? 'DR' : L.c.dr[x.seg] && L.c.dr[x.seg].bdr === x.d + '|' + x.ifn ? 'BDR' : 'DROTH';
  const nb = x => L.c.adj.filter(j => j.a === x).length;
  if (brief) return [style === 'v3' ? 'Interface    PID   Area            AF         Cost  State Nbrs F/C' : 'Interface    PID   Area            Intf ID    Cost  State Nbrs F/C', ...mine.map(x => x.ifn.padEnd(13) + x.pid.padEnd(6) + x.area.padEnd(16) + (style === 'v3' ? 'ipv6' : String(ifIndex(d, x.ifn))).padEnd(11) + String(x.cost).padEnd(6) + st(x).padEnd(6) + `${nb(x)}/${nb(x)}`)].join('\n');
  const o = [];
  for (const x of mine) {
    o.push(`${longIf(x.ifn)} is up, line protocol is up`, `  Link Local Address ${U6(x.ll)}, Interface ID ${ifIndex(d, x.ifn)}`, `  Area ${x.area}, Process ID ${x.pid}, Instance ID 0, Router ID ${x.rid}`, `  Network Type ${x.lo ? 'LOOPBACK' : x.p2p ? 'POINT_TO_POINT' : 'BROADCAST'}, Cost: ${x.cost}`);
    if (x.lo) { o.push('  Loopback interface is treated as a stub Host'); continue; }
    o.push(`  Transmit Delay is 1 sec, State ${st(x)}, Priority 1`);
    if (x.pas) o.push('  No Hellos (Passive interface)'); else o.push('  Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5', `    Hello due in 00:00:0${(L.t | 0) % 9}`, `  Neighbor Count is ${nb(x)}, Adjacent neighbor count is ${nb(x)}`);
  }
  return o.join('\n');
}
function showO3(S, style) {
  const H = o3hdr(S, style); if (!H.pid) return H.err;
  const L = S.L, d = R(S), p = H.p, mine = (L.c.o3if || []).filter(x => x.d === d.name);
  const areas = [...new Set(mine.map(x => x.area))];
  const o = [style === 'v3' ? ` OSPFv3 ${H.pid} address-family ipv6` : ` Routing Process "ospfv3 ${H.pid}" with ID ${p.ridAct}`, ` Router ID ${p.ridAct}`, ' Supports NSSA (compatible with RFC 3101)', ' Supports Database Exchange Summary List Optimization (RFC 5243)', ' Event-log enabled, Maximum number of events: 1000, Mode: cyclic'];
  if (p.def || Object.values(p.red).some(Boolean)) o.push(' It is an autonomous system boundary router');
  if (Object.values(p.red).some(Boolean)) o.push(' Redistributing External Routes from,', ...Object.entries(p.red).filter(([, v]) => v).map(([k]) => '    ' + k));
  o.push(' Router is not originating router-LSAs with maximum metric', ' Initial SPF schedule delay 50 msecs', ' Minimum hold time between two consecutive SPFs 200 msecs', ' Maximum wait time between two consecutive SPFs 5000 msecs', ' Minimum LSA interval 5 secs', ' Minimum LSA arrival 1000 msecs', ' LSA group pacing timer 240 secs', ' Interface flood pacing timer 33 msecs', ' Retransmission pacing timer 66 msecs', ' Retransmission limit dc 24 non-dc 24', ` Number of areas in this router is ${areas.length}. ${areas.length} normal 0 stub 0 nssa`, ' Graceful restart helper support enabled', ' Reference bandwidth unit is 100 mbps', ' RFC1583 compatibility enabled');
  for (const a of areas) o.push(`    Area ${a === '0' ? 'BACKBONE(0)' : a}`, `        Number of interfaces in this area is ${mine.filter(x => x.area === a).length}`, `        SPF algorithm executed ${3 + (L.seq % 5)} times`, '        Number of LSA 6. Checksum Sum 0x03A1C2', '        Number of DCbitless LSA 0', '        Number of indication LSA 0', '        Number of DoNotAge LSA 0', '        Flood list length 0');
  return o.join('\n');
}
function showV6Proto(S) {
  const L = S.L, d = R(S), o = ['IPv6 Routing Protocol is "connected"', 'IPv6 Routing Protocol is "application"', 'IPv6 Routing Protocol is "ND"'];
  for (const [pid, p] of Object.entries(d.o3)) {
    const mine = (L.c.o3if || []).filter(x => x.d === d.name && x.pid === pid); const areas = [...new Set(mine.map(x => x.area))];
    o.push(`IPv6 Routing Protocol is "ospf ${pid}"`, `  Router ID ${p.ridAct || '0.0.0.0'}`);
    if (p.def) o.push('  Autonomous system boundary router');
    o.push(`  Number of areas: ${areas.length} normal, 0 stub, 0 nssa`);
    for (const a of areas) o.push(`  Interfaces (Area ${a}):`, ...mine.filter(x => x.area === a).map(x => '    ' + longIf(x.ifn) + (x.pas ? ' (passive)' : '')));
    o.push('  Redistribution:', Object.entries(p.red).some(([, v]) => v) ? Object.entries(p.red).filter(([, v]) => v).map(([k]) => '    Redistributing protocol ' + k).join('\n') : '    None');
  }
  o.push('IPv6 Routing Protocol is "static"');
  return o.join('\n');
}
function showDhcpPool(S) {
  const L = S.L, d = R(S), o = [];
  for (const [n, p] of Object.entries(d.pools)) {
    const ls = L.c.lease.filter(x => x.srv === d.name && x.pool === n);
    o.push('DHCPv6 pool: ' + n);
    if (p.addr) o.push(`  Address allocation prefix: ${UP(p.addr.p)} valid ${p.addr.valid} preferred ${p.addr.pref} (${ls.filter(x => x.addr).length} in use, 0 conflicts)`);
    for (const x of p.dns) o.push('  DNS server: ' + UP(x)); if (p.dom) o.push('  Domain name: ' + p.dom);
    o.push('  Active clients: ' + ls.length);
  }
  return o.join('\n');
}
function showDhcpBind(S) {
  const L = S.L, d = R(S), o = [];
  for (const x of L.c.lease.filter(z => z.srv === d.name && z.addr)) o.push(`Client: ${UP(x.cll)}`, `  DUID: ${x.duid.replace(/:/g, '').toUpperCase()}`, '  Username : unassigned', '  VRF : default', `  Interface : ${longIf(x.ifn)}`, `  IA NA: IA ID 0x${x.iaid.toString(16).toUpperCase().padStart(8, '0')}, T1 ${x.pref / 2 | 0}, T2 ${x.pref * 0.8 | 0}`, `    Address: ${UP(x.addr)}`, `            preferred lifetime ${x.pref}, valid lifetime ${x.valid}`, `            expires at Dec 18 2026 09:30 AM (${x.valid - 12} seconds)`);
  return o.join('\n');
}
function showDhcpIf(S, a) {
  const d = R(S), o = [];
  for (const ifn of ordIfs(d)) {
    const i = d.ifs[ifn];
    if (i.dhcp.srv) o.push(`${longIf(ifn)} is in server mode`, `  Using pool: ${i.dhcp.srv}`, '  Preference value: 0', '  Hint from client: ignored', `  Rapid-Commit: ${i.dhcp.rc ? 'enabled' : 'disabled'}`);
    else if (i.dhcp.relay.length) o.push(`${longIf(ifn)} is in relay mode`, '  Relay destinations:', ...i.dhcp.relay.map(r => `    ${UP(r.a)}${r.ifn ? ' via ' + longIf(r.ifn) : ''}`));
  }
  return o.join('\n');
}
function showAcl(S, a) {
  const d = R(S), o = [];
  for (const [n, acl] of Object.entries(d.acl)) {
    if (a[0] && a[0] !== n) continue;
    o.push('IPv6 access list ' + n);
    for (const e of acl) o.push('    ' + aceTxt(e) + (e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : '') + ' sequence ' + e.seq);
  }
  return o.join('\n');
}
function showRag(S, a) {
  const d = R(S); if (!d.sw) return INV; const o = [];
  for (const [n, p] of Object.entries(d.rag)) {
    if (a[0] && a[0] !== n) continue;
    o.push(`Policy ${n} configuration: `, `  device-role ${p.role}`, `Policy ${n} is applied on the following targets: `, 'Target               Type  Policy               Feature        Target range');
    for (const ifn of ordIfs(d)) if (d.ifs[ifn].sw.rag === n) o.push(ifn.padEnd(21) + 'PORT  ' + n.padEnd(21) + 'RA guard       vlan all');
  }
  return o.length ? o.join('\n') : (a[0] ? `Policy ${a[0]} not found` : '');
}
function showDhg(S, a) {
  const d = R(S); if (!d.sw) return INV; const o = [];
  for (const [n, p] of Object.entries(d.dhg)) { if (a[0] && a[0] !== n) continue; o.push(`Dhcp guard policy: ${n}`, `        Device Role: dhcp ${p.role}`, `        Target: ${ordIfs(d).filter(x => d.ifs[x].sw.dhg === n).join(' ')}`, ''); }
  return o.join('\n');
}
function showIfStatus(S) {
  const L = S.L, d = R(S); if (!d.sw) return INV;
  const att = {}; for (const [k, p] of Object.entries(SWPORT)) { const [dn, ifn] = k.split('|'); if (L.D[dn]) att[p] = { dn, up: L.D[dn].kind === 'ios' ? !L.D[dn].ifs[ifn].shut : L.D[dn].ifs[ifn].up }; }
  const o = ['Port         Name               Status       Vlan       Duplex  Speed Type '];
  for (const ifn of ordIfs(d)) { const i = d.ifs[ifn]; const a = att[ifn]; const st = i.shut ? 'disabled' : a && a.up ? 'connected' : 'notconnect'; o.push(ifn.padEnd(13) + (i.desc || (a ? a.dn : '')).slice(0, 18).padEnd(19) + st.padEnd(13) + String(i.sw.vlan).padEnd(11) + (st === 'connected' ? 'a-full a-1000' : '  auto   auto').padEnd(14) + (ifn.startsWith('Gi1/1') ? 'unknown' : '10/100/1000BaseTX')); }
  return o.join('\n');
}
function showIfs(S, a) {
  const d = R(S), list = a.length ? [normIf(a.join(''))] : ordIfs(d); if (a.length && (!list[0] || !d.ifs[list[0]])) return INV;
  const o = [];
  for (const ifn of list) { const [l1, l2] = ifStat(S, ifn), i = d.ifs[ifn]; o.push(`${longIf(ifn)} is ${l1}, line protocol is ${l2}`, `  Hardware is ${ifn.startsWith('Lo') ? 'Loopback' : ifn.startsWith('Gi1') ? 'Gigabit Ethernet' : 'C8000BE-1GE'}, address is ${macCisco(i.mac)} (bia ${macCisco(i.mac)})`); if (i.desc) o.push('  Description: ' + i.desc); if (i.v4) o.push('  Internet address is ' + i.v4.split(' ')[0] + '/' + (v4n(i.v4.split(' ')[1]).toString(2).match(/1/g) || []).length); o.push(`  MTU 1500 bytes, BW ${ifn.startsWith('Lo') ? 8000000 : 1000000} Kbit/sec, DLY 10 usec,`, '     reliability 255/255, txload 1/255, rxload 1/255'); }
  return o.join('\n');
}
function showN64Tr(S) {
  const d = R(S); const o = ['Proto  Original IPv4         Translated IPv4', '       Translated IPv6       Original IPv6 ', '----------------------------------------------------------------------------', ''];
  for (const t of d.n64.tr) o.push(`${t.proto.padEnd(7)}${(t.v4 + ':' + t.port).padEnd(22)}[${t.v6dst}]:${t.port}`, `       ${(t.out + ':' + t.oport).padEnd(22)}[${t.v6src}]:${t.port}`, '');
  return o.join('\n');
}
function showN64St(S) {
  const d = R(S), N = S.L.c.n64[d.name]; if (!N) return 'NAT64 Statistics\n\nTotal active translations: 0 (0 static, 0 dynamic; 0 extended)\nSessions found: 0\nSessions created: 0\nExpired translations: 0';
  const n = d.n64.tr.length;
  return ['NAT64 Statistics', '', `Total active translations: ${n} (0 static, ${n} dynamic; ${n} extended)`, `Sessions found: ${n * 3}`, `Sessions created: ${n}`, 'Expired translations: 0', 'Global Stats:', '   Packets translated (IPv4 -> IPv6)', `      Stateful: ${n * 4}`, '   Packets translated (IPv6 -> IPv4)', `      Stateful: ${n * 4}`, '', 'Interface Statistics',
    ...Object.keys(d.ifs).filter(k => d.ifs[k].n64).sort(ifSort).map(k => `   ${longIf(k)} (IPv4 ${d.ifs[k].v4 ? 'configured' : 'not configured'}, IPv6 ${S.L.c.A[d.name + '|' + k].on ? 'configured' : 'not configured'}):`),
    '', 'Dynamic Mapping Statistics', '   v6v4', ...d.n64.lists.map(l => `      access-list ${l.acl} pool ${l.pool} refcount ${n}`), '         pool ' + Object.keys(d.n64.pools).join(', ') + ':', ...Object.values(d.n64.pools).map(p => `            start ${p.a} end ${p.b}`), `            total addresses ${Object.values(d.n64.pools).reduce((s, p) => s + v4n(p.b) - v4n(p.a) + 1, 0)}, allocated ${n ? 1 : 0} (${n ? 100 : 0}%)`, `            address exhaustion packet count 0`].join('\n');
}
function showLog(S) { const d = R(S); return ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', '    Console logging: level debugging, 24 messages logged, xml disabled,', `    Buffer logging:  level debugging, ${d.log.length} messages logged, xml disabled,`, '', 'Log Buffer (65536 bytes):', '', ...d.log].join('\n'); }
// ---------------------------------------------------------------- ping / traceroute IOS
function pingArgs(S, a) {
  let k = 0; if (a[0] && /^ipv6$/i.test(a[0])) k = 1;
  const dst = p6(a[k] || ''); if (dst == null) return { err: a[k] ? `% Unrecognized host or address, or protocol not running.` : '% Incomplete command.' };
  const o = { dst, rep: 5, src: null, ifn: null };
  for (let j = k + 1; j < a.length; j++) {
    const w = a[j].toLowerCase();
    if (w === 'repeat') o.rep = Math.min(20, Math.max(1, +a[++j] || 5));
    else if (w === 'source') { const v = a[++j] || ''; const ifn = normIf(v + (a[j + 1] && /^\d/.test(a[j + 1]) ? a[++j] : '')); if (ifn && R(S).ifs[ifn]) { const A = S.L.c.A[S.rn + '|' + ifn]; if (!A.on) return { err: '% Invalid source interface - IPv6 not enabled' }; o.ifn = ifn; const g = A.gl.find(x => !x.dup); o.src = g ? g.n : A.ll; } else { const n = p6(v); if (n == null || !owns(S.L, S.rn, n)) return { err: '% Invalid source address- IP address not on any of our up interfaces' }; o.src = n; } }
    else if (w === 'size' || w === 'timeout') j++;
    else return { err: INV };
  }
  return o;
}
function doPing(S, a) {
  const o = pingArgs(S, a); if (o.err) return o.err;
  const L = S.L, r = ping(L, S.rn, o.dst, { src: o.src, count: true });
  ev(L, 'ping', { d: S.rn, dst: f6(o.dst), ok: r.ok, src: r.src != null ? f6(r.src) : null });
  const head = `Type escape sequence to abort.\nSending ${o.rep}, 100-byte ICMP Echos to ${U6(o.dst)}, timeout is 2 seconds:`;
  if (!r.ok && r.why === 'noroute' && r.at === S.rn && !(r.hops || []).length) return '% No valid route for destination\nSuccess rate is 0 percent (0/1)';
  if (r.ok) return `${head}\n${'!'.repeat(o.rep)}\nSuccess rate is 100 percent (${o.rep}/${o.rep}), round-trip min/avg/max = 1/1/${r.nat64 ? 4 : 2} ms`;
  const ch = r.why === 'noroute' || r.why === 'acl' ? 'U' : '.';
  return `${head}\n${ch.repeat(o.rep)}\nSuccess rate is 0 percent (0/${o.rep})`;
}
function hopAddr(L, h, dst) {
  const x = L.D[h.d];
  if (x.kind === 'ios') { const A = L.c.A[h.d + '|' + h.ifn]; if (owns(L, h.d, dst)) return dst; const g = A.gl.find(z => !z.dup); return g ? g.n : A.ll; }
  return dst;
}
function doTrace(S, a) {
  const o = pingArgs(S, a); if (o.err) return o.err;
  const L = S.L, src = o.src != null ? o.src : srcFor(L, S.rn, o.dst); if (src == null) return '% No valid route for destination';
  const r = fwd(L, S.rn, o.dst, { proto: 'udp', dport: 33434, src, dst: o.dst }, {});
  ev(L, 'trace', { d: S.rn, dst: f6(o.dst), ok: r.ok });
  const out = ['Type escape sequence to abort.', `Tracing the route to ${U6(o.dst)}`, ''];
  r.hops.forEach((h, k) => out.push(`  ${k + 1} ${U6(hopAddr(L, h, o.dst))} ${k + 1} msec ${k + 1} msec ${k} msec`));
  if (r.nat64) out.push(`  ${r.hops.length + 1} ${U6(o.dst)} 4 msec 3 msec 4 msec`);
  if (!r.ok) for (let k = r.hops.length; k < Math.min(r.hops.length + 3, 30); k++) out.push(`  ${k + 1}  *  *  * `);
  return out.join('\n');
}

// ================================================================ export
const V6 = {
  createLab, snapshot, restore, compute, tick, api, ev, emit, jr, jts, clk, dur,
  iosSession, iosExec, iosPrompt, iosHelp, iosComplete,
  svcStart, svcStop, reconfigure, loadService, parseNginx, parseUnbound, parseKea, parseRadvd, parseNetwork, netConfig, rd, glob,
  ping, tcp, fwd, srcFor, hostLookup, iosLookup, owns, resolve, lookupName, sockets, aclCheck, hopAddr,
  p6, f6, full6, pp, cn, pfxStr, netOf, inP, isLL, isULA, isMC, scopeOf, LLof, eui64, solNode, macCisco, macLinux, macHex, longIf, normIf, UP,
  IOSHW, HOSTHW, SWPORT, SVCDESC, EXT, NETFILE, devs, hostUp, iosUp, duidOf, iaidOf, hash, v4n, v4s, MON, two,
};
G.V6 = V6;
if (typeof module !== 'undefined') module.exports = V6;
})(typeof window !== 'undefined' ? window : globalThis);
