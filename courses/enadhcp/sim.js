/* Uptime — cours ENADHCP (ENARSI 4.4) : DHCP pour IPv4 et IPv6 sur IOS XE 17.12, modèle sans DOM.
   L'état persistant vit dans L.D : configuration des routeurs, tables de baux et de conflits, baux gardés par les clients.
   compute(L) en dérive L.c (routes IPv4 et IPv6 par VRF), puis fait revenir les clients qui n'ont pas de bail, ou dont le bail
   n'est plus connu du serveur. Un échange suit le vrai chemin : segment, liste d'accès, confiance dans l'option 82, relais et
   giaddr, route aller, choix du pool, adresse libre (exclusions, baux, conflits, ping), route de retour, ARP du client.
   Un client garde ses anciennes options tant qu'il n'a pas renouvelé. Les sorties « show » sont en fin de fichier, la
   grammaire des commandes dans engine.js. */
(function (G) {
'use strict';
const X = G.DHC = {};

// ================================================================ utilitaires IPv4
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
const bcast = (a, m) => (netOf(a, m) | ~m) >>> 0;
const cidr = s => { const [a, l] = String(s).split('/'); return { ip: ip2n(a), m: maskOf(+l), l: +l }; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1540483477); return (h ^ h >>> 15) >>> 0; };
const clone = o => JSON.parse(JSON.stringify(o));
const FULL = 0xffffffff;

// ================================================================ utilitaires IPv6 : une adresse est une chaîne de 32 chiffres hexadécimaux
const Z6 = '0'.repeat(32);
function p6(s) {
  s = String(s || '').toLowerCase(); if (!/^[0-9a-f:]+$/.test(s) || !s.includes(':')) return null; const h = s.split('::'); if (h.length > 2) return null;
  const f = x => x === '' ? [] : x.split(':'), a = f(h[0]), b = h.length === 2 ? f(h[1]) : []; if (h.length === 1 ? a.length !== 8 : a.length + b.length > 7) return null;
  const g = h.length === 1 ? a : [...a, ...Array(8 - a.length - b.length).fill('0'), ...b]; if (g.some(x => !/^[0-9a-f]{1,4}$/.test(x))) return null; return g.map(x => x.padStart(4, '0')).join('');
}
function f6(h, low) {
  const g = h.match(/.{4}/g).map(x => parseInt(x, 16).toString(16)); let bs = -1, bl = 1; for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > bl) { bs = i; bl = j - i; } if (j > i) i = j; }
  const s = bs < 0 ? g.join(':') : g.slice(0, bs).join(':') + '::' + g.slice(bs + bl).join(':'); return low ? s : s.toUpperCase();
}
const big = h => BigInt('0x' + h), unbig = b => b.toString(16).padStart(32, '0');
const mk6 = l => ((1n << BigInt(l)) - 1n) << BigInt(128 - l);
const net6 = (h, l) => l === 128 ? h : unbig(big(h) & mk6(l));
const in6 = (h, p, l) => net6(h, l) === net6(p, l);
const pfx6 = s => { const [a, l] = String(s).split('/'), h = p6(a); return h == null || !/^\d+$/.test(l || '') || +l > 128 ? null : { ip: h, l: +l }; };
const join6 = (p, l, sub) => unbig((big(p) & mk6(l)) | (big(sub) & ~mk6(l) & ((1n << 128n) - 1n)));
const macHex = m => m.replace(/\./g, '');
const eui = m => { const h = macHex(m); return (parseInt(h.slice(0, 2), 16) ^ 2).toString(16).padStart(2, '0') + h.slice(2, 6) + 'fffe' + h.slice(6); };
const llOf = m => 'fe80' + '0'.repeat(12) + eui(m);
const isLL = h => /^fe[89ab]/.test(h);
const iid = s => { const a = hash('i' + s), b = hash(s + 'd'); return ((a & 0x3fffffff) >>> 0).toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0'); };

// ================================================================ matériel
const RTP = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3'];
const HW = {
  'rt-siege01': { model: 'C8300-1N1S-4T2X', mac: '6c8b.d3f0.11' }, 'rt-stade01': { model: 'C8200-1N-4T', mac: '6c8b.d3f0.21' }, 'rt-bout01': { model: 'C8200L-1N-4T', mac: '70ea.1ab5.31' },
  'rt-bout02': { model: 'C8200L-1N-4T', mac: '70ea.1ab5.32' }, 'rt-fai01': { model: 'ASR1001-HX', mac: '0c75.bd10.70' },
};
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+)*(?:\.\d+)?)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x && (x[1] === 'Gi' ? /^\d+\/\d+\/\d+(\.\d+)?$/ : /^\d+$/).test(m[2]) ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => ifKey(a) < ifKey(b) ? -1 : 1;
const parent = n => n.split('.')[0];
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, vlan: null, vrf: '', ip: null, mask: null, sec: [], dhcp: false, lease: null, noReq: [], cidIf: null, agIn: null, help: [], trust: false,
  v6: false, ll: null, a6: [], auto6: false, autoDef: false, c6: false, l6: null, pd: null, lpd: null, M: false, O: false, noA: [], raSup: false, s6: null, r6: [] }, o);
const mkStat = () => ({ rx: {}, tx: {}, fw: {} });
const mkPool = () => ({ net: null, mask: null, host: null, cid: null, hw: null, gw: [], dns: [], dom: null, lease: [1, 0, 0], opt: {}, ns: null, bf: null, vrf: '', imp: false, mark: null });
const mkPool6 = () => ({ addr: null, life: [172800, 86400], pd: null, pdLife: [2592000, 604800], dns: [], dom: null, link: [], imp: false });
function mkDev(name) {
  const hw = HW[name], d = { kind: 'rt', name, host: name, model: hw.model, mac: hw.mac, ports: RTP, ifs: {}, vrf: {}, routes: [], routes6: [], acl: {}, uni6: false, svc: true, dbgT: true,
    dh: { ex: [], pools: {}, ping: 2, pto: 500, o82: false, vpn: false, tall: false, smart: false, pol: 'replace', bind: [], conf: [], st: mkStat() }, d6: { pools: {}, loc: {}, bind: [], st: mkStat() }, dbg: {}, log: [], saved: true };
  RTP.forEach(p => { d.ifs[p] = mkIf({ shut: true }); }); return d;
}
const macOf = (d, n) => { const k = RTP.indexOf(parent(n)); return d.mac + two(Math.max(0, k)); };
const duidOf = d => ('00030001' + macHex(d.mac + '00')).toUpperCase();

