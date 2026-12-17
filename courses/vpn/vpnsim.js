/* Simulateur IPsec / IKEv2 (style Cisco IOS) : VTI, crypto map, ACL, NAT, NAT-T, plan de données */
(function (G) {
'use strict';
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pad = (s, n) => String(s).padEnd(n);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}.${String(d.getMilliseconds()).padStart(3,'0')}: `; };
const IFT = [['gigabitethernet','Gi','GigabitEthernet'],['tunnel','Tu','Tunnel'],['loopback','Lo','Loopback']];
function normIf(t) { const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(); const h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ENC = ['aes-cbc-128', 'aes-cbc-192', 'aes-cbc-256', 'aes-gcm-128', 'aes-gcm-256', '3des'];
const INTG = ['sha1', 'sha256', 'sha384', 'sha512', 'md5'];
const GRP = ['1', '2', '5', '14', '15', '16', '19', '20', '21', '24'];
const DEFPROP = { name: 'default', enc: ['aes-cbc-256', 'aes-cbc-192', 'aes-cbc-128'], int: ['sha512', 'sha384', 'sha256', 'sha1', 'md5'], grp: ['5', '2'] };
const PORTS = { isakmp: 500, 'non500-isakmp': 4500, www: 80, https: 443 };

// ---------------------------------------------------------------- lab
function mkIf(name) { return { name, ip: null, mask: null, shut: false, desc: '', natIn: false, natOut: false, aclIn: null, cmap: null, tun: { src: null, dst: null, ipsec: false, prot: null }, mss: null, mtu: null }; }
function mkR(name) { return { name, host: name, ifs: {}, routes: [], acl: {}, nat: [], xlat: [], prop: {}, pol: {}, kr: {}, prof: {}, tset: {}, ipsp: {}, cmap: {}, log: [], out: [], dbg: false }; }
function createLab(spec) {
  const L = { spec, R: {}, st: { cnt: {}, up: {}, errs: {}, t: {} }, quiet: true, mute: false, c: null };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    const r = mkR(rn);
    for (const [ifn, v] of Object.entries(rs.ifs || {})) { const i = mkIf(ifn); if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); } if (v.desc) i.desc = v.desc; r.ifs[ifn] = i; }
    L.R[rn] = r;
  }
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg) { const S = session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.replace(/^\s+/, '').replace(/\s+$/, ''); if (t && t !== '!') exec(S, line.trim()); } }
  L.quiet = false; compute(L); for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
function session(L, rn) { return { L, rn, mode: 'exec', ctx: {}, pending: null }; }

// ---------------------------------------------------------------- helpers
const wanOf = (L, rn) => L.spec.wan[rn];
const natted = (L, rn) => !!(L.spec.cgnat && L.spec.cgnat.r === rn);
function pubIp(L, rn) { if (natted(L, rn)) return ip2n(L.spec.cgnat.pub); const i = L.R[rn].ifs[wanOf(L, rn)]; return i ? i.ip : null; }
const locIp = (L, rn) => { const i = L.R[rn].ifs[wanOf(L, rn)]; return i ? i.ip : null; };
const byPub = (L, ip) => Object.keys(L.R).find(rn => pubIp(L, rn) === ip) || null;
function ifUp(L, r, i) {
  if (!i || i.shut || i.ip == null) return false;
  if (i.name.startsWith('Tu')) return !!(L.c && L.c.tun[r.name + '|' + i.name]);
  return true;
}
function rib(L, r) {
  const out = [];
  for (const i of Object.values(r.ifs)) if (i.ip != null && !i.shut && (i.name.startsWith('Tu') ? ifUp(L, r, i) : true)) { out.push({ p: netOf(i.ip, i.mask), m: i.mask, ifn: i.name, code: 'C', ad: 0 }); if (i.mask !== 0xFFFFFFFF) out.push({ p: i.ip, m: 0xFFFFFFFF, ifn: i.name, code: 'L', ad: 0 }); }
  for (const s of r.routes) {
    let ifn = s.ifn, ok = false;
    if (ifn) ok = ifUp(L, r, r.ifs[ifn]) || (!ifn.startsWith('Tu') && r.ifs[ifn] && !r.ifs[ifn].shut);
    else { const c = out.find(e => e.code === 'C' && netOf(s.nh, e.m) === e.p); if (c) { ifn = c.ifn; ok = true; } }
    if (ok && !out.some(e => e.p === s.p && e.m === s.m && e.ad <= 1)) out.push({ p: s.p, m: s.m, ifn, nh: s.nh, code: 'S', ad: 1, auto: !s.ifn });
  }
  return out;
}
const lookup = (L, r, ip) => { let b = null; for (const e of rib(L, r)) if (netOf(ip, e.m) === e.p && (!b || e.m > b.m)) b = e; return b; };
function aclMatch(r, name, pk) {
  const a = r.acl[name]; if (!a) return null;
  for (const e of a.slice().sort((x, y) => x.seq - y.seq)) {
    if (e.proto !== 'ip' && e.proto !== pk.proto) continue;
    if (netOf(pk.src, ~e.sw >>> 0) !== netOf(e.s, ~e.sw >>> 0)) continue;
    if (netOf(pk.dst, ~e.dw >>> 0) !== netOf(e.d, ~e.dw >>> 0)) continue;
    if (e.port != null && pk.port !== e.port) continue;
    return e.act;
  }
  return 'deny';
}
const aclPermits = (r, name, pk) => name ? aclMatch(r, name, pk) === 'permit' : true;
function propsOf(r) { const ps = []; for (const p of Object.values(r.pol)) for (const n of p.props) if (r.prop[n]) ps.push(r.prop[n]); return Object.keys(r.pol).length ? ps : [DEFPROP]; }

// ---------------------------------------------------------------- policies & négociation
function policies(L, r) {
  const out = [];
  for (const i of Object.values(r.ifs)) {
    if (i.name.startsWith('Tu')) {
      if (i.shut || !i.tun.ipsec || i.tun.dst == null || !i.tun.prot) continue;
      const src = r.ifs[i.tun.src]; if (!src || src.shut || src.ip == null) continue;
      const pp = r.ipsp[i.tun.prot];
      out.push({ kind: 'vti', ifn: i.name, peer: i.tun.dst, prof: pp ? pp.ikprof : null, tset: pp ? pp.tset : null, pfs: pp ? pp.pfs : null, ts: [{ s: 0, sw: 0xFFFFFFFF, d: 0, dw: 0xFFFFFFFF }], ipsp: i.tun.prot, missingProf: !pp });
    } else if (i.cmap && r.cmap[i.cmap] && !i.shut) {
      for (const [seq, e] of Object.entries(r.cmap[i.cmap].ent).sort((a, b) => +a[0] - +b[0])) {
        if (e.peer == null) continue;
        const ts = (r.acl[e.acl] || []).filter(x => x.act === 'permit').map(x => ({ s: x.s, sw: x.sw, d: x.d, dw: x.dw }));
        out.push({ kind: 'cmap', ifn: i.name, seq: +seq, map: i.cmap, peer: e.peer, prof: e.ikprof, tset: e.tset, pfs: e.pfs, ts, acl: e.acl });
      }
    }
  }
  return out;
}
const tsKey = t => `${n2ip(t.s)}/${n2ip(~t.sw >>> 0)} → ${n2ip(t.d)}/${n2ip(~t.dw >>> 0)}`;
function reach(L, X, Y, port) {
  const x = L.R[X], y = L.R[Y], px = pubIp(L, X), py = pubIp(L, Y);
  const xw = x.ifs[wanOf(L, X)], yw = y.ifs[wanOf(L, Y)];
  if (!xw || xw.shut || !yw || yw.shut) return 'down';
  const e = lookup(L, x, py); if (!e || e.ifn !== xw.name) return 'noroute';
  if (natted(L, Y) && !natted(L, X)) return 'natin';
  const yDst = yw.ip;
  if (!aclPermits(y, yw.aclIn, { proto: 'udp', src: px, dst: yDst, port })) return 'acl:' + Y;
  if (!aclPermits(x, xw.aclIn, { proto: 'udp', src: py, dst: xw.ip, port })) return 'acl:' + X;
  return 'ok';
}
function pskFor(r, profName, peerIp) {
  const pf = r.prof[profName]; if (!pf || !pf.kr) return null; const k = r.kr[pf.kr]; if (!k) return null;
  for (const p of Object.values(k.peers)) if (p.addr != null && netOf(peerIp, p.mask) === netOf(p.addr, p.mask) && p.psk) return p.psk;
  return null;
}
const SID = '(SESSION ID = 1,SA ID = 1)';
const DHN = { 1: '768_MODP', 2: '1024_MODP', 5: '1536_MODP', 14: '2048_MODP', 15: '3072_MODP', 16: '4096_MODP', 19: '256_ECP', 20: '384_ECP', 21: '521_ECP', 24: '2048_256_MODP' };
const dhName = g => `DH_GROUP_${DHN[g] || g}/Group ${g}`;
const propTxt = p => `${p.enc.map(x => x.toUpperCase()).join(' ')} ${p.int.map(x => x.toUpperCase()).join(' ')} ${p.int.map(x => x.toUpperCase()).join(' ')} ${p.grp.map(dhName).join(' ')}`;
const espName = enc => { const m = /^esp-(aes|gcm) (\d+)$/.exec(enc || ''); if (!m) return enc || ''; return m[1] === 'aes' ? (m[2] === '128' ? 'esp-aes' : `esp-${m[2]}-aes`) : `esp-gcm ${m[2]}`; };
const tsTxt = t => t ? `${n2ip(t.s)}/${n2ip(~t.sw >>> 0)} -> ${n2ip(t.d)}/${n2ip(~t.dw >>> 0)}` : 'none';
const pkt = (dir, a, b, port) => `IKEv2:${SID}:${dir === 'in' ? 'Received' : 'Sending'} Packet [${dir === 'in' ? 'From' : 'To'} ${n2ip(a)}:${port}/${dir === 'in' ? 'To' : 'From'} ${n2ip(b)}:${port}/VRF i0:f0]`;
const retrans = (peer, me, port) => `IKEv2:${SID}:Retransmitting packet [To ${n2ip(peer)}:${port}/From ${n2ip(me)}:${port}/VRF i0:f0]\nIKEv2-ERROR:${SID}:: Maximum number of retransmissions reached`;
const aclLog = (acl, src, dst, port) => `%SEC-6-IPACCESSLOGP: list ${acl} denied udp ${n2ip(src)}(${port}) -> ${n2ip(dst)}(${port}), 1 packet`;
const notify = n => `IKEv2-ERROR:${SID}:: Received NOTIFY payload: ${n}`;
function nego(L, X, p) {
  const x = L.R[X], peer = p.peer, Y = byPub(L, peer), lx = locIp(L, X);
  const E = (stage, ix, iy) => ({ ok: false, stage, ix, iy, Y });
  if (p.missingProf) return E('cfg', `IKEv2-ERROR:: Tunnel protection: IPsec profile ${p.ipsp} does not exist`);
  if (!p.prof || !x.prof[p.prof]) return E('cfg', `IKEv2-ERROR:: No IKEv2 profile attached to ${p.kind === 'vti' ? 'IPsec profile ' + p.ipsp : 'crypto map ' + p.map + ' ' + p.seq}`);
  if (!Y) return E('timeout', retrans(peer, lx, 500));
  const y = L.R[Y], px = pubIp(L, X), ly = locIp(L, Y), aclY = y.ifs[wanOf(L, Y)].aclIn;
  const nt = natted(L, X) || natted(L, Y);
  const r5 = reach(L, X, Y, 500);
  if (r5 !== 'ok') return E('timeout', retrans(peer, lx, 500), r5 === 'acl:' + Y ? aclLog(aclY, px, ly, 500) : null);
  let ch = null;
  for (const a of propsOf(x)) { for (const b of propsOf(y)) { const enc = a.enc.find(v => b.enc.includes(v)), int = a.int.find(v => b.int.includes(v)), grp = a.grp.find(v => b.grp.includes(v)); if (enc && int && grp) { ch = { enc, int, grp }; break; } } if (ch) break; }
  const pfx = propsOf(x)[0] || DEFPROP, pfy = propsOf(y)[0] || DEFPROP;
  if (!ch) return E('sa_init', `${pkt('in', peer, lx, 500)}\n${notify('NO_PROPOSAL_CHOSEN')}`, `IKEv2:${SID}:Received Policies:\n Proposal 1: ${propTxt(pfx)}\nIKEv2:${SID}:Failed to find a matching policy\nIKEv2:${SID}:Expected Policies:\n Proposal 1: ${propTxt(pfy)}\n${pkt('out', px, ly, 500)}\nIKEv2:${SID}:Sending NOTIFY: NO_PROPOSAL_CHOSEN`);
  if (nt) { const r45 = reach(L, X, Y, 4500); if (r45 !== 'ok') return E('auth', `IKEv2:${SID}:NAT detected float to init port 4500, resp port 4500\n${retrans(peer, lx, 4500)}`, r45 === 'acl:' + Y ? aclLog(aclY, px, ly, 4500) : null); }
  const pfX = x.prof[p.prof];
  if (pfX.authL !== 'pre-share' || pfX.authR !== 'pre-share') return E('auth', `IKEv2-ERROR:${SID}:: Authentication method not configured in IKEv2 profile ${p.prof}`);
  const kx = pskFor(x, p.prof, peer);
  if (!kx) return E('auth', `IKEv2:% Getting preshared key from profile keyring ${pfX.kr || 'none'}\nIKEv2-ERROR:${SID}:: Failed to locate an item in the database`);
  const ypn = Object.keys(y.prof).find(n => (y.prof[n].match || []).some(m => netOf(px, m.mask) === netOf(m.ip, m.mask)));
  if (!ypn) return E('auth', notify('AUTHENTICATION_FAILED'), `IKEv2:${SID}:Searching policy based on peer's identity '${n2ip(px)}' of type 'IPv4 address'\nIKEv2-ERROR:${SID}:: Failed to find a matching IKEv2 profile\nIKEv2:${SID}:Sending NOTIFY: AUTHENTICATION_FAILED`);
  const ky = pskFor(y, ypn, px);
  if (!ky || ky !== kx) return E('auth', notify('AUTHENTICATION_FAILED'), `IKEv2:${SID}:Verify peer's authentication data\n${ky ? `IKEv2-ERROR:${SID}:: Failed to verify peer's authentication data` : `IKEv2:% Getting preshared key from profile keyring ${y.prof[ypn].kr || 'none'}\nIKEv2-ERROR:${SID}:: Failed to locate an item in the database`}\nIKEv2-ERROR:${SID}:: Auth exchange failed`);
  const q = policies(L, y).find(z => z.peer === px);
  if (!q) return E('child', notify('TS_UNACCEPTABLE'), `IKEv2-ERROR:${SID}:: No crypto map or tunnel interface matches peer ${n2ip(px)}\nIKEv2:${SID}:Sending NOTIFY: TS_UNACCEPTABLE`);
  const tx = x.tset[p.tset], ty = y.tset[q.tset];
  if (!tx || !ty || tx.enc !== ty.enc || tx.int !== ty.int || tx.mode !== ty.mode) return E('child', notify('NO_PROPOSAL_CHOSEN'), `IKEv2-ERROR:${SID}:: IPsec policy invalid: received ESP ${tx ? espName(tx.enc) + ' ' + (tx.int || '') : 'none'}, transform set ${ty ? espName(ty.enc) + ' ' + (ty.int || '') : 'none'} configured\nIKEv2:${SID}:Sending NOTIFY: NO_PROPOSAL_CHOSEN`);
  const t0 = p.ts[0];
  const okTs = t0 && q.ts.some(t => t.s === t0.d && t.sw === t0.dw && t.d === t0.s && t.dw === t0.sw);
  if (!okTs) return E('child', notify('TS_UNACCEPTABLE'), `IKEv2-ERROR:${SID}:: Traffic selectors not acceptable: received ${tsTxt(t0)}, configured ${tsTxt(q.ts[0])}\nIKEv2:${SID}:Sending NOTIFY: TS_UNACCEPTABLE`);
  return { ok: true, Y, q, ch, tset: tx, nt, profY: ypn };
}
function compute(L) {
  const C = { pol: {}, sa: [], tun: {}, errs: [], byPol: {} };
  L.c = C;
  for (let pass = 0; pass < 2; pass++) {
    C.sa = []; C.errs = []; C.byPol = {};
    for (const rn of Object.keys(L.R)) C.pol[rn] = policies(L, rn ? L.R[rn] : null);
    const seen = new Set();
    for (const X of Object.keys(L.R)) for (const p of C.pol[X]) {
      const kx = X + '|' + p.ifn + '|' + (p.seq || '');
      if (seen.has(kx)) continue;
      let r = nego(L, X, p), init = X, pol = p;
      if (!r.ok && r.Y) { const Y = r.Y; const q = C.pol[Y].find(z => z.peer === pubIp(L, X)); if (q) { const r2 = nego(L, Y, q); if (r2.ok) { r = r2; init = Y; pol = q; } else { C.errs.push({ rn: Y, msg: r2.ix }); if (r2.iy) C.errs.push({ rn: X, msg: r2.iy }); } } }
      if (r.ok) {
        const ky = r.Y + '|' + r.q.ifn + '|' + (r.q.seq || '');
        seen.add(init + '|' + pol.ifn + '|' + (pol.seq || '')); seen.add(ky);
        const a = init, b = r.Y, pa = pol, pb = r.q;
        const key = [a + ':' + pa.ifn + (pa.seq || ''), b + ':' + pb.ifn + (pb.seq || '')].sort().join('<->');
        const sa = { key, a, b, pa, pb, ch: r.ch, tset: r.tset, nt: r.nt };
        C.sa.push(sa); C.byPol[a + '|' + pa.ifn + '|' + (pa.seq || '')] = sa; C.byPol[b + '|' + pb.ifn + '|' + (pb.seq || '')] = sa;
        if (pa.kind === 'vti') C.tun[a + '|' + pa.ifn] = true; if (pb.kind === 'vti') C.tun[b + '|' + pb.ifn] = true;
      } else { seen.add(kx); C.errs.push({ rn: X, msg: r.ix }); if (r.iy && r.Y) C.errs.push({ rn: r.Y, msg: r.iy }); }
    }
  }
  { const sn = new Set(); C.errs = C.errs.filter(e => { const k = e.rn + e.msg; if (sn.has(k)) return false; sn.add(k); return true; }); }
  // logs
  const cur = {};
  for (const sa of C.sa) cur[sa.key] = sa;
  if (!L.quiet) {
    for (const [k, sa] of Object.entries(cur)) if (!L.st.up[k]) { L.st.t[k] = Date.now(); for (const [rn, p, peer] of [[sa.a, sa.pa, sa.b], [sa.b, sa.pb, sa.a]]) { emit(L, rn, `%CRYPTO-5-SESSION_STATUS: Crypto tunnel is UP  .  Peer ${n2ip(pubIp(L, peer))}:${sa.nt ? 4500 : 500}       Id: ${n2ip(pubIp(L, peer))}`, true); if (p.kind === 'vti') emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(p.ifn)}, changed state to up`, true); } }
    for (const [k, sa] of Object.entries(L.st.up)) if (!cur[k]) for (const [rn, p, peer] of [[sa.a, sa.pa, sa.b], [sa.b, sa.pb, sa.a]]) { if (!L.R[rn]) continue; emit(L, rn, `%CRYPTO-5-SESSION_STATUS: Crypto tunnel is DOWN. Peer ${n2ip(pubIp(L, peer))}:500       Id: ${n2ip(pubIp(L, peer))}`, true); if (p.kind === 'vti') emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(p.ifn)}, changed state to down`, true); }
    const ne = {};
    for (const e of C.errs) { const k = e.rn + '|' + e.msg; ne[k] = 1; if (!L.st.errs[k]) { if (/^%SEC/.test(e.msg)) emit(L, e.rn, e.msg, true); else if (L.R[e.rn].dbg) emit(L, e.rn, e.msg, false); } }
    L.st.errs = ne;
  } else { const ne = {}; for (const e of C.errs) ne[e.rn + '|' + e.msg] = 1; L.st.errs = ne; for (const k in cur) L.st.t[k] = Date.now(); }
  L.st.up = cur;
}
function emit(L, rn, line, sys) { const r = L.R[rn]; if (L.quiet) return; for (const ln of String(line).split('\n')) { const s = /^ /.test(ln) ? ln : stamp() + ln; if (sys) { r.log.push(s); if (r.log.length > 200) r.log.shift(); } if (!L.mute) r.out.push(s); } }

