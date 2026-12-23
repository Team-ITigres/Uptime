/* Uptime — cours ENCSVC (ENCOR 3.3.a à 3.3.c) : services IP sur IOS XE 17.12, modèle sans DOM.
   L'état persistant (configuration, table NAT, horloges) vit dans L.D ; compute(L) en dérive L.c :
   interfaces, objets suivis, IP SLA, élections HSRP et VRRP (écoute mutuelle, authentification, versions,
   préemption), acheminement paquet par paquet avec ACL et NAT, choix de la source NTP (strate, clés,
   groupes d'accès, sources fausses) et élection du grandmaster PTP. Les sorties « show » en fin de fichier
   ne lisent que cet état ; la grammaire des commandes est dans engine.js. */
(function (G) {
'use strict';
const X = G.SVC = {};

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
const hms = s => { s = Math.max(0, Math.floor(s)); return s < 86400 ? [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':') : s < 604800 ? `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h` : `${s / 604800 | 0}w${(s % 604800) / 86400 | 0}d`; };
const clone = o => JSON.parse(JSON.stringify(o));

// ================================================================ matériel et postes d'Aurora
const RT = 'C8300-1N1S-4T2X', SW = 'C9300-24T';
const RTP = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3'];
const SWP = [...Array.from({ length: 6 }, (_, k) => 'Gi1/0/' + (k + 1)), 'Te1/1/1', 'Te1/1/2'];
const HW = {
  'rt-siege01': { kind: 'rt', model: RT, mac: '6c8b.d3f0.1100', sn: 'FDO2651M0A1', ports: RTP },
  'rt-siege02': { kind: 'rt', model: RT, mac: '6c8b.d3f0.1200', sn: 'FDO2651M0A7', ports: RTP },
  'rt-stade01': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.2100', sn: 'FGL2614L1K2', ports: RTP },
  'rt-stade02': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.2200', sn: 'FGL2614L1K9', ports: RTP },
  'sw-coeur01': { kind: 'sw', model: SW, mac: '7c21.0e4a.c100', sn: 'FOC2540L0C1', ports: SWP },
  'sw-coeur02': { kind: 'sw', model: SW, mac: '7c21.0e4a.c200', sn: 'FOC2540L0C2', ports: SWP },
  'sw-regie01': { kind: 'sw', model: SW, mac: '7c21.0e4b.0100', sn: 'FOC2602L0R1', ports: SWP },
  'sw-regie02': { kind: 'sw', model: SW, mac: '7c21.0e4b.0200', sn: 'FOC2602L0R2', ports: SWP },
};
const HOSTS = {
  'adm-ql01': { mac: 'bc:24:11:5e:7a:01', role: 'poste d\'administration de Quentin' },
  'pc-thomas': { mac: 'f4:a8:0d:31:5e:07', role: 'portable de Thomas' },
  'pc-accueil': { mac: 'bc:24:11:70:0a:03', role: 'PC de l\'accueil' },
  'pc-compta01': { mac: 'bc:24:11:70:0b:11', role: 'PC de la comptabilité' },
  'web01': { mac: 'bc:24:11:a1:00:80', role: 'serveur web de la billetterie' },
  'srv-app01': { mac: 'bc:24:11:a1:00:90', role: 'serveur d\'échanges partenaires' },
  'srv-ntp01': { mac: 'bc:24:11:a1:01:23', role: 'serveur de temps 1 (chrony)' },
  'srv-ntp02': { mac: 'bc:24:11:a1:01:24', role: 'serveur de temps 2 (chrony)' },
  'nas-video': { mac: '00:11:32:9c:04:15', role: 'NAS de la vidéo' },
  'borne-n01': { mac: '00:04:f2:b1:40:01', role: 'borne de contrôle d\'accès' },
  'gm-regie': { mac: '00:0c:ec:0a:21:01', role: 'horloge GNSS de la régie' },
  'cam-01': { mac: '38:f3:ab:10:00:01', role: 'caméra ST 2110' },
  'cam-02': { mac: '38:f3:ab:10:00:02', role: 'caméra ST 2110' },
  'mel-audio': { mac: '00:1d:c1:55:10:09', role: 'console de mixage audio' },
  'www-ext': { mac: '02:00:5e:00:00:80', role: 'site web public' },
  'client-ext': { mac: '02:00:5e:00:00:50', role: 'supporter, depuis chez lui' },
  'ntp-ext': { mac: '02:00:5e:00:01:23', role: 'serveur NTP public de strate 1' },
};
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['vlan', 'Vl', 'Vlan'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+)*)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Gi', 'Te', 'Vl', 'Lo'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : 1); };
const macAdd = (m, k) => { const h = (parseInt(m.replace(/\./g, '').slice(4), 16) + k).toString(16).padStart(8, '0'); return m.slice(0, 4) + '.' + h.slice(0, 4) + '.' + h.slice(4); };
const ifMac = (d, ifn) => { const k = d.ports.indexOf(ifn); return macAdd(d.mac, k >= 0 ? k : 0x40 + (+ifn.replace(/\D/g, '') % 64)); };

// ================================================================ fabrication des équipements
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, mask: null, sec: [], nat: null, agIn: null, agOut: null, hsv: 1, hs: {}, hsDelay: null, vr: {}, ntpOff: false, ptp: true, l2: false }, o);
function mkDev(name) {
  const hw = HW[name], d = { kind: hw.kind, name, host: hw.kind === 'sw' ? 'Switch' : 'Router', model: hw.model, mac: hw.mac, sn: hw.sn, ports: hw.ports, ifs: {},
    acl: {}, routes: [], trk: {}, sla: {}, rm: {}, v3: false, routing: true,
    ntp: { srv: [], auth: false, keys: {}, trust: [], src: null, master: null, ag: {}, upd: false, log: false },
    nat: { st: [], dyn: [], out: [], pool: {}, tr: [], hits: 0, miss: 0, exp: 0, id: 1, pid: 1, tmo: {}, dropIO: 0 },
    ptp: { mode: null, dom: 0, p1: 128, p2: 128, ipv4: false },
    clk: { off: 0, tz: 'UTC', h: 0, m: 0, sum: null, ever: false }, ts: { msec: true, local: false, tz: false },
    dbg: {}, log: [], saved: true };
  hw.ports.forEach(p => { d.ifs[p] = mkIf({ shut: hw.kind === 'rt', l2: hw.kind === 'sw' }); });
  if (hw.kind === 'sw') d.ifs.Vl1 = mkIf({ shut: true });
  return d;
}

// ================================================================ horloges
const T0 = Date.UTC(2027, 0, 11, 8, 4, 0); // lundi 11 janvier 2027, 9 h 04 à Paris
const nowMs = L => T0 + Math.floor((L.t || 0) * 1000);
// dernier dimanche du mois, 1 h UTC : bornes de l'heure d'été européenne
const lastSun = (y, m) => { const e = new Date(Date.UTC(y, m + 1, 0, 1)); return e.getTime() - e.getUTCDay() * 86400000; };
function zone(d, ms) {
  if (d.clk.sum) { const y = new Date(ms).getUTCFullYear(); if (ms >= lastSun(y, 2) && ms < lastSun(y, 9)) return { n: d.clk.sum, o: d.clk.h * 60 + d.clk.m + 60 }; }
  return { n: d.clk.tz, o: d.clk.h * 60 + (d.clk.h < 0 ? -d.clk.m : d.clk.m) };
}
function fmtClock(d, ms) { const z = zone(d, ms), t = new Date(ms + z.o * 60000); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.${String(t.getUTCMilliseconds()).padStart(3, '0')} ${z.n} ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; }
const devMs = (L, d) => nowMs(L) + d.clk.off;
const synced = (L, d) => !!(L.c && L.c.ntp && L.c.ntp[d.name] && L.c.ntp[d.name].sync);
const clkMark = (L, d) => synced(L, d) ? '' : d.clk.ever ? '.' : '*';
function stamp(L, d) {
  L.seq = (L.seq || 0) + 1; if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++; const ms = devMs(L, d) + 12 + L.sn * 23, z = d.ts.local ? zone(d, ms) : { n: 'UTC', o: 0 }, t = new Date(ms + z.o * 60000);
  return `${clkMark(L, d)}${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${d.ts.msec ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}${d.ts.tz ? ' ' + z.n : ''}: `;
}
const ntpHex = ms => { const s = Math.floor(ms / 1000) + 2208988800; return (s >>> 0).toString(16).toUpperCase().padStart(8, '0') + '.' + (hash('f' + s) >>> 0).toString(16).toUpperCase().padStart(8, '0'); };
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!d || !d.log) return; const s = stamp(L, d) + line;
  if (!dbg) { d.log.push(s); if (d.log.length > 120) d.log.splice(0, d.log.length - 120); }
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 200) L.ev.splice(0, L.ev.length - 200); };

// ================================================================ création, sauvegarde, reprise
/* spec.net = { devs: [...], hosts: { nom: { ip, gw, svc, ntp, ptp } }, segs: [{ id, kind, ends: ['équipement:interface', …] }],
   cloud: { wan: { WAN1: { gw, net } }, dead: [] }, cfg: { équipement: 'commandes IOS' }, traffic: [...] } */
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, st: { fh: {}, trk: {}, up: {}, ntp: {} }, segs: [], cloud: null, traffic: clone(net.traffic || []), quiet: true, boot: true, c: null, spec: { id: spec.id, view: spec.view } };
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = h.ip ? cidr(h.ip) : { ip: null, m: 0 }; L.D[n] = Object.assign({ kind: 'host', name: n, mac: HOSTS[n].mac, role: HOSTS[n].role, svc: [] }, clone(h), { ip: a.ip, mask: a.m, gw: h.gw ? ip2n(h.gw) : null }); }
  if (net.cloud) L.cloud = clone(Object.assign({ wan: {}, dead: [] }, net.cloud));
  L.segs = (net.segs || []).map(s => ({ id: s.id, kind: s.kind || 'p2p', ends: s.ends.map(e => { const [d, i] = e.split(':'); return { d, i: i || 'eth0' }; }) }));
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  for (const [n, o] of Object.entries(net.clk || {})) L.D[n].clk.off = o;
  L.boot = false; compute(L); L.t = 1260; compute(L);
  for (const d of Object.values(L.D)) if (d.log) { d.saved = true; d.start = X.runCfg ? X.runCfg(L, d.name) : null; }
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.quiet = false; L.ev = [];
  return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out) && !/Warning/.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, seq: L.seq, st: L.st, cloud: L.cloud }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.st = s.st; L.cloud = s.cloud || L.cloud;
  L.quiet = true; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false;
  return L;
}

// ================================================================ interfaces et segments
const isDev = d => d && (d.kind === 'rt' || d.kind === 'sw');
const segOf = (L, dn, ifn) => L.segs.find(s => s.ends.some(e => e.d === dn && e.i === ifn)) || null;
const devsOf = L => Object.values(L.D).filter(isDev);
function ifUp(L, dn, ifn) {
  const d = L.D[dn]; if (!isDev(d)) return true; const i = d.ifs[ifn]; if (!i || i.shut) return false;
  if (ifn.startsWith('Lo')) return true; const s = segOf(L, dn, ifn); if (!s) return false;
  if (s.kind !== 'p2p') return true;
  return s.ends.every(e => { const o = L.D[e.d]; return !isDev(o) || (o.ifs[e.i] && !o.ifs[e.i].shut); });
}
const ifState = (L, dn, ifn) => { const i = L.D[dn].ifs[ifn]; if (i.shut) return ['administratively down', 'down']; return ifUp(L, dn, ifn) ? ['up', 'up'] : ['down', 'down']; };