// ================================================================ horloge et journal
const T0 = Date.UTC(2027, 3, 9, 6, 30, 0); // vendredi 9 avril 2027, 8 h 30 à Paris
const localMs = (L, t) => T0 + 7200000 + (L.off || 0) + Math.floor((t == null ? L.t : t) * 1000);
const hour = (t, ms) => `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${ms ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}`;
const fmtClock = L => { const t = new Date(localMs(L)); return `${hour(t, true)} CEST ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; };
const ampm = (L, s) => { const t = new Date(localMs(L, s)), h = t.getUTCHours(); return `${MON[t.getUTCMonth()]} ${two(t.getUTCDate())} ${t.getUTCFullYear()} ${two(h % 12 || 12)}:${two(t.getUTCMinutes())} ${h < 12 ? 'AM' : 'PM'}`; };
const hms = s => { s = Math.max(0, Math.floor(s)); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':'); };
const dh = s => s >= 86400 ? `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h` : hms(s);
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!d || !d.log || (dbg && L.quiet)) return; if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++;
  const t = new Date(localMs(L) + 12 + L.sn * 3), s = `${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${hour(t, true)}: ${line}`;
  if (!dbg) { d.log.push(s); if (d.log.length > 60) d.log.splice(0, d.log.length - 60); }
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const ev = (L, k, o) => { if (L.boot) return; L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 260) L.ev.splice(0, L.ev.length - 260); };
// messages de débogage : pk et evt (serveur et relais IPv4), cli (client IPv4), v6 (tout DHCPv6)
const dbg = (L, d, k, ...l) => { if (d.dbg[k] || (k === 'v6' && d.dbg.v6d)) for (const x of l.flat()) emit(L, d.name, x, true); };

// ================================================================ création, sauvegarde, reprise
/* spec.net = { devs: [...], cfg: { routeur: 'commandes IOS' }, hosts: { nom: { seg implicite, mac, kind, ip, gw, dhcp, cid, noping, want, n6 } },
   segs: [{ id, snoop, ends: ['routeur:interface', 'poste'] }], at: 'HH:MM', init(L), journal: [[routeur, texte, secondes écoulées]] } */
function createLab(spec) {
  const net = spec.net || {}, L = { D: {}, R: {}, ev: [], t: 0, segs: [], quiet: true, boot: true, c: { rt: {}, rt6: {} }, spec: { id: spec.id } };
  if (net.at) { const [h, m] = net.at.split(':'); L.off = ((+h) * 60 + (+m) - 520) * 60000; }
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = h.ip ? cidr(h.ip) : null; L.D[n] = Object.assign({ kind: 'host', name: n, os: 'linux', dhcp: false, cid: false, noping: false, want: null, v6: false, lease: null, l6: null, ra: null }, clone(h), { ip: a && a.ip, mask: a && a.m, gw: h.gw ? ip2n(h.gw) : null, ip6: h.ip6 ? pfx6(h.ip6) : null, gw6: h.gw6 ? p6(h.gw6) : null }); }
  L.segs = (net.segs || []).map(s => ({ id: s.id, snoop: !!s.snoop, ends: s.ends.map(e => { const [d, i] = e.split(':'); return { d, i: i || 'eth0' }; }) }));
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  if (net.init) net.init(L);
  compute(L); if (net.late) for (const [n, cfg] of Object.entries(net.late)) loadCfg(L, n, cfg); L.t = 600; compute(L);
  for (const d of devs(L)) { d.saved = true; }
  (net.journal || []).forEach(([n, x, ago]) => { L.t = 600 - (ago || 0); emit(L, n, x); }); L.t = 600;
  L.boot = false; L.quiet = false; L.ev = []; for (const r of Object.values(L.R)) r.out.length = 0; return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
const snapshot = L => JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t });
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } } if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 600; L.quiet = true; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false; return L;
}

// ================================================================ interfaces, segments, adresses
const isDev = d => !!d && d.kind === 'rt';
const devs = L => Object.values(L.D).filter(isDev), hosts = L => Object.values(L.D).filter(d => d.kind === 'host');
const segOf = (L, dn, ifn) => L.segs.find(s => s.ends.some(e => e.d === dn && e.i === ifn)) || null;
function ifUp(L, d, n) {
  const i = d.ifs[n]; if (!i || i.shut) return false; if (n.startsWith('Lo')) return true; if (n.includes('.')) { const p = d.ifs[parent(n)]; return !!p && !p.shut && i.vlan != null && !!segOf(L, d.name, n); }
  const has = segOf(L, d.name, n) || L.segs.some(s => s.ends.some(e => e.d === d.name && parent(e.i) === n)); if (!has) return false; const s = segOf(L, d.name, n); return !s || !s.p2p || s.ends.every(e => !isDev(L.D[e.d]) || !L.D[e.d].ifs[e.i].shut);
}
// adresse IPv4 effective : saisie, ou reçue en bail
const ip4 = i => i.dhcp ? (i.lease ? { ip: i.lease.ip, m: i.lease.mask } : null) : i.ip != null ? { ip: i.ip, m: i.mask } : null;
// toutes les adresses IPv4 d'une interface : la principale, puis les secondaires
const all4 = i => { const a = ip4(i); return a ? [a, ...i.sec.map(x => ({ ip: x.ip, m: x.m }))] : []; };
const hip = h => h.ip != null ? { ip: h.ip, m: h.mask, gw: h.gw } : h.lease ? { ip: h.lease.ip, m: h.lease.mask, gw: h.lease.gw[0] != null ? h.lease.gw[0] : null } : null;
const linkL = (d, n) => d.ifs[n].ll || llOf(macOf(d, n));
const on6 = i => i.v6 || i.a6.length > 0 || i.auto6 || i.c6 || i.ll != null;
// préfixes généraux appris par délégation : nom => { p, l }
function gpOf(d) { const o = {}; for (const [n, i] of Object.entries(d.ifs)) if (i.pd && i.lpd) o[i.pd] = Object.assign({ via: n }, i.lpd); return o; }
function glob6(L, d, n) {
  const i = d.ifs[n], g = gpOf(d), o = []; for (const a of i.a6) { if (!a.gp) o.push({ ip: a.ip, l: a.l, how: 'man' }); else if (g[a.gp]) o.push({ ip: join6(g[a.gp].p, g[a.gp].l, a.ip), l: a.l, how: 'gp', gp: a.gp }); }
  if (i.auto6 && !i.shut) for (const r of rasOn(L, d.name, n)) for (const p of r.pfx) if (p.A) o.push({ ip: join6(p.p, 64, Z6.slice(0, 16) + eui(macOf(d, n))), l: 64, how: 'nd' });
  if (i.c6 && i.l6 && i.l6.ip) o.push({ ip: i.l6.ip, l: 128, how: 'dhcp' }); return o;
}
// annonces de routeur entendues sur le segment d'une interface ou d'un poste
function rasOn(L, dn, ifn) {
  const g = segOf(L, dn, ifn); if (!g) return []; const o = [];
  for (const e of g.ends) { const d = L.D[e.d]; if (!isDev(d) || e.d === dn || !d.uni6 || !ifUp(L, d, e.i)) continue; const i = d.ifs[e.i]; if (!on6(i) || i.raSup) continue;
    const pf = []; for (const a of i.a6) { const r = a.gp ? gpOf(d)[a.gp] : null; if (a.gp && !r) continue; const p = net6(a.gp ? join6(r.p, r.l, a.ip) : a.ip, a.l); if (a.l === 64 || a.l < 128) pf.push({ p, l: a.l, A: a.l === 64 && !i.noA.includes(p + '/' + a.l) }); }
    o.push({ d: e.d, i: e.i, ll: linkL(d, e.i), M: i.M, O: i.O, pfx: pf }); }
  return o;
}

// ================================================================ tables de routage
function tables(L) {
  L.c.rt = {}; L.c.rt6 = {};
  for (const d of devs(L)) {
    const T = L.c.rt[d.name] = {}, T6 = L.c.rt6[d.name] = []; for (const v of ['', ...Object.keys(d.vrf)]) T[v] = [];
    for (const n of Object.keys(d.ifs)) { const i = d.ifs[n]; if (!ifUp(L, d, n) || !T[i.vrf]) continue; for (const a of all4(i)) { T[i.vrf].push({ code: 'C', p: netOf(a.ip, a.m), m: a.m, ifn: n, nh: null, ad: 0 }); T[i.vrf].push({ code: 'L', p: a.ip, m: FULL, ifn: n, nh: null, ad: 0 }); } }
    for (const v of Object.keys(T)) {
      const con = T[v].filter(r => r.code === 'C'), via = nh => { const c = con.filter(x => same(x.p, nh, x.m)).sort((a, b) => lenOf(b.m) - lenOf(a.m))[0]; return c && c.ifn; };
      const st = d.routes.filter(r => r.v === v).map(r => Object.assign({ code: 'S' }, r));
      for (const n of Object.keys(d.ifs)) { const i = d.ifs[n]; if (i.vrf === v && i.dhcp && i.lease && i.lease.gw.length && !i.noReq.includes('router')) st.push({ code: 'S', p: 0, m: 0, nh: i.lease.gw[0], ad: 254, v }); }
      for (const r of st) { const f = via(r.nh); if (!f) continue; const o = T[v].findIndex(x => x.code === 'S' && x.p === r.p && x.m === r.m); if (o >= 0) { if (T[v][o].ad <= r.ad) continue; T[v].splice(o, 1); } T[v].push({ code: 'S', p: r.p, m: r.m, nh: r.nh, ifn: f, ad: r.ad }); }
    }
    for (const n of Object.keys(d.ifs)) { const i = d.ifs[n]; if (!ifUp(L, d, n) || !on6(i)) continue; for (const a of glob6(L, d, n)) { if (a.l < 128) T6.push({ code: a.how === 'nd' ? 'NDp' : 'C', p: net6(a.ip, a.l), l: a.l, ifn: n, nh: null, ad: a.how === 'nd' ? 2 : 0 }); T6.push({ code: a.how === 'dhcp' ? 'LC' : 'L', p: a.ip, l: 128, ifn: n, nh: null, ad: 0 }); }
      if (i.auto6 && i.autoDef) { const r = rasOn(L, d.name, n)[0]; if (r) T6.push({ code: 'ND', p: Z6, l: 0, ifn: n, nh: r.ll, ad: 2 }); } }
    for (const r of d.routes6) { let f = r.ifn; if (!f) { const c = T6.filter(x => x.nh == null && x.l < 128 && in6(r.nh, x.p, x.l))[0]; f = c && c.ifn; } if (f && ifUp(L, d, f)) T6.push({ code: 'S', p: r.p, l: r.l, ifn: f, nh: r.nh, ad: 1 }); }
    for (const b of d.d6.bind) if (b.pfx && b.via && ifUp(L, d, b.via)) T6.push({ code: 'S', p: b.pfx, l: b.l, ifn: b.via, nh: b.ll, ad: 1 });
  }
}
const look4 = (L, dn, v, ip) => { let b = null; for (const r of (L.c.rt[dn] || {})[v] || []) if (netOf(ip, r.m) === r.p && (!b || r.m > b.m)) b = r; return b; };
const look6 = (L, dn, ip) => { let b = null; for (const r of L.c.rt6[dn] || []) if (in6(ip, r.p, r.l) && (!b || r.l > b.l || (r.l === b.l && r.ad < b.ad))) b = r; return b; };

// ================================================================ listes d'accès IPv4 étendues
/* entrée : { seq, act, pr, s, d, so, do } ou { seq, rem }. Adresse : 'any' ou [adresse, masque générique]. Port : ['eq', n]. */
const PORTN = { bootps: 67, bootpc: 68, tftp: 69, domain: 53, www: 80, telnet: 23, snmp: 161, ntp: 123, syslog: 514 };
const portTxt = (pr, n) => (pr === 'udp' ? ['bootps', 'bootpc', 'tftp', 'domain', 'snmp', 'ntp', 'syslog'] : ['www', 'telnet', 'domain']).find(k => PORTN[k] === n) || String(n);
const wcOk = (ip, a) => a === 'any' || ((ip ^ a[0]) & ~a[1]) === 0;
function aclOk(L, d, name, p) {
  const a = d.acl[name]; if (!a || !a.some(e => e.rem == null)) return true;
  for (const e of a) if (e.rem == null && (e.pr === 'ip' || e.pr === p.pr) && wcOk(p.s, e.s) && wcOk(p.d, e.d) && (!e.so || e.so[1] === p.sp) && (!e.do || e.do[1] === p.dp)) { if (!L.quiet || L.boot) e.hits = (e.hits || 0) + 1; return e.act === 'permit'; }
  return false;
}

// ================================================================ acheminement
const owner4 = (L, g, ip, not) => { for (const e of g.ends) { if (e.d === not) continue; const d = L.D[e.d]; if (isDev(d)) { if (ifUp(L, d, e.i) && all4(d.ifs[e.i]).some(a => a.ip === ip)) return e; } else { const a = hip(d); if (a && a.ip === ip) return e; } } return null; };
/* suit un paquet IPv4 de routeur en routeur. p = { s, d, pr, sp, dp } ; rend { ok, at, v, inIf } ou { ok: false, why, at } */
function walk4(L, dn, v, p, inIf) {
  const hops = [];
  for (let k = 0; k < 12; k++) {
    const d = L.D[dn], no = why => ({ ok: false, why, at: dn, v, inIf, hops }); if (inIf && d.ifs[inIf].agIn && !aclOk(L, d, d.ifs[inIf].agIn, p)) return no('acl');
    if (Object.keys(d.ifs).some(n => d.ifs[n].vrf === v && all4(d.ifs[n]).some(a => a.ip === p.d) && ifUp(L, d, n))) return { ok: true, at: dn, v, inIf, hops };
    const r = look4(L, dn, v, p.d); if (!r) return no('noroute'); const g = segOf(L, dn, r.ifn); if (!g) return no('down'); const o = owner4(L, g, r.nh != null ? r.nh : p.d, dn); if (!o) return no('arp');
    hops.push(dn); if (!isDev(L.D[o.d])) return { ok: true, at: o.d, host: true, hops, v }; dn = o.d; inIf = o.i; v = L.D[dn].ifs[inIf].vrf;
  }
  return { ok: false, why: 'loop', at: dn, hops };
}
function send4(L, from, p, v) {
  const h = L.D[from]; if (isDev(h)) return walk4(L, from, v || '', p, null); const a = hip(h), g = segOf(L, from, 'eth0'); if (!a || !g) return { ok: false, why: 'noip', at: from, hops: [] };
  const nh = same(a.ip, p.d, a.m) ? p.d : a.gw; if (nh == null) return { ok: false, why: 'nogw', at: from, hops: [] }; const o = owner4(L, g, nh, from); if (!o) return { ok: false, why: 'arp', at: from, hops: [] };
  if (!isDev(L.D[o.d])) return { ok: o.d !== from && nh === p.d, at: o.d, host: true, hops: [] }; return walk4(L, o.d, L.D[o.d].ifs[o.i].vrf, p, o.i);
}
// aller et retour d'un échange (ICMP par défaut)
function flow4(L, from, dst, o = {}) {
  const d = L.D[from], v = o.v || ''; let s = o.src; if (s == null) { if (isDev(d)) { const r = look4(L, from, v, dst); const a = r && ip4(d.ifs[r.ifn]); if (!a) return { ok: false, why: 'noroute', at: from, hops: [] }; s = a.ip; } else { const a = hip(d); if (!a) return { ok: false, why: 'noip', at: from, hops: [] }; s = a.ip; } }
  const p = { s, d: dst, pr: o.pr || 'icmp', sp: o.sp || 0, dp: o.dp || 0 }, a = send4(L, from, p, v); if (!a.ok) return a; if (a.host && L.D[a.at].noping && p.pr === 'icmp') return Object.assign({}, a, { ok: false, why: 'mute' });
  const b = send4(L, a.at, { s: dst, d: s, pr: p.pr, sp: p.dp, dp: p.sp }, a.v); return b.ok && b.at === from ? a : { ok: false, why: b.ok ? 'back' : 'back-' + b.why, at: b.at, hops: a.hops };
}
const addrs6 = (L, h) => { const o = []; if (h.ip6) o.push({ ip: h.ip6.ip, l: h.ip6.l, how: 'man' }); if (!h.v6 || !h.dhcp) return o; for (const r of h.ra || []) for (const p of r.pfx) if (p.A) o.push({ ip: join6(p.p, 64, Z6.slice(0, 16) + iid(h.name + p.p)), l: 64, how: 'slaac' }); if (h.l6 && h.l6.ip) o.push({ ip: h.l6.ip, l: 128, how: 'dhcp' }); return o; };
const owner6 = (L, g, ip, not) => { for (const e of g.ends) { if (e.d === not) continue; const d = L.D[e.d]; if (isDev(d)) { if (ifUp(L, d, e.i) && on6(d.ifs[e.i]) && (linkL(d, e.i) === ip || glob6(L, d, e.i).some(a => a.ip === ip))) return e; } else if (addrs6(L, d).some(a => a.ip === ip) || llOf(d.mac) === ip) return e; } return null; };
function walk6(L, dn, dst, inIf) {
  const hops = []; for (let k = 0; k < 12; k++) {
    const d = L.D[dn], no = why => ({ ok: false, why, at: dn, inIf, hops }); if (Object.keys(d.ifs).some(n => ifUp(L, d, n) && glob6(L, d, n).some(a => a.ip === dst))) return { ok: true, at: dn, inIf, hops }; if (inIf && !d.uni6) return no('noroute');
    const r = look6(L, dn, dst); if (!r) return no('noroute'); const g = segOf(L, dn, r.ifn); if (!g) return no('down'); const o = owner6(L, g, r.nh || dst, dn); if (!o) return no('nd'); hops.push(dn); if (!isDev(L.D[o.d])) return { ok: true, at: o.d, host: true, hops }; dn = o.d; inIf = o.i;
  } return { ok: false, why: 'loop', at: dn, hops };
}
function send6(L, from, dst) {
  const h = L.D[from]; if (isDev(h)) return walk6(L, from, dst, null); const A = addrs6(L, h), g = segOf(L, from, 'eth0'), no = why => ({ ok: false, why, at: from, hops: [] }); if (!A.length || !g) return no('noip');
  const on = (h.ra || []).some(r => r.pfx.some(p => in6(dst, p.p, p.l))) || A.some(a => a.l < 128 && in6(dst, a.ip, a.l)), gw = h.gw6 || ((h.ra || [])[0] || {}).ll, nh = on ? dst : gw; if (!nh) return no('nogw'); const o = owner6(L, g, nh, from); if (!o) return no('nd');
  return isDev(L.D[o.d]) ? walk6(L, o.d, dst, o.i) : { ok: nh === dst, at: o.d, host: true, hops: [] };
}
function flow6(L, from, dst, src) {
  const d = L.D[from]; let s = src; if (!s) { if (isDev(d)) { const r = look6(L, from, dst), a = r && (glob6(L, d, r.ifn)[0] || Object.keys(d.ifs).filter(n => ifUp(L, d, n)).flatMap(n => glob6(L, d, n))[0]); if (!a) return { ok: false, why: 'noroute', at: from, hops: [] }; s = a.ip; } else { const A = addrs6(L, d); if (!A.length) return { ok: false, why: 'noip', at: from, hops: [] }; s = (A.find(a => a.how === 'dhcp') || A[0]).ip; } }
  const a = send6(L, from, dst); if (!a.ok) return a; const b = send6(L, a.at, s); return b.ok && b.at === from ? a : { ok: false, why: 'back', at: b.at, hops: a.hops };
}

// ================================================================ client DHCPv4 : qui demande ?
const ascii = s => [...s].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
const dotted = h => (h.match(/.{1,4}/g) || []).join('.');
/* un client = { d, i, mac, cid (hexadécimal ou null), host | r, name } ; cid : option 61 envoyée par ce client */
const cliHost = h => ({ d: h.name, i: 'eth0', mac: h.mac, cid: h.cid ? '01' + macHex(h.mac) : null, host: h, name: h.name });
const cliIf = (d, n) => { const mac = macOf(d, n), t = `cisco-${mac}-${n}`; return { d: d.name, i: n, mac, cid: d.ifs[n].cidIf ? '01' + macHex(macOf(d, d.ifs[n].cidIf)) : '00' + ascii(t), txt: d.ifs[n].cidIf ? mac : t, r: d, name: d.host }; };
const idOf = c => c.cid || macHex(c.mac), idTxt = c => dotted(idOf(c));
const leaseOf = c => c.host ? c.host.lease : c.r.ifs[c.i].lease;
const setLease = (c, l) => { if (c.host) c.host.lease = l; else c.r.ifs[c.i].lease = l; };
const lsec = l => l === 'inf' ? Infinity : l[0] * 86400 + l[1] * 3600 + l[2] * 60;
const bindOf = (L, c) => { const l = leaseOf(c), s = l && L.D[l.srv]; return s ? s.dh.bind.find(b => b.ip === l.ip && b.v === l.v && b.id === idOf(c)) || null : null; };
const count = (L, d, w, m) => { if (!L.mute) d.dh.st[w][m] = (d.dh.st[w][m] || 0) + 1; };

// ================================================================ serveur DHCPv4
const poolFor = (d, v, gi) => Object.entries(d.dh.pools).filter(([, p]) => p.net != null && p.vrf === v && netOf(gi, p.mask) === p.net).sort((a, b) => b[1].mask - a[1].mask)[0] || null;
const manual = (d, v, gi, c) => Object.entries(d.dh.pools).find(([, p]) => p.host && p.vrf === v && same(p.host.ip, gi, p.host.mask) && ((p.cid && p.cid === c.cid) || (p.hw && !c.cid && p.hw === macHex(c.mac)))) || null;
const isEx = (d, v, ip) => d.dh.ex.some(e => e.v === v && ip >= e.lo && ip <= e.hi);
const own = (d, ip) => Object.values(d.ifs).some(i => all4(i).some(a => a.ip === ip));
function noteConflict(L, d, ip, v, how, c) { if (d.dh.conf.some(x => x.ip === ip && x.v === v)) return; d.dh.conf.push({ ip, v, how, t: L.t }); emit(L, d.name, how === 'Ping' ? `%DHCPD-4-PING_CONFLICT: DHCP address conflict:  server pinged ${n2ip(ip)}.` : `%DHCPD-4-DECLINE_CONFLICT: DHCP address conflict:  client ${idTxt(c)} declined ${n2ip(ip)}.`); }
/* première adresse libre d'un pool : ni exclue, ni prêtée, ni en conflit, ni silencieuse au ping. Rend null si le pool est vide */
function pickIp(L, d, v, p) {
  const taken = new Set(d.dh.bind.filter(b => b.v === v).map(b => b.ip)), last = bcast(p.net, p.mask) - 1;
  for (let ip = p.net + 1; ip <= last; ip++) {
    if (isEx(d, v, ip) || taken.has(ip) || own(d, ip) || d.dh.conf.some(x => x.v === v && x.ip === ip)) continue; if (Object.values(d.dh.pools).some(q => q.host && q.vrf === v && q.host.ip === ip)) continue;
    if (d.dh.ping > 0 && flow4(L, d.name, ip, { v }).ok) { noteConflict(L, d, ip, v, 'Ping'); continue; } return ip;
  }
  return null;
}
/* q = { c, gi: adresse qui désigne le réseau, v: VRF du pool, ifn: interface d'arrivée, rel: giaddr ou null, me: adresse du serveur } */
function serve4(L, d, q) {
  const c = q.c, id = idTxt(c), DB = (k, ...l) => dbg(L, d, k, ...l); count(L, d, 'rx', 'DHCPDISCOVER');
  DB('evt', 'DHCPD: Sending notification of DISCOVER:', `  DHCPD: htype 1 chaddr ${c.mac}`, ...(q.rel != null ? [`  DHCPD: giaddr = ${n2ip(q.rel)}`] : []), `  DHCPD: interface = ${longIf(q.ifn)}`, ...(c.r ? ['  DHCPD: class id 636973636f706e70'] : []));
  if (q.vpn != null) DB('pk', `DHCPD: client's VPN is ${q.vpn}.`); DB('pk', `DHCPD: DHCPDISCOVER received from client ${id} ${q.rel != null ? `through relay ${n2ip(q.rel)}` : `on interface ${longIf(q.ifn)}`}.`);
  const man = manual(d, q.v, q.gi, c), dyn = poolFor(d, q.v, q.gi); if (!man && !dyn) { const m = `DHCPD: there is no address pool for ${n2ip(q.gi)}.`; if (d.dbg.pk) DB('pk', m); else DB('evt', m); return { ok: false, why: 'nopool', at: d.name }; }
  const [pn, p] = man || dyn; let ip, old = d.dh.bind.find(b => b.id === idOf(c) && b.v === q.v);
  if (man) ip = p.host.ip; else { if (old && (old.type === 'Manual' || netOf(old.ip, p.mask) !== p.net || isEx(d, q.v, old.ip))) old = null; ip = old ? old.ip : pickIp(L, d, q.v, p); if (old) DB('evt', 'DHCPD: Found previous server binding'); }
  if (ip == null) { const m = `DHCPD: subnet [${n2ip(p.net + 1)},${n2ip(bcast(p.net, p.mask) - 1)}] in address pool ${pn} is empty.`; if (d.dbg.evt) DB('evt', m); else DB('pk', m); return { ok: false, why: 'empty', at: d.name, pool: pn }; }
  DB('evt', `DHCPD: assigned IP address ${n2ip(ip)} to client ${id}.`); DB('pk', `DHCPD: Sending DHCPOFFER to client ${id} (${n2ip(ip)}).`, q.rel != null ? `DHCPD: unicasting BOOTREPLY for client ${c.mac} to relay ${n2ip(q.rel)}.` : c.r ? `DHCPD: broadcasting BOOTREPLY to client ${c.mac}.` : `DHCPD: unicasting BOOTREPLY to client ${c.mac} (${n2ip(ip)}).`); count(L, d, 'tx', 'DHCPOFFER');
  // arbre des pools : un réseau hérite des options du réseau plus large qui le contient, une réservation de son réseau ; la durée du bail ne s'hérite pas
  const up = Object.values(d.dh.pools).filter(x => x !== p && x.net != null && x.vrf === p.vrf && netOf(ip, x.mask) === x.net && (man || x.mask < p.mask)).sort((a, b) => b.mask - a.mask), inh = (k, ok) => { const x = [p, ...up].find(z => ok(z[k])); return x ? x[k] : p[k]; }, some = v => v.length > 0, set = v => v != null;
  const imp = p.imp ? Object.values(d.ifs).map(i => i.dhcp && i.lease).filter(Boolean)[0] : null;
  return { ok: true, at: d.name, lease: { ip, mask: man ? p.host.mask : p.mask, gw: inh('gw', some).slice(), dns: p.dns.length || !imp ? inh('dns', some).slice() : imp.dns.slice(), dom: p.dom || (imp && imp.dom) || inh('dom', set) || null, sec: lsec(p.lease), opt: clone(Object.assign({}, ...up.slice().reverse().map(x => x.opt), p.opt)), ns: inh('ns', set), bf: inh('bf', set), sid: q.me, srv: d.name, v: q.v, pool: pn, man: !!man, t: L.t, seg: null } };
}
function commit4(L, d, c, l, q) {
  const D = d.dh, id = idOf(c); D.bind = D.bind.filter(b => !((b.id === id && b.v === l.v) || (b.ip === l.ip && b.v === l.v))); count(L, d, 'rx', 'DHCPREQUEST'); count(L, d, 'tx', 'DHCPACK');
  D.bind.push({ ip: l.ip, v: l.v, id, exp: l.man || l.sec === Infinity ? null : L.t + l.sec, type: l.man ? 'Manual' : 'Automatic', ifn: q.ifn, pool: l.pool }); const P = D.pools[l.pool], n = P && P.mark && P.net != null ? D.bind.filter(b => b.pool === l.pool).length : 0, cap = n ? ~P.mask - 1 >>> 0 : 0; if (n && n * 100 >= cap * P.mark && !P.high) { P.high = true; emit(L, d.name, `%DHCPD-6-HIGH_UTIL: Pool "${l.pool}" is in high utilization state (${n} addresses used out of ${cap}). Threshold set at ${P.mark}%.`); } else if (P && P.high && n * 100 < cap * P.mark) P.high = false; l.inf = l.man || l.sec === Infinity; if (l.inf) l.sec = null;
  dbg(L, d, 'pk', `DHCPD: DHCPREQUEST received from client ${idTxt(c)}.`); dbg(L, d, 'evt', 'DHCPD: Sending notification of ASSIGNMENT:', ` DHCPD: address ${n2ip(l.ip)} mask ${n2ip(l.mask)}`, `  DHCPD: htype 1 chaddr ${c.mac}`, `  DHCPD: lease time remaining (secs) = ${l.inf ? 'infinite' : l.sec}`);
  dbg(L, d, 'pk', `DHCPD: Sending DHCPACK to client ${idTxt(c)} (${n2ip(l.ip)}).`, q.rel != null ? `DHCPD: unicasting BOOTREPLY for client ${c.mac} to relay ${n2ip(q.rel)}.` : c.r ? `DHCPD: broadcasting BOOTREPLY to client ${c.mac}.` : `DHCPD: unicasting BOOTREPLY to client ${c.mac} (${n2ip(l.ip)}).`);
}

// ================================================================ un échange DHCPv4 complet
/* Rend { ok, lease, path } ou { ok: false, why, at } : seg, svc, acl, o82, nopool, empty, noroute, arp, notsrv, back */
function dora4(L, c) {
  const g = segOf(L, c.d, c.i), F = why => ({ ok: false, why, at: c.d }); if (!g || (c.r && !ifUp(L, c.r, c.i))) return F('seg'); if (c.r) sdisc(L, c); let last = F('none');
  for (const e of g.ends) {
    const r = L.D[e.d]; if (e.d === c.d || !isDev(r) || !ifUp(L, r, e.i)) continue; const i = r.ifs[e.i], a = ip4(i), no = (why, x) => { last = Object.assign({ ok: false, why, at: e.d }, x); };
    if (!a) { no('noif'); continue; } if (i.agIn && !aclOk(L, r, i.agIn, { s: 0, d: FULL, pr: 'udp', sp: 68, dp: 67 })) { no('acl'); continue; } if (!r.svc) { no('svc'); continue; }
    if (g.snoop && !i.trust && !r.dh.tall) { dbg(L, r, 'pk', 'DHCPD: inconsistent relay information.', 'DHCPD: relay information option exists, but giaddr is zero.'); no('o82'); continue; }
    if (g.snoop && r.dh.pol === 'drop' && (r.dh.o82 || r.dh.vpn)) { no('o82'); continue; } // politique drop : une étiquette déjà présente suffit à jeter la demande
    let res = null; if (!i.help.length || poolFor(r, i.vrf, a.ip)) { const q = { c, gi: a.ip, v: i.vrf, ifn: e.i, rel: null, me: a.ip, d: r }; res = tryServer(L, c, g, () => serve4(L, r, q), q); if (res.ok) return res; if (!i.help.length) { last = res; continue; } }
    for (const h of i.help) { let z = relay4(L, c, g, r, e.i, h, a); if (z.ok) return z; if (r.dh.smart) for (const x of i.sec) { const y = relay4(L, c, g, r, e.i, h, { ip: x.ip, m: x.m }); if (y.ok) return y; } last = z; } // smart relay : sans réponse, le relais essaie ses adresses secondaires comme giaddr
  }
  if (c.r) dbg(L, c.r, 'cli', 'DHCP: QScan: Timed out Selecting state', '%Unknown DHCP problem.. No allocation possible'); return last;
}
function relay4(L, c, g, r, ifn, h, a) {
  const i = r.ifs[ifn], v = h.v != null ? h.v : i.vrf, cross = v !== i.vrf, rt = look4(L, r.name, v, h.ip), eg = rt && ip4(r.ifs[rt.ifn]), vpn = cross && r.dh.vpn, gi = vpn && eg ? eg.ip : a.ip;
  count(L, r, 'rx', 'DHCPDISCOVER'); dbg(L, r, 'pk', `DHCPD: setting giaddr to ${n2ip(gi)}.`, `DHCPD: BOOTREQUEST from ${idTxt(c)} forwarded to ${n2ip(h.ip)}.`); count(L, r, 'fw', 'DHCPDISCOVER');
  const w = walk4(L, r.name, v, { s: gi, d: h.ip, pr: 'udp', sp: 67, dp: 67 }, null); if (!w.ok) return { ok: false, why: w.why, at: w.at, stage: 'aller' }; const s = L.D[w.at]; if (!isDev(s)) return { ok: false, why: 'notsrv', at: w.at }; if (!s.svc) return { ok: false, why: 'svc', at: w.at };
  const q = { c, gi: a.ip, v: vpn ? i.vrf : s.ifs[w.inIf] ? s.ifs[w.inIf].vrf : '', ifn: w.inIf || Object.keys(s.ifs)[0], rel: gi, vpn: vpn ? i.vrf : null, me: vpn ? a.ip : h.ip, d: s };
  const z = tryServer(L, c, g, () => {
    const o = serve4(L, s, q); if (!o.ok) return o; const b = walk4(L, s.name, w.v, { s: h.ip, d: gi, pr: 'udp', sp: 67, dp: 67 }, null); if (!b.ok || b.at !== r.name || (cross && !vpn)) return { ok: false, why: 'back', at: b.ok ? r.name : b.at, sub: b.why };
    dbg(L, r, 'pk', `DHCPD: forwarding BOOTREPLY to client ${c.mac}.`); count(L, r, 'fw', 'DHCPOFFER'); return o;
  }, q); if (z.ok) { z.relay = r.name; count(L, r, 'rx', 'DHCPREQUEST'); count(L, r, 'fw', 'DHCPREQUEST'); count(L, r, 'fw', 'DHCPACK'); dbg(L, r, 'pk', `DHCPD: forwarding BOOTREPLY to client ${c.mac}.`); } return z;
}
// le client vérifie l'adresse offerte par ARP avant de l'utiliser ; occupée, il la refuse (DHCPDECLINE) et recommence
function tryServer(L, c, g, ask, q) {
  for (let k = 0; k < 10; k++) {
    const o = ask(); if (!o.ok) return o; if (owner4(L, g, o.lease.ip, c.d)) { count(L, q.d, 'rx', 'DHCPDECLINE'); noteConflict(L, q.d, o.lease.ip, q.v, 'Gratuitous ARP', c); if (o.lease.man) return { ok: false, why: 'dup', at: c.d }; continue; }
    o.lease.seg = g.id; commit4(L, q.d, c, o.lease, q); setLease(c, o.lease); if (c.r) bound(L, c); return o;
  } return { ok: false, why: 'dup', at: c.d };
}
const xid = c => (hash('x' + c.mac + c.i) >>> 0).toString(16).toUpperCase().slice(0, 7);
function sdisc(L, c) { dbg(L, c.r, 'cli', `DHCP: Try 1 to acquire address for ${longIf(c.i)}`, `DHCP: new entry. add to queue, interface ${longIf(c.i)}`, 'DHCP: SDiscover attempt # 1 for entry:', `Temp IP addr: 0.0.0.0  for peer on Interface: ${longIf(c.i)}`, 'Temp  sub net mask: 0.0.0.0', '   DHCP Lease server: 0.0.0.0, state: 3 Selecting', `   DHCP transaction id: ${xid(c)}`, 'DHCP: SDiscover: sending 303 byte length DHCP packet', `            B'cast on ${longIf(c.i)} interface from 0.0.0.0`); }
function bound(L, c) {
  const l = leaseOf(c), s = n2ip(l.sid), w = longIf(c.i); dbg(L, c.r, 'cli', 'DHCP: Received a BOOTREP pkt', `DHCP: offer received from ${s}`, 'DHCP: SRequest attempt # 1 for entry:', `DHCP: SRequest- Server ID option: ${s}`, `DHCP: SRequest- Requested IP addr option: ${n2ip(l.ip)}`, 'DHCP: Received a BOOTREP pkt', 'DHCP: Scan: Message type: DHCP Ack', ...(l.gw.length ? [`DHCP: Scan: Router Option: ${n2ip(l.gw[0])}`] : []), `Allocated IP address = ${n2ip(l.ip)}  ${n2ip(l.mask)}`);
  if (c.r.ifs[c.i].told !== l.ip) { c.r.ifs[c.i].told = l.ip; emit(L, c.r.name, `%DHCP-6-ADDRESS_ASSIGN: Interface ${w} assigned DHCP address ${n2ip(l.ip)}, mask ${n2ip(l.mask)}, hostname ${c.r.host}`); }
}
function release4(L, c) {
  const l = leaseOf(c); if (!l) return; const s = L.D[l.srv]; if (s) { const b = s.dh.bind.find(x => x.ip === l.ip && x.v === l.v && x.id === idOf(c)); if (b && b.type !== 'Manual') { s.dh.bind = s.dh.bind.filter(x => x !== b); count(L, s, 'rx', 'DHCPRELEASE'); dbg(L, s, 'pk', `DHCPD: DHCPRELEASE message received from client ${idTxt(c)} (${n2ip(l.ip)}).`); dbg(L, s, 'evt', 'DHCPD: Sending notification of TERMINATION:', ` DHCPD: address ${n2ip(l.ip)} mask ${n2ip(l.mask)}`, ' DHCPD: reason flags: RELEASE ', `DHCPD: returned ${n2ip(l.ip)} to address pool ${l.pool}.`); } }
  setLease(c, null); if (c.r) delete c.r.ifs[c.i].told;
}

// ================================================================ ce qu'un équipement fait de ses options
const optIps = o => !o ? [] : o.t === 'ip' ? o.v : [];
// option 43 d'une borne Wi-Fi Cisco : type f1, longueur 4 x n, puis les adresses des contrôleurs
function opt43(o) { if (!o || o.t !== 'hex') return []; const h = o.v, n = parseInt(h.slice(2, 4), 16); if (!/^f1/.test(h) || !n || n % 4 || h.length !== 4 + n * 2) return []; return h.slice(4).match(/.{8}/g).map(x => parseInt(x, 16) >>> 0); }
function svcOk(L, h) {
  const l = h.lease; if (!h.want) return !!hip(h); if (!l) return false; const w = ip2n(h.want), z = h.os === 'phone' ? optIps(l.opt[150]).includes(w) || (l.opt[66] && l.opt[66].t === 'ascii' && l.opt[66].v === h.want) : h.os === 'ap' ? opt43(l.opt[43]).includes(w) : h.os === 'pxe' ? (l.ns === w || (l.opt[66] && l.opt[66].v === h.want)) && !!(l.bf || l.opt[67]) : true;
  return !!z && flow4(L, h.name, w, { pr: 'udp', dp: 69 }).ok;
}

// ================================================================ serveur et relais DHCPv6
const MSG6 = { SOLICIT: 1, ADVERTISE: 2, REQUEST: 3, REPLY: 7, 'INFORMATION-REQUEST': 11, 'RELAY-FORWARD': 12, 'RELAY-REPLY': 13 };
const count6 = (d, w, m) => { d.d6.st[w][m] = (d.d6.st[w][m] || 0) + 1; };
const cl6H = h => ({ d: h.name, i: 'eth0', mac: h.mac, duid: '00010001' + hash('d' + h.name).toString(16).padStart(8, '0').toUpperCase() + macHex(h.mac).toUpperCase(), ll: llOf(h.mac), iaid: hash(h.mac).toString(16).padStart(8, '0').toUpperCase(), host: h });
const cl6I = (d, n) => ({ d: d.name, i: n, mac: macOf(d, n), duid: duidOf(d), ll: linkL(d, n), iaid: lpad(RTP.indexOf(parent(n)) + 3, 4).replace(/ /g, '0') + '0001', r: d });
const pool6For = (d, link) => Object.entries(d.d6.pools).find(([, p]) => (p.addr && in6(link, p.addr.p, p.addr.l)) || p.link.some(x => in6(link, x.p, x.l))) || null;
const pdNext = (d, lp) => { const o = d.d6.loc[lp]; if (!o) return null; const n = 1n << BigInt(128 - o.al); for (let k = 0n, b = big(o.p); k < (1n << BigInt(o.al - o.l)) && k < 4096n; k++) { const p = unbig(b + k * n); if (!d.d6.bind.some(x => x.pfx === p)) return { p, l: o.al }; } return null; };
/* q = { c, kind: 'na' | 'info' | 'pd', link: adresse du lien (hexadécimal), ifn, rel: adresse du relais ou null } */
function serve6(L, d, q) {
  const c = q.c, s = d.ifs[q.ifn].s6, LL = f6(c.ll), D = (...l) => dbg(L, d, 'v6', ...l), first = q.kind === 'info' ? 'INFORMATION-REQUEST' : 'SOLICIT', on = longIf(q.ifn);
  const det = (t, m, ...o) => { if (d.dbg.v6d) D('IPv6 DHCP: detailed packet contents', t ? `  src ${LL} (${on})` : `  src ${f6(linkL(d, q.ifn))} (${on})`, t ? '  dst FF02::1:2' : `  dst ${LL} (${on})`, `  type ${m}(${MSG6[m]}), xid ${hash(c.duid + m) % 16777216}`, ...o); };
  const cid = ['  option CLIENTID(1), len ' + c.duid.length / 2, '    ' + c.duid], ia = q.kind === 'na' ? ['  option IA-NA(3), len 12', `    IAID 0x${c.iaid}, T1 0, T2 0`] : q.kind === 'pd' ? ['  option IA-PD(25), len 12', `    IAID 0x${c.iaid}, T1 0, T2 0`] : [];
  count6(d, 'rx', first); D(q.rel ? `IPv6 DHCP: Received RELAY-FORWARD from ${f6(q.rel)} on ${on}` : `IPv6 DHCP: Received ${first} from ${LL} on ${on}`); det(true, first, ...cid, ...ia);
  const P = s.pool ? (d.d6.pools[s.pool] ? [s.pool, d.d6.pools[s.pool]] : null) : pool6For(d, q.link); if (!P) { D('IPv6 DHCP: Matching pool cannot be found'); d.d6.st.drop = (d.d6.st.drop || 0) + 1; return { ok: false, why: 'nopool', at: d.name }; }
  const [pn, p] = P, w = p.imp ? impOf(d) : null, base = { srv: d.name, pool: pn, dns: p.dns.length ? p.dns.slice() : w ? w.dns.slice() : [], dom: p.dom || (w && w.dom) || null, sll: q.rel ? null : linkL(d, q.ifn), sd: duidOf(d), t: L.t }; D(`IPv6 DHCP: Using ${s.pool ? 'interface pool' : 'pool'} ${pn}`);
  const say = (m, ...o) => { D(q.rel ? `IPv6 DHCP: Sending RELAY-REPLY to ${f6(q.rel)} on ${on}` : `IPv6 DHCP: Sending ${m} to ${LL} on ${on}`); det(false, m, '  option SERVERID(2), len 10', '    ' + duidOf(d), ...cid, ...o); count6(d, 'tx', m); };
  const inf = [...(base.dns.length ? [`  option DNS-SERVERS(23), len ${16 * base.dns.length}`, ...base.dns.map(x => '    ' + f6(x))] : []), ...(base.dom ? [`  option DOMAIN-LIST(24), len ${base.dom.length + 2}`, '    ' + base.dom] : [])];
  if (q.kind === 'info') { say('REPLY', ...inf); return { ok: true, lease: base }; }
  const bad = st => { say('ADVERTISE', `  option ${q.kind === 'pd' ? 'IA-PD(25)' : 'IA-NA(3)'}, len 31`, `    IAID 0x${c.iaid}, T1 0, T2 0`, '    option STATUS-CODE(13), len 15', `      status code ${st}`, `      status message: ${st.split('(')[0]}`, ...inf); return { ok: false, why: q.kind === 'pd' ? 'nopfx' : 'noaddr', at: d.name }; };
  let b = d.d6.bind.find(x => x.duid === c.duid && x.iaid === c.iaid && x.kind === q.kind);
  if (q.kind === 'na') {
    if (!p.addr) return bad('NOADDRS-AVAIL(2)'); if (b && !in6(b.ip, p.addr.p, p.addr.l)) b = null; const ip = b ? b.ip : join6(p.addr.p, p.addr.l, iid(c.duid + p.addr.p).padStart(32, '0')); D(`IPv6 DHCP: ${b ? 'Found' : 'Creating'} binding for ${LL} in pool ${pn}`, ...(b ? [] : [`IPv6 DHCP: Allocated new address ${f6(ip)}`]));
    say('ADVERTISE'); count6(d, 'rx', 'REQUEST'); D(`IPv6 DHCP: Received ${q.rel ? 'RELAY-FORWARD from ' + f6(q.rel) : 'REQUEST from ' + LL} on ${on}`); say('REPLY', '  option IA-NA(3), len 40', `    IAID 0x${c.iaid}, T1 ${p.life[1] / 2}, T2 ${p.life[1] * 0.8}`, '    option IAADDR(5), len 24', `      IPv6 address ${f6(ip)}`, `      preferred ${p.life[1]}, valid ${p.life[0]}`, ...inf);
    d.d6.bind = d.d6.bind.filter(x => x !== b); d.d6.bind = d.d6.bind.filter(x => !(x.duid === c.duid && x.iaid === c.iaid && x.kind === 'na')); d.d6.bind.push({ kind: 'na', duid: c.duid, iaid: c.iaid, ll: c.ll, ip, life: p.life, exp: L.t + p.life[0], ifn: q.ifn, rel: !!q.rel, pool: pn }); return { ok: true, lease: Object.assign(base, { ip, life: p.life }) };
  }
  if (!p.pd) return bad('NOPREFIX-AVAIL(6)'); const pf = b ? { p: b.pfx, l: b.l } : pdNext(d, p.pd); if (!pf) return bad('NOPREFIX-AVAIL(6)');
  say('ADVERTISE'); count6(d, 'rx', 'REQUEST'); D(`IPv6 DHCP: Received REQUEST from ${LL} on ${on}`, `IPv6 DHCP: Allocated prefix ${f6(pf.p)}/${pf.l} in binding for ${LL}, IAID ${c.iaid}`); say('REPLY', '  option IA-PD(25), len 41', `    IAID 0x${c.iaid}, T1 ${p.pdLife[1] / 2}, T2 ${p.pdLife[1] * 0.8}`, '    option IAPREFIX(26), len 25', `      preferred ${p.pdLife[1]}, valid ${p.pdLife[0]}, prefix ${f6(pf.p)}/${pf.l}`, ...inf);
  if (!b) d.d6.bind.push({ kind: 'pd', duid: c.duid, iaid: c.iaid, ll: c.ll, pfx: pf.p, l: pf.l, life: p.pdLife, exp: L.t + p.pdLife[0], ifn: q.ifn, rel: !!q.rel, via: q.rel ? null : q.ifn, pool: pn }); return { ok: true, lease: Object.assign(base, { p: pf.p, l: pf.l, life: p.pdLife }) };
}
// options IPv6 reçues par le routeur lui-même, réutilisables avec « import »
const impOf = d => Object.values(d.ifs).map(i => (i.lpd && i.lpd.dns.length ? i.lpd : i.l6 && i.l6.dns.length ? i.l6 : null)).filter(Boolean)[0] || null;
function ask6(L, c, kind) {
  const g = segOf(L, c.d, c.i), F = (why, at) => ({ ok: false, why, at: at || c.d }); if (!g || (c.r && !ifUp(L, c.r, c.i))) return F('seg'); let last = F('none'); const first = kind === 'info' ? 'INFORMATION-REQUEST' : 'SOLICIT';
  if (c.r) { dbg(L, c.r, 'v6', `IPv6 DHCP: Sending ${first} to FF02::1:2 on ${longIf(c.i)}`); count6(c.r, 'tx', first); }
  for (const e of g.ends) {
    const r = L.D[e.d]; if (e.d === c.d || !isDev(r) || !ifUp(L, r, e.i)) continue; const i = r.ifs[e.i]; if (!on6(i)) continue; const A = glob6(L, r, e.i).filter(a => a.l < 128)[0], link = A ? A.ip : linkL(r, e.i);
    if (i.s6) { const o = serve6(L, r, { c, kind, link, ifn: e.i, rel: null }); if (o.ok) { if (c.r) heard(L, c, kind, o.lease); return o; } if (c.r && (o.why === 'nopfx' || o.why === 'noaddr')) dbg(L, c.r, 'v6', `IPv6 DHCP: Received ADVERTISE from ${f6(linkL(r, e.i))} on ${longIf(c.i)}`, `IPv6 DHCP: ADVERTISE: ${o.why === 'nopfx' ? 'NOPREFIX' : 'NOADDRS'}-AVAIL status, ignored`); last = o; continue; }
    for (const h of i.r6) {
      dbg(L, r, 'v6', `IPv6 DHCP_RELAY: Relaying ${first} from ${f6(c.ll)} on ${longIf(e.i)}`, `IPv6 DHCP_RELAY:     to ${f6(h.ip)}`); count6(r, 'rx', first); count6(r, 'tx', 'RELAY-FORWARD');
      const w = walk6(L, r.name, h.ip, null); if (!w.ok) { last = F(w.why, w.at); continue; } const s = L.D[w.at]; if (!isDev(s) || !w.inIf || !s.ifs[w.inIf].s6) { last = F('notsrv', w.at); continue; }
      const rt = look6(L, r.name, h.ip), src = rt && (glob6(L, r, rt.ifn)[0] || A), o = serve6(L, s, { c, kind, link, ifn: w.inIf, rel: src ? src.ip : link }); if (!o.ok) { last = o; continue; } const b = src && walk6(L, s.name, src.ip, null); if (!b || !b.ok || b.at !== r.name) { last = F('back', b ? b.at : s.name); continue; }
      dbg(L, r, 'v6', `IPv6 DHCP_RELAY: Relaying RELAY-REPLY from ${f6(h.ip)}`, `IPv6 DHCP_RELAY:     to ${f6(c.ll)}, interface ${longIf(e.i)}`); count6(r, 'rx', 'RELAY-REPLY'); o.lease.sll = linkL(r, e.i); o.relay = r.name; return o;
    }
  } return last;
}
function heard(L, c, kind, l) { const f = f6(l.sll), D = (...x) => dbg(L, c.r, 'v6', ...x), on = longIf(c.i); if (kind !== 'info') { D(`IPv6 DHCP: Received ADVERTISE from ${f} on ${on}`, `IPv6 DHCP: Adding server ${f}`, `IPv6 DHCP: Sending REQUEST to FF02::1:2 on ${on}`); count6(c.r, 'rx', 'ADVERTISE'); count6(c.r, 'tx', 'REQUEST'); } D(`IPv6 DHCP: Received REPLY from ${f} on ${on}`, 'IPv6 DHCP: Processing options', ...(l.p ? [`IPv6 DHCP: Adding prefix ${f6(l.p)}/${l.l} to ${c.r.ifs[c.i].pd}`] : []), ...l.dns.map(x => `IPv6 DHCP: Configuring DNS server ${f6(x)}`), ...(l.dom ? [`IPv6 DHCP: Configuring domain name ${l.dom}`] : []), ...(kind === 'info' ? [] : ['IPv6 DHCP: DHCPv6 changes state from REQUEST to OPEN (REPLY_RECEIVED) on ' + on])); count6(c.r, 'rx', 'REPLY'); }

// ================================================================ faire revenir les clients qui en ont besoin
function need4(L, c) { const l = leaseOf(c), g = segOf(L, c.d, c.i); if (!l) return true; const b = bindOf(L, c); return !b || !g || (c.host && c.host.want && !svcOk(L, c.host)); }
const clients = L => [...devs(L).flatMap(d => Object.keys(d.ifs).filter(n => d.ifs[n].dhcp && !d.ifs[n].rel).map(n => cliIf(d, n))), ...hosts(L).filter(h => h.dhcp && !h.off && !h.rel && h.ip == null).map(cliHost)];
// pendant un recalcul, une tentative ratée ne remplit pas l'écran : les échecs se lisent au rythme des clients (tick) ou à la demande
const hush = (L, f) => { if (!L.calc) return f(); const m = Object.entries(L.R).map(([k, r]) => [k, r.out.length]), r = f(); if (!r.ok) for (const [k, n] of m) L.R[k].out = L.R[k].out.slice(0, n).concat(L.R[k].out.slice(n).filter(x => /: %/.test(x))); return r; };
function run4(L, c) {
  const old = JSON.stringify(leaseOf(c) && Object.assign({}, leaseOf(c), { t: 0 })), r = hush(L, () => dora4(L, c)); if (!r.ok && leaseOf(c) && !bindOf(L, c)) setLease(c, null); L.last = L.last || {}; L.last[c.d + '|' + c.i] = r.ok ? { ok: true } : { why: r.why, at: r.at, stage: r.stage };
  const now = leaseOf(c); return JSON.stringify(now && Object.assign({}, now, { t: 0 })) !== old;
}
const have6 = (L, c, l, k) => { const s = l && L.D[l.srv]; return !!s && s.d6.bind.some(b => b.duid === c.duid && b.kind === k && (k === 'na' ? b.ip === l.ip : b.pfx === l.p)); };
function settle(L) {
  let ch = false; for (const c of clients(L)) if (leaseOf(c) && !bindOf(L, c)) { setLease(c, null); if (c.r) { delete c.r.ifs[c.i].told; tables(L); } ch = true; } // un bail oublié du serveur n'est pas gardé : le temps du simulateur est accéléré
  for (const c of clients(L)) if (need4(L, c)) { if (run4(L, c)) { ch = true; tables(L); } }
  for (const d of devs(L)) for (const [n, i] of Object.entries(d.ifs)) {
    if (!i.dhcp && i.lease) { i.lease = null; ch = true; } const c = cl6I(d, n);
    if (i.pd) { if (!have6(L, c, i.lpd, 'pd')) { const r = hush(L, () => ask6(L, c, 'pd')), o = !!i.lpd; i.lpd = r.ok ? r.lease : null; if (r.ok || o) { ch = true; tables(L); } } } else if (i.lpd) { i.lpd = null; ch = true; }
    if (i.c6) { if (!have6(L, c, i.l6, 'na')) { const r = hush(L, () => ask6(L, c, 'na')), o = !!i.l6; i.l6 = r.ok ? r.lease : null; if (r.ok || o) { ch = true; tables(L); } } } else if (i.l6) { i.l6 = null; ch = true; }
  }
  for (const h of hosts(L)) { if (!h.v6 || h.off) continue; const ra = rasOn(L, h.name, 'eth0'); if (JSON.stringify(ra) !== JSON.stringify(h.ra)) { h.ra = ra; ch = true; } if (!h.dhcp) continue; if (go6(L, h)) ch = true; }
  return ch;
}
// M : adresse et options par DHCPv6 ; O seul : options seulement ; aucun des deux : le client ne demande rien
function go6(L, h, force) {
  const M = (h.ra || []).some(r => r.M), O = (h.ra || []).some(r => r.O), k = force || (M ? 'na' : O ? 'info' : null), c = cl6H(h), old = JSON.stringify(h.l6 && Object.assign({}, h.l6, { t: 0 }));
  if (!k) h.l6 = h.l6 && h.l6.forced ? h.l6 : null; else if (force || (k === 'na' ? !have6(L, c, h.l6, 'na') : !h.l6 || h.l6.ip || stale(L, h))) { const r = hush(L, () => ask6(L, c, k)); h.l6 = r.ok ? r.lease : null; if (r.ok && force) h.l6.forced = true; L.last = L.last || {}; L.last[h.name + '|v6'] = r.ok ? { ok: true } : { why: r.why, at: r.at }; }
  return JSON.stringify(h.l6 && Object.assign({}, h.l6, { t: 0 })) !== old;
}
const stale = (L, h) => { const s = L.D[h.l6.srv], p = s && s.d6.pools[h.l6.pool]; if (!p) return true; const w = p.imp ? impOf(s) : null, dns = p.dns.length ? p.dns : w ? w.dns : []; return JSON.stringify([dns, p.dom || (w && w.dom) || null]) !== JSON.stringify([h.l6.dns, h.l6.dom]) || !segOf(L, h.name, 'eth0').ends.some(e => isDev(L.D[e.d]) && (L.D[e.d].ifs[e.i].s6 || L.D[e.d].ifs[e.i].r6.length)); };
function compute(L) { for (const d of devs(L)) { d.dh.bind = d.dh.bind.filter(b => b.exp == null || b.exp > L.t); d.d6.bind = d.d6.bind.filter(b => b.exp > L.t); } tables(L); L.calc = true; for (let k = 0; k < 5; k++) { if (!settle(L)) break; tables(L); } L.calc = false; }

/* Le temps avance d'une seconde par seconde. Toutes les 9 secondes, un client sans bail retente sa chance : c'est ce qui fait
   parler les « debug ». */
function tick(L, ms) {
  L.t += Math.min(5000, ms || 1000) / 1000; const k = Math.floor(L.t / 9); if (L.beat === k || L.hold) return false; L.beat = k; let ch = false; if (k % 2 === 0) devs(L).filter(d => d.dbg.nd).forEach(d => raDebug(L, d));
  const W = clients(L).filter(c => need4(L, c)), V = hosts(L).filter(h => h.v6 && h.dhcp && !h.off && (h.ra || []).some(r => r.M || r.O) && !h.l6), N = [...W.map(c => () => run4(L, c)), ...V.map(h => () => go6(L, h))]; if (N.length) { ch = N[k % N.length](); if (ch) compute(L); }
  const n = devs(L).some(d => d.dh.bind.some(b => b.exp != null && b.exp <= L.t)); if (n) { compute(L); ch = true; } return ch || Object.values(L.R).some(r => r.out.length > 0);
}

// ================================================================ assistants des objectifs
const D = (L, n) => L.D[n];
const api = X.api = {
  D, ip2n, n2ip, p6, f6, leaseOf: (L, n) => D(L, n).lease,
  // le poste a une adresse IPv4 (bail) dans ce réseau
  in4: (L, n, net) => { const l = D(L, n).lease, c = cidr(net); return !!l && netOf(l.ip, c.m) === c.ip; },
  gw: (L, n, ip) => { const l = D(L, n).lease; return !!l && l.gw[0] === ip2n(ip); }, dns: (L, n, ip) => { const l = D(L, n).lease; return !!l && l.dns.includes(ip2n(ip)); },
  ping: (L, n, dst, o) => quietly(L, () => flow4(L, n, ip2n(dst), o).ok), ping6: (L, n, dst) => quietly(L, () => flow6(L, n, p6(dst)).ok), svc: (L, n) => quietly(L, () => svcOk(L, D(L, n))),
  // l'équipement serait-il servi s'il demandait un bail maintenant ? Essai sur une copie
  fresh: (L, n) => trial(L, M => { const c = cliHost(M.D[n]); release4(M, c); const r = dora4(M, c); return r.ok ? M.D[n].lease : null; }),
  // un nouveau client, jamais vu, branché sur ce segment, obtient-il un bail ?
  newcomer: (L, seg, k = 1) => trial(L, M => { let l = null; for (let j = 0; j < k; j++) { const n = 'essai' + j; M.D[n] = { kind: 'host', name: n, os: 'linux', dhcp: true, cid: true, mac: 'bc24.11ff.f' + (100 + j), ip: null, lease: null, v6: false }; M.segs = M.segs.map(s => s.id === seg ? Object.assign({}, s, { ends: s.ends.concat({ d: n, i: 'eth0' }) }) : s); if (!dora4(M, cliHost(M.D[n])).ok) return null; l = M.D[n].lease; } return l; }),
  addrs6: (L, n) => addrs6(L, D(L, n)), dhcp6: (L, n, p) => { const l = D(L, n).l6, c = pfx6(p); return !!l && !!l.ip && in6(l.ip, c.ip, c.l); }, dns6: (L, n, ip) => { const l = D(L, n).l6; return !!l && l.dns.includes(p6(ip)); },
  if4: (L, r, n) => ip4(D(L, r).ifs[n]), if6: (L, r, n) => glob6(L, D(L, r), n), gp: (L, r) => gpOf(D(L, r)), rt4: (L, r, v, ip) => look4(L, r, v, ip2n(ip)), rt6: (L, r, ip) => look6(L, r, p6(ip)),
  pools: (L, r) => Object.values(D(L, r).dh.pools), poolFor: (L, r, v, ip) => { const p = poolFor(D(L, r), v, ip2n(ip)); return p && p[1]; }, excluded: (L, r, ip, v = '') => isEx(D(L, r), v, ip2n(ip)), conflicts: (L, r) => D(L, r).dh.conf.length,
  statics: (L, r) => D(L, r).routes.length, ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), saved: (L, ...r) => r.every(n => D(L, n).saved), noDbg: (L, ...r) => r.every(n => !Object.values(D(L, n).dbg).some(Boolean)), acl: (L, r, n, p) => quietly(L, () => aclOk(L, D(L, r), n, p)),
};
function quietly(L, f) { const q = L.quiet; L.quiet = true; try { return f(); } finally { L.quiet = q; } }
function trial(L, f) { const M = { D: clone(L.D), R: {}, ev: [], t: L.t, off: L.off, segs: L.segs, quiet: true, boot: true, c: { rt: {}, rt6: {} }, spec: L.spec }; tables(M); return f(M); }

