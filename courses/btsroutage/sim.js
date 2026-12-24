/* Uptime, cours btsroutage : « Routage, NAT et listes de filtrage » (BTS SIO SISR, deuxième année). Modèle sans DOM.
   L'état persistant (configuration des routeurs, table NAT, horloge) vit dans L.D ; compute(L) en dérive L.c : interfaces,
   voisins OSPF, calcul du plus court chemin, tables de routage, passerelle HSRP. walk() fait avancer un paquet routeur par
   routeur, avec listes de filtrage et traduction d'adresses. Les sorties « show » ne lisent que cet état.
   Base : moteur du cours encsvc, copié puis réduit ; OSPF écrit pour ce cours. Grammaire des commandes : engine.js. */
(function (G) {
'use strict';
const X = G.BTR = {};

// ================================================================ utilitaires
const two = n => String(n).padStart(2, '0');
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ip2n = s => { const p = String(s == null ? '' : s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0) >>> 0; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const maskOf = l => l <= 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const lenOf = m => { let n = 0; for (let i = 31; i >= 0; i--) { if (m >>> i & 1) n++; else break; } return n; };
const isMask = m => m != null && maskOf(lenOf(m)) === m;
const netOf = (a, m) => (a & m) >>> 0;
const same = (a, b, m) => netOf(a, m) === netOf(b, m);
const cidr = s => { const [a, l] = String(s).split('/'); return { ip: ip2n(a), m: maskOf(+l), l: +l }; };
const isPriv = n => { const a = n >>> 24, b = n >>> 16 & 255; return a === 10 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168); };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const hms = s => { s = Math.max(0, Math.floor(s)); return s < 86400 ? [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':') : `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h`; };
const clone = o => JSON.parse(JSON.stringify(o));

// ================================================================ matériel et machines d'Aurora
const RT = 'C8300-1N1S-6T', RTP = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3', 'Gi0/0/4', 'Gi0/0/5'];
const HW = {
  'rt-siege': { mac: '6c8b.d3f0.1100', sn: 'FDO2651M0A1' }, 'rt-boutique': { mac: '6c8b.d3f0.2100', sn: 'FDO2651M0B4' }, 'rt-stade': { mac: '6c8b.d3f0.3100', sn: 'FDO2651M0C9' },
  'rt-siege2': { mac: '6c8b.d3f0.1200', sn: 'FDO2651M0A7' }, 'rt-labo1': { mac: '6c8b.d3f0.9100', sn: 'FDO2651M0L1' }, 'rt-labo2': { mac: '6c8b.d3f0.9200', sn: 'FDO2651M0L2' }, 'rt-labo3': { mac: '6c8b.d3f0.9300', sn: 'FDO2651M0L3' },
  Box: { mac: '3c7c.3f11.0a00', sn: 'BOX0001', hidden: true },
};
const HOSTS = {
  'PC-COM07': ['f4:a8:0d:31:5e:07', 'poste de Thomas, commercial'], 'PC-COMPTA02': ['f4:a8:0d:31:5e:22', 'poste de la comptabilité'], 'PC-ACC01': ['f4:a8:0d:31:5e:01', 'poste de l\'accueil'],
  'SRV-FICHIERS': ['bc:24:11:a1:00:11', 'serveur de fichiers'], 'SRV-DNS01': ['bc:24:11:a1:00:53', 'serveur de noms'], 'SRV-WEB01': ['bc:24:11:a1:00:80', 'billetterie en ligne'],
  'CAISSE-BOUT01': ['00:1c:7f:20:30:11', 'caisse principale de la boutique'], 'BORNE-CLIENT01': ['00:1c:7f:20:31:40', 'écran en libre accès de la boutique'],
  'PC-BILL01': ['f4:a8:0d:40:00:11', 'guichet 1 du stade'], 'CAM-STADE01': ['38:f3:ab:10:00:01', 'caméra de l\'entrée nord'], 'PC-ATEL01': ['f4:a8:0d:60:00:10', 'poste de l\'atelier'],
  'PC-LABO01': ['f4:a8:0d:91:00:11', 'poste de test'], 'PC-LABO02': ['f4:a8:0d:92:00:12', 'poste de test'], 'SITE-FOURN': ['02:00:5e:00:00:80', 'site web d\'un fournisseur'], 'PC-TEST4G': ['02:00:5e:00:00:50', 'portable de test, relié à un partage 4G'],
};
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+)*)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Gi', 'Lo'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : 1); };
const macAdd = (m, k) => { const h = (parseInt(m.replace(/\./g, '').slice(4), 16) + k).toString(16).padStart(8, '0'); return m.slice(0, 4) + '.' + h.slice(0, 4) + '.' + h.slice(4); };
const ifMac = (d, ifn) => { const k = d.ports.indexOf(ifn); return macAdd(d.mac, k >= 0 ? k : 0x40 + (+ifn.replace(/\D/g, '') % 64)); };
const macDot = m => { const h = m.replace(/:/g, ''); return h.slice(0, 4) + '.' + h.slice(4, 8) + '.' + h.slice(8); };

// ================================================================ fabrication des équipements
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, mask: null, sec: [], nat: null, agIn: null, agOut: null, hs: {}, oa: null, ocost: null, hello: null, dead: null, prio: 1 }, o);
const blank = () => ({ ifs: {}, acl: {}, routes: [], trk: {}, ospf: null, nat: { st: [], dyn: [], out: [], pool: {}, tr: [], hits: 0, miss: 0, exp: 0, id: 1, pid: 1, tmo: {}, dropIO: 0 }, dbg: {} });
function mkDev(name) {
  const hw = HW[name], d = Object.assign({ kind: 'rt', name, host: 'Router', model: RT, mac: hw.mac, sn: hw.sn, ports: RTP, hidden: !!hw.hidden, log: [], start: null }, blank());
  RTP.forEach(p => { d.ifs[p] = mkIf({ shut: true }); }); return d;
}

