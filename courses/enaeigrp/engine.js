/* Uptime — cours EIGRP pour ENARSI : interpréteur Cisco IOS XE 17.12 (modes, abréviations, « ? », erreurs) et commandes de
   configuration. Première partie : la grammaire ; seconde partie : les sorties show et debug, puis l'adaptateur G.ENGINE. */
(function (G) {
'use strict';
const X = G.NEI, { BITS, ip4, f4, ip6, f6, afOf, addr, fmt, net, pfx, parsePfx, bits, validMask, classLen, isLL, stamp, MON, normIf, longIf, isLo, mkIf, mkSet, mkInst, compute, ifUp } = X;

// ================================================================ outils
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', sub: '(config-subif)#', vrf: '(config-vrf)#', vaf: '(config-vrf-af)#', kc: '(config-keychain)#', key: '(config-keychain-key)#', eig: '(config-router)#', eaf: '(config-router-af)#', r6: '(config-rtr)#', nr: '(config-router)#', naf: '(config-router-af)#', nafi: '(config-router-af-interface)#', ntop: '(config-router-af-topology)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const R = S => S.L.R[S.rn], INV = '__INV__', INC = '% Incomplete command.', NOSIM = '% (simulateur) commande IOS XE réelle, non simulée dans ce cours';
const kw = (s, w, min = 1) => !!s && s.length >= min && w.startsWith(s.toLowerCase());
const parseIf = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, sub2: o.sub2 || null, ph: o.ph || null });
const A_ = (ph, sub, sub2) => ({ rest: 1, ph, sub, sub2 }); // sub : mots proposés ensuite ; sub2 : après un premier argument
const TO = m => S => { S.mode = m; return ''; };
const int = (s, lo, hi) => /^\d+$/.test(s || '') && +s >= lo && +s <= hi ? +s : null;
const num = (a, n, lo, hi, def, set) => { if (n) { set(def); return ''; } if (!a.length) return INC; const v = int(a[0], lo, hi); if (v == null) return INV; set(v); return ''; };
const curIf = S => R(S).ifs[S.ifn], cur = S => S.ctx.o;
const oif = S => { const o = cur(S); return o.afi[S.ctx.afi] ||= mkSet(); };       // réglages d'un af-interface
const ifs = (S, af, as) => (curIf(S).e[af + '|' + as] ||= mkSet());                // réglages d'interface d'un processus classic

const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', exit: 'Exit from the current mode', end: 'Exit from configure mode', debug: 'Debugging functions', undebug: 'Disable debugging functions', copy: 'Copy from one file to another', write: 'Write running configuration to memory', terminal: 'Set terminal line parameters',
  interface: 'Select an interface to configure', router: 'Enable a routing process', hostname: 'Set system\'s network name', ip: 'Internet Protocol commands', ipv6: 'IPv6 commands', key: 'Key management', chain: 'Key-chain management', vrf: 'VPN Routing/Forwarding instance', definition: 'VRF definition', eigrp: 'Enhanced Interior Gateway Routing Protocol (EIGRP)', neighbors: 'EIGRP neighbors', topology: 'EIGRP topology table', interfaces: 'Interface status and configuration', traffic: 'EIGRP traffic statistics', events: 'EIGRP events logged', protocols: 'Routing protocol process parameters and statistics', route: 'Routing table', logging: 'Show the contents of logging buffers', version: 'System hardware and software status', 'running-config': 'Current operating configuration', brief: 'Brief summary of status and configuration', clock: 'Display the system clock', debugging: 'State of each debugging option',
  network: 'Enable routing on an IP network', 'passive-interface': 'Suppress routing updates on an interface', variance: 'Control load balancing variance', 'maximum-paths': 'Forward packets over multiple paths', metric: 'Modify metrics and parameters for advertisement', weights: 'Modify metric coefficients', 'rib-scale': 'Modify scaling of the metric for the RIB', distance: 'Define an administrative distance', redistribute: 'Redistribute information from another routing protocol', 'auto-summary': 'Enable automatic network number summarization', timers: 'Adjust routing timers', neighbor: 'Specify a neighbor router', shutdown: 'Shutdown', 'address-family': 'Enter Address Family command mode', 'exit-address-family': 'Exit Address Family configuration mode', 'af-interface': 'Enter Address Family interface configuration', 'exit-af-interface': 'Exit from Address Family interface configuration mode', 'exit-af-topology': 'Exit from Address Family topology configuration mode', 'traffic-share': 'How to compute traffic share over alternate paths',
  'hello-interval': 'Configures hello interval', 'hold-time': 'Configures hold time', 'split-horizon': 'Perform split horizon', 'next-hop-self': 'Configures EIGRP next-hop-self', authentication: 'authentication subcommands', mode: 'mode', 'key-chain': 'key-chain', 'summary-address': 'Perform address summarization', 'bandwidth-percent': 'Set percentage of bandwidth percentage limit',
  address: 'Set the IP address of an interface', bandwidth: 'Set bandwidth informational parameter', delay: 'Specify interface throughput delay', description: 'Interface specific description', forwarding: 'Configure forwarding table', encapsulation: 'Set encapsulation type for an interface', 'unicast-routing': 'Enable unicast routing', 'key-string': 'Set key string', 'accept-lifetime': 'Set accept lifetime of key', 'send-lifetime': 'Set send lifetime of key', 'cryptographic-algorithm': 'Set cryptographic authentication algorithm', rd: 'Specify Route Distinguisher', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', packets: 'EIGRP packets', all: 'Enable or disable all debugging', 'router-id': 'router id for this EIGRP process', stub: 'Set EIGRP-IPv4 as stubbed router', 'log-neighbor-changes': 'Enable/Disable EIGRP-IPv4 neighbor logging', 'upgrade-cli': 'Convert the EIGRP configuration to named mode',
};

// ================================================================ configuration : processus
const alive = S => { const r = R(S); switch (S.mode) {
  case 'if': case 'sub': return !!curIf(S); case 'eig': case 'nr': case 'r6': return r.ep.includes(S.ctx.ep); case 'eaf': case 'naf': case 'nafi': case 'ntop': return r.eig.includes(S.ctx.o);
  case 'vrf': case 'vaf': return !!r.vrfs[S.ctx.vrf]; case 'kc': return !!r.kc[S.ctx.kc]; case 'key': return !!(r.kc[S.ctx.kc] && r.kc[S.ctx.kc][S.ctx.key]); default: return true; } };