// ---------------------------------------------------------------- plan de données
const hostOf = (L, ip) => (L.spec.hosts || []).find(h => ip2n(h.ip) === ip);
function carry(L, R, pk, trace) {
  for (let ttl = 0; ttl < 16; ttl++) {
    const r = L.R[R];
    if (Object.values(r.ifs).some(i => i.ip === pk.dst && !i.shut)) return { ok: true, at: R };
    const e = lookup(L, r, pk.dst); if (!e) return { ok: false, why: 'U', at: R };
    const out = r.ifs[e.ifn];
    if (e.code === 'C' && !out.name.startsWith('Tu') && out.name !== wanOf(L, R)) { const h = hostOf(L, pk.dst); return h && h.r === R ? { ok: true, at: h.name } : { ok: false, why: '.', at: R }; }
    if (out.name.startsWith('Tu')) {
      const sa = L.c.byPol[R + '|' + out.name + '|']; if (!sa) return { ok: false, why: '.', at: R };
      const peer = sa.a === R ? sa.b : sa.a; trace.push({ sa: sa.key, from: R, to: peer }); R = peer; continue;
    }
    if (out.name === wanOf(L, R)) {
      for (const n of r.nat) if (n.ifn === out.name && !pk.nat && aclPermits(r, n.acl, { ...pk, proto: 'ip' }) && r.acl[n.acl]) { trace.push({ nat: R, l: pk.src, g: out.ip, o: pk.dst }); pk = { ...pk, osrc: pk.src, src: out.ip, nat: true }; break; }
      if (out.cmap && r.cmap[out.cmap]) {
        let hit = null;
        for (const p of L.c.pol[R]) if (p.kind === 'cmap' && p.ifn === out.name && aclMatch(r, p.acl, { ...pk, proto: 'ip' }) === 'permit') { hit = p; break; }
        if (hit) { const sa = L.c.byPol[R + '|' + hit.ifn + '|' + hit.seq]; if (!sa) return { ok: false, why: '.', at: R }; const peer = sa.a === R ? sa.b : sa.a; trace.push({ sa: sa.key, from: R, to: peer }); R = peer; continue; }
      }
      const Y = byPub(L, pk.dst); if (Y) { R = Y; continue; }
      return { ok: false, why: '.', at: 'Internet' };
    }
    return { ok: false, why: '.', at: R };
  }
  return { ok: false, why: '.', at: R };
}
function ping(L, rn, dst, src) {
  const r = L.R[rn];
  if (src == null) { const e = lookup(L, r, dst); if (!e) return { res: 'U' }; src = r.ifs[e.ifn].ip; }
  const t1 = [], a = carry(L, rn, { src, dst }, t1);
  if (!a.ok) return { res: a.why, t: t1 };
  const startBack = L.R[a.at] ? a.at : (hostOf(L, dst) || {}).r;
  const t2 = [], b = carry(L, startBack, { src: dst, dst: src }, t2);
  return { res: b.ok ? '!' : b.why, t: t1.concat(t2), natted: t1.some(x => x.nat) };
}
function count(L, tr, n) { for (const x of tr) if (x.sa) { const c = L.st.cnt[x.sa] ||= {}; const e = c[x.from] ||= { enc: 0, dec: 0 }; const d = c[x.to] ||= { enc: 0, dec: 0 }; e.enc += n; d.dec += n; } }