// ================================================================ horloge et journal
const T0 = Date.UTC(2027, 9, 4, 6, 4, 0); // lundi 4 octobre 2027, 8 h 04 à Paris ; le routeur affiche l'heure UTC
const nowMs = L => T0 + Math.floor((L.t || 0) * 1000);
function fmtClock(ms) { const t = new Date(ms); return `*${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.${String(t.getUTCMilliseconds()).padStart(3, '0')} UTC ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; }
function stamp(L) {
  L.seq = (L.seq || 0) + 1; if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++; const t = new Date(nowMs(L) + 12 + L.sn * 23);
  return `*${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.${String(t.getUTCMilliseconds()).padStart(3, '0')}: `;
}
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!d || !d.log || L.boot) return; const s = stamp(L) + line;
  if (!dbg) { d.log.push(s); if (d.log.length > 80) d.log.splice(0, d.log.length - 80); }
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 260) L.ev.splice(0, L.ev.length - 260); };

// ================================================================ création, sauvegarde, reprise
/* spec.net = { devs: [...], hosts: { nom: { ip, gw, svc } }, segs: [{ id, kind, ends: ['équipement:interface', …] }],
   cloud: { wan: { WAN1: { gw, net } } }, cfg: { équipement: 'commandes IOS' }, traffic: [{ from, to, dp }] } */
function createLab(spec) {
  const net = (typeof spec.net === 'function' ? spec.net() : spec.net) || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, st: { fh: {}, up: {}, adj: {}, dr: {}, rts: {} }, segs: [], cloud: null, traffic: clone(net.traffic || []), quiet: true, boot: true, c: null, spec: { id: spec.id, view: spec.view } };
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = cidr(h.ip); L.D[n] = Object.assign({ kind: 'host', name: n, mac: HOSTS[n][0], role: HOSTS[n][1], svc: [] }, clone(h), { ip: a.ip, mask: a.m, gw: h.gw ? ip2n(h.gw) : null }); }
  if (net.cloud) L.cloud = clone(net.cloud);
  L.segs = (net.segs || []).map(s => ({ id: s.id, kind: s.kind || 'p2p', ends: s.ends.map(e => { const [d, i] = e.split(':'); return { d, i: i || 'eth0' }; }) }));
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  compute(L); L.t = 1260; compute(L); L.boot = false;
  for (const d of Object.values(L.D)) if (d.log) { d.start = X.runCfg(L, d.name); d.nat.tr = []; d.log = []; }
  for (const d of Object.values(L.D)) if (d.acl) Object.values(d.acl).forEach(a => a.ent.forEach(e => { delete e.hits; }));
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.quiet = false; L.ev = [];
  return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out) && !/Warning/.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
// redémarrage : le routeur repart de sa configuration enregistrée
function reload(L, n) {
  const d = L.D[n], cfg = d.start; Object.assign(d, blank(), { host: 'Router', log: [], rl: null }); d.ports.forEach(p => { d.ifs[p] = mkIf(); });
  for (const k of Object.keys(L.st.fh)) if (k.startsWith(n + '|')) delete L.st.fh[k];
  L.boot = true; loadCfg(L, n, cfg.split('\n').filter(x => !/^(Building|Current|version|service|end)/.test(x)).join('\n')); L.boot = false; L.t += 95; compute(L);
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, seq: L.seq, st: L.st }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.st = s.st;
  L.quiet = true; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false;
  return L;
}

// ================================================================ interfaces et segments
const isDev = d => !!d && d.kind === 'rt';
const segOf = (L, dn, ifn) => L.segs.find(s => s.ends.some(e => e.d === dn && e.i === ifn)) || null;
const devsOf = L => Object.values(L.D).filter(isDev);
function ifUp(L, dn, ifn) {
  const d = L.D[dn]; if (!isDev(d)) return true; const i = d.ifs[ifn]; if (!i || i.shut) return false;
  if (ifn.startsWith('Lo')) return true; const s = segOf(L, dn, ifn); if (!s) return false;
  if (s.kind !== 'p2p') return true;
  return s.ends.every(e => { const o = L.D[e.d]; return !isDev(o) || (o.ifs[e.i] && !o.ifs[e.i].shut); });
}
const ifState = (L, dn, ifn) => { const i = L.D[dn].ifs[ifn]; if (i.shut) return ['administratively down', 'down']; return ifUp(L, dn, ifn) ? ['up', 'up'] : ['down', 'down']; };

// ================================================================ listes de filtrage
const PORTN = { www: 80, domain: 53, ntp: 123, smtp: 25, telnet: 23, ftp: 21, bootps: 67, bootpc: 68, snmp: 161, syslog: 514 };
const portNum = p => PORTN[p] != null ? PORTN[p] : +p;
const wcOk = (ip, a) => a === 'any' || ((ip ^ a[0]) & ~a[1]) === 0;
function aceHit(e, p, std) {
  if (e.rem != null) return false; if (std) return wcOk(p.s, e.s);
  if (e.pr !== 'ip' && e.pr !== p.pr) return false; if (e.est && !p.est) return false; if (e.ic && e.ic !== p.ic) return false;
  return wcOk(p.s, e.s) && wcOk(p.d, e.d) && (e.sp == null || +p.sp === portNum(e.sp)) && (e.dp == null || +p.dp === portNum(e.dp));
}
// renvoie true (permit), false (deny, écrit ou implicite) ou null (liste absente ou vide)
function aclEval(d, name, p, count) {
  const a = d.acl[name]; if (!a || !a.ent.some(e => e.rem == null)) return null;
  for (const e of a.ent) if (aceHit(e, p, a.std)) { if (count) e.hits = (e.hits || 0) + 1; return e.act === 'permit'; }
  return false;
}
const agOk = (d, name, p, count) => !name || aclEval(d, name, p, count) !== false;

// ================================================================ OSPF
const NOH = () => ({ nhs: [], d: Infinity });
function autoRid(L, d) { let lo = null, any = null; for (const [n, i] of Object.entries(d.ifs)) { if (i.ip == null || !L.c.up[d.name + '|' + n]) continue; if (n.startsWith('Lo')) { if (lo == null || i.ip > lo) lo = i.ip; } else if (any == null || i.ip > any) any = i.ip; } return lo != null ? lo : any; }
const netStmt = (o, ip) => { let b = null; for (const n of o.nets) if (((ip ^ n.ip) & ~n.wc) === 0 && (!b || lenOf(~n.wc >>> 0) > lenOf(~b.wc >>> 0))) b = n; return b; };
const isPas = (o, n) => o.pasDef ? !o.npas.includes(n) : o.pas.includes(n);
// a entend-il les messages Hello de b ? null (oui) ou la raison du silence
function deafO(L, a, b) {
  if (b.pas) return 'pas-b'; if (a.pas) return 'pas-a';
  const i = L.D[a.d].ifs[a.i]; if (i.agIn && !agOk(L.D[a.d], i.agIn, { pr: 'ospf', s: b.ip, d: ip2n('224.0.0.5') })) return 'acl';
  if (a.area !== b.area) return 'area'; if (a.mask !== b.mask || !same(a.ip, b.ip, a.mask)) return 'net'; if (a.hello !== b.hello || a.dead !== b.dead) return 'timers'; if (a.rid === b.rid) return 'rid'; return null;
}
function ospf(L) {
  const c = L.c, O = c.os = { oif: [], ext: [], err: [], rt: {} };
  for (const d of devsOf(L)) {
    const o = d.ospf; if (!o) continue; if (o.arid == null) o.arid = o.rid != null ? o.rid : autoRid(L, d); if (o.arid == null) continue;
    for (const n of Object.keys(d.ifs).sort(ifSort)) { const i = d.ifs[n]; if (i.ip == null || !c.up[d.name + '|' + n]) continue; const st = netStmt(o, i.ip), area = i.oa != null ? i.oa : st ? st.area : null; if (area == null) continue; const s = segOf(L, d.name, n), hello = i.hello || 10; O.oif.push({ d: d.name, i: n, seg: s ? s.id : null, ip: i.ip, mask: i.mask, area, how: i.oa != null ? 'Interface Config' : 'Network Statement', cost: i.ocost || 1, hello, dead: i.dead || hello * 4, prio: i.prio, pas: isPas(o, n), lo: n.startsWith('Lo'), rid: o.arid, nb: [], deaf: [] }); }
  }
  for (const a of O.oif) for (const b of O.oif) {
    if (a.d === b.d || !a.seg || a.seg !== b.seg) continue; const x = deafO(L, a, b), y = deafO(L, b, a);
    if (!x) a.nb.push({ x: b, st: y ? 'INIT' : 'FULL' }); else a.deaf.push({ x: b, why: x });
    if (x === 'area') O.err.push([a.d, `%OSPF-4-ERRRCV: Received invalid packet: mismatched area ID${b.area === 0 ? ', from backbone area must be virtual-link but not found' : ''} from ${n2ip(b.ip)}, ${longIf(a.i)}`]);
    if (x === 'rid') O.err.push([a.d, `%OSPF-4-DUP_RTRID_NBR: OSPF detected duplicate router-id ${n2ip(b.rid)} from ${n2ip(b.ip)} on interface ${longIf(a.i)}`]);
  }
  // routeur désigné et son second, segment par segment ; ceux qui sont en place le restent
  const seen = new Set();
  for (const a of O.oif) {
    if (a.lo || !a.seg) continue; const k = a.seg + '|' + a.area; if (!a.nb.some(n => n.st === 'FULL')) { a.role = a.pas || a.prio ? 'DR' : 'DROTH'; a.dr = a; a.bdr = null; continue; } if (seen.has(k)) continue; seen.add(k);
    const G0 = O.oif.filter(b => b.seg === a.seg && b.area === a.area && b.nb.some(n => n.st === 'FULL')), ok = G0.filter(b => b.prio > 0).sort((p, q) => q.prio - p.prio || q.rid - p.rid), was = L.st.dr[k] || {}, by = n => ok.find(b => b.d === n);
    let dr = by(was.dr) || by(was.bdr) || ok[0], bdr = ok.find(b => b !== dr && b.d === was.bdr) || ok.find(b => b !== dr); L.st.dr[k] = { dr: dr && dr.d, bdr: bdr && bdr.d };
    G0.forEach(b => { b.dr = dr; b.bdr = bdr; b.role = b === dr ? 'DR' : b === bdr ? 'BDR' : 'DROTH'; });
  }
  for (const k of Object.keys(L.st.dr)) if (!seen.has(k)) delete L.st.dr[k];
  // plus court chemin, zone par zone
  const names = [...new Set(O.oif.map(x => x.d))], areas = n => [...new Set(O.oif.filter(x => x.d === n).map(x => x.area))], M = {};
  const spf = (n, area) => {
    const T = { [n]: { d: 0, nhs: [] } }, done = new Set();
    for (;;) {
      const u = Object.keys(T).filter(k => !done.has(k)).sort((p, q) => T[p].d - T[q].d)[0]; if (!u) break; done.add(u);
      for (const x of O.oif) if (x.d === u && x.area === area) for (const e of x.nb) { if (e.st !== 'FULL') continue; const v = e.x.d, nd = T[u].d + x.cost, h = u === n ? [{ nh: e.x.ip, ifn: x.i }] : T[u].nhs, t = T[v] || (T[v] = NOH()); if (done.has(v) && nd >= t.d && nd !== t.d) continue; if (nd < t.d) { t.d = nd; t.nhs = h.slice(); } else if (nd === t.d) h.forEach(z => { if (!t.nhs.some(w => w.nh === z.nh)) t.nhs.push(z); }); }
    }
    return T;
  };
  const best = (R, p, m, code, metric, nhs, dist) => { if (!nhs.length) return; const k = p + '/' + m, o = R[k], rank = { O: 0, 'O IA': 1, 'O E2': 2 }; if (o && (rank[o.code] < rank[code] || (o.code === code && (o.metric < metric || (o.metric === metric && (o.dist || 0) < (dist || 0)))))) return; if (o && o.code === code && o.metric === metric && (o.dist || 0) === (dist || 0)) { nhs.forEach(z => { if (!o.nhs.some(w => w.nh === z.nh)) o.nhs.push(z); }); return; } R[k] = { code, p, m, metric, nhs: nhs.slice(), dist: dist || 0 }; };
  const stubs = (v, area) => O.oif.filter(x => x.d === v && x.area === area).map(x => ({ p: x.lo ? x.ip : netOf(x.ip, x.mask), m: x.lo ? 0xffffffff : x.mask, cost: x.cost }));
  for (const n of names) { O.rt[n] = {}; M[n] = {}; for (const a of areas(n)) { const T = M[n][a] = spf(n, a); for (const v of Object.keys(T)) if (v !== n) for (const s of stubs(v, a)) best(O.rt[n], s.p, s.m, 'O', T[v].d + s.cost, T[v].nhs); } }
  // entre zones : les routeurs de bordure (zone 0 plus une autre) résument pour les autres
  const abr = names.filter(n => areas(n).length > 1 && areas(n).includes(0)), own = (b, not) => areas(b).filter(a => a !== not).flatMap(a => stubs(b, a).concat(Object.keys(M[b][a]).filter(v => v !== b).flatMap(v => stubs(v, a).map(s => ({ p: s.p, m: s.m, cost: s.cost + M[b][a][v].d })))));
  const summary = (n, a) => { for (const b of abr) { const t = b !== n && M[n][a] && M[n][a][b]; if (!t) continue; const L1 = own(b, a).concat(a === 0 ? [] : Object.values(O.rt[b]).filter(r => r.code === 'O IA').map(r => ({ p: r.p, m: r.m, cost: r.metric }))); for (const s of L1) best(O.rt[n], s.p, s.m, 'O IA', t.d + s.cost, t.nhs); } };
  for (const n of names) if (areas(n).includes(0)) summary(n, 0); for (const n of names) if (!areas(n).includes(0)) areas(n).forEach(a => summary(n, a));
  // routes apportées de l'extérieur : route par défaut, routes statiques redistribuées
  for (const n of names) {
    const o = L.D[n].ospf, base = c.base[n]; const add = (p, m, metric) => O.ext.push({ n, p, m, metric }); if (o.dio && (o.dio.always || base.some(r => r.m === 0))) add(0, 0, 1);
    for (const k of Object.keys(o.red)) for (const r of base) if (r.m !== 0 && r.code === (k === 'static' ? 'S' : 'C') && !O.oif.some(x => x.d === n && netOf(x.ip, x.mask) === r.p && x.mask === r.m)) add(r.p, r.m, 20);
  }
  for (const n of names) for (const e of O.ext) { if (e.n === n) continue; let t = null; for (const a of areas(n)) { const z = M[n][a][e.n]; if (z && (!t || z.d < t.d)) t = z; } if (!t) for (const a of areas(n)) for (const b of abr) { const z = M[n][a][b]; if (z && areas(b).some(q => M[b][q][e.n]) && (!t || z.d < t.d)) t = z; } if (t) best(O.rt[n], e.p, e.m, 'O E2', e.metric, t.nhs, t.d); }
  O.abr = abr; O.asbr = names.filter(n => L.D[n].ospf.dio || Object.keys(L.D[n].ospf.red).length); O.T = M;
}
// journal des voisinages : montée, chute, erreurs
function ospfLog(L) {
  const cur = {}; for (const x of L.c.os.oif) for (const n of x.nb) if (n.st === 'FULL') cur[[x.d, x.i, n.x.rid].join('|')] = L.D[x.d].ospf.pid;
  const was = L.st.adj;
  for (const k of Object.keys(was)) if (!cur[k]) { const [d, i, r] = k.split('|'), up = L.c.up[d + '|' + i] && L.c.os.oif.some(x => x.d === d && x.i === i && !x.pas); emit(L, d, `%OSPF-5-ADJCHG: Process ${was[k]}, Nbr ${n2ip(+r)} on ${longIf(i)} from FULL to DOWN, Neighbor Down: ${up ? 'Dead timer expired' : 'Interface down or detached'}`); }
  for (const k of Object.keys(cur)) if (!was[k]) { const [d, i, r] = k.split('|'); emit(L, d, `%OSPF-5-ADJCHG: Process ${cur[k]}, Nbr ${n2ip(+r)} on ${longIf(i)} from LOADING to FULL, Loading Done`); }
  L.st.adj = cur; const told = L.st.told || {}, now = {}; for (const [d, m] of L.c.os.err) { now[d + m] = 1; if (!told[d + m]) emit(L, d, m); } L.st.told = now;
}

// ================================================================ table de routage
function trackUp(L, d, n) { const t = d.trk[n]; return !t || !!L.c.up[d.name + '|' + t.ifn]; }
function baseRt(L, d) {
  const out = [];
  for (const [n, i] of Object.entries(d.ifs)) if (i.ip != null && L.c.up[d.name + '|' + n]) { out.push({ code: 'C', p: netOf(i.ip, i.mask), m: i.mask, ifn: n, nh: null, ad: 0 }); out.push({ code: 'L', p: i.ip, m: 0xffffffff, ifn: n, nh: null, ad: 0 }); }
  const con = out.filter(r => r.code === 'C'), best = {};
  for (const r of d.routes) {
    let ifn = r.ifn; if (ifn && !L.c.up[d.name + '|' + ifn]) continue; if (r.track != null && !trackUp(L, d, r.track)) continue;
    if (!ifn) { const c = con.find(x => same(x.p, r.nh, x.m)); if (!c || Object.values(d.ifs).some(i => i.ip === r.nh)) continue; ifn = c.ifn; }
    const k = r.p + '/' + r.m; if (con.some(x => x.p === r.p && x.m === r.m)) continue; if (!best[k] || r.ad < best[k].ad) best[k] = { code: 'S', p: r.p, m: r.m, ifn, nh: r.nh, ad: r.ad };
  }
  return out.concat(Object.values(best));
}
function fullRt(L, d) {
  const out = L.c.base[d.name].slice(), O = L.c.os.rt[d.name]; if (!O) return out; const DI = 110;
  for (const r of Object.values(O)) { const k = out.findIndex(x => x.p === r.p && x.m === r.m && x.code !== 'L'); if (k >= 0) { if (out[k].ad <= DI) continue; out.splice(k, 1); } out.push({ code: r.code, p: r.p, m: r.m, ad: DI, metric: r.metric, nhs: r.nhs, nh: r.nhs[0].nh, ifn: r.nhs[0].ifn }); }
  return out;
}
function lookup(L, d, dst) { let b = null; for (const r of L.c.rt[d.name] || []) if (netOf(dst, r.m) === r.p && (!b || lenOf(r.m) > lenOf(b.m))) b = r; return b; }

// ================================================================ qui répond à une adresse sur un segment ?
const HMAC = g => '0000.0c07.ac' + (g & 255).toString(16).padStart(2, '0');
function owners(L, s, ip) {
  const out = [];
  for (const e of s.ends) {
    const o = L.D[e.d];
    if (e.d === 'internet') { const w = L.cloud && L.cloud.wan[s.id]; if ((w && ip2n(w.gw) === ip) || (s.id === 'INET' && ip === ip2n('192.0.2.1'))) out.push({ d: 'internet', i: s.id, mac: '0011.92aa.0001' }); continue; }
    if (!o) continue; if (o.kind === 'host') { if (o.ip === ip) out.push({ d: e.d, i: e.i, mac: macDot(o.mac) }); continue; }
    if (!L.c.up[e.d + '|' + e.i]) continue; const i = o.ifs[e.i]; if (i.ip == null) continue;
    if (i.ip === ip || i.sec.some(x => x.ip === ip)) { out.push({ d: e.d, i: e.i, mac: ifMac(o, e.i) }); continue; }
    if (L.c.fh.some(m => m.d === e.d && m.i === e.i && m.vip === ip && m.state === 'Active')) { out.push({ d: e.d, i: e.i, mac: HMAC(L.c.fh.find(m => m.d === e.d && m.i === e.i && m.vip === ip).g), vip: true }); continue; }
    if (i.nat === 'outside' && same(ip, i.ip, i.mask) && natAlias(o, ip)) out.push({ d: e.d, i: e.i, mac: ifMac(o, e.i), nat: true });
  }
  return out;
}
const natAlias = (d, ip) => d.nat.st.some(r => r.ig === ip) || Object.values(d.nat.pool).some(p => ip >= p.a && ip <= p.b);

// ================================================================ NAT
const natIfIp = (d, r) => r.ifn ? (d.ifs[r.ifn] ? d.ifs[r.ifn].ip : null) : r.ig;
const dynMatch = (d, r, p) => aclEval(d, r.acl, p, true) === true;
const poolSize = p => p.b - p.a + 1;
function poolFree(d, p, il) {
  const own = d.nat.tr.find(t => t.kind === 'dyn' && t.pool === p.name && t.il === il); if (own) return own.ig;
  for (let a = p.a; a <= p.b; a++) if (!d.nat.tr.some(t => t.ig === a) && !d.nat.st.some(t => t.ig === a)) return a;
  return null;
}
function patPort(d, pr, ig, want) {
  const used = x => d.nat.tr.some(t => t.pr === pr && t.ig === ig && t.igp === x) || d.nat.st.some(t => t.pr === pr && natIfIp(d, t) === ig && t.igp === x);
  if (!used(want)) return want; let x = want < 512 ? 1 : want < 1024 ? 512 : 1024; while (used(x)) x++; return x;
}
const natDbg = (L, d, t) => { if (d.dbg['ip nat']) emit(L, d.name, `NAT*: ${t} [${1000 + (L.seq * 7919) % 60000}]`, true); };
// inside → outside, après la décision de routage
function natOut(L, d, p, oif) {
  const n = d.nat, q = Object.assign({}, p), o0 = n.out.find(r => r.ol === p.d); if (o0) q.d = o0.og;
  const same5 = t => t.pr === p.pr && t.il === p.s && t.ilp === p.sp && t.ol === p.d && t.olp === p.dp && t.igp != null;
  const put = (ig, igp, kind, extra) => {
    let t = n.tr.find(same5); if (t) { n.hits++; t.t = L.t; } else { n.miss++; t = Object.assign({ pr: p.pr, il: p.s, ilp: p.sp, ig, igp, ol: p.d, olp: p.dp, og: q.d, ogp: p.dp, kind, t0: L.t, t: L.t }, extra); n.tr.push(t); }
    q.s = t.ig; q.sp = t.igp; natDbg(L, d, `s=${n2ip(p.s)}->${n2ip(q.s)}, d=${n2ip(q.d)}`); return { p: q, nat: true };
  };
  const sp = n.st.find(r => r.pr && r.pr === p.pr && r.il === p.s && r.ilp === p.sp); if (sp && natIfIp(d, sp) != null) return put(natIfIp(d, sp), sp.igp, 'stx');
  const st = n.st.find(r => !r.pr && r.il === p.s); if (st) return put(st.ig, p.sp, 'stx');
  const old = n.tr.find(same5); if (old) return put();
  for (const r of n.dyn) {
    if (!dynMatch(d, r, p, oif)) continue;
    if (r.pool) {
      const po = n.pool[r.pool]; if (!po) return { drop: 'nat-nopool' };
      if (r.over) return put(po.a, patPort(d, p.pr, po.a, p.sp), 'pat', { rid: r.id, pool: r.pool });
      const ig = poolFree(d, po, p.s);
      if (ig == null) { po.miss = (po.miss || 0) + 1; n.dropIO++; if (!po.told) { po.told = true; emit(L, d.name, `%NAT-6-ADDR_ALLOC_FAILURE: Address allocation failed; pool ${po.id} may be exhausted [2]`); } return { drop: 'nat-pool' }; }
      if (!n.tr.some(t => t.kind === 'dyn' && t.il === p.s && t.igp == null)) n.tr.push({ pr: null, il: p.s, ilp: null, ig, igp: null, kind: 'dyn', rid: r.id, pool: r.pool, t0: L.t, t: L.t });
      return put(ig, p.sp, 'dyx', { rid: r.id, pool: r.pool });
    }
    const ig = natIfIp(d, r); if (ig == null) return { drop: 'nat-noip' };
    return put(ig, r.over ? patPort(d, p.pr, ig, p.sp) : p.sp, 'pat', { rid: r.id });
  }
  return { p: q, nat: false };
}
// outside → inside, avant la décision de routage
function natIn(L, d, p) {
  const n = d.nat, q = Object.assign({}, p); let hit = null;
  const t = n.tr.find(t => t.pr === p.pr && t.igp != null && t.ig === p.d && t.igp === p.dp && t.og === p.s && t.ogp === p.sp);
  if (t) { hit = { ip: t.il, port: t.ilp }; t.t = L.t; }
  if (!hit) { const s = n.st.find(r => r.pr === p.pr && natIfIp(d, r) === p.d && r.igp === p.dp); if (s) hit = { ip: s.il, port: s.ilp }; }
  if (!hit) { const s = n.st.find(r => !r.pr && r.ig === p.d); if (s) hit = { ip: s.il, port: p.dp }; }
  if (!hit) { const s = n.tr.find(r => r.kind === 'dyn' && r.igp == null && r.ig === p.d); if (s) hit = { ip: s.il, port: p.dp }; }
  if (hit) {
    n.hits++; q.d = hit.ip; q.dp = hit.port;
    if (!t) n.tr.push({ pr: p.pr, il: q.d, ilp: q.dp, ig: p.d, igp: p.dp, ol: p.s, olp: p.sp, og: p.s, ogp: p.sp, kind: 'stx', t0: L.t, t: L.t });
  }
  const o = n.out.find(r => r.og === p.s); if (o) { q.s = o.ol; hit = hit || {}; }
  if (hit) natDbg(L, d, `s=${n2ip(p.s)}${q.s !== p.s ? '->' + n2ip(q.s) : ''}, d=${n2ip(p.d)}${q.d !== p.d ? '->' + n2ip(q.d) : ''}`);
  return q;
}
const natTmo = (d, t) => t.kind === 'dyn' ? (d.nat.tmo.timeout || 86400) : t.pr === 'icmp' ? (d.nat.tmo['icmp-timeout'] || 60) : t.pr === 'udp' ? (d.nat.tmo['udp-timeout'] || 300) : (d.nat.tmo['tcp-timeout'] || 86400);
function natExpire(L) { let c = false; for (const d of devsOf(L)) { const k = d.nat.tr.filter(t => L.t - t.t < natTmo(d, t)); if (k.length !== d.nat.tr.length) { d.nat.exp += d.nat.tr.length - k.length; d.nat.tr = k; c = true; } } return c; }

// ================================================================ acheminement paquet par paquet
/* p = { pr, s, sp, d, dp }. from = nom de l'équipement ou du poste. Renvoie { ok, at, p, why, hops, rip } ;
   rip = adresse du routeur qui a refusé le paquet, celle que l'expéditeur voit dans son message d'erreur. */
function walk(L, from, p0, ttl = 30) {
  let p = Object.assign({}, p0), at = from, inIf = null, rip = null; const hops = [], note = x => { if (L.trail) L.trail.push(Object.assign({ n: at, p: Object.assign({}, p) }, x)); }; // L.trail : relevé facultatif des décisions, pour les leçons
  const fail = (why, x) => { note(Object.assign({ fail: why }, x)); return Object.assign({ ok: false, at, p, why, hops, rip: at === from ? null : rip }, x); };
  const send = (seg, nh) => { if (!seg) return 'nolink'; const o = owners(L, seg, nh).filter(z => z.d !== at); if (!o.length) return 'noarp'; at = o[0].d; inIf = o[0].i; return null; };
  for (let n = 0; n < ttl; n++) {
    const node = L.D[at];
    if (at === 'internet') {
      const w = L.cloud.wan[inIf]; if (w && ip2n(w.gw) === p.d) return { ok: !isPriv(p.s), at, p, why: isPriv(p.s) ? 'private' : null, hops: hops.concat({ n: at, ip: p.d }) };
      if (n) hops.push({ n: at, ip: w ? ip2n(w.gw) : ip2n('192.0.2.1') });
      if (isPriv(p.s) || isPriv(p.d)) return fail('private');
      let sid = null; if (same(p.d, ip2n('192.0.2.0'), maskOf(24))) sid = 'INET'; else for (const [id, x] of Object.entries(L.cloud.wan)) { const c = cidr(x.net); if (same(p.d, c.ip, c.m)) sid = id; }
      if (!sid) return fail('isp-noroute'); const f = send(L.segs.find(s => s.id === sid), p.d); if (f) return fail(f); continue;
    }
    if (!node) return fail('nolink');
    if (node.kind === 'host') {
      if (node.ip === p.d && at !== from) { note({ end: true }); return { ok: true, at, p, hops: hops.concat({ n: at, ip: p.d }) }; }
      if (at !== from || n) return fail('nohost');
      const seg = segOf(L, at, 'eth0'), nh = same(node.ip, p.d, node.mask) ? p.d : node.gw; if (nh == null) return fail('nogw');
      note({ start: true, nh }); const f = send(seg, nh); if (f) return fail(nh === node.gw ? 'gw-' + f : f); continue;
    }
    const i = inIf && node.ifs[inIf], p1 = p, come = inIf;
    if (i) {
      rip = i.ip; if (i.agIn && !agOk(node, i.agIn, p, true)) return fail('acl', { acl: i.agIn, dir: 'in' });
      if (i.nat === 'outside') p = natIn(L, node, p);
      hops.push({ n: at, ip: i.ip });
    }
    const mine = Object.entries(node.ifs).some(([k, z]) => (z.ip === p.d || z.sec.some(x => x.ip === p.d)) && L.c.up[at + '|' + k]) || L.c.fh.some(m => m.d === at && m.vip === p.d && m.state === 'Active');
    if (mine) { note({ end: true }); return { ok: true, at, p, hops, local: true }; }
    const r = lookup(L, node, p.d); if (!r) return fail('noroute');
    const o = node.ifs[r.ifn];
    if (o.nat === 'outside' && (!i || i.nat === 'inside')) { const z = natOut(L, node, p, r.ifn); if (z.drop) return fail(z.drop); p = z.p; }
    if (i && o.agOut && !agOk(node, o.agOut, p, true)) return fail('acl', { acl: o.agOut, dir: 'out' });
    note({ route: r, come, was: p1, aclIn: i && i.agIn, aclOut: i && o.agOut });
    const f = send(segOf(L, at, r.ifn), r.nh != null ? r.nh : p.d); if (f) return fail(f);
  }
  return fail('ttl');
}
// aller puis retour ; le service doit exister à l'arrivée
function flow(L, from, dst, o = {}) {
  const pr = o.pr || 'icmp', sp = o.sp || (pr === 'icmp' ? 1 + hash(from + dst) % 40 : 49152 + hash(from + dst + (o.dp || '')) % 9000), dp = pr === 'icmp' ? sp : o.dp;
  const node = L.D[from]; let src = o.src;
  if (src == null) { if (node.kind === 'host') src = node.ip; else { const r = lookup(L, node, dst); if (!r) return { ok: false, why: 'noroute', way: 'aller', at: from, hops: [] }; src = node.ifs[r.ifn].ip; } }
  const p = { pr, s: src, sp, d: dst, dp }; if (pr === 'icmp') p.ic = 'echo'; const a = walk(L, from, p);
  if (!a.ok) return Object.assign(a, { way: 'aller' });
  const T = L.D[a.at];
  if (pr !== 'icmp') { const open = a.at !== 'internet' && (T.kind === 'host' ? (T.svc || []).includes(pr + '/' + a.p.dp) : pr === 'tcp' && a.p.dp === 22); if (!open) return Object.assign(a, { ok: false, why: 'closed', way: 'aller' }); }
  const q = { pr, s: a.p.d, sp: a.p.dp, d: a.p.s, dp: a.p.sp, est: true }; if (pr === 'icmp') q.ic = 'echo-reply'; const b = walk(L, a.at, q);
  if (!b.ok) return { ok: false, way: 'retour', why: b.why, hops: a.hops, saw: a.p, at: a.at, acl: b.acl };
  if (b.at !== from || b.p.d !== src || b.p.s !== dst) return { ok: false, way: 'retour', why: 'mismatch', hops: a.hops, saw: a.p, at: a.at };
  return { ok: true, hops: a.hops, saw: a.p, at: a.at };
}
const ping = (L, from, dst, src) => flow(L, from, typeof dst === 'string' ? ip2n(dst) : dst, { src: src == null ? null : typeof src === 'string' ? ip2n(src) : src });

// ================================================================ HSRP : une passerelle virtuelle portée par deux routeurs
function fhrp(L) {
  const M = [], S = L.st.fh, groups = {};
  for (const s of L.segs) for (const e of s.ends) {
    const d = L.D[e.d]; if (!isDev(d)) continue; const i = d.ifs[e.i]; if (!i) continue; const up = !!L.c.up[e.d + '|' + e.i] && i.ip != null;
    for (const g of Object.values(i.hs)) { let pr = g.prio; for (const t of g.trk) if (d.trk[t.o] && !trackUp(L, d, t.o)) pr -= t.dec; const m = { d: e.d, i: e.i, seg: s.id, g: g.g, ver: 1, cfg: g, vip: g.ip, ip: i.ip, prio: Math.max(0, pr), up: up && g.ip != null, k: [e.d, e.i, g.g].join('|'), mac: HMAC(g.g), pre: g.pre, state: 'Init', act: null, sby: null }; M.push(m); if (m.up) (groups[s.id + '|' + g.g] ||= []).push(m); }
  }
  const better = (a, b) => a.prio !== b.prio ? a.prio > b.prio : a.ip > b.ip, top = l => l.slice().sort((a, b) => better(a, b) ? -1 : 1);
  for (const g of Object.values(groups)) {
    const prev = g.filter(m => S[m.k] && S[m.k].s === 'Active'); let act = top(prev.length ? prev : g)[0]; if (prev.length) { const ch = top(g.filter(m => m !== act && m.pre && m.prio > act.prio))[0]; if (ch) act = ch; }
    act.state = 'Active'; const rest = top(g.filter(m => m !== act)); rest.forEach((m, k) => { m.state = k ? 'Listen' : 'Standby'; m.act = act; m.sby = rest[0]; }); act.act = act; act.sby = rest[0] || null;
  }
  for (const m of M) {
    const o = S[m.k] || { s: 'Init', since: L.t, n: 0 }, say = (x, y) => emit(L, m.d, `%HSRP-5-STATECHANGE: ${longIf(m.i)} Grp ${m.g} state ${x} -> ${y}`);
    if (o.s !== m.state) { if (m.state === 'Active') { if (o.s !== 'Standby') say('Speak', 'Standby'); say('Standby', 'Active'); } else if (m.state === 'Standby') { if (o.s === 'Active') say('Active', 'Speak'); say('Speak', 'Standby'); } else say(o.s, m.state); S[m.k] = { s: m.state, since: L.t, n: o.n + 1 }; } else if (!S[m.k]) S[m.k] = o;
    m.since = S[m.k].since; m.n = S[m.k].n;
  }
  for (const k of Object.keys(S)) if (!M.some(m => m.k === k)) delete S[k];
  return M;
}

// ================================================================ boucle de calcul
function compute(L) {
  const c = L.c = { up: {}, base: {}, rt: {}, fh: (L.c && L.c.fh) || [], os: { oif: [], rt: {}, err: [] } }, D = devsOf(L);
  for (const d of D) for (const n of Object.keys(d.ifs)) {
    const k = d.name + '|' + n, u = ifUp(L, d.name, n), was = L.st.up[k]; c.up[k] = u;
    if (was !== undefined && was !== u) { emit(L, d.name, d.ifs[n].shut ? `%LINK-5-CHANGED: Interface ${longIf(n)}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${longIf(n)}, changed state to ${u ? 'up' : 'down'}`); emit(L, d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(n)}, changed state to ${u ? 'up' : 'down'}`); }
    L.st.up[k] = u;
  }
  for (const d of D) c.base[d.name] = baseRt(L, d);
  ospf(L); for (const d of D) c.rt[d.name] = fullRt(L, d); ospfLog(L);
  const age = {}; for (const d of D) for (const r of c.rt[d.name]) if (r.nhs) for (const h of r.nhs) { const k = [d.name, r.p, r.m, h.nh].join('|'); age[k] = L.st.rts[k] != null ? L.st.rts[k] : L.t; } L.st.rts = age;
  c.fh = fhrp(L);
  c.surf = L.traffic.map(f => Object.assign({ f }, flow(L, f.from, ip2n(f.to), { pr: f.pr || 'tcp', dp: f.dp || 443 })));
}
function tick(L, ms) {
  const t0 = L.t; L.t += Math.min(5000, ms || 1000) / 1000; const b = (x, y) => Math.floor(x / y); let ch = natExpire(L); for (const d of devsOf(L)) if (d.rl && L.t >= d.rl) { reload(L, d.name); if (L.R[d.name]) L.R[d.name].out.push('*** System restart ***', '(redémarrage programmé : le routeur a relu sa configuration enregistrée)'); ch = true; }
  if (b(L.t, 30) !== b(t0, 30)) { compute(L); ch = true; } return ch;
}