function routerEigrp(S, a, n) {
  if (!a.length) return INC; const r = R(S), id = a[0], classic = /^\d+$/.test(id); if (classic && int(id, 1, 65535) == null) return INV; const style = classic ? 'classic' : 'named';
  let ep = r.ep.find(e => e.af !== 6 && e.id === id);
  if (n) { if (ep) { r.ep = r.ep.filter(e => e !== ep); r.eig = r.eig.filter(o => !(o.style === style && o.id === id && !(classic && o.af === 6))); } return ''; }
  if (!ep) {
    if (classic && r.eig.some(o => o.style === 'named' && o.as === +id && o.af === 4 && !o.vrf)) return `% (simulateur) l'AS ${id} est déjà porté par un processus named sur ce routeur`;
    ep = { id, style, af: classic ? 4 : 0 }; r.ep.push(ep); if (classic) r.eig.push(mkInst('classic', id, +id, 4));
  }
  S.ctx = { ep, o: classic ? r.eig.find(o => o.style === 'classic' && o.id === id && o.af === 4 && !o.vrf) : null }; S.mode = classic ? 'eig' : 'nr'; return '';
}
function router6(S, a, n) {
  const as = int(a[0], 1, 65535), r = R(S); if (as == null) return a.length ? INV : INC; if (!r.v6r) return '%IPv6 routing not enabled';
  let ep = r.ep.find(e => e.af === 6 && e.id === a[0]);
  if (n) { r.ep = r.ep.filter(e => e !== ep); r.eig = r.eig.filter(o => !(o.style === 'classic' && o.af === 6 && o.as === as)); return ''; }
  if (!ep) { ep = { id: a[0], style: 'classic', af: 6 }; r.ep.push(ep); r.eig.push(mkInst('classic', a[0], as, 6)); }
  S.ctx = { ep, o: r.eig.find(o => o.style === 'classic' && o.af === 6 && o.as === as) }; S.mode = 'r6'; return '';
}
const DEFAF = a => { let j = 0, vrf = '', as = null; if (kw(a[j], 'unicast')) j++; if (kw(a[j], 'vrf')) { if (!a[j + 1]) return INC; vrf = a[j + 1]; j += 2; } if (kw(a[j], 'autonomous-system')) { as = int(a[j + 1], 1, 65535); if (as == null) return a[j + 1] ? INV : INC; j += 2; } return a[j] ? INV : { vrf, as }; };
function classicAf(S, a, n) { // address-family ipv4 vrf X [autonomous-system N] dans router eigrp <AS>
  const q = DEFAF(a), r = R(S), id = S.ctx.ep.id; if (typeof q === 'string') return q; if (!q.vrf) return a.length ? INV : INC; if (!r.vrfs[q.vrf]) return `% VRF ${q.vrf} does not exist or does not have a RD.`;
  let o = r.eig.find(z => z.style === 'classic' && z.id === id && z.vrf === q.vrf); if (n) { r.eig = r.eig.filter(z => z !== o); return ''; }
  if (!o) r.eig.push(o = mkInst('classic', id, null, 4, q.vrf)); if (q.as != null) o.as = q.as; S.ctx.o = o; S.mode = 'eaf'; return '';
}
const namedAf = af => (S, a, n) => {
  const q = DEFAF(a), r = R(S), id = S.ctx.ep.id; if (typeof q === 'string') return q; if (q.as == null) return INC; if (q.vrf && !r.vrfs[q.vrf]) return `% VRF ${q.vrf} does not exist or does not have a RD.`;
  let o = r.eig.find(z => z.style === 'named' && z.id === id && z.af === af && z.vrf === q.vrf && z.as === q.as); if (n) { r.eig = r.eig.filter(z => z !== o); return ''; }
  if (!o) { if (r.eig.some(z => z.af === af && z.vrf === q.vrf && z.as === q.as)) return `% (simulateur) l'AS ${q.as} est déjà porté par un autre processus de ce routeur`; r.eig.push(o = mkInst('named', id, q.as, af, q.vrf)); }
  S.ctx.o = o; S.mode = 'naf'; return '';
};
function network(S, a, n) {
  const o = cur(S), ip = ip4(a[0]); if (o.af === 6) return INV; if (ip == null) return a.length ? INV : INC;
  const cl = a[1] == null; let wc = cl ? (~X.len2mask(classLen(ip))) >>> 0 : ip4(a[1]); if (wc == null) return INV;
  if (wc && validMask(wc) && !validMask(~wc >>> 0)) wc = ~wc >>> 0; // IOS accepte un masque et l'inverse
  const nip = (ip & ~wc) >>> 0, had = o.nets.length; o.nets = o.nets.filter(x => !(x.ip === nip && x.wc === wc)); if (n) return o.nets.length === had ? '%Network not found' : ''; o.nets.push({ ip: nip, wc, cl }); return '';
}
function passive(S, a, n) {
  const o = cur(S); if (kw(a[0], 'default')) { o.pasDef = !n; o.pas.clear(); o.npas.clear(); return ''; } const p = parseIf(a); if (!p) return a.length ? INV : INC; if (!R(S).ifs[p.ifn]) return INV;
  if (o.pasDef) { if (n) o.npas.add(p.ifn); else o.npas.delete(p.ifn); } else if (n) o.pas.delete(p.ifn); else o.pas.add(p.ifn); return '';
}
const STUBS = [['connected', 'Do advertise connected routes'], ['receive-only', 'Set receive only neighbor'], ['redistributed', 'Do advertise redistributed routes'], ['static', 'Do advertise static routes'], ['summary', 'Do advertise summary routes']];
function stub(S, a, n) {
  const o = cur(S); if (n) { o.stub = null; return ''; } if (!a.length) { o.stub = { connected: true, summary: true }; return ''; }
  const s = {}; for (const w of a) { const k = STUBS.map(x => x[0]).find(z => kw(w, z, z[0] === 'r' ? 3 : 1)); if (!k) return INV; s[k] = true; } if (s['receive-only'] && a.length > 1) return INV; o.stub = s; return '';
}
const redist = (S, a, n) => { const o = cur(S), k = ['static', 'connected'].find(z => kw(a[0], z)); if (!k) return a.length ? (/^(ospf|bgp|rip|eigrp|isis)$/i.test(a[0]) ? NOSIM + ' (voir le cours sur la redistribution)' : INV) : INC; if (n) delete o.redist[k]; else o.redist[k] = true; return ''; };
function weights(S, a, n) { const o = cur(S); if (n) { o.k = [1, 0, 1, 0, 0]; return ''; } const v = a.map(Number); if (v.length < 6) return INC; if (v[0] !== 0 || v.some(z => !(Number.isInteger(z) && z >= 0 && z <= 255))) return INV; o.k = v.slice(1, 6); return ''; }
function dist(S, a, n) { const o = cur(S); if (n) { o.adInt = 90; o.adExt = 170; return ''; } if (a.length < 2) return INC; const i = int(a[0], 1, 255), x = int(a[1], 1, 255); if (i == null || x == null) return INV; o.adInt = i; o.adExt = x; return ''; }
function neighborCmd(S, a, n) { const o = cur(S), v = addr(o.af, a[0]), p = parseIf(a.slice(1)); if (v == null) return a.length ? INV : INC; if (!p) return a[1] ? INV : INC; const ip = fmt(o.af, v); o.nbrs = o.nbrs.filter(z => !(z.ip === ip && z.ifn === p.ifn)); if (!n) o.nbrs.push({ ip, ifn: p.ifn }); return ''; }
function rid(S, a, n) { const o = cur(S); if (n) { o.rid = o.arid = null; return ''; } const v = ip4(a[0]); if (v == null) return a.length ? INV : INC; if (!v) return INV; o.rid = o.arid = f4(v); return ''; }
function upgrade(S, a) { // eigrp upgrade-cli NOM : conversion du processus classic, table globale et VRF comprises
  const name = a[0], r = R(S), ep = S.ctx.ep; if (!name) return INC; if (/^\d/.test(name)) return INV;
  return { ask: `Configuration will be converted from router eigrp ${ep.id} to router eigrp ${name}.\nAre you sure you want to proceed? ? [yes/no]: `, then: ans => {
    if (!/^y(es)?$/i.test(ans)) return ''; if (r.ep.some(e => e.id === name)) return `% (simulateur) le processus ${name} existe déjà`;
    for (const o of r.eig.filter(z => z.style === 'classic' && z.id === ep.id && z.af === 4)) {
      for (const i of Object.values(r.ifs)) { const k = '4|' + o.as; if (i.vrf === o.vrf && i.e[k]) { o.afi[i.name] = i.e[k]; delete i.e[k]; } }
      const p = (x, v) => { (o.afi[x] ||= mkSet()).pas = v; }; if (o.pasDef) { p('default', true); o.npas.forEach(x => p(x, false)); } else o.pas.forEach(x => p(x, true));
      o.pasDef = false; o.pas.clear(); o.npas.clear(); o.style = 'named'; o.id = name;
    }
    r.eig = r.eig.filter(o => !(o.id === name && o.as == null)); ep.style = 'named'; ep.id = name; ep.af = 0; S.mode = 'conf'; return '';
  } };
}
// ---------------------------------------------------------------- réglages d'interface : mêmes gestes, deux endroits
const SETS = {
  hello: (s, a, n) => num(a, n, 1, 65535, null, v => { s.hello = v; }), hold: (s, a, n) => num(a, n, 1, 65535, null, v => { s.hold = v; }),
  sh: (s, a, n) => { s.sh = n ? false : null; return ''; }, nhs: (s, a, n) => { s.nhs = n ? false : null; return ''; },
  chain: (s, a, n) => { if (n) { s.chain = null; return ''; } if (!a[0]) return INC; s.chain = a[0]; return ''; },
  md5: (s, a, n) => { if (n) { s.mode = s.pwd = null; return ''; } if (!a[0]) return INC; if (!kw(a[0], 'md5')) return INV; s.mode = 'md5'; s.pwd = null; return ''; },
  mode: (s, a, n) => { if (n) { s.mode = s.pwd = null; return ''; } if (!a[0]) return INC; if (kw(a[0], 'md5')) { s.mode = 'md5'; s.pwd = null; return ''; } if (!kw(a[0], 'hmac-sha-256')) return INV; let p = a.slice(1); if (/^[07]$/.test(p[0]) && p[1]) p = p.slice(1); if (!p[0]) return INC; s.mode = 'sha'; s.pwd = p[0]; return ''; },
  sum: af => (s, a, n) => {
    let q; if (af === 6 || /\//.test(a[0] || '')) { q = parsePfx(a[0]); if (!q || q.af !== af) return a.length ? INV : INC; } else { const ip = ip4(a[0]), m = ip4(a[1]); if (a.length < 2) return INC; if (ip == null || m == null || !validMask(m)) return INV; q = { n: net(4, BigInt(ip), bits(m)), l: bits(m) }; }
    const p = fmt(af, q.n); s.sum = s.sum.filter(z => !(z.p === p && z.l === q.l)); if (!n) s.sum.push({ p, l: q.l }); return '';
  },
};
const byAs = (af, f) => (S, a, n) => { const as = int(a[0], 1, 65535); if (as == null) return a.length ? INV : INC; return f(ifs(S, af, as), a.slice(1), n); };
const byAf = f => (S, a, n) => f(oif(S), a, n);
function cfgAddr(S, a, n) {
  const i = curIf(S), r = R(S); if (n) { i.ip = i.len = null; return ''; } const ip = ip4(a[0]), m = ip4(a[1]); if (ip == null || m == null || !validMask(m)) return a.length < 2 ? INC : INV; const l = bits(m), nn = BigInt(ip);
  if (l < 31 && (net(4, nn, l) === nn || (ip | ~m) >>> 0 === ip)) return `Bad mask /${l} for address ${a[0]}`;
  for (const o of Object.values(r.ifs)) if (o !== i && o.ip && o.vrf === i.vrf) { const k = Math.min(o.len, l); if (net(4, addr(4, o.ip), k) === net(4, nn, k)) return `% ${pfx(4, nn, l).split('/')[0]} overlaps with ${longIf(o.name)}`; }
  i.ip = f4(ip); i.len = l; return '';
}
function cfgAddr6(S, a, n) {
  const i = curIf(S); if (n && !a.length) { i.v6 = []; i.ll = null; return ''; } if (!a.length) return INC;
  if (kw(a[1], 'link-local')) { const v = ip6(a[0]); if (v == null || !isLL(v)) return INV; i.ll = n ? null : f6(v); return ''; }
  const p = parsePfx(a[0]); if (!p || p.af !== 6) return INV; if (kw(a[1], 'eui-64')) p.host = p.n | (X.llAddr(S.rn, { ...i, ll: null }) & ((1n << 64n) - 1n)); const t = f6(p.host) + '/' + p.l; i.v6 = i.v6.filter(x => x !== t); if (!n) i.v6.push(t); return '';
}
function shut(S, a, n) {
  const i = curIf(S), r = R(S), was = i.shut; i.shut = !n; if (was === i.shut) return '';
  if (i.shut) return `${stamp()}%LINK-5-CHANGED: Interface ${longIf(i.name)}, changed state to administratively down\n${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(i.name)}, changed state to down`;
  return `${stamp()}%LINK-3-UPDOWN: Interface ${longIf(i.name)}, changed state to up` + (ifUp(S.L, r, i) ? `\n${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(i.name)}, changed state to up` : '');
}
function enterIf(S, a, n) {
  const p = parseIf(a), r = R(S); if (!p) return a.length ? INV : INC; const f = p.ifn;
  if (n) { if (isLo(f) && r.ifs[f]) { delete r.ifs[f]; return ''; } return INV; }
  let o = ''; if (!r.ifs[f]) { if (!isLo(f)) return f.includes('.') ? '% (simulateur) seules les sous-interfaces déjà présentes sont câblées' : INV; r.ifs[f] = mkIf(f); o = `${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(f)}, changed state to up`; }
  S.mode = f.includes('.') ? 'sub' : 'if'; S.ifn = f; return o;
}
function ifVrf(S, a, n) {
  const i = curIf(S), r = R(S); if (!n && !a[0]) return INC; if (!n && !r.vrfs[a[0]]) return `% VRF ${a[0]} not configured.`; const v = n ? '' : a[0], old = i.vrf; if (v === old) return '';
  i.vrf = v; const out = []; if (i.ip) out.push(`% Interface ${longIf(i.name)} IPv4 disabled and address(es) removed due to ${v ? 'enabling' : 'disabling'} VRF ${v || old}`); if (i.v6.length) out.push(`% Interface ${longIf(i.name)} IPv6 disabled and address(es) removed due to ${v ? 'enabling' : 'disabling'} VRF ${v || old}`); i.ip = i.len = null; i.v6 = []; return out.join('\n');
}
function vrfDef(S, a, n) { const r = R(S), v = a[0]; if (!v) return INC; if (n) { delete r.vrfs[v]; for (const i of Object.values(r.ifs)) if (i.vrf === v) { i.vrf = ''; i.ip = i.len = null; i.v6 = []; } r.eig = r.eig.filter(o => o.vrf !== v); r.statics = r.statics.filter(s => s.vrf !== v); return ''; } r.vrfs[v] ||= { rd: null, a4: false, a6: false }; S.ctx = { vrf: v }; S.mode = 'vrf'; return ''; }
const ipRoute = af => (S, a, n) => {
  const r = R(S); let vrf = ''; if (kw(a[0], 'vrf', 3)) { vrf = a[1]; if (!r.vrfs[vrf]) return `% VRF ${vrf} not configured.`; a = a.slice(2); } let p, l;
  if (af === 6) { const q = parsePfx(a[0]); if (!q || q.af !== 6) return a.length ? INV : INC; p = f6(q.n); l = q.l; a = a.slice(1); } else { const x = ip4(a[0]), m = ip4(a[1]); if (a.length < 2) return INC; if (x == null || m == null || !validMask(m)) return INV; l = bits(m); p = fmt(4, net(4, BigInt(x), l)); a = a.slice(2); }
  let ifn = null, nh = null, ad = 1; if (/^null\s*0$/i.test(a[0] || '')) { ifn = 'Null0'; a = a.slice(1); } else { const q = parseIf(a); if (q) { if (!r.ifs[q.ifn]) return INV; ifn = q.ifn; a = a.slice(q.used); } } if (a[0] && addr(af, a[0]) != null) { nh = fmt(af, addr(af, a[0])); a = a.slice(1); } if (a[0]) { ad = int(a[0], 1, 255); if (ad == null) return INV; }
  if (n) { const k = r.statics.length; r.statics = r.statics.filter(s => !(s.af === af && s.vrf === vrf && s.p === p && s.l === l && (!nh || s.nh === nh) && (!ifn || s.ifn === ifn))); return k === r.statics.length ? '%No matching route to delete' : ''; } if (!ifn && !nh) return INC;
  r.statics = r.statics.filter(s => !(s.af === af && s.vrf === vrf && s.p === p && s.l === l && s.nh === nh && s.ifn === ifn)); r.statics.push({ af, vrf, p, l, ifn, nh, ad }); return '';
};
// ---------------------------------------------------------------- key chain
const KEY = S => R(S).kc[S.ctx.kc][S.ctx.key];
function keyString(S, a, n) { if (n) { KEY(S).str = null; return ''; } const m = /^\s*key-s\S*\s(.*)$/i.exec(S.raw); let t = m ? m[1].replace(/^\s+/, '').replace(/^0 /, '') : ''; if (!t.trim()) return INC; KEY(S).str = t; return ''; } // comme IOS, les espaces finales font partie de la clé
function parseTime(a) { const m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(a[0] || ''); if (!m) return null; let mi = a[1], d = a[2]; if (/^\d+$/.test(mi || '')) [mi, d] = [d, mi]; const k = MON.findIndex(x => (mi || '').length >= 3 && x.toLowerCase() === mi.slice(0, 3).toLowerCase()), y = +a[3]; if (k < 0 || int(d, 1, 31) == null || !(y >= 1993 && y <= 2035)) return null; return new Date(y, k, +d, +m[1], +m[2], +m[3]).getTime(); }
const life = f => (S, a, n) => { if (n) { KEY(S)[f] = null; return ''; } if (kw(a[0], 'local')) a = a.slice(1); if (a.length < 5) return INC; const from = parseTime(a); if (from == null) return INV; let to; if (kw(a[4], 'infinite')) to = null; else if (kw(a[4], 'duration')) { const d = int(a[5], 1, 2147483646); if (d == null) return a[5] ? INV : INC; to = from + d * 1000; } else { to = parseTime(a.slice(4)); if (to == null) return a.length < 8 ? INC : INV; } KEY(S)[f] = { from, to }; return ''; };

// ================================================================ table des commandes
const CMD = {}, LINE = 'LINE', W1 = 'WORD', AS = '<1-65535>  Autonomous System';
const CORE = [ // communes aux processus classic et aux familles d'adresses
  C_('eigrp router-id', rid, A_('A.B.C.D')), C_('eigrp stub', stub, A_(null, STUBS)), C_('eigrp log-neighbor-changes', () => ''), C_('eigrp log-neighbor-warnings', () => '', A_()),
  C_('network', network, A_('A.B.C.D [A.B.C.D wildcard]')), C_('metric weights', weights, A_('0 K1 K2 K3 K4 K5')), C_('neighbor', neighborCmd, A_('A.B.C.D <interface>')), C_('shutdown', (S, a, n) => { cur(S).shut = !n; return ''; }),
];
const TOPO = [ // en classic, au niveau du processus ; en named, dans topology base
  C_('variance', (S, a, n) => num(a, n, 1, 128, 1, v => { cur(S).variance = v; }), A_('<1-128>  Metric variance multiplier')), C_('maximum-paths', (S, a, n) => num(a, n, 1, 32, 4, v => { cur(S).maxPaths = v; }), A_('<1-32>  Number of paths')),
  C_('distance eigrp', dist, A_('<1-255> <1-255>  internal, external')), C_('redistribute', redist, A_(null, [['static', 'Static routes'], ['connected', 'Connected']])), C_('auto-summary', (S, a, n) => { cur(S).auto = !n; return ''; }),
  C_('timers active-time', (S, a, n) => { if (kw(a[0], 'disabled')) { cur(S).act = 0; return ''; } return num(a, n, 1, 65535, 3, v => { cur(S).act = v; }); }, A_('<1-65535>  EIGRP active-state time limit in minutes', [['disabled', 'disable EIGRP time limit for active state']])), C_('metric maximum-hops', (S, a, n) => num(a, n, 1, 255, 100, v => { cur(S).hops = v; }), A_('<1-255>  Hop count')),
  C_('traffic-share', (S, a, n) => { if (n || kw(a[0], 'balanced')) { cur(S).share = 'balanced'; return ''; } if (!kw(a[0], 'min')) return a.length ? INV : INC; cur(S).share = 'min'; return ''; }, A_(null, [['balanced', 'Share inversely proportional to metric'], ['min', 'All traffic shared among min metric paths']])),
  ...['distribute-list', 'offset-list', 'default-metric', 'default-information'].map(w => C_(w, () => NOSIM, A_())),
];
const OUT = m => [C_('exit', TO(m)), C_('end', TO('priv'))];
CMD.eig = [...CORE, ...TOPO, C_('passive-interface', passive, A_('<interface>', [['default', 'Suppress routing updates on all interfaces']])), C_('address-family ipv4', classicAf, A_(null, [['vrf', 'Specify parameters for a VPN Routing/Forwarding instance'], ['unicast', 'Address Family Modifier']])), C_('eigrp upgrade-cli', upgrade, A_(W1)), ...OUT('conf')];
CMD.eaf = [...CORE, ...TOPO, C_('passive-interface', passive, A_('<interface>', [['default', 'Suppress routing updates on all interfaces']])), C_('autonomous-system', (S, a, n) => num(a, n, 1, 65535, null, v => { cur(S).as = v; }), A_(AS)), C_('exit-address-family', TO('eig')), ...OUT('eig')];
CMD.r6 = [...CORE.filter(c => c.w[0] !== 'network'), ...TOPO.filter(c => c.w[0] !== 'auto-summary'), C_('passive-interface', passive, A_('<interface>', [['default', 'Suppress routing updates on all interfaces']])), ...OUT('conf')];
CMD.nr = [C_('address-family ipv4', namedAf(4), A_(null, [['unicast', 'Address Family Modifier'], ['vrf', 'Specify a specific virtual routing/forwarding instance'], ['autonomous-system', 'Specify Address-Family Autonomous System Number']])), C_('address-family ipv6', namedAf(6), A_(null, [['unicast', 'Address Family Modifier'], ['vrf', 'Specify a specific virtual routing/forwarding instance'], ['autonomous-system', 'Specify Address-Family Autonomous System Number']])), C_('shutdown', (S, a, n) => { for (const o of R(S).eig) if (o.style === 'named' && o.id === S.ctx.ep.id) o.shut = !n; return ''; }), ...OUT('conf')];
CMD.naf = [...CORE, C_('metric rib-scale', (S, a, n) => num(a, n, 1, 255, 128, v => { cur(S).rs = v; }), A_('<1-255>  Rib scale value')),
  C_('af-interface', (S, a, n) => { const o = cur(S), p = kw(a[0], 'default') ? { ifn: 'default' } : parseIf(a); if (!p) return a.length ? INV : INC; if (p.ifn !== 'default' && !R(S).ifs[p.ifn]) return INV; if (n) { delete o.afi[p.ifn]; return ''; } S.ctx.afi = p.ifn; oif(S); S.mode = 'nafi'; return ''; }, A_('<interface>', [['default', 'Apply to all interfaces in this address-family']])),
  C_('topology base', TO('ntop')), C_('maximum-prefix', () => NOSIM, A_()), C_('exit-address-family', TO('nr')), ...OUT('nr')];
CMD.ntop = [...TOPO, C_('exit-af-topology', TO('naf')), ...OUT('naf')];
CMD.nafi = [C_('hello-interval', byAf(SETS.hello), A_('<1-65535>  Seconds between hello transmissions')), C_('hold-time', byAf(SETS.hold), A_('<1-65535>  Seconds before neighbor is considered down')), C_('split-horizon', byAf(SETS.sh)), C_('next-hop-self', byAf(SETS.nhs)),
  C_('passive-interface', byAf((s, a, n) => { s.pas = !n; return ''; })), C_('shutdown', byAf((s, a, n) => { s.shut = !n; return ''; })), C_('authentication mode', byAf(SETS.mode), A_(null, [['hmac-sha-256', 'HMAC-SHA-256 Authentication'], ['md5', 'Keyed message digest']])), C_('authentication key-chain', byAf(SETS.chain), A_('WORD  name of key-chain')),
  C_('summary-address', (S, a, n) => SETS.sum(cur(S).af)(oif(S), a, n), A_('A.B.C.D A.B.C.D | X:X:X:X::X/<0-128>')), C_('bandwidth-percent', () => NOSIM, A_('<1-999999>')), C_('bfd', () => NOSIM + ' (voir le cours PBR, VRF-Lite et BFD)', A_()), C_('exit-af-interface', TO('naf')), ...OUT('naf')];
CMD.if = [
  C_('ip address', cfgAddr, A_('A.B.C.D A.B.C.D')), C_('ipv6 address', cfgAddr6, A_('X:X:X:X::X/<0-128> | X:X:X:X::X link-local')), C_('ipv6 enable', (S, a, n) => { curIf(S).v6en = !n; return ''; }), C_('shutdown', shut), C_('description', (S, a, n) => { curIf(S).desc = n ? '' : a.join(' '); return ''; }, A_(LINE)), C_('vrf forwarding', ifVrf, A_(W1)),
  C_('bandwidth', (S, a, n) => num(a, n, 1, 100000000, null, v => { curIf(S).bw = v; }), A_('<1-100000000>  Bandwidth in kilobits')), C_('delay', (S, a, n) => num(a, n, 1, 16777215, null, v => { curIf(S).dly = v; }), A_('<1-16777215>  Throughput delay (tens of microseconds)')), C_('negotiation auto', () => ''),
  ...[[4, 'ip'], [6, 'ipv6']].flatMap(([af, w]) => [C_(w + ' hello-interval eigrp', byAs(af, SETS.hello), A_(AS)), C_(w + ' hold-time eigrp', byAs(af, SETS.hold), A_(AS)), C_(w + ' split-horizon eigrp', byAs(af, SETS.sh), A_(AS)), C_(w + ' next-hop-self eigrp', byAs(af, SETS.nhs), A_(AS)), C_(w + ' authentication mode eigrp', byAs(af, SETS.md5), A_(AS, null, [['md5', 'Keyed message digest']])), C_(w + ' authentication key-chain eigrp', byAs(af, SETS.chain), A_(AS)), C_(w + ' summary-address eigrp', byAs(af, SETS.sum(af)), A_(AS)), C_(w + ' bandwidth-percent eigrp', () => NOSIM, A_(AS))]),
  C_('ipv6 eigrp', (S, a, n) => { const as = int(a[0], 1, 65535), i = curIf(S); if (as == null) return a.length ? INV : INC; i.e6 = i.e6.filter(x => x !== as); if (!n) i.e6.push(as); return ''; }, A_(AS)),
  ...OUT('conf'),
];
CMD.sub = [...CMD.if, C_('encapsulation dot1q', (S, a, n) => num(a, n, 1, 4094, null, v => { curIf(S).tag = v; }), A_('<1-4094>  IEEE 802.1Q VLAN ID'))];
CMD.vrf = [C_('rd', (S, a, n) => { if (!n && !a[0]) return INC; if (!n && !/^\S+:\d+$/.test(a[0])) return INV; R(S).vrfs[S.ctx.vrf].rd = n ? null : a[0]; return ''; }, A_('ASN:nn or IP-address:nn')), C_('address-family ipv4', (S, a, n) => { R(S).vrfs[S.ctx.vrf].a4 = !n; if (!n) S.mode = 'vaf'; return ''; }), C_('address-family ipv6', (S, a, n) => { R(S).vrfs[S.ctx.vrf].a6 = !n; if (!n) S.mode = 'vaf'; return ''; }), ...OUT('conf')];
CMD.vaf = [C_('exit-address-family', TO('vrf')), ...OUT('vrf')];
CMD.kc = [C_('key', (S, a, n) => { const k = int(a[0], 0, 2147483647), c = R(S).kc[S.ctx.kc]; if (k == null) return a.length ? INV : INC; if (n) { delete c[k]; return ''; } c[k] ||= { str: null, acc: null, snd: null }; S.ctx.key = k; S.mode = 'key'; return ''; }, A_('<0-2147483647>  Key identifier')), ...OUT('conf')];
CMD.key = [C_('key-string', keyString, A_('LINE  The user specified password')), C_('accept-lifetime', life('acc'), A_('hh:mm:ss  Time to start', [['local', 'Specify time in local timezone']])), C_('send-lifetime', life('snd'), A_('hh:mm:ss  Time to start', [['local', 'Specify time in local timezone']])), C_('cryptographic-algorithm', () => NOSIM, A_()), C_('key', (S, a, n) => CMD.kc[0].f(S, a, n), A_('<0-2147483647>')), ...OUT('kc')];
CMD.conf = [
  C_('hostname', (S, a, n) => { if (!n && !a[0]) return INC; R(S).host = n ? R(S).name : a[0]; return ''; }, A_(W1)), C_('interface', enterIf, A_('<interface>')), C_('router eigrp', routerEigrp, A_('<1-65535> | WORD  EIGRP Virtual-Instance Name')), C_('ipv6 router eigrp', router6, A_(AS)),
  C_('ipv6 unicast-routing', (S, a, n) => { const r = R(S); r.v6r = !n; if (n) { r.ep = r.ep.filter(e => e.af !== 6); r.eig = r.eig.filter(o => !(o.style === 'classic' && o.af === 6)); } return ''; }), C_('ip routing', () => ''), C_('vrf definition', vrfDef, A_(W1)),
  C_('key chain', (S, a, n) => { const r = R(S); if (!a[0]) return INC; if (n) { delete r.kc[a[0]]; return ''; } r.kc[a[0]] ||= {}; S.ctx = { kc: a[0] }; S.mode = 'kc'; return ''; }, A_('WORD  Key-chain name')), C_('ip route', ipRoute(4), A_('A.B.C.D A.B.C.D A.B.C.D | <interface>')), C_('ipv6 route', ipRoute(6), A_('X:X:X:X::X/<0-128> X:X:X:X::X')),
  ...['router ospf', 'router bgp', 'access-list', 'ip access-list', 'ip prefix-list', 'route-map', 'logging', 'service', 'ip http', 'aaa', 'line', 'snmp-server'].map(w => C_(w, () => NOSIM, A_())), C_('end', TO('priv')), C_('exit', TO('priv')),
];

// ================================================================ interpréteur
const prompt = S => R(S).host + MODES[S.mode];
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
// comme IOS, un mot tapé en entier l'emporte sur les mots plus longs qui commencent pareil (ip contre ipv6)
function narrow(list, lt) {
  for (let i = 0; i < lt.length; i++) { const hit = list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))); if (hit.some(c => c.w[i] === lt[i])) list = list.filter(c => c.w.length <= i || c.w[i] === lt[i] || !hit.includes(c)); }
  return list;
}
function resolve(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); list = narrow(list, lt); let best = null;
  for (const c of list) { const w = c.w; let i = 0; for (; i < w.length && i < lt.length; i++) if (!w[i].startsWith(lt[i])) break; if (i === w.length && (!best || w.length > best.w.length)) best = c; }
  if (best) {
    for (let i = 0; i < best.w.length; i++) {
      if (best.w[i] === lt[i]) continue; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i])); if (alts.size > 1) return { err: 'amb' };
    }
    if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length }; return { c: best, args: toks.slice(best.w.length) };
  }
  let maxI = 0, partial = false; for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) { const i = lt.length - 1, alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))).map(c => c.w[i])); return { err: alts.size > 1 && !alts.has(lt[i]) ? 'amb' : 'inc' }; }
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos, pr) {
  const toks = tokenize(line); let idx = 0, from = 0; for (let i = 0; i < toks.length; i++) { const j = line.indexOf(toks[i], from); if (i === pos) { idx = j; break; } from = j + toks[i].length; idx = from + 1; }
  return ' '.repeat(pr.length + idx) + '^\n% Invalid input detected at \'^\' marker.';
}
function applyPipes(text, pipes) {
  let lines = text.split('\n');
  for (const p of pipes) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); let re; try { re = new RegExp(p.trim().replace(/^\S+\s*/, '').trim()); } catch (e) { return '% Failed to compile regular expression.'; }
    if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l)); else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l)); else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); }
    else if ('section'.startsWith(k)) { const out = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l) && l !== '!'; if (on) out.push(l); } lines = out; } else return '% Invalid input detected at \'^\' marker.';
  }
  return lines.join('\n');
}
function exec(S, line) {
  const L = S.L; line = String(line);
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()) || ''; if (!L.quiet) compute(L); return { out: o }; }
  const secret = /^\s*(key-s|auth\S* mode)/i.test(line), [cmd, ...pipes] = secret ? [line] : line.split('|'); let toks = tokenize(cmd); if (!toks.length || toks[0][0] === '!') return { out: '' };
  const mode = S.mode, pr = prompt(S); S.raw = cmd;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) { S.mode = 'priv'; const r = exec(S, toks.slice(1).join(' ') + (pipes.length ? '|' + pipes.join('|') : '')); if (S.mode === 'priv') S.mode = mode; return r; }
  if (/^\^z$/i.test(toks[0])) { if (isCfg(mode)) S.mode = 'priv'; return { out: '' }; }
  let neg = false; if (toks[0].toLowerCase() === 'no') { if (isCfg(mode)) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: INC }; } else if (kw(toks[1], 'debug', 3)) toks = ['undebug', ...toks.slice(2)]; }
  if (S.mode === mode && !alive(S)) { S.mode = 'conf'; return exec(S, line); }
  let res = resolve(CMD[mode], toks); const w0 = toks[0].toLowerCase();
  // depuis un sous-mode, une commande globale est acceptée
  if (isCfg(mode) && mode !== 'conf' && (!res.c || res.c.w[0] !== w0)) { const r2 = resolve(CMD.conf, toks); if (r2.c && (!res.c || (r2.c.w[0] === w0 && r2.c.w.length > 1))) { S.mode = 'conf'; res = r2; } }
  if (/^k(c|ey)$/.test(mode) && w0 === 'key' && /^ch/i.test(toks[1] || '')) { S.mode = 'conf'; res = resolve(CMD.conf, toks); } // « key chain » est global, « key 1 » ne l'est pas
  if (!res.c) return { out: res.err === 'amb' ? `% Ambiguous command:  "${line.trim()}"` : res.err === 'inc' ? INC : caret(S, cmd, res.pos + (neg ? 1 : 0), pr) };
  let o = res.c.f(S, res.args, neg), ask = null;
  if (o && typeof o === 'object' && !Array.isArray(o)) { ask = o.ask; S.pending = o.then; o = ''; }
  if (o === INV) { o = caret(S, cmd, toks.length - 1 + (neg ? 1 : 0), pr); S.mode = mode; } if (Array.isArray(o)) o = o.join('\n'); o = o || '';
  if (pipes.length && o) o = applyPipes(o, pipes); if (isCfg(mode) && !L.quiet) compute(L); return { out: o, ask };
}
function words(S, line) {
  const ends = /\s$/.test(line) || line === ''; let toks = tokenize(line), list = CMD[S.mode];
  if (isCfg(S.mode) && toks[0] && /^(do|no)$/i.test(toks[0]) && (toks.length > 1 || ends)) { if (/^do$/i.test(toks[0])) list = CMD.priv; toks = toks.slice(1); }
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase(), opts = new Map(); list = narrow(list, prev.map(t => t.toLowerCase()));
  for (const c of list) {
    const w = c.w, n = Math.min(prev.length, w.length); let ok = true; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; } if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest) { const last = (prev[prev.length - 1] || '').toLowerCase(); if (/^(vrf|forwarding)$/.test(last)) for (const v of Object.keys(R(S).vrfs)) if (v.toLowerCase().startsWith(part)) opts.set(v, 'VRF name'); if (prev.length === w.length) { (c.sub || []).forEach(([s, d]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, d); }); if (c.ph && !part) opts.set(c.ph, ''); } if (c.sub2 && prev.length === w.length + 1) c.sub2.forEach(([x, d]) => { if (x.startsWith(part)) opts.set(x, d); }); }
    if (prev.length >= w.length && !part && !c.ph && (c.rest || prev.length === w.length)) opts.set('<cr>', '');
  }
  return opts;
}
const pad = (s, n) => String(s).padEnd(n);
function help(S, line) { const o = words(S, line); if (!o.size) return '% Unrecognized command'; const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)), w = Math.max(...ks.map(k => k.length)) + 2; return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n'); }
function complete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null; const o = [...words(S, line).keys()].filter(k => !/^[<]|^[A-Z.]+( |$)|^X:/.test(k) || R(S).vrfs[k]), toks = tokenize(line), last = toks[toks.length - 1];
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' '; const f = normIf(last); if (f && /\d/.test(last) && longIf(f) !== last) return line.slice(0, line.length - last.length) + longIf(f) + ' '; return null;
}

