/* Uptime — cours ENCDESIGN (ENCOR 1.1) : principes de conception d'un réseau d'entreprise, modèle sans DOM.
   L'état persistant vit dans L.D (équipements logiques), L.CH (châssis physiques), L.links (câbles) et L.dead (pannes).
   Un châssis C9407R porte deux superviseurs, une pile C9300 plusieurs membres, et deux C9500 peuvent fusionner en un
   seul équipement logique (StackWise Virtual). compute(L) en dérive L.c : ports, agrégats, spanning tree par VLAN, SVI,
   HSRP, adjacences OSPF, tables de routage ECMP. Les bascules (SSO, RPR, avec ou sans NSF) et la scission d'une paire
   StackWise Virtual sont jouées dans le temps. Les sorties « show » en fin de fichier ne lisent que cet état. */
(function (G) {
'use strict';
const X = G.EDS = {};

// ================================================================ utilitaires
const two = n => String(n).padStart(2, '0');
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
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
const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const longUp = s => { s = Math.max(0, Math.floor(s)); const w = s / 604800 | 0, d = (s % 604800) / 86400 | 0, h = (s % 86400) / 3600 | 0, m = (s % 3600) / 60 | 0; return [w && pl(w, 'week'), d && pl(d, 'day'), h && pl(h, 'hour'), pl(m, 'minute')].filter(Boolean).join(', '); };
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const hex = (n, w) => n.toString(16).padStart(w, '0');

// ================================================================ matériel d'Aurora
/* fam : 'mod' châssis à deux superviseurs, 'svl' C9500 appariable, 'stk' pile C9300, 'rt' routeur, 'sw1' commutateur seul */
const seq = (a, b, f) => Array.from({ length: b - a + 1 }, (_, k) => f(a + k));
const PLAT = {
  C9407R: { fam: 'mod', model: 'C9407R', sup: 'C9400-SUP-1XL', lc: 'C9400-LC-24XS', ports: () => [].concat(seq(1, 8, k => 'Te1/0/' + k), seq(1, 8, k => 'Te2/0/' + k)) },
  C9500: { fam: 'svl', model: 'C9500-16X', ports: n => seq(1, 16, k => `Te${n}/0/${k}`) },
  C9300: { fam: 'stk', model: 'C9300-24P', ports: n => seq(1, 6, k => `Gi${n}/0/${k}`).concat(seq(1, 4, k => `Te${n}/1/${k}`)) },
  C8300: { fam: 'rt', model: 'C8300-1N1S-4T2X', ports: () => ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3', 'Te0/0/4', 'Te0/0/5'] },
};
const macOf = (name, n) => { const h = hash('mac' + name + (n || '')); return `7c21.0e${hex(h & 255, 2)}.${hex(h >>> 8 & 255, 2)}00`; };
const snOf = (name, n) => 'FOC' + (2500 + hash('s' + name + n) % 90) + 'L' + (hash('t' + name + n) >>> 0).toString(36).toUpperCase().slice(0, 3).padEnd(3, '0');
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['port-channel', 'Po', 'Port-channel'], ['vlan', 'Vl', 'Vlan'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) { const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z-]+?)(\d+(?:\/\d+)*)$/); if (!m) return null; const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Vl', 'Lo', 'Gi', 'Te', 'Po'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : 1); };
const isPhy = n => /^(Gi|Te)/.test(n);
const speed = n => n.startsWith('Te') ? 10000 : 1000;

// ================================================================ fabrication des équipements
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, sw: false, mode: 'access', acc: 1, allow: null, native: 1, cg: null, ip: null, mask: null, hs: {}, hsv: 1, osp: null, net: null, ocost: null, svl: null, dad: false }, o);
const CFG = ['host', 'ifs', 'vlans', 'stp', 'routing', 'ospf', 'routes', 'trk', 'red', 'pwr', 'sv', 'prios'];
function mkDev(name, plat, n = 1, members) {
  const P = PLAT[plat], d = { name, plat, fam: P.fam, host: P.fam === 'rt' ? 'Router' : 'Switch', mac: macOf(name), ifs: {}, vlans: { 1: 'default' }, stp: { mode: 'rapid-pvst', prio: {} }, routing: P.fam === 'rt',
    ospf: null, routes: [], trk: {}, red: 'sso', redRun: 'sso', pwr: 'combined', sv: { on: false, dom: 1 }, svRun: null, prios: {}, mem: {}, act: n, down: 0, split: null, hist: [], nsw: 0, reason: 'none', log: [], dirty: false, up0: -(500000 + hash(name) % 900000), start: null };
  if (P.fam === 'mod') { d.mem = { 3: mkMem(name, 3), 4: mkMem(name, 4) }; d.act = 3; P.ports().forEach(p => { d.ifs[p] = mkIf({ sw: true }); }); }
  else for (const k of members || [n]) { d.mem[k] = mkMem(name, k); P.ports(k).forEach(p => { d.ifs[p] = mkIf(P.fam === 'rt' ? { shut: true } : { sw: true }); }); }
  if (P.fam === 'rt') d.mem = {}; else d.ifs.Vl1 = mkIf({ shut: true });
  return d;
}
const mkMem = (name, n, o) => Object.assign({ prio: 1, mac: macOf(name, n), boot: 0, hot: 0, dead: false, ch: name, sn: snOf(name, n) }, o);

// ================================================================ horloge et journaux
const T0 = Date.UTC(2027, 0, 13, 20, 4, 0);
const fmtClock = ms => { const t = new Date(ms); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.${String(t.getUTCMilliseconds()).padStart(3, '0')} UTC ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; };
const nowMs = L => T0 + Math.floor(L.t * 1000);
function stamp(L) { L.seq = (L.seq || 0) + 1; if (L.st.lt !== L.t) { L.st.lt = L.t; L.st.ln = 0; } L.st.ln++; const t = new Date(nowMs(L) + 12 + L.st.ln * 7); return `*${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.${String(t.getUTCMilliseconds()).padStart(3, '0')}: `; }
const consoles = (L, dn) => Object.keys(L.CH).filter(c => L.CH[c].dev === dn);
function emit(L, dn, line) {
  const d = L.D[dn]; if (!d || L.boot) return; const s = stamp(L) + line; d.log.push(s); if (d.log.length > 90) d.log.splice(0, d.log.length - 90);
  if (!L.quiet) for (const c of consoles(L, dn)) if (L.R[c] && (d.fam !== 'svl' || !d.svRun || memOf(L, c) === d.act)) L.R[c].out.push(s);
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: Math.round(L.t) }, o)); if (L.ev.length > 160) L.ev.splice(0, L.ev.length - 160); };
const memOf = (L, c) => L.CH[c].n;

// ================================================================ création, sauvegarde, reprise
/* spec.net = { ch: { nom: 'C9500' | { p, n, members, pair } }, links: [['sw-a:Te1/1/1', 'sw-b:Te1/0/1'], …],
   hosts: { nom: { ip: 'a.b.c.d/l', gw, at: 'sw:port', role } }, cfg: { équipement: 'commandes IOS' }, cut: [i…] }
   Sur un C9500, l'étoile de « Te∗/0/5 » (écrite « * ») vaut le numéro de commutateur du moment. */
function createLab(spec) {
  const net = spec.net || {}, L = { D: {}, CH: {}, R: {}, ev: [], t: 0, seq: 0, st: { fh: {}, up: {}, adj: {}, hold: {}, told: {} }, links: [], hosts: {}, dead: {}, quiet: true, boot: true, c: null, spec: { id: spec.id } };
  for (const [n, v] of Object.entries(net.ch || {})) {
    const o = typeof v === 'string' ? { p: v } : v;
    if (o.pair) continue; L.D[n] = mkDev(n, o.p, 1, o.members); L.CH[n] = { dev: n, n: L.D[n].act, plat: o.p };
  }
  for (const [n, v] of Object.entries(net.ch || {})) if (v.pair) { // second châssis d'une paire StackWise Virtual déjà formée
    const M = L.D[v.pair]; M.mem[2] = mkMem(n, 2); M.mem[1].ch = v.pair; PLAT.C9500.ports(2).forEach(p => { M.ifs[p] = mkIf({ sw: true }); }); L.CH[n] = { dev: v.pair, n: 2, plat: 'C9500' }; M.svRun = { dom: 1 }; M.sv.on = true;
  }
  L.links = (net.links || []).map(l => ({ a: end(l[0]), b: end(l[1]), cut: false })); for (const k of net.cut || []) L.links[k].cut = true;
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = cidr(h.ip); L.hosts[n] = { name: n, ip: a.ip, mask: a.m, gw: ip2n(h.gw), role: h.role || '' }; L.links.push({ a: { c: n, p: 'eth0' }, b: end(h.at), cut: false, host: true }); }
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  for (const d of Object.values(L.D)) { if (d.svRun) { d.svRun.dom = d.sv.dom; for (const k of [1, 2]) d.mem[k].prio = d.prios[k] || 1; } else for (const k of Object.keys(d.mem)) if (d.prios[k]) d.mem[k].prio = d.prios[k]; d.redRun = d.red; }
  for (const [n, k] of Object.entries(net.act || {})) L.D[n].act = k;
  compute(L); L.t = 1260; if (spec.pre) spec.pre(L, X); compute(L); L.boot = false;
  for (const d of Object.values(L.D)) { if (!d.keepStart) d.start = saveCfg(d); d.dirty = false; }
  for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false; L.ev = []; return L;
}
const end = s => { const [c, p] = s.split(':'); return { c, p: p || 'eth0' }; };
const saveCfg = d => JSON.stringify(Object.fromEntries(CFG.map(k => [k, d[k]])));
function loadCfg(L, n, cfg) {
  const c = Object.keys(L.CH).find(x => L.CH[x].dev === n) || n, S = X.iosSession(L, c); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out) && !/Warning/.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
const KEEP = ['D', 'CH', 'links', 'hosts', 'dead', 'ev', 't', 'seq', 'st'];
const snapshot = L => JSON.stringify(Object.assign({ v: 1 }, Object.fromEntries(KEEP.map(k => [k, L[k]]))));
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } } if (!s || s.v !== 1 || !s.D) return L;
  for (const k of KEEP) if (s[k] !== undefined) L[k] = s[k]; L.quiet = true; compute(L); L.quiet = false; return L;
}

// ================================================================ membres, superviseurs, états
const others = d => Object.keys(d.mem).map(Number).filter(n => n !== d.act);
const alive = (L, d, n) => { const m = d.mem[n]; return !!m && !m.dead && L.t >= m.boot && !(L.dead[m.ch] && d.fam !== 'mod'); };
const devDown = (L, d) => L.t < d.down || (d.fam === 'svl' && d.svRun ? !Object.keys(d.mem).some(n => alive(L, d, +n)) : !!L.dead[d.name]);
// état affiché d'un superviseur ou d'un membre : ACTIVE, STANDBY HOT, STANDBY COLD, …
function rf(L, d, n) {
  const m = d.mem[n]; if (!m) return 'ABSENT'; if (n === d.act) return 'ACTIVE'; if (m.dead || (d.fam !== 'mod' && L.dead[m.ch])) return 'DISABLED'; if (d.split) return 'DISABLED';
  if (L.t < m.boot) return 'DISABLED'; if (n !== standby(L, d)) return 'MEMBER'; if (d.redRun === 'rpr') return 'STANDBY COLD'; return L.t < m.hot ? 'STANDBY COLD-BULK' : 'STANDBY HOT';
}
function standby(L, d) { // le secours en place le reste ; sinon la plus haute priorité, puis la plus basse adresse MAC
  const c = others(d).filter(n => !d.mem[n].dead && !(d.fam !== 'mod' && L.dead[d.mem[n].ch])); if (!c.length || d.split) return null;
  if (d.sby != null && c.includes(d.sby)) return d.sby; return c.sort((a, b) => d.mem[b].prio - d.mem[a].prio || (d.mem[a].mac < d.mem[b].mac ? -1 : 1))[0];
}
const RFN = { ACTIVE: 13, 'STANDBY HOT': 8, 'STANDBY COLD': 4, 'STANDBY COLD-BULK': 7, DISABLED: 1 };
const BOOT = 9, HOT = 18, RPR = 27, HOLD = 12, WINDOW = 300;