// ================================================================ listes d'accès
const PORTN = { www: 80, domain: 53, ntp: 123, smtp: 25, telnet: 23, isakmp: 500, syslog: 514, snmp: 161 };
const portNum = p => PORTN[p] != null ? PORTN[p] : +p;
const wcOk = (ip, a) => a === 'any' || ((ip ^ a[0]) & ~a[1]) === 0;
function aceHit(e, p, std) {
  if (e.rem != null) return false; if (std) return wcOk(p.s, e.s);
  const pr = p.pr === 'vrrp' ? '112' : p.pr;
  if (e.pr !== 'ip' && e.pr !== pr) return false;
  return wcOk(p.s, e.s) && wcOk(p.d, e.d) && (e.sp == null || +p.sp === portNum(e.sp)) && (e.dp == null || +p.dp === portNum(e.dp));
}
// renvoie true (permit), false (deny, explicite ou implicite) ou null (liste absente)
function aclEval(d, name, p, count) {
  const a = d.acl[name]; if (!a || !a.ent.some(e => e.rem == null)) return null;
  for (const e of a.ent) if (aceHit(e, p, a.std)) { if (count) e.hits = (e.hits || 0) + 1; return e.act === 'permit'; }
  return false;
}
const agOk = (d, name, p, count) => !name || aclEval(d, name, p, count) !== false;

// ================================================================ objets suivis, IP SLA, routage
function trackUp(L, d, n) { const t = d.trk[n]; if (!t) return true; const s = L.c.trk[d.name + '|' + n]; return s == null ? true : s; }
function routesOf(L, d) {
  const out = [];
  for (const [n, i] of Object.entries(d.ifs)) if (i.ip != null && L.c.up[d.name + '|' + n]) { out.push({ code: 'C', p: netOf(i.ip, i.mask), m: i.mask, ifn: n, nh: null, ad: 0 }); out.push({ code: 'L', p: i.ip, m: 0xffffffff, ifn: n, nh: null, ad: 0 }); }
  const con = out.filter(r => r.code === 'C');
  const best = {};
  for (const r of d.routes) {
    if (r.track != null && !trackUp(L, d, r.track)) continue;
    let ifn = r.ifn; if (ifn && !L.c.up[d.name + '|' + ifn]) continue;
    if (!ifn) { const c = con.find(x => same(x.p, r.nh, x.m)); if (!c) continue; ifn = c.ifn; }
    const k = r.p + '/' + r.m; if (!best[k] || r.ad < best[k].ad) best[k] = { code: 'S', p: r.p, m: r.m, ifn, nh: r.nh, ad: r.ad };
  }
  const all = out.concat(Object.values(best));
  // « ip nat outside source static … add-route » : route hôte vers l'adresse outside local, résolue par l'adresse globale
  for (const n of d.nat.out) if (n.add) { let b = null; for (const r of all) if (netOf(n.og, r.m) === r.p && (!b || lenOf(r.m) > lenOf(b.m))) b = r; if (b) all.push({ code: 'S', p: n.ol, m: 0xffffffff, ifn: b.ifn, nh: b.nh != null ? b.nh : n.og, ad: 1 }); }
  return all;
}
function lookup(L, d, dst) {
  let b = null; for (const r of L.c.rt[d.name] || []) if (netOf(dst, r.m) === r.p && (!b || lenOf(r.m) > lenOf(b.m))) b = r; return b;
}

// ================================================================ qui répond à une adresse sur un segment ?
const HMAC = { hsrp1: g => '0000.0c07.ac' + (g & 255).toString(16).padStart(2, '0'), hsrp2: g => '0000.0c9f.f' + g.toString(16).padStart(3, '0'), vrrp: g => '0000.5e00.01' + g.toString(16).padStart(2, '0') };
function owners(L, s, ip) {
  const out = [];
  for (const e of s.ends) {
    const o = L.D[e.d];
    if (e.d === 'internet') { const w = L.cloud && L.cloud.wan[s.id]; if ((w && ip2n(w.gw) === ip) || (s.id === 'INET' && ip === ip2n('192.0.2.1'))) out.push({ d: 'internet', i: s.id, mac: '0011.92aa.0001' }); continue; }
    if (!o) continue;
    if (o.kind === 'host') { if (o.ip === ip && !o.off) out.push({ d: e.d, i: e.i, mac: macDot(o.mac) }); continue; }
    if (!L.c.up[e.d + '|' + e.i]) continue; const i = o.ifs[e.i]; if (i.ip == null) continue;
    if (i.ip === ip || i.sec.some(x => x.ip === ip)) { out.push({ d: e.d, i: e.i, mac: ifMac(o, e.i) }); continue; }
    const f = L.c.fh.find(m => m.d === e.d && m.i === e.i && (m.vip === ip || (m.cfg.sec || []).includes(ip)) && (m.state === 'Active' || m.state === 'Master'));
    if (f) { out.push({ d: e.d, i: e.i, mac: f.mac, vip: true }); continue; }
    if (i.nat === 'outside' && same(ip, i.ip, i.mask) && natAlias(o, ip)) out.push({ d: e.d, i: e.i, mac: ifMac(o, e.i), nat: true });
  }
  return out;
}
const macDot = m => { const h = m.replace(/:/g, ''); return h.slice(0, 4) + '.' + h.slice(4, 8) + '.' + h.slice(8); };
const natAlias = (d, ip) => d.nat.st.some(r => r.ig === ip) || Object.values(d.nat.pool).some(p => ip >= p.a && ip <= p.b);

// ================================================================ NAT
const natIfIp = (d, r) => r.ifn ? (d.ifs[r.ifn] ? d.ifs[r.ifn].ip : null) : r.ig;
function dynMatch(d, r, p, oif) {
  if (r.acl) return aclEval(d, r.acl, p, true) === true;
  const rm = d.rm[r.rm]; if (!rm) return false;
  for (const e of rm) { const a = !e.acl.length || e.acl.some(n => aclEval(d, n, p, true) === true), i = !e.ifn.length || e.ifn.includes(oif); if (a && i) return e.act === 'permit'; }
  return false;
}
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
/* p = { pr, s, sp, d, dp }. from = nom de l'équipement ou du poste. Renvoie { ok, at, p, why, hops }. */
function walk(L, from, p0, ttl = 30) {
  let p = Object.assign({}, p0), at = from, inIf = null; const hops = []; const fail = (why, x) => Object.assign({ ok: false, at, p, why, hops }, x);
  const send = (seg, nh) => { if (!seg) return 'nolink'; const o = owners(L, seg, nh).filter(z => z.d !== at); if (!o.length) return 'noarp'; if (o.length > 1) L.c.dup = true; at = o[0].d; inIf = o[0].i; return null; };
  for (let n = 0; n < ttl; n++) {
    const node = L.D[at];
    if (at === 'internet') {
      const w = L.cloud.wan[inIf]; if (w && ip2n(w.gw) === p.d) return { ok: !isPriv(p.s), at, p, why: isPriv(p.s) ? 'private' : null, hops: hops.concat({ n: at, ip: p.d }) };
      if (n) hops.push({ n: at, ip: w ? ip2n(w.gw) : ip2n('192.0.2.1') });
      if (L.cloud.dead.includes(inIf)) return fail('isp-dead');
      if (isPriv(p.s) || isPriv(p.d)) return fail('private');
      let sid = null, nh = p.d;
      if (same(p.d, ip2n('192.0.2.0'), maskOf(24))) sid = 'INET';
      else for (const [id, x] of Object.entries(L.cloud.wan)) for (const z of [x.net].concat(x.more || [])) { const c = cidr(z); if (same(p.d, c.ip, c.m)) { sid = id; if (z !== x.net) nh = ip2n(x.via); } }
      if (!sid || L.cloud.dead.includes(sid)) return fail('isp-noroute');
      const f = send(L.segs.find(s => s.id === sid), nh); if (f) return fail(f); continue;
    }
    if (!node) return fail('nolink');
    if (node.kind === 'host') {
      if (node.ip === p.d && at !== from) return { ok: true, at, p, hops: hops.concat({ n: at, ip: p.d }) };
      if (at !== from || n) return fail('nohost');
      const seg = segOf(L, at, 'eth0'), nh = same(node.ip, p.d, node.mask) ? p.d : node.gw; if (nh == null) return fail('nogw');
      const f = send(seg, nh); if (f) return fail(nh === node.gw ? 'gw-' + f : f); continue;
    }
    const i = inIf && node.ifs[inIf];
    if (i) {
      if (i.agIn && !agOk(node, i.agIn, p, true)) return fail('acl', { acl: i.agIn, dir: 'in' });
      if (i.nat === 'outside') p = natIn(L, node, p);
      hops.push({ n: at, ip: i.ip });
    }
    const mine = Object.entries(node.ifs).some(([k, z]) => (z.ip === p.d || z.sec.some(x => x.ip === p.d)) && L.c.up[at + '|' + k]) || L.c.fh.some(m => m.d === at && m.vip === p.d && (m.state === 'Active' || m.state === 'Master'));
    if (mine) return { ok: true, at, p, hops, local: true };
    const r = lookup(L, node, p.d); if (!r) return fail('noroute');
    const o = node.ifs[r.ifn];
    if (o.nat === 'outside' && (!i || i.nat === 'inside')) { const z = natOut(L, node, p, r.ifn); if (z.drop) return fail(z.drop); p = z.p; }
    if (i && o.agOut && !agOk(node, o.agOut, p, true)) return fail('acl', { acl: o.agOut, dir: 'out' });
    const f = send(segOf(L, at, r.ifn), r.nh != null ? r.nh : p.d); if (f) return fail(f);
  }
  return fail('ttl');
}
// aller puis retour ; le service doit exister à l'arrivée
function flow(L, from, dst, o = {}) {
  const pr = o.pr || 'icmp', sp = o.sp || (pr === 'icmp' ? 1 + hash(from + dst) % 40 : 49152 + hash(from + dst + (o.dp || '')) % 9000), dp = pr === 'icmp' ? sp : o.dp;
  const node = L.D[from]; let src = o.src;
  if (src == null) { if (node.kind === 'host') src = node.ip; else { const r = lookup(L, node, dst); if (!r) return { ok: false, why: 'noroute', hops: [] }; src = node.ifs[r.ifn].ip; } }
  const p = { pr, s: src, sp, d: dst, dp }, a = walk(L, from, p);
  if (!a.ok) return Object.assign(a, { way: 'aller' });
  const T = L.D[a.at];
  if (pr !== 'icmp') {
    const open = a.at === 'internet' ? false : T.kind === 'host' ? (T.svc || []).includes(pr + '/' + a.p.dp) || (a.p.dp === 123 && T.ntp) : a.p.dp === 123 ? ntpOn(T) : a.p.dp === 22;
    if (!open) return Object.assign(a, { ok: false, why: 'closed' });
  }
  const b = walk(L, a.at, { pr, s: a.p.d, sp: a.p.dp, d: a.p.s, dp: a.p.sp });
  if (!b.ok) return { ok: false, way: 'retour', why: b.why, hops: a.hops, saw: a.p, at: a.at, acl: b.acl };
  if (b.at !== from || b.p.d !== src || b.p.s !== dst) return { ok: false, way: 'retour', why: 'mismatch', hops: a.hops, saw: a.p, at: a.at };
  return { ok: true, hops: a.hops, saw: a.p, at: a.at };
}
const ntpOn = d => !!(d.ntp && d.ntp !== true && d.ntp.srv && (d.ntp.srv.length || d.ntp.master != null));
const ping = (L, from, dst, src) => flow(L, from, typeof dst === 'string' ? ip2n(dst) : dst, { src: src == null ? null : typeof src === 'string' ? ip2n(src) : src });

