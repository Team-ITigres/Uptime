/* Uptime — cours CCIE « Piloter par API : vManage, DNA Center et telemetry » : modèle du simulateur, sans DOM (espace G.CAPI).
   Équipements IOS XE 17.9, liens, OSPF et CDP, abonnements de telemetry, collecteur Telegraf, horloge, tâches planifiées, aiguillage HTTP,
   cycle de vie d'une mission et assistants des objectifs. Les API de vManage 20.9 et de DNA Center 2.3 sont dans sim-vmanage.js et sim-dnac.js.
   Terminaux, consoles, curl, Python, newman et cron lisent et modifient tous le même état L ; rien n'est figé dans une réponse d'API. */
(function (G) {
'use strict';
const X = G.CAPI = {};
const clone = o => JSON.parse(JSON.stringify(o));
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n), two = n => String(n).padStart(2, '0');
const HOME = '/home/netops/cciapi', PW = 'Auror4-Net27';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EPOCH = Date.UTC(2027, 2, 16, 8, 30, 5);
const now = L => new Date((L.spec.base || EPOCH) + L.t);
const hms = d => `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
const stamp = L => { const d = now(L); return `*${MON[d.getUTCMonth()]} ${lpad(d.getUTCDate(), 2)} ${hms(d)}.${String(d.getUTCMilliseconds()).padStart(3, '0')}`; };
const longDate = L => { const d = now(L); return `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${lpad(d.getUTCDate(), 2)} ${hms(d)} UTC ${d.getUTCFullYear()}`; };
const iso = (L, off = 0) => new Date(+now(L) + off).toISOString();
const ev = (L, k, o = {}) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 700) L.ev.shift(); };
const hash = s => { let h = 0x811c9dc5; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
const hex = (s, n) => { let o = ''; for (let i = 0; o.length < n; i++) o += hash(s + '#' + i).toString(16).padStart(8, '0'); return o.slice(0, n); };
const uuid = s => { const h = hex(s, 32); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20)}`; };
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const b64 = s => { const B = Array.from(unescape(encodeURIComponent(s))).map(c => c.charCodeAt(0)); let o = ''; for (let i = 0; i < B.length; i += 3) { const n = (B[i] << 16) | ((B[i + 1] || 0) << 8) | (B[i + 2] || 0); o += A64[n >> 18] + A64[(n >> 12) & 63] + (i + 1 < B.length ? A64[(n >> 6) & 63] : '=') + (i + 2 < B.length ? A64[n & 63] : '='); } return o; };
const unb64 = s => { let n = 0, k = 0, o = ''; for (const c of String(s).replace(/=+$/, '')) { const v = A64.indexOf(c); if (v < 0) return null; n = (n << 6) | v; k += 6; if (k >= 8) { k -= 8; o += String.fromCharCode((n >> k) & 255); } } try { return decodeURIComponent(escape(o)); } catch (e) { return o; } };
const isIp = s => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every(x => +x < 256);
const isMask = s => isIp(s) && /^1*0*$/.test(s.split('.').map(x => (+x).toString(2).padStart(8, '0')).join(''));
const isIp6 = s => /^[0-9a-f:]+$/i.test(s) && s.includes(':') && (s.match(/::/g) || []).length <= 1 && !/:::/.test(s) && s.split(':').every(x => x.length < 5) && (s.includes('::') ? s.split(':').length <= 8 : s.split(':').length === 8);
const n4 = s => s.split('.').reduce((a, b) => a * 256 + +b, 0);
const same4 = (a, b, len) => len <= 0 || Math.floor(n4(a) / 2 ** (32 - len)) === Math.floor(n4(b) / 2 ** (32 - len));
const x6 = s => { const [a, b] = s.toLowerCase().split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : []; const m = s.includes('::') ? Array(8 - l.length - r.length).fill('0') : []; return l.concat(m, r).map(v => (v || '0').padStart(4, '0')).join(''); };
const same6 = (a, b, len) => x6(a).slice(0, len / 4) === x6(b).slice(0, len / 4), eq6 = (a, b) => isIp6(a) && isIp6(b) && x6(a) === x6(b);
const lmask = n => [0, 1, 2, 3].map(i => 256 - 2 ** (8 - Math.max(0, Math.min(8, n - 8 * i)))).join('.');

