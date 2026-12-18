/* Uptime — cours VPN IPsec : modèle du réseau d'Aurora (aucun DOM).
   Routeurs Cisco IOS XE reliés par Internet : interfaces (dont plusieurs accès WAN et une VRF de transport),
   routes statiques avec distance administrative, ACL, NAT, CGNAT, propositions IKEv2, keyrings, profils,
   PKI (trustpoints, enrôlement SCEP auprès du NDES d'Aurora, validation des certificats et de l'horloge),
   transform-sets, profils IPsec, VTI et crypto maps. compute(L) négocie les SA (IKE_SA_INIT, IKE_AUTH, Child SA)
   et carry() fait voyager un paquet de LAN à LAN. L'état persistant vit dans L.R (JSON pur) : snapshot / restore.
   Le cœur de l'interpréteur IOS (modes de configuration) est ici ; les commandes show, debug, ping et la PKI
   interactive sont ajoutées par engine.js. */
(function (G) {
'use strict';

// ================================================================ arithmétique IPv4
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pad = (s, n) => String(s).padEnd(n);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mix = h => { h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; return h >>> 0; };
// empreintes, numéros de série et SPI : dérivés de façon stable d'une graine (même état = même affichage)
const hex = (s, n) => { let o = '', k = 0; while (o.length < n) o += mix(hash(s + '#' + (k++)) ^ Math.imul(k, 0x9E3779B1)).toString(16).toUpperCase().padStart(8, '0'); return o.slice(0, n); };

// ================================================================ horloge IOS
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const z2 = n => String(n).padStart(2, '0');
const BOOT_EPOCH = Date.UTC(1993, 2, 1); // horloge d'un routeur sans calendrier matériel ni NTP après un redémarrage
// Date au format IOS : « 09:12:44 UTC Dec 18 2026 » (certificats) ou « 09:12:44.120 UTC Fri Dec 18 2026 » (show clock)
function iosDate(t, tz, long) {
  const off = tz ? (tz.h * 60 + (tz.h < 0 ? -tz.m : tz.m)) * 60000 : 0, d = new Date(t + off), name = tz ? tz.name : 'UTC';
  const hms = `${z2(d.getUTCHours())}:${z2(d.getUTCMinutes())}:${z2(d.getUTCSeconds())}`;
  return long ? `${hms}.${String(d.getUTCMilliseconds()).padStart(3, '0')} ${name} ${DAYS[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${d.getUTCFullYear()}`
    : `${hms} ${name} ${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${d.getUTCFullYear()}`;
}
// Horodatage des messages syslog et debug (« service timestamps log datetime msec »)
let curL = null;
function stamp(rn) {
  const L = curL, r = L && rn ? L.R[rn] : null, t = r ? timeOf(L, r) : Date.now(), d = new Date(t + (r && r.clk.tz ? (r.clk.tz.h * 60 + r.clk.tz.m) * 60000 : 0));
  return `${r && !isSynced(L, r) ? (r.clk.ok ? '.' : '*') : ''}${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${z2(d.getUTCHours())}:${z2(d.getUTCMinutes())}:${z2(d.getUTCSeconds())}.${String(d.getUTCMilliseconds()).padStart(3, '0')}: `;
}

// ================================================================ interfaces, algorithmes
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tunnel', 'Tu', 'Tunnel'], ['loopback', 'Lo', 'Loopback'], ['cellular', 'Ce', 'Cellular']];
function normIf(t) { const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(); const h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ENC = ['aes-cbc-128', 'aes-cbc-192', 'aes-cbc-256', 'aes-gcm-128', 'aes-gcm-256', '3des', 'des'];
const AEAD = e => /gcm/.test(e);
const INTG = ['sha1', 'sha256', 'sha384', 'sha512', 'md5'];
const GRP = ['1', '2', '5', '14', '15', '16', '19', '20', '21', '24'];
const DEFPROP = { name: 'default', enc: ['aes-cbc-256', 'aes-cbc-192', 'aes-cbc-128'], int: ['sha512', 'sha384', 'sha256', 'sha1', 'md5'], prf: [], grp: ['5', '2'] };
const DHN = { 1: '768_MODP', 2: '1024_MODP', 5: '1536_MODP', 14: '2048_MODP', 15: '3072_MODP', 16: '4096_MODP', 19: '256_ECP', 20: '384_ECP', 21: '521_ECP', 24: '2048_256_MODP' };
const dhName = g => `DH_GROUP_${DHN[g] || g}/Group ${g}`;
const PORTS = { isakmp: 500, 'non500-isakmp': 4500, www: 80, https: 443, ntp: 123, domain: 53 };
// Ce que l'ANSSI considère comme obsolète pour IPsec (guide « Recommandations de sécurité relatives à IPsec »)
const WEAK = { enc: ['des', '3des'], int: ['md5', 'sha1'], grp: ['1', '2', '5'] };

// ================================================================ PKI d'Aurora (AD CS + NDES)
// L'autorité émettrice d'Aurora publie son service SCEP (NDES) et sa CRL dans la DMZ du siège.
const CA = {
  name: 'Aurora Issuing CA 01', subj: 'cn=Aurora Issuing CA 01,o=Aurora Sport,c=FR', iss: 'cn=Aurora Root CA G2,o=Aurora Sport,c=FR',
  sn: '3A0000000B5C2F7E91D4A60B1200000000000B', nb: Date.UTC(2025, 0, 15, 8, 0, 0), na: Date.UTC(2033, 0, 15, 8, 0, 0),
  cdp: 'http://pki.aurora-sport.fr/crl/Aurora-Issuing-CA-01.crl', host: 'pki.aurora-sport.fr', ip: '203.0.113.10', path: '/certsrv/mscep/mscep.dll',
};
CA.fpMd5 = hex('md5' + CA.sn, 32); CA.fpSha1 = hex('sha1' + CA.sn, 40);
const CERT_DAYS = 730;

// ================================================================ fabrique de l'état
function mkIf(name) { return { name, ip: null, mask: null, shut: false, desc: '', natIn: false, natOut: false, aclIn: null, cmap: null, vrf: null, tun: { src: null, dst: null, ipsec: false, prot: null, vrf: null }, mss: null, mtu: null }; }
function mkR(name) {
  return { name, host: name, dom: null, hosts: {}, ifs: {}, routes: [], acl: {}, nat: [], xlat: [], vrf: {}, prop: {}, pol: {}, kr: {}, prof: {}, tset: {}, ipsp: {}, cmap: {},
    keys: {}, tp: {}, cmapc: {}, sla: {}, track: {}, isa: {}, isk: [], clk: { ntp: [], set: null, tz: null, boot: 0 }, log: [], out: [], dbg: false, dbgPki: false };
}
function blank(spec) {
  const L = { spec, R: {}, st: { cnt: {}, up: {}, errs: {}, t: {} }, quiet: true, mute: false, c: null, cut: {}, t0: Date.now() };
  L.nat44 = {};
  for (const c of [].concat(spec.cgnat || [])) L.nat44[c.r + '|' + (c.ifn || [].concat(spec.wan[c.r])[0])] = ip2n(c.pub);
  return L;
}
function createLab(spec) {
  const L = blank(spec); curL = L;
  for (const [rn, rs] of Object.entries(spec.routers)) {
    const r = mkR(rn); r.clk.boot = L.t0;
    for (const [ifn, v] of Object.entries(rs.ifs || {})) { const i = mkIf(ifn); if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); } if (v.desc) i.desc = v.desc; r.ifs[ifn] = i; }
    L.R[rn] = r;
  }
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg) { const S = session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') exec(S, t); } }
  // certificats déjà délivrés avant la mission (enrôlement fait la veille)
  for (const [rn, rs] of Object.entries(spec.routers)) for (const e of rs.enrolled || []) { const r = L.R[rn], tp = r.tp[e.tp]; if (!tp) continue; tp.ca = true; tp.cert = issue(L, r, tp, Date.now() - (e.ageDays || 30) * 86400000); }
  L.quiet = false; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; // le journal (show logging) garde la trace du démarrage
  return L;
}
function session(L, rn) { curL = L; return { L, rn, mode: 'exec', ctx: {}, pending: null }; }

// ================================================================ sérialisation (snapshot / restore)
function snapshot(L) {
  const R = {};
  for (const [rn, r] of Object.entries(L.R)) { const o = Object.assign({}, r); o.out = []; o.log = r.log.slice(-60); R[rn] = o; }
  return JSON.stringify({ v: 2, R, cnt: L.st.cnt, t0: L.t0 });
}
function restore(spec, snap) {
  const s = typeof snap === 'string' ? JSON.parse(snap) : snap;
  if (!s || s.v !== 2 || !s.R) throw new Error('snapshot VPN illisible');
  const L = blank(spec); curL = L; L.t0 = s.t0 || L.t0;
  for (const rn of Object.keys(spec.routers)) { const r = s.R[rn]; if (!r) throw new Error('routeur absent du snapshot : ' + rn); r.out = []; r.log = r.log || []; L.R[rn] = r; }
  L.st.cnt = s.cnt || {};
  compute(L); L.quiet = false;
  return L;
}
const clone = L => restore(L.spec, snapshot(L));

// ================================================================ underlay : accès WAN, NAT, CGNAT
const wanIfs = (L, rn) => [].concat(L.spec.wan[rn] || []);
const isWan = (L, rn, ifn) => wanIfs(L, rn).includes(ifn);
const wanOf = (L, rn) => wanIfs(L, rn)[0];
const natAt = (L, rn, ifn) => L.nat44[rn + '|' + ifn];
const natted = (L, rn, ifn) => natAt(L, rn, ifn || wanOf(L, rn)) != null;
function pubOf(L, rn, ifn) { ifn = ifn || wanOf(L, rn); const n = natAt(L, rn, ifn); if (n != null) return n; const i = L.R[rn].ifs[ifn]; return i ? i.ip : null; }
const pubIp = (L, rn) => pubOf(L, rn, wanOf(L, rn));
// À qui appartient une adresse publique ? { rn, ifn }
function owner(L, ip) { for (const rn of Object.keys(L.R)) for (const ifn of wanIfs(L, rn)) if (pubOf(L, rn, ifn) === ip) return { rn, ifn }; return null; }
const byPub = (L, ip) => (owner(L, ip) || {}).rn || null;
const inetHost = (L, ip) => (L.spec.inet || []).find(h => ip2n(h.ip) === ip) || null;
function ifUp(L, r, i) {
  if (!i || i.shut || i.ip == null) return false;
  if (i.name.startsWith('Tu')) return !!(L.c && L.c.tun[r.name + '|' + i.name]);
  return true;
}
const isCut = (L, rn, ifn) => !!L.cut[rn + '|' + ifn];

// ================================================================ routage (RIB par VRF, distance administrative, ECMP)
function rib(L, r, vrf, noTrack) {
  vrf = vrf || null; const out = [];
  for (const i of Object.values(r.ifs)) {
    if ((i.vrf || null) !== vrf || i.ip == null || i.shut) continue;
    if (i.name.startsWith('Tu') && !ifUp(L, r, i)) continue;
    out.push({ p: netOf(i.ip, i.mask), m: i.mask, ifn: i.name, code: 'C', ad: 0 });
    if (i.mask !== 0xFFFFFFFF) out.push({ p: i.ip, m: 0xFFFFFFFF, ifn: i.name, code: 'L', ad: 0 });
  }
  const cand = [];
  for (const s of r.routes) {
    if ((s.vrf || null) !== vrf) continue;
    let ifn = s.ifn, ok = false;
    if (ifn) { const i = r.ifs[ifn]; ok = !!i && (i.vrf || null) === vrf && (ifn.startsWith('Tu') ? ifUp(L, r, i) : !i.shut && i.ip != null); if (ok && s.nh != null && !ifn.startsWith('Tu')) ok = netOf(s.nh, i.mask) === netOf(i.ip, i.mask); }
    else { const c = out.find(e => e.code === 'C' && netOf(s.nh, e.m) === e.p); if (c) { ifn = c.ifn; ok = true; } }
    if (ok && s.track != null) ok = !noTrack && trackUp(L, r, s.track);
    if (ok) cand.push({ p: s.p, m: s.m, ifn, nh: s.nh, code: 'S', ad: s.ad || 1, auto: !s.ifn, track: s.track });
  }
  // par préfixe : seules les routes de plus petite distance administrative sont installées (plusieurs = ECMP)
  const best = {};
  for (const c of cand) { const k = c.p + '/' + c.m; if (out.some(e => e.p === c.p && e.m === c.m)) continue; if (!best[k] || c.ad < best[k][0].ad) best[k] = [c]; else if (c.ad === best[k][0].ad) best[k].push(c); }
  for (const k in best) out.push(...best[k]);
  return out;
}
// meilleure route (préfixe le plus long) ; en cas d'ECMP, toutes les entrées de ce préfixe
function lookupAll(L, r, ip, vrf, noTrack) { let bm = -1, bp = null; const rb = rib(L, r, vrf, noTrack); for (const e of rb) if (netOf(ip, e.m) === e.p && (e.m >>> 0) > bm) { bm = e.m >>> 0; bp = e.p; } return bm < 0 ? [] : rb.filter(e => e.p === bp && (e.m >>> 0) === bm); }
const lookup = (L, r, ip, vrf, noTrack) => lookupAll(L, r, ip, vrf, noTrack)[0] || null;

// ================================================================ IP SLA et suivi d'objets (track)
// Une sonde icmp-echo est « OK » si sa cible publique répond par l'interface source choisie (dans la VRF de cette interface).
function slaUp(L, r, id) {
  const s = r.sla[id]; if (!s || !s.sched || s.target == null) return false;
  const src = s.src ? r.ifs[s.src] : null; if (s.src && (!src || src.shut || src.ip == null)) return false;
  const e = lookup(L, r, s.target, src ? src.vrf || null : null, true); if (!e) return false;
  if (src && e.ifn !== src.name) return false;
  if (isCut(L, r.name, e.ifn) || !isWan(L, r.name, e.ifn)) return false;
  return !!inetHost(L, s.target) || !!owner(L, s.target);
}
function trackUp(L, r, n) { const t = r.track[n]; if (!t) return false; return t.sla != null ? slaUp(L, r, t.sla) : false; }

// ================================================================ ACL
function aclMatch(r, name, pk) {
  const a = r.acl[name]; if (!a) return null;
  for (const e of a.slice().sort((x, y) => x.seq - y.seq)) {
    if (e.proto !== 'ip' && e.proto !== pk.proto) continue;
    if (netOf(pk.src, ~e.sw >>> 0) !== netOf(e.s, ~e.sw >>> 0)) continue;
    if (netOf(pk.dst, ~e.dw >>> 0) !== netOf(e.d, ~e.dw >>> 0)) continue;
    if (e.port != null && pk.port !== e.port) continue;
    e.hits = (e.hits || 0) + (pk.count || 0);
    return e.act;
  }
  return 'deny';
}
const aclPermits = (r, name, pk) => name && r.acl[name] ? aclMatch(r, name, pk) === 'permit' : true;

// ================================================================ horloge, NTP, PKI
function svcReach(L, rn, ip) {
  const r = L.R[rn], e = lookup(L, r, ip, null);
  if (!e || !isWan(L, rn, e.ifn) || isCut(L, rn, e.ifn)) return false;
  return !!inetHost(L, ip) || !!owner(L, ip);
}
function ntpPeer(L, r) { for (const ip of r.clk.ntp) { const h = inetHost(L, ip); if (h && (h.svc || []).includes('ntp') && svcReach(L, r.name, ip)) return ip; } return null; }
const isSynced = (L, r) => ntpPeer(L, r) != null;
// Une fois synchronisée, l'horloge continue de tourner juste même si le serveur NTP devient injoignable (r.clk.ok)
function timeOf(L, r) {
  if (r.clk.ok || isSynced(L, r)) return Date.now();
  if (r.clk.set != null) return Date.now() + r.clk.set;
  return BOOT_EPOCH + (Date.now() - (r.clk.boot || L.t0));
}
function keyFor(r, tp) { const lb = tp.kp || (r.host + (r.dom ? '.' + r.dom : '')); return { label: lb, k: r.keys[lb] || null }; }
// crypto pki certificate map : chaque séquence est un ET de règles, les séquences sont des OU
function certMapMatch(r, name, cert) {
  const m = r.cmapc[name]; if (!m || !cert) return false;
  const val = f => f === 'subject-name' ? cert.subj : f === 'issuer-name' ? cert.iss : f === 'alt-subject-name' ? (cert.san || '') : '';
  return Object.keys(m).sort((a, b) => a - b).some(q => m[q].length && m[q].every(x => { const v = String(val(x.f)).toLowerCase(), w = String(x.v).toLowerCase(); return x.op === 'eq' ? v === w : x.op === 'nc' ? !v.includes(w) : v.includes(w); }));
}
function issue(L, r, tp, at) {
  const t = at || Date.now(), sn = '1F' + hex(r.name + tp.subj + t, 30) + '0C';
  const cn = (/cn=([^,]+)/i.exec(tp.subj || '') || [])[1] || (r.host + (r.dom ? '.' + r.dom : ''));
  const k = keyFor(r, tp).k || {};
  return { sn, subj: tp.subj || 'cn=' + cn, cn, san: tp.san || null, iss: CA.subj, nb: t, na: t + CERT_DAYS * 86400000, cdp: CA.cdp, key: keyFor(r, tp).label, mod: k.mod || 2048, alg: k.type === 'ec' ? 'ec' : 'rsa' };
}
// Validation d'un certificat de pair par le routeur rn, avec le trustpoint tpName
function validate(L, rn, tpName, cert) {
  const r = L.R[rn], tp = r.tp[tpName], sn = cert ? cert.sn : '';
  if (!tp || !tp.ca) return { ok: false, why: 'trustpoint', msg: `%PKI-3-CERTIFICATE_INVALID_UNAUTHORIZED: Certificate chain validation has failed.  Unauthorized` };
  if (!cert || cert.iss !== CA.subj) return { ok: false, why: 'issuer', msg: `%PKI-3-CERTIFICATE_INVALID_UNAUTHORIZED: Certificate chain validation has failed.  Unauthorized` };
  const t = timeOf(L, r);
  if (t < CA.nb) return { ok: false, why: 'time', msg: `%PKI-3-CERTIFICATE_INVALID_NOT_YET_VALID: Certificate chain validation has failed.  The certificate (SN: ${CA.sn}) is not yet valid   Validity period starts on ${iosDate(CA.nb)}` };
  if (t < cert.nb) return { ok: false, why: 'time', msg: `%PKI-3-CERTIFICATE_INVALID_NOT_YET_VALID: Certificate chain validation has failed.  The certificate (SN: ${sn}) is not yet valid   Validity period starts on ${iosDate(cert.nb)}` };
  if (t > cert.na) return { ok: false, why: 'time', msg: `%PKI-3-CERTIFICATE_INVALID_EXPIRED: Certificate chain validation has failed.  The certificate (SN: ${sn}) has expired.    Validity period ended on ${iosDate(cert.na)}` };
  if (tp.rev !== 'none') {
    // la CRL téléchargée reste en cache jusqu'à sa prochaine publication : une coupure ponctuelle ne bloque pas la validation
    if (svcReach(L, rn, ip2n(CA.ip))) tp.crlc = true;
    else if (!tp.crlc) return { ok: false, why: 'crl', msg: `%PKI-3-CRL_FETCH_FAIL: CRL fetch for trustpoint ${tpName} failed\n Reason : CRL download failed from ${CA.cdp}` };
    if ((L.spec.revoked || []).includes(sn)) return { ok: false, why: 'revoked', msg: `%PKI-3-CERTIFICATE_REVOKED: Certificate chain validation has failed.  The certificate (SN: ${sn}) is revoked` };
  }
  return { ok: true };
}
const certOk = (L, rn, tpName) => { const tp = L.R[rn].tp[tpName]; return !!(tp && tp.cert && validate(L, rn, tpName, tp.cert).ok); };

// ================================================================ politiques de chiffrement (VTI et crypto maps)
function propsOf(r) { const ps = []; for (const p of Object.values(r.pol)) for (const n of p.props) if (r.prop[n]) ps.push(r.prop[n]); return Object.keys(r.pol).length ? ps : [DEFPROP]; }
const propComplete = p => p.enc.length && p.grp.length && (p.enc.every(AEAD) ? p.prf.length : p.int.length);
function policies(L, r) {
  const out = [];
  for (const i of Object.values(r.ifs)) {
    if (i.name.startsWith('Tu')) {
      if (i.shut || i.tun.dst == null || !i.tun.prot) continue;
      const src = r.ifs[i.tun.src]; if (!src || src.shut || src.ip == null) continue;
      if ((src.vrf || null) !== (i.tun.vrf || null)) continue; // la source doit vivre dans la VRF de transport du tunnel
      const pp = r.ipsp[i.tun.prot];
      // VTI (tunnel mode ipsec ipv4) : sélecteurs « tout vers tout » ; GRE over IPsec : seul le GRE (protocole 47) entre les deux extrémités
      const ts = i.tun.ipsec ? [{ s: 0, sw: 0xFFFFFFFF, d: 0, dw: 0xFFFFFFFF }] : [{ s: src.ip, sw: 0, d: i.tun.dst, dw: 0, gre: true }];
      out.push({ kind: i.tun.ipsec ? 'vti' : 'gre', ifn: i.name, lif: src.name, vrf: i.tun.vrf || null, peer: i.tun.dst, prof: pp ? pp.ikprof : null, tset: pp ? pp.tset : null, pfs: pp ? pp.pfs : null, ts, ipsp: i.tun.prot, missingProf: !pp });
    } else if (i.cmap && r.cmap[i.cmap] && !i.shut) {
      for (const [seq, e] of Object.entries(r.cmap[i.cmap].ent).sort((a, b) => +a[0] - +b[0])) {
        if (e.peer == null) continue;
        const ts = (r.acl[e.acl] || []).filter(x => x.act === 'permit').map(x => ({ s: x.s, sw: x.sw, d: x.d, dw: x.dw }));
        out.push({ kind: 'cmap', ifn: i.name, lif: i.name, vrf: i.vrf || null, seq: +seq, map: i.cmap, peer: e.peer, prof: e.ikprof, tset: e.tset, pfs: e.pfs, ts, acl: e.acl });
      }
    }
  }
  return out;
}
// Le pair Y est-il joignable depuis X sur ce port (routage dans la bonne VRF, coupures, CGNAT, ACL d'entrée) ?
function reach(L, X, xif, xvrf, Y, yif, port) {
  const x = L.R[X], y = L.R[Y], px = pubOf(L, X, xif), py = pubOf(L, Y, yif);
  const xw = x.ifs[xif], yw = y.ifs[yif];
  if (!xw || xw.shut || !yw || yw.shut) return 'down';
  if (isCut(L, X, xif) || isCut(L, Y, yif)) return 'cut';
  const e = lookup(L, x, py, xvrf); if (!e || e.ifn !== xif) return 'noroute';
  if (natted(L, Y, yif) && !natted(L, X, xif)) return 'natin';
  if (!aclPermits(y, yw.aclIn, { proto: 'udp', src: px, dst: yw.ip, port })) return 'acl:' + Y;
  if (!aclPermits(x, xw.aclIn, { proto: 'udp', src: py, dst: xw.ip, port })) return 'acl:' + X;
  return 'ok';
}
function pskFor(r, profName, peerIp) {
  const pf = r.prof[profName]; if (!pf || !pf.kr) return null; const k = r.kr[pf.kr]; if (!k) return null;
  for (const p of Object.values(k.peers)) if (p.addr != null && netOf(peerIp, p.mask) === netOf(p.addr, p.mask) && p.psk) return p.psk;
  return null;
}
// Identité IKEv2 envoyée par un profil (défaut IOS : l'adresse IP locale)
function idOf(r, pf, ip) { const il = pf && pf.idl; if (il && il.t === 'fqdn') return { t: 'fqdn', v: il.v }; if (il && il.t === 'dn') { const tp = r.tp[pf.tp]; return { t: 'dn', v: tp && tp.cert ? tp.cert.subj : '' }; } return { t: 'address', v: ip }; }
const idTxt = id => id.t === 'address' ? `'${n2ip(id.v)}' of type 'IPv4 address'` : id.t === 'fqdn' ? `'${id.v}' of type 'FQDN'` : `'${id.v}' of type 'DER ASN1 DN'`;
const idShort = id => id.t === 'address' ? n2ip(id.v) : id.v;
function profMatches(pf, id) {
  if (id.t === 'address') return (pf.match || []).some(m => netOf(id.v, m.mask) === netOf(m.ip, m.mask));
  if (id.t === 'fqdn') return (pf.mfqdn || []).some(f => f.toLowerCase() === String(id.v).toLowerCase());
  return false;
}

// ---------------------------------------------------------------- textes de debug IKEv2 au format IOS XE
const SID = '(SESSION ID = 1,SA ID = 1)';
const propTxt = p => `${p.enc.map(x => x.toUpperCase()).join(' ')} ${(p.int.length ? p.int : ['NONE']).map(x => x.toUpperCase()).join(' ')} ${(p.prf.length ? p.prf : p.int).map(x => x.toUpperCase()).join(' ')} ${p.grp.map(dhName).join(' ')}`;
const espName = enc => { const m = /^esp-(aes|gcm) (\d+)$/.exec(enc || ''); if (!m) return enc || ''; return m[1] === 'aes' ? (m[2] === '128' ? 'esp-aes' : `esp-${m[2]}-aes`) : `esp-gcm ${m[2]}`; };
const tsTxt = t => t ? `${n2ip(t.s)}/${n2ip(~t.sw >>> 0)} -> ${n2ip(t.d)}/${n2ip(~t.dw >>> 0)}` : 'none';
const pkt = (dir, a, b, port) => `IKEv2:${SID}:${dir === 'in' ? 'Received' : 'Sending'} Packet [${dir === 'in' ? 'From' : 'To'} ${n2ip(a)}:${port}/${dir === 'in' ? 'To' : 'From'} ${n2ip(b)}:${port}/VRF i0:f0]`;
const retrans = (peer, me, port) => `IKEv2:${SID}:Retransmitting packet [To ${n2ip(peer)}:${port}/From ${n2ip(me)}:${port}/VRF i0:f0]\nIKEv2-ERROR:${SID}:: Maximum number of retransmissions reached`;
const aclLog = (acl, src, dst, port) => `%SEC-6-IPACCESSLOGP: list ${acl} denied udp ${n2ip(src)}(${port}) -> ${n2ip(dst)}(${port}), 1 packet`;
const notify = n => `IKEv2-ERROR:${SID}:: Received NOTIFY payload: ${n}`;

// Choix d'algorithmes IKE : première proposition de l'initiateur acceptée par le répondeur
function choose(x, y) {
  for (const a of propsOf(x).filter(propComplete)) for (const b of propsOf(y).filter(propComplete)) {
    const enc = a.enc.find(v => b.enc.includes(v)), grp = a.grp.find(v => b.grp.includes(v)); if (!enc || !grp) continue;
    if (AEAD(enc)) { const prf = a.prf.find(v => b.prf.includes(v)); if (prf) return { enc, int: null, prf, grp }; }
    else { const int = a.int.find(v => b.int.includes(v)); if (!int) continue; const pa = a.prf.length ? a.prf : [int], pb = b.prf.length ? b.prf : [int]; const prf = pa.find(v => pb.includes(v)); if (prf) return { enc, int, prf, grp }; }
  }
  return null;
}
// Authentification d'un côté : A prouve son identité à B (méthode locale de A acceptée par B, PSK identique ou certificat valide)
function authStep(L, A, pfAName, pA, B, pfBName, pB) {
  const a = L.R[A], b = L.R[B], pfA = a.prof[pfAName], pfB = b.prof[pfBName];
  const m = pfA.authL;
  if (!m) return { msgA: `IKEv2-ERROR:${SID}:: Authentication method not configured in IKEv2 profile ${pfAName}` };
  if (!(pfB.authR || []).includes(m)) return { msgA: notify('AUTHENTICATION_FAILED'), msgB: `IKEv2:${SID}:Verify peer's authentication data\nIKEv2-ERROR:${SID}:: Authentication method ${m === 'rsa-sig' ? 'RSA' : m === 'ecdsa-sig' ? 'ECDSA' : 'PSK'} not allowed in IKEv2 profile ${pfBName}\nIKEv2-ERROR:${SID}:: Auth exchange failed` };
  if (m === 'pre-share') {
    const ka = pskFor(a, pfAName, pB);
    if (!ka) return { msgA: `IKEv2:% Getting preshared key from profile keyring ${pfA.kr || 'none'}\nIKEv2-ERROR:${SID}:: Failed to locate an item in the database` };
    const kb = pskFor(b, pfBName, pA);
    if (!kb || kb !== ka) return { msgA: notify('AUTHENTICATION_FAILED'), msgB: `IKEv2:${SID}:Verify peer's authentication data\n${kb ? `IKEv2-ERROR:${SID}:: Failed to verify peer's authentication data` : `IKEv2:% Getting preshared key from profile keyring ${pfB.kr || 'none'}\nIKEv2-ERROR:${SID}:: Failed to locate an item in the database`}\nIKEv2-ERROR:${SID}:: Auth exchange failed` };
    return { ok: true, m: 'PSK' };
  }
  if (m === 'rsa-sig' || m === 'ecdsa-sig') {
    const tpA = a.tp[pfA.tp], want = m === 'rsa-sig' ? 'rsa' : 'ec';
    if (!pfA.tp || !tpA) return { msgA: `IKEv2:(SA ID = 1):[PKI -> IKEv2] Retrieved trustpoint(s): none\nIKEv2-ERROR:${SID}:: Failed to retrieve Certificate Issuer list` };
    if (tpA.cert && keyFor(a, tpA).k && (keyFor(a, tpA).k.type || 'rsa') !== want) return { msgA: `IKEv2-ERROR:${SID}:: Failed to sign the AUTH data: ${m} requires a ${want === 'rsa' ? 'RSA' : 'EC'} key in trustpoint ${pfA.tp}` };
    if (!tpA.cert || !keyFor(a, tpA).k) return { msgA: `IKEv2:(SA ID = 1):[PKI -> IKEv2] Retrieved trustpoint(s): '${pfA.tp}'\nIKEv2-ERROR:${SID}:: Failed to get the certificate for trustpoint ${pfA.tp}` };
    if (!pfB.tp || !b.tp[pfB.tp]) return { msgA: notify('AUTHENTICATION_FAILED'), msgB: `IKEv2:(SA ID = 1):[PKI -> IKEv2] Retrieved trustpoint(s): none\nIKEv2-ERROR:${SID}:: Failed to retrieve Certificate Issuer list` };
    const v = validate(L, B, pfB.tp, tpA.cert);
    if (!v.ok) return { msgA: notify('AUTHENTICATION_FAILED'), msgB: `IKEv2:${SID}:Verify peer's authentication data\n${v.msg}\nIKEv2-ERROR:${SID}:: Failed to verify the peer's certificate\nIKEv2-ERROR:${SID}:: Auth exchange failed`, pkiB: v.msg };
    return { ok: true, m: want === 'rsa' ? 'RSA' : 'ECDSA' };
  }
  return { msgA: `IKEv2-ERROR:${SID}:: Authentication method ${m} not supported` };
}
// ---------------------------------------------------------------- IKEv1 (ISAKMP), historique : mode principal + mode rapide
const ISA_DEF = { enc: 'des', hash: 'sha', auth: 'rsa-sig', grp: '1' };
const isaKey = (r, ip) => (r.isk.find(k => k.addr === ip) || r.isk.find(k => k.addr === 0) || {}).key || null;
function negoV1(L, X, p, Y, yif) {
  const x = L.R[X], y = L.R[Y], px = pubOf(L, X, p.lif), py = pubOf(L, Y, yif), lx = x.ifs[p.lif].ip;
  const E = (stage, ix, iy) => ({ ok: false, stage, ix, iy, Y });
  const r5 = reach(L, X, p.lif, p.vrf, Y, yif, 500); if (r5 !== 'ok') return E('timeout', `ISAKMP (0): retransmitting phase 1 MM_NO_STATE...\nISAKMP:(0):Old State = IKE_I_MM1  New State = IKE_I_MM1\nISAKMP:(0):peer does not do paranoid keepalives.\n%CRYPTO-6-IKMP_MODE_FAILURE: Processing of Main mode failed with peer at ${n2ip(py)}`);
  const px1 = Object.entries(x.isa).sort((a, b) => a[0] - b[0]).map(([k, v]) => ({ ...ISA_DEF, ...v, n: k })), py1 = Object.entries(y.isa).sort((a, b) => a[0] - b[0]).map(([k, v]) => ({ ...ISA_DEF, ...v, n: k }));
  const m = px1.find(a => py1.some(b => a.enc === b.enc && a.hash === b.hash && a.auth === b.auth && a.grp === b.grp));
  if (!m) return E('sa_init', `ISAKMP:(0):Notify has no hash. Rejected.\n%CRYPTO-6-IKMP_MODE_FAILURE: Processing of Main mode failed with peer at ${n2ip(py)}`, `ISAKMP:(0):Checking ISAKMP transform 1 against priority ${py1[0] ? py1[0].n : 65535} policy\nISAKMP:(0):atts are not acceptable. Next payload is 0\nISAKMP:(0):no offers accepted!\nISAKMP:(0): phase 1 SA policy not acceptable! (local ${n2ip(py)} remote ${n2ip(px)})`);
  if (m.auth !== 'pre-share') return E('auth', `%CRYPTO-6-IKMP_MODE_FAILURE: Processing of Main mode failed with peer at ${n2ip(py)} (authentification par certificat non simulée en IKEv1)`);
  const kx = isaKey(x, py), ky = isaKey(y, px);
  if (!kx) return E('auth', `ISAKMP:(0):No pre-shared key with ${n2ip(py)}!\n%CRYPTO-4-IKMP_NO_SA: IKE message from ${n2ip(py)} has no SA and is not an initialization offer`);
  if (!ky || kx !== ky) return E('auth', `%CRYPTO-4-IKMP_BAD_MESSAGE: IKE message from ${n2ip(py)} failed its sanity check or is malformed`, `ISAKMP:(1001):Encryption algorithm used to decrypt packet may be wrong\n%CRYPTO-4-IKMP_BAD_MESSAGE: IKE message from ${n2ip(px)} failed its sanity check or is malformed`);
  const q = policies(L, y).find(z => z.peer === px && z.lif === yif);
  if (!q) return E('child', `%CRYPTO-6-IKMP_MODE_FAILURE: Processing of Quick mode failed with peer at ${n2ip(py)}`);
  const tx = x.tset[p.tset], ty = y.tset[q.tset];
  if (!tx || !ty || tx.enc !== ty.enc || tx.int !== ty.int || tx.mode !== ty.mode) return E('child', `%CRYPTO-6-IKMP_MODE_FAILURE: Processing of Quick mode failed with peer at ${n2ip(py)}`, `ISAKMP:(1001):atts not acceptable. Next payload is 0\nIPSEC(validate_proposal_request): proposal part #1\nISAKMP (1001): IPSec policy invalidated proposal with error 256`);
  const t0 = p.ts[0], okTs = t0 && q.ts.some(t => t.s === t0.d && t.sw === t0.dw && t.d === t0.s && t.dw === t0.sw);
  if (!okTs) return E('child', `%CRYPTO-6-IKMP_MODE_FAILURE: Processing of Quick mode failed with peer at ${n2ip(py)}`, `IPSEC(validate_transform_proposal): proxy identities not supported\nISAKMP:(1001): IPSec policy invalidated proposal with error 32`);
  return { ok: true, Y, q, ch: { enc: m.enc, int: m.hash, prf: m.hash, grp: m.grp }, tset: tx, nt: false, profY: null, v1: true, auth: { [X]: 'PSK', [Y]: 'PSK' }, ids: { [X]: { t: 'address', v: px }, [Y]: { t: 'address', v: py } } };
}
function nego(L, X, p) {
  const x = L.R[X], peer = p.peer, own = owner(L, peer), Y = own ? own.rn : null, lx = x.ifs[p.lif].ip;
  const E = (stage, ix, iy, extra) => Object.assign({ ok: false, stage, ix, iy, Y }, extra || {});
  if (p.kind === 'cmap' && !p.prof && Object.keys(x.isa).length) { if (!Y || Y === X) return E('timeout', `ISAKMP (0): retransmitting phase 1 MM_NO_STATE...\n%CRYPTO-6-IKMP_MODE_FAILURE: Processing of Main mode failed with peer at ${n2ip(peer)}`); return negoV1(L, X, p, Y, own.ifn); }
  if (p.missingProf) return E('cfg', `IKEv2-ERROR:: Tunnel protection: IPsec profile ${p.ipsp} does not exist`);
  if (!p.prof || !x.prof[p.prof]) return E('cfg', `IKEv2-ERROR:: No IKEv2 profile attached to ${p.kind === 'vti' ? 'IPsec profile ' + p.ipsp : 'crypto map ' + p.map + ' ' + p.seq}`);
  if (!Y || Y === X) return E('timeout', retrans(peer, lx, 500));
  const y = L.R[Y], yif = own.ifn, px = pubOf(L, X, p.lif), ly = y.ifs[yif].ip, aclY = y.ifs[yif].aclIn;
  const nt = natted(L, X, p.lif) || natted(L, Y, yif);
  const r5 = reach(L, X, p.lif, p.vrf, Y, yif, 500);
  if (r5 !== 'ok') return E('timeout', retrans(peer, lx, 500), r5 === 'acl:' + Y ? aclLog(aclY, px, ly, 500) : null, { why: r5 });
  const ch = choose(x, y);
  const pfx = propsOf(x)[0] || DEFPROP, pfy = propsOf(y)[0] || DEFPROP;
  if (!ch) return E('sa_init', `${pkt('in', peer, lx, 500)}\n${notify('NO_PROPOSAL_CHOSEN')}`, `IKEv2:${SID}:Received Policies:\n Proposal 1: ${propTxt(pfx)}\nIKEv2:${SID}:Failed to find a matching policy\nIKEv2:${SID}:Expected Policies:\n Proposal 1: ${propTxt(pfy)}\n${pkt('out', px, ly, 500)}\nIKEv2:${SID}:Sending NOTIFY: NO_PROPOSAL_CHOSEN`);
  if (nt) { const r45 = reach(L, X, p.lif, p.vrf, Y, yif, 4500); if (r45 !== 'ok') return E('auth', `IKEv2:${SID}:NAT detected float to init port 4500, resp port 4500\n${retrans(peer, lx, 4500)}`, r45 === 'acl:' + Y ? aclLog(aclY, px, ly, 4500) : null, { why: r45 }); }
  const pfX = x.prof[p.prof], idX = idOf(x, pfX, px);
  const certX = /sig$/.test(pfX.authL || '') && x.tp[pfX.tp] ? x.tp[pfX.tp].cert : null;
  const ypn = Object.keys(y.prof).find(n => profMatches(y.prof[n], idX) || (y.prof[n].mcert || []).some(mc => certMapMatch(y, mc, certX)));
  if (!ypn) return E('auth', notify('AUTHENTICATION_FAILED'), `IKEv2:${SID}:Searching policy based on peer's identity ${idTxt(idX)}\nIKEv2-ERROR:${SID}:: Failed to find a matching IKEv2 profile\nIKEv2:${SID}:Sending NOTIFY: AUTHENTICATION_FAILED`);
  const a1 = authStep(L, X, p.prof, px, Y, ypn, pubOf(L, Y, yif));
  if (!a1.ok) return E('auth', a1.msgA, a1.msgB || null, { pki: a1.pkiB ? { rn: Y, msg: a1.pkiB } : null });
  const pfY = y.prof[ypn], idY = idOf(y, pfY, pubOf(L, Y, yif));
  const certY = /sig$/.test(pfY.authL || '') && y.tp[pfY.tp] ? y.tp[pfY.tp].cert : null;
  if ((pfX.mfqdn || []).length + (pfX.match || []).length + (pfX.mcert || []).length && !profMatches(pfX, idY) && !(pfX.mcert || []).some(mc => certMapMatch(x, mc, certY))) return E('auth', `IKEv2:${SID}:Verify peer's identity ${idTxt(idY)}\nIKEv2-ERROR:${SID}:: Peer identity does not match IKEv2 profile ${p.prof}\nIKEv2-ERROR:${SID}:: Auth exchange failed`);
  const a2 = authStep(L, Y, ypn, pubOf(L, Y, yif), X, p.prof, px);
  if (!a2.ok) return E('auth', a2.msgB || notify('AUTHENTICATION_FAILED'), a2.msgA, { pki: a2.pkiB ? { rn: X, msg: a2.pkiB } : null });
  const q = policies(L, y).find(z => z.peer === px && z.lif === yif);
  if (!q) return E('child', notify('TS_UNACCEPTABLE'), `IKEv2-ERROR:${SID}:: No crypto map or tunnel interface matches peer ${n2ip(px)}\nIKEv2:${SID}:Sending NOTIFY: TS_UNACCEPTABLE`);
  const tx = x.tset[p.tset], ty = y.tset[q.tset];
  if (!tx || !ty || tx.enc !== ty.enc || tx.int !== ty.int || tx.mode !== ty.mode) return E('child', notify('NO_PROPOSAL_CHOSEN'), `IKEv2-ERROR:${SID}:: IPsec policy invalid: received ESP ${tx ? espName(tx.enc) + ' ' + (tx.int && tx.int !== 'gcm' ? tx.int : '') : 'none'}, transform set ${ty ? espName(ty.enc) + ' ' + (ty.int && ty.int !== 'gcm' ? ty.int : '') : 'none'} configured\nIKEv2:${SID}:Sending NOTIFY: NO_PROPOSAL_CHOSEN`);
  const t0 = p.ts[0];
  const okTs = t0 && q.ts.some(t => t.s === t0.d && t.sw === t0.dw && t.d === t0.s && t.dw === t0.sw && !!t.gre === !!t0.gre);
  if (!okTs) return E('child', notify('TS_UNACCEPTABLE'), `IKEv2-ERROR:${SID}:: Traffic selectors not acceptable: received ${tsTxt(t0)}, configured ${tsTxt(q.ts[0])}\nIKEv2:${SID}:Sending NOTIFY: TS_UNACCEPTABLE`);
  return { ok: true, Y, q, ch, tset: tx, nt, profY: ypn, auth: { [X]: a1.m, [Y]: a2.m }, ids: { [X]: idX, [Y]: idY } };
}
const hasDpd = (L, rn, p) => { const pf = p && p.prof ? L.R[rn].prof[p.prof] : null; return !!(pf && pf.dpd); };

// ================================================================ calcul de l'état (négociation de toutes les SA)
function compute(L) {
  curL = L;
  for (const r of Object.values(L.R)) if (!r.clk.ok && ntpPeer(L, r) != null) r.clk.ok = true;
  const C = { pol: {}, sa: [], tun: {}, errs: [], byPol: {}, pki: [] };
  L.c = C;
  C.gre = {};
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) {
    if (!i.name.startsWith('Tu') || i.shut || i.ip == null || i.tun.ipsec || i.tun.prot || i.tun.dst == null) continue;
    const src = r.ifs[i.tun.src]; if (!src || src.shut || src.ip == null || (src.vrf || null) !== (i.tun.vrf || null)) continue;
    const e = lookup(L, r, i.tun.dst, i.tun.vrf || null, true); if (!e || e.ifn !== src.name || isCut(L, r.name, e.ifn)) continue;
    const own = owner(L, i.tun.dst), sp = pubOf(L, r.name, src.name);
    const pi = own ? Object.values(L.R[own.rn].ifs).find(z => z.name.startsWith('Tu') && !z.tun.ipsec && !z.tun.prot && !z.shut && z.tun.dst === sp && z.tun.src === own.ifn) : null;
    C.gre[r.name + '|' + i.name] = pi ? { peer: own.rn, pifn: pi.name } : { peer: null };
  }
  for (const k in C.gre) C.tun[k] = true;
  for (let pass = 0; pass < 2; pass++) { // 2 passes : une VTI qui monte peut rendre un pair joignable
    C.sa = []; C.errs = []; C.byPol = {}; C.pki = []; const why = {};
    for (const rn of Object.keys(L.R)) C.pol[rn] = policies(L, L.R[rn]);
    const seen = new Set();
    for (const X of Object.keys(L.R)) for (const p of C.pol[X]) {
      const kx = X + '|' + p.ifn + '|' + (p.seq || '');
      if (seen.has(kx)) continue;
      let r = nego(L, X, p), init = X, pol = p;
      if (!r.ok && r.Y) { const Y = r.Y, own = owner(L, p.peer); const q = C.pol[Y].find(z => z.peer === pubOf(L, X, p.lif) && (!own || z.lif === own.ifn)); if (q && !seen.has(Y + '|' + q.ifn + '|' + (q.seq || ''))) { const r2 = nego(L, Y, q); if (r2.ok) { r = r2; init = Y; pol = q; } else { C.errs.push({ rn: Y, msg: r2.ix }); if (r2.iy) C.errs.push({ rn: X, msg: r2.iy }); if (r2.pki) C.pki.push(r2.pki); } } }
      if (r.ok && C.sa.some(z => z.key === [init + ':' + pol.ifn + (pol.seq || ''), r.Y + ':' + r.q.ifn + (r.q.seq || '')].sort().join('<->'))) { seen.add(kx); continue; }
      if (r.ok) {
        seen.add(init + '|' + pol.ifn + '|' + (pol.seq || '')); seen.add(r.Y + '|' + r.q.ifn + '|' + (r.q.seq || ''));
        const a = init, b = r.Y, pa = pol, pb = r.q;
        const key = [a + ':' + pa.ifn + (pa.seq || ''), b + ':' + pb.ifn + (pb.seq || '')].sort().join('<->');
        const sa = { key, a, b, pa, pb, ch: r.ch, tset: r.tset, nt: r.nt, auth: r.auth, ids: r.ids, v1: !!r.v1 };
        C.sa.push(sa); C.byPol[a + '|' + pa.ifn + '|' + (pa.seq || '')] = sa; C.byPol[b + '|' + pb.ifn + '|' + (pb.seq || '')] = sa;
        if (pa.kind !== 'cmap') C.tun[a + '|' + pa.ifn] = true; if (pb.kind !== 'cmap') C.tun[b + '|' + pb.ifn] = true;
      } else { seen.add(kx); why[kx] = r.why; C.errs.push({ rn: X, msg: r.ix }); if (r.iy && r.Y) C.errs.push({ rn: r.Y, msg: r.iy }); if (r.pki) C.pki.push(r.pki); }
    }
    // Panne en amont (fibre coupée chez l'opérateur) : sans DPD, un côté garde sa SA et son tunnel « up »… qui ne mène plus nulle part
    for (const [k, old] of Object.entries(L.st.up || {})) {
      if (C.sa.some(s => s.key === k)) continue;
      const cut = [[old.a, old.pa], [old.b, old.pb]].some(([rn, pp]) => L.R[rn] && isCut(L, rn, pp.lif));
      if (!cut) continue;
      for (const [rn, pp] of [[old.a, old.pa], [old.b, old.pb]]) {
        if (!L.R[rn] || hasDpd(L, rn, pp)) continue;
        const pk = rn + '|' + pp.ifn + '|' + (pp.seq || '');
        if (C.byPol[pk]) continue;
        C.byPol[pk] = Object.assign({}, old, { stale: true }); if (pp.kind !== 'cmap') C.tun[rn + '|' + pp.ifn] = 'stale';
      }
    }
  }
  { const sn = new Set(), dd = e => { const k = e.rn + e.msg; if (sn.has(k)) return false; sn.add(k); return true; }; C.errs = C.errs.filter(dd); C.pki = C.pki.filter(dd); }
  const cur = {};
  for (const sa of C.sa) cur[sa.key] = sa;
  if (!L.quiet) {
    for (const [k, sa] of Object.entries(cur)) if (!L.st.up[k]) { L.st.t[k] = Date.now(); for (const [rn, p, peer, pif] of [[sa.a, sa.pa, sa.b, sa.pb.lif], [sa.b, sa.pb, sa.a, sa.pa.lif]]) { if (L.R[rn].dbg && !sa.v1) emit(L, rn, trace(L, sa, rn), false); if (L.R[rn].dbgEsp) emit(L, rn, traceEsp(L, sa, rn), false); const pip = n2ip(pubOf(L, peer, pif)); emit(L, rn, `%CRYPTO-5-SESSION_STATUS: Crypto tunnel is UP  .  Peer ${pip}:${sa.nt ? 4500 : 500}       Id: ${idShort(sa.ids[peer])}`, true); if (p.kind !== 'cmap') emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(p.ifn)}, changed state to up`, true); } }
    for (const [k, sa] of Object.entries(L.st.up)) if (!cur[k]) for (const [rn, p, peer, pif] of [[sa.a, sa.pa, sa.b, sa.pb.lif], [sa.b, sa.pb, sa.a, sa.pa.lif]]) {
      if (!L.R[rn] || !L.R[peer]) continue; const pk = rn + '|' + p.ifn + '|' + (p.seq || ''); if (C.byPol[pk] && C.byPol[pk].stale) continue;
      const pip = n2ip(pubOf(L, peer, pif));
      if (hasDpd(L, rn, p) && [[sa.a, sa.pa], [sa.b, sa.pb]].some(([z, q]) => isCut(L, z, q.lif))) emit(L, rn, `%IKEV2-5-SA_DOWN: SA DOWN: DPD: Peer not responding. Peer ${pip}`, true);
      emit(L, rn, `%CRYPTO-5-SESSION_STATUS: Crypto tunnel is DOWN. Peer ${pip}:500       Id: ${idShort(sa.ids[peer])}`, true); if (p.kind !== 'cmap') emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(p.ifn)}, changed state to down`, true);
    }
    const ne = {};
    for (const e of C.errs) { const k = e.rn + '|' + e.msg; ne[k] = 1; if (!L.st.errs[k]) { if (/^%SEC/.test(e.msg)) emit(L, e.rn, e.msg, true); else if (L.R[e.rn].dbg) emit(L, e.rn, e.msg, false); } }
    for (const e of C.pki) { const k = e.rn + '|' + e.msg; ne[k] = 1; if (!L.st.errs[k]) emit(L, e.rn, e.msg, true); }
    L.st.errs = ne;
  } else { const ne = {}; for (const e of C.errs.concat(C.pki)) ne[e.rn + '|' + e.msg] = 1; L.st.errs = ne; for (const k in cur) L.st.t[k] = L.st.t[k] || Date.now(); }
  L.st.up = cur;
}
// Trace « debug crypto ikev2 » d'une négociation réussie, vue de rn (initiateur ou répondeur), au format IOS XE
function trace(L, sa, rn) {
  const init = sa.a === rn, me = init ? sa.pa : sa.pb, peer = init ? sa.b : sa.a, pp = init ? sa.pb : sa.pa;
  const lip = L.R[rn].ifs[me.lif].ip, rip = pubOf(L, peer, pp.lif), port = sa.nt ? 4500 : 500, ch = sa.ch;
  const ispi = hex('i' + sa.key, 16), rspi = hex('r' + sa.key, 16), auth = sa.auth[rn], pauth = sa.auth[peer];
  const P = (dir, mid, ex, rr, pl, pt) => [`IKEv2:${SID}:${dir === 'out' ? `Sending Packet [To ${n2ip(rip)}:${pt}/From ${n2ip(lip)}:${pt}/VRF i0:f0]` : `Received Packet [From ${n2ip(rip)}:${pt}/To ${n2ip(lip)}:${pt}/VRF i0:f0]`} `, `\x01Initiator SPI : ${ispi} - Responder SPI : ${mid === 0 && ((init && dir === 'out') || (!init && dir === 'in')) ? '0000000000000000' : rspi} Message id: ${mid}`, `\x01IKEv2 ${ex} Exchange ${rr} `, '\x01Payload contents: ', ' ' + pl];
  const suite = '   ' + [ch.enc.toUpperCase().replace(/-(\d+)$/, ''), ch.int ? ch.int.toUpperCase() : null, ch.prf.toUpperCase(), dhName(ch.grp)].filter(Boolean).join('   ');
  const nat = sa.nt ? [`IKEv2:${SID}:Checking NAT discovery`, `IKEv2:${SID}:NAT ${init === natted(L, rn, me.lif) ? 'INSIDE' : 'OUTSIDE'} found`, `IKEv2:${SID}:NAT detected float to init port 4500, resp port 4500`] : [`IKEv2:${SID}:Checking NAT discovery`, `IKEv2:${SID}:NAT not found`];
  const initPl = 'SA KE N VID VID VID VID NOTIFY(NAT_DETECTION_SOURCE_IP) NOTIFY(NAT_DETECTION_DESTINATION_IP) NOTIFY(IKEV2_FRAGMENTATION_SUPPORTED)';
  const respPl = `SA KE N VID VID VID NOTIFY(NAT_DETECTION_SOURCE_IP) NOTIFY(NAT_DETECTION_DESTINATION_IP)${pauth !== 'PSK' || auth !== 'PSK' ? ' CERTREQ' : ''}`;
  const authPl = who => `VID ${who} ${sa.auth[who === 'IDi' ? sa.a : sa.b] !== 'PSK' ? 'CERT ' : ''}AUTH SA TSi TSr NOTIFY(INITIAL_CONTACT) NOTIFY(SET_WINDOW_SIZE) NOTIFY(ESP_TFC_NO_SUPPORT) NOTIFY(NON_FIRST_FRAGS)`;
  const o = init ? [
    `IKEv2:${SID}:Generating IKE_SA_INIT message`, `IKEv2:${SID}:IKE Proposal: 1, SPI size: 0 (initial negotiation), `, '\x01Num. transforms: ' + (ch.int ? 4 : 3), suite,
    ...P('out', 0, 'IKE_SA_INIT', 'REQUEST', initPl, 500), ...P('in', 0, 'IKE_SA_INIT', 'RESPONSE', respPl, 500),
    `IKEv2:${SID}:Processing IKE_SA_INIT message`, `IKEv2:${SID}:Verify SA init message`, ...nat, `IKEv2:${SID}:[IKEv2 -> Crypto Engine] Computing DH secret key`, `IKEv2:${SID}:[IKEv2 -> Crypto Engine] Computing session keys`,
    `IKEv2:${SID}:Generate my authentication data`, `IKEv2:${SID}:Get my authentication method`, `IKEv2:${SID}:My authentication method is '${auth}'`, ...(auth !== 'PSK' ? [`IKEv2:(SA ID = 1):[IKEv2 -> PKI] Getting cert chain for the trustpoint AURORA-CA`] : []),
    ...P('out', 1, 'IKE_AUTH', 'REQUEST', 'ENCR', port), ...P('in', 1, 'IKE_AUTH', 'RESPONSE', authPl('IDr'), port),
    `IKEv2:${SID}:Process auth response notify`, `IKEv2:${SID}:Searching policy based on peer's identity '${idShort(sa.ids[peer])}'`, `IKEv2:${SID}:Verify peer's policy`, `IKEv2:${SID}:Get peer's authentication method`, `IKEv2:${SID}:Peer's authentication method is '${pauth}'`, ...(pauth !== 'PSK' ? [`IKEv2:(SA ID = 1):[IKEv2 -> PKI] Validating certificate chain`, `IKEv2:(SA ID = 1):[PKI -> IKEv2] Validation of certificate chain PASSED`] : []), `IKEv2:${SID}:Verify peer's authentication data`,
  ] : [
    ...P('in', 0, 'IKE_SA_INIT', 'REQUEST', initPl, 500), `IKEv2:(SA ID = 1):Processing IKE_SA_INIT message`, `IKEv2:${SID}:Verify SA init message`, `IKEv2:${SID}:Processing IKE_SA_INIT message`, ...nat, `IKEv2:${SID}:Generating IKE_SA_INIT message`, `IKEv2:${SID}:IKE Proposal: 1, SPI size: 0 (initial negotiation), `, '\x01Num. transforms: ' + (ch.int ? 4 : 3), suite,
    ...P('out', 0, 'IKE_SA_INIT', 'RESPONSE', respPl, 500), ...P('in', 1, 'IKE_AUTH', 'REQUEST', 'ENCR', port),
    `IKEv2:${SID}:Stopping timer to wait for auth message`, `IKEv2:${SID}:Searching policy based on peer's identity '${idShort(sa.ids[peer])}'`, `IKEv2:${SID}:Verify peer's policy`, `IKEv2:${SID}:Peer's authentication method is '${pauth}'`, ...(pauth !== 'PSK' ? [`IKEv2:(SA ID = 1):[IKEv2 -> PKI] Validating certificate chain`, `IKEv2:(SA ID = 1):[PKI -> IKEv2] Validation of certificate chain PASSED`] : []), `IKEv2:${SID}:Verify peer's authentication data`,
    `IKEv2:${SID}:My authentication method is '${auth}'`, `IKEv2:${SID}:Generate my authentication data`, ...P('out', 1, 'IKE_AUTH', 'RESPONSE', authPl('IDr'), port),
  ];
  o.push(`IKEv2:${SID}:IKEV2 SA created; inserting SA into database. SA lifetime timer (86400 sec) started`, `IKEv2:${SID}:Session with IKE ID PAIR (${idShort(sa.ids[rn])}, ${idShort(sa.ids[peer])}) is UP`);
  return o.join('\n');
}
// lignes commençant par une espace ou par \x01 : suite du message précédent, sans horodatage
function traceEsp(L, sa, rn) {
  const init = sa.a === rn, me = init ? sa.pa : sa.pb, peer = init ? sa.b : sa.a, pp = init ? sa.pb : sa.pa, t = sa.tset;
  const lip = n2ip(L.R[rn].ifs[me.lif].ip), rip = n2ip(pubOf(L, peer, pp.lif)), ts = me.ts[0], tf = `${espName(t.enc)} ${t.int && t.int !== 'gcm' ? t.int + ' ' : ''}`, spi = k => (hash(sa.key + k) & 0x7FFFFFFF).toString(16).toUpperCase();
  const id = x => `${n2ip(x.s)}/${n2ip(~x.sw >>> 0)}/0/0 (type=${x.sw === 0xFFFFFFFF ? 4 : 4})`;
  return [`IPSEC(validate_proposal_request): proposal part #1`, `IPSEC(validate_proposal_request): proposal part #1,`, `  (key eng. msg.) INBOUND local= ${lip}:0, remote= ${rip}:0,`, `    local_proxy= ${id(ts)},`, `    remote_proxy= ${n2ip(ts.d)}/${n2ip(~ts.dw >>> 0)}/0/0 (type=4),`, `    protocol= ESP, transform= ${tf} (${t.mode === 'tunnel' ? 'Tunnel' : 'Transport'}${sa.nt ? '-UDP' : ''}), esn= FALSE,`, `    lifedur= 0s and 0kb, `, `    spi= 0x0(0), conn_id= 0, keysize= ${(/(\d+)$/.exec(t.enc) || [0, 128])[1]}, flags= 0x0`, `IPSEC(key_engine): got a queue event with 1 KMI message(s)`, `IPSEC(create_sa): sa created,`, `  (sa) sa_dest= ${rip}, sa_proto= 50, `, `    sa_spi= 0x${spi(peer)}(${parseInt(spi(peer), 16)}), `, `    sa_trans= ${tf}, sa_conn_id= 2002`, `IPSEC(create_sa): sa created,`, `  (sa) sa_dest= ${lip}, sa_proto= 50, `, `    sa_spi= 0x${spi(rn)}(${parseInt(spi(rn), 16)}), `, `    sa_trans= ${tf}, sa_conn_id= 2001`, `IPSEC: Expand action denied, notify RP`].join('\n');
}
function emit(L, rn, line, sys) { const r = L.R[rn]; if (L.quiet) return; for (const ln of String(line).split('\n')) { const s = /^ /.test(ln) ? ln : ln[0] === '\x01' ? ln.slice(1) : stamp(rn) + ln; if (sys) { r.log.push(s); if (r.log.length > 200) r.log.shift(); } if (!L.mute) r.out.push(s); } }

