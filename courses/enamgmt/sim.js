/* Uptime — cours ENAMGMT (ENARSI 4.1, 4.2 et 4.3) : dépanner l'administration à distance sur IOS XE 17.12, modèle sans DOM.
   L'état persistant (configuration, fichiers, sessions, journaux) vit dans L.D ; compute(L) en dérive L.c : interfaces, voisins
   OSPF, routes, synchronisation NTP, abonnements de telemetry. Une connexion suit le vrai chemin : liste d'interface, ligne
   libre, access-class, transport, clé RSA, algorithmes communs, puis identité. Une copie suit le sien : port de contrôle, port
   de données, identifiants, place libre. Chaque équipement a sa propre horloge, parfois fausse. Les sorties « show » sont en
   fin de fichier, la grammaire dans engine.js. */
(function (G) {
'use strict';
const X = G.EMG = {};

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
  'rt-bout01': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.3100', sn: 'FGL2614L1K9', ports: RTP.slice(0, 4) },
  'sw-coeur01': { kind: 'sw', model: SW, mac: '7c21.0e4a.c100', sn: 'FOC2540L0C1', ports: SWP },
};
const HOSTS = { 'adm-ql01': 'poste d\'administration de Quentin', 'pc-thomas': 'portable de Thomas', 'srv-fic01': 'serveur de fichiers : TFTP, FTP, SSH', mon01: 'supervision, journaux et collecteur', 'pc-hugo': 'poste du Service Desk' };
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['vlan', 'Vl', 'Vlan'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+)*)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Gi', 'Te', 'Vl', 'Lo'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : 1); };

// ================================================================ fabrication des équipements
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, mask: null, agIn: null, agOut: null, unr: true, l2: false, hello: null }, o);
// login : 'none' (no login), 'line' (login), 'local' (login local) ; exec : la ligne ouvre-t-elle un interpréteur ?
const mkLine = vty => ({ pw: null, login: vty ? 'line' : 'none', tmo: [10, 0], tin: vty ? 'ssh' : null, acl: null, vrf: false, sync: false, priv: 1, exec: true, speed: 9600 });
const LOG0 = () => ({ on: true, con: 7, mon: 7, buf: 7, size: 102400, trap: 6, hosts: [], src: null, orig: null, seq: false });
const SNMP0 = d => ({ comm: {}, views: { v1default: [{ o: 'iso', inc: true }] }, groups: {}, users: {}, hosts: [], traps: [], loc: '', con: '', src: null, persist: false, eng: '80000009030' + '0' + d.mac.replace(/\./g, '').toUpperCase(), st: { in: 0, unk: 0, ver: 0, trap: 0 } });
const TS0 = () => ({ on: true, up: false, msec: true, local: false, tz: false, year: false });
function mkDev(name) {
  const hw = HW[name], d = { kind: hw.kind, name, host: hw.kind === 'sw' ? 'Switch' : 'Router', model: hw.model, mac: hw.mac, sn: hw.sn, ports: hw.ports, ifs: {}, routes: [], ospf: hw.kind,
    acl: {}, users: {}, en: { s: null, p: null }, con: mkLine(false), vty: Array.from({ length: 16 }, () => mkLine(true)), busy: [], aaa: { nm: false, login: false, exec: false }, spe: false, banner: null, extra: '',
    dom: null, rsa: 0, rsaN: 0, sshv: 2, alg: {}, sshSrc: null, sshLog: false, scp: false,
    http: false, https: false, sport: 443, hauth: 'enable', hacl: null, tp: null, tps: {}, selfAt: null,
    fs: {}, cap: 11353194496, boot: null, ftp: { u: null, p: null, src: null, act: false }, tftpSrc: null, tftpBs: null,
    clk: { off: 0, set: false, tz: 'UTC', h: 0, m: 0, sum: null }, ntp: [], ntpSrc: null, ts: { log: TS0(), debug: TS0() }, lg: LOG0(), nlog: 0, nc: false, sub: {}, rcv: {},
    dbg: {}, cond: [], log: [], saved: true };
  d.snmp = SNMP0(d); hw.ports.forEach(p => { d.ifs[p] = mkIf({ shut: hw.kind === 'rt', l2: hw.kind === 'sw' }); });
  const img = hw.kind === 'sw' ? 'cat9k_iosxe.17.12.04.SPA.bin' : 'c8000be-universalk9.17.12.04.SPA.bin'; d.fs = { [img]: { sz: hw.kind === 'sw' ? 1286742016 : 891944960, md5: md5of(img), t: -7776000 }, 'vlan.dat': { sz: 3436, md5: md5of('vlan' + name), t: -31000000 } };
  return d;
}
// empreinte de forme fidèle : 32 chiffres hexadécimaux, stable pour un même contenu
function md5of(s) { let o = '', h = hash(s); for (let k = 0; k < 4; k++) { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9 * (k + 1) >>> 0; o += h.toString(16).padStart(8, '0'); } return o; }

