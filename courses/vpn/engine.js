/* Uptime — cours VPN IPsec : commandes d'exploitation IOS XE (show, debug, clear, ping, clock), PKI interactive
   (génération de clés RSA, crypto pki authenticate / enroll auprès du NDES d'Aurora), aide « ? », complétion Tab,
   coloration des sorties, topologie SVG et adaptateur officiel G.ENGINE. Le modèle et les modes de configuration
   sont dans sim.js (G.VPN). */
(function (G) {
'use strict';
const V = G.VPN;
const { ip2n, n2ip, bits, netOf, pad, hash, hex, iosDate, stamp, longIf, pIf, tok, dhName, espName, idShort, C_, INV, CMD, CA, DEFPROP, R_ } = V;

// ================================================================ show running-config
const acs = (ip, w) => w === 0xFFFFFFFF ? 'any' : w === 0 ? 'host ' + n2ip(ip) : n2ip(ip) + ' ' + n2ip(w);
const aclLine = e => `${e.act} ${e.proto} ${acs(e.s, e.sw)} ${acs(e.d, e.dw)}${e.port != null ? ' eq ' + e.port : ''}${e.log ? ' log' : ''}`;
function certHex(c) { const h = hex('der' + c.sn, 64).match(/.{8}/g).join(' '); return [`  certificate ${c.sn}`, '  ' + h, '  ' + hex('der2' + c.sn, 64).match(/.{8}/g).join(' '), '  	quit']; }
function showRun(S) {
  const r = R_(S), o = ['!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', 'service password-encryption', '!', 'hostname ' + r.host, '!', 'boot-start-marker', 'boot-end-marker', '!'];
  for (const [n, v] of Object.entries(r.vrf)) o.push('vrf definition ' + n, ...(v.af4 ? [' !', ' address-family ipv4', ' exit-address-family'] : []), '!');
  if (r.clk.tz) o.push(`clock timezone ${r.clk.tz.name} ${r.clk.tz.h} ${r.clk.tz.m}`);
  if (r.dom) o.push('ip domain name ' + r.dom);
  for (const [h, ip] of Object.entries(r.hosts)) o.push(`ip host ${h} ${n2ip(ip)}`);
  o.push('!');
  for (const [n, t] of Object.entries(r.tp)) {
    const ec = t.kp && r.keys[t.kp] && r.keys[t.kp].type === 'ec';
    o.push('crypto pki trustpoint ' + n, ...(t.url ? [' enrollment url ' + t.url] : []), ...(t.sn ? [] : [' serial-number none']), ...(t.ipa ? [] : [' ip-address none']), ...(t.subj ? [' subject-name ' + t.subj] : []), ...(t.san ? [' subject-alt-name ' + t.san] : []), ' revocation-check ' + t.rev, ...(t.kp ? [(ec ? ' eckeypair ' : ' rsakeypair ') + t.kp] : []), '!');
  }
  for (const [n, m] of Object.entries(r.cmapc)) for (const [q, l] of Object.entries(m)) o.push(`crypto pki certificate map ${n} ${q}`, ...l.map(x => ` ${x.f} ${x.op} ${x.v}`), '!');
  for (const [n, t] of Object.entries(r.tp)) if (t.ca) { o.push('crypto pki certificate chain ' + n, ...(t.cert ? certHex(t.cert) : []), ...certHex({ sn: CA.sn }).map(l => l.replace('certificate ', 'certificate ca ')), '!'); }
  for (const [k, v] of Object.entries(r.isa)) o.push('crypto isakmp policy ' + k, ...(v.enc ? [' encryption ' + (v.enc.startsWith('aes') ? 'aes ' + v.enc.split('-')[2] : v.enc)] : []), ...(v.hash ? [' hash ' + v.hash] : []), ...(v.auth ? [' authentication ' + v.auth] : []), ...(v.grp ? [' group ' + v.grp] : []), ...(v.life ? [' lifetime ' + v.life] : []), '!');
  for (const k of r.isk) o.push(`crypto isakmp key ${k.key} address ${n2ip(k.addr)}`);
  if (r.isk.length) o.push('!');
  for (const [n, p] of Object.entries(r.prop)) o.push('crypto ikev2 proposal ' + n, ...(p.enc.length ? [' encryption ' + p.enc.join(' ')] : []), ...(p.int.length ? [' integrity ' + p.int.join(' ')] : []), ...(p.prf.length ? [' prf ' + p.prf.join(' ')] : []), ...(p.grp.length ? [' group ' + p.grp.join(' ')] : []), '!');
  for (const [n, p] of Object.entries(r.pol)) o.push('crypto ikev2 policy ' + n, ...p.props.map(x => ' proposal ' + x), '!');
  for (const [n, k] of Object.entries(r.kr)) { o.push('crypto ikev2 keyring ' + n); for (const [pn, p] of Object.entries(k.peers)) o.push(' peer ' + pn, ...(p.addr != null ? ['  address ' + n2ip(p.addr) + (p.mask !== 0xFFFFFFFF ? ' ' + n2ip(p.mask) : '')] : []), ...(p.psk ? ['  pre-shared-key ' + p.psk] : []), ' !'); o.push('!'); }
  for (const [n, p] of Object.entries(r.prof)) o.push('crypto ikev2 profile ' + n, ...p.match.map(m => ' match identity remote address ' + n2ip(m.ip) + ' ' + n2ip(m.mask)), ...p.mfqdn.map(f => ' match identity remote fqdn ' + f), ...(p.idl ? [' identity local ' + (p.idl.t === 'fqdn' ? 'fqdn ' + p.idl.v : 'dn')] : []), ...p.authR.map(m => ' authentication remote ' + m), ...(p.authL ? [' authentication local ' + p.authL] : []), ...(p.mcert || []).map(x => ' match certificate ' + x), ...(p.kr ? [' keyring local ' + p.kr] : []), ...(p.tp ? [' pki trustpoint ' + p.tp] : []), ...(p.dpd ? [` dpd ${p.dpd.i} ${p.dpd.t} ${p.dpd.m}`] : []), ...(p.life ? [' lifetime ' + p.life] : []), '!');
  for (const [n, t] of Object.entries(r.tset)) o.push(`crypto ipsec transform-set ${n} ${t.enc}${t.int && t.int !== 'gcm' ? ' ' + t.int : ''}`, ' mode ' + t.mode, '!');
  if (r.ikeFrag) o.push('crypto ikev2 fragmentation mtu ' + r.ikeFrag);
  if (r.natKa) o.push('crypto ikev2 nat keepalive ' + r.natKa);
  if (r.saLife) o.push(...(r.saLife.lifeS ? ['crypto ipsec security-association lifetime seconds ' + r.saLife.lifeS] : []), ...(r.saLife.lifeK ? ['crypto ipsec security-association lifetime kilobytes ' + r.saLife.lifeK] : []), '!');
  for (const [n, p] of Object.entries(r.ipsp)) o.push('crypto ipsec profile ' + n, ...(p.lifeS ? [' set security-association lifetime seconds ' + p.lifeS] : []), ...(p.lifeK ? [' set security-association lifetime kilobytes ' + p.lifeK] : []), ...(p.tset ? [' set transform-set ' + p.tset] : []), ...(p.pfs ? [' set pfs ' + p.pfs] : []), ...(p.ikprof ? [' set ikev2-profile ' + p.ikprof] : []), '!');
  for (const [n, m] of Object.entries(r.cmap)) for (const [s, e] of Object.entries(m.ent)) o.push(`crypto map ${n} ${s} ipsec-isakmp`, ...(e.peer != null ? [' set peer ' + n2ip(e.peer)] : []), ...(e.tset ? [' set transform-set ' + e.tset] : []), ...(e.ikprof ? [' set ikev2-profile ' + e.ikprof] : []), ...(e.pfs ? [' set pfs ' + e.pfs] : []), ...(e.acl ? [' match address ' + e.acl] : []), '!');
  for (const i of Object.values(r.ifs).sort((a, b) => a.name.localeCompare(b.name))) {
    o.push('interface ' + longIf(i.name)); if (i.desc) o.push(' description ' + i.desc);
    if (i.vrf) o.push(' vrf forwarding ' + i.vrf);
    o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address');
    if (i.mtu) o.push(' ip mtu ' + i.mtu); if (i.aclIn) o.push(` ip access-group ${i.aclIn} in`); if (i.natIn) o.push(' ip nat inside'); if (i.natOut) o.push(' ip nat outside'); if (i.mss) o.push(' ip tcp adjust-mss ' + i.mss);
    if (i.tun.src) o.push(' tunnel source ' + longIf(i.tun.src)); if (i.tun.ipsec) o.push(' tunnel mode ipsec ipv4'); if (i.tun.dst != null) o.push(' tunnel destination ' + n2ip(i.tun.dst)); if (i.tun.vrf) o.push(' tunnel vrf ' + i.tun.vrf); if (i.tun.prot) o.push(' tunnel protection ipsec profile ' + i.tun.prot);
    if (i.cmap) o.push(' crypto map ' + i.cmap); if (i.shut) o.push(' shutdown'); o.push('!');
  }
  for (const n of r.nat) o.push(`ip nat inside source list ${n.acl} interface ${longIf(n.ifn)} overload`);
  for (const s of r.routes) o.push(`ip route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${n2ip(s.p)} ${n2ip(s.m)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + n2ip(s.nh) : ''}${(s.ad || 1) !== 1 ? ' ' + s.ad : ''}${s.track != null ? ' track ' + s.track : ''}`);
  o.push('!');
  for (const [id, x] of Object.entries(r.sla)) o.push('ip sla ' + id, ...(x.target != null ? [` icmp-echo ${n2ip(x.target)}${x.src ? ' source-interface ' + longIf(x.src) : ''}`, ...(x.freq !== 60 ? ['  frequency ' + x.freq] : [])] : []), ...(x.sched ? [`ip sla schedule ${id} life forever start-time now`] : []));
  for (const [id, t] of Object.entries(r.track)) o.push(`track ${id} ip sla ${t.sla} ${t.what}`, '!');
  for (const [n, a] of Object.entries(r.acl)) { o.push('ip access-list extended ' + n); for (const e of a.slice().sort((x, y) => x.seq - y.seq)) o.push(' ' + e.seq + ' ' + aclLine(e)); o.push('!'); }
  for (const ip of r.clk.ntp) o.push('ntp server ' + n2ip(ip));
  o.push('!', 'end');
  const body = o.join('\n');
  return `Building configuration...\n\nCurrent configuration : ${body.length + 1} bytes\n${body}`;
}

// ================================================================ interfaces et routage
function showIpBrief(S) { const r = R_(S); return ['Interface              IP-Address      OK? Method Status                Protocol', ...Object.values(r.ifs).sort((a, b) => a.name.localeCompare(b.name)).map(i => pad(longIf(i.name), 23) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + (i.ip != null ? 'YES manual ' : 'YES unset  ') + pad(i.shut ? 'administratively down' : 'up', 22) + pad(i.shut ? 'down' : (i.name.startsWith('Tu') ? (V.ifUp(S.L, r, i) ? 'up' : 'down') : 'up'), 8))].join('\n'); }
const ROUTE_CODES = `Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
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
       & - replicated local route overrides by connected`;
const classLen = p => { const o = p >>> 24; return o < 128 ? 8 : o < 192 ? 16 : 24; };
function showRoute(S, a) {
  let vrf = null; if (/^vrf$/i.test(a[0] || '')) { vrf = a[1]; if (!vrf || !R_(S).vrf[vrf]) return `% IP routing table ${vrf || ''} does not exist`; a = a.slice(2); }
  const rb = V.rib(S.L, R_(S), vrf).sort((x, y) => x.p - y.p || x.m - y.m); const def = rb.find(e => e.p === 0 && e.m === 0);
  if (a[0] && ip2n(a[0]) != null) { // show ip route A.B.C.D
    const all = V.lookupAll(S.L, R_(S), ip2n(a[0]), vrf); if (!all.length) return '% Network not in table';
    const e = all[0]; return [`Routing entry for ${n2ip(e.p)}/${bits(e.m)}`, `  Known via "${e.code === 'S' ? 'static' : 'connected'}", distance ${e.ad}, metric 0${e.code === 'S' ? '' : ' (connected, via interface)'}`, '  Routing Descriptor Blocks:', ...all.flatMap((x, k) => [`  ${k === 0 ? '* ' : '  '}${x.nh != null ? n2ip(x.nh) + (x.ifn && !x.auto ? ', via ' + longIf(x.ifn) : '') : 'directly connected, via ' + longIf(x.ifn)}`, '      Route metric is 0, traffic share count is 1'])].join('\n');
  }
  const o = [vrf ? `\nRouting Table: ${vrf}` : '', ROUTE_CODES, '', def ? `Gateway of last resort is ${def.nh != null ? n2ip(def.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''].filter((x, k) => k || x);
  const via = (e, withLen, lead) => `${lead}${e.code === 'S' && e.nh != null ? `[${e.ad}/0] via ${n2ip(e.nh)}${e.ifn && !e.auto ? ', ' + longIf(e.ifn) : ''}` : (e.code === 'S' && e.ad !== 1 ? `[${e.ad}/0] ` : '') + 'is directly connected, ' + longIf(e.ifn)}`;
  const groups = new Map(); const seq = [];
  for (const e of rb) { if (e.p === 0 && e.m === 0) { seq.push({ def: e }); continue; } const cl = classLen(e.p), k = netOf(e.p, V.len2mask(cl)) + '/' + cl; if (!groups.has(k)) { groups.set(k, []); seq.push({ k }); } groups.get(k).push(e); }
  const lines = (g, var_, indent, withLen) => { const out = []; let prev = null; for (const e of g) { const pfx = `${n2ip(e.p)}${withLen ? '/' + bits(e.m) : ''} `; if (prev && prev.p === e.p && prev.m === e.m) out.push(' '.repeat(indent + pfx.length) + via(e, withLen, '')); else out.push(pad(e.code === 'S' && e.p === 0 && e.m === 0 ? 'S*' : e.code, indent) + pfx + via(e, withLen, '')); prev = e; } return out; };
  for (const x of seq) {
    if (x.def) { const ds = rb.filter(e => e.p === 0 && e.m === 0); if (x.def === ds[0]) o.push(...lines(ds, false, 6, true)); continue; }
    const g = groups.get(x.k), [maj, cl] = x.k.split('/');
    if (g.every(e => bits(e.m) <= +cl)) { o.push(...lines(g, false, 6, true)); continue; }
    const masks = new Set(g.map(e => e.m)), var_ = masks.size > 1, nets = new Set(g.map(e => e.p + '/' + e.m)).size;
    o.push(`      ${n2ip(+maj)}/${var_ ? cl : bits(g[0].m)} is ${var_ ? 'variably subnetted' : 'subnetted'}, ${nets} subnet${nets > 1 ? 's' : ''}${var_ ? `, ${masks.size} masks` : ''}`, ...lines(g, var_, 9, var_));
  }
  return o.join('\n');
}
function showIfs(S, a) {
  const p = pIf(a); const r = R_(S); if (a.length && !p) return INV; const list = p ? [r.ifs[p.ifn]].filter(Boolean) : Object.values(r.ifs).sort((x, y) => x.name.localeCompare(y.name)); if (!list.length) return INV;
  return list.map(i => { const tu = i.name.startsWith('Tu'), lp = i.shut ? 'down' : tu ? (V.ifUp(S.L, r, i) ? 'up' : 'down') : 'up'; const mac = (hash(r.name + i.name) & 0xFFFFFF).toString(16).padStart(6, '0'); const src = r.ifs[i.tun.src];
    return [`${longIf(i.name)} is ${i.shut ? 'administratively down' : 'up'}, line protocol is ${lp} `, tu ? '  Hardware is Tunnel' : `  Hardware is vNIC, address is 5254.00${mac.slice(0, 2)}.${mac.slice(2)} (bia 5254.00${mac.slice(0, 2)}.${mac.slice(2)})`, ...(i.desc ? ['  Description: ' + i.desc] : []), ...(i.ip != null ? [`  Internet address is ${n2ip(i.ip)}/${bits(i.mask)}`] : []), tu ? `  MTU 9938 bytes, BW 100 Kbit/sec, DLY 50000 usec, ` : '  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec, ', '     reliability 255/255, txload 1/255, rxload 1/255',
      ...(tu ? [`  Encapsulation TUNNEL, loopback not set`, `  Keepalive not set`, `  Tunnel linestate evaluation ${lp}`, `  Tunnel source ${src && src.ip != null ? n2ip(src.ip) + ' (' + longIf(i.tun.src) + ')' : ''}, destination ${i.tun.dst != null ? n2ip(i.tun.dst) : ''}`, ...(i.tun.vrf ? [`   Tunnel Subblocks:`, `      src-track:`, `         Tunnel${i.name.slice(2)} source tracking subblock associated with ${longIf(i.tun.src || '')}`, `  Tunnel transport vrf "${i.tun.vrf}"`] : []), `  Tunnel protocol/transport ${i.tun.ipsec ? 'IPSEC/IP' : 'GRE/IP'}`, `  Tunnel TTL 255`, `  Tunnel transport MTU ${i.tun.ipsec ? 1438 : 1476} bytes`, ...(i.tun.prot ? [`  Tunnel protection via IPSec (profile "${i.tun.prot}")`] : [])] : ['  Encapsulation ARPA, loopback not set', '  Keepalive set (10 sec)', '  Full Duplex, 1000Mbps, link type is auto, media type is Virtual'])].join('\n'); }).join('\n');
}
function showIpIf(S, a) {
  const r = R_(S), p = pIf(a); if (a.length && !p) return INV; const list = p ? [r.ifs[p.ifn]].filter(Boolean) : Object.values(r.ifs).sort((x, y) => x.name.localeCompare(y.name)); if (!list.length) return INV;
  return list.map(i => { const tu = i.name.startsWith('Tu'), lp = i.shut ? 'down' : tu ? (V.ifUp(S.L, r, i) ? 'up' : 'down') : 'up';
    return [`${longIf(i.name)} is ${i.shut ? 'administratively down' : 'up'}, line protocol is ${lp}`, ...(i.ip != null ? [`  Internet address is ${n2ip(i.ip)}/${bits(i.mask)}`, `  Broadcast address is 255.255.255.255`, `  Address determined by non-volatile memory`, `  MTU is ${i.mtu || (tu ? (i.tun.ipsec ? 1438 : 1476) : 1500)} bytes`] : ['  Internet protocol processing disabled']), ...(i.vrf ? [`  VPN Routing/Forwarding "${i.vrf}"`] : []), '  Helper address is not set', '  Directed broadcast forwarding is disabled', '  Outgoing Common access list is not set ', '  Outgoing access list is not set', '  Inbound Common access list is not set ', `  Inbound  access list is ${i.aclIn || 'not set'}`, '  Proxy ARP is enabled', '  Local Proxy ARP is disabled', '  Security level is default', '  Split horizon is enabled', '  ICMP redirects are always sent', '  ICMP unreachables are always sent', '  ICMP mask replies are never sent', '  IP fast switching is enabled', '  IP Flow switching is disabled', '  IP CEF switching is enabled', `  IP Feature Fast switching turbo vector`, `  IP VPN Flow CEF switching turbo vector`, `  IP multicast fast switching is enabled`, `  Router Discovery is disabled`, `  IP output packet accounting is disabled`, `  IP access violation accounting is disabled`, `  TCP/IP header compression is disabled`, `  RTP/IP header compression is disabled`, `  Probe proxy name replies are disabled`, `  Policy routing is disabled`, `  Network address translation is ${i.natIn ? 'enabled, interface in domain inside' : i.natOut ? 'enabled, interface in domain outside' : 'disabled'}`, `  BGP Policy Mapping is disabled`, `  Input features: ${[i.aclIn ? 'Access List' : null, i.natOut || i.natIn ? 'NAT Inside' : null, i.cmap || (tu && i.tun.prot) ? 'IPSec input classification' : null].filter(Boolean).join(', ') || 'none'}`, `  Output features: ${[i.natOut ? 'NAT Outside' : null, i.cmap || (tu && i.tun.prot) ? 'IPSec output classification, IPSec: to crypto engine' : null, i.mss ? 'TCP Adjust MSS' : null].filter(Boolean).join(', ') || 'none'}`, ...(i.mss ? [`  TCP Adjust MSS is ${i.mss}`] : [])].join('\n'); }).join('\n');
}
function showVrf(S) { const r = R_(S), ks = Object.keys(r.vrf); if (!ks.length) return ''; return ['  Name                             Default RD            Protocols   Interfaces', ...ks.map(n => `  ${pad(n, 33)}${pad('<not set>', 22)}${pad(r.vrf[n].af4 ? 'ipv4' : '', 12)}${Object.values(r.ifs).filter(i => i.vrf === n).map(i => i.name).join(' ')}`)].join('\n'); }

// ================================================================ IKEv2 et IPsec
const mySas = S => S.L.c.sa.filter(s => (s.a === S.rn || s.b === S.rn) && !s.v1);
const spiOf = (sa, rn) => hash(sa.key + rn) & 0x7FFFFFFF;
const side = (sa, rn) => sa.a === rn ? { me: sa.pa, peer: sa.b, pp: sa.pb } : { me: sa.pb, peer: sa.a, pp: sa.pa };
const encTxt = e => { const m = /^aes-(cbc|gcm)-(\d+)$/.exec(e); return m ? `AES-${m[1].toUpperCase()}, keysize: ${m[2]}` : e.toUpperCase(); };
function showIkeSa(S, a) {
  const det = /^det/i.test(a[0] || ''); const o = [' IPv4 Crypto IKEv2  SA ', '']; let k = 1;
  for (const sa of mySas(S)) {
    const { me, peer, pp } = side(sa, S.rn), port = sa.nt ? 4500 : 500, L = S.L;
    const up = Math.floor((Date.now() - (L.st.t[sa.key] || Date.now())) / 1000), myAuth = sa.auth[S.rn], pAuth = sa.auth[peer];
    o.push('Tunnel-id Local                 Remote                fvrf/ivrf            Status ', `${pad(k++, 10)}${pad(n2ip(R_(S).ifs[me.lif].ip) + '/' + port, 22)}${pad(n2ip(V.pubOf(L, peer, pp.lif)) + '/' + port, 22)}${pad((me.vrf || 'none') + '/none', 21)}READY  `,
      `      Encr: ${encTxt(sa.ch.enc)}, PRF: ${sa.ch.prf.toUpperCase()}, Hash: ${sa.ch.int ? sa.ch.int.toUpperCase() : 'None'}, DH Grp:${sa.ch.grp}, Auth sign: ${myAuth}, Auth verify: ${pAuth}`, `      Life/Active Time: ${(R_(S).prof[me.prof] || {}).life || 86400}/${up} sec`);
    if (det) {
      const pf = R_(S).prof[me.prof] || {};
      o.push('      CE id: 1001, Session-id: 1', `      Local spi: ${hex('ls' + sa.key + S.rn, 16)}       Remote spi: ${hex('rs' + sa.key + S.rn, 16)}`, '      Status Description: Negotiation done', `      Local id: ${idShort(sa.ids[S.rn])}`, `      Remote id: ${idShort(sa.ids[peer])}`, `      Local req msg id:  2              Remote req msg id:  0         `, `      Local next msg id: 2              Remote next msg id: 0         `, '      Local req queued:  2              Remote req queued:  0         ', '      Local window:      5              Remote window:      5         ',
        `      DPD configured for ${pf.dpd ? pf.dpd.i : 0} seconds, retry ${pf.dpd ? pf.dpd.t : 0}`, R_(S).ikeFrag ? `      Fragmentation configured. MTU ${R_(S).ikeFrag}` : '      Fragmentation not  configured.', '      Dynamic Route Update: disabled', '      Extended Authentication not configured.', `      NAT-T is ${sa.nt ? 'detected  outside' : 'not detected  '}`, '      Cisco Trust Security SGT is disabled', `      Initiator of SA : ${sa.a === S.rn ? 'Yes' : 'No'}`, '      PEER TYPE: Other');
    }
    o.push('');
  }
  o.push('', ' IPv6 Crypto IKEv2  SA ', '');
  return o.join('\n');
}
const xform = t => `${espName(t.enc)} ${t.int && t.int !== 'gcm' ? t.int : ''}`.trim();
const pmtu = (t, nt) => V.plainMtu(t, nt);
// durée de vie d'une IPsec SA : profil IPsec, sinon valeur globale, sinon défaut IOS (3600 s / 4 608 000 Ko)
const life = (S, p) => { const r = R_(S), pp = p.kind !== 'cmap' ? r.ipsp[p.ipsp] || {} : {}, g = r.saLife || {}; return { s: pp.lifeS || g.lifeS || 3600, k: pp.lifeK || g.lifeK || 4608000 }; };
function showIpsecSa(S, a) {
  const detail = a.some(x => /^det/i.test(x)); a = a.filter(x => !/^det/i.test(x));
  const L = S.L, o = [], want = pIf(a.slice(/^int/i.test(a[0] || '') ? 1 : 0));
  for (const p of L.c.pol[S.rn]) {
    if (want && /^int/i.test(a[0] || '') && want.ifn !== p.ifn) continue;
    const me = n2ip(R_(S).ifs[p.lif].ip), saRaw = L.c.byPol[S.rn + '|' + p.ifn + '|' + (p.seq || '')], sa = saRaw && !saRaw.stale ? saRaw : null, stale = saRaw && saRaw.stale ? saRaw : null, cs = sa || stale;
    const c = cs ? ((L.st.cnt[cs.key] || {})[S.rn] || { enc: 0, dec: 0 }) : { enc: 0, dec: 0 };
    const t = p.ts[0] || { s: 0, sw: 0xFFFFFFFF, d: 0, dw: 0xFFFFFFFF }, tag = p.kind === 'vti' ? longIf(p.ifn) + '-head-0' : p.map;
    o.push(`interface: ${longIf(p.ifn)}`, `    Crypto map tag: ${tag}, local addr ${me}`, '', `   protected vrf: (none)`, `   local  ident (addr/mask/prot/port): (${n2ip(t.s)}/${n2ip(~t.sw >>> 0)}/0/0)`, `   remote ident (addr/mask/prot/port): (${n2ip(t.d)}/${n2ip(~t.dw >>> 0)}/0/0)`, `   current_peer ${n2ip(p.peer)} port ${cs && cs.nt ? 4500 : 500}`, `     PERMIT, flags={origin_is_acl,}`, `    #pkts encaps: ${c.enc}, #pkts encrypt: ${c.enc}, #pkts digest: ${c.enc}`, `    #pkts decaps: ${c.dec}, #pkts decrypt: ${c.dec}, #pkts verify: ${c.dec}`, '    #pkts compressed: 0, #pkts decompressed: 0', '    #pkts not compressed: 0, #pkts compr. failed: 0', '    #pkts not decompressed: 0, #pkts decompress failed: 0', `    #send errors 0, #recv errors 0`, ...(detail ? ['', '    #pkts no sa (send) 0, #pkts invalid sa (rcv) 0', '    #pkts encaps failed (send) 0, #pkts decaps failed (rcv) 0', '    #pkts invalid prot (recv) 0, #pkts verify failed: 0', '    #pkts invalid identity (recv) 0, #pkts invalid len (rcv) 0', '    #pkts replay rollover (send): 0, #pkts replay rollover (rcv) 0', '    ##pkts replay failed (rcv): 0', '    #pkts tagged (send): 0, #pkts untagged (rcv): 0', '    #pkts not tagged (send): 0, #pkts not untagged (rcv): 0', '    #pkts internal err (send): 0, #pkts internal err (recv) 0'] : []), '', `     local crypto endpt.: ${me}, remote crypto endpt.: ${n2ip(p.peer)}`, `     plaintext mtu ${pmtu(cs ? cs.tset : S.L.R[S.rn].tset[p.tset], cs && cs.nt)}, path mtu 1500, ip mtu 1500, ip mtu idb ${longIf(p.lif)}`);
    if (cs) {
      const sp = spiOf(cs, S.rn), si = spiOf(cs, S.rn === cs.a ? cs.b : cs.a), set = `${cs.tset.mode === 'tunnel' ? 'Tunnel' : 'Transport'}${cs.nt ? ' UDP-Encaps' : ''}`;
      const esp = (spi, id) => [`      spi: 0x${spi.toString(16).toUpperCase()}(${spi})`, `        transform: ${xform(cs.tset)} ,`, `        in use settings ={${set}, }`, `        conn id: ${id}, flow_id: CSR:${id - 2000}, sibling_flags FFFFFFFF80000048, crypto map: ${tag}`, `        sa timing: remaining key lifetime (k/sec): (${life(S, p).k}/${stale ? 1012 : life(S, p).s - 60})`, `        IV size: ${/gcm/.test(cs.tset.enc) ? 8 : 16} bytes`, '        replay detection support: Y', '        Status: ACTIVE(ACTIVE)', ''];
      o.push(`     current outbound spi: 0x${sp.toString(16).toUpperCase()}(${sp})`, `     PFS (Y/N): ${p.pfs ? 'Y' : 'N'}, DH group: ${p.pfs || 'none'}`, '', '     inbound esp sas:', ...esp(si, 2001), '     inbound ah sas:', '', '     inbound pcp sas:', '', '     outbound esp sas:', ...esp(sp, 2002), '     outbound ah sas:', '', '     outbound pcp sas:', '');
    } else o.push('     current outbound spi: 0x0(0)', '     PFS (Y/N): N, DH group: none', '', '     inbound esp sas:', '', '     inbound ah sas:', '', '     inbound pcp sas:', '', '     outbound esp sas:', '', '     outbound ah sas:', '', '     outbound pcp sas:', '');
  }
  return o.join('\n');
}
const flow = t => t ? `${n2ip(t.s)}/${n2ip(~t.sw >>> 0)} ${n2ip(t.d)}/${n2ip(~t.dw >>> 0)}` : '0.0.0.0/0.0.0.0 0.0.0.0/0.0.0.0';
function showSession(S, a) {
  const det = /^det/i.test(a[0] || ''), L = S.L, o = ['Crypto session current status', ''];
  for (const p of L.c.pol[S.rn]) {
    const raw = L.c.byPol[S.rn + '|' + p.ifn + '|' + (p.seq || '')], sa = raw && !raw.stale ? raw : null, port = (sa || raw) && (sa || raw).nt ? 4500 : 500, me = n2ip(R_(S).ifs[p.lif].ip);
    const st = sa ? 'UP-ACTIVE' : raw ? 'UP-ACTIVE' : 'DOWN';
    o.push(...(det ? ['Code: C - IKE Configuration mode, D - Dead Peer Detection     ', 'K - Keepalives, N - NAT-traversal, T - cTCP encapsulation     ', 'X - IKE Extended Authentication, F - IKE Fragmentation', 'R - IKE Auto Reconnect, U - IKE Dynamic Route Update', 'S - SIP VPN', ''] : []),
      `Interface: ${longIf(p.ifn)}`, ...((sa || raw) && p.prof ? [`Profile: ${p.prof}`] : []), ...(det ? [`Uptime: ${sa ? '00:0' + (hash(sa.key) % 9) + ':' + String(10 + hash(sa.key) % 49) : '00:00:00'}`] : []), `Session status: ${st}     `, `Peer: ${n2ip(p.peer)} port ${port} ${det && sa ? `fvrf: ${p.vrf || '(none)'} ivrf: (none)` : ''}`,
      ...((sa || raw) ? [...(det ? [`      Phase1_id: ${idShort((sa || raw).ids[S.rn === (sa || raw).a ? (sa || raw).b : (sa || raw).a])}`, `      Desc: (none)`] : []), `  Session ID: ${1 + (hash(p.ifn) % 7)}  `, `  IKEv2 SA: local ${me}/${port} remote ${n2ip(p.peer)}/${port} Active ${det ? '\n          Capabilities:' + ((R_(S).prof[p.prof] || {}).dpd ? 'D' : '') + ((sa || raw).nt ? 'N' : '') + ' connid:1 lifetime:23:5' + (hash(p.ifn) % 9) + ':12' : ''}`] : []),
      `  IPSEC FLOW: permit ip ${flow(p.ts[0])} `, `        Active SAs: ${sa || raw ? 2 : 0}, origin: crypto map`, ...(det && (sa || raw) ? [`        Inbound:  #pkts dec'ed ${((L.st.cnt[(sa || raw).key] || {})[S.rn] || { dec: 0 }).dec} drop 0 life (KB/Sec) 4607998/3${hash(p.ifn) % 600}`, `        Outbound: #pkts enc'ed ${((L.st.cnt[(sa || raw).key] || {})[S.rn] || { enc: 0 }).enc} drop 0 life (KB/Sec) 4607998/3${hash(p.ifn) % 600}`] : []), '');
  }
  return o.join('\n');
}
function showIsaSa(S) {
  const sas = S.L.c.sa.filter(s => s.v1 && (s.a === S.rn || s.b === S.rn));
  return ['IPv4 Crypto ISAKMP SA', 'dst             src             state          conn-id status', ...sas.map((sa, k) => { const init = sa.a === S.rn, me = init ? sa.pa : sa.pb, peer = init ? sa.b : sa.a, pp = init ? sa.pb : sa.pa; const loc = n2ip(R_(S).ifs[me.lif].ip), rem = n2ip(V.pubOf(S.L, peer, pp.lif)); return `${pad(init ? rem : loc, 16)}${pad(init ? loc : rem, 16)}${pad('QM_IDLE', 15)}${pad(1001 + k, 8)}ACTIVE`; }), '', 'IPv6 Crypto ISAKMP SA', ''].join('\n');
}
function showIsaPol(S) {
  const r = R_(S), ps = Object.entries(r.isa).sort((a, b) => a[0] - b[0]);
  const blk = (title, v) => [title, `\tencryption algorithm:\t${v.enc === 'des' ? 'DES - Data Encryption Standard (56 bit keys).' : v.enc === '3des' ? 'Three key triple DES' : 'AES - Advanced Encryption Standard (' + v.enc.split('-')[2] + ' bit keys).'}`, `\thash algorithm:\t\t${v.hash === 'sha' ? 'Secure Hash Standard' : v.hash === 'md5' ? 'Message Digest 5' : 'Secure Hash Standard 2 (' + v.hash.slice(3) + ' bit)'}`, `\tauthentication method:\t${v.auth === 'pre-share' ? 'Pre-Shared Key' : 'Rivest-Shamir-Adleman Signature'}`, `\tDiffie-Hellman group:\t#${v.grp} (${{ 1: 768, 2: 1024, 5: 1536, 14: 2048, 15: 3072, 16: 4096 }[v.grp] || 'ECP ' + v.grp} bit)`, `\tlifetime:\t\t${v.life || 86400} seconds, no volume limit`].join('\n').replace(/\t/g, '    ');
  return ['', 'Global IKE policy', ...ps.map(([k, v]) => blk(`Protection suite of priority ${k}`, { enc: 'des', hash: 'sha', auth: 'rsa-sig', grp: '1', ...v })), blk('Default protection suite', { enc: 'des', hash: 'sha', auth: 'rsa-sig', grp: '1' })].join('\n');
}
function showProp(S) { const r = R_(S); const ps = Object.values(r.prop); const list = ps.length ? ps : [DEFPROP]; return list.map(p => ` IKEv2 proposal: ${p.name} \n     Encryption : ${p.enc.join(' ').toUpperCase()}\n     Integrity  : ${p.int.length ? p.int.join(' ').toUpperCase() : 'none'}\n     PRF        : ${(p.prf.length ? p.prf : p.int).join(' ').toUpperCase()}\n     DH Group   : ${p.grp.map(dhName).join(' ')}`).join('\n\n'); }
function showPol(S) { const r = R_(S), ps = Object.entries(r.pol); if (!ps.length) return '\nIKEv2 policy : default\n      Match fvrf : any\n      Match address local : any \n      Proposal    : default '; return ps.map(([n, p]) => `\nIKEv2 policy : ${n}\n      Match fvrf : global\n      Match address local : any \n${p.props.map(x => `      Proposal    : ${x} `).join('\n')}`).join('\n'); }
function showProf(S) { const r = R_(S); return Object.entries(r.prof).map(([n, p]) => `IKEv2 profile: ${n}\n Shutdown: No\n Ref Count: 1\n Match criteria: \n  Fvrf: global\n  Local address/interface: none\n  Identities: \n${p.match.map(m => `   address ${n2ip(m.ip)} ${n2ip(m.mask)}`).concat(p.mfqdn.map(f => `   fqdn ${f}`)).join('\n') || '   none'}\n  Certificate maps: ${(p.mcert || []).join(' ') || 'none'}\n Local identity: ${p.idl ? (p.idl.t === 'fqdn' ? 'fqdn ' + p.idl.v : 'dn') : 'none'}\n Remote identity: none\n Local authentication method: ${p.authL || 'none'}\n Remote authentication method(s): ${p.authR.join(', ') || 'none'}\n EAP options: none\n Keyring: ${p.kr || 'none'}\n Trustpoint(s): ${p.tp || 'none'}\n Lifetime: ${p.life || 86400} seconds\n DPD: ${p.dpd ? `interval ${p.dpd.i} retry-interval ${p.dpd.t} ${p.dpd.m}` : 'disabled'}\n NAT-keepalive: disabled\n Ivrf: none\n Virtual-template: none\n mode auto: none\n AAA AnyConnect EAP authentication mlist: none\n AAA EAP authentication mlist: none\n AAA Accounting: none\n AAA group authorization: none\n AAA user authorization: none`).join('\n\n'); }
function showTset(S) { return Object.entries(R_(S).tset).map(([n, t]) => `Transform set default/${n}: { ${xform(t)}  } \n   will negotiate = { ${t.mode === 'tunnel' ? 'Tunnel' : 'Transport'},  }, \n   `).join('\n'); }
function showIpsecProf(S) { return Object.entries(R_(S).ipsp).map(([n, p]) => { const t = R_(S).tset[p.tset]; return `IPSEC profile ${n}\n\tIKEv2 Profile: ${p.ikprof || 'none'}\n\tSecurity association lifetime: 4608000 kilobytes/3600 seconds\n\tDualstack (Y/N): N\n\tResponder-Only (Y/N): N\n\tPFS (Y/N): ${p.pfs ? 'Y' : 'N'}${p.pfs ? `\n\tDH group:  ${p.pfs}` : ''}\n\tMixed-mode : Disabled\n\tTransform sets={ \n${p.tset ? `\t\t${p.tset}:  { ${t ? xform(t) : ''}  } , \n` : ''}\t}`; }).join('\n\n').replace(/\t/g, '        '); }
function showCmap(S) { const r = R_(S), L = S.L; const o = []; for (const [n, m] of Object.entries(r.cmap)) for (const [s, e] of Object.entries(m.ent)) { const sa = L.c.byPol[S.rn + '|' + (Object.values(r.ifs).find(i => i.cmap === n) || {}).name + '|' + s]; const t = r.tset[e.tset]; o.push(`Crypto Map IPv4 "${n}" ${s} ipsec-isakmp`, ...(e.peer != null ? [`\tPeer = ${n2ip(e.peer)}`] : []), ...(e.ikprof ? [`\tIKEv2 Profile: ${e.ikprof}`] : []), ...(e.acl ? [`\tExtended IP access list ${e.acl}`, ...((r.acl[e.acl] || []).slice().sort((x, y) => x.seq - y.seq).map(x => `\t    access-list ${e.acl} ${aclLine(x)}`))] : ['\tNo matching address list set.']), ...(sa ? [`\tCurrent peer: ${n2ip(e.peer)}`] : []), '\tSecurity association lifetime: 4608000 kilobytes/3600 seconds', '\tDualstack (Y/N): N', '\tResponder-Only (Y/N): N', `\tPFS (Y/N): ${e.pfs ? 'Y' : 'N'}`, '\tMixed-mode : Disabled', '\tTransform sets={ ', ...(e.tset ? [`\t\t${e.tset}:  { ${t ? xform(t) : ''}  } , `] : []), '\t}', `\tInterfaces using crypto map ${n}:`, ...Object.values(r.ifs).filter(i => i.cmap === n).map(i => '\t\t' + longIf(i.name)), ''); } return o.join('\n').replace(/\t/g, '        '); }
function showAcl(S, a) { const r = R_(S); return Object.entries(r.acl).filter(([n]) => !a[0] || n === a[0]).map(([n, l]) => `Extended IP access list ${n}\n` + l.slice().sort((x, y) => x.seq - y.seq).map(e => `    ${e.seq} ${aclLine(e)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`).join('\n')).join('\n'); }
function showNat(S) { const tr = R_(S).xlat || []; if (!tr.length) return ''; return ['Pro  Inside global         Inside local          Outside local         Outside global', ...tr.map(x => `icmp ${pad(x.g + ':' + x.id, 22)}${pad(x.l + ':' + x.id, 22)}${pad(x.o + ':' + x.id, 22)}${x.o}:${x.id}`), `Total number of translations: ${tr.length}`].join('\n'); }
function showIkeStats(S) {
  const n = mySas(S).length, errs = Object.keys(S.L.st.errs).filter(k => k.startsWith(S.rn + '|')).length;
  return ['--------------------------------------------------------------------------------', '                      Crypto IKEv2 SA Statistics', '--------------------------------------------------------------------------------', `System Resource Limit:   0        Max IKEv2 SAs: 0        Max in nego(in/out): 400/400`, `Total incoming IKEv2 SA Count:    ${pad(n, 9)}active:        ${pad(n, 9)}negotiating: 0`, `Total outgoing IKEv2 SA Count:    ${pad(0, 9)}active:        ${pad(0, 9)}negotiating: 0`, `Incoming IKEv2 Requests: ${pad(n * 2 + errs, 9)}accepted: ${pad(n * 2, 9)}rejected: ${pad(errs, 9)}`, `Outgoing IKEv2 Requests: ${pad(n * 2 + errs, 9)}accepted: ${pad(n * 2, 9)}rejected: ${pad(errs, 9)}`, `Rejected IKEv2 Requests: ${pad(errs, 9)}rsrc low: 0        SA limit: 0`, `IKEv2 packets dropped at dispatch: 0`, `Incoming Requests dropped as LOW Q: 0`, `Incoming IKE Cookie Challenge Count: 0`, `Outgoing IKE Cookie Challenge Count: 0`].join('\n');
}

// ================================================================ horloge, NTP, PKI
function showClock(S, a) { const r = R_(S), L = S.L, sy = V.isSynced(L, r); const t = V.timeOf(L, r); const s = `${sy ? '' : r.clk.ok ? '.' : '*'}${iosDate(t, r.clk.tz, true)}`; return /^det/i.test(a[0] || '') ? `${s}\nTime source is ${sy ? 'NTP' : r.clk.set != null ? 'user configuration' : 'hardware calendar'}` : s; }
function showNtpAssoc(S) {
  const r = R_(S), L = S.L, peer = V.ntpPeer(L, r);
  if (!r.clk.ntp.length) return '%NTP is not enabled.';
  return ['', '  address         ref clock       st   when   poll reach  delay  offset   disp', ...r.clk.ntp.map(ip => { const ok = ip === peer; return `${ok ? '*~' : ' ~'}${pad(n2ip(ip), 16)}${pad(ok ? '.GNSS.' : '.INIT.', 16)}${pad(ok ? 1 : 16, 5)}${pad(ok ? 37 : '-', 7)}${pad(64, 6)}${pad(ok ? 377 : 0, 6)}${pad(ok ? '1.204' : '0.000', 7)}${pad(ok ? '0.113' : '0.000', 9)}${ok ? '0.951' : '15937.'}`; }), ' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured'].join('\n');
}
function showNtpStatus(S) { const r = R_(S), L = S.L, peer = V.ntpPeer(L, r); if (!r.clk.ntp.length) return '%NTP is not enabled.'; return peer ? `Clock is synchronized, stratum 2, reference is ${n2ip(peer)}\nnominal freq is 250.0000 Hz, actual freq is 250.0003 Hz, precision is 2**10\nntp uptime is 3412 (1/100 of seconds), resolution is 4000\nreference time is ${hex('rt' + r.name, 8)}.${hex('rt2' + r.name, 8)} (${iosDate(Date.now(), r.clk.tz, true)})\nclock offset is 0.1130 msec, root delay is 1.20 msec\nroot dispersion is 7.93 msec, peer dispersion is 0.95 msec\nloopfilter state is 'CTRL' (Normal Controlled Loop), drift is -0.000001202 s/s\nsystem poll interval is 64, last update was 37 sec ago.` : `Clock is unsynchronized, stratum 16, no reference clock\nnominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**10\nntp uptime is 3412 (1/100 of seconds), resolution is 4000\nreference time is 00000000.00000000 (00:00:00.000 UTC Mon Jan 1 1900)\nclock offset is 0.0000 msec, root delay is 0.00 msec\nroot dispersion is 0.00 msec, peer dispersion is 0.00 msec\nloopfilter state is 'NSET' (Never set), drift is 0.000000000 s/s\nsystem poll interval is 64, never updated.`; }
const dnLines = (s, ind) => String(s).split(',').map(x => ind + x.trim().replace(/^(\w+)=/, (m, k) => k.toLowerCase() + '='));
function certBlock(S, c, tpName, verbose) {
  const r = R_(S), L = S.L, v = V.validate(L, S.rn, tpName, c), tz = r.clk.tz;
  return ['Certificate', `  Status: Available`, ...(verbose ? ['  Version: 3'] : []), `  Certificate Serial Number (hex): ${c.sn}`, '  Certificate Usage: General Purpose', '  Issuer: ', ...dnLines(c.iss, '    '), '  Subject:', `    Name: ${c.cn}`, ...dnLines(c.subj, '    '), ...(c.san ? ['  Subject Alternative Name:', `    DNS: ${c.san}`] : []), '  CRL Distribution Points: ', `    ${c.cdp}`, '  Validity Date: ', `    start date: ${iosDate(c.nb, tz)}`, `    end   date: ${iosDate(c.na, tz)}`, ...(verbose ? [`  Subject Key Info:`, `    Public Key Algorithm: rsaEncryption`, `    RSA Public Key: (${c.mod} bit)`, `  Signature Algorithm: SHA256 with RSA Encryption`, `  Fingerprint MD5: ${hex('m' + c.sn, 32).match(/.{8}/g).join(' ')} `, `  Fingerprint SHA1: ${hex('s' + c.sn, 40).match(/.{8}/g).join(' ')} `, `  X509v3 extensions:`, `    X509v3 Key Usage: A0000000`, `      Digital Signature`, `      Key Encipherment`, `    X509v3 Extended Key Usage: `, `        1.3.6.1.5.5.8.2.2`, `        1.3.6.1.5.5.7.3.1`, `    Authority Info Access:`, `      CA ISSUERS: http://pki.aurora-sport.fr/aia/Aurora-Issuing-CA-01.crt`] : []), `  Associated Trustpoints: ${tpName} `, `  Storage: nvram:AuroraIssui#${(hash(c.sn) % 90) + 10}.cer`, ...(v.ok ? [] : [`  % ${v.why === 'time' ? 'Certificate is not valid at the current router time' : 'Certificate chain validation would fail'}`]), ''];
}
function caBlock(S, tpName, verbose) { const tz = R_(S).clk.tz; return ['CA Certificate', '  Status: Available', ...(verbose ? ['  Version: 3'] : []), `  Certificate Serial Number (hex): ${CA.sn}`, '  Certificate Usage: Signature', '  Issuer: ', ...dnLines(CA.iss, '    '), '  Subject: ', ...dnLines(CA.subj, '    '), '  CRL Distribution Points: ', '    http://pki.aurora-sport.fr/crl/Aurora-Root-CA-G2.crl', '  Validity Date: ', `    start date: ${iosDate(CA.nb, tz)}`, `    end   date: ${iosDate(CA.na, tz)}`, ...(verbose ? [`  Subject Key Info:`, `    Public Key Algorithm: rsaEncryption`, `    RSA Public Key: (4096 bit)`, `  Signature Algorithm: SHA384 with RSA Encryption`, `  Fingerprint MD5: ${CA.fpMd5.match(/.{8}/g).join(' ')} `, `  Fingerprint SHA1: ${CA.fpSha1.match(/.{8}/g).join(' ')} `] : []), `  Associated Trustpoints: ${tpName} `, `  Storage: nvram:AuroraIssui#B.cer`, '']; }
function showCerts(S, a) {
  const r = R_(S), verbose = a.some(x => /^verb/i.test(x)), only = a.find(x => !/^verb/i.test(x)); const o = [];
  for (const [n, tp] of Object.entries(r.tp)) { if (only && only !== n) continue; if (tp.cert) o.push(...certBlock(S, tp.cert, n, verbose)); if (tp.ca) o.push(...caBlock(S, n, verbose)); }
  return o.join('\n');
}
function showTps(S, a) {
  const r = R_(S), st = /^stat/i.test(a[0] || ''); const o = [];
  for (const [n, tp] of Object.entries(r.tp)) {
    if (!st) { o.push(`Trustpoint ${n}:`, ...(tp.ca ? ['    Subject Name: ', ...dnLines(CA.subj, '    '), `          Serial Number (hex): ${CA.sn}`, '    Certificate configured.'] : ['    Not authenticated.']), ...(tp.url ? [`    SCEP URL: ${tp.url}`] : []), ''); continue; }
    const v = tp.cert ? V.validate(S.L, S.rn, n, tp.cert) : null;
    o.push(`Trustpoint ${n}:`, '  Issuing CA certificate configured:', ...(tp.ca ? ['    Subject Name:', ...dnLines(CA.subj, '     '), `    Fingerprint MD5:  ${CA.fpMd5.match(/.{8}/g).join(' ')} `, `    Fingerprint SHA1: ${CA.fpSha1.match(/.{8}/g).join(' ')} `] : ['    none']), ...(tp.cert ? ['  Router General Purpose certificate configured:', '    Subject Name:', ...dnLines(tp.cert.subj, '     '), `    Fingerprint MD5:  ${hex('m' + tp.cert.sn, 32).match(/.{8}/g).join(' ')} `, `    Fingerprint SHA1: ${hex('s' + tp.cert.sn, 40).match(/.{8}/g).join(' ')} `] : []), '  State:', `    Keys generated ............. ${V.keyFor(r, tp).k ? 'Yes' : 'No'} (General Purpose, non-exportable)`, `    Issuing CA authenticated ....... ${tp.ca ? 'Yes' : 'No'}`, `    Certificate request(s) ..... ${tp.cert ? 'Yes' : 'None'}`, ...(v && !v.ok ? [`    Certificate validity ....... ${v.why === 'time' ? 'Not valid at current time' : 'Failed'}`] : []), '');
  }
  return o.join('\n');
}
function showKeys(S, type) {
  const r = R_(S); const o = [];
  for (const [lb, k] of Object.entries(r.keys)) {
    if ((k.type || 'rsa') !== type) continue;
    const hx = hex('pub' + r.name + lb, Math.min(96, k.mod / 32)).match(/.{8}/g);
    o.push(`% Key pair was generated at: ${iosDate(k.t || Date.now(), r.clk.tz)}`, `Key name: ${lb}`, type === 'ec' ? `Key type: EC KEYS` : `Key type: RSA KEYS`, ...(type === 'ec' ? [` Key size: ${k.mod} bits (curve P-${k.mod})`] : []), ` Storage Device: private-config`, ` Usage: General Purpose Key`, ` Key is not exportable. Redundancy enabled.`, ` Key Data:`, ...[0, 1, 2].map(i => '  ' + hx.slice(i * 8, i * 8 + 8).join(' ')).filter(x => x.trim()), '  ...');
  }
  return o.join('\n') || `% No Signature ${type === 'ec' ? 'EC' : 'RSA'} Keys found in configuration.`;
}

// ================================================================ sessions, diagnostic, CRL, cartes, SLA, track, version
function showSessBrief(S) {
  const L = S.L, o = ['Status: A- Active, U - Up, D - Down, I - Idle, S - Standby, N - Negotiating ', '        K - No IKE', 'ivrf = (none)', 'Peer            port     fvrf/ivrf    Status  Username        Group/Phase1_id          Uptime   Sessions', '---------------------------------------------------------------------------------------------------------------'];
  for (const p of L.c.pol[S.rn]) { const raw = L.c.byPol[S.rn + '|' + p.ifn + '|' + (p.seq || '')]; const port = raw && raw.nt ? 4500 : 500; o.push(`${pad(n2ip(p.peer), 16)}${pad(port, 9)}${pad((p.vrf || '(none)') + '/(none)', 13)} ${pad(raw ? (raw.stale ? 'U' : 'UA') : 'D', 8)}${pad('', 16)}${pad(raw ? idShort(raw.ids[raw.a === S.rn ? raw.b : raw.a]) : '', 25)} ${pad(raw ? '00:0' + (hash(p.ifn + raw.key) % 9) + ':' + String(10 + hash(raw.key) % 49) : '00:00:00', 9)}${raw ? 1 : 0}`); }
  return o.join('\n');
}
function showDiag(S) {
  const errs = Object.keys(S.L.st.errs).filter(k => k.startsWith(S.rn + '|')).map(k => k.slice(S.rn.length + 1));
  if (!errs.length) return 'Exit Path Table - status: enable, current entry 0, deleted 0, max allow 50\n\nNo IKEv2 exit path errors recorded.';
  const o = [`Exit Path Table - status: enable, current entry ${errs.length}, deleted 0, max allow 50`, ''];
  errs.forEach((e, k) => { const ln = e.split('\n').filter(x => /ERROR|NOTIFY|%PKI|%SEC|Retransmit/.test(x)); o.push(`Error(${k + 1}): ${(ln[ln.length - 1] || e.split('\n')[0]).replace(/^IKEv2-ERROR:\(SESSION ID = 1,SA ID = 1\):: /, '').replace(/^IKEv2-ERROR:: /, '')}`, `  -Traceback= 1#${hex('tb' + e, 32).toLowerCase()}  :${hex('tb2' + e, 8).toLowerCase()}`, ''); });
  return o.join('\n');
}
function showCrls(S) {
  const r = R_(S), o = [];
  for (const [n, tp] of Object.entries(r.tp)) { if (!tp.crlc) continue; const t = Date.now() - 3 * 3600000; o.push(`CRL Issuer Name: `, `    ${CA.subj}`, `    LastUpdate: ${iosDate(t, r.clk.tz)}`, `    NextUpdate: ${iosDate(t + 7 * 86400000, r.clk.tz)}`, `    Retrieved from CRL Distribution Point: `, `      ${CA.cdp}`, `    CRL downloaded at: ${iosDate(t + 600000, r.clk.tz)}`, `    CRL next refresh at: ${iosDate(t + 7 * 86400000 - 3600000, r.clk.tz)}`, `    CRL DER is 1013 bytes`, `    CRL is stored in parsed CRL cache`, `    Number of CRL entries: ${(S.L.spec.revoked || []).length + 3}`, `    Associated Trustpoints: ${n}`, ''); }
  return o.join('\n') || '% No CRL in the cache. Le routeur télécharge la CRL à la première validation d\'un certificat (revocation-check crl).';
}
function showCertMaps(S) { const r = R_(S), o = []; for (const [n, m] of Object.entries(r.cmapc)) for (const [q, l] of Object.entries(m)) o.push(`Certificate map ${n} ${q} :`, ...l.map(x => `  ${x.f} ${x.op} '${x.v}'`), ''); return o.join('\n') || '% No certificate map configured.'; }
function showSlaSum(S) {
  const r = R_(S), ids = Object.keys(r.sla); if (!ids.length) return '';
  return ['IPSLAs Latest Operation Summary', 'Codes: * active, ^ inactive, ~ pending', 'All Stats are in milliseconds. Stats with u are in microseconds', '', 'ID           Type        Destination       Stats       Return      Last', '                                                       Code        Run ', '-----------------------------------------------------------------------', ...ids.map(id => { const x = r.sla[id], up = V.slaUp(S.L, r, id); return `${x.sched ? '*' : '^'}${pad(id, 12)}${pad('icmp-echo', 12)}${pad(x.target != null ? n2ip(x.target) : '', 18)}${pad(x.sched ? (up ? 'RTT=21' : '-') : '-', 12)}${pad(x.sched ? (up ? 'OK' : 'Timeout') : '-', 12)}${x.sched ? '7 seconds ago' : 'never'}`; })].join('\n');
}
function showSlaStats(S, a) { const r = R_(S); return Object.entries(r.sla).filter(([id]) => !a[0] || a[0] === id).map(([id, x]) => { const up = V.slaUp(S.L, r, id); return `IPSLA operation id: ${id}\n        Latest RTT: ${x.sched && up ? 21 : 'NoConnection/Busy/Timeout'}${x.sched && up ? ' milliseconds' : ''}\nLatest operation start time: ${iosDate(Date.now() - 7000, r.clk.tz, true)}\nLatest operation return code: ${x.sched ? (up ? 'OK' : 'Timeout') : 'Unknown'}\nNumber of successes: ${x.sched && up ? 42 : 0}\nNumber of failures: ${x.sched && !up ? 42 : 0}\nOperation time to live: ${x.sched ? 'Forever' : '0'}`; }).join('\n\n'); }
function showTrack(S, a) { const r = R_(S); return Object.entries(r.track).filter(([id]) => !a[0] || a[0] === id).map(([id, t]) => { const up = V.trackUp(S.L, r, id); const rs = r.routes.filter(x => x.track === +id); return `Track ${id}\n  IP SLA ${t.sla} ${t.what}\n  ${t.what === 'state' ? 'State' : 'Reachability'} is ${up ? 'Up' : 'Down'}\n    3 changes, last change 00:00:07\n  Latest operation return code: ${up ? 'OK' : 'Timeout'}${up ? '\n  Latest RTT (millisecs) 21' : ''}\n  Tracked by:\n${rs.map(x => `    Static IP Routing 0`).join('\n') || '    (none)'}`; }).join('\n\n'); }
function showVersion(S) { const r = R_(S); return `Cisco IOS XE Software, Version 17.12.04\nCisco IOS Software [Dublin], Virtual XE Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc3)\nTechnical Support: http://www.cisco.com/techsupport\nCopyright (c) 1986-2024 by Cisco Systems, Inc.\n\nROM: IOS-XE ROMMON\n\n${r.host} uptime is ${Math.max(0, Math.floor((Date.now() - (r.clk.boot || S.L.t0)) / 60000))} minutes\nUptime for this control processor is ${Math.max(0, Math.floor((Date.now() - (r.clk.boot || S.L.t0)) / 60000))} minutes\nSystem returned to ROM by reload\nSystem image file is "bootflash:packages.conf"\n\nLicense Level: network-advantage\nLicense Type: Perpetual\nNext reload license Level: network-advantage\n\nThe current crypto throughput level is 250000 kbps \n\ncisco C8000V (VXE) processor (revision VXE) with 2026318K/3075K bytes of memory.\nProcessor board ID 9${hex('sn' + r.name, 10)}\nRouter operating mode: Autonomous\n${Object.values(r.ifs).filter(i => i.name.startsWith('Gi')).length} Gigabit Ethernet interfaces\n32768K bytes of non-volatile configuration memory.\n3963244K bytes of physical memory.\n11526144K bytes of virtual hard disk at bootflash:.\n\nConfiguration register is 0x2102`; }
function doTrace(S, a) {
  const L = S.L, dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host or address, or protocol not running.';
  let src = null; const si = a.findIndex(x => /^so/i.test(x)); if (si >= 0) { const p = pIf(a.slice(si + 1)); src = p && R_(S).ifs[p.ifn] ? R_(S).ifs[p.ifn].ip : ip2n(a[si + 1] || ''); if (src == null) return '% Invalid source address'; }
  const t = [], res = V.carry(L, S.rn, { src: src != null ? src : (V.lookup(L, R_(S), dst) ? R_(S).ifs[V.lookup(L, R_(S), dst).ifn].ip : 0), dst }, t);
  const o = ['Type escape sequence to abort.', `Tracing the route to ${n2ip(dst)}`, 'VRF info: (vrf in name/id, vrf out name/id)']; let h = 1; const ms = () => `${18 + h * 2} msec ${17 + h * 2} msec ${19 + h * 2} msec`;
  for (const x of t) { if (!x.sa) continue; const peer = L.R[x.to], pif = Object.values(peer.ifs).find(i => i.name.startsWith('Tu') && i.tun.dst != null && V.owner(L, i.tun.dst) && V.owner(L, i.tun.dst).rn === x.from && L.c.byPol[x.to + '|' + i.name + '|'] && L.c.byPol[x.to + '|' + i.name + '|'].key === x.sa); const hopIp = pif ? pif.ip : (Object.values(peer.ifs).find(i => i.ip != null && !i.shut && !V.isWan(L, x.to, i.name) && !i.name.startsWith('Tu')) || {}).ip; o.push(`  ${h} ${n2ip(hopIp)} ${ms()}`); h++; }
  if (res.ok) { if (!t.some(x => x.sa) || hostOf(L, dst)) o.push(`  ${h} ${n2ip(dst)} ${ms()}`); }
  else for (let k = 0; k < 3; k++) o.push(`  ${h++}  *  *  * `);
  return o.join('\n');
}
const hostOf = (L, ip) => V.hostOf(L, ip);

// ================================================================ ping, logs
function doPing(S, a) {
  const L = S.L; let vrf = null;
  if (/^vrf$/i.test(a[0] || '')) { vrf = a[1]; a = a.slice(2); if (!vrf || !R_(S).vrf[vrf]) return `% VRF ${vrf || ''} does not have a usable source address`; }
  const dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host or address, or protocol not running.';
  let src = null; const si = a.findIndex(x => /^so/i.test(x));
  if (si >= 0) { const v = a.slice(si + 1); src = ip2n(v[0] || ''); if (src == null) { const p = pIf(v); if (p && R_(S).ifs[p.ifn]) src = R_(S).ifs[p.ifn].ip; } if (src == null) return '% Invalid source address'; }
  const zi = a.findIndex(x => /^si/i.test(x)), size = zi >= 0 ? +a[zi + 1] : 100, df = a.some(x => /^df/i.test(x));
  if (zi >= 0 && !(size >= 36 && size <= 18024)) return '% Invalid input detected : size <36-18024>';
  let ok, res, frag = false, mt = 0;
  if (vrf) { // ping dans la VRF de transport : on teste l'underlay (le pair public ou un serveur Internet)
    const e = V.lookup(L, R_(S), dst, vrf); ok = !!e && V.isWan(L, S.rn, e.ifn) && !V.isCut(L, S.rn, e.ifn) && (!!V.inetHost(L, dst) || !!V.owner(L, dst)); res = ok ? '!' : e ? '.' : 'U';
  } else { const r = V.ping(L, S.rn, dst, src, size, df); res = r.res; ok = res === '!'; frag = r.frag; mt = r.mtu;
    if (ok) V.count(L, r.t, 5);
    for (const x of r.t || []) if (x.nat) { const R = L.R[x.nat], tr = R.xlat ||= []; if (!tr.some(e => e.l === n2ip(x.l) && e.o === n2ip(x.o))) { tr.push({ g: n2ip(x.g), l: n2ip(x.l), o: n2ip(x.o), id: tr.length + 1 }); if (tr.length > 20) tr.shift(); } }
  }
  const rt = frag ? '31/34/39' : '18/21/26';
  return `Type escape sequence to abort.\nSending 5, ${size}-byte ICMP Echos to ${n2ip(dst)}, timeout is 2 seconds:${src != null ? '\nPacket sent with a source address of ' + n2ip(src) : ''}${df ? '\nPacket sent with the DF bit set' : ''}\n${ok ? '!!!!!' : res === 'U' ? 'U.U.U' : res === 'M' ? 'M.M.M' : '.....'}\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? 5 : 0}/5)${ok ? ', round-trip min/avg/max = ' + rt + ' ms' : ''}`;
}
function showLogging(S) { const n = R_(S).log.length; return ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '', 'No Inactive Message Discriminator.', '', '', `    Console logging: level debugging, ${n} messages logged, xml disabled,`, '                     filtering disabled', '    Monitor logging: level debugging, 0 messages logged, xml disabled,', '                     filtering disabled', `    Buffer logging:  level debugging, ${n} messages logged, xml disabled,`, '                    filtering disabled', '    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    Persistent logging: disabled', '', 'Log Buffer (8192 bytes):', '', ...R_(S).log].join('\n'); }
function clockSet(S, a) {
  // clock set hh:mm:ss jour mois année  (ou mois jour année)
  const m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(a[0] || ''); if (!m || a.length < 4) return '% Incomplete command.';
  let day, mon, yr; if (/^\d+$/.test(a[1])) { day = +a[1]; mon = MONI(a[2]); } else { mon = MONI(a[1]); day = +a[2]; } yr = +a[3];
  if (mon < 0 || !(day >= 1 && day <= 31) || !(yr >= 1993 && yr <= 2035)) return INV;
  const r = R_(S), tz = r.clk.tz, t = Date.UTC(yr, mon, day, +m[1], +m[2], +m[3]) - (tz ? (tz.h * 60 + tz.m) * 60000 : 0);
  r.clk.set = t - Date.now(); V.compute(S.L); return '';
}
const MONI = s => ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].findIndex(x => String(s || '').toLowerCase().startsWith(x));

