/* Uptime — cours BGP : interpréteur Cisco IOS / IOS XE simulé (modes, abréviations, aide « ? », complétion Tab,
   filtres « | include/section/begin/exclude », sorties au format IOS XE 17) et adaptateur G.ENGINE (terminaux, topologie SVG).
   Le modèle (sessions, politiques, meilleur chemin, RPKI, sérialisation) vit dans sim.js (G.BGPS). */
(function (G) {
'use strict';
const NS = G.BGPS;
if (!NS) throw new Error('BGP : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hms, normIf, longIf, parseComm, commStr, WK, mkIf, mkBgp, snap, owner, rid, lpm, compute, emit, walk, ping, runText, api } = NS;

// ---------------------------------------------------------------- modes et outils
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', rtr: '(config-router)#', rm: '(config-route-map)#', af: '(config-router-af)#' };
const isCfg = m => !['exec', 'priv'].includes(m);
const R_ = S => S.L.R[S.rn];
const INV = '__INV__';
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null, cr: !!o.cr });
const pIf = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
const bgp = S => R_(S).bgp;
const age = (S, k) => hms((Date.now() - (S.L.st.t[k] || Date.now())) / 1000);
const isPriv = as => (as >= 64512 && as <= 65534) || (as >= 4200000000 && as <= 4294967294);

function session(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; if (L.R[rn].kind === 'linux') return lxSession(L, rn); return { L, rn, mode: 'exec', ctx: {}, pending: null }; }

// ---------------------------------------------------------------- neighbor …
const NBW = ['peer-group', 'remove-private-as', 'allowas-in', 'remote-as', 'update-source', 'next-hop-self', 'route-map', 'prefix-list', 'filter-list', 'password', 'ebgp-multihop', 'ttl-security', 'maximum-prefix', 'send-community', 'soft-reconfiguration', 'timers', 'route-reflector-client', 'default-originate', 'shutdown', 'description', 'activate'];
const NBH = { 'peer-group': 'Member of the peer-group', 'remove-private-as': 'Remove private AS number from outbound updates', 'allowas-in': 'Accept as-path with my AS present in it', 'remote-as': 'Specify a BGP neighbor', 'update-source': 'Source of routing updates', 'next-hop-self': 'Disable the next hop calculation for this neighbor', 'route-map': 'Apply route map to neighbor', 'prefix-list': 'Filter updates to/from this neighbor', 'filter-list': 'Establish BGP filters', password: 'Set a password', 'ebgp-multihop': 'Allow EBGP neighbors not on directly connected networks', 'ttl-security': 'BGP ttl security check', 'maximum-prefix': 'Maximum number of prefixes accepted from this peer', 'send-community': 'Send Community attribute to this neighbor', 'soft-reconfiguration': 'Per neighbor soft reconfiguration', timers: 'BGP per neighbor timers', 'route-reflector-client': 'Configure a neighbor as Route Reflector client', 'default-originate': 'Originate default route to this neighbor', shutdown: 'Administratively shut down this neighbor', description: 'Neighbor specific description', activate: 'Enable the Address Family for this Neighbor' };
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
    case 'ebgp-multihop': if (!n && N.ttl) return '% (simulateur) ebgp-multihop et ttl-security s\'excluent : retire d\'abord « neighbor ' + ipS + ' ttl-security ».'; N.mh = n ? null : (+a[2] || 255); return '';
    case 'ttl-security': { if (n) { N.ttl = null; return ''; } if (!/^hops$/i.test(a[2] || '')) return a[2] ? INV : '% Incomplete command.'; const h = +a[3]; if (!(h >= 1 && h <= 254)) return a[3] ? INV : '% Incomplete command.'; if (N.mh) return '% (simulateur) ebgp-multihop et ttl-security s\'excluent : retire d\'abord « neighbor ' + ipS + ' ebgp-multihop ».'; N.ttl = h; return ''; }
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
    case 'activate': return '';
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
      N[f] = n ? null : a[2]; return 'NOTE : politique enregistrée : elle ne s\'appliquera aux routes déjà échangées qu\'après « clear ip bgp * soft ».';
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
  C_(pre, (S, a) => showBgp(S, a), { rest: 1, ph: 'A.B.C.D', cr: 1 }),
  C_(pre + ' summary', S => showSum(S)),
  C_(pre + ' neighbors', (S, a) => showNbr(S, a), { rest: 1, ph: 'A.B.C.D [advertised-routes|received-routes|routes]', cr: 1 }),
  C_(pre + ' regexp', (S, a) => showFiltered(S, p => NS.asplMatch([{ act: 'permit', re: a.join(' ') }], p.as)), { rest: 1, ph: 'LINE' }),
  C_(pre + ' community', (S, a) => { const v = a.map(parseComm); if (v.some(x => x == null)) return INV; return showFiltered(S, p => v.length ? v.every(x => (p.cm || []).includes(x)) : (p.cm || []).length > 0); }, { rest: 1, ph: 'AA:NN|no-export|no-advertise', cr: 1 }),
  C_(pre + ' filter-list', (S, a) => { const l = R_(S).aspl[a[0]]; if (!a[0]) return '% Incomplete command.'; return showFiltered(S, p => NS.asplMatch(l, p.as)); }, { rest: 1, ph: '<1-500>' }),
  C_(pre + ' prefix-list', (S, a) => { const l = R_(S).pl[a[0]]; if (!a[0]) return '% Incomplete command.'; if (!l) return `% ${a[0]} does not exist`; return showFiltered(S, p => NS.plMatch(l, p.p, p.m)); }, { rest: 1, ph: 'WORD' }),
  C_(pre + ' rpki servers', S => showRpkiSrv(S)),
  C_(pre + ' peer-group', (S, a) => showPg(S, a[0]), { rest: 1, cr: 1, ph: 'WORD' }),
  C_(pre + ' paths', (S, a) => showPaths(S, a.join(' ')), { rest: 1, cr: 1, ph: 'LINE' }),
  C_(pre + ' quote-regexp', (S, a) => showFiltered(S, p => NS.asplMatch([{ act: 'permit', re: a.join(' ').replace(/^"|"$/g, '') }], p.as)), { rest: 1, ph: '"LINE"' }),
  C_(pre + ' cidr-only', S => showFiltered(S, p => { const f = p.p >>> 24, cm = f < 128 ? 8 : f < 192 ? 16 : 24; return bits(p.m) !== cm; })),
  C_(pre + ' rpki table', S => showRpkiTbl(S)),
];
const SHOW = [
  C_('show running-config', S => 'Building configuration...\n\nCurrent configuration : ' + runText(R_(S)).length + ' bytes\n' + runText(R_(S)), { rest: 1 }),
  C_('show startup-config', S => R_(S).startup ? `Using ${R_(S).startup.length} out of 33554432 bytes\n${R_(S).startup}` : 'startup-config is not present'),
  C_('show ip interface brief', S => ['Interface              IP-Address      OK? Method Status                Protocol', ...Object.values(R_(S).ifs).map(i => pad(longIf(i.name), 23) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + 'YES ' + pad(i.ip != null ? 'manual' : 'unset', 7) + pad(i.shut ? 'administratively down' : 'up', 22) + (i.shut ? 'down' : 'up'))].join('\n')),
  C_('show ip route', (S, a) => showRoute(S, a), { rest: 1, cr: 1, ph: 'A.B.C.D', sub: [['bgp', 'Border Gateway Protocol (BGP)'], ['connected', 'Connected'], ['static', 'Static routes'], ['summary', 'Summary of all routes']] }),
  ...SHOWBGP('show ip bgp'), ...SHOWBGP('show bgp ipv4 unicast'),
  C_('show ip prefix-list detail', (S, a) => plDetail(S, a[0]), { rest: 1, cr: 1, ph: 'WORD' }),
  C_('show ip bgp dampening parameters', S => R_(S).bgp && R_(S).bgp.damp ? ` dampening 15 750 2000 60 (DEFAULT)\n  Half-life time      : 15 mins       Decay Time       : 2320 secs\n  Max suppress penalty: 12000         Max suppress time: 60 mins\n  Suppress penalty    :  2000         Reuse penalty    : 750` : '% dampening not enabled for base'),
  C_('show ip bgp update-group', S => showUpg(S), { rest: 1, cr: 1 }),
  C_('show ip prefix-list', (S, a) => Object.entries(R_(S).pl).filter(([n]) => !a[0] || n === a[0]).map(([n, l]) => `ip prefix-list ${n}: ${l.length} entries\n` + l.slice().sort((x, y) => x.seq - y.seq).map(e => `   seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`).join('\n')).join('\n'), { rest: 1, cr: 1 }),
  C_('show route-map', (S, a) => showRm(S, a[0]), { rest: 1, cr: 1 }),
  C_('show ip as-path-access-list', S => Object.entries(R_(S).aspl).map(([n, l]) => `AS path access list ${n}\n` + l.map(e => `    ${e.act} ${e.re}`).join('\n')).join('\n'), { rest: 1, cr: 1 }),
  C_('show ip community-list', S => Object.entries(R_(S).cl || {}).map(([n, l]) => `${/^\d+$/.test(n) ? 'Community standard list ' + n : 'Named Community standard list ' + n}\n` + l.map(e => `    ${e.act} ${e.vals.map(v => commStr(v, R_(S).cnf.newfmt)).join(' ')}`).join('\n')).join('\n'), { rest: 1, cr: 1 }),
  C_('show ip protocols', S => showProto(S), { rest: 1, cr: 1 }),
  C_('show tcp brief', S => showTcp(S), { rest: 1, cr: 1 }),
  C_('show logging', S => ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'Log Buffer (8192 bytes):', ...R_(S).log].join('\n')),
  C_('show interfaces', (S, a) => showIf(S, a), { rest: 1, cr: 1, ph: '<interface>' }),
  C_('show version', S => showVer(S)),
  C_('show debugging', S => R_(S).dbg ? 'IP routing:\n  BGP updates debugging is on for address family: IPv4 Unicast' : ''),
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
  C_('debug ip bgp', S => debugCmd(S, true), { cr: 1 }),
  C_('undebug all', S => { if (R_(S).dbg) R_(S).dbg = false; return 'All possible debugging has been turned off'; }),
  C_('configure replace', (S, a) => { if (!/^nvram:startup-config$/i.test(a[0] || '')) return a[0] ? '%Error opening ' + a[0] + ' (No such file or directory)' : '% Incomplete command.'; if (!R_(S).startup) return '%Error opening nvram:startup-config (No such file or directory)'; S.pending = 'replace'; return { out: 'This will apply all necessary additions and deletions\nto replace the current running configuration with the\ncontents of the specified configuration file, which is\nassumed to be a complete configuration, not a partial\nconfiguration.', ask: 'Enter Y if you are sure you want to proceed. ? [no]: ' }; }, { rest: 1, ph: 'nvram:startup-config' }),
  C_('copy running-config startup-config', S => { S.pending = 'copy'; return { ask: 'Destination filename [startup-config]? ' }; })];
