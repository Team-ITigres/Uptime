/* Uptime — bibliothèque de trames : fabrique, décode et filtre de vraies trames Ethernet (sans DOM).
   Premier usage : cours « Le réseau, de zéro ». Prévue pour être copiée telle quelle dans un autre cours :
   ne changer que ESPACE (l'espace de noms du cours) ici et dans console-trames.js, course-trames.css.
   Ajouts de ce cours : paquet dans un paquet (GRE), ESP, IKEv2 et WireGuard, à la fin de la partie « décodage ».

   T.encoder(paquet)            → tableau d'octets, sommes de contrôle comprises
   T.analyser([{ t, o }])       → [{ n, t, o, len, couches, proto, src, dst, info, champs }] (t en secondes, o = octets)
   T.filtrer(expression)        → { ok, test(trame) } ou { ok: false, err }  (sous-ensemble des filtres d'affichage)
   T.conversation(trames, n)    → { titre, trames, texte } : « suivre le flux » de la trame n° n
   T.dissecteur('udp'|'tcp', port, fn) : ajoute un protocole ; fn(D, off, fin) lit D.o et appelle D.couche(...)

   paquet = { eth: { src, dst }, arp | ip: { src, dst, ttl, id }, icmp | udp | tcp, dhcp | dns | tls | data } */
