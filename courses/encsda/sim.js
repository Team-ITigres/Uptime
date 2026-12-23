/* Uptime — cours SD-Access, LISP et VXLAN (ENCOR 1.3 et 2.3) : modèle pur (sans DOM) de la fabric de campus d'Aurora.
   Underlay IS-IS (adjacences, joignabilité des RLOC, MTU), LISP (base locale, enregistrements, résolution, ETR par défaut, Pub/Sub),
   VXLAN, sorties vers le routeur de fusion (BGP par VRF), handoff de couche 2, points d'accès de fabric, étiquettes SGT, et un îlot VXLAN EVPN.
   Une mission part toujours du réseau sain décrit ici, puis applique ses défauts : tout le reste est recalculé par compute().
   L'interpréteur IOS XE vit dans engine.js, la console de type contrôleur dans console.js ; ils partagent l'état L. */
(function (G) {
'use strict';
const NS = G.ENSD = G.ENSD || {};

// ---------------------------------------------------------------- outils
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const netOf = (ip, l) => (ip2n(ip) & len2mask(l)) >>> 0;
const inNet = (ip, pfx) => { const [a, l] = pfx.split('/'); return ip2n(ip) != null && netOf(ip, +l) === netOf(a, +l); };
const netStr = (ip, l) => n2ip(netOf(ip, l)) + '/' + l;
const two = x => String(x).padStart(2, '0'), pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const clone = o => JSON.parse(JSON.stringify(o));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${lpad(d.getDate(), 2)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const age = t => { const s = Math.max(0, (Date.now() - t) / 1000 | 0), d = s / 86400 | 0; return d >= 7 ? `${d / 7 | 0}w${d % 7}d` : d ? `${d}d${two((s % 86400) / 3600 | 0)}h` : [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':'); };
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['vlan', 'Vl', 'Vlan'], ['nve', 'nve', 'nve']];
function normIf(t) { const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t || '').trim()); if (!m) return null; const k = m[1].toLowerCase(), h = IFT.filter(x => x[0].startsWith(k)); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(x[1].length) : n; };

// ---------------------------------------------------------------- le plan d'Aurora
const KEY = 'uci-Siege-26', AS = 65010, FAS = 65020, GWMAC = { 1021: '0000.0c9f.f45d', 1022: '0000.0c9f.f45e', 1023: '0000.0c9f.f45f' };
const VNS = { INFRA_VN: { iid: 4097, vrf: null }, CORP_VN: { iid: 4099, vrf: 'CORP_VN' }, IOT_VN: { iid: 4100, vrf: 'IOT_VN' } };
const POOLS = {
  1021: { vlan: 1021, name: 'Collaborateurs', vn: 'CORP_VN', gw: '10.40.21.1', len: 24, l2: 8188, dyn: '10_40_21_0-CORP_VN-IPV4', sgt: 10 },
  1022: { vlan: 1022, name: 'Objets', vn: 'IOT_VN', gw: '10.40.22.1', len: 24, l2: 8189, dyn: '10_40_22_0-IOT_VN-IPV4', sgt: 30 },
  1023: { vlan: 1023, name: 'Bornes', vn: 'INFRA_VN', gw: '10.40.23.1', len: 24, l2: 8190, dyn: '10_40_23_0-INFRA_VN-IPV4', sgt: 2 },
};
const SGT = { 0: 'Unknown', 2: 'TrustSec_Devices', 10: 'Collaborateurs', 20: 'Finance', 30: 'Cameras', 40: 'Gestion_IoT' };
const DEVS = { // rôle, RLOC (Loopback0), port d'IN-01 qui le dessert, matériel
  'CP-01': { role: 'cp', lo: '10.255.1.1', up: 1, pid: 'C9500-24Y4C' }, 'BN-01': { role: 'border', lo: '10.255.1.11', up: 2, pid: 'C9500-24Y4C', n: 1 }, 'BN-02': { role: 'border', lo: '10.255.1.12', up: 3, pid: 'C9500-24Y4C', n: 2 },
  'BN-L2': { role: 'l2border', lo: '10.255.1.13', up: 7, pid: 'C9300-24T' }, 'EN-01': { role: 'edge', lo: '10.255.1.21', up: 4, pid: 'C9300-48UXM' }, 'EN-02': { role: 'edge', lo: '10.255.1.22', up: 5, pid: 'C9300-48UXM' }, 'EN-03': { role: 'edge', lo: '10.255.1.23', up: 6, pid: 'C9300-48UXM' },
  'IN-01': { role: 'inter', lo: '10.255.1.31', pid: 'C9500-24Y4C' }, 'FUS-01': { role: 'fusion', lo: '10.255.2.1', pid: 'C9500-24Y4C' }, 'WLC-01': { role: 'wlc', lo: '10.60.10.10', pid: 'C9800-L-F-K9' }, 'DIST-01': { role: 'dist', lo: '10.255.2.9', pid: 'C3850-24T' },
  'SP-01': { role: 'spine', lo: '10.255.9.1', pid: 'C9500-24Y4C' }, 'LF-01': { role: 'leaf', lo: '10.255.9.11', vtep: '10.255.8.11', pid: 'C9300-24UX', n: 1 }, 'LF-02': { role: 'leaf', lo: '10.255.9.12', vtep: '10.255.8.12', pid: 'C9300-24UX', n: 2 },
};
const ROLE = { cp: 'Control plane node', border: 'Border node', l2border: 'Border de couche 2', edge: 'Edge node', inter: 'Intermediate node', fusion: 'Routeur de fusion', wlc: 'Fabric WLC', dist: 'Distribution (ancien campus)', spine: 'Spine EVPN', leaf: 'Leaf EVPN (VTEP)' };
const HOSTS = {
  'PC-LEA': { ip: '10.40.21.51', mac: '3c52.821a.0051', at: 'EN-01', port: 'Gi1/0/5', vlan: 1021, sgt: 10, user: 'lea', label: 'Poste de Léa' },
  'PC-THOMAS': { ip: '10.40.21.62', mac: '3c52.821a.0062', at: 'EN-02', port: 'Gi1/0/7', vlan: 1021, sgt: 10, user: 'thomas', label: 'Poste de Thomas' },
  'PC-HUGO': { ip: '10.40.21.73', mac: '3c52.821a.0073', at: 'EN-03', port: 'Gi1/0/9', vlan: 1021, sgt: 10, user: 'hugo', label: 'Poste de Hugo' },
  'NVR-01': { ip: '10.40.22.20', mac: '0011.32c4.0020', at: 'EN-01', port: 'Gi1/0/30', vlan: 1022, sgt: 40, label: 'Enregistreur vidéo', user: 'nvr' },
  'CAM-07': { ip: '10.40.22.71', mac: 'accc.8e07.0071', at: 'EN-03', port: 'Gi1/0/12', vlan: 1022, sgt: 30, label: 'Caméra du hall', user: 'cam' },
  'AP-12': { ip: '10.40.23.12', mac: '4891.d5ef.0012', radio: '6cd6.e361.0c80', at: 'EN-02', port: 'Gi1/0/24', vlan: 1023, sgt: 2, ap: true, label: 'Borne Wi-Fi' },
  'TAB-SOFIANE': { ip: '10.40.21.88', mac: 'bcec.4341.0088', at: 'EN-02', via: 'AP-12', vlan: 1021, sgt: 10, user: 'sofiane', label: 'Tablette de Sofiane' },
  'PC-COMPTA': { ip: '10.40.21.140', mac: '3c52.821a.0140', at: 'BN-L2', legacy: true, vlan: 210, sgt: 20, user: 'compta', label: 'Poste de la compta, encore sur l\'ancien campus' },
  'CAISSE-A': { ip: '10.70.11.21', mac: '0025.90aa.0021', at: 'LF-01', port: 'Gi1/0/3', vlan: 101, evpn: true, user: 'caisse', label: 'Serveur de caisse A' },
  'CAISSE-B': { ip: '10.70.11.22', mac: '0025.90aa.0022', at: 'LF-02', port: 'Gi1/0/3', vlan: 101, evpn: true, user: 'caisse', label: 'Serveur de caisse B' },
  'STAT-01': { ip: '10.70.12.40', mac: '0025.90aa.0040', at: 'LF-02', port: 'Gi1/0/4', vlan: 102, evpn: true, user: 'stat', label: 'Serveur de statistiques' },
};
const EXT = { 'SRV-AD01': '10.60.10.20', 'SRV-WEB01': '10.60.10.30' };