/* bascule : renvoie { mode, loss } ; loss est la durée de coupure simulée, en secondes, pour le trafic routé */
function swact(L, d, why) {
  const p = standby(L, d), old = d.act, hot = p != null && rf(L, d, p) === 'STANDBY HOT', ospf = d.ospf && Object.values(L.c.adj[d.name] || {}).length > 0;
  if (p == null || (!hot && d.redRun !== 'rpr') || L.t < d.mem[p].boot) return null;
  const helpers = (L.c.adj[d.name] || []).every(a => { const o = L.D[a.d]; return o.ospf && o.ospf.helper !== false; }); let loss = 0;
  if (!hot) { d.down = L.t + RPR; loss = RPR; if (d.start) applyCfg(d, d.start); d.dirty = false; }
  else if (ospf && !(d.ospf.nsf && helpers)) { L.st.hold[d.name] = L.t + HOLD; loss = HOLD; }
  d.act = p; d.sby = old; const m = d.mem[old]; if (!m.dead) { m.boot = (hot ? L.t : d.down) + BOOT; m.hot = m.boot + HOT - BOOT; }
  d.nsw++; d.reason = why; d.hist.push({ old, act: p, why, t: L.t, loss, mode: hot ? 'sso' : 'rpr' });
  ev(L, 'swact', { d: d.name, mode: hot ? 'sso' : 'rpr', nsf: !!(ospf && d.ospf.nsf), loss, act: p });
  emit(L, d.name, `%REDUNDANCY-3-SWITCHOVER: RP switchover (PEER_NOT_PRESENT)`); emit(L, d.name, '%REDUNDANCY-3-PEER_MONITOR: PEER_NOT_PRESENT'); return { mode: hot ? 'sso' : 'rpr', loss, old };
}
function applyCfg(d, start) { const s = typeof start === 'string' ? JSON.parse(start) : start; for (const k of CFG) d[k] = clone(s[k]); d.redRun = d.red; }
// redémarrage d'un châssis entier ; un C9500 peut alors entrer dans une paire StackWise Virtual, ou en sortir
function reloadCh(L, c) {
  const d = L.D[L.CH[c].dev], n = L.CH[c].n; if (d.fam === 'svl' && d.svRun && Object.keys(d.mem).length > 1) {
    const m = d.mem[n]; if (n === d.act && !d.split) { const r = swact(L, d, 'active unit removed'); if (!r) { d.down = L.t + RPR; } } else { m.boot = L.t + BOOT; m.hot = L.t + HOT; if (d.split && n === d.split.old) d.split = null; } compute(L); return;
  }
  if (d.start) applyCfg(d, d.start); d.dirty = false; d.reason = 'none'; d.nsw = 0; d.hist = []; d.up0 = L.t; d.born = L.t;
  if (d.fam === 'svl') {
    if (d.ren && d.ren !== n) renumber(L, d, c, d.ren); d.ren = null; const k = L.CH[c].n; d.mem[k].prio = d.prios[k] || 1; d.svRun = d.sv.on ? { dom: d.sv.dom } : null;
    if (d.svRun) { const o = Object.values(L.D).find(x => x !== d && x.fam === 'svl' && x.svRun && Object.keys(x.mem).length === 1 && x.svRun.dom === d.svRun.dom && svlWire(L, x, d)); if (o) { // les deux châssis démarrent dans la même fenêtre : élection par priorité ; sinon l'actif déjà en place le reste
      const co = consoles(L, o.name)[0], young = o.born != null && L.t - o.born <= WINDOW && d.mem[L.CH[c].n].prio > o.mem[L.CH[co].n].prio; if (young) merge(L, d, o, co); else merge(L, o, d, c); compute(L); return; } }
  } else if (d.fam === 'stk') { for (const k of Object.keys(d.mem)) d.mem[k].prio = d.prios[k] || 1; const k = Object.keys(d.mem).map(Number).filter(x => !d.mem[x].dead).sort((a, b) => d.mem[b].prio - d.mem[a].prio || (d.mem[a].mac < d.mem[b].mac ? -1 : 1)); d.act = k[0]; d.sby = null; }
  else if (d.fam === 'mod') d.sby = null;
  d.down = L.t + 2; compute(L);
}
function renumber(L, d, c, to) {
  const from = L.CH[c].n; if (from === to) return; const ifs = {}; for (const [n, i] of Object.entries(d.ifs)) ifs[isPhy(n) ? n.replace(/^(\D+)\d+/, '$1' + to) : n] = i; d.ifs = ifs;
  for (const t of Object.values(d.trk)) if (isPhy(t.ifn)) t.ifn = t.ifn.replace(/^(\D+)\d+/, '$1' + to); d.mem = { [to]: d.mem[from] }; d.act = to; if (d.prios[from] != null) d.prios = { [to]: d.prios[from] }; L.CH[c].n = to; d.start = saveCfg(d);
}
const svPorts = (d, k) => Object.keys(d.ifs).filter(n => isPhy(n) && d.ifs[n].svl && !d.ifs[n].pend && +n.match(/\d+/)[0] === k);
const wire = (L, A, pa, B, pb) => L.links.some(l => { if (l.cut || l.host) return false; const x = res(L, l.a), y = res(L, l.b); return x && y && ((x.d === A.name && x.i === pa && y.d === B.name && y.i === pb) || (y.d === A.name && y.i === pa && x.d === B.name && x.i === pb)); });
const svlWire = (L, A, B) => svPorts(A, A.act).some(p => svPorts(B, B.act).some(q => !A.ifs[p].shut && !B.ifs[q].shut && wire(L, A, p, B, q)));
// B rejoint A : seule la configuration de l'actif survit, B n'apporte que ses ports SVL et DAD
function merge(L, A, B, c) {
  if (L.CH[c].n === A.act) renumber(L, B, c, A.act === 1 ? 2 : 1); const k = L.CH[c].n, m = B.mem[k];
  for (const [n, i] of Object.entries(B.ifs)) if (isPhy(n)) A.ifs[n] = mkIf({ sw: true, svl: i.svl, dad: i.dad });
  m.prio = B.prios[k] || 1; m.ch = c; m.boot = L.t + 2; m.hot = L.t + HOT - BOOT; A.mem[k] = m; if (B.prios[k]) A.prios[k] = B.prios[k]; A.sby = k; delete L.D[B.name]; L.CH[c].dev = A.name; delete L.st.hold[B.name];
  ev(L, 'merge', { d: A.name, act: A.act }); emit(L, A.name, `%STACKMGR-4-SWITCH_ADDED: Switch ${A.act} R0/0: stack_mgr: Switch ${k} has been added to the stack.`); emit(L, A.name, '%REDUNDANCY-5-PEER_MONITOR_EVENT: Active detected a standby insertion (raw-event=PEER_FOUND(4))');
}

// ================================================================ câbles et ports
function res(L, e) { const h = L.CH[e.c]; if (!h) return null; const d = L.D[h.dev]; return { d: h.dev, i: e.p.replace('*', h.n), c: e.c, k: d.fam === 'svl' ? h.n : +(e.p.match(/\d+/) || [0])[0] }; }
function portOn(L, x) { // le port est-il alimenté et autorisé à transmettre ?
  const d = L.D[x.d], i = d.ifs[x.i]; if (!i || i.shut || devDown(L, d) || L.dead[x.c]) return false; if (d.fam === 'svl' || d.fam === 'stk') { if (!alive(L, d, x.k)) return false; if (d.split && d.split.recov && x.k === d.split.old && !i.svl && !i.dad) return false; } return true;
}
const segOf = (L, dn, ifn) => L.c.seg[dn + '|' + ifn] || null;
const ifUp = (L, dn, ifn) => !!L.c.up[dn + '|' + ifn];

// ================================================================ calcul de l'état
function compute(L) {
  const c = L.c = { up: {}, seg: {}, lp: {}, edges: [], stp: {}, comp: {}, fh: [], adj: {}, rt: {}, trk: {} }, D = Object.values(L.D);
  settle(L);
  // ports physiques
  for (const l of L.links) {
    const x = res(L, l.a), y = res(L, l.b); if (l.host) { const o = !l.cut && y && portOn(L, y); if (y) { c.up[y.d + '|' + y.i] = o; c.seg[y.d + '|' + y.i] = { host: l.a.c }; } L.hosts[l.a.c].at = y ? { d: y.d, i: y.i, up: o } : null; continue; }
    if (!x || !y || !L.D[x.d].ifs[x.i] || !L.D[y.d].ifs[y.i]) continue; const o = !l.cut && portOn(L, x) && portOn(L, y); c.up[x.d + '|' + x.i] = c.up[y.d + '|' + y.i] = o; c.seg[x.d + '|' + x.i] = y; c.seg[y.d + '|' + y.i] = x;
  }
  bundles(L, D); vlans(L, D);
  for (const d of D) { for (const n of Object.keys(d.ifs)) if (n.startsWith('Lo')) c.up[d.name + '|' + n] = !d.ifs[n].shut && !devDown(L, d); for (const [k, t] of Object.entries(d.trk)) c.trk[d.name + '|' + k] = !!c.up[d.name + '|' + t.ifn]; }
  journal(L, D); hsrp(L, D); ospf(L, D); routes(L, D); L.lastAdj = clone(c.adj);
}
// agrégats : les membres doivent aboutir au même voisin logique, avec un protocole compatible
const LACP = m => m === 'active' || m === 'passive';
const agree = (a, b) => a === 'on' ? b === 'on' : LACP(a) ? LACP(b) && (a === 'active' || b === 'active') : (b === 'desirable' || b === 'auto') && (a === 'desirable' || b === 'desirable');
function bundles(L, D) {
  const c = L.c;
  for (const d of D) {
    const po = {}; for (const [n, i] of Object.entries(d.ifs)) if (i.cg) (po[i.cg.id] ||= []).push(n);
    for (const [id, ms] of Object.entries(po)) {
      const g = {}; for (const m of ms) { const p = c.seg[d.name + '|' + m]; if (!c.up[d.name + '|' + m] || !p || p.host) continue; const o = L.D[p.d].ifs[p.i]; if (!o.cg || !agree(d.ifs[m].cg.mode, o.cg.mode)) continue; (g[p.d + '|' + o.cg.id] ||= []).push(m); }
      const best = Object.entries(g).sort((a, b) => b[1].length - a[1].length || (ifKey(a[1][0]) < ifKey(b[1][0]) ? -1 : 1))[0], up = best && d.ifs['Po' + id] && !d.ifs['Po' + id].shut; const fl = {};
      for (const m of ms) fl[m] = !c.up[d.name + '|' + m] ? 'D' : best && best[1].includes(m) ? 'P' : 's'; c.lp[d.name + '|Po' + id] = { ms, fl, peer: best ? { d: best[0].split('|')[0], i: 'Po' + best[0].split('|')[1] } : null };
      c.up[d.name + '|Po' + id] = !!up;
    }
  }
  // arêtes logiques entre équipements (un agrégat = une arête) ; les ports SVL et DAD n'en font pas partie
  const done = new Set();
  for (const d of D) for (const [n, i] of Object.entries(d.ifs)) {
    const k = d.name + '|' + n; if (!c.up[k] || i.svl || i.dad || (isPhy(n) && i.cg)) continue; let p, sp;
    if (n.startsWith('Po')) { const q = c.lp[k]; if (!q || !q.peer || !c.up[q.peer.d + '|' + q.peer.i]) continue; p = q.peer; sp = Object.values(q.fl).filter(x => x === 'P').length * speed(q.ms[0]); } else if (isPhy(n)) { p = c.seg[k]; if (!p || p.host || L.D[p.d].ifs[p.i].cg || L.D[p.d].ifs[p.i].svl) continue; sp = speed(n); } else continue;
    const id = [k, p.d + '|' + p.i].sort().join('>'); if (done.has(id) || p.d === d.name) continue; done.add(id); c.edges.push({ a: { d: d.name, i: n }, b: { d: p.d, i: p.i }, sp });
  }
}
// spanning tree rapide, un arbre par VLAN
const carries = (i, v) => i.sw && (i.mode === 'trunk' ? (!i.allow || i.allow.includes(v)) : i.acc === v);
const stpCost = sp => sp >= 20000 ? 1 : sp >= 10000 ? 2 : sp >= 2000 ? 3 : 4;
const bid = (d, v) => { const p = d.stp.prio[v]; return hex((p == null ? 32768 : p) + v, 5) + d.mac; };
function vlans(L, D) {
  const c = L.c, all = new Set(); for (const d of D) if (d.fam !== 'rt') Object.keys(d.vlans).forEach(v => all.add(+v));
  for (const v of all) {
    const B = D.filter(d => d.fam !== 'rt' && d.vlans[v] && !devDown(L, d)), E = c.edges.filter(e => { const a = L.D[e.a.d], b = L.D[e.b.d]; return a.vlans[v] && b.vlans[v] && carries(a.ifs[e.a.i], v) && carries(b.ifs[e.b.i], v); }), T = c.stp[v] = { d: {}, E };
    const seen = new Set();
    for (const d0 of B) {
      if (seen.has(d0.name)) continue; const comp = [d0.name]; seen.add(d0.name); for (const x of comp) for (const e of E) for (const [u, w] of [[e.a, e.b], [e.b, e.a]]) if (u.d === x && !seen.has(w.d)) { seen.add(w.d); comp.push(w.d); }
      const root = comp.slice().sort((x, y) => bid(L.D[x], v) < bid(L.D[y], v) ? -1 : 1)[0], cost = { [root]: 0 };
      for (let k = 0; k < comp.length; k++) for (const e of E) for (const [u, w] of [[e.a, e.b], [e.b, e.a]]) if (cost[u.d] != null && comp.includes(w.d)) { const x = cost[u.d] + stpCost(e.sp); if (cost[w.d] == null || x < cost[w.d]) cost[w.d] = x; }
      const id = v + ':' + root; for (const x of comp) { T.d[x] = { root, cost: cost[x], ports: {}, rp: null }; c.comp[x + '|' + v] = id; }
      for (const x of comp) if (x !== root) { const cand = []; for (const e of E) for (const [u, w] of [[e.a, e.b], [e.b, e.a]]) if (u.d === x) cand.push([cost[w.d] + stpCost(e.sp), bid(L.D[w.d], v), ifKey(w.i), u.i]); cand.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[2] < b[2] ? -1 : 1)); T.d[x].rp = cand.length ? cand[0][3] : null; }
      for (const e of E) if (comp.includes(e.a.d)) { const A = [cost[e.a.d], bid(L.D[e.a.d], v)], Z = [cost[e.b.d], bid(L.D[e.b.d], v)], ad = A[0] < Z[0] || (A[0] === Z[0] && A[1] < Z[1]); for (const [u, des] of [[e.a, ad], [e.b, !ad]]) T.d[u.d].ports[u.i] = { r: des ? 'Desg' : T.d[u.d].rp === u.i ? 'Root' : 'Altn', c: stpCost(e.sp), e }; }
    }
    // SVI : montée si le VLAN existe et qu'un port au moins le transmet
    for (const d of B) {
      const s = d.ifs['Vl' + v]; if (!s) continue; const fw = Object.values((T.d[d.name] || { ports: {} }).ports).some(p => p.r !== 'Altn'), hst = Object.entries(d.ifs).some(([n, i]) => isPhy(n) && c.up[d.name + '|' + n] && (c.seg[d.name + '|' + n] || {}).host && carries(i, v)); c.up[d.name + '|Vl' + v] = !s.shut && (fw || hst);
    }
  }
}
const blocked = (L, v, dn, i) => { const p = L.c.stp[v] && L.c.stp[v].d[dn] && L.c.stp[v].d[dn].ports[i]; return !!p && p.r === 'Altn'; };

