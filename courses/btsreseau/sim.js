/* Uptime — cours « Le réseau, de zéro » : modèle du réseau (sans DOM).
   Un monde, un seul état L : les câbles et les prises, le switch qui apprend, la box (DHCP, DNS, NAT), l'opérateur,
   et le site d'Aurora. Rien n'est écrit d'avance : chaque commande envoie de vrais paquets, transportés de câble en
   câble par une file d'événements ; la capture, le schéma animé et les objectifs lisent ce qui s'est réellement passé.
   Points de départ : les moteurs des cours l2 (commutation) et netsvc (DHCP, DNS), réduits à ce que voit un débutant. */
(function (G) {
'use strict';
const X = G.RZ = G.RZ || {};
const T = X.trames;
if (!T) throw new Error('btsreseau : sim-trames.js doit être chargé avant sim.js');

// ================================================================ adresses
function ip4(s) { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s == null ? '' : s).trim()); if (!m) return null; const o = m.slice(1).map(Number); return o.some(x => x > 255) ? null : ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3]; }
const f4 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const lenM = l => l <= 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
function masqueLen(m) { const n = ip4(m); if (n == null) return null; let l = 0; while (l < 32 && n & (0x80000000 >>> l)) l++; return lenM(l) === n ? l : null; }
const memeReseau = (a, b, l) => { const x = ip4(a), y = ip4(b); return x != null && y != null && ((x & lenM(l)) >>> 0) === ((y & lenM(l)) >>> 0); };
const DIFF = 'ff-ff-ff-ff-ff-ff', ZERO = '00-00-00-00-00-00';
const estPrive = ip => memeReseau(ip, '10.0.0.0', 8) || memeReseau(ip, '172.16.0.0', 12) || memeReseau(ip, '192.168.0.0', 16);
const normMac = m => String(m || '').toLowerCase().replace(/[^0-9a-f]/g, '').replace(/(..)(?=.)/g, '$1-');
const hachage = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// ================================================================ temps, hasard reproductible, journal d'observation
const T0 = Date.UTC(2026, 8, 14, 7, 5, 0); // lundi 14 septembre 2026, 9 h 05 à Paris
const deux = n => String(n).padStart(2, '0');
const heure = L => new Date(T0 + 7200000 + (L.t || 0));
const JOUR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateLongue = t => { const d = new Date(T0 + 7200000 + t); return `${JOUR[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${deux(d.getUTCHours())}:${deux(d.getUTCMinutes())}:${deux(d.getUTCSeconds())}`; };
const hms = L => { const d = heure(L); return `${deux(d.getUTCHours())}:${deux(d.getUTCMinutes())}:${deux(d.getUTCSeconds())}`; };
function rnd(L) { L.g = (Math.imul(L.g || 20260914, 1103515245) + 12345) & 0x7fffffff; return (L.g >>> 8) / 0x7fffff; }
function ev(L, k, o) { if (L.muet) return; L.ev.push(Object.assign({ k, t: Math.round(L.t) }, o)); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); }
const vu = (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e)));

// ================================================================ le monde
const CABLES = {
  cat5e: { nom: 'Cordon cuivre RJ45, catégorie 5e', famille: 'cuivre', debit: 1000 },
  cat6: { nom: 'Cordon cuivre RJ45, catégorie 6', famille: 'cuivre', debit: 1000 },
  fibre: { nom: 'Cordon de fibre optique monomode', famille: 'fibre', debit: 1000 },
  rj11: { nom: 'Vieux cordon de téléphone RJ11', famille: 'telephone', debit: 0 },
  radio: { nom: 'Liaison Wi-Fi', famille: 'radio', debit: 400 },
};
const pc = (label, mac, lieu) => ({ kind: 'pc', label, lieu, ports: ['eth'], on: true, nic: { mac, on: true, mode: 'dhcp', dnsMode: 'dhcp', ip: '', masque: '', gw: '', dns: [], bail: null, apipa: null }, arp: {}, cdns: {}, fichiers: {} });
const hote = (label, mac, lieu, o) => Object.assign({ kind: 'hote', label, lieu, ports: ['eth'], on: true, nic: { mac, on: true, mode: 'dhcp', dnsMode: 'dhcp', ip: '', masque: '', gw: '', dns: [], bail: null, apipa: null }, arp: {}, cdns: {}, services: {} }, o);
const fixe = (ip, masque, gw, dns = []) => ({ mode: 'manuel', dnsMode: 'manuel', ip, masque, gw, dns });
const routeur = (label, lieu, ifs, routes, o) => Object.assign({ kind: 'routeur', label, lieu, ports: Object.values(ifs).flatMap(i => i.ports), on: true, ifs, routes, arp: {}, table: {} }, o);
const itf = (ip, len, mac, ports) => ({ ip, len, mac, ports });

