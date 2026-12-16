/* Uptime · Pare-feu nouvelle génération — CLI PAN-OS simulée (onglet fw01) et adaptateur window.ENGINE.
   Mode opérationnel (quentin@fw01>) et mode configuration (quentin@fw01#), sur le même état que l'interface web :
   les « set » modifient la configuration candidate, « commit » la valide et l'active. */
(function (G) {
'use strict';
const FW = G.FW; const { dt, pad, MIN, clone } = FW.util; const IP = FW.ip;

// ===================================================================== sérialisation de la configuration (show / set / diff)
const q = s => /[\s;{}[\]"]/.test(String(s)) || s === '' ? `"${String(s).replace(/"/g, '\\"')}"` : String(s);
const L1 = a => a.length === 1 ? q(a[0]) : `[ ${a.map(q).join(' ')}]`;
function tree(cfg) {
  const T = {};
  // network
  const eth = {}, tun = {};
  for (const i of cfg.ifaces) {
    if (i.parent) continue;
    if (i.type === 'tunnel') { tun[i.name] = { ...(i.comment ? { comment: i.comment } : {}) }; continue; }
    if (i.type === 'none') { eth[i.name] = {}; continue; }
    const units = cfg.ifaces.filter(x => x.parent === i.name);
    const l3 = { ...(i.ip.length ? { ip: i.ip } : {}), ...(i.mgmt ? { 'interface-management-profile': i.mgmt } : {}) };
    if (units.length) l3.units = Object.fromEntries(units.map(u => [u.name, { tag: u.tag, ...(u.ip.length ? { ip: u.ip } : {}), ...(u.mgmt ? { 'interface-management-profile': u.mgmt } : {}), ...(u.comment ? { comment: u.comment } : {}) }]));
    eth[i.name] = { layer3: l3, ...(i.comment ? { comment: i.comment } : {}) };
  }
  T.network = { interface: { ethernet: eth, tunnel: { units: tun } }, 'virtual-router': { [cfg.vr.name]: { interface: cfg.vr.ifaces, 'routing-table': { ip: { 'static-route': Object.fromEntries(cfg.vr.routes.map(r => [r.name, { destination: r.dest, ...(r.nh ? { nexthop: { 'ip-address': r.nh } } : {}), ...(r.iface ? { interface: r.iface } : {}), metric: r.metric || 10 }])) } } } }, profiles: { 'interface-management-profile': Object.fromEntries(cfg.mgmtProfiles.map(p => [p.name, Object.fromEntries(p.svc.map(s => [s, 'yes']))])) } };
  T.zone = Object.fromEntries(cfg.zones.map(z => [z.name, { network: { layer3: z.ifaces }, ...(z.userId ? { 'enable-user-identification': 'yes' } : {}), ...(z.zpp ? { 'zone-protection-profile': z.zpp } : {}) }]));
  T.address = Object.fromEntries(cfg.addr.map(a => [a.name, { [a.type]: a.value, ...(a.desc ? { description: a.desc } : {}), ...(a.tags && a.tags.length ? { tag: a.tags } : {}) }]));
  T['address-group'] = Object.fromEntries(cfg.addrGroups.map(g => [g.name, { static: g.members, ...(g.desc ? { description: g.desc } : {}) }]));
  T.service = Object.fromEntries(cfg.svc.map(s => [s.name, { protocol: { [s.proto]: { port: s.port } } }]));
  if (cfg.appGroups.length) T['application-group'] = Object.fromEntries(cfg.appGroups.map(g => [g.name, { members: g.members }]));
  if (cfg.appFilters.length) T['application-filter'] = Object.fromEntries(cfg.appFilters.map(f => [f.name, Object.fromEntries(['category', 'subcategory', 'technology', 'risk'].filter(k => f[k] && f[k].length).map(k => [k, f[k].map(String)]))]));
  const prof = {};
  if (cfg.urlProfiles.length) prof['url-filtering'] = Object.fromEntries(cfg.urlProfiles.map(p => { const by = {}; for (const [c, a] of Object.entries(p.cats || {})) if (a !== 'allow') (by[a] = by[a] || []).push(c); return [p.name, by]; }));
  if (cfg.decProfiles.length) prof.decryption = Object.fromEntries(cfg.decProfiles.map(p => [p.name, { 'ssl-forward-proxy': { 'block-expired-certificate': p.blockExpired ? 'yes' : 'no', 'block-untrusted-issuer': p.blockUntrusted ? 'yes' : 'no', 'block-unknown-cert': p.blockUnknown ? 'yes' : 'no' }, 'ssl-protocol-settings': { 'min-version': p.minVer || 'tls1-2' } }]));
  if (Object.keys(prof).length) T.profiles = prof;
  if (cfg.profileGroups.length) T['profile-group'] = Object.fromEntries(cfg.profileGroups.map(g => [g.name, Object.fromEntries([['virus', g.virus], ['spyware', g.spyware], ['vulnerability', g.vuln], ['url-filtering', g.url], ['file-blocking', g.file], ['wildfire-analysis', g.wildfire]].filter(x => x[1]).map(([k, v]) => [k, [v]]))]));
  const sec = r => ({ to: r.to, from: r.from, source: r.src, destination: r.dst, 'source-user': r.user, category: r.url, application: r.app, service: r.svc, 'source-hip': ['any'], 'destination-hip': ['any'], action: r.action, ...(r.type !== 'universal' ? { 'rule-type': r.type } : {}), ...(r.srcNeg ? { 'negate-source': 'yes' } : {}), ...(r.dstNeg ? { 'negate-destination': 'yes' } : {}), ...(r.logStart ? { 'log-start': 'yes' } : {}), ...(r.logEnd ? {} : { 'log-end': 'no' }), ...(r.profType === 'group' && r.group ? { 'profile-setting': { group: [r.group] } } : r.profType === 'profiles' ? { 'profile-setting': { profiles: Object.fromEntries(Object.entries(r.prof || {}).filter(x => x[1]).map(([k, v]) => [{ vuln: 'vulnerability', url: 'url-filtering', file: 'file-blocking', wildfire: 'wildfire-analysis' }[k] || k, [v]])) } } : {}), ...(r.desc ? { description: r.desc } : {}), ...(r.tags.length ? { tag: r.tags } : {}), ...(r.disabled ? { disabled: 'yes' } : {}), uuid: r.uuid });
  const nat = r => ({ 'source-translation': r.snat.type === 'none' ? undefined : r.snat.mode === 'interface' ? { 'dynamic-ip-and-port': { 'interface-address': { interface: r.snat.iface, ...(r.snat.ip ? { ip: r.snat.ip } : {}) } } } : { [r.snat.type]: { 'translated-address': r.snat.addrs || [] } }, 'destination-translation': r.dnat.type === 'none' ? undefined : { 'translated-address': r.dnat.addr, ...(r.dnat.port ? { 'translated-port': r.dnat.port } : {}) }, to: [r.to], from: r.from, source: r.src, destination: r.dst, service: r.svc, 'to-interface': r.toIf, ...(r.desc ? { description: r.desc } : {}), ...(r.disabled ? { disabled: 'yes' } : {}), uuid: r.uuid });
  const dec = r => ({ to: r.to, from: r.from, source: r.src, destination: r.dst, 'source-user': r.user, category: r.url, service: [r.svc], action: r.action, type: { [r.type]: {} }, profile: r.profile, 'log-success': r.logOk ? 'yes' : 'no', 'log-fail': r.logFail ? 'yes' : 'no', ...(r.disabled ? { disabled: 'yes' } : {}), uuid: r.uuid });
  const strip = o => JSON.parse(JSON.stringify(o));
  T.rulebase = { security: { rules: Object.fromEntries(cfg.security.map(r => [r.name, strip(sec(r))])) }, nat: { rules: Object.fromEntries(cfg.nat.map(r => [r.name, strip(nat(r))])) }, decryption: { rules: Object.fromEntries(cfg.decrypt.map(r => [r.name, strip(dec(r))])) }, 'default-security-rules': { rules: Object.fromEntries(Object.entries(cfg.defaults).filter(([, d]) => d.logEnd || d.logStart || d.group || (d.action !== 'deny' && d.action !== 'allow')).map(([n, d]) => [n, { action: d.action, ...(d.logEnd ? { 'log-end': 'yes' } : {}), ...(d.group ? { 'profile-setting': { group: [d.group] } } : {}) }])) } };
  T.shared = { certificate: Object.fromEntries(cfg.certs.map(c => [c.name, { 'subject-hash': (FW.util.hash(c.cn) >>> 0).toString(16).slice(0, 8), issuer: `/CN=${(cfg.certs.find(x => x.name === c.issuer) || c).cn}`, 'common-name': c.cn, algorithm: c.alg.split(' ')[0], ...(c.ca ? { ca: 'yes' } : {}), 'not-valid-after': c.expires.replace(/\//g, '-') }])), 'ssl-decrypt': { ...(cfg.certs.find(c => c.fwdTrust) ? { 'forward-trust-certificate': { rsa: cfg.certs.find(c => c.fwdTrust).name } } : {}), ...(cfg.certs.find(c => c.fwdUntrust) ? { 'forward-untrust-certificate': { rsa: cfg.certs.find(c => c.fwdUntrust).name } } : {}), 'trusted-root-CA': cfg.certs.filter(c => c.trustedRoot).map(c => c.name) } };
  return T;
}
const ORDER = ['network', 'zone', 'address', 'address-group', 'service', 'application-group', 'application-filter', 'profiles', 'profile-group', 'rulebase', 'shared'];
function fmtDefault(node, ind = '') {
  const out = [];
  for (const [k, v] of Object.entries(node)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) out.push(`${ind}${q(k)} ${L1(v)};`);
    else if (v && typeof v === 'object') { const inner = fmtDefault(v, ind + '  '); out.push(inner.length ? `${ind}${q(k)} {\n${inner.join('\n')}\n${ind}}` : `${ind}${q(k)};`); }
    else out.push(`${ind}${q(k)} ${q(v)};`);
  }
  return out;
}
function fmtSet(node, pre = 'set') {
  const out = [];
  for (const [k, v] of Object.entries(node)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) out.push(`${pre} ${q(k)} ${L1(v)}`);
    else if (v && typeof v === 'object') { const inner = fmtSet(v, `${pre} ${q(k)}`); out.push(...(inner.length ? inner : [`${pre} ${q(k)}`])); }
    else out.push(`${pre} ${q(k)} ${q(v)}`);
  }
  return out;
}
const sortTree = T => Object.fromEntries(ORDER.filter(k => T[k]).map(k => [k, T[k]]));
FW.tree = cfg => sortTree(tree(cfg));
FW.toSet = cfg => fmtSet(FW.tree(cfg)).filter(l => !/ uuid /.test(l));
FW.toText = cfg => fmtDefault(FW.tree(cfg)).join('\n');
// différences ligne à ligne (format set) : - retiré, + ajouté
FW.diffSet = (a, b) => { const A = new Set(a), B = new Set(b); return { del: a.filter(x => !B.has(x)), add: b.filter(x => !A.has(x)) }; };
const sub = (T, path) => { let n = T; for (const p of path) { if (!n || typeof n !== 'object' || Array.isArray(n)) return undefined; n = n[p]; } return n; };

// ===================================================================== jetons
function tokenize(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"' || c === '\'') { let j = i + 1, v = ''; while (j < s.length && s[j] !== c) v += s[j++]; out.push(v); i = j + 1; continue; }
    if (c === '[') { let j = i + 1; while (j < s.length && s[j] !== ']') j++; const inner = s.slice(i + 1, j).trim(); out.push(inner ? tokenize(inner).flat() : []); i = j + 1; continue; }
    let j = i, v = ''; while (j < s.length && !/\s/.test(s[j]) && s[j] !== '[') v += s[j++]; out.push(v); i = j;
  }
  return out;
}
const asList = v => Array.isArray(v) ? v : [v];
class CliErr extends Error {}
const bad = m => { throw new CliErr(m || 'Invalid syntax.'); };

// ===================================================================== commandes opérationnelles
const OP = {
  show: { 'system': 'Show system information', 'log': 'Show logs', 'interface': 'Show interface information', 'routing': 'Show routing information', 'running': 'Show running operational parameters', 'session': 'Show session information', 'user': 'Show user-ID information', 'jobs': 'Show job information', 'config': 'Show configuration', 'clock': 'Show system date and time', 'admins': 'Show administrators logged in', 'global-protect-gateway': 'Show GlobalProtect gateway information', 'advanced-routing': 'Show advanced routing information' },
  top: { check: 'Check', clear: 'Clear runtime parameters', configure: 'Manipulate software configuration information', debug: 'Debug and diagnose', exit: 'Exit this session', ping: 'Ping hosts and networks', quit: 'Exit this session', request: 'Make system-level requests', set: 'Set operational parameters', show: 'Show operational parameters', test: 'Run system tests', traceroute: 'Print route packets take to network host' },
};
function sysInfo(L) {
  const V = FW.VERSION; const up = 128 * 86400 + Math.floor((L.now - FW.util.T0) / 1000) + 3 * 3600 + 22 * 60;
  return [['hostname', 'fw01'], ['ip-address', V.mgt], ['public-ip-address', 'unknown'], ['netmask', '255.255.255.0'], ['default-gateway', '10.99.0.1'], ['ipv6-address', 'unknown'], ['mac-address', 'b4:0c:25:e1:0a:00'], ['time', new Date(L.now).toUTCString().replace(' GMT', '')], ['uptime', `${Math.floor(up / 86400)} days, ${pad(Math.floor(up % 86400 / 3600))}:${pad(Math.floor(up % 3600 / 60))}:${pad(up % 60)}`], ['family', '3400'], ['model', V.model], ['serial', V.serial], ['vm-mac-base', ''], ['sw-version', V.sw], ['global-protect-client-package-version', V.gp], ['device-dictionary-version', '182-604'], ['app-version', V.app], ['app-release-date', '2026/12/04 18:42:10 CET'], ['av-version', V.av], ['threat-version', V.threat], ['wildfire-version', V.wildfire], ['url-filtering-version', V.url], ['global-protect-datafile-version', 'unknown'], ['logdb-version', '12.1.4'], ['platform-family', '3400'], ['vpn-disable-mode', 'off'], ['multi-vsys', 'off'], ['ZTP', 'Disabled'], ['operational-mode', 'normal'], ['advanced-routing', 'off'], ['device-certificate-status', 'Valid']].map(([k, v]) => `${k}: ${v}`).join('\n');
}
function showInterfaces(L, which) {
  const cfg = L.run;
  if (which && which !== 'all' && which !== 'logical' && which !== 'hardware') {
    const i = cfg.ifaces.find(x => x.name === which); if (!i) bad('Invalid syntax.');
    const z = FW.ifaceZone(cfg, i.name) || ''; const inVr = cfg.vr.ifaces.includes(i.name);
    return `--------------------------------------------------------------------------------\nName: ${i.name}, ID: ${ifid(cfg, i)}\nLink status:\n  Runtime link speed/duplex/state: ${i.parent ? (cfg.ifaces.find(x => x.name === i.parent) || {}).speed || 'unknown' : i.speed || 'unknown'}\n  Configured link speed/duplex/state: auto/auto/auto\nMAC address:\n  Port MAC address b4:0c:25:e1:0a:${pad(ifid(cfg, i) % 99)}\nOperation mode: ${i.type === 'none' ? 'unconfigured' : 'layer3'}\n--------------------------------------------------------------------------------\nName: ${i.name}, ID: ${ifid(cfg, i)}\nOperation mode: ${i.type === 'none' ? 'unconfigured' : 'layer3'}\nVirtual router ${inVr ? cfg.vr.name : 'N/A'}\nInterface MTU 1500\nInterface IP address: ${i.ip.join(', ') || 'N/A'}\nInterface management profile: ${i.mgmt || 'N/A'}\nService configured: ${i.mgmt ? (cfg.mgmtProfiles.find(p => p.name === i.mgmt) || { svc: [] }).svc.join(' ') : ''}\nZone: ${z || 'N/A'}, virtual system: vsys1\nAdjust TCP MSS: no\nPolicing: no\n${i.tag ? `802.1q tag: ${i.tag}\n` : ''}--------------------------------------------------------------------------------`;
  }
  const hw = cfg.ifaces.filter(i => !i.parent && i.type !== 'tunnel');
  const lg = cfg.ifaces.filter(i => i.type !== 'none' && !(i.type === 'layer3' && !i.parent && !i.ip.length && cfg.ifaces.some(x => x.parent === i.name)));
  const H = `total configured hardware interfaces: ${hw.length}\n\nname                    id    speed/duplex/state            mac address\n--------------------------------------------------------------------------------\n${hw.map(i => `${i.name.padEnd(24)}${String(ifid(cfg, i)).padEnd(6)}${(i.speed || 'ukn/ukn/down').padEnd(30)}b4:0c:25:e1:0a:${pad(ifid(cfg, i) % 99)}`).join('\n')}\n\naggregation groups: 0\n`;
  const Lg = `\ntotal configured logical interfaces: ${lg.length}\n\nname                id    vsys zone             forwarding               tag    address\n------------------- ----- ---- ---------------- ------------------------ ------ ------------------\n${lg.map(i => `${i.name.padEnd(20)}${String(ifid(cfg, i)).padEnd(6)}${'1'.padEnd(5)}${(FW.ifaceZone(cfg, i.name) || '').padEnd(17)}${(cfg.vr.ifaces.includes(i.name) ? 'vr:' + cfg.vr.name : 'N/A').padEnd(25)}${String(i.tag || 0).padEnd(7)}${i.ip[0] || 'N/A'}`).join('\n')}\n`;
  return which === 'hardware' ? H : which === 'logical' ? Lg : H + Lg;
}
const ifid = (cfg, i) => { const m = /ethernet1\/(\d+)(?:\.(\d+))?/.exec(i.name); if (m) return m[2] ? 256 + (+m[2]) : 15 + (+m[1]); const t = /tunnel\.(\d+)/.exec(i.name); return t ? 768 + (+t[1]) : 5; };
function showRoutes(L, type) {
  const rs = FW.routes(L.run).filter(r => !type || (type === 'static' ? r.type === 'static' : type === 'connect' ? r.type === 'connected' : true));
  return `\nflags: A:active, ?:loose, C:connect, H:host, S:static, ~:internal, R:rip, O:ospf, B:bgp,\n       Oi:ospf intra-area, Oo:ospf inter-area, O1:ospf ext-type-1, O2:ospf ext-type-2, E:ecmp, M:multicast\n\n\nVIRTUAL ROUTER: ${L.run.vr.name} (id 1)\n  ==========\ndestination                                 nexthop                                 metric flags      age   interface          next-AS\n${rs.map(r => `${r.dest.padEnd(44)}${r.nh.padEnd(40)}${String(r.metric).padEnd(7)}${r.flags.padEnd(11)}${''.padEnd(6)}${r.iface.padEnd(19)}`).join('\n')}\ntotal routes shown: ${rs.length}\n`;
}
const appSvc = (cfg, r) => {
  if (r.app.includes('any')) return r.svc.includes('application-default') ? 'any/any/any/any' : r.svc.map(s => s === 'any' ? 'any/any/any/any' : FW.svcPorts(cfg, s).map(p => `any/${p.replace('/', '/any/')}`).join(' ')).join(' ');
  const apps = [...FW.appList(cfg, r.app)];
  return apps.map(a => { const d = FW.APPS[a]; const ports = r.svc.includes('application-default') ? (d ? d[4] : ['any']) : r.svc.includes('any') ? ['any'] : r.svc.flatMap(s => FW.svcPorts(cfg, s)); return ports.map(p => p === 'icmp' ? `${a}/icmp/any/any` : p === 'any' ? `${a}/any/any/any` : `${a}/${p.split('/')[0]}/any/${p.split('/')[1]}`).join(' '); }).join(' ');
};
// show system resources : instantané de top sur le plan de gestion (le plan de données se lit avec show running resource-monitor)
function sysRes(L) {
  return `top - 10:00:00 up 128 days,  3:22,  1 user,  load average: 0.84, 0.91, 0.88
Tasks: 214 total,   1 running, 213 sleeping,   0 stopped,   0 zombie
%Cpu(s):  9.6 us,  2.1 sy,  0.4 ni, 87.5 id,  0.2 wa,  0.0 hi,  0.2 si,  0.0 st
MiB Mem :  15739.2 total,   1904.6 free,   9022.8 used,   4811.8 buff/cache
MiB Swap:      0.0 total,      0.0 free,      0.0 used.   5874.1 avail Mem

  PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND
 4211 root      20   0 6382416   1.9g 498732 S  11.8  12.3   2103:44 mgmtsrvr
 4398 root      20   0 1290032 412880  39220 S   3.9   2.6    611:02 useridd
 4087 root      20   0  981244 301656  22104 S   2.0   1.9    402:18 logrcvr
 4466 root      20   0  760316 158204  19876 S   1.0   1.0    188:51 reportd
 4120 root      20   0  412676  88432  12060 S   0.7   0.5     97:30 devsrvr
 3951 nobody    20   0  299872  64212  10480 S   0.3   0.4     41:09 appweb3-sslvpn
    1 root      20   0    2556    924    832 S   0.0   0.0      2:11 init`;
}
function ruleBlock(cfg, r, idx) {
  return `"${r.name}; index: ${idx}" {\n        from ${L1(r.from)};\n        source ${L1(r.src)};\n        source-region none;\n        to ${L1(r.to)};\n        destination ${L1(r.dst)};\n        destination-region none;\n        user ${L1(r.user)};\n        source-device any;\n        destination-device any;\n        category ${L1(r.url)};\n        application/service ${(() => { const s = appSvc(cfg, r).split(' '); return s.length === 1 ? s[0] : `[ ${s.join(' ')} ]`; })()};\n        action ${r.action};\n        icmp-unreachable: ${r.icmpUnreach ? 'yes' : 'no'}\n        terminal yes;\n}`;
}
// correspondance de politique seule (sans NAT ni routage), comme « test security-policy-match »
FW.policyMatch = (cfg, t) => FW.secMatch(cfg, { from: t.from || null, to: t.to || null, src: t.src, dst: t.dst, proto: t.proto, dport: t.dport, user: t.user || null, cat: t.cat, app: t.app || null, all: t.all });
function parseKV(toks, keys) { const o = {}; for (let i = 0; i < toks.length; i++) { const k = toks[i]; if (!keys.includes(k)) bad(`Invalid syntax.`); const v = toks[++i]; if (v === undefined) bad('Invalid syntax.'); o[k] = v; } return o; }
function testSec(S, toks) {
  const o = parseKV(toks, ['from', 'to', 'source', 'destination', 'source-user', 'destination-port', 'protocol', 'application', 'category', 'show-all', 'source-port', 'destination-user']);
  if (!o.destination || !o.source) bad('Invalid syntax.');
  if (!o['destination-port'] || !o.protocol) return 'Server error : protocol and destination-port are required';
  const cfg = S.L.run; const proto = { '6': 'tcp', '17': 'udp', '1': 'icmp' }[o.protocol] || o.protocol;
  const t = { from: o.from, to: o.to, src: o.source, dst: o.destination, dport: +o['destination-port'], proto, app: o.application, cat: o.category, user: o['source-user'] ? normUser(o['source-user']) : null, all: o['show-all'] === 'yes' };
  const m = FW.policyMatch(cfg, t);
  const rec = { by: 'cli', t: S.L.now, q: t, rule: m.length ? m[m.length - 1].r.name : null };
  S.L.tests.push(rec); FW.touch(S.L);
  if (!m.length) {
    if (t.from && t.to) { const n = t.from === t.to ? 'intrazone-default' : 'interzone-default'; const d = cfg.defaults[n]; rec.rule = n; return `"${n}; index: ${cfg.security.length + (n === 'intrazone-default' ? 1 : 2)}" {\n        from ${t.from === t.to ? t.from : 'any'};\n        source any;\n        to ${t.from === t.to ? t.to : 'any'};\n        destination any;\n        user any;\n        category any;\n        application/service any/any/any/any;\n        action ${d.action};\n        icmp-unreachable: no\n        terminal yes;\n}`; }
    return 'No rule matched';
  }
  return m.map(x => ruleBlock(cfg, x.r, x.idx)).join('\n\n');
}
const normUser = u => { const s = String(u).toLowerCase(); return s.includes('\\') ? s : 'aurora\\' + s; };
function testNat(S, toks) {
  const o = parseKV(toks, ['from', 'to', 'source', 'destination', 'destination-port', 'protocol', 'source-port', 'to-interface']);
  if (!o.source || !o.destination || !o.protocol) bad('Invalid syntax.');
  const cfg = S.L.run; const f = { src: o.source, dst: o.destination, proto: { '6': 'tcp', '17': 'udp', '1': 'icmp' }[o.protocol] || 'tcp', dport: +(o['destination-port'] || 0) };
  const from = o.from || FW.srcZone(cfg, f.src); const pre = FW.lookup(cfg, f.dst); const to = o.to || (pre ? FW.ifaceZone(cfg, pre.iface) : null);
  const n = FW.natLookup(cfg, f, from, to); S.L.tests.push({ by: 'cli-nat', t: S.L.now, q: Object.assign({ from, to }, f), rule: n ? n.rule.name : null }); FW.touch(S.L);
  if (!n) return '';
  const r = n.rule;
  return `"${r.name}; index: ${n.idx}" {\n        nat-type ipv4;\n        from ${L1(r.from)};\n        source ${L1(r.src)};\n        to ${r.to};\n        to-interface  ;\n        destination ${L1(r.dst)};\n        service 0:${r.svc === 'any' ? 'any/any/any' : FW.svcPorts(cfg, r.svc).join(' ')};\n        translate-to "${r.snat.type !== 'none' ? `src: ${r.snat.iface || ''} ${IP.ipOf(r.snat.ip || '')} (${r.snat.type}) (pool idx: 1)` : ''}${r.dnat.type !== 'none' ? `${r.snat.type !== 'none' ? ' ' : ''}dst: ${(FW.addrValue(cfg, r.dnat.addr)[0] ? IP.n2ip(FW.addrValue(cfg, r.dnat.addr)[0][0]) : r.dnat.addr)}${r.dnat.port ? ':' + r.dnat.port : ''}` : ''}";\n        terminal no;\n}`;
}
function testDec(S, toks) {
  const o = parseKV(toks, ['from', 'to', 'source', 'destination', 'category', 'source-user', 'destination-port', 'protocol', 'application']);
  if (!o.source || !o.destination) bad('Invalid syntax.');
  const cfg = S.L.run; const f = FW.normFlow(S.L, { src: o.source, dst: o.destination, dport: +(o['destination-port'] || 443), cat: o.category });
  const from = o.from || FW.srcZone(cfg, f.src); const pre = FW.lookup(cfg, f.dst); const to = o.to || (pre ? FW.ifaceZone(cfg, pre.iface) : null);
  const d = FW.decLookup(cfg, Object.assign({}, f, { fromZone: from, toZone: to, user: o['source-user'] ? normUser(o['source-user']) : f.user }));
  S.L.tests.push({ by: 'cli-dec', t: S.L.now, q: Object.assign({ from, to }, f), rule: d.rule, action: d.action }); FW.touch(S.L);
  return d.rule ? `Matched rule: '${d.rule}' action: ${d.action}` : 'No rule matched';
}
function sessions(L) {
  const recent = L.logs.traffic.filter(e => e.type === 'end' && e.t >= L.now - 4 * MIN);
  return recent.map((e, k) => ({ id: 70000 + (e.sid % 9000) * 3 + k, e }));
}
function showSessions(S, toks) {
  const L = S.L;
  if (toks[0] === 'info') { const n = sessions(L).length; return `-------------------------------------------------------------------------------\nNumber of sessions supported:                 2097150\nNumber of allocated sessions:                 ${n * 37 + 1204}\nNumber of active TCP sessions:                ${n * 29 + 980}\nNumber of active UDP sessions:                ${n * 7 + 210}\nNumber of active ICMP sessions:               ${n + 14}\nNumber of active GTPc sessions:               0\nSession table utilization:                    0%\n-------------------------------------------------------------------------------`; }
  if (toks[0] === 'id') { const s = sessions(L).find(x => String(x.id) === toks[1]); if (!s) return `Session ${toks[1]} could not be found`; const e = s.e; return `\nSession          ${s.id}\n\n        c2s flow:\n                source:      ${e.src} [${e.from}]\n                dst:         ${e.dst}\n                proto:       ${e.proto === 'tcp' ? 6 : e.proto === 'udp' ? 17 : 1}\n                sport:       ${50000 + e.sid % 15000}           dport:      ${e.dport}\n                state:       ACTIVE          type:       FLOW\n                src user:    ${e.user || 'unknown'}\n                dst user:    unknown\n\n        s2c flow:\n                source:      ${e.natdst || e.dst} [${e.to}]\n                dst:         ${e.natsrc || e.src}\n                proto:       ${e.proto === 'tcp' ? 6 : 17}\n                state:       ACTIVE          type:       FLOW\n\n        start time                           : ${new Date(e.t).toUTCString().replace(' GMT', '')}\n        timeout                              : 3600 sec\n        total byte count(c2s)                : ${Math.round(e.bytes * 0.2)}\n        total byte count(s2c)                : ${Math.round(e.bytes * 0.8)}\n        vsys                                 : vsys1\n        application                          : ${e.app}\n        rule                                 : ${e.rule}\n        service timeout override(index)      : False\n        session to be logged at end          : True\n        session in session ager              : True\n        session updated by HA peer           : False\n        address/port translation             : ${e.natsrc ? 'source' : e.natdst ? 'destination' : 'none'}\n        nat-rule                             : ${e.natsrc || e.natdst ? 'NAT' : ''}\n        layer7 processing                    : completed\n        URL filtering enabled                : ${e.cat ? 'True' : 'False'}\n        URL category                         : ${e.cat || 'any'}\n        session via syn-cookies              : False\n        session terminated on host           : False\n        session traverses tunnel             : ${e.from === 'vpn' ? 'True' : 'False'}\n        session terminate tunnel             : False\n        captive portal session               : False\n        ingress interface                    : ${ifOfZone(L, e.from)}\n        egress interface                     : ${ifOfZone(L, e.to)}\n        session QoS rule                     : N/A (class 4)\n        tracker stage l7proc                 : ctd decoder done\n        end-reason                           : unknown`; }
  if (toks[0] !== 'all') bad('Invalid syntax.');
  let list = sessions(L);
  if (toks[1] === 'filter') {
    const o = parseKV(toks.slice(2), ['from', 'to', 'source', 'destination', 'destination-port', 'application', 'rule', 'state', 'protocol', 'source-user', 'nat', 'count', 'type']);
    list = list.filter(({ e }) => (!o.from || e.from === o.from) && (!o.to || e.to === o.to) && (!o.source || e.src === o.source) && (!o.destination || e.dst === o.destination) && (!o['destination-port'] || +o['destination-port'] === e.dport) && (!o.application || e.app === o.application) && (!o.rule || e.rule === o.rule) && (!o.protocol || (o.protocol === '6' ? e.proto === 'tcp' : o.protocol === '17' ? e.proto === 'udp' : true)) && (!o['source-user'] || e.user === normUser(o['source-user'])) && (!o.state || o.state === 'active') && (!o.nat || (o.nat === 'source' ? !!e.natsrc : o.nat === 'destination' ? !!e.natdst : o.nat === 'none' ? !e.natsrc && !e.natdst : true)));
    if (o.count === 'yes') return `Number of sessions that match filter: ${list.length}`;
  }
  if (!list.length) return 'No Active Sessions';
  return `--------------------------------------------------------------------------------\nID          Application    State   Type Flag  Src[Sport]/Zone/Proto (translated IP[Port])\nVsys                                          Dst[Dport]/Zone (translated IP[Port])\n--------------------------------------------------------------------------------\n${list.slice(-25).map(({ id, e }) => { const sp = 50000 + e.sid % 15000; const pr = e.proto === 'tcp' ? 6 : e.proto === 'udp' ? 17 : 1; return `${String(id).padEnd(12)}${String(e.app).slice(0, 14).padEnd(15)}${'ACTIVE'.padEnd(8)}${'FLOW'.padEnd(5)}${(e.natsrc ? 'NS' : e.natdst ? 'ND' : '').padEnd(6)}${e.src}[${sp}]/${e.from}/${pr}  (${e.natsrc || e.src}[${e.natsrc ? 20000 + e.sid % 40000 : sp}])\n${'vsys1'.padEnd(46)}${e.dst}[${e.dport}]/${e.to}  (${e.natdst || e.dst}[${e.dport}])`; }).join('\n')}`;
}
const ifOfZone = (L, z) => ((L.run.zones.find(x => x.name === z) || { ifaces: [''] }).ifaces[0]) || '';
function showUser(S, toks) {
  const L = S.L;
  if (toks[0] === 'ip-user-mapping') {
    let rows = FW.IDMAP.map(([ip, u, from]) => ({ ip, u, from }));
    if (toks[1] === 'ip') { rows = rows.filter(r => r.ip === toks[2]); if (!rows.length) return `No matched record`; const r = rows[0]; return `IP address:       ${r.ip} (vsys1)\nUser:             ${r.u}\nFrom:             ${r.from === 'GP' ? 'GP' : 'AD'}\nIdle Timeout:     ${r.from === 'GP' ? 'N/A' : '2617s'}\nMax. TTL:         ${r.from === 'GP' ? 'N/A' : '2617s'}\n\nGroup(s): ${(FW.USERS[r.u] || { groups: [] }).groups.map(g => FW.groupDN(g)).join(', ')}`; }
    if (toks[1] !== 'all') bad('Invalid syntax.');
    if (toks[2] === 'type') rows = rows.filter(r => r.from === String(toks[3] || '').toUpperCase());
    return `\nIP              Vsys   From    User                             IdleTimeout(s) MaxTimeout(s)\n--------------- ------ ------- -------------------------------- -------------- -------------\n${rows.map(r => `${r.ip.padEnd(16)}${'vsys1'.padEnd(7)}${r.from.padEnd(8)}${r.u.padEnd(33)}${(r.from === 'GP' ? 'Never' : String(2400 + FW.util.hash(r.ip) % 600)).padEnd(15)}${r.from === 'GP' ? 'Never' : String(2400 + FW.util.hash(r.ip) % 600)}`).join('\n')}\nTotal: ${rows.length} users`;
  }
  if (toks[0] === 'group') {
    if (toks[1] === 'list') return `${FW.GROUPS.map(g => FW.groupDN(g)).join('\n')}\n\nTotal: ${FW.GROUPS.length}\n* : Custom Group`;
    if (toks[1] === 'name') { const g = String(toks[2] || '').toLowerCase().replace(/^aurora\\/, '').replace(/^cn=([^,]+),.*/, '$1'); if (!FW.GROUPS.includes(g)) return `No group found: ${toks[2]}`; const mem = Object.entries(FW.USERS).filter(([, x]) => x.groups.includes(g)).map(([u]) => u); return `short name:  aurora\\${g}\nsource type: cloud-identity-engine\nsource:      aurora-cie\n\n[1     ] ${mem.join('\n[' + ' '.repeat(6) + '] ')}`.replace(/\[ {6}\]/g, (m, i) => m) + `\n\nTotal: ${mem.length}`; }
    bad('Invalid syntax.');
  }
  if (toks[0] === 'group-mapping' || toks[0] === 'cloud-identity-engine') return `Cloud Identity Engine: aurora-cie\n  Tenant:            aurora-sport.fr (Microsoft Entra ID)\n  Region:            Europe\n  Last sync:         ${dt(L.now - 33 * MIN)}\n  Groups:            ${FW.GROUPS.length}\n  Users:             402\n  Status:            Connected`;
  bad('Invalid syntax.');
}
function ping(S, toks) {
  const o = {}; for (let i = 0; i < toks.length; i++) { if (['source', 'host', 'count', 'size', 'interval'].includes(toks[i])) o[toks[i]] = toks[++i]; else bad('Invalid syntax.'); }
  if (!o.host) bad('Invalid syntax.');
  const cfg = S.L.run; const n = Math.min(10, +(o.count || 5)); const dst = o.host;
  if (!IP.isIP(dst)) return `ping: unknown host ${dst}`;
  const mine = ip => cfg.ifaces.some(i => FW.ifaceUp(cfg, i) && cfg.vr.ifaces.includes(i.name) && i.ip.some(c => IP.ipOf(c) === ip));
  if (o.source && !mine(o.source)) return `ping: bind: Cannot assign requested address`;
  S.L.cli.ran.push(`ping ${o.source || ''} ${dst}`);
  let ok;
  if (!o.source) ok = IP.inSpan(dst, IP.span('10.99.0.0/24'));
  else if (mine(dst)) ok = true;
  else { const r = FW.lookup(cfg, dst); const priv = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'].some(c => IP.inSpan(dst, IP.span(c))); ok = !!r && (r.dest === '0.0.0.0/0' ? !priv : !!FW.HOSTS[dst]) && !IP.inSpan(dst, IP.span('203.0.113.0/29')); }
  if (ok) S.L.cli.ran.push(`ping-ok ${dst}`);
  const head = `PING ${dst} (${dst})${o.source ? ` from ${o.source} ` : ' '}: 56(84) bytes of data.`;
  if (!ok) return `${head}\nFrom ${o.source || FW.VERSION.mgt} icmp_seq=1 Destination Host Unreachable\n${Array.from({ length: n - 1 }, (_, i) => `From ${o.source || FW.VERSION.mgt} icmp_seq=${i + 2} Destination Host Unreachable`).join('\n')}\n\n--- ${dst} ping statistics ---\n${n} packets transmitted, 0 received, +${n} errors, 100% packet loss, time ${n * 1000 + 3}ms`;
  const tms = Array.from({ length: n }, (_, i) => (mine(dst) ? 0.03 : IP.inSpan(dst, IP.span('10.0.0.0/8')) ? 0.4 : 4.1) + (FW.util.hash(dst + i) % 90) / 1000);
  return `${head}\n${tms.map((t, i) => `64 bytes from ${dst}: icmp_seq=${i + 1} ttl=${mine(dst) ? 64 : 63} time=${t.toFixed(3)} ms`).join('\n')}\n\n--- ${dst} ping statistics ---\n${n} packets transmitted, ${n} received, 0% packet loss, time ${n * 1000 + 5}ms\nrtt min/avg/max/mdev = ${Math.min(...tms).toFixed(3)}/${(tms.reduce((a, b) => a + b, 0) / n).toFixed(3)}/${Math.max(...tms).toFixed(3)}/0.011 ms`;
}
function showJobs(S, toks) {
  const J = S.L.jobs;
  if (toks[0] === 'id') { const j = J.find(x => String(x.id) === toks[1]); if (!j) return `Job ${toks[1]} not found`; return jobDetail(j); }
  return `\nEnqueued              Dequeued               ID  PositionInQ                              Type                         Status Result Completed\n------------------------------------------------------------------------------------------------------------------------------\n${J.slice().reverse().map(j => `${dt(j.t)}   ${dt(j.t)}   ${String(j.id).padEnd(5)}${''.padEnd(40)} ${j.type.padEnd(28)} FIN    ${(j.ok ? 'OK' : 'FAIL').padEnd(6)} ${dt(j.t + 41000).slice(11)}`).join('\n')}`;
}
const jobDetail = j => `\nEnqueued              Dequeued               ID  Type                         Status Result Completed\n------------------------------------------------------------------------------------------------------------------------------\n${dt(j.t)}   ${dt(j.t)}   ${j.id}  ${j.type.padEnd(28)} FIN    ${j.ok ? 'OK  ' : 'FAIL'}   ${dt(j.t + 41000).slice(11)}\nWarnings:\n${j.warns.map(w => '  ' + w).join('\n') || ''}\nDetails:${j.ok ? `\nConfiguration ${j.type === 'Validate' ? 'is valid' : 'committed successfully'}` : `\nValidation Error:\n${j.errs.join('\n')}\n${j.type === 'Validate' ? 'Validation failed' : 'Commit failed'}`}`;
function commitOut(S, job) {
  const pre = `\nCommit job ${job.id} is in progress. Use Ctrl+C to return to command prompt\n...........55%..........98%.......100%\n`;
  if (!job.ok) return `${pre}Validation Error:\n${job.errs.join('\n')}\nCommit failed`;
  return `${pre}${job.warns.map(w => 'Warning: ' + w).join('\n')}${job.warns.length ? '\n' : ''}${job.deps.length ? job.deps.map(d => `Warning: Rule '${d.rule}' : application dependency — ${d.apps.join(', ')} require(s) ${d.need.map(x => `'${x}'`).join(', ')} to be allowed`).join('\n') + '\n' : ''}Configuration committed successfully`;
}

// ===================================================================== mode configuration : set / delete / move / rename / show
const LISTK = { from: 'from', to: 'to', source: 'src', destination: 'dst', 'source-user': 'user', application: 'app', service: 'svc', category: 'url', tag: 'tags' };
const PROFK = { virus: 'virus', spyware: 'spyware', vulnerability: 'vuln', 'url-filtering': 'url', 'file-blocking': 'file', 'wildfire-analysis': 'wildfire' };
function addMembers(cur, vals) { vals = asList(vals); if (vals.includes('any')) return ['any']; const base = (cur || []).filter(x => x !== 'any'); for (const v of vals) if (!base.includes(v)) base.push(v); return base; }
function setSecurity(S, name, toks, del) {
  const L = S.L; const cand = FW.cand(L); const ex = cand.security.find(r => r.name === name);
  if (!toks.length) { if (del) { if (!ex) bad(); FW.act(L, 'rule.del', { rb: 'security', names: [name] }); return; } if (!ex) FW.act(L, 'rule.patch', { rb: 'security', name, patch: {} }); return; }
  const patch = {}; const r = ex ? clone(ex) : FW.mk.rule(name, { from: [], to: [], src: [], dst: [], app: [], svc: [], action: '' });
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i];
    if (LISTK[k]) { const v = toks[++i]; if (del) { const f = LISTK[k]; patch[f] = (patch[f] || r[f]).filter(x => !asList(v === undefined ? (patch[f] || r[f]) : v).includes(x)); if (!patch[f].length && ['user', 'url'].includes(f)) patch[f] = ['any']; continue; } if (v === undefined) bad(); const f = LISTK[k]; patch[f] = addMembers(patch[f] || r[f], v); continue; }
    if (del) bad();
    const v = toks[++i]; if (v === undefined) bad();
    if (k === 'action') { if (!['allow', 'deny', 'drop', 'reset-client', 'reset-server', 'reset-both'].includes(v)) bad(); patch.action = v; }
    else if (k === 'description') patch.desc = v;
    else if (k === 'disabled') patch.disabled = v === 'yes';
    else if (k === 'log-start') patch.logStart = v === 'yes';
    else if (k === 'log-end') patch.logEnd = v === 'yes';
    else if (k === 'negate-source') patch.srcNeg = v === 'yes';
    else if (k === 'negate-destination') patch.dstNeg = v === 'yes';
    else if (k === 'rule-type') { if (!['universal', 'intrazone', 'interzone'].includes(v)) bad(); patch.type = v; }
    else if (k === 'log-setting') patch.logFwd = v;
    else if (k === 'icmp-unreachable') patch.icmpUnreach = v === 'yes';
    else if (k === 'profile-setting') {
      if (v === 'group') { const g = toks[++i]; if (g === undefined) bad(); patch.profType = 'group'; patch.group = asList(g)[0]; patch.prof = {}; }
      else if (v === 'profiles') { const t = toks[++i], p = toks[++i]; if (!PROFK[t] || p === undefined) bad(); patch.profType = 'profiles'; patch.group = ''; patch.prof = Object.assign({}, (patch.prof || (r.profType === 'profiles' ? r.prof : {})), { [PROFK[t]]: asList(p)[0] }); }
      else bad();
    } else bad();
  }
  FW.act(L, 'rule.patch', { rb: 'security', name, patch });
}
function setNat(S, name, toks, del) {
  const L = S.L; const ex = FW.cand(L).nat.find(r => r.name === name);
  if (del && !toks.length) { if (!ex) bad(); FW.act(L, 'rule.del', { rb: 'nat', names: [name] }); return; }
  if (del) bad();
  const r = ex ? clone(ex) : FW.mk.natRule(name, { from: [], src: [], dst: [] }); const patch = {};
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i];
    if (k === 'from') patch.from = addMembers(patch.from || r.from, toks[++i]);
    else if (k === 'to') patch.to = asList(toks[++i])[0];
    else if (k === 'source') patch.src = addMembers(patch.src || r.src, toks[++i]);
    else if (k === 'destination') patch.dst = addMembers(patch.dst || r.dst, toks[++i]);
    else if (k === 'service') patch.svc = toks[++i];
    else if (k === 'to-interface') patch.toIf = toks[++i];
    else if (k === 'description') patch.desc = toks[++i];
    else if (k === 'disabled') patch.disabled = toks[++i] === 'yes';
    else if (k === 'source-translation') {
      const t = toks[++i];
      if (t === 'dynamic-ip-and-port') { const m = toks[++i]; if (m === 'interface-address') { if (toks[++i] !== 'interface') bad(); const ifn = toks[++i]; let ip = ''; if (toks[i + 1] === 'ip') { i++; ip = toks[++i]; } const ifo = FW.cand(L).ifaces.find(x => x.name === ifn); patch.snat = { type: 'dynamic-ip-and-port', mode: 'interface', iface: ifn, ip: ip || (ifo && ifo.ip[0]) || '' }; } else if (m === 'translated-address') patch.snat = { type: 'dynamic-ip-and-port', mode: 'addr', addrs: asList(toks[++i]) }; else bad(); }
      else if (t === 'static-ip') { if (toks[++i] !== 'translated-address') bad(); patch.snat = { type: 'static-ip', mode: 'addr', addrs: asList(toks[++i]) }; }
      else if (t === 'none') patch.snat = { type: 'none' }; else bad();
    } else if (k === 'destination-translation') {
      if (toks[++i] !== 'translated-address') bad(); patch.dnat = { type: 'static-ip', addr: asList(toks[++i])[0], port: '' };
      if (toks[i + 1] === 'translated-port') { i++; patch.dnat.port = toks[++i]; }
    } else bad();
    if (toks[i] === undefined) bad();
  }
  FW.act(L, 'rule.set', { rb: 'nat', rule: Object.assign(r, patch), orig: ex ? name : undefined });
}
function setDec(S, name, toks, del) {
  const L = S.L; const ex = FW.cand(L).decrypt.find(r => r.name === name);
  if (del && !toks.length) { if (!ex) bad(); FW.act(L, 'rule.del', { rb: 'decrypt', names: [name] }); return; }
  if (del) bad();
  const r = ex ? clone(ex) : FW.mk.decRule(name, {});
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i], v = toks[++i]; if (v === undefined) bad();
    if (LISTK[k] && k !== 'application' && k !== 'service' && k !== 'tag') r[LISTK[k]] = addMembers(ex ? r[LISTK[k]] : [], v);
    else if (k === 'service') r.svc = asList(v)[0];
    else if (k === 'action') { if (!['decrypt', 'no-decrypt', 'decrypt-and-forward'].includes(v)) bad(); r.action = v; }
    else if (k === 'type') { if (!['ssl-forward-proxy', 'ssh-proxy', 'ssl-inbound-inspection'].includes(v)) bad(); r.type = v; }
    else if (k === 'profile') r.profile = v;
    else if (k === 'log-success') r.logOk = v === 'yes';
    else if (k === 'log-fail') r.logFail = v === 'yes';
    else if (k === 'disabled') r.disabled = v === 'yes';
    else if (k === 'description') r.desc = v;
    else bad();
  }
  FW.act(L, 'rule.set', { rb: 'decrypt', rule: r, orig: ex ? name : undefined });
}
function refErr(L, kind, name) { const refs = FW.refsTo(FW.cand(L), kind, name); if (refs.length) throw new CliErr(`Error: ${name} cannot be deleted because of references from:\n${refs.map(r => ' ' + r).join('\n')}`); }
function cfgCmd(S, toks) {
  const L = S.L; const verb = toks[0]; const del = verb === 'delete';
  const path = S.path.concat(toks.slice(1));
  const [a, b, c, d] = path;
  if (verb === 'set' || verb === 'delete') {
    if (a === 'rulebase' && (b === 'security' || b === 'nat' || b === 'decryption') && c === 'rules') { if (!d) bad(); const rest = path.slice(4); if (b === 'security') setSecurity(S, d, rest, del); else if (b === 'nat') setNat(S, d, rest, del); else setDec(S, d, rest, del); return ''; }
    if (a === 'rulebase' && b === 'default-security-rules' && c === 'rules') { if (!['intrazone-default', 'interzone-default'].includes(d)) bad(); if (del) { FW.act(L, 'default.revert', { name: d }); return ''; } const rest = path.slice(4); const patch = {}; for (let i = 0; i < rest.length; i++) { const k = rest[i], v = rest[++i]; if (v === undefined) bad(); if (k === 'log-end') patch.logEnd = v === 'yes'; else if (k === 'log-start') patch.logStart = v === 'yes'; else if (k === 'action') patch.action = v; else if (k === 'profile-setting' && v === 'group') patch.group = asList(rest[++i])[0]; else bad(); } FW.act(L, 'default.set', { name: d, patch }); return ''; }
    if (a === 'address') {
      if (!b) bad(); const ex = FW.cand(L).addr.find(x => x.name === b);
      if (del) { if (!ex) bad(); if (path.length === 2) { refErr(L, 'addr', b); FW.act(L, 'obj.del', { kind: 'addr', names: [b] }); return ''; } bad(); }
      const o = ex ? clone(ex) : { name: b, type: 'ip-netmask', value: '', desc: '', tags: [] };
      for (let i = 2; i < path.length; i++) { const k = path[i], v = path[++i]; if (v === undefined) bad(); if (['ip-netmask', 'ip-range', 'fqdn', 'ip-wildcard'].includes(k)) { if (k === 'ip-netmask' && !(IP.isIP(v) || IP.isCIDR(v))) throw new CliErr(`Server error : ${b} -> ip-netmask '${v}' is not a valid IP address`); o.type = k; o.value = v; } else if (k === 'description') o.desc = v; else if (k === 'tag') o.tags = addMembers(o.tags, v); else bad(); }
      FW.act(L, 'obj.set', { kind: 'addr', obj: o }); return '';
    }
    if (a === 'address-group') { if (!b) bad(); const ex = FW.cand(L).addrGroups.find(x => x.name === b); if (del) { if (!ex) bad(); refErr(L, 'addrGroup', b); FW.act(L, 'obj.del', { kind: 'addrGroup', names: [b] }); return ''; } const o = ex ? clone(ex) : { name: b, members: [], desc: '', tags: [] }; for (let i = 2; i < path.length; i++) { const k = path[i], v = path[++i]; if (k === 'static') o.members = addMembers(o.members, v); else if (k === 'description') o.desc = v; else bad(); } FW.act(L, 'obj.set', { kind: 'addrGroup', obj: o }); return ''; }
    if (a === 'service') { if (!b) bad(); const ex = FW.cand(L).svc.find(x => x.name === b); if (del) { if (!ex) bad(); refErr(L, 'svc', b); FW.act(L, 'obj.del', { kind: 'svc', names: [b] }); return ''; } const o = ex ? clone(ex) : { name: b, proto: 'tcp', port: '', desc: '' }; if (path[2] !== 'protocol' || !['tcp', 'udp'].includes(path[3]) || path[4] !== 'port' || !path[5]) bad(); o.proto = path[3]; o.port = path[5]; FW.act(L, 'obj.set', { kind: 'svc', obj: o }); return ''; }
    if (a === 'application-group') { if (!b) bad(); const ex = FW.cand(L).appGroups.find(x => x.name === b); if (del) { if (!ex) bad(); refErr(L, 'appGroup', b); FW.act(L, 'obj.del', { kind: 'appGroup', names: [b] }); return ''; } if (path[2] !== 'members') bad(); FW.act(L, 'obj.set', { kind: 'appGroup', obj: { name: b, members: addMembers(ex ? ex.members : [], path[3]) } }); return ''; }
    if (a === 'zone') {
      if (!b) bad(); const ex = FW.cand(L).zones.find(x => x.name === b);
      if (del) { if (!ex) bad(); if (path.length === 2) { refErr(L, 'zone', b); FW.act(L, 'obj.del', { kind: 'zone', names: [b] }); return ''; } if (path[2] === 'network' && path[3] === 'layer3') { for (const i of asList(path[4])) FW.act(L, 'zone.iface', { iface: i, zone: null }); return ''; } bad(); }
      const o = ex ? clone(ex) : { name: b, type: 'layer3', ifaces: [], userId: false, zpp: '', logSetting: '' };
      if (!ex) FW.act(L, 'obj.set', { kind: 'zone', obj: o });
      for (let i = 2; i < path.length; i++) { const k = path[i]; if (k === 'network') { if (path[++i] !== 'layer3') bad(); const v = path[++i]; if (v === undefined) continue; for (const ifn of asList(v)) FW.act(L, 'zone.iface', { iface: ifn, zone: b }); } else if (k === 'enable-user-identification') FW.act(L, 'obj.set', { kind: 'zone', obj: Object.assign(clone(FW.cand(L).zones.find(x => x.name === b)), { userId: path[++i] === 'yes' }) }); else if (k === 'zone-protection-profile') FW.act(L, 'obj.set', { kind: 'zone', obj: Object.assign(clone(FW.cand(L).zones.find(x => x.name === b)), { zpp: path[++i] }) }); else bad(); }
      return '';
    }
    if (a === 'network' && b === 'interface' && c === 'ethernet') {
      const parent = d; if (!/^ethernet1\/\d+$/.test(parent || '')) bad();
      const cand = FW.cand(L); const pi = cand.ifaces.find(x => x.name === parent); if (!pi) bad();
      let rest = path.slice(4);
      if (rest[0] === 'layer3' && rest[1] === 'units') {
        const un = rest[2]; if (!un || !un.startsWith(parent + '.')) bad(); const ex = cand.ifaces.find(x => x.name === un);
        if (del && rest.length === 3) { if (!ex) bad(); FW.act(L, 'obj.del', { kind: 'iface', names: [un] }); return ''; }
        const o = ex ? clone(ex) : { name: un, type: 'layer3', parent, tag: 0, ip: [], mgmt: '', comment: '' };
        rest = rest.slice(3);
        for (let i = 0; i < rest.length; i++) { const k = rest[i], v = rest[++i]; if (v === undefined) bad(); if (k === 'tag') { if (!(+v >= 1 && +v <= 4094)) throw new CliErr(`Server error : ${un} -> tag '${v}' is not a valid value (1-4094)`); o.tag = +v; } else if (k === 'ip') { for (const x of asList(v)) { if (!IP.isCIDR(x)) throw new CliErr(`Server error : ${un} -> ip '${x}' is not a valid IP/netmask`); if (!o.ip.includes(x)) o.ip.push(x); } } else if (k === 'comment') o.comment = v; else if (k === 'interface-management-profile') o.mgmt = v; else bad(); }
        if (del) bad();
        FW.act(L, 'obj.set', { kind: 'iface', obj: o }); return '';
      }
      if (rest[0] === 'layer3') { if (del) bad(); const o = clone(pi); o.type = 'layer3'; rest = rest.slice(1); for (let i = 0; i < rest.length; i++) { const k = rest[i], v = rest[++i]; if (v === undefined) bad(); if (k === 'ip') o.ip = addMembers(o.ip, v); else if (k === 'interface-management-profile') o.mgmt = v; else bad(); } FW.act(L, 'obj.set', { kind: 'iface', obj: o }); return ''; }
      if (rest[0] === 'comment') { FW.act(L, 'obj.set', { kind: 'iface', obj: Object.assign(clone(pi), { comment: rest[1] || '' }) }); return ''; }
      bad();
    }
    if (a === 'network' && b === 'virtual-router') {
      if (c !== FW.cand(L).vr.name) throw new CliErr(`Server error : virtual-router '${c}' : ce pare-feu n'a qu'un virtual router, « default »`);
      const rest = path.slice(3);
      if (rest[0] === 'interface') { for (const i of asList(rest[1] || [])) FW.act(L, 'vr.iface', { iface: i, on: !del }); return ''; }
      if (rest[0] === 'routing-table' && rest[1] === 'ip' && rest[2] === 'static-route') {
        const rn = rest[3]; if (!rn) bad(); const ex = FW.cand(L).vr.routes.find(x => x.name === rn);
        if (del) { if (!ex) bad(); FW.act(L, 'obj.del', { kind: 'route', names: [rn] }); return ''; }
        const o = ex ? clone(ex) : { name: rn, dest: '', nh: '', iface: '', metric: 10 }; const r2 = rest.slice(4);
        for (let i = 0; i < r2.length; i++) { const k = r2[i]; if (k === 'destination') o.dest = r2[++i]; else if (k === 'nexthop') { if (r2[++i] !== 'ip-address') bad(); o.nh = r2[++i]; } else if (k === 'interface') o.iface = r2[++i]; else if (k === 'metric') o.metric = +r2[++i]; else bad(); }
        FW.act(L, 'obj.set', { kind: 'route', obj: o }); return '';
      }
      bad();
    }
    if (a === 'profile-group') { if (!b) bad(); const ex = FW.cand(L).profileGroups.find(x => x.name === b); if (del) { if (!ex) bad(); refErr(L, 'profileGroup', b); FW.act(L, 'obj.del', { kind: 'profileGroup', names: [b] }); return ''; } const o = ex ? clone(ex) : { name: b }; for (let i = 2; i < path.length; i++) { const k = PROFK[path[i]]; const v = path[++i]; if (!k || v === undefined) bad(); o[k] = asList(v)[0]; } FW.act(L, 'obj.set', { kind: 'profileGroup', obj: o }); return ''; }
    if (a === 'profiles' && b === 'url-filtering') { if (!c) bad(); const ex = FW.cand(L).urlProfiles.find(x => x.name === c); if (del && path.length === 3) { if (!ex) bad(); refErr(L, 'urlProfile', c); FW.act(L, 'obj.del', { kind: 'urlProfile', names: [c] }); return ''; } const o = ex ? clone(ex) : { name: c, cats: Object.fromEntries(FW.CATS.map(x => [x, 'allow'])), desc: '' }; for (let i = 3; i < path.length; i++) { const act = path[i], v = path[++i]; if (!['alert', 'allow', 'block', 'continue', 'override'].includes(act) || v === undefined) bad(); for (const cat of asList(v)) { if (!FW.CATS.includes(cat)) throw new CliErr(`Server error : profiles -> url-filtering -> ${c} -> ${act} '${cat}' is not a valid reference`); o.cats[cat] = act; } } FW.act(L, 'obj.set', { kind: 'urlProfile', obj: o }); return ''; }
    if (a === 'profiles' && b === 'decryption') { if (!c) bad(); const ex = FW.cand(L).decProfiles.find(x => x.name === c); if (del && path.length === 3) { if (!ex) bad(); refErr(L, 'decProfile', c); FW.act(L, 'obj.del', { kind: 'decProfile', names: [c] }); return ''; } const o = ex ? clone(ex) : { name: c, blockExpired: false, blockUntrusted: false, blockUnknown: false, blockTimeout: false, minVer: 'tls1-0', maxVer: 'max' }; const r = path.slice(3); for (let i = 0; i < r.length; i++) { const k = r[i]; if (k === 'ssl-forward-proxy') continue; if (k === 'ssl-protocol-settings') continue; const v = r[++i]; if (v === undefined) bad(); if (k === 'block-expired-certificate') o.blockExpired = v === 'yes'; else if (k === 'block-untrusted-issuer') o.blockUntrusted = v === 'yes'; else if (k === 'block-unknown-cert') o.blockUnknown = v === 'yes'; else if (k === 'block-timeout-cert') o.blockTimeout = v === 'yes'; else if (k === 'min-version') { if (!['sslv3', 'tls1-0', 'tls1-1', 'tls1-2', 'tls1-3'].includes(v)) bad(); o.minVer = v; } else if (k === 'max-version') o.maxVer = v; else bad(); } FW.act(L, 'obj.set', { kind: 'decProfile', obj: o }); return ''; }
    if (a === 'shared' && b === 'ssl-decrypt' && (c === 'forward-trust-certificate' || c === 'forward-untrust-certificate')) { const name = path[4]; if (path[3] !== 'rsa' || !name) bad(); if (!FW.cand(L).certs.some(x => x.name === name)) throw new CliErr(`Server error : ssl-decrypt -> ${c} -> rsa '${name}' is not a valid reference`); FW.act(L, 'cert.flag', { name, flag: c === 'forward-trust-certificate' ? 'fwdTrust' : 'fwdUntrust', on: !del }); return ''; }
    bad();
  }
  if (verb === 'move') {
    const [, rb, r, name, where, ref] = ['', ...path]; // path = rulebase security rules X where ref
    if (a !== 'rulebase' || !['security', 'nat', 'decryption'].includes(b) || c !== 'rules' || !d) bad();
    const w = path[4]; const rf = path[5]; if (!['top', 'bottom', 'before', 'after'].includes(w) || ((w === 'before' || w === 'after') && !rf)) bad();
    const k = b === 'decryption' ? 'decrypt' : b; if (!FW.cand(L)[k].some(x => x.name === d)) bad(); if (rf && !FW.cand(L)[k].some(x => x.name === rf)) bad();
    FW.act(L, 'rule.move', { rb: k, name: d, where: w, ref: rf }); return '';
  }
  if (verb === 'rename') {
    if (a !== 'rulebase' || !['security', 'nat', 'decryption'].includes(b) || c !== 'rules' || !d || path[4] !== 'to' || !path[5]) bad();
    const k = b === 'decryption' ? 'decrypt' : b; if (!FW.cand(L)[k].some(x => x.name === d)) bad(); if (FW.cand(L)[k].some(x => x.name === path[5])) throw new CliErr(`Server error : ${path[5]} already exists`);
    FW.act(L, 'rule.rename', { rb: k, name: d, to: path[5] }); return '';
  }
  bad();
}
const showCfg = (S, path, which) => {
  const cfg = which === 'run' ? S.L.run : FW.cand(S.L); const T = FW.tree(cfg);
  const node = path.length ? sub(T, path) : T;
  if (node === undefined) bad();
  const wrap = path.length ? { [path[path.length - 1]]: node } : node;
  if (S.fmt === 'set') return fmtSet(wrap, 'set' + (path.length > 1 ? ' ' + path.slice(0, -1).join(' ') : '')).filter(l => !/ uuid /.test(l)).join('\n');
  return fmtDefault(wrap).join('\n').replace(/\n\s*uuid [^\n]+/g, '');
};

// ===================================================================== aide contextuelle
const HELPT = {
  exec: { '': OP.top, show: OP.show, test: { 'security-policy-match': 'Test security policy match', 'nat-policy-match': 'Test NAT policy match', 'decryption-policy-match': 'Test decryption policy match' }, 'show system': { info: 'Show system information', resources: 'Show system resources (top snapshot)' }, 'show routing': { route: 'Show routing table', fib: 'Show forwarding table' }, 'show user': { 'ip-user-mapping': 'Show IP-user mappings', group: 'Show groups', 'cloud-identity-engine': 'Show Cloud Identity Engine status' }, 'show session': { all: 'Show all sessions', id: 'Show session detail', info: 'Show session table information' }, 'show running': { 'security-policy': 'Show security policy', 'nat-policy': 'Show NAT policy' }, 'show log': { traffic: 'Show traffic logs', threat: 'Show threat logs', url: 'Show URL logs', decryption: 'Show decryption logs', system: 'Show system logs' }, 'show jobs': { all: 'Show all jobs', id: 'Show job by ID', processed: 'Show processed jobs' }, 'show config': { running: 'Show running configuration', candidate: 'Show candidate configuration', diff: 'Show differences between running and candidate' }, 'show interface': { all: 'Show all interfaces', logical: 'Show logical interfaces', hardware: 'Show hardware interfaces', '<name>': 'interface name' }, 'test security-policy-match': { from: 'from zone', to: 'to zone', source: 'source IP address', destination: 'destination IP address', 'destination-port': 'destination port', protocol: 'IP protocol (6=tcp, 17=udp, 1=icmp)', application: 'application name', 'source-user': 'source user', category: 'URL category', 'show-all': 'show all potential match rules' }, ping: { source: 'Source address of echo request', host: 'Hostname or IP address of remote host', count: 'Number of requests to send (1..2000000000)' }, request: { certificate: 'Certificate operations', restart: 'Restart system or processes' }, 'request certificate': { generate: 'Generate a certificate' } },
  config: { '': { commit: 'Commit the candidate configuration', delete: 'Delete a configuration node', edit: 'Edit a configuration node', exit: 'Exit from configuration mode', move: 'Move a configuration node', quit: 'Exit from configuration mode', rename: 'Rename a configuration node', revert: 'Revert the candidate configuration', run: 'Run an operational mode command', set: 'Set a parameter', show: 'Show a configuration node', top: 'Exit to top level of configuration', up: 'Exit one level of configuration', validate: 'Validate the candidate configuration' }, set: { address: 'Address objects', 'address-group': 'Address groups', 'application-group': 'Application groups', network: 'Network configuration', 'profile-group': 'Security profile groups', profiles: 'Security profiles', rulebase: 'Policy rulebases', service: 'Service objects', shared: 'Shared configuration', zone: 'Security zones' }, 'set rulebase': { security: 'Security policy', nat: 'NAT policy', decryption: 'Decryption policy', 'default-security-rules': 'Default security rules' }, 'set rulebase security rules *': { action: 'allow | deny | drop | reset-client | reset-server | reset-both', application: 'Application(s) or any', category: 'URL categories', description: 'Description', destination: 'Destination address(es)', disabled: 'yes | no', from: 'Source zone(s)', 'log-end': 'yes | no', 'log-start': 'yes | no', 'negate-destination': 'yes | no', 'negate-source': 'yes | no', 'profile-setting': 'group <name> | profiles <type> <name>', 'rule-type': 'universal | intrazone | interzone', service: 'application-default | any | service object', source: 'Source address(es)', 'source-user': 'any | known-user | unknown | user or group', tag: 'Tags', to: 'Destination zone(s)' }, 'set rulebase nat rules *': { from: 'Source zone(s)', to: 'Destination zone', source: 'Source address(es)', destination: 'Destination address(es)', service: 'Service', 'source-translation': 'dynamic-ip-and-port | static-ip | none', 'destination-translation': 'translated-address <ip> [translated-port <port>]', description: 'Description', disabled: 'yes | no' }, move: { rulebase: 'move rulebase security rules <name> top | bottom | before <rule> | after <rule>' }, commit: { '<Enter>': 'Commit all changes', partial: 'partial admin <name> : commit only the changes of an administrator', description: 'Commit description' } },
};
function help(S, line) {
  const toks = tokenize(line.replace(/\?$/, '')).map(t => Array.isArray(t) ? '[...]' : t);
  const mode = S.mode === 'config' ? 'config' : 'exec';
  const H = HELPT[mode];
  let key = toks.join(' ');
  if (mode === 'config' && /^set rulebase (security|nat) rules \S+/.test(key)) key = key.replace(/^(set rulebase (?:security|nat) rules) \S+.*/, '$1 *');
  if (mode === 'exec' && /^test security-policy-match/.test(key)) key = 'test security-policy-match';
  let ent = H[key];
  if (!ent && toks.length) { const last = toks[toks.length - 1]; const parent = H[toks.slice(0, -1).join(' ')]; if (parent) { const m = Object.keys(parent).filter(k => k.startsWith(last)); if (m.length) ent = Object.fromEntries(m.map(k => [k, parent[k]])); } }
  if (!ent) return mode === 'exec' && key.startsWith('show') ? '  <Enter>  Finish input\n  |        Pipe through a command' : '  <value>  Value\n  <Enter>  Finish input';
  return Object.entries(ent).map(([k, v]) => `  ${k.padEnd(28)}${v}`).join('\n') + (mode === 'config' && key === '' ? '' : '');
}
function complete(S, line) {
  const m = /(\S*)$/.exec(line); const w = m[1]; const pre = line.slice(0, line.length - w.length);
  const toks = tokenize(pre).map(t => Array.isArray(t) ? '[...]' : t);
  const mode = S.mode === 'config' ? 'config' : 'exec'; const H = HELPT[mode];
  let key = toks.join(' ');
  if (mode === 'config' && /^set rulebase (security|nat) rules \S+/.test(key)) key = key.replace(/^(set rulebase (?:security|nat) rules) \S+.*/, '$1 *');
  if (/^test security-policy-match/.test(key)) key = 'test security-policy-match';
  const ent = H[key];
  const words = ent ? Object.keys(ent).filter(k => !k.startsWith('<')) : [];
  const cand = FW.cand(S.L);
  const extra = cand.zones.map(z => z.name).concat(cand.security.map(r => r.name), cand.addr.map(a => a.name), Object.keys(FW.APPS), cand.ifaces.map(i => i.name));
  const pool = words.length ? words : extra;
  const c = pool.filter(x => x.startsWith(w) && x !== w); if (!w && !words.length) return null;
  if (c.length === 1) return pre + c[0] + (words.length ? ' ' : '');
  if (c.length && w) { let p = c[0]; for (const x of c) while (!x.startsWith(p)) p = p.slice(0, -1); return p.length > w.length ? pre + p : null; }
  return null;
}

// ===================================================================== session, exécution
function session(L, name) { return { L, name, mode: 'exec', path: [], fmt: 'default', noHelpKey: false }; }
const prompt = S => S.mode === 'config' ? `${FW.ME}@fw01# ` : `${FW.ME}@fw01> `;
function exec(S, line) {
  const L = S.L; const raw = String(line); const t = raw.trim();
  if (!t) return { out: S.mode === 'config' ? '[edit' + (S.path.length ? ' ' + S.path.join(' ') : '') + ']' : '' };
  L.cli.hist.push(t); if (L.cli.hist.length > 200) L.cli.hist.shift();
  try {
    const out = run(S, t);
    if (out && typeof out === 'object') return out;
    const tail = S.mode === 'config' ? `\n[edit${S.path.length ? ' ' + S.path.join(' ') : ''}]` : '';
    return { out: (out || '') + tail };
  } catch (e) {
    if (e instanceof CliErr) return { out: e.message + (S.mode === 'config' ? `\n\n[edit${S.path.length ? ' ' + S.path.join(' ') : ''}]` : ''), err: true };
    console.error(e); return { out: 'Server error : erreur interne du simulateur (' + e.message + ')', err: true };
  }
}
function run(S, line) {
  const L = S.L;
  const pipe = line.split(/\s+\|\s+/); const base = pipe[0];
  let toks = tokenize(base);
  const flat = toks.map(x => Array.isArray(x) ? `[ ${x.join(' ')} ]` : x).join(' ');
  if (S.mode === 'config') {
    const v = toks[0];
    if (v === 'exit' || v === 'quit' || v === 'end') { if (S.path.length && v !== 'end') { S.path = []; return ''; } S.mode = 'exec'; S.path = []; return { out: 'Exiting configuration mode' }; }
    if (v === 'top') { S.path = []; return ''; }
    if (v === 'up') { S.path = S.path.slice(0, -1); return ''; }
    if (v === 'edit') { const p = S.path.concat(toks.slice(1)); if (!p.length) bad(); S.path = p.map(String); return ''; }
    if (v === 'run') { const prev = S.mode; S.mode = 'exec'; try { return opCmd(S, toks.slice(1), pipe); } finally { S.mode = prev; } }
    if (v === 'show') { L.cli.ran.push('cfg-show ' + flat); return grep(showCfg(S, S.path.concat(toks.slice(1)), 'cand'), pipe); }
    if (v === 'commit') {
      let scope = 'all', desc = ''; for (let i = 1; i < toks.length; i++) { if (toks[i] === 'partial') { if (toks[++i] !== 'admin') bad(); scope = asList(toks[++i])[0]; if (!scope) bad(); } else if (toks[i] === 'description') desc = toks[++i]; else if (toks[i] === 'force') { /* rien */ } else bad(); }
      if (!L.pend.length || (scope !== 'all' && !L.pend.some(p => p.who === scope))) return 'There are no changes to commit.';
      const job = FW.commit(L, { scope, desc }); L.cli.ran.push('commit'); return commitOut(S, job);
    }
    if (v === 'validate') { if (toks[1] !== 'full' && toks[1] !== 'partial') bad(); const job = FW.commit(L, { validate: true }); return `Validate job enqueued with jobid ${job.id}\n${job.id}\n\n${jobDetail(job)}`; }
    if (v === 'revert') { if (toks[1] !== 'config') bad(); let who = null; if (toks[2] === 'partial') { if (toks[3] !== 'admin' || !toks[4]) bad(); who = asList(toks[4])[0]; } FW.revert(L, who); return 'Candidate configuration reverted' + (who ? ` (admin ${who})` : ''); }
    if (['set', 'delete', 'move', 'rename'].includes(v)) { if (toks.length < 2 && !S.path.length) bad(); const r = cfgCmd(S, toks.map(x => x)); L.cli.ran.push('cfg ' + flat); return r; }
    if (v === 'save' || v === 'load') return 'Server error : non disponible dans cette simulation (utilise Device > Setup > Operations dans l\'interface web)';
    throw new CliErr(`Unknown command: ${v}`);
  }
  return opCmd(S, toks, pipe);
}
const grep = (out, pipe) => { if (pipe.length < 2) return out; const m = /^match\s+(.+)$/.exec(pipe[1].trim()); if (m) { const re = new RegExp(m[1].replace(/^"|"$/g, ''), 'i'); return String(out).split('\n').filter(l => re.test(l)).join('\n'); } const e = /^except\s+(.+)$/.exec(pipe[1].trim()); if (e) { const re = new RegExp(e[1].replace(/^"|"$/g, ''), 'i'); return String(out).split('\n').filter(l => !re.test(l)).join('\n'); } throw new CliErr('Invalid syntax.'); };
function opCmd(S, toks, pipe) {
  const L = S.L; const v = toks[0]; const flat = toks.map(x => Array.isArray(x) ? `[ ${x.join(' ')} ]` : x).join(' ');
  L.cli.ran.push(flat); if (L.cli.ran.length > 120) L.cli.ran.shift();
  FW.touch(L);
  switch (v) {
    case 'configure': S.mode = 'config'; S.path = []; return { out: 'Entering configuration mode\n[edit]' };
    case 'exit': case 'quit': return { out: '[Simulation] Fin de session SSH ignorée : tu restes connecté à fw01.' };
    case 'show': {
      const w = toks[1];
      if (w === 'system' && toks[2] === 'info') return grep(sysInfo(L), pipe);
      if (w === 'system' && toks[2] === 'resources') return grep(sysRes(L), pipe);
      if (w === 'clock') { const d = new Date(L.now); const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return `${DN[d.getUTCDay()]} ${MN[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} CET ${d.getUTCFullYear()}`; }
      if (w === 'interface') { if (!toks[2]) bad(); return grep(showInterfaces(L, toks[2]), pipe); }
      if (w === 'routing') { if (toks[2] === 'route' || toks[2] === 'fib') { const tp = toks[3] === 'type' ? toks[4] : null; return grep(showRoutes(L, tp), pipe); } bad(); }
      if (w === 'advanced-routing') return 'Server error : Advanced Routing is not enabled on this device (legacy routing engine, virtual-router default).';
      if (w === 'running') { if (toks[2] === 'security-policy') return grep(L.run.security.filter(r => !r.disabled).map((r, i) => ruleBlock(L.run, r, L.run.security.indexOf(r) + 1)).join('\n\n'), pipe); if (toks[2] === 'nat-policy') return grep(L.run.nat.map((r, i) => testNatBlock(L.run, r, i + 1)).join('\n\n'), pipe); bad(); }
      if (w === 'session') return grep(showSessions(S, toks.slice(2)), pipe);
      if (w === 'user') return grep(showUser(S, toks.slice(2)), pipe);
      if (w === 'jobs') return showJobs(S, toks.slice(2));
      if (w === 'log') return grep(showLog(S, toks.slice(2)), pipe);
      if (w === 'admins') return `Admin           From                       Client Session-start         Idle-for  Session-expiry\n------------------------------------------------------------------------------------------------\nquentin         10.10.2.15                 CLI    ${dt(L.now - 4 * MIN)} 00:00:00s ${dt(L.now + 60 * MIN)}\nquentin         10.10.2.15                 Web    ${dt(L.now - 7 * MIN)} 00:00:12s ${dt(L.now + 60 * MIN)}${L.pend.some(p => p.who === 'marion.l') ? `\nmarion.l        10.10.2.16                 Web    ${dt(L.now - 52 * MIN)} 00:31:40s ${dt(L.now + 8 * MIN)}` : ''}`;
      if (w === 'config') { const k = toks[2]; if (k === 'diff') { const d = FW.diffSet(FW.toSet(L.run), FW.toSet(FW.cand(L))); return d.del.length + d.add.length ? d.del.map(x => '- ' + x).concat(d.add.map(x => '+ ' + x)).join('\n') : ''; } if (k === 'running') return grep(FW.toText(L.run), pipe); if (k === 'candidate') return grep(FW.toText(FW.cand(L)), pipe); bad(); }
      if (w === 'global-protect-gateway') { if (toks[2] !== 'current-user') bad(); return `\nGlobalProtect Gateway: GW-Aurora (2 users)\nTunnel Name          : GW-Aurora-N\n\tDomain-User Name       : aurora\\karim.haddad\n\tComputer               : PC-COM-NOMADE-03\n\tPrimary Username       : aurora\\karim.haddad\n\tClient                 : Microsoft Windows 11 Pro , 64-bit\n\tVirtual IP             : 10.50.0.27\n\tPublic IP              : 198.51.100.161\n\tTunnel Type            : IPSec\n\tLogin Time             : ${dt(L.now - 50 * MIN)}\n\n\tDomain-User Name       : aurora\\quentin\n\tComputer               : PC-QUENTIN-PORTABLE\n\tPrimary Username       : aurora\\quentin\n\tClient                 : Microsoft Windows 11 Pro , 64-bit\n\tVirtual IP             : 10.50.0.12\n\tPublic IP              : 192.0.2.88\n\tTunnel Type            : IPSec\n\tLogin Time             : ${dt(L.now - 22 * MIN)}`; }
      if (!w) bad();
      throw new CliErr('Invalid syntax.');
    }
    case 'test': {
      const w = toks[1];
      if (w === 'security-policy-match') return testSec(S, toks.slice(2));
      if (w === 'nat-policy-match') return testNat(S, toks.slice(2));
      if (w === 'decryption-policy-match') return testDec(S, toks.slice(2));
      bad();
    }
    case 'ping': return ping(S, toks.slice(1));
    case 'check': if (toks[1] === 'pending-changes') return L.pend.length ? 'yes' : 'no'; bad();
    case 'set': if (toks[1] === 'cli' && toks[2] === 'pager') return ''; if (toks[1] === 'cli' && toks[2] === 'config-output-format' && ['set', 'default', 'xml', 'json'].includes(toks[3])) { S.fmt = toks[3] === 'set' ? 'set' : 'default'; return ''; } bad();
    case 'request': {
      if (toks[1] === 'certificate' && toks[2] === 'generate') {
        const o = {}; const r = toks.slice(3); for (let i = 0; i < r.length; i++) o[r[i]] = r[++i];
        const name = o['certificate-name'], cn = o.name; if (!name || !cn) bad();
        const cand = FW.cand(L); if (cand.certs.some(c => c.name === name)) return `Server error : certificate ${name} already exists`;
        const signer = o['signed-by']; if (signer && !cand.certs.some(c => c.name === signer && c.ca && c.key)) return `Server error : signing certificate ${signer} not found or has no private key`;
        FW.act(L, 'obj.set', { kind: 'cert', obj: { name, cn, issuer: signer || name, ca: o.ca === 'yes', key: true, alg: `RSA ${o['rsa-nbits'] || 2048}`, expires: '2028/12/07', fwdTrust: false, fwdUntrust: false, trustedRoot: false, usage: '' } });
        return `Successfully generated certificate ${name}\n[Simulation] Le certificat est dans la configuration candidate : pense au commit.`;
      }
      if (toks[1] === 'restart' || toks[1] === 'system') return '[Simulation] Redémarrage refusé : 400 personnes passent par fw01.';
      bad();
    }
    case 'debug': case 'clear': return '[Simulation] Commande non disponible dans cet environnement d\'apprentissage.';
    case 'traceroute': { const o = {}; for (let i = 1; i < toks.length; i++) o[toks[i]] = toks[++i]; if (!o.host) bad(); return `traceroute to ${o.host} (${o.host}), 30 hops max, 60 byte packets\n 1  ${FW.lookup(L.run, o.host) && FW.lookup(L.run, o.host).dest === '0.0.0.0/0' ? '203.0.113.1  1.204 ms  1.188 ms  1.161 ms\n 2  * * *\n 3  ' + o.host + '  6.841 ms  6.902 ms  6.877 ms' : o.host + '  0.412 ms  0.398 ms  0.377 ms'}`; }
    default: throw new CliErr(`Unknown command: ${v}`);
  }
}
const LOGK = { rule: 'rule', app: 'app', src: 'src', dst: 'dst', from: 'from', to: 'to', action: 'action', severity: 'sev', 'dst-port': 'dport', user: 'user', category: 'cat' };
function showLog(S, toks) {
  const L = S.L; const type = toks[0]; if (!['traffic', 'threat', 'url', 'decryption', 'system'].includes(type)) bad();
  let rows = type === 'system' ? FW.systemLog(L) : (L.logs[type] || []).slice().reverse(); const conds = [];
  for (let i = 1; i < toks.length; i++) { const k = toks[i]; const op = toks[++i]; const v = toks[++i]; if (v === undefined) bad(); if (k === 'direction') continue; if (!LOGK[k] || !['equal', 'in'].includes(op)) bad(); conds.push([LOGK[k], op, v]); }
  rows = rows.filter(e => conds.every(([k, op, v]) => op === 'in' && IP.span(v) ? IP.inSpan(String(e[k] || ''), IP.span(v)) : String(e[k]).toLowerCase() === String(v).toLowerCase())).slice(0, 25);
  L.filters.push(type + ':cli ' + toks.slice(1).join(' ')); FW.touch(L);
  if (!rows.length) return 'No logs matched the query.';
  const T = s => dt(s);
  if (type === 'threat') return `Time                Type          Severity Src IP          Dst IP          App             Action      Threat/Content Name\n------------------- ------------- -------- --------------- --------------- --------------- ----------- --------------------------------\n${rows.map(e => `${T(e.t)} ${String(e.ttype).slice(0, 13).padEnd(13)} ${String(e.sev).slice(0, 8).padEnd(8)} ${String(e.src).slice(0, 15).padEnd(15)} ${String(e.dst).slice(0, 15).padEnd(15)} ${String(e.app).slice(0, 15).padEnd(15)} ${String(e.action).slice(0, 11).padEnd(11)} ${e.name}`).join('\n')}`;
  if (type === 'url') return `Time                Category                 Src IP          Action        URL\n------------------- ------------------------ --------------- ------------- --------------------------------\n${rows.map(e => `${T(e.t)} ${String(e.cat).slice(0, 24).padEnd(24)} ${String(e.src).slice(0, 15).padEnd(15)} ${String(e.action).slice(0, 13).padEnd(13)} ${e.url}`).join('\n')}`;
  if (type === 'system') return rows.map(e => `${T(e.t)} ${String(e.type).padEnd(14)} ${String(e.sev).padEnd(13)} ${e.desc}`).join('\n');
  return `Time                App             From       Src Port  Source          Rule                 To         Dst Port Destination     Action\n------------------- --------------- ---------- --------  --------------- -------------------- ---------- -------- --------------- -------\n${rows.map(e => `${T(e.t)} ${String(e.app).slice(0, 15).padEnd(15)} ${String(e.from).slice(0, 10).padEnd(10)} ${String(50000 + e.sid % 15000).slice(0, 9).padEnd(9)} ${String(e.src).slice(0, 15).padEnd(15)} ${String(e.rule || e.decRule).slice(0, 20).padEnd(20)} ${String(e.to).slice(0, 10).padEnd(10)} ${String(e.dport).slice(0, 8).padEnd(8)} ${String(e.dst).slice(0, 15).padEnd(15)} ${e.action || ''}`).join('\n')}`;
}
function testNatBlock(cfg, r, idx) { return `"${r.name}; index: ${idx}" {\n        nat-type ipv4;\n        from ${L1(r.from)};\n        source ${L1(r.src)};\n        to ${r.to};\n        to-interface  ;\n        destination ${L1(r.dst)};\n        service 0:any/any/any;\n        translate-to "${r.snat.type !== 'none' ? `src: ${r.snat.iface || ''} ${IP.ipOf(r.snat.ip || '')} (${r.snat.type}) (pool idx: 1)` : ''}${r.dnat.type !== 'none' ? ` dst: ${r.dnat.addr}${r.dnat.port ? ':' + r.dnat.port : ''}` : ''}";\n        terminal no;\n}`; }
const classify = t => /^(Invalid syntax\.|Unknown command|Server error|Error:|Validation Error|Commit failed|Validation failed| rulebase ->| zone ->| network ->| address-group ->| profile-group ->| SSL Forward|ping: |From .* Destination Host Unreachable|No rule matched)/.test(t) ? 'err' : /^Warning:/.test(t) ? 'chg' : /^(Configuration committed successfully|Configuration is valid|Successfully generated)/.test(t) ? 'okk' : /^\[edit/.test(t) ? 'sys' : /^\[Simulation\]/.test(t) ? 'sys' : /^(Entering|Exiting) configuration mode/.test(t) ? 'sys' : /^\+ /.test(t) ? 'dadd' : /^- /.test(t) ? 'ddel' : null;
FW.cli = { session, exec, prompt, help, complete, classify, tokenize };

// ===================================================================== adaptateur ENGINE
G.ENGINE = {
  createLab: spec => FW.createLab(spec),
  api: FW.api,
  session: (L, name) => { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return FW.cli.session(L, name); },
  exec: (S, line) => { const r = FW.cli.exec(S, line); return { out: r.out || '', clear: r.clear || undefined }; },
  prompt: S => FW.cli.prompt(S), help: (S, line) => FW.cli.help(S, line), complete: (S, line) => FW.cli.complete(S, line), classify: line => FW.cli.classify(line),
  tabInfo: L => ({ ok: !L.pend.some(p => p.who === FW.ME), label: L.pend.some(p => p.who === FW.ME) ? 'PAN-OS 12.1 · modifications non commitées' : 'PAN-OS 12.1 · SSH' }),
  termBanner: 'SSH vers fw01 (PA-3410, PAN-OS 12.1.8 simulé) en tant que quentin. « ? » affiche l\'aide, Tab complète, ↑↓ historique. « configure » pour le mode configuration.',
  consoles: L => [{ id: 'fw', label: 'fw01 · PAN-OS', icon: 'shield', url: 'fw01.aurora.local/#dashboard', mount: (el, ctx) => FW.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  // le temps du pare-feu avance (nouveaux journaux) : 1 minute simulée toutes les 8 secondes réelles
  tick: (L, ms) => { L._acc = (L._acc || 0) + ms; if (L._acc < 8000) return false; L._acc = 0; FW.advance(L, MIN); return undefined; },
  snapshot: L => FW.snapshot(L),
  restore: (spec, json) => FW.restore(spec, json),
};
G.COURSE = {
  ach: [['ngfw-tour', 'Premier tour', 'Ajouter un VLAN à fw01, de la sous-interface au commit.'], ['ngfw-appid', 'App-ID', 'Remplacer un accès Internet any/any par une règle App-ID.'], ['ngfw-seg', 'Cloisonné', 'Isoler les invités et débusquer une règle masquée.'], ['ngfw-nat', 'Pré-NAT, post-NAT', 'Publier un service et réussir le U-turn.'], ['ngfw-userid', 'Qui est là ?', 'Ouvrir l\'administration aux seuls admins réseau.'], ['ngfw-threat', 'Chasseur de menaces', 'Profils de sécurité, filtrage d\'URL et quarantaine.'], ['ngfw-decrypt', 'Voir dans le TLS', 'Déchiffrer sans trahir la confiance.'], ['ngfw-boss', 'Grand ménage', 'Nettoyer une base de règles héritée sans rien casser.']],
  missionAch: { 'ngfw-1': 'ngfw-tour', 'ngfw-2': 'ngfw-appid', 'ngfw-3': 'ngfw-seg', 'ngfw-4': 'ngfw-nat', 'ngfw-5': 'ngfw-userid', 'ngfw-6': 'ngfw-threat', 'ngfw-7': 'ngfw-decrypt', 'ngfw-8': 'ngfw-boss' },
  termBanner: G.ENGINE.termBanner,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
