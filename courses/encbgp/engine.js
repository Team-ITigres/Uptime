/* Uptime — cours ENCOR « eBGP et policy-based routing » : interpréteur Cisco IOS XE 17 simulé (modes, abréviations,
   aide « ? », complétion Tab, filtres « | include/section/begin/exclude/count ») et adaptateur G.ENGINE.
   Repris du cours BGP, recentré sur le programme ENCOR 3.2.c et 3.2.d : familles d'adresses, options du meilleur chemin,
   « best-path-reason », listes d'accès, route-maps de PBR, IP SLA, object tracking, « debug ip policy ».
   Le modèle (sessions, politiques, élection, acheminement, sérialisation) vit dans sim.js (G.XBGP). */
(function (G) {
'use strict';
const NS = G.XBGP;
if (!NS) throw new Error('eBGP : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hms, normIf, longIf, parseComm, commStr, WK, mkIf, mkBgp, snap, owner, rid, lpm, compute, ping, runText, api } = NS;

// ---------------------------------------------------------------- modes et outils
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', rtr: '(config-router)#', rm: '(config-route-map)#', af: '(config-router-af)#', nx: '(config-ext-nacl)#', ns: '(config-std-nacl)#', sla: '(config-ip-sla)#', slae: '(config-ip-sla-echo)#', trk: '(config-track)#' };
const isCfg = m => !['exec', 'priv'].includes(m);
const R_ = S => S.L.R[S.rn];
const INV = '__INV__';
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null, cr: !!o.cr });
const pIf = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
const bgp = S => R_(S).bgp;
const age = (S, k) => hms((Date.now() - (S.L.st.t[k] || Date.now())) / 1000);
const isPriv = as => (as >= 64512 && as <= 65534) || (as >= 4200000000 && as <= 4294967294);

function session(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, mode: 'exec', ctx: {}, pending: null }; }

// ---------------------------------------------------------------- neighbor …
const NBW = ['peer-group', 'remove-private-as', 'allowas-in', 'remote-as', 'update-source', 'next-hop-self', 'route-map', 'prefix-list', 'filter-list', 'password', 'ebgp-multihop', 'ttl-security', 'maximum-prefix', 'send-community', 'soft-reconfiguration', 'timers', 'route-reflector-client', 'default-originate', 'shutdown', 'description', 'activate', 'weight', 'disable-connected-check'];
const NBH = { weight: 'Set default weight for routes from this neighbor', 'disable-connected-check': 'one-hop away EBGP peer using loopback address', 'peer-group': 'Member of the peer-group', 'remove-private-as': 'Remove private AS number from outbound updates', 'allowas-in': 'Accept as-path with my AS present in it', 'remote-as': 'Specify a BGP neighbor', 'update-source': 'Source of routing updates', 'next-hop-self': 'Disable the next hop calculation for this neighbor', 'route-map': 'Apply route map to neighbor', 'prefix-list': 'Filter updates to/from this neighbor', 'filter-list': 'Establish BGP filters', password: 'Set a password', 'ebgp-multihop': 'Allow EBGP neighbors not on directly connected networks', 'ttl-security': 'BGP ttl security check', 'maximum-prefix': 'Maximum number of prefixes accepted from this peer', 'send-community': 'Send Community attribute to this neighbor', 'soft-reconfiguration': 'Per neighbor soft reconfiguration', timers: 'BGP per neighbor timers', 'route-reflector-client': 'Configure a neighbor as Route Reflector client', 'default-originate': 'Originate default route to this neighbor', shutdown: 'Administratively shut down this neighbor', description: 'Neighbor specific description', activate: 'Enable the Address Family for this Neighbor' };
function nbCmd(S, a, n) {
  const b = bgp(S), ipS = a[0], ip = ip2n(ipS); b.pg ||= {};
  const k0 = (a[1] || '').toLowerCase();
  if (ip == null) { // peer-group : « neighbor NOM peer-group » crée le groupe, « neighbor NOM <réglage> » le configure
    if (!ipS || !/^[A-Za-z][\w-]*$/.test(ipS)) return INV;
    if (k0 && 'peer-group'.startsWith(k0) && k0.length > 1 && a.length === 2) { if (n) { delete b.pg[ipS]; for (const x of Object.values(b.nb)) if (x.pg === ipS) delete b.nb[x.ip == null ? '' : n2ip(x.ip)]; return ''; } b.pg[ipS] ||= { ip: null, ras: null }; return ''; }
    if (!b.pg[ipS]) return `% Create the peer-group ${ipS} first`;
    if (!k0) return '% Incomplete command.';
    return nbSet(S, b, ipS, b.pg[ipS], a, n, true);
  }
  const N = b.nb[ipS];
  if (!k0) return '% Incomplete command.';
  if ('peer-group'.startsWith(k0) && k0.length > 1) { const g = a[2]; if (!g) return '% Incomplete command.'; if (n) { if (N) N.pg = null; return ''; } if (!b.pg[g]) return `% Configure the peer-group ${g} first`; if (!N && b.pg[g].ras == null) return '% Specify remote-as or peer-group remote AS first'; (b.nb[ipS] ||= { ip, ras: null }).pg = g; return ''; }
  return nbSet(S, b, ipS, N, a, n, false);
}
function nbSet(S, b, ipS, N, a, n, isGroup) {
  const ip = ip2n(ipS), k0 = (a[1] || '').toLowerCase();
  const hits = NBW.filter(w => w.startsWith(k0)); const k = hits.includes(k0) ? k0 : hits.length === 1 ? hits[0] : null;
  if (!k) return hits.length > 1 ? `% Ambiguous command:  "neighbor ${a.join(' ')}"` : INV;
  if (k === 'remote-as') { const as = +a[2]; if (isGroup) { if (!n && !(as >= 1 && as <= 4294967295)) return INV; N.ras = n ? null : as; return ''; } if (n) { delete b.nb[ipS]; return ''; } if (!(as >= 1 && as <= 4294967295)) return INV; (b.nb[ipS] ||= { ip, ras: null }).ras = as; return ''; }
  if (!N) return '% Specify remote-as or peer-group commands first';
  switch (k) {
    case 'update-source': { if (n) { N.us = null; return ''; } const p = pIf(a.slice(2)); if (!p) return INV; N.us = p.ifn; return ''; }
    case 'ebgp-multihop': if (!n && N.ttl) return 'Remove ttl-security before configuring ebgp-multihop'; N.mh = n ? null : (+a[2] || 255); return '';
    case 'ttl-security': { if (n) { N.ttl = null; return ''; } if (!/^hops$/i.test(a[2] || '')) return a[2] ? INV : '% Incomplete command.'; const h = +a[3]; if (!(h >= 1 && h <= 254)) return a[3] ? INV : '% Incomplete command.'; if (N.mh) return 'Remove ebgp-multihop before configuring ttl-security'; N.ttl = h; return ''; }
    case 'next-hop-self': N.nhs = !n; return '';
    case 'password': { if (n) { N.pwd = null; return ''; } let w = a.slice(2); if (/^[07]$/.test(w[0] || '') && w.length > 1) w = w.slice(1); N.pwd = w.join(' ') || null; return N.pwd ? '' : '% Incomplete command.'; }
    case 'shutdown': {
      if (!/^gr/i.test(a[2] || '')) { N.shut = !n; N.gs = null; return ''; }
      if (n) { N.gs = null; return ''; } const sec = +a[3]; if (!(sec >= 1 && sec <= 65535)) return a[3] ? INV : '% Incomplete command.';
      const g = { left: sec, cm: null, lp: null }; for (let i = 4; i < a.length; i += 2) { if (/^comm/i.test(a[i])) { g.cm = parseComm(a[i + 1]); if (g.cm == null) return INV; } else if (/^local/i.test(a[i])) { g.lp = +a[i + 1]; if (!(g.lp >= 0)) return INV; } else return INV; }
      if (g.cm == null && g.lp == null) return '% Incomplete command.';
      N.gs = g; return '';
    }
    case 'description': N.desc = n ? '' : a.slice(2).join(' '); return '';
    case 'route-reflector-client': N.rrc = !n; return '';
    case 'default-originate': N.defOrig = !n; return '';
    case 'activate': N.act = !n; return '';
    case 'weight': if (n) { N.wt = null; return ''; } if (!(+a[2] >= 0 && +a[2] <= 65535)) return a[2] ? INV : '% Incomplete command.'; N.wt = +a[2]; return '';
    case 'disable-connected-check': N.dcc = n ? null : true; return '';
    case 'remove-private-as': N.rpa = n ? null : true; return '';
    case 'allowas-in': { if (n) { N.aai = null; return ''; } const v = a[2] == null ? 3 : +a[2]; if (!(v >= 1 && v <= 10)) return INV; N.aai = v; return ''; }
    case 'send-community': { if (n) { N.sc = null; return ''; } const t = (a[2] || 'standard').toLowerCase(); const v = ['standard', 'extended', 'both'].find(x => x.startsWith(t)); if (!v) return INV; N.sc = v === 'extended' ? null : v; return v === 'extended' ? '' : ''; }
    case 'soft-reconfiguration': if (!/^in/i.test(a[2] || '')) return a[2] ? INV : '% Incomplete command.'; N.sri = !n; return '';
    case 'timers': { if (n) { N.ka = N.hold = null; return ''; } const ka = +a[2], hold = +a[3]; if (!(ka >= 0 && ka <= 65535) || !(hold >= 0 && hold <= 65535) || a[3] == null) return a[2] ? INV : '% Incomplete command.'; if (hold && hold < 3) return '% Hold time must be zero or at least 3 seconds'; N.ka = ka; N.hold = hold; return ''; }
    case 'maximum-prefix': {
      if (n) { N.maxp = null; return ''; } const v = +a[2]; if (!(v >= 1 && v <= 4294967295)) return a[2] ? INV : '% Incomplete command.';
      const m = { n: v, thr: 75, wo: false, rs: null }; let i = 3;
      if (/^\d+$/.test(a[i] || '')) { const t = +a[i]; if (t < 1 || t > 100) return INV; m.thr = t; i++; }
      if (/^warn/i.test(a[i] || '')) m.wo = true; else if (/^rest/i.test(a[i] || '')) { m.rs = +a[i + 1]; if (!(m.rs >= 1 && m.rs <= 65535)) return INV; } else if (a[i]) return INV;
      N.maxp = m; return '';
    }
    case 'route-map': case 'prefix-list': case 'filter-list': {
      const dir = (a[3] || '').toLowerCase(); if (!a[2] || !/^(in|out)$/.test(dir)) return a[2] ? INV : '% Incomplete command.';
      const f = (k === 'route-map' ? 'rm' : k === 'prefix-list' ? 'pl' : 'fl') + (dir === 'in' ? 'In' : 'Out');
      N[f] = n ? null : a[2]; return '';
    }
  }
  return INV;
}

// ---------------------------------------------------------------- listes et route-maps
function plCmd(S, a, n) {
  const r = R_(S), name = a[0]; if (!name) return INV; let i = 1, seq = null;
  if (/^seq$/i.test(a[i] || '')) { seq = +a[i + 1]; if (!(seq >= 1)) return INV; i += 2; }
  if (n && a.length === 1) { delete r.pl[name]; return ''; }
  if (/^desc/i.test(a[i] || '')) return '';
  const act = (a[i] || '').toLowerCase(); if (act !== 'permit' && act !== 'deny') return INV;
  const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(a[i + 1] || ''); if (!m || ip2n(m[1]) == null || +m[2] > 32) return INV;
  const len = +m[2], p = netOf(ip2n(m[1]), len2mask(len)); let ge = null, le = null;
  if (p !== ip2n(m[1])) return `% Invalid prefix range for ${m[1]}/${len}, make sure: len < ge-value <= le-value`;
  for (let j = i + 2; j < a.length; j += 2) { if (/^ge$/i.test(a[j])) ge = +a[j + 1]; else if (/^le$/i.test(a[j])) le = +a[j + 1]; else return INV; }
  if ((ge != null && !(ge > len && ge <= 32)) || (le != null && !(le > len && le <= 32)) || (ge != null && le != null && ge > le)) return `% Invalid prefix range for ${m[1]}/${len}, make sure: len < ge-value <= le-value`;
  const list = r.pl[name] ||= []; if (seq == null) seq = (list.length ? Math.max(...list.map(e => e.seq)) : 0) + 5;
  const k = list.findIndex(e => e.seq === seq); if (k >= 0) list.splice(k, 1); if (!n) list.push({ seq, act, p, len, ge, le });
  if (!list.length) delete r.pl[name];
  return '';
}
function clCmd(S, a, n) { // ip community-list <1-99> | standard NOM  permit|deny COMMUNAUTÉ…
  const r = R_(S); let name = a[0], i = 1;
  if (/^stan/i.test(name || '')) { name = a[1]; i = 2; } else if (/^exp/i.test(name || '')) return '% Ce simulateur gère les listes standard (numéros 1-99 ou « standard NOM »)';
  else if (!/^\d+$/.test(name || '') || +name < 1 || +name > 99) return INV;
  if (!name) return '% Incomplete command.';
  if (n && a.length === i) { delete r.cl[name]; return ''; }
  const act = (a[i] || '').toLowerCase(); if (act !== 'permit' && act !== 'deny') return INV;
  const vals = a.slice(i + 1).map(parseComm); if (!vals.length || vals.some(v => v == null)) return INV;
  const l = r.cl[name] ||= []; const key = vals.join(','); const k = l.findIndex(e => e.vals.join(',') === key && e.act === act); if (k >= 0) l.splice(k, 1); if (!n) l.push({ act, vals });
  if (!l.length) delete r.cl[name];
  return '';
}
// Listes d'accès : « [seq] permit|deny [protocole] source [port] destination [port] [established] »
const PORTS = { www: 80, http: 80, https: 443, bgp: 179, domain: 53, ftp: 21, telnet: 23, smtp: 25, syslog: 514, ntp: 123, snmp: 161 };
function parseAce(t, std) {
  const act = (t[0] || '').toLowerCase(), A = ['permit', 'deny'].find(x => act && x.startsWith(act)); if (!A) return null; let i = 1;
  const addr = () => {
    const w = (t[i] || '').toLowerCase(); if (w === 'any') { i++; return { ip: 0, wc: 0xFFFFFFFF }; }
    if (w === 'host') { const ip = ip2n(t[i + 1] || ''); if (ip == null) return null; i += 2; return { ip, wc: 0 }; }
    const ip = ip2n(t[i] || ''); if (ip == null) return null; const wc = ip2n(t[i + 1] || ''); if (wc == null) { if (!std) return null; i++; return { ip, wc: 0 }; } i += 2; return { ip: (ip & ~wc) >>> 0, wc };
  };
  const num = v => /^\d+$/.test(v || '') && +v <= 65535 ? +v : PORTS[(v || '').toLowerCase()] ?? null;
  const port = () => { const op = (t[i] || '').toLowerCase(); if (!/^(eq|neq|gt|lt|range)$/.test(op)) return undefined; const v = num(t[i + 1]); if (v == null) return null; i += 2; if (op !== 'range') return { op, v }; const w = num(t[i]); if (w == null || w < v) return null; i++; return { op, v, w }; };
  if (std) { const s = addr(); return !s || t[i] ? null : { act: A, proto: 'ip', s, d: { ip: 0, wc: 0xFFFFFFFF } }; }
  const proto = ['ip', 'tcp', 'udp', 'icmp'].find(p => p === (t[i] || '').toLowerCase()); if (!proto) return null; i++;
  const pt = proto === 'tcp' || proto === 'udp', s = addr(); if (!s) return null; const sp = pt ? port() : undefined; if (sp === null) return null;
  const d = addr(); if (!d) return null; const dp = pt ? port() : undefined; if (dp === null) return null;
  let est = false; if (proto === 'tcp' && /^est/i.test(t[i] || '')) { est = true; i++; } if (/^log$/i.test(t[i] || '')) i++; if (t[i]) return null;
  return { act: A, proto, s, d, ...(sp ? { sp } : {}), ...(dp ? { dp } : {}), ...(est ? { est } : {}) };
}
function aceCmd(S, name, std, t, n, seq) {
  const r = R_(S), acl = r.acl[name] ||= { std, e: [] };
  if (n && seq != null && !t.length) { const k = acl.e.findIndex(x => x.seq === seq); if (k < 0) return '%Attempted to delete a non-existent entry'; acl.e.splice(k, 1); return ''; }
  if (t[0] && 'remark'.startsWith(t[0].toLowerCase()) && t[0].length > 2) return '';
  const x = parseAce(t, std); if (!x) return t.length > 1 ? INV : '% Incomplete command.';
  const tx = NS.aclText(x, std), k = acl.e.findIndex(y => NS.aclText(y, std) === tx);
  if (n) { if (k >= 0) acl.e.splice(k, 1); return ''; }
  if (k >= 0) return ''; // doublon : ignoré par IOS
  if (seq != null && acl.e.some(y => y.seq === seq)) return '% Duplicate sequence number';
  acl.e.push({ seq: seq ?? (acl.e.length ? Math.floor(Math.max(...acl.e.map(y => y.seq)) / 10) * 10 + 10 : 10), ...x }); acl.e.sort((a, b) => a.seq - b.seq); return '';
}
function numAcl(S, a, n) { // access-list <1-99|100-199> permit|deny …
  const v = +a[0]; if (!(v >= 1 && v <= 199)) return a[0] ? INV : '% Incomplete command.';
  if (n) { delete R_(S).acl[a[0]]; return ''; } return aceCmd(S, a[0], v < 100, a.slice(1), false, null);
}
function namedAcl(S, a, n) {
  const k = (a[0] || '').toLowerCase(), ty = k && 'extended'.startsWith(k) ? 'x' : k && 'standard'.startsWith(k) ? 's' : null; if (!ty) return a[0] ? INV : '% Incomplete command.'; if (!a[1]) return '% Incomplete command.';
  const r = R_(S), std = ty === 's'; if (n) { delete r.acl[a[1]]; return ''; }
  if (r.acl[a[1]] && !!r.acl[a[1]].std !== std) return '% A named ' + (std ? 'extended' : 'standard') + ' IP access list with this name already exists';
  r.acl[a[1]] ||= { std, e: [] }; S.mode = std ? 'ns' : 'nx'; S.ctx.acl = a[1]; return '';
}
const ips = a => { const v = a.map(ip2n); return v.length && !v.some(x => x == null) ? v : null; };
const setIps = k => (S, a, n) => { const s = rmE(S).set; if (n) { delete s[k]; return ''; } const v = ips(a); if (!v) return a.length ? INV : '% Incomplete command.'; s[k] = v; return ''; };
const setIfs = k => (S, a, n) => { const s = rmE(S).set; if (n) { delete s[k]; return ''; } const o = []; let i = 0; while (i < a.length) { const p = pIf(a.slice(i)); if (!p || (p.ifn !== 'Nu0' && !R_(S).ifs[p.ifn])) return INV; o.push(p.ifn); i += p.used; } if (!o.length) return '% Incomplete command.'; s[k] = o; return (k === 'oif' && o[0].startsWith('Gi')) ? '%Warning:Use P2P interface for routemap set interface clause' : ''; };
function setVerify(S, a, n) { // set ip next-hop verify-availability A.B.C.D <seq> track <objet>
  const s = rmE(S).set; if (!a.length) { if (n) delete s.va; return n ? '' : '% Incomplete command.'; }
  const ip = ip2n(a[0]), q = +a[1], tk = +a[3]; if (ip == null) return INV; if (n) { s.va = (s.va || []).filter(v => v.ip !== ip); if (!s.va.length) delete s.va; return ''; }
  if (a.length < 4) return '% Incomplete command.'; if (!(q >= 1 && q <= 65535) || !/^tr/i.test(a[2]) || !(tk >= 1 && tk <= 1000)) return INV;
  s.va = (s.va || []).filter(v => v.seq !== q); s.va.push({ ip, seq: q, trk: tk }); s.va.sort((x, y) => x.seq - y.seq); return '';
}
const DSCP = ['default', 'ef', 'af11', 'af12', 'af13', 'af21', 'af22', 'af23', 'af31', 'af32', 'af33', 'af41', 'af42', 'af43', 'cs1', 'cs2', 'cs3', 'cs4', 'cs5', 'cs6', 'cs7'];
const rmE = S => R_(S).rm[S.ctx.rm[0]][S.ctx.rm[1]];
function setComm(S, a, n) {
  const e = rmE(S); if (n) { delete e.set.cm; return ''; }
  if (!a.length) return '% Incomplete command.';
  if (/^none$/i.test(a[0])) { e.set.cm = { none: true, vals: [], add: false }; return ''; }
  const add = /^additive$/i.test(a[a.length - 1]); const vs = (add ? a.slice(0, -1) : a).map(parseComm);
  if (!vs.length || vs.some(v => v == null)) return INV;
  e.set.cm = { vals: vs, add, none: false }; return '';
}

