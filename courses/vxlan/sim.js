/* Uptime · Fabric VXLAN EVPN — modèle de la fabric et interpréteur NX-OS (Cisco Nexus 9000, NX-OS 10.4).
   Modèle pur, sans DOM : commutateurs (spines, leafs), serveurs, pare-feu de sortie. L'état est recalculé à chaque
   commande de configuration : interfaces, adjacences OSPF de l'underlay, table de routage, sessions MP-BGP,
   routes EVPN (types 2, 3 et 5) propagées par les route-reflectors avec leurs communautés étendues, import par
   route-target, pairs NVE, tables MAC, VRF de locataire (IRB symétrique), vPC, et plan de données des serveurs
   (ping, MTU du chemin avec les 50 octets de l'encapsulation). Rien n'est écrit en dur : les sorties « show »
   lisent cet état. */
(function (G) {
'use strict';
// ------------------------------------------------------------------------------------------- utilitaires
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x)) return null; const v = +x; if (v > 255) return null; n = n * 256 + v; } return n >>> 0; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, l) => (a & len2mask(l)) >>> 0;
const inNet = (ip, p, l) => netOf(ip, l) === netOf(p, l);
const pfx = (p, l) => n2ip(netOf(p, l)) + '/' + l;
const parsePfx = s => { const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/.exec(String(s || '')); if (!m) return null; const ip = ip2n(m[1]), l = +m[2]; if (ip == null || l > 32) return null; return { ip, len: l }; };
const mask2len = m => { let c = 0; let x = m >>> 0; while (x & 0x80000000) { c++; x = (x << 1) >>> 0; } return x === 0 ? c : -1; };
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const hms = ms => { let s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); s -= h * 3600; return [h, Math.floor(s / 60), s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const now = () => Date.now();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = () => { const d = new Date(); const z = x => String(x).padStart(2, '0'); return `${d.getFullYear()} ${MON[d.getMonth()]} ${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
const macOk = s => /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i.test(s);
const normMac = s => { const h = String(s || '').toLowerCase().replace(/[^0-9a-f]/g, ''); return h.length === 12 ? h.match(/.{4}/g).join('.') : null; };
const hexIp = n => '0x' + (n >>> 0).toString(16).padStart(8, '0');
const uniq = a => [...new Set(a)];
const rangeList = s => { const out = []; for (const part of String(s).split(',')) { const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim()); if (!m) return null; const a = +m[1], b = m[2] ? +m[2] : a; if (b < a || b - a > 4094) return null; for (let i = a; i <= b; i++) out.push(i); } return out; };
const compress = list => { const v = uniq(list).sort((a, b) => a - b); const out = []; for (let i = 0; i < v.length; i++) { let j = i; while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++; out.push(j > i ? v[i] + '-' + v[j] : String(v[i])); i = j; } return out.join(','); };

// ------------------------------------------------------------------------------------------- interfaces
// Noms longs NX-OS (running-config) et courts (show) : Ethernet1/49 ↔ Eth1/49, loopback0 ↔ Lo0, Vlan10, nve1,
// port-channel10 ↔ Po10, mgmt0.
const IFK = [
  { re: /^(?:e|et|eth|ethe|ether|ethern|etherne|ethernet)(\d+\/\d+)$/i, k: 'eth', long: m => 'Ethernet' + m },
  { re: /^(?:l|lo|loo|loop|loopb|loopba|loopbac|loopback)(\d+)$/i, k: 'lo', long: m => 'loopback' + m },
  { re: /^(?:vl|vla|vlan)(\d+)$/i, k: 'vlan', long: m => 'Vlan' + m },
  { re: /^(?:nv|nve)(\d+)$/i, k: 'nve', long: m => 'nve' + m },
  { re: /^(?:po|port|port-|port-c|port-ch|port-cha|port-chan|port-chann|port-channe|port-channel)(\d+)$/i, k: 'po', long: m => 'port-channel' + m },
  { re: /^(?:mg|mgm|mgmt)(\d+)$/i, k: 'mgmt', long: m => 'mgmt' + m },
];
const shortIf = n => n.replace(/^Ethernet/, 'Eth').replace(/^loopback/, 'Lo').replace(/^port-channel/, 'Po');
const kindOf = n => /^Ethernet/.test(n) ? 'eth' : /^loopback/.test(n) ? 'lo' : /^Vlan/.test(n) ? 'vlan' : /^nve/.test(n) ? 'nve' : /^port-channel/.test(n) ? 'po' : /^mgmt/.test(n) ? 'mgmt' : 'x';
// Analyse « ethernet1/49 », « eth 1/49 », « e1/53-54 », « lo0 », « vlan 10 »… → { names, used }
function parseIfs(toks) {
  if (!toks.length) return null;
  let s = toks[0], used = 1;
  if (toks.length > 1 && /^[a-z-]+$/i.test(toks[0]) && /^\d/.test(toks[1])) { s = toks[0] + toks[1]; used = 2; }
  const rm = /^([a-z-]+)(\d+\/)(\d+)-(\d+)$/i.exec(s);
  if (rm) {
    const k = IFK[0]; if (!k.re.test(rm[1] + rm[2] + rm[3])) return null;
    const a = +rm[3], b = +rm[4]; if (b < a || b - a > 64) return null;
    const names = []; for (let i = a; i <= b; i++) names.push('Ethernet' + rm[2] + i);
    return { names, used, range: true };
  }
  for (const k of IFK) { const m = k.re.exec(s); if (m) return { names: [k.long(m[1])], used }; }
  return null;
}
function mkIf(name) {
  const k = kindOf(name);
  return {
    name, k, desc: '', shut: k === 'eth' || k === 'vlan' || k === 'nve', sw: k === 'eth' || k === 'po',
    mode: 'access', acc: 1, allowed: null, ip: null, len: null, sec: [], mtu: 1500, ospf: null, p2p: false, pim: false,
    vrf: k === 'mgmt' ? 'management' : 'default', agw: false, ipfwd: false, cg: null, cgm: null, vpc: null, peerLink: false,
    nve: k === 'nve' ? { src: null, hr: false, members: {} } : null,
  };
}
function portExists(d, name) {
  const k = kindOf(name);
  if (k === 'eth') { const m = /^Ethernet1\/(\d+)$/.exec(name); return !!m && +m[1] >= 1 && +m[1] <= (d.role === 'spine' ? 32 : 54); }
  if (k === 'mgmt') return name === 'mgmt0';
  if (k === 'nve') return name === 'nve1';
  return k !== 'x';
}
const getIf = (d, name) => d.ifs[name] || null;
const ensureIf = (d, name) => d.ifs[name] || (d.ifs[name] = mkIf(name));

// ------------------------------------------------------------------------------------------- équipements
const SYSMAC = (name, i) => '00a7.42' + (16 + i).toString(16).padStart(2, '0') + '.' + (hash(name) & 0xffff).toString(16).padStart(4, '0');
function mkDev(name, spec, i) {
  return {
    name, host: 'switch', role: spec.role || (/^spine/.test(name) ? 'spine' : 'leaf'), sysmac: SYSMAC(name, i), serial: 'FDO' + (hash(name + 's') % 90000000 + 10000000),
    feat: {}, evpnOn: false, agwMac: null, vlans: { 1: { name: 'default', vni: null } }, vrfs: { default: null, management: null }, vrfDefs: {},
    ifs: {}, ospf: null, bgp: null, evis: {}, rmaps: {}, vpc: null, pim: { rp: [] }, statics: [], dup: { n: 5, t: 180 },
    saved: null, logbuf: [],
  };
}
const feat = (d, f) => !!d.feat[f];

// ------------------------------------------------------------------------------------------- création d'une mission
// spec : { routers: { nom: {} }, devs: { spine1: { role, cfg } }, links: [['spine1:Ethernet1/1','leaf1:Ethernet1/49']],
//          hosts: [{ name, ip, len, gw, mac, vlan, at: [['leaf1','Ethernet1/5']] }], ext: { name, ip, at, back, probe } }
function createLab(spec) {
  const L = { spec, D: {}, H: {}, ev: [], st: { since: {}, prev: null }, c: null, R: {}, quiet: true, t0: now() - 3600e3 };
  const devs = spec.devs || {};
  Object.keys(devs).forEach((n, i) => { L.D[n] = mkDev(n, devs[n], i); L.D[n].host = n; });
  for (const h of spec.hosts || []) L.H[h.name] = { name: h.name, up: h.up !== false, neigh: {}, sent: 0 };
  for (const [n, ds] of Object.entries(devs)) {
    if (!ds.cfg) continue;
    const S = session(L, n); S.mode = 'conf';
    for (const line of ds.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') exec(S, t); }
  }
  for (const [n, ds] of Object.entries(devs)) if (ds.saved) L.D[n].saved = runningText(L, L.D[n]);
  compute(L);
  L.st.prev = { o: {}, b: {}, i: {}, v: {}, dup: {}, p: {} };
  logDiff(L);
  L.st.since = {};
  L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  for (const d of Object.values(L.D)) d.logbuf = d.logbuf.slice(-40);
  return L;
}
function session(L, name) {
  L.R[name] = L.R[name] || { out: [] };
  const spec = (L.spec.hosts || []).find(h => h.name === name);
  if (spec) return { L, name, host: true, cwd: '~', hist: [], noHelpKey: true };
  return { L, name, mode: 'exec', ifs: [], ctx: {}, pending: null, hist: [], term: { len: 24 } };
}
const dev = (S) => S.L.D[S.name];

// ------------------------------------------------------------------------------------------- liens physiques
function peerPort(L, dn, ifn) {
  for (const lk of L.spec.links || []) {
    if (lk[0] === dn + ':' + ifn) { const [a, b] = lk[1].split(':'); return { d: a, i: b }; }
    if (lk[1] === dn + ':' + ifn) { const [a, b] = lk[0].split(':'); return { d: a, i: b }; }
  }
  return null;
}
function hostOnPort(L, dn, ifn) { return (L.spec.hosts || []).filter(h => h.at.some(a => a[0] === dn && a[1] === ifn)); }
function extOnPort(L, dn, ifn) { const e = L.spec.ext; return e && e.at.some(a => a[0] === dn && a[1] === ifn) ? e : null; }
// État physique : up / down (Link not connected) / admin down
function phys(L, d, i) {
  if (!i) return 'notconn';
  if (i.shut) return 'admin';
  if (i.k === 'lo') return 'up';
  if (i.k === 'mgmt') return 'up';
  if (i.k === 'eth') {
    const p = peerPort(L, d.name, i.name);
    if (p) { const pd = L.D[p.d]; if (!pd) return 'notconn'; const pi = getIf(pd, p.i); if (!pi || pi.shut) return 'down'; return 'up'; }
    const hs = hostOnPort(L, d.name, i.name).filter(h => L.H[h.name] && L.H[h.name].up);
    if (hs.length || extOnPort(L, d.name, i.name)) return 'up';
    return 'notconn';
  }
  return 'up';
}
// Un membre de port-channel est « bundled » si le port est up et que LACP s'accorde avec l'autre bout.
function memberUp(L, d, i) {
  if (phys(L, d, i) !== 'up' || i.cg == null) return false;
  const p = peerPort(L, d.name, i.name);
  if (p) { const pi = getIf(L.D[p.d], p.i); if (!pi || pi.cg == null) return false; const a = i.cgm, b = pi.cgm; if (a === 'on' || b === 'on') return a === b; return a === 'active' || b === 'active'; }
  return i.cgm === 'active' || i.cgm === 'passive';
}
function poUp(L, d, po) {
  const n = +po.name.replace('port-channel', '');
  if (po.shut) return false;
  return Object.values(d.ifs).some(i => i.k === 'eth' && i.cg === n && memberUp(L, d, i));
}
function ifUp(L, d, i) {
  if (!i || i.shut) return false;
  if (i.k === 'po') return poUp(L, d, i);
  if (i.k === 'vlan') { const v = +i.name.slice(4); return feat(d, 'interface-vlan') && !!d.vlans[v]; }
  if (i.k === 'nve') return feat(d, 'nv overlay') && !!i.nve.src && !!getIf(d, i.nve.src) && ifUp(L, d, getIf(d, i.nve.src)) && getIf(d, i.nve.src).ip != null;
  if (i.k === 'eth' && i.cg != null) return memberUp(L, d, i);
  return phys(L, d, i) === 'up';
}
// Interfaces de niveau 3 actives (avec leurs adresses primaire et secondaires)
function l3Ifs(L, d, vrf) {
  const out = [];
  for (const i of Object.values(d.ifs)) {
    if (i.ip == null || i.sw && i.k !== 'vlan' || i.vrf !== (vrf || 'default') || !ifUp(L, d, i)) continue;
    out.push(i);
  }
  return out;
}
const OSPF_REF = 40000; // Mbit/s : bande passante de référence par défaut de NX-OS
function ospfCost(d, i) { if (i.k === 'lo') return 1; const bw = d.role === 'spine' || /Ethernet1\/(49|5[0-4])$/.test(i.name) ? 100000 : 25000; return Math.max(1, Math.floor(OSPF_REF / bw)); }
const speedOf = (d, i) => i.k !== 'eth' ? '--' : (d.role === 'spine' || /Ethernet1\/(49|5[0-4])$/.test(i.name)) ? '100G' : '25G';

// ------------------------------------------------------------------------------------------- calcul de l'état
function lo0(d) { const i = getIf(d, 'loopback0'); return i && i.ip != null && !i.shut ? i.ip : null; }
function ospfRid(d) { if (!d.ospf) return null; if (d.ospf.rid != null) return d.ospf.rid; const l = lo0(d); if (l != null) return l; let b = null; for (const i of Object.values(d.ifs)) if (i.k === 'lo' && i.ip != null && (b == null || i.ip > b)) b = i.ip; return b; }
function bgpRid(d) { if (!d.bgp) return null; if (d.bgp.rid != null) return d.bgp.rid; const l = lo0(d); if (l != null) return l; let b = null; for (const i of Object.values(d.ifs)) if (i.k === 'lo' && i.ip != null && (b == null || i.ip > b)) b = i.ip; return b; }
const ownsIp = (d, ip) => Object.values(d.ifs).some(i => i.ip === ip || i.sec.some(s => s.ip === ip));
function ownerOf(L, ip, vrf) { for (const d of Object.values(L.D)) for (const i of Object.values(d.ifs)) if ((i.ip === ip || i.sec.some(s => s.ip === ip)) && i.vrf === (vrf || 'default') && ifUp(L, d, i)) return { d, i }; return null; }
const linkMtu = (a, b) => Math.min(a.mtu, b.mtu);

function compute(L) {
  const C = { oif: {}, adj: [], dist: {}, rib: {}, pm: {}, sess: [], nb: {}, rin: {}, imp: {}, peers: {}, macs: {}, arp: {}, vrib: {}, vpc: {}, dups: [], ir: {}, vni: {}, l3: {}, learned: {} };
  L.c = C;
  const Ds = Object.values(L.D);
  // ---- OSPF : interfaces actives
  for (const d of Ds) {
    if (!feat(d, 'ospf') || !d.ospf) continue;
    for (const i of l3Ifs(L, d, 'default')) {
      if (!i.ospf || i.ospf.tag !== d.ospf.tag) continue;
      C.oif[d.name + '|' + i.name] = { d, i, area: i.ospf.area, p2p: i.k === 'lo' ? false : i.p2p, cost: d.maint && i.k !== 'lo' ? 65535 : ospfCost(d, i) };
    }
  }
  // ---- adjacences sur les liens point à point
  for (const lk of L.spec.links || []) {
    const [an, ai] = lk[0].split(':'), [bn, bi] = lk[1].split(':');
    const A = C.oif[an + '|' + ai], B = C.oif[bn + '|' + bi];
    if (!A || !B) continue;
    if (!inNet(A.i.ip, B.i.ip, A.i.len) || A.i.len !== B.i.len) continue;
    if (A.area !== B.area) { C.adj.push({ a: A, b: B, st: 'AREA' }); continue; }
    if (ospfRid(A.d) === ospfRid(B.d)) { C.adj.push({ a: A, b: B, st: 'DUPRID' }); continue; }
    if (A.i.mtu !== B.i.mtu) { C.adj.push({ a: A, b: B, st: 'EXSTART', lo: A.i.mtu < B.i.mtu ? A : B }); continue; }
    C.adj.push({ a: A, b: B, st: 'FULL', mixed: A.p2p !== B.p2p });
  }
  // ---- graphe et plus courts chemins
  const G2 = {}; for (const d of Ds) G2[d.name] = [];
  for (const x of C.adj) if (x.st === 'FULL') {
    G2[x.a.d.name].push({ to: x.b.d.name, c: x.a.cost, ifn: x.a.i.name, nh: x.b.i.ip, mtu: linkMtu(x.a.i, x.b.i) });
    G2[x.b.d.name].push({ to: x.a.d.name, c: x.b.cost, ifn: x.b.i.name, nh: x.a.i.ip, mtu: linkMtu(x.a.i, x.b.i) });
  }
  for (const s of Ds) {
    const dist = { [s.name]: 0 }, done = new Set();
    for (;;) {
      let u = null; for (const k in dist) if (!done.has(k) && (u == null || dist[k] < dist[u])) u = k;
      if (u == null) break; done.add(u);
      for (const e of G2[u]) { const nd = dist[u] + e.c; if (dist[e.to] == null || nd < dist[e.to]) dist[e.to] = nd; }
    }
    C.dist[s.name] = dist;
  }
  const memo = {};
  const pmtu = (x, y) => {
    if (x === y) return 9216 * 4; const k = x + '>' + y; if (memo[k] != null) return memo[k];
    memo[k] = 0; const D = C.dist[x][y]; if (D == null) return 0; let m = Infinity;
    for (const e of G2[x]) { const dy = C.dist[e.to][y]; if (dy != null && e.c + dy === D) m = Math.min(m, e.mtu, pmtu(e.to, y)); }
    return (memo[k] = m === Infinity ? 0 : m);
  };
  C.pmtuDev = pmtu;
  // ---- RIB de la VRF default
  for (const d of Ds) {
    const rib = {}; C.rib[d.name] = rib;
    const add = (p, len, e) => { const k = pfx(p, len); (rib[k] ||= { p: netOf(p, len), len, paths: [] }).paths.push(e); };
    for (const i of l3Ifs(L, d, 'default')) {
      for (const a of [{ ip: i.ip, len: i.len }, ...i.sec]) {
        if (a.len < 32) add(a.ip, a.len, { src: 'direct', ad: 0, m: 0, ifn: i.name, nh: a.ip, attached: true });
        add(a.ip, 32, { src: 'local', ad: 0, m: 0, ifn: i.name, nh: a.ip, attached: true });
      }
    }
    if (feat(d, 'ospf') && d.ospf) {
      // préfixes annoncés par chaque routeur de l'underlay
      const adv = {};
      for (const o of Object.values(C.oif)) {
        for (const a of [{ ip: o.i.ip, len: o.i.k === 'lo' ? 32 : o.i.len }, ...o.i.sec.map(s => ({ ip: s.ip, len: o.i.k === 'lo' ? 32 : s.len }))]) {
          const k = pfx(a.ip, a.len); (adv[k] ||= { p: netOf(a.ip, a.len), len: a.len, by: [] }).by.push({ dn: o.d.name, cost: o.cost });
        }
      }
      for (const [k, a] of Object.entries(adv)) {
        if (rib[k] && rib[k].paths.some(x => x.src === 'direct' || x.src === 'local')) continue;
        if (!C.oif || !Object.values(C.oif).some(o => o.d === d)) continue;
        let best = Infinity, owners = [];
        for (const b of a.by) { const dd = C.dist[d.name][b.dn]; if (dd == null || b.dn === d.name) continue; const m = dd + b.cost; if (m < best) { best = m; owners = [b]; } else if (m === best) owners.push(b); }
        if (best === Infinity) continue;
        const nhs = [];
        for (const e of G2[d.name]) for (const o of owners) { const dy = C.dist[e.to][o.dn]; if (dy != null && e.c + dy + o.cost === best && !nhs.some(n => n.ifn === e.ifn)) nhs.push({ ifn: e.ifn, nh: e.nh, to: e.to }); }
        for (const n of nhs.slice(0, 8)) add(a.p, a.len, { src: 'ospf', ad: 110, m: best, ifn: n.ifn, nh: n.nh, to: n.to, owners: owners.map(o => o.dn) });
      }
    }
    for (const s of d.statics) {
      const via = lookupIn(rib, s.nh); if (!via || via.paths[0].src !== 'direct') continue;
      add(s.p, s.len, { src: 'static', ad: 1, m: 0, ifn: via.paths[0].ifn, nh: s.nh });
    }
    // ne garder que la meilleure distance administrative
    for (const r of Object.values(rib)) { const ad = Math.min(...r.paths.map(x => x.ad)); r.paths = r.paths.filter(x => x.ad === ad); }
  }
  // ---- vPC
  computeVpc(L, C);
  // ---- apprentissage local des serveurs
  for (const d of Ds) C.learned[d.name] = learnedHosts(L, d, C);
  // ---- NVE, VNI et VRF de locataire
  for (const d of Ds) computeNve(L, d, C);
  // ---- sessions BGP
  computeBgp(L, C);
  // ---- routes EVPN : origine, réflexion, import
  computeEvpn(L, C);
  // ---- tables MAC, ARP et routage des VRF
  for (const d of Ds) computeTables(L, d, C);
  computeDups(L, C);
  return C;
}
function lookupIn(rib, ip) { let b = null; for (const r of Object.values(rib)) if (inNet(ip, r.p, r.len) && (!b || r.len > b.len)) b = r; return b; }
function lookup(L, dn, ip) { return lookupIn(L.c.rib[dn] || {}, ip); }
// Accessibilité IP dans la VRF default (aller et retour)
function reach(L, from, ip) { const r = lookup(L, from, ip); return !!r && r.paths.length > 0; }

// ------------------------------------------------------------------------------------------- vPC
function mgmtIp(d) { const m = getIf(d, 'mgmt0'); return m && m.ip != null ? m.ip : null; }
function computeVpc(L, C) {
  for (const d of Object.values(L.D)) {
    if (!d.vpc || !feat(d, 'vpc')) continue;
    const v = { dom: d.vpc.dom, peer: null, ka: false, pl: null, plUp: false, adj: false, why: '', role: 'none established', vpcs: {} };
    C.vpc[d.name] = v;
    const peer = Object.values(L.D).find(x => x !== d && x.vpc && feat(x, 'vpc') && d.vpc.ka && mgmtIp(x) === d.vpc.ka.dst);
    v.peer = peer ? peer.name : null;
    v.ka = !!(peer && peer.vpc.ka && peer.vpc.ka.dst === mgmtIp(d) && d.vpc.ka.src === mgmtIp(d));
    const pl = Object.values(d.ifs).find(i => i.k === 'po' && i.peerLink);
    v.pl = pl ? pl.name : null;
    v.plUp = !!pl && ifUp(L, d, pl) && Object.values(d.ifs).some(i => i.k === 'eth' && i.cg === +pl.name.replace('port-channel', '') && peerPort(L, d.name, i.name) && peer && peerPort(L, d.name, i.name).d === peer.name);
    const ppl = peer && Object.values(peer.ifs).find(i => i.k === 'po' && i.peerLink);
    if (!pl) v.why = 'peer-link not configured';
    else if (!peer || !d.vpc.ka) v.why = 'peer-keepalive not configured';
    else if (peer.vpc.dom !== d.vpc.dom) v.why = 'peer adjacency not formed (domain id mismatch)';
    else if (!v.plUp || !ppl || !ifUp(L, peer, ppl)) v.why = 'peer link is down';
    else if (pl.mode !== 'trunk' || ppl.mode !== 'trunk') v.why = 'peer link is down';
    else { v.adj = true; v.why = 'peer adjacency formed ok'; v.role = (d.vpc.prio ?? 32667) < (peer.vpc.prio ?? 32667) || ((d.vpc.prio ?? 32667) === (peer.vpc.prio ?? 32667) && d.sysmac < peer.sysmac) ? 'primary' : 'secondary'; }
    for (const po of Object.values(d.ifs)) {
      if (po.k !== 'po' || po.vpc == null) continue;
      const mine = ifUp(L, d, po), other = peer && Object.values(peer.ifs).find(i => i.k === 'po' && i.vpc === po.vpc);
      let cons = 'success', reason = 'success';
      if (!v.adj) { cons = 'failed'; reason = 'Peer-link is down'; }
      else if (!other) { cons = 'failed'; reason = 'vPC not configured on peer'; }
      else if (other.mode !== po.mode) { cons = 'failed'; reason = 'Compatibility check failed for switchport mode'; }
      else if (compress(po.allowed || [1]) !== compress(other.allowed || [1]) && po.mode === 'trunk') { cons = 'success'; reason = 'success'; }
      v.vpcs[po.vpc] = { po: po.name, up: mine && cons === 'success', cons, reason, vlans: po.mode === 'trunk' ? (po.allowed || Object.keys(d.vlans).map(Number)) : [po.acc] };
    }
  }
}
// Le port (ou le port-channel) qui porte un serveur, et le VLAN où il est appris
function learnedHosts(L, d, C) {
  const out = [];
  for (const h of L.spec.hosts || []) {
    if (!L.H[h.name] || !L.H[h.name].up) continue;
    for (const [dn, pn] of h.at) {
      if (dn !== d.name) continue;
      const p = getIf(d, pn); if (!p || p.shut || phys(L, d, p) !== 'up') continue;
      let carrier = p;
      if (p.cg != null) {
        const po = getIf(d, 'port-channel' + p.cg); if (!po || !ifUp(L, d, po)) continue;
        carrier = po;
        if (po.vpc != null) { const v = C.vpc[d.name]; if (!v || !v.vpcs[po.vpc] || !v.vpcs[po.vpc].up) continue; }
      }
      if (!carrier.sw) continue;
      const ok = carrier.mode === 'access' ? carrier.acc === h.vlan : (carrier.allowed == null || carrier.allowed.includes(h.vlan));
      if (!ok || !d.vlans[h.vlan]) continue;
      out.push({ h, port: shortIf(carrier.name), vlan: h.vlan, vpc: carrier.vpc != null });
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------- NVE et VRF
function vlanOfVni(d, vni) { for (const [v, x] of Object.entries(d.vlans)) if (x.vni === vni) return +v; return null; }
function nveIf(d) { return getIf(d, 'nve1'); }
function vtepOf(L, d) {
  const n = nveIf(d); if (!n || !ifUp(L, d, n)) return null;
  const s = getIf(d, n.nve.src); if (!s) return null;
  if (d.vpc && feat(d, 'vpc') && s.sec.length) return s.sec[0].ip;
  return s.ip;
}
function vrfId(d, name) { const names = Object.keys(d.vrfDefs); const i = names.indexOf(name); return i < 0 ? null : i + 3; }
function resolveRt(d, rt, vni) { if (rt === 'auto') return d.bgp ? (d.bgp.asn > 65535 ? '23456' : d.bgp.asn) + ':' + vni : null; return rt; }
function computeNve(L, d, C) {
  const n = nveIf(d), up = !!n && ifUp(L, d, n) && feat(d, 'nv overlay');
  const vt = vtepOf(L, d);
  C.vni[d.name] = {}; C.l3[d.name] = {};
  if (!n) return;
  for (const [vs, m] of Object.entries(n.nve.members)) {
    const vni = +vs;
    if (m.l3) {
      const vrf = Object.keys(d.vrfDefs).find(k => d.vrfDefs[k].vni === vni);
      const vl = vlanOfVni(d, vni), svi = vl != null ? getIf(d, 'Vlan' + vl) : null;
      let st = 'Up', why = '';
      if (!up) { st = 'Down'; why = 'NVE down'; }
      else if (!vrf) { st = 'Down'; why = 'VRF not configured'; }
      else if (vl == null) { st = 'Down'; why = 'VNI not mapped to VLAN'; }
      else if (!svi || !ifUp(L, d, svi) || svi.vrf !== vrf || !svi.ipfwd) { st = 'Down'; why = 'SVI down'; }
      C.vni[d.name][vni] = { vni, l3: true, vrf, vlan: vl, st, why, mode: 'CP', mc: m.mcast };
      if (st === 'Up' && d.bgp && d.evpnOn) C.l3[d.name][vrf] = { vni, vlan: vl, rmac: d.sysmac };
    } else {
      const vl = vlanOfVni(d, vni);
      let st = 'Up', why = '';
      if (!up) { st = 'Down'; why = 'NVE down'; }
      else if (vl == null) { st = 'Down'; why = 'VNI not mapped to VLAN'; }
      else if (!n.nve.hr) { st = 'Up'; why = 'DP'; }
      C.vni[d.name][vni] = { vni, l3: false, vlan: vl, st, why, mode: n.nve.hr ? 'CP' : 'DP', mc: m.mcast, ir: m.ir, sa: !!m.sa };
    }
  }
  C.vni[d.name].__vtep = vt;
}

// ------------------------------------------------------------------------------------------- BGP
function bgpSrc(L, d, nb) {
  if (nb.upd) { const i = getIf(d, nb.upd); return i && ifUp(L, d, i) ? i.ip : null; }
  return null; // sans update-source : adresse de l'interface de sortie, calculée à la demande
}
function egressIp(L, d, ip) { const r = lookup(L, d.name, ip); if (!r || !r.paths.length) return null; const i = getIf(d, r.paths[0].ifn); return i ? i.ip : null; }
function computeBgp(L, C) {
  for (const d of Object.values(L.D)) C.nb[d.name] = {};
  for (const d of Object.values(L.D)) {
    if (!feat(d, 'bgp') || !d.bgp) continue;
    for (const [ips, nb] of Object.entries(d.bgp.nbrs)) {
      const ip = +ips;
      const st = { ip, state: 'Idle', peer: null, evpn: false, why: 'no route to peer', src: null };
      C.nb[d.name][ip] = st;
      if (nb.ras == null) { st.why = 'remote-as not configured'; continue; }
      if (nb.shut) { st.state = 'Idle (Admin)'; st.why = 'shutdown'; continue; }
      if (!reach(L, d.name, ip)) continue;
      const src = bgpSrc(L, d, nb) ?? egressIp(L, d, ip); st.src = src;
      const o = ownerOf(L, ip, 'default');
      st.state = 'Active'; st.why = 'no response from peer';
      if (!o || !feat(o.d, 'bgp') || !o.d.bgp) continue;
      st.peer = o.d.name;
      const back = o.d.bgp.nbrs[src];
      if (!back) { st.why = 'peer refuses : ' + n2ip(src) + ' is not a configured neighbor'; continue; }
      if (!reach(L, o.d.name, src)) { st.why = 'no route back from peer'; continue; }
      const theirSrc = bgpSrc(L, o.d, back) ?? egressIp(L, o.d, src);
      if (theirSrc !== ip) { st.why = 'peer sources its session from ' + (theirSrc == null ? 'nothing' : n2ip(theirSrc)); continue; }
      if (nb.ras !== o.d.bgp.asn) { st.state = 'Idle'; st.why = 'bad remote-as ' + nb.ras + ', peer is AS ' + o.d.bgp.asn; continue; }
      if (back.ras !== d.bgp.asn) { st.state = 'Idle'; st.why = 'peer expects AS ' + back.ras; continue; }
      if (back.shut) { st.state = 'Idle'; st.why = 'peer administratively shut'; continue; }
      st.state = 'Established'; st.why = '';
      st.evpn = !!(nb.evpn && back.evpn && d.evpnOn && o.d.evpnOn);
      st.ibgp = d.bgp.asn === o.d.bgp.asn;
    }
  }
}

// ------------------------------------------------------------------------------------------- EVPN
function evi(d, vni) { return d.evis[vni] || null; }
function rdOf(d, vni) { const e = evi(d, vni); if (!e || !e.rd) return null; if (e.rd !== 'auto') return e.rd; const vl = vlanOfVni(d, vni); return vl == null ? null : n2ip(bgpRid(d)) + ':' + (32767 + vl); }
function vrfRd(d, vrf) { const v = d.vrfDefs[vrf]; if (!v || !v.rd) return null; return v.rd === 'auto' ? n2ip(bgpRid(d)) + ':' + vrfId(d, vrf) : v.rd; }
const rtList = (d, list, vni) => uniq(list.map(r => resolveRt(d, r, vni)).filter(Boolean));
function originate(L, d, C) {
  const out = [];
  const vt = C.vni[d.name] && C.vni[d.name].__vtep;
  if (!feat(d, 'bgp') || !d.bgp || !d.evpnOn || vt == null) return out;
  const n = nveIf(d); if (!n.nve.hr) return out;
  const rid = bgpRid(d);
  for (const v of Object.values(C.vni[d.name])) {
    if (!v || typeof v !== 'object' || v.l3 || v.st !== 'Up') continue;
    const e = evi(d, v.vni), rd = rdOf(d, v.vni); if (!e || !rd) continue;
    const rts = rtList(d, e.exp, v.vni);
    if (v.ir) out.push({ t: 3, rd, vni: v.vni, nh: vt, orig: d.name, rid, rts, encap: true, key: `[3]:[0]:[32]:[${n2ip(vt)}]/88`, ip: vt });
    for (const x of C.learned[d.name].filter(x => x.vlan === v.vlan)) {
      out.push({ t: 2, rd, vni: v.vni, nh: vt, orig: d.name, rid, rts, encap: true, mac: x.h.mac, key: `[2]:[0]:[0]:[48]:[${x.h.mac}]:[0]:[0.0.0.0]/216` });
      const svi = getIf(d, 'Vlan' + v.vlan), ipn = ip2n(x.h.ip);
      if (svi && ifUp(L, d, svi) && svi.ip != null && inNet(ipn, svi.ip, svi.len)) {
        const l3 = C.l3[d.name][svi.vrf];
        const r = { t: 2, rd, vni: v.vni, nh: vt, orig: d.name, rid, rts: [...rts], encap: true, mac: x.h.mac, ip: ipn, key: `[2]:[0]:[0]:[48]:[${x.h.mac}]:[32]:[${x.h.ip}]/272` };
        if (l3) { r.l3vni = l3.vni; r.rts = uniq([...rts, ...rtList(d, d.vrfDefs[svi.vrf].rt.eexp, l3.vni)]); r.rmac = d.sysmac; }
        out.push(r);
      }
    }
  }
  if (d.bgp.vrfs) for (const [vrf, bv] of Object.entries(d.bgp.vrfs)) {
    const l3 = C.l3[d.name][vrf]; if (!l3 || !bv.v4) continue;
    const rd = vrfRd(d, vrf); if (!rd) continue;
    const rts = rtList(d, d.vrfDefs[vrf].rt.eexp, l3.vni);
    const pf = [];
    for (const nt of bv.v4.nets) { if (vrfHas(L, d, vrf, nt.p, nt.len)) pf.push(nt); }
    const rd2 = bv.v4.redist && bv.v4.redist.direct;
    if (rd2 && d.rmaps[rd2] && d.rmaps[rd2].some(e => e.act === 'permit')) {
      for (const i of l3Ifs(L, d, vrf)) if (!(i.k === 'vlan' && +i.name.slice(4) === l3.vlan)) pf.push({ p: netOf(i.ip, i.len), len: i.len });
    }
    for (const x of pf) out.push({ t: 5, rd, vrf, nh: vt, orig: d.name, rid, rts, encap: true, rmac: d.sysmac, l3vni: l3.vni, p: x.p, len: x.len, key: `[5]:[0]:[0]:[${x.len}]:[${n2ip(x.p)}]/224` });
  }
  return out;
}
// la VRF possède-t-elle ce préfixe exact (connecté ou statique) ?
function vrfHas(L, d, vrf, p, len) {
  for (const i of l3Ifs(L, d, vrf)) if (netOf(i.ip, i.len) === p && i.len === len) return true;
  const def = d.vrfDefs[vrf]; if (!def) return false;
  return def.routes.some(r => r.p === p && r.len === len && l3Ifs(L, d, vrf).some(i => inNet(r.nh, i.ip, i.len)));
}
function computeEvpn(L, C) {
  const Ds = Object.values(L.D);
  for (const d of Ds) { C.rin[d.name] = {}; for (const r of originate(L, d, C)) addPath(C.rin[d.name], r, 'local', null); }
  for (let round = 0; round < 5; round++) {
    let changed = false;
    for (const d of Ds) bestPaths(L, d, C);
    for (const d of Ds) {
      if (!d.bgp || d.maint) continue;
      for (const [ips, st] of Object.entries(C.nb[d.name])) {
        if (st.state !== 'Established' || !st.evpn) continue;
        const y = L.D[st.peer]; const nbCfg = d.bgp.nbrs[ips];
        const yIsClient = !!(nbCfg.evpn && nbCfg.evpn.rrc);
        for (const ent of Object.values(C.rin[d.name])) {
          const bp = ent.paths.find(p => p.best); if (!bp) continue;
          if (bp.from === y.name) continue;
          if (bp.from !== 'local' && st.ibgp) {
            const fromCfg = d.bgp.nbrs[bp.fromIp];
            const fromClient = !!(fromCfg && fromCfg.evpn && fromCfg.evpn.rrc);
            if (!(fromClient || yIsClient)) continue;
          }
          if (bp.r.orig === y.name) continue;
          const r = { ...bp.r, rts: [...(bp.r.rts || [])] };
          if (!(nbCfg.evpn && nbCfg.evpn.sce)) { r.rts = []; r.rmac = null; r.encap = false; }
          const srcIp = st.src != null ? st.src : bgpRid(d);
          if (addPath(C.rin[y.name], r, d.name, srcIp, bp.from !== 'local' ? bp.r.rid : null)) changed = true;
        }
      }
    }
    if (!changed) break;
  }
  for (const d of Ds) bestPaths(L, d, C);
  // import dans les VNI et les VRF
  for (const d of Ds) {
    const own = C.vni[d.name] && C.vni[d.name].__vtep;
    const imp = { l2: {}, ir: {}, vrf: {}, peers: {} }; C.imp[d.name] = imp;
    if (own == null || !d.bgp) continue;
    const l2 = Object.values(C.vni[d.name]).filter(v => v && typeof v === 'object' && !v.l3 && v.st === 'Up' && evi(d, v.vni));
    for (const ent of Object.values(C.rin[d.name])) {
      const bp = ent.paths.find(p => p.best); if (!bp || bp.from === 'local') continue;
      const r = bp.r; if (r.nh === own) continue;
      let used = false;
      if (r.t === 2 || r.t === 3) {
        for (const v of l2) {
          const imps = rtList(d, evi(d, v.vni).imp, v.vni);
          if (!r.rts.some(x => imps.includes(x))) continue;
          used = true;
          if (r.t === 3) (imp.ir[v.vni] ||= []).includes(r.nh) || imp.ir[v.vni].push(r.nh);
          else (imp.l2[v.vni] ||= []).push({ mac: r.mac, ip: r.ip, vtep: r.nh, vni: r.vni, vlan: v.vlan, orig: r.orig, rmac: r.rmac });
        }
      }
      if ((r.t === 2 && r.ip != null && r.l3vni) || r.t === 5) {
        for (const [vrf, l3] of Object.entries(C.l3[d.name])) {
          const imps = rtList(d, d.vrfDefs[vrf].rt.eimp, l3.vni);
          if (!r.rts.some(x => imps.includes(x))) continue;
          used = true;
          (imp.vrf[vrf] ||= []).push(r.t === 5 ? { p: r.p, len: r.len, vtep: r.nh, segid: r.l3vni, orig: r.orig, rmac: r.rmac } : { p: r.ip, len: 32, vtep: r.nh, segid: r.l3vni, orig: r.orig, rmac: r.rmac, mac: r.mac });
        }
      }
      if (used) { const pe = imp.peers[r.nh] ||= { ip: r.nh, rmac: null, orig: r.orig }; if (r.rmac) pe.rmac = r.rmac; }
    }
    C.peers[d.name] = imp.peers;
  }
}
// ajoute (ou remplace) le chemin reçu d'un voisin ; renvoie vrai si la table change
function addPath(tab, r, from, fromIp, origRid) {
  const k = r.rd + '|' + r.key; const ent = tab[k] ||= { rd: r.rd, key: r.key, r, paths: [] };
  const old = ent.paths.find(p => p.from === from);
  const sig = JSON.stringify([r.rts, r.rmac, r.nh]);
  if (old) { if (old.sig === sig) return false; old.r = r; old.sig = sig; return true; }
  ent.paths.push({ r, from, fromIp, sig, origRid, best: false, valid: false });
  return true;
}
function bestPaths(L, d, C) {
  for (const ent of Object.values(C.rin[d.name] || {})) {
    for (const p of ent.paths) { p.valid = p.from === 'local' || reach(L, d.name, p.r.nh); p.best = false; }
    const v = ent.paths.filter(p => p.valid).sort((a, b) => (a.from === 'local' ? -1 : 0) - (b.from === 'local' ? -1 : 0) || (a.fromIp || 0) - (b.fromIp || 0));
    if (v.length) v[0].best = true;
  }
}

// ------------------------------------------------------------------------------------------- tables MAC, ARP, VRF
function computeTables(L, d, C) {
  const macs = [], arp = {}, vrib = {};
  for (const x of C.learned[d.name]) macs.push({ vlan: x.vlan, mac: x.h.mac, type: 'dynamic', port: x.port, local: true, h: x.h });
  for (const i of Object.values(d.ifs)) {
    if (i.k !== 'vlan' || !ifUp(L, d, i)) continue;
    const vl = +i.name.slice(4);
    if (i.agw && d.agwMac) macs.push({ vlan: vl, mac: d.agwMac, type: 'static', port: 'sup-eth1(R)', g: true });
    else macs.push({ vlan: vl, mac: d.sysmac, type: 'static', port: 'sup-eth1(R)', g: true });
  }
  const imp = C.imp[d.name] || { l2: {} };
  for (const list of Object.values(imp.l2 || {})) for (const m of list) {
    if (macs.some(x => x.vlan === m.vlan && x.mac === m.mac && x.local)) continue;
    if (macs.some(x => x.vlan === m.vlan && x.mac === m.mac && x.vtep === m.vtep)) continue;
    macs.push({ vlan: m.vlan, mac: m.mac, type: 'dynamic', port: `nve1(${n2ip(m.vtep)})`, vtep: m.vtep, remote: true });
  }
  // ARP / HMM : un serveur local dont l'adresse tombe dans le sous-réseau d'une SVI active
  for (const x of C.learned[d.name]) {
    const svi = getIf(d, 'Vlan' + x.vlan); if (!svi || !ifUp(L, d, svi) || svi.ip == null) continue;
    const ipn = ip2n(x.h.ip); if (!inNet(ipn, svi.ip, svi.len)) continue;
    (arp[svi.vrf] ||= []).push({ ip: ipn, mac: x.h.mac, ifn: svi.name, h: x.h });
  }
  // routage des VRF de locataire et de la VRF du pare-feu
  for (const vrf of Object.keys(d.vrfDefs)) {
    const rib = vrib[vrf] = {};
    const add = (p, len, e) => { const k = pfx(p, len); (rib[k] ||= { p: netOf(p, len), len, paths: [] }).paths.push(e); };
    for (const i of l3Ifs(L, d, vrf)) {
      if (i.k === 'vlan' && !i.ip) continue;
      add(i.ip, i.len, { src: 'direct', ad: 0, ifn: i.name, nh: i.ip, attached: true });
      add(i.ip, 32, { src: 'local', ad: 0, ifn: i.name, nh: i.ip, attached: true });
    }
    for (const a of arp[vrf] || []) add(a.ip, 32, { src: 'hmm', ad: 190, ifn: a.ifn, nh: a.ip, attached: true });
    for (const s of d.vrfDefs[vrf].routes) { const i = l3Ifs(L, d, vrf).find(x => inNet(s.nh, x.ip, x.len)); if (i) add(s.p, s.len, { src: 'static', ad: 1, ifn: i.name, nh: s.nh }); }
    for (const r of (imp.vrf || {})[vrf] || []) add(r.p, r.len, { src: 'bgp', ad: 200, nh: r.vtep, vtep: r.vtep, segid: r.segid, rmac: r.rmac, orig: r.orig });
    for (const r of Object.values(rib)) { const ad = Math.min(...r.paths.map(x => x.ad)); r.paths = r.paths.filter((x, j, a) => x.ad === ad && a.findIndex(y => y.nh === x.nh && y.src === x.src) === j); }
  }
  C.macs[d.name] = macs; C.arp[d.name] = arp; C.vrib[d.name] = vrib;
}
// MAC en double : la même MAC, dans le même VNI, derrière deux VTEP différents
function computeDups(L, C) {
  const seen = {};
  for (const d of Object.values(L.D)) {
    const vt = C.vni[d.name] && C.vni[d.name].__vtep; if (vt == null) continue;
    for (const x of C.learned[d.name]) {
      const vi = Object.values(C.vni[d.name]).find(v => v && v.vlan === x.vlan && !v.l3 && v.st === 'Up'); if (!vi) continue;
      const k = vi.vni + '|' + x.h.mac; (seen[k] ||= { vni: vi.vni, mac: x.h.mac, vteps: new Set(), devs: new Set() }).vteps.add(vt); seen[k].devs.add(d.name);
    }
  }
  for (const s of Object.values(seen)) {
    if (s.vteps.size < 2) continue;
    // détectée si au moins un leaf voit la MAC à la fois en local et derrière un autre VTEP (ou derrière deux VTEP)
    const det = Object.values(L.D).filter(d => {
      const where = new Set();
      if (C.learned[d.name].some(x => x.h.mac === s.mac)) where.add('L');
      for (const list of Object.values((C.imp[d.name] || {}).l2 || {})) for (const m of list) if (m.mac === s.mac && m.vni === s.vni) where.add(n2ip(m.vtep));
      return where.size >= 2;
    });
    if (det.length) C.dups.push({ vni: s.vni, mac: s.mac, vteps: [...s.vteps], devs: [...s.devs], det: det.map(d => d.name) });
  }
}

// ------------------------------------------------------------------------------------------- plan de données
const hostSpec = (L, name) => (L.spec.hosts || []).find(h => h.name === name) || null;
const hostByIp = (L, ip) => (L.spec.hosts || []).find(h => ip2n(h.ip) === ip && L.H[h.name] && L.H[h.name].up) || null;
function hostLeafs(L, h) { const out = []; for (const d of Object.values(L.D)) for (const x of L.c.learned[d.name] || []) if (x.h === h) out.push({ d, x }); return out; }
const isDup = (L, mac) => L.c.dups.some(x => x.mac === mac);
function vniOfVlan(L, d, vlan) { return Object.values(L.c.vni[d.name] || {}).find(v => v && typeof v === 'object' && !v.l3 && v.vlan === vlan && v.st === 'Up') || null; }
const vtep = (L, d) => L.c.vni[d.name] ? L.c.vni[d.name].__vtep : null;
const sameVtep = (L, a, b) => a === b || (vtep(L, a) != null && vtep(L, a) === vtep(L, b));
// BUM : la liste de réplication (ingress replication) ou un groupe multicast commun avec un underlay PIM sain
function floods(L, a, b, vni) {
  const ir = ((L.c.imp[a.name] || {}).ir || {})[vni] || [];
  if (ir.includes(vtep(L, b))) return true;
  const va = Object.values(L.c.vni[a.name] || {}).find(v => v && v.vni === vni), vb = Object.values(L.c.vni[b.name] || {}).find(v => v && v.vni === vni);
  return !!(va && vb && va.mc && va.mc === vb.mc && pimOk(L, a, b));
}
function pimOk(L, a, b) {
  const devs = [a, b, ...Object.values(L.D).filter(d => d.role === 'spine')];
  if (!devs.every(d => feat(d, 'pim') && d.pim.rp.length)) return false;
  const rp = a.pim.rp[0].ip; if (!devs.every(d => d.pim.rp.some(r => r.ip === rp))) return false;
  if (!Object.values(L.D).some(d => ownsIp(d, rp)) || !reach(L, a.name, rp) || !reach(L, b.name, rp)) return false;
  return L.c.adj.filter(x => x.st === 'FULL' && (devs.includes(x.a.d) && devs.includes(x.b.d))).every(x => x.a.i.pim && x.b.i.pim);
}
const remoteMac = (L, a, mac, vni) => (((L.c.imp[a.name] || {}).l2 || {})[vni] || []).find(m => m.mac === mac) || null;
// pont de niveau 2 entre deux serveurs du même VLAN
function l2path(L, S, T) {
  const sa = hostLeafs(L, S), ta = hostLeafs(L, T);
  if (!sa.length) return { ok: false, why: 'src-unlearned' };
  if (!ta.length) return { ok: false, why: 'no-arp' };
  const A = sa[0].d;
  if (ta.some(t => sameVtep(L, t.d, A) && (t.d === A || L.c.vpc[A.name]))) return { ok: true, pm: Infinity, hops: [] };
  const vA = vniOfVlan(L, A, S.vlan); if (!vA) return { ok: false, why: 'no-vni' };
  const B = ta[0].d, vB = vniOfVlan(L, B, T.vlan);
  if (!vB || vB.vni !== vA.vni) return { ok: false, why: 'no-vni' };
  const fwd = remoteMac(L, A, T.mac, vA.vni) || floods(L, A, B, vA.vni);
  const back = remoteMac(L, B, S.mac, vA.vni) || floods(L, B, A, vA.vni);
  if (!fwd || !back) return { ok: false, why: 'no-arp' };
  if (isDup(L, T.mac) || isDup(L, S.mac)) return { ok: false, why: 'dup' };
  return { ok: true, pm: L.c.pmtuDev(A.name, B.name), hops: [A.name, B.name] };
}
// acheminement routé dans une VRF, depuis le leaf D ; renvoie la destination atteinte et le MTU minimal traversé
function route3(L, D, vrf, dst, depth) {
  if (depth > 3) return { ok: false, why: 'loop' };
  const rib = (L.c.vrib[D.name] || {})[vrf] || {};
  const r = lookupIn(rib, dst); if (!r || !r.paths.length) return { ok: false, why: 'no-route', at: D.name };
  const p = r.paths[0];
  if (p.src === 'local') return { ok: true, end: { kind: 'self', d: D }, pm: Infinity, hops: 0 };
  if (p.src === 'direct' || p.src === 'hmm') {
    const T = hostByIp(L, dst);
    if (T && (L.c.learned[D.name] || []).some(x => x.h === T)) return { ok: true, end: { kind: 'host', d: D, h: T }, pm: Infinity, hops: 0 };
    const e = L.spec.ext;
    if (e && ip2n(e.ip) === dst && e.at.some(a => a[0] === D.name && getIf(D, a[1]) && ifUp(L, D, getIf(D, a[1])) && getIf(D, a[1]).vrf === vrf)) return { ok: true, end: { kind: 'ext', d: D }, pm: Infinity, hops: 0 };
    return { ok: false, why: 'no-arp', at: D.name };
  }
  if (p.src === 'static') {
    const e = L.spec.ext;
    if (!e || ip2n(e.ip) !== p.nh || !e.at.some(a => a[0] === D.name)) return { ok: false, why: 'no-arp', at: D.name };
    if (e.probe && ip2n(e.probe) === dst) return { ok: true, end: { kind: 'probe', d: D }, pm: Infinity, hops: 1 };
    return { ok: false, why: 'ext-no-route', at: D.name };
  }
  if (p.src === 'bgp') {
    const cands = Object.values(L.D).filter(x => x !== D && vtep(L, x) === p.vtep && L.c.l3[x.name][vrf] && L.c.l3[x.name][vrf].vni === p.segid);
    if (!cands.length) return { ok: false, why: 'no-l3vni', at: D.name };
    if (!L.c.l3[D.name][vrf]) return { ok: false, why: 'no-l3vni', at: D.name };
    let last = null;
    for (const B of cands) {
      const nx = route3(L, B, vrf, dst, depth + 1);
      if (nx.ok) return { ok: true, end: nx.end, pm: Math.min(nx.pm, L.c.pmtuDev(D.name, B.name)), hops: nx.hops + 1 };
      last = nx;
    }
    return last;
  }
  return { ok: false, why: 'no-route', at: D.name };
}
// Ping d'un serveur : { ok, why, need (MTU underlay requis), pm, ttl }
function hostPath(L, S, dst) {
  const sa = hostLeafs(L, S);
  if (!sa.length) return { ok: false, why: 'src-unlearned' };
  const sip = ip2n(S.ip);
  if (dst === sip) return { ok: true, pm: Infinity, ttl: 64, self: true };
  if (inNet(dst, sip, S.len)) {
    const T = hostByIp(L, dst); if (!T) return { ok: false, why: 'no-arp' };
    const r = l2path(L, S, T); return { ...r, ttl: 64 };
  }
  // routé : passerelle par défaut sur le leaf
  const A = sa[0].d, svi = getIf(A, 'Vlan' + S.vlan);
  if (!svi || !ifUp(L, A, svi) || svi.ip !== ip2n(S.gw)) return { ok: false, why: 'no-gw' };
  if (svi.agw && !A.agwMac) return { ok: false, why: 'no-gw' };
  const vrf = svi.vrf;
  const fw = route3(L, A, vrf, dst, 0); if (!fw.ok) return { ok: false, why: fw.why, at: fw.at };
  if (fw.end.kind === 'self') return { ok: true, pm: Infinity, ttl: 255 };
  // retour
  let back;
  if (fw.end.kind === 'probe') {
    const e = L.spec.ext; if (!(e.back || []).some(b => { const q = parsePfx(b); return q && inNet(sip, q.ip, q.len); })) return { ok: false, why: 'ext-no-return' };
    back = route3(L, fw.end.d, vrf, sip, 0);
  } else if (fw.end.kind === 'ext') back = { ok: true, end: { kind: 'host', d: A, h: S }, pm: Infinity };
  else {
    const T = fw.end.h; if (isDup(L, T.mac)) return { ok: false, why: 'dup' };
    const tb = hostLeafs(L, T)[0].d, tsvi = getIf(tb, 'Vlan' + T.vlan);
    if (!tsvi || !ifUp(L, tb, tsvi) || tsvi.ip !== ip2n(T.gw)) return { ok: false, why: 'no-return' };
    back = route3(L, tb, tsvi.vrf, sip, 0);
  }
  if (!back || !back.ok || back.end.kind !== 'host' || back.end.h !== S) return { ok: false, why: 'no-return', at: back && back.at };
  if (isDup(L, S.mac)) return { ok: false, why: 'dup' };
  return { ok: true, pm: Math.min(fw.pm, back.pm), ttl: fw.end.kind === 'probe' ? 57 : 64 - 1 - Math.min(1, fw.hops), routed: true };
}
// MTU de l'underlay nécessaire pour un paquet IP de « size » octets (fragmenté par le serveur au-delà de 1500)
const vxNeed = (ipLen, hostMtu) => Math.min(ipLen, hostMtu || 1500) + 50;
function hostPing(L, src, dstIp, size, df) {
  const S = hostSpec(L, src); const dst = typeof dstIp === 'number' ? dstIp : ip2n(dstIp);
  if (!S || dst == null) return { ok: false, why: 'bad' };
  const ipLen = (size == null ? 56 : size) + 28;
  if (df && ipLen > (S.mtu || 1500)) return { ok: false, why: 'local-mtu' };
  const r = hostPath(L, S, dst);
  if (!r.ok) return r;
  if (r.pm !== Infinity && r.pm < vxNeed(ipLen, S.mtu)) return { ...r, ok: false, why: 'mtu', need: vxNeed(ipLen, S.mtu) };
  return r;
}

// ------------------------------------------------------------------------------------------- journal système
function sigOf(L) {
  const s = { o: {}, b: {}, i: {}, v: {}, dup: {} };
  for (const x of L.c.adj) { s.o[x.a.d.name + '|' + x.a.i.name] = x.st; s.o[x.b.d.name + '|' + x.b.i.name] = x.st; }
  for (const [dn, m] of Object.entries(L.c.nb)) for (const [ip, st] of Object.entries(m)) s.b[dn + '|' + ip] = st.state;
  for (const d of Object.values(L.D)) for (const i of Object.values(d.ifs)) if (i.k === 'eth' || i.k === 'po' || i.k === 'vlan' || i.k === 'nve') s.i[d.name + '|' + i.name] = ifUp(L, d, i) ? 'up' : i.shut ? 'admin' : 'down';
  for (const [dn, v] of Object.entries(L.c.vpc)) s.v[dn] = v.ka ? 'ka' : 'no';
  for (const x of L.c.dups) for (const dn of x.det) s.dup[dn + '|' + x.mac] = x;
  s.p = {}; for (const [dn, m] of Object.entries(L.c.peers || {})) for (const ip of Object.keys(m)) s.p[dn + '|' + ip] = 1;
  return s;
}
function emit(L, dn, msg) {
  const d = L.D[dn]; const line = `${stamp()} ${d.host} ${msg}`;
  d.logbuf.push(line); if (d.logbuf.length > 60) d.logbuf.shift();
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(line);
}
function logDiff(L) {
  const p = L.st.prev, s = sigOf(L); L.st.prev = s; if (!p) return;
  for (const [k, st] of Object.entries(s.o)) {
    if (p.o[k] === st) continue; const [dn, ifn] = k.split('|'); const d = L.D[dn];
    const x = L.c.adj.find(a => (a.a.d.name === dn && a.a.i.name === ifn) || (a.b.d.name === dn && a.b.i.name === ifn));
    const nb = x.a.d.name === dn ? x.b : x.a;
    if (st === 'FULL') { L.st.since['o|' + k] = now(); emit(L, dn, `%OSPF-5-ADJCHANGE:  ospf-${d.ospf.tag} [${4000 + hash(dn) % 900}] Nbr ${n2ip(ospfRid(nb.d))} on ${ifn} went FULL`); }
    else if (p.o[k] === 'FULL') emit(L, dn, `%OSPF-5-ADJCHANGE:  ospf-${d.ospf ? d.ospf.tag : 'UNDERLAY'} [${4000 + hash(dn) % 900}] Nbr ${n2ip(ospfRid(nb.d))} on ${ifn} went DOWN`);
  }
  for (const k of Object.keys(p.o)) if (!(k in s.o) && p.o[k] === 'FULL') { const [dn, ifn] = k.split('|'); if (L.D[dn] && L.D[dn].ospf) emit(L, dn, `%OSPF-5-ADJCHANGE:  ospf-${L.D[dn].ospf.tag} [${4000 + hash(dn) % 900}] Nbr on ${ifn} went DOWN`); }
  for (const [k, st] of Object.entries(s.b)) {
    const was = p.b[k]; if (was === st) continue; const [dn, ip] = k.split('|'); const d = L.D[dn];
    if (st === 'Established') { L.st.since['b|' + k] = now(); emit(L, dn, `%BGP-5-ADJCHANGE:  bgp-${d.bgp.asn} [${7000 + hash(dn) % 900}] (default) neighbor ${n2ip(+ip)} Up`); }
    else if (was === 'Established') emit(L, dn, `%BGP-5-ADJCHANGE:  bgp-${d.bgp ? d.bgp.asn : ''} [${7000 + hash(dn) % 900}] (default) neighbor ${n2ip(+ip)} Down - session closed`);
  }
  for (const [k, st] of Object.entries(s.i)) {
    const was = p.i[k]; if (was === st || was == null) continue; const [dn, ifn] = k.split('|'); const i = getIf(L.D[dn], ifn); if (!i) continue;
    L.st.since['i|' + k] = now();
    if (st === 'up') emit(L, dn, i.k === 'vlan' ? `%IM-5-IM_INTF_STATE: ${ifn} is UP in vdc 1` : i.k === 'nve' ? `%IM-5-IM_INTF_STATE: ${ifn} is UP in vdc 1` : `%ETHPORT-5-IF_UP: Interface ${ifn} is up in ${i.sw ? (i.mode === 'trunk' ? 'mode trunk' : 'mode access') : 'mode routed'}`);
    else if (st === 'admin') emit(L, dn, i.k === 'eth' || i.k === 'po' ? `%ETHPORT-5-IF_DOWN_ADMIN_DOWN: Interface ${ifn} is down (Administratively down)` : `%IM-5-IM_INTF_STATE: ${ifn} is DOWN in vdc 1`);
    else emit(L, dn, i.k === 'eth' ? `%ETHPORT-5-IF_DOWN_LINK_FAILURE: Interface ${ifn} is down (Link failure)` : `%IM-5-IM_INTF_STATE: ${ifn} is DOWN in vdc 1`);
  }
  for (const k of Object.keys(s.p)) if (!(p.p || {})[k]) L.st.since['n|' + k] = now();
  for (const [dn, st] of Object.entries(s.v)) if (st === 'ka' && p.v[dn] !== 'ka') emit(L, dn, `%VPC-2-PEER_KEEP_ALIVE_RECV_SUCCESS: In domain ${L.D[dn].vpc.dom}, vPC peer keep-alive receive is successful`);
  for (const [k, x] of Object.entries(s.dup)) if (!p.dup[k]) {
    const [dn] = k.split('|'); const other = x.vteps.find(v => v !== vtep(L, L.D[dn])) || x.vteps[0];
    const vl = (vniOfVlanByVni(L, L.D[dn], x.vni) || '?');
    emit(L, dn, `%USER-2-SYSTEM_MSG: Detected duplicate host ${x.mac}, topology ${vl}, during Local update, with host located at remote VTEP ${n2ip(other)}, VNI ${x.vni} - l2rib`);
  }
}
function vniOfVlanByVni(L, d, vni) { const v = vlanOfVni(d, vni); return v; }

// ------------------------------------------------------------------------------------------- interpréteur NX-OS
const INV = { inv: true };
const INC = { inv: true, inc: true };
const PS = { exec: '#', conf: '(config)#', if: '(config-if)#', ifr: '(config-if-range)#', nve: '(config-if-nve)#', nvevni: '(config-if-nve-vni)#', vlan: '(config-vlan)#', vrf: '(config-vrf)#', vrfaf: '(config-vrf-af-ipv4)#', ospf: '(config-router)#', bgp: '(config-router)#', bgpaf: '(config-router-af)#', nbr: '(config-router-neighbor)#', nbraf: '(config-router-neighbor-af)#', bvrf: '(config-router-vrf)#', bvrfaf: '(config-router-vrf-af)#', evpn: '(config-evpn)#', evi: '(config-evpn-evi)#', rmap: '(config-route-map)#', vpcd: '(config-vpc-domain)#' };
const PARENT = { conf: null, if: 'conf', nve: 'conf', nvevni: 'nve', vlan: 'conf', vrf: 'conf', vrfaf: 'vrf', ospf: 'conf', bgp: 'conf', bgpaf: 'bgp', nbr: 'bgp', nbraf: 'nbr', bvrf: 'bgp', bvrfaf: 'bvrf', evpn: 'conf', evi: 'evpn', rmap: 'conf', vpcd: 'conf' };
const isCfg = m => m !== 'exec';
function prompt(S) {
  if (S.host) return `root@${S.name}:~# `;
  const d = dev(S); const m = S.mode === 'if' && S.ctx.ifs && S.ctx.ifs.length > 1 ? 'ifr' : S.mode;
  return d.host + PS[m] + ' ';
}
function C_(w, f, o = {}) { return { w: w.split(' '), f, rest: !!o.rest, ph: o.ph || null, sub: o.sub || null, need: o.need || null, evpn: !!o.evpn, ifk: o.ifk || null }; }
const avail = (d, c, S) => (!c.need || feat(d, c.need)) && (!c.evpn || d.evpnOn) && (!c.ifk || !S || !S.ctx.ifs || S.ctx.ifs.every(n => c.ifk.includes(kindOf(n))));
const tokenize = s => String(s).trim().split(/\s+/).filter(Boolean);
function resolve(list, toks) {
  const lt = toks.map(t => t.toLowerCase());
  let best = null;
  for (const c of list) { const w = c.w; let i = 0; for (; i < w.length && i < lt.length; i++) if (!w[i].startsWith(lt[i])) break; if (i === w.length && (!best || w.length > best.w.length)) best = c; }
  if (best) {
    for (let i = 0; i < best.w.length; i++) {
      if (best.w[i] === lt[i]) continue;
      const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i]));
      if (alts.size > 1) return { err: 'amb', pos: i };
    }
    if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length };
    return { c: best, args: toks.slice(best.w.length) };
  }
  let maxI = 0, partial = false;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) {
    const i = lt.length - 1;
    const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))).map(c => c.w.slice(0, i + 1).join(' ')));
    if (alts.size > 1 && ![...alts].some(a => a.split(' ')[i] === lt[i])) return { err: 'amb', pos: i };
    return { err: 'inc', pos: lt.length };
  }
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos, msg) {
  const toks = tokenize(line); let idx = 0, from = 0;
  const lead = line.length - line.trimStart().length;
  if (pos >= toks.length) idx = line.trimEnd().length + 1 - lead;
  else for (let i = 0; i < toks.length; i++) { const j = line.indexOf(toks[i], from); if (i === pos) { idx = j - lead; break; } from = j + toks[i].length; }
  return ' '.repeat(Math.max(0, prompt(S).length + idx)) + '^\n' + msg;
}
function applyPipes(text, pipes) {
  let lines = text.split('\n');
  for (const p of pipes) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); const pat = t.slice(1).join(' ');
    let re; try { re = new RegExp(pat, /^(grep|egrep)$/.test(k) && t.includes('-i') ? 'i' : ''); } catch (e) { re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); }
    if ('include'.startsWith(k) || k === 'grep' || k === 'egrep') lines = lines.filter(l => re.test(l));
    else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l));
    else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); }
    else if ('section'.startsWith(k)) { const out = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) out.push(l); } lines = out; }
    else if (k === 'last') lines = lines.slice(-(+t[1] || 10));
    else if (k === 'count') lines = [String(lines.filter(l => l.trim()).length)];
    else if (k === 'no-more') { /* rien */ }
  }
  return lines.join('\n');
}
// ---------------------------------------------------------------------- exécution d'une ligne
function exec(S, line) {
  if (S.host) return hostExec(S, line);
  const L = S.L, d = dev(S);
  if (S.pending) { const f = S.pending; S.pending = null; return { out: f(String(line).trim()) || '' }; }
  const raw = String(line);
  const parts = raw.split('|'); const cmd = parts[0]; const pipes = parts.slice(1);
  let toks = tokenize(cmd);
  if (!toks.length) return { out: '' };
  if (toks[0][0] === '!' || toks[0][0] === '#') return { out: '' };
  if (/^\^z$/i.test(toks[0])) { if (isCfg(S.mode)) { S.mode = 'exec'; S.ctx = {}; } return { out: '' }; }
  let useExec = !isCfg(S.mode), neg = false;
  if (isCfg(S.mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) { useExec = true; toks = toks.slice(1); }
  else if (isCfg(S.mode) && /^sh/i.test(toks[0]) && 'show'.startsWith(toks[0].toLowerCase())) useExec = true;
  if (!useExec && toks[0].toLowerCase() === 'no') { neg = true; toks = toks.slice(1); if (!toks.length) return { out: caret(S, cmd, 1, '% Incomplete command at \'^\' marker.') }; }
  const shift = neg ? 1 : 0;
  let mode = useExec ? 'exec' : S.mode;
  let res = resolve(CMD[mode].filter(c => avail(d, c, S)), toks);
  if (!res.c && !useExec) {
    let m = PARENT[mode];
    while (m) { const r2 = resolve(CMD[m].filter(c => avail(d, c, null)), toks); if (r2.c) { leaveTo(S, m); mode = m; res = r2; break; } m = PARENT[m]; }
  }
  if (!res.c) {
    if (res.err === 'amb') return { out: caret(S, cmd, res.pos + shift, '% Ambiguous command at \'^\' marker.') };
    if (res.err === 'inc') return { out: caret(S, cmd, res.pos + shift, '% Incomplete command at \'^\' marker.') };
    return { out: caret(S, cmd, res.pos + shift, '% Invalid command at \'^\' marker.') };
  }
  let o;
  try { o = res.c.f(S, res.args, neg, toks); } catch (e) { o = '% Internal error: ' + (e && e.message); }
  if (res.c.w[0] === 'show') { L.ev.push({ t: 'show', dev: d.name, cmd: res.c.w.join(' '), args: res.args.join(' ') }); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); }
  let ask = null;
  if (o && typeof o === 'object' && !Array.isArray(o) && !o.inv) { ask = o.ask; o = o.out || ''; }
  if (o && o.inc) o = caret(S, cmd, toks.length + shift, '% Incomplete command at \'^\' marker.');
  if (o === INV || (o && o.inv)) o = caret(S, cmd, Math.max(res.c.w.length + shift, toks.length - 1 + shift), '% Invalid parameter detected at \'^\' marker.');
  if (Array.isArray(o)) o = o.join('\n');
  o = o || '';
  if (pipes.length && o) o = applyPipes(o, pipes);
  if ((isCfg(mode) && mode !== 'exec' && !useExec) || res.c.mut) { if (!L.quiet) { compute(L); logDiff(L); } }
  else if (!L.quiet && res.c.w[0] === 'clear') { compute(L); logDiff(L); }
  return ask ? { out: o, ask } : { out: o };
}
function leaveTo(S, m) {
  S.mode = m;
  const keep = { conf: [], if: ['ifs'], nve: ['ifs'], vrf: ['vrf'], bgp: [], nbr: ['nbr'], bvrf: ['bvrf'], evpn: [] }[m] || [];
  const c = {}; for (const k of keep) c[k] = S.ctx[k]; S.ctx = c;
}