// ================================================================ sorties « show » : NAT
const ep = (ip, po) => ip == null ? '---' : n2ip(ip) + (po != null ? ':' + po : '');
function natRows(d) {
  const rows = d.nat.st.map(r => ({ pr: r.pr || '---', a: ep(natIfIp(d, r), r.pr ? r.igp : null), b: ep(r.il, r.pr ? r.ilp : null), c: '---', e: '---', st: true })).concat(d.nat.out.map(r => ({ pr: '---', a: '---', b: '---', c: ep(r.ol), e: ep(r.og), st: true })));
  for (const t of d.nat.tr) rows.push({ pr: t.pr || '---', a: ep(t.ig, t.igp), b: ep(t.il, t.ilp), c: t.pr ? ep(t.ol, t.olp) : '---', e: t.pr ? ep(t.og, t.ogp) : '---', t });
  return rows;
}
function showNatTr(L, d, verb) {
  const R = natRows(d); if (!R.length) return 'Total number of translations: 0'; const o = ['Pro  Inside global         Inside local          Outside local         Outside global'];
  for (const r of R) {
    o.push(`${pad(r.pr, 5)}${pad(r.a, 22)}${pad(r.b, 22)}${pad(r.c, 22)}${r.e}`);
    if (verb) { const f = t => { const m = new Date(T0 + t * 1000); return `${two(m.getUTCMonth() + 1)}/${two(m.getUTCDate())}/${two(m.getUTCFullYear() % 100)} ${two(m.getUTCHours())}:${two(m.getUTCMinutes())}:${two(m.getUTCSeconds())}`; }; o.push(r.t ? `  create: ${f(r.t.t0)}, use: ${f(r.t.t)}, timeout: ${hms(natTmo(d, r.t))}\n  Map-Id(In): ${r.t.rid || 0}\n  Flags: unknown\n  Application type: NA` : '  create: static, timeout: 00:00:00\n  Flags: static'); }
  }
  return o.concat('Total number of translations: ' + R.length).join('\n');
}
function showNatStat(L, d) {
  const n = d.nat, st = n.st.length + n.out.length, ext = n.tr.filter(t => t.pr).length + n.st.filter(r => r.pr).length, side = k => Object.keys(d.ifs).filter(i => d.ifs[i].nat === k).sort(ifSort).map(i => '  ' + longIf(i));
  const o = [`Total active translations: ${st + n.tr.length} (${st} static, ${n.tr.length} dynamic; ${ext} extended)`, 'Outside interfaces:', ...side('outside'), 'Inside interfaces: ', ...side('inside'), `Hits: ${n.hits}  Misses: ${n.miss}`, `Expired translations: ${n.exp}`, 'Dynamic mappings:'];
  if (n.dyn.length) o.push('-- Inside Source');
  for (const r of n.dyn) {
    o.push(`[Id: ${r.id}] access-list ${r.acl} ${r.pool ? 'pool ' + r.pool : 'interface ' + longIf(r.ifn)} refcount ${n.tr.filter(t => t.rid === r.id && t.pr).length}`);
    const p = n.pool[r.pool]; if (p) { const u = new Set(n.tr.filter(t => t.pool === p.name).map(t => t.ig)).size; o.push(` pool ${p.name}: id ${p.id}, netmask ${n2ip(p.m)}`, `\tstart ${n2ip(p.a)} end ${n2ip(p.b)}`, `\ttype generic, total addresses ${poolSize(p)}, allocated ${u} (${Math.floor(100 * u / poolSize(p))}%), misses ${p.miss || 0}`); }
  }
  return o.concat('nat-limit statistics:', ' max entry: max allowed 0, used 0, missed 0', `In-to-out drops: ${n.dropIO}  Out-to-in drops: 0`, 'Pool stats drop: 0  Mapping stats drop: 0', 'Port block alloc fail: 0', 'IP alias add fail: 0', 'Limit entry add fail: 0').join('\n');
}