// ================================================================ plan de données
const hostOf = (L, ip) => (L.spec.hosts || []).find(h => ip2n(h.ip) === ip);
function carry(L, R, pk, trace) {
  for (let ttl = 0; ttl < 16; ttl++) {
    const r = L.R[R];
    if (Object.values(r.ifs).some(i => i.ip === pk.dst && !i.shut && !i.vrf)) return { ok: true, at: R };
    const e = lookup(L, r, pk.dst, null); if (!e) return { ok: false, why: 'U', at: R };
    const out = r.ifs[e.ifn];
    if (out.name.startsWith('Tu')) {
      const sa = L.c.byPol[R + '|' + out.name + '|'];
      if (!sa && L.c.gre && L.c.gre[R + '|' + out.name]) { const g = L.c.gre[R + '|' + out.name]; if (!g.peer) return { ok: false, why: '.', at: R }; trace.push({ gre: true, from: R, to: g.peer, ifn: out.name }); R = g.peer; continue; }
      if (!sa || sa.stale) return { ok: false, why: '.', at: R, stale: !!(sa && sa.stale) };
      const peer = sa.a === R ? sa.b : sa.a; trace.push({ sa: sa.key, from: R, to: peer, ifn: out.name }); R = peer; continue;
    }
    if (isWan(L, R, out.name)) {
      if (isCut(L, R, out.name)) return { ok: false, why: '.', at: R };
      for (const n of r.nat) if (n.ifn === out.name && !pk.nat && r.acl[n.acl] && aclPermits(r, n.acl, { ...pk, proto: 'ip' })) { trace.push({ nat: R, l: pk.src, g: out.ip, o: pk.dst }); pk = { ...pk, osrc: pk.src, src: out.ip, nat: true }; break; }
      if (out.cmap && r.cmap[out.cmap]) {
        let hit = null;
        for (const p of L.c.pol[R]) if (p.kind === 'cmap' && p.ifn === out.name && aclMatch(r, p.acl, { ...pk, proto: 'ip' }) === 'permit') { hit = p; break; }
        if (hit) { const sa = L.c.byPol[R + '|' + hit.ifn + '|' + hit.seq]; if (!sa || sa.stale) return { ok: false, why: '.', at: R }; const peer = sa.a === R ? sa.b : sa.a; trace.push({ sa: sa.key, from: R, to: peer, ifn: hit.ifn }); R = peer; continue; }
      }
      if (inetHost(L, pk.dst)) return { ok: true, at: 'inet' };
      const o = owner(L, pk.dst); if (o && !isCut(L, o.rn, o.ifn)) { R = o.rn; continue; }
      return { ok: false, why: '.', at: 'Internet' };
    }
    if (e.code === 'C') { const h = hostOf(L, pk.dst); return h && h.r === R ? { ok: true, at: h.name } : { ok: false, why: '.', at: R }; }
    return { ok: false, why: '.', at: R };
  }
  return { ok: false, why: '.', at: R };
}
// MTU utile d'une SA ESP en mode tunnel (cf. jeu « Calcule la MTU ») ; le tunnel peut la réduire avec « ip mtu »
function plainMtu(t, nt) { if (!t) return nt ? 1422 : 1438; const g = /gcm/.test(t.enc), iv = g ? 8 : /des/.test(t.enc) ? 8 : 16, icv = g ? 16 : /sha512/.test(t.int || '') ? 32 : /sha384/.test(t.int || '') ? 24 : /sha256/.test(t.int || '') ? 16 : 12, blk = g ? 4 : /des/.test(t.enc) ? 8 : 16; const room = 1500 - 28 - iv - icv - (nt ? 8 : 0); return Math.floor(room / blk) * blk - 2; }
function pathMtu(L, tr) { let m = 1500; for (const x of tr) { if (x.gre) { m = Math.min(m, 1476); continue; } if (!x.sa) continue; const sa = L.st.up[x.sa] || L.c.sa.find(z => z.key === x.sa); if (!sa) continue; m = Math.min(m, plainMtu(sa.tset, sa.nt)); const i = L.R[x.from].ifs[x.ifn]; if (i && i.mtu) m = Math.min(m, i.mtu); } return m; }
function ping(L, rn, dst, src, size, df) {
  const r = L.R[rn];
  if (src == null) { const e = lookup(L, r, dst, null); if (!e) return { res: 'U' }; src = r.ifs[e.ifn].ip; }
  const t1 = [], a = carry(L, rn, { src, dst }, t1);
  if (!a.ok) return { res: a.why, t: t1 };
  if (a.at === 'inet') return { res: '!', t: t1, natted: t1.some(x => x.nat) };
  const startBack = L.R[a.at] ? a.at : (hostOf(L, dst) || {}).r;
  const back = t1.find(x => x.nat) ? src : src; // la NAT de sortie est défaite au retour
  const t2 = [], b = carry(L, startBack, { src: dst, dst: back }, t2);
  const all = t1.concat(t2), pm = pathMtu(L, all);
  if (b.ok && df && size > pm) return { res: 'M', t: [], mtu: pm }; // « could not fragment » : le paquet DF dépasse la MTU d'un tunnel
  return { res: b.ok ? '!' : b.why, t: all, natted: t1.some(x => x.nat), mtu: pm, frag: !!(size && size > pm) };
}
function count(L, tr, n) { for (const x of tr) if (x.sa) { const c = L.st.cnt[x.sa] ||= {}; const e = c[x.from] ||= { enc: 0, dec: 0 }; const d = c[x.to] ||= { enc: 0, dec: 0 }; e.enc += n; d.dec += n; } }
// Évalue une hypothèse sur une copie de l'état (ex. « et si la fibre de Lyon tombait ? »), sans toucher à la mission
function whatIf(L, mut, fn) { const L2 = clone(L); L2.quiet = true; mut(L2); compute(L2); return fn(L2); }

