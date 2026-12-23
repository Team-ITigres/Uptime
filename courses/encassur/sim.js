/* Uptime — cours ENCASSUR (ENCOR 4.1 à 4.4) : assurance réseau sur IOS XE 17.12, modèle sans DOM.
   L'état persistant (configuration, journaux, horloge, boîtes de réception du serveur de supervision) vit dans L.D,
   L.links et L.st ; compute(L) en dérive L.c : ports, diffusion de niveau 2 par VLAN, adjacences OSPF, routes, IP SLA,
   objets suivis et trajet réel de chaque trafic de fond. NetFlow compte les paquets routés par une interface, SPAN copie
   les trames vues par un port : les deux lisent les mêmes trajets, rien n'est écrit à l'avance.
   Les sorties « show » en fin de fichier ne lisent que cet état ; la grammaire des commandes est dans engine.js. */
(function (G) {
'use strict';
const X = G.ASR = {};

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
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, mask: null, agIn: null, agOut: null, l2: false, mode: 'access', vlan: 1, allow: null, mtu: 1500, mss: null, unr: true, fnf: {}, hello: null, dead: null, cost: null, oa: null, p2p: false }, o);
const LOG0 = () => ({ on: true, con: 7, mon: 7, buf: 7, size: 102400, trap: 6, hosts: [], src: null, orig: null, seq: false, fac: 'local7' });
const SNMP0 = () => ({ comm: {}, views: { v1default: [{ o: 'iso', inc: true }] }, groups: {}, users: {}, hosts: [], traps: [], loc: '', con: '', src: null, persist: false });
function mkDev(name) {
  const hw = HW[name], d = { kind: hw.kind, op: !!hw.op, name, host: hw.kind === 'sw' ? 'Switch' : 'Router', model: hw.model, mac: hw.mac, sn: hw.sn, ports: hw.ports, ifs: {}, vlans: { 1: { name: 'default' } },
    acl: {}, routes: [], trk: {}, sla: {}, react: {}, resp: false, slaLog: false, ospf: null, lg: LOG0(), snmp: SNMP0(), fnf: { rec: {}, exp: {}, mon: {}, smp: {} }, span: {}, ntp: [],
    clk: { off: 0, tz: 'UTC', h: 0, m: 0, sum: null }, ts: { log: { on: true, msec: true, local: false, tz: false }, debug: { on: true, msec: true, local: false, tz: false } },
    dbg: {}, cond: [], pt: { cond: [], on: false, n: 0, fia: false, pk: [] }, log: [], nlog: 0, saved: true };
  hw.ports.forEach(p => { d.ifs[p] = mkIf({ shut: hw.kind === 'rt', l2: hw.kind === 'sw' }); });
  if (hw.kind === 'sw') d.ifs.Vl1 = mkIf({ shut: true });
  return d;
}
const isDev = d => !!d && d.kind !== 'host';
const devsOf = L => Object.values(L.D).filter(isDev);

// ================================================================ horloge et horodatage
const T0 = Date.UTC(2027, 1, 1, 7, 40, 0); // lundi 1er février 2027, 8 h 40 à Paris
const nowMs = L => T0 + Math.floor((L.t || 0) * 1000);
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
const hostTime = L => { const t = new Date(nowMs(L) + 3600000); return `${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}`; };
const LVL = ['emergencies', 'alerts', 'critical', 'errors', 'warnings', 'notifications', 'informational', 'debugging'];
const FAC = { kern: 0, daemon: 3, syslog: 5, local0: 16, local1: 17, local2: 18, local3: 19, local4: 20, local5: 21, local6: 22, local7: 23 };

/* Un message : gravité lue dans %FACILITE-n-MNEMONIQUE (7 pour un debug). Chaque destination a son propre seuil :
   tampon, terminal (si « terminal monitor » est actif) et serveurs syslog, joints pour de vrai par le réseau. */
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!isDev(d) || d.op || L.boot || L.dry) return; const m = line.match(/^%[A-Z0-9_]+-(\d)-/), sev = dbg ? 7 : m ? +m[1] : 6, g = d.lg, s = stamp(L, d, dbg ? 'debug' : 'log') + line; if (!g.on) return;
  if (g.buf != null && sev <= g.buf) { d.log.push(s); if (d.log.length > 100) d.log.shift(); }
  const r = L.R[dn]; if (!L.quiet && r && r.mon && g.mon != null && sev <= g.mon) r.out.push(s);
  if (g.trap != null && sev <= g.trap) for (const h of g.hosts) {
    const src = g.src && d.ifs[g.src] ? d.ifs[g.src].ip : null, f = L.c && L.c.rt ? walk(L, dn, { pr: h.tr || 'udp', dp: h.port || 514, d: h.ip, s: src }) : { ok: false }, T = L.D[f.at];
    if (f.ok && T && T.inbox) { h.n = (h.n || 0) + 1; T.inbox.push({ t: hostTime(L), src: n2ip(f.p.s), org: g.orig === 'hostname' ? d.host : g.orig === 'ip' ? n2ip(f.p.s) : g.orig || '', pri: FAC[g.fac] * 8 + sev, sev, d: dn, m: s }); if (T.inbox.length > 80) T.inbox.shift(); }
  }
}
// notification SNMP (trap ou inform) vers chaque gestionnaire déclaré
function trap(L, dn, kind, txt) {
  const d = L.D[dn]; if (!isDev(d) || L.boot || L.dry || !d.snmp.traps.some(t => kind.startsWith(t))) return;
  for (const h of d.snmp.hosts) {
    const src = d.snmp.src && d.ifs[d.snmp.src] ? d.ifs[d.snmp.src].ip : null, f = walk(L, dn, { pr: 'udp', dp: h.port || 162, d: h.ip, s: src }), T = L.D[f.at];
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
  const net = spec.net || {}, L = { D: {}, R: {}, ev: [], t: 0, st: { up: {}, trk: {}, sla: {}, adj: {}, fnf: {} }, links: [], traffic: clone(net.traffic || []), quiet: true, boot: true, c: null, spec: { id: spec.id, view: spec.view } };
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = h.ip ? cidr(h.ip) : { ip: null, m: 0 }; L.D[n] = Object.assign({ kind: 'host', name: n, mac: HOSTS[n].mac, role: HOSTS[n].role, svc: [] }, clone(h), { ip: a.ip, mask: a.m, gw: h.gw ? ip2n(h.gw) : null }, n === 'mon01' ? { inbox: [], traps: [] } : {}); }
  const end = s => { const [d, i] = s.split(':'); return { d, i: i || 'eth0' }; };
  L.links = (net.links || []).map(([a, b, o]) => Object.assign({ a: end(a), b: end(b), delay: 0.3, loss: 0, dead: false, cut: false }, o));
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  compute(L); for (const [n, r] of Object.entries(net.run || {})) { const S = X.iosSession(L, n); S.mode = 'priv'; r.split('\n').forEach(l => X.iosExec(S, l.trim())); }
  L.t = net.age || 2400; compute(L);
  for (const d of devsOf(L)) { d.saved = true; d.start = runCfg(L, d.name); for (const n of Object.keys(d.ifs)) for (const k of Object.keys(d.ifs[n].fnf)) L.st.fnf[d.name + '|' + n + '|' + k] = 0; }
  for (const r of Object.values(L.R)) { r.out.length = 0; r.mon = false; }
  L.boot = false; for (const [n, l] of net.intro || []) emit(L, n, l); for (const d of devsOf(L)) if (Object.keys(d.dbg).length) chatter(L, d);
  L.quiet = false; L.ev = []; return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, links: L.links, ev: L.ev, t: L.t, st: L.st }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L; L.D = s.D; L.links = s.links || L.links; L.ev = s.ev || []; L.t = s.t || 0; L.st = s.st;
  L.dry = true; compute(L); L.dry = false; for (const r of Object.values(L.R)) r.out.length = 0; return L;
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
const owns = (L, a, ip) => { const o = L.D[a.d]; return !isDev(o) ? a.i === 'eth0' && o.ip === ip && !o.off : o.ifs[a.i].ip === ip; };