// ================================================================ sorties « show » : DHCPv4
const show = {};
const wrapId = h => { const g = h.match(/.{1,4}/g), o = []; for (let k = 0; k < g.length; k += 4) o.push(g.slice(k, k + 4).join('.') + (k + 4 < g.length ? '.' : '')); return o; };
const BH = 'IP address      Client-ID/              Lease expiration        Type       State      Interface\n                Hardware address/\n                User name';
function bindRows(L, l) { return l.slice().sort((a, b) => a.ip - b.ip).flatMap(b => { const w = wrapId(b.id); return [pad(n2ip(b.ip), 16) + pad(w[0], 24) + pad(b.exp == null ? 'Infinite' : ampm(L, b.exp), 24) + pad(b.type, 11) + pad('Active', 11) + longIf(b.ifn), ...w.slice(1).map(x => ' '.repeat(16) + x)]; }); }
show.binding = (L, d, a) => {
  if (a.ip != null) { const b = d.dh.bind.filter(x => x.ip === a.ip); return b.length ? [BH, ...bindRows(L, b)].join('\n') : ''; } const o = [], V = Object.keys(d.vrf).filter(v => d.dh.bind.some(b => b.v === v));
  if (a.v != null) return ['Bindings from VRF pool ' + a.v + ':', BH, ...bindRows(L, d.dh.bind.filter(b => b.v === a.v))].join('\n'); o.push('Bindings from all pools not associated with VRF:', BH, ...bindRows(L, d.dh.bind.filter(b => b.v === ''))); for (const v of V) o.push('', 'Bindings from VRF pool ' + v + ':', BH, ...bindRows(L, d.dh.bind.filter(b => b.v === v))); return o.join('\n');
};
show.pool = (L, d, a) => {
  if (a.n && !d.dh.pools[a.n]) return `% Pool ${a.n} not found.`;
  return Object.entries(d.dh.pools).filter(([n]) => !a.n || a.n === n).map(([n, p]) => {
    if (p.net == null && !p.host) return `\nPool ${n} :\n Utilization mark (high/low)    : 100 / 0\n Subnet size (first/next)       : 0 / 0 \n Total addresses                : 0\n Leased addresses               : 0\n Excluded addresses             : 0\n Pending event                  : none`;
    const lo = p.host ? p.host.ip : p.net + 1, hi = p.host ? p.host.ip : bcast(p.net, p.mask) - 1; let ex = 0, cur = null; const B = d.dh.bind.filter(b => b.v === p.vrf && b.ip >= lo && b.ip <= hi), T = new Set(B.map(b => b.ip)); for (let k = lo; k <= hi; k++) { const e = isEx(d, p.vrf, k); if (e) ex++; else if (cur == null && !T.has(k) && !d.dh.conf.some(c => c.ip === k && c.v === p.vrf)) cur = k; }
    return ['', `Pool ${n} :`, ` Utilization mark (high/low)    : ${p.mark || 100} / 0`, ' Subnet size (first/next)       : 0 / 0 ', ...(p.vrf ? [` VRF name                       : ${p.vrf}`] : []), ` Total addresses                : ${hi - lo + 1}`, ` Leased addresses               : ${B.length}`, ` Excluded addresses             : ${ex}`, ' Pending event                  : none', ' 1 subnet is currently in the pool :', ' Current index        IP address range                    Leased/Excluded/Total', ` ${pad(n2ip(cur == null ? 0 : cur), 21)}${pad(n2ip(lo), 17)}- ${pad(n2ip(hi), 18)}${pad(B.length, 5)} / ${pad(ex, 5)} / ${hi - lo + 1}`].join('\n');
  }).join('\n');
};
show.conflict = (L, d, a) => ['IP address        Detection method   Detection time          VRF', ...d.dh.conf.filter(c => a.v == null || c.v === a.v).sort((x, y) => x.ip - y.ip).map(c => pad(n2ip(c.ip), 18) + pad(c.how, 19) + pad(ampm(L, c.t), 24) + c.v)].join('\n');
show.excluded = (L, d) => ['Exclude Address list :', 'Start IP        End IP          Number of IP\'s  VRF             ', '================================================================', ...d.dh.ex.map(e => pad(n2ip(e.lo), 16) + pad(n2ip(e.hi), 16) + pad(e.hi - e.lo + 1, 16) + pad(e.v, 16))].join('\n');
const M4 = ['BOOTREQUEST', 'DHCPDISCOVER', 'DHCPREQUEST', 'DHCPDECLINE', 'DHCPRELEASE', 'DHCPINFORM', 'DHCPVENDOR'], R4 = ['BOOTREPLY', 'DHCPOFFER', 'DHCPACK', 'DHCPNAK'];
show.stats = (L, d) => {
  const s = d.dh.st, r = (k, v) => pad(k, 21) + v, B = d.dh.bind, t = (h, w, l) => ['', r('Message', h), ...l.map(m => r(m, s[w][m] || 0))]; return [r('Memory usage', 17342 + Object.keys(d.dh.pools).length * 1840 + B.length * 112), r('Address pools', Object.keys(d.dh.pools).length), r('Database agents', 0), r('Automatic bindings', B.filter(b => b.type !== 'Manual').length), r('Manual bindings', B.filter(b => b.type === 'Manual').length), r('Expired bindings', 0), r('Malformed messages', 0), r('Secure arp entries', 0), r('Renew messages', 0), r('Workspace timeouts', 0), r('Static routes', 0), r('Relay bindings', 0), r('Relay bindings active', '       0'), r('Relay bindings terminated', '   0'), r('Relay bindings selecting', '    0'),
    ...t('Received', 'rx', [...M4, ...R4]), ...t('Sent', 'tx', R4), ...t('Forwarded', 'fw', [...M4, ...R4])].join('\n');
};
show.import = (L, d) => Object.entries(d.dh.pools).filter(([, p]) => p.imp).flatMap(([n]) => { const l = Object.values(d.ifs).map(i => i.dhcp && i.lease).filter(Boolean)[0]; return ['Address Pool Name: ' + n, ...(l && l.dns.length ? ['Domain Name Server(s): ' + l.dns.map(n2ip).join(' ')] : []), ...(l && l.dom ? ['Domain Name: ' + l.dom] : [])]; }).join('\n');
show.trusted = (L, d) => d.dh.tall ? 'All interfaces are trusted source of relay agent information option' : ['List of trusted sources of relay agent information option:', ...Object.keys(d.ifs).filter(n => d.ifs[n].trust).sort(ifSort).map(n => ' ' + longIf(n))].join('\n');
show.lease = (L, d, a) => Object.keys(d.ifs).filter(n => d.ifs[n].dhcp && (!a.i || a.i === n)).map(n => {
  const l = d.ifs[n].lease, c = cliIf(d, n), h = c.cid.toUpperCase().replace(/^0[01]/, ''), hx = h.match(/.{1,32}/g); if (!l) return `Temp IP addr: 0.0.0.0  for peer on Interface: ${longIf(n)}\nTemp  sub net mask: 0.0.0.0\n   DHCP Lease server: 0.0.0.0, state: 3 Selecting\n   DHCP transaction id: ${xid(c)}\n   Lease: 0 secs,  Renewal: 0 secs,  Rebind: 0 secs\n   Next timer fires after: 00:00:03\n   Retry count: 2   Client-ID: ${c.txt}\n   Client-ID hex dump: ${hx.join('\n                       ')}\n   Hostname: ${d.host}`;
  return [`Temp IP addr: ${n2ip(l.ip)}  for peer on Interface: ${longIf(n)}`, `Temp  sub net mask: ${n2ip(l.mask)}`, `   DHCP Lease server: ${n2ip(l.sid)}, state: 5 Bound`, `   DHCP transaction id: ${xid(c)}`, ...(l.inf ? ['   Lease: Infinite'] : [`   Lease: ${l.sec} secs,  Renewal: ${l.sec / 2 | 0} secs,  Rebind: ${l.sec * 0.875 | 0} secs`]), ...(l.gw.length && !d.ifs[n].noReq.includes('router') ? [`Temp default-gateway addr: ${n2ip(l.gw[0])}`] : []), l.inf ? '   No timer running' : `   Next timer fires after: ${hms(l.sec / 2 - (L.t - l.t))}`, `   Retry count: 0   Client-ID: ${c.txt}`, `   Client-ID hex dump: ${hx.join('\n                       ')}`, `   Hostname: ${d.host}`].join('\n');
}).join('\n');

