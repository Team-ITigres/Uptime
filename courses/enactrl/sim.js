/* Uptime — cours ENACTRL (ENARSI 3.1 et 3.3) : dépanner AAA et CoPP sur IOS XE 17.12, modèle sans DOM.
   L'état persistant (configuration, comptes, lignes, listes, serveurs) vit dans L.D ; compute(L) en dérive L.c : interfaces,
   tri du trafic par le CoPP, voisinages OSPF, EIGRP et BGP, puis routes. Un voisin ne tient que si ses paquets traversent la
   liste d'interface ET la classe CoPP où ils tombent. Une connexion suit le vrai chemin : liste, CoPP, access-class,
   transport, méthodes AAA (PASS, FAIL, ERROR), autorisation du shell puis de chaque commande ; un serveur muet coûte du
   temps à l'horloge simulée. Les sorties « show » sont en fin de fichier, la grammaire dans engine.js. */
(function (G) {
'use strict';
const X = G.ECT = {};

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
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const hms = s => { s = Math.max(0, Math.floor(s)); return s < 86400 ? [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':') : `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h`; };
const clone = o => JSON.parse(JSON.stringify(o));

// ================================================================ mots de passe : ce que la configuration affiche
/* Type 7 : le vrai brouillage réversible d'IOS. Types 5, 8 et 9 : empreintes de forme fidèle ; la table SEEN permet de
   recoller une empreinte affichée par « show running-config », comme sur un vrai équipement. */
const T7 = 'dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87';
const enc7 = (s, k) => two(k) + [...s].map((c, i) => (c.charCodeAt(0) ^ T7.charCodeAt((k + i) % 53)).toString(16).toUpperCase().padStart(2, '0')).join('');
const dec7 = s => { const k = parseInt(s.slice(0, 2), 10); if (!/^\d\d([0-9A-F]{2})+$/i.test(s) || k > 15) return null; return s.slice(2).match(/../g).map((h, i) => String.fromCharCode(parseInt(h, 16) ^ T7.charCodeAt((k + i) % 53))).join(''); };
const B64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const rnd64 = (seed, n) => { let o = '', h = hash(seed); for (let i = 0; i < n; i++) { h = Math.imul(h ^ (h >>> 13), 1540483477) + i * 2654435761 >>> 0; o += B64[(h >>> 7) % 64]; } return o; };
const SEEN = {};
function hashPw(type, pw) {
  const h = type === 5 ? `$1$${rnd64('s' + pw, 4)}$${rnd64('m' + pw, 22)}` : `$${type}$${rnd64(type + 's' + pw, 14)}$${rnd64(type + 'h' + pw, 43)}`;
  SEEN[h] = pw; return h;
}
// secret saisi : { t: type, h: empreinte affichée, pw: valeur connue du simulateur }
const mkSecret = (type, pw) => ({ t: type, h: hashPw(type, pw), pw });
const fromHash = (type, h) => ({ t: type, h, pw: SEEN[h] != null ? SEEN[h] : null });

// ================================================================ matériel et machines d'Aurora
const RT = 'C8300-1N1S-4T2X', SW = 'C9300-24T';
const RTP = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3', 'Te0/0/4', 'Te0/0/5'];
const SWP = [...Array.from({ length: 6 }, (_, k) => 'Gi1/0/' + (k + 1)), 'Te1/1/1', 'Te1/1/2'];
const HW = {
  'rt-siege01': { kind: 'rt', model: RT, mac: '6c8b.d3f0.1100', sn: 'FDO2651M0A1', ports: RTP },
  'rt-siege02': { kind: 'rt', model: RT, mac: '6c8b.d3f0.1200', sn: 'FDO2651M0A7', ports: RTP },
  'rt-stade01': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.2100', sn: 'FGL2614L1K2', ports: RTP.slice(0, 4) },
  'rt-oper01': { kind: 'rt', model: 'ASR1001-HX', mac: '0c75.bd10.7000', sn: 'JAE2519P0Q4', ports: RTP },
  'sw-coeur01': { kind: 'sw', model: SW, mac: '7c21.0e4a.c100', sn: 'FOC2540L0C1', ports: SWP },
};
const HOSTS = {
  'adm-ql01': 'poste d\'administration de Quentin', 'pc-hugo': 'poste du Service Desk', 'pc-thomas': 'portable de Thomas', 'srv-tac01': 'serveur TACACS+', 'srv-tac02': 'second serveur TACACS+',
  'srv-rad01': 'serveur RADIUS des équipements', 'mon01': 'supervision', 'web01': 'site de la billetterie', 'client-ext': 'supporter, depuis chez lui', 'pc-inconnu': 'machine inconnue',
};
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['vlan', 'Vl', 'Vlan'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+)*)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Gi', 'Te', 'Vl', 'Lo'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : 1); };

// ================================================================ fabrication des équipements
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, mask: null, agIn: null, agOut: null, unr: true, l2: false }, o);
// login : 'none' (no login), 'line' (login), 'local' (login local) ; ll, ex, cx : listes AAA nommées
const mkLine = vty => ({ pw: null, login: vty ? 'line' : 'none', ll: null, ex: null, cx: {}, tmo: [10, 0], tin: vty ? 'ssh' : null, acl: null, sync: false, priv: 1 });
function mkDev(name) {
  const hw = HW[name], d = { kind: hw.kind, name, host: hw.kind === 'sw' ? 'Switch' : 'Router', model: hw.model, mac: hw.mac, sn: hw.sn, ports: hw.ports, ifs: {}, routes: [],
    acl: {}, users: {}, en: { s: null, p: null }, con: mkLine(false), vty: Array.from({ length: 16 }, () => mkLine(true)), busy: [],
    dom: null, rsa: 0, sshv: 2, spe: false, http: false, https: false, banner: null, pmin: 0,
    blk: null, dly: 0, qacl: null, logF: false, logS: false, fails: [], quiet: 0, nfail: [],
    lev: {}, aaa: { nm: false, login: {}, enable: null, exec: {}, cmds: {}, acct: {}, console: false, cfgc: false, maxf: 0 }, snmp: [], dead: {},
    tac: {}, rad: {}, grp: {}, tacSrc: null, radSrc: null, stat: {},
    cm: {}, pm: {}, cp: null, cpAt: 0, dbg: {}, log: [], saved: true, extra: '', clk: 0 };
  hw.ports.forEach(p => { d.ifs[p] = mkIf({ shut: hw.kind === 'rt', l2: hw.kind === 'sw' }); });
  return d;
}

// ================================================================ horloge et journal
const T0 = Date.UTC(2027, 2, 8, 7, 30, 0); // lundi 8 mars 2027, 8 h 30 à Paris
const localMs = (L, d) => T0 + 3600000 + (L.off || 0) + Math.floor((L.t || 0) * 1000) + (d.clk || 0);
const hour = (t, ms) => `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${ms ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}`;
function fmtClock(L, d) { const t = new Date(localMs(L, d)); return `${hour(t, true)} CET ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; }
const longDate = (L, d) => { const t = new Date(localMs(L, d)); return `${hour(t)} CET ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; };
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!d || !d.log) return; if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++;
  const t = new Date(localMs(L, d) + 12 + L.sn * 7), s = `${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${hour(t, true)}: ${line}`;
  if (!dbg) { d.log.push(s); if (d.log.length > 100) d.log.splice(0, d.log.length - 100); }
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 260) L.ev.splice(0, L.ev.length - 260); };

// ================================================================ création, sauvegarde, reprise
/* spec.net = { devs, hosts: { nom: { ip, gw, svc: ['tcp/443'], tac | rad: { clients: { ip: clé }, users: { nom: { pw, priv, deny, permit } } } } },
   segs: [{ id, kind, ends: ['équipement:interface'] }], cfg: { équipement: 'commandes IOS' }, adj: [{ pr: 'ospf' | 'eigrp' | 'bgp', a: 'r1:if', b: 'r2:if', as, act, pps, sz }],
   routes: { équipement: [['réseau/l', 'saut suivant', 'interface', 'O' | 'D' | 'B']] }, journal: [[équipement, texte, secondes écoulées]], init(L), traffic: [{ n, d, i, pr, s, dst, sp, dp, pps, sz, good }], busy, extra } */
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, segs: [], adj: [], proutes: net.routes || {}, traffic: clone(net.traffic || []), quiet: true, boot: true, c: null, st: { nb: {}, at: {} }, spec: { id: spec.id, view: spec.view } };
  // net.at = 'HH:MM' : heure du jour à l'ouverture de la mission (8 h 40 par défaut)
  if (net.at) { const [h, m] = net.at.split(':'); L.off = ((+h) * 60 + (+m) - 520) * 60000; }
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = cidr(h.ip); L.D[n] = Object.assign({ kind: 'host', name: n, role: HOSTS[n], svc: [], down: false, log: null, acct: [], auth: [] }, clone(h), { ip: a.ip, mask: a.m, gw: h.gw ? ip2n(h.gw) : null }); }
  L.segs = (net.segs || []).map(s => ({ id: s.id, kind: s.kind || 'p2p', ends: s.ends.map(e => { const [d, i] = e.split(':'); return { d, i: i || 'eth0' }; }) }));
  L.adj = (net.adj || []).map(g => { const [a, b] = [g.a, g.b].map(e => { const [d, i] = e.split(':'); return { d, i }; }); return Object.assign({ pps: 2, sz: 100, as: g.pr === 'eigrp' ? 100 : null, act: a.d }, g, { a, b }); });
  compute(L);
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  for (const [n, b] of Object.entries(net.busy || {})) L.D[n].busy = clone(b);
  for (const [n, x] of Object.entries(net.extra || {})) L.D[n].extra = x;
  if (net.init) net.init(L);
  L.boot = false; L.t = 600; for (const d of devsOf(L)) d.cpAt = 0; compute(L);
  for (const d of devsOf(L)) { d.log = []; d.fails = []; d.stat = {}; keepStart(L, d); }
  (net.journal || []).forEach(([n, x, ago]) => { L.t = 600 - (ago || 0); emit(L, n, x); }); L.t = 600;
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.quiet = false; L.ev = [];
  return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf'; S.priv = 15;
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out) && !/Generating|Warning/.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
// copie « startup-config » : le texte affiché, et l'état remis en place par un redémarrage
const LIVE = ['log', 'saved', 'start', 'startD', 'stat', 'fails', 'nfail', 'dbg', 'reloadAt', 'dead'];
function keepStart(L, d) { const c = Object.assign({}, d); LIVE.forEach(k => { delete c[k]; }); d.startD = JSON.stringify(c); d.start = X.runCfg ? X.runCfg(L, d.name) : null; d.saved = true; }
function reload(L, dn) {
  const d = L.D[dn], c = JSON.parse(d.startD); for (const k of Object.keys(c)) d[k] = c[k];
  d.reloadAt = null; d.dbg = {}; d.fails = []; d.quiet = 0; d.saved = true; d.cpAt = L.t; compute(L); emit(L, dn, '%SYS-5-RESTART: System restarted --'); ev(L, 'reload', { d: dn });
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, st: L.st, traffic: L.traffic }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.st = s.st; L.traffic = s.traffic || L.traffic; for (const d of devsOf(L)) { [d.en.s, ...Object.values(d.users).map(u => u.sec)].forEach(x => { if (x && x.h) SEEN[x.h] = x.pw; }); }
  L.quiet = true; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false;
  return L;
}