// ---------------------------------------------------------------- configurations de référence
const mkIf = (name, o = {}) => ({ name, ip: null, len: null, shut: false, desc: '', vrf: null, isis: false, mode: null, vlan: 1, allowed: null, mac: null, helper: null, mob: null, auth: null, sgt: null, ...o });
function mkDev(name) {
  const d = DEVS[name], r = { name, host: name, role: d.role, pid: d.pid, ifs: {}, vrfs: [], vlans: {}, mtu: 9100, isis: false, lisp: null, bgp: null, cts: false, perms: {}, sgtMap: {}, out: [], log: [], startup: null };
  if (d.role !== 'wlc' && d.role !== 'dist') r.ifs.Lo0 = mkIf('Lo0', { ip: d.lo, len: 32, isis: !['fusion', 'spine', 'leaf'].includes(d.role), desc: d.role === 'spine' || d.role === 'leaf' ? 'Router-id et BGP' : 'Fabric Node Router ID' });
  if (d.up) { r.isis = true; r.ifs['Te1/1/1'] = mkIf('Te1/1/1', { ip: n2ip(ip2n('10.255.10.1') + d.up * 2), len: 31, isis: true, desc: 'Vers IN-01' }); }
  return r;
}
const lispBase = () => ({ itr: true, etr: true, encap: 'vxlan', ms: [{ ip: DEVS['CP-01'].lo, key: KEY }], mr: [DEVS['CP-01'].lo], iid: {}, isCp: false, site: null, sgt: true });
// Ce que le contrôleur pousse sur un edge pour un réseau hôte (VLAN, SVI anycast, EID dynamique, instance de couche 2)
function addPool(r, p, vlan = p.vlan) {
  const vn = VNS[p.vn]; if (vn.vrf && !r.vrfs.includes(vn.vrf)) r.vrfs.push(vn.vrf);
  r.vlans[vlan] = `${n2ip(netOf(p.gw, p.len)).replace(/\./g, '_')}-${p.vn}`;
  r.ifs['Vl' + vlan] = mkIf('Vl' + vlan, { ip: p.gw, len: p.len, vrf: vn.vrf, mac: GWMAC[p.vlan], helper: EXT['SRV-AD01'], mob: p.dyn, desc: 'Configured from Catalyst Center' });
  const l = r.lisp; l.iid[vn.iid] ||= { svc: 'ipv4', table: vn.vrf || 'default', dyn: {} };
  l.iid[vn.iid].dyn[p.dyn] = netStr(p.gw, p.len); l.iid[p.l2] = { svc: 'ethernet', table: vlan, mac: true };
}
function asEdge(r, pools = Object.values(POOLS)) { r.lisp = lispBase(); r.cts = true; for (const p of pools) addPool(r, p); }
const PORTS = ['Gi1/0/5', 'Gi1/0/7', 'Gi1/0/9', 'Gi1/0/12', 'Gi1/0/24', 'Gi1/0/30'];
const T = {
  cp(r) { r.lisp = { ...lispBase(), itr: false, etr: false, ms: [], mr: [], isCp: true, site: { name: 'site_uci', key: KEY, recs: [...Object.values(VNS).filter(v => v.vrf).map(v => ({ iid: v.iid, pfx: '0.0.0.0/0' })), ...Object.values(POOLS).flatMap(p => [{ iid: VNS[p.vn].iid, pfx: netStr(p.gw, p.len) }, { iid: p.l2, pfx: 'any-mac' }])] } }; },
  border(r, d) {
    r.lisp = lispBase(); r.cts = true; r.bgp = { as: AS, af: {} }; r.ifs['Te1/0/10'] = mkIf('Te1/0/10', { mode: 'trunk', allowed: [1, 2, 3].map(k => 3000 + d.n * 10 + k), desc: 'Vers FUS-01' });
    ['CORP_VN', 'IOT_VN', 'INFRA_VN'].forEach((vn, k) => { const v = VNS[vn], vl = 3000 + d.n * 10 + k + 1, base = ip2n(`10.50.${d.n}.0`) + k * 4; if (v.vrf) { r.vrfs.push(v.vrf); r.lisp.iid[v.iid] = { svc: 'ipv4', table: v.vrf, dyn: {}, det: true }; } else r.lisp.iid[v.iid] = { svc: 'ipv4', table: 'default', dyn: {} };
      r.vlans[vl] = String(vl); r.ifs['Vl' + vl] = mkIf('Vl' + vl, { ip: n2ip(base + 1), len: 30, vrf: v.vrf, desc: 'vrf interface to External router' }); r.bgp.af[v.vrf || 'default'] = { nbr: { [n2ip(base + 2)]: { as: FAS, act: true, shut: false } } }; });
  },
  l2border(r) { r.lisp = lispBase(); r.cts = true; r.ifs['Gi1/0/1'] = mkIf('Gi1/0/1', { mode: 'trunk', allowed: [210], desc: 'Vers DIST-01 (ancien campus)' }); addPool(r, POOLS[1021], 210); },
  edge(r) { asEdge(r); for (const p of PORTS) r.ifs[p] = mkIf(p, { mode: 'access', vlan: 1 }); },
  inter(r) { r.isis = true; for (const [n, d] of Object.entries(DEVS)) if (d.up) r.ifs['Te1/0/' + d.up] = mkIf('Te1/0/' + d.up, { ip: n2ip(ip2n('10.255.10.0') + d.up * 2), len: 31, isis: true, desc: 'Vers ' + n }); },
  fusion(r) { r.vrfs = ['CORP_VN', 'IOT_VN']; r.bgp = { as: FAS, af: { default: { nbr: {} }, CORP_VN: { nbr: {} }, IOT_VN: { nbr: {} } } }; r.ifs['Te1/0/20'] = mkIf('Te1/0/20', { ip: '10.60.10.1', len: 24, desc: 'Services partages' });
    [1, 2].forEach(n => { r.ifs['Te1/0/' + n] = mkIf('Te1/0/' + n, { mode: 'trunk', allowed: [1, 2, 3].map(k => 3000 + n * 10 + k), desc: 'Vers BN-0' + n }); ['CORP_VN', 'IOT_VN', null].forEach((v, k) => { const vl = 3000 + n * 10 + k + 1, base = ip2n(`10.50.${n}.0`) + k * 4; r.vlans[vl] = String(vl); r.ifs['Vl' + vl] = mkIf('Vl' + vl, { ip: n2ip(base + 2), len: 30, vrf: v }); r.bgp.af[v || 'default'].nbr[n2ip(base + 1)] = { as: AS, act: true, shut: false, dflt: true }; }); }); },
  wlc(r) { r.ifs.Vl60 = mkIf('Vl60', { ip: '10.60.10.10', len: 24, desc: 'Management' }); r.wf = { on: true, cp: { 'default-control-plane': { ip: DEVS['CP-01'].lo, key: KEY } } }; r.mtu = 1500; },
  dist(r) { r.mtu = 1500; r.vlans[210] = 'COMPTA'; r.ifs.Vl210 = mkIf('Vl210', { ip: '10.40.21.1', len: 24, shut: true, desc: 'Ancienne passerelle compta' }); r.ifs['Gi1/0/1'] = mkIf('Gi1/0/1', { mode: 'trunk', allowed: [210], desc: 'Vers BN-L2' }); r.ifs['Gi1/0/8'] = mkIf('Gi1/0/8', { mode: 'access', vlan: 210, desc: 'Bureau comptabilite' }); },
  spine(r) { r.bgp = { as: 65090, evpn: { [DEVS['LF-01'].lo]: { act: true, rrc: true }, [DEVS['LF-02'].lo]: { act: true, rrc: true } } }; },
  leaf(r, d) {
    r.ifs.Lo1 = mkIf('Lo1', { ip: d.vtep, len: 32, desc: 'Source VTEP' }); r.vrfs = ['CAISSE']; r.vlans = { 101: 'CAISSES', 102: 'STATS', 901: 'L3VNI-CAISSE' }; r.bgp = { as: 65090, evpn: { [DEVS['SP-01'].lo]: { act: true } } };
    r.evi = { 101: { vni: 10101, rep: 'ingress' }, 102: { vni: 10102, rep: 'ingress' } }; r.vcfg = { 101: { evi: 101, vni: 10101 }, 102: { evi: 102, vni: 10102 }, 901: { vni: 50901 } }; r.nve = { src: 'Lo1', bgp: true, shut: false, mem: { 10101: { ir: true }, 10102: { ir: true }, 50901: { vrf: 'CAISSE' } } };
    r.ifs.Vl101 = mkIf('Vl101', { ip: '10.70.11.1', len: 24, vrf: 'CAISSE', mac: '0000.0c9f.f101' }); r.ifs.Vl102 = mkIf('Vl102', { ip: '10.70.12.1', len: 24, vrf: 'CAISSE', mac: '0000.0c9f.f102' }); r.ifs.Vl901 = mkIf('Vl901', { vrf: 'CAISSE', desc: 'Coeur du L3VNI', unnum: 'Lo1' }); for (const p of ['Gi1/0/3', 'Gi1/0/4']) r.ifs[p] = mkIf(p, { mode: 'access' });
  },
};