// ================================================================ listes d'accès
const PORTN = { www: 80, domain: 53, ntp: 123, smtp: 25, telnet: 23, syslog: 514, snmp: 161, snmptrap: 162 };
const portNum = p => PORTN[p] != null ? PORTN[p] : +p;
const wcOk = (ip, a) => a === 'any' || ((ip ^ a[0]) & ~a[1]) === 0;
function aceHit(e, p, std) {
  if (e.rem != null) return false; if (std) return wcOk(p.s, e.s); if (e.pr !== 'ip' && e.pr !== p.pr) return false; if (e.ic && e.ic !== p.ic) return false;
  return wcOk(p.s, e.s) && wcOk(p.d, e.d) && (e.sp == null || +p.sp === portNum(e.sp)) && (e.dp == null || (e.dp2 != null ? +p.dp >= portNum(e.dp) && +p.dp <= portNum(e.dp2) : +p.dp === portNum(e.dp)));
}
// renvoie true (permit), false (deny, explicite ou implicite) ou null (liste absente)
function aclEval(d, name, p, count) {
  const a = d.acl[name]; if (!a || !a.ent.some(e => e.rem == null)) return null;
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
  const best = {}, put = r => { const k = r.p + '/' + r.m; if (!best[k] || r.ad < best[k].ad) best[k] = r; };
  for (const r of d.routes) { if (r.track != null && !trackUp(L, d, r.track)) continue; let ifn = r.ifn; if (ifn && ifn !== 'Nu0' && !L.c.up[d.name + '|' + ifn]) continue; if (!ifn) { const c = con.find(x => x.code === 'C' && same(x.p, r.nh, x.m)); if (!c) continue; ifn = c.ifn; } put({ code: 'S', p: r.p, m: r.m, ifn, nh: r.nh, ad: r.ad, met: 0, trk: r.track }); }
  ospfRoutes(L, d).forEach(put); for (const c of con) delete best[c.p + '/' + c.m]; return con.concat(Object.values(best));
}
function lookup(L, d, dst) { let b = null; for (const r of L.c.rt[d.name] || []) if (netOf(dst, r.m) === r.p && (!b || lenOf(r.m) > lenOf(b.m))) b = r; return b; }

// ================================================================ acheminement paquet par paquet
/* p = { pr, s, sp, d, dp, ic, len, df }. Rend le trajet : hops (adresses d'entrée des routeurs), evs (trames vues par
   chaque port, pour SPAN), l3 (interfaces d'entrée et de sortie des routeurs, pour NetFlow), et la raison d'un échec. */
function walk(L, from, p0) {
  const p = Object.assign({ pr: 'icmp', len: 100 }, p0), hops = [], evs = [], l3 = []; let at = from, inIf = null, delay = 0, keep = 1;
  const R = x => Object.assign({ at, p, hops, evs, l3, delay, keep, inIf }, x), bad = (why, x) => R(Object.assign({ ok: false, why }, x));
  if (p.s == null) { const d = L.D[from]; if (!isDev(d)) p.s = d.ip; else { const r = lookup(L, d, p.d); if (!r) return bad('noroute'); p.s = r.ifn === 'Nu0' ? 0 : d.ifs[r.ifn].ip; } }
  const send = (n, nh) => { const a = sends(L, at, n).find(z => owns(L, z, nh)); if (!a) return 'noarp'; evs.push(...a.ev); delay += a.delay; keep *= 1 - a.loss; if (a.dead) return 'lost'; at = a.d; inIf = a.i; return null; };
  for (let n = 0; n < 30; n++) {
    const d = L.D[at];
    if (!isDev(d)) {
      if (d.ip === p.d) return R({ ok: true }); if (n) return bad('nohost'); const nh = same(d.ip, p.d, d.mask) ? p.d : d.gw; if (nh == null) return bad('nogw'); const f = send('eth0', nh); if (f) return bad(f); continue;
    }
    const i = inIf ? d.ifs[inIf] : null;
    if (i) { hops.push({ d: at, i: inIf, ip: i.ip }); if (i.agIn && !agOk(d, i.agIn, p, !L.dry)) return bad('acl', { acl: i.agIn, dir: 'in' }); }
    if (Object.entries(d.ifs).some(([k, z]) => z.ip === p.d && L.c.up[at + '|' + k])) { l3.push({ d: at, in: inIf, out: null }); return R({ ok: true, local: true }); }
    const r = lookup(L, d, p.d); l3.push({ d: at, in: inIf, out: r ? r.ifn : null }); if (!r) return bad('noroute'); if (r.ifn === 'Nu0') return bad('null');
    const o = d.ifs[r.ifn]; if (i && o.agOut && !agOk(d, o.agOut, p, !L.dry)) return bad('acl', { acl: o.agOut, dir: 'out' }); if (p.df && p.len > o.mtu) return bad('mtu', { mtu: o.mtu, oif: r.ifn });
    const f = send(r.ifn, r.nh != null ? r.nh : p.d); if (f) return bad(f);
  }
  return bad('ttl');
}
// le routeur qui jette un paquet peut-il prévenir l'émetteur ? (« no ip unreachables », puis la route de retour)
function tells(L, w, from) {
  if (w.ok || w.at === from || !isDev(L.D[w.at]) || !['acl', 'noroute', 'null', 'mtu', 'ttl'].includes(w.why)) return false; const i = L.D[w.at].ifs[w.inIf]; if (!i || (!i.unr && w.why !== 'ttl')) return false;
  return walk(L, w.at, { pr: 'icmp', ic: w.why === 'ttl' ? 'ttl-exceeded' : 'unreachable', s: i.ip, d: w.p.s }).ok;
}
function flow(L, from, dst, o = {}) {
  const pr = o.pr || 'icmp', sp = o.sp || (pr === 'icmp' ? null : 49152 + hash(from + dst + (o.dp || '')) % 9000), a = walk(L, from, { pr, sp, dp: o.dp, d: dst, s: o.src == null ? null : o.src, ic: pr === 'icmp' ? 'echo' : null, len: o.len, df: o.df });
  if (!a.ok) { const t = tells(L, a, from); return Object.assign(a, { way: 'aller', told: t, code: !t ? '.' : a.why === 'mtu' ? 'M' : a.why === 'ttl' ? '&' : 'U' }); }
  const T = L.D[a.at]; if (pr === 'tcp' || pr === 'udp') { const open = !isDev(T) ? (T.svc || []).includes(pr + '/' + o.dp) : o.dp === 22 || (pr === 'udp' && o.dp === 161 && snmpOn(T)); if (!open) return Object.assign(a, { ok: false, way: 'aller', why: 'closed', code: 'U' }); }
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
function slaRun(L, d, n, s) {
  if (!s.run || !s.type) return { rc: 'Unknown' }; const src = s.src && d.ifs[s.src] ? d.ifs[s.src].ip : s.sip, T = { 'icmp-echo': {}, 'udp-jitter': { pr: 'udp' }, 'tcp-connect': { pr: 'tcp', dp: s.port }, http: { pr: 'tcp', dp: 80 } }[s.type];
  if (s.src && !L.c.up[d.name + '|' + s.src]) return { rc: 'Timeout' };
  if (s.type === 'udp-jitter') { const r = flow(L, d.name, s.dst, { src }), T1 = r.ok && L.D[r.at]; if (!r.ok) return { rc: 'Timeout' }; if (!isDev(T1) || !T1.resp) return { rc: 'No connection' }; const rtt = SRTT(L, d.name + n, r); return { rc: rtt > s.thr ? 'Over threshold' : 'OK', rtt, loss: 1 - r.keep }; }
  const r = flow(L, d.name, s.dst, Object.assign({ src }, T)); if (!r.ok) return { rc: s.type === 'tcp-connect' && r.why === 'closed' ? 'No connection' : 'Timeout' };
  const rtt = SRTT(L, d.name + n, r); return rtt > s.tmo ? { rc: 'Timeout' } : { rc: rtt > s.thr ? 'Over threshold' : 'OK', rtt };
}
const slaOk = (r, what) => !!r && (r.rc === 'OK' || (what === 'reachability' && r.rc === 'Over threshold'));
function trkRaw(L, d, t) {
  if (t.k === 'if') return !!L.c.up[d.name + '|' + t.ifn] && (t.what !== 'ip' || d.ifs[t.ifn].ip != null); if (t.k === 'route') return L.c.rt[d.name].some(x => x.p === t.p && x.m === t.m);
  if (t.k === 'sla') return slaOk(L.c.sla[d.name + '|' + t.n], t.what); const v = t.obj.map(o => { const u = d.trk[o.n] ? trackUp(L, d, o.n) : false; return o.not ? !u : u; }); return v.length > 0 && (t.op === 'and' ? v.every(Boolean) : v.some(Boolean));
}
const trkName = t => t.k === 'if' ? `interface ${t.ifn} ${t.what === 'ip' ? 'ip routing' : 'line-protocol'}` : t.k === 'route' ? `ip route ${n2ip(t.p)}/${lenOf(t.m)} reachability` : t.k === 'sla' ? `ip sla ${t.n} ${t.what}` : `list boolean ${t.op}`;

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
      const k = d.name + '|' + n, raw = trkRaw(L, d, t), s = L.st.trk[k]; if (!s) { L.st.trk[k] = { u: raw, since: L.t, n: 1, pend: null }; mv = true; continue; } if (s.u === raw) { s.pend = null; continue; }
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
    const S = L.D[f.from], T = L.D[f.to], icmp = f.pr === 'icmp', sp = icmp ? 0 : f.sp || 49152 + hash(f.from + f.to + f.dp) % 9000, pr = f.pr || 'tcp', a = walk(L, f.from, { pr, sp, dp: icmp ? 2048 : f.dp, d: T.ip, s: S.ip, ic: pr === 'icmp' ? 'echo' : null, len: f.len }), o = [{ f, k, w: a, pps: f.pps || 10, len: f.len || 400, tos: f.tos || 0 }];
    if (a.ok && f.back) o.push({ f, k, rev: true, w: walk(L, f.to, { pr, sp: icmp ? 0 : f.dp, dp: sp, d: S.ip, s: T.ip, ic: pr === 'icmp' ? 'echo-reply' : null, len: f.back[1] }), pps: f.back[0], len: f.back[1], tos: f.tos || 0 }); return o;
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
  const t0 = L.t; L.t += Math.min(5000, ms || 1000) / 1000; const b = n => Math.floor(L.t / n) !== Math.floor(t0 / n); let ch = false;
  if (b(5) || Object.values(L.st.trk).some(s => s.pend != null)) { compute(L); ch = true; } if (b(5)) for (const d of devsOf(L)) if (Object.keys(d.dbg).length) { chatter(L, d); ch = true; } return ch;
}
// une ligne de commande prend quelques secondes de la vie du réseau
function spend(L, s) { L.t += s; compute(L); }