// ================================================================ interfaces, segments, routes
const isDev = d => !!d && (d.kind === 'rt' || d.kind === 'sw');
const devsOf = L => Object.values(L.D).filter(isDev);
const segOf = (L, dn, ifn) => L.segs.find(s => s.ends.some(e => e.d === dn && e.i === ifn)) || null;
function ifUp(L, dn, ifn) {
  const d = L.D[dn]; if (!isDev(d)) return true; const i = d.ifs[ifn]; if (!i || i.shut) return false;
  if (ifn.startsWith('Lo')) return true; const s = segOf(L, dn, ifn); if (!s) return false;
  return s.kind !== 'p2p' || s.ends.every(e => { const o = L.D[e.d]; return !isDev(o) || (o.ifs[e.i] && !o.ifs[e.i].shut); });
}
const ifState = (L, dn, ifn) => { const i = L.D[dn].ifs[ifn]; if (i.shut) return ['administratively down', 'down']; return ifUp(L, dn, ifn) ? ['up', 'up'] : ['down', 'down']; };
const PRC = { O: 'ospf', D: 'eigrp', B: 'bgp' };
function routesOf(L, d) {
  const out = [];
  for (const [n, i] of Object.entries(d.ifs)) if (i.ip != null && L.c.up[d.name + '|' + n]) { out.push({ code: 'C', p: netOf(i.ip, i.mask), m: i.mask, ifn: n, nh: null, ad: 0 }); out.push({ code: 'L', p: i.ip, m: 0xffffffff, ifn: n, nh: null, ad: 0 }); }
  const con = out.filter(r => r.code === 'C');
  for (const r of d.routes) { const c = con.find(x => same(x.p, r.nh, x.m)); if (c) out.push({ code: 'S', p: r.p, m: r.m, ifn: c.ifn, nh: r.nh, ad: r.ad }); }
  for (const [p, nh, ifn, code = 'O'] of L.proutes[d.name] || []) if (L.c.nb.some(n => n.d === d.name && n.i === ifn && n.pr === PRC[code] && n.up)) { const c = cidr(p); if (!out.some(r => r.p === c.ip && r.m === c.m)) out.push({ code, p: c.ip, m: c.m, ifn, nh: ip2n(nh), ad: { O: 110, D: 90, B: 20 }[code] }); }
  return out;
}
function lookup(L, d, dst) { let b = null; for (const r of L.c.rt[d.name] || []) if (netOf(dst, r.m) === r.p && (!b || lenOf(r.m) > lenOf(b.m))) b = r; return b; }

// ================================================================ listes d'accès
/* entrée : { seq, act, pr, s, d, so, do, est, icmp, log, tr } ou { seq, rem }. Adresse : 'any' ou [adresse, masque générique].
   Port : ['eq' | 'neq' | 'gt' | 'lt', n] ou ['range', a, b]. */
const PORTN = { www: 80, domain: 53, ntp: 123, smtp: 25, telnet: 23, tacacs: 49, bgp: 179, ftp: 21, 'ftp-data': 20, tftp: 69, isakmp: 500, 'non500-isakmp': 4500, syslog: 514, snmp: 161, snmptrap: 162, bootps: 67, bootpc: 68 };
const TCPN = ['www', 'domain', 'smtp', 'telnet', 'tacacs', 'bgp', 'ftp', 'ftp-data'], UDPN = ['domain', 'ntp', 'tftp', 'isakmp', 'non500-isakmp', 'syslog', 'snmp', 'snmptrap', 'bootps', 'bootpc', 'tacacs'];
const portTxt = (pr, n) => { const l = pr === 'tcp' ? TCPN : UDPN; return l.find(k => PORTN[k] === n) || String(n); };
const PRN = { ip: null, icmp: 1, igmp: 2, tcp: 6, udp: 17, gre: 47, esp: 50, ahp: 51, eigrp: 88, ospf: 89, pim: 103 };
const ICMPT = { echo: [8], 'echo-reply': [0], unreachable: [3], 'ttl-exceeded': [11], 'time-exceeded': [11], redirect: [5], 'packet-too-big': [3] };
const wcOk = (ip, a) => a === 'any' || ((ip ^ a[0]) & ~a[1]) === 0;
const opOk = (v, o) => !o || (o[0] === 'eq' ? v === o[1] : o[0] === 'neq' ? v !== o[1] : o[0] === 'gt' ? v > o[1] : o[0] === 'lt' ? v < o[1] : v >= o[1] && v <= o[2]);
function aceHit(L, d, e, p, std) {
  if (e.rem != null) return false; if (std) return wcOk(p.s, e.s);
  if (e.pr !== 'ip' && e.pr !== p.pr && String(PRN[p.pr]) !== String(e.pr)) return false;
  if (e.icmp && !(ICMPT[e.icmp] || []).includes(p.ty)) return false; if (e.est && !p.ack) return false;
  return wcOk(p.s, e.s) && wcOk(p.d, e.d) && opOk(+p.sp, e.so) && opOk(+p.dp, e.do);
}
const aceFor = (L, d, name, p) => { const a = d.acl[name]; return a ? a.ent.find(e => aceHit(L, d, e, p, a.std)) || null : null; };
function aclLog(L, d, name, e, p, std) {
  const v = e.act === 'permit' ? 'permitted' : 'denied', s = n2ip(p.s), t = n2ip(p.d);
  emit(L, d.name, std ? `%SEC-6-IPACCESSLOGS: list ${name} ${v} ${s} 1 packet` : p.pr === 'icmp' ? `%SEC-6-IPACCESSLOGDP: list ${name} ${v} icmp ${s} -> ${t} (${p.ty}/0), 1 packet` : p.pr === 'tcp' || p.pr === 'udp' ? `%SEC-6-IPACCESSLOGP: list ${name} ${v} ${p.pr} ${s}(${p.sp}) -> ${t}(${p.dp}), 1 packet` : `%SEC-6-IPACCESSLOGRP: list ${name} ${v} ${p.pr} ${s} -> ${t}, 1 packet`);
}
// true (permit), false (deny explicite ou implicite), null (liste absente ou vide : elle ne filtre rien)
function aclEval(L, d, name, p, count) {
  const a = d.acl[name]; if (!a || !a.ent.some(e => e.rem == null)) return null; const e = aceFor(L, d, name, p); if (!e) return false;
  if (count) { e.hits = (e.hits || 0) + 1; if (e.log) aclLog(L, d, name, e, p, a.std); }
  return e.act === 'permit';
}
const agOk = (L, d, name, p, count) => !name || aclEval(L, d, name, p, count) !== false;

// ================================================================ CoPP : quel trafic arrive au processeur ?
function inClass(L, d, cn, p) {
  if (cn === 'class-default') return true; const c = d.cm[cn]; if (!c || !c.m.length) return false;
  const f = m => m.k === 'acl' ? aclEval(L, d, m.v, p) === true : m.k === 'dscp' ? (p.dscp || 0) === m.n : m.k === 'proto' ? p.pr === m.v : m.k === 'any';
  return c.any ? c.m.some(f) : c.m.every(f);
}
const DSCP = { ef: 46, default: 0, cs1: 8, cs2: 16, cs3: 24, cs4: 32, cs5: 40, cs6: 48, cs7: 56, af11: 10, af21: 18, af31: 26, af41: 34 };
const classesOf = pm => pm ? pm.cl.filter(c => c.n !== 'class-default').concat(pm.cl.find(c => c.n === 'class-default') || { n: 'class-default', act: null }) : [];
const classFor = (L, d, p) => { const pm = d.cp && d.pm[d.cp]; return pm ? classesOf(pm).find(c => inClass(L, d, c.n, p)) : null; };
// part perdue dans une classe : 0 = tout passe, 1 = tout est jeté
function lossOf(c, bps, pps) {
  if (!c || !c.act) return 0; if (c.act.k === 'drop') return 1; const a = c.act, off = a.unit === 'pps' ? pps : bps; if (a.ca === 'drop') return 1; if (!off || off <= a.rate || a.ea === 'transmit') return 0; return 1 - a.rate / off;
}
/* paquet reçu par x de la part de son voisin y. BGP est une connexion TCP : si x l'a ouverte, le voisin répond DEPUIS le
   port 179 ; sinon, il écrit VERS le port 179. */
function adjPk(L, g, x, y, init) {
  const s = L.D[y.d].ifs[y.i].ip, me = L.D[x.d].ifs[x.i].ip, eph = 20000 + hash(x.d + y.d) % 40000;
  return g.pr === 'bgp' ? { pr: 'tcp', s, d: me, sp: init === x.d ? 179 : eph, dp: init === x.d ? eph : 179, ack: true, dscp: 48 } : { pr: g.pr, s, d: ip2n(g.pr === 'eigrp' ? '224.0.0.10' : '224.0.0.5'), sp: 0, dp: 0, dscp: 48 };
}
const NBN = { ospf: 'OSPF', eigrp: 'EIGRP', bgp: 'BGP' };
function flowsOf(L) {
  const out = L.traffic.slice();
  L.adj.forEach((g, k) => { for (const [x, y] of [[g.a, g.b], [g.b, g.a]]) { if (L.D[y.d].ifs[y.i].ip == null || L.D[x.d].ifs[x.i].ip == null || !L.c.up[y.d + '|' + y.i]) continue; const p = adjPk(L, g, x, y, L.c.init[k]); out.push({ n: NBN[g.pr] + ' ' + y.d, d: x.d, i: x.i, pr: p.pr, s: n2ip(p.s), dst: n2ip(p.d), sp: p.sp, dp: p.dp, ack: p.ack, dscp: 48, pps: g.pps, sz: g.sz, adj: true }); } });
  return out;
}
function copp(L) {
  const out = {}, FL = flowsOf(L);
  for (const d of devsOf(L)) {
    const pm = d.cp && d.pm[d.cp], fl = [], K = {};
    for (const f of FL) {
      if (f.d !== d.name || !L.c.up[d.name + '|' + f.i]) continue; const p = pktOf(f), i = d.ifs[f.i]; if (!agOk(L, d, i.agIn, p)) { fl.push(Object.assign({ cut: true, cls: null }, f)); continue; }
      const c = pm ? classFor(L, d, p) : null; fl.push(Object.assign({ cut: false, cls: c ? c.n : null }, f)); if (c) { const k = K[c.n] || (K[c.n] = { pps: 0, bps: 0 }); k.pps += f.pps; k.bps += f.pps * f.sz * 8; }
    }
    if (pm) for (const c of classesOf(pm)) { const k = K[c.n] || (K[c.n] = { pps: 0, bps: 0 }); k.loss = lossOf(c, k.bps, k.pps); }
    let load = 0; for (const f of fl) { f.loss = f.cut ? 1 : f.cls && pm ? K[f.cls].loss : 0; load += f.cut ? f.pps * 0.0004 : f.pps * (1 - f.loss) * 0.0045 + f.pps * f.loss * 0.0003; }
    out[d.name] = { fl, K, cpu: Math.min(99, Math.round(4 + hash(d.name) % 3 + load)) };
  }
  return out;
}
const pktOf = f => ({ pr: f.pr, s: ip2n(f.s), d: ip2n(f.dst), sp: f.sp || 0, dp: f.dp || 0, ty: f.ty != null ? f.ty : 8, ack: !!f.ack, dscp: f.dscp || 0 });