// ---------------------------------------------------------------------- commandes de configuration
const curIfs = S => (S.ctx.ifs || []).map(n => ensureIf(dev(S), n));
const NOT_L3 = n => `ERROR: ${n}: Configuration not allowed on L2 interface, use \"no switchport\" first`;
const areaOf = s => { if (/^\d+$/.test(s)) { const v = +s; return v <= 4294967295 ? n2ip(v) : null; } return ip2n(s) != null ? s : null; };
const parseIpLen = (a) => {
  if (!a[0]) return null;
  let q = parsePfx(a[0]), used = 1;
  if (!q && ip2n(a[0]) != null && a[1] && ip2n(a[1]) != null) { const l = mask2len(ip2n(a[1])); if (l < 0) return null; q = { ip: ip2n(a[0]), len: l }; used = 2; }
  return q ? { ...q, used } : null;
};
const RT_RE = /^(\d{1,10}):(\d{1,10})$|^(\d+\.\d+\.\d+\.\d+):(\d{1,5})$/;
function cfgFeature(name) {
  return (S, a, n) => {
    const d = dev(S);
    if (!n) { d.feat[name] = true; return name === 'nv overlay' && !d.feat['vn-segment-vlan-based'] ? '' : ''; }
    delete d.feat[name];
    if (name === 'ospf') { d.ospf = null; for (const i of Object.values(d.ifs)) { i.ospf = null; i.p2p = false; } }
    if (name === 'bgp') d.bgp = null;
    if (name === 'nv overlay') delete d.ifs.nve1;
    if (name === 'interface-vlan') for (const k of Object.keys(d.ifs)) if (kindOf(k) === 'vlan') delete d.ifs[k];
    if (name === 'vpc') { d.vpc = null; for (const i of Object.values(d.ifs)) { i.vpc = null; i.peerLink = false; } }
    if (name === 'vn-segment-vlan-based') for (const v of Object.values(d.vlans)) v.vni = null;
    if (name === 'fabric forwarding') { d.agwMac = null; for (const i of Object.values(d.ifs)) i.agw = false; }
    if (name === 'pim') { d.pim.rp = []; for (const i of Object.values(d.ifs)) i.pim = false; }
    if (name === 'lacp') for (const i of Object.values(d.ifs)) if (i.cgm === 'active' || i.cgm === 'passive') { i.cg = null; i.cgm = null; }
    return '';
  };
}
function cfgInterface(S, a, n) {
  const d = dev(S); const p = parseIfs(a); if (!p || p.used !== a.length) return INV;
  for (const nm of p.names) if (!portExists(d, nm)) return `ERROR: Invalid interface format`;
  const k = kindOf(p.names[0]);
  if (k === 'vlan' && !feat(d, 'interface-vlan')) return caret(S, 'interface ' + a.join(' '), 1, '% Invalid parameter detected at \'^\' marker.');
  if (k === 'nve' && !feat(d, 'nv overlay')) return caret(S, 'interface ' + a.join(' '), 1, '% Invalid parameter detected at \'^\' marker.');
  if (n) {
    if (k === 'eth' || k === 'mgmt') return `ERROR: Cannot delete physical interface ${p.names[0]}`;
    for (const nm of p.names) delete d.ifs[nm];
    return '';
  }
  if (k === 'vlan') { const v = +p.names[0].slice(4); if (v < 1 || v > 4094) return INV; }
  for (const nm of p.names) ensureIf(d, nm);
  S.mode = k === 'nve' ? 'nve' : 'if'; S.ctx = { ifs: p.names };
  return '';
}
function cfgVlan(S, a, n) {
  const d = dev(S); const list = rangeList(a.join('')); if (!list || list.some(v => v < 1 || v > 4094)) return INV;
  if (n) { for (const v of list) { if (v === 1) return 'ERROR: Default VLAN 1 cannot be deleted'; delete d.vlans[v]; } return ''; }
  for (const v of list) if (!d.vlans[v]) d.vlans[v] = { name: 'VLAN' + String(v).padStart(4, '0'), vni: null };
  S.mode = 'vlan'; S.ctx = { vlans: list }; return '';
}
function cfgVnSeg(S, a, n) {
  const d = dev(S); const list = S.ctx.vlans || [];
  if (n) { for (const v of list) if (d.vlans[v]) d.vlans[v].vni = null; return ''; }
  const vni = +a[0]; if (!/^\d+$/.test(a[0] || '') || vni < 4096 || vni > 16773119) return '% Invalid number, range is (4096:16773119)';
  if (list.length > 1) return 'ERROR: vn-segment can be configured on a single VLAN only';
  const other = Object.entries(d.vlans).find(([v, x]) => x.vni === vni && +v !== list[0]);
  if (other) return `ERROR: VNI ${vni} is already mapped to VLAN ${other[0]}`;
  d.vlans[list[0]].vni = vni; return '';
}
function cfgVrfCtx(S, a, n) {
  const d = dev(S); const nm = a[0]; if (!nm || a.length > 1) return INV;
  if (nm === 'default' || nm === 'management') { if (n) return `ERROR: Cannot delete the ${nm} VRF`; S.mode = 'vrf'; S.ctx = { vrf: nm }; d.vrfDefs[nm] = d.vrfDefs[nm] || null; if (!d.vrfDefs[nm]) delete d.vrfDefs[nm]; return ''; }
  if (n) { delete d.vrfDefs[nm]; for (const i of Object.values(d.ifs)) if (i.vrf === nm) { i.vrf = 'default'; i.ip = null; i.len = null; i.sec = []; } return ''; }
  d.vrfDefs[nm] = d.vrfDefs[nm] || { vni: null, rd: null, af4: false, rt: { imp: [], exp: [], eimp: [], eexp: [] }, routes: [] };
  S.mode = 'vrf'; S.ctx = { vrf: nm }; return '';
}
const curVrf = S => dev(S).vrfDefs[S.ctx.vrf] || null;
function cfgRt(target, isEvi) {
  return (S, a, n) => {
    const d = dev(S); const o = target(S); if (!o) return '% VRF not found';
    const kind = (S.__rtk = a[0] || '').toLowerCase(); const val = a[1]; const evpnF = (a[2] || '').toLowerCase() === 'evpn';
    if (!['import', 'export', 'both'].includes(kind) || !val || (a[2] && !evpnF) || a.length > 3) return INV;
    if (val !== 'auto' && !RT_RE.test(val)) return '% Invalid extcommunity format';
    if (isEvi && evpnF) return INV;
    const sets = isEvi ? { imp: 'imp', exp: 'exp' } : evpnF ? { imp: 'eimp', exp: 'eexp' } : { imp: 'imp', exp: 'exp' };
    const tgt = isEvi ? o : o.rt;
    for (const w of kind === 'both' ? ['imp', 'exp'] : [kind === 'import' ? 'imp' : 'exp']) {
      const k = sets[w]; tgt[k] = tgt[k].filter(x => x !== val); if (!n) tgt[k].push(val);
    }
    return '';
  };
}
function cfgRouterOspf(S, a, n) {
  const d = dev(S); const tag = a[0]; if (!tag) return INC; if (a.length > 1 || tag.length > 20) return INV;
  if (n) { if (d.ospf && d.ospf.tag === tag) d.ospf = null; return ''; }
  if (d.ospf && d.ospf.tag !== tag) { /* NX-OS accepte plusieurs instances ; le simulateur n'en gère qu'une */ return `% Ce simulateur gère une seule instance OSPF par commutateur (déjà : ${d.ospf.tag})`; }
  d.ospf = d.ospf || { tag, rid: null, logAdj: false };
  S.mode = 'ospf'; S.ctx = {}; return '';
}
function cfgRouterBgp(S, a, n) {
  const d = dev(S); const v = a[0]; if (!v) return INC; if (a.length > 1) return INV;
  let asn; if (/^\d+$/.test(v)) asn = +v; else if (/^\d+\.\d+$/.test(v)) { const [x, y] = v.split('.').map(Number); asn = x * 65536 + y; } else return INV;
  if (!(asn >= 1 && asn <= 4294967295)) return INV;
  if (n) { if (d.bgp && d.bgp.asn === asn) d.bgp = null; else if (d.bgp) return `% BGP is already running; AS is ${d.bgp.asn}`; return ''; }
  if (d.bgp && d.bgp.asn !== asn) return `% BGP is already running; AS is ${d.bgp.asn}`;
  d.bgp = d.bgp || { asn, rid: null, logNbr: false, nbrs: {}, vrfs: {}, retain: false, l2evpn: false, v4: false };
  S.mode = 'bgp'; S.ctx = {}; return '';
}
function cfgNeighbor(S, a, n) {
  const d = dev(S); const ip = ip2n(a[0]); if (ip == null) return INV;
  let rest = a.slice(1); let ras = null;
  if (rest.length) { if (rest[0].toLowerCase() !== 'remote-as' || !/^\d+$/.test(rest[1] || '') || rest.length > 2) return INV; ras = +rest[1]; }
  if (n) { delete d.bgp.nbrs[ip]; return ''; }
  const nb = d.bgp.nbrs[ip] ||= { ras: null, upd: null, desc: '', shut: false, evpn: null, v4: null };
  if (ras != null) nb.ras = ras;
  S.mode = 'nbr'; S.ctx = { nbr: ip }; return '';
}
const curNbr = S => dev(S).bgp && dev(S).bgp.nbrs[S.ctx.nbr];
function cfgNbrAf(S, a, n) {
  const nb = curNbr(S); const af = a.join(' ').toLowerCase();
  if (af !== 'l2vpn evpn' && af !== 'ipv4 unicast') return INV;
  if (af === 'l2vpn evpn' && !dev(S).evpnOn) return caret(S, 'address-family ' + a.join(' '), 1, '% Invalid parameter detected at \'^\' marker.');
  const k = af === 'l2vpn evpn' ? 'evpn' : 'v4';
  if (n) { nb[k] = null; return ''; }
  nb[k] = nb[k] || { sc: false, sce: false, rrc: false, nhs: false };
  S.mode = 'nbraf'; S.ctx.af = k; return '';
}
const curNbrAf = S => { const nb = curNbr(S); return nb && nb[S.ctx.af]; };
function cfgSendComm(S, a, n) {
  const x = curNbrAf(S); const k = (a[0] || '').toLowerCase();
  if (!k) { x.sc = !n; return ''; }
  if ('extended'.startsWith(k)) { x.sce = !n; return ''; }
  if ('standard'.startsWith(k)) { x.sc = !n; return ''; }
  if ('both'.startsWith(k)) { x.sc = x.sce = !n; return ''; }
  return INV;
}
function cfgBgpVrf(S, a, n) {
  const d = dev(S); const nm = a[0]; if (!nm || a.length > 1) return INV;
  if (n) { delete d.bgp.vrfs[nm]; return ''; }
  d.bgp.vrfs[nm] = d.bgp.vrfs[nm] || { v4: null };
  S.mode = 'bvrf'; S.ctx = { bvrf: nm }; return '';
}
const curBv4 = S => dev(S).bgp.vrfs[S.ctx.bvrf].v4;
function cfgEvi(S, a, n) {
  const d = dev(S); const vni = +a[0]; if (!/^\d+$/.test(a[0] || '') || (a[1] || '').toLowerCase() !== 'l2' || a.length > 2) return INV;
  if (vni < 4096 || vni > 16773119) return '% Invalid number, range is (4096:16773119)';
  if (n) { delete d.evis[vni]; return ''; }
  d.evis[vni] = d.evis[vni] || { rd: null, imp: [], exp: [] };
  S.mode = 'evi'; S.ctx = { evi: vni }; return '';
}
function cfgIpAddr(S, a, n) {
  const ifs = curIfs(S);
  if (n) { for (const i of ifs) { if (a.some(x => x.toLowerCase() === 'secondary')) { const q = parseIpLen(a); i.sec = q ? i.sec.filter(s => s.ip !== q.ip) : []; } else { i.ip = null; i.len = null; i.sec = []; } } return ''; }
  const q = parseIpLen(a); if (!q) return INV;
  const rest = a.slice(q.used).map(x => x.toLowerCase());
  const sec = rest[0] === 'secondary'; if (rest.length > (sec ? 1 : 0)) return INV;
  for (const i of ifs) {
    if ((i.k === 'eth' || i.k === 'po') && i.sw) return NOT_L3(i.name);
    if (i.k === 'nve') return INV;
    if (i.k === 'lo' && q.len !== 32 && false) return INV;
    if (q.len > 32 || (q.len === 32 && i.k !== 'lo')) return '% Invalid ip address';
    if (sec) { if (i.ip == null) return '% Configure primary address before secondary'; if (!i.sec.some(s => s.ip === q.ip)) i.sec.push({ ip: q.ip, len: q.len }); }
    else { i.ip = q.ip; i.len = q.len; }
  }
  return '';
}
function cfgMtu(S, a, n) {
  const v = +a[0]; const ifs = curIfs(S);
  for (const i of ifs) {
    if (n) { i.mtu = 1500; continue; }
    if (!/^\d+$/.test(a[0] || '')) return INV;
    const lo = i.k === 'vlan' ? 64 : 576;
    if (v < lo || v > 9216) return `ERROR: ${i.name}: MTU ${v} is out of range (${lo}-9216)`;
    if (i.k === 'eth' && i.sw && v !== 1500 && v !== 9216) return `ERROR: ${i.name}: Cannot configure port MTU on Peer-Link/L2 port, only system jumbomtu (9216) or 1500 allowed`;
    i.mtu = v;
  }
  return '';
}
function cfgIpRouterOspf(S, a, n) {
  const d = dev(S); const ifs = curIfs(S);
  if (n) { for (const i of ifs) i.ospf = null; return ''; }
  if (!a[0] || (a[1] || '').toLowerCase() !== 'area' || !a[2] || a.length > 3) return INV;
  const ar = areaOf(a[2]); if (!ar) return INV;
  for (const i of ifs) { if ((i.k === 'eth' || i.k === 'po') && i.sw) return NOT_L3(i.name); i.ospf = { tag: a[0], area: ar }; }
  return '';
}
function cfgVrfMember(S, a, n) {
  const ifs = curIfs(S); const nm = a[0]; if (!n && (!nm || a.length > 1)) return INV;
  const out = [];
  for (const i of ifs) {
    if ((i.k === 'eth' || i.k === 'po') && i.sw) return NOT_L3(i.name);
    const target = n ? 'default' : nm;
    if (i.vrf === target) continue;
    if (i.ip != null || i.ospf) out.push(`Warning: Deleted all L3 config on interface ${i.name}`);
    i.vrf = target; i.ip = null; i.len = null; i.sec = []; i.ospf = null; i.p2p = false;
  }
  return out.join('\n');
}
function cfgSwitchport(S, a, n) {
  for (const i of curIfs(S)) {
    if (i.k !== 'eth' && i.k !== 'po') return INV;
    if (n) { if (i.sw) { i.sw = false; i.mode = 'access'; i.acc = 1; i.allowed = null; } }
    else if (!i.sw) { i.sw = true; i.ip = null; i.len = null; i.sec = []; i.ospf = null; i.p2p = false; i.vrf = 'default'; }
  }
  return '';
}
function cfgSwMode(S, a, n) {
  const m = (a[0] || '').toLowerCase(); const mode = 'access'.startsWith(m) && m ? 'access' : 'trunk'.startsWith(m) && m ? 'trunk' : null;
  if (!n && !mode) return INV;
  for (const i of curIfs(S)) { if (!i.sw) return `ERROR: ${i.name}: requested config change not allowed`; i.mode = n ? 'access' : mode; }
  return '';
}
function cfgAccVlan(S, a, n) {
  const v = +a[0]; if (!n && !(v >= 1 && v <= 4094)) return INV;
  for (const i of curIfs(S)) { if (!i.sw) return `ERROR: ${i.name}: requested config change not allowed`; i.acc = n ? 1 : v; }
  return '';
}
function cfgTrunkAllowed(S, a, n) {
  const k = (a[0] || '').toLowerCase();
  for (const i of curIfs(S)) {
    if (!i.sw) return `ERROR: ${i.name}: requested config change not allowed`;
    if (n || k === 'all') { i.allowed = null; continue; }
    if (k === 'none') { i.allowed = []; continue; }
    if (k === 'add' || k === 'remove' || k === 'except') {
      const l = rangeList(a.slice(1).join('')); if (!l) return INV;
      const cur = i.allowed == null ? Array.from({ length: 4094 }, (_, j) => j + 1) : i.allowed;
      i.allowed = k === 'add' ? uniq([...cur, ...l]).sort((x, y) => x - y) : k === 'remove' ? cur.filter(x => !l.includes(x)) : Array.from({ length: 4094 }, (_, j) => j + 1).filter(x => !l.includes(x));
      if (i.allowed.length === 4094) i.allowed = null;
      continue;
    }
    const l = rangeList(a.join('')); if (!l) return INV; i.allowed = l;
  }
  return '';
}
function cfgChannelGroup(S, a, n) {
  const d = dev(S);
  for (const i of curIfs(S)) {
    if (i.k !== 'eth') return INV;
    if (n) { i.cg = null; i.cgm = null; continue; }
    const g = +a[0]; if (!(g >= 1 && g <= 4096)) return INV;
    let m = 'on';
    if (a[1]) { if ((a[1] || '').toLowerCase() !== 'mode' || !['active', 'passive', 'on'].includes((a[2] || '').toLowerCase())) return INV; m = a[2].toLowerCase(); }
    if ((m === 'active' || m === 'passive') && !feat(d, 'lacp')) return 'ERROR: LACP feature is not enabled. Please enable "feature lacp" first';
    const po = getIf(d, 'port-channel' + g);
    if (!po) { const p = ensureIf(d, 'port-channel' + g); p.sw = i.sw; p.mode = i.mode; p.acc = i.acc; p.allowed = i.allowed; p.shut = false; }
    else if (po.sw !== i.sw) return `ERROR: ${i.name}: Cannot add port to channel-group ${g}: port mode mismatch (L2/L3)`;
    i.cg = g; i.cgm = m;
  }
  return '';
}
function cfgVpcIf(S, a, n) {
  for (const i of curIfs(S)) {
    if (i.k !== 'po') return 'ERROR: vPC can be configured only on port-channel interfaces';
    const k = (a[0] || '').toLowerCase();
    if (k && 'peer-link'.startsWith(k)) { if (n) { i.peerLink = false; continue; } if (!i.sw || i.mode !== 'trunk') return 'ERROR: Peer-link must be configured as a switchport trunk'; i.peerLink = true; continue; }
    if (n) { i.vpc = null; continue; }
    const v = +a[0]; if (!(v >= 1 && v <= 4096)) return INV; i.vpc = v;
  }
  return '';
}
function cfgVpcDomain(S, a, n) {
  const d = dev(S); const v = +a[0]; if (!(v >= 1 && v <= 1000) || a.length > 1) return INV;
  if (n) { d.vpc = null; return ''; }
  if (d.vpc && d.vpc.dom !== v) return `ERROR: vPC domain ${d.vpc.dom} already configured. Remove it before configuring a new domain`;
  d.vpc = d.vpc || { dom: v, ka: null, peerSwitch: false, peerGw: false, arpSync: false, prio: null, delay: null };
  S.mode = 'vpcd'; S.ctx = {}; return '';
}
function cfgKeepalive(S, a, n) {
  const d = dev(S); if (n) { d.vpc.ka = null; return ''; }
  const o = { dst: null, src: null, vrf: 'management' };
  for (let k = 0; k < a.length; k++) {
    const w = a[k].toLowerCase();
    if (w === 'destination') o.dst = ip2n(a[++k]); else if (w === 'source') o.src = ip2n(a[++k]); else if (w === 'vrf') o.vrf = a[++k]; else return INV;
  }
  if (o.dst == null) return '% Incomplete command';
  d.vpc.ka = o;
  return o.vrf === 'management' ? '' : '';
}
function cfgMember(S, a, n) {
  const d = dev(S), nv = getIf(d, 'nve1').nve; const vni = +a[0];
  if (!/^\d+$/.test(a[0] || '') || vni < 4096 || vni > 16773119) return INV;
  const assoc = (a[1] || '').toLowerCase(); if (a[1] && !'associate-vrf'.startsWith(assoc)) return INV;
  if (n) { delete nv.members[vni]; return ''; }
  if (!nv.members[vni]) nv.members[vni] = { ir: false, mcast: null, sa: false, l3: !!a[1] };
  else if (nv.members[vni].l3 !== !!a[1]) return `ERROR: VNI ${vni} is already configured ${nv.members[vni].l3 ? 'as L3 VNI' : 'as L2 VNI'}`;
  S.mode = 'nvevni'; S.ctx.vni = vni; return '';
}
const curMember = S => getIf(dev(S), 'nve1').nve.members[S.ctx.vni];