function createLab(spec) {
  const L = { spec, R: {}, H: {}, ev: [], ui: {}, st: { t: {}, mc: {}, was: {} }, pol: { '30>10': 'Deny IP', '10>30': 'Deny IP', '30>40': 'Permit_Video' }, polDraft: null, polDef: 'Permit IP', tasks: [], site: {}, quiet: true, c: null };
  for (const n of Object.keys(spec.routers || {})) { if (spec.routers[n].kind === 'host') continue; L.R[n] = mkDev(n); T[DEVS[n].role](L.R[n], DEVS[n]); }
  for (const id of spec.hosts || []) {
    const h = L.H[id] = { id, ...clone(HOSTS[id]), ...clone((spec.hostOpt || {})[id] || {}) }, r = L.R[h.at];
    if (r && h.port) { r.ifs[h.port] ||= mkIf(h.port, { mode: 'access' }); Object.assign(r.ifs[h.port], { vlan: h.vlan, desc: h.ap ? 'Borne Wi-Fi ' + id : '', auth: h.evpn ? null : h.ap || h.vlan === 1022 ? 'No Authentication' : 'Closed Authentication' }); }
    if (spec.routers[id]) L.R[id] = { name: id, host: id.toLowerCase(), role: 'host', kind: 'host', h: id, ifs: {}, out: [], log: [] };
  }
  if (L.R['IN-01']) for (const [n, d] of Object.entries(DEVS)) if (d.up && !L.R[n]) delete L.R['IN-01'].ifs['Te1/0/' + d.up];
  if (L.R['FUS-01']) [1, 2].forEach(n => { if (!L.R['BN-0' + n]) L.R['FUS-01'].ifs['Te1/0/' + n].shut = true; });
  L.site = { added: Object.fromEntries(Object.keys(L.R).filter(n => DEVS[n]).map(n => [n, true])), auth: 'Closed Authentication' };
  if (spec.fault) spec.fault(L, api);
  for (const r of Object.values(L.R)) if (r.kind !== 'host') r.startup = runText(r);
  compute(L); const old = Date.now() - (spec.age || 1296000) * 1000; for (const k of Object.keys(L.st.t)) L.st.t[k] = old + (hash(k) % 86400) * 1000;
  for (const [a, b] of spec.warm || []) flow(L, a, b);
  L.quiet = false; for (const r of Object.values(L.R)) { r.out.length = 0; r.log.length = 0; } L.ev = [];
  return L;
}

// ---------------------------------------------------------------- calcul de l'état
const dev = (L, role) => Object.values(L.R).filter(r => r.role === role);
const rloc = r => r.ifs.Lo0 && !r.ifs.Lo0.shut ? r.ifs.Lo0.ip : null;
const byIp = (L, ip) => Object.values(L.R).find(r => r.ifs.Lo0 && r.ifs.Lo0.ip === ip);
const carries = (r, vl) => Object.values(r.ifs).some(i => i.mode === 'trunk' && !i.shut && (!i.allowed || i.allowed.includes(+vl)) && i.name !== 'Te1/1/1');
const upIf = (L, r, i) => {
  if (!i || i.shut) return false; const v = /^Vl(\d+)$/.exec(i.name);
  if (v) return !r.vlans || r.role === 'wlc' || !!(r.vlans[v[1]] && (r.role === 'edge' || r.role === 'leaf' || carries(r, v[1]) || Object.values(r.ifs).some(p => p.mode === 'access' && p.vlan === +v[1])));
  if (i.name === 'Te1/1/1') { const m = L.R['IN-01'], p = m && m.ifs['Te1/0/' + DEVS[r.name].up]; return !!p && !p.shut; }
  if (r.role === 'inter' && i.name.startsWith('Te')) { const n = Object.keys(DEVS).find(k => DEVS[k].up === +i.name.split('/')[2]), q = L.R[n]; return !!q && !q.ifs['Te1/1/1'].shut; }
  if (i.mode === 'access') return Object.values(L.H).some(h => h.at === r.name && h.port === i.name) || (r.role === 'dist' && !!L.H['PC-COMPTA']);
  return true;
};
const mark = (L, k, on) => { if (on) L.st.t[k] ||= Date.now(); else delete L.st.t[k]; return on; };
function say(L, r, msg) { if (L.quiet) return; const t = stamp() + msg; r.out.push(t); r.log.push(t); if (r.log.length > 60) r.log.shift(); }
// Bascule d'un état suivi : le message journal n'est émis qu'au changement
function turn(L, r, k, on, up, down) { const w = L.st.was[k]; if (w !== undefined && w !== on) say(L, r, on ? up : down); L.st.was[k] = on; return mark(L, k, on); }