// ================================================================ calcul de l'état dérivé
function compute(L) {
  L.c = { up: {}, rt: {}, nb: [], cp: {}, init: L.adj.map(g => g.act) };
  for (const d of devsOf(L)) for (const n of Object.keys(d.ifs)) L.c.up[d.name + '|' + n] = ifUp(L, d.name, n);
  L.c.cp = copp(L);
  const holds = (g, k) => [[g.a, g.b], [g.b, g.a]].every(([x, y]) => {
    const d = L.D[x.d], o = L.D[y.d]; if (!L.c.up[x.d + '|' + x.i] || !L.c.up[y.d + '|' + y.i] || o.ifs[y.i].ip == null || d.ifs[x.i].ip == null) return false;
    const p = adjPk(L, g, x, y, L.c.init[k]); if (!agOk(L, d, d.ifs[x.i].agIn, p)) return false; const c = classFor(L, d, p), q = c && L.c.cp[x.d].K[c.n]; return !q || !(c.act && c.act.ca === 'drop') && q.loss < 0.6;
  });
  L.adj.forEach((g, k) => {
    let ok = holds(g, k);
    // une session BGP perdue est rouverte par l'autre côté : les ports changent de sens, donc parfois de classe
    if (!ok && g.pr === 'bgp') { const was = L.c.init[k]; L.c.init[k] = was === g.a.d ? g.b.d : g.a.d; L.c.cp = copp(L); ok = holds(g, k); if (!ok) { L.c.init[k] = was; L.c.cp = copp(L); } }
    for (const [x, y] of [[g.a, g.b], [g.b, g.a]]) {
      const o = L.D[y.d], oi = o.ifs[y.i] || {}, rid = o.ifs.Lo0 && o.ifs.Lo0.ip != null ? o.ifs.Lo0.ip : oi.ip; L.c.nb.push({ d: x.d, i: x.i, nb: y.d, pr: g.pr, rid, ip: oi.ip, as: g.pr === 'bgp' ? g.as[y === g.b ? 1 : 0] : g.as, my: g.pr === 'bgp' ? g.as[y === g.b ? 0 : 1] : g.as, up: ok });
      const key = g.pr + '|' + x.d + '|' + x.i, was = L.st.nb[key]; if (!L.boot && was != null && was !== ok) { nbLog(L, x, g, rid, oi.ip, ok); L.st.at[key] = L.t; } L.st.nb[key] = ok;
    }
  });
  for (const d of devsOf(L)) L.c.rt[d.name] = routesOf(L, d);
}
function nbLog(L, x, g, rid, ip, up) {
  if (g.pr === 'ospf') emit(L, x.d, `%OSPF-5-ADJCHG: Process 1, Nbr ${n2ip(rid)} on ${longIf(x.i)} from ${up ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: Dead timer expired'}`);
  else if (g.pr === 'eigrp') emit(L, x.d, `%DUAL-5-NBRCHANGE: EIGRP-IPv4 ${g.as}: Neighbor ${n2ip(ip)} (${longIf(x.i)}) is ${up ? 'up: new adjacency' : 'down: holding time expired'}`);
  else { if (!up) emit(L, x.d, `%BGP-3-NOTIFICATION: sent to neighbor ${n2ip(ip)} 4/0 (hold time expired) 0 bytes`); emit(L, x.d, `%BGP-5-ADJCHANGE: neighbor ${n2ip(ip)} ${up ? 'Up' : 'Down BGP Notification sent'}`); }
}
function tick(L, ms) {
  const t0 = L.t; L.t += Math.min(5000, ms || 1000) / 1000; let ch = false;
  for (const d of devsOf(L)) {
    if (d.quiet && L.t >= d.quiet) { d.quiet = 0; d.fails = []; emit(L, d.name, `%SEC_LOGIN-5-QUIET_MODE_OFF: Quiet Mode is OFF, because block period timed out at ${longDate(L, d)}`); ch = true; }
    if (d.reloadAt && L.t >= d.reloadAt) { reload(L, d.name); ch = true; }
  }
  if (Math.floor(L.t / 15) !== Math.floor(t0 / 15)) { compute(L); ch = true; } return ch;
}

// ================================================================ acheminement paquet par paquet
function owners(L, s, ip) {
  return s.ends.filter(e => { const o = L.D[e.d]; if (!o) return false; if (o.kind === 'host') return o.ip === ip; return L.c.up[e.d + '|' + e.i] && o.ifs[e.i].ip === ip; }).map(e => ({ d: e.d, i: e.i }));
}
function walk(L, from, p, count) {
  let at = from, inIf = null; const hops = [], fail = (why, x) => Object.assign({ ok: false, at, why, hops }, x);
  const send = (seg, nh) => { if (!seg) return 'nolink'; const o = owners(L, seg, nh).filter(z => z.d !== at); if (!o.length) return 'noarp'; at = o[0].d; inIf = o[0].i; return null; };
  for (let n = 0; n < 20; n++) {
    const node = L.D[at];
    if (node.kind === 'host') {
      if (at !== from || n) return node.ip === p.d ? { ok: true, at, hops: hops.concat({ n: at, ip: p.d }) } : fail('nohost'); const nh = same(node.ip, p.d, node.mask) ? p.d : node.gw; if (nh == null) return fail('nogw');
      const f = send(segOf(L, at, 'eth0'), nh); if (f) return fail(f); continue;
    }
    const i = inIf && node.ifs[inIf];
    if (i) { if (!agOk(L, node, i.agIn, p, count)) return fail('acl', { acl: i.agIn, dir: 'in', by: i.ip, unr: i.unr }); hops.push({ n: at, ip: i.ip }); }
    if (Object.entries(node.ifs).some(([k, z]) => z.ip === p.d && L.c.up[at + '|' + k])) {
      const c = classFor(L, node, p); if (c && c.act && at !== from) { const k = L.c.cp[at].K[c.n]; if (c.act.k === 'drop' || c.act.ca === 'drop' || k.loss > 0.5) return fail('copp', { cls: c.n }); }
      return { ok: true, at, hops, local: true, inIf };
    }
    const r = lookup(L, node, p.d); if (!r) return fail('noroute', { by: i ? i.ip : null, unr: true }); const o = node.ifs[r.ifn];
    // une liste en sortie ne filtre pas les paquets créés par le routeur lui-même
    if (i && !agOk(L, node, o.agOut, p, count)) return fail('acl', { acl: o.agOut, dir: 'out', by: i.ip, unr: i.unr });
    const f = send(segOf(L, at, r.ifn), r.nh != null ? r.nh : p.d); if (f) return fail(f, { by: i ? i.ip : null, unr: true });
  }
  return fail('ttl');
}
const srcIp = (L, dn, dst, ifn) => { const d = L.D[dn]; if (d.kind === 'host') return d.ip; if (ifn) return d.ifs[ifn] && L.c.up[dn + '|' + ifn] ? d.ifs[ifn].ip : null; const r = lookup(L, d, dst); return r ? d.ifs[r.ifn].ip : null; };
/* aller puis retour. o = { pr, dp, src, count } ; le service doit exister à l'arrivée. */
function flow(L, from, dst, o = {}) {
  dst = typeof dst === 'string' ? ip2n(dst) : dst; const pr = o.pr || 'icmp', cnt = o.count !== false, src = o.src != null ? o.src : srcIp(L, from, dst); if (src == null) return { ok: false, why: 'noroute', hops: [], way: 'aller' };
  const sp = o.sp || 49152 + hash(from + dst + (o.dp || '')) % 9000, p = { pr, s: src, d: dst, sp: pr === 'icmp' ? 0 : sp, dp: pr === 'icmp' ? 0 : o.dp, ty: 8, ack: false }, a = walk(L, from, p, cnt);
  if (!a.ok) return Object.assign(a, { way: 'aller' }); const T = L.D[a.at];
  if (pr !== 'icmp') { const s = service(L, a.at, pr, o.dp, src, cnt); if (s !== true) return Object.assign(a, { ok: false, why: s, way: 'aller' }); }
  const b = walk(L, a.at, { pr, s: dst, d: src, sp: p.dp, dp: p.sp, ty: 0, ack: pr === 'tcp' }, cnt);
  if (!b.ok) return { ok: false, way: 'retour', why: b.why, acl: b.acl, hops: a.hops, at: a.at, unr: false }; if (b.at !== from) return { ok: false, way: 'retour', why: 'mismatch', hops: a.hops, at: a.at };
  return { ok: true, hops: a.hops, at: a.at, local: !!a.local, T };
}
// le port est-il ouvert ? true, 'closed' (refus immédiat), 'quiet' (login block-for)
function service(L, at, pr, dp, src, count) {
  const d = L.D[at]; if (d.kind === 'host') return d.svc.includes(pr + '/' + dp) && (!d.down || dp === 22) ? true : 'closed';
  if (pr === 'udp') return dp === 161 ? (d.snmp.length ? true : 'closed') : dp === 123 ? true : 'closed'; if (dp === 80) return d.http ? true : 'closed'; if (dp === 443) return d.https ? true : 'closed'; if (dp !== 22 && dp !== 23) return 'closed';
  if (dp === 22 && !d.rsa) return 'closed'; const v = freeVty(d); if (v < 0) return 'closed'; const l = d.vty[v]; if (!tinOk(l, dp === 22 ? 'ssh' : 'telnet')) return 'closed';
  if (l.acl && aclEval(L, d, l.acl, { pr: 'tcp', s: src, d: 0, sp: 40000, dp }, count) === false) return 'closed'; if (isQuiet(L, d) && !(d.qacl && aclEval(L, d, d.qacl, { pr: 'tcp', s: src, d: 0, dp }) === true)) return 'closed';
  return true;
}
const tinOk = (l, k) => l.tin === 'all' || (l.tin || '').split(' ').includes(k);
const freeVty = d => d.vty.findIndex((_, i) => !d.busy.some(b => b.v === i));
const isQuiet = (L, d) => d.quiet > L.t;