// ---------------------------------------------------------------- CLI
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', prop: '(config-ikev2-proposal)#', pol: '(config-ikev2-policy)#', kr: '(config-ikev2-keyring)#', krp: '(config-ikev2-keyring-peer)#', prof: '(config-ikev2-profile)#', tset: '(cfg-crypto-trans)#', ipsp: '(ipsec-profile)#', cmap: '(config-crypto-map)#', acl: '(config-ext-nacl)#' };
const isCfg = m => !['exec', 'priv'].includes(m);
const R_ = S => S.L.R[S.rn];
const INV = '__INV__';
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null });
const pIf = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
function addr(a, i) { // any | host X | X W
  const k = (a[i] || '').toLowerCase();
  if (k === 'any') return { ip: 0, w: 0xFFFFFFFF, n: 1 };
  if (k === 'host') { const ip = ip2n(a[i + 1]); return ip == null ? null : { ip, w: 0, n: 2 }; }
  const ip = ip2n(a[i]), w = ip2n(a[i + 1]); if (ip == null || w == null) return null; return { ip: netOf(ip, ~w >>> 0), w, n: 2 };
}
function aclEntry(r, name, a, n, seqIn) {
  let i = 0, seq = seqIn; if (/^\d+$/.test(a[0])) { seq = +a[0]; i = 1; }
  const act = (a[i] || '').toLowerCase(); if (act === 'remark') return '';
  if (act !== 'permit' && act !== 'deny') return INV;
  const proto = (a[i + 1] || '').toLowerCase(); if (!['ip', 'udp', 'tcp', 'esp', 'icmp', 'gre', 'ahp'].includes(proto)) return INV;
  const s = addr(a, i + 2); if (!s) return INV; const d = addr(a, i + 2 + s.n); if (!d) return INV;
  let j = i + 2 + s.n + d.n, port = null;
  if ((a[j] || '').toLowerCase() === 'eq') { const v = a[j + 1]; port = /^\d+$/.test(v) ? +v : PORTS[(v || '').toLowerCase()]; if (port == null) return INV; }
  const list = r.acl[name] ||= [];
  if (seq == null) seq = (list.length ? Math.max(...list.map(e => e.seq)) : 0) + 10;
  const ent = { seq, act, proto, s: s.ip, sw: s.w, d: d.ip, dw: d.w, port, log: a.slice(j).some(x => /^log$/i.test(x)) };
  if (n) { const k = list.findIndex(e => e.act === act && e.proto === proto && e.s === ent.s && e.sw === ent.sw && e.d === ent.d && e.dw === ent.dw && e.port === port); if (k >= 0) list.splice(k, 1); return ''; }
  const ex = list.findIndex(e => e.seq === seq); if (ex >= 0) list.splice(ex, 1);
  list.push(ent); return '';
}
const curIf = S => R_(S).ifs[S.ctx.ifn];
const CMD = {};
const SHOW = [
  C_('show running-config', (S, a) => showRun(S), { rest: 1 }),
  C_('show ip interface brief', S => showIpBrief(S)),
  C_('show ip route', S => showRoute(S), { rest: 1 }),
  C_('show crypto ikev2 sa', (S, a) => showIkeSa(S, a), { rest: 1, sub: [['detailed', 'Détails']] }),
  C_('show crypto ipsec sa', S => showIpsecSa(S), { rest: 1 }),
  C_('show crypto session', S => showSession(S), { rest: 1 }),
  C_('show crypto ikev2 proposal', S => showProp(S), { rest: 1 }),
  C_('show crypto ikev2 profile', S => showProf(S), { rest: 1 }),
  C_('show crypto ipsec transform-set', S => showTset(S), { rest: 1 }),
  C_('show crypto map', S => showCmap(S), { rest: 1 }),
  C_('show access-lists', S => showAcl(S), { rest: 1 }),
  C_('show ip nat translations', S => showNat(S)),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1 }),
  C_('show logging', S => { const n = R_(S).log.length; return ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '', 'No Inactive Message Discriminator.', '', '', `    Console logging: level debugging, ${n} messages logged, xml disabled,`, '                     filtering disabled', '    Monitor logging: level debugging, 0 messages logged, xml disabled,', '                     filtering disabled', `    Buffer logging:  level debugging, ${n} messages logged, xml disabled,`, '                    filtering disabled', '    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    Persistent logging: disabled', '', 'Log Buffer (8192 bytes):', '', ...R_(S).log].join('\n'); }),
];
const EXECC = [...SHOW, C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'A.B.C.D [source <interface>]' }), C_('terminal length', () => '', { rest: 1 }), C_('exit', S => { S.mode = 'exec'; return ''; })];
CMD.exec = [...EXECC, C_('enable', S => { S.mode = 'priv'; return ''; })];
CMD.priv = [...EXECC, C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
  C_('clear crypto session', S => { L_reset(S.L); return ''; }, { rest: 1 }), C_('clear crypto ikev2 sa', S => { L_reset(S.L); return ''; }, { rest: 1 }),
  C_('debug crypto ikev2', S => { R_(S).dbg = true; for (const e of S.L.c.errs) if (e.rn === S.rn && !/^%SEC/.test(e.msg)) for (const ln of e.msg.split('\n')) R_(S).out.push(/^ /.test(ln) ? ln : stamp() + ln); return 'IKEv2 default debugging is on'; }, { rest: 1 }),
  C_('undebug all', S => { R_(S).dbg = false; return 'All possible debugging has been turned off'; }), C_('no debug all', S => { R_(S).dbg = false; return 'All possible debugging has been turned off'; }),
  C_('write memory', () => 'Building configuration...\n[OK]'), C_('copy running-config startup-config', () => 'Destination filename [startup-config]? \n[OK]')];
