/* Uptime · Dépanner : incidents et problèmes (BTS SIO SISR) — simulateur, partie 5 : le réseau d'Aurora.
   Trois commutateurs Catalyst et un routeur C8200 sous IOS XE 17.12, les câbles, les VLAN, les listes de filtrage, la sortie Internet.
   Rien n'est décoratif : un ping, une page web ou une demande DHCP traverse vraiment les ports, les trunks, les routes et les listes.
   Modèle seulement ; les commandes sont dans engine-ios.js. État persistant : L.N = { D: équipements, links: câbles, wan: opérateur }. */
(function (G) {
'use strict';
const X = G.BDP;
const { MON, clone, hash, loc, p2, pad, lpad } = X._;
const { conf, ip4, inNet } = X;

// ===================================================================== utilitaires
const ip2n = ip4, n2ip = X.f4, maskOf = X.mask;
const lenOf = m => { let n = 0; for (let i = 31; i >= 0; i--) { if (m >>> i & 1) n++; else break; } return n; };
const isMask = m => m != null && maskOf(lenOf(m)) === m;
const netOf = (a, m) => (a & m) >>> 0;
const same = (a, b, m) => netOf(a, m) === netOf(b, m);
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet', 'Gig '], ['vlan', 'Vl', 'Vlan', 'Vla ']];
function normIf(t) { const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z-]+)(\d+(?:\/\d+)*(?:\.\d+)?)$/); if (!m) return null; const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const cdpIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[3] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Vl', 'Gi'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : 1); };
const macDot = m => { const h = String(m).toLowerCase().replace(/[^0-9a-f]/g, ''); return h.slice(0, 4) + '.' + h.slice(4, 8) + '.' + h.slice(8, 12); };
const macAdd = (m, k) => { const h = (parseInt(m.replace(/\./g, '').slice(4), 16) + k).toString(16).padStart(8, '0'); return m.slice(0, 4) + '.' + h.slice(0, 4) + '.' + h.slice(4); };
function parseVlans(s) { const out = new Set(); for (const part of String(s).split(',')) { const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim()); if (!m) return null; const a = +m[1], b = m[2] ? +m[2] : a; if (a < 1 || b > 4094 || b < a) return null; for (let v = a; v <= b; v++) out.add(v); } return [...out].sort((x, y) => x - y); }
function fmtVlans(l) { const v = [...new Set(l)].sort((a, b) => a - b), o = []; for (let i = 0; i < v.length;) { let j = i; while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++; o.push(j > i ? `${v[i]}-${v[j]}` : String(v[i])); i = j + 1; } return o.join(',') || 'none'; }

// ===================================================================== matériel et configuration de référence
const range = (pre, a, b) => Array.from({ length: b - a + 1 }, (_, k) => pre + (a + k));
const HW = {
  'sw-coeur': { kind: 'sw', model: 'C9300-24T', mac: '7c21.0e4a.c100', sn: 'FOC2631L0QK', ports: range('Gi1/0/', 1, 24) },
  'sw-etage1': { kind: 'sw', model: 'C9200L-24T-4G', mac: '70d3.79e2.a000', sn: 'JAE25140ZT9', ports: range('Gi1/0/', 1, 24) },
  'sw-billet': { kind: 'sw', model: 'C9200L-24T-4G', mac: '70d3.79e2.1500', sn: 'JAE24110ZK1', ports: range('Gi1/0/', 1, 24) },
  'rt-siege': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.a200', sn: 'FGL2547A0BQ', ports: range('Gi0/0/', 0, 3) },
};
const VL = { 10: 'BUREAUX', 20: 'SERVEURS', 30: 'BILLETTERIE', 99: 'ADMIN' };
const LINKS = [['rt-siege', 'Gi0/0/0', 'sw-coeur', 'Gi1/0/1'], ['rt-siege', 'Gi0/0/1', 'Internet', 'fibre'], ['srv-dns01', 'eth0', 'sw-coeur', 'Gi1/0/2'], ['srv-web01', 'eth0', 'sw-coeur', 'Gi1/0/3'], ['srv-bdd01', 'eth0', 'sw-coeur', 'Gi1/0/4'],
  ['sw-coeur', 'Gi1/0/23', 'sw-etage1', 'Gi1/0/24'], ['sw-coeur', 'Gi1/0/24', 'sw-billet', 'Gi1/0/24'], ['PC-COMPTA01', 'eth0', 'sw-etage1', 'Gi1/0/5'], ['PC-COMM02', 'eth0', 'sw-etage1', 'Gi1/0/6'],
  ['GUICHET-02', 'eth0', 'sw-billet', 'Gi1/0/3'], ['GUICHET-03', 'eth0', 'sw-billet', 'Gi1/0/4'], ['IMP-GUICHET', 'eth0', 'sw-billet', 'Gi1/0/9']];