// ================================================================ serveurs TACACS+ et RADIUS
/* réponse : { r: 'PASS' | 'FAIL' | 'ERROR', priv, why } */
const srcFor = (L, d, t) => t === 'tac' ? d.tacSrc : d.radSrc;
const radDate = (L, d) => { const t = new Date(localMs(L, d)); return `${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${hour(t)} ${t.getUTCFullYear()}`; };
function askServer(L, d, t, name, q) {
  const s = d[t][name], tac = t === 'tac', st = d.stat[t + name] || (d.stat[t + name] = { ok: 0, ko: 0, to: 0 }); const dbg = x => { if (d.dbg[t]) emit(L, d.name, x, true); };
  if (!s || s.ip == null) return { r: 'ERROR', why: 'undef' }; const src = srcFor(L, d, t), sip = srcIp(L, d.name, s.ip, src), P = tac ? 'TPLUS' : 'RADIUS';
  dbg(tac ? `TPLUS: Using server ${n2ip(s.ip)}` : `RADIUS(00000024): Send Access-Request to ${n2ip(s.ip)}:${s.auth || 1812} id 1645/${1 + L.ev.length % 200}, len 78`);
  const id = `1645/${1 + L.ev.length % 200}`, at = `${n2ip(s.ip)}:${s.auth || 1812}`;
  /* silence : TACACS+ attend « timeout » (5 s) une fois ; RADIUS envoie 1 + « retransmit » (3) demandes. L'horloge avance. */
  const err = why => {
    if (tac && why !== 'path' && why !== 'src') st.cf = (st.cf || 0) + 1; else st.to++; const n = tac ? 1 : 1 + (s.rtx == null ? 3 : s.rtx), one = s.tmo || 5;
    if (tac && why === 'closed') { dbg(`TAC+: TCP/IP open to ${n2ip(s.ip)}/${s.port || 49} failed -- Connection refused by remote host`); return { r: 'ERROR', why }; }
    if (tac && why === 'key') { dbg('TPLUS: received bad AUTHEN packet: length = 6, expected 43974'); dbg('TPLUS: Invalid AUTHEN packet (check keys).'); return { r: 'ERROR', why }; }
    if (tac && why === 'client') { dbg(`TPLUS(00000054)/0/READ/7F2C: socket closed by ${n2ip(s.ip)}`); return { r: 'ERROR', why }; }
    for (let k = 0; k < n; k++) { L.t += one; if (tac) dbg('TPLUS(00000054)/0/NB_WAIT/7F2C: timed out'); else if (k < n - 1) { dbg('RADIUS(00000024): Request timed out!'); dbg(`RADIUS: Retransmit to (${at},${s.acct || 1813}) for id ${id}`); } }
    if (!tac) { dbg(`RADIUS: No response from (${at},${s.acct || 1813}) for id ${id}`); if (!d.dead[name]) { d.dead[name] = true; emit(L, d.name, `%RADIUS-4-RADIUS_DEAD: RADIUS server ${at},${s.acct || 1813} is not responding.`); } }
    return { r: 'ERROR', why };
  };
  if (sip == null) return err('src'); const f = flow(L, d.name, s.ip, { pr: tac ? 'tcp' : 'udp', dp: tac ? s.port || 49 : s.auth || 1812, src: sip });
  // RADIUS (UDP) : la demande est arrivée, la réponse s'est perdue au retour. En TCP, la connexion ne se serait même pas établie
  if (!f.ok && !tac && f.way === 'retour') { const H = L.D[f.at], u = H.rad && H.rad.clients[n2ip(sip)] === s.key && H.rad.users[q.user]; if (u && q.k === 'auth') H.auth.push(`${radDate(L, d)} : Auth: (${H.auth.length}) Login ${u.pw === q.pw ? 'OK' : 'incorrect'}: [${q.user}] (from client ${n2ip(sip)} port 2)`); }
  if (!f.ok) return err(f.why === 'closed' ? 'closed' : 'path');
  const H = L.D[f.at], A = H[t]; if (!A) return err('path'); const me = n2ip(sip), key = A.clients[me], note = x => { H.auth.push(tac ? `${longDate(L, d)}  ${me}  ${x}` : `${radDate(L, d)} : ${x}`); if (H.auth.length > 40) H.auth.shift(); };
  if (key == null) { note(tac ? `connection refused: unknown client ${me}` : `Error: Ignoring request to auth address * port 1812 bound to server default from unknown client ${me} port 1645 proto udp`); return err('client'); }
  if (key !== s.key) {
    if (tac) note(`invalid packet body from ${me}: check shared secret`);
    else { note(`Auth: (${H.auth.length}) Login incorrect (pap: Cleartext password does not match "known good" password): [${q.user || 'quentin'}] (from client ${me} port 2)`); dbg(`RADIUS: Received from id ${id} ${at}, Access-Reject, len 20`); dbg('RADIUS: response-authenticator decrypt fail, pak len 20'); dbg(`RADIUS: Response (${id.split('/')[1]}) failed decrypt`); }
    return err('key');
  }
  const u = A.users[q.user], res = (r, x) => { st[r === 'PASS' ? 'ok' : 'ko']++; if (!tac && d.dead[name]) { delete d.dead[name]; emit(L, d.name, `%RADIUS-4-RADIUS_ALIVE: RADIUS server ${at},${s.acct || 1813} is being marked alive.`); } return Object.assign({ r }, x); };
  if (q.k === 'auth') { const ok = !!u && u.pw === q.pw; note(tac ? `login ${ok ? 'accepted' : 'failed'} for ${q.user}` : ok ? `Auth: (${H.auth.length}) Login OK: [${q.user}] (from client ${me} port 2)` : `Auth: (${H.auth.length}) Login incorrect (${u ? 'pap: Cleartext password does not match "known good" password' : 'No Auth-Type found: rejecting the user via Post-Auth-Type = Reject'}): [${q.user}] (from client ${me} port 2)`); if (tac) { dbg('TPLUS: Received authen response status GET_PASSWORD (8)'); dbg(`TPLUS: Received authen response status ${ok ? 'PASS (2)' : 'FAIL (3)'}`); } else dbg(`RADIUS: Received from id 1645/${1 + L.ev.length % 200} ${n2ip(s.ip)}:${s.auth || 1812}, ${ok ? 'Access-Accept' : 'Access-Reject'}, len ${ok ? 64 : 20}`); return res(ok ? 'PASS' : 'FAIL', { priv: ok ? u.priv : null }); }
  if (q.k === 'exec') { if (!u) return res('FAIL'); dbg(tac ? `TPLUS: received authorization response for 84: PASS` : `RADIUS:  Cisco AVpair       [1]   ${18 + String(u.priv || 1).length}  "shell:priv-lvl=${u.priv || 1}"`); return res('PASS', { priv: u.priv || 1 }); }
  if (q.k === 'cmd') { if (!tac) return { r: 'ERROR', why: 'proto' }; const ok = !!u && cmdAllowed(u, q.cmd); note(`cmd "${q.cmd}" ${ok ? 'permitted' : 'denied'} for ${q.user}`); dbg(`TPLUS: received authorization response for 84: ${ok ? 'PASS' : 'FAIL'}`); return res(ok ? 'PASS' : 'FAIL'); }
  if (q.k === 'acct') { H.acct.push(`${longDate(L, d)}  ${d.host}  ${q.user}  ${q.tty}  ${q.from || 'async'}  ${q.txt}`); if (H.acct.length > 60) H.acct.shift(); return res('PASS'); }
  return { r: 'ERROR' };
}
const cmdAllowed = (u, cmd) => u.permit ? u.permit.some(x => new RegExp('^' + x).test(cmd)) : true;
// groupe : le serveur suivant n'est interrogé que si le précédent ne répond pas
function askGroup(L, d, g, q) {
  let t, l; if (g === 'tacacs+') { t = 'tac'; l = Object.keys(d.tac); } else if (g === 'radius') { t = 'rad'; l = Object.keys(d.rad); } else { const G1 = d.grp[g]; if (!G1) return { r: 'ERROR', why: 'nogroup' }; t = G1.t; l = G1.s; }
  let r = { r: 'ERROR', why: 'empty' }; for (const n of l) { r = askServer(L, d, t, n, q); if (r.r !== 'ERROR') return Object.assign(r, { srv: n, t }); } return r;
}