// ================================================================ HSRP et VRRP
const PRIO = (L, d, g) => { let v = g.prio, down = false; for (const t of g.trk) if (d.trk[t.o] && !trackUp(L, d, t.o)) { if (t.shut) down = true; else v -= t.dec; } return { v, down }; };
function fhMembers(L) {
  const out = [];
  for (const s of L.segs) for (const e of s.ends) {
    const d = L.D[e.d]; if (!isDev(d)) continue; const i = d.ifs[e.i]; if (!i) continue; const up = !!L.c.up[e.d + '|' + e.i] && i.ip != null;
    for (const g of Object.values(i.hs)) out.push(mk('hsrp', g, i.hsv)); for (const g of Object.values(i.vr)) out.push(mk('vrrp', g, g.v3 ? 3 : 2));
    function mk(proto, g, ver) {
      const own = proto === 'vrrp' && g.ip != null && g.ip === i.ip, P = PRIO(L, d, g);
      return { d: e.d, i: e.i, seg: s.id, proto, ver, g: g.g, cfg: g, vip: g.ip, ip: i.ip, own, prio: own ? 255 : Math.max(proto === 'vrrp' ? 1 : 0, P.v), up: up && g.ip != null && !P.down && !g.off, k: [e.d, e.i, proto, g.g].join('|'),
        mac: proto === 'vrrp' ? HMAC.vrrp(g.g) : ver === 2 ? HMAC.hsrp2(g.g) : HMAC.hsrp1(g.g), pre: own || g.pre };
    }
  }
  return out;
}
const authStr = m => m.proto === 'hsrp' ? (m.cfg.auth ? m.cfg.auth.t + ':' + m.cfg.auth.k : 'text:cisco') : (m.cfg.auth ? m.cfg.auth.t + ':' + m.cfg.auth.k : '');
// a entend-il les annonces de b ? Renvoie null (oui) ou la raison du silence
function deaf(L, a, b) {
  const d = L.D[a.d], i = d.ifs[a.i];
  const pk = a.proto === 'hsrp' ? { pr: 'udp', s: b.ip, sp: 1985, d: ip2n(b.ver === 2 ? '224.0.0.102' : '224.0.0.2'), dp: 1985 } : { pr: 'vrrp', s: b.ip, d: ip2n('224.0.0.18') };
  if (i.agIn && !agOk(d, i.agIn, pk)) return 'acl';
  if (a.proto === 'hsrp' ? a.ver !== b.ver : (a.ver !== b.ver && !(a.ver === 3 ? a : b).cfg.v2)) return 'version';
  if (authStr(a) !== authStr(b)) return 'auth';
  if (a.proto === 'vrrp' && a.ver === 2 && b.ver === 2 && a.cfg.adv !== b.cfg.adv && !a.cfg.learn) return 'timer';
  if (a.proto === 'vrrp' && a.ver === 3 && a.cfg.match !== false && a.vip !== b.vip) return 'address';
  return null;
}
const better = (a, b) => a.prio !== b.prio ? a.prio > b.prio : a.ip > b.ip;
function fhrp(L) {
  const M = fhMembers(L), ACT = { hsrp: 'Active', vrrp: 'Master' }, SBY = { hsrp: 'Standby', vrrp: 'Backup' }, S = L.st.fh, groups = {};
  for (const m of M) { m.state = 'Init'; m.act = null; m.sby = null; m.deaf = []; if (m.up) (groups[m.seg + '|' + m.proto + '|' + m.g] ||= []).push(m); }
  for (const G0 of Object.values(groups)) {
    // composantes : membres qui s'entendent dans les deux sens
    const comp = new Map(G0.map((m, k) => [m, k])); const hears = new Map();
    for (const a of G0) { hears.set(a, []); for (const b of G0) if (a !== b) { const why = deaf(L, a, b); if (why) a.deaf.push({ ip: b.ip, why, b }); else hears.get(a).push(b); } }
    for (const a of G0) for (const b of hears.get(a)) if (hears.get(b).includes(a) && comp.get(a) !== comp.get(b)) { const x = comp.get(a), y = comp.get(b); for (const [m, c] of comp) if (c === y) comp.set(m, x); }
    for (const c of new Set(comp.values())) {
      const g = G0.filter(m => comp.get(m) === c), prev = g.filter(m => S[m.k] && S[m.k].s === ACT[m.proto]); let act;
      if (prev.length === 1) {
        act = prev[0]; const can = m => { if (!m.pre) return false; const dl = m.cfg.dly || 0, u = L.st.up[m.d + '|' + m.i]; return !dl || u == null || L.t - u >= dl; };
        const ch = g.filter(m => m !== act && m.prio > act.prio && can(m)).sort((a, b) => better(a, b) ? -1 : 1); if (ch.length) act = ch[0];
      } else act = (prev.length ? prev : g).slice().sort((a, b) => better(a, b) ? -1 : 1)[0];
      act.state = ACT[act.proto]; const rest = g.filter(m => m !== act).sort((a, b) => better(a, b) ? -1 : 1);
      rest.forEach((m, k) => { m.state = m.proto === 'vrrp' || !k ? SBY[m.proto] : 'Listen'; m.act = act; m.sby = m.proto === 'hsrp' ? rest[0] : null; }); act.sby = rest[0] || null; act.act = act;
    }
    // écoute à sens unique : celui qui entend un actif plus fort que lui se retire
    for (const a of G0) if (a.state === ACT[a.proto]) { const y = hears.get(a).find(b => b.state === ACT[b.proto] && better(b, a)); if (y && a.act === a) { a.state = SBY[a.proto]; a.act = y; } }
  }
  // journal des transitions
  for (const m of M) {
    const o = S[m.k] || { s: 'Init', since: L.t, n: 0 }; const LI = longIf(m.i);
    if (o.s !== m.state) {
      const say = (x, y) => emit(L, m.d, m.proto === 'hsrp' ? `%HSRP-5-STATECHANGE: ${LI} Grp ${m.g} state ${x} -> ${y}` : m.ver === 3 ? `%VRRP-6-STATE: ${LI} IPv4 group ${m.g} state ${x.toUpperCase()} -> ${y.toUpperCase()}` : `%VRRP-6-STATECHANGE: ${LI.replace('GigabitEthernet', 'Gi')} Grp ${m.g} state ${x} -> ${y}`);
      if (m.proto === 'hsrp') { if (m.state === 'Active' && o.s !== 'Standby') say('Speak', 'Standby'); if (m.state === 'Standby') { if (o.s === 'Active') say('Active', 'Speak'); say('Speak', 'Standby'); } else if (m.state === 'Active') say('Standby', 'Active'); else say(o.s, m.state); }
      else if (o.s === 'Init' && m.state === 'Master') { say('Init', 'Backup'); say('Backup', 'Master'); } else say(o.s, m.state);
      S[m.k] = { s: m.state, since: L.t, n: o.n + (m.state === 'Active' || m.state === 'Standby' ? 1 : m.proto === 'vrrp' ? 1 : 0) };
    } else if (!S[m.k]) S[m.k] = o;
    m.since = S[m.k].since; m.n = S[m.k].n;
  }
  for (const k of Object.keys(S)) if (!M.some(m => m.k === k)) delete S[k];
  // conflits visibles dans les journaux
  for (const m of M) for (const x of m.deaf) {
    const both = m.state === ACT[m.proto] && x.b.state === ACT[m.proto], id = m.k + '|' + x.why + '|' + x.b.d; if (L.st.told && L.st.told[id]) continue; if (!both && x.why !== 'auth') continue;
    (L.st.told ||= {})[id] = 1;
    if (x.why === 'auth' && m.proto === 'hsrp') emit(L, m.d, `%HSRP-4-BADAUTH: Bad authentication from ${n2ip(x.ip)}, group ${m.g}, remote state ${x.b.state}`);
    if (both && m.vip === x.b.vip) emit(L, m.d, m.proto === 'hsrp' ? `%HSRP-4-DUPADDR: Duplicate address ${n2ip(m.ip)} on ${longIf(m.i)}, sourced by ${x.b.mac}`.replace(n2ip(m.ip), n2ip(m.vip)) : `%IP-4-DUPADDR: Duplicate address ${n2ip(m.vip)} on ${longIf(m.i)}, sourced by ${x.b.mac}`);
  }
  if (L.st.told) for (const id of Object.keys(L.st.told)) { const [d, i, pr, g, why, b] = id.split('|'); if (!M.some(m => m.k === [d, i, pr, g].join('|') && m.deaf.some(x => x.why === why && x.b.d === b))) delete L.st.told[id]; }
  return M;
}

// ================================================================ NTP
function ntpTarget(L, ip) { for (const o of Object.values(L.D)) { if (o.kind === 'host') { if (o.ip === ip) return o; } else for (const i of Object.values(o.ifs)) if (i.ip === ip) return o; } return null; }
const agAny = n => Object.keys(n.ag).length > 0;
const agIs = (d, kinds, ip) => kinds.some(k => d.ntp.ag[k] && aclEval(d, d.ntp.ag[k], { pr: 'udp', s: ip, d: 0, sp: 123, dp: 123 }) === true);
function keyOk(d, T, a) {
  if (a.key == null || !d.ntp.auth) return true; const k = d.ntp.keys[a.key]; if (!k || !d.ntp.trust.includes(a.key)) return false;
  const tk = T.kind === 'host' ? (T.ntp.keys || {})[a.key] : (T.ntp.keys[a.key] && T.ntp.keys[a.key]); return !!tk && (tk.s || tk) === k.s && (tk.a || 'md5') === k.a;
}
function ntp(L) {
  const res = {}, D = devsOf(L); const info = T => T.kind === 'host' ? (T.ntp ? { st: T.ntp.st, ref: T.ntp.ref, off: T.ntp.off || 0, sync: T.ntp.st < 16, peer: null } : null) : res[T.name] || { st: 16, ref: '.INIT.', off: T.clk.off, sync: false, peer: null };
  const base = {};
  for (const d of D) base[d.name] = d.ntp.srv.map(a => {
    const T = ntpTarget(L, a.ip), sif = a.src || d.ntp.src; const src = sif && d.ifs[sif] ? d.ifs[sif].ip : null; let why = null, sip = src;
    if (!T || T === d) why = 'nohost'; else { const f = flow(L, d.name, a.ip, { pr: 'udp', dp: 123, sp: 123, src }); if (!f.ok) why = f.why === 'closed' ? 'noserver' : 'unreach'; else sip = f.saw.s; }
    if (!why && T.kind !== 'host' && agAny(T.ntp) && !agIs(T, ['peer', 'serve', 'serve-only'], sip)) why = 'denied-remote';
    if (!why && agAny(d.ntp) && !agIs(d, ['peer'], a.ip)) why = 'denied-local';
    if (!why && !keyOk(d, T, a)) why = 'auth';
    return { a, T, why };
  });
  for (let r = 0; r < 12; r++) {
    let ch = false;
    for (const d of D) {
      if (!ntpOn(d)) continue; const cand = [];
      const as = base[d.name].map(b => { const s = b.why ? null : info(b.T); const x = { ip: b.a.ip, a: b.a, T: b.T, why: b.why, st: 16, ref: '.INIT.', off: 0, flag: ' ', key: b.a.key }; if (s) { x.st = s.st; x.ref = s.ref; x.off = s.off; if (!s.sync || s.st >= 15) { x.why = 'unsync'; if (s.st >= 15) x.st = 16; } else if (s.peer === d.name) x.why = 'loop'; else cand.push(x); } return x; });
      if (d.ntp.master != null) { const x = { ip: ip2n('127.127.1.1'), a: { ip: ip2n('127.127.1.1') }, why: null, st: d.ntp.master - 1, ref: '.LOCL.', off: d.clk.off, flag: ' ', local: true }; if (agAny(d.ntp) && !agIs(d, ['peer'], x.ip)) x.why = 'denied-local'; as.unshift(x); }
      // sources fausses : à partir de trois, la majorité qui s'accorde l'emporte
      let ok = cand; if (cand.length >= 3) { const grp = cand.map(c => cand.filter(o => Math.abs(o.off - c.off) < 1000)).sort((a, b) => b.length - a.length)[0]; if (grp.length > cand.length / 2) { ok = grp; cand.forEach(c => { if (!grp.includes(c)) c.flag = 'x'; }); } }
      ok = ok.slice().sort((a, b) => (b.a.prefer ? 1 : 0) - (a.a.prefer ? 1 : 0) || a.st - b.st || a.ip - b.ip); const loc = as.find(x => x.local && !x.why);
      let p = ok[0] || null; if (loc && (!p || p.st > loc.st)) p = loc; ok.forEach(c => { if (c !== p) c.flag = '+'; }); if (p) p.flag = '*';
      const n = { on: true, as, sync: !!p, st: p ? p.st + 1 : 16, ref: p ? (p.local ? '.LOCL.' : n2ip(p.ip)) : '.INIT.', peer: p && p.T ? p.T.name : null, off: p ? p.off : d.clk.off, p };
      const old = res[d.name]; if (!old || old.st !== n.st || old.ref !== n.ref || old.off !== n.off || old.sync !== n.sync) ch = true; res[d.name] = n;
    }
    if (!ch) break;
  }
  for (const d of D) {
    const n = res[d.name]; const was = L.st.ntp[d.name];
    if (n && n.sync) { d.clk.off = n.off; d.clk.ever = true; }
    const key = n && n.sync ? n.ref : null; if (was !== undefined && was !== key && !L.boot) { if (key && d.ntp.log) emit(L, d.name, `%NTP-5-PEERSYNC: NTP synced to peer ${key}`); }
    L.st.ntp[d.name] = key;
    if (n) for (const x of n.as) { const k = d.name + '>' + x.ip; const good = !x.why || x.why === 'unsync' || x.why === 'loop'; const s = L.st.up[k]; if (good && s == null) L.st.up[k] = L.t; if (!good) delete L.st.up[k]; const age = good ? L.t - L.st.up[k] : 0; x.reach = good ? Math.min(255, 2 ** Math.min(8, 1 + Math.floor(age / 2)) - 1) : 0; if (x.local) x.reach = 255; }
  }
  return res;
}