const TR = 'switchport trunk allowed vlan 10,20,30,99\nswitchport mode trunk';
const acc = (v, d) => `description ${d}\nswitchport access vlan ${v}\nswitchport mode access`;
const vdb = Object.entries(VL).map(([v, n]) => `vlan ${v}\nname ${n}`).join('\n');
const swc = (h, ip, body) => `hostname ${h}\n${vdb}\n${body}\ninterface Vlan99\nip address ${ip} 255.255.255.0\nno shutdown\nip default-gateway 10.10.99.1`;
const REF = {
  'sw-coeur': swc('sw-coeur', '10.10.99.11', `interface Gi1/0/1\ndescription vers rt-siege\n${TR}\ninterface Gi1/0/2\n${acc(20, 'srv-dns01')}\ninterface Gi1/0/3\n${acc(20, 'srv-web01')}\ninterface Gi1/0/4\n${acc(20, 'srv-bdd01')}\ninterface Gi1/0/23\ndescription vers sw-etage1\n${TR}\ninterface Gi1/0/24\ndescription vers sw-billet\n${TR}`),
  'sw-etage1': swc('sw-etage1', '10.10.99.12', `interface Gi1/0/5\n${acc(10, 'PC-COMPTA01')}\ninterface Gi1/0/6\n${acc(10, 'PC-COMM02')}\ninterface Gi1/0/24\ndescription vers sw-coeur\n${TR}`),
  'sw-billet': swc('sw-billet', '10.10.99.13', `interface Gi1/0/3\n${acc(30, 'GUICHET-02')}\ninterface Gi1/0/4\n${acc(30, 'GUICHET-03')}\ninterface Gi1/0/9\n${acc(30, 'IMP-GUICHET')}\ninterface Gi1/0/24\ndescription vers sw-coeur\n${TR}`),
  'rt-siege': `hostname rt-siege\ninterface Gi0/0/0\ndescription vers sw-coeur\nno shutdown\n${[[10, 'BUREAUX'], [20, 'SERVEURS'], [30, 'BILLETTERIE'], [99, 'ADMIN']].map(([v, n]) => `interface Gi0/0/0.${v}\ndescription ${n}\nencapsulation dot1Q ${v}\nip address 10.10.${v}.1 255.255.255.0\nip nat inside${v === 10 || v === 30 ? '\nip helper-address 10.10.20.53' : ''}`).join('\n')}
interface Gi0/0/1\ndescription fibre operateur, contrat FO-20418\nip address 198.51.100.2 255.255.255.252\nip nat outside\nno shutdown
ip access-list extended BILLETTERIE-IN\n10 permit udp any eq bootpc any eq bootps\n20 permit udp 10.10.30.0 0.0.0.255 host 10.10.20.53 eq domain\n30 permit tcp 10.10.30.0 0.0.0.255 host 10.10.20.80 eq 443\n40 permit icmp 10.10.30.0 0.0.0.255 any\nip access-list standard INTERNE\n10 permit 10.10.0.0 0.0.255.255
interface Gi0/0/0.30\nip access-group BILLETTERIE-IN in\nip route 0.0.0.0 0.0.0.0 198.51.100.1\nip nat inside source list INTERNE interface Gi0/0/1 overload`,
};
const mkPort = sw => sw ? { desc: '', shut: false, mode: 'dyn', acc: 1, native: 1, allowed: null, err: null, pf: false, bg: false } : { desc: '', shut: true, ip: null, mask: null, nat: null, agIn: null, agOut: null, helper: [], v: null };
function mkDev(name) {
  const hw = HW[name], d = { name, kind: hw.kind, model: hw.model, mac: hw.mac, host: hw.kind === 'sw' ? 'Switch' : 'Router', ifs: {}, log: [], start: null, acl: {}, routes: [], nat: null, vlans: hw.kind === 'sw' ? { 1: 'default' } : null, dgw: null };
  for (const p of hw.ports) d.ifs[p] = mkPort(hw.kind === 'sw'); if (hw.kind === 'sw') d.ifs.Vl1 = Object.assign(mkPort(false), { svi: true }); return d;
}
// ===================================================================== journal des équipements : « Apr  3 08:47:12.137 CEST: %… »
function stamp(L, t) { const d = loc(t || L.now); const sec = Math.floor(d.getTime() / 1000); L.N.ms = L.N.sec === sec && L.N.ms < 960 ? L.N.ms + 11 + sec % 23 : 100 + hash('ms' + sec) % 300; L.N.sec = sec; return `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}.${String(L.N.ms).padStart(3, '0')} CEST: `; }
function emit(L, dn, line, t) { const d = L.N.D[dn], s = stamp(L, t) + line; d.log.push(s); if (d.log.length > 160) d.log.splice(0, 40); if (!L.N.quiet && L.R[dn]) L.R[dn].out.push(s); }