// ================================================================ connexion : authentification puis autorisation du shell
const pwOk = (sec, pw) => !!sec && sec.pw === pw;
// base locale : un nom absent rend ERROR (méthode suivante), un mauvais secret rend FAIL (arrêt)
function localAuth(d, user, pw, L) {
  const u = d.users[user]; if (!u) return 'ERROR'; if (u.lock) return 'FAIL'; if (u.sec ? pwOk(u.sec, pw) : pw === '') { delete u.bad; return 'PASS'; }
  if (d.aaa.nm && d.aaa.maxf && u.priv < 15) { u.bad = (u.bad || 0) + 1; if (u.bad >= d.aaa.maxf) { u.lock = longDate(L, d); emit(L, d.name, `%AAA-5-USER_LOCKED: User ${user} locked out on authentication failure`); } }
  return 'FAIL';
}
// méthodes de connexion en vigueur sur une ligne : [{ m, g }], et le nom de la liste
function loginMethods(d, l, kind) {
  if (!d.aaa.nm) return { n: null, ms: l.login === 'none' ? [{ m: 'none' }] : l.login === 'local' ? [{ m: 'local' }] : [{ m: 'line' }] };
  const n = l.ll || 'default', x = d.aaa.login[n]; if (x) return { n, ms: x }; if (l.ll) return { n, ms: [] }; return { n, ms: kind === 'con' ? [{ m: 'none' }] : [{ m: 'local' }] };
}
// la première méthode demande-t-elle un nom d'utilisateur ?
const asksUser = (d, l, kind) => { const x = loginMethods(d, l, kind); return d.aaa.nm ? !(x.ms[0] && (x.ms[0].m === 'none' || x.ms[0].m === 'line' || x.ms[0].m === 'enable') && x.ms.length === 1) : x.ms[0].m === 'local'; };
function authenticate(L, d, l, kind, user, pw) {
  const { n, ms } = loginMethods(d, l, kind), dbg = x => { if (d.dbg.authen) emit(L, d.name, x, true); }; dbg(`AAA/BIND(00000054): Bind i/f  `); if (d.aaa.nm) dbg(`AAA/AUTHEN/LOGIN (00000054): Pick method list '${n}' `);
  const tried = [];
  for (const m of ms) {
    let r; if (m.m === 'group') r = askGroup(L, d, m.g, { k: 'auth', user, pw }); else if (m.m === 'local' || m.m === 'local-case') r = { r: localAuth(d, user, pw, L) }; else if (m.m === 'enable') r = { r: d.en.s || d.en.p ? (pwOk(d.en.s || d.en.p, pw) ? 'PASS' : 'FAIL') : 'ERROR' }; else if (m.m === 'line') r = { r: l.pw ? (pwOk(l.pw, pw) ? 'PASS' : 'FAIL') : d.aaa.nm ? 'ERROR' : 'NOPW' }; else r = { r: 'PASS' };
    tried.push({ m, r: r.r, why: r.why }); if (r.r === 'PASS' || r.r === 'FAIL' || r.r === 'NOPW') return { r: r.r, by: m, tried, srvPriv: r.priv, n, srv: r.srv };
  }
  return { r: 'FAIL', by: null, tried, n, exhausted: true };
}
// RADIUS : l'Access-Accept portait déjà les droits, on ne redemande rien ; TACACS+ : une question de plus
const inRad = (d, g, srv) => srv && d.rad[srv] && (g === 'radius' || (d.grp[g] && d.grp[g].t === 'rad' && d.grp[g].s.includes(srv)));
function execAuthor(L, d, l, kind, user, by, au) {
  const base = l.priv || 1; if (!d.aaa.nm) return { ok: true, priv: by && by.m === 'local' && d.users[user] ? Math.max(d.users[user].priv, base) : base };
  if (kind === 'con' && !d.aaa.console) return { ok: true, priv: base, skip: true }; const n = l.ex || 'default', ms = d.aaa.exec[n]; if (!ms) return { ok: true, priv: base, none: true };
  for (const m of ms) {
    let r; if (m.m === 'group' && au && inRad(d, m.g, au.srv)) r = { r: 'PASS', priv: au.srvPriv || 1 }; else if (m.m === 'group') r = askGroup(L, d, m.g, { k: 'exec', user }); else if (m.m === 'local') r = d.users[user] ? { r: 'PASS', priv: d.users[user].priv } : { r: 'FAIL' }; else r = { r: 'PASS', priv: base };
    if (d.dbg.author && r.r !== 'ERROR') emit(L, d.name, `AAA/AUTHOR/EXEC(00000054): Authorization ${r.r === 'PASS' ? 'successful' : 'FAILED'}`, true);
    if (r.r === 'PASS') return { ok: true, priv: r.priv || base, by: m }; if (r.r === 'FAIL') return { ok: false, by: m };
  }
  return { ok: false, by: null };
}
/* tentative complète. o = { d, kind: 'con' | 'ssh' | 'telnet', v, user, pw, from, src } */
function login(L, o) {
  const t0 = L.t, d = L.D[o.d], con = o.kind === 'con', l = con ? d.con : d.vty[o.v], a = authenticate(L, d, l, con ? 'con' : 'vty', o.user, o.pw), src = o.src == null ? null : n2ip(o.src), port = con ? 0 : o.kind === 'ssh' ? 22 : 23; let res;
  if (a.r === 'PASS') { const x = execAuthor(L, d, l, con ? 'con' : 'vty', o.user, a.by, a); res = { ok: x.ok, priv: x.priv, by: a.by, tried: a.tried, exec: x, denied: !x.ok }; } else res = { ok: false, by: a.by, tried: a.tried, nopw: a.r === 'NOPW' };
  const good = a.r === 'PASS', tag = `[user: ${o.user || ''}] [Source: ${src || 'LOCAL'}] [localport: ${port}]`;
  if (good) { if (d.logS) emit(L, d.name, `%SEC_LOGIN-5-LOGIN_SUCCESS: Login Success ${tag} at ${longDate(L, d)}`); if (res.ok) acct(L, d, l, 'exec', { user: o.user, tty: con ? 'tty0' : 'tty' + (o.v + 2), from: src, txt: 'start  service=shell' }); }
  else { d.nfail.push({ user: o.user || '', src, port, at: longDate(L, d) }); if (d.nfail.length > 20) d.nfail.shift(); if (d.logF) emit(L, d.name, `%SEC_LOGIN-4-LOGIN_FAILED: Login failed ${tag} [Reason: Login Authentication Failed] at ${longDate(L, d)}`); if (d.blk && !con) { d.fails = d.fails.filter(t => L.t - t < d.blk.w).concat(L.t); if (d.fails.length >= d.blk.n) { d.quiet = L.t + d.blk.b; d.fails = []; emit(L, d.name, `%SEC_LOGIN-1-QUIET_MODE_ON: Still timeleft for watching failures is ${Math.max(1, d.blk.w - 9)} secs, ${tag} [Reason: Login Authentication Failed] [ACL: ${d.qacl || 'sl_def_acl'}] at ${longDate(L, d)}`); } } }
  res.wait = Math.round(L.t - t0); res.srv = a.srv || null; ev(L, 'login', { wait: res.wait, srv: res.srv, d: o.d, kind: o.kind, user: o.user || '', from: o.from || null, src, ok: res.ok, priv: res.priv || 0, by: a.by ? a.by.m : null, v: o.v == null ? -1 : o.v }); return res;
}
// comptabilité : une trace par session et par commande, si une liste le demande
function acct(L, d, l, what, q) { if (!d.aaa.nm) return; const x = d.aaa.acct[what]; if (!x) return; const g = x.ms.find(m => m.m === 'group'); if (g) askGroup(L, d, g.g, Object.assign({ k: 'acct' }, q)); }
/* autorisation d'une commande : true, ou false avec le message « Command authorization failed. » */
function cmdAuthor(L, d, S, cmd, level, isCfg) {
  if (!d.aaa.nm || L.boot) return true; const con = S.line === 'con', l = con ? d.con : d.vty[S.v]; if (con && !d.aaa.console) return true; if (isCfg && !d.aaa.cfgc) return true;
  const n = l.cx[level] || 'default', T = d.aaa.cmds[level], ms = T && T[n]; if (!ms) return true;
  for (const m of ms) { let r; if (m.m === 'group') r = askGroup(L, d, m.g, { k: 'cmd', user: S.user, cmd }); else if (m.m === 'local') r = { r: d.users[S.user] && d.users[S.user].priv >= level ? 'PASS' : 'FAIL' }; else r = { r: 'PASS' }; if (r.r === 'PASS') return true; if (r.r === 'FAIL') return false; }
  return false;
}
function enableAuth(L, d, S, lvl, pw) {
  const e = d.en.s || d.en.p; if (d.aaa.nm && d.aaa.enable) { for (const m of d.aaa.enable) { let r; if (m.m === 'group') { const x = askGroup(L, d, m.g, { k: 'auth', user: S.user || '$enab15$', pw }); r = x.r; } else if (m.m === 'enable') r = e ? (pwOk(e, pw) ? 'PASS' : 'FAIL') : 'ERROR'; else if (m.m === 'line') r = d.con.pw ? (pwOk(d.con.pw, pw) ? 'PASS' : 'FAIL') : 'ERROR'; else r = 'PASS'; if (r !== 'ERROR') return r; } return 'ERROR'; }
  return e ? (pwOk(e, pw) ? 'PASS' : 'FAIL') : S.line === 'con' ? 'PASS' : 'NOPW';
}

// ================================================================ lecture seule pour les objectifs, exports
const api = {
  D: (L, n) => L.D[n], ip2n, n2ip,
  // essais sans effet de bord sur les compteurs, les journaux ni les verrouillages
  try: (L, f) => { const k = [L.D, L.c, L.quiet, L.R, L.ev, L.st, L.traffic, L.lt, L.sn, L.t]; L.D = clone(L.D); L.st = clone(L.st); L.traffic = clone(L.traffic); L.quiet = true; L.R = {}; L.ev = L.ev.slice(); try { compute(L); return f(L); } finally { [L.D, L.c, L.quiet, L.R, L.ev, L.st, L.traffic, L.lt, L.sn, L.t] = k; } },
  // « et si… » : modifie une copie, recalcule, puis évalue
  what: (L, m, f) => api.try(L, M => { m(M); compute(M); return f(M); }),
  flow: (L, from, ip, pr, dp, src) => api.try(L, M => flow(M, from, ip, { pr: pr || 'icmp', dp, src: src ? ip2n(src) : null })),
  // connexion distante essayée de bout en bout, sur chacune des lignes VTY demandées
  ssh: (L, from, dev, user, pw, o = {}) => api.try(L, M => {
    const d = M.D[dev], dst = o.ip ? ip2n(o.ip) : mgmt(d), kind = o.kind || 'ssh'; if (o.v != null) d.busy = Array.from({ length: o.v }, (_, v) => ({ v })); else if (o.free) d.busy = [];
    const r = flow(M, from, dst, { pr: 'tcp', dp: kind === 'ssh' ? 22 : 23 }); if (!r.ok || r.at !== dev) return { ok: false, net: r.why || 'autre' }; const v = freeVty(d), x = login(M, { d: dev, kind, v, user, pw, from, src: M.D[from].ip });
    x.cmd = (c, lvl = 15, cfg) => api.try(L, N => { if (o.v != null) N.D[dev].busy = []; if (o.mut) { o.mut(N); compute(N); } return cmdAuthor(N, N.D[dev], { user, line: 'vty', v }, c, lvl, cfg); }); return x;
  }),
  con: (L, dev, user, pw) => api.try(L, M => login(M, { d: dev, kind: 'con', user, pw })),
  nb: (L, dev, pr) => L.c.nb.filter(n => n.d === dev && n.up && (!pr || n.pr === pr)).length,
  // un serveur interrogé seul : 'PASS', 'FAIL' ou 'ERROR'
  srv: (L, dev, t, n, user, pw) => api.try(L, M => askServer(M, M.D[dev], t, n, { k: 'auth', user, pw }).r),
  cp: (L, dev) => L.c.cp[dev], fl: (L, dev, n) => L.c.cp[dev].fl.find(f => f.n === n), loss: (L, dev, n) => { const f = L.c.cp[dev].fl.find(z => z.n === n); return f ? f.loss : 1; }, cpu: (L, dev) => L.c.cp[dev].cpu,
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
  acl: (L, dev, name, p) => aclEval(L, L.D[dev], name, Object.assign({ pr: 'tcp', sp: 50000, dp: 0, ty: 8 }, p, { s: ip2n(p.s), d: ip2n(p.d || '0.0.0.0') })),
  vtys: (L, dev, f) => L.D[dev].vty.every(f), saved: (L, ...n) => n.every(x => L.D[x].saved),
};
const mgmt = d => { const i = d.ifs.Lo0 && d.ifs.Lo0.ip != null ? d.ifs.Lo0 : d.ifs.Vl99 || Object.values(d.ifs).find(x => x.ip != null); return i.ip; };
Object.assign(X, { HW, HOSTS, createLab, snapshot, restore, tick, compute, api, emit, ev, flow, walk, lookup, segOf, owners, aclEval, aceFor, agOk, ifState, ifUp, mkIf, mkLine, devsOf, isDev, mgmt, keepStart, reload,
  login, authenticate, execAuthor, cmdAuthor, enableAuth, loginMethods, asksUser, acct, askGroup, askServer, freeVty, isQuiet, tinOk, service, srcIp, classFor, classesOf, adjPk, lossOf, pktOf, inClass, DSCP,
  mkSecret, fromHash, hashPw, enc7, dec7, PORTN, PRN, ICMPT, portTxt, TCPN, UDPN, wcOk, fmtClock, longDate, localMs, DAY,
  ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, cidr, normIf, longIf, ifSort, hms, pad, lpad, two, clone, hash });
})(typeof window !== 'undefined' ? window : globalThis);