// ================================================================ PTP : BMCA et état des ports
const ACC = { 32: 'Within 25ns', 33: 'Within 100ns', 34: 'Within 250ns', 254: 'Unknown' };
const eui = m => { const h = m.replace(/[^0-9a-f]/gi, '').toUpperCase(); return h.slice(0, 6) + 'FFFE' + h.slice(6); };
const euiTxt = id => '0x' + id.match(/../g).map(x => x.replace(/^0(.)/, '$1')).join(':');
const ds = o => [o.p1, o.cls, o.acc, o.vr, o.p2, o.id];
const dsCmp = (a, b) => { const x = ds(a), y = ds(b); for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) return x[k] < y[k] ? -1 : 1; return 0; };
function ptp(L) {
  const N = {}, out = {};
  for (const d of Object.values(L.D)) {
    if (d.kind === 'sw' && d.ptp.mode && /^boundary/.test(d.ptp.mode)) N[d.name] = { n: d.name, sw: true, dom: d.ptp.dom, p1: d.ptp.p1, cls: 248, acc: 254, vr: 16640, p2: d.ptp.p2, id: eui(d.mac) };
    else if (d.kind === 'host' && d.ptp) N[d.name] = Object.assign({ n: d.name, dom: 0, p1: 128, cls: 248, acc: 254, vr: 65535, p2: 128, id: eui(d.mac) }, d.ptp);
  }
  const E = [];
  for (const s of L.segs) if (s.kind === 'p2p' && s.ends.length === 2) { const [a, b] = s.ends; if (!N[a.d] || !N[b.d] || N[a.d].dom !== N[b.d].dom) continue; const on = e => { const d = L.D[e.d]; return d.kind === 'host' ? !d.off : L.c.up[e.d + '|' + e.i] && d.ifs[e.i].ptp; }; if (on(a) && on(b)) E.push([a, b]); }
  const seen = new Set();
  for (const n0 of Object.keys(N)) {
    if (seen.has(n0)) continue; const comp = [n0]; seen.add(n0); for (const x of comp) for (const [a, b] of E) for (const [u, v] of [[a, b], [b, a]]) if (u.d === x && !seen.has(v.d)) { seen.add(v.d); comp.push(v.d); }
    const gm = comp.map(x => N[x]).filter(x => !x.slave).sort(dsCmp)[0]; if (!gm) continue;
    const dist = { [gm.n]: 0 }, par = {}, q = [gm.n]; for (const x of q) { if (x !== gm.n && !N[x].sw) continue; for (const [a, b] of E) for (const [u, v] of [[a, b], [b, a]]) if (u.d === x && dist[v.d] == null) { dist[v.d] = dist[x] + 1; par[v.d] = { d: x, i: u.i, my: v.i }; q.push(v.d); } }
    for (const x of comp) { const o = out[x] = { me: N[x], gm, steps: dist[x] || 0, par: par[x] || null, ports: {} }; if (N[x].sw) for (const [a, b] of E) for (const [u, v] of [[a, b], [b, a]]) if (u.d === x) o.ports[u.i] = par[x] && par[x].my === u.i ? 'SLAVE' : par[v.d] && par[v.d].d === x && par[v.d].i === u.i ? 'MASTER' : dist[v.d] < dist[x] || (dist[v.d] === dist[x] && N[v.d].id < N[x].id) ? 'PASSIVE' : 'MASTER'; }
  }
  return out;
}