// ================================================================ PKI interactive (configuration globale)
const yes = v => /^y(es)?$/i.test(v), no = v => /^n(o)?$/i.test(v);
function keyGen(S, a) {
  const r = R_(S); let label = null, mod = null;
  for (let i = 0; i < a.length; i++) { const k = a[i].toLowerCase(); if (k === 'label') label = a[++i]; else if (k === 'modulus') mod = +a[++i]; else if (k === 'general-keys' || k === 'exportable' || k === 'usage-keys') continue; else return INV; }
  if (!label) { if (!r.dom) return '% Please define a domain-name first.'; label = r.host + '.' + r.dom; }
  if (mod != null && !(mod >= 512 && mod <= 4096)) return INV;
  const make = m => { r.keys[label] = { mod: m, type: 'rsa', t: Date.now() }; return `The name for the keys will be: ${label}\n\n% The key modulus size is ${m} bits\n% Generating ${m} bit RSA keys, keys will be non-exportable...\n[OK] (elapsed time was ${m >= 3072 ? 4 : 1} seconds)\n${m < 2048 ? '% ATTENTION : une clé RSA de moins de 2048 bits est refusée par la plupart des AC et par le référentiel de l\'ANSSI.\n' : ''}`; };
  const ask = () => mod ? { out: make(mod) } : (S.pending = v => { const m = v === '' ? 2048 : +v; if (!(m >= 512 && m <= 4096)) return '% Invalid key size'; return make(m); }, { out: `The name for the keys will be: ${label}\nChoose the size of the key modulus in the range of 512 to 4096 for your\n  General Purpose Keys. Choosing a key modulus greater than 512 may take\n  a few minutes.\n`, ask: 'How many bits in the modulus [2048]: ' });
  if (r.keys[label]) { S.pending = v => yes(v) ? ask() : '% Key generation aborted.'; return { out: `% You already have RSA keys defined named ${label}.`, ask: '% Do you really want to replace them? [yes/no]: ' }; }
  return ask();
}
function scepOk(S, tp) {
  const L = S.L, r = R_(S); if (!tp.url) return { ok: false, out: '% Enrollment URL not configured for this trustpoint.' };
  const m = /^http:\/\/([^/:]+)(?::(\d+))?(\/.*)?$/i.exec(tp.url); if (!m) return { ok: false, out: '% Invalid enrollment URL' };
  const host = m[1].toLowerCase(), ip = ip2n(host) != null ? ip2n(host) : r.hosts[host];
  if (ip == null) return { ok: false, out: `% Unable to resolve ${host}` };
  if (ip !== ip2n(CA.ip) || !V.svcReach(L, S.rn, ip)) return { ok: false, out: '% Error in receiving Certificate Authority certificate: status = FAIL, cert length = 0' };
  if ((m[3] || '/cgi-bin/pkiclient.exe').toLowerCase() !== CA.path) return { ok: false, out: '% Error in receiving Certificate Authority certificate: status = FAIL, cert length = 0\n% HTTP 404 Not Found : le NDES d\'Aurora répond sur /certsrv/mscep/mscep.dll' };
  return { ok: true };
}
function pkiAuth(S, a) {
  const r = R_(S), n = a[0], tp = r.tp[n]; if (!n) return INV; if (!tp) return `% Trustpoint ${n} not found.`;
  const c = scepOk(S, tp); if (!c.ok) return c.out;
  S.pending = v => { if (yes(v)) { tp.ca = true; V.compute(S.L); return 'Trustpoint CA certificate accepted.'; } return '% Certificate not accepted.'; };
  return { out: `Certificate has the following attributes:\n       Fingerprint MD5: ${CA.fpMd5.match(/.{8}/g).join(' ')} \n      Fingerprint SHA1: ${CA.fpSha1.match(/.{8}/g).join(' ')} \n`, ask: '% Do you accept this certificate? [yes/no]: ' };
}
function pkiEnroll(S, a) {
  const r = R_(S), L = S.L, n = a[0], tp = r.tp[n]; if (!n) return INV; if (!tp) return `% Trustpoint ${n} not found.`;
  if (!tp.ca) return '% You must authenticate the Certificate Authority before\n  you can enroll with it.';
  const c = scepOk(S, tp); if (!c.ok) return c.out;
  let pre = '';
  const kf = V.keyFor(r, tp); if (!kf.k) { r.keys[kf.label] = { mod: 2048, t: Date.now() }; pre = `% The keypair ${kf.label} does not exist, generating 2048 bit RSA keys.\n% Generating 2048 bit RSA keys, keys will be non-exportable...\n[OK] (elapsed time was 1 seconds)\n`; }
  const fq = r.host + (r.dom ? '.' + r.dom : '');
  let pw = null;
  const finish = () => { const sub = []; if (tp.subj) sub.push(`% The subject name in the certificate will include: ${tp.subj}`); sub.push(`% The subject name in the certificate will include: ${fq}`); const q = []; const go = () => { S.pending = v => { if (!yes(v)) return '% Enrollment aborted.'; if (pw !== (L.spec.ndesPassword || '')) { V.emit(L, S.rn, '%PKI-6-CERTREJECT: Certificate enrollment request was rejected by Certificate Authority', true); return `% Certificate request sent to Certificate Authority\n% The 'show crypto pki certificate verbose ${n}' commandwill show the fingerprint.`; } tp.cert = V.issue(L, r, tp); V.emit(L, S.rn, '%PKI-6-CERTRET: Certificate received from Certificate Authority', true); V.compute(L); return `% Certificate request sent to Certificate Authority\n% The 'show crypto pki certificate verbose ${n}' commandwill show the fingerprint.`; }; return { out: '', ask: 'Request certificate from CA? [yes/no]: ' }; };
    const askIp = () => { if (!tp.ipa) return go(); S.pending = () => go(); return { out: '', ask: '% Include an IP address in the subject name? [no]: ' }; };
    if (tp.sn) { S.pending = () => askIp(); return { out: sub.join('\n'), ask: '% Include the router serial number in the subject name? [yes/no]: ' }; }
    const nx = askIp(); nx.out = sub.join('\n') + (nx.out ? '\n' + nx.out : ''); return nx; };
  S.pending = v => { pw = v; S.pending = v2 => { if (v2 !== pw) return '% Passwords do not match.\n% Enrollment aborted.'; return finish(); }; return { out: '', ask: 'Re-enter password: ', secret: true }; };
  return { out: `${pre}%\n% Start certificate enrollment .. \n% Create a challenge password. You will need to verbally provide this\n   password to the CA Administrator in order to revoke your certificate.\n   For security reasons your password will not be saved in the configuration.\n   Please make a note of it.\n`, ask: 'Password: ', secret: true };
}
function ecGen(S, a) {
  const r = R_(S); let label = null, size = null;
  for (let i = 0; i < a.length; i++) { const k = a[i].toLowerCase(); if (k === 'label') label = a[++i]; else if (k === 'keysize') size = +a[++i]; else if (k === 'exportable') continue; else return INV; }
  if (![256, 384, 521].includes(size)) return '% Key size must be specified : keysize {256 | 384 | 521}';
  if (!label) { if (!r.dom) return '% Please define a domain-name first.'; label = r.host + '.' + r.dom; }
  const make = () => { r.keys[label] = { mod: size, type: 'ec', t: Date.now() }; return `The name for the keys will be: ${label}`; };
  if (r.keys[label]) { S.pending = v => yes(v) ? make() : '% Key generation aborted.'; return { out: `% You already have EC keys defined named ${label}.`, ask: '% Do you really want to replace them? [yes/no]: ' }; }
  return make();
}
V.CMD.conf.push(
  C_('crypto key generate ec', (S, a) => ecGen(S, a), { rest: 1, sub: [['keysize', 'Number of bits in the EC key'], ['label', 'Provide a label'], ['exportable', 'Allow the key to be exported']] }),
  C_('crypto key generate rsa', (S, a) => keyGen(S, a), { rest: 1, sub: [['general-keys', 'Generate a general purpose RSA key pair for signing and encryption'], ['label', 'Provide a label'], ['modulus', 'Provide number of modulus bits on the command line'], ['exportable', 'Allow the key to be exported']] }),
  C_('crypto pki authenticate', (S, a) => pkiAuth(S, a), { rest: 1, ph: 'NOM' }),
  C_('crypto pki enroll', (S, a) => pkiEnroll(S, a), { rest: 1, ph: 'NOM' }),
);

