/* Uptime — cours CCIE Multicast : postes Debian (émetteurs et récepteurs, IPv4 et IPv6), topologie SVG et adaptateur officiel G.ENGINE.
   Espace de noms : G.XMC. */
(function (G) {
'use strict';
const NS = G.XMC, { ip2n, n2ip, bits, netOf, pk, lpad, isMc, two, mcMac, hostsOf, up, owner, walk, ownsRp, compute, segKey, isG6, p6, f6, R_, tok } = NS;

// ---------------------------------------------------------------- hôtes Debian 13 : émetteurs et récepteurs
const SHC = ['cat', 'clear', 'exit', 'help', 'hostname', 'ip', 'iperf', 'ping', 'pkill', 'sudo', 'sysctl', 'tcpdump', 'whoami'];
const qOf = (S, h) => S.L.c.qr[NS.F4.hostSeg(h)], q6Of = (S, h) => S.L.c6.qr[NS.F6.hostSeg(h)];
const hv = (S, h, w) => { const q = qOf(S, h); return Math.min(h.force || 3, q ? q.i.igv : 3, w && w.v || 3); };
const sw = (S, h) => { const x = NS.portOf(S.L, h.name); return x ? S.L.c.snoop[x.w.name] : null; };
const joined = h => [...new Set(h.want.map(w => w.g))];
const ts = k => { const d = new Date(Date.now() + k * 1000); return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(104233 + k * 3571 % 890000).padStart(6, '0')}`; };
const aTxt = a => typeof a === 'string' ? f6(a) : n2ip(a), grp = t => isG6(t) ? (NS.isMc6(p6(t)) ? p6(t) : null) : isMc(ip2n(t)) ? ip2n(t) : null;
function shIperf(S, a) {
  const h = R_(S), o = {}; for (let i = 0; i < a.length; i++) { const w = a[i]; if (/^-[suV]+$/.test(w)) { for (const c of w.slice(1)) o[c] = 1; } else if (w === '-D') o.D = 1; else if (/^-(c|B|H|T|t|b|i|p|l)$/.test(w)) { if (a[i + 1] == null) return `iperf: option requires an argument -- '${w[1]}'`; o[w[1]] = a[++i]; } else if (w === '--ssm-host') o.H = a[++i]; else return `iperf: ignoring extra argument -- ${w}\nUsage: iperf [-s|-c host] [options]`; }
  if (!o.s && !o.c) return 'Usage: iperf [-s|-c host] [options]\nTry `iperf --help\' for more information.'; if (!o.u) return '(simulateur) Le multicast ne fonctionne qu\'en UDP : ajoute l\'option -u.';
  const num = b => { const m = /^([\d.]+)([kKmM]?)$/.exec(b || '1M'); return m ? Math.round(+m[1] * (/m/i.test(m[2]) ? 1000 : m[2] ? 1 : .001)) : 1000; }, dur = Math.min(10, +(o.t || 5) || 5), dst = (o.c || o.B || '').split('%')[0], g = grp(dst), six = isG6(dst), me = six ? h.ip6 : h.ip, line = '------------------------------------------------------------';
  if (g == null) return `(simulateur) Donne une adresse de groupe multicast, par exemple 239.10.1.9 ou ff0e::109 (avec -V).`; if (six && !o.V) return '(simulateur) Avec une adresse IPv6, ajoute l\'option -V.'; if (me == null) return 'connect failed: Network is unreachable';
  if (o.c) {
    const ttl = +(o.T || 1), k = num(o.b); S.L.st.pings = S.L.st.pings.filter(p => !(p.ip === me && p.g === g)); if (ttl > 1) S.L.st.pings.push({ ip: me, g, until: Date.now() + 180000, kbps: k, host: true }); compute(S.L);
    return [line, `Client connecting to ${dst}, UDP port ${o.p || 5001}`, 'Sending 1470 byte datagrams, IPG target: ' + (1470 * 8 / k * 1000).toFixed(2) + ' us (kalman adjust)', `Setting multicast TTL to ${ttl}`, 'UDP buffer size:  208 KByte (default)', line, `[  1] local ${aTxt(me)} port 41622 connected with ${dst} port ${o.p || 5001}`, '[ ID] Interval       Transfer     Bandwidth', `[  1] 0.0000-${dur}.0000 sec  ${(k * dur / 8 / 1024).toFixed(2)} MBytes  ${(k / 1000).toFixed(2)} Mbits/sec`, `[  1] Sent ${Math.round(k * 1000 * dur / 8 / 1470)} datagrams`].join('\n');
  }
  const gs = aTxt(g), src = o.H && grp(o.H) == null && (p6(o.H) || ip2n(o.H)) ? (isG6(o.H) ? f6(p6(o.H)) : o.H) : null, w = { g: gs, src, by: 'iperf', ...(six ? {} : { v: 3 }) };
  if (o.D) { h.want = h.want.filter(x => !(x.g === gs && x.by === 'iperf')); h.want.push(w); compute(S.L); return `Running Iperf Server as a daemon\nThe Iperf daemon process ID : 2417`; }
  h.want.push(w); compute(S.L); const got = S.L.c.rx[h.name + '|' + gs] || [], C = six ? S.L.c6 : S.L.c, st = C.src.filter(x => x.g === g && got.includes(x.s) && (!src || aTxt(x.s) === src)); h.want.splice(h.want.indexOf(w), 1); compute(S.L);
  const O = [line, `Server listening on UDP port ${o.p || 5001}`, src ? `Joining multicast (S,G)=${src},${gs} w/iface eth0` : `Joining multicast group  ${gs}`, 'Server set to single client traffic mode (per multicast receive)', 'UDP buffer size:  208 KByte (default)', line]; if (!st.length) { O.push(`^C  (${dur} s d'écoute : aucun datagramme reçu)`); return O.join('\n'); }
  st.forEach((x, i) => { O.push(`[  ${i + 1}] local ${gs} port ${o.p || 5001} connected with ${aTxt(x.s)} port 41622`, ...(i ? [] : ['[ ID] Interval       Transfer     Bandwidth        Jitter   Lost/Total Datagrams'])); for (let k = 0; k < Math.min(3, dur); k++) O.push(`[  ${i + 1}] ${k}.0000-${k + 1}.0000 sec  ${(x.kbps / 8).toFixed(0)} KBytes  ${(x.kbps / 1000).toFixed(2)} Mbits/sec   0.0${21 + k} ms 0/${Math.max(1, Math.round(x.kbps * 125 / x.size))} (0%)`); }); return O.join('\n');
}
// Tout ce que voit la carte réseau : IGMP, MLD, Hello PIM, flux demandés ou inondés
function shDump(S, a) {
  const h = R_(S), L = S.L, v = a.some(x => /^-\w*v/.test(x)), e = a.some(x => /^-\w*e/.test(x)); let n = 8; const w = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-c') n = Math.min(16, +a[++i] || 8); else if (/^-\w*i$/.test(a[i])) i++; else if (!a[i].startsWith('-')) w.push(a[i]); }
  const f = w.join(' ').replace(/['"]/g, ''), all = !f, six = /ip6|icmp6/.test(f), four = /igmp|^ip |^ip$/.test(f), q = qOf(S, h), so = sw(S, h), sq = q ? { ip: q.i.ip, v: q.i.igv } : so && so.q, o = [], me = n2ip(h.ip), rtm = '00:1e:7a:3c:0a:01', mac = (s, d, l, t = 'IPv4 (0x0800)') => e ? `${s} > ${d}, ethertype ${t}, length ${l}: ` : ''; let k = 0;
  const acc = NS.wants(L, h);
  if ((all && !six) || /igmp/.test(f)) { if (sq) o.push(`${ts(k)} ${mac(rtm, '01:00:5e:00:00:01', 60)}IP ${n2ip(sq.ip)} > 224.0.0.1: igmp query v${sq.v}`); for (const x of h.want) { if (isG6(x.g) || !sq) continue; const vv = q ? hv(S, h, x) : Math.min(x.v || 3, sq.v), t = ts(k += 2); if (vv === 3) o.push(`${t} ${mac(h.mac, '01:00:5e:00:00:16', 54)}IP ${me} > 224.0.0.22: igmp v3 report, 1 group record(s)${v ? ` [gaddr ${x.g} ${x.src ? `is_in { ${x.src} }` : 'is_ex { }'}]` : ''}`); else o.push(`${t} ${mac(h.mac, mcMac(ip2n(x.g)), 46)}IP ${me} > ${x.g}: igmp v2 report ${x.g}`); } }
  if (h.ip6 && ((all && !four) || /icmp6/.test(f))) { const q6 = q6Of(S, h), ll = f6(NS.llHost(h)); if (q6) o.push(`${ts(k)} ${mac(rtm, '33:33:00:00:00:01', 90, 'IPv6 (0x86dd)')}IP6 ${f6(NS.llOf(q6.r, q6.i))} > ff02::1: HBH ICMP6, multicast listener query v2 [gaddr ::], length 28`); for (const x of h.want) if (isG6(x.g)) o.push(x.v === 1 ? `${ts(k += 2)} ${mac(h.mac, NS.mac6(p6(x.g)), 86, 'IPv6 (0x86dd)')}IP6 ${ll} > ${x.g}: HBH ICMP6, multicast listener reportmax resp delay: 0 addr: ${x.g}, length 24` : `${ts(k += 2)} ${mac(h.mac, '33:33:00:00:00:16', 90, 'IPv6 (0x86dd)')}IP6 ${ll} > ff02::16: HBH ICMP6, multicast listener report v2, 1 group record(s)${v ? ` [gaddr ${x.g} ${x.src ? `is_in { ${x.src} }` : 'is_ex { }'}]` : ''}, length ${x.src ? 44 : 28}`); }
  const gf = (/(?:host|dst|net)\s+([0-9a-f.:]+)/i.exec(f) || [])[1];
  if (all || /udp|multicast|host|dst|^ip6?$/.test(f)) {
    const fl = []; for (const F of [NS.F4, NS.F6]) { if ((F.id === 6 && four) || (F.id === 4 && six)) continue; const seg = F.hostSeg(h), C = F.C(L); if (seg == null) continue; for (const s of h.send) if (F.mine(s.g)) fl.push([aTxt(F.hostIp(h)), s.g, h.mac, F]); const seen = new Set(); for (const x of [...C.src.filter(z => z.seg === seg && z.id !== h.name), ...C.tx.filter(z => F.key(L.R[z.rn].ifs[z.ifn]) === seg)]) { const g = aTxt(x.g), key = x.s + g; if (seen.has(key) || !NS.swOk(L, h.name, g)) continue; seen.add(key); fl.push([aTxt(x.s), g, rtm, F]); } }
    for (const [s, g, m, F] of fl) if (!gf || gf.toLowerCase() === g || gf === s) for (let i = 0; i < 2; i++) o.push(`${ts(k)} ${e ? mac(m, F.id === 6 ? NS.mac6(p6(g)) : mcMac(ip2n(g)), 1370, F.id === 6 ? 'IPv6 (0x86dd)' : undefined) : ''}IP${F.id === 6 ? '6' : ''} ${s}.40112 > ${g}.5004: UDP, length 1328`);
  }
  const O = o.slice(0, n); return [`tcpdump: ${v ? '' : 'verbose output suppressed, use -v[v]... for full protocol decode\n'}listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes`, ...O, O.length < n ? '^C' : '', `${O.length} packets captured`, `${O.length} packets received by filter`, '0 packets dropped by kernel'].filter(x => x !== '').join('\n');
}
function shExec(S, line) {
  let t = tok(line); const h = R_(S), root = t[0] === 'sudo'; if (root) t = t.slice(1); if (!t.length) return { out: '' }; const [c, ...a] = t, ok = out => ({ out }), g4 = joined(h).filter(g => !isG6(g)), g6 = joined(h).filter(isG6);
  switch (c) {
    case 'help': return ok('Hôte Debian 13. Commandes simulées :\n  ip -br addr | ip route | ip -6 route | ip maddr show dev eth0      adresses, routes, groupes rejoints\n  sudo tcpdump -ni eth0 [-e] [-v] [-c N] igmp|icmp6|udp|ip6           écouter le réseau\n  iperf -s -u -B GROUPE [-V] [-H SOURCE] [-D]                         rejoindre un groupe et mesurer (-V : IPv6, -D : arrière-plan)\n  iperf -c GROUPE -u -T TTL [-V] [-b 2M]                              émettre vers un groupe\n  pkill iperf                                                         quitter les groupes rejoints avec iperf\n  sudo sysctl -w net.ipv4.conf.eth0.force_igmp_version=2              (0 = automatique)');
    case 'clear': return { clear: true }; case 'exit': return ok('(simulateur) Ferme plutôt l\'onglet du terminal.'); case 'whoami': return ok(root ? 'root' : 'quentin'); case 'hostname': return ok(h.host);
    case 'ip': {
      const w = a.filter(x => !x.startsWith('-')), br = a.includes('-br') || a.includes('-brief'), o6 = a.includes('-6'), k = w[0] || '', ll = f6(NS.llHost(h)), p64 = h.ip6 && f6(NS.net6(h.ip6, 64)) + '/64';
      if (k && 'maddress'.startsWith(k) && k.startsWith('m')) return ok(['2:\teth0', ...['01:00:5e:00:00:01', ...g4.map(g => mcMac(ip2n(g))), ...(h.ip6 ? ['33:33:00:00:00:01', ...g6.map(g => NS.mac6(p6(g)))] : [])].map(m => '\tlink  ' + m), ...(o6 ? [] : [...g4, '224.0.0.1'].map(g => '\tinet  ' + g)), ...(h.ip6 ? [...g6, 'ff02::1'].map(g => '\tinet6 ' + g) : [])].join('\n'));
      if (k && 'address'.startsWith(k)) return ok(br ? `lo               UNKNOWN        127.0.0.1/8 ::1/128 \neth0             UP             ${n2ip(h.ip)}/${bits(h.mask)} ${h.ip6 ? f6(h.ip6) + '/64 ' : ''}${ll}/64 ` : `2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    link/ether ${h.mac} brd ff:ff:ff:ff:ff:ff\n    inet ${n2ip(h.ip)}/${bits(h.mask)} brd ${n2ip((h.ip | ~h.mask) >>> 0)} scope global eth0\n       valid_lft forever preferred_lft forever${h.ip6 ? `\n    inet6 ${f6(h.ip6)}/64 scope global \n       valid_lft forever preferred_lft forever` : ''}\n    inet6 ${ll}/64 scope link \n       valid_lft forever preferred_lft forever`);
      if (k && 'route'.startsWith(k)) return ok(o6 ? `${p64 ? p64 + ' dev eth0 proto kernel metric 256 pref medium\n' : ''}fe80::/64 dev eth0 proto kernel metric 256 pref medium${h.gw6 ? `\ndefault via ${h.gw6} dev eth0 metric 1024 pref medium` : ''}` : (h.gw != null ? `default via ${n2ip(h.gw)} dev eth0 onlink \n` : '') + `${pk(netOf(h.ip, h.mask), h.mask)} dev eth0 proto kernel scope link src ${n2ip(h.ip)} `); return ok(`Object "${k}" is unknown, try "ip help".`);
    }
    case 'cat': { if (/^\/proc\/net\/igmp$/.test(a[0] || '')) { const rev = g => { const n = ip2n(g); return [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24].map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(''); }; return ok([`Idx\tDevice    : Count Querier\tGroup    Users Timer\tReporter`, `2\teth0      : ${lpad(g4.length + 1, 5)}      V${hv(S, h)}`, ...[...g4, '224.0.0.1'].map(g => `\t\t\t\t${rev(g)}     1 0:00000000\t\t${g === '224.0.0.1' ? 0 : 1}`)].join('\n')); } const f = h.files[a[0]]; return ok(f != null ? f : a[0] ? `cat: ${a[0]}: No such file or directory` : ''); }
    case 'sysctl': { const x = a.filter(z => z !== '-w').join(' ').replace(/\s*=\s*/, '='), m = /^net\.ipv4\.conf\.(eth0|all)\.force_igmp_version(?:=(\d))?$/.exec(x); if (!m) return ok(x ? `sysctl: cannot stat /proc/sys/${x.split('=')[0].replace(/\./g, '/')}: No such file or directory` : 'usage: sysctl [options] [variable[=value] ...]'); if (m[2] != null) { if (!root) return ok(`sysctl: permission denied on key "${x.split('=')[0]}"`); if (+m[2] > 3) return ok('sysctl: setting key: Invalid argument'); h.force = +m[2]; compute(S.L); } return ok(`net.ipv4.conf.${m[1]}.force_igmp_version = ${h.force}`); }
    case 'iperf': return ok(shIperf(S, a)); case 'pkill': if (a[0] !== 'iperf') return ok(''); h.want = h.want.filter(w => w.by !== 'iperf'); compute(S.L); return ok('');
    case 'tcpdump': return ok(root ? shDump(S, a) : 'tcpdump: eth0: You don\'t have permission to perform this capture on that device\n(socket: Operation not permitted)');
    case 'ping': {
      const w = a.filter((x, i) => !x.startsWith('-') && !/^-[cItWw]$/.test(a[i - 1] || ''))[0] || '', six = isG6(w), d = six ? p6(w) : ip2n(w); if (d == null) return ok('ping: usage error: Destination address required'); const T = aTxt(d), hd = `PING ${T}${six ? '' : ` (${T})`} 56${six ? '' : '(84)'} data bytes`, st = (n, l) => `\n--- ${T} ping statistics ---\n4 packets transmitted, ${n} received, ${l}% packet loss, time 3005ms`;
      if (six ? NS.isMc6(d) : isMc(d)) return ok(`${hd}\n^C${st(0, 100)}\n(simulateur) Un hôte Linux ne répond pas à un ping multicast par défaut : utilise iperf.`); let y;
      if (six) { const q = h.ip6 && ((S.L.c6.segs[NS.F6.hostSeg(h)] || { rt: [] }).rt[0]); y = h.ip6 && (NS.net6(d, 64) === NS.net6(h.ip6, 64) || (q && NS.walk6(S.L, q.r.name, d).ok)); } else { const g = h.gw != null && owner(S.L, h.gw); y = netOf(d, h.mask) === netOf(h.ip, h.mask) || (g && walk(S.L, g.r.name, d).ok); }
      return ok(hd + '\n' + (y ? [1, 2, 3, 4].map(i => `64 bytes from ${T}: icmp_seq=${i} ttl=62 time=1.${i}2 ms`).join('\n') : '') + st(y ? 4 : 0, y ? 0 : 100));
    }
    case 'vlc': case 'ffplay': return ok('(simulateur) Pas d\'affichage graphique ici : utilise iperf ou tcpdump.');
  }
  return ok(`-bash: ${c}: command not found`);
}
function shComplete(S, line) { if (/\s$/.test(line) || !line.trim()) return null; const t = line.split(/\s+/), last = t[t.length - 1], n = t.filter(Boolean).length, l = n === 1 || (t[0] === 'sudo' && n === 2) ? SHC : t.includes('tcpdump') ? ['igmp', 'icmp6', 'udp', 'eth0'] : t.includes('ip') ? ['address', 'route', 'maddr', 'show', 'dev', 'eth0'] : ['/proc/net/igmp', ...Object.keys(R_(S).files)], m = l.filter(x => x.startsWith(last)); return m.length === 1 ? line.slice(0, line.length - last.length) + m[0] + ' ' : null; }

// ---------------------------------------------------------------- topologie SVG
const legend = '<span class="full">voisins PIM</span><span class="stuck">PIM d\'un seul côté</span><span class="idle">lien sans PIM</span><span class="xmc-lg">flux IPv4</span><span class="xmc-lg6">flux IPv6</span>';
// Interfaces de routeur par lesquelles un flux sort réellement, par famille
const flows = (L, F) => new Set(F.C(L).tx.map(x => x.rn + ':' + x.ifn));
function lbl(lab, id, x, y, esc, tag, dy = 42, more = '') {
  const rn = id + more, side = (lab.side || {})[id]; if (!side) return `<text x="${x}" y="${y + dy}" class="tnm">${esc(rn)}</text><text x="${x}" y="${y + dy + 15}" class="trid">${esc(tag)}</text>`;
  if (side === 'a') return `<text x="${x}" y="${y - (tag ? 46 : 32)}" class="tnm">${esc(rn)}</text><text x="${x}" y="${y - 31}" class="trid">${esc(tag)}</text>`;
  const tx = side === 'l' ? x - 38 : x + 38, an = `style="text-anchor:${side === 'l' ? 'end' : 'start'}"`; return `<text x="${tx}" y="${y + 2}" class="tnm" ${an}>${esc(rn)}</text><text x="${tx}" y="${y + 17}" class="trid" ${an}>${esc(tag)}</text>`;
}
function hostSvg(L, lab, id, x, y, sel, esc) {
  const h = L.R[id] || L.H[id], w = joined(h), got = w.filter(g => (L.c.rx[id + '|' + g] || []).length), st = w.length ? got.length === w.length ? 'on' : got.length ? 'part' : 'off' : h.send.length ? 'src' : 'idle', term = !!L.R[id];
  const ico = h.send.length && !w.length ? `<rect x="${x - 17}" y="${y - 11}" width="24" height="20" rx="4"/><path d="M${x + 7},${y - 4} l11,-6 v18 l-11,-6z"/>` : `<rect x="${x - 19}" y="${y - 15}" width="38" height="24" rx="4"/><path d="M${x - 8},${y + 15} h16 M${x},${y + 9} v6"/>${st === 'on' ? `<path class="xmc-play" d="M${x - 5},${y - 9} l12,6 l-12,6z"/>` : st === 'off' || st === 'part' ? `<path class="xmc-no" d="M${x - 6},${y - 9} l12,12 M${x + 6},${y - 9} l-12,12"/>` : ''}`;
  return `<g class="xmc-host ${st} ${term ? 'tnode' : ''} ${sel === id ? 'sel' : ''}" ${term ? `data-r="${id}" tabindex="0" role="button" aria-label="Terminal de ${esc(id)}"` : `role="img" aria-label="${esc(id)} : ${{ on: 'reçoit tout', part: 'ne reçoit pas tout', off: 'ne reçoit rien', src: 'émet', idle: 'inactif' }[st]}"`}><circle cx="${x}" cy="${y}" r="28" fill="transparent" stroke="none"/>${ico}${lbl(lab, id, x, y, esc, w.length ? `${got.length}/${w.length} flux` : h.send.length ? h.send.length + ' flux émis' : n2ip(h.ip), 32)}</g>`;
}
function drawTopo(svg, lab, L, sel, RT, esc) {
  const P = lab.pos, A4 = flows(L, NS.F4), A6 = flows(L, NS.F6); let s = '';
  for (const a of lab.zones || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="22" class="tar ${a.cls || 'a0'}"/><text x="${a.x + 14}" y="${a.y + 20}" class="tarl">${esc(a.label)}</text>`;
  // Un trait par famille, légèrement décalé, dans le sens du flux
  const line = (x1, y1, x2, y2, cls, f4, f6_) => { const d = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / d * 3, ny = (x2 - x1) / d * 3, one = (f, k, c) => f ? `<line x1="${(f > 0 ? x1 : x2) + nx * k}" y1="${(f > 0 ? y1 : y2) + ny * k}" x2="${(f > 0 ? x2 : x1) + nx * k}" y2="${(f > 0 ? y2 : y1) + ny * k}" class="${c}"/>` : ''; return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${cls}"/>${one(f4, 1, 'xmc-flow')}${one(f6_, -1, 'xmc-flow v6')}`; };
  for (const [a, b] of lab.links || []) {
    const [ra, ia] = a.split(':'), [rb, ib] = b.split(':'), A = L.R[ra], B = L.R[rb], [x1, y1] = P[ra], [x2, y2] = P[rb], fa = A.ifs[ia], fb = B.ifs[ib], nb = [L.c, L.c6].some(c => (c.nbr[ra][ia] || []).some(n => n.r === rb)), dn = !up(L, A, fa) || !up(L, B, fb), dir = X => dn ? 0 : X.has(a) ? 1 : X.has(b) ? -1 : 0;
    const p1 = (r, f) => (f.pim && r.mc) || (r.six.mc && f.pim6 && f.v6.length); s += line(x1, y1, x2, y2, dn ? 'down' : nb ? 'full' : p1(A, fa) || p1(B, fb) ? 'stuck' : 'idle', dir(A4), dir(A6)); const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, steep = Math.abs(x1 - x2) < 60; s += `<text x="${steep ? mx + 9 : mx}" y="${steep ? my + 4 : my - 9}" class="tsn" ${steep ? 'style="text-anchor:start"' : ''}>${n2ip(netOf(fa.ip, fa.mask)).replace(/\.0$/, '') + '/' + bits(fa.mask)}</text>`;
    const near = (x, y, X, Y, t) => { const d = Math.hypot(X - x, Y - y), k = 42 / d; s += `<text x="${x + (X - x) * k}" y="${y + (Y - y) * k + (Y < y - 12 ? -7 : 15)}" class="tsn xmc-ifn">${t}</text>`; }; near(x1, y1, x2, y2, ia); near(x2, y2, x1, y1, ib);
  }
  // Réseaux locaux : du routeur (ou du commutateur) vers chaque hôte ou routeur raccordé
  for (const [a, b] of lab.lans || []) {
    const [ra, ia] = a.split(':'), [hb, ib] = b.split(':'), [x1, y1] = P[ra], [x2, y2] = P[hb], r = L.R[ra], h = L.R[hb] || L.H[hb]; let f = [0, 0];
    if (h && h.kind === 'host') f = [NS.F4, NS.F6].map(F => h.send.some(x => F.mine(x.g)) && !joined(h).length ? -1 : [...new Set([...F.C(L).src.map(x => x.g), ...F.C(L).tx.map(x => x.g)])].some(g => NS.copied(L, hb, F.id === 6 ? f6(g) : n2ip(g))) ? 1 : 0);
    else if (h && h.kind === 'router' && ib) f = [4, 6].map(k => L.c && NS.linkFlows(L, hb, ib, 'out').some(x => x.F.id === k) ? -1 : NS.linkFlows(L, hb, ib, 'in').some(x => x.F.id === k) ? 1 : 0); else if (ia) f = [A4, A6].map(X => X.has(a) ? 1 : 0); s += line(x1, y1, x2, y2, 'lan', ...f);
    if (ib && r.kind === 'switch') { const d = Math.hypot(x2 - x1, y2 - y1), k = 44 / d; s += `<text x="${x2 + (x1 - x2) * k}" y="${y2 + (y1 - y2) * k - 6}" class="tsn xmc-ifn">${ib}</text>` }
  }
  for (const id of Object.keys(P)) {
    const r = L.R[id], [x, y] = P[id]; if (L.H[id] || (r && r.kind === 'host')) { s += hostSvg(L, lab, id, x, y, sel, esc); continue; } if (!r) continue;
    if (r.kind === 'switch') { s += `<g class="tnode xmc-sw ${sel === id ? 'sel' : ''}" data-r="${id}" tabindex="0" role="button" aria-label="Terminal de ${esc(id)}"><rect x="${x - 34}" y="${y - 16}" width="68" height="32" rx="7"/><path d="M${x - 20},${y - 5} h30 l-5,-4 M${x + 20},${y + 5} h-30 l5,4"/>${lbl(lab, id, x, y, esc, (lab.tag || {})[id] || '', 36)}</g>`; continue; }
    const rp = r.rps.some(m => ownsRp(L, r, m.rp)) || r.rpC.length + r.arA.length > 0 || r.six.rps.some(m => NS.owns6(L, r, m.rp)); s += `<g class="tnode ${sel === id ? 'sel' : ''}" data-r="${id}" tabindex="0" role="button" aria-label="Terminal de ${esc(id)}"><circle cx="${x}" cy="${y + 8}" r="42" fill="transparent"/>${RT(x, y, 24, rp ? 'dr' : r.mc || r.six.mc ? 'asbr' : '')}${lbl(lab, id, x, y, esc, (lab.tag || {})[id] || '', 42, rp ? ' · RP' : '')}</g>`;
  }
  svg.innerHTML = s;
}

Object.assign(NS, { joined, shExec, shComplete, drawTopo, legend, flowsOf: flows });
G.ENGINE = { createLab: NS.createLab, snapshot: NS.snapshot, restore: NS.restore, tick: NS.tick, session: NS.session, exec: NS.exec, help: NS.help, complete: NS.complete, prompt: NS.prompt, classify: NS.classify, api: NS.api, tabInfo: NS.tabInfo, legend, drawTopo };
})(typeof window !== 'undefined' ? window : globalThis);