// ================================================================ boucle de calcul
function compute(L) {
  const c = L.c = { up: {}, trk: {}, sla: {}, rt: {}, fh: (L.c && L.c.fh) || [], ntp: (L.c && L.c.ntp) || {}, dup: false }; const D = devsOf(L);
  for (const d of D) for (const n of Object.keys(d.ifs)) {
    const k = d.name + '|' + n, u = ifUp(L, d.name, n); c.up[k] = u; const was = L.st.up[k + '#'];
    if (was !== undefined && was !== u) { if (!L.boot) { const a = d.ifs[n].shut; emit(L, d.name, a ? `%LINK-5-CHANGED: Interface ${longIf(n)}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${longIf(n)}, changed state to ${u ? 'up' : 'down'}`); emit(L, d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(n)}, changed state to ${u ? 'up' : 'down'}`); } if (u) L.st.up[k] = L.t; }
    L.st.up[k + '#'] = u;
  }
  const quietDbg = L.quiet; let sig = '';
  for (let r = 0; r < 6; r++) {
    for (const d of D) c.rt[d.name] = routesOf(L, d);
    const q = L.quiet; L.quiet = true; const lg = {}; for (const d of D) lg[d.name] = d.log.length; const keep = clone(L.st.fh), told = clone(L.st.told || {}); c.fh = fhrp(L);
    for (const d of D) for (const [n, s] of Object.entries(d.sla)) c.sla[d.name + '|' + n] = s.run && s.dst != null ? flow(L, d.name, s.dst, { src: s.src && d.ifs[s.src] ? d.ifs[s.src].ip : null, sp: 900 + +n }).ok : null;
    for (const d of D) for (const [n, t] of Object.entries(d.trk)) c.trk[d.name + '|' + n] = t.k === 'if' ? !!c.up[d.name + '|' + t.ifn] && (t.what !== 'ip' || (d.ifs[t.ifn] && d.ifs[t.ifn].ip != null)) : t.k === 'route' ? c.rt[d.name].some(x => x.p === t.p && x.m === t.m) : c.sla[d.name + '|' + t.n] !== false && c.sla[d.name + '|' + t.n] != null;
    L.quiet = q; for (const d of D) d.log.length = lg[d.name]; L.st.fh = keep; L.st.told = told; const s2 = JSON.stringify([c.trk, c.sla, c.fh.map(m => m.state)]); if (s2 === sig) break; sig = s2;
  }
  for (const d of D) c.rt[d.name] = routesOf(L, d);
  for (const d of D) for (const [n, t] of Object.entries(d.trk)) { const k = d.name + '|' + n, u = c.trk[k], o = L.st.trk[k]; if (!o) L.st.trk[k] = { u, since: L.t, n: 1 }; else if (o.u !== u) { L.st.trk[k] = { u, since: L.t, n: o.n + 1 }; emit(L, d.name, `%TRACK-6-STATE: ${n} ${trkName(t)} ${o.u ? 'Up' : 'Down'} -> ${u ? 'Up' : 'Down'}`); } }
  c.fh = fhrp(L);
  L.quiet = true; c.ntp = ntp(L); L.quiet = quietDbg; c.ptp = ptp(L);
  for (const d of D) for (const p of Object.values(d.nat.pool)) if (d.nat.tr.filter(t => t.kind === 'dyn' && t.pool === p.name).length < poolSize(p)) p.told = false;
  surf(L);
}
const trkName = t => t.k === 'if' ? `interface ${t.ifn} ${t.what === 'ip' ? 'ip routing' : 'line-protocol'}` : t.k === 'route' ? `ip route ${n2ip(t.p)}/${lenOf(t.m)} reachability` : `ip sla ${t.n} ${t.what}`;
// trafic de fond : chaque ligne { from, to, pr, dp } garde la table NAT vivante
function surf(L) { L.c.surf = L.traffic.map(f => Object.assign({ f }, flow(L, f.from, ip2n(f.to), { pr: f.pr || 'tcp', dp: f.dp || 443 }))); }
// paquets de débogage HSRP/VRRP : un tour d'annonces
function helloDebug(L, d) {
  for (const m of L.c.fh) {
    if (m.d !== d.name || !m.up) continue; const si = m.i, on = m.proto === 'hsrp' ? d.dbg.standby : d.dbg.vrrp; if (!on) continue;
    const peers = L.c.fh.filter(b => b !== m && b.seg === m.seg && b.proto === m.proto && b.g === m.g && b.up), W = { Active: 'Active ', Standby: 'Standby', Listen: 'Listen ' };
    if (m.proto === 'hsrp') {
      if (m.state !== 'Listen') emit(L, d.name, `HSRP: ${si} Grp ${m.g} Hello  out ${n2ip(m.ip)} ${W[m.state]} pri ${m.prio} vIP ${n2ip(m.vip)}`, true);
      for (const b of peers) { const x = m.deaf.find(z => z.b === b); if (x && (x.why === 'acl' || x.why === 'version')) continue; if (b.state !== 'Listen') emit(L, d.name, `HSRP: ${si} Grp ${m.g} ${x ? 'Auth failed for Hello pkt from ' + n2ip(b.ip) : `Hello  in  ${n2ip(b.ip)} ${W[b.state]} pri ${b.prio} vIP ${n2ip(b.vip)}`}`, true); }
    } else {
      if (m.state === 'Master') emit(L, d.name, `VRRP: ${si} Grp ${m.g} sending Advertisement checksum ${(hash(m.k) & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`, true);
      for (const b of peers) if (b.state === 'Master') { const x = m.deaf.find(z => z.b === b); if (x && x.why === 'acl') continue; emit(L, d.name, `VRRP: ${si} Grp ${m.g} Advertisement from ${n2ip(b.ip)} ${x ? (x.why === 'timer' ? 'has incorrect advertisement interval ' + b.cfg.adv / 1000 + ' expected ' + m.cfg.adv / 1000 : x.why === 'version' ? 'has incorrect version ' + b.ver : x.why === 'auth' ? 'has failed MD5 authentication' : 'has an incorrect group address') : 'priority ' + b.prio + ' is OK'}`, true); }
    }
  }
}
function tick(L, ms) {
  const t0 = L.t; L.t += Math.min(5000, ms || 1000) / 1000; let ch = natExpire(L);
  const b = (x, y) => Math.floor(x / y); const waiting = L.c.fh.some(m => m.cfg.dly && L.st.up[m.d + '|' + m.i] != null && L.t - L.st.up[m.d + '|' + m.i] < m.cfg.dly + 6);
  if (waiting || b(L.t, 20) !== b(t0, 20)) { compute(L); ch = true; }
  if (b(L.t, 3) !== b(t0, 3)) for (const d of devsOf(L)) if (d.dbg.standby || d.dbg.vrrp) { helloDebug(L, d); ch = true; }
  return ch;
}

// ================================================================ sorties « show » : temps
const NTPOFF = '%NTP is not enabled.';
const jit = (k, a, b) => a + (hash(k) % 1000) / 1000 * (b - a);
function showClock(L, d, det) {
  const ms = devMs(L, d); return clkMark(L, d) + fmtClock(d, ms) + (det ? `\nTime source is ${synced(L, d) ? 'NTP' : d.clk.set ? 'user configuration' : 'hardware calendar'}` + (d.clk.sum ? `\nSummer time starts 02:00:00 ${d.clk.tz} Sun Mar 28 2027\nSummer time ends 03:00:00 ${d.clk.sum} Sun Oct 31 2027` : '') : '');
}
function showNtpStatus(L, d) {
  const n = L.c.ntp[d.name]; if (!ntpOn(d) || !n) return NTPOFF; const ms = devMs(L, d), k = d.name;
  return [n.sync ? `Clock is synchronized, stratum ${n.st}, reference is ${n.p.local ? '127.127.1.1' : n.ref}` : 'Clock is unsynchronized, stratum 16, no reference clock',
    'nominal freq is 250.0000 Hz, actual freq is ' + jit(k, 249.996, 250.003).toFixed(4) + ' Hz, precision is 2**10',
    `ntp uptime is ${Math.floor(L.t * 100)} (1/100 of seconds), resolution is 4000`,
    n.sync ? `reference time is ${ntpHex(ms - 12000)} (${fmtClock(d, ms - 12000)})` : 'reference time is 00000000.00000000 (00:00:00.000 UTC Mon Jan 1 1900)',
    `clock offset is ${n.sync && !n.p.local ? jit(k + 'o', -0.9, 0.9).toFixed(4) : '0.0000'} msec, root delay is ${n.sync ? (n.p.local ? 0 : (n.st - 1) * jit(k + 'd', 0.8, 1.9)).toFixed(2) : '0.00'} msec`,
    `root dispersion is ${n.sync ? jit(k + 'r', 3, 18).toFixed(2) : '16.00'} msec, peer dispersion is ${n.sync ? jit(k + 'p', 0.9, 3.9).toFixed(2) : '0.00'} msec`,
    `loopfilter state is '${n.sync ? 'CTRL\' (Normal Controlled Loop)' : 'FSET\' (Drift set from file)'}, drift is ${jit(k + 'f', 0.000001, 0.00001).toFixed(9)} s/s`,
    `system poll interval is ${n.sync ? 64 : 8}, last update was ${n.sync ? 12 + Math.floor(L.t % 50) + ' sec ago.' : 'never.'}`].join('\n');
}
const asLine = (L, d, x) => { const k = d.name + x.ip, dead = !x.reach; const off = x.off - d.clk.off + (x.local ? 0 : jit(k + 'o', -0.9, 0.9)); return { when: dead ? '-' : String((3 + Math.floor(L.t + hash(k) % 60)) % (x.local ? 16 : 64)), poll: x.local ? 16 : 64, reach: x.reach.toString(8), delay: dead ? '0.000' : x.local ? '0.000' : jit(k + 'd', 0.6, 2.4).toFixed(3), off: dead ? '0.000' : off.toFixed(3), disp: dead ? '15937.' : x.local ? '0.232' : (x.reach < 255 ? jit(k, 60, 900) : jit(k + 'p', 0.9, 3.9)).toFixed(3) }; };
const wd = (s, n) => String(s).length >= n ? ' ' + s : lpad(s, n);
function showNtpAssoc(L, d, det) {
  const n = L.c.ntp[d.name]; if (!ntpOn(d) || !n) return NTPOFF;
  if (!det) return ['  address         ref clock       st   when   poll reach  delay  offset   disp'].concat(n.as.map(x => { const v = asLine(L, d, x); return `${x.flag}~${pad(n2ip(x.ip), 16)}${pad(x.why && x.why !== 'unsync' && x.why !== 'loop' ? '.INIT.' : x.ref, 16)}${lpad(x.why && x.why !== 'loop' ? 16 : x.st, 2)}${lpad(v.when, 7)}${lpad(v.poll, 7)}${lpad(v.reach, 6)}${wd(v.delay, 7)}${wd(v.off, 8)}${wd(v.disp, 7)}`; }), ' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured').join('\n');
  return n.as.map(x => {
    const v = asLine(L, d, x), bad = !!x.why && x.why !== 'loop', T = x.T, sec = !bad && x.key != null && d.ntp.auth, ms = devMs(L, d);
    return [`${n2ip(x.ip)} configured, ipv4${sec ? ', authenticated' : ''}${x.flag === '*' ? ', our_master' : ''}, ${bad ? 'insane, invalid, unsynced' : (x.flag === 'x' ? 'falseticker, ' : '') + 'sane, valid'}, stratum ${bad ? 16 : x.st}`,
      `ref ID ${pad(bad ? '.INIT.' : x.ref, 15)}, time ${bad ? '00000000.00000000 (00:00:00.000 UTC Mon Jan 1 1900)' : ntpHex(ms - 31000) + ' (' + fmtClock(d, ms - 31000) + ')'}`,
      `our mode ${x.a.peer ? 'active' : x.local ? 'active' : 'client'}, peer mode ${bad ? 'unspec' : x.a.peer ? 'passive' : x.local ? 'passive' : 'server'}, our poll intvl ${v.poll}, peer poll intvl ${bad ? 1024 : v.poll}`,
      `root delay ${bad ? '0.00' : (x.st * 0.9).toFixed(2)} msec, root disp ${bad ? '0.00' : jit(d.name + x.ip + 'r', 1, 9).toFixed(2)}, reach ${v.reach}, sync dist ${bad ? '15940.56' : jit(d.name + x.ip + 's', 4, 14).toFixed(2)}`,
      `delay ${(+v.delay).toFixed(2)} msec, offset ${(+v.off).toFixed(4)} msec, dispersion ${(+v.disp).toFixed(2)}, jitter ${bad ? '0.00' : jit(d.name + x.ip + 'j', 0.3, 1.9).toFixed(2)} msec`,
      `precision 2**${T && T.kind === 'host' ? 24 : 10}, version ${x.a.ver || 4}`,
      `assoc id ${10000 + hash(d.name + x.ip) % 50000}, assoc name ${n2ip(x.ip)}`,
      `assoc in packets ${bad ? 0 : 20 + Math.floor(L.t / 64)}, assoc out packets ${22 + Math.floor(L.t / 64)}, assoc error packets 0`].join('\n');
  }).join('\n\n');
}
const swOnly = d => d.kind === 'sw';
function showPtpClock(L, d) {
  const o = L.c.ptp[d.name], P = d.ptp, tr = P.mode && /transparent/.test(P.mode);
  return [` PTP CLOCK INFO`, `  PTP Device Type: ${!P.mode ? 'Unknown' : tr ? 'End to End transparent clock' : 'Boundary clock'}`, `  PTP Device Profile: ${P.mode ? 'Default Profile' : 'Unknown'}`, `  Clock Identity: ${euiTxt(eui(d.mac))}`, `  Clock Domain: ${P.dom}`, `  Network Transport Protocol: ${P.ipv4 ? 'udp-ipv4' : '802.3'}`, `  Number of PTP ports: ${P.mode ? Object.keys(d.ifs).filter(n => !/^(Vl|Lo)/.test(n) && d.ifs[n].ptp).length : 0}`]
    .concat(o ? [`  Priority1: ${P.p1}`, `  Priority2: ${P.p2}`, '  Clock Quality:', `    Class: 248`, `    Accuracy: Unknown`, `    Offset (log variance): 16640`, `  Offset From Master(ns): ${o.steps ? Math.round(jit(d.name + Math.floor(L.t / 5), -28, 28)) : 0}`, `  Mean Path Delay(ns): ${o.steps ? 180 + hash(d.name) % 90 : 0}`, `  Steps Removed: ${o.steps}`] : []).join('\n');
}
function showPtpParent(L, d) {
  const o = L.c.ptp[d.name]; if (!o) return ''; const g = o.gm, pn = o.par ? L.D[o.par.d] : null;
  return [' PTP PARENT PROPERTIES', '  Parent Clock:', `  Parent Clock Identity: ${euiTxt(pn ? eui(pn.mac) : o.me.id)}`, `  Parent Port Number: ${pn ? (pn.kind === 'sw' ? pn.ports.indexOf(o.par.i) + 1 : 1) : 0}`, '  Observed Parent Offset (log variance): 16640', '  Observed Parent Clock Phase Change Rate: N/A', '', '  Grandmaster Clock:', `  Grandmaster Clock Identity: ${euiTxt(g.id)}`, '  Grandmaster Clock Quality:', `    Class: ${g.cls}`, `    Accuracy: ${ACC[g.acc] || 'Unknown'}`, `    Offset (log variance): ${g.vr}`, `    Priority1: ${g.p1}`, `    Priority2: ${g.p2}`].join('\n');
}
const ptpPort = (L, d, n) => !d.ptp.mode || !d.ifs[n].ptp ? null : /transparent/.test(d.ptp.mode) ? 'N/A' : !L.c.up[d.name + '|' + n] ? 'FAULTY' : (L.c.ptp[d.name] || { ports: {} }).ports[n] || 'MASTER';
const showPtpBrief = (L, d) => ['Interface                       Domain    PTP State'].concat(d.ports.filter(n => ptpPort(L, d, n)).map(n => pad(longIf(n), 32) + pad(d.ptp.dom, 10) + ptpPort(L, d, n))).join('\n');
function showPtpPort(L, d, ifn) {
  const one = n => [` PTP PORT DATASET: ${longIf(n)}`, `  Port identity: clock identity: ${euiTxt(eui(d.mac))}`, `  Port identity: port number: ${d.ports.indexOf(n) + 1}`, '  PTP version: 2', `  Port state: ${ptpPort(L, d, n) || 'DISABLED'}`, '  Delay request interval(log mean): 0', '  Announce receipt time out: 3', '  Announce interval(log mean): 1', '  Sync interval(log mean): 0', `  Delay Mechanism: ${/pdelay/.test(d.ptp.mode || '') ? 'Peer to Peer' : 'End to End'}`, '  Peer delay request interval(log mean): 0', '  Sync fault limit: 500000000'].join('\n');
  return (ifn ? [ifn] : d.ports.filter(n => L.c.up[d.name + '|' + n])).map(one).join('\n\n');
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
    if (verb) { const f = t => { const m = new Date(T0 + t * 1000 + d.clk.off); return `${two(m.getUTCMonth() + 1)}/${two(m.getUTCDate())}/${two(m.getUTCFullYear() % 100)} ${two(m.getUTCHours())}:${two(m.getUTCMinutes())}:${two(m.getUTCSeconds())}`; }; o.push(r.t ? `  create: ${f(r.t.t0)}, use: ${f(r.t.t)}, timeout: ${hms(natTmo(d, r.t))}\n  Map-Id(In): ${r.t.rid || 0}\n  Flags: unknown\n  Application type: NA` : '  create: static, timeout: 00:00:00\n  Flags: static'); }
  }
  return o.concat('Total number of translations: ' + R.length).join('\n');
}
function showNatStat(L, d) {
  const n = d.nat, st = n.st.length + n.out.length, ext = n.tr.filter(t => t.pr).length + n.st.filter(r => r.pr).length, side = k => Object.keys(d.ifs).filter(i => d.ifs[i].nat === k).sort(ifSort).map(i => '  ' + longIf(i));
  const o = [`Total active translations: ${st + n.tr.length} (${st} static, ${n.tr.length} dynamic; ${ext} extended)`, 'Outside interfaces:', ...side('outside'), 'Inside interfaces: ', ...side('inside'), `Hits: ${n.hits}  Misses: ${n.miss}`, `Expired translations: ${n.exp}`, 'Dynamic mappings:'];
  if (n.dyn.length) o.push('-- Inside Source');
  for (const r of n.dyn) {
    o.push(`[Id: ${r.id}] ${r.acl ? 'access-list ' + r.acl : 'route-map ' + r.rm} ${r.pool ? 'pool ' + r.pool : 'interface ' + longIf(r.ifn)} refcount ${n.tr.filter(t => t.rid === r.id && t.pr).length}`);
    const p = n.pool[r.pool]; if (p) { const u = new Set(n.tr.filter(t => t.pool === p.name).map(t => t.ig)).size; o.push(` pool ${p.name}: id ${p.id}, netmask ${n2ip(p.m)}`, `\tstart ${n2ip(p.a)} end ${n2ip(p.b)}`, `\ttype generic, total addresses ${poolSize(p)}, allocated ${u} (${Math.floor(100 * u / poolSize(p))}%), misses ${p.miss || 0}`); }
  }
  return o.concat('nat-limit statistics:', ' max entry: max allowed 0, used 0, missed 0', `In-to-out drops: ${n.dropIO}  Out-to-in drops: 0`, 'Pool stats drop: 0  Mapping stats drop: 0', 'Port block alloc fail: 0', 'IP alias add fail: 0', 'Limit entry add fail: 0').join('\n');
}

// ================================================================ sorties « show » : FHRP et objets suivis
const secs = ms => ms % 1000 ? (ms / 1000).toFixed(3).replace(/0+$/, '') : String(ms / 1000);
const tm = ms => ms % 1000 ? ms + ' msec' : ms / 1000 + ' sec';
const left = (L, m, ms) => (0.2 + (hash(m.k + Math.floor(L.t)) % 1000) / 1000 * (ms / 1000 - 0.3)).toFixed(3);
const trkLines = (L, d, g) => g.trk.map(t => `Track object ${t.o}${d.trk[t.o] ? ' state ' + (trackUp(L, d, t.o) ? 'Up' : 'Down') : ' (unknown)'}${t.shut ? ' shutdown' : ' decrement ' + t.dec}`);
const fhSort = (a, b) => ifSort(a.i, b.i) || a.g - b.g;
function hsrpBlock(L, d, m) {
  const g = m.cfg, up = m.up, me = m.state === 'Active', o = [`${longIf(m.i)} - Group ${m.g}${m.ver === 2 ? ' (version 2)' : ''}`, `  State is ${up ? m.state : 'Init' + (d.ifs[m.i].shut || !L.c.up[m.d + '|' + m.i] ? ' (interface down)' : g.ip == null ? ' (virtual IP not configured)' : ' (tracking shutdown)')}`, `    ${m.n} state change${m.n > 1 ? 's' : ''}, last state change ${hms(L.t - m.since)}`];
  o.push(`  Virtual IP address is ${g.ip != null ? n2ip(g.ip) : 'unknown'}`); g.sec.forEach(x => o.push(`    Secondary virtual IP address ${n2ip(x)}`));
  o.push(`  Active virtual MAC address is ${m.act ? m.act.mac : 'unknown'} (MAC ${me ? '' : 'Not '}In Use)`, `    Local virtual MAC address is ${m.mac} (v${m.ver} default)`, `  Hello time ${tm(g.hello)}, hold time ${tm(g.hold)}`);
  if (up && m.state !== 'Listen') o.push(`    Next hello sent in ${left(L, m, g.hello)} secs`);
  if (g.auth) o.push(`  Authentication ${g.auth.t === 'md5' ? 'MD5, key-string' : `text, string "${g.auth.k}"`}`);
  o.push(`  Preemption ${g.pre ? 'enabled' + (g.dly ? `, delay min ${g.dly} secs` : '') + (g.rel ? `, reload ${g.rel} secs` : '') : 'disabled'}`);
  const a = m.act, s = m.sby; o.push(`  Active router is ${me ? 'local' : a ? `${n2ip(a.ip)}, priority ${a.prio} (expires in ${left(L, a, g.hold)} sec)` : 'unknown'}`, `  Standby router is ${m.state === 'Standby' ? 'local' : s ? `${n2ip(s.ip)}, priority ${s.prio} (expires in ${left(L, s, g.hold)} sec)` : 'unknown'}`);
  o.push(`  Priority ${m.prio} (${g.prio === 100 ? 'default 100' : 'configured ' + g.prio})`); trkLines(L, d, g).forEach(x => o.push('    ' + x));
  o.push(`  Group name is "${g.name || `hsrp-${m.i}-${m.g}`}" (${g.name ? 'cfgd' : 'default'})`, `  FLAGS: ${me ? 1 : 0}/1`); return o.join('\n');
}
function showStandby(L, d, ifn, grp, brief) {
  const M = L.c.fh.filter(m => m.d === d.name && m.proto === 'hsrp' && (!ifn || m.i === ifn) && (grp == null || m.g === grp)).sort(fhSort); if (!M.length) return '';
  if (!brief) return M.map(m => hsrpBlock(L, d, m)).join('\n');
  const o = ['                     P indicates configured to preempt.', '                     |', 'Interface   Grp  Pri P State   Active          Standby         Virtual IP'];
  for (const m of M) o.push(`${pad(m.i, 12)}${pad(m.g, 5)}${pad(m.prio, 4)}${m.cfg.pre ? 'P' : ' '} ${pad(m.state, 8)}${pad(m.state === 'Active' ? 'local' : m.act ? n2ip(m.act.ip) : 'unknown', 16)}${pad(m.state === 'Standby' ? 'local' : m.sby ? n2ip(m.sby.ip) : 'unknown', 16)}${m.vip != null ? n2ip(m.vip) : 'unknown'}`);
  return o.join('\n');
}
const skew = m => m.ver === 3 ? (256 - m.prio) / 256 * m.cfg.adv : (256 - m.prio) / 256 * 1000;
const downMs = (m, adv) => 3 * adv + skew(Object.assign({}, m, { cfg: { adv } }));
function vrrpBlock(L, d, m, det) {
  const g = m.cfg, me = m.state === 'Master', a = m.act, adv = a ? a.cfg.adv : g.adv, o = [];
  if (m.ver === 3) {
    const D = L.t - m.since, st = !m.up ? 'INIT (' + (g.ip == null ? 'No Primary virtual IP address configured' : g.off ? 'Shutdown' : 'Interface down') + ')' : m.state.toUpperCase();
    o.push(`${longIf(m.i)} - Group ${m.g} - Address-Family IPv4`); if (g.desc) o.push(`  Description is "${g.desc}"`);
    o.push(`  State is ${st}`, `  State duration ${D >= 60 ? Math.floor(D / 60) + ' mins ' : ''}${(D % 60).toFixed(3)} secs`, `  Virtual IP address is ${g.ip != null ? n2ip(g.ip) : 'no address'}`); g.sec.forEach(x => o.push(`  Virtual secondary IP address is ${n2ip(x)}`));
    o.push(`  Virtual MAC address is ${m.mac.toUpperCase()}`, `  Advertisement interval is ${g.adv} msec`, `  Preemption ${g.pre ? 'enabled' + (g.dly ? `, delay min ${g.dly} secs` : '') : 'disabled'}`, `  Priority is ${m.prio}${m.own ? ' (owner mode)' : m.prio !== g.prio ? ` (configured ${g.prio})` : ''}`); trkLines(L, d, g).forEach(x => o.push('    ' + x));
    if (det && m.up) o.push(`  State change reason is ${me ? 'VRRP_PRIORITY' : 'VRRP_ADVERT'}`);
    o.push(`  Master Router is ${me ? n2ip(m.ip) + ' (local)' : a ? n2ip(a.ip) : 'unknown'}, priority is ${me ? m.prio : a ? a.prio : 'unknown'}`, `  Master Advertisement interval is ${m.up ? adv + ' msec' + (me ? ` (expires in ${Math.floor(+left(L, m, adv) * 1000)} msec)` : ' (learned)') : 'unknown'}`, `  Master Down interval is ${me || !m.up ? 'unknown' : `${Math.round(downMs(m, adv))} msec (expires in ${Math.round(downMs(m, adv) * 0.86)} msec)`}`, `  FLAGS: ${me ? 1 : 0}/1`);
    if (det) { const dv = m.deaf.filter(x => x.why === 'version').length, da = m.deaf.filter(x => x.why === 'address').length, N = Math.floor((L.t - m.since) * 1000 / g.adv); o.push(`  VRRPv3 Advertisements: sent ${me ? N : 0} (errors 0) - rcvd ${me ? 0 : N}`, `  VRRPv2 Advertisements: sent ${g.v2 && me ? N : 0} (errors 0) - rcvd ${dv ? N : 0}`, `  Group Discarded Packets: ${(dv + da) * N}`, `    VRRPv2 incompatibility: ${dv * N}`, '    IP Address Owner conflicts: 0', '    Invalid address count: 0', `    IP address configuration mismatch : ${da * N}`, '    Invalid Advert Interval: 0', '    Adverts received in Init state: 0', '    Invalid group other reason: 0', '  Group State transition:', `    Init to master: 0`, '    Init to backup: 1', `    Backup to master: ${me ? 1 : 0}`, `    Master to backup: ${!me && m.n > 1 ? 1 : 0}`, '    Master to init: 0', '    Backup to init: 0'); }
    return o.join('\n');
  }
  o.push(`${longIf(m.i)} - Group ${m.g}`); if (g.desc) o.push(`  ${g.desc}`);
  o.push(`  State is ${m.up ? m.state : 'Init'}`, `  Virtual IP address is ${g.ip != null ? n2ip(g.ip) : 'unknown'}`, `  Virtual MAC address is ${m.mac}`, `  Advertisement interval is ${(g.adv / 1000).toFixed(3)} sec`, `  Preemption ${g.pre ? 'enabled' : 'disabled'}${g.dly ? `, delay min ${g.dly} secs` : ''}`, `  Priority is ${m.prio}${m.prio !== g.prio && !m.own ? ` (cfgd ${g.prio})` : ''}`);
  trkLines(L, d, g).forEach(x => o.push('    ' + x)); if (g.auth) o.push('  Authentication ' + (g.auth.t === 'md5' ? 'MD5, key-string' : `text, string "${g.auth.k}"`));
  o.push(`  Master Router is ${me ? n2ip(m.ip) + ' (local)' : a ? n2ip(a.ip) : 'unknown'}, priority is ${me ? m.prio : a ? a.prio : 'unknown'}`, `  Master Advertisement interval is ${(adv / 1000).toFixed(3)} sec`, `  Master Down interval is ${(downMs(m, adv) / 1000).toFixed(3)} sec${me ? '' : ` (expires in ${(downMs(m, adv) / 1000 * 0.86).toFixed(3)} sec)${g.learn ? ' Learning' : ''}`}`); return o.join('\n');
}
function showVrrp(L, d, brief, det, ifn) {
  const M = L.c.fh.filter(m => m.d === d.name && m.proto === 'vrrp' && (!ifn || m.i === ifn)).sort(fhSort); if (!brief) return M.map(m => vrrpBlock(L, d, m, det)).join('\n\n');
  if (d.v3 || d.kind === 'sw') return ['  Interface          Grp  A-F Pri  Time Own Pre State   Master addr/Group addr'].concat(M.map(m => `  ${pad(m.i, 18)}${lpad(m.g, 4)} IPv4 ${lpad(m.prio, 3)}${lpad(m.state === 'Master' ? 0 : Math.round(downMs(m, m.act ? m.act.cfg.adv : m.cfg.adv)), 6)}  ${m.own ? 'Y' : 'N'}   ${m.cfg.pre ? 'Y' : 'N'}  ${pad(m.up ? m.state.toUpperCase() : 'INIT', 8)}${m.state === 'Master' ? n2ip(m.ip) + '(local)' : m.act ? n2ip(m.act.ip) : 'AF-UNDEFINED'} ${m.vip != null ? n2ip(m.vip) : 'no address'}`)).join('\n');
  return ['Interface          Grp Pri Time  Own Pre State   Master addr     Group addr'].concat(M.map(m => `${pad(m.i, 19)}${pad(m.g, 4)}${pad(m.prio, 4)}${pad(Math.round(downMs(m, m.cfg.adv)), 6)}${m.own ? 'Y' : ' '}   ${m.cfg.pre ? 'Y' : ' '}  ${pad(m.up ? m.state : 'Init', 8)}${pad(m.state === 'Master' ? n2ip(m.ip) : m.act ? n2ip(m.act.ip) : '0.0.0.0', 16)}${m.vip != null ? n2ip(m.vip) : ''}`)).join('\n');
}
function trkUsers(L, d, n) {
  const o = []; for (const [i, x] of Object.entries(d.ifs)) { for (const g of Object.values(x.hs)) if (g.trk.some(t => t.o === n)) o.push(`HSRP ${longIf(i)} ${g.g}`); for (const g of Object.values(x.vr)) if (g.trk.some(t => t.o === n)) o.push(g.v3 ? `VRRPv3 ${longIf(i)} IPv4 group ${g.g}` : `VRRP ${longIf(i)} ${g.g}`); }
  if (d.routes.some(r => r.track === n)) o.push('Static IP Routing 0'); return o;
}
function showTrack(L, d, only, brief) {
  const T = Object.entries(d.trk).filter(([n]) => only == null || +n === only); if (!T.length) return '';
  if (brief) return ['Track Type        Instance                   Parameter        State Last Change'].concat(T.map(([n, t]) => { const s = L.st.trk[d.name + '|' + n]; return `${pad(n, 6)}${pad(t.k === 'if' ? 'interface' : t.k === 'route' ? 'ip route' : 'ip sla', 12)}${pad(t.k === 'if' ? longIf(t.ifn) : t.k === 'route' ? n2ip(t.p) + '/' + lenOf(t.m) : t.n, 27)}${pad(t.k === 'if' ? (t.what === 'ip' ? 'ip routing' : 'line-protocol') : t.k === 'route' ? 'reachability' : t.what, 17)}${pad(s.u ? 'Up' : 'Down', 6)}${hms(L.t - s.since)}`; })).join('\n');
  return T.map(([n, t]) => {
    const s = L.st.trk[d.name + '|' + n], u = s.u, o = [`Track ${n}`];
    if (t.k === 'if') o.push(`  Interface ${longIf(t.ifn)} ${t.what === 'ip' ? 'ip routing' : 'line-protocol'}`, t.what === 'ip' ? `  IP routing is ${u ? 'Up' : 'Down (' + (d.ifs[t.ifn] && d.ifs[t.ifn].ip == null ? 'no IP addr' : 'hw down') + ')'}` : `  Line protocol is ${u ? 'Up' : 'Down (hw ' + (d.ifs[t.ifn] && d.ifs[t.ifn].shut ? 'admin-down' : 'down') + ')'}`);
    else if (t.k === 'route') o.push(`  IP route ${n2ip(t.p)} ${n2ip(t.m)} reachability`, `  Reachability is ${u ? 'Up (static)' : 'Down (no ip route)'}`); else o.push(`  IP SLA ${t.n} ${t.what}`, `  ${t.what === 'state' ? 'State' : 'Reachability'} is ${u ? 'Up' : 'Down'}`);
    o.push(`    ${s.n} change${s.n > 1 ? 's' : ''}, last change ${hms(L.t - s.since)}`); if (t.dd || t.du) o.push(`  Delay ${[t.du && `up ${t.du} secs`, t.dd && `down ${t.dd} secs`].filter(Boolean).join(', ')}`);
    if (t.k === 'route') { const r = lookup(L, d, t.p); if (u && r) o.push(`  First-hop interface is ${longIf(r.ifn)}`); } if (t.k === 'sla') o.push(`  Latest operation return code: ${u ? 'OK' : 'Timeout'}`, ...(u ? ['  Latest RTT (millisecs) ' + (2 + hash(d.name + n) % 5)] : []));
    const us = trkUsers(L, d, +n); if (us.length) o.push('  Tracked by:', ...us.map(x => '    ' + x)); return o.join('\n');
  }).join('\n');
}
const showSla = (L, d) => Object.entries(d.sla).map(([n, s]) => { const u = L.c.sla[d.name + '|' + n]; return ['IPSLAs Latest Operation Statistics', '', `IPSLA operation id: ${n}`, `        Latest RTT: ${u ? 2 + hash(d.name + n) % 5 + ' milliseconds' : u === null ? 'NoConnection/Busy/Timeout' : 'NoConnection/Busy/Timeout'}`, `Latest operation start time: ${fmtClock(d, devMs(L, d) - 3000)}`, `Latest operation return code: ${u ? 'OK' : u === null ? 'Unknown' : 'Timeout'}`, `Number of successes: ${u ? Math.floor(L.t / s.freq) : 0}`, `Number of failures: ${u === false ? Math.max(1, Math.floor((L.t % 600) / s.freq)) : 0}`, `Operation time to live: ${s.run ? 'Forever' : '0'}`].join('\n'); }).join('\n\n');

// ================================================================ sorties « show » : IP, listes, journal
const showIpBrief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(d.ifs).sort(ifSort).map(n => { const i = d.ifs[n], s = ifState(L, d.name, n); return `${pad(longIf(n), 23)}${pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16)}YES ${pad(i.ip != null ? 'manual' : 'unset', 7)}${pad(s[0], 22)}${s[1]}`; })).join('\n');
function showRoute(L, d, ip) {
  const R = L.c.rt[d.name];
  if (ip != null) { const r = lookup(L, d, ip); if (!r) return '% Network not in table'; const df = r.m === 0; return [`Routing entry for ${n2ip(r.p)}/${lenOf(r.m)}${df ? ', supernet' : ''}`, `  Known via "${r.code === 'S' ? 'static' : 'connected'}", distance ${r.ad}, metric 0${r.code === 'C' || r.code === 'L' ? ' (connected, via interface)' : df ? ', candidate default path' : ''}`, '  Routing Descriptor Blocks:', `  * ${r.nh != null ? n2ip(r.nh) : 'directly connected, via ' + longIf(r.ifn)}`, '      Route metric is 0, traffic share count is 1'].join('\n'); }
  const df = R.find(r => r.m === 0), o = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       * - candidate default, U - per-user static route', '', df ? `Gateway of last resort is ${df.nh != null ? n2ip(df.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''];
  if (df) o.push(`S*    0.0.0.0/0 [${df.ad}/0]${df.nh != null ? ' via ' + n2ip(df.nh) : ' is directly connected, ' + longIf(df.ifn)}`);
  const by = {}; for (const r of R) { if (r.m === 0) continue; const a = r.p >>> 24, c = a < 128 ? 8 : a < 192 ? 16 : 24, k = netOf(r.p, maskOf(c)) + '/' + c; (by[k] ||= []).push(r); }
  for (const k of Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b))) {
    const l = by[k].sort((a, b) => a.p - b.p || lenOf(a.m) - lenOf(b.m)), ms = new Set(l.map(r => r.m)).size, [p, c] = k.split('/');
    o.push(`      ${n2ip(+p)}/${c} is ${ms > 1 ? 'variably ' : ''}subnetted, ${l.length} subnet${l.length > 1 ? 's' : ''}${ms > 1 ? `, ${ms} masks` : ''}`);
    for (const r of l) o.push(`${pad(r.code, 9)}${n2ip(r.p)}/${lenOf(r.m)} ${r.nh != null ? `[${r.ad}/0] via ${n2ip(r.nh)}` : `is directly connected, ${longIf(r.ifn)}`}`);
  }
  return o.join('\n');
}
const adTxt = a => a === 'any' ? 'any' : a[1] === 0 ? 'host ' + n2ip(a[0]) : n2ip(a[0]) + ' ' + n2ip(a[1]);
const aceTxt = (e, std, show) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act}${show && e.act === 'permit' ? ' ' : ' '}${show && e.s !== 'any' ? (e.s[1] === 0 ? n2ip(e.s[0]) : `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}`) : e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : adTxt(e.s)}` : `${e.act} ${e.pr} ${adTxt(e.s)}${e.sp != null ? ' eq ' + e.sp : ''} ${adTxt(e.d)}${e.dp != null ? ' eq ' + e.dp : ''}${e.log ? ' log' : ''}`;
const showAcl = (d, only) => Object.entries(d.acl).filter(([n]) => !only || n === only).map(([n, a]) => [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, a.std, true)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`)).join('\n')).join('\n');
const showRm = (d, only) => Object.entries(d.rm).filter(([n]) => !only || n === only).map(([n, l]) => l.map(e => [`route-map ${n}, ${e.act}, sequence ${e.seq}`, '  Match clauses:', ...(e.acl.length ? ['    ip address (access-lists): ' + e.acl.join(' ') + ' '] : []), ...(e.ifn.length ? ['    interface ' + e.ifn.map(longIf).join(' ') + ' '] : []), '  Set clauses:', '  Policy routing matches: 0 packets, 0 bytes'].join('\n')).join('\n')).join('\n');
const showLog = d => ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '    Console logging: disabled', `    Monitor logging: level debugging, ${d.log.length} messages logged`, `    Buffer logging:  level debugging, ${d.log.length} messages logged`, '', 'Log Buffer (102400 bytes):', ''].concat(d.log).join('\n');
function showArp(L, d) {
  const o = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'], add = (ip, age, mac, n) => o.push(`Internet  ${pad(n2ip(ip), 17)}${lpad(age, 8)}   ${mac}  ARPA   ${longIf(n)}`);
  for (const n of Object.keys(d.ifs).sort(ifSort)) {
    const i = d.ifs[n]; if (i.ip == null || !L.c.up[d.name + '|' + n]) continue; add(i.ip, '-', ifMac(d, n), n); const s = segOf(L, d.name, n); if (!s) continue; const seen = new Set([i.ip]);
    const ips = []; for (const e of s.ends) { if (e.d === d.name) continue; const x = L.D[e.d]; if (e.d === 'internet') { const w = L.cloud.wan[s.id]; if (w) ips.push(ip2n(w.gw)); } else if (x && x.kind === 'host') ips.push(x.ip); else if (x && x.ifs[e.i] && x.ifs[e.i].ip != null) ips.push(x.ifs[e.i].ip); }
    for (const m of L.c.fh) if (m.seg === s.id && m.vip != null) ips.push(m.vip); for (const ip of ips) if (ip != null && !seen.has(ip)) { seen.add(ip); const w = owners(L, s, ip); if (w.length) add(ip, w.some(z => z.d === d.name) ? '-' : 1 + hash(d.name + ip) % 40, w[0].mac, n); }
  }
  return o.join('\n');
}
const showDbg = d => { const k = Object.keys(d.dbg).filter(x => d.dbg[x]); const T = { standby: ['HSRP:', '  HSRP Hello packets debugging is on'], vrrp: ['VRRP:', '  VRRP Packets debugging is on'], 'ip nat': ['Generic IP:', '  IP NAT debugging is on'], 'ntp': ['NTP:', '  NTP events debugging is on'] }; return k.map(x => T[x].join('\n')).join('\n\n'); };
const showVersion = (L, d) => [`Cisco IOS XE Software, Version 17.12.04`, `Cisco IOS Software [Dublin], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.12.4, RELEASE SOFTWARE (fc1)`, '', `${d.host} uptime is 6 weeks, 2 days, 4 hours, 11 minutes`, `System returned to ROM by reload`, '', `cisco ${d.model} processor with 8 GB of physical memory.`, `Processor board ID ${d.sn}`, '', 'Configuration register is 0x2102'].join('\n');

