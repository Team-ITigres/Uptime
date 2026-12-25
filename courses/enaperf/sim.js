/* Uptime — cours ENAPERF (ENARSI 4.5 à 4.7) : mesurer et prouver sur IOS XE 17.12, modèle sans DOM.
   L'état persistant (configuration, horloges, journaux, compteurs, contrôleur) vit dans L.D, L.links, L.st et L.cc ;
   compute(L) en dérive L.c : ports, synchronisation NTP, routes, mesures IP SLA, objets suivis, trajet de chaque trafic.
   Un lien porte une qualité par sens et par classe (délai, perte, gigue) : une sonde ne voit que le sens, la classe et le
   chemin qu'elle emprunte. Les collecteurs (mon01, cc01) ne savent que ce qu'ils reçoivent et savent décoder.
   La note de santé et les incidents d'Assurance sont calculés ici ; leur affichage est dans console.js. */
(function (G) {
'use strict';
const X = G.EPF = {};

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
  'rt-bout01': { kind: 'rt', model: 'C8200L-1N-4T', mac: '6c8b.d3f0.3100', sn: 'FGL2633L0B4', ports: RTP },
  'op-a': { kind: 'rt', op: true, model: 'opérateur A', mac: '0011.92aa.0100', sn: '-', ports: RTP },
  'op-b': { kind: 'rt', op: true, model: 'opérateur B', mac: '0011.92bb.0100', sn: '-', ports: RTP },
  'sw-coeur01': { kind: 'sw', model: 'C9300-24T', mac: '7c21.0e4a.c100', sn: 'FOC2540L0C1', ports: SWP },
  'sw-stade01': { kind: 'sw', model: 'C9300-24P', mac: '7c21.0e4b.0100', sn: 'FOC2602L0S1', ports: SWP },
};
const HOSTS = {
  'pc-thomas': { mac: 'f4:a8:0d:31:5e:07', role: 'portable de Thomas', type: 'Workstation' },
  'nas-video': { mac: '00:11:32:9c:04:15', role: 'NAS de la vidéo', type: 'Storage' },
  'web01': { mac: 'bc:24:11:a1:00:80', role: 'serveur web de la billetterie', type: 'Server' },
  'mon01': { mac: 'bc:24:11:a1:00:50', role: 'supervision : NTP, syslog, collecteur de flux', type: 'Server' },
  'cc01': { mac: 'bc:24:11:a1:00:40', role: 'contrôleur Catalyst Center', type: 'Server' },
  'tel-siege': { mac: '00:1b:d4:7a:30:14', role: 'téléphone de la régie, au siège', type: 'IP Phone' },
  'tel-regie': { mac: '00:1b:d4:7a:40:14', role: 'téléphone de la régie, au stade', type: 'IP Phone' },
  'srv-stade01': { mac: 'bc:24:11:b4:00:10', role: 'serveur de billetterie du stade', type: 'Server' },
  'borne-n01': { mac: '00:04:f2:b1:40:01', role: 'borne de contrôle d\'accès', type: 'Kiosk' },
  'caisse-b01': { mac: '00:04:f2:b1:50:01', role: 'caisse de la boutique', type: 'Point of sale' },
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
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, mask: null, agIn: null, agOut: null, l2: false, mode: 'access', vlan: 1, allow: null, mtu: 1500, unr: true, fnf: {}, spd: 'auto', dup: 'auto', apm: false }, o);
const LOG0 = () => ({ on: true, con: 7, mon: 7, buf: 7, size: 102400, trap: 6, hosts: [], src: null, seq: false });
function mkDev(name) {
  const hw = HW[name], d = { kind: hw.kind, op: !!hw.op, name, host: hw.kind === 'sw' ? 'Switch' : 'Router', model: hw.model, mac: hw.mac, sn: hw.sn, ports: hw.ports, ifs: {}, vlans: { 1: { name: 'default' } },
    acl: {}, routes: [], trk: {}, sla: {}, react: {}, grp: {}, resp: { on: false, perm: [] }, slaLog: false, lg: LOG0(), fnf: { rec: {}, exp: {}, mon: {}, smp: {} }, apm: null, tel: {}, ntp: [], ntpm: false, ntpSrc: null,
    clk: { off: 0, tz: 'UTC', h: 0, m: 0, sum: null }, ts: { log: { on: true, msec: true, local: false, tz: false }, debug: { on: true, msec: true, local: false, tz: false } },
    dbg: {}, log: [], nlog: 0, saved: true };
  hw.ports.forEach(p => { d.ifs[p] = mkIf({ shut: hw.kind === 'rt', l2: hw.kind === 'sw' }); });
  if (hw.kind === 'sw') d.ifs.Vl1 = mkIf({ shut: true });
  return d;
}
const isDev = d => !!d && d.kind !== 'host';
const devsOf = L => Object.values(L.D).filter(isDev);

// ================================================================ horloges, NTP et horodatage
/* L'heure vraie est celle de mon01. Un équipement sans serveur NTP joignable garde sa dérive (clk.off, en ms) ; un
   équipement synchronisé prend l'heure de SON serveur, avec l'écart éventuel de ce serveur (tm). */
const T0 = Date.UTC(2027, 3, 13, 6, 40, 0); // mardi 13 avril 2027, 8 h 40 à Paris
const TZH = 7200000;
const nowMs = L => (L.t0 == null ? T0 : L.t0) + Math.floor((L.t || 0) * 1000); // L.t0 : net.at fixe l'heure d'ouverture d'une mission
// dernier dimanche du mois, 1 h UTC : bornes de l'heure d'été européenne
const lastSun = (y, m) => { const e = new Date(Date.UTC(y, m + 1, 0, 1)); return e.getTime() - e.getUTCDay() * 86400000; };
function zone(d, ms) {
  if (d.clk.sum) { const y = new Date(ms).getUTCFullYear(); if (ms >= lastSun(y, 2) && ms < lastSun(y, 9)) return { n: d.clk.sum, o: d.clk.h * 60 + d.clk.m + 60 }; }
  return { n: d.clk.tz, o: d.clk.h * 60 + (d.clk.h < 0 ? -d.clk.m : d.clk.m) };
}
function fmtClock(d, ms) { const z = zone(d, ms), t = new Date(ms + z.o * 60000); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.${String(t.getUTCMilliseconds()).padStart(3, '0')} ${z.n} ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; }
const devMs = (L, d) => nowMs(L) + clockOff(L, d);
const ntpPeer = (L, d) => ((L.c && L.c.ntp && L.c.ntp[d.name]) || []).find(x => x.sel) || null;
const clockOff = (L, d) => { const p = ntpPeer(L, d); return p ? p.off : d.clk.off; };
const synced = (L, d) => !!ntpPeer(L, d) || d.ntpm;
// associations NTP d'un équipement : chaque serveur est interrogé pour de vrai, aller et retour, sur UDP 123
function ntpAssoc(L, d) {
  const src = d.ntpSrc && d.ifs[d.ntpSrc] ? d.ifs[d.ntpSrc].ip : null; let sel = false;
  const o = d.ntp.map(s => { const f = flow(L, d.name, s.ip, { pr: 'udp', sp: 123, dp: 123, src, len: 76, open: true }), T = L.D[f.at], up = f.ok && (isDev(T) ? T.ntpm : (T.svc || []).includes('udp/123')); return { ip: s.ip, pref: s.pref, ok: up, off: up ? (isDev(T) ? T.clk.off : T.tm || 0) : 0, st: up ? 3 : 16, rtt: f.rtt || 0 }; });
  for (const x of o.slice().sort((a, b) => (b.pref ? 1 : 0) - (a.pref ? 1 : 0))) if (x.ok && !sel) { x.sel = true; sel = true; } return o;
}
function stamp(L, d, kind) {
  if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++;
  const f = d.ts[kind], no = d.lg.seq ? String(++d.nlog).padStart(6, '0') + ': ' : (d.nlog++, ''); if (!f.on) return no;
  const ms = devMs(L, d) + 12 + L.sn * 7, z = f.local ? zone(d, ms) : { n: 'UTC', o: 0 }, t = new Date(ms + z.o * 60000);
  return `${no}${synced(L, d) ? '' : '*'}${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${f.msec ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}${f.tz ? ' ' + z.n : ''}: `;
}
const sysTime = ms => { const t = new Date(ms + TZH); return `${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}`; };
const hostTime = L => sysTime(nowMs(L));
const isoTime = ms => new Date(ms + TZH).toISOString().replace('T', ' ').replace('Z', '');
const LVL = ['emergencies', 'alerts', 'critical', 'errors', 'warnings', 'notifications', 'informational', 'debugging'];

/* Un message : gravité lue dans %FACILITE-n-MNEMONIQUE (7 pour un debug). Chaque destination a son propre seuil :
   tampon, terminal (si « terminal monitor » est actif) et serveurs syslog, joints pour de vrai par le réseau. */
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!isDev(d) || d.op || L.boot || L.dry) return; const m = line.match(/^%[A-Z0-9_]+-(\d)-/), sev = dbg ? 7 : m ? +m[1] : 6, g = d.lg, s = stamp(L, d, dbg ? 'debug' : 'log') + line; if (!g.on) return;
  if (g.buf != null && sev <= g.buf) { d.log.push(s); if (d.log.length > 100) d.log.shift(); }
  const r = L.R[dn]; if (!L.quiet && r && r.mon && g.mon != null && sev <= g.mon) r.out.push(s);
  if (g.trap != null && sev <= g.trap) for (const h of g.hosts) {
    const src = g.src && d.ifs[g.src] ? d.ifs[g.src].ip : null, f = L.c && L.c.rt ? walk(L, dn, { pr: 'udp', dp: 514, d: h.ip, s: src }) : { ok: false }, T = L.D[f.at];
    if (f.ok && T && T.inbox) { h.n = (h.n || 0) + 1; T.inbox.push({ at: L.t, t: hostTime(L), src: n2ip(f.p.s), sev, d: dn, m: s, x: line }); if (T.inbox.length > 80) T.inbox.shift(); }
  }
}
const ev = (L, k, o) => { if (L.boot || L.dry) return; L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 400) L.ev.shift(); };

// ================================================================ création, sauvegarde, reprise
/* spec.net = { devs: [...], hosts: { nom: { ip: 'a.b.c.d/n', gw, svc: ['tcp/443'], tm, nic, col, off } },
     links: [['équipement:interface', 'équipement:interface', { delay, loss, jit, dead, bw, q: { ab: { be, ef }, ba: {…} } }]],
     cfg: { équipement: 'commandes IOS' }, run: { équipement: 'commandes privilégiées' }, clk: { équipement: dérive en ms },
     traffic: [{ from, to, pr, sp, dp, pps, len, tos, app, back: [pps, len] }], age, at (heure d'ouverture, en ms UTC), cc: { inv: { équipement: { site, role } } } } */
function createLab(spec) {
  const net = spec.net || {}, L = { D: {}, R: {}, ev: [], t: 0, st: { up: {}, trk: {}, sla: {}, fnf: {}, fx: {}, err: {}, iss: {} }, links: [], traffic: clone(net.traffic || []), quiet: true, boot: true, c: null, t0: net.at == null ? T0 : net.at - (net.age || 7200) * 1000, spec: { id: spec.id, view: spec.view, consoles: spec.consoles || [] }, cc: null };
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = h.ip ? cidr(h.ip) : { ip: null, m: 0 }; L.D[n] = Object.assign({ kind: 'host', name: n, mac: HOSTS[n].mac, role: HOSTS[n].role, svc: [] }, clone(h), { ip: a.ip, mask: a.m, gw: h.gw ? ip2n(h.gw) : null }, /^(mon01|cc01)$/.test(n) ? { inbox: [] } : {}); }
  if (net.cc) L.cc = Object.assign({ inv: {}, hide: {}, closed: [], runs: [], audit: [], pri: {}, off: {}, kpi: {} }, clone(net.cc));
  const end = s => { const [d, i] = s.split(':'); return { d, i: i || 'eth0' }; };
  L.links = (net.links || []).map(([a, b, o]) => Object.assign({ a: end(a), b: end(b), delay: 0.3, loss: 0, jit: 0, dead: false, cut: false }, clone(o || {})));
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg); for (const [n, o] of Object.entries(net.clk || {})) L.D[n].clk.off = o;
  compute(L); for (const [n, r] of Object.entries(net.run || {})) { const S = X.iosSession(L, n); S.mode = 'priv'; r.split('\n').forEach(l => X.iosExec(S, l.trim())); }
  L.t = 1; compute(L); L.t = net.age || 7200; compute(L);
  for (const d of devsOf(L)) { d.saved = true; d.start = runCfg(L, d.name); for (const n of Object.keys(d.ifs)) for (const k of Object.keys(d.ifs[n].fnf)) L.st.fnf[d.name + '|' + n + '|' + k] = 0; for (const n of Object.keys(d.fnf.exp)) L.st.fx[d.name + '|' + n] = 0; }
  for (const r of Object.values(L.R)) { r.out.length = 0; r.mon = false; }
  L.boot = false; for (const [n, l] of net.intro || []) emit(L, n, l); L.quiet = false; L.ev = []; return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, links: L.links, ev: L.ev, t: L.t, st: L.st, cc: L.cc, ui: L.ui }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L; L.D = s.D; L.links = s.links || L.links; L.ev = s.ev || []; L.t = s.t || 0; L.st = s.st; L.cc = s.cc || L.cc; if (s.ui) L.ui = s.ui;
  L.dry = true; compute(L); L.dry = false; for (const r of Object.values(L.R)) r.out.length = 0; return L;
}

// ================================================================ niveau 1 : négociation, erreurs ; niveau 2 : VLAN, diffusion
const linkOf = (L, d, i) => L.links.find(k => (k.a.d === d && k.a.i === i) || (k.b.d === d && k.b.i === i)) || null;
const farOf = (k, d, i) => k.a.d === d && k.a.i === i ? k.b : k.a;
const isPhy = i => /^(Gi|Te)/.test(i);
/* vitesse et duplex de chaque bout. Un bout réglé à la main ne négocie plus : l'autre, resté en automatique, reconnaît
   la vitesse (détection parallèle) mais pas le duplex, et se rabat sur half. */
const nicOf = (L, e) => { const o = L.D[e.d]; if (!isDev(o)) { const n = o.nic || 'auto'; return n === 'auto' ? { s: 'auto', d: 'auto' } : { s: n.split('/')[0], d: n.split('/')[1] }; } const i = o.ifs[e.i]; return { s: i.spd, d: i.dup }; };
function phy(L, k) {
  const A = nicOf(L, k.a), B = nicOf(L, k.b), top = /^Te/.test(k.a.i) && /^Te/.test(k.b.i) ? '10000' : '1000', auto = x => x.s === 'auto', res = (x, y) => auto(x) ? (auto(y) ? { s: top, d: 'full', a: true } : { s: y.s, d: y.s === '1000' ? 'full' : 'half', a: true }) : { s: x.s, d: x.d === 'auto' ? 'full' : x.d };
  const a = res(A, B), b = res(B, A); return { a, b, down: a.s !== b.s, bad: a.s === b.s && a.d !== b.d };
}
const allows = (i, v) => i.allow == null || i.allow.includes(v);
const carries = (d, n, v) => { const i = d.ifs[n]; return !!i && i.l2 && !!d.vlans[v] && (i.mode === 'trunk' ? allows(i, v) : i.vlan === v); };
function phyUp(L, dn, n) {
  const d = L.D[dn]; if (isDev(d) && (!d.ifs[n] || d.ifs[n].shut)) return false; const k = linkOf(L, dn, n); if (!k || k.cut || phy(L, k).down) return false;
  const f = farOf(k, dn, n), o = L.D[f.d]; return !!o && (!isDev(o) ? !o.off : !!o.ifs[f.i] && !o.ifs[f.i].shut);
}
function ifUp(L, dn, n) {
  const d = L.D[dn], i = d.ifs[n]; if (!i || i.shut) return false; if (/^Lo/.test(n)) return true; if (/^Nu/.test(n)) return true;
  if (/^Vl/.test(n)) { const v = +n.slice(2); return !!d.vlans[v] && d.ports.some(p => carries(d, p, v) && phyUp(L, dn, p)); }
  return phyUp(L, dn, n);
}
const ifState = (L, dn, n) => { const d = L.D[dn], i = d.ifs[n]; if (i.shut) return ['administratively down', 'down']; return ifUp(L, dn, n) ? ['up', 'up'] : /^Vl/.test(n) ? ['up', 'down'] : ['down', 'down']; };
// qualité d'un lien pour un paquet : par sens, puis par classe (EF ou le reste) ; un duplex désaccordé perd des trames
const isEF = tos => (tos >> 2) >= 40 && (tos >> 2) < 48;
function qual(L, k, me, tos) {
  const s = k.q && k.q[k.a === me ? 'ab' : 'ba'], q = s ? (isEF(tos || 0) && s.ef) || s.be : null, o = q ? { delay: q[0], loss: q[1], jit: q[2] } : { delay: k.delay, loss: k.loss, jit: k.jit || 0 };
  return phy(L, k).bad ? { delay: o.delay + 6, loss: 1 - (1 - o.loss) * 0.94, jit: o.jit + 9 } : o;
}
/* Diffuse une trame depuis une interface de niveau 3 (ou un VLAN) et rend toutes les arrivées possibles :
   { d, i, ev: [{ d, i, dir }], delay, loss, jit, dead }. */