// ===================================================================== couche 1 : câbles et ports
const base = n => n.split('.')[0];
function peer(L, d, p) { for (const l of L.N.links) { if (l.off) continue; if (l.a[0] === d && l.a[1] === p) return l.b; if (l.b[0] === d && l.b[1] === p) return l.a; } return null; }
const adminUp = (L, d, p) => { const D = L.N.D[d]; if (!D) { const h = X.devOf(L, d); return !h || h.on !== false; } const i = D.ifs[p]; return !!i && !i.shut && !i.err; };
const portUp = (L, d, p) => { const o = peer(L, d, p); return !!o && adminUp(L, d, p) && adminUp(L, o[0], o[1]); };
function ifUp(L, dn, n) {
  const D = L.N.D[dn], i = D.ifs[n]; if (!i || i.shut) return false; if (n.startsWith('Vl')) { const v = +n.slice(2); return !!D.vlans[v] && Object.keys(D.ifs).some(p => p.startsWith('Gi') && portUp(L, dn, p) && carries(D, p, v)); }
  return n.includes('.') ? !D.ifs[base(n)].shut && portUp(L, dn, base(n)) : portUp(L, dn, n);
}
// ===================================================================== couche 2 : VLAN et trunks
const isTrunk = i => i.mode === 'trunk';
const allows = (i, v) => !i.allowed || i.allowed.includes(v);
const carries = (D, p, v) => { const i = D.ifs[p]; return isTrunk(i) ? allows(i, v) : i.acc === v; };
// toutes les extrémités qui partagent le domaine de diffusion du VLAN v, à partir d'un commutateur ; via = port d'entrée
function flood(L, sw, v, via, out, seen) {
  const D = L.N.D[sw]; if (!D || D.kind !== 'sw' || !D.vlans[v] || seen.has(sw)) return out; seen.add(sw);
  const svi = D.ifs['Vl' + v]; if (svi && svi.ip != null && !svi.shut) out.push({ k: 'svi', d: sw, i: 'Vl' + v, ip: n2ip(svi.ip), mac: macAdd(D.mac, 0x40 + v % 64) });
  for (const p of Object.keys(D.ifs)) {
    if (p === via || !p.startsWith('Gi') || !portUp(L, sw, p) || !carries(D, p, v)) continue; const o = peer(L, sw, p), P = L.N.D[o[0]];
    if (!P) { if (isTrunk(D.ifs[p]) && D.ifs[p].native !== v) continue; const h = X.devOf(L, o[0]); if (h) out.push({ k: 'host', d: o[0], h, sw, p }); continue; }
    if (P.kind === 'sw') { if (carries(P, o[1], v)) flood(L, o[0], v, o[1], out, seen); continue; }
    for (const n of Object.keys(P.ifs)) if (base(n) === o[1] && n !== o[1] && P.ifs[n].v === v && P.ifs[n].ip != null && ifUp(L, o[0], n)) out.push({ k: 'rt', d: o[0], i: n, ip: n2ip(P.ifs[n].ip), mac: macAdd(P.mac, 1), sw, p });
  }
  return out;
}
// domaine de diffusion vu par une machine, ou par une interface de routeur
function segHost(L, name) { const o = peer(L, name, 'eth0'); if (!o || !portUp(L, name, 'eth0')) return null; const D = L.N.D[o[0]]; if (!D) return null; const i = D.ifs[o[1]], v = isTrunk(i) ? i.native : i.acc; return { v, sw: o[0], port: o[1], ends: flood(L, o[0], v, null, [], new Set()).filter(e => e.d !== name) }; }
function segRt(L, dn, n) { const D = L.N.D[dn], i = D.ifs[n]; if (!i || i.v == null || !ifUp(L, dn, n)) return []; const o = peer(L, dn, base(n)), P = o && L.N.D[o[0]]; if (!P || !carries(P, o[1], i.v)) return []; return flood(L, o[0], i.v, o[1], [], new Set()); }
const ipOf = (L, e) => e.k === 'host' ? conf(L, e.h).ip : e.ip;
// qui répond à cette adresse sur le segment ? En cas de doublon, l'appareil bavard (une machine) l'emporte sur le routeur.
const owners = (L, ends, ip) => ends.filter(e => ipOf(L, e) === ip).sort((a, b) => (a.k === 'host' ? 0 : 1) - (b.k === 'host' ? 0 : 1));
const macOf = e => e.k === 'host' ? macDot(e.h.mac) : e.mac;