// ================================================================ HSRP
const HMAC = m => m.ver === 2 ? '0000.0c9f.f' + hex(m.g, 3) : '0000.0c07.ac' + hex(m.g, 2);
const better = (a, b) => a.prio !== b.prio ? a.prio > b.prio : a.ip > b.ip;
function hsrp(L, D) {
  const c = L.c, S = L.st.fh, by = {};
  for (const d of D) for (const [n, i] of Object.entries(d.ifs)) for (const h of Object.values(i.hs)) {
    let p = h.prio; for (const t of h.trk) if (d.trk[t.o] && !c.trk[d.name + '|' + t.o]) p -= t.dec; const up = ifUp(L, d.name, n) && i.ip != null && h.ip != null, m = { d: d.name, i: n, g: h.g, h, ver: i.hsv, prio: Math.max(0, p), ip: i.ip, vip: h.ip, pre: h.pre, up, state: 'Init', k: `${d.name}|${n}|${h.g}`, act: null, sby: null };
    m.mac = HMAC(m); c.fh.push(m); if (up) (by[`${n.startsWith('Vl') ? c.comp[d.name + '|' + n.slice(2)] : n + d.name}|${h.g}|${i.hsv}`] ||= []).push(m);
  }
  for (const g of Object.values(by)) {
    g.sort((a, b) => better(a, b) ? -1 : 1); const prev = g.filter(m => S[m.k] && S[m.k].s === 'Active'); let act = prev.length === 1 ? prev[0] : (prev.length ? prev : g)[0]; if (g[0] !== act && g[0].pre && g[0].prio > act.prio) act = g[0]; const rest = g.filter(m => m !== act);
    act.state = 'Active'; rest.forEach((m, k) => { m.state = k ? 'Listen' : 'Standby'; }); for (const m of g) { m.act = act; m.sby = rest[0] || null; }
  }
  for (const m of c.fh) { const o = S[m.k]; if (!o || o.s !== m.state) { S[m.k] = { s: m.state, since: L.t, n: (o ? o.n : 0) + 1 }; if (o && !L.boot) emit(L, m.d, `%HSRP-5-STATECHANGE: ${longIf(m.i)} Grp ${m.g} state ${o.s === 'Init' && m.state !== 'Init' ? 'Speak' : o.s} -> ${m.state}`); } m.since = S[m.k].since; m.n = S[m.k].n; }
  for (const k of Object.keys(S)) if (!c.fh.some(m => m.k === k)) delete S[k];
}

// ================================================================ OSPF (aire unique) et tables de routage
const inOspf = (d, n) => { const i = d.ifs[n], o = d.ospf; if (!o || i.ip == null || i.sw) return null; if (i.osp === o.id) return i.ospArea || 0; for (const w of o.nets) if (((i.ip ^ w.ip) & ~w.wc) === 0) return w.area; return null; };
const passive = (d, n) => { const o = d.ospf; return o.pdef ? !o.act.includes(n) : o.pas.includes(n); };
const rid = d => d.ospf.rid != null ? d.ospf.rid : Math.max(...Object.entries(d.ifs).filter(([n, i]) => i.ip != null && n.startsWith('Lo')).map(([, i]) => i.ip), 0) || Math.max(...Object.values(d.ifs).filter(i => i.ip != null).map(i => i.ip), 0);
const oCost = (d, n) => d.ifs[n].ocost || Math.max(1, Math.floor((d.ospf.ref || 100) / (n.startsWith('Vl') ? 1000 : n.startsWith('Po') ? 20000 : speed(n))));
function ospf(L, D) {
  const c = L.c, sp = [];
  for (const d of D) { c.adj[d.name] = []; if (!d.ospf || devDown(L, d)) continue; for (const n of Object.keys(d.ifs)) { const a = inOspf(d, n); if (a != null && ifUp(L, d.name, n) && !n.startsWith('Lo') && !passive(d, n)) sp.push({ d: d.name, i: n, a, x: d.ifs[n] }); } }
  const held = n => (L.st.hold[n] || 0) > L.t;
  for (const u of sp) for (const w of sp) {
    if (u.d === w.d || u.a !== w.a || !same(u.x.ip, w.x.ip, u.x.mask) || u.x.mask !== w.x.mask || held(u.d) || held(w.d)) continue;
    const on = u.i.startsWith('Vl') && w.i.startsWith('Vl') ? c.comp[u.d + '|' + u.i.slice(2)] === c.comp[w.d + '|' + w.i.slice(2)] && u.i === w.i : c.edges.some(e => (e.a.d === u.d && e.a.i === u.i && e.b.d === w.d && e.b.i === w.i) || (e.b.d === u.d && e.b.i === u.i && e.a.d === w.d && e.a.i === w.i)); if (!on) continue;
    if ((u.x.net || (u.i.startsWith('Vl') || 1 ? 'broadcast' : '')) !== (w.x.net || 'broadcast')) continue; c.adj[u.d].push({ d: w.d, i: u.i, ip: w.x.ip, rid: rid(L.D[w.d]), ri: w.i });
  }
  for (const k of Object.keys(L.st.adj)) { const [d, i, o] = k.split('|'); if (!(c.adj[d] || []).some(a => a.i === i && a.d === o)) { if (L.D[d]) emit(L, d, `%OSPF-5-ADJCHG: Process ${L.D[d].ospf ? L.D[d].ospf.id : 1}, Nbr ${L.st.adj[k].r} on ${longIf(i)} from FULL to DOWN, Neighbor Down: ${ifUp(L, d, i) ? 'Dead timer expired' : 'Interface down or detached'}`); delete L.st.adj[k]; } }
  for (const [d, l] of Object.entries(c.adj)) for (const a of l) { const k = `${d}|${a.i}|${a.d}`; if (!L.st.adj[k]) { L.st.adj[k] = { r: n2ip(a.rid), t: L.t }; emit(L, d, `%OSPF-5-ADJCHG: Process ${L.D[d].ospf.id}, Nbr ${n2ip(a.rid)} on ${longIf(a.i)} from LOADING to FULL, Loading Done`); } }
}
function routes(L, D) {
  const c = L.c, pre = [];
  for (const d of D) {
    const r = c.rt[d.name] = []; if (devDown(L, d)) continue; for (const [n, i] of Object.entries(d.ifs)) if (i.ip != null && !i.sw && ifUp(L, d.name, n)) { r.push({ code: 'C', p: netOf(i.ip, i.mask), m: i.mask, nh: [{ i: n }], ad: 0, me: 0 }, { code: 'L', p: i.ip, m: 0xffffffff, nh: [{ i: n }], ad: 0, me: 0 }); if (d.ospf && inOspf(d, n) != null) pre.push({ d: d.name, p: n.startsWith('Lo') ? i.ip : netOf(i.ip, i.mask), m: n.startsWith('Lo') ? 0xffffffff : i.mask, k: oCost(d, n) * (n.startsWith('Lo') ? 0 : 1) + (n.startsWith('Lo') ? 1 : 0) }); }
    if (d.ospf && d.ospf.dflt && d.routes.some(x => x.m === 0)) pre.push({ d: d.name, p: 0, m: 0, k: 1, ext: true });
  }
  for (const d of D) {
    if (!d.ospf || devDown(L, d) || d.fam !== 'rt' && !d.routing) { stat(d); continue; }
    const dist = { [d.name]: 0 }, nh = { [d.name]: [] }, q = [d.name], done = new Set(); // Dijkstra avec ensembles de prochains sauts
    while (q.length) { q.sort((a, b) => dist[a] - dist[b]); const u = q.shift(); if (done.has(u)) continue; done.add(u); for (const a of c.adj[u]) { const x = dist[u] + oCost(L.D[u], a.i), h = u === d.name ? [{ ip: a.ip, i: a.i, d: a.d }] : nh[u]; if (dist[a.d] == null || x < dist[a.d]) { dist[a.d] = x; nh[a.d] = h.slice(); q.push(a.d); } else if (x === dist[a.d]) for (const z of h) if (!nh[a.d].some(y => y.ip === z.ip)) nh[a.d].push(z); } }
    const by = {}; for (const p of pre) { if (p.d === d.name || dist[p.d] == null) continue; const k = p.p + '/' + p.m, me = p.ext ? 1 : dist[p.d] + p.k, s = p.ext ? dist[p.d] : 0; const b = by[k]; if (!b || me < b.me || (p.ext && s < b.s)) by[k] = { code: p.ext ? 'O*E2' : 'O', p: p.p, m: p.m, ad: 110, me, s, nh: nh[p.d].slice() }; else if (me === b.me && s === b.s) for (const z of nh[p.d]) if (!b.nh.some(y => y.ip === z.ip)) b.nh.push(z); }
    const mx = d.ospf.maxp || 4; for (const r of Object.values(by)) if (!c.rt[d.name].some(x => x.p === r.p && x.m === r.m)) { r.nh.sort((a, b) => b.ip - a.ip); r.nh = r.nh.slice(0, mx); r.age = Math.max(0, ...r.nh.map(h => { const s = L.st.adj[`${d.name}|${h.i}|${h.d}`]; return s ? s.t : 0; })); c.rt[d.name].push(r); } stat(d);
  }
  function stat(d) { for (const s of d.routes) { const o = c.rt[d.name].find(r => r.code === 'C' && same(s.nh, r.p, r.m)); if (!o) continue; const x = { code: s.m === 0 ? 'S*' : 'S', p: s.p, m: s.m, ad: s.ad, me: 0, nh: [{ ip: s.nh, i: o.nh[0].i }] }, k = c.rt[d.name].findIndex(r => r.p === s.p && r.m === s.m); if (k < 0) c.rt[d.name].push(x); else if (c.rt[d.name][k].ad > s.ad) c.rt[d.name][k] = x; } }
}
const lookup = (L, dn, ip) => { let b = null; for (const r of L.c.rt[dn] || []) if (netOf(ip, r.m) === r.p && (!b || lenOf(r.m) > lenOf(b.m))) b = r; return b; };

