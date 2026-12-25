/* Uptime — cours CCIE « Exploiter et prouver : journaux, sondes et captures » : modèle du réseau d'Aurora, sans DOM (G.COPS).
   Programme CCIE Enterprise Infrastructure v1.1, points 4.3, 4.6 et 4.7, IOS XE 17.9, IPv4 et IPv6.
   L'état persistant vit dans L.D (configurations, fichiers, journaux, captures), L.links et L.st ; compute(L) en dérive L.c :
   ports, adjacences OSPF, routes des deux familles, sondes, objets suivis et trajet réel de chaque trafic. NetFlow, SPAN, la
   capture embarquée et packet-trace lisent ces mêmes trajets : rien n'est écrit à l'avance.
   Une adresse IPv4 est un nombre et son masque aussi ; une adresse IPv6 est une chaîne canonique et son masque une longueur.
   Les sorties « show » sont en fin de fichier, la grammaire des commandes dans engine.js. */
(function (G) {
'use strict';
const X = G.COPS = {};

// ================================================================ utilitaires
const two = n => String(n).padStart(2, '0');
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ip2n = s => { const p = String(s == null ? '' : s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0) >>> 0; };
const n2ip = n => is6(n) ? n : [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const maskOf = l => l <= 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const lenOf = m => { let n = 0; for (let i = 31; i >= 0; i--) { if (m >>> i & 1) n++; else break; } return n; };
const isMask = m => m != null && maskOf(lenOf(m)) === m;
const is6 = a => typeof a === 'string';
// IPv6 : lecture, écriture à la manière d'IOS XE (majuscules, plus longue suite de zéros réduite), réseau d'une adresse
function big6(s) {
  s = String(s || '').toLowerCase(); if (!/^[0-9a-f:]+$/.test(s) || !s.includes(':') || s.split('::').length > 2 || s.includes(':::')) return null;
  const [h, z] = s.split('::'), A = h ? h.split(':') : [], B = z ? z.split(':') : []; if (z == null ? A.length !== 8 : A.length + B.length > 7) return null;
  const g = [...A, ...Array(8 - A.length - B.length).fill('0'), ...B]; return g.some(x => !/^[0-9a-f]{1,4}$/.test(x)) ? null : g.reduce((a, x) => a * 65536n + BigInt('0x' + x), 0n);
}
function txt6(b) {
  const g = Array.from({ length: 8 }, (_, k) => Number(b >> BigInt(16 * (7 - k)) & 65535n)); let at = -1, n = 1; for (let i = 0; i < 8; i++) { let k = i; while (k < 8 && !g[k]) k++; if (k - i > n) { at = i; n = k - i; } }
  const w = l => l.map(x => x.toString(16).toUpperCase()).join(':'); return at < 0 ? w(g) : w(g.slice(0, at)) + '::' + w(g.slice(at + n));
}
const ip6 = s => { const b = big6(s); return b == null ? null : txt6(b); }, adr = s => { const a = ip2n(s); return a != null ? a : ip6(s); };
const N6 = new Map(), net6 = (a, l) => { const k = a + '/' + l; let v = N6.get(k); if (v == null) { const s = BigInt(128 - l); v = txt6(big6(a) >> s << s); if (N6.size > 4000) N6.clear(); N6.set(k, v); } return v; };
const pfx6 = s => { const m = String(s).match(/^(.+)\/(\d{1,3})$/), a = m && +m[2] <= 128 ? ip6(m[1]) : null; return a == null ? null : { a, l: +m[2] }; };
const netOf = (a, m) => is6(a) ? net6(a, m) : (a & m) >>> 0;
const plen = (p, m) => is6(p) ? m : lenOf(m), pTxt = (p, m) => n2ip(p) + '/' + plen(p, m);
const ifA = (i, six) => six ? i.ip6 : i.ip, ifM = (i, six) => six ? i.l6 : i.mask, sfam = (a, b) => is6(a) === is6(b);
const same = (a, b, m) => a != null && b != null && sfam(a, b) && netOf(a, m) === netOf(b, m);
const cidr = s => { const [a, l] = String(s).split('/'); return { ip: ip2n(a), m: maskOf(+l), l: +l }; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const hms = s => { s = Math.max(0, Math.floor(s)); return s < 86400 ? [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':') : s < 604800 ? `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h` : `${s / 604800 | 0}w${(s % 604800) / 86400 | 0}d`; };
const clone = o => JSON.parse(JSON.stringify(o));

// ================================================================ matériel et postes d'Aurora
const RTP = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3'];
const SWP = [...Array.from({ length: 8 }, (_, k) => 'Gi1/0/' + (k + 1)), 'Te1/1/1', 'Te1/1/2'];
const HW = {
  'rt-siege01': { kind: 'rt', model: 'C8300-1N1S-4T2X', mac: '6c8b.d3f0.1100', sn: 'FDO2651M0A1', ports: RTP },
  'rt-stade01': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.2100', sn: 'FGL2614L1K2', ports: RTP },
  'op-a': { kind: 'rt', op: true, model: 'opérateur A', mac: '0011.92aa.0100', sn: '-', ports: RTP },
  'op-b': { kind: 'rt', op: true, model: 'opérateur B', mac: '0011.92bb.0100', sn: '-', ports: RTP },
  'sw-coeur01': { kind: 'sw', model: 'C9300-24T', mac: '7c21.0e4a.c100', sn: 'FOC2540L0C1', ports: SWP },
  'sw-acces07': { kind: 'sw', model: 'C9300-24P', mac: '7c21.0e4a.0700', sn: 'FOC2611L0A7', ports: SWP },
  'sw-dist01': { kind: 'sw', model: 'C9300-24T', mac: '7c21.0e4a.d100', sn: 'FOC2544L0D1', ports: SWP },
  'sw-stade01': { kind: 'sw', model: 'C9300-24P', mac: '7c21.0e4b.0100', sn: 'FOC2602L0S1', ports: SWP },
};
const HOSTS = {
  'srv-net01': { mac: 'bc:24:11:a1:00:70', role: 'robot de sauvegarde et d\'automatisation' },
  'adm-ql01': { mac: 'bc:24:11:5e:7a:01', role: 'poste d\'administration de Quentin' },
  'pc-thomas': { mac: 'f4:a8:0d:31:5e:07', role: 'portable de Thomas' },
  'pc-compta01': { mac: 'bc:24:11:70:0b:11', role: 'PC de la comptabilité' },
  'nas-video': { mac: '00:11:32:9c:04:15', role: 'NAS de la vidéo' },
  'web01': { mac: 'bc:24:11:a1:00:80', role: 'serveur web de la billetterie' },
  'mon01': { mac: 'bc:24:11:a1:00:50', role: 'supervision : syslog, SNMP, collecteur de flux' },
  'ids01': { mac: 'bc:24:11:a1:00:60', role: 'sonde d\'analyse de trafic' },
  'srv-stade01': { mac: 'bc:24:11:b4:00:10', role: 'serveur de billetterie du stade' },
  'borne-n01': { mac: '00:04:f2:b1:40:01', role: 'borne de contrôle d\'accès' },
};
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['vlan', 'Vl', 'Vlan'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+)*)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Gi', 'Te', 'Vl', 'Lo'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : 1); };
const macAdd = (m, k) => { const h = (parseInt(m.replace(/\./g, '').slice(4), 16) + k).toString(16).padStart(8, '0'); return m.slice(0, 4) + '.' + h.slice(0, 4) + '.' + h.slice(4); };
const ifMac = (d, ifn) => { const k = d.ports.indexOf(ifn); return macAdd(d.mac, k >= 0 ? k : 0x40 + (+ifn.replace(/\D/g, '') % 64)); };
const natMac = m => { const h = m.replace(/:/g, ''); return h.slice(0, 4) + '.' + h.slice(4, 8) + '.' + h.slice(8); };

// ================================================================ fabrication des équipements
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, mask: null, agIn: null, agOut: null, l2: false, mode: 'access', vlan: 1, allow: null, mtu: 1500, mss: null, unr: true, fnf: {}, hello: null, dead: null, cost: null, oa: null, p2p: false, ip6: null, l6: null, en6: false, ag6In: null, ag6Out: null, unr6: true, mtu6: null, fnf6: {}, pbr: null, pbr6: null }, o);
const LOG0 = () => ({ on: true, con: 7, mon: 7, buf: 7, size: 102400, trap: 6, hosts: [], src: null, orig: null, seq: false, fac: 'local7' });
const LINE0 = () => ({ tin: 'ssh', auth: 'login', a4: null, a6: null, to: [10, 0], syn: false });
const MG0 = () => ({ users: {}, dom: null, rsa: null, sshv: null, scp: false, aaa: { nm: false, login: null, exec: null }, nc: { on: false, a4: null, a6: null }, rc: { on: false, a4: null, a6: null }, web: { 80: false, 443: false, auth: null, a4: null, a6: null } });
const SNMP0 = () => ({ comm: {}, views: { v1default: [{ o: 'iso', inc: true }] }, groups: {}, users: {}, hosts: [], traps: [], loc: '', con: '', src: null, persist: false });
function mkDev(name) {
  const hw = HW[name], d = { kind: hw.kind, op: !!hw.op, name, host: hw.kind === 'sw' ? 'Switch' : 'Router', model: hw.model, mac: hw.mac, sn: hw.sn, ports: hw.ports, ifs: {}, vlans: { 1: { name: 'default' } },
    acl: {}, routes: [], trk: {}, sla: {}, react: {}, resp: false, slaLog: false, ospf: null, lg: LOG0(), snmp: SNMP0(), fnf: { rec: {}, exp: {}, mon: {}, smp: {} }, span: {}, ntp: [],
    clk: { off: 0, tz: 'UTC', h: 0, m: 0, sum: null }, ts: { log: { on: true, msec: true, local: false, tz: false }, debug: { on: true, msec: true, local: false, tz: false } },
    dbg: {}, cond: [], pt: { cond: [], on: false, n: 0, fia: false, pk: [] }, log: [], nlog: 0, saved: true, r6: false, acl6: {}, rmap: {}, perm: [], cap: {}, files: {}, arch: null, arl: [], arn: 0, clog: [], cln: 0, sess: 0, mg: MG0(), vty: Array.from({ length: 16 }, LINE0), con: LINE0() };
  hw.ports.forEach(p => { d.ifs[p] = mkIf({ shut: hw.kind === 'rt', l2: hw.kind === 'sw' }); });
  if (hw.kind === 'sw') d.ifs.Vl1 = mkIf({ shut: true });
  return d;
}
const isDev = d => !!d && d.kind !== 'host';
const devsOf = L => Object.values(L.D).filter(isDev);

// ================================================================ horloge et horodatage
const T0 = Date.UTC(2027, 5, 14, 6, 30, 0); // lundi 14 juin 2027, 8 h 30 à Paris
const nowMs = L => T0 + Math.floor(((L.base || 0) + (L.t || 0)) * 1000); // L.base : décalage de l'histoire, en secondes
// dernier dimanche du mois, 1 h UTC : bornes de l'heure d'été européenne
const lastSun = (y, m) => { const e = new Date(Date.UTC(y, m + 1, 0, 1)); return e.getTime() - e.getUTCDay() * 86400000; };
function zone(d, ms) {
  if (d.clk.sum) { const y = new Date(ms).getUTCFullYear(); if (ms >= lastSun(y, 2) && ms < lastSun(y, 9)) return { n: d.clk.sum, o: d.clk.h * 60 + d.clk.m + 60 }; }
  return { n: d.clk.tz, o: d.clk.h * 60 + (d.clk.h < 0 ? -d.clk.m : d.clk.m) };
}
function fmtClock(d, ms) { const z = zone(d, ms), t = new Date(ms + z.o * 60000); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.${String(t.getUTCMilliseconds()).padStart(3, '0')} ${z.n} ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; }
const devMs = (L, d) => nowMs(L) + d.clk.off;
const synced = d => d.ntp.length > 0;
function stamp(L, d, kind) {
  if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++;
  const f = d.ts[kind], no = d.lg.seq ? String(++d.nlog).padStart(6, '0') + ': ' : (d.nlog++, ''); if (!f.on) return no;
  const ms = devMs(L, d) + 12 + L.sn * 7, z = f.local ? zone(d, ms) : { n: 'UTC', o: 0 }, t = new Date(ms + z.o * 60000);
  return `${no}${synced(d) ? '' : '*'}${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${f.msec ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}${f.tz ? ' ' + z.n : ''}: `;
}
const hostTime = L => { const t = new Date(nowMs(L) + 7200000); return `${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}`; };
const LVL = ['emergencies', 'alerts', 'critical', 'errors', 'warnings', 'notifications', 'informational', 'debugging'];
const FAC = { kern: 0, daemon: 3, syslog: 5, local0: 16, local1: 17, local2: 18, local3: 19, local4: 20, local5: 21, local6: 22, local7: 23 };

/* Un message : gravité lue dans %FACILITE-n-MNEMONIQUE (7 pour un debug). Chaque destination a son propre seuil :
   tampon, terminal (si « terminal monitor » est actif) et serveurs syslog, joints pour de vrai par le réseau. */
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!isDev(d) || d.op || L.boot || L.dry) return; const m = line.match(/^%[A-Z0-9_]+-(\d)-/), sev = dbg ? 7 : m ? +m[1] : 6, g = d.lg, s = stamp(L, d, dbg ? 'debug' : 'log') + line; if (!g.on) return;
  if (g.buf != null && sev <= g.buf) { d.log.push(s); if (d.log.length > 100) d.log.shift(); }
  const r = L.R[dn]; if (!L.quiet && r && r.mon && g.mon != null && sev <= g.mon) r.out.push(s);
  if (g.trap != null && sev <= g.trap) for (const h of g.hosts) {
    const src = g.src && d.ifs[g.src] ? ifA(d.ifs[g.src], is6(h.ip)) : null, f = L.c && L.c.rt ? walk(L, dn, { pr: h.tr || 'udp', dp: h.port || 514, d: h.ip, s: src }) : { ok: false }, T = L.D[f.at];
    if (f.ok && T && T.inbox) { h.n = (h.n || 0) + 1; T.inbox.push({ t: hostTime(L), src: n2ip(f.p.s), org: g.orig === 'hostname' ? d.host : g.orig === 'ip' ? n2ip(f.p.s) : g.orig || '', pri: FAC[g.fac] * 8 + sev, sev, d: dn, m: s }); if (T.inbox.length > 160) T.inbox.shift(); }
  }
}
// notification SNMP (trap ou inform) vers chaque gestionnaire déclaré
function trap(L, dn, kind, txt) {
  const d = L.D[dn]; if (!isDev(d) || L.boot || L.dry || !d.snmp.traps.some(t => kind.startsWith(t))) return;
  for (const h of d.snmp.hosts) {
    const src = d.snmp.src && d.ifs[d.snmp.src] ? ifA(d.ifs[d.snmp.src], is6(h.ip)) : null, f = walk(L, dn, { pr: 'udp', dp: h.port || 162, d: h.ip, s: src }), T = L.D[f.at];
    const ok = f.ok && T && T.traps && (h.ver !== '3' || snmpUserOk(d, h)); h.n = (h.n || 0) + (ok ? 1 : 0); if (!ok) continue;
    T.traps.push({ t: hostTime(L), src: n2ip(f.p.s), d: dn, ver: h.ver, who: h.ver === '3' ? h.name : null, kind, inf: !!h.inf, txt }); if (T.traps.length > 60) T.traps.shift();
  }
}
const ev = (L, k, o) => { if (L.boot || L.dry) return; L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 300) L.ev.shift(); };

// ================================================================ création, sauvegarde, reprise
/* spec.net = { devs: [...], hosts: { nom: { ip: 'a.b.c.d/n', gw, svc: ['tcp/443'], ... } },
     links: [['équipement:interface', 'équipement:interface', { delay, loss, dead }]],
     cfg: { équipement: 'commandes IOS' }, run: { équipement: 'commandes privilégiées' }, traffic: [{ from, to, pr, sp, dp, pps, len, back: [pps, len] }], age, intro } */
function createLab(spec) {
  const net = spec.net || {}, L = { D: {}, R: {}, ev: [], t: 0, st: { up: {}, trk: {}, sla: {}, adj: {}, fnf: {}, drop: {}, rev: {} }, links: [], traffic: clone(net.traffic || []), quiet: true, boot: true, c: null, base: net.base || 0, spec: { id: spec.id, view: spec.view } };
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = h.ip ? cidr(h.ip) : { ip: null, m: 0 }, b = h.ip6 ? pfx6(h.ip6) : { a: null, l: 0 }; L.D[n] = Object.assign({ kind: 'host', name: n, mac: HOSTS[n].mac, role: HOSTS[n].role, svc: [] }, clone(h), { ip: a.ip, mask: a.m, gw: h.gw ? ip2n(h.gw) : null, ip6: b.a, l6: b.l, gw6: h.gw6 ? ip6(h.gw6) : null, files: {} }, n === 'mon01' ? { inbox: [], traps: [] } : {}); }
  const end = s => { const [d, i] = s.split(':'); return { d, i: i || 'eth0' }; };
  L.links = (net.links || []).map(([a, b, o]) => Object.assign({ a: end(a), b: end(b), delay: 0.3, loss: 0, dead: false, cut: false }, o));
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  compute(L); for (const [n, r] of Object.entries(net.run || {})) { const S = X.iosSession(L, n); S.mode = 'priv'; r.split('\n').forEach(l => X.iosExec(S, l.trim())); }
  L.t = net.age || 2400; compute(L);
  // ce que d'autres ont tapé avant l'arrivée de l'apprenant : même interpréteur, journaux et registre compris
  L.boot = false; for (const d of devsOf(L)) { d.saved = true; d.start = runCfg(L, d.name); }
  for (const p of net.past || []) { const S = X.iosSession(L, p.d); Object.assign(S, { mode: 'priv', user: p.u, vty: p.v || 'vty0', from: p.ip }); if (p.at) L.t = Math.max(L.t, p.at); p.c.split('\n').forEach(l => X.iosExec(S, l.trim())); L.t += 20; compute(L); }
  if (net.now) L.t = Math.max(L.t, net.now); L.boot = true; compute(L);
  for (const d of devsOf(L)) { if (!(net.past || []).some(p => p.d === d.name)) { d.saved = true; d.start = runCfg(L, d.name); } for (const n of Object.keys(d.ifs)) for (const f of ['fnf', 'fnf6']) for (const k of Object.keys(d.ifs[n][f])) L.st.fnf[d.name + '|' + n + '|' + (f === 'fnf' ? '' : '6') + k] = 0; }
  for (const r of Object.values(L.R)) { r.out.length = 0; r.mon = false; }
  L.boot = false; for (const [n, l] of net.intro || []) emit(L, n, l); for (const d of devsOf(L)) if (Object.keys(d.dbg).length) chatter(L, d);
  L.quiet = false; L.ev = []; L.ct = L.t; return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, links: L.links, ev: L.ev, t: L.t, st: L.st }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L; L.D = s.D; L.links = s.links || L.links; L.ev = s.ev || []; L.t = s.t || 0; L.st = s.st;
  L.dry = true; compute(L); L.dry = false; L.ct = L.t; for (const r of Object.values(L.R)) r.out.length = 0; return L;
}

// ================================================================ niveau 2 : ports, VLAN, diffusion
const linkOf = (L, d, i) => L.links.find(k => (k.a.d === d && k.a.i === i) || (k.b.d === d && k.b.i === i)) || null;
const farOf = (k, d, i) => k.a.d === d && k.a.i === i ? k.b : k.a;
const isPhy = i => /^(Gi|Te)/.test(i);
const isSpanDst = (d, n) => Object.values(d.span).some(s => (s.dst.ifs || []).some(x => x.i === n));
const allows = (i, v) => i.allow == null || i.allow.includes(v);
const carries = (d, n, v) => { const i = d.ifs[n]; return !!i && i.l2 && !!d.vlans[v] && !isSpanDst(d, n) && (i.mode === 'trunk' ? allows(i, v) : i.vlan === v); };
function phyUp(L, dn, n) {
  const d = L.D[dn]; if (isDev(d) && (!d.ifs[n] || d.ifs[n].shut)) return false; const k = linkOf(L, dn, n); if (!k || k.cut) return false;
  const f = farOf(k, dn, n), o = L.D[f.d]; return !!o && (!isDev(o) ? !o.off : !!o.ifs[f.i] && !o.ifs[f.i].shut);
}
function ifUp(L, dn, n) {
  const d = L.D[dn], i = d.ifs[n]; if (!i || i.shut) return false; if (/^Lo/.test(n)) return true; if (/^Nu/.test(n)) return true;
  if (/^Vl/.test(n)) { const v = +n.slice(2); return !!d.vlans[v] && d.ports.some(p => carries(d, p, v) && phyUp(L, dn, p)); }
  return phyUp(L, dn, n);
}
const ifState = (L, dn, n) => { const d = L.D[dn], i = d.ifs[n]; if (i.shut) return ['administratively down', 'down']; const u = ifUp(L, dn, n); return isSpanDst(d, n) && u ? ['up', 'down'] : u ? ['up', 'up'] : /^Vl/.test(n) ? ['up', 'down'] : ['down', 'down']; };
/* Diffuse une trame depuis une interface de niveau 3 (ou un VLAN) et rend toutes les arrivées possibles :
   { d, i, ev: [{ d, i, dir, v }], delay, loss, dead }. onSw(d, v) est appelé pour chaque commutateur qui reçoit le VLAN. */
function sends(L, d0, if0, onSw) {
  const out = [], seen = new Set(); const vl = /^Vl/.test(if0) ? +if0.slice(2) : null;
  const tx = (dn, n, v, s) => {
    if (!phyUp(L, dn, n)) return; const k = linkOf(L, dn, n), f = farOf(k, dn, n), me = L.D[dn], o = L.D[f.d], i = isDev(me) ? me.ifs[n] : null, tag = i && i.l2 && i.mode === 'trunk' && v !== 1 ? v : null;
    const z = { delay: s.delay + k.delay, loss: 1 - (1 - s.loss) * (1 - k.loss), dead: s.dead || k.dead, ev: s.ev.concat({ d: dn, i: n, dir: 'tx', v: i && i.l2 ? v : null }) };
    if (!isDev(o)) { z.ev.push({ d: f.d, i: f.i, dir: 'rx', v: null }); if (tag == null) out.push(Object.assign({ d: f.d, i: f.i }, z)); return; }
    const p = o.ifs[f.i]; if (!p.l2) { z.ev.push({ d: f.d, i: f.i, dir: 'rx', v: null }); if (tag == null) out.push(Object.assign({ d: f.d, i: f.i }, z)); return; }
    if (isSpanDst(o, f.i)) return; const w = p.mode === 'trunk' ? (tag == null ? 1 : tag) : tag == null ? p.vlan : null; if (w == null || !o.vlans[w] || (p.mode === 'trunk' && !allows(p, w))) return;
    z.ev.push({ d: f.d, i: f.i, dir: 'rx', v: w }); sw(f.d, w, f.i, z);
  };
  const sw = (dn, v, from, s) => {
    if (seen.has(dn + '|' + v)) return; seen.add(dn + '|' + v); const d = L.D[dn]; if (onSw && !onSw(d, v)) return; const svi = d.ifs['Vl' + v]; if (svi && !svi.shut && from) out.push(Object.assign({ d: dn, i: 'Vl' + v }, s));
    for (const p of d.ports) if (p !== from && carries(d, p, v)) tx(dn, p, v, s);
  };
  const z0 = { ev: [], delay: 0, loss: 0, dead: false }; if (vl != null) sw(d0, vl, null, z0); else tx(d0, if0, null, z0); return out;
}
const owns = (L, a, ip) => { const o = L.D[a.d], x = is6(ip); return !isDev(o) ? a.i === 'eth0' && ifA(o, x) === ip && !o.off : ifA(o.ifs[a.i], x) === ip; };