// ================================================================ modes EXEC et EXEC privilégié
const SHOW = [
  C_('show running-config', S => showRun(S), { rest: 1 }),
  C_('show ip interface brief', S => showIpBrief(S)),
  C_('show ip route', (S, a) => showRoute(S, a), { rest: 1, sub: [['vrf', 'Display routes from a VPN Routing/Forwarding instance']] }),
  C_('show vrf', S => showVrf(S), { rest: 1 }),
  C_('show ip interface', (S, a) => showIpIf(S, a), { rest: 1 }),
  C_('show ip access-lists', (S, a) => showAcl(S, a), { rest: 1 }),
  C_('show crypto ikev2 sa', (S, a) => showIkeSa(S, a), { rest: 1, sub: [['detailed', 'Show detailed IKEv2 SA information']] }),
  C_('show crypto ikev2 stats', S => showIkeStats(S), { rest: 1 }),
  C_('show crypto ipsec sa', (S, a) => showIpsecSa(S, a), { rest: 1, sub: [['interface', 'Show info for interface'], ['detail', 'Crypto IPsec SA detail information']] }),
  C_('show crypto session', (S, a) => showSession(S, a), { rest: 1, sub: [['detail', 'Show detailed information']] }),
  C_('show crypto ikev2 proposal', S => showProp(S), { rest: 1 }),
  C_('show crypto isakmp sa', S => showIsaSa(S), { rest: 1 }),
  C_('show crypto isakmp policy', S => showIsaPol(S), { rest: 1 }),
  C_('show crypto ikev2 policy', S => showPol(S), { rest: 1 }),
  C_('show crypto ikev2 profile', S => showProf(S), { rest: 1 }),
  C_('show crypto ipsec transform-set', S => showTset(S), { rest: 1 }),
  C_('show crypto ipsec profile', S => showIpsecProf(S), { rest: 1 }),
  C_('show crypto map', S => showCmap(S), { rest: 1 }),
  C_('show crypto pki certificates', (S, a) => showCerts(S, a), { rest: 1, sub: [['verbose', 'Display in verbose mode']] }),
  C_('show crypto pki trustpoints', (S, a) => showTps(S, a), { rest: 1, sub: [['status', 'Show trustpoint status']] }),
  C_('show crypto key mypubkey rsa', S => showKeys(S, 'rsa'), { rest: 1 }),
  C_('show crypto key mypubkey ec', S => showKeys(S, 'ec'), { rest: 1 }),
  C_('show crypto session brief', S => showSessBrief(S)),
  C_('show crypto ikev2 diagnose error', S => showDiag(S), { rest: 1 }),
  C_('show crypto pki crls', S => showCrls(S), { rest: 1 }),
  C_('show crypto pki certificate map', S => showCertMaps(S), { rest: 1 }),
  C_('show ip sla summary', S => showSlaSum(S)),
  C_('show ip sla statistics', (S, a) => showSlaStats(S, a), { rest: 1 }),
  C_('show track', (S, a) => showTrack(S, a), { rest: 1 }),
  C_('show version', S => showVersion(S)),
  C_('show access-lists', (S, a) => showAcl(S, a), { rest: 1 }),
  C_('show ip nat translations', S => showNat(S)),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1 }),
  C_('show clock', (S, a) => showClock(S, a), { rest: 1, sub: [['detail', 'Display detailed information']] }),
  C_('show ntp associations', S => showNtpAssoc(S), { rest: 1 }),
  C_('show ntp status', S => showNtpStatus(S)),
  C_('show logging', S => showLogging(S)),
];
const EXECC = [...SHOW, C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: '[vrf NOM] A.B.C.D [source <interface>] [size <36-18024>] [df-bit]' }), C_('traceroute', (S, a) => doTrace(S, a), { rest: 1, ph: 'A.B.C.D [source <interface>]' }), C_('terminal length', () => '', { rest: 1 }), C_('exit', S => { S.mode = 'exec'; return ''; })];
const dbgOn = (S, kind) => { const r = R_(S); if (kind === 'pki') { r.dbgPki = true; for (const e of S.L.c.pki) if (e.rn === S.rn) for (const ln of e.msg.split('\n')) r.out.push(stamp(S.rn) + 'CRYPTO_PKI: ' + ln.replace(/^%/, '')); return 'Crypto PKI Trans debugging is on'; } r.dbg = true; for (const e of S.L.c.errs) if (e.rn === S.rn && !/^%SEC/.test(e.msg)) for (const ln of e.msg.split('\n')) r.out.push(/^ /.test(ln) ? ln : ln[0] === '\x01' ? ln.slice(1) : stamp(S.rn) + ln); return 'IKEv2 default debugging is on'; };
const dbgOff = S => { R_(S).dbg = false; R_(S).dbgPki = false; R_(S).dbgEsp = false; return 'All possible debugging has been turned off'; };
V.CMD.exec = [...EXECC, C_('enable', S => { S.mode = 'priv'; return ''; })];
V.CMD.priv = [...EXECC, C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
  C_('clear crypto session', S => { S.L.st.up = {}; V.compute(S.L); return ''; }, { rest: 1 }), C_('clear crypto ikev2 sa', S => { S.L.st.up = {}; V.compute(S.L); return ''; }, { rest: 1 }),
  C_('clear crypto sa', S => { S.L.st.up = {}; V.compute(S.L); return ''; }, { rest: 1 }),
  C_('clear ip nat translation *', S => { R_(S).xlat = []; return ''; }),
  C_('debug crypto ikev2', S => dbgOn(S, 'ike'), { rest: 1 }), C_('debug crypto ipsec', S => { R_(S).dbgEsp = true; return 'Crypto IPSEC debugging is on'; }), C_('debug crypto pki transactions', S => dbgOn(S, 'pki')), C_('debug crypto pki validation', S => dbgOn(S, 'pki')),
  C_('undebug all', dbgOff), C_('no debug all', dbgOff),
  C_('clock set', (S, a) => clockSet(S, a), { rest: 1, ph: 'hh:mm:ss <1-31> MONTH <1993-2035>' }),
  C_('write memory', S => { R_(S).startup = V.cfgSig(R_(S)); return 'Building configuration...\n[OK]'; }), C_('copy running-config startup-config', S => { R_(S).startup = V.cfgSig(R_(S)); return 'Destination filename [startup-config]? \nBuilding configuration...\n[OK]'; })];