// ================================================================ interpréteur IOS : modes de configuration
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', prop: '(config-ikev2-proposal)#', pol: '(config-ikev2-policy)#', kr: '(config-ikev2-keyring)#', krp: '(config-ikev2-keyring-peer)#', prof: '(config-ikev2-profile)#', tset: '(cfg-crypto-trans)#', ipsp: '(ipsec-profile)#', cmap: '(config-crypto-map)#', acl: '(config-ext-nacl)#', tp: '(ca-trustpoint)#', vrf: '(config-vrf)#', vaf: '(config-vrf-af)#', isa: '(config-isakmp)#', sla: '(config-ip-sla)#', slae: '(config-ip-sla-echo)#', trk: '(config-track)#', cmc: '(ca-certificate-map)#' };
const isCfg = m => !['exec', 'priv'].includes(m);
const R_ = S => S.L.R[S.rn];
const INV = '__INV__';
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null });
const pIf = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
function addr(a, i) { // any | host X | X W
  const k = (a[i] || '').toLowerCase();
  if (k === 'any') return { ip: 0, w: 0xFFFFFFFF, n: 1 };
  if (k === 'host') { const ip = ip2n(a[i + 1]); return ip == null ? null : { ip, w: 0, n: 2 }; }
  const ip = ip2n(a[i]), w = ip2n(a[i + 1]); if (ip == null || w == null) return null; return { ip: netOf(ip, ~w >>> 0), w, n: 2 };
}
function aclEntry(r, name, a, n, seqIn) {
  let i = 0, seq = seqIn; if (/^\d+$/.test(a[0])) { seq = +a[0]; i = 1; }
  const act = (a[i] || '').toLowerCase(); if (act === 'remark') return '';
  if (act !== 'permit' && act !== 'deny') return INV;
  const proto = (a[i + 1] || '').toLowerCase(); if (!['ip', 'udp', 'tcp', 'esp', 'icmp', 'gre', 'ahp'].includes(proto)) return INV;
  const s = addr(a, i + 2); if (!s) return INV; const d = addr(a, i + 2 + s.n); if (!d) return INV;
  let j = i + 2 + s.n + d.n, port = null;
  if ((a[j] || '').toLowerCase() === 'eq') { const v = a[j + 1]; port = /^\d+$/.test(v) ? +v : PORTS[(v || '').toLowerCase()]; if (port == null) return INV; }
  const list = r.acl[name] ||= [];
  if (seq == null) seq = (list.length ? Math.max(...list.map(e => e.seq)) : 0) + 10;
  const ent = { seq, act, proto, s: s.ip, sw: s.w, d: d.ip, dw: d.w, port, log: a.slice(j).some(x => /^log$/i.test(x)) };
  if (n) { const k = list.findIndex(e => e.act === act && e.proto === proto && e.s === ent.s && e.sw === ent.sw && e.d === ent.d && e.dw === ent.dw && e.port === port); if (k >= 0) list.splice(k, 1); return ''; }
  const ex = list.findIndex(e => e.seq === seq); if (ex >= 0) list.splice(ex, 1);
  list.push(ent); return '';
}
const curIf = S => R_(S).ifs[S.ctx.ifn];
const CMD = { exec: [], priv: [] };
const ENDC = [C_('end', S => { S.mode = 'priv'; return ''; })];
const toConf = S => { S.mode = 'conf'; return ''; };