(function (G) {
'use strict';
const ESPACE = 'BVP';
const X = G[ESPACE] = G[ESPACE] || {};
const T = X.trames = {};

// ================================================================ octets
const u16 = n => [n >>> 8 & 255, n & 255];
const u32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
const macO = m => String(m).split(/[-:]/).map(x => parseInt(x, 16) & 255);
const ipO = s => String(s).split('.').map(Number);
const txtO = s => Array.from(unescape(encodeURIComponent(String(s))), c => c.charCodeAt(0));
const octets = d => d == null ? [] : Array.isArray(d) ? d : txtO(d);
const lis16 = (o, i) => (o[i] << 8) + o[i + 1];
const lis32 = (o, i) => ((o[i] << 24) >>> 0) + (o[i + 1] << 16) + (o[i + 2] << 8) + o[i + 3];
const hex = (n, l) => n.toString(16).padStart(l, '0');
const macT = (o, i) => o.slice(i, i + 6).map(x => hex(x, 2)).join(':');
const ipT = (o, i) => o.slice(i, i + 4).join('.');
const texte = (o, a, b) => { const s = String.fromCharCode(...o.slice(a, b)); try { return decodeURIComponent(escape(s)); } catch (e) { return s; } };
function somme(o) { let s = 0; for (let i = 0; i < o.length; i += 2) s += (o[i] << 8) + (o[i + 1] || 0); while (s > 65535) s = (s & 65535) + (s >>> 16); return ~s & 65535; }
const poser16 = (o, i, v) => { o[i] = v >>> 8; o[i + 1] = v & 255; return o; };
Object.assign(T, { hex, u16, u32, macO, ipO, txtO, lis16, lis32, somme });

// ================================================================ fabrication
const DHCP_T = { discover: 1, offer: 2, request: 3, decline: 4, ack: 5, nak: 6, release: 7, inform: 8 };
const DHCP_N = ['', 'Discover', 'Offer', 'Request', 'Decline', 'ACK', 'NAK', 'Release', 'Inform'];
const DNS_T = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28 };
const DNS_N = Object.fromEntries(Object.entries(DNS_T).map(([k, v]) => [v, k]));
const nomO = n => [...String(n).split('.').filter(Boolean).flatMap(p => [p.length, ...txtO(p)]), 0];

function dhcpO(d) {
  const op = (c, v) => [c, v.length, ...v]; const zero = n => Array(n).fill(0);
  const o = [d.type === 'offer' || d.type === 'ack' || d.type === 'nak' ? 2 : 1, 1, 6, 0, ...u32(d.xid), 0, 0, ...u16(d.diffusion ? 0x8000 : 0),
    ...ipO(d.ciaddr || '0.0.0.0'), ...ipO(d.yiaddr || '0.0.0.0'), 0, 0, 0, 0, 0, 0, 0, 0, ...macO(d.mac), ...zero(10), ...zero(192), 0x63, 0x82, 0x53, 0x63,
    ...op(53, [DHCP_T[d.type]])];
  if (d.demande) o.push(...op(50, ipO(d.demande)));
  if (d.serveur) o.push(...op(54, ipO(d.serveur)));
  if (d.duree) o.push(...op(51, u32(d.duree)));
  if (d.masque) o.push(...op(1, ipO(d.masque)));
  if (d.passerelle) o.push(...op(3, ipO(d.passerelle)));
  if (d.dns && d.dns.length) o.push(...op(6, d.dns.flatMap(ipO)));
  if (d.domaine) o.push(...op(15, txtO(d.domaine)));
  if (d.hote) o.push(...op(12, txtO(d.hote)));
  o.push(255); while (o.length < 300) o.push(0);
  return o;
}
function dnsO(d) {
  const q = [...nomO(d.nom), ...u16(DNS_T[d.type || 'A']), 0, 1]; const an = d.reponses || [];
  const o = [...u16(d.id), ...u16(d.reponse ? 0x8180 | (d.code || 0) : 0x0100), 0, 1, ...u16(an.length), 0, 0, 0, 0, ...q];
  for (const r of an) { const v = r.type === 'A' ? ipO(r.val) : r.type === 'CNAME' || r.type === 'PTR' || r.type === 'NS' ? nomO(r.val) : txtO(r.val); o.push(0xc0, 12, ...u16(DNS_T[r.type]), 0, 1, ...u32(r.ttl || 300), ...u16(v.length), ...v); }
  return o;
}
function tlsO(d, graine) {
  let g = graine >>> 0; const alea = n => Array.from({ length: n }, () => { g = (Math.imul(g, 1103515245) + 12345) >>> 0; return g >>> 16 & 255; });
  const rec = (t, corps) => [t, 3, 3, ...u16(corps.length), ...corps];
  const poignee = (t, c) => rec(22, [t, 0, ...u16(c.length), ...c]);
  if (d.t === 'app') return rec(23, alea(d.len || 64));
  if (d.t === 'client') { const n = txtO(d.sni), sni = [0, 0, ...u16(n.length + 5), ...u16(n.length + 3), 0, ...u16(n.length), ...n], ver = [0, 43, 0, 3, 2, 3, 4], ext = [...sni, ...ver]; return poignee(1, [3, 3, ...alea(32), 0, 0, 6, 0x13, 1, 0x13, 2, 0x13, 3, 1, 0, ...u16(ext.length), ...ext]); }
  const ext = [0, 43, 0, 2, 3, 4]; return [...poignee(2, [3, 3, ...alea(32), 0, 0x13, 2, 0, ...u16(ext.length), ...ext]), ...rec(23, alea(d.len || 900))];
}
function charge(p) {
  if (p.dhcp) return dhcpO(p.dhcp); if (p.dns) return dnsO(p.dns);
  if (p.tls) return tlsO(p.tls, (p.tcp ? p.tcp.sport : 1) * 7919 + (p.tls.len || 1)); return octets(p.data);
}
T.encoder = p => {
  const eth = t => [...macO(p.eth.dst), ...macO(p.eth.src), ...u16(t)];
  if (p.arp) { const a = p.arp; return [...eth(0x0806), 0, 1, 8, 0, 6, 4, ...u16(a.op), ...macO(a.smac), ...ipO(a.sip), ...macO(a.tmac), ...ipO(a.tip)]; }
  const i = p.ip, pseudo = (pr, n) => [...ipO(i.src), ...ipO(i.dst), 0, pr, ...u16(n)];
  let pr = 0, c = [];
  if (p.icmp) {
    const m = p.icmp; pr = 1;
    if (m.origine) { const g = m.origine, h = [0x45, 0, ...u16(60), ...u16(g.idip || 0), 0, 0, 1, 1, 0, 0, ...ipO(g.src), ...ipO(g.dst)]; poser16(h, 10, somme(h)); c = [m.type, m.code || 0, 0, 0, 0, 0, 0, 0, ...h, 8, 0, 0, 0, ...u16(g.id), ...u16(g.seq)]; } else c = [m.type, m.code || 0, 0, 0, ...u16(m.id), ...u16(m.seq), ...octets(p.data)];
    poser16(c, 2, somme(c));
  } else if (p.udp) { const d = charge(p); pr = 17; c = [...u16(p.udp.sport), ...u16(p.udp.dport), ...u16(8 + d.length), 0, 0, ...d]; poser16(c, 6, somme([...pseudo(17, c.length), ...c]) || 65535); } else if (p.tcp) {
    const t = p.tcp, d = charge(p), f = [...(t.f || '')].reduce((a, k) => a | ({ F: 1, S: 2, R: 4, P: 8, A: 16 })[k], 0), op = /S/.test(t.f || '') ? [2, 4, 5, 0xb4] : [];
    pr = 6; c = [...u16(t.sport), ...u16(t.dport), ...u32(t.seq), ...u32(t.ack || 0), (20 + op.length) / 4 << 4, f, ...u16(t.win || 64240), 0, 0, 0, 0, ...op, ...d]; poser16(c, 16, somme([...pseudo(6, c.length), ...c]));
  } else { pr = i.proto || 0; c = octets(p.data); }
  const h = [0x45, 0, ...u16(20 + c.length), ...u16(i.id || 0), i.df ? 0x40 : 0, 0, i.ttl, pr, 0, 0, ...ipO(i.src), ...ipO(i.dst)];
  return [...eth(0x0800), ...poser16(h, 10, somme(h)), ...c];
};

// ================================================================ décodage : chaque protocole lit les octets et décrit ses champs
const DISS = { udp: {}, tcp: {} };
T.dissecteur = (transport, port, fn) => { DISS[transport][port] = fn; };
class Decodeur {
  constructor(o, ctx) { this.o = o; this.ctx = ctx; this.couches = []; this.f = {}; this.proto = 'Ethernet'; this.info = ''; }
  // Nouvelle couche. Un champ = [libellé affiché, position, longueur, nom de filtre, valeur de filtre, aide en français]
  couche(id, nom, off, len, champs, aide) {
    this.f[id] = [true]; const c = { id, nom, off, len, aide: aide || '', champs: champs.map(([t, p, n, k, v, a]) => { if (k) (this.f[k] ||= []).push(v); return { t, off: p, len: n, k: k || '', v, aide: a || '' }; }) };
    this.couches.push(c); return c;
  }
}
const AIDE = {
  eth: 'L\'enveloppe locale : elle ne sert qu\'à aller jusqu\'au prochain appareil du même réseau. Un routeur la remplace.',
  ip: 'L\'enveloppe du voyage : l\'adresse IP de départ et celle d\'arrivée. Un routeur la lit pour choisir la route.',
  arp: 'La question « qui a cette adresse IP ? », ou sa réponse. Elle ne sort jamais du réseau local.',
  icmp: 'Les messages de service du réseau : l\'aller et le retour d\'un ping, ou « je n\'ai pas pu livrer ».',
  udp: 'Un envoi simple : on expédie sans accusé de réception. Parfait pour une question courte.',
  tcp: 'Un envoi suivi : on se salue, on numérote, on confirme la réception, et on renvoie ce qui s\'est perdu.',
  dhcp: 'La distribution des adresses : demande du poste, offre et confirmation du serveur.',
  dns: 'L\'annuaire : un nom part, une adresse IP revient.',
  http: 'La conversation du web, écrite en clair : n\'importe qui sur le chemin peut la lire.',
  tls: 'La couche de chiffrement de HTTPS. Le nom du site demandé reste visible, le contenu non.',
  data: 'Le contenu transporté.',
};
T.AIDE = AIDE;
const ETH_T = { 0x0800: 'IPv4', 0x0806: 'ARP', 0x86dd: 'IPv6' }, IP_P = { 1: 'ICMP', 6: 'TCP', 17: 'UDP' };

function dEth(D) {
  const o = D.o, t = lis16(o, 12), dst = macT(o, 0), src = macT(o, 6), dif = dst === 'ff:ff:ff:ff:ff:ff';
  D.src = src; D.dst = dif ? 'Broadcast' : dst;
  D.couche('eth', `Ethernet II, Src: ${src}, Dst: ${dif ? 'Broadcast (' + dst + ')' : dst}`, 0, 14, [
    [`Destination: ${dst}`, 0, 6, 'eth.dst', dst, dif ? 'ff:ff:ff:ff:ff:ff : la diffusion. Tous les appareils du réseau local reçoivent cette trame.' : 'L\'adresse MAC de l\'appareil qui doit recevoir la trame sur ce réseau local.'],
    [`Source: ${src}`, 6, 6, 'eth.src', src, 'L\'adresse MAC de l\'appareil qui vient d\'émettre la trame. C\'est elle que le switch retient.'],
    [`Type: ${ETH_T[t] || 'inconnu'} (0x${hex(t, 4)})`, 12, 2, 'eth.type', t, 'Ce que contient l\'enveloppe : 0x0800 pour un paquet IP, 0x0806 pour une question ARP.'],
  ], AIDE.eth);
  D.f['eth.addr'] = [dst, src]; D.proto = 'Ethernet';
  if (t === 0x0806) dArp(D); else if (t === 0x0800) dIp(D);
}
function reste(D, fin) { if (fin < D.o.length) { const e = D.couches[0]; e.champs.push({ t: `Padding: ${D.o.length - fin} octets à zéro`, off: fin, len: D.o.length - fin, k: '', aide: 'Du remplissage : une trame Ethernet ne peut pas faire moins de 60 octets.' }); } }
function dArp(D) {
  const o = D.o, op = lis16(o, 20), sm = macT(o, 22), si = ipT(o, 28), tm = macT(o, 32), ti = ipT(o, 38);
  D.proto = 'ARP'; D.info = op === 1 ? `Who has ${ti}? Tell ${si}` : `${si} is at ${sm}`;
  D.couche('arp', `Address Resolution Protocol (${op === 1 ? 'request' : 'reply'})`, 14, 28, [
    [`Opcode: ${op === 1 ? 'request (1)' : 'reply (2)'}`, 20, 2, 'arp.opcode', op, op === 1 ? 'Une question, posée à tout le monde.' : 'Une réponse, envoyée seulement à celui qui a demandé.'],
    [`Sender MAC address: ${sm}`, 22, 6, 'arp.src.hw_mac', sm, op === 1 ? 'La carte réseau qui pose la question.' : 'L\'information recherchée : voici mon adresse MAC.'],
    [`Sender IP address: ${si}`, 28, 4, 'arp.src.proto_ipv4', si, 'L\'adresse IP de celui qui parle.'],
    [`Target MAC address: ${tm}`, 32, 6, 'arp.dst.hw_mac', tm, op === 1 ? 'Des zéros : c\'est justement ce qu\'on cherche.' : 'La carte réseau de celui qui avait demandé.'],
    [`Target IP address: ${ti}`, 38, 4, 'arp.dst.proto_ipv4', ti, op === 1 ? 'L\'adresse IP dont on veut connaître le propriétaire.' : 'L\'adresse IP de celui qui avait demandé.'],
  ], AIDE.arp);
  reste(D, 42);
}
const ENCAPS = {}; // protocoles portés directement par IP : 47 GRE, 50 ESP
T.protocoleIp = (n, nom, fn) => { ENCAPS[n] = fn; IP_P[n] = nom; };
function dIp(D, z = 0) { // z : décalage d'un paquet intérieur, porté par un tunnel
  const o = D.o, tot = lis16(o, 16 + z), ttl = o[22 + z], pr = o[23 + z], s = ipT(o, 26 + z), d = ipT(o, 30 + z), fin = 14 + z + tot; D.ttl = ttl;
  D.src = s; D.dst = d; D.proto = 'IPv4'; D.ipFin = fin;
  D.couche('ip', `Internet Protocol Version 4, Src: ${s}, Dst: ${d}`, 14 + z, 20, [
    ['Version: 4 · Header Length: 20 bytes', 14 + z, 1, 'ip.version', 4, 'Quatrième version du protocole IP, la plus courante sur un réseau local.'],
    [`Total Length: ${tot}`, 16 + z, 2, 'ip.len', tot, 'La taille du paquet IP, en octets, sans l\'enveloppe Ethernet.'],
    [`Identification: 0x${hex(lis16(o, 18 + z), 4)} (${lis16(o, 18 + z)})`, 18 + z, 2, 'ip.id', lis16(o, 18 + z), 'Un numéro donné par l\'émetteur à chaque paquet.'],
    [`Time to Live: ${ttl}`, 22 + z, 1, 'ip.ttl', ttl, 'Le nombre de routeurs encore autorisés. Chaque routeur retire 1 ; à zéro, le paquet est jeté.'],
    [`Protocol: ${IP_P[pr] || 'inconnu'} (${pr})`, 23 + z, 1, 'ip.proto', pr, 'Ce que transporte le paquet : 1 ICMP, 6 TCP, 17 UDP, 47 GRE, 50 ESP.'],
    [`Header Checksum: 0x${hex(lis16(o, 24 + z), 4)}`, 24 + z, 2, 'ip.checksum', lis16(o, 24 + z), 'Une somme de contrôle : elle permet de détecter un en-tête abîmé.'],
    [`Source Address: ${s}`, 26 + z, 4, 'ip.src', s, 'L\'adresse IP de l\'expéditeur.'],
    [`Destination Address: ${d}`, 30 + z, 4, 'ip.dst', d, d === '255.255.255.255' ? 'La diffusion IP : « à tous ceux qui sont sur ce réseau ».' : 'L\'adresse IP du destinataire final, même s\'il est à l\'autre bout du monde.'],
  ], AIDE.ip);
  D.f['ip.addr'] = (D.f['ip.addr'] || []).concat(s, d); const a = 34 + z;
  if (pr === 1) dIcmp(D, a, fin); else if (pr === 17) dUdp(D, a, fin); else if (pr === 6) dTcp(D, a, fin); else if (ENCAPS[pr]) ENCAPS[pr](D, a, fin);
  else { D.info = `Protocol ${pr}`; donnees(D, a, fin); }
  if (!z) reste(D, fin);
}
function donnees(D, a, b) { if (b > a) D.couche('data', `Data (${b - a} bytes)`, a, b - a, [[`Data: ${D.o.slice(a, Math.min(b, a + 16)).map(x => hex(x, 2)).join('')}${b - a > 16 ? '…' : ''}`, a, b - a, 'data.len', b - a, 'Le contenu, montré tel quel : regarde la colonne de droite du volet des octets.']], AIDE.data); }
const ICMP_N = { 0: 'Echo (ping) reply', 3: 'Destination unreachable', 8: 'Echo (ping) request', 11: 'Time-to-live exceeded' };
const ICMP_C = { 3: { 0: 'Network unreachable', 1: 'Host unreachable', 3: 'Port unreachable', 13: 'Communication administratively filtered' }, 11: { 0: 'Time to live exceeded in transit' } };
function dIcmp(D, a, b) {
  const o = D.o, ty = o[a], co = o[a + 1], echo = ty === 0 || ty === 8, sq = lis16(o, a + 6), id = lis16(o, a + 4);
  D.proto = 'ICMP'; const ct = (ICMP_C[ty] || {})[co];
  D.info = echo ? `${ICMP_N[ty]}  id=0x${hex(id, 4)}, seq=${sq}/${(sq & 255) << 8 | sq >>> 8}, ttl=${D.ttl}` : `${ICMP_N[ty] || 'Type ' + ty}${ct ? ` (${ct})` : ''}`;
  const ch = [[`Type: ${ty} (${ICMP_N[ty] || 'inconnu'})`, a, 1, 'icmp.type', ty, ({ 8: 'L\'aller du ping : « tu es là ? »', 0: 'Le retour du ping : « oui, je suis là ».', 11: 'Un routeur a jeté le paquet : son nombre de sauts autorisés est tombé à zéro.', 3: 'Un appareil signale qu\'il ne peut pas livrer le paquet.' })[ty]],
    [`Code: ${co}${ct ? ` (${ct})` : ''}`, a + 1, 1, 'icmp.code', co, 'Une précision sur le type.'],
    [`Checksum: 0x${hex(lis16(o, a + 2), 4)} [correct]`, a + 2, 2, '', null, 'Somme de contrôle du message.']];
  if (echo) ch.push([`Identifier: ${id} (0x${hex(id, 4)})`, a + 4, 2, 'icmp.ident', id, 'Permet au poste de reconnaître ses propres pings.'], [`Sequence Number: ${sq}`, a + 6, 2, 'icmp.seq', sq, 'Le numéro du ping : 1, 2, 3, 4… Un numéro sans retour, c\'est un ping perdu.']);
  else ch.push([`Paquet d'origine : ${ipT(o, a + 20)} vers ${ipT(o, a + 24)}`, a + 8, b - a - 8, '', null, 'Le début du paquet jeté, renvoyé pour que l\'expéditeur sache de quoi on parle.']);
  D.couche('icmp', 'Internet Control Message Protocol', a, echo ? 8 : b - a, ch, AIDE.icmp);
  if (echo) donnees(D, a + 8, b);
}
const PORTS = { 53: 'DNS', 67: 'serveur DHCP', 68: 'client DHCP', 80: 'HTTP', 443: 'HTTPS', 500: 'ISAKMP, la négociation IPsec', 4500: 'IPsec derrière une box', 51820: 'WireGuard' };
const portAide = p => PORTS[p] ? `Le port ${p} : ${PORTS[p]}.` : 'Un port choisi au hasard par le poste, pour reconnaître la réponse.';
function dUdp(D, a, b) {
  const o = D.o, s = lis16(o, a), d = lis16(o, a + 2); D.proto = 'UDP'; D.info = `${s} → ${d} Len=${b - a - 8}`;
  D.couche('udp', `User Datagram Protocol, Src Port: ${s}, Dst Port: ${d}`, a, 8, [
    [`Source Port: ${s}`, a, 2, 'udp.srcport', s, portAide(s)], [`Destination Port: ${d}`, a + 2, 2, 'udp.dstport', d, portAide(d)],
    [`Length: ${b - a}`, a + 4, 2, 'udp.length', b - a, 'La taille, en-tête UDP compris.'], [`Checksum: 0x${hex(lis16(o, a + 6), 4)}`, a + 6, 2, '', null, 'Somme de contrôle.']], AIDE.udp);
  D.f['udp.port'] = [s, d];
  const fn = DISS.udp[d] || DISS.udp[s]; if (fn && b > a + 8) fn(D, a + 8, b); else donnees(D, a + 8, b);
}
function dTcp(D, a, b) {
  const o = D.o, s = lis16(o, a), d = lis16(o, a + 2), h = (o[a + 12] >> 4) * 4, f = o[a + 13], len = b - a - h, isn = D.ctx.isn;
  const k = D.src + ':' + s + '>' + D.dst + ':' + d, r = D.dst + ':' + d + '>' + D.src + ':' + s;
  const seq = lis32(o, a + 4), ack = lis32(o, a + 8); if (isn[k] == null || f & 2) isn[k] = seq; const rs = (seq - isn[k]) >>> 0, ra = f & 16 ? (isn[r] == null ? ack : (ack - isn[r]) >>> 0) : null;
  const noms = [[2, 'SYN'], [1, 'FIN'], [4, 'RST'], [8, 'PSH'], [16, 'ACK']].filter(([m]) => f & m).map(x => x[1]);
  D.proto = 'TCP'; D.rst = !!(f & 4); D.info = `${s} → ${d} [${noms.join(', ')}] Seq=${rs}${ra != null ? ` Ack=${ra}` : ''} Win=${lis16(o, a + 14)} Len=${len}${f & 2 ? ' MSS=1460' : ''}`;
  D.couche('tcp', `Transmission Control Protocol, Src Port: ${s}, Dst Port: ${d}, Seq: ${rs}${ra != null ? `, Ack: ${ra}` : ''}, Len: ${len}`, a, h, [
    [`Source Port: ${s}`, a, 2, 'tcp.srcport', s, portAide(s)], [`Destination Port: ${d}`, a + 2, 2, 'tcp.dstport', d, portAide(d)],
    [`Sequence Number: ${rs} (relative)`, a + 4, 4, 'tcp.seq', rs, 'La position de cet envoi dans la conversation. Le lecteur compte à partir de 0 pour rester lisible.'],
    [`Acknowledgment Number: ${ra == null ? 0 : ra}`, a + 8, 4, 'tcp.ack', ra || 0, 'L\'accusé de réception : « j\'ai tout reçu jusqu\'ici ».'],
    [`Flags: 0x${hex(f, 3)} (${noms.join(', ')})`, a + 12, 2, 'tcp.flags', f, 'SYN : bonjour. ACK : bien reçu. PSH : voici des données. FIN : au revoir. RST : refus net.'],
    [`Window: ${lis16(o, a + 14)}`, a + 14, 2, 'tcp.window_size', lis16(o, a + 14), 'La place restante chez celui qui reçoit.']], AIDE.tcp);
  D.f['tcp.port'] = [s, d]; D.f['tcp.flags.syn'] = [f & 2 ? 1 : 0]; D.f['tcp.flags.reset'] = [f & 4 ? 1 : 0]; D.f['tcp.len'] = [len];
  const fn = DISS.tcp[d] || DISS.tcp[s]; if (len > 0) { if (fn) fn(D, a + h, b); else donnees(D, a + h, b); }
}

// ---------------------------------------------------------------- protocoles d'application
function dDhcp(D, a, b) {
  const o = D.o, ch = [], y = ipT(o, a + 16), xid = lis32(o, a + 4); let ty = 0;
  ch.push([`Transaction ID: 0x${hex(xid, 8)}`, a + 4, 4, 'dhcp.id', xid, 'Le numéro de la conversation : les quatre messages d\'un même échange portent le même.'],
    [`Your (client) IP address: ${y}`, a + 16, 4, 'dhcp.ip.your', y, y === '0.0.0.0' ? 'Vide pour l\'instant : c\'est le serveur qui la remplira.' : 'L\'adresse IP proposée au poste.'],
    [`Client MAC address: ${macT(o, a + 28)}`, a + 28, 6, 'dhcp.hw.mac_addr', macT(o, a + 28), 'La carte réseau du poste qui demande.']);
  for (let i = a + 240; i < b && o[i] !== 255;) {
    if (o[i] === 0) { i++; continue; }
    const c = o[i], n = o[i + 1], v = i + 2, add = (t, k, val, h) => ch.push([`Option: (${c}) ${t}`, i, n + 2, k, val, h]);
    if (c === 53) { ty = o[v]; add(`DHCP Message Type (${DHCP_N[ty]})`, 'dhcp.option.dhcp', ty, ['', 'Discover : « y a-t-il un serveur DHCP ? »', 'Offer : « je te propose cette adresse ».', 'Request : « je prends celle-ci ».', 'Decline : le poste refuse l\'adresse.', 'ACK : « c\'est noté, elle est à toi ».', 'NAK : « non, recommence ».', 'Release : « je rends mon adresse ».', 'Inform : le poste demande seulement des réglages.'][ty]); } else if (c === 50) add(`Requested IP Address (${ipT(o, v)})`, 'dhcp.option.requested_ip_address', ipT(o, v), 'L\'adresse que le poste souhaite obtenir.');
    else if (c === 54) add(`DHCP Server Identifier (${ipT(o, v)})`, 'dhcp.option.dhcp_server_id', ipT(o, v), 'Qui répond : l\'adresse du serveur DHCP. Deux valeurs différentes, c\'est deux serveurs.');
    else if (c === 51) add(`IP Address Lease Time (${lis32(o, v)} s)`, 'dhcp.option.ip_address_lease_time', lis32(o, v), `La durée du bail : ${Math.round(lis32(o, v) / 3600)} heures.`);
    else if (c === 1) add(`Subnet Mask (${ipT(o, v)})`, 'dhcp.option.subnet_mask', ipT(o, v), 'Le masque : il dit quelles adresses font partie du même réseau.');
    else if (c === 3) add(`Router (${ipT(o, v)})`, 'dhcp.option.router', ipT(o, v), 'La passerelle : la porte de sortie donnée au poste.');
    else if (c === 6) add(`Domain Name Server (${Array.from({ length: n / 4 }, (_, k) => ipT(o, v + 4 * k)).join(', ')})`, 'dhcp.option.domain_name_server', ipT(o, v), 'L\'annuaire DNS que le poste devra interroger.');
    else if (c === 15) add(`Domain Name (${texte(o, v, v + n)})`, 'dhcp.option.domain_name', texte(o, v, v + n), 'Le nom du réseau local.');
    else if (c === 12) add(`Host Name (${texte(o, v, v + n)})`, 'dhcp.option.hostname', texte(o, v, v + n), 'Le nom du poste qui demande.');
    else add('…', '', null, '');
    i += n + 2;
  }
  D.proto = 'DHCP'; D.info = `DHCP ${DHCP_N[ty].padEnd(8)} - Transaction ID 0x${hex(xid, 8)}`;
  D.couche('dhcp', `Dynamic Host Configuration Protocol (${DHCP_N[ty]})`, a, b - a, ch, AIDE.dhcp);
}
function lisNom(o, base, i) { const p = []; let fin = 0, garde = 0; while (o[i] && garde++ < 60) { if ((o[i] & 0xc0) === 0xc0) { if (!fin) fin = i + 2; i = base + (lis16(o, i) & 0x3fff); continue; } p.push(texte(o, i + 1, i + 1 + o[i])); i += o[i] + 1; } return { nom: p.join('.'), fin: fin || i + 1 }; }
const RCODE = { 0: 'No error', 2: 'Server failure', 3: 'No such name', 5: 'Refused' };
function dDns(D, a, b) {
  const o = D.o, id = lis16(o, a), fl = lis16(o, a + 2), rep = fl >> 15, rc = fl & 15, an = lis16(o, a + 6);
  const q = lisNom(o, a, a + 12), qt = DNS_N[lis16(o, q.fin)] || '?'; let i = q.fin + 4; const res = [];
  const ch = [[`Transaction ID: 0x${hex(id, 4)}`, a, 2, 'dns.id', id, 'Le même numéro dans la question et dans la réponse : c\'est ainsi qu\'on les associe.'],
    [`Flags: 0x${hex(fl, 4)} ${rep ? `Standard query response, ${RCODE[rc] || rc}` : 'Standard query'}`, a + 2, 2, 'dns.flags.response', rep, rep ? (rc === 3 ? 'L\'annuaire répond : ce nom n\'existe pas.' : rc ? 'L\'annuaire n\'a pas pu répondre.' : 'Une réponse, sans erreur.') : 'Une question.'],
    [`Queries: ${q.nom}: type ${qt}, class IN`, a + 12, q.fin + 4 - a - 12, 'dns.qry.name', q.nom, 'Le nom recherché. Le type A demande une adresse IPv4.']];
  for (let k = 0; k < an; k++) { const n = lisNom(o, a, i), t = DNS_N[lis16(o, n.fin)] || '?', l = lis16(o, n.fin + 8), v = n.fin + 10, val = t === 'A' ? ipT(o, v) : /CNAME|PTR|NS/.test(t) ? lisNom(o, a, v).nom : texte(o, v, v + l); res.push(`${t} ${val}`); ch.push([`Answers: ${n.nom}: type ${t}, class IN, ${t === 'A' ? 'addr' : t.toLowerCase()} ${val} (TTL ${lis32(o, n.fin + 4)})`, i, v + l - i, t === 'A' ? 'dns.a' : 'dns.resp.name', val, 'La réponse. Le TTL dit combien de secondes le poste peut la garder en mémoire.']); i = v + l; }
  D.f['dns.flags.rcode'] = [rc]; D.proto = 'DNS'; D.info = `Standard query${rep ? ' response' : ''} 0x${hex(id, 4)} ${rep && rc ? RCODE[rc] + ' ' : ''}${qt} ${q.nom}${res.length ? ' ' + res.join(' ') : ''}`;
  D.couche('dns', `Domain Name System (${rep ? 'response' : 'query'})`, a, b - a, ch, AIDE.dns);
}
function dHttp(D, a, b) {
  const s = texte(D.o, a, b), tete = s.split('\r\n\r\n')[0], L = tete.split('\r\n'), dem = /^(GET|POST|HEAD|PUT|DELETE) (\S+)/.exec(L[0]), rep = /^HTTP\/1\.1 (\d{3}) ?(.*)/.exec(L[0]);
  if (!dem && !rep) { donnees(D, a, b); return; }
  const ch = []; let p = a;
  L.forEach((l, i) => {
    const n = txtO(l).length + 2; const m = /^([\w-]+): (.*)$/.exec(l); let k = '', v = null, h = '';
    if (!i && dem) { k = 'http.request.method'; v = dem[1]; h = 'La demande : l\'action (GET, « donne-moi »), puis la page voulue.'; (D.f['http.request'] = [true]); (D.f['http.request.uri'] = [dem[2]]); } else if (!i) { k = 'http.response.code'; v = +rep[1]; h = 'Le code de réponse : 200 tout va bien, 301 la page a déménagé, 404 page introuvable, 500 panne du serveur.'; D.f['http.response'] = [true]; } else if (m) { const nm = m[1].toLowerCase(); k = ({ host: 'http.host', server: 'http.server', location: 'http.location', 'content-type': 'http.content_type', 'user-agent': 'http.user_agent' })[nm] || ''; v = m[2]; h = ({ host: 'Le site demandé : un même serveur peut en héberger plusieurs.', location: 'La nouvelle adresse de la page.', server: 'Le logiciel qui répond.', 'content-type': 'La nature du contenu : page, image, document…' })[nm] || ''; }
    ch.push([l, p, n, k, v, h]); p += n;
  });
  const corps = p + 2; if (corps < b) ch.push([`File Data: ${b - corps} bytes`, corps, b - corps, 'http.file_data', texte(D.o, corps, b), 'Le contenu de la page, en clair.']);
  D.proto = 'HTTP'; const ct = /content-type: ([^;\r]+)/i.exec(tete); D.info = L[0] + (ct && rep ? `  (${ct[1]})` : '');
  D.couche('http', 'Hypertext Transfer Protocol', a, b - a, ch, AIDE.http);
}
function dTls(D, a, b) {
  const o = D.o, ch = [], noms = []; let i = a;
  while (i + 5 <= b) {
    const t = o[i], n = lis16(o, i + 3);
    if (t === 22) {
      const cli = o[i + 5] === 1; let sni = '';
      if (cli) { let e = i + 9 + 34; e += 1 + o[e]; e += 2 + lis16(o, e); e += 1 + o[e]; e += 2; while (e < i + 5 + n) { const et = lis16(o, e), el = lis16(o, e + 2); if (et === 0) sni = texte(o, e + 9, e + 4 + el); e += 4 + el; } }
      noms.push(cli ? `Client Hello (SNI=${sni})` : 'Server Hello'); ch.push([`Handshake Protocol: ${cli ? 'Client Hello' : 'Server Hello'}`, i, n + 5, 'tls.handshake.type', o[i + 5], cli ? 'Le poste ouvre la discussion et annonce les chiffrements qu\'il connaît.' : 'Le serveur choisit un chiffrement.']);
      if (sni) ch.push([`Server Name: ${sni}`, i, n + 5, 'tls.handshake.extensions_server_name', sni, 'Le nom du site demandé circule encore en clair ici.']);
    } else { noms.push('Application Data'); ch.push([`Encrypted Application Data: ${n} octets`, i + 5, n, 'tls.app_data', n, 'Du contenu chiffré : on voit qu\'il y a un échange, pas ce qu\'il dit.']); }
    i += n + 5;
  }
  D.proto = 'TLSv1.3'; D.info = noms.join(', '); D.couche('tls', 'Transport Layer Security', a, b - a, ch, AIDE.tls);
}
// ---------------------------------------------------------------- tunnels : GRE, ESP, IKEv2, WireGuard
Object.assign(AIDE, {
  gre: 'L\'enveloppe du tunnel GRE : elle dit seulement « il y a un autre paquet dedans ». Elle ne cache rien.',
  esp: 'L\'enveloppe fermée d\'IPsec. Tout ce qui suit le numéro de séquence est chiffré, y compris les adresses internes.',
  isakmp: 'La négociation IKEv2 : les deux routeurs choisissent leurs protections et se prouvent leur identité.',
  wg: 'WireGuard : deux messages pour faire connaissance, puis des paquets de données chiffrés.',
});
T.protocoleIp(47, 'GRE', (D, a, b) => {
  const p = lis16(D.o, a + 2); D.couche('gre', 'Generic Routing Encapsulation (IP)', a, 4, [['Flags and Version: 0x0000', a, 2, '', null, 'Aucune option.'], [`Protocol Type: IP (0x${hex(p, 4)})`, a + 2, 2, 'gre.proto', p, 'Ce qui voyage dedans : un paquet IP complet, avec ses propres adresses.']], AIDE.gre);
  D.proto = 'GRE'; if (p === 0x0800) dIp(D, a + 4 - 14);
});
function dEsp(D, a, b) {
  const spi = lis32(D.o, a), sq = lis32(D.o, a + 4); D.proto = 'ESP'; D.info = `ESP (SPI=0x${hex(spi, 8)})`;
  D.couche('esp', 'Encapsulating Security Payload', a, b - a, [[`ESP SPI: 0x${hex(spi, 8)} (${spi})`, a, 4, 'esp.spi', spi, 'L\'étiquette de l\'accord de sécurité : elle dit au routeur quelle clé utiliser.'], [`ESP Sequence: ${sq}`, a + 4, 4, 'esp.sequence', sq, 'Le numéro du paquet. Un numéro déjà vu est refusé : on ne peut pas rejouer un ancien paquet.'], [`Encrypted Data (${b - a - 8} bytes)`, a + 8, b - a - 8, 'esp.encrypted_data', b - a - 8, 'Le paquet d\'origine, chiffré, et le contrôle d\'intégrité. Sans la clé, c\'est du bruit.']], AIDE.esp);
}
T.protocoleIp(50, 'ESP', dEsp);
const TRF = { 1: ['Encryption Algorithm (ENCR)', { 3: 'ENCR_3DES', 12: 'ENCR_AES_CBC', 20: 'ENCR_AES_GCM_16' }], 2: ['Pseudo-random Function (PRF)', { 1: 'PRF_HMAC_MD5', 2: 'PRF_HMAC_SHA1', 5: 'PRF_HMAC_SHA2_256', 6: 'PRF_HMAC_SHA2_384' }], 3: ['Integrity Algorithm (INTEG)', { 1: 'AUTH_HMAC_MD5_96', 2: 'AUTH_HMAC_SHA1_96', 12: 'AUTH_HMAC_SHA2_256_128', 13: 'AUTH_HMAC_SHA2_384_192' }], 4: ['Key Exchange Method (KE)', { 2: '1024-bit MODP Group', 5: '1536-bit MODP Group', 14: '2048-bit MODP Group', 19: '256-bit random ECP group', 20: '384-bit random ECP group', 21: '521-bit random ECP group' }] };
const PAY = { 33: 'Security Association', 34: 'Key Exchange', 40: 'Nonce', 41: 'Notify', 46: 'Encrypted and Authenticated' };
const spi8 = (o, i) => o.slice(i, i + 8).map(x => hex(x, 2)).join('');
function dIke(D, a, b) {
  const o = D.o; if (lis16(o, a - 6) === 4500 || lis16(o, a - 8) === 4500) { if (lis32(o, a) !== 0) { dEsp(D, a, b); D.info += ', UDP-encapsulé'; return; } a += 4; }
  const ex = o[a + 18], fl = o[a + 19], mid = lis32(o, a + 20), rep = !!(fl & 32), init = !!(fl & 8), nom = { 34: 'IKE_SA_INIT', 35: 'IKE_AUTH', 36: 'CREATE_CHILD_SA', 37: 'INFORMATIONAL' }[ex] || ex;
  const ch = [[`Initiator SPI: ${spi8(o, a)}`, a, 8, 'isakmp.ispi', spi8(o, a), 'Le numéro choisi par le routeur qui a commencé.'], [`Responder SPI: ${spi8(o, a + 8)}`, a + 8, 8, 'isakmp.rspi', spi8(o, a + 8), rep || ex !== 34 ? 'Le numéro choisi par l\'autre routeur.' : 'Vide : l\'autre n\'a pas encore répondu.'], [`Exchange type: ${nom} (${ex})`, a + 18, 1, 'isakmp.exchangetype', ex, ex === 34 ? 'Premier échange, en clair : choix des protections et fabrication d\'une clé commune.' : 'Second échange, déjà chiffré : chacun prouve qui il est.'], [`Flags: 0x${hex(fl, 2)} (${init ? 'Initiator' : 'Responder'}, ${rep ? 'Response' : 'Request'})`, a + 19, 1, 'isakmp.flags', fl, 'Qui parle, et s\'il demande ou répond.'], [`Message ID: 0x${hex(mid, 8)}`, a + 20, 4, 'isakmp.messageid', mid, 'Le numéro de l\'échange.']];
  let i = a + 28, np = o[a + 16];
  while (np && i + 4 <= b) {
    const n = lis16(o, i + 2), nx = o[i]; if (n < 4) break;
    if (np === 33) { let k = i + 12; ch.push([`Payload: ${PAY[33]} (33)`, i, n, '', null, 'La liste des protections proposées. Elle circule en clair.']); while (k < i + n) { const tl = lis16(o, k + 2), ty = o[k + 4], id = lis16(o, k + 6), T0 = TRF[ty] || ['?', {}], kl = tl > 8 ? lis16(o, k + 10) : 0; ch.push([`Transform: ${T0[0]}: ${T0[1][id] || id}${kl ? ` (${kl} bits)` : ''}`, k, tl, `isakmp.tf.${['', 'encr', 'prf', 'integ', 'dh'][ty]}`, id, ['', 'L\'algorithme de chiffrement.', 'La fonction qui sert à dériver les clés.', 'Le contrôle d\'intégrité.', 'Le groupe Diffie-Hellman.'][ty]]); if (tl < 8) break; k += tl; } } else ch.push([`Payload: ${PAY[np] || np} (${np})`, i, n, '', null, { 34: 'La moitié publique du calcul Diffie-Hellman. La voir passer ne permet pas de retrouver la clé.', 40: 'Un nombre tiré au hasard, pour que deux négociations ne se ressemblent jamais.', 41: 'Un avis.', 46: 'Identité et preuve d\'identité, déjà chiffrées.' }[np] || '']);
    if (np === 41) D.avis = lis16(o, i + 6); np = np === 46 ? 0 : nx; i += n;
  }
  D.proto = 'ISAKMP'; D.info = `${nom} MID=${String(mid).padStart(2, '0')} ${init ? 'Initiator' : 'Responder'} ${rep ? 'Response' : 'Request'}${D.avis === 14 ? ' (NO_PROPOSAL_CHOSEN)' : ''}`;
  D.couche('isakmp', 'Internet Security Association and Key Management Protocol', a, b - a, ch, AIDE.isakmp);
}
function dWg(D, a, b) {
  const o = D.o, le = i => (o[i] + (o[i + 1] << 8) + (o[i + 2] << 16) + ((o[i + 3] << 24) >>> 0)), ty = o[a], ch = [[`Type: ${{ 1: 'Handshake Initiation (1)', 2: 'Handshake Response (2)', 3: 'Cookie Reply (3)', 4: 'Transport Data (4)' }[ty] || ty}`, a, 1, 'wg.type', ty, ['', 'Le premier message : « voici qui je suis, voici une clé jetable ».', 'La réponse du serveur : la connaissance est faite.', '', 'Des données chiffrées.'][ty] || '']];
  if (ty === 1) { ch.push([`Sender: 0x${hex(le(a + 4), 8)}`, a + 4, 4, 'wg.sender', le(a + 4), 'Le numéro de session choisi par l\'émetteur.'], ['Ephemeral: clé publique jetable', a + 8, 32, '', null, 'Une clé fabriquée pour cette connexion seulement.'], ['Encrypted Static', a + 40, 48, '', null, 'La clé publique du poste, chiffrée : même son identité est cachée.'], ['Encrypted Timestamp', a + 88, 28, '', null, 'L\'heure, pour refuser un vieux message rejoué.']); D.info = `Handshake Initiation, sender=0x${hex(le(a + 4), 8).toUpperCase()}`; } else if (ty === 2) { ch.push([`Sender: 0x${hex(le(a + 4), 8)}`, a + 4, 4, 'wg.sender', le(a + 4), ''], [`Receiver: 0x${hex(le(a + 8), 8)}`, a + 8, 4, 'wg.receiver', le(a + 8), 'Le numéro de session du poste qui avait commencé.']); D.info = `Handshake Response, sender=0x${hex(le(a + 4), 8).toUpperCase()}, receiver=0x${hex(le(a + 8), 8).toUpperCase()}`; } else {
    const ctr = le(a + 8), n = b - a - 32; ch.push([`Receiver: 0x${hex(le(a + 4), 8)}`, a + 4, 4, 'wg.receiver', le(a + 4), 'Le numéro de session du destinataire.'], [`Counter: ${ctr}`, a + 8, 8, 'wg.counter', ctr, 'Le numéro du paquet : un numéro déjà vu est refusé.'], [n > 0 ? `Encrypted Packet (${n + 16} bytes)` : 'Keepalive: vide', a + 16, b - a - 16, '', null, n > 0 ? 'Le paquet d\'origine, chiffré. Ni ses adresses ni son contenu ne se lisent.' : 'Un paquet vide, pour que la box garde le passage ouvert.']); D.info = n > 0 ? `Transport Data, receiver=0x${hex(le(a + 4), 8).toUpperCase()}, counter=${ctr}, datalen=${n}` : `Keepalive, receiver=0x${hex(le(a + 4), 8).toUpperCase()}, counter=${ctr}`; }
  D.proto = 'WireGuard'; D.couche('wg', 'WireGuard Protocol', a, b - a, ch, AIDE.wg);
}
T.dissecteur('udp', 500, dIke); T.dissecteur('udp', 4500, dIke); T.dissecteur('udp', 51820, dWg);
// ---------------------------------------------------------------- fabrication des tunnels
let graine = 1; const bruit = n => Array.from({ length: n }, () => { graine = (Math.imul(graine, 1103515245) + 12345) >>> 0; return graine >>> 16 & 255; });
T.semer = n => { graine = (n >>> 0) || 1; }; T.bruit = bruit;
T.gre = (ext, trame) => T.encoder(Object.assign({}, ext, { ip: Object.assign({}, ext.ip, { proto: 47 }), data: [0, 0, 8, 0, ...trame.slice(14)] }));
const espO = (spi, seq, n) => [...u32(spi), ...u32(seq), ...bruit(8 + Math.ceil((n + 2) / 4) * 4 + 16)];
T.esp = (ext, spi, seq, n) => T.encoder(Object.assign({}, ext, { ip: Object.assign({}, ext.ip, { proto: 50 }), data: espO(spi, seq, n) }));
T.espUdp = (ext, spi, seq, n) => T.encoder(Object.assign({}, ext, { udp: Object.assign({}, ext.udp), data: espO(spi, seq, n) }));
// m = { init, rep, ex: 34|35, mid, ispi, rspi (8 octets), sa: [[type, id, bits]], ke: longueur, avis, marque: port 4500 }
T.ike = (ext, m) => {
  const L = []; if (m.sa) L.push([33, [0, 0, ...u16(8 + m.sa.reduce((a, x) => a + (x[2] ? 12 : 8), 0)), 1, 1, 0, m.sa.length, ...m.sa.flatMap(([ty, id, bits], i) => [i < m.sa.length - 1 ? 3 : 0, 0, ...u16(bits ? 12 : 8), ty, 0, ...u16(id), ...(bits ? [0x80, 14, ...u16(bits)] : [])])]]);
  if (m.ke) L.push([34, [0, 19, 0, 0, ...bruit(m.ke)]], [40, bruit(32)]); if (m.avis) L.push([41, [0, 0, ...u16(m.avis)]]); if (m.ex === 35) L.push([46, bruit(m.rep ? 208 : 256)]);
  const corps = L.flatMap(([, c], i) => [i < L.length - 1 ? L[i + 1][0] : 0, 0, ...u16(c.length + 4), ...c]);
  const o = [...m.ispi, ...(m.rspi || [0, 0, 0, 0, 0, 0, 0, 0]), L[0][0], 0x20, m.ex, (m.init ? 8 : 0) | (m.rep ? 32 : 0), ...u32(m.mid), ...u32(28 + corps.length), ...corps];
  return T.encoder(Object.assign({}, ext, { data: m.marque ? [0, 0, 0, 0, ...o] : o }));
};
const le32 = n => u32(n).reverse();
T.wg = (ext, m) => T.encoder(Object.assign({}, ext, { data: m.t === 1 ? [1, 0, 0, 0, ...le32(m.s), ...bruit(140)] : m.t === 2 ? [2, 0, 0, 0, ...le32(m.s), ...le32(m.r), ...bruit(80)] : [4, 0, 0, 0, ...le32(m.r), ...le32(m.c), 0, 0, 0, 0, ...bruit((m.n ? Math.ceil(m.n / 16) * 16 : 0) + 16)] }));

[67, 68].forEach(p => T.dissecteur('udp', p, dDhcp)); T.dissecteur('udp', 53, dDns); T.dissecteur('tcp', 80, dHttp); T.dissecteur('tcp', 443, dTls);

T.analyser = brutes => {
  const ctx = { isn: {} };
  return brutes.map((b, i) => { const D = new Decodeur(b.o, ctx); dEth(D); D.f.frame = [true]; D.f['frame.number'] = [i + 1]; D.f['frame.len'] = [b.o.length]; return { n: i + 1, t: b.t, o: b.o, len: b.o.length, couches: D.couches, proto: D.proto, src: D.src, dst: D.dst, info: D.info, rst: !!D.rst, champs: D.f }; });
};

// ================================================================ filtres d'affichage
const PROTOS = ['frame', 'eth', 'arp', 'ip', 'icmp', 'udp', 'tcp', 'dhcp', 'dns', 'http', 'tls', 'gre', 'esp', 'isakmp', 'wg', 'data'];
const CHAMPS = ['frame.number', 'frame.len', 'eth.addr', 'eth.src', 'eth.dst', 'eth.type', 'arp.opcode', 'arp.src.hw_mac', 'arp.dst.hw_mac', 'arp.src.proto_ipv4', 'arp.dst.proto_ipv4', 'ip.addr', 'ip.src', 'ip.dst', 'ip.ttl', 'ip.proto', 'ip.len', 'ip.id', 'ip.version', 'ip.checksum', 'icmp.type', 'icmp.code', 'icmp.seq', 'icmp.ident', 'udp.port', 'udp.srcport', 'udp.dstport', 'udp.length', 'tcp.port', 'tcp.srcport', 'tcp.dstport', 'tcp.seq', 'tcp.ack', 'tcp.len', 'tcp.flags', 'tcp.flags.syn', 'tcp.flags.reset', 'tcp.window_size', 'dhcp.id', 'dhcp.option.dhcp', 'dhcp.option.dhcp_server_id', 'dhcp.option.requested_ip_address', 'dhcp.option.router', 'dhcp.option.domain_name_server', 'dhcp.option.hostname', 'dhcp.option.domain_name', 'dhcp.option.subnet_mask', 'dhcp.option.ip_address_lease_time', 'dhcp.ip.your', 'dhcp.hw.mac_addr', 'dns.id', 'dns.qry.name', 'dns.resp.name', 'dns.a', 'dns.flags.response', 'dns.flags.rcode', 'http.request', 'http.response', 'http.request.method', 'http.request.uri', 'http.response.code', 'http.host', 'http.server', 'http.location', 'http.content_type', 'http.user_agent', 'http.file_data', 'tls.handshake.type', 'tls.handshake.extensions_server_name', 'tls.app_data', 'esp.spi', 'esp.sequence', 'isakmp.exchangetype', 'isakmp.messageid', 'isakmp.tf.encr', 'isakmp.tf.prf', 'isakmp.tf.integ', 'isakmp.tf.dh', 'wg.type', 'wg.receiver', 'wg.counter', 'gre.proto', 'data.len'];
T.PROTOS = PROTOS; T.CHAMPS = CHAMPS;
T.declarer = noms => noms.forEach(n => { const l = n.includes('.') ? CHAMPS : PROTOS; if (!l.includes(n)) l.push(n); });
T.filtrer = expr => {
  const src = String(expr || '').trim(); if (!src) return { ok: true, test: () => true };
  const J = src.match(/"[^"]*"|&&|\|\||==|!=|>=|<=|[()!<>]|[^\s()!<>=&|"]+|./g).filter(x => x.trim()); let i = 0;
  const err = m => { throw new Error(m); };
  const norm = v => /^([0-9a-f]{2}[-:]){5}[0-9a-f]{2}$/i.test(v) ? v.toLowerCase().replace(/-/g, ':') : v;
  const ou = () => { let a = et(); while (/^(or|\|\|)$/.test(J[i])) { i++; const x = a, y = et(); a = t => x(t) || y(t); } return a; };
  const et = () => { let a = non(); while (/^(and|&&)$/.test(J[i])) { i++; const x = a, y = non(); a = t => x(t) && y(t); } return a; };
  const non = () => {
    if (/^(not|!)$/.test(J[i])) { i++; const x = non(); return t => !x(t); }
    if (J[i] === '(') { i++; const x = ou(); if (J[i] !== ')') err('Il manque une parenthèse fermante.'); i++; return x; }
    return essai();
  };
  const essai = () => {
    const c = J[i]; if (c == null) err('Le filtre est incomplet.'); const k = c.toLowerCase();
    if (!PROTOS.includes(k) && !CHAMPS.includes(k)) err(`« ${c} » n'est ni un protocole ni un champ connu.`); i++;
    const op = J[i]; if (!/^(==|eq|!=|ne|>|<|>=|<=|contains)$/.test(op || '')) { if (op != null && !/^(and|or|&&|\|\||\))$/.test(op)) err(op === '=' ? 'Pour comparer, il faut deux signes égal : ==' : `« ${op} » n'est pas attendu ici.`); return t => !!t.champs[k]; }
    if (PROTOS.includes(k)) err(`« ${k} » est un protocole : il ne se compare pas. Essaie un champ, par exemple ip.addr.`);
    i++; let v = J[i]; if (v == null || /^(and|or|&&|\|\||\(|\))$/.test(v)) err('Il manque la valeur après l\'opérateur.'); i++;
    const guil = v[0] === '"'; v = norm(guil ? v.slice(1, -1) : v); if (/^(ip\.(addr|src|dst)|arp\.\w+\.proto_ipv4|dns\.a)$/.test(k) && op !== 'contains' && !/^(\d{1,3}\.){3}\d{1,3}$/.test(v)) err(`« ${v} » n'est pas une adresse IP valide.`);
    const num = /^0x[0-9a-f]+$/i.test(v) ? parseInt(v, 16) : /^\d+$/.test(v) ? +v : NaN;
    const eg = x => typeof x === 'number' ? x === num : String(x).toLowerCase() === String(v).toLowerCase();
    const F = { '==': eg, eq: eg, '>': x => +x > num, '<': x => +x < num, '>=': x => +x >= num, '<=': x => +x <= num, contains: x => String(x).includes(v) };
    if (op === '!=' || op === 'ne') return t => !!t.champs[k] && t.champs[k].every(x => !eg(x));
    return t => (t.champs[k] || []).some(F[op]);
  };
  try { const f = ou(); if (i < J.length) err(`« ${J[i]} » n'est pas attendu ici.`); return { ok: true, test: f }; } catch (e) { return { ok: false, err: e.message, test: () => true }; }
};
T.suggestions = debut => { const d = String(debut || '').toLowerCase(); return d ? [...PROTOS.slice(1), ...CHAMPS].filter(x => x.startsWith(d) && x !== d).slice(0, 8) : []; };