// ======================================================================================================================
// Sorties « show » et configuration en texte : cette partie ne fait que lire l'état.
// ======================================================================================================================
(function (G) {
'use strict';
const X = G.ECT, { n2ip, lenOf, netOf, maskOf, longIf, ifSort, ifState, pad, lpad, two, hash, hms, enc7, portTxt } = X;
const show = X.show = {};

// ================================================================ interfaces, routes, voisins
show.ipBrief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(d.ifs).sort(ifSort).map(n => { const i = d.ifs[n], s = ifState(L, d.name, n); return `${pad(longIf(n), 23)}${pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16)}YES ${pad(i.ip != null ? 'NVRAM' : 'unset', 7)}${pad(s[0], 22)}${s[1]}`; })).join('\n');
show.ipInt = (L, d, n) => {
  const i = d.ifs[n], s = ifState(L, d.name, n), h = `${longIf(n)} is ${s[0]}, line protocol is ${s[1]}`; if (i.ip == null) return h + '\n  Internet protocol processing disabled';
  return [h, `  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`, '  Broadcast address is 255.255.255.255', '  Address determined by non-volatile memory', '  MTU is 1500 bytes', '  Helper address is not set', '  Directed broadcast forwarding is disabled', `  Outgoing Common access list is not set `, `  Outgoing access list is ${i.agOut || 'not set'}`, `  Inbound Common access list is not set `, `  Inbound  access list is ${i.agIn || 'not set'}`, '  Proxy ARP is enabled', '  Local Proxy ARP is disabled', '  Security level is default', '  Split horizon is enabled', '  ICMP redirects are always sent', `  ICMP unreachables are ${i.unr ? 'always' : 'never'} sent`, '  ICMP mask replies are never sent'].join('\n');
};
const MET = { O: 2, D: 3072, B: 0 };
show.route = (L, d) => {
  const R = L.c.rt[d.name], df = R.find(r => r.m === 0), o = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       * - candidate default, U - per-user static route', '', df ? `Gateway of last resort is ${n2ip(df.nh)} to network 0.0.0.0` : 'Gateway of last resort is not set', ''];
  if (df) o.push(`${df.code}*    0.0.0.0/0 [${df.ad}/${MET[df.code] || 0}] via ${n2ip(df.nh)}`);
  const by = {}; for (const r of R) { if (r.m === 0) continue; const a = r.p >>> 24, c = Math.min(lenOf(r.m), a < 128 ? 8 : a < 192 ? 16 : 24), k = netOf(r.p, maskOf(c)) + '/' + c; (by[k] ||= []).push(r); }
  for (const k of Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b))) {
    const l = by[k].sort((a, b) => a.p - b.p || lenOf(a.m) - lenOf(b.m)), ms = new Set(l.map(r => r.m)).size, [p, c] = k.split('/'); o.push(`      ${n2ip(+p)}/${c} is ${ms > 1 ? 'variably ' : ''}subnetted, ${l.length} subnet${l.length > 1 ? 's' : ''}${ms > 1 ? `, ${ms} masks` : ''}`);
    for (const r of l) o.push(`${pad(r.code, 9)}${n2ip(r.p)}/${lenOf(r.m)} ${r.nh != null ? `[${r.ad}/${MET[r.code] || 0}] via ${n2ip(r.nh)}${MET[r.code] != null ? `, ${hms(L.t + 5400)}, ${longIf(r.ifn)}` : ''}` : `is directly connected, ${longIf(r.ifn)}`}`);
  }
  return o.join('\n');
};
// ancienneté d'un voisin, ou de sa perte
const ageOf = (L, n) => { const at = L.st.at[n.pr + '|' + n.d + '|' + n.i], g = L.adj.find(z => z.pr === n.pr && [z.a.d, z.b.d].includes(n.d) && [z.a.d, z.b.d].includes(n.nb)), s = at != null ? L.t - at : (n.up ? 201600 : (g && g.since) || 1500) + L.t - 600; return s >= 86400 ? `${Math.floor(s / 86400)}d${two(Math.floor(s % 86400 / 3600))}h` : hms(s); };
const nbs = (L, d, pr) => L.c.nb.filter(n => n.d === d.name && n.pr === pr && (pr === 'bgp' || n.up));
show.eigrpNb = (L, d) => { const l = nbs(L, d, 'eigrp'), z = L.adj.find(g => g.pr === 'eigrp' && [g.a.d, g.b.d].includes(d.name)); if (!z) return ''; return [`EIGRP-IPv4 Neighbors for AS(${z.as})`, ...(l.length ? ['H   Address                 Interface              Hold Uptime   SRTT   RTO  Q  Seq', '                                                   (sec)         (ms)       Cnt Num'] : [])].concat(l.map((n, k) => `${pad(k, 4)}${pad(n2ip(n.ip), 24)}${pad(n.i, 24)}${pad(11 + hash(n.nb) % 4, 4)}${pad(ageOf(L, n), 8)}${lpad(4 + hash(n.nb) % 9, 5)}${lpad(100, 6)}${lpad(0, 3)}${lpad(20 + hash(n.nb) % 60, 4)}`)).join('\n'); };
show.bgpSum = (L, d) => { const l = nbs(L, d, 'bgp'); if (!l.length) return '% BGP not active'; const rid = d.ifs.Lo0 && d.ifs.Lo0.ip != null ? d.ifs.Lo0.ip : l[0].ip; return [`BGP router identifier ${n2ip(rid)}, local AS number ${l[0].my}`, 'BGP table version is 214, main routing table version 214', '', 'Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd'].concat(l.map(n => `${pad(n2ip(n.ip), 16)}4${lpad(n.as, 13)}${lpad(n.up ? 1840 : 1212, 8)}${lpad(n.up ? 1822 : 1230, 8)}${lpad(n.up ? 214 : 1, 9)}${lpad(0, 5)}${lpad(0, 5)} ${pad(ageOf(L, n), 8)} ${n.up ? lpad((L.proutes[d.name] || []).filter(r => r[3] === 'B' && r[2] === n.i).length, 8) : 'Active'}`)).join('\n'); };
show.ospfNb = (L, d) => { const l = nbs(L, d, 'ospf'); return l.length ? ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'].concat(l.map(n => `${pad(n2ip(n.rid), 16)}${lpad(0, 3)}   FULL/  -        00:00:${two(31 + hash(n.nb) % 8)}    ${pad(n2ip(n.ip), 16)}${longIf(n.i)}`)).join('\n') : ''; };

// ================================================================ listes d'accès
const adTxt = a => a === 'any' ? 'any' : a[1] === 0 ? 'host ' + n2ip(a[0]) : `${n2ip(a[0])} ${n2ip(a[1])}`;
const opTxt = (pr, o) => !o ? '' : o[0] === 'range' ? ` range ${portTxt(pr, o[1])} ${portTxt(pr, o[2])}` : ` ${o[0]} ${portTxt(pr, o[1])}`;
const aceTxt = X.aceTxt = (e, std, sh) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act}${sh && e.act === 'deny' ? '  ' : ' '}${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : sh ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : adTxt(e.s)}${e.log ? ' log' : ''}`
  : `${e.act} ${e.pr} ${adTxt(e.s)}${opTxt(e.pr, e.so)} ${adTxt(e.d)}${opTxt(e.pr, e.do)}${e.icmp ? ' ' + e.icmp : ''}${e.est ? ' established' : ''}${e.log ? ' log' : ''}`;
// le trafic de fond du réseau compte aussi : listes d'interface et listes citées par le CoPP
function bgHits(L, d, name, flush) {
  const h = {}, T = L.c.cp[d.name]; if (!T) return h; const pm = d.cp && d.pm[d.cp], cl = pm ? X.classesOf(pm).map(c => c.n) : [], dt = Math.max(flush ? 0 : 2, L.t - (d.cpAt || 0));
  // une liste de classe n'est consultée que si aucune classe précédente n'a gardé le paquet
  const at = cl.map((n, k) => d.cm[n] && d.cm[n].m.some(m => m.k === 'acl' && m.v === name) ? k : -1).filter(k => k >= 0);
  for (const f of T.fl) { const i = d.ifs[f.i], used = !f.cut && at.some(k => k <= cl.indexOf(f.cls)); if (i.agIn === name || used) { const e = X.aceFor(L, d, name, X.pktOf(f)); if (e) h[e.seq] = (h[e.seq] || 0) + Math.round(f.pps * dt); } } return h;
}
/* range dans les compteurs le trafic passé depuis le dernier relevé, au débit d'avant le changement */
X.settle = L => {
  for (const d of X.devsOf(L)) {
    for (const [n, a] of Object.entries(d.acl)) { const h = bgHits(L, d, n, true); a.ent.forEach(e => { if (h[e.seq]) e.hits = (e.hits || 0) + h[e.seq]; }); }
    const pm = d.cp && d.pm[d.cp], T = L.c.cp[d.name], dt = Math.max(0, L.t - (d.cpAt || 0)), A = d.cpc || (d.cpc = {});
    if (pm) for (const c of X.classesOf(pm)) { const k = T.K[c.n] || { pps: 0, bps: 0 }, l = X.lossOf(c, k.bps, k.pps), z = A[c.n] || (A[c.n] = { p: 0, b: 0, xp: 0, xb: 0 }); z.p += k.pps * dt; z.b += k.bps / 8 * dt; z.xp += k.pps * dt * l; z.xb += k.bps / 8 * dt * l; }
    d.cpAt = L.t;
  }
};
show.acl = (L, d, only) => Object.entries(d.acl).filter(([n]) => !only || n === only).map(([n, a]) => { const b = bgHits(L, d, n); return [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => { const h = (e.hits || 0) + (b[e.seq] || 0); return `    ${e.seq} ${aceTxt(e, a.std, true)}${h ? ` (${h} match${h > 1 ? 'es' : ''})` : ''}`; })).join('\n'); }).join('\n');

// ================================================================ lignes, sessions, connexion
const sess = (L, d, S) => { const o = d.busy.map(b => { const me = S.line === 'vty' && S.v === b.v; return { tty: b.v + 2, line: 'vty ' + b.v, user: b.u, from: b.from, idle: me ? '00:00:00' : b.idle || '00:00:12', me }; }); o.unshift({ tty: 0, line: 'con 0', user: S.line === 'con' ? S.user : '', from: '', idle: '00:00:00', me: S.line === 'con' }); return o; };
show.users = (L, d, a, S) => ['    Line       User       Host(s)              Idle       Location'].concat(sess(L, d, S).filter(x => x.me || x.line !== 'con 0').map(x => `${x.me ? '*' : ' '}${lpad(x.tty, 3)} ${pad(x.line, 11)}${pad(x.user, 11)}${pad('idle', 21)}${pad(x.idle, 9)}  ${x.from}`), '', '  Interface    User               Mode         Idle     Peer Address').join('\n');
show.line = (L, d, a, S) => { const u = sess(L, d, S), row = (n, t, l, ac) => { const x = u.find(z => z.tty === n && (n || z.me)); return `${x ? '*' : ' '}${lpad(n, 6)} ${t}                 -    ${lpad(l.acl ? l.acl.slice(0, 6) : '-', 6)}    -${lpad(x ? 3 : 0, 7)}       0     0/0       -`; }; return ['   Tty Typ     Tx/Rx    A Modem  Roty AccO AccI   Uses   Noise  Overruns   Int'].concat(row(0, 'CTY         ', d.con), ...d.vty.map((l, i) => row(i + 2, 'VTY         ', l))).join('\n'); };
show.lineOne = (L, d, S, v) => { const l = d.vty[v]; return [`   Tty Typ     Tx/Rx    A Modem  Roty AccO AccI   Uses   Noise  Overruns   Int`, `${lpad(v + 2, 7)} VTY                          -    -      -    ${lpad(l.acl ? l.acl : '-', 5)}      0       0     0/0       -`, '', `Line ${v + 2}, Location: "", Type: ""`, 'Length: 24 lines, Width: 80 columns', `Timeouts:      Idle EXEC    Idle Session   Modem Answer  Session   Dispatch`, `               ${l.tmo[0] || l.tmo[1] ? hms(l.tmo[0] * 60 + l.tmo[1]) : 'never   '}        never                        none     not set`, `Allowed input transports are ${l.tin === 'all' ? 'lapb-ta mop pad telnet rlogin ssh' : l.tin}.`, `Privilege level is ${l.priv}.`].join('\n'); };
show.ssh = d => d.rsa ? [`SSH Enabled - version ${d.sshv === 2 ? '2.0' : '1.99'}`, 'Authentication methods:publickey,keyboard-interactive,password', 'Authentication timeout: 120 secs; Authentication retries: 3', `Minimum expected Diffie Hellman key size : 2048 bits`, `IOS Keys in SECSH format(ssh-rsa, base64 encoded): ${d.host}.${d.dom}`, `Modulus Size : ${d.rsa} bits`, 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQ' + X.hashPw(9, d.host + d.rsa).slice(18, 50)].join('\n') : 'SSH Disabled - version 2.0\n%Please create RSA keys to enable SSH (and of atleast 2048 bits for SSH v2).';
show.login = (L, d) => {
  if (!d.blk) return ['     No login delay has been applied.', '     No Quiet-Mode access list has been configured.', '', '     Router NOT enabled to watch for login Attacks'].join('\n'); const q = X.isQuiet(L, d);
  return [`     A login delay of ${d.dly || 1} seconds is applied.`, d.qacl ? `     Quiet-Mode access list ${d.qacl} is applied.` : '     No Quiet-Mode access list has been configured.', '', '     Router enabled to watch for login Attacks.', `     If more than ${d.blk.n - 1} login failures occur in ${d.blk.w} seconds or less,`, `     logins will be disabled for ${d.blk.b} seconds.`, '', ...(q ? [`     Router presently in Quiet-Mode.`, `     Will remain in Quiet-Mode for ${Math.ceil(d.quiet - L.t)} seconds.`, d.qacl ? `     Restricted logins filtered by applied ACL ${d.qacl}.` : '     Denying logins from all sources.'] : ['     Router presently in Normal-Mode.', '     Current Watch Window', `         Time remaining: ${Math.max(1, d.blk.w - Math.floor(L.t % d.blk.w))} seconds.`, `         Login failures for current window: ${d.fails.filter(t => L.t - t < d.blk.w).length}.`, `     Total login failures: ${d.nfail.length}.`])].join('\n');
};
show.loginFail = d => { if (!d.nfail.length) return '*** No logged failed login attempts with the device.***'; const by = {}; d.nfail.forEach(f => { const k = f.user + '|' + f.src; by[k] = Object.assign({ n: (by[k] ? by[k].n : 0) + 1 }, f); }); return [`Total failed logins: ${d.nfail.length}`, 'Detailed information about last 50 failures', '', 'Username        SourceIPAddr    lPort Count TimeStamp'].concat(Object.values(by).map(f => `${pad(f.user, 16)}${pad(f.src || 'LOCAL', 16)}${pad(f.port, 6)}${pad(f.n, 6)}${f.at}`)).join('\n'); };

// ================================================================ AAA
const mTxt = m => m.m === 'group' ? 'group ' + m.g : m.m;
const msTxt = ms => ms.map(mTxt).join(' ');
show.tacacs = d => Object.entries(d.tac).map(([n, s]) => { const t = d.stat['tac' + n] || { ok: 0, ko: 0, to: 0 }, c = t.ok + t.ko, l = (a, b) => `${lpad(a, 26)} ${lpad(b, 10)}`; return [`Tacacs+ Server -  public  :`, `               Server name: ${n}`, `            Server address: ${s.ip != null ? n2ip(s.ip) : ''}`, `               Server port: ${s.port || 49}`, l('Socket opens:', c + t.to + (t.cf || 0)), l('Socket closes:', c + t.to + (t.cf || 0)), l('Socket aborts:', 0), l('Socket errors:', 0), l('Socket Timeouts:', t.to), l('Failed Connect Attempts:', t.to + (t.cf || 0)), l('Total Packets Sent:', c * 2), l('Total Packets Recv:', c * 2), '             Server Status: Alive'].join('\n'); }).join('\n\n');
show.aaaSrv = d => Object.entries(d.rad).map(([n, s], k) => { const t = d.stat['rad' + n] || { ok: 0, ko: 0, to: 0 }, q = t.ok + t.ko; return [`RADIUS: id ${k + 1}, priority ${k + 1}, host ${s.ip != null ? n2ip(s.ip) : '0.0.0.0'}, auth-port ${s.auth || 1812}, acct-port ${s.acct || 1813}, hostname ${n}`, `     State: current ${t.to && !q ? 'DEAD' : 'UP'}, duration ${q || t.to ? 214 : 600}s, previous duration 0s`, `     Dead: total time 0s, count ${t.to && !q ? 1 : 0}`, '     Quarantined: No', `     Authen: request ${q + t.to * 4}, timeouts ${t.to * 4}, failover 0, retransmission ${t.to * 3}`, `             Response: accept ${t.ok}, reject ${t.ko}, challenge 0`, `             Response: unexpected 0, server error 0, incorrect 0, time 9ms`, `             Transaction: success ${q}, failure ${t.to}`].join('\n'); }).join('\n\n');
show.methods = d => { if (!d.aaa.nm) return ''; const o = [], q = (t, h) => { o.push(t); Object.entries(h).forEach(([n, ms]) => o.push(`  name=${n} valid=TRUE id=${(hash(t + n) & 0xffffff).toString(16).toUpperCase()} :state=ALIVE : ${ms.map(m => m.m === 'group' ? 'SERVER_GROUP ' + m.g : m.m.toUpperCase().replace('IF-AUTHENTICATED', 'IF_AUTHENTICATED')).join('  ')}`)); }; q('authen queue=AAA_ML_AUTHEN_LOGIN', d.aaa.login); q('author queue=AAA_ML_AUTHOR_SHELL', d.aaa.exec); Object.entries(d.aaa.cmds).forEach(([l, h]) => q(`author queue=AAA_ML_AUTHOR_CMD level=${l}`, h)); return o.join('\n'); };

show.radGrp = d => { const g = Object.entries(d.grp).filter(([, x]) => x.t === 'rad').map(([n, x]) => [n, x.s]); g.unshift(['radius', Object.keys(d.rad)]); return g.map(([n, s]) => [`Server group ${n}`, '    Sharecount = 1  sg_unconfigured = FALSE', '    Type = standard  Memlocks = 1', ...s.flatMap(k => { const v = d.rad[k], t = d.stat['rad' + k] || { ok: 0, ko: 0, to: 0 }; return v ? [`    Server(${v.ip != null ? n2ip(v.ip) : '0.0.0.0'}:${v.auth || 1812},${v.acct || 1813},${k}) Transactions:`, `    Authen: ${t.ok + t.ko}   Author: 0       Acct: 0`, '    Server_auto_test_enabled: FALSE', '     Keywrap enabled: FALSE'] : []; })].join('\n')).join('\n'); };
show.lockout = d => ['', '        Local-user          Lock time', ...Object.entries(d.users).filter(([, u]) => u.lock).map(([n, u]) => `        ${pad(n, 20)}${u.lock}`), ''].join('\n');

// ================================================================ CoPP
const rateTxt = n => Math.round(n);
function actLines(c, k, z, ind) {
  const a = c.act; if (!a) return []; const s = ' '.repeat(ind); if (a.k === 'drop') return [s + 'drop']; const l = X.lossOf(c, k.bps, k.pps), xp = Math.round(z.xp), cp = Math.round(z.p) - xp, W = { transmit: 'transmit ', drop: 'drop ' };
  return [s + 'police:', s + (a.unit === 'pps' ? `    rate ${a.rate} pps, burst ${a.burst} packets` : `    cir ${a.rate} bps, bc ${a.burst} bytes`), `${s}  conformed ${cp} packets, ${Math.round(z.b - z.xb)} bytes; actions:`, `${s}    ${W[a.ca]}`, `${s}  exceeded ${xp} packets, ${Math.round(z.xb)} bytes; actions:`, `${s}    ${W[a.ea]}`, `${s}  conformed ${rateTxt(a.unit === 'pps' ? k.pps * (1 - l) : k.bps * (1 - l))} ${a.unit === 'pps' ? 'pps' : 'bps'}, exceeded ${rateTxt(a.unit === 'pps' ? k.pps * l : k.bps * l)} ${a.unit === 'pps' ? 'pps' : 'bps'}`];
}
const DS = n => Object.keys(X.DSCP).find(k => X.DSCP[k] === n) || n;
const mLine = m => m.k === 'acl' ? 'access-group name ' + m.v : m.k === 'dscp' ? `dscp ${DS(m.n)} (${m.n})` : m.k === 'proto' ? 'protocol ' + m.v : 'any';
show.cpPol = (L, d, only) => {
  const pm = d.cp && d.pm[d.cp]; if (!pm) return ''; const T = L.c.cp[d.name], dt = Math.max(2, L.t - (d.cpAt || 0)), o = ['', ' Control Plane ', '', `  Service-policy input: ${d.cp}`];
  for (const c of X.classesOf(pm)) { if (only && c.n !== only) continue; const k = T.K[c.n] || { pps: 0, bps: 0 }, cm = d.cm[c.n], l = X.lossOf(c, k.bps, k.pps), z0 = (d.cpc || {})[c.n] || { p: 0, b: 0, xp: 0, xb: 0 }, z = { p: z0.p + k.pps * dt, b: z0.b + k.bps / 8 * dt, xp: z0.xp + k.pps * dt * l, xb: z0.xb + k.bps / 8 * dt * l }; o.push('', `    Class-map: ${c.n} (match-${c.n === 'class-default' || (cm && cm.any) ? 'any' : 'all'})  `, `      ${Math.round(z.p)} packets, ${Math.round(z.b)} bytes`, `      5 minute offered rate ${rateTxt(k.bps) || '0000'} bps, drop rate ${rateTxt(k.bps * l) || '0000'} bps`, ...(cm ? cm.m.map(m => '      Match: ' + mLine(m)) : ['      Match: any ']), ...actLines(c, k, z, 6)); }
  return o.join('\n');
};
show.pm = (d, only) => Object.entries(d.pm).filter(([n]) => !only || n === only).map(([n, p]) => [`  Policy Map ${n}`].concat(p.cl.flatMap(c => [`    Class ${c.n}`, ...(!c.act ? [] : c.act.k === 'drop' ? ['      drop'] : [c.act.unit === 'pps' ? `     police rate ${c.act.rate} pps burst ${c.act.burst} packets` : `     police cir ${c.act.rate} bc ${c.act.burst}`, `       conform-action ${c.act.ca} `, `       exceed-action ${c.act.ea} `])])).join('\n')).join('\n\n');
show.cm = (d, only) => Object.entries(d.cm).filter(([n]) => !only || n === only).map(([n, c], k) => [` Class Map match-${c.any ? 'any' : 'all'} ${n} (id ${k + 1})`, ...(c.m.length ? c.m.map(m => '   Match ' + mLine(m)) : ['   Match none']), ''].join('\n')).concat(only ? [] : [' Class Map match-any class-default (id 0)\n   Match any ']).join('\n');
show.cpu = (L, d) => {
  const T = L.c.cp[d.name], c = T.cpu, ad = f => f.pps * (1 - f.loss), sum = q => T.fl.filter(q).reduce((a, f) => a + ad(f), 0) * 0.0045, P = [['IP Input', sum(f => f.pr === 'icmp' || (f.pr === 'udp' && f.dp !== 161 && f.dp !== 123)), 143], ['SSH Process', sum(f => f.pr === 'tcp' && f.dp === 22), 402], ['BGP Router', sum(f => f.adj && f.pr === 'tcp') + 0.02, 318], ['TCP Protocols', sum(f => f.pr === 'tcp' && f.dp !== 22 && !f.adj), 201], ['SNMP ENGINE', sum(f => f.dp === 161) + 0.3, 377], ['OSPF-1 Hello', 0.08, 512], ['NTP', 0.07, 288], ['TPLUS', 0.05, 231]].sort((a, b) => b[1] - a[1]), pc = x => lpad(x.toFixed(2) + '%', 6);
  return [`CPU utilization for five seconds: ${c}%/${Math.max(0, Math.round(c * 0.2))}%; one minute: ${Math.max(3, c - 2)}%; five minutes: ${Math.max(3, c - 5)}%`, ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process '].concat(P.map(([n, v, id]) => `${lpad(id, 4)}${lpad(Math.round(v * 41000 + 900), 12)}${lpad(Math.round(v * 90000 + 4000), 12)}${lpad(120 + hash(n) % 300, 11)} ${pc(v)} ${pc(v * 0.96)} ${pc(v * 0.9)}   0 ${n}`)).join('\n');
};

// ================================================================ divers
show.log = d => ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '    Console logging: level debugging', '    Monitor logging: level debugging', `    Buffer logging:  level debugging, ${d.log.length} messages logged`, '', 'Log Buffer (102400 bytes):', ''].concat(d.log).join('\n');
show.version = (L, d) => ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.12.4, RELEASE SOFTWARE (fc5)`, '', `${d.host} uptime is 6 weeks, 2 days, 4 hours, 11 minutes`, 'System returned to ROM by reload', '', `cisco ${d.model} processor with 8 GB of physical memory.`, `Processor board ID ${d.sn}`, '', 'Configuration register is 0x2102'].join('\n');
show.debug = d => { const T = { tac: ['General OS:', '  TACACS+ events debugging is on'], rad: ['Radius protocol debugging is on'], authen: ['General OS:', '  AAA Authentication debugging is on'], author: ['General OS:', '  AAA Authorization debugging is on'] }; return Object.keys(d.dbg).filter(k => d.dbg[k]).map(k => T[k].join('\n')).join('\n'); };