function L_reset(L) { L.st.up = {}; compute(L); }
const ENDC = [C_('end', S => { S.mode = 'priv'; return ''; })];
const toConf = S => { S.mode = 'conf'; return ''; };
CMD.conf = [
  C_('hostname', (S, a, n) => { R_(S).host = n ? R_(S).name : a[0] || R_(S).host; return ''; }, { rest: 1, ph: 'WORD' }),
  C_('interface', (S, a, n) => { const p = pIf(a); if (!p) return INV; const r = R_(S); if (n) { if (p.ifn.startsWith('Tu') && r.ifs[p.ifn]) delete r.ifs[p.ifn]; return ''; } if (!r.ifs[p.ifn]) { if (p.ifn.startsWith('Tu') || p.ifn.startsWith('Lo')) { r.ifs[p.ifn] = mkIf(p.ifn); S.mode = 'if'; S.ctx.ifn = p.ifn; return p.ifn.startsWith('Tu') ? `${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(p.ifn)}, changed state to down` : ''; } return INV; } S.mode = 'if'; S.ctx.ifn = p.ifn; return ''; }, { rest: 1, ph: '<interface>' }),
  C_('ip route', (S, a, n) => { const p = ip2n(a[0]), m = ip2n(a[1]); if (p == null || m == null || !validMask(m)) return INV; const r = R_(S); let nh = null, ifn = null; if (n && a.length === 2) { const pp0 = netOf(p, m); r.routes = r.routes.filter(s => !(s.p === pp0 && s.m === m)); return ''; } const q = pIf(a.slice(2)); if (q) { ifn = q.ifn; if (a[2 + q.used]) nh = ip2n(a[2 + q.used]); } else { nh = ip2n(a[2]); if (nh == null) return INV; } const pp = netOf(p, m); r.routes = r.routes.filter(s => !(s.p === pp && s.m === m && (n ? true : (s.nh === nh && s.ifn === ifn)))); if (!n) r.routes.push({ p: pp, m, nh, ifn }); return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D <next-hop|interface>' }),
  C_('ip access-list extended', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).acl[a[0]]; return ''; } R_(S).acl[a[0]] ||= []; S.mode = 'acl'; S.ctx.acl = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('ip nat inside source list', (S, a, n) => { const name = a[0]; if (!name || !/^int/i.test(a[1] || '')) return '% Syntaxe : ip nat inside source list ACL interface <if> overload'; const p = pIf(a.slice(2)); if (!p) return INV; const r = R_(S); r.nat = r.nat.filter(x => x.acl !== name); if (!n) r.nat.push({ acl: name, ifn: p.ifn }); return ''; }, { rest: 1 }),
  C_('crypto ikev2 proposal', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).prop[a[0]]; return ''; } R_(S).prop[a[0]] ||= { name: a[0], enc: [], int: [], grp: [] }; S.mode = 'prop'; S.ctx.prop = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto ikev2 policy', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).pol[a[0]]; return ''; } R_(S).pol[a[0]] ||= { props: [] }; S.mode = 'pol'; S.ctx.pol = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto ikev2 keyring', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).kr[a[0]]; return ''; } R_(S).kr[a[0]] ||= { peers: {} }; S.mode = 'kr'; S.ctx.kr = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto ikev2 profile', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).prof[a[0]]; return ''; } R_(S).prof[a[0]] ||= { match: [], authL: null, authR: null, kr: null }; S.mode = 'prof'; S.ctx.prof = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto ipsec transform-set', (S, a, n) => { const name = a[0]; if (!name) return INV; if (n) { delete R_(S).tset[name]; return ''; } const t = a.slice(1).map(x => x.toLowerCase()); let enc = null, int = null, k = 0; while (k < t.length) { if (/^esp-(aes|gcm|3des|null)$/.test(t[k])) { enc = t[k]; if (/^\d+$/.test(t[k + 1] || '')) { enc += ' ' + t[k + 1]; k++; } else if (t[k] !== 'esp-3des' && t[k] !== 'esp-null') enc += ' 128'; } else if (/^esp-(sha|sha256|sha384|sha512|md5)-hmac$/.test(t[k])) int = t[k]; else return INV; k++; } if (!enc) return '% Indique au moins un algorithme de chiffrement ESP (ex : esp-aes 256)'; R_(S).tset[name] = { enc, int: int || (enc.startsWith('esp-gcm') ? 'gcm' : null), mode: (R_(S).tset[name] || {}).mode || 'tunnel' }; S.mode = 'tset'; S.ctx.tset = name; return ''; }, { rest: 1, ph: 'NOM esp-aes 256 esp-sha256-hmac' }),
  C_('crypto ipsec profile', (S, a, n) => { if (!a[0]) return INV; if (n) { delete R_(S).ipsp[a[0]]; return ''; } R_(S).ipsp[a[0]] ||= { tset: null, ikprof: null, pfs: null }; S.mode = 'ipsp'; S.ctx.ipsp = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('crypto map', (S, a, n) => { const name = a[0], seq = +a[1]; if (!name || !(seq >= 1)) return INV; const r = R_(S); if (n) { if (r.cmap[name]) delete r.cmap[name].ent[seq]; return ''; } r.cmap[name] ||= { ent: {} }; r.cmap[name].ent[seq] ||= { peer: null, tset: null, ikprof: null, acl: null, pfs: null }; S.mode = 'cmap'; S.ctx.cmap = [name, seq]; return (r.cmap[name].ent[seq].peer == null) ? '% NOTE: This new crypto map will remain disabled until a peer\n        and a valid access list have been configured.' : ''; }, { rest: 1, ph: 'NOM <seq> ipsec-isakmp' }),
  ...ENDC, C_('exit', S => { S.mode = 'priv'; return ''; }),
];
CMD.if = [
  C_('ip address', (S, a, n) => { const i = curIf(S); if (n) { i.ip = i.mask = null; return ''; } const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null || m == null || !validMask(m)) return INV; i.ip = ip; i.mask = m; return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
  C_('shutdown', (S, a, n) => { curIf(S).shut = !n; return ''; }),
  C_('description', (S, a, n) => { curIf(S).desc = n ? '' : a.join(' '); return ''; }, { rest: 1 }),
  C_('ip nat inside', (S, a, n) => { curIf(S).natIn = !n; return ''; }), C_('ip nat outside', (S, a, n) => { curIf(S).natOut = !n; return ''; }),
  C_('ip access-group', (S, a, n) => { if (n) { curIf(S).aclIn = null; return ''; } if (!a[0] || !/^in$/i.test(a[1] || '')) return '% Ce simulateur gère : ip access-group NOM in'; curIf(S).aclIn = a[0]; return ''; }, { rest: 1, ph: 'NOM in' }),
  C_('crypto map', (S, a, n) => { const i = curIf(S); if (n) { i.cmap = null; return ''; } if (!a[0]) return INV; i.cmap = a[0]; return `${stamp()}%CRYPTO-6-ISAKMP_ON_OFF: ISAKMP is ON`; }, { rest: 1, ph: 'NOM' }),
  C_('tunnel source', (S, a, n) => { const i = curIf(S); if (n) { i.tun.src = null; return ''; } const p = pIf(a); if (!p) return INV; i.tun.src = p.ifn; return ''; }, { rest: 1, ph: '<interface>' }),
  C_('tunnel destination', (S, a, n) => { const i = curIf(S); if (n) { i.tun.dst = null; return ''; } const ip = ip2n(a[0]); if (ip == null) return INV; i.tun.dst = ip; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('tunnel mode ipsec ipv4', (S, a, n) => { curIf(S).tun.ipsec = !n; return ''; }), C_('tunnel mode gre ip', (S, a, n) => { curIf(S).tun.ipsec = false; return ''; }),
  C_('tunnel protection ipsec profile', (S, a, n) => { const i = curIf(S); if (n) { i.tun.prot = null; return ''; } if (!a[0]) return INV; i.tun.prot = a[0]; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('ip tcp adjust-mss', (S, a, n) => { curIf(S).mss = n ? null : +a[0] || null; return ''; }, { rest: 1, ph: '<500-1460>' }),
  C_('ip mtu', (S, a, n) => { curIf(S).mtu = n ? null : +a[0] || null; return ''; }, { rest: 1 }),
  C_('exit', toConf), ...ENDC,
];
CMD.prop = [
  C_('encryption', (S, a, n) => { const v = a.map(x => x.toLowerCase()); if (v.some(x => !ENC.includes(x))) return INV; const p = R_(S).prop[S.ctx.prop]; p.enc = n ? p.enc.filter(x => !v.includes(x)) : [...new Set(p.enc.concat(v))]; return ''; }, { rest: 1, sub: ENC.map(x => [x, '']) }),
  C_('integrity', (S, a, n) => { const v = a.map(x => x.toLowerCase()); if (v.some(x => !INTG.includes(x))) return INV; const p = R_(S).prop[S.ctx.prop]; p.int = n ? p.int.filter(x => !v.includes(x)) : [...new Set(p.int.concat(v))]; return ''; }, { rest: 1, sub: INTG.map(x => [x, '']) }),
  C_('group', (S, a, n) => { if (a.some(x => !GRP.includes(x))) return INV; const p = R_(S).prop[S.ctx.prop]; p.grp = n ? p.grp.filter(x => !a.includes(x)) : [...new Set(p.grp.concat(a))]; return ''; }, { rest: 1, sub: GRP.map(x => [x, 'DH group ' + x]) }),
  C_('exit', toConf), ...ENDC,
];
CMD.pol = [C_('proposal', (S, a, n) => { const p = R_(S).pol[S.ctx.pol]; if (!a[0]) return INV; p.props = p.props.filter(x => x !== a[0]); if (!n) p.props.push(a[0]); return ''; }, { rest: 1, ph: 'NOM' }), C_('match address local', () => '', { rest: 1 }), C_('exit', toConf), ...ENDC];
CMD.kr = [C_('peer', (S, a, n) => { if (!a[0]) return INV; const k = R_(S).kr[S.ctx.kr]; if (n) { delete k.peers[a[0]]; return ''; } k.peers[a[0]] ||= { addr: null, mask: 0xFFFFFFFF, psk: null }; S.mode = 'krp'; S.ctx.krp = a[0]; return ''; }, { rest: 1, ph: 'NOM' }), C_('exit', toConf), ...ENDC];
const krp = S => R_(S).kr[S.ctx.kr].peers[S.ctx.krp];
CMD.krp = [
  C_('address', (S, a, n) => { if (n) { krp(S).addr = null; return ''; } const ip = ip2n(a[0]); if (ip == null) return INV; krp(S).addr = ip; krp(S).mask = a[1] ? ip2n(a[1]) ?? 0xFFFFFFFF : 0xFFFFFFFF; return ''; }, { rest: 1, ph: 'A.B.C.D [masque]' }),
  C_('pre-shared-key', (S, a, n) => { if (n) { krp(S).psk = null; return ''; } let v = a.slice(); if (/^(local|remote)$/i.test(v[0])) v = v.slice(1); if (v[0] === '0' || v[0] === '6') v = v.slice(1); if (!v.length) return INV; krp(S).psk = v.join(' '); return ''; }, { rest: 1, ph: 'CLÉ' }),
  C_('exit', S => { S.mode = 'kr'; return ''; }), ...ENDC];
const prof = S => R_(S).prof[S.ctx.prof];
CMD.prof = [
  C_('match identity remote address', (S, a, n) => { const ip = ip2n(a[0]); if (ip == null) return INV; const m = a[1] ? ip2n(a[1]) : 0xFFFFFFFF; const P = prof(S); P.match = P.match.filter(x => x.ip !== ip); if (!n) P.match.push({ ip, mask: m ?? 0xFFFFFFFF }); return ''; }, { rest: 1, ph: 'A.B.C.D [masque]' }),
  C_('authentication local', (S, a, n) => { prof(S).authL = n ? null : (/^pre/i.test(a[0] || '') ? 'pre-share' : a[0] || null); return /^pre/i.test(a[0] || '') || n ? '' : '% Ce simulateur gère : pre-share'; }, { rest: 1, sub: [['pre-share', 'Clé pré-partagée'], ['rsa-sig', 'Certificat']] }),
  C_('authentication remote', (S, a, n) => { prof(S).authR = n ? null : (/^pre/i.test(a[0] || '') ? 'pre-share' : a[0] || null); return /^pre/i.test(a[0] || '') || n ? '' : '% Ce simulateur gère : pre-share'; }, { rest: 1, sub: [['pre-share', 'Clé pré-partagée'], ['rsa-sig', 'Certificat']] }),
  C_('keyring local', (S, a, n) => { prof(S).kr = n ? null : a[0] || null; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('dpd', () => '', { rest: 1 }), C_('lifetime', () => '', { rest: 1 }),
  C_('exit', toConf), ...ENDC];
CMD.tset = [C_('mode', (S, a) => { const m = (a[0] || '').toLowerCase(); if (!/^(tunnel|transport)$/.test(m)) return INV; R_(S).tset[S.ctx.tset].mode = m; return ''; }, { rest: 1, sub: [['tunnel', ''], ['transport', '']] }), C_('exit', toConf), ...ENDC];
const ipsp = S => R_(S).ipsp[S.ctx.ipsp];
CMD.ipsp = [C_('set transform-set', (S, a, n) => { ipsp(S).tset = n ? null : a[0] || null; return ''; }, { rest: 1 }), C_('set ikev2-profile', (S, a, n) => { ipsp(S).ikprof = n ? null : a[0] || null; return ''; }, { rest: 1 }), C_('set pfs', (S, a, n) => { ipsp(S).pfs = n ? null : (a[0] || 'group14'); return ''; }, { rest: 1 }), C_('exit', toConf), ...ENDC];
const ce = S => R_(S).cmap[S.ctx.cmap[0]].ent[S.ctx.cmap[1]];
CMD.cmap = [C_('set peer', (S, a, n) => { const ip = ip2n(a[0]); if (n) { ce(S).peer = null; return ''; } if (ip == null) return INV; ce(S).peer = ip; return ''; }, { rest: 1, ph: 'A.B.C.D' }), C_('set transform-set', (S, a, n) => { ce(S).tset = n ? null : a[0] || null; return ''; }, { rest: 1 }), C_('set ikev2-profile', (S, a, n) => { ce(S).ikprof = n ? null : a[0] || null; return ''; }, { rest: 1 }), C_('match address', (S, a, n) => { ce(S).acl = n ? null : a[0] || null; return ''; }, { rest: 1, ph: 'ACL' }), C_('set pfs', (S, a, n) => { ce(S).pfs = n ? null : (a[0] || 'group14'); return ''; }, { rest: 1 }), C_('exit', toConf), ...ENDC];
CMD.acl = [C_('permit', (S, a, n) => aclEntry(R_(S), S.ctx.acl, ['permit', ...a], n), { rest: 1, ph: 'proto source dest [eq port]' }), C_('deny', (S, a, n) => aclEntry(R_(S), S.ctx.acl, ['deny', ...a], n), { rest: 1, ph: 'proto source dest [eq port]' }), C_('remark', () => '', { rest: 1 }), C_('exit', toConf), ...ENDC];
const HELP = { show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', ping: 'Send echo messages', crypto: 'Encryption module', ikev2: 'Configure IKEv2', ipsec: 'Configure IPSec', interface: 'Select an interface to configure', 'ip': 'IP configuration', tunnel: 'Protocol-over-protocol tunneling', 'access-list': 'Named access-list', proposal: 'Define IKEv2 proposals', policy: 'Define IKEv2 policies', keyring: 'Define IKEv2 keyring', profile: 'Define IKEv2 profiles', 'transform-set': 'Define transform and settings', map: 'Enter a crypto map', session: 'Crypto session', sa: 'Security associations', encryption: 'Set encryption algorithm', integrity: 'Set integrity hash algorithm', group: 'Set the Diffie-Hellman group', peer: 'Configure a Peer and associated keys', address: 'IP address', 'pre-shared-key': 'pre-shared key', match: 'Match values', authentication: 'Set authentication method', set: 'Set values', debug: 'Debugging functions', clear: 'Reset functions', route: 'Establish static routes', nat: 'NAT configuration', 'access-group': 'Specify access control for packets', destination: 'destination of tunnel', source: 'source of tunnel packets', protection: 'Enable tunnel protection', mode: 'tunnel encapsulation method' };

function prompt(S) { return R_(S).host + MODES[S.mode]; }
const tok = s => s.trim().split(/\s+/).filter(Boolean);
function resolve(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); let best = null;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i === c.w.length && (!best || c.w.length > best.w.length)) best = c; }
  if (best) { for (let i = 0; i < best.w.length; i++) { if (best.w[i] === lt[i]) continue; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i])); if (alts.size > 1) return { err: 'amb' }; } if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length }; return { c: best, args: toks.slice(best.w.length) }; }
  let maxI = 0, partial = false; for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) { const i = lt.length - 1; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))).map(c => c.w.slice(0, i + 1).join(' '))); if (alts.size > 1 && ![...alts].some(a => a.split(' ')[i] === lt[i])) return { err: 'amb' }; return { err: 'inc' }; }
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) { const t = tok(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat(prompt(S).length + idx) + '^\n% Invalid input detected at \'^\' marker.'; }
function pipes(text, ps) { let lines = text.split('\n'); for (const p of ps) { const t = tok(p); if (!t.length) continue; const k = t[0].toLowerCase(); const re = new RegExp(t.slice(1).join(' ').replace(/[+?^${}()|[\]\\]/g, '\\$&')); if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l)); else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l)); else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); } else if ('section'.startsWith(k)) { const o = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) o.push(l); } lines = o; } } return lines.join('\n'); }
function exec(S, line) {
  const L = S.L;
  if (S.pending) { const f = S.pending; S.pending = null; return { out: f(line.trim()) || '' }; }
  const [cmd, ...pp] = line.split('|'); let t = tok(cmd); if (!t.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = S.mode, ctx = S.ctx; S.mode = 'priv'; const r = exec(S, t.slice(1).join(' ') + (pp.length ? '|' + pp.join('|') : '')); if (S.mode === 'priv') { S.mode = sv; S.ctx = ctx; } return r; }
  let neg = false;
  if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); if (!t.length) return { out: '% Incomplete command.' }; }
  if (mode === 'acl' && /^\d+$/.test(t[0])) { const r = R_(S), list = r.acl[S.ctx.acl] ||= []; let o2; if (neg && t.length === 1) { const k = list.findIndex(e => e.seq === +t[0]); if (k >= 0) list.splice(k, 1); o2 = ''; } else o2 = aclEntry(r, S.ctx.acl, t, neg); if (o2 === INV) o2 = caret(S, line, 1); if (!L.quiet) compute(L); return { out: o2 }; }
  let res = resolve(CMD[mode] || [], t);
  if (!res.c && mode !== 'conf' && isCfg(mode)) { const r2 = resolve(CMD.conf, t); if (r2.c && r2.c.w[0] !== 'exit' && r2.c.w[0] !== 'end') { S.mode = 'conf'; res = r2; } }
  if (!res.c) { if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (res.err === 'inc') return { out: '% Incomplete command.' }; return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)) }; }
  let o = res.c.f(S, res.args, neg);
  if (o === INV) o = caret(S, cmd, t.length - 1 + (neg ? 1 : 0));
  o = o || '';
  if (pp.length && o) o = pipes(o, pp);
  if (isCfg(mode) && !L.quiet) compute(L);
  return { out: o };
}
function words(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tok(line); let list = CMD[S.mode] || [];
  if (isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'do' && (t.length > 1 || ends)) { t = t.slice(1); list = CMD.priv; }
  if (isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'no' && (t.length > 1 || ends)) t = t.slice(1);
  if (isCfg(S.mode) && S.mode !== 'conf' && !(t.length && list.some(c => c.w[0].startsWith(t[0].toLowerCase())))) list = list.concat(CMD.conf.filter(c => c.w[0] !== 'exit' && c.w[0] !== 'end'));
  const prev = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); const o = new Map();
  for (const c of list) { const n = Math.min(prev.length, c.w.length); let ok = true; for (let i = 0; i < n; i++) if (!c.w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; } if (!ok) continue; if (prev.length < c.w.length) { if (c.w[prev.length].startsWith(part)) o.set(c.w[prev.length], HELP[c.w[prev.length]] || ''); } else if (c.rest && prev.length === c.w.length) { (c.sub || []).forEach(([s, d]) => { if (s.startsWith(part)) o.set(s, d); }); if (c.ph && !part) o.set(c.ph, ''); } if (prev.length === c.w.length && !part && !c.ph) o.set('<cr>', ''); }
  return o;
}
function help(S, line) { const o = words(S, line); if (!o.size) return '% Unrecognized command'; const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)); const w = Math.max(...ks.map(k => k.length)) + 2; return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n'); }
function complete(S, line) { if (/\s$/.test(line) || !line.trim()) return null; const o = [...words(S, line).keys()].filter(k => !/^[<A-Z]/.test(k)); const t = tok(line), last = t[t.length - 1]; if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' '; return null; }