function underlay(L, C) {
  C.adj = {}; const mid = L.R['IN-01']; for (const n of Object.keys(L.R)) C.adj[n] = [];
  if (mid) for (const [n, d] of Object.entries(DEVS)) {
    const r = L.R[n]; if (!d.up || !r) continue; const a = r.ifs['Te1/1/1'], b = mid.ifs['Te1/0/' + d.up];
    // Un écart de MTU n'empêche pas l'adjacence : la configuration de référence porte « no isis hello padding »
    const okAdj = r.isis && mid.isis && a.isis && b.isis && upIf(L, r, a) && upIf(L, mid, b) && !!a.ip && !!b.ip && netOf(a.ip, a.len) === netOf(b.ip, b.len);
    turn(L, r, 'isis|' + n, okAdj, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to IN-01 (TenGigabitEthernet1/1/1) Up, new adjacency`, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to IN-01 (TenGigabitEthernet1/1/1) Down, interface deleted(non-iih)`);
    turn(L, mid, 'isis|IN|' + n, okAdj, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to ${r.host} (${longIf(b.name)}) Up, new adjacency`, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to ${r.host} (${longIf(b.name)}) Down, interface deleted(non-iih)`);
    if (okAdj) { C.adj[n].push({ r: 'IN-01', ifn: 'Te1/1/1' }); C.adj['IN-01'].push({ r: n, ifn: b.name }); }
  }
}
// Joignabilité d'un RLOC : chemin IS-IS, loopback annoncée des deux côtés (sans elle, pas de retour)
function reach(L, a, b) {
  if (a === b) return { ok: true, mtu: 9100 }; const C = L.c, A = L.R[a], B = L.R[b]; if (!A || !B) return { ok: false };
  const on = x => x === 'IN-01' || C.adj[x].length > 0, ann = r => r.ifs.Lo0 && !r.ifs.Lo0.shut && r.ifs.Lo0.isis;
  if (!on(a) || !on(b)) return { ok: false, why: 'adj' }; if (!ann(A) || !ann(B)) return { ok: false, why: 'lo', who: ann(A) ? b : a };
  return { ok: true, mtu: Math.min(A.mtu, B.mtu, L.R['IN-01'].mtu) };
}
const bgpOf = (L, r, af, ip) => {
  const A = r.bgp && r.bgp.af && r.bgp.af[af], n = A && A.nbr[ip]; if (!n) return null; if (n.shut) return { st: 'Idle (Admin)' }; if (!n.act) return { st: 'NoNeg' };
  const mine = Object.values(r.ifs).find(i => i.ip && i.len < 32 && (i.vrf || 'default') === af && inNet(ip, netStr(i.ip, i.len))); if (!mine || !upIf(L, r, mine)) return { st: 'Idle' };
  for (const p of Object.values(L.R)) { if (p === r || !p.bgp || !p.bgp.af) continue; const theirs = Object.values(p.ifs).find(i => i.ip === ip); if (!theirs) continue; if (!upIf(L, p, theirs)) return { st: 'Active' }; const back = Object.values(p.bgp.af).map(x => x.nbr[mine.ip]).find(Boolean); if (!back || back.shut || !back.act) return { st: 'Active' }; if (n.as !== p.bgp.as || back.as !== r.bgp.as) return { st: 'Idle', as: p.bgp.as }; return { up: true, st: '1', peer: p.name, dflt: !!back.dflt }; }
  return { st: 'Active' };
};
// Raccordement d'un équipement terminal : ce que son commutateur sait de lui
function attach(L, h) {
  const r = L.R[h.at], o = { h, r, vlan: h.vlan, ok: false, why: '' }; if (!r) return { ...o, why: 'absent' };
  if (h.via) { const ap = L.H[h.via]; if (!ap || !tunnelUp(L, ap)) return { ...o, why: 'ap' }; o.port = 'Ac1'; }
  else if (h.legacy) { const d = L.R['DIST-01'], q = d && d.ifs['Gi1/0/1'], p = r.ifs['Gi1/0/1']; o.port = 'Gi1/0/1'; if (!q || q.shut || p.shut || q.mode !== 'trunk' || p.mode !== 'trunk' || (q.allowed && !q.allowed.includes(h.vlan)) || (p.allowed && !p.allowed.includes(h.vlan)) || !d.vlans[h.vlan] || !r.vlans[h.vlan]) return { ...o, why: 'trunk' }; }
  else { const p = r.ifs[h.port]; o.port = h.port; if (!p || p.shut) return { ...o, why: 'port' }; o.vlan = p.vlan; }
  if (!r.vlans[o.vlan]) return { ...o, why: 'vlan' };
  o.svi = r.ifs['Vl' + o.vlan]; o.link = true;
  if (!o.svi || o.svi.shut || !o.svi.ip || !inNet(h.ip, netStr(o.svi.ip, o.svi.len))) return { ...o, why: 'gw' };
  if (h.legacy) { const g = L.R['DIST-01'].ifs['Vl' + h.vlan]; if (g && !g.shut && g.ip === o.svi.ip) return { ...o, why: 'dup' }; }
  o.vrf = o.svi.vrf; o.ok = true;
  if (!r.lisp) return o; const I = Object.entries(r.lisp.iid);
  const l3 = I.find(([, x]) => x.svc === 'ipv4' && x.table === (o.vrf || 'default')), l2 = I.find(([, x]) => x.svc === 'ethernet' && +x.table === +o.vlan && x.mac);
  o.iid = l3 ? +l3[0] : null; o.l2 = l2 ? +l2[0] : null; o.dyn = l3 && o.svi.mob && l3[1].dyn[o.svi.mob] && inNet(h.ip, l3[1].dyn[o.svi.mob]) ? o.svi.mob : null;
  return o;
}
const wlcCp = L => { const w = dev(L, 'wlc')[0]; return w && w.wf.on ? Object.values(w.wf.cp)[0] || null : null; };
function tunnelUp(L, ap) {
  const w = dev(L, 'wlc')[0], cp = dev(L, 'cp')[0], c = wlcCp(L), r = L.R[ap.at], p = r && r.ifs[ap.port];
  if (!w || !cp || !c || !r || !p || p.shut || !r.vlans[p.vlan] || !r.ifs['Vl' + p.vlan] || r.ifs['Vl' + p.vlan].vrf) return false;
  return c.ip === rloc(cp) && c.key === cp.lisp.site.key && dev(L, 'border').some(b => (L.c.bgp[b.name].default || []).some(n => n.up)) && L.c.sess[r.name] && L.c.sess[r.name].up && p.vlan === ap.vlan;
}
function compute(L) {
  const C = L.c = { bgp: {}, sess: {}, db: {}, reg: [], rej: {}, det: {}, tun: {}, at: {} }; underlay(L, C);
  const cp = dev(L, 'cp')[0];
  for (const r of Object.values(L.R)) if (r.bgp && r.bgp.af) { C.bgp[r.name] = {}; for (const [af, A] of Object.entries(r.bgp.af)) C.bgp[r.name][af] = Object.keys(A.nbr).map(ip => { const s = bgpOf(L, r, af, ip), vt = af === 'default' ? '' : `vpn vrf ${af} `; turn(L, r, `bgp|${r.name}|${af}|${ip}`, !!s.up, `%BGP-5-ADJCHANGE: neighbor ${ip} ${vt}Up `, `%BGP-5-ADJCHANGE: neighbor ${ip} ${vt}Down Peer closed the session`); return { ip, ...s }; }); }
  // Sessions LISP : transport TCP vers le control plane node, admis après un premier enregistrement authentifié
  for (const r of Object.values(L.R)) if (r.lisp && !r.lisp.isCp) { const m = r.lisp.ms[0], t = m && byIp(L, m.ip); let why = ''; if (!m) why = 'none'; else if (!t || !t.lisp || !t.lisp.isCp) why = 'notcp'; else { const q = reach(L, r.name, t.name); if (!q.ok) why = q.why || 'adj'; else if (m.key !== t.lisp.site.key) why = 'key'; } C.sess[r.name] = { ip: m && m.ip, up: !why, why }; mark(L, 'sess|' + r.name, !why); }
  for (const r of Object.values(L.R)) if (r.lisp) { C.db[r.name] = []; C.rej[r.name] = []; }
  const add = (r, e) => {
    C.db[r.name].push(e); mark(L, `db|${r.name}|${e.iid}|${e.eid}`, true); if (!cp || !C.sess[r.name] || !C.sess[r.name].up) return;
    const okRec = cp.lisp.site.recs.some(x => x.iid === e.iid && (x.pfx === 'any-mac' ? e.mac : !e.mac && (e.eid === x.pfx || (e.eid !== '0.0.0.0/0' && inNet(e.eid.split('/')[0], x.pfx))))); if (!okRec) { C.rej[r.name].push(e); return; }
    C.reg.push({ ...e, by: r.name, rloc: rloc(r) }); mark(L, `reg|${r.name}|${e.iid}|${e.eid}`, true);
  };
  for (const pass of [0, 1]) for (const h of Object.values(L.H)) { // les postes Wi-Fi dépendent du tunnel de leur borne : second passage
    if (h.evpn || !!h.via !== !!pass) continue; const a = C.at[h.id] = attach(L, h); if (!a.r || !a.r.lisp || !a.link || a.why === 'dup') continue;
    if (a.l2 || (a.why === 'gw')) { const l2 = a.l2; if (l2) { add(a.r, { iid: l2, eid: h.mac + '/48', mac: true, h: h.id, vlan: a.vlan, dyn: 'Auto-L2-group-' + l2, ar: a.ok ? h.ip : null }); if (h.ap && tunnelUp(L, h)) add(a.r, { iid: l2, eid: h.radio + '/48', mac: true, h: h.id, vlan: a.vlan, dyn: 'Auto-L2-group-' + l2, wlc: true }); } }
    if (a.ok && a.dyn) add(a.r, { iid: a.iid, eid: h.ip + '/32', h: h.id, vlan: a.vlan, dyn: a.dyn });
  }
  for (const r of dev(L, 'edge')) C.tun[r.name] = Object.values(L.H).filter(h => h.ap && h.at === r.name && mark(L, 'tun|' + h.id, tunnelUp(L, h)));
  // Border externe : ETR par défaut, joignable (10) ou non (255) selon la route par défaut de la VRF
  for (const r of dev(L, 'border')) for (const [iid, x] of Object.entries(r.lisp.iid)) if (x.det) { const ok = (C.bgp[r.name][x.table] || []).some(n => n.up && n.dflt); C.db[r.name].push({ iid: +iid, eid: '0.0.0.0/0', det: true, pri: ok ? 10 : 255 }); if (C.sess[r.name].up) (C.det[iid] ||= []).push({ by: r.name, rloc: rloc(r), pri: ok ? 10 : 255 }); mark(L, `det|${r.name}|${iid}`, ok); }
  evpn(L, C); const d = L.R['DIST-01'], b = L.R['BN-L2'], dupOn = Object.values(C.at).some(a => a.why === 'dup'); if (d && b) { if (dupOn && L.st.was.dup === false) for (const r of [d, b]) say(L, r, `%IP-4-DUPADDR: Duplicate address 10.40.21.1 on Vlan210, sourced by ${r === d ? b.ifs.Vl210.mac : '0c75.bd11.0d47'}`); L.st.was.dup = dupOn; }
  return L;
}
const POOL4 = eid => Object.values(POOLS).some(p => inNet(eid.split('/')[0], netStr(p.gw, p.len)));