// ================================================================ aide « ? » et complétion
const HELP = { show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', ping: 'Send echo messages', crypto: 'Encryption module', ikev2: 'Configure IKEv2', ipsec: 'Configure IPSec', pki: 'Public Key components', key: 'Long term key operations', generate: 'Generate new keys', rsa: 'Generate RSA keys', trustpoint: 'Define a CA trustpoint', authenticate: 'Get the certification authority certificate', enroll: 'Request a certificate from a CA', interface: 'Select an interface to configure', ip: 'IP configuration', vrf: 'VRF configuration', definition: 'VRF definition', forwarding: 'Configure forwarding table', tunnel: 'Protocol-over-protocol tunneling', 'access-list': 'Named access-list', proposal: 'Define IKEv2 proposals', policy: 'Define IKEv2 policies', keyring: 'Define IKEv2 keyring', profile: 'Define IKEv2 profiles', 'transform-set': 'Define transform and settings', map: 'Enter a crypto map', session: 'Crypto session', sa: 'Security associations', encryption: 'Set encryption algorithm', integrity: 'Set integrity hash algorithm', prf: 'Set pseudo random function algorithm', group: 'Set the Diffie-Hellman group', peer: 'Configure a Peer and associated keys', address: 'IP address', 'pre-shared-key': 'pre-shared key', match: 'Match values', identity: 'Specify IKE identity to use', authentication: 'Set authentication method', set: 'Set values', debug: 'Debugging functions', clear: 'Reset functions', route: 'Establish static routes', nat: 'NAT configuration', 'access-group': 'Specify access control for packets', destination: 'destination of tunnel', source: 'source of tunnel packets', protection: 'Enable tunnel protection', mode: 'tunnel encapsulation method', ntp: 'Configure NTP', server: 'Configure NTP server', clock: 'Manage the system clock', dpd: 'Enable IKE liveness check for peers', certificates: 'Show certificates', trustpoints: 'Show trustpoints', 'revocation-check': 'Revocation checking options', 'subject-name': 'Subject Name', 'subject-alt-name': 'Subject Alternative Name', rsakeypair: 'Specify rsakeypair label', enrollment: 'Enrollment parameters', url: 'CA server enrollment URL', domain: 'IP DNS Resolver', host: 'Add an entry to the ip hostname table', timezone: 'Configure time zone', logging: 'Show the contents of logging buffers', 'running-config': 'Current operating configuration', associations: 'NTP associations', status: 'NTP status', detailed: 'Show detailed IKEv2 SA information', 'mypubkey': 'Show public keys associated with this router', isakmp: 'Configure ISAKMP (IKEv1) policy', hash: 'Set hash algorithm', lifetime: 'Set lifetime', fragmentation: 'Enable IKEv2 fragmentation', keepalive: 'Set NAT keepalive interval', size: 'Datagram size', 'df-bit': 'Set DF bit in IP header', interface: 'Select an interface to configure', ec: 'Generate EC keys for ECDSA', traceroute: 'Trace route to destination', sla: 'IP Service Level Agreement', schedule: 'IP SLA Entry Scheduler', track: 'Object tracking', certificate: 'Certificate map', brief: 'Brief information', diagnose: 'Shows IKEv2 diagnostic information', crls: 'Show Certificate Revocation Lists', version: 'System hardware and software status', summary: 'IP SLA Statistics Summary', statistics: 'Statistics' };
function words(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tok(line); let list = CMD[S.mode] || [];
  if (V.isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'do' && (t.length > 1 || ends)) { t = t.slice(1); list = CMD.priv; }
  if (V.isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'no' && (t.length > 1 || ends)) t = t.slice(1);
  if (V.isCfg(S.mode) && S.mode !== 'conf' && !(t.length && list.some(c => c.w[0].startsWith(t[0].toLowerCase())))) list = list.concat(CMD.conf.filter(c => c.w[0] !== 'exit' && c.w[0] !== 'end'));
  const prev = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); const o = new Map();
  for (const c of list) { const n = Math.min(prev.length, c.w.length); let ok = true; for (let i = 0; i < n; i++) if (!c.w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; } if (!ok) continue; if (prev.length < c.w.length) { if (c.w[prev.length].startsWith(part)) o.set(c.w[prev.length], HELP[c.w[prev.length]] || ''); } else if (c.rest && prev.length === c.w.length) { (c.sub || []).forEach(([s, d]) => { if (s.startsWith(part)) o.set(s, d); }); if (c.ph && !part) o.set(c.ph, ''); } if (prev.length === c.w.length && !part && !c.ph) o.set('<cr>', ''); }
  return o;
}
function help(S, line) { if (S.pending) return ''; const o = words(S, line); if (!o.size) return '% Unrecognized command'; const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)); const w = Math.max(...ks.map(k => k.length)) + 2; return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n'); }
function complete(S, line) { if (S.pending || /\s$/.test(line) || !line.trim()) return null; const o = [...words(S, line).keys()].filter(k => !/^[<A-Z[]/.test(k)); const t = tok(line), last = t[t.length - 1]; if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' '; return null; }

// ================================================================ coloration des sorties
function classify(t) {
  if (/%CRYPTO-5-SESSION_STATUS: Crypto tunnel is UP|%PKI-6-CERTRET|changed state to up|Trustpoint CA certificate accepted|Success rate is 100|^!!!!!$|Clock is synchronized|^\[OK\]/.test(t)) return 'okk';
  if (/IKEv2-ERROR|%PKI-[0-3]|%PKI-6-CERTREJECT|Crypto tunnel is DOWN|changed state to down|%SEC-6-IPACCESSLOGP|%IKEV2-5-SA_DOWN|Success rate is 0|^U\.U\.U$|^\.\.\.\.\.$|Clock is unsynchronized|^% (Invalid|Incomplete|Ambiguous|Error|Unrecognized|Unable|You must|Passwords|Trustpoint .* not found)/.test(t)) return 'err';
  if (/^\*?\w{3}\s+\d+ [\d:.]+: IKEv2:|CRYPTO_PKI:/.test(t)) return 'dbg';
  if (/^\*?\w{3}\s+\d+ [\d:.]+: %/.test(t)) return 'log';
  if (/^\s*\^$/.test(t)) return 'err';
  return null;
}

// ================================================================ onglets et topologie
function tabInfo(L, rn) { const n = L.c.sa.filter(s => s.a === rn || s.b === rn).length, st = Object.values(L.c.byPol).some(s => s.stale && (s.a === rn || s.b === rn)) && Object.keys(L.c.byPol).some(k => k.startsWith(rn + '|') && L.c.byPol[k].stale); return { ok: n > 0 && !st, label: st ? 'SA périmée' : n ? `${n} tunnel${n > 1 ? 's' : ''}` : 'aucun tunnel' }; }
const legend = '<span class="full">tunnel IPsec UP</span><span class="stuck">tunnel configuré, DOWN</span><span class="idle">lien Internet</span><span class="down">lien coupé ou éteint</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  const P = lab.pos, [cx, cy] = P.INET, bend = lab.bend || 80; let s = '';
  const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let wan = '', lbl = '';
  for (const rn of Object.keys(L.R)) {
    const p = P[rn];
    V.wanIfs(L, rn).forEach((ifn, k) => {
      const w = L.R[rn].ifs[ifn], cls = w && !w.shut && !V.isCut(L, rn, ifn) ? 'idle' : 'down', lab2 = V.wanIfs(L, rn).length > 1 ? ` · ${ifn}` : '';
      if (V.natted(L, rn, ifn)) {
        const g = P['CGNAT'] || [p[0], cy]; wan += `<line x1="${p[0]}" y1="${p[1]}" x2="${g[0]}" y2="${g[1]}" class="lk ${cls}"/><line x1="${g[0]}" y1="${g[1]}" x2="${cx}" y2="${cy}" class="lk idle"/>`;
        const m = at(p, g, 0.55); lbl += `<text x="${(m[0] + 10).toFixed(1)}" y="${(m[1] + 4).toFixed(1)}" class="tsn" style="text-anchor:start">${w && w.ip != null ? n2ip(w.ip) : ''}${esc(lab2)}</text>`;
        const m2 = at(g, [cx, cy], 0.45); lbl += `<text x="${m2[0].toFixed(1)}" y="${(m2[1] - 9).toFixed(1)}" class="tsn">${n2ip(V.pubOf(L, rn, ifn))}</text>`;
      } else {
        wan += `<line x1="${p[0]}" y1="${p[1]}" x2="${cx}" y2="${cy}" class="lk ${cls}"/>`;
        const m = at(p, [cx, cy], 0.6), right = p[0] > cx;
        lbl += `<text x="${(m[0] + (right ? 9 : -9)).toFixed(1)}" y="${(m[1] + 4).toFixed(1)}" class="tsn" style="text-anchor:${right ? 'start' : 'end'}">${n2ip(V.pubOf(L, rn, ifn))}${esc(lab2)}</text>`;
      }
    });
  }
  s += wan + `<g class="inet"><ellipse cx="${cx}" cy="${cy}" rx="86" ry="34"/><text x="${cx}" y="${cy + 5}">Internet</text></g>`;
  if (L.spec.cgnat) { const [x, y] = P.CGNAT; s += `<g class="cgn"><rect x="${x - 40}" y="${y - 15}" width="80" height="30" rx="8"/><text x="${x}" y="${y + 4}">CGNAT</text></g>`; }
  for (const h of L.spec.inet || []) { const q = P[h.name]; if (!q) continue; const [x, y] = q; s += `<line x1="${x}" y1="${y}" x2="${cx}" y2="${cy}" class="lk idle"/><g class="vpn-srv"><rect x="${x - 20}" y="${y - 16}" width="40" height="32" rx="5"/><path d="M${x - 12},${y - 6}h24M${x - 12},${y + 2}h24"/></g><text x="${x}" y="${y + 32}" class="tnm sm">${esc(h.name)}</text><text x="${x}" y="${y + 45}" class="trid">${h.ip}</text>`; }
  s += lbl;
  for (const h of lab.hosts || []) { const [x, y] = P[h.name]; const [rx, ry] = P[h.r]; s += `<line x1="${x}" y1="${y}" x2="${rx}" y2="${ry}" class="lk full lan"/><g class="hostg"><rect x="${x - 22}" y="${y - 15}" width="44" height="30" rx="6"/><path d="M${x - 9},${y + 20}h18"/></g><text x="${x}" y="${y + 38}" class="tnm sm">${esc(h.name)}</text><text x="${x}" y="${y + 52}" class="trid">${h.ip}</text>`; }
  // Tunnels : un arc par paire d'interfaces, écarté du nuage Internet ; plusieurs tunnels entre deux sites s'écartent davantage
  const drawn = new Set(), perPair = {};
  for (const rn of Object.keys(L.R)) for (const p of L.c.pol[rn]) {
    const own = V.owner(L, p.peer); if (!own || !P[own.rn]) continue; const Y = own.rn;
    const q = (L.c.pol[Y] || []).find(z => z.peer === V.pubOf(L, rn, p.lif) && z.lif === own.ifn);
    const k = [rn + ':' + p.ifn, Y + ':' + (q ? q.ifn : '?:' + own.ifn)].sort().join('~'); if (drawn.has(k)) continue; drawn.add(k);
    const pk = [rn, Y].sort().join(); const idx = perPair[pk] = (perPair[pk] || 0) + 1;
    const raw = L.c.byPol[rn + '|' + p.ifn + '|' + (p.seq || '')] || (q ? L.c.byPol[Y + '|' + q.ifn + '|' + (q.seq || '')] : null);
    const live = raw && !raw.stale ? raw : null, stale = raw && raw.stale;
    const a = P[rn], b = P[Y], mid = at(a, b, 0.5); let nx = mid[0] - cx, ny = mid[1] - cy; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    const bk = bend * (idx === 1 ? 1 : idx === 2 ? -0.6 : 1.6), c = [mid[0] + nx * bk, mid[1] + ny * bk];
    const off = (qq) => { const dx = c[0] - qq[0], dy = c[1] - qq[1], d = Math.hypot(dx, dy) || 1; return [qq[0] + dx / d * 28, qq[1] + dy / d * 28]; };
    const a2 = off(a), b2 = off(b), d = `M${a2[0].toFixed(1)},${a2[1].toFixed(1)} Q${c[0].toFixed(1)},${c[1].toFixed(1)} ${b2[0].toFixed(1)},${b2[1].toFixed(1)}`;
    const dir = bk < 0 ? -1 : 1, top = [0.25 * a2[0] + 0.5 * c[0] + 0.25 * b2[0] + nx * 14 * dir, 0.25 * a2[1] + 0.5 * c[1] + 0.25 * b2[1] + ny * 14 * dir + 4];
    const name = p.kind === 'vti' && (perPair[pk] > 1 || (L.c.pol[rn].filter(z => z.kind === 'vti').length > 1)) ? longIf(p.ifn).replace('Tunnel', 'Tu') + ' · ' : '';
    const txt = live ? `${name}IPsec UP${live.nt ? ' · NAT-T 4500' : ''}${live.auth && Object.values(live.auth).includes('RSA') ? ' · certificats' : ''}` : stale ? `${name}SA périmée (pas de DPD)` : `${name}tunnel DOWN`;
    s += `<path d="${d}" class="tun ${live ? 'up' : 'down'}"${live ? '' : ` style="stroke:var(--${stale ? 'red, #d14' : 'amber'});opacity:.85"`}/>${live ? `<circle r="5" class="tpk"><animateMotion dur="2.2s" repeatCount="indefinite" path="${d}"/></circle>` : ''}<text x="${top[0].toFixed(1)}" y="${top[1].toFixed(1)}" class="tunl ${live ? 'up' : ''}"${live ? '' : ` style="fill:var(--${stale ? 'red, #d14' : 'amber'})"`}>${esc(txt)}</text>`;
  }
  for (const rn of Object.keys(L.R)) { const [x, y] = P[rn]; const n = L.c.sa.filter(z => z.a === rn || z.b === rn).length; s += `<g class="tnode ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 10}" r="42" fill="transparent"/>${RT(x, y, 26, n ? 'asbr' : '')}<text x="${x}" y="${y + 44}" class="tnm">${rn}</text><text x="${x}" y="${y + 59}" class="trid">${(lab.lanOf || {})[rn] || ''}</text></g>`; }
  svg.innerHTML = s;
}

G.ENGINE = {
  createLab: V.createLab, snapshot: V.snapshot, restore: V.restore, api: V.api,
  session: V.session, prompt: V.prompt, exec: V.exec, help, complete, classify, tabInfo, legend, drawTopo, n2ip, ip2n,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