// ---------------------------------------------------------------- show
const acs = (ip, w) => w === 0xFFFFFFFF ? 'any' : w === 0 ? 'host ' + n2ip(ip) : n2ip(ip) + ' ' + n2ip(w);
const aclLine = e => `${e.act} ${e.proto} ${acs(e.s, e.sw)} ${acs(e.d, e.dw)}${e.port != null ? ' eq ' + e.port : ''}${e.log ? ' log' : ''}`;
function showRun(S) {
  const r = R_(S), o = ['!', 'version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'];
  for (const [n, p] of Object.entries(r.prop)) o.push('crypto ikev2 proposal ' + n, ...(p.enc.length ? [' encryption ' + p.enc.join(' ')] : []), ...(p.int.length ? [' integrity ' + p.int.join(' ')] : []), ...(p.grp.length ? [' group ' + p.grp.join(' ')] : []), '!');
  for (const [n, p] of Object.entries(r.pol)) o.push('crypto ikev2 policy ' + n, ...p.props.map(x => ' proposal ' + x), '!');
  for (const [n, k] of Object.entries(r.kr)) { o.push('crypto ikev2 keyring ' + n); for (const [pn, p] of Object.entries(k.peers)) o.push(' peer ' + pn, ...(p.addr != null ? ['  address ' + n2ip(p.addr) + (p.mask !== 0xFFFFFFFF ? ' ' + n2ip(p.mask) : '')] : []), ...(p.psk ? ['  pre-shared-key ' + p.psk] : []), ' !'); o.push('!'); }
  for (const [n, p] of Object.entries(r.prof)) o.push('crypto ikev2 profile ' + n, ...p.match.map(m => ' match identity remote address ' + n2ip(m.ip) + ' ' + n2ip(m.mask)), ...(p.authR ? [' authentication remote ' + p.authR] : []), ...(p.authL ? [' authentication local ' + p.authL] : []), ...(p.kr ? [' keyring local ' + p.kr] : []), '!');
  for (const [n, t] of Object.entries(r.tset)) o.push(`crypto ipsec transform-set ${n} ${t.enc}${t.int && t.int !== 'gcm' ? ' ' + t.int : ''}`, ' mode ' + t.mode, '!');
  for (const [n, p] of Object.entries(r.ipsp)) o.push('crypto ipsec profile ' + n, ...(p.tset ? [' set transform-set ' + p.tset] : []), ...(p.pfs ? [' set pfs ' + p.pfs] : []), ...(p.ikprof ? [' set ikev2-profile ' + p.ikprof] : []), '!');
  for (const [n, m] of Object.entries(r.cmap)) for (const [s, e] of Object.entries(m.ent)) o.push(`crypto map ${n} ${s} ipsec-isakmp`, ...(e.peer != null ? [' set peer ' + n2ip(e.peer)] : []), ...(e.tset ? [' set transform-set ' + e.tset] : []), ...(e.ikprof ? [' set ikev2-profile ' + e.ikprof] : []), ...(e.pfs ? [' set pfs ' + e.pfs] : []), ...(e.acl ? [' match address ' + e.acl] : []), '!');
  for (const i of Object.values(r.ifs).sort((a, b) => a.name.localeCompare(b.name))) {
    o.push('interface ' + longIf(i.name)); if (i.desc) o.push(' description ' + i.desc);
    o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address');
    if (i.mtu) o.push(' ip mtu ' + i.mtu); if (i.aclIn) o.push(` ip access-group ${i.aclIn} in`); if (i.natIn) o.push(' ip nat inside'); if (i.natOut) o.push(' ip nat outside'); if (i.mss) o.push(' ip tcp adjust-mss ' + i.mss);
    if (i.tun.src) o.push(' tunnel source ' + longIf(i.tun.src)); if (i.tun.ipsec) o.push(' tunnel mode ipsec ipv4'); if (i.tun.dst != null) o.push(' tunnel destination ' + n2ip(i.tun.dst)); if (i.tun.prot) o.push(' tunnel protection ipsec profile ' + i.tun.prot);
    if (i.cmap) o.push(' crypto map ' + i.cmap); if (i.shut) o.push(' shutdown'); o.push('!');
  }
  for (const n of r.nat) o.push(`ip nat inside source list ${n.acl} interface ${longIf(n.ifn)} overload`);
  for (const s of r.routes) o.push(`ip route ${n2ip(s.p)} ${n2ip(s.m)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + n2ip(s.nh) : ''}`);
  o.push('!');
  for (const [n, a] of Object.entries(r.acl)) { o.push('ip access-list extended ' + n); for (const e of a.slice().sort((x, y) => x.seq - y.seq)) o.push(' ' + aclLine(e)); o.push('!'); }
  o.push('end');
  const body = o.join('\n');
  return `Building configuration...\n\nCurrent configuration : ${body.length + 1} bytes\n${body}`;
}
function showIpBrief(S) { const r = R_(S); return ['Interface              IP-Address      OK? Method Status                Protocol', ...Object.values(r.ifs).sort((a, b) => a.name.localeCompare(b.name)).map(i => pad(longIf(i.name), 23) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + (i.ip != null ? 'YES manual ' : 'YES unset  ') + pad(i.shut ? 'administratively down' : 'up', 22) + pad(i.shut ? 'down' : (i.name.startsWith('Tu') ? (ifUp(S.L, r, i) ? 'up' : 'down') : 'up'), 8))].join('\n'); }
const ROUTE_CODES = `Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area 
       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2
       E1 - OSPF external type 1, E2 - OSPF external type 2
       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2
       ia - IS-IS inter area, * - candidate default, U - per-user static route
       o - ODR, P - periodic downloaded static route, H - NHRP, l - LISP
       a - application route
       + - replicated route, % - next hop override, p - overrides from PfR`;