// ================================================================ configuration en texte (show running-config)
// mot de passe de type 7 : un simple brouillage réversible, avec un sel variable
const T7 = 'dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87';
const enc7 = (s, k) => two(k) + [...s].map((c, i) => (c.charCodeAt(0) ^ T7.charCodeAt((k + i) % 53)).toString(16).toUpperCase().padStart(2, '0')).join('');
const dec7 = s => { const k = parseInt(s.slice(0, 2), 10); if (!/^\d\d([0-9A-F]{2})+$/i.test(s) || k > 15) return null; return s.slice(2).match(/../g).map((h, i) => String.fromCharCode(parseInt(h, 16) ^ T7.charCodeAt((k + i) % 53))).join(''); };
const keyTxt = a => a.t === 'md5' ? 'md5 key-string ' + a.k : a.k;
function runIf(L, d, n) {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc); if (d.kind === 'sw' && !/^(Vl|Lo)/.test(n) && !i.l2) o.push(' no switchport');
  if (i.ip != null) o.push(` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}`); else if (!i.l2) o.push(' no ip address'); i.sec.forEach(x => o.push(` ip address ${n2ip(x.ip)} ${n2ip(x.mask)} secondary`));
  if (i.nat) o.push(' ip nat ' + i.nat); if (i.agIn) o.push(` ip access-group ${i.agIn} in`); if (i.agOut) o.push(` ip access-group ${i.agOut} out`); if (i.shut) o.push(' shutdown'); if (i.ntpOff) o.push(' ntp disable'); if (!i.ptp) o.push(' no ptp enable');
  if (i.hsv === 2) o.push(' standby version 2');
  for (const g of Object.values(i.hs)) { const p = ` standby ${g.g} `; if (g.set) o.push(p + 'ip' + (g.ip != null ? ' ' + n2ip(g.ip) : '')); g.sec.forEach(x => o.push(p + `ip ${n2ip(x)} secondary`)); if (g.hello !== 3000 || g.hold !== 10000) o.push(p + 'timers ' + (g.hello % 1000 ? 'msec ' + g.hello : g.hello / 1000) + ' ' + (g.hold % 1000 ? 'msec ' + g.hold : g.hold / 1000)); if (g.prio !== 100) o.push(p + 'priority ' + g.prio); if (g.pre) o.push(p + 'preempt' + (g.dly || g.rel ? ' delay' + (g.dly ? ' minimum ' + g.dly : '') + (g.rel ? ' reload ' + g.rel : '') : '')); if (g.auth) o.push(p + 'authentication ' + keyTxt(g.auth)); if (g.name) o.push(p + 'name ' + g.name); g.trk.forEach(t => o.push(p + `track ${t.o} ${t.shut ? 'shutdown' : 'decrement ' + t.dec}`)); }
  for (const g of Object.values(i.vr)) {
    if (g.v3) { o.push(` vrrp ${g.g} address-family ipv4`); if (g.desc) o.push('  description ' + g.desc); if (g.adv !== 1000) o.push('  timers advertise ' + g.adv); if (g.prio !== 100) o.push('  priority ' + g.prio); if (!g.pre) o.push('  no preempt'); else if (g.dly) o.push('  preempt delay minimum ' + g.dly); if (g.v2) o.push('  vrrpv2'); if (g.match === false) o.push('  no match-address'); g.trk.forEach(t => o.push(`  track ${t.o} ${t.shut ? 'shutdown' : 'decrement ' + t.dec}`)); if (g.ip != null) o.push(`  address ${n2ip(g.ip)} primary`); g.sec.forEach(x => o.push(`  address ${n2ip(x)} secondary`)); if (g.off) o.push('  shutdown'); o.push('  exit-vrrp'); continue; }
    const p = ` vrrp ${g.g} `; if (g.desc) o.push(p + 'description ' + g.desc); if (g.ip != null) o.push(p + 'ip ' + n2ip(g.ip)); if (g.adv !== 1000) o.push(p + 'timers advertise ' + (g.adv % 1000 ? 'msec ' + g.adv : g.adv / 1000)); if (g.learn) o.push(p + 'timers learn'); if (!g.pre) o.push(' no vrrp ' + g.g + ' preempt'); else if (g.dly) o.push(p + 'preempt delay minimum ' + g.dly); if (g.prio !== 100) o.push(p + 'priority ' + g.prio); if (g.auth) o.push(p + 'authentication ' + (g.auth.t === 'md5' ? 'md5 key-string ' : 'text ') + g.auth.k); g.trk.forEach(t => o.push(p + `track ${t.o} decrement ${t.dec}`));
  }
  return o.join('\n');
}
function runCfg(L, dn) {
  const d = L.D[dn], n = d.nat, o = [], b = (...x) => { if (x.length) o.push(...x, '!'); };
  b('version 17.12'); b(`service timestamps debug datetime msec`, `service timestamps log datetime${d.ts.msec ? ' msec' : ''}${d.ts.local ? ' localtime' : ''}${d.ts.tz ? ' show-timezone' : ''}`); b('hostname ' + d.host);
  if (d.clk.tz !== 'UTC') b(`clock timezone ${d.clk.tz} ${d.clk.h} ${d.clk.m}`, ...(d.clk.sum ? [`clock summer-time ${d.clk.sum} recurring last Sun Mar 2:00 last Sun Oct 3:00`] : []));
  if (d.v3) b('fhrp version vrrp v3'); const P = d.ptp; b(...[P.mode && 'ptp mode ' + P.mode, P.dom && 'ptp domain ' + P.dom, P.p1 !== 128 && 'ptp priority1 ' + P.p1, P.p2 !== 128 && 'ptp priority2 ' + P.p2, P.ipv4 && 'ptp transport ipv4 udp'].filter(Boolean));
  for (const [k, t] of Object.entries(d.trk)) b(`track ${k} ${t.k === 'if' ? `interface ${longIf(t.ifn)} ${t.what === 'ip' ? 'ip routing' : 'line-protocol'}` : t.k === 'route' ? `ip route ${n2ip(t.p)} ${n2ip(t.m)} reachability` : `ip sla ${t.n} ${t.what}`}`, ...(t.dd || t.du ? [` delay${t.dd ? ' down ' + t.dd : ''}${t.du ? ' up ' + t.du : ''}`] : []));
  for (const i of Object.keys(d.ifs).sort(ifSort)) b(runIf(L, d, i));
  for (const p of Object.values(n.pool)) o.push(`ip nat pool ${p.name} ${n2ip(p.a)} ${n2ip(p.b)} netmask ${n2ip(p.m)}`); for (const [k, v] of Object.entries(n.tmo)) o.push(`ip nat translation ${k} ${v}`);
  for (const r of n.st) o.push(r.pr ? `ip nat inside source static ${r.pr} ${n2ip(r.il)} ${r.ilp} ${r.ifn ? 'interface ' + longIf(r.ifn) : n2ip(r.ig)} ${r.igp}${r.ext && !r.ifn ? ' extendable' : ''}` : `ip nat inside source static ${n2ip(r.il)} ${n2ip(r.ig)}`);
  for (const r of n.dyn) o.push(`ip nat inside source ${r.acl ? 'list ' + r.acl : 'route-map ' + r.rm} ${r.pool ? 'pool ' + r.pool : 'interface ' + longIf(r.ifn)}${r.over ? ' overload' : ''}`); for (const r of n.out) o.push(`ip nat outside source static ${n2ip(r.og)} ${n2ip(r.ol)}${r.add ? ' add-route' : ''}`);
  for (const r of d.routes) o.push(`ip route ${n2ip(r.p)} ${n2ip(r.m)}${r.ifn ? ' ' + longIf(r.ifn) : ''}${r.nh != null ? ' ' + n2ip(r.nh) : ''}${r.ad !== 1 ? ' ' + r.ad : ''}${r.track != null ? ' track ' + r.track : ''}${r.name ? ' name ' + r.name : ''}`); if (o[o.length - 1] !== '!') o.push('!');
  for (const [k, a] of Object.entries(d.acl)) b(`ip access-list ${a.std ? 'standard' : 'extended'} ${k}`, ...a.ent.map(e => ` ${e.seq} ${aceTxt(e, a.std)}`));
  for (const [k, s] of Object.entries(d.sla)) b(`ip sla ${k}`, ...(s.dst != null ? [` icmp-echo ${n2ip(s.dst)}${s.src ? ' source-interface ' + longIf(s.src) : ''}`, `  frequency ${s.freq}`] : []), ...(s.run ? [`ip sla schedule ${k} life forever start-time now`] : []));
  for (const [k, l] of Object.entries(d.rm)) for (const e of l) b(`route-map ${k} ${e.act} ${e.seq}`, ...(e.acl.length ? [' match ip address ' + e.acl.join(' ')] : []), ...(e.ifn.length ? [' match interface ' + e.ifn.map(longIf).join(' ')] : []));
  const T = d.ntp; b(...Object.entries(T.keys).map(([k, v]) => `ntp authentication-key ${k} ${v.a} ${enc7(v.s, hash(d.host) % 15)} 7`), ...(T.auth ? ['ntp authenticate'] : []), ...T.trust.map(k => 'ntp trusted-key ' + k), ...(T.log ? ['ntp logging'] : []), ...(T.src ? ['ntp source ' + longIf(T.src)] : []), ...Object.entries(T.ag).map(([k, v]) => `ntp access-group ${k} ${v}`), ...(T.master != null ? ['ntp master' + (T.master !== 8 ? ' ' + T.master : '')] : []), ...(T.upd ? ['ntp update-calendar'] : []), ...T.srv.map(a => `ntp ${a.peer ? 'peer' : 'server'} ${n2ip(a.ip)}${a.key != null ? ' key ' + a.key : ''}${a.prefer ? ' prefer' : ''}${a.iburst ? ' iburst' : ''}${a.src ? ' source ' + longIf(a.src) : ''}`));
  o.push('end'); return o.join('\n');
}