// ================================================================ sorties « show » : HSRP
const tm = ms => ms % 1000 ? ms + ' msec' : ms / 1000 + ' sec';
const leftH = (L, m, ms) => (0.2 + (hash(m.k + Math.floor(L.t)) % 1000) / 1000 * (ms / 1000 - 0.3)).toFixed(3);
const fhSort = (a, b) => ifSort(a.i, b.i) || a.g - b.g;
const trkLines = (L, d, g) => g.trk.map(t => `Track object ${t.o}${d.trk[t.o] ? ' state ' + (trackUp(L, d, t.o) ? 'Up' : 'Down') : ' (unknown)'} decrement ${t.dec}`);
function hsrpBlock(L, d, m) {
  const g = m.cfg, up = m.up, me = m.state === 'Active', o = [`${longIf(m.i)} - Group ${m.g}${m.ver === 2 ? ' (version 2)' : ''}`, `  State is ${up ? m.state : 'Init' + (d.ifs[m.i].shut || !L.c.up[m.d + '|' + m.i] ? ' (interface down)' : g.ip == null ? ' (virtual IP not configured)' : ' (tracking shutdown)')}`, `    ${m.n} state change${m.n > 1 ? 's' : ''}, last state change ${hms(L.t - m.since)}`];
  o.push(`  Virtual IP address is ${g.ip != null ? n2ip(g.ip) : 'unknown'}`); g.sec.forEach(x => o.push(`    Secondary virtual IP address ${n2ip(x)}`));
  o.push(`  Active virtual MAC address is ${m.act ? m.act.mac : 'unknown'} (MAC ${me ? '' : 'Not '}In Use)`, `    Local virtual MAC address is ${m.mac} (v${m.ver} default)`, `  Hello time ${tm(g.hello)}, hold time ${tm(g.hold)}`);
  if (up && m.state !== 'Listen') o.push(`    Next hello sent in ${leftH(L, m, g.hello)} secs`);
  if (g.auth) o.push(`  Authentication ${g.auth.t === 'md5' ? 'MD5, key-string' : `text, string "${g.auth.k}"`}`);
  o.push(`  Preemption ${g.pre ? 'enabled' + (g.dly ? `, delay min ${g.dly} secs` : '') + (g.rel ? `, reload ${g.rel} secs` : '') : 'disabled'}`);
  const a = m.act, s = m.sby; o.push(`  Active router is ${me ? 'local' : a ? `${n2ip(a.ip)}, priority ${a.prio} (expires in ${leftH(L, a, g.hold)} sec)` : 'unknown'}`, `  Standby router is ${m.state === 'Standby' ? 'local' : s ? `${n2ip(s.ip)}, priority ${s.prio} (expires in ${leftH(L, s, g.hold)} sec)` : 'unknown'}`);
  o.push(`  Priority ${m.prio} (${g.prio === 100 ? 'default 100' : 'configured ' + g.prio})`); trkLines(L, d, g).forEach(x => o.push('    ' + x));
  o.push(`  Group name is "${g.name || `hsrp-${m.i}-${m.g}`}" (${g.name ? 'cfgd' : 'default'})`, `  FLAGS: ${me ? 1 : 0}/1`); return o.join('\n');
}
function showStandby(L, d, ifn, grp, brief) {
  const M = L.c.fh.filter(m => m.d === d.name && (!ifn || m.i === ifn) && (grp == null || m.g === grp)).sort(fhSort); if (!M.length) return '';
  if (!brief) return M.map(m => hsrpBlock(L, d, m)).join('\n');
  const o = ['                     P indicates configured to preempt.', '                     |', 'Interface   Grp  Pri P State   Active          Standby         Virtual IP'];
  for (const m of M) o.push(`${pad(m.i, 12)}${pad(m.g, 5)}${pad(m.prio, 4)}${m.cfg.pre ? 'P' : ' '} ${pad(m.state, 8)}${pad(m.state === 'Active' ? 'local' : m.act ? n2ip(m.act.ip) : 'unknown', 16)}${pad(m.state === 'Standby' ? 'local' : m.sby ? n2ip(m.sby.ip) : 'unknown', 16)}${m.vip != null ? n2ip(m.vip) : 'unknown'}`);
  return o.join('\n');
}
const showTrack = (L, d) => Object.entries(d.trk).map(([n, t]) => { const u = trackUp(L, d, n); return [`Track ${n}`, `  Interface ${longIf(t.ifn)} line-protocol`, `  Line protocol is ${u ? 'Up' : 'Down (hw ' + (d.ifs[t.ifn] && d.ifs[t.ifn].shut ? 'admin-down' : 'down') + ')'}`].join('\n'); }).join('\n');