// ---------------------------------------------------------------- îlot VXLAN EVPN
function evpn(L, C) {
  C.nve = {}; C.evp = {}; const lf = dev(L, 'leaf'), sp = dev(L, 'spine')[0]; if (!lf.length) return;
  for (const r of lf) { const n = r.bgp.evpn[DEVS['SP-01'].lo], b = sp && sp.bgp.evpn[DEVS[r.name].lo]; C.evp[r.name] = turn(L, r, 'evpn|' + r.name, !!(n && n.act && b && b.act), `%BGP-5-ADJCHANGE: neighbor ${DEVS['SP-01'].lo} Up `, `%BGP-5-ADJCHANGE: neighbor ${DEVS['SP-01'].lo} Down Address family activated`); }
  const src = r => { const i = r.nve.src && r.ifs[r.nve.src]; return i && !i.shut && i.ip ? i.ip : null; };
  const mode = (r, v) => { const m = r.nve.mem[v]; if (!m) return null; if (m.vrf) return r.vrfs.includes(m.vrf) && Object.values(r.vcfg).some(x => x.vni === +v && !x.evi) ? 'L3' : null; return Object.values(r.vcfg).some(x => x.evi && x.vni === +v && r.evi[x.evi]) ? 'L2' : null; };
  for (const r of lf) { const o = C.nve[r.name] = { up: !r.nve.shut && !!src(r), src: src(r), vni: [], peers: [] }; for (const v of Object.keys(r.nve.mem)) o.vni.push({ vni: +v, type: r.nve.mem[v].vrf ? 'L3' : 'L2', vlan: +(Object.entries(r.vcfg).find(([, x]) => x.vni === +v) || [])[0] || null, ir: !!r.nve.mem[v].ir, vrf: r.nve.mem[v].vrf || (r.ifs['Vl' + (Object.entries(r.vcfg).find(([, x]) => x.vni === +v) || [])[0]] || {}).vrf || null, up: o.up && !!mode(r, v) && r.nve.bgp }); }
  for (const r of lf) for (const q of lf) if (q !== r && C.evp[r.name] && C.evp[q.name]) for (const v of C.nve[r.name].vni) if (v.up && C.nve[q.name].vni.some(w => w.vni === v.vni && w.up && w.type === v.type)) { C.nve[r.name].peers.push({ ...v, ip: C.nve[q.name].src, r: q.name }); mark(L, `nve|${r.name}|${v.vni}`, true); }
}
const vniOf = (r, vlan) => (r.vcfg[vlan] || {}).vni;

// ---------------------------------------------------------------- politiques SGT
const contract = (L, s, d) => L.pol[s + '>' + d] || L.polDef;
const denied = (L, s, d, r) => !!(r && r.cts && s != null && d != null && contract(L, s, d) === 'Deny IP');