// Graceful Insertion and Removal : isole le commutateur (OSPF en coût maximal, BGP sans annonce) avant une intervention
function cfgMaint(S, n) {
  const d = dev(S);
  if (!n && d.maint) return 'System is already in maintenance mode.';
  if (n && !d.maint) return 'System is already in normal mode.';
  const lines = [];
  if (d.bgp) lines.push(`router bgp ${d.bgp.asn}`, '  isolate');
  if (d.ospf) lines.push(`router ospf ${d.ospf.tag}`, '  isolate');
  const verb = n ? 'normal' : 'maintenance';
  S.pending = ans => {
    if (!/^y(es)?$/i.test(ans)) return 'Operation aborted.';
    d.maint = !n; S.L.ev.push({ t: 'maint', dev: d.name, on: !n });
    if (!S.L.quiet) { compute(S.L); logDiff(S.L); }
    return [n ? 'Generating before_maintenance snapshot... done' : 'Generating before_maintenance snapshot before going into maintenance mode', '', 'Starting to apply commands...', '', ...lines.map(l => (n ? 'Applying : ' + l.replace('isolate', 'no isolate') : 'Applying : ' + l)), '', `${n ? 'Normal' : 'Maintenance'} mode operation successful.`].join('\n');
  };
  return { ask: `Following configuration will be applied:\n\n${lines.map(l => n ? l.replace('isolate', 'no isolate') : l).join('\n')}\n\n${n ? '' : 'NOTE: If you have vPC configured, please ensure that vPC peer switch is in normal mode before putting this switch into maintenance mode.\n\n'}Do you want to continue (yes/no)? [no] `, out: '' };
}
const SHUT = (S, a, n) => { for (const i of curIfs(S)) i.shut = !n; return ''; };
const DESC = (S, a, n) => { for (const i of curIfs(S)) i.desc = n ? '' : a.join(' ').slice(0, 254); return ''; };
const X = (m) => S => { S.mode = m; return ''; };
const EXIT = S => { const p = PARENT[S.mode]; if (!p) { S.mode = 'exec'; S.ctx = {}; } else leaveTo(S, p); return ''; };
const END = S => { S.mode = 'exec'; S.ctx = {}; return ''; };
const ACCEPT = () => '';