// ================================================================ lecture seule pour les objectifs, exports
const api = {
  D: (L, n) => L.D[n], ifc: (L, d, i) => L.D[d].ifs[i],
  ntp: (L, d) => L.c.ntp[d] || { st: 16, sync: false, ref: null, as: [] },
  as: (L, d, ip) => ((L.c.ntp[d] || { as: [] }).as.find(x => n2ip(x.ip) === ip)) || null,
  ptp: (L, d) => L.c.ptp[d] || null, gm: (L, d) => (L.c.ptp[d] ? L.c.ptp[d].gm.n : null),
  fh: (L, d, i, g, proto = 'hsrp') => L.c.fh.find(m => m.d === d && m.i === i && m.g === g && m.proto === proto) || null,
  role: (L, d, i, g, proto) => { const m = api.fh(L, d, i, g, proto); return m && m.up ? m.state : null; },
  actives: (L, seg, g, proto = 'hsrp') => L.c.fh.filter(m => m.seg === seg && m.g === g && m.proto === proto && (m.state === 'Active' || m.state === 'Master')).map(m => m.d),
  // essais sans effet de bord sur la table NAT, les compteurs ni l'horloge
  try: (L, f) => { const k = [L.D, L.st, L.cloud, L.c, L.quiet, L.seq, L.R]; L.D = clone(L.D); L.st = clone(L.st); L.cloud = clone(L.cloud); L.quiet = true; L.R = {}; try { return f(L); } finally { [L.D, L.st, L.cloud, L.c, L.quiet, L.seq, L.R] = k; } },
  flow: (L, from, ip, pr, dp) => api.try(L, () => flow(L, from, ip2n(ip), { pr: pr || 'icmp', dp })),
  ping: (L, from, ip, src) => api.try(L, () => ping(L, from, ip, src)).ok,
  // « et si… » : applique une panne sur une copie, recalcule, puis évalue
  what: (L, cut, f) => { const M = Object.assign({}, L, { D: clone(L.D), st: clone(L.st), cloud: clone(L.cloud), R: {}, quiet: true, ev: [] }); cut(M); compute(M); return f(M); },
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), n2ip, ip2n,
};
Object.assign(X, { HW, HOSTS, createLab, snapshot, restore, tick, compute, api, emit, ev, flow, ping, walk, lookup, owners, segOf, aclEval, trackUp, natIfIp, natRows, poolSize, mkIf, helloDebug, downMs, dsCmp, ds, eui, euiTxt, ACC, fmtClock, devMs, clkMark, zone, ntpOn, ntpTarget,
  ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, cidr, normIf, longIf, ifSort, ifMac, macDot, hms, pad, lpad, clone, hash, isDev, portNum, PORTN, HMAC, better, dec7, runCfg, runIf,
  show: { clock: showClock, ntpStatus: showNtpStatus, ntpAssoc: showNtpAssoc, ptpClock: showPtpClock, ptpParent: showPtpParent, ptpBrief: showPtpBrief, ptpPort: showPtpPort, natTr: showNatTr, natStat: showNatStat, standby: showStandby, vrrp: showVrrp, track: showTrack, sla: showSla, ipBrief: showIpBrief, route: showRoute, acl: showAcl, rm: showRm, log: showLog, arp: showArp, dbg: showDbg, version: showVersion } });
})(typeof window !== 'undefined' ? window : globalThis);