// ================================================================ sorties « show » : interfaces, routes, listes, journal
const showIpBrief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(d.ifs).sort(ifSort).map(n => { const i = d.ifs[n], s = ifState(L, d.name, n); return `${pad(longIf(n), 23)}${pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16)}YES ${pad(i.ip != null ? 'manual' : 'unset', 7)}${pad(s[0], 22)}${s[1]}`; })).join('\n');
function showIpInt(L, d, n) {
  const i = d.ifs[n], s = ifState(L, d.name, n), o = [`${longIf(n)} is ${s[0]}, line protocol is ${s[1]}`]; if (i.ip == null) return o.concat('  Internet protocol processing disabled').join('\n');
  return o.concat(`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`, '  Broadcast address is 255.255.255.255', '  Address determined by setup command', '  MTU is 1500 bytes', '  Helper address is not set', '  Directed broadcast forwarding is disabled', `  Outgoing Common access list is not set`, `  Outgoing access list is ${i.agOut || 'not set'}`, '  Inbound Common access list is not set', `  Inbound  access list is ${i.agIn || 'not set'}`, '  Proxy ARP is enabled', '  Local Proxy ARP is disabled', '  Security level is default', '  Split horizon is enabled', '  ICMP redirects are always sent', '  ICMP unreachables are always sent', '  ICMP mask replies are never sent').join('\n');
}
// compteurs plausibles et stables : ils dépendent du port et avancent avec l'horloge du simulateur
function showInt(L, d, n) {
  const i = d.ifs[n], s = ifState(L, d.name, n), lo = n.startsWith('Lo'), up = s[1] === 'up', k = hash(d.name + n) % 9000, pk = up && !lo ? Math.floor(L.t * (3 + k % 9)) + k : 0, mac = ifMac(d, n);
  const o = [`${longIf(n)} is ${s[0]}, line protocol is ${s[1]} ${lo ? '' : up ? '(connected)' : '(notconnect)'}`.trimEnd(), lo ? '  Hardware is Loopback' : `  Hardware is C8300-1N1S-6T, address is ${mac} (bia ${mac})`]; if (i.desc) o.push('  Description: ' + i.desc); if (i.ip != null) o.push(`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`);
  o.push(`  MTU ${lo ? 1514 : 1500} bytes, BW ${lo ? 8000000 : 1000000} Kbit/sec, DLY ${lo ? 5000 : 10} usec, `, '     reliability 255/255, txload 1/255, rxload 1/255', `  Encapsulation ${lo ? 'LOOPBACK' : 'ARPA'}, loopback not set`, `  Keepalive ${lo ? 'set (10 sec)' : 'not supported '}`); if (!lo) o.push(`  Full Duplex, 1000Mbps, link type is auto, media type is RJ45`, '  output flow-control is off, input flow-control is off', '  ARP type: ARPA, ARP Timeout 04:00:00');
  return o.concat('  Last clearing of "show interface" counters never', '  Queueing strategy: fifo', `  5 minute input rate ${up && !lo ? 1000 * (1 + k % 40) : 0} bits/sec, ${up && !lo ? 1 + k % 12 : 0} packets/sec`, `  5 minute output rate ${up && !lo ? 1000 * (1 + k % 55) : 0} bits/sec, ${up && !lo ? 1 + k % 15 : 0} packets/sec`, `     ${pk} packets input, ${pk * 312} bytes, 0 no buffer`, '     0 runts, 0 giants, 0 throttles ', '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored', `     ${Math.floor(pk * 1.1)} packets output, ${Math.floor(pk * 1.1) * 287} bytes, 0 underruns`, '     0 output errors, 0 collisions, 1 interface resets').join('\n');
}
const showIntDesc = (L, d) => ['Interface                      Status         Protocol Description'].concat(Object.keys(d.ifs).sort(ifSort).map(n => { const s = ifState(L, d.name, n); return `${pad(n, 31)}${pad(s[0] === 'administratively down' ? 'admin down' : s[0], 15)}${pad(s[1], 9)}${d.ifs[n].desc}`.trimEnd(); })).join('\n');
// redémarrage programmé (reload in) : le filet de sécurité d'un réglage à distance
const inTxt = s => { const m = Math.floor(s / 60), r = Math.floor(s % 60); return [m ? `${m} minute${m > 1 ? 's' : ''}` : '', r ? `${r} second${r > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ') || '0 seconds'; };
const showReload = (L, d) => d.rl ? `Reload scheduled for ${fmtClock(T0 + d.rl * 1000).replace(/^\*|\.\d+/g, '')} (in ${inTxt(d.rl - L.t)}) by console` : 'No reload is scheduled.';
const CODES = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2', '       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP', '       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2', '       ia - IS-IS inter area, * - candidate default, U - per-user static route', '       + - replicated route, % - next hop override, p - overrides from PfR'];
function showRoute(L, d, ip, only) {
  let R = L.c.rt[d.name]; const age = (r, h) => hms(L.t - (L.st.rts[[d.name, r.p, r.m, h.nh].join('|')] || L.t));
  if (ip != null) {
    const r = lookup(L, d, ip); if (!r) return '% Network not in table'; const df = r.m === 0, h = [`Routing entry for ${n2ip(r.p)}/${lenOf(r.m)}${df ? ', supernet' : ''}`];
    if (r.nhs) { h.push(`  Known via "ospf ${d.ospf.pid}", distance ${r.ad}, metric ${r.metric}${df ? ', candidate default path' : ''}, type ${{ O: 'intra area', 'O IA': 'inter area', 'O E2': 'extern 2, forward metric 1' }[r.code]}`, `  Last update from ${n2ip(r.nh)} on ${longIf(r.ifn)}, ${age(r, r.nhs[0])} ago`, '  Routing Descriptor Blocks:'); r.nhs.forEach((x, k) => h.push(`  ${k ? ' ' : '*'} ${n2ip(x.nh)}, from ${n2ip(x.nh)}, ${age(r, x)} ago, via ${longIf(x.ifn)}`, `      Route metric is ${r.metric}, traffic share count is 1`)); return h.join('\n'); }
    return h.concat(`  Known via "${r.code === 'S' ? 'static' : 'connected'}", distance ${r.ad}, metric 0${r.code === 'S' ? (df ? ', candidate default path' : '') : ' (connected, via interface)'}`, '  Routing Descriptor Blocks:', `  * ${r.nh != null ? n2ip(r.nh) : 'directly connected, via ' + longIf(r.ifn)}`, '      Route metric is 0, traffic share count is 1').join('\n');
  }
  if (only) R = R.filter(r => only === 'ospf' ? r.nhs : only === 'static' ? r.code === 'S' : r.code === 'C' || r.code === 'L');
  const df = L.c.rt[d.name].find(r => r.m === 0), o = CODES.concat('', df ? `Gateway of last resort is ${df.nh != null ? n2ip(df.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', '');
  const vias = (r, head) => r.nhs ? r.nhs.map((h, k) => `${k ? ' '.repeat(head.length) : head} [${r.ad}/${r.metric}] via ${n2ip(h.nh)}, ${age(r, h)}, ${longIf(h.ifn)}`).join('\n') : r.nh != null ? `${head} [${r.ad}/0] via ${n2ip(r.nh)}` : `${head} is directly connected, ${longIf(r.ifn)}`;
  const df2 = R.find(r => r.m === 0); if (df2) o.push(vias(df2, pad(df2.nhs ? 'O*' + df2.code.slice(2) : 'S*', 6) + '0.0.0.0/0'));
  const by = {}; for (const r of R) { if (r.m === 0) continue; const a = r.p >>> 24, c = a < 128 ? 8 : a < 192 ? 16 : 24, k = netOf(r.p, maskOf(c)) + '/' + c; (by[k] ||= []).push(r); }
  for (const k of Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b))) {
    const l = by[k].sort((a, b) => a.p - b.p || lenOf(a.m) - lenOf(b.m)), ms = new Set(l.map(r => r.m)).size, [p, c] = k.split('/');
    if (l.length === 1 && lenOf(l[0].m) === +c) { o.push(vias(l[0], pad(l[0].code, 6) + n2ip(l[0].p) + '/' + c)); continue; }
    o.push(`      ${n2ip(+p)}/${c} is ${ms > 1 ? 'variably ' : ''}subnetted, ${l.length} subnet${l.length > 1 ? 's' : ''}${ms > 1 ? `, ${ms} masks` : ''}`);
    for (const r of l) o.push(vias(r, pad(r.code, 9) + n2ip(r.p) + '/' + lenOf(r.m)));
  }
  return o.join('\n');
}
const adTxt = a => a === 'any' ? 'any' : a[1] === 0 ? 'host ' + n2ip(a[0]) : n2ip(a[0]) + ' ' + n2ip(a[1]);
const PNAME = { tcp: { 80: 'www', 53: 'domain', 25: 'smtp', 23: 'telnet', 21: 'ftp' }, udp: { 53: 'domain', 67: 'bootps', 68: 'bootpc', 123: 'ntp', 161: 'snmp', 514: 'syslog' } }, pTxt = (pr, v) => ' eq ' + ((PNAME[pr] || {})[portNum(v)] || v);
const aceTxt = (e, std, show) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act} ${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : show ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : adTxt(e.s)}` : `${e.act} ${e.pr} ${adTxt(e.s)}${e.sp != null ? pTxt(e.pr, e.sp) : ''} ${adTxt(e.d)}${e.dp != null ? pTxt(e.pr, e.dp) : ''}${e.ic ? ' ' + e.ic : ''}${e.est ? ' established' : ''}${e.log ? ' log' : ''}`;
const showAcl = (d, only) => Object.entries(d.acl).filter(([n]) => !only || n === only).map(([n, a]) => [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, a.std, true)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`)).join('\n')).join('\n');
const showLog = d => ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '    Console logging: disabled', `    Monitor logging: level debugging, ${d.log.length} messages logged`, `    Buffer logging:  level debugging, ${d.log.length} messages logged`, '', 'Log Buffer (102400 bytes):', ''].concat(d.log).join('\n');
function showArp(L, d) {
  const o = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'], add = (ip, age, mac, n) => o.push(`Internet  ${pad(n2ip(ip), 17)}${lpad(age, 8)}   ${mac}  ARPA   ${longIf(n)}`);
  for (const n of Object.keys(d.ifs).sort(ifSort)) {
    const i = d.ifs[n]; if (i.ip == null || !L.c.up[d.name + '|' + n]) continue; add(i.ip, '-', ifMac(d, n), n); const s = segOf(L, d.name, n); if (!s) continue; const seen = new Set([i.ip]), ips = [];
    for (const e of s.ends) { if (e.d === d.name) continue; const x = L.D[e.d]; if (e.d === 'internet') { const w = L.cloud.wan[s.id]; if (w) ips.push(ip2n(w.gw)); } else if (x && x.kind === 'host') ips.push(x.ip); else if (x && x.ifs[e.i] && x.ifs[e.i].ip != null) ips.push(x.ifs[e.i].ip); }
    for (const ip of ips) if (!seen.has(ip) && same(ip, i.ip, i.mask)) { seen.add(ip); const w = owners(L, s, ip); if (w.length) add(ip, 1 + hash(d.name + ip) % 40, w[0].mac, n); }
  }
  return o.join('\n');
}
const showVersion = (L, d) => ['Cisco IOS XE Software, Version 17.12.04', 'Cisco IOS Software [Dublin], c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc1)', '', `${d.host} uptime is 6 weeks, 2 days, 4 hours, 11 minutes`, 'System returned to ROM by reload', '', `cisco ${d.model} (1RU) processor with 3763577K/6147K bytes of memory.`, `Processor board ID ${d.sn}`, '6 Gigabit Ethernet interfaces', '', 'Configuration register is 0x2102'].join('\n');