// ================================================================ temporisations, lien SVL, journal
function settle(L) {
  for (const d of Object.values(L.D)) {
    const pr = Object.keys(d.mem).map(Number); if (pr.length < 2) continue;
    if (d.fam === 'svl' && d.svRun) {
      const up = svPorts(d, 1).some(p => svPorts(d, 2).some(q => !d.ifs[p].shut && !d.ifs[q].shut && wire(L, d, p, d, q))), both = pr.every(n => alive(L, d, n)); d.svUp = up;
      if (!up && both && !d.split) { const dad = Object.keys(d.ifs).some(p => d.ifs[p].dad && +p.match(/\d+/)[0] === 1 && !d.ifs[p].shut && Object.keys(d.ifs).some(q => d.ifs[q].dad && !d.ifs[q].shut && wire(L, d, p, d, q))); const old = d.act, nw = pr.find(n => n !== old); d.split = { old, recov: dad, t: L.t }; if (dad) { d.act = nw; d.nsw++; d.reason = 'active unit removed'; } ev(L, 'split', { d: d.name, recov: dad }); emit(L, d.name, `%STACKMGR-6-STACK_LINK_CHANGE: Switch ${nw} R0/0: stack_mgr: Stack port 1 on Switch ${nw} is down`); if (dad) emit(L, d.name, `%NIF_MGR-6-DAD: Chassis ${nw} R0/0: nif_mgr: Dual Active detected: Peer system in recovery mode.`); }
      else if (up && d.split) { const o = d.split.recov ? d.split.old : pr.find(n => n !== d.act), m = d.mem[o]; m.boot = L.t + BOOT; m.hot = L.t + HOT; d.sby = o; d.split = null; ev(L, 'heal', { d: d.name }); emit(L, d.name, `%STACKMGR-6-STACK_LINK_CHANGE: Switch ${d.act} R0/0: stack_mgr: Stack port 1 on Switch ${d.act} is up`); }
      // l'actif a perdu son alimentation : le secours prend la main
    }
    if (d.fam !== 'mod' && L.dead[d.mem[d.act].ch] && d.fam === 'svl' && !d.split) lose(L, d);
    if (d.mem[d.act].dead) lose(L, d);
    const s = standby(L, d); d.sby = s; if (s != null) { const now = rf(L, d, s), k = d.name + '#' + s, was = L.st.told[k]; if (was && was !== now && now === 'STANDBY HOT') { emit(L, d.name, '%HA_CONFIG_SYNC-6-BULK_CFGSYNC_SUCCEED: Bulk Sync succeeded'); emit(L, d.name, '%RF-5-RF_TERMINAL_STATE: Terminal state reached for (SSO)'); } L.st.told[k] = now; }
  }
}
// perte brutale de l'actif : bascule si un secours est prêt, sinon l'équipement entier s'arrête
function lose(L, d) { const live = others(d).filter(n => alive(L, d, n)); if (!live.length) { if (d.fam === 'mod') d.down = 1e9; return; } const had = L.c.adj; L.c.adj = L.lastAdj || {}; for (const n of [d.name]) L.c.adj[n] ||= []; const r = swact(L, d, 'active unit removed'); L.c.adj = had; if (!r) { d.act = live[0]; d.down = L.t + RPR; } }
function journal(L, D) {
  if (L.boot) { L.st.up = Object.assign({}, L.c.up); return; }
  for (const d of D) for (const n of Object.keys(d.ifs)) { const k = d.name + '|' + n, u = !!L.c.up[k], w = L.st.up[k]; if (w !== undefined && w !== u) { const i = d.ifs[n]; if (isPhy(n) || n.startsWith('Po')) emit(L, d.name, i.shut ? `%LINK-5-CHANGED: Interface ${longIf(n)}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${longIf(n)}, changed state to ${u ? 'up' : 'down'}`); emit(L, d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(n)}, changed state to ${u ? 'up' : 'down'}`); } L.st.up[k] = u; }
}
// le temps passe : quelques secondes par commande, et une seconde par seconde à l'écran
function advance(L, s) {
  const a = L.t, b = a + s, D = Object.values(L.D), marks = []; for (const d of D) { marks.push(d.down); for (const m of Object.values(d.mem)) marks.push(m.boot, m.hot); } marks.push(...Object.values(L.st.hold)); L.t = b; if (marks.some(x => x > a && x <= b)) { compute(L); return true; } return false;
}
const tick = (L, ms) => advance(L, Math.min(5000, ms || 1000) / 1000);

// ================================================================ trafic : de bout en bout, aller et retour
function l2(L, v, a, b) { const x = L.c.comp[a + '|' + v]; return a === b || (x != null && x === L.c.comp[b + '|' + v]); }
const hostVlan = (L, h) => { if (!h.at) return null; const i = L.D[h.at.d].ifs[h.at.i]; return i.sw ? i.acc : null; };
function gwOf(L, h) { // équipement qui répond à la passerelle du poste
  if (!h.at || !h.at.up) return null; const v = hostVlan(L, h), d = L.D[h.at.d]; if (v == null) return d.ifs[h.at.i].ip === h.gw ? { d: d.name, i: h.at.i } : null; if (!d.vlans[v]) return null;
  const m = L.c.fh.find(m => m.i === 'Vl' + v && m.vip === h.gw && m.state === 'Active' && l2(L, v, h.at.d, m.d)); if (m) return { d: m.d, i: m.i, vip: true }; for (const o of Object.values(L.D)) { const s = o.ifs['Vl' + v]; if (s && s.ip === h.gw && ifUp(L, o.name, 'Vl' + v) && l2(L, v, h.at.d, o.name)) return { d: o.name, i: 'Vl' + v }; } return null;
}
function toHost(L, dn, i, h) { if (!h.at || !h.at.up) return false; if (!i.startsWith('Vl')) return h.at.d === dn && h.at.i === i; const v = +i.slice(2); return hostVlan(L, h) === v && l2(L, v, dn, h.at.d); }
function route(L, dn, ip, key) { // de l'équipement dn jusqu'à l'adresse ip
  const path = [dn]; let x = dn, inIp = null; for (let k = 0; k < 16; k++) {
    const d = L.D[x]; if (Object.entries(d.ifs).some(([n, i]) => i.ip === ip && ifUp(L, x, n)) || L.c.fh.some(m => m.d === x && m.vip === ip && m.state === 'Active')) return { ok: true, path, at: x, ip: inIp }; const r = lookup(L, x, ip); if (!r) return { ok: false, path, why: 'noroute', at: x };
    if (r.code === 'C') { const h = Object.values(L.hosts).find(z => z.ip === ip); if (h) return { ok: toHost(L, x, r.nh[0].i, h), path, at: x, why: 'nohost', host: h.name }; const o = Object.values(L.D).find(z => Object.entries(z.ifs).some(([n, i]) => i.ip === ip && ifUp(L, z.name, n)) && z.name !== x); if (!o) return { ok: false, path, why: 'nohost', at: x }; x = o.name; path.push(x); return { ok: true, path, at: x }; }
    const h = r.nh[hash(key + x) % r.nh.length], o = h.d || (Object.values(L.D).find(z => Object.values(z.ifs).some(i => i.ip === h.ip)) || {}).name; if (!o || !L.D[o]) return { ok: false, path, why: 'noroute', at: x }; x = o; path.push(x);
  } return { ok: false, path, why: 'loop', at: x };
}
function flow(L, a, b) {
  const A = L.hosts[a], B = L.hosts[b]; const go = (P, Q) => { if (!P.at || !P.at.up) return { ok: false, why: 'link', path: [] }; if (same(P.ip, Q.ip, P.mask)) return { ok: !!Q.at && Q.at.up && hostVlan(L, P) === hostVlan(L, Q) && l2(L, hostVlan(L, P), P.at.d, Q.at.d), why: 'l2', path: [P.at.d, Q.at && Q.at.d] }; const g = gwOf(L, P); if (!g) return { ok: false, why: 'nogw', path: [P.at.d] }; if (L.D[g.d].fam !== 'rt' && !L.D[g.d].routing) return { ok: false, why: 'noroute', path: [P.at.d, g.d] }; if (dual(L, g.d)) return { ok: false, why: 'dual', path: [P.at.d, g.d] }; const r = route(L, g.d, Q.ip, a + b); r.path = (P.at.d === g.d ? [] : [P.at.d]).concat(r.path); if (r.ok && r.path.some(x => dual(L, x))) { r.ok = false; r.why = 'dual'; } return r; };
  const f = go(A, B); if (!f.ok) return Object.assign(f, { way: 'aller' }); const r = go(B, A); return r.ok ? { ok: true, path: f.path, back: r.path } : Object.assign(r, { ok: false, way: 'retour' });
}
const dual = (L, dn) => { const d = L.D[dn]; return !!(d && d.split && !d.split.recov); };

// ================================================================ « et si… » : pannes jouées sur une copie
function copy(L) { return Object.assign({}, L, { D: clone(L.D), CH: clone(L.CH), links: clone(L.links), hosts: clone(L.hosts), dead: clone(L.dead), st: clone(L.st), ev: [], R: {}, quiet: true, c: L.c, lastAdj: clone(L.lastAdj) }); }
function what(L, cut, f, wait = 60) { const M = copy(L); cut(M); compute(M); if (wait) { M.t += wait; compute(M); M.t += 1; compute(M); } return f(M); }
const kill = { ch: (M, c) => { M.dead[c] = 1; }, sup: (M, dn) => { M.D[dn].mem[M.D[dn].act].dead = true; }, link: (M, k) => { M.links[k].cut = true; }, member: (M, dn, n) => { M.D[dn].mem[n].dead = true; } };
// deux câbles entre les mêmes châssis : le numéro de port les distingue
const linkName = (l, all) => `${l.a.c} ↔ ${l.b.c}${all && all.filter(x => !x.host && [x.a.c, x.b.c].sort().join() === [l.a.c, l.b.c].sort().join()).length > 1 ? ` (port ${l.a.p.match(/\d+$/)[0]})` : ''}`;
/* pannes simples : châssis (hors ceux de skip), superviseur actif, câbles entre équipements */
function faults(L, skip = []) {
  const o = []; for (const c of Object.keys(L.CH)) { if (skip.includes(c)) continue; const d = L.D[L.CH[c].dev]; if (d.fam === 'mod') o.push({ k: 'sup', n: `superviseur actif de ${c}`, f: M => kill.sup(M, d.name) }); o.push({ k: 'ch', c, n: c, f: M => kill.ch(M, c) }); } L.links.forEach((l, k) => { if (!l.host && !l.cut) o.push({ k: 'link', n: linkName(l, L.links), f: M => kill.link(M, k) }); }); return o;
}
const spof = (L, pairs, o = {}) => faults(L, o.skip).filter(x => (!o.only || o.only.includes(x.k)) && !what(L, x.f, M => pairs.every(([a, b]) => flow(M, a, b).ok)));

// ================================================================ sorties « show » : redondance
const VER = 'Version 17.12.4, RELEASE SOFTWARE (fc1)';
const IMG = d => `Cisco IOS Software [Dublin], ${d.fam === 'rt' ? 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)' : 'Catalyst L3 Switch Software (CAT9K_IOSXE)'}, ${VER}`;
// un équipement sans second processeur s'annonce « Non-redundant »
const cfgRed = d => d.fam === 'mod' || Object.keys(d.mem).length > 1 ? d.red : 'Non-redundant';
const loc = (d, n) => 'slot ' + n;
function showRed(L, d) {
  const s = standby(L, d), up = L.t - d.up0, peer = s == null ? null : rf(L, d, s), on = peer && /^STANDBY/.test(peer), la = d.hist[d.hist.length - 1];
  const mode = on ? d.redRun : 'Non-redundant', proc = (n, st) => [`${lpad(st === 'ACTIVE' ? 'Active Location' : 'Standby Location', 30)} = ${loc(d, n)}`, `        Current Software state = ${st}`, `       Uptime in current state = ${longUp(st === 'ACTIVE' ? (la ? L.t - la.t : up) : L.t - (d.mem[n].hot || d.up0))}`, `                 Image Version = ${IMG(d)}`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', '                          BOOT = bootflash:packages.conf;', '                   CONFIG_FILE = ', '        Configuration register = 0x102'];
  const o = ['Redundant System Information :', '------------------------------', `       Available system uptime = ${longUp(up)}`, `Switchovers system experienced = ${d.nsw}`, '              Standby failures = 0', `        Last switchover reason = ${d.reason}`, '', `                 Hardware Mode = ${on ? 'Duplex' : 'Simplex'}`, `    Configured Redundancy Mode = ${cfgRed(d)}`, `     Operating Redundancy Mode = ${mode}`, '              Maintenance Mode = Disabled', `                Communications = ${on ? 'Up' : 'Down      Reason: Failure'}`, '', 'Current Processor Information :', '-------------------------------', ...proc(d.act, 'ACTIVE'), ''];
  if (on) o.push('Peer Processor Information :', '----------------------------', ...proc(s, peer)); else o.push(`Peer (slot: ${s == null ? (d.act === 3 ? 4 : d.act === 4 ? 3 : 0) : s}) information is not available because it is in 'DISABLED' state`); return o.join('\n');
}
function showRedStates(L, d) {
  const s = standby(L, d), p = s == null ? 'DISABLED' : rf(L, d, s), on = /^STANDBY/.test(p);
  return [`       my state = 13 -ACTIVE `, `     peer state = ${pad(RFN[p] || 1, 2)} -${p} `, `           Mode = ${on ? 'Duplex' : 'Simplex'}`, '           Unit = Primary', `        Unit ID = ${d.act}`, '', `Redundancy Mode (Operational) = ${on ? d.redRun : 'Non-redundant'}`, `Redundancy Mode (Configured)  = ${cfgRed(d)}`, `Redundancy State              = ${on ? d.redRun : 'Non Redundant'}`, '     Maintenance Mode = Disabled', `    Manual Swact = ${p === 'STANDBY HOT' || p === 'STANDBY COLD' ? 'enabled' : 'disabled (system is simplex (no peer unit))'.replace(on ? /\(system.*$/ : /$^/, '(peer unit not yet in terminal standby state)')}`, ` Communications = ${on ? 'Up' : 'Down      Reason: Failure'}`, '', '   client count = 76', ' client_notification_TMR = 30000 milliseconds', '           RF debug mask = 0x0'].join('\n');
}
function showHist(L, d) {
  if (d.fam === 'rt') return ''; const o = ['Index  Previous  Current  Switchover             Switchover', '       active    active   reason                 time', '-----  --------  -------  ----------             ----------']; d.hist.forEach((h, k) => { const t = new Date(T0 + h.t * 1000); o.push(`${lpad(k + 1, 4)}   ${lpad(h.old, 5)}     ${lpad(h.act, 4)}    ${pad(h.why, 23)}${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())} UTC ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`); }); return o.join('\n');
}
function showModule(L, d) {
  if (d.fam !== 'mod') return d.fam === 'rt' ? null : ['Switch  Ports    Model                Serial No.   MAC address     Hw Ver.       Sw Ver. ', '------  -----   ---------             -----------  --------------  -------       --------'].concat(Object.keys(d.mem).map(n => ` ${n}       ${pad(d.fam === 'stk' ? 41 : 17, 6)}  ${pad(PLAT[d.plat].model, 20)}  ${d.mem[n].sn}  ${d.mem[n].mac}  V02           17.12.04 `)).join('\n').trimEnd();
  const T = [[1, 24, '24-Port 10 Gigabit Ethernet (SFP+)', 'C9400-LC-24XS'], [2, 24, '24-Port 10 Gigabit Ethernet (SFP+)', 'C9400-LC-24XS'], [3, 10, 'Supervisor 1 XL Module', 'C9400-SUP-1XL'], [4, 10, 'Supervisor 1 XL Module', 'C9400-SUP-1XL']].filter(r => !d.mem[r[0]] || !d.mem[r[0]].dead), s = standby(L, d);
  const st = n => n < 3 || n === d.act ? 'ok' : L.t < d.mem[n].boot ? 'booting' : 'ok';
  return ['Chassis Type: C9407R', '', 'Mod Ports Card Type                                   Model          Serial No.', '---+-----+--------------------------------------+--------------+--------------', ...T.map(r => `${pad(r[0], 4)}${pad(r[1], 6)}${pad(r[2], 39)}${pad(r[3], 15)}${snOf(d.name, 'm' + r[0])}`), '', 'Mod MAC addresses                    Hw   Fw           Sw                 Status', '---+--------------------------------+----+------------+------------------+--------', ...T.map(r => { const m = macOf(d.name, 'm' + r[0]); return `${pad(r[0], 4)}${m.toUpperCase()} to ${m.toUpperCase().replace(/00$/, hex(r[1] - 1, 2).toUpperCase())}   2.0  17.12.1r     17.12.04           ${st(r[0])}`; }), '', 'Mod Redundancy Role     Operating Mode  Configured Mode  Redundancy Status', '---+-------------------+---------------+---------------+------------------', ...[3, 4].filter(n => !d.mem[n].dead).map(n => { const a = n === d.act, on = s != null && L.t >= d.mem[s].boot; return `${pad(n, 4)}${pad(a ? 'Active' : on ? 'Standby' : 'Disabled', 20)}${pad(on ? d.redRun : 'non-redundant', 16)}${pad(d.red, 17)}${rf(L, d, n).toLowerCase().replace(/\b[a-z]/g, x => x.toUpperCase())}`; })].join('\n');
}
const PSU = 3200, PSN = [1, 2, 5, 8]; // réserve par défaut : PS8 en N+1, PS5 à PS8 en N+N
function pwr(d) { const n = PSN.length, res = d.pwr === 'n+1' ? 1 : d.pwr === 'n+n' ? 2 : 0; return { cap: (n - res) * PSU, res, stby: PSN.slice(n - res) }; }
const LOAD = 5840;
function showPower(L, d) {
  if (d.fam !== 'mod') return null; const p = pwr(d); return ['Power                                                    Fan States', 'Supply  Model No              Type  Capacity  Status     1     2     3     4', '------  --------------------  ----  --------  ---------  -----------------------', ...PSN.map(k => `PS${pad(k, 6)}C9400-PWR-3200AC      ac    3200 W    ${pad(p.stby.includes(k) ? 'standby' : 'active', 11)}good  good  good  good`), '', `PS Current Configuration Mode : ${d.pwr === 'combined' ? 'Combined' : 'Redundant (' + d.pwr.toUpperCase() + ')'}`, `PS Current Operating State    : ${d.pwr === 'combined' ? 'Combined' : 'Redundant (' + d.pwr.toUpperCase() + ')'}`, '', `Power supplies currently active    : ${PSN.length - p.res}`, `Power supplies currently available : ${PSN.length}`, '', 'Power Summary                      Maximum', ' (in Watts)              Used     Available', '-------------            ------   ---------', `System Power             ${pad(LOAD, 9)}${p.cap}`, '-------------            ------   ---------', `Total                    ${pad(LOAD, 9)}${p.cap}`].join('\n');
}

// ================================================================ sorties « show » : pile et StackWise Virtual
// vu du châssis en récupération, c'est l'autre qui a disparu
function showSwitch(L, d, det, me) {
  if (d.split && d.split.recov && me === d.split.old) d = Object.assign({}, d, { act: me });
  if (d.fam === 'rt' || d.fam === 'mod') return null; const s = standby(L, d), M = Object.keys(d.mem).map(Number), o = [`Switch/Stack Mac Address : ${d.mac} - Local Mac Address`, 'Mac persistency wait time: Indefinite', '                                             H/W   Current', 'Switch#   Role    Mac Address     Priority Version  State ', '-------------------------------------------------------------------------------------'];
  for (const n of M) { const m = d.mem[n], a = n === d.act, st = rf(L, d, n), gone = m.dead || L.dead[m.ch] || (d.split && n !== d.act), role = a ? 'Active' : n === s ? 'Standby' : 'Member'; o.push(`${a ? '*' : ' '}${pad(n, 8)} ${pad(gone ? 'Member' : role, 8)}${gone ? '0000.0000.0000' : m.mac} ${lpad(gone ? 0 : m.prio, 5)}      ${gone ? '     ' : 'V02  '}  ${gone ? 'Removed' : L.t < m.boot ? 'Initializing' : st === 'STANDBY COLD-BULK' ? 'HA sync in progress' : 'Ready'}`); }
  if (det) { o.push('', '', '         Stack Port Status             Neighbors     ', 'Switch#  Port 1     Port 2           Port 1   Port 2 ', '--------------------------------------------------------'); const sv = !!d.svRun; for (const n of M) { const p = M.length > 1 ? M.find(x => x !== n) : null, up = p != null && alive(L, d, n) && alive(L, d, p) && !d.split; o.push(`  ${n}      ${pad(up ? 'OK' : 'DOWN', 11)}${pad(up && !sv ? 'OK' : 'DOWN', 17)}${pad(up ? p : 'None', 9)}${up && !sv ? p : 'None'}`); } } return o.join('\n');
}
function svRows(d, key) { const o = {}; for (const n of Object.keys(d.ifs).filter(x => isPhy(x) && d.ifs[x][key]).sort(ifSort)) (o[+n.match(/\d+/)[0]] ||= []).push(n); return o; }
function showSv(L, d) {
  if (d.fam !== 'svl') return null; const o = ['Stackwise Virtual Configuration:', '--------------------------------', `Stackwise Virtual : ${d.sv.on ? 'Enabled' : 'Disabled'}`]; if (!d.sv.on) return o.join('\n'); o.push(`Domain Number : ${d.sv.dom}`, '', 'Switch  Stackwise Virtual Link  Ports', '------  ----------------------  ------'); for (const [k, ps] of Object.entries(svRows(d, 'svl'))) ps.forEach((p, i) => o.push(`${pad(i ? '' : k, 8)}${pad(i ? '' : d.ifs[p].svl, 24)}${longIf(p)}`)); return o.join('\n');
}
const svState = (L, d, p) => { if (d.ifs[p].pend) return [L.c.up[d.name + '|' + p] ? 'U' : 'D', 'P']; const i = d.ifs[p], s = L.c.seg[d.name + '|' + p], u = !!L.c.up[d.name + '|' + p]; if (i.shut || !u) return ['D', i.shut ? 'S' : 'S']; if (!d.svRun) return ['U', 'P']; return ['U', s && L.D[s.d] && L.D[s.d].ifs[s.i].svl && L.D[s.d].name === d.name ? 'R' : 'T']; };
function showSvLink(L, d) {
  if (d.fam !== 'svl') return null; if (!d.sv.on) return 'Stackwise Virtual is not enabled'; const o = ['Stackwise Virtual Link(SVL) Information:', '----------------------------------------', 'Flags:', '------', 'Link Status', '-----------', 'U-Up D-Down', 'Protocol Status', '---------------', 'S-Suspended P-Pending E-Error T-Timeout R-Ready', '-----------------------------------------------', 'Switch  SVL     Ports                           Link-Status     Protocol-Status', '------  ---     -----                           -----------     ---------------'];
  for (const [k, ps] of Object.entries(svRows(d, 'svl'))) ps.forEach((p, i) => { const s = svState(L, d, p); o.push(`${pad(i ? '' : k, 8)}${pad(i ? '' : d.ifs[p].svl, 8)}${pad(longIf(p), 32)}${pad(s[0], 16)}${s[1]}`); }); return o.join('\n');
}
function showDad(L, d, n) {
  if (d.fam !== 'svl') return null; if (!d.sv.on) return 'Stackwise Virtual is not enabled'; const rows = svRows(d, 'dad'), o = [`In dual-active recovery mode: ${d.split && d.split.recov && n === d.split.old ? 'Yes' : 'No'}`, ...(d.split && d.split.recov && n === d.split.old ? ['Recovery mode triggered by: fast-hello'] : []), 'Recovery Reload: Enabled', '', 'Dual-Active-Detection Configuration:', '-------------------------------------', 'Switch  Dad port                        Status', '------  ------------                    ---------']; for (const [k, ps] of Object.entries(rows)) ps.forEach((p, i) => o.push(`${pad(i ? '' : k, 8)}${pad(longIf(p), 32)}${L.c.up[d.name + '|' + p] ? 'up' : 'down'}`)); return o.join('\n');
}

// ================================================================ sorties « show » : couche 2
const ranges = l => { const o = []; for (let k = 0; k < l.length; k++) { let j = k; while (l[j + 1] === l[j] + 1) j++; o.push(j - k > 1 ? `${l[k]}-${l[j]}` : j > k ? `${l[k]},${l[j]}` : `${l[k]}`); k = j; } return o.join(','); };
const actV = d => Object.keys(d.vlans).map(Number).sort((a, b) => a - b);
function ifStat(L, d, n) { const i = d.ifs[n]; return i.shut ? ['administratively down', 'down'] : L.c.up[d.name + '|' + n] ? ['up', 'up'] : ['down', 'down']; }
function showEth(L, d) {
  const po = Object.keys(d.ifs).filter(n => n.startsWith('Po')).sort(ifSort), o = ['Flags:  D - down        P - bundled in port-channel', '        I - stand-alone s - suspended', '        H - Hot-standby (LACP only)', '        R - Layer3      S - Layer2', '        U - in use      f - failed to allocate aggregator', '', '        M - not in use, minimum links not met', '        u - unsuitable for bundling', '        w - waiting to be aggregated', '        d - default port', '', '        A - formed by Auto LAG', '', '', `Number of channel-groups in use: ${po.length}`, `Number of aggregators:           ${po.length}`, '', 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+-----------------------------------------------'];
  for (const p of po) { const q = L.c.lp[d.name + '|' + p] || { ms: [], fl: {} }, i = d.ifs[p], u = L.c.up[d.name + '|' + p], m0 = q.ms[0] && d.ifs[q.ms[0]].cg.mode, pr = !m0 ? '-' : LACP(m0) ? 'LACP' : m0 === 'on' ? '-' : 'PAgP'; o.push(`${pad(p.slice(2), 7)}${pad(`${p}(${i.sw ? 'S' : 'R'}${u ? 'U' : 'D'})`, 14)}${lpad(pr, 6)}      ${q.ms.map(m => pad(`${m}(${q.fl[m]})`, 15)).join('')}`.trimEnd()); } return o.join('\n');
}
function stpBlock(L, d, v) {
  const t = L.c.stp[v] && L.c.stp[v].d[d.name]; if (!t || !d.vlans[v]) return null; const R = L.D[t.root], me = t.root === d.name, pr = (x => x == null ? 32768 : x)(R.stp.prio[v]) + v, my = (d.stp.prio[v] == null ? 32768 : d.stp.prio[v]);
  const ports = Object.entries(t.ports); for (const [n, i] of Object.entries(d.ifs)) if (isPhy(n) && ifUp(L, d.name, n) && (segOf(L, d.name, n) || {}).host && carries(i, v)) ports.push([n, { r: 'Desg', c: stpCost(speed(n)), edge: true }]); ports.sort((a, b) => ifSort(a[0], b[0]));
  return [`VLAN${String(v).padStart(4, '0')}`, `  Spanning tree enabled protocol ${d.stp.mode === 'mst' ? 'mstp' : 'rstp'}`, `  Root ID    Priority    ${pr}`, `             Address     ${R.mac}`, ...(me ? ['             This bridge is the root'] : [`             Cost        ${t.cost}`, `             Port        ${portNo(t.rp)} (${longIf(t.rp)})`]), '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '', `  Bridge ID  Priority    ${my + v}  (priority ${my} sys-id-ext ${v})`, `             Address     ${d.mac}`, '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '             Aging Time  300 sec', '', 'Interface           Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------', ...ports.map(([n, p]) => `${pad(n, 20)}${p.r} ${p.r === 'Altn' ? 'BLK' : 'FWD'} ${pad(p.c, 10)}${lpad('128.' + portNo(n), 8)} P2p${p.edge ? ' Edge' : ''} `)].join('\n');
}
const portNo = n => { const m = String(n).match(/\d+/g).map(Number); return n.startsWith('Po') ? 2088 + m[0] : (m[0] - 1) * 40 + (m[1] || 0) * 24 + m[m.length - 1]; };
const showStp = (L, d, v) => v != null ? (stpBlock(L, d, v) || `Spanning tree instance(s) for vlan ${v} does not exist.`) : actV(d).map(x => stpBlock(L, d, x)).filter(Boolean).join('\n\n\n');
function showStpRoot(L, d) { const o = ['                                        Root    Hello Max Fwd', 'Vlan                   Root ID          Cost    Time  Age Dly  Root Port', '---------------- -------------------- --------- ----- --- ---  ------------']; for (const v of actV(d)) { const t = L.c.stp[v] && L.c.stp[v].d[d.name]; if (!t) continue; const R = L.D[t.root]; o.push(`${pad('VLAN' + String(v).padStart(4, '0'), 17)}${lpad((R.stp.prio[v] == null ? 32768 : R.stp.prio[v]) + v, 5)} ${R.mac} ${lpad(t.cost, 9)}    2   20  15  ${t.rp || ''}`.trimEnd()); } return o.join('\n'); }
function showBlocked(L, d) { const o = ['Name                 Blocked Interfaces List', '-------------------- ------------------------------------']; let n = 0; for (const v of actV(d)) { const t = L.c.stp[v] && L.c.stp[v].d[d.name]; if (!t) continue; const b = Object.keys(t.ports).filter(p => t.ports[p].r === 'Altn').sort(ifSort); if (b.length) { o.push(`${pad('VLAN' + String(v).padStart(4, '0'), 21)}${b.join(', ')}`); n += b.length; } } return o.concat('', `Number of blocked ports (segments) in the system : ${n}`).join('\n'); }
function showVlan(L, d) { const o = ['VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------']; for (const v of actV(d)) { const ps = Object.keys(d.ifs).filter(n => isPhy(n) && d.ifs[n].sw && d.ifs[n].mode === 'access' && d.ifs[n].acc === v && !d.ifs[n].cg && !d.ifs[n].svl && !d.ifs[n].dad).sort(ifSort); for (let k = 0; k === 0 || k < ps.length; k += 4) o.push(k ? ' '.repeat(48) + ps.slice(k, k + 4).join(', ') : `${pad(v, 5)}${pad(d.vlans[v], 33)}active    ${ps.slice(0, 4).join(', ')}`.trimEnd()); } return o.join('\n'); }
function showTrunk(L, d) {
  const T = Object.keys(d.ifs).filter(n => !n.startsWith('Vl') && d.ifs[n].sw && d.ifs[n].mode === 'trunk' && !d.ifs[n].cg && ifUp(L, d.name, n)).sort(ifSort); if (!T.length) return ''; const al = i => i.allow ? ranges(i.allow) : '1-4094', ac = i => actV(d).filter(v => !i.allow || i.allow.includes(v)), H = h => `Port        ${h}`;
  return [H('Mode             Encapsulation  Status        Native vlan'), ...T.map(n => `${pad(n, 12)}${pad('on', 17)}${pad('802.1q', 15)}${pad('trunking', 14)}${d.ifs[n].native}`), '', H('Vlans allowed on trunk'), ...T.map(n => pad(n, 12) + al(d.ifs[n])), '', H('Vlans allowed and active in management domain'), ...T.map(n => pad(n, 12) + ranges(ac(d.ifs[n]))), '', H('Vlans in spanning tree forwarding state and not pruned'), ...T.map(n => pad(n, 12) + (ranges(ac(d.ifs[n]).filter(v => !blocked(L, v, d.name, n))) || 'none'))].join('\n');
}
function showIfStatus(L, d) { return ['Port         Name               Status       Vlan       Duplex  Speed Type'].concat(Object.keys(d.ifs).filter(n => isPhy(n) || n.startsWith('Po')).sort(ifSort).map(n => { const i = d.ifs[n], u = ifUp(L, d.name, n); return `${pad(n, 13)}${pad(i.desc.slice(0, 18), 19)}${pad(i.shut ? 'disabled' : u ? 'connected' : 'notconnect', 13)}${pad(i.svl || i.dad ? 'routed' : !i.sw ? 'routed' : i.mode === 'trunk' ? 'trunk' : i.acc, 11)}${pad(u ? (n.startsWith('Gi') ? 'a-full' : 'full') : n.startsWith('Gi') ? 'auto' : 'full', 6)}${lpad(n.startsWith('Gi') ? (u ? 'a-1000' : 'auto') : '10G', 7)} ${n.startsWith('Gi') ? '10/100/1000BaseTX' : n.startsWith('Te') ? 'SFP-10GBase-SR' : 'N/A'}`; })).join('\n'); }
const showDesc = (L, d) => ['Interface                      Status         Protocol Description'].concat(Object.keys(d.ifs).sort(ifSort).map(n => { const s = ifStat(L, d, n); return `${pad(n, 31)}${pad(s[0] === 'administratively down' ? 'admin down' : s[0], 15)}${pad(s[1], 9)}${d.ifs[n].desc}`.trimEnd(); })).join('\n');
function showCdp(L, d) {
  const o = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone, ', '                  D - Remote, C - CVTA, M - Two-port Mac Relay ', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID']; let k = 0; const f = n => n.slice(0, 2) === 'Gi' ? 'Gig ' + n.slice(2) : 'Ten ' + n.slice(2);
  for (const n of Object.keys(d.ifs).filter(isPhy).sort(ifSort)) { const s = segOf(L, d.name, n); if (!s || s.host || !ifUp(L, d.name, n) || s.d === d.name || d.ifs[n].svl || d.ifs[n].dad) continue; k++; const p = L.D[s.d]; o.push(`${pad(p.host, 17)}${pad(f(n), 18)}${pad(120 + hash(d.name + n) % 60, 13)}${pad(p.fam === 'rt' ? 'R S I' : p.routing ? 'R S I' : 'S I', 10)}${pad(p.plat === 'C8300' ? 'C8300-1N1' : PLAT[p.plat].model.slice(0, 9), 10)}${f(s.i)}`); } return o.concat('', `Total cdp entries displayed : ${k}`).join('\n');
}

// ================================================================ sorties « show » : couche 3
const secs = L => (0.2 + (hash('h' + Math.floor(L.t)) % 2700) / 1000).toFixed(3), exp = (L, k) => (7 + (hash(k + Math.floor(L.t)) % 3900) / 1000).toFixed(3);
const fhOf = (L, d) => L.c.fh.filter(m => m.d === d.name).sort((a, b) => ifSort(a.i, b.i) || a.g - b.g);
function showStandby(L, d, brief) {
  const M = fhOf(L, d); if (brief) return M.length ? ['                     P indicates configured to preempt.', '                     |', 'Interface   Grp  Pri P State   Active          Standby         Virtual IP', ...M.map(m => `${pad(m.i, 12)}${pad(m.g, 5)}${pad(m.prio, 4)}${m.pre ? 'P' : ' '} ${pad(m.state, 8)}${pad(m.state === 'Active' ? 'local' : m.act ? n2ip(m.act.ip) : 'unknown', 16)}${pad(m.state === 'Standby' ? 'local' : m.sby ? n2ip(m.sby.ip) : 'unknown', 16)}${m.vip != null ? n2ip(m.vip) : 'unknown'}`)].join('\n') : '';
  return M.map(m => { const me = m.state === 'Active', a = m.act, s = m.sby, h = m.h; return [`${longIf(m.i)} - Group ${m.g}${m.ver === 2 ? ' (version 2)' : ''}`, `  State is ${m.up ? m.state : 'Init (interface down)'}`, `    ${pl(m.n, 'state change')}, last state change ${hms(L.t - m.since)}`, ...(h.trk.map(t => `    Track object ${t.o} state ${L.c.trk[d.name + '|' + t.o] ? 'Up' : 'Down'} decrement ${t.dec}`)), `  Virtual IP address is ${m.vip != null ? n2ip(m.vip) : 'unknown'}`, `  Active virtual MAC address is ${a ? HMAC(m) : 'unknown'} (MAC ${me ? '' : 'Not '}In Use)`, `    Local virtual MAC address is ${HMAC(m)} (v${m.ver} default)`, '  Hello time 3 sec, hold time 10 sec', ...(m.up ? [`    Next hello sent in ${secs(L)} secs`] : []), `  Preemption ${m.pre ? 'enabled' + (h.dly ? `, delay min ${h.dly} secs` : '') : 'disabled'}`, `  Active router is ${me ? 'local' : a ? `${n2ip(a.ip)}, priority ${a.prio} (expires in ${exp(L, a.k)} sec)` : 'unknown'}`, `  Standby router is ${m.state === 'Standby' ? 'local' : s ? `${n2ip(s.ip)}, priority ${s.prio} (expires in ${exp(L, s.k)} sec)` : 'unknown'}`, `  Priority ${m.prio} (${h.prio === 100 ? 'default 100' : 'configured ' + h.prio})`, `  Group name is "hsrp-${m.i}-${m.g}" (default)`, `  FLAGS: ${me ? 1 : 0}/1`].join('\n'); }).join('\n');
}
const showIpBrief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(d.ifs).sort(ifSort).map(n => { const i = d.ifs[n], s = ifStat(L, d, n); return `${pad(longIf(n).length > 22 ? n : longIf(n), 23)}${pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16)}YES ${pad(i.ip != null ? 'manual' : 'unset', 7)}${pad(s[0], 22)}${s[1]}`; })).join('\n');
function showNbr(L, d) { if (!d.ospf) return ''; const A = L.c.adj[d.name].slice().sort((a, b) => ifSort(b.i, a.i)); if (!A.length) return ''; return ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'].concat(A.map(a => { const p = d.ifs[a.i].net === 'point-to-point', dr = a.ip > d.ifs[a.i].ip; return `${pad(n2ip(a.rid), 16)}${lpad(p ? 0 : 1, 3)}   ${pad(p ? 'FULL/  -' : dr ? 'FULL/DR' : 'FULL/BDR', 16)}00:00:${two(31 + hash(a.d + a.i + Math.floor(L.t / 3)) % 9)}    ${pad(n2ip(a.ip), 16)}${longIf(a.i)}`; })).join('\n'); }
const nsfLines = d => [...(d.ospf.nsf ? [` ${d.ospf.nsf === 'ietf' ? 'IETF ' : ''}Non-Stop Forwarding enabled`] : []), ` IETF NSF helper support ${d.ospf.helper === false ? 'disabled' : 'enabled'}`, ` Cisco NSF helper support ${d.ospf.helper === false ? 'disabled' : 'enabled'}`];
function showNsf(L, d) { if (!d.ospf) return ''; const h = d.hist[d.hist.length - 1], done = h && d.ospf.nsf && h.mode === 'sso'; return [`Routing Process "ospf ${d.ospf.id}"`, ...nsfLines(d), ...(done ? [`Last NSF restart ${hms(L.t - h.t)} ago (took 2 secs)`] : []), '  OSPF restart state is NO_RESTART', `  Handle ${1786466000 + d.ospf.id}, Router ID ${n2ip(rid(d))}, checkpoint Router ID 0.0.0.0`, '  Config wait timer interval 10, timer not running', '  Dbase wait timer interval 120, timer not running'].join('\n'); }
function showOspf(L, d) { if (!d.ospf) return '%OSPF: Router process is not running, not enough memory'.replace(/ is not.*/, ' is not configured'); const n = Object.keys(d.ifs).filter(k => inOspf(d, k) != null).length; return [` Routing Process "ospf ${d.ospf.id}" with ID ${n2ip(rid(d))}`, ` Start time: 00:00:09.412, Time elapsed: ${hms(L.t - d.up0)}`, ' Supports only single TOS(TOS0) routes', ' Supports opaque LSA', ' Supports Link-local Signaling (LLS)', ' Supports area transit capability', ' Event-log enabled, Maximum number of events: 1000, Mode: cyclic', ' Router is not originating router-LSAs with maximum metric', ' Initial SPF schedule delay 50 msecs', ' Minimum hold time between two consecutive SPFs 200 msecs', ' Maximum wait time between two consecutive SPFs 5000 msecs', ' Number of areas in this router is 1. 1 normal 0 stub 0 nssa', ...nsfLines(d), ` Reference bandwidth unit is ${d.ospf.ref || 100} mbps`, '    Area BACKBONE(0)', `        Number of interfaces in this area is ${n}`, '\tArea has no authentication', `\tSPF algorithm executed ${7 + d.nsw} times`].join('\n'); }
const showOspfBr = (L, d) => !d.ospf ? '' : ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C'].concat(Object.keys(d.ifs).filter(n => inOspf(d, n) != null).sort(ifSort).map(n => { const i = d.ifs[n], a = L.c.adj[d.name].filter(x => x.i === n), lo = n.startsWith('Lo'), st = lo ? 'LOOP' : !ifUp(L, d.name, n) ? 'DOWN' : i.net === 'point-to-point' ? 'P2P' : a.length && a[0].ip > i.ip ? 'BDR' : 'DR'; return `${pad(n, 13)}${pad(d.ospf.id, 6)}${pad(0, 16)}${pad(n2ip(i.ip) + '/' + lenOf(i.mask), 19)}${pad(lo ? 1 : oCost(d, n), 6)}${pad(st, 6)}${a.length}/${a.length}`; })).join('\n');
function showRoute(L, d, only, ip) {
  let R = L.c.rt[d.name] || []; if (ip != null) { const r = lookup(L, d.name, ip); if (!r) return '% Network not in table'; const o = r.code[0] === 'O'; return [`Routing entry for ${n2ip(r.p)}/${lenOf(r.m)}`, `  Known via "${o ? 'ospf ' + d.ospf.id : r.code[0] === 'S' ? 'static' : 'connected'}", distance ${r.ad}, metric ${r.me}${o ? ', type intra area' : ' (connected, via interface)'}`, ...(o ? [`  Last update from ${n2ip(r.nh[0].ip)} on ${longIf(r.nh[0].i)}, ${hms(L.t - (r.age || 0))} ago`] : []), '  Routing Descriptor Blocks:', ...r.nh.flatMap((h, k) => [`  ${k ? ' ' : '*'} ${h.ip != null ? n2ip(h.ip) + (o ? `, from ${n2ip(h.ip)}, ${hms(L.t - (r.age || 0))} ago, via ${longIf(h.i)}` : '') : 'directly connected, via ' + longIf(h.i)}`, `      Route metric is ${r.me}, traffic share count is 1`])].join('\n'); }
  const df = R.find(r => r.m === 0), o = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2', '       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP', '       * - candidate default, U - per-user static route', '', df ? `Gateway of last resort is ${n2ip(df.nh[0].ip)} to network 0.0.0.0` : 'Gateway of last resort is not set', '']; if (only) R = R.filter(r => r.code[0] === only);
  const line = (r, w) => { const h = `${pad(r.code, w)}${n2ip(r.p)}/${lenOf(r.m)} `; if (r.nh[0].ip == null) return [h + `is directly connected, ${longIf(r.nh[0].i)}`]; const t = x => `[${r.ad}/${r.me}] via ${n2ip(x.ip)}${r.code[0] === 'O' ? `, ${hms(L.t - (r.age || 0))}, ${longIf(x.i)}` : ''}`; return r.nh.map((x, k) => k ? ' '.repeat(h.length) + t(x) : h + t(x)); };
  if (df && (!only || df.code[0] === only)) o.push(...line(df, 6)); const by = {}; for (const r of R) { if (r.m === 0) continue; const a = r.p >>> 24, c = a < 128 ? 8 : a < 192 ? 16 : 24, k = netOf(r.p, maskOf(c)) + '/' + c; (by[k] ||= []).push(r); }
  for (const k of Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b))) { const l = by[k].sort((a, b) => a.p - b.p || lenOf(a.m) - lenOf(b.m)), ms = new Set(l.map(r => r.m)).size, [p, c] = k.split('/'); o.push(`      ${n2ip(+p)}/${c} is ${ms > 1 ? 'variably ' : ''}subnetted, ${pl(l.length, 'subnet')}${ms > 1 ? `, ${ms} masks` : ''}`); for (const r of l) o.push(...line(r, 9)); } return o.join('\n');
}
const showCef = (L, d, ip) => { const r = lookup(L, d.name, ip); if (!r) return '%No prefix found'; return [`${n2ip(r.p)}/${lenOf(r.m)}`, ...r.nh.map(h => h.ip != null ? `  nexthop ${n2ip(h.ip)} ${longIf(h.i)}` : `  attached to ${longIf(h.i)}`)].join('\n'); };
const showTrack = (L, d) => Object.entries(d.trk).map(([n, t]) => [`Track ${n}`, `  Interface ${longIf(t.ifn)} line-protocol`, `  Line protocol is ${L.c.trk[d.name + '|' + n] ? 'Up' : 'Down (hw down)'}`, `    1 change, last change ${hms(L.t)}`, ...fhOf(L, d).filter(m => m.h.trk.some(x => x.o === +n)).flatMap((m, k) => [...(k ? [] : ['  Tracked by:']), `    HSRP ${longIf(m.i)} ${m.g}`])].join('\n')).join('\n');
const showLog = d => ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '    Console logging: level debugging', `    Buffer logging:  level debugging, ${d.log.length} messages logged`, '', 'Log Buffer (102400 bytes):', ''].concat(d.log).join('\n');
const showVersion = (L, d) => ['Cisco IOS XE Software, Version 17.12.04', IMG(d), '', `${d.host} uptime is ${longUp(L.t - d.up0)}`, `System returned to ROM by ${d.nsw ? 'SSO Switchover' : 'reload'}`, 'System image file is "bootflash:packages.conf"', '', ...(d.fam === 'rt' ? [] : ['Technology Package License Information:', '', '------------------------------------------------------------------------------', 'Technology-package                                     Technology-package', 'Current                        Type                       Next reboot', '------------------------------------------------------------------------------', 'network-advantage   \tSmart License                 \t network-advantage', 'dna-advantage       \tSubscription Smart License    \t dna-advantage', '']), `cisco ${PLAT[d.plat].model} processor with 1868217K/6147K bytes of memory.`, `Processor board ID ${snOf(d.name, 'b')}`, '', 'Configuration register is 0x102'].join('\n');

// ================================================================ sorties « show » : détail d'une interface, inventaire, protocoles
function showIf(L, d, n) {
  const i = d.ifs[n], s = ifStat(L, d, n), mac = macOf(d.name, n), po = n.startsWith('Po'), vl = n.startsWith('Vl'), lo = n.startsWith('Lo'), bw = lo ? 8000000 : vl ? 1000000 : po ? Math.max(1, Object.values((L.c.lp[d.name + '|' + n] || { fl: {} }).fl).filter(x => x === 'P').length) * 10000000 : speed(n) * 1000, tail = i.shut ? 'disabled' : s[1] === 'up' ? 'connected' : 'notconnect';
  return [`${longIf(n)} is ${s[0]}, line protocol is ${s[1]}${isPhy(n) || po ? ` (${tail})` : ''}`, `  Hardware is ${lo ? 'Loopback' : vl ? 'Ethernet SVI' : po ? 'EtherChannel' : n.startsWith('Te') ? 'Ten Gigabit Ethernet' : 'Gigabit Ethernet'}${lo ? '' : `, address is ${mac} (bia ${mac})`}`, ...(i.desc ? ['  Description: ' + i.desc] : []), ...(i.ip != null ? [`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`] : []),
    `  MTU ${lo ? 1514 : 1500} bytes, BW ${bw} Kbit/sec, DLY ${lo ? 5000 : 10} usec, `, '     reliability 255/255, txload 1/255, rxload 1/255', `  Encapsulation ${lo ? 'LOOPBACK' : 'ARPA'}, loopback not set`, ...(isPhy(n) ? [`  Full-duplex, ${n.startsWith('Te') ? '10Gb/s' : '1000Mb/s'}, link type is auto, media type is ${n.startsWith('Te') ? 'SFP-10GBase-SR' : '10/100/1000BaseTX'}`] : []),
    ...(po ? [`  Members in this channel: ${Object.entries((L.c.lp[d.name + '|' + n] || { fl: {} }).fl).filter(([, f]) => f === 'P').map(([m]) => m).join(' ')} `] : []), `  Last clearing of "show interface" counters never`, `  5 minute input rate ${s[1] === 'up' && !lo ? 1000 * (200 + hash(d.name + n) % 9000) : 0} bits/sec, ${s[1] === 'up' && !lo ? 40 + hash(n + d.name) % 900 : 0} packets/sec`, `  5 minute output rate ${s[1] === 'up' && !lo ? 1000 * (200 + hash('o' + d.name + n) % 9000) : 0} bits/sec, ${s[1] === 'up' && !lo ? 40 + hash('p' + n + d.name) % 900 : 0} packets/sec`, '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored', '     0 output errors, 0 collisions, 1 interface resets'].join('\n');
}
function showInv(L, d) {
  const it = (n, de, pid, sn) => `NAME: "${n}", DESCR: "${de}"\nPID: ${pad(pid, 18)}, VID: V02  , SN: ${sn}\n`; if (d.fam === 'mod') return [it('Chassis', 'Cisco Catalyst 9400 Series 7 Slot Chassis', 'C9407R', snOf(d.name, 'b')), ...[1, 2].map(k => it('Slot ' + k + ' Linecard', 'Cisco Catalyst 9400 Series 24-Port 10 Gigabit Ethernet (SFP+)', 'C9400-LC-24XS', snOf(d.name, 'm' + k))), ...[3, 4].filter(k => !d.mem[k].dead).map(k => it('Slot ' + k + ' Supervisor', 'Cisco Catalyst 9400 Series Supervisor 1 XL Module', 'C9400-SUP-1XL', snOf(d.name, 'm' + k))), ...PSN.map(k => it('Power Supply Module ' + k, 'Cisco Catalyst 9400 Series 3200W AC Power Supply', 'C9400-PWR-3200AC', snOf(d.name, 'p' + k)))].join('\n').trimEnd();
  const M = PLAT[d.plat].model; if (d.fam === 'rt') return it('Chassis', `Cisco ${M} Chassis`, M, snOf(d.name, 'b')).trimEnd(); return [it(Object.keys(d.mem).length > 1 ? 'c95xx Stack'.replace('c95xx', d.fam === 'svl' ? 'c95xx' : 'c93xx') : 'Switch ' + d.act, M, M, d.mem[d.act].sn), ...Object.keys(d.mem).filter(k => alive(L, d, +k)).map(k => it('Switch ' + k, M, M, d.mem[k].sn))].join('\n').trimEnd();
}
function showProto(L, d) {
  if (!d.ospf) return '*** IP Routing is NSF aware ***\n'; const q = d.ospf, all = Object.keys(d.ifs).filter(n => inOspf(d, n) != null), P = all.filter(n => passive(d, n)).sort(ifSort), g = [...new Map(L.c.adj[d.name].map(a => [a.rid, a])).values()];
  return ['*** IP Routing is NSF aware ***', '', `Routing Protocol is "ospf ${q.id}"`, '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', `  Router ID ${n2ip(rid(d))}`, '  Number of areas in this router is 1. 1 normal 0 stub 0 nssa', `  Maximum path: ${q.maxp || 4}`, '  Routing for Networks:', ...q.nets.map(w => `    ${n2ip(w.ip)} ${n2ip(w.wc)} area ${w.area}`), '  Routing on Interfaces Configured Explicitly (Area 0):', ...all.filter(n => d.ifs[n].osp).sort(ifSort).map(n => '    ' + longIf(n)), ...(P.length ? ['  Passive Interface(s):', ...P.map(n => '    ' + longIf(n))] : []), '  Routing Information Sources:', '    Gateway         Distance      Last Update', ...g.map(a => `    ${pad(n2ip(a.rid), 16)}     110      ${hms(L.t - ((L.st.adj[`${d.name}|${a.i}|${a.d}`] || { t: 0 }).t))}`), '  Distance: (default is 110)'].join('\n');
}

// ================================================================ configuration en texte
function runIf(d, n) {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc); if (i.svl) o.push(' stackwise-virtual link ' + i.svl); if (i.dad) o.push(' stackwise-virtual dual-active-detection'); const l2p = isPhy(n) || n.startsWith('Po');
  if (l2p && d.fam !== 'rt' && !i.sw) o.push(' no switchport'); if (l2p && i.sw) { if (i.acc !== 1) o.push(' switchport access vlan ' + i.acc); if (i.native !== 1) o.push(' switchport trunk native vlan ' + i.native); if (i.allow) o.push(' switchport trunk allowed vlan ' + ranges(i.allow)); if (i.mode === 'trunk') o.push(' switchport mode trunk'); else if (i.acc !== 1) o.push(' switchport mode access'); }
  if (i.ip != null) o.push(` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}`); else if (!i.sw && !i.svl && !i.dad) o.push(' no ip address'); if (i.net) o.push(' ip ospf network ' + i.net); if (i.osp) o.push(` ip ospf ${i.osp} area ${i.ospArea || 0}`); if (i.ocost) o.push(' ip ospf cost ' + i.ocost); if (i.shut) o.push(' shutdown'); if (i.cg) o.push(` channel-group ${i.cg.id} mode ${i.cg.mode}`);
  if (i.hsv === 2) o.push(' standby version 2'); for (const h of Object.values(i.hs)) { const p = ` standby ${h.g} `; if (h.ip != null) o.push(p + 'ip ' + n2ip(h.ip)); if (h.prio !== 100) o.push(p + 'priority ' + h.prio); if (h.pre) o.push(p + 'preempt' + (h.dly ? ' delay minimum ' + h.dly : '')); h.trk.forEach(t => o.push(p + `track ${t.o} decrement ${t.dec}`)); } return o.join('\n');
}
function runCfg(d) {
  const o = [], b = (...x) => { x = x.filter(Boolean); if (x.length) o.push(...x, '!'); }; b('version 17.12'); b('hostname ' + d.host); if (d.fam !== 'rt') for (const [k, p] of Object.entries(d.prios)) b(`switch ${k} priority ${p}`); if (d.sv.on) b('stackwise-virtual', ' domain ' + d.sv.dom); if (d.fam !== 'rt') b(d.routing && 'ip routing');
  if (d.pwr !== 'combined') b(`power redundancy-mode redundant ${d.pwr}`); if (d.fam !== 'rt') { b('spanning-tree mode ' + d.stp.mode, 'spanning-tree extend system-id', ...Object.entries(Object.entries(d.stp.prio).reduce((a, [v, p]) => { (a[p] ||= []).push(+v); return a; }, {})).map(([p, v]) => `spanning-tree vlan ${ranges(v.sort((x, y) => x - y))} priority ${p}`)); if (d.fam !== 'rt') b('redundancy', ' mode ' + d.red); }
  for (const v of actV(d)) if (v !== 1) b('vlan ' + v, d.vlans[v] !== 'VLAN' + String(v).padStart(4, '0') && ' name ' + d.vlans[v]); for (const [k, t] of Object.entries(d.trk)) b(`track ${k} interface ${longIf(t.ifn)} line-protocol`); for (const n of Object.keys(d.ifs).sort((x, y) => (x.startsWith('Vl') ? 1 : 0) - (y.startsWith('Vl') ? 1 : 0) || (x.startsWith('Po') ? 0 : 1) - (y.startsWith('Po') ? 0 : 1) || ifSort(x, y))) b(runIf(d, n));
  if (d.ospf) { const q = d.ospf; b('router ospf ' + q.id, q.rid != null && ' router-id ' + n2ip(q.rid), q.ref && ' auto-cost reference-bandwidth ' + q.ref, q.nsf && ' nsf' + (q.nsf === 'ietf' ? ' ietf' : ''), q.helper === false && ' nsf cisco helper disable', q.helper === false && ' nsf ietf helper disable', q.pdef && ' passive-interface default', ...q.pas.map(n => ' passive-interface ' + longIf(n)), ...q.act.map(n => ' no passive-interface ' + longIf(n)), ...q.nets.map(w => ` network ${n2ip(w.ip)} ${n2ip(w.wc)} area ${w.area}`), q.dflt && ' default-information originate'); }
  for (const r of d.routes) o.push(`ip route ${n2ip(r.p)} ${n2ip(r.m)} ${n2ip(r.nh)}${r.ad !== 1 ? ' ' + r.ad : ''}`); if (d.routes.length) o.push('!'); o.push('end'); return o.join('\n');
}