// ================================================================ sorties « show » : DHCPv6
const dur = s => s >= 86400 ? `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h` : hms(s);
show.duid = d => `This device's DHCPv6 unique identifier(DUID): ${duidOf(d)}`;
show.pool6 = (L, d, a) => Object.entries(d.d6.pools).filter(([n]) => !a.n || a.n === n).map(([n, p]) => { const B = d.d6.bind.filter(b => b.pool === n), w = p.imp ? impOf(d) : null; return [`DHCPv6 pool: ${n}`, ...(p.addr ? [`  Address allocation prefix: ${f6(p.addr.p)}/${p.addr.l} valid ${p.life[0]} preferred ${p.life[1]} (${B.filter(b => b.kind === 'na').length} in use, 0 conflicts)`] : []), ...p.link.map(x => `  Link-address prefix: ${f6(x.p)}/${x.l}`), ...(p.pd ? [`  Prefix pool: ${p.pd}`, `               preferred lifetime ${p.pdLife[1]}, valid lifetime ${p.pdLife[0]}`] : []), ...p.dns.map(x => `  DNS server: ${f6(x)}`), ...(w ? w.dns.map(x => `  Imported DNS server: ${f6(x)}`) : []), ...(p.dom ? [`  Domain name: ${p.dom}`] : []), `  Active clients: ${new Set(B.map(b => b.duid)).size}`].join('\n'); }).join('\n');
const exp6 = (L, b, i) => `${i}preferred lifetime ${b.life[1]}, valid lifetime ${b.life[0]}\n${i}expires at ${ampm(L, b.exp)} (${Math.round(b.exp - L.t)} seconds)`;
show.bind6 = (L, d) => d.d6.bind.map(b => [`Client: ${f6(b.ll)} `, `  DUID: ${b.duid}`, '  Username : unassigned', '  VRF : default', ...(b.rel ? ['  Interface : relayed'] : b.kind === 'pd' ? [`  Interface : ${longIf(b.ifn)}`] : []), `  IA ${b.kind === 'pd' ? 'PD' : 'NA'}: IA ID 0x${b.iaid}, T1 ${b.life[1] / 2}, T2 ${b.life[1] * 0.8}`, b.kind === 'pd' ? `    Prefix: ${f6(b.pfx)}/${b.l}` : `    Address: ${f6(b.ip)}`, exp6(L, b, '            ')].join('\n')).join('\n');
show.if6 = (L, d, a) => Object.keys(d.ifs).sort(ifSort).filter(n => !a.i || a.i === n).map(n => {
  const i = d.ifs[n]; if (i.s6) return [`${longIf(n)} is in server mode`, `  Using pool: ${i.s6.pool || '(automatic)'}`, `  Preference value: ${i.s6.pref || 0}`, `  Hint from client: ${i.s6.hint ? 'accepted' : 'ignored'}`, `  Rapid-Commit: ${i.s6.rapid ? 'enabled' : 'disabled'}`].join('\n'); if (i.r6.length) return [`${longIf(n)} is in relay mode`, '  Relay destinations:', ...i.r6.map(h => '    ' + f6(h.ip))].join('\n'); if (!i.pd && !i.c6) return null;
  const o = [`${longIf(n)} is in client mode`], K = [i.pd && ['Prefix State', i.lpd, 'Renew'], i.c6 && ['Address State', i.l6, 'Renew for address']].filter(Boolean), l = i.lpd || i.l6; for (const [t, z, r] of K) { o.push(`  ${t} is ${z ? 'OPEN' : 'SOLICIT'}`); if (z) o.push(`  ${r} will be sent in ${dur(z.life[1] / 2 - (L.t - z.t))}`); }
  if (l) { o.push('  List of known servers:', `    Reachable via address: ${f6(l.sll)}`, `    DUID: ${l.sd}`, '    Preference: 0', '    Configuration parameters:'); const q = (z, k) => { const c = cl6I(d, n); o.push(`      IA ${k}: IA ID 0x${c.iaid}, T1 ${z.life[1] / 2}, T2 ${z.life[1] * 0.8}`, k === 'PD' ? `        Prefix: ${f6(z.p)}/${z.l}` : `        Address: ${f6(z.ip)}/128`, exp6(L, { life: z.life, exp: z.t + z.life[0] }, '                ')); }; if (i.lpd) q(i.lpd, 'PD'); if (i.l6) q(i.l6, 'NA'); l.dns.forEach(x => o.push(`      DNS server: ${f6(x)}`)); if (l.dom) o.push(`      Domain name: ${l.dom}`); o.push('      Information refresh time: 0'); }
  if (i.pd) o.push(`  Prefix name: ${i.pd}`, '  Prefix Rapid-Commit: disabled'); if (i.c6) o.push('  Address Rapid-Commit: disabled'); return o.join('\n');
}).filter(Boolean).join('\n');
show.stat6 = (L, d) => { const s = d.d6.st, n = w => Object.values(s[w]).reduce((a, b) => a + b, 0), t = (h, w) => n(w) ? ['', pad('Messages', 33) + h, ...Object.entries(s[w]).map(([k, v]) => pad(k, 33) + v)] : []; return [pad('Messages received', 33) + n('rx'), pad('Messages sent', 33) + n('tx'), pad('Messages discarded', 33) + (s.drop || 0), pad('Messages could not be sent', 33) + 0, ...t('Received', 'rx'), ...t('Sent', 'tx')].join('\n'); };
show.gp = (L, d) => Object.entries(gpOf(d)).map(([n, g]) => [`IPv6 Prefix ${n}, acquired via DHCP PD`, `  ${f6(g.p)}/${g.l} Valid lifetime ${Math.round(g.life[0] - (L.t - g.t))}, preferred lifetime ${Math.round(g.life[1] - (L.t - g.t))}`, ...Object.keys(d.ifs).sort(ifSort).filter(k => d.ifs[k].a6.some(a => a.gp === n)).map(k => `   ${longIf(k)} (Address command)`)].join('\n')).join('\n');
show.loc6 = (L, d, a) => [pad('Pool', 24) + pad('Prefix', 40) + 'Free  In use', ...Object.entries(d.d6.loc).filter(([n]) => !a.n || a.n === n).map(([n, o]) => { const u = d.d6.bind.filter(b => b.pfx && in6(b.pfx, o.p, o.l)).length; return pad(n, 24) + pad(`${f6(o.p)}/${o.l}`, 38) + lpad(2 ** Math.min(24, o.al - o.l) - u, 6) + lpad(u, 8); })].join('\n');