// ===================================================================== listes de filtrage (moteur de « btsroutage »)
const PORTN = { www: 80, domain: 53, ntp: 123, smtp: 25, telnet: 23, ftp: 21, bootps: 67, bootpc: 68, snmp: 161, syslog: 514 };
const portNum = p => PORTN[p] != null ? PORTN[p] : +p;
const wcOk = (ip, a) => a === 'any' || ((ip ^ a[0]) & ~a[1]) === 0;
function aceHit(e, p, std) { if (e.rem != null) return false; if (std) return wcOk(p.s, e.s); if (e.pr !== 'ip' && e.pr !== p.pr) return false; if (e.est && !p.est) return false; if (e.ic && e.ic !== p.ic) return false; return wcOk(p.s, e.s) && wcOk(p.d, e.d) && (e.sp == null || +p.sp === portNum(e.sp)) && (e.dp == null || +p.dp === portNum(e.dp)); }
// true (permis), false (refusé, par une ligne ou par le refus final) ou null (liste absente ou vide : tout passe)
function aclEval(L, d, name, p) { const a = d.acl[name]; if (!a || !a.ent.some(e => e.rem == null)) return null; for (const e of a.ent) if (aceHit(e, p, a.std)) { if (!L.mute) { e.hits = (e.hits || 0) + 1; if (e.log && e.act === 'deny') journalAcl(L, d, name, p); } return e.act === 'permit'; } return false; }
const agOk = (L, d, name, p) => !name || aclEval(L, d, name, p) !== false;
function journalAcl(L, d, name, p) { if (d.lastAcl === L.now) return; d.lastAcl = L.now; emit(L, d.name, `%FMANFP-6-IPACCESSLOG${p.pr === 'icmp' ? 'DP' : 'P'}: F0: fman_fp_image:  list ${name} denied ${p.pr} ${n2ip(p.s)}${p.sp ? `(${p.sp})` : ''} -> ${n2ip(p.d)}${p.dp ? `(${p.dp})` : ''}, 1 packet`); }