// ================================================================ listes d'accès
const PORTN = { www: 80, domain: 53, ntp: 123, smtp: 25, telnet: 23, syslog: 514, snmp: 161, snmptrap: 162 };
const portNum = p => PORTN[p] != null ? PORTN[p] : +p;
const wcOk = (ip, a) => a === 'any' || (is6(ip) !== is6(a[0]) ? false : is6(ip) ? same(ip, a[0], a[1]) : ((ip ^ a[0]) & ~a[1]) === 0);
function aceHit(e, p, std) {
  if (e.rem != null) return false; if (std) return wcOk(p.s, e.s); if (e.pr !== 'ip' && e.pr !== 'ipv6' && e.pr !== p.pr) return false; if (e.ic && e.ic !== p.ic) return false;
  return wcOk(p.s, e.s) && wcOk(p.d, e.d) && (e.sp == null || +p.sp === portNum(e.sp)) && (e.dp == null || (e.dp2 != null ? +p.dp >= portNum(e.dp) && +p.dp <= portNum(e.dp2) : +p.dp === portNum(e.dp)));
}
// renvoie true (permit), false (deny, explicite ou implicite) ou null (liste absente)
function aclEval(d, name, p, count) {
  const a = (is6(p.s) || is6(p.d) ? d.acl6 : d.acl)[name]; if (!a || !a.ent.some(e => e.rem == null)) return null;
  for (const e of a.ent) if (aceHit(e, p, a.std)) { if (count) e.hits = (e.hits || 0) + 1; return e.act === 'permit'; }
  return false;
}
const agOk = (d, name, p, count) => !name || aclEval(d, name, p, count) !== false;

// ================================================================ OSPF : voisinages et plus courts chemins
const ospfArea = (d, n) => { const i = d.ifs[n]; if (!d.ospf || i.ip == null) return null; if (i.oa != null) return i.oa; const w = d.ospf.nets.find(x => ((i.ip ^ x.p) & ~x.w) === 0); return w ? w.a : null; };
const rid = d => { const l = Object.keys(d.ifs).filter(n => /^Lo/.test(n) && d.ifs[n].ip != null).map(n => d.ifs[n].ip), a = l.length ? l : Object.values(d.ifs).map(i => i.ip || 0); return d.ospf && d.ospf.rid != null ? d.ospf.rid : Math.max(...a); };
const hel = i => i.hello || 10, ded = i => i.dead || 4 * hel(i);
function ospfAdj(L) {
  const A = {}; for (const d of devsOf(L)) A[d.name] = [];
  for (const d of devsOf(L)) for (const n of Object.keys(d.ifs)) {
    const a = ospfArea(d, n); if (a == null || !L.c.up[d.name + '|' + n] || /^(Lo|Nu)/.test(n) || d.ospf.passive.includes(n)) continue; const i = d.ifs[n];
    for (const z of sends(L, d.name, n)) {
      const o = L.D[z.d]; if (!isDev(o) || !o.ospf || z.dead) continue; const b = ospfArea(o, z.i), j = o.ifs[z.i]; if (b == null || o.ospf.passive.includes(z.i) || !L.c.up[z.d + '|' + z.i]) continue;
      const blk = (x, src, l) => l && !agOk(x, l, { pr: 'ospf', s: src, d: ip2n('224.0.0.5') }), why = blk(d, j.ip, i.agIn) || blk(o, i.ip, j.agIn) ? 'acl' : a !== b ? 'area' : hel(i) !== hel(j) || ded(i) !== ded(j) ? 'timer' : i.mask !== j.mask ? 'mask' : null;
      A[d.name].push({ i: n, o: z.d, oi: z.i, ip: j.ip, why, heard: !blk(d, j.ip, i.agIn), st: why ? null : i.mtu !== j.mtu ? 'EXSTART' : 'FULL' });
    }
  }
  return A;
}
const cost = i => i.cost || 1;
function ospfRoutes(L, d) {
  if (!d.ospf) return []; const dist = { [d.name]: 0 }, via = {}, todo = new Set([d.name]), done = new Set();
  while (todo.size) {
    const u = [...todo].sort((a, b) => dist[a] - dist[b])[0]; todo.delete(u); done.add(u);
    for (const x of L.c.adj[u]) { if (x.st !== 'FULL' || done.has(x.o)) continue; const c = dist[u] + cost(L.D[u].ifs[x.i]); if (dist[x.o] == null || c < dist[x.o]) { dist[x.o] = c; via[x.o] = u === d.name ? { ifn: x.i, nh: x.ip } : via[u]; todo.add(x.o); } }
  }
  const out = {}; for (const o of Object.keys(via)) for (const n of Object.keys(L.D[o].ifs)) { const i = L.D[o].ifs[n]; if (ospfArea(L.D[o], n) == null || !L.c.up[o + '|' + n]) continue; const m = /^Lo/.test(n) ? 0xffffffff : i.mask, p = netOf(i.ip, m), c = dist[o] + cost(i), k = p + '/' + m; if (!out[k] || c < out[k].met) out[k] = Object.assign({ code: 'O', p, m, ad: 110, met: c }, via[o]); }
  return Object.values(out);
}

// ================================================================ routage
function trackUp(L, d, n) { const s = L.st.trk[d.name + '|' + n]; return !d.trk[n] || !s ? true : s.u; }
function routesOf(L, d) {
  const con = []; for (const [n, i] of Object.entries(d.ifs)) if (i.ip != null && L.c.up[d.name + '|' + n]) con.push({ code: 'C', p: netOf(i.ip, i.mask), m: i.mask, ifn: n, nh: null, ad: 0, met: 0 }, ...(i.mask === 0xffffffff ? [] : [{ code: 'L', p: i.ip, m: 0xffffffff, ifn: n, nh: null, ad: 0, met: 0 }]));
  for (const [n, i] of Object.entries(d.ifs)) if (i.ip6 != null && L.c.up[d.name + '|' + n]) con.push({ code: i.l6 === 128 ? 'LC' : 'C', p: netOf(i.ip6, i.l6), m: i.l6, ifn: n, nh: null, ad: 0, met: 0 }, ...(i.l6 === 128 ? [] : [{ code: 'L', p: i.ip6, m: 128, ifn: n, nh: null, ad: 0, met: 0 }]));
  const best = {}, put = r => { const k = r.p + '/' + r.m; if (!best[k] || r.ad < best[k].ad) best[k] = r; };
  for (const r of d.routes) { if (r.track != null && !trackUp(L, d, r.track)) continue; let ifn = r.ifn; if (ifn && ifn !== 'Nu0' && !L.c.up[d.name + '|' + ifn]) continue; if (!ifn) { const c = con.find(x => x.code === 'C' && same(x.p, r.nh, x.m)); if (!c) continue; ifn = c.ifn; } put({ code: 'S', p: r.p, m: r.m, ifn, nh: r.nh, ad: r.ad, met: 0, trk: r.track }); }
  ospfRoutes(L, d).forEach(put); for (const c of con) delete best[c.p + '/' + c.m]; return con.concat(Object.values(best));
}
function lookup(L, d, dst) { let b = null; const x = is6(dst); for (const r of L.c.rt[d.name] || []) if (is6(r.p) === x && netOf(dst, r.m) === r.p && (!b || plen(r.p, r.m) > plen(b.p, b.m))) b = r; return b; }
/* Policy-based routing : la route-map de l'interface d'entrée passe avant la table. Rend { ifn, nh, pbr } ou null (routage
   normal). « verify-availability … track N » ne retient un prochain saut que si son objet est Up. */
function policy(L, d, i, p) {
  const six = is6(p.d), rm = i && (six ? i.pbr6 : i.pbr); if (!rm) return null;
  for (const e of d.rmap[rm] || []) {
    const m = six ? e.m6 : e.m4; if (m && aclEval(d, m, p) !== true) continue; if (!m && (six ? e.m4 : e.m6)) continue; if (e.act === 'deny') return null;
    const v = e.ver.filter(z => is6(z.nh) === six).sort((a, b) => a.seq - b.seq).find(z => d.trk[z.trk] && trackUp(L, d, z.trk)), nh = v ? v.nh : six ? e.nh6 : e.nh4; if (nh == null) return null;
    const r = lookup(L, d, nh); return r && /C/.test(r.code) ? { ifn: r.ifn, nh, pbr: rm } : null;
  }
  return null;
}

// ================================================================ acheminement paquet par paquet
/* p = { pr, s, sp, d, dp, ic, len, df }. Rend le trajet : hops (adresses d'entrée des routeurs), evs (trames vues par
   chaque port, pour SPAN), l3 (interfaces d'entrée et de sortie des routeurs, pour NetFlow), et la raison d'un échec. */
function walk(L, from, p0) {
  const p = Object.assign({ pr: 'icmp', len: 100 }, p0), six = is6(p.d), hops = [], evs = [], l3 = []; let at = from, inIf = null, delay = 0, keep = 1;
  const R = x => Object.assign({ at, p, hops, evs, l3, delay, keep, inIf }, x), bad = (why, x) => R(Object.assign({ ok: false, why }, x));
  if (p.d == null) return bad('nohost');
  if (p.s == null) { const d = L.D[from]; if (!isDev(d)) p.s = ifA(d, six); else { const r = lookup(L, d, p.d); if (!r) return bad('noroute'); p.s = r.ifn === 'Nu0' ? (six ? '::' : 0) : ifA(d.ifs[r.ifn], six); } if (p.s == null) return bad('nogw'); }
  const send = (n, nh) => { const a = sends(L, at, n).find(z => owns(L, z, nh)); if (!a) return 'noarp'; evs.push(...a.ev); delay += a.delay; keep *= 1 - a.loss; if (a.dead) return 'lost'; at = a.d; inIf = a.i; return null; };
  for (let n = 0; n < 30; n++) {
    const d = L.D[at];
    if (!isDev(d)) {
      if (ifA(d, six) === p.d) return R({ ok: true }); if (n) return bad('nohost'); const nh = same(ifA(d, six), p.d, six ? d.l6 : d.mask) ? p.d : six ? d.gw6 : d.gw; if (nh == null) return bad('nogw'); const f = send('eth0', nh); if (f) return bad(f); continue;
    }
    const i = inIf ? d.ifs[inIf] : null, gi = i && (six ? i.ag6In : i.agIn);
    if (i) { hops.push({ d: at, i: inIf, ip: ifA(i, six) }); if (gi && !agOk(d, gi, p, !L.dry)) return bad('acl', { acl: gi, dir: 'in' }); }
    if (Object.entries(d.ifs).some(([k, z]) => ifA(z, six) === p.d && L.c.up[at + '|' + k])) { l3.push({ d: at, in: inIf, out: null }); return R({ ok: true, local: true }); }
    if (i && six && !d.r6) { l3.push({ d: at, in: inIf, out: null }); return bad('noroute'); }
    const pb = policy(L, d, i, p), r = pb || lookup(L, d, p.d); l3.push(Object.assign({ d: at, in: inIf, out: r ? r.ifn : null }, pb && { pbr: pb.pbr })); if (!r) return bad('noroute'); if (r.ifn === 'Nu0') return bad('null');
    const o = d.ifs[r.ifn], go = six ? o.ag6Out : o.agOut, mtu = six ? o.mtu6 || 1500 : o.mtu; if (i && go && !agOk(d, go, p, !L.dry)) return bad('acl', { acl: go, dir: 'out' }); if (p.df && p.len > mtu) return bad('mtu', { mtu, oif: r.ifn });
    const f = send(r.ifn, r.nh != null ? r.nh : p.d); if (f) return bad(f);
  }
  return bad('ttl');
}
// le routeur qui jette un paquet peut-il prévenir l'émetteur ? (« no ip unreachables », puis la route de retour)
function tells(L, w, from) {
  if (w.ok || w.at === from || !isDev(L.D[w.at]) || !['acl', 'noroute', 'null', 'mtu', 'ttl'].includes(w.why)) return false; const i = L.D[w.at].ifs[w.inIf], six = is6(w.p.s); if (!i || (!(six ? i.unr6 : i.unr) && w.why !== 'ttl') || ifA(i, six) == null) return false;
  return walk(L, w.at, { pr: 'icmp', ic: w.why === 'ttl' ? 'ttl-exceeded' : 'unreachable', s: ifA(i, six), d: w.p.s }).ok;
}
function flow(L, from, dst, o = {}) {
  const pr = o.pr || 'icmp', sp = o.sp || (pr === 'icmp' ? null : 49152 + hash(from + dst + (o.dp || '')) % 9000), a = walk(L, from, { pr, sp, dp: o.dp, d: dst, s: o.src == null ? null : o.src, ic: pr === 'icmp' ? 'echo' : null, len: o.len, df: o.df });
  if (!a.ok) { const t = tells(L, a, from); return Object.assign(a, { way: 'aller', told: t, code: !t ? '.' : a.why === 'mtu' ? 'M' : a.why === 'ttl' ? '&' : 'U' }); }
  const T = L.D[a.at]; if (pr === 'tcp' || pr === 'udp') { const open = !isDev(T) ? (T.svc || []).includes(pr + '/' + o.dp) : portOpen(T, pr, o.dp, a.p.s, a.p.d, o.sla); if (!open) return Object.assign(a, { ok: false, way: 'aller', why: 'closed', code: 'U' }); }
  const b = walk(L, a.at, { pr, s: a.p.d, sp: o.dp, d: a.p.s, dp: sp, ic: pr === 'icmp' ? 'echo-reply' : null, len: o.len });
  const x = { hops: a.hops, at: a.at, p: a.p, rtt: a.delay + b.delay, keep: a.keep * b.keep, back: b, a }; return !b.ok || b.at !== from ? Object.assign(x, { ok: false, way: 'retour', why: b.why || 'mismatch', acl: b.acl, where: b.at, code: '.' }) : Object.assign(x, { ok: true, code: '!' });
}
/* Transfert TCP : poignée de main en petits paquets, puis segments pleins avec le bit DF. La MSS annoncée peut être
   réduite par « ip tcp adjust-mss » ; sinon l'émetteur compte sur le message ICMP « fragmentation needed » (PMTUD). */
function tcpBulk(L, from, dst, port) {
  const r = flow(L, from, dst, { pr: 'tcp', dp: port, len: 60 }); if (!r.ok) return r; let len = 1500; for (const h of r.a.l3) for (const n of [h.in, h.out]) { const i = n && L.D[h.d].ifs[n]; if (i && i.mss) len = Math.min(len, i.mss + 40); }
  for (let k = 0; k < 3; k++) { const a = walk(L, from, Object.assign({}, r.a.p, { len, df: true })), b = a.ok ? walk(L, r.at, Object.assign({}, r.back.p, { len, df: true })) : a; if (b.ok) return Object.assign(r, { len }); const bad = a.ok ? b : a; if (bad.why !== 'mtu' || !tells(L, bad, a.ok ? r.at : from)) return Object.assign(r, { ok: false, stall: true, why: bad.why }); len = bad.mtu; }
  return Object.assign(r, { ok: false, stall: true });
}
const snmpOn = d => Object.keys(d.snmp.comm).length > 0 || Object.keys(d.snmp.groups).length > 0;

// ================================================================ IP SLA et objets suivis
const SRTT = (L, k, r) => Math.max(1, Math.round(r.rtt + hash(k + Math.floor(L.t / 5)) % 2));
const UDPS = ['udp-jitter', 'udp-echo'], CTL = [...UDPS, 'tcp-connect']; // opérations qui parlent d'abord au responder (UDP 1967)
function slaRun(L, d, n, s) {
  if (!s.run || !s.type) return { rc: 'Unknown' }; const src = s.src && d.ifs[s.src] ? ifA(d.ifs[s.src], is6(s.dst)) : s.sip; if (s.src && (!L.c.up[d.name + '|' + s.src] || src == null)) return { rc: 'Timeout' };
  if (CTL.includes(s.type) && s.ctl !== false && !flow(L, d.name, s.dst, { src, pr: 'udp', dp: 1967 }).ok) return { rc: 'No connection' };
  const o = { 'icmp-echo': {}, 'udp-jitter': { pr: 'udp', dp: s.port }, 'udp-echo': { pr: 'udp', dp: s.port }, 'tcp-connect': { pr: 'tcp', dp: s.port }, http: { pr: 'tcp', dp: 80 } }[s.type], r = flow(L, d.name, s.dst, Object.assign({ src, sla: s.ctl !== false }, o));
  if (!r.ok) return { rc: s.type === 'tcp-connect' && r.why === 'closed' ? 'No connection' : 'Timeout' }; const rtt = SRTT(L, d.name + n, r);
  return rtt > s.tmo ? { rc: 'Timeout' } : { rc: rtt > s.thr ? 'Over threshold' : 'OK', rtt, loss: 1 - r.keep };
}
const slaOk = (r, what) => !!r && (r.rc === 'OK' || (what === 'reachability' && r.rc === 'Over threshold'));
const trkOpt = { and: 'boolean and', or: 'boolean or', pct: 'threshold percentage', wgt: 'threshold weight' }, WHAT = { ip: 'ip routing', ip6: 'ipv6 routing', line: 'line-protocol' };
const trkSum = (L, d, t) => { const u = t.obj.filter(o => d.trk[o.n] && trackUp(L, d, o.n)); return t.op === 'wgt' ? u.reduce((a, o) => a + (o.w || 10), 0) : t.obj.length ? Math.round(100 * u.length / t.obj.length) : 0; };
function trkRaw(L, d, t, was) {
  if (t.k === 'if') return !!L.c.up[d.name + '|' + t.ifn] && (t.what === 'line' || ifA(d.ifs[t.ifn], t.what === 'ip6') != null); if (t.k === 'route') return L.c.rt[d.name].some(x => x.p === t.p && x.m === t.m && x.ifn !== 'Nu0');
  if (t.k === 'sla') return slaOk(L.c.sla[d.name + '|' + t.n], t.what); if (!t.obj.length) return false; const v = t.obj.map(o => { const u = d.trk[o.n] ? trackUp(L, d, o.n) : false; return o.not ? !u : u; });
  // entre les deux seuils, l'objet garde son état : c'est ce qui l'empêche de battre
  if (t.op === 'and') return v.every(Boolean); if (t.op === 'or') return v.some(Boolean); if (t.up == null) return false; const x = trkSum(L, d, t); return x >= t.up ? true : x <= (t.dn == null ? t.up - 1 : t.dn) ? false : !!was;
}
const trkName = t => t.k === 'if' ? `interface ${t.ifn} ${WHAT[t.what]}` : t.k === 'route' ? `ip${is6(t.p) ? 'v6' : ''} route ${pTxt(t.p, t.m)} reachability` : t.k === 'sla' ? `ip sla ${t.n} ${t.what}` : 'list ' + trkOpt[t.op];

