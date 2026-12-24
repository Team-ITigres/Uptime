/* Uptime · Relier les sites et les télétravailleurs (BTS SIO SISR) — simulateur, partie 7 : ce que voit un lecteur de trames.
   Chaque échange observé (ping, page web, SSH, bureau à distance) est noté avec le chemin qu'il a pris ; les trames sont
   fabriquées à partir de cette note par sim-trames.js, au point d'écoute choisi : en clair sur un réseau local, enveloppées
   ou chiffrées sur Internet. Le même échange se lit donc des deux côtés du tunnel. */
(function (G) {
'use strict';
const X = G.BVP, V = X.ios, T = X.trames;
const { HOTES, INET, VPNPUB, flux, ip4, macDe } = X, { hash } = X._;
const f4 = V.n2ip;
/* Points d'écoute. r : routeur du site ; wan : la prise Internet de ce routeur */
const POINTS = X.POINTS = {
  wan: { nom: 'Internet, devant rt-siege', carte: 'rt-siege Gi0/0/0', r: 'rt-siege' },
  siege: { nom: 'Réseau des serveurs, au siège', carte: 'rt-siege Gi0/0/2', lan: 'rt-siege' },
  lyon: { nom: 'Réseau du dépôt, à Lyon', carte: 'rt-lyon Gi0/0/1', lan: 'rt-lyon' },
};
const note = (L, e) => { const C = L.cap; if (!C || !C.on || L.mute) return; C.ev.push(Object.assign({ t: L.now - C.t0 }, e)); if (C.ev.length > 60) C.ev.shift(); };
// chemin d'un échange entre deux routeurs : clair, gre, ipsec ou rien (il n'a pas quitté le site)
function voie(L, r, src, dst) { const t = []; V.carry(L.V, r, { src: ip4(src), dst: ip4(dst) }, t); const x = t.find(z => z.sa || z.gre); if (!x) return null; const loc = x.from, dist = x.to, il = L.V.R[loc].ifs[x.ifn], lif = il.tun.src; if (x.gre) return { k: 'gre', a: f4(V.pubOf(L.V, loc, lif)), b: f4(il.tun.dst), ra: loc, rb: dist }; const sa = L.V.c.sa.find(z => z.key === x.sa); return sa ? { k: 'esp', a: f4(V.pubOf(L.V, loc, lif)), b: f4(V.pubOf(L.V, dist, (sa.a === dist ? sa.pa : sa.pb).lif)), ra: loc, rb: dist, spi: [loc, dist].map(n => hash(sa.key + n) & 0x7FFFFFFF), nt: sa.nt } : null; }
/* témoin d'un échange : { de, vers, pr, port, ok, nb, app } ; appelé par les commandes et les fenêtres */
X.temoin = (L, e) => {
  if (!L || !L.cap || !L.cap.on) return; const h = HOTES[e.de], vers = e.vers === '127.0.0.1' ? null : e.vers; if (!vers) return; const n = { k: 'app', de: e.de, src: e.src || (h ? h.ip : null), dst: vers, pr: e.pr, port: e.port, ok: e.ok, nb: e.nb || 1, app: e.app || null, taille: e.taille || 0 };
  if (!h) { const r = L.V.R[e.de]; if (!r) return; n.src = n.src || (() => { const x = V.lookup(L.V, r, ip4(vers)); return x ? f4(r.ifs[x.ifn].ip) : null; })(); if (!n.src) return; n.v = voie(L, e.de, n.src, vers); n.sd = e.de; } else if (h.r) { n.v = voie(L, h.r, h.ip, vers); n.sd = h.r; } else { const r = flux(L, e.de, vers, e.pr, e.port || 0, { muet: true }); if (r.par === 'wg') { n.src = r.src; n.v = { k: 'wg', a: h.pub, b: VPNPUB, pa: 38000 + hash(e.de) % 9000 }; n.relais = !/^(liaison|relais|filtre)/.test(r.why); } else n.pub = h.pub; }
  const d = X.parIp(vers); n.dd = d ? HOTES[d].r : L.V.R['rt-siege'] && INET.some(x => x.ip === vers) ? 'inet' : null; note(L, n);
};
X.temoinWg = (L, n) => note(L, { k: 'wg0', a: HOTES[n].pub, pa: 38000 + hash(n) % 9000 });
X.temoinIke = (L, sa) => { if (!L || !L.cap || !L.cap.on) return; const P = [[sa.a, sa.pa], [sa.b, sa.pb]].map(([r, p]) => f4(V.pubOf(L.V, r, p.lif))); note(L, { k: 'ike', a: P[0], b: P[1], ch: sa.ch, nt: sa.nt, cle: sa.key, ra: sa.a, rb: sa.b }); };
X.capture = {
  demarrer(L) { L.cap = { on: true, t0: L.now, ev: [] }; X.ev(L, 'capture', {}); X.activite(L); }, arreter(L) { if (L.cap) L.cap.on = false; }, vider(L) { L.cap = { on: !!(L.cap && L.cap.on), t0: L.now, ev: [] }; }, active: L => !!(L.cap && L.cap.on),
};
// pendant une capture, le dépôt travaille : il ouvre l'application de stock ; les nomades connectés ouvrent leurs dossiers
X.activite = L => {
  if (!L.cap || !L.cap.on) return; const va = (de, ip, pr, port, app) => { const r = flux(L, de, ip, pr, port); X.temoin(L, { de, vers: ip, pr, port, ok: r.ok, nb: 2, app }); L.now += 700; };
  for (const sa of L.V.c.sa) { X.temoinIke(L, sa); L.now += 150; } if (L.V.R['rt-lyon']) { va('PC-LOG01', '10.10.20.80', 'tcp', 80, 'http'); va('PC-LOG01', '10.10.20.80', 'icmp', 0); } if (L.V.R['fw-annecy']) va('CAISSE-ANN01', '10.10.20.80', 'tcp', 80, 'http');
  for (const n of ['PC-THOMAS', 'poste-alt', 'PC-MAYA', 'PC-FANNY']) if (X.ifaceDe(L, n)) va(n, n === 'poste-alt' ? '10.10.20.22' : '10.10.20.11', 'tcp', n === 'poste-alt' ? 22 : 445, n === 'poste-alt' ? 'ssh' : 'smb');
};

// ===================================================================== fabrication
const LOGIN = 'compte=depot-lyon&motdepasse=Palette-1987';
// les messages d'une petite conversation d'application : [sens, contenu]
const APP = {
  http: () => [[0, { data: `POST /connexion HTTP/1.1\r\nHost: stock.aurora.local\r\nUser-Agent: PosteDepot/4.2\r\nContent-Type: application/x-www-form-urlencoded\r\n\r\n${LOGIN}` }], [1, { data: 'HTTP/1.1 302 Found\r\nServer: nginx\r\nLocation: /stock\r\n\r\n' }], [0, { data: 'GET /stock?depot=lyon HTTP/1.1\r\nHost: stock.aurora.local\r\nUser-Agent: PosteDepot/4.2\r\n\r\n' }], [1, { data: `HTTP/1.1 200 OK\r\nServer: nginx\r\nContent-Type: text/csv; charset=utf-8\r\n\r\n${X.STOCK}` }]],
  ssh: () => [[1, { data: 'SSH-2.0-OpenSSH_10.0p1 Debian-7\r\n' }], [0, { data: 'SSH-2.0-OpenSSH_10.0p1 Debian-7\r\n' }], [0, { data: T.bruit(208) }], [1, { data: T.bruit(276) }]],
  rdp: () => [[0, { tls: { t: 'client', sni: 'srv-fichiers' } }], [1, { tls: { t: 'serveur', len: 900 } }], [0, { tls: { t: 'app', len: 320 } }]],
  smb: () => [[0, { data: '\x00\x00\x00\x6cþSMB@ Create Request File: Tarifs-revendeurs-2028.xlsx' }], [1, { data: 'þSMB@ Read Response prix;remise\r\nINTER-SPORT-69;18%\r\n' }]],
};
// trames d'un échange, vues sur un réseau où il circule en clair ; m = [mac de l'expéditeur, mac du destinataire]
function clair(e, m) {
  const O = [], src = e.src, dst = e.dst, A = { src: m[0], dst: m[1] }, B = { src: m[1], dst: m[0] }, id = hash(src + dst + e.t) % 60000, S = 49152 + id % 9000, ttl = 127;
  if (e.pr === 'icmp') { const d = 'abcdefghijklmnopqrstuvwabcdefghi'; for (let i = 1; i <= Math.min(e.nb, 4); i++) { O.push([0, i * 400, { eth: A, ip: { src, dst, ttl, id: id + i }, icmp: { type: 8, id: 1, seq: i }, data: d }]); if (e.ok) O.push([1, i * 400 + 21, { eth: B, ip: { src: dst, dst: src, ttl, id: id + 90 + i }, icmp: { type: 0, id: 1, seq: i }, data: d }]); } return O; }
  if (e.pr === 'udp') { O.push([0, 0, { eth: A, ip: { src, dst, ttl, id }, udp: { sport: S, dport: e.port }, data: T.bruit(24) }]); return O; } const s1 = hash('a' + id), s2 = hash('b' + id); let q1 = s1 + 1, q2 = s2 + 1, t = 24; const tcp = (sens, f, d, dt) => { const len = d ? T.encoder({ eth: A, ip: { src, dst, ttl, id }, tcp: { sport: 1, dport: 2, seq: 0, f: 'PA' }, ...d }).length - 54 : 0; O.push([sens, t, sens ? { eth: B, ip: { src: dst, dst: src, ttl, id: id + O.length }, tcp: { sport: e.port, dport: S, seq: f === 'SA' ? s2 : q2, ack: q1, f }, ...(d || {}) } : { eth: A, ip: { src, dst, ttl, id: id + O.length }, tcp: { sport: S, dport: e.port, seq: f === 'S' ? s1 : q1, ack: f === 'S' ? 0 : q2, f }, ...(d || {}) }]); if (sens) q2 += len; else q1 += len; t += dt; };
  t = 0; tcp(0, 'S', null, 21); if (!e.ok) { t = 1000; tcp(0, 'S', null, 2000); tcp(0, 'S', null, 0); return O; } tcp(1, 'SA', null, 1); tcp(0, 'A', null, 2); for (const [sens, d] of (APP[e.app] || (() => []))()) tcp(sens, 'PA', d, sens ? 3 : 22); tcp(0, 'FA', null, 21); tcp(1, 'FA', null, 1); return O;
}
/* X.trames d'un point d'écoute : [{ t, o }] prêtes pour l'analyseur */
X.tramesDe = (L, point) => {
  const C = L.cap; if (!C) return []; const P = POINTS[point], out = [], seq = {}; T.semer(hash('cap' + C.t0)); const add = (t, o) => out.push({ t: t / 1000, o });
  const R = P.r || P.lan, box = macDe('box-' + R), moi = macDe(R + '-wan'), ip = (s, d, i) => ({ src: s, dst: d, ttl: 254, id: i, df: true }), sens = a => { const ma = f4(V.pubOf(L.V, R, V.wanOf(L.V, R))); return a === ma || a === VPNPUB ? { src: moi, dst: box } : { src: box, dst: moi }; };
  for (const e of C.ev) {
    if (P.r) { // sur Internet : seulement ce qui passe par la prise du siège
      if (e.k === 'ike') { if (![e.ra, e.rb].includes(R)) continue; const sp = [0, 1].map(k => T.octets8(e.cle + k)), tf = [[1, /gcm/.test(e.ch.enc) ? 20 : /3des/.test(e.ch.enc) ? 3 : 12, +(/(\d+)$/.exec(e.ch.enc) || [])[1] || 0], [2, { sha1: 2, md5: 1, sha256: 5, sha384: 6 }[e.ch.prf] || 5], ...(e.ch.int ? [[3, { sha1: 2, md5: 1, sha256: 12, sha384: 13 }[e.ch.int] || 12]] : []), [4, +e.ch.grp]]; const ke = { 2: 128, 5: 192, 14: 256, 19: 64, 20: 96 }[e.ch.grp] || 256; [[0, 34, 0], [1, 34, 0], [0, 35, 1], [1, 35, 1]].forEach(([rep, ex, mid], i) => { const [s, d] = rep ? [e.b, e.a] : [e.a, e.b], pt = e.nt && ex === 35 ? 4500 : 500; add(e.t + i * 22, T.ike({ eth: sens(s), ip: ip(s, d, 100 + i), udp: { sport: pt, dport: pt } }, { init: !rep, rep: !!rep, ex, mid, ispi: sp[0], rspi: rep || ex === 35 ? sp[1] : null, sa: ex === 34 ? tf : null, ke: ex === 34 ? ke : 0, marque: pt === 4500 })); }); continue; }
      if (e.k === 'wg0') { const s = hash('s' + e.a), r = hash('r' + e.a); add(e.t, T.wg({ eth: sens(e.a), ip: ip(e.a, VPNPUB, 7), udp: { sport: e.pa, dport: 51820 } }, { t: 1, s })); add(e.t + 19, T.wg({ eth: sens(VPNPUB), ip: ip(VPNPUB, e.a, 8), udp: { sport: 51820, dport: e.pa } }, { t: 2, s: r, r: s })); continue; }
      const v = e.v; if (e.pub) { if (e.dst.startsWith('203.0.113.')) for (const [sn, dt, p] of clair({ ...e, src: e.pub }, sens(e.pub) && [box, moi])) { void sn; add(e.t + dt, T.encoder(p)); } continue; } if (!v || (v.k !== 'wg' && ![v.ra, v.rb].includes(R))) continue;
      clair(e, [box, moi]).forEach(([sn, dt, p], i) => { const o = T.encoder(p), n = o.length - 14, [s, d] = sn ? [v.b, v.a] : [v.a, v.b], x = { eth: sens(s), ip: ip(s, d, 300 + i) }, q = seq[s + d + v.k] = (seq[s + d + v.k] || 0) + 1; add(e.t + dt + 1, v.k === 'gre' ? T.gre(x, o) : v.k === 'wg' ? T.wg({ ...x, udp: sn ? { sport: 51820, dport: v.pa } : { sport: v.pa, dport: 51820 } }, { t: 4, r: hash((sn ? 's' : 'r') + v.a), c: q - 1, n }) : v.nt ? T.espUdp({ ...x, udp: { sport: 4500, dport: 4500 } }, v.spi[sn], q, n) : T.esp(x, v.spi[sn], q, n)); }); continue;
    }
    if (e.k !== 'app' || !e.src) continue; const ici = (n, s) => (n === P.lan || (s && HOTES[s] && HOTES[s].r === P.lan)), cote = ici(e.sd, null) || (point === 'siege' && e.v && e.v.k === 'wg' && e.relais), but = ici(e.dd, null); if (point === 'siege' ? !(but && X.inNet(e.dst, '10.10.20.0', 24)) && !X.inNet(e.src, '10.10.20.0', 24) : !cote && !but) continue; if (!cote && !(e.ok || (e.v && e.v.k !== 'wg'))) continue; if (but && !cote && !e.v) continue;
    const mSrc = e.v && e.v.k === 'wg' ? macDe('vpn01') : e.sd === P.lan && HOTES[e.de] ? macDe(e.de) : macDe(P.lan), dn = X.parIp(e.dst), mDst = but && dn ? macDe(dn) : macDe(P.lan); for (const [, dt, p] of clair(e, [mSrc, mDst])) add(e.t + dt + (but && !cote ? 11 : 0), T.encoder(p));
  }
  return out.sort((a, b) => a.t - b.t);
};
T.octets8 = s => { const h = hash(s), g = hash(s + '8'); return [h >>> 24, h >>> 16 & 255, h >>> 8 & 255, h & 255, g >>> 24, g >>> 16 & 255, g >>> 8 & 255, g & 255]; };
Object.assign(X, { LOGIN });
})(typeof window !== 'undefined' ? window : globalThis);