function sends(L, d0, if0, tos) {
  const out = [], seen = new Set(); const vl = /^Vl/.test(if0) ? +if0.slice(2) : null;
  const tx = (dn, n, v, s) => {
    if (!phyUp(L, dn, n)) return; const k = linkOf(L, dn, n), f = farOf(k, dn, n), me = L.D[dn], o = L.D[f.d], i = isDev(me) ? me.ifs[n] : null, tag = i && i.l2 && i.mode === 'trunk' && v !== 1 ? v : null, q = qual(L, k, k.a === f ? k.b : k.a, tos);
    const z = { delay: s.delay + q.delay, loss: 1 - (1 - s.loss) * (1 - q.loss), jit: s.jit + q.jit, dead: s.dead || k.dead, ev: s.ev.concat({ d: dn, i: n, dir: 'tx' }, { d: f.d, i: f.i, dir: 'rx' }) };
    if (!isDev(o)) { if (tag == null) out.push(Object.assign({ d: f.d, i: f.i }, z)); return; }
    const p = o.ifs[f.i]; if (!p.l2) { if (tag == null) out.push(Object.assign({ d: f.d, i: f.i }, z)); return; }
    const w = p.mode === 'trunk' ? (tag == null ? 1 : tag) : tag == null ? p.vlan : null; if (w == null || !o.vlans[w] || (p.mode === 'trunk' && !allows(p, w))) return;
    sw(f.d, w, f.i, z);
  };
  const sw = (dn, v, from, s) => {
    if (seen.has(dn + '|' + v)) return; seen.add(dn + '|' + v); const d = L.D[dn], svi = d.ifs['Vl' + v]; if (svi && !svi.shut && from) out.push(Object.assign({ d: dn, i: 'Vl' + v }, s));
    for (const p of d.ports) if (p !== from && carries(d, p, v)) tx(dn, p, v, s);
  };
  const z0 = { ev: [], delay: 0, loss: 0, jit: 0, dead: false }; if (vl != null) sw(d0, vl, null, z0); else tx(d0, if0, null, z0); return out;
}
const owns = (L, a, ip) => { const o = L.D[a.d]; return !isDev(o) ? a.i === 'eth0' && o.ip === ip && !o.off : o.ifs[a.i].ip === ip; };

// ================================================================ listes d'accès
const PORTN = { www: 80, domain: 53, ntp: 123, smtp: 25, telnet: 23, syslog: 514, snmp: 161, snmptrap: 162, tacacs: 49 };
const portNum = p => PORTN[p] != null ? PORTN[p] : +p;
const wcOk = (ip, a) => a === 'any' || ((ip ^ a[0]) & ~a[1]) === 0;
function aceHit(e, p, std) {
  if (e.rem != null) return false; if (std) return wcOk(p.s, e.s); if (e.pr !== 'ip' && e.pr !== p.pr) return false; if (e.ic && e.ic !== p.ic) return false;
  return wcOk(p.s, e.s) && wcOk(p.d, e.d) && (e.sp == null || +p.sp === portNum(e.sp)) && (e.dp == null || (e.dp2 != null ? +p.dp >= portNum(e.dp) && +p.dp <= portNum(e.dp2) : +p.dp === portNum(e.dp)));
}
// renvoie true (permit), false (deny, explicite ou implicite) ou null (liste absente)
function aclEval(d, name, p, count) {
  const a = d.acl[name]; if (!a || !a.ent.some(e => e.rem == null)) return null;
  for (const e of a.ent) if (aceHit(e, p, a.std)) { if (count) e.hits = (e.hits || 0) + +count; return e.act === 'permit'; }
  return false;
}
const agOk = (d, name, p, count) => !name || aclEval(d, name, p, count) !== false;

// ================================================================ routage
function trackUp(L, d, n) { const s = L.st.trk[d.name + '|' + n]; return !d.trk[n] || !s ? true : s.u; }
function routesOf(L, d) {
  const con = []; for (const [n, i] of Object.entries(d.ifs)) if (i.ip != null && L.c.up[d.name + '|' + n]) con.push({ code: 'C', p: netOf(i.ip, i.mask), m: i.mask, ifn: n, nh: null, ad: 0, met: 0 }, ...(i.mask === 0xffffffff ? [] : [{ code: 'L', p: i.ip, m: 0xffffffff, ifn: n, nh: null, ad: 0, met: 0 }]));
  const best = {}, put = r => { const k = r.p + '/' + r.m; if (!best[k] || r.ad < best[k].ad) best[k] = r; };
  for (const r of d.routes) { if (r.track != null && !trackUp(L, d, r.track)) continue; let ifn = r.ifn; if (ifn && ifn !== 'Nu0' && !L.c.up[d.name + '|' + ifn]) continue; if (!ifn) { const c = con.find(x => x.code === 'C' && same(x.p, r.nh, x.m)); if (!c) continue; ifn = c.ifn; } put({ code: 'S', p: r.p, m: r.m, ifn, nh: r.nh, ad: r.ad, met: 0, trk: r.track }); }
  for (const c of con) delete best[c.p + '/' + c.m]; return con.concat(Object.values(best));
}
function lookup(L, d, dst) { let b = null; for (const r of L.c.rt[d.name] || []) if (netOf(dst, r.m) === r.p && (!b || lenOf(r.m) > lenOf(b.m))) b = r; return b; }

// ================================================================ acheminement paquet par paquet
/* p = { pr, s, sp, d, dp, ic, len, df, tos }. Rend le trajet : hops (adresses d'entrée des routeurs), evs (trames vues
   par chaque port), l3 (interfaces d'entrée et de sortie des routeurs, pour NetFlow), délai, survie (keep) et gigue du
   seul sens parcouru, et la raison d'un échec. */
