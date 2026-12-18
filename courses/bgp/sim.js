/* Uptime — cours BGP : modèle pur (sans DOM) d'un réseau BGP-4 de style Cisco IOS / IOS XE.
   Sessions eBGP/iBGP (TCP 179, MD5, update-source, ebgp-multihop, GTSM, maximum-prefix), attributs, algorithme de
   meilleur chemin, politiques (prefix-list, as-path access-list, community-list, route-map), communautés, validation
   d'origine RPKI (ROV) contre un cache RTR, acheminement (ping, traceroute) et sérialisation (snapshot / restore).
   L'interpréteur CLI vit dans engine.js et se branche sur G.BGPS (NS.session / NS.exec). */
(function (G) {
'use strict';
const NS = G.BGPS = G.BGPS || {};

// ---------------------------------------------------------------- outils d'adressage
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pk = (p, m) => n2ip(p) + '/' + bits(m);
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const hms = s => { s = Math.max(0, s | 0); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null']];
function normIf(t) { const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(); const h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const clone = o => JSON.parse(JSON.stringify(o));
const parsePfx = s => { const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(String(s || '')); if (!m || +m[2] > 32) return null; const a = ip2n(m[1]); if (a == null) return null; const len = +m[2]; return { p: netOf(a, len2mask(len)), len, m: len2mask(len) }; };

// ---------------------------------------------------------------- communautés (RFC 1997, RFC 7999)
// Valeur 32 bits : 16 bits d'ASN, 16 bits de valeur. Communautés bien connues : no-export, no-advertise, local-AS (no-export-subconfed), blackhole.
const WK = { 'no-export': 0xFFFFFF01, 'no-advertise': 0xFFFFFF02, 'local-AS': 0xFFFFFF03, 'internet': 0, 'blackhole': 0xFFFF029A, 'gshut': 0xFFFF0000 };
const WKN = { 0xFFFFFF01: 'no-export', 0xFFFFFF02: 'no-advertise', 0xFFFFFF03: 'local-AS' };
function parseComm(s) {
  const t = String(s || '');
  const w = Object.keys(WK).find(k => k.toLowerCase() === t.toLowerCase()); if (w) return WK[w];
  let m = /^(\d{1,5}):(\d{1,5})$/.exec(t); if (m && +m[1] <= 65535 && +m[2] <= 65535) return (+m[1] * 65536 + +m[2]) >>> 0;
  m = /^\d{1,10}$/.exec(t); if (m && +t <= 4294967295) return +t >>> 0;
  return null;
}
const commStr = (v, newfmt) => WKN[v] || (newfmt ? `${v >>> 16}:${v & 0xFFFF}` : String(v >>> 0));

// ---------------------------------------------------------------- routeurs
function mkIf(name) { return { name, ip: null, mask: null, shut: false, desc: '' }; }
function mkR(name) { return { name, host: name, ifs: {}, routes: [], pl: {}, rm: {}, aspl: {}, cl: {}, cnf: { newfmt: false }, bgp: null, log: [], out: [], applied: null, startup: null, init: null }; }
function mkBgp(asn) { return { asn, rid: null, nb: {}, pg: {}, nets: [], aggs: [], redist: {}, deflp: 100, rpki: {}, pv: 'on', mpaths: 1, acm: false, asIgn: false, ka: 60, hold: 180 }; }
const snap = r => clone({ pl: r.pl, rm: r.rm, aspl: r.aspl, cl: r.cl, nb: r.bgp ? Object.fromEntries(Object.keys(r.bgp.nb).map(k => { const n = nbE(r.bgp, k); return [k, { rmIn: n.rmIn, rmOut: n.rmOut, plIn: n.plIn, plOut: n.plOut, flIn: n.flIn, flOut: n.flOut }]; })) : {} });
// Voisin effectif : réglages du peer-group, surchargés par ceux posés directement sur le voisin
function nbE(b, ip) { const n = b && b.nb[ip]; if (!n || !n.pg || !b.pg || !b.pg[n.pg]) return n; const o = { ...b.pg[n.pg] }; for (const [k, v] of Object.entries(n)) if (v != null && v !== '') o[k] = v; o.ip = n.ip; return o; }

function createLab(spec) {
  const L = { spec, R: {}, st: { up: {}, t: {}, errs: {}, ver: 1, pfx: {}, warn: {} }, quiet: true, mute: false, c: null };
  for (const [rn, rs] of Object.entries(spec.routers)) { if (rs.kind === 'linux') { L.R[rn] = mkHost(rn, rs); continue; } const r = mkR(rn); for (const [ifn, v] of Object.entries(rs.ifs || {})) { const i = mkIf(ifn); if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); } r.ifs[ifn] = i; } L.R[rn] = r; }
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg && rs.kind !== 'linux') { const S = NS.session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') NS.exec(S, t); } }
  for (const r of Object.values(L.R)) { if (r.kind === 'linux') continue; r.applied = snap(r); r.startup = r.init = runText(r); }
  L.quiet = false; compute(L); for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
// Sérialisation : tout l'état des routeurs (configuration, configuration appliquée, startup-config, journal) et l'état des sessions.
function snapshot(L) { return JSON.stringify({ v: 1, R: Object.fromEntries(Object.entries(L.R).map(([k, r]) => [k, { ...r, out: [] }])), st: L.st }); }
function restore(spec, s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s;
  if (!o || o.v !== 1 || !o.R) throw new Error('instantané BGP incompatible');
  const L = { spec, R: o.R, st: Object.assign({ up: {}, t: {}, errs: {}, ver: 1, pfx: {}, warn: {} }, o.st), quiet: false, mute: true, c: null };
  for (const r of Object.values(L.R)) { r.out = []; r.cl ||= {}; r.cnf ||= { newfmt: false }; if (r.bgp) { r.bgp.rpki ||= {}; r.bgp.pv ||= 'on'; r.bgp.pg ||= {}; } }
  compute(L); L.mute = false; for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}

// ---------------------------------------------------------------- RIB de base (connectées, locales, statiques)
const ifUp = i => i && !i.shut && i.ip != null;
function baseRib(r) {
  const out = [];
  for (const i of Object.values(r.ifs)) if (ifUp(i)) { out.push({ p: netOf(i.ip, i.mask), m: i.mask, ifn: i.name, code: 'C', ad: 0 }); if (i.mask !== 0xFFFFFFFF) out.push({ p: i.ip, m: 0xFFFFFFFF, ifn: i.name, code: 'L', ad: 0 }); }
  for (const s of r.routes) {
    if (s.ifn === 'Nu0') { if (!out.some(e => e.p === s.p && e.m === s.m && e.ad <= 1)) out.push({ p: s.p, m: s.m, ifn: 'Nu0', code: 'S', ad: 1, null0: true }); continue; }
    const c = out.find(e => e.code === 'C' && netOf(s.nh, e.m) === e.p);
    if (c && !out.some(e => e.p === s.p && e.m === s.m && e.ad <= 1)) out.push({ p: s.p, m: s.m, ifn: c.ifn, nh: s.nh, code: 'S', ad: 1 });
  }
  return out;
}
const lpm = (rib, ip) => { let b = null; for (const e of rib) if (netOf(ip, e.m) === e.p && (!b || e.m > b.m || (e.m === b.m && e.ad < b.ad))) b = e; return b; };
function owner(L, ip) { for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (ifUp(i) && i.ip === ip) return r; return null; }
function rid(r) { if (r.bgp && r.bgp.rid != null) return r.bgp.rid; let lo = null, any = null; for (const i of Object.values(r.ifs)) { if (!ifUp(i)) continue; if (i.name.startsWith('Lo')) { if (lo == null || i.ip > lo) lo = i.ip; } else if (any == null || i.ip > any) any = i.ip; } return lo ?? any ?? 0; }
// Hôte (non routeur, ex. cache RPKI) joignable depuis rn en ne suivant que les routes connectées et statiques
function hostReach(L, rn, ip) {
  let cur = rn;
  for (let t = 0; t < 8; t++) {
    const r = L.R[cur], rb = baseRib(r), e = lpm(rb, ip); if (!e || e.null0) return false;
    if (e.code === 'C' || e.code === 'L') return true;
    const nx = owner(L, e.nh); if (!nx || nx.name === cur) return false; cur = nx.name;
  }
  return false;
}

// ---------------------------------------------------------------- RPKI : cache RTR (RFC 8210) et validation d'origine (RFC 6811)
function rpkiOf(L, r) {
  const out = []; if (!r.bgp) return out;
  for (const [ip, cfg] of Object.entries(r.bgp.rpki || {})) {
    const srv = ((L.spec && L.spec.rpki) || {})[ip];
    let up = false, why = '';
    if (!srv) why = 'aucun cache RPKI ne répond à cette adresse (connexion TCP refusée)';
    else if (!hostReach(L, r.name, ip2n(ip))) why = `pas de route vers ${ip}`;
    else if (srv.host) {
      const h = L.R[srv.host], sv = h && h.svc && h.svc.routinator;
      if (!sv || !sv.active) why = `le service routinator ne tourne pas sur ${srv.host} (connexion refusée)`;
      else if (!listens(sv.rtr, ip, cfg.port)) why = `connexion refusée : Routinator n'écoute pas en RTR sur ${ip}:${cfg.port} (il écoute sur ${sv.rtr.join(', ') || 'aucune adresse'})`;
      else if (!nftAllow(h, rtrSrc(L, r, ip2n(ip)), cfg.port)) why = `délai dépassé : le pare-feu (nftables) de ${srv.host} rejette les connexions de ${n2ip(rtrSrc(L, r, ip2n(ip)))} vers le port ${cfg.port}`;
      else up = true;
    }
    else if (+cfg.port !== +srv.port) why = `le cache écoute sur le port ${srv.port}, pas ${cfg.port} (connexion refusée)`;
    else up = true;
    out.push({ ip, port: cfg.port, refresh: cfg.refresh || 600, up, why, roas: up ? (srv.roas || []).map(([p, max, as]) => ({ ...parsePfx(p), max, as, src: ip })) : [], serial: srv ? srv.serial || 1 : 0 });
  }
  return out;
}
// Adresse source d'une connexion du routeur vers un hôte : celle de l'interface de sortie
function rtrSrc(L, r, ip) { const e = lpm(baseRib(r), ip); if (!e) return null; if (e.code === 'C' || e.code === 'L') return r.ifs[e.ifn].ip; const c = baseRib(r).find(x => x.code === 'C' && netOf(e.nh, x.m) === x.p); return c ? r.ifs[c.ifn].ip : null; }
// Pare-feu nftables de l'hôte (chaîne input) : première règle qui correspond, sinon la politique de la chaîne
function nftAllow(h, src, port) {
  const c = h && h.nft && h.nft.input; if (!c) return true;
  for (const r of c.rules) { if (r.dport && +r.dport !== +port) continue; if (r.saddr && !r.saddr.some(x => { const [a, l] = x.split('/'); const m = len2mask(l == null ? 32 : +l); return netOf(src, m) === netOf(ip2n(a), m); })) continue; return r.act === 'accept'; }
  return c.policy !== 'drop';
}
const roasOf = list => list.filter(s => s.up).flatMap(s => s.roas);
// État de validation d'une route : V (un ROA couvre le préfixe, bon AS d'origine, longueur ≤ maxLength), I (couverte mais non conforme), N (aucun ROA)
function validate(roas, p, m, origin) {
  const len = bits(m); let cover = false;
  for (const r of roas) { if (len < r.len || netOf(p, r.m) !== r.p) continue; cover = true; if (r.as === origin && origin !== 0 && len <= r.max) return 'V'; }
  return cover ? 'I' : 'N';
}

// ---------------------------------------------------------------- hôte Debian 13 « rpki01 » : cache RPKI Routinator (RTR, RFC 8210)
// L'état du service (adresses d'écoute) est celui lu au dernier démarrage : modifier le fichier ne change rien avant « systemctl restart ».
const RT_CONF = '/etc/routinator/routinator.conf';
function mkHost(name, spec) {
  const r = mkR(name); r.kind = 'linux'; r.host = spec.hostname || name;
  for (const [ifn, v] of Object.entries(spec.ifs || {})) { const i = mkIf(ifn); const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); r.ifs[ifn] = i; }
  if (spec.gw) r.routes.push({ p: 0, m: 0, nh: ip2n(spec.gw), ifn: null });
  r.fs = clone(spec.files || {}); r.svc = {}; r.jr = []; r.mac = spec.mac || 'bc:24:11:5e:0a:10'; r.nft = { input: { policy: 'accept', rules: [{ saddr: null, dport: 22, act: 'accept' }] } };
  for (const [n, sv] of Object.entries(spec.services || {})) { r.svc[n] = { active: false, failed: false, rtr: [], http: [], since: Date.now() - 3 * 86400e3, pid: sv.pid || 811, unit: sv.unit || n + '.service', desc: sv.desc || n }; if (sv.active) svcCtl(r, n, 'start'); }
  return r;
}
// Sous-ensemble TOML du fichier de Routinator : clés « nom = valeur », tableaux de chaînes pour les écoutes
function parseRtConf(t) {
  const o = { ok: true, rtr: [], http: [], err: '' };
  const ls = String(t == null ? '' : t).split('\n');
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i].replace(/\s#.*$|^#.*$/, '').trim(); if (!l) continue;
    const m = /^([A-Za-z0-9_-]+)\s*=\s*(.+)$/.exec(l); if (!m) return { ok: false, err: `TOML parse error at line ${i + 1}, column 1: expected an equals, found a newline` };
    if (m[1] === 'rtr-listen' || m[1] === 'http-listen') {
      const a = /^\[\s*((?:"[^"]*"\s*,?\s*)*)\]$/.exec(m[2].trim()); if (!a) return { ok: false, err: `TOML parse error at line ${i + 1}: invalid value for '${m[1]}', expected an array of strings` };
      const list = [...a[1].matchAll(/"([^"]*)"/g)].map(x => x[1]);
      for (const e of list) { const mm = /^(\d+\.\d+\.\d+\.\d+|\[::\]|\[::1\]):(\d{1,5})$/.exec(e); if (!mm || (mm[1][0] !== '[' && ip2n(mm[1]) == null) || +mm[2] > 65535) return { ok: false, err: `invalid socket address '${e}' in '${m[1]}'` }; }
      o[m[1] === 'rtr-listen' ? 'rtr' : 'http'] = list;
    }
  }
  return o;
}
const listens = (list, ip, port) => (list || []).some(e => { const k = e.lastIndexOf(':'), a = e.slice(0, k), p = +e.slice(k + 1); return p === +port && (a === ip || a === '0.0.0.0' || a === '[::]'); });
const jts = (t) => { const d = new Date(t); return `${MON[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')} ${[d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':')}`; };
function jlog(h, who, msg, t = Date.now()) { h.jr.push({ t, w: who, m: msg }); if (h.jr.length > 300) h.jr.shift(); }
function svcCtl(h, name, action) {
  const sv = h.svc[name]; if (!sv) return 'nounit';
  const sd = 'systemd[1]', rt = () => `routinator[${sv.pid}]`;
  if (action === 'stop') { if (sv.active) { jlog(h, sd, `Stopping ${sv.unit} - ${sv.desc}...`); jlog(h, sd, `${sv.unit}: Deactivated successfully.`); jlog(h, sd, `Stopped ${sv.unit} - ${sv.desc}.`); } sv.active = false; sv.failed = false; sv.rtr = []; sv.http = []; return 'ok'; }
  if (action === 'restart' && sv.active) { jlog(h, sd, `Stopping ${sv.unit} - ${sv.desc}...`); jlog(h, sd, `${sv.unit}: Deactivated successfully.`); jlog(h, sd, `Stopped ${sv.unit} - ${sv.desc}.`); }
  if (action === 'start' && sv.active) return 'ok';
  sv.pid += 37; const c = parseRtConf(h.fs[RT_CONF]);
  if (!c.ok) { sv.active = false; sv.failed = true; sv.rtr = []; sv.http = []; sv.since = Date.now(); jlog(h, sd, `Started ${sv.unit} - ${sv.desc}.`); jlog(h, rt(), `Failed to read config file ${RT_CONF}: ${c.err}`); jlog(h, sd, `${sv.unit}: Main process exited, code=exited, status=1/FAILURE`); jlog(h, sd, `${sv.unit}: Failed with result 'exit-code'.`); return 'fail'; }
  sv.active = true; sv.failed = false; sv.rtr = c.rtr; sv.http = c.http; sv.since = Date.now();
  jlog(h, sd, `Started ${sv.unit} - ${sv.desc}.`);
  for (const a of c.rtr) jlog(h, rt(), `RTR server listening on ${a}`);
  for (const a of c.http) jlog(h, rt(), `HTTP server listening on ${a}`);
  jlog(h, rt(), 'Starting a validation run.'); jlog(h, rt(), 'Validation completed.');
  return 'ok';
}

// ---------------------------------------------------------------- archive et rollback (show archive config differences, configure replace)
const PRUNE = /^(!|version |service |end$)/;
function cfgTree(text) { // lignes de premier niveau et leurs sous-commandes
  const out = []; let cur = null;
  for (const l of String(text || '').split('\n')) { if (!l.trim() || PRUNE.test(l.trim()) && !/^\s/.test(l)) { cur = null; continue; } if (/^\s/.test(l) && cur) cur.kids.push(l.trim()); else { cur = { h: l.trim(), kids: [] }; out.push(cur); } }
  return out;
}
function cfgDiff(fromText, toText) {
  const A = cfgTree(fromText), B = cfgTree(toText), o = [];
  const key = x => x.h, mA = new Map(A.map(x => [key(x), x])), mB = new Map(B.map(x => [key(x), x]));
  for (const b of B) { const a = mA.get(key(b)); if (!a) { o.push('+' + b.h); b.kids.forEach(k => o.push(' +' + k)); continue; } const add = b.kids.filter(k => !a.kids.includes(k)), del = a.kids.filter(k => !b.kids.includes(k)); if (add.length || del.length) { o.push(b.h); del.forEach(k => o.push(' -' + k)); add.forEach(k => o.push(' +' + k)); } }
  for (const a of A) if (!mB.has(key(a))) { o.push('-' + a.h); a.kids.forEach(k => o.push(' -' + k)); }
  return o;
}
// Remplace la configuration courante par un texte complet (rollback vers la startup-config)
function cfgReplace(L, rn, text) {
  const r = L.R[rn], before = runText(r);
  r.routes = []; r.pl = {}; r.rm = {}; r.aspl = {}; r.cl = {}; r.cnf = { newfmt: false }; r.bgp = null;
  for (const i of Object.values(r.ifs)) { if (i.name.startsWith('Lo') && !new RegExp('^interface ' + longIf(i.name) + '$', 'm').test(text)) { delete r.ifs[i.name]; continue; } i.ip = i.mask = null; i.shut = false; i.desc = ''; }
  const q = L.quiet; L.quiet = true; const S = NS.session(L, rn); S.mode = 'conf';
  for (const l of String(text).split('\n')) { const t = l.trim(); if (!t || t === '!' || /^(version|service|end)\b/.test(t)) continue; if (!/^\s/.test(l)) S.mode = 'conf'; NS.exec(S, t); }
  L.quiet = q; r.applied = snap(r);
  return cfgDiff(before, runText(r)).length;
}

// ---------------------------------------------------------------- sessions
// TTL des paquets BGP émis : 255 avec GTSM (ttl-security), sinon 1 en eBGP (ou la valeur d'ebgp-multihop), 255 en iBGP.
const isPrivAs = as => (as >= 64512 && as <= 65534) || (as >= 4200000000 && as <= 4294967294);
const ttlOut = (n, ebgp) => n.ttl ? 255 : ebgp ? (n.mh || 1) : 255;
function sessCheck(L, A, ipX) {
  const a = L.R[A], n = nbE(a.bgp, ipX); const X = ip2n(ipX);
  if (n.ras == null) return { st: 'Idle', why: 'remote-as non configuré' };
  if (n.shut) return { st: 'Idle (Admin)', why: 'neighbor shutdown' };
  if (L.st.pfx[A + '|' + ipX]) { const z = L.st.pfx[A + '|' + ipX]; return { st: 'Idle (PfxCt)', why: `${z.cnt} préfixes reçus pour un maximum de ${z.max} : session coupée par maximum-prefix. Corrige la cause puis « clear ip bgp ${ipX} ».`, log: `%BGP-3-MAXPFXEXCEED: Number of prefixes received from ${ipX} (afi 0): ${z.cnt} exceeds limit ${z.max}` }; }
  const ribA = baseRib(a); const ebgp = n.ras !== a.bgp.asn;
  let src = null;
  if (n.us) { const i = a.ifs[n.us]; if (!ifUp(i)) return { st: 'Idle', why: 'update-source down' }; src = i.ip; }
  const rt = lpm(ribA, X); if (!rt || rt.null0) return { st: 'Idle', why: `pas de route vers ${ipX}` };
  if (src == null) src = a.ifs[rt.ifn].ip;
  const direct = rt.code === 'C';
  if (ebgp && !direct && !n.mh && !n.ttl) return { st: 'Idle', why: `${ipX} n'est pas directement connecté et ebgp-multihop n'est pas configuré`, log: `BGP: ${ipX} active Interface not directly connected and ebgp-multihop not configured` };
  const b = owner(L, X); if (!b || !b.bgp) return { st: 'Active', why: `le pair ${ipX} ne répond pas sur TCP 179` };
  const nb = nbE(b.bgp, n2ip(src));
  if (!nb) return { st: 'Active', why: `${b.name} n'a pas de « neighbor ${n2ip(src)} » (connexion TCP refusée)` };
  const rtB = lpm(baseRib(b), src); if (!rtB || rtB.null0) return { st: 'Active', why: `${b.name} n'a pas de route retour vers ${n2ip(src)}` };
  if (ebgp && rtB.code !== 'C' && !nb.mh && !nb.ttl) return { st: 'Active', why: `côté ${b.name} : session eBGP non directement connectée sans ebgp-multihop` };
  if (nb.shut) return { st: 'Active', why: `${b.name} a ce voisin en shutdown` };
  if (L.st.pfx[b.name + '|' + n2ip(src)]) return { st: 'Active', why: `${b.name} a coupé la session : tu lui as envoyé plus de préfixes que son maximum-prefix` };
  { const srcB = nb.us ? (ifUp(b.ifs[nb.us]) ? b.ifs[nb.us].ip : null) : b.ifs[rtB.ifn].ip; if (srcB !== X) return { st: 'Active', why: `${b.name} contacte ${n2ip(src)} depuis ${srcB != null ? n2ip(srcB) : '?'} au lieu de ${ipX} : les adresses ne correspondent pas (update-source ?)` }; }
  // GTSM (RFC 5082) : chaque côté qui l'active jette les paquets reçus avec un TTL < 255 - hops
  const hops = direct ? 1 : 2, ebgpB = nb.ras !== b.bgp.asn;
  const rcvA = ttlOut(nb, ebgpB) - (hops - 1), rcvB = ttlOut(n, ebgp) - (hops - 1);
  if (n.ttl && rcvA < 255 - n.ttl) return { st: 'Active', why: `GTSM : les paquets de ${ipX} arrivent avec un TTL de ${rcvA}, alors que « ttl-security hops ${n.ttl} » exige au moins ${255 - n.ttl}. Ils sont jetés.` };
  if (nb.ttl && rcvB < 255 - nb.ttl) return { st: 'Active', why: `${b.name} applique « ttl-security hops ${nb.ttl} » : il exige un TTL d'au moins ${255 - nb.ttl}, tes paquets lui arrivent avec un TTL de ${rcvB}` };
  if ((n.pwd || '') !== (nb.pwd || '')) return { st: 'Active', why: 'mot de passe MD5 différent', log: `%TCP-6-BADAUTH: ${n.pwd && nb.pwd ? 'Invalid' : 'No'} MD5 digest from ${ipX}(179) to ${n2ip(src)}(${11000 + (src & 0x3FFF)}) tableid - 0` };
  if (n.ras !== b.bgp.asn) return { st: 'Idle', why: `le pair est en AS ${b.bgp.asn}, pas ${n.ras}`, log: `%BGP-3-NOTIFICATION: sent to neighbor ${ipX} passive 2/2 (peer in wrong AS) 2 bytes ${(b.bgp.asn & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}` };
  if (nb.ras !== a.bgp.asn) return { st: 'Idle', why: `${b.name} attend l'AS ${nb.ras}`, log: `%BGP-3-NOTIFICATION: received from neighbor ${ipX} active 2/2 (peer in wrong AS) 2 bytes ${(a.bgp.asn & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}` };
  if (rid(a) === rid(b)) return { st: 'Idle', why: 'router-id identiques', log: `%BGP-3-NOTIFICATION: sent to neighbor ${ipX} active 2/3 (BGP identifier wrong) 4 bytes ${(rid(b) >>> 0).toString(16).toUpperCase().padStart(8, '0')}` };
  const hold = Math.min(n.hold ?? a.bgp.hold ?? 180, nb.hold ?? b.bgp.hold ?? 180), ka = hold ? Math.min(n.ka ?? a.bgp.ka ?? 60, Math.floor(hold / 3)) : 0;
  return { st: 'Established', B: b.name, src, ebgp, srcB: X, hold, ka, ttlIn: rcvA };
}

// ---------------------------------------------------------------- politiques
function plMatch(list, p, m) {
  if (!list) return true; const len = bits(m);
  for (const e of list.slice().sort((a, b) => a.seq - b.seq)) { if (len < e.len || netOf(p, len2mask(e.len)) !== e.p) continue; let lo = e.len, hi = e.len; if (e.ge != null || e.le != null) { lo = e.ge ?? e.len; hi = e.le ?? 32; } if (len >= lo && len <= hi) return e.act === 'permit'; }
  return false;
}
// Première entrée d'une prefix-list qui correspond à un préfixe (pour les compteurs « hit count »)
function plFirst(list, p, m) { const len = bits(m); for (const e of (list || []).slice().sort((a, b) => a.seq - b.seq)) { if (len < e.len || netOf(p, len2mask(e.len)) !== e.p) continue; let lo = e.len, hi = e.len; if (e.ge != null || e.le != null) { lo = e.ge ?? e.len; hi = e.le ?? 32; } if (len >= lo && len <= hi) return e; } return null; }
function reOf(s) { return new RegExp(s.replace(/_/g, '(?:^|$|[ ,{}()])')); }
function asplMatch(list, as) { if (!list) return false; const str = as.join(' '); for (const e of list) { try { if (reOf(e.re).test(str)) return e.act === 'permit'; } catch (x) { /* expression invalide : ignorée comme sur IOS */ } } return false; }
function clMatch(list, cm) { if (!list) return false; for (const e of list) if (e.vals.every(v => (cm || []).includes(v))) return e.act === 'permit'; return false; }
function applyRM(ap, name, path) {
  const rm = ap.rm[name]; if (!rm) return null;
  for (const [seq, e] of Object.entries(rm).sort((a, b) => +a[0] - +b[0])) {
    let ok = true;
    if (e.mpl) ok = ok && !!ap.pl[e.mpl] && plMatch(ap.pl[e.mpl], path.p, path.m);
    if (e.mas) ok = ok && asplMatch(ap.aspl[e.mas], path.as);
    if (e.mcl) ok = ok && clMatch((ap.cl || {})[e.mcl], path.cm);
    if (e.mrp) ok = ok && path.rv === { valid: 'V', invalid: 'I', 'not-found': 'N' }[e.mrp];
    if (!ok) continue;
    if (e.act === 'deny') return null;
    const q = { ...path, as: path.as.slice(), cm: (path.cm || []).slice() };
    if (e.set.lp != null) { q.lp = e.set.lp; q.lpSet = true; } if (e.set.med != null) q.med = e.set.med; if (e.set.weight != null) q.w = e.set.weight;
    if (e.set.prep) q.prep = (q.prep || []).concat(e.set.prep);
    if (e.set.cm) q.cm = e.set.cm.none ? [] : [...new Set([...(e.set.cm.add ? q.cm : []), ...e.set.cm.vals])];
    return q;
  }
  return null;
}
let denyWhy = '';
function polIn(L, r, ipX, path, roas) {
  const ap = r.applied || snap(r), n = ap.nb[ipX] || {};
  if (roas) path.rv = validate(roas, path.p, path.m, path.as.length ? path.as[path.as.length - 1] : r.bgp.asn);
  if (n.plIn && ap.pl[n.plIn] && !plMatch(ap.pl[n.plIn], path.p, path.m)) { denyWhy = 'distribute/prefix-list'; return null; }
  if (n.flIn && !asplMatch(ap.aspl[n.flIn], path.as)) { denyWhy = 'filter-list'; return null; }
  if (n.rmIn) { const q = applyRM(ap, n.rmIn, path); if (!q) denyWhy = 'route-map'; return q; }
  return path;
}
function polOut(r, ipX, path) { const ap = r.applied || snap(r), n = ap.nb[ipX] || {}; if (n.plOut && ap.pl[n.plOut] && !plMatch(ap.pl[n.plOut], path.p, path.m)) return null; if (n.flOut && !asplMatch(ap.aspl[n.flOut], path.as)) return null; if (n.rmOut) return applyRM(ap, n.rmOut, path); return path; }

// ---------------------------------------------------------------- meilleur chemin (ordre Cisco)
const ORI = { i: 0, e: 1, '?': 2 };
function better(a, b, o = {}) { // a meilleur que b ? [booléen, critère décisif] ; o : options « bgp always-compare-med », « bgp bestpath as-path ignore »
  if (a.w !== b.w) return [a.w > b.w, 'weight'];
  if (a.lp !== b.lp) return [a.lp > b.lp, 'local-preference'];
  if (!!a.local !== !!b.local) return [!!a.local, 'origine locale'];
  if (!o.asIgn && a.as.length !== b.as.length) return [a.as.length < b.as.length, 'longueur d\'AS_PATH'];
  if (ORI[a.o] !== ORI[b.o]) return [ORI[a.o] < ORI[b.o], 'origin'];
  if ((o.acm || (a.as[0] || 0) === (b.as[0] || 0)) && (a.med || 0) !== (b.med || 0)) return [(a.med || 0) < (b.med || 0), 'MED'];
  if (!!a.ebgp !== !!b.ebgp) return [!!a.ebgp, 'eBGP préféré à iBGP'];
  if (a.prid !== b.prid) return [a.prid < b.prid, 'plus petit router-id'];
  return [a.pip < b.pip, 'plus petite adresse de voisin'];
}
const rpkiBlocks = (r, p) => p.rv === 'I' && r.bgp.pv === 'on';

// Calcul complet : sessions, échanges d'UPDATE jusqu'au point fixe, sélection, RIB, journaux. Relancé si un maximum-prefix saute.
function compute(L) {
  for (let pass = 0; pass < 6; pass++) if (!computeOnce(L)) break;
  logs(L);
}
function computeOnce(L) {
  const Rs = Object.values(L.R).filter(r => r.bgp);
  const C = { sess: {}, best: {}, tbl: {}, rib: {}, errs: [], adv: {}, rcv: {}, cnt: {}, upd: {}, rpki: {}, why: {} };
  L.c = C;
  for (const r of Rs) { C.sess[r.name] = {}; for (const ip of Object.keys(r.bgp.nb)) C.sess[r.name][ip] = sessCheck(L, r.name, ip); C.rpki[r.name] = rpkiOf(L, r); }
  for (const r of Rs) for (const [ip, s] of Object.entries(C.sess[r.name])) { const k = r.name + '|' + ip; if (s.st === 'Established' && !L.st.up[k]) r.applied = snap(r); }
  const rib0 = {}; for (const r of Object.values(L.R)) rib0[r.name] = baseRib(r);
  const roas = {}; for (const r of Rs) { const lst = C.rpki[r.name]; roas[r.name] = lst.some(s => s.up) ? roasOf(lst) : null; }
  let best = {}; for (const r of Rs) best[r.name] = {};
  let tbl = {};
  for (let it = 0; it < 25; it++) {
    const cand = {}; for (const r of Rs) cand[r.name] = {};
    C.rcv = {}; C.cnt = {}; C.upd = {};
    const add = (rn, path) => { const k = pk(path.p, path.m); (cand[rn][k] ||= []).push(path); };
    const loc = (r, x) => { const q = { nh: 0, as: [], lp: r.bgp.deflp, med: 0, w: 32768, local: true, from: 'local', cm: [], ...x }; if (roas[r.name]) q.rv = validate(roas[r.name], q.p, q.m, r.bgp.asn); return q; };
    // origine locale : network (correspondance exacte), redistribution, agrégats
    for (const r of Rs) {
      const b = r.bgp, rb = rib0[r.name];
      for (const n of b.nets) if (rb.some(e => e.p === n.p && e.m === n.m)) add(r.name, loc(r, { p: n.p, m: n.m, o: 'i' }));
      for (const k of Object.keys(b.redist)) for (const e of rb) if ((k === 'connected' && e.code === 'C') || (k === 'static' && e.code === 'S')) add(r.name, loc(r, { p: e.p, m: e.m, o: '?' }));
      for (const g of b.aggs) { const comps = Object.values(best[r.name]).filter(x => bits(x.m) > bits(g.m) && netOf(x.p, g.m) === g.p); if (comps.length) add(r.name, loc(r, { p: g.p, m: g.m, o: 'i', agg: true })); }
    }
    // échanges d'UPDATE sur chaque session établie
    C.adv = {};
    for (const a of Rs) for (const [ipX, s] of Object.entries(C.sess[a.name])) {
      if (s.st !== 'Established') continue;
      const b = L.R[s.B], nA = nbE(a.bgp, ipX), fromB = n2ip(s.src);
      const advList = C.adv[a.name + '|' + ipX] = [];
      const rcvList = C.rcv[b.name + '|' + fromB] ||= [];
      const send = (path) => {
        if (path.from === ipX) return;
        if (!s.ebgp && path.from !== 'local' && !path.ebgp) { if (!nbE(a.bgp, path.from)?.rrc && !nA.rrc) return; } // split horizon iBGP, sauf route reflector
        if (path.supp) return;
        if ((path.cm || []).includes(WK['no-advertise'])) return;
        if (s.ebgp && (path.cm || []).includes(WK['no-export'])) return;
        const q = polOut(a, ipX, { ...path }); if (!q) return;
        const tail = s.ebgp && nA.rpa && q.as.every(x => isPrivAs(x)) ? [] : q.as;
        const asOut = s.ebgp ? [a.bgp.asn, ...(q.prep || []), ...tail] : [...(q.prep || []), ...q.as];
        const nh = s.ebgp || path.local || nA.nhs ? s.src : path.nh;
        const rx = { p: q.p, m: q.m, nh, as: asOut, o: q.o, lp: s.ebgp ? b.bgp.deflp : q.lp, lpSet: !s.ebgp && q.lpSet, med: s.ebgp ? (q.med !== path.med || path.local ? q.med : null) : q.med, w: 0, ebgp: s.ebgp, from: fromB, prid: rid(a), pip: s.src, cm: nA.sc ? (q.cm || []).slice() : [] };
        if (nA.gs) { if (nA.gs.cm != null && nA.sc && !rx.cm.includes(nA.gs.cm)) rx.cm.push(nA.gs.cm); if (nA.gs.lp != null && !s.ebgp) { rx.lp = nA.gs.lp; rx.lpSet = true; } } // arrêt gracieux (RFC 8326)
        advList.push({ ...q, as: asOut.slice(s.ebgp ? 1 : 0), nh: path.local ? 0 : path.nh, valid: true });
        const nB = nbE(b.bgp, fromB) || {};
        if (s.ebgp && rx.as.filter(x => x === b.bgp.asn).length > (nB.aai || 0)) return; // anti-boucle : mon ASN est déjà dans l'AS_PATH (sauf allowas-in)
        rcvList.push({ ...rx, as: rx.as.slice() });
        const r2 = polIn(L, b, fromB, rx, roas[b.name]);
        (C.upd[b.name + '|' + fromB] ||= []).push({ p: rx.p, m: rx.m, nh: rx.nh, as: rx.as, o: rx.o, med: rx.med, ok: !!r2, why: r2 ? '' : denyWhy });
        if (!r2) return;
        C.cnt[b.name + '|' + fromB] = (C.cnt[b.name + '|' + fromB] || 0) + 1;
        add(b.name, r2);
      };
      for (const path of Object.values(best[a.name])) send(path);
      if (nA.defOrig) send(loc(a, { p: 0, m: 0, o: 'i' }));
    }
    // sélection du meilleur chemin
    const nb2 = {}; const t2 = {};
    for (const r of Rs) {
      nb2[r.name] = {}; t2[r.name] = {};
      const sumSupp = r.bgp.aggs.filter(g => g.so);
      for (const [k, list] of Object.entries(cand[r.name])) {
        const valid = list.map(p => ({ ...p, valid: p.local || (() => { const e = lpm(rib0[r.name], p.nh); return !!e && !e.null0; })() }));
        let bp = null, why = null;
        for (const p of valid) if (p.valid && !rpkiBlocks(r, p)) { if (!bp) bp = p; else { const [ok, w] = better(p, bp, r.bgp); if (ok) { bp = p; why = w; } else why = why || w; } }
        if (bp) { const supp = sumSupp.some(g => bits(bp.m) > bits(g.m) && netOf(bp.p, g.m) === g.p); nb2[r.name][k] = { ...bp, supp }; }
        t2[r.name][k] = { list: valid, best: bp, why };
      }
    }
    const same = JSON.stringify(nb2) === JSON.stringify(best);
    best = nb2; tbl = t2;
    if (same) break;
  }
  C.best = best; C.tbl = tbl;
  // maximum-prefix : avertissement au seuil, coupure au dépassement (sauf warning-only)
  let tripped = false;
  for (const r of Rs) for (const ip of Object.keys(r.bgp.nb)) {
    const n = nbE(r.bgp, ip); if (!n.maxp) continue; const k = r.name + '|' + ip, cnt = C.cnt[k] || 0;
    if (cnt * 100 >= n.maxp.n * (n.maxp.thr || 75) && !L.st.warn[k]) { L.st.warn[k] = 1; emit(L, r.name, `%BGP-4-MAXPFX: Number of prefixes received from ${ip} (afi 0) reaches ${cnt}, max ${n.maxp.n}`); }
    if (cnt * 100 < n.maxp.n * (n.maxp.thr || 75)) delete L.st.warn[k];
    if (cnt > n.maxp.n && !n.maxp.wo && !L.st.pfx[k]) { L.st.pfx[k] = { cnt, max: n.maxp.n }; tripped = true; emit(L, r.name, `%BGP-3-NOTIFICATION: sent to neighbor ${ip} 6/1 (Maximum Number of Prefixes Reached) 7 bytes 00010100${n.maxp.n.toString(16).toUpperCase().padStart(6, '0')}`); }
  }
  // RIB finale : la distance administrative tranche entre BGP et les autres sources
  for (const r of Object.values(L.R)) {
    const rb = rib0[r.name].slice();
    if (r.bgp) for (const p of Object.values(best[r.name] || {})) {
      if (p.local) continue;
      const ad = p.ebgp ? 20 : 200;
      const ex = rb.find(e => e.p === p.p && e.m === p.m); if (ex && ex.ad <= ad) { p.ribf = true; continue; } if (ex) rb.splice(rb.indexOf(ex), 1);
      rb.push({ p: p.p, m: p.m, nh: p.nh, code: 'B', ad, ifn: null, path: p });
    }
    C.rib[r.name] = rb.sort((a, b) => a.p - b.p || a.m - b.m);
  }
  return tripped;
}
// Horloge : décompte des arrêts gracieux (neighbor … shutdown graceful) ; appelé par l'application toutes les secondes
function tick(L, dt) {
  let ch = false;
  for (const r of Object.values(L.R)) if (r.bgp) for (const n of [...Object.values(r.bgp.nb), ...Object.values(r.bgp.pg || {})]) if (n.gs) { n.gs.left -= Math.max(1, Math.round(dt / 1000)); if (n.gs.left <= 0) { n.gs = null; n.shut = true; ch = true; } }
  if (ch) compute(L);
  return ch;
}
function logs(L) {
  const C = L.c, Rs = Object.values(L.R).filter(r => r.bgp);
  const cur = {};
  for (const r of Rs) for (const [ip, s] of Object.entries(C.sess[r.name])) { const k = r.name + '|' + ip; if (s.st === 'Established') cur[k] = 1; else if (s.log) C.errs.push({ rn: r.name, msg: s.log }); }
  if (!L.quiet) {
    for (const k of Object.keys(cur)) if (!L.st.up[k]) { const [rn, ip] = k.split('|'); L.st.t[k] = Date.now(); emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Up `); }
    for (const k of Object.keys(L.st.up)) if (!cur[k]) { const [rn, ip] = k.split('|'); const r = L.R[rn]; if (r) emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Down ${L.st.pfx[k] ? 'BGP Notification sent' : r.bgp && r.bgp.nb[ip] ? (r.bgp.nb[ip].shut ? 'Admin. shutdown' : 'Peer closed the session') : 'Neighbor deleted'}`); }
    const ne = {}; for (const e of C.errs) { if (!e.msg) continue; const k = e.rn + '|' + e.msg; ne[k] = 1; if (!L.st.errs[k]) emit(L, e.rn, e.msg); } L.st.errs = ne;
    debugUpd(L);
    L.st.ver++;
  } else { for (const k of Object.keys(cur)) L.st.t[k] = Date.now(); }
  L.st.up = cur;
}
// debug ip bgp updates : UPDATE reçus (acceptés, refusés, retirés) et installations dans la RIB, depuis le dernier calcul
const updSig = u => `${pk(u.p, u.m)}|${n2ip(u.nh)}|${u.as.join(' ')}|${u.o}|${u.med}|${u.ok ? '' : u.why}`;
function debugUpd(L) {
  const C = L.c; L.st.dbg ||= {}; L.st.rs ||= {};
  for (const r of Object.values(L.R).filter(x => x.bgp)) {
    const ks = Object.keys(r.bgp.nb).map(ip => r.name + '|' + ip);
    for (const k of ks) {
      const ip = k.split('|')[1], cur = (C.upd[k] || []), sig = cur.map(updSig), old = L.st.dbg[k] || [];
      if (r.dbg) {
        cur.forEach((u, i) => { if (old.includes(sig[i])) return; if (u.ok) { emit(L, r.name, `BGP(0): ${ip} rcvd UPDATE w/ attr: nexthop ${n2ip(u.nh)}, origin ${u.o}, ${u.med != null ? 'metric ' + u.med + ', ' : ''}merged path ${u.as.join(' ')}, AS_PATH `); emit(L, r.name, `BGP(0): ${ip} rcvd ${pk(u.p, u.m)}`); } else emit(L, r.name, `BGP(0): ${ip} rcvd UPDATE about ${pk(u.p, u.m)} -- DENIED due to: ${u.why};`); });
        const now = new Set(cur.filter(u => u.ok).map(u => pk(u.p, u.m)));
        old.filter(x => x.endsWith('|')).forEach(x => { const pf = x.split('|')[0]; if (!now.has(pf)) emit(L, r.name, `BGP(0): ${ip} rcv UPDATE about ${pf} -- withdrawn`); });
      }
      L.st.dbg[k] = sig;
    }
    const rs = {}; for (const e of C.rib[r.name] || []) if (e.code === 'B') rs[pk(e.p, e.m)] = n2ip(e.nh);
    const ors = L.st.rs[r.name] || {};
    if (r.dbg) { for (const [pf, nh] of Object.entries(rs)) if (ors[pf] !== nh) emit(L, r.name, `BGP(0): Revise route installing 1 of 1 routes for ${pf} -> ${nh}(global) to main IP table`); for (const pf of Object.keys(ors)) if (!rs[pf]) emit(L, r.name, `BGP(0): no valid path for ${pf}`); }
    L.st.rs[r.name] = rs;
  }
}
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }

// Réinitialisation d'une ou de toutes les sessions (clear ip bgp) : dure (la session tombe) ou douce (route refresh)
function clearBgp(L, rn, target, soft) {
  const r = L.R[rn]; if (!r.bgp) return '% BGP not active';
  const ips = target === '*' ? Object.keys(r.bgp.nb) : [target];
  if (target !== '*' && !r.bgp.nb[target]) return `% No such neighbor or address family`;
  r.applied = snap(r);
  if (soft) { compute(L); return ''; }
  for (const ip of ips) {
    const k = rn + '|' + ip; delete L.st.pfx[k]; delete L.st.warn[k];
    if (L.st.up[k]) emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Down User reset`); delete L.st.up[k];
    const o = owner(L, ip2n(ip));
    if (o && o.bgp) for (const k2 of Object.keys(L.st.up)) { const [on, oip] = k2.split('|'); if (on === o.name && owner(L, ip2n(oip)) === r) { emit(L, o.name, `%BGP-5-ADJCHANGE: neighbor ${oip} Down Peer closed the session`); delete L.st.up[k2]; o.applied = snap(o); } }
  }
  compute(L); return '';
}

// ---------------------------------------------------------------- acheminement
function nextGw(L, rn, dst) {
  const e = lpm(L.c.rib[rn] || [], dst); if (!e || e.null0) return null;
  if (e.code === 'C') return { gw: dst, ifn: e.ifn }; if (e.code === 'L') return { gw: dst, self: true };
  let gw = e.nh;
  for (let d = 0; d < 4; d++) { const f = lpm(L.c.rib[rn] || [], gw); if (!f || f.null0) return null; if (f.code === 'C') return { gw, ifn: f.ifn }; if (f.code === 'L') return null; gw = f.nh; }
  return null;
}
function walk(L, rn, dst) {
  const hops = []; let cur = rn;
  for (let t = 0; t < 20; t++) {
    const r = L.R[cur]; if (Object.values(r.ifs).some(i => ifUp(i) && i.ip === dst)) return { ok: true, hops };
    const g = nextGw(L, cur, dst); if (!g) { const e = lpm(L.c.rib[cur] || [], dst); return { ok: false, why: !e || e.null0 ? 'U' : '.', hops }; }
    const nx = owner(L, g.gw); if (!nx || nx.name === cur) return { ok: false, why: '.', hops };
    hops.push({ r: nx.name, ip: g.gw }); cur = nx.name;
  }
  return { ok: false, why: '.', hops };
}
function ping(L, rn, dst, src) {
  const r = L.R[rn]; if (src == null) { const g = nextGw(L, rn, dst); if (!g) return 'U'; src = g.self ? dst : r.ifs[g.ifn].ip; }
  const a = walk(L, rn, dst); if (!a.ok) return a.why; const o = owner(L, dst); if (!o) return '.'; const b = walk(L, o.name, src); return b.ok ? '!' : b.why;
}

// ---------------------------------------------------------------- running-config (texte canonique, sert aussi à write memory)
function runText(r) {
  const o = ['!', 'version 17.12', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'];
  if (r.cnf && r.cnf.newfmt) o.push('ip bgp-community new-format', '!');
  for (const i of Object.values(r.ifs)) o.push('interface ' + longIf(i.name), ...(i.desc ? [' description ' + i.desc] : []), i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address', ...(i.shut ? [' shutdown'] : []), '!');
  const b = r.bgp;
  if (b) {
    o.push('router bgp ' + b.asn); if (b.rid != null) o.push(' bgp router-id ' + n2ip(b.rid)); o.push(' bgp log-neighbor-changes'); if (b.deflp !== 100) o.push(' bgp default local-preference ' + b.deflp);
    for (const [ip, s] of Object.entries(b.rpki || {})) o.push(` bgp rpki server tcp ${ip} port ${s.port} refresh ${s.refresh || 600}`);
    if (b.pv === 'allow-invalid') o.push(' bgp bestpath prefix-validate allow-invalid'); if (b.pv === 'disable') o.push(' bgp bestpath prefix-validate disable');
    for (const n of b.nets) o.push(` network ${n2ip(n.p)} mask ${n2ip(n.m)}`);
    for (const g of b.aggs) o.push(` aggregate-address ${n2ip(g.p)} ${n2ip(g.m)}${g.so ? ' summary-only' : ''}`);
    for (const k of Object.keys(b.redist)) o.push(' redistribute ' + k);
    if (b.mpaths > 1) o.push(' maximum-paths ' + b.mpaths);
    if (b.acm) o.push(' bgp always-compare-med'); if (b.asIgn) o.push(' bgp bestpath as-path ignore');
    if ((b.ka ?? 60) !== 60 || (b.hold ?? 180) !== 180) o.push(` timers bgp ${b.ka} ${b.hold}`);
    for (const [g, n] of Object.entries(b.pg || {})) { o.push(` neighbor ${g} peer-group`); nbLines(o, g, n); }
    for (const [ip, n] of Object.entries(b.nb)) {
      if (n.pg) { if (n.ras != null && n.ras !== (b.pg[n.pg] || {}).ras) o.push(` neighbor ${ip} remote-as ${n.ras}`); o.push(` neighbor ${ip} peer-group ${n.pg}`); nbLines(o, ip, { ...n, ras: null }); continue; }
      o.push(` neighbor ${ip} remote-as ${n.ras}`); nbLines(o, ip, n, true);
    }
    o.push('!');
  }
  return tailText(r, o);
}
function nbLines(o, ip, n, noRas) {
  if (!noRas && n.ras != null) o.push(` neighbor ${ip} remote-as ${n.ras}`); if (n.desc) o.push(` neighbor ${ip} description ${n.desc}`); if (n.pwd) o.push(` neighbor ${ip} password ${n.pwd}`);
  if (n.us) o.push(` neighbor ${ip} update-source ${longIf(n.us)}`); if (n.mh) o.push(` neighbor ${ip} ebgp-multihop ${n.mh}`); if (n.ttl) o.push(` neighbor ${ip} ttl-security hops ${n.ttl}`);
  if (n.ka != null) o.push(` neighbor ${ip} timers ${n.ka} ${n.hold}`); if (n.shut) o.push(` neighbor ${ip} shutdown`); if (n.rrc) o.push(` neighbor ${ip} route-reflector-client`);
  if (n.nhs) o.push(` neighbor ${ip} next-hop-self`); if (n.defOrig) o.push(` neighbor ${ip} default-originate`); if (n.sc) o.push(` neighbor ${ip} send-community${n.sc === 'standard' ? '' : ' ' + n.sc}`);
  if (n.sri) o.push(` neighbor ${ip} soft-reconfiguration inbound`);
  if (n.maxp) o.push(` neighbor ${ip} maximum-prefix ${n.maxp.n}${n.maxp.thr && n.maxp.thr !== 75 ? ' ' + n.maxp.thr : ''}${n.maxp.wo ? ' warning-only' : ''}${n.maxp.rs ? ' restart ' + n.maxp.rs : ''}`);
  if (n.rpa) o.push(` neighbor ${ip} remove-private-as`); if (n.aai) o.push(` neighbor ${ip} allowas-in${n.aai !== 3 ? ' ' + n.aai : ''}`);
  for (const [f, w, d] of [['plIn', 'prefix-list', 'in'], ['plOut', 'prefix-list', 'out'], ['flIn', 'filter-list', 'in'], ['flOut', 'filter-list', 'out'], ['rmIn', 'route-map', 'in'], ['rmOut', 'route-map', 'out']]) if (n[f]) o.push(` neighbor ${ip} ${w} ${n[f]} ${d}`);
}
function tailText(r, o) {
  for (const s of r.routes) o.push(`ip route ${n2ip(s.p)} ${n2ip(s.m)} ${s.ifn ? longIf(s.ifn) : n2ip(s.nh)}`);
  for (const [n, l] of Object.entries(r.aspl)) for (const e of l) o.push(`ip as-path access-list ${n} ${e.act} ${e.re}`);
  for (const [n, l] of Object.entries(r.cl || {})) for (const e of l) o.push(`ip community-list ${/^\d+$/.test(n) ? n : 'standard ' + n} ${e.act} ${e.vals.map(v => commStr(v, r.cnf && r.cnf.newfmt)).join(' ')}`);
  for (const [n, l] of Object.entries(r.pl)) for (const e of l.slice().sort((a, b) => a.seq - b.seq)) o.push(`ip prefix-list ${n} seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`);
  for (const [n, m] of Object.entries(r.rm)) for (const [s, e] of Object.entries(m).sort((x, y) => +x[0] - +y[0])) {
    o.push('!', `route-map ${n} ${e.act} ${s}`);
    if (e.mpl) o.push(' match ip address prefix-list ' + e.mpl); if (e.mas) o.push(' match as-path ' + e.mas); if (e.mcl) o.push(' match community ' + e.mcl); if (e.mrp) o.push(' match rpki ' + e.mrp);
    if (e.set.lp != null) o.push(' set local-preference ' + e.set.lp); if (e.set.med != null) o.push(' set metric ' + e.set.med); if (e.set.weight != null) o.push(' set weight ' + e.set.weight);
    if (e.set.prep) o.push(' set as-path prepend ' + e.set.prep.join(' '));
    if (e.set.cm) o.push(' set community ' + (e.set.cm.none ? 'none' : e.set.cm.vals.map(v => commStr(v, true)).join(' ') + (e.set.cm.add ? ' additive' : '')));
  }
  o.push('!', 'end');
  return o.join('\n');
}
const saved = r => r.startup === runText(r) && r.startup !== r.init;

// ---------------------------------------------------------------- API des objectifs (c(L, api))
const api = {
  est: (L, a, b) => { const A = L.R[a]; if (!A || !A.bgp) return false; return Object.values(L.c.sess[a] || {}).some(s => s.st === 'Established' && s.B === b); },
  best: (L, rn, pfx) => (L.c.best[rn] || {})[pfx] || null,
  paths: (L, rn, pfx) => ((L.c.tbl[rn] || {})[pfx] || {}).list || [],
  rib: (L, rn, pfx) => (L.c.rib[rn] || []).find(e => pk(e.p, e.m) === pfx) || null,
  ping: (L, rn, dst, src) => ping(L, rn, ip2n(dst), src ? ip2n(src) : null) === '!',
  R: (L, rn) => L.R[rn], n2ip, ip2n, pk,
  nb: (L, rn, ip) => ((L.R[rn] || {}).bgp || { nb: {} }).nb[ip] || null,
  sess: (L, rn, ip) => (L.c.sess[rn] || {})[ip] || null,
  saved: (L, rn) => !!L.R[rn] && saved(L.R[rn]),
  rpkiUp: (L, rn) => (L.c.rpki[rn] || []).some(s => s.up),
  adv: (L, rn, ip) => L.c.adv[rn + '|' + ip] || [],
  rcvd: (L, rn, ip) => L.c.cnt[rn + '|' + ip] || 0,
};

Object.assign(NS, {
  ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hms, normIf, longIf, clone, parsePfx, parseComm, commStr, WK,
  mkIf, mkR, mkBgp, snap, nbE, isPrivAs, plFirst, createLab, snapshot, restore, baseRib, lpm, owner, rid, ifUp, rpkiOf, validate, plMatch, asplMatch, clMatch,
  compute, tick, emit, clearBgp, nextGw, walk, ping, runText, saved, api,
  RT_CONF, rtrSrc, nftAllow, mkHost, parseRtConf, svcCtl, listens, jlog, jts, cfgDiff, cfgReplace,
});
})(typeof window !== 'undefined' ? window : globalThis);