// ===================================================================== couche 3 : routage, traduction, sortie Internet
function routes(L, d) {
  const R = []; for (const [n, i] of Object.entries(d.ifs)) if (i.ip != null && ifUp(L, d.name, n)) R.push({ code: 'C', p: netOf(i.ip, i.mask), m: i.mask, ifn: n, ad: 0 }, { code: 'L', p: i.ip, m: 0xffffffff, ifn: n, ad: 0 });
  for (const r of d.routes) { const v = r.ifn ? (ifUp(L, d.name, r.ifn) ? r.ifn : null) : (R.find(x => x.code === 'C' && same(r.nh, x.p, x.m)) || {}).ifn; if (v) R.push({ code: 'S', p: r.p, m: r.m, nh: r.nh, ifn: v, ad: r.ad }); }
  return R;
}
const lookup = (R, dst) => R.filter(r => r.code !== 'L' && netOf(dst, r.m) === r.p).sort((a, b) => lenOf(b.m) - lenOf(a.m) || a.ad - b.ad)[0] || null;
const FAI = '198.51.100.1';
function natOk(L, d, src, inIf, outIf) { const i = d.ifs[inIf], o = d.ifs[outIf]; return !!d.nat && !!i && i.nat === 'inside' && !!o && o.nat === 'outside' && d.nat.ifn === outIf && aclEval({ mute: true }, d, d.nat.acl, { s: src }) === true; }
// un routeur reçoit un paquet par l'interface inn (null : c'est lui qui l'envoie)
function route(L, d, inn, p, hops) {
  const ii = inn && d.ifs[inn]; if (ii) { if (!agOk(L, d, ii.agIn, p)) return { st: 'acl', rip: n2ip(ii.ip), at: d.name, acl: ii.agIn }; hops.push(n2ip(ii.ip)); }
  for (const [n, i] of Object.entries(d.ifs)) if (i.ip === p.d && ifUp(L, d.name, n)) return { st: 'ok', to: { k: 'rt', d: d.name, i: n } };
  const r = lookup(routes(L, d), p.d); if (!r) return { st: 'loin', why: 'route', rip: ii ? n2ip(ii.ip) : null, at: d.name };
  const o = d.ifs[r.ifn]; if (!agOk(L, d, o.agOut, p) && ii) return { st: 'acl', rip: n2ip(ii.ip), at: d.name, acl: o.agOut };
  if (r.ifn === 'Gi0/0/1') { if (ii && !natOk(L, d, p.s, inn, r.ifn)) return { st: 'loin', why: 'nat', at: d.name }; if (L.N.wan !== 'ok') return { st: 'loin', why: 'operateur', at: d.name }; const ip = n2ip(p.d); if (ip !== FAI) hops.push(FAI); if (ip === FAI || X.LOIN[ip]) { if (ip !== FAI) hops.push('203.0.113.65', ip); return { st: 'ok', to: { k: 'net' } }; } return { st: 'loin', why: 'net' }; }
  const w = owners(L, segRt(L, d.name, r.ifn), n2ip(p.d))[0]; if (!w) return { st: 'loin', why: 'muet', rip: ii ? n2ip(ii.ip) : null, at: d.name }; hops.push(n2ip(p.d)); return { st: 'ok', to: w };
}
function send(L, name, c, p, hops) {
  const S = segHost(L, name); if (!S) return { st: 'cable' }; const d = n2ip(p.d);
  if (inNet(d, ip4(c.ip), c.len)) { const w = owners(L, S.ends, d)[0]; if (!w) return { st: 'voisin' }; hops.push(d); return { st: 'ok', to: w }; }
  if (!c.gw) return { st: 'pas-ip' }; if (!inNet(c.gw, ip4(c.ip), c.len)) return { st: 'passerelle' };
  const g = owners(L, S.ends, c.gw)[0]; if (!g) return { st: 'passerelle' }; if (g.k !== 'rt') return { st: 'loin', why: 'faux-routeur', by: g.d }; return route(L, L.N.D[g.d], g.i, p, hops);
}
const back = p => Object.assign({}, p, { s: p.d, d: p.s, sp: p.dp, dp: p.sp, est: true, ic: p.ic ? 'echo-reply' : undefined });
/* aller et retour d'une machine D vers une adresse. o : { pr: 'icmp' | 'tcp' | 'udp', dp: port }.
   st : ok, moi, pas-ip, cable, voisin, passerelle, acl (refus d'une liste), loin (perdu plus loin, ou au retour) */