const CFG = {
  conf: [
    C_('hostname', (S, a, n) => { const d = dev(S); if (n) { d.host = 'switch'; return ''; } if (!/^[A-Za-z][\w.-]{0,62}$/.test(a[0] || '') || a.length > 1) return INV; d.host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('switchname', (S, a) => { const d = dev(S); if (!a[0]) return INV; d.host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('feature ospf', cfgFeature('ospf')),
    C_('feature bgp', cfgFeature('bgp')),
    C_('feature pim', cfgFeature('pim')),
    C_('feature interface-vlan', cfgFeature('interface-vlan')),
    C_('feature vn-segment-vlan-based', cfgFeature('vn-segment-vlan-based')),
    C_('feature lacp', cfgFeature('lacp')),
    C_('feature vpc', cfgFeature('vpc')),
    C_('feature nv overlay', cfgFeature('nv overlay')),
    C_('feature fabric forwarding', cfgFeature('fabric forwarding')),
    C_('nv overlay evpn', (S, a, n) => { dev(S).evpnOn = !n; return ''; }),
    C_('fabric forwarding anycast-gateway-mac', (S, a, n) => { const d = dev(S); if (n) { d.agwMac = null; return ''; } const m = normMac(a[0]); if (!m || a.length > 1 || !macOk(m)) return '% Invalid MAC address'; if (/^0000\.0000\.0000$|^ffff\.ffff\.ffff$/.test(m) || (parseInt(m[1], 16) & 1)) return 'ERROR: Invalid anycast gateway MAC: multicast or reserved address'; d.agwMac = m; return ''; }, { rest: 1, ph: 'E.E.E', need: 'fabric forwarding' }),
    C_('vlan', cfgVlan, { rest: 1, ph: '<1-4094>' }),
    C_('vrf context', cfgVrfCtx, { rest: 1, ph: 'WORD' }),
    C_('interface', cfgInterface, { rest: 1, ph: '<interface>' }),
    C_('router ospf', cfgRouterOspf, { rest: 1, ph: 'WORD', need: 'ospf' }),
    C_('router bgp', cfgRouterBgp, { rest: 1, ph: '<1-4294967295>', need: 'bgp' }),
    C_('evpn', (S, a, n) => { if (n) { dev(S).evis = {}; return ''; } S.mode = 'evpn'; S.ctx = {}; return ''; }, { evpn: 1 }),
    C_('route-map', (S, a, n) => {
      const d = dev(S); const nm = a[0]; const act = (a[1] || 'permit').toLowerCase(); const seq = a[2] ? +a[2] : 10;
      if (!nm || !['permit', 'deny'].includes(act) || !(seq >= 0 && seq <= 65535)) return INV;
      if (n) { if (a[1]) d.rmaps[nm] = (d.rmaps[nm] || []).filter(e => e.seq !== seq); else delete d.rmaps[nm]; if (d.rmaps[nm] && !d.rmaps[nm].length) delete d.rmaps[nm]; return ''; }
      const l = d.rmaps[nm] ||= []; let e = l.find(x => x.seq === seq); if (!e) { e = { act, seq, match: [], set: [] }; l.push(e); l.sort((x, y) => x.seq - y.seq); } else e.act = act;
      S.mode = 'rmap'; S.ctx = { rmap: nm, seq }; return '';
    }, { rest: 1, ph: 'WORD [permit|deny] [<0-65535>]' }),
    C_('vpc domain', cfgVpcDomain, { rest: 1, ph: '<1-1000>', need: 'vpc' }),
    C_('ip route', (S, a, n) => {
      const d = dev(S); const q = parseIpLen(a); if (!q) return INV; const nh = ip2n(a[q.used]); if (nh == null || a.length > q.used + 1) return INV;
      const p = netOf(q.ip, q.len); d.statics = d.statics.filter(s => !(s.p === p && s.len === q.len && s.nh === nh)); if (!n) d.statics.push({ p, len: q.len, nh }); return '';
    }, { rest: 1, ph: 'A.B.C.D/LEN A.B.C.D' }),
    C_('ip pim rp-address', (S, a, n) => {
      const d = dev(S); const ip = ip2n(a[0]); if (ip == null) return INV; let grp = '224.0.0.0/4';
      if (a[1]) { if (a[1].toLowerCase() !== 'group-list' || !parsePfx(a[2])) return INV; grp = a[2]; }
      d.pim.rp = d.pim.rp.filter(r => r.ip !== ip); if (!n) d.pim.rp.push({ ip, grp }); return '';
    }, { rest: 1, ph: 'A.B.C.D [group-list A.B.C.D/LEN]', need: 'pim' }),
    C_('l2rib dup-host-mac-detection', (S, a, n) => { const d = dev(S); if (n) { d.dup = { n: 5, t: 180 }; return ''; } const x = +a[0], t = +a[1]; if (!(x >= 2 && x <= 1000) || !(t >= 2 && t <= 36000)) return INV; d.dup = { n: x, t }; return ''; }, { rest: 1, ph: '<2-1000> <2-36000>' }),
    C_('system mode maintenance', (S, a, n) => cfgMaint(S, n)),
    C_('system jumbomtu', (S, a) => (+a[0] === 9216 ? '' : INV), { rest: 1, ph: '<1500-9216>' }),
    C_('end', END), C_('exit', EXIT),
  ],
  if: [
    C_('description', DESC, { rest: 1, ph: 'LINE' }),
    C_('shutdown', SHUT),
    C_('switchport', cfgSwitchport, { ifk: ['eth', 'po'] }),
    C_('switchport mode', cfgSwMode, { rest: 1, sub: [['access', 'Port mode access'], ['trunk', 'Port mode trunk']], ifk: ['eth', 'po'] }),
    C_('switchport access vlan', cfgAccVlan, { rest: 1, ph: '<1-4094>', ifk: ['eth', 'po'] }),
    C_('switchport trunk allowed vlan', cfgTrunkAllowed, { rest: 1, ph: 'WORD|add|remove|all|none', ifk: ['eth', 'po'] }),
    C_('mtu', cfgMtu, { rest: 1, ph: '<576-9216>' }),
    C_('ip address', cfgIpAddr, { rest: 1, ph: 'A.B.C.D/LEN [secondary]' }),
    C_('ip router ospf', cfgIpRouterOspf, { rest: 1, ph: 'WORD area A.B.C.D', need: 'ospf' }),
    C_('ip ospf network', (S, a, n) => { const k = (a[0] || '').toLowerCase(); if (!n && !('point-to-point'.startsWith(k) && k.length > 1) && !('broadcast'.startsWith(k) && k)) return INV; for (const i of curIfs(S)) i.p2p = !n && 'point-to-point'.startsWith(k) && k.length > 1; return ''; }, { rest: 1, sub: [['point-to-point', 'Specify OSPF point-to-point network'], ['broadcast', 'Specify OSPF broadcast multi-access network']], need: 'ospf' }),
    C_('ip ospf cost', (S, a, n) => { const v = +a[0]; if (!n && !(v >= 1 && v <= 65535)) return INV; return ''; }, { rest: 1, ph: '<1-65535>', need: 'ospf' }),
    C_('ip pim sparse-mode', (S, a, n) => { for (const i of curIfs(S)) i.pim = !n; return ''; }, { need: 'pim' }),
    C_('ip redirects', ACCEPT), C_('ipv6 redirects', ACCEPT),
    C_('ip forward', (S, a, n) => { for (const i of curIfs(S)) { if (i.k !== 'vlan') return INV; i.ipfwd = !n; } return ''; }, { ifk: ['vlan'] }),
    C_('vrf member', cfgVrfMember, { rest: 1, ph: 'WORD' }),
    C_('fabric forwarding mode anycast-gateway', (S, a, n) => { for (const i of curIfs(S)) { if (i.k !== 'vlan') return INV; i.agw = !n; } return ''; }, { need: 'fabric forwarding', ifk: ['vlan'] }),
    C_('channel-group', cfgChannelGroup, { rest: 1, ph: '<1-4096> [mode active|passive|on]', ifk: ['eth'] }),
    C_('vpc', cfgVpcIf, { rest: 1, ph: '<1-4096>|peer-link', need: 'vpc', ifk: ['po'] }),
    C_('spanning-tree port type', (S, a) => (/^(edge|network|normal)$/.test(a[0] || '') && (!a[1] || a[1] === 'trunk') ? '' : INV), { rest: 1, sub: [['edge', 'Consider the interface as edge port (enable portfast)'], ['network', 'Consider the interface as inter-switch link']], ifk: ['eth', 'po'] }),
    C_('speed', (S, a) => (/^(auto|1000|10000|25000|40000|100000)$/.test(a[0] || '') ? '' : INV), { rest: 1, ph: 'auto|1000|10000|25000|40000|100000', ifk: ['eth'] }),
    C_('end', END), C_('exit', EXIT),
  ],
  nve: [
    C_('description', DESC, { rest: 1, ph: 'LINE' }),
    C_('shutdown', SHUT),
    C_('source-interface', (S, a, n) => { const nv = getIf(dev(S), 'nve1').nve; if (n) { nv.src = null; return ''; } const p = parseIfs(a); if (!p || p.names.length !== 1 || kindOf(p.names[0]) !== 'lo') return 'ERROR: Source interface must be a loopback interface'; if (!getIf(dev(S), p.names[0])) return `ERROR: Interface ${p.names[0]} does not exist`; nv.src = p.names[0]; return ''; }, { rest: 1, ph: 'loopback<0-1023>' }),
    C_('host-reachability protocol bgp', (S, a, n) => { const d = dev(S); if (!n && !d.evpnOn) return 'ERROR: Please configure "nv overlay evpn" first'; getIf(d, 'nve1').nve.hr = !n; return ''; }),
    C_('member vni', cfgMember, { rest: 1, ph: '<4096-16773119> [associate-vrf]' }),
    C_('advertise virtual-rmac', ACCEPT),
    C_('global suppress-arp', ACCEPT),
    C_('end', END), C_('exit', EXIT),
  ],
  nvevni: [
    C_('ingress-replication protocol bgp', (S, a, n) => { const m = curMember(S); if (m.l3) return 'ERROR: Ingress-replication is not supported on L3 VNI'; if (!n && m.mcast) return 'ERROR: Please remove mcast-group configuration first'; m.ir = !n; return ''; }),
    C_('mcast-group', (S, a, n) => { const m = curMember(S); if (n) { m.mcast = null; return ''; } const g = ip2n(a[0]); if (g == null || (g >>> 28) !== 14) return '% Invalid multicast group address'; if (m.ir) return 'ERROR: Please remove ingress-replication configuration first'; m.mcast = a[0]; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
    C_('suppress-arp', (S, a, n) => { const m = curMember(S); if (m.l3) return INV; m.sa = !n; return ''; }),
    C_('end', END), C_('exit', EXIT),
  ],
  vlan: [
    C_('name', (S, a, n) => { const d = dev(S); for (const v of S.ctx.vlans) d.vlans[v].name = n ? 'VLAN' + String(v).padStart(4, '0') : (a[0] || '').slice(0, 32); return n || a[0] ? '' : INV; }, { rest: 1, ph: 'WORD' }),
    C_('vn-segment', cfgVnSeg, { rest: 1, ph: '<4096-16773119>', need: 'vn-segment-vlan-based' }),
    C_('end', END), C_('exit', EXIT),
  ],
  vrf: [
    C_('vni', (S, a, n) => { const v = curVrf(S); if (!v) return 'ERROR: Cannot configure VNI for this VRF'; if (n) { v.vni = null; return ''; } const x = +a[0]; if (!(x >= 4096 && x <= 16773119)) return '% Invalid number, range is (4096:16773119)'; v.vni = x; return ''; }, { rest: 1, ph: '<4096-16773119>' }),
    C_('rd', (S, a, n) => { const v = curVrf(S); if (!v) return INV; if (n) { v.rd = null; return ''; } if (a[0] !== 'auto' && !RT_RE.test(a[0] || '')) return '% Invalid route distinguisher'; v.rd = a[0]; return ''; }, { rest: 1, ph: 'auto|ASN:NN|A.B.C.D:NN' }),
    C_('ip route', (S, a, n) => { const v = curVrf(S); if (!v) return INV; const q = parseIpLen(a); if (!q) return INV; const nh = ip2n(a[q.used]); if (nh == null) return INV; const p = netOf(q.ip, q.len); v.routes = v.routes.filter(s => !(s.p === p && s.len === q.len && s.nh === nh)); if (!n) v.routes.push({ p, len: q.len, nh }); return ''; }, { rest: 1, ph: 'A.B.C.D/LEN A.B.C.D' }),
    C_('address-family ipv4 unicast', (S, a, n) => { const v = curVrf(S); if (!v) return INV; if (n) { v.af4 = false; v.rt = { imp: [], exp: [], eimp: [], eexp: [] }; return ''; } v.af4 = true; S.mode = 'vrfaf'; return ''; }),
    C_('end', END), C_('exit', EXIT),
  ],
  vrfaf: [
    C_('route-target', cfgRt(S => curVrf(S), false), { rest: 1, ph: 'import|export|both auto|ASN:NN [evpn]' }),
    C_('end', END), C_('exit', EXIT),
  ],
  ospf: [
    C_('router-id', (S, a, n) => { const d = dev(S); if (n) { d.ospf.rid = null; return ''; } const v = ip2n(a[0]); if (v == null || a.length > 1) return INV; d.ospf.rid = v; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
    C_('log-adjacency-changes', (S, a, n) => { dev(S).ospf.logAdj = !n; return ''; }, { rest: 1, sub: [['detail', 'Log all state changes']] }),
    C_('auto-cost reference-bandwidth', (S, a) => (/^\d+$/.test(a[0] || '') ? '' : INV), { rest: 1, ph: '<1-4000000>' }),
    C_('end', END), C_('exit', EXIT),
  ],
  bgp: [
    C_('router-id', (S, a, n) => { const d = dev(S); if (n) { d.bgp.rid = null; return ''; } const v = ip2n(a[0]); if (v == null || a.length > 1) return INV; d.bgp.rid = v; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
    C_('log-neighbor-changes', (S, a, n) => { dev(S).bgp.logNbr = !n; return ''; }),
    C_('address-family l2vpn evpn', (S, a, n) => { const d = dev(S); if (!d.evpnOn) return caret(S, 'address-family l2vpn evpn', 1, '% Invalid parameter detected at \'^\' marker.'); d.bgp.l2evpn = !n; if (!n) { S.mode = 'bgpaf'; S.ctx.gaf = 'evpn'; } return ''; }),
    C_('address-family ipv4 unicast', (S, a, n) => { dev(S).bgp.v4 = !n; if (!n) { S.mode = 'bgpaf'; S.ctx.gaf = 'v4'; } return ''; }),
    C_('neighbor', cfgNeighbor, { rest: 1, ph: 'A.B.C.D [remote-as <1-4294967295>]' }),
    C_('vrf', cfgBgpVrf, { rest: 1, ph: 'WORD' }),
    C_('end', END), C_('exit', EXIT),
  ],
  bgpaf: [
    C_('retain route-target all', (S, a, n) => { dev(S).bgp.retain = !n; return ''; }),
    C_('maximum-paths', (S, a) => (+a[0] >= 1 && +a[0] <= 64 ? '' : INV), { rest: 1, ph: '<1-64>' }),
    C_('end', END), C_('exit', EXIT),
  ],
  nbr: [
    C_('remote-as', (S, a, n) => { const nb = curNbr(S); if (n) { nb.ras = null; return ''; } const v = +a[0]; if (!(v >= 1 && v <= 4294967295) || a.length > 1) return INV; nb.ras = v; return ''; }, { rest: 1, ph: '<1-4294967295>' }),
    C_('update-source', (S, a, n) => { const nb = curNbr(S); if (n) { nb.upd = null; return ''; } const p = parseIfs(a); if (!p || p.names.length !== 1) return INV; nb.upd = p.names[0]; return ''; }, { rest: 1, ph: '<interface>' }),
    C_('description', (S, a, n) => { curNbr(S).desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }),
    C_('shutdown', (S, a, n) => { curNbr(S).shut = !n; return ''; }),
    C_('address-family', cfgNbrAf, { rest: 1, sub: [['l2vpn', 'Configure L2VPN address family'], ['ipv4', 'Configure IPv4 address family']] }),
    C_('end', END), C_('exit', EXIT),
  ],
  nbraf: [
    C_('send-community', cfgSendComm, { rest: 1, sub: [['extended', 'Send Extended Community attribute'], ['standard', 'Send Standard Community attribute'], ['both', 'Send Standard and Extended Community attributes']] }),
    C_('route-reflector-client', (S, a, n) => { curNbrAf(S).rrc = !n; return ''; }),
    C_('next-hop-self', (S, a, n) => { curNbrAf(S).nhs = !n; return ''; }),
    C_('end', END), C_('exit', EXIT),
  ],
  bvrf: [
    C_('address-family ipv4 unicast', (S, a, n) => { const v = dev(S).bgp.vrfs[S.ctx.bvrf]; if (n) { v.v4 = null; return ''; } v.v4 = v.v4 || { adv: false, nets: [], redist: {}, mp: 1 }; S.mode = 'bvrfaf'; return ''; }),
    C_('end', END), C_('exit', EXIT),
  ],
  bvrfaf: [
    C_('advertise l2vpn evpn', (S, a, n) => { curBv4(S).adv = !n; return ''; }),
    C_('network', (S, a, n) => { const v = curBv4(S); const q = parseIpLen(a); if (!q || a.length > q.used) return INV; const p = netOf(q.ip, q.len); v.nets = v.nets.filter(x => !(x.p === p && x.len === q.len)); if (!n) v.nets.push({ p, len: q.len }); return ''; }, { rest: 1, ph: 'A.B.C.D/LEN' }),
    C_('redistribute direct route-map', (S, a, n) => { const v = curBv4(S); if (n) { delete v.redist.direct; return ''; } if (!a[0] || a.length > 1) return INV; v.redist.direct = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('redistribute static route-map', (S, a, n) => { const v = curBv4(S); if (n) { delete v.redist.static; return ''; } if (!a[0] || a.length > 1) return INV; v.redist.static = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('maximum-paths', (S, a) => { const v = curBv4(S); const x = +a[0]; if (!(x >= 1 && x <= 64)) return INV; v.mp = x; return ''; }, { rest: 1, ph: '<1-64>' }),
    C_('end', END), C_('exit', EXIT),
  ],
  evpn: [
    C_('vni', cfgEvi, { rest: 1, ph: '<4096-16773119> l2' }),
    C_('end', END), C_('exit', EXIT),
  ],
  evi: [
    C_('rd', (S, a, n) => { const e = dev(S).evis[S.ctx.evi]; if (n) { e.rd = null; return ''; } if (a[0] !== 'auto' && !RT_RE.test(a[0] || '')) return '% Invalid route distinguisher'; e.rd = a[0]; return ''; }, { rest: 1, ph: 'auto|ASN:NN|A.B.C.D:NN' }),
    C_('route-target', cfgRt(S => dev(S).evis[S.ctx.evi], true), { rest: 1, ph: 'import|export|both auto|ASN:NN' }),
    C_('end', END), C_('exit', EXIT),
  ],
  rmap: [
    C_('match tag', (S, a, n) => { const e = (dev(S).rmaps[S.ctx.rmap] || []).find(x => x.seq === S.ctx.seq); if (!e) return INV; e.match = n ? [] : ['tag ' + a.join(' ')]; return ''; }, { rest: 1, ph: '<0-4294967295>' }),
    C_('set tag', (S, a, n) => { const e = (dev(S).rmaps[S.ctx.rmap] || []).find(x => x.seq === S.ctx.seq); if (!e) return INV; e.set = n ? [] : ['tag ' + a.join(' ')]; return ''; }, { rest: 1, ph: '<0-4294967295>' }),
    C_('end', END), C_('exit', EXIT),
  ],
  vpcd: [
    C_('peer-keepalive', cfgKeepalive, { rest: 1, ph: 'destination A.B.C.D [source A.B.C.D] [vrf WORD]' }),
    C_('peer-switch', (S, a, n) => { dev(S).vpc.peerSwitch = !n; return ''; }),
    C_('peer-gateway', (S, a, n) => { dev(S).vpc.peerGw = !n; return ''; }),
    C_('ip arp synchronize', (S, a, n) => { dev(S).vpc.arpSync = !n; return ''; }),
    C_('role priority', (S, a, n) => { const v = +a[0]; if (n) { dev(S).vpc.prio = null; return ''; } if (!(v >= 1 && v <= 65535)) return INV; dev(S).vpc.prio = v; return ''; }, { rest: 1, ph: '<1-65535>' }),
    C_('delay restore', (S, a, n) => { const v = +a[0]; if (n) { dev(S).vpc.delay = null; return ''; } if (!(v >= 1 && v <= 3600)) return INV; dev(S).vpc.delay = v; return ''; }, { rest: 1, ph: '<1-3600>' }),
    C_('auto-recovery', ACCEPT),
    C_('end', END), C_('exit', EXIT),
  ],
};

// ---------------------------------------------------------------------- running-config
const FEAT_ORDER = ['ospf', 'bgp', 'pim', 'fabric forwarding', 'interface-vlan', 'vn-segment-vlan-based', 'lacp', 'vpc', 'nv overlay'];
function ifOrder(a, b) {
  const rk = n => ({ vlan: 0, po: 1, nve: 2, eth: 3, mgmt: 4, lo: 5 })[kindOf(n)] ?? 6;
  const num = n => (n.match(/\d+/g) || []).map(Number);
  return rk(a) - rk(b) || (num(a)[0] || 0) - (num(b)[0] || 0) || (num(a)[1] || 0) - (num(b)[1] || 0);
}
function ifLines(d, i) {
  const o = [];
  if (i.desc) o.push('  description ' + i.desc);
  if (i.k === 'nve') {
    if (!i.shut) o.push('  no shutdown');
    if (i.nve.hr) o.push('  host-reachability protocol bgp');
    if (i.nve.src) o.push('  source-interface ' + i.nve.src);
    for (const v of Object.keys(i.nve.members).map(Number).sort((x, y) => x - y)) {
      const m = i.nve.members[v];
      o.push('  member vni ' + v + (m.l3 ? ' associate-vrf' : ''));
      if (m.sa) o.push('    suppress-arp');
      if (m.ir) o.push('    ingress-replication protocol bgp');
      if (m.mcast) o.push('    mcast-group ' + m.mcast);
    }
    return o;
  }
  if (i.k === 'eth' || i.k === 'po') {
    if (i.sw) {
      if (i.mode === 'trunk') o.push('  switchport mode trunk');
      if (i.mode === 'access' && i.acc !== 1) o.push('  switchport access vlan ' + i.acc);
      if (i.mode === 'trunk' && i.allowed != null) o.push('  switchport trunk allowed vlan ' + (i.allowed.length ? compress(i.allowed) : 'none'));
    } else o.push('  no switchport');
    if (i.k === 'po' && i.peerLink) o.push('  vpc peer-link');
    if (i.k === 'po' && i.vpc != null) o.push('  vpc ' + i.vpc);
  }
  if (i.k !== 'lo' && i.k !== 'mgmt' && i.mtu !== 1500) o.push('  mtu ' + i.mtu);
  if (i.k === 'eth' && i.cg != null) o.push('  channel-group ' + i.cg + (i.cgm && i.cgm !== 'on' ? ' mode ' + i.cgm : ''));
  if (i.vrf !== 'default') o.push('  vrf member ' + i.vrf);
  if (i.k === 'vlan' && i.ipfwd) o.push('  ip forward');
  if (i.ip != null) o.push('  ip address ' + n2ip(i.ip) + '/' + i.len);
  for (const s of i.sec) o.push('  ip address ' + n2ip(s.ip) + '/' + s.len + ' secondary');
  if (i.p2p) o.push('  ip ospf network point-to-point');
  if (i.ospf) o.push('  ip router ospf ' + i.ospf.tag + ' area ' + i.ospf.area);
  if (i.pim) o.push('  ip pim sparse-mode');
  if (i.agw) o.push('  fabric forwarding mode anycast-gateway');
  if ((i.k === 'eth' || i.k === 'vlan' || i.k === 'po') && !i.shut) o.push('  no shutdown');
  return o;
}
const rtLines = (pre, imp, exp, suffix) => {
  const o = []; const both = imp.filter(x => exp.includes(x));
  for (const x of both) o.push(`${pre}route-target both ${x}${suffix}`);
  for (const x of imp.filter(x => !both.includes(x))) o.push(`${pre}route-target import ${x}${suffix}`);
  for (const x of exp.filter(x => !both.includes(x))) o.push(`${pre}route-target export ${x}${suffix}`);
  return o;
};
function runBlocks(L, d) {
  const B = [];
  const g = ['version 10.4(3) Bios:version 05.51', 'hostname ' + d.host];
  if (d.evpnOn) g.push('nv overlay evpn');
  for (const f of FEAT_ORDER) if (feat(d, f)) g.push('feature ' + f);
  B.push({ k: 'global', l: g });
  const g2 = [];
  if (d.agwMac) g2.push('fabric forwarding anycast-gateway-mac ' + d.agwMac);
  for (const r of d.pim.rp) g2.push(`ip pim rp-address ${n2ip(r.ip)} group-list ${r.grp}`);
  for (const s of d.statics) g2.push(`ip route ${n2ip(s.p)}/${s.len} ${n2ip(s.nh)}`);
  if (d.dup.n !== 5 || d.dup.t !== 180) g2.push(`l2rib dup-host-mac-detection ${d.dup.n} ${d.dup.t}`);
  g2.push('vlan ' + compress(Object.keys(d.vlans).map(Number)));
  B.push({ k: 'global', l: g2 });
  for (const v of Object.keys(d.vlans).map(Number).sort((x, y) => x - y)) {
    const x = d.vlans[v]; if (v === 1) continue;
    const l = ['vlan ' + v]; if (x.name !== 'VLAN' + String(v).padStart(4, '0')) l.push('  name ' + x.name); if (x.vni) l.push('  vn-segment ' + x.vni);
    if (l.length > 1) B.push({ k: 'vlan', l });
  }
  for (const [nm, es] of Object.entries(d.rmaps)) for (const e of es) B.push({ k: 'rmap', l: [`route-map ${nm} ${e.act} ${e.seq}`, ...e.match.map(m => '  match ' + m), ...e.set.map(m => '  set ' + m)] });
  for (const [nm, v] of Object.entries(d.vrfDefs)) {
    const l = ['vrf context ' + nm];
    if (v.vni) l.push('  vni ' + v.vni);
    for (const r of v.routes) l.push(`  ip route ${n2ip(r.p)}/${r.len} ${n2ip(r.nh)}`);
    if (v.rd) l.push('  rd ' + v.rd);
    if (v.af4) { l.push('  address-family ipv4 unicast'); l.push(...rtLines('    ', v.rt.imp, v.rt.exp, ''), ...rtLines('    ', v.rt.eimp, v.rt.eexp, ' evpn')); }
    B.push({ k: 'vrf', l });
  }
  B.push({ k: 'vrf', l: ['vrf context management'] });
  if (d.vpc) {
    const v = d.vpc, l = ['vpc domain ' + v.dom];
    if (v.peerSwitch) l.push('  peer-switch'); if (v.prio != null) l.push('  role priority ' + v.prio);
    if (v.ka) l.push(`  peer-keepalive destination ${n2ip(v.ka.dst)}${v.ka.src != null ? ' source ' + n2ip(v.ka.src) : ''}${v.ka.vrf !== 'management' ? ' vrf ' + v.ka.vrf : ''}`);
    if (v.delay) l.push('  delay restore ' + v.delay);
    if (v.peerGw) l.push('  peer-gateway'); if (v.arpSync) l.push('  ip arp synchronize');
    B.push({ k: 'vpc', l });
  }
  for (const n of Object.keys(d.ifs).sort(ifOrder)) {
    const i = d.ifs[n]; const l = ifLines(d, i);
    if (i.k === 'mgmt') { const m = ['interface mgmt0', '  vrf member management']; if (i.ip != null) m.push('  ip address ' + n2ip(i.ip) + '/' + i.len); B.push({ k: 'if', n, l: m }); continue; }
    B.push({ k: 'if', n, l: ['interface ' + n, ...l] });
  }
  B.push({ k: 'line', l: ['line console', 'line vty'] });
  if (d.ospf) { const l = ['router ospf ' + d.ospf.tag]; if (d.ospf.rid != null) l.push('  router-id ' + n2ip(d.ospf.rid)); if (d.ospf.logAdj) l.push('  log-adjacency-changes'); B.push({ k: 'ospf', l }); }
  if (d.bgp) {
    const b = d.bgp, l = ['router bgp ' + b.asn];
    if (b.rid != null) l.push('  router-id ' + n2ip(b.rid));
    if (b.logNbr) l.push('  log-neighbor-changes');
    if (b.v4) l.push('  address-family ipv4 unicast');
    if (b.l2evpn) { l.push('  address-family l2vpn evpn'); if (b.retain) l.push('    retain route-target all'); }
    for (const ip of Object.keys(b.nbrs).map(Number).sort((x, y) => x - y)) {
      const nb = b.nbrs[ip]; l.push('  neighbor ' + n2ip(ip));
      if (nb.ras != null) l.push('    remote-as ' + nb.ras);
      if (nb.desc) l.push('    description ' + nb.desc);
      if (nb.upd) l.push('    update-source ' + nb.upd);
      if (nb.shut) l.push('    shutdown');
      for (const [k, nm] of [['v4', 'ipv4 unicast'], ['evpn', 'l2vpn evpn']]) {
        const x = nb[k]; if (!x) continue; l.push('    address-family ' + nm);
        if (x.sc && x.sce) { l.push('      send-community'); l.push('      send-community extended'); }
        else if (x.sc) l.push('      send-community'); else if (x.sce) l.push('      send-community extended');
        if (x.rrc) l.push('      route-reflector-client'); if (x.nhs) l.push('      next-hop-self');
      }
    }
    for (const [nm, v] of Object.entries(b.vrfs)) {
      l.push('  vrf ' + nm);
      if (v.v4) { l.push('    address-family ipv4 unicast'); if (v.v4.adv) l.push('      advertise l2vpn evpn'); for (const x of v.v4.nets) l.push(`      network ${n2ip(x.p)}/${x.len}`); for (const [k, rm] of Object.entries(v.v4.redist)) l.push(`      redistribute ${k} route-map ${rm}`); if (v.v4.mp > 1) l.push('      maximum-paths ' + v.v4.mp); }
    }
    B.push({ k: 'bgp', l });
  }
  if (Object.keys(d.evis).length) {
    const l = ['evpn'];
    for (const v of Object.keys(d.evis).map(Number).sort((x, y) => x - y)) {
      const e = d.evis[v]; l.push(`  vni ${v} l2`); if (e.rd) l.push('    rd ' + e.rd);
      for (const x of e.imp) l.push('    route-target import ' + x);
      for (const x of e.exp) l.push('    route-target export ' + x);
    }
    B.push({ k: 'evpn', l });
  }
  return B;
}
function runningText(L, d) { return runBlocks(L, d).map(b => b.l.join('\n')).join('\n\n'); }
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ctime = () => { const t = new Date(); const z = x => String(x).padStart(2, '0'); return `${DAYS[t.getDay()]} ${MON[t.getMonth()]} ${z(t.getDate())} ${z(t.getHours())}:${z(t.getMinutes())}:${z(t.getSeconds())} ${t.getFullYear()}`; };
function showRun(S, a) {
  const L = S.L, d = dev(S); const B = runBlocks(L, d); const w = a.map(x => x.toLowerCase());
  let sel = B;
  if (!w.length) { /* tout */ }
  else if ('interface'.startsWith(w[0])) { const p = parseIfs(a.slice(1)); if (!p) return INV; sel = B.filter(b => b.k === 'if' && p.names.includes(b.n)); if (!sel.length) return `ERROR: Interface ${p.names[0]} does not exist`; }
  else if (w[0] === 'bgp') sel = [{ l: feat(d, 'bgp') ? ['feature bgp'] : [] }, ...B.filter(b => b.k === 'bgp')];
  else if (w[0] === 'ospf') sel = [{ l: feat(d, 'ospf') ? ['feature ospf'] : [] }, ...B.filter(b => b.k === 'ospf'), ...B.filter(b => b.k === 'if' && /ospf/.test(b.l.join('\n'))).map(b => ({ l: [b.l[0], ...b.l.filter(x => /ospf/.test(x))] }))];
  else if (w[0] === 'nv' || w[0] === 'nve') sel = [{ l: [...(d.evpnOn ? ['nv overlay evpn'] : []), ...(feat(d, 'nv overlay') ? ['feature nv overlay'] : [])] }, ...B.filter(b => b.k === 'if' && b.n === 'nve1')];
  else if (w[0] === 'vpc') sel = [{ l: feat(d, 'vpc') ? ['feature vpc'] : [] }, ...B.filter(b => b.k === 'vpc'), ...B.filter(b => b.k === 'if' && /vpc/.test(b.l.join('\n'))).map(b => ({ l: [b.l[0], ...b.l.filter(x => /vpc/.test(x))] }))];
  else if (w[0] === 'vlan') sel = B.filter(b => b.k === 'vlan');
  else if (w[0] === 'vrf') sel = B.filter(b => b.k === 'vrf' && (!a[1] || b.l[0] === 'vrf context ' + a[1]));
  else if (w[0] === 'evpn') sel = B.filter(b => b.k === 'evpn');
  else return INV;
  const head = `!Command: show running-config${a.length ? ' ' + a.join(' ') : ''}\n!Running configuration last done at: ${ctime()}\n!Time: ${ctime()}\n`;
  return head + '\n' + sel.map(b => b.l.join('\n')).filter(Boolean).join('\n\n') + '\n';
}

// ---------------------------------------------------------------------- show : interfaces, VLAN, VRF
const upFor = (L, key) => hms(now() - (L.st.since[key] || L.t0));
function ifState(L, d, i) {
  if (i.shut) return { st: 'down', why: 'Administratively down' };
  if (i.k === 'eth' && i.cg != null && phys(L, d, i) === 'up' && !memberUp(L, d, i)) return { st: 'down', why: 'suspended(no LACP PDUs)' };
  if (ifUp(L, d, i)) return { st: 'up', why: 'none' };
  const p = phys(L, d, i);
  if (i.k === 'vlan') return { st: 'down', why: d.vlans[+i.name.slice(4)] ? 'VLAN/BD is down' : 'VLAN/BD does not exist' };
  if (i.k === 'nve') return { st: 'down', why: !i.nve.src ? 'Source interface not configured' : 'Source interface down' };
  if (i.k === 'po') return { st: 'down', why: 'No operational members' };
  return { st: 'down', why: p === 'notconn' ? 'Link not connected' : 'Link not connected' };
}
function showIntBrief(S) {
  const L = S.L, d = dev(S); const o = [];
  const eth = Object.values(d.ifs).filter(i => i.k === 'eth').sort((a, b) => ifOrder(a.name, b.name));
  const links = (L.spec.links || []).flatMap(l => l).filter(x => x.startsWith(d.name + ':')).map(x => x.split(':')[1]);
  for (const n of links) if (!eth.some(i => i.name === n)) eth.push(mkIf(n));
  eth.sort((a, b) => ifOrder(a.name, b.name));
  o.push('', '---------------------------------------------------------------------------------', 'Port   VRF          Status IP Address                              Speed    MTU', '---------------------------------------------------------------------------------');
  const m = getIf(d, 'mgmt0'); o.push(`mgmt0  --           up     ${pad(m && m.ip != null ? n2ip(m.ip) : '--', 40)}1000     1500`);
  o.push('', '--------------------------------------------------------------------------------', 'Ethernet      VLAN    Type Mode   Status  Reason                   Speed     Port', 'Interface                                                                    Ch #', '--------------------------------------------------------------------------------');
  for (const i of eth) { const st = ifState(L, d, i); o.push(`${pad(shortIf(i.name), 14)}${pad(i.sw ? (i.mode === 'trunk' ? '1' : String(i.acc)) : '--', 8)}eth  ${pad(i.sw ? (i.mode === 'trunk' ? 'trunk' : 'access') : 'routed', 7)}${pad(st.st, 8)}${pad(st.why, 25)}${pad(speedOf(d, i) + '(D)', 10)}${i.cg != null ? i.cg : '--'}`); }
  const pos = Object.values(d.ifs).filter(i => i.k === 'po').sort((a, b) => ifOrder(a.name, b.name));
  if (pos.length) { o.push('', '--------------------------------------------------------------------------------', 'Port-channel VLAN    Type Mode   Status  Reason                    Speed   Protocol', 'Interface                                                                     ', '--------------------------------------------------------------------------------'); for (const i of pos) { const st = ifState(L, d, i); o.push(`${pad(shortIf(i.name), 13)}${pad(i.sw ? (i.mode === 'trunk' ? '1' : String(i.acc)) : '--', 8)}eth  ${pad(i.sw ? (i.mode === 'trunk' ? 'trunk' : 'access') : 'routed', 7)}${pad(st.st, 8)}${pad(st.why, 26)}${pad(st.st === 'up' ? speedOf(d, { k: 'eth', name: 'Ethernet1/5' }) + '(D)' : 'auto(I)', 8)}lacp`); } }
  const others = Object.values(d.ifs).filter(i => i.k === 'lo' || i.k === 'nve' || i.k === 'vlan').sort((a, b) => ifOrder(a.name, b.name));
  if (others.length) { o.push('', '--------------------------------------------------------------------------------', 'Interface     Secondary VLAN(Type)                    Status Reason', '--------------------------------------------------------------------------------'); for (const i of others) { const st = ifState(L, d, i); o.push(`${pad(i.k === 'lo' ? i.name : i.name, 14)}${pad('--', 40)}${pad(st.st, 7)}${st.why === 'none' ? '--' : st.why}`); } }
  return o.join('\n');
}
function showIntStatus(S) {
  const L = S.L, d = dev(S);
  const eth = Object.values(d.ifs).filter(i => i.k === 'eth');
  const links = (L.spec.links || []).flatMap(l => l).filter(x => x.startsWith(d.name + ':')).map(x => x.split(':')[1]);
  for (const n of links) if (!eth.some(i => i.name === n)) eth.push(mkIf(n));
  eth.sort((a, b) => ifOrder(a.name, b.name));
  const rows = [...eth, ...Object.values(d.ifs).filter(i => i.k === 'po' || i.k === 'lo' || i.k === 'vlan' || i.k === 'nve').sort((a, b) => ifOrder(a.name, b.name))];
  const o = ['', '--------------------------------------------------------------------------------', 'Port          Name               Status    Vlan      Duplex  Speed   Type', '--------------------------------------------------------------------------------'];
  const m = getIf(d, 'mgmt0'); o.push(`${pad('mgmt0', 14)}${pad('--', 19)}${pad(m && m.ip != null ? 'connected' : 'notconnec', 10)}${pad('routed', 10)}${pad('full', 8)}${pad('1000', 8)}--`);
  for (const i of rows) {
    const st = ifState(L, d, i); const virt = i.k !== 'eth' && i.k !== 'po';
    const status = i.shut ? 'disabled' : st.st === 'up' ? 'connected' : (i.k === 'eth' && st.why === 'Link not connected') ? 'notconnec' : virt ? 'down' : 'noOperMem';
    const vlan = i.k === 'eth' && i.cg != null && !i.sw ? 'routed' : i.sw ? (i.mode === 'trunk' ? 'trunk' : String(i.acc)) : virt ? '--' : 'routed';
    const up = st.st === 'up';
    o.push(`${pad(shortIf(i.name).slice(0, 13), 14)}${pad((i.desc || '--').slice(0, 18), 19)}${pad(status, 10)}${pad(vlan, 10)}${pad(virt ? 'auto' : up ? 'full' : 'auto', 8)}${pad(virt ? 'auto' : up ? (speedOf(d, i.k === 'po' ? (Object.values(d.ifs).find(x => x.k === 'eth' && x.cg === +i.name.replace('port-channel', '')) || i) : i) === '100G' ? '100G' : '25G') : 'auto', 8)}${i.k === 'eth' ? (speedOf(d, i) === '100G' ? 'QSFP-100G-SR4' : '10Gbase-SR') : '--'}`);
  }
  return o.join('\n');
}
function showInterface(S, a) {
  const L = S.L, d = dev(S); if (!a.length) return showIntBrief(S);
  if (a[0].toLowerCase() === 'brief') return showIntBrief(S);
  if ('status'.startsWith(a[0].toLowerCase()) && a[0].length > 1) return showIntStatus(S);
  const p = parseIfs(a); if (!p) return INV; const n = p.names[0];
  if (!portExists(d, n)) return '                         ^\nInvalid range at \'^\' marker.';
  const i = getIf(d, n) || mkIf(n); const st = ifState(L, d, i);
  const o = i.k === 'vlan' ? [`${n} is ${i.shut ? 'administratively down' : st.st}, line protocol is ${st.st}, autostate enabled`] : [`${n} is ${st.st}${st.st === 'down' && st.why !== 'none' ? ' (' + st.why + ')' : ''}`, `admin state is ${i.shut ? 'down' : 'up'},${i.k === 'eth' ? ' Dedicated Interface' : ''}`];
  if (i.k === 'eth') o.push(`  Hardware: ${speedOf(d, i) === '100G' ? '40000/100000' : '1000/10000/25000'} Ethernet, address: ${d.sysmac} (bia ${d.sysmac})`);
  if (i.k === 'vlan') o.push(`  Hardware is EtherSVI, address is  ${i.agw && d.agwMac ? d.agwMac : d.sysmac}`);
  if (i.k === 'lo') o.push('  Hardware: Loopback');
  if (i.k === 'nve') return showNveIf(S, ['nve1', 'detail']);
  if (i.desc) o.push('  Description: ' + i.desc);
  if (i.ip != null) o.push(`  Internet Address is ${n2ip(i.ip)}/${i.len}`);
  for (const s of i.sec) o.push(`  Internet Address is ${n2ip(s.ip)}/${s.len} secondary`);
  o.push(`  MTU ${i.k === 'lo' ? 1500 : i.mtu} bytes, BW ${i.k === 'eth' ? (speedOf(d, i) === '100G' ? '100000000' : '25000000') : i.k === 'lo' ? '8000000' : '1000000'} Kbit, DLY ${i.k === 'lo' ? 5000 : 10} usec`);
  o.push('  reliability 255/255, txload 1/255, rxload 1/255');
  if (i.k === 'eth') {
    o.push('  Encapsulation ARPA, medium is broadcast');
    o.push(i.sw ? `  Port mode is ${i.mode}` : '  Port mode is routed');
    if (st.st === 'up') o.push(`  full-duplex, ${speedOf(d, i) === '100G' ? '100' : '25'} Gb/s, media type is ${speedOf(d, i)}`);
    o.push('  Beacon is turned off', '  Auto-Negotiation is turned on  FEC mode is Auto', '  Input flow-control is off, output flow-control is off', '  Auto-mdix is turned off', '  Rate mode is dedicated', '  Switchport monitor is off ', '  EtherType is 0x8100 ');
    if (st.st === 'up') o.push(`  Last link flapped ${upFor(L, 'i|' + d.name + '|' + n)}`);
  }
  return o.join('\n');
}
function showIpIntBrief(S, a) {
  const L = S.L, d = dev(S); const w = a.map(x => x.toLowerCase());
  let vrfs = ['default'];
  if (w[0] === 'vrf') { if (!a[1]) return INV; vrfs = a[1].toLowerCase() === 'all' ? ['default', 'management', ...Object.keys(d.vrfDefs)] : [a[1]]; }
  const o = [];
  for (const v of vrfs) {
    const ifs = Object.values(d.ifs).filter(i => i.vrf === v && i.ip != null && (!i.sw || i.k === 'vlan')).sort((x, y) => ifOrder(x.name, y.name));
    o.push(`IP Interface Status for VRF "${v}"(${v === 'default' ? 1 : v === 'management' ? 2 : vrfId(d, v)})`, 'Interface            IP Address      Interface Status');
    for (const i of ifs) { const st = ifState(L, d, i); o.push(`${pad(shortIf(i.name), 21)}${pad(n2ip(i.ip), 16)}protocol-${st.st}/link-${st.st === 'up' || i.k === 'lo' ? 'up' : 'down'}/admin-${i.shut ? 'down' : 'up'}`); }
    o.push('');
  }
  return o.join('\n');
}
function showVlan(S) {
  const L = S.L, d = dev(S); const o = ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'];
  for (const v of Object.keys(d.vlans).map(Number).sort((x, y) => x - y)) {
    const ports = Object.values(d.ifs).filter(i => (i.k === 'eth' && i.cg == null || i.k === 'po') && i.sw && (i.mode === 'access' ? i.acc === v : (i.allowed == null || i.allowed.includes(v)))).sort((x, y) => ifOrder(x.name, y.name)).map(i => shortIf(i.name));
    o.push(`${pad(v, 5)}${pad(d.vlans[v].name, 33)}active    ${ports.join(', ')}`);
  }
  return o.join('\n');
}
function showVxlan(S) { const d = dev(S); const o = ['Vlan            VN-Segment', '====            =========='];
  for (const v of Object.keys(d.vlans).map(Number).sort((x, y) => x - y)) if (d.vlans[v].vni) o.push(`${pad(v, 16)}${d.vlans[v].vni}`); return o.join('\n'); }
function showVrf(S) {
  const d = dev(S); const rows = [['default', 1], ['management', 2], ...Object.keys(d.vrfDefs).map(n => [n, vrfId(d, n)])].sort((a, b) => a[0].localeCompare(b[0]));
  return ['VRF-Name                           VRF-ID State   Reason', ...rows.map(([n, i]) => `${pad(n, 35)}${lpad(i, 6)} Up      --`)].join('\n');
}
function showFeature(S) {
  const d = dev(S); const all = ['bfd', 'bgp', 'fabric forwarding', 'interface-vlan', 'lacp', 'nv overlay', 'nxapi', 'ospf', 'pim', 'vn-segment-vlan-based', 'vpc'];
  return ['Feature Name          Instance  State   ', '--------------------  --------  --------', ...all.map(f => `${pad(f, 22)}${pad(1, 10)}${feat(d, f) ? 'enabled' : 'disabled'}`)].join('\n');
}
function showVersion(S) {
  const d = dev(S);
  return `Cisco Nexus Operating System (NX-OS) Software\nTAC support: http://www.cisco.com/tac\nCopyright (C) 2002-2024, Cisco and/or its affiliates.\nAll rights reserved.\n\nSoftware\n  BIOS: version 05.51\n  NXOS: version 10.4(3)\n  NXOS image file is: bootflash:///nxos64-cs.10.4.3.F.bin\n\nHardware\n  cisco Nexus9000 C93180YC-FX3 Chassis\n  Intel(R) Xeon(R) CPU D-1526 @ 1.80GHz with 32757824 kB of memory.\n  Processor Board ID ${d.serial}\n  Device name: ${d.host}\n\nKernel uptime is 41 day(s), 6 hour(s), 12 minute(s), 3 second(s)`;
}
// ---------------------------------------------------------------------- show : routage
function routeBlock(L, d, r, vrf) {
  const att = r.paths.some(p => p.attached);
  const o = [`${pfx(r.p, r.len)}, ubest/mbest: ${r.paths.length}/0${att ? ', attached' : ''}`];
  const age = hms(now() - L.t0);
  for (const p of r.paths) {
    if (p.src === 'bgp') { const asn = d.bgp ? d.bgp.asn : 0; o.push(`    *via ${n2ip(p.nh)}%default, [200/0], ${age}, bgp-${asn}, internal, tag ${asn}, segid: ${p.segid} tunnelid: ${hexIp(p.vtep)} encap: VXLAN`, ''); continue; }
    const tail = p.src === 'ospf' ? `ospf-${d.ospf.tag}, intra` : p.src;
    o.push(`    *via ${n2ip(p.nh)}, ${shortIf(p.ifn)}, [${p.ad}/${p.m || 0}], ${age}, ${tail}`);
  }
  return o.join('\n');
}
function showIpRoute(S, a) {
  const L = S.L, d = dev(S); let vrf = 'default', q = null; const w = a.map(x => x.toLowerCase());
  for (let k = 0; k < a.length; k++) {
    if (w[k] === 'vrf') { vrf = a[++k]; if (!vrf) return INV; }
    else if (parsePfx(a[k])) q = parsePfx(a[k]);
    else if (ip2n(a[k]) != null) q = { ip: ip2n(a[k]), len: null };
    else if (['ospf', 'bgp', 'direct', 'static', 'local', 'hmm'].includes(w[k])) q = { src: w[k] };
    else if (w[k] === 'summary') q = { sum: true };
    else return INV;
  }
  const rib = vrf === 'default' ? L.c.rib[d.name] : vrf === 'management' ? {} : (L.c.vrib[d.name] || {})[vrf];
  if (!rib && !d.vrfDefs[vrf]) return `% VRF ${vrf} not found`;
  const head = `IP Route Table for VRF "${vrf}"\n'*' denotes best ucast next-hop\n'**' denotes best mcast next-hop\n'[x/y]' denotes [preference/metric]\n'%<string>' in via output denotes VRF <string>\n`;
  let list = Object.values(rib || {}).sort((x, y) => x.p - y.p || x.len - y.len);
  if (q && q.sum) { const c = {}; for (const r of list) for (const p of r.paths) c[p.src] = (c[p.src] || 0) + 1; return head + `\nRoute Statistics for VRF "${vrf}"\nTotal number of routes: ${list.length}\nTotal number of paths:  ${list.reduce((a, r) => a + r.paths.length, 0)}\n\nBest paths per protocol:      Backup paths per protocol:\n` + Object.entries(c).map(([k, v]) => `  ${pad(k === 'ospf' && d.ospf ? 'ospf-' + d.ospf.tag : k === 'bgp' && d.bgp ? 'bgp-' + d.bgp.asn : k, 18)}: ${v}`).join('\n'); }
  if (q && q.src) list = list.filter(r => r.paths.some(p => p.src === q.src));
  else if (q && q.len != null) list = list.filter(r => r.p === netOf(q.ip, q.len) && r.len === q.len);
  else if (q) { const b = lookupIn(rib || {}, q.ip); list = b ? [b] : []; }
  if (q && !q.src && !list.length) return head + '\nRoute not found';
  return head + '\n' + list.map(r => routeBlock(L, d, r, vrf)).join('\n');
}
function showArp(S, a) {
  const L = S.L, d = dev(S); const w = a.map(x => x.toLowerCase());
  const vrfs = w[0] === 'vrf' ? (w[1] === 'all' ? Object.keys(d.vrfDefs) : [a[1]]) : ['default'];
  const o = ['', 'Flags: * - Adjacencies learnt on non-active FHRP router', '       + - Adjacencies synced via CFSoE', '       # - Adjacencies Throttled for Glean', '       CP - Added via L2RIB, Control plane Adjacencies', '       PS - Added via L2RIB, Peer Sync', '       RO - Re-Originated Peer Sync Entry', '       D - Static Adjacencies attached to down interface', ''];
  for (const v of vrfs) {
    const list = (L.c.arp[d.name] || {})[v] || [];
    const e = L.spec.ext; const extRows = e && e.at.some(x => x[0] === d.name && getIf(d, x[1]) && getIf(d, x[1]).vrf === v && ifUp(L, d, getIf(d, x[1]))) ? [{ ip: ip2n(e.ip), mac: e.mac, ifn: e.at.find(x => x[0] === d.name)[1] }] : [];
    o.push(`IP ARP Table for context ${v}`, `Total number of entries: ${list.length + extRows.length}`, 'Address         Age       MAC Address     Interface       Flags');
    for (const x of [...list, ...extRows]) o.push(`${pad(n2ip(x.ip), 16)}${pad('00:0' + (hash(x.mac) % 9) + ':' + String(hash(x.mac + 's') % 60).padStart(2, '0'), 10)}${pad(x.mac, 16)}${pad(shortIf(x.ifn), 16)}`);
    o.push('');
  }
  return o.join('\n');
}
function showOspfNbr(S) {
  const L = S.L, d = dev(S); if (!d.ospf || !feat(d, 'ospf')) return '';
  const rows = L.c.adj.filter(x => x.a.d === d || x.b.d === d).map(x => { const me = x.a.d === d ? x.a : x.b, nb = x.a.d === d ? x.b : x.a; return { me, nb, st: x.st === 'FULL' ? (me.p2p ? 'FULL/ -' : (ospfRid(nb.d) > ospfRid(d) ? 'FULL/DR' : 'FULL/BDR')) : x.st === 'EXSTART' ? (x.lo === me ? 'EXSTART/ -' : 'EXCHANGE/ -') : 'INIT/ -', key: d.name + '|' + me.i.name }; }).filter(r => r.st !== 'INIT/ -');
  const o = [` OSPF Process ID ${d.ospf.tag} VRF default`, ` Total number of neighbors: ${rows.length}`, ' Neighbor ID     Pri State            Up Time  Address         Interface'];
  for (const r of rows) o.push(` ${pad(n2ip(ospfRid(r.nb.d)), 16)}${lpad(1, 3)} ${pad(r.st, 17)}${pad(/^FULL/.test(r.st) ? upFor(L, 'o|' + r.key) : '00:00:0' + (hash(r.key) % 9), 9)}${pad(n2ip(r.nb.i.ip), 16)}${shortIf(r.me.i.name)}`);
  return o.join('\n');
}
function showOspfIfBrief(S) {
  const L = S.L, d = dev(S); if (!d.ospf || !feat(d, 'ospf')) return '';
  const xs = Object.values(L.c.oif).filter(o => o.d === d).sort((a, b) => ifOrder(a.i.name, b.i.name));
  const o = [` OSPF Process ID ${d.ospf.tag} VRF default`, ` Total number of interface: ${xs.length}`, ' Interface               ID     Area            Cost   State    Neighbors Status'];
  xs.forEach((x, k) => { const nb = L.c.adj.filter(a => (a.a === x || a.b === x) && a.st === 'FULL').length; o.push(` ${pad(shortIf(x.i.name), 24)}${pad(k + 1, 7)}${pad(x.area, 16)}${pad(x.cost, 7)}${pad(x.i.k === 'lo' ? 'LOOPBACK' : x.p2p ? 'P2P' : (nb ? 'DR' : 'WAITING'), 9)}${pad(nb, 10)}up`); });
  return o.join('\n');
}
function showOspf(S) {
  const L = S.L, d = dev(S); if (!d.ospf || !feat(d, 'ospf')) return '';
  const n = Object.values(L.c.oif).filter(o => o.d === d).length;
  return ` Routing Process ${d.ospf.tag} with ID ${n2ip(ospfRid(d) || 0)} VRF default\n Routing Process Instance Number 1\n Stateful High Availability enabled\n Graceful-restart is configured\n   Grace period: 60 state: Inactive \n Supports only single TOS(TOS0) routes\n Supports opaque LSA\n Administrative distance 110\n Reference Bandwidth is 40000 Mbps\n SPF throttling delay time of 200.000 msecs,\n   SPF throttling hold time of 1000.000 msecs, \n   SPF throttling maximum wait time of 5000.000 msecs\n Number of areas configured: 1 \n Area BACKBONE(0.0.0.0) \n        Area has existed for ${hms(now() - L.t0)}\n        Interfaces in this area: ${n} Active interfaces: ${n}\n        Passive interfaces: 0  Loopback interfaces: ${Object.values(L.c.oif).filter(o => o.d === d && o.i.k === 'lo').length}`;
}
function showOspfDb(S) {
  const L = S.L, d = dev(S); if (!d.ospf || !feat(d, 'ospf')) return '';
  const rid = ospfRid(d); const dist = L.c.dist[d.name] || {};
  const routers = Object.values(L.D).filter(x => x.ospf && feat(x, 'ospf') && dist[x.name] != null && Object.values(L.c.oif).some(o => o.d === x)).sort((a, b) => ospfRid(a) - ospfRid(b));
  const o = [``, `        OSPF Router with ID (${n2ip(rid)}) (Process ID ${d.ospf.tag} VRF default)`, ``, `                Router Link States (Area 0.0.0.0)`, ``, `Link ID         ADV Router      Age        Seq#       Checksum Link Count`];
  for (const x of routers) {
    const ifs = Object.values(L.c.oif).filter(z => z.d === x);
    const full = L.c.adj.filter(a => a.st === 'FULL' && (a.a.d === x || a.b.d === x)).length;
    const cnt = ifs.filter(z => z.i.k === 'lo').reduce((n, z) => n + 1 + z.i.sec.length, 0) + ifs.filter(z => z.i.k !== 'lo').length + full;
    const h = hash(x.name + (x.maint ? 'm' : '') + cnt);
    o.push(`${pad(n2ip(ospfRid(x)), 16)}${pad(n2ip(ospfRid(x)), 16)}${pad(60 + h % 1700, 11)}0x8000${(2 + h % 60).toString(16).padStart(4, '0')} 0x${(h >>> 8 & 0xffff).toString(16).padStart(4, '0')}   ${cnt}`);
  }
  return o.join('\n');
}
function showSysMode(S) { const d = dev(S); return `System Mode: ${d.maint ? 'Maintenance' : 'Normal'}`; }
function showNveVniSum(S) {
  const L = S.L, d = dev(S); const vs = Object.values(L.c.vni[d.name] || {}).filter(v => v && typeof v === 'object');
  const cp = vs.filter(v => v.mode === 'CP'), dp = vs.filter(v => v.mode === 'DP');
  return `Keys: CP - Control Plane        DP - Data Plane\n      Up - Up State             Down - Down State\n      L2 - Layer 2              L3 - Layer 3\n\nTotal CP VNIs: ${cp.length}    [Up: ${cp.filter(v => v.st === 'Up').length}, Down: ${cp.filter(v => v.st !== 'Up').length}]\n      L2: ${cp.filter(v => !v.l3).length}  L3: ${cp.filter(v => v.l3).length}\nTotal DP VNIs: ${dp.length}    [Up: ${dp.filter(v => v.st === 'Up').length}, Down: ${dp.filter(v => v.st !== 'Up').length}]`;
}
function showPimNbr(S) {
  const L = S.L, d = dev(S); if (!feat(d, 'pim')) return '';
  const o = ['PIM Neighbor Status for VRF "default"', 'Neighbor        Interface            Uptime    Expires   DR       Bidir-  BFD    ECMP Redirect', '                                                         Priority Capable State     Capable'];
  for (const x of L.c.adj) { if (x.st !== 'FULL') continue; const me = x.a.d === d ? x.a : x.b.d === d ? x.b : null; if (!me) continue; const nb = me === x.a ? x.b : x.a; if (!me.i.pim || !nb.i.pim || !feat(nb.d, 'pim')) continue; o.push(`${pad(n2ip(nb.i.ip), 16)}${pad(me.i.name, 21)}${pad(upFor(L, 'o|' + d.name + '|' + me.i.name), 10)}00:01:${String(15 + hash(nb.i.name) % 40)}  1        yes     n/a     no`); }
  return o.join('\n');
}
// ---------------------------------------------------------------------- show : BGP EVPN
function nbrList(L, d) { return Object.keys(d.bgp ? d.bgp.nbrs : {}).map(Number).sort((a, b) => a - b); }
function rcvCount(L, d, ip) { const st = L.c.nb[d.name][ip]; if (!st || !st.peer) return 0; let n = 0; for (const e of Object.values(L.c.rin[d.name] || {})) for (const p of e.paths) if (p.from === st.peer) n++; return n; }
function showBgpSum(S) {
  const L = S.L, d = dev(S); if (!d.bgp || !feat(d, 'bgp')) return '';
  const ent = Object.values(L.c.rin[d.name] || {}); const paths = ent.reduce((a, e) => a + e.paths.length, 0);
  const nbs = nbrList(L, d).filter(ip => d.bgp.nbrs[ip].evpn);
  const cap = nbs.filter(ip => L.c.nb[d.name][ip] && L.c.nb[d.name][ip].evpn).length;
  const o = ['BGP summary information for VRF default, address family L2VPN EVPN', `BGP router identifier ${n2ip(bgpRid(d) || 0)}, local AS number ${d.bgp.asn}`, `BGP table version is ${20 + paths}, L2VPN EVPN config peers ${nbs.length}, capable peers ${cap}`, `${ent.length} network entries and ${paths} paths using ${ent.length * 172 + paths * 96} bytes of memory`, `BGP attribute entries [${Math.max(1, ent.length)}/${Math.max(1, ent.length) * 172}], BGP AS path entries [0/0]`, 'BGP community entries [0/0], BGP clusterlist entries [' + (d.role === 'leaf' ? '2/8' : '0/0') + ']', '', 'Neighbor        V    AS    MsgRcvd    MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd'];
  for (const ip of nbs) {
    const st = L.c.nb[d.name][ip] || { state: 'Idle' }; const nb = d.bgp.nbrs[ip];
    const est = st.state === 'Established';
    const up = est ? upFor(L, 'b|' + d.name + '|' + ip) : '00:0' + (hash(ip + d.name) % 9) + ':' + String(hash(d.name + ip) % 60).padStart(2, '0');
    const state = est ? (st.evpn ? String(rcvCount(L, d, ip)) : 'Idle (NoNeg)') : st.state;
    const mr = est ? 40 + hash(String(ip)) % 30 : 0;
    o.push(`${pad(n2ip(ip), 16)}4 ${lpad(nb.ras ?? '?', 5)} ${lpad(mr, 10)} ${lpad(est ? mr + 3 : 0, 10)} ${lpad(est ? 20 + paths : 0, 8)}    0    0 ${pad(up, 8)} ${state}`);
  }
  if (d.bgp && Object.keys(d.bgp.nbrs).length > nbs.length) o.push('', `Neighbor(s) without L2VPN EVPN address-family: ${nbrList(L, d).filter(ip => !d.bgp.nbrs[ip].evpn).map(n2ip).join(', ')}`);
  return o.join('\n');
}
function showBgpNbr(S, a) {
  const L = S.L, d = dev(S); if (!d.bgp || !feat(d, 'bgp')) return '';
  let list = nbrList(L, d); if (a[0]) { const ip = ip2n(a[0]); if (ip == null) return INV; if (!d.bgp.nbrs[ip]) return `% No such neighbor or neighbor not configured for L2VPN EVPN`; list = [ip]; }
  const sub = (a[1] || '').toLowerCase();
  if (sub) { if ('advertised-routes'.startsWith(sub)) return nbrRoutes(L, d, list[0], true); if ('routes'.startsWith(sub) || 'received-routes'.startsWith(sub)) return nbrRoutes(L, d, list[0], false); return INV; }
  const o = [];
  for (const ip of list) {
    const nb = d.bgp.nbrs[ip], st = L.c.nb[d.name][ip] || { state: 'Idle', why: '' }; const est = st.state === 'Established';
    const pd = st.peer ? L.D[st.peer] : null;
    o.push(`BGP neighbor is ${n2ip(ip)}, remote AS ${nb.ras ?? 'unknown'}, ${nb.ras === d.bgp.asn ? 'ibgp' : 'ebgp'} link, Peer index ${list.indexOf(ip) + 1}`);
    if (nb.desc) o.push('  Description: ' + nb.desc);
    o.push(`  BGP version 4, remote router ID ${est && pd ? n2ip(bgpRid(pd)) : '0.0.0.0'}`);
    o.push(`  Neighbor previous state = ${est ? 'OpenConfirm' : 'Idle'}`);
    o.push(`  BGP state = ${st.state}${est ? ', up for ' + upFor(L, 'b|' + d.name + '|' + ip) : ', down for ' + hms(now() - L.t0)}`);
    if (!est && st.why) o.push(`  Last reset reason: ${st.why}`);
    if (nb.upd) o.push(`  Using ${nb.upd} as update source for this peer`);
    if (est) {
      o.push(`  Peer is directly attached, interface ${nb.upd || '--'}`.replace('directly attached', nb.upd ? 'not directly attached' : 'directly attached'));
      o.push('  Last read 00:00:12, hold time = 180, keepalive interval is 60 seconds', '  Last written 00:00:41, keepalive timer expiry due 00:00:18');
      o.push('  Neighbor capabilities:', '  Dynamic capability: advertised (mp, refresh, gr) received (mp, refresh, gr)', '  Route refresh capability (new): advertised received', '  4-Byte AS capability: advertised received');
      if (nb.evpn) o.push(`  Address family L2VPN EVPN: advertised${pd && pd.bgp.nbrs[st.src] && pd.bgp.nbrs[st.src].evpn ? ' received' : ''}`);
      o.push('  Graceful Restart capability: advertised received');
    }
    if (nb.evpn) {
      o.push('', '  For address family: L2VPN EVPN');
      const rc = est && st.evpn ? rcvCount(L, d, ip) : 0;
      o.push(`  BGP table version ${30 + rc}, neighbor version ${30 + rc}`, `  ${rc} accepted prefixes (${rc} paths), consuming ${rc * 240} bytes of memory`, `  0 received paths for inbound soft reconfiguration`);
      if (nb.evpn.sc) o.push('  Community attribute sent to this neighbor');
      if (nb.evpn.sce) o.push('  Extended community attribute sent to this neighbor');
      if (nb.evpn.rrc) o.push('  Route reflector client');
    }
    o.push('');
  }
  return o.join('\n');
}
// Routes annoncées à un voisin (advertised-routes) ou reçues de lui (routes)
function nbrRoutes(L, d, ip, adv) {
  const st = L.c.nb[d.name][ip]; const o = BGP_HEAD(d).slice(1);
  o.unshift(`Peer ${n2ip(ip)} routes for address family L2VPN EVPN:`);
  if (!st || st.state !== 'Established' || !st.evpn || !st.peer) return o.concat(['', 'Number of prefixes: 0']).join('\n');
  const rows = [];
  if (adv) { for (const e of Object.values(L.c.rin[st.peer] || {})) for (const p of e.paths) if (p.from === d.name) rows.push({ rd: e.rd, key: e.key, p }); }
  else { for (const e of Object.values(L.c.rin[d.name] || {})) for (const p of e.paths) if (p.from === st.peer) rows.push({ rd: e.rd, key: e.key, p }); }
  rows.sort((x, y) => x.rd.localeCompare(y.rd, 'en', { numeric: true }) || x.key.localeCompare(y.key));
  let rd = null;
  for (const r of rows) {
    if (r.rd !== rd) { rd = r.rd; o.push(`Route Distinguisher: ${rd}`); }
    o.push(`${adv ? '*>' : (r.p.valid ? '*' : ' ') + (r.p.best ? '>' : ' ')}${adv ? (r.p.r.orig === d.name ? 'l' : 'i') : 'i'}${r.key}`, `                      ${pad(n2ip(r.p.r.nh), 20)}${lpad('', 6)}${lpad(100, 11)}${lpad(adv && r.p.r.orig === d.name ? 32768 : 0, 11)} i`);
  }
  o.push('', `Number of prefixes: ${rows.length}`);
  return o.join('\n');
}
const BGP_HEAD = (d) => [`BGP routing table information for VRF default, address family L2VPN EVPN`, `BGP table version is ${40 + hash(d.name) % 30}, Local Router ID is ${n2ip(bgpRid(d) || 0)}`, 'Status: s-suppressed, x-deleted, S-stale, d-dampened, h-history, *-valid, >-best', 'Path type: i-internal, e-external, c-confed, l-local, a-aggregate, r-redist, I-injected', 'Origin codes: i - IGP, e - EGP, ? - incomplete, | - multipath, & - backup, 2 - best2', '', '   Network            Next Hop            Metric     LocPrf     Weight Path'];
function rdSections(L, d) {
  // sections : RD reçus/locaux, puis les RD locaux des VNI et VRF où des routes ont été importées
  const secs = {};
  for (const e of Object.values(L.c.rin[d.name] || {})) (secs[e.rd] ||= { rd: e.rd, rows: [] }).rows.push({ key: e.key, paths: e.paths, r: e.r });
  const C = L.c; const imp = C.imp[d.name];
  if (imp && C.vni[d.name]) {
    for (const v of Object.values(C.vni[d.name])) {
      if (!v || typeof v !== 'object' || v.l3 || v.st !== 'Up') continue; const rd = rdOf(d, v.vni); if (!rd) continue;
      const s = secs[rd] ||= { rd, rows: [] }; s.label = `(L2VNI ${v.vni})`;
      for (const e of Object.values(C.rin[d.name])) { const bp = e.paths.find(p => p.best); if (!bp || bp.from === 'local' || (e.r.t !== 2 && e.r.t !== 3)) continue; const imps = rtList(d, evi(d, v.vni) ? evi(d, v.vni).imp : [], v.vni); if (!bp.r.rts.some(x => imps.includes(x)) || bp.r.nh === vtep(L, d)) continue; if (!s.rows.some(r => r.key === e.key)) s.rows.push({ key: e.key, paths: [{ ...bp, best: true }], r: bp.r }); }
    }
    for (const [vrf, l3] of Object.entries(C.l3[d.name] || {})) {
      const rd = vrfRd(d, vrf); if (!rd) continue; const s = secs[rd] ||= { rd, rows: [] }; s.label = `(L3VNI ${l3.vni})`;
      for (const e of Object.values(C.rin[d.name])) { const bp = e.paths.find(p => p.best); if (!bp || bp.from === 'local') continue; if (!((e.r.t === 2 && e.r.ip != null && e.r.l3vni) || e.r.t === 5)) continue; const imps = rtList(d, d.vrfDefs[vrf].rt.eimp, l3.vni); if (!bp.r.rts.some(x => imps.includes(x)) || bp.r.nh === vtep(L, d)) continue; if (!s.rows.some(r => r.key === e.key)) s.rows.push({ key: e.key, paths: [{ ...bp, best: true }], r: bp.r }); }
    }
  }
  return Object.values(secs).sort((x, y) => x.rd.localeCompare(y.rd, 'en', { numeric: true }));
}
function showBgpEvpn(S, a) {
  const L = S.L, d = dev(S); if (!d.bgp || !feat(d, 'bgp')) return '';
  const w = a.map(x => x.toLowerCase());
  let filt = () => true, detail = null;
  if (w[0] === 'route-type') { const t = +a[1]; if (![1, 2, 3, 4, 5].includes(t)) return INV; filt = r => r.r.t === t; }
  else if (w[0] === 'vni-id') { const v = +a[1]; if (!v) return INV; filt = r => r.r.vni === v || r.r.l3vni === v; }
  else if (a[0]) {
    const m = normMac(a[0]); const ip = ip2n(a[0]);
    if (m && macOk(a[0])) detail = r => r.r.mac === m; else if (ip != null) detail = r => r.r.ip === ip || (r.r.t === 5 && inNet(ip, r.r.p, r.r.len)); else if (parsePfx(a[0])) { const q = parsePfx(a[0]); detail = r => r.r.t === 5 && r.r.p === netOf(q.ip, q.len) && r.r.len === q.len; } else return INV;
  }
  const secs = rdSections(L, d);
  if (detail) return bgpDetail(L, d, secs, detail);
  const o = BGP_HEAD(d);
  for (const s of secs) {
    const rows = s.rows.filter(filt); if (!rows.length) continue;
    o.push(`Route Distinguisher: ${s.rd}${s.label ? '    ' + s.label : ''}`);
    for (const r of rows.sort((x, y) => x.key.localeCompare(y.key))) {
      r.paths.slice().sort((x, y) => (y.best - x.best)).forEach((p, k) => {
        const code = (p.valid ? '*' : ' ') + (p.best ? '>' : ' ') + (p.from === 'local' ? 'l' : 'i');
        const nh = n2ip(p.r.nh); const w8 = p.from === 'local' ? 32768 : 0;
        if (k === 0) o.push(code + r.key, `                      ${pad(nh, 20)}${lpad('', 6)}${lpad(100, 11)}${lpad(w8, 11)} i`);
        else o.push(`${code}                   ${pad(nh, 20)}${lpad('', 6)}${lpad(100, 11)}${lpad(w8, 11)} i`);
      });
    }
    o.push('');
  }
  return o.join('\n');
}
function extLine(r) {
  const x = [...(r.rts || []).map(t => 'RT:' + t)]; if (r.encap) x.push('ENCAP:8'); if (r.rmac) x.push('Router MAC:' + r.rmac);
  return x.length ? '      Extcommunity: ' + x.join(' ') : null;
}
// nombre de VNI / VRF locales qui importent cette route (intersection des route-targets)
function importedTo(L, d, r) {
  if (!r.rts || !r.rts.length || r.nh === vtep(L, d)) return 0; let n = 0;
  for (const v of Object.values(L.c.vni[d.name] || {})) {
    if (!v || typeof v !== 'object' || v.st !== 'Up') continue;
    if (!v.l3 && (r.t === 2 || r.t === 3) && evi(d, v.vni) && r.rts.some(x => rtList(d, evi(d, v.vni).imp, v.vni).includes(x))) n++;
    if (v.l3 && ((r.t === 2 && r.l3vni) || r.t === 5) && d.vrfDefs[v.vrf] && r.rts.some(x => rtList(d, d.vrfDefs[v.vrf].rt.eimp, v.vni).includes(x))) n++;
  }
  return n;
}
function bgpDetail(L, d, secs, f) {
  const o = [BGP_HEAD(d)[0]]; let n = 0;
  for (const s of secs) for (const row of s.rows) {
    if (!f(row)) continue; n++;
    o.push(`Route Distinguisher: ${s.rd}${s.label ? '    ' + s.label : ''}`, `BGP routing table entry for ${row.key}, version ${50 + hash(row.key) % 80}`);
    const ps = row.paths.slice().sort((x, y) => y.best - x.best);
    const inRib = row.r.t !== 3 && (ps.some(p => p.from === 'local') || !!s.label || importedTo(L, d, row.r) > 0);
    o.push(`Paths: (${ps.length} available, best #${ps.findIndex(p => p.best) + 1 || 0})`, `Flags: (0x000202) (high32 00000000) on xmit-list, is ${inRib ? 'in l2rib/evpn' : 'not in l2rib/evpn'}${ps.some(p => p.from === 'local') ? '' : ', is not in HW'}`, '');
    ps.forEach((p, k) => {
      if (k === 0) o.push('  Advertised path-id 1');
      o.push(`  Path type: ${p.from === 'local' ? 'local' : 'internal'}, path is ${p.valid ? 'valid' : 'invalid, next-hop is unreachable'}, ${p.best ? 'is best path' : 'not best reason: Neighbor Address'}, no labeled nexthop`);
      if (p.from !== 'local' && s.label) o.push('             Imported from ' + p.r.rd + ':' + row.key);
      if (p.from !== 'local' && !s.label && p.best) { const n = importedTo(L, d, p.r); if (n) o.push('  Imported to ' + n + ' destination(s)'); }
      o.push(`  AS-Path: NONE, path ${p.from === 'local' ? 'locally originated' : 'sourced internal to AS'}`);
      o.push(`    ${n2ip(p.r.nh)} (metric ${p.from === 'local' ? 0 : 3}) from ${p.from === 'local' ? '0.0.0.0' : n2ip(p.fromIp)} (${p.from === 'local' ? n2ip(bgpRid(d)) : n2ip(bgpRid(L.D[p.from]) || 0)})`);
      o.push(`      Origin IGP, MED not set, localpref 100, weight ${p.from === 'local' ? 32768 : 0}`);
      const lab = p.r.t === 5 ? `${p.r.l3vni}` : p.r.l3vni ? `${p.r.vni} ${p.r.l3vni}` : `${p.r.vni}`;
      o.push(`      ${p.from === 'local' ? 'Received' : 'Received'} label ${lab}`);
      const e = extLine(p.r); if (e) o.push(e);
      if (p.from !== 'local' && p.r.orig !== p.from) o.push(`      Originator: ${n2ip(p.r.rid)} Cluster list: ${n2ip(bgpRid(L.D[p.from]) || 0)} `);
      o.push('');
    });
    if (row.r.t === 3) o.push('  PMSI Tunnel Attribute:', '    flags: 0x00, Tunnel type: Ingress Replication', `    Label: ${row.r.vni}, Tunnel Id: ${n2ip(row.r.nh)}`, '');
  }
  if (!n) return o.concat(['', '% Network not in table']).join('\n');
  return o.join('\n');
}
// ---------------------------------------------------------------------- show : NVE
function showNvePeers(S) {
  const L = S.L, d = dev(S); if (!feat(d, 'nv overlay')) return '';
  const o = ['Interface Peer-IP                                 State LearnType Uptime   Router-Mac       ', '--------- --------------------------------------  ----- --------- -------- -----------------'];
  const n = nveIf(d); if (!n || !ifUp(L, d, n)) return o.join('\n');
  const pe = Object.values(L.c.peers[d.name] || {}).sort((a, b) => a.ip - b.ip);
  for (const p of pe) o.push(`nve1      ${pad(n2ip(p.ip), 40)}Up    CP        ${pad(upFor(L, 'n|' + d.name + '|' + p.ip), 9)}${p.rmac || 'n/a'}`);
  return o.join('\n');
}
function showNveVni(S, a) {
  const L = S.L, d = dev(S); if (!feat(d, 'nv overlay')) return '';
  const vs = Object.values(L.c.vni[d.name] || {}).filter(v => v && typeof v === 'object').sort((x, y) => x.vni - y.vni);
  if ((a[0] || '').toLowerCase().startsWith('ingress')) {
    const o = ['Interface VNI      Replication List  Source  Up Time', '--------- -------- ----------------- ------- -------', ''];
    for (const v of vs.filter(v => !v.l3 && v.ir)) { const ir = ((L.c.imp[d.name] || {}).ir || {})[v.vni] || []; if (!ir.length) o.push(`nve1      ${pad(v.vni, 9)}`); ir.forEach((p, k) => o.push(`${k ? pad('', 19) : 'nve1      ' + pad(v.vni, 9)}${pad(n2ip(p), 18)}BGP-IMET ${upFor(L, 'n|' + d.name + '|' + p)}`)); o.push(''); }
    return o.join('\n');
  }
  const o = ['Codes: CP - Control Plane        DP - Data Plane          ', '       UC - Unconfigured         SA - Suppress ARP        ', '       S-ND - Suppress ND        ', '       SU - Suppress Unknown Unicast', '       Xconn - Crossconnect      ', '       MS-IR - Multisite Ingress Replication', '       HYB - Hybrid IRB mode', '', 'Interface VNI      Multicast-group   State Mode Type [BD/VRF]      Flags', '--------- -------- ----------------- ----- ---- ------------------ -----'];
  for (const v of vs) {
    const mg = v.l3 ? 'n/a' : v.ir ? 'UnicastBGP' : v.mc || 'n/a';
    const ty = v.l3 ? `L3 [${v.vrf || '--'}]` : `L2 [${v.vlan == null ? '--' : v.vlan}]`;
    o.push(`nve1      ${pad(v.vni, 9)}${pad(mg, 18)}${pad(v.st, 6)}${pad(v.mode, 5)}${pad(ty, 19)}${v.sa ? 'SA' : ''}`);
  }
  return o.join('\n');
}
function showNveIf(S, a) {
  const L = S.L, d = dev(S); const n = nveIf(d); if (!n) return '';
  const s = n.nve.src ? getIf(d, n.nve.src) : null; const up = ifUp(L, d, n);
  const o = [`Interface: nve1, State: ${up ? 'Up' : 'Down'}, encapsulation: VXLAN`, ` VPC Capability: ${d.vpc ? 'VPC-VIP-Only [notified]' : 'VPC-VIP-Only [not-notified]'}`, ` Local Router MAC: ${d.sysmac}`, ` Host Learning Mode: ${n.nve.hr ? 'Control-Plane' : 'Data-Plane'}`, ` Source-Interface: ${n.nve.src || 'Not configured'} (primary: ${s && s.ip != null ? n2ip(s.ip) : '0.0.0.0'}, secondary: ${s && s.sec.length ? n2ip(s.sec[0].ip) : '0.0.0.0'})`];
  if ((a[1] || a[0] || '').toLowerCase() === 'detail') o.push(` Source Interface State: ${s && ifUp(L, d, s) ? 'Up' : 'Down'}`, ' Virtual RMAC Advertisement: No', ' NVE Flags: ', ` Interface Handle: 0x49000001`, ` Source Interface hold-down-time: 180`, ` Source Interface hold-up-time: 30`, ` Remaining hold-down time: 0 seconds`, ` Virtual Router MAC: ${d.vpc ? '0200.' + d.sysmac.slice(5) : 'N/A'}`, ` Interface state: ${up ? 'nve-intf-add-complete' : 'nve-intf-init'}`);
  return o.join('\n');
}
// ---------------------------------------------------------------------- show : MAC et L2RIB
function showMac(S, a) {
  const L = S.L, d = dev(S); const w = a.map(x => x.toLowerCase());
  let list = (L.c.macs[d.name] || []).slice();
  for (let k = 0; k < w.length; k++) {
    if (w[k] === 'vlan') { const v = +a[++k]; list = list.filter(m => m.vlan === v); }
    else if (w[k] === 'address') { const m = normMac(a[++k]); if (!m) return INV; list = list.filter(x => x.mac === m); }
    else if (w[k] === 'dynamic') list = list.filter(x => x.type === 'dynamic');
    else if (w[k] === 'interface') { const p = parseIfs(a.slice(k + 1)); if (!p) return INV; k += p.used; list = list.filter(x => x.port === shortIf(p.names[0])); }
    else return INV;
  }
  list.sort((x, y) => x.vlan - y.vlan || x.mac.localeCompare(y.mac));
  const o = ['Legend: ', '        * - primary entry, G - Gateway MAC, (R) - Routed MAC, O - Overlay MAC', '        age - seconds since last seen,+ - primary entry using vPC Peer-Link,', '        (T) - True, (F) - False, C - ControlPlane MAC, ~ - vsan,', '        (NA)- Not Applicable', '   VLAN     MAC Address      Type      age     Secure NTFY Ports', '---------+-----------------+--------+---------+------+----+------------------'];
  for (const m of list) o.push(`${m.g ? 'G' : m.remote ? 'C' : '*'}${lpad(m.vlan, 6)}     ${pad(m.mac, 17)}${pad(m.type, 9)}${pad(m.g ? '-' : '0', 10)}F      F    ${m.port}`);
  return o.join('\n');
}
const L2RIB_LEG = ['Flags -(Rmac):Router MAC (Stt):Static (L):Local (R):Remote (V):vPC link ', '(Dup):Duplicate (Spl):Split (Rcv):Recv (AD):Auto-Delete (D):Del Pending', '(S):Stale (C):Clear, (Ps):Peer Sync (O):Re-Originated (Nho):NH-Override', '(Pf):Permanently-Frozen, (Orp): Orphan', ''];
function showL2route(S, a) {
  const L = S.L, d = dev(S); if (!feat(d, 'nv overlay')) return '';
  const w = a.map(x => x.toLowerCase()); const kind = w[1] || '';
  if (w[0] !== 'evpn') return INV;
  const C = L.c; const imp = C.imp[d.name] || { l2: {}, ir: {} };
  const dup = mac => C.dups.some(x => x.mac === mac && x.det.includes(d.name));
  if (kind === 'mac') {
    const o = [...L2RIB_LEG, 'Topology    Mac Address    Prod   Flags         Seq No     Next-Hops      ', '----------- -------------- ------ ------------- ---------- ----------------'];
    const rows = [];
    for (const x of C.learned[d.name]) { if (!vniOfVlan(L, d, x.vlan) && !d.vlans[x.vlan]) continue; rows.push([x.vlan, x.h.mac, 'Local', (dup(x.h.mac) ? 'Dup,' : '') + 'L,' + (x.vpc ? 'V,' : ''), dup(x.h.mac) ? 5 : 0, x.port]); }
    for (const [vni, list] of Object.entries(imp.l2 || {})) for (const m of list) { if (rows.some(r => r[0] === m.vlan && r[1] === m.mac && r[2] === 'BGP' && r[5].startsWith(n2ip(m.vtep)))) continue; rows.push([m.vlan, m.mac, 'BGP', (dup(m.mac) ? 'Dup,' : '') + 'SplRcv', dup(m.mac) ? 4 : 0, `${n2ip(m.vtep)} (Label: ${m.vni})`]); }
    rows.sort((x, y) => x[0] - y[0] || x[1].localeCompare(y[1]));
    for (const r of rows) o.push(`${pad(r[0], 12)}${pad(r[1], 15)}${pad(r[2], 7)}${pad(r[3], 14)}${pad(r[4], 11)}${r[5]}`);
    return o.join('\n');
  }
  if (kind === 'mac-ip') {
    const o = [...L2RIB_LEG, 'Topology    Mac Address    Host IP         Prod   Flags         Seq No     Next-Hops      ', '----------- -------------- --------------- ------ ---------- ---------------'];
    for (const list of Object.values(C.arp[d.name] || {})) for (const x of list) o.push(`${pad(x.h.vlan, 12)}${pad(x.mac, 15)}${pad(n2ip(x.ip), 16)}${pad('HMM', 7)}${pad('L,', 14)}${pad(0, 11)}Local`);
    for (const list of Object.values(imp.l2 || {})) for (const m of list) if (m.ip != null) o.push(`${pad(m.vlan, 12)}${pad(m.mac, 15)}${pad(n2ip(m.ip), 16)}${pad('BGP', 7)}${pad('--', 14)}${pad(0, 11)}${n2ip(m.vtep)} (Label: ${m.vni})`);
    return o.join('\n');
  }
  if (kind === 'imet') {
    const o = ['Flags- (F): Originated From Fabric, (W): Originated from WAN', '', 'Topology ID VNI         Prod  IP Addr                                 Eth Tag PMSI-Flag Flags   Type Label(VNI)  Tunnel ID                               NFN Bitmap', '----------- ----------- ----- --------------------------------------- ------- --------- ------- ---- ----------- --------------------------------------- ----------'];
    for (const [vni, list] of Object.entries(imp.ir || {})) for (const p of list) { const vl = vlanOfVni(d, +vni); o.push(`${pad(vl, 12)}${pad(vni, 12)}${pad('BGP', 6)}${pad(n2ip(p), 40)}${pad(0, 8)}${pad(0, 10)}${pad('-', 8)}${pad(6, 5)}${pad(vni, 12)}${pad(n2ip(p), 40)}`); }
    return o.join('\n');
  }
  return caret(S, 'show l2route evpn ' + a.slice(1).join(' '), 3, '% Invalid command at \'^\' marker.');
}
// ---------------------------------------------------------------------- show : vPC, port-channel, journal
// show vpc consistency-parameters global : paramètres de type 1 comparés entre les deux pairs (extrait)
function vpcConsRows(L, d) {
  const n = nveIf(d), vt = L.c.vni[d.name] || {};
  const l2 = Object.values(vt).filter(v => v && typeof v === 'object' && !v.l3).map(v => v.vni).sort((x, y) => x - y);
  const maps = Object.values(d.vlans).filter(v => v.vni != null).length;
  const lo = n && n.nve.src ? getIf(d, n.nve.src) : null; const sec = lo && lo.sec[0] ? n2ip(lo.sec[0].ip) : '0.0.0.0';
  const svis = Object.values(d.ifs).filter(i => i.k === 'vlan' && !i.shut).map(i => +i.name.slice(4)).sort((x, y) => x - y);
  return [
    ['Vlan to Vn-segment Map', '1', `${maps} Relevant Map(s)`],
    ['STP Mode', '1', 'Rapid-PVST'],
    ['STP Disabled', '1', 'None'],
    ['STP Loopguard', '1', 'Disabled'],
    ['STP Bridge Assurance', '1', 'Enabled'],
    ['Nve Admin State, Src Admin State, Secondary IP, Host Reach Mode', '1', n ? `${n.shut ? 'Down' : 'Up'}, ${lo && !lo.shut ? 'Up' : 'Down'}, ${sec}, ${n.nve.hr ? 'CP' : 'DP'}` : '-'],
    ['Nve Vni Configuration', '1', l2.length ? l2.join(',') : '-'],
    ['Interface-vlan admin up', '2', svis.length ? compress(svis) : '-'],
    ['Allowed VLANs', '-', compress(Object.keys(d.vlans).map(Number))],
    ['Local suspended VLANs', '-', '-'],
  ];
}
function showVpcCons(S, a) {
  const L = S.L, d = dev(S); const w = (a[0] || '').toLowerCase();
  if (!w) return INC;
  if (!'global'.startsWith(w)) return 'vpc'.startsWith(w) ? '% Ce simulateur ne détaille que « show vpc consistency-parameters global »' : INV;
  const v = L.c.vpc[d.name]; const peer = v && v.adj ? L.D[v.peer] : null;
  const mine = vpcConsRows(L, d), other = peer ? vpcConsRows(L, peer) : null;
  const wrap = (t, n) => { const out = []; let cur = ''; for (const x of String(t).split(' ')) { if (cur && (cur + ' ' + x).length > n) { out.push(cur); cur = x; } else cur = cur ? cur + ' ' + x : x; } out.push(cur); return out; };
  const o = ['', '    Legend:', '        Type 1 : vPC will be suspended in case of mismatch', '', 'Name                        Type  Local Value            Peer Value             ', '-------------               ----  ---------------------- -----------------------'];
  mine.forEach((r, k) => {
    const nm = wrap(r[0], 27), lv = wrap(r[2], 22), pv = wrap(other ? other[k][2] : '-', 22);
    for (let j = 0; j < Math.max(nm.length, lv.length, pv.length); j++) o.push(`${pad(nm[j] || '', 28)}${pad(j ? '' : r[1], 6)}${pad(lv[j] || '', 23)}${pv[j] || ''}`.trimEnd());
  });
  return o.join('\n');
}
function showVpc(S, a) {
  const L = S.L, d = dev(S); if (!feat(d, 'vpc')) return '';
  if (a[0] && 'consistency-parameters'.startsWith(a[0].toLowerCase())) return showVpcCons(S, a.slice(1));
  if (a[0] && !'brief'.startsWith(a[0].toLowerCase())) return INV;
  if (!d.vpc) return 'vPC domain id                     : Not configured';
  const v = L.c.vpc[d.name] || { adj: false, ka: false, vpcs: {}, why: 'peer-keepalive not configured', role: 'none established' };
  const pl = v.pl ? getIf(d, v.pl) : null;
  const vl = pl ? (pl.allowed ? compress(pl.allowed.filter(x => d.vlans[x])) : compress(Object.keys(d.vlans).map(Number))) : '-';
  const o = ['Legend:', '                (*) - local vPC is down, forwarding via vPC peer-link', '', `vPC domain id                     : ${d.vpc.dom}`, `Peer status                       : ${v.why}`, `vPC keep-alive status             : ${v.ka ? 'peer is alive' : d.vpc.ka ? 'Suspended (Destination IP not reachable)' : 'peer-keepalive not configured'}`, `Configuration consistency status  : ${v.adj ? 'success' : 'failed'}`, `Per-vlan consistency status       : ${v.adj ? 'success' : 'failed'}`, `Type-2 consistency status         : ${v.adj ? 'success' : 'failed'}`, `vPC role                          : ${v.role}`, `Number of vPCs configured         : ${Object.keys(v.vpcs).length}`, `Peer Gateway                      : ${d.vpc.peerGw ? 'Enabled' : 'Disabled'}`, 'Dual-active excluded VLANs        : -', 'Graceful Consistency Check        : Enabled', 'Auto-recovery status              : Disabled', `Delay-restore status              : Timer is off.(timeout = ${d.vpc.delay || 30}s)`, 'Delay-restore SVI status          : Timer is off.(timeout = 10s)', 'Operational Layer3 Peer-router    : Disabled', 'Virtual-peerlink mode             : Disabled', '', 'vPC Peer-link status', '---------------------------------------------------------------------', 'id    Port   Status Active vlans    ', '--    ----   ------ -------------------------------------------------'];
  if (pl) o.push(`1     ${pad(shortIf(pl.name), 7)}${pad(v.plUp && v.adj ? 'up' : 'down', 7)}${v.adj ? vl : '-'}`);
  o.push('', '', 'vPC status', '----------------------------------------------------------------------------', 'Id    Port          Status Consistency Reason                Active vlans', '--    ------------  ------ ----------- ------                ---------------');
  for (const [id, x] of Object.entries(v.vpcs)) o.push(`${pad(id, 6)}${pad(shortIf(x.po), 14)}${pad(x.up ? 'up' : 'down*', 7)}${pad(x.cons, 12)}${pad(x.reason, 22)}${x.up ? compress(x.vlans.filter(y => d.vlans[y])) : '-'}`);
  return o.join('\n');
}
function showPoSum(S) {
  const L = S.L, d = dev(S);
  const o = ['Flags:  D - Down        P - Up in port-channel (members)', '        I - Individual  H - Hot-standby (LACP only)', '        s - Suspended   r - Module-removed', '        b - BFD Session Wait', '        S - Switched    R - Routed', '        U - Up (port-channel)', '        p - Up in delay-lacp mode (member)', '        M - Not in use. Min-links not met', '--------------------------------------------------------------------------------', 'Group Port-       Type     Protocol  Member Ports       ', '      Channel', '--------------------------------------------------------------------------------'];
  for (const po of Object.values(d.ifs).filter(i => i.k === 'po').sort((a, b) => ifOrder(a.name, b.name))) {
    const g = +po.name.replace('port-channel', ''); const up = ifUp(L, d, po);
    const mem = Object.values(d.ifs).filter(i => i.k === 'eth' && i.cg === g).sort((a, b) => ifOrder(a.name, b.name)).map(i => `${shortIf(i.name)}(${memberUp(L, d, i) ? 'P' : i.shut ? 'D' : 's'})`);
    o.push(`${pad(g, 6)}${pad(`Po${g}(${po.sw ? 'S' : 'R'}${up ? 'U' : 'D'})`, 12)}${pad('Eth', 9)}${pad(mem.length && Object.values(d.ifs).find(i => i.cg === g).cgm !== 'on' ? 'LACP' : 'NONE', 10)}${mem.join('   ')}`);
  }
  return o.join('\n');
}
function showLog(S, a) {
  const d = dev(S); const w = a.map(x => x.toLowerCase());
  let lines = d.logbuf.slice(); if (w[0] === 'last') lines = lines.slice(-(+a[1] || 10));
  return lines.join('\n');
}
// ---------------------------------------------------------------------- ping depuis un commutateur
function doPing(S, a) {
  const L = S.L, d = dev(S); const ip = ip2n(a[0]); if (ip == null) return a[0] ? `% Invalid host/interface ${a[0]}` : INV;
  let vrf = 'default', src = null, size = 56, df = false, count = 5;
  for (let k = 1; k < a.length; k++) {
    const w = a[k].toLowerCase();
    if (w === 'vrf') vrf = a[++k];
    else if (w === 'source') { src = ip2n(a[++k]); if (src == null) return INV; }
    else if (w === 'source-interface') { const p = parseIfs(a.slice(k + 1)); if (!p) return INV; k += p.used; const i = getIf(d, p.names[0]); if (!i || i.ip == null) return `% Invalid source interface`; src = i.ip; }
    else if (w === 'packet-size') { size = +a[++k]; if (!(size >= 1 && size <= 65468)) return INV; }
    else if (w === 'df-bit') df = true;
    else if (w === 'count') { count = +a[++k]; if (!(count >= 1 && count <= 655350)) return INV; count = Math.min(count, 10); }
    else if (w === 'timeout' || w === 'interval') k++;
    else return INV;
  }
  if (vrf !== 'default' && !d.vrfDefs[vrf] && vrf !== 'management') return `% VRF ${vrf} does not exist`;
  let ok = false, why = '';
  if (vrf === 'default') {
    const r = lookup(L, d.name, ip);
    if (!r) why = 'noroute';
    else {
      if (src == null) src = egressIp(L, d, ip) ?? (ownsIp(d, ip) ? ip : null);
      if (src != null && !ownsIp(d, src)) why = 'badsrc';
      const o = ownerOf(L, ip, 'default');
      if (!why && o && (o.d === d || reach(L, o.d.name, src))) {
        ok = true;
        if (o.d !== d && size + 28 > L.c.pmtuDev(d.name, o.d.name)) { if (df) { ok = false; why = 'mtu'; } }
      }
    }
  } else {
    const rib = (L.c.vrib[d.name] || {})[vrf] || {}; const r = lookupIn(rib, ip);
    if (r && r.paths[0].src === 'local') ok = true;
    else if (r && (r.paths[0].src === 'hmm' || r.paths[0].src === 'direct')) { const T = hostByIp(L, ip); const e = L.spec.ext; ok = !!(T && (L.c.learned[d.name] || []).some(x => x.h === T)) || !!(e && ip2n(e.ip) === ip && l3Ifs(L, d, vrf).some(i => inNet(ip, i.ip, i.len))); }
    else why = r ? 'anycast' : 'noroute';
  }
  L.ev.push({ t: 'ping', dev: d.name, dst: ip, vrf, ok, size, df, src });
  const hd = `PING ${n2ip(ip)} (${n2ip(ip)})${src != null && vrf === 'default' ? ' from ' + n2ip(src) : ''}: ${size} data bytes`;
  const o = [hd]; const rtt = [];
  for (let k = 0; k < count; k++) {
    if (ok) { const t = 0.6 + (hash(String(ip) + k) % 900) / 1000; rtt.push(t); o.push(`${size + 8} bytes from ${n2ip(ip)}: icmp_seq=${k} ttl=${ownsIp(d, ip) ? 255 : 253} time=${t.toFixed(3)} ms`); }
    else o.push(why === 'noroute' ? `ping: sendto ${n2ip(ip)} 64 chars, No route to host` : `Request ${k} timed out`);
  }
  o.push('', `--- ${n2ip(ip)} ping statistics ---`, `${count} packets transmitted, ${ok ? count : 0} packets received, ${ok ? '0.00' : '100.00'}% packet loss`);
  if (ok) o.push(`round-trip min/avg/max = ${Math.min(...rtt).toFixed(3)}/${(rtt.reduce((x, y) => x + y, 0) / rtt.length).toFixed(3)}/${Math.max(...rtt).toFixed(3)} ms`);
  return o.join('\n');
}

// ---------------------------------------------------------------------- table des commandes EXEC
function doCopy(S, a) {
  const L = S.L, d = dev(S); const w = a.map(x => x.toLowerCase());
  if (!(w[0] && 'running-config'.startsWith(w[0]) && w[1] && 'startup-config'.startsWith(w[1]))) return INV;
  d.saved = runningText(L, d); L.ev.push({ t: 'save', dev: d.name });
  return '[########################################] 100%\nCopy complete, now saving to disk (please wait)...\nCopy complete.';
}
function doClear(kind) {
  return (S, a) => {
    const L = S.L, d = dev(S);
    if (kind === 'bgp') { if (!d.bgp) return ''; for (const ip of Object.keys(d.bgp.nbrs)) { const st = L.c.nb[d.name][ip]; if (st && st.state === 'Established') { emit(L, d.name, `%BGP-5-ADJCHANGE:  bgp-${d.bgp.asn} [${7000 + hash(d.name) % 900}] (default) neighbor ${n2ip(+ip)} Down - sent:  cease`); L.st.since['b|' + d.name + '|' + ip] = now(); emit(L, d.name, `%BGP-5-ADJCHANGE:  bgp-${d.bgp.asn} [${7000 + hash(d.name) % 900}] (default) neighbor ${n2ip(+ip)} Up`); } } L.ev.push({ t: 'clear-bgp', dev: d.name }); return ''; }
    if (kind === 'ospf') { for (const x of L.c.adj) for (const e of [x.a, x.b]) if (e.d === d && x.st === 'FULL') L.st.since['o|' + d.name + '|' + e.i.name] = now(); return ''; }
    if (kind === 'mac') { L.ev.push({ t: 'clear-mac', dev: d.name }); return ''; }
    return '';
  };
}
const SHOW = [
  C_('show running-config', showRun, { rest: 1, sub: [['interface', 'Show interface configuration'], ['bgp', 'Show bgp running configuration'], ['ospf', 'Show ospf running configuration'], ['nv', 'Show nv running configuration'], ['vpc', 'Show vPC running configuration'], ['vlan', 'Show vlan running configuration'], ['vrf', 'Show vrf running configuration'], ['evpn', 'Show evpn running configuration']] }),
  C_('show startup-config', S => { const d = dev(S); return d.saved ? `!Command: show startup-config\n!Startup config saved at: ${ctime()}\n\n${d.saved}\n` : '!Command: show startup-config\n!No startup configuration'; }),
  C_('show version', showVersion),
  C_('show feature', showFeature),
  C_('show hostname', S => dev(S).host),
  C_('show clock', () => { const t = new Date(); return t.toTimeString().slice(0, 8) + '.' + String(t.getMilliseconds()).padStart(3, '0') + ' CET ' + DAYS[t.getDay()] + ' ' + MON[t.getMonth()] + ' ' + t.getDate() + ' ' + t.getFullYear() + '\nTime source is NTP'; }),
  C_('show interface', showInterface, { rest: 1, sub: [['brief', 'Show brief info of interface'], ['status', 'Show interface line status']], ph: '<interface>' }),
  C_('show ip interface brief', showIpIntBrief, { rest: 1, sub: [['vrf', 'Display per-VRF information']] }),
  C_('show ip route', showIpRoute, { rest: 1, sub: [['vrf', 'Display per-VRF information'], ['summary', 'Summary information'], ['ospf', 'OSPF routes'], ['bgp', 'BGP routes'], ['direct', 'Directly connected routes'], ['static', 'Static routes']], ph: 'A.B.C.D[/LEN]' }),
  C_('show ip arp', showArp, { rest: 1, sub: [['vrf', 'Display per-VRF information']] }),
  C_('show ip ospf', showOspf, { need: 'ospf' }),
  C_('show ip ospf neighbors', showOspfNbr, { need: 'ospf' }),
  C_('show ip ospf interface brief', showOspfIfBrief, { need: 'ospf' }),
  C_('show ip pim neighbor', showPimNbr, { need: 'pim' }),
  C_('show ip ospf database', showOspfDb, { rest: 1, need: 'ospf' }),
  C_('show system mode', showSysMode),
  C_('show nve vni summary', showNveVniSum, { need: 'nv overlay' }),
  C_('show bgp l2vpn evpn', showBgpEvpn, { rest: 1, need: 'bgp', sub: [['summary', 'Summary of BGP neighbor status'], ['neighbors', 'Show BGP neighbors'], ['route-type', 'Display routes of a given EVPN route type'], ['vni-id', 'Display routes for a VNI'], ['E.E.E', 'MAC address'], ['A.B.C.D', 'IP address']] }),
  C_('show bgp l2vpn evpn summary', showBgpSum, { need: 'bgp' }),
  C_('show bgp l2vpn evpn neighbors', showBgpNbr, { rest: 1, need: 'bgp', ph: 'A.B.C.D [advertised-routes|routes]' }),
  C_('show nve peers', showNvePeers, { rest: 1, need: 'nv overlay' }),
  C_('show nve vni', showNveVni, { rest: 1, need: 'nv overlay', sub: [['ingress-replication', 'Show ingress replication list']] }),
  C_('show nve interface', showNveIf, { rest: 1, need: 'nv overlay', sub: [['nve1', 'NVE interface'], ['detail', 'Detailed information']] }),
  C_('show vxlan', showVxlan, { need: 'vn-segment-vlan-based' }),
  C_('show vlan', showVlan, { rest: 1, sub: [['brief', 'VLAN summary information']] }),
  C_('show vrf', showVrf, { rest: 1 }),
  C_('show mac address-table', showMac, { rest: 1, sub: [['vlan', 'Display entries in a VLAN'], ['address', 'Display entries for a MAC address'], ['dynamic', 'Display dynamic entries'], ['interface', 'Display entries on an interface']] }),
  C_('show l2route', showL2route, { rest: 1, need: 'nv overlay', sub: [['evpn', 'EVPN information']] }),
  C_('show vpc', showVpc, { rest: 1, need: 'vpc', sub: [['brief', 'Brief vPC information'], ['consistency-parameters', 'Show vPC consistency parameters']] }),
  C_('show port-channel summary', showPoSum),
  C_('show logging logfile', showLog),
  C_('show logging last', showLog, { rest: 1, ph: '<1-9999>' }),
];
const CMD = {
  exec: [
    ...SHOW,
    C_('ping', doPing, { rest: 1, ph: 'A.B.C.D [vrf WORD] [source A.B.C.D|source-interface IF] [packet-size N] [df-bit] [count N]' }),
    C_('configure terminal', S => { S.mode = 'conf'; S.ctx = {}; return 'Enter configuration commands, one per line. End with CNTL/Z.'; }),
    C_('copy', doCopy, { rest: 1, sub: [['running-config', 'Copy running configuration']] }),
    C_('clear bgp l2vpn evpn', doClear('bgp'), { rest: 1, need: 'bgp', ph: '*|A.B.C.D' }),
    C_('clear bgp all', doClear('bgp'), { rest: 1, need: 'bgp', ph: '*' }),
    C_('clear ip ospf neighbor', doClear('ospf'), { rest: 1, need: 'ospf', ph: '*' }),
    C_('clear mac address-table dynamic', doClear('mac'), { rest: 1 }),
    C_('terminal length', () => '', { rest: 1, ph: '<0-511>' }),
    C_('terminal monitor', () => ''),
    C_('end', () => ''),
    C_('exit', () => ''),
  ],
  ...CFG,
};
const HELP = { show: 'Show running system information', ping: 'Test network reachability', configure: 'Enter configuration mode', terminal: 'Configure terminal settings', copy: 'Copy from one file to another', clear: 'Reset functions', end: 'Go to exec mode', exit: 'Exit from command interpreter', feature: 'Command to enable/disable features', hostname: 'Configure system\'s host name', interface: 'Configure interfaces', router: 'Enable a routing process', vlan: 'Vlan commands', vrf: 'Configure VRF parameters', evpn: 'Ethernet Virtual Private Network', nv: 'NVE Overlay configuration', fabric: 'Fabric forwarding configuration', 'route-map': 'Create route-map or enter route-map command mode', vpc: 'Configure vPC parameters', ip: 'Configure IP features', l2rib: 'L2RIB configuration', description: 'Enter description of maximum 254 characters', shutdown: 'Enable/disable an interface', switchport: 'Configure switchport parameters', mtu: 'Configure mtu for the port', 'channel-group': 'Configure port channel parameters', 'source-interface': 'Source interface for NVE', 'host-reachability': 'Hostreachability Protocol', member: 'Add Virtual Network Identifier membership', 'ingress-replication': 'Ingress Replication for VNI', 'mcast-group': 'Mcast group for VNI', 'suppress-arp': 'Enable ARP suppression for VNI', name: 'Set the name of the VLAN', 'vn-segment': 'VN Segment id', vni: 'Virtual Network Identifier', rd: 'VPN Route Distinguisher', 'route-target': 'Specify Target VPN Extended Communities', 'address-family': 'Configure an address-family', 'router-id': 'Specify the IP address to use as router-id', 'log-adjacency-changes': 'Log changes in adjacency state', 'log-neighbor-changes': 'Log a message for neighbor up/down event', neighbor: 'Configure a BGP neighbor', 'remote-as': 'Specify Autonomous System Number of the neighbor', 'update-source': 'Specify source of BGP session and updates', 'send-community': 'Send Community attribute to this neighbor', 'route-reflector-client': 'Configure a neighbor as Route reflector client', advertise: 'Advertise routes', network: 'Configure an IP prefix to advertise', redistribute: 'Configure redistribution', 'peer-keepalive': 'Keepalive/Hello with peer switch', 'peer-switch': 'Enable peer switch on vPC pair switches', 'peer-gateway': 'Enable L3 forwarding for packets destined to peer\'s gateway mac-address', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', bgp: 'Display BGP information', l2vpn: 'Display L2VPN information', nve: 'Display NVE information', peers: 'Display NVE Peers', vxlan: 'Show VXLAN information', 'mac': 'MAC configuration commands', 'address-table': 'Display MAC Address Table', l2route: 'Display L2RIB information', ospf: 'Display OSPF information', neighbors: 'Neighbor information', route: 'Display IP routing information', arp: 'Display ARP information', version: 'Show the software version', logging: 'Show logging configuration and contents of logfile', 'port-channel': 'Port-channel information', member_: '' };
function words(S, line) {
  const d = dev(S); const ends = /\s$/.test(line) || line === '';
  let toks = tokenize(line); let list = CMD[S.mode];
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = CMD.exec; }
  else if (isCfg(S.mode) && toks[0] && 'show'.startsWith(toks[0].toLowerCase()) && toks[0].length > 1) list = CMD.exec;
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  list = list.filter(c => avail(d, c, S));
  if (isCfg(S.mode) && list !== CMD.exec) { let m = PARENT[S.mode]; while (m) { list = list.concat(CMD[m].filter(c => avail(d, c, null) && !list.some(x => x.w.join(' ') === c.w.join(' ')))); m = PARENT[m]; } }
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase();
  const opts = new Map();
  for (const c of list) {
    const w = c.w; const n = Math.min(prev.length, w.length); let ok = true;
    for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; }
    if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest && prev.length === w.length) { (c.sub || []).forEach(([s, dd]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, dd); }); if (c.ph && !part) opts.set(c.ph, ''); }
    if (prev.length === w.length && !part && (!c.ph || c.sub)) opts.set('<CR>', '');
  }
  return opts;
}
function help(S, line) {
  if (S.host) return 'Commandes disponibles : ping, ip addr, ip -br addr, ip route, ip neigh, hostname, clear, help';
  const o = words(S, line || '');
  if (!o.size) return '% Invalid command at \'^\' marker.';
  const ks = [...o.keys()].sort((a, b) => (a === '<CR>') - (b === '<CR>') || a.localeCompare(b));
  const w = Math.max(...ks.map(k => k.length)) + 2;
  return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n');
}
function complete(S, line) {
  if (S.host) {
    const t = tokenize(line); if (t.length !== 1 || /\s$/.test(line)) return null;
    const c = ['ping', 'ip', 'hostname', 'clear', 'help'].filter(x => x.startsWith(t[0])); return c.length === 1 ? c[0] + ' ' : null;
  }
  if (/\s$/.test(line) || !line.trim()) return null;
  const o = [...words(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  const toks = tokenize(line), last = toks[toks.length - 1];
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' ';
  const p = parseIfs([last]); if (p && p.names.length === 1 && /\d/.test(last) && p.names[0] !== last) return line.slice(0, line.length - last.length) + p.names[0] + ' ';
  return null;
}

// ---------------------------------------------------------------------- shell des serveurs (Debian 13)
const macColon = m => m.replace(/\./g, '').match(/.{2}/g).join(':');
function hostExec(S, line) {
  const L = S.L, h = hostSpec(L, S.name), st = L.H[S.name];
  const raw = String(line).trim(); if (!raw) return { out: '' };
  const t = tokenize(raw.replace(/\s*\|.*$/, '')); const c = t[0];
  if (c === 'clear') return { clear: true, out: '' };
  if (c === 'help') return { out: help(S) };
  if (c === 'hostname') return { out: S.name };
  if (c === 'exit' || c === 'logout') return { out: 'logout\n(session conservée dans le simulateur)' };
  if (c === 'whoami') return { out: 'root' };
  if (c === 'ifconfig' || c === 'arp' || c === 'netstat' || c === 'route') return { out: `bash: ${c}: command not found` };
  const nic = h.nic || 'ens192';
  const ups = hostLeafs(L, h).length > 0;
  if (c === 'ip') {
    let args = t.slice(1); const brief = args[0] === '-br' || args[0] === '-brief'; if (brief) args = args.slice(1);
    const obj = (args[0] || '').toLowerCase();
    if (!obj || 'help'.startsWith(obj) && obj) return { out: 'Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\nwhere  OBJECT := { address | link | neigh | route | ... }' };
    if ('address'.startsWith(obj) || obj === 'a' || obj === 'addr') {
      const bc = n2ip((ip2n(h.ip) | (~len2mask(h.len) >>> 0)) >>> 0);
      if (brief) return { out: `lo               UNKNOWN        127.0.0.1/8 ::1/128 \n${pad(nic, 17)}${pad(ups ? 'UP' : 'DOWN', 15)}${h.ip}/${h.len} ` };
      return { out: `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n2: ${nic}: <BROADCAST,MULTICAST,UP${ups ? ',LOWER_UP' : ''}> mtu ${h.mtu || 1500} qdisc mq state ${ups ? 'UP' : 'DOWN'} group default qlen 1000\n    link/ether ${macColon(h.mac)} brd ff:ff:ff:ff:ff:ff\n    altname enp11s0\n    inet ${h.ip}/${h.len} brd ${bc} scope global ${nic}\n       valid_lft forever preferred_lft forever` };
    }
    if ('route'.startsWith(obj) || obj === 'r') return { out: `default via ${h.gw} dev ${nic} onlink \n${n2ip(netOf(ip2n(h.ip), h.len))}/${h.len} dev ${nic} proto kernel scope link src ${h.ip} ` };
    if ('neighbour'.startsWith(obj) || 'neighbor'.startsWith(obj) || obj === 'n') {
      const rows = Object.entries(st.neigh).map(([ip, x]) => x.mac ? `${ip} dev ${nic} lladdr ${macColon(x.mac)} REACHABLE` : `${ip} dev ${nic} FAILED`);
      return { out: rows.join('\n') };
    }
    if ('link'.startsWith(obj) || obj === 'l') return { out: `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: ${nic}: <BROADCAST,MULTICAST,UP${ups ? ',LOWER_UP' : ''}> mtu ${h.mtu || 1500} qdisc mq state ${ups ? 'UP' : 'DOWN'} mode DEFAULT group default qlen 1000\n    link/ether ${macColon(h.mac)} brd ff:ff:ff:ff:ff:ff` };
    return { out: `Object "${args[0]}" is unknown, try "ip help".` };
  }
  if (c === 'ping') {
    let count = null, size = 56, df = false, dst = null, quiet = false;
    for (let k = 1; k < t.length; k++) {
      const w = t[k];
      if (w === '-c') { count = +t[++k]; if (!(count >= 1)) return { out: `ping: invalid argument: '${t[k]}'` }; }
      else if (w === '-s') { size = +t[++k]; if (!(size >= 0 && size <= 65507)) return { out: `ping: invalid argument: '${t[k]}': out of range: 0 <= value <= 65507` }; }
      else if (w === '-M') { const v = t[++k]; if (!['do', 'dont', 'want', 'probe'].includes(v)) return { out: `ping: invalid -M argument: ${v}` }; df = v === 'do' || v === 'probe'; }
      else if (w === '-W' || w === '-i' || w === '-I' || w === '-w') k++;
      else if (w === '-q') quiet = true;
      else if (/^-c\d+$/.test(w)) count = +w.slice(2);
      else if (/^-s\d+$/.test(w)) size = +w.slice(2);
      else if (w[0] === '-') return { out: `ping: invalid option -- '${w.slice(1)}'` };
      else dst = w;
    }
    if (!dst) return { out: 'ping: usage error: Destination address required' };
    const ip = ip2n(dst); if (ip == null) return { out: `ping: ${dst}: Name or service not known` };
    const n = Math.min(count || 4, 10);
    const r = hostPing(L, h.name, ip, size, df);
    L.ev.push({ t: 'hping', host: h.name, dst: ip, ok: r.ok, size, df, why: r.why });
    // cache ARP du serveur
    const sameNet = inNet(ip, ip2n(h.ip), h.len); const T = hostByIp(L, ip);
    if (sameNet) st.neigh[dst] = r.ok || r.why === 'mtu' || r.why === 'dup' ? { mac: T ? T.mac : null } : { mac: null };
    else { const A = hostLeafs(L, h)[0]; const svi = A && getIf(A.d, 'Vlan' + h.vlan); st.neigh[h.gw] = svi && ifUp(L, A.d, svi) && svi.ip === ip2n(h.gw) ? { mac: svi.agw && A.d.agwMac ? A.d.agwMac : A.d.sysmac } : { mac: null }; }
    const o = [`PING ${dst} (${dst}) ${size}(${size + 28}) bytes of data.`]; const rtt = [];
    if (r.why === 'local-mtu') { for (let k = 0; k < n; k++) o.push(`ping: local error: message too long, mtu=${h.mtu || 1500}`); }
    else if (r.ok) { for (let k = 1; k <= n; k++) { const t = (r.routed ? 0.31 : 0.21) + (hash(dst + k) % 200) / 1000; rtt.push(t); if (!quiet) o.push(`${size + 8} bytes from ${dst}: icmp_seq=${k} ttl=${r.ttl} time=${t.toFixed(3)} ms`); } }
    else if (['no-arp', 'no-gw', 'src-unlearned'].includes(r.why)) { for (let k = 1; k <= n; k++) if (k % 3 === 1 || k === n) o.push(`From ${h.ip} icmp_seq=${k} Destination Host Unreachable`); }
    o.push('', `--- ${dst} ping statistics ---`);
    const ms = (n - 1) * 1000 + 3 + hash(dst) % 60;
    if (r.ok) o.push(`${n} packets transmitted, ${n} received, 0% packet loss, time ${ms}ms`, (() => { const avg = rtt.reduce((x, y) => x + y, 0) / rtt.length; const mdev = Math.sqrt(rtt.reduce((x, y) => x + (y - avg) ** 2, 0) / rtt.length); return `rtt min/avg/max/mdev = ${Math.min(...rtt).toFixed(3)}/${avg.toFixed(3)}/${Math.max(...rtt).toFixed(3)}/${mdev.toFixed(3)} ms`; })());
    else if (r.why === 'local-mtu' || ['no-arp', 'no-gw', 'src-unlearned'].includes(r.why)) o.push(`${n} packets transmitted, 0 received, +${n} errors, 100% packet loss, time ${ms}ms`);
    else o.push(`${n} packets transmitted, 0 received, 100% packet loss, time ${ms}ms`);
    if (count == null) o.splice(o.lastIndexOf(''), 0, '^C');
    return { out: o.join('\n') };
  }
  return { out: `bash: ${c}: command not found` };
}

// ---------------------------------------------------------------------- API des objectifs
const api = {
  ip2n, n2ip,
  dev: (L, n) => L.D[n],
  ifc: (L, n, ifn) => getIf(L.D[n], ifn),
  up: (L, n, ifn) => { const i = getIf(L.D[n], ifn); return !!i && ifUp(L, L.D[n], i); },
  ospf: (L, a, b) => { const x = L.c.adj.find(z => (z.a.d.name === a && z.b.d.name === b) || (z.a.d.name === b && z.b.d.name === a)); return x ? x.st : null; },
  ospfAll: (L, a, b) => L.c.adj.filter(z => (z.a.d.name === a && z.b.d.name === b) || (z.a.d.name === b && z.b.d.name === a)).map(z => z.st),
  oif: (L, n, ifn) => L.c.oif[n + '|' + ifn] || null,
  route: (L, n, p) => (L.c.rib[n] || {})[p] || null,
  vroute: (L, n, vrf, p) => (((L.c.vrib[n] || {})[vrf]) || {})[p] || null,
  bgp: (L, n, ip) => (L.c.nb[n] || {})[typeof ip === 'string' ? ip2n(ip) : ip] || null,
  bgpUp: (L, a, b) => Object.values(L.c.nb[a] || {}).some(s => s.peer === b && s.state === 'Established' && s.evpn) && Object.values(L.c.nb[b] || {}).some(s => s.peer === a && s.state === 'Established' && s.evpn),
  nbr: (L, n, ip) => { const d = L.D[n]; return d.bgp ? d.bgp.nbrs[ip2n(ip)] || null : null; },
  vni: (L, n, v) => (L.c.vni[n] || {})[v] || null,
  vtep: (L, n) => { const v = vtep(L, L.D[n]); return v == null ? null : n2ip(v); },
  peers: (L, n) => Object.keys(L.c.peers[n] || {}).map(x => n2ip(+x)),
  ir: (L, n, v) => (((L.c.imp[n] || {}).ir || {})[v] || []).map(n2ip),
  macs: (L, n) => L.c.macs[n] || [],
  macAt: (L, n, mac) => (L.c.macs[n] || []).filter(m => m.mac === mac),
  learned: (L, n) => (L.c.learned[n] || []).map(x => x.h.name),
  rin: (L, n, f) => Object.values(L.c.rin[n] || {}).filter(e => !f || f(e)),
  best: (L, n, f) => Object.values(L.c.rin[n] || {}).map(e => e.paths.find(p => p.best)).filter(p => p && (!f || f(p.r, p))),
  ping: (L, h, ip, size, df) => hostPing(L, h, ip, size, df).ok,
  path: (L, h, ip, size, df) => hostPing(L, h, ip, size, df),
  ev: (L, t, f) => (L.ev || []).some(e => e.t === t && (!f || f(e))),
  vpc: (L, n) => L.c.vpc[n] || null,
  dups: L => L.c.dups,
  saved: (L, n) => !!L.D[n].saved && L.D[n].saved === runningText(L, L.D[n]),
  running: (L, n) => runningText(L, L.D[n]),
  pmtu: (L, a, b) => L.c.pmtuDev(a, b),
  agw: (L, n, vlan) => { const d = L.D[n], i = getIf(d, 'Vlan' + vlan); return i && ifUp(L, d, i) && i.agw && d.agwMac ? { ip: i.ip == null ? null : n2ip(i.ip) + '/' + i.len, mac: d.agwMac, vrf: i.vrf } : null; },
  l3: (L, n, vrf) => (L.c.l3[n] || {})[vrf] || null,
  hostUp: (L, h) => !!L.H[h] && L.H[h].up,
  rmac: (L, n) => L.D[n].sysmac,
};

// ---------------------------------------------------------------------- persistance
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, H: L.H, ev: (L.ev || []).slice(-300), since: L.st.since, t0: L.t0 }); }
function restore(spec, snap) {
  const L = createLab(spec);
  let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || !s.D) return L;
  L.quiet = true;
  for (const n of Object.keys(L.D)) if (s.D[n]) L.D[n] = s.D[n];
  for (const n of Object.keys(L.H)) if (s.H && s.H[n]) L.H[n] = s.H[n];
  L.ev = s.ev || []; L.st.since = s.since || {}; L.t0 = s.t0 || L.t0;
  compute(L); L.st.prev = sigOf(L); L.quiet = false;
  return L;
}

G.VX = { createLab, session, exec, prompt, help, complete, compute, api, snapshot, restore, util: { ip2n, n2ip, pfx, hash, shortIf, ifUp, getIf, hostPing, vtep, runningText, phys, ospfRid } };
})(typeof window !== 'undefined' ? window : globalThis);