// ================================================================ boucle de calcul
function compute(L) {
  const c = L.c = { up: {}, rt: {}, sla: {}, adj: {}, flap: false }, D = devsOf(L);
  for (const d of D) for (const n of Object.keys(d.ifs)) {
    const k = d.name + '|' + n, u = c.up[k] = ifUp(L, d.name, n), was = L.st.up[k]; L.st.up[k] = { u, t: was && was.u === u ? was.t : L.t };
    if (!was || was.u === u || L.boot) continue; (c.chg = c.chg || []).push([d, n, u]);
  }
  for (const d of D) c.rt[d.name] = [];
  c.adj = ospfAdj(L); const step = () => { for (const d of D) c.rt[d.name] = routesOf(L, d); }; step();
  let old = null; const seen = [];
  for (let r = 0; r < 8; r++) {
    const dry = L.dry; L.dry = true; for (const d of D) for (const [n, s] of Object.entries(d.sla)) c.sla[d.name + '|' + n] = slaRun(L, d, n, s); L.dry = dry;
    let mv = false; for (const d of D) for (const [n, t] of Object.entries(d.trk)) {
      const k = d.name + '|' + n, s = L.st.trk[k], raw = trkRaw(L, d, t, s && s.u); if (!s) { L.st.trk[k] = { u: raw, since: L.t, n: 1, pend: null }; mv = true; continue; } if (s.u === raw) { s.pend = null; continue; }
      const w = raw ? t.du || 0 : t.dd || 0; if (w && !L.instant && !L.boot) { if (s.pend == null) s.pend = L.t; if (L.t - s.pend < w) continue; }
      if (r < 4) emit(L, d.name, `%TRACK-6-STATE: ${n} ${trkName(t)} ${s.u ? 'Up' : 'Down'} -> ${raw ? 'Up' : 'Down'}`); Object.assign(s, { u: raw, since: L.t, n: s.n + 1, pend: null }); mv = true;
    }
    step(); if (!mv) break; const sig = JSON.stringify(Object.values(L.st.trk).map(s => s.u)); if (seen.includes(sig) && sig !== old) c.flap = true; seen.push(sig); old = sig;
  }
  for (const [d, n, u] of c.chg || []) {
    const a = d.ifs[n].shut, l = longIf(n); if (!/^(Vl|Lo)/.test(n)) emit(L, d.name, a ? `%LINK-5-CHANGED: Interface ${l}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${l}, changed state to ${u ? 'up' : 'down'}`);
    emit(L, d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${l}, changed state to ${u ? 'up' : 'down'}`); trap(L, d.name, 'snmp link' + (u ? 'up' : 'down'), `ifDescr = ${l}, ifOperStatus = ${u ? 'up(1)' : 'down(2)'}`);
  }
  for (const d of D) {
    const now = {}; for (const x of c.adj[d.name]) if (x.st === 'FULL') now[x.i + '|' + x.o] = x; const was = L.st.adj[d.name] || {}, P = d.ospf && d.ospf.pid;
    for (const k of Object.keys(now)) if (!was[k]) emit(L, d.name, `%OSPF-5-ADJCHG: Process ${P}, Nbr ${n2ip(rid(L.D[now[k].o]))} on ${longIf(now[k].i)} from LOADING to FULL, Loading Done`); for (const k of Object.keys(was)) if (!now[k] && P) emit(L, d.name, `%OSPF-5-ADJCHG: Process ${P}, Nbr ${was[k]} on ${longIf(k.split('|')[0])} from FULL to DOWN, Neighbor Down: ${c.up[d.name + '|' + k.split('|')[0]] ? 'Dead timer expired' : 'Interface down or detached'}`);
    L.st.adj[d.name] = Object.fromEntries(Object.keys(now).map(k => [k, n2ip(rid(L.D[now[k].o]))]));
  }
  for (const d of D) for (const [n, s] of Object.entries(d.sla)) slaStat(L, d, n, s);
  const dry = L.dry; L.dry = true;
  c.tr = L.traffic.flatMap((f, k) => {
    const S = L.D[f.from], T = L.D[f.to], icmp = f.pr === 'icmp', sp = icmp ? 0 : f.sp || 49152 + hash(f.from + f.to + f.dp) % 9000, pr = f.pr || 'tcp', dst = f.dst ? adr(f.dst) : f.v6 ? T.ip6 : T.ip, src = ifA(S, is6(dst)), a = walk(L, f.from, { pr, sp, dp: icmp ? 2048 : f.dp, d: dst, s: src, ic: pr === 'icmp' ? 'echo' : null, len: f.len }), o = [{ f, k, w: a, pps: f.pps || 10, len: f.len || 400, tos: f.tos || 0 }];
    if (a.ok && f.back) o.push({ f, k, rev: true, w: walk(L, a.at, { pr, sp: icmp ? 0 : f.dp, dp: sp, d: src, s: dst, ic: pr === 'icmp' ? 'echo-reply' : null, len: f.back[1] }), pps: f.back[0], len: f.back[1], tos: f.tos || 0 });
    if (pr === 'tcp' && !(a.ok && (!o[1] || o[1].w.ok))) o.forEach((x, z) => { x.syn = z ? 'SYN, ACK' : 'SYN'; x.len = 60; x.pps = Math.min(x.pps, 2); }); return o;
  });
  L.dry = dry;
}
// compteurs d'une opération IP SLA, messages de réaction (%RTT) au changement d'état
function slaStat(L, d, n, s) {
  const k = d.name + '|' + n, r = L.c.sla[k]; if (!s.run) { delete L.st.sla[k]; return; } const z = L.st.sla[k] = L.st.sla[k] || { ok: 0, ko: 0, start: L.t, last: -1, rc: null }, tours = Math.floor((L.t - z.start) / s.freq); if (z.rc === r.rc && tours === z.last) return;
  const add = z.last < 0 ? 1 : Math.max(z.rc === r.rc ? 0 : 1, tours - z.last), good = r.rc === 'OK' || r.rc === 'Over threshold'; if (good) z.ok += add; else z.ko += add; const was = z.rc; Object.assign(z, { rc: r.rc, rtt: r.rtt, loss: r.loss || 0, last: tours, at: L.t });
  const x = d.react[n]; if (!d.slaLog || !x || !was) return; const bad = v => x.what === 'timeout' ? v === 'Timeout' : x.what === 'connectionLoss' ? v === 'No connection' : v === 'Over threshold'; if (bad(was) !== bad(r.rc)) emit(L, d.name, `%RTT-3-IPSLATHRESHOLD: IP SLAs(${n}): Threshold ${bad(r.rc) ? 'Occurred' : 'Cleared'} for ${x.what}`);
}
function tick(L, ms) {
  live(L); const t0 = L.t; L.t += Math.min(5000, ms || 1000) / 1000; const b = n => Math.floor(L.t / n) !== Math.floor(t0 / n); let ch = false;
  live(L); if (undo(L)) ch = true; if (b(5) || Object.values(L.st.trk).some(s => s.pend != null)) { compute(L); ch = true; } if (b(5)) for (const d of devsOf(L)) if (Object.keys(d.dbg).length) { chatter(L, d); ch = true; } return ch;
}
// une ligne de commande prend quelques secondes de la vie du réseau
function spend(L, s) { L.t += s; live(L); undo(L); compute(L); }

// ================================================================ débogage : plan de contrôle seulement
/* Comme sur IOS XE, « debug ip packet » ne montre que les paquets traités par le processeur (émis par le routeur ou
   destinés à lui) : le trafic qui le traverse est commuté par le matériel et reste invisible. */
const condOk = (d, i, ips) => { const a = d.cond.filter(x => x.k === 'if'), b = d.cond.filter(x => x.k === 'ip'); const h = a.find(x => x.v === i) || b.find(x => (ips || []).includes(x.v)); if (h) h.n = (h.n || 0) + 1; return (!a.length && !b.length) || !!h; };
const L4 = p => p.pr === 'icmp' ? `    ICMP type=${p.ic === 'echo-reply' ? 0 : p.ic === 'unreachable' ? 3 : p.ic === 'ttl-exceeded' ? 11 : 8}, code=${p.ic === 'unreachable' ? 13 : 0}` : p.pr === 'ospf' ? '    , proto=89' : `    ${p.pr.toUpperCase()} src=${p.sp || 49160}, dst=${p.dp || 0}${p.pr === 'tcp' ? ', seq=' + hash('s' + p.sp) + ', ack=' + hash('a' + p.sp) + ', win=4128 ACK' : ''}`;
function dbgPkt(L, d, p, i, out) {
  const B = !is6(p.s) && d.dbg['ip packet']; if (B && (!B.acl || aclEval(d, B.acl, p) === true) && condOk(d, i, [p.s, p.d])) {
    const mc = p.d >>> 28 === 14; emit(L, d.name, `IP: s=${n2ip(p.s)} (${out ? 'local' : longIf(i)}), d=${n2ip(p.d)}${out ? ` (${longIf(i)})` : ''}, len ${p.len || 100}, ${out ? 'sending' + (mc ? ' broad/multicast' : '') : 'rcvd ' + (mc ? 0 : 3)}`, true); if (B.det) emit(L, d.name, L4(p), true);
  }
  if (is6(p.s)) { if (d.dbg['ipv6 icmp'] && p.pr === 'icmp' && condOk(d, i, [p.s, p.d])) emit(L, d.name, `ICMPv6: ${out ? 'Sent' : 'Received'} ${p.ic === 'echo-reply' ? 'echo reply' : p.ic === 'unreachable' ? 'Unreachable code 1' : 'echo request'}, Src=${p.s}, Dst=${p.d}`, true); return; }
  if (d.dbg['ip icmp'] && p.pr === 'icmp' && condOk(d, i, [p.s, p.d])) emit(L, d.name, p.ic === 'unreachable' ? `ICMP: dst (${n2ip(p.d)}) administratively prohibited unreachable ${out ? 'sent to' : 'rcv from'} ${n2ip(out ? p.d : p.s)}` : `ICMP: echo${p.ic === 'echo-reply' ? ' reply' : ''} ${out ? 'sent' : 'rcvd'}, src ${n2ip(p.s)}, dst ${n2ip(p.d)}, topology BASE, dscp 0 topoid 0`, true);
}
// paquets d'un essai (ping) vus par les équipements qui l'émettent ou le reçoivent
function dbgFlow(L, from, r) {
  if (!r.p && !r.a) return; const w = r.a || r, D = L.D[from], T = L.D[w.at], p = w.p, rp = Object.assign({}, p, { s: p.d, d: p.s, sp: p.dp, dp: p.sp, ic: 'echo-reply' });
  if (isDev(D) && w.l3[0] && w.l3[0].out) { dbgPkt(L, D, p, w.l3[0].out, true); if (r.ok) dbgPkt(L, D, rp, r.back.inIf, false); }
  if (isDev(T) && w.at !== from) { if (w.ok) { dbgPkt(L, T, p, w.inIf, false); if (r.back && r.back.l3[0] && r.back.l3[0].out) dbgPkt(L, T, rp, r.back.l3[0].out, true); } else if (w.why === 'acl' && r.told && T.dbg['ip icmp']) dbgPkt(L, T, { pr: 'icmp', ic: 'unreachable', s: ifA(T.ifs[w.inIf], is6(p.s)), d: p.s }, w.inIf, true); }
}
// bruit de fond du plan de contrôle : Hello OSPF, interrogations SNMP, session SSH de l'administrateur
function chatter(L, d) {
  const pid = d.ospf && d.ospf.pid, B = d.dbg;
  if (d.ospf) for (const n of Object.keys(d.ifs)) {
    const a = ospfArea(d, n), i = d.ifs[n]; if (a == null || !L.c.up[d.name + '|' + n] || /^Lo/.test(n) || d.ospf.passive.includes(n)) continue; const me = { pr: 'ospf', s: i.ip, d: ip2n('224.0.0.5'), len: 80 };
    dbgPkt(L, d, me, n, true); if (B['ip ospf hello'] && condOk(d, n, [i.ip])) emit(L, d.name, `OSPF-${pid} HELLO ${n}: Send hello to 224.0.0.5 area ${a} from ${n2ip(i.ip)}`, true);
    for (const x of L.c.adj[d.name].filter(z => z.i === n)) {
      const j = L.D[x.o].ifs[x.oi]; if (!x.heard) continue; dbgPkt(L, d, Object.assign({}, me, { s: x.ip }), n, false); if (!B['ip ospf hello'] || !condOk(d, n, [x.ip])) continue; const h = s => emit(L, d.name, `OSPF-${pid} HELLO ${n}: ${s}`, true);
      h(`Rcv hello from ${n2ip(rid(L.D[x.o]))} area ${ospfArea(L.D[x.o], x.oi)} ${n2ip(x.ip)}`); if (x.why === 'timer' || x.why === 'mask') { h(`Mismatched hello parameters from ${n2ip(x.ip)}`); h(`Dead R ${ded(j)} C ${ded(i)}, Hello R ${hel(j)} C ${hel(i)} Mask R ${n2ip(j.mask)} C ${n2ip(i.mask)}`); }
    }
  }
  if (B['ip ospf adj'] && d.ospf) for (const x of L.c.adj[d.name]) if (condOk(d, x.i, [x.ip])) { if (x.why === 'area') emit(L, d.name, `OSPF-${pid} ADJ   ${x.i}: Rcv pkt from ${n2ip(x.ip)}, area 0.0.0.${ospfArea(d, x.i)}, mismatched area 0.0.0.${ospfArea(L.D[x.o], x.oi)} in the header`, true); if (x.st === 'EXSTART') emit(L, d.name, `OSPF-${pid} ADJ   ${x.i}: Nbr ${n2ip(rid(L.D[x.o]))} has ${L.D[x.o].ifs[x.oi].mtu > d.ifs[x.i].mtu ? 'larger' : 'smaller'} interface MTU`, true); }
  const A = ['mon01', 'adm-ql01'].map(n => L.D[n]).filter(Boolean); if (!B['ip packet'] && !B['snmp packets']) return; const dry = L.dry;
  for (const h of A) { const to = Object.values(d.ifs).find((i, k) => i.ip != null && L.c.up[d.name + '|' + Object.keys(d.ifs)[k]]); if (!to) continue; L.dry = true; const w = walk(L, h.name, { pr: h.name === 'mon01' ? 'udp' : 'tcp', sp: 50000 + hash(h.name) % 9000, dp: h.name === 'mon01' ? 161 : 22, d: to.ip }); L.dry = dry; if (!w.ok) continue;
    if (h.name === 'mon01' && B['snmp packets'] && condOk(d, w.inIf, [h.ip])) { emit(L, d.name, `SNMP: Packet received via UDP from ${n2ip(h.ip)} on ${longIf(w.inIf)}`, true); emit(L, d.name, `SNMP: Get-next request, reqid ${hash('r' + Math.floor(L.t)) % 99999}, errstat 0, erridx 0`, true); }
    const both = p => { dbgPkt(L, d, p, w.inIf, false); dbgPkt(L, d, Object.assign({}, p, { s: p.d, d: p.s, sp: p.dp, dp: p.sp, ic: p.ic && 'echo-reply' }), w.inIf, true); }; both(w.p); if (h.name === 'mon01') both(Object.assign({}, w.p, { pr: 'icmp', ic: 'echo', sp: null, dp: null })); }
}
/* packet-trace (routeurs seulement) : le plan de données raconte ce qu'il a fait des paquets retenus par la condition */
const AC = (d, x, p) => aclEval(d, x, p) === true;
const DROPS = { acl: s => s ? [54, 'Ipv6Acl'] : [8, 'Ipv4Acl'], noroute: s => s ? [33, 'Ipv6NoRoute'] : [19, 'Ipv4NoRoute'], null: s => s ? [33, 'Ipv6NoRoute'] : [19, 'Ipv4NoRoute'] };
// ce que l'équipement d fait du paquet qui suit le trajet w : { i, o, st, c, n, pbr } ou null s'il ne le voit pas passer
function fate(d, w) {
  const m = w.l3.find(z => z.d === d.name), six = is6(w.p.d), dr = k => { const [c, n] = DROPS[k](six); return { st: 'DROP', c, n }; };
  if (w.at === d.name && w.why === 'acl' && w.dir === 'in') return Object.assign({ i: w.inIf, o: w.inIf, acl: w.acl, dir: 'in' }, dr('acl')); if (!m || !m.in) return null; const r = { i: m.in, o: m.out || m.in, st: 'FWD', pbr: m.pbr };
  if (w.at !== d.name) return r; if (w.local) return Object.assign(r, { o: 'internal0/0/rp:0', st: 'PUNT', c: 11, n: 'For-us data' }); if (w.why === 'acl') return Object.assign(r, dr('acl'), { acl: w.acl, dir: 'out' }); if (w.why === 'null') return Object.assign(r, dr('null'), { o: 'Null0' });
  if (w.why === 'noroute') return Object.assign(r, dr('noroute')); return w.why === 'noarp' ? Object.assign(r, { o: 'internal0/0/rp:0', st: 'PUNT', c: 10, n: 'Incomplete adjacency' }) : r;
}
function ptRun(L, d) {
  const P = d.pt; if (!P.on || !P.n) return; P.pk = []; const hit = (x, pass, p, dir) => (!x.i || x.i === pass) && (x.dir === 'both' || x.dir === dir) && (x.six == null || x.six === is6(p.s)) && (x.acl == null || AC(d, x.acl, p)) && (x.ip == null || same(p.s, x.ip, x.m) || same(p.d, x.ip, x.m));
  for (const t of L.c.tr) {
    const w = t.w, r = fate(d, w); if (!r) continue; const h = w.hops.findIndex(z => z.d === d.name);
    if (!P.cond.length || P.cond.some(x => hit(x, r.i, w.p, 'ingress') || (r.st === 'FWD' && hit(x, r.o, w.p, 'egress')))) if (!P.drop || r.st === 'DROP') P.pk.push(Object.assign(r, { p: { pr: w.p.pr, s: w.p.s, d: w.p.d, sp: w.p.sp, dp: w.p.dp }, h, pps: t.pps, tos: t.tos }));
  }
  // plusieurs paquets par flux, au prorata du débit, dans l'ordre d'arrivée
  const F = P.pk; P.pk = []; for (let k = 0; F.length && P.pk.length < Math.min(P.n, 24); k++) P.pk.push(F[k % F.length]); P.hit = F.length ? P.n : 0;
}

// ================================================================ Flexible NetFlow
/* champ : [clé IOS, titre de colonne, titre long, largeur, octets, valeur(t)] ; t = trafic, i/o = interfaces du routeur */
const FF = [
  ['ipv4 source address', 'IPV4 SRC ADDR', 'IPV4 SOURCE ADDRESS', 15, 4, t => n2ip(t.w.p.s)], ['ipv4 destination address', 'IPV4 DST ADDR', 'IPV4 DESTINATION ADDRESS', 15, 4, t => n2ip(t.w.p.d)],
  ['ipv6 source address', 'IPV6 SRC ADDR', 'IPV6 SOURCE ADDRESS', 39, 16, t => t.w.p.s], ['ipv6 destination address', 'IPV6 DST ADDR', 'IPV6 DESTINATION ADDRESS', 39, 16, t => t.w.p.d], ['ipv6 protocol', 'IP PROT', 'IP PROTOCOL', 7, 1, t => ({ icmp: 58, tcp: 6, udp: 17 })[t.w.p.pr]], ['ipv6 dscp', 'IP DSCP', 'IP DSCP', 7, 1, t => '0x' + (t.tos >> 2).toString(16).toUpperCase().padStart(2, '0')], ['ipv6 traffic-class', 'IP TOS', 'IP TOS', 6, 1, t => '0x' + t.tos.toString(16).toUpperCase().padStart(2, '0')],
  ['ipv4 protocol', 'IP PROT', 'IP PROTOCOL', 7, 1, t => ({ icmp: 1, tcp: 6, udp: 17 })[t.w.p.pr]], ['ipv4 tos', 'IP TOS', 'IP TOS', 6, 1, t => '0x' + t.tos.toString(16).toUpperCase().padStart(2, '0')], ['ipv4 dscp', 'IP DSCP', 'IP DSCP', 7, 1, t => '0x' + (t.tos >> 2).toString(16).toUpperCase().padStart(2, '0')], ['ipv4 ttl', 'IP TTL', 'IP TTL', 6, 1, () => 63],
  ['transport source-port', 'TRNS SRC PORT', 'TRNS SOURCE PORT', 13, 2, t => t.w.p.sp || 0], ['transport destination-port', 'TRNS DST PORT', 'TRNS DESTINATION PORT', 13, 2, t => t.w.p.dp || 0],
  ['interface input', 'INTF INPUT', 'INTERFACE INPUT', 20, 4, (t, i) => i], ['interface output', 'INTF OUTPUT', 'INTERFACE OUTPUT', 20, 4, (t, i, o) => o], ['flow direction', 'FLOW DIRN', 'FLOW DIRECTION', 9, 1, (t, i, o, dir) => dir === 'input' ? 'Input' : 'Output'],
];
const FC = [['counter bytes', 'bytes', 'counter bytes', 10, 4], ['counter bytes long', 'bytes long', 'counter bytes long', 20, 8], ['counter packets', 'pkts', 'counter packets', 10, 4], ['counter packets long', 'pkts long', 'counter packets long', 20, 8],
  ['timestamp sys-uptime first', 'time first', 'timestamp first', 12, 4], ['timestamp sys-uptime last', 'time last', 'timestamp last', 12, 4], ['timestamp absolute first', 'time abs first', 'timestamp abs first', 14, 8], ['timestamp absolute last', 'time abs last', 'timestamp abs last', 14, 8], ['transport tcp flags', 'tcp flags', 'tcp flags', 9, 1]];
const PRE = { 'netflow ipv6 original-input': { match: ['ipv6 traffic-class', 'ipv6 protocol', 'ipv6 source address', 'ipv6 destination address', 'transport source-port', 'transport destination-port', 'interface input'], collect: ['interface output', 'counter bytes', 'counter packets', 'timestamp sys-uptime first', 'timestamp sys-uptime last'] }, 'netflow ipv4 original-input': { match: ['ipv4 tos', 'ipv4 protocol', 'ipv4 source address', 'ipv4 destination address', 'transport source-port', 'transport destination-port', 'interface input'], collect: ['interface output', 'counter bytes', 'counter packets', 'timestamp sys-uptime first', 'timestamp sys-uptime last'] } };
const recOf = (d, m) => m && (d.fnf.rec[m.rec] || PRE[m.rec]) || null;
const monUse = (d, n) => Object.entries(d.ifs).flatMap(([i, x]) => [['fnf', false], ['fnf6', true]].flatMap(([k, six]) => Object.entries(x[k]).filter(([, m]) => m.mon === n).map(([dir, m]) => ({ i, dir, six, smp: m.smp, key: (six ? '6' : '') + dir }))));
const recFam = r => r && r.match.concat(r.collect).some(f => /^ipv6/.test(f)) ? 6 : r && r.match.concat(r.collect).some(f => /^ipv4/.test(f)) ? 4 : 0; // 0 : record sans champ d'adresse, posable dans les deux familles
const FT = f => FF.find(x => x[0] === f) || FC.find(x => x[0] === f);
// entrées de cache : un groupe par combinaison des champs « match » ; les « collect » s'additionnent
function cacheOf(L, d, mn, all) {
  const m = d.fnf.mon[mn], r = recOf(d, m); if (!r) return []; const by = new Map(), fl = r.match.concat(r.collect);
  for (const u of monUse(d, mn)) for (const t of L.c.tr) {
    const z = t.w.l3.find(x => x.d === d.name && (u.dir === 'input' ? x.in === u.i : x.out === u.i)); if (!z || is6(t.w.p.d) !== u.six) continue; const t0 = L.st.fnf[d.name + '|' + u.i + '|' + u.key] || 0, age = L.t - Math.max(t0, m.clr || 0); if (age <= 0) continue;
    const live = all ? Math.floor(age / m.act) * m.act : age % m.act || m.act, one = u.smp && d.fnf.smp[u.smp] ? d.fnf.smp[u.smp].n : 1, pk = Math.floor(t.pps * live / one); if (!pk) continue; const v = {}; for (const f of fl) { const x = FT(f); if (x[5]) v[f] = x[5](t, z.in || 'Null', z.out || 'Null', u.dir); }
    const k = r.match.map(f => v[f]).join('|'); let e = by.get(k); if (!e) by.set(k, e = { v, b: 0, p: 0, n: 0, t0: L.t - live, tcp: false }); e.b += pk * t.len; e.p += pk; e.n++; e.t0 = Math.min(e.t0, L.t - live); e.tcp = e.tcp || t.w.p.pr === 'tcp';
  }
  return [...by.values()];
}
const fcVal = (L, e, f) => /bytes/.test(f) ? e.b : /packets/.test(f) ? e.p : /tcp flags/.test(f) ? (e.tcp ? '0x18' : '0x00') : /sys-uptime/.test(f) ? Math.round((/first/.test(f) ? e.t0 : L.t) * 1000) + 3600000 : (() => { const t = new Date(nowMs(L) - (/first/.test(f) ? L.t - e.t0 : 0) * 1000); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.000`; })();
const expPath = (L, d, x) => { const s = x.src && d.ifs[x.src] ? ifA(d.ifs[x.src], is6(x.dst)) : null, q = L.dry; L.dry = true; const w = walk(L, d.name, { pr: 'udp', dp: x.port, d: x.dst, s }); L.dry = q; const T = L.D[w.at]; return { ok: w.ok, src: w.p.s, at: w.ok ? w.at : null, open: w.ok && !isDev(T) && (T.svc || []).includes('udp/' + x.port) }; };
// ce que le collecteur de mon01 a réellement reçu : enregistrements expirés, exportés et joignables
function collector(L, host) {
  const out = []; for (const d of devsOf(L)) for (const [n, m] of Object.entries(d.fnf.mon)) { const r = recOf(d, m); if (!r) continue; for (const xn of m.exp) { const x = d.fnf.exp[xn]; if (!x || x.dst == null) continue; const w = expPath(L, d, x); if (w.at !== host || !w.open) continue; cacheOf(L, d, n, true).forEach(e => out.push({ d: d.name, src: n2ip(w.src), v: e.v, b: e.b, p: e.p, t0: e.t0 })); } } return out;
}

// ================================================================ SPAN, RSPAN, ERSPAN
const spanReady = s => { const a = s.src.length > 0; return s.type === 'erspan-source' ? !s.shut && a && s.er.id != null && s.er.ip != null && s.er.org != null : s.type === 'erspan-destination' ? !s.shut && s.er.id != null && s.er.ip != null && (s.dst.ifs || []).length > 0 : a && ((s.dst.ifs || []).length > 0 || s.dst.rem != null); };
const spanHit = (d, s, e) => e.d === d.name && (s.src.some(x => (x.k === 'if' ? x.v === e.i : x.k === 'vlan' && x.v === e.v) && (x.dir === 'both' || x.dir === e.dir))) && (!s.filter.length || s.filter.includes(e.v));
// commutateurs atteints par un VLAN RSPAN : il doit être déclaré « remote-span » et autorisé sur chaque trunk traversé
function rsReach(L, dn, v) { const o = new Set(), d = L.D[dn]; if (!d.vlans[v]) return o; sends(L, dn, 'Vl' + v, (x, w) => { if (!x.vlans[w] || !x.vlans[w].rspan) return false; o.add(x.name); return true; }); return o; }
function captures(L) {
  const out = []; const give = (d, s, t, n, v, via) => { for (const x of s.dst.ifs || []) { const k = linkOf(L, d.name, x.i); if (!k || k.cut || d.ifs[x.i].shut) continue; const f = farOf(k, d.name, x.i); out.push({ host: f.d, i: f.i, t, n, v: x.enc ? v : null, via }); } };
  for (const d of devsOf(L)) for (const s of Object.values(d.span)) {
    if (!spanReady(s) || s.type === 'erspan-destination' || s.src.some(x => x.k === 'remote')) continue; let R = null, W = null;
    if (s.dst.rem != null) R = rsReach(L, d.name, s.dst.rem); if (s.type === 'erspan-source') { const q = L.dry; L.dry = true; W = walk(L, d.name, { pr: 'gre', d: s.er.ip, s: s.er.org }); L.dry = q; if (!W.ok || !Object.values(d.ifs).some(i => i.ip === s.er.org)) continue; }
    for (const t of L.c.tr) {
      const E = t.w.evs.filter(e => spanHit(d, s, e)); if (!E.length) continue; const n = E.length, v = E[0].v;
      if (R) { for (const o of devsOf(L)) if (R.has(o.name)) for (const z of Object.values(o.span)) if (spanReady(z) && z.src.some(x => x.k === 'remote' && x.v === s.dst.rem)) give(o, z, t, n, v, 'rspan ' + s.dst.rem); }
      else if (W) { const T = L.D[W.at]; if (!isDev(T)) out.push({ host: W.at, i: 'eth0', t, n, v: null, via: 'erspan', gre: { s: W.p.s, d: W.p.d, id: s.er.id } }); else for (const z of Object.values(T.span)) if (z.type === 'erspan-destination' && spanReady(z) && z.er.ip === s.er.ip && z.er.id === s.er.id) give(T, z, t, n, v, 'erspan'); }
      else give(d, s, t, n, v, 'span');
    }
  }
  return out;
}

// ================================================================ agent SNMP
const OID = [['sysDescr', '1.3.6.1.2.1.1.1'], ['sysUpTimeInstance', '1.3.6.1.2.1.1.3'], ['sysContact', '1.3.6.1.2.1.1.4'], ['sysName', '1.3.6.1.2.1.1.5'], ['sysLocation', '1.3.6.1.2.1.1.6'], ['ifDescr', '1.3.6.1.2.1.2.2.1.2'], ['ifAdminStatus', '1.3.6.1.2.1.2.2.1.7'], ['ifOperStatus', '1.3.6.1.2.1.2.2.1.8'], ['ifHCInOctets', '1.3.6.1.2.1.31.1.1.1.6'], ['ifHCOutOctets', '1.3.6.1.2.1.31.1.1.1.10'], ['cpmCPUTotal5minRev', '1.3.6.1.4.1.9.9.109.1.1.1.1.8']];
const TREE = { iso: '1', internet: '1.3.6.1', 'mib-2': '1.3.6.1.2.1', system: '1.3.6.1.2.1.1', interfaces: '1.3.6.1.2.1.2', ifMIB: '1.3.6.1.2.1.31', ifEntry: '1.3.6.1.2.1.2.2.1', cisco: '1.3.6.1.4.1.9', enterprises: '1.3.6.1.4.1' };
const under = (o, root) => o === root || o.startsWith(root + '.');
const oidOf = s => { const a = String(s || '').replace(/^.*::/, '').replace(/^\./, ''), m = a.match(/^([a-zA-Z][\w-]*?)((?:\.\d+)*)$/); if (!m) return /^[\d.]+$/.test(a) ? a : null; const n = m[1] === 'sysUpTime' ? 'sysUpTimeInstance' : m[1], x = OID.find(z => z[0] === n), r = x ? x[1] : TREE[n]; return r ? r + m[2] : null; };
function inView(d, vn, oid) { const v = d.snmp.views[vn]; if (!v) return false; let b = null; for (const e of v) { const r = TREE[e.o] || oidOf(e.o) || e.o; if (under(oid, r) && (!b || r.length > b.r.length)) b = { r, inc: e.inc }; } return !!b && b.inc; }
const cpuOf = d => { const n = Object.keys(d.dbg).length, w = d.dbg['ip packet'] && !d.dbg['ip packet'].acl && !d.cond.length; return Math.min(99, 6 + hash(d.name) % 4 + n * 3 + (w ? 58 : 0) + (n && d.lg.on && d.lg.con === 7 ? 24 : 0)); };
function mibRows(L, d) {
  const o = [], I = Object.keys(d.ifs).sort(ifSort), add = (n, x, ty, v) => o.push({ n, o: OID.find(z => z[0] === n)[1] + '.' + x, x, ty, v });
  add('sysDescr', 0, 'STRING', `Cisco IOS Software [Cupertino], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.9.4a, RELEASE SOFTWARE (fc1)`); const up = Math.floor(L.t) + 3888000; add('sysUpTimeInstance', 0, 'Timeticks', `(${up * 100}) ${Math.floor(up / 86400)} days, ${hms(up % 86400)}.00`); add('sysContact', 0, 'STRING', d.snmp.con); add('sysName', 0, 'STRING', d.host); add('sysLocation', 0, 'STRING', d.snmp.loc);
  I.forEach((n, k) => add('ifDescr', k + 1, 'STRING', longIf(n))); I.forEach((n, k) => add('ifAdminStatus', k + 1, 'INTEGER', d.ifs[n].shut ? 'down(2)' : 'up(1)')); I.forEach((n, k) => add('ifOperStatus', k + 1, 'INTEGER', L.c.up[d.name + '|' + n] ? 'up(1)' : 'down(2)'));
  const oct = (n, dir) => Math.floor(L.c.tr.reduce((a, t) => a + (t.w.evs.some(e => e.d === d.name && e.i === n && e.dir === dir) || t.w.l3.some(e => e.d === d.name && e[dir === 'rx' ? 'in' : 'out'] === n) ? t.pps * t.len : 0), 0) * (L.t + 5000)); I.forEach((n, k) => add('ifHCInOctets', k + 1, 'Counter64', oct(n, 'rx'))); I.forEach((n, k) => add('ifHCOutOctets', k + 1, 'Counter64', oct(n, 'tx'))); add('cpmCPUTotal5minRev', 1, 'Gauge32', cpuOf(d)); return o;
}
const LV = { noauth: 0, noAuthNoPriv: 0, auth: 1, authNoPriv: 1, priv: 2, authPriv: 2 };
const snmpUserOk = (d, h) => { const u = d.snmp.users[h.name], g = u && d.snmp.groups[u.g]; return !!u && !!g && LV[h.lvl || 'noauth'] >= LV[g.lvl] && (LV[h.lvl || 'noauth'] < 1 || !!u.auth) && (LV[h.lvl || 'noauth'] < 2 || !!u.priv); };
/* q = { from, ip, ver, comm, user, lvl, ap, ak, xp, xk, oid, walk } : même suite de contrôles que l'agent IOS XE */
function snmpQ(L, q) {
  const tool = q.walk ? 'snmpwalk' : 'snmpget', S = L.D[q.from], w = walk(L, q.from, { pr: 'udp', sp: 50161, dp: 161, d: q.ip }), T = L.D[w.at], none = { err: `Timeout: No Response from ${n2ip(q.ip)}` }; if (!w.ok || !isDev(T) || !snmpOn(T)) return none; const s = T.snmp, src = { pr: 'udp', s: ifA(S, is6(q.ip)), d: q.ip, dp: 161 }; let view = null;
  if (q.ver !== '3') { const c = s.comm[q.comm]; const l = c && (is6(q.ip) ? c.acl6 : c.acl); if (!c || (l && aclEval(T, l, src) === false)) return none; view = c.view || 'v1default'; }
  else {
    const u = s.users[q.user]; if (!u) return { err: `${tool}: Unknown user name` }; const g = s.groups[u.g]; const gl = g && (is6(q.ip) ? g.acl6 : g.acl); if (!g || (gl && aclEval(T, gl, src) === false)) return none; const l = LV[q.lvl];
    if (l === undefined) return { err: 'Invalid security level specified after -l flag: ' + q.lvl }; if (l > (u.priv ? 2 : u.auth ? 1 : 0)) return { err: `${tool}: Unsupported security level` }; if (l && (u.auth !== q.ap || u.ak !== q.ak)) return { err: `${tool}: Authentication failure (incorrect password, community or key)` }; if (l > 1 && (u.priv !== q.xp || u.pk !== q.xk)) return { err: `${tool}: Decryption error` }; if (l < LV[g.lvl]) return { err: `Error in packet\nReason: authorizationError (access denied to that object)` }; view = g.read || 'v1default';
  }
  const o = oidOf(q.oid); if (!o) return { err: `${q.oid}: Unknown Object Identifier (Sub-id not found: (top) -> ${q.oid})` }; const M = x => /^(sys)/.test(x.n) ? (x.n === 'sysUpTimeInstance' ? 'DISMAN-EVENT-MIB::' : 'SNMPv2-MIB::') : /^cpm/.test(x.n) ? 'CISCO-PROCESS-MIB::' : 'IF-MIB::', F = x => `${M(x)}${x.n}${x.n === 'sysUpTimeInstance' ? '' : '.' + x.x} = ${x.ty}: ${x.v}`;
  const R = mibRows(L, T).filter(x => q.walk ? under(x.o, o) : x.o === o), V = R.filter(x => inView(T, view, x.o)); if (!V.length) return { ok: false, d: T.name, err: `${String(q.oid).replace(/^.*::/, '')} = No Such ${R.length || q.walk ? 'Object available on this agent at this OID' : 'Instance currently exists at this OID'}` }; return { ok: true, d: T.name, rows: V.map(F) };
}

// ================================================================ sorties « show » : journaux et débogage
const lv = n => n == null ? 'disabled' : 'level ' + LVL[n];
function showLog(L, d) {
  const g = d.lg, o = [`Syslog logging: ${g.on ? 'enabled' : 'disabled'} (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)`, '', 'No Active Message Discriminator.', '', '', 'No Inactive Message Discriminator.', '', ''], nb = d.nlog;
  const l = (t, v, sp) => o.push(`    ${t}${lv(v)}${v == null ? '' : `, ${nb} messages logged, xml disabled,`}`, ...(v == null ? [] : [sp + 'filtering disabled']));
  l('Console logging: ', g.con, '                     '); l('Monitor logging: ', g.mon, '                     '); l('Buffer logging:  ', g.buf, '                    '); o.push('    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    Persistent logging: disabled', '', 'No active filter modules.', '', `    Trap logging: ${lv(g.trap)}, ${nb} message lines logged`);
  for (const h of g.hosts) o.push(`        Logging to ${n2ip(h.ip)}  (${h.tr || 'udp'} port ${h.port || 514}, audit disabled,`, '              link up),', `              ${h.n || 0} message lines logged, `, '              0 message lines rate-limited, ', '              0 message lines dropped-by-MD, ', `              xml disabled, sequence number ${g.seq ? 'enabled' : 'disabled'}`, '              filtering disabled');
  if (g.src) o.push('        Logging Source-Interface:       VRF Name:', '        ' + longIf(g.src)); o.push('', `Log Buffer (${g.size} bytes):`, ''); return o.concat(g.buf == null ? [] : d.log).join('\n');
}
const DN = { 'ip packet': b => ['Generic IP:', `  IP packet debugging is on${b.det ? ' (detailed)' : ''}${b.acl ? ` for access list ${b.acl}` : ''}`], 'ip icmp': () => ['Generic IP:', '  ICMP packet debugging is on'], 'ip ospf hello': () => ['OSPF:', '  OSPF hello debugging is on'], 'ip ospf adj': () => ['OSPF:', '  OSPF adjacency debugging is on'], 'snmp packets': () => ['SNMP:', '  SNMP packet debugging is on'], 'ip sla error': () => ['IP SLAs:', '  IP SLAs ERROR debugging is on'], 'ipv6 icmp': () => ['Generic IPv6:', '  ICMPv6 packet debugging is on'] };
const showDbg = d => { const by = {}; for (const [k, b] of Object.entries(d.dbg)) { const [h, x] = DN[k](b); (by[h] ||= []).push(x); } const c = showCond(d); return Object.entries(by).map(([h, l]) => [h, ...l].join('\n')).concat(d.cond.length ? [c] : []).join('\n\n'); };
const showCond = d => d.cond.length ? d.cond.map(c => `Condition ${c.id}: ${c.k === 'if' ? 'interface ' + c.v : 'ip ' + n2ip(c.v)} (${c.n ? 1 : 0} flags triggered)\n        Flags: ${c.v && c.k === 'if' ? c.v : n2ip(c.v)}`).join('\n') : '% No conditions found';
function showPtSum(L, d) { ptRun(L, d); return ['Pkt   Input                     Output                    State  Reason', ...d.pt.pk.map((r, k) => `${pad(k, 6)}${pad(r.i, 26)}${pad(r.o, 26)}${pad(r.st, 7)}${r.c ? pad(r.c, 4) + `(${r.n})` : ''}`.trimEnd())].join('\n'); }
const showCpu = (L, d) => { const c = cpuOf(d); return [`CPU utilization for five seconds: ${c}%/${Math.min(2, c)}%; one minute: ${Math.max(5, c - 3)}%; five minutes: ${Math.max(5, c - 9)}%`, ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process ', ...(c > 40 ? [` 117      ${lpad(Math.floor(L.t * 9), 6)}       84211        871 ${lpad((c * 0.61).toFixed(2), 5)}% 48.11% 21.05%   0 IP Input         `, ` 195      ${lpad(Math.floor(L.t * 4), 6)}       62077        402 ${lpad((c * 0.22).toFixed(2), 5)}% 14.90%  7.33%   0 Logger           `] : []), `  88       21544      301122         71  0.87%  0.55%  0.51%   0 IOSXE-RP Punt Se `, ` 302        9120       88120        103  0.15%  0.11%  0.10%   0 SNMP ENGINE      `].join('\n'); };

// ================================================================ sorties « show » : SNMP
const eng = d => '80000009030' + '0' + d.mac.replace(/\./g, '').toUpperCase();
const showSnmp = d => { const s = d.snmp; if (!snmpOn(d)) return '%SNMP agent not enabled'; return [`Chassis: ${d.sn}`, ...(s.con ? ['Contact: ' + s.con] : []), ...(s.loc ? ['Location: ' + s.loc] : []), `${412 + hash(d.name) % 90} SNMP packets input`, '    0 Bad SNMP version errors', `    ${Object.keys(s.comm).length ? 3 : 0} Unknown community name`, '    0 Illegal operation for community name supplied', '    0 Encoding errors', 'SNMP global trap: ' + (s.traps.length ? 'enabled' : 'disabled'), '', `SNMP logging: ${s.hosts.length ? 'enabled' : 'disabled'}`, ...s.hosts.map(h => `    Logging to ${n2ip(h.ip)}.${h.port || 162}, 0/10, ${h.n || 0} sent, 0 dropped.`)].join('\n'); };
const showSnmpUser = d => Object.entries(d.snmp.users).map(([n, u]) => [`User name: ${n}`, `Engine ID: ${eng(d)}`, 'storage-type: nonvolatile        active', `Authentication Protocol: ${u.auth ? u.auth.toUpperCase() : 'None'}`, `Privacy Protocol: ${u.priv ? u.priv.toUpperCase() : 'None'}`, `Group-name: ${u.g}`].join('\n')).join('\n\n');
const gline = (n, model, r, w, no, acl) => [`${pad('groupname: ' + n, 41)}security model:${model} `, `contextname: <no context specified>     storage-type: nonvolatile`, `${pad('readview : ' + (r || '<no readview specified>'), 40)}writeview: ${w || '<no writeview specified>'}`, `notifyview: ${no || '<no notifyview specified>'}`, `row status: active${acl ? `      access-list: ${acl}` : ''}`].join('\n');
const showSnmpGroup = d => Object.entries(d.snmp.comm).flatMap(([n, c]) => ['v1', 'v2c'].map(v => gline(n, v, c.view || 'v1default', c.rw ? c.view || 'v1default' : null, null, c.acl))).concat(Object.entries(d.snmp.groups).map(([n, g]) => gline(n, `v3 ${g.lvl}`, g.read || 'v1default', g.write, d.snmp.hosts.some(h => h.ver === '3' && (d.snmp.users[h.name] || {}).g === n) ? '*tv.FFFFFFFF.FFFFFFFF.FFFFFFFF.F' : null, g.acl))).join('\n\n');
const showSnmpHost = d => d.snmp.hosts.map(h => `Notification host: ${n2ip(h.ip)}\tudp-port: ${h.port || 162}\ttype: ${h.inf ? 'inform' : 'trap'}\nuser: ${h.name}\tsecurity model: v${h.ver}${h.ver === '3' ? ' ' + h.lvl : ''}`).join('\n\n');
const showSnmpView = d => Object.entries(d.snmp.views).flatMap(([n, v]) => v.map(e => `${n} ${e.o} - ${e.inc ? 'included' : 'excluded'} ${n === 'v1default' ? 'permanent' : 'nonvolatile'} active`)).join('\n');

// ================================================================ sorties « show » : Flexible NetFlow
const showRec = (d, only) => Object.entries(d.fnf.rec).filter(([n]) => !only || n === only).map(([n, r]) => [`flow record ${n}:`, `  Description:        ${r.desc || 'User defined'}`, `  No. of users:       ${Object.values(d.fnf.mon).filter(m => m.rec === n).length}`, `  Total field space:  ${r.match.concat(r.collect).reduce((a, f) => a + FT(f)[4], 0)} bytes`, '  Fields:', ...r.match.map(f => '    match ' + f), ...r.collect.map(f => '    collect ' + f)].join('\n')).join('\n\n');
const PROTO = { 'netflow-v9': 'NetFlow Version 9', 'netflow-v5': 'NetFlow Version 5', ipfix: 'IPFIX (Version 10)' };
const showExp = (L, d, only) => Object.entries(d.fnf.exp).filter(([n]) => !only || n === only).map(([n, x]) => { const w = x.dst != null ? expPath(L, d, x) : { src: null }; return [`Flow Exporter ${n}:`, `  Description:              ${x.desc || 'User defined'}`, `  Export protocol:          ${PROTO[x.proto]}`, '  Transport Configuration:', '    Destination type:       IP', `    Destination IP address: ${x.dst != null ? n2ip(x.dst) : '0.0.0.0'}`, `    Source IP address:      ${w.src != null ? n2ip(w.src) : '0.0.0.0'}`, ...(x.src ? [`    Source Interface:       ${longIf(x.src)}`] : []), '    Transport Protocol:     UDP', `    Destination Port:       ${x.port}`, `    Source Port:            ${49152 + hash(d.name + n) % 9000}`, `    DSCP:                   0x${(x.dscp || 0).toString(16)}`, '    TTL:                    255', '    Output Features:        Not Used'].join('\n'); }).join('\n\n');
function showExpStat(L, d) { return Object.entries(d.fnf.exp).map(([n, x]) => { const M = Object.entries(d.fnf.mon).filter(([, m]) => m.exp.includes(n)), w = x.dst != null ? expPath(L, d, x) : {}, o = [`Flow Exporter ${n}:`], R = M.map(([k, m]) => { const c = cacheOf(L, d, k).length, ages = monUse(d, k).map(u => Math.floor((L.t - (L.st.fnf[d.name + '|' + u.i + '|' + u.key] || 0)) / m.act)); return [k, ages.length ? Math.max(...ages) * c : 0]; }), s = R.reduce((a, r) => a + r[1], 0), pk = Math.ceil(s / 20); o.push(`  Packet send statistics (last cleared ${hms(L.t)} ago):`, `    Successfully sent:         ${pad(w.ok ? pk : 0, 22)}(${w.ok ? s * 53 + pk * 20 : 0} bytes)`, ...(!w.ok && pk ? [`    No FIB or Unreachable:     ${pad(pk, 22)}(${s * 53 + pk * 20} bytes)`] : []), '', '  Client send statistics:'); for (const [k, c] of R) o.push(`    Client: Flow Monitor ${k}`, `      Records added:           ${c}`, `        - ${w.ok ? 'sent:                ' : 'failed to send:      '}  ${c}`, `      Bytes added:             ${c * 53}`, `        - ${w.ok ? 'sent:                ' : 'failed to send:      '}  ${c * 53}`); return o.join('\n'); }).join('\n\n'); }
const showMon = (d, only) => Object.entries(d.fnf.mon).filter(([n]) => !only || n === only).map(([n, m]) => [`Flow Monitor ${n}:`, `  Description:       ${m.desc || 'User defined'}`, `  Flow Record:       ${m.rec || 'not configured'}`, ...m.exp.map((x, k) => (k ? '                     ' : '  Flow Exporter:     ') + x), '  Cache:', '    Type:                 normal (Platform cache)', `    Status:               ${monUse(d, n).length ? 'allocated' : 'not allocated'}`, `    Size:                 ${m.ent} entries`, `    Inactive Timeout:     ${m.ina} secs`, `    Active Timeout:       ${m.act} secs`].join('\n')).join('\n\n');
function showCache(L, d, n, o = {}) {
  const m = d.fnf.mon[n]; if (!m) return `% Flow Monitor: Flow Monitor '${n}' not found`; if (!monUse(d, n).length) return `% Flow Monitor: '${n}' has no cache.`; const r = recOf(d, m); let E = cacheOf(L, d, n); const all = E.length, aged = Math.floor(L.t / 37) + all, H = ['  Cache type:                               Normal (Platform cache)', `  Cache size:                               ${lpad(m.ent, 6)}`, `  Current entries:                          ${lpad(all, 6)}`, `  High Watermark:                           ${lpad(all + 3, 6)}`, '', `  Flows added:                              ${lpad(aged + all, 6)}`, `  Flows aged:                               ${lpad(aged, 6)}`, `    - Active timeout      (${lpad(m.act, 6)} secs)      ${lpad(Math.floor(aged * 0.6), 6)}`, `    - Inactive timeout    (${lpad(m.ina, 6)} secs)      ${lpad(aged - Math.floor(aged * 0.6), 6)}`, ''];
  if (o.stat) return H.join('\n'); if (o.agg) { const by = new Map(); for (const e of E) { const k = o.agg.map(f => e.v[f]).join('|'); const g = by.get(k); if (g) { g.b += e.b; g.p += e.p; g.n += e.n; } else by.set(k, { v: Object.fromEntries(o.agg.map(f => [f, e.v[f]])), b: e.b, p: e.p, n: e.n, t0: e.t0, tcp: e.tcp }); } E = [...by.values()]; H.push(`Processed ${all} flows`, `Aggregated to ${E.length} flows`, ''); }
  if (o.flt) E = E.filter(e => o.flt.every(([f, v]) => String(e.v[f]) === String(v))); if (o.sort) E.sort((a, b) => (/bytes/.test(o.sort) ? b.b - a.b : b.p - a.p)); if (o.top) { H.push(`Processed ${all} flows`, `Showing the top ${Math.min(o.top, E.length)} flows`, ''); E = E.slice(0, o.top); }
  const F = (o.agg || r.match).concat(o.agg ? r.collect.filter(f => /^counter/.test(f)) : r.collect), val = (e, f) => String(e.v[f] != null ? e.v[f] : fcVal(L, e, f));
  if (o.fmt === 'table') { const W = F.map(f => Math.max(FT(f)[1].length, ...E.map(e => val(e, f).length), 1)); const row = c => c.map((x, k) => k < (o.agg || r.match).length ? pad(x, W[k]) : lpad(x, W[k])).join('  ').trimEnd(); return H.concat(E.length ? [row(F.map(f => FT(f)[1])), W.map(w => '='.repeat(w)).join('  '), ...E.map(e => row(F.map(f => val(e, f))))] : []).join('\n'); }
  if (o.fmt === 'csv') return H.concat(F.map(f => FT(f)[1]).join(','), ...E.map(e => F.map(f => val(e, f)).join(','))).join('\n');
  return H.concat(E.flatMap(e => [...F.map((f, k) => k < (o.agg || r.match).length ? `${pad(FT(f)[2] + ':', 27)}${val(e, f)}` : `${pad(FT(f)[2].toLowerCase() + ':', 27)}${val(e, f)}`), ''])).join('\n').trimEnd();
}
const showFlowIf = (d, only) => Object.keys(d.ifs).sort(ifSort).filter(n => (!only || n === only) && Object.keys(d.ifs[n].fnf).length + Object.keys(d.ifs[n].fnf6).length).map(n => [`Interface ${longIf(n)}`, ...[['fnf', 'ip'], ['fnf6', 'ipv6']].flatMap(([k, w]) => Object.entries(d.ifs[n][k]).flatMap(([dir, m]) => [`  FNF:  monitor:          ${m.mon}`, `        direction:        ${dir === 'input' ? 'Input' : 'Output'}`, `        traffic(${w}):    ${w === 'ip' ? '  ' : ''}${m.smp ? 'sampler ' + m.smp : 'on'}`]))].join('\n')).join('\n');

// ================================================================ sorties « show » : SPAN
const iList = l => l.join(',');
function showSpan(L, d, only) {
  const S = Object.entries(d.span).filter(([n]) => only == null || +n === only); if (!S.length) return only == null ? 'No SPAN configuration is present in the system.' : `Session ${only}\n---------\nThis session is not configured`; const f = (k, v) => pad(k, 25) + ': ' + v;
  return S.map(([n, s]) => {
    const T = s.type === 'erspan-source' ? 'ERSPAN Source Session' : s.type === 'erspan-destination' ? 'ERSPAN Destination Session' : s.src.some(x => x.k === 'remote') ? 'Remote Destination Session' : s.dst.rem != null ? 'Remote Source Session' : 'Local Session', o = ['Session ' + n, '---------', f('Type', T)]; if (/^erspan/.test(s.type)) o.push(f('Status', s.shut ? 'Admin Disabled' : 'Admin Enabled'));
    const by = (k, dir) => s.src.filter(x => x.k === k && x.dir === dir).map(x => x.v), sec = (t, k) => { if (!s.src.some(x => x.k === k)) return; o.push(pad(t, 25) + ':'); [['both', 'Both'], ['rx', 'RX Only'], ['tx', 'TX Only']].forEach(([a, b]) => { const l = by(k, a); if (l.length) o.push(f('    ' + b, k === 'if' ? iList(l) : l.join(','))); }); }; sec('Source Ports', 'if'); sec('Source VLANs', 'vlan'); const rm = s.src.find(x => x.k === 'remote'); if (rm) o.push(f('Source RSPAN VLAN', rm.v));
    if ((s.dst.ifs || []).length) { o.push(f('Destination Ports', iList(s.dst.ifs.map(x => x.i)))); if (!/^erspan/.test(s.type)) { o.push(f('    Encapsulation', s.dst.ifs[0].enc ? 'Replicate' : 'Native'), f('          Ingress', s.dst.ifs[0].ing ? 'Enabled' : 'Disabled')); } } if (s.dst.rem != null) o.push(f('Dest RSPAN VLAN', s.dst.rem)); if (s.filter.length) o.push(f('Filter VLANs', s.filter.join(',')));
    if (s.type === 'erspan-source') { if (s.er.ip != null) o.push(f('Destination IP Address', n2ip(s.er.ip))); if (s.er.id != null) o.push(f('Destination ERSPAN ID', s.er.id)); if (s.er.org != null) o.push(f('Origin IP Address', n2ip(s.er.org))); o.push(f('MTU', s.er.mtu || 9000)); } if (s.type === 'erspan-destination') { if (s.er.ip != null) o.push(f('Source IP Address', n2ip(s.er.ip))); if (s.er.id != null) o.push(f('Source ERSPAN ID', s.er.id)); } return o.join('\n');
  }).join('\n\n');
}
const showRspanVl = d => ['Remote SPAN VLANs', '------------------------------------------------------------------------------', Object.keys(d.vlans).filter(v => d.vlans[v].rspan).join(',')].join('\n');
const showVlan = (L, d) => ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------', ...Object.entries(d.vlans).map(([v, x]) => `${pad(v, 5)}${pad(x.name || 'VLAN' + String(v).padStart(4, '0'), 33)}active    ${d.ports.filter(p => d.ifs[p].l2 && d.ifs[p].mode === 'access' && d.ifs[p].vlan === +v && !isSpanDst(d, p)).join(', ')}`)].join('\n');
const vtxt = l => { const o = []; let a = null, b = null; for (const v of l.slice().sort((x, y) => x - y).concat(Infinity)) { if (b != null && v === b + 1) { b = v; continue; } if (a != null) o.push(a === b ? a : a + '-' + b); a = b = v; } return o.join(','); };
function showTrunk(L, d) { const T = d.ports.filter(p => d.ifs[p].l2 && d.ifs[p].mode === 'trunk' && L.c.up[d.name + '|' + p] && !isSpanDst(d, p)); if (!T.length) return ''; const al = p => d.ifs[p].allow == null ? '1-4094' : vtxt(d.ifs[p].allow) || 'none', ac = p => vtxt(Object.keys(d.vlans).map(Number).filter(v => allows(d.ifs[p], v))) || 'none'; return ['Port        Mode             Encapsulation  Status        Native vlan', ...T.map(p => pad(p, 12) + pad('on', 17) + pad('802.1q', 15) + pad('trunking', 14) + '1'), '', 'Port        Vlans allowed on trunk', ...T.map(p => pad(p, 12) + al(p)), '', 'Port        Vlans allowed and active in management domain', ...T.map(p => pad(p, 12) + ac(p)), '', 'Port        Vlans in spanning tree forwarding state and not pruned', ...T.map(p => pad(p, 12) + ac(p))].join('\n'); }

// ================================================================ sorties « show » : IP SLA et suivi
const slaT = s => s.type || 'unknown';
const showSlaCfg = (d, only) => ['IP SLAs Infrastructure Engine-III', ...Object.entries(d.sla).filter(([n]) => only == null || +n === only).map(([n, s]) => [`Entry number: ${n}`, `Owner: `, `Tag: ${s.tag || ''}`, `Operation timeout (milliseconds): ${s.tmo}`, `Type of operation to perform: ${slaT(s)}`, `Target address/Source ${s.src ? 'interface' : 'address'}: ${s.dst != null ? n2ip(s.dst) : '0.0.0.0'}/${s.src ? longIf(s.src) : s.sip != null ? n2ip(s.sip) : '0.0.0.0'}`, ...(s.port ? [`Target port/Source port: ${s.port}/0`] : []), `Type Of Service parameter: 0x${(s.tos || 0).toString(16)}`, ...(s.type === 'udp-jitter' ? [`Codec type: ${s.codec || 'default'}`, 'Number Of Packets/Interval (milliseconds): ' + (s.codec ? '1000/20' : '10/20')] : ['Request size (ARR data portion): 28']), 'Verify data: No', 'Schedule:', `   Operation frequency (seconds): ${s.freq}  (not considered if randomly scheduled)`, `   Next Scheduled Start Time: ${s.run ? 'Start Time already passed' : 'Pending trigger'}`, '   Group Scheduled : FALSE', `   Life (seconds): ${s.run ? 'Forever' : 3600}`, '   Entry Ageout (seconds): never', `   Status of entry (SNMP RowStatus): ${s.run ? 'Active' : 'notInService'}`, `Threshold (milliseconds): ${s.thr}`, 'Distribution Statistics:', '   Number of statistic hours kept: 2'].join('\n'))].join('\n');
const showSlaStat = (L, d, only) => ['IPSLAs Latest Operation Statistics', '', ...Object.entries(d.sla).filter(([n]) => only == null || +n === only).map(([n, s]) => {
  const z = L.st.sla[d.name + '|' + n], r = z ? z.rc : 'Unknown', o = [`IPSLA operation id: ${n}`]; if (s.type === 'udp-jitter') o.push('Type of operation: udp-jitter'); o.push(`        Latest RTT: ${z && z.rtt ? z.rtt + ' milliseconds' : 'NoConnection/Busy/Timeout'}`, `Latest operation start time: ${z ? fmtClock(d, devMs(L, d) - (L.t % s.freq) * 1000).replace(/\.\d+/, '') : 'Unknown'}`, `Latest operation return code: ${r}`);
  if (s.type === 'udp-jitter' && z) { const N = s.codec ? 1000 : 10, lost = z.rtt ? Math.round(N * (z.loss || 0)) : 0, q = z.rtt || 0, j = q ? 1 + hash(n + 'j') % 3 : 0; o.push('RTT Values:', `        Number Of RTT: ${pad(q ? N - lost : 0, 16)}RTT Min/Avg/Max: ${Math.max(0, q - 1)}/${q}/${q ? q + 3 : 0} milliseconds`, 'Latency one-way time:', '        Number of Latency one-way Samples: 0', '        Source to Destination Latency one way Min/Avg/Max: 0/0/0 milliseconds', '        Destination to Source Latency one way Min/Avg/Max: 0/0/0 milliseconds', 'Jitter Time:', `        Number of SD Jitter Samples: ${q ? N - lost - 1 : 0}`, `        Number of DS Jitter Samples: ${q ? N - lost - 1 : 0}`, `        Source to Destination Jitter Min/Avg/Max: 0/${j}/${j * 3} milliseconds`, `        Destination to Source Jitter Min/Avg/Max: 0/${j}/${j * 2} milliseconds`, 'Packet Loss Values:', `        Loss Source to Destination: ${lost}`, '        Loss Destination to Source: 0', '        Out Of Sequence: 0      Tail Drop: 0', '        Packet Late Arrival: 0  Packet Skipped: 0', 'Voice Score Values:', `        Calculated Planning Impairment Factor (ICPIF): ${s.codec && q ? 1 + Math.round(lost / N * 100) : 0}`, `        Mean Opinion Score (MOS): ${s.codec && q ? (4.34 - lost / N * 12).toFixed(2) : 0}`); }
  o.push(`Number of successes: ${z ? z.ok : 0}`, `Number of failures: ${z ? z.ko : 0}`, `Operation time to live: ${s.run ? 'Forever' : '0'}`); return o.join('\n');
})].join('\n').replace(/\nIPSLA operation id/g, '\n\nIPSLA operation id').replace('\n\n\n', '\n\n');
const showSlaSum = (L, d) => ['IPSLAs Latest Operation Summary', 'Codes: * active, ^ inactive, ~ pending', 'All Stats are in milliseconds. Stats with u are in microseconds', '', 'ID           Type        Destination       Stats       Return      Last', '                                           (ms)        Code        Run ', '-----------------------------------------------------------------------', ...Object.entries(d.sla).map(([n, s]) => { const z = L.st.sla[d.name + '|' + n], a = Math.max(1, Math.floor(L.t % s.freq)); return `${pad((s.run ? '*' : '~') + n, 13)}${pad(slaT(s), 12)}${pad(s.dst != null ? n2ip(s.dst) : '-', 18)}${pad(z && z.rtt ? 'RTT=' + z.rtt : '-', 12)}${pad(z ? z.rc : 'Unknown', 11)} ${z ? `${a} second${a > 1 ? 's' : ''} ago` : 'Pending'}`; })].join('\n');
const showSlaResp = d => ['        General IP SLA Responder on Control port 1967', `General IP SLA Responder is: ${d.resp ? 'Enabled' : 'Disabled'}`, 'Number of control message received: ' + (d.resp ? 84 : 0) + ' Number of errors: 0 ', '', '        Permanent Port IP SLA Responder', `Permanent Port IP SLA Responder is: ${d.perm.length ? 'Enabled' : 'Disabled'}`, ...['udp', 'tcp'].flatMap(k => { const l = d.perm.filter(x => x.pr === k); return l.length ? ['', `${k === 'udp' ? 'udpEcho' : 'tcpConnect'} Responder:`, '  IP Address             Port', ...l.map(x => `  ${pad(n2ip(x.ip), 23)}${x.port}`)] : []; })].join('\n');
const trkVal = (L, d, t) => t.op === 'pct' ? `${trkSum(L, d, t)}%` : trkSum(L, d, t) + '/' + t.obj.reduce((a, o) => a + (o.w || 10), 0);
function showTrack(L, d, only, brief) {
  const T = Object.entries(d.trk).filter(([n]) => only == null || +n === only), sfx = n => +n > 1 ? 's' : ''; if (!T.length) return '';
  const ty = t => t.k === 'if' ? ['interface', longIf(t.ifn), WHAT[t.what]] : t.k === 'route' ? [`ip${is6(t.p) ? 'v6' : ''} route`, pTxt(t.p, t.m), 'reachability'] : t.k === 'sla' ? ['ip sla', t.n, t.what] : ['list', '', t.op === 'pct' ? 'percentage' : t.op === 'wgt' ? 'weight' : 'boolean'];
  if (brief) return ['Track Type        Instance                   Parameter        State Last Change'].concat(T.map(([n, t]) => { const s = L.st.trk[d.name + '|' + n], [a, b, c] = ty(t); return `${pad(n, 6)}${pad(a, 12)}${pad(b, 27)}${pad(c, 17)}${pad(s.u ? 'Up' : 'Down', 6)}${hms(L.t - s.since)}`; })).join('\n');
  return T.map(([n, t]) => {
    const s = L.st.trk[d.name + '|' + n], u = s.u, o = [`Track ${n}`], wait = s.pend != null ? `, delayed ${u ? 'Down' : 'Up'} (${Math.max(0, Math.ceil((u ? t.dd : t.du) - (L.t - s.pend)))} secs remaining)` : '', ud = u ? 'Up' : 'Down';
    if (t.k === 'if') o.push(`  Interface ${longIf(t.ifn)} ${WHAT[t.what]}`, `  ${{ ip: 'IP routing', ip6: 'IPv6 routing', line: 'Line protocol' }[t.what]} is ${ud}${wait}`);
    else if (t.k === 'route') { const r = L.c.rt[d.name].find(x => x.p === t.p && x.m === t.m), v = is6(t.p); o.push(`  IP${v ? 'v6' : ''} route ${v ? pTxt(t.p, t.m) : n2ip(t.p) + ' ' + n2ip(t.m)} reachability`, `  Reachability is ${u ? `Up (${r && /C/.test(r.code) ? 'connected' : r && r.code === 'O' ? 'OSPF' : 'static'})` : `Down (no ip${v ? 'v6' : ''} route)`}${wait}`, `  First-hop interface is ${u && r ? longIf(r.ifn) : 'unknown'}`); }
    else if (t.k === 'sla') o.push(`  IP SLA ${t.n} ${t.what}`, `  ${t.what === 'state' ? 'State' : 'Reachability'} is ${ud}${wait}`); else if (t.op === 'and' || t.op === 'or') o.push(`  List boolean ${t.op}`, `  Boolean ${t.op.toUpperCase()} is ${ud}${wait}`); else { const w = t.op === 'pct' ? 'percentage' : 'weight'; o.push(`  List threshold ${w}`, `  Threshold ${w} is ${ud} (${trkVal(L, d, t)})${wait}`); }
    o.push(`    ${s.n} change${sfx(s.n)}, last change ${hms(L.t - s.since)}`); if (t.k === 'list') { const all = t.obj.reduce((a, q) => a + (q.w || 10), 0); t.obj.forEach(x => o.push(`    object ${x.n}${x.not ? ' not' : ''} ${d.trk[x.n] ? `${trackUp(L, d, x.n) ? 'Up' : 'Down'}${t.op === 'pct' ? ` (${Math.round(100 / t.obj.length)}%)` : t.op === 'wgt' ? ` (${x.w || 10}/${all})` : ''}` : 'Undefined'}`)); }
    if (t.up != null) o.push(`  Threshold ${t.op === 'pct' ? 'percentage' : 'weight'} down ${t.dn == null ? t.up - 1 : t.dn} up ${t.up}`); if (t.dd || t.du) o.push(`  Delay ${[t.du && `up ${t.du} sec${sfx(t.du)}`, t.dd && `down ${t.dd} sec${sfx(t.dd)}`].filter(Boolean).join(', ')}`);
    if (t.k === 'sla') { const z = L.st.sla[d.name + '|' + t.n]; o.push(`  Latest operation return code: ${z ? z.rc : 'Unknown'}`, ...(z && z.rtt ? ['  Latest RTT (millisecs) ' + z.rtt] : [])); }
    const by = [...(d.routes.some(r => r.track === +n && !is6(r.p)) ? ['    Static IP Routing 0'] : []), ...(d.routes.some(r => r.track === +n && is6(r.p)) ? ['    Static IPv6 Routing 0'] : []), ...Object.entries(d.trk).filter(([, x]) => x.k === 'list' && x.obj.some(q => q.n === +n)).map(([k]) => `    Track List ${k}`), ...Object.entries(d.rmap).filter(([, l]) => l.some(e => e.ver.some(v => v.trk === +n))).map(([k]) => `    Route Map ${k}`)]; if (by.length) o.push('  Tracked by:', ...by); return o.join('\n');
  }).join('\n\n');
}

// ================================================================ sorties « show » : IP, OSPF, listes
const showIpBrief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(d.ifs).filter(n => !/^Nu/.test(n)).sort(ifSort).map(n => { const i = d.ifs[n], s = ifState(L, d.name, n); return `${pad(longIf(n), 23)}${pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16)}YES ${pad(i.ip != null ? 'NVRAM' : 'unset', 7)}${pad(s[0], 22)}${s[1]}`; })).join('\n');
function showInt(L, d, n) {
  const i = d.ifs[n], s = ifState(L, d.name, n), mon = isSpanDst(d, n) && s[0] === 'up'; const io = dir => L.c.tr.reduce((a, t) => t.w.evs.some(e => e.d === d.name && e.i === n && e.dir === dir) ? [a[0] + t.pps * t.len * 8, a[1] + t.pps] : a, [0, 0]), a = io('rx'), b = io('tx');
  return [`${longIf(n)} is ${s[0]}, line protocol is ${mon ? 'down (monitoring)' : s[1]}${isPhy(n) && !mon ? ` ${s[1] === 'up' ? '(connected)' : '(notconnect)'}` : ''} `, `  Hardware is ${isPhy(n) ? (/^Te/.test(n) ? 'Ten Gigabit Ethernet' : 'Gigabit Ethernet') : /^Lo/.test(n) ? 'Loopback' : 'Ethernet SVI'}, address is ${ifMac(d, n)} (bia ${ifMac(d, n)})`, ...(i.desc ? ['  Description: ' + i.desc] : []), ...(i.ip != null ? [`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`] : []), `  MTU 1500 bytes, BW ${/^Te/.test(n) ? 10000000 : 1000000} Kbit/sec, DLY 10 usec, `, `     reliability 255/255, txload ${1 + Math.floor(b[0] / 1e9 * 254)}/255, rxload ${1 + Math.floor(a[0] / 1e9 * 254)}/255`, `  5 minute input rate ${a[0]} bits/sec, ${a[1]} packets/sec`, `  5 minute output rate ${b[0]} bits/sec, ${b[1]} packets/sec`, '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored', '     0 output errors, 0 collisions, 1 interface resets'].join('\n');
}
function showRoute(L, d, ip) {
  const R = L.c.rt[d.name].filter(r => !is6(r.p)), T = { S: 'static', O: 'ospf ' + (d.ospf ? d.ospf.pid : 1), C: 'connected', L: 'connected' };
  if (ip != null) { const r = lookup(L, d, ip); if (!r) return '% Network not in table'; const df = r.m === 0; return [`Routing entry for ${n2ip(r.p)}/${lenOf(r.m)}${df ? ', supernet' : ''}`, `  Known via "${T[r.code]}", distance ${r.ad}, metric ${r.met}${/[CL]/.test(r.code) ? ' (connected, via interface)' : df ? ', candidate default path' : r.code === 'O' ? ', type intra area' : ''}`, '  Routing Descriptor Blocks:', `  * ${r.nh != null ? n2ip(r.nh) + (r.code === 'O' ? ', via ' + longIf(r.ifn) : '') : 'directly connected, via ' + longIf(r.ifn)}`, `      Route metric is ${r.met}, traffic share count is 1`].join('\n'); }
  const df = R.find(r => r.m === 0), o = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       * - candidate default, U - per-user static route', '', df ? `Gateway of last resort is ${df.nh != null ? n2ip(df.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''], by = {};
  if (df) o.push(`S*    0.0.0.0/0 [${df.ad}/0]${df.nh != null ? ' via ' + n2ip(df.nh) : ' is directly connected, ' + longIf(df.ifn)}`); for (const r of R) { if (r.m === 0) continue; const a = r.p >>> 24, c = a < 128 ? 8 : a < 192 ? 16 : 24; (by[netOf(r.p, maskOf(c)) + '/' + c] ||= []).push(r); }
  for (const k of Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b))) { const l = by[k].sort((a, b) => a.p - b.p || lenOf(a.m) - lenOf(b.m)), ms = new Set(l.map(r => r.m)).size, [p, c] = k.split('/'); o.push(`      ${n2ip(+p)}/${c} is ${ms > 1 ? 'variably ' : ''}subnetted, ${l.length} subnet${l.length > 1 ? 's' : ''}${ms > 1 ? `, ${ms} masks` : ''}`); for (const r of l) o.push(`${pad(r.code, 9)}${n2ip(r.p)}/${lenOf(r.m)} ${r.nh != null ? `[${r.ad}/${r.met}] via ${n2ip(r.nh)}${r.code === 'O' ? ', ' + hms(L.t % 7000) + ', ' + longIf(r.ifn) : ''}` : `is directly connected, ${longIf(r.ifn)}`}`); } return o.join('\n');
}
const showNbr = (L, d) => ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface', ...(L.c.adj[d.name] || []).filter(x => x.st).map(x => { const hi = rid(L.D[x.o]) > rid(d), p2p = d.ifs[x.i].p2p; return `${pad(n2ip(rid(L.D[x.o])), 16)}${lpad(p2p ? 0 : 1, 3)}   ${pad(`${x.st}/${p2p ? '  -' : hi ? 'DR' : 'BDR'}`, 16)}${hms(ded(d.ifs[x.i]) - 1 - hash(x.o + Math.floor(L.t)) % hel(d.ifs[x.i]))}    ${pad(n2ip(x.ip), 16)}${longIf(x.i)}`; })].join('\n');
const ospfIfs = (L, d) => Object.keys(d.ifs).sort(ifSort).filter(n => ospfArea(d, n) != null);
const showOspfIfB = (L, d) => ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C', ...ospfIfs(L, d).map(n => { const i = d.ifs[n], f = L.c.adj[d.name].filter(x => x.i === n && x.st === 'FULL').length, u = L.c.up[d.name + '|' + n]; return `${pad(n, 13)}${pad(d.ospf.pid, 6)}${pad(ospfArea(d, n), 16)}${pad(n2ip(i.ip) + '/' + lenOf(i.mask), 19)}${pad(cost(i), 6)}${pad(!u ? 'DOWN' : /^Lo/.test(n) ? 'LOOP' : i.p2p ? 'P2P' : 'DR', 6)}${f}/${f}`; })].join('\n');
const showOspfIf = (L, d, n) => { if (ospfArea(d, n) == null) return `%OSPF: OSPF not enabled on ${longIf(n)}`; const i = d.ifs[n], u = L.c.up[d.name + '|' + n], f = L.c.adj[d.name].filter(x => x.i === n && x.st === 'FULL'); return [`${longIf(n)} is ${u ? 'up' : 'down'}, line protocol is ${u ? 'up' : 'down'} `, `  Internet Address ${n2ip(i.ip)}/${lenOf(i.mask)}, Interface ID 8, Area ${ospfArea(d, n)}`, `  Process ID ${d.ospf.pid}, Router ID ${n2ip(rid(d))}, Network Type ${i.p2p ? 'POINT_TO_POINT' : 'BROADCAST'}, Cost: ${cost(i)}`, `  Transmit Delay is 1 sec, State ${i.p2p ? 'POINT_TO_POINT' : 'DR, Priority 1'}`, `  Timer intervals configured, Hello ${hel(i)}, Dead ${ded(i)}, Wait ${ded(i)}, Retransmit 5`, ...(d.ospf.passive.includes(n) ? ['    No Hellos (Passive interface) '] : [`    Hello due in 00:00:0${Math.floor(L.t) % Math.min(9, hel(i))}`]), `  Neighbor Count is ${f.length}, Adjacent neighbor count is ${f.length} `, ...f.map(x => `    Adjacent with neighbor ${n2ip(rid(L.D[x.o]))}`)].join('\n'); };
const adTxt = a => a === 'any' ? 'any' : is6(a[0]) ? (a[1] === 128 ? 'host ' + a[0] : a[0] + '/' + a[1]) : a[1] === 0 ? 'host ' + n2ip(a[0]) : n2ip(a[0]) + ' ' + n2ip(a[1]);
const poTxt = (p, q) => q != null ? ` range ${p} ${q}` : p != null ? ' eq ' + p : '';
const aceTxt = (e, std, sh) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act} ${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : sh ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : adTxt(e.s)}` : `${e.act} ${e.pr} ${adTxt(e.s)}${poTxt(e.sp)} ${adTxt(e.d)}${poTxt(e.dp, e.dp2)}${e.ic ? ' ' + e.ic : ''}${e.log ? ' log' : ''}`;
const showAcl = (d, only) => Object.entries(d.acl).filter(([n]) => !only || n === only).map(([n, a]) => [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, a.std, true)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`)).join('\n')).join('\n');
const showVersion = (L, d) => ['Cisco IOS XE Software, Version 17.09.04a', `Cisco IOS Software [Cupertino], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.9.4a, RELEASE SOFTWARE (fc1)`, '', `${d.host} uptime is 6 weeks, 3 days, 4 hours, 11 minutes`, 'System returned to ROM by reload', '', `cisco ${d.model} processor with 8 GB of physical memory.`, `Processor board ID ${d.sn}`, '', 'Configuration register is 0x2102'].join('\n');