// ================================================================ suivre une conversation
T.cleFlux = t => {
  const f = t.champs, p = f['tcp.port'] || f['udp.port']; if (!f.ip) return null; if (f.dhcp) return 'dhcp ' + f['dhcp.id'][0];
  if (p) return (f.tcp ? 'tcp ' : 'udp ') + [f['ip.src'][0] + ':' + p[0], f['ip.dst'][0] + ':' + p[1]].sort().join(' '); if (f['icmp.ident']) return 'icmp ' + f['ip.addr'].slice().sort().join(' '); return null;
};
T.conversation = (trames, n) => {
  const t0 = trames.find(t => t.n === n), k = t0 && T.cleFlux(t0); if (!k) return null; const L = trames.filter(t => T.cleFlux(t) === k), premier = L[0].src;
  return { titre: k, trames: L, texte: L.map(t => { const c = t.couches[t.couches.length - 1]; if (!/^(http|tls|data|dns|dhcp)$/.test(c.id)) return null; const lisible = c.id === 'http' ? texte(t.o, c.off, c.off + c.len) : c.id === 'tls' ? Array.from(t.o.slice(c.off, c.off + Math.min(c.len, 160)), x => x > 31 && x < 127 ? String.fromCharCode(x) : '.').join('') : t.info; return { sens: t.src === premier ? 0 : 1, texte: lisible, n: t.n }; }).filter(Boolean) };
};
})(typeof window !== 'undefined' ? window : globalThis);