const classLen = p => { const o = p >>> 24; return o < 128 ? 8 : o < 192 ? 16 : 24; };
function showRoute(S) {
  const rb = rib(S.L, R_(S)).sort((a, b) => a.p - b.p || a.m - b.m); const def = rb.find(e => e.p === 0 && e.m === 0);
  const o = [ROUTE_CODES, '', def ? `Gateway of last resort is ${def.nh != null ? n2ip(def.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''];
  const tail = (e, withLen) => `${n2ip(e.p)}${withLen ? '/' + bits(e.m) : ''} ${e.code === 'S' && e.nh != null ? `[1/0] via ${n2ip(e.nh)}${e.ifn && !e.auto ? ', ' + longIf(e.ifn) : ''}` : 'is directly connected, ' + longIf(e.ifn)}`;
  const groups = new Map();
  for (const e of rb) { if (e.p === 0 && e.m === 0) { o.push(pad('S*', 6) + tail(e, true)); continue; } const cl = classLen(e.p), k = netOf(e.p, len2mask(cl)) + '/' + cl; if (!groups.has(k)) { groups.set(k, []); o.push({ k }); } groups.get(k).push(e); }
  return o.flatMap(x => { if (typeof x === 'string') return [x]; const g = groups.get(x.k), [maj, cl] = x.k.split('/'); if (g.every(e => bits(e.m) <= +cl)) return g.map(e => pad(e.code, 6) + tail(e, true)); const masks = new Set(g.map(e => e.m)); const var_ = masks.size > 1; return [`      ${n2ip(+maj)}/${var_ ? cl : bits(g[0].m)} is ${var_ ? 'variably subnetted' : 'subnetted'}, ${g.length} subnet${g.length > 1 ? 's' : ''}${var_ ? `, ${masks.size} masks` : ''}`, ...g.map(e => pad(e.code, 9) + tail(e, var_))]; }).join('\n');
}
const mySas = S => S.L.c.sa.filter(s => s.a === S.rn || s.b === S.rn);
const spiOf = (sa, rn) => hash(sa.key + rn) & 0x7FFFFFFF;
function showIkeSa(S) {
  const o = [' IPv4 Crypto IKEv2  SA ', '']; let k = 1;
  for (const sa of mySas(S)) { const me = S.rn, peer = sa.a === me ? sa.b : sa.a, port = sa.nt ? 4500 : 500; const up = Math.floor((Date.now() - (S.L.st.t[sa.key] || Date.now())) / 1000); o.push('Tunnel-id Local                 Remote                fvrf/ivrf            Status ', `${pad(k++, 10)}${pad(n2ip(locIp(S.L, me)) + '/' + port, 22)}${pad(n2ip(pubIp(S.L, peer)) + '/' + port, 22)}${pad('none/none', 21)}READY  `, `      Encr: ${sa.ch.enc.toUpperCase().replace(/-(\d+)$/, ', keysize: $1')}, PRF: ${sa.ch.int.toUpperCase()}, Hash: ${sa.ch.int.toUpperCase()}, DH Grp:${sa.ch.grp}, Auth sign: PSK, Auth verify: PSK`, `      Life/Active Time: 86400/${up} sec`, ''); }
  o.push('', ' IPv6 Crypto IKEv2  SA ', '');
  return o.join('\n');
}
const xform = t => `${espName(t.enc)} ${t.int && t.int !== 'gcm' ? t.int : ''}`.trim();
function showIpsecSa(S) {
  const o = [], me = n2ip(locIp(S.L, S.rn));
  for (const p of S.L.c.pol[S.rn]) {
    const sa = S.L.c.byPol[S.rn + '|' + p.ifn + '|' + (p.seq || '')]; const c = sa ? ((S.L.st.cnt[sa.key] || {})[S.rn] || { enc: 0, dec: 0 }) : { enc: 0, dec: 0 };
    const t = p.ts[0] || { s: 0, sw: 0xFFFFFFFF, d: 0, dw: 0xFFFFFFFF }, tag = p.kind === 'vti' ? longIf(p.ifn) + '-head-0' : p.map;
    o.push(`interface: ${longIf(p.kind === 'vti' ? p.ifn : p.ifn)}`, `    Crypto map tag: ${tag}, local addr ${me}`, '', '   protected vrf: (none)', `   local  ident (addr/mask/prot/port): (${n2ip(t.s)}/${n2ip(~t.sw >>> 0)}/0/0)`, `   remote ident (addr/mask/prot/port): (${n2ip(t.d)}/${n2ip(~t.dw >>> 0)}/0/0)`, `   current_peer ${n2ip(p.peer)} port ${sa && sa.nt ? 4500 : 500}`, `     PERMIT, flags={origin_is_acl,}`, `    #pkts encaps: ${c.enc}, #pkts encrypt: ${c.enc}, #pkts digest: ${c.enc}`, `    #pkts decaps: ${c.dec}, #pkts decrypt: ${c.dec}, #pkts verify: ${c.dec}`, '    #pkts compressed: 0, #pkts decompressed: 0', '    #pkts not compressed: 0, #pkts compr. failed: 0', '    #pkts not decompressed: 0, #pkts decompress failed: 0', '    #send errors 0, #recv errors 0', '', `     local crypto endpt.: ${me}, remote crypto endpt.: ${n2ip(p.peer)}`, `     plaintext mtu ${sa && sa.nt ? 1422 : 1438}, path mtu 1500, ip mtu 1500, ip mtu idb ${longIf(wanOf(S.L, S.rn))}`);
    if (sa) {
      const sp = spiOf(sa, S.rn), si = spiOf(sa, S.rn === sa.a ? sa.b : sa.a), set = `${sa.tset.mode === 'tunnel' ? 'Tunnel' : 'Transport'}${sa.nt ? ' UDP-Encaps' : ''}`;
      const esp = (spi, id) => [`      spi: 0x${spi.toString(16).toUpperCase()}(${spi})`, `        transform: ${xform(sa.tset)} ,`, `        in use settings ={${set}, }`, `        conn id: ${id}, flow_id: SW:${id - 2000}, sibling_flags 80000040, crypto map: ${tag}`, '        sa timing: remaining key lifetime (k/sec): (4608000/3540)', '        IV size: 16 bytes', '        replay detection support: Y', '        Status: ACTIVE(ACTIVE)', ''];
      o.push(`     current outbound spi: 0x${sp.toString(16).toUpperCase()}(${sp})`, `     PFS (Y/N): ${p.pfs ? 'Y' : 'N'}, DH group: ${p.pfs || 'none'}`, '', '     inbound esp sas:', ...esp(si, 2001), '     inbound ah sas:', '', '     inbound pcp sas:', '', '     outbound esp sas:', ...esp(sp, 2002), '     outbound ah sas:', '', '     outbound pcp sas:', '');
    } else o.push('     current outbound spi: 0x0(0)', '     PFS (Y/N): N, DH group: none', '', '     inbound esp sas:', '', '     inbound ah sas:', '', '     inbound pcp sas:', '', '     outbound esp sas:', '', '     outbound ah sas:', '', '     outbound pcp sas:', '');
  }
  return o.join('\n');
}
const flow = t => t ? `${n2ip(t.s)}/${n2ip(~t.sw >>> 0)} ${n2ip(t.d)}/${n2ip(~t.dw >>> 0)}` : '0.0.0.0/0.0.0.0 0.0.0.0/0.0.0.0';
function showSession(S) {
  const o = ['Crypto session current status', ''], me = n2ip(locIp(S.L, S.rn));
  for (const p of S.L.c.pol[S.rn]) { const sa = S.L.c.byPol[S.rn + '|' + p.ifn + '|' + (p.seq || '')], port = sa && sa.nt ? 4500 : 500; o.push(`Interface: ${longIf(p.ifn)}`, ...(sa && p.prof ? [`Profile: ${p.prof}`] : []), `Session status: ${sa ? 'UP-ACTIVE' : 'DOWN'}     `, `Peer: ${n2ip(p.peer)} port ${port} `, ...(sa ? ['  Session ID: 1  ', `  IKEv2 SA: local ${me}/${port} remote ${n2ip(p.peer)}/${port} Active `] : []), `  IPSEC FLOW: permit ip ${flow(p.ts[0])} `, `        Active SAs: ${sa ? 2 : 0}, origin: crypto map`, ''); }
  return o.join('\n');
}
function showProp(S) { const r = R_(S); const ps = Object.values(r.prop); const list = ps.length ? ps : [DEFPROP]; return list.map(p => ` IKEv2 proposal: ${p.name} \n     Encryption : ${p.enc.join(' ').toUpperCase()}\n     Integrity  : ${p.int.join(' ').toUpperCase()}\n     PRF        : ${p.int.join(' ').toUpperCase()}\n     DH Group   : ${p.grp.map(dhName).join(' ')}`).join('\n\n'); }
function showProf(S) { const r = R_(S); return Object.entries(r.prof).map(([n, p]) => `IKEv2 profile: ${n}\n Ref Count: 1\n Match criteria: \n  Fvrf: global\n  Local address/interface: none\n  Identities: \n${p.match.map(m => `   address ${n2ip(m.ip)} ${n2ip(m.mask)}`).join('\n') || '   none'}\n  Certificate maps: none\n Local identity: none\n Remote identity: none\n Local authentication method: ${p.authL || 'none'}\n Remote authentication method(s): ${p.authR || 'none'}\n EAP options: none\n Keyring: ${p.kr || 'none'}\n Trustpoint(s): none\n Lifetime: 86400 seconds\n DPD: disabled\n NAT-keepalive: disabled\n Ivrf: none\n Virtual-template: none`).join('\n\n'); }
function showTset(S) { return Object.entries(R_(S).tset).map(([n, t]) => `Transform set ${n}: { ${xform(t)}  } \n   will negotiate = { ${t.mode === 'tunnel' ? 'Tunnel' : 'Transport'},  }, \n   `).join('\n'); }
function showCmap(S) { const r = R_(S), L = S.L; const o = []; for (const [n, m] of Object.entries(r.cmap)) for (const [s, e] of Object.entries(m.ent)) { const sa = L.c.byPol[S.rn + '|' + (Object.values(r.ifs).find(i => i.cmap === n) || {}).name + '|' + s]; const t = r.tset[e.tset]; o.push(`Crypto Map IPv4 "${n}" ${s} ipsec-isakmp`, ...(e.peer != null ? [`\tPeer = ${n2ip(e.peer)}`] : []), ...(e.ikprof ? [`\tIKEv2 Profile: ${e.ikprof}`] : []), ...(e.acl ? [`\tExtended IP access list ${e.acl}`, ...((r.acl[e.acl] || []).slice().sort((x, y) => x.seq - y.seq).map(x => `\t    access-list ${e.acl} ${aclLine(x)}`))] : ['\tNo matching address list set.']), ...(sa ? [`\tCurrent peer: ${n2ip(e.peer)}`] : []), '\tSecurity association lifetime: 4608000 kilobytes/3600 seconds', '\tDualstack (Y/N): N', '\tResponder-Only (Y/N): N', `\tPFS (Y/N): ${e.pfs ? 'Y' : 'N'}`, '\tMixed-mode : Disabled', '\tTransform sets={ ', ...(e.tset ? [`\t\t${e.tset}:  { ${t ? xform(t) : ''}  } , `] : []), '\t}', `\tInterfaces using crypto map ${n}:`, ...Object.values(r.ifs).filter(i => i.cmap === n).map(i => '\t\t' + longIf(i.name)), ''); } return o.join('\n').replace(/\t/g, '        '); }
function showAcl(S) { const r = R_(S); return Object.entries(r.acl).map(([n, a]) => `Extended IP access list ${n}\n` + a.slice().sort((x, y) => x.seq - y.seq).map(e => `    ${e.seq} ${aclLine(e)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`).join('\n')).join('\n'); }
function showNat(S) { const tr = R_(S).xlat || []; if (!tr.length) return ''; return ['Pro  Inside global         Inside local          Outside local         Outside global', ...tr.map(x => `icmp ${pad(x.g + ':' + x.id, 22)}${pad(x.l + ':' + x.id, 22)}${pad(x.o + ':' + x.id, 22)}${x.o}:${x.id}`), `Total number of translations: ${tr.length}`].join('\n'); }
function showIfs(S, a) {
  const p = pIf(a); const r = R_(S); if (a.length && !p) return INV; const list = p ? [r.ifs[p.ifn]].filter(Boolean) : Object.values(r.ifs).sort((x, y) => x.name.localeCompare(y.name)); if (!list.length) return INV;
  return list.map(i => { const tu = i.name.startsWith('Tu'), lp = i.shut ? 'down' : tu ? (ifUp(S.L, r, i) ? 'up' : 'down') : 'up'; const mac = (hash(r.name + i.name) & 0xFFFFFF).toString(16).padStart(6, '0'); const src = r.ifs[i.tun.src];
    return [`${longIf(i.name)} is ${i.shut ? 'administratively down' : 'up'}, line protocol is ${lp} `, tu ? '  Hardware is Tunnel' : `  Hardware is iGbE, address is 5254.00${mac.slice(0, 2)}.${mac.slice(2)} (bia 5254.00${mac.slice(0, 2)}.${mac.slice(2)})`, ...(i.desc ? ['  Description: ' + i.desc] : []), ...(i.ip != null ? [`  Internet address is ${n2ip(i.ip)}/${bits(i.mask)}`] : []), tu ? `  MTU 9938 bytes, BW 100 Kbit/sec, DLY 50000 usec, ` : '  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec, ', '     reliability 255/255, txload 1/255, rxload 1/255',
      ...(tu ? [`  Encapsulation TUNNEL, loopback not set`, `  Keepalive not set`, `  Tunnel linestate evaluation ${lp}`, `  Tunnel source ${src && src.ip != null ? n2ip(src.ip) + ' (' + longIf(i.tun.src) + ')' : ''}, destination ${i.tun.dst != null ? n2ip(i.tun.dst) : ''}`, `  Tunnel protocol/transport ${i.tun.ipsec ? 'IPSEC/IP' : 'GRE/IP'}`, ...(i.tun.prot ? [`  Tunnel protection via IPSec (profile "${i.tun.prot}")`] : [])] : ['  Encapsulation ARPA, loopback not set', '  Full Duplex, 1000Mbps, link type is auto, media type is RJ45'])].join('\n'); }).join('\n');
}
function doPing(S, a) {
  const L = S.L, dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host or address.';
  let src = null; const si = a.findIndex(x => /^so/i.test(x));
  if (si >= 0) { const v = a.slice(si + 1); src = ip2n(v[0] || ''); if (src == null) { const p = pIf(v); if (p && R_(S).ifs[p.ifn]) src = R_(S).ifs[p.ifn].ip; } if (src == null) return '% Invalid source address'; }
  const r = ping(L, S.rn, dst, src); const ok = r.res === '!';
  if (ok) count(L, r.t, 5);
  for (const x of r.t || []) if (x.nat) { const R = L.R[x.nat], tr = R.xlat ||= []; if (!tr.some(e => e.l === n2ip(x.l) && e.o === n2ip(x.o))) { tr.push({ g: n2ip(x.g), l: n2ip(x.l), o: n2ip(x.o), id: tr.length + 1 }); if (tr.length > 20) tr.shift(); } }
  return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${n2ip(dst)}, timeout is 2 seconds:${src != null ? '\nPacket sent with a source address of ' + n2ip(src) : ''}\n${ok ? '!!!!!' : r.res === 'U' ? 'U.U.U' : '.....'}\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? 5 : 0}/5)${ok ? ', round-trip min/avg/max = 18/21/26 ms' : ''}`;
}

// ---------------------------------------------------------------- API & dessin
const api = {
  sa: (L, a, b) => L.c.sa.find(s => (s.a === a && s.b === b) || (s.a === b && s.b === a)) || null,
  tunUp: (L, rn, ifn) => !!L.c.tun[rn + '|' + ifn],
  ping: (L, rn, dst, src) => ping(L, rn, ip2n(dst), src ? ip2n(src) : null).res === '!',
  pingNat: (L, rn, dst, src) => ping(L, rn, ip2n(dst), src ? ip2n(src) : null).natted,
  route: (L, rn, ip) => lookup(L, L.R[rn], ip2n(ip)),
  R: (L, rn) => L.R[rn], n2ip, ip2n,
  aclHas: (L, rn, name, act, proto, port) => (L.R[rn].acl[name] || []).some(e => e.act === act && e.proto === proto && (port == null || e.port === port)),
};
function tabInfo(L, rn) { const n = L.c.sa.filter(s => s.a === rn || s.b === rn).length; return { ok: n > 0, label: n ? `${n} tunnel${n > 1 ? 's' : ''}` : 'aucun tunnel' }; }
const legend = '<span class="full">tunnel IPsec UP</span><span class="stuck">tunnel configuré, DOWN</span><span class="idle">lien Internet</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  const P = lab.pos, [cx, cy] = P.INET, bend = lab.bend || 80; let s = '';
  const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // Liens WAN (sous le nuage Internet), puis le nuage et le CGNAT par-dessus
  let wan = '', lbl = '';
  for (const rn of Object.keys(L.R)) {
    const p = P[rn], w = L.R[rn].ifs[wanOf(L, rn)], cls = w && !w.shut ? 'idle' : 'down';
    if (natted(L, rn)) {
      const g = P.CGNAT; wan += `<line x1="${p[0]}" y1="${p[1]}" x2="${g[0]}" y2="${g[1]}" class="lk ${cls}"/><line x1="${g[0]}" y1="${g[1]}" x2="${cx}" y2="${cy}" class="lk idle"/>`;
      const m = at(p, g, 0.6); lbl += `<text x="${m[0] + 10}" y="${m[1] + 4}" class="tsn" style="text-anchor:start">${w && w.ip != null ? n2ip(w.ip) : ''}</text>`;
      const m2 = at(g, [cx, cy], 0.4); lbl += `<text x="${m2[0]}" y="${m2[1] - 9}" class="tsn">${n2ip(pubIp(L, rn))}</text>`;
    } else {
      wan += `<line x1="${p[0]}" y1="${p[1]}" x2="${cx}" y2="${cy}" class="lk ${cls}"/>`;
      const m = at(p, [cx, cy], 0.6), right = p[0] > cx;
      lbl += `<text x="${(m[0] + (right ? 9 : -9)).toFixed(1)}" y="${(m[1] + 4).toFixed(1)}" class="tsn" style="text-anchor:${right ? 'start' : 'end'}">${n2ip(pubIp(L, rn))}</text>`;
    }
  }
  s += wan + `<g class="inet"><ellipse cx="${cx}" cy="${cy}" rx="86" ry="34"/><text x="${cx}" y="${cy + 5}">Internet</text></g>`;
  if (L.spec.cgnat) { const [x, y] = P.CGNAT; s += `<g class="cgn"><rect x="${x - 40}" y="${y - 15}" width="80" height="30" rx="8"/><text x="${x}" y="${y + 4}">CGNAT</text></g>`; }
  s += lbl;
  // Postes et serveurs des LAN
  for (const h of lab.hosts || []) { const [x, y] = P[h.name]; const [rx, ry] = P[h.r]; s += `<line x1="${x}" y1="${y}" x2="${rx}" y2="${ry}" class="lk full lan"/><g class="hostg"><rect x="${x - 22}" y="${y - 15}" width="44" height="30" rx="6"/><path d="M${x - 9},${y + 20}h18"/></g><text x="${x}" y="${y + 38}" class="tnm sm">${esc(h.name)}</text><text x="${x}" y="${y + 52}" class="trid">${h.ip}</text>`; }
  // Tunnels : arc écarté du nuage Internet, étiquette au sommet
  const drawn = new Set();
  for (const rn of Object.keys(L.R)) for (const p of L.c.pol[rn]) {
    const Y = byPub(L, p.peer); if (!Y || !P[Y]) continue; const k = [rn, Y].sort().join(); const sa = L.c.byPol[rn + '|' + p.ifn + '|' + (p.seq || '')];
    if (drawn.has(k)) continue; const saAny = sa || L.c.sa.find(z => [z.a, z.b].sort().join() === k); drawn.add(k);
    const a = P[rn], b = P[Y], mid = at(a, b, 0.5); let nx = mid[0] - cx, ny = mid[1] - cy; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    const c = [mid[0] + nx * bend, mid[1] + ny * bend];
    const off = (q) => { const dx = c[0] - q[0], dy = c[1] - q[1], d = Math.hypot(dx, dy) || 1; return [q[0] + dx / d * 28, q[1] + dy / d * 28]; };
    const a2 = off(a), b2 = off(b), d = `M${a2[0].toFixed(1)},${a2[1].toFixed(1)} Q${c[0].toFixed(1)},${c[1].toFixed(1)} ${b2[0].toFixed(1)},${b2[1].toFixed(1)}`;
    const top = [0.25 * a2[0] + 0.5 * c[0] + 0.25 * b2[0] + nx * 14, 0.25 * a2[1] + 0.5 * c[1] + 0.25 * b2[1] + ny * 14 + 4];
    s += `<path d="${d}" class="tun ${saAny ? 'up' : 'down'}"${saAny ? '' : ' style="stroke:var(--amber);opacity:.85"'}/>${saAny ? `<circle r="5" class="tpk"><animateMotion dur="2.2s" repeatCount="indefinite" path="${d}"/></circle>` : ''}<text x="${top[0].toFixed(1)}" y="${top[1].toFixed(1)}" class="tunl ${saAny ? 'up' : ''}"${saAny ? '' : ' style="fill:var(--amber)"'}>${saAny ? 'IPsec UP' + (saAny.nt ? ' · NAT-T 4500' : '') : 'tunnel DOWN'}</text>`;
  }
  // Routeurs (cliquables)
  for (const rn of Object.keys(L.R)) { const [x, y] = P[rn]; const n = L.c.sa.filter(z => z.a === rn || z.b === rn).length; s += `<g class="tnode ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 10}" r="42" fill="transparent"/>${RT(x, y, 26, n ? 'asbr' : '')}<text x="${x}" y="${y + 44}" class="tnm">${rn}</text><text x="${x}" y="${y + 59}" class="trid">${(lab.lanOf || {})[rn] || ''}</text></g>`; }
  svg.innerHTML = s;
}
G.ENGINE = { createLab, session, exec, help, complete, prompt, api, tabInfo, legend, drawTopo, n2ip, ip2n };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