// ================================================================ administration : lignes, services et accès
const lineFor = (d, six) => { const l = d.vty[0]; return { l, acl: six ? l.a6 : l.a4 }; }; // une nouvelle session prend la première ligne libre
const sshOn = d => !!d.rsa || !!d.mg.rsa;
/* Un port TCP ou UDP de l'équipement répond-il à cette source ? L'access-class d'une ligne et les listes propres à NETCONF,
   RESTCONF et au serveur web se lisent famille par famille : une liste IPv4 ne dit rien d'une session IPv6. */
function portOpen(d, pr, dp, src, dst, sla) {
  const six = is6(src), g = d.mg, ok = n => !n || aclEval(d, n, { pr, s: src, d: dst, dp, sp: 50000 }) !== false;
  if (sla && d.resp) return true; if (d.perm.some(x => x.pr === pr && x.ip === dst && x.port === dp)) return true;
  if (pr === 'udp') return dp === 161 ? snmpOn(d) : dp === 1967 ? d.resp : false; const { l, acl } = lineFor(d, six), has = k => l.tin === 'all' || l.tin.split(' ').includes(k);
  if (dp === 22) return sshOn(d) && has('ssh') && ok(acl); if (dp === 23) return has('telnet') && ok(acl); if (dp === 830) return sshOn(d) && g.nc.on && ok(six ? g.nc.a6 : g.nc.a4);
  return dp === 80 || dp === 443 ? g.web[dp] && ok(six ? g.web.a6 : g.web.a4) : false;
}
const SVC = { ssh: 22, scp: 22, telnet: 23, netconf: 830, restconf: 443, https: 443, http: 80 };
/* Ouvre un service d'administration de bout en bout : chemin, filtre, service, identité, droits. */
function access(L, from, ip, svc, u, pw) {
  const r = flow(L, from, ip, { pr: 'tcp', dp: SVC[svc], len: 60 }), T = L.D[r.at], no = (why, x) => Object.assign({ ok: false, why, d: r.ok ? T.name : null, r }, x);
  if (!r.ok) return no(r.why === 'closed' ? 'refused' : r.told ? 'unreach' : 'timeout'); if (!isDev(T)) return no('nodev'); const g = T.mg, a = g.users[u], web = /http|rest/.test(svc), six = is6(ip);
  if (svc === 'restconf' && !g.rc.on) return no('404'); if (svc === 'restconf' && (six ? g.rc.a6 : g.rc.a4) && aclEval(T, six ? g.rc.a6 : g.rc.a4, { pr: 'tcp', s: r.p.s, d: ip, dp: 443 }) === false) return no('403');
  if (web && g.web.auth !== 'local' && !(g.web.auth === 'aaa' && g.aaa.nm)) return no('401'); if (!web && svc !== 'netconf' && !g.aaa.nm && T.vty[0].auth !== 'local') return no('auth'); if (!a || a.pw !== pw) return no(web ? '401' : 'auth');
  // avec aaa new-model, le niveau 15 n'est accordé que si l'autorisation exec le dit
  const lv = g.aaa.nm && !g.aaa.exec ? 1 : a.lv; if (svc === 'netconf' && g.aaa.nm && !g.aaa.login) return no('auth'); if ((svc === 'netconf' || svc === 'restconf') && lv < 15) return no('priv'); if (svc === 'scp' && !g.scp) return no('scpoff'); if (svc === 'scp' && lv < 15) return no('priv');
  return { ok: true, d: T.name, lv, r };
}
// mot de passe affiché sous forme codée (type 9) et relisible par « configure replace »
const enc9 = s => '$9$' + [...s].map(c => (c.charCodeAt(0) ^ 0x5a).toString(16).padStart(2, '0')).join('') + '.Au', dec9 = s => (s.slice(3, -3).match(/../g) || []).map(h => String.fromCharCode(parseInt(h, 16) ^ 0x5a)).join('');
const lnTxt = l => [...(l.to[0] !== 10 || l.to[1] ? [` exec-timeout ${l.to[0]} ${l.to[1]}`] : []), ...(l.a4 ? [` access-class ${l.a4} in`] : []), ...(l.a6 ? [` ipv6 access-class ${l.a6} in`] : []), ...(l.syn ? [' logging synchronous'] : []), ...(l.auth === 'local' ? [' login local'] : [' login'])];
const mgTop = d => { const g = d.mg, a = d.arch; return [...(g.aaa.nm ? ['aaa new-model'] : []), ...(g.aaa.login ? ['aaa authentication login default ' + g.aaa.login] : []), ...(g.aaa.con ? ['aaa authorization console'] : []), ...(g.aaa.exec ? ['aaa authorization exec default ' + g.aaa.exec] : []), ...(g.dom ? ['ip domain name ' + g.dom] : []), ...Object.entries(g.users).map(([n, u]) => `username ${n} privilege ${u.lv} secret 9 ${enc9(u.pw)}`),
  ...(a ? ['archive', ...(a.log ? [' log config', ...(a.log.on ? ['  logging enable'] : []), ...(a.log.size !== 100 ? ['  logging size ' + a.log.size] : []), ...(a.log.notify ? ['  notify syslog contenttype plaintext'] : []), ...(a.log.hide ? ['  hidekeys'] : [])] : []), ...(a.path ? [' path ' + a.path] : []), ...(a.max !== 10 ? [' maximum ' + a.max] : []), ...(a.wm ? [' write-memory'] : []), ...(a.per ? [' time-period ' + a.per] : [])] : [])]; };
