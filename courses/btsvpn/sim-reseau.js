/* Uptime · Relier les sites et les télétravailleurs (BTS SIO SISR) — simulateur, partie 5 : le réseau d'Aurora (sans DOM).
   Machines Debian (vpn01, bastion01, srv-web01, poste-alt), poste Windows de Thomas, routeurs Cisco (sim-ios.js), WireGuard,
   nftables, relais IP, ping, nc, curl. flux(L, de, ip, protocole, port) suit un échange de bout en bout, retour compris :
   les terminaux, les fenêtres et les objectifs des missions lisent tous cette même réponse. */
(function (G) {
'use strict';
const X = G.BVP, V = X.ios;
const { BIN, C, GB, KINDS, MB, PK, SBIN, basename, dirname, fakeB64, fmt, hash, hex, installBins, isRoot, kids, lpad, mkProc, node, opts, pad, pkg, startUnit, stopUnit, svcOf } = X._;
const jlog = X.jlog, DOC = X.DOC, BASEPKG = X.BASEPKG;
const lc = s => String(s).toLowerCase();
const ev = (L, k, o = {}) => { if (L.mute) return; (L.st.ev = L.st.ev || []).push(Object.assign({ k, t: L.now }, o)); if (L.st.ev.length > 260) L.st.ev.splice(0, 60); };
const seen = (L, k, f) => (L.st.ev || []).some(e => e.k === k && (!f || f(e)));

// ===================================================================== adresses
const ip4 = s => V.ip2n(String(s == null ? '' : s).trim()), f4 = V.n2ip, mask = l => V.len2mask(l);
const inNet = (ip, n, l) => { const a = typeof ip === 'number' ? ip : ip4(ip), b = typeof n === 'number' ? n : ip4(n); return a != null && b != null && ((a & mask(l)) >>> 0) === ((b & mask(l)) >>> 0); };
function cidr(s, seul) { const m = /^([\d.]+)(?:\/(\d{1,2}))?$/.exec(String(s || '').trim()); if (!m) return null; const n = ip4(m[1]), l = m[2] == null ? (seul ? 32 : null) : +m[2]; return n == null || l == null || l > 32 ? null : { n, l }; }
const dans = (ip, liste) => { let b = null; for (const c of liste) { const k = cidr(c, true); if (k && inNet(ip, k.n, k.l) && (!b || k.l > b.l)) b = k; } return b; };

// ===================================================================== qui est où
// r : routeur du site ; sans r, la machine est quelque part sur Internet, derrière une box ou un téléphone
const HOTES = X.HOTES = {
  'PC-COM07': { ip: '10.10.10.61', r: 'rt-siege', role: 'poste des commerciaux', svc: [] },
  'SRV-FICHIERS': { ip: '10.10.20.11', r: 'rt-siege', role: 'dossiers partagés, Windows Server 2025', svc: ['tcp/445', 'tcp/3389'], pare: { 'tcp/3389': ['10.10.20.22'] } },
  'SRV-DNS01': { ip: '10.10.20.53', r: 'rt-siege', role: 'annuaire DNS', svc: ['udp/53', 'tcp/53'] },
  'srv-web01': { ip: '10.10.20.80', r: 'rt-siege', role: 'application de stock', deb: 1, svc: ['tcp/80'], pare: { 'tcp/22': ['10.10.20.22'] } },
  vpn01: { ip: '10.10.20.70', r: 'rt-siege', role: 'serveur VPN des nomades', deb: 1, svc: [] },
  bastion01: { ip: '10.10.20.22', r: 'rt-siege', role: 'bastion d\'administration', deb: 1, svc: [] },
  'PC-LOG01': { ip: '10.10.50.21', r: 'rt-lyon', role: 'poste du dépôt', svc: ['tcp/445'] },
  'IMP-LOG01': { ip: '10.10.50.30', r: 'rt-lyon', role: 'imprimante d\'étiquettes', svc: ['tcp/9100'] },
  'CAISSE-ANN01': { ip: '10.10.70.21', r: 'fw-annecy', role: 'caisse de la boutique éphémère', svc: [] },
  'poste-alt': { ip: '192.168.1.42', gw: '192.168.1.254', pub: '192.0.2.44', dev: 'wlp2s0', role: 'ton portable, chez toi', deb: 1, svc: [] },
  'PC-THOMAS': { ip: '192.168.43.17', gw: '192.168.43.1', pub: '192.0.2.77', role: 'portable de Thomas, en partage 4G', svc: [] },
  'PC-MAYA': { ip: '192.168.1.23', gw: '192.168.1.1', pub: '192.0.2.91', role: 'portable de Maya, à la boutique', svc: [] },
  'PC-FANNY': { ip: '192.168.1.31', gw: '192.168.1.1', pub: '192.0.2.118', role: 'portable de Fanny, commerciale', svc: [] },
};
const MACS = {}; const macDe = X.macDe = n => MACS[n] || (MACS[n] = (/^rt-/.test(n) ? '52:54:00:' : /^PC|^SRV|^CAISSE|^IMP/.test(n) ? '9c:5a:44:' : 'bc:24:11:') + hex('mac' + n, 6).replace(/(..)(?=.)/g, '$1:'));
const INET = X.INET = [{ name: 'box de l\'opérateur', ip: '203.0.113.1' }, { name: 'box Lyon', ip: '198.51.100.9' }, { name: 'SITE-FOURN', ip: '192.0.2.80' }, { name: 'dns public', ip: '192.0.2.53' }];
// noms publics (visibles de partout) et noms internes (il faut joindre SRV-DNS01)
const PUBLICS = X.PUBLICS = { 'vpn.aurora-sport.fr': '203.0.113.4', 'www.aurora-sport.fr': '203.0.113.3', 'www.example.com': '192.0.2.80', 'deb.debian.org': '151.101.2.132', 'security.debian.org': '151.101.130.132' };
const INTERNES = X.INTERNES = { 'srv-fichiers': '10.10.20.11', 'srv-web01': '10.10.20.80', stock: '10.10.20.80', bastion01: '10.10.20.22', vpn01: '10.10.20.70', 'srv-dns01': '10.10.20.53', 'pc-log01': '10.10.50.21' };
const parIp = ip => Object.keys(HOTES).find(n => HOTES[n].r && HOTES[n].ip === ip) || null;
const VPNPUB = X.VPNPUB = '203.0.113.4', VPNIN = '10.10.20.70';

// ===================================================================== clés WireGuard (forme réelle : 32 octets en base64)
const FINB = 'AEIMQUYcgkosw048';
const cle = g => fakeB64('wg' + g, 42) + FINB[hash('f' + g) % 16] + '=';
const cleDe = X.cleDe = (machine, n = 1) => cle(machine + '#' + n), pubDe = X.pubDe = priv => cle('pub' + priv);
const cleOk = X.cleOk = s => /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/.test(String(s || ''));

// ===================================================================== fichier wg0.conf
const CLEFI = { privatekey: 'PrivateKey', listenport: 'ListenPort', address: 'Address', dns: 'DNS', mtu: 'MTU', table: 'Table', preup: 'PreUp', postup: 'PostUp', predown: 'PreDown', postdown: 'PostDown', saveconfig: 'SaveConfig', fwmark: 'FwMark' };
const CLEFP = { publickey: 'PublicKey', presharedkey: 'PresharedKey', allowedips: 'AllowedIPs', endpoint: 'Endpoint', persistentkeepalive: 'PersistentKeepalive' };
function wgLire(txt) {
  const o = { iface: { Address: [] }, peers: [], err: null }; let cur = null;
  for (const brut of String(txt || '').split('\n')) {
    const l = brut.replace(/#.*/, '').trim(), com = /^\s*#\s*(.+)/.exec(brut); if (com && cur && cur.pair && !cur.PublicKey) cur.nom = com[1].trim(); if (!l) continue;
    if (/^\[interface\]$/i.test(l)) { cur = o.iface; continue; } if (/^\[peer\]$/i.test(l)) { cur = { pair: true, AllowedIPs: [] }; o.peers.push(cur); continue; }
    const m = /^([A-Za-z]+)\s*=\s*(.*)$/.exec(l), k = m && (cur && cur.pair ? CLEFP : CLEFI)[lc(m[1])]; if (!m || !cur || !k) { o.err = o.err || `Line unrecognized: \`${l.replace(/\s+/g, '')}'\nConfiguration parsing error`; continue; }
    const v = m[2].trim(); if (/Key$/.test(k) && !cleOk(v)) { o.err = o.err || `Key is not the correct length or format: \`${v}'\nConfiguration parsing error`; continue; }
    if (k === 'AllowedIPs' || k === 'Address') { for (const x of v.split(',').map(y => y.trim()).filter(Boolean)) { if (!cidr(x, true) && !/^[0-9a-f:]+\/\d+$/i.test(x)) { o.err = o.err || (k === 'Address' ? `Error: any valid prefix is expected rather than "${x}".` : `Unable to parse IP address: \`${x}'\nConfiguration parsing error`); continue; } cur[k].push(x); } } else if (k === 'Endpoint' && !/^[^\s:]+:\d+$/.test(v)) o.err = o.err || `Unable to find port of endpoint: \`${v}'\nConfiguration parsing error`;
    else if (k === 'ListenPort' && !(+v >= 1 && +v <= 65535)) o.err = o.err || `Unable to parse port: \`${v}'\nConfiguration parsing error`; else cur[k] = v;
  }
  for (const p of o.peers) if (!p.PublicKey) o.err = o.err || 'A peer is missing a public key\nConfiguration parsing error';
  return o;
}
X.wgLire = wgLire;
const ecrirePairs = (P, vieux) => P.peers.map(p => { const a = (vieux || []).find(x => x.pub === p.PublicKey) || {}; return { pub: p.PublicKey, psk: p.PresharedKey || null, allowed: p.AllowedIPs.slice(), endpoint: p.Endpoint || a.endpoint || null, ka: p.PersistentKeepalive && p.PersistentKeepalive !== 'off' ? +p.PersistentKeepalive : 0, hs: a.hs || null, rx: a.rx || 0, tx: a.tx || 0 }; });
// une même adresse ne peut appartenir qu'à un pair : la dernière déclaration l'emporte, comme dans le noyau
function sansDoublon(peers) { const vus = {}; for (const p of peers) for (const a of p.allowed) vus[a] = p.pub; for (const p of peers) p.allowed = p.allowed.filter(a => vus[a] === p.pub); return peers; }
// l'interface WireGuard en marche d'une machine : la même forme pour Linux et pour l'application Windows
function ifaceDe(L, n) {
  const H = L.H[n]; if (H) return H.wg && H.wg.wg0 ? H.wg.wg0 : null; const W = L.W[n]; if (!W) return null; const t = Object.values(W.tun).find(x => x.actif); return t ? t.if : null;
}
X.ifaceDe = ifaceDe;
const resoudre = (L, n, nom) => {
  if (ip4(nom) != null) return nom; const k = lc(nom), H = L.H[n]; if (H) { const f = (node(H, '/etc/hosts') || {}).c || '', l = f.split('\n').map(x => x.replace(/#.*/, '').trim().split(/\s+/)).find(x => x.slice(1).some(y => lc(y) === k)); if (l) return l[0]; } if (PUBLICS[k]) return PUBLICS[k];
  const i = INTERNES[k.replace(/\.aurora\.local$/, '')]; if (!i) return null; const t = ifaceDe(L, n), dns = HOTES[n] && HOTES[n].r ? true : t && t.dns === '10.10.20.53'; return dns && (HOTES[n].r || flux(L, n, '10.10.20.53', 'udp', 53, { muet: true }).ok) ? i : null;
};
X.resoudre = resoudre;

// ===================================================================== le lien entre un nomade et vpn01
/* { ok, why } ; why : arret | nom | adresse | publication | serveur | cle-serveur | inconnu | psk */
function lien(L, n) {
  const t = ifaceDe(L, n); if (!t) return { ok: false, why: 'arret' }; const p = t.peers[0]; if (!p || !p.endpoint) return { ok: false, why: 'adresse' };
  const [hn, pt] = p.endpoint.split(':'), ip = ip4(hn) != null ? hn : PUBLICS[lc(hn)] || null; if (!ip) return { ok: false, why: 'nom' }; const S = L.V.R['rt-siege']; if (!S || !INET_OK(L)) return { ok: false, why: 'adresse' };
  const g = S.natS.find(x => x.pr === 'udp' && f4(x.g) === ip && x.gp === +pt); if (!g) return { ok: false, why: ip === VPNPUB ? 'publication' : 'adresse' }; if (f4(g.l) !== VPNIN) return { ok: false, why: 'publication' };
  const H = L.H.vpn01, s = H && H.wg && H.wg.wg0; if (!s || s.port !== g.lp || !nftPasse(H, 'input', { ifn: 'ens18', src: HOTES[n].pub, dst: VPNIN, pr: 'udp', port: g.lp })) return { ok: false, why: 'serveur' };
  if (pubDe(s.priv) !== p.pub) return { ok: false, why: 'cle-serveur' }; const q = s.peers.find(x => x.pub === pubDe(t.priv)); if (!q) return { ok: false, why: 'inconnu' }; if ((q.psk || null) !== (p.psk || null)) return { ok: false, why: 'psk' }; return { ok: true, t, p, q, s };
}
const INET_OK = L => !V.isCut(L.V, 'rt-siege', V.wanOf(L.V, 'rt-siege'));
X.lien = lien;
function saluer(L, n, k, oct) { const neuf = !k.p.hs || L.now - k.p.hs > 120e3; if (neuf) { k.p.hs = k.q.hs = L.now; k.q.endpoint = `${HOTES[n].pub}:${38000 + hash(n) % 9000}`; k.p.rx += 92; k.p.tx += 148; k.q.rx += 148; k.q.tx += 92; journalWin(L, n, 'Received handshake response', true); if (X.temoinWg) X.temoinWg(L, n); } k.p.tx += oct; k.q.rx += oct; k.p.rx += oct; k.q.tx += oct; }
function journalWin(L, n, m, salut) { const W = L.W[n]; if (!W) return; const t = Object.values(W.tun).find(x => x.actif); const add = x => W.log.push({ t: L.now, m: `[TUN] [${t ? t.nom : 'aurora'}] ${x}` }); if (salut) add('Sending handshake initiation to peer 1 (' + ((t && t.if.peers[0].endpoint || '').replace(/^vpn\.aurora-sport\.fr/, VPNPUB)) + ')'); add(m + (salut ? ' from peer 1' : '')); if (salut) add('Keypair 1 created for peer 1'); if (W.log.length > 80) W.log.splice(0, 20); }
X.journalWin = journalWin;

// ===================================================================== suivre un échange de bout en bout
/* flux(L, de, ip, pr, port, { muet }) -> { ok, why, par, dest } ; why : route | tunnel | retour | relais | filtre | refus | absent | liaison:<why> */
function flux(L, de, ip, pr = 'icmp', port = 0, o = {}) {
  const h = HOTES[de], R = { ok: false, why: 'absent', de, ip, pr, port, par: 'direct', src: h ? h.ip : null, voie: null }; if (!h || ip4(ip) == null) return R;
  if (inNet(ip, '127.0.0.0', 8) || ip === h.ip) return service(L, R, de, '127.0.0.1');
  const d = parIp(ip); let src = h.ip;
  if (!h.r) { // nomade : le tunnel, ou Internet
    const t = ifaceDe(L, de), hit = t && t.peers[0] && dans(ip, t.peers[0].allowed);
    if (hit) {
      R.par = 'wg'; const k = lien(L, de); if (!k.ok) { R.why = 'liaison:' + k.why; if (!o.muet) journalWin(L, de, 'Handshake for peer 1 did not complete after 5 seconds, retrying (try 2)'); return R; } src = R.src = (t.addr[0] || '').split('/')[0]; if (!o.muet) saluer(L, de, k, pr === 'icmp' ? 512 : 5400);
      if (!dans(src, k.q.allowed)) { R.why = 'liaison:source'; return R; } const s = k.s, moi = (s.addr[0] || '').split('/')[0]; if (ip === moi) return service(L, R, 'vpn01', src, 'wg0');
      if (!L.H.vpn01.ipf) { R.why = 'relais'; return R; } if (!nftPasse(L.H.vpn01, 'forward', { ifn: 'wg0', ofn: 'ens18', src, dst: ip, pr, port }, !o.muet && L)) { R.why = 'filtre'; return R; } if (d === 'vpn01') return service(L, R, 'vpn01', src, 'wg0');
      return suite(L, R, 'rt-siege', src, ip, d, true);
    }
    if (INET.some(x => x.ip === ip) || /^151\.101\./.test(ip)) { R.ok = true; R.why = 'ok'; R.dest = 'internet'; return R; } if (/^203\.0\.113\.[2-6]$|^198\.51\.100\./.test(ip)) { const g = L.V.R['rt-siege'].natS.find(x => f4(x.g) === ip && x.pr === pr && x.gp === port); if (g && pr === 'tcp') return service(L, R, parIp(f4(g.l)) || '', src); R.why = 'filtre'; return R; }
    R.why = inNet(ip, '10.0.0.0', 8) ? 'prive' : 'absent'; return R;
  }
  if (inNet(ip, '10.10.90.0', 24)) { const v = V.carry(L.V, h.r, { src: ip4(src), dst: ip4(ip) }, []); if (!v.ok || !v.relais) { R.why = 'route'; return R; } R.ok = auBout(L, ip, pr, port, src); R.why = R.ok ? 'ok' : 'filtre'; return R; }
  if (d && HOTES[d].r === h.r) return service(L, R, d, src); return suite(L, R, h.r, src, ip, d, false);
}
// fw-annecy refuse ce qui arrive par le tunnel, sauf règle de l'onglet IPsec ; les routeurs Cisco laissent passer
X.entree = (L, r, src, dst, pr, port, voie) => r !== 'fw-annecy' || !(voie || []).some(x => x.sa && x.to === r) || X.pfEntre(L, src, dst, pr, port);
// du routeur du site jusqu'à la machine visée, puis le chemin du retour
function suite(L, R, r0, src, ip, d, nomade) {
  if (nomade && d && HOTES[d].r === r0 && inNet(ip, '10.10.20.0', 24)) { /* même réseau que vpn01 : livraison directe */ } else { const t1 = [], a = V.carry(L.V, r0, { src: ip4(src), dst: ip4(ip) }, t1); R.voie = t1; if (!a.ok) { R.why = a.why === 'U' ? 'route' : 'tunnel'; return R; } if (a.at === 'inet') { R.ok = t1.some(x => x.nat); R.why = R.ok ? 'ok' : 'retour'; R.dest = 'internet'; return R; } if (!d) return R; }
  if (!d) return R; if (!X.entree(L, HOTES[d].r, src, ip, R.pr, R.port, R.voie)) { R.why = 'filtre'; return R; } const t2 = [], b = V.carry(L.V, HOTES[d].r, { src: ip4(ip), dst: ip4(src) }, t2); if (!b.ok || (nomade && !b.relais)) { R.why = 'retour'; return R; } R.retour = t2; return service(L, R, d, src);
}
function service(L, R, d, src, ifn) {
  R.dest = d; const H = L.H[d], h = HOTES[d]; if (!h) { R.why = 'absent'; return R; } if (R.pr === 'icmp') { R.ok = true; R.why = 'ok'; return R; } const k = R.pr + '/' + R.port;
  if (H && src !== '127.0.0.1' && !nftPasse(H, 'input', { ifn: ifn || 'ens18', src, dst: R.ip, pr: R.pr, port: R.port })) { R.why = 'filtre'; return R; } if (src !== '127.0.0.1' && h.pare && h.pare[k] && !h.pare[k].some(c => dans(src, [c]))) { R.why = 'filtre'; return R; }
  const p = H && H.procs.find(x => (x.ports || []).some(y => y.proto === R.pr && y.port === R.port && (src === '127.0.0.1' || y.addr !== '127.0.0.1'))); if (p && p.renvoi) { const v = flux(L, p.renvoi.via, p.renvoi.ip, 'tcp', p.renvoi.port, { muet: true }); R.renvoi = p.renvoi; R.ok = v.ok; R.why = v.ok ? 'ok' : 'refus'; R.dest = v.dest; return R; }
  R.ok = !!p || (h.svc || []).includes(k); R.why = R.ok ? 'ok' : 'refus'; return R;
}
function auBout(L, ip, pr = 'icmp', port = 0, src = '10.10.20.11') { if (!L) return false; const n = Object.keys(HOTES).find(x => !HOTES[x].r && ((ifaceDe(L, x) || {}).addr || []).some(a => a.split('/')[0] === ip)); if (!n || !lien(L, n).ok || !L.H.vpn01.ipf) return false; return nftPasse(L.H.vpn01, 'forward', { ifn: 'ens18', ofn: 'wg0', src, dst: ip, pr, port }); }
X.flux = flux; X.auBout = auBout;
const MOTS = X.MOTS = { route: 'un routeur n\'a pas de route vers cette adresse', tunnel: 'le tunnel entre les deux sites ne laisse rien passer', retour: 'l\'aller fonctionne, mais la réponse ne connaît pas le chemin du retour', relais: 'vpn01 reçoit le paquet, mais il ne relaie pas entre ses cartes réseau', filtre: 'un filtrage jette la demande en silence', refus: 'la machine répond, mais aucun service n\'attend sur ce port', absent: 'personne ne répond à cette adresse', prive: 'une adresse privée ne circule pas sur Internet : aucun tunnel ne la prend en charge', 'liaison:arret': 'le tunnel est arrêté', 'liaison:nom': 'le nom écrit dans Endpoint est inconnu', 'liaison:adresse': 'l\'adresse écrite dans Endpoint ne mène pas à vpn01', 'liaison:publication': 'rt-siege ne publie pas ce port vers vpn01', 'liaison:serveur': 'WireGuard n\'écoute pas sur vpn01', 'liaison:cle-serveur': 'la clé publique écrite dans [Peer] n\'est pas celle de vpn01', 'liaison:inconnu': 'vpn01 ne connaît pas la clé publique de ce poste', 'liaison:psk': 'la clé partagée supplémentaire diffère', 'liaison:source': 'vpn01 refuse l\'adresse de ce poste : elle n\'est pas dans AllowedIPs, côté serveur' };

// ===================================================================== nftables : lecture d'un sous-ensemble de la vraie grammaire
const PORTN = { ssh: 22, http: 80, https: 443, domain: 53, 'microsoft-ds': 445, 'ms-wbt-server': 3389 };
function nftLire(txt, F = '/etc/nftables.conf') {
  const o = { chains: {}, err: null }; let ch = null, prof = 0; const L2 = String(txt || '').split('\n');
  const faute = (i, mot, m) => { if (!o.err) { const p = Math.max(0, L2[i].indexOf(mot)); o.err = `${F}:${i + 1}:${p + 1}-${p + Math.max(1, mot.length)}: Error: ${m}\n${L2[i]}\n${L2[i].slice(0, p).replace(/[^\t]/g, ' ')}${'^'.repeat(Math.max(1, mot.length))}`; } };
  L2.forEach((brut, i) => {
    const l = brut.replace(/#.*/, '').trim(); if (!l || o.err) return; if (/^flush ruleset;?$/.test(l)) return; let m;
    if ((m = /^table\s+(inet|ip)\s+(\S+)\s*\{$/.exec(l))) { prof = 1; return; } if ((m = /^chain\s+(\S+)\s*\{$/.exec(l))) { if (prof !== 1) return faute(i, 'chain', 'syntax error, unexpected chain'); ch = o.chains[m[1]] = { hook: null, policy: 'accept', r: [] }; prof = 2; return; }
    if (l === '}') { prof--; if (prof < 0) return faute(i, '}', 'syntax error, unexpected \'}\''); if (prof < 2) ch = null; return; } if (!ch) return faute(i, l.split(/\s+/)[0], 'syntax error, unexpected string');
    if ((m = /^type\s+filter\s+hook\s+(input|forward|output)\s+priority\s+(filter|-?\d+)\s*;\s*(?:policy\s+(accept|drop)\s*;)?$/.exec(l))) { ch.hook = m[1]; ch.policy = m[3] || 'accept'; return; } if (/^type\b/.test(l)) return faute(i, l, 'syntax error, unexpected newline, expecting semicolon');
    const R = { t: l, n: 0 }, J = l.replace(/;$/, '').match(/"[^"]*"|\{[^}]*\}|[^\s]+/g); let k = 0; const val = () => { const v = J[k++] || ''; return v[0] === '{' ? v.slice(1, -1).split(',').map(x => x.trim()) : v.split(','); };
    while (k < J.length && !o.err) {
      const w = J[k++], z = J[k];
      if (w === 'ip' && (z === 'saddr' || z === 'daddr')) { k++; const v = val(); const bad = v.find(x => !cidr(x, true)); if (bad != null) return faute(i, bad || l, bad ? 'Could not resolve hostname: Name or service not known' : 'syntax error, unexpected newline'); R[z] = v; } else if ((w === 'tcp' || w === 'udp') && z === 'dport') { k++; const v = val().map(x => PORTN[x] || +x); if (v.some(x => !(x > 0 && x < 65536))) return faute(i, l, 'syntax error, unexpected newline'); R.pr = w; R.ports = v; } else if (w === 'ip' && z === 'protocol') { k++; R.pr = J[k++]; } else if (w === 'meta' && z === 'l4proto') { k++; R.pr = J[k++]; } else if (w === 'icmp' && z === 'type') { k += 2; R.pr = 'icmp'; } else if (w === 'iifname' || w === 'iif') R.i = J[k++].replace(/"/g, ''); else if (w === 'oifname' || w === 'oif') R.o = J[k++].replace(/"/g, ''); else if (w === 'ct' && z === 'state') { k++; R.ct = val(); } else if (w === 'counter') continue; else if (w === 'comment') k++; else if (w === 'log') { R.log = ''; if (J[k] === 'prefix') { k++; R.log = (J[k++] || '').replace(/"/g, ''); } } else if (w === 'accept' || w === 'drop' || w === 'reject') { R.v = w; if (k < J.length && J[k] !== 'comment') return faute(i, J[k], `syntax error, unexpected ${J[k]}`); } else return faute(i, w, `syntax error, unexpected ${/^[a-z]+$/.test(w) ? 'string' : w}`);
    } ch.r.push(R);
  });
  if (!o.err && prof > 0) o.err = `${F}:${L2.length}:1-1: Error: syntax error, unexpected end of file`; return o;
}
X.nftLire = nftLire;
function nftPasse(H, hook, p, L) {
  const N = H.nft; if (!N) return true; const ch = Object.values(N.chains).find(c => c.hook === hook); if (!ch) return true;
  for (const r of ch.r) { if (r.ct && !r.ct.includes('new')) continue; if (r.i && r.i !== p.ifn) continue; if (r.o && r.o !== p.ofn) continue; if (r.saddr && !dans(p.src, r.saddr)) continue; if (r.daddr && !dans(p.dst, r.daddr)) continue; if (r.pr && r.pr !== p.pr) continue; if (r.ports && !r.ports.includes(p.port)) continue; if (L) r.n++; if (r.log != null && L) jlog(L, H, 'kernel', `${r.log}IN=${p.ifn} OUT=${p.ofn || ''} SRC=${p.src} DST=${p.dst} LEN=60 PROTO=${p.pr.toUpperCase()}${p.port ? ` SPT=${49152 + hash(p.src + L.now) % 9000} DPT=${p.port}` : ''}`, 4); if (r.v) return r.v === 'accept'; }
  return ch.policy === 'accept';
}
const nftTexte = N => N ? `table inet filter {\n${Object.entries(N.chains).map(([n, c]) => `\tchain ${n} {\n${c.hook ? `\t\ttype filter hook ${c.hook} priority filter; policy ${c.policy};\n` : ''}${c.r.map(r => `\t\t${r.t}\n`).join('')}\t}\n`).join('\n')}}\n` : '';
C.nft = (c, a) => {
  if (!isRoot(c)) { c.err('Operation not permitted (you must be root)\n'); return 1; } const H = c.H, i = a.indexOf('-f');
  if (i >= 0) { const f = X._.norm(a[i + 1] || '', c.cwd), n = node(H, f); if (!n) { c.err(`Error: Could not open file "${a[i + 1] || ''}": No such file or directory\n`); return 1; } const r = nftLire(n.c, a[i + 1]); if (c.S) ev(c.L, 'nft', { h: H.name, ok: !r.err, sec: a.includes('-c') }); if (r.err) { c.err(r.err + '\n'); return 1; } if (!a.includes('-c')) H.nft = r; return 0; }
  if (a[0] === 'list') { if (c.S) ev(c.L, 'nft-list', { h: H.name }); c.out(nftTexte(H.nft)); return 0; } if (a[0] === 'flush') { H.nft = null; return 0; } c.err('Usage: nft [ options ] [ cmds... ]\n(simulation) ici : nft -c -f fichier (contrôler), nft -f fichier (charger), nft list ruleset (lire).\n'); return 1;
};
KINDS['nftables.service'] = { ident: 'nft', start(L, H, name) { const r = nftLire((node(H, '/etc/nftables.conf') || {}).c); if (r.err) { const pid = H.nextPid++; for (const l of r.err.split('\n')) jlog(L, H, 'nft', l, 3, { unit: name, pid }); return { ok: false, control: false, code: '1/FAILURE', exec: { pid, exe: '/usr/sbin/nft -f /etc/nftables.conf', code: 1 } }; } H.nft = r; return { ok: true, sub: 'exited' }; }, stop(L, H) { H.nft = null; }, reload(L, H) { const r = nftLire((node(H, '/etc/nftables.conf') || {}).c); if (r.err) return { ok: false, err: r.err }; H.nft = r; return { ok: true }; } };

// ===================================================================== commandes wg et wg-quick
const F0 = i => `/etc/wireguard/${i}.conf`;
C.wg = (c, a) => {
  const H = c.H, L = c.L, v = a[0] || 'show';
  if (v === 'genkey' || v === 'genpsk') { H.nk = (H.nk || 0) + 1; const k = cleDe((c.S ? H.name : 'x') + (v === 'genpsk' ? 'psk' : ''), H.nk); if (c.S) ev(L, 'genkey', { h: H.name }); c.out(k + '\n'); return 0; }
  if (v === 'pubkey') { const k = String(c.inp == null ? '' : c.inp).trim(); if (!cleOk(k)) { c.err('wg: Key is not the correct length or format\n'); return 1; } c.out(pubDe(k) + '\n'); return 0; }
  if (v === 'show') { if (!isRoot(c)) { const W = Object.keys(H.wg || {}); if (W.length) { c.err(W.map(i => `Unable to access interface ${i}: Operation not permitted\n`).join('')); return 1; } return 0; } const I = a[1] && a[1] !== 'all' && a[1] !== 'interfaces' ? [a[1]] : Object.keys(H.wg || {}); if (c.S) ev(L, 'wg-show', { h: H.name, n: I.length }); if (a[1] === 'interfaces') { c.out(I.join(' ') + (I.length ? '\n' : '')); return 0; } for (const i of I) if (!H.wg || !H.wg[i]) { c.err(`Unable to access interface ${i}: No such device\n`); return 1; } c.out(I.map(i => wgShow(L, i, H.wg[i])).join('\n')); return 0; }
  if (v === 'set') { if (!isRoot(c)) { c.err('Unable to modify interface: Operation not permitted\n'); return 1; } const w = (H.wg || {})[a[1]]; if (!w) { c.err('Unable to modify interface: No such device\n'); return 1; } if (a[2] !== 'peer' || !cleOk(a[3])) { c.err(a[2] === 'peer' ? `Key is not the correct length or format: \`${a[3] || ''}'\n` : `Invalid argument: ${a[2] || ''}\n`); return 1; } const i = w.peers.findIndex(p => p.pub === a[3]); if (a[4] === 'remove') { if (i >= 0) w.peers.splice(i, 1); if (c.S) ev(L, 'wg-remove', { h: H.name, pub: a[3] }); return 0; } const p = i >= 0 ? w.peers[i] : { pub: a[3], psk: null, allowed: [], endpoint: null, ka: 0, hs: null, rx: 0, tx: 0 }; const k = a.indexOf('allowed-ips'); if (k > 0) { const l = (a[k + 1] || '').split(',').filter(Boolean), bad = l.find(x => !cidr(x, true)); if (bad || !l.length) { c.err(`Unable to parse IP address: \`${bad || ''}'\n`); return 1; } p.allowed = l; } if (i < 0) w.peers.push(p); sansDoublon(w.peers); return 0; }
  if (v === '--help' || v === 'help') { c.out('Usage: wg <cmd> [<args>]\n\nAvailable subcommands:\n  show: Shows the current configuration and device information\n  set: Change the current configuration, add peers, remove peers, or change peers\n  genkey: Generates a new private key and writes it to stdout\n  genpsk: Generates a new preshared key and writes it to stdout\n  pubkey: Reads a private key from stdin and writes a public key to stdout\nYou may pass `--help\' to any of these subcommands to view usage.\n'); return 0; } c.err(`Invalid subcommand: \`${v}'\n`); return 1;
};
const quand = (L, t) => { const s = Math.max(0, Math.floor((L.now - t) / 1000)); if (!s) return 'Now'; const m = Math.floor(s / 60), h = Math.floor(m / 60), o = [], u = (n, x) => { if (n) o.push(`${n} ${x}${n > 1 ? 's' : ''}`); }; u(Math.floor(h / 24), 'day'); u(h % 24, 'hour'); u(m % 60, 'minute'); u(s % 60, 'second'); return o.join(', ') + ' ago'; };
const poids = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(2)} KiB` : `${(n / 1048576).toFixed(2)} MiB`;
X.poids = poids;
function wgShow(L, i, w) { return `interface: ${i}\n  public key: ${pubDe(w.priv)}\n  private key: (hidden)\n  listening port: ${w.port}\n` + w.peers.slice().sort((a, b) => (b.hs || 0) - (a.hs || 0)).map(p => `\npeer: ${p.pub}\n${p.psk ? '  preshared key: (hidden)\n' : ''}${p.endpoint ? `  endpoint: ${p.endpoint.replace('vpn.aurora-sport.fr', VPNPUB)}\n` : ''}  allowed ips: ${p.allowed.length ? p.allowed.map(x => /\//.test(x) ? x : x + '/32').join(', ') : '(none)'}\n${p.hs ? `  latest handshake: ${quand(L, p.hs)}\n` : ''}${p.rx || p.tx ? `  transfer: ${poids(p.rx)} received, ${poids(p.tx)} sent\n` : ''}${p.ka ? `  persistent keepalive: every ${p.ka} seconds\n` : ''}`).join(''); }
// allumer une interface depuis son fichier : { ok, out }
function wgHaut(L, H, i) {
  const f = node(H, F0(i)); if (!f) return { ok: false, out: `wg-quick: \`${F0(i)}' does not exist\n` }; if (H.wg && H.wg[i]) return { ok: false, out: `wg-quick: \`${i}' already exists\n` };
  let out = f.m & 0o007 ? `Warning: \`${F0(i)}' is world accessible\n` : ''; out += `[#] ip link add ${i} type wireguard\n[#] wg setconf ${i} /dev/fd/63\n`; const P = wgLire(f.c); if (!P.err && !P.iface.PrivateKey) P.iface.PrivateKey = null; if (P.err && !/^Error: any/.test(P.err)) return { ok: false, out: out + `${P.err}\n[#] ip link delete dev ${i}\n` };
  for (const a of P.iface.Address) out += `[#] ip -4 address add ${a} dev ${i}\n`; if (P.err) return { ok: false, out: out + `${P.err}\n[#] ip link delete dev ${i}\n` }; out += `[#] ip link set mtu 1420 up dev ${i}\n`; if (P.iface.DNS && !H.pkgs.resolvconf) return { ok: false, out: out + `[#] resolvconf -a ${i} -m 0 -x\n/usr/bin/wg-quick: line 32: resolvconf: command not found\n[#] ip link delete dev ${i}\n` };
  const net = P.iface.Address.map(a => cidr(a, true)); for (const x of [...new Set(P.peers.flatMap(p => p.AllowedIPs))]) { const k = cidr(x, true); if (!k) continue; if (k.l === 0) out += `[#] wg set ${i} fwmark 51820\n[#] ip -4 route add 0.0.0.0/0 dev ${i} table 51820\n[#] ip -4 rule add not fwmark 51820 table 51820\n[#] ip -4 rule add table main suppress_prefixlength 0\n`; else if (!net.some(n => n.l <= k.l && inNet(k.n, n.n, n.l))) out += `[#] ip -4 route add ${x.includes('/') ? x : x + '/32'} dev ${i}\n`; }
  H.wg = H.wg || {}; H.wg[i] = { priv: P.iface.PrivateKey || '', port: +P.iface.ListenPort || 41000 + hash(H.name) % 9000, addr: P.iface.Address.slice(), dns: P.iface.DNS || null, peers: sansDoublon(ecrirePairs(P)) }; mkProc(H, { cmd: `[wg-crypt-${i}]`, comm: `wg-crypt-${i}`, wgif: i, ports: [{ proto: 'udp', addr: '0.0.0.0', port: H.wg[i].port }], start: L.now, rss: 0, mem: 0 }); reveil(L); return { ok: true, out };
}
function wgBas(H, i) { if (!H.wg || !H.wg[i]) return { ok: false, out: `wg-quick: \`${i}' is not a WireGuard interface\n` }; const tout = H.wg[i].peers.some(p => p.allowed.includes('0.0.0.0/0')); delete H.wg[i]; H.procs = H.procs.filter(p => p.wgif !== i); return { ok: true, out: `${tout ? `[#] ip -4 rule delete table 51820\n[#] ip -4 rule delete table main suppress_prefixlength 0\n` : ''}[#] ip link delete dev ${i}\n` }; }
// un poste qui entretient son tunnel (PersistentKeepalive) se présente dès que le chemin s'ouvre
function reveil(L) { if (!L.V) return; for (const n of Object.keys(HOTES)) { if (HOTES[n].r) continue; const t = ifaceDe(L, n); if (!t || !t.peers[0] || !t.peers[0].ka) continue; const k = lien(L, n); if (k.ok && (!k.p.hs || L.now - k.p.hs > 120e3)) saluer(L, n, k, 32); } }
X.reveil = reveil; X.wgHaut = wgHaut; X.wgBas = wgBas;
C['wg-quick'] = (c, a) => {
  const [v, i0] = a, i = basename(String(i0 || '')).replace(/\.conf$/, ''); if (!/^(up|down|strip|save)$/.test(v || '') || !i) { c.out('Usage: wg-quick [ up | down | save | strip ] [ CONFIG_FILE | INTERFACE ]\n'); return v ? 1 : 0; }
  if (!isRoot(c)) { c.err('wg-quick must be run as root.\n'); return 1; } const L = c.L, H = c.H, r = v === 'up' ? wgHaut(L, H, i) : v === 'down' ? wgBas(H, i) : { ok: true, out: ((node(H, F0(i)) || {}).c || '').split('\n').filter(l => !/^\s*(Address|DNS|MTU|Post|Pre|Table|SaveConfig)/i.test(l)).join('\n') }; if (c.S) ev(L, 'wg-quick', { h: H.name, v, i, ok: r.ok }); (r.ok && v !== 'strip' ? c.err : r.ok ? c.out : c.err)(r.out); return r.ok ? 0 : 1;
};
const parUnite = i => ({
  start(L, H, name) { const r = wgHaut(L, H, i), pid = H.nextPid++; for (const l of r.out.trim().split('\n')) jlog(L, H, 'wg-quick', l, r.ok ? 6 : 3, { unit: name, pid }); return r.ok ? { ok: true, sub: 'exited' } : { ok: false, control: true, code: '1/FAILURE', exec: { pid, exe: `/usr/bin/wg-quick up ${i}`, code: 1 } }; }, stop(L, H) { wgBas(H, i); },
  reload(L, H) { const w = H.wg && H.wg[i], P = wgLire((node(H, F0(i)) || {}).c); if (P.err) return { ok: false, err: P.err }; if (w) { w.peers = sansDoublon(ecrirePairs(P, w.peers)); reveil(L); } return { ok: true }; },
});
KINDS['wg-quick@wg0.service'] = parUnite('wg0');

// ===================================================================== sysctl : relayer les paquets d'une carte à l'autre
const IPF = 'net.ipv4.ip_forward';
function sysLire(H, f) { const r = []; for (const l of String((node(H, f) || {}).c || '').split('\n')) { const m = /^\s*([\w./-]+)\s*=\s*(\S+)/.exec(l); if (m && !/^\s*[#;]/.test(l)) r.push([m[1].replace(/\//g, '.'), m[2]]); } return r; }
const ipfFichier = H => { let v = null; for (const f of [...kids(H, '/etc/sysctl.d').filter(x => /\.conf$/.test(x)).sort().map(x => '/etc/sysctl.d/' + x), '/etc/sysctl.conf']) for (const [k, x] of sysLire(H, f)) if (k === IPF) v = x; return v; };
X.ipfFichier = ipfFichier;
C.sysctl = (c, a) => {
  const H = c.H, w = a.filter(x => x[0] !== '-'), sys = a.includes('--system'), p = a.includes('-p');
  if (sys || p) { if (!isRoot(c)) { c.err('sysctl: permission denied on key "net.ipv4.ip_forward"\n'); return 1; } const F = sys ? kids(H, '/etc/sysctl.d').filter(x => /\.conf$/.test(x)).sort().map(x => '/etc/sysctl.d/' + x) : [w[0] || '/etc/sysctl.conf']; for (const f of F) { if (!node(H, f)) { c.err(`sysctl: cannot open "${f}": No such file or directory\n`); return 1; } if (sys) c.out(`* Applying ${f} ...\n`); for (const [k, v] of sysLire(H, f)) { if (k === IPF) H.ipf = v === '1'; c.out(`${k} = ${v}\n`); } } reveil(c.L); return 0; }
  if (!w.length) { c.err('Usage:\n sysctl [options] [variable[=value] ...]\n'); return 1; } for (const x of w) { const [k, v] = x.split('='); if (k !== IPF) { c.err(`sysctl: cannot stat /proc/sys/${k.replace(/\./g, '/')}: No such file or directory\n`); return 1; } if (v != null) { if (!isRoot(c)) { c.err(`sysctl: permission denied on key "${k}"\n`); return 1; } H.ipf = v === '1'; if (c.S) ev(c.L, 'ipf', { h: H.name, v }); } c.out(`${k} = ${H.ipf ? 1 : 0}\n`); } return 0;
};

// ===================================================================== ping, nc, curl, ip, ss
const chercher = (c, n) => { const ip = resoudre(c.L, c.H.name, n); return ip; };
const tem = (c, ip, pr, port, ok, nb, app) => { if (X.temoin && c.S) X.temoin(c.L, { de: c.H.name, vers: ip, pr, port, ok, nb, app }); };
C.ping = (c, a) => {
  const o = opts(a, 'cWisM'), n = Math.min(+(o.v.c || 4), 20), nom = o.args[0], L = c.L; if (!nom) { c.err('ping: usage error: Destination address required\n'); return 1; } const ip = chercher(c, nom); if (!ip) { c.err(`ping: ${nom}: Name or service not known\n`); return 2; }
  const r = flux(L, c.H.name, ip), T = r.dest && HOTES[r.dest] ? (HOTES[r.dest].r === 'rt-lyon' ? 21 : r.par === 'wg' ? 19 : 0.5) : 12, ts = [], lbl = nom !== ip ? `${nom} (${ip})` : ip; tem(c, ip, 'icmp', 0, r.ok, n); if (c.S) ev(L, 'ping', { h: c.H.name, ip, ok: r.ok, why: r.why });
  let out = `PING ${nom} (${ip}) 56(84) bytes of data.\n`; const cle0 = r.why === 'liaison:source' || (r.par === 'wg' && r.why === 'liaison:adresse'); for (let k = 1; k <= n; k++) if (r.ok) { const t = T + hash(ip + k) % 30 / 10; ts.push(t); out += `64 bytes from ${lbl}: icmp_seq=${k} ttl=${r.par === 'wg' ? (r.dest === 'vpn01' ? 64 : c.L.H[r.dest] ? 63 : 127) : 126} time=${t.toFixed(1)} ms\n`; } else if (cle0 && r.why === 'liaison:adresse') out += `From ${r.src} icmp_seq=${k} Destination Host Unreachable\nping: sendmsg: Destination address required\n`;
  out += `\n--- ${nom} ping statistics ---\n${n} packets transmitted, ${ts.length} received, ${r.ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001 + 3}ms\n`; if (r.ok) out += `rtt min/avg/max/mdev = ${Math.min(...ts).toFixed(3)}/${(ts.reduce((x, y) => x + y, 0) / n).toFixed(3)}/${Math.max(...ts).toFixed(3)}/0.412 ms\n`; c.out(out); if (!o.v.c && c.tty) c.err('(simulation : ping s\'arrête après 4 paquets. Sur une vraie machine, il continue jusqu\'à Ctrl C.)\n'); return r.ok ? 0 : 1;
};
const SVN = { 22: 'ssh', 53: 'domain', 80: 'http', 443: 'https', 445: 'microsoft-ds', 3389: 'ms-wbt-server', 9100: '*', 51820: '*' };
C.nc = (c, a) => {
  const o = opts(a, 'w'), [nom, p] = o.args, pr = o.f.has('u') ? 'udp' : 'tcp'; if (!nom || !p) { c.err('usage: nc [-46CDdFhklNnrStUuvZz] [-w timeout] [destination] [port]\n'); return 1; } const ip = chercher(c, nom); if (!ip) { c.err(`nc: getaddrinfo for host "${nom}" port ${p}: Name or service not known\n`); return 1; }
  const r = flux(c.L, c.H.name, ip, pr, +p); tem(c, ip, pr, +p, r.ok, 1); if (c.S) ev(c.L, 'nc', { h: c.H.name, ip, port: +p, ok: r.ok, why: r.why }); if (r.ok) { c.err(`Connection to ${nom} ${ip4(nom) == null ? `(${ip}) ` : ''}${p} port [${pr}/${SVN[p] || '*'}] succeeded!\n`); return 0; } c.err(`nc: connect to ${nom} ${ip4(nom) == null ? `(${ip}) ` : ''}port ${p} (${pr}) ${r.why === 'refus' ? 'failed: Connection refused' : 'timed out: Operation now in progress'}\n`); return 1;
};
const STOCK = X.STOCK = 'ref;article;stock;prix_achat\nMD28;Maillot domicile 2028;412;23,10\nMX28;Maillot exterieur 2028;268;23,10\nEC28;Echarpe;951;4,35\n';
C.curl = (c, a) => {
  const o = opts(a, 'om', { head: 'I', silent: 's' }), u = /^(https?):\/\/([^/:]+)(?::(\d+))?(\/\S*)?$/.exec(o.args[0] || '') || /^()([^/:]+)(?::(\d+))?(\/\S*)?$/.exec(o.args[0] || ''); if (!u) { c.err('curl: try \'curl --help\' for more information\n'); return 2; } const ip = chercher(c, u[2]), port = +u[3] || (u[1] === 'https' ? 443 : 80); if (!ip) { c.err(`curl: (6) Could not resolve host: ${u[2]}\n`); return 6; }
  const r = flux(c.L, c.H.name, ip, 'tcp', port); tem(c, ip, 'tcp', port, r.ok, 1, 'http'); if (c.S) ev(c.L, 'http', { h: c.H.name, ip, port, ok: r.ok }); if (!r.ok) { c.err(r.why === 'refus' ? `curl: (7) Failed to connect to ${u[2]} port ${port} after 21 ms: Could not connect to server\n` : `curl: (28) Failed to connect to ${u[2]} port ${port} after 134211 ms: Could not connect to server\n`); return r.why === 'refus' ? 7 : 28; }
  if (o.f.has('I')) c.out(`HTTP/1.1 200 OK\nServer: nginx\nContent-Type: text/${r.dest === 'srv-web01' ? 'csv' : 'html'}\n\n`); else c.out(r.dest === 'srv-web01' ? STOCK : '<!doctype html>\n<title>Fournisseur de textile</title>\n<h1>Bienvenue</h1>\n'); return 0;
};
const carteDe = H => HOTES[H.name].dev || 'ens18', gwDe = H => HOTES[H.name].gw || '10.10.20.1';
C.ip = (c, a) => {
  const H = c.H, w = a.filter(x => x[0] !== '-'), br = a.includes('-br') || a.includes('-brief'), I = carteDe(H), me = HOTES[H.name].ip; if (c.S) ev(c.L, 'ip', { h: H.name, w: w[0] || '' }); const W = Object.entries(H.wg || {});
  if (/^a(d(dr?)?)?$|^address$/.test(w[0] || '')) { if (w[1] && !/^(show|sh|s)$/.test(w[1])) { c.err('(simulation) l\'adresse de la carte est déjà réglée. Celle du tunnel s\'écrit dans /etc/wireguard/wg0.conf.\n'); return 2; } const cible = w[2] === 'dev' ? w[3] : w[2]; const L1 = [['lo', 'UNKNOWN', '127.0.0.1/8'], [I, 'UP', me + '/24'], ...W.map(([n, x]) => [n, 'UNKNOWN', x.addr.join(' ')])].filter(x => !cible || x[0] === cible); if (!L1.length) { c.err(`Device "${cible}" does not exist.\n`); return 1; } c.out(br ? L1.map(x => `${pad(x[0], 17)}${pad(x[1], 15)}${x[2]} \n`).join('') : L1.map((x, k) => `${k + 1}: ${x[0]}: <${x[0] === 'lo' ? 'LOOPBACK,UP,LOWER_UP' : /^wg/.test(x[0]) ? 'POINTOPOINT,NOARP,UP,LOWER_UP' : 'BROADCAST,MULTICAST,UP,LOWER_UP'}> mtu ${x[0] === 'lo' ? 65536 : /^wg/.test(x[0]) ? 1420 : 1500} qdisc ${/^wg|^lo/.test(x[0]) ? 'noqueue' : 'fq_codel'} state ${x[1]} group default qlen 1000\n    link/${x[0] === 'lo' ? 'loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00' : /^wg/.test(x[0]) ? 'none ' : `ether ${macDe(H.name)} brd ff:ff:ff:ff:ff:ff`}\n    inet ${x[2]} scope ${x[0] === 'lo' ? 'host' : 'global'} ${x[0]}\n       valid_lft forever preferred_lft forever\n`).join('')); return 0; }
  if (/^r(o(u(te?)?)?)?$/.test(w[0] || '')) { if (w[1] === 'get' && ip4(w[2]) != null) { const t = W.find(([, x]) => x.peers.some(p => dans(w[2], p.allowed))); c.out(t ? `${w[2]} dev ${t[0]} ${t[1].peers.some(p => p.allowed.includes('0.0.0.0/0')) ? 'table 51820 ' : ''}src ${(t[1].addr[0] || '').split('/')[0]} uid ${c.user === 'root' ? 0 : 1000} \n    cache \n` : `${w[2]} via ${gwDe(H)} dev ${I} src ${me} uid ${c.user === 'root' ? 0 : 1000} \n    cache \n`); return 0; } const n24 = s => f4((ip4(s) & mask(24)) >>> 0); c.out(`default via ${gwDe(H)} dev ${I} ${H.name === 'poste-alt' ? 'proto dhcp src ' + me + ' metric 600' : 'onlink'} \n${W.flatMap(([n, x]) => [...x.addr.filter(z => !/\/32$/.test(z) && /\//.test(z)).map(z => { const k = cidr(z); return `${f4((k.n & mask(k.l)) >>> 0)}/${k.l} dev ${n} proto kernel scope link src ${z.split('/')[0]} \n`; }), ...[...new Set(x.peers.flatMap(p => p.allowed))].filter(z => z !== '0.0.0.0/0' && !x.addr.some(y => { const k = cidr(y, true), q = cidr(z, true); return k && q && k.l <= q.l && inNet(q.n, k.n, k.l); })).map(z => `${z.replace(/\/32$/, '')} dev ${n} scope link \n`)]).join('')}${n24(me)}/24 dev ${I} proto kernel scope link src ${me} \n`); return 0; }
  if (/^l(i(nk?)?)?$/.test(w[0] || '')) return C.ip(c, ['-br', 'a']); if (!w[0]) { c.err('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\n'); return 255; } c.err(`Object "${w[0]}" is unknown, try "ip help".\n`); return 255;
};
C.ss = (c, a) => {
  const f = new Set(a.filter(x => /^-[a-zA-Z]+$/.test(x)).join('').replace(/-/g, '')), t = f.has('t') || !f.has('u'), u = f.has('u') || !f.has('t'), pr = f.has('p'), rows = []; if (c.S) ev(c.L, 'ss', { h: c.H.name });
  for (const p of c.H.procs) for (const x of p.ports || []) if ((x.proto === 'tcp' && t) || (x.proto === 'udp' && u)) rows.push([x.proto, x.proto === 'tcp' ? 'LISTEN' : 'UNCONN', x.proto === 'tcp' ? 128 : 0, `${x.addr}:${f.has('n') ? x.port : SVN[x.port] && SVN[x.port] !== '*' ? SVN[x.port] : x.port}`, '0.0.0.0:*', pr && isRoot(c) && !p.wgif ? `users:(("${p.comm}",pid=${p.pid},fd=3))` : '']);
  if (!f.has('l') && !f.has('a')) rows.length = 0; const both = t && u; c.out(`${both ? 'Netid ' : ''}State  Recv-Q Send-Q Local Address:Port  Peer Address:Port${pr ? 'Process' : ''}\n` + rows.map(r => `${both ? pad(r[0], 6) : ''}${pad(r[1], 7)}${pad(0, 7)}${pad(r[2], 7)}${lpad(r[3], 18)}  ${lpad(r[4], 17)}${r[5] ? ' ' + r[5] : ''}`).join('\n') + (rows.length ? '\n' : '')); return 0;
};

// ===================================================================== paquets, unités, machines
pkg('wireguard-tools', '1.0.20210914-3', 'fast, modern, secure kernel VPN tunnel (userland utilities)', [BIN + 'wg', BIN + 'wg-quick'], { size: 312 });
pkg('wireguard', '1.0.20210914-3', 'fast, modern, secure kernel VPN tunnel (metapackage)', [], { size: 15, deps: ['wireguard-tools'] });
pkg('nftables', '1.1.3-1', 'Program to control packet filtering rules by Netfilter project', [SBIN + 'nft'], { units: ['nftables.service'], size: 184 });
pkg('netcat-openbsd', '1.229-1', 'TCP/IP swiss army knife', [BIN + 'nc'], { size: 109 });
PK.iproute2.bins.push(BIN + 'ss'); PK.procps.bins.push(SBIN + 'sysctl'); PK['openssh-client'].bins.push(BIN + 'ssh-copy-id', BIN + 'ssh-add'); BASEPKG.push('netcat-openbsd', 'nftables');
C.cron = c => { c.err('(simulation) cron se pilote avec systemctl.\n'); return 1; };
const UNIT = {
  'ssh.service': ['OpenBSD Secure Shell server', 'man:sshd(8)', '/usr/sbin/sshd -D', 'multi-user.target'], 'cron.service': ['Regular background program processing daemon', 'man:cron(8)', '/usr/sbin/cron -f', 'multi-user.target'],
  'systemd-journald.service': ['Journal Service', 'man:systemd-journald.service(8)', '/usr/lib/systemd/systemd-journald', null], 'systemd-logind.service': ['User Login Management', 'man:systemd-logind.service(8)', '/usr/lib/systemd/systemd-logind', null], 'systemd-timesyncd.service': ['Network Time Synchronization', 'man:systemd-timesyncd.service(8)', '/usr/lib/systemd/systemd-timesyncd', 'sysinit.target'],
  'nftables.service': ['nftables', 'man:nft(8)', '/usr/sbin/nft -f /etc/nftables.conf', 'sysinit.target', 'Type=oneshot\nRemainAfterExit=yes\n'], 'wg-quick@.service': ['WireGuard via wg-quick(8) for %I', 'man:wg-quick(8)', '/usr/bin/wg-quick up %i', 'multi-user.target', 'Type=oneshot\nRemainAfterExit=yes\n'],
};
const unitTxt = ([d, doc, ex, tg, x]) => `[Unit]\nDescription=${d}\nDocumentation=${doc}\nAfter=network.target\n\n[Service]\n${x || ''}ExecStart=${ex}\n${x ? '' : 'Restart=on-failure\n'}${tg ? `\n[Install]\nWantedBy=${tg}\n` : ''}`;
const enLink = X.enLink = (H, u, t) => { const g = u.replace(/@[^.]+/, '@'), lp = `/etc/systemd/system/${UNIT[g][3]}.wants/${u}`; if (H.fs[lp]) return null; const dd = dirname(lp); if (!H.fs[dd]) H.fs[dd] = { t: 'd', m: 0o755, u: 0, g: 0, mt: t }; H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/usr/lib/systemd/system/' + g, mt: t }; return lp; };
X.postInstall = (L, H, out, name) => { if (name === 'wireguard-tools') { if (!H.fs['/etc/wireguard']) H.fs['/etc/wireguard'] = { t: 'd', m: 0o700, u: 0, g: 0, mt: L.now }; H.fs['/usr/lib/systemd/system/wg-quick@.service'] = { t: 'f', m: 0o644, u: 0, g: 0, c: unitTxt(UNIT['wg-quick@.service']), mt: L.now }; out('wg-quick.target is a disabled or a static unit, not starting it.\n'); } };
const NFT0 = '#!/usr/sbin/nft -f\n\nflush ruleset\n\ntable inet filter {\n\tchain input {\n\t\ttype filter hook input priority filter; policy accept;\n\t}\n\tchain forward {\n\t\ttype filter hook forward priority filter; policy accept;\n\t}\n\tchain output {\n\t\ttype filter hook output priority filter; policy accept;\n\t}\n}\n';
const SSHD = '# This is the sshd server system-wide configuration file.\n\nInclude /etc/ssh/sshd_config.d/*.conf\n\n#Port 22\nPermitRootLogin yes\nPubkeyAuthentication yes\nPasswordAuthentication yes\nKbdInteractiveAuthentication no\nUsePAM yes\nX11Forwarding yes\nPrintMotd no\nAcceptEnv LANG LC_* COLORTERM NO_COLOR\nSubsystem sftp /usr/lib/openssh/sftp-server\n';
const MDP = X.MDP = { vpn01: 'Navette-Verte-15', bastion01: 'Navette-Verte-15', 'srv-web01': 'Navette-Verte-15', 'poste-alt': 'Tasse-Bleue-41' };
X.makeHost = (L, name) => {
  const old = L.boot - 6 * 864e5, H = { name, os: 'debian', ip: HOTES[name].ip, mac: macDe(name), mem: 1967.4, fs: {}, svc: {}, procs: [], journal: [], pkgs: {}, nextPid: 380, boot: L.boot, machineId: hex(name + 'mid', 32), kernel: '6.12.57+deb13-amd64', upgradable: {}, pw: { alternant: MDP[name], quentin: 'Voilier-Gris-62', root: 'Marteau-Lent-08' }, last: {}, held: [], lect: { alternant: 1 }, ipf: false, wg: {}, nft: null };
  const D = (p, m = 0o755, u = 0, g = 0) => { H.fs[p] = { t: 'd', m, u, g, mt: old }; }, F = (p, c, m = 0o644, u = 0, g = 0, o = {}) => { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: old }, o); }, Ln = (p, to) => { H.fs[p] = { t: 'l', m: 0o777, u: 0, g: 0, to, mt: old }; };
  ['/', '/boot', '/dev', '/etc', '/home', '/media', '/mnt', '/opt', '/run', '/srv', '/usr', '/var', '/usr/bin', '/usr/sbin', '/usr/games', '/usr/lib', '/usr/lib/systemd', '/usr/lib/systemd/system', '/usr/local', '/usr/local/bin', '/usr/local/sbin', '/usr/share', '/var/cache', '/var/lib', '/var/log', '/var/log/apt', '/etc/systemd', '/etc/systemd/system', '/etc/systemd/system/multi-user.target.wants', '/etc/systemd/system/sysinit.target.wants', '/etc/ssh', '/etc/ssh/sshd_config.d', '/etc/network', '/etc/apt', '/etc/apt/sources.list.d', '/etc/skel', '/etc/sudoers.d', '/etc/sysctl.d'].forEach(p => D(p));
  D('/root', 0o700); D('/tmp', 0o1777); D('/var/tmp', 0o1777); Ln('/bin', 'usr/bin'); Ln('/sbin', 'usr/sbin'); Ln('/lib', 'usr/lib'); F('/dev/null', '', 0o666, 0, 0, { dev: '1, 3' }); F('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION_CODENAME=trixie\nID=debian\n');
  F('/etc/hostname', name + '\n'); F('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${name}\n`); F('/etc/resolv.conf', `nameserver ${HOTES[name].r ? '10.10.20.53' : '192.168.1.254'}\n`); F('/etc/nftables.conf', NFT0, 0o755); F('/etc/ssh/sshd_config', SSHD);
  const users = [['root', 0, 0, 'root', '/root', '/bin/bash'], ['daemon', 1, 1, 'daemon', '/usr/sbin', '/usr/sbin/nologin'], ['www-data', 33, 33, 'www-data', '/var/www', '/usr/sbin/nologin'], ['nobody', 65534, 65534, 'nobody', '/nonexistent', '/usr/sbin/nologin'], ['sshd', 101, 65534, '', '/run/sshd', '/usr/sbin/nologin'], ['alternant', 1000, 1000, 'Alternant,,,', '/home/alternant', '/bin/bash'], ['quentin', 1001, 1001, 'Quentin (administrateur),,,', '/home/quentin', '/bin/bash']];
  const groups = [['root', 0, ''], ['daemon', 1, ''], ['adm', 4, 'alternant,quentin'], ['sudo', 27, 'alternant,quentin'], ['www-data', 33, ''], ['shadow', 42, ''], ['users', 100, 'alternant,quentin'], ['nogroup', 65534, ''], ['alternant', 1000, ''], ['quentin', 1001, '']];
  F('/etc/passwd', users.map(u => [u[0], 'x', ...u.slice(1)].join(':')).join('\n') + '\n'); F('/etc/group', groups.map(g => `${g[0]}:x:${g[1]}:${g[2]}`).join('\n') + '\n'); F('/etc/shadow', users.map(u => `${u[0]}:${u[1] === 0 || (u[1] >= 1000 && u[1] < 2000) ? '$y$j9T$' + fakeB64(u[0] + name, 43) : '*'}:20465:0:99999:7:::`).join('\n') + '\n', 0o640, 0, 42);
  F('/etc/sudoers', 'Defaults\tenv_reset\nroot\tALL=(ALL:ALL) ALL\n%sudo\tALL=(ALL:ALL) ALL\n@includedir /etc/sudoers.d\n', 0o440); F('/etc/skel/.bashrc', '# ~/.bashrc: executed by bash(1) for non-login shells.\nHISTSIZE=1000\n'); for (const u of users) if (u[1] >= 1000 && u[1] < 2000) X._.mkHome(H, u[4], u[1], u[2], old); D('/home/alternant/.ssh', 0o700, 1000, 1000);
  F('/etc/apt/sources.list.d/debian.sources', 'Types: deb\nURIs: http://deb.debian.org/debian\nSuites: trixie trixie-updates\nComponents: main\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n'); F('/var/log/apt/history.log', '');
  for (const p of BASEPKG) installBins(H, p, old); for (const u of ['ssh.service', 'cron.service', 'systemd-journald.service', 'systemd-logind.service', 'systemd-timesyncd.service', 'nftables.service']) { F('/usr/lib/systemd/system/' + u, unitTxt(UNIT[u])); if (UNIT[u][3] && u !== 'nftables.service') enLink(H, u, old); }
  H.mounts = [{ dev: '/dev/sda1', mp: '/', fs: 'ext4', size: 19.5 * GB, target: 0.09 }, { dev: 'udev', mp: '/dev', fs: 'devtmpfs', size: 980 * MB, fixed: 0 }, { dev: 'tmpfs', mp: '/run', fs: 'tmpfs', size: 197 * MB, fixed: 0.6 * MB }]; return H;
};
X.bootHost = (L, H) => {
  const t = L.now; L.now = H.boot; jlog(L, H, 'kernel', `Linux version ${H.kernel} (debian-kernel@lists.debian.org) #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05)`, 5); mkProc(H, { pid: 1, ppid: 0, cmd: '/sbin/init', comm: 'systemd', rss: 13640, mem: 0.3, start: H.boot }); H.nextPid = 380; H.ipf = ipfFichier(H) === '1';
  for (const u of ['systemd-journald.service', 'systemd-logind.service', 'systemd-timesyncd.service', 'nftables.service', 'cron.service', 'ssh.service', 'wg-quick@wg0.service']) if (X._.isEnabled(H, u) === 'enabled' || X._.isEnabled(H, u) === 'static') { L.now += 700; startUnit(L, H, u, {}); }
  H.procs.filter(p => !p.start).forEach(p => { p.start = L.now; }); for (const n of X._.unitFiles(H)) { const s = H.svc[n]; if (s && s.loaded == null) s.loaded = X._.unitText(H, n); } L.now = t;
};
X.poserWg = (L, H, conf, actif = true) => { const t = L.boot - 864e5; installBins(H, 'wireguard-tools', t); H.pkgs.wireguard = { v: PK.wireguard.v }; X.postInstall({ now: t }, H, () => {}, 'wireguard-tools'); if (conf) H.fs['/etc/wireguard/wg0.conf'] = { t: 'f', m: 0o600, u: 0, g: 0, c: conf, mt: t }; if (conf && actif) enLink(H, 'wg-quick@wg0.service', t); };
X.online = () => true;

// ===================================================================== aide des nouvelles commandes
const doc = (n, short, use, fr, o = [], sec = 8) => { DOC[n] = { sec, short, use: [].concat(use), desc: short[0].toUpperCase() + short.slice(1) + '.', opts: o, fr }; }; X.doc = doc;
doc('ip', 'show / manipulate routing, network devices, interfaces and tunnels', 'ip [ OPTIONS ] OBJECT { COMMAND | help }', 'ip montre les réglages réseau. ip -br a : les adresses, en bref. ip r : la table de routage. ip r get adresse : le chemin choisi.', [['a, addr', 'show addresses'], ['r, route', 'show the routing table'], ['-br, -brief', 'print only basic information in a tabular format']]);
doc('ping', 'send ICMP ECHO_REQUEST to network hosts', 'ping [options] <destination>', 'ping demande à une machine si elle répond. -c 2 : deux essais, puis arrêt.', [['-c <count>', 'stop after <count> replies']]);
doc('nc', 'arbitrary TCP and UDP connections and listens', 'nc [-zv] [-w timeout] destination port', 'nc -zv essaie un port sans rien envoyer. -w 3 abandonne après trois secondes.', [['-v', 'produce more verbose output'], ['-w timeout', 'timeout in seconds'], ['-z', 'only scan for listening daemons, without sending any data']], 1);
doc('ss', 'another utility to investigate sockets', 'ss [options] [ FILTER ]', 'ss liste les ports. -t : TCP, -u : UDP, -l : ceux qui attendent un client, -n : en chiffres, -p : le programme.', [['-t, --tcp', 'display only TCP sockets'], ['-u, --udp', 'display only UDP sockets'], ['-l, --listening', 'display listening sockets'], ['-n, --numeric', 'don\'t resolve service names']]);
doc('wg', 'set and retrieve configuration of WireGuard interfaces', 'wg [ COMMAND ] [ OPTIONS ]... [ ARGS ]...', 'wg genkey fabrique une clé privée, wg pubkey calcule la clé publique, wg show montre l\'état du tunnel.', [['show [interface]', 'show current configuration and runtime information'], ['genkey', 'generate a random private key'], ['pubkey', 'calculate a public key from a private key'], ['set <interface> peer <key> remove', 'remove a peer']]);
doc('wg-quick', 'set up a WireGuard interface simply', 'wg-quick [ up | down | save | strip ] [ CONFIG_FILE | INTERFACE ]', 'wg-quick up wg0 lit /etc/wireguard/wg0.conf et allume le tunnel. down l\'éteint.');
doc('sysctl', 'configure kernel parameters at runtime', 'sysctl [options] [variable[=value]]', 'sysctl lit ou change un réglage du noyau. --system relit les fichiers de /etc/sysctl.d.', [['--system', 'load settings from all system configuration files'], ['-w', 'enable writing a value to variable']]);
doc('nft', 'Administration tool of the nftables framework for packet filtering and classification', 'nft [ -c ] [ -f filename ] [ cmd ]', 'nft -c -f fichier contrôle des règles sans les charger. nft list ruleset montre celles qui sont en place.', [['-c, --check', 'check commands validity without actually applying the changes'], ['-f, --file', 'read input from filename']]);
doc('umask', 'set file mode creation mask', 'umask [mode]', 'umask 077 : les fichiers créés ensuite ne seront lisibles que par leur propriétaire.', [], 1);

Object.assign(X, { ev, seen, ip4, f4, inNet, cidr, dans, parIp, nftPasse, nftTexte, sansDoublon, ecrirePairs, svcOf, UNIT, unitTxt, NFT0, SSHD, lc, stopUnit, fmt });
})(typeof window !== 'undefined' ? window : globalThis);