// ================================================================ débogage : plan de contrôle seulement
/* Comme sur IOS XE, « debug ip packet » ne montre que les paquets traités par le processeur (émis par le routeur ou
   destinés à lui) : le trafic qui le traverse est commuté par le matériel et reste invisible. */
const condOk = (d, i, ips) => { const a = d.cond.filter(x => x.k === 'if'), b = d.cond.filter(x => x.k === 'ip'); const h = a.find(x => x.v === i) || b.find(x => (ips || []).includes(x.v)); if (h) h.n = (h.n || 0) + 1; return (!a.length && !b.length) || !!h; };
const L4 = p => p.pr === 'icmp' ? `    ICMP type=${p.ic === 'echo-reply' ? 0 : p.ic === 'unreachable' ? 3 : p.ic === 'ttl-exceeded' ? 11 : 8}, code=${p.ic === 'unreachable' ? 13 : 0}` : p.pr === 'ospf' ? '    , proto=89' : `    ${p.pr.toUpperCase()} src=${p.sp || 49160}, dst=${p.dp || 0}${p.pr === 'tcp' ? ', seq=' + hash('s' + p.sp) + ', ack=' + hash('a' + p.sp) + ', win=4128 ACK' : ''}`;
function dbgPkt(L, d, p, i, out) {
  const B = d.dbg['ip packet']; if (B && (!B.acl || aclEval(d, B.acl, p) === true) && condOk(d, i, [p.s, p.d])) {
    const mc = p.d >>> 28 === 14; emit(L, d.name, `IP: s=${n2ip(p.s)} (${out ? 'local' : longIf(i)}), d=${n2ip(p.d)}${out ? ` (${longIf(i)})` : ''}, len ${p.len || 100}, ${out ? 'sending' + (mc ? ' broad/multicast' : '') : 'rcvd ' + (mc ? 0 : 3)}`, true); if (B.det) emit(L, d.name, L4(p), true);
  }
  if (d.dbg['ip icmp'] && p.pr === 'icmp' && condOk(d, i, [p.s, p.d])) emit(L, d.name, p.ic === 'unreachable' ? `ICMP: dst (${n2ip(p.d)}) administratively prohibited unreachable ${out ? 'sent to' : 'rcv from'} ${n2ip(out ? p.d : p.s)}` : `ICMP: echo${p.ic === 'echo-reply' ? ' reply' : ''} ${out ? 'sent' : 'rcvd'}, src ${n2ip(p.s)}, dst ${n2ip(p.d)}, topology BASE, dscp 0 topoid 0`, true);
}
// paquets d'un essai (ping) vus par les équipements qui l'émettent ou le reçoivent
function dbgFlow(L, from, r) {
  if (!r.p && !r.a) return; const w = r.a || r, D = L.D[from], T = L.D[w.at], p = w.p, rp = Object.assign({}, p, { s: p.d, d: p.s, sp: p.dp, dp: p.sp, ic: 'echo-reply' });
  if (isDev(D) && w.l3[0] && w.l3[0].out) { dbgPkt(L, D, p, w.l3[0].out, true); if (r.ok) dbgPkt(L, D, rp, r.back.inIf, false); }
  if (isDev(T) && w.at !== from) { if (w.ok) { dbgPkt(L, T, p, w.inIf, false); if (r.back && r.back.l3[0] && r.back.l3[0].out) dbgPkt(L, T, rp, r.back.l3[0].out, true); } else if (w.why === 'acl' && r.told && T.dbg['ip icmp']) dbgPkt(L, T, { pr: 'icmp', ic: 'unreachable', s: T.ifs[w.inIf].ip, d: p.s }, w.inIf, true); }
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
function ptRun(L, d) {
  const P = d.pt; if (!P.on || !P.n) return; P.pk = []; const hit = (x, pass, p, dir) => (!x.i || x.i === pass) && (x.dir === 'both' || x.dir === dir) && (x.acl == null || aclEval(d, x.acl, p) === true) && (x.ip == null || same(p.s, x.ip, x.m) || same(p.d, x.ip, x.m));
  for (const t of L.c.tr) {
    const w = t.w, m = w.l3.find(z => z.d === d.name); let r = null; if (w.at === d.name && w.why === 'acl' && w.dir === 'in') r = { i: w.inIf, o: w.inIf, st: 'DROP', c: 8, n: 'Ipv4Acl' }; else if (m && m.in) r = { i: m.in, o: m.out || m.in, st: 'FWD' }; if (!r) continue;
    if (w.at === d.name && r.st === 'FWD') { if (w.local) Object.assign(r, { o: 'internal0/0/rp:0', st: 'PUNT', c: 11, n: 'For-us data' }); else if (w.why === 'acl') Object.assign(r, { st: 'DROP', c: 8, n: 'Ipv4Acl' }); else if (w.why === 'noroute') Object.assign(r, { st: 'DROP', c: 19, n: 'Ipv4NoRoute' }); else if (w.why === 'null') Object.assign(r, { o: 'Null0', st: 'DROP', c: 19, n: 'Ipv4NoRoute' }); }
    if (!P.cond.length || P.cond.some(x => hit(x, r.i, w.p, 'ingress') || (r.st === 'FWD' && hit(x, r.o, w.p, 'egress')))) if (!P.drop || r.st === 'DROP') P.pk.push(Object.assign(r, { p: { pr: w.p.pr, s: w.p.s, d: w.p.d, sp: w.p.sp, dp: w.p.dp }, acl: w.acl }));
  }
  P.pk = P.pk.slice(0, P.n);
}

// ================================================================ Flexible NetFlow
/* champ : [clé IOS, titre de colonne, titre long, largeur, octets, valeur(t)] ; t = trafic, i/o = interfaces du routeur */
const FF = [
  ['ipv4 source address', 'IPV4 SRC ADDR', 'IPV4 SOURCE ADDRESS', 15, 4, t => n2ip(t.w.p.s)], ['ipv4 destination address', 'IPV4 DST ADDR', 'IPV4 DESTINATION ADDRESS', 15, 4, t => n2ip(t.w.p.d)],
  ['ipv4 protocol', 'IP PROT', 'IP PROTOCOL', 7, 1, t => ({ icmp: 1, tcp: 6, udp: 17 })[t.w.p.pr]], ['ipv4 tos', 'IP TOS', 'IP TOS', 6, 1, t => '0x' + t.tos.toString(16).toUpperCase().padStart(2, '0')], ['ipv4 dscp', 'IP DSCP', 'IP DSCP', 7, 1, t => '0x' + (t.tos >> 2).toString(16).toUpperCase().padStart(2, '0')], ['ipv4 ttl', 'IP TTL', 'IP TTL', 6, 1, () => 63],
  ['transport source-port', 'TRNS SRC PORT', 'TRNS SOURCE PORT', 13, 2, t => t.w.p.sp || 0], ['transport destination-port', 'TRNS DST PORT', 'TRNS DESTINATION PORT', 13, 2, t => t.w.p.dp || 0],
  ['interface input', 'INTF INPUT', 'INTERFACE INPUT', 20, 4, (t, i) => i], ['interface output', 'INTF OUTPUT', 'INTERFACE OUTPUT', 20, 4, (t, i, o) => o], ['flow direction', 'FLOW DIRN', 'FLOW DIRECTION', 9, 1, (t, i, o, dir) => dir === 'input' ? 'Input' : 'Output'],
];
const FC = [['counter bytes', 'bytes', 'counter bytes', 10, 4], ['counter bytes long', 'bytes long', 'counter bytes long', 20, 8], ['counter packets', 'pkts', 'counter packets', 10, 4], ['counter packets long', 'pkts long', 'counter packets long', 20, 8],
  ['timestamp sys-uptime first', 'time first', 'timestamp first', 12, 4], ['timestamp sys-uptime last', 'time last', 'timestamp last', 12, 4], ['timestamp absolute first', 'time abs first', 'timestamp abs first', 14, 8], ['timestamp absolute last', 'time abs last', 'timestamp abs last', 14, 8], ['transport tcp flags', 'tcp flags', 'tcp flags', 9, 1]];
const PRE = { 'netflow ipv4 original-input': { match: ['ipv4 tos', 'ipv4 protocol', 'ipv4 source address', 'ipv4 destination address', 'transport source-port', 'transport destination-port', 'interface input'], collect: ['interface output', 'counter bytes', 'counter packets', 'timestamp sys-uptime first', 'timestamp sys-uptime last'] } };
const recOf = (d, m) => m && (d.fnf.rec[m.rec] || PRE[m.rec]) || null;
const monUse = (d, n) => Object.entries(d.ifs).flatMap(([i, x]) => Object.entries(x.fnf).filter(([, m]) => m.mon === n).map(([dir, m]) => ({ i, dir, smp: m.smp })));
const FT = f => FF.find(x => x[0] === f) || FC.find(x => x[0] === f);
// entrées de cache : un groupe par combinaison des champs « match » ; les « collect » s'additionnent
function cacheOf(L, d, mn, all) {
  const m = d.fnf.mon[mn], r = recOf(d, m); if (!r) return []; const by = new Map(), fl = r.match.concat(r.collect);
  for (const u of monUse(d, mn)) for (const t of L.c.tr) {
    const z = t.w.l3.find(x => x.d === d.name && (u.dir === 'input' ? x.in === u.i : x.out === u.i)); if (!z) continue; const t0 = L.st.fnf[d.name + '|' + u.i + '|' + u.dir] || 0, age = L.t - Math.max(t0, m.clr || 0); if (age <= 0) continue;
    const live = all ? Math.floor(age / m.act) * m.act : age % m.act || m.act, one = u.smp && d.fnf.smp[u.smp] ? d.fnf.smp[u.smp].n : 1, pk = Math.floor(t.pps * live / one); if (!pk) continue; const v = {}; for (const f of fl) { const x = FT(f); if (x[5]) v[f] = x[5](t, z.in || 'Null', z.out || 'Null', u.dir); }
    const k = r.match.map(f => v[f]).join('|'); let e = by.get(k); if (!e) by.set(k, e = { v, b: 0, p: 0, n: 0, t0: L.t - live, tcp: false }); e.b += pk * t.len; e.p += pk; e.n++; e.t0 = Math.min(e.t0, L.t - live); e.tcp = e.tcp || t.w.p.pr === 'tcp';
  }
  return [...by.values()];
}
const fcVal = (L, e, f) => /bytes/.test(f) ? e.b : /packets/.test(f) ? e.p : /tcp flags/.test(f) ? (e.tcp ? '0x18' : '0x00') : /sys-uptime/.test(f) ? Math.round((/first/.test(f) ? e.t0 : L.t) * 1000) + 3600000 : (() => { const t = new Date(nowMs(L) - (/first/.test(f) ? L.t - e.t0 : 0) * 1000); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.000`; })();
const expPath = (L, d, x) => { const s = x.src && d.ifs[x.src] ? d.ifs[x.src].ip : null, q = L.dry; L.dry = true; const w = walk(L, d.name, { pr: 'udp', dp: x.port, d: x.dst, s }); L.dry = q; const T = L.D[w.at]; return { ok: w.ok, src: w.p.s, at: w.ok ? w.at : null, open: w.ok && !isDev(T) && (T.svc || []).includes('udp/' + x.port) }; };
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
  add('sysDescr', 0, 'STRING', `Cisco IOS Software [Dublin], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.12.4, RELEASE SOFTWARE (fc1)`); const up = Math.floor(L.t) + 3888000; add('sysUpTimeInstance', 0, 'Timeticks', `(${up * 100}) ${Math.floor(up / 86400)} days, ${hms(up % 86400)}.00`); add('sysContact', 0, 'STRING', d.snmp.con); add('sysName', 0, 'STRING', d.host); add('sysLocation', 0, 'STRING', d.snmp.loc);
  I.forEach((n, k) => add('ifDescr', k + 1, 'STRING', longIf(n))); I.forEach((n, k) => add('ifAdminStatus', k + 1, 'INTEGER', d.ifs[n].shut ? 'down(2)' : 'up(1)')); I.forEach((n, k) => add('ifOperStatus', k + 1, 'INTEGER', L.c.up[d.name + '|' + n] ? 'up(1)' : 'down(2)'));
  const oct = (n, dir) => Math.floor(L.c.tr.reduce((a, t) => a + (t.w.evs.some(e => e.d === d.name && e.i === n && e.dir === dir) || t.w.l3.some(e => e.d === d.name && e[dir === 'rx' ? 'in' : 'out'] === n) ? t.pps * t.len : 0), 0) * (L.t + 5000)); I.forEach((n, k) => add('ifHCInOctets', k + 1, 'Counter64', oct(n, 'rx'))); I.forEach((n, k) => add('ifHCOutOctets', k + 1, 'Counter64', oct(n, 'tx'))); add('cpmCPUTotal5minRev', 1, 'Gauge32', cpuOf(d)); return o;
}
const LV = { noauth: 0, noAuthNoPriv: 0, auth: 1, authNoPriv: 1, priv: 2, authPriv: 2 };
const snmpUserOk = (d, h) => { const u = d.snmp.users[h.name], g = u && d.snmp.groups[u.g]; return !!u && !!g && LV[h.lvl || 'noauth'] >= LV[g.lvl] && (LV[h.lvl || 'noauth'] < 1 || !!u.auth) && (LV[h.lvl || 'noauth'] < 2 || !!u.priv); };
/* q = { from, ip, ver, comm, user, lvl, ap, ak, xp, xk, oid, walk } : même suite de contrôles que l'agent IOS XE */
function snmpQ(L, q) {
  const tool = q.walk ? 'snmpwalk' : 'snmpget', S = L.D[q.from], w = walk(L, q.from, { pr: 'udp', sp: 50161, dp: 161, d: q.ip }), T = L.D[w.at], none = { err: `Timeout: No Response from ${n2ip(q.ip)}` }; if (!w.ok || !isDev(T) || !snmpOn(T)) return none; const s = T.snmp, src = { pr: 'udp', s: S.ip, d: q.ip, dp: 161 }; let view = null;
  if (q.ver !== '3') { const c = s.comm[q.comm]; if (!c || (c.acl && aclEval(T, c.acl, src) === false)) return none; view = c.view || 'v1default'; }
  else {
    const u = s.users[q.user]; if (!u) return { err: `${tool}: Unknown user name` }; const g = s.groups[u.g]; if (!g || (g.acl && aclEval(T, g.acl, src) === false)) return none; const l = LV[q.lvl];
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
const DN = { 'ip packet': b => ['Generic IP:', `  IP packet debugging is on${b.det ? ' (detailed)' : ''}${b.acl ? ` for access list ${b.acl}` : ''}`], 'ip icmp': () => ['Generic IP:', '  ICMP packet debugging is on'], 'ip ospf hello': () => ['OSPF:', '  OSPF hello debugging is on'], 'ip ospf adj': () => ['OSPF:', '  OSPF adjacency debugging is on'], 'snmp packets': () => ['SNMP:', '  SNMP packet debugging is on'], 'ip sla error': () => ['IP SLAs:', '  IP SLAs ERROR debugging is on'] };
const showDbg = d => { const by = {}; for (const [k, b] of Object.entries(d.dbg)) { const [h, x] = DN[k](b); (by[h] ||= []).push(x); } const c = showCond(d); return Object.entries(by).map(([h, l]) => [h, ...l].join('\n')).concat(d.cond.length ? [c] : []).join('\n\n'); };
const showCond = d => d.cond.length ? d.cond.map(c => `Condition ${c.id}: ${c.k === 'if' ? 'interface ' + c.v : 'ip ' + n2ip(c.v)} (${c.n ? 1 : 0} flags triggered)\n        Flags: ${c.v && c.k === 'if' ? c.v : n2ip(c.v)}`).join('\n') : '% No conditions found';
const showPtCond = d => { const P = d.pt; return [`Conditional Debug Global State: ${P.on ? 'Start' : 'Stop'}`, '', 'Conditions                                                                 Direction', '----------------------------------------------------------------------|---------', ...P.cond.map(c => `${pad(`${pad(c.i ? longIf(c.i) : 'All Interfaces', 40)} & IPV4 ${c.acl != null ? `ACL [${c.acl}]` : c.ip != null ? `[${n2ip(c.ip)}/${lenOf(c.m)}]` : ''}`, 74)} ${c.dir}`), '', 'Feature Condition         Type                  Value', '----------------------|---------------------|--------------------------------'].join('\n'); };
function showPtSum(L, d) { ptRun(L, d); return ['Pkt   Input            Output           State  Reason', ...d.pt.pk.map((r, k) => `${pad(k, 6)}${pad(r.i, 17)}${pad(r.o, 17)}${pad(r.st, 7)}${r.c ? pad(r.c, 4) + `(${r.n})` : ''}`.trimEnd())].join('\n'); }
function showPtPkt(L, d, k) {
  ptRun(L, d); const r = d.pt.pk[k]; if (!r) return `% Error: Packet ${k} not found`; const p = r.p, N = { icmp: 1, tcp: 6, udp: 17 }[p.pr]; return [`Packet: ${k}           CBUG ID: ${1200 + k}`, 'Summary', `  Input     : ${longIf(r.i)}`, `  Output    : ${/^int/.test(r.o) ? r.o : longIf(r.o)}`, `  State     : ${r.st}${r.c ? ` ${pad(r.c, 4)}(${r.n})` : ''}`, '  Timestamp', `    Start   : ${hash('p' + k)} ns`, 'Path Trace', '  Feature: IPV4(Input)', `    Input       : ${longIf(r.i)}`, '    Output      : <unknown>', `    Source      : ${n2ip(p.s)}`, `    Destination : ${n2ip(p.d)}`, `    Protocol    : ${N} (${p.pr.toUpperCase()})`, ...(p.dp ? [`      SrcPort   : ${p.sp}`, `      DstPort   : ${p.dp}`] : [])].join('\n');
}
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
function showExpStat(L, d) { return Object.entries(d.fnf.exp).map(([n, x]) => { const M = Object.entries(d.fnf.mon).filter(([, m]) => m.exp.includes(n)), w = x.dst != null ? expPath(L, d, x) : {}, o = [`Flow Exporter ${n}:`], R = M.map(([k, m]) => { const c = cacheOf(L, d, k).length, ages = monUse(d, k).map(u => Math.floor((L.t - (L.st.fnf[d.name + '|' + u.i + '|' + u.dir] || 0)) / m.act)); return [k, ages.length ? Math.max(...ages) * c : 0]; }), s = R.reduce((a, r) => a + r[1], 0), pk = Math.ceil(s / 20); o.push(`  Packet send statistics (last cleared ${hms(L.t)} ago):`, `    Successfully sent:         ${pad(w.ok ? pk : 0, 22)}(${w.ok ? s * 53 + pk * 20 : 0} bytes)`, ...(!w.ok && pk ? [`    No FIB or Unreachable:     ${pad(pk, 22)}(${s * 53 + pk * 20} bytes)`] : []), '', '  Client send statistics:'); for (const [k, c] of R) o.push(`    Client: Flow Monitor ${k}`, `      Records added:           ${c}`, `        - ${w.ok ? 'sent:                ' : 'failed to send:      '}  ${c}`, `      Bytes added:             ${c * 53}`, `        - ${w.ok ? 'sent:                ' : 'failed to send:      '}  ${c * 53}`); return o.join('\n'); }).join('\n\n'); }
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
const showFlowIf = (d, only) => Object.keys(d.ifs).sort(ifSort).filter(n => (!only || n === only) && Object.keys(d.ifs[n].fnf).length).map(n => [`Interface ${longIf(n)}`, ...Object.entries(d.ifs[n].fnf).flatMap(([dir, m]) => [`  FNF:  monitor:          ${m.mon}`, `        direction:        ${dir === 'input' ? 'Input' : 'Output'}`, `        traffic(ip):      ${m.smp ? 'sampler ' + m.smp : 'on'}`])].join('\n')).join('\n');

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
const showSlaResp = d => ['        General IP SLA Responder on Control port 1967', `General IP SLA Responder is: ${d.resp ? 'Enabled' : 'Disabled'}`, 'Number of control message received: ' + (d.resp ? 84 : 0) + ' Number of errors: 0 '].join('\n');
function showTrack(L, d, only, brief) {
  const T = Object.entries(d.trk).filter(([n]) => only == null || +n === only); if (!T.length) return '';
  if (brief) return ['Track Type        Instance                   Parameter        State Last Change'].concat(T.map(([n, t]) => { const s = L.st.trk[d.name + '|' + n]; return `${pad(n, 6)}${pad(t.k === 'if' ? 'interface' : t.k === 'route' ? 'ip route' : t.k === 'sla' ? 'ip sla' : 'list', 12)}${pad(t.k === 'if' ? longIf(t.ifn) : t.k === 'route' ? n2ip(t.p) + '/' + lenOf(t.m) : t.k === 'sla' ? t.n : '', 27)}${pad(t.k === 'if' ? (t.what === 'ip' ? 'ip routing' : 'line-protocol') : t.k === 'route' ? 'reachability' : t.k === 'sla' ? t.what : 'boolean', 17)}${pad(s.u ? 'Up' : 'Down', 6)}${hms(L.t - s.since)}`; })).join('\n');
  return T.map(([n, t]) => {
    const s = L.st.trk[d.name + '|' + n], u = s.u, o = [`Track ${n}`];
    if (t.k === 'if') o.push(`  Interface ${longIf(t.ifn)} ${t.what === 'ip' ? 'ip routing' : 'line-protocol'}`, `  ${t.what === 'ip' ? 'IP routing' : 'Line protocol'} is ${u ? 'Up' : 'Down'}`); else if (t.k === 'route') o.push(`  IP route ${n2ip(t.p)} ${n2ip(t.m)} reachability`, `  Reachability is ${u ? 'Up' : 'Down (no ip route)'}`); else if (t.k === 'sla') o.push(`  IP SLA ${t.n} ${t.what}`, `  ${t.what === 'state' ? 'State' : 'Reachability'} is ${u ? 'Up' : 'Down'}${s.pend != null ? `, delayed ${u ? 'Down' : 'Up'} (${Math.max(0, Math.ceil((u ? t.dd : t.du) - (L.t - s.pend)))} secs remaining)` : ''}`); else o.push(`  List boolean ${t.op}`, `  Boolean ${t.op.toUpperCase()} is ${u ? 'Up' : 'Down'}`);
    o.push(`    ${s.n} change${s.n > 1 ? 's' : ''}, last change ${hms(L.t - s.since)}`); if (t.k === 'list') t.obj.forEach(x => o.push(`    object ${x.n}${x.not ? ' not' : ''} ${d.trk[x.n] && trackUp(L, d, x.n) ? 'Up' : 'Down'}`)); if (t.dd || t.du) o.push(`  Delay ${[t.du && `up ${t.du} secs`, t.dd && `down ${t.dd} secs`].filter(Boolean).join(', ')}`);
    if (t.k === 'sla') { const z = L.st.sla[d.name + '|' + t.n]; o.push(`  Latest operation return code: ${z ? z.rc : 'Unknown'}`, ...(z && z.rtt ? ['  Latest RTT (millisecs) ' + z.rtt] : [])); } if (d.routes.some(r => r.track === +n)) o.push('  Tracked by:', '    Static IP Routing 0'); return o.join('\n');
  }).join('\n\n');
}

// ================================================================ sorties « show » : IP, OSPF, listes
const showIpBrief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(d.ifs).filter(n => !/^Nu/.test(n)).sort(ifSort).map(n => { const i = d.ifs[n], s = ifState(L, d.name, n); return `${pad(longIf(n), 23)}${pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16)}YES ${pad(i.ip != null ? 'NVRAM' : 'unset', 7)}${pad(s[0], 22)}${s[1]}`; })).join('\n');
function showInt(L, d, n) {
  const i = d.ifs[n], s = ifState(L, d.name, n), mon = isSpanDst(d, n) && s[0] === 'up'; const io = dir => L.c.tr.reduce((a, t) => t.w.evs.some(e => e.d === d.name && e.i === n && e.dir === dir) ? [a[0] + t.pps * t.len * 8, a[1] + t.pps] : a, [0, 0]), a = io('rx'), b = io('tx');
  return [`${longIf(n)} is ${s[0]}, line protocol is ${mon ? 'down (monitoring)' : s[1]}${isPhy(n) && !mon ? ` ${s[1] === 'up' ? '(connected)' : '(notconnect)'}` : ''} `, `  Hardware is ${isPhy(n) ? (/^Te/.test(n) ? 'Ten Gigabit Ethernet' : 'Gigabit Ethernet') : /^Lo/.test(n) ? 'Loopback' : 'Ethernet SVI'}, address is ${ifMac(d, n)} (bia ${ifMac(d, n)})`, ...(i.desc ? ['  Description: ' + i.desc] : []), ...(i.ip != null ? [`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`] : []), `  MTU 1500 bytes, BW ${/^Te/.test(n) ? 10000000 : 1000000} Kbit/sec, DLY 10 usec, `, `     reliability 255/255, txload ${1 + Math.floor(b[0] / 1e9 * 254)}/255, rxload ${1 + Math.floor(a[0] / 1e9 * 254)}/255`, `  5 minute input rate ${a[0]} bits/sec, ${a[1]} packets/sec`, `  5 minute output rate ${b[0]} bits/sec, ${b[1]} packets/sec`, '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored', '     0 output errors, 0 collisions, 1 interface resets'].join('\n');
}
function showRoute(L, d, ip) {
  const R = L.c.rt[d.name], T = { S: 'static', O: 'ospf ' + (d.ospf ? d.ospf.pid : 1), C: 'connected', L: 'connected' };
  if (ip != null) { const r = lookup(L, d, ip); if (!r) return '% Network not in table'; const df = r.m === 0; return [`Routing entry for ${n2ip(r.p)}/${lenOf(r.m)}${df ? ', supernet' : ''}`, `  Known via "${T[r.code]}", distance ${r.ad}, metric ${r.met}${/[CL]/.test(r.code) ? ' (connected, via interface)' : df ? ', candidate default path' : r.code === 'O' ? ', type intra area' : ''}`, '  Routing Descriptor Blocks:', `  * ${r.nh != null ? n2ip(r.nh) + (r.code === 'O' ? ', via ' + longIf(r.ifn) : '') : 'directly connected, via ' + longIf(r.ifn)}`, `      Route metric is ${r.met}, traffic share count is 1`].join('\n'); }
  const df = R.find(r => r.m === 0), o = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       * - candidate default, U - per-user static route', '', df ? `Gateway of last resort is ${df.nh != null ? n2ip(df.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''], by = {};
  if (df) o.push(`S*    0.0.0.0/0 [${df.ad}/0]${df.nh != null ? ' via ' + n2ip(df.nh) : ' is directly connected, ' + longIf(df.ifn)}`); for (const r of R) { if (r.m === 0) continue; const a = r.p >>> 24, c = a < 128 ? 8 : a < 192 ? 16 : 24; (by[netOf(r.p, maskOf(c)) + '/' + c] ||= []).push(r); }
  for (const k of Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b))) { const l = by[k].sort((a, b) => a.p - b.p || lenOf(a.m) - lenOf(b.m)), ms = new Set(l.map(r => r.m)).size, [p, c] = k.split('/'); o.push(`      ${n2ip(+p)}/${c} is ${ms > 1 ? 'variably ' : ''}subnetted, ${l.length} subnet${l.length > 1 ? 's' : ''}${ms > 1 ? `, ${ms} masks` : ''}`); for (const r of l) o.push(`${pad(r.code, 9)}${n2ip(r.p)}/${lenOf(r.m)} ${r.nh != null ? `[${r.ad}/${r.met}] via ${n2ip(r.nh)}${r.code === 'O' ? ', ' + hms(L.t % 7000) + ', ' + longIf(r.ifn) : ''}` : `is directly connected, ${longIf(r.ifn)}`}`); } return o.join('\n');
}
const showNbr = (L, d) => ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface', ...(L.c.adj[d.name] || []).filter(x => x.st).map(x => { const hi = rid(L.D[x.o]) > rid(d), p2p = d.ifs[x.i].p2p; return `${pad(n2ip(rid(L.D[x.o])), 16)}${lpad(p2p ? 0 : 1, 3)}   ${pad(`${x.st}/${p2p ? '  -' : hi ? 'DR' : 'BDR'}`, 16)}${hms(ded(d.ifs[x.i]) - 1 - hash(x.o + Math.floor(L.t)) % hel(d.ifs[x.i]))}    ${pad(n2ip(x.ip), 16)}${longIf(x.i)}`; })].join('\n');
const ospfIfs = (L, d) => Object.keys(d.ifs).sort(ifSort).filter(n => ospfArea(d, n) != null);
const showOspfIfB = (L, d) => ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C', ...ospfIfs(L, d).map(n => { const i = d.ifs[n], f = L.c.adj[d.name].filter(x => x.i === n && x.st === 'FULL').length, u = L.c.up[d.name + '|' + n]; return `${pad(n, 13)}${pad(d.ospf.pid, 6)}${pad(ospfArea(d, n), 16)}${pad(n2ip(i.ip) + '/' + lenOf(i.mask), 19)}${pad(cost(i), 6)}${pad(!u ? 'DOWN' : /^Lo/.test(n) ? 'LOOP' : i.p2p ? 'P2P' : 'DR', 6)}${f}/${f}`; })].join('\n');
const showOspfIf = (L, d, n) => { if (ospfArea(d, n) == null) return `%OSPF: OSPF not enabled on ${longIf(n)}`; const i = d.ifs[n], u = L.c.up[d.name + '|' + n], f = L.c.adj[d.name].filter(x => x.i === n && x.st === 'FULL'); return [`${longIf(n)} is ${u ? 'up' : 'down'}, line protocol is ${u ? 'up' : 'down'} `, `  Internet Address ${n2ip(i.ip)}/${lenOf(i.mask)}, Interface ID 8, Area ${ospfArea(d, n)}`, `  Process ID ${d.ospf.pid}, Router ID ${n2ip(rid(d))}, Network Type ${i.p2p ? 'POINT_TO_POINT' : 'BROADCAST'}, Cost: ${cost(i)}`, `  Transmit Delay is 1 sec, State ${i.p2p ? 'POINT_TO_POINT' : 'DR, Priority 1'}`, `  Timer intervals configured, Hello ${hel(i)}, Dead ${ded(i)}, Wait ${ded(i)}, Retransmit 5`, ...(d.ospf.passive.includes(n) ? ['    No Hellos (Passive interface) '] : [`    Hello due in 00:00:0${Math.floor(L.t) % Math.min(9, hel(i))}`]), `  Neighbor Count is ${f.length}, Adjacent neighbor count is ${f.length} `, ...f.map(x => `    Adjacent with neighbor ${n2ip(rid(L.D[x.o]))}`)].join('\n'); };
const adTxt = a => a === 'any' ? 'any' : a[1] === 0 ? 'host ' + n2ip(a[0]) : n2ip(a[0]) + ' ' + n2ip(a[1]);
const poTxt = (p, q) => q != null ? ` range ${p} ${q}` : p != null ? ' eq ' + p : '';
const aceTxt = (e, std, sh) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act} ${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : sh ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : adTxt(e.s)}` : `${e.act} ${e.pr} ${adTxt(e.s)}${poTxt(e.sp)} ${adTxt(e.d)}${poTxt(e.dp, e.dp2)}${e.ic ? ' ' + e.ic : ''}${e.log ? ' log' : ''}`;
const showAcl = (d, only) => Object.entries(d.acl).filter(([n]) => !only || n === only).map(([n, a]) => [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, a.std, true)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`)).join('\n')).join('\n');
const showVersion = (L, d) => ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.12.4, RELEASE SOFTWARE (fc1)`, '', `${d.host} uptime is 6 weeks, 3 days, 4 hours, 11 minutes`, 'System returned to ROM by reload', '', `cisco ${d.model} processor with 8 GB of physical memory.`, `Processor board ID ${d.sn}`, '', 'Configuration register is 0x2102'].join('\n');

// ================================================================ configuration en texte (show running-config)
function runIf(L, d, n) {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc); if (d.kind === 'sw' && isPhy(n)) { if (!i.l2) o.push(' no switchport'); else { if (i.vlan !== 1) o.push(' switchport access vlan ' + i.vlan); if (i.mode === 'trunk') { if (i.allow) o.push(' switchport trunk allowed vlan ' + (vtxt(i.allow) || 'none')); o.push(' switchport mode trunk'); } else if (i.ms) o.push(' switchport mode access'); } }
  if (i.ip != null) o.push(` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}`); else if (!i.l2) o.push(' no ip address'); if (i.agIn) o.push(` ip access-group ${i.agIn} in`); if (i.agOut) o.push(` ip access-group ${i.agOut} out`); if (!i.unr) o.push(' no ip unreachables'); if (i.mtu !== 1500) o.push(' ip mtu ' + i.mtu); if (i.mss) o.push(' ip tcp adjust-mss ' + i.mss);
  for (const [dir, m] of Object.entries(i.fnf)) o.push(` ip flow monitor ${m.mon}${m.smp ? ' sampler ' + m.smp : ''} ${dir}`); if (i.p2p) o.push(' ip ospf network point-to-point'); if (i.hello) o.push(' ip ospf hello-interval ' + i.hello); if (i.dead) o.push(' ip ospf dead-interval ' + i.dead); if (i.cost) o.push(' ip ospf cost ' + i.cost); if (i.oa != null) o.push(` ip ospf ${d.ospf ? d.ospf.pid : 1} area ${i.oa}`); if (i.shut) o.push(' shutdown'); return o.join('\n');
}
const lvN = n => n == null ? null : LVL[n];
function runCfg(L, dn) {
  const d = L.D[dn], o = [], b = (...x) => { if (x.length) o.push(...x, '!'); }, tsT = (k, f) => !f.on ? `no service timestamps ${k}` : `service timestamps ${k} datetime${f.msec ? ' msec' : ''}${f.local ? ' localtime' : ''}${f.tz ? ' show-timezone' : ''}`, g = d.lg, s = d.snmp, F = d.fnf;
  b('version 17.12'); b(tsT('debug', d.ts.debug), tsT('log', d.ts.log), ...(g.seq ? ['service sequence-numbers'] : [])); b('hostname ' + d.host); const lb = []; if (!g.on) lb.push('no logging on'); if (g.buf == null) lb.push('no logging buffered'); else if (g.size !== 102400 || g.buf !== 7) lb.push(`logging buffered ${g.size}${g.buf !== 7 ? ' ' + lvN(g.buf) : ''}`); if (g.con == null) lb.push('no logging console'); else if (g.con !== 7) lb.push('logging console ' + lvN(g.con)); if (g.mon == null) lb.push('no logging monitor'); else if (g.mon !== 7) lb.push('logging monitor ' + lvN(g.mon)); b(...lb);
  if (d.clk.tz !== 'UTC') b(`clock timezone ${d.clk.tz} ${d.clk.h} ${d.clk.m}`, ...(d.clk.sum ? [`clock summer-time ${d.clk.sum} recurring last Sun Mar 2:00 last Sun Oct 3:00`] : []));
  for (const [n, r] of Object.entries(F.rec)) b('flow record ' + n, ...(r.desc ? [' description ' + r.desc] : []), ...r.match.map(f => ' match ' + f), ...r.collect.map(f => ' collect ' + f)); for (const [n, x] of Object.entries(F.exp)) b('flow exporter ' + n, ...(x.desc ? [' description ' + x.desc] : []), ...(x.dst != null ? [' destination ' + n2ip(x.dst)] : []), ...(x.src ? [' source ' + longIf(x.src)] : []), ...(x.port !== 9995 ? [` transport udp ${x.port}`] : []), ...(x.proto !== 'netflow-v9' ? [' export-protocol ' + x.proto] : []), ...(x.tmpl !== 600 ? [' template data timeout ' + x.tmpl] : []), ...(x.dscp ? [' dscp ' + x.dscp] : []));
  for (const [n, m] of Object.entries(F.mon)) b('flow monitor ' + n, ...(m.desc ? [' description ' + m.desc] : []), ...m.exp.map(x => ' exporter ' + x), ...(m.ina !== 15 ? [' cache timeout inactive ' + m.ina] : []), ...(m.act !== 1800 ? [' cache timeout active ' + m.act] : []), ...(m.ent !== 200000 ? [' cache entries ' + m.ent] : []), ...(m.rec ? [' record ' + m.rec] : [])); for (const [n, m] of Object.entries(F.smp)) b('sampler ' + n, ` mode ${m.mode} 1 out-of ${m.n}`);
  for (const [k, t] of Object.entries(d.trk)) b(`track ${k} ${t.k === 'if' ? `interface ${longIf(t.ifn)} ${t.what === 'ip' ? 'ip routing' : 'line-protocol'}` : t.k === 'route' ? `ip route ${n2ip(t.p)} ${n2ip(t.m)} reachability` : t.k === 'sla' ? `ip sla ${t.n} ${t.what}` : 'list boolean ' + t.op}`, ...(t.obj || []).map(x => ` object ${x.n}${x.not ? ' not' : ''}`), ...(t.dd || t.du ? [` delay${t.dd ? ' down ' + t.dd : ''}${t.du ? ' up ' + t.du : ''}`] : []));
  for (const [v, x] of Object.entries(d.vlans)) if (+v !== 1) b('vlan ' + v, ...(x.name ? [' name ' + x.name] : []), ...(x.rspan ? [' remote-span'] : [])); for (const i of Object.keys(d.ifs).filter(n => !/^Nu/.test(n)).sort(ifSort)) b(runIf(L, d, i));
  if (d.ospf) b('router ospf ' + d.ospf.pid, ...(d.ospf.rid != null ? [' router-id ' + n2ip(d.ospf.rid)] : []), ...d.ospf.passive.map(n => ' passive-interface ' + longIf(n)), ...d.ospf.nets.map(x => ` network ${n2ip(x.p)} ${n2ip(x.w)} area ${x.a}`)); b(...d.routes.map(r => `ip route ${n2ip(r.p)} ${n2ip(r.m)}${r.ifn ? ' ' + longIf(r.ifn) : ''}${r.nh != null ? ' ' + n2ip(r.nh) : ''}${r.ad !== 1 ? ' ' + r.ad : ''}${r.track != null ? ' track ' + r.track : ''}${r.name ? ' name ' + r.name : ''}`));
  for (const [k, a] of Object.entries(d.acl)) b(`ip access-list ${a.std ? 'standard' : 'extended'} ${k}`, ...a.ent.map(e => ` ${e.seq} ${aceTxt(e, a.std)}`));
  for (const [k, x] of Object.entries(d.sla)) { const w = x.src ? ' source-interface ' + longIf(x.src) : x.sip != null ? ' source-ip ' + n2ip(x.sip) : ''; b(`ip sla ${k}`, ...(x.type ? [` ${x.type === 'http' ? `http get http://${n2ip(x.dst)}` : `${x.type} ${n2ip(x.dst)}${x.port ? ' ' + x.port : ''}`}${w}${x.codec ? ' codec ' + x.codec : ''}${x.ctl === false ? ' control disable' : ''}`] : []), ...(x.tos ? ['  tos ' + x.tos] : []), ...(x.tag ? ['  tag ' + x.tag] : []), ...(x.thr !== 5000 ? ['  threshold ' + x.thr] : []), ...(x.tmo !== 5000 ? ['  timeout ' + x.tmo] : []), ...(x.freq !== 60 ? ['  frequency ' + x.freq] : []), ...(x.run ? [`ip sla schedule ${k} life forever start-time now`] : []), ...(d.react[k] ? [`ip sla reaction-configuration ${k} react ${d.react[k].what} threshold-type ${d.react[k].th} action-type trapOnly`] : [])); } b(...(d.slaLog ? ['ip sla logging traps'] : []), ...(d.resp ? ['ip sla responder'] : []));
  b(...(g.fac !== 'local7' ? ['logging facility ' + g.fac] : []), ...(g.trap == null ? ['no logging trap'] : g.trap !== 6 ? ['logging trap ' + lvN(g.trap)] : []), ...(g.orig ? ['logging origin-id ' + g.orig] : []), ...(g.src ? ['logging source-interface ' + longIf(g.src)] : []), ...g.hosts.map(h => `logging host ${n2ip(h.ip)}${h.tr || h.port ? ` transport ${h.tr || 'udp'} port ${h.port || 514}` : ''}`));
  b(...Object.entries(s.groups).map(([n, x]) => `snmp-server group ${n} v3 ${x.lvl}${x.read ? ' read ' + x.read : ''}${x.write ? ' write ' + x.write : ''}${x.acl ? ' access ' + x.acl : ''}`), ...Object.entries(s.views).filter(([n]) => n !== 'v1default').flatMap(([n, v]) => v.map(e => `snmp-server view ${n} ${e.o} ${e.inc ? 'included' : 'excluded'}`)), ...Object.entries(s.comm).map(([n, x]) => `snmp-server community ${n}${x.view ? ' view ' + x.view : ''} ${x.rw ? 'RW' : 'RO'}${x.acl ? ' ' + x.acl : ''}`), ...(s.src ? ['snmp-server trap-source ' + longIf(s.src)] : []), ...(s.persist ? ['snmp-server ifindex persist'] : []), ...(s.loc ? ['snmp-server location ' + s.loc] : []), ...(s.con ? ['snmp-server contact ' + s.con] : []), ...s.traps.map(t => 'snmp-server enable traps ' + t), ...s.hosts.map(h => `snmp-server host ${n2ip(h.ip)} ${h.inf ? 'informs ' : ''}version ${h.ver}${h.ver === '3' ? ' ' + h.lvl : ''} ${h.name}`));
  for (const [n, x] of Object.entries(d.span)) { if (/^erspan/.test(x.type)) { const so = x.type === 'erspan-source', S = x.src.map(y => ` source ${y.k === 'if' ? 'interface ' + y.v : 'vlan ' + y.v}${y.dir !== 'both' ? ' ' + y.dir : ''}`), E = [...(x.er.id != null ? ['  erspan-id ' + x.er.id] : []), ...(x.er.ip != null ? ['  ip address ' + n2ip(x.er.ip)] : []), ...(x.er.org != null ? ['  origin ip address ' + n2ip(x.er.org)] : []), ...(x.er.mtu ? ['  mtu ' + x.er.mtu] : [])]; b(`monitor session ${n} type ${x.type}`, ...(x.shut ? [] : [' no shutdown']), ...(so ? [...S, ...(x.filter.length ? [' filter vlan ' + vtxt(x.filter)] : []), ...(E.length ? [' destination', ...E] : [])] : [...(x.dst.ifs || []).map(y => ' destination interface ' + y.i), ...(E.length ? [' source', ...E] : [])])); continue; } b(...x.src.map(y => `monitor session ${n} source ${y.k === 'if' ? 'interface ' + y.v : y.k === 'vlan' ? 'vlan ' + y.v : 'remote vlan ' + y.v}${y.k !== 'remote' && y.dir !== 'both' ? ' ' + y.dir : ''}`), ...(x.filter.length ? [`monitor session ${n} filter vlan ${vtxt(x.filter)}`] : []), ...(x.dst.rem != null ? [`monitor session ${n} destination remote vlan ${x.dst.rem}`] : []), ...(x.dst.ifs || []).map(y => `monitor session ${n} destination interface ${y.i}${y.enc ? ' encapsulation replicate' : ''}${y.ing ? ' ingress untagged vlan ' + y.ing : ''}`)); }
  b(...d.ntp.map(x => 'ntp server ' + n2ip(x))); o.push('end'); return o.join('\n');
}

// ================================================================ lecture seule pour les objectifs, exports
const dryly = (L, f) => { const q = L.dry; L.dry = true; try { return f(); } finally { L.dry = q; } };
const api = {
  D: (L, n) => L.D[n], ifc: (L, d, i) => L.D[d].ifs[i], n2ip, ip2n,
  flow: (L, from, ip, o = {}) => dryly(L, () => flow(L, from, ip2n(ip), Object.assign({}, o, o.src ? { src: ip2n(o.src) } : {}))),
  // « et si… » : applique une panne à une copie, recalcule sans délai, puis évalue
  what: (L, cut, f) => { const M = Object.assign({}, L, { D: clone(L.D), st: clone(L.st), links: clone(L.links), R: {}, ev: [], quiet: true, dry: true, instant: true }); cut(M); compute(M); M.dry = true; return f(M); },
  link: (L, a, b) => L.links.find(k => [k.a.d, k.b.d].sort().join() === [a, b].sort().join()), adj: (L, d, o) => L.c.adj[d].some(x => x.o === o && x.st === 'FULL'),
  got: (L, f) => ((L.D.mon01 || {}).inbox || []).filter(f), traps: (L, f) => ((L.D.mon01 || {}).traps || []).filter(f), caps: (L, h, i) => dryly(L, () => captures(L)).filter(c => c.host === h && (!i || c.i === i)),
  bulk: (L, from, ip, port) => dryly(L, () => tcpBulk(L, from, ip2n(ip), port)).ok,
  via: (L, d, ip) => { const r = lookup(L, L.D[d], ip2n(ip)); return r ? (r.nh != null ? n2ip(r.nh) : r.ifn) : null; }, snmp: (L, q) => dryly(L, () => snmpQ(L, Object.assign({ from: 'mon01', oid: 'sysName.0' }, q, { ip: ip2n(q.ip) }))),
  coll: L => collector(L, 'mon01'), cache: (L, d, m) => cacheOf(L, L.D[d], m), exp: (L, d, x) => expPath(L, L.D[d], L.D[d].fnf.exp[x]), sla: (L, d, n) => L.st.sla[d + '|' + n] || null, trk: (L, d, n) => (L.D[d].trk[n] ? L.st.trk[d + '|' + n].u : null), ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
};
Object.assign(X, { HW, HOSTS, createLab, snapshot, restore, tick, compute, spend, api, emit, trap, ev, flow, tcpBulk, walk, tells, lookup, sends, linkOf, farOf, isPhy, isSpanDst, carries, aclEval, trackUp, mkIf, chatter, dbgFlow, dbgPkt, ptRun, ospfArea, rid, monUse, recOf, PRE, FF, FC, cacheOf, collector, captures, spanReady, rsReach, snmpQ, snmpOn, oidOf, TREE, cpuOf, LVL, FAC, PORTN, portNum,
  hostTime, nowMs, fmtClock, devMs, zone, ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, cidr, normIf, longIf, ifSort, ifMac, natMac, hms, pad, lpad, two, clone, hash, isDev, runCfg, runIf, dryly,
  show: { log: showLog, dbg: showDbg, cond: showCond, ptCond: showPtCond, ptSum: showPtSum, ptPkt: showPtPkt, cpu: showCpu, snmp: showSnmp, snmpUser: showSnmpUser, snmpGroup: showSnmpGroup, snmpHost: showSnmpHost, snmpView: showSnmpView, rec: showRec, exp: showExp, expStat: showExpStat, mon: showMon, cache: showCache, flowIf: showFlowIf, span: showSpan, rspanVl: showRspanVl, vlan: showVlan, trunk: showTrunk, slaCfg: showSlaCfg, slaStat: showSlaStat, slaSum: showSlaSum, slaResp: showSlaResp, track: showTrack, ipBrief: showIpBrief, int: showInt, route: showRoute, nbr: showNbr, ospfIfB: showOspfIfB, ospfIf: showOspfIf, acl: showAcl, version: showVersion } });
})(typeof window !== 'undefined' ? window : globalThis);