const mgBot = d => {
  const g = d.mg, o = []; if (g.web[80]) o.push('ip http server'); if (g.web.a4) o.push('ip http access-class ipv4 ' + g.web.a4); if (g.web.a6) o.push('ip http access-class ipv6 ' + g.web.a6); if (g.web.auth) o.push('ip http authentication ' + g.web.auth); if (g.web[443]) o.push('ip http secure-server'); if (g.sshv) o.push('ip ssh version ' + g.sshv); if (g.scp) o.push('ip scp server enable');
  o.push('line con 0', ...lnTxt(d.con)); for (let i = 0; i < 16;) { const k = JSON.stringify(d.vty[i]); let j = i; while (j < 15 && j !== 4 && JSON.stringify(d.vty[j + 1]) === k) j++; o.push(`line vty ${i}${j > i ? ' ' + j : ''}`, ...lnTxt(d.vty[i]), ` transport input ${d.vty[i].tin}`); i = j + 1; }
  if (g.nc.on) o.push('netconf-yang'); if (g.nc.a4) o.push('netconf-yang ssh ipv4 access-list name ' + g.nc.a4); if (g.nc.a6) o.push('netconf-yang ssh ipv6 access-list name ' + g.nc.a6); if (g.rc.on) o.push('restconf'); if (g.rc.a4) o.push('restconf ipv4 access-list name ' + g.rc.a4); if (g.rc.a6) o.push('restconf ipv6 access-list name ' + g.rc.a6); return o;
};
const showSsh = d => sshOn(d) ? [`SSH Enabled - version ${d.mg.sshv === 2 ? '2.0' : '1.99'}`, 'Authentication methods:publickey,keyboard-interactive,password', 'Authentication timeout: 120 secs; Authentication retries: 3', 'Minimum expected Diffie Hellman key size : 2048 bits', `IOS Keys in SECSH format(ssh-rsa, base64 encoded): ${d.host}.${d.mg.dom || 'local'}`, `Modulus Size : ${d.rsa || d.mg.rsa} bits`].join('\n') : 'SSH Disabled - version 1.99\n%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).';
const showNc = d => [`netconf-yang: ${d.mg.nc.on ? 'enabled' : 'disabled'}`, 'netconf-yang candidate-datastore: disabled', 'netconf-yang side-effect-sync: enabled', 'netconf-yang ssh port: 830'].join('\n');
const showYang = d => { const n = d.mg.nc.on || d.mg.rc.on; return [['confd', n], ['nesd', n], ['syncfd', n], ['ncsshd', d.mg.nc.on], ['dmiauthd', n], ['nginx', d.mg.rc.on || d.mg.web[80] || d.mg.web[443]], ['ndbmand', n], ['pubd', n]].map(([k, v]) => `${pad(k, 17)}: ${v ? 'Running' : 'Not Running'}`).join('\n'); };
const showHttp = d => { const w = d.mg.web, s = x => x ? 'Enabled' : 'Disabled'; return [`HTTP server status: ${s(w[80])}`, 'HTTP server port: 80', `HTTP server authentication method: ${w.auth || 'enable'}`, `HTTP server access class: ${w.a4 ? 'IPv4 ' + w.a4 : 'None'}`, `HTTP server IPv6 access class: ${w.a6 || 'None'}`, `HTTP secure server status: ${s(w[443])}`, 'HTTP secure server port: 443'].join('\n'); };
const showLines = d => ['   Tty Typ     Tx/Rx    A Modem  Roty AccO AccI   Uses   Noise  Overruns   Int', '*    0 CTY              -    -      -    -    -      0       0     0/0       -', ...d.vty.map((l, i) => `   ${lpad(i + 1, 3)} VTY              -    -      -    -${lpad(l.a4 || '-', 5)}${lpad(i ? 0 : 3, 7)}       0     0/0       -`)].join('\n');