// ================================================================ sorties « show » : OSPF
const NOOSPF = '%OSPF: Router process not running';
const oifs = (L, d) => L.c.os.oif.filter(x => x.d === d.name), left = (L, x) => hms(x.dead - 1 - Math.floor(L.t) % x.hello);
const role = (x, n) => n.st !== 'FULL' ? 'DROTHER' : n.x === x.dr ? 'DR' : n.x === x.bdr ? 'BDR' : 'DROTHER';
function showNbr(L, d, det) {
  if (!d.ospf) return ''; const X0 = oifs(L, d).filter(x => x.nb.length); if (!X0.length) return '';
  if (det) return X0.flatMap(x => x.nb.map(n => [` Neighbor ${n2ip(n.x.rid)}, interface address ${n2ip(n.x.ip)}`, `    In the area ${x.area} via interface ${longIf(x.i)}`, `    Neighbor priority is ${n.x.prio}, State is ${n.st}, 6 state changes`, `    DR is ${x.dr ? n2ip(x.dr.ip) : '0.0.0.0'} BDR is ${x.bdr ? n2ip(x.bdr.ip) : '0.0.0.0'}`, '    Options is 0x12 in Hello (E-bit, L-bit)', `    Dead timer due in ${left(L, x)}`].join('\n'))).join('\n');
  return ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'].concat(X0.flatMap(x => x.nb.map(n => pad(n2ip(n.x.rid), 16) + lpad(n.x.prio, 3) + '   ' + pad(n.st + '/' + role(x, n), 16) + pad(left(L, x), 12) + pad(n2ip(n.x.ip), 16) + longIf(x.i)))).join('\n');
}
function showOIf(L, d, ifn, brief) {
  if (!d.ospf) return NOOSPF; let l = oifs(L, d); if (ifn) { l = l.filter(x => x.i === ifn); if (!l.length) return `%OSPF: OSPF not enabled on ${longIf(ifn)}`; } const full = x => x.nb.filter(n => n.st === 'FULL').length;
  if (brief) return ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C'].concat(l.map(x => pad(x.i, 13) + pad(d.ospf.pid, 6) + pad(x.area, 16) + pad(n2ip(x.ip) + '/' + lenOf(x.mask), 19) + pad(x.cost, 6) + pad(x.lo ? 'LOOP' : x.role, 6) + full(x) + '/' + x.nb.length)).join('\n');
  return l.map(x => {
    const o = [`${longIf(x.i)} is up, line protocol is up `, `  Internet Address ${n2ip(x.ip)}/${lenOf(x.mask)}, Interface ID ${8 + d.ports.indexOf(x.i)}, Area ${x.area}`, `  Attached via ${x.how}`, `  Process ID ${d.ospf.pid}, Router ID ${n2ip(x.rid)}, Network Type ${x.lo ? 'LOOPBACK' : 'BROADCAST'}, Cost: ${x.cost}`]; if (x.lo) return o.concat('  Loopback interface is treated as a stub Host').join('\n');
    o.push(`  Transmit Delay is 1 sec, State ${x.role === 'DROTH' ? 'DROTHER' : x.role}, Priority ${x.prio}`, `  Designated Router (ID) ${n2ip(x.dr.rid)}, Interface address ${n2ip(x.dr.ip)}`, x.bdr ? `  Backup Designated router (ID) ${n2ip(x.bdr.rid)}, Interface address ${n2ip(x.bdr.ip)}` : '  No backup designated router on this network', `  Timer intervals configured, Hello ${x.hello}, Dead ${x.dead}, Wait ${x.dead}, Retransmit 5`, `    oob-resync timeout ${Math.max(40, x.dead)}`, x.pas ? '    No Hellos (Passive interface) ' : `    Hello due in 00:00:0${Math.floor(L.t) % Math.min(10, x.hello)}`, `  Neighbor Count is ${x.nb.length}, Adjacent neighbor count is ${full(x)} `);
    x.nb.filter(n => n.st === 'FULL').forEach(n => o.push(`    Adjacent with neighbor ${n2ip(n.x.rid)}${role(x, n) === 'DR' ? '  (Designated Router)' : role(x, n) === 'BDR' ? '  (Backup Designated Router)' : ''}`)); return o.concat('  Suppress hello for 0 neighbor(s)').join('\n');
  }).join('\n');
}
function showProto(L, d) {
  const o = d.ospf; if (!o) return '*** IP Routing is NSF aware ***\n'; const l = oifs(L, d), ar = [...new Set(l.map(x => x.area))], pas = Object.keys(d.ifs).filter(n => isPas(o, n)).sort(ifSort);
  const out = ['*** IP Routing is NSF aware ***', '', `Routing Protocol is "ospf ${o.pid}"`, '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', `  Router ID ${n2ip(o.arid || 0)}`]; if (L.c.os.abr && L.c.os.abr.includes(d.name)) out.push('  It is an area border router'); if (L.c.os.asbr && L.c.os.asbr.includes(d.name)) out.push('  It is an autonomous system boundary router');
  const red = Object.keys(o.red); if (red.length || o.dio) out.push('  Redistributing External Routes from,', ...red.map(k => `    ${k}`));
  out.push(`  Number of areas in this router is ${ar.length}. ${ar.length} normal 0 stub 0 nssa`, '  Maximum path: 4', '  Routing for Networks:', ...o.nets.map(n => `    ${n2ip(n.ip)} ${n2ip(n.wc)} area ${n.area}`)); const ex = Object.keys(d.ifs).filter(n => d.ifs[n].oa != null); if (ex.length) out.push('  Routing on Interfaces Configured Explicitly:', ...ex.map(n => '    ' + longIf(n)));
  if (pas.length) out.push('  Passive Interface(s):', ...pas.map(n => '    ' + longIf(n))); const src = new Set(l.flatMap(x => x.nb.filter(n => n.st === 'FULL').map(n => n.x.rid)));
  return out.concat('  Routing Information Sources:', '    Gateway         Distance      Last Update', ...[...src].sort((a, b) => a - b).map(r => '    ' + pad(n2ip(r), 16) + lpad(110, 8) + '      ' + hms(L.t % 1700)), '  Distance: (default is 110)').join('\n');
}
function showOspf(L, d) {
  const o = d.ospf; if (!o) return NOOSPF; const l = oifs(L, d), ar = [...new Set(l.map(x => x.area))].sort((a, b) => a - b);
  return [` Routing Process "ospf ${o.pid}" with ID ${n2ip(o.arid || 0)}`, ` Start time: 00:00:21.114, Time elapsed: ${hms(L.t)}.000`, ' Supports only single TOS(TOS0) routes', ' Supports opaque LSA', ...(L.c.os.abr.includes(d.name) ? [' It is an area border router'] : []), ...(L.c.os.asbr.includes(d.name) ? [' It is an autonomous system boundary router'] : []), ` Number of areas in this router is ${ar.length}. ${ar.length} normal 0 stub 0 nssa`, ' Reference bandwidth unit is 100 mbps', ...ar.flatMap(a => [`    Area ${a === 0 ? 'BACKBONE(0)' : a}`, `        Number of interfaces in this area is ${l.filter(x => x.area === a).length}`, '        Area has no authentication'])].join('\n');
}

