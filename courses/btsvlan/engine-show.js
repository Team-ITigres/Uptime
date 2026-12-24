/* Uptime — cours btsvlan : sorties « show » et ping de l'équipement. Tout est calculé à partir de l'état (L.D, L.links, L.c) ;
   les colonnes et les textes suivent IOS XE 17.12. Copie allégée du moteur du cours « l2 ». */
(function (G) {
'use strict';
const X = G.BVL;
if (!X || !X.IOS) throw new Error('btsvlan : engine-ios.js doit être chargé avant engine-show.js');
const { HW, ERRC, PK, bidMac, bidPrio, bwOf, cdpIf, cfgOf, clk, dstr, ev, fmtVlans, hash, hms, ifMac, ifSort, ip2n, isFiber, isMac, isSaved, l2, l3ifs, epInfo, lenOf, logical, longIf, macDot, macHex, n2ip, pad4, parseVlans, physOf, ping, portNum, rtUp, runPort, runText, sameNet, vfwd, vgraph, vlanOk, vname, adminUp } = X;
const { R, INV, INC, C_, SHOWS, ifArg } = X.IOS;
const SWO = S => R(S).kind === 'sw';
const ordIfs = d => Object.keys(d.ifs).sort(ifSort);
const physIfs = d => ordIfs(d).filter(n => !/^(Vl|Po|Lo)/.test(n) && !n.includes('.'));
const INCTXT = { ROOT: 'Root Inconsistent', PVID: 'Port VLAN ID Mismatch', TYPE: 'Port Type Inconsistent' };
const PROTO = { 'rapid-pvst': 'rstp', pvst: 'ieee' };
function ifState(L, dn, ifn) {
  // [statut court (show interfaces status), ligne « X is …, line protocol is … (…) »]
  const d = L.D[dn], i = d.ifs[ifn], c = L.c;
  if (ifn.startsWith('Vl')) { if (i.shut) return ['disabled', 'administratively down', 'down']; return c.svi[PK(dn, ifn)] ? ['connected', 'up', 'up'] : ['notconnect', 'up', 'down']; }
  if (ifn.startsWith('Po')) { const st = c.po[PK(dn, ifn)]; if (i.shut) return ['disabled', 'administratively down', 'down']; return st && st.up ? ['connected', 'up', 'up'] : ['notconnect', 'down', 'down']; }
  if (i.shut) return ['disabled', 'administratively down', 'down'];
  if (ifn.includes('.')) return ifState(L, dn, ifn.split('.')[0]); // une sous-interface suit l'état de son interface physique
  if (i.err) return ['err-disabled', 'down', 'down'];
  const P = c.P[PK(dn, ifn)]; if (!P || !P.up) return ['notconnect', 'down', 'down'];
  if (P.lacp === 's') return ['suspended', 'up', 'down'];
  if (d.kind === 'sw') { const o = c.O[PK(dn, logical(L, dn, ifn))]; if (o && o.mode === 'access' && !vlanOk(d, i.acc)) return ['inactive', 'up', 'up']; }
  return ['connected', 'up', 'up'];
}
const media = (d, ifn, P) => ifn.startsWith('Po') ? 'N/A' : isFiber(d, ifn) ? (P ? 'SFP-1000BaseSX' : 'Not Present') : '10/100/1000BaseTX';
function showVersion(S) {
  const d = R(S), L = S.L;
  if (d.kind === 'rt') return ['Cisco IOS XE Software, Version 17.12.04', 'Cisco IOS Software [Dublin], c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc3)', 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', 'Compiled Tue 03-Sep-24 19:31 by mcpre', '', 'ROM: 17.3(8r)', '', `${d.host} uptime is 2 days, 4 hours, 12 minutes`, 'Uptime for this control processor is 2 days, 4 hours, 12 minutes', 'System returned to ROM by Reload Command', 'System image file is "bootflash:c8000be-universalk9.17.12.04.SPA.bin"', 'Last reload reason: Reload Command', '', `cisco ${d.model} (1RU) processor with 3758592K/6147K bytes of memory.`, `Processor board ID ${HW[d.name].sn}`, '4 Gigabit Ethernet interfaces', '32768K bytes of non-volatile configuration memory.', '8388608K bytes of physical memory.', '', 'Configuration register is 0x2102'].join('\n');
  const lite = /9200/.test(d.model), img = lite ? 'CAT9K_LITE_IOSXE' : 'CAT9K_IOSXE', hw = HW[d.name];
  const nGi = hw.ports.length;
  return ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], Catalyst L3 Switch Software (${img}), Version 17.12.4, RELEASE SOFTWARE (fc3)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', 'Compiled Tue 03-Sep-24 19:31 by mcpre', '', '', 'ROM: IOS-XE ROMMON', 'BOOTLDR: System Bootstrap, Version 17.12.1r, RELEASE SOFTWARE (P)', '',
    `${d.host} uptime is 2 days, 4 hours, 12 minutes`, 'Uptime for this control processor is 2 days, 4 hours, 12 minutes', 'System returned to ROM by Reload Command', 'System image file is "flash:packages.conf"', 'Last reload reason: Reload Command', '', '',
    'Technology Package License Information: ', '', '------------------------------------------------------------------------------', 'Technology-package                                     Technology-package', 'Current                        Type                       Next reboot  ', '------------------------------------------------------------------------------', `${hw.lic.padEnd(22)}Smart License                  ${hw.lic}`, `${(hw.lic.replace('network', 'dna')).padEnd(22)}Subscription Smart License     ${hw.lic.replace('network', 'dna')}`, '', '',
    `cisco ${d.model} (${lite ? 'ARM64' : 'X86'}) processor with ${lite ? '1048576K/6147K' : '1333273K/6147K'} bytes of memory.`, `Processor board ID ${hw.sn}`, `${nGi} Gigabit Ethernet interfaces`, '2048K bytes of non-volatile configuration memory.', '', `Base Ethernet MAC Address          : ${macHex(d.mac).match(/../g).join(':')}`, `Model Number                       : ${d.model}`, `System Serial Number               : ${hw.sn}`, '',
    'Switch Ports Model              SW Version        SW Image              Mode   ', '------ ----- -----              ----------        ----------            ----   ', `*    1 ${String(hw.ports.length + 1).padEnd(5)} ${d.model.padEnd(18)} 17.12.04          ${img.padEnd(21)} INSTALL`, '', 'Configuration register is 0x102'].join('\n');
}
function vlanPorts(L, d, v) {
  const out = [];
  for (const ifn of ordIfs(d)) {
    if (/^(Vl|Lo)/.test(ifn)) continue; const i = d.ifs[ifn]; if (!i.sw) continue;
    if (!ifn.startsWith('Po') && i.cg && L.c.P[PK(d.name, ifn)] && L.c.P[PK(d.name, ifn)].lacp === 'P') continue;
    if (ifn.startsWith('Po') && !L.c.po[PK(d.name, ifn)]) continue;
    const o = L.c.O[PK(d.name, ifn)]; if (o && o.up && o.mode === 'trunk') continue;
    if (i.acc === v) out.push(ifn);
  }
  return out;
}
function showVlan(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  let ids = Object.keys(d.vlans).map(Number).sort((x, y) => x - y);
  const w = (a[0] || '').toLowerCase();
  if (w && 'id'.startsWith(w)) { const l = parseVlans(a[1]); if (!l) return a[1] ? INV : INC; ids = ids.filter(v => l.includes(v)); if (!ids.length) return `VLAN id ${a[1]} not found in current VLAN database`; }
  else if (w && 'summary'.startsWith(w)) { const n = ids.length; return `Number of existing VLANs                  : ${n}\nNumber of existing VTP VLANs              : ${ids.filter(v => v < 1006).length}\nNumber of existing extended VLANS         : ${ids.filter(v => v >= 1006).length}\n`; }
  const o = ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'];
  for (const v of ids) {
    const x = d.vlans[v], st = x.unsup ? 'act/unsup' : x.suspended ? 'suspended' : 'active';
    const ps = x.unsup ? [] : vlanPorts(L, d, v); const rows = []; for (let k = 0; k < ps.length; k += 4) rows.push(ps.slice(k, k + 4).join(', '));
    o.push(`${String(v).padEnd(4)} ${x.name.slice(0, 32).padEnd(32)} ${st.padEnd(9)} ${rows[0] || ''}`.trimEnd()); for (const r of rows.slice(1)) o.push(' '.repeat(48) + r);
  }
  if (!w || 'id'.startsWith(w)) {
    o.push('', 'VLAN Type  SAID       MTU   Parent RingNo BridgeNo Stp  BrdgMode Trans1 Trans2', '---- ----- ---------- ----- ------ ------ -------- ---- -------- ------ ------');
    for (const v of ids) { const t = v === 1002 || v === 1004 ? 'fddi ' : v === 1003 ? 'tr   ' : v === 1005 ? 'tbrf ' : 'enet '; o.push(`${String(v).padEnd(4)} ${t} ${String(100000 + v).padEnd(10)} 1500  -      -      -        ${v === 1004 || v === 1005 ? (v === 1004 ? 'ieee' : 'ibm ') : '-   '} -        0      0   `); }
    o.push('', 'Remote SPAN VLANs', '------------------------------------------------------------------------------', '', '', 'Primary Secondary Type              Ports', '------- --------- ----------------- ------------------------------------------');
  }
  return o.join('\n');
}
function showIfStatus(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const errOnly = a[0] && 'err-disabled'.startsWith(a[0].toLowerCase());
  if (errOnly) {
    const o = ['', 'Port         Name               Status       Reason               Err-disabled Vlans'];
    for (const ifn of physIfs(d)) { const i = d.ifs[ifn]; if (i.err) o.push(`${ifn.padEnd(12)} ${i.desc.slice(0, 18).padEnd(18)} err-disabled ${i.err}`); }
    return o.join('\n');
  }
  const o = ['', 'Port         Name               Status       Vlan       Duplex  Speed Type'];
  for (const ifn of ordIfs(d).filter(n => !/^(Vl|Lo)/.test(n))) {
    const i = d.ifs[ifn]; if (ifn.startsWith('Po') && !L.c.po[PK(d.name, ifn)]) continue;
    const [st] = ifState(L, d.name, ifn); const P = L.c.P[PK(d.name, ifn)];
    const o2 = L.c.O[PK(d.name, logical(L, d.name, ifn))]; const vl = !i.sw ? 'routed' : o2 && o2.up && o2.mode === 'trunk' ? 'trunk' : String(i.acc);
    const up = st === 'connected' || st === 'inactive'; const sp = ifn.startsWith('Po') ? (bwOf(L, d.name, ifn) >= 10000 ? (bwOf(L, d.name, ifn) / 1000) + 'G' : bwOf(L, d.name, ifn) + '') : '1000';
    o.push(`${ifn.padEnd(12)} ${i.desc.slice(0, 18).padEnd(18)} ${st.padEnd(12)} ${vl.padEnd(10)} ${(up ? (isFiber(d, ifn) || ifn.startsWith('Po') ? '  full' : 'a-full') : '  auto').padStart(6)} ${(up ? (isFiber(d, ifn) ? sp : 'a-' + sp) : 'auto').padStart(6)} ${media(d, ifn, P)}`);
  }
  return o.join('\n');
}
function trunkPorts(L, d) { return ordIfs(d).filter(n => !/^(Vl|Lo)/.test(n)).filter(n => { const o = L.c.O[PK(d.name, n)]; return o && o.up && o.mode === 'trunk'; }); }
function showTrunk(S) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const ts = trunkPorts(L, d); if (!ts.length) return '';
  const o = ['', 'Port        Mode             Encapsulation  Status        Native vlan'];
  for (const p of ts) { const i = cfgOf(d, p); o.push(`${p.padEnd(11)} ${(i.mode === 'trunk' ? 'on' : i.mode).padEnd(16)} 802.1q         trunking      ${i.native}`); }
  o.push('', 'Port        Vlans allowed on trunk'); for (const p of ts) o.push(`${p.padEnd(11)} ${cfgOf(d, p).allowed ? fmtVlans(cfgOf(d, p).allowed) : '1-4094'}`);
  o.push('', 'Port        Vlans allowed and active in management domain'); for (const p of ts) o.push(`${p.padEnd(11)} ${L.c.V[PK(d.name, p)].vl.length ? fmtVlans(L.c.V[PK(d.name, p)].vl) : 'none'}`);
  o.push('', 'Port        Vlans in spanning tree forwarding state and not pruned'); for (const p of ts) { const f = L.c.V[PK(d.name, p)].vl.filter(v => vfwd(L, d.name, p, v)); o.push(`${p.padEnd(11)} ${f.length ? fmtVlans(f) : 'none'}`); }
  return o.join('\n');
}
function showSwitchport(S, ifn) {
  const d = R(S), L = S.L, i = d.ifs[ifn]; if (!i || !i.sw || ifn.startsWith('Vl')) return `Name: ${ifn}\nSwitchport: Disabled`;
  const o2 = L.c.O[PK(d.name, logical(L, d.name, ifn))]; const op = !o2 || !o2.up ? 'down' : o2.mode === 'trunk' ? 'trunk' : 'static access';
  const adm = i.mode === 'access' ? 'static access' : i.mode === 'trunk' ? 'trunk' : 'dynamic ' + i.mode;
  const accTxt = `${i.acc} (${vlanOk(d, i.acc) ? vname(d, i.acc) : 'Inactive'})`;
  return [`Name: ${ifn}`, 'Switchport: Enabled', `Administrative Mode: ${adm}`, `Operational Mode: ${op}${o2 && o2.up && o2.mode === 'trunk' && ifn.startsWith('Po') ? ' (member of bundle Po' + ifn.slice(2) + ')' : ''}`, 'Administrative Trunking Encapsulation: dot1q', `Operational Trunking Encapsulation: ${op === 'trunk' ? 'dot1q' : 'native'}`, `Negotiation of Trunking: ${i.mode === 'access' || i.nonego ? 'Off' : 'On'}`, `Access Mode VLAN: ${accTxt}`, `Trunking Native Mode VLAN: ${i.native} (${vname(d, i.native) || 'Inactive'})`, 'Administrative Native VLAN tagging: enabled', 'Voice VLAN: none',
    'Administrative private-vlan host-association: none ', 'Administrative private-vlan mapping: none ', 'Administrative private-vlan trunk native VLAN: none', 'Administrative private-vlan trunk Native VLAN tagging: enabled', 'Administrative private-vlan trunk encapsulation: dot1q', 'Administrative private-vlan trunk normal VLANs: none', 'Administrative private-vlan trunk associations: none', 'Administrative private-vlan trunk mappings: none', 'Operational private-vlan: none',
    `Trunking VLANs Enabled: ${i.allowed ? fmtVlans(i.allowed) : 'ALL'}`, 'Pruning VLANs Enabled: 2-1001', 'Capture Mode Disabled', 'Capture VLANs Allowed: ALL', '', 'Protected: false', 'Unknown unicast blocked: disabled', 'Unknown multicast blocked: disabled', 'Appliance trust: none'].join('\n');
}
function inStorm(L, dn, ifn) { return Object.values(L.c.storm).some(s => s.ports.some(([x, p]) => x === dn && (p === ifn || physOf(L, x, p).includes(ifn)))); }
function showIfs(S, a) {
  const d = R(S), L = S.L; const w = (a[a.length - 1] || '').toLowerCase();
  if (!a.length) return physIfs(d).filter(n => (ifState(L, d.name, n)[0] === 'connected')).map(n => ifDetail(S, n)).join('\n');
  if (w && 'switchport'.startsWith(w) && a.length > 1) { if (d.kind !== 'sw') return INV; const ifn = ifArg(a.slice(0, -1)); if (!ifn || !d.ifs[ifn]) return INV; return showSwitchport(S, ifn); }
  if (w && 'trunk'.startsWith(w) && a.length > 1) { const ifn = ifArg(a.slice(0, -1)); if (!ifn || !d.ifs[ifn]) return INV; return showTrunk(S).split('\n').filter(l => !/^\S/.test(l) || l.startsWith(ifn + ' ') || /^Port/.test(l)).join('\n'); }
  if (w && 'counters'.startsWith(w)) { if (d.kind !== 'sw') return INV; return ifCounters(S); }
  const ifn = ifArg(a); if (!ifn || !d.ifs[ifn]) return INV;
  return ifDetail(S, ifn);
}
function ifCounters(S) {
  const d = R(S), L = S.L; const o = ['', 'Port              InOctets    InUcastPkts    InMcastPkts    InBcastPkts '];
  for (const ifn of physIfs(d)) { const up = ifState(L, d.name, ifn)[0] === 'connected'; const h = hash(d.name + ifn); const st = inStorm(L, d.name, ifn); o.push(`${ifn.padEnd(14)} ${String(up ? (st ? 98234116720 : 41000000 + h % 9e8) : 0).padStart(12)} ${String(up ? 180000 + h % 9e5 : 0).padStart(14)} ${String(up ? 14000 + h % 9000 : 0).padStart(14)} ${String(up ? (st ? 1532876221 : 2000 + h % 30000) : 0).padStart(14)}`); }
  return o.join('\n');
}
function ifDetail(S, ifn) {
  const d = R(S), L = S.L, i = d.ifs[ifn]; const [st, l1, l2] = ifState(L, d.name, ifn);
  const why = { connected: 'connected', notconnect: 'notconnect', disabled: 'disabled', 'err-disabled': 'err-disabled', suspended: 'suspended', inactive: 'connected' }[st];
  const storm = inStorm(L, d.name, ifn), up = l2 === 'up', h = hash(d.name + ifn);
  const hwTxt = ifn.startsWith('Vl') ? 'Ethernet SVI' : ifn.startsWith('Po') ? 'EtherChannel' : 'Gigabit Ethernet';
  const bw = ifn.startsWith('Vl') ? 1000000 : bwOf(L, d.name, ifn.split('.')[0]) * 1000;
  const rate = storm ? [812734000, 1587372] : up ? [18000 + h % 60000, 12 + h % 40] : [0, 0];
  const o = [`${longIf(ifn)} is ${l1}, line protocol is ${l2}${d.kind === 'sw' && !ifn.startsWith('Vl') ? ` (${why})` : ''} `, `  Hardware is ${hwTxt}, address is ${ifMac(d, ifn)} (bia ${ifMac(d, ifn)})`];
  if (i.desc) o.push('  Description: ' + i.desc);
  if (i.ip != null) o.push(`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`);
  o.push(`  MTU 1500 bytes, BW ${bw} Kbit/sec, DLY 10 usec, `, `     reliability 255/255, txload ${storm ? 255 : 1}/255, rxload ${storm ? 255 : 1}/255`);
  if (i.encap) o.push(`  Encapsulation 802.1Q Virtual LAN, Vlan ID  ${i.encap.v}.`); else o.push('  Encapsulation ARPA, loopback not set');
  if (!ifn.includes('.')) { o.push('  Keepalive set (10 sec)'); if (!ifn.startsWith('Vl')) o.push(up ? `  Full-duplex, 1000Mb/s, media type is ${media(d, ifn, true)}` : '  Auto-duplex, Auto-speed, media type is ' + media(d, ifn, L.c.P[PK(d.name, ifn)])); }
  if (ifn.startsWith('Po')) { const stp = L.c.po[PK(d.name, ifn)]; const mem = stp ? Object.keys(stp.mem).filter(m => stp.mem[m] === 'P') : []; o.push(`    Members in this channel: ${mem.join(' ')} `); }
  o.push('  ARP type: ARPA, ARP Timeout 04:00:00', `  Last input ${up ? '00:00:00' : 'never'}, output ${up ? '00:00:00' : 'never'}, output hang never`, '  Last clearing of "show interface" counters never', `  Input queue: ${storm ? '75/2000/1489202/0' : '0/2000/0/0'} (size/max/drops/flushes); Total output drops: ${storm ? 921455870 : 0}`, '  Queueing strategy: fifo', '  Output queue: 0/40 (size/max)',
    `  5 minute input rate ${rate[0]} bits/sec, ${rate[1]} packets/sec`, `  5 minute output rate ${storm ? rate[0] : Math.round(rate[0] * 1.7)} bits/sec, ${storm ? rate[1] : Math.round(rate[1] * 1.5)} packets/sec`,
    `     ${up ? 1847422 + h % 9e6 : 0} packets input, ${up ? 512338104 + h % 9e8 : 0} bytes, 0 no buffer`, `     Received ${storm ? 4826253010 : up ? 30212 + h % 9000 : 0} broadcasts (${storm ? 1206563 : up ? 14532 + h % 900 : 0} multicasts)`, '     0 runts, 0 giants, 0 throttles ', '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored', `     0 watchdog, ${up ? 14532 + h % 900 : 0} multicast, 0 pause input`, '     0 input packets with dribble condition detected',
    `     ${up ? 3210983 + h % 9e6 : 0} packets output, ${up ? 1938456200 + h % 9e8 : 0} bytes, 0 underruns`, `     Output ${storm ? 4826251996 : up ? 186 + h % 400 : 0} broadcasts (0 multicasts)`, '     0 output errors, 0 collisions, 1 interface resets', '     0 unknown protocol drops', '     0 babbles, 0 late collision, 0 deferred', '     0 lost carrier, 0 no carrier, 0 pause output', '     0 output buffer failures, 0 output buffers swapped out');
  return o.join('\n');
}
function showIpBrief(S) {
  const d = R(S), L = S.L; const o = ['Interface              IP-Address      OK? Method Status                Protocol'];
  const list = d.kind === 'sw' ? [...ordIfs(d).filter(n => n.startsWith('Vl')), 'Gi0/0', ...ordIfs(d).filter(n => !/^(Vl|Lo)/.test(n) && !(n.startsWith('Po') && !L.c.po[PK(d.name, n)]))] : ordIfs(d);
  for (const ifn of list) {
    if (ifn === 'Gi0/0') { o.push('GigabitEthernet0/0     unassigned      YES unset  administratively down down    '); continue; }
    const i = d.ifs[ifn]; let l1, l2;
    if (d.kind === 'rt') { const up = rtUp(L, d.name, ifn); l1 = i.shut || d.ifs[ifn.split('.')[0]].shut ? 'administratively down' : up ? 'up' : 'down'; l2 = up ? 'up' : 'down'; }
    else { const s = ifState(L, d.name, ifn); l1 = s[1]; l2 = s[2]; }
    o.push(`${longIf(ifn).padEnd(22)} ${(i.ip != null ? n2ip(i.ip) : 'unassigned').padEnd(15)} YES ${(i.ip != null ? 'manual' : 'unset ').padEnd(6)} ${l1.padEnd(21)} ${l2.padEnd(8)}`);
  }
  return o.join('\n');
}
const ROUTE_CODES = 'Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP\n       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area \n       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2\n       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP\n       n - NAT, Ni - NAT inside, No - NAT outside, Nd - NAT DIA\n       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2\n       ia - IS-IS inter area, * - candidate default, U - per-user static route\n       H - NHRP, G - NHRP registered, g - NHRP registration summary\n       o - ODR, P - periodic downloaded static route, l - LISP\n       a - application route\n       + - replicated route, % - next hop override, p - overrides from PfR\n       & - replicated local route overrides by connected\n';
function showRoute(S) {
  const d = R(S), L = S.L;
  if (d.kind === 'sw' && !d.routing) return `Default gateway is ${d.dgw != null ? n2ip(d.dgw) : 'not set'}\n\nHost               Gateway           Last Use    Total Uses  Interface\nICMP redirect cache is empty`;
  const ifs = l3ifs(L, d.name); const rows = [];
  for (const x of ifs) { const net = (x.ip & x.mask) >>> 0; rows.push({ n: net, l: lenOf(x.mask), t: `C        ${n2ip(net)}/${lenOf(x.mask)} is directly connected, ${longIf(x.ifn)}` }); rows.push({ n: x.ip, l: 32, t: `L        ${n2ip(x.ip)}/32 is directly connected, ${longIf(x.ifn)}` }); }
  const def = d.routes.find(r => r.mask === 0);
  for (const r of d.routes) { if (!ifs.some(x => sameNet(r.nh, x.ip, x.mask))) continue; rows.push({ n: r.net, l: lenOf(r.mask), t: `S${r.mask === 0 ? '*' : ' '}       ${n2ip(r.net)}/${lenOf(r.mask)} [1/0] via ${n2ip(r.nh)}` }); }
  rows.sort((a, b) => a.n - b.n || a.l - b.l);
  const top = rows.filter(r => r.l === 0).map(r => r.t.replace(/^S\*\s+/, 'S*    ')); const rest = rows.filter(r => r.l > 0);
  const o = [ROUTE_CODES, def && ifs.some(x => sameNet(def.nh, x.ip, x.mask)) ? `Gateway of last resort is ${n2ip(def.nh)} to network 0.0.0.0` : 'Gateway of last resort is not set', '', ...top];
  const byMaj = {}; for (const r of rest) (byMaj[r.n >>> 24] ||= []).push(r);
  for (const [maj, l] of Object.entries(byMaj)) { const masks = new Set(l.map(r => r.l)); o.push(`      ${maj}.0.0.0/8 is variably subnetted, ${l.length} subnets, ${masks.size} masks`); for (const r of l) o.push(r.t); }
  return o.join('\n');
}
function stpLine(L, d, lp, x, w) {
  const type = 'P2p' + (x.edge ? ' Edge' : '') + (x.inc ? ` *${x.inc}_Inc` : '');
  return `${lp.padEnd(w)} ${x.role} ${x.sts}${x.inc ? '*' : ' '}${String(x.cost).padEnd(9)} ${x.pid.replace(/^0+(\d)/, '$1').replace(/\.0+(\d)/, '.$1').padEnd(8)} ${type} `;
}
function pvstBlock(S, key, title) {
  const d = R(S), L = S.L, t = L.c.stp[d.name][key]; if (!t) return null;
  const sys = +key.slice(1), mine = bidPrio(t.bid), isRoot = t.root === t.bid;
  const rp = t.rp;
  const o = [title, `  Spanning tree enabled protocol ${PROTO[d.stp.mode]}`, `  Root ID    Priority    ${bidPrio(t.root)}`, `             Address     ${bidMac(t.root)}`];
  if (isRoot) o.push('             This bridge is the root');
  else o.push(`             Cost        ${t.cost}`, `             Port        ${portNum(d, rp)} (${longIf(rp)})`);
  o.push('             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '', `  Bridge ID  Priority    ${mine}  (priority ${mine - sys} sys-id-ext ${sys})`, `             Address     ${d.mac}`, '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '             Aging Time  300 sec', '');
  o.push('Interface           Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------');
  for (const lp of Object.keys(t.ports).sort(ifSort)) o.push(stpLine(L, d, lp, t.ports[lp], 19));
  return o.join('\n');
}
function showStp(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const trees = L.c.stp[d.name] || {}; const w = (a[0] || '').toLowerCase();
  const keys = Object.keys(trees).sort((x, y) => +x.slice(1) - +y.slice(1));
  const tname = k => 'VLAN' + pad4(k.slice(1));
  if (!w) { if (!keys.length) return 'No spanning tree instance exists.'; return keys.map(k => pvstBlock(S, k, '\n' + tname(k))).join('\n'); }
  if ('vlan'.startsWith(w)) {
    const l = parseVlans(a[1]); if (!l) return a[1] ? INV : INC;
    const ks = l.map(v => 'v' + v).filter(k => trees[k]); return ks.length ? ks.map(k => pvstBlock(S, k, '\n' + tname(k))).join('\n') : 'No spanning tree instance exists.';
  }
  if ('summary'.startsWith(w)) {
    const roots = keys.filter(k => trees[k].root === trees[k].bid).map(tname);
    const o = [`Switch is in ${d.stp.mode} mode`, `Root bridge for: ${roots.length ? roots.join(', ') : 'none'}`, 'Extended system ID                      is enabled', `Portfast Default                        is ${d.stp.pfDef ? 'enabled' : 'disabled'}`, `Portfast Edge BPDU Guard Default        is ${d.stp.bgDef ? 'enabled' : 'disabled'}`, `Portfast Edge BPDU Filter Default       is ${d.stp.bfDef ? 'enabled' : 'disabled'}`, `Loopguard Default                       is ${d.stp.lgDef ? 'enabled' : 'disabled'}`, `PVST Simulation Default                 is enabled but inactive in ${d.stp.mode} mode`, `Bridge Assurance                        is enabled but inactive in ${d.stp.mode} mode`, 'EtherChannel misconfig guard            is enabled', `Configured Pathcost method used is ${d.stp.pcm}`, 'UplinkFast                              is disabled', 'BackboneFast                            is disabled', '', 'Name                   Blocking Listening Learning Forwarding STP Active', '---------------------- -------- --------- -------- ---------- ----------'];
    let T = [0, 0, 0, 0, 0];
    for (const k of keys) { const ps = Object.values(trees[k].ports); const b = ps.filter(x => x.sts === 'BLK' || x.sts === 'BKN').length, li = ps.filter(x => x.sts === 'LIS').length, le = ps.filter(x => x.sts === 'LRN').length, f = ps.filter(x => x.sts === 'FWD').length; T = [T[0] + b, T[1] + li, T[2] + le, T[3] + f, T[4] + ps.length]; o.push(`${tname(k).padEnd(22)} ${String(b).padStart(8)} ${String(li).padStart(9)} ${String(le).padStart(8)} ${String(f).padStart(10)} ${String(ps.length).padStart(10)}`); }
    o.push('---------------------- -------- --------- -------- ---------- ----------', `${(keys.length + ' vlans').padEnd(22)} ${String(T[0]).padStart(8)} ${String(T[1]).padStart(9)} ${String(T[2]).padStart(8)} ${String(T[3]).padStart(10)} ${String(T[4]).padStart(10)}`);
    return o.join('\n');
  }
  if ('root'.startsWith(w)) {
    const o = ['', '                                        Root    Hello Max Fwd', `Vlan                   Root ID          Cost    Time  Age Dly  Root Port`, '---------------- -------------------- --------- ----- --- ---  ------------'];
    for (const k of keys) { const t = trees[k]; o.push(`${tname(k).padEnd(16)} ${(bidPrio(t.root) + ' ' + bidMac(t.root)).padEnd(20)} ${String(t.cost).padStart(9)} ${'2'.padStart(5)} ${'20'.padStart(3)} ${'15'.padStart(3)}  ${t.rp ? t.rp.padEnd(16) : ''}`); }
    return o.join('\n');
  }
  if ('blockedports'.startsWith(w) && w.length > 1) {
    const o = ['', 'Name                 Blocked Interfaces List', '-------------------- ------------------------------------']; let n = 0;
    for (const k of keys) { const b = Object.keys(trees[k].ports).filter(lp => ['BLK', 'BKN'].includes(trees[k].ports[lp].sts)).sort(ifSort); if (b.length) { n += b.length; o.push(`${tname(k).padEnd(20)} ${b.join(', ')}`); } }
    o.push('', `Number of blocked ports (segments) in the system : ${n}`); return o.join('\n');
  }
  if ('inconsistentports'.startsWith(w)) {
    const o = ['', 'Name                 Interface                Inconsistency', '-------------------- ------------------------ ------------------']; let n = 0;
    for (const k of keys) for (const lp of Object.keys(trees[k].ports).sort(ifSort)) { const x = trees[k].ports[lp]; if (x.inc) { n++; o.push(`${tname(k).padEnd(20)} ${longIf(lp).padEnd(24)} ${INCTXT[x.inc]}`); } }
    o.push('', `Number of inconsistent ports (segments) in the system : ${n}`); return o.join('\n');
  }
  if ('interface'.startsWith(w)) {
    const ifn = ifArg(a.slice(1).filter(x => !/^det/i.test(x))); if (!ifn || !d.ifs[ifn]) return INV; const lp = logical(L, d.name, ifn);
    const rows = keys.filter(k => trees[k].ports[lp]); if (!rows.length) return 'no spanning tree info available for ' + longIf(ifn);
    const o = ['Vlan'.padEnd(19) + ' Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------'];
    for (const k of rows) o.push(stpLine(L, d, lp, trees[k].ports[lp], 19).replace(/^\S+\s*/, tname(k).padEnd(20)));
    return o.join('\n');
  }
  return INV;
}
function showEc(S) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const pos = Object.keys(L.c.po).filter(k => k.startsWith(d.name + '|')).map(k => k.split('|')[1]).sort(ifSort);
  const o = ['Flags:  D - down        P - bundled in port-channel', '        I - stand-alone s - suspended', '        H - Hot-standby (LACP only)', '        R - Layer3      S - Layer2', '        U - in use      f - failed to allocate aggregator', '', '        M - not in use, minimum links not met', '        u - unsuitable for bundling', '        w - waiting to be aggregated', '        d - default port', '', '        A - formed by Auto LAG', '', '', `Number of channel-groups in use: ${pos.length}`, `Number of aggregators:           ${pos.length}`, '', 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+-----------------------------------------------'];
  for (const po of pos) {
    const st = L.c.po[PK(d.name, po)], i = d.ifs[po]; const anyM = Object.keys(st.mem)[0]; const m = d.ifs[anyM].cg.mode;
    const proto = /active|passive/.test(m) ? 'LACP' : /desirable|auto/.test(m) ? 'PAgP' : '-';
    const fl = (i && !i.sw ? 'R' : 'S') + (st.up && !(i && i.shut) ? 'U' : 'D');
    const mem = Object.keys(st.mem).sort(ifSort).map(x => `${x}(${d.ifs[x].err ? 'D' : st.mem[x]})`);
    o.push(`${po.slice(2).padEnd(6)} ${(po + '(' + fl + ')').padEnd(13)}   ${proto.padEnd(11)} ${mem.map(x => x.padEnd(15)).join(' ')}`.trimEnd());
  }
  return o.join('\n');
}
function showLacpNb(S) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const o = ['Flags:  S - Device is requesting Slow LACPDUs ', '        F - Device is requesting Fast LACPDUs', '        A - Device is in Active mode       P - Device is in Passive mode     '];
  const groups = {}; for (const [ifn, i] of Object.entries(d.ifs)) if (i.cg && /active|passive/.test(i.cg.mode)) (groups[i.cg.id] ||= []).push(ifn);
  for (const [g, mem] of Object.entries(groups)) {
    o.push('', `Channel group ${g} neighbors`, '', '                  LACP port                        Admin  Oper   Port    Port', 'Port      Flags   Priority  Dev ID          Age    key    Key    Number  State');
    for (const ifn of mem.sort(ifSort)) { const P = L.c.P[PK(d.name, ifn)]; if (!P || !P.up) continue; const pd = L.D[P.peer.d]; const pi = pd.ifs && pd.ifs[P.peer.p]; if (!pi || !pi.cg || !/active|passive/.test(pi.cg.mode)) continue; o.push(`${ifn.padEnd(9)} ${('S' + (pi.cg.mode === 'active' ? 'A' : 'P')).padEnd(7)} 32768     ${pd.mac}  ${String(3 + hash(ifn) % 25).padStart(3)}s    0x0    0x${pi.cg.id.toString(16)}    0x${(0x100 + portNum(pd, P.peer.p)).toString(16).toUpperCase()}   ${pi.cg.mode === 'active' ? '0x3D' : '0x3C'}  `); }
  }
  return o.join('\n');
}
const CPU_MACS = ['0100.0ccc.cccc', '0100.0ccc.cccd', '0180.c200.0000', '0180.c200.0001', '0180.c200.0002', '0180.c200.0003', '0180.c200.000e', 'ffff.ffff.ffff'];
function showMac(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  let rows = (L.c.mac[d.name] || []).slice(); const t = a.map(x => x.toLowerCase()); let cpu = true;
  for (let k = 0; k < t.length; k++) {
    if ('dynamic'.startsWith(t[k]) && t[k].length > 1) { rows = rows.filter(r => r.type === 'DYNAMIC'); cpu = false; }
    else if ('static'.startsWith(t[k]) && t[k].length > 1) rows = rows.filter(r => r.type === 'STATIC');
    else if ('vlan'.startsWith(t[k])) { const v = +t[++k]; if (!v) return INC; rows = rows.filter(r => r.v === v); cpu = false; }
    else if ('interface'.startsWith(t[k])) { const ifn = ifArg(a.slice(k + 1, k + 3).filter(x => !/^\d+$/.test(x) || /\//.test(x)).slice(0, 1)) || ifArg(a.slice(k + 1)); if (!ifn) return INC; rows = rows.filter(r => r.port === ifn || physOf(L, d.name, r.port).includes(ifn)); cpu = false; k = t.length; }
    else if ('address'.startsWith(t[k])) { const m = a[++k]; if (!m || !isMac(m)) return m ? INV : INC; rows = rows.filter(r => r.mac === macDot(m)); cpu = false; }
    else if ('count'.startsWith(t[k])) { const by = {}; for (const r of rows) (by[r.v] ||= []).push(r); const o = []; for (const [v, l] of Object.entries(by)) o.push('', `Mac Entries for Vlan ${v}:`, '---------------------------', `Dynamic Address Count  : ${l.filter(r => r.type === 'DYNAMIC').length}`, `Static  Address Count  : ${l.filter(r => r.type === 'STATIC').length}`, `Total Mac Addresses    : ${l.length}`); o.push('', `Total Mac Address Space Available: ${32768 - rows.length - 7}`); return o.join('\n'); }
    else return INV;
  }
  const o = ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----'];
  if (cpu && !t.some(x => 'static'.startsWith(x) && x.length > 1)) for (const m of CPU_MACS) o.push(` All    ${m}    STATIC      CPU`);
  for (const r of rows) o.push(`${String(r.v).padStart(4)}    ${r.mac}    ${r.type.padEnd(11)} ${r.port}`);
  o.push(`Total Mac Addresses for this criterion: ${rows.length + (cpu ? CPU_MACS.length : 0)}`);
  return o.join('\n');
}
function showArp(S) {
  const d = R(S), L = S.L; if (d.kind === 'sw' && !l3ifs(L, d.name).length) return '';
  const o = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'];
  for (const x of l3ifs(L, d.name)) {
    o.push(`Internet  ${n2ip(x.ip).padEnd(16)}        -   ${ifMac(d, x.ifn)}  ARPA   ${longIf(x.ifn)}`);
    for (const n of Object.keys(vgraph(L, x.v))) { if (!/^[HVR]:/.test(n) || n === x.node) continue; const e = epInfo(L, n); if (!e || e.ip == null || !sameNet(e.ip, x.ip, x.mask)) continue; const ok = !!l2(L, x.v, x.node, n); o.push(`Internet  ${n2ip(e.ip).padEnd(16)} ${ok ? String(1 + hash(n) % 9).padStart(8) : '       0'}   ${ok ? e.mac : 'Incomplete    '}  ARPA   ${ok ? longIf(x.ifn) : ''}`); }
  }
  return o.join('\n');
}
function showErrRec(S) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const o = ['ErrDisable Reason            Timer Status', '-----------------            --------------'];
  for (const cz of ERRC) o.push(`${cz.padEnd(29)}${d.err.causes.includes(cz) ? 'Enabled' : 'Disabled'}`);
  o.push('', `Timer interval: ${d.err.interval} seconds`, '', 'Interfaces that will be enabled at the next timeout:', '', 'Interface       Errdisable reason       Time left(sec)', '---------       -----------------       --------------');
  for (const n of physIfs(d)) { const i = d.ifs[n]; if (i.err && d.err.causes.includes(i.err)) o.push(`${n.padEnd(16)}${i.err.padEnd(24)}${String(Math.max(0, Math.ceil(d.err.interval - (L.t - i.errAt)))).padStart(14)}`); }
  return o.join('\n');
}
function cdpNeighbors(L, dn) {
  const out = [];
  for (const l of L.links) for (const [me, peer] of [[l.a, l.b], [l.b, l.a]]) {
    if (me.d !== dn || !adminUp(L, me.d, me.p) || !adminUp(L, peer.d, peer.p)) continue; const pd = L.D[peer.d];
    if (pd.kind === 'sw' || pd.kind === 'rt') out.push({ local: me.p, d: peer.d, p: peer.p });
    if (pd.kind === 'dumb') for (const l2x of L.links) for (const [x, y] of [[l2x.a, l2x.b], [l2x.b, l2x.a]]) if (x.d === peer.d && (L.D[y.d].kind === 'sw' || L.D[y.d].kind === 'rt') && !(y.d === dn && y.p === me.p) && adminUp(L, y.d, y.p)) out.push({ local: me.p, d: y.d, p: y.p });
  }
  return out;
}
function showCdp(S, a) {
  const d = R(S), L = S.L; const nb = cdpNeighbors(L, d.name);
  if (a[0] && 'detail'.startsWith(a[0].toLowerCase())) return nb.map(n => { const pd = L.D[n.d]; const ip = l3ifs(L, n.d)[0]; return ['-------------------------', `Device ID: ${pd.host}`, 'Entry address(es): ', ip ? `  IP address: ${n2ip(ip.ip)}` : '', `Platform: cisco ${pd.model},  Capabilities: ${pd.kind === 'rt' ? 'Router Source-Route-Bridge Switch IGMP' : pd.l3 ? 'Router Switch IGMP' : 'Switch IGMP'} `, `Interface: ${longIf(n.local)},  Port ID (outgoing port): ${longIf(n.p)}`, `Holdtime : ${130 + hash(n.d + n.p) % 50} sec`, '', 'Version :', 'Cisco IOS Software [Dublin], Version 17.12.4, RELEASE SOFTWARE (fc3)', '', 'advertisement version: 2', ...(pd.kind === 'sw' ? [`Native VLAN: ${cfgOf(pd, n.p).native}`] : []), 'Duplex: full', ''].filter(x => x !== '').join('\n'); }).join('\n\n') + `\n\nTotal cdp entries displayed : ${nb.length}`;
  const o = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone, ', '                  D - Remote, C - CVTA, M - Two-port Mac Relay ', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID'];
  for (const n of nb) { const pd = L.D[n.d]; o.push(`${pd.host.padEnd(16)} ${cdpIf(n.local).padEnd(17)} ${String(130 + hash(n.d + n.p) % 50).padStart(7)}     ${(pd.kind === 'rt' ? 'R B S I' : pd.l3 ? 'R S I' : 'S I').padStart(10)}  ${pd.model.slice(0, 9).padEnd(9)} ${cdpIf(n.p)}`); }
  o.push('', `Total cdp entries displayed : ${nb.length}`); return o.join('\n');
}
function showLog(S) { const d = R(S); return ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', 'No Inactive Message Discriminator.', '', '', `    Console logging: level debugging, ${d.log.length} messages logged, xml disabled,`, '                     filtering disabled', '    Monitor logging: level debugging, 0 messages logged, xml disabled,', '                     filtering disabled', `    Buffer logging:  level debugging, ${d.log.length} messages logged, xml disabled,`, '                    filtering disabled', '    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    File logging: disabled', '    Persistent logging: disabled', '', 'No active filter modules.', '', `    Trap logging: level informational, ${d.log.length} message lines logged`, '', 'Log Buffer (4096 bytes):', '', ...d.log].join('\n'); }
function showCpu(S) {
  const d = R(S), L = S.L; const hot = Object.values(L.c.storm).some(s => s.ports.some(([x]) => x === d.name));
  const [a5, b5, m1, m5] = hot ? [99, 87, 97, 91] : [4, 1, 3, 3];
  return [`CPU utilization for five seconds: ${a5}%/${b5}%; one minute: ${m1}%; five minutes: ${m5}%`, ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process ', ...(hot ? [' 113    81247562   325168943        249 61.43% 59.88% 55.02%   0 ARP Input        ', ' 267    41126006    98126555        419 19.07% 18.11% 17.36%   0 IOSXE-RP Punt Se ', ' 548     9875520    12775122        773  6.12%  5.20%  4.97%   0 SISF Main Thread '] : [' 267      711232     3801266        187  1.27%  0.98%  0.91%   0 IOSXE-RP Punt Se ', ' 113      412331     2210978        186  0.79%  0.61%  0.58%   0 ARP Input        ']), '  93      301277     1981233        152  0.31%  0.27%  0.25%   0 Spanning Tree    ', ' 401      120044      712244        168  0.15%  0.12%  0.11%   0 CDP Protocol     '].join('\n');
}
function doPing(S, a) {
  const d = R(S), L = S.L; if (!a[0]) return INC;
  const dst = ip2n(a[0]); if (dst == null) return '% Unrecognized host or address, or protocol not running.\n';
  let src = null; const k = a.findIndex(x => 'source'.startsWith(x.toLowerCase()) && x.length > 1); if (k >= 0) { src = ifArg(a.slice(k + 1)); if (!src || !d.ifs[src]) return INV; }
  const r = ping(L, d.name, dst, src); const se = src && d.ifs[src] && d.ifs[src].ip != null ? n2ip(d.ifs[src].ip) : null;
  const first = !L.st.arp.includes(d.name + '>' + dst);
  if (r.ok && first) L.st.arp.push(d.name + '>' + dst);
  ev(L, 'ping', { d: d.name, dst: n2ip(dst), ok: !!r.ok, dg: X.degrade(L) });
  const hdr = ['Type escape sequence to abort.', `Sending 5, 100-byte ICMP Echos to ${n2ip(dst)}, timeout is 2 seconds:`, ...(se ? [`Packet sent with a source address of ${se} `] : [])];
  if (r.ok) return [...hdr, r.self ? '!!!!!' : first ? '.!!!!' : '!!!!!', `Success rate is ${r.self || !first ? 100 : 80} percent (${r.self || !first ? 5 : 4}/5), round-trip min/avg/max = 1/1/${r.self ? 1 : 2} ms`].join('\n');
  return [...hdr, '.....', 'Success rate is 0 percent (0/5)'].join('\n');
}

// ================================================================ configuration, comptes, SSH
function showRun(S, a) {
  const d = R(S), w = (a[0] || '').toLowerCase();
  if (w && 'interface'.startsWith(w)) { const ifn = ifArg(a.slice(1)); if (!ifn || !d.ifs[ifn]) return a[1] ? INV : INC; const b = runPort(d, ifn).join('\n'); return `Building configuration...\n\nCurrent configuration : ${b.length + 6} bytes\n!\n${b}\nend`; }
  if (w) return INV; const t = runText(S.L, S.rn);
  return `Building configuration...\n\nCurrent configuration : ${t.length} bytes\n!\n! Last configuration change at ${hms(S.L)} UTC ${dstr(S.L)}${S.user ? ' by ' + S.user : ''}\n!\n${t}`;
}
function showStart(S) { const s = R(S).startup; return s ? `Using ${s.txt.length} out of 2097152 bytes\n!\n${s.txt}` : 'startup-config is not present'; }
function showSsh(S) {
  const d = R(S), t = ['Authentication methods:publickey,keyboard-interactive,password', 'Authentication timeout: 120 secs; Authentication retries: 3', 'Minimum expected Diffie Hellman key size : 2048 bits'];
  return d.rsa ? [`SSH Enabled - version 2.0`, ...t, `IOS Keys in SECSH format(ssh-rsa, base64 encoded): ${d.host}.${d.dom}`, `Modulus Size : ${d.rsa} bits`].join('\n') : ['SSH Disabled - version 2.0', '%Please create RSA keys to enable SSH (and of atleast 2048 bits for SSH v2).', ...t].join('\n');
}
function showUsers(S) { const v = S.via === 'vty'; return ['    Line       User       Host(s)              Idle       Location', `${v ? ' ' : '*'}  0 con 0     ${(v ? '' : S.user || '').padEnd(10)} idle                 00:00:00   `, ...(v ? [`*  1 vty 0     ${String(S.user).padEnd(10)} idle                 00:00:00   ${S.from}`] : []), '', '  Interface    User               Mode         Idle     Peer Address'].join('\n'); }

SHOWS.push(
  C_('show running-config', (S, a) => showRun(S, a), { rest: 1, sub: [['interface', 'Show interface configuration']] }),
  C_('show startup-config', S => showStart(S)),
  C_('show version', S => showVersion(S)),
  C_('show clock', S => `*${hms(S.L)}.${String(S.L.seq * 37 % 1000).padStart(3, '0')} UTC ${dstr(S.L)}`),
  C_('show users', S => showUsers(S)),
  C_('show ip ssh', S => showSsh(S)),
  C_('show vlan', (S, a) => showVlan(S, a), { rest: 1, sw: 1, sub: [['brief', 'VTP all VLAN status in brief'], ['id', 'VTP VLAN status by VLAN id'], ['summary', 'VLAN summary information']] }),
  C_('show interfaces status', (S, a) => showIfStatus(S, a), { rest: 1, sub: [['err-disabled', 'Show interfaces in err-disabled state']] }),
  C_('show interfaces trunk', S => showTrunk(S)),
  C_('show interfaces description', S => ['Interface                      Status         Protocol Description', ...ordIfs(R(S)).filter(n => !(n.startsWith('Po') && !S.L.c.po[PK(S.rn, n)])).map(n => { const [, l1, l2x] = ifState(S.L, S.rn, n); return `${n.padEnd(30)} ${(l1 === 'administratively down' ? 'admin down' : l1).padEnd(14)} ${l2x.padEnd(8)} ${R(S).ifs[n].desc}`.trimEnd(); })].join('\n')),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1, ph: '<interface> [switchport | trunk]', sub: [['counters', 'Show interface counters']] }),
  C_('show ip interface brief', S => showIpBrief(S)),
  C_('show ip route', S => showRoute(S)),
  C_('show ip arp', S => showArp(S)), C_('show arp', S => showArp(S)),
  C_('show spanning-tree', (S, a) => showStp(S, a), { rest: 1, sub: [['blockedports', 'Show blocked ports'], ['inconsistentports', 'Show inconsistent ports'], ['interface', 'Spanning Tree interface status and configuration'], ['root', 'Status and configuration of the root bridge'], ['summary', 'Summary of port states'], ['vlan', 'VLAN Switch Spanning Trees']] }),
  C_('show etherchannel summary', S => showEc(S)), C_('show lacp neighbor', S => showLacpNb(S)),
  C_('show mac address-table', (S, a) => showMac(S, a), { rest: 1, sub: [['address', 'address keyword'], ['count', 'Count keyword'], ['dynamic', 'dynamic entry type'], ['interface', 'interface keyword'], ['static', 'static entry type'], ['vlan', 'VLAN keyword']] }),
  C_('show errdisable recovery', S => showErrRec(S)),
  C_('show cdp neighbors', (S, a) => showCdp(S, a), { rest: 1, sub: [['detail', 'Show detailed information']] }),
  C_('show logging', S => showLog(S)),
  C_('show processes cpu', S => showCpu(S), { rest: 1, sub: [['sorted', 'Sort the output']] }),
);
X.IOS.doPing = doPing; X.ifState = ifState; X.cdpNeighbors = cdpNeighbors;
})(typeof window !== 'undefined' ? window : globalThis);