// ---------------------------------------------------------------- résolution LISP et trajet d'un paquet
function resolve(L, iid, ip) { // réponse du control plane node à un Map-Request
  const g = L.c.reg.find(x => x.iid === iid && x.eid === ip + '/32'); if (g) return { kind: 'complete', eid: g.eid, loc: [g.rloc], by: g.by, h: g.h };
  let l = 0; const all = L.c.reg.filter(x => x.iid === iid && !x.mac).map(x => x.eid).concat(Object.values(POOLS).filter(p => VNS[p.vn].iid === iid).map(p => netStr(p.gw, p.len)));
  const known = Object.values(POOLS).find(p => VNS[p.vn].iid === iid && inNet(ip, netStr(p.gw, p.len)));
  if (known) return { kind: 'neg', eid: ip + '/32', loc: [], absent: true };
  for (l = 1; l < 32; l++) if (!all.some(e => { const [a, k] = e.split('/'); return netOf(a, Math.min(l, +k)) === netOf(ip, Math.min(l, +k)) && (+k <= l || netOf(a, l) === netOf(ip, l)); })) break;
  const d = (L.c.det[iid] || []).filter(x => x.pri < 255); return { kind: d.length ? 'petr' : 'neg', eid: netStr(ip, l), loc: d.map(x => x.rloc), by: d[0] && d[0].by };
}
function learn(L, rn, iid, e) { const m = (L.st.mc[rn] ||= []), k = m.find(x => x.iid === iid && x.q === e.q); if (k) return; m.push({ iid, q: e.q, t: Date.now(), l2: !!e.l2 }); if (m.length > 24) m.shift(); }
const FAIL = {
  port: 'Le port d\'accès est coupé.', vlan: 'Le VLAN du port n\'existe pas sur l\'edge.', gw: 'Aucune passerelle anycast utilisable dans ce VLAN.', trunk: 'Le trunk vers l\'ancien campus ne transporte pas ce VLAN.', dup: 'Deux équipements répondent pour l\'adresse de la passerelle.', ap: 'La borne n\'a pas de tunnel VXLAN vers son edge.', absent: 'Équipement absent.',
  noreg: 'Le control plane node ne connaît pas la destination.', back: 'Le retour échoue : la source n\'est pas enregistrée auprès du control plane node.', rloc: 'Le RLOC de l\'autre extrémité n\'est pas joignable dans l\'underlay.', mtu: 'Paquet trop grand pour l\'underlay une fois encapsulé (50 octets de plus).', sess: 'L\'edge n\'a pas de session LISP avec le control plane node.', det: 'Aucun border node ne propose de sortie par défaut dans ce réseau virtuel.', sgt: 'La politique de groupe refuse ce trafic en sortie de fabric.', vn: 'Les deux réseaux virtuels sont isolés : rien ne les relie à l\'extérieur de la fabric.', vni: 'Aucun VTEP pair pour ce VNI.', unk: 'Destination inconnue.',
};
// Trajet aller-retour d'un paquet IP de « size » octets, de l'hôte src vers une adresse
function flow(L, src, dst, o = {}) {
  const h = L.H[src], size = o.size || 84, ip = L.H[dst] ? L.H[dst].ip : EXT[dst] || dst, t = Object.values(L.H).find(x => x.ip === ip), steps = [], ko = (why, who, more) => ({ ok: false, why, who, msg: FAIL[why], steps, ...more });
  if (!h) return ko('unk'); if (h.evpn) return flowEvpn(L, h, t, ip, steps, ko);
  const a = L.c.at[src]; if (!a.ok) return ko(a.why, h.at); const R = a.r; steps.push({ r: R.name, t: `Entrée par ${a.port}, VLAN ${a.vlan}${a.vrf ? ', VRF ' + a.vrf : ''}, SGT ${h.sgt}` });
  if (ip === a.svi.ip) return { ok: true, steps, local: true };
  if (ip2n(ip) == null) return ko('unk'); const sameNet = inNet(ip, netStr(a.svi.ip, a.svi.len)), cp = dev(L, 'cp')[0], big = size + 50;
  const xfer = (to, iid) => { const q = reach(L, R.name, to); if (!q.ok) return 'rloc'; steps.push({ r: 'IN-01', t: `Underlay : ${rloc(R)} vers ${rloc(L.R[to])}, UDP 4789` }); if (big > q.mtu) return 'mtu'; steps.push({ r: to, t: `Désencapsulation, VNI ${iid}` }); return null; };
  if (t && !t.evpn) {
    const b = L.c.at[t.id]; if (b.r === R && b.ok && a.vrf === b.vrf) { if (denied(L, h.sgt, t.sgt, R)) return ko('sgt', R.name); steps.push({ r: R.name, t: `Sortie locale par ${b.port}` }); return { ok: true, steps, local: true }; }
    if (!b.ok && b.why !== 'absent' && !b.link) return ko('noreg', t.at, { deep: b.why });
    if (b.ok && a.vrf === b.vrf) {
      if (!L.c.sess[R.name].up) return ko('sess', R.name);
      const iid = sameNet ? a.l2 : a.iid; learn(L, R.name, a.iid, { q: ip }); if (sameNet && a.l2) learn(L, R.name, a.l2, { q: t.mac, l2: true });
      const L2 = L.c.reg.find(x => x.h === t.id && x.mac && x.ar && x.iid === a.l2), L3 = L.c.reg.find(x => x.h === t.id && !x.mac && x.iid === a.iid);
      if (sameNet ? !(L2 && L3) : !L3) return ko('noreg', t.at); const s2 = L.c.reg.find(x => x.h === h.id && x.mac && x.iid === b.l2), s3 = L.c.reg.find(x => x.h === h.id && !x.mac && x.iid === b.iid); if (sameNet ? !(s2 && s3) : !s3) return ko('back', R.name);
      steps.push({ r: cp.name, t: `Map-Request pour ${ip} : réponse ${(L3 || L2).rloc}` }); const e = xfer(b.r.name, iid); if (e) return ko(e, b.r.name);
      if (denied(L, h.sgt, t.sgt, b.r)) return ko('sgt', b.r.name); steps.push({ r: b.r.name, t: `Sortie par ${b.port}, contrôle SGT ${h.sgt} vers ${t.sgt}` }); return { ok: true, steps, vx: true };
    }
    if (!b.ok) return ko('noreg', t.at, { deep: b.why });
    return ko('vn', 'FUS-01');
  }
  if (!Object.values(EXT).includes(ip) && !/^(8|1|198|203)\./.test(ip)) { if (sameNet || POOL4(ip)) learn(L, R.name, a.iid, { q: ip }); return ko(sameNet || POOL4(ip) ? 'noreg' : 'unk'); }
  if (!L.c.sess[R.name].up) return ko('sess', R.name); learn(L, R.name, a.iid, { q: ip });
  const outs = (L.c.det[a.iid] || []).filter(x => x.pri < 255); if (!outs.length) return ko('det', 'BN-01');
  if (!L.c.reg.some(x => x.h === h.id && !x.mac)) return ko('back', R.name);
  const x = outs[hash(src + ip) % outs.length]; steps.push({ r: cp.name, t: `${ip} inconnu de la fabric : ETR par défaut ${outs.map(z => z.rloc).join(', ')}` }); const e = xfer(x.by, a.iid); if (e) return ko(e, x.by);
  steps.push({ r: 'FUS-01', t: `Sortie de fabric par la VRF ${a.vrf || 'globale'}, sans VXLAN` }); return { ok: true, steps, vx: true, ext: true };
}
function flowEvpn(L, h, t, ip, steps, ko) {
  const R = L.R[h.at], p = R.ifs[h.port], svi = R.ifs['Vl' + p.vlan]; steps.push({ r: R.name, t: `Entrée par ${h.port}, VLAN ${p.vlan}` }); if (svi && ip === svi.ip) return { ok: true, steps }; if (!t || !t.evpn) return ko('unk');
  const Q = L.R[t.at], tv = Q.ifs[t.port].vlan; if (Q === R) return { ok: true, steps }; const same = p.vlan === tv, vni = same ? vniOf(R, p.vlan) : (Object.entries(R.nve.mem).find(([, m]) => m.vrf) || [])[0];
  const pe = L.c.nve[R.name].peers.find(x => x.vni === +vni), bk = L.c.nve[Q.name].peers.find(x => x.vni === +(same ? vniOf(Q, tv) : vni)); if (!vni || !pe || !bk) return ko('vni', R.name);
  steps.push({ r: Q.name, t: `VNI ${vni} vers le VTEP ${pe.ip}` }); return { ok: true, steps, vx: true };
}