// --------------------------------------------------------------- (config)#
CMD.conf = [
  C_('hostname', (S, a, n) => { R_(S).host = n ? R_(S).name : a[0] || R_(S).host; return ''; }, { rest: 1, ph: 'WORD' }),
  C_('ip domain name', (S, a, n) => { R_(S).dom = n ? null : (a[0] || null); return ''; }, { rest: 1, ph: 'WORD' }),
  C_('ip host', (S, a, n) => { const h = (a[0] || '').toLowerCase(), ip = ip2n(a[1] || ''); if (!h) return INV; if (n) { delete R_(S).hosts[h]; return ''; } if (ip == null) return INV; R_(S).hosts[h] = ip; return ''; }, { rest: 1, ph: 'WORD A.B.C.D' }),
  C_('interface', (S, a, n) => { const p = pIf(a); if (!p) return INV; const r = R_(S); if (n) { if ((p.ifn.startsWith('Tu') || p.ifn.startsWith('Lo')) && r.ifs[p.ifn]) delete r.ifs[p.ifn]; return ''; } if (!r.ifs[p.ifn]) { if (p.ifn.startsWith('Tu') || p.ifn.startsWith('Lo')) { r.ifs[p.ifn] = mkIf(p.ifn); S.mode = 'if'; S.ctx.ifn = p.ifn; return p.ifn.startsWith('Tu') ? `${stamp(S.rn)}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(p.ifn)}, changed state to down` : ''; } return INV; } S.mode = 'if'; S.ctx.ifn = p.ifn; return ''; }, { rest: 1, ph: '<interface>' }),
  C_('ip route', (S, a, n) => staticRoute(S, a, n), { rest: 1, ph: '[vrf NOM] A.B.C.D A.B.C.D <next-hop|interface> [distance]' }),
  C_('ip access-list extended', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).acl[a[0]]; return ''; } R_(S).acl[a[0]] ||= []; S.mode = 'acl'; S.ctx.acl = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('ip nat inside source list', (S, a, n) => { const name = a[0]; if (!name || !/^int/i.test(a[1] || '')) return '% Syntaxe : ip nat inside source list ACL interface <if> overload'; const p = pIf(a.slice(2)); if (!p) return INV; const r = R_(S); r.nat = r.nat.filter(x => x.acl !== name); if (!n) r.nat.push({ acl: name, ifn: p.ifn }); return ''; }, { rest: 1 }),
  C_('vrf definition', (S, a, n) => { if (!a[0]) return INV; const r = R_(S); if (n) { delete r.vrf[a[0]]; for (const i of Object.values(r.ifs)) if (i.vrf === a[0]) { i.vrf = null; i.ip = i.mask = null; } return ''; } r.vrf[a[0]] ||= { af4: false }; S.mode = 'vrf'; S.ctx.vrf = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('ntp server', (S, a, n) => { const ip = ip2n(a[0] || ''); if (ip == null) return INV; const c = R_(S).clk; c.ntp = c.ntp.filter(x => x !== ip); if (!n) c.ntp.push(ip); return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('clock timezone', (S, a, n) => { if (n) { R_(S).clk.tz = null; return ''; } if (!a[0] || !/^-?\d+$/.test(a[1] || '')) return INV; R_(S).clk.tz = { name: a[0], h: +a[1], m: +(a[2] || 0) }; return ''; }, { rest: 1, ph: 'NOM heures [minutes]' }),
  C_('crypto ikev2 proposal', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).prop[a[0]]; return ''; } R_(S).prop[a[0]] ||= { name: a[0], enc: [], int: [], prf: [], grp: [] }; S.mode = 'prop'; S.ctx.prop = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto ikev2 policy', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).pol[a[0]]; return ''; } R_(S).pol[a[0]] ||= { props: [] }; S.mode = 'pol'; S.ctx.pol = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto ikev2 keyring', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).kr[a[0]]; return ''; } R_(S).kr[a[0]] ||= { peers: {} }; S.mode = 'kr'; S.ctx.kr = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto ikev2 profile', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).prof[a[0]]; return ''; } R_(S).prof[a[0]] ||= { match: [], mfqdn: [], idl: null, authL: null, authR: [], kr: null, tp: null, dpd: null }; S.mode = 'prof'; S.ctx.prof = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto ipsec transform-set', (S, a, n) => { const name = a[0]; if (!name) return INV; if (n) { delete R_(S).tset[name]; return ''; } const t = a.slice(1).map(x => x.toLowerCase()); let enc = null, int = null, k = 0; while (k < t.length) { if (/^esp-(aes|gcm|3des|des|null)$/.test(t[k])) { enc = t[k]; if (/^\d+$/.test(t[k + 1] || '')) { enc += ' ' + t[k + 1]; k++; } else if (!/^esp-(3des|des|null)$/.test(t[k])) enc += ' 128'; } else if (/^esp-(sha|sha256|sha384|sha512|md5)-hmac$/.test(t[k])) int = t[k]; else return INV; k++; } if (!enc) return '% Indique au moins un algorithme de chiffrement ESP (ex : esp-aes 256)'; if (enc.startsWith('esp-gcm') && int) return '% Transform set incompatible : esp-gcm assure déjà l\'intégrité (aucun HMAC à ajouter).'; R_(S).tset[name] = { enc, int: int || (enc.startsWith('esp-gcm') ? 'gcm' : null), mode: (R_(S).tset[name] || {}).mode || 'tunnel' }; S.mode = 'tset'; S.ctx.tset = name; return ''; }, { rest: 1, ph: 'NOM esp-aes 256 esp-sha256-hmac' }),
  C_('crypto ipsec profile', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).ipsp[a[0]]; return ''; } R_(S).ipsp[a[0]] ||= { tset: null, ikprof: null, pfs: null }; S.mode = 'ipsp'; S.ctx.ipsp = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto map', (S, a, n) => { const name = a[0], seq = +a[1]; if (!name || !(seq >= 1)) return INV; const r = R_(S); if (n) { if (r.cmap[name]) delete r.cmap[name].ent[seq]; return ''; } r.cmap[name] ||= { ent: {} }; r.cmap[name].ent[seq] ||= { peer: null, tset: null, ikprof: null, acl: null, pfs: null }; S.mode = 'cmap'; S.ctx.cmap = [name, seq]; return (r.cmap[name].ent[seq].peer == null) ? '% NOTE: This new crypto map will remain disabled until a peer\n        and a valid access list have been configured.' : ''; }, { rest: 1, ph: 'NOM <seq> ipsec-isakmp' }),
  C_('crypto pki trustpoint', (S, a, n) => { if (!a[0]) return INV; const r = R_(S); if (n) { delete r.tp[a[0]]; return '% Removing an enrolled trustpoint will destroy all certificates\n received from the related Certificate Authority.'; } r.tp[a[0]] ||= { url: null, subj: null, san: null, rev: 'crl', kp: null, sn: true, ipa: true, ca: false, cert: null }; S.mode = 'tp'; S.ctx.tp = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('ip sla schedule', (S, a, n) => { const id = +a[0], s = R_(S).sla[id]; if (!(id >= 1)) return INV; if (!s) return `%Error: Entry ${id} does not exist`; s.sched = !n; return ''; }, { rest: 1, ph: '<1-2147483647> life forever start-time now' }),
  C_('ip sla', (S, a, n) => { const id = +a[0]; if (!(id >= 1)) return INV; const r = R_(S); if (n) { delete r.sla[id]; return ''; } r.sla[id] ||= { target: null, src: null, freq: 60, sched: false }; S.mode = 'sla'; S.ctx.sla = id; return ''; }, { rest: 1, ph: '<1-2147483647>' }),
  C_('track', (S, a, n) => { const id = +a[0]; if (!(id >= 1 && id <= 1000)) return INV; const r = R_(S); if (n) { delete r.track[id]; return ''; } if (/^ip$/i.test(a[1] || '') && /^sla$/i.test(a[2] || '') && +a[3] >= 1) { r.track[id] = { sla: +a[3], what: /^state$/i.test(a[4] || '') ? 'state' : 'reachability' }; S.mode = 'trk'; S.ctx.trk = id; return ''; } return '% Ce simulateur gère : track <n> ip sla <n> reachability'; }, { rest: 1, ph: '<1-1000> ip sla <n> reachability' }),
  C_('crypto pki certificate map', (S, a, n) => { const name = a[0], q = +a[1]; if (!name || !(q >= 1)) return INV; const r = R_(S); if (n) { if (r.cmapc[name]) delete r.cmapc[name][q]; return ''; } (r.cmapc[name] ||= {})[q] ||= []; S.mode = 'cmc'; S.ctx.cmc = [name, q]; return ''; }, { rest: 1, ph: 'NOM <1-65535>' }),
  C_('crypto isakmp policy', (S, a, n) => { const k = +a[0]; if (!(k >= 1 && k <= 10000)) return INV; const r = R_(S); if (n) { delete r.isa[k]; return ''; } r.isa[k] ||= {}; S.mode = 'isa'; S.ctx.isa = k; return ''; }, { rest: 1, ph: '<1-10000>' }),
  C_('crypto isakmp key', (S, a, n) => { const key = a[0], i = a.findIndex(x => /^address$/i.test(x)), ip = i > 0 ? ip2n(a[i + 1] || '') : null; if (!key || ip == null) return INV; const r = R_(S); r.isk = r.isk.filter(x => x.addr !== ip); if (!n) r.isk.push({ key, addr: ip }); return ''; }, { rest: 1, ph: 'CLÉ address A.B.C.D' }),
  C_('crypto ikev2 fragmentation', (S, a, n) => { const r = R_(S); if (n) { r.ikeFrag = null; return ''; } let m = 576; if (/^mtu$/i.test(a[0] || '')) { m = +a[1]; if (!(m >= 68 && m <= 1500)) return INV; } r.ikeFrag = m; return ''; }, { rest: 1, sub: [['mtu', 'MTU']] }),
  C_('crypto ikev2 nat keepalive', (S, a, n) => { const v = +a[0]; if (n) { R_(S).natKa = null; return ''; } if (!(v >= 5 && v <= 3600)) return INV; R_(S).natKa = v; return ''; }, { rest: 1, ph: '<5-3600> secondes' }),
  C_('crypto ipsec security-association lifetime', (S, a, n) => saLife(R_(S).saLife ||= {}, a, n), { rest: 1, sub: [['seconds', 'Time-based key duration in seconds'], ['kilobytes', 'Volume-based key duration']] }),
  C_('crypto key zeroize rsa', (S, a) => { const r = R_(S); if (a[0]) { if (!r.keys[a[0]]) return `% No Signature RSA Keys found in configuration.`; delete r.keys[a[0]]; } else r.keys = {}; return '% All keys will be removed.\n% All router certs issued using these keys will also be removed.'; }, { rest: 1, ph: '[label]' }),
  ...ENDC, C_('exit', S => { S.mode = 'priv'; return ''; }),
];
function staticRoute(S, a, n) {
  let vrf = null; if (/^vrf$/i.test(a[0] || '')) { vrf = a[1]; if (!vrf) return INV; if (!R_(S).vrf[vrf]) return `% IP routing table ${vrf} does not exist. Create first`; a = a.slice(2); }
  const p = ip2n(a[0]), m = ip2n(a[1]); if (p == null || m == null || !validMask(m)) return INV;
  const r = R_(S), pp = netOf(p, m); let nh = null, ifn = null, k = 2;
  if (n && a.length === 2) { r.routes = r.routes.filter(s => !(s.p === pp && s.m === m && (s.vrf || null) === vrf)); return ''; }
  const q = pIf(a.slice(2)); if (q) { ifn = q.ifn; k = 2 + q.used; if (a[k] && ip2n(a[k]) != null) { nh = ip2n(a[k]); k++; } } else { nh = ip2n(a[2]); if (nh == null) return INV; k = 3; }
  let ad = 1, track = null;
  if (a[k] != null && /^\d+$/.test(a[k])) { if (+a[k] < 1 || +a[k] > 255) return INV; ad = +a[k]; k++; }
  while (a[k] != null) { const w = a[k].toLowerCase(); if (w === 'track' && /^\d+$/.test(a[k + 1] || '')) { track = +a[k + 1]; k += 2; } else if (w === 'name' && a[k + 1]) k += 2; else if (w === 'permanent') k++; else return INV; }
  r.routes = r.routes.filter(s => !(s.p === pp && s.m === m && (s.vrf || null) === vrf && (n ? (a.length <= 2 || (s.nh === nh && s.ifn === ifn)) : (s.nh === nh && s.ifn === ifn))));
  if (!n) r.routes.push({ p: pp, m, nh, ifn, ad, vrf, track });
  return '';
}
// --------------------------------------------------------------- (config-if)#
CMD.if = [
  C_('ip address', (S, a, n) => { const i = curIf(S); if (n) { i.ip = i.mask = null; return ''; } const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null || m == null || !validMask(m)) return INV; i.ip = ip; i.mask = m; return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
  C_('shutdown', (S, a, n) => { curIf(S).shut = !n; return ''; }),
  C_('description', (S, a, n) => { curIf(S).desc = n ? '' : a.join(' '); return ''; }, { rest: 1 }),
  C_('vrf forwarding', (S, a, n) => { const i = curIf(S), r = R_(S); if (n) { if (i.vrf) { i.vrf = null; i.ip = i.mask = null; } return ''; } if (!a[0]) return INV; if (!r.vrf[a[0]]) return `% VRF ${a[0]} not configured.`; if (i.vrf === a[0]) return ''; const had = i.ip != null; i.vrf = a[0]; i.ip = i.mask = null; return had ? `% Interface ${longIf(i.name)} IPv4 disabled and address(es) removed due to enabling VRF ${a[0]}` : ''; }, { rest: 1, ph: 'NOM' }),
  C_('ip nat inside', (S, a, n) => { curIf(S).natIn = !n; return ''; }), C_('ip nat outside', (S, a, n) => { curIf(S).natOut = !n; return ''; }),
  C_('ip access-group', (S, a, n) => { if (n) { curIf(S).aclIn = null; return ''; } if (!a[0] || !/^in$/i.test(a[1] || '')) return '% Ce simulateur gère : ip access-group NOM in'; curIf(S).aclIn = a[0]; return ''; }, { rest: 1, ph: 'NOM in' }),
  C_('crypto map', (S, a, n) => { const i = curIf(S); if (n) { i.cmap = null; return ''; } if (!a[0]) return INV; i.cmap = a[0]; return `${stamp(S.rn)}%CRYPTO-6-ISAKMP_ON_OFF: ISAKMP is ON`; }, { rest: 1, ph: 'NOM' }),
  C_('tunnel source', (S, a, n) => { const i = curIf(S); if (n) { i.tun.src = null; return ''; } const p = pIf(a); if (!p) return INV; i.tun.src = p.ifn; return ''; }, { rest: 1, ph: '<interface>' }),
  C_('tunnel destination', (S, a, n) => { const i = curIf(S); if (n) { i.tun.dst = null; return ''; } const ip = ip2n(a[0]); if (ip == null) return INV; i.tun.dst = ip; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('tunnel vrf', (S, a, n) => { const i = curIf(S); if (n) { i.tun.vrf = null; return ''; } if (!a[0]) return INV; if (!R_(S).vrf[a[0]]) return `% VRF ${a[0]} not configured.`; i.tun.vrf = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('tunnel mode ipsec ipv4', (S, a, n) => { curIf(S).tun.ipsec = !n; return ''; }), C_('tunnel mode gre ip', (S, a, n) => { curIf(S).tun.ipsec = false; return ''; }),
  C_('tunnel protection ipsec profile', (S, a, n) => { const i = curIf(S); if (n) { i.tun.prot = null; return ''; } if (!a[0]) return INV; i.tun.prot = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('ip tcp adjust-mss', (S, a, n) => { curIf(S).mss = n ? null : +a[0] || null; return ''; }, { rest: 1, ph: '<500-1460>' }),
  C_('ip mtu', (S, a, n) => { curIf(S).mtu = n ? null : +a[0] || null; return ''; }, { rest: 1 }),
  C_('exit', toConf), ...ENDC,
];
// --------------------------------------------------------------- ISAKMP (IKEv1)
const isao = S => R_(S).isa[S.ctx.isa];
CMD.isa = [
  C_('encryption', (S, a) => { const v = (a[0] || '').toLowerCase(), k = a[1]; if (!/^(des|3des|aes)$/.test(v)) return INV; isao(S).enc = v === 'aes' ? 'aes-cbc-' + (k || '128') : v; return ''; }, { rest: 1, sub: [['aes', 'AES'], ['3des', 'Three key triple DES'], ['des', 'DES (56 bit keys)']] }),
  C_('hash', (S, a) => { const v = (a[0] || '').toLowerCase(); if (!/^(sha|sha256|sha384|sha512|md5)$/.test(v)) return INV; isao(S).hash = v; return ''; }, { rest: 1, sub: [['sha', 'SHA-1'], ['sha256', 'SHA-256'], ['md5', 'MD5']] }),
  C_('authentication', (S, a) => { const v = authArg(a[0]); if (!v) return INV; isao(S).auth = v; return ''; }, { rest: 1, sub: [['pre-share', 'Pre-Shared Key'], ['rsa-sig', 'Rivest-Shamir-Adleman Signature']] }),
  C_('group', (S, a) => { if (!GRP.includes(a[0] || '')) return INV; isao(S).grp = a[0]; return ''; }, { rest: 1, sub: GRP.map(g => [g, 'Diffie-Hellman group ' + g]) }),
  C_('lifetime', (S, a) => { const v = +a[0]; if (!(v >= 60 && v <= 86400)) return INV; isao(S).life = v; return ''; }, { rest: 1, ph: '<60-86400>' }),
  C_('exit', toConf), ...ENDC];
// --------------------------------------------------------------- IP SLA, track, carte de certificats
const slo = S => R_(S).sla[S.ctx.sla];
CMD.sla = [C_('icmp-echo', (S, a) => { const ip = ip2n(a[0] || ''); if (ip == null) return INV; const s = slo(S); s.target = ip; s.src = null; const k = a.findIndex(x => /^source-int/i.test(x)); if (k >= 0) { const p = pIf(a.slice(k + 1)); if (!p) return INV; s.src = p.ifn; } S.mode = 'slae'; return ''; }, { rest: 1, ph: 'A.B.C.D [source-interface <interface>]' }), C_('exit', toConf), ...ENDC];
CMD.slae = [C_('frequency', (S, a) => { const v = +a[0]; if (!(v >= 1 && v <= 604800)) return INV; slo(S).freq = v; return ''; }, { rest: 1, ph: '<1-604800>' }), C_('threshold', () => '', { rest: 1 }), C_('timeout', () => '', { rest: 1 }), C_('exit', S => { S.mode = 'conf'; return ''; }), ...ENDC];
CMD.trk = [C_('delay', () => '', { rest: 1 }), C_('exit', toConf), ...ENDC];
const cmc = S => R_(S).cmapc[S.ctx.cmc[0]][S.ctx.cmc[1]];
const cmRule = f => (S, a, n) => { const op = (a[0] || '').toLowerCase(), v = a.slice(1).join(' '); if (!/^(co|eq|nc)$/.test(op) || !v) return INV; const l = cmc(S), k = l.findIndex(x => x.f === f && x.op === op && x.v === v); if (n) { if (k >= 0) l.splice(k, 1); return ''; } if (k < 0) l.push({ f, op, v }); return ''; };
CMD.cmc = [C_('subject-name', cmRule('subject-name'), { rest: 1, sub: [['co', 'contains'], ['eq', 'equal'], ['nc', 'does not contain']] }), C_('issuer-name', cmRule('issuer-name'), { rest: 1, sub: [['co', 'contains'], ['eq', 'equal'], ['nc', 'does not contain']] }), C_('alt-subject-name', cmRule('alt-subject-name'), { rest: 1, sub: [['co', 'contains'], ['eq', 'equal']] }), C_('exit', toConf), ...ENDC];
// --------------------------------------------------------------- VRF
CMD.vrf = [C_('address-family ipv4', S => { R_(S).vrf[S.ctx.vrf].af4 = true; S.mode = 'vaf'; return ''; }), C_('description', () => '', { rest: 1 }), C_('rd', () => '', { rest: 1 }), C_('exit', toConf), ...ENDC];
CMD.vaf = [C_('exit-address-family', S => { S.mode = 'vrf'; return ''; }), C_('exit', S => { S.mode = 'vrf'; return ''; }), ...ENDC];
// --------------------------------------------------------------- IKEv2
const listCmd = (key, ALLOWED, extra) => (S, a, n) => { const v = a.map(x => x.toLowerCase()); if (!v.length || v.some(x => !ALLOWED.includes(x))) return INV; const p = R_(S).prop[S.ctx.prop]; if (extra) { const e = extra(p, v, n); if (e) return e; } p[key] = n ? p[key].filter(x => !v.includes(x)) : [...new Set(p[key].concat(v))]; return ''; };
CMD.prop = [
  C_('encryption', listCmd('enc', ENC), { rest: 1, sub: ENC.map(x => [x, '']) }),
  C_('integrity', listCmd('int', INTG), { rest: 1, sub: INTG.map(x => [x, '']) }),
  C_('prf', listCmd('prf', INTG), { rest: 1, sub: INTG.map(x => [x, '']) }),
  C_('group', listCmd('grp', GRP), { rest: 1, sub: GRP.map(x => [x, 'DH group ' + x]) }),
  C_('exit', toConf), ...ENDC,
];
CMD.pol = [C_('proposal', (S, a, n) => { const p = R_(S).pol[S.ctx.pol]; if (!a[0]) return INV; p.props = p.props.filter(x => x !== a[0]); if (!n) p.props.push(a[0]); return ''; }, { rest: 1, ph: 'NOM' }), C_('match address local', () => '', { rest: 1 }), C_('exit', toConf), ...ENDC];
CMD.kr = [C_('peer', (S, a, n) => { if (!a[0]) return INV; const k = R_(S).kr[S.ctx.kr]; if (n) { delete k.peers[a[0]]; return ''; } k.peers[a[0]] ||= { addr: null, mask: 0xFFFFFFFF, psk: null }; S.mode = 'krp'; S.ctx.krp = a[0]; return ''; }, { rest: 1, ph: 'NOM' }), C_('exit', toConf), ...ENDC];
const krp = S => R_(S).kr[S.ctx.kr].peers[S.ctx.krp];
CMD.krp = [
  C_('address', (S, a, n) => { if (n) { krp(S).addr = null; return ''; } const ip = ip2n(a[0]); if (ip == null) return INV; krp(S).addr = ip; krp(S).mask = a[1] ? ip2n(a[1]) ?? 0xFFFFFFFF : 0xFFFFFFFF; return ''; }, { rest: 1, ph: 'A.B.C.D [masque]' }),
  C_('pre-shared-key', (S, a, n) => { if (n) { krp(S).psk = null; return ''; } let v = a.slice(); if (/^(local|remote)$/i.test(v[0])) v = v.slice(1); if (v[0] === '0' || v[0] === '6') v = v.slice(1); if (!v.length) return INV; krp(S).psk = v.join(' '); return ''; }, { rest: 1, ph: 'CLÉ' }),
  C_('exit', S => { S.mode = 'kr'; return ''; }), ...ENDC];
const prof = S => R_(S).prof[S.ctx.prof];
const AUTHM = [['pre-share', 'Pre-Shared Key'], ['rsa-sig', 'Rivest-Shamir-Adleman Signature'], ['ecdsa-sig', 'ECDSA Signature']];
const authArg = v => /^pre/i.test(v || '') ? 'pre-share' : /^rsa/i.test(v || '') ? 'rsa-sig' : /^ecdsa/i.test(v || '') ? 'ecdsa-sig' : null;
CMD.prof = [
  C_('match identity remote address', (S, a, n) => { const ip = ip2n(a[0]); if (ip == null) return INV; const m = a[1] ? ip2n(a[1]) : 0xFFFFFFFF; const P = prof(S); P.match = P.match.filter(x => x.ip !== ip); if (!n) P.match.push({ ip, mask: m ?? 0xFFFFFFFF }); return ''; }, { rest: 1, ph: 'A.B.C.D [masque]' }),
  C_('match identity remote fqdn', (S, a, n) => { let v = a[0] || ''; if (/^domain$/i.test(v)) return '% Ce simulateur gère : match identity remote fqdn <nom complet>'; if (!v) return INV; v = v.toLowerCase(); const P = prof(S); P.mfqdn = P.mfqdn.filter(x => x !== v); if (!n) P.mfqdn.push(v); return ''; }, { rest: 1, ph: 'WORD' }),
  C_('identity local', (S, a, n) => { const P = prof(S); if (n) { P.idl = null; return ''; } const k = (a[0] || '').toLowerCase(); if (k === 'fqdn' && a[1]) { P.idl = { t: 'fqdn', v: a[1].toLowerCase() }; return ''; } if (k === 'address' && ip2n(a[1] || '') != null) { P.idl = null; return ''; } if (k === 'dn') { P.idl = { t: 'dn' }; return ''; } return INV; }, { rest: 1, sub: [['fqdn', 'Use FQDN as local identity'], ['address', 'Use IP address as local identity'], ['dn', 'Use DN from certificate as local identity']] }),
  C_('authentication local', (S, a, n) => { const m = authArg(a[0]); if (!m) return INV; prof(S).authL = n ? null : m; return ''; }, { rest: 1, sub: AUTHM }),
  C_('authentication remote', (S, a, n) => { const m = authArg(a[0]); if (!m) return INV; const P = prof(S); P.authR = P.authR.filter(x => x !== m); if (!n) P.authR.push(m); return ''; }, { rest: 1, sub: AUTHM }),
  C_('keyring local', (S, a, n) => { prof(S).kr = n ? null : a[0] || null; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('match certificate', (S, a, n) => { const P = prof(S); if (!a[0]) return INV; P.mcert = (P.mcert || []).filter(x => x !== a[0]); if (!n) P.mcert.push(a[0]); return ''; }, { rest: 1, ph: 'NOM de la carte de certificats' }),
  C_('pki trustpoint', (S, a, n) => { const P = prof(S); if (n) { P.tp = null; return ''; } if (!a[0]) return INV; P.tp = a[0]; return R_(S).tp[a[0]] ? '' : `% Trustpoint ${a[0]} not found. Configure it first.`; }, { rest: 1, ph: 'NOM' }),
  C_('dpd', (S, a, n) => { const P = prof(S); if (n) { P.dpd = null; return ''; } const i = +a[0], t = +a[1], m = (a[2] || '').toLowerCase(); if (!(i >= 10 && i <= 3600) || !(t >= 2 && t <= 60) || !/^(on-demand|periodic)$/.test(m)) return INV; P.dpd = { i, t, m }; return ''; }, { rest: 1, ph: '<10-3600> <2-60> {on-demand | periodic}' }),
  C_('lifetime', (S, a, n) => { const v = +a[0]; if (n) { prof(S).life = null; return ''; } if (!(v >= 120 && v <= 86400)) return INV; prof(S).life = v; return ''; }, { rest: 1, ph: '<120-86400> secondes' }),
  C_('exit', toConf), ...ENDC];
CMD.tset = [C_('mode', (S, a) => { const m = (a[0] || '').toLowerCase(); if (!/^(tunnel|transport)$/.test(m)) return INV; R_(S).tset[S.ctx.tset].mode = m; return ''; }, { rest: 1, sub: [['tunnel', ''], ['transport', '']] }), C_('exit', toConf), ...ENDC];
const ipsp = S => R_(S).ipsp[S.ctx.ipsp];
const PFSG = ['group1', 'group2', 'group5', 'group14', 'group15', 'group16', 'group19', 'group20', 'group21', 'group24'];
const saLife = (o, a, n) => { const k = (a[0] || '').toLowerCase(), v = +a[1]; if (n) { if (k === 'seconds') o.lifeS = null; else if (k === 'kilobytes') o.lifeK = null; return ''; } if (k === 'seconds' && v >= 120 && v <= 2592000) { o.lifeS = v; return ''; } if (k === 'kilobytes' && v >= 2560 && v <= 4294967295) { o.lifeK = v; return ''; } return INV; };
CMD.ipsp = [C_('set security-association lifetime', (S, a, n) => saLife(ipsp(S), a, n), { rest: 1, sub: [['seconds', 'Time-based key duration in seconds'], ['kilobytes', 'Volume-based key duration']] }), C_('set transform-set', (S, a, n) => { ipsp(S).tset = n ? null : a[0] || null; return ''; }, { rest: 1 }), C_('set ikev2-profile', (S, a, n) => { ipsp(S).ikprof = n ? null : a[0] || null; return ''; }, { rest: 1 }), C_('set pfs', (S, a, n) => { if (!n && a[0] && !PFSG.includes(a[0].toLowerCase())) return INV; ipsp(S).pfs = n ? null : (a[0] || 'group14').toLowerCase(); return ''; }, { rest: 1, sub: PFSG.map(g => [g, '']) }), C_('exit', toConf), ...ENDC];
const ce = S => R_(S).cmap[S.ctx.cmap[0]].ent[S.ctx.cmap[1]];
CMD.cmap = [C_('set peer', (S, a, n) => { const ip = ip2n(a[0]); if (n) { ce(S).peer = null; return ''; } if (ip == null) return INV; ce(S).peer = ip; return ''; }, { rest: 1, ph: 'A.B.C.D' }), C_('set transform-set', (S, a, n) => { ce(S).tset = n ? null : a[0] || null; return ''; }, { rest: 1 }), C_('set ikev2-profile', (S, a, n) => { ce(S).ikprof = n ? null : a[0] || null; return ''; }, { rest: 1 }), C_('match address', (S, a, n) => { ce(S).acl = n ? null : a[0] || null; return ''; }, { rest: 1, ph: 'ACL' }), C_('set pfs', (S, a, n) => { ce(S).pfs = n ? null : (a[0] || 'group14'); return ''; }, { rest: 1 }), C_('exit', toConf), ...ENDC];
CMD.acl = [C_('permit', (S, a, n) => aclEntry(R_(S), S.ctx.acl, ['permit', ...a], n), { rest: 1, ph: 'proto source dest [eq port]' }), C_('deny', (S, a, n) => aclEntry(R_(S), S.ctx.acl, ['deny', ...a], n), { rest: 1, ph: 'proto source dest [eq port]' }), C_('remark', () => '', { rest: 1 }), C_('exit', toConf), ...ENDC];
// --------------------------------------------------------------- (ca-trustpoint)#
const tpo = S => R_(S).tp[S.ctx.tp];
CMD.tp = [
  C_('enrollment url', (S, a, n) => { tpo(S).url = n ? null : (a[0] || null); return a[0] || n ? '' : INV; }, { rest: 1, ph: 'http://hôte[:port]/chemin' }),
  C_('enrollment terminal', () => '% Ce simulateur gère l\'enrôlement SCEP : enrollment url http://…'),
  C_('subject-name', (S, a, n) => { tpo(S).subj = n ? null : (a.join(' ') || null); return ''; }, { rest: 1, ph: 'CN=…,O=…,C=…' }),
  C_('subject-alt-name', (S, a, n) => { tpo(S).san = n ? null : (a[0] || null); return ''; }, { rest: 1, ph: 'WORD' }),
  C_('revocation-check', (S, a, n) => { const v = (a[0] || '').toLowerCase(); if (n) { tpo(S).rev = 'crl'; return ''; } if (!/^(crl|none|ocsp)$/.test(v)) return INV; tpo(S).rev = v === 'ocsp' ? 'crl' : v; return ''; }, { rest: 1, sub: [['crl', 'Revocation check by CRL'], ['none', 'Ignore revocation check'], ['ocsp', 'Revocation check by OCSP']] }),
  C_('rsakeypair', (S, a, n) => { tpo(S).kp = n ? null : (a[0] || null); return ''; }, { rest: 1, ph: 'LABEL [taille]' }),
  C_('eckeypair', (S, a, n) => { tpo(S).kp = n ? null : (a[0] || null); return ''; }, { rest: 1, ph: 'LABEL' }),
  C_('serial-number', (S, a, n) => { tpo(S).sn = n || !/^none$/i.test(a[0] || ''); return ''; }, { rest: 1, sub: [['none', 'Do not include serial number']] }),
  C_('ip-address', (S, a, n) => { tpo(S).ipa = n || !/^none$/i.test(a[0] || ''); return ''; }, { rest: 1, sub: [['none', 'Do not include IP address']] }),
  C_('fqdn', () => '', { rest: 1 }), C_('auto-enroll', () => '', { rest: 1 }),
  C_('exit', toConf), ...ENDC];

// ================================================================ cœur de l'interpréteur
function prompt(S) { return S.L.R[S.rn].host + MODES[S.mode]; }
const tok = s => s.trim().split(/\s+/).filter(Boolean);
function resolve(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); let best = null;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i === c.w.length && (!best || c.w.length > best.w.length)) best = c; }
  if (best) { for (let i = 0; i < best.w.length; i++) { if (best.w[i] === lt[i]) continue; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i])); if (alts.size > 1) return { err: 'amb' }; } if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length }; return { c: best, args: toks.slice(best.w.length) }; }
  let maxI = 0, partial = false; for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) { const i = lt.length - 1; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))).map(c => c.w.slice(0, i + 1).join(' '))); if (alts.size > 1 && ![...alts].some(a => a.split(' ')[i] === lt[i])) return { err: 'amb' }; return { err: 'inc' }; }
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) { const t = tok(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat(prompt(S).length + idx) + '^\n% Invalid input detected at \'^\' marker.'; }
// filtres « | include / exclude / begin / section » : expressions régulières comme sur IOS (| . * […])
function pipes(text, ps) { let lines = text.split('\n'); for (const p of ps) { const t = tok(p); if (!t.length) continue; const k = t[0].toLowerCase(); const src = t.slice(1).join(' '); let re; try { re = new RegExp(src, 'i'); } catch (e) { re = new RegExp(src.replace(/[+?^${}()|[\]\\]/g, '\\$&'), 'i'); } if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l)); else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l)); else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); } else if ('section'.startsWith(k)) { const o = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) o.push(l); } lines = o; } } return lines.join('\n'); }
function exec(S, line) {
  const L = S.L; curL = L;
  if (S.pending) { const f = S.pending; S.pending = null; const r = f(String(line).trim()); const o = r && typeof r === 'object' ? r : { out: r || '' }; if (!L.quiet && !S.pending) compute(L); return o; }
  const [cmd, ...pp] = String(line).split('|'); let t = tok(cmd); if (!t.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = S.mode, ctx = S.ctx; S.mode = 'priv'; const r = exec(S, t.slice(1).join(' ') + (pp.length ? '|' + pp.join('|') : '')); if (S.mode === 'priv') { S.mode = sv; S.ctx = ctx; } return r; }
  let neg = false;
  if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); if (!t.length) return { out: '% Incomplete command.' }; }
  if (mode === 'acl' && /^\d+$/.test(t[0])) { const r = R_(S), list = r.acl[S.ctx.acl] ||= []; let o2; if (neg && t.length === 1) { const k = list.findIndex(e => e.seq === +t[0]); if (k >= 0) list.splice(k, 1); o2 = ''; } else o2 = aclEntry(r, S.ctx.acl, t, neg); if (o2 === INV) o2 = caret(S, line, 1); if (!L.quiet) compute(L); return { out: o2 }; }
  let res = resolve(CMD[mode] || [], t);
  if (!res.c && mode !== 'conf' && isCfg(mode)) { const r2 = resolve(CMD.conf, t); if (r2.c && r2.c.w[0] !== 'exit' && r2.c.w[0] !== 'end') { S.mode = 'conf'; res = r2; } }
  if (!res.c) { if (res.err === 'amb') return { out: `% Ambiguous command:  "${String(line).trim()}"` }; if (res.err === 'inc') return { out: '% Incomplete command.' }; return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)) }; }
  let o = res.c.f(S, res.args, neg);
  if (o && typeof o === 'object') { if (isCfg(mode) && !L.quiet && !S.pending) compute(L); return o; }
  if (o === INV) o = caret(S, cmd, t.length - 1 + (neg ? 1 : 0));
  o = o || '';
  if (pp.length && o) o = pipes(o, pp);
  if (isCfg(mode) && !L.quiet) compute(L);
  return { out: o };
}