// ================================================================ IPv6 : interfaces, routes, listes
const ll6 = (d, n) => { const h = ifMac(d, n).replace(/\./g, ''), b = (parseInt(h.slice(0, 2), 16) ^ 2).toString(16).padStart(2, '0'); return ip6(`fe80::${b}${h.slice(2, 4)}:${h.slice(4, 6)}ff:fe${h.slice(6, 8)}:${h.slice(8)}`); };
const showInt6 = (L, d) => Object.keys(d.ifs).filter(n => !/^Nu/.test(n)).sort(ifSort).map(n => { const i = d.ifs[n], s = ifState(L, d.name, n); return `${pad(longIf(n), 23)}[${s[0]}/${s[1]}]\n${i.ip6 != null || i.en6 ? `    ${ll6(d, n)}${i.ip6 != null ? '\n    ' + i.ip6 : ''}` : '    unassigned'}`; }).join('\n');
function showRoute6(L, d, ip) {
  const R = L.c.rt[d.name].filter(r => is6(r.p)); if (ip != null) { const r = lookup(L, d, ip); return !r ? '% Route not found' : [`Routing entry for ${pTxt(r.p, r.m)}`, `  Known via "${r.code === 'S' ? 'static' : r.code === 'L' ? 'local' : 'connected'}", distance ${r.ad}, metric 0${/C/.test(r.code) ? ', type connected' : r.code === 'L' ? ', type receive, connected' : ''}`, '  Route count is 1/1, share count 0', '  Routing paths:', `    ${r.nh != null ? r.nh : /[CL]/.test(r.code) ? (r.code === 'L' ? 'receive' : 'directly connected') + ' via ' + longIf(r.ifn) : 'directly connected via ' + longIf(r.ifn)}`, `      Last updated ${hms(L.t % 90000)} ago`].join('\n'); }
  const b = r => String(big6(r.p)).padStart(40, '0') + String(r.m).padStart(3, '0'); return [`IPv6 Routing Table - default - ${R.length + 1} entries`, 'Codes: C - Connected, L - Local, S - Static, U - Per-user Static route', '       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1', '       O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1, OE2 - OSPF ext 2', ...R.sort((x, y) => b(x) < b(y) ? -1 : 1).map(r => `${pad(r.code, 4)}${pTxt(r.p, r.m)} [${r.ad}/0]\n     via ${r.nh != null ? r.nh : longIf(r.ifn) + (r.code === 'L' || r.code === 'LC' ? ', receive' : ', directly connected')}`), 'L   FF00::/8 [0/0]\n     via Null0, receive'].join('\n');
}
const ace6 = e => e.rem != null ? 'remark ' + e.rem : `${e.act} ${e.pr} ${adTxt(e.s)}${poTxt(e.sp)} ${adTxt(e.d)}${poTxt(e.dp, e.dp2)}${e.ic ? ' ' + (e.ic === 'echo' ? 'echo-request' : e.ic) : ''}${e.log ? ' log' : ''}`;
const showAcl6 = (d, only) => Object.entries(d.acl6).filter(([n]) => !only || n === only).map(([n, a]) => [`IPv6 access list ${n}`, ...a.ent.filter(e => e.rem == null).map(e => `    ${ace6(e)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''} sequence ${e.seq}`)].join('\n')).join('\n');
const rmTxt = e => [...(e.m4 ? [' match ip address ' + e.m4] : []), ...(e.m6 ? [' match ipv6 address ' + e.m6] : []), ...e.ver.map(v => ` set ip${is6(v.nh) ? 'v6' : ''} next-hop verify-availability ${n2ip(v.nh)} ${v.seq} track ${v.trk}`), ...(e.nh4 != null ? [' set ip next-hop ' + n2ip(e.nh4)] : []), ...(e.nh6 != null ? [' set ipv6 next-hop ' + e.nh6] : [])];
const showRmap = (L, d, only) => Object.entries(d.rmap).filter(([n]) => !only || n === only).flatMap(([n, l]) => l.map(e => { const pk = L.c.tr.filter(t => t.w.l3.some(z => z.d === d.name && z.pbr === n)).length, x = Math.floor(pk * L.t * 3); return [`route-map ${n}, ${e.act}, sequence ${e.seq}`, '  Match clauses:', ...(e.m4 ? [`    ip address (access-lists): ${e.m4} `] : []), ...(e.m6 ? [`    ipv6 address ${e.m6}`] : []), '  Set clauses:', ...e.ver.map(v => `    ip${is6(v.nh) ? 'v6' : ''} next-hop verify-availability ${n2ip(v.nh)} ${v.seq} track ${v.trk}  [${d.trk[v.trk] ? (trackUp(L, d, v.trk) ? 'up' : 'down') : 'undefined'}]`), ...(e.nh4 != null ? ['    ip next-hop ' + n2ip(e.nh4)] : []), ...(e.nh6 != null ? ['    ipv6 next-hop ' + e.nh6] : []), `  Policy routing matches: ${x} packets, ${x * 420} bytes`].join('\n'); })).join('\n');

// ================================================================ archive : copies, registre des commandes, retour arrière
const stampF = (L, d) => { const ms = devMs(L, d), z = zone(d, ms), t = new Date(ms + z.o * 60000 + 137); return `${MON[t.getUTCMonth()]}-${two(t.getUTCDate())}-${two(t.getUTCHours())}-${two(t.getUTCMinutes())}-${two(t.getUTCSeconds())}.${String(t.getUTCMilliseconds()).padStart(3, '0')}${z.n === 'UTC' ? '' : '-' + z.n}`; };
function archSave(L, d) {
  const a = d.arch; if (!a || !a.path) return null; const f = `${/:/.test(a.path) ? '' : 'bootflash:'}${a.path}-${stampF(L, d)}-${d.arn++}`; d.files[f] = { k: 'cfg', c: runCfg(L, d.name), t: L.t }; d.arl.push(f); while (d.arl.length > a.max) delete d.files[d.arl.shift()]; return f;
}
const showArch = (L, d) => { const a = d.arch; if (!a || !a.path) return ' Archive feature not enabled'; return [`The maximum archive configurations allowed is ${a.max}.`, `There are currently ${d.arl.length} archive configurations saved.`, `The next archive file will be named ${/:/.test(a.path) ? '' : 'bootflash:'}${a.path}-<timestamp>-${d.arn}`, ' Archive #  Name', ...Array.from({ length: a.max }, (_, k) => `   ${pad(k + 1, 8)}${d.arl[k] || ''}${d.arl[k] && k === d.arl.length - 1 ? ' <- Most Recent' : ''}`)].join('\n'); };
const showClog = (d, f) => [' idx   sess           user@line      Logged command', ...d.clog.filter(f || (() => true)).map(c => `${lpad(c.i, 5)}${lpad(c.s, 6)}${lpad(c.u + '@' + c.v, 20)}     |${c.c}`)].join('\n');
const showClogStat = d => ['Config Log Session Info:', `        Number of sessions being tracked: ${new Set(d.clog.map(c => c.s)).size}`, `        Memory being held: ${d.clog.length * 83 + 3934} bytes`, '', 'Config Log log-queue Info:', `        Number of entries in the log-queue: ${d.clog.length}`, `        Memory being held by the log-queue: ${d.clog.length * 391} bytes`].join('\n');
// configuration découpée en sections : [en-tête, lignes filles]
const sects = t => { const o = []; for (const l of t.split('\n')) { if (!l.trim() || l === '!' || l === 'end' || /^version/.test(l)) continue; if (/^\s/.test(l) && o.length) o[o.length - 1][1].push(l); else o.push([l, []]); } return o; };
/* « + » : seulement dans le second fichier ; « - » : seulement dans le premier. L'en-tête d'une section commune s'affiche sans signe. */
function diffCfg(a, b) {
  const A = sects(a), B = sects(b), o = []; for (const [h, l] of B) { const x = A.find(s => s[0] === h); if (!x) o.push('+' + h, ...l.map(y => ' +' + y.trim())); else { const p = l.filter(y => !x[1].includes(y)), q = x[1].filter(y => !l.includes(y)); if (p.length + q.length) o.push(h, ...p.map(y => ' +' + y.trim()), ...q.map(y => ' -' + y.trim())); } }
  for (const [h, l] of A) if (!B.some(s => s[0] === h)) o.push('-' + h, ...l.map(y => ' -' + y.trim())); return ['!Contextual Config Diffs:', ...(o.length ? o : ['!No changes were found'])].join('\n');
}
// configure replace : la configuration devient exactement celle du fichier ; journaux, fichiers, clés et utilisateurs SNMPv3 restent
function replaceCfg(L, d, text) {
  const n = d.name, old = clone(Object.fromEntries(['log', 'nlog', 'saved', 'start', 'files', 'arl', 'arn', 'clog', 'cln', 'sess', 'cap', 'pt', 'dbg', 'cond', 'rsa'].filter(k => d[k] !== undefined).map(k => [k, d[k]]))), us = clone(d.snmp.users), rsa = d.mg.rsa, N = mkDev(n);
  for (const k of Object.keys(d)) delete d[k]; Object.assign(d, N, old); for (const p of d.ports) d.ifs[p].shut = false; d.snmp.users = us; d.mg.rsa = rsa; const q = L.boot; L.boot = true; loadCfg(L, n, text.replace(/^end$/m, '')); L.boot = q; d.saved = d.start === runCfg(L, n);
}
// retour arrière programmé : configure terminal revert timer N, puis configure confirm
function undo(L) { let ch = false; for (const [n, r] of Object.entries(L.st.rev)) if (L.t >= r.t) { delete L.st.rev[n]; const d = L.D[n]; replaceCfg(L, d, d.files[r.f] ? d.files[r.f].c : r.c); compute(L); emit(L, n, `%ARCHIVE_DIFF-5-ROLLBK_CNFMD_CHG_ROLLBACK_START: Start rolling to: ${r.f}`); ev(L, 'revert', { d: n }); ch = true; } return ch; }