// ================================================================ show running-config
const spw = (d, p) => p.t === 0 && d.spe ? `7 ${enc7(p.pw, hash(d.host + p.pw) % 15)}` : p.t === 0 ? p.pw : p.t === 7 ? `7 ${enc7(p.pw, hash(d.host + p.pw) % 15)}` : `${p.t} ${p.h}`;
X.runIf = (L, d, n) => {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc); if (d.kind === 'sw' && !/^(Vl|Lo)/.test(n) && !i.l2) o.push(' no switchport');
  if (i.ip != null) o.push(` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}`); else if (!i.l2) o.push(' no ip address'); if (i.agIn) o.push(` ip access-group ${i.agIn} in`); if (i.agOut) o.push(` ip access-group ${i.agOut} out`); if (!i.unr) o.push(' no ip unreachables'); if (i.shut) o.push(' shutdown'); return o.join('\n');
};
function lineCfg(d, l, con) {
  const o = [` exec-timeout ${l.tmo[0]} ${l.tmo[1]}`]; if (l.priv !== 1) o.push(' privilege level ' + l.priv); if (l.pw) o.push(' password ' + spw(d, l.pw)); if (l.sync) o.push(' logging synchronous'); if (l.acl) o.push(` access-class ${l.acl} in`);
  if (d.aaa.nm) { for (const [k, v] of Object.entries(l.cx)) o.push(` authorization commands ${k} ${v}`); if (l.ex) o.push(' authorization exec ' + l.ex); if (l.ll) o.push(' login authentication ' + l.ll); } else if (l.login === 'local') o.push(' login local'); else if (l.login === 'line') o.push(' login'); else if (!con) o.push(' no login');
  if (con) o.push(' stopbits 1'); else o.push(' transport input ' + l.tin); return o;
}
X.runCfg = (L, dn) => {
  const d = L.D[dn], A = d.aaa, o = [], b = (...x) => { if (x.length) o.push(...x, '!'); };
  b('version 17.12', 'service timestamps debug datetime msec localtime', 'service timestamps log datetime msec localtime', ...(d.spe ? ['service password-encryption'] : [])); b('hostname ' + d.host);
  if (d.pmin) b(`security passwords min-length ${d.pmin}`); if (d.en.s || d.en.p) b(...(d.en.s ? [`enable secret ${d.en.s.t} ${d.en.s.h}`] : []), ...(d.en.p ? ['enable password ' + spw(d, d.en.p)] : []));
  if (A.nm) {
    b('aaa new-model'); for (const [n, g] of Object.entries(d.grp)) b(`aaa group server ${g.t === 'tac' ? 'tacacs+' : 'radius'} ${n}`, ...g.s.map(s => ' server name ' + s));
    const M = (p, h) => Object.entries(h).map(([n, ms]) => `${p} ${n} ${msTxt(ms)}`); b(...M('aaa authentication login', A.login), ...(A.enable ? ['aaa authentication enable default ' + msTxt(A.enable)] : []), ...(A.maxf ? ['aaa local authentication attempts max-fail ' + A.maxf] : []), ...(A.console ? ['aaa authorization console'] : []), ...(A.cfgc ? ['aaa authorization config-commands'] : []), ...M('aaa authorization exec', A.exec), ...Object.entries(A.cmds).flatMap(([l, h]) => M('aaa authorization commands ' + l, h)), ...Object.entries(A.acct).map(([k, x]) => `aaa accounting ${k} default start-stop ${msTxt(x.ms)}`));
  } else b('no aaa new-model');
  if (d.dom) b('ip domain name ' + d.dom); if (d.blk) b(`login block-for ${d.blk.b} attempts ${d.blk.n} within ${d.blk.w}`, ...(d.dly ? ['login delay ' + d.dly] : []), ...(d.qacl ? ['login quiet-mode access-class ' + d.qacl] : []), ...(d.logF ? ['login on-failure log'] : []), ...(d.logS ? ['login on-success log'] : [])); else b(...(d.logF ? ['login on-failure log'] : []), ...(d.logS ? ['login on-success log'] : []));
  b(...Object.entries(d.users).map(([n, u]) => `username ${n}${u.priv !== 1 ? ' privilege ' + u.priv : ''}${u.sec ? (u.sec.t === 0 || u.sec.t === 7 ? ' password ' + (u.sec.t === 0 && !d.spe ? '0 ' : '') : ' secret ') + spw(d, u.sec) : ''}`));
  for (const [n, c] of Object.entries(d.cm)) b(`class-map match-${c.any ? 'any' : 'all'} ${n}`, ...c.m.map(m => ' match ' + mLine(m).replace(/ \(\d+\)$/, '')));
  for (const [n, p] of Object.entries(d.pm)) b(`policy-map ${n}`, ...p.cl.flatMap(c => [` class ${c.n}`, ...(!c.act ? [] : c.act.k === 'drop' ? ['  drop'] : [c.act.unit === 'pps' ? `  police rate ${c.act.rate} pps burst ${c.act.burst} packets` : `  police cir ${c.act.rate} bc ${c.act.burst}`, `   conform-action ${c.act.ca} `, `   exceed-action ${c.act.ea} `])]));
  for (const i of Object.keys(d.ifs).sort(ifSort)) b(X.runIf(L, d, i)); if (d.extra) b(...d.extra.split('\n'));
  b(`${d.http ? '' : 'no '}ip http server`, `${d.https ? '' : 'no '}ip http secure-server`, ...d.routes.map(r => `ip route ${n2ip(r.p)} ${n2ip(r.m)} ${n2ip(r.nh)}`), ...(d.tacSrc ? ['ip tacacs source-interface ' + longIf(d.tacSrc)] : []), ...(d.radSrc ? ['ip radius source-interface ' + longIf(d.radSrc)] : []), 'ip ssh version 2');
  for (const [k, a] of Object.entries(d.acl)) b(`ip access-list ${a.std ? 'standard' : 'extended'} ${k}`, ...a.ent.map(e => ` ${e.seq} ${aceTxt(e, a.std)}`));
  const key = s => s.key == null ? [] : ['  key ' + spw(d, { t: 0, pw: s.key }).replace(/^/, '')].map(x => x.slice(1));
  for (const [n, s] of Object.entries(d.tac)) b('tacacs server ' + n, ...(s.ip != null ? [` address ipv4 ${n2ip(s.ip)}`] : []), ...key(s), ...(s.tmo ? [' timeout ' + s.tmo] : []), ...(s.port ? [' port ' + s.port] : [])); for (const [n, s] of Object.entries(d.rad)) b('radius server ' + n, ...(s.ip != null ? [` address ipv4 ${n2ip(s.ip)} auth-port ${s.auth || 1812} acct-port ${s.acct || 1813}`] : []), ...(s.tmo ? [' timeout ' + s.tmo] : []), ...(s.rtx != null ? [' retransmit ' + s.rtx] : []), ...key(s));
  b(...d.snmp.map(s => `snmp-server community ${s.c} RO${s.a ? ' ' + s.a : ''}`)); b('control-plane', ...(d.cp ? [' service-policy input ' + d.cp] : [])); if (d.banner) b(`banner login ^C${d.banner}^C`); b(...Object.entries(d.lev).map(([k, v]) => { const [m, ...c] = k.split(' '); return `privilege ${m} level ${v} ${c.join(' ')}`; }));
  o.push('line con 0', ...lineCfg(d, d.con, true)); let s = 0; const T = d.vty.map(l => lineCfg(d, l).join('\n')); for (let v = 1; v <= 16; v++) if (v === 16 || v === 5 || T[v] !== T[s]) { o.push(`line vty ${s}${v - 1 > s ? ' ' + (v - 1) : ''}`, T[s]); s = v; } o.push('!');
  o.push('end'); return o.join('\n');
};
})(typeof window !== 'undefined' ? window : globalThis);