// ================================================================ configuration en texte (show running-config)
function runIf(L, d, n) {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc);
  o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); i.sec.forEach(x => o.push(` ip address ${n2ip(x.ip)} ${n2ip(x.mask)} secondary`));
  if (i.nat) o.push(' ip nat ' + i.nat); if (i.agIn) o.push(` ip access-group ${i.agIn} in`); if (i.agOut) o.push(` ip access-group ${i.agOut} out`);
  if (i.oa != null) o.push(` ip ospf ${d.ospf ? d.ospf.pid : 1} area ${i.oa}`); if (i.hello) o.push(' ip ospf hello-interval ' + i.hello); if (i.dead) o.push(' ip ospf dead-interval ' + i.dead); if (i.ocost) o.push(' ip ospf cost ' + i.ocost); if (i.prio !== 1) o.push(' ip ospf priority ' + i.prio);
  for (const g of Object.values(i.hs)) { const p = ` standby ${g.g} `; if (g.set) o.push(p + 'ip' + (g.ip != null ? ' ' + n2ip(g.ip) : '')); if (g.prio !== 100) o.push(p + 'priority ' + g.prio); if (g.pre) o.push(p + 'preempt'); g.trk.forEach(t => o.push(p + `track ${t.o} decrement ${t.dec}`)); }
  if (i.shut) o.push(' shutdown'); return o.join('\n');
}
function runCfg(L, dn) {
  const d = L.D[dn], n = d.nat, o = [], b = (...x) => { if (x.length) o.push(...x, '!'); }, q = d.ospf;
  b('version 17.12'); b('service timestamps debug datetime msec', 'service timestamps log datetime msec'); b('hostname ' + d.host);
  for (const [k, t] of Object.entries(d.trk)) b(`track ${k} interface ${longIf(t.ifn)} line-protocol`);
  for (const i of Object.keys(d.ifs).sort(ifSort)) b(runIf(L, d, i));
  if (q) b('router ospf ' + q.pid, ...(q.rid != null ? [' router-id ' + n2ip(q.rid)] : []), ...Object.keys(q.red).map(k => ` redistribute ${k} subnets`), ...(q.pasDef ? [' passive-interface default', ...q.npas.map(x => ' no passive-interface ' + longIf(x))] : q.pas.map(x => ' passive-interface ' + longIf(x))), ...q.nets.map(x => ` network ${n2ip(x.ip)} ${n2ip(x.wc)} area ${x.area}`), ...(q.dio ? [' default-information originate' + (q.dio.always ? ' always' : '')] : []));
  for (const p of Object.values(n.pool)) o.push(`ip nat pool ${p.name} ${n2ip(p.a)} ${n2ip(p.b)} netmask ${n2ip(p.m)}`); for (const [k, v] of Object.entries(n.tmo)) o.push(`ip nat translation ${k} ${v}`);
  for (const r of n.dyn) o.push(`ip nat inside source list ${r.acl} ${r.pool ? 'pool ' + r.pool : 'interface ' + longIf(r.ifn)}${r.over ? ' overload' : ''}`);
  for (const r of n.st) o.push(r.pr ? `ip nat inside source static ${r.pr} ${n2ip(r.il)} ${r.ilp} ${r.ifn ? 'interface ' + longIf(r.ifn) : n2ip(r.ig)} ${r.igp}${r.ifn ? '' : ' extendable'}` : `ip nat inside source static ${n2ip(r.il)} ${n2ip(r.ig)}`);
  for (const r of d.routes) o.push(`ip route ${n2ip(r.p)} ${n2ip(r.m)}${r.ifn ? ' ' + longIf(r.ifn) : ''}${r.nh != null ? ' ' + n2ip(r.nh) : ''}${r.ad !== 1 ? ' ' + r.ad : ''}${r.track != null ? ' track ' + r.track : ''}${r.name ? ' name ' + r.name : ''}`); if (o[o.length - 1] !== '!') o.push('!');
  for (const [k, a] of Object.entries(d.acl)) b(`ip access-list ${a.std ? 'standard' : 'extended'} ${k}`, ...a.ent.map(e => ` ${e.rem != null ? '' : e.seq + ' '}${aceTxt(e, a.std)}`));
  o.push('end'); return o.join('\n');
}