// ================================================================ horloges
/* L.t avance en secondes ; l'heure vraie est T0 + L.t. Un équipement synchronisé par NTP la suit, sinon il a son décalage. */
const T0 = Date.UTC(2027, 2, 29, 6, 30, 0); // lundi 29 mars 2027, 8 h 30 à Paris (heure d'été depuis la veille)
const trueMs = L => T0 + (L.off || 0) + Math.floor((L.t || 0) * 1000);
const synced = (L, d) => !!(L.c && L.c.ntp && L.c.ntp[d.name]);
const devMs = (L, d) => trueMs(L) + (synced(L, d) ? 0 : d.clk.off);
const lastSun = (y, m) => { const e = new Date(Date.UTC(y, m + 1, 0, 1)); return e.getTime() - e.getUTCDay() * 86400000; };
const nthSun = (y, m, n) => { const e = new Date(Date.UTC(y, m, 1, 8)); return e.getTime() + ((7 - e.getUTCDay()) % 7 + 7 * (n - 1)) * 86400000; };
// règle européenne (dernier dimanche de mars à octobre) ou, sans dates, règle américaine d'IOS
function zone(d, ms) {
  const o = d.clk.h * 60 + (d.clk.h < 0 ? -d.clk.m : d.clk.m), s = d.clk.sum; if (s) { const y = new Date(ms).getUTCFullYear(), a = s.eu ? lastSun(y, 2) : nthSun(y, 2, 2), b = s.eu ? lastSun(y, 9) : nthSun(y, 10, 1); if (ms >= a && ms < b) return { n: s.n, o: o + 60 }; } return { n: d.clk.tz, o };
}
const PARIS = { clk: { h: 1, m: 0, tz: 'CET', sum: { n: 'CEST', eu: true } } };
const hour = (t, ms) => `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${ms ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}`;
// « * » : heure qui ne fait pas autorité ; « . » : heure réglée, mais NTP configuré et désynchronisé
const mark = (L, d) => synced(L, d) ? '' : !d.clk.set ? '*' : d.ntp.length ? '.' : '';
function dateTxt(d, ms, o = {}) { const z = zone(d, ms), t = new Date(ms + z.o * 60000); return `${hour(t, o.ms)} ${z.n} ${o.nd ? '' : DAY[t.getUTCDay()] + ' '}${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; }
const fmtClock = (L, d) => mark(L, d) + dateTxt(d, devMs(L, d), { ms: true });
const longDate = (L, d) => dateTxt(d, devMs(L, d));
const upSec = L => 3888000 + Math.floor(L.t);
const upTxt = s => s >= 604800 ? `${s / 604800 | 0}w${(s % 604800) / 86400 | 0}d` : s >= 86400 ? `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h` : hms(s);
const hostT = (L, ms) => { const m = ms == null ? trueMs(L) : ms, t = new Date(m + zone(PARIS, m).o * 60000); return t; };
const hostTime = L => { const t = hostT(L); return `${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${hour(t)}`; };
function stamp(L, d, kind) {
  if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++; d.nlog++; const f = d.ts[kind], no = d.lg.seq ? String(d.nlog).padStart(6, '0') + ': ' : ''; if (!f.on) return no; if (f.up) return no + upTxt(upSec(L)) + ': ';
  const ms = devMs(L, d) + 12 + L.sn * 7, z = f.local ? zone(d, ms) : { n: 'UTC', o: 0 }, t = new Date(ms + z.o * 60000);
  return `${no}${mark(L, d)}${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${f.year ? t.getUTCFullYear() + ' ' : ''}${hour(t, f.msec)}${f.tz ? ' ' + z.n : ''}: `;
}

// ================================================================ messages : syslog et notifications SNMP
const LVL = ['emergencies', 'alerts', 'critical', 'errors', 'warnings', 'notifications', 'informational', 'debugging'];
/* Un message a une gravité, lue dans %FACILITE-n-MNEMONIQUE (7 pour un debug). Chaque destination a son seuil : console,
   sessions « terminal monitor », tampon, serveurs. Les serveurs sont joints pour de vrai par le réseau. */
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!isDev(d) || L.boot) return; const m = line.match(/^%[A-Z0-9_]+-(\d)-/), sev = dbg ? 7 : m ? +m[1] : 6, g = d.lg; if (!g.on) return; const s = stamp(L, d, dbg ? 'debug' : 'log') + line;
  if (g.buf != null && sev <= g.buf) { d.log.push(s); while (d.log.length > Math.min(120, Math.max(6, Math.round(g.size / 160)))) { d.log.shift(); d.lost = (d.lost || 0) + 1; } }
  if (!L.quiet) { if (L.R[dn] && g.con != null && sev <= g.con) L.R[dn].out.push(s); d.busy.forEach(b => { if (b.mon && b.me && L.R[b.me] && g.mon != null && sev <= g.mon) L.R[b.me].out.push(s); }); }
  if (g.trap != null && sev <= g.trap && L.c && L.c.rt) for (const h of g.hosts) {
    const f = one(L, dn, { pr: h.tr || 'udp', dp: h.port || 514, d: h.ip, s: ifIp(d, g.src) }), T = f.ok && L.D[f.at];
    if (T && T.inbox && T.svc.includes(`${h.tr || 'udp'}/${h.port || 514}`)) { h.n = (h.n || 0) + 1; T.inbox.push({ t: hostTime(L), src: n2ip(f.p.s), org: g.orig === 'hostname' ? d.host : '', sev, d: dn, at: L.t, m: s, x: line }); if (T.inbox.length > 90) T.inbox.shift(); }
  }
}
const ifIp = (d, i) => i && d.ifs[i] ? d.ifs[i].ip : null;
function trap(L, dn, kind, txt) {
  const d = L.D[dn]; if (L.boot || !isDev(d) || !d.snmp.traps.some(t => kind.startsWith(t))) return;
  for (const h of d.snmp.hosts) {
    d.snmp.st.trap++; const f = one(L, dn, { pr: 'udp', dp: h.port || 162, d: h.ip, s: ifIp(d, d.snmp.src) }), T = f.ok && L.D[f.at]; if (!T || !T.traps || !T.svc.includes('udp/' + (h.port || 162)) || (h.ver === '3' && !userOk(d, h))) continue;
    h.n = (h.n || 0) + 1; T.traps.push({ t: hostTime(L), src: n2ip(f.p.s), d: dn, ver: h.ver, who: h.name, kind, inf: !!h.inf, txt }); if (T.traps.length > 60) T.traps.shift();
  }
}
const ev = (L, k, o) => { if (L.boot) return; L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 320) L.ev.splice(0, L.ev.length - 320); };

// ================================================================ création, sauvegarde, reprise
/* spec.net = { devs, hosts: { nom: { ip, gw, svc: ['tcp/443'], fs: { fichier: { sz, id } }, ftpUsers, keys } }, segs: [{ id, kind, ends: ['équipement:interface'] }],
   cfg: { équipement: 'commandes IOS' }, names: { nom: ip }, ospf: [['r1:if', 'r2:if']], routes: { équipement: [['réseau/l', 'saut suivant', 'interface']] },
   at: 'HH:MM' (heure de Paris), journal: [[équipement, texte, secondes écoulées]], busy: { équipement: [{ v, u, from, idle }] }, init(L) } */
function createLab(spec) {
  const net = spec.net || {}, L = { D: {}, R: {}, ev: [], t: 0, off: 0, segs: [], ospf: [], proutes: net.routes || {}, names: net.names || {}, quiet: true, boot: true, c: null, st: { nb: {}, up: {} }, spec: { id: spec.id, view: spec.view, blind: !!spec.blind } };
  if (net.at) { const [h, m] = net.at.split(':'); L.off = ((+h) * 60 + (+m) - 520 + 1440 * (net.day || 0)) * 60000; }
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = cidr(h.ip), H = L.D[n] = Object.assign({ kind: 'host', name: n, role: HOSTS[n], svc: [], fs: {}, flog: [], known: {}, mets: [] }, clone(h), { ip: a.ip, mask: a.m, gw: h.gw ? ip2n(h.gw) : null }, n === 'mon01' ? { inbox: [], traps: [] } : {}); for (const [f, x] of Object.entries(H.fs)) { x.md5 = md5of(x.id || f); if (x.tftp) x.tftp.md5 = md5of(x.tftp.id); } }
  const end = e => { const [d, i] = e.split(':'); return { d, i: i || 'eth0' }; };
  L.segs = (net.segs || []).map(s => ({ id: s.id, kind: s.kind || 'p2p', ends: s.ends.map(end) })); L.ospf = (net.ospf || []).map(([a, b]) => ({ a: end(a), b: end(b) }));
  compute(L); for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  for (const [n, b] of Object.entries(net.busy || {})) L.D[n].busy = clone(b); for (const [n, x] of Object.entries(net.extra || {})) L.D[n].extra = x;
  if (net.init) net.init(L); L.t = 600; compute(L); L.boot = false;
  for (const d of devsOf(L)) { d.log = []; d.snmp.st = { in: 412 + hash(d.name) % 90, unk: 0, ver: 0, trap: 0 }; }
  (net.journal || []).slice().sort((a, b) => b[2] - a[2]).forEach(([n, x, ago]) => { L.t = 600 - ago; emit(L, n, x); }); L.t = 600; for (const d of devsOf(L)) keepStart(L, d); feed(L);
  for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false; L.ev = []; return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf'; S.priv = 15;
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out) && !/Generating|Warning/.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
function keepStart(L, d) { d.start = X.runCfg ? X.runCfg(L, d.name) : null; d.saved = true; }
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, st: L.st }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } } if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.st = s.st; for (const d of devsOf(L)) [d.en.s, ...Object.values(d.users).map(u => u.sec)].forEach(x => { if (x && x.h) SEEN[x.h] = x.pw; });
  L.quiet = true; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false; return L;
}

// ================================================================ interfaces, voisins OSPF, routes
const isDev = d => !!d && (d.kind === 'rt' || d.kind === 'sw');
const devsOf = L => Object.values(L.D).filter(isDev);
const segOf = (L, dn, ifn) => L.segs.find(s => s.ends.some(e => e.d === dn && e.i === ifn)) || null;
function ifUp(L, dn, ifn) {
  const d = L.D[dn]; if (!isDev(d)) return true; const i = d.ifs[ifn]; if (!i || i.shut) return false; if (ifn.startsWith('Lo')) return true; const s = segOf(L, dn, ifn); if (!s) return false;
  return s.kind !== 'p2p' || s.ends.every(e => { const o = L.D[e.d]; return !isDev(o) || (o.ifs[e.i] && !o.ifs[e.i].shut); });
}
const ifState = (L, dn, ifn) => { const i = L.D[dn].ifs[ifn]; if (i.shut) return ['administratively down', 'down']; return ifUp(L, dn, ifn) ? ['up', 'up'] : ['down', 'down']; };
const helloOf = i => i.hello || 10;
function compute(L) {
  const was = L.c, D = devsOf(L); L.c = { up: {}, rt: {}, nb: [], ntp: was ? was.ntp : {}, tel: {} }; for (const d of D) for (const n of Object.keys(d.ifs)) L.c.up[d.name + '|' + n] = ifUp(L, d.name, n);
  const later = [];
  for (const { a, b } of L.ospf) {
    const A = L.D[a.d].ifs[a.i], B = L.D[b.d].ifs[b.i], up = L.c.up[a.d + '|' + a.i] && L.c.up[b.d + '|' + b.i] && A.ip != null && B.ip != null, ok = up && helloOf(A) === helloOf(B);
    for (const [x, y] of [[a, b], [b, a]]) { const k = x.d + '|' + x.i; L.c.nb.push({ d: x.d, i: x.i, o: y.d, oi: y.i, up: ok, seen: up }); if (!L.boot && L.st.nb[k] != null && L.st.nb[k] !== ok) later.push([x.d, `%OSPF-5-ADJCHG: Process 1, Nbr ${n2ip(rid(L.D[y.d]))} on ${longIf(x.i)} from ${ok ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: ' + (up ? 'Dead timer expired' : 'Interface down or detached')}`]); L.st.nb[k] = ok; }
  }
  for (const d of D) L.c.rt[d.name] = routesOf(L, d);
  for (const d of D) { L.c.ntp[d.name] = d.ntp.some(ip => { const f = trip(L, d.name, ip, { pr: 'udp', dp: 123, sp: 123, src: ifIp(d, d.ntpSrc), count: false }); return f.ok; }); if (L.c.ntp[d.name]) { d.clk.off = 0; d.clk.set = true; } }
  for (const d of D) L.c.tel[d.name] = telemetry(L, d);
  // changements d'état d'une interface : journal, puis notification SNMP
  for (const d of D) for (const n of Object.keys(d.ifs)) { const k = d.name + '|' + n, u = L.c.up[k], p = L.st.up[k]; if (!L.boot && p != null && p !== u && d.ifs[n].ip != null) { const l = longIf(n); if (d.ifs[n].shut) later.push([d.name, `%LINK-5-CHANGED: Interface ${l}, changed state to administratively down`]); else if (!/^Lo/.test(n)) later.push([d.name, `%LINK-3-UPDOWN: Interface ${l}, changed state to ${u ? 'up' : 'down'}`]); later.push([d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${l}, changed state to ${u ? 'up' : 'down'}`]); later.push([d.name, null, 'snmp link' + (u ? 'up' : 'down'), `ifDescr = ${l}, ifOperStatus = ${u ? 'up(1)' : 'down(2)'}`]); } L.st.up[k] = u; }
  later.forEach(([n, x, k, t]) => (x ? emit(L, n, x) : trap(L, n, k, t)));
}
const rid = d => d.ifs.Lo0 && d.ifs.Lo0.ip != null ? d.ifs.Lo0.ip : Math.max(...Object.values(d.ifs).map(i => i.ip || 0));
function routesOf(L, d) {
  const out = []; for (const [n, i] of Object.entries(d.ifs)) if (i.ip != null && L.c.up[d.name + '|' + n]) { out.push({ code: 'C', p: netOf(i.ip, i.mask), m: i.mask, ifn: n, nh: null, ad: 0 }); out.push({ code: 'L', p: i.ip, m: 0xffffffff, ifn: n, nh: null, ad: 0 }); }
  const con = out.filter(r => r.code === 'C'); for (const r of d.routes) { const c = con.find(x => same(x.p, r.nh, x.m)); if (c) out.push({ code: 'S', p: r.p, m: r.m, ifn: c.ifn, nh: r.nh, ad: r.ad }); }
  for (const [p, nh, ifn] of L.proutes[d.name] || []) { const n = L.c.nb.find(x => x.d === d.name && x.i === ifn); if (n ? !n.up : !L.c.up[d.name + '|' + ifn]) continue; const c = cidr(p); if (!out.some(r => r.p === c.ip && r.m === c.m)) out.push({ code: 'O', p: c.ip, m: c.m, ifn, nh: ip2n(nh), ad: 110 }); }
  return out;
}
function lookup(L, d, dst) { let b = null; for (const r of L.c.rt[d.name] || []) if (netOf(dst, r.m) === r.p && (!b || lenOf(r.m) > lenOf(b.m))) b = r; return b; }

// ================================================================ listes d'accès
/* entrée : { seq, act, pr, s, d, so, do, est, icmp, log } ou { seq, rem }. Adresse : 'any' ou [adresse, masque générique].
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

// ================================================================ acheminement paquet par paquet
function owners(L, s, ip) { return s.ends.filter(e => { const o = L.D[e.d]; if (!o) return false; if (o.kind === 'host') return o.ip === ip; return L.c.up[e.d + '|' + e.i] && o.ifs[e.i].ip === ip; }); }
function walk(L, from, p, count) {
  let at = from, inIf = null; const hops = [], fail = (why, x) => Object.assign({ ok: false, at, why, hops }, x);
  const send = (seg, nh) => { if (!seg) return 'nolink'; const o = owners(L, seg, nh).filter(z => z.d !== at); if (!o.length) return 'noarp'; at = o[0].d; inIf = o[0].i; return null; };
  for (let n = 0; n < 20; n++) {
    const node = L.D[at];
    if (node.kind === 'host') { if (at !== from || n) return node.ip === p.d ? { ok: true, at, hops: hops.concat({ n: at, ip: p.d }) } : fail('nohost'); const nh = same(node.ip, p.d, node.mask) ? p.d : node.gw; if (nh == null) return fail('nogw'); const f = send(segOf(L, at, 'eth0'), nh); if (f) return fail(f); continue; }
    const i = inIf && node.ifs[inIf]; if (i) { if (!agOk(L, node, i.agIn, p, count)) return fail('acl', { acl: i.agIn, by: i.ip, unr: i.unr }); hops.push({ n: at, ip: i.ip }); }
    if (Object.entries(node.ifs).some(([k, z]) => z.ip === p.d && L.c.up[at + '|' + k])) return { ok: true, at, hops, local: true, inIf };
    const r = lookup(L, node, p.d); if (!r) return fail('noroute', { by: i ? i.ip : null, unr: true }); const o = node.ifs[r.ifn];
    // une liste en sortie ne filtre pas les paquets créés par le routeur lui-même
    if (i && !agOk(L, node, o.agOut, p, count)) return fail('acl', { acl: o.agOut, by: i.ip, unr: i.unr }); const f = send(segOf(L, at, r.ifn), r.nh != null ? r.nh : p.d); if (f) return fail(f, { by: i ? i.ip : null, unr: true });
  }
  return fail('ttl');
}
const srcIp = (L, dn, dst) => { const d = L.D[dn]; if (d.kind === 'host') return d.ip; const r = lookup(L, d, dst); return r ? d.ifs[r.ifn].ip : null; };
// un seul paquet, sans réponse : syslog en UDP, notification SNMP
function one(L, from, p) { const s = p.s != null ? p.s : srcIp(L, from, p.d); if (s == null) return { ok: false }; const q = Object.assign({ sp: 50514, ty: 8 }, p, { s }); return Object.assign(walk(L, from, q, true), { p: q }); }
/* aller puis retour, sans regarder le service. o = { pr, dp, sp, src, rsp : port source de la réponse } */
function trip(L, from, dst, o = {}) {
  const pr = o.pr || 'icmp', cnt = o.count !== false, src = o.src != null ? o.src : srcIp(L, from, dst); if (src == null) return { ok: false, why: 'noroute', hops: [], way: 'aller' };
  const sp = o.sp || 49152 + hash(from + dst + (o.dp || '')) % 9000, p = { pr, s: src, d: dst, sp: pr === 'icmp' ? 0 : sp, dp: pr === 'icmp' ? 0 : o.dp, ty: 8, ack: false }, a = walk(L, from, p, cnt); a.src = src; if (!a.ok) return Object.assign(a, { way: 'aller' });
  if (pr !== 'icmp') { const s = service(L, a.at, pr, o.dp, src, cnt); if (s !== true) return Object.assign(a, { ok: false, why: s, way: 'aller' }); }
  const b = walk(L, a.at, { pr, s: dst, d: src, sp: o.rsp || p.dp, dp: p.sp, ty: 0, ack: pr === 'tcp' }, cnt); if (!b.ok || b.at !== from) return { ok: false, way: 'retour', why: b.ok ? 'mismatch' : b.why, acl: b.acl, hops: a.hops, at: a.at, src, unr: false };
  return { ok: true, hops: a.hops, at: a.at, local: !!a.local, src };
}
const flow = (L, from, dst, o) => trip(L, from, typeof dst === 'string' ? ip2n(dst) : dst, o);
// un équipement répond-il sur ce port ? true, ou 'closed' (refus immédiat)
function service(L, at, pr, dp, src, count) {
  const d = L.D[at]; if (d.kind === 'host') return d.svc.includes(pr + '/' + dp) ? true : 'closed'; if (pr === 'udp') return dp === 161 ? (snmpOn(d) ? true : 'closed') : dp === 123 ? synced(L, d) : 'closed';
  if (dp === 80) return d.http ? true : 'closed'; if (dp === d.sport && d.https) return true; if (dp === 830) return d.nc ? true : 'closed'; if (dp !== 22 && dp !== 23) return 'closed'; if (dp === 22 && !d.rsa) return 'closed';
  const v = freeVty(d); if (v < 0) return 'closed'; const l = d.vty[v]; if (!tinOk(l, dp === 22 ? 'ssh' : 'telnet')) return 'closed'; return l.acl && aclEval(L, d, l.acl, { pr: 'tcp', s: src, d: 0, sp: 40000, dp }, count) === false ? 'closed' : true;
}
const tinOk = (l, k) => l.tin === 'all' || (l.tin || '').split(' ').includes(k);
const freeVty = d => d.vty.findIndex((_, i) => !d.busy.some(b => b.v === i));

// ================================================================ SSH : algorithmes communs, clé d'hôte
const ALG = {
  kex: { t: 'kex', n: 'key exchange method', ios: 'curve25519-sha256,curve25519-sha256@libssh.org,ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,diffie-hellman-group14-sha256,diffie-hellman-group16-sha512', old: 'diffie-hellman-group14-sha1', cli: 'mlkem768x25519-sha256,sntrup761x25519-sha512,curve25519-sha256,ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,diffie-hellman-group16-sha512,diffie-hellman-group14-sha256' },
  hostkey: { t: 'hostkey', n: 'host key type', ios: 'rsa-sha2-512,rsa-sha2-256', old: 'ssh-rsa', cli: 'ssh-ed25519,ecdsa-sha2-nistp256,rsa-sha2-512,rsa-sha2-256' },
  encryption: { t: 'cipher', n: 'cipher', ios: 'chacha20-poly1305@openssh.com,aes128-gcm@openssh.com,aes256-gcm@openssh.com,aes128-gcm,aes256-gcm,aes128-ctr,aes192-ctr,aes256-ctr', old: 'aes128-cbc,aes256-cbc,3des-cbc', cli: 'chacha20-poly1305@openssh.com,aes128-gcm@openssh.com,aes256-gcm@openssh.com,aes128-ctr,aes192-ctr,aes256-ctr' },
  mac: { t: 'hmac', n: 'MAC', ios: 'hmac-sha2-256-etm@openssh.com,hmac-sha2-512-etm@openssh.com,hmac-sha2-256,hmac-sha2-512', old: 'hmac-sha1', cli: 'hmac-sha2-256-etm@openssh.com,hmac-sha2-512-etm@openssh.com,hmac-sha2-256,hmac-sha2-512,hmac-sha1' },
};
const algOf = (d, k) => d.alg[k] || ALG[k].ios.split(',');
// premier réglage sans algorithme commun avec un client OpenSSH 10, ou null
function algClash(d) { for (const k of ['kex', 'hostkey', 'encryption', 'mac']) { const s = algOf(d, k), c = ALG[k].cli.split(','); if (!s.some(x => c.includes(x))) return { k, offer: s.join(',') }; } return null; }
const hostKey = d => d.name + '#' + d.rsaN;

// ================================================================ connexion à une ligne
const pwOk = (sec, pw) => !!sec && sec.pw === pw;
const asksUser = (d, l) => d.aaa.nm ? d.aaa.login : l.login === 'local';
/* o = { d, kind: 'con' | 'ssh' | 'telnet', v, user, pw, from, src } ; rend { ok, priv, nopw } */
function login(L, o) {
  const d = L.D[o.d], con = o.kind === 'con', l = con ? d.con : d.vty[o.v], u = d.users[o.user]; let ok = false, priv = l.priv, nopw = false;
  if (d.aaa.nm) { ok = !!u && pwOk(u.sec, o.pw); if (ok && d.aaa.exec && !con) priv = Math.max(priv, u.priv); }
  else if (l.login === 'none') ok = true; else if (l.login === 'local' || o.kind === 'ssh') { ok = l.login === 'local' && !!u && pwOk(u.sec, o.pw); if (ok) priv = Math.max(priv, u.priv); } else { nopw = !l.pw; ok = pwOk(l.pw, o.pw); }
  const src = o.src == null ? null : n2ip(o.src); if (!ok && !nopw) emit(L, d.name, `%SEC_LOGIN-4-LOGIN_FAILED: Login failed [user: ${o.user || ''}] [Source: ${src || 'LOCAL'}] [localport: ${con ? 0 : o.kind === 'ssh' ? 22 : 23}] [Reason: Login Authentication Failed] at ${longDate(L, d)}`);
  ev(L, 'login', { d: o.d, kind: o.kind, user: o.user || '', from: o.from || null, ok, priv, v: o.v == null ? -1 : o.v }); return { ok, priv, nopw, exec: l.exec };
}
const enableOk = (d, S, pw) => { const e = d.en.s || d.en.p; return e ? (pw == null ? 'ASK' : pwOk(e, pw) ? 'PASS' : 'FAIL') : S.line === 'con' ? 'PASS' : 'NOPW'; };
/* négociation SSH complète depuis un poste : { ok, r, d, v } ou { err } ; le poste connaît les clés d'hôte déjà vues */
function sshOpen(L, from, ip) {
  const H = L.D[from], a = n2ip(ip), r = flow(L, from, ip, { pr: 'tcp', dp: 22 }), d = L.D[r.at]; if (!r.ok || !isDev(d)) return { r, d }; const dbg = x => { if (d.dbg['ip ssh']) emit(L, d.name, x, true); };
  dbg('SSH0: starting SSH control process'); dbg('SSH0: sent protocol version id SSH-2.0-Cisco-1.25'); dbg('SSH0: protocol version id is - SSH-2.0-OpenSSH_10.0p2 Debian-7'); const c = algClash(d);
  if (c) { const z = ALG[c.k]; emit(L, d.name, `%SSH-3-NO_MATCH: No matching ${z.t} found: client ${z.cli} server ${c.offer}`); dbg('SSH0: Session disconnected - error 0x00'); return { r, d, err: `Unable to negotiate with ${a} port 22: no matching ${z.n} found. Their offer: ${c.offer}`, k: c.k }; }
  dbg('SSH2 0: MAC compared for #3 :ok'); const known = H.known[a], K = hostKey(d); if (known && known !== K) { const fp = 'SHA256:' + rnd64(K, 43).replace(/[./]/g, 'k'); return { r, d, err: `@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nIT IS POSSIBLE THAT SOMEONE IS DOING SOMETHING NASTY!\nSomeone could be eavesdropping on you right now (man-in-the-middle attack)!\nIt is also possible that a host key has just been changed.\nThe fingerprint for the RSA key sent by the remote host is\n${fp}.\nPlease contact your system administrator.\nHost key for ${a} has changed and you have requested strict checking.\nHost key verification failed.`, k: 'known' }; }
  let note = ''; if (!known) { H.known[a] = K; note = `Warning: Permanently added '${a}' (RSA) to the list of known hosts.\n`; } return { ok: true, r, d, v: freeVty(d), note };
}

// ================================================================ HTTPS : le certificat présenté, vu par un client à l'heure
function certOf(L, d) { if (d.tp && d.tps[d.tp]) return Object.assign({ tp: d.tp }, d.tps[d.tp]); const id = 1000000000 + hash(d.mac) % 3000000000; return { tp: 'TP-self-signed-' + id, cn: 'IOS-Self-Signed-Certificate-' + id, iss: 'IOS-Self-Signed-Certificate-' + id, self: true, san: [], from: d.selfAt == null ? T0 - 40 * 86400000 : d.selfAt, to: Date.UTC(2036, 11, 31) }; }
/* q = { from, host, ip, port, tls, k: ignorer le certificat, user, pw } : { code } ou { err } */
function web(L, q) {
  const port = q.port || (q.tls ? 443 : 80), f = flow(L, q.from, q.ip, { pr: 'tcp', dp: port }); if (!f.ok) return { f }; const d = L.D[f.at]; if (!isDev(d)) return { f, code: 200, host: f.at }; const o = { f, d }, now = trueMs(L); if (port !== 80 && !q.tls) return Object.assign(o, { code: 400 });
  if (q.tls) { const c = o.cert = certOf(L, d); if (!q.k) o.bad = c.self ? 'SSL certificate problem: self-signed certificate' : now > c.to ? 'SSL certificate problem: certificate has expired' : now < c.from ? 'SSL certificate problem: certificate is not yet valid' : ![c.cn, ...c.san].includes(q.host) ? `SSL: no alternative certificate subject name matches target host name '${q.host}'` : null; if (o.bad) return o; }
  if (d.hacl && aclEval(L, d, d.hacl, { pr: 'tcp', s: f.src, d: 0, dp: port }, true) === false) { o.code = 403; return o; } const u = d.users[q.user];
  const good = d.hauth === 'local' ? !!u && pwOk(u.sec, q.pw) && u.priv === 15 : pwOk(d.en.s || d.en.p, q.pw); o.code = good ? 200 : 401; return o;
}

// ================================================================ transferts de fichiers
const used = d => Object.values(d.fs).reduce((a, f) => a + f.sz, 0) + 6211764224, free = d => Math.max(0, d.cap - used(d));
const flog = (L, H, x) => { H.flog.push([hostTime(L), x]); if (H.flog.length > 40) H.flog.shift(); };
/* téléchargement ou envoi depuis un équipement. o = { pr: 'tftp' | 'ftp' | 'scp', ip, file, up, u, p, sz, id }
   rend { ok, f: fichier, via, secs } ou { err: motif entre parenthèses, tftp: message du serveur } */
function remote(L, dn, o) {
  const d = L.D[dn], src = ifIp(d, o.pr === 'tftp' ? d.tftpSrc : o.pr === 'ftp' ? d.ftp.src : d.sshSrc), r = lookup(L, d, o.ip), via = r ? r.ifn : null, H0 = owner(L, o.ip), D = (k, x) => { if (d.dbg[k]) emit(L, dn, x, true); }, ko = (why, x) => Object.assign({ err: why, via, src }, x); let f;
  if (o.pr === 'tftp') {
    // la demande part vers le port 69, les données reviennent d'un autre port, choisi par le serveur
    D('ip tftp events', `TFTP: Looking for ${o.file} from ${n2ip(o.ip)}`); f = trip(L, dn, o.ip, { pr: 'udp', dp: 69, src, rsp: 50211 }); if (f.at && H0 && f.way === 'retour') flog(L, H0, `in.tftpd[812]: ${o.up ? 'WRQ' : 'RRQ'} from ${n2ip(f.src)} filename ${o.file}`); if (!f.ok) { D('ip tftp events', 'TFTP: Timeout, retransmitting'); return ko('Timed out', { way: f.way, why: f.why }); }
  } else if (o.pr === 'ftp') {
    f = trip(L, dn, o.ip, { pr: 'tcp', dp: 21, src }); if (!f.ok) return ko('Timed out', { way: f.way, why: f.why }); const H = L.D[f.at]; D('ip ftp', `FTP: 220 (vsFTPd 3.0.5)`); D('ip ftp', `FTP: ---> USER ${o.u}`); D('ip ftp', 'FTP: 331 Please specify the password.'); D('ip ftp', 'FTP: ---> PASS ********'); const good = (H.ftpUsers || {})[o.u] === o.p; flog(L, H, `[pid 2121] [${o.u}] ${good ? 'OK' : 'FAIL'} LOGIN: Client "${n2ip(f.src)}"`);
    if (!good) { D('ip ftp', 'FTP: 530 Login incorrect.'); return ko('Incorrect Login/Password'); } D('ip ftp', 'FTP: 230 Login successful.'); D('ip ftp', d.ftp.act ? 'FTP: ---> PORT' : 'FTP: ---> PASV');
    const g = d.ftp.act ? back(L, f.at, f.src, 20, 50840) : trip(L, dn, o.ip, { pr: 'tcp', dp: 21, sp: 50841, src, rsp: 49800 }); if (!g.ok) { D('ip ftp', 'FTP: data connection timed out'); return ko('Timed out', { data: true }); }
  } else { f = trip(L, dn, o.ip, { pr: 'tcp', dp: 22, src }); if (!f.ok) return ko('Timed out', { why: f.why }); const H = L.D[f.at]; if (!H.ssh || H.ssh[o.u] !== o.p) return ko('Undefined error', { auth: true }); }
  // un fichier peut être abîmé dans le seul dossier TFTP : { tftp: { sz, md5 } }
  const H = L.D[f.at], dir = H.fs, y = H.fs[o.file], x = o.pr === 'tftp' && y && y.tftp ? y.tftp : y, me = n2ip(f.src); if (o.pr === 'tftp') flog(L, H, `in.tftpd[812]: ${o.up ? 'WRQ' : 'RRQ'} from ${me} filename ${o.file}`);
  if (o.up) { if (o.pr === 'tftp' && !H.tftpUp) { flog(L, H, 'in.tftpd[812]: sending NAK (1, File not found) to ' + me); return ko('Undefined error', { tftp: 'TFTP: error code 1 received - File not found' }); } dir[o.file] = { sz: o.sz, md5: md5of(o.id), t: L.t }; flog(L, H, o.pr === 'ftp' ? `[pid 2121] [${o.u}] OK UPLOAD: Client "${me}", "/${o.file}", ${o.sz} bytes` : `${o.pr} : ${o.file} reçu de ${me}`); return { ok: true, f: dir[o.file], via, src, secs: secsOf(o.pr, o.sz) }; }
  if (!x || (x.no || '').includes(o.pr)) { if (o.pr === 'tftp') flog(L, H, 'in.tftpd[812]: sending NAK (1, File not found) to ' + me); return ko('No such file or directory'); }
  if (o.pr === 'ftp') flog(L, H, `[pid 2121] [${o.u}] OK DOWNLOAD: Client "${me}", "/${o.file}", ${x.sz} bytes`); return { ok: true, f: x, via, src, secs: secsOf(o.pr, x.sz) };
}
const owner = (L, ip) => Object.values(L.D).find(d => d.kind === 'host' && d.ip === ip);
// connexion de données FTP active : ouverte par le serveur, depuis son port 20
function back(L, from, dst, sp, dp) { const a = walk(L, from, { pr: 'tcp', s: L.D[from].ip, d: dst, sp, dp, ty: 0, ack: false }, true); return a; }
const secsOf = (pr, sz) => Math.max(0.2, sz / (pr === 'tftp' ? 1650000 : pr === 'ftp' ? 11800000 : 9400000));

// ================================================================ agent SNMP
const OID = [['sysDescr', '1.3.6.1.2.1.1.1'], ['sysUpTimeInstance', '1.3.6.1.2.1.1.3'], ['sysContact', '1.3.6.1.2.1.1.4'], ['sysName', '1.3.6.1.2.1.1.5'], ['sysLocation', '1.3.6.1.2.1.1.6'], ['ifDescr', '1.3.6.1.2.1.2.2.1.2'], ['ifAdminStatus', '1.3.6.1.2.1.2.2.1.7'], ['ifOperStatus', '1.3.6.1.2.1.2.2.1.8'], ['ifHCInOctets', '1.3.6.1.2.1.31.1.1.1.6'], ['ifHCOutOctets', '1.3.6.1.2.1.31.1.1.1.10'], ['cpmCPUTotal5minRev', '1.3.6.1.4.1.9.9.109.1.1.1.1.8']];
const TREE = { iso: '1', internet: '1.3.6.1', 'mib-2': '1.3.6.1.2.1', system: '1.3.6.1.2.1.1', interfaces: '1.3.6.1.2.1.2', ifMIB: '1.3.6.1.2.1.31', ifEntry: '1.3.6.1.2.1.2.2.1', cisco: '1.3.6.1.4.1.9', enterprises: '1.3.6.1.4.1' };
const under = (o, root) => o === root || o.startsWith(root + '.');
const oidOf = s => { const a = String(s || '').replace(/^.*::/, '').replace(/^\./, ''), m = a.match(/^([a-zA-Z][\w-]*?)((?:\.\d+)*)$/); if (!m) return /^[\d.]+$/.test(a) ? a : null; const n = m[1] === 'sysUpTime' ? 'sysUpTimeInstance' : m[1], x = OID.find(z => z[0] === n), r = x ? x[1] : TREE[n]; return r ? r + m[2] : null; };
function inView(d, vn, oid) { const v = d.snmp.views[vn]; if (!v) return false; let b = null; for (const e of v) { const r = TREE[e.o] || oidOf(e.o) || e.o; if (under(oid, r) && (!b || r.length > b.r.length)) b = { r, inc: e.inc }; } return !!b && b.inc; }
const cpuOf = d => { const n = Object.keys(d.dbg).length, w = d.dbg['ip packet'] && !d.dbg['ip packet'].acl; return Math.min(99, 6 + hash(d.name) % 4 + n * 3 + (w ? 58 : 0) + (n && d.lg.on && d.lg.con === 7 ? 24 : 0)); };
function mibRows(L, d) {
  const o = [], I = Object.keys(d.ifs).sort(ifSort), add = (n, x, ty, v) => o.push({ n, o: OID.find(z => z[0] === n)[1] + '.' + x, x, ty, v }), up = upSec(L);
  add('sysDescr', 0, 'STRING', `Cisco IOS Software [Dublin], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.12.4, RELEASE SOFTWARE (fc5)`); add('sysUpTimeInstance', 0, 'Timeticks', `(${up * 100}) ${Math.floor(up / 86400)} days, ${hms(up % 86400)}.00`); add('sysContact', 0, 'STRING', d.snmp.con); add('sysName', 0, 'STRING', d.host + (d.dom ? '.' + d.dom : '')); add('sysLocation', 0, 'STRING', d.snmp.loc);
  I.forEach((n, k) => add('ifDescr', k + 1, 'STRING', longIf(n))); I.forEach((n, k) => add('ifOperStatus', k + 1, 'INTEGER', L.c.up[d.name + '|' + n] ? 'up(1)' : 'down(2)')); I.forEach((n, k) => { const w = L.c.up[d.name + '|' + n] && !/^Lo/.test(n) ? 1 : 0; add('ifHCInOctets', k + 1, 'Counter64', w * Math.floor((up + hash(n) % 9000) * (48000 + hash(d.name + n) % 90000))); }); I.forEach((n, k) => { const w = L.c.up[d.name + '|' + n] && !/^Lo/.test(n) ? 1 : 0; add('ifHCOutOctets', k + 1, 'Counter64', w * Math.floor((up + hash(n) % 7000) * (31000 + hash(n + d.name) % 90000))); }); add('cpmCPUTotal5minRev', 1, 'Gauge32', cpuOf(d)); return o;
}
const snmpOn = d => Object.keys(d.snmp.comm).length > 0 || Object.keys(d.snmp.groups).length > 0;
const LV = { noauth: 0, noAuthNoPriv: 0, auth: 1, authNoPriv: 1, priv: 2, authPriv: 2 };
const userOk = (d, h) => { const u = d.snmp.users[h.name], g = u && d.snmp.groups[u.g]; return !!u && u.eng === d.snmp.eng && !!g && LV[h.lvl || 'noauth'] >= LV[g.lvl] && (LV[h.lvl || 'noauth'] < 1 || !!u.auth) && (LV[h.lvl || 'noauth'] < 2 || !!u.priv); };
// rapports d'erreur SNMPv3 : le dernier nombre de l'OID usmStats donne la cause (RFC 3414)
const USM = { lvl: 1, time: 2, user: 3, engine: 4, digest: 5, decrypt: 6 };
/* q = { from, ip, ver, comm, user, lvl, ap, ak, xp, xk, eng, oid, walk } : mêmes contrôles que l'agent, dans le même ordre */
function snmpQ(L, q) {
  const tool = q.walk ? 'snmpwalk' : 'snmpget', S = L.D[q.from], w = flow(L, q.from, q.ip, { pr: 'udp', sp: 50161, dp: 161 }), T = L.D[w.at], none = why => ({ err: `Timeout: No Response from ${n2ip(q.ip)}.`, why });
  if (!w.ok && !(w.way === 'retour') || !isDev(T) || !snmpOn(T)) return none(w.why || 'off'); const s = T.snmp, src = { pr: 'udp', s: S.ip, d: q.ip, dp: 161 }, D = x => { if (T.dbg['snmp packets']) emit(L, T.name, x, true); }; let view = null; s.st.in++;
  D(`SNMP: Packet received via UDP from ${n2ip(S.ip)} on ${longIf((walk(L, q.from, Object.assign({ sp: 50161, ty: 8 }, src)).inIf) || 'Gi0/0/0')}`); if (!w.ok) return none('retour');
  const rep = (k, e) => { D('SNMP: Report, reqid 0, errstat 0, erridx 0 '); D(` internet.6.3.15.1.1.${USM[k]}.0 = ${1 + s.st.in % 7}`); return { err: e, why: k, d: T.name }; }, bad = () => { emit(L, T.name, `%SNMP-3-AUTHFAIL: Authentication failure for SNMP req from host ${n2ip(S.ip)}`); trap(L, T.name, 'snmp authentication', `authAddr = ${n2ip(S.ip)}`); };
  if (q.ver !== '3') { const c = s.comm[q.comm]; if (!c) { s.st.unk++; bad(); return none('comm'); } if (c.acl && aclEval(L, T, c.acl, src, true) === false) { bad(); return none('acl'); } view = c.view || 'v1default'; }
  else {
    if (q.eng && q.eng.toUpperCase() !== s.eng) { D('SrDoSnmp: authentication failure, Unknown Engine ID'); return rep('engine', `${tool}: Unknown engine ID`); } const u = s.users[q.user]; if (!u || u.eng !== s.eng) return rep('user', `${tool}: Unknown user name`);
    const g = s.groups[u.g], l = LV[q.lvl]; if (l === undefined) return { err: 'Invalid security level specified after -l flag: ' + q.lvl }; if (l > (u.priv ? 2 : u.auth ? 1 : 0)) return rep('lvl', `${tool}: Unsupported security level`); if (l && (u.auth !== q.ap || u.ak !== q.ak)) { D('SrParseV3SnmpMessage: digest mismatch'); return rep('digest', `${tool}: Authentication failure (incorrect password, community or key)`); }
    if (l > 1 && (u.priv !== q.xp || u.pk !== q.xk)) return none('decrypt'); if (!g || (g.acl && aclEval(L, T, g.acl, src, true) === false)) { bad(); return none('acl'); } if (l < LV[g.lvl]) return { err: 'Error in packet.\nReason: authorizationError (access denied to that object)', why: 'group' }; view = g.read || 'v1default';
  }
  const o = oidOf(q.oid); if (!o) return { err: `${q.oid}: Unknown Object Identifier (Sub-id not found: (top) -> ${q.oid})` }; D(`SNMP: ${q.walk ? 'Get-next' : 'Get'} request, reqid ${hash('r' + s.st.in) % 99999}, errstat 0, erridx 0 `); D(` ${o.replace(/^1\.3\.6\.1\.2\.1\.1\./, 'system.')} = NULL TYPE/VALUE `); const M = x => /^(sys)/.test(x.n) ? (x.n === 'sysUpTimeInstance' ? 'DISMAN-EVENT-MIB::' : 'SNMPv2-MIB::') : /^cpm/.test(x.n) ? 'CISCO-PROCESS-MIB::' : 'IF-MIB::', F = x => `${M(x)}${x.n}${x.n === 'sysUpTimeInstance' ? '' : '.' + x.x} = ${x.ty}: ${x.v}`;
  const R = mibRows(L, T).filter(x => q.walk ? under(x.o, o) : x.o === o), V = R.filter(x => inView(T, view, x.o)); D('SNMP: Response, reqid ' + hash('r' + s.st.in) % 99999 + ', errstat 0, erridx 0 '); if (!V.length) return { ok: false, d: T.name, why: R.length ? 'view' : 'oid', err: `${String(q.oid).replace(/^.*::/, '')} = No Such ${R.length || q.walk ? 'Object available on this agent at this OID' : 'Instance currently exists at this OID'}` }; return { ok: true, d: T.name, rows: V.map(F) };
}

// ================================================================ telemetry : abonnements configurés, récepteurs, collecteur
const XP = { '/process-cpu-ios-xe-oper:cpu-usage/cpu-utilization/five-seconds': ['five-seconds', d => cpuOf(d)], '/interfaces-ios-xe-oper:interfaces/interface/statistics': ['in-octets', (d, L) => mibRows(L, d).filter(r => r.n === 'ifHCInOctets').reduce((a, r) => a + r.v, 0)], '/memory-ios-xe-oper:memory-statistics/memory-statistic': ['used-memory', d => 318000000 + hash(d.name) % 9000000] };
/* état d'un abonnement : { valid, why, rcv: [{ name, ip, port, pr, st, ex, ok }] }. « Valid » juge la demande, « Connected » le transport,
   et seules les données reçues prouvent le chemin XPath. */
function telemetry(L, d) {
  const o = {}; for (const [id, s] of Object.entries(d.sub)) {
    const why = !s.stream ? 'Stream not supported' : !s.xp ? 'filter' : !s.upd ? 'update' : s.enc !== 'encode-kvgpb' ? 'encoding' : '', valid = d.nc && !why, R = s.leg.map(r => Object.assign({ name: `${r.pr}://${n2ip(r.ip)}:${r.port}` }, r)).concat(s.rn ? [Object.assign({ name: s.rn }, d.rcv[s.rn] || { none: true })] : []);
    o[id] = { valid, why, rcv: R.map(r => { let st = 'Disconnected', ex = '', ok = false; const src = s.src; if (!valid) ex = d.nc ? 'Subscription invalid' : ''; else if (r.none || r.ip == null || !r.pr) ex = 'Receiver invalid'; else if (src != null && !Object.entries(d.ifs).some(([k, i]) => i.ip === src && L.c.up[d.name + '|' + k])) st = 'Connecting'; else { const f = trip(L, d.name, r.ip, { pr: 'tcp', dp: r.port, src: src == null ? undefined : src, count: false }), T = L.D[f.at]; ok = f.ok && T.kind === 'host' && !!T.grpc && T.grpc.port === r.port && T.grpc.pr === r.pr; st = ok ? 'Connected' : 'Connecting'; } return Object.assign({}, r, { st, ex, ok, src: src != null ? src : srcIp(L, d.name, r.ip || 0) }); }) };
  } return o;
}
// ce que le collecteur a reçu depuis le dernier passage
function feed(L) {
  for (const d of devsOf(L)) for (const [id, t] of Object.entries(L.c.tel[d.name] || {})) for (const r of t.rcv) { if (!r.ok) continue; const T = owner(L, r.ip), x = XP[d.sub[id].xp]; if (!T || !x) continue; const last = T.mets.filter(m => m.d === d.name && m.id === id).pop(); if (last && L.t - last.t < Math.max(5, (d.sub[id].upd.n || 1000) / 100)) continue; T.mets.push({ t: L.t, at: hostTime(L), d: d.name, h: d.host, id, src: n2ip(r.src), xp: d.sub[id].xp, k: x[0], v: x[1](d, L) }); if (T.mets.length > 60) T.mets.shift(); }
}

// ================================================================ debugs : conditions et trafic de fond
/* sans condition, tout s'affiche ; avec des conditions, un événement doit en satisfaire au moins une */
const condOk = (d, ifn, ips) => !d.cond.length || d.cond.some(c => { const y = c.k === 'if' ? c.v === ifn : ips.includes(c.v); if (y) c.n = (c.n || 0) + 1; return y; });
function chatter(L, d) {
  const B = d.dbg; if (B['ip ospf hello']) for (const [n, i] of Object.entries(d.ifs).sort((a, b) => ifSort(a[0], b[0]))) {
    if (!L.c.up[d.name + '|' + n] || /^Lo/.test(n) || i.ip == null) continue; const h = s => emit(L, d.name, `OSPF-1 HELLO ${n}: ${s}`, true); if (condOk(d, n, [i.ip])) h(`Send hello to 224.0.0.5 area 0 from ${n2ip(i.ip)}`);
    for (const z of L.c.nb.filter(x => x.d === d.name && x.i === n && x.seen)) { const O = L.D[z.o], j = O.ifs[z.oi]; if (!condOk(d, n, [j.ip])) continue; h(`Rcv hello from ${n2ip(rid(O))} area 0 ${n2ip(j.ip)}`); if (!z.up) { h(`Mismatched hello parameters from ${n2ip(j.ip)}`); h(`Dead R ${helloOf(j) * 4} C ${helloOf(i) * 4}, Hello R ${helloOf(j)} C ${helloOf(i)} Mask R ${n2ip(j.mask)} C ${n2ip(i.mask)}`); } }
  }
  if (B['ip packet']) { const A = B['ip packet'].acl, pk = []; for (const z of L.c.nb.filter(x => x.d === d.name && x.seen)) pk.push({ pr: 'ospf', s: L.D[z.o].ifs[z.oi].ip, d: ip2n('224.0.0.5'), i: z.i, len: 100 }); for (const h of Object.values(L.D)) if (h.kind === 'host' && h.name !== 'pc-thomas') { const w = walk(L, h.name, { pr: 'tcp', s: h.ip, d: rid(d), sp: 51022, dp: 22, ty: 8, ack: true }); if (w.ok && w.inIf) pk.push({ pr: 'tcp', s: h.ip, d: rid(d), sp: 51022, dp: 22, ty: 8, ack: true, i: w.inIf, len: 52 }); } for (const p of pk) if ((!A || aclEval(L, d, A, p) === true) && condOk(d, p.i, [p.s])) emit(L, d.name, `IP: s=${n2ip(p.s)} (${longIf(p.i)}), d=${n2ip(p.d)}, len ${p.len}, rcvd 3`, true); }
}
function tick(L, ms) {
  const t0 = L.t; L.t += Math.min(5000, ms || 1000) / 1000; if (Math.floor(L.t / 10) === Math.floor(t0 / 10)) return false; for (const d of devsOf(L)) { if (Object.keys(d.dbg).length) chatter(L, d); } compute(L); feed(L); return true;
}

// ================================================================ lecture seule pour les objectifs, exports
const api = {
  D: (L, n) => L.D[n], ip2n, n2ip, isDev, synced: (L, n) => synced(L, L.D[n]), now: (L, n) => devMs(L, L.D[n]) - trueMs(L), zone: (L, n) => zone(L.D[n], devMs(L, L.D[n])),
  // essais sur une copie : ni compteur, ni journal, ni verrou touché
  try: (L, f) => { const k = [L.D, L.c, L.quiet, L.R, L.ev, L.st, L.lt, L.sn, L.t]; L.D = clone(L.D); L.st = clone(L.st); L.quiet = true; L.R = {}; L.ev = L.ev.slice(); L.c = Object.assign({}, L.c, { ntp: Object.assign({}, L.c.ntp) }); try { compute(L); return f(L); } finally { [L.D, L.c, L.quiet, L.R, L.ev, L.st, L.lt, L.sn, L.t] = k; } },
  what: (L, m, f) => api.try(L, M => { m(M); compute(M); return f(M); }),
  flow: (L, from, ip, pr, dp, src) => api.try(L, M => flow(M, from, ip, { pr: pr || 'icmp', dp, src: src ? ip2n(src) : null })),
  // connexion SSH de bout en bout sur la ligne v demandée (les lignes d'avant sont occupées) ; o = { v, kind, known }
  ssh: (L, from, dev, user, pw, o = {}) => api.try(L, M => { const d = M.D[dev], ip = o.ip ? ip2n(o.ip) : mgmt(d); if (o.v != null) d.busy = Array.from({ length: o.v }, (_, v) => ({ v })); if (o.known) M.D[from].known = {}; if (o.kind === 'telnet') { const r = flow(M, from, ip, { pr: 'tcp', dp: 23 }); return r.ok ? Object.assign(login(M, { d: dev, kind: 'telnet', v: freeVty(d), user, pw, from, src: r.src })) : { ok: false, net: r.why }; } const s = sshOpen(M, from, ip); if (!s.ok) return { ok: false, net: s.k || s.r.why || 'autre' }; return login(M, { d: dev, kind: 'ssh', v: s.v, user, pw, from, src: s.r.src }); }),
  web: (L, q) => api.try(L, M => web(M, Object.assign({}, q, { ip: ip2n(L.names[q.host]) }))), snmp: (L, q) => api.try(L, M => snmpQ(M, Object.assign({ from: 'mon01', oid: 'sysName.0', ver: '3' }, q, { ip: ip2n(q.ip) }))),
  get: (L, dev, o) => api.try(L, M => remote(M, dev, Object.assign({}, o, { ip: ip2n(o.ip) }))), nb: (L, dev, i) => L.c.nb.some(n => n.d === dev && (!i || n.i === i) && n.up),
  // le message « line », émis maintenant, arrive-t-il au serveur, et avec quel texte ?
  syslog: (L, dev, line, host = 'mon01') => api.try(L, M => { const H = M.D[host], n = H.inbox.length; H.inbox.length = 0; emit(M, dev, line); return H.inbox.length ? H.inbox[H.inbox.length - 1] : null; }), trap: (L, dev, kind) => api.try(L, M => { const H = M.D.mon01; H.traps.length = 0; trap(M, dev, kind, ''); return H.traps[0] || null; }),
  tel: (L, dev, id) => (L.c.tel[dev] || {})[id] || null, ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), acl: (L, dev, name, p) => aclEval(L, L.D[dev], name, Object.assign({ pr: 'tcp', sp: 50000, dp: 0, ty: 8 }, p, { s: ip2n(p.s), d: ip2n(p.d || '0.0.0.0') })), vtys: (L, dev, f) => L.D[dev].vty.every(f), saved: (L, ...n) => n.every(x => L.D[x].saved), quiet: (L, ...n) => n.every(x => !Object.keys(L.D[x].dbg).length && !L.D[x].cond.length),
};
const mgmt = d => { const i = d.ifs.Lo0 && d.ifs.Lo0.ip != null ? d.ifs.Lo0 : d.ifs.Vl99 || Object.values(d.ifs).find(x => x.ip != null); return i.ip; };
Object.assign(X, { HW, HOSTS, createLab, snapshot, restore, tick, compute, feed, api, emit, trap, ev, flow, trip, walk, lookup, segOf, aclEval, aceFor, agOk, ifState, ifUp, mkIf, mkLine, devsOf, isDev, mgmt, keepStart, login, enableOk, asksUser, sshOpen, web, certOf, remote, owner, used, free, md5of, secsOf, freeVty, tinOk, srcIp, ifIp,
  ALG, algOf, algClash, hostKey, mkSecret, fromHash, hashPw, enc7, dec7, rnd64, PORTN, PRN, ICMPT, portTxt, TCPN, UDPN, wcOk, fmtClock, longDate, dateTxt, devMs, trueMs, synced, zone, mark, hostT, hostTime, hour, upSec, upTxt, chatter, condOk, cpuOf, snmpQ, snmpOn, userOk, oidOf, TREE, LV, USM, XP, LVL, MON, DAY, rid, helloOf, T0,
  ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, cidr, normIf, longIf, ifSort, hms, pad, lpad, two, clone, hash });
})(typeof window !== 'undefined' ? window : globalThis);

// ======================================================================================================================
// Sorties « show » et configuration en texte : cette partie ne fait que lire l'état.
// ======================================================================================================================
(function (G) {
'use strict';
const X = G.EMG, { n2ip, lenOf, netOf, maskOf, longIf, ifSort, ifState, pad, lpad, two, hash, hms, enc7, portTxt, LVL, fmtClock } = X;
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
show.ospfNb = (L, d) => { const l = L.c.nb.filter(n => n.d === d.name && n.up); return l.length ? ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'].concat(l.map(n => { const o = L.D[n.o]; return `${pad(n2ip(X.rid(o)), 16)}${lpad(0, 3)}   FULL/  -        00:00:${two(31 + hash(n.o) % 8)}    ${pad(n2ip(o.ifs[n.oi].ip), 16)}${longIf(n.i)}`; })).join('\n') : ''; };

// ================================================================ listes d'accès
const adTxt = a => a === 'any' ? 'any' : a[1] === 0 ? 'host ' + n2ip(a[0]) : `${n2ip(a[0])} ${n2ip(a[1])}`;
const opTxt = (pr, o) => !o ? '' : o[0] === 'range' ? ` range ${portTxt(pr, o[1])} ${portTxt(pr, o[2])}` : ` ${o[0]} ${portTxt(pr, o[1])}`;
const aceTxt = X.aceTxt = (e, std, sh) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act}${sh && e.act === 'deny' ? '  ' : ' '}${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : sh ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : adTxt(e.s)}${e.log ? ' log' : ''}`
  : `${e.act} ${e.pr} ${adTxt(e.s)}${opTxt(e.pr, e.so)} ${adTxt(e.d)}${opTxt(e.pr, e.do)}${e.icmp ? ' ' + e.icmp : ''}${e.est ? ' established' : ''}${e.log ? ' log' : ''}`;
show.acl = (L, d, only) => Object.entries(d.acl).filter(([n]) => !only || n === only).map(([n, a]) => [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, a.std, true)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`)).join('\n')).join('\n');

// ================================================================ lignes et sessions
const sess = (L, d, S) => { const o = d.busy.map(b => { const me = S.line === 'vty' && S.v === b.v; return { tty: b.v + 2, line: 'vty ' + b.v, user: b.u, from: b.from, idle: me ? '00:00:00' : b.idle || '00:00:12', me }; }); o.unshift({ tty: 0, line: 'con 0', user: S.line === 'con' ? S.user : '', from: '', idle: '00:00:00', me: S.line === 'con' }); return o; };
show.users = (L, d, a, S) => ['    Line       User       Host(s)              Idle       Location'].concat(sess(L, d, S).filter(x => x.me || x.line !== 'con 0').map(x => `${x.me ? '*' : ' '}${lpad(x.tty, 3)} ${pad(x.line, 11)}${pad(x.user, 11)}${pad('idle', 21)}${pad(x.idle, 9)}  ${x.from}`), '', '  Interface    User               Mode         Idle     Peer Address').join('\n');
show.line = (L, d, a, S) => { const u = sess(L, d, S), row = (n, t, l, ac) => { const x = u.find(z => z.tty === n && (n || z.me)); return `${x ? '*' : ' '}${lpad(n, 6)} ${t}                 -    ${lpad(l.acl ? l.acl.slice(0, 6) : '-', 6)}    -${lpad(x ? 3 : 0, 7)}       0     0/0       -`; }; return ['   Tty Typ     Tx/Rx    A Modem  Roty AccO AccI   Uses   Noise  Overruns   Int'].concat(row(0, 'CTY         ', d.con), row(1, 'AUX   9600/9600', {}).replace('9600   ', '9600'), ...d.vty.map((l, i) => row(i + 2, 'VTY         ', l))).join('\n'); };
show.lineOne = (L, d, S, v) => { const l = v == null ? d.con : d.vty[v], n = v == null ? 0 : v + 2; return ['   Tty Typ     Tx/Rx    A Modem  Roty AccO AccI   Uses   Noise  Overruns   Int', v == null ? `*     0 CTY                          -    -      -    -        3       0     0/0       -` : `${lpad(n, 7)} VTY                          -    -      -    ${lpad(l.acl ? l.acl : '-', 5)}      0       0     0/0       -`, '', `Line ${n}, Location: "", Type: ""`, 'Length: 24 lines, Width: 80 columns', ...(v == null ? [`Baud rate (TX/RX) is ${l.speed}/${l.speed}, no parity, 1 stopbits, 8 databits`] : []), `Status: ${l.exec ? 'PSI Enabled, Ready, Active' : 'No Exit Banner'}`, 'Timeouts:      Idle EXEC    Idle Session   Modem Answer  Session   Dispatch', `               ${l.tmo[0] || l.tmo[1] ? hms(l.tmo[0] * 60 + l.tmo[1]) : 'never   '}        never                        none     not set`, ...(l.exec ? [] : ['EXEC is disabled on this line.']), ...(v == null ? [] : [`Allowed input transports are ${l.tin === 'all' ? 'lapb-ta mop pad telnet rlogin ssh' : l.tin}.`]), `Privilege level is ${l.priv}.`].join('\n'); };
const wrapA = (t, l) => `${t}:${l.join(',')}`;
show.ssh = d => d.rsa ? [`SSH Enabled - version ${d.sshv === 2 ? '2.0' : '1.99'}`, 'Authentication methods:publickey,keyboard-interactive,password', wrapA('Hostkey Algorithms', X.algOf(d, 'hostkey')), wrapA('Encryption Algorithms', X.algOf(d, 'encryption')), wrapA('MAC Algorithms', X.algOf(d, 'mac')), wrapA('KEX Algorithms', X.algOf(d, 'kex')), 'Authentication timeout: 120 secs; Authentication retries: 3', 'Minimum expected Diffie Hellman key size : 2048 bits', `IOS Keys in SECSH format(ssh-rsa, base64 encoded): ${d.host}.${d.dom}`, `Modulus Size : ${d.rsa} bits`, 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQ' + X.rnd64(X.hostKey(d), 34)].join('\n') : 'SSH Disabled - version 2.0\n%Please create RSA keys to enable SSH (and of atleast 2048 bits for SSH v2).';
show.sshSess = d => { const l = d.busy.filter(b => b.u != null); return l.length ? ['Connection Version Mode Encryption  Hmac         State                 Username', ...l.flatMap(b => ['IN ', 'OUT'].map(w => `${pad(b.v, 11)}2.0     ${w}  aes256-ctr  hmac-sha2-256 Session started       ${b.u}`)), '%No SSHv1 server connections running.'].join('\n') : '%No SSHv2 server connections running.\n%No SSHv1 server connections running.'; };

// ================================================================ HTTP et certificats
show.https = (L, d) => [`HTTP secure server status: ${d.https ? 'Enabled' : 'Disabled'}`, `HTTP secure server port: ${d.sport}`, 'HTTP secure server ciphersuite:  rsa-aes-cbc-sha2 rsa-aes-gcm-sha2', '        dhe-aes-cbc-sha2 dhe-aes-gcm-sha2 ecdhe-rsa-aes-cbc-sha2', '        ecdhe-rsa-aes-gcm-sha2 ecdhe-ecdsa-aes-gcm-sha2 tls13-aes128-gcm-sha256', '        tls13-aes256-gcm-sha384 tls13-chacha20-poly1305-sha256', 'HTTP secure server TLS version:  TLSv1.3 TLSv1.2', 'HTTP secure server client authentication: Disabled', `HTTP secure server trustpoint: ${d.tp || (d.https ? X.certOf(L, d).tp : '')}`, 'HTTP secure server peer validation trustpoint: ', 'HTTP secure server ECDHE curve: secp256r1', 'HTTP secure server active session modules: ALL'].join('\n');
show.http = (L, d) => [`HTTP server status: ${d.http ? 'Enabled' : 'Disabled'}`, 'HTTP server port: 80', `HTTP server authentication method: ${d.hauth}`, 'HTTP server auth-retry 0 time-window 0', 'HTTP server digest algorithm: md5', 'HTTP server access class: 0', `HTTP server IPv4 access class: ${d.hacl || 'None'}`, 'HTTP server IPv6 access class: None', 'HTTP server base path: ', 'HTTP File Upload status: Disabled', 'Maximum number of concurrent server connections allowed: 300', 'Server idle time-out: 180 seconds', 'Server life time-out: 180 seconds', 'Maximum number of requests allowed on a connection: 25', 'HTTP server active session modules: ALL', 'HTTP secure server capability: Present', show.https(L, d)].join('\n');
const certs = (L, d) => Object.entries(d.tps).map(([n, c]) => Object.assign({ tp: n }, c)).concat(d.https && !d.tp ? [X.certOf(L, d)] : []);
show.certs = (L, d, a) => certs(L, d).filter(c => !a.n || c.tp === a.n).map(c => [c.self ? 'Router Self-Signed Certificate' : 'Certificate', '  Status: Available', `  Certificate Serial Number (hex): ${c.self ? '01' : (hash(c.tp) % 0xffffff).toString(16).toUpperCase().padStart(6, '0')}`, '  Certificate Usage: General Purpose', '  Issuer: ', `    cn=${c.iss}`, '  Subject:', `    Name: ${c.cn}`, `    cn=${c.cn}`, '  Validity Date: ', `    start date: ${X.dateTxt(d, c.from, { nd: true })}`, `    end   date: ${X.dateTxt(d, c.to, { nd: true })}`, `  Associated Trustpoints: ${c.tp} `].join('\n')).join('\n\n');
show.tps = (L, d) => certs(L, d).map(c => [`Trustpoint ${c.tp}:`, '    Subject Name: ', `    cn=${c.iss}`, '          Serial Number (hex): 01', ...(c.self ? ['    Persistent self-signed certificate trust point', `    Using key label ${c.tp}`] : ['    Certificate configured.'])].join('\n')).join('\n\n\n');

// ================================================================ fichiers
show.dir = (L, d) => ['Directory of bootflash:/', '', ...Object.entries(d.fs).map(([n, f], k) => { const z = new Date(X.T0 + (f.t || 0) * 1000); return `${lpad(12 + k * 7, 6)}  -rw-  ${lpad(f.sz, 15)}  ${X.MON[z.getUTCMonth()]} ${z.getUTCDate()} ${z.getUTCFullYear()} ${X.hour(z)} +00:00  ${n}`; }), '', `${d.cap} bytes total (${X.free(d)} bytes free)`].join('\n');
show.fsys = (L, d) => ['File Systems:', '', '       Size(b)       Free(b)      Type  Flags  Prefixes', '             -             -    opaque     rw   system:', '             -             -    opaque     rw   tmpsys:', `*  ${lpad(d.cap, 11)} ${lpad(X.free(d), 13)}      disk     rw   bootflash: flash:`, '             -             -    opaque     rw   null:', '             -             -   network     rw   tftp:', '      33554432      33528410     nvram     rw   nvram:', '             -             -   network     rw   ftp:', '             -             -   network     rw   http:', '             -             -   network     rw   scp:', '             -             -   network     rw   sftp:', '             -             -   network     rw   https:'].join('\n');

// ================================================================ horloge et NTP
show.clockDet = (L, d) => { const s = d.clk.sum, c = [fmtClock(L, d), `Time source is ${X.synced(L, d) ? 'NTP' : d.clk.set ? 'user configuration' : 'hardware calendar'}`]; return s ? c.concat(s.eu ? ['Summer time starts 02:00:00 CET Sun Mar 28 2027'.replace('CET', d.clk.tz), `Summer time ends 03:00:00 ${s.n} Sun Oct 31 2027`] : [`Summer time starts 02:00:00 ${d.clk.tz} Sun Mar 14 2027`, `Summer time ends 02:00:00 ${s.n} Sun Nov 7 2027`]).join('\n') : c.join('\n'); };
show.ntpSt = (L, d) => { const y = X.synced(L, d); return y ? [`Clock is synchronized, stratum 3, reference is ${n2ip(d.ntp[0])}    `, 'nominal freq is 250.0000 Hz, actual freq is 249.9987 Hz, precision is 2**10', 'clock offset is 0.4120 msec, root delay is 4.11 msec', 'root dispersion is 18.02 msec, peer dispersion is 2.30 msec', `loopfilter state is 'CTRL' (Normal Controlled Loop), drift is 0.000005110 s/s`, 'system poll interval is 64, last update was 21 sec ago.'].join('\n') : ['Clock is unsynchronized, stratum 16, no reference clock', 'nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**10', 'clock offset is 0.0000 msec, root delay is 0.00 msec', `loopfilter state is 'FSET' (Drift set from file), drift is 0.000000000 s/s`, 'system poll interval is 64, never updated.'].join('\n'); };
show.ntpAs = (L, d) => d.ntp.length ? ['', '  address         ref clock       st   when   poll reach  delay  offset   disp', ...d.ntp.map(ip => X.synced(L, d) ? `*~${pad(n2ip(ip), 16)}145.238.203.14   2     21     64   377  1.104   0.412  2.301` : ` ~${pad(n2ip(ip), 16)}.INIT.          16      -     64     0  0.000   0.000 15937.`), ' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured'].join('\n') : '';

// ================================================================ journaux et debugs
const lv = n => n == null ? 'disabled' : 'level ' + LVL[n];
show.log = (L, d) => {
  const g = d.lg, o = [`Syslog logging: ${g.on ? 'enabled' : 'disabled'} (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)`, '', 'No Active Message Discriminator.', '', 'No Inactive Message Discriminator.', '', ''], nb = d.nlog, l = (t, v) => o.push(`    ${t}${lv(v)}${v == null ? '' : `, ${nb} messages logged, xml disabled,`}`, ...(v == null ? [] : ['                    filtering disabled']));
  l('Console logging: ', g.con); l('Monitor logging: ', g.mon); l('Buffer logging:  ', g.buf); o.push('    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    Persistent logging: disabled', '', 'No active filter modules.', '', `    Trap logging: ${lv(g.trap)}, ${nb} message lines logged`);
  for (const h of g.hosts) o.push(`        Logging to ${n2ip(h.ip)}  (${h.tr || 'udp'} port ${h.port || 514}, audit disabled,`, '              link up),', `              ${h.n || 0} message lines logged, `, '              0 message lines rate-limited, ', '              0 message lines dropped-by-MD, ', `              xml disabled, sequence number ${g.seq ? 'enabled' : 'disabled'}`, '              filtering disabled');
  if (g.src) o.push('        Logging Source-Interface:       VRF Name:', '        ' + longIf(g.src)); o.push('', `Log Buffer (${g.size} bytes):`, ''); return o.concat(g.buf == null ? [] : d.log).join('\n');
};
const DN = { 'ip packet': b => ['Generic IP:', `  IP packet debugging is on${b.acl ? ` for access list ${b.acl}` : ''}`], 'ip ospf hello': () => ['OSPF:', '  OSPF hello debugging is on'], 'snmp packets': () => ['SNMP:', '  SNMP packet debugging is on'], 'ip ssh': () => ['SSH:', '  Incoming SSH debugging is on'], 'ip tftp events': () => ['TFTP:', '  TFTP Event debugging is on'], 'ip ftp': () => ['FTP:', '  FTP transactions debugging is on'], 'ip scp': () => ['SSH:', '  Incoming SCP debugging is on'] };
show.cond = d => d.cond.length ? d.cond.map(c => `Condition ${c.id}: ${c.k === 'if' ? 'interface ' + c.v : 'ip ' + n2ip(c.v)} (${c.n ? 1 : 0} flags triggered)${c.n && c.k === 'if' ? `\n        Flags: ${c.v}` : ''}`).join('\n') : '% No conditions found';
show.debug = d => { const by = {}; for (const [k, b] of Object.entries(d.dbg)) { const [h, x] = DN[k](b); (by[h] ||= []).push(x); } return ['IOSXE Conditional Debug Configs:', '', 'Conditional Debug Global State: Stop', '', '', 'IOSXE Packet Tracing Configs:', '', ''].concat(Object.entries(by).map(([h, l]) => [h, ...l].join('\n')), d.cond.length ? ['', show.cond(d)] : []).join('\n'); };
show.cpu = (L, d) => { const c = X.cpuOf(d); return [`CPU utilization for five seconds: ${c}%/${Math.min(2, c)}%; one minute: ${Math.max(5, c - 3)}%; five minutes: ${Math.max(5, c - 9)}%`, ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process ', ...(c > 40 ? [` 117      ${lpad(Math.floor(L.t * 9), 6)}       84211        871 ${lpad((c * 0.61).toFixed(2), 5)}% 48.11% 21.05%   0 IP Input         `, ` 195      ${lpad(Math.floor(L.t * 4), 6)}       62077        402 ${lpad((c * 0.22).toFixed(2), 5)}% 14.90%  7.33%   0 Logger           `] : []), `  88       21544      301122         71  0.87%  0.55%  0.51%   0 IOSXE-RP Punt Se `, ` 302        9120       88120        103  0.15%  0.11%  0.10%   0 SNMP ENGINE      `].join('\n'); };

// ================================================================ SNMP
const PRV = { aes128: 'AES128', aes192: 'AES192', aes256: 'AES256', '3des': '3DES', des: 'DES' };
show.snmp = (L, d) => { const s = d.snmp; if (!X.snmpOn(d)) return '%SNMP agent not enabled'; return [`Chassis: ${d.sn}`, ...(s.con ? ['Contact: ' + s.con] : []), ...(s.loc ? ['Location: ' + s.loc] : []), `${s.st.in} SNMP packets input`, `    ${s.st.ver} Bad SNMP version errors`, `    ${s.st.unk} Unknown community name`, '    0 Illegal operation for community name supplied', '    0 Encoding errors', `    ${s.st.in * 3} Number of requested variables`, '    0 Number of altered variables', '    0 Input queue packet drops (Maximum queue size 1000)', `${s.st.in + s.st.trap} SNMP packets output`, '    0 Too big errors (Maximum packet size 1500)', `    ${s.st.trap} Trap PDUs`, 'Packets currently in SNMP process input queue: 0', 'SNMP global trap: ' + (s.traps.length ? 'enabled' : 'disabled'), '', `SNMP logging: ${s.hosts.length ? 'enabled' : 'disabled'}`, ...s.hosts.map(h => `    Logging to ${n2ip(h.ip)}.${h.port || 162}, 0/10, ${h.n || 0} sent, 0 dropped.`)].join('\n'); };
show.snmpUser = d => Object.entries(d.snmp.users).map(([n, u]) => [`User name: ${n}`, `Engine ID: ${u.eng}`, `storage-type: nonvolatile\t active${u.acl ? `\taccess-list: ${u.acl}` : ''}`, `Authentication Protocol: ${u.auth ? u.auth.toUpperCase() : 'None'}`, `Privacy Protocol: ${u.priv ? PRV[u.priv] : 'None'}`, `Group-name: ${u.g}`].join('\n')).join('\n\n');
show.snmpEng = d => `Local SNMP engineID: ${d.snmp.eng}\nRemote Engine ID          IP-addr    Port`;
const gline = (n, model, r, w, no, acl) => [`${pad('groupname: ' + n, 43)}security model:${model} `, `${pad('contextname: <no context specified>', 44)}storage-type: nonvolatile`, `${pad('readview : ' + (r || '<no readview specified>'), 44)}writeview: ${w || '<no writeview specified>'}        `, `notifyview: ${no || '<no notifyview specified>'}       `, `row status: active${acl ? `\taccess-list: ${acl}` : ''}`].join('\n');
show.snmpGroup = d => Object.entries(d.snmp.comm).flatMap(([n, c]) => ['v1', 'v2c'].map(v => gline(n, v, c.view || 'v1default', c.rw ? c.view || 'v1default' : null, null, c.acl))).concat(Object.entries(d.snmp.groups).map(([n, g]) => gline(n, `v3 ${g.lvl}`, g.read || 'v1default', g.write, d.snmp.hosts.some(h => h.ver === '3' && (d.snmp.users[h.name] || {}).g === n) ? '*tv.FFFFFFFF.FFFFFFFF.FFFFFFFF.F' : null, g.acl))).join('\n\n');
show.snmpHost = d => d.snmp.hosts.map(h => `Notification host: ${n2ip(h.ip)}\tudp-port: ${h.port || 162}\ttype: ${h.inf ? 'inform' : 'trap'}\nuser: ${h.name}\tsecurity model: v${h.ver}${h.ver === '3' ? ' ' + h.lvl : ''}`).join('\n\n');
show.snmpView = d => Object.entries(d.snmp.views).flatMap(([n, v]) => v.map(e => `${n} ${e.o} - ${e.inc ? 'included' : 'excluded'} ${n === 'v1default' ? 'permanent' : 'nonvolatile'} active`)).join('\n');
show.snmpComm = d => Object.entries(d.snmp.comm).map(([n, c]) => `\nCommunity name: ${n}\nCommunity Index: ${n}\nCommunity SecurityName: ${n}\nstorage-type: nonvolatile        active${c.acl ? `\taccess-list: ${c.acl}` : ''}\n`).join('\n');

// ================================================================ telemetry
const upd = s => !s.upd ? ['    Update Trigger: not specified', '    <none>'] : s.upd.k === 'periodic' ? ['    Update Trigger: periodic', `    Period: ${s.upd.n}`] : ['    Update Trigger: on-change', '    Synch on start: Yes', '    Dampening period: 0'];
const usDate = (L, d) => { const ms = X.devMs(L, d), t = new Date(ms + X.zone(d, ms).o * 60000); return `${two(t.getUTCMonth() + 1)}/${two(t.getUTCDate())}/${two(t.getUTCFullYear() % 100)} ${X.hour(t)}`; };
show.telAll = (L, d) => { const l = Object.entries(d.sub); return ['Telemetry subscription brief', '', 'ID               Type        State       Filter type', '--------------------------------------------------------', ...l.map(([id, s]) => `${pad(id, 17)}Configured  ${pad(L.c.tel[d.name][id].valid ? 'Valid' : 'Invalid', 12)}${s.xp ? 'xpath' : 'not specified'}`)].join('\n'); };
show.telDet = (L, d, id) => { const s = d.sub[id], t = L.c.tel[d.name][id]; if (!s) return ''; return ['Telemetry subscription detail:', '', `  Subscription ID: ${id}`, '  Type: Configured', `  State: ${t.valid ? 'Valid' : 'Invalid'}`, `  Stream: ${s.stream || 'NETCONF'}`, '  Filter:', `    Filter type: ${s.xp ? 'xpath' : 'not specified'}`, s.xp ? `    XPath: ${s.xp}` : '    <none>', '  Update policy:', ...upd(s), `  Encoding: ${s.enc || 'encode-xml'}`, '  Source VRF:', `  Source Address: ${s.src != null ? n2ip(s.src) : ''}`, `  Notes: ${d.nc && /^Stream/.test(t.why) ? t.why : ''}`, '', ...(s.leg.length ? ['  Legacy Receivers:', '    Address                                    Port     Protocol         Protocol Profile', '    -----------------------------------------------------------------------------------------', ...s.leg.map(r => `    ${pad(n2ip(r.ip), 43)}${pad(r.port, 9)}${r.pr}`)] : []), ...(s.rn ? ['  Named Receivers:', '    Name                              Last State Change  State                 Explanation', '    ---------------------------------------------------------------------------------------------------------', ...t.rcv.filter(r => r.name === s.rn).map(r => `    ${pad(r.name, 34)}${usDate(L, d)}  ${pad(r.st, 22)}${r.ex}`)] : [])].join('\n'); };
show.telRcv = (L, d, id) => { const t = L.c.tel[d.name][id]; if (!t) return ''; return ['Telemetry subscription receivers detail:', ...t.rcv.map(r => ['', `  Subscription ID: ${id}`, ...(d.sub[id].rn === r.name ? [`  Name: ${r.name}`] : [`  Address: ${n2ip(r.ip)}`, `  Port: ${r.port}`, `  Protocol: ${r.pr}`, '  Profile: ']), `  Connection: ${r.ok ? hash(id) % 40 : 65535}`, `  State: ${r.st}`, `  Explanation: ${r.ex}`].join('\n'))].join('\n'); };
show.telConn = (L, d) => { const l = Object.values(L.c.tel[d.name]).flatMap(t => t.rcv).filter(r => r.st !== 'Disconnected'), seen = new Set(); return ['Telemetry connections', '', 'Index Peer Address               Port  VRF Source Address             State      State Description', '----- -------------------------- ----- --- -------------------------- ---------- --------------------', ...l.filter(r => { const k = r.ip + ':' + r.port; if (seen.has(k)) return false; seen.add(k); return true; }).map((r, k) => `${lpad(7080 + k * 2, 5)} ${pad(n2ip(r.ip), 26)} ${lpad(r.port, 5)} 0   ${pad(r.src ? n2ip(r.src) : '0.0.0.0', 26)} ${pad(r.ok ? 'Active' : 'Connecting', 10)} Connection created for protocol ${r.pr}`)].join('\n'); };
show.telRec = (L, d) => ['  Telemetry receivers', '', '  Name                              Type        Profile               State       Explanation', '  --------------------------------------------------------------------------------------------------------------------------------------------', ...Object.entries(d.rcv).map(([n, r]) => `  ${pad(n, 34)}${pad('protocol', 34)}${r.ip != null && r.pr ? 'Valid' : 'Invalid'}`)].join('\n');
show.yang = (L, d) => ['confd', 'nesd', 'syncfd', 'ncsshd', 'dmiauthd', 'nginx', 'ndbmand', 'pubd', 'gnmib'].map(p => `${pad(p, 17)}: ${(p === 'nginx' ? d.https || d.http : p !== 'gnmib' && d.nc) ? 'Running' : 'Not Running'}`).join('\n');

// ================================================================ divers
show.version = (L, d) => ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.12.4, RELEASE SOFTWARE (fc5)`, '', `${d.host} uptime is 6 weeks, 3 days, 10 minutes`, 'System returned to ROM by reload', `System image file is "bootflash:${Object.keys(d.fs)[0] || 'packages.conf'}"`, '', `cisco ${d.model} processor with 8 GB of physical memory.`, `Processor board ID ${d.sn}`, '', 'Configuration register is 0x2102'].join('\n');

// ================================================================ show running-config
const spw = (d, p) => p.t === 0 && d.spe ? `7 ${enc7(p.pw, hash(d.host + p.pw) % 15)}` : p.t === 0 ? p.pw : p.t === 7 ? `7 ${enc7(p.pw, hash(d.host + p.pw) % 15)}` : `${p.t} ${p.h}`;
X.runIf = (L, d, n) => {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc); if (d.kind === 'sw' && !/^(Vl|Lo)/.test(n) && !i.l2) o.push(' no switchport');
  if (i.ip != null) o.push(` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}`); else if (!i.l2) o.push(' no ip address'); if (i.agIn) o.push(` ip access-group ${i.agIn} in`); if (i.agOut) o.push(` ip access-group ${i.agOut} out`); if (!i.unr) o.push(' no ip unreachables'); if (i.hello) o.push(' ip ospf hello-interval ' + i.hello); if (i.shut) o.push(' shutdown'); return o.join('\n');
};
function lineCfg(d, l, con) {
  const o = [` exec-timeout ${l.tmo[0]} ${l.tmo[1]}`]; if (l.priv !== 1) o.push(' privilege level ' + l.priv); if (l.pw) o.push(' password ' + spw(d, l.pw)); if (l.sync) o.push(' logging synchronous'); if (l.acl) o.push(` access-class ${l.acl} in${l.vrf ? ' vrf-also' : ''}`); if (!l.exec) o.push(' no exec');
  if (!d.aaa.nm) { if (l.login === 'local') o.push(' login local'); else if (l.login === 'line') o.push(' login'); else if (!con) o.push(' no login'); } if (con) { if (l.speed !== 9600) o.push(' speed ' + l.speed); o.push(' stopbits 1'); } else o.push(' transport input ' + l.tin); return o;
}
const tsL = (k, f) => !f.on ? `no service timestamps ${k}` : f.up ? `service timestamps ${k} uptime` : `service timestamps ${k} datetime${f.msec ? ' msec' : ''}${f.local ? ' localtime' : ''}${f.tz ? ' show-timezone' : ''}${f.year ? ' year' : ''}`;
X.runCfg = (L, dn) => {
  const d = L.D[dn], g = d.lg, s = d.snmp, o = [], b = (...x) => { if (x.length) o.push(...x, '!'); };
  b('version 17.12', tsL('debug', d.ts.debug), tsL('log', d.ts.log), ...(d.spe ? ['service password-encryption'] : []), ...(g.seq ? ['service sequence-numbers'] : [])); b('hostname ' + d.host); if (d.boot) b('boot-start-marker', 'boot system flash:' + d.boot, 'boot-end-marker');
  b(...(g.on ? [] : ['no logging on']), ...(g.buf == null ? ['no logging buffered'] : g.size !== 102400 || g.buf !== 7 ? [`logging buffered ${g.size}${g.buf !== 7 ? ' ' + LVL[g.buf] : ''}`] : []), ...(g.con == null ? ['no logging console'] : g.con !== 7 ? ['logging console ' + LVL[g.con]] : []), ...(g.mon == null ? ['no logging monitor'] : g.mon !== 7 ? ['logging monitor ' + LVL[g.mon]] : [])); if (d.en.s || d.en.p) b(...(d.en.s ? [`enable secret ${d.en.s.t} ${d.en.s.h}`] : []), ...(d.en.p ? ['enable password ' + spw(d, d.en.p)] : []));
  b(d.aaa.nm ? 'aaa new-model' : 'no aaa new-model', ...(d.aaa.login ? ['aaa authentication login default local'] : []), ...(d.aaa.exec ? ['aaa authorization exec default local'] : [])); const z = d.clk; b(...(z.tz !== 'UTC' || z.h ? [`clock timezone ${z.tz} ${z.h} ${z.m}`] : []), ...(z.sum ? [`clock summer-time ${z.sum.n} recurring${z.sum.eu ? ' last Sun Mar 2:00 last Sun Oct 3:00' : ''}`] : []));
  if (d.dom) b('ip domain name ' + d.dom); for (const [n, c] of Object.entries(d.tps)) b(`crypto pki trustpoint ${n}`, ' enrollment terminal pem', ` subjemg-name CN=${c.cn}`, ' revocation-check none'); b(...Object.entries(d.users).map(([n, u]) => `username ${n}${u.priv !== 1 ? ' privilege ' + u.priv : ''}${u.sec ? (u.sec.t === 0 || u.sec.t === 7 ? ' password ' + (u.sec.t === 0 && !d.spe ? '0 ' : '') : ' secret ') + spw(d, u.sec) : ''}`));
  for (const i of Object.keys(d.ifs).sort(ifSort)) b(X.runIf(L, d, i)); if (d.extra) b(...d.extra.split('\n'));
  b(`${d.http ? '' : 'no '}ip http server`, ...(d.hacl ? ['ip http access-class ipv4 ' + d.hacl] : []), ...(d.hauth !== 'enable' ? ['ip http authentication ' + d.hauth] : []), `${d.https ? '' : 'no '}ip http secure-server`, ...(d.sport !== 443 ? ['ip http secure-port ' + d.sport] : []), ...(d.tp ? ['ip http secure-trustpoint ' + d.tp] : []), ...(d.ftp.act ? ['no ip ftp passive'] : []), ...(d.ftp.src ? ['ip ftp source-interface ' + longIf(d.ftp.src)] : []), ...(d.ftp.u ? ['ip ftp username ' + d.ftp.u] : []), ...(d.ftp.p ? ['ip ftp password ' + spw(d, { t: 0, pw: d.ftp.p })] : []), ...(d.tftpSrc ? ['ip tftp source-interface ' + longIf(d.tftpSrc)] : []), ...(d.tftpBs ? ['ip tftp blocksize ' + d.tftpBs] : []),
    ...d.routes.map(r => `ip route ${n2ip(r.p)} ${n2ip(r.m)} ${n2ip(r.nh)}`), ...(d.sshSrc ? ['ip ssh source-interface ' + longIf(d.sshSrc)] : []), 'ip ssh version 2', ...Object.entries(d.alg).map(([k, l]) => `ip ssh server algorithm ${k} ${l.join(' ')}`), ...(d.scp ? ['ip scp server enable'] : []));
  for (const [k, a] of Object.entries(d.acl)) b(`ip access-list ${a.std ? 'standard' : 'extended'} ${k}`, ...a.ent.map(e => ` ${e.seq} ${X.aceTxt(e, a.std)}`));
  b(...(g.trap == null ? ['no logging trap'] : g.trap !== 6 ? ['logging trap ' + LVL[g.trap]] : []), ...(g.orig ? ['logging origin-id ' + g.orig] : []), ...(g.src ? ['logging source-interface ' + longIf(g.src)] : []), ...g.hosts.map(h => `logging host ${n2ip(h.ip)}${h.tr || h.port ? ` transport ${h.tr || 'udp'} port ${h.port || 514}` : ''}`));
  b(...Object.entries(s.groups).map(([n, x]) => `snmp-server group ${n} v3 ${x.lvl}${x.read ? ' read ' + x.read : ''}${x.write ? ' write ' + x.write : ''}${x.acl ? ' access ' + x.acl : ''}`), ...Object.entries(s.views).filter(([n]) => n !== 'v1default').flatMap(([n, v]) => v.map(e => `snmp-server view ${n} ${e.o} ${e.inc ? 'included' : 'excluded'}`)), ...Object.entries(s.comm).map(([n, x]) => `snmp-server community ${n}${x.view ? ' view ' + x.view : ''} ${x.rw ? 'RW' : 'RO'}${x.acl ? ' ' + x.acl : ''}`), ...(s.src ? ['snmp-server trap-source ' + longIf(s.src)] : []), ...(s.persist ? ['snmp-server ifindex persist'] : []), ...(s.loc ? ['snmp-server location ' + s.loc] : []), ...(s.con ? ['snmp-server contact ' + s.con] : []), ...s.traps.map(t => 'snmp-server enable traps ' + t), ...s.hosts.map(h => `snmp-server host ${n2ip(h.ip)} ${h.inf ? 'informs ' : ''}version ${h.ver}${h.ver === '3' ? ' ' + h.lvl : ''} ${h.name}${h.port ? ' udp-port ' + h.port : ''} `));
  if (d.banner) b(`banner login ^C${d.banner}^C`); o.push('line con 0', ...lineCfg(d, d.con, true)); let k = 0; const T = d.vty.map(l => lineCfg(d, l).join('\n')); for (let v = 1; v <= 16; v++) if (v === 16 || v === 5 || T[v] !== T[k]) { o.push(`line vty ${k}${v - 1 > k ? ' ' + (v - 1) : ''}`, T[k]); k = v; } o.push('!');
  b(...(d.ntpSrc ? ['ntp source ' + longIf(d.ntpSrc)] : []), ...d.ntp.map(ip => 'ntp server ' + n2ip(ip)));
  for (const [id, x] of Object.entries(d.sub)) b('telemetry ietf subscription ' + id, ...(x.enc ? [' encoding ' + x.enc] : []), ...(x.xp ? [' filter xpath ' + x.xp] : []), ...(x.src != null ? [' source-address ' + n2ip(x.src)] : []), ...(x.stream ? [' stream ' + x.stream] : []), ...(x.upd ? [` update-policy ${x.upd.k}${x.upd.n ? ' ' + x.upd.n : ''}`] : []), ...x.leg.map(r => ` receiver ip address ${n2ip(r.ip)} ${r.port} protocol ${r.pr}`), ...(x.rn ? [' receiver-type protocol', ' receiver name ' + x.rn] : []));
  for (const [n, r] of Object.entries(d.rcv)) b('telemetry receiver protocol ' + n, ...(r.ip != null ? [` host ip-address ${n2ip(r.ip)} ${r.port}`] : []), ...(r.pr ? [' protocol ' + r.pr] : [])); if (d.nc) b('netconf-yang'); o.push('end'); return o.join('\n');
};
})(typeof window !== 'undefined' ? window : globalThis);