// ---------------------------------------------------------------- tables de commandes par mode
const CMD = {};
const SHOWBGP = pre => [
  C_(pre, (S, a) => showBgp(S, a), { rest: 1, ph: 'A.B.C.D [A.B.C.D|/nn] [best-path-reason|bestpath|longer-prefixes]', cr: 1 }),
  C_(pre + ' summary', S => showSum(S)),
  C_(pre + ' neighbors', (S, a) => showNbr(S, a), { rest: 1, ph: 'A.B.C.D [advertised-routes|received-routes|routes]', cr: 1 }),
  C_(pre + ' regexp', (S, a) => showFiltered(S, p => NS.asplMatch([{ act: 'permit', re: a.join(' ') }], p.as)), { rest: 1, ph: 'LINE' }),
  C_(pre + ' community', (S, a) => { const v = a.map(parseComm); if (v.some(x => x == null)) return INV; return showFiltered(S, p => v.length ? v.every(x => (p.cm || []).includes(x)) : (p.cm || []).length > 0); }, { rest: 1, ph: 'AA:NN|no-export|no-advertise', cr: 1 }),
  C_(pre + ' filter-list', (S, a) => { const l = R_(S).aspl[a[0]]; if (!a[0]) return '% Incomplete command.'; return showFiltered(S, p => NS.asplMatch(l, p.as)); }, { rest: 1, ph: '<1-500>' }),
  C_(pre + ' prefix-list', (S, a) => { const l = R_(S).pl[a[0]]; if (!a[0]) return '% Incomplete command.'; if (!l) return `% ${a[0]} does not exist`; return showFiltered(S, p => NS.plMatch(l, p.p, p.m)); }, { rest: 1, ph: 'WORD' }),
  C_(pre + ' peer-group', (S, a) => showPg(S, a[0]), { rest: 1, cr: 1, ph: 'WORD' }),
  C_(pre + ' paths', (S, a) => showPaths(S, a.join(' ')), { rest: 1, cr: 1, ph: 'LINE' }),
  C_(pre + ' quote-regexp', (S, a) => showFiltered(S, p => NS.asplMatch([{ act: 'permit', re: a.join(' ').replace(/^"|"$/g, '') }], p.as)), { rest: 1, ph: '"LINE"' }),
  C_(pre + ' cidr-only', S => showFiltered(S, p => { const f = p.p >>> 24, cm = f < 128 ? 8 : f < 192 ? 16 : 24; return bits(p.m) !== cm; })),
];
const SHOW = [
  C_('show running-config', (S, a) => showRun(S, a), { rest: 1, cr: 1, sub: [['interface', 'Show interface configuration']] }),
  C_('show startup-config', S => R_(S).startup ? `Using ${R_(S).startup.length} out of 33554432 bytes\n${R_(S).startup}` : 'startup-config is not present'),
  C_('show ip interface brief', S => ['Interface              IP-Address      OK? Method Status                Protocol', ...Object.values(R_(S).ifs).map(i => pad(longIf(i.name), 23) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + 'YES ' + pad(i.ip != null ? 'manual' : 'unset', 7) + pad(i.shut ? 'administratively down' : i.pd ? 'down' : 'up', 22) + (i.shut || i.pd ? 'down' : 'up'))].join('\n')),
  C_('show ip route', (S, a) => showRoute(S, a), { rest: 1, cr: 1, ph: 'A.B.C.D', sub: [['bgp', 'Border Gateway Protocol (BGP)'], ['connected', 'Connected'], ['static', 'Static routes'], ['summary', 'Summary of all routes']] }),
  ...SHOWBGP('show ip bgp'), ...SHOWBGP('show bgp ipv4 unicast'),
  C_('show ip prefix-list detail', (S, a) => plDetail(S, a[0]), { rest: 1, cr: 1, ph: 'WORD' }),
  C_('show ip bgp update-group', S => showUpg(S), { rest: 1, cr: 1 }),
  C_('show ip access-lists', (S, a) => showAcl(S, a[0]), { rest: 1, cr: 1, ph: 'WORD' }), C_('show access-lists', (S, a) => showAcl(S, a[0]), { rest: 1, cr: 1, ph: 'WORD' }),
  C_('show ip policy', S => ['Interface      Route map', ...(R_(S).lpol ? [pad('local', 15) + R_(S).lpol] : []), ...Object.values(R_(S).ifs).filter(i => i.pol).map(i => pad(i.name, 15) + i.pol)].join('\n')),
  C_('show ip sla statistics', (S, a) => showSla(S, a[0]), { rest: 1, cr: 1, ph: '<1-2147483647>' }), C_('show ip sla configuration', (S, a) => showSlaCfg(S, a[0]), { rest: 1, cr: 1, ph: '<1-2147483647>' }), C_('show ip sla summary', S => showSlaSum(S)),
  C_('show track', (S, a) => showTrk(S, a[0]), { rest: 1, cr: 1, ph: '<1-1000>' }), C_('show ip interface', (S, a) => showIpIf(S, a), { rest: 1, cr: 1, ph: '<interface>' }),
  C_('show ip prefix-list', (S, a) => Object.entries(R_(S).pl).filter(([n]) => !a[0] || n === a[0]).map(([n, l]) => `ip prefix-list ${n}: ${l.length} entries\n` + l.slice().sort((x, y) => x.seq - y.seq).map(e => `   seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`).join('\n')).join('\n'), { rest: 1, cr: 1 }),
  C_('show route-map', (S, a) => showRm(S, a[0]), { rest: 1, cr: 1 }),
  C_('show ip as-path-access-list', S => Object.entries(R_(S).aspl).map(([n, l]) => `AS path access list ${n}\n` + l.map(e => `    ${e.act} ${e.re}`).join('\n')).join('\n'), { rest: 1, cr: 1 }),
  C_('show ip community-list', S => Object.entries(R_(S).cl || {}).map(([n, l]) => `${/^\d+$/.test(n) ? 'Community standard list ' + n : 'Named Community standard list ' + n}\n` + l.map(e => `    ${e.act} ${e.vals.map(v => commStr(v, R_(S).cnf.newfmt)).join(' ')}`).join('\n')).join('\n'), { rest: 1, cr: 1 }),
  C_('show ip protocols', S => showProto(S), { rest: 1, cr: 1 }),
  C_('show tcp brief', S => showTcp(S), { rest: 1, cr: 1 }),
  C_('show logging', S => ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'Log Buffer (8192 bytes):', ...R_(S).log].join('\n')),
  C_('show interfaces', (S, a) => showIf(S, a), { rest: 1, cr: 1, ph: '<interface>' }),
  C_('show version', S => showVer(S)),
  C_('show debugging', S => { const r = R_(S), o = []; if (r.dbgP) o.push('  Policy routing debugging is on'); if (r.dbgF) o.push('  BGP debugging is on for address family: IPv4 Unicast'); if (r.dbg) o.push('  BGP updates debugging is on for address family: IPv4 Unicast'); return o.length ? 'IP routing:\n' + o.join('\n') : ''; }),
  C_('show archive config differences', (S, a) => archDiff(S, a), { rest: 1, cr: 1, ph: '[nvram:startup-config system:running-config]' }),
  C_('show clock', () => { const d = new Date(); return `*${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')} CET ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${d.getDate()} ${d.getFullYear()}`; }),
];
const EXECC = [...SHOW, C_('ping', (S, a) => (S.mode === 'exec' && !a.length) ? '% Incomplete command.' : doPing(S, a), { rest: 1, cr: 1, ph: 'A.B.C.D [source <interface>|A.B.C.D] [repeat N] [size N]' }), C_('traceroute', (S, a) => doTrace(S, a), { rest: 1, ph: 'A.B.C.D' }), C_('terminal length', () => '', { rest: 1 }), C_('exit', S => { S.mode = 'exec'; return ''; })];
CMD.exec = [...EXECC, C_('enable', S => { S.mode = 'priv'; return ''; })];
const saveCfg = S => { const r = R_(S); r.startup = runText(r); return 'Building configuration...\n[OK]'; };
CMD.priv = [...EXECC, C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
  C_('clear ip bgp', (S, a) => { if (!a[0]) return '% Incomplete command.'; if (a[0] !== '*' && ip2n(a[0]) == null) return INV; const soft = a.slice(1).some(x => /^soft/i.test(x)) || a.slice(1).some(x => /^(in|out)$/i.test(x)); return NS.clearBgp(S.L, S.rn, a[0], soft); }, { rest: 1, ph: '*|A.B.C.D [soft [in|out]]' }),
  C_('write memory', saveCfg),
  C_('debug ip bgp updates', S => debugCmd(S, true), { rest: 1 }),
  C_('debug ip bgp', S => { const r = R_(S); if (!r.bgp) return '% BGP not active'; r.dbgF = true; NS.debugFsm(S.L, S.rn); return 'BGP debugging is on for address family: IPv4 Unicast'; }, { cr: 1 }),
  C_('debug ip policy', S => { R_(S).dbgP = true; return 'Policy routing debugging is on'; }, { rest: 1, cr: 1 }),
  C_('clear route-map counters', (S, a) => { const r = R_(S); for (const k of Object.keys(r.hits)) if (!a[0] || k.split('|')[0] === a[0]) delete r.hits[k]; return ''; }, { rest: 1, cr: 1, ph: 'WORD' }),
  C_('clear access-list counters', (S, a) => { for (const [n, l] of Object.entries(R_(S).acl)) if (!a[0] || n === a[0]) l.e.forEach(x => { x.hits = 0; }); return ''; }, { rest: 1, cr: 1, ph: 'WORD' }),
  C_('undebug all', S => { const r = R_(S); r.dbg = r.dbgF = r.dbgP = false; return 'All possible debugging has been turned off'; }),
  C_('configure replace', (S, a) => { if (!/^nvram:startup-config$/i.test(a[0] || '')) return a[0] ? '%Error opening ' + a[0] + ' (No such file or directory)' : '% Incomplete command.'; if (!R_(S).startup) return '%Error opening nvram:startup-config (No such file or directory)'; S.pending = 'replace'; return { out: 'This will apply all necessary additions and deletions\nto replace the current running configuration with the\ncontents of the specified configuration file, which is\nassumed to be a complete configuration, not a partial\nconfiguration.', ask: 'Enter Y if you are sure you want to proceed. ? [no]: ' }; }, { rest: 1, ph: 'nvram:startup-config' }),
  C_('copy running-config startup-config', S => { S.pending = 'copy'; return { ask: 'Destination filename [startup-config]? ' }; })];
