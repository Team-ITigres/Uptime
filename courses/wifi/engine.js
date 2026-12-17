/* Wi-Fi entreprise — interpréteurs : IOS XE du Catalyst 9800 (wlc01), IOS du commutateur de la boutique (sw-btq01),
   bash d'un portable Ubuntu (iw, wpa_cli, nmcli) et invite de commandes Windows (netsh wlan). Adaptateur G.ENGINE. */
(function (G) {
'use strict';
const W = G.WF;
const BAND = W.BAND;
const BKEY = { '24ghz': '24', '5ghz': '5', '6ghz': '6' };
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ------------------------------------------------------------------ grammaire IOS : jetons abrégeables, alternatives, paramètres
const VALID = {
  '<n>': t => /^\d+$/.test(t), '<sn>': t => /^-?\d+$/.test(t), '<mac>': t => /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i.test(t),
  '<ip>': t => /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(t) && t.split('.').every(x => +x < 256),
  '<vl>': t => /^\d+([,-]\d+)*$/.test(t), '<w>': () => true, '<rate>': t => /^RATE_(1|2|5_5|11|6|9|12|18|24|36|48|54)M$/i.test(t),
};
function tryMatch(e, toks) {
  const P = e.p, args = []; let i = 0, exact = 0;
  for (let j = 0; j < P.length; j++) {
    const p = P[j];
    if (p === '<rest>') { if (i >= toks.length) return { fail: 'inc', pos: i, j }; args.push(toks.slice(i).join(' ')); i = toks.length; continue; }
    if (i >= toks.length) return { fail: 'inc', pos: i, j };
    const t = toks[i], tl = t.toLowerCase();
    if (p[0] === '<') { if (!VALID[p](t)) return { fail: 'bad', pos: i, j }; args.push(t); i++; continue; }
    const alts = p.split('|'), hit = alts.filter(a => a.startsWith(tl));
    if (!hit.length) return { fail: 'bad', pos: i, j };
    const ex = hit.find(a => a === tl);
    if (!ex && hit.length > 1) return { fail: 'amb', pos: i, j };
    if (ex) exact++;
    if (alts.length > 1) args.push(ex || hit[0]);
    i++;
  }
  if (i < toks.length) return { fail: 'bad', pos: i, j: P.length };
  return { ok: true, args, exact };
}
function match(gram, toks) {
  const ok = [], fails = [];
  for (const e of gram) { const r = tryMatch(e, toks); if (r.ok) ok.push([e, r]); else fails.push([e, r]); }
  if (ok.length) {
    ok.sort((a, b) => b[1].exact - a[1].exact || a[0].p.length - b[0].p.length);
    if (ok.length > 1 && ok[0][1].exact === ok[1][1].exact && ok[0][0].p.length === ok[1][0].p.length && ok[0][0] !== ok[1][0]) {
      const pos = ok[0][0].p.findIndex((x, k) => x !== ok[1][0].p[k]);
      if (pos >= 0 && ok[0][0].p[pos][0] !== '<' && ok[1][0].p[pos][0] !== '<') return { amb: true };
    }
    return { e: ok[0][0], args: ok[0][1].args };
  }
  // ambiguïté réelle : un même jeton préfixe plusieurs mots-clés distincts à la même position
  const amb = fails.filter(([, r]) => r.fail === 'amb');
  if (amb.length) return { amb: true };
  const words = new Map();
  for (const [e, r] of fails) if (r.fail === 'bad' && r.j < e.p.length && e.p[r.j][0] !== '<') {
    const t = (toks[r.pos] || '').toLowerCase(); e.p[r.j].split('|').filter(a => a.startsWith(t)).forEach(a => words.set(a, 1));
  }
  const far = fails.reduce((m, [, r]) => Math.max(m, r.fail === 'inc' ? toks.length : r.pos), 0);
  const inc = fails.some(([, r]) => r.fail === 'inc' && r.pos === toks.length);
  if (inc && far === toks.length) return { inc: true };
  return { bad: true, pos: far };
}
const G_ = (p, f, h) => ({ p: p.split(' '), f, h });

// ------------------------------------------------------------------ aide (« ? ») : libellés des mots-clés IOS
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', write: 'Write running configuration to memory, network, or terminal', memory: 'Write to NV memory',
  copy: 'Copy from one file to another', ping: 'Send echo messages', test: 'Test subsystems, memory, and interfaces', ap: 'Cisco AP related commands', wireless: 'Wireless commands', wlan: 'Configure WLAN',
  name: 'Name of the AP / object', dot11: '802.11 parameters', '24ghz': '802.11b/g/n/ax 2.4 GHz', '5ghz': '802.11a/n/ac/ax 5 GHz', '6ghz': '802.11ax/be 6 GHz', channel: 'Configure channel', txpower: 'Configure transmit power',
  rrm: 'Radio Resource Management', 'channel-update': 'Initiate update of the channel selection for every Cisco AP', summary: 'Summary', detail: 'Detailed information', detailed: 'Detailed information', running: 'Current operating configuration',
  'running-config': 'Current operating configuration', 'auto-rf': 'Auto RF information for the Cisco AP', tag: 'Tag related information', policy: 'Policy', site: 'Site', rf: 'RF', profile: 'Wireless profile', client: 'Wireless client',
  aaa: 'Authentication, Authorization and Accounting', radius: 'RADIUS server', security: 'Security configuration', shutdown: 'Shutdown / disable', exit: 'Exit from current mode', end: 'Exit to privileged EXEC mode', do: 'To run exec commands in config mode',
  vlan: 'VLAN', interface: 'Select an interface to configure', 'parameter-map': 'Parameter map', 'rf-profile': 'Configure RF profile', logging: 'Show the contents of logging buffers', clock: 'Display the system clock', version: 'System hardware and software status',
};

// ------------------------------------------------------------------ outils communs
const L_ = S => S.L;
const wlanOf = S => S.L.wlc.wlans[S.ctx.wlan];
const NEEDS_DOWN = '% WLAN needs to be disabled before performing this operation.';
function sec(S, f) { const w = wlanOf(S); if (w.enabled) return NEEDS_DOWN; f(w.sec, w); }
function apByMac(L, m) { return Object.values(L.aps).find(a => a.eth === m.toLowerCase()); }
function rejoin(L, a) {
  for (const c of Object.values(L.clients)) if (c.ap === a.name) { c.ap = null; c.state = 'Probing'; }
  W.event(L, 'disjoin', { ap: a.name }); W.event(L, 'join', { ap: a.name });
}
function parseVl(s) { const out = []; for (const part of s.split(',')) { const m = /^(\d+)-(\d+)$/.exec(part); if (m) for (let i = +m[1]; i <= +m[2]; i++) out.push(i); else out.push(+part); } return out; }
const ifName = t => { const m = /^(po|port-channel)(\d+)$/i.exec(t); return m ? 'Port-channel' + m[2] : /^(gi|gigabitethernet)(\d\/\d\/\d+)$/i.test(t) ? 'GigabitEthernet' + t.replace(/^\D+/, '') : /^(te|tengigabitethernet)(\d\/\d\/\d+)$/i.test(t) ? 'TenGigabitEthernet' + t.replace(/^\D+/, '') : /^vlan(\d+)$/i.test(t) ? 'Vlan' + t.slice(4) : null; };

// ------------------------------------------------------------------ wlc01 : mode EXEC privilégié
function apCmd(S, a) {
  const L = S.L, ap = W.findAp(L, a[0]);
  if (!ap) return '% AP ' + a[0] + ' not found';
  return ap;
}
const EXEC = [
  G_('show version', S => W.show.version(S.L)),
  G_('show clock', S => W.show.clock(S.L)),
  G_('show wireless summary', S => W.show.wirelessSummary(S.L)),
  G_('show ap summary', S => { S.L.obs.apsum = 1; return W.show.apSummary(S.L); }),
  G_('show ap tag summary', S => { S.L.obs.tagsum = 1; return W.show.apTagSummary(S.L); }),
  G_('show ap name <w> tag info', (S, a) => W.show.apTagInfo(S.L, a[0])),
  G_('show ap name <w> tag detail', (S, a) => W.show.apTagInfo(S.L, a[0])),
  G_('show ap name <w> config general', (S, a) => W.show.apGeneral(S.L, a[0])),
  G_('show ap dot11 24ghz|5ghz|6ghz summary', (S, a) => { S.L.obs['sum' + BKEY[a[0]]] = 1; return W.show.dot11Summary(S.L, BKEY[a[0]]); }),
  G_('show ap auto-rf dot11 24ghz|5ghz|6ghz', (S, a) => { S.L.obs['arf' + BKEY[a[0]]] = 1; return W.show.autoRf(S.L, BKEY[a[0]]); }),
  G_('show ap name <w> auto-rf dot11 24ghz|5ghz|6ghz', (S, a) => { S.L.obs['arf' + BKEY[a[1]]] = 1; return W.show.autoRf(S.L, BKEY[a[1]], a[0]); }),
  G_('show ap rf-profile summary', S => W.show.rfProfileSummary(S.L)),
  G_('show ap rf-profile name <w> detail', (S, a) => W.show.rfProfileDetail(S.L, a[0])),
  G_('show wlan summary', S => W.show.wlanSummary(S.L)),
  G_('show wlan name <w>', (S, a) => W.show.wlanName(S.L, a[0])),
  G_('show wlan id <n>', (S, a) => W.show.wlanName(S.L, a[0])),
  G_('show wireless client summary', S => { S.L.obs.clsum = 1; return W.show.clientSummary(S.L); }),
  G_('show wireless client mac-address <mac> detail', (S, a) => { S.L.obs['cl:' + a[0].toLowerCase()] = 1; return W.show.clientDetail(S.L, a[0]); }),
  G_('show wireless profile policy summary', S => W.show.policySummary(S.L)),
  G_('show wireless profile policy detailed <w>', (S, a) => W.show.policyDetailed(S.L, a[0])),
  G_('show wireless profile flex summary', S => W.show.flexSummary(S.L)),
  G_('show wireless profile flex detailed <w>', (S, a) => W.show.flexDetailed(S.L, a[0])),
  G_('show wireless tag policy|site|rf summary', (S, a) => W.show.tagSummary(S.L, a[0])),
  G_('show wireless tag policy|site|rf detailed <w>', (S, a) => W.show.tagDetailed(S.L, a[0], a[1])),
  G_('show aaa servers', S => { S.L.obs.aaa = 1; return W.show.aaaServers(S.L); }),
  G_('show vlan brief', S => W.show.vlanBrief(S.L)),
  G_('show interfaces trunk', S => { S.L.obs.trunk = 1; return W.show.interfacesTrunk(S.L); }),
  G_('show logging', S => { S.L.obs.log = 1; return W.show.logging(S.L); }),
  G_('show running-config', S => W.configText(S.L)),
  G_('show startup-config', S => S.L.saved || 'startup-config is not present'),
  G_('configure terminal', S => { S.mode = 'config'; S.ctx = {}; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
  G_('write memory', S => { W.save(S.L); return 'Building configuration...\n[OK]'; }),
  G_('copy running-config startup-config', S => { S.ask = 'copy'; return { ask: 'Destination filename [startup-config]? ' }; }),
  G_('terminal length <n>', () => ''),
  G_('terminal monitor', () => ''),
  G_('ping <ip>', (S, a) => {
    const L = S.L, n = Object.values(L.nps).find(x => x.ip === a[0]);
    const ok = (n && n.up) || ['10.20.0.1', '10.20.0.5', '10.20.0.12'].includes(a[0]) || Object.values(L.aps).some(x => x.ip === a[0] && x.joined && x.floor !== 'boutique');
    return 'Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ' + a[0] + ', timeout is 2 seconds:\n' + (ok ? '!!!!!\nSuccess rate is 100 percent (5/5), round-trip min/avg/max = 1/1/2 ms' : '.....\nSuccess rate is 0 percent (0/5)');
  }),
  G_('test aaa group <w> <w> <w> new-code', (S, a) => W.show.testAaa(S.L, a[0], a[1], a[2])),
  G_('wireless client mac-address <mac> deauthenticate', (S, a) => {
    const c = W.findClient(S.L, a[0]); if (!c || !c.ap) return '% Client ' + a[0] + ' not found';
    c.ap = null; c.state = 'Probing'; W.event(S.L, 'deauth', { client: c.name }); return '';
  }),
  G_('ap dot11 24ghz|5ghz|6ghz rrm channel-update', (S, a) => { const b = BKEY[a[0]]; const n = W.dca(S.L, b); W.event(S.L, 'dca', { band: b === '24' ? '2.4' : b, n }); return ''; }),
  G_('ap name <w> dot11 24ghz|5ghz|6ghz channel <n>', (S, a) => {
    const ap = apCmd(S, a); if (typeof ap === 'string') return ap; const b = BKEY[a[1]], r = ap.radios[b];
    if (!r) return '% Radio ' + a[1] + ' not present on ' + ap.name;
    const ch = +a[2]; if (!BAND[b].chans.includes(ch)) return '% Invalid channel ' + ch + ' for regulatory domain -E (FR)';
    r.chMode = 'custom'; r.ch = ch; r.width = W.fitWidth(b, ch, W.rf(S.L)[ap.name + '|' + b] ? W.rf(S.L)[ap.name + '|' + b].width : 20);
    return ch >= 52 && ch <= 144 ? '%Info: channel ' + ch + ' is a DFS channel: Channel Availability Check (60 s' + (W.isWeather(ch) ? ', 600 s for 5600-5650 MHz' : '') + ') before transmitting' : '';
  }),
  G_('ap name <w> dot11 24ghz|5ghz|6ghz channel auto', (S, a) => {
    const ap = apCmd(S, a); if (typeof ap === 'string') return ap; const b = BKEY[a[1]], r = ap.radios[b];
    if (!r) return '% Radio ' + a[1] + ' not present on ' + ap.name;
    r.chMode = 'auto'; r.dca = r.ch; W.dcaOne(S.L, ap, b); return '';
  }),
  G_('ap name <w> dot11 5ghz|6ghz channel width 20|40|80|160', (S, a) => {
    const ap = apCmd(S, a); if (typeof ap === 'string') return ap; const b = BKEY[a[1]], r = ap.radios[b];
    if (!r) return '% Radio ' + a[1] + ' not present on ' + ap.name;
    if (r.chMode === 'auto') { r.ch = r.dca; r.chMode = 'custom'; }
    const w = W.fitWidth(b, r.ch, +a[2]); r.width = w;
    return w !== +a[2] ? '% Channel ' + r.ch + ' does not support ' + a[2] + ' MHz bonding, width set to ' + w + ' MHz' : '';
  }),
  G_('ap name <w> dot11 24ghz|5ghz|6ghz txpower <n>', (S, a) => {
    const ap = apCmd(S, a); if (typeof ap === 'string') return ap; const b = BKEY[a[1]], r = ap.radios[b];
    if (!r) return '% Radio ' + a[1] + ' not present on ' + ap.name;
    const lv = +a[2]; if (lv < 1 || lv > 8) return '% Invalid power level ' + lv + ' (valid range 1-8)';
    r.pwrMode = 'custom'; r.level = lv; return '';
  }),
  G_('ap name <w> dot11 24ghz|5ghz|6ghz txpower auto', (S, a) => {
    const ap = apCmd(S, a); if (typeof ap === 'string') return ap; const r = ap.radios[BKEY[a[1]]];
    if (!r) return '% Radio ' + a[1] + ' not present on ' + ap.name; r.pwrMode = 'auto'; return '';
  }),
  G_('ap name <w> dot11 24ghz|5ghz|6ghz shutdown', (S, a) => {
    const ap = apCmd(S, a); if (typeof ap === 'string') return ap; const r = ap.radios[BKEY[a[1]]];
    if (!r) return '% Radio ' + a[1] + ' not present on ' + ap.name; r.admin = false; return '';
  }),
  G_('ap name <w> no dot11 24ghz|5ghz|6ghz shutdown', (S, a) => {
    const ap = apCmd(S, a); if (typeof ap === 'string') return ap; const b = BKEY[a[1]], r = ap.radios[b];
    if (!r) return '% Radio ' + a[1] + ' not present on ' + ap.name; r.admin = true; if (r.chMode === 'auto') W.dcaOne(S.L, ap, b); return '';
  }),
  G_('ap name <w> write tag-config', (S, a) => { const ap = apCmd(S, a); if (typeof ap === 'string') return ap; return ''; }),
];

// ------------------------------------------------------------------ wlc01 : configuration globale
function enter(S, mode, ctx, out) { S.mode = mode; Object.assign(S.ctx, ctx); return out || ''; }
const CONFIG = [
  G_('aaa new-model', S => { S.L.wlc.aaa.newModel = true; }),
  G_('no aaa new-model', S => { S.L.wlc.aaa.newModel = false; }),
  G_('aaa authentication dot1x <w> group <w>', (S, a) => { S.L.wlc.aaa.authn[a[0]] = a[1]; }),
  G_('no aaa authentication dot1x <w>', (S, a) => { delete S.L.wlc.aaa.authn[a[0]]; }),
  G_('aaa authorization network <w> group <w>', (S, a) => { S.L.wlc.aaa.authz[a[0]] = a[1]; }),
  G_('no aaa authorization network <w>', (S, a) => { delete S.L.wlc.aaa.authz[a[0]]; }),
  G_('aaa accounting identity <w> start-stop group <w>', (S, a) => { S.L.wlc.aaa.acct[a[0]] = a[1]; }),
  G_('no aaa accounting identity <w>', (S, a) => { delete S.L.wlc.aaa.acct[a[0]]; }),
  G_('aaa server radius dynamic-author', S => enter(S, 'da', {})),
  G_('no aaa server radius dynamic-author', S => { S.L.wlc.aaa.coa = {}; }),
  G_('radius server <w>', (S, a) => { const A = S.L.wlc.aaa; if (!A.servers[a[0]]) A.servers[a[0]] = { ip: '', auth: 1812, acct: 1813, key: '' }; return enter(S, 'radius', { radius: a[0] }); }),
  G_('no radius server <w>', (S, a) => {
    const A = S.L.wlc.aaa; if (!A.servers[a[0]]) return '% RADIUS server ' + a[0] + ' is not configured';
    delete A.servers[a[0]]; Object.values(A.groups).forEach(g => { const i = g.indexOf(a[0]); if (i >= 0) g.splice(i, 1); });
  }),
  G_('aaa group server radius <w>', (S, a) => { const A = S.L.wlc.aaa; if (!A.groups[a[0]]) A.groups[a[0]] = []; return enter(S, 'sg', { group: a[0] }); }),
  G_('no aaa group server radius <w>', (S, a) => { delete S.L.wlc.aaa.groups[a[0]]; }),
  G_('wlan <w> <n> <w>', (S, a) => {
    const C = S.L.wlc, id = +a[1];
    if (C.wlans[a[0]]) { if (C.wlans[a[0]].id !== id) return '% WLAN ' + a[0] + ' already exists with id ' + C.wlans[a[0]].id; return enter(S, 'wlan', { wlan: a[0] }); }
    if (id < 1 || id > 4096) return '% Invalid WLAN id ' + id + ' (1-4096)';
    if (Object.values(C.wlans).some(w => w.id === id)) return '% WLAN id ' + id + ' is already in use';
    if (Object.values(C.wlans).some(w => w.ssid === a[2] && w.name !== a[0])) return '%Warning: SSID ' + a[2] + ' is already used by another WLAN profile';
    C.wlans[a[0]] = W.mkWlan(a[0], id, a[2]);
    return enter(S, 'wlan', { wlan: a[0] });
  }),
  G_('wlan <w>', (S, a) => { if (!S.L.wlc.wlans[a[0]]) return '% Incomplete command.'; return enter(S, 'wlan', { wlan: a[0] }); }),
  G_('no wlan <w>', (S, a) => {
    const C = S.L.wlc; if (!C.wlans[a[0]]) return '% WLAN ' + a[0] + ' does not exist';
    if (Object.values(C.ptags).some(t => t.some(e => e[0] === a[0]))) return '% WLAN ' + a[0] + ' is mapped in a policy tag. Remove the mapping first.';
    delete C.wlans[a[0]];
  }),
  G_('wireless profile policy <w>', (S, a) => { const P = S.L.wlc.policies; if (!P[a[0]]) P[a[0]] = W.mkPolicy(a[0], 1); return enter(S, 'policy', { policy: a[0] }); }),
  G_('no wireless profile policy <w>', (S, a) => {
    const C = S.L.wlc; if (!C.policies[a[0]]) return '% Policy profile ' + a[0] + ' does not exist';
    if (Object.values(C.ptags).some(t => t.some(e => e[1] === a[0]))) return '% Policy profile ' + a[0] + ' is in use by a policy tag';
    delete C.policies[a[0]];
  }),
  G_('wireless profile flex <w>', (S, a) => { const F = S.L.wlc.flex; if (!F[a[0]]) F[a[0]] = { native: 1, vlans: {}, desc: '' }; return enter(S, 'flex', { flex: a[0] }); }),
  G_('wireless tag policy <w>', (S, a) => { const T = S.L.wlc.ptags; if (!T[a[0]]) T[a[0]] = []; return enter(S, 'ptag', { ptag: a[0] }); }),
  G_('wireless tag site <w>', (S, a) => { const T = S.L.wlc.stags; if (!T[a[0]]) T[a[0]] = { ap: 'default-ap-profile', local: true, flex: 'default-flex-profile', desc: '' }; return enter(S, 'stag', { stag: a[0] }); }),
  G_('wireless tag rf <w>', (S, a) => { const T = S.L.wlc.rtags; if (!T[a[0]]) T[a[0]] = { 24: '', 5: '', 6: '', desc: '' }; return enter(S, 'rtag', { rtag: a[0] }); }),
  G_('no wireless tag policy|site|rf <w>', (S, a) => {
    const C = S.L.wlc, T = a[0] === 'policy' ? C.ptags : a[0] === 'site' ? C.stags : C.rtags, key = a[0] === 'policy' ? 'ptag' : a[0] === 'site' ? 'stag' : 'rtag';
    if (!T[a[1]]) return '% Tag ' + a[1] + ' does not exist';
    if (Object.values(S.L.aps).some(x => x[key] === a[1])) return '% Tag ' + a[1] + ' is assigned to one or more APs';
    delete T[a[1]];
  }),
  G_('wireless management interface <w>', () => ''),
  G_('ap dot11 24ghz|5ghz|6ghz rf-profile <w>', (S, a) => {
    const b = BKEY[a[0]], P = S.L.wlc.rfp;
    if (P[a[1]] && P[a[1]].band !== b) return '% RF profile ' + a[1] + ' already exists for another band';
    if (P[a[1]] && P[a[1]].builtin) return '% Default RF profile ' + a[1] + ' cannot be modified';
    if (!P[a[1]]) P[a[1]] = W.mkRf(a[1], b);
    return enter(S, 'rfp', { rfp: a[1] });
  }),
  G_('no ap dot11 24ghz|5ghz|6ghz rf-profile <w>', (S, a) => {
    const C = S.L.wlc; if (!C.rfp[a[1]]) return '% RF profile ' + a[1] + ' does not exist';
    if (Object.values(C.rtags).some(t => t[24] === a[1] || t[5] === a[1] || t[6] === a[1])) return '% RF profile ' + a[1] + ' is in use by an RF tag';
    delete C.rfp[a[1]];
  }),
  G_('ap <mac>', (S, a) => {
    const ap = apByMac(S.L, a[0]);
    if (!ap) return enter(S, 'aptag', { ap: a[0].toLowerCase() }, '% Warning: no AP with Ethernet MAC ' + a[0] + ' has joined; the tags will apply when it joins');
    return enter(S, 'aptag', { ap: a[0].toLowerCase() });
  }),
  G_('ap country <w>', (S, a) => { if (a[0].toUpperCase() !== 'FR') return '% Changing the country code requires all 802.11 networks to be disabled'; }),
  G_('parameter-map type webauth <w>', (S, a) => { const P = S.L.wlc.pmaps; if (!P[a[0]]) P[a[0]] = { type: 'webauth', vip: '' }; return enter(S, 'pmap', { pmap: a[0] }); }),
  G_('no parameter-map type webauth <w>', (S, a) => { if (a[0] === 'global') return '% The global parameter map cannot be removed'; delete S.L.wlc.pmaps[a[0]]; }),
  G_('vlan <n>', (S, a) => { const id = +a[0]; if (id < 1 || id > 4094) return '% Invalid VLAN ' + id; if (!S.L.wlc.vlans[id]) S.L.wlc.vlans[id] = 'VLAN' + String(id).padStart(4, '0'); return enter(S, 'vlan', { vlan: id }); }),
  G_('no vlan <n>', (S, a) => { if (+a[0] === 1) return '%Default VLAN 1 may not be deleted.'; delete S.L.wlc.vlans[+a[0]]; }),
  G_('interface <w>', (S, a) => { const n = ifName(a[0]); if (!n) return { bad: 1 }; if (n.startsWith('Port-channel') && !S.L.wlc.trunk[n]) return '% Port-channel ' + n.slice(12) + ' does not exist'; return enter(S, 'if', { iface: n }); }),
  G_('hostname <w>', () => '% Hostname change is disabled on this lab controller'),
];

// ------------------------------------------------------------------ wlc01 : sous-modes
const RATE_OF = t => ({ RATE_1M: '1', RATE_2M: '2', RATE_5_5M: '5.5', RATE_11M: '11', RATE_6M: '6', RATE_9M: '9', RATE_12M: '12', RATE_18M: '18', RATE_24M: '24', RATE_36M: '36', RATE_48M: '48', RATE_54M: '54' })[t.toUpperCase()];
function validateWlan(L, w) {
  const s = w.sec, out = [];
  if (s.wpa) {
    if (!s.wpa2 && !s.wpa3) return '% WLAN ' + w.name + ': WPA2 or WPA3 policy must be enabled when WPA security is on';
    const any = Object.values(s.akm).some(Boolean); if (!any) return '% WLAN ' + w.name + ': no AKM enabled. Configure at least one AKM';
    if (s.wpa3 && !s.wpa2 && (s.akm.dot1x || s.akm.psk || s.akm['ft-psk'])) return '% WLAN ' + w.name + ': WPA3 policy only supports SAE, FT-SAE, OWE, 802.1X-SHA256, FT-802.1X and SUITEB AKMs';
    if (s.wpa3 && !s.wpa2 && s.pmf !== 'mandatory') return '% WLAN ' + w.name + ': PMF must be set to mandatory with WPA3 only';
    if ((s.akm.sae || s.akm['ft-sae']) && s.pmf === 'disabled') return '% WLAN ' + w.name + ': SAE requires PMF (optional or mandatory)';
    if ((s.akm.psk || s.akm.sae || s.akm['ft-sae'] || s.akm['ft-psk']) && !s.psk) return '% WLAN ' + w.name + ': PSK/SAE AKM requires a pre-shared key (security wpa psk set-key)';
    if ((s.akm['ft-dot1x'] || s.akm['ft-sae'] || s.akm['ft-psk']) && !s.ft) out.push('%Warning: FT AKM configured but Fast Transition is disabled (security ft)');
    if ((s.akm.dot1x || s.akm['dot1x-sha256'] || s.akm['ft-dot1x']) && !L.wlc.aaa.authn[s.authList]) out.push('%Warning: 802.1X authentication list ' + (s.authList || '(none)') + ' is not defined; clients will fail authentication');
  } else if (s.webauth && !L.wlc.pmaps.global.vip) out.push('%Warning: global parameter map has no virtual-ip ipv4: web authentication redirect will fail');
  if (w.radio[6] && !W.sixOk(w)) out.push('%Warning: 6GHz radio policy requires WPA3 or OWE with PMF mandatory; WLAN ' + w.name + ' will not be broadcast on 6GHz radios');
  return out.length ? { warn: out.join('\n') } : null;
}
W.validateWlan = validateWlan;
const AKM = { dot1x: 'dot1x', 'dot1x-sha256': 'dot1x-sha256', psk: 'psk', sae: 'sae', owe: 'owe' };
const SUB = {
  wlan: [
    G_('shutdown', S => { wlanOf(S).enabled = false; }),
    G_('no shutdown', S => { const w = wlanOf(S), v = validateWlan(S.L, w); if (typeof v === 'string') return v; w.enabled = true; return v && v.warn ? v.warn : ''; }),
    G_('security wpa', S => sec(S, s => { s.wpa = true; })),
    G_('no security wpa', S => sec(S, s => { s.wpa = false; s.wpa2 = false; s.wpa3 = false; s.akm = {}; })),
    G_('security wpa wpa2|wpa3', (S, a) => sec(S, s => { s.wpa = true; s[a[0]] = true; })),
    G_('no security wpa wpa2|wpa3', (S, a) => sec(S, s => { s[a[0]] = false; })),
    G_('security wpa wpa2 ciphers aes', S => sec(S, s => { s.wpa2 = true; })),
    G_('security wpa akm dot1x|dot1x-sha256|psk|sae|owe', (S, a) => sec(S, s => { s.akm[AKM[a[0]]] = true; })),
    G_('no security wpa akm dot1x|dot1x-sha256|psk|sae|owe', (S, a) => sec(S, s => { delete s.akm[AKM[a[0]]]; })),
    G_('security wpa akm ft dot1x|sae|psk', (S, a) => sec(S, s => { s.akm['ft-' + a[0]] = true; })),
    G_('no security wpa akm ft dot1x|sae|psk', (S, a) => sec(S, s => { delete s.akm['ft-' + a[0]]; })),
    G_('security wpa psk set-key ascii 0|8 <w>', (S, a) => sec(S, s => { if (a[1].length < 8 || a[1].length > 63) return; s.psk = a[1]; }) || (a[1].length < 8 || a[1].length > 63 ? '% PSK must be 8 to 63 ASCII characters' : '')),
    G_('no security wpa psk', S => sec(S, s => { s.psk = ''; })),
    G_('security pmf mandatory|optional', (S, a) => sec(S, s => { s.pmf = a[0]; })),
    G_('no security pmf', S => sec(S, s => { s.pmf = 'disabled'; })),
    G_('security ft', S => sec(S, s => { s.ft = true; })),
    G_('no security ft', S => sec(S, s => { s.ft = false; s.ftds = false; })),
    G_('security ft over-the-ds', S => sec(S, s => { s.ft = true; s.ftds = true; })),
    G_('no security ft over-the-ds', S => sec(S, s => { s.ftds = false; })),
    G_('security ft adaptive', S => sec(S, s => { s.ft = false; })),
    G_('security dot1x authentication-list <w>', (S, a) => sec(S, s => { s.authList = a[0]; })),
    G_('no security dot1x authentication-list', S => sec(S, s => { s.authList = ''; })),
    G_('security web-auth', S => sec(S, s => { s.webauth = true; })),
    G_('no security web-auth', S => sec(S, s => { s.webauth = false; s.pmap = ''; })),
    G_('security web-auth parameter-map <w>', (S, a) => { if (!S.L.wlc.pmaps[a[0]]) return '% Parameter map ' + a[0] + ' does not exist'; return sec(S, s => { s.webauth = true; s.pmap = a[0]; }); }),
    G_('security web-auth authentication-list <w>', (S, a) => sec(S, s => { s.waList = a[0]; })),
    G_('radio policy dot11 24ghz|5ghz|6ghz', (S, a) => sec(S, (s, w) => { w.radio[BKEY[a[0]]] = true; })),
    G_('no radio policy dot11 24ghz|5ghz|6ghz', (S, a) => sec(S, (s, w) => { w.radio[BKEY[a[0]]] = false; })),
    G_('assisted-roaming neighbor-list', S => { wlanOf(S).k = true; }),
    G_('no assisted-roaming neighbor-list', S => { wlanOf(S).k = false; }),
    G_('assisted-roaming dual-list', S => { wlanOf(S).kDual = true; }),
    G_('no assisted-roaming dual-list', S => { wlanOf(S).kDual = false; }),
    G_('bss-transition', S => { wlanOf(S).bss = true; }),
    G_('no bss-transition', S => { wlanOf(S).bss = false; }),
    G_('peer-blocking drop|forward-upstream', (S, a) => { wlanOf(S).peer = a[0]; }),
    G_('no peer-blocking', S => { wlanOf(S).peer = ''; }),
    G_('broadcast-ssid', S => { wlanOf(S).hidden = false; }),
    G_('no broadcast-ssid', S => { wlanOf(S).hidden = true; }),
  ],
  policy: [
    G_('description <rest>', (S, a) => { S.L.wlc.policies[S.ctx.policy].desc = a[0].replace(/^"|"$/g, ''); }),
    G_('vlan <w>', (S, a) => { S.L.wlc.policies[S.ctx.policy].vlan = a[0]; }),
    G_('no vlan', S => { S.L.wlc.policies[S.ctx.policy].vlan = '1'; }),
    G_('central switching', S => { const p = S.L.wlc.policies[S.ctx.policy]; if (p.enabled) return '% Policy profile ' + p.name + ' is enabled. Shutdown the profile before changing the switching policy'; p.central = true; }),
    G_('no central switching', S => { const p = S.L.wlc.policies[S.ctx.policy]; if (p.enabled) return '% Policy profile ' + p.name + ' is enabled. Shutdown the profile before changing the switching policy'; p.central = false; }),
    G_('central dhcp', S => { const p = S.L.wlc.policies[S.ctx.policy]; if (p.enabled) return '% Policy profile ' + p.name + ' is enabled. Shutdown the profile before changing the switching policy'; p.centralDhcp = true; }),
    G_('no central dhcp', S => { const p = S.L.wlc.policies[S.ctx.policy]; if (p.enabled) return '% Policy profile ' + p.name + ' is enabled. Shutdown the profile before changing the switching policy'; p.centralDhcp = false; }),
    G_('aaa-override', S => { S.L.wlc.policies[S.ctx.policy].aaaOverride = true; }),
    G_('no aaa-override', S => { S.L.wlc.policies[S.ctx.policy].aaaOverride = false; }),
    G_('nac', S => { S.L.wlc.policies[S.ctx.policy].nac = true; }),
    G_('no nac', S => { S.L.wlc.policies[S.ctx.policy].nac = false; }),
    G_('accounting-list <w>', (S, a) => { S.L.wlc.policies[S.ctx.policy].accounting = a[0]; }),
    G_('session-timeout <n>', (S, a) => { const n = +a[0]; if (n < 20 || n > 86400) return '% Invalid session timeout (20-86400 seconds)'; S.L.wlc.policies[S.ctx.policy].session = n; }),
    G_('idle-timeout <n>', (S, a) => { const n = +a[0]; if (n < 15 || n > 100000) return '% Invalid idle timeout (15-100000 seconds)'; S.L.wlc.policies[S.ctx.policy].idle = n; }),
    G_('shutdown', S => { S.L.wlc.policies[S.ctx.policy].enabled = false; }),
    G_('no shutdown', S => { S.L.wlc.policies[S.ctx.policy].enabled = true; }),
  ],
  ptag: [
    G_('description <rest>', () => ''),
    G_('wlan <w> policy <w>', (S, a) => {
      const C = S.L.wlc, t = C.ptags[S.ctx.ptag];
      if (!C.wlans[a[0]]) return '% WLAN profile ' + a[0] + ' does not exist';
      if (!C.policies[a[1]]) return '% Policy profile ' + a[1] + ' does not exist';
      const i = t.findIndex(e => e[0] === a[0]); if (i >= 0) t.splice(i, 1);
      t.push([a[0], a[1]]); retag(S.L, 'ptag', S.ctx.ptag);
    }),
    G_('no wlan <w> policy <w>', (S, a) => { const t = S.L.wlc.ptags[S.ctx.ptag]; const i = t.findIndex(e => e[0] === a[0] && e[1] === a[1]); if (i < 0) return '% Mapping not found'; t.splice(i, 1); retag(S.L, 'ptag', S.ctx.ptag); }),
  ],
  stag: [
    G_('description <rest>', (S, a) => { S.L.wlc.stags[S.ctx.stag].desc = a[0].replace(/^"|"$/g, ''); }),
    G_('ap-profile <w>', (S, a) => { if (!S.L.wlc.apProfiles[a[0]]) return '% AP join profile ' + a[0] + ' does not exist'; S.L.wlc.stags[S.ctx.stag].ap = a[0]; }),
    G_('flex-profile <w>', (S, a) => { if (!S.L.wlc.flex[a[0]]) return '% Flex profile ' + a[0] + ' does not exist'; S.L.wlc.stags[S.ctx.stag].flex = a[0]; }),
    G_('local-site', S => { const t = S.L.wlc.stags[S.ctx.stag]; if (!t.local) { t.local = true; retag(S.L, 'stag', S.ctx.stag, true); } }),
    G_('no local-site', S => { const t = S.L.wlc.stags[S.ctx.stag]; if (t.local) { t.local = false; retag(S.L, 'stag', S.ctx.stag, true); } }),
  ],
  rtag: [
    G_('description <rest>', (S, a) => { S.L.wlc.rtags[S.ctx.rtag].desc = a[0].replace(/^"|"$/g, ''); }),
    G_('24ghz-rf-policy|5ghz-rf-policy|6ghz-rf-policy <w>', (S, a) => {
      const b = a[0].startsWith('24') ? '24' : a[0][0], p = S.L.wlc.rfp[a[1]];
      if (!p) return '% RF profile ' + a[1] + ' does not exist';
      if (p.band !== b) return '% RF profile ' + a[1] + ' is not a ' + BAND[b].label + ' profile';
      S.L.wlc.rtags[S.ctx.rtag][b] = a[1];
    }),
    G_('no 24ghz-rf-policy|5ghz-rf-policy|6ghz-rf-policy', (S, a) => { S.L.wlc.rtags[S.ctx.rtag][a[0].startsWith('24') ? '24' : a[0][0]] = ''; }),
  ],
  rfp: [
    G_('description <rest>', (S, a) => { S.L.wlc.rfp[S.ctx.rfp].desc = a[0].replace(/^"|"$/g, ''); }),
    G_('channel add|remove <n>', (S, a) => {
      const p = S.L.wlc.rfp[S.ctx.rfp], ch = +a[1];
      if (!BAND[p.band].chans.includes(ch)) return '% Channel ' + ch + ' is not valid for this band in regulatory domain -E';
      if (a[0] === 'add') { if (!p.channels.includes(ch)) p.channels.push(ch); p.channels.sort((x, y) => x - y); }
      else { if (p.channels.length === 1 && p.channels[0] === ch) return '% DCA channel list cannot be empty'; p.channels = p.channels.filter(c => c !== ch); }
    }),
    G_('channel chan-width 20|40|80|160|best', (S, a) => { const p = S.L.wlc.rfp[S.ctx.rfp]; if (p.band === '24') return '% Channel width is fixed to 20 MHz on 2.4 GHz'; p.width = a[0] === 'best' ? 'best' : +a[0]; }),
    G_('tx-power min|max <sn>', (S, a) => { const p = S.L.wlc.rfp[S.ctx.rfp], v = +a[1]; if (v < -10 || v > 30) return '% Invalid power (-10 to 30 dBm)'; if (a[0] === 'min') p.txMin = v; else p.txMax = v; if (p.txMin > p.txMax) return '%Warning: minimum power is greater than maximum power'; }),
    G_('rate <rate> disable|mandatory|supported', (S, a) => {
      const p = S.L.wlc.rfp[S.ctx.rfp], r = RATE_OF(a[0]);
      if (!W.RATES[p.band].includes(r)) return '% Rate ' + a[0] + ' is not valid on ' + BAND[p.band].label;
      p.rates[r] = a[1];
      if (!W.RATES[p.band].some(x => p.rates[x] === 'mandatory')) { p.rates[r] = a[1] === 'disable' ? 'mandatory' : p.rates[r]; return '% At least one mandatory rate is required'; }
    }),
    G_('shutdown', S => { S.L.wlc.rfp[S.ctx.rfp].enabled = false; }),
    G_('no shutdown', S => { S.L.wlc.rfp[S.ctx.rfp].enabled = true; }),
  ],
  aptag: [
    G_('policy-tag|site-tag|rf-tag <w>', (S, a) => assignTag(S, a[0], a[1])),
    G_('no policy-tag|site-tag|rf-tag', (S, a) => assignTag(S, a[0], a[0] === 'policy-tag' ? 'default-policy-tag' : a[0] === 'site-tag' ? 'default-site-tag' : 'default-rf-tag')),
  ],
  radius: [
    G_('address ipv4 <ip> auth-port <n> acct-port <n>', (S, a) => { Object.assign(S.L.wlc.aaa.servers[S.ctx.radius], { ip: a[0], auth: +a[1], acct: +a[2] }); }),
    G_('address ipv4 <ip>', (S, a) => { S.L.wlc.aaa.servers[S.ctx.radius].ip = a[0]; }),
    G_('key 0|7 <w>', (S, a) => { S.L.wlc.aaa.servers[S.ctx.radius].key = a[0] === '7' ? '***' : a[1]; }),
    G_('key <w>', (S, a) => { S.L.wlc.aaa.servers[S.ctx.radius].key = a[0]; }),
    G_('timeout <n>', () => ''), G_('retransmit <n>', () => ''),
  ],
  sg: [
    G_('server name <w>', (S, a) => {
      const A = S.L.wlc.aaa, g = A.groups[S.ctx.group];
      if (!A.servers[a[0]]) return '% RADIUS server ' + a[0] + ' is not configured';
      if (!g.includes(a[0])) g.push(a[0]);
    }),
    G_('no server name <w>', (S, a) => { const g = S.L.wlc.aaa.groups[S.ctx.group], i = g.indexOf(a[0]); if (i < 0) return '% Server ' + a[0] + ' is not a member of this group'; g.splice(i, 1); }),
    G_('ip radius source-interface <w>', () => ''), G_('deadtime <n>', () => ''),
  ],
  da: [
    G_('client <ip> server-key 0|7 <w>', (S, a) => { S.L.wlc.aaa.coa[a[0]] = a[2]; }),
    G_('client <ip> server-key <w>', (S, a) => { S.L.wlc.aaa.coa[a[0]] = a[1]; }),
    G_('no client <ip>', (S, a) => { delete S.L.wlc.aaa.coa[a[0]]; }),
    G_('auth-type any|all|session-key', () => ''), G_('port <n>', () => ''),
  ],
  pmap: [
    G_('type webauth|consent|webconsent', (S, a) => { if (S.ctx.pmap === 'global') return '% Type cannot be changed on the global parameter map'; S.L.wlc.pmaps[S.ctx.pmap].type = a[0]; }),
    G_('virtual-ip ipv4 <ip>', (S, a) => { if (S.ctx.pmap !== 'global') return '% virtual-ip can only be configured in the global parameter map'; S.L.wlc.pmaps.global.vip = a[0]; }),
    G_('no virtual-ip ipv4', S => { S.L.wlc.pmaps.global.vip = ''; }),
    G_('banner title <rest>', () => ''), G_('timeout init-state sec <n>', () => ''), G_('trustpoint <w>', () => ''),
  ],
  flex: [
    G_('description <rest>', (S, a) => { S.L.wlc.flex[S.ctx.flex].desc = a[0].replace(/^"|"$/g, ''); }),
    G_('native-vlan-id <n>', (S, a) => { S.L.wlc.flex[S.ctx.flex].native = +a[0]; }),
    G_('vlan-name <w>', (S, a) => { const f = S.L.wlc.flex[S.ctx.flex]; if (!(a[0] in f.vlans)) f.vlans[a[0]] = 0; return enter(S, 'flexvlan', { flexVlan: a[0] }); }),
    G_('no vlan-name <w>', (S, a) => { delete S.L.wlc.flex[S.ctx.flex].vlans[a[0]]; }),
  ],
  flexvlan: [
    G_('vlan-id <n>', (S, a) => { S.L.wlc.flex[S.ctx.flex].vlans[S.ctx.flexVlan] = +a[0]; }),
  ],
  if: [
    G_('description <rest>', (S, a) => { const t = S.L.wlc.trunk[S.ctx.iface]; if (t) t.desc = a[0]; }),
    G_('switchport trunk allowed vlan add|remove <vl>', (S, a) => trunkEdit(S.L.wlc.trunk[S.ctx.iface], a[0], a[1])),
    G_('switchport trunk allowed vlan <vl>', (S, a) => trunkEdit(S.L.wlc.trunk[S.ctx.iface], 'set', a[0])),
    G_('switchport trunk native vlan <n>', (S, a) => { const t = S.L.wlc.trunk[S.ctx.iface]; if (t) t.native = +a[0]; }),
    G_('switchport mode trunk', () => ''), G_('shutdown', () => '% Shutting down the uplink of the lab controller is not allowed'), G_('no shutdown', () => ''),
  ],
  vlan: [G_('name <w>', (S, a) => { S.L.wlc.vlans[S.ctx.vlan] = a[0]; })],
};
function trunkEdit(t, op, list) {
  if (!t) return '% This interface is not a trunk on the lab controller';
  const v = parseVl(list);
  if (op === 'set') { t.allowed = v; return; }
  if (t.allowed === 'all') t.allowed = Array.from({ length: 4094 }, (_, i) => i + 1).filter(x => x < 1002 || x > 1005);
  t.allowed = op === 'add' ? [...new Set(t.allowed.concat(v))].sort((x, y) => x - y) : t.allowed.filter(x => !v.includes(x));
}
function retag(L, key, name, mode) {
  for (const a of Object.values(L.aps)) if (a[key] === name) { if (mode) rejoin(L, a); }
}
function assignTag(S, kind, name) {
  const L = S.L, C = L.wlc, T = kind === 'policy-tag' ? C.ptags : kind === 'site-tag' ? C.stags : C.rtags;
  if (!T[name]) return '% ' + kind.replace('-', ' ') + ' ' + name + ' does not exist';
  const ap = apByMac(L, S.ctx.ap); if (!ap) return '';
  const key = kind === 'policy-tag' ? 'ptag' : kind === 'site-tag' ? 'stag' : 'rtag';
  if (ap[key] === name) return '';
  const before = W.isFlex(L, ap);
  ap[key] = name; ap.src = 'Static';
  if (key === 'rtag') ['24', '5', '6'].forEach(b => { if (ap.radios[b] && ap.radios[b].chMode === 'auto') W.dcaOne(L, ap, b); });
  rejoin(L, ap);
  return 'Associating ' + kind + ' will cause associated AP to reconnect' + (key === 'stag' && before !== W.isFlex(L, ap) ? '\n%Info: AP ' + ap.name + ' will reboot to change mode to ' + (W.isFlex(L, ap) ? 'FlexConnect' : 'Local') : '');
}
const PROMPT = { config: 'config', wlan: 'config-wlan', policy: 'config-wireless-policy', ptag: 'config-policy-tag', stag: 'config-site-tag', rtag: 'config-rf-tag', rfp: 'config-rf-profile', aptag: 'config-ap-tag',
  radius: 'config-radius-server', sg: 'config-sg-radius', da: 'config-locsvr-da-radius', pmap: 'config-params-parameter-map', flex: 'config-wireless-flex-profile', flexvlan: 'config-wireless-flex-profile-vlan', if: 'config-if', vlan: 'config-vlan' };
const PARENT = { flexvlan: 'flex' };

// ------------------------------------------------------------------ commutateur sw-btq01 (Catalyst 9200, IOS XE)
const SWX = [
  G_('show interfaces trunk', S => swTrunk(S.L)),
  G_('show vlan brief', S => { const v = S.L.sw['sw-btq01'].vlans; return ['VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'].concat(Object.entries(v).map(([id, n]) => (id + '    ').slice(0, 5) + (n + ' '.repeat(33)).slice(0, 33) + 'active    ' + (id === '1' ? 'Gi1/0/2, Gi1/0/3, Gi1/0/4' : ''))).join('\n'); }),
  G_('show running-config interface <w>', (S, a) => { const n = ifName(a[0]) || a[0]; const p = S.L.sw['sw-btq01'].ports[n.replace('GigabitEthernet', 'Gi')]; if (!p) return '% Invalid interface'; return ['Building configuration...', '', 'Current configuration : 212 bytes', '!', 'interface ' + n, ' description ' + p.desc, ' switchport trunk native vlan ' + p.native, ' switchport trunk allowed vlan ' + (p.allowed === 'all' ? 'all' : W.vlist(p.allowed)), ' switchport mode trunk', ' spanning-tree portfast trunk', 'end'].join('\n'); }),
  G_('show cdp neighbors', () => ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone,', '                  D - Remote, C - CVTA, M - Two-port Mac Relay', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID', 'AP-BTQ-01        Gig 1/0/8         137              R T   C9120AXI- Gig 0', 'edge-btq01       Gig 1/0/1         151              R I   ISR1100-4 Gig 0/0/1', '', 'Total cdp entries displayed : 2'].join('\n')),
  G_('show interfaces status', () => ['Port         Name               Status       Vlan       Duplex  Speed Type', 'Gi1/0/1      Uplink SD-WAN      connected    trunk      a-full a-1000 10/100/1000BaseTX', 'Gi1/0/2                         notconnect   1            auto   auto 10/100/1000BaseTX', 'Gi1/0/8      AP-BTQ-01          connected    trunk      a-full a-1000 10/100/1000BaseTX PoE'].join('\n')),
  G_('configure terminal', S => { S.mode = 'config'; S.ctx = {}; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
  G_('write memory', S => { S.L.sw['sw-btq01'].saved = W.swText(S.L, 'sw-btq01'); W.event(S.L, 'save', { dev: 'sw-btq01' }); return 'Building configuration...\n[OK]'; }),
  G_('copy running-config startup-config', S => { S.ask = 'copy'; return { ask: 'Destination filename [startup-config]? ' }; }),
  G_('terminal length <n>', () => ''),
];
const SWC = [
  G_('interface <w>', (S, a) => { const n = ifName(a[0]); if (!n || !n.startsWith('GigabitEthernet')) return { bad: 1 }; const k = n.replace('GigabitEthernet', 'Gi'); if (!S.L.sw['sw-btq01'].ports[k]) S.L.sw['sw-btq01'].ports[k] = { desc: '', mode: 'access', native: 1, allowed: 'all' }; return enter(S, 'if', { iface: k }); }),
  G_('vlan <n>', (S, a) => { const v = S.L.sw['sw-btq01'].vlans; if (!v[+a[0]]) v[+a[0]] = 'VLAN' + String(a[0]).padStart(4, '0'); return enter(S, 'vlan', { vlan: +a[0] }); }),
];
const SWSUB = {
  if: [
    G_('description <rest>', (S, a) => { S.L.sw['sw-btq01'].ports[S.ctx.iface].desc = a[0]; }),
    G_('switchport trunk allowed vlan add|remove <vl>', (S, a) => trunkEdit(S.L.sw['sw-btq01'].ports[S.ctx.iface], a[0], a[1])),
    G_('switchport trunk allowed vlan <vl>', (S, a) => trunkEdit(S.L.sw['sw-btq01'].ports[S.ctx.iface], 'set', a[0])),
    G_('switchport trunk native vlan <n>', (S, a) => { S.L.sw['sw-btq01'].ports[S.ctx.iface].native = +a[0]; }),
    G_('switchport mode trunk', S => { S.L.sw['sw-btq01'].ports[S.ctx.iface].mode = 'trunk'; }),
    G_('shutdown', () => '% Refusé : cette prise alimente AP-BTQ-01 (PoE), la boutique perdrait le Wi-Fi'), G_('no shutdown', () => ''),
  ],
  vlan: [G_('name <w>', (S, a) => { S.L.sw['sw-btq01'].vlans[S.ctx.vlan] = a[0]; })],
};
function swTrunk(L) {
  const P = L.sw['sw-btq01'].ports, rows = Object.entries(P).filter(([, p]) => p.mode === 'trunk');
  const al = p => p.allowed === 'all' ? '1-4094' : W.vlist(p.allowed);
  const act = p => (p.allowed === 'all' ? Object.keys(L.sw['sw-btq01'].vlans).map(Number) : p.allowed.filter(v => L.sw['sw-btq01'].vlans[v])).join(',');
  return ['Port        Mode             Encapsulation  Status        Native vlan'].concat(rows.map(([n, p]) => (n + ' '.repeat(12)).slice(0, 12) + 'on               802.1q         trunking      ' + p.native), [''], ['Port        Vlans allowed on trunk'], rows.map(([n, p]) => (n + ' '.repeat(12)).slice(0, 12) + al(p)), [''], ['Port        Vlans allowed and active in management domain'], rows.map(([n, p]) => (n + ' '.repeat(12)).slice(0, 12) + act(p)), [''], ['Port        Vlans in spanning tree forwarding state and not pruned'], rows.map(([n, p]) => (n + ' '.repeat(12)).slice(0, 12) + act(p))).join('\n');
}

// ------------------------------------------------------------------ moteur IOS commun (wlc01, sw-btq01)
const tokens = line => line.trim().split(/\s+/).filter(Boolean);
function caret(S, line, pos) {
  const toks = tokens(line); let idx = line.length - line.trimStart().length, k = 0;
  for (; k < pos && k < toks.length; k++) idx = line.indexOf(toks[k], idx) + toks[k].length;
  if (k < toks.length) idx = line.indexOf(toks[k], idx);
  return ' '.repeat(prompt(S).length + Math.max(0, idx)) + '^\n% Invalid input detected at \'^\' marker.';
}
function errOut(S, line, m) {
  if (m.amb) return '% Ambiguous command:  "' + line.trim() + '"';
  if (m.inc) return '% Incomplete command.';
  return caret(S, line, m.pos || 0);
}
function pipeFilter(text, pipe) {
  const m = /^(\S+)\s*(.*)$/.exec(pipe.trim()); if (!m) return text;
  const op = m[1].toLowerCase(), arg = m[2];
  let re; try { re = new RegExp(arg); } catch (e) { re = new RegExp(arg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); }
  const lines = String(text).split('\n');
  if ('include'.startsWith(op) && op.length >= 1 && op[0] === 'i') return lines.filter(l => re.test(l)).join('\n');
  if ('exclude'.startsWith(op) && op[0] === 'e') return lines.filter(l => !re.test(l)).join('\n');
  if ('begin'.startsWith(op) && op[0] === 'b') { const i = lines.findIndex(l => re.test(l)); return i < 0 ? '' : lines.slice(i).join('\n'); }
  if ('section'.startsWith(op) && op[0] === 's') {
    const out = []; let on = false;
    for (const l of lines) { if (/^\S/.test(l)) on = re.test(l); else if (!on && re.test(l)) { out.push(l); continue; } if (on && l !== '!') out.push(l); }
    return out.join('\n');
  }
  if ('count'.startsWith(op) && op[0] === 'c') return 'Number of lines which match regexp = ' + lines.filter(l => !arg || re.test(l)).length;
  return null;
}
function runExec(S, toks, pipe, line) {
  const m = match(S.kind === 'wlc' ? EXEC : SWX, toks);
  if (!m.e) return errOut(S, line, m);
  let r = m.e.f(S, m.args);
  if (r && typeof r === 'object') return r;
  r = r == null ? '' : String(r);
  if (pipe) { const f = pipeFilter(r, pipe); return f == null ? caret(S, line, toks.length + 1) : f; }
  return r;
}
function leaveConfig(S) { S.mode = 'exec'; S.ctx = {}; W.event(S.L, 'config', { dev: S.name }); }
function applyCfg(S, m, line) {
  const r = m.e.f(S, m.args);
  if (r && r.bad) return caret(S, line, 1);
  return r || '';
}
function iosRun(S, line) {
  if (S.ask === 'copy') {
    S.ask = null;
    if (S.kind === 'wlc') W.save(S.L); else { S.L.sw['sw-btq01'].saved = W.swText(S.L, 'sw-btq01'); W.event(S.L, 'save', { dev: 'sw-btq01' }); }
    return 'Building configuration...\n[OK]';
  }
  let raw = line, pipe = null; const pi = raw.indexOf('|');
  if (pi >= 0) { pipe = raw.slice(pi + 1).trim(); raw = raw.slice(0, pi); }
  const toks = tokens(raw); if (!toks.length) return '';
  const t0 = toks[0].toLowerCase();
  if (S.mode === 'exec') {
    if (['exit', 'logout', 'quit'].includes(t0)) return '% Session SSH conservée (laboratoire) : ferme l\'onglet pour quitter.';
    if (t0 === 'enable' || t0 === 'en') return '';
    return runExec(S, toks, pipe, line);
  }
  if (t0 === 'end' && toks.length === 1) { leaveConfig(S); return ''; }
  if (t0 === 'exit' && toks.length === 1) { if (S.mode === 'config') leaveConfig(S); else S.mode = PARENT[S.mode] || 'config'; return ''; }
  if (t0 === 'do') return runExec(S, toks.slice(1), pipe, line);
  const SUBS = S.kind === 'wlc' ? SUB : SWSUB, CFG = S.kind === 'wlc' ? CONFIG : SWC;
  if (S.mode !== 'config') {
    const sub = SUBS[S.mode] || [];
    const m = match(sub, toks);
    if (m.e) return applyCfg(S, m, line);
    const up = S.mode === 'flexvlan' ? match(SUBS.flex, toks) : null;
    if (up && up.e) { S.mode = 'flex'; return applyCfg(S, up, line); }
    const m2 = match(CFG, toks);
    if (m2.e) { S.mode = 'config'; S.ctx = {}; return applyCfg(S, m2, line); }
    return errOut(S, line, m.bad && m2.bad ? (m.pos >= m2.pos ? m : m2) : m.inc || m.amb ? m : m2);
  }
  const m = match(CFG, toks);
  if (m.e) return applyCfg(S, m, line);
  return errOut(S, line, m);
}

// ------------------------------------------------------------------ bash du portable lt-ql01 (Ubuntu 24.04)
function shWords(s) {
  const out = []; let cur = '', q = null, has = false;
  for (const ch of s) {
    if (q) { if (ch === q) q = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; has = true; continue; }
    if (/\s/.test(ch)) { if (cur || has) out.push(cur); cur = ''; has = false; continue; }
    cur += ch;
  }
  if (cur || has) out.push(cur);
  return out;
}
const KM = { 'wpa-eap': 'eap', sae: 'sae', 'wpa-psk': 'psk', owe: 'owe', none: 'open' };
function uuid(n) { const h = (n * 2654435761 >>> 0).toString(16).padStart(8, '0'); return h + '-5b1e-4c2d-9a7f-' + (h + h).slice(0, 12); }
function activate(S, name) {
  const L = S.L, h = L.hosts[S.name], c = L.clients[h.client], k = h.conns[name];
  if (!k) return 'Error: unknown connection \'' + name + '\'.';
  if (h.radio === false) return 'Error: Connection activation failed: No suitable device found for this connection (device wlp0s20f3 not available because device is unavailable).';
  h.active = name; c.on = true;
  c.profile = { ssid: k.ssid, sec: KM[k.mgmt || 'none'] || 'open', psk: k.psk || '' };
  c.pmf = k.pmf !== 'disable';
  c.ap = null; c.state = 'Probing';
  W.settle(L);
  const hint = '\nHint: use \'journalctl -xe NM_CONNECTION=' + k.uuid + ' + NM_DEVICE=' + h.ifname + '\' to get more details.';
  if (c.state === 'Run' || c.state === 'Webauth Pending') return 'Connection successfully activated (D-Bus active path: /org/freedesktop/NetworkManager/ActiveConnection/' + (7 + L.serial % 9) + ')';
  if (c.state === 'IP Learn') return 'Error: Connection activation failed: IP configuration could not be reserved (no available address, timeout, etc.).' + hint;
  if (c.state === 'Authenticating') return 'Error: Connection activation failed: ' + (/clé/.test(c.why) ? 'Secrets were required, but not provided' : 'The 802.1X supplicant failed') + '.' + hint;
  return 'Error: Connection activation failed: ' + (/Sécurité/.test(c.why) ? 'The Wi-Fi network could not be found' : 'The Wi-Fi network could not be found') + '.' + hint;
}
const PROPS = { 'wifi-sec.key-mgmt': 'mgmt', '802-11-wireless-security.key-mgmt': 'mgmt', 'wifi-sec.psk': 'psk', '802-11-wireless-security.psk': 'psk', 'wifi-sec.pmf': 'pmf', '802-11-wireless-security.pmf': 'pmf',
  'connection.autoconnect': 'auto', 'wifi.ssid': 'ssid', '802-11-wireless.ssid': 'ssid', 'ssid': 'ssid', '802-1x.eap': 'eap', '802-1x.identity': 'identity', '802-1x.ca-cert': 'ca', '802-1x.domain-suffix-match': 'domain', '802-1x.client-cert': 'ccert', '802-1x.private-key': 'pkey', '802-1x.private-key-password': 'pkpw' };
function setProps(k, args) {
  for (let i = 0; i < args.length; i += 2) {
    const p = PROPS[args[i]]; if (!p) return 'Error: invalid property \'' + args[i] + '\': property not found.';
    if (args[i + 1] == null) return 'Error: value for \'' + args[i] + '\' is missing.';
    let v = args[i + 1];
    if (p === 'mgmt' && !['none', 'wpa-psk', 'sae', 'owe', 'wpa-eap', 'ieee8021x', 'wpa-eap-suite-b-192'].includes(v)) return 'Error: failed to modify 802-11-wireless-security.key-mgmt: \'' + v + '\' not among [none, ieee8021x, owe, wpa-psk, sae, wpa-eap, wpa-eap-suite-b-192].';
    if (p === 'psk' && (v.length < 8 || v.length > 63)) return 'Error: failed to modify 802-11-wireless-security.psk: property is invalid.';
    if (p === 'pmf') { v = ({ 0: 'default', 1: 'disable', 2: 'optional', 3: 'required' })[v] || v; if (!['default', 'disable', 'optional', 'required'].includes(v)) return 'Error: failed to modify 802-11-wireless-security.pmf: \'' + args[i + 1] + '\' not among [default (0), disable (1), optional (2), required (3)].'; }
    k[p] = p === 'auto' ? !/^(no|false|0)$/i.test(v) : v;
  }
  return '';
}
function nmcli(S, a) {
  const L = S.L, h = L.hosts[S.name], c = L.clients[h.client];
  const obj = (a[0] || '').toLowerCase(), verb = (a[1] || '').toLowerCase();
  const is = (x, full) => x && full.startsWith(x);
  if (!a.length || is(obj, 'general')) return 'STATE      CONNECTIVITY  WIFI-HW  WIFI     WWAN-HW  WWAN    \n' + (c.state === 'Run' ? 'connected  full          enabled  enabled  missing  enabled ' : c.state === 'Webauth Pending' ? 'connected  portal        enabled  enabled  missing  enabled ' : 'disconnected  none      enabled  ' + (h.radio === false ? 'disabled' : 'enabled ') + ' missing  enabled ');
  if (is(obj, 'radio')) { if (a[2] === 'off') { h.radio = false; c.on = false; W.settle(L); return ''; } if (a[2] === 'on') { h.radio = true; if (h.active) return activate(S, h.active) && ''; return ''; } return 'WIFI-HW  WIFI     WWAN-HW  WWAN    \nenabled  ' + (h.radio === false ? 'disabled' : 'enabled ') + ' missing  enabled '; }
  if (is(obj, 'device')) {
    if (!verb || is(verb, 'status')) return ['DEVICE          TYPE      STATE                   CONNECTION', h.ifname + '       wifi      ' + (c.state === 'Run' || c.state === 'Webauth Pending' ? 'connected               ' + h.active : c.state === 'IP Learn' ? 'connecting (getting IP configuration) ' + h.active : 'disconnected            --'), 'enp0s31f6       ethernet  unavailable             --', 'lo              loopback  connected (externally)  lo'].join('\n');
    if (is(verb, 'wifi')) {
      const sub = (a[2] || 'list').toLowerCase();
      if (is(sub, 'list')) { L.obs.nmlist = 1; return W.cli.nmList(L, h); }
      if (is(sub, 'rescan')) { L.obs.scan = 1; return ''; }
      if (is(sub, 'connect')) {
        const ssid = a[3]; if (!ssid) return 'Error: SSID or BSSID are missing.';
        const n = W.heard(L, c).find(x => x.w.ssid === ssid);
        if (!n) return 'Error: No network with SSID \'' + ssid + '\' found.';
        const s = n.w.sec, pi = a.indexOf('password'), pw = pi > 0 ? a[pi + 1] : '';
        if (s.wpa && (s.akm.dot1x || s.akm['dot1x-sha256'] || s.akm['ft-dot1x']) && !s.akm.psk && !s.akm.sae) return 'Error: Failed to add/activate new connection: 802-1x.identity: property is missing';
        if (s.wpa && !pw && !s.akm.owe) return 'Error: Connection activation failed: Secrets were required, but not provided.';
        const mgmt = !s.wpa ? 'none' : s.akm.owe ? 'owe' : s.akm.sae && !s.akm.psk ? 'sae' : 'wpa-psk';
        h.conns[ssid] = { name: ssid, uuid: uuid(Object.keys(h.conns).length + 3), ssid, mgmt, psk: pw, pmf: 'default', auto: true };
        const r = activate(S, ssid);
        return /^Connection successfully/.test(r) ? 'Device \'' + h.ifname + '\' successfully activated with \'' + h.conns[ssid].uuid + '\'.' : r;
      }
    }
    if (is(verb, 'show')) return ['GENERAL.DEVICE:                         ' + h.ifname, 'GENERAL.TYPE:                           wifi', 'GENERAL.HWADDR:                         ' + W.colon(c.mac).toUpperCase(), 'GENERAL.MTU:                            1500', 'GENERAL.STATE:                          ' + (c.state === 'Run' ? '100 (connected)' : '30 (disconnected)'), 'GENERAL.CONNECTION:                     ' + (c.ap ? h.active : '--'), 'IP4.ADDRESS[1]:                         ' + (c.ip ? c.ip + '/' + W.SUBNETS[c.vlan].split('/')[1] : '--')].join('\n');
    if (is(verb, 'disconnect')) { c.on = false; W.settle(L); return 'Device \'' + h.ifname + '\' successfully disconnected.'; }
  }
  if (is(obj, 'connection')) {
    const rest = a.slice(2);
    if (!verb || is(verb, 'show')) {
      if (rest[0] && rest[0] !== '--active') {
        const nm = rest[0] === 'id' ? rest[1] : rest[0], k = h.conns[nm]; if (!k) return 'Error: ' + nm + ' - no such connection profile.';
        return ['connection.id:                          ' + k.name, 'connection.uuid:                        ' + k.uuid, 'connection.type:                        802-11-wireless', 'connection.interface-name:              ' + h.ifname, 'connection.autoconnect:                 ' + (k.auto === false ? 'no' : 'yes'),
          '802-11-wireless.ssid:                   ' + k.ssid, '802-11-wireless.mode:                   infrastructure', '802-11-wireless-security.key-mgmt:      ' + (k.mgmt || '--'), '802-11-wireless-security.psk:           ' + (k.psk ? '<hidden>' : '--'), '802-11-wireless-security.pmf:           ' + ({ default: '0 (default)', disable: '1 (disable)', optional: '2 (optional)', required: '3 (required)' })[k.pmf || 'default'],
          '802-1x.eap:                             ' + (k.eap || '--'), '802-1x.identity:                        ' + (k.identity || '--'), '802-1x.ca-cert:                         ' + (k.ca || '--'), '802-1x.domain-suffix-match:             ' + (k.domain || '--')].join('\n');
      }
      const act = rest[0] === '--active';
      const rows = Object.values(h.conns).filter(k => !act || (h.active === k.name && c.ap));
      return ['NAME                UUID                                  TYPE      DEVICE    '].concat(rows.map(k => (k.name + ' '.repeat(20)).slice(0, 20) + k.uuid + '  wifi      ' + (h.active === k.name && c.ap ? h.ifname : '--')), act ? [] : ['lo                  a1c2e7d4-0d6b-4b3e-8a8c-1e2f3a4b5c6d  loopback  lo        ']).join('\n');
    }
    if (is(verb, 'up')) { const nm = rest[0] === 'id' ? rest[1] : rest[0]; if (!nm) return 'Error: neither a valid connection nor device given.'; return activate(S, nm); }
    if (is(verb, 'down')) { const nm = rest[0] === 'id' ? rest[1] : rest[0]; if (!h.conns[nm]) return 'Error: \'' + nm + '\' is not an active connection.'; if (h.active === nm) { c.on = false; W.settle(L); } return 'Connection \'' + nm + '\' successfully deactivated (D-Bus active path: /org/freedesktop/NetworkManager/ActiveConnection/7)'; }
    if (is(verb, 'delete')) { const nm = rest[0] === 'id' ? rest[1] : rest[0]; const k = h.conns[nm]; if (!k) return 'Error: unknown connection \'' + nm + '\'.\nError: cannot delete unknown connection(s): \'' + nm + '\'.'; delete h.conns[nm]; if (h.active === nm) { h.active = ''; c.on = false; c.profile = null; W.settle(L); } return 'Connection \'' + nm + '\' (' + k.uuid + ') successfully deleted.'; }
    if (is(verb, 'modify')) {
      const nm = rest[0]; const k = h.conns[nm]; if (!k) return 'Error: unknown connection \'' + nm + '\'.';
      return setProps(k, rest.slice(1));
    }
    if (is(verb, 'add')) {
      const o = {}; for (let i = 0; i < rest.length; i += 2) o[rest[i]] = rest[i + 1];
      if (o.type !== 'wifi' && o.type !== '802-11-wireless') return 'Error: connection type \'' + (o.type || '') + '\' is not supported in this lab (use type wifi).';
      const ssid = o.ssid || o['wifi.ssid'] || o['802-11-wireless.ssid']; if (!ssid) return 'Error: Failed to add \'wifi\' connection: 802-11-wireless.ssid: property is missing';
      const name = o['con-name'] || ssid, k = { name, uuid: uuid(Object.keys(h.conns).length + 3), ssid, mgmt: '', pmf: 'default', auto: true };
      const extra = []; Object.entries(o).forEach(([p, v]) => { if (!['type', 'con-name', 'ifname', 'ssid'].includes(p)) extra.push(p, v); });
      const e = setProps(k, extra); if (e) return e;
      if ((k.mgmt === 'sae' || k.mgmt === 'wpa-psk') && !k.psk) return 'Error: Failed to add \'' + name + '\' connection: 802-11-wireless-security.psk: property is missing';
      h.conns[name] = k;
      return 'Connection \'' + name + '\' (' + k.uuid + ') successfully added.';
    }
  }
  return 'Error: argument \'' + (a[0] || '') + '\' not understood. Try passing --help instead.';
}
function wpaCli(S, a) {
  const L = S.L, h = L.hosts[S.name], c = L.clients[h.client];
  let head = '';
  if (a[0] === '-i') { if (a[1] !== h.ifname) return 'Failed to connect to non-global ctrl_ifname: ' + a[1] + '  error: No such file or directory'; a = a.slice(2); } else head = 'Selected interface \'' + h.ifname + '\'\n';
  const cmd = (a[0] || '').toLowerCase();
  if (!cmd) return head + 'Interactive mode non disponible dans ce laboratoire : passe la commande en argument (ex. wpa_cli status).';
  const out = x => head + x;
  if (cmd === 'status') { L.obs.wpastatus = 1; return out(W.cli.wpaStatus(L, h)); }
  if (cmd === 'signal_poll') { L.obs.signal = 1; return out(W.cli.wpaSignal(L, h)); }
  if (cmd === 'scan') { L.obs.scan = 1; return out('OK'); }
  if (cmd === 'scan_results') { L.obs.scanres = 1; return out(W.cli.wpaScan(L, h)); }
  if (cmd === 'list_networks') return out('network id / ssid / bssid / flags\n0\t' + (h.active ? h.conns[h.active].ssid : '') + '\tany\t' + (c.ap ? '[CURRENT]' : ''));
  if (cmd === 'disconnect') { c.on = false; W.settle(L); return out('OK'); }
  if (cmd === 'reconnect' || cmd === 'reassociate') { c.on = true; c.ap = null; W.settle(L); return out('OK'); }
  if (cmd === 'roam') {
    const b = (a[1] || '').toLowerCase(); if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(b)) return out('Invalid ROAM command: needs one argument (target AP\'s BSSID)\nFAIL');
    const n = W.heard(L, c).find(x => x.bssid === b);
    if (!n || !c.ap || n.w.name !== c.wlan) return out('FAIL');
    if (n.x.ap === c.ap && n.x.band === c.band) return out('OK');
    c.force = { ap: n.x.ap, band: n.x.band }; W.settle(L);
    return out(c.ap === n.x.ap ? 'OK' : 'FAIL');
  }
  if (cmd === 'bss') { const n = W.heard(L, c).find(x => x.bssid === (a[1] || '').toLowerCase()); if (!n) return out('FAIL'); return out(['id=' + n.x.a.name.length, 'bssid=' + n.bssid, 'freq=' + n.f, 'beacon_int=100', 'level=' + Math.round(n.rssi), 'flags=' + (n.w.sec.wpa ? '[WPA2-...-CCMP]' : '[ESS]'), 'ssid=' + n.w.ssid, 'snr=' + Math.round(n.rssi - BAND[n.x.band].noise), 'est_throughput=' + Math.round(W.phyRate(c, n.x.width, n.rssi - BAND[n.x.band].noise).rate * 1000)].join('\n')); }
  return out('Unknown command \'' + a[0] + '\'');
}
function journal(S) {
  const L = S.L, h = L.hosts[S.name], c = L.clients[h.client], ifn = h.ifname, o = [];
  const ts = t => 'déc. 16 ' + W.clock({ time: t }).hms + ' lt-ql01 wpa_supplicant[1187]: ';
  for (const e of L.ev.filter(x => x.client === c.name).slice(-12)) {
    if (e.type === 'roam') o.push(ts(e.t) + ifn + ': CTRL-EVENT-STARTED-CHANNEL-SWITCH', ts(e.t) + ifn + ': ' + (/FT/.test(e.type) ? 'FT: Received FT Action Response / Reassociation (over-the-air)' : 'SME: Trying to authenticate with ' + W.bssid(L.aps[e.to], c.band, L.wlc.wlans[c.wlan].id)), ts(e.t) + ifn + ': CTRL-EVENT-CONNECTED - Connection to ' + W.bssid(L.aps[e.to], c.band, L.wlc.wlans[c.wlan].id) + ' completed [id=0 id_str=]');
    else if (e.type === 'run') o.push(ts(e.t) + ifn + ': CTRL-EVENT-CONNECTED - Connection to ' + W.bssid(L.aps[e.ap], c.band || '5', L.wlc.wlans[e.wlan].id) + ' completed [id=0 id_str=]');
    else if (e.type === 'authfail' && e.code === 'cert') o.push(ts(e.t) + ifn + ': CTRL-EVENT-EAP-STARTED EAP authentication started', ts(e.t) + ifn + ': CTRL-EVENT-EAP-PROPOSED-METHOD vendor=0 method=13', ts(e.t) + ifn + ': CTRL-EVENT-EAP-TLS-CERT-ERROR reason=4 depth=0 subject=\'/CN=srv-nps01.aurora.local\' err=\'certificate has expired\'', ts(e.t) + ifn + ': CTRL-EVENT-EAP-FAILURE EAP authentication failed', ts(e.t) + ifn + ': CTRL-EVENT-DISCONNECTED bssid=' + W.bssid(L.aps[c.ap] || Object.values(L.aps)[0], c.band || '5', 1) + ' reason=23');
    else if (e.type === 'authfail' && e.code === 'key') o.push(ts(e.t) + ifn + ': WPA: 4-Way Handshake failed - pre-shared key may be incorrect', ts(e.t) + ifn + ': CTRL-EVENT-SSID-TEMP-DISABLED id=0 ssid="' + e.wlan + '" auth_failures=1 duration=10 reason=WRONG_KEY');
    else if (e.type === 'authfail') o.push(ts(e.t) + ifn + ': CTRL-EVENT-EAP-STARTED EAP authentication started', ts(e.t) + ifn + ': EAPOL: Supplicant port status: Unauthorized', ts(e.t) + ifn + ': CTRL-EVENT-EAP-TIMEOUT-FAILURE');
    else if (e.type === 'assocfail') o.push(ts(e.t) + ifn + ': CTRL-EVENT-NETWORK-NOT-FOUND');
  }
  if (c.state === 'Authenticating' && /certificat/.test(c.why) && !o.some(l => /CERT-ERROR/.test(l))) o.push(ts(L.time) + ifn + ': CTRL-EVENT-EAP-TLS-CERT-ERROR reason=4 depth=0 subject=\'/CN=srv-nps01.aurora.local\' err=\'certificate has expired\'', ts(L.time) + ifn + ': CTRL-EVENT-EAP-FAILURE EAP authentication failed');
  if (o.some(l => /CERT-ERROR/.test(l))) L.obs.certSeen = 1;
  return o.length ? o.join('\n') : '-- No entries --';
}
function curl(S, a) {
  const L = S.L, h = L.hosts[S.name], c = L.clients[h.client];
  const url = a.find(x => /^https?:\/\//.test(x)), head = a.some(x => /^-[a-zA-Z]*I/.test(x));
  if (!url) return 'curl: try \'curl --help\' or \'curl --manual\' for more information';
  const host = url.replace(/^https?:\/\//, '').split('/')[0];
  if (!c.ip) return 'curl: (6) Could not resolve host: ' + host;
  if (c.state === 'Webauth Pending') {
    const vip = L.wlc.pmaps.global.vip;
    if (!vip) return 'curl: (28) Failed to connect to ' + host + ' port 80 after 21046 ms: Couldn\'t connect to server';
    if (/^https/.test(url)) return 'curl: (35) OpenSSL SSL_connect: Connection reset by peer in connection to ' + host + ':443';
    L.obs.portal = { client: c.name, vip }; W.event(L, 'portal', { client: c.name, vip });
    const page = '<HTML><HEAD>\n<TITLE> Web Authentication Redirect</TITLE>\n<META http-equiv="Cache-control" content="no-cache">\n<META http-equiv="Pragma" content="no-cache">\n<META http-equiv="Expires" content="-1">\n<META http-equiv="refresh" content="1; URL=https://' + vip + '/login.html?redirect=' + url + '">\n</HEAD></HTML>';
    return head ? 'HTTP/1.1 200 OK\nContent-Type: text/html\nCache-Control: no-cache\nPragma: no-cache\nContent-Length: 312\nConnection: close' : page;
  }
  if (c.state !== 'Run') return 'curl: (7) Failed to connect to ' + host + ' port 80 after 3 ms: Couldn\'t connect to server';
  return head ? 'HTTP/1.1 200 OK\nServer: nginx\nDate: Wed, 16 Dec 2026 16:41:07 GMT\nContent-Type: text/html; charset=UTF-8\nContent-Length: 2321\nConnection: keep-alive' : '<!doctype html><html><head><title>' + host + '</title></head><body>…</body></html>';
}
function shellOne(S, w) {
  const L = S.L, h = L.hosts[S.name], c = L.clients[h.client];
  let root = false;
  if (w[0] === 'sudo') { root = true; w = w.slice(1); }
  const cmd = w[0], a = w.slice(1);
  switch (cmd) {
    case 'iw': {
      if (a[0] === 'reg' && a[1] === 'get') return W.cli.iwReg();
      if (a[0] === 'dev' && !a[1]) return W.cli.iwDev(L, h);
      if (a[0] === 'dev' && a[1] !== h.ifname) return 'command failed: No such device (-19)';
      if (a[0] === 'dev' && a[2] === 'link') { L.obs.iwlink = 1; return W.cli.iwLink(L, h); }
      if (a[0] === 'dev' && a[2] === 'info') return W.cli.iwDev(L, h).split('\n').slice(6).join('\n');
      if (a[0] === 'dev' && a[2] === 'station' && a[3] === 'dump') { L.obs.station = 1; return W.cli.iwStation(L, h); }
      if (a[0] === 'dev' && a[2] === 'scan') { if (a[3] !== 'dump' && !root) return 'command failed: Operation not permitted (-1)'; L.obs.iwscan = 1; return W.cli.iwScan(L, h); }
      return 'Usage:\tiw [options] command\nOptions:\n\t--debug\t\tenable netlink debugging\n\t--version\tshow version (6.9)\nCommands:\n\tdev <devname> link\n\tdev <devname> station dump\n\tdev <devname> scan [dump]\n\tdev <devname> info\n\treg get\n\tdev';
    }
    case 'iwconfig': return 'Command \'iwconfig\' not found, but can be installed with:\nsudo apt install wireless-tools';
    case 'wpa_cli': return wpaCli(S, a);
    case 'nmcli': return nmcli(S, a);
    case 'journalctl': return a.some(x => /wpa_supplicant|NetworkManager/.test(x)) || a.includes('-xe') ? (L.obs.journal = 1, journal(S)) : '-- No entries --';
    case 'ip': {
      if (a[0] === 'route' || a[0] === 'r') return c.ip ? 'default via ' + c.ip.replace(/\.\d+$/, '.1') + ' dev ' + h.ifname + ' proto dhcp src ' + c.ip + ' metric 600\n' + c.ip.replace(/\.\d+\.\d+$/, '.0.0') + '/' + W.SUBNETS[c.vlan].split('/')[1] + ' dev ' + h.ifname + ' proto kernel scope link src ' + c.ip + ' metric 600' : '';
      const brief = a.includes('-br');
      if (brief) return 'lo               UNKNOWN        127.0.0.1/8 ::1/128 \nenp0s31f6        DOWN           \n' + (h.ifname + '        ').slice(0, 17) + (c.ap ? 'UP             ' : 'DOWN           ') + (c.ip ? c.ip + '/' + W.SUBNETS[c.vlan].split('/')[1] : '');
      return '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    inet 127.0.0.1/8 scope host lo\n3: ' + h.ifname + ': <BROADCAST,MULTICAST' + (c.ap ? ',UP,LOWER_UP' : '') + '> mtu 1500 qdisc noqueue state ' + (c.ap ? 'UP' : 'DOWN') + ' group default qlen 1000\n    link/ether ' + W.colon(c.mac) + ' brd ff:ff:ff:ff:ff:ff' + (c.ip ? '\n    inet ' + c.ip + '/' + W.SUBNETS[c.vlan].split('/')[1] + ' brd ' + c.ip.replace(/\.\d+$/, '.255') + ' scope global dynamic noprefixroute ' + h.ifname : '');
    }
    case 'ping': {
      const host = a.filter(x => !/^-/.test(x) && !/^\d+$/.test(x)).pop() || a[a.length - 1];
      if (!host) return 'ping: usage error: Destination address required';
      if (!c.ip) return 'ping: connect: Network is unreachable';
      const ok = c.state === 'Run' && (c.vlan !== 199 || !/^10\./.test(host));
      return 'PING ' + host + ' (' + (/^\d/.test(host) ? host : '10.20.0.80') + ') 56(84) bytes of data.\n' + (ok ? [1, 2, 3, 4].map(i => '64 bytes from ' + host + ': icmp_seq=' + i + ' ttl=63 time=' + (2 + i * 0.4 + (c.rssi < -72 ? 9 : 0)).toFixed(1) + ' ms').join('\n') + '\n\n--- ' + host + ' ping statistics ---\n4 packets transmitted, 4 received, 0% packet loss, time 3004ms' : '\n--- ' + host + ' ping statistics ---\n4 packets transmitted, 0 received, 100% packet loss, time 3062ms');
    }
    case 'curl': return curl(S, a);
    case 'hostname': return 'lt-ql01';
    case 'whoami': return root ? 'root' : 'quentin';
    case 'uname': return 'Linux lt-ql01 6.8.0-49-generic #49-Ubuntu SMP PREEMPT_DYNAMIC x86_64 GNU/Linux';
    case 'clear': return { clear: true };
    case 'ls': return '';
    case 'help': return 'Outils disponibles dans ce laboratoire : iw, wpa_cli, nmcli, ip, ping, curl, journalctl, grep, head, tail, sudo, clear.';
    case undefined: return '';
    default: return cmd + ': command not found';
  }
}
function shPipe(text, stage) {
  const w = shWords(stage), cmd = w[0];
  const lines = String(text).split('\n');
  if (cmd === 'grep') {
    const flags = w.filter(x => /^-/.test(x)).join(''), pat = w.filter(x => !/^-/.test(x))[1] || '';
    let re; try { re = new RegExp(pat, /i/.test(flags) ? 'i' : ''); } catch (e) { return 'grep: Unmatched ( or \\('; }
    return lines.filter(l => /v/.test(flags) ? !re.test(l) : re.test(l)).join('\n');
  }
  if (cmd === 'head' || cmd === 'tail') { const n = +((w.find(x => /^-\d+$/.test(x)) || '-10').slice(1)) || +(w[w.indexOf('-n') + 1]) || 10; return (cmd === 'head' ? lines.slice(0, n) : lines.slice(-n)).join('\n'); }
  if (cmd === 'wc') return String(lines.filter(Boolean).length);
  if (cmd === 'sort') return lines.sort().join('\n');
  return cmd + ': command not found';
}
function linuxRun(S, line) {
  const out = [];
  for (const seg of line.split(/\s*(?:&&|;)\s*/)) {
    if (!seg.trim()) continue;
    const stages = seg.split(/\s+\|\s+/);
    let r = shellOne(S, shWords(stages[0]));
    if (r && r.clear) return r;
    for (const st of stages.slice(1)) r = shPipe(r, st);
    if (r) out.push(r);
  }
  return out.join('\n');
}

// ------------------------------------------------------------------ invite de commandes Windows (PC-LEA)
function winRun(S, line) {
  const L = S.L, c = L.clients[S.name];
  const [main, ...pipes] = line.split('|');
  const w = shWords(main), cmd = (w[0] || '').toLowerCase(), a = w.slice(1).map(x => x.toLowerCase());
  let r;
  if (!cmd) return '';
  if (cmd === 'netsh') {
    if (a[0] !== 'wlan') r = 'The following command was not found: ' + w.slice(1).join(' ') + '.';
    else if (a[1] === 'show' && /^interfaces?$/.test(a[2] || '')) { L.obs.netshif = 1; r = W.cli.netshIf(L, c); }
    else if (a[1] === 'show' && a[2] === 'networks') { L.obs.netshnet = 1; r = a[3] === 'mode=bssid' ? W.cli.netshNet(L, c) : W.cli.netshNet(L, c).split('\n').filter(l => !/^ {5}/.test(l) && !/BSSID/.test(l)).join('\n'); }
    else if (a[1] === 'show' && a[2] === 'drivers') r = W.cli.netshDrivers();
    else if (a[1] === 'show' && a[2] === 'profiles') r = '\nProfiles on interface Wi-Fi:\n\nGroup policy profiles (read only)\n---------------------------------\n    Aurora-Interne\n\nUser profiles\n-------------\n    <None>';
    else if (a[1] === 'disconnect') { c.on = false; W.settle(L); r = 'Disconnection request was completed successfully for interface "Wi-Fi".'; }
    else if (a[1] === 'connect') {
      const nm = (w.slice(2).find(x => /^name=/i.test(x)) || '').slice(5);
      if (nm !== 'Aurora-Interne') r = 'There is no profile "' + nm + '" assigned to the specified interface.';
      else { c.on = true; c.ap = null; W.settle(L); r = 'Connection request was completed successfully.'; }
    } else r = 'The following command was not found: ' + w.slice(1).join(' ') + '.';
  } else if (cmd === 'ipconfig') {
    r = '\nWindows IP Configuration\n\n\nWireless LAN adapter Wi-Fi:\n\n' + (c.ip ? '   Connection-specific DNS Suffix  . : aurora.local\n   Link-local IPv6 Address . . . . . : fe80::4c1d:9a2e:73b1:5f02%14\n   IPv4 Address. . . . . . . . . . . : ' + c.ip + '\n   Subnet Mask . . . . . . . . . . . : 255.255.252.0\n   Default Gateway . . . . . . . . . : ' + c.ip.replace(/\.\d+\.\d+$/, '.0.1') : '   Media State . . . . . . . . . . . : Media disconnected\n   Connection-specific DNS Suffix  . :');
  } else if (cmd === 'ping') {
    const host = w[w.length - 1];
    r = c.state === 'Run' ? '\nPinging ' + host + ' with 32 bytes of data:\n' + [1, 2, 3, 4].map(() => 'Reply from ' + host + ': bytes=32 time=3ms TTL=127').join('\n') + '\n\nPing statistics for ' + host + ':\n    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),' : '\nPinging ' + host + ' with 32 bytes of data:\nPING: transmit failed. General failure.\n';
  } else if (cmd === 'cls') return { clear: true };
  else if (cmd === 'hostname') r = 'PC-LEA';
  else if (cmd === 'whoami') r = 'aurora\\lea';
  else if (cmd === 'help') r = 'Commandes utiles : netsh wlan show interfaces | networks mode=bssid | drivers | profiles, netsh wlan connect name=Aurora-Interne, netsh wlan disconnect, ipconfig, ping, findstr.';
  else r = '\'' + w[0] + '\' is not recognized as an internal or external command,\noperable program or batch file.';
  for (const p of pipes) {
    const pw = shWords(p); if ((pw[0] || '').toLowerCase() !== 'findstr') return '\'' + pw[0] + '\' is not recognized as an internal or external command,\noperable program or batch file.';
    const ci = pw.some(x => /^\/i$/i.test(x)), terms = pw.slice(1).filter(x => !/^\//.test(x)).join(' ').split(/\s+/).filter(Boolean);
    r = String(r).split('\n').filter(l => terms.some(t => (ci ? l.toLowerCase().includes(t.toLowerCase()) : l.includes(t)))).join('\n');
  }
  return r;
}

// ------------------------------------------------------------------ sessions, invites, complétion, aide
function kindOf(L, name) { return name === 'wlc01' ? 'wlc' : name === 'sw-btq01' ? 'sw' : L.hosts[name] && L.hosts[name].ifname ? 'linux' : 'win'; }
function session(L, name) {
  L.R[name] = L.R[name] || { out: [] };
  const kind = kindOf(L, name);
  return { L, name, kind, mode: 'exec', ctx: {}, ask: null, noHelpKey: kind === 'linux' || kind === 'win' };
}
function prompt(S) {
  if (S.kind === 'linux') return 'quentin@lt-ql01:~$ ';
  if (S.kind === 'win') return 'C:\\Users\\lea>';
  return S.name + (S.mode === 'exec' ? '' : '(' + PROMPT[S.mode] + ')') + '#';
}
function exec(S, line) {
  const L = S.L;
  L.time += 4;
  let r;
  try {
    r = S.kind === 'wlc' || S.kind === 'sw' ? iosRun(S, line) : S.kind === 'linux' ? linuxRun(S, line) : winRun(S, line);
  } catch (e) { r = '% Erreur interne du simulateur : ' + e.message; }
  W.settle(L);
  if (r && typeof r === 'object') return r;
  return { out: r == null ? '' : String(r) };
}
function grammars(S) {
  if (S.kind === 'sw') return S.mode === 'exec' ? SWX : (SWSUB[S.mode] || []).concat(SWC);
  if (S.mode === 'exec') return EXEC;
  return (SUB[S.mode] || []).concat(CONFIG);
}
function dyn(S, prev) {
  const L = S.L;
  if (prev === 'name' || prev === 'ap') return Object.keys(L.aps);
  if (prev === 'wlan') return Object.keys(L.wlc.wlans);
  if (prev === 'policy' || prev === 'detailed') return Object.keys(L.wlc.policies).concat(Object.keys(L.wlc.ptags), Object.keys(L.wlc.stags), Object.keys(L.wlc.rtags));
  if (prev === 'rf-profile' || /rf-policy$/.test(prev)) return Object.keys(L.wlc.rfp);
  if (prev === 'policy-tag') return Object.keys(L.wlc.ptags);
  if (prev === 'site-tag') return Object.keys(L.wlc.stags);
  if (prev === 'rf-tag') return Object.keys(L.wlc.rtags);
  if (prev === 'group') return Object.keys(L.wlc.aaa.groups);
  return [];
}
function nextWords(S, toks) {
  const words = new Map();
  for (const e of grammars(S)) {
    let ok = true;
    for (let i = 0; i < toks.length; i++) {
      const p = e.p[i]; if (!p) { ok = false; break; }
      if (p === '<rest>') { ok = false; break; }
      if (p[0] === '<') { if (!VALID[p](toks[i])) { ok = false; break; } continue; }
      if (!p.split('|').some(x => x.startsWith(toks[i].toLowerCase()))) { ok = false; break; }
    }
    if (!ok) continue;
    const p = e.p[toks.length];
    if (!p) words.set('<cr>', '');
    else if (p[0] === '<') { words.set(p.replace('<n>', '<number>').replace('<w>', 'WORD').replace('<rest>', 'LINE').replace('<mac>', 'H.H.H').replace('<ip>', 'A.B.C.D'), ''); dyn(S, (e.p[toks.length - 1] || '').toLowerCase()).forEach(x => words.set('@' + x, '')); }
    else p.split('|').forEach(x => words.set(x, HELP[x] || ''));
  }
  return words;
}
function complete(S, line) {
  if (S.kind === 'linux' || S.kind === 'win') {
    const w = shWords(line), last = /\s$/.test(line) ? '' : (w.pop() || '');
    const pool = S.kind === 'win' ? ['netsh', 'wlan', 'show', 'interfaces', 'networks', 'mode=bssid', 'drivers', 'profiles', 'connect', 'name=Aurora-Interne', 'disconnect', 'ipconfig', 'findstr', 'ping']
      : ['iw', 'dev', S.L.hosts[S.name].ifname, 'link', 'station', 'dump', 'scan', 'reg', 'get', 'wpa_cli', 'status', 'signal_poll', 'scan_results', 'roam', 'reassociate', 'nmcli', 'device', 'wifi', 'list', 'rescan', 'connection', 'show', 'up', 'down', 'add', 'modify', 'delete', 'journalctl', 'wpa_supplicant', 'curl', 'ping', 'sudo', 'grep',
        'wifi-sec.key-mgmt', 'wifi-sec.psk', 'wifi-sec.pmf', 'con-name', 'ifname', 'ssid', 'type'].concat(Object.keys(S.L.hosts[S.name].conns), W.heard(S.L, S.L.clients[S.L.hosts[S.name].client]).map(n => n.bssid));
    const c = [...new Set(pool.filter(x => x.startsWith(last)))];
    if (!last || c.length !== 1) return null;
    return line.slice(0, line.length - last.length) + c[0] + ' ';
  }
  const toks = tokens(line); if (/\s$/.test(line) || !toks.length) return null;
  const last = toks.pop().toLowerCase();
  const wds = [...nextWords(S, toks).keys()].map(x => x.replace(/^@/, '')).filter(x => !/^[<A-Z]/.test(x) && x.toLowerCase().startsWith(last));
  const u = [...new Set(wds)];
  if (u.length !== 1) return null;
  return line.slice(0, line.length - line.trimStart().length) + toks.concat(u[0]).join(' ') + ' ';
}
function help(S, line) {
  if (S.kind === 'linux' || S.kind === 'win') return '';
  const toks = tokens(line), partial = !/\s$/.test(line) && toks.length ? toks.pop().toLowerCase() : null;
  const words = nextWords(S, toks);
  const rows = [...words.entries()].filter(([k]) => partial == null || k.replace(/^@/, '').toLowerCase().startsWith(partial));
  if (!rows.length) return '% Unrecognized command';
  if (partial != null) return rows.map(([k]) => k.replace(/^@/, '')).join('  ');
  return rows.map(([k, h]) => '  ' + (k.replace(/^@/, '') + ' '.repeat(28)).slice(0, 28) + h).join('\n');
}
function classify(line) {
  if (/^%(?!Info|Warning)|^\s*\^$|Error:|command failed|FAIL$|CERT-ERROR|EAP-FAILURE|not recognized|User rejected|Success rate is 0|100% packet loss|Not connected\.|timed out|4-Way Handshake failed|DEAD,/.test(line)) return 'err';
  if (/^%Warning|^%Info|Webauth Pending|IP Learn|Authenticating|Failed$|: Failed|\(Fail\)/.test(line)) return 'chg';
  if (/\[OK\]|successfully|User successfully authenticated|^OK$|Success rate is 100|CTRL-EVENT-CONNECTED|State: current UP|\bRun\b/.test(line)) return 'okk';
  if (/^\*?Dec 16|^déc\. 16|^(AP Name|MAC Address|Port|VLAN|ID|IN-USE|bssid \/|NAME|DEVICE)\s/.test(line)) return 'sys';
  return null;
}
function tabInfo(L, name) {
  const k = kindOf(L, name);
  if (k === 'wlc') { const bad = Object.values(L.clients).filter(c => c.ap && c.state !== 'Run' && c.state !== 'Webauth Pending').length; return { ok: !bad, label: W.aps(L).length + ' AP · ' + Object.values(L.clients).filter(c => c.ap).length + ' clients' + (bad ? ' · ' + bad + ' en échec' : '') }; }
  if (k === 'sw') { const p = L.sw['sw-btq01'].ports['Gi1/0/8']; return { ok: p.allowed === 'all' || p.allowed.includes(60), label: 'Gi1/0/8 trunk ' + (p.allowed === 'all' ? 'all' : W.vlist(p.allowed)) }; }
  const c = L.clients[k === 'linux' ? L.hosts[name].client : name];
  return { ok: c.state === 'Run', label: c.ap ? c.wlan + ' · ' + Math.round(c.rssi) + ' dBm · ' + c.state : 'non connecté' };
}

// ------------------------------------------------------------------ plan d'étage (viewBox 760×300)
const CH_HUE = (b, ch) => b === '24' ? ({ 1: 200, 6: 130, 11: 30 })[ch] || 300 : (ch * 37) % 360;
function drawTopo(svg, lab, L, sel, RT, esc) {
  esc = esc || esc0;
  const fl = (lab && lab.floor) || L.ui.floor || 'stade', F = W.FLOORS[fl], b = L.ui.band || '5';
  const sc = Math.min(600 / F.w, 250 / F.h), ox = 20, oy = 30, X = x => ox + x * sc, Y = y => oy + y * sc;
  let s = '<text x="20" y="18" class="wf-tt">' + esc(F.name) + ' · ' + W.BAND[b].label + ' · couverture à -67 dBm</text>';
  F.rooms.forEach(([x, y, w, h, n]) => { s += '<rect x="' + X(x) + '" y="' + Y(y) + '" width="' + w * sc + '" height="' + h * sc + '" class="wf-room"/><text x="' + (X(x) + 6) + '" y="' + (Y(y + h) - 6) + '" class="wf-rl">' + esc(n) + '</text>'; });
  const rad = W.radiosOf(L, b).filter(x => x.a.floor === fl);
  // Les cercles de couverture restent dans la zone du plan : ils ne recouvrent ni le titre ni la colonne des équipements.
  s += '<defs><clipPath id="wf-topoclip"><rect x="0" y="24" width="' + (ox + F.w * sc + 24) + '" height="276"/></clipPath></defs><g clip-path="url(#wf-topoclip)">';
  rad.forEach(x => {
    const d = Math.pow(10, (x.dbm + 67 - W.BAND[b].pl1) / (10 * F.n));
    s += '<circle cx="' + X(x.a.x) + '" cy="' + Y(x.a.y) + '" r="' + Math.max(4, d * sc) + '" class="wf-cov" style="--hue:' + CH_HUE(b, x.ch) + '"/>';
  });
  s += '</g>';
  const pairs = W.cciPairs(L, b, fl);
  pairs.forEach(([p, q, rs]) => { const A = L.aps[p], B = L.aps[q]; s += '<line x1="' + X(A.x) + '" y1="' + Y(A.y) + '" x2="' + X(B.x) + '" y2="' + Y(B.y) + '" class="wf-cci"/>' + (pairs.length > 5 ? '' : '<text x="' + (X(A.x) + X(B.x)) / 2 + '" y="' + ((Y(A.y) + Y(B.y)) / 2 - 4) + '" class="wf-ccit">CCI ' + Math.round(rs) + ' dBm</text>'); });
  if (pairs.length > 5) s += '<text x="20" y="292" class="wf-ccit" style="text-anchor:start">' + pairs.length + ' paires d\'AP en interférence co-canal</text>';
  Object.values(L.clients).filter(c => c.floor === fl).forEach(c => { s += '<circle cx="' + X(c.x) + '" cy="' + Y(c.y) + '" r="3" class="wf-cl ' + (c.state === 'Run' ? 'ok' : c.ap ? 'warn' : 'off') + '"><title>' + esc(c.name + ' · ' + c.state + (c.ap ? ' · ' + c.ap + ' ' + Math.round(c.rssi) + ' dBm' : '')) + '</title></circle>'; });
  W.aps(L).filter(a => a.floor === fl).forEach(a => {
    const x = rad.find(r => r.a === a);
    s += '<g class="wf-ap' + (x && x.cci.length ? ' bad' : '') + '"><rect x="' + (X(a.x) - 9) + '" y="' + (Y(a.y) - 9) + '" width="18" height="18" rx="5"/><circle cx="' + X(a.x) + '" cy="' + Y(a.y) + '" r="3"/><text x="' + X(a.x) + '" y="' + (Y(a.y) - 13) + '" class="wf-apn">' + esc(a.name) + '</text><text x="' + X(a.x) + '" y="' + (Y(a.y) + 21) + '" class="wf-aps">' + (x ? 'ch ' + x.ch + (x.width > 20 ? '/' + x.width : '') + ' · ' + x.dbm + ' dBm · ' + x.util + ' %' : 'radio coupée') + '</text></g>';
  });
  const R = Object.keys((lab && lab.routers) || {});
  const node = (n, x, y, kind) => '<g class="wf-node' + (sel === n ? ' sel' : '') + '" data-r="' + esc(n) + '" tabindex="0" role="button" aria-label="Terminal de ' + esc(n) + '"><rect x="' + (x - 34) + '" y="' + (y - 16) + '" width="68" height="32" rx="8" class="' + kind + '"/><text x="' + x + '" y="' + (y + 4) + '">' + esc(n) + '</text></g>';
  if (R.includes('wlc01')) s += '<text x="690" y="40" class="wf-rl" style="text-anchor:middle">Datacenter siège</text>' + node('wlc01', 690, 66, 'wlc');
  if (R.includes('sw-btq01')) s += node('sw-btq01', 690, 130, 'sw');
  R.filter(n => n !== 'wlc01' && n !== 'sw-btq01').forEach((n, i) => {
    const c = L.clients[L.hosts[n] && L.hosts[n].client || n];
    if (c && c.floor === fl) s += '<line x1="' + X(c.x) + '" y1="' + Y(c.y) + '" x2="' + X(c.x) + '" y2="' + (Y(c.y) + 22) + '" class="wf-lead"/>' + node(n, X(c.x), Y(c.y) + 38, 'host');
    else s += node(n, 690, 194 + i * 46, 'host');
  });
  svg.innerHTML = s;
}
const legend = '<span class="wf-lg cov">couverture -67 dBm (teinte = canal)</span><span class="wf-lg cci">interférence co-canal</span><span class="wf-lg ok">client Run</span><span class="wf-lg warn">client bloqué</span>';

// ------------------------------------------------------------------ adaptateur G.ENGINE
function replay(L, script) {
  for (const [name, text] of Object.entries(script)) { const S = session(L, name); String(text).split('\n').forEach(l => exec(S, l)); }
  return L;
}
W.replay = replay;
W.cli2 = { session, exec, prompt, complete, help, match, EXEC, CONFIG, SUB };
W.engine = G.ENGINE = {
  api: W,
  createLab: lab => W.createLab(lab),
  restore: (lab, snap) => W.restore(lab, snap),
  snapshot: L => W.snapshot(L),
  session, prompt, exec, complete, help, classify, tabInfo, drawTopo, legend,
  consoles: L => [{ id: 'wlc', label: 'wlc01 · Catalyst 9800', icon: 'globe', url: 'https://wlc01.aurora.local/webui/#/' + (L.ui.route || 'dashboard'), mount: (el, ctx) => W.mount(el, ctx) }],
};
})(typeof window !== 'undefined' ? window : globalThis);