// ================================================================ capture embarquée (EPC)
/* Une capture retient des enregistrements { p, i, dir, len, pps, n, t0, t1 } : n paquets d'un même flux entre deux instants.
   Le port d'entrée est lu avant les listes d'accès, le port de sortie après elles : un paquet jeté n'a qu'un seul passage. */
const capNew = () => ({ ifs: [], cp: null, f: null, size: 10, circ: false, lim: { pk: 0, dur: 0, len: 0, pps: 1000 }, on: false, t0: null, rec: [], full: false, lost: 0, file: null });
const capHit = (d, c, p) => { const f = c.f; if (!f) return false; if (f.k === 'any') return true; if (f.k === 'acl') return AC(d, f.n, p); return f.six === is6(p.s) && aceHit(Object.assign({ act: 'permit' }, f.e), p, false); };
const legs = (d, c, w) => { const o = w.evs.filter(e => e.d === d.name && c.ifs.some(x => x.i === e.i && (x.dir === 'both' || x.dir === (e.dir === 'rx' ? 'in' : 'out')))).map(e => ({ i: e.i, dir: e.dir === 'rx' ? 'in' : 'out' })); if (c.cp && w.local && w.ok && w.at === d.name && c.cp !== 'out') o.push({ i: 'cp', dir: 'in' }); if (c.cp && c.cp !== 'in' && w.l3[0] && w.l3[0].d === d.name && w.l3[0].in == null) o.push({ i: 'cp', dir: 'out' }); return o; };
const ttlAt = (d, w) => { const k = w.hops.findIndex(h => h.d === d.name); return k < 0 ? 64 : 64 - k; };
const capTotal = c => c.rec.reduce((a, r) => ({ n: a.n + Math.floor(r.n), b: a.b + Math.floor(r.n) * (r.len + 14) }), { n: 0, b: 0 });
const capStop = (L, d, k) => { const c = d.cap[k]; if (!c || !c.on) return false; c.on = false; c.t1 = L.t; emit(L, d.name, `%BUFCAP-6-DISABLE: Capture Point ${k} disabled.`); return true; };
function capAdd(L, d, k, c, w, x, t0, t1) {
  for (const g of legs(d, c, w)) {
    const p = { pr: w.p.pr, s: w.p.s, d: w.p.d, sp: w.p.sp, dp: w.p.dp, ic: w.p.ic }, len = c.lim.len ? Math.min(c.lim.len, x.len) : x.len, id = [g.i, g.dir, p.pr, p.s, p.d, p.sp, p.dp, p.ic, x.len, x.syn || ''].join('|'), z = !x.one && c.rec.find(r => r.id === id && !r.one && Math.abs(r.t1 - t0) < 0.01), out = g.dir === 'out';
    if (z) { z.n += x.n; z.t1 = t1; } else c.rec.push({ id, i: g.i, dir: g.dir, p, len, full: x.len, tos: x.tos || 0, syn: x.syn || null, ttl: ttlAt(d, w) - (out && w.l3[0] && w.l3[0].in != null ? 1 : 0), n: x.n, t0, t1, one: !!x.one });
  }
}
function capTrim(L, d, k, c) {
  let { n, b } = capTotal(c); const max = c.size * 1048576; if (c.lim.pk && n >= c.lim.pk) { let over = n - c.lim.pk; for (const r of c.rec.slice().reverse()) { const m = Math.min(over, Math.floor(r.n)); r.n -= m; over -= m; } capStop(L, d, k); }
  if (b <= max) return; if (!c.circ) { const q = max / b; for (const r of c.rec) { c.lost += Math.floor(r.n * (1 - q)); r.n *= q; r.t1 = r.t0 + (r.t1 - r.t0) * q; } c.full = true; capStop(L, d, k); return; }
  // anneau : on cherche l'instant après lequel tout tient dans le tampon ; ce qui le précède est écrasé
  const part = (r, T) => r.t0 >= T ? 1 : r.t1 <= T ? 0 : (r.t1 - T) / (r.t1 - r.t0); let lo = Math.min(...c.rec.map(r => r.t0)), hi = Math.max(...c.rec.map(r => r.t1));
  for (let k = 0; k < 40; k++) { const T = (lo + hi) / 2; if (c.rec.reduce((a, r) => a + r.n * part(r, T) * (r.len + 14), 0) > max) lo = T; else hi = T; }
  for (const r of c.rec) { const q = part(r, hi); c.lost += Math.floor(r.n * (1 - q)); r.n *= q; r.t0 = Math.max(r.t0, hi); } c.rec = c.rec.filter(r => r.n >= 1);
}
// bruit du plan de contrôle : Hello OSPF émis et reçus, interrogations SNMP de mon01
function ctl(L, d) {
  const o = [], fake = (i, dir, p, at) => ({ evs: [{ d: d.name, i, dir }], p, hops: [], l3: [{ d: d.name, in: dir === 'rx' ? i : null, out: null }], ok: true, local: dir === 'rx', at }); if (d.ospf) for (const n of Object.keys(d.ifs)) { const a = ospfArea(d, n); if (a == null || !L.c.up[d.name + '|' + n] || /^Lo/.test(n) || d.ospf.passive.includes(n)) continue; const g = ip2n('224.0.0.5'); o.push({ w: fake(n, 'tx', { pr: 'ospf', s: d.ifs[n].ip, d: g }, null), pps: 1 / hel(d.ifs[n]), len: 90, tos: 192 }); for (const x of L.c.adj[d.name].filter(z => z.i === n)) o.push({ w: fake(n, 'rx', { pr: 'ospf', s: x.ip, d: g }, d.name), pps: 1 / hel(L.D[x.o].ifs[x.oi]), len: 90, tos: 192 }); }
  return o;
}
/* Fait vivre captures et compteurs de rejet entre le dernier passage et maintenant, avec les trajets en vigueur */
function live(L) {
  const a = L.ct == null ? L.t : L.ct, dt = L.t - a; L.ct = L.t; if (!L.c || !L.c.tr || dt <= 0 || L.dry || L.boot) return;
  for (const d of devsOf(L)) if (d.arch && d.arch.per && Math.floor(L.t / 60 / d.arch.per) !== Math.floor(a / 60 / d.arch.per)) archSave(L, d);
  for (const d of devsOf(L)) {
    if (d.kind === 'rt') for (const t of L.c.tr) { const f = t.w.at === d.name && !t.w.ok && fate(d, t.w); if (f && f.st === 'DROP') { const k = d.name + '|' + f.n, z = L.st.drop[k] = L.st.drop[k] || [0, 0]; z[0] += t.pps * dt; z[1] += t.pps * dt * t.len; } }
    for (const [k, c] of Object.entries(d.cap)) if (c.on) { const end = c.lim.dur ? Math.min(L.t, c.t0 + c.lim.dur) : L.t; if (end > a) for (const t of L.c.tr.concat(ctl(L, d))) if (capHit(d, c, t.w.p)) capAdd(L, d, k, c, t.w, { n: t.pps * (end - a), pps: t.pps, len: t.len, tos: t.tos, syn: t.syn }, a, end); capTrim(L, d, k, c); if (c.on && c.lim.dur && L.t >= c.t0 + c.lim.dur) capStop(L, d, k); }
  }
}
// paquets d'un essai (ping, nc, curl, ssh) vus par les captures en cours
function capFlow(L, r, n, len) { if (L.dry || L.boot || !r) return; const w = r.a || (r.evs ? r : null); if (!w || !w.evs) return; const go = (x, k) => { for (const d of devsOf(L)) for (const [q, c] of Object.entries(d.cap)) if (c.on && capHit(d, c, x.p)) { capAdd(L, d, q, c, x, { n, len: len || 100, one: true, syn: x.p.pr === 'tcp' && !r.ok ? 'SYN' : null }, L.t + k * 0.001, L.t + k * 0.001 + n * 0.004); capTrim(L, d, q, c); } }; go(w, 0); if (w.ok && r.back && r.back.evs) go(r.back, 1); }
// les premiers paquets du tampon, dans l'ordre
function capPk(c, max = 40) { const o = []; for (const r of c.rec) { const n = Math.floor(r.n); for (let k = 0; k < Math.min(n, max); k++) o.push(Object.assign({ t: r.t0 + (k + 0.35 + (hash(r.id) % 50) / 100) * (r.t1 - r.t0) / Math.max(1, n), k }, r)); } return o.sort((a, b) => a.t - b.t).slice(0, max); }
// résumé d'une capture pour les objectifs : flux vus, avec leur sens et leur nombre
const capSum = (L, dn, k) => { const D = L.D[dn], c = D.cap[k]; return c ? { on: c.on, full: c.full, circ: c.circ, f: c.f, fl: c.rec.filter(r => r.n >= 1).map(r => ({ s: n2ip(r.p.s), d: n2ip(r.p.d), sp: r.p.sp, dp: r.p.dp, pr: r.p.pr, ic: r.p.ic, i: r.i, dir: r.dir, n: Math.floor(r.n), syn: r.syn })), tot: capTotal(c) } : null; };
const PNX = p => p.pr === 'icmp' ? (is6(p.s) ? 'ICMPv6' : 'ICMP') : p.pr === 'ospf' ? 'OSPFIGP' : p.pr.toUpperCase(), DS = t => { const v = t >> 2, n = { 0: 'BE', 46: 'EF', 48: 'CS6', 34: 'AF41', 26: 'AF31', 8: 'CS1', 24: 'CS3' }[v]; return `${lpad(v, 2)} ${pad(n || '', 4)}`; };
function capLine(d, x, k, t0) {
  const A = n2ip(x.p.s), B = n2ip(x.p.d), t = (x.t - t0).toFixed(6); if (d.kind === 'rt') return `${lpad(k, 4)} ${lpad(x.len + 14, 5)}${lpad(t, 12)}   ${pad(A, is6(x.p.s) ? 24 : 16)} ->  ${pad(B, is6(x.p.s) ? 24 : 16)} ${DS(x.tos)} ${PNX(x.p)}`;
  const l4 = x.p.pr === 'icmp' ? `Echo (ping) ${x.p.ic === 'echo-reply' ? 'reply  ' : 'request'}  id=0x0007, seq=${x.k}/${x.k * 256}, ttl=${x.ttl}` : x.p.pr === 'tcp' ? `${x.p.sp} -> ${x.p.dp} [${x.syn || 'PSH, ACK'}] Seq=${x.syn ? 0 : 1 + x.k * 512} Ack=1 Win=64240 Len=${x.syn ? 0 : Math.max(0, x.len - 40)}` : x.p.pr === 'udp' ? `${x.p.sp} -> ${x.p.dp} Len=${x.len - 28}` : 'Hello Packet';
  return `${lpad(k + 1, 5)} ${lpad(t, 10)} ${lpad(A, 12)} -> ${pad(B, 12)} ${PNX(x.p)} ${x.len + 14} ${l4}`;
}
function showCapBrief(d, k) {
  const c = d.cap[k]; if (!c) return `Capture ${k} does not exist`; const P = capPk(c, 24), t0 = P.length ? P[0].t : 0; if (d.kind !== 'rt') return P.length ? ['Starting the packet display ........ Press Ctrl + Shift + 6 to exit', '', ...P.map((x, i) => capLine(d, x, i, t0))].join('\n') : 'Buffer is empty';
  const bar = ' ' + '-'.repeat(76); return [bar, ' #   size   timestamp     source             destination      dscp    protocol', bar, ...P.map((x, i) => capLine(d, x, i, t0))].join('\n');
}
// octets réels de l'en-tête : Ethernet, IPv4 ou IPv6, puis début du niveau 4
function capHex(L, d, x) {
  const b = [], u8 = v => b.push(v & 255), u16 = v => { u8(v >> 8); u8(v); }, m = s => s.replace(/[.:]/g, '').match(/../g).forEach(h => b.push(parseInt(h, 16))), ad = a => { if (is6(a)) { const v = big6(a); for (let k = 15; k >= 0; k--) u8(Number(v >> BigInt(8 * k) & 255n)); } else [24, 16, 8, 0].forEach(s => u8(a >>> s)); }, six = is6(x.p.s), P = { icmp: six ? 58 : 1, tcp: 6, udp: 17, ospf: 89 }[x.p.pr];
  const me = x.i !== 'cp' && d.ifs[x.i] ? ifMac(d, x.i) : d.mac, k = x.i !== 'cp' && linkOf(L, d.name, x.i), far = k ? farOf(k, d.name, x.i) : null, o = far && L.D[far.d], him = !o ? '0000.0000.0000' : isDev(o) ? ifMac(o, far.i) : natMac(o.mac); m(x.dir === 'in' ? me : him); m(x.dir === 'in' ? him : me); u16(six ? 0x86dd : 0x800);
  if (six) { u8(0x60 | x.tos >> 4); u8((x.tos & 15) << 4); u16(0); u16(x.full - 40); u8(P); u8(x.ttl); ad(x.p.s); ad(x.p.d); } else { u8(0x45); u8(x.tos); u16(x.full); u16(hash(x.id) + x.k); u16(0x4000); u8(x.ttl); u8(P); const at = b.length; u16(0); ad(x.p.s); ad(x.p.d); let s = 0; for (let i = at - 10; i < at + 10; i += 2) s += b[i] << 8 | b[i + 1]; while (s >> 16) s = (s & 65535) + (s >> 16); b[at] = ~s >> 8 & 255; b[at + 1] = ~s & 255; }
  if (x.p.pr === 'tcp' || x.p.pr === 'udp') { u16(x.p.sp); u16(x.p.dp); if (x.p.pr === 'udp') { u16(x.full - (six ? 40 : 20)); u16(hash(x.id)); } else { u16(hash('q' + x.id)); u16(x.k * 512); u16(0); u16(1); u8(0x50); u8(x.syn === 'SYN' ? 2 : x.syn ? 18 : 24); u16(64240); u16(hash(x.id)); u16(0); } } else if (x.p.pr === 'icmp') { u8(six ? (x.p.ic === 'echo-reply' ? 129 : 128) : x.p.ic === 'echo-reply' ? 0 : 8); u8(0); u16(hash(x.id)); u16(7); u16(x.k); }
  while (b.length < 64) u8(0); const n = Math.min(b.length, x.len + 14, 80), o2 = []; for (let i = 0; i < n; i += 16) { const r = b.slice(i, Math.min(n, i + 16)), h = r.map(v => v.toString(16).toUpperCase().padStart(2, '0')); let g = ''; for (let k = 0; k < h.length; k += 2) g += h[k] + (h[k + 1] || '') + ' '; o2.push(`  ${i.toString(16).toUpperCase().padStart(4, '0')}:  ${pad(g, 42)}${r.map(v => v > 32 && v < 127 ? String.fromCharCode(v) : '.').join('')}`); } return o2;
}
function showCapDet(L, d, k) {
  const c = d.cap[k]; if (!c) return `Capture ${k} does not exist`; const P = capPk(c, 8), t0 = P.length ? P[0].t : 0; if (d.kind === 'rt') { const bar = ' ' + '-'.repeat(76); return [bar, ' #   size   timestamp     source             destination      dscp    protocol', bar, ...P.flatMap((x, i) => [capLine(d, x, i, t0), ...capHex(L, d, x), ''])].join('\n').trimEnd(); }
  return P.slice(0, 4).map((x, i) => { const six = is6(x.p.s), n = x.full + 14; return [`Frame ${i + 1}: ${n} bytes on wire (${n * 8} bits), ${x.len + 14} bytes captured (${(x.len + 14) * 8} bits) on interface /tmp/epc_ws/wif_to_ts_pipe, id 0`, '    Encapsulation type: Ethernet (1)', `    [Time since reference or first frame: ${(x.t - t0).toFixed(9)} seconds]`, `    [Protocols in frame: eth:ethertype:${six ? 'ipv6' : 'ip'}:${x.p.pr}]`, `Internet Protocol Version ${six ? 6 : 4}, Src: ${n2ip(x.p.s)}, Dst: ${n2ip(x.p.d)}`, `    ${six ? 'Traffic Class' : 'Differentiated Services Field'}: 0x${x.tos.toString(16).padStart(2, '0')} (DSCP: ${DS(x.tos).trim().replace(/^\d+ ?/, '') || x.tos >> 2})`, `    ${six ? 'Hop Limit' : 'Time to live'}: ${x.ttl}`, ...(x.p.sp ? [`${x.p.pr === 'tcp' ? 'Transmission Control Protocol' : 'User Datagram Protocol'}, Src Port: ${x.p.sp}, Dst Port: ${x.p.dp}`] : [])].join('\n'); }).join('\n\n');
}
const fTxt = (d, c) => { const f = c.f; if (!f) return ['    Capture all packets']; if (f.k === 'any') return ['    Capture all packets']; if (f.k === 'acl') return [`    Access-list: ${f.n}`]; const e = f.e; return [`   IPv${f.six ? 6 : 4} `, `    Source IP:  ${adTxt(e.s)}`, `    Destination IP:  ${adTxt(e.d)}`, `   Protocol: ${/^ip/.test(e.pr) ? 'any' : e.pr}`, ...(e.dp != null ? [`    Destination port:${poTxt(e.dp)}`] : [])]; };
const showCap = (d, only) => Object.entries(d.cap).filter(([n]) => !only || n === only).map(([n, c]) => { const nol = v => v ? v : '0 (no limit)'; return ['', `Status Information for Capture ${n}`, '  Target Type: ', ...c.ifs.map(x => `   Interface: ${longIf(x.i)}, Direction: ${x.dir}`), ...(c.cp ? [`   Interface: Control Plane, Direction : ${c.cp}`] : []), `   Status : ${c.on ? 'Active' : 'Inactive'}`, '  Filter Details: ', ...fTxt(d, c), '  Buffer Details: ', `   Buffer Type: ${c.circ ? 'CIRCULAR' : 'LINEAR (default)'}`, `   Buffer Size (in MB): ${c.size}`, '  Limit Details: ', `   Number of Packets to capture: ${nol(c.lim.pk)}`, `   Packet Capture duration: ${nol(c.lim.dur)}`, `   Packet Size to capture: ${nol(c.lim.len)}`, `   Maximum number of packets to capture per second: ${c.lim.pps}`, '   Packet sampling rate: 0 (no sampling)'].join('\n'); }).join('\n');