const ENDC = [C_('end', S => { S.mode = 'priv'; return ''; })];
const toConf = S => { S.mode = 'conf'; return ''; };
CMD.conf = [
  C_('hostname', (S, a, n) => { R_(S).host = n ? R_(S).name : a[0] || R_(S).host; return ''; }, { rest: 1 }),
  C_('interface', (S, a) => { const p = pIf(a); if (!p) return INV; const r = R_(S); if (!r.ifs[p.ifn]) { if (!p.ifn.startsWith('Lo')) return INV; r.ifs[p.ifn] = mkIf(p.ifn); } S.mode = 'if'; S.ctx.ifn = p.ifn; return ''; }, { rest: 1, ph: '<interface>' }),
  C_('ip route', (S, a, n) => { const p = ip2n(a[0]), m = ip2n(a[1]); if (p == null || m == null || !validMask(m)) return INV; const r = R_(S), pp = netOf(p, m); if (p !== pp) return '%Inconsistent address and mask'; if (n && a.length === 2) { r.routes = r.routes.filter(s => !(s.p === pp && s.m === m)); return ''; } let nh = null, ifn = null; const q = pIf(a.slice(2)); if (q) ifn = q.ifn; else { nh = ip2n(a[2]); if (nh == null) return a[2] ? INV : '% Incomplete command.'; } r.routes = r.routes.filter(s => !(s.p === pp && s.m === m && s.nh === nh && s.ifn === ifn)); if (!n) r.routes.push({ p: pp, m, nh, ifn }); return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D <next-hop|Null0>' }),
  C_('access-list', numAcl, { rest: 1, ph: '<1-99>|<100-199> permit|deny …' }), C_('ip access-list', namedAcl, { rest: 1, sub: [['extended', 'Extended Access List'], ['standard', 'Standard Access List']] }),
  C_('ip local policy route-map', (S, a, n) => { if (!n && !a[0]) return '% Incomplete command.'; R_(S).lpol = n ? null : a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
  C_('ip sla schedule', (S, a, n) => { const s = R_(S).sla[a[0]]; if (!a[0]) return '% Incomplete command.'; if (!s) return '%Entry not configured'; if (n) { s.sched = false; return ''; } if (!a.some(x => /^start/i.test(x))) return '% Incomplete command.'; if (s.dst == null) return '%Entry not configured'; s.sched = true; s.t = Date.now(); return ''; }, { rest: 1, ph: '<1-2147483647> life forever start-time now' }),
  C_('ip sla', (S, a, n) => { if (!(+a[0] >= 1 && +a[0] <= 2147483647) || a[1]) return a[0] ? INV : '% Incomplete command.'; const r = R_(S); if (n) { delete r.sla[a[0]]; return ''; } if (r.sla[a[0]] && r.sla[a[0]].sched) return 'Entry already running and cannot be modified\n        (only can delete (no) and start over)\n        (check to see if the probe has finished exiting)'; r.sla[a[0]] ||= { dst: null, srcIf: null, srcIp: null, freq: 60, sched: false }; S.ctx.sla = a[0]; S.mode = r.sla[a[0]].dst != null ? 'slae' : 'sla'; return ''; }, { rest: 1, ph: '<1-2147483647>' }),
  C_('track', trackCmd, { rest: 1, ph: '<1-1000> ip sla <n> [reachability|state] | interface <if> line-protocol' }),
  C_('ip prefix-list', plCmd, { rest: 1, ph: 'NOM [seq N] permit|deny A.B.C.D/LEN [ge N] [le N]' }),
  C_('ip as-path access-list', (S, a, n) => { const r = R_(S), num = a[0], act = (a[1] || '').toLowerCase(); if (!num || !(+num >= 1 && +num <= 500)) return INV; if (!/^(permit|deny)$/.test(act) || !a[2]) { if (n && num && a.length === 1) { delete r.aspl[num]; return ''; } return a[1] ? INV : '% Incomplete command.'; } const re = a.slice(2).join(' '); try { NS.asplMatch([{ act, re }], []); new RegExp(re.replace(/_/g, '')); } catch (e) { return '% Invalid regular expression'; } const l = r.aspl[num] ||= []; const k = l.findIndex(e => e.re === re); if (k >= 0) l.splice(k, 1); if (!n) l.push({ act, re }); if (!l.length) delete r.aspl[num]; return ''; }, { rest: 1, ph: '<1-500> permit|deny REGEX' }),
  C_('ip community-list', clCmd, { rest: 1, ph: '<1-99>|standard NOM permit|deny AA:NN…' }),
  C_('ip bgp-community new-format', (S, a, n) => { R_(S).cnf.newfmt = !n; return ''; }),
  C_('route-map', (S, a, n) => { const r = R_(S), name = a[0]; if (!name) return '% Incomplete command.'; const act = (a[1] || 'permit').toLowerCase(); const seq = +(a[2] || 10); if (!/^(permit|deny)$/.test(act) || !(seq >= 0 && seq <= 65535)) return INV; if (n) { if (a.length === 1) delete r.rm[name]; else if (r.rm[name]) { delete r.rm[name][seq]; if (!Object.keys(r.rm[name]).length) delete r.rm[name]; } return ''; } const m = r.rm[name] ||= {}; m[seq] ||= { act, macl: null, mlen: null, mpl: null, mas: null, mcl: null, set: {} }; m[seq].act = act; S.mode = 'rm'; S.ctx.rm = [name, seq]; return ''; }, { rest: 1, ph: 'NOM permit|deny <seq>' }),
  C_('router bgp', (S, a, n) => { const as = +a[0]; if (!(as >= 1 && as <= 4294967295)) return a[0] ? INV : '% Incomplete command.'; const r = R_(S); if (n) { if (r.bgp && r.bgp.asn === as) r.bgp = null; return ''; } if (r.bgp && r.bgp.asn !== as) return `% BGP is already running; AS is ${r.bgp.asn}`; r.bgp ||= mkBgp(as); S.mode = 'rtr'; return ''; }, { rest: 1, ph: '<1-4294967295>' }),
  ...ENDC, C_('exit', S => { S.mode = 'priv'; return ''; }),
];
CMD.if = [
  C_('ip address', (S, a, n) => { const i = R_(S).ifs[S.ctx.ifn]; if (n) { i.ip = i.mask = null; return ''; } const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null || m == null || !validMask(m)) return INV; i.ip = ip; i.mask = m; return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
  C_('ip access-group', (S, a, n) => { if (!a[0]) return '% Incomplete command.'; if (!/^in$/i.test(a[1] || '')) return a[1] ? (/^out$/i.test(a[1]) ? '% (simulateur) seul le sens « in » est simulé' : INV) : '% Incomplete command.'; R_(S).ifs[S.ctx.ifn].acg = n ? null : a[0]; return ''; }, { rest: 1, ph: '<1-199>|WORD in' }),
  C_('ip policy route-map', (S, a, n) => { if (!n && !a[0]) return '% Incomplete command.'; R_(S).ifs[S.ctx.ifn].pol = n ? null : a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
  C_('shutdown', (S, a, n) => { R_(S).ifs[S.ctx.ifn].shut = !n; return ''; }), C_('description', (S, a, n) => { R_(S).ifs[S.ctx.ifn].desc = n ? '' : a.join(' '); return ''; }, { rest: 1 }),
  C_('exit', toConf), ...ENDC];
const netCmd = (S, a, n) => { const p = ip2n(a[0]); if (p == null) return INV; let m; if (/^mask$/i.test(a[1] || '')) { m = ip2n(a[2]); if (m == null || !validMask(m)) return INV; } else { const f = p >>> 24; m = f < 128 ? 0xFF000000 : f < 192 ? 0xFFFF0000 : 0xFFFFFF00; } const b = bgp(S), pp = netOf(p, m); b.nets = b.nets.filter(x => !(x.p === pp && x.m === m)); if (!n) b.nets.push({ p: pp, m }); return ''; };
const aggCmd = (S, a, n) => { const p = ip2n(a[0]), m = ip2n(a[1]); if (p == null || m == null || !validMask(m)) return INV; const b = bgp(S), pp = netOf(p, m); b.aggs = b.aggs.filter(x => !(x.p === pp && x.m === m)); if (!n) b.aggs.push({ p: pp, m, so: a.some(x => /^summ/i.test(x)) }); return ''; };
CMD.rtr = [
  C_('bgp router-id', (S, a, n) => { if (n) { bgp(S).rid = null; return ''; } const ip = ip2n(a[0]); if (ip == null) return INV; bgp(S).rid = ip; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('bgp default local-preference', (S, a, n) => { bgp(S).deflp = n ? 100 : (+a[0] || 100); return ''; }, { rest: 1, ph: '<0-4294967295>' }),
  C_('bgp log-neighbor-changes', () => ''),
  C_('bgp always-compare-med', (S, a, n) => { bgp(S).acm = !n; return ''; }),
  C_('bgp deterministic-med', (S, a, n) => { bgp(S).det = !n; return ''; }),
  C_('bgp default ipv4-unicast', (S, a, n) => { const b = bgp(S); if (n && !b.noV4) for (const x of Object.values(b.nb)) if (x.act == null) x.act = true; b.noV4 = !!n; return ''; }),
  C_('bgp bestpath med missing-as-worst', (S, a, n) => { bgp(S).maw = !n; return ''; }),
  C_('bgp bestpath compare-routerid', (S, a, n) => { bgp(S).crid = !n; return ''; }),
  C_('bgp bestpath as-path multipath-relax', (S, a, n) => { bgp(S).relax = !n; return ''; }),
  C_('bgp bestpath as-path ignore', (S, a, n) => { bgp(S).asIgn = !n; return ''; }),
  C_('timers bgp', (S, a, n) => { const b = bgp(S); if (n) { b.ka = 60; b.hold = 180; return ''; } const ka = +a[0], hold = +a[1]; if (!(ka >= 0 && ka <= 65535) || !(hold >= 0 && hold <= 65535) || a[1] == null) return a[0] ? INV : '% Incomplete command.'; if (hold && hold < 3) return '% Hold time must be zero or at least 3 seconds'; b.ka = ka; b.hold = hold; return ''; }, { rest: 1, ph: '<0-65535> <0-65535>' }),
  C_('neighbor', nbCmd, { rest: 1, ph: 'A.B.C.D' }),
  C_('network', netCmd, { rest: 1, ph: 'A.B.C.D mask A.B.C.D' }),
  C_('aggregate-address', aggCmd, { rest: 1, ph: 'A.B.C.D A.B.C.D [summary-only]' }),
  C_('maximum-paths', (S, a, n) => { const v = +a[0]; if (n) { bgp(S).mpaths = 1; return ''; } if (!(v >= 1 && v <= 32)) return INV; bgp(S).mpaths = v; return ''; }, { rest: 1, ph: '<1-32>' }),
  C_('redistribute', (S, a, n) => { const k = (a[0] || '').toLowerCase(); const src = k && 'connected'.startsWith(k) ? 'connected' : k && 'static'.startsWith(k) ? 'static' : null; if (!src) return '% Ce simulateur gère : redistribute connected|static'; if (n) delete bgp(S).redist[src]; else bgp(S).redist[src] = {}; return ''; }, { rest: 1, sub: [['connected', 'Connected'], ['static', 'Static routes']] }),
  C_('address-family ipv4', (S, a, n) => { if (n) { bgp(S).af = false; return ''; } S.mode = 'af'; bgp(S).af = true; return ''; }, { rest: 1, sub: [['unicast', 'Address Family modifier']], cr: 1 }),
  C_('exit', toConf), ...ENDC];
CMD.af = [C_('neighbor', nbCmd, { rest: 1, ph: 'A.B.C.D' }), C_('network', netCmd, { rest: 1 }), C_('aggregate-address', aggCmd, { rest: 1 }), C_('maximum-paths', (S, a, n) => CMD.rtr.find(c => c.w[0] === 'maximum-paths').f(S, a, n), { rest: 1 }), C_('exit-address-family', S => { S.mode = 'rtr'; return ''; }), C_('exit', S => { S.mode = 'rtr'; return ''; }), ...ENDC];
CMD.rm = [
  C_('match ip address prefix-list', (S, a, n) => { rmE(S).mpl = n ? null : a[0] || null; return a[0] || n ? '' : '% Incomplete command.'; }, { rest: 1, ph: 'NOM' }),
  C_('match as-path', (S, a, n) => { if (!n && !(+a[0] >= 1 && +a[0] <= 500)) return a[0] ? INV : '% Incomplete command.'; rmE(S).mas = n ? null : a[0]; return ''; }, { rest: 1, ph: '<1-500>' }),
  C_('match community', (S, a, n) => { rmE(S).mcl = n ? null : a[0] || null; return a[0] || n ? '' : '% Incomplete command.'; }, { rest: 1, ph: '<1-99>|NOM' }),
  C_('match ip address', (S, a, n) => { if (!a[0] && !n) return '% Incomplete command.'; rmE(S).macl = n ? null : a[0]; return ''; }, { rest: 1, ph: '<1-199>|WORD' }),
  C_('match length', (S, a, n) => { if (n) { rmE(S).mlen = null; return ''; } const x = +a[0], y = +a[1]; if (a[1] == null) return a[0] ? '% Incomplete command.' : '% Incomplete command.'; if (!(x >= 0 && y >= x)) return INV; rmE(S).mlen = [x, y]; return ''; }, { rest: 1, ph: '<0-2147483647> <0-2147483647>' }),
  C_('description', (S, a, n) => { rmE(S).desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }),
  C_('set ip next-hop', setIps('nh'), { rest: 1, ph: 'A.B.C.D [A.B.C.D…]' }), C_('set ip next-hop verify-availability', setVerify, { rest: 1, ph: 'A.B.C.D <1-65535> track <1-1000>' }),
  C_('set ip next-hop recursive', (S, a, n) => { const s = rmE(S).set; if (n) { delete s.rec; return ''; } const v = ips(a.slice(0, 1)); if (!v) return a.length ? INV : '% Incomplete command.'; s.rec = v[0]; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('set ip default next-hop', setIps('dnh'), { rest: 1, ph: 'A.B.C.D [A.B.C.D…]' }), C_('set interface', setIfs('oif'), { rest: 1, ph: '<interface>' }), C_('set default interface', setIfs('doif'), { rest: 1, ph: '<interface>' }),
  C_('set ip precedence', (S, a, n) => { if (n) { delete rmE(S).set.prec; return ''; } if (!/^[0-7]$/.test(a[0] || '')) return a[0] ? INV : '% Incomplete command.'; rmE(S).set.prec = +a[0]; return ''; }, { rest: 1, ph: '<0-7>' }),
  C_('set ip dscp', (S, a, n) => { if (n) { delete rmE(S).set.dscp; return ''; } const v = (a[0] || '').toLowerCase(); if (!(DSCP.includes(v) || (/^\d+$/.test(v) && +v < 64))) return a[0] ? INV : '% Incomplete command.'; rmE(S).set.dscp = v; return ''; }, { rest: 1, ph: '<0-63>|ef|af31…' }),
  C_('set origin', (S, a, n) => { if (n) { delete rmE(S).set.ori; return ''; } const k = (a[0] || '').toLowerCase(); const v = k && 'igp'.startsWith(k) ? 'i' : k && 'incomplete'.startsWith(k) && k.length > 1 ? '?' : null; if (!v) return a[0] ? INV : '% Incomplete command.'; rmE(S).set.ori = v; return ''; }, { rest: 1, sub: [['igp', 'local IGP'], ['incomplete', 'unknown heritage']] }),
  C_('set local-preference', (S, a, n) => { if (!n && !(+a[0] >= 0)) return a[0] ? INV : '% Incomplete command.'; rmE(S).set.lp = n ? null : +a[0]; return ''; }, { rest: 1, ph: '<0-4294967295>' }),
  C_('set metric', (S, a, n) => { if (!n && !(+a[0] >= 0)) return a[0] ? INV : '% Incomplete command.'; rmE(S).set.med = n ? null : +a[0]; return ''; }, { rest: 1, ph: '<0-4294967295>' }),
  C_('set weight', (S, a, n) => { if (!n && !(+a[0] >= 0 && +a[0] <= 65535)) return a[0] ? INV : '% Incomplete command.'; rmE(S).set.weight = n ? null : +a[0]; return ''; }, { rest: 1, ph: '<0-65535>' }),
  C_('set as-path prepend', (S, a, n) => { if (n) { delete rmE(S).set.prep; return ''; } const v = a.map(Number); if (!v.length || v.some(x => !(x >= 1 && x <= 4294967295))) return a.length ? INV : '% Incomplete command.'; rmE(S).set.prep = v; return ''; }, { rest: 1, ph: '<ASN> [<ASN>…]' }),
  C_('set community', setComm, { rest: 1, ph: 'AA:NN [AA:NN…] [additive] | no-export | no-advertise | none' }),
  C_('exit', toConf), ...ENDC];

CMD.nx = CMD.ns = [C_('permit', () => INV, { rest: 1, ph: 'ip|tcp|udp|icmp …' }), C_('deny', () => INV, { rest: 1, ph: 'ip|tcp|udp|icmp …' }), C_('remark', () => '', { rest: 1, ph: 'LINE' }), C_('exit', toConf), ...ENDC];
const slaE = S => R_(S).sla[S.ctx.sla];
CMD.sla = [C_('icmp-echo', (S, a) => { const ip = ip2n(a[0] || ''); if (ip == null) return a[0] ? INV : '% Incomplete command.'; let srcIf = null, srcIp = null; if (/^source-int/i.test(a[1] || '')) { const p = pIf(a.slice(2)); if (!p || !R_(S).ifs[p.ifn]) return INV; srcIf = p.ifn; } else if (/^source-ip/i.test(a[1] || '')) { srcIp = ip2n(a[2] || ''); if (srcIp == null) return INV; } else if (a[1]) return INV; Object.assign(slaE(S), { dst: ip, srcIf, srcIp }); S.mode = 'slae'; return ''; }, { rest: 1, ph: 'A.B.C.D [source-interface <interface>|source-ip A.B.C.D]' }), C_('exit', toConf), ...ENDC];
CMD.slae = [C_('frequency', (S, a, n) => { const v = n ? 60 : +a[0]; if (!(v >= 1 && v <= 604800)) return a[0] ? INV : '% Incomplete command.'; slaE(S).freq = v; return ''; }, { rest: 1, ph: '<1-604800>' }), C_('timeout', () => '', { rest: 1, ph: '<0-604800000>' }), C_('threshold', () => '', { rest: 1, ph: '<0-60000>' }), C_('exit', toConf), ...ENDC];
CMD.trk = [C_('delay', () => '', { rest: 1, ph: 'down <1-180> up <1-180>' }), C_('exit', toConf), ...ENDC];
function trackCmd(S, a, n) {
  const r = R_(S), id = +a[0]; if (!(id >= 1 && id <= 1000)) return a[0] ? INV : '% Incomplete command.'; if (n) { delete r.trk[id]; return ''; }
  if (a.length === 1) { if (!r.trk[id]) return '% Incomplete command.'; S.mode = 'trk'; return ''; }
  if (/^ip$/i.test(a[1]) && /^sla$/i.test(a[2] || '')) { if (!(+a[3] >= 1)) return a[3] ? INV : '% Incomplete command.'; const w = (a[4] || 'state').toLowerCase(), k = ['reachability', 'state'].find(x => x.startsWith(w)); if (!k) return INV; r.trk[id] = { k: 'sla', n: +a[3], w: k }; S.mode = 'trk'; return ''; }
  if (/^int/i.test(a[1])) { const p = pIf(a.slice(2)); if (!p || !r.ifs[p.ifn]) return INV; const w = a.slice(2 + p.used).join(' ').toLowerCase(); if (!w) return '% Incomplete command.'; const k = 'line-protocol'.startsWith(w) ? 'line-protocol' : w === 'ip routing' ? 'ip routing' : null; if (!k) return INV; r.trk[id] = { k: 'if', ifn: p.ifn, w: k }; S.mode = 'trk'; return ''; }
  return INV;
}

const HELP = { 'show ip policy': 'Policy routing', 'access-list': 'Add an access list entry', 'access-lists': 'List access lists', 'show ip access-lists': 'List IP access lists', 'ip access-list': 'Named access-list', 'ip local': 'Specify local options', 'ip policy': 'Enable policy routing', 'if ip policy': 'Enable policy routing', 'debug ip policy': 'Policy routing', sla: 'IP Service Level Agreement', schedule: 'IP SLAs Entry Scheduling', track: 'Object tracking configuration commands', 'show track': 'Tracking information', statistics: 'IP SLAs Statistics', permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', 'next-hop': 'Next hop address', 'verify-availability': 'Verify if nexthop is reachable', recursive: 'Recursive next-hop', 'set default': 'Set default information', 'set ip default': 'Set default information', 'set interface': 'Output interface', length: 'Packet length', precedence: 'Set precedence field', dscp: 'Set IP DSCP (DiffServ CodePoint)', origin: 'BGP origin code', 'deterministic-med': 'Pick the best-MED path among paths advertised from the neighboring AS', 'missing-as-worst': 'Treat missing MED as the least preferred one', 'compare-routerid': 'Compare router-id for identical EBGP paths', med: 'MED attribute', 'ipv4-unicast': 'Activate ipv4-unicast for a peer by default', counters: 'Clear counters', 'access-group': 'Specify access control for packets', 'icmp-echo': 'ICMP Echo Operation', frequency: 'Frequency of an operation', show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', router: 'Enable a routing process', bgp: 'Border Gateway Protocol (BGP)', neighbor: 'Specify a neighbor router', network: 'Specify a network to announce via BGP', 'route-map': 'Route map tag', 'prefix-list': 'Build a prefix list', 'as-path': 'BGP autonomous system path filter', 'aggregate-address': 'Configure BGP aggregate entries', match: 'Match values from routing table', set: 'Set values in destination routing protocol', summary: 'Summary of BGP neighbor status', neighbors: 'Detailed information on TCP and BGP neighbor connections', 'local-preference': 'BGP local preference path attribute', metric: 'Metric value for destination routing protocol', weight: 'BGP weight for routing table', prepend: 'Prepend to the as-path', route: 'IP routing table', redistribute: 'Redistribute information from another routing protocol', interface: 'Select an interface to configure',
  ip: 'Global IP configuration subcommands', end: 'Exit from configure mode', exit: 'Exit from the EXEC', hostname: 'Set system\'s network name', 'address-family': 'Enter Address Family command mode', no: 'Negate a command or set its defaults', disable: 'Turn off privileged commands', terminal: 'Set terminal line parameters', write: 'Write running configuration to memory, network, or terminal', memory: 'Write to NV memory', copy: 'Copy from one file to another', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', logging: 'Show the contents of logging buffers', 'router-id': 'Override configured router identifier (peers will reset)', 'log-neighbor-changes': 'Log neighbor up/down and reset reason', default: 'Configure BGP defaults', shutdown: 'Shutdown the selected interface', description: 'Interface specific description', 'exit-address-family': 'Exit from Address Family configuration mode',
  detail: 'Detail of prefix lists', 'update-group': 'Display information on update-groups', 'peer-group': 'Display information on peer-groups', paths: 'Path information', 'quote-regexp': 'Display routes matching the AS path "regular expression"', 'cidr-only': 'Display only routes with non-natural netmasks', 'always-compare-med': 'Allow comparing MED from different neighbors', timers: 'Adjust routing timers', policy: 'Display policies configured for the neighbor', debug: 'Debugging functions (see also \'undebug\')', undebug: 'Disable debugging functions (see also \'debug\')', updates: 'BGP updates', all: 'Enable all debugging', archive: 'Archive functions', differences: 'Contextual diff of two configurations', replace: 'Replace the running-config with a new config file', interfaces: 'Interface status and configuration', version: 'System hardware and software status', debugging: 'State of each debugging option', config: 'Archive config functions', regexp: 'Display routes matching the AS path regular expression', community: 'Display routes matching the communities', 'filter-list': 'Display routes conforming to the filter-list', 'community-list': 'Add a community list entry', 'bgp-community': 'format for BGP community', 'new-format': 'select aa:nn format for BGP community', 'maximum-paths': 'Forward packets over multiple paths', bestpath: 'Change the default bestpath selection', protocols: 'IP routing protocol process parameters and statistics', tcp: 'Status of TCP connections', brief: 'Brief display', clock: 'Display the system clock', ipv4: 'Address family', unicast: 'Address Family modifier',
  'show ip': 'IP information', 'show ip interface': 'IP interface status and configuration', 'show ip prefix-list': 'List IP prefix lists', 'show ip as-path-access-list': 'List AS path access lists', 'show ip community-list': 'List community-list', 'show route-map': 'route-map information', 'show bgp': 'BGP information', 'conf ip': 'Global IP configuration subcommands', 'conf route-map': 'Create route-map or enter route-map command mode', 'rtr exit': 'Exit from routing protocol configuration mode', 'if exit': 'Exit from interface configuration mode', 'rm exit': 'Exit from route-map configuration mode', 'rm match': 'Match values from routing table', 'if ip': 'Interface Internet Protocol config commands', 'clear ip': 'IP', 'match ip': 'IP specific information', 'match as-path': 'Match BGP AS path list', 'match community': 'Match BGP community list', 'set as-path': 'Prepend string for a BGP AS-path attribute', 'set community': 'BGP community attribute', 'set metric': 'Metric value for destination routing protocol', 'match ip address': 'Match address of route or match packet', 'ip address': 'Set the IP address of an interface', 'ip route': 'Establish static routes', 'show ip bgp': 'BGP information', 'clear ip bgp': 'Clear BGP connections', 'bgp bestpath': 'Change the default bestpath selection' };

// ---------------------------------------------------------------- analyse de la ligne
function prompt(S) { if (S.pending && S.pending.k === 'ping') return PINGQ[S.pending.i][1]; return S.pending === 'copy' ? 'Destination filename [startup-config]? ' : S.pending === 'replace' ? 'Enter Y if you are sure you want to proceed. ? [no]: ' : R_(S).host + MODES[S.mode]; }
const tok = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); let best = null;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i === c.w.length && (!best || c.w.length > best.w.length)) best = c; }
  if (best) { for (let i = 0; i < best.w.length; i++) { if (best.w[i] === lt[i]) continue; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i])); if (alts.size > 1) return { err: 'amb' }; } if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length }; return { c: best, args: toks.slice(best.w.length) }; }
  let maxI = 0, partial = false; for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) { const i = lt.length - 1; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))).map(c => c.w.slice(0, i + 1).join(' '))); if (alts.size > 1 && ![...alts].some(a => a.split(' ')[i] === lt[i])) return { err: 'amb' }; return { err: 'inc' }; }
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) { const t = tok(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat(prompt(S).length + idx) + '^\n% Invalid input detected at \'^\' marker.'; }
function pipes(text, ps) { let lines = text.split('\n'); for (const p of ps) { const t = tok(p); if (!t.length) continue; const k = t[0].toLowerCase(); let re; try { re = new RegExp(t.slice(1).join(' ')); } catch (e) { re = new RegExp(t.slice(1).join(' ').replace(/[+?^${}()|[\]\\]/g, '\\$&')); } if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l)); else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l)); else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); } else if ('section'.startsWith(k)) { const o = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) o.push(l); } lines = o; } else if ('count'.startsWith(k)) lines = ['Number of lines which match regexp = ' + lines.filter(l => re.test(l)).length]; } return lines.join('\n'); }
function exec(S, line) {
  const L = S.L;
  if (S.pending === 'replace') { S.pending = null; if (!/^y(es)?$/i.test(line.trim())) return { out: '' }; const r = R_(S); NS.cfgReplace(L, S.rn, r.startup); compute(L); return { out: 'Total number of passes: 1\nRollback Done' }; }
  if (S.pending && S.pending.k === 'ping') return extPing(S, line);
  if (S.pending === 'copy') { S.pending = null; const ans = line.trim(); if (ans && !/^startup-config$/i.test(ans)) return { out: '%Error opening ' + ans + ' (Permission denied)' }; return { out: saveCfg(S) }; }
  const cut = line.indexOf('|'), cmd = cut < 0 ? line : line.slice(0, cut), pp = cut < 0 ? [] : [line.slice(cut + 1)]; // un seul filtre ; les « | » suivants appartiennent à l'expression régulière
  let t = tok(cmd); if (!t.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = S.mode, ctx = S.ctx; S.mode = 'priv'; const r = exec(S, t.slice(1).join(' ') + (pp.length ? '|' + pp.join('|') : '')); if (S.mode === 'priv') { S.mode = sv; S.ctx = ctx; } return r; }
  let neg = false;
  if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); if (!t.length) return { out: '% Incomplete command.' }; }
  if (mode === 'nx' || mode === 'ns') { // entrées d'une ACL nommée, avec ou sans numéro de séquence
    let sq = null, u = t; if (/^\d+$/.test(u[0])) { sq = +u[0]; u = u.slice(1); }
    if (sq != null || /^(p(e(r(m(it?)?)?)?)?|deny?|rem(a(rk?)?)?)$/i.test(u[0])) { let o = aceCmd(S, S.ctx.acl, mode === 'ns', u, neg, sq); if (o === INV) o = caret(S, line, tok(line).length - 1); if (!L.quiet) compute(L); return { out: o }; }
  }
  if (mode === 'priv' && /^no$/i.test(t[0]) && /^deb/i.test(t[1] || '')) { const r = R_(S), k = t.slice(2).join(' ').toLowerCase(); if (/^ip pol/.test(k)) { r.dbgP = false; return { out: 'Policy routing debugging is off' }; } if (/^ip bgp upd/.test(k)) { r.dbg = false; return { out: 'BGP updates debugging is off for address family: IPv4 Unicast' }; } if (/^ip bgp/.test(k)) { r.dbgF = false; return { out: 'BGP debugging is off for address family: IPv4 Unicast' }; } r.dbg = r.dbgF = r.dbgP = false; return { out: 'All possible debugging has been turned off' }; }
  if (!isCfg(mode) && /^wr(i(te?)?)?$/i.test(t[0]) && t.length === 1) return { out: mode === 'priv' ? saveCfg(S) : '% Commande du mode privilégié : tape « enable » d\'abord.' };
  let res = resolveCmd(CMD[mode] || [], t);
  if (!res.c && mode !== 'conf' && isCfg(mode)) { const r2 = resolveCmd(CMD.conf, t); if (r2.c && r2.c.w[0] !== 'exit' && r2.c.w[0] !== 'end') { S.mode = 'conf'; res = r2; } }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(CMD.priv, t); if (r3.c) return { out: '% Commande du mode privilégié : tape « enable » d\'abord.' }; }
  if (!res.c) { if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (res.err === 'inc') return { out: '% Incomplete command.' }; return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)) }; }
  if (mode === 'rtr' && !bgp(S)) S.mode = 'conf';
  let o = res.c.f(S, res.args, neg);
  if (o && typeof o === 'object') return o;
  if (o === INV) o = caret(S, (neg ? 'no ' : '') + cmd, t.length - 1 + (neg ? 1 : 0));
  o = o || '';
  if (pp.length && o) o = pipes(o, pp);
  if (isCfg(mode) && !L.quiet) compute(L);
  return { out: o };
}
function words(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tok(line); let list = CMD[S.mode] || [];
  if (isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'do' && (t.length > 1 || ends)) { t = t.slice(1); list = CMD.priv; }
  if (isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'no' && (t.length > 1 || ends)) t = t.slice(1);
  const prev = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); const o = new Map();
  for (const c of list) { const n = Math.min(prev.length, c.w.length); let ok = true; for (let i = 0; i < n; i++) if (!c.w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; } if (!ok) continue; if (prev.length < c.w.length) { if (c.w[prev.length].startsWith(part)) { const w = c.w[prev.length], ctx = c.w.slice(0, prev.length + 1).join(' '); o.set(w, HELP[S.mode + ' ' + ctx] || HELP[ctx] || HELP[w] || ''); } } else if (c.rest && prev.length === c.w.length) { (c.sub || []).forEach(([s, d]) => { if (s.startsWith(part)) o.set(s, d); }); if (c.ph && !part) o.set(c.ph, ''); } if (prev.length === c.w.length && !part && (!c.ph || c.cr)) o.set('<cr>', ''); }
  nbHelp(S, prev, part, o);
  return o;
}
function nbHelp(S, prev, part, o) { // aide contextuelle pour « neighbor X ? »
  if (!['rtr', 'af'].includes(S.mode) || prev.length !== 2 || !'neighbor'.startsWith((prev[0] || '').toLowerCase()) || ip2n(prev[1]) == null) return false;
  o.clear(); NBW.filter(w => w.startsWith(part)).forEach(w => o.set(w, NBH[w])); return true;
}
function help(S, line) { if (S.pending) return ''; const o = words(S, line); if (!o.size) return '% Unrecognized command'; const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)); const w = Math.max(...ks.map(k => k.length)) + 2; return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n'); }
function complete(S, line) { if (S.pending || /\s$/.test(line) || !line.trim()) return null; const o = [...words(S, line).keys()].filter(k => !/^[<A-Z[*]/.test(k)); const t = tok(line), last = t[t.length - 1]; if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' '; return null; }

// ---------------------------------------------------------------- show ip route
const CODES = `Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area
       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2
       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP
       n - NAT, Ni - NAT inside, No - NAT outside, Nd - NAT DIA
       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2
       ia - IS-IS inter area, * - candidate default, U - per-user static route
       H - NHRP, G - NHRP registered, g - NHRP registration summary
       o - ODR, P - periodic downloaded static route, l - LISP
       a - application route
       + - replicated route, % - next hop override, p - overrides from PfR
       & - replicated local route overrides by connected
`;
const classful = p => { const f = p >>> 24; return f < 128 ? 0xFF000000 : f < 192 ? 0xFFFF0000 : 0xFFFFFF00; };
function routeLine(S, e, top, sub) {
  const code = e.code + (e.p === 0 && e.m === 0 ? '*' : ''), dst = sub ? n2ip(e.p) : pk(e.p, e.m);
  const lead = pad(code, top ? 6 : 9) + dst;
  if (e.code === 'B') { const h = `[${e.ad}/${e.path.med || 0}] via `; return (e.nhs || [e.nh]).map((nh, i) => (i ? ' '.repeat(lead.length + 1) : lead + ' ') + h + `${n2ip(nh)}, ${age(S, S.rn + '|' + e.path.from)}`).join('\n'); }
  if (e.code === 'S') return e.null0 ? `${lead} is directly connected, Null0` : `${lead} [1/0] via ${n2ip(e.nh)}`;
  return `${lead} is directly connected, ${longIf(e.ifn)}`;
}
function routeEntry(S, ip) {
  const e = lpm(S.L.c.rib[S.rn] || [], ip); if (!e) return '% Network not in table';
  const o = [`Routing entry for ${pk(e.p, e.m)}`];
  if (e.code === 'C' || e.code === 'L') o.push('  Known via "connected", distance 0, metric 0 (connected, via interface)', '  Routing Descriptor Blocks:', `  * directly connected, via ${longIf(e.ifn)}`, '      Route metric is 0, traffic share count is 1');
  else if (e.code === 'S') o.push('  Known via "static", distance 1, metric 0', '  Routing Descriptor Blocks:', e.null0 ? '  * directly connected, via Null0' : `  * ${n2ip(e.nh)}`, '      Route metric is 0, traffic share count is 1');
  else {
    const p = e.path, ag = age(S, S.rn + '|' + p.from);
    o.push(`  Known via "bgp ${R_(S).bgp.asn}", distance ${e.ad}, metric ${p.med || 0}`, ...(p.as.length ? [`  Tag ${p.as[0]}, type ${p.ebgp ? 'external' : 'internal'}`] : [`  Type ${p.ebgp ? 'external' : 'internal'}`]), `  Last update from ${n2ip(e.nh)} ${ag} ago`, '  Routing Descriptor Blocks:', ...(e.nhs || [e.nh]).slice().reverse().flatMap((nh, i, l) => [`  ${i === l.length - 1 ? '*' : ' '} ${n2ip(nh)}, from ${e.nhs ? n2ip(nh) : p.from}, ${ag} ago`, '      opaque_ptr 0x7F1C3A2E8D40 ', `      Route metric is ${p.med || 0}, traffic share count is 1`, `      AS Hops ${p.as.length}`, ...(p.as.length ? [`      Route tag ${p.as[0]}`] : []), '      MPLS label: none']));
  }
  return o.join('\n');
}
function showRoute(S, a) {
  const all = S.L.c.rib[S.rn] || [], f = (a[0] || '').toLowerCase();
  let rb = all;
  if (f && ip2n(a[0]) != null) return routeEntry(S, ip2n(a[0]));
  if (f && 'summary'.startsWith(f) && f.length > 1) return showRtSum(S);
  if (f) { if ('bgp'.startsWith(f)) rb = all.filter(e => e.code === 'B'); else if ('static'.startsWith(f)) rb = all.filter(e => e.code === 'S'); else if ('connected'.startsWith(f)) rb = all.filter(e => e.code === 'C' || e.code === 'L'); else return INV; }
  const def = all.find(e => e.p === 0 && e.m === 0);
  const o = [CODES, def ? `Gateway of last resort is ${def.nh != null ? n2ip(def.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''];
  const groups = new Map();
  for (const e of rb) { if (e.p === 0 && e.m === 0) { o.push(routeLine(S, e, true)); continue; } const cm = classful(e.p), cn = netOf(e.p, cm), k = cn + '|' + cm; if (!groups.has(k)) groups.set(k, { cn, cm, list: [] }); groups.get(k).list.push(e); }
  for (const g of groups.values()) {
    if (g.list.length === 1 && g.list[0].m === g.cm) { o.push(routeLine(S, g.list[0], true)); continue; }
    const masks = new Set(g.list.map(e => e.m)), n = g.list.length;
    if (masks.size === 1) { o.push(`      ${n2ip(g.cn)}/${bits([...masks][0])} is subnetted, ${n} subnets`); g.list.forEach(e => o.push(routeLine(S, e, false, true))); }
    else { o.push(`      ${n2ip(g.cn)}/${bits(g.cm)} is variably subnetted, ${n} subnets, ${masks.size} masks`); g.list.forEach(e => o.push(routeLine(S, e, false))); }
  }
  return o.join('\n');
}

// ---------------------------------------------------------------- show ip bgp
function line(S, p, isBest, first) {
  const st = (p.supp ? 's' : p.valid ? '*' : ' ') + (isBest ? '>' : p.mpm ? 'm' : ' ') + (p.ebgp || p.local ? ' ' : 'i');
  const lp = (!p.ebgp && !p.local) || p.lpSet ? p.lp : '';
  return ` ${pad(st, 4)}${pad(first ? pk(p.p, p.m) : '', 17)}${pad(p.local ? '0.0.0.0' : n2ip(p.nh), 20)}${lpad(p.med == null ? '' : p.med, 6)}${lpad(lp, 7)}${lpad(p.w, 7)} ${[...p.as].join(' ')}${p.as.length ? ' ' : ''}${p.o}`;
}
const same = (x, y) => !!x && !!y && x.from === y.from && x.nh === y.nh;
const TBLHDR = ['Status codes: s suppressed, d damped, h history, * valid, > best, i - internal,', '              r RIB-failure, S Stale, m multipath, b backup-path, f RT-Filter,', '              x best-external, a additional-path, c RIB-compressed,', '              t secondary path, L long-lived-stale,', 'Origin codes: i - IGP, e - EGP, ? - incomplete', 'RPKI validation codes: V valid, I invalid, N Not found', '', '     Network          Next Hop            Metric LocPrf Weight Path'];
const tblHead = (S, r) => [`BGP table version is ${S.L.st.ver}, local router ID is ${n2ip(rid(r))}`, ...TBLHDR];
const byPfx = (x, y) => ip2n(x.split('/')[0]) - ip2n(y.split('/')[0]) || +x.split('/')[1] - +y.split('/')[1];
// Motif affiché par « best-path-reason » (IOS XE 16.10.1 et suivants) pour chaque chemin perdant
const REASON = { weight: 'Lower weight', lp: 'Lower local preference', local: 'Not locally originated', aspath: 'Longer AS path', origin: 'Less favorable origin', med: 'Higher MED', ebgp: 'Internal path', igp: 'Higher IGP metric', age: 'Path is younger', rid: 'Higher router ID', cluster: 'Longer cluster length', peer: 'Higher peer address' };
const UPD = () => { const d = new Date(Date.now() - 754e3); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${d.getDate()} ${d.getFullYear()} ${d.toTimeString().slice(0, 8)} CET`; };
function showBgp(S, a) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const T = S.L.c.tbl[S.rn] || {}; const why = a.some(x => /^best-/i.test(x)), only = a.some(x => /^bestp/i.test(x)); a = a.filter(x => !/^best/i.test(x));
  if (a.some(x => /^longer/i.test(x))) { const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?$/.exec(a[0] || ''); if (!m) return INV; const len = m[2] != null ? +m[2] : a[1] && ip2n(a[1]) != null ? bits(ip2n(a[1])) : null; if (len == null) return INV; const P = netOf(ip2n(m[1]), len2mask(len)); return showFiltered(S, p => bits(p.m) >= len && netOf(p.p, len2mask(len)) === P); }
  if (a[0] && (ip2n(a[0]) != null || /^\d+\.\d+\.\d+\.\d+\/\d+$/.test(a[0]))) {
    const ip = ip2n(a[0].split('/')[0]); let want = null;
    if (a[1] && ip2n(a[1]) != null) want = pk(netOf(ip, ip2n(a[1])), ip2n(a[1])); else if (/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(a[0])) want = a[0];
    const keys = Object.keys(T).filter(k => want ? k === want : (() => { const [n, l] = k.split('/'); return netOf(ip, len2mask(+l)) === ip2n(n); })()).sort((x, y) => +y.split('/')[1] - +x.split('/')[1]);
    if (!keys.length) return '% Network not in table';
    const k = keys[0], e = T[k], bi = e.list.findIndex(x => same(x, e.best));
    const o = [`BGP routing table entry for ${k}, version ${S.L.st.ver}`, `Paths: (${e.list.length} available, ${bi >= 0 ? 'best #' + (bi + 1) : 'no best path'}, table default${bi >= 0 && S.L.c.best[S.rn][k]?.ribf ? ', RIB-failure(17)' : ''})`];
    if (bi < 0) o.push('  Not advertised to any peer');
    else { const to = Object.entries(S.L.c.adv).filter(([kk, l]) => kk.startsWith(S.rn + '|') && l.some(p => pk(p.p, p.m) === k)).map(([kk]) => kk.split('|')[1]); o.push(to.length ? '  Advertised to update-groups:' : '  Not advertised to any peer'); if (to.length) o.push('     ' + to.map((_, i) => i + 1).join('          ')); }
    e.list.forEach(p => {
      const isB = same(p, e.best); if (only && !isB) return; const mm = (e.mp || []).some(x => same(x, p)); const supp = isB && S.L.c.best[S.rn][k]?.supp;
      o.push('  Refresh Epoch 1', `  ${p.as.length ? p.as.join(' ') : 'Local'}${p.agg ? ', (aggregated by ' + r.bgp.asn + ' ' + n2ip(rid(r)) + ')' : ''}${supp ? ', (suppressed due to aggregation)' : ''}${p.sri ? ', (received-only)' : ''}`,
        `    ${p.local ? '0.0.0.0 from 0.0.0.0 (' + n2ip(rid(r)) + ')' : `${n2ip(p.nh)}${p.valid ? '' : ' (inaccessible)'} from ${p.from} (${n2ip(p.prid)})`}`,
        `      Origin ${{ i: 'IGP', e: 'EGP', '?': 'incomplete' }[p.o]}${p.med == null ? '' : ', metric ' + p.med}, localpref ${p.lp}${p.w ? ', weight ' + p.w : ''}${p.valid ? ', valid' : ''}, ${p.local ? (p.agg ? 'aggregated, local, atomic-aggregate' : 'sourced, local') : p.ebgp ? 'external' : 'internal'}${mm ? isB ? ', multipath' : ', multipath(oldest)' : ''}${isB ? ', best' : ''}`,
        ...((p.cm || []).length ? [`      Community: ${p.cm.map(v => commStr(v, r.cnf.newfmt)).join(' ')}`] : []),
        `      rx pathid: 0, tx pathid: ${isB ? '0x0' : '0'}`,
        `      Updated on ${UPD()}`,
        ...(why ? [`      Best Path Evaluation: ${!p.valid ? 'Inaccessible' : !e.best ? 'No best path' : isB ? 'Overall best path' : REASON[NS.better(e.best, p, r.bgp)[1]]}`] : []));
    });
    return o.join('\n');
  }
  return showFiltered(S, () => true);
}
function showFiltered(S, keep) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const T = S.L.c.tbl[S.rn] || {}, o = tblHead(S, r); let n = 0;
  for (const k of Object.keys(T).sort(byPfx)) {
    const e = T[k]; let first = true;
    e.list.forEach(p => { if (!keep(p)) return; const isB = same(p, e.best); o.push(line(S, { ...p, mpm: (e.mp || []).some(x => same(x, p)), supp: isB && S.L.c.best[S.rn][k]?.supp }, isB, first)); first = false; n++; });
  }
  return n ? o.join('\n') : '';
}
function showSum(S) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const T = S.L.c.tbl[S.rn] || {}, nN = Object.keys(T).length, nP = Object.values(T).reduce((x, e) => x + e.list.length, 0);
  const o = [`BGP router identifier ${n2ip(rid(r))}, local AS number ${r.bgp.asn}`, `BGP table version is ${S.L.st.ver}, main routing table version ${S.L.st.ver}`];
  if (nN) o.push(`${nN} network entries using ${nN * 248} bytes of memory`, `${nP} path entries using ${nP * 136} bytes of memory`, `${Math.max(1, nN)}/${nN} BGP path/bestpath attribute entries using ${nN * 296} bytes of memory`, `${nN} BGP AS-PATH entries using ${nN * 48} bytes of memory`, `BGP using ${nN * 248 + nP * 136 + nN * 344} total bytes of memory`, `BGP activity ${nN}/0 prefixes, ${nP}/0 paths, scan interval 60 secs`);
  o.push('', 'Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd');
  for (const [ip, n] of Object.entries(r.bgp.nb).sort((x, y) => ip2n(x[0]) - ip2n(y[0]))) {
    const s = S.L.c.sess[S.rn][ip]; if (!NS.afOn(r.bgp, NS.nbE(r.bgp, ip))) continue; const up = s.st === 'Established';
    const rcv = up ? S.L.c.cnt[S.rn + '|' + ip] || 0 : 0;
    o.push(pad(ip, 16) + '4' + lpad(NS.nbE(r.bgp, ip).ras ?? '?', 13) + lpad(up ? 20 + rcv * 3 : 0, 8) + lpad(up ? 18 : 0, 8) + lpad(up ? S.L.st.ver : 1, 9) + lpad(0, 5) + lpad(0, 5) + ' ' + pad(up ? age(S, S.rn + '|' + ip) : 'never', 9) + (up ? rcv : s.st));
  }
  return o.join('\n');
}
function nbDetail(S, x, n) {
  const r = R_(S), s = S.L.c.sess[S.rn][x], up = s.st === 'Established', k = S.rn + '|' + x; n = NS.nbE(r.bgp, x); const ibgp = n.ras === r.bgp.asn;
  const sent = up ? (S.L.c.adv[k] || []).length : 0, rcv = up ? S.L.c.cnt[k] || 0 : 0, rib = Object.values(S.L.c.best[S.rn] || {}).filter(p => p.from === x).length;
  const port = 11000 + (ip2n(x) & 0x3FFF);
  const o = [`BGP neighbor is ${x},  remote AS ${n.ras}, ${ibgp ? 'internal' : 'external'} link`];
  if (n.desc) o.push(` Description: ${n.desc}`);
  if (n.pg) o.push(` Member of peer-group ${n.pg} for session parameters`);
  o.push(`  BGP version 4, remote router ID ${up ? n2ip(rid(S.L.R[s.B])) : '0.0.0.0'}`, `  BGP state = ${s.st}${up ? ', up for ' + age(S, k) : ''}`);
  o.push(`  Last read ${up ? '00:00:12' : 'never'}, last write ${up ? '00:00:17' : 'never'}, hold time is ${up ? s.hold : n.hold ?? 180}, keepalive interval is ${up ? s.ka : n.ka ?? 60} seconds`);
  if (n.ka != null) o.push(`  Configured hold time is ${n.hold}, keepalive interval is ${n.ka} seconds`);
  if (up) o.push('  Neighbor sessions:', '    1 active, is not multisession capable (disabled)', '  Neighbor capabilities:', '    Route refresh: advertised and received(new)', '    Four-octets ASN Capability: advertised and received', '    Address family IPv4 Unicast: advertised and received', '    Enhanced Refresh Capability: advertised and received', '    Multisession Capability: ', '    Stateful switchover support enabled: NO for session 1');
  o.push('  Message statistics:', '    InQ depth is 0', '    OutQ depth is 0', '    ', '                         Sent       Rcvd',
    `    Opens:              ${lpad(up ? 1 : 0, 6)}     ${lpad(up ? 1 : 0, 6)}`, `    Notifications:      ${lpad(0, 6)}     ${lpad(0, 6)}`, `    Updates:            ${lpad(up ? sent + 1 : 0, 6)}     ${lpad(up ? rcv + 1 : 0, 6)}`, `    Keepalives:         ${lpad(up ? 14 : 0, 6)}     ${lpad(up ? 14 : 0, 6)}`, `    Route Refresh:      ${lpad(0, 6)}     ${lpad(0, 6)}`, `    Total:              ${lpad(up ? sent + 16 : 0, 6)}     ${lpad(up ? rcv + 16 : 0, 6)}`,
    '  Do log neighbor state changes (via global configuration)', `  Default minimum time between advertisement runs is ${ibgp ? 0 : 30} seconds`, '', ...(NS.afOn(r.bgp, n) ? [' For address family: IPv4 Unicast'] : [' No address family is active for this neighbor']));
  if (up) o.push('  Session: ' + x, `  BGP table version ${S.L.st.ver}, neighbor version ${S.L.st.ver}/0`, '  Output queue size : 0', '  Index 1, Advertise bit 0', '  1 update-group member');
  if (n.rrc) o.push('  Route-Reflector Client');
  if (n.nhs) o.push('  NEXT_HOP is always this router for eBGP paths');
  if (n.sc) o.push(n.sc === 'both' ? '  Community attribute sent to this neighbor' + '\n  Extended-community attribute sent to this neighbor' : '  Community attribute sent to this neighbor');
  if (n.sri) o.push('  Inbound soft reconfiguration allowed'); if (n.wt != null) o.push(`  Default weight ${n.wt}`);
  if (n.plIn || n.flIn || n.rmIn) o.push('  Inbound path policy configured'); if (n.plOut || n.flOut || n.rmOut) o.push('  Outbound path policy configured');
  for (const [f, t] of [['plIn', 'Incoming update prefix filter list is '], ['plOut', 'Outgoing update prefix filter list is '], ['flIn', 'Incoming update AS path filter list is '], ['flOut', 'Outgoing update AS path filter list is '], ['rmIn', 'Route map for incoming advertisements is '], ['rmOut', 'Route map for outgoing advertisements is ']]) if (n[f]) o.push('  ' + t + n[f]);
  if (n.defOrig) o.push('  Default information originate, default sent');
  o.push('  Slow-peer detection is disabled', '  Slow-peer split-update-group dynamic is disabled', '                                 Sent       Rcvd', '  Prefix activity:               ----       ----',
    `    Prefixes Current:          ${lpad(sent, 6)}     ${lpad(rcv, 6)}${rcv ? ` (Consumes ${rcv * 128} bytes)` : ''}`, `    Prefixes Total:            ${lpad(sent, 6)}     ${lpad(rcv, 6)}`, `    Implicit Withdraw:         ${lpad(0, 6)}     ${lpad(0, 6)}`, `    Explicit Withdraw:         ${lpad(0, 6)}     ${lpad(0, 6)}`, `    Used as bestpath:          ${lpad('n/a', 6)}     ${lpad(rib, 6)}`, `    Used as multipath:         ${lpad('n/a', 6)}     ${lpad(0, 6)}`);
  if (n.gs) o.push(`  Graceful Shutdown Timer running, schedule to reset the peer in ${hms(n.gs.left)} seconds`, ...(n.gs.cm != null ? [`  Graceful Shutdown Community set to ${commStr(n.gs.cm, true)}`] : []), ...(n.gs.lp != null ? [`  Graceful Shutdown Localpref set to ${n.gs.lp}`] : []));
  if (n.maxp) o.push(`  Maximum prefixes allowed ${n.maxp.n}${n.maxp.wo ? ' (warning-only configured)' : ''}`, `  Threshold for warning message ${n.maxp.thr || 75}%${n.maxp.rs ? `, restart interval ${n.maxp.rs} min` : ''}`);
  o.push('  Number of NLRIs in the update sent: max ' + sent + ', min 0', '  Last detected as dynamic slow peer: never', '  Dynamic slow peer recovered: never', '  Refresh Epoch: 1', '  Last Sent Refresh Start-of-rib: never', '  Last Sent Refresh End-of-rib: never', '', `  Address tracking is enabled, the RIB does ${lpm(NS.baseRib(r), ip2n(x)) ? '' : 'not '}have a route to ${x}`,
    `  Connections established ${up ? 1 : 0}; dropped 0`, `  Last reset ${S.L.st.pfx[k] ? '00:00:05, due to Maximum Number of Prefixes Reached' : s.log && /NOTIFICATION/.test(s.log) ? `00:00:09, due to BGP Notification ${/: sent/.test(s.log) ? 'sent' : 'received'}, ${/\(([^)]+)\)/.exec(s.log)[1]}` : 'never'}`);
  if (s.ndc) o.push('  External BGP neighbor not directly connected.');
  if (n.us) o.push(`  Update source: ${longIf(n.us)}`);
  if (!ibgp) o.push('  ' + (n.ttl ? `External BGP neighbor may be up to ${n.ttl} hop${n.ttl > 1 ? 's' : ''} away.` : n.mh ? 'External BGP neighbor may be up to ' + n.mh + ' hops away.' : 'External BGP neighbor configured for connected checks (single-hop no-disable-connected-check)'));
  o.push('  Transport(tcp) path-mtu-discovery is enabled', '  Graceful-Restart is disabled', '  SSO is disabled');
  if (up) {
    const ebgp = !ibgp, tIn = n.ttl ? 255 - n.ttl : 0, tOut = n.ttl ? 255 : ebgp ? (n.mh || 1) : 255;
    o.push('Connection state is ESTAB, I/O status: 1, unread input bytes: 0', `Connection is ECN Disabled, Mininum incoming TTL ${tIn}, Outgoing TTL ${tOut}`, `Local host: ${n2ip(s.src)}, Local port: 179`, `Foreign host: ${x}, Foreign port: ${port}`, 'Connection tableid (VRF): 0', 'Maximum output segment queue size: 50', '', `Enqueued packets for retransmit: 0, input: 0  mis-ordered: 0 (0 bytes)`, '', `Datagrams (max data segment is 1460 bytes):`, `Rcvd: ${rcv + 18} (out of order: 0), with data: ${rcv + 16}, total data bytes: ${(rcv + 16) * 23}`, `Sent: ${sent + 20} (retransmit: 0, fastretransmit: 0, partialack: 0, Second Congestion: 0), with data: ${sent + 17}, total data bytes: ${(sent + 17) * 25}`, '', ` Packets received in fast path: 0, fast processed: 0, slow path: 0`, ` fast lock acquisition failures: 0, slow path: 0`, `TCP Semaphore      0x7F1C3B0A4E18  FREE `);
    if (n.pwd) o.splice(o.length - 13, 0, 'Option Flags: VRF id set, nagle, path mtu capable, md5');
  } else o.push('  No active TCP connection');
  return o.join('\n');
}
function showNbr(S, a) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const ip = a[0]; const k = (a[1] || '').toLowerCase();
  if (ip && !r.bgp.nb[ip]) return `% No such neighbor or address family`;
  if (ip && k) {
    const kk = S.rn + '|' + ip;
    if ('advertised-routes'.startsWith(k)) { const list = S.L.c.adv[kk] || []; const sorted = list.slice().sort((x, y) => x.p - y.p || x.m - y.m); return list.length ? [...tblHead(S, r), ...sorted.map(p => line(S, { ...p, valid: true }, true, true)), '', `Total number of prefixes ${list.length} `].join('\n') : ''; }
    if ('received-routes'.startsWith(k)) { if (!r.bgp.nb[ip].sri) return `% Inbound soft reconfiguration not enabled on ${ip}`; const list = (S.L.c.rcv[kk] || []).map(p => ({ ...p, valid: true })); return list.length ? [...tblHead(S, r), ...list.sort((x, y) => x.p - y.p || x.m - y.m).map(p => line(S, p, false, true)), '', `Total number of prefixes ${list.length} `].join('\n') : ''; }
    if ('policy'.startsWith(k) && k.length > 1) { const n = NS.nbE(r.bgp, ip), o = [` Neighbor: ${ip}, Address-Family: IPv4 Unicast`, ' Locally configured policies:']; for (const [f, w, d] of [['rmIn', 'route-map', 'in'], ['plIn', 'prefix-list', 'in'], ['flIn', 'filter-list', 'in'], ['rmOut', 'route-map', 'out'], ['plOut', 'prefix-list', 'out'], ['flOut', 'filter-list', 'out']]) if (n[f]) o.push(`  ${w} ${n[f]} ${d}`); if (n.maxp) o.push(`  maximum-prefix ${n.maxp.n} ${n.maxp.thr || 75}${n.maxp.wo ? ' warning-only' : ''}`); if (n.sc) o.push('  send-community' + (n.sc === 'both' ? ' both' : '')); if (n.sri) o.push('  soft-reconfiguration inbound'); if (n.nhs) o.push('  next-hop-self'); if (n.rpa) o.push('  remove-private-as'); return o.join('\n'); }
    if ('routes'.startsWith(k)) { const list = Object.values(S.L.c.tbl[S.rn] || {}).flatMap(e => e.list.filter(p => p.from === ip).map(p => ({ ...p, isB: same(p, e.best) }))); return list.length ? [...tblHead(S, r), ...list.sort((x, y) => x.p - y.p || x.m - y.m).map(p => line(S, p, p.isB, true)), '', `Total number of prefixes ${list.length} `].join('\n') : ''; }
    return INV;
  }
  return Object.entries(r.bgp.nb).filter(([x]) => !ip || x === ip).sort((x, y) => ip2n(x[0]) - ip2n(y[0])).map(([x, n]) => nbDetail(S, x, n)).join('\n\n');
}
function plDetail(S, name) {
  const r = R_(S), lists = Object.entries(r.pl).filter(([n]) => !name || n === name); if (name && !lists.length) return '';
  return lists.map(([n, l]) => {
    const hits = {}, users = [];
    if (r.bgp) for (const ip of Object.keys(r.bgp.nb)) { const e = NS.nbE(r.bgp, ip); if (e.plIn === n) { users.push(ip); for (const u of S.L.c.upd[S.rn + '|' + ip] || []) { const f = NS.plFirst(l, u.p, u.m); if (f) hits[f.seq] = (hits[f.seq] || 0) + 1; } } if (e.plOut === n) users.push(ip); }
    for (const rm of Object.values(r.rm)) for (const e of Object.values(rm)) if (e.mpl === n) users.push('rm');
    const sq = l.map(e => e.seq).sort((x, y) => x - y);
    return [`ip prefix-list ${n}:`, `   count: ${l.length}, range entries: ${l.filter(e => e.ge != null || e.le != null).length}, sequences: ${sq[0]} - ${sq[sq.length - 1]}, refcount: ${users.length + 1}`, ...l.slice().sort((x, y) => x.seq - y.seq).map(e => `   seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''} (hit count: ${hits[e.seq] || 0}, refcount: 1)`)].join('\n');
  }).join('\n');
}
function showUpg(S) {
  const r = R_(S); if (!r.bgp) return '% BGP not active'; const groups = new Map();
  for (const ip of Object.keys(r.bgp.nb)) { const n = NS.nbE(r.bgp, ip), s = S.L.c.sess[S.rn][ip]; if (!s || s.st !== 'Established') continue; const k = [n.ras === r.bgp.asn ? 'internal' : 'external', n.rmOut || '', n.plOut || '', n.flOut || '', n.nhs ? 'nhs' : '', n.sc || ''].join('|'); if (!groups.has(k)) groups.set(k, { n, ips: [] }); groups.get(k).ips.push(ip); }
  let i = 0; return [...groups.values()].map(({ n, ips }) => { i++; const int = n.ras === r.bgp.asn; return [`BGP version 4 update-group ${i}, ${int ? 'internal' : 'external'}, Address Family: IPv4 Unicast`, `  BGP Update version : ${S.L.st.ver}/0, messages 0, active RGs: 1`, ...(n.nhs ? ['  NEXT_HOP is always this router for eBGP paths'] : []), ...(n.rmOut ? [`  Outgoing update route map is ${n.rmOut}`] : []), ...(n.plOut ? [`  Outgoing update prefix filter list is ${n.plOut}`] : []), ...(n.flOut ? [`  Outgoing update AS path filter list is ${n.flOut}`] : []), `  Topology: global, highest version: ${S.L.st.ver}, tail marker: ${S.L.st.ver}`, `  Format state: Current working (OK, last not in list)`, `                Refresh blocked (not in list, last not in list)`, `  Update messages formatted ${ips.length * 3}, replicated ${Math.max(0, ips.length - 1)}, current 0, refresh 0, limit 1000`, `  Number of NLRIs in the update sent: max 1, min 0`, `  Minimum time between advertisement runs is ${int ? 0 : 30} seconds`, `  Has ${ips.length} member${ips.length > 1 ? 's' : ''}:`, '   ' + ips.join(' ')].join('\n'); }).join('\n\n');
}
function showPg(S, name) {
  const r = R_(S); if (!r.bgp) return '% BGP not active'; const pg = r.bgp.pg || {};
  if (name && !pg[name]) return `% No such peer-group`;
  return Object.entries(pg).filter(([g]) => !name || g === name).map(([g, n]) => {
    const mem = Object.entries(r.bgp.nb).filter(([, x]) => x.pg === g).map(([ip]) => ip);
    const o = [`BGP peer-group is ${g},  remote AS ${n.ras ?? '(none)'}`, `  BGP version 4`, '  Default minimum time between advertisement runs is ' + (n.ras === r.bgp.asn ? 0 : 30) + ' seconds', '', ' For address family: IPv4 Unicast', `  BGP neighbor is ${g}, peer-group ${n.ras === r.bgp.asn ? 'internal' : 'external'}, members:`, '  ' + (mem.join(' ') || '(aucun)')];
    for (const [f, t] of [['plIn', 'Incoming update prefix filter list is '], ['plOut', 'Outgoing update prefix filter list is '], ['rmIn', 'Route map for incoming advertisements is '], ['rmOut', 'Route map for outgoing advertisements is ']]) if (n[f]) o.splice(5, 0, '  ' + t + n[f]);
    return o.join('\n');
  }).join('\n\n');
}
function showPaths(S, re) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const seen = new Map(); for (const e of Object.values(S.L.c.tbl[S.rn] || {})) for (const p of e.list) { const k = p.as.join(' ') + ' ' + p.o; seen.set(k, { n: (seen.get(k) || { n: 0 }).n + 1, med: p.med || 0, as: p.as }); }
  let rows = [...seen.entries()]; if (re) rows = rows.filter(([, v]) => NS.asplMatch([{ act: 'permit', re }], v.as));
  return ['Address    Hash Refcount Metric Path', ...rows.map(([k, v], i) => `0x7F1C3A${(0x2E10 + i * 0x60).toString(16).toUpperCase()} ${lpad(i * 37 % 1024, 5)} ${lpad(v.n, 8)} ${lpad(v.med, 6)} ${k}`)].join('\n');
}
function showRm(S, name) {
  const r = R_(S); if (name && !r.rm[name]) return `route-map ${name} not found`;
  return Object.entries(r.rm).filter(([n]) => !name || n === name).map(([n, m]) => Object.entries(m).sort((x, y) => +x[0] - +y[0]).map(([s, e]) => {
    const o = [`route-map ${n}, ${e.act}, sequence ${s}`], x = e.set, h = r.hits[n + '|' + s] || { p: 0, b: 0 }; if (e.desc) o.push('  Description:', '    ' + e.desc);
    o.push('  Match clauses:'); if (e.macl) o.push(`    ip address (access-lists): ${e.macl} `); if (e.mlen) o.push(`    length ${e.mlen[0]} ${e.mlen[1]}`); if (e.mpl) o.push(`    ip address prefix-lists: ${e.mpl} `); if (e.mas) o.push(`    as-path (as-path filter): ${e.mas} `); if (e.mcl) o.push(`    community (community-list filter): ${e.mcl} `);
    o.push('  Set clauses:'); for (const v of x.va || []) o.push(`    ip next-hop verify-availability ${n2ip(v.ip)} ${v.seq} track ${v.trk}  [${r.trk[v.trk] ? NS.trkUp(S.L, r, v.trk) ? 'up' : 'down' : 'undefined'}]`);
    if (x.nh) o.push('    ip next-hop ' + x.nh.map(n2ip).join(' ')); if (x.rec != null) o.push('    ip next-hop recursive ' + n2ip(x.rec)); if (x.oif) o.push('    interface ' + x.oif.map(longIf).join(' ')); if (x.dnh) o.push('    ip default next-hop ' + x.dnh.map(n2ip).join(' ')); if (x.doif) o.push('    default interface ' + x.doif.map(longIf).join(' '));
    if (x.prec != null) o.push('    ip precedence ' + x.prec); if (x.dscp != null) o.push('    ip dscp ' + x.dscp); if (x.ori) o.push('    origin ' + { i: 'igp', '?': 'incomplete' }[x.ori]); if (x.lp != null) o.push('    local-preference ' + x.lp); if (x.med != null) o.push('    metric ' + x.med); if (x.weight != null) o.push('    weight ' + x.weight); if (x.prep) o.push('    as-path prepend ' + x.prep.join(' ')); if (x.cm) o.push('    community ' + (x.cm.none ? 'none' : x.cm.vals.map(v => commStr(v, r.cnf.newfmt)).join(' ') + (x.cm.add ? ' additive' : '')));
    o.push(`  Policy routing matches: ${h.p} packets, ${h.b} bytes`); return o.join('\n');
  }).join('\n')).join('\n');
}
// ---------------------------------------------------------------- listes d'accès, IP SLA, object tracking, interface
function showAcl(S, name) {
  return Object.entries(R_(S).acl).filter(([n]) => !name || n === name).map(([n, a]) => [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`, ...a.e.map(x => `    ${x.seq} ${a.std && x.s.wc !== 0 && x.s.wc !== 0xFFFFFFFF ? `${x.act} ${n2ip(x.s.ip)}, wildcard bits ${n2ip(x.s.wc)}` : NS.aclText(x, a.std)}${x.hits ? ` (${x.hits} match${x.hits > 1 ? 'es' : ''})` : ''}`)].join('\n')).join('\n');
}
const CLK = () => { const d = new Date(); return `${d.toTimeString().slice(0, 8)} CET ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${d.getDate()} ${d.getFullYear()}`; };
const slas = (S, id) => Object.entries(R_(S).sla).filter(([n]) => !id || n === id);
const slaSt = (S, n, s) => { const ok = NS.slaUp(S.L, R_(S), n), k = s.sched ? 1 + Math.floor((Date.now() - (s.t || Date.now())) / 1000 / s.freq) : 0; return { ok, k }; };
function showSla(S, id) {
  const l = slas(S, id); if (!l.length) return id ? '%Entry not configured' : 'IPSLAs Latest Operation Statistics\n';
  return 'IPSLAs Latest Operation Statistics\n\n' + l.map(([n, s]) => { const { ok, k } = slaSt(S, n, s); return !s.sched ? `IPSLA operation id: ${n}\nNumber of successes: Unknown\nNumber of failures: Unknown\nOperation time to live: 0` : `IPSLA operation id: ${n}\n        Latest RTT: ${ok ? '1 milliseconds' : 'NoConnection/Busy/Timeout'}\nLatest operation start time: ${CLK()}\nLatest operation return code: ${ok ? 'OK' : 'Timeout'}\nNumber of successes: ${ok ? k : 0}\nNumber of failures: ${ok ? 0 : k}\nOperation time to live: Forever`; }).join('\n\n');
}
function showSlaCfg(S, id) {
  return 'IP SLAs Infrastructure Engine-III\n' + slas(S, id).map(([n, s]) => `Entry number: ${n}\nOwner: \nTag: \nOperation timeout (milliseconds): 5000\nType of operation to perform: icmp-echo\nTarget address/Source ${s.srcIf ? 'interface' : 'address'}: ${s.dst != null ? n2ip(s.dst) : '0.0.0.0'}/${s.srcIf ? longIf(s.srcIf) : s.srcIp != null ? n2ip(s.srcIp) : '0.0.0.0'}\nType Of Service parameter: 0x0\nRequest size (ARR data portion): 28\nVerify data: No\nVrf Name: \nSchedule:\n   Operation frequency (seconds): ${s.freq}  (not considered if randomly scheduled)\n   Next Scheduled Start Time: ${s.sched ? 'Start Time already passed' : 'Pending trigger'}\n   Life (seconds): ${s.sched ? 'Forever' : 3600}\n   Status of entry (SNMP RowStatus): ${s.sched ? 'Active' : 'notInService'}\nThreshold (milliseconds): 5000`).join('\n\n');
}
function showSlaSum(S) {
  return ['IPSLAs Latest Operation Summary', 'Codes: * active, ^ inactive, ~ pending', 'All Stats are in milliseconds. Stats with u are in microseconds', '', 'ID           Type        Destination       Stats       Return      Last', '                                                       Code        Run ', '-----------------------------------------------------------------------', ...slas(S).map(([n, s]) => { const { ok } = slaSt(S, n, s); return pad((s.sched ? '*' : '~') + n, 13) + pad('icmp-echo', 12) + pad(s.dst != null ? n2ip(s.dst) : '', 18) + pad(ok ? 'RTT=1' : '-', 12) + pad(!s.sched ? 'Unknown' : ok ? 'OK' : 'Timeout', 12) + (s.sched ? '12 seconds ago' : 'Pending'); })].join('\n');
}
function showTrk(S, id) {
  const r = R_(S), l = Object.entries(r.trk).filter(([n]) => !id || n === id); if (!l.length) return '';
  return l.map(([n, t]) => { const up = NS.trkUp(S.L, r, n), W = up ? 'Up' : 'Down', used = Object.values(r.rm).flatMap(m => Object.values(m)).some(e => (e.set.va || []).some(v => String(v.trk) === n));
    return [`Track ${n}`, `  ${t.k === 'sla' ? `IP SLA ${t.n} ${t.w}` : `Interface ${longIf(t.ifn)} ${t.w}`}`, t.k === 'sla' ? `  ${t.w === 'state' ? 'State' : 'Reachability'} is ${W}` : `  ${t.w === 'line-protocol' ? 'Line protocol' : 'IP routing'} is ${W}`, '    2 changes, last change 00:00:41', ...(t.k === 'sla' ? [`  Latest operation return code: ${!r.sla[t.n] || !r.sla[t.n].sched ? 'Unknown' : up ? 'OK' : 'Timeout'}`, ...(up ? ['  Latest RTT (millisecs) 1'] : [])] : []), ...(used ? ['  Tracked by:', '    Route Map 0'] : [])].join('\n'); }).join('\n');
}
function showIpIf(S, a) {
  const r = R_(S); let l = Object.values(r.ifs); if (a.length) { const p = pIf(a); if (!p || !r.ifs[p.ifn]) return INV; l = [r.ifs[p.ifn]]; }
  return l.map(i => [`${longIf(i.name)} is ${i.shut ? 'administratively down' : i.pd ? 'down' : 'up'}, line protocol is ${NS.lineUp(i) ? 'up' : 'down'}`, ...(i.ip == null ? ['  Internet protocol processing disabled'] : [`  Internet address is ${n2ip(i.ip)}/${bits(i.mask)}`, '  Broadcast address is 255.255.255.255', '  Address determined by non-volatile memory', '  MTU is 1500 bytes', '  Helper address is not set', '  Directed broadcast forwarding is disabled', '  Outgoing Common access list is not set ', '  Outgoing access list is not set', '  Inbound Common access list is not set ', `  Inbound  access list is ${i.acg || 'not set'}`, '  Proxy ARP is enabled', '  Local Proxy ARP is disabled', '  Security level is default', '  Split horizon is enabled', '  ICMP redirects are always sent', '  ICMP unreachables are always sent', '  ICMP mask replies are never sent', '  IP fast switching is enabled', '  IP CEF switching is enabled', '  IP route-cache flags are Fast, CEF', '  Router Discovery is disabled', '  IP output packet accounting is disabled', '  IP access violation accounting is disabled', '  TCP/IP header compression is disabled', '  RTP/IP header compression is disabled', `  Policy routing is ${i.pol ? `enabled, using route map ${i.pol}` : 'disabled'}`, '  Network address translation is disabled', '  BGP Policy Mapping is disabled'])].join('\n')).join('\n');
}
function showRun(S, a) {
  const t = runText(R_(S)); if (!a.length) return `Building configuration...\n\nCurrent configuration : ${t.length} bytes\n${t}`; if (!/^int/i.test(a[0])) return INV;
  const p = pIf(a.slice(1)); if (!p || !R_(S).ifs[p.ifn]) return INV; const ls = t.split('\n'), i = ls.indexOf('interface ' + longIf(p.ifn)), o = []; for (let k = i; k < ls.length && ls[k] !== '!'; k++) o.push(ls[k]);
  return `Building configuration...\n\nCurrent configuration : ${o.join('\n').length} bytes\n!\n${o.join('\n')}\nend\n`;
}
function showProto(S) {
  const r = R_(S); if (!r.bgp) return '*** IP Routing is NSF aware ***\n\nRouting Protocol is "application"\n  Sending updates every 0 seconds\n  Invalid after 0 seconds, hold down 0, flushed after 0\n  Outgoing update filter list for all interfaces is not set\n  Incoming update filter list for all interfaces is not set\n  Maximum path: 32\n  Routing for Networks:\n  Routing Information Sources:\n    Gateway         Distance      Last Update\n  Distance: (default is 4)';
  const b = r.bgp, o = ['*** IP Routing is NSF aware ***', '', `Routing Protocol is "bgp ${b.asn}"`, '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', '  IGP synchronization is disabled', '  Automatic route summarization is disabled'];
  if (b.nets.length) { o.push('  Routing for Networks:'); b.nets.forEach(n => o.push(`    ${pk(n.p, n.m)}`)); }
  o.push('  Neighbor(s):', '    Address          FiltIn FiltOut DistIn DistOut Weight RouteMap');
  for (const ip of Object.keys(b.nb)) { const n = NS.nbE(b, ip); o.push('    ' + pad(ip, 17) + pad(n.flIn || '', 7) + pad(n.flOut || '', 8) + pad(n.plIn || '', 7) + pad(n.plOut || '', 8) + pad('', 7) + (n.rmIn || n.rmOut || '')); }
  o.push(`  Maximum path: ${b.mpaths}`, '  Routing Information Sources:', '    Gateway         Distance      Last Update');
  const src = new Set(Object.values(S.L.c.best[S.rn] || {}).filter(p => !p.local).map(p => p.from));
  for (const g of src) { const n = NS.nbE(b, g); o.push('    ' + pad(g, 16) + lpad(n && n.ras !== b.asn ? 20 : 200, 8) + '      ' + age(S, S.rn + '|' + g)); }
  o.push('  Distance: external 20 internal 200 local 200');
  return o.join('\n');
}
function showTcp(S) {
  const r = R_(S); if (!r.bgp) return 'TCB       Local Address               Foreign Address             (state)';
  const o = ['TCB       Local Address               Foreign Address             (state)'];
  for (const [ip, s] of Object.entries(S.L.c.sess[S.rn] || {})) if (s.st === 'Established') o.push(`${((ip2n(ip) * 2654435761) >>> 0).toString(16).toUpperCase().slice(0, 8).padStart(8, '7')}  ${pad(n2ip(s.src) + '.179', 28)}${pad(ip + '.' + (11000 + (ip2n(ip) & 0x3FFF)), 28)}ESTAB`);
  return o.join('\n');
}
// ping étendu : « ping » seul en mode privilégié pose les questions d'IOS une par une
const PINGQ = [['proto', 'Protocol [ip]: '], ['dst', 'Target IP address: '], ['rep', 'Repeat count [5]: '], ['size', 'Datagram size [100]: '], ['to', 'Timeout in seconds [2]: '], ['ext', 'Extended commands [n]: '], ['src', 'Source address or interface: '], ['tos', 'Type of service [0]: '], ['df', 'Set DF bit in IP header? [no]: '], ['val', 'Validate reply data? [no]: '], ['pat', 'Data pattern [0x0000ABCD]: '], ['opt', 'Loose, Strict, Record, Timestamp, Verbose[none]: '], ['sweep', 'Sweep range of sizes [n]: ']];
function extPing(S, line) {
  const P = S.pending, v = line.trim(), [k] = PINGQ[P.i];
  if (k === 'proto' && v && !/^ip$/i.test(v)) { S.pending = null; return { out: `% Unknown protocol - "${v}", type "ping ?" for help` }; }
  if (k === 'dst') { if (ip2n(v) == null) { S.pending = null; return { out: '% Bad IP address or host name% Unrecognized host or address, or protocol not running.' }; } P.v.dst = v; }
  if (k === 'rep' && v) { if (!(+v >= 1)) { S.pending = null; return { out: '% A decimal number between 1 and 2147483647.' }; } P.v.rep = +v; }
  if (k === 'size' && v) { if (!(+v >= 36 && +v <= 18024)) { S.pending = null; return { out: '% A decimal number between 36 and 18024.' }; } P.v.size = +v; }
  if (k === 'ext' && !/^y/i.test(v)) P.i = PINGQ.length - 1;
  if (k === 'src' && v) P.v.src = v;
  if (k === 'df' && /^y/i.test(v)) P.v.df = true;
  P.i++;
  if (P.i < PINGQ.length) return { out: '' };
  S.pending = null;
  const a = [P.v.dst, ...(P.v.src ? ['source', P.v.src] : []), ...(P.v.rep ? ['repeat', P.v.rep] : []), ...(P.v.size ? ['size', P.v.size] : [])];
  let o = doPing(S, a.map(String)); if (P.v.df) o = o.replace(' seconds:', ' seconds:\nPacket sent with the DF bit set');
  return { out: o };
}
function doPing(S, a) {
  if (!a.length) { S.pending = { k: 'ping', i: 0, v: {} }; return { out: '', ask: PINGQ[0][1] }; }
  const dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host or address, or protocol not running.';
  let src = null; const si = a.findIndex(x => /^so/i.test(x)); if (si >= 0) { const v = a.slice(si + 1); src = ip2n(v[0] || ''); if (src == null) { const p = pIf(v); if (p && R_(S).ifs[p.ifn]) src = R_(S).ifs[p.ifn].ip; } if (src == null) return '% Invalid source address- IP address not on any of our up interfaces'; }
  const ri = a.findIndex(x => /^rep/i.test(x)), zi = a.findIndex(x => /^si/i.test(x));
  const cnt = ri >= 0 ? +a[ri + 1] : 5, size = zi >= 0 ? +a[zi + 1] : 100;
  if (!(cnt >= 1 && cnt <= 2147483647) || !(size >= 36 && size <= 18024)) return INV;
  const res = ping(S.L, S.rn, dst, src, cnt, size), ok = res === '!', n = Math.min(cnt, 400);
  const marks = (ok ? '!' : res === 'U' ? 'U.' : '.').repeat(n).slice(0, n).replace(/(.{70})/g, '$1\n').trimEnd();
  return `Type escape sequence to abort.\nSending ${cnt}, ${size}-byte ICMP Echos to ${n2ip(dst)}, timeout is 2 seconds:${src != null ? '\nPacket sent with a source address of ' + n2ip(src) : ''}\n${marks}\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? cnt : 0}/${cnt})${ok ? ', round-trip min/avg/max = 12/16/22 ms' : ''}`;
}
function doTrace(S, a) {
  const dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host or address, or protocol not running.'; let src = null;
  const si = a.findIndex(x => /^so/i.test(x)); if (si >= 0) { const v = a.slice(si + 1), p = pIf(v); src = ip2n(v[0] || '') ?? (p && R_(S).ifs[p.ifn] ? R_(S).ifs[p.ifn].ip : null); if (src == null || !Object.values(R_(S).ifs).some(i => NS.ifUp(i) && i.ip === src)) return '% Invalid source address- IP address not on any of our up interfaces'; }
  const w = NS.trace(S.L, S.rn, dst, src), o = ['Type escape sequence to abort.', `Tracing the route to ${n2ip(dst)}`, 'VRF info: (vrf in name/id, vrf out name/id)'];
  w.hops.forEach((h, i) => o.push(w.acl && i === w.hops.length - 1 ? `  ${i + 1} ${n2ip(h.ip)} !A  *  !A` : `  ${i + 1} ${n2ip(h.ip)} ${1 + i * 4} msec ${2 + i * 4} msec ${1 + i * 4} msec`));
  if (!w.ok && !w.acl) for (let k = w.hops.length + 1; k < w.hops.length + 4; k++) o.push(w.why === 'U' && k === w.hops.length + 1 ? `  ${k}  !H  *  !H` : `  ${k}  *  *  * `); return o.join('\n');
}

// ---------------------------------------------------------------- exploitation : debug, archive / rollback, interfaces, version
function showIf(S, a) {
  const r = R_(S); let list = Object.values(r.ifs);
  if (a.length) { const p = pIf(a); if (!p || !r.ifs[p.ifn]) return INV; list = [r.ifs[p.ifn]]; }
  const mac = (k) => `5254.00${(r.name.charCodeAt(0) * 7 % 256).toString(16).padStart(2, '0')}.${(r.name.charCodeAt(r.name.length - 1) * 13 % 256).toString(16).padStart(2, '0')}${k.toString(16).padStart(2, '0')}`;
  return list.map((i, k) => {
    const up = NS.lineUp(i), lo = i.name.startsWith('Lo'), st = up ? 'up' : i.shut ? 'administratively down' : 'down', lp = up ? 'up' : 'down';
    const pk1 = 12000 + k * 911, pk2 = 11400 + k * 877;
    const o = [`${longIf(i.name)} is ${st}, line protocol is ${lp} `, lo ? '  Hardware is Loopback' : `  Hardware is vNIC, address is ${mac(k)} (bia ${mac(k)})`];
    if (i.desc) o.push(`  Description: ${i.desc}`);
    o.push(i.ip != null ? `  Internet address is ${n2ip(i.ip)}/${bits(i.mask)}` : '  Internet protocol processing disabled');
    if (lo) o.push('  MTU 1514 bytes, BW 8000000 Kbit/sec, DLY 5000 usec, ', '     reliability 255/255, txload 1/255, rxload 1/255', '  Encapsulation LOOPBACK, loopback not set', '  Keepalive set (10 sec)', '  Last input never, output never, output hang never', '  Last clearing of "show interface" counters never', '  Input queue: 0/75/0/0 (size/max/drops/flushes); Total output drops: 0', '  Queueing strategy: fifo', '  Output queue: 0/0 (size/max)', '  5 minute input rate 0 bits/sec, 0 packets/sec', '  5 minute output rate 0 bits/sec, 0 packets/sec', '     0 packets input, 0 bytes, 0 no buffer', '     Received 0 broadcasts (0 IP multicasts)', '     0 runts, 0 giants, 0 throttles ', '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored, 0 abort', '     0 packets output, 0 bytes, 0 underruns', '     Output 0 broadcasts (0 IP multicasts)', '     0 output errors, 0 collisions, 0 interface resets', '     0 unknown protocol drops', '     0 output buffer failures, 0 output buffers swapped out');
    else o.push('  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec, ', '     reliability 255/255, txload 1/255, rxload 1/255', '  Encapsulation ARPA, loopback not set', '  Keepalive set (10 sec)', '  Full Duplex, 1000Mbps, link type is auto, media type is Virtual', '  output flow-control is unsupported, input flow-control is unsupported', '  ARP type: ARPA, ARP Timeout 04:00:00', `  Last input 00:00:0${k + 1}, output 00:00:0${k + 1}, output hang never`, '  Last clearing of "show interface" counters never', '  Input queue: 0/375/0/0 (size/max/drops/flushes); Total output drops: 0', '  Queueing strategy: fifo', '  Output queue: 0/40 (size/max)', '  5 minute input rate 2000 bits/sec, 3 packets/sec', '  5 minute output rate 2000 bits/sec, 3 packets/sec',
      `     ${pk1} packets input, ${pk1 * 87} bytes, 0 no buffer`, '     Received 0 broadcasts (0 IP multicasts)', '     0 runts, 0 giants, 0 throttles ', '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored', '     0 watchdog, 0 multicast, 0 pause input', `     ${pk2} packets output, ${pk2 * 91} bytes, 0 underruns`, '     Output 0 broadcasts (0 IP multicasts)', '     0 output errors, 0 collisions, 1 interface resets', '     0 unknown protocol drops', '     0 babbles, 0 late collision, 0 deferred', '     0 lost carrier, 0 no carrier, 0 pause output', '     0 output buffer failures, 0 output buffers swapped out');
    return o.join('\n');
  }).join('\n');
}
function showVer(S) {
  const r = R_(S);
  return [`Cisco IOS XE Software, Version 17.12.04`, `Cisco IOS Software [Dublin], c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc2)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', '', 'ROM: IOS-XE ROMMON', '', `${r.host} uptime is 41 days, 7 hours, 12 minutes`, 'Uptime for this control processor is 41 days, 7 hours, 13 minutes', 'System returned to ROM by reload', 'System image file is "bootflash:packages.conf"', 'Last reload reason: Reload Command', '', 'License Level: network-advantage', 'License Type: Perpetual', 'Next reload license Level: network-advantage', '', 'cisco C8300-1N1S-4T2X (1RU) processor with 3747220K/6147K bytes of memory.', 'Processor board ID FDO2648M0QK', 'Router operating mode: Autonomous', `${Object.values(r.ifs).filter(i => !i.name.startsWith('Lo')).length} Gigabit Ethernet interfaces`, '32768K bytes of non-volatile configuration memory.', '3965112K bytes of physical memory.', '11526143K bytes of flash memory at bootflash:.', '', 'Configuration register is 0x2102'].join('\n');
}
function showRtSum(S) {
  const rb = S.L.c.rib[S.rn] || [], cnt = c => rb.filter(e => e.code === c), sub = l => l.filter(e => e.m !== classful(e.p)).length, net = l => l.length - sub(l);
  const C = rb.filter(e => e.code === 'C' || e.code === 'L'), St = cnt('S'), B = cnt('B'), r = R_(S);
  const row = (n, l) => pad(n, 16) + pad(net(l), 12) + pad(sub(l), 12) + pad(0, 12) + pad(l.length * 96, 12) + l.length * 304;
  const o = ['IP routing table name is default (0x0)', 'IP routing table maximum-paths is 32', 'Route Source    Networks    Subnets     Replicates  Overhead    Memory (bytes)', 'application     0           0           0           0           0', row('connected', C), row('static', St)];
  if (r.bgp) o.push(row('bgp ' + r.bgp.asn, B), `  External: ${B.filter(e => e.ad === 20).length} Internal: ${B.filter(e => e.ad === 200).length} Local: 0`);
  o.push(pad('internal', 16) + pad(3, 48) + 1464, pad('Total', 16) + pad(net(rb) + 3, 12) + pad(sub(rb), 12) + pad(0, 12) + pad(rb.length * 96, 12) + (rb.length * 304 + 1464));
  return o.join('\n');
}
function debugCmd(S, on) {
  const r = R_(S); if (!r.bgp && on) return '% BGP not active';
  r.dbg = on; if (on) { NS.compute(S.L); }
  return on ? 'BGP updates debugging is on for address family: IPv4 Unicast' : 'BGP updates debugging is off for address family: IPv4 Unicast';
}
function archDiff(S, a) {
  const r = R_(S), src = (a[0] || 'nvram:startup-config').toLowerCase(), dst = (a[1] || 'system:running-config').toLowerCase();
  const txt = x => /^nvram:startup/.test(x) ? r.startup || '' : /^system:running/.test(x) ? runText(r) : null;
  if (txt(src) == null || txt(dst) == null) return '%Error opening ' + (txt(src) == null ? a[0] : a[1]) + ' (No such file or directory)';
  const d = NS.cfgDiff(txt(src), txt(dst));
  return ['!Contextual Config Diffs:', ...(d.length ? d : ['!No changes were found'])].join('\n');
}
// ---------------------------------------------------------------- coloration, onglets, topologie
function classify(t) {
  if (/%BGP-5-ADJCHANGE: neighbor \S+ Up|%TRACK-6-STATE: .* -> Up|changed state to up$/.test(t)) return 'okk';
  if (/^\*\w{3}\s+\d+ [\d:.]+: %BGP-4-MAXPFX/.test(t)) return 'log';
  if (/^\*\w{3}\s+\d+ [\d:.]+: (%|BGP:)/.test(t)) return 'err';
  if (/^(% ?|%[A-Z]|\s*\^$)/.test(t)) return 'err';
  if (/^(!!!!!|\[OK\]|Success rate is [1-9])/.test(t)) return 'okk';
  if (/^(U\.U\.U|\.\.\.\.\.|Success rate is 0 )/.test(t)) return 'err';
  if (/^\s*\(simulateur\)|^NOTE : /.test(t)) return 'sys';
  if (/^\*\w{3}\s+\d+ [\d:.]+: IP: s=.*policy routed$/.test(t)) return 'okk';
  if (/^\*\w{3}\s+\d+ [\d:.]+: (BGP\(0\)|IP: s=)/.test(t)) return 'log';
  if (/Best Path Evaluation: Overall/.test(t)) return 'okk';
  if (/Best Path Evaluation: /.test(t)) return 'chg';
  if (/^ ?\+[a-z]/.test(t)) return 'dadd';
  if (/^ ?-[a-z]/.test(t)) return 'ddel';
  if (/^\s*BGP state = Established/.test(t)) return 'okk';
  if (/^\s*BGP state = /.test(t)) return 'err';
  return null;
}
function tabInfo(L, rn) {
  const r = L.R[rn];
  if (!r || !r.bgp) return { ok: !!r && Object.values(r.ifs).some(i => i.name[0] !== 'L' && NS.ifUp(i)), label: r && r.rm && Object.values(r.ifs).some(i => i.pol) ? 'PBR' : 'sans BGP' };
  const ss = Object.values(L.c.sess[rn] || {}), n = ss.filter(s => s.st === 'Established').length, t = ss.length;
  const pc = ss.some(s => s.st === 'Idle (PfxCt)');
  return { ok: n > 0 && n === t, label: `AS ${r.bgp.asn} · ${n}/${t}${pc ? ' · PfxCt' : ''}${Object.values(r.ifs).some(i => i.pol) || r.lpol ? ' · PBR' : ''}` };
}
const legend = '<span class="full">session Established</span><span class="stuck">session configurée, pas Established</span><span class="idle">lien sans session BGP</span><span class="xb-lgp">PBR : route-map appliquée en entrée</span>';
// étiquettes d'un routeur : dessous par défaut, ou à gauche / à droite (lab.side) quand un lien vertical passerait dessus
function lblNode(lab, rn, x, y, esc) {
  const side = (lab.side || {})[rn], tag = esc((lab.tag || {})[rn] || '');
  if (!side) return `<text x="${x}" y="${y + 42}" class="tnm">${rn}</text><text x="${x}" y="${y + 57}" class="trid">${tag}</text>`;
  if (side === 'a') return `<text x="${x}" y="${y - 44}" class="tnm">${rn}</text><text x="${x}" y="${y - 30}" class="trid">${tag}</text>`;
  const tx = side === 'l' ? x - 38 : x + 38, an = `style="text-anchor:${side === 'l' ? 'end' : 'start'}"`;
  return `<text x="${tx}" y="${y + 6}" class="tnm" ${an}>${rn}</text><text x="${tx}" y="${y + 21}" class="trid" ${an}>${tag}</text>`;
}
function drawTopo(svg, lab, L, sel, RT, esc) {
  const P = lab.pos; let s = '';
  for (const a of lab.ases || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="26" class="tar ${a.cls || 'a1'}"/>${a.label ? `<text x="${a.mid ? a.x + a.w / 2 : a.x + 16}" y="${a.y + 22}" class="tarl"${a.mid ? ' style="text-anchor:middle"' : ''}>${esc(a.label)}</text>` : ''}`;
  for (const [x, y, opt] of lab.links) {
    const [ra] = x.split(':'), [rb] = y.split(':'); if (!P[ra] || !P[rb]) continue; const [x1, y1] = P[ra], [x2, y2] = P[rb];
    const A = L.R[ra], B = L.R[rb];
    const conf = (A.bgp && Object.values(A.bgp.nb).some(n => { const o = owner(L, n.ip); return o && o.name === rb; })) || (B.bgp && Object.values(B.bgp.nb).some(n => { const o = owner(L, n.ip); return o && o.name === ra; }));
    const ia = A.ifs[x.split(':')[1]], ib = B.ifs[y.split(':')[1]], dn = !NS.lineUp(ia) || !NS.lineUp(ib), up = api.est(L, ra, rb);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${dn ? 'down' : up ? 'full' : conf ? 'stuck' : 'idle'}"/>`;
    if (opt === 'sw') s += `<rect x="${(x1 + x2) / 2 - 13}" y="${(y1 + y2) / 2 - 7}" width="26" height="14" rx="4" class="xb-sw"/>`;
    for (const [i, xa, ya, xb, yb] of [[ia, x1, y1, x2, y2], [ib, x2, y2, x1, y1]]) if (i && i.pol) { const d = Math.hypot(xb - xa, yb - ya), k = 44 / d; s += `<g class="xb-pol"><rect x="${xa + (xb - xa) * k - 17}" y="${ya + (yb - ya) * k - 10}" width="34" height="20" rx="10"/><text x="${xa + (xb - xa) * k}" y="${ya + (yb - ya) * k + 4}">PBR</text></g>`; }
    const ifa = A.ifs[x.split(':')[1]]; if (ifa && ifa.ip != null && opt !== 'nolbl') s += Math.abs(x1 - x2) < 20 ? `<text x="${x1 + 10}" y="${(y1 + y2) / 2 + 22}" class="tsn" style="text-anchor:start">${n2ip(netOf(ifa.ip, ifa.mask))}/${bits(ifa.mask)}</text>` : `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - (opt === 'sw' ? 16 : 10)}" class="tsn">${n2ip(netOf(ifa.ip, ifa.mask))}/${bits(ifa.mask)}</text>`;
  }
  for (const [rn, [x, y]] of Object.entries(P)) { const r = L.R[rn]; if (!r) continue; s += `<g class="tnode ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 10}" r="42" fill="transparent"/>${RT(x, y, 24, r.bgp && Object.values(L.c.sess[rn] || {}).some(z => z.st === 'Established') ? 'asbr' : '')}${lblNode(lab, rn, x, y, esc)}</g>`; }
  svg.innerHTML = s;
}

Object.assign(NS, { session, exec, prompt });
G.ENGINE = { createLab: NS.createLab, snapshot: NS.snapshot, restore: NS.restore, tick: NS.tick, session, exec, help, complete, prompt, classify, api, tabInfo, legend, drawTopo, n2ip, ip2n, isPriv };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