// ---------------------------------------------------------------- texte de configuration (show running-config)
function runText(r) {
  if (r.kind === 'host') return ''; const o = [], add = (...l) => o.push(...l), sep = () => o.push('!');
  add('version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', `hostname ${r.host}`, '!');
  for (const v of r.vrfs) { add(`vrf definition ${v}`, ` rd 1:${(VNS[v] || { iid: 50901 }).iid}`, ' !', ' address-family ipv4', ...(r.role === 'leaf' ? ['  route-target export 1:1 stitching', '  route-target import 1:1 stitching'] : []), ' exit-address-family'); sep(); }
  if (!['wlc', 'dist'].includes(r.role) || r.mtu !== 1500) { add(`system mtu ${r.mtu}`); sep(); }
  if (r.wf) { if (r.wf.on) add('wireless fabric'); for (const p of Object.values(POOLS)) add(`wireless fabric name ${n2ip(netOf(p.gw, p.len)).replace(/\./g, '_')}-${p.vn} l2-vnid ${p.l2}${p.vn === 'INFRA_VN' ? ` l3-vnid 4097 ip ${n2ip(netOf(p.gw, p.len))} 255.255.255.0` : ''} control-plane-name default-control-plane`); for (const [n, c] of Object.entries(r.wf.cp)) add(`wireless fabric control-plane ${n}`, ...(c.ip ? [` ip address ${c.ip} key 0 ${c.key}`] : [])); sep(); }
  if (r.evi) for (const [n, e] of Object.entries(r.evi)) { add(`l2vpn evpn instance ${n} vlan-based`, ' encapsulation vxlan', ` replication-type ${e.rep}`); sep(); }
  for (const [v, n] of Object.entries(r.vlans)) { add(`vlan ${v}`, ` name ${n}`); sep(); }
  if (r.vcfg) for (const [v, x] of Object.entries(r.vcfg)) { add(`vlan configuration ${v}`, x.evi ? ` member evpn-instance ${x.evi} vni ${x.vni}` : ` member vni ${x.vni}`); sep(); }
  if (r.cts) { add('cts role-based enforcement', ...(r.role === 'edge' ? ['cts role-based enforcement vlan-list ' + Object.keys(r.vlans).filter(v => v !== '1023').join(',')] : [])); sep(); }
  const rk = n => ({ Lo: 0, Te: 1, Gi: 2, Vl: 3 }[n.slice(0, 2)] ?? 4), nk = n => n.replace(/\D+/g, ' ').trim().split(/[\s/]/).map(Number);
  for (const i of Object.values(r.ifs).sort((a, b) => rk(a.name) - rk(b.name) || nk(a.name).reduce((x, v, k) => x || v - (nk(b.name)[k] || 0), 0))) {
    add(`interface ${longIf(i.name)}`); const p = s => add(' ' + s); if (i.desc) p('description ' + i.desc);
    if (i.mode === 'access') { p(`switchport access vlan ${i.vlan}`); p('switchport mode access'); if (i.sgt) { p('cts manual'); add(`  policy static sgt ${i.sgt}`); } if (i.auth && i.auth !== 'No Authentication') { p('device-tracking attach-policy IPDT_POLICY'); p('dot1x timeout tx-period 7'); p('dot1x max-reauth-req 3'); p(`source template DefaultWiredDot1x${i.auth.split(' ')[0]}Auth`); p('spanning-tree portfast'); p('spanning-tree bpduguard enable'); } }
    if (i.mode === 'trunk') { if (i.allowed) p('switchport trunk allowed vlan ' + (i.allowed.join(',') || 'none')); p('switchport mode trunk'); }
    if (!i.mode && /^(Te|Gi)/.test(i.name)) p('no switchport'); if (i.mac) p('mac-address ' + i.mac); if (i.vrf) p('vrf forwarding ' + i.vrf); if (i.ip) p(`ip address ${i.ip} ${n2ip(len2mask(i.len))}`); else if (i.unnum) p('ip unnumbered ' + longIf(i.unnum)); else if (!i.mode) p('no ip address');
    if (i.helper) { p('ip helper-address ' + i.helper); p('no ip redirects'); p('ip route-cache same-interface'); p('no lisp mobility liveness test'); } if (i.mob) p('lisp mobility ' + i.mob);
    if (i.isis) { p('ip router isis'); if (i.name !== 'Lo0') { p('isis network point-to-point'); p('no isis hello padding'); } } if (i.shut) p('shutdown'); sep();
  }
  if (r.nve) { add('interface nve1', ' no ip address', ...(r.nve.shut ? [' shutdown'] : []), ...(r.nve.src ? [' source-interface ' + longIf(r.nve.src)] : []), ...(r.nve.bgp ? [' host-reachability protocol bgp'] : []), ...Object.entries(r.nve.mem).map(([v, m]) => ` member vni ${v} ${m.vrf ? 'vrf ' + m.vrf : 'ingress-replication'}`)); sep(); }
  if (r.lisp) lispText(r, add);
  if (r.isis) { const n = DEVS[r.name].lo.split('.').map(x => x.padStart(3, '0')).join(''); add('router isis', ` net 49.0000.${n.slice(0, 4)}.${n.slice(4, 8)}.${n.slice(8)}.00`, ' domain-password cisco', ' metric-style wide', ' nsf ietf'); sep(); }
  if (r.bgp) bgpText(r, add);
  add('end'); return `Building configuration...\n\nCurrent configuration : ${o.join('\n').length} bytes\n!\n` + o.join('\n');
}
function lispText(r, add) {
  const l = r.lisp, xtr = !l.isCp; add('router lisp'); if (xtr) add(' locator-table default', ' locator-set rloc_siege', '  IPv4-interface Loopback0 priority 10 weight 10', '  exit-locator-set', ' !', ' locator default-set rloc_siege');
  add(' service ipv4', '  encapsulation vxlan'); if (xtr) add(...l.mr.map(m => `  itr map-resolver ${m}`), ...l.ms.map(m => `  etr map-server ${m.ip} key ${m.key}`), ...l.ms.map(m => `  etr map-server ${m.ip} proxy-reply`), ...(l.etr ? ['  etr'] : []), ...(l.sgt ? ['  sgt'] : []), ...(r.role === 'border' ? ['  proxy-etr'] : []), `  proxy-itr ${DEVS[r.name].lo}`); else add('  map-server', '  map-resolver'); add('  exit-service-ipv4', ' !');
  add(' service ethernet'); if (xtr) add(...l.mr.map(m => `  itr map-resolver ${m}`), '  itr', ...l.ms.map(m => `  etr map-server ${m.ip} key ${m.key}`), '  etr'); else add('  map-server', '  map-resolver'); add('  exit-service-ethernet', ' !');
  for (const [n, x] of Object.entries(l.iid)) { add(` instance-id ${n}`, '  remote-rloc-probe on-route-change'); for (const [d, p] of Object.entries(x.dyn || {})) add(`  dynamic-eid ${d}`, `   database-mapping ${p} locator-set rloc_siege`, '   exit-dynamic-eid', '  !');
    if (x.svc === 'ipv4') add('  service ipv4', `   eid-table ${x.table === 'default' ? 'default' : 'vrf ' + x.table}`, ...(x.det ? ['   database-mapping 0.0.0.0/0 locator-set DEFAULT_ETR_LOCATOR default-etr local'] : []), '   exit-service-ipv4'); else if (x.svc) add('  service ethernet', ...(x.table ? [`   eid-table vlan ${x.table}`] : []), ...(x.mac ? ['   database-mapping mac locator-set rloc_siege'] : []), '   exit-service-ethernet'); add('  !', '  exit-instance-id', ' !'); }
  if (l.site) add(` site ${l.site.name}`, '  description map-server configured from Catalyst Center', `  authentication-key ${l.site.key}`, ...l.site.recs.map(x => `  eid-record instance-id ${x.iid} ${x.pfx}${x.pfx === 'any-mac' ? '' : ' accept-more-specifics'}`), ...Object.values(VNS).filter(v => v.vrf).map(v => `  allow-locator-default-etr instance-id ${v.iid} ipv4`), '  exit-site', ' !');
  add(' ipv4 source-locator Loopback0', ' exit-router-lisp', '!');
}
function bgpText(r, add) {
  const b = r.bgp; add(`router bgp ${b.as}`, ' bgp router-id interface Loopback0', ' bgp log-neighbor-changes');
  const n = (ip, x, s, d) => { add(`${s}neighbor ${ip} remote-as ${x.as}`); if (x.shut) add(`${s}neighbor ${ip} shutdown`); if (d && x.act) add(`${s}neighbor ${ip} activate`); };
  if (b.evpn) { for (const ip of Object.keys(b.evpn)) add(` neighbor ${ip} remote-as ${b.as}`, ` neighbor ${ip} update-source Loopback0`); add(' !', ' address-family l2vpn evpn', ...Object.entries(b.evpn).flatMap(([ip, x]) => x.act ? [`  neighbor ${ip} activate`, `  neighbor ${ip} send-community both`, ...(x.rrc ? [`  neighbor ${ip} route-reflector-client`] : [])] : []), ' exit-address-family'); if (r.role === 'leaf') add(' !', ' address-family ipv4 vrf CAISSE', '  advertise l2vpn evpn', '  redistribute connected', ' exit-address-family'); }
  if (b.af) { if (b.af.default) for (const [ip, x] of Object.entries(b.af.default.nbr)) n(ip, x, ' '); for (const [v, A] of Object.entries(b.af)) if (v !== 'default') { add(' !', ` address-family ipv4 vrf ${v}`); if (r.role === 'border') add('  redistribute lisp metric 10'); for (const [ip, x] of Object.entries(A.nbr)) n(ip, x, '  ', true); add(' exit-address-family'); } }
  add('!');
}