// ================================================================ sorties « show » : interfaces et routes
const stat = (L, d, n) => d.ifs[n].shut || (n.includes('.') && d.ifs[parent(n)].shut) ? ['administratively down', 'down'] : ifUp(L, d, n) ? ['up', 'up'] : ['down', 'down'];
const ifl = d => Object.keys(d.ifs).sort(ifSort);
show.brief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol', ...ifl(d).map(n => { const i = d.ifs[n], a = ip4(i), s = stat(L, d, n); return pad(longIf(n).length > 22 ? n : longIf(n), 23) + pad(a ? n2ip(a.ip) : 'unassigned', 16) + 'YES ' + pad(i.dhcp ? 'DHCP' : i.ip != null ? 'NVRAM' : 'unset', 7) + pad(s[0], 22) + s[1]; })].join('\n');
show.ipInt = (L, d, a) => {
  if (!d.ifs[a.i]) return null; const i = d.ifs[a.i], s = stat(L, d, a.i), p = ip4(i), h = i.help.map(x => n2ip(x.ip) + (x.v != null ? x.v ? ` (VRF ${x.v})` : ' (global)' : '')), o = [`${longIf(a.i)} is ${s[0]}, line protocol is ${s[1]}`]; if (!p && !i.dhcp) return o.concat('  Internet protocol processing disabled').join('\n');
  o.push(p ? `  Internet address is ${n2ip(p.ip)}/${lenOf(p.m)}` : '  Internet address will be negotiated using DHCP', '  Broadcast address is 255.255.255.255', ...i.sec.map(x => `  Secondary address ${n2ip(x.ip)}/${lenOf(x.m)}`), `  Address determined by ${i.dhcp ? 'DHCP' : 'non-volatile memory'}`, '  MTU is 1500 bytes', h.length > 1 ? '  Helper addresses are ' + h.join('\n                       ') : h.length ? '  Helper address is ' + h[0] : '  Helper address is not set', '  Directed broadcast forwarding is disabled', '  Outgoing Common access list is not set ', '  Outgoing access list is not set', '  Inbound Common access list is not set ', `  Inbound  access list is ${i.agIn || 'not set'}`, '  Proxy ARP is enabled'); if (i.vrf) o.push(`  VPN Routing/Forwarding "${i.vrf}"`); return o.join('\n');
};
const C4 = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       * - candidate default, U - per-user static route', '       o - ODR, P - periodic downloaded static route, H - NHRP'];
show.route = (L, d, a) => {
  if (a.v && !d.vrf[a.v]) return `% IP routing table ${a.v} does not exist`; const R = L.c.rt[d.name][a.v || ''] || [], df = R.find(r => r.m === 0), o = [...(a.v ? ['Routing Table: ' + a.v] : []), ...C4, '', df ? `Gateway of last resort is ${n2ip(df.nh)} to network 0.0.0.0` : 'Gateway of last resort is not set', '']; if (df) o.push(`S*    0.0.0.0/0 [${df.ad}/0] via ${n2ip(df.nh)}${df.ad === 254 ? '' : ''}`);
  const by = {}; for (const r of R) { if (r.m === 0) continue; const x = r.p >>> 24, c = Math.min(lenOf(r.m), x < 128 ? 8 : x < 192 ? 16 : 24), k = netOf(r.p, maskOf(c)) + '/' + c; (by[k] = by[k] || []).push(r); }
  for (const k of Object.keys(by).sort((x, y) => parseInt(x, 10) - parseInt(y, 10))) { const l = by[k].sort((x, y) => x.p - y.p || x.m - y.m), [n, c] = k.split('/'), M = new Set(l.map(r => r.m)); const flat = l.length === 1 && lenOf(l[0].m) === +c; if (!flat) o.push(`      ${n2ip(+n)}/${M.size > 1 ? c : lenOf([...M][0])} is ${M.size > 1 ? 'variably subnetted' : 'subnetted'}, ${l.length} subnets${M.size > 1 ? `, ${M.size} masks` : ''}`); for (const r of l) o.push(`${pad(r.code, flat ? 6 : 9)}${n2ip(r.p)}/${lenOf(r.m)} ${r.nh == null ? `is directly connected, ${longIf(r.ifn)}` : `[${r.ad}/0] via ${n2ip(r.nh)}`}`); } return o.join('\n');
};
show.route6 = (L, d) => { const R = L.c.rt6[d.name].slice().sort((a, b) => a.p < b.p ? -1 : a.p > b.p ? 1 : a.l - b.l), o = [`IPv6 Routing Table - default - ${R.length + (R.length ? 1 : 0)} entries`, 'Codes: C - Connected, L - Local, S - Static, U - Per-user Static route', '       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1', '       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP', '       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination', '       NDr - Redirect, O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1']; for (const r of R) o.push(`${pad(r.code, 4)}${f6(r.p)}/${r.l} [${r.ad}/0]`, r.nh ? `     via ${f6(r.nh)}${isLL(r.nh) ? ', ' + longIf(r.ifn) : ''}` : `     via ${longIf(r.ifn)}, ${/^L/.test(r.code) ? 'receive' : 'directly connected'}`); if (R.length) o.push('L   FF00::/8 [0/0]', '     via Null0, receive'); return o.join('\n'); };
show.brief6 = (L, d) => ifl(d).map(n => { const i = d.ifs[n], s = stat(L, d, n), on = on6(i); return [pad(longIf(n).length > 22 ? n : longIf(n), 23) + `[${s[0]}/${s[1]}]`, ...(on ? ['    ' + f6(linkL(d, n)), ...glob6(L, d, n).map(a => '    ' + f6(a.ip))] : ['    unassigned'])].join('\n'); }).join('\n');
show.ipInt6 = (L, d, a) => {
  const n = a.i, i = d.ifs[n]; if (!i) return null; if (!on6(i)) return ''; const s = stat(L, d, n), G6 = glob6(L, d, n), ra = d.uni6 && !i.raSup && s[0] === 'up', o = [`${longIf(n)} is ${s[0]}, line protocol is ${s[1]}`, `  IPv6 is enabled, link-local address is ${f6(linkL(d, n))} `, '  No Virtual link-local address(es):', ...(i.auto6 ? ['  Stateless address autoconfig enabled'] : []), ...(G6.length ? ['  Global unicast address(es):', ...G6.map(x => `    ${f6(x.ip)}, subnet is ${f6(net6(x.ip, x.l))}/${x.l}${x.how === 'gp' ? ' ' : ''}`)] : ['  No global unicast address is configured']), '  Joined group address(es):', '    FF02::1', ...(d.uni6 ? ['    FF02::2'] : []), ...(i.s6 || i.r6.length ? ['    FF02::1:2'] : []), '    ' + f6('ff0200000000000000000001ff' + linkL(d, n).slice(26)), '  MTU is 1500 bytes', '  ND DAD is enabled, number of DAD attempts: 1', '  ND reachable time is 30000 milliseconds (using 30000)'];
  if (ra) o.push('  ND advertised reachable time is 0 (unspecified)', '  ND advertised retransmit interval is 0 (unspecified)', '  ND router advertisements are sent every 200 seconds', '  ND router advertisements live for 1800 seconds', '  ND advertised default router preference is Medium', `  Hosts use ${i.M ? 'DHCP to obtain routable addresses' : 'stateless autoconfig for addresses'}.`, ...(i.O ? ['  Hosts use DHCP to obtain other configuration.'] : [])); else if (i.raSup) o.push('  ND RAs are suppressed (all)'); return o.join('\n');
};
show.arp = (L, d) => ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface', ...ifl(d).flatMap(n => { const a = ip4(d.ifs[n]), g = segOf(L, d.name, n); if (!a || !ifUp(L, d, n)) return []; const r = (ip, age, mac) => `Internet  ${pad(n2ip(ip), 17)}${lpad(age, 9)}  ${mac}  ARPA   ${longIf(n)}`; return [r(a.ip, '-', macOf(d, n)), ...(g ? g.ends.filter(e => e.d !== d.name).map(e => { const o = L.D[e.d], x = isDev(o) ? ip4(o.ifs[e.i]) : hip(o); return x && same(x.ip, a.ip, a.m) ? r(x.ip, 1 + hash(e.d) % 40, isDev(o) ? macOf(o, e.i) : o.mac) : null; }).filter(Boolean) : [])]; })].join('\n');
const aTxt = a => a === 'any' ? 'any' : a[1] === 0 ? 'host ' + n2ip(a[0]) : `${n2ip(a[0])} ${n2ip(a[1])}`;
const aceTxt = e => e.rem != null ? 'remark ' + e.rem : [e.act, e.pr, aTxt(e.s), e.so && 'eq ' + portTxt(e.pr, e.so[1]), aTxt(e.d), e.do && 'eq ' + portTxt(e.pr, e.do[1])].filter(Boolean).join(' ');
show.acl = (L, d, n) => Object.keys(d.acl).filter(k => !n || k === n).map(k => [`Extended IP access list ${k}`, ...d.acl[k].filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`)].join('\n')).join('\n');
show.helper = (L, d) => ['Interface            Helper-Address  VPN VRG Name     VRG State', ...ifl(d).flatMap(n => d.ifs[n].help.map(h => `${pad(longIf(n).length > 20 ? n : longIf(n), 21)}${pad(n2ip(h.ip), 16)}${pad(h.v != null ? h.v || 'global' : d.ifs[n].vrf || '0', 4)}None         Unknown`))].join('\n');
show.nei6 = (L, d) => ['IPv6 Address                              Age Link-layer Addr State Interface', ...ifl(d).flatMap(n => { const g = segOf(L, d.name, n); if (!g || !on6(d.ifs[n]) || !ifUp(L, d, n)) return []; return g.ends.filter(e => e.d !== d.name).flatMap(e => { const o = L.D[e.d], w = isDev(o) ? on6(o.ifs[e.i]) ? [linkL(o, e.i), ...glob6(L, o, e.i).map(a => a.ip)] : [] : o.v6 ? [llOf(o.mac), ...addrs6(L, o).map(a => a.ip)] : []; return w.map(ip => pad(f6(ip), 42) + lpad(hash(e.d + ip) % 4, 3) + ' ' + pad(isDev(o) ? macOf(o, e.i) : o.mac, 16) + 'STALE ' + (longIf(n).length > 20 ? n : longIf(n))); }); })].join('\n');
show.ifs = (L, d, a) => { const i = d.ifs[a.i]; if (!i) return null; const s = stat(L, d, a.i), p = ip4(i); return [`${longIf(a.i)} is ${s[0]}, line protocol is ${s[1]} `, `  Hardware is ${d.model}, address is ${macOf(d, a.i)} (bia ${macOf(d, a.i)})`, ...(i.desc ? ['  Description: ' + i.desc] : []), ...(p ? [`  Internet address is ${n2ip(p.ip)}/${lenOf(p.m)}`] : i.dhcp ? ['  Internet address will be negotiated using DHCP'] : []), '  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec, ', `  Encapsulation ${i.vlan != null ? `802.1Q Virtual LAN, Vlan ID  ${i.vlan}.` : 'ARPA, loopback not set'}`].join('\n'); };
// ce que « debug ipv6 nd » écrit quand le routeur envoie une annonce
function raDebug(L, d) { for (const n of ifl(d)) { const i = d.ifs[n]; if (!d.uni6 || !on6(i) || i.raSup || n.startsWith('Lo') || !ifUp(L, d, n) || !segOf(L, d.name, n)) continue; const x = [`ICMPv6-ND: Request to send RA for ${f6(linkL(d, n))}`, `ICMPv6-ND: Setup RA from ${f6(linkL(d, n))} to FF02::1 on ${longIf(n)}`]; if (i.M || i.O) x.push('ICMPv6-ND: Setup RA common:' + [i.M && 'Managed address configuration', i.O && 'Other stateful configuration'].filter(Boolean).join(', ')); x.push('ICMPv6-ND:  MTU = 1500'); for (const a of glob6(L, d, n)) { if (a.l === 128) continue; const p = net6(a.ip, a.l); x.push(`ICMPv6-ND:     prefix = ${f6(p)}/${a.l} onlink${a.l === 64 && !i.noA.includes(p + '/' + a.l) ? ' autoconfig' : ''}`, 'ICMPv6-ND:           2592000/604800 (valid/preferred)'); } dbg(L, d, 'nd', ...x); } }
show.vrf = (L, d) => ['  Name                             Default RD            Protocols   Interfaces', ...Object.keys(d.vrf).map(v => { const l = ifl(d).filter(n => d.ifs[n].vrf === v), h = `  ${pad(v, 33)}${pad(d.vrf[v].rd || '<not set>', 22)}${pad('ipv4', 12)}`; return l.length ? l.map((n, k) => (k ? ' '.repeat(h.length) : h) + n).join('\n') : h.trimEnd(); })].join('\n');
show.log = d => ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', '    Console logging: level debugging, ' + d.log.length + ' messages logged, xml disabled,', '                     filtering disabled', '    Buffer logging:  level debugging, ' + d.log.length + ' messages logged, xml disabled,', '                    filtering disabled', '', 'Log Buffer (4096 bytes):', '', ...d.log].join('\n');
show.debug = d => { const o = []; if (d.dbg.cli) o.push('DHCP client activity debugging is on' + (d.dbg.cli === 'detail' ? ' (detailed)' : '')); if (d.dbg.pk) o.push('DHCP server packet debugging is on.'); if (d.dbg.evt) o.push('DHCP server event debugging is on.'); if (d.dbg.nd) o.push('  ICMP Neighbor Discovery events debugging is on'); if (d.dbg.v6 || d.dbg.v6d) o.push('IPv6 DHCP debugging is on' + (d.dbg.v6d ? ' (detailed)' : '')); return o.join('\n'); };

// ================================================================ configuration affichée
const optV = o => o.t === 'ip' ? 'ip ' + o.v.map(n2ip).join(' ') : o.t === 'hex' ? 'hex ' + dotted(o.v) : `ascii "${o.v}"`;
function runIf(d, n) {
  const i = d.ifs[n], o = ['interface ' + longIf(n)], a = x => o.push(' ' + x); if (i.desc) a('description ' + i.desc); if (i.vlan != null) a('encapsulation dot1Q ' + i.vlan); if (i.vrf) a('vrf forwarding ' + i.vrf); if (i.trust) a('ip dhcp relay information trusted'); if (i.cidIf) a('ip dhcp client client-id ' + longIf(i.cidIf)); i.noReq.forEach(r => a('no ip dhcp client request ' + r));
  a(i.dhcp ? 'ip address dhcp' : i.ip != null ? `ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : 'no ip address'); i.sec.forEach(x => a(`ip address ${n2ip(x.ip)} ${n2ip(x.m)} secondary`)); i.help.forEach(h => a(`ip helper-address ${h.v != null ? h.v ? `vrf ${h.v} ` : 'global ' : ''}${n2ip(h.ip)}`)); if (i.agIn) a(`ip access-group ${i.agIn} in`); if (i.shut) a('shutdown'); if (!n.startsWith('Lo') && !n.includes('.')) a('negotiation auto');
  if (i.ll) a(`ipv6 address ${f6(i.ll)} link-local`); i.a6.forEach(x => a(`ipv6 address ${x.gp ? x.gp + ' ' : ''}${f6(x.ip)}/${x.l}`)); if (i.c6) a('ipv6 address dhcp'); if (i.auto6) a('ipv6 address autoconfig' + (i.autoDef ? ' default' : '')); if (i.v6) a('ipv6 enable'); i.noA.forEach(p => { const [x, l] = p.split('/'); a(`ipv6 nd prefix ${f6(x)}/${l} 2592000 604800 no-autoconfig`); }); if (i.M) a('ipv6 nd managed-config-flag'); if (i.O) a('ipv6 nd other-config-flag'); if (i.raSup) a('ipv6 nd ra suppress all');
  if (i.pd) a('ipv6 dhcp client pd ' + i.pd); if (i.s6) a(`ipv6 dhcp server${i.s6.pool ? ' ' + i.s6.pool : ''}${i.s6.rapid ? ' rapid-commit' : ''}${i.s6.pref ? ' preference ' + i.s6.pref : ''}${i.s6.hint ? ' allow-hint' : ''}`); i.r6.forEach(h => a('ipv6 dhcp relay destination ' + f6(h.ip))); return o;
}
function runPool(n, p) {
  const o = ['ip dhcp pool ' + n], a = x => o.push(' ' + x); if (p.vrf) a('vrf ' + p.vrf); if (p.imp) a('import all'); if (p.net != null) a(`network ${n2ip(p.net)} ${n2ip(p.mask)}`); if (p.host) a(`host ${n2ip(p.host.ip)} ${n2ip(p.host.mask)}`); if (p.cid) a('client-identifier ' + dotted(p.cid)); if (p.hw) a('hardware-address ' + dotted(p.hw)); if (p.mark) a(`utilization mark high ${p.mark} log`); if (p.bf) a('bootfile ' + p.bf); if (p.ns != null) a('next-server ' + n2ip(p.ns)); if (p.gw.length) a('default-router ' + p.gw.map(n2ip).join(' ') + ' '); if (p.dns.length) a('dns-server ' + p.dns.map(n2ip).join(' ') + ' '); if (p.dom) a('domain-name ' + p.dom); Object.keys(p.opt).forEach(k => a(`option ${k} ${optV(p.opt[k])}`)); if (p.lease === 'inf') a('lease infinite'); else if (p.lease.join() !== '1,0,0') a('lease ' + p.lease.join(' ').replace(/( 0)+$/, '')); return o;
}
function runPool6(n, p) { const o = ['ipv6 dhcp pool ' + n], a = x => o.push(' ' + x); if (p.pd) a(`prefix-delegation pool ${p.pd}${p.pdLife.join() === '2592000,604800' ? '' : ` lifetime ${p.pdLife.join(' ')}`}`); if (p.addr) a(`address prefix ${f6(p.addr.p)}/${p.addr.l}${p.life.join() === '172800,86400' ? '' : ` lifetime ${p.life.join(' ')}`}`); p.link.forEach(x => a(`link-address ${f6(x.p)}/${x.l}`)); p.dns.forEach(x => a('dns-server ' + f6(x))); if (p.imp) a('import dns-server'); if (p.dom) a('domain-name ' + p.dom); return o; }
function runCfg(L, d) {
  const o = ['version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', ...(d.svc ? [] : ['no service dhcp']), '!', 'hostname ' + d.host, '!'], D = d.dh;
  for (const [v, x] of Object.entries(d.vrf)) o.push('vrf definition ' + v, ...(x.rd ? [' rd ' + x.rd] : []), ' !', ' address-family ipv4', ' exit-address-family', '!'); if (D.vpn) o.push('ip dhcp relay information option vpn'); else if (D.o82) o.push('ip dhcp relay information option'); if (D.pol !== 'replace') o.push('ip dhcp relay information policy ' + D.pol); if (D.smart) o.push('ip dhcp smart-relay'); if (D.tall) o.push('ip dhcp relay information trust-all'); D.ex.forEach(e => o.push(`ip dhcp excluded-address ${e.v ? `vrf ${e.v} ` : ''}${n2ip(e.lo)}${e.hi !== e.lo ? ' ' + n2ip(e.hi) : ''}`)); if (D.ping !== 2) o.push('ip dhcp ping packets ' + D.ping); if (D.pto !== 500) o.push('ip dhcp ping timeout ' + D.pto); if (o[o.length - 1] !== '!') o.push('!');
  for (const [n, p] of Object.entries(D.pools)) o.push(...runPool(n, p), '!'); if (d.uni6) o.push('ipv6 unicast-routing'); for (const [n, x] of Object.entries(d.d6.loc)) o.push(`ipv6 local pool ${n} ${f6(x.p)}/${x.l} ${x.al}`); for (const [n, p] of Object.entries(d.d6.pools)) o.push(...runPool6(n, p), '!'); if (o[o.length - 1] !== '!') o.push('!');
  for (const n of ifl(d).sort((a, b) => (b.startsWith('Lo') - a.startsWith('Lo')) || ifSort(a, b))) o.push(...runIf(d, n), '!'); d.routes.forEach(r => o.push(`ip route ${r.v ? `vrf ${r.v} ` : ''}${n2ip(r.p)} ${n2ip(r.m)} ${n2ip(r.nh)}${r.ad !== 1 ? ' ' + r.ad : ''}`)); for (const [k, l] of Object.entries(d.acl)) o.push('ip access-list extended ' + k, ...l.map(e => ` ${e.seq} ${aceTxt(e)}`)); d.routes6.forEach(r => o.push(`ipv6 route ${f6(r.p)}/${r.l} ${r.ifn ? longIf(r.ifn) + ' ' : ''}${f6(r.nh)}`)); o.push('!', 'line con 0', 'line vty 0 4', ' transport input ssh', '!', 'end'); return o.join('\n');
}

Object.assign(X, { ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, bcast, cidr, hash, clone, pad, lpad, p6, f6, net6, in6, pfx6, join6, macHex, llOf, isLL, dotted, RTP, normIf, longIf, ifSort, parent, mkIf, mkPool, mkPool6, macOf, duidOf, fmtClock, ampm, hms, emit, ev, createLab, snapshot, restore, tick, isDev, devs, hosts, segOf, ifUp, ip4, hip, glob6, gpOf, rasOn, addrs6, on6, linkL, flow4, flow6, send4, look4, look6, cliHost, cliIf, cl6H, cl6I, idTxt, leaseOf, setLease, bindOf, dora4, run4, release4, go6, need4, svcOk, opt43, compute, tables, quietly, trial, show, runCfg, runIf, PORTN, aceTxt, poolFor, serve4, all4, raDebug, walk4, walk6 });
})(typeof window !== 'undefined' ? window : globalThis);