function walk(L, from, p0) {
  const p = Object.assign({ pr: 'icmp', len: 100, tos: 0 }, p0), hops = [], evs = [], l3 = []; let at = from, inIf = null, delay = 0, keep = 1, jit = 0;
  const R = x => Object.assign({ at, p, hops, evs, l3, delay, keep, jit, inIf }, x), bad = (why, x) => R(Object.assign({ ok: false, why }, x));
  if (p.s == null) { const d = L.D[from]; if (!isDev(d)) p.s = d.ip; else { const r = lookup(L, d, p.d); if (!r) return bad('noroute'); p.s = r.ifn === 'Nu0' ? 0 : d.ifs[r.ifn].ip; } }
  const send = (n, nh) => { const a = sends(L, at, n, p.tos).find(z => owns(L, z, nh)); if (!a) return 'noarp'; evs.push(...a.ev); delay += a.delay; keep *= 1 - a.loss; jit += a.jit; if (a.dead) return 'lost'; at = a.d; inIf = a.i; return null; };
  for (let n = 0; n < 30; n++) {
    const d = L.D[at];
    if (!isDev(d)) {
      if (d.ip === p.d) return R({ ok: true }); if (n) return bad('nohost'); const nh = same(d.ip, p.d, d.mask) ? p.d : d.gw; if (nh == null) return bad('nogw'); const f = send('eth0', nh); if (f) return bad(f); continue;
    }
    const i = inIf ? d.ifs[inIf] : null;
    if (i) { hops.push({ d: at, i: inIf, ip: i.ip }); if (i.agIn && !agOk(d, i.agIn, p, L.dry ? 0 : L.mul || 1)) return bad('acl', { acl: i.agIn, dir: 'in' }); }
    if (Object.entries(d.ifs).some(([k, z]) => z.ip === p.d && L.c.up[at + '|' + k])) { l3.push({ d: at, in: inIf, out: null }); return R({ ok: true, local: true }); }
    const r = lookup(L, d, p.d); l3.push({ d: at, in: inIf, out: r ? r.ifn : null }); if (!r) return bad('noroute'); if (r.ifn === 'Nu0') return bad('null');
    const o = d.ifs[r.ifn]; if (i && o.agOut && !agOk(d, o.agOut, p, L.dry ? 0 : L.mul || 1)) return bad('acl', { acl: o.agOut, dir: 'out' }); if (p.df && p.len > o.mtu) return bad('mtu', { mtu: o.mtu, oif: r.ifn });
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
  const pr = o.pr || 'icmp', sp = o.sp || (pr === 'icmp' ? null : 49152 + hash(from + dst + (o.dp || '')) % 9000), a = walk(L, from, { pr, sp, dp: o.dp, d: dst, s: o.src == null ? null : o.src, ic: pr === 'icmp' ? 'echo' : null, len: o.len, df: o.df, tos: o.tos || 0 });
  if (!a.ok) { const t = tells(L, a, from); return Object.assign(a, { way: 'aller', told: t, code: !t ? '.' : a.why === 'mtu' ? 'M' : a.why === 'ttl' ? '&' : 'U' }); }
  const T = L.D[a.at]; if (!o.open && (pr === 'tcp' || pr === 'udp')) { const open = !isDev(T) ? (T.svc || []).includes(pr + '/' + o.dp) : pr === 'tcp' && o.dp === 22; if (!open) return Object.assign(a, { ok: false, way: 'aller', why: 'closed', code: 'U' }); }
  const b = walk(L, a.at, { pr, s: a.p.d, sp: o.dp, d: a.p.s, dp: sp, ic: pr === 'icmp' ? 'echo-reply' : null, len: o.len, tos: o.tos || 0 });
  const x = { hops: a.hops, at: a.at, p: a.p, rtt: a.delay + b.delay, keep: a.keep * b.keep, back: b, a }; return !b.ok || b.at !== from ? Object.assign(x, { ok: false, way: 'retour', why: b.why || 'mismatch', acl: b.acl, where: b.at, code: '.' }) : Object.assign(x, { ok: true, code: '!' });
}

// ================================================================ IP SLA : contrôle, mesure, voix
/* udp-jitter, udp-echo et tcp-connect préviennent d'abord le partenaire sur UDP 1967 (protocole de contrôle). Sans accord,
   « No connection ». Avec « control disable », la sonde part directement vers le port. */
const NEEDC = { 'udp-jitter': 1, 'udp-echo': 1, 'tcp-connect': 1 };
const nz = (k, m) => (hash(k) % 1000) / 1000 * m;
const lossN = (k, n, keep) => { const p = 1 - keep; if (p <= 0) return 0; const e = n * p * (0.85 + nz(k, 0.3)); return n >= 50 ? Math.max(1, Math.round(e)) : Math.floor(e + (nz(k + 'x', 1) < e % 1 ? 1 : 0) * (n >= 20 ? 1 : 0)); };
// ICPIF : pénalité de délai (table Cisco) + pénalité de perte selon le codec ; MOS par le modèle E (UIT-T G.107)
const lin = (T, x) => { let i = 1; while (i < T.length - 1 && T[i][0] < x) i++; const [a, b] = [T[i - 1], T[i]]; return x <= T[0][0] ? T[0][1] : b[1] === a[1] ? a[1] : a[1] + (Math.min(x, b[0]) - a[0]) / (b[0] - a[0]) * (b[1] - a[1]); };
const IDD = [[0, 0], [50, 1], [100, 2], [150, 4], [200, 7], [250, 10], [275, 15], [350, 20], [425, 30], [600, 40]], IEL = { g711: [[0, 0], [2, 12], [4, 22], [6, 28], [8, 32], [20, 55]], g729: [[0, 11], [2, 20], [4, 30], [6, 38], [8, 42], [20, 62]] };
function voice(codec, owd, lossPct) { const i = Math.round(lin(IDD, owd) + lin(IEL[/729/.test(codec) ? 'g729' : 'g711'], lossPct)), r = Math.max(0, 91.4 - i), m = 1 + 0.035 * r + r * (r - 60) * (100 - r) * 7e-6; return { icpif: Math.max(1, i), mos: Math.min(4.34, Math.max(1, m)) }; }
const pktN = s => s.codec ? s.num || 1000 : s.num || 10;
function slaRun(L, d, n, s) {
  if (!s.run || !s.type) return { rc: 'Unknown' }; const src = s.src && d.ifs[s.src] ? d.ifs[s.src].ip : s.sip, k = d.name + n + Math.floor(L.t / Math.max(5, s.freq)), dst = s.dst, len = 28 + (s.size || (s.type === 'udp-jitter' ? 32 : 28));
  if (s.src && !L.c.up[d.name + '|' + s.src]) return { rc: 'Timeout' };
  const done = (rtt, x) => { const v = Math.max(1, Math.round(rtt + nz(k, 0.9))); return v > s.tmo ? { rc: 'Timeout' } : Object.assign({ rc: v > s.thr ? 'Over threshold' : 'OK', rtt: v }, x); };
  if (NEEDC[s.type] && s.ctl !== false) { const c = flow(L, d.name, dst, { pr: 'udp', dp: 1967, src, tos: s.tos, len: 80, open: true }), T = c.ok && L.D[c.at]; if (!T || !isDev(T) || !T.resp.on) return { rc: 'No connection', why: c.ok ? 'resp' : 'path' }; }
  if (s.type === 'icmp-echo' || s.type === 'icmp-jitter') { const r = flow(L, d.name, dst, { src, tos: s.tos, len }); return r.ok ? done(r.rtt, s.type === 'icmp-jitter' ? jit(r) : {}) : { rc: 'Timeout' }; }
  if (s.type === 'tcp-connect' || s.type === 'http') { const p = s.port || 80, r = flow(L, d.name, dst, { pr: 'tcp', dp: p, src, tos: s.tos, len: 60, open: isDev(L.D[(walk(L, d.name, { pr: 'tcp', dp: p, d: dst, s: src }) || {}).at] || {}) && s.ctl !== false }); return r.ok ? done(r.rtt * (s.type === 'http' ? 2.2 : 1)) : { rc: r.why === 'closed' ? (s.type === 'http' ? 'HTTP Error' : 'No connection') : 'Timeout' }; }
  const r = flow(L, d.name, dst, { pr: 'udp', dp: s.port, src, tos: s.tos, len, open: true }), T = L.D[r.at]; if (!r.ok || !isDev(T) || (s.ctl === false && !T.resp.perm.some(x => x.port === s.port))) return { rc: 'Timeout' };
  return done(r.rtt, s.type === 'udp-jitter' ? jit(r, T) : {});
  function jit(r, T) {
    const N = pktN(s), sd = r.a, ds = r.back, lsd = lossN(k + 's', N, sd.keep), lds = lossN(k + 'd', N - lsd, ds.keep), got = Math.max(0, N - lsd - lds), jS = Math.round(sd.jit + nz(k + 'j', 0.8)), jD = Math.round(ds.jit + nz(k + 'i', 0.8)), o = { N, got, lsd, lds, jS, jD, jSx: Math.round(sd.jit * 2.6 + 1 + nz(k, 1)), jDx: Math.round(ds.jit * 2.6 + 1 + nz(k, 1)), owN: 0, oS: 0, oD: 0, spread: Math.round((sd.jit + ds.jit) * 1.5) };
    if (!got) return Object.assign(o, { dead: true }); if (T && synced(L, d) && synced(L, T)) { const e = clockOff(L, T) - clockOff(L, d), a = sd.delay + e, b = ds.delay - e; if (a > 0 && b > 0) Object.assign(o, { owN: got, oS: Math.max(1, Math.round(a)), oD: Math.max(1, Math.round(b)) }); }
    if (s.codec) Object.assign(o, voice(s.codec, r.rtt / 2 + Math.max(jS, jD), 100 * (lsd + lds) / N)); return o;
  }
}
const slaOk = (r, what) => !!r && (r.rc === 'OK' || (what === 'reachability' && r.rc === 'Over threshold'));

// ================================================================ objets suivis
const trkOpt = { and: 'boolean and', or: 'boolean or', pct: 'threshold percentage', wgt: 'threshold weight' };
function trkRaw(L, d, t, was) {
  if (t.k === 'if') return !!L.c.up[d.name + '|' + t.ifn] && (t.what !== 'ip' || d.ifs[t.ifn].ip != null); if (t.k === 'route') return L.c.rt[d.name].some(x => x.p === t.p && x.m === t.m);
  if (t.k === 'sla') return slaOk(L.c.sla[d.name + '|' + t.n], t.what); const v = t.obj.map(o => { const u = d.trk[o.n] ? trackUp(L, d, o.n) : false; return o.not ? !u : u; }); if (!v.length) return false;
  if (t.op === 'and') return v.every(Boolean); if (t.op === 'or') return v.some(Boolean); const x = trkSum(L, d, t); if (t.up == null) return false; return x >= t.up ? true : x <= (t.dn == null ? t.up - 1 : t.dn) ? false : !!was;
}
const trkSum = (L, d, t) => { const u = t.obj.filter(o => d.trk[o.n] && trackUp(L, d, o.n)); return t.op === 'wgt' ? u.reduce((a, o) => a + (o.w || 10), 0) : t.obj.length ? Math.round(100 * u.length / t.obj.length) : 0; };
const trkName = t => t.k === 'if' ? `interface ${t.ifn} ${t.what === 'ip' ? 'ip routing' : 'line-protocol'}` : t.k === 'route' ? `ip route ${n2ip(t.p)}/${lenOf(t.m)} reachability` : t.k === 'sla' ? `ip sla ${t.n} ${t.what}` : 'list ' + trkOpt[t.op];

// ================================================================ boucle de calcul
function compute(L) {
  const c = L.c = { up: {}, rt: {}, sla: {}, ntp: {}, flap: false }, D = devsOf(L);
  for (const d of D) for (const n of Object.keys(d.ifs)) {
    const k = d.name + '|' + n, u = c.up[k] = ifUp(L, d.name, n), was = L.st.up[k]; L.st.up[k] = { u, t: was && was.u === u ? was.t : L.t };
    if (!was || was.u === u || L.boot) continue; (c.chg = c.chg || []).push([d, n, u]);
  }
  for (const d of D) c.rt[d.name] = []; const step = () => { for (const d of D) c.rt[d.name] = routesOf(L, d); }; step();
  const dryRun = f => { const q = L.dry; L.dry = true; try { f(); } finally { L.dry = q; } };
  dryRun(() => { for (const d of D) c.ntp[d.name] = ntpAssoc(L, d); });
  let old = null; const seen = [];
  for (let r = 0; r < 8; r++) {
    dryRun(() => { for (const d of D) for (const [n, s] of Object.entries(d.sla)) c.sla[d.name + '|' + n] = slaRun(L, d, n, s); });
    let mv = false; for (const d of D) for (const [n, t] of Object.entries(d.trk)) {
      const k = d.name + '|' + n, s = L.st.trk[k], raw = trkRaw(L, d, t, s && s.u); if (!s) { L.st.trk[k] = { u: raw, since: L.t, n: 1, pend: null }; mv = true; continue; } if (s.u === raw) { s.pend = null; continue; }
      const w = raw ? t.du || 0 : t.dd || 0; if (w && !L.instant && !L.boot) { if (s.pend == null) s.pend = L.t; if (L.t - s.pend < w) continue; }
      if (r < 4) emit(L, d.name, `%TRACK-6-STATE: ${n} ${trkName(t)} ${s.u ? 'Up' : 'Down'} -> ${raw ? 'Up' : 'Down'}`); Object.assign(s, { u: raw, since: L.t, n: s.n + 1, pend: null }); mv = true;
    }
    step(); if (!mv) break; const sig = JSON.stringify(Object.values(L.st.trk).map(s => s.u)); if (seen.includes(sig) && sig !== old) c.flap = true; seen.push(sig); old = sig;
  }
  dryRun(() => { for (const d of D) c.ntp[d.name] = ntpAssoc(L, d); for (const d of D) for (const [n, s] of Object.entries(d.sla)) c.sla[d.name + '|' + n] = slaRun(L, d, n, s); });
  for (const [d, n, u] of c.chg || []) {
    const a = d.ifs[n].shut, l = longIf(n); if (!/^(Vl|Lo)/.test(n)) emit(L, d.name, a ? `%LINK-5-CHANGED: Interface ${l}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${l}, changed state to ${u ? 'up' : 'down'}`);
    emit(L, d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${l}, changed state to ${u ? 'up' : 'down'}`);
  }
  for (const d of D) for (const [n, s] of Object.entries(d.sla)) slaStat(L, d, n, s);
  dryRun(() => { c.tr = L.traffic.flatMap((f, k) => {
    const S = L.D[f.from], T = L.D[f.to], icmp = f.pr === 'icmp', sp = icmp ? 0 : f.sp || 49152 + hash(f.from + f.to + f.dp) % 9000, pr = f.pr || 'tcp', a = walk(L, f.from, { pr, sp, dp: icmp ? 2048 : f.dp, d: T.ip, s: S.ip, ic: icmp ? 'echo' : null, len: f.len, tos: f.tos || 0 }), o = [{ f, k, w: a, pps: f.pps || 10, len: f.len || 400, tos: f.tos || 0 }];
    if (a.ok && f.back) o.push({ f, k, rev: true, w: walk(L, f.to, { pr, sp: icmp ? 0 : f.dp, dp: sp, d: S.ip, s: T.ip, ic: icmp ? 'echo-reply' : null, len: f.back[1], tos: f.tos || 0 }), pps: f.back[0], len: f.back[1], tos: f.tos || 0 }); return o;
  }); });
  // erreurs d'interface : un duplex désaccordé en produit tant qu'il dure
  const dt = Math.min(7200, Math.max(0, L.t - (L.st.errT == null ? L.t : L.st.errT))); L.st.errT = L.t; for (const k of L.links) { const q = phy(L, k); if (!q.bad || k.cut) continue; for (const [e, x] of [[k.a, q.a], [k.b, q.b]]) { const y = L.st.err[e.d + '|' + e.i] ||= { crc: 0, col: 0 }; if (x.d === 'full') y.crc += dt * 0.9; else y.col += dt * 0.7; } }
  if (L.cc) ccSync(L); if (!L.dry) aclHits(L);
}
/* Compteurs des listes d'accès : sondes, NTP, exports, télémétrie et trafic repassent pour de vrai dans les listes, autant
   de fois qu'ils l'ont fait depuis le dernier calcul. C'est ce que montre « show access-lists ». */
function aclHits(L) {
  const H = L.st.hit ||= {}, go = (k, every, f, by = 1) => { const n = Math.floor(L.t / every), was = H[k] || 0; if (n <= was) return; H[k] = n; L.mul = (n - was) * by; try { f(); } finally { L.mul = 0; } };
  for (const d of devsOf(L)) {
    const ip = i => i && d.ifs[i] ? d.ifs[i].ip : null; for (const [n, s] of Object.entries(d.sla)) go(d.name + '|sla' + n, s.freq, () => slaRun(L, d, n, s)); for (const s of d.ntp) go(d.name + '|ntp' + s.ip, 64, () => flow(L, d.name, s.ip, { pr: 'udp', sp: 123, dp: 123, src: ip(d.ntpSrc), len: 76, open: true }));
    for (const [n, x] of Object.entries(d.fnf.exp)) if (x.dst != null && Object.entries(d.fnf.mon).some(([k, m]) => m.exp.includes(n) && monUse(d, k).length)) go(d.name + '|exp' + n, 10, () => walk(L, d.name, { pr: 'udp', dp: x.port, d: x.dst, s: ip(x.src) })); if (d.apm && d.apm.dst != null && Object.values(d.ifs).some(i => i.apm)) go(d.name + '|apm', 10, () => walk(L, d.name, { pr: 'udp', dp: d.apm.port, d: d.apm.dst, s: ip(d.apm.src) })); if (d.tel && d.tel.ip != null) go(d.name + '|tel', 10, () => walk(L, d.name, { pr: 'tcp', dp: d.tel.port, d: d.tel.ip, s: d.tel.src }));
  }
  L.c.tr.forEach((t, k) => go('tr' + k, 1, () => walk(L, t.rev ? t.f.to : t.f.from, { pr: t.w.p.pr, sp: t.w.p.sp, dp: t.w.p.dp, d: t.w.p.d, s: t.w.p.s, ic: t.w.p.ic, len: t.len, tos: t.tos }), t.pps));
}
// compteurs d'une opération, historique et réactions (%RTT) à chaque nouvelle mesure
const RV = { rtt: r => r.rtt, jitterAvg: r => r.jS == null ? null : Math.round((r.jS + r.jD) / 2), jitterSDAvg: r => r.jS, jitterDSAvg: r => r.jD, packetLossSD: r => r.lsd, packetLossDS: r => r.lds, mos: r => r.mos == null ? null : Math.round(r.mos * 100), icpif: r => r.icpif };
function slaStat(L, d, n, s) {
  const k = d.name + '|' + n, r = L.c.sla[k]; if (!s.run) { delete L.st.sla[k]; return; } const z = L.st.sla[k] = L.st.sla[k] || { ok: 0, ko: 0, start: L.t, last: -1, rc: null, h: [], rs: {} }, tours = Math.floor((L.t - z.start) / s.freq); if (z.rc === r.rc && tours === z.last) return;
  const add = z.last < 0 ? 1 : Math.max(z.rc === r.rc ? 0 : 1, tours - z.last), good = r.rc === 'OK' || r.rc === 'Over threshold', fresh = z.last < 0 || tours !== z.last; if (good) z.ok += add; else z.ko += add; const was = z.rc; Object.assign(z, { rc: r.rc, r, rtt: r.rtt, last: tours, at: L.t });
  z.h.push([Math.round(L.t), r.rc, r.rtt || 0]); if (z.h.length > 20) z.h.shift(); if (fresh || was !== r.rc) slaTrace(L, d, n, s, r);
  for (const x of d.react[n] || []) {
    const y = z.rs[x.what] ||= { on: false, c: 0, b: [] }, v = RV[x.what] ? RV[x.what](r) : null; let over;
    if (x.what === 'timeout') over = r.rc === 'Timeout'; else if (x.what === 'connectionLoss') over = r.rc === 'No connection'; else if (v == null) continue; else over = x.what === 'mos' ? v < x.dn : v >= x.up;
    const clear = x.what === 'timeout' || x.what === 'connectionLoss' ? !over : x.what === 'mos' ? v >= x.up : v < x.dn; y.c = over ? y.c + add : 0; for (let i = 0; i < Math.min(add, 16); i++) y.b.push(over ? 1 : 0); y.b = y.b.slice(-16);
    const hit = x.th === 'immediate' ? over : x.th === 'consecutive' ? y.c >= (x.n1 || 5) : x.th === 'xofy' ? y.b.slice(-(x.n2 || 5)).filter(Boolean).length >= (x.n1 || 5) : x.th === 'average' ? y.b.length >= (x.n1 || 5) && over : false, say = w => { if (d.slaLog && x.ac !== 'none') emit(L, d.name, `%RTT-3-IPSLATHRESHOLD: IP SLAs(${n}): Threshold ${w} for ${x.what}`); };
    if (hit && !y.on) { y.on = true; y.n = (y.n || 0) + 1; say('Occurred'); } else if (y.on && clear) { y.on = false; say('Cleared'); }
  }
}
// « debug ip sla trace » et « debug ip sla error »
function slaTrace(L, d, n, s, r) {
  const on = k => d.dbg[k] && (d.dbg[k].n == null || +d.dbg[k].n === +n); if (L.boot || L.dry) return; const T = m => { if (on('ip sla trace')) emit(L, d.name, `IPSLA-${m[0]}_TRACE:OPER:${n} ${m[1]}`, true); }, E = m => { if (on('ip sla error')) emit(L, d.name, `IPSLA-OPER_TRACE:OPER:${n} ${m}`, true); }, src = s.src && d.ifs[s.src] ? d.ifs[s.src].ip : s.sip != null ? s.sip : ((lookup(L, d, s.dst) || {}).ifn && d.ifs[lookup(L, d, s.dst).ifn] || {}).ip, W = `destAddr=${n2ip(s.dst || 0)}, sAddr=${src != null ? n2ip(src) : '0.0.0.0'}`;
  T(['INFRA', 'slaSchedulerEventWakeup']); T(['INFRA', 'Starting an operation']); T(['OPER', `Starting ${String(s.type).replace('-', '')} operation - ${W}${s.port ? `, dport=${s.port}` : ''}`]);
  if (NEEDC[s.type] && s.ctl !== false) T(['OPER', `Sending control msg to ${n2ip(s.dst)}, port 1967`]); if (r.rc === 'No connection') { const m = `Control msg failure - no reply from responder, ${W}`; T(['OPER', m]); if (!on('ip sla trace')) E(m); } else if (r.rc === 'Timeout') { const m = `Timeout - ${W}`; T(['OPER', m]); if (!on('ip sla trace')) E(m); } else if (r.rtt) T(['OPER', `RTT=${r.rtt}`]); T(['INFRA', 'Updating result']);
}
function tick(L, ms) {
  const t0 = L.t; L.t += Math.min(5000, ms || 1000) / 1000; const b = n => Math.floor(L.t / n) !== Math.floor(t0 / n); let ch = false;
  if (b(5) || Object.values(L.st.trk).some(s => s.pend != null)) { compute(L); ch = true; } if (b(60)) cdpNag(L); return ch;
}
// CDP compare les réglages de deux équipements voisins et se plaint toutes les minutes
function cdpNag(L) { for (const k of L.links) { const q = phy(L, k); if (!q.bad || k.cut || !isDev(L.D[k.a.d]) || !isDev(L.D[k.b.d])) continue; for (const [e, x, f, y] of [[k.a, q.a, k.b, q.b], [k.b, q.b, k.a, q.a]]) emit(L, e.d, `%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on ${longIf(e.i)} (${x.d === 'full' ? '' : 'not '}full duplex), with ${L.D[f.d].host} ${longIf(f.i)} (${y.d === 'full' ? '' : 'not '}full duplex).`); } }
// une ligne de commande prend quelques secondes de la vie du réseau ; « sleep » avance par pas pour laisser vivre les sondes
function spend(L, s) { const t0 = L.t; let k = s; while (k > 0) { const u = Math.min(k, s > 30 ? 15 : 5); L.t += u; k -= u; compute(L); } if (Math.floor(L.t / 60) !== Math.floor(t0 / 60)) cdpNag(L); }

// ================================================================ débogage : plan de contrôle seulement
const L4 = p => p.pr === 'icmp' ? `    ICMP type=${p.ic === 'echo-reply' ? 0 : p.ic === 'unreachable' ? 3 : p.ic === 'ttl-exceeded' ? 11 : 8}, code=${p.ic === 'unreachable' ? 13 : 0}` : `    ${p.pr.toUpperCase()} src=${p.sp || 49160}, dst=${p.dp || 0}`;
function dbgPkt(L, d, p, i, out) { if (d.dbg['ip icmp'] && p.pr === 'icmp') emit(L, d.name, p.ic === 'unreachable' ? `ICMP: dst (${n2ip(p.d)}) administratively prohibited unreachable ${out ? 'sent to' : 'rcv from'} ${n2ip(out ? p.d : p.s)}` : `ICMP: echo${p.ic === 'echo-reply' ? ' reply' : ''} ${out ? 'sent' : 'rcvd'}, src ${n2ip(p.s)}, dst ${n2ip(p.d)}, topology BASE, dscp 0 topoid 0`, true); }
// paquets d'un essai (ping) vus par les équipements qui l'émettent ou le reçoivent
function dbgFlow(L, from, r) {
  if (!r.p && !r.a) return; const w = r.a || r, D = L.D[from], T = L.D[w.at], p = w.p, rp = Object.assign({}, p, { s: p.d, d: p.s, sp: p.dp, dp: p.sp, ic: 'echo-reply' });
  if (isDev(D) && w.l3[0] && w.l3[0].out) { dbgPkt(L, D, p, w.l3[0].out, true); if (r.ok) dbgPkt(L, D, rp, r.back.inIf, false); }
  if (isDev(T) && w.at !== from) { if (w.ok) { dbgPkt(L, T, p, w.inIf, false); dbgPkt(L, T, rp, w.inIf, true); } else if (w.why === 'acl' && r.told) dbgPkt(L, T, { pr: 'icmp', ic: 'unreachable', s: T.ifs[w.inIf].ip, d: p.s }, w.inIf, true); }
}
const cpuOf = d => { const n = Object.keys(d.dbg).length; return Math.min(99, 6 + hash(d.name) % 4 + n * 9 + (n && d.lg.on && d.lg.con === 7 ? 14 : 0)); };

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
function cacheOf(L, d, mn, all, since) {
  const m = d.fnf.mon[mn], r = recOf(d, m); if (!r) return []; const by = new Map(), fl = r.match.concat(r.collect);
  for (const u of monUse(d, mn)) for (const t of L.c.tr) {
    const z = t.w.l3.find(x => x.d === d.name && (u.dir === 'input' ? x.in === u.i : x.out === u.i)); if (!z) continue; const t0 = L.st.fnf[d.name + '|' + u.i + '|' + u.dir] || 0, age = L.t - Math.max(t0, m.clr || 0, since || 0); if (age <= 0) continue;
    const live = all ? Math.floor(age / m.act) * m.act : age % m.act || m.act, one = u.smp && d.fnf.smp[u.smp] ? d.fnf.smp[u.smp].n : 1, pk = Math.floor(t.pps * live / one); if (!pk) continue; const v = {}; for (const f of fl) { const x = FT(f); if (x[5]) v[f] = x[5](t, z.in || 'Null', z.out || 'Null', u.dir); }
    const k = r.match.map(f => v[f]).join('|'); let e = by.get(k); if (!e) by.set(k, e = { v, b: 0, p: 0, n: 0, t0: L.t - live, t1: L.t - (all ? age % m.act : 0), tcp: false, smp: one, dir: u.dir }); e.b += pk * t.len; e.p += pk; e.n++; e.t0 = Math.min(e.t0, L.t - live); e.tcp = e.tcp || t.w.p.pr === 'tcp';
  }
  return [...by.values()];
}
const fcVal = (L, e, f, d) => /bytes/.test(f) ? e.b : /packets/.test(f) ? e.p : /tcp flags/.test(f) ? (e.tcp ? '0x18' : '0x00') : /sys-uptime/.test(f) ? Math.round((/first/.test(f) ? e.t0 : L.t) * 1000) : (() => { const t = new Date(nowMs(L) + (d ? clockOff(L, d) : 0) - (/first/.test(f) ? L.t - e.t0 : 0) * 1000); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.000`; })();
// ================================================================ collecteurs de flux
/* Un collecteur n'utilise un export que si le datagramme arrive, sur le bon port, d'une source attendue, et si le modèle
   (template) est passé après son propre démarrage. Les modèles partent à la création de l'exporter, puis toutes les
   « template data timeout » secondes : c'est ce qui rend muet, pour un moment, un collecteur qui vient de redémarrer. */
const expPath = (L, d, x) => { const s = x.src && d.ifs[x.src] ? d.ifs[x.src].ip : null; return dryly(L, () => { const w = walk(L, d.name, { pr: 'udp', dp: x.port, d: x.dst, s }), T = L.D[w.at]; return { ok: w.ok, src: w.p.s, at: w.ok ? w.at : null, open: w.ok && !isDev(T) && (T.svc || []).includes('udp/' + x.port), why: w.why, acl: w.acl, where: w.at }; }); };
const tplFrom = (t0, every, start) => t0 >= start ? t0 : t0 + Math.ceil((start - t0) / every) * every;
function feeds(L, hn) {
  const h = L.D[hn], col = h && h.col, out = []; if (!col) return out;
  for (const d of devsOf(L)) for (const [xn, x] of Object.entries(d.fnf.exp)) {
    if (x.dst !== h.ip) continue; const mons = Object.entries(d.fnf.mon).filter(([n, m]) => m.exp.includes(xn) && recOf(d, m) && monUse(d, n).length).map(([n]) => n), w = expPath(L, d, x), src = n2ip(w.src || 0), at = w.at === hn, port = at && x.port === col.port, allow = port && (!col.allow || col.allow.includes(src)), from = allow ? tplFrom(L.st.fx[d.name + '|' + xn] || 0, x.tmpl, col.start) : null;
    out.push({ d: d.name, xn, x, w, src, at, port, allow, from, mons, ok: allow && from <= L.t && mons.length > 0 });
  }
  return out;
}
const sampOf = (d, u) => u.smp && d.fnf.smp[u.smp] ? d.fnf.smp[u.smp].n : 1;
// enregistrements décodés par un collecteur : volumes corrigés si l'option sampler-table est exportée, dates de l'exporteur
function records(L, hn) {
  const out = []; for (const f of feeds(L, hn)) { if (!f.ok) continue; const d = L.D[f.d], fix = !!f.x.opts['sampler-table']; for (const m of f.mons) cacheOf(L, d, m, true, f.from).forEach(e => { const k = fix ? e.smp : 1; out.push({ d: f.d, src: f.src, v: e.v, b: e.b * k, p: e.p * k, n: e.n, dir: e.dir, t0: nowMs(L) - (L.t - e.t0) * 1000 + clockOff(L, d), t1: nowMs(L) - (L.t - e.t1) * 1000 + clockOff(L, d), nm: !!f.x.opts['interface-table'] }); }); } return out;
}
/* rapport entre le volume raconté par NetFlow et le volume réel d'un routeur : 1 = juste, 2 = tout compté deux fois,
   0,01 = échantillonnage que le collecteur ignore. Chaque paquet doit être vu une fois, à son entrée ou à sa sortie. */
function ratio(L, hn, dn) {
  const d = L.D[dn]; let real = 0, told = 0; const F = feeds(L, hn).filter(f => f.d === dn && f.ok), use = new Set(F.flatMap(f => f.mons.map(m => m + '|' + (f.x.opts['sampler-table'] ? 1 : 0))));
  for (const t of L.c.tr) { const z = t.w.l3.find(x => x.d === dn && x.in && x.out); if (!z) continue; const r = t.pps * t.len; real += r; for (const u of use) { const [m, fix] = u.split('|'); for (const q of monUse(d, m)) if ((q.dir === 'input' ? z.in : z.out) === q.i) told += +fix ? r : r / sampOf(d, q); } }
  return real ? told / real : 0;
}
// une ligne toutes les cinq minutes dans le journal du collecteur, comme nfcapd à chaque changement de fichier
function colSlots(L, hn, n) {
  const h = L.D[hn], out = [], last = Math.floor(L.t / 300) * 300; for (let s = last - (n - 1) * 300; s <= last; s += 300) {
    if (s - 300 < h.col.start) continue; let fl = 0, pk = 0, by = 0; for (const f of feeds(L, hn)) { if (!f.allow || !f.mons.length || s <= f.from) continue; const d = L.D[f.d]; for (const mn of f.mons) { const m = d.fnf.mon[mn], born = Math.max(f.from, m.clr || 0), k = Math.max(0, Math.floor((s - born) / m.act)) - Math.max(0, Math.floor((s - 300 - born) / m.act)); if (!k) continue; for (const u of monUse(d, mn)) for (const t of L.c.tr) { const z = t.w.l3.find(x => x.d === d.name && (u.dir === 'input' ? x.in === u.i : x.out === u.i)); if (!z) continue; const p = Math.floor(k * m.act * t.pps / (f.x.opts['sampler-table'] ? 1 : sampOf(d, u))); if (p) { fl += k; pk += p; by += p * t.len; } } } }
    out.push({ s, fl, pk, by });
  } return out;
}
const ifIdx = (d, n) => Object.keys(d.ifs).filter(x => !/^Nu/.test(x)).sort(ifSort).indexOf(n) + 1;

// ================================================================ Catalyst Center : collecte, notes de santé, incidents
/* Rien n'est inventé : la joignabilité est testée depuis cc01, la télémétrie est un vrai trajet TCP 25103 vers cc01 (et un
   certificat que l'horloge de l'équipement doit juger valide), la télémétrie applicative un vrai trajet UDP 6007. */
const CCN = 'cc01', DAYMS = 86400000, LAG = 180000;
const mgmt = d => d.ifs.Lo0 && d.ifs.Lo0.ip != null ? d.ifs.Lo0.ip : (Object.values(d.ifs).find(i => i.ip != null) || {}).ip || null;
const ccInv = L => L.cc ? Object.keys(L.cc.inv).map(n => L.D[n]).filter(Boolean) : [];
function ccReach(L, d) { const ip = mgmt(d); if (ip == null || !L.D[CCN]) return 'Unreachable'; return dryly(L, () => !flow(L, CCN, ip).ok ? 'Unreachable' : flow(L, CCN, ip, { pr: 'tcp', dp: 22 }).ok ? 'Reachable' : 'Ping Reachable'); }
function telState(L, d) {
  const t = d.tel; if (!t || t.ip == null) return { st: 'None', why: 'Aucun récepteur configuré' }; const src = t.src != null ? t.src : null, w = dryly(L, () => walk(L, d.name, { pr: 'tcp', dp: t.port, d: t.ip, s: src })), T = L.D[w.at];
  if (src != null && !Object.values(d.ifs).some(i => i.ip === src)) return { st: 'Connecting', w, src, why: 'source' }; if (!w.ok || isDev(T) || !(T.svc || []).includes('tcp/' + t.port)) return { st: 'Connecting', w, src: w.p.s, why: 'path' };
  return Math.abs(clockOff(L, d)) > DAYMS ? { st: 'Connecting', w, src: w.p.s, why: 'tls' } : { st: 'Active', w, src: w.p.s };
}
const ccLive = (L, d) => ccReach(L, d) !== 'Unreachable' && telState(L, d).st === 'Active';
const ccLag = (L, d) => Math.abs(clockOff(L, d)) > LAG;
function appFeed(L, d) { const a = d.apm; if (!a || a.dst == null || !Object.values(d.ifs).some(i => i.apm)) return { on: false }; const s = a.src && d.ifs[a.src] ? d.ifs[a.src].ip : null, w = dryly(L, () => walk(L, d.name, { pr: 'udp', dp: a.port, d: a.dst, s })), T = L.D[w.at]; return { on: true, w, ok: w.ok && !isDev(T) && (T.svc || []).includes('udp/' + a.port) && !ccLag(L, d) }; }
const bwOf = (L, dn, n) => { const k = linkOf(L, dn, n); if (!k) return 1000; const q = phy(L, k); return k.bw || +(k.a.d === dn && k.a.i === n ? q.a.s : q.b.s) || 1000; };
const ifRate = (L, dn, n, dir) => L.c.tr.reduce((a, t) => t.w.evs.some(e => e.d === dn && e.i === n && e.dir === dir) ? [a[0] + t.pps * t.len * 8, a[1] + t.pps] : a, [0, 0]);
function kpis(L, d) {
  const P = d.ports.filter(p => L.c.up[d.name + '|' + p]), er = P.filter(p => { const k = linkOf(L, d.name, p); return k && phy(L, k).bad; }), ut = P.map(p => [p, Math.max(ifRate(L, d.name, p, 'rx')[0], ifRate(L, d.name, p, 'tx')[0]) / bwOf(L, d.name, p) / 1e4]).sort((a, b) => b[1] - a[1])[0] || ['', 0], cpu = cpuOf(d), mem = 38 + hash(d.name + 'm') % 12;
  const down = L.links.filter(k => [k.a, k.b].some(e => e.d === d.name) && [k.a, k.b].every(e => L.cc.inv[e.d]) && !(phyUp(L, k.a.d, k.a.i) && phyUp(L, k.b.d, k.b.i))).map(k => k.a.d === d.name ? k.a.i : k.b.i);
  return [{ k: 'cpu', t: 'CPU Utilization', v: cpu + ' %', n: cpu, s: cpu >= 95 ? 1 : cpu >= 80 ? 5 : 10 }, { k: 'mem', t: 'Memory Utilization', v: mem + ' %', n: mem, s: mem >= 95 ? 1 : 10 }, { k: 'err', t: 'Link Errors', v: er.length ? `6 % sur ${er.join(', ')}` : '0 %', n: er.length ? 6 : 0, i: er[0], s: er.length ? 1 : 10 }, { k: 'util', t: 'Link Utilization', v: `${Math.round(ut[1])} %${ut[0] ? ' sur ' + ut[0] : ''}`, n: Math.round(ut[1]), i: ut[0], s: ut[1] >= 90 ? 1 : ut[1] >= 70 ? 6 : 10 }, { k: 'avail', t: 'Inter-device Link Availability', v: down.length ? `${down.join(', ')} coupé` : '100 %', n: down.length, i: down[0], s: down.length ? 1 : 10 }].map(x => Object.assign(x, { on: L.cc.kpi[x.k] !== false }));
}
function devScore(L, d) { const r = ccReach(L, d); if (r === 'Unreachable') return 1; if (!ccLive(L, d)) return null; const k = kpis(L, d).filter(x => x.on); return k.length ? Math.min(...k.map(x => x.s)) : null; }
// santé du réseau : part des équipements bien notés PARMI CEUX qui ont une note. Les muets ne comptent pas.
function netHealth(L) { const a = ccInv(L).map(d => devScore(L, d)), n = a.filter(x => x != null); return { pct: n.length ? Math.round(100 * n.filter(x => x >= 8).length / n.length) : null, good: n.filter(x => x >= 8).length, fair: n.filter(x => x >= 4 && x < 8).length, poor: n.filter(x => x < 4).length, none: a.length - n.length, all: a.length }; }
const cliOf = L => Object.values(L.D).filter(h => !isDev(h) && !/^(cc01|mon01)$/.test(h.name) && h.ip != null);
function cliScore(L, h) {
  const k = L.links.find(x => x.a.d === h.name || x.b.d === h.name), e = k && (k.a.d === h.name ? k.b : k.a), d = e && L.D[e.d]; if (!d) return { s: null, e: null }; const on = phyUp(L, d.name, e.i) && !h.off; if (!L.cc.inv[d.name] || !ccLive(L, d)) return { s: null, e, on, why: 'nodata' };
  if (!on) return { s: null, e, on, why: 'off' }; if (phy(L, k).bad) return { s: 4, e, on, why: 'err' }; const g = dryly(L, () => h.gw == null ? { ok: false } : flow(L, h.name, h.gw)); return g.ok ? { s: 10, e, on } : { s: 3, e, on, why: 'gw' };
}
const scoreOf = (loss, lat, jit) => Math.min(loss > 5 ? 1 : loss > 3 ? 3 : loss > 1 ? 6 : 10, lat > 200 ? 3 : lat > 100 ? 6 : 10, jit > 30 ? 3 : jit > 15 ? 6 : 10);
// applications vues par la télémétrie applicative : une par nom et par site d'observation
function apps(L) {
  const M = new Map(); for (const d of ccInv(L)) { if (!appFeed(L, d).ok) continue; for (const t of L.c.tr) { if (!t.f.app || t.rev || !t.w.ok) continue; const z = t.w.l3.find(x => x.d === d.name), b = L.c.tr.find(x => x.rev && x.k === t.k); if (!z || ![z.in, z.out].some(n => n && d.ifs[n] && d.ifs[n].apm)) continue; const k = t.f.app + '|' + d.name, w = b ? b.w : t.w, m = { app: t.f.app, d: d.name, loss: 100 * (1 - t.w.keep * w.keep), lat: t.w.delay + w.delay, jit: (t.w.jit + w.jit) / 2, bps: t.pps * t.len * 8 + (b ? b.pps * b.len * 8 : 0), pr: t.w.p.pr, dp: t.w.p.dp, from: t.f.from, to: t.f.to, rel: t.f.rel || 'Business Relevant' }, o = M.get(k); if (o) { o.bps += m.bps; o.loss = Math.max(o.loss, m.loss); o.lat = Math.max(o.lat, m.lat); o.jit = Math.max(o.jit, m.jit); } else M.set(k, m); } }
  return [...M.values()].map(m => Object.assign(m, { s: scoreOf(m.loss, m.lat, m.jit) })).sort((a, b) => a.s - b.s || b.bps - a.bps);
}
const PRI = { unreach: 'P1', if: 'P1', err: 'P2', cpu: 'P2', util: 'P3', app: 'P2' };
function ccIssues(L) {
  const o = [], add = (type, id, d, x) => { if (L.cc.off[type]) return; o.push(Object.assign({ id: type + '-' + id, type, d, p: L.cc.pri[type] || PRI[type] }, x)); };
  for (const d of ccInv(L)) {
    if (ccReach(L, d) === 'Unreachable') { add('unreach', d.name, d.name, { cat: 'Availability', name: `Network device "${d.host}" is unreachable from controller`, txt: 'Le contrôleur ne joint plus l\'adresse d\'administration de cet équipement.' }); continue; } if (!ccLive(L, d)) continue;
    for (const k of kpis(L, d)) { if (k.s >= 8) continue; const n = k.i && longIf(k.i); if (k.k === 'err') add('err', d.name + '-' + k.i, d.name, { i: k.i, cat: 'Connected', name: `Interface "${n}" on "${d.host}" has high input/output errors`, txt: `Le taux d'erreurs de ${n} dépasse le seuil. Les trames abîmées sont jetées, puis réémises par les applications.` }); if (k.k === 'util') add('util', d.name + '-' + k.i, d.name, { i: k.i, cat: 'Utilization', name: `Interface "${n}" on "${d.host}" has high utilization`, txt: `${n} est occupée à ${k.n} %.` }); if (k.k === 'cpu') add('cpu', d.name, d.name, { cat: 'Device', name: `Network device "${d.host}" is experiencing high CPU utilization`, txt: `Processeur à ${k.n} %.` }); if (k.k === 'avail') add('if', d.name + '-' + k.i, d.name, { i: k.i, cat: 'Availability', name: `Interface "${n}" connecting network devices is down on "${d.host}"`, txt: 'Un lien entre deux équipements de l\'inventaire est coupé.' }); }
  }
  for (const a of apps(L)) if (a.s < 8) add('app', a.app + '-' + a.d, a.d, { app: a.app, cat: 'Application', name: `Application experience of "${a.app}" is degraded at ${L.cc.inv[a.d].site}`, txt: `Perte ${a.loss.toFixed(1)} %, latence ${Math.round(a.lat)} ms, gigue ${Math.round(a.jit)} ms, mesurées par ${a.d}.` });
  return o.sort((a, b) => a.p < b.p ? -1 : a.p > b.p ? 1 : 0);
}
// dates d'apparition et de disparition des incidents, relevées à chaque calcul
function ccSync(L) {
  const I = ccIssues(L), S = L.st.iss, now = new Set(I.map(x => x.id)); for (const x of I) if (!S[x.id]) S[x.id] = { t: L.boot ? Math.max(0, L.t - 5400) : L.t, name: x.name, p: x.p, d: x.d };
  for (const id of Object.keys(S)) if (!now.has(id)) { if (!L.boot && !L.dry) { L.cc.closed.unshift(Object.assign({ id, end: L.t }, S[id])); if (L.cc.closed.length > 20) L.cc.closed.pop(); } delete S[id]; delete L.cc.hide[id]; }
}
/* Path Trace : le contrôleur suit les tables de chaque équipement, saut par saut, dans chaque sens, pour un flux donné.
   Rien n'est envoyé sur le réseau. Un équipement hors inventaire apparaît comme inconnu. */
function pathTrace(L, a, b, o = {}) {
  const A = L.D[a], B = L.D[b]; if (!A || !B || a === b) return null; const one = (f, t, x) => {
    const w = dryly(L, () => walk(L, f.name, Object.assign({ d: t.ip, s: f.ip, len: 200 }, x))), H = [{ n: f.name, ip: n2ip(f.ip), host: true, ok: true }]; let last = null;
    for (const e of w.evs) { if (!isDev(L.D[e.d])) continue; if (!last || last.n !== e.d) { last = { n: e.d, ok: true, in: e.dir === 'rx' ? e.i : null, unk: !L.cc || !L.cc.inv[e.d] }; H.push(last); } if (e.dir === 'tx') last.out = e.i; const p = phyUp(L, e.d, e.i) && linkOf(L, e.d, e.i); if (p && phy(L, p).bad && !last.unk && ccLive(L, L.D[e.d])) last.err = e.i; }
    if (w.ok) H.push({ n: t.name, ip: n2ip(t.ip), host: true, ok: true }); else { const z = H[H.length - 1]; z.ok = false; z.why = w.why; if (w.why === 'acl') { const l = L.D[w.at].acl[w.acl], r = l.ent.find(q => aceHit(q, w.p, l.std)); z.acl = w.acl; z.dir = w.dir; z.ace = r ? `${r.seq} ${aceTxt(r, l.std)}` : 'deny implicite'; z.aif = w.dir === 'in' ? w.inIf : z.out; } } return { ok: w.ok, H, w };
  };
  const pr = o.pr || 'tcp', dp = o.dp || 443, sp = o.sp || 51000; return { a, b, pr, dp, fw: one(A, B, pr === 'icmp' ? { pr, ic: 'echo' } : { pr, sp, dp }), bk: one(B, A, pr === 'icmp' ? { pr, ic: 'echo-reply' } : { pr, sp: dp, dp: sp }) };
}
const ccAudit = (L, m) => { L.cc.audit.unshift({ t: L.t, m }); if (L.cc.audit.length > 40) L.cc.audit.pop(); };
const ccNote = (L, d) => { d.saved = true; d.start = runCfg(L, d.name); };
// Inventory > Actions > Telemetry : le contrôleur pousse la configuration, l'équipement n'en sait pas plus qu'au terminal
function ccAppTel(L, dn, on) {
  const d = L.D[dn]; if (ccReach(L, d) !== 'Reachable') return { err: `${d.host} n'est pas joignable en SSH : la configuration ne peut pas être poussée.` }; if (d.kind !== 'rt') return { err: `${d.host} : le contexte « application-assurance » n'existe que sur les routeurs. Un commutateur ne mesure ni perte ni délai.` };
  if (!on) { d.apm = null; Object.values(d.ifs).forEach(i => { i.apm = false; }); ccNote(L, d); compute(L); ccAudit(L, `Disable Application Telemetry : ${dn}`); return { ok: true, ifs: [] }; }
  const I = Object.entries(d.ifs).filter(([n, i]) => i.ip != null && isPhy(n)), tag = I.filter(([, i]) => /\blan\b/i.test(i.desc)), use = tag.length ? tag : I.filter(([, i]) => !/\bwan\b|operateur/i.test(i.desc)); if (!use.length) return { err: 'Aucune interface éligible : il faut une adresse IP, et ni WAN, ni Loopback.' };
  Object.values(d.ifs).forEach(i => { i.apm = false; }); d.apm = { dst: L.D[CCN].ip, src: 'Lo0', port: 6007, mons: ['assurance-dns-monitor', 'assurance-monitor', 'assurance-rtp-monitor'] }; use.forEach(([, i]) => { i.apm = true; }); ccNote(L, d); compute(L); ccAudit(L, `Enable Application Telemetry : ${dn} (${use.map(x => x[0]).join(', ')})`); ev(L, 'cctel', { d: dn }); return { ok: true, ifs: use.map(x => x[0]) };
}
function ccTelSet(L, dn) {
  const d = L.D[dn]; if (ccReach(L, d) !== 'Reachable') return { err: `${d.host} n'est pas joignable en SSH : la configuration ne peut pas être poussée.` };
  d.tel = { id: 550, ip: L.D[CCN].ip, port: 25103, src: mgmt(d) }; if (!d.lg.hosts.some(h => h.ip === L.D[CCN].ip)) d.lg.hosts.push({ ip: L.D[CCN].ip }); if (!d.lg.src && d.ifs.Lo0) d.lg.src = 'Lo0'; ccNote(L, d); compute(L); ccAudit(L, `Update Telemetry Settings : ${dn}`); return { ok: true };
}
// Command Runner : lecture seule, exécutée pour de vrai sur chaque équipement joignable
function ccRun(L, names, cmd) {
  const ok = /^\s*(sh|show|ping|traceroute)\b/i.test(cmd) && !/[;\n]/.test(cmd), out = names.map(n => { const d = L.D[n]; if (!ok) return { n, err: 'Command not supported. Only read-only commands (show, ping, traceroute) are allowed.' }; if (ccReach(L, d) !== 'Reachable') return { n, err: 'Unable to reach device.' }; const S = X.iosSession(L, n); S.mode = 'priv'; const r = X.iosExec(S, cmd); return { n, out: r.out || '' }; });
  L.cc.runs = out; ccAudit(L, `Command Runner : ${cmd} (${names.join(', ')})`); ev(L, 'ccrun', { cmd, n: names }); return out;
}

// ================================================================ sorties « show » : journaux, débogage, horloge
const lv = n => n == null ? 'disabled' : 'level ' + LVL[n];
function showLog(L, d) {
  const g = d.lg, o = [`Syslog logging: ${g.on ? 'enabled' : 'disabled'} (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)`, '', 'No Active Message Discriminator.', '', '', 'No Inactive Message Discriminator.', '', ''], nb = d.nlog;
  const l = (t, v, sp) => o.push(`    ${t}${lv(v)}${v == null ? '' : `, ${nb} messages logged, xml disabled,`}`, ...(v == null ? [] : [sp + 'filtering disabled']));
  l('Console logging: ', g.con, '                     '); l('Monitor logging: ', g.mon, '                     '); l('Buffer logging:  ', g.buf, '                    '); o.push('    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    Persistent logging: disabled', '', 'No active filter modules.', '', `    Trap logging: ${lv(g.trap)}, ${nb} message lines logged`);
  for (const h of g.hosts) o.push(`        Logging to ${n2ip(h.ip)}  (udp port 514, audit disabled,`, '              link up),', `              ${h.n || 0} message lines logged, `, '              0 message lines rate-limited, ', '              0 message lines dropped-by-MD, ', `              xml disabled, sequence number ${g.seq ? 'enabled' : 'disabled'}`, '              filtering disabled');
  if (g.src) o.push('        Logging Source-Interface:       VRF Name:', '        ' + longIf(g.src)); o.push('', `Log Buffer (${g.size} bytes):`, ''); return o.concat(g.buf == null ? [] : d.log).join('\n');
}
const DN = { 'ip icmp': () => ['Generic IP:', '  ICMP packet debugging is on'], 'ip sla error': b => ['IP SLAs:', `  IP SLAs ERROR debugging${b.n != null ? ` for entry ${b.n}` : ' for all operations'} is on`], 'ip sla trace': b => ['IP SLAs:', `  IP SLAs TRACE debugging${b.n != null ? ` for entry ${b.n}` : ' for all operations'} is on`] };
const showDbg = d => { const by = {}; for (const [k, b] of Object.entries(d.dbg)) { const [h, x] = DN[k](b); (by[h] ||= []).push(x); } return Object.entries(by).map(([h, l]) => [h, ...l].join('\n')).join('\n\n'); };
const showCpu = (L, d) => { const c = cpuOf(d); return [`CPU utilization for five seconds: ${c}%/${Math.min(2, c)}%; one minute: ${Math.max(5, c - 3)}%; five minutes: ${Math.max(5, c - 9)}%`, ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process ', `  88       21544      301122         71  0.87%  0.55%  0.51%   0 IOSXE-RP Punt Se `, ` 302        9120       88120        103  ${lpad((c / 40).toFixed(2), 5)}%  0.11%  0.10%   0 IP SLAs XOS Even `].join('\n'); };
const ntpTime = (L, d) => { const ms = devMs(L, d) - (L.t % 64) * 1000, s = Math.floor(ms / 1000) + 2208988800; return `${s.toString(16).toUpperCase()}.${(hash('f' + s) >>> 0).toString(16).toUpperCase().padStart(8, '0')} (${fmtClock(d, ms)})`; };
function showNtpS(L, d) {
  const p = ntpPeer(L, d); if (!p) return ['Clock is unsynchronized, stratum 16, no reference clock', 'nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**10', `ntp uptime is ${Math.floor(L.t * 100)} (1/100 of seconds), resolution is 4000`, 'reference time is 00000000.00000000 (00:00:00.000 UTC Mon Jan 1 1900)', 'clock offset is 0.0000 msec, root delay is 0.00 msec', 'root dispersion is 0.24 msec, peer dispersion is 0.00 msec', 'loopfilter state is \'FSET\' (Drift set from file), drift is 0.000000000 s/s', 'system poll interval is 64, never updated.'].join('\n');
  return [`Clock is synchronized, stratum ${p.st + 1}, reference is ${n2ip(p.ip)}`, 'nominal freq is 250.0000 Hz, actual freq is 249.9998 Hz, precision is 2**10', `ntp uptime is ${Math.floor(L.t * 100)} (1/100 of seconds), resolution is 4000`, `reference time is ${ntpTime(L, d)}`, `clock offset is 0.${String(1000 + hash(d.name) % 8000)} msec, root delay is ${(p.rtt + 1.1).toFixed(2)} msec`, 'root dispersion is 7.31 msec, peer dispersion is 1.20 msec', 'loopfilter state is \'CTRL\' (Normal Controlled Loop), drift is 0.000000412 s/s', `system poll interval is 64, last update was ${Math.floor(L.t % 64)} sec ago.`].join('\n');
}
const showNtpA = (L, d) => ['  address         ref clock       st   when   poll reach  delay  offset   disp', ...(L.c.ntp[d.name] || []).map(x => `${x.sel ? '*' : x.ok ? '+' : ' '}~${pad(n2ip(x.ip), 16)}${pad(x.ok ? '192.0.2.123' : '.INIT.', 15)}${lpad(x.st, 3)}${lpad(x.ok ? Math.floor(L.t % 64) : '-', 7)}${lpad(x.ok ? 64 : 1024, 7)}${lpad(x.ok ? 377 : 0, 6)}${lpad(x.ok ? x.rtt.toFixed(3) : '0.000', 7)}${lpad(x.ok ? '0.' + String(100 + hash(x.ip + d.name) % 800) : '0.000', 8)}${lpad(x.ok ? '1.204' : '15937.', 7)}`), ' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured'].join('\n');

// ================================================================ sorties « show » : Flexible NetFlow
const showRec = (d, only) => Object.entries(d.fnf.rec).filter(([n]) => !only || n === only).map(([n, r]) => [`flow record ${n}:`, `  Description:        ${r.desc || 'User defined'}`, `  No. of users:       ${Object.values(d.fnf.mon).filter(m => m.rec === n).length}`, `  Total field space:  ${r.match.concat(r.collect).reduce((a, f) => a + FT(f)[4], 0)} bytes`, '  Fields:', ...r.match.map(f => '    match ' + f), ...r.collect.map(f => '    collect ' + f)].join('\n')).join('\n\n');
const PROTO = { 'netflow-v9': 'NetFlow Version 9', ipfix: 'IPFIX (Version 10)' };
const OPT = ['interface-table', 'exporter-stats', 'sampler-table', 'application-table', 'vrf-table'], OPTN = { 'interface-table': 'interface-table', 'exporter-stats': 'exporter-stats', 'sampler-table': 'sampler-table', 'application-table': 'application-table', 'vrf-table': 'vrf-table' };
const showExp = (L, d, only) => Object.entries(d.fnf.exp).filter(([n]) => !only || n === only).map(([n, x]) => { const w = x.dst != null ? expPath(L, d, x) : { src: null }, o = Object.entries(x.opts); return [`Flow Exporter ${n}:`, `  Description:              ${x.desc || 'User defined'}`, `  Export protocol:          ${PROTO[x.proto]}`, '  Transport Configuration:', '    Destination type:       IP', `    Destination IP address: ${x.dst != null ? n2ip(x.dst) : '0.0.0.0'}`, `    Source IP address:      ${w.src != null ? n2ip(w.src) : '0.0.0.0'}`, ...(x.src ? [`    Source Interface:       ${longIf(x.src)}`] : []), '    Transport Protocol:     UDP', `    Destination Port:       ${x.port}`, `    Source Port:            ${49152 + hash(d.name + n) % 9000}`, `    DSCP:                   0x${(x.dscp || 0).toString(16)}`, '    TTL:                    255', '    Output Features:        Not Used', ...(x.tmpl !== 600 || o.length ? ['  Export template data timeout:        ' + x.tmpl] : []), ...(o.length ? ['  Options Configuration:', ...o.map(([k, v]) => `    ${OPTN[k]} (timeout ${v} seconds)`)] : [])].join('\n'); }).join('\n\n');
function showExpStat(L, d, only) { return Object.entries(d.fnf.exp).filter(([n]) => !only || n === only).map(([n, x]) => { const M = Object.entries(d.fnf.mon).filter(([, m]) => m.exp.includes(n)), w = x.dst != null ? expPath(L, d, x) : {}, o = [`Flow Exporter ${n}:`], R = M.map(([k, m]) => { const c = cacheOf(L, d, k).length, ages = monUse(d, k).map(u => Math.floor((L.t - Math.max(m.clr || 0, L.st.fnf[d.name + '|' + u.i + '|' + u.dir] || 0)) / m.act)); return [k, ages.length ? Math.max(0, ...ages) * c : 0]; }), s = R.reduce((a, r) => a + r[1], 0), pk = Math.ceil(s / 20); o.push(`  Packet send statistics (last cleared ${hms(L.t)} ago):`, `    Successfully sent:         ${pad(w.ok || w.where !== d.name ? pk : 0, 22)}(${w.ok || w.where !== d.name ? s * 53 + pk * 20 : 0} bytes)`, ...(!w.ok && w.where === d.name && pk ? [`    No FIB:                    ${pad(pk, 22)}(${s * 53 + pk * 20} bytes)`] : []), '', '  Client send statistics:'); const go = w.ok || w.where !== d.name; for (const [k, c] of R) o.push(`    Client: Flow Monitor ${k}`, `      Records added:           ${c}`, `        - ${go ? 'sent:                ' : 'failed to send:      '}${c}`, `      Bytes added:             ${c * 53}`, `        - ${go ? 'sent:                ' : 'failed to send:      '}${c * 53}`); return o.join('\n'); }).join('\n\n'); }
// numéros d'éléments d'information : identiques en NetFlow v9 et en IPFIX pour ces champs
const IE = { 'ipv4 source address': 8, 'ipv4 destination address': 12, 'ipv4 protocol': 4, 'ipv4 tos': 5, 'ipv4 dscp': 195, 'ipv4 ttl': 192, 'transport source-port': 7, 'transport destination-port': 11, 'interface input': 10, 'interface output': 14, 'flow direction': 61, 'counter bytes': 1, 'counter bytes long': 1, 'counter packets': 2, 'counter packets long': 2, 'timestamp sys-uptime first': 22, 'timestamp sys-uptime last': 21, 'timestamp absolute first': 152, 'timestamp absolute last': 153, 'transport tcp flags': 6 };
const tplId = (d, xn, mn) => 256 + Object.keys(d.fnf.exp[xn].opts).length + Math.max(0, Object.keys(d.fnf.mon).filter(m => d.fnf.mon[m].exp.includes(xn)).indexOf(mn));
function showTpl(L, d, only) {
  const bar = '    ' + '-'.repeat(77); return Object.entries(d.fnf.exp).filter(([n]) => !only || n === only).map(([n, x]) => [`Flow Exporter ${n}:`, ...Object.entries(d.fnf.mon).filter(([, m]) => m.exp.includes(n) && recOf(d, m)).flatMap(([mn, m]) => { const r = recOf(d, m); let off = 0; const F = r.match.concat(r.collect); return [`  Client: Flow Monitor ${mn}`, `    Exporter Format: ${PROTO[x.proto]}`, `    Template ID    : ${tplId(d, n, mn)}`, '    Source ID      : 0', `    Record Size    : ${F.reduce((a, f) => a + FT(f)[4], 0)}`, '    Template layout', '    ' + '_'.repeat(77), '    |                 Field                   |    ID | Ent.ID | Offset |  Size |', bar, ...F.map(f => { const s = FT(f)[4], l = `    | ${pad(f, 40)}|${lpad(IE[f] || 0, 6)} |        |${lpad(off, 7)} |${lpad(s, 6)} |`; off += s; return l; }), bar, '']; })].join('\n').trimEnd()).join('\n\n');
}
const showMon = (d, only) => Object.entries(d.fnf.mon).filter(([n]) => !only || n === only).map(([n, m]) => [`Flow Monitor ${n}:`, `  Description:       ${m.desc || 'User defined'}`, `  Flow Record:       ${m.rec || 'not configured'}`, ...m.exp.map((x, k) => (k ? '                     ' : '  Flow Exporter:     ') + x), '  Cache:', '    Type:                 normal (Platform cache)', `    Status:               ${monUse(d, n).length ? 'allocated' : 'not allocated'}`, `    Size:                 ${m.ent} entries`, `    Inactive Timeout:     ${m.ina} secs`, `    Active Timeout:       ${m.act} secs`].join('\n')).join('\n\n');
function showCache(L, d, n, o = {}) {
  const m = d.fnf.mon[n]; if (!m) return `% Flow Monitor: Flow Monitor '${n}' not found`; if (!monUse(d, n).length) return `% Flow Monitor: '${n}' has no cache.`; const r = recOf(d, m); let E = cacheOf(L, d, n); const all = E.length, aged = Math.floor(L.t / 37) + all, H = ['  Cache type:                               Normal (Platform cache)', `  Cache size:                               ${lpad(m.ent, 6)}`, `  Current entries:                          ${lpad(all, 6)}`, `  High Watermark:                           ${lpad(all + 3, 6)}`, '', `  Flows added:                              ${lpad(aged + all, 6)}`, `  Flows aged:                               ${lpad(aged, 6)}`, `    - Active timeout      (${lpad(m.act, 6)} secs)      ${lpad(Math.floor(aged * 0.6), 6)}`, `    - Inactive timeout    (${lpad(m.ina, 6)} secs)      ${lpad(aged - Math.floor(aged * 0.6), 6)}`, ''];
  if (o.stat) return H.join('\n'); if (o.agg) { const by = new Map(); for (const e of E) { const k = o.agg.map(f => e.v[f]).join('|'); const g = by.get(k); if (g) { g.b += e.b; g.p += e.p; g.n += e.n; } else by.set(k, { v: Object.fromEntries(o.agg.map(f => [f, e.v[f]])), b: e.b, p: e.p, n: e.n, t0: e.t0, tcp: e.tcp }); } E = [...by.values()]; H.push(`Processed ${all} flows`, `Aggregated to ${E.length} flows`, ''); }
  if (o.flt) E = E.filter(e => o.flt.every(([f, v]) => String(e.v[f]) === String(v))); if (o.sort) E.sort((a, b) => (/bytes/.test(o.sort) ? b.b - a.b : b.p - a.p)); if (o.top) { H.push(`Processed ${all} flows`, `Showing the top ${Math.min(o.top, E.length)} flows`, ''); E = E.slice(0, o.top); }
  const F = (o.agg || r.match).concat(o.agg ? r.collect.filter(f => /^counter/.test(f)) : r.collect), val = (e, f) => String(e.v[f] != null ? e.v[f] : fcVal(L, e, f, d));
  if (o.fmt === 'table') { const W = F.map(f => Math.max(FT(f)[1].length, ...E.map(e => val(e, f).length), 1)); const row = c => c.map((x, k) => k < (o.agg || r.match).length ? pad(x, W[k]) : lpad(x, W[k])).join('  ').trimEnd(); return H.concat(E.length ? [row(F.map(f => FT(f)[1])), W.map(w => '='.repeat(w)).join('  '), ...E.map(e => row(F.map(f => val(e, f))))] : []).join('\n'); }
  if (o.fmt === 'csv') return H.concat(F.map(f => FT(f)[1]).join(','), ...E.map(e => F.map(f => val(e, f)).join(','))).join('\n');
  return H.concat(E.flatMap(e => [...F.map((f, k) => k < (o.agg || r.match).length ? `${pad(FT(f)[2] + ':', 27)}${val(e, f)}` : `${pad(FT(f)[2].toLowerCase() + ':', 27)}${val(e, f)}`), ''])).join('\n').trimEnd();
}
const showFlowIf = (d, only) => Object.keys(d.ifs).sort(ifSort).filter(n => (!only || n === only) && Object.keys(d.ifs[n].fnf).length).map(n => [`Interface ${longIf(n)}`, ...Object.entries(d.ifs[n].fnf).flatMap(([dir, m]) => [`  FNF:  monitor:          ${m.mon}`, `        direction:        ${dir === 'input' ? 'Input' : 'Output'}`, `        traffic(ip):      ${m.smp ? 'sampler ' + m.smp : 'on'}`])].join('\n')).join('\n');

const showVlan = (L, d) => ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------', ...Object.entries(d.vlans).map(([v, x]) => `${pad(v, 5)}${pad(x.name || 'VLAN' + String(v).padStart(4, '0'), 33)}active    ${d.ports.filter(p => d.ifs[p].l2 && d.ifs[p].mode === 'access' && d.ifs[p].vlan === +v).join(', ')}`)].join('\n');
const vtxt = l => { const o = []; let a = null, b = null; for (const v of l.slice().sort((x, y) => x - y).concat(Infinity)) { if (b != null && v === b + 1) { b = v; continue; } if (a != null) o.push(a === b ? a : a + '-' + b); a = b = v; } return o.join(','); };
function showTrunk(L, d) { const T = d.ports.filter(p => d.ifs[p].l2 && d.ifs[p].mode === 'trunk' && L.c.up[d.name + '|' + p]); if (!T.length) return ''; const al = p => d.ifs[p].allow == null ? '1-4094' : vtxt(d.ifs[p].allow) || 'none', ac = p => vtxt(Object.keys(d.vlans).map(Number).filter(v => allows(d.ifs[p], v))) || 'none'; return ['Port        Mode             Encapsulation  Status        Native vlan', ...T.map(p => pad(p, 12) + pad('on', 17) + pad('802.1q', 15) + pad('trunking', 14) + '1'), '', 'Port        Vlans allowed on trunk', ...T.map(p => pad(p, 12) + al(p)), '', 'Port        Vlans allowed and active in management domain', ...T.map(p => pad(p, 12) + ac(p)), '', 'Port        Vlans in spanning tree forwarding state and not pruned', ...T.map(p => pad(p, 12) + ac(p))].join('\n'); }

// ================================================================ sorties « show » : IP SLA et suivi
const slaT = s => s.type || 'unknown';
const showSlaCfg = (d, only) => ['IP SLAs Infrastructure Engine-III', ...Object.entries(d.sla).filter(([n]) => only == null || +n === only).map(([n, s]) => [`Entry number: ${n}`, 'Owner: ', `Tag: ${s.tag || ''}`, `Operation timeout (milliseconds): ${s.tmo}`, `Type of operation to perform: ${slaT(s)}`, `Target address/Source ${s.src ? 'interface' : 'address'}: ${s.dst != null ? n2ip(s.dst) : '0.0.0.0'}/${s.src ? longIf(s.src) : s.sip != null ? n2ip(s.sip) : '0.0.0.0'}`, ...(s.port ? [`Target port/Source port: ${s.port}/0`] : []), `Type Of Service parameter: 0x${(s.tos || 0).toString(16).toUpperCase()}`, ...(s.type === 'udp-jitter' ? [`Request size (ARR data portion): ${s.codec ? 172 : s.size || 32}`, `Packet Interval (milliseconds)/Number of packets: ${s.intv || 20}/${pktN(s)}`, ...(s.codec ? [`Codec type: ${s.codec}`] : [])] : [`Request size (ARR data portion): ${s.size || 28}`]), ...(NEEDC[s.type] ? [`Control Packets: ${s.ctl === false ? 'disabled' : 'enabled'}`] : []), 'Verify data: No', 'Schedule:', `   Operation frequency (seconds): ${s.freq}  (not considered if randomly scheduled)`, `   Next Scheduled Start Time: ${s.run ? 'Start Time already passed' : 'Pending trigger'}`, '   Group Scheduled : ' + (Object.values(d.grp).some(g => g.ids.includes(+n)) ? 'TRUE' : 'FALSE'), '   Randomly Scheduled : FALSE', `   Life (seconds): ${s.run ? 'Forever' : 3600}`, '   Entry Ageout (seconds): never', '   Recurring (Starting Everyday): FALSE', `   Status of entry (SNMP RowStatus): ${s.run ? 'Active' : 'notInService'}`, `Threshold (milliseconds): ${s.thr}`, 'Distribution Statistics:', '   Number of statistic hours kept: 2'].join('\n'))].join('\n');
const latOf = z => z && z.rtt ? z.rtt + ' milliseconds' : 'NoConnection/Busy/Timeout';
function jitLines(s, z) {
  const r = z.r || {}, q = r.got ? r : { N: pktN(s), got: 0, lsd: 0, lds: 0, jS: 0, jD: 0, jSx: 0, jDx: 0, owN: 0, oS: 0, oD: 0, spread: 0 }, t = z.rtt || 0;
  return ['RTT Values:', `        Number Of RTT: ${pad(q.got, 16)}RTT Min/Avg/Max: ${Math.max(0, t - Math.ceil(q.spread / 2))}/${t}/${t ? t + q.spread : 0} milliseconds`, 'Latency one-way time:', `        Number of Latency one-way Samples: ${q.owN}`, `        Source to Destination Latency one way Min/Avg/Max: ${q.owN ? `${Math.max(1, q.oS - Math.ceil(q.jS / 2))}/${q.oS}/${q.oS + q.jSx}` : '0/0/0'} milliseconds`, `        Destination to Source Latency one way Min/Avg/Max: ${q.owN ? `${Math.max(1, q.oD - Math.ceil(q.jD / 2))}/${q.oD}/${q.oD + q.jDx}` : '0/0/0'} milliseconds`, 'Jitter Time:', `        Number of SD Jitter Samples: ${Math.max(0, q.got - 1)}`, `        Number of DS Jitter Samples: ${Math.max(0, q.got - 1)}`, `        Source to Destination Jitter Min/Avg/Max: 0/${q.jS}/${q.jSx} milliseconds`, `        Destination to Source Jitter Min/Avg/Max: 0/${q.jD}/${q.jDx} milliseconds`, 'Over Threshold:', `        Number Of RTT Over Threshold: ${t > s.thr ? q.got : 0} (${t > s.thr ? 100 : 0}%)`, 'Packet Loss Values:', `        Loss Source to Destination: ${q.lsd}`, `        Loss Destination to Source: ${q.lds}`, '        Out Of Sequence: 0      Tail Drop: 0', '        Packet Late Arrival: 0  Packet Skipped: 0', 'Voice Score Values:', `        Calculated Planning Impairment Factor (ICPIF): ${r.icpif || 0}`, `        Mean Opinion Score (MOS): ${r.mos ? (Math.floor(r.mos * 100) / 100).toFixed(2) : 0}`];
}
const slaStart = (L, d, s, z) => z ? fmtClock(d, devMs(L, d) - ((L.t - z.start) % s.freq) * 1000).replace(/\.\d+/, '') : 'Unknown';
const showSlaStat = (L, d, only, det) => ['IPSLAs Latest Operation Statistics', ...Object.entries(d.sla).filter(([n]) => only == null || +n === only).map(([n, s]) => {
  const z = L.st.sla[d.name + '|' + n], o = ['', `IPSLA operation id: ${n}`]; if (s.type === 'udp-jitter') o.push('Type of operation: udp-jitter'); o.push(`        Latest RTT: ${latOf(z)}`, `Latest operation start time: ${slaStart(L, d, s, z)}`, `Latest operation return code: ${z ? z.rc : 'Unknown'}`);
  if (s.type === 'http' && z) o.push('Latest DNS RTT: 0 ms', `Latest TCP Connection RTT: ${z.rtt ? Math.round(z.rtt / 2.2) : 0} ms`, `Latest HTTP Transaction RTT: ${z.rtt ? z.rtt - Math.round(z.rtt / 2.2) : 0} ms`); if (s.type === 'udp-jitter' && z) o.push(...jitLines(s, z)); if (det) o.push(`Over thresholds occurred: ${z && z.rc === 'Over threshold' ? 'TRUE' : 'FALSE'}`);
  o.push(`Number of successes: ${z ? z.ok : 0}`, `Number of failures: ${z ? z.ko : 0}`, `Operation time to live: ${s.run ? 'Forever' : '0'}`); if (det) o.push(`Operational state of entry: ${s.run ? 'Active' : 'Inactive'}`, 'Last time this entry was reset: Never'); return o.join('\n');
})].join('\n');
// deux heures de mémoire : l'heure en cours et la précédente, reconstituées d'après les compteurs
const showSlaAgg = (L, d, only) => ['IPSLAs aggregated statistics', ...Object.entries(d.sla).filter(([n]) => only == null || +n === only).map(([n, s]) => {
  const z = L.st.sla[d.name + '|' + n]; if (!z) return `\nIPSLA operation id: ${n}\nType of operation: ${slaT(s)}`; const el = L.t - z.start, h = Math.floor(el / 3600), tot = z.ok + z.ko, now = Math.min(tot, Math.floor((el - h * 3600) / s.freq) + 1), prev = h ? Math.min(tot - now, Math.floor(3600 / s.freq)) : 0, f = tot ? z.ko / tot : 0, blk = (t, c) => { const ko = Math.round(c * f), r = z.r || {}; return [`Start Time Index: ${fmtClock(d, devMs(L, d) - (L.t - t) * 1000).replace(/\.\d+/, '')}`, `Type of operation: ${slaT(s)}`, ...(s.type === 'udp-jitter' && r.got ? ['RTT Values:', `        Number Of RTT: ${pad(r.got * (c - ko), 16)}RTT Min/Avg/Max: ${Math.max(0, z.rtt - 1)}/${z.rtt}/${z.rtt + r.spread} milliseconds`, 'Packet Loss Values:', `        Loss Source to Destination: ${r.lsd * (c - ko)}`, `        Loss Destination to Source: ${r.lds * (c - ko)}`] : []), `Number of successes: ${c - ko}`, `Number of failures: ${ko}`].join('\n'); };
  return [`\nIPSLA operation id: ${n}`, blk(z.start + h * 3600, now), ...(prev ? ['', blk(z.start + (h - 1) * 3600, prev)] : [])].join('\n');
})].join('\n');
const showSlaSum = (L, d) => ['IPSLAs Latest Operation Summary', 'Codes: * active, ^ inactive, ~ pending', 'All Stats are in milliseconds. Stats with u are in microseconds', '', 'ID           Type        Destination       Stats       Return      Last', '                                           (ms)        Code        Run ', '-----------------------------------------------------------------------', ...Object.entries(d.sla).map(([n, s]) => { const z = L.st.sla[d.name + '|' + n], a = Math.max(1, Math.floor((L.t - (z ? z.start : 0)) % s.freq)); return `${pad((s.run ? '*' : '~') + n, 13)}${pad(slaT(s), 12)}${pad(s.dst != null ? n2ip(s.dst) : '-', 18)}${pad(z && z.rtt ? 'RTT=' + z.rtt : '-', 12)}${pad(z ? z.rc : 'Unknown', 11)} ${z ? `${a} second${a > 1 ? 's' : ''} ago` : 'Pending'}`; })].join('\n');
const showSlaResp = (L, d) => { const r = d.resp, src = [...new Set(devsOf(L).filter(o => Object.values(o.sla).some(s => s.run && NEEDC[s.type] && s.ctl !== false && Object.values(d.ifs).some(i => i.ip === s.dst))).map(o => n2ip(mgmt(o) || 0)))]; return ['        General IP SLA Responder on Control port 1967', '        General IP SLA Responder on Control V2 port 1167', `General IP SLA Responder is: ${r.on ? 'Enabled' : 'Disabled'}`, `Number of control message received: ${r.on ? src.length * Math.floor(L.t / 60) : 0} Number of errors: 0 `, '', '        Permanent Port IP SLA Responder', `Permanent Port IP SLA Responder is: ${r.perm.length ? 'Enabled' : 'Disabled'}`, ...(r.perm.length ? ['', 'udpEcho Responder:', '  IP Address             Port', ...r.perm.map(x => `  ${pad(x.ip != null ? n2ip(x.ip) : '0.0.0.0', 23)}${x.port}`)] : [])].join('\n'); };
const RN = { immediate: 'Immediate', consecutive: 'Consecutive', xofy: 'XofY', average: 'Average', never: 'Never' };
const showSlaReact = (d, only) => Object.entries(d.react).filter(([n, l]) => l.length && (only == null || +n === only)).map(([n, l]) => [`Entry number: ${n}`, ...l.flatMap(r => [`Reaction: ${r.what}`, `Threshold Type: ${RN[r.th]}`, `Rising (milliseconds): ${r.up == null ? 5000 : r.up}`, `Falling (milliseconds): ${r.dn == null ? 3000 : r.dn}`, `Threshold CountX: ${r.n1 || 5}`, `Threshold CountY: ${r.n2 || 5}`, `Action Type: ${r.ac === 'none' ? 'None' : 'Trap only'}`])].join('\n')).join('\n\n');
const showSlaGrp = d => Object.entries(d.grp).map(([n, g]) => [`Group Entry Number: ${n}`, `Probes to be scheduled: ${g.ids.join(',')}`, `Total number of probes: ${g.ids.length}`, `Schedule period: ${g.per}`, 'Mode: even', `Group operation frequency: ${g.freq}`, `Status of entry (SNMP RowStatus): ${g.run ? 'Active' : 'notInService'}`, `Next Scheduled Start Time: ${g.run ? 'Start Time already passed' : 'Pending trigger'}`, 'Life (seconds): Forever', 'Entry Ageout (seconds): never'].join('\n')).join('\n\n');
const trkVal = (L, d, t) => t.op === 'pct' ? `${trkSum(L, d, t)}%` : trkSum(L, d, t) + '/' + t.obj.reduce((a, o) => a + (o.w || 10), 0);
function showTrack(L, d, only, brief) {
  const T = Object.entries(d.trk).filter(([n]) => only == null || +n === only), sfx = n => +n > 1 ? 's' : ''; if (!T.length) return '';
  if (brief) return ['Track Type        Instance                   Parameter        State Last Change'].concat(T.map(([n, t]) => { const s = L.st.trk[d.name + '|' + n]; return `${pad(n, 6)}${pad(t.k === 'if' ? 'interface' : t.k === 'route' ? 'ip route' : t.k === 'sla' ? 'ip sla' : 'list', 12)}${pad(t.k === 'if' ? longIf(t.ifn) : t.k === 'route' ? n2ip(t.p) + '/' + lenOf(t.m) : t.k === 'sla' ? t.n : '', 27)}${pad(t.k === 'if' ? (t.what === 'ip' ? 'ip routing' : 'line-protocol') : t.k === 'route' ? 'reachability' : t.k === 'sla' ? t.what : t.op === 'and' || t.op === 'or' ? 'boolean' : t.op === 'pct' ? 'percentage' : 'weight', 17)}${pad(s.u ? 'Up' : 'Down', 6)}${hms(L.t - s.since)}`; })).join('\n');
  return T.map(([n, t]) => {
    const s = L.st.trk[d.name + '|' + n], u = s.u, o = [`Track ${n}`], wait = s.pend != null ? `, delayed ${u ? 'Down' : 'Up'} (${Math.max(0, Math.ceil((u ? t.dd : t.du) - (L.t - s.pend)))} secs remaining)` : '';
    if (t.k === 'if') o.push(`  Interface ${longIf(t.ifn)} ${t.what === 'ip' ? 'ip routing' : 'line-protocol'}`, `  ${t.what === 'ip' ? 'IP routing' : 'Line protocol'} is ${u ? 'Up' : 'Down'}${wait}`); else if (t.k === 'route') { const r = L.c.rt[d.name].find(x => x.p === t.p && x.m === t.m); o.push(`  IP route ${n2ip(t.p)} ${n2ip(t.m)} reachability`, `  Reachability is ${u ? `Up (${r && r.code === 'C' ? 'connected' : 'static'})` : 'Down (no ip route)'}${wait}`); } else if (t.k === 'sla') o.push(`  IP SLA ${t.n} ${t.what}`, `  ${t.what === 'state' ? 'State' : 'Reachability'} is ${u ? 'Up' : 'Down'}${wait}`); else if (t.op === 'and' || t.op === 'or') o.push(`  List boolean ${t.op}`, `  Boolean ${t.op.toUpperCase()} is ${u ? 'Up' : 'Down'}${wait}`); else o.push(`  List threshold ${t.op === 'pct' ? 'percentage' : 'weight'}`, `  Threshold ${t.op === 'pct' ? 'percentage' : 'weight'} is ${u ? 'Up' : 'Down'} (${trkVal(L, d, t)})${wait}`);
    o.push(`    ${s.n} change${sfx(s.n)}, last change ${hms(L.t - s.since)}`); if (t.k === 'list') t.obj.forEach(x => o.push(`    object ${x.n}${x.not ? ' not' : ''} ${d.trk[x.n] ? `${trackUp(L, d, x.n) ? 'Up' : 'Down'}${t.op === 'pct' ? ` (${Math.round(100 / t.obj.length)}%)` : t.op === 'wgt' ? ` (${x.w || 10}/${t.obj.reduce((a, q) => a + (q.w || 10), 0)})` : ''}` : 'Undefined'}`)); if (t.up != null) o.push(`  Threshold ${t.op === 'pct' ? 'percentage' : 'weight'} down ${t.dn == null ? t.up - 1 : t.dn} up ${t.up}`); if (t.dd || t.du) o.push(`  Delay ${[t.du && `up ${t.du} sec${sfx(t.du)}`, t.dd && `down ${t.dd} sec${sfx(t.dd)}`].filter(Boolean).join(', ')}`);
    if (t.k === 'sla') { const z = L.st.sla[d.name + '|' + t.n]; o.push(`  Latest operation return code: ${z ? z.rc : 'Unknown'}`, ...(z && z.rtt ? ['  Latest RTT (millisecs) ' + z.rtt] : [])); } const by = [...(d.routes.some(r => r.track === +n) ? ['    Static IP Routing 0'] : []), ...Object.entries(d.trk).filter(([, x]) => x.k === 'list' && x.obj.some(q => q.n === +n)).map(([k]) => `    Track List ${k}`)]; if (by.length) o.push('  Tracked by:', ...by); return o.join('\n');
  }).join('\n\n');
}

// ================================================================ sorties « show » : IP, interfaces, listes
const showIpBrief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(d.ifs).filter(n => !/^Nu/.test(n)).sort(ifSort).map(n => { const i = d.ifs[n], s = ifState(L, d.name, n); return `${pad(longIf(n), 23)}${pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16)}YES ${pad(i.ip != null ? 'NVRAM' : 'unset', 7)}${pad(s[0], 22)}${s[1]}`; })).join('\n');
const errOf = (L, dn, n) => { const y = L.st.err[dn + '|' + n] || { crc: 0, col: 0 }, z = (L.st.err0 || {})[dn + '|' + n] || { crc: 0, col: 0 }; return { crc: Math.floor(y.crc - z.crc), col: Math.floor(y.col - z.col) }; };
const sideOf = (L, dn, n) => { const k = linkOf(L, dn, n); if (!k) return null; const q = phy(L, k); return k.a.d === dn && k.a.i === n ? q.a : q.b; };
function showInt(L, d, n) {
  const i = d.ifs[n], s = ifState(L, d.name, n), a = ifRate(L, d.name, n, 'rx'), b = ifRate(L, d.name, n, 'tx'), bw = isPhy(n) ? bwOf(L, d.name, n) : 1000, e = errOf(L, d.name, n), q = isPhy(n) && s[1] === 'up' ? sideOf(L, d.name, n) : null, ld = r => 1 + Math.min(254, Math.floor(r[0] / (bw * 1e6) * 254)), r5 = x => Math.round(x[0] / 1000) * 1000;
  return [`${longIf(n)} is ${s[0]}, line protocol is ${s[1]}${isPhy(n) ? ` ${s[1] === 'up' ? '(connected)' : '(notconnect)'}` : ''} `, `  Hardware is ${isPhy(n) ? (/^Te/.test(n) ? 'Ten Gigabit Ethernet' : 'Gigabit Ethernet') : /^Lo/.test(n) ? 'Loopback' : 'Ethernet SVI'}, address is ${ifMac(d, n)} (bia ${ifMac(d, n)})`, ...(i.desc ? ['  Description: ' + i.desc] : []), ...(i.ip != null ? [`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`] : []), `  MTU 1500 bytes, BW ${bw * 1000} Kbit/sec, DLY 10 usec, `, `     reliability ${e.crc + e.col ? 248 : 255}/255, txload ${ld(b)}/255, rxload ${ld(a)}/255`, ...(isPhy(n) ? [`  ${q ? `${q.d === 'full' ? 'Full' : 'Half'}-duplex, ${q.s === '10000' ? '10Gb/s' : q.s + 'Mb/s'}` : 'Auto-duplex, Auto-speed'}, link type is ${i.spd === 'auto' ? 'auto' : 'force-up'}, media type is ${/^Te/.test(n) ? 'SFP-10GBase-SR' : 'RJ45'}`] : []), `  Last clearing of "show interface" counters ${L.st.err0 && L.st.err0[d.name + '|' + n] ? hms(L.t - L.st.err0[d.name + '|' + n].t) : 'never'}`, `  5 minute input rate ${r5(a)} bits/sec, ${a[1]} packets/sec`, `  5 minute output rate ${r5(b)} bits/sec, ${b[1]} packets/sec`, `     ${e.crc} runts, 0 giants, 0 throttles `, `     ${e.crc * 2} input errors, ${e.crc} CRC, 0 frame, 0 overrun, 0 ignored`, '     0 output errors, ' + Math.floor(e.col * 1.6) + ' collisions, 1 interface resets', `     0 babbles, ${e.col} late collision, 0 deferred`].join('\n');
}
const dupTxt = (L, d, n) => { const i = d.ifs[n], q = L.c.up[d.name + '|' + n] ? sideOf(L, d.name, n) : null; return q ? [(i.dup === 'auto' ? 'a-' : '') + q.d, (i.spd === 'auto' ? 'a-' : '') + (q.s === '10000' ? '10G' : q.s)] : [i.dup, i.spd]; };
const showIntSt = (L, d) => ['', 'Port         Name               Status       Vlan       Duplex  Speed Type', ...d.ports.map(n => { const i = d.ifs[n], s = ifState(L, d.name, n), [u, v] = dupTxt(L, d, n); return `${pad(n, 13)}${pad(i.desc.slice(0, 18), 19)}${pad(s[0] === 'administratively down' ? 'disabled' : s[1] === 'up' ? 'connected' : 'notconnect', 13)}${pad(!i.l2 ? 'routed' : i.mode === 'trunk' ? 'trunk' : i.vlan, 11)}${lpad(u, 6)} ${lpad(v, 6)} ${/^Te/.test(n) ? 'SFP-10GBase-SR' : '10/100/1000BaseTX'}`; })].join('\n');
const showIntErr = (L, d) => ['', 'Port        Align-Err     FCS-Err    Xmit-Err     Rcv-Err  UnderSize  OutDiscards', ...d.ports.map(n => { const e = errOf(L, d.name, n); return `${pad(n, 9)}${lpad(0, 12)}${lpad(e.crc, 12)}${lpad(0, 12)}${lpad(e.crc, 12)}${lpad(e.crc, 11)}${lpad(0, 13)}`; }), '', 'Port      Single-Col  Multi-Col   Late-Col  Excess-Col  Carri-Sen      Runts', ...d.ports.map(n => { const e = errOf(L, d.name, n); return `${pad(n, 9)}${lpad(Math.floor(e.col * 0.6), 11)}${lpad(0, 11)}${lpad(e.col, 11)}${lpad(0, 12)}${lpad(0, 11)}${lpad(e.crc, 11)}`; })].join('\n');
// télémétrie : connexions vers le contrôleur
const showTelC = (L, d) => { const o = ['Telemetry connections', '', 'Index Peer Address               Port  VRF Source Address             State      State Description', '----- -------------------------- ----- --- -------------------------- ---------- --------------------']; const t = telState(L, d); if (t.st !== 'None') o.push(`${lpad(hash(d.name) % 9000 + 100, 5)} ${pad(n2ip(d.tel.ip), 26)} ${lpad(d.tel.port, 5)} 0   ${pad(n2ip(d.tel.src != null ? d.tel.src : t.src || 0), 26)} ${pad(t.st, 10)} ${t.st === 'Active' ? 'Connection up' : t.why === 'tls' ? 'Certificate is not yet valid' : 'Connection timed out'}`); return o.join('\n'); };
const showTelS = d => ['ID         Type       State      State Description', ...(d.tel.ip != null ? [`${pad(d.tel.id, 11)}Configured Valid      Subscription validated`] : [])].join('\n');
function showRoute(L, d, ip) {
  const R = L.c.rt[d.name], T = { S: 'static', C: 'connected', L: 'connected' };
  if (ip != null) { const r = lookup(L, d, ip); if (!r) return '% Network not in table'; const df = r.m === 0; return [`Routing entry for ${n2ip(r.p)}/${lenOf(r.m)}${df ? ', supernet' : ''}`, `  Known via "${T[r.code]}", distance ${r.ad}, metric ${r.met}${/[CL]/.test(r.code) ? ' (connected, via interface)' : df ? ', candidate default path' : r.code === 'O' ? ', type intra area' : ''}`, '  Routing Descriptor Blocks:', `  * ${r.nh != null ? n2ip(r.nh) + (r.code === 'O' ? ', via ' + longIf(r.ifn) : '') : 'directly connected, via ' + longIf(r.ifn)}`, `      Route metric is ${r.met}, traffic share count is 1`].join('\n'); }
  const df = R.find(r => r.m === 0), o = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       * - candidate default, U - per-user static route', '', df ? `Gateway of last resort is ${df.nh != null ? n2ip(df.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''], by = {};
  if (df) o.push(`S*    0.0.0.0/0 [${df.ad}/0]${df.nh != null ? ' via ' + n2ip(df.nh) : ' is directly connected, ' + longIf(df.ifn)}`); for (const r of R) { if (r.m === 0) continue; const a = r.p >>> 24, c = a < 128 ? 8 : a < 192 ? 16 : 24; (by[netOf(r.p, maskOf(c)) + '/' + c] ||= []).push(r); }
  for (const k of Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b))) { const l = by[k].sort((a, b) => a.p - b.p || lenOf(a.m) - lenOf(b.m)), ms = new Set(l.map(r => r.m)).size, [p, c] = k.split('/'); o.push(`      ${n2ip(+p)}/${c} is ${ms > 1 ? 'variably ' : ''}subnetted, ${l.length} subnet${l.length > 1 ? 's' : ''}${ms > 1 ? `, ${ms} masks` : ''}`); for (const r of l) o.push(`${pad(r.code, 9)}${n2ip(r.p)}/${lenOf(r.m)} ${r.nh != null ? `[${r.ad}/${r.met}] via ${n2ip(r.nh)}${r.code === 'O' ? ', ' + hms(L.t % 7000) + ', ' + longIf(r.ifn) : ''}` : `is directly connected, ${longIf(r.ifn)}`}`); } return o.join('\n');
}
const adTxt = a => a === 'any' ? 'any' : a[1] === 0 ? 'host ' + n2ip(a[0]) : n2ip(a[0]) + ' ' + n2ip(a[1]);
const poTxt = (p, q) => q != null ? ` range ${p} ${q}` : p != null ? ' eq ' + p : '';
const aceTxt = (e, std, sh) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act} ${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : sh ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : adTxt(e.s)}` : `${e.act} ${e.pr} ${adTxt(e.s)}${poTxt(e.sp)} ${adTxt(e.d)}${poTxt(e.dp, e.dp2)}${e.ic ? ' ' + e.ic : ''}${e.log ? ' log' : ''}`;
const showAcl = (d, only) => Object.entries(d.acl).filter(([n]) => !only || n === only).map(([n, a]) => [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, a.std, true)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`)).join('\n')).join('\n');
const showVersion = (L, d) => ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.12.4, RELEASE SOFTWARE (fc1)`, '', `${d.host} uptime is 6 weeks, 3 days, 4 hours, 11 minutes`, 'System returned to ROM by reload', '', `cisco ${d.model} processor with 8 GB of physical memory.`, `Processor board ID ${d.sn}`, '', 'Configuration register is 0x2102'].join('\n');

// ================================================================ configuration en texte (show running-config)
function runIf(L, d, n) {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc); if (d.kind === 'sw' && isPhy(n)) { if (!i.l2) o.push(' no switchport'); else { if (i.vlan !== 1) o.push(' switchport access vlan ' + i.vlan); if (i.mode === 'trunk') { if (i.allow) o.push(' switchport trunk allowed vlan ' + (vtxt(i.allow) || 'none')); o.push(' switchport mode trunk'); } else if (i.ms) o.push(' switchport mode access'); } }
  if (i.ip != null) o.push(` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}`); else if (!i.l2) o.push(' no ip address'); if (i.agIn) o.push(` ip access-group ${i.agIn} in`); if (i.agOut) o.push(` ip access-group ${i.agOut} out`); if (!i.unr) o.push(' no ip unreachables'); if (i.mtu !== 1500) o.push(' ip mtu ' + i.mtu); if (i.shut) o.push(' shutdown'); if (i.spd !== 'auto') o.push(' speed ' + i.spd); if (i.dup !== 'auto') o.push(' duplex ' + i.dup);
  for (const [dir, m] of Object.entries(i.fnf)) o.push(` ip flow monitor ${m.mon}${m.smp ? ' sampler ' + m.smp : ''} ${dir}`); if (i.apm) o.push(' performance monitor context tesseract'); return o.join('\n');
}
const lvN = n => n == null ? null : LVL[n];
const slaLine = s => { const w = s.src ? ' source-interface ' + longIf(s.src) : s.sip != null ? ' source-ip ' + n2ip(s.sip) : '', c = s.ctl === false ? ' control disable' : ''; return s.type === 'http' ? `http get http://${n2ip(s.dst)}${s.port && s.port !== 80 ? ':' + s.port : ''}${w}` : `${s.type} ${n2ip(s.dst)}${s.port ? ' ' + s.port : ''}${w}${c}${s.codec ? ' codec ' + s.codec : ''}${s.num ? (s.codec ? ' codec-numpackets ' : ' num-packets ') + s.num : ''}${s.intv ? ' interval ' + s.intv : ''}`; };
const reactLine = (n, r) => `ip sla reaction-configuration ${n} react ${r.what}${r.up != null ? ` threshold-value ${r.up} ${r.dn}` : ''} threshold-type ${r.th}${r.n1 ? ' ' + r.n1 : ''}${r.n2 ? ' ' + r.n2 : ''} action-type ${r.ac || 'none'}`;
function runCfg(L, dn) {
  const d = L.D[dn], o = [], b = (...x) => { if (x.length) o.push(...x, '!'); }, tsT = (k, f) => !f.on ? `no service timestamps ${k}` : `service timestamps ${k} datetime${f.msec ? ' msec' : ''}${f.local ? ' localtime' : ''}${f.tz ? ' show-timezone' : ''}`, g = d.lg, F = d.fnf;
  b('version 17.12'); b(tsT('debug', d.ts.debug), tsT('log', d.ts.log), ...(g.seq ? ['service sequence-numbers'] : [])); b('hostname ' + d.host); const lb = []; if (!g.on) lb.push('no logging on'); if (g.buf == null) lb.push('no logging buffered'); else if (g.size !== 102400 || g.buf !== 7) lb.push(`logging buffered ${g.size}${g.buf !== 7 ? ' ' + lvN(g.buf) : ''}`); if (g.con == null) lb.push('no logging console'); else if (g.con !== 7) lb.push('logging console ' + lvN(g.con)); if (g.mon == null) lb.push('no logging monitor'); else if (g.mon !== 7) lb.push('logging monitor ' + lvN(g.mon)); b(...lb);
  if (d.clk.tz !== 'UTC') b(`clock timezone ${d.clk.tz} ${d.clk.h} ${d.clk.m}`, ...(d.clk.sum ? [`clock summer-time ${d.clk.sum} recurring last Sun Mar 2:00 last Sun Oct 3:00`] : []));
  if (d.apm) b('performance monitor context tesseract profile application-assurance', ` exporter destination ${n2ip(d.apm.dst)} source ${longIf(d.apm.src)} transport udp port ${d.apm.port}`, ...d.apm.mons.map(m => ' traffic-monitor ' + m));
  for (const [n, r] of Object.entries(F.rec)) b('flow record ' + n, ...(r.desc ? [' description ' + r.desc] : []), ...r.match.map(f => ' match ' + f), ...r.collect.map(f => ' collect ' + f)); for (const [n, x] of Object.entries(F.exp)) b('flow exporter ' + n, ...(x.desc ? [' description ' + x.desc] : []), ...(x.dst != null ? [' destination ' + n2ip(x.dst)] : []), ...(x.src ? [' source ' + longIf(x.src)] : []), ...(x.port !== 9995 ? [` transport udp ${x.port}`] : []), ...(x.proto !== 'netflow-v9' ? [' export-protocol ' + x.proto] : []), ...(x.tmpl !== 600 ? [' template data timeout ' + x.tmpl] : []), ...Object.entries(x.opts).map(([k, v]) => ` option ${k}${v !== 600 ? ' timeout ' + v : ''}`), ...(x.dscp ? [' dscp ' + x.dscp] : []));
  for (const [n, m] of Object.entries(F.mon)) b('flow monitor ' + n, ...(m.desc ? [' description ' + m.desc] : []), ...m.exp.map(x => ' exporter ' + x), ...(m.ina !== 15 ? [' cache timeout inactive ' + m.ina] : []), ...(m.act !== 1800 ? [' cache timeout active ' + m.act] : []), ...(m.ent !== 200000 ? [' cache entries ' + m.ent] : []), ...(m.rec ? [' record ' + m.rec] : [])); for (const [n, m] of Object.entries(F.smp)) b('sampler ' + n, ` mode ${m.mode} 1 out-of ${m.n}`);
  if (d.tel.ip != null) b('telemetry ietf subscription ' + d.tel.id, ' encoding encode-tdl', ...(d.tel.src != null ? [' source-address ' + n2ip(d.tel.src)] : []), ' stream native', ' update-policy on-change', ` receiver ip address ${n2ip(d.tel.ip)} ${d.tel.port} protocol tls-native`);
  for (const [k, t] of Object.entries(d.trk)) b(`track ${k} ${t.k === 'if' ? `interface ${longIf(t.ifn)} ${t.what === 'ip' ? 'ip routing' : 'line-protocol'}` : t.k === 'route' ? `ip route ${n2ip(t.p)} ${n2ip(t.m)} reachability` : t.k === 'sla' ? `ip sla ${t.n} ${t.what}` : 'list ' + trkOpt[t.op]}`, ...(t.obj || []).map(x => ` object ${x.n}${x.not ? ' not' : ''}${t.op === 'wgt' ? ' weight ' + (x.w || 10) : ''}`), ...(t.up != null ? [` threshold ${t.op === 'pct' ? 'percentage' : 'weight'} up ${t.up}${t.dn != null ? ' down ' + t.dn : ''}`] : []), ...(t.dd || t.du ? [` delay${t.dd ? ' down ' + t.dd : ''}${t.du ? ' up ' + t.du : ''}`] : []));
  for (const [v, x] of Object.entries(d.vlans)) if (+v !== 1) b('vlan ' + v, ...(x.name ? [' name ' + x.name] : [])); for (const i of Object.keys(d.ifs).filter(n => !/^Nu/.test(n)).sort(ifSort)) b(runIf(L, d, i));
  b(...d.routes.map(r => `ip route ${n2ip(r.p)} ${n2ip(r.m)}${r.ifn ? ' ' + longIf(r.ifn) : ''}${r.nh != null ? ' ' + n2ip(r.nh) : ''}${r.ad !== 1 ? ' ' + r.ad : ''}${r.track != null ? ' track ' + r.track : ''}${r.name ? ' name ' + r.name : ''}`));
  for (const [k, a] of Object.entries(d.acl)) b(`ip access-list ${a.std ? 'standard' : 'extended'} ${k}`, ...a.ent.map(e => ` ${e.seq} ${aceTxt(e, a.std)}`));
  b(...(d.resp.on ? ['ip sla responder'] : []), ...d.resp.perm.map(x => `ip sla responder udp-echo${x.ip != null ? ' ipaddress ' + n2ip(x.ip) : ''} port ${x.port}`)); const grouped = new Set(Object.values(d.grp).flatMap(x => x.ids));
  for (const [k, x] of Object.entries(d.sla)) b(`ip sla ${k}`, ...(x.type ? [' ' + slaLine(x)] : []), ...(x.tos ? ['  tos ' + x.tos] : []), ...(x.tag ? ['  tag ' + x.tag] : []), ...(x.thr !== 5000 ? ['  threshold ' + x.thr] : []), ...(x.tmo !== 5000 ? ['  timeout ' + x.tmo] : []), ...(x.freq !== 60 ? ['  frequency ' + x.freq] : []), ...(x.run && !grouped.has(+k) ? [`ip sla schedule ${k} life forever start-time now`] : []), ...(d.react[k] || []).map(r => reactLine(k, r)));
  b(...Object.entries(d.grp).map(([k, x]) => `ip sla group schedule ${k} ${x.ids.join(',')} schedule-period ${x.per} frequency ${x.freq}${x.run ? ' start-time now life forever' : ''}`)); b(...(d.slaLog ? ['ip sla logging traps'] : []));
  b(...(g.trap == null ? ['no logging trap'] : g.trap !== 6 ? ['logging trap ' + lvN(g.trap)] : []), ...(g.src ? ['logging source-interface ' + longIf(g.src)] : []), ...g.hosts.map(h => `logging host ${n2ip(h.ip)}`));
  b(...(d.ntpSrc ? ['ntp source ' + longIf(d.ntpSrc)] : []), ...(d.ntpm ? ['ntp master'] : []), ...d.ntp.map(x => `ntp server ${n2ip(x.ip)}${x.pref ? ' prefer' : ''}`)); o.push('end'); return o.join('\n');
}