// ---------------------------------------------------------------- santé de la fabric (console et objectifs)
function health(L) {
  const C = L.c, iss = [], add = (id, p, r, t, d) => iss.push({ id, p, r, t, d }), nodes = [];
  for (const r of Object.values(L.R)) {
    if (!DEVS[r.name] || ['spine', 'leaf', 'dist', 'fusion'].includes(r.role)) continue; let s = 10;
    if (r.role === 'edge' && !L.site.added[r.name]) { nodes.push({ r: r.name, s: null }); continue; }
    if (DEVS[r.name].up && !C.adj[r.name].length) { s = 1; add('isis-' + r.name, 1, r.name, `Perte de l'adjacence IS-IS entre ${r.name} et IN-01`, 'Le voisinage IS-IS de l\'underlay est absent : aucun RLOC n\'est joignable au-delà.'); }
    else if (r.lisp && !r.lisp.isCp && !C.sess[r.name].up) { s = 1; add('lisp-' + r.name, 1, r.name, `Session LISP de ${r.name} vers le control plane node inactive`, 'Le nœud ne peut ni enregistrer ses équipements, ni résoudre une destination.'); }
    else if (r.mtu < 9100 && DEVS[r.name].up) { s = 5; add('mtu-' + r.name, 2, r.name, `MTU système de ${r.name} inférieur à la valeur de la fabric`, `MTU relevé : ${r.mtu} octets, valeur attendue : 9100.`); }
    if (r.role === 'border') for (const [af, l] of Object.entries(C.bgp[r.name])) for (const n of l) if (!n.up) { s = Math.min(s, 4); add(`bgp-${r.name}-${af}`, 1, r.name, `Session BGP de ${r.name} vers ${n.ip} inactive`, `Réseau virtuel ${af === 'default' ? 'INFRA_VN' : af} : ce border node ne propose plus de sortie.`); }
    if (r.role === 'wlc' && Object.values(L.H).some(h => h.ap && !tunnelUp(L, h))) { s = 3; add('wlc', 1, r.name, 'Contrôleur Wi-Fi : connexion au control plane node inactive', 'Les bornes de fabric n\'ont plus de tunnel VXLAN vers leur edge node.'); }
    if (r.lisp && C.rej[r.name] && C.rej[r.name].length) { s = Math.min(s, 5); add('rej-' + r.name, 2, r.name, `Enregistrements LISP refusés pour ${r.name}`, `Préfixes hors de la configuration du site : ${[...new Set(C.rej[r.name].map(e => 'instance ' + e.iid))].join(', ')}.`); }
    nodes.push({ r: r.name, s });
  }
  for (const a of Object.values(C.at)) if (a.why === 'dup') add('dup', 1, 'BN-L2', 'Adresse de passerelle dupliquée sur le VLAN 210', '10.40.21.1 répond à la fois sur BN-L2 et sur DIST-01.');
  return { nodes, iss: iss.sort((a, b) => a.p - b.p) };
}
const snapshot = L => JSON.stringify({ R: L.R, H: L.H, ev: L.ev.slice(-160), ui: L.ui, st: L.st, pol: L.pol, polDraft: L.polDraft, polDef: L.polDef, tasks: L.tasks, site: L.site });
function restore(spec, s) { const o = typeof s === 'string' ? JSON.parse(s) : clone(s), L = { spec, quiet: true, c: null, ...o }; for (const r of Object.values(L.R)) r.out = []; compute(L); L.quiet = false; return L; }

// ---------------------------------------------------------------- gestes du contrôleur (console) : ils écrivent la configuration des équipements
const task = (L, t, d) => { L.tasks.unshift({ t, d, at: Date.now() }); if (L.tasks.length > 40) L.tasks.pop(); };
const act = {
  addNode(L, n) { const r = L.R[n]; asEdge(r, Object.values(POOLS).filter(p => (L.site.pools || Object.keys(POOLS).map(Number)).includes(p.vlan))); r.mtu = 9100; r.isis = true; r.ifs.Lo0.isis = r.ifs['Te1/1/1'].isis = true; L.site.added[n] = true; r.startup = runText(r); task(L, `Ajouter ${n} à la fabric « Siège »`, 'Rôle : edge node'); compute(L); },
  addPool(L, v) { L.site.pools = [...new Set([...(L.site.pools || Object.keys(POOLS).map(Number)), v])]; const p = POOLS[v], cp = dev(L, 'cp')[0]; for (const r of dev(L, 'edge')) if (L.site.added[r.name] && r.lisp) { addPool(r, p); r.startup = runText(r); } for (const x of [{ iid: VNS[p.vn].iid, pfx: netStr(p.gw, p.len) }, { iid: p.l2, pfx: 'any-mac' }]) if (!cp.lisp.site.recs.some(y => y.iid === x.iid && y.pfx === x.pfx)) cp.lisp.site.recs.push(x); cp.startup = runText(cp); task(L, `Créer la passerelle anycast ${p.gw}/${p.len}`, `${p.vn}, VLAN ${v}`); compute(L); },
  port(L, n, p, o) { const i = L.R[n].ifs[p]; Object.assign(i, { mode: 'access', vlan: o.vlan, auth: o.auth, sgt: o.sgt || null, shut: false }); L.R[n].startup = runText(L.R[n]); task(L, `Affecter le port ${p} de ${n}`, `VLAN ${o.vlan}, ${o.auth}`); compute(L); },
  handoff(L, ifn, ext, v) { const r = L.R['BN-L2']; r.ifs[ifn] = mkIf(ifn, { ...r.ifs[ifn], mode: 'trunk', allowed: [ext] }); for (const k of Object.keys(r.lisp.iid)) if (r.lisp.iid[k].svc === 'ethernet') delete r.lisp.iid[k]; addPool(r, POOLS[v], ext); r.startup = runText(r); task(L, 'Handoff de couche 2 sur BN-L2', `VLAN externe ${ext} vers le réseau ${POOLS[v].name}`); compute(L); },
  deployPolicy(L) { if (L.polDraft) { L.pol = L.polDraft; L.polDraft = null; } task(L, 'Déployer la politique de groupe', 'Matrice transmise à ISE, puis aux nœuds de fabric'); compute(L); },
  draft(L, s, d, c) { const p = L.polDraft ||= clone(L.pol); if (c === 'Default') delete p[s + '>' + d]; else p[s + '>' + d] = c; },
};
// ---------------------------------------------------------------- objectifs
const api = {
  R: (L, n) => L.R[n], sess: (L, n) => !!(L.c.sess[n] && L.c.sess[n].up), adj: (L, n) => L.c.adj[n].length > 0, reach: (L, a, b) => reach(L, a, b), saved: (L, ...n) => n.every(x => L.R[x].startup === runText(L.R[x])),
  reg: (L, h, by) => L.c.reg.some(x => x.h === h && !x.mac && (!by || x.by === by)), regMac: (L, h, by) => L.c.reg.some(x => x.h === h && x.mac && (!by || x.by === by)), ok: (L, a, b, size) => flow(L, a, b, { size }).ok, why: (L, a, b, size) => flow(L, a, b, { size }).why || null,
  bgp: (L, n, vrf) => (L.c.bgp[n][vrf] || []).length > 0 && L.c.bgp[n][vrf].every(x => x.up), det: (L, iid) => (L.c.det[iid] || []).filter(x => x.pri < 255).length, nve: (L, n, vni) => L.c.nve[n].peers.some(p => p.vni === vni), tun: (L, h) => tunnelUp(L, L.H[h]), saw: (L, re) => L.ev.some(e => re.test(e.cmd || '')), ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), act, compute, clone,
};
Object.assign(NS, { ip2n, n2ip, len2mask, bits, netOf, netStr, inNet, two, pad, lpad, clone, stamp, age, hash, normIf, longIf, mkIf, KEY, AS, FAS, GWMAC, VNS, POOLS, SGT, DEVS, ROLE, HOSTS, EXT, PORTS, FAIL, createLab, compute, reach, rloc, byIp, dev, upIf, attach, tunnelUp, resolve, learn, flow, denied, contract, runText, health, snapshot, restore, say, act, api, addPool, vniOf });
})(typeof window !== 'undefined' ? window : globalThis);