// Signature de la configuration (sans compteurs ni journaux) : sert à savoir si « write memory » est à jour
function cfgSig(r) { return JSON.stringify(r, (k, v) => ['out', 'log', 'xlat', 'dbg', 'dbgPki', 'dbgEsp', 'startup', 'hits', 'boot', 'set', 'ok', 'crlc'].includes(k) ? undefined : v); }

// ================================================================ API des objectifs
const api = {
  props: (L, rn) => propsOf(L.R[rn]).filter(propComplete),
  saved: (L, rn) => L.R[rn].startup != null && L.R[rn].startup === cfgSig(L.R[rn]),
  sa: (L, a, b) => L.c.sa.find(s => (s.a === a && s.b === b) || (s.a === b && s.b === a)) || null,
  saOn: (L, rn, ifn) => { const s = L.c.byPol[rn + '|' + ifn + '|']; return s && !s.stale ? s : null; },
  tunUp: (L, rn, ifn) => !!L.c.tun[rn + '|' + ifn],
  ping: (L, rn, dst, src) => ping(L, rn, ip2n(dst), src ? ip2n(src) : null).res === '!',
  pingNat: (L, rn, dst, src) => ping(L, rn, ip2n(dst), src ? ip2n(src) : null).natted,
  route: (L, rn, ip) => lookup(L, L.R[rn], ip2n(ip), null),
  paths: (L, rn, ip) => lookupAll(L, L.R[rn], ip2n(ip), null).map(e => e.ifn),
  R: (L, rn) => L.R[rn], n2ip, ip2n,
  aclHas: (L, rn, name, act, proto, port) => (L.R[rn].acl[name] || []).some(e => e.act === act && e.proto === proto && (port == null || e.port === port)),
  synced: (L, rn) => isSynced(L, L.R[rn]),
  certOk: (L, rn, tp) => certOk(L, rn, tp),
  whatIf: (L, mut, fn) => whatIf(L, mut, fn),
  cut: (rn, ifn) => L2 => { L2.cut[rn + '|' + ifn] = true; },
  weak: p => p.enc.some(x => WEAK.enc.includes(x)) || p.int.some(x => WEAK.int.includes(x)) || p.prf.some(x => WEAK.int.includes(x)) || p.grp.some(x => WEAK.grp.includes(x)),
};

G.VPN = {
  // arithmétique et formats
  ip2n, n2ip, bits, validMask, len2mask, netOf, pad, hash, hex, iosDate, stamp, longIf, normIf, pIf, tok, dhName, propTxt, espName, tsTxt, idShort,
  // constantes
  ENC, INTG, GRP, DEFPROP, DHN, CA, WEAK, AEAD, MODES, INV, CMD, C_,
  // modèle
  createLab, session, snapshot, restore, clone, compute, emit, rib, lookup, lookupAll, aclMatch, aclPermits, policies, propsOf, propComplete,
  wanIfs, isWan, wanOf, pubOf, pubIp, natted, owner, byPub, inetHost, ifUp, isCut, svcReach, ntpPeer, isSynced, timeOf, keyFor, issue, validate, certOk,
  hostOf, carry, ping, count, whatIf, idOf, cfgSig, plainMtu, pathMtu, slaUp, trackUp, certMapMatch, trace,
  // interpréteur
  prompt, resolve, caret, pipes, exec, isCfg, R_, api,
};
})(typeof window !== 'undefined' ? window : globalThis);