// ================================================================ lecture seule pour les objectifs, exports
const dryly = (L, f) => { const q = L.dry; L.dry = true; try { return f(); } finally { L.dry = q; } };
const api = {
  D: (L, n) => L.D[n], ifc: (L, d, i) => L.D[d].ifs[i], n2ip, ip2n,
  flow: (L, from, ip, o = {}) => dryly(L, () => flow(L, from, ip2n(ip), Object.assign({}, o, o.src ? { src: ip2n(o.src) } : {}))),
  // « et si… » : applique une panne à une copie, recalcule sans délai, puis évalue
  what: (L, cut, f) => { const M = Object.assign({}, L, { D: clone(L.D), st: clone(L.st), links: clone(L.links), cc: null, R: {}, ev: [], quiet: true, dry: true, instant: true }); cut(M); compute(M); M.dry = true; return f(M); },
  link: (L, a, b) => L.links.find(k => [k.a.d, k.b.d].sort().join() === [a, b].sort().join()),
  got: (L, h, f) => ((L.D[h] || {}).inbox || []).filter(f), via: (L, d, ip) => { const r = lookup(L, L.D[d], ip2n(ip)); return r ? (r.nh != null ? n2ip(r.nh) : r.ifn) : null; },
  sla: (L, d, n) => L.st.sla[d + '|' + n] || null, trk: (L, d, n) => (L.D[d].trk[n] ? L.st.trk[d + '|' + n].u : null), ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
  peer: (L, d) => { const p = ntpPeer(L, L.D[d]); return p ? n2ip(p.ip) : null; }, drift: (L, d) => clockOff(L, L.D[d]), feed: (L, h, d) => feeds(L, h).filter(f => f.d === d), ratio, exp: (L, d, x) => expPath(L, L.D[d], L.D[d].fnf.exp[x]),
  bad: (L, a, b) => { const k = L.links.find(q => [q.a.d, q.b.d].sort().join() === [a, b].sort().join()); return !k || phy(L, k).bad || phy(L, k).down; }, live: (L, d) => ccLive(L, L.D[d]), score: (L, d) => devScore(L, L.D[d]), app: (L, d) => appFeed(L, L.D[d]).ok, apps, issues: ccIssues,
};
Object.assign(X, { HW, HOSTS, createLab, snapshot, restore, tick, compute, spend, api, emit, ev, flow, walk, tells, lookup, sends, linkOf, farOf, isPhy, phy, phyUp, aclEval, trackUp, mkIf, dbgFlow, monUse, recOf, PRE, FF, FC, OPT, cacheOf, expPath, feeds, records, ratio, colSlots, ifIdx, tplId, cpuOf, LVL, PORTN, portNum, voice, synced, ntpPeer, clockOff, NEEDC, pktN,
  CCN, mgmt, ccInv, ccReach, telState, ccLive, ccLag, appFeed, kpis, devScore, netHealth, cliOf, cliScore, apps, ccIssues, pathTrace, ccAudit, ccAppTel, ccTelSet, ccRun, ifRate, bwOf, errOf, PRI,
  sysTime, isoTime, hostTime, nowMs, fmtClock, devMs, zone, ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, cidr, normIf, longIf, ifSort, ifMac, natMac, hms, pad, lpad, two, clone, hash, isDev, devsOf, runCfg, runIf, dryly,
  show: { log: showLog, dbg: showDbg, cpu: showCpu, ntpS: showNtpS, ntpA: showNtpA, rec: showRec, exp: showExp, expStat: showExpStat, tpl: showTpl, mon: showMon, cache: showCache, flowIf: showFlowIf, vlan: showVlan, trunk: showTrunk, slaCfg: showSlaCfg, slaStat: showSlaStat, slaAgg: showSlaAgg, slaSum: showSlaSum, slaResp: showSlaResp, slaReact: showSlaReact, slaGrp: showSlaGrp, track: showTrack, ipBrief: showIpBrief, int: showInt, intSt: showIntSt, intErr: showIntErr, telC: showTelC, telS: showTelS, route: showRoute, acl: showAcl, version: showVersion } });
})(typeof window !== 'undefined' ? window : globalThis);