function flow(L, D, ip, o = {}) {
  const d = ip4(ip); if (d == null) return { st: 'loin' }; const c = conf(L, D); if (inNet(ip, ip4('127.0.0.0'), 8) || ip === c.ip) return { st: 'moi', to: { k: 'host', d: D.name, h: D } }; if (!c.ip) return { st: c.src === 'media' ? 'cable' : 'pas-ip' };
  const pr = o.pr || 'icmp', p = { pr, s: ip4(c.ip), d, sp: pr === 'icmp' ? undefined : o.sp || 49152 + hash(D.name + ip + L.now) % 16000, dp: o.dp, ic: pr === 'icmp' ? 'echo' : undefined }, hops = [], r = send(L, D.name, c, p, hops); r.hops = hops; if (r.st !== 'ok') return r;
  const t = r.to; if (t.k === 'net' || t.k === 'rt' || t.k === 'svi') return r; const tc = conf(L, t.h), b = send(L, t.d, tc, back(p), []); if (b.st !== 'ok') return { st: 'loin', why: 'retour', back: b, hops, to: t }; if (b.to.k === 'host' && b.to.d !== D.name) return { st: 'loin', why: 'doublon', hops, to: t }; return r;
}
// TTL lu dans la réponse : 255 au départ pour un équipement Cisco, 128 pour Windows, 64 pour Linux et l'imprimante ; un de moins par routeur
function ttl(L, r, near) { const t = r.to || {}; return t.k === 'net' ? 56 : t.k === 'rt' ? 255 : (t.k === 'svi' ? 255 : L.W[t.d] ? 128 : 64) - (near || r.st === 'moi' ? 0 : 1); }
// ping lancé par un équipement réseau
function pingFrom(L, dn, ip, srcIf) {
  const D = L.N.D[dn], d = ip4(ip); let r; if (D.kind === 'sw') { const v = Object.keys(D.ifs).find(n => n.startsWith('Vl') && D.ifs[n].ip != null && !D.ifs[n].shut); if (!v) return { ok: false }; const i = D.ifs[v], E = flood(L, dn, +v.slice(2), null, [], new Set()); if (same(d, i.ip, i.mask)) { const w = owners(L, E.filter(e => e.d !== dn), ip)[0]; return { ok: d === i.ip || !!w }; } const g = D.dgw && owners(L, E, D.dgw)[0]; if (!g || g.k !== 'rt') return { ok: false }; r = route(L, L.N.D[g.d], g.i, { pr: 'icmp', s: i.ip, d, ic: 'echo' }, []); return { ok: r.st === 'ok' }; }
  const R = lookup(routes(L, D), d), src = srcIf ? D.ifs[srcIf].ip : R ? D.ifs[R.ifn].ip : null; const hops = []; r = route(L, D, null, { pr: 'icmp', s: src || 0, d, ic: 'echo' }, hops); if (r.st !== 'ok' || r.to.k !== 'host') return { ok: r.st === 'ok', why: r.why, hops, noroute: !R };
  const b = send(L, r.to.d, conf(L, r.to.h), { pr: 'icmp', s: d, d: src, ic: 'echo-reply' }, []); return { ok: b.st === 'ok' && b.to.k === 'rt', hops };
}