// ================================================================ sorties show : EIGRP
const { ev, hash, now, bwOf, dlyOf, wideOf, instId, eff, live, sendAuth, tabKey, ribOfR, lookup, walk, ping, v6on, llAddr } = X;
const lpad = (s, n) => String(s).padStart(n);
const hms = s => { s = Math.max(0, Math.floor(s)); return s >= 86400 ? `${s / 86400 | 0}d${String((s / 3600 | 0) % 24).padStart(2, '0')}h` : [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const ifsOrd = r => Object.values(r.ifs).sort((a, b) => natural(a.name, b.name));
const fam = o => `EIGRP-IPv${o.af}`, vr = o => wideOf(o) ? ` VR(${o.id})` : '', vrfT = o => o.vrf ? ` VRF(${o.vrf})` : '';
// « show ip eigrp vrf X 65 … » : trie les arguments et rend les instances visées
function pick(S, af, a) {
  const r = R(S); let vrf = '', as = null; if (kw(a[0], 'vrf', 3)) { if (!a[1]) return INC; if (a[1] !== '*' && !r.vrfs[a[1]]) return `% VRF ${a[1]} does not exist`; vrf = a[1]; a = a.slice(2); }
  if (int(a[0], 1, 65535) != null) { as = +a[0]; a = a.slice(1); }
  const list = r.eig.filter(o => o.af === af && o.as != null && (vrf === '*' || o.vrf === vrf) && (as == null || o.as === as) && !o.shut).map(o => S.L.c.inst[instId(r.name, o)]); return { list, a };
}
const eShow = af => (S, a0) => {
  const q = pick(S, af, a0); if (typeof q === 'string') return q; const w = q.a[0], a = q.a.slice(1), f = kw(w, 'neighbors') ? showNbr : kw(w, 'topology', 2) ? showTop : kw(w, 'interfaces') ? showEIf : kw(w, 'traffic', 2) ? showTraffic : kw(w, 'events', 2) ? showEvents : kw(w, 'timers', 2) ? showTimers : kw(w, 'accounting') ? () => NOSIM : null;
  if (!f) return w ? INV : INC; const out = []; for (const I of q.list) { const o = f(S, I, a); if (o === INV || o === INC || o === NOSIM) return o; out.push(o); } return out.join('\n');
};
const HD = ['H   Address                 Interface              Hold Uptime   SRTT   RTO  Q  Seq', '                                                   (sec)         (ms)       Cnt Num'];
function showNbr(S, I, a) {
  const L = S.L, o = I.o; let det = false, only = null; if (kw(a[0], 'detail')) { det = true; a = a.slice(1); } if (a.length) { const p = parseIf(a); if (!p) return INV; only = p.ifn; }
  const out = [`${fam(o)}${wideOf(o) ? `${vr(o)} Address-Family` : ''} Neighbors for AS(${o.as})${vrfT(o)}`, ...HD], list = [];
  for (const x of L.c.by[I.id] || []) if (!only || x.n === only) { for (const y of x.nb) list.push({ x, y }); for (const y of x.flap) list.push({ x, y, bad: true }); }
  list.map((z, i) => ({ ...z, i })).reverse().forEach(({ x, y, i, bad }) => {
    const s = L.st.en[x.X.id + '#' + x.n + '>' + fmt(o.af, y.ip)], seg = L.segOf[x.key], lossy = !!(seg && seg.lossy), t = Math.floor(now() / 1000);
    const hold = bad ? Math.max(0, y.s.hold - (t % (y.s.hold + 1))) : Math.max(1, y.s.hold - (t % y.s.hello) - 1), up = bad ? t % (y.s.hold + 1) : lossy && L.c.sia ? 58 + t % 120 : (now() - (s ? s.t : now())) / 1000;
    const srtt = lossy ? 3812 : 1 + hash(y.key) % 12, tail = `${lpad(hold, 4)} ${pad(hms(up), 8)} ${lpad(srtt, 4)}  ${lpad(lossy ? 5000 : 100, 4)}  ${lossy && L.c.sia ? 1 : 0}  ${3 + hash(y.key) % 40}`;
    if (o.af === 6) out.push(`${pad(i, 4)}Link-local address:     ${pad(x.n, 23)}${tail}`, `    ${f6(y.ip)}`); else out.push(pad(i, 4) + pad(f4(y.ip), 24) + pad(x.n, 23) + tail);
    if (det) { out.push(`   Version 23.0/2.0, Retrans: ${lossy ? 214 : 0}, Retries: ${lossy && L.c.sia ? 9 : 0}, Prefixes: ${bad ? 0 : Object.values(L.c.top[I.id]).filter(e => e.cands.some(c => c.from === y.ip)).length}`, '   Topology-ids from peer - 0 ', '   Topologies advertised to peer:   base'); if (y.o.stub) out.push(`   Stub Peer Advertising (${STUBS.map(z => z[0]).filter(k => y.o.stub[k]).map(k => k.toUpperCase()).join(' ')} ) Routes`, '   Suppressing queries'); if (list.length > 1) out.push(''); }
  });
  if (det) out.push('Max Nbrs: 0, Current Nbrs: 0'); ev(L, 'nei', { rn: S.rn, vrf: o.vrf, af: o.af, det }); return out.join('\n');
}
function showEIf(S, I, a) {
  const L = S.L, o = I.o; let det = false, only = null; if (kw(a[0], 'detail')) { det = true; a = a.slice(1); } if (a.length) { const p = parseIf(a); if (!p) return INV; only = p.ifn; a = a.slice(p.used); if (kw(a[0], 'detail')) det = true; }
  const out = [`${fam(o)}${wideOf(o) ? `${vr(o)} Address-Family` : ''} Interfaces for AS(${o.as})`, ...(o.vrf ? [`           VRF(${o.vrf})`] : []), '                              Xmit Queue   PeerQ        Mean   Pacing Time   Multicast    Pending', 'Interface              Peers  Un/Reliable  Un/Reliable  SRTT   Un/Reliable   Flow Timer   Routes'];
  for (const x of L.c.by[I.id] || []) { if (x.passive || (only && x.n !== only)) continue; const s = x.s, n = x.nb.length; out.push(pad(x.n, 25) + pad(n, 9) + '0/0       0/0      ' + lpad(n ? 1 + hash(x.key) % 9 : 0, 6) + '       0/0  ' + lpad(n ? 50 : 0, 11) + lpad(0, 12)); if (!det) continue;
    const au = s.mode ? `Authentication mode is ${s.mode === 'md5' ? 'md5' : 'HMAC-SHA-256'},  key-chain is ${s.chain ? `"${s.chain}"` : 'not set'}` : 'Authentication mode is not set';
    out.push(`  Hello-interval is ${s.hello}, Hold-time is ${s.hold}`, `  Split-horizon is ${s.sh ? 'enabled' : 'disabled'}`, '  Next xmit serial <none>', '  Packetized sent/expedited: 14/1', "  Hello's sent/expedited: 1482/2", '  Un/reliable mcasts: 0/9  Un/reliable ucasts: 12/8', '  Mcast exceptions: 0  CR packets: 0  ACKs suppressed: 0', '  Retransmissions sent: 0  Out-of-sequence rcvd: 0', ...(s.nhs ? [] : ['  Next-hop-self disabled, next-hop info forwarded']), '  Topology-ids on interface - 0 ', '  ' + au, '  Topologies advertised on this interface:  base', '  Topologies not advertised on this interface:', '');
    if (s.mode || det) ev(L, 'eif', { rn: S.rn });
  }
  return out.join('\n');
}
const ECODES = 'Codes: P - Passive, A - Active, U - Update, Q - Query, R - Reply,\n       r - reply Status, s - sia Status \n';
const inRib = (L, rn, o, e, k) => { const z = ribOfR(L, rn, o.vrf, o.af).find(q => q.k === k); return !!z && (z.code[0] === 'D' ? z.as === o.as : (e.conn || e.red) && 'CS'.includes(z.code)); };
const actAge = p => 71 + (hash(p) + Math.floor(now() / 1000)) % 100;
function activeLines(I, m) {
  const o = [`A ${m.p}, 1 successors, FD is Infinity`, `    ${m.wait.length} replies, active ${hms(actAge(m.p))}, query-origin: ${m.origin ? 'Local origin' : 'Successor Origin'}`];
  if (m.origin) o.push('        via Connected (Infinity/Infinity)'); o.push('      Remaining replies:'); for (const w of m.wait) o.push(`         via ${f4(w.ip)}, r, ${longIf(w.ifn)}`); return o;
}
function showTop(S, I, a) {
  const L = S.L, o = I.o, T = L.c.top[I.id] || {}, act = L.c.act[I.id] || {}, id = `AS(${o.as})/ID(${o.arid || '0.0.0.0'})`, w = wideOf(o);
  const keys = Object.keys(T).sort((x, y) => T[x].n < T[y].n ? -1 : T[x].n > T[y].n ? 1 : T[x].l - T[y].l), head = (word, tail = '') => `${fam(o)}${vr(o)} Topology ${word} for ${id}${tail}` + (w && o.vrf && word === 'Table' ? `\n           Topology(base) TID(0) VRF(${o.vrf})` : vrfT(o));
  const v = a[0] && addr(o.af, a[0].split('/')[0]);
  if (v != null && v !== undefined) {
    let l = a[0].includes('/') ? +a[0].split('/')[1] : o.af === 4 && ip4(a[1]) != null ? bits(ip4(a[1])) : null; const k = l != null ? pfx(o.af, v, l) : keys.filter(x => net(o.af, v, T[x].l) === T[x].n).sort((x, y) => T[y].l - T[x].l)[0], e = T[k];
    if (!e) return `${head('Entry')}\n%Entry ${a[0]} not in topology table`; const ok = inRib(L, S.rn, o, e, k), n = ok ? (e.conn || e.red || e.sum ? 1 : e.succ.length) : 0;
    const out = [`${fam(o)}${vr(o)} Topology Entry for ${id} for ${k}${vrfT(o)}`, `  State is Passive, Query origin flag is 1, ${n} Successor(s), FD is ${ok ? e.fd : 'Infinity'}${w ? `, RIB is ${ok ? X.ribOf(o, e.fd) : 4294967295}` : ''}`, '  Descriptor Blocks:'];
    const block = (hd, met, v, ext) => { out.push(`  ${hd}, Send flag is 0x0`, `      Composite metric is (${met}), route is ${ext ? 'External' : 'Internal'}`, '      Vector metric:', `        Minimum bandwidth is ${v.bw} Kbit`, `        Total delay is ${w ? v.dly + ' picoseconds' : Math.floor(v.dly / 1e6) + ' microseconds'}`, '        Reliability is 255/255', '        Load is 1/255', '        Minimum MTU is 1500', `        Hop count is ${v.hops}`, `        Originating router is ${v.orig}`); if (ext) out.push('      External data:', `        AS number of route is 0`, `        External protocol is ${ext}, external metric is 0`, '        Administrator tag is 0 (0x00000000)'); };
    if (e.conn) block(`${o.af === 4 ? '0.0.0.0' : '::'} (${e.conn}), from Connected`, `${e.fd}/0`, e.vec); else if (e.red) block(`${o.af === 4 ? '0.0.0.0' : '::'}, from R${e.red.toLowerCase()}`, `${e.fd}/0`, e.vec, e.red); else if (e.sum) block('0.0.0.0 (Null0), from 0.0.0.0', `${e.fd}/0`, e.vec);
    for (const c of e.cands) block(`${fmt(o.af, c.gw)} (${longIf(c.ifn)}), from ${fmt(o.af, c.from)}`, `${c.metric}/${c.rd}`, c.vec, c.vec.ext); ev(L, 'top1', { rn: S.rn, k }); return out.join('\n');
  }
  const all = kw(a[0], 'all-links', 2), onlyA = kw(a[0], 'active', 2); if (a[0] && !all && !onlyA) return INV; const out = [head('Table'), ECODES];
  for (const k of onlyA ? [] : keys) {
    if (act[k]) continue; const e = T[k], ok = inRib(L, S.rn, o, e, k), vis = e.cands.filter(c => all || (ok ? c.metric === e.fd || c.rd < e.fd : true));
    out.push(`P ${k}, ${ok ? (e.conn || e.red || e.sum ? 1 : e.succ.length) : 0} successors, FD is ${ok ? e.fd : 'Infinity'}${all ? ', serno ' + (1 + hash(k) % 60) : ''}`);
    if (e.conn) out.push(`        via Connected, ${e.conn}`); if (e.red) out.push(`        via R${e.red.toLowerCase()} (${e.fd}/0)`); if (e.sum) out.push(`        via Summary (${e.fd}/0), Null0`); for (const c of vis) out.push(`        via ${fmt(o.af, c.gw)} (${c.metric}/${c.rd}), ${longIf(c.ifn)}`);
  }
  for (const m of Object.values(act)) out.push(...activeLines(I, m)); ev(L, all ? 'topall' : onlyA ? 'topact' : 'topo', { rn: S.rn, vrf: o.vrf, af: o.af }); return out.join('\n');
}
function showTraffic(S, I) {
  const L = S.L, o = I.o, n = (L.c.by[I.id] || []).reduce((s, x) => s + x.nb.length, 0), sia = Object.keys(L.c.act[I.id] || {}).length;
  return [`${fam(o)}${vr(o)} ${wideOf(o) ? 'Address-Family ' : ''}Traffic Statistics for AS(${o.as})${vrfT(o)}`, `  Hellos sent/received: ${1482 * Math.max(1, n)}/${1479 * n}`, `  Updates sent/received: ${14 * n}/${13 * n}`, `  Queries sent/received: ${sia ? 212 : 2 * n}/${sia ? 208 : n}`, `  Replies sent/received: ${sia ? 208 : n}/${sia ? 171 : 2 * n}`, `  Acks sent/received: ${17 * n}/${16 * n}`, `  SIA-Queries sent/received: ${sia ? 63 : 0}/${sia ? 11 : 0}`, `  SIA-Replies sent/received: ${sia ? 11 : 0}/${sia ? 24 : 0}`, '  Hello Process ID: 512', '  PDM Process ID: 511', '  Socket Queue: 0/10000/2/0 (current/max/highest/drops)', '  Input Queue: 0/2000/2/0 (current/max/highest/drops)'].join('\n');
}
function showEvents(S, I) {
  const L = S.L, out = [`Event information for AS ${I.o.as}:`]; let n = 1; for (const d of L.c.dup) if (d.rn === S.rn) out.push(`${pad(n++, 4)} ${stamp(now() - 9000 * n).slice(8, 20)} Ignored route, dup routerid ${d.ext ? 'ext' : 'int'}: ${d.orig}`);
  for (const e of L.c.rt[I.id] || []) if (!e.null0) out.push(`${pad(n++, 4)} ${stamp(now() - 9000 * n).slice(8, 20)} Metric set: ${e.k} metric(${L.c.top[I.id][e.k].fd})`); ev(L, 'events', { rn: S.rn }); return out.slice(0, 40).join('\n');
}
// arbre des minuteurs : prochains Hello, puis expiration de chaque voisin
function showTimers(S, I) {
  const xs = (S.L.c.by[I.id] || []).filter(x => !x.passive && !x.lo), t = now() / 1000, left = (p, k) => p - ((t + hash(k) % p) % p), n3 = v => lpad(v.toFixed(3), 16);
  const hello = xs.map(x => [left(x.s.hello, x.key), `Hello (${x.n})`]).sort((a, b) => a[0] - b[0]), hold = xs.flatMap(x => x.nb.map(y => [y.s.hold - y.s.hello + left(y.s.hello, y.key), 'Peer holding'])).sort((a, b) => a[0] - b[0]);
  const tree = (title, l) => [`  ${title} Process`, '    Expiration    Type', `|${n3(l.length ? l[0][0] : 0)}  (parent)`, ...l.map(([v, w]) => `  |${n3(v)}  ${w}`), ''];
  return [`${fam(I.o)}${vr(I.o)} Timers for AS(${I.o.as})${vrfT(I.o)}`, ...tree('Hello', hello), ...tree('Update', hold), ...tree('SIA', [])].join('\n').trimEnd();
}
// ---------------------------------------------------------------- show ip protocols, show ipv6 protocols, show eigrp protocols
function protoBody(o, sp, L, id) {
  const T = L.c.top[id] || {}, rd = Object.keys(o.redist);
  const out = [`${sp}${fam(o)}${wideOf(o) ? `${vr(o)} Address-Family` : ''} Protocol for AS(${o.as})${vrfT(o)}`, `${sp}  Metric weight K1=${o.k[0]}, K2=${o.k[1]}, K3=${o.k[2]}, K4=${o.k[3]}, K5=${o.k[4]}${wideOf(o) ? ' K6=0' : ''}`];
  if (wideOf(o)) out.push(`${sp}  Metric rib-scale ${o.rs}`, `${sp}  Metric version 64bit`); out.push(`${sp}  Soft SIA disabled`, `${sp}  NSF-aware route hold timer is 240`, `${sp}  Router-ID: ${o.arid || '0.0.0.0'}`); if (o.stub) out.push(`${sp}  Stub, ${STUBS.map(z => z[0]).filter(k => o.stub[k]).join(', ')}`);
  out.push(`${sp}  Topology : 0 (base) `, `${sp}    Active Timer: ${o.act ? o.act + ' min' : 'disabled'}`, `${sp}    Distance: internal ${o.adInt} external ${o.adExt}`, `${sp}    Maximum path: ${o.maxPaths}`, `${sp}    Maximum hopcount ${o.hops}`, `${sp}    Maximum metric variance ${o.variance}`); if (wideOf(o)) out.push(`${sp}    Total Prefix Count: ${Object.keys(T).length}`, `${sp}    Total Redist Count: ${rd.length ? Object.values(T).filter(e => e.red).length : 0}`); return out;
}
function showProto(S, a) {
  const L = S.L, r = R(S); let vrf = ''; if (kw(a[0], 'vrf')) { if (!r.vrfs[a[1]]) return a[1] ? `%VRF ${a[1]} does not exist` : INC; vrf = a[1]; }
  const out = ['*** IP Routing is NSF aware ***']; for (const o of r.eig) {
    if (o.af !== 4 || o.vrf !== vrf || o.as == null) continue; const id = instId(r.name, o), xs = L.c.by[id] || [], rd = Object.keys(o.redist);
    out.push('', `Routing Protocol is "eigrp ${o.as}"`, '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', '  Default networks flagged in outgoing updates', '  Default networks accepted from incoming updates', ...(rd.length ? [`  Redistributing: ${rd.join(', ')}`] : []), ...protoBody(o, '  ', L, id), '', `  Automatic Summarization: ${o.auto ? 'enabled' : 'disabled'}`);
    if (o.auto) for (const M of (L.c.inst[id].majors || [])) { const u = xs.filter(x => pfx(4, x.ip, classLen(x.ip)) !== M); if (u.length) out.push(`    ${M} for ${u.map(x => x.n).join(', ')}`); }
    const sm = xs.filter(x => x.s.sum.length); if (sm.length) { out.push('  Address Summarization:'); for (const x of sm) for (const s of x.s.sum) out.push(`    ${s.p}/${s.l} for ${x.n}`); }
    out.push(`  Maximum path: ${o.maxPaths}`, '  Routing for Networks:'); for (const n of o.nets) out.push(`    ${n.cl ? f4(n.ip) : f4(n.ip) + '/' + bits(~n.wc >>> 0)}`); const ps = xs.filter(x => x.passive); if (ps.length) { out.push('  Passive Interface(s):'); ps.forEach(x => out.push('    ' + longIf(x.n))); }
    out.push('  Routing Information Sources:', '    Gateway         Distance      Last Update'); for (const x of xs) for (const y of x.nb) out.push('    ' + pad(f4(y.ip), 16) + lpad(o.adInt, 8) + '      00:' + String(10 + hash(y.key) % 40) + ':12'); out.push(`  Distance: internal ${o.adInt} external ${o.adExt}`);
  }
  ev(L, 'proto', { rn: S.rn }); return out.join('\n');
}
function showProto6(S) {
  const L = S.L, r = R(S), out = ['IPv6 Routing Protocol is "connected"', 'IPv6 Routing Protocol is "ND"']; for (const o of r.eig) if (o.af === 6 && !o.vrf) { const id = instId(r.name, o); out.push(`IPv6 Routing Protocol is "eigrp ${o.as}"`, ...protoBody(o, '', L, id), '', '  Interfaces:', ...(L.c.by[id] || []).map(x => `    ${longIf(x.n)}${x.passive ? ' (passive)' : ''}`), '  Redistribution:', ...(Object.keys(o.redist).length ? Object.keys(o.redist).map(k => `    Redistributing protocol ${k}`) : ['    None'])); } ev(L, 'proto6', { rn: S.rn }); return out.join('\n');
}
const showEProto = S => R(S).eig.filter(o => o.as != null).map(o => protoBody(o, '', S.L, instId(S.rn, o)).join('\n')).join('\n\n');
function showKey(S, a) {
  const r = R(S), t = w => { if (!w) return '(always valid) - (always valid) [valid now]'; const d = x => { const s = stamp(x).slice(1, -2).split(' ').filter(Boolean); return `(${s[2].split('.')[0]} UTC ${s[0]} ${s[1]} ${new Date(x).getFullYear()})`; }; return `${d(w.from)} - ${w.to == null ? '(infinite)' : d(w.to)}${live(w) ? ' [valid now]' : ''}`; }, out = [];
  for (const [n, c] of Object.entries(r.kc)) { if (a[0] && a[0] !== n) continue; out.push(`Key-chain ${n}:`); for (const [id, k] of Object.entries(c)) out.push(`    key ${id} -- text "${k.str ?? '(unset)'}"`, `        accept lifetime ${t(k.acc)}`, `        send lifetime ${t(k.snd)}`); } ev(S.L, 'key', { rn: S.rn }); return out.join('\n');
}

// ================================================================ sorties show : table de routage et interfaces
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
const CODES6 = `Codes: C - Connected, L - Local, S - Static, U - Per-user Static route
       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1
       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP
       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination
       NDr - Redirect, RL - RPL, O - OSPF Intra, OI - OSPF Inter
       OE1 - OSPF ext 1, OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1
       ON2 - OSPF NSSA ext 2, la - LISP alt, lr - LISP site-registrations
       ld - LISP dyn-eid, lA - LISP away, le - LISP extranet-policy
       a - Application`;
const ageOf = (L, rn, vrf, e) => hms((now() - (L.st.rt[tabKey(rn, vrf, e.af) + '|' + e.k]?.t ?? now())) / 1000);
function routeLine(S, vrf, e, top, sub) {
  const code = e.l === 0 ? e.code.replace(/^(\w)/, '$1*') : e.code, age = ageOf(S.L, S.rn, vrf, e), lead = (top ? pad(code, 6) : pad(code, 9)) + (sub ? f4(e.n) : e.k);
  if (e.code === 'C' || e.code === 'L') return `${lead} is directly connected, ${longIf(e.nh[0].ifn)}`; if (e.null0 && e.code === 'D') return `${lead} is a summary, ${age}, Null0`;
  if (e.code === 'S') { const h = e.nh[0]; return h.gw != null ? `${lead} [${e.ad}/0] via ${f4(h.gw)}` : `${lead} is directly connected, ${h.ifn === 'Null0' ? 'Null0' : longIf(h.ifn)}`; }
  return e.nh.map((h, j) => (j ? ' '.repeat(lead.length + 1) : lead + ' ') + `[${e.ad}/${h.metric}] via ${f4(h.gw)}, ${age}, ${longIf(h.ifn)}`).join('\n');
}
function showRoute(S, a) {
  const L = S.L, r = R(S); let vrf = ''; if (kw(a[0], 'vrf', 3)) { if (!a[1]) return INC; if (!r.vrfs[a[1]]) return `% IP routing table ${a[1]} does not exist`; vrf = a[1]; a = a.slice(2); }
  let rib = ribOfR(L, r.name, vrf, 4); const f = a[0]; ev(L, 'route', { rn: S.rn, vrf }); if (f && ip4(f.split('/')[0]) != null) return routeEntry(S, vrf, a);
  if (f) { const g = kw(f, 'eigrp') ? e => e.code[0] === 'D' : kw(f, 'connected') ? e => 'CL'.includes(e.code) : kw(f, 'static') ? e => e.code === 'S' : null; if (!g) return INV; rib = rib.filter(g); }
  const def = ribOfR(L, r.name, vrf, 4).find(e => e.l === 0), out = [...(vrf ? ['', `Routing Table: ${vrf}`] : []), CODES, def && def.nh[0] && def.nh[0].gw != null ? `Gateway of last resort is ${f4(def.nh[0].gw)} to network 0.0.0.0` : 'Gateway of last resort is not set', ''], groups = new Map();
  for (const e of rib) { if (e.l === 0) { out.push(routeLine(S, vrf, e, true)); continue; } const cl = classLen(e.n), k = pfx(4, e.n, cl); if (!groups.has(k)) groups.set(k, { k, cl, list: [] }); groups.get(k).list.push(e); }
  for (const g of groups.values()) {
    if (g.list.length === 1 && g.list[0].l <= g.cl) { out.push(routeLine(S, vrf, g.list[0], true)); continue; } const ms = new Set(g.list.map(e => e.l)), base = g.k.split('/')[0];
    if (ms.size === 1) { out.push(`      ${base}/${[...ms][0]} is subnetted, ${g.list.length} subnets`); g.list.forEach(e => out.push(routeLine(S, vrf, e, false, true))); } else { out.push(`      ${g.k} is variably subnetted, ${g.list.length} subnets, ${ms.size} masks`); g.list.forEach(e => out.push(routeLine(S, vrf, e, false))); }
  }
  return out.join('\n');
}
function routeEntry(S, vrf, a) {
  const L = S.L, m = a[0].split('/'), ip = addr(4, m[0]), l = m[1] != null ? +m[1] : a[1] && ip4(a[1]) != null ? bits(ip4(a[1])) : null, e = l != null ? ribOfR(L, S.rn, vrf, 4).find(z => z.k === pfx(4, ip, l)) : lookup(L, S.rn, vrf, 4, ip); if (!e || (e.l === 0 && l == null)) return '% Network not in table';
  const out = [...(vrf ? ['', `Routing Table: ${vrf}`] : []), `Routing entry for ${e.k}`], age = ageOf(L, S.rn, vrf, e);
  if (e.code === 'C' || e.code === 'L') out.push('  Known via "connected", distance 0, metric 0 (connected, via interface)', '  Routing Descriptor Blocks:', `  * directly connected, via ${longIf(e.nh[0].ifn)}`, '      Route metric is 0, traffic share count is 1');
  else if (e.code === 'S') out.push(`  Known via "static", distance ${e.ad}, metric 0`, '  Routing Descriptor Blocks:', `  * ${e.nh[0].gw != null ? f4(e.nh[0].gw) : 'directly connected, via ' + longIf(e.nh[0].ifn)}`, '      Route metric is 0, traffic share count is 1');
  else { out.push(`  Known via "eigrp ${e.as}", distance ${e.ad}, metric ${e.metric}, type ${e.code === 'D' ? 'internal' : 'external'}`, `  Redistributing via eigrp ${e.as}`); const vec = (v, me, sh) => [`      Route metric is ${me}, traffic share count is ${sh}`, `      Total delay is ${Math.floor(v.dly / 1e6)} microseconds, minimum bandwidth is ${v.bw} Kbit`, '      Reliability 255/255, minimum MTU 1500 bytes', `      Loading 1/255, Hops ${v.hops}`]; if (e.null0) out.push('  Routing Descriptor Blocks:', '  * directly connected, via Null0', ...vec(e.vec, e.metric, 1)); else { out.push(`  Last update from ${f4(e.nh[0].gw)} on ${longIf(e.nh[0].ifn)}, ${age} ago`, '  Routing Descriptor Blocks:'); e.nh.forEach((h, j) => out.push(`  ${j ? ' ' : '*'} ${f4(h.gw)}, from ${f4(h.gw)}, ${age} ago, via ${longIf(h.ifn)}`, ...vec(h.vec, h.metric, h.share))); } }
  return out.join('\n');
}
function showRoute6(S, a) {
  const L = S.L, r = R(S); let vrf = ''; if (kw(a[0], 'vrf', 3)) { if (!r.vrfs[a[1]]) return INV; vrf = a[1]; a = a.slice(2); } const rib = ribOfR(L, r.name, vrf, 6), f = a[0]; ev(L, 'route6', { rn: S.rn });
  if (f && f.includes(':')) { const n = ip6(f.split('/')[0]); if (n == null) return INV; const e = f.includes('/') ? rib.find(z => z.k === pfx(6, n, +f.split('/')[1])) : lookup(L, S.rn, vrf, 6, n); if (!e) return '% Route not found'; return [`Routing entry for ${e.k}`, `  Known via "${e.code[0] === 'D' ? 'eigrp ' + e.as : e.code === 'S' ? 'static' : 'connected'}", distance ${e.ad}, metric ${e.metric}${e.code[0] === 'D' ? ', type internal' : ''}`, `  Route count is ${Math.max(1, e.nh.length)}/${Math.max(1, e.nh.length)}, share count 0`, '  Routing paths:', ...(e.null0 ? ['    directly connected via Null0'] : e.nh.flatMap(h => [`    ${h.gw != null ? f6(h.gw) + ', ' : 'directly connected via '}${longIf(h.ifn)}`, `      Last updated ${ageOf(L, S.rn, vrf, e)} ago`]))].join('\n'); }
  const g = !f ? () => true : kw(f, 'eigrp') ? e => e.code[0] === 'D' : kw(f, 'connected') ? e => e.code === 'C' : kw(f, 'static') ? e => e.code === 'S' : null; if (!g) return INV;
  const o = [`IPv6 Routing Table - ${vrf || 'default'} - ${rib.length + 1} entries`, CODES6]; for (const e of rib.filter(g)) { o.push(`${pad(e.code === 'D EX' ? 'EX' : e.code, 4)}${e.k} [${e.ad}/${e.metric}]`); if (e.null0) o.push('     via Null0, directly connected'); for (const h of e.nh) if (h.ifn !== 'Null0') o.push(`     via ${h.gw != null ? f6(h.gw) + ', ' : ''}${longIf(h.ifn)}${e.code === 'C' ? ', directly connected' : e.code === 'L' ? ', receive' : ''}`); }
  if (!f) o.push('L   FF00::/8 [0/0]', '     via Null0, receive'); return o.join('\n');
}
const ifStatus = (L, r, i) => i.shut ? ['administratively down', 'down'] : ifUp(L, r, i) ? ['up', 'up'] : ['down', 'down'];
const showBrief = S => ['Interface              IP-Address      OK? Method Status                Protocol', ...ifsOrd(R(S)).map(i => { const [s, p] = ifStatus(S.L, R(S), i); return pad(longIf(i.name), 23) + pad(i.ip || 'unassigned', 16) + pad('YES', 4) + pad(i.ip ? 'manual' : 'unset', 7) + pad(s, 22) + p; })].join('\n');
const showBrief6 = S => { const r = R(S), o = []; for (const i of ifsOrd(r)) { o.push(pad(longIf(i.name), 23) + `[${i.shut ? 'administratively down/down' : ifStatus(S.L, r, i).join('/')}]`); if (!v6on(i)) { o.push('    unassigned'); continue; } o.push('    ' + f6(llAddr(r.name, i)), ...i.v6.map(g => '    ' + f6(parsePfx(g).host))); } return o.join('\n'); };
function showIfs(S, a) {
  const r = R(S), p = a.length ? parseIf(a) : null; if (a.length && !p) return INV; const list = p ? [r.ifs[p.ifn]].filter(Boolean) : ifsOrd(r); if (!list.length) return INV; ev(S.L, 'ifs', { rn: S.rn, ifn: p && p.ifn });
  return list.map(i => { const [s, pr] = ifStatus(S.L, r, i), seg = S.L.segOf[r.name + '|' + i.name], bad = seg && seg.lossy; return [`${longIf(i.name)} is ${s}, line protocol is ${pr}`, `  Hardware is ${isLo(i.name) ? 'Loopback' : 'C8300-1N1S-6T'}`, ...(i.desc ? [`  Description: ${i.desc}`] : []), ...(i.ip ? [`  Internet address is ${i.ip}/${i.len}`] : []), `  MTU ${isLo(i.name) ? 1514 : 1500} bytes, BW ${bwOf(i)} Kbit/sec, DLY ${dlyOf(i)} usec, `, `     reliability ${bad ? 187 : 255}/255, txload 1/255, rxload 1/255`, `  Encapsulation ${isLo(i.name) ? 'LOOPBACK' : i.tag ? `802.1Q Virtual LAN, Vlan ID  ${i.tag}.` : 'ARPA'}, loopback not set`, ...(isLo(i.name) ? [] : [`     ${bad ? '48211 input errors, 48197 CRC' : '0 input errors, 0 CRC'}, 0 frame, 0 overrun, 0 ignored`])].join('\n'); }).join('\n');
}
function showIpIf(S, a) { const r = R(S), p = parseIf(a), i = p && r.ifs[p.ifn]; if (!i) return a.length ? INV : ifsOrd(r).map(z => showIpIf(S, [z.name])).join('\n'); const [s, pr] = ifStatus(S.L, r, i), o = [`${longIf(i.name)} is ${s}, line protocol is ${pr}`]; if (!i.ip) return o.concat('  Internet protocol processing disabled').join('\n'); o.push(`  Internet address is ${i.ip}/${i.len}`, '  Broadcast address is 255.255.255.255', '  MTU is 1500 bytes'); if (S.L.c.by && Object.values(S.L.c.oif).some(x => x.key === r.name + '|' + i.name && x.o.af === 4 && !x.passive)) o.push('  Multicast reserved groups joined: 224.0.0.10'); if (i.vrf) o.push(`  VPN Routing/Forwarding "${i.vrf}"`); return o.join('\n'); }
function showIpv6If(S, a) { const r = R(S), p = parseIf(a), i = p && r.ifs[p.ifn]; if (!i) return a.length ? INV : ifsOrd(r).filter(v6on).map(z => showIpv6If(S, [z.name])).join('\n'); const [s, pr] = ifStatus(S.L, r, i), o = [`${longIf(i.name)} is ${s}, line protocol is ${pr}`]; if (!v6on(i)) return o[0]; o.push(`  IPv6 is enabled, link-local address is ${f6(llAddr(r.name, i))} `, ...(i.v6.length ? ['  Global unicast address(es):', ...i.v6.map(g => { const q = parsePfx(g); return `    ${f6(q.host)}, subnet is ${q.k} `; })] : ['  No global unicast address is configured']), '  Joined group address(es):', '    FF02::1'); if (r.v6r) o.push('    FF02::2'); if (Object.values(S.L.c.oif).some(x => x.key === r.name + '|' + i.name && x.o.af === 6 && !x.passive)) o.push('    FF02::A'); return o.join('\n'); }
const showVrf = S => { const r = R(S), o = ['  Name                             Default RD            Protocols   Interfaces']; for (const [v, d] of Object.entries(r.vrfs)) { const l = ifsOrd(r).filter(i => i.vrf === v).map(i => i.name); o.push('  ' + pad(v, 33) + pad(d.rd || '<not set>', 22) + pad([d.a4 && 'ipv4', d.a6 && 'ipv6'].filter(Boolean).join(','), 12) + (l[0] || '')); l.slice(1).forEach(x => o.push(' '.repeat(69) + x)); } ev(S.L, 'vrf', { rn: S.rn }); return o.join('\n'); };
const showLog = S => { const r = R(S); ev(S.L, 'log', { rn: S.rn }); return ['Syslog logging: enabled (0 messages dropped, 0 rate-limited, 0 flushes, 0 overruns)', '    Console logging: level debugging', `    Buffer logging:  level debugging, ${r.log.length} messages logged`, '', 'Log Buffer (4096 bytes):', ...r.log].join('\n'); };

// ================================================================ running-config
const lifeT = w => { const d = x => { const s = stamp(x).slice(1, -2).split(' ').filter(Boolean); return `${s[2].split('.')[0]} ${s[0]} ${s[1]} ${new Date(x).getFullYear()}`; }; return `${d(w.from)} ${w.to == null ? 'infinite' : d(w.to)}`; };
function ifCfg(r, i) {
  const o = ['interface ' + longIf(i.name)]; if (i.desc) o.push(' description ' + i.desc); if (i.tag) o.push(' encapsulation dot1Q ' + i.tag); if (i.vrf) o.push(' vrf forwarding ' + i.vrf); if (i.bw) o.push(' bandwidth ' + i.bw); o.push(i.ip ? ` ip address ${i.ip} ${f4(X.len2mask(i.len))}` : ' no ip address');
  for (const [k, s] of Object.entries(i.e)) { const [af, as] = k.split('|'), p = af === '4' ? ' ip' : ' ipv6'; if (s.hello != null) o.push(`${p} hello-interval eigrp ${as} ${s.hello}`); if (s.hold != null) o.push(`${p} hold-time eigrp ${as} ${s.hold}`); if (s.mode) o.push(`${p} authentication mode eigrp ${as} md5`); if (s.chain) o.push(`${p} authentication key-chain eigrp ${as} ${s.chain}`); if (s.sh === false) o.push(` no${p} split-horizon eigrp ${as}`); if (s.nhs === false) o.push(` no${p} next-hop-self eigrp ${as}`); for (const z of s.sum) o.push(`${p} summary-address eigrp ${as} ${af === '4' ? z.p + ' ' + f4(X.len2mask(z.l)) : z.p + '/' + z.l}`); }
  if (i.dly) o.push(' delay ' + i.dly); if (!isLo(i.name) && !i.name.includes('.')) o.push(' negotiation auto'); if (i.ll) o.push(` ipv6 address ${i.ll.toUpperCase()} link-local`); for (const g of i.v6) o.push(' ipv6 address ' + g.toUpperCase()); if (i.v6en) o.push(' ipv6 enable'); for (const as of i.e6) o.push(' ipv6 eigrp ' + as); if (i.shut) o.push(' shutdown'); return o;
}
function topoCfg(o, sp) { const l = [], p = t => l.push(sp + t); if (o.variance !== 1) p('variance ' + o.variance); if (o.maxPaths !== 4) p('maximum-paths ' + o.maxPaths); if (o.hops !== 100) p('metric maximum-hops ' + o.hops); if (o.act !== 3) p('timers active-time ' + (o.act || 'disabled')); if (o.share === 'min') p('traffic-share min across-interfaces'); if (o.auto) p('auto-summary'); if (o.adInt !== 90 || o.adExt !== 170) p(`distance eigrp ${o.adInt} ${o.adExt}`); for (const k of Object.keys(o.redist)) p('redistribute ' + k); return l; }
function coreCfg(o, sp) { const l = [], p = t => l.push(sp + t); if (o.k.join() !== '1,0,1,0,0') p('metric weights 0 ' + o.k.join(' ')); if (o.rs !== 128) p('metric rib-scale ' + o.rs); for (const z of o.nbrs) p(`neighbor ${z.ip} ${longIf(z.ifn)}`); for (const n of o.nets) p('network ' + f4(n.ip) + (n.cl ? '' : ' ' + f4(n.wc))); if (o.rid) p('eigrp router-id ' + o.rid); if (o.stub) p('eigrp stub ' + STUBS.map(z => z[0]).filter(k => o.stub[k]).join(' ')); if (o.shut) p('shutdown'); return l; }
const pasCfg = (o, sp) => o.pasDef ? [sp + 'passive-interface default', ...[...o.npas].map(x => sp + 'no passive-interface ' + longIf(x))] : [...o.pas].map(x => sp + 'passive-interface ' + longIf(x));
function procCfg(r) {
  const out = []; for (const ep of r.ep) {
    if (ep.style === 'classic') { const mine = r.eig.filter(o => o.style === 'classic' && o.id === ep.id && (ep.af === 6) === (o.af === 6)); out.push(`${ep.af === 6 ? 'ipv6 router' : 'router'} eigrp ${ep.id}`); for (const o of mine) { if (o.vrf) out.push(' !', ` address-family ipv4 vrf ${o.vrf}${o.as != null ? ' autonomous-system ' + o.as : ''}`); const sp = o.vrf ? '  ' : ' '; out.push(...topoCfg(o, sp), ...coreCfg(o, sp), ...pasCfg(o, sp)); if (o.vrf) out.push(' exit-address-family'); } out.push('!'); continue; }
    out.push('router eigrp ' + ep.id); for (const o of r.eig.filter(z => z.style === 'named' && z.id === ep.id)) {
      out.push(' !', ` address-family ipv${o.af} unicast${o.vrf ? ' vrf ' + o.vrf : ''} autonomous-system ${o.as}`); for (const [n, s] of Object.entries(o.afi).sort((a, b) => (a[0] === 'default' ? -1 : b[0] === 'default' ? 1 : natural(a[0], b[0])))) {
        out.push('  !', `  af-interface ${n === 'default' ? n : longIf(n)}`); const p = t => out.push('   ' + t); for (const z of s.sum) p('summary-address ' + (o.af === 4 ? z.p + ' ' + f4(X.len2mask(z.l)) : z.p + '/' + z.l)); if (s.mode) p('authentication mode ' + (s.mode === 'md5' ? 'md5' : 'hmac-sha-256 ' + s.pwd)); if (s.chain) p('authentication key-chain ' + s.chain); if (s.hello != null) p('hello-interval ' + s.hello); if (s.hold != null) p('hold-time ' + s.hold); if (s.pas != null) p((s.pas ? '' : 'no ') + 'passive-interface'); if (s.sh === false) p('no split-horizon'); if (s.nhs === false) p('no next-hop-self'); if (s.shut) p('shutdown'); out.push('  exit-af-interface'); }
      out.push('  !', '  topology base', ...topoCfg(o, '   '), '  exit-af-topology', ...coreCfg(o, '  '), ' exit-address-family'); } out.push('!');
  } return out;
}
function showRun(S, a) {
  const r = R(S); ev(S.L, 'run', { rn: S.rn }); if (a.length) { if (kw(a[0], 'all')) return NOSIM; if (!kw(a[0], 'interface', 3)) return INV; const p = parseIf(a.slice(1)); if (!p || !r.ifs[p.ifn]) return a[1] ? INV : INC; const b = ifCfg(r, r.ifs[p.ifn]); return ['Building configuration...', '', `Current configuration : ${b.join('\n').length} bytes`, '!', ...b, 'end', ''].join('\n'); }
  const o = ['!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!']; for (const [v, d] of Object.entries(r.vrfs)) { o.push('vrf definition ' + v); if (d.rd) o.push(' rd ' + d.rd); if (d.a4) o.push(' !', ' address-family ipv4', ' exit-address-family'); if (d.a6) o.push(' !', ' address-family ipv6', ' exit-address-family'); o.push('!'); } if (r.v6r) o.push('ipv6 unicast-routing', '!');
  for (const [n, c] of Object.entries(r.kc)) { o.push('key chain ' + n); for (const [id, k] of Object.entries(c)) { o.push(' key ' + id); if (k.str != null) o.push('  key-string ' + k.str); if (k.acc) o.push('  accept-lifetime ' + lifeT(k.acc)); if (k.snd) o.push('  send-lifetime ' + lifeT(k.snd)); } o.push('!'); }
  for (const i of ifsOrd(r).sort((x, y) => isLo(y.name) - isLo(x.name))) o.push(...ifCfg(r, i), '!'); o.push(...procCfg(r));
  for (const s of r.statics) o.push(`${s.af === 4 ? 'ip' : 'ipv6'} route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${s.af === 4 ? s.p + ' ' + f4(X.len2mask(s.l)) : s.p + '/' + s.l}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh ? ' ' + s.nh : ''}${s.ad !== 1 ? ' ' + s.ad : ''}`); o.push('!', 'end'); return ['Building configuration...', '', `Current configuration : ${o.join('\n').length} bytes`, ...o].join('\n');
}

// ================================================================ debug
const DBG = 'EIGRP Packets debugging is on\n    (UPDATE, REQUEST, QUERY, REPLY, HELLO, UNKNOWN, PROBE, ACK, STUB, SIAQUERY, SIAREPLY)';
function helloLines(L, rn, max = 99) { // un tour de Hello, tel que debug eigrp packets l'affiche
  const out = [], C = L.c, id = x => `AS ${x.o.as}, Flags 0x0:(NULL), Seq 0/0 interfaceQ 0/0`; let n = 0;
  for (const x of Object.values(C.oif)) { if (x.rn !== rn || x.passive || x.lo || n >= max) continue; n++; const len = x.s.mode === 'md5' ? 60 : x.s.mode === 'sha' ? 76 : 20; out.push(`EIGRP: Sending HELLO on ${x.n} - paklen ${len}`, `  ${id(x)} iidbQ un/rely 0/0`); for (const y of [...x.nb, ...x.flap]) { if (sendAuth(y.r, y.s)) out.push(...(C.okAuth || []).filter(z => z.rn === rn).slice(0, 1).map(z => z.msg)); out.push(`EIGRP: Received HELLO on ${x.n} - paklen ${len} nbr ${fmt(x.o.af, y.ip)}`, `  ${id(x)} iidbQ un/rely 0/0 peerQ un/rely 0/0`); } }
  return out.concat([...new Set(C.errs.filter(e => e.rn === rn && e.kind === 'pkt').map(e => e.msg))]);
}
function dbgPkt(S, a) { const r = R(S); if (a[0] && !['hello', 'query', 'reply', 'update', 'ack', 'request', 'siaquery', 'siareply', 'stub', 'terse', 'verbose'].some(k => kw(a[0], k))) return INV; r.dbg.pkt = a[0] ? a[0].toLowerCase() : 'all'; ev(S.L, 'debug', { rn: S.rn }); if (!a[0] || kw(a[0], 'hello') || kw(a[0], 'verbose')) for (const l of helloLines(S.L, S.rn)) r.out.push(stamp() + l); else r.out.push(...S.L.c.errs.filter(e => e.rn === S.rn && e.kind === 'pkt').map(e => stamp() + e.msg)); return a[0] && !kw(a[0], 'terse') && !kw(a[0], 'verbose') ? `EIGRP Packets debugging is on\n    (${a[0].toUpperCase()})` : DBG; }
const undbg = S => { const r = R(S); if (r.dbg.pkt || r.dbg.fsm) ev(S.L, 'undebug', { rn: S.rn }); r.dbg.pkt = r.dbg.fsm = false; r.out.length = 0; return 'All possible debugging has been turned off'; };
let clock = 0; // appelé chaque seconde par l'application : les Hello continuent tant que le debug tourne
function tick(L, ms) { clock += ms; if (clock < 5000) return false; clock = 0; let some = false; for (const r of Object.values(L.R)) if (r.dbg.pkt === 'all' || r.dbg.pkt === 'hello') { some = true; for (const l of helloLines(L, r.name, 2)) r.out.push(stamp() + l); } return some ? null : false; }

// ================================================================ ping, traceroute, clear
function target(S, a) { let vrf = ''; if (kw(a[0], 'vrf', 3)) { if (!a[1]) return INC; if (!R(S).vrfs[a[1]]) return `% VRF ${a[1]} does not exist`; vrf = a[1]; a = a.slice(2); } if (/^ipv?6?$/i.test(a[0] || '') && a[1]) a = a.slice(1); if (!a.length) return INC; const af = afOf(a[0]), dst = addr(af, a[0]); if (dst == null) return '% Unrecognized host or address, or protocol not running.'; return { vrf, af, dst, a }; }
function source(S, q) { const si = q.a.findIndex((x, j) => j && kw(x, 'source', 2)); if (si < 0) return null; const v = q.a.slice(si + 1); if (!v.length) return INC; const r = R(S), n = addr(q.af, v[0]); if (n != null) return Object.values(r.ifs).some(i => i.vrf === q.vrf && X.addrs(i, q.af).some(z => z.n === n)) ? n : '% Invalid source address- IP address not on any of our up interfaces'; const p = parseIf(v), i = p && r.ifs[p.ifn], z = i && i.vrf === q.vrf && X.addrs(i, q.af)[0]; return z ? z.n : '% Invalid source interface - IP not enabled or interface is down'; }
function doPing(S, a) {
  const L = S.L, q = target(S, a); if (typeof q === 'string') return q; const src = source(S, q); if (typeof src === 'string') return src; const p = ping(L, S.rn, q.vrf, q.af, q.dst, src), ok = p.r === '!'; ev(L, 'ping', { rn: S.rn, dst: fmt(q.af, q.dst), ok });
  const row = ok ? (p.lossy ? '!.!!!' : '!!!!!') : p.r === 'U' ? (p.none && q.af === 6 ? '\n% No valid route for destination' : p.none ? '.....' : 'U.U.U') : '.....', n = ok ? (p.lossy ? 4 : 5) : 0; return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${fmt(q.af, q.dst)}, timeout is 2 seconds:${src != null ? '\nPacket sent with a source address of ' + fmt(q.af, src) : ''}\n${row}\nSuccess rate is ${n * 20} percent (${n}/5)${ok ? `, round-trip min/avg/max = ${p.lossy ? '4/912/3204' : '1/1/2'} ms` : ''}`;
}
function doTrace(S, a) {
  const q = target(S, a); if (typeof q === 'string') return q; const src = source(S, q); if (typeof src === 'string') return src; const w = walk(S.L, S.rn, q.vrf, q.af, q.dst, src), out = ['Type escape sequence to abort.', `Tracing the route to ${fmt(q.af, q.dst)}`, ...(q.af === 6 ? [''] : ['VRF info: (vrf in name/id, vrf out name/id)'])]; ev(S.L, 'trace', { rn: S.rn, dst: fmt(q.af, q.dst) });
  w.hops.forEach((h, i) => out.push(`  ${i + 1} ${fmt(q.af, i === w.hops.length - 1 && w.ok ? q.dst : h.ip)} ${1 + i} msec ${1 + i} msec ${1 + i} msec`)); if (!w.ok) { if (w.why === 'U' && w.hops.length) out.push(`  ${w.hops.length + 1} ${fmt(q.af, w.hops[w.hops.length - 1].ip)} !H  *  !H `); else for (let n = w.hops.length + 1, k = 0; k < 3; k++, n++) out.push(`  ${n}  *  *  * `); } return out.join('\n');
}
const clearNbr = af => (S, a) => { const L = S.L; if (int(a[0], 1, 65535) != null) a = a.slice(1); if (!kw(a[0], 'neighbors')) return a.length ? INV : INC; for (const [k, e] of Object.entries(L.st.en)) if (e.rn === S.rn && e.msg.startsWith('EIGRP-IPv' + af) && (!a[1] || e.msg.includes(`Neighbor ${a[1].toUpperCase()} `))) { X.emit(L, S.rn, `%DUAL-5-NBRCHANGE: ${e.msg} is down: manually cleared`, true); delete L.st.en[k]; } compute(L); return ''; };

// ================================================================ commandes d'exploitation
const ESUB = [['neighbors', HELP.neighbors], ['topology', HELP.topology], ['interfaces', 'EIGRP interfaces'], ['traffic', HELP.traffic], ['events', HELP.events], ['timers', 'EIGRP timers'], ['vrf', 'Select a VPN Routing/Forwarding instance'], ['<1-65535>', 'Autonomous System']], RSUB = [['eigrp', HELP.eigrp], ['connected', 'Connected'], ['static', 'Static routes'], ['vrf', 'Display routes from a VPN Routing/Forwarding instance'], ['A.B.C.D', 'Network to display information about']];
const EX = [
  C_('show running-config', showRun, A_(null, [['interface', 'Show interface configuration']])), C_('show startup-config', S => showRun(S, []).replace('Building configuration...\n\nCurrent configuration', 'Using')), C_('show version', S => ['Cisco IOS XE Software, Version 17.12.04', 'Cisco IOS Software [Dublin], Virtual XE Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc3)', '', `${R(S).host} uptime is 12 weeks, 3 days, 4 hours, 11 minutes`, '', 'Configuration register is 0x2102'].join('\n')),
  C_('show ip interface brief', showBrief), C_('show ip interface', showIpIf, A_('<interface>')), C_('show ip route', showRoute, A_(null, RSUB)), C_('show ip protocols', showProto, A_(null, [['vrf', 'Display protocol for a VPN Routing/Forwarding instance']])), C_('show ip eigrp', eShow(4), A_(null, ESUB, [['detail', 'Show detailed information'], ['all-links', 'Show all links in topology table'], ['active', 'Show only active entries']])),
  C_('show ipv6 interface brief', showBrief6), C_('show ipv6 interface', showIpv6If, A_('<interface>')), C_('show ipv6 route', showRoute6, A_(null, RSUB.map(x => x[0] === 'A.B.C.D' ? ['X:X:X:X::X', 'IPv6 name or address'] : x))), C_('show ipv6 protocols', showProto6), C_('show ipv6 eigrp', eShow(6), A_(null, ESUB, [['detail', 'Show detailed information'], ['all-links', 'Show all links in topology table']])),
  C_('show eigrp address-family ipv4', (S, a) => eShow(4)(S, kw(a[0], 'unicast') ? a.slice(1) : a), A_(null, ESUB)), C_('show eigrp address-family ipv6', (S, a) => eShow(6)(S, kw(a[0], 'unicast') ? a.slice(1) : a), A_(null, ESUB)), C_('show eigrp protocols', showEProto),
  C_('show key chain', showKey, A_('WORD')), C_('show vrf', showVrf), C_('show logging', showLog), C_('show interfaces', showIfs, A_('<interface>')), C_('show debugging', S => { const d = R(S).dbg, l = []; if (d.pkt) l.push('  EIGRP Packets debugging is on'); if (d.fsm) l.push('  EIGRP FSM Events/Actions debugging is on'); return l.length ? ['EIGRP:', ...l].join('\n') : ''; }),
  C_('show clock', () => { const d = stamp().slice(1, -2).split(' ').filter(Boolean); return `*${d[2]} UTC ${new Date().toDateString().slice(0, 3)} ${d[0]} ${d[1]} ${new Date().getFullYear()}`; }),
  C_('ping', doPing, A_('A.B.C.D | X:X:X:X::X', [['vrf', 'Select VPN routing instance']])), C_('traceroute', doTrace, A_('A.B.C.D | X:X:X:X::X', [['vrf', 'Select VPN routing instance']])), C_('terminal length', () => '', A_('<0-512>')), C_('terminal monitor', () => ''), C_('exit', S => { S.mode = 'exec'; return ''; }),
];
CMD.exec = [...EX, C_('enable', TO('priv'))];
CMD.priv = [...EX, C_('enable', () => ''), C_('disable', TO('exec')), C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }), C_('clear ip eigrp', clearNbr(4), A_(null, [['neighbors', 'Clear IP-EIGRP neighbors']])), C_('clear ipv6 eigrp', clearNbr(6), A_(null, [['neighbors', 'Clear EIGRP-IPv6 neighbors']])), C_('clear logging', S => { R(S).log.length = 0; return ''; }),
  C_('copy running-config startup-config', () => ({ ask: 'Destination filename [startup-config]? ', then: () => 'Building configuration...\n[OK]' })), C_('write memory', () => 'Building configuration...\n[OK]'), C_('write', () => 'Building configuration...\n[OK]'), C_('debug eigrp packets', dbgPkt, A_(null, [['hello', 'EIGRP hello packets'], ['query', 'EIGRP query packets'], ['reply', 'EIGRP reply packets'], ['update', 'EIGRP update packets'], ['terse', 'Display all EIGRP packets except Hellos']])), C_('debug eigrp fsm', S => { R(S).dbg.fsm = true; ev(S.L, 'debug-fsm', { rn: S.rn }); return 'EIGRP FSM Events/Actions debugging is on'; }), C_('debug eigrp neighbors', () => NOSIM), C_('debug ip eigrp', () => NOSIM, A_()), C_('undebug all', undbg), C_('undebug eigrp packets', undbg), C_('undebug eigrp fsm', undbg)];

// ================================================================ coloration, onglets, topologie
function classify(t) {
  if (/^\*\w{3} +\d+ [\d:.]+: %DUAL-5-NBRCHANGE.*new adjacency/.test(t)) return 'okk'; if (/^\*\w{3} +\d+ [\d:.]+: %/.test(t)) return /LINK|LINEPROTO|CONFIG/.test(t) ? 'sys' : 'err'; if (/^\*\w{3} +\d+ [\d:.]+: EIGRP.*(ignored|mismatch|not defined)/.test(t)) return 'err'; if (/^\*\w{3} +\d+ [\d:.]+: /.test(t)) return 'chg';
  if (/^(% |%[A-Z]|Bad mask)/.test(t) || /^\s*\^$/.test(t) || /^(\.{5}|U\.U\.U)$/.test(t) || /^Success rate is 0 /.test(t) || /^A (\d|2001)/.test(t)) return 'err'; if (/^!{5}$/.test(t) || /^Success rate is 100 /.test(t)) return 'okk'; if (/^Success rate is \d/.test(t)) return 'chg'; return null;
}
function tabInfo(L, rn) { let n = 0; for (const x of Object.values(L.c.oif)) if (x.rn === rn) n += x.nb.length; return { ok: n > 0, label: n ? `${n} voisin${n > 1 ? 's' : ''} EIGRP` : 'aucun voisin' }; }
const legend = '<span class="full">voisinage établi</span><span class="stuck">lien instable</span><span class="idle">pas de voisin</span><span class="down">lien coupé</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || (s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])); const pos = lab.pos; let s = '', lbl = '';
  const tag = (x, y, t, c, anc) => `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" class="${c}"${anc ? ` style="text-anchor:${anc}"` : ''}>${esc(t)}</text>`, state = ls => { if (ls.st === 'down') return ''; const miss = ls.want.filter(w => !ls.on.includes(w)); return ls.on.length ? [ls.on.join(' + '), ...(miss.length ? ['sans ' + miss.join(', ')] : [])] : ls.want.length ? ['aucun voisin'] : ''; };
  for (const a of lab.zones || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="22" class="tar ${a.c || 'a0'}"/><text x="${a.end ? a.x + a.w - 14 : a.mid ? a.x + a.w / 2 : a.x + 14}" y="${a.y + 19}" class="tarl"${a.end ? ' style="text-anchor:end"' : a.mid ? ' style="text-anchor:middle"' : ''}>${esc(a.label)}</text>`;
  const segs = L.segs.filter(z => z.id[0] === 'P'), virt = L.segs.filter(z => z.virt);
  (lab.links || []).forEach((lk, n) => {
    const [ra, ia] = lk[0].split(':'), [rb, ib] = lk[1].split(':'), [x1, y1] = pos[ra], [x2, y2] = pos[rb], ls = X.linkState(L, segs[n]); // un lien porteur de sous-interfaces cumule leurs états
    if (ls.st !== 'down') for (const v of virt) if (v.ends.every(e => e.startsWith(ra + '|' + ia + '.') || e.startsWith(rb + '|' + ib + '.'))) { const q = X.linkState(L, v); q.on.forEach(t => ls.on.includes(t) || ls.on.push(t)); q.want.forEach(t => ls.want.includes(t) || ls.want.push(t)); if (q.st === 'stuck' || ls.st === 'none' || (ls.st === 'idle' && q.st === 'full')) ls.st = q.st; }
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, flat = Math.abs(dx / len) > .8, at = (t, up) => flat ? [x1 + dx * t, y1 + dy * t + up] : [x1 + dx * t + (up < 0 ? -8 : 8), y1 + dy * t]; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${ls.st}"/>`;
    const far = down => Math.min(.42, (down ? (flat ? Math.abs(dy) > 120 ? 104 : 64 : 84) : flat ? 54 : 50) / len), side = up => flat && up ? -11 : 13, dA = dy > 20, dB = dy < -20, [ax, ay] = at(far(dA), side(dB)), [bx, by] = at(1 - far(dB), side(dA)); lbl += tag(ax, ay, ia, 'tif', flat ? '' : 'start') + tag(bx, by, ib, 'tif', flat ? '' : 'start');
    const [mx, my] = at(.5, flat && (dA || dB) ? -18 : -12); if (lk[2]) lbl += tag(mx, my, lk[2], 'tsn', flat ? '' : 'end'); const t = state(ls); if (t) { const [px, py] = at(.5, 13); t.forEach((z, q) => { lbl += tag(px, py + q * 14 + (flat && (dA || dB) ? 6 : 0), z, 'tsn ne-pr' + (!q && ls.on.length && ls.on.length === ls.want.length ? ' ne-all' : ''), flat ? '' : 'start'); }); }
  });
  for (const lan of lab.lans || []) { const [sx, sy] = pos[lan.id]; for (const e of lan.ends) { const [rn, ifn] = e.split(':'), [x, y] = pos[rn], xs = Object.values(L.c.oif).filter(z => z.key === rn + '|' + ifn), nb = xs.reduce((t, z) => t + z.nb.length, 0); s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${!ifUp(L, L.R[rn], L.R[rn].ifs[ifn]) ? 'down' : nb ? 'full' : xs.length ? 'idle' : 'none'}"/>`; lbl += tag(sx + (x - sx) * .6, sy + (y - sy) * .6, ifn, 'tif', 'start'); } const w = lan.w || 120; lbl += `<g class="cloudg"><rect x="${sx - w / 2}" y="${sy - 15}" width="${w}" height="30" rx="15"/><text x="${sx}" y="${sy + 4}">${esc(lan.label)}</text></g>`; }
  for (const st of lab.stubs || []) { const [x, y] = pos[st.r], yy = st.up ? y - 58 : y + 84, w = Math.max(60, st.label.length * 3.4 + 12); s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${yy}" class="lk ext"/>`; lbl += `<g class="cloudg"><rect x="${x - w}" y="${yy - 12}" width="${2 * w}" height="24" rx="12"/><text x="${x}" y="${yy + 4}">${esc(st.label)}</text></g>`; }
  s += lbl; for (const [rn, [x, y]] of Object.entries(pos)) { const r = L.R[rn]; if (!r) continue; const o = r.eig.find(z => z.arid), bd = r.ep.map(e => e.style === 'named' ? 'named' : 'classic').filter((v, i, a) => a.indexOf(v) === i); s += `<g class="tnode ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 8}" r="40" fill="transparent"/>${RT(x, y, 22, '')}<text x="${x}" y="${y + 39}" class="tnm sm">${rn}</text><text x="${x}" y="${y + 53}" class="trid">${o ? o.arid + (bd.length ? ' · ' + bd.join(', ') : '') : 'sans EIGRP'}</text></g>`; } svg.innerHTML = s;
}
X.exec = exec;
G.ENGINE = X.engine = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, session: X.session, api: X.api, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo, tick };
})(typeof window !== 'undefined' ? window : globalThis);