// ================================================================ lecture seule pour les objectifs, exports
const down = (L, d) => Object.keys(L.D[d].ifs).filter(i => L.D[d].ifs[i].ip != null && !L.c.up[d + '|' + i]);
const api = {
  D: (L, n) => L.D[n], ifc: (L, d, i) => L.D[d].ifs[i], n2ip, ip2n,
  up: (L, d, i, ip) => { const x = L.D[d].ifs[i], c = ip && cidr(ip); return !!L.c.up[d + '|' + i] && (!ip || (x.ip === c.ip && x.mask === c.m)); },
  saved: (L, ...n) => n.every(x => L.D[x].start === runCfg(L, x)),
  via: (L, d, ip) => { const r = lookup(L, L.D[d], ip2n(ip)); return r ? { code: r.code, nh: r.nh != null ? n2ip(r.nh) : null, ifn: r.ifn, ad: r.ad, nhs: (r.nhs || []).map(h => n2ip(h.nh)) } : null; },
  // voisinage OSPF complet entre deux routeurs, sur un segment donné si on le précise
  adj: (L, a, b, seg) => L.c.os.oif.some(x => x.d === a && (!seg || x.seg === seg) && x.nb.some(n => n.st === 'FULL' && n.x.d === b)),
  oif: (L, d, i) => L.c.os.oif.find(x => x.d === d && x.i === i) || null,
  // essais sans effet de bord sur la table NAT, les compteurs ni l'horloge
  try: (L, f) => { const k = [L.D, L.st, L.cloud, L.c, L.quiet, L.seq, L.R]; L.D = clone(L.D); L.st = clone(L.st); L.quiet = true; L.R = {}; try { return f(L); } finally { [L.D, L.st, L.cloud, L.c, L.quiet, L.seq, L.R] = k; } },
  flow: (L, from, ip, pr, dp) => api.try(L, () => flow(L, from, ip2n(ip), { pr: pr || 'icmp', dp })),
  ping: (L, from, ip) => api.flow(L, from, ip).ok, tcp: (L, from, ip, dp) => api.flow(L, from, ip, 'tcp', dp).ok, udp: (L, from, ip, dp) => api.flow(L, from, ip, 'udp', dp).ok,
  // « et si… » : applique une panne sur une copie, recalcule, puis évalue
  what: (L, cut, f) => { const M = Object.assign({}, L, { D: clone(L.D), st: clone(L.st), R: {}, quiet: true, ev: [] }); cut(M); compute(M); return f(M); },
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
};
Object.assign(X, { HW, HOSTS, createLab, snapshot, restore, reload, tick, compute, api, emit, ev, flow, ping, walk, lookup, owners, segOf, aclEval, aceHit, aceTxt, natIfIp, natRows, poolSize, mkIf, fmtClock, nowMs, down, isPas,
  ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, cidr, normIf, longIf, ifSort, ifMac, macDot, hms, pad, lpad, clone, hash, isDev, portNum, PORTN, runCfg, runIf,
  show: { natTr: showNatTr, natStat: showNatStat, standby: showStandby, track: showTrack, ipBrief: showIpBrief, ipInt: showIpInt, int: showInt, intDesc: showIntDesc, reload: showReload, route: showRoute, acl: showAcl, log: showLog, arp: showArp, version: showVersion, nbr: showNbr, oif: showOIf, proto: showProto, ospf: showOspf } });
})(typeof window !== 'undefined' ? window : globalThis);