// ================================================================ lecture seule pour les objectifs et les jeux
const api = {
  D: (L, n) => L.D[(L.CH[n] || {}).dev || n], ifc: (L, d, i) => (api.D(L, d) || { ifs: {} }).ifs[i], up: (L, d, i) => ifUp(L, (L.CH[d] || {}).dev || d, i), rf: (L, n, k) => { const d = api.D(L, n); return rf(L, d, k); }, peer: (L, n) => { const d = api.D(L, n), s = standby(L, d); return s == null ? null : rf(L, d, s); },
  role: (L, d, i, g) => (L.c.fh.find(m => m.d === d && m.i === i && m.g === g) || {}).state || null, root: (L, v, d) => (((L.c.stp[v] || {}).d || {})[d] || {}).root, blocked: (L, v, d) => Object.entries((((L.c.stp[v] || {}).d || {})[d] || { ports: {} }).ports).filter(([, p]) => p.r === 'Altn').map(([n]) => n),
  adj: (L, d) => L.c.adj[d] || [], rt: (L, d, ip) => lookup(L, d, ip2n(ip)), po: (L, d, p) => L.c.lp[d + '|' + p] || { fl: {}, ms: [] }, flow, spof, what, kill, faults, ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), saved: (L, ...n) => n.every(x => { const d = api.D(L, x); return d && !d.dirty; }), ip2n, n2ip,
};
Object.assign(X, { PLAT, createLab, snapshot, restore, tick, advance, compute, api, emit, ev, flow, lookup, route, what, kill, spof, faults, linkName, res, segOf, ifUp, dual, copy, memOf, standby, rf, alive, devDown, swact, reloadCh, saveCfg, mkIf, svPorts, inOspf, rid, LOAD, pwr, PSU,
  ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, cidr, hash, hms, pad, lpad, clone, normIf, longIf, ifSort, isPhy, ranges, fmtClock, nowMs, runCfg, runIf,
  show: { red: showRed, redStates: showRedStates, hist: showHist, module: showModule, power: showPower, sw: showSwitch, sv: showSv, svLink: showSvLink, dad: showDad, eth: showEth, stp: showStp, stpRoot: showStpRoot, blocked: showBlocked, vlan: showVlan, trunk: showTrunk, ifStatus: showIfStatus, desc: showDesc, cdp: showCdp, standby: showStandby, ipBrief: showIpBrief, nbr: showNbr, nsf: showNsf, ospf: showOspf, ospfBr: showOspfBr, route: showRoute, cef: showCef, track: showTrack, log: showLog, version: showVersion, iface: showIf, inv: showInv, proto: showProto } });
})(typeof window !== 'undefined' ? window : globalThis);