function monde() {
  const D = {
    'CAISSE-01': pc('Caisse', 'a4-bb-6d-1f-30-51', 'Comptoir'),
    'PC-GERANTE': pc('Poste de la gérante', 'a4-bb-6d-1f-30-52', 'Bureau'),
    'IMP-BOUTIQUE': hote('Imprimante', '3c-2a-f4-77-0a-20', 'Bureau', { services: { 80: 'http', 9100: 'raw' } }),
    'ECRAN-PUB': hote('Écran publicitaire', '48-8f-5a-6c-11-60', 'Vitrine', {}),
    'TEL-LEA': hote('Téléphone de Léa', '8a-21-4c-07-e5-9d', 'Wi-Fi', {}),
    MUR: { kind: 'passif', label: 'Prises murales', lieu: 'Boutique', ports: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'], on: true },
    PANNEAU: { kind: 'passif', label: 'Panneau de brassage', lieu: 'Coffret', ports: ['1', '2', '3', '4', '5', '6'], on: true },
    'SW-BOUT': { kind: 'switch', label: 'Switch 8 ports', lieu: 'Coffret', ports: ['1', '2', '3', '4', '5', '6', '7', '8'], on: true, table: {} },
    'BOX-BOUT': routeur('Box opérateur', 'Coffret', { lan: itf('192.168.1.1', 24, '44-a6-1e-90-00-01', ['LAN1', 'LAN2', 'LAN3', 'LAN4', 'WIFI']), wan: itf('198.51.100.24', 24, '44-a6-1e-90-00-02', ['FIBRE']) }, [['0.0.0.0', 0, '198.51.100.1']], {
      nat: {}, natn: 40000, relais: '192.0.2.70', enAttente: {}, services: { 80: 'http' }, journal: [],
      dhcp: { on: true, de: '192.168.1.50', a: '192.168.1.150', masque: '255.255.255.0', gw: '192.168.1.1', dns: ['192.168.1.1'], duree: 86400, domaine: 'home', fixes: { '3c-2a-f4-77-0a-20': { ip: '192.168.1.20', nom: 'IMP-BOUTIQUE' } }, baux: {} } }),
    'FAI-1': routeur('Routeur de l\'opérateur, accès', 'Internet', { acc: itf('198.51.100.1', 24, '00-00-5e-10-00-01', ['acc']), srv: itf('192.0.2.65', 28, '00-00-5e-10-00-02', ['srv']), up: itf('192.0.2.1', 30, '00-00-5e-10-00-03', ['up']) }, [['0.0.0.0', 0, '192.0.2.2']]),
    'FAI-2': routeur('Routeur de l\'opérateur, cœur', 'Internet', { dn: itf('192.0.2.2', 30, '00-00-5e-10-00-04', ['dn']), ech: itf('192.0.2.5', 30, '00-00-5e-10-00-05', ['ech']), aur: itf('192.0.2.9', 30, '00-00-5e-10-00-06', ['aur']) }, [['198.51.100.0', 24, '192.0.2.1'], ['192.0.2.64', 28, '192.0.2.1'], ['203.0.113.0', 24, '192.0.2.10'], ['0.0.0.0', 0, '192.0.2.6']]),
    'FAI-3': routeur('Routeur d\'un autre opérateur', 'Internet', { ech: itf('192.0.2.6', 30, '00-00-5e-10-00-07', ['ech']), cli: itf('192.0.2.13', 30, '00-00-5e-10-00-08', ['cli']) }, [['192.0.2.128', 28, '192.0.2.14'], ['0.0.0.0', 0, '192.0.2.5']]),
    'RTR-TEXTILE': routeur('Routeur de Textile Nord', 'Internet', { wan: itf('192.0.2.14', 30, '00-00-5e-10-00-09', ['wan']), lan: itf('192.0.2.129', 28, '00-00-5e-10-00-0a', ['lan']) }, [['0.0.0.0', 0, '192.0.2.13']]),
    FW01: routeur('Pare-feu du siège d\'Aurora', 'Siège', { wan: itf('192.0.2.10', 30, '00-00-5e-10-00-0b', ['wan']), dmz: itf('203.0.113.1', 24, '00-00-5e-10-00-0c', ['dmz']) }, [['0.0.0.0', 0, '192.0.2.9']], { filtre: true }),
    'DNS-FAI': hote('Serveur DNS de l\'opérateur', '00-00-5e-10-00-0d', 'Internet', { nicFixe: 1, services: { 53: 'dns' } }),
    WEB01: hote('Serveur web d\'Aurora', '00-00-5e-10-00-0e', 'DMZ du siège', { services: { 80: 'http', 443: 'https' } }),
    'WEB-TEXTILE': hote('Site de Textile Nord', '00-00-5e-10-00-0f', 'Internet', { services: { 80: 'http', 443: 'https' } }),
  };
  Object.assign(D['DNS-FAI'].nic, fixe('192.0.2.70', '255.255.255.240', '192.0.2.65'));
  Object.assign(D.WEB01.nic, fixe('203.0.113.10', '255.255.255.0', '203.0.113.1'));
  Object.assign(D['WEB-TEXTILE'].nic, fixe('192.0.2.130', '255.255.255.240', '192.0.2.129'));
  D['ECRAN-PUB'].nic.dernier = '192.168.1.60'; D['ECRAN-PUB'].anonyme = true; // un appareil qui ne dit pas son nom
  for (const [n, d] of Object.entries(D)) d.nom = n;
  let k = 0; const c = (a, b, type = 'cat6', o = {}) => { const [ad, ap] = a.split('/'), [bd, bp] = b.split('/'); return Object.assign({ id: 'c' + (++k), type, a: { d: ad, p: ap }, b: { d: bd, p: bp }, bon: true, ms: 0.15 }, o); };
  const C = [
    c('PC-GERANTE/eth', 'MUR/P1'), c('CAISSE-01/eth', 'MUR/P2'), c('IMP-BOUTIQUE/eth', 'MUR/P3'), c('ECRAN-PUB/eth', 'MUR/P4'),
    c('PANNEAU/1', 'SW-BOUT/1', 'cat5e'), c('PANNEAU/2', 'SW-BOUT/2', 'cat5e'), c('PANNEAU/3', 'SW-BOUT/3', 'cat5e'), c('PANNEAU/4', 'SW-BOUT/4', 'cat5e'), c('SW-BOUT/8', 'BOX-BOUT/LAN1'),
    c('BOX-BOUT/FIBRE', 'FAI-1/acc', 'fibre', { ms: 1.6 }),
    c('TEL-LEA/eth', 'BOX-BOUT/WIFI', 'radio', { ms: 1.8 }),
    c('FAI-1/srv', 'DNS-FAI/eth', 'fibre', { ms: 0.4, loin: 1 }), c('FAI-1/up', 'FAI-2/dn', 'fibre', { ms: 2.3, loin: 1 }), c('FAI-2/ech', 'FAI-3/ech', 'fibre', { ms: 3.1, loin: 1 }),
    c('FAI-2/aur', 'FW01/wan', 'fibre', { ms: 1.2, loin: 1 }), c('FW01/dmz', 'WEB01/eth', 'cat6', { loin: 1 }), c('FAI-3/cli', 'RTR-TEXTILE/wan', 'fibre', { ms: 2.0, loin: 1 }), c('RTR-TEXTILE/lan', 'WEB-TEXTILE/eth', 'cat6', { loin: 1 }),
  ];
  return { D, C, k };
}
const PAIRE = { MUR: p => ({ d: 'PANNEAU', p: p.slice(1) }), PANNEAU: p => ({ d: 'MUR', p: 'P' + p }) };

// Noms publics connus de l'annuaire DNS de l'opérateur (domaines réservés aux exemples, sauf celui d'Aurora)
const ZONE = {
  'www.aurora-sport.fr': '203.0.113.10', 'aurora-sport.fr': '203.0.113.10', 'horaires.aurora-sport.fr': '203.0.113.10', 'billetterie.aurora-sport.fr': '203.0.113.10',
  'commande.textile-nord.example': '192.0.2.130', 'www.textile-nord.example': '192.0.2.130',
};
const INVERSE = { '198.51.100.1': 'acces1.operateur.example', '192.0.2.2': 'coeur1.operateur.example', '192.0.2.6': 'echange.autre-operateur.example', '192.0.2.14': 'entree.textile-nord.example', '192.0.2.10': 'fw01.aurora-sport.fr', '203.0.113.10': 'web01.aurora-sport.fr', '192.0.2.130': 'commande.textile-nord.example', '192.0.2.70': 'dns1.operateur.example' };

// ================================================================ liaisons physiques
const cableA = (L, d, p) => L.C.find(c => (c.a && c.a.d === d && c.a.p === p) || (c.b && c.b.d === d && c.b.p === p));
const autre = (c, d, p) => (c.a && c.a.d === d && c.a.p === p ? c.b : c.a);
// Suit le câble, traverse prises murales et panneau, jusqu'au premier appareil actif
function lien(L, d, p) {
  const vus = [], cables = []; let cd = d, cp = p;
  for (let i = 0; i < 8; i++) {
    const c = cableA(L, cd, cp); if (!c) return { ok: false, cause: cables.length ? 'coupure' : 'debranche', cables, vus, fin: { d: cd, p: cp } };
    cables.push(c); const o = autre(c, cd, cp); if (!o) return { ok: false, cause: 'bout-libre', cables, vus };
    const E = L.D[o.d];
    if (E.kind !== 'passif') {
      const S = L.D[d], bon = cables.every(x => x.bon), carte = x => !x.nic || x.nic.on, ok = bon && S.on && E.on && carte(S) && carte(E);
      return { ok, cause: ok ? '' : !bon ? 'cable' : !E.on || !S.on ? 'eteint' : 'carte', d: o.d, p: o.p, cables, vus, ms: cables.reduce((a, x) => a + x.ms, 0), debit: Math.min(...cables.map(x => CABLES[x.type].debit)) };
    }
    vus.push(o); const s = PAIRE[o.d](o.p); vus.push(s); cd = s.d; cp = s.p;
  }
  return { ok: false, cause: 'boucle', cables, vus };
}
const lienDe = (L, nom) => lien(L, nom, 'eth');
const FAMILLE = (d, p) => (d.kind === 'routeur' && p === 'FIBRE' ? 'fibre' : p === 'WIFI' ? 'radio' : 'cuivre');
const accepte = (L, c, d, p) => { const f = CABLES[c.type].famille, q = FAMILLE(L.D[d], p); return f === q ? null : f === 'telephone' ? 'Ce petit connecteur RJ11 entre dans la prise, mais il n\'a que quatre contacts : il sert au téléphone, pas au réseau.' : f === 'fibre' ? 'Un connecteur de fibre n\'entre pas dans une prise RJ45.' : 'Ce port attend une fibre optique, pas un cordon en cuivre.'; };
function brancher(L, id, bout, d, p) {
  const c = L.C.find(x => x.id === id); if (!c) return { err: 'Câble introuvable.' };
  if (cableA(L, d, p)) return { err: `Le port ${p} est déjà occupé.` };
  const non = accepte(L, c, d, p); if (non) return { err: non };
  c[bout] = { d, p }; ev(L, 'brancher', { id, d, p }); reveiller(L); return { ok: true };
}
function debrancher(L, id, bout) {
  const c = L.C.find(x => x.id === id); if (!c || !c[bout]) return { err: 'Ce bout est déjà libre.' };
  const o = c[bout]; c[bout] = null; ev(L, 'debrancher', { id, d: o.d, p: o.p }); oublier(L); reveiller(L); return { ok: true, etait: o };
}
function nouveauCable(L, type) { const c = { id: 'c' + (++L.k), type, a: null, b: null, bon: true, ms: 0.15, neuf: 1 }; L.C.push(c); ev(L, 'cable-neuf', { id: c.id, type }); return c; }
function jeter(L, id) { const c = L.C.find(x => x.id === id); if (!c || c.a || c.b) return { err: 'Débranche d\'abord les deux bouts.' }; L.C = L.C.filter(x => x !== c); ev(L, 'cable-jete', { id }); return { ok: true }; }
// Testeur de câble : huit fils, une diode par fil
function tester(L, id) { const c = L.C.find(x => x.id === id); if (!c) return null; const f = CABLES[c.type].famille; const fils = f === 'telephone' ? [0, 0, 1, 1, 1, 1, 0, 0] : f === 'fibre' ? [1, 1] : [1, 1, 1, 1, 1, 1, 1, 1]; if (!c.bon) { fils[2] = 0; fils[5] = 0; } ev(L, 'test-cable', { id, bon: c.bon }); return { fils, bon: c.bon }; }
function oublier(L) { for (const d of Object.values(L.D)) if (d.table && d.kind === 'switch') for (const [m, p] of Object.entries(d.table)) if (!lien(L, d.nom, p).ok) delete d.table[m]; }
// Une carte en automatique dont le lien s'allume demande aussitôt une adresse, comme un vrai poste
function reveiller(L) {
  for (const d of Object.values(L.D)) {
    if (!d.nic) continue; const up = d.on && d.nic.on && lien(L, d.nom, 'eth').ok;
    if (up && !d.up && d.nic.mode === 'dhcp') { d.up = true; bail(L, d, {}); } d.up = up;
  }
}
function alimenter(L, nom, on) { const d = L.D[nom]; d.on = on; if (!on) { d.arp = {}; d.table = d.table ? {} : undefined; if (d.nic) d.up = false; } ev(L, 'alimenter', { d: nom, on }); oublier(L); reveiller(L); }

// ================================================================ file d'événements : chaque trame met un peu de temps à traverser son câble
const nomPaquet = p => p.arp ? 'arp' : p.dhcp ? 'dhcp' : p.dns ? 'dns' : p.icmp ? 'icmp' : p.tls ? 'https' : p.data != null && p.tcp ? 'http' : p.tcp ? 'tcp' : 'ip';
function dire(p) {
  if (p.arp) return p.arp.op === 1 ? `À tout le monde : qui a l'adresse ${p.arp.tip} ?` : `C'est moi, ${p.arp.sip}. Mon adresse MAC : ${p.arp.smac}`;
  const v = p.ip.dst;
  if (p.icmp) return ({ 8: `Ping : ${v}, tu es là ?`, 0: `Oui, je suis là (réponse pour ${v})`, 11: 'Trop de sauts : j\'ai jeté le paquet', 3: 'Je ne trouve pas le destinataire' })[p.icmp.type];
  if (p.dhcp) return ({ discover: 'À tout le monde : y a-t-il un serveur DHCP ?', offer: `Je te propose l'adresse ${p.dhcp.yiaddr}`, request: `Je prends l'adresse ${p.dhcp.demande || p.dhcp.ciaddr}`, ack: `C'est noté : ${p.dhcp.yiaddr} est à toi`, nak: 'Refusé, recommence', release: 'Je rends mon adresse' })[p.dhcp.type];
  if (p.dns) return p.dns.reponse ? (p.dns.code ? `Ce nom n'existe pas : ${p.dns.nom}` : `${p.dns.nom} : ${(p.dns.reponses[0] || {}).val || 'pas de réponse'}`) : `Quelle est l'adresse de ${p.dns.nom} ?`;
  if (p.tls) return ({ client: `Discussion chiffrée avec ${p.tls.sni} ?`, serveur: 'D\'accord, voici mon certificat' })[p.tls.t] || 'Contenu chiffré';
  if (p.data != null) return String(p.data).split('\r\n')[0]; const f = p.tcp ? p.tcp.f : '';
  return ({ S: 'Bonjour, on peut discuter ? (SYN)', SA: 'Bonjour, je t\'écoute (SYN, ACK)', A: 'Bien reçu (ACK)', FA: 'J\'ai fini, au revoir (FIN)', RA: 'Refusé : rien n\'écoute ici (RST)' })[f] || 'TCP';
}
function capter(L, nom, p, recu) { const c = L.cap; if (L.muet || !c || !c.on || c.poste !== nom) return; if (c.trames.length >= 400) { c.plein = 1; return; } c.trames.push({ t: +(L.t - c.t0).toFixed(3), p: JSON.parse(JSON.stringify(p, (k, v) => (k === 'x' ? undefined : v))), r: recu ? 1 : 0 }); }
function envoyer(L, d, port, p) {
  if (!d.on) return; const k = lien(L, d.nom, port); if (d.nic) capter(L, d.nom, p, false); if (!k.ok) return;
  if (!p.no) p.no = ++L.no;
  if (L.tr && !L.muet && L.tr.pas.length < 160) L.tr.pas.push({ a: d.nom, b: k.d, k: nomPaquet(p), txt: dire(p), v: p.no + ':' + d.nom + ':' + Math.round(L.t * 100), dst: p.eth.dst === DIFF ? 1 : 0 });
  L.q.push({ t: L.t + k.ms, d: k.d, port: k.p, p, s: L.qs = (L.qs || 0) + 1 });
}
function derouler(L) {
  let garde = 0;
  while (L.q.length && garde++ < 4000) { let m = 0; for (let i = 1; i < L.q.length; i++) if (L.q[i].t < L.q[m].t || (L.q[i].t === L.q[m].t && L.q[i].s < L.q[m].s)) m = i; const e = L.q.splice(m, 1)[0]; L.t = Math.max(L.t, e.t); recevoir(L, L.D[e.d], e.port, e.p); if (!L.q.length) abandonner(L); }
  L.q = []; for (const d of Object.values(L.D)) delete d.vus;
}
// Plus rien ne circule : les paquets qui attendaient une réponse ARP sont perdus ; un routeur prévient l'expéditeur
function abandonner(L) {
  for (const d of Object.values(L.D)) { if (!d.att) continue; const A = d.att; delete d.att; for (const ip in A) for (const w of A[ip]) if (d.kind === 'routeur' && w.p.ip.src !== w.i.ip) erreurIcmp(L, d, w.p, 3, 1); else (d.perdus ||= []).push(ip); }
}

// ---------------------------------------------------------------- couche 2 : le switch apprend d'où viennent les adresses MAC, puis aiguille
function commuter(L, d, ports, table, port, p) {
  if (p.eth.src !== DIFF) table[p.eth.src] = port; const v = d.vus ||= {}; if (v[p.no]) return; v[p.no] = 1;
  const s = p.eth.dst !== DIFF && table[p.eth.dst]; if (s) { if (s !== port) envoyer(L, d, s, p); return; }
  for (const q of ports) if (q !== port) envoyer(L, d, q, p);
}
function recevoir(L, d, port, p) {
  if (!d.on) return;
  if (d.kind === 'switch') { commuter(L, d, d.ports, d.table, port, p); return; }
  if (d.kind === 'routeur') {
    const n = Object.keys(d.ifs).find(k => d.ifs[k].ports.includes(port)), i = d.ifs[n]; const pourMoi = p.eth.dst === i.mac;
    if (i.ports.length > 1 && !pourMoi) commuter(L, d, i.ports, d.table, port, p); else if (i.ports.length > 1) d.table[p.eth.src] = port;
    if (pourMoi || p.eth.dst === DIFF) pile(L, d, Object.assign({ n }, i), p); return;
  }
  capter(L, d.nom, p, true); if (!d.nic.on || (p.eth.dst !== d.nic.mac && p.eth.dst !== DIFF)) return;
  pile(L, d, interfaces(d)[0], p);
}

// ---------------------------------------------------------------- couche 3 : adresses IP, ARP, routage
function conf(d) {
  const n = d.nic; if (!n) return null; const b = n.mode === 'dhcp' ? n.bail : null;
  const r = n.mode === 'manuel' ? { ip: n.ip, masque: n.masque, gw: n.gw, source: 'manuel' } : b ? { ip: b.ip, masque: b.masque, gw: b.gw, source: 'dhcp', serveur: b.serveur, domaine: b.domaine } : n.apipa ? { ip: n.apipa, masque: '255.255.0.0', gw: '', source: 'apipa' } : { ip: '', masque: '', gw: '', source: 'aucune' };
  r.dns = n.dnsMode === 'manuel' ? n.dns.filter(Boolean) : b ? b.dns : []; r.len = r.masque ? masqueLen(r.masque) : 0; r.mac = n.mac; return r;
}
const interfaces = d => { if (d.ifs) return Object.entries(d.ifs).map(([n, i]) => Object.assign({ n }, i)); const c = conf(d); return [{ n: 'eth', ip: c.ip, len: c.len, mac: d.nic.mac, ports: ['eth'] }]; };
function route(d, dst) {
  const I = interfaces(d); const dir = I.find(i => i.ip && memeReseau(i.ip, dst, i.len)); if (dir) return { i: dir, nh: dst };
  const R = d.routes || (conf(d).gw ? [['0.0.0.0', 0, conf(d).gw]] : []); let best = null;
  for (const [n, l, via] of R) if (memeReseau(n, dst, l) && (!best || l > best[1])) best = [n, l, via]; if (!best) return null;
  const s = I.find(i => i.ip && memeReseau(i.ip, best[2], i.len)); return s ? { i: s, nh: best[2] } : null;
}
function sortir(L, d, i, p) { // trame prête : choisir le port physique de l'interface
  if (i.ports.length === 1) return envoyer(L, d, i.ports[0], p); const v = p.eth.dst !== DIFF && d.table[p.eth.dst]; if (v) return envoyer(L, d, v, p); for (const q of i.ports) envoyer(L, d, q, p);
}
function emettre(L, d, p, force) {
  const diff = p.ip.dst === '255.255.255.255'; const r = diff ? { i: force || interfaces(d)[0], nh: null } : route(d, p.ip.dst); if (!r) return 'sans-route';
  if (!diff && !r.i.ip) return 'sans-route'; if (!p.ip.src) p.ip.src = r.i.ip; if (!p.ip.ttl) p.ip.ttl = d.kind === 'pc' ? 128 : 64; if (p.ip.id == null) p.ip.id = 1 + ((++L.idip * 7) & 0xffff);
  const local = r.nh && memeReseau(r.nh, r.i.ip, r.i.len) && ip4(r.nh) === ((ip4(r.i.ip) | ~lenM(r.i.len)) >>> 0);
  const dst = diff || local ? DIFF : p.vers || (d.arp[r.nh] || {}).mac; delete p.vers;
  if (dst) { p.eth = { src: r.i.mac, dst }; delete p.no; sortir(L, d, r.i, p); return 'parti'; }
  const A = d.att ||= {}; if (A[r.nh]) { A[r.nh].push({ p, i: r.i }); return 'attente'; } A[r.nh] = [{ p, i: r.i }];
  sortir(L, d, r.i, { eth: { src: r.i.mac, dst: DIFF }, arp: { op: 1, smac: r.i.mac, sip: r.i.ip, tmac: ZERO, tip: r.nh } }); return 'attente';
}
function erreurIcmp(L, d, p, type, code) { if (p.icmp && p.icmp.type !== 8) return; const m = p.icmp || {}, t = p.udp || p.tcp; emettre(L, d, { ip: { dst: p.ip.src }, icmp: { type, code, origine: { src: p.ip.src, dst: p.ip.dst, id: t ? t.sport : m.id, seq: t ? t.dport : m.seq, pr: p.icmp ? 1 : p.udp ? 17 : 6, idip: p.ip.id } } }); }

function pile(L, d, i, p) {
  if (p.arp) {
    const a = p.arp; if (a.tip !== i.ip || !i.ip) return; d.arp[a.sip] = { mac: a.smac };
    if (a.op === 1) { sortir(L, d, i, { eth: { src: i.mac, dst: a.smac }, arp: { op: 2, smac: i.mac, sip: i.ip, tmac: a.smac, tip: a.sip } }); return; }
    const W = d.att && d.att[a.sip]; if (W) { delete d.att[a.sip]; W.forEach(w => { w.p.eth = { src: w.i.mac, dst: a.smac }; delete w.p.no; sortir(L, d, w.i, w.p); }); } return;
  }
  p = Object.assign({}, p, { ip: Object.assign({}, p.ip), eth: Object.assign({}, p.eth) }); if (p.icmp) p.icmp = JSON.parse(JSON.stringify(p.icmp)); if (p.udp) p.udp = Object.assign({}, p.udp); if (p.tcp) p.tcp = Object.assign({}, p.tcp);
  const moi = interfaces(d).some(x => x.ip === p.ip.dst), diff = p.ip.dst === '255.255.255.255' || p.eth.dst === DIFF;
  if (d.kind !== 'routeur') { if (moi || diff || (p.dhcp && p.udp.dport === 68)) local(L, d, i, p); return; }
  if (moi && d.nat && i.n === 'wan' && retourNat(L, d, p)) return;
  if (moi || diff) { local(L, d, i, p); return; }
  if (d.filtre && i.n === 'wan' && !(p.icmp || (p.tcp && [80, 443].includes(p.tcp.dport) && p.ip.dst === '203.0.113.10'))) { ev(L, 'filtre', { dst: p.ip.dst }); return; }
  if (p.ip.ttl <= 1) { erreurIcmp(L, d, p, 11, 0); return; } p.ip.ttl--;
  const r = route(d, p.ip.dst); if (!r) { erreurIcmp(L, d, p, 3, 0); return; } if (d.trou && d.trou === r.i.n) return;
  if (d.nat && i.n === 'lan' && r.i.n === 'wan') { const t = p.udp || p.tcp, pr = p.icmp ? 1 : p.udp ? 17 : 6; let ext = t ? t.sport : p.icmp.id; while (d.nat[pr + ':' + ext] && d.nat[pr + ':' + ext].ip !== p.ip.src) ext = ++d.natn; d.nat[pr + ':' + ext] = { ip: p.ip.src, id: t ? t.sport : p.icmp.id }; if (t) t.sport = ext; else p.icmp.id = ext; p.ip.src = r.i.ip; }
  emettre(L, d, p);
}
function retourNat(L, d, p) {
  const o = p.icmp && p.icmp.origine, pr = o ? o.pr : p.icmp ? 1 : p.udp ? 17 : 6, id = o ? o.id : p.icmp ? p.icmp.id : (p.udp || p.tcp).dport; const n = d.nat[pr + ':' + id]; if (!n) return false;
  if (o) { o.src = n.ip; o.id = n.id; } else if (p.icmp) p.icmp.id = n.id; else (p.udp || p.tcp).dport = n.id; p.ip.dst = n.ip; if (p.ip.ttl > 1) p.ip.ttl--; emettre(L, d, p); return true;
}

// ---------------------------------------------------------------- services : ce que fait un appareil d'un paquet qui lui est adressé
function local(L, d, i, p) {
  if (p.icmp) { if (p.icmp.type === 8) { if (!d.sourd) emettre(L, d, { ip: { dst: p.ip.src, src: p.ip.dst }, icmp: { type: 0, id: p.icmp.id, seq: p.icmp.seq }, data: p.data }); } else (d.boite ||= []).push(Object.assign({ recu: L.t }, p)); return; }
  if (p.dhcp && p.udp.dport === 67) { if (d.dhcp && d.dhcp.on && i.n === 'lan') serveurDhcp(L, d, i, p); return; }
  if (p.dns && p.udp.dport === 53) { serveurDns(L, d, p); return; }
  if (p.dns && d.enAttente && d.enAttente[p.udp.dport]) { const w = d.enAttente[p.udp.dport]; delete d.enAttente[p.udp.dport]; repondreDns(L, d, w, p.dns.reponses, p.dns.code); return; }
  if (p.tcp && !/^(SA|RA)$/.test(p.tcp.f) && !(d.boiteTcp && d.boiteTcp === p.tcp.dport)) { serveurTcp(L, d, p); return; }
  (d.boite ||= []).push(Object.assign({ recu: L.t }, p));
}
function journalBox(L, d, m) { if (L.muet || !d.journal) return; d.journal.unshift({ h: hms(L), m }); d.journal.length = Math.min(d.journal.length, 40); }
function serveurDhcp(L, d, i, p) {
  const S = d.dhcp, q = p.dhcp, m = q.mac, rep = (type, ip) => emettre(L, d, { ip: { src: i.ip, dst: ip }, vers: m, udp: { sport: 67, dport: 68 }, dhcp: { type, xid: q.xid, mac: m, yiaddr: ip, serveur: i.ip, duree: S.duree, masque: S.masque, passerelle: S.gw, dns: S.dns, domaine: S.domaine } }, i);
  if (q.type === 'release') { if (S.baux[m]) { delete S.baux[m]; journalBox(L, d, `DHCP : ${q.hote || m} a rendu son adresse`); } return; }
  const pris = ip => Object.entries(S.baux).some(([k, b]) => k !== m && b.ip === ip) || Object.entries(S.fixes).some(([k, b]) => k !== m && b.ip === ip) || ip === i.ip;
  const dans = ip => ip4(ip) >= ip4(S.de) && ip4(ip) <= ip4(S.a); let ip = S.fixes[m] ? S.fixes[m].ip : S.baux[m] ? S.baux[m].ip : null;
  if (!ip && q.demande && dans(q.demande) && !pris(q.demande)) ip = q.demande;
  if (!ip) for (let n = ip4(S.de); n <= ip4(S.a); n++) if (!pris(f4(n)) && !(d.arp[f4(n)] && d.arp[f4(n)].mac !== m)) { ip = f4(n); break; }
  if (q.type === 'discover') { if (ip) rep('offer', ip); else journalBox(L, d, 'DHCP : plus aucune adresse libre dans la plage'); return; }
  if (q.type === 'request') {
    if (q.serveur && q.serveur !== i.ip) return; const v = q.demande || q.ciaddr;
    if (v !== ip) { if (memeReseau(v, i.ip, i.len) || q.serveur) emettre(L, d, { ip: { src: i.ip, dst: '255.255.255.255' }, udp: { sport: 67, dport: 68 }, dhcp: { type: 'nak', xid: q.xid, mac: m, serveur: i.ip } }, i); return; }
    S.baux[m] = { ip, nom: q.hote || '', t: L.t }; journalBox(L, d, `DHCP : ${ip} attribuée à ${q.hote || m}`); rep('ack', ip);
  }
}
const nomsLocaux = d => { const S = d.dhcp, r = { 'box.home': d.ifs.lan.ip }; if (S) for (const b of [...Object.values(S.fixes), ...Object.values(S.baux)]) if (b.nom) r[b.nom.toLowerCase() + '.home'] = b.ip; return r; };
const ptr = ip => ip.split('.').reverse().join('.') + '.in-addr.arpa';
function chercher(noms, inverse, q) {
  if (q.type === 'PTR') { const ip = q.nom.replace('.in-addr.arpa', '').split('.').reverse().join('.'); const n = inverse[ip] || (Object.entries(noms).find(x => x[1] === ip && x[0] !== ip) || [])[0]; return n ? [{ type: 'PTR', val: n, ttl: 3600 }] : null; }
  const a = noms[q.nom.toLowerCase()]; return a ? [{ type: 'A', val: a, ttl: 300 }] : null;
}
function repondreDns(L, d, w, reponses, code) { emettre(L, d, { ip: { src: w.ip.dst, dst: w.ip.src }, udp: { sport: 53, dport: w.udp.sport }, dns: { id: w.dns.id, nom: w.dns.nom, type: w.dns.type, reponse: true, code: code || 0, reponses: reponses || [] } }); }
function serveurDns(L, d, p) {
  if (d.services && d.services[53]) { const r = chercher(ZONE, INVERSE, p.dns); repondreDns(L, d, p, r, r ? 0 : 3); return; }
  if (!d.relais) return; const loc = /\.home$/i.test(p.dns.nom) || (p.dns.type === 'PTR' && /\.168\.192\.in-addr\.arpa$/.test(p.dns.nom));
  if (loc) { const r = chercher(nomsLocaux(d), {}, p.dns); repondreDns(L, d, p, r, r ? 0 : 3); return; }
  const port = ++d.natn; d.enAttente[port] = p; emettre(L, d, { ip: { dst: d.relais }, udp: { sport: port, dport: 53 }, dns: { id: (p.dns.id * 31 + 7) & 0xffff, nom: p.dns.nom, type: p.dns.type } });
}

// ---------------------------------------------------------------- pages web (contenu court, transporté par de vraies trames)
const HTML = (titre, corps) => `<!doctype html><html lang="fr"><title>${titre}</title><h1>${titre}</h1>${corps}</html>`;
const PAGES = {
  'www.aurora-sport.fr': { '/': HTML('Aurora', '<p>Billetterie, boutique et actualités du club.</p>'), '/boutique': HTML('Boutique Aurora', '<p>Maillots et écharpes. Boutique éphémère ouverte du mardi au samedi.</p>') },
  'horaires.aurora-sport.fr': { '/': HTML('Horaires de la boutique', '<p>Du mardi au samedi, de 10 h à 19 h. Code du portillon : demander à Hugo.</p>') },
  'billetterie.aurora-sport.fr': { '/': HTML('Billetterie', '<p>Prochain match : samedi 19 septembre, 20 h.</p>') },
  'commande.textile-nord.example': { '/': HTML('Textile Nord', '<p>Espace de commande des revendeurs.</p>') },
  'IMP-BOUTIQUE': { '/': HTML('Imprimante de la boutique', '<p>État : prête. Papier : 80 %. Encre noire : 62 %.</p>') },
  'BOX-BOUT': { '/': HTML('Interface de la box', '<p>Ouvre l\'onglet « Box » pour la configurer.</p>') },
};
const LIBELLE = { 200: 'OK', 301: 'Moved Permanently', 404: 'Not Found', 503: 'Service Unavailable' };
function page(L, d, host, chemin, chiffre) {
  const nom = PAGES[d.nom] ? d.nom : d.nom === 'WEB01' && ip4(host) != null ? 'horaires.aurora-sport.fr' : host === 'aurora-sport.fr' ? 'www.aurora-sport.fr' : host, P = PAGES[nom], srv = d.nom === 'IMP-BOUTIQUE' ? 'imprimante' : d.nom === 'BOX-BOUT' ? 'box' : 'nginx';
  if (d.panneWeb) return { code: 503, srv, corps: HTML('503 Service Unavailable', '<p>Le service est momentanément indisponible.</p>') };
  if (d.services[443] && !chiffre && nom !== 'horaires.aurora-sport.fr') return { code: 301, srv, lieu: `https://${host}${chemin}`, corps: HTML('301 Moved Permanently', '') };
  const c = P && P[chemin.split('?')[0].replace(/(.)\/$/, '$1')]; return c ? { code: 200, srv, corps: c } : { code: 404, srv, corps: HTML('404 Not Found', '<p>Cette page n\'existe pas sur ce serveur.</p>') };
}
const enTetes = r => `HTTP/1.1 ${r.code} ${LIBELLE[r.code]}\r\nServer: ${r.srv}\r\nContent-Type: text/html; charset=utf-8\r\n${r.lieu ? `Location: ${r.lieu}\r\n` : ''}Content-Length: ${T.txtO(r.corps).length}\r\nConnection: close`;
function serveurTcp(L, d, p) {
  const t = p.tcp, ouvert = d.services && d.services[t.dport]; const rep = (f, o, avance) => emettre(L, d, Object.assign({ ip: { src: p.ip.dst, dst: p.ip.src }, tcp: { sport: t.dport, dport: t.sport, f, seq: t.ack || 0, ack: t.seq + avance } }, o));
  if (t.f === 'S') { if (!ouvert) { if (d.kind !== 'pc') rep('RA', {}, 1); return; } emettre(L, d, { ip: { src: p.ip.dst, dst: p.ip.src }, tcp: { sport: t.dport, dport: t.sport, f: 'SA', seq: hachage(t.sport + ':' + t.seq), ack: t.seq + 1 } }); return; }
  if (!ouvert || !/P|F/.test(t.f)) return; const n = p.tls ? T.encoder({ eth: { src: ZERO, dst: ZERO }, ip: { src: '0.0.0.0', dst: '0.0.0.0', ttl: 1 }, tcp: t, tls: p.tls }).length - 54 : T.txtO(p.data || '').length;
  if (/F/.test(t.f)) { rep('FA', {}, 1); return; } if (p.tls && p.tls.t === 'client') { rep('PA', { tls: { t: 'serveur', len: 1100 } }, n); return; }
  const q = p.x || p.data || '', m = /^(GET|HEAD) (\S+)[\s\S]*?Host: ([^\r\n]+)/i.exec(q); if (!m) return; const r = page(L, d, m[3], m[2], !!p.tls), plein = enTetes(r) + '\r\n\r\n' + (m[1] === 'HEAD' ? '' : r.corps);
  rep('PA', p.tls ? { tls: { t: 'app', len: T.txtO(plein).length + 17 }, x: plein } : { data: plein }, n);
}

// ================================================================ ce que fait un poste
const suivre = (L, titre) => { if (!L.muet) L.tr = { titre, pas: [] }; };
const pretD = (L, d) => { d.boite = []; d.perdus = []; };
function ping(L, nom, dst, o = {}) {
  const d = L.D[nom], c = conf(d); pretD(L, d); if (!lienDe(L, nom).ok || !c.ip) return { etat: 'defaillance' };
  if (dst === c.ip || /^127\./.test(dst)) return { etat: 'reponse', de: dst, ms: 0, ttl: 128 };
  const id = 1, seq = L.seq = (L.seq || 0) + 1, t = L.t, r = emettre(L, d, { ip: { dst, ttl: o.ttl || 128 }, icmp: { type: 8, id, seq }, data: 'abcdefghijklmnopqrstuvwabcdefghi' }); if (r === 'sans-route') return { etat: 'defaillance' };
  derouler(L); const m = d.boite.find(p => p.icmp && (p.icmp.type === 0 ? p.icmp.seq === seq : p.icmp.origine && p.icmp.origine.seq === seq));
  if (!m) { if (d.perdus.length) { L.t = t + 3000; return { etat: 'injoignable', de: c.ip }; } L.t = t + (o.attente || 4000); return { etat: 'delai' }; }
  const ms = m.recu - t; return m.icmp.type === 0 ? { etat: 'reponse', de: m.ip.src, ms, ttl: m.ip.ttl } : m.icmp.type === 11 ? { etat: 'ttl', de: m.ip.src, ms } : { etat: 'injoignable', de: m.ip.src, ms };
}
function tracer(L, nom, dst, max = 30) {
  const sauts = []; let vides = 0;
  for (let ttl = 1; ttl <= max; ttl++) {
    const S = { n: ttl, ms: [], de: null, fin: false, injoignable: false }; const tr = L.tr;
    for (let k = 0; k < 3; k++) { if (k || vides > 1) L.tr = null; const r = ping(L, nom, dst, { ttl }); L.tr = tr; if (r.etat === 'defaillance') return { sauts, err: 'defaillance' }; S.ms.push(r.etat === 'delai' ? null : r.ms); if (r.de) S.de = r.de; if (r.etat === 'reponse') S.fin = true; if (r.etat === 'injoignable') { S.injoignable = true; break; } }
    vides = S.de ? 0 : vides + 1; sauts.push(S); if (S.fin || S.injoignable) break;
  }
  return { sauts, ok: sauts.length > 0 && sauts[sauts.length - 1].fin };
}
// Client DHCP : renouvellement auprès du serveur connu, sinon recherche complète (quatre messages)
function bail(L, d, o = {}) {
  const n = d.nic; if (n.mode !== 'dhcp') return { err: 'manuel' }; if (!lienDe(L, d.nom).ok) return { err: 'media' };
  const xid = Math.floor(rnd(L) * 0xffffffff) >>> 0, base = { xid, mac: n.mac, hote: d.anonyme ? '' : d.nom }; pretD(L, d); const recu = t => (d.boite || []).filter(p => p.dhcp && p.dhcp.xid === xid && p.dhcp.type === t);
  const poser = a => { const q = a.dhcp; n.bail = { ip: q.yiaddr, masque: q.masque, gw: q.passerelle, dns: q.dns, domaine: q.domaine, serveur: q.serveur, duree: q.duree, t: L.t }; n.apipa = null; d.arp = {}; ev(L, 'bail', { d: d.nom, ip: q.yiaddr, serveur: q.serveur }); return { ok: true, bail: n.bail }; };
  if (n.bail && !o.complet) { emettre(L, d, { ip: { dst: n.bail.serveur }, udp: { sport: 68, dport: 67 }, dhcp: Object.assign({ type: 'request', ciaddr: n.bail.ip }, base) }); derouler(L); const a = recu('ack')[0]; if (a) return poser(a); }
  const diff = q => { emettre(L, d, { ip: { src: '0.0.0.0', dst: '255.255.255.255' }, udp: { sport: 68, dport: 67 }, dhcp: Object.assign(q, base) }); derouler(L); };
  const avant = n.bail && n.bail.ip || n.dernier; let off = []; for (let k = 0; k < 3 && !off.length; k++) { if (k) L.t += 4000; diff({ type: 'discover', demande: avant }); off = recu('offer'); }
  ev(L, 'offres', { d: d.nom, serveurs: [...new Set(off.map(p => p.dhcp.serveur))], capture: !!(L.cap && L.cap.on && L.cap.poste === d.nom) });
  if (off.length) { const f = off[0].dhcp; n.dernier = f.yiaddr; diff({ type: 'request', demande: f.yiaddr, serveur: f.serveur }); const a = recu('ack')[0]; if (a) { const r = poser(a); r.offres = off.length; return r; } }
  n.bail = null; n.apipa = '169.254.' + (1 + hachage(n.mac) % 253) + '.' + (1 + (hachage(n.mac) >>> 9) % 253); d.arp = {}; ev(L, 'apipa', { d: d.nom }); return { err: 'delai' };
}
function rendre(L, d) {
  const n = d.nic; if (n.mode !== 'dhcp') return { err: 'manuel' }; if (!lienDe(L, d.nom).ok) return { err: 'media' }; if (!n.bail && !n.apipa) return { err: 'rien' };
  if (n.bail) { emettre(L, d, { ip: { dst: n.bail.serveur }, udp: { sport: 68, dport: 67 }, dhcp: { type: 'release', xid: Math.floor(rnd(L) * 0xffffffff) >>> 0, mac: n.mac, ciaddr: n.bail.ip, hote: d.nom, serveur: n.bail.serveur } }); derouler(L); n.dernier = n.bail.ip; }
  n.bail = null; n.apipa = null; d.arp = {}; ev(L, 'release', { d: d.nom }); return { ok: true };
}
function demanderDns(L, d, srv, nom, type) {
  const id = Math.floor(rnd(L) * 65535), port = 50000 + Math.floor(rnd(L) * 14000), t = L.t; pretD(L, d);
  if (!lienDe(L, d.nom).ok || emettre(L, d, { ip: { dst: srv }, udp: { sport: port, dport: 53 }, dns: { id, nom, type } }) === 'sans-route') return { err: 'reseau' };
  derouler(L); const m = d.boite.find(p => p.dns && p.dns.id === id); if (!m) { L.t = t + 2000; return { err: 'delai' }; } if (m.dns.code) return { err: m.dns.code === 3 ? 'inconnu' : 'panne' };
  return { rep: m.dns.reponses };
}
// Résolution d'un nom comme le fait Windows : adresse déjà écrite, mémoire du poste, puis serveurs DNS
function resoudre(L, nomPoste, nom, o = {}) {
  const d = L.D[nomPoste], c = conf(d); nom = String(nom).trim().replace(/\.$/, '').toLowerCase(); if (ip4(nom) != null) return { ip: nom };
  if (nom === 'localhost' || nom === d.nom.toLowerCase()) return { ip: nom === 'localhost' ? '127.0.0.1' : c.ip };
  const q = nom.includes('.') ? nom : nom + '.' + (c.domaine || 'home'); const m = d.cdns[q]; if (m && !o.direct) return m.err ? { err: m.err, nom: q } : { ip: m.ip, nom: q, memoire: true };
  const S = o.serveur ? [o.serveur] : c.dns; if (!S.length) return { err: 'sans-dns', nom: q }; let r = { err: 'delai' }; for (const s of S) { r = demanderDns(L, d, s, q, 'A'); if (r.rep || r.err === 'inconnu') break; }
  ev(L, 'dns', { d: d.nom, nom: q, ip: r.rep ? r.rep[0].val : null, err: r.err || null, serveur: S[0] });
  if (r.rep) { if (!o.direct) d.cdns[q] = { ip: r.rep[0].val, ttl: r.rep[0].ttl }; return { ip: r.rep[0].val, nom: q }; } return { err: r.err, nom: q };
}
function inverse(L, nomPoste, ip, srv) { const d = L.D[nomPoste], S = srv || conf(d).dns[0]; if (!S) return null; const r = demanderDns(L, d, S, ptr(ip), 'PTR'); return r.rep ? r.rep[0].val : null; }

function echangeTcp(L, d, ip, port, chiffre, host, requete) {
  const sport = 49152 + Math.floor(rnd(L) * 16000); let seq = hachage(sport + ip) >>> 1, ack = 0; const t = L.t; pretD(L, d); d.boiteTcp = sport;
  const env = (f, x = {}) => emettre(L, d, Object.assign({ ip: { dst: ip }, tcp: { sport, dport: port, f, seq, ack } }, x)); const fin = r => { delete d.boiteTcp; return r; };
  const prendre = f => { const m = (d.boite || []).filter(p => p.tcp && p.tcp.dport === sport && f(p)).pop(); return m; };
  if (!lienDe(L, d.nom).ok || env('S') === 'sans-route') return fin({ err: 'reseau' }); derouler(L); const sa = prendre(p => /^(SA|RA)$/.test(p.tcp.f));
  if (!sa) { L.t = t + 21000; return fin({ err: 'delai' }); } if (sa.tcp.f === 'RA') return fin({ err: 'refus' }); seq++; ack = sa.tcp.seq + 1; env('A'); derouler(L);
  const taille = x => T.encoder({ eth: { src: ZERO, dst: ZERO }, ip: { src: '0.0.0.0', dst: '0.0.0.0', ttl: 1 }, tcp: { sport, dport: port, seq: 0, f: 'A' }, tls: x.tls, data: x.data }).length - 54;
  const parler = x => { d.boite = []; env('PA', x); seq += taille(x); derouler(L); const m = prendre(p => /P/.test(p.tcp.f)); if (m) { const n = T.encoder(Object.assign({}, m, { ip: Object.assign({ ttl: 1 }, m.ip) })).length - 54; ack = m.tcp.seq + n; env('A'); derouler(L); } return m; };
  if (chiffre && !parler({ tls: { t: 'client', sni: host } })) return fin({ err: 'delai' }); const m = parler(chiffre ? { tls: { t: 'app', len: requete.length + 17 }, x: requete } : { data: requete }); if (!m) return fin({ err: 'delai' });
  env('FA'); derouler(L); seq++; ack++; env('A'); derouler(L); return fin({ texte: chiffre ? m.x : m.data, ms: L.t - t });
}
function visiter(L, nomPoste, adresse, o = {}) {
  const u = /^(?:(https?):\/\/)?([^\/:\s]+)(?::(\d+))?(\/\S*)?$/i.exec(String(adresse).trim()); if (!u) return { err: 'adresse', url: adresse }; const d = L.D[nomPoste]; const proto = (u[1] || o.defaut || 'http').toLowerCase(), host = u[2].toLowerCase(), port = +(u[3] || (proto === 'https' ? 443 : 80)), chemin = u[4] || '/', url = `${proto}://${host}${u[3] ? ':' + u[3] : ''}${chemin}`;
  const r = resoudre(L, nomPoste, host); if (!r.ip) { ev(L, 'web', { d: nomPoste, url, host, err: 'dns-' + r.err }); return { err: 'dns-' + r.err, url, host }; }
  const e = echangeTcp(L, d, r.ip, port, proto === 'https', host, `${o.tete ? 'HEAD' : 'GET'} ${chemin} HTTP/1.1\r\nHost: ${host}\r\nUser-Agent: ${o.agent || 'Navigateur'}\r\nAccept: */*\r\n\r\n`); if (e.err) { ev(L, 'web', { d: nomPoste, url, host, err: e.err, ip: r.ip }); return { err: e.err, url, host, ip: r.ip }; }
  const [tete, corps] = e.texte.split('\r\n\r\n'), code = +/^HTTP\/1\.1 (\d+)/.exec(tete)[1], lieu = (/Location: (\S+)/i.exec(tete) || [])[1];
  ev(L, 'web', { d: nomPoste, url, host, chemin, code, ip: r.ip, proto }); if (lieu && o.suivre !== false) { const n = visiter(L, nomPoste, lieu, o); n.depuis = url; return n; }
  return { url, host, ip: r.ip, code, tete, corps, lieu, proto, ms: e.ms };
}

// ---------------------------------------------------------------- réglages d'une carte réseau
function reglerIp(L, nom, r) {
  const d = L.D[nom], n = d.nic; if (r.mode === 'dhcp') { const deja = n.mode === 'dhcp'; n.mode = 'dhcp'; n.ip = n.masque = n.gw = ''; ev(L, 'regler', { d: nom, mode: 'dhcp' }); if (!deja) { n.bail = null; n.apipa = null; d.arp = {}; bail(L, d, {}); } return { ok: true, deja }; }
  if (ip4(r.ip) == null) return { err: 'ip' }; const l = masqueLen(r.masque); if (!l) return { err: 'masque' }; if (r.gw && ip4(r.gw) == null) return { err: 'passerelle' };
  Object.assign(n, { mode: 'manuel', ip: r.ip, masque: r.masque, gw: r.gw || '', bail: null, apipa: null }); if (n.dnsMode === 'dhcp') { n.dnsMode = 'manuel'; n.dns = []; } d.arp = {}; ev(L, 'regler', { d: nom, mode: 'manuel', ip: r.ip }); return { ok: true };
}
function reglerDns(L, nom, r) { const n = L.D[nom].nic; if (r.mode === 'dhcp') { n.dnsMode = 'dhcp'; n.dns = []; ev(L, 'regler-dns', { d: nom, mode: 'dhcp' }); return { ok: true }; } const S = (r.dns || []).filter(Boolean); if (!S.length || S.some(x => ip4(x) == null)) return { err: 'dns' }; n.dnsMode = 'manuel'; n.dns = S; ev(L, 'regler-dns', { d: nom, mode: 'manuel', dns: S }); return { ok: true }; }

// Un petit boîtier Wi-Fi personnel branché sur le switch : il distribue ses propres adresses et ne mène nulle part
function boitierPirate(L, port) {
  L.D['BOITIER-WIFI'] = Object.assign(routeur('Boîtier Wi-Fi personnel', 'Sous le comptoir', { lan: itf('192.168.0.1', 24, '50-c7-bf-33-44-10', ['LAN1', 'LAN2']) }, [], { relais: '192.168.0.254', enAttente: {}, natn: 40000, services: { 80: 'http' }, dhcp: { on: true, de: '192.168.0.100', a: '192.168.0.199', masque: '255.255.255.0', gw: '192.168.0.1', dns: ['192.168.0.1'], duree: 7200, domaine: 'wifi.perso', fixes: {}, baux: {} } }), { nom: 'BOITIER-WIFI' });
  L.C.push({ id: 'c' + (++L.k), type: 'cat5e', a: { d: 'SW-BOUT', p: String(port) }, b: { d: 'BOITIER-WIFI', p: 'LAN1' }, bon: true, ms: 0.05 });
}

// ================================================================ capture, compte rendu, essais silencieux
const capture = { demarrer(L, poste) { L.cap = { on: true, poste, trames: [], t0: L.t }; ev(L, 'capture', { d: poste }); }, arreter(L) { if (L.cap) L.cap.on = false; }, vider(L) { if (L.cap) { L.cap.trames = []; L.cap.t0 = L.t; L.cap.plein = 0; } } };
let memo = { l: null, n: -1, r: [] };
function trames(L) { const c = L.cap; if (!c) return []; if (memo.l !== c.trames || memo.n !== c.trames.length) memo = { l: c.trames, n: c.trames.length, r: T.analyser(c.trames.map(x => { const o = T.encoder(x.p); while (x.r && o.length < 60) o.push(0); return { t: x.t / 1000, o }; })) }; return memo.r; }
const CR = { fait: /^\s*(?:ce que j'ai )?fait\s*:\s*(.+)$/im, pourquoi: /^\s*pourquoi\s*:\s*(.+)$/im, verifie: /^\s*v[ée]rifi[ée]e?\s*:\s*(.+)$/im };
function lireCr(L) { const s = Object.values(L.D).filter(d => d.kind === 'pc').map(d => d.fichiers['compte-rendu.txt'] || '').join('\n'), r = {}; for (const k in CR) { const m = CR[k].exec(s); r[k] = m ? m[1].trim() : ''; } r.ok = ['fait', 'pourquoi', 'verifie'].every(k => r[k].length >= 12); return r; }
function ecrireCr(L, r) { const p = L.D[L.postes[0]]; p.fichiers['compte-rendu.txt'] = `Fait : ${r.fait || ''}\nPourquoi : ${r.pourquoi || ''}\nVérifié : ${r.verifie || ''}\n`; ev(L, 'cr', {}); }
// Essai sur une copie du monde : les objectifs peuvent tester le réseau sans rien changer
function essai(L, f) { const M = { D: JSON.parse(JSON.stringify(L.D)), C: JSON.parse(JSON.stringify(L.C)), k: L.k, ev: [], q: [], t: L.t, no: L.no, idip: L.idip, g: L.g, seq: L.seq, muet: true, postes: L.postes }; return f(M); }
const api = {
  conf: (L, n) => conf(L.D[n]), lien: lienDe, vu, cr: L => lireCr(L).ok, trames,
  joint: (L, n, ip) => essai(L, M => ping(M, n, ip).etat === 'reponse'),
  site: (L, n, url) => essai(L, M => visiter(M, n, url).code === 200),
  bailDe: (L, n, srv = '192.168.1.1') => { const c = conf(L.D[n]); return c.source === 'dhcp' && c.serveur === srv && lienDe(L, n).ok; },
  fichier: (L, nom) => Object.values(L.D).filter(d => d.kind === 'pc').map(d => d.fichiers[nom.toLowerCase()]).filter(x => x != null).join('\n'),
};

// ================================================================ vie d'une mission
function createLab(spec) {
  const M = monde(); const L = { v: 1, D: M.D, C: M.C, k: M.k, ev: [], q: [], t: 0, no: 0, idip: 40, g: 20260914 + (spec.n || 0) * 97, seq: 0, tr: null, cap: null, ui: {}, R: {}, postes: Object.keys(spec.routers || {}).length ? Object.keys(spec.routers) : ['PC-GERANTE'], spec, muet: true };
  reveiller(L); if (spec.prep) spec.prep(L, X);
  L.ev = []; L.tr = null; L.t = 0; L.muet = false; L.D['BOX-BOUT'].journal = []; for (const d of Object.values(L.D)) { if (d.nic && d.nic.bail) d.nic.bail.t = -900000; if (d.dhcp) for (const b of Object.values(d.dhcp.baux)) b.t = -900000; if (!(spec.garde || []).includes(d.nom)) { if (d.kind === 'pc') d.cdns = {}; d.arp = {}; } }
  return L;
}
function snapshot(L) { const { v, D, C, k, ev: e, t, no, idip, g, seq, tr, cap, ui, postes } = L; return JSON.stringify({ v, D, C, k, ev: e, t, no, idip, g, seq, tr, cap, ui, postes }); }
function restore(spec, s) { const o = typeof s === 'string' ? JSON.parse(s) : JSON.parse(JSON.stringify(s)); if (!o || o.v !== 1) throw new Error('état incompatible'); return Object.assign(o, { q: [], R: {}, spec, muet: false }); }

Object.assign(X, { ip4, f4, masqueLen, memeReseau, estPrive, normMac, deux, heure, hms, dateLongue, ev, vu, rnd, CABLES, DIFF, ZONE, PAIRE, cableA, autre, lien, lienDe, accepte, brancher, debrancher, nouveauCable, jeter, tester, alimenter, reveiller, conf, ping, tracer, bail, rendre, resoudre, demanderDns, inverse, visiter, reglerIp, reglerDns, suivre, capture, tramesDe: trames, lireCr, ecrireCr, essai, api, createLab, snapshot, restore, nomsLocaux, hachage, derouler, emettre, boitierPirate });
})(typeof window !== 'undefined' ? window : globalThis);