// ===================================================================== relais DHCP : la demande atteint-elle le serveur ? → adresse du relais, '' sur place, null sinon
function dhcpPath(L, D, H) {
  const S = segHost(L, D.name); if (!S) return null; if (S.ends.some(e => e.k === 'host' && e.d === H.name)) return '';
  for (const e of S.ends) if (e.k === 'rt') { const R = L.N.D[e.d], i = R.ifs[e.i]; if (!i.helper.includes(H.ip)) continue; const q = { pr: 'udp', s: 0, d: 0xffffffff, sp: 68, dp: 67 }; if (!agOk(L, R, i.agIn, q)) continue; const r = route(L, R, null, { pr: 'udp', s: i.ip, d: ip4(H.ip), sp: 67, dp: 67 }, []); if (r.st === 'ok' && r.to.k === 'host' && r.to.d === H.name) return n2ip(i.ip); }
  return null;
}
// ===================================================================== changements d'état : messages %LINK, et postes qui redemandent une adresse
const upMap = L => { const o = {}; for (const [dn, D] of Object.entries(L.N.D)) for (const n of Object.keys(D.ifs)) o[dn + '|' + n] = D.ifs[n].shut ? 2 : ifUp(L, dn, n) ? 1 : 0; return o; };
function suivi(L, avant) {
  const ap = upMap(L); for (const k of Object.keys(ap)) { const a = avant[k], b = ap[k]; if (a === b || a === undefined) continue; const [dn, n] = k.split('|'); if (n.includes('.')) continue; const l = longIf(n);
    if (b === 2) emit(L, dn, `%LINK-5-CHANGED: Interface ${l}, changed state to administratively down`); else if (!(a === 2 && b === 0)) emit(L, dn, `%LINK-3-UPDOWN: Interface ${l}, changed state to ${b ? 'up' : 'down'}`); if (a === 1 || b === 1) emit(L, dn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${l}, changed state to ${b === 1 ? 'up' : 'down'}`); }
  for (const h of [...Object.values(L.W), ...Object.values(L.P)]) { const o = peer(L, h.name, 'eth0'), k = o && o.join('|'); if (o && avant[k] !== 1 && ap[k] === 1 && !h.ip && !(h.nic && h.nic.mode === 'static')) X.dhcp(L, h); }
}
// ===================================================================== création
function initNet(L, spec) {
  L.N = { D: {}, links: LINKS.map(l => ({ a: [l[0], l[1]], b: [l[2], l[3]] })), wan: 'ok', quiet: true }; for (const n of Object.keys(HW)) { L.N.D[n] = mkDev(n); X.iosLoad(L, n, REF[n]); }
  const c = (spec || {}).ios || {}; for (const n of Object.keys(HW)) L.N.D[n].start = X.runCfg(L.N.D[n]); for (const n in c) { X.iosLoad(L, n, c[n]); if (!(spec.nonSauve || []).includes(n)) L.N.D[n].start = X.runCfg(L.N.D[n]); } for (const D of Object.values(L.N.D)) D.log = [];
}
X.net = { HW, VL, REF, FAI, normIf, longIf, cdpIf, ifSort, macDot, macAdd, parseVlans, fmtVlans, mkDev, mkPort, emit, stamp, base, peer, adminUp, portUp, ifUp, isTrunk, allows, carries, flood, segHost, segRt, owners, ipOf, macOf, PORTN, portNum, aclEval, routes, lookup, flow, ttl, pingFrom, dhcpPath, upMap, suivi, initNet, lenOf, isMask, netOf, same, ip2n, n2ip, maskOf, clone, pad, lpad, hash };
})(typeof window !== 'undefined' ? window : globalThis);