const ENDC = [C_('end', S => { S.mode = 'priv'; return ''; })];
const toConf = S => { S.mode = 'conf'; return ''; };
CMD.conf = [
  C_('hostname', (S, a, n) => { R_(S).host = n ? R_(S).name : a[0] || R_(S).host; return ''; }, { rest: 1 }),
  C_('interface', (S, a) => { const p = pIf(a); if (!p) return INV; const r = R_(S); if (!r.ifs[p.ifn]) { if (!p.ifn.startsWith('Lo')) return INV; r.ifs[p.ifn] = mkIf(p.ifn); } S.mode = 'if'; S.ctx.ifn = p.ifn; return ''; }, { rest: 1, ph: '<interface>' }),
  C_('ip route', (S, a, n) => { const p = ip2n(a[0]), m = ip2n(a[1]); if (p == null || m == null || !validMask(m)) return INV; const r = R_(S), pp = netOf(p, m); if (p !== pp) return '%Inconsistent address and mask'; if (n && a.length === 2) { r.routes = r.routes.filter(s => !(s.p === pp && s.m === m)); return ''; } let nh = null, ifn = null; const q = pIf(a.slice(2)); if (q) ifn = q.ifn; else { nh = ip2n(a[2]); if (nh == null) return a[2] ? INV : '% Incomplete command.'; } r.routes = r.routes.filter(s => !(s.p === pp && s.m === m && s.nh === nh && s.ifn === ifn)); if (!n) r.routes.push({ p: pp, m, nh, ifn }); return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D <next-hop|Null0>' }),
  C_('ip prefix-list', plCmd, { rest: 1, ph: 'NOM [seq N] permit|deny A.B.C.D/LEN [ge N] [le N]' }),
  C_('ip as-path access-list', (S, a, n) => { const r = R_(S), num = a[0], act = (a[1] || '').toLowerCase(); if (!num || !(+num >= 1 && +num <= 500)) return INV; if (!/^(permit|deny)$/.test(act) || !a[2]) { if (n && num && a.length === 1) { delete r.aspl[num]; return ''; } return a[1] ? INV : '% Incomplete command.'; } const re = a.slice(2).join(' '); try { NS.asplMatch([{ act, re }], []); new RegExp(re.replace(/_/g, '')); } catch (e) { return '% Invalid regular expression'; } const l = r.aspl[num] ||= []; const k = l.findIndex(e => e.re === re); if (k >= 0) l.splice(k, 1); if (!n) l.push({ act, re }); if (!l.length) delete r.aspl[num]; return ''; }, { rest: 1, ph: '<1-500> permit|deny REGEX' }),
  C_('ip community-list', clCmd, { rest: 1, ph: '<1-99>|standard NOM permit|deny AA:NN…' }),
  C_('ip bgp-community new-format', (S, a, n) => { R_(S).cnf.newfmt = !n; return ''; }),
  C_('route-map', (S, a, n) => { const r = R_(S), name = a[0]; if (!name) return '% Incomplete command.'; const act = (a[1] || 'permit').toLowerCase(); const seq = +(a[2] || 10); if (!/^(permit|deny)$/.test(act) || !(seq >= 0 && seq <= 65535)) return INV; if (n) { if (a.length === 1) delete r.rm[name]; else if (r.rm[name]) { delete r.rm[name][seq]; if (!Object.keys(r.rm[name]).length) delete r.rm[name]; } return ''; } const m = r.rm[name] ||= {}; m[seq] ||= { act, mpl: null, mas: null, mcl: null, mrp: null, set: {} }; m[seq].act = act; S.mode = 'rm'; S.ctx.rm = [name, seq]; return ''; }, { rest: 1, ph: 'NOM permit|deny <seq>' }),
  C_('router bgp', (S, a, n) => { const as = +a[0]; if (!(as >= 1 && as <= 4294967295)) return a[0] ? INV : '% Incomplete command.'; const r = R_(S); if (n) { if (r.bgp && r.bgp.asn === as) r.bgp = null; return ''; } if (r.bgp && r.bgp.asn !== as) return `% BGP is already running; AS is ${r.bgp.asn}`; r.bgp ||= mkBgp(as); S.mode = 'rtr'; return ''; }, { rest: 1, ph: '<1-4294967295>' }),
  ...ENDC, C_('exit', S => { S.mode = 'priv'; return ''; }),
];
CMD.if = [
  C_('ip address', (S, a, n) => { const i = R_(S).ifs[S.ctx.ifn]; if (n) { i.ip = i.mask = null; return ''; } const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null || m == null || !validMask(m)) return INV; i.ip = ip; i.mask = m; return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
  C_('shutdown', (S, a, n) => { R_(S).ifs[S.ctx.ifn].shut = !n; return ''; }), C_('description', (S, a, n) => { R_(S).ifs[S.ctx.ifn].desc = n ? '' : a.join(' '); return ''; }, { rest: 1 }),
  C_('exit', toConf), ...ENDC];
const netCmd = (S, a, n) => { const p = ip2n(a[0]); if (p == null) return INV; let m; if (/^mask$/i.test(a[1] || '')) { m = ip2n(a[2]); if (m == null || !validMask(m)) return INV; } else { const f = p >>> 24; m = f < 128 ? 0xFF000000 : f < 192 ? 0xFFFF0000 : 0xFFFFFF00; } const b = bgp(S), pp = netOf(p, m); b.nets = b.nets.filter(x => !(x.p === pp && x.m === m)); if (!n) b.nets.push({ p: pp, m }); return ''; };
const aggCmd = (S, a, n) => { const p = ip2n(a[0]), m = ip2n(a[1]); if (p == null || m == null || !validMask(m)) return INV; const b = bgp(S), pp = netOf(p, m); b.aggs = b.aggs.filter(x => !(x.p === pp && x.m === m)); if (!n) b.aggs.push({ p: pp, m, so: a.some(x => /^summ/i.test(x)) }); return ''; };
CMD.rtr = [
  C_('bgp router-id', (S, a, n) => { if (n) { bgp(S).rid = null; return ''; } const ip = ip2n(a[0]); if (ip == null) return INV; bgp(S).rid = ip; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('bgp default local-preference', (S, a, n) => { bgp(S).deflp = n ? 100 : (+a[0] || 100); return ''; }, { rest: 1, ph: '<0-4294967295>' }),
  C_('bgp log-neighbor-changes', () => ''),
  C_('bgp always-compare-med', (S, a, n) => { bgp(S).acm = !n; return ''; }),
  C_('bgp dampening', (S, a, n) => { bgp(S).damp = !n; return n ? '' : 'NOTE : le dampening (RFC 2439) pénalise les routes instables ; la RIPE-580 déconseille ses anciens réglages par défaut, trop sévères. À manier avec prudence.'; }, { rest: 1, cr: 1 }),
  C_('bgp bestpath as-path ignore', (S, a, n) => { bgp(S).asIgn = !n; return ''; }),
  C_('timers bgp', (S, a, n) => { const b = bgp(S); if (n) { b.ka = 60; b.hold = 180; return ''; } const ka = +a[0], hold = +a[1]; if (!(ka >= 0 && ka <= 65535) || !(hold >= 0 && hold <= 65535) || a[1] == null) return a[0] ? INV : '% Incomplete command.'; if (hold && hold < 3) return '% Hold time must be zero or at least 3 seconds'; b.ka = ka; b.hold = hold; return ''; }, { rest: 1, ph: '<0-65535> <0-65535>' }),
  C_('bgp rpki server', (S, a, n) => { // bgp rpki server tcp A.B.C.D port N refresh N
    if (!/^tcp$/i.test(a[0] || '')) return a[0] ? INV : '% Incomplete command.'; const ip = a[1]; if (ip2n(ip) == null) return a[1] ? INV : '% Incomplete command.';
    const b = bgp(S); if (n) { delete b.rpki[ip]; return ''; }
    if (!/^port$/i.test(a[2] || '')) return a[2] ? INV : '% Incomplete command.'; const port = +a[3]; if (!(port >= 1 && port <= 65535)) return INV;
    if (!/^refresh$/i.test(a[4] || '')) return a[4] ? INV : '% Incomplete command.'; const refresh = +a[5]; if (!(refresh >= 15 && refresh <= 3600)) return INV;
    b.rpki[ip] = { port, refresh }; return '';
  }, { rest: 1, ph: 'tcp A.B.C.D port <1-65535> refresh <15-3600>' }),
  C_('bgp bestpath prefix-validate', (S, a, n) => { const k = (a[0] || '').toLowerCase(); if (n) { bgp(S).pv = 'on'; return ''; } if ('allow-invalid'.startsWith(k) && k) bgp(S).pv = 'allow-invalid'; else if ('disable'.startsWith(k) && k) bgp(S).pv = 'disable'; else return INV; return ''; }, { rest: 1, sub: [['allow-invalid', 'Allow invalid prefixes to be considered for bestpath'], ['disable', 'Disable prefix validation for bestpath']] }),
  C_('neighbor', nbCmd, { rest: 1, ph: 'A.B.C.D' }),
  C_('network', netCmd, { rest: 1, ph: 'A.B.C.D mask A.B.C.D' }),
  C_('aggregate-address', aggCmd, { rest: 1, ph: 'A.B.C.D A.B.C.D [summary-only]' }),
  C_('maximum-paths', (S, a, n) => { const v = +a[0]; if (n) { bgp(S).mpaths = 1; return ''; } if (!(v >= 1 && v <= 32)) return INV; bgp(S).mpaths = v; return ''; }, { rest: 1, ph: '<1-32>' }),
  C_('redistribute', (S, a, n) => { const k = (a[0] || '').toLowerCase(); const src = k && 'connected'.startsWith(k) ? 'connected' : k && 'static'.startsWith(k) ? 'static' : null; if (!src) return '% Ce simulateur gère : redistribute connected|static'; if (n) delete bgp(S).redist[src]; else bgp(S).redist[src] = {}; return ''; }, { rest: 1, sub: [['connected', 'Connected'], ['static', 'Static routes']] }),
  C_('address-family ipv4', S => { S.mode = 'af'; return ''; }, { rest: 1, sub: [['unicast', 'Address Family modifier']], cr: 1 }),
  C_('exit', toConf), ...ENDC];
CMD.af = [C_('neighbor', nbCmd, { rest: 1, ph: 'A.B.C.D' }), C_('network', netCmd, { rest: 1 }), C_('aggregate-address', aggCmd, { rest: 1 }), C_('maximum-paths', (S, a, n) => CMD.rtr.find(c => c.w[0] === 'maximum-paths').f(S, a, n), { rest: 1 }), C_('exit-address-family', S => { S.mode = 'rtr'; return ''; }), C_('exit', S => { S.mode = 'rtr'; return ''; }), ...ENDC];
CMD.rm = [
  C_('match ip address prefix-list', (S, a, n) => { rmE(S).mpl = n ? null : a[0] || null; return a[0] || n ? '' : '% Incomplete command.'; }, { rest: 1, ph: 'NOM' }),
  C_('match as-path', (S, a, n) => { if (!n && !(+a[0] >= 1 && +a[0] <= 500)) return a[0] ? INV : '% Incomplete command.'; rmE(S).mas = n ? null : a[0]; return ''; }, { rest: 1, ph: '<1-500>' }),
  C_('match community', (S, a, n) => { rmE(S).mcl = n ? null : a[0] || null; return a[0] || n ? '' : '% Incomplete command.'; }, { rest: 1, ph: '<1-99>|NOM' }),
  C_('match rpki', (S, a, n) => { if (n) { rmE(S).mrp = null; return ''; } const k = (a[0] || '').toLowerCase(); const v = ['invalid', 'not-found', 'valid'].find(x => k && x.startsWith(k)); if (!v) return a[0] ? INV : '% Incomplete command.'; rmE(S).mrp = v; return ''; }, { rest: 1, sub: [['invalid', 'RPKI invalid state'], ['not-found', 'RPKI not-found state'], ['valid', 'RPKI valid state']] }),
  C_('set local-preference', (S, a, n) => { if (!n && !(+a[0] >= 0)) return a[0] ? INV : '% Incomplete command.'; rmE(S).set.lp = n ? null : +a[0]; return ''; }, { rest: 1, ph: '<0-4294967295>' }),
  C_('set metric', (S, a, n) => { if (!n && !(+a[0] >= 0)) return a[0] ? INV : '% Incomplete command.'; rmE(S).set.med = n ? null : +a[0]; return ''; }, { rest: 1, ph: '<0-4294967295>' }),
  C_('set weight', (S, a, n) => { if (!n && !(+a[0] >= 0 && +a[0] <= 65535)) return a[0] ? INV : '% Incomplete command.'; rmE(S).set.weight = n ? null : +a[0]; return ''; }, { rest: 1, ph: '<0-65535>' }),
  C_('set as-path prepend', (S, a, n) => { if (n) { delete rmE(S).set.prep; return ''; } const v = a.map(Number); if (!v.length || v.some(x => !(x >= 1 && x <= 4294967295))) return a.length ? INV : '% Incomplete command.'; rmE(S).set.prep = v; return ''; }, { rest: 1, ph: '<ASN> [<ASN>…]' }),
  C_('set community', setComm, { rest: 1, ph: 'AA:NN [AA:NN…] [additive] | no-export | no-advertise | none' }),
  C_('exit', toConf), ...ENDC];

const HELP = { show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', router: 'Enable a routing process', bgp: 'Border Gateway Protocol (BGP)', neighbor: 'Specify a neighbor router', network: 'Specify a network to announce via BGP', 'route-map': 'Route map tag', 'prefix-list': 'Build a prefix list', 'as-path': 'BGP autonomous system path filter', 'aggregate-address': 'Configure BGP aggregate entries', match: 'Match values from routing table', set: 'Set values in destination routing protocol', summary: 'Summary of BGP neighbor status', neighbors: 'Detailed information on TCP and BGP neighbor connections', 'local-preference': 'BGP local preference path attribute', metric: 'Metric value for destination routing protocol', weight: 'BGP weight for routing table', prepend: 'Prepend to the as-path', route: 'IP routing table', redistribute: 'Redistribute information from another routing protocol', interface: 'Select an interface to configure',
  ip: 'Global IP configuration subcommands', end: 'Exit from configure mode', exit: 'Exit from the EXEC', hostname: 'Set system\'s network name', 'address-family': 'Enter Address Family command mode', no: 'Negate a command or set its defaults', disable: 'Turn off privileged commands', terminal: 'Set terminal line parameters', write: 'Write running configuration to memory, network, or terminal', memory: 'Write to NV memory', copy: 'Copy from one file to another', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', logging: 'Show the contents of logging buffers', 'router-id': 'Override configured router identifier (peers will reset)', 'log-neighbor-changes': 'Log neighbor up/down and reset reason', default: 'Configure BGP defaults', shutdown: 'Shutdown the selected interface', description: 'Interface specific description', 'exit-address-family': 'Exit from Address Family configuration mode',
  rpki: 'Configure RPKI', detail: 'Detail of prefix lists', dampening: 'Enable route-flap dampening', 'update-group': 'Display information on update-groups', parameters: 'Details of configured dampening parameters', 'peer-group': 'Display information on peer-groups', paths: 'Path information', 'quote-regexp': 'Display routes matching the AS path "regular expression"', 'cidr-only': 'Display only routes with non-natural netmasks', 'always-compare-med': 'Allow comparing MED from different neighbors', timers: 'Adjust routing timers', policy: 'Display policies configured for the neighbor', debug: 'Debugging functions (see also \'undebug\')', undebug: 'Disable debugging functions (see also \'debug\')', updates: 'BGP updates', all: 'Enable all debugging', archive: 'Archive functions', differences: 'Contextual diff of two configurations', replace: 'Replace the running-config with a new config file', interfaces: 'Interface status and configuration', version: 'System hardware and software status', debugging: 'State of each debugging option', config: 'Archive config functions', servers: 'Display RPKI cache server information', table: 'Display RPKI table entries', regexp: 'Display routes matching the AS path regular expression', community: 'Display routes matching the communities', 'filter-list': 'Display routes conforming to the filter-list', 'community-list': 'Add a community list entry', 'bgp-community': 'format for BGP community', 'new-format': 'select aa:nn format for BGP community', 'maximum-paths': 'Forward packets over multiple paths', bestpath: 'Change the default bestpath selection', 'prefix-validate': 'Configure prefix validation', server: 'Configure RPKI cache server', protocols: 'IP routing protocol process parameters and statistics', tcp: 'Status of TCP connections', brief: 'Brief display', clock: 'Display the system clock', ipv4: 'Address family', unicast: 'Address Family modifier',
  'show ip': 'IP information', 'show ip interface': 'IP interface status and configuration', 'show ip prefix-list': 'List IP prefix lists', 'show ip as-path-access-list': 'List AS path access lists', 'show ip community-list': 'List community-list', 'show route-map': 'route-map information', 'show bgp': 'BGP information', 'conf ip': 'Global IP configuration subcommands', 'conf route-map': 'Create route-map or enter route-map command mode', 'rtr exit': 'Exit from routing protocol configuration mode', 'if exit': 'Exit from interface configuration mode', 'rm exit': 'Exit from route-map configuration mode', 'rm match': 'Match values from routing table', 'if ip': 'Interface Internet Protocol config commands', 'clear ip': 'IP', 'match ip': 'IP specific information', 'match as-path': 'Match BGP AS path list', 'match community': 'Match BGP community list', 'match rpki': 'Match RPKI state of route', 'set as-path': 'Prepend string for a BGP AS-path attribute', 'set community': 'BGP community attribute', 'set metric': 'Metric value for destination routing protocol', 'match ip address': 'Match address of route or match packet', 'ip address': 'Set the IP address of an interface', 'ip route': 'Establish static routes', 'show ip bgp': 'BGP information', 'clear ip bgp': 'Clear BGP connections', 'bgp rpki': 'Configure RPKI', 'bgp bestpath': 'Change the default bestpath selection' };

// ---------------------------------------------------------------- analyse de la ligne
function prompt(S) { if (S.kind === 'linux') return lxPrompt(S); if (S.pending && S.pending.k === 'ping') return PINGQ[S.pending.i][1]; return S.pending === 'copy' ? 'Destination filename [startup-config]? ' : S.pending === 'replace' ? 'Enter Y if you are sure you want to proceed. ? [no]: ' : R_(S).host + MODES[S.mode]; }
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
  if (S.kind === 'linux') return lxExec(S, line);
  if (S.pending === 'replace') { S.pending = null; if (!/^y(es)?$/i.test(line.trim())) return { out: '' }; const r = R_(S); NS.cfgReplace(L, S.rn, r.startup); compute(L); return { out: 'Total number of passes: 1\nRollback Done' }; }
  if (S.pending && S.pending.k === 'ping') return extPing(S, line);
  if (S.pending === 'copy') { S.pending = null; const ans = line.trim(); if (ans && !/^startup-config$/i.test(ans)) return { out: '%Error opening ' + ans + ' (Permission denied)' }; return { out: saveCfg(S) }; }
  const [cmd, ...pp] = line.split('|'); let t = tok(cmd); if (!t.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = S.mode, ctx = S.ctx; S.mode = 'priv'; const r = exec(S, t.slice(1).join(' ') + (pp.length ? '|' + pp.join('|') : '')); if (S.mode === 'priv') { S.mode = sv; S.ctx = ctx; } return r; }
  let neg = false;
  if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); if (!t.length) return { out: '% Incomplete command.' }; }
  if (mode === 'rtr' && neg && /^bgp$/i.test(t[0]) && /^def/i.test(t[1] || '') && /^ipv4/i.test(t[2] || '')) return { out: '' };
  if (mode === 'priv' && /^no$/i.test(t[0]) && /^deb/i.test(t[1] || '')) { const r = R_(S); r.dbg = false; return { out: /^all$/i.test(t[2] || '') ? 'All possible debugging has been turned off' : 'BGP updates debugging is off for address family: IPv4 Unicast' }; }
  if (!isCfg(mode) && /^wr(i(te?)?)?$/i.test(t[0]) && t.length === 1) return { out: mode === 'priv' ? saveCfg(S) : '% Commande disponible en mode privilégié — tape « enable » d\'abord.' };
  let res = resolveCmd(CMD[mode] || [], t);
  if (!res.c && mode !== 'conf' && isCfg(mode)) { const r2 = resolveCmd(CMD.conf, t); if (r2.c && r2.c.w[0] !== 'exit' && r2.c.w[0] !== 'end') { S.mode = 'conf'; res = r2; } }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(CMD.priv, t); if (r3.c) return { out: '% Commande disponible en mode privilégié — tape « enable » d\'abord.' }; }
  if (!res.c) { if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (res.err === 'inc') return { out: '% Incomplete command.' }; return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)) }; }
  if (mode === 'rtr' && !bgp(S)) S.mode = 'conf';
  let o = res.c.f(S, res.args, neg);
  if (o && typeof o === 'object') return o;
  if (o === INV) o = caret(S, (neg ? 'no ' : '') + cmd, t.length - 1 + (neg ? 1 : 0));
  o = o || '';
  if (L.quiet && /^NOTE : politique/.test(o)) o = '';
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
function help(S, line) { if (S.kind === 'linux') return lxCmd(S, ['help']).out; if (S.pending) return ''; const o = words(S, line); if (!o.size) return '% Unrecognized command'; const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)); const w = Math.max(...ks.map(k => k.length)) + 2; return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n'); }
function complete(S, line) { if (S.kind === 'linux') return lxComplete(S, line); if (S.pending || /\s$/.test(line) || !line.trim()) return null; const o = [...words(S, line).keys()].filter(k => !/^[<A-Z[*]/.test(k)); const t = tok(line), last = t[t.length - 1]; if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' '; return null; }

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
  if (e.code === 'B') return `${lead} [${e.ad}/${e.path.med || 0}] via ${n2ip(e.nh)}, ${age(S, S.rn + '|' + e.path.from)}`;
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
    o.push(`  Known via "bgp ${R_(S).bgp.asn}", distance ${e.ad}, metric ${p.med || 0}`, ...(p.as.length ? [`  Tag ${p.as[0]}, type ${p.ebgp ? 'external' : 'internal'}`] : [`  Type ${p.ebgp ? 'external' : 'internal'}`]), `  Last update from ${n2ip(e.nh)} ${ag} ago`, '  Routing Descriptor Blocks:', `  * ${n2ip(e.nh)}, from ${p.from}, ${ag} ago`, `      opaque_ptr 0x7F1C3A2E8D40 `, `      Route metric is ${p.med || 0}, traffic share count is 1`, `      AS Hops ${p.as.length}`, ...(p.as.length ? [`      Route tag ${p.as[0]}`] : []), '      MPLS label: none');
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
const rpkiOn = S => (S.L.c.rpki[S.rn] || []).some(s => s.up);
function line(S, p, isBest, first) {
  const st = (p.supp ? 's' : p.valid ? '*' : ' ') + (isBest ? '>' : ' ') + (p.ebgp || p.local ? ' ' : 'i');
  const lp = (!p.ebgp && !p.local) || p.lpSet ? p.lp : '';
  const rv = rpkiOn(S) ? (p.rv || 'N') : ' ';
  return `${rv}${pad(st, 4)}${pad(first ? pk(p.p, p.m) : '', 17)}${pad(p.local ? '0.0.0.0' : n2ip(p.nh), 20)}${lpad(p.med == null ? '' : p.med, 6)}${lpad(lp, 7)}${lpad(p.w, 7)} ${[...p.as].join(' ')}${p.as.length ? ' ' : ''}${p.o}`;
}
const same = (x, y) => !!x && !!y && x.from === y.from && x.nh === y.nh;
const TBLHDR = ['Status codes: s suppressed, d damped, h history, * valid, > best, i - internal,', '              r RIB-failure, S Stale, m multipath, b backup-path, f RT-Filter,', '              x best-external, a additional-path, c RIB-compressed,', '              t secondary path, L long-lived-stale,', 'Origin codes: i - IGP, e - EGP, ? - incomplete', 'RPKI validation codes: V valid, I invalid, N Not found', '', '     Network          Next Hop            Metric LocPrf Weight Path'];
const tblHead = (S, r) => [`BGP table version is ${S.L.st.ver}, local router ID is ${n2ip(rid(r))}`, ...TBLHDR];
const byPfx = (x, y) => ip2n(x.split('/')[0]) - ip2n(y.split('/')[0]) || +x.split('/')[1] - +y.split('/')[1];
const RVN = { V: 'valid', I: 'invalid', N: 'not found' };
function showBgp(S, a) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const T = S.L.c.tbl[S.rn] || {};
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
      const isB = same(p, e.best), supp = isB && S.L.c.best[S.rn][k]?.supp;
      o.push('  Refresh Epoch 1', `  ${p.as.length ? p.as.join(' ') : 'Local'}${p.agg ? ', (aggregated by ' + r.bgp.asn + ' ' + n2ip(rid(r)) + ')' : ''}${supp ? ', (suppressed due to aggregation)' : ''}${p.sri ? ', (received-only)' : ''}`,
        `    ${p.local ? '0.0.0.0 from 0.0.0.0 (' + n2ip(rid(r)) + ')' : `${n2ip(p.nh)}${p.valid ? '' : ' (inaccessible)'} from ${p.from} (${n2ip(p.prid)})`}`,
        `      Origin ${{ i: 'IGP', e: 'EGP', '?': 'incomplete' }[p.o]}${p.med == null ? '' : ', metric ' + p.med}, localpref ${p.lp}${p.w ? ', weight ' + p.w : ''}${p.valid ? ', valid' : ''}, ${p.local ? (p.agg ? 'aggregated, local, atomic-aggregate' : 'sourced, local') : p.ebgp ? 'external' : 'internal'}${isB ? ', best' : ''}`,
        ...((p.cm || []).length ? [`      Community: ${p.cm.map(v => commStr(v, r.cnf.newfmt)).join(' ')}`] : []),
        `      rx pathid: 0, tx pathid: ${isB ? '0x0' : '0'}`,
        ...(rpkiOn(S) ? [`      RPKI State ${RVN[p.rv || 'N']}${p.rv === 'I' && r.bgp.pv === 'on' ? ' (not eligible for bestpath)' : ''}`] : []));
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
    e.list.forEach(p => { if (!keep(p)) return; const isB = same(p, e.best); o.push(line(S, { ...p, supp: isB && S.L.c.best[S.rn][k]?.supp }, isB, first)); first = false; n++; });
  }
  return n ? o.join('\n') : '';
}
function showSum(S) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const T = S.L.c.tbl[S.rn] || {}, nN = Object.keys(T).length, nP = Object.values(T).reduce((x, e) => x + e.list.length, 0);
  const o = [`BGP router identifier ${n2ip(rid(r))}, local AS number ${r.bgp.asn}`, `BGP table version is ${S.L.st.ver}, main routing table version ${S.L.st.ver}`];
  if (nN) o.push(`${nN} network entries using ${nN * 248} bytes of memory`, `${nP} path entries using ${nP * 136} bytes of memory`, `${Math.max(1, nN)}/${nN} BGP path/bestpath attribute entries using ${nN * 296} bytes of memory`, `${nN} BGP AS-PATH entries using ${nN * 48} bytes of memory`, `BGP using ${nN * 248 + nP * 136 + nN * 344} total bytes of memory`, `BGP activity ${nN}/0 prefixes, ${nP}/0 paths, scan interval 60 secs`);
  if (rpkiOn(S)) { const t = Object.values(T).flatMap(e => e.list); o.push(`${t.filter(p => p.rv === 'V').length} valid, ${t.filter(p => p.rv === 'I').length} invalid, ${t.filter(p => !p.rv || p.rv === 'N').length} not-found paths (RPKI)`); }
  o.push('', 'Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd');
  for (const [ip, n] of Object.entries(r.bgp.nb).sort((x, y) => ip2n(x[0]) - ip2n(y[0]))) {
    const s = S.L.c.sess[S.rn][ip]; const up = s.st === 'Established';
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
  if (!up && s.why) o.push(`  (simulateur) raison : ${s.why}`);
  o.push(`  Last read ${up ? '00:00:12' : 'never'}, last write ${up ? '00:00:17' : 'never'}, hold time is ${up ? s.hold : n.hold ?? 180}, keepalive interval is ${up ? s.ka : n.ka ?? 60} seconds`);
  if (n.ka != null) o.push(`  Configured hold time is ${n.hold}, keepalive interval is ${n.ka} seconds`);
  if (up) o.push('  Neighbor sessions:', '    1 active, is not multisession capable (disabled)', '  Neighbor capabilities:', '    Route refresh: advertised and received(new)', '    Four-octets ASN Capability: advertised and received', '    Address family IPv4 Unicast: advertised and received', '    Enhanced Refresh Capability: advertised and received', '    Multisession Capability: ', '    Stateful switchover support enabled: NO for session 1');
  o.push('  Message statistics:', '    InQ depth is 0', '    OutQ depth is 0', '    ', '                         Sent       Rcvd',
    `    Opens:              ${lpad(up ? 1 : 0, 6)}     ${lpad(up ? 1 : 0, 6)}`, `    Notifications:      ${lpad(0, 6)}     ${lpad(0, 6)}`, `    Updates:            ${lpad(up ? sent + 1 : 0, 6)}     ${lpad(up ? rcv + 1 : 0, 6)}`, `    Keepalives:         ${lpad(up ? 14 : 0, 6)}     ${lpad(up ? 14 : 0, 6)}`, `    Route Refresh:      ${lpad(0, 6)}     ${lpad(0, 6)}`, `    Total:              ${lpad(up ? sent + 16 : 0, 6)}     ${lpad(up ? rcv + 16 : 0, 6)}`,
    '  Do log neighbor state changes (via global configuration)', `  Default minimum time between advertisement runs is ${ibgp ? 0 : 30} seconds`, '', ' For address family: IPv4 Unicast');
  if (up) o.push('  Session: ' + x, `  BGP table version ${S.L.st.ver}, neighbor version ${S.L.st.ver}/0`, '  Output queue size : 0', '  Index 1, Advertise bit 0', '  1 update-group member');
  if (n.rrc) o.push('  Route-Reflector Client');
  if (n.nhs) o.push('  NEXT_HOP is always this router for eBGP paths');
  if (n.sc) o.push(n.sc === 'both' ? '  Community attribute sent to this neighbor' + '\n  Extended-community attribute sent to this neighbor' : '  Community attribute sent to this neighbor');
  if (n.sri) o.push('  Inbound soft reconfiguration allowed');
  if (n.plIn || n.flIn || n.rmIn) o.push('  Inbound path policy configured'); if (n.plOut || n.flOut || n.rmOut) o.push('  Outbound path policy configured');
  for (const [f, t] of [['plIn', 'Incoming update prefix filter list is '], ['plOut', 'Outgoing update prefix filter list is '], ['flIn', 'Incoming update AS path filter list is '], ['flOut', 'Outgoing update AS path filter list is '], ['rmIn', 'Route map for incoming advertisements is '], ['rmOut', 'Route map for outgoing advertisements is ']]) if (n[f]) o.push('  ' + t + n[f]);
  if (n.defOrig) o.push('  Default information originate, default sent');
  o.push('  Slow-peer detection is disabled', '  Slow-peer split-update-group dynamic is disabled', '                                 Sent       Rcvd', '  Prefix activity:               ----       ----',
    `    Prefixes Current:          ${lpad(sent, 6)}     ${lpad(rcv, 6)}${rcv ? ` (Consumes ${rcv * 128} bytes)` : ''}`, `    Prefixes Total:            ${lpad(sent, 6)}     ${lpad(rcv, 6)}`, `    Implicit Withdraw:         ${lpad(0, 6)}     ${lpad(0, 6)}`, `    Explicit Withdraw:         ${lpad(0, 6)}     ${lpad(0, 6)}`, `    Used as bestpath:          ${lpad('n/a', 6)}     ${lpad(rib, 6)}`, `    Used as multipath:         ${lpad('n/a', 6)}     ${lpad(0, 6)}`);
  if (n.gs) o.push(`  Graceful Shutdown Timer running, schedule to reset the peer in ${hms(n.gs.left)} seconds`, ...(n.gs.cm != null ? [`  Graceful Shutdown Community set to ${commStr(n.gs.cm, true)}`] : []), ...(n.gs.lp != null ? [`  Graceful Shutdown Localpref set to ${n.gs.lp}`] : []));
  if (n.maxp) o.push(`  Maximum prefixes allowed ${n.maxp.n}${n.maxp.wo ? ' (warning-only configured)' : ''}`, `  Threshold for warning message ${n.maxp.thr || 75}%${n.maxp.rs ? `, restart interval ${n.maxp.rs} min` : ''}`);
  o.push('  Number of NLRIs in the update sent: max ' + sent + ', min 0', '  Last detected as dynamic slow peer: never', '  Dynamic slow peer recovered: never', '  Refresh Epoch: 1', '  Last Sent Refresh Start-of-rib: never', '  Last Sent Refresh End-of-rib: never', '', `  Address tracking is enabled, the RIB does ${lpm(NS.baseRib(r), ip2n(x)) ? '' : 'not '}have a route to ${x}`,
    `  Connections established ${up ? 1 : 0}; dropped 0`, `  Last reset ${S.L.st.pfx[k] ? '00:00:05, due to Maximum Number of Prefixes Reached' : 'never'}`);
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
    if ('received-routes'.startsWith(k)) { if (!r.bgp.nb[ip].sri) return `% Inbound soft reconfiguration not enabled on ${ip}`; const list = (S.L.c.rcv[kk] || []).map(p => ({ ...p, valid: true, rv: rpkiOn(S) ? NS.validate(NS.rpkiOf(S.L, r).flatMap(z => z.roas), p.p, p.m, p.as[p.as.length - 1] || 0) : null })); return list.length ? [...tblHead(S, r), ...list.sort((x, y) => x.p - y.p || x.m - y.m).map(p => line(S, p, false, true)), '', `Total number of prefixes ${list.length} `].join('\n') : ''; }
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
function showRpkiSrv(S) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const L = S.L.c.rpki[S.rn] || []; if (!L.length) return '';
  return L.map(s => s.up
    ? `BGP SOVC neighbor is ${s.ip}/${s.port} connected to port ${s.port}\nFlags 64, Refresh time is ${s.refresh}, Serial number is ${s.serial}, Session ID is 4021\nInQ has 0 messages, OutQ has 0 messages, formatted msg 0\nSession IO flags 3, Session flags 4008\n Neighbor Statistics:\n  Prefixes ${s.roas.length}\n  Connection attempts: 1\n  Connection failures: 0\n  Errors sent: 0\n  Errors received: 0\n\nConnection state is ESTAB, I/O status: 1, unread input bytes: 0\nConnection is ECN Disabled\nMininum incoming TTL 0, Outgoing TTL 255\nLocal host: ${n2ip((NS.baseRib(r).find(e => e.code === 'C' && netOf(ip2n(s.ip), e.m) === e.p) || {}).ifn ? r.ifs[NS.baseRib(r).find(e => e.code === 'C' && netOf(ip2n(s.ip), e.m) === e.p).ifn].ip : rid(r))}, Local port: 37122\nForeign host: ${s.ip}, Foreign port: ${s.port}`
    : `BGP SOVC neighbor is ${s.ip}/${s.port} connected to port ${s.port}\nFlags 0, Refresh time is ${s.refresh}, Serial number is 0, Session ID is 0\nInQ has 0 messages, OutQ has 0 messages, formatted msg 0\nSession IO flags 0, Session flags 4000\n Neighbor Statistics:\n  Prefixes 0\n  Connection attempts: 12\n  Connection failures: 12\n  Errors sent: 0\n  Errors received: 0\n  (simulateur) raison : ${s.why}\n\nConnection state is CLOSED`).join('\n\n');
}
function showRpkiTbl(S) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const roas = (S.L.c.rpki[S.rn] || []).filter(s => s.up).flatMap(s => s.roas.map(x => ({ ...x, port: s.port })));
  if (!roas.length) return '';
  return [`${roas.length} BGP sovc network entries using ${roas.length * 160} bytes of memory`, `${roas.length} BGP sovc record entries using ${roas.length * 32} bytes of memory`, '', 'Network              Maxlen     Origin-AS  Source  Neighbor',
    ...roas.sort((x, y) => x.p - y.p || x.len - y.len).map(x => pad(`${n2ip(x.p)}/${x.len}`, 21) + pad(x.max, 11) + pad(x.as, 11) + pad(0, 8) + `${x.src}/${x.port}`)].join('\n');
}
function showRm(S, name) {
  const r = R_(S);
  return Object.entries(r.rm).filter(([n]) => !name || n === name).map(([n, m]) => Object.entries(m).sort((x, y) => +x[0] - +y[0]).map(([s, e]) => `route-map ${n}, ${e.act}, sequence ${s}\n  Match clauses:\n${e.mpl ? '    ip address prefix-lists: ' + e.mpl + ' \n' : ''}${e.mas ? '    as-path (as-path filter): ' + e.mas + ' \n' : ''}${e.mcl ? '    community (community-list filter): ' + e.mcl + ' \n' : ''}${e.mrp ? '    rpki ' + e.mrp + '\n' : ''}  Set clauses:\n${e.set.lp != null ? '    local-preference ' + e.set.lp + '\n' : ''}${e.set.med != null ? '    metric ' + e.set.med + '\n' : ''}${e.set.weight != null ? '    weight ' + e.set.weight + '\n' : ''}${e.set.prep ? '    as-path prepend ' + e.set.prep.join(' ') + '\n' : ''}${e.set.cm ? '    community ' + (e.set.cm.none ? 'none' : e.set.cm.vals.map(v => commStr(v, r.cnf.newfmt)).join(' ') + (e.set.cm.add ? ' additive' : '')) + '\n' : ''}  Policy routing matches: 0 packets, 0 bytes`).join('\n')).join('\n');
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
  for (const s of S.L.c.rpki[S.rn] || []) if (s.up) o.push(`7F1C3A90  ${pad('*.37122', 28)}${pad(s.ip + '.' + s.port, 28)}ESTAB`);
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
  const res = ping(S.L, S.rn, dst, src), ok = res === '!', n = Math.min(cnt, 400);
  const marks = (ok ? '!' : res === 'U' ? 'U.' : '.').repeat(n).slice(0, n).replace(/(.{70})/g, '$1\n').trimEnd();
  return `Type escape sequence to abort.\nSending ${cnt}, ${size}-byte ICMP Echos to ${n2ip(dst)}, timeout is 2 seconds:${src != null ? '\nPacket sent with a source address of ' + n2ip(src) : ''}\n${marks}\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? cnt : 0}/${cnt})${ok ? ', round-trip min/avg/max = 12/16/22 ms' : ''}`;
}
function doTrace(S, a) { const dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host or address, or protocol not running.'; const si = a.findIndex(x => /^so/i.test(x)); if (si >= 0) { const v = a.slice(si + 1), p = pIf(v); if (!(ip2n(v[0] || '') != null || (p && R_(S).ifs[p.ifn]))) return '% Invalid source address- IP address not on any of our up interfaces'; } const w = walk(S.L, S.rn, dst); const o = ['Type escape sequence to abort.', `Tracing the route to ${n2ip(dst)}`, 'VRF info: (vrf in name/id, vrf out name/id)']; w.hops.forEach((h, i) => { const r = S.L.R[h.r]; o.push(`  ${i + 1} ${n2ip(h.ip)} ${r.bgp ? '[AS ' + r.bgp.asn + '] ' : ''}${8 + i * 4} msec ${9 + i * 4} msec ${8 + i * 4} msec`); }); if (!w.ok) o.push(`  ${w.hops.length + 1}  *  *  *`); return o.join('\n'); }

// ---------------------------------------------------------------- exploitation : debug, archive / rollback, interfaces, version
function showIf(S, a) {
  const r = R_(S); let list = Object.values(r.ifs);
  if (a.length) { const p = pIf(a); if (!p || !r.ifs[p.ifn]) return INV; list = [r.ifs[p.ifn]]; }
  const mac = (k) => `5254.00${(r.name.charCodeAt(0) * 7 % 256).toString(16).padStart(2, '0')}.${(r.name.charCodeAt(r.name.length - 1) * 13 % 256).toString(16).padStart(2, '0')}${k.toString(16).padStart(2, '0')}`;
  return list.map((i, k) => {
    const up = !i.shut, lo = i.name.startsWith('Lo'), st = up ? 'up' : 'administratively down', lp = up ? 'up' : 'down';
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
  return [`Cisco IOS XE Software, Version 17.12.04`, `Cisco IOS Software [Dublin], Virtual XE Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc2)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', '', 'ROM: IOS-XE ROMMON', '', `${r.host} uptime is 41 days, 7 hours, 12 minutes`, 'Uptime for this control processor is 41 days, 7 hours, 13 minutes', 'System returned to ROM by reload', 'System image file is "bootflash:packages.conf"', 'Last reload reason: Reload Command', '', 'License Level: network-advantage', 'License Type: Perpetual', 'Next reload license Level: network-advantage', '', 'cisco C8000V (VXE) processor (revision VXE) with 2010612K/3075K bytes of memory.', 'Processor board ID 9TQ8L2X4K1A', 'Router operating mode: Autonomous', `${Object.values(r.ifs).filter(i => !i.name.startsWith('Lo')).length} Gigabit Ethernet interfaces`, '32768K bytes of non-volatile configuration memory.', '3965112K bytes of physical memory.', '11526143K bytes of virtual hard disk at bootflash:.', '', 'Configuration register is 0x2102'].join('\n');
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
// ================================================================ shell Debian 13 (hôte rpki01 : Routinator, systemd, iproute2)
const HOME = '/home/quentin';
const lxSession = (L, rn) => ({ L, rn, kind: 'linux', cwd: HOME, root: false, noHelpKey: true, code: 0 });
function lxPrompt(S) { const h = S.L.R[S.rn], home = S.root ? '/root' : HOME; const cwd = S.cwd === home ? '~' : S.cwd.startsWith(home + '/') ? '~' + S.cwd.slice(home.length) : S.cwd; return `${S.root ? 'root' : 'quentin'}@${h.host}:${cwd}${S.root ? '#' : '$'} `; }
function lxLex(line) { // mots (guillemets simples / doubles) et opérateurs | && ; > >>
  const t = []; let i = 0, cur = null, q = false;
  const push = () => { if (cur !== null) { t.push({ w: cur, q }); cur = null; q = false; } };
  while (i < line.length) {
    const c = line[i];
    if (c === "'" || c === '"') { const j = line.indexOf(c, i + 1); if (j < 0) return { err: `bash: unexpected EOF while looking for matching \`${c}'` }; cur = (cur || '') + line.slice(i + 1, j); q = true; i = j + 1; continue; }
    if (/\s/.test(c)) { push(); i++; continue; }
    if (line.startsWith('2>&1', i)) { push(); i += 4; continue; }
    if (line.startsWith('2>', i) && (cur === null)) { push(); i += 2; while (i < line.length && /\s/.test(line[i])) i++; while (i < line.length && !/\s/.test(line[i])) i++; continue; }
    const op = ['&&', '>>', '||', '|', ';', '>'].find(o => line.startsWith(o, i));
    if (op) { push(); t.push({ op }); i += op.length; continue; }
    if (c === '\\' && i + 1 < line.length) { cur = (cur || '') + line[i + 1]; i += 2; continue; }
    cur = (cur || '') + c; i++;
  }
  push(); return { t };
}
const lxPath = (S, p) => { const home = S.root ? '/root' : HOME; if (!p || p === '~') return home; if (p.startsWith('~/')) p = home + p.slice(1); if (!p.startsWith('/')) p = S.cwd.replace(/\/$/, '') + '/' + p; const o = []; for (const x of p.split('/')) { if (!x || x === '.') continue; if (x === '..') o.pop(); else o.push(x); } return '/' + o.join('/'); };
const lxDirs = h => { const d = new Set(['/', '/etc', '/home', HOME, '/root', '/var', '/var/lib', '/usr', '/usr/bin', '/tmp']); for (const p of Object.keys(h.fs)) { const a = p.split('/'); for (let k = 2; k < a.length; k++) d.add(a.slice(0, k).join('/')); } return d; };
const canWrite = (S, p) => S.root || p.startsWith(HOME + '/') || p.startsWith('/tmp/');
const lxErr = (out, code = 1) => ({ out, code });
const svcName = a => (a || '').replace(/\.service$/, '');

function lxSystemctl(S, a) {
  const h = R_(S), act = a[0], name = svcName(a.find((x, i) => i > 0 && !x.startsWith('-')));
  if (!act) return lxErr('Too few arguments.');
  if (['status', 'start', 'stop', 'restart', 'reload', 'is-active', 'is-enabled', 'enable'].includes(act) && !name) return lxErr('Too few arguments.');
  const sv = h.svc[name];
  if (!sv && act !== 'daemon-reload') return act === 'status' ? lxErr(`Unit ${name}.service could not be found.`, 4) : lxErr(`Failed to ${act} ${name}.service: Unit ${name}.service not found.`, 5);
  if (['start', 'stop', 'restart', 'reload', 'enable', 'daemon-reload'].includes(act) && !S.root) return lxErr(`Failed to ${act === 'daemon-reload' ? 'reload daemon' : act + ' ' + name + '.service'}: Interactive authentication required.\nSee system logs and 'systemctl status ${name}.service' for details.`);
  if (act === 'daemon-reload' || act === 'enable') return { out: '', code: 0 };
  if (act === 'is-active') return { out: sv.active ? 'active' : sv.failed ? 'failed' : 'inactive', code: sv.active ? 0 : 3 };
  if (act === 'is-enabled') return { out: 'enabled', code: 0 };
  if (act === 'status') {
    const d = new Date(sv.since), when = `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${[d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':')} CET`;
    const ago = Math.max(1, Math.round((Date.now() - sv.since) / 1000)), agoS = ago < 60 ? `${ago}s` : ago < 3600 ? `${Math.floor(ago / 60)}min ${ago % 60}s` : ago < 86400 ? `${Math.floor(ago / 3600)}h ${Math.floor(ago % 3600 / 60)}min` : `${Math.floor(ago / 86400)} days`;
    const o = [`${sv.active ? '●' : sv.failed ? '×' : '○'} ${sv.unit} - ${sv.desc}`, `     Loaded: loaded (/usr/lib/systemd/system/${sv.unit}; enabled; preset: enabled)`,
      `     Active: ${sv.active ? `active (running) since ${when}; ${agoS} ago` : sv.failed ? `failed (Result: exit-code) since ${when}; ${agoS} ago` : `inactive (dead) since ${when}; ${agoS} ago`}`,
      '       Docs: man:routinator(1)'];
    if (sv.active) o.push(`   Main PID: ${sv.pid} (routinator)`, '      Tasks: 9 (limit: 4652)', '     Memory: 612.4M (peak: 1.1G)', '        CPU: 41.237s', `     CGroup: /system.slice/${sv.unit}`, `             └─${sv.pid} /usr/bin/routinator --config /etc/routinator/routinator.conf --syslog server`);
    else if (sv.failed) o.push(`    Process: ${sv.pid} ExecStart=/usr/bin/routinator --config /etc/routinator/routinator.conf --syslog server (code=exited, status=1/FAILURE)`, `   Main PID: ${sv.pid} (code=exited, status=1/FAILURE)`, '        CPU: 12ms');
    o.push('', ...h.jr.slice(-6).map(e => `${NS.jts(e.t)} ${h.host} ${e.w}: ${e.m}`));
    return { out: o.join('\n'), code: sv.active ? 0 : 3 };
  }
  const r = NS.svcCtl(h, name, act === 'reload' ? 'restart' : act);
  compute(S.L);
  if (r === 'fail') return lxErr(`Job for ${name}.service failed because the control process exited with error code.\nSee "systemctl status ${name}.service" and "journalctl -xeu ${name}.service" for details.`);
  return { out: '', code: 0 };
}
function lxJournal(S, a) {
  const h = R_(S); let n = null, unit = null;
  for (let i = 0; i < a.length; i++) { if (a[i] === '-u' || a[i] === '--unit') unit = svcName(a[++i]); else if (a[i].startsWith('--unit=')) unit = svcName(a[i].slice(7)); else if (a[i] === '-n' || a[i] === '--lines') n = +a[++i]; else if (/^-n\d+$/.test(a[i])) n = +a[i].slice(2); else if (/^-[xe]+$|^--no-pager$|^-xeu$/.test(a[i])) { if (a[i] === '-xeu') unit = svcName(a[++i]); } }
  let ev = h.jr.slice(); if (unit) ev = ev.filter(e => e.w.startsWith(unit + '[') || (e.w === 'systemd[1]' && e.m.includes(unit + '.service')));
  if (n != null) ev = ev.slice(-n);
  if (!ev.length) return { out: '-- No entries --', code: 0 };
  return { out: ev.map(e => `${NS.jts(e.t)} ${h.host} ${e.w}: ${e.m}`).join('\n'), code: 0 };
}
function lxSs(S, a) {
  const f = a.filter(x => x.startsWith('-')).join(''), h = R_(S), sv = h.svc.routinator, o = [];
  const listen = f.includes('l'), proc = f.includes('p') && S.root;
  const row = (st, la, pa, pr) => `${pad(st, 7)}${pad('0', 7)}${pad(st === 'LISTEN' ? '4096' : '0', 7)}${lpad(la, 22)}${lpad(pa, 22)} ${proc && pr ? pr : ''}`.trimEnd();
  o.push(`${pad('State', 7)}${pad('Recv-Q', 7)}${pad('Send-Q', 7)}${lpad('Local Address:Port', 22)}${lpad('Peer Address:Port', 22)} Process`);
  if (listen) {
    o.push(row('LISTEN', '0.0.0.0:22', '0.0.0.0:*', 'users:(("sshd",pid=611,fd=3))'));
    if (sv && sv.active) { sv.rtr.forEach((x, k) => o.push(row('LISTEN', x, x.startsWith('[') ? '[::]:*' : '0.0.0.0:*', `users:(("routinator",pid=${sv.pid},fd=${9 + k}))`))); sv.http.forEach((x, k) => o.push(row('LISTEN', x, '0.0.0.0:*', `users:(("routinator",pid=${sv.pid},fd=${11 + k}))`))); }
  } else {
    const me = Object.values(h.ifs).find(i => i.ip != null);
    for (const r of Object.values(S.L.R)) for (const z of (S.L.c.rpki[r.name] || [])) if (z.up && me && z.ip === n2ip(me.ip)) { const src = (NS.lpm(NS.baseRib(r), me.ip) || {}).ifn; const sip = src && r.ifs[src] ? r.ifs[src].ip : NS.rid(r); o.push(row('ESTAB', `${z.ip}:${z.port}`, `${n2ip(sip)}:${37122 + (sip & 0xff)}`, `users:(("routinator",pid=${sv.pid},fd=${14 + (sip & 3)}))`)); }
    o.push(row('ESTAB', `${n2ip(me.ip)}:22`, '10.0.50.5:52814', 'users:(("sshd",pid=1402,fd=4))'));
  }
  return { out: o.join('\n'), code: 0 };
}
function lxIp(S, a) {
  const h = R_(S), br = a.includes('-br') || a.includes('-brief'), w = a.filter(x => !x.startsWith('-'));
  const obj = (w[0] || '').toLowerCase();
  if (!obj) return lxErr('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }', 255);
  if ('address'.startsWith(obj) && obj[0] === 'a') {
    if (br) return { out: ['lo               UNKNOWN        127.0.0.1/8 ::1/128 ', ...Object.values(h.ifs).map(i => `${pad(i.name, 17)}${pad(i.shut ? 'DOWN' : 'UP', 15)}${i.ip != null ? n2ip(i.ip) + '/' + bits(i.mask) : ''} fe80::be24:11ff:fe5e:a10/64 `)].join('\n'), code: 0 };
    return { out: ['1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000', '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00', '    inet 127.0.0.1/8 scope host lo', '       valid_lft forever preferred_lft forever', ...Object.values(h.ifs).flatMap((i, k) => [`${k + 2}: ${i.name}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000`, `    link/ether ${h.mac} brd ff:ff:ff:ff:ff:ff`, ...(i.ip != null ? [`    inet ${n2ip(i.ip)}/${bits(i.mask)} brd ${n2ip((i.ip | ~i.mask) >>> 0)} scope global ${i.name}`, '       valid_lft forever preferred_lft forever'] : [])])].join('\n'), code: 0 };
  }
  if ('route'.startsWith(obj) && obj[0] === 'r') return { out: [...h.routes.map(r => r.p === 0 && r.m === 0 ? `default via ${n2ip(r.nh)} dev ${Object.keys(h.ifs)[0]} onlink` : `${pk(r.p, r.m)} via ${n2ip(r.nh)} dev ${Object.keys(h.ifs)[0]}`), ...Object.values(h.ifs).filter(i => i.ip != null).map(i => `${pk(netOf(i.ip, i.mask), i.mask)} dev ${i.name} proto kernel scope link src ${n2ip(i.ip)}`)].join('\n'), code: 0 };
  if ('link'.startsWith(obj)) return { out: ['1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000', ...Object.values(h.ifs).map((i, k) => `${k + 2}: ${i.name}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP mode DEFAULT group default qlen 1000\n    link/ether ${h.mac} brd ff:ff:ff:ff:ff:ff`)].join('\n'), code: 0 };
  return lxErr(`Object "${w[0]}" is unknown, try "ip help".`, 255);
}
function lxPing(S, a) {
  let c = 4; const w = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-c') c = Math.min(10, +a[++i] || 4); else if (/^-c\d+$/.test(a[i])) c = Math.min(10, +a[i].slice(2)); else if (!a[i].startsWith('-')) w.push(a[i]); }
  if (!w[0]) return lxErr('ping: usage error: Destination address required', 1);
  const ip = ip2n(w[0]); if (ip == null) return lxErr(`ping: ${w[0]}: Name or service not known`, 2);
  const ok = ping(S.L, S.rn, ip, null) === '!';
  const o = [`PING ${w[0]} (${w[0]}) 56(84) bytes of data.`];
  if (ok) for (let k = 1; k <= c; k++) o.push(`64 bytes from ${w[0]}: icmp_seq=${k} ttl=${owner(S.L, ip) && owner(S.L, ip).kind === 'linux' ? 64 : 255} time=${(0.38 + k * 0.07).toFixed(3)} ms`);
  o.push('', `--- ${w[0]} ping statistics ---`, `${c} packets transmitted, ${ok ? c : 0} received, ${ok ? 0 : 100}% packet loss, time ${(c - 1) * 1001 + 3}ms`);
  if (ok) o.push('rtt min/avg/max/mdev = 0.452/0.581/0.734/0.101 ms');
  return { out: o.join('\n'), code: ok ? 0 : 1 };
}
// Routinator 0.14 : VRP tirés des ROA du dépôt (ici, ceux du lab), validation d'une annonce, API HTTP du serveur
const vrpsOf = S => { const srv = Object.values((S.L.spec && S.L.spec.rpki) || {}).find(x => x.host === S.rn); return srv ? (srv.roas || []).map(([p, max, as]) => ({ ...NS.parsePfx(p), pfx: p, max, as })) : []; };
function rtValidity(S, asn, pfx) {
  const v = vrpsOf(S), P = NS.parsePfx(pfx); if (!P) return null;
  const cov = v.filter(x => P.len >= x.len && netOf(P.p, x.m) === x.p);
  const matched = cov.filter(x => x.as === asn && P.len <= x.max), uas = cov.filter(x => x.as !== asn), ulen = cov.filter(x => x.as === asn && P.len > x.max);
  const state = !cov.length ? 'not-found' : matched.length ? 'valid' : 'invalid';
  return { state, matched, uas, ulen, desc: state === 'valid' ? 'At least one VRP Matches the Route Prefix' : state === 'not-found' ? 'No VRP Covers the Route Prefix' : uas.length && !ulen.length ? 'At least one VRP Covers the Route Prefix, but no VRP ASN matches the route origin ASN' : 'At least one VRP Covers the Route Prefix, but the Route Prefix length is greater than the maximum length allowed by VRP(s) matching this route origin ASN' };
}
const vj = x => `{ "asn": "AS${x.as}", "prefix": "${x.pfx}", "max_length": "${x.max}" }`;
const validityJson = (asn, pfx, r) => `{\n  "validated_route": {\n    "route": {\n      "origin_asn": "AS${asn}",\n      "prefix": "${pfx}"\n    },\n    "validity": {\n      "state": "${r.state}",\n      "description": "${r.desc}",\n      "VRPs": {\n        "matched": [${r.matched.map(vj).join(', ')}],\n        "unmatched_as": [${r.uas.map(vj).join(', ')}],\n        "unmatched_length": [${r.ulen.map(vj).join(', ')}]\n      }\n    }\n  }\n}`;
const asnArg = s => { const m = /^(?:AS)?(\d+)$/i.exec(s || ''); return m ? +m[1] : null; };
function lxRoutinator(S, a) {
  if (!a.length || a[0] === '-h' || a[0] === '--help') return { out: 'Usage: routinator [OPTIONS] <COMMAND>\n\nCommands:\n  server    Starts as a server\n  vrps      Produces a list of validated ROA payload\n  validate  Validates a single route announcement\n  update    Updates the local RPKI repository\n  init      Initializes the local repository\n  dump      Writes the cache content to disk\n  help      Print this message or the help of the given subcommand(s)', code: 0 };
  if (a[0] === '-V' || a[0] === '--version') return { out: 'Routinator 0.14.2', code: 0 };
  const sub = a[0], o = a.slice(1); const opt = (...ks) => { const i = o.findIndex(x => ks.includes(x)); if (i >= 0) return o[i + 1]; const e = o.find(x => ks.some(k => k.startsWith('--') && x.startsWith(k + '='))); return e ? e.split('=')[1] : null; };
  if (sub === 'vrps') {
    const fmt = (opt('-f', '--format') || 'csv').toLowerCase(), fa = asnArg(opt('-a', '--filter-asn')), fp = opt('-p', '--filter-prefix');
    if (opt('-a', '--filter-asn') && fa == null) return lxErr(`error: invalid value '${opt('-a', '--filter-asn')}' for '--filter-asn <ASN>': invalid AS number`, 2);
    let v = vrpsOf(S); if (fa != null) v = v.filter(x => x.as === fa);
    if (fp) { const P = NS.parsePfx(fp); if (!P) return lxErr(`error: invalid value '${fp}' for '--filter-prefix <PREFIX>': invalid prefix`, 2); v = v.filter(x => (P.len >= x.len && netOf(P.p, x.m) === x.p) || (x.len >= P.len && netOf(x.p, P.m) === P.p)); }
    if (fmt === 'json') return { out: `{\n  "metadata": {\n    "generated": ${Math.floor(Date.now() / 1000)},\n    "generatedTime": "${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}"\n  },\n  "roas": [\n${v.map(x => `    { "asn": "AS${x.as}", "prefix": "${x.pfx}", "maxLength": ${x.max}, "ta": "ripe" }`).join(',\n')}\n  ]\n}`, code: 0 };
    if (fmt === 'summary') return { out: [`Summary at ${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}`, 'ripe: ', `            ROAs: ${lpad(v.length, 5)} verified;`, `            VRPs: ${lpad(v.length, 5)} verified, ${lpad(v.length, 5)} final;`, `    router certs: ${lpad(0, 5)} verified;`, `  router pubkeys: ${lpad(0, 5)} verified, ${lpad(0, 5)} final;`, `           ASPAs: ${lpad(0, 5)} verified, ${lpad(0, 5)} final;`].join('\n'), code: 0 };
    if (fmt === 'bird2') return { out: v.map(x => `route ${x.pfx} max ${x.max} as ${x.as};`).join('\n'), code: 0 };
    if (fmt === 'openbgpd') return { out: ['roa-set {', ...v.map(x => `    ${x.pfx}${x.max > x.len ? ' maxlen ' + x.max : ''} source-as ${x.as}`), '}'].join('\n'), code: 0 };
    if (fmt === 'rpsl') { const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z'); return { out: v.map(x => [`route: ${x.pfx}`, `origin: AS${x.as}`, 'descr: RPKI attestation', 'mnt-by: NA', `created: ${now}`, `last-modified: ${now}`, 'source: ROA-RIPE-RPKI-ROOT', ''].join('\n')).join('\n'), code: 0 }; }
    if (fmt !== 'csv' && fmt !== 'csvext' && fmt !== 'csvcompat') return lxErr(`error: invalid value '${fmt}' for '--format <FORMAT>'\n  [possible values: csv, csvcompat, csvext, json, jsonext, openbgpd, bird1, bird2, rpsl, summary, none]`, 2);
    return { out: ['ASN,IP Prefix,Max Length,Trust Anchor', ...v.map(x => `AS${x.as},${x.pfx},${x.max},ripe`)].join('\n'), code: 0 };
  }
  if (sub === 'validate') {
    const asn = asnArg(opt('-a', '--asn')), pfx = opt('-p', '--prefix');
    if (asn == null || !pfx) return lxErr('error: the following required arguments were not provided:\n  --asn <ASN>\n  --prefix <PREFIX>\n\nUsage: routinator validate --asn <ASN> --prefix <PREFIX>', 2);
    const r = rtValidity(S, asn, pfx); if (!r) return lxErr(`error: invalid value '${pfx}' for '--prefix <PREFIX>': invalid prefix`, 2);
    if (o.includes('--json') || o.includes('-j')) return { out: validityJson(asn, pfx, r), code: 0 };
    return { out: `${pfx} => AS${asn}: ${r.state}`, code: 0 };
  }
  if (sub === 'update' || sub === 'init' || sub === 'server' || sub === 'dump') return lxErr(`Fatal error: failed to lock repository directory /var/lib/routinator/rpki-cache: the routinator service is using it. Use « systemctl » to manage the server.`, 1);
  return lxErr(`error: unrecognized subcommand '${sub}'\n\nUsage: routinator [OPTIONS] <COMMAND>\n\nFor more information, try '--help'.`, 2);
}
function lxCurl(S, a) {
  const url = a.find(x => /^https?:\/\//.test(x)); if (!url) return lxErr('curl: no URL specified!\ncurl: try \'curl --help\' or \'curl --manual\' for more information', 2);
  const m = /^http:\/\/(127\.0\.0\.1|localhost|[\d.]+):(\d+)(\/.*)?$/.exec(url); const sv = R_(S).svc.routinator;
  const host = m && (m[1] === 'localhost' ? '127.0.0.1' : m[1]);
  if (!m || !sv || !sv.active || !NS.listens(sv.http, host === '127.0.0.1' ? '127.0.0.1' : host, +m[2])) return lxErr(`curl: (7) Failed to connect to ${m ? m[1] : 'host'} port ${m ? m[2] : 80} after 0 ms: Couldn't connect to server`, 7);
  const path = m[3] || '/';
  const v = /^\/api\/v1\/validity\/(AS\d+)\/([\d.]+\/\d+)$/i.exec(path);
  if (v) { const asn = asnArg(v[1]), r = rtValidity(S, asn, v[2]); return { out: validityJson(asn, v[2], r), code: 0 }; }
  if (path === '/metrics') { const v = vrpsOf(S), rtr = Object.values(S.L.c.rpki).flat().filter(z => z.up).length; return { out: ['# HELP routinator_valid_roas number of valid ROAs seen', '# TYPE routinator_valid_roas gauge', `routinator_valid_roas{tal="ripe"} ${v.length}`, '# HELP routinator_vrps_total final number of VRPs', '# TYPE routinator_vrps_total gauge', `routinator_vrps_total{tal="ripe"} ${v.length}`, '# HELP routinator_rtr_current_connections number of currently open RTR connections', '# TYPE routinator_rtr_current_connections gauge', `routinator_rtr_current_connections ${rtr}`, '# HELP routinator_serial current RTR serial number', '# TYPE routinator_serial gauge', `routinator_serial ${(Object.values(S.L.spec.rpki || {})[0] || {}).serial || 1}`].join('\n'), code: 0 }; }
  if (path === '/status') return { out: `version: routinator/0.14.2\nserial: ${(Object.values(S.L.spec.rpki || {})[0] || {}).serial || 1}\nlast-update-start-at: ${new Date(Date.now() - 300e3).toISOString().replace(/\.\d+Z$/, 'Z')}\nlast-update-done-at: ${new Date(Date.now() - 240e3).toISOString().replace(/\.\d+Z$/, 'Z')}\nvrps: ${vrpsOf(S).length}\nrtr-connections: ${Object.values(S.L.c.rpki).flat().filter(z => z.up).length}`, code: 0 };
  return { out: '', code: 22 };
}
function lxWhois(S, a) {
  const q = a.filter((x, i) => !x.startsWith('-') && a[i - 1] !== '-h').pop(); if (!q) return lxErr('Usage: whois [OPTION]... OBJECT...', 1);
  const irr = (S.L.spec && S.L.spec.irr) || {};
  const head = ['% This is the RIPE Database query service.', '% The objects are in RPSL format.', '%', '% The RIPE Database is subject to Terms and Conditions.', '% See https://docs.db.ripe.net/terms-conditions.html', ''];
  if (/^AS\d+$/i.test(q)) { const x = irr[q.toUpperCase()]; if (!x) return { out: [...head, '%ERROR:101: no entries found', '%', '% No entries found in source RIPE.'].join('\n'), code: 1 }; return { out: [...head, `aut-num:        ${q.toUpperCase()}`, `as-name:        ${x.name}`, ...(x.imp || []).map(l => `import:         ${l}`), ...(x.exp || []).map(l => `export:         ${l}`), `admin-c:        ${x.admin || 'AUR1-RIPE'}`, `mnt-by:         ${x.mnt}`, 'source:         RIPE', ''].join('\n'), code: 0 }; }
  const P = NS.parsePfx(q); if (!P) return { out: [...head, '%ERROR:101: no entries found'].join('\n'), code: 1 };
  const rs = Object.entries(irr).flatMap(([as, x]) => (x.routes || []).map(r => ({ r, as, x }))).filter(y => { const Q = NS.parsePfx(y.r); return P.len >= Q.len && netOf(P.p, Q.m) === Q.p; });
  if (!rs.length) return { out: [...head, '%ERROR:101: no entries found'].join('\n'), code: 1 };
  return { out: [...head, ...rs.flatMap(y => [`route:          ${y.r}`, `descr:          ${y.x.descr || y.x.name}`, `origin:         ${y.as}`, `mnt-by:         ${y.x.mnt}`, 'source:         RIPE', ''])].join('\n'), code: 0 };
}
function lxBgpq4(S, a) {
  let name = 'NN', six = false; const w = [];
  for (let i = 0; i < a.length; i++) { if (a[i] === '-l') name = a[++i]; else if (a[i] === '-6') six = true; else if (a[i] === '-4' || a[i] === '-A' || a[i] === '-b') { /* options sans effet ici */ } else if (a[i] === '-S') i++; else if (!a[i].startsWith('-')) w.push(a[i]); }
  if (!w.length) return lxErr('Usage: bgpq4 [-h host[:port]] [-S sources] [-P|E|G <num>|f <num>|t] [-2346ABbdJjKNnwXz] [-R len] <OBJECTS>...', 1);
  const irr = (S.L.spec && S.L.spec.irr) || {}; const out = [`no ip${six ? 'v6' : ''} prefix-list ${name}`];
  const pf = w.flatMap(q => (irr[q.toUpperCase()] || {}).routes || []);
  if (!pf.length) return { out: `! generated prefix-list ${name} is empty\nip prefix-list ${name} deny 0.0.0.0/0`, code: 0 };
  pf.forEach(p => out.push(`ip prefix-list ${name} permit ${p}`));
  return { out: out.join('\n'), code: 0 };
}
function lxSed(S, a, stdin) {
  let inplace = false, quiet = false; const scripts = [], files = [];
  for (let i = 0; i < a.length; i++) { if (a[i] === '-i' || a[i].startsWith('-i')) inplace = true; else if (a[i] === '-n') quiet = true; else if (a[i] === '-e') scripts.push(a[++i]); else if (a[i] === '-E' || a[i] === '-r') { /* ERE par défaut ici */ } else if (!scripts.length) scripts.push(a[i]); else files.push(a[i]); }
  if (!scripts.length) return lxErr('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', 1);
  const ops = []; for (const sc of scripts) { let m = /^s(.)(.*?)\1(.*?)\1(g?)$/.exec(sc); if (m) { let re; try { re = new RegExp(m[2], m[4] ? 'g' : ''); } catch (e) { return lxErr(`sed: -e expression #1, char ${sc.length}: Invalid preceding regular expression`, 1); } ops.push(l => l.replace(re, m[3].replace(/\\\//g, '/'))); continue; } m = /^(\d+)p$/.exec(sc); if (m) { const n = +m[1]; ops.push((l, k) => k + 1 === n ? { p: l } : l); continue; } m = /^\/(.*)\/p$/.exec(sc); if (m) { const re = new RegExp(m[1]); ops.push(l => re.test(l) ? { p: l } : l); continue; } return lxErr(`sed: -e expression #1, char ${sc.length}: unknown command: \`${sc.slice(-1)}'`, 1); }
  const run = text => { const o = []; String(text).split('\n').forEach((l, k) => { let cur = l, pr = false; for (const f of ops) { const r = f(cur, k); if (r && typeof r === 'object') { pr = true; cur = r.p; } else cur = r; } if (pr) o.push(cur); if (!quiet) o.push(cur); }); return o.join('\n'); };
  if (!files.length) { if (inplace) return lxErr('sed: no input files', 1); return { out: run(stdin || ''), code: 0 }; }
  const h = R_(S), o = [];
  for (const f of files) { const p = lxPath(S, f); if (h.fs[p] == null) return lxErr(`sed: can't read ${f}: No such file or directory`, 2); if (inplace) { if (!canWrite(S, p)) return lxErr(`sed: couldn't open temporary file ${p.replace(/[^/]+$/, '')}sedA3kQ9b: Permission denied`, 4); h.fs[p] = run(h.fs[p]); } else o.push(run(h.fs[p])); }
  return { out: o.join('\n'), code: 0 };
}
function lxGrep(S, a, stdin) {
  const fl = a.filter(x => /^-[a-zA-Z]+$/.test(x)).join(''), w = a.filter(x => !/^-[a-zA-Z]+$/.test(x)); if (!w.length) return lxErr('Usage: grep [OPTION]... PATTERNS [FILE]...', 2);
  let re; try { re = new RegExp(w[0], fl.includes('i') ? 'i' : ''); } catch (e) { return lxErr('grep: Unmatched ( or \\(', 2); }
  const src = w.length > 1 ? w.slice(1).map(f => { const p = lxPath(S, f), t = R_(S).fs[p]; return t == null ? { err: `grep: ${f}: No such file or directory` } : { t }; }) : [{ t: stdin || '' }];
  const o = []; let hit = 0;
  for (const s of src) { if (s.err) { o.push(s.err); continue; } s.t.split('\n').forEach((l, k) => { const m = re.test(l) !== fl.includes('v'); if (m) { hit++; if (!fl.includes('c')) o.push((fl.includes('n') ? (k + 1) + ':' : '') + l); } }); }
  if (fl.includes('c')) o.push(String(hit));
  return { out: o.join('\n'), code: hit ? 0 : 1 };
}
// ---------------------------------------------------------------- rpki01 : nftables, tcpdump, apt
const NFT_FAM = ['inet', 'ip'];
function nftRuleText(r) { return `${r.saddr ? `ip saddr ${r.saddr.length > 1 ? '{ ' + r.saddr.join(', ') + ' }' : r.saddr[0]} ` : ''}${r.dport ? `tcp dport ${r.dport} ` : ''}${r.counter ? 'counter packets 0 bytes 0 ' : ''}${r.act}`; }
function nftRuleset(h) {
  const n = h.nft, c = n.input;
  return ['table inet filter {', '\tchain input {', `\t\ttype filter hook input priority filter; policy ${c.policy};`, '\t\tct state established,related accept', '\t\tiif "lo" accept', ...c.rules.map(r => '\t\t' + nftRuleText(r)), '\t}', '', '\tchain forward {', '\t\ttype filter hook forward priority filter; policy accept;', '\t}', '', '\tchain output {', '\t\ttype filter hook output priority filter; policy accept;', '\t}', '}'].join('\n');
}
function lxNft(S, a) {
  const h = R_(S); h.nft ||= { input: { policy: 'accept', rules: [{ saddr: null, dport: 22, act: 'accept' }] } };
  const w = a.join(' ').replace(/[{}]/g, m => ` ${m} `).split(/\s+/).filter(Boolean);
  if (!w.length) return lxErr('Usage: nft [ options ] [ cmds... ]', 1);
  if (w[0] === 'list') { if (!S.root) return lxErr('Error: Could not process rule: Operation not permitted\nlist ruleset\n^^^^^^^^^^^^', 1); if (w[1] === 'ruleset' || (w[1] === 'table' && w[3] === 'filter') || (w[1] === 'chain' && w[4] === 'input')) return { out: nftRuleset(h), code: 0 }; return lxErr(`Error: No such file or directory\n${w.join(' ')}`, 1); }
  if (!S.root) return lxErr(`Error: Could not process rule: Operation not permitted\n${w.join(' ')}\n${'^'.repeat(w.join(' ').length)}`, 1);
  if (w[0] === 'flush' && w[1] === 'chain' && NFT_FAM.includes(w[2]) && w[3] === 'filter' && w[4] === 'input') { h.nft.input.rules = []; compute(S.L); return { out: '', code: 0 }; }
  if (w[0] === 'chain' && w[3] === 'input' && w.includes('policy')) { const p = w[w.indexOf('policy') + 1].replace(/;$/, ''); if (!['accept', 'drop'].includes(p)) return lxErr(`Error: syntax error, unexpected string\n${w.join(' ')}`, 1); h.nft.input.policy = p; compute(S.L); return { out: '', code: 0 }; }
  if ((w[0] === 'add' || w[0] === 'insert') && w[1] === 'rule') {
    if (!NFT_FAM.includes(w[2]) || w[3] !== 'filter') return lxErr(`Error: No such file or directory; did you mean table ‘filter’ in family inet?\n${w.join(' ')}`, 1);
    if (w[4] !== 'input') return lxErr(`Error: No such file or directory; did you mean chain ‘input’ in table inet ‘filter’?\n${w.join(' ')}`, 1);
    const r = { saddr: null, dport: null, act: null, counter: false }; let i = 5;
    while (i < w.length) {
      if (w[i] === 'ip' && w[i + 1] === 'saddr') { i += 2; if (w[i] === '{') { const l = []; i++; while (i < w.length && w[i] !== '}') { w[i].split(',').filter(Boolean).forEach(x => l.push(x)); i++; } i++; r.saddr = l; } else r.saddr = [w[i++]]; if (r.saddr.some(x => !/^\d+\.\d+\.\d+\.\d+(\/\d+)?$/.test(x))) return lxErr(`Error: Could not resolve hostname: Name or service not known\n${w.join(' ')}`, 1); }
      else if (w[i] === 'tcp' && w[i + 1] === 'dport') { r.dport = +w[i + 2]; if (!(r.dport >= 1 && r.dport <= 65535)) return lxErr(`Error: syntax error, unexpected string\n${w.join(' ')}`, 1); i += 3; }
      else if (w[i] === 'counter') { r.counter = true; i++; }
      else if (['accept', 'drop', 'reject'].includes(w[i])) { r.act = w[i]; i++; }
      else return lxErr(`Error: syntax error, unexpected string\n${w.join(' ')}`, 1);
    }
    if (!r.act) return lxErr(`Error: syntax error, unexpected end of file, expecting accept or drop or reject\n${w.join(' ')}`, 1);
    if (w[0] === 'add') h.nft.input.rules.push(r); else h.nft.input.rules.unshift(r);
    compute(S.L); return { out: '', code: 0 };
  }
  return lxErr(`Error: syntax error, unexpected string\n${w.join(' ')}`, 1);
}
function lxTcpdump(S, a) {
  if (!S.root) return lxErr('tcpdump: eth0: You don\'t have permission to perform this capture on that device\n(socket: Operation not permitted)', 1);
  const h = R_(S), me = Object.values(h.ifs)[0]; let c = 6; const ex = [];
  for (let i = 0; i < a.length; i++) { if (a[i] === '-c') c = Math.min(20, +a[++i] || 6); else if (/^-\w*i$/.test(a[i])) i++; else if (!a[i].startsWith('-')) ex.push(a[i]); }
  const pm = ex.join(' ').match(/port (\d+)/), port = pm ? +pm[1] : null;
  const o = [`tcpdump: verbose output suppressed, use -v[v]... for full protocol decode`, `listening on ${me.name}, link-type EN10MB (Ethernet), snapshot length 262144 bytes`];
  const t0 = new Date(); let n = 0; const ts = k => { const d = new Date(t0.getTime() + k * 437); return `${[d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':')}.${String(d.getMilliseconds() * 1000 + k * 37).padStart(6, '0').slice(0, 6)}`; };
  const sv = h.svc.routinator, my = n2ip(me.ip);
  for (const r of Object.values(S.L.R)) {
    if (!r.bgp) continue; const cfg = (r.bgp.rpki || {})[my]; if (!cfg || (port && +cfg.port !== port)) continue;
    const src = NS.rtrSrc(S.L, r, me.ip); if (src == null) continue; const sp = 37122 + (src & 0xff), A = `${n2ip(src)}.${sp}`, B = `${my}.${cfg.port}`;
    const up = (S.L.c.rpki[r.name] || []).some(z => z.ip === my && z.up), fwDrop = !NS.nftAllow(h, src, cfg.port);
    if (up) { o.push(`${ts(n++)} IP ${A} > ${B}: Flags [P.], seq 1:13, ack 1, win 502, length 12`, `${ts(n++)} IP ${B} > ${A}: Flags [P.], seq 1:9, ack 13, win 509, length 8`, `${ts(n++)} IP ${B} > ${A}: Flags [P.], seq 9:21, ack 13, win 509, length 12`); }
    else if (fwDrop) o.push(`${ts(n++)} IP ${A} > ${B}: Flags [S], seq 2849117004, win 4128, options [mss 1460], length 0`, `${ts(n++)} IP ${A} > ${B}: Flags [S], seq 2849117004, win 4128, options [mss 1460], length 0`);
    else o.push(`${ts(n++)} IP ${A} > ${B}: Flags [S], seq 2849117004, win 4128, options [mss 1460], length 0`, `${ts(n++)} IP ${B} > ${A}: Flags [R.], seq 0, ack 2849117005, win 0, length 0`);
  }
  const lines = o.slice(0, 2 + c), got = lines.length - 2;
  if (!got) lines.push('^C');
  lines.push('', `${got} packets captured`, `${got} packets received by filter`, '0 packets dropped by kernel');
  return { out: lines.join('\n'), code: 0 };
}
function lxApt(S, a) {
  if (a[0] === 'policy' && a[1]) { if (a[1] !== 'routinator') return { out: `N: Unable to locate package ${a[1]}`, code: 0 }; return { out: 'routinator:\n  Installed: 0.14.2-1trixie\n  Candidate: 0.14.2-1trixie\n  Version table:\n *** 0.14.2-1trixie 500\n        500 https://packages.nlnetlabs.nl/linux/debian trixie/main amd64 Packages\n        100 /var/lib/dpkg/status', code: 0 }; }
  if (a[0] === 'list' && a.includes('--installed')) return { out: 'Listing...\nnftables/stable,now 1.1.3-1 amd64 [installed]\nopenssh-server/stable,now 1:10.0p1-7 amd64 [installed]\nroutinator/trixie,now 0.14.2-1trixie amd64 [installed]\ntcpdump/stable,now 4.99.5-2 amd64 [installed]', code: 0 };
  if (['install', 'remove', 'upgrade', 'update', 'purge'].includes(a[0])) return S.root ? lxErr(`(simulateur) apt ${a[0]} n'est pas utile pour cette mission : les paquets nécessaires sont déjà installés.`, 1) : lxErr('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?', 100);
  return lxErr('apt 3.0.3 (amd64)\nUsage: apt [options] command', 1);
}
function lxCmd(S, argv, stdin) {
  const h = R_(S); let [c, ...a] = argv;
  if (c === 'sudo') { if (!a.length) return lxErr('usage: sudo -h | -K | -k | -V\nusage: sudo [-ABbEHnPS] [-g group] [-u user] command [arg ...]', 1); if (a[0] === '-i' || a[0] === 'su' || (a[0] === '-s' && a.length === 1)) { S.root = true; S.cwd = '/root'; return { out: '', code: 0 }; } const was = S.root; S.root = true; const r = lxCmd(S, a, stdin); S.root = was; return r; }
  switch (c) {
    case 'help': return { out: 'Commandes disponibles sur rpki01 (Debian 13) :\n  systemctl, journalctl, ss, ip, ping, traceroute, nc, routinator, curl, whois, bgpq4, nft, tcpdump, apt\n  uptime, free, df,  cat, less, head, tail, grep, sed, tee, echo, wc, ls, cd, pwd, hostname, whoami, id, clear, sudo, exit', code: 0 };
    case 'clear': return { clear: true, code: 0 };
    case 'exit': case 'logout': if (S.root) { S.root = false; S.cwd = HOME; return { out: 'logout', code: 0 }; } return { out: 'logout\n(la session SSH reste ouverte dans le simulateur)', code: 0 };
    case 'hostname': return { out: h.host, code: 0 };
    case 'whoami': return { out: S.root ? 'root' : 'quentin', code: 0 };
    case 'id': return { out: S.root ? 'uid=0(root) gid=0(root) groups=0(root)' : 'uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),4(adm),27(sudo)', code: 0 };
    case 'pwd': return { out: S.cwd, code: 0 };
    case 'cd': { const p = lxPath(S, a[0]); if (!lxDirs(h).has(p)) return lxErr(`bash: cd: ${a[0]}: No such file or directory`); S.cwd = p; return { out: '', code: 0 }; }
    case 'ls': { const w = a.filter(x => !x.startsWith('-')), p = lxPath(S, w[0] || S.cwd); if (h.fs[p] != null) return { out: w[0], code: 0 }; if (!lxDirs(h).has(p)) return lxErr(`ls: cannot access '${w[0]}': No such file or directory`, 2); const names = new Set(); for (const f of Object.keys(h.fs)) if (f.startsWith(p === '/' ? '/' : p + '/')) names.add(f.slice(p === '/' ? 1 : p.length + 1).split('/')[0]); const long = a.some(x => /^-\w*l/.test(x)); return { out: [...names].sort().map(n => long ? `${h.fs[(p === '/' ? '' : p) + '/' + n] != null ? '-rw-r--r--' : 'drwxr-xr-x'} 1 ${(p.startsWith(HOME) ? 'quentin quentin' : 'root root')} ${lpad(h.fs[(p === '/' ? '' : p) + '/' + n] != null ? h.fs[(p === '/' ? '' : p) + '/' + n].length : 4096, 5)} Dec 16 10:42 ${n}` : n).join(long ? '\n' : '  '), code: 0 }; }
    case 'cat': case 'less': case 'more': { if (!a.length) return { out: stdin || '', code: 0 }; const o = []; for (const f of a.filter(x => !x.startsWith('-'))) { const t = h.fs[lxPath(S, f)]; if (t == null) return lxErr(`${c}: ${f}: No such file or directory`); o.push(t); } return { out: o.join('\n'), code: 0 }; }
    case 'head': case 'tail': { let n = 10; const w = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-n') n = +a[++i]; else if (/^-\d+$/.test(a[i])) n = +a[i].slice(1); else w.push(a[i]); } const t = w.length ? h.fs[lxPath(S, w[0])] : stdin || ''; if (t == null) return lxErr(`${c}: cannot open '${w[0]}' for reading: No such file or directory`); const ls = t.split('\n'); return { out: (c === 'head' ? ls.slice(0, n) : ls.slice(-n)).join('\n'), code: 0 }; }
    case 'wc': { const t = a.filter(x => !x.startsWith('-')).length ? h.fs[lxPath(S, a.filter(x => !x.startsWith('-'))[0])] || '' : stdin || ''; const n = t ? t.split('\n').length : 0; return { out: a.includes('-l') ? String(n) : `${lpad(n, 7)} ${lpad(t.split(/\s+/).filter(Boolean).length, 7)} ${lpad(t.length, 7)}`, code: 0 }; }
    case 'echo': return { out: a.filter(x => x !== '-e' && x !== '-n').join(' '), code: 0 };
    case 'grep': return lxGrep(S, a, stdin);
    case 'sed': return lxSed(S, a, stdin);
    case 'tee': { const app = a.includes('-a'), f = a.find(x => !x.startsWith('-')); if (f) { const p = lxPath(S, f); if (!canWrite(S, p)) return lxErr(`tee: ${f}: Permission denied`); h.fs[p] = app && h.fs[p] != null ? h.fs[p] + '\n' + (stdin || '') : stdin || ''; } return { out: stdin || '', code: 0 }; }
    case 'systemctl': return lxSystemctl(S, a.filter(x => x !== '--no-pager' && x !== '-l'));
    case 'journalctl': return lxJournal(S, a);
    case 'ss': return lxSs(S, a);
    case 'ip': return lxIp(S, a);
    case 'ping': return lxPing(S, a);
    case 'routinator': return lxRoutinator(S, a);
    case 'curl': return lxCurl(S, a);
    case 'whois': return lxWhois(S, a);
    case 'bgpq4': return lxBgpq4(S, a);
    case 'nft': return lxNft(S, a);
    case 'uptime': return { out: ` ${new Date().toTimeString().slice(0, 8)} up 3 days,  2:14,  1 user,  load average: 0.21, 0.18, 0.12`, code: 0 };
    case 'free': return { out: a.includes('-h') ? '               total        used        free      shared  buff/cache   available\nMem:           3.8Gi       1.1Gi       1.2Gi        12Mi       1.7Gi       2.7Gi\nSwap:          975Mi          0B       975Mi' : '               total        used        free      shared  buff/cache   available\nMem:         3989412     1153208     1262044       12288     1782904     2836204\nSwap:         998396           0      998396', code: 0 };
    case 'df': return { out: 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda1        31G  6.2G   23G  22% /\ntmpfs           2.0G     0  2.0G   0% /dev/shm\n/dev/sda15      124M   12M  113M  10% /boot/efi', code: 0 };
    case 'nc': { const w = a.filter(x => !x.startsWith('-')); const ip = ip2n(w[0] || ''), port = +w[1]; if (ip == null || !port) return lxErr('usage: nc [-46CDdFhklNnrStUuvZz] [-I length] [-i interval] [-M ttl]\n\t  [-m minttl] [-O length] [-P proxy_username] [-p source_port]\n\t  [-q seconds] [-s sourceaddr] [-T keyword] [-V rtable] [-W recvlimit]\n\t  [-w timeout] [-X proxy_protocol] [-x proxy_address[:port]]\n\t  [destination] [port]', 1); const sv = R_(S).svc.routinator, self = Object.values(R_(S).ifs).some(i => i.ip === ip) || w[0] === '127.0.0.1'; const open = self && sv && sv.active && (NS.listens(sv.rtr, w[0], port) || NS.listens(sv.http, w[0], port)) || (self && port === 22); return open ? { out: `Connection to ${w[0]} ${port} port [tcp/*] succeeded!`, code: 0 } : lxErr(`nc: connect to ${w[0]} port ${port} (tcp) failed: Connection refused`, 1); }
    case 'traceroute': { const w = a.filter(x => !x.startsWith('-')); const ip = ip2n(w[0] || ''); if (ip == null) return lxErr(`${w[0] || ''}: Name or service not known\nCannot handle "host" cmdline arg \`${w[0] || ''}' on position 1 (argc 1)`, 2); const t = walk(S.L, S.rn, ip); const o = [`traceroute to ${w[0]} (${w[0]}), 30 hops max, 60 byte packets`]; t.hops.forEach((h, k) => o.push(` ${k + 1}  ${n2ip(h.ip)} (${n2ip(h.ip)})  ${(0.41 + k * 0.6).toFixed(3)} ms  ${(0.39 + k * 0.6).toFixed(3)} ms  ${(0.44 + k * 0.6).toFixed(3)} ms`)); if (!t.ok) o.push(` ${t.hops.length + 1}  * * *`); return { out: o.join('\n'), code: 0 }; }
    case 'tcpdump': return lxTcpdump(S, a);
    case 'apt': return lxApt(S, a);
    case 'dpkg': return a[0] === '-l' ? { out: 'Desired=Unknown/Install/Remove/Purge/Hold\n| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend\n|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)\n||/ Name           Version          Architecture Description\n+++-==============-================-============-=================================\nii  routinator     0.14.2-1trixie   amd64        An RPKI relying party software', code: 0 } : lxErr('dpkg: error: need an action option', 2);
    case 'nano': case 'vi': case 'vim': case 'emacs': return lxErr(`${c} : éditeur plein écran non disponible dans ce terminal simulé. Modifie le fichier avec sed -i (ou echo … | sudo tee).`, 1);
  }
  return lxErr(`bash: ${c}: command not found`, 127);
}
function lxExec(S, line) {
  const lx = lxLex(line); if (lx.err) return { out: lx.err };
  const t = lx.t; if (!t.length) return { out: '' };
  // séquences « && » et « ; »
  const seqs = []; let cur = [], how = ';';
  for (const x of t) { if (x.op === '&&' || x.op === ';' || x.op === '||') { seqs.push({ how, toks: cur }); cur = []; how = x.op; } else cur.push(x); }
  seqs.push({ how, toks: cur });
  const outs = []; let code = 0, clear = false;
  for (const sq of seqs) {
    if (!sq.toks.length) continue; if (sq.how === '&&' && code !== 0) continue; if (sq.how === '||' && code === 0) continue;
    const parts = [[]]; let redir = null;
    for (let i = 0; i < sq.toks.length; i++) { const x = sq.toks[i]; if (x.op === '|') parts.push([]); else if (x.op === '>' || x.op === '>>') { redir = { app: x.op === '>>', f: (sq.toks[i + 1] || {}).w }; i++; } else parts[parts.length - 1].push(x.w); }
    let data = null;
    for (const argv of parts) { if (!argv.length) { outs.push('bash: syntax error near unexpected token `|\''); code = 2; data = null; break; } const r = lxCmd(S, argv, data); if (r.clear) clear = true; code = r.code ?? 0; data = r.out ?? ''; }
    if (redir && data != null) { if (!redir.f) { outs.push('bash: syntax error near unexpected token `newline\''); code = 2; continue; } const p = lxPath(S, redir.f); if (!canWrite(S, p)) { outs.push(`bash: ${redir.f}: Permission denied`); code = 1; continue; } const h = R_(S); h.fs[p] = redir.app && h.fs[p] != null ? h.fs[p] + '\n' + data : data; data = ''; }
    if (data) outs.push(data);
  }
  S.code = code;
  return clear ? { clear: true, out: outs.join('\n') } : { out: outs.join('\n') };
}
const LXC = ['systemctl', 'journalctl', 'routinator', 'whois', 'bgpq4', 'curl', 'nft', 'tcpdump', 'apt', 'dpkg', 'nc', 'traceroute', 'uptime', 'free', 'df', 'ping', 'grep', 'sed', 'sudo', 'cat', 'less', 'head', 'tail', 'tee', 'echo', 'hostname', 'whoami', 'clear', 'exit', 'help', 'ls', 'cd', 'pwd', 'ss', 'ip', 'wc', 'id'];
const LXSUB = { nft: ['list', 'ruleset', 'add', 'insert', 'rule', 'inet', 'filter', 'input', 'flush', 'chain'], systemctl: ['status', 'restart', 'start', 'stop', 'is-active', 'daemon-reload'], routinator: ['vrps', 'validate', '--version'], journalctl: ['-u', '--no-pager'] };
function lxComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null; const t = line.split(/\s+/), last = t[t.length - 1], pre = line.slice(0, line.length - last.length);
  const prev = t.filter(Boolean); let cands;
  if (prev.length === 1 || (prev[0] === 'sudo' && prev.length === 2)) cands = LXC;
  else { const cmd = prev[0] === 'sudo' ? prev[1] : prev[0]; const sub = LXSUB[cmd] || []; const units = cmd === 'systemctl' && prev.length >= 3 + (prev[0] === 'sudo') ? Object.keys(R_(S).svc) : []; const files = last.includes('/') ? Object.keys(R_(S).fs).concat([...lxDirs(R_(S))].map(d => d + '/')) : Object.keys(R_(S).fs).map(f => f.startsWith(S.cwd + '/') ? f.slice(S.cwd.length + 1) : null).filter(Boolean); cands = [...sub, ...units, ...files]; }
  const m = [...new Set(cands)].filter(c => c.startsWith(last)); if (!m.length) return null; if (m.length === 1) return pre + m[0] + (m[0].endsWith('/') ? '' : ' ');
  const common = m.reduce((acc, n) => { let k = 0; while (k < acc.length && acc[k] === n[k]) k++; return acc.slice(0, k); }); return common.length > last.length ? pre + common : null;
}

// ---------------------------------------------------------------- coloration, onglets, topologie
function classify(t) {
  if (/%BGP-5-ADJCHANGE: neighbor \S+ Up/.test(t)) return 'okk';
  if (/^\*\w{3}\s+\d+ [\d:.]+: %BGP-4-MAXPFX/.test(t)) return 'log';
  if (/^\*\w{3}\s+\d+ [\d:.]+: (%|BGP:)/.test(t)) return 'err';
  if (/^(% |%[A-Z]|\s*\^$)/.test(t)) return 'err';
  if (/^(!!!!!|\[OK\]|Success rate is [1-9])/.test(t)) return 'okk';
  if (/^(U\.U\.U|\.\.\.\.\.|Success rate is 0 )/.test(t)) return 'err';
  if (/^\s*\(simulateur\)|^NOTE : /.test(t)) return 'sys';
  if (/^(bash: |sed: |grep: |cat: |ls: |tee: |curl: \(|ping: |Failed to |Job for |error: |Fatal error: |Unit \S+ could not|.*: Permission denied$)/.test(t)) return 'err';
  if (/^[●] \S+\.service|Active: active \(running\)| => AS\d+: valid$|"state": "valid"| 0% packet loss/.test(t)) return 'okk';
  if (/^[×] \S+\.service|Active: failed| => AS\d+: invalid$|"state": "invalid"|100% packet loss/.test(t)) return 'err';
  if (/^BGP\(0\): /.test(t) || /^\*\w{3}\s+\d+ [\d:.]+: BGP\(0\)/.test(t)) return 'log';
  if (/^ ?\+[a-z]/.test(t)) return 'dadd';
  if (/^ ?-[a-z]/.test(t)) return 'ddel';
  if (/^\s*BGP state = Established/.test(t)) return 'okk';
  if (/^\s*BGP state = /.test(t)) return 'err';
  return null;
}
function tabInfo(L, rn) {
  const r = L.R[rn];
  if (r && r.kind === 'linux') { const sv = r.svc.routinator, n = Object.values(L.c.rpki).flat().filter(z => z.up).length; return { ok: !!sv && sv.active && n > 0, label: !sv || !sv.active ? 'routinator arrêté' : `routinator · ${n} session${n > 1 ? 's' : ''} RTR` }; }
  if (!r || !r.bgp) return { ok: false, label: 'BGP inactif' };
  const ss = Object.values(L.c.sess[rn] || {}), n = ss.filter(s => s.st === 'Established').length, t = ss.length;
  const pc = ss.some(s => s.st === 'Idle (PfxCt)');
  return { ok: n > 0 && n === t, label: `AS ${r.bgp.asn} · ${n}/${t}${pc ? ' · PfxCt' : ''}${(L.c.rpki[rn] || []).some(s => s.up) ? ' · RPKI' : ''}` };
}
const legend = '<span class="full">session Established</span><span class="stuck">session configurée, pas Established</span><span class="idle">lien sans session</span>';
// étiquettes d'un routeur : dessous par défaut, ou à gauche / à droite (lab.side) quand un lien vertical passerait dessus
function lblNode(lab, rn, x, y, esc) {
  const side = (lab.side || {})[rn], tag = esc((lab.tag || {})[rn] || '');
  if (!side) return `<text x="${x}" y="${y + 42}" class="tnm">${rn}</text><text x="${x}" y="${y + 57}" class="trid">${tag}</text>`;
  if (side === 'a') return `<text x="${x}" y="${y - 44}" class="tnm">${rn}</text><text x="${x}" y="${y - 30}" class="trid">${tag}</text>`;
  const tx = side === 'l' ? x - 38 : x + 38, an = `style="text-anchor:${side === 'l' ? 'end' : 'start'}"`;
  return `<text x="${tx}" y="${y + 6}" class="tnm" ${an}>${rn}</text><text x="${tx}" y="${y + 21}" class="trid" ${an}>${tag}</text>`;
}
// hôtes non routeurs (ex. cache RPKI) : pictogramme serveur, état de la session RTR vu du routeur de rattachement
function hostSvg(L, h, esc) {
  const up = (L.c.rpki[h.r] || []).some(s => s.ip === h.ip && s.up), conf = (L.c.rpki[h.r] || []).some(s => s.ip === h.ip);
  return `<g class="bg-host ${up ? 'up' : conf ? 'stuck' : ''}" aria-label="${esc(h.name)}"><rect x="${h.x - 17}" y="${h.y - 21}" width="34" height="42" rx="5"/><line x1="${h.x - 10}" y1="${h.y - 9}" x2="${h.x + 10}" y2="${h.y - 9}"/><line x1="${h.x - 10}" y1="${h.y}" x2="${h.x + 10}" y2="${h.y}"/><circle class="bg-dot" cx="${h.x + 9}" cy="${h.y + 11}" r="3"/><text x="${h.x}" y="${h.y + 40}" class="tnm">${esc(h.name)}</text><text x="${h.x}" y="${h.y + 55}" class="trid">${esc(h.tag || h.ip)}</text></g>`;
}
function drawTopo(svg, lab, L, sel, RT, esc) {
  const P = lab.pos; let s = '';
  for (const a of lab.ases || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="26" class="tar ${a.cls || 'a1'}"/>${a.label ? `<text x="${a.mid ? a.x + a.w / 2 : a.x + 16}" y="${a.y + 22}" class="tarl"${a.mid ? ' style="text-anchor:middle"' : ''}>${esc(a.label)}</text>` : ''}`;
  for (const h of lab.hosts || []) { const [x1, y1] = P[h.r]; const up = (L.c.rpki[h.r] || []).some(z => z.ip === h.ip && z.up); s += `<line x1="${x1}" y1="${y1}" x2="${h.x}" y2="${h.y}" class="lk ${up ? 'full' : 'idle'} bg-rtr"/>`; }
  for (const [x, y, opt] of lab.links) {
    const [ra] = x.split(':'), [rb] = y.split(':'); const [x1, y1] = P[ra], [x2, y2] = P[rb];
    const A = L.R[ra], B = L.R[rb];
    const conf = (A.bgp && Object.values(A.bgp.nb).some(n => { const o = owner(L, n.ip); return o && o.name === rb; })) || (B.bgp && Object.values(B.bgp.nb).some(n => { const o = owner(L, n.ip); return o && o.name === ra; }));
    const hostLk = A.kind === 'linux' || B.kind === 'linux', H = A.kind === 'linux' ? A : B, Rr = A.kind === 'linux' ? rb : ra;
    const up = hostLk ? (L.c.rpki[Rr] || []).some(z => z.up && owner(L, ip2n(z.ip)) === H) : api.est(L, ra, rb);
    const cf = hostLk ? (L.c.rpki[Rr] || []).some(z => owner(L, ip2n(z.ip)) === H) : conf;
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${up ? 'full' : cf ? 'stuck' : 'idle'}${hostLk ? ' bg-rtr' : ''}"/>`;
    const ifa = A.ifs[x.split(':')[1]]; if (ifa && ifa.ip != null && opt !== 'nolbl') s += Math.abs(x1 - x2) < 20 ? `<text x="${x1 + 10}" y="${(y1 + y2) / 2 + 22}" class="tsn" style="text-anchor:start">${n2ip(netOf(ifa.ip, ifa.mask))}/${bits(ifa.mask)}</text>` : `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 10}" class="tsn">${n2ip(netOf(ifa.ip, ifa.mask))}/${bits(ifa.mask)}</text>`;
  }
  for (const h of lab.hosts || []) s += hostSvg(L, h, esc);
  for (const [rn, [x, y]] of Object.entries(P)) { const r = L.R[rn]; if (!r || r.kind !== 'linux') continue; const sv = r.svc.routinator, n = Object.values(L.c.rpki).flat().filter(z => z.up).length; s += `<g class="tnode bg-host ${sv && sv.active ? n ? 'up' : 'stuck' : ''} ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y}" r="40" fill="transparent"/><rect x="${x - 17}" y="${y - 21}" width="34" height="42" rx="5"/><line x1="${x - 10}" y1="${y - 9}" x2="${x + 10}" y2="${y - 9}"/><line x1="${x - 10}" y1="${y}" x2="${x + 10}" y2="${y}"/><circle class="bg-dot" cx="${x + 9}" cy="${y + 11}" r="3"/>${lblNode(lab, rn, x, y - 2, esc)}</g>`; }
  for (const [rn, [x, y]] of Object.entries(P)) { const r = L.R[rn]; if (!r || r.kind === 'linux') continue; s += `<g class="tnode ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 10}" r="42" fill="transparent"/>${RT(x, y, 24, r.bgp && Object.values(L.c.sess[rn] || {}).some(z => z.st === 'Established') ? 'asbr' : '')}${lblNode(lab, rn, x, y, esc)}</g>`; }
  svg.innerHTML = s;
}

Object.assign(NS, { session, exec, prompt });
G.ENGINE = { createLab: NS.createLab, snapshot: NS.snapshot, restore: NS.restore, tick: NS.tick, session, exec, help, complete, prompt, classify, api, tabInfo, legend, drawTopo, n2ip, ip2n, isPriv };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