// ================================================================ packet-trace et compteurs de rejet
const showPtCond = d => { const P = d.pt; return ['', `Conditional Debug Global State: ${P.on ? 'Start' : 'Stop'}`, '', '', 'Conditions                                                                 Direction', '----------------------------------------------------------------------|---------', ...P.cond.map(c => `${pad(`${pad(c.i ? longIf(c.i) : 'All Interfaces', 32)}${c.acl != null ? ` & IPV${c.six ? 6 : 4} ACL [${c.acl}]` : c.ip != null ? ` & IPV${is6(c.ip) ? 6 : 4} [${n2ip(c.ip)}/${plen(c.ip, c.m)}]` : ''}`, 74)} ${c.dir}`), '', 'Feature      Type           Submode                                                      Level', '------------|-------------|------------------------------------------------------------|----------'].join('\n'); };
const FIA = (r, six) => {
  const V = six ? 'IPV6' : 'IPV4', inA = r.st === 'DROP' && r.dir === 'in', o = ['DEBUG_COND_INPUT_PKT', V + '_INPUT_DST_LOOKUP_ISSUE', V + '_INPUT_ARL_SANITY', V + '_INPUT_SRC_LOOKUP_ISSUE', V + '_INPUT_DST_LOOKUP_CONSUME', V + '_INPUT_SRC_LOOKUP_CONSUME', V + '_INPUT_FOR_US_MARTIAN', ...(r.agi ? [V + '_INPUT_ACL'] : [])]; if (inA) return o;
  if (r.pbc) o.push(V + '_INPUT_PBR'); if (r.fnf) o.push(V + '_INPUT_FNF_FIRST'); o.push(V + '_INPUT_LOOKUP_PROCESS', V + '_INPUT_IPOPTIONS_PROCESS'); if (r.st !== 'FWD' && r.dir !== 'out') return o; o.push(V + '_INPUT_GOTO_OUTPUT_FEATURE'); if (r.ago) o.push(V + '_OUTPUT_ACL'); if (r.st === 'DROP') return o; if (!six && r.mss) o.push('IPV4_TCP_ADJUST_MSS'); o.push(V + '_OUTPUT_L2_REWRITE', V + '_OUTPUT_FRAG', V + '_OUTPUT_DROP_POLICY', 'MARMOT_SPA_D_TRANSMIT_PKT'); return o;
};
function showPtPkt(L, d, k) {
  ptRun(L, d); const r = d.pt.pk[k]; if (!r) return `% Error: Packet ${k} not found`; const p = r.p, six = is6(p.s), N = { icmp: six ? 58 : 1, tcp: 6, udp: 17 }[p.pr], I = d.ifs[r.i] || {}, O = d.ifs[r.o] || {}, at = hash('p' + k + d.name) * 97, V = six ? 'IPV6' : 'IPV4', clk = new Date(devMs(L, d)).toISOString().replace(/^(\d+)-(\d+)-(\d+)T([\d:]+)\..*/, `$2/$3/$1 $4.${String(at).slice(-6)} UTC`);
  const o = [`Packet: ${k}           CBUG ID: ${1200 + k}`, 'Summary', `  Input     : ${longIf(r.i)}`, `  Output    : ${/^int/.test(r.o) ? r.o : longIf(r.o)}`, `  State     : ${r.st}${r.c ? ` ${pad(r.c, 4)}(${r.n})` : ''}`, '  Timestamp', `    Start   : ${at} ns (${clk})`, `    Stop    : ${at + 41000 + hash('z' + k) % 9000} ns (${clk})`, 'Path Trace', `  Feature: ${V}(Input)`, `    Input       : ${longIf(r.i)}`, '    Output      : <unknown>', `    Source      : ${n2ip(p.s)}`, `    Destination : ${n2ip(p.d)}`, `    Protocol    : ${N} (${PNX(p)})`, ...(p.dp && p.pr !== 'icmp' ? [`      SrcPort   : ${p.sp}`, `      DstPort   : ${p.dp}`] : [])];
  if (d.pt.fia) { let seen = false; FIA(Object.assign({ agi: six ? I.ag6In : I.agIn, ago: six ? O.ag6Out : O.agOut, pbc: six ? I.pbr6 : I.pbr, fnf: Object.keys(six ? I.fnf6 || {} : I.fnf || {}).includes('input'), mss: O.mss }, r), six).forEach((e, q) => { if (/LOOKUP_PROCESS/.test(e)) seen = true; o.push('  Feature: FIA_TRACE', `    Input       : ${longIf(r.i)}`, `    Output      : ${seen || /PBR/.test(e) && r.pbr ? (/^int/.test(r.o) ? r.o : longIf(r.o)) : '<unknown>'}`, `    Entry       : 0x${(0x8a000000 + hash(e) % 0xffffff).toString(16)} - ${e}`, `    Lapsed time : ${(/ACL|PBR/.test(e) ? 9000 : 300) + hash(e + k) % 2400} ns`); }); }
  return o.join('\n');
}
const showPtStat = (L, d) => { ptRun(L, d); const P = d.pt, F = P.pk.slice(0, 24), h = P.hit || 0, c = s => F.length ? Math.round(h * F.filter(p => p.st === s).length / F.length) : 0, dr = [...new Set(F.filter(p => p.st === 'DROP').map(p => p.c + '|' + p.n))]; return ['Packets Summary', `  Matched  ${h}`, `  Traced   ${h}`, 'Packets Received', `  Ingress  ${h}`, '  Inject   0', 'Packets Processed', `  Forward  ${c('FWD')}`, `  Punt     ${c('PUNT')}`, `  Drop     ${c('DROP')}`, ...(dr.length ? ['    Count       Code  Cause', ...dr.map(x => { const [a, b] = x.split('|'); return `    ${pad(Math.round(h * F.filter(p => p.n === b).length / F.length), 12)}${pad(a, 6)}${b}`; })] : []), '  Consume  0'].join('\n'); };
const showDrops = (L, d) => { live(L); const l = Object.entries(L.st.drop).filter(([k, z]) => k.startsWith(d.name + '|') && z[0] >= 1).map(([k, z]) => [k.split('|')[1], Math.floor(z[0]), Math.floor(z[1])]), bar = '-'.repeat(73); return [bar, 'Global Drop Stats                         Packets                  Octets  ', bar, ...(l.length ? l.sort((a, b) => a[0] < b[0] ? -1 : 1).map(x => `${pad(x[0], 32)}${lpad(x[1], 17)}${lpad(x[2], 24)}  `) : ['The Global drop stats were all zero'])].join('\n'); };

// ================================================================ configuration en texte (show running-config)
function runIf(L, d, n) {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc); if (d.kind === 'sw' && isPhy(n)) { if (!i.l2) o.push(' no switchport'); else { if (i.vlan !== 1) o.push(' switchport access vlan ' + i.vlan); if (i.mode === 'trunk') { if (i.allow) o.push(' switchport trunk allowed vlan ' + (vtxt(i.allow) || 'none')); o.push(' switchport mode trunk'); } else if (i.ms) o.push(' switchport mode access'); } }
  if (i.ip != null) o.push(` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}`); else if (!i.l2) o.push(' no ip address'); if (i.agIn) o.push(` ip access-group ${i.agIn} in`); if (i.agOut) o.push(` ip access-group ${i.agOut} out`); if (!i.unr) o.push(' no ip unreachables'); if (i.mtu !== 1500) o.push(' ip mtu ' + i.mtu); if (i.mss) o.push(' ip tcp adjust-mss ' + i.mss);
  for (const [dir, m] of Object.entries(i.fnf)) o.push(` ip flow monitor ${m.mon}${m.smp ? ' sampler ' + m.smp : ''} ${dir}`); if (i.p2p) o.push(' ip ospf network point-to-point'); if (i.hello) o.push(' ip ospf hello-interval ' + i.hello); if (i.dead) o.push(' ip ospf dead-interval ' + i.dead); if (i.cost) o.push(' ip ospf cost ' + i.cost); if (i.oa != null) o.push(` ip ospf ${d.ospf ? d.ospf.pid : 1} area ${i.oa}`); if (i.en6) o.push(' ipv6 enable'); if (i.ip6 != null) o.push(` ipv6 address ${i.ip6}/${i.l6}`); if (i.ag6In) o.push(` ipv6 traffic-filter ${i.ag6In} in`); if (i.ag6Out) o.push(` ipv6 traffic-filter ${i.ag6Out} out`); if (!i.unr6) o.push(' no ipv6 unreachables'); if (i.mtu6) o.push(' ipv6 mtu ' + i.mtu6); if (i.pbr) o.push(' ip policy route-map ' + i.pbr); if (i.pbr6) o.push(' ipv6 policy route-map ' + i.pbr6);
  for (const [dir, m] of Object.entries(i.fnf6)) o.push(` ipv6 flow monitor ${m.mon}${m.smp ? ' sampler ' + m.smp : ''} ${dir}`); if (i.shut) o.push(' shutdown'); return o.join('\n');
}
const lvN = n => n == null ? null : LVL[n];
function runCfg(L, dn) {
  const d = L.D[dn], o = [], b = (...x) => { if (x.length) o.push(...x, '!'); }, tsT = (k, f) => !f.on ? `no service timestamps ${k}` : `service timestamps ${k} datetime${f.msec ? ' msec' : ''}${f.local ? ' localtime' : ''}${f.tz ? ' show-timezone' : ''}`, g = d.lg, s = d.snmp, F = d.fnf;
  b('version 17.9'); b(tsT('debug', d.ts.debug), tsT('log', d.ts.log), ...(g.seq ? ['service sequence-numbers'] : [])); b('hostname ' + d.host); b(...mgTop(d)); if (d.r6) b('ipv6 unicast-routing'); const lb = []; if (!g.on) lb.push('no logging on'); if (g.buf == null) lb.push('no logging buffered'); else if (g.size !== 102400 || g.buf !== 7) lb.push(`logging buffered ${g.size}${g.buf !== 7 ? ' ' + lvN(g.buf) : ''}`); if (g.con == null) lb.push('no logging console'); else if (g.con !== 7) lb.push('logging console ' + lvN(g.con)); if (g.mon == null) lb.push('no logging monitor'); else if (g.mon !== 7) lb.push('logging monitor ' + lvN(g.mon)); b(...lb);
  if (d.clk.tz !== 'UTC') b(`clock timezone ${d.clk.tz} ${d.clk.h} ${d.clk.m}`, ...(d.clk.sum ? [`clock summer-time ${d.clk.sum} recurring last Sun Mar 2:00 last Sun Oct 3:00`] : []));
  for (const [n, r] of Object.entries(F.rec)) b('flow record ' + n, ...(r.desc ? [' description ' + r.desc] : []), ...r.match.map(f => ' match ' + f), ...r.collect.map(f => ' collect ' + f)); for (const [n, x] of Object.entries(F.exp)) b('flow exporter ' + n, ...(x.desc ? [' description ' + x.desc] : []), ...(x.dst != null ? [' destination ' + n2ip(x.dst)] : []), ...(x.src ? [' source ' + longIf(x.src)] : []), ...(x.port !== 9995 ? [` transport udp ${x.port}`] : []), ...(x.proto !== 'netflow-v9' ? [' export-protocol ' + x.proto] : []), ...(x.tmpl !== 600 ? [' template data timeout ' + x.tmpl] : []), ...(x.dscp ? [' dscp ' + x.dscp] : []));
  for (const [n, m] of Object.entries(F.mon)) b('flow monitor ' + n, ...(m.desc ? [' description ' + m.desc] : []), ...m.exp.map(x => ' exporter ' + x), ...(m.ina !== 15 ? [' cache timeout inactive ' + m.ina] : []), ...(m.act !== 1800 ? [' cache timeout active ' + m.act] : []), ...(m.ent !== 200000 ? [' cache entries ' + m.ent] : []), ...(m.rec ? [' record ' + m.rec] : [])); for (const [n, m] of Object.entries(F.smp)) b('sampler ' + n, ` mode ${m.mode} 1 out-of ${m.n}`);
  for (const [k, t] of Object.entries(d.trk)) b(`track ${k} ${t.k === 'if' ? `interface ${longIf(t.ifn)} ${WHAT[t.what]}` : t.k === 'route' ? `ip${is6(t.p) ? 'v6' : ''} route ${is6(t.p) ? pTxt(t.p, t.m) : n2ip(t.p) + ' ' + n2ip(t.m)} reachability` : t.k === 'sla' ? `ip sla ${t.n} ${t.what}` : 'list ' + trkOpt[t.op]}`, ...(t.obj || []).map(x => ` object ${x.n}${x.not ? ' not' : ''}${x.w ? ' weight ' + x.w : ''}`), ...(t.up != null ? [` threshold ${t.op === 'pct' ? 'percentage' : 'weight'} up ${t.up}${t.dn != null ? ' down ' + t.dn : ''}`] : []), ...(t.dd || t.du ? [` delay${t.dd ? ' down ' + t.dd : ''}${t.du ? ' up ' + t.du : ''}`] : []));
  for (const [v, x] of Object.entries(d.vlans)) if (+v !== 1) b('vlan ' + v, ...(x.name ? [' name ' + x.name] : []), ...(x.rspan ? [' remote-span'] : [])); for (const i of Object.keys(d.ifs).filter(n => !/^Nu/.test(n)).sort(ifSort)) b(runIf(L, d, i));
  if (d.ospf) b('router ospf ' + d.ospf.pid, ...(d.ospf.rid != null ? [' router-id ' + n2ip(d.ospf.rid)] : []), ...d.ospf.passive.map(n => ' passive-interface ' + longIf(n)), ...d.ospf.nets.map(x => ` network ${n2ip(x.p)} ${n2ip(x.w)} area ${x.a}`)); b(...d.routes.map(r => `${is6(r.p) ? `ipv6 route ${pTxt(r.p, r.m)}` : `ip route ${n2ip(r.p)} ${n2ip(r.m)}`}${r.ifn ? ' ' + longIf(r.ifn) : ''}${r.nh != null ? ' ' + n2ip(r.nh) : ''}${r.ad !== 1 ? ' ' + r.ad : ''}${r.track != null ? ' track ' + r.track : ''}${r.name ? ' name ' + r.name : ''}`));
  for (const [k, a] of Object.entries(d.acl)) b(`ip access-list ${a.std ? 'standard' : 'extended'} ${k}`, ...a.ent.map(e => ` ${e.seq} ${aceTxt(e, a.std)}`)); for (const [k, a] of Object.entries(d.acl6)) b('ipv6 access-list ' + k, ...a.ent.map(e => ` sequence ${e.seq} ${ace6(e)}`));
  for (const [k, l] of Object.entries(d.rmap)) for (const e of l) b(`route-map ${k} ${e.act} ${e.seq}`, ...rmTxt(e));
  for (const [k, x] of Object.entries(d.sla)) { const w = x.src ? ' source-interface ' + longIf(x.src) : x.sip != null ? ' source-ip ' + n2ip(x.sip) : ''; b(`ip sla ${k}`, ...(x.type ? [` ${x.type === 'http' ? `http get http://${n2ip(x.dst)}` : `${x.type} ${n2ip(x.dst)}${x.port ? ' ' + x.port : ''}`}${w}${x.codec ? ' codec ' + x.codec : ''}${x.ctl === false ? ' control disable' : ''}`] : []), ...(x.tos ? ['  tos ' + x.tos] : []), ...(x.tag ? ['  tag ' + x.tag] : []), ...(x.thr !== 5000 ? ['  threshold ' + x.thr] : []), ...(x.tmo !== 5000 ? ['  timeout ' + x.tmo] : []), ...(x.freq !== 60 ? ['  frequency ' + x.freq] : []), ...(x.run ? [`ip sla schedule ${k} life forever start-time now`] : []), ...(d.react[k] ? [`ip sla reaction-configuration ${k} react ${d.react[k].what} threshold-type ${d.react[k].th} action-type trapOnly`] : [])); } b(...(d.slaLog ? ['ip sla logging traps'] : []), ...(d.resp ? ['ip sla responder'] : []), ...d.perm.map(x => `ip sla responder ${x.pr === 'udp' ? 'udp-echo' : 'tcp-connect'} ipaddress ${n2ip(x.ip)} port ${x.port}`));
  b(...(g.fac !== 'local7' ? ['logging facility ' + g.fac] : []), ...(g.trap == null ? ['no logging trap'] : g.trap !== 6 ? ['logging trap ' + lvN(g.trap)] : []), ...(g.orig ? ['logging origin-id ' + g.orig] : []), ...(g.src ? ['logging source-interface ' + longIf(g.src)] : []), ...g.hosts.map(h => `logging host ${is6(h.ip) ? 'ipv6 ' : ''}${n2ip(h.ip)}${h.tr || h.port ? ` transport ${h.tr || 'udp'} port ${h.port || 514}` : ''}`));
  b(...Object.entries(s.groups).map(([n, x]) => `snmp-server group ${n} v3 ${x.lvl}${x.read ? ' read ' + x.read : ''}${x.write ? ' write ' + x.write : ''}${x.acl || x.acl6 ? ' access' : ''}${x.acl6 ? ' ipv6 ' + x.acl6 : ''}${x.acl ? ' ' + x.acl : ''}`), ...Object.entries(s.views).filter(([n]) => n !== 'v1default').flatMap(([n, v]) => v.map(e => `snmp-server view ${n} ${e.o} ${e.inc ? 'included' : 'excluded'}`)), ...Object.entries(s.comm).map(([n, x]) => `snmp-server community ${n}${x.view ? ' view ' + x.view : ''} ${x.rw ? 'RW' : 'RO'}${x.acl6 ? ' ipv6 ' + x.acl6 : ''}${x.acl ? ' ' + x.acl : ''}`), ...(s.src ? ['snmp-server trap-source ' + longIf(s.src)] : []), ...(s.persist ? ['snmp-server ifindex persist'] : []), ...(s.loc ? ['snmp-server location ' + s.loc] : []), ...(s.con ? ['snmp-server contact ' + s.con] : []), ...s.traps.map(t => 'snmp-server enable traps ' + t), ...s.hosts.map(h => `snmp-server host ${n2ip(h.ip)} ${h.inf ? 'informs ' : ''}version ${h.ver}${h.ver === '3' ? ' ' + h.lvl : ''} ${h.name}`));
  for (const [n, x] of Object.entries(d.span)) { if (/^erspan/.test(x.type)) { const so = x.type === 'erspan-source', S = x.src.map(y => ` source ${y.k === 'if' ? 'interface ' + y.v : 'vlan ' + y.v}${y.dir !== 'both' ? ' ' + y.dir : ''}`), E = [...(x.er.id != null ? ['  erspan-id ' + x.er.id] : []), ...(x.er.ip != null ? ['  ip address ' + n2ip(x.er.ip)] : []), ...(x.er.org != null ? ['  origin ip address ' + n2ip(x.er.org)] : []), ...(x.er.mtu ? ['  mtu ' + x.er.mtu] : [])]; b(`monitor session ${n} type ${x.type}`, ...(x.shut ? [] : [' no shutdown']), ...(so ? [...S, ...(x.filter.length ? [' filter vlan ' + vtxt(x.filter)] : []), ...(E.length ? [' destination', ...E] : [])] : [...(x.dst.ifs || []).map(y => ' destination interface ' + y.i), ...(E.length ? [' source', ...E] : [])])); continue; } b(...x.src.map(y => `monitor session ${n} source ${y.k === 'if' ? 'interface ' + y.v : y.k === 'vlan' ? 'vlan ' + y.v : 'remote vlan ' + y.v}${y.k !== 'remote' && y.dir !== 'both' ? ' ' + y.dir : ''}`), ...(x.filter.length ? [`monitor session ${n} filter vlan ${vtxt(x.filter)}`] : []), ...(x.dst.rem != null ? [`monitor session ${n} destination remote vlan ${x.dst.rem}`] : []), ...(x.dst.ifs || []).map(y => `monitor session ${n} destination interface ${y.i}${y.enc ? ' encapsulation replicate' : ''}${y.ing ? ' ingress untagged vlan ' + y.ing : ''}`)); }
  b(...mgBot(d)); b(...d.ntp.map(x => 'ntp server ' + n2ip(x))); o.push('end'); return o.join('\n');
}

// ================================================================ lecture seule pour les objectifs, exports
const dryly = (L, f) => { const q = L.dry; L.dry = true; try { return f(); } finally { L.dry = q; } };
const api = {
  D: (L, n) => L.D[n], ifc: (L, d, i) => L.D[d].ifs[i], n2ip, ip2n, adr,
  flow: (L, from, ip, o = {}) => dryly(L, () => flow(L, from, adr(ip), Object.assign({}, o, o.src ? { src: adr(o.src) } : {}))),
  // « et si… » : applique une panne à une copie, recalcule sans délai, puis évalue
  what: (L, cut, f) => { const M = Object.assign({}, L, { D: clone(L.D), st: clone(L.st), links: clone(L.links), R: {}, ev: [], quiet: true, dry: true, instant: true }); cut(M); compute(M); M.dry = true; return f(M); }, login: (L, from, ip, svc, u, pw) => dryly(L, () => access(L, from, adr(ip), svc, u, pw)), cap: capSum, fate: (L, d, f) => L.c.tr.filter(f).map(t => fate(L.D[d], t.w)), acl: (d, n, p) => aclEval(d, n, Object.assign({}, p, { s: adr(p.s), d: adr(p.d) })), saved: (L, ...n) => n.every(x => L.D[x].saved), quiet: d => !Object.keys(d.dbg).length && !d.cond.length && !d.pt.on && !d.pt.cond.length && !Object.values(d.cap).some(c => c.on),
  link: (L, a, b) => L.links.find(k => [k.a.d, k.b.d].sort().join() === [a, b].sort().join()), adj: (L, d, o) => L.c.adj[d].some(x => x.o === o && x.st === 'FULL'),
  got: (L, f) => ((L.D.mon01 || {}).inbox || []).filter(f), traps: (L, f) => ((L.D.mon01 || {}).traps || []).filter(f), caps: (L, h, i) => dryly(L, () => captures(L)).filter(c => c.host === h && (!i || c.i === i)),
  bulk: (L, from, ip, port) => dryly(L, () => tcpBulk(L, from, adr(ip), port)).ok,
  via: (L, d, ip) => { const r = lookup(L, L.D[d], adr(ip)); return r ? (r.nh != null ? n2ip(r.nh) : r.ifn) : null; }, snmp: (L, q) => dryly(L, () => snmpQ(L, Object.assign({ from: 'mon01', oid: 'sysName.0' }, q, { ip: adr(q.ip) }))),
  coll: L => collector(L, 'mon01'), cache: (L, d, m) => cacheOf(L, L.D[d], m), exp: (L, d, x) => expPath(L, L.D[d], L.D[d].fnf.exp[x]), sla: (L, d, n) => L.st.sla[d + '|' + n] || null, trk: (L, d, n) => (L.D[d].trk[n] ? L.st.trk[d + '|' + n].u : null), ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
};
Object.assign(X, { HW, HOSTS, createLab, snapshot, restore, tick, compute, spend, api, emit, trap, ev, flow, tcpBulk, walk, tells, lookup, sends, linkOf, farOf, isPhy, isSpanDst, carries, aclEval, trackUp, mkIf, chatter, dbgFlow, dbgPkt, ptRun, ospfArea, rid, monUse, recOf, PRE, FF, FC, cacheOf, collector, captures, spanReady, rsReach, snmpQ, snmpOn, oidOf, TREE, cpuOf, LVL, FAC, PORTN, portNum, is6, ip6, adr, pfx6, plen, pTxt, ifA, policy, fate, portOpen, access, capNew, capFlow, capTotal, capPk, capStop, capSum, archSave, diffCfg, replaceCfg, WHAT, trkOpt, recFam, CTL, dec9, live, legs,
  hostTime, nowMs, fmtClock, devMs, zone, ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, cidr, normIf, longIf, ifSort, ifMac, natMac, hms, pad, lpad, two, clone, hash, isDev, runCfg, runIf, dryly,
  show: { log: showLog, dbg: showDbg, cond: showCond, ptCond: showPtCond, ptSum: showPtSum, ptPkt: showPtPkt, ptStat: showPtStat, drops: showDrops, cap: showCap, capBrief: showCapBrief, capDet: showCapDet, arch: showArch, clog: showClog, clogStat: showClogStat, int6: showInt6, route6: showRoute6, acl6: showAcl6, ssh: showSsh, nc: showNc, yang: showYang, http: showHttp, rmap: showRmap, lines: showLines, cpu: showCpu, snmp: showSnmp, snmpUser: showSnmpUser, snmpGroup: showSnmpGroup, snmpHost: showSnmpHost, snmpView: showSnmpView, rec: showRec, exp: showExp, expStat: showExpStat, mon: showMon, cache: showCache, flowIf: showFlowIf, span: showSpan, rspanVl: showRspanVl, vlan: showVlan, trunk: showTrunk, slaCfg: showSlaCfg, slaStat: showSlaStat, slaSum: showSlaSum, slaResp: showSlaResp, track: showTrack, ipBrief: showIpBrief, int: showInt, route: showRoute, nbr: showNbr, ospfIfB: showOspfIfB, ospfIf: showOspfIf, acl: showAcl, version: showVersion } });
})(typeof window !== 'undefined' ? window : globalThis);
