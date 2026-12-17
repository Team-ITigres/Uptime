/* Uptime — cours QoS : shell Debian 13 simulé (iputils ping -Q, iperf3, iproute2 tc, nftables) et adaptateur window.ENGINE
   (terminaux IOS-XE / IOS et Linux, topologie SVG siège ⇄ stade). Le modèle réseau et la CLI Cisco vivent dans sim.js (G.QOS). */
(function (G) {
'use strict';
const Q = G.QOS;
if (!Q) throw new Error('QoS : sim.js doit être chargé avant engine.js');
const HOME = '/home/quentin';

// ================================================================ sessions
function session(L, name) {
  const d = L.D[name]; L.R[name] = L.R[name] || { out: [] };
  if (!d) return { L, rn: name, kind: 'none', noHelpKey: true };
  if (d.kind === 'ios') return Q.iosSession(L, name);
  return { L, rn: name, kind: 'linux', cwd: HOME, noHelpKey: true, code: 0 };
}
function prompt(S) {
  if (S.kind === 'ios') return Q.iosPrompt(S);
  if (S.kind !== 'linux') return '$ ';
  const cwd = S.cwd === HOME ? '~' : S.cwd.startsWith(HOME + '/') ? '~' + S.cwd.slice(HOME.length) : S.cwd;
  return `quentin@${S.L.D[S.rn].host}:${cwd}$ `;
}

// ================================================================ analyse de la ligne bash (guillemets, &&, ;, |)
function lex(line) {
  const t = []; let i = 0, cur = null;
  const push = () => { if (cur !== null) { t.push({ w: cur }); cur = null; } };
  while (i < line.length) {
    const c = line[i];
    if (c === ' ' || c === '\t') { push(); i++; continue; }
    if (c === "'") { const j = line.indexOf("'", i + 1); if (j < 0) return { err: "unexpected EOF while looking for matching `''" }; cur = (cur || '') + line.slice(i + 1, j); i = j + 1; continue; }
    if (c === '"') { const j = line.indexOf('"', i + 1); if (j < 0) return { err: 'unexpected EOF while looking for matching `"\'' }; cur = (cur || '') + line.slice(i + 1, j); i = j + 1; continue; }
    if (c === '\\' && i + 1 < line.length) { cur = (cur || '') + line[i + 1]; i += 2; continue; }
    if (c === '#' && cur === null) break;
    if (line.startsWith('&&', i) || line.startsWith('||', i)) { push(); t.push({ op: line.slice(i, i + 2) }); i += 2; continue; }
    if (c === ';' || c === '|') { push(); t.push({ op: c }); i++; continue; }
    cur = (cur || '') + c; i++;
  }
  push(); return { t };
}
function parse(line) {
  const lx = lex(line); if (lx.err) return { err: lx.err };
  const seq = []; let pipe = [], cmd = [];
  for (const x of lx.t) {
    if (x.op === '|') { if (!cmd.length) return { err: "syntax error near unexpected token `|'" }; pipe.push(cmd); cmd = []; continue; }
    if (x.op) { if (cmd.length) pipe.push(cmd); cmd = []; if (!pipe.length) return { err: `syntax error near unexpected token \`${x.op}'` }; seq.push({ pipe, conn: x.op }); pipe = []; continue; }
    cmd.push(x.w);
  }
  if (cmd.length) pipe.push(cmd); if (pipe.length) seq.push({ pipe, conn: null });
  return { seq };
}

// ================================================================ outils
const fmt2 = (x, d = 2) => (Math.round(x * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d);
function rateParse(s) {
  const m = String(s || '').match(/^(\d+(?:\.\d+)?)([kmgt]?)(bit|bps)?$/i); if (!m) return null;
  const k = { '': 1, k: 1e3, m: 1e6, g: 1e9, t: 1e12 }[m[2].toLowerCase()];
  const unit = (m[3] || 'bit').toLowerCase();
  return Math.round(+m[1] * k * (unit === 'bps' ? 8 : 1)); // tc : « mbps » = mégaoctets par seconde !
}
function rateFmt(bps) { if (bps >= 1e9 && bps % 1e9 === 0) return bps / 1e9 + 'Gbit'; if (bps >= 1e6 && bps % 1e5 === 0) return (bps / 1e6).toString() + 'Mbit'; if (bps >= 1e3) return Math.round(bps / 1e3) + 'Kbit'; return bps + 'bit'; }
function iperfRate(s) { const m = String(s || '').match(/^(\d+(?:\.\d+)?)([KMG]?)$/i); if (!m) return null; return Math.round(+m[1] * { '': 1, k: 1e3, m: 1e6, g: 1e9 }[m[2].toLowerCase()]); }
const HOSTIP = () => Object.fromEntries(Object.entries(Q.HOSTS).map(([k, v]) => [v.ip, k]));
function resolve(name) { if (Q.ip2n(name) != null) return name; const h = Q.HOSTS[name]; return h ? h.ip : null; }
function tosParse(v) { if (v == null) return null; const s = String(v).toLowerCase(); const n = /^0x[0-9a-f]+$/.test(s) ? parseInt(s, 16) : /^\d+$/.test(s) ? +s : null; return n != null && n <= 255 ? n : null; }

// ---------------------------------------------------------------- ping (iputils)
function cmdPing(S, a) {
  const L = S.L, h = L.D[S.rn]; let c = null, tos = 0, size = 56, dst = null;
  for (let k = 0; k < a.length; k++) {
    const w = a[k];
    if (w === '-c') { c = +a[++k]; if (!(c > 0)) return { err: `ping: invalid argument: '${a[k]}'`, code: 1 }; }
    else if (w === '-Q') { tos = tosParse(a[++k]); if (tos == null) return { err: `ping: bad TOS value: ${a[k]}`, code: 2 }; }
    else if (w === '-s') { size = +a[++k]; }
    else if (w === '-i' || w === '-W' || w === '-w') k++;
    else if (w === '-q' || w === '-n' || w === '-4') { /* rien */ }
    else if (w.startsWith('-')) return { err: `ping: invalid option -- '${w.replace(/^-+/, '')}'\nUsage\n  ping [options] <destination>`, code: 2 };
    else dst = w;
  }
  if (!dst) return { err: 'ping: usage error: Destination address required', code: 1 };
  const ip = resolve(dst); if (!ip) return { err: `ping: ${dst}: Name or service not known`, code: 2 };
  const n = c || 4;
  const local = ip.split('.').slice(0, 2).join('.') === h.ip.split('.').slice(0, 2).join('.');
  let rtt = 0.4, jit = 0.1, loss = 0;
  if (!local) {
    const dir = h.site === 'siege' ? 'rt-siege' : 'rt-stade';
    const a1 = Q.probe(L, { dir, dscp: tos >> 2, src: h.ip, dst: ip, proto: 'icmp', sw: Q.HOSTS[h.name].sw, port: Q.HOSTS[h.name].port, kind: Q.HOSTS[h.name].port === 14 ? 'pc' : 'server' });
    const b1 = Q.probe(L, { dir: Q.peerOf(dir), dscp: (a1.d != null ? a1.d : tos >> 2), src: ip, dst: h.ip, proto: 'icmp', local: true });
    rtt = 2 * Q.prop + a1.q + b1.q + 0.6; jit = a1.j + b1.j + 0.1; loss = 1 - (1 - a1.loss) * (1 - b1.loss);
    if (a1.loss >= 1) loss = 1;
    ev(L, 'ping', { h: h.name, ip, tos, dscpWan: a1.d, rtt, loss });
  }
  const out = [`PING ${dst} (${ip}) ${size}(${size + 28}) bytes of data.`]; const times = []; let rec = 0;
  for (let k = 1; k <= n; k++) {
    const lost = loss > 0 && ((k * 7919) % 1000) / 1000 < loss;
    if (lost) continue; rec++;
    const t = Math.max(0.05, rtt + jit * Math.sin(k * 2.3 + L.seq) * 1.2); times.push(t);
    out.push(`${size + 8} bytes from ${ip}: icmp_seq=${k} ttl=${local ? 64 : 62} time=${t < 10 ? fmt2(t, 2) : fmt2(t, 1)} ms`);
  }
  if (!c) out.push('^C');
  const mn = Math.min(...times), mx = Math.max(...times), av = times.reduce((s, x) => s + x, 0) / (times.length || 1);
  const md = Math.sqrt(times.reduce((s, x) => s + (x - av) * (x - av), 0) / (times.length || 1));
  out.push('', `--- ${dst} ping statistics ---`, `${n} packets transmitted, ${rec} received, ${Math.round((n - rec) / n * 100)}% packet loss, time ${(n - 1) * 1000 + 6}ms`);
  if (rec) out.push(`rtt min/avg/max/mdev = ${fmt2(mn, 3)}/${fmt2(av, 3)}/${fmt2(mx, 3)}/${fmt2(md, 3)} ms`);
  return { out: out.join('\n'), code: rec ? 0 : 1 };
}
// ---------------------------------------------------------------- iperf3
function cmdIperf(S, a) {
  const L = S.L, h = L.D[S.rn];
  const o = { c: null, s: false, u: false, b: null, t: 10, tos: 0, P: 1, R: false, l: null, p: 5201 };
  for (let k = 0; k < a.length; k++) {
    const w = a[k];
    if (w === '-c' || w === '--client') o.c = a[++k];
    else if (w === '-s' || w === '--server') o.s = true;
    else if (w === '-u' || w === '--udp') o.u = true;
    else if (w === '-b' || w === '--bitrate') { o.b = iperfRate(a[++k]); if (o.b == null) return { err: `iperf3: error - invalid rate: ${a[k]}`, code: 1 }; }
    else if (w === '-t' || w === '--time') { o.t = +a[++k]; if (!(o.t > 0 && o.t <= 86400)) return { err: 'iperf3: error - test duration valid values are between 0 and 86400 seconds', code: 1 }; }
    else if (w === '-S' || w === '--tos') { o.tos = tosParse(a[++k]); if (o.tos == null) return { err: 'iperf3: error - bad TOS value (must be between 0 and 255 inclusive)', code: 1 }; }
    else if (w === '--dscp') { const v = a[++k]; const n = /^\d+$/.test(v || '') ? +v : Q.dscpParse(String(v || '').toLowerCase()); if (n == null || n > 63) return { err: 'iperf3: error - bad DSCP value (must be between 0 and 63 inclusive, or a valid symbolic value)', code: 1 }; o.tos = n << 2; }
    else if (w === '-P' || w === '--parallel') { o.P = +a[++k]; if (!(o.P >= 1 && o.P <= 128)) return { err: 'iperf3: error - number of parallel streams too large (maximum = 128)', code: 1 }; }
    else if (w === '-R' || w === '--reverse') o.R = true;
    else if (w === '-l' || w === '--length') o.l = +a[++k];
    else if (w === '-p' || w === '--port') o.p = +a[++k];
    else if (w === '-i' || w === '--interval' || w === '-w' || w === '-M') k++;
    else if (w === '-4' || w === '-V' || w === '--verbose' || w === '-J') { /* rien */ }
    else return { err: `iperf3: invalid option -- '${w.replace(/^-+/, '')}'\nUsage: iperf3 [-s|-c host] [options]\n       iperf3 [-h|--help] [-v|--version]`, code: 1 };
  }
  if (o.s) { if (h.iperfSrv) return { err: 'iperf3: error - unable to start listener for connections: Address already in use\niperf3: exiting', code: 1 }; return { out: '-----------------------------------------------------------\nServer listening on 5201 (test #1)\n-----------------------------------------------------------\n^C\niperf3: interrupt - the server has terminated', code: 0 }; }
  if (!o.c) return { err: 'iperf3: parameter error - must either be a client (-c) or server (-s)\n\nUsage: iperf3 [-s|-c host] [options]', code: 1 };
  const ip = resolve(o.c); if (!ip) return { err: `iperf3: error - unable to resolve host: ${o.c}`, code: 1 };
  const srvName = HOSTIP()[ip]; const srv = srvName && L.D[srvName];
  if (!srv || !srv.iperfSrv || o.p !== 5201) return { err: 'iperf3: error - unable to connect to server - server may have stopped running or use a different port, firewall issue, etc.: Connection refused', code: 1 };
  // flux de test ajouté temporairement au modèle : il subit (et provoque) la même congestion que le reste
  const snd = o.R ? srv : h, rcv = o.R ? h : srv; const hs = Q.HOSTS[snd.name];
  const dir = hs.site === 'siege' ? 'rt-siege' : 'rt-stade';
  if (hs.site === Q.HOSTS[rcv.name].site) return { err: 'iperf3: error - local test only: choose a host on the other site', code: 1 };
  const id = 'IP3';
  L.F[id] = { id, n: 'iperf3', app: 'probe', dir, proto: o.u ? 'udp' : 'tcp', src: snd.ip, sp: 43122, dst: rcv.ip, dp: 5201, dscp: o.tos >> 2, cos: 0, sw: hs.sw, ports: [hs.port, hs.port], kind: hs.port === 14 ? 'pc' : 'server',
    el: !o.u, nf: o.P, cap: o.u ? null : null, kbps: o.u ? (o.b || 1e6) / 1000 : 0 };
  Q.compute(L); const f = L.c.fl[id]; delete L.F[id]; Q.compute(L);
  const lines = [`Connecting to host ${ip}, port 5201`]; if (o.R) lines.push(`Reverse mode, remote host ${ip} is sending`);
  for (let k = 0; k < o.P; k++) lines.push(`[  ${5 + 2 * k}] local ${h.ip} port ${43122 + k * 2} connected to ${ip} port 5201`);
  const thr = o.u ? (o.b || 1e6) * (1 - f.loss) : f.thr * 1000;
  const MB = x => x >= 1048576 ? fmt2(x / 1048576, 1) + ' MBytes' : Math.round(x / 1024) + ' KBytes';
  const bw = x => x >= 1e6 ? fmt2(x / 1e6, x >= 1e7 ? 1 : 2) + ' Mbits/sec' : Math.round(x / 1e3) + ' Kbits/sec';
  const T = Math.min(o.t, 10);
  if (o.u) {
    const len = o.l || 1448, rate = o.b || 1e6, dg = Math.round(rate / 8 / len);
    lines.push('[ ID] Interval           Transfer     Bitrate         Total Datagrams');
    for (let s = 0; s < T; s++) lines.push(`[  5]   ${fmt2(s, 2).padStart(5)}-${fmt2(s + 1, 2).padEnd(6)} sec  ${MB(rate / 8).padStart(12)}  ${bw(rate).padStart(15)}  ${dg}  `);
    const tot = dg * o.t, lost = Math.round(tot * f.loss);
    lines.push('- - - - - - - - - - - - - - - - - - - - - - - - -', '[ ID] Interval           Transfer     Bitrate         Jitter    Lost/Total Datagrams',
      `[  5]   0.00-${fmt2(o.t, 2).padEnd(6)} sec  ${MB(rate / 8 * o.t).padStart(12)}  ${bw(rate).padStart(15)}  0.000 ms  0/${tot} (0%)  sender`,
      `[  5]   0.00-${fmt2(o.t + 0.04, 2).padEnd(6)} sec  ${MB(thr / 8 * o.t).padStart(12)}  ${bw(thr).padStart(15)}  ${fmt2(Math.max(0.03, f.j), 3)} ms  ${lost}/${tot} (${tot ? (lost / tot * 100 < 1 && lost ? fmt2(lost / tot * 100, 2) : Math.round(lost / tot * 100)) : 0}%)  receiver`, '', 'iperf Done.');
    ev(L, 'iperf', { h: h.name, udp: true, tos: o.tos, dscpWan: f.dWan, jit: f.j, loss: f.loss, thr, rev: o.R });
  } else {
    lines.push('[ ID] Interval           Transfer     Bitrate         Retr  Cwnd');
    const retr = Math.round(thr / 8 / 1448 * o.t * (f.loss || 0));
    const cwnd = Math.max(14.5, thr / 8 * (2 * Q.prop + f.q) / 1000 / 1024 / o.P);
    for (let s = 0; s < T; s++) lines.push(`[  5]   ${fmt2(s, 2).padStart(5)}-${fmt2(s + 1, 2).padEnd(6)} sec  ${MB(thr / 8 / o.P).padStart(12)}  ${bw(thr / o.P * (1 + 0.04 * Math.sin(s + L.seq))).padStart(15)}  ${String(Math.round(retr / Math.max(1, T) * (s % 3 === 1 ? 1.8 : 0.6))).padStart(4)}   ${fmt2(cwnd, 1)} KBytes       `);
    lines.push('- - - - - - - - - - - - - - - - - - - - - - - - -', '[ ID] Interval           Transfer     Bitrate         Retr',
      `[  5]   0.00-${fmt2(o.t, 2).padEnd(6)} sec  ${MB(thr / 8 * o.t).padStart(12)}  ${bw(thr).padStart(15)}  ${String(retr).padStart(4)}             sender`,
      `[  5]   0.00-${fmt2(o.t + 0.02, 2).padEnd(6)} sec  ${MB(thr / 8 * o.t * 0.99).padStart(12)}  ${bw(thr * 0.99).padStart(15)}                  receiver`, '', 'iperf Done.');
    ev(L, 'iperf', { h: h.name, udp: false, tos: o.tos, dscpWan: f.dWan, thr, rev: o.R });
  }
  return { out: lines.join('\n'), code: 0 };
}
// ---------------------------------------------------------------- tc (iproute2)
const FQC = 'limit 10240p flows 1024 quantum 1514 target 5ms interval 100ms memory_limit 32Mb ecn drop_batch 64';
function qdiscLine(q) {
  if (!q) return `qdisc fq_codel 0: root refcnt 2 ${FQC} `;
  if (q.kind === 'fq_codel') return `qdisc fq_codel 8001: root refcnt 2 ${FQC} `;
  if (q.kind === 'fq') return 'qdisc fq 8001: root refcnt 2 limit 10000p flow_limit 100p buckets 1024 orphan_mask 1023 quantum 3028b initial_quantum 15140b low_rate_threshold 550Kbit refill_delay 40ms timer_slack 10us horizon 10s horizon_drop ';
  if (q.kind === 'pfifo_fast') return 'qdisc pfifo_fast 8001: root refcnt 2 bands 3 priomap 1 2 2 2 1 2 0 0 1 1 1 1 1 1 1 1';
  if (q.kind === 'tbf') return `qdisc tbf 8001: root refcnt 2 rate ${rateFmt(q.rate)} burst ${q.burst}b lat ${q.lat || 400}ms `;
  if (q.kind === 'cake') return `qdisc cake 8001: root refcnt 2 bandwidth ${q.bw ? rateFmt(q.bw) : 'unlimited'} ${q.ds} triple-isolate nonat nowash no-ack-filter split-gso rtt 100ms raw overhead 0 `;
  if (q.kind === 'htb') return `qdisc htb 1: root refcnt 2 r2q 10 default 0x${(q.def || 0).toString(16)} direct_packets_stat 0 direct_qlen 1000`;
  return '';
}
function tcStats(L, h, q) {
  const f = Object.values(L.F).find(x => x.host === h.name); const fl = f && L.c.fl[f.id];
  const by = fl ? Math.round(fl.thr * 1000 / 8 * (600 + L.t)) : 18234; const pk = Math.round(by / 1448);
  const drop = q && (q.kind === 'tbf' || q.kind === 'cake') && fl ? Math.round(pk * 0.004) : 0;
  return ` Sent ${by} bytes ${pk} pkt (dropped ${drop}, overlimits ${drop * 3} requeues 0) \n backlog 0b 0p requeues 0`;
}
function cmdTc(S, a, root) {
  const L = S.L, h = L.D[S.rn]; let st = false, k = 0;
  if (a[0] === '-s' || a[0] === '-statistics') { st = true; k = 1; }
  const obj = a[k], verb = a[k + 1] || 'show', rest = a.slice(k + 2);
  if (!obj) return { err: 'Usage: tc [ OPTIONS ] OBJECT { COMMAND | help }\nwhere  OBJECT := { qdisc | class | filter | chain |\n                    action | monitor | exec }', code: 0 };
  if (!/^(qdisc|class|filter)$/.test(obj)) return { err: `Object "${obj}" is unknown, try "tc help".`, code: 1 };
  const dev = rest[rest.indexOf('dev') + 1]; const hasDev = rest.includes('dev');
  if (hasDev && dev !== 'ens18' && dev !== 'lo') return { err: `Cannot find device "${dev}"`, code: 1 };
  if (/^(show|list|ls)$/.test(verb)) {
    if (obj === 'qdisc') { const ls = []; if (!hasDev || dev === 'ens18') { ls.push(qdiscLine(h.tc)); if (st) ls.push(tcStats(L, h, h.tc)); } if (!hasDev || dev === 'lo') { ls.push('qdisc noqueue 0: dev lo root refcnt 2 '); if (st) ls.push(' Sent 0 bytes 0 pkt (dropped 0, overlimits 0 requeues 0) \n backlog 0b 0p requeues 0'); } ev(L, 'tcshow', { h: h.name }); return { out: ls.map(l => l.replace(/^qdisc (\S+) (\S+) root/, (m, x, y) => `qdisc ${x} ${y} root`)).join('\n'), code: 0 }; }
    if (obj === 'class') {
      const f = Object.values(L.F).find(x => x.host === h.name); const fl = f && L.c.fl[f.id];
      const c = h.tc && h.tc.kind === 'htb' ? h.tc.classes.map(x => { const mine = fl && Q.api.tcClassOf && Q.api.tcClassOf(L, f.id) === x.id; const by = mine ? Math.round(fl.thr * 1000 / 8 * (600 + L.t)) : 0;
        return `class htb ${x.id} root prio 0 rate ${rateFmt(x.rate)} ceil ${rateFmt(x.ceil || x.rate)} burst 1600b cburst 1600b ` + (st ? `\n Sent ${by} bytes ${Math.round(by / 1448)} pkt (dropped 0, overlimits ${Math.round(by / 1448 * 0.02)} requeues 0) \n backlog 0b 0p requeues 0\n lended: ${Math.round(by / 1448 * 0.7)} borrowed: ${Math.round(by / 1448 * 0.3)} giants: 0\n tokens: 21875 ctokens: 18125\n` : ''); }) : [];
      return { out: c.join('\n'), code: 0 };
    }
    if (obj === 'filter') { const fs = (h.tc && h.tc.filters) || []; return { out: fs.map((x, k) => `filter parent 1: protocol ip pref 1 u32 chain 0 fh 800::${800 + k} order ${2048 + k} key ht 800 bkt 0 flowid ${x.cls} not_in_hw \n  match 00${x.tos.toString(16).padStart(2, '0')}0000/00${x.mask.toString(16).padStart(2, '0')}0000 at 0`).join('\n'), code: 0 }; }
    return { out: '', code: 0 };
  }
  if (!root) return { err: 'RTNETLINK answers: Operation not permitted', code: 2 };
  if (!hasDev) return { err: 'Cannot find device "(null)"', code: 1 };
  if (obj === 'qdisc') {
    if (verb === 'del' || verb === 'delete') { if (!h.tc) return { err: 'Error: Cannot delete qdisc with handle of zero.', code: 2 }; h.tc = null; Q.compute(L); return { out: '', code: 0 }; }
    if (!/^(add|replace|change)$/.test(verb)) return { err: `Command "${verb}" is unknown, try "tc qdisc help".`, code: 1 };
    if (verb === 'add' && h.tc) return { err: 'Error: Exclusivity flag on, cannot modify.', code: 2 };
    if (!rest.includes('root')) return { err: 'Error: Specified qdisc kind is unknown.', code: 2 };
    let i = rest.indexOf('root') + 1; let handle = null;
    if (rest[i] === 'handle') { handle = rest[i + 1]; i += 2; }
    const kind = rest[i]; const opt = rest.slice(i + 1);
    if (!kind) return { err: 'Error: Specified qdisc kind is unknown.', code: 2 };
    const val = key => { const j = opt.indexOf(key); return j >= 0 ? opt[j + 1] : null; };
    let q;
    if (kind === 'fq_codel' || kind === 'fq' || kind === 'pfifo_fast') q = { kind };
    else if (kind === 'tbf') {
      const r = rateParse(val('rate')), b = val('burst'), lat = val('latency'), lim = val('limit');
      if (r == null || !b || (!lat && !lim)) return { err: 'Usage: ... tbf limit BYTES burst BYTES[/BYTES] rate KBPS [ mtu BYTES[/BYTES] ]\n\t[ peakrate KBPS ] [ latency TIME ] [ overhead BYTES ] [ linklayer TYPE ]', code: 1 };
      const bv = rateParse(b.replace(/b$/i, '') + (/kb$/i.test(b) ? '' : '')); q = { kind, rate: r, burst: /k/i.test(b) ? parseInt(b, 10) * (/kbit/i.test(b) ? 125 : 1024) : (bv ? Math.round(bv / 8) : 32768), lat: lat ? parseInt(lat, 10) : 400 };
    } else if (kind === 'cake') {
      let bw = null, ds = 'diffserv3';
      for (let j = 0; j < opt.length; j++) { if (opt[j] === 'bandwidth') { bw = rateParse(opt[++j]); if (bw == null) return { err: `Illegal value for "bandwidth": "${opt[j]}"`, code: 1 }; } else if (/^(diffserv3|diffserv4|diffserv8|besteffort|precedence)$/.test(opt[j])) ds = opt[j]; else if (!/^(unlimited|nat|nonat|wash|nowash|ack-filter|no-ack-filter|ethernet|overhead|\d+|rtt|\d+ms|internet|lan|metro)$/.test(opt[j])) return { err: `What is "${opt[j]}"?\nUsage: ... cake [ bandwidth RATE | unlimited* | autorate-ingress ]`, code: 1 }; }
      q = { kind, bw, ds };
    } else if (kind === 'htb') { const d = val('default'); q = { kind, def: d ? parseInt(d, 16) : 0, handle: handle || '1:', classes: [] }; }
    else return { err: `Unknown qdisc "${kind}", hence option "${opt[0] || ''}" is unparsable`, code: 1 };
    if (verb === 'change' && (!h.tc || h.tc.kind !== q.kind)) return { err: 'Error: Specified qdisc not found.', code: 2 };
    if (verb === 'replace' && h.tc && h.tc.kind === 'htb' && q.kind === 'htb') q.classes = h.tc.classes;
    h.tc = q; Q.compute(L); ev(L, 'tc', { h: h.name, kind: q.kind });
    return { out: '', code: 0 };
  }
  if (obj === 'filter') {
    if (!/^(add|replace|del|delete)$/.test(verb)) return { err: `Command "${verb}" is unknown, try "tc filter help".`, code: 1 };
    if (!h.tc || h.tc.kind !== 'htb') return { err: 'Error: Parent Qdisc doesn\'t exists.\nWe have an error talking to the kernel', code: 2 };
    if (verb.startsWith('del')) { h.tc.filters = []; Q.compute(L); return { out: '', code: 0 }; }
    const j = rest.indexOf('tos'); const fi = rest.indexOf('flowid');
    if (!rest.includes('u32') || j < 0 || fi < 0) return { err: 'Unknown filter "' + (rest.find(x => /^(u32|fw|flower|basic|matchall)$/.test(x)) || '') + '", hence option "' + (rest[rest.length - 1] || '') + '" is unparsable', code: 1 };
    const val = parseInt(rest[j + 1], 16), msk = parseInt(rest[j + 2] || '0xff', 16), cls = rest[fi + 1];
    if (!(val >= 0) || !(msk >= 0)) return { err: 'Illegal "match"', code: 1 };
    if (!h.tc.classes.find(x => x.id === cls)) return { err: 'Error: Specified class not found.', code: 2 };
    h.tc.filters = (h.tc.filters || []).concat([{ tos: val, mask: msk, cls }]); Q.compute(L); ev(L, 'tc', { h: h.name, kind: 'u32' });
    return { out: '', code: 0 };
  }
  if (obj === 'class') {
    if (!/^(add|replace|change)$/.test(verb)) return { err: `Command "${verb}" is unknown, try "tc class help".`, code: 1 };
    if (!h.tc || h.tc.kind !== 'htb') return { err: 'Error: Specified qdisc not found.', code: 2 };
    const j = rest.indexOf('classid'); const id = j >= 0 ? rest[j + 1] : null; const ki = rest.indexOf('htb');
    if (!id || ki < 0) return { err: 'Error: Qdisc kind is required.', code: 2 };
    const r = rateParse(rest[rest.indexOf('rate') + 1]); const ce = rest.includes('ceil') ? rateParse(rest[rest.indexOf('ceil') + 1]) : null;
    if (r == null) return { err: 'Error: Unable to parse "rate".', code: 1 };
    const num = parseInt(id.split(':')[1], 16);
    h.tc.classes = h.tc.classes.filter(x => x.id !== id).concat([{ id, n: num, rate: r, ceil: ce || r }]);
    h.tc.classes.sort((x, y) => x.n - y.n); // « default 10 » d'HTB désigne la classe 1:10 (numéro hexadécimal)
    Q.compute(L); ev(L, 'tc', { h: h.name, kind: 'htb-class' }); return { out: '', code: 0 };
  }
  return { out: '', code: 0 };
}
// ---------------------------------------------------------------- nftables
function nftRuleset(h) {
  const out = [];
  for (const [n, t] of Object.entries(h.nft.tables)) {
    out.push(`table ${t.fam} ${n} {`);
    for (const [cn, c] of Object.entries(t.chains)) {
      out.push(`\tchain ${cn} {`);
      if (c.hook) out.push(`\t\ttype ${c.type} hook ${c.hook} priority ${c.prio === 0 ? 'filter' : c.prio === -150 ? 'mangle' : c.prio}; policy accept;`);
      c.rules.forEach(r => out.push('\t\t' + r.txt + (h.showH ? ` # handle ${r.h}` : '')));
      out.push('\t}');
    }
    out.push('}');
  }
  return out.join('\n');
}
function nftErr(line, word, msg) { const i = line.indexOf(word); return `Error: ${msg}\n${line}\n${' '.repeat(Math.max(0, i))}${'^'.repeat(Math.max(1, word.length))}`; }
function cmdNft(S, a, root) {
  const L = S.L, h = L.D[S.rn];
  if (!a.length) return { err: 'nft: no command specified', code: 1 };
  if (!root) return { err: 'Error: Could not process rule: Operation not permitted', code: 1 };
  const line = a.join(' ');
  let v = a[0], k = 1;
  if (v === '-f' || v === '-c') return { err: 'Error: Could not open file: No such file or directory', code: 1 };
  if (v === '-a' || v === '--handle') { h.showH = true; const r = cmdNft(S, a.slice(1), root); h.showH = false; return r; }
  if (v === 'list') { if (a[1] === 'ruleset' || !a[1]) { ev(L, 'nftlist', { h: h.name }); return { out: nftRuleset(h), code: 0 }; } if (a[1] === 'tables') return { out: Object.entries(h.nft.tables).map(([n, t]) => `table ${t.fam} ${n}`).join('\n'), code: 0 }; if (a[1] === 'table') { const t = h.nft.tables[a[3]]; if (!t) return { err: nftErr(line, a[3] || '', 'No such file or directory'), code: 1 }; return { out: nftRuleset({ nft: { tables: { [a[3]]: t } } }), code: 0 }; } return { err: nftErr(line, a[1], `syntax error, unexpected ${a[1]}`), code: 1 }; }
  if (v === 'flush' && a[1] === 'ruleset') { h.nft.tables = {}; Q.compute(L); return { out: '', code: 0 }; }
  if (v === 'add' || v === 'create' || v === 'insert' || v === 'delete') {
    const obj = a[k];
    if (obj === 'rule' && v === 'delete') {
      const t = h.nft.tables[a[k + 2]]; const ch = t && t.chains[a[k + 3]]; const hd = a[k + 4] === 'handle' ? +a[k + 5] : null;
      if (!ch) return { err: nftErr(line, a[k + 2] || 'rule', 'No such file or directory'), code: 1 };
      if (hd == null) return { err: nftErr(line, a[k + 4] || a[k + 3], 'syntax error, unexpected end of file, expecting handle'), code: 1 };
      const i = ch.rules.findIndex(r => r.h === hd); if (i < 0) return { err: nftErr(line, String(hd), 'Could not process rule: No such file or directory'), code: 1 };
      ch.rules.splice(i, 1); Q.compute(L); return { out: '', code: 0 };
    }
    if (obj === 'table') {
      const fam = a[k + 1], name = a[k + 2]; if (!/^(inet|ip|ip6|bridge|arp|netdev)$/.test(fam || '')) return { err: nftErr(line, fam || 'table', `syntax error, unexpected ${fam || 'end of file'}`), code: 1 };
      if (!name) return { err: nftErr(line, fam, 'syntax error, unexpected end of file'), code: 1 };
      if (v === 'delete') { if (!h.nft.tables[name]) return { err: nftErr(line, name, 'No such file or directory'), code: 1 }; delete h.nft.tables[name]; Q.compute(L); return { out: '', code: 0 }; }
      if (h.nft.tables[name] && v === 'create') return { err: nftErr(line, name, 'File exists'), code: 1 };
      h.nft.tables[name] = h.nft.tables[name] || { fam, chains: {} }; return { out: '', code: 0 };
    }
    if (obj === 'chain') {
      const fam = a[k + 1], tn = a[k + 2], cn = a[k + 3]; const t = h.nft.tables[tn];
      if (!t || t.fam !== fam) return { err: nftErr(line, tn || '', `No such file or directory; did you mean table ‘${Object.keys(h.nft.tables)[0] || tn}’ in family ${fam}?`), code: 1 };
      if (!cn) return { err: nftErr(line, tn, 'syntax error, unexpected end of file'), code: 1 };
      const spec = a.slice(k + 4).join(' ').replace(/[{}]/g, ' ').replace(/;/g, ' ; ');
      const m = spec.match(/type\s+(filter|route|nat)\s+hook\s+(\w+)\s+priority\s+(-?\d+|filter|mangle|raw)/);
      if (spec.trim() && !m) return { err: nftErr(line, a[k + 4] || cn, 'syntax error, unexpected newline, expecting type'), code: 1 };
      if (m && !/^(input|output|forward|prerouting|postrouting)$/.test(m[2])) return { err: nftErr(line, m[2], `unknown chain hook`), code: 1 };
      t.chains[cn] = t.chains[cn] || { rules: [] };
      if (m) Object.assign(t.chains[cn], { type: m[1], hook: m[2], prio: m[3] === 'filter' ? 0 : m[3] === 'mangle' ? -150 : m[3] === 'raw' ? -300 : +m[3] });
      return { out: '', code: 0 };
    }
    if (obj === 'rule') {
      const fam = a[k + 1], tn = a[k + 2], cn = a[k + 3]; const t = h.nft.tables[tn];
      if (!t || t.fam !== fam) return { err: nftErr(line, tn || '', 'No such file or directory'), code: 1 };
      const ch = t.chains[cn]; if (!ch) return { err: nftErr(line, cn || '', `No such file or directory; did you mean chain ‘${Object.keys(t.chains)[0] || cn}’ in table ${fam} ${tn}?`), code: 1 };
      const r = { txt: '', l4: null, dport: null, daddr: null, set: null }; const w = a.slice(k + 4); const parts = [];
      for (let j = 0; j < w.length; j++) {
        if ((w[j] === 'tcp' || w[j] === 'udp') && w[j + 1] === 'dport') { const m = String(w[j + 2] || '').match(/^(\d+)(?:-(\d+))?$/); if (!m) return { err: nftErr(line, w[j + 2] || 'dport', 'syntax error, unexpected end of file'), code: 1 }; r.l4 = w[j]; r.dport = [+m[1], +(m[2] || m[1])]; parts.push(`${w[j]} dport ${w[j + 2]}`); j += 2; continue; }
        if (w[j] === 'ip' && w[j + 1] === 'daddr') { const m = String(w[j + 2] || '').match(/^(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?$/); if (!m) return { err: nftErr(line, w[j + 2] || 'daddr', 'syntax error'), code: 1 }; const l = +(m[2] || 32); r.daddr = { n: Q.ip2n(m[1]), w: l === 32 ? 0 : (0xffffffff >>> l) }; parts.push(`ip daddr ${w[j + 2]}`); j += 2; continue; }
        if (w[j] === 'ip' && w[j + 1] === 'dscp' && w[j + 2] === 'set') { const v = Q.dscpParse(String(w[j + 3] || '').toLowerCase()); if (v == null) return { err: nftErr(line, w[j + 3] || 'set', `Could not parse Differentiated Services Code Point`), code: 1 }; r.set = v; parts.push(`ip dscp set ${Q.dscpName(v)}`); j += 3; continue; }
        if (w[j] === 'counter') { parts.push('counter packets 0 bytes 0'); continue; }
        if (w[j] === 'accept') { parts.push('accept'); continue; }
        return { err: nftErr(line, w[j], `syntax error, unexpected ${w[j]}`), code: 1 };
      }
      r.txt = parts.join(' '); h.nft.seq = (h.nft.seq || 3) + 1; r.h = h.nft.seq;
      if (v === 'insert') ch.rules.unshift(r); else ch.rules.push(r);
      Q.compute(L); ev(L, 'nft', { h: h.name, set: r.set });
      return { out: '', code: 0 };
    }
    return { err: nftErr(line, obj || v, `syntax error, unexpected ${obj || 'end of file'}`), code: 1 };
  }
  return { err: nftErr(line, v, `syntax error, unexpected ${v}`), code: 1 };
}
// ---------------------------------------------------------------- ip
function cmdIp(S, a) {
  const h = S.L.D[S.rn]; const o = (a[0] || '').replace(/^-s$/, ''); const sub = a.find(x => !x.startsWith('-')) || '';
  const gw = h.ip.replace(/\.\d+$/, '.1'); const pre = h.ip.replace(/\.\d+$/, '.0');
  const br = a.some(x => /^-br(ief)?$/.test(x));
  if (br && (/^a(d(dr?)?)?$/.test(sub) || sub === 'address')) return { out: `lo               UNKNOWN        127.0.0.1/8 ::1/128 \nens18            UP             ${h.ip}/24 `, code: 0 };
  if (/^a(d(dr?)?)?$/.test(sub) || sub === 'address') return { out: `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc ${h.tc ? h.tc.kind : 'fq_codel'} state UP group default qlen 1000\n    link/ether bc:24:11:5e:7a:${(h.ip.split('.')[3] | 0).toString(16).padStart(2, '0')} brd ff:ff:ff:ff:ff:ff\n    altname enp0s18\n    inet ${h.ip}/24 brd ${h.ip.replace(/\.\d+$/, '.255')} scope global ens18\n       valid_lft forever preferred_lft forever`, code: 0 };
  if (/^r(o(u(te?)?)?)?$/.test(sub)) return { out: `default via ${gw} dev ens18 proto static \n${pre}/24 dev ens18 proto kernel scope link src ${h.ip} `, code: 0 };
  if (/^l(i(nk?)?)?$/.test(sub) && a.includes('-s')) { const f = hostFlows(S.L, h).find(x => x.src === h.ip); const c = f && S.L.c.fl[f.id]; const tx = Math.round((c ? c.thr * 1000 : 20000) / 8 * (S.L.t + 86400)); return { out: `2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc ${h.tc ? h.tc.kind : 'fq_codel'} state UP mode DEFAULT group default qlen 1000\n    link/ether bc:24:11:5e:7a:${(h.ip.split('.')[3] | 0).toString(16).padStart(2, '0')} brd ff:ff:ff:ff:ff:ff\n    RX:  bytes  packets errors dropped  missed   mcast\n    ${String(Math.round(tx / 20)).padStart(10)} ${String(Math.round(tx / 20 / 120)).padStart(8)}      0       0       0     128\n    TX:  bytes  packets errors dropped carrier collsns\n    ${String(tx).padStart(10)} ${String(Math.round(tx / 1448)).padStart(8)}      0       ${h.tc && h.tc.kind !== 'fq_codel' ? Math.round(tx / 1448 * 0.003) : 0}       0       0`, code: 0 }; }
  if (/^l(i(nk?)?)?$/.test(sub)) return { out: `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc ${h.tc ? h.tc.kind : 'fq_codel'} state UP mode DEFAULT group default qlen 1000\n    link/ether bc:24:11:5e:7a:${(h.ip.split('.')[3] | 0).toString(16).padStart(2, '0')} brd ff:ff:ff:ff:ff:ff`, code: 0 };
  if (!sub) return { err: 'Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\nwhere  OBJECT := { address | link | route | rule | neigh | ... }', code: 255 };
  return { err: `Object "${sub}" is unknown, try "ip help".`, code: 1 };
}
// ---------------------------------------------------------------- tcpdump, ss, mtr : voir le marquage et TCP de l'intérieur
function hostFlows(L, h) { return Object.values(L.F).filter(f => f.src === h.ip || f.dst === h.ip); }
function cmdTcpdump(S, a, root) {
  const L = S.L, h = L.D[S.rn]; let n = 10, v = false, iface = 'ens18'; const filt = [];
  for (let k = 0; k < a.length; k++) {
    const w = a[k];
    if (w === '-c') { n = +a[++k]; if (!(n > 0)) return { err: 'tcpdump: invalid packet count ' + a[k], code: 1 }; }
    else if (w === '-i') iface = a[++k];
    else if (w === '-v' || w === '-vv') v = true;
    else if (w === '-n' || w === '-nn' || w === '-q' || w === '-e' || w === '-l') { /* rien */ }
    else if (w.startsWith('-')) return { err: `tcpdump: invalid option -- '${w.replace(/^-+/, '')}'\nUsage: tcpdump [-AbdDefhHIJKlLnNOpqStuUvxX#] [ -B size ] [ -c count ] [--count]`, code: 1 };
    else filt.push(w);
  }
  if (iface !== 'ens18' && iface !== 'any') return { err: `tcpdump: ${iface}: No such device exists\n(No such device exists)`, code: 1 };
  if (!root) return { err: `tcpdump: ${iface}: You don't have permission to perform this capture on that device\n(socket: Operation not permitted)`, code: 1 };
  const fs = filt.join(' '); const out = [`tcpdump: ${v ? 'listening' : 'verbose output suppressed, use -v[v]... for full protocol decode\nlistening'} on ${iface}, link-type EN10MB (Ethernet), snapshot length 262144 bytes`];
  const fl = hostFlows(L, h).filter(f => {
    if (!fs) return true; const m = fs.match(/port (\d+)/); if (m && f.sp !== +m[1] && f.dp !== +m[1]) return false;
    const t = fs.match(/ip\[1\]\s*&\s*0xfc\s*==\s*(0x[0-9a-f]+|\d+)/i); if (t) { const want = parseInt(t[1]); const c = L.c.fl[f.id]; const d = f.src === h.ip ? (c ? c.d0 : f.dscp) : (c ? c.dDel : 0); if ((d << 2) !== want) return false; }
    if (/^(udp|tcp)$/.test(filt[0] || '') && f.proto !== filt[0]) return false; return true;
  });
  const c0 = clkStr(L); let cnt = 0;
  for (let k = 0; k < n && fl.length; k++) {
    const f = fl[k % fl.length]; const c = L.c.fl[f.id] || {}; const out1 = f.src === h.ip; const d = out1 ? (c.d0 != null ? c.d0 : f.dscp) : (c.dDel || 0);
    const ts = `${c0}.${String(123456 + k * 7919).slice(0, 6)}`; const len = f.proto === 'udp' ? (f.app === 'voix' ? 200 : 1316) : 1500;
    const src = out1 ? `${f.src}.${f.sp}` : `${f.src}.${f.sp}`, dst = `${f.dst}.${f.dp}`;
    const l4 = f.proto === 'tcp' ? `Flags [.], seq ${1 + k * 1448}:${1449 + k * 1448}, ack 1, win 501, length 1448` : `UDP, length ${len - 28}`;
    if (v) out.push(`${ts} IP (tos 0x${(d << 2).toString(16)}, ttl ${out1 ? 64 : 62}, id ${51234 + k}, offset 0, flags [DF], proto ${f.proto === 'tcp' ? 'TCP (6)' : 'UDP (17)'}, length ${len})`, `    ${src} > ${dst}: ${l4}`);
    else out.push(`${ts} IP ${src} > ${dst}: ${l4}`);
    cnt++;
  }
  if (!cnt) out.push('^C');
  out.push(`${cnt} packets captured`, `${cnt + 2} packets received by filter`, '0 packets dropped by kernel');
  ev(L, 'tcpdump', { h: h.name, v, n: cnt });
  return { out: out.join('\n'), code: 0 };
}
const clkStr = L => { const c = Q.clk(L); return `${Q.two(c.h)}:${Q.two(c.m)}:${Q.two(c.s)}`; };
function cmdSs(S, a) {
  const L = S.L, h = L.D[S.rn]; const info = a.some(x => /^-\w*i/.test(x)); const tcp = a.some(x => /^-\w*t/.test(x)) || !a.length;
  const rows = ['State  Recv-Q  Send-Q        Local Address:Port        Peer Address:Port Process'];
  rows.push(`LISTEN 0       128                 0.0.0.0:22               0.0.0.0:*`);
  if (h.iperfSrv) rows.push(`LISTEN 0       4096                      *:5201                   *:*`);
  for (const f of hostFlows(L, h)) {
    if (f.proto !== 'tcp' || !tcp) continue; const c = L.c.fl[f.id]; if (!c) continue;
    const nfl = f.nf || 1;
    for (let k = 0; k < Math.min(nfl, 4); k++) {
      const out1 = f.src === h.ip; const lp = out1 ? f.sp + k * 2 : f.dp; const rp = out1 ? f.dp : f.sp + k * 2;
      rows.push(`ESTAB  0       ${out1 ? String(2896000 - k * 1448).padEnd(8) : '0       '}   ${(h.ip + ':' + lp).padStart(20)} ${((out1 ? f.dst : f.src) + ':' + rp).padStart(20)}`);
      if (info) {
        const rtt = 2 * Q.prop + c.q; const per = (c.thr * 1000) / nfl; const cwnd = Math.max(2, Math.round(per * rtt / 1000 / 8 / 1448)); const ret = Math.round((c.loss || 0) * 1000 * (L.t + 60) / 10);
        rows.push(`\t cubic wscale:7,7 rto:${Math.max(204, Math.round(200 + rtt))} rtt:${rtt.toFixed(3)}/${(c.j || 0.4).toFixed(3)} ato:40 mss:1448 pmtu:1500 rcvmss:536 advmss:1448 cwnd:${cwnd} ssthresh:${Math.max(2, Math.round(cwnd * 0.7))} bytes_sent:${Math.round(per / 8 * (L.t + 600))} bytes_retrans:${Math.round(per / 8 * (L.t + 600) * (c.loss || 0))} segs_out:${Math.round(per / 8 / 1448 * (L.t + 600))} send ${(cwnd * 1448 * 8 / rtt / 1000).toFixed(1)}Mbps pacing_rate ${(cwnd * 1448 * 8 / rtt / 1000 * 1.2).toFixed(1)}Mbps delivery_rate ${(per / 1e6).toFixed(1)}Mbps retrans:0/${ret} minrtt:${(2 * Q.prop + 0.4).toFixed(3)}`);
      }
    }
  }
  ev(L, 'ss', { h: h.name, info });
  return { out: rows.join('\n'), code: 0 };
}
function cmdMtr(S, a) {
  const L = S.L, h = L.D[S.rn]; let cnt = 10, tos = 0, dst = null;
  for (let k = 0; k < a.length; k++) {
    const w = a[k];
    if (w === '-c' || w === '--report-cycles') cnt = +a[++k];
    else if (w === '-Q' || w === '--tos') { tos = tosParse(a[++k]); if (tos == null) return { err: 'mtr: invalid argument: ' + a[k], code: 1 }; }
    else if (/^-[rwnbz4]+$/.test(w) || w === '--report' || w === '--report-wide') { const m = w.match(/c(\d*)/); if (m && m[1]) cnt = +m[1]; }
    else if (/^-[rwnbz]*c$/.test(w)) cnt = +a[++k];
    else if (w.startsWith('-')) return { err: `mtr: unrecognized option '${w}'`, code: 1 };
    else dst = w;
  }
  if (!dst) return { err: 'mtr: No destination host provided', code: 1 };
  const ip = resolve(dst); if (!ip) return { err: `mtr: Failed to resolve host: ${dst}: Name or service not known`, code: 1 };
  const dir = h.site === 'siege' ? 'rt-siege' : 'rt-stade';
  const p1 = Q.probe(L, { dir, dscp: tos >> 2, src: h.ip, dst: ip, proto: 'icmp', sw: Q.HOSTS[h.name].sw, port: Q.HOSTS[h.name].port, kind: Q.HOSTS[h.name].port === 14 ? 'pc' : 'server' });
  const p2 = Q.probe(L, { dir: Q.peerOf(dir), dscp: p1.d, src: ip, dst: h.ip, proto: 'icmp', local: true });
  const rtt = 2 * Q.prop + p1.q + p2.q + 0.6, j = p1.j + p2.j; const loss = 1 - (1 - p1.loss) * (1 - p2.loss);
  const gw = h.ip.replace(/\.\d+$/, '.1'), wan = h.site === 'siege' ? '172.16.0.2' : '172.16.0.1';
  const c = Q.clk(L); const row = (i, host, l, av, jj) => `  ${i}.|-- ${host.padEnd(26)}${(l * 100).toFixed(1).padStart(5)}%${String(cnt).padStart(6)}${(av + jj * 0.4).toFixed(1).padStart(7)}${av.toFixed(1).padStart(6)}${Math.max(0.1, av - jj).toFixed(1).padStart(6)}${(av + jj * 2).toFixed(1).padStart(6)}${(jj * 0.6 + 0.1).toFixed(1).padStart(6)}`;
  ev(L, 'mtr', { h: h.name, tos, rtt });
  return { out: [`Start: 2026-12-16T${Q.two(c.h)}:${Q.two(c.m)}:${Q.two(c.s)}+0100`, `HOST: ${h.host.padEnd(26)}Loss%   Snt   Last   Avg  Best  Wrst StDev`,
    row(1, gw, 0, 0.4, 0.1), row(2, wan, Math.round(loss * cnt) / cnt, rtt - 0.3, j), row(3, ip, Math.round(loss * cnt) / cnt, rtt, j)].join('\n'), code: 0 };
}
const IPERF_HELP = `Usage: iperf3 [-s|-c host] [options]
       iperf3 [-h|--help] [-v|--version]

Server or Client:
  -p, --port      #         server port to listen on/connect to
  -i, --interval  #         seconds between periodic throughput reports
  -J, --json                output in JSON format
  -V, --verbose             more detailed output
Server specific:
  -s, --server              run in server mode
Client specific:
  -c, --client <host>       run in client mode, connecting to <host>
  -u, --udp                 use UDP rather than TCP
  -b, --bitrate #[KMG][/#]  target bitrate in bits/sec (0 for unlimited)
                            (default 1 Mbit/sec for UDP, unlimited for TCP)
  -t, --time      #         time in seconds to transmit for (default 10 secs)
  -l, --length    #[KMG]    length of buffer to read or write
  -P, --parallel  #         number of parallel client streams to run
  -R, --reverse             run in reverse mode (server sends, client receives)
  -S, --tos N               set the IP type of service, 0-255.
                            The usual prefixes for octal and hex can be used,
                            i.e. 52, 064 and 0x34 all specify the same value.
      --dscp N or --dscp val    set the IP dscp value, either 0-63 or symbolic.
                            Numeric values can be specified in decimal,
                            octal and hex (see --tos above).`;
// ---------------------------------------------------------------- shell
const ev = (L, k, o) => Q.ev(L, k, o);
const HELPTXT = `Commandes disponibles sur cette machine (Debian GNU/Linux 13) :
  ping [-c N] [-Q tos] hôte             test ICMP (ToS en décimal ou en hexadécimal, ex. -Q 0xb8 = EF)
  iperf3 -c hôte [-u -b débit] [-t s] [-S tos | --dscp val] [-P n] [-R]   mesure de débit, gigue et pertes
  sudo tc [-s] qdisc show|add|replace|del dev ens18 root …   discipline de file (fq_codel, tbf, cake, htb)
  sudo tc class add dev ens18 parent 1: classid 1:10 htb rate R ceil C
  sudo tc filter add dev ens18 parent 1: protocol ip u32 match ip tos 0x20 0xfc flowid 1:20
  sysctl net.ipv4.tcp_congestion_control   (sudo sysctl -w …=bbr)   algorithme TCP (CUBIC, BBR)
  sudo nft list ruleset | add table|chain|rule …               marquage DSCP à la source (ip dscp set …)
  sudo tcpdump -i ens18 -nn -v -c N [filtre]   voir l'octet ToS de chaque paquet (ex. 'ip[1] & 0xfc == 0x20')
  ss -tin                  connexions TCP : cwnd, rtt, retransmissions (CUBIC)
  mtr -rwc 10 [--tos N] hôte   délai et pertes saut par saut
  ip a | ip r | ip link     hostname   whoami   uname -a   cat /etc/os-release   history   clear   exit`;
function runCmd(S, argv, input) {
  const L = S.L, h = L.D[S.rn]; let root = false;
  if (argv[0] === 'sudo') { argv = argv.slice(1); root = true; if (!argv.length) return { err: 'usage: sudo -h | -K | -k | -V\nusage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]', code: 1 }; }
  const [c, ...a] = argv;
  switch (c) {
    case 'help': return { out: HELPTXT, code: 0 };
    case 'clear': return { clear: true, code: 0 };
    case 'hostname': return { out: h.host, code: 0 };
    case 'whoami': return { out: root ? 'root' : 'quentin', code: 0 };
    case 'id': return { out: root ? 'uid=0(root) gid=0(root) groups=0(root)' : 'uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),27(sudo),100(users)', code: 0 };
    case 'pwd': return { out: S.cwd, code: 0 };
    case 'cd': S.cwd = !a[0] || a[0] === '~' ? HOME : a[0].startsWith('/') ? a[0] : S.cwd + '/' + a[0]; return { out: '', code: 0 };
    case 'echo': return { out: a.join(' '), code: 0 };
    case 'uname': return { out: a.includes('-a') ? `Linux ${h.host} 6.12.48+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.48-1 (2025-09-20) x86_64 GNU/Linux` : 'Linux', code: 0 };
    case 'cat': if (a[0] === '/etc/os-release') return { out: 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian', code: 0 }; if (a[0] === '/proc/sys/net/core/default_qdisc') return { out: h.defq || 'fq_codel', code: 0 }; if (a[0] === '/proc/sys/net/ipv4/tcp_congestion_control') return { out: h.cc || 'cubic', code: 0 }; if (a[0] === '/proc/sys/net/ipv4/tcp_available_congestion_control') return { out: h.cc === 'bbr' ? 'reno cubic bbr' : 'reno cubic', code: 0 }; return { err: `cat: ${a[0] || ''}: No such file or directory`, code: 1 };
    case 'sysctl': {
      const SY = { 'net.core.default_qdisc': h.defq || 'fq_codel', 'net.ipv4.tcp_congestion_control': h.cc || 'cubic', 'net.ipv4.tcp_available_congestion_control': h.cc === 'bbr' ? 'reno cubic bbr' : 'reno cubic', 'net.ipv4.tcp_ecn': '2' };
      const wr = a.includes('-w'); const kv = a.filter(x => !x.startsWith('-'));
      if (!kv.length) return { err: 'sysctl: no variables specified\nTry `sysctl --help\' for more information.', code: 255 };
      const out = [];
      for (const x of kv) {
        const [k, v] = x.split('=');
        if (!Object.prototype.hasOwnProperty.call(SY, k)) return { err: `sysctl: cannot stat /proc/sys/${k.replace(/\./g, '/')}: No such file or directory`, code: 255 };
        if (wr || v != null) {
          if (!root) return { err: `sysctl: permission denied on key "${k}"`, code: 255 };
          if (k === 'net.ipv4.tcp_congestion_control') { if (!/^(cubic|reno|bbr)$/.test(v || '')) return { err: `sysctl: setting key "${k}": No such file or directory`, code: 255 }; h.cc = v; }
          else if (k === 'net.core.default_qdisc') { if (!/^(fq_codel|fq|cake|pfifo_fast)$/.test(v || '')) return { err: `sysctl: setting key "${k}": No such file or directory`, code: 255 }; h.defq = v; }
          else return { err: `sysctl: permission denied on key "${k}"`, code: 255 };
          out.push(`${k} = ${v}`); ev(L, 'sysctl', { h: h.name, k, v });
        } else out.push(`${k} = ${SY[k]}`);
      }
      return { out: out.join('\n'), code: 0 };
    }
    case 'history': return { out: (h.hist || []).map((l, i) => `${String(i + 1).padStart(5)}  ${l}`).join('\n'), code: 0 };
    case 'exit': case 'logout': return { out: 'logout', code: 0 };
    case 'ping': return cmdPing(S, a);
    case 'iperf3': if (a[0] === '-h' || a[0] === '--help') return { out: IPERF_HELP, code: 0 }; if (a[0] === '-v' || a[0] === '--version') return { out: 'iperf 3.18 (cJSON 1.7.15)\nLinux ' + h.host + ' 6.12.48+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.48-1 (2025-09-20) x86_64\nOptional features available: CPU affinity setting, IPv6 flow label, SCTP, TCP congestion algorithm setting, sendfile / zerocopy, socket pacing, authentication, bind to device, support IPv4 don\'t fragment, POSIX threads', code: 0 }; return cmdIperf(S, a);
    case 'tc': return cmdTc(S, a, root);
    case 'nft': return cmdNft(S, a, root);
    case 'ip': return cmdIp(S, a);
    case 'tcpdump': return cmdTcpdump(S, a, root);
    case 'ss': return cmdSs(S, a);
    case 'mtr': return cmdMtr(S, a);
    case 'systemctl': if (a[0] === 'status' && /iperf3/.test(a[1] || '')) return h.iperfSrv ? { out: `● iperf3.service - iperf3 server\n     Loaded: loaded (/usr/lib/systemd/system/iperf3.service; enabled; preset: enabled)\n     Active: active (running) since Wed 2026-12-16 08:02:11 CET; 10h ago\n   Main PID: 712 (iperf3)\n     CGroup: /system.slice/iperf3.service\n             └─712 /usr/bin/iperf3 --server --interval 0`, code: 0 } : { err: 'Unit iperf3.service could not be found.', code: 4 }; return { err: `systemctl: ${a[0] || 'command'} non simulé ici`, code: 1 };
    case 'grep': { const re = (() => { try { return new RegExp(a.filter(x => !x.startsWith('-')).join(' ') || '.', a.includes('-i') ? 'i' : ''); } catch (e) { return /$^/; } })(); const ls = String(input || '').split('\n').filter(l => re.test(l)); return { out: ls.join('\n'), code: ls.length ? 0 : 1 }; }
    case 'head': { const n = +((a.find(x => /^-\d+$/.test(x)) || '-10').slice(1)) || (a[0] === '-n' ? +a[1] : 10); return { out: String(input || '').split('\n').slice(0, n).join('\n'), code: 0 }; }
    case 'tail': { const n = +((a.find(x => /^-\d+$/.test(x)) || '-10').slice(1)) || (a[0] === '-n' ? +a[1] : 10); return { out: String(input || '').split('\n').slice(-n).join('\n'), code: 0 }; }
    case 'wc': return { out: String(String(input || '').split('\n').filter(Boolean).length), code: 0 };
    case undefined: return { out: '', code: 0 };
    default: return { err: `-bash: ${c}: command not found`, code: 127 };
  }
}
function execLinux(S, line) {
  const L = S.L, h = L.D[S.rn]; L.seq++; L.t += 2;
  if (line.trim()) { h.hist = h.hist || []; h.hist.push(line.trim()); if (h.hist.length > 200) h.hist.shift(); }
  const p = parse(line); if (p.err) return { out: `-bash: ${p.err}` };
  const outs = []; let code = 0, clear = false;
  for (let k = 0; k < p.seq.length; k++) {
    const st = p.seq[k]; if (k > 0) { const conn = p.seq[k - 1].conn; if (conn === '&&' && code !== 0) continue; if (conn === '||' && code === 0) continue; }
    let input = null;
    for (const argv of st.pipe) { const r = runCmd(S, argv, input); if (r.clear) clear = true; code = r.code || 0; if (r.err) { outs.push(r.err); input = ''; } else input = r.out; }
    if (input) outs.push(input);
  }
  S.code = code;
  return { out: outs.join('\n'), clear };
}
const CMDS = ['tcpdump', 'ss', 'mtr', 'help', 'clear', 'hostname', 'whoami', 'id', 'pwd', 'cd', 'echo', 'uname', 'cat', 'sysctl', 'history', 'exit', 'ping', 'iperf3', 'tc', 'nft', 'ip', 'sudo', 'systemctl', 'grep', 'head', 'tail', 'wc'];
const SUBS = { tc: ['qdisc', 'class', 'filter', '-s'], qdisc: ['show', 'add', 'replace', 'change', 'del'], nft: ['list', 'add', 'flush', 'delete', 'insert'], list: ['ruleset', 'tables', 'table'], ip: ['addr', 'route', 'link'], add: ['table', 'chain', 'rule'], root: ['fq_codel', 'tbf', 'cake', 'htb', 'fq'] };
function completeLinux(S, line) {
  const t = line.split(/\s+/); const last = t[t.length - 1]; if (!last) return null;
  let pool = t.length === 1 || (t.length === 2 && t[0] === 'sudo') ? CMDS : (SUBS[t[t.length - 2]] || (t[t.length - 2] === 'dev' ? ['ens18'] : ['ens18', 'root', 'dev'].concat(Object.keys(Q.HOSTS))));
  const m = pool.filter(x => x.startsWith(last)); if (m.length !== 1) return null;
  return line.slice(0, line.length - last.length) + m[0] + ' ';
}

// ================================================================ adaptateur ENGINE
function exec(S, line) {
  if (S.kind === 'ios') return Q.iosExec(S, line);
  if (S.kind === 'linux') return execLinux(S, line);
  return { out: '' };
}
function complete(S, line) { return S.kind === 'ios' ? Q.iosComplete(S, line) : S.kind === 'linux' ? completeLinux(S, line) : null; }
function help(S, line) { return S.kind === 'ios' ? Q.iosHelp(S, line) : ''; }
function classify(t) {
  if (/^(-bash: |iperf3: error|RTNETLINK answers|Error: |ping: |Cannot find device|Unknown qdisc|Usage: \.\.\. )/.test(t)) return 'err';
  if (/^iperf Done\.|MOS score: 4\.[2-9]|^Success rate is 100 percent/.test(t)) return 'okk';
  if (/^\*?Dec 16 .*%(LINK|LINEPROTO|SYS|CLEAR)-/.test(t)) return 'log';
  return null;
}
function tabInfo(L, rn) {
  const d = L.D[rn]; if (!d) return { ok: false, label: '' };
  if (d.kind === 'linux') return { ok: true, label: d.ip };
  if (d.sw) { if (d.plat === 'c2960') return { ok: !d.mls || Object.values(d.ifs).some(i => i.trust), label: d.mls ? 'mls qos activé' : 'mls qos désactivé' }; return { ok: true, label: 'confiance DSCP' }; }
  const v = Object.values(L.c ? L.c.fl : {}).find(f => f.app === 'voix' && f.dir === rn); const pol = d.ifs[Q.WAN].sp.out;
  return { ok: v ? v.mos >= 4.2 : !!pol, label: `${pol || 'FIFO'}${v ? ' · MOS ' + v.mos.toFixed(2) : ''}` };
}
const legend = '<span class="full">voix MOS ≥ 4,2</span><span class="stuck">congestion opérateur (file pleine)</span><span class="two">MOS dégradé</span><span class="down">interface coupée</span>';
const POS = { 'rt-siege': [150, 46], 'rt-stade': [610, 46], 'sw-siege': [150, 172], 'sw-stade': [610, 172], 'adm-ql01': [52, 250], 'srv-bkp01': [150, 250], 'sonde-stade': [706, 250] };
const PHONE = { 'sw-siege': 252, 'sw-stade': 510 };
function linkCls(L, rn) {
  const eg = L.c && L.c.eg[rn]; if (!eg || eg.node.down) return 'down';
  const v = Object.values(L.c.fl).find(f => f.app === 'voix' && f.dir === rn);
  if (eg.prov.bloat) return 'stuck'; if (v && v.mos < 4.2) return 'two'; return 'full';
}
function drawTopo(svg, lab, L, sel, RTS, esc) {
  RTS = RTS || G.ROUTER_SVG; esc = esc || (s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));
  if (!L.c) Q.compute(L);
  const has = n => !!L.D[n], terms = lab.routers || {}; let s = '';
  const pct = x => (x * 100).toFixed(1).replace('.', ',');
  // nuage opérateur, liens WAN, puis tableau de bord de la voix sous le nuage (un relevé par sens)
  s += `<g class="qs-cloud"><rect x="310" y="14" width="140" height="44" rx="22"/><text x="380" y="33" class="qs-ct">Opérateur · EVC</text><text x="380" y="49" class="qs-cs">CIR ${Math.round(L.wan.cir / 1e6)} Mbit/s</text></g>`;
  const rows = []; let bloat = false;
  for (const rn of ['rt-siege', 'rt-stade']) {
    if (!has(rn)) continue; const [x, y] = POS[rn]; const cls = linkCls(L, rn); const toR = rn === 'rt-siege';
    s += `<line x1="${toR ? x + 24 : x - 24}" y1="${y}" x2="${toR ? 310 : 450}" y2="36" class="lk ${cls}"/>`;
    const v = Object.values(L.c.fl).find(f => f.app === 'voix' && f.dir === rn);
    if (v) rows.push(`<text class="qs-mos ${v.mos >= 4.2 ? 'ok' : v.mos >= 3.6 ? 'mid' : 'ko'}">${toR ? 'siège → stade' : 'stade → siège'} · MOS ${v.mos.toFixed(2)}</text>|<text class="qs-sub">${Math.round(v.q)} ms · gigue ${Math.round(v.j)} ms · pertes ${pct(v.loss)} %</text>`);
    const eg = L.c.eg[rn]; if (eg && eg.prov.bloat) bloat = true;
  }
  if (bloat) s += `<text x="380" y="76" class="qs-warn">file opérateur saturée</text>`;
  if (rows.length) {
    const top = 86; s += `<rect x="256" y="${top}" width="248" height="${rows.length * 36 + 10}" rx="8" class="qs-panel"/>`;
    rows.forEach((r, i) => { const [m, sub] = r.split('|'); const y = top + 22 + i * 36; s += m.replace('<text ', `<text x="380" y="${y}" `) + sub.replace('<text ', `<text x="380" y="${y + 14}" `); });
  }
  const lan = (a, b, ya, yb) => { if (!has(a) || !has(b)) return; const [x1, y1] = POS[a], [x2, y2] = POS[b]; s += `<line x1="${x1}" y1="${y1 + ya}" x2="${x2}" y2="${y2 + yb}" class="lk lan"/>`; };
  lan('rt-siege', 'sw-siege', 22, -14); lan('rt-stade', 'sw-stade', 22, -14);
  for (const hn of ['adm-ql01', 'srv-bkp01', 'sonde-stade']) { if (has(hn)) lan(Q.HOSTS[hn].sw, hn, 14, -14); }
  // téléphones (accès) : vert si leur DSCP arrive intact au commutateur
  for (const sw of ['sw-siege', 'sw-stade']) {
    if (!has(sw)) continue; const [x, y] = POS[sw]; const px = PHONE[sw], py = 250;
    const v = Object.values(L.c.fl).find(f => f.app === 'voix' && L.F[f.id].sw === sw); const okm = v && v.dAcc === 46;
    s += `<line x1="${x}" y1="${y + 14}" x2="${px}" y2="${py - 11}" class="lk lan"/><g class="qs-phone ${okm ? 'ok' : 'ko'}"><rect x="${px - 14}" y="${py - 11}" width="28" height="22" rx="5"/><path d="M${px - 7},${py - 4}h14M${px - 7},${py + 2}h9"/></g><text x="${px}" y="${py + 30}" class="tnm sm">postes IP</text><text x="${px}" y="${py + 43}" class="trid">${v ? 'DSCP ' + Q.dscpName(v.dAcc).toUpperCase() : '—'}</text>`;
  }
  for (const [n, [x, y]] of Object.entries(POS)) {
    if (!has(n)) continue; const d = L.D[n]; const click = terms[n] ? ` data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}"` : '';
    let icon, dy;
    if (d.kind === 'ios' && !d.sw) { icon = RTS(x, y, 22, ''); dy = 38; }
    else if (d.sw) { icon = `<g class="qs-sw"><rect x="${x - 34}" y="${y - 14}" width="68" height="28" rx="6"/><path d="M${x - 20},${y - 4}h40M${x + 20},${y + 5}h-40"/></g>`; dy = 30; }
    else { icon = `<g class="qs-host"><rect x="${x - 18}" y="${y - 14}" width="36" height="24" rx="3"/><path d="M${x - 8},${y + 16}h16"/></g>`; dy = 30; }
    const sub = d.kind === 'linux' ? d.ip : d.sw ? (d.plat === 'c2960' ? `2960-X · mls qos ${d.mls ? 'on' : 'off'}` : 'Catalyst 9300') : (d.ifs[Q.WAN].sp.out ? 'sortie : ' + d.ifs[Q.WAN].sp.out : 'sortie WAN : FIFO');
    s += `<g class="tnode ${sel === n ? 'sel' : ''}"${click}><circle cx="${x}" cy="${y}" r="30" fill="transparent"/>${icon}<text x="${x}" y="${y + dy}" class="tnm sm">${esc(n)}</text><text x="${x}" y="${y + dy + 13}" class="trid">${esc(sub)}</text></g>`;
  }
  svg.innerHTML = s;
}

G.ENGINE = {
  createLab: Q.createLab, snapshot: Q.snapshot, restore: Q.restore, tick: Q.tick, api: Q.api,
  session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