// ================================================================ équipements IOS XE gérés en mode autonome (campus et routeurs)
const PH = ['GigabitEthernet', 'TenGigabitEthernet', 'Loopback', 'Vlan'];
function longIf(t) { const m = /^([a-z-]+)\s*(\d[\d/.]*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(); if (k.length < 2) return null; const f = PH.find(x => x.toLowerCase().startsWith(k)); return f ? f + m[2] : null; }
const shortIf = n => n.replace(/^([A-Za-z]{2})[A-Za-z]+/, '$1'), virt = n => /^(Loopback|Vlan)/.test(n);
const MODEL = { rt: ['C8000V', 'Routers', 'Cisco Catalyst 8000V Edge Software', 'BORDER ROUTER'], cr: ['C9500-24Y4C', 'Switches and Hubs', 'Cisco Catalyst 9500 Switch', 'CORE'], sw: ['C9300-48P', 'Switches and Hubs', 'Cisco Catalyst 9300 Switch', 'ACCESS'] };
function mkDev(name, o) {
  const d = { name, host: o.host || name, kind: o.kind || 'sw', mgmt: o.mgmt, mgmt6: o.mgmt6 || '', ver: '17.9.4a', ifs: {}, order: [], users: { netops: { priv: 15, pw: PW } }, nc: true, ntp: [], logh: [], loc: '', motd: '', vlans: {}, sub: {}, rcv: {}, prof: {}, log: [], files: {}, inv: true, on: true, touched: 0 };
  for (const [n, i] of Object.entries(o.ifs || {})) addIf(d, longIf(n), i); for (const [v, n] of Object.entries(o.vlans || {})) d.vlans[v] = n; Object.assign(d, clone(o.set || {})); return d;
}
const ifRank = x => { const m = /^([A-Za-z]+)([\d/.]+)$/.exec(x); return [PH.indexOf(m[1]) === 2 ? 0 : m[1] === 'Vlan' ? 1 : 2, ...m[2].split(/[/.]/).map(Number)]; };
function addIf(d, n, i = {}) { if (!d.ifs[n]) { d.ifs[n] = Object.assign({ desc: '', ip: '', mask: '', ip6: '', shut: false, phys: true, mode: '', vlan: 0, voice: 0, ospf: false }, i); d.order.push(n); d.order.sort((a, b) => { const x = ifRank(a), y = ifRank(b); for (let k = 0; k < 4; k++) if ((x[k] || 0) !== (y[k] || 0)) return (x[k] || 0) - (y[k] || 0); return 0; }); } return d.ifs[n]; }
const peer = (L, dn, n) => { const k = dn + '|' + n; for (const [a, b] of L.links) { const o = a === k ? b : b === k ? a : null; if (o) { const [x, y] = o.split('|'); return { d: L.D[x], i: y }; } } return null; };
const ifUp = (L, d, n) => { const i = d.ifs[n]; if (!i || i.shut || !d.on) return false; if (virt(n)) return true; const p = peer(L, d.name, n); return p ? !!p.d.ifs[p.i] && !p.d.ifs[p.i].shut && p.d.on && i.phys && p.d.ifs[p.i].phys : i.phys; };
const ifCfg = (d, n) => { const i = d.ifs[n], o = ['interface ' + n]; if (i.desc) o.push(' description ' + i.desc); if (i.vlan) o.push(' switchport access vlan ' + i.vlan); if (i.mode) o.push(' switchport mode ' + i.mode); if (i.voice) o.push(' switchport voice vlan ' + i.voice); if (i.ip) o.push(...(d.kind !== 'rt' && !virt(n) ? [' no switchport'] : []), ` ip address ${i.ip} ${i.mask}`); else if (d.kind === 'rt' || virt(n)) o.push(' no ip address'); if (i.ospf) o.push(' ip ospf 1 area 0'); if (i.shut) o.push(' shutdown'); if (i.ip6) o.push(' ipv6 address ' + i.ip6); if (i.ospf && i.ip6) o.push(' ospfv3 1 ipv6 area 0'); return o; };
const subCfg = (id, s) => ['telemetry ietf subscription ' + id, ...(s.enc ? [' encoding ' + s.enc] : []), ...(s.xp ? [' filter xpath ' + s.xp] : []), ...(s.rt ? [' receiver-type protocol'] : []), ...(s.src ? [' source-address ' + s.src] : []), ...(s.stream ? [' stream ' + s.stream] : []), ...(s.upd ? [` update-policy ${s.upd.k}${s.upd.n ? ' ' + s.upd.n : ''}`] : []), ...s.leg.map(r => ` receiver ip address ${r.ip} ${r.port} protocol ${r.pr}${r.prof ? ' profile ' + r.prof : ''}`), ...(s.rn || []).map(n => ' receiver name ' + n)];
function runCfg(L, d) {
  const o = ['!', 'version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + d.host, '!', 'no aaa new-model', '!', 'ip domain name aurora.local', '!'];
  for (const [n, p] of Object.entries(d.prof)) o.push('telemetry protocol grpc profile ' + n, ...(p.tp ? [' ca-trustpoint ' + p.tp] : []), '!');
  for (const [u, x] of Object.entries(d.users)) o.push(`username ${u}${x.priv > 1 ? ' privilege ' + x.priv : ''} secret 9 $9$${hex(u + x.pw, 14)}$${hex(x.pw + u, 40)}`); o.push('!');
  for (const [v, n] of Object.entries(d.vlans)) o.push('vlan ' + v, ' name ' + n, '!'); for (const n of d.order) o.push(...ifCfg(d, n), '!');
  if (d.order.some(n => d.ifs[n].ospf)) o.push('router ospfv3 1', ' router-id ' + d.mgmt, ' address-family ipv6 unicast', '!', 'router ospf 1', ' router-id ' + d.mgmt, '!');
  if (d.motd) o.push(`banner motd ^C${d.motd}^C`, '!'); o.push('ip http authentication local', 'ip http secure-server', 'ip ssh version 2', '!'); for (const h of d.logh) o.push(`logging host ${isIp6(h) ? 'ipv6 ' : ''}${h}`); if (d.loc) o.push('snmp-server location ' + d.loc);
  o.push('!', 'line con 0', ' stopbits 1', 'line vty 0 15', ' login local', ' transport input ssh', '!'); for (const h of d.ntp) o.push('ntp server ' + h); for (const id of Object.keys(d.sub)) o.push(...subCfg(id, d.sub[id])); for (const [n, r] of Object.entries(d.rcv)) o.push('telemetry receiver protocol ' + n, ...(r.ip ? [` host ip-address ${r.ip} ${r.port}`] : []), ...(r.pr ? [` protocol ${r.pr}${r.prof ? ' profile ' + r.prof : ''}`] : [])); if (d.nc) o.push('netconf-yang'); o.push('end'); return o.join('\n');
}
const save = (L, d) => { d.startup = runCfg(L, d); };
function log(L, d, msg) { const s = `${stamp(L)}: ${msg}`; d.log.push(s); if (d.log.length > 120) d.log.shift(); const R = L.R[d.name]; if (R && !L.quiet) R.out.push(s); }
const byIp = (L, h) => Object.values(L.D).find(d => d.mgmt === h || d.mgmt6 && eq6(d.mgmt6, h) || d.name === h || d.name + '.aurora.local' === h || (h && d.order.some(n => d.ifs[n].ip === h)));
// chemin d'administration : ctrl, col01 et les contrôleurs sont derrière sw-coeur01
function reachSet(L) { const S = new Set(L.D['sw-coeur01'].on ? ['sw-coeur01'] : []), Q = [...S]; while (Q.length) { const a = Q.shift(); for (const n of L.D[a].order) { if (!ifUp(L, L.D[a], n)) continue; const p = peer(L, a, n); if (p && !S.has(p.d.name) && ifUp(L, p.d, p.i) && !!L.D[a].ifs[n].ospf === !!p.d.ifs[p.i].ospf) { S.add(p.d.name); Q.push(p.d.name); } } } return S; }
const reach = (L, n) => reachSet(L).has(n);
const adj = (L, d) => d.order.filter(n => d.ifs[n].ospf && !virt(n) && ifUp(L, d, n)).map(n => ({ n, p: peer(L, d.name, n) })).filter(x => x.p && x.p.d.ifs[x.p.i].ospf);

// ================================================================ telemetry : abonnements, récepteurs, événements
/* k : fréquence possible (« push » : lisible en périodique ; « chg » : la donnée sait aussi prévenir ; « evt » : notification, seulement on-change) */
const XPATHS = {
  '/process-cpu-ios-xe-oper:cpu-usage/cpu-utilization/five-seconds': { k: 'push', f: (L, d) => [{ g: {}, v: { five_seconds: 4 + hash(d.name + Math.floor(L.t / 5000)) % 9 } }] },
  '/interfaces-ios-xe-oper:interfaces/interface/statistics': { k: 'push', f: (L, d) => d.order.filter(n => !virt(n) && ifUp(L, d, n)).map(n => ({ g: { name: n }, v: { in_octets: hash(d.name + n) % 9e8 + Math.floor(L.t * (hash(n + d.name) % 900) / 1000), out_octets: hash(n + d.name) % 9e8 + Math.floor(L.t * 211 / 1000) } })) },
  '/memory-ios-xe-oper:memory-statistics/memory-statistic': { k: 'push', f: (L, d) => [{ g: { name: 'Processor' }, v: { used_memory: 318000000 + hash(d.name) % 9000000 } }] },
  '/cdp-ios-xe-oper:cdp-neighbor-details/cdp-neighbor-detail': { k: 'chg', f: (L, d) => d.order.filter(n => ifUp(L, d, n) && peer(L, d.name, n)).map((n, i) => { const p = peer(L, d.name, n); return { g: { device_id: `${i + 1}` }, v: { device_name: p.d.host + '.aurora.local', local_intf_name: n, port_id: p.i } }; }) },
  get '/cdp-ios-xe-oper:cdp-neighbor-details'() { return this['/cdp-ios-xe-oper:cdp-neighbor-details/cdp-neighbor-detail']; },
  '/ios-events-ios-xe-oper:interface-state-change': { k: 'evt', e: 'if' }, '/ios-events-ios-xe-oper:ospf-neighbor-state-change': { k: 'evt', e: 'ospf' }, '/ios-events-ios-xe-oper:bgp-peer-state-change': { k: 'evt', e: 'bgp' },
};
const ownIp = (L, d, ip) => d.order.some(n => d.ifs[n].ip === ip && ifUp(L, d, n));
/* jugement d'un abonnement : valid et why jugent la demande, rcv[].st le transport ; seule une donnée reçue prouve le chemin complet */
function subState(L, d, id) {
  const s = d.sub[id], x = XPATHS[s.xp]; let why = '';
  if (!s.stream) why = 'Stream not supported'; else if (!s.xp) why = 'Filter not specified'; else if (!s.upd) why = 'Update policy not specified'; else if (s.enc !== 'encode-kvgpb') why = 'Encoding not supported for receiver protocol';
  else if (s.stream === 'yang-notif-native' && s.upd.k !== 'on-change') why = 'Periodic not supported for stream'; else if (s.stream === 'yang-push' && x && x.k === 'evt') why = 'Filter not supported by stream'; else if (s.stream === 'yang-notif-native' && x && x.k !== 'evt') why = 'Filter not supported by stream'; else if (s.upd.k === 'on-change' && x && x.k === 'push') why = 'On-change not supported for filter'; else if (!x) why = 'Simulation : chemin inconnu ici (faute de frappe, ou chemin réel que ce simulateur ne connaît pas)';
  const valid = d.nc && !why, R = s.leg.map(r => Object.assign({ name: `${r.pr}://${r.ip}:${r.port}`, legacy: 1 }, r)).concat((s.rn || []).map(n => Object.assign({ name: n, none: !d.rcv[n] }, d.rcv[n])));
  return { valid, why: d.nc ? why : '', data: valid && !!x, rcv: R.map(r => { let st = 'Disconnected', ex = '', ok = false; if (!valid) ex = d.nc ? 'Subscription invalid' : ''; else if (r.none || !r.ip || !r.pr) ex = 'Receiver invalid'; else { ok = (!s.src || ownIp(L, d, s.src)) && reach(L, d.name) && colOpen(L, r, d); st = ok ? 'Connected' : 'Connecting'; if (!ok) ex = 'Connection request'; } return Object.assign({}, r, { st, ex, ok }); }) };
}
const colOpen = (L, r, d) => { const c = L.col, a = c.act; if (r.ip !== c.ip || !c.run || !a || a.transport !== 'grpc' || a.port !== +r.port || /^(127\.|localhost|\[?::1)/.test(a.addr)) return false; if (c.ufw.on && !c.ufw.rules.some(x => x === r.port + '/tcp' || x === String(r.port))) return false; const tls = /tls/.test(r.pr); if (tls !== !!a.tls) return false; return !tls || !!(r.prof && d.prof[r.prof] && d.prof[r.prof].tp === 'CA-AURORA'); };
const inf = v => typeof v === 'number' ? v + 'i' : `"${v}"`;
const enc = s => String(s).replace(/([ ,=])/g, '\\$1');
function emit(L, d, id, s, rows, n = 1) {
  const c = L.col, a = c.act, path = s.xp.replace(/^\//, ''), nm = (a.alias || {})[path] || path; c.rx.push({ t: L.t, d: d.name, id: +id, p: s.xp, rows: rows.length, v: rows[0] && rows[0].v }); if (c.rx.length > 400) c.rx.shift(); c.n[d.name + '|' + id] = (c.n[d.name + '|' + id] || 0) + n;
  if (a.out) { const l = rows.map(r => `${enc(nm)},host=col01${Object.entries(r.g).map(([k, v]) => `,${k}=${enc(v)}`).join('')},path=${path},source=${d.host},subscription=${id} ${Object.entries(r.v).map(([k, v]) => `${k}=${inf(v)}`).join(',')} ${+now(L)}000000`); const t = ((c.fs[a.out] || '') + l.join('\n') + (l.length ? '\n' : '')).split('\n'); c.fs[a.out] = t.slice(-160).join('\n'); }
}
// une notification part vers chaque récepteur connecté à cet instant ; sans connexion, elle est perdue
function notify(L, d, e, v) { for (const [id, s] of Object.entries(d.sub)) { const x = XPATHS[s.xp]; if (!x || x.e !== e) continue; const st = subState(L, d, id); if (!st.data) continue; const ok = st.rcv.filter(r => r.ok); if (ok.length) ok.forEach(() => emit(L, d, id, s, [{ g: {}, v }])); else if (st.rcv.length) L.col.lost.push({ t: L.t, d: d.name, id: +id }); } }
function feed(L) {
  for (const d of Object.values(L.D)) for (const [id, s] of Object.entries(d.sub)) {
    const x = XPATHS[s.xp], k = d.name + '|' + id, st = subState(L, d, id), ok = st.data && st.rcv.some(r => r.ok), M = L.tel[k] || {}; if (!ok || !x || !x.f) { if (L.tel[k]) L.tel[k].ok = 0; continue; }
    if (s.upd.k === 'periodic') { const p = s.upd.n * 10, n = M.ok ? Math.floor((L.t - M.at) / p) : 1; if (n > 0) { emit(L, d, id, s, x.f(L, d), n); M.at = M.ok ? M.at + n * p : L.t; } }
    else { const r = x.f(L, d), h = r.map(z => JSON.stringify(z)), nv = M.ok ? r.filter((z, i) => !M.h.includes(h[i])) : r; if (nv.length) emit(L, d, id, s, nv); M.h = h; } M.ok = 1; L.tel[k] = M;
  }
}
// compare l'état des interfaces et des adjacences à l'état précédent : journaux et notifications
function settle(L) {
  for (let g = 0; g < 4; g++) {
    const S = {}; for (const d of Object.values(L.D)) { for (const n of d.order) S[d.name + '|' + n] = ifUp(L, d, n) ? 1 : 0; for (const a of adj(L, d)) S['o:' + d.name + '|' + a.n] = a.p.d.name; } const P = L.st; L.st = S; if (!P) break; let ch = 0;
    const K = Object.keys(S).concat(Object.keys(P).filter(k => !(k in S))).filter(k => S[k] !== P[k]); K.sort((a, b) => (a[0] === 'o' ? 1 : 0) - (b[0] === 'o' ? 1 : 0));
    // les notifications partent après que la nouvelle topologie est connue
    for (const k of K) {
      ch = 1; const o = k.startsWith('o:'), [dn, n] = k.replace(/^o:/, '').split('|'), d = L.D[dn], up = !!S[k]; if (!d.ifs[n]) continue;
      if (!o) { if (P[k] === undefined) continue; const i = d.ifs[n]; if (!virt(n)) log(L, d, i.shut ? `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${n}, changed state to ${up ? 'up' : 'down'}`); log(L, d, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${up ? 'up' : 'down'}`); notify(L, d, 'if', { severity_level: up ? 'minor' : 'major', host_name: d.host, if_name: n, new_state: up ? 'interface-notif-state-up' : 'interface-notif-state-down' }); }
      else { const pd = L.D[S[k] || P[k]], pi = peer(L, dn, n); log(L, d, `%OSPF-5-ADJCHG: Process 1, Nbr ${pd.mgmt} on ${n} from ${up ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: Interface down or detached'}`); if (d.ifs[n].ip6) log(L, d, `%OSPFv3-5-ADJCHG: Process 1, IPv6, Nbr ${pd.mgmt} on ${n} from ${up ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: Interface down or detached'}`); notify(L, d, 'ospf', { severity_level: up ? 'minor' : 'major', host_name: d.host, neighbor: pi ? pi.d.ifs[pi.i].ip : '', router_id: d.mgmt, if_addr: d.ifs[n].ip, ospf_new_state: up ? 'ospf-nbr-full' : 'ospf-nbr-down' }); }
    }
    if (!ch) break;
  }
  if (X.vmSettle) X.vmSettle(L); feed(L);
}

// ================================================================ collecteur col01 : Telegraf
const TCONF = '/etc/telegraf/telegraf.conf', TDIR = '/etc/telegraf/telegraf.d/', TOUT = '/var/log/telegraf/mdt.out';
// TOML réduit à ce que Telegraf utilise ici : sections, chaînes, nombres, booléens, listes de chaînes
function toml(t) { const S = []; let c = { n: '', k: {}, ln: 0 }; S.push(c); t.split('\n').forEach((l0, i) => { const l = l0.replace(/^((?:[^"#]|"[^"]*")*)#.*$/, '$1').trim(); if (!l) return; let m; if ((m = /^\[\[([\w.]+)\]\]$/.exec(l)) || (m = /^\[([\w.]+)\]$/.exec(l))) { c = { n: m[1], k: {}, ln: i + 1 }; S.push(c); return; } m = /^("?[\w./:-]+"?)\s*=\s*(.+)$/.exec(l); if (!m) throw Object.assign(new Error('toml'), { ln: i + 1, x: l }); const v = m[2]; let r; if (/^"[^"]*"$/.test(v)) r = v.slice(1, -1); else if (/^\[.*\]$/.test(v)) r = (v.match(/"[^"]*"/g) || []).map(z => z.slice(1, -1)); else if (/^(true|false)$/.test(v)) r = v === 'true'; else if (/^-?\d+$/.test(v)) r = +v; else throw Object.assign(new Error('toml'), { ln: i + 1, x: l }); c.k[m[1].replace(/"/g, '')] = r; }); return S; }
function colParse(c) {
  const F = [TCONF].concat(Object.keys(c.fs).filter(f => f.startsWith(TDIR) && f.endsWith('.conf')).sort()), P = { in: null, out: null, alias: {} }; let outs = 0, ins = 0;
  for (const f of F) { if (c.fs[f] == null) continue; let S; try { S = toml(c.fs[f]); } catch (e) { if (!e.ln) throw e; return { err: `loading config file ${f} failed: error parsing data: line ${e.ln}: invalid TOML syntax` }; }
    for (const s of S) { if (/^inputs\./.test(s.n)) { if (s.n === 'inputs.cisco_telemetry_mdt') { P.in = s.k; ins++; } else if (/^inputs\.cisco_telemetry_mdt\.aliases$/.test(s.n)) Object.assign(P.alias, Object.fromEntries(Object.entries(s.k).map(([a, b]) => [b, a]))); else if (/^inputs\.(cpu|mem|disk|system|internal)$/.test(s.n)) ins++; else if (s.n.split('.').length === 2) return { err: `loading config file ${f} failed: error parsing ${s.n.slice(7)}, undefined but requested input: ${s.n.slice(7)}` }; } else if (/^outputs\./.test(s.n)) { outs++; if (s.n === 'outputs.file') P.out = (s.k.files || ['stdout'])[0]; else if (s.n !== 'outputs.influxdb_v2' && s.n !== 'outputs.discard') return { err: `loading config file ${f} failed: error parsing ${s.n.slice(8)}, undefined but requested output: ${s.n.slice(8)}` }; } } }
  if (!outs) return { err: 'no outputs found, did you provide a valid config file?' }; if (!ins) return { err: 'no inputs found, did you provide a valid config file?' };
  const i = P.in; if (!i) return { act: { transport: '', port: 0, addr: '', out: null, alias: {} } }; const tr = i.transport || 'grpc'; if (!['grpc', 'tcp'].includes(tr)) return { err: `[inputs.cisco_telemetry_mdt] invalid Cisco MDT transport: ${tr}` };
  const m = /^(.*):(\d+)$/.exec(i.service_address || '127.0.0.1:57000'); if (!m) return { err: `starting input inputs.cisco_telemetry_mdt: listen tcp: address ${i.service_address}: missing port in address` }; if ((i.tls_cert && !i.tls_key) || (i.tls_cert && c.fs[i.tls_cert] == null)) return { err: `starting input inputs.cisco_telemetry_mdt: could not load keypair ${i.tls_cert}:${i.tls_key || ''}: open ${i.tls_cert}: no such file or directory` };
  return { act: { transport: tr, port: +m[2], addr: m[1], tls: !!i.tls_cert, out: P.out === 'stdout' ? null : P.out, alias: P.alias } };
}
const jl = (L, m) => { L.col.j.push(`${MON[now(L).getUTCMonth()]} ${two(now(L).getUTCDate())} ${hms(now(L))} col01 ${m}`); if (L.col.j.length > 60) L.col.j.shift(); };
function colStart(L) {
  const c = L.col, r = colParse(c), z = iso(L).slice(0, 19) + 'Z'; c.act = null; c.run = false; if (r.err) { c.err = r.err; jl(L, `telegraf[${2100 + c.j.length}]: ${z} E! ${/^\[|^starting|^no /.test(r.err) ? '[telegraf] Error running agent: ' : ''}${r.err}`); jl(L, 'systemd[1]: telegraf.service: Main process exited, code=exited, status=1/FAILURE'); jl(L, 'systemd[1]: telegraf.service: Failed with result \'exit-code\'.'); settle(L); return false; }
  c.err = ''; c.act = r.act; c.run = true; jl(L, 'systemd[1]: Started telegraf.service - Telegraf.'); jl(L, `telegraf[2184]: ${z} I! Loaded inputs: ${r.act.transport ? 'cisco_telemetry_mdt ' : ''}internal`); jl(L, `telegraf[2184]: ${z} I! Loaded outputs: file`); if (r.act.out) c.fs[r.act.out] ??= ''; L.tel = {}; settle(L); return true;
}
const mkCol = () => ({ ip: '10.10.20.40', run: false, act: null, err: '', ufw: { on: true, rules: ['22/tcp'] }, j: [], rx: [], n: {}, lost: [], fs: { [TCONF]: '[agent]\n  interval = "10s"\n  flush_interval = "1s"\n\n[[inputs.internal]]\n\n[[outputs.file]]\n  files = ["/var/log/telegraf/mdt.out"]\n  data_format = "influx"\n', '/etc/telegraf/tls/col01.pem': '-----BEGIN CERTIFICATE-----\nMIICAurora...col01.aurora.local\n-----END CERTIFICATE-----\n', '/etc/telegraf/tls/col01.key': '-----BEGIN PRIVATE KEY-----\n(clé de démonstration)\n-----END PRIVATE KEY-----\n' }, dirs: ['/etc/telegraf/telegraf.d', '/var/log/telegraf'] });

// ================================================================ temps : tâches planifiées, cron, mesures périodiques
const JOB = {};
const job = (L, ms, k, a = {}) => { L.jobs.push(Object.assign({ at: L.t + ms, k, n: ++L.jn }, a)); };
const cronHit = (f, d) => { const p = f.trim().split(/\s+/), V = [d.getUTCMinutes(), d.getUTCHours(), d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCDay()]; return p.slice(0, 5).every((x, i) => x.split(',').some(y => { const m = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(y); if (!m) return false; const [a, b] = m[1] === '*' ? [0, 99] : m[1].split('-').map(Number); return V[i] >= a && V[i] <= (m[1] === '*' ? 99 : b ?? (m[2] ? 99 : a)) && (V[i] - a) % (+m[2] || 1) === 0; })); };
const cronJobs = L => L.cron.split('\n').filter(l => l.trim() && !/^\s*#/.test(l)).map(l => { const m = /^\s*((?:\S+\s+){5})(.+)$/.exec(l); return m ? [m[1], m[2]] : null; }).filter(Boolean);
function advance(L, ms) {
  const end = L.t + Math.max(0, ms), t0 = L.t; let ch = false, g = 0;
  for (;;) {
    if (++g > 5000) break; const j = L.jobs.slice().sort((a, b) => a.at - b.at || a.n - b.n)[0], base = +now(L) - L.t, mn = L.cron && !L.busy ? Math.ceil((base + L.t + 1) / 60000) * 60000 - base : Infinity, per = nextPer(L), nx = Math.min(j ? j.at : Infinity, mn, per); if (nx > end) break;
    L.t = Math.max(L.t, nx); if (j && j.at <= L.t) { L.jobs = L.jobs.filter(x => x !== j); if (JOB[j.k]) JOB[j.k](L, j); settle(L); ch = true; } else if (mn <= L.t) { L.busy = 1; try { for (const [f, c] of cronJobs(L)) if (cronHit(f, now(L)) && X.cronRun) { const s = L.t; X.cronRun(L, c); L.croned = (L.croned || 0) + 1; ch = true; if (L.t < s) L.t = s; } } finally { L.busy = 0; } if (L.t === mn) L.t += 1; } else { feed(L); ch = true; if (nextPer(L) <= L.t) L.t += 1; }
  }
  L.t = Math.max(L.t, end); if (Math.floor(t0 / 60000) !== Math.floor(L.t / 60000)) ch = true; return ch;
}
// prochain envoi périodique : utile seulement quand il est espacé (au moins 10 s), sinon feed() compte les mesures en retard
const nextPer = L => { let m = Infinity; for (const [k, M] of Object.entries(L.tel)) { if (!M.ok || M.at == null) continue; const [d, id] = k.split('|'), s = L.D[d] && L.D[d].sub[id]; if (s && s.upd && s.upd.k === 'periodic' && s.upd.n >= 1000) m = Math.min(m, M.at + s.upd.n * 10); } return m; };
const pass = (L, ms) => { advance(L, ms); feed(L); };

// ================================================================ aiguillage HTTP commun à curl, requests, newman et à la vue Postman
/* req = { m, url, h (minuscules), body, k (vérification coupée), ca (autorité fournie), by } ; rend { status, reason, h, text, host, ms } ou { err: [code curl, message], kind } */
const VM = 'vmanage.aurora.local', DN = 'dnac.aurora.local', CA = '/etc/ssl/certs/aurora-ca.pem';
const REASON = { 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 302: 'Found', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 415: 'Unsupported Media Type', 429: 'Too Many Requests', 500: 'Internal Server Error', 501: 'Not Implemented', 503: 'Service Unavailable' };
const qs = q => Object.fromEntries((q || '').split('&').filter(Boolean).map(x => { const i = x.indexOf('='), D = z => { try { return decodeURIComponent(z.replace(/\+/g, ' ')); } catch (e) { return z; } }; return i < 0 ? [D(x), ''] : [D(x.slice(0, i)), D(x.slice(i + 1))]; }));
function http(L, q) {
  const m = /^(https?):\/\/(?:[^@/]+@)?(\[[^\]]+\]|[^/:?#]+)(?::(\d+))?([^?#]*)(?:\?([^#]*))?/.exec(q.url); if (!m) return { err: [3, 'URL rejected: Malformed input to a URL function'], kind: 'url' };
  const host = m[2].replace(/[[\]]/g, ''), tls = m[1] === 'https', port = +(m[3] || (tls ? 443 : 80)), T = host === VM || host === '10.10.20.75' || eq6(host, '2001:db8:10:20::75') ? 'vm' : host === DN || host === '10.10.20.70' || eq6(host, '2001:db8:10:20::70') ? 'dn' : null;
  if (!T) return isIp(host) || isIp6(host) ? { err: [28, `Failed to connect to ${host} port ${port} after 129876 ms: Couldn't connect to server`], kind: 'timeout' } : { err: [6, 'Could not resolve host: ' + host], kind: 'dns' };
  if (T === 'vm' ? !tls || ![443, 8443].includes(port) : port !== (tls ? 443 : 80)) return { err: [7, `Failed to connect to ${host} port ${port} after 2 ms: Couldn't connect to server`], kind: 'refused' };
  if (tls && !q.k && q.ca !== CA) return { err: [60, 'SSL certificate problem: unable to get local issuer certificate\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the web page mentioned above.'], kind: 'ssl' };
  const req = { m: q.m, host, path: m[4] || '/', q: qs(m[5]), h: q.h || {}, body: q.body || '', by: q.by }; let r; const ms = 40 + hash(req.path + L.t) % 160; L.t += ms;
  r = !tls ? { status: 302, h: { Location: `https://${host}${req.path}` } } : T === 'vm' ? X.vmApi(L, req) : X.dnApi(L, req);
  const t = r.json !== undefined ? JSON.stringify(r.json, null, r.compact ? 0 : 2) : r.text != null ? r.text : r.html || '', h = Object.assign({ Server: T === 'dn' ? 'webserver' : 'server', Date: now(L).toUTCString(), 'Content-Type': r.ct || (r.json !== undefined ? 'application/json;charset=UTF-8' : r.html ? 'text/html;charset=UTF-8' : null) }, r.h || {}); if (!h['Content-Type']) delete h['Content-Type']; h['Content-Length'] = String(t.length);
  L.http.n++; L.http[T]++; L.http.log.push({ t: L.t, h: T, m: q.m, p: req.path, st: r.status, by: q.by || 'curl', html: !!r.html, k: q.k ? 1 : 0 }); if (L.http.log.length > 900) L.http.log.shift(); return { status: r.status, reason: REASON[r.status] || '', h, text: t, host, ms };
}

// ================================================================ parc d'Aurora
const HST = '255.255.255.255', P30 = '255.255.255.252', M24 = '255.255.255.0', VL = { 10: 'UTILISATEURS', 20: 'SERVEURS', 30: 'VOIX' };
const acc = (desc, vlan, voice = 0, o = {}) => Object.assign({ desc, mode: 'access', vlan, voice }, o), trk = desc => ({ desc, mode: 'trunk' }), lnk = (desc, ip, ip6) => ({ desc, ip, mask: P30, ip6, ospf: true });
const NTP = ['10.10.20.50', '2001:db8:10:20::50'], LOGH = ['10.10.20.40', '2001:db8:10:20::40'];
const PARC = {
  'rt-siege01': { kind: 'rt', mgmt: '10.10.255.1', mgmt6: '2001:db8:10:255::1', ifs: { Lo0: { ip: '10.10.255.1', mask: HST, ip6: '2001:db8:10:255::1/128', desc: 'Administration', ospf: true }, Gi2: lnk('Vers sw-coeur01', '10.10.254.1', '2001:db8:10:254::1/64'), Gi3: lnk('Fibre vers rt-stade01', '10.14.0.1', '2001:db8:14:0::1/64'), Gi4: lnk('Secours vers rt-stade01', '10.14.0.5', '2001:db8:14:4::1/64') }, set: { ntp: NTP, logh: LOGH } },
  'rt-stade01': { kind: 'rt', mgmt: '10.40.255.1', mgmt6: '2001:db8:40:255::1', ifs: { Lo0: { ip: '10.40.255.1', mask: HST, ip6: '2001:db8:40:255::1/128', desc: 'Administration', ospf: true }, Gi2: { desc: 'Vers sw-stade01', ip: '10.40.10.1', mask: M24, ip6: '2001:db8:40:10::1/64' }, Gi3: lnk('Fibre vers rt-siege01', '10.14.0.2', '2001:db8:14:0::2/64'), Gi4: lnk('Secours vers rt-siege01', '10.14.0.6', '2001:db8:14:4::2/64') }, set: { ntp: NTP, logh: LOGH } },
  'sw-coeur01': { kind: 'cr', mgmt: '10.10.255.11', mgmt6: '2001:db8:10:255::11', vlans: VL, ifs: { Lo0: { ip: '10.10.255.11', mask: HST, ip6: '2001:db8:10:255::11/128', desc: 'Administration', ospf: true }, 'Te1/0/1': lnk('Vers rt-siege01', '10.10.254.2', '2001:db8:10:254::2/64'), 'Te1/0/2': trk('Vers sw-acces07') }, set: { ntp: NTP, logh: LOGH } },
  'sw-acces07': { mgmt: '10.10.255.17', mgmt6: '2001:db8:10:255::17', vlans: VL, ifs: { Vl99: { ip: '10.10.255.17', mask: M24, ip6: '2001:db8:10:255::17/64', desc: 'Administration' }, 'Gi1/0/1': acc('pc-thomas', 10, 30), 'Gi1/0/2': acc('pc-compta01', 10, 30), 'Gi1/0/3': acc('tel-accueil', 10, 30), 'Gi1/0/4': { shut: true, mode: 'access', vlan: 10 }, 'Te1/1/1': trk('Uplink sw-coeur01') }, set: { ntp: NTP, logh: LOGH } },
  'sw-stade01': { mgmt: '10.40.255.21', mgmt6: '2001:db8:40:255::21', vlans: { 10: 'UTILISATEURS', 30: 'VOIX', 40: 'BILLETTERIE' }, ifs: { Vl99: { ip: '10.40.255.21', mask: M24, ip6: '2001:db8:40:255::21/64', desc: 'Administration' }, 'Gi1/0/1': acc('borne-n01', 40), 'Gi1/0/2': acc('borne-n02', 40), 'Te1/1/1': trk('Uplink rt-stade01'), 'Te1/1/2': trk('Vers sw-annexe01') }, set: { ntp: NTP, logh: LOGH } },
  'sw-annexe01': { mgmt: '10.40.255.22', mgmt6: '2001:db8:40:255::22', vlans: {}, ifs: { Vl99: { ip: '10.40.255.22', mask: M24, ip6: '2001:db8:40:255::22/64', desc: 'Administration' }, 'Gi1/0/1': { mode: 'access', vlan: 1 }, 'Gi1/0/2': { mode: 'access', vlan: 1 }, 'Te1/1/1': trk('Uplink sw-stade01') }, set: { inv: false } },
};
const LINKS = [['rt-siege01|GigabitEthernet2', 'sw-coeur01|TenGigabitEthernet1/0/1'], ['rt-siege01|GigabitEthernet3', 'rt-stade01|GigabitEthernet3'], ['rt-siege01|GigabitEthernet4', 'rt-stade01|GigabitEthernet4'], ['sw-coeur01|TenGigabitEthernet1/0/2', 'sw-acces07|TenGigabitEthernet1/1/1'], ['rt-stade01|GigabitEthernet2', 'sw-stade01|TenGigabitEthernet1/1/1'], ['sw-stade01|TenGigabitEthernet1/1/2', 'sw-annexe01|TenGigabitEthernet1/1/1']];
const README = `Dossier de travail du cours « Piloter par API ».
Poste ctrl (10.10.20.30), compte netops, mot de passe dans $PASS.

  $VM     https://vmanage.aurora.local        SD-WAN 20.9 (vManage)
  $DN     https://dnac.aurora.local           DNA Center 2.3
  $CA     autorité interne d'Aurora : curl --cacert $CA, verify='$CA' en Python
  col01   10.10.20.40                         collecteur Telegraf (telemetry)

Compte en lecture seule des deux contrôleurs : lecteur / Lecture-Seule27
`;

// ================================================================ cycle de vie d'une mission
function createLab(spec) {
  const L = { id: spec.id, spec, t: 0, D: {}, R: {}, links: LINKS, fs: Object.assign({ 'README.txt': README }, clone(spec.fs || {})), dirs: (spec.dirs || []).slice(), env: { HOME: '/home/netops', USER: 'netops', PASS: PW, VM: 'https://' + VM, DN: 'https://' + DN, CA, LANG: 'C.UTF-8' }, vm: null, dn: null, col: mkCol(), tel: {}, st: null, jobs: [], jn: 0, cron: spec.cron || '', http: { n: 0, vm: 0, dn: 0, log: [] }, pm: null, ev: [], ui: {}, quiet: true };
  for (const [n, o] of Object.entries(PARC)) L.D[n] = mkDev(n, clone(o)); L.vm = X.mkVm(L); L.dn = X.mkDn(L); L.pm = X.mkPm(L, spec.pm); for (const r of Object.keys(spec.routers || {})) L.R[r] = { out: [] };
  settle(L); if (spec.init) spec.init(L, X); for (const d of Object.values(L.D)) if (!d.unsaved) save(L, d); settle(L); L.http = { n: 0, vm: 0, dn: 0, log: [] }; L.ev = []; L.quiet = false; for (const r of Object.values(L.R)) r.out = []; if (spec.post) spec.post(L, X); return L;
}
const KEEP = ['t', 'D', 'fs', 'dirs', 'env', 'vm', 'dn', 'col', 'tel', 'st', 'jobs', 'jn', 'cron', 'http', 'pm', 'ev', 'ui', 'croned', 'base'];
const snapshot = L => JSON.stringify(Object.fromEntries(KEEP.map(k => [k, L[k]])));
function restore(spec, s) { const o = typeof s === 'string' ? JSON.parse(s) : clone(s), L = Object.assign({ id: spec.id, spec, links: LINKS, R: {}, quiet: false }, o); L.st ??= null; for (const r of Object.keys(spec.routers || {})) L.R[r] = { out: [] }; return L; }

// ================================================================ assistants des objectifs
const api = {
  ev: (L, k, f = () => true) => L.ev.some(e => e.k === k && f(e)), advance: (L, ms) => { advance(L, ms); feed(L); }, reach, ifUp: (L, d, n) => ifUp(L, L.D[d], longIf(n) || n),
  /* « et si… ? » : joue f dans une copie de la mission ; l'original ne bouge pas */
  what: (L, f) => { const M = restore(L.spec, snapshot(L)); M.quiet = true; return f(M); },
  link: (L, d, n, on) => { L.D[d].ifs[longIf(n)].phys = on; settle(L); }, sub: (L, d, f) => Object.entries(L.D[d].sub).filter(([id, s]) => { const st = subState(L, L.D[d], id); return st.data && st.rcv.some(r => r.ok) && (!f || f(s, id)); }).map(([id]) => +id), rx: (L, f, from = 0) => L.col.rx.filter(r => r.t >= from && f(r)), saved: (L, d) => L.D[d].startup === runCfg(L, L.D[d]), cfg: (L, d) => runCfg(L, L.D[d]), req: (L, f, from = 0) => L.http.log.filter(r => r.t >= from && f(r)),
};
Object.assign(X, { clone, pad, lpad, two, HOME, PW, MON, now, hms, stamp, longDate, iso, ev, hash, hex, uuid, b64, unb64, isIp, isMask, isIp6, same4, same6, eq6, n4, lmask, longIf, shortIf, virt, MODEL, mkDev, addIf, peer, ifUp, ifCfg, subCfg, runCfg, save, log, byIp, reach, adj, XPATHS, subState, emit, feed, settle, toml, colStart, colParse, jl, TCONF, TDIR, TOUT, JOB, job, advance, pass, cronHit, cronJobs, http, qs, VM, DN, CA, NTP, LOGH, createLab, snapshot, restore, api });
})(typeof window !== 'undefined' ? window : globalThis);
