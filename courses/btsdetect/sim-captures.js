/* Uptime · Détecter une attaque (BTS SIO SISR) — simulateur, partie 5 : le trafic d'Aurora.
   Chaque capture est écrite par code, échange par échange (vraies trames, encodées par sim-trames.js), avec une graine fixe :
   le lecteur, tcpdump et la sonde voient exactement les mêmes octets. Un fichier .pcap du disque simulé ne garde que le nom
   de sa capture, et au besoin la liste des trames retenues. */
(function (G) {
'use strict';
const X = G.BDT, T = X.trames;
const { hash } = X._;

// ===================================================================== qui est qui
const GENS = X.GENS = {
  '10.20.30.51': ['poste-adm', '9c:5a:44:20:30:51'], '10.20.30.63': ['pc-compta03', '9c:5a:44:20:30:63'], '10.20.30.77': ['pc-stock02', '9c:5a:44:12:0e:77'], '10.20.30.84': ['pc-accueil02', '9c:5a:44:20:30:84'], '10.20.30.8': ['imp-compta', '00:1b:a9:6a:30:08'],
  '10.20.40.12': ['pc-atelier12', '9c:5a:44:20:40:12'], '10.20.40.90': ['poste-test', '9c:5a:44:20:40:90'], '10.20.0.45': ['mon01', 'bc:24:11:20:00:45'], '10.20.0.50': ['srv-scan01', 'bc:24:11:20:00:50'], '10.20.0.53': ['srv-dns01', 'bc:24:11:20:00:53'],
  '10.20.0.60': ['srv-sonde01', 'bc:24:11:20:00:60'], '10.20.0.61': ['srv-siem01', 'bc:24:11:20:00:61'], '10.20.0.62': ['srv-ips01', 'bc:24:11:20:00:62'], '10.20.10.10': ['srv-ad01', 'bc:24:11:20:10:10'], '10.20.10.20': ['srv-fichiers01', 'bc:24:11:20:10:20'],
  '10.20.10.40': ['srv-app01', 'bc:24:11:20:10:40'], '10.20.10.45': ['srv-log01', 'bc:24:11:20:10:45'], '10.20.10.66': ['pot01', 'bc:24:11:20:10:66'], '172.16.10.10': ['web01', 'bc:24:11:ac:10:10'], '10.20.99.21': ['sw-stade01', '00:2a:10:20:99:21'],
  '203.0.113.66': ['un inconnu, sur Internet', ''], '203.0.113.140': ['www.meteo.example', ''], '198.51.100.23': ['maj-pilotes.example', ''], '203.0.113.91': ['un visiteur du site', ''],
};
X.quiEst = ip => (GENS[ip] || [''])[0];
const DNS = '10.20.0.53', APP = '10.20.10.40', WEB = '172.16.10.10', POT = '10.20.10.66', MON = '10.20.0.45', ADM = '10.20.30.51', SCAN = '10.20.0.50', C2 = '198.51.100.23', LOUCHE = '203.0.113.66';
X.IP = { DNS, APP, WEB, POT, MON, ADM, SCAN, C2, LOUCHE };
const net = ip => ip.split('.').slice(0, 3).join('.');
const interne = ip => /^(10\.20\.|172\.16\.10\.)/.test(ip);
const gwMac = ip => { const o = ip.split('.'); return `00:08:a2:${T.hex(+o[1], 2)}:${T.hex(+o[2], 2)}:01`; };
X.gwMac = gwMac;
const macDe = ip => (GENS[ip] && GENS[ip][1]) || 'bc:24:11:00:' + T.hex(+ip.split('.')[2], 2) + ':' + T.hex(+ip.split('.')[3], 2);
const rng = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
X.rng = rng;

// ===================================================================== le conteur : une méthode par sorte d'échange. Les temps sont en secondes.
class Fil {
  constructor(nom) { this.r = rng(hash('fil' + nom)); this.P = []; this.id = 1000 + Math.floor(this.r() * 30000); }
  port() { return 40000 + Math.floor(this.r() * 20000); }
  eth(a, b) { const l = net(a) === net(b); return { src: interne(a) ? macDe(a) : gwMac(b), dst: l || !interne(a) ? macDe(b) : gwMac(a) }; }
  met(t, a, b, x) { this.id = (this.id + 1) & 65535; this.P.push({ t, p: Object.assign({ eth: this.eth(a, b), ip: { src: a, dst: b, ttl: interne(a) ? 64 : 52, id: this.id, df: true } }, x) }); return t; }
  pas(a, b) { return (interne(a) && interne(b) ? 0.0002 : 0.009) * (1 + this.r()); }
  // une connexion complète : dial = [['c' | 's', texte ou { tls }], …]
  tcp(t, a, b, dport, dial, o = {}) {
    const sport = o.sport || this.port(); let cs = Math.floor(this.r() * 4e9), ss = Math.floor(this.r() * 4e9); const C = (f, x = {}) => { this.met(t, a, b, Object.assign({ tcp: { sport, dport, seq: cs, ack: /A/.test(f) ? ss : 0, f } }, x)); }, S = (f, x = {}) => { this.met(t, b, a, Object.assign({ tcp: { sport: dport, dport: sport, seq: ss, ack: cs, f } }, x)); }, d = () => { t += this.pas(a, b); };
    C('S'); cs++; d(); S('SA'); ss++; d(); C('A');
    for (const [q, m, att] of dial) { t += att || 0; d(); const x = typeof m === 'string' ? { data: m } : m, avant = this.P.length; if (q === 'c') C('PA', x); else S('PA', x); const e = T.encoder(this.P[avant].p), n = e.length - 54; if (q === 'c') { cs += n; d(); S('A'); } else { ss += n; d(); C('A'); } }
    if (o.rst) { d(); S('RA'); } else { d(); C('FA'); cs++; d(); S('FA'); ss++; d(); C('A'); } return t;
  }
  // une seule porte essayée, à la manière d'un balayage : fermée, ouverte ou sans réponse
  syn(t, a, b, dport, etat, sport) { sport = sport || this.port(); const cs = Math.floor(this.r() * 4e9), ss = Math.floor(this.r() * 4e9), p = this.pas(a, b); this.met(t, a, b, { tcp: { sport, dport, seq: cs, f: 'S', win: 1024 } }); if (etat === 'filtré') return t; this.met(t + p, b, a, { tcp: { sport: dport, dport: sport, seq: etat === 'ouvert' ? ss : 0, ack: cs + 1, f: etat === 'ouvert' ? 'SA' : 'RA', win: etat === 'ouvert' ? 64240 : 0 } }); if (etat === 'ouvert') this.met(t + 2 * p, a, b, { tcp: { sport, dport, seq: cs + 1, f: 'R', win: 0 } }); return t + 2 * p; }
  dns(t, a, nom, rep = [], o = {}) { const id = Math.floor(this.r() * 65535), sport = this.port(), type = o.type || 'A'; this.met(t, a, DNS, { udp: { sport, dport: 53 }, dns: { id, nom, type } }); this.met(t + this.pas(a, DNS) + (o.lent || 0.004), DNS, a, { udp: { sport: 53, dport: sport }, dns: { id, nom, type, reponse: true, code: o.code || 0, reponses: rep.map(v => ({ type, val: v, ttl: o.ttl || 300 })) } }); return t + 0.01; }
  ping(t, a, b, n = 1) { for (let k = 1; k <= n; k++) { const id = 4000 + Math.floor(this.r() * 900); this.met(t + k - 1, a, b, { icmp: { type: 8, id, seq: k }, data: 'abcdefghijklmnopqrstuvwabcdefghi' }); this.met(t + k - 1 + this.pas(a, b), b, a, { icmp: { type: 0, id, seq: k }, data: 'abcdefghijklmnopqrstuvwabcdefghi' }); } return t + n - 1; }
  arpQ(t, a, b) { this.P.push({ t, p: { eth: { src: macDe(a), dst: 'ff:ff:ff:ff:ff:ff' }, arp: { op: 1, smac: macDe(a), sip: a, tmac: '00:00:00:00:00:00', tip: b } } }); const m = /\.1$/.test(b) ? gwMac(b) : macDe(b); this.P.push({ t: t + 0.0003, p: { eth: { src: m, dst: macDe(a) }, arp: { op: 2, smac: m, sip: b, tmac: macDe(a), tip: a } } }); }
  // réponse ARP que personne n'a demandée : « ip est à mac »
  arpFaux(t, mac, ip, versMac, versIp) { this.P.push({ t, p: { eth: { src: mac, dst: versMac }, arp: { op: 2, smac: mac, sip: ip, tmac: versMac, tip: versIp } } }); }
  http(t, a, b, dport, req, code, corps = '', o = {}) { const R = { 200: 'OK', 302: 'Found', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 500: 'Internal Server Error' }[code]; const [m, u] = req.split(' '); const post = o.post || ''; const q = `${m} ${u} HTTP/1.1\r\nHost: ${o.host || 'materiel.aurora-sport.fr'}\r\nUser-Agent: ${o.ua || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}\r\n${o.xff ? `X-Forwarded-For: ${o.xff}\r\n` : ''}${post ? `Content-Type: application/x-www-form-urlencoded\r\nContent-Length: ${post.length}\r\n` : ''}Accept: */*\r\n\r\n${post}`; const s = `HTTP/1.1 ${code} ${R}\r\nServer: ${o.srv || 'nginx'}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${T.txtO(corps).length}\r\n\r\n${corps}`; return this.tcp(t, a, b, dport, [['c', q], ['s', s]], o); }
  tls(t, a, b, sni, n = 2) { const d = [['c', { tls: { t: 'client', sni } }], ['s', { tls: { t: 'serveur' } }]]; for (let k = 0; k < n; k++) d.push(['c', { tls: { t: 'app', len: 200 + Math.floor(this.r() * 200) } }], ['s', { tls: { t: 'app', len: 500 + Math.floor(this.r() * 700) } }]); return this.tcp(t, a, b, 443, d); }
  ssh(t, a, b, o = {}) { const n = m => ({ data: Array.from({ length: m }, () => 128 + Math.floor(this.r() * 127)) }); const d = [['c', `SSH-2.0-${o.outil || 'OpenSSH_10.0p2 Debian-7'}\r\n`], ['s', 'SSH-2.0-OpenSSH_10.0p2 Debian-7\r\n'], ['c', n(120)], ['s', n(150)], ['c', n(84)], ['s', n(o.ok ? 28 : 52)]]; if (o.ok) for (let k = 0; k < (o.long || 5); k++) d.push(['c', n(36 + Math.floor(this.r() * 30)), 0.4], ['s', n(90 + Math.floor(this.r() * 400))]); return this.tcp(t, a, b, 22, d, { rst: !o.ok }); }
  telnet(t, a, b, l, mdp) { return this.tcp(t, a, b, 23, [['s', 'sw-stade01\r\nUsername: '], ['c', l + '\r\n', 1.2], ['s', 'Password: '], ['c', mdp + '\r\n', 1.6], ['s', '\r\nsw-stade01#'], ['c', 'show running-config\r\n', 0.9], ['s', 'Building configuration...\r\n']]); }
  fin() { return this.P.sort((x, y) => x.t - y.t).map(x => ({ t: Math.round(x.t * 1e6) / 1e6, o: T.encoder(x.p) })); }
}

// ===================================================================== morceaux réutilisés
const page = (t, n = 1) => `<html><head><title>${t}</title></head><body><h1>${t}</h1>${'<li>Ballon de match, taille 5 : disponible</li>'.repeat(n)}</body></html>`;
// une minute de vie normale chez Aurora
function vie(f, t, k = 0) {
  f.arpQ(t + 0.4, ADM, '10.20.30.1'); f.dns(t + 0.9, ADM, 'srv-app01.aurora-sport.fr', [APP]); f.ping(t + 2, MON, APP); f.ping(t + 2.3, MON, WEB);
  f.http(t + 4.1, WEB, APP, 8080, 'GET /catalogue', 200, page('Prêt de matériel', 6), { xff: '203.0.113.91' });
  f.http(t + 6.7, WEB, APP, 8080, k % 2 ? 'GET /recherche?q=chasubles' : 'GET /recherche?q=union+sportive', 200, page('Résultats', 2), { xff: '203.0.113.91' });
  f.dns(t + 9, '10.20.30.63', 'www.meteo.example', ['203.0.113.140']); f.tls(t + 9.2, '10.20.30.63', '203.0.113.140', 'www.meteo.example');
}
const nuit = (f, t, n) => { for (let k = 0; k < n; k++) { f.ping(t + k * 60, MON, APP); f.ping(t + 0.4 + k * 60, MON, WEB); } };
const PORTS = [21, 22, 23, 25, 53, 80, 110, 139, 143, 443, 445, 3306, 3389, 8080];
function balayage(f, t, a, b, ouverts, o = {}) { const sp = f.port(); PORTS.forEach((p, i) => f.syn(t + i * (o.pas || 0.021), a, b, p, ouverts.includes(p) ? 'ouvert' : 'fermé', sp)); return t + PORTS.length * (o.pas || 0.021); }
const force = (f, t, a, b, n, pas, outil = 'libssh2_1.11.1') => { for (let k = 0; k < n; k++) f.ssh(t + k * pas, a, b, { outil }); return t + n * pas; };
const balise = (f, t, a, n, pas, hote = 'maj-pilotes.example') => { for (let k = 0; k < n; k++) { const z = t + k * pas + f.r() * 0.4; f.dns(z, a, hote, [C2], { ttl: 30 }); f.http(z + 0.05, a, C2, 80, `GET /api/etat?id=${X.quiEst(a).replace(/\W/g, '').toUpperCase()}`, 200, 'RAS', { host: hote, ua: 'Mozilla/4.0 (compatible; MSIE 8.0; Windows NT 6.1)', srv: 'Apache' }); } };
const hexa = (f, n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(f.r() * 16)]).join('');
const INJ = "/recherche?q=ballon%27%20UNION%20SELECT%20login,mdp%20FROM%20comptes--%20";
X.INJ = INJ;

// ===================================================================== les captures. d : date de la première trame (UTC), titre et origine pour le lecteur
const jour = (d, h, m, s = 0) => Date.UTC(2028, 2, d, h - 1, m, s); // heure de Paris, mars 2028
X.jour = jour;
const CAP = X.CAPTURES = {
  matin: { d: jour(13, 8, 30), titre: 'Lundi matin, 8 h 30', ou: 'port miroir du cœur de réseau', f(f) { vie(f, 0); vie(f, 14, 1); f.dns(26, '10.20.30.84', 'imp-compta.aurora-sport.fr', ['10.20.30.8']); f.ssh(28, ADM, APP, { ok: true, long: 4 }); f.dns(33, '10.20.30.63', 'www.metoe.example', [], { code: 3 }); } },
  intrus: { d: jour(1, 23, 52), titre: 'Mercredi 1er mars, 23 h 52', ou: 'port miroir, archive de Quentin', f(f) { nuit(f, 0, 1); f.dns(3, MON, 'srv-app01.aurora-sport.fr', [APP]); f.http(5, WEB, APP, 8080, 'GET /catalogue', 200, page('Prêt de matériel', 3), { xff: '203.0.113.91' }); f.ssh(9, '10.20.30.77', APP, { outil: 'libssh2_1.11.1' }); f.http(13, WEB, APP, 8080, 'GET /sante', 200, 'ok', { xff: '203.0.113.91' }); f.ping(16, MON, APP); } },
  nuit12: { d: jour(12, 2, 14), titre: 'Dimanche 12 mars, 2 h 14', ou: 'port miroir du cœur de réseau', f(f) { nuit(f, 1, 3); f.http(8, WEB, APP, 8080, 'GET /sante', 200, 'ok', { xff: '10.20.0.45' }); f.dns(20, MON, 'web01.aurora-sport.fr', [WEB]); f.arpQ(37.2, '10.20.30.77', '10.20.30.1'); balayage(f, 41, '10.20.30.77', APP, [22, 8080]); f.http(52, WEB, APP, 8080, 'GET /catalogue', 200, page('Prêt de matériel', 3), { xff: '203.0.113.91' }); force(f, 74, '10.20.30.77', APP, 9, 4.1); f.http(118, WEB, APP, 8080, 'GET /sante', 200, 'ok', { xff: '10.20.0.45' }); } },
  arp: { d: jour(14, 10, 5), titre: 'Mardi, réseau des bureaux', ou: 'port miroir du switch du siège', f(f) { const M = '9c:5a:44:12:0e:77', V = '9c:5a:44:20:30:63', g = gwMac('10.20.30.1'); f.arpQ(0.5, '10.20.30.63', '10.20.30.1'); f.dns(1.1, '10.20.30.63', 'www.meteo.example', ['203.0.113.140']); f.arpQ(3, ADM, '10.20.30.1'); f.arpQ(5.2, '10.20.30.77', '10.20.30.63'); for (let k = 0; k < 7; k++) { f.arpFaux(8 + k * 2, M, '10.20.30.1', V, '10.20.30.63'); f.arpFaux(8.01 + k * 2, M, '10.20.30.63', g, '10.20.30.1'); } f.dns(12.4, '10.20.30.84', 'materiel.aurora-sport.fr', [WEB]); f.arpQ(17.3, '10.20.30.84', '10.20.30.8'); } },
  clair: { d: jour(14, 10, 20), titre: 'Mardi, deux vieilles connexions', ou: 'port miroir du switch du siège', f(f) { f.dns(0.3, '10.20.30.63', 'imp-compta.aurora-sport.fr', ['10.20.30.8']); f.http(1, '10.20.30.63', '10.20.30.8', 80, 'GET /', 200, '<form method="post" action="/login">', { host: 'imp-compta.aurora-sport.fr', srv: 'GoAhead-Webs' }); f.http(9.4, '10.20.30.63', '10.20.30.8', 80, 'POST /login', 302, '', { host: 'imp-compta.aurora-sport.fr', srv: 'GoAhead-Webs', post: 'user=admin&password=Compta2019' }); f.telnet(14, ADM, '10.20.99.21', 'quentin', 'Ancien-Switch'); f.ssh(26, ADM, APP, { ok: true, long: 2 }); } },
  balise: { d: jour(15, 14, 0), titre: 'Mercredi, huit minutes de l\'atelier', ou: 'réseau de l\'atelier', f(f) { balise(f, 3, '10.20.40.12', 8, 60); f.dns(20, '10.20.40.12', 'www.meteo.example', ['203.0.113.140']); f.tls(20.2, '10.20.40.12', '203.0.113.140', 'www.meteo.example', 3); f.tls(97, '10.20.40.12', '203.0.113.140', 'www.meteo.example', 1); f.tls(341, '10.20.40.12', '203.0.113.140', 'www.meteo.example', 4); } },
  tunnel: { d: jour(15, 14, 30), titre: 'Mercredi, des noms étranges', ou: 'devant le serveur DNS', f(f) { f.dns(0.4, ADM, 'srv-app01.aurora-sport.fr', [APP]); for (let k = 0; k < 18; k++) f.dns(2 + k * 0.45, '10.20.40.12', `${hexa(f, 48)}.t.cdn-stats.example`, [hexa(f, 30)], { type: 'TXT', ttl: 1 }); f.dns(5, '10.20.30.63', 'www.meteo.example', ['203.0.113.140']); f.dns(9, '10.20.30.84', 'billetterie.aurora-sport.fr', [WEB]); } },
  web: { d: jour(14, 16, 40), titre: 'Mardi, derrière le site public', ou: 'entre web01 et srv-app01, après déchiffrement', f(f) { const H = (t, u, c, b = '') => f.http(t, WEB, APP, 8080, 'GET ' + u, c, b || (c === 404 ? '<h1>404</h1>' : page('Résultats', 1)), { xff: LOUCHE, ua: 'Mozilla/5.0 (X11; Linux x86_64) sonde/1.4' }); f.http(0.6, WEB, APP, 8080, 'GET /catalogue', 200, page('Prêt de matériel', 6), { xff: '203.0.113.91' }); ['/admin', '/wp-login.php', '/.env', '/sauvegarde.zip', '/phpmyadmin/'].forEach((u, i) => H(3 + i * 0.7, u, 404)); f.http(8, WEB, APP, 8080, 'GET /recherche?q=union+sportive', 200, page('Résultats', 2), { xff: '203.0.113.91' }); H(11, '/recherche?q=ballon%27', 500, '<h1>Erreur interne</h1>'); H(14, INJ, 200, '<html><body><li>admin:$2y$10$Zr8</li><li>inscriptions:$2y$10$Qm1</li></body></html>'); f.http(17, WEB, APP, 8080, 'GET /recherche?q=chasubles', 200, page('Résultats', 2), { xff: '203.0.113.91' }); } },
  essais: { d: jour(14, 9, 10), titre: 'Trois attaques d\'entraînement', ou: 'jouées exprès par Quentin sur la maquette', f(f) { vie(f, 0); f.telnet(16, '10.20.30.84', '10.20.99.21', 'admin', 'admin'); f.dns(24, '10.20.30.84', 'maj-pilotes.example', [C2]); f.http(24.1, '10.20.30.84', C2, 80, 'GET /pilote.exe', 200, 'MZ', { host: 'maj-pilotes.example' }); force(f, 28, '10.20.30.77', APP, 8, 3.2); vie(f, 55, 1); } },
  // ce qui passe en boucle devant la sonde, selon la mission
  bruit: { d: jour(15, 9, 0), titre: 'Trafic du matin', ou: 'port miroir du cœur de réseau', f(f) { vie(f, 0); balayage(f, 15, SCAN, APP, [22, 8080]); balayage(f, 18, SCAN, '10.20.10.20', [445]); balayage(f, 24, '10.20.30.77', '10.20.10.20', [445], { pas: 0.05 }); vie(f, 30, 1); } },
  // samedi soir, pendant le tournoi
  tournoi: { d: jour(18, 22, 0), titre: 'Samedi 18 mars, 22 h à minuit', ou: 'port miroir du cœur de réseau (extrait)', f(f) {
    const m = (h, mi, s = 0) => (h - 22) * 3600 + mi * 60 + s, A = '10.20.30.84'; [0, 25, 50, 75, 100].forEach((k, i) => vie(f, k * 60 + 20, i));
    balise(f, m(22, 6, 12), A, 3, 60); ['/admin', '/wp-login.php', '/.env', '/phpmyadmin/'].forEach((u, i) => f.http(m(22, 18) + i * 0.8, WEB, APP, 8080, 'GET ' + u, 404, '<h1>404</h1>', { xff: LOUCHE }));
    balayage(f, m(22, 31, 8), A, POT, [22, 80]); f.ssh(m(22, 31, 40), A, POT, { outil: 'libssh2_1.11.1' }); balayage(f, m(22, 33, 2), A, APP, [22, 8080]); balise(f, m(22, 40, 12), A, 2, 60);
    for (let k = 0; k < 11; k++) f.ssh(m(22, 48) + k * 176, A, APP, { outil: 'libssh2_1.11.1' }); f.ssh(m(23, 20, 16), A, APP, { ok: true, outil: 'libssh2_1.11.1', long: 6 });
    balise(f, m(23, 26, 30), APP, 4, 60, 'cdn.maj-pilotes.example'); balise(f, m(23, 41, 12), A, 2, 60); } },
};
const cacheP = {};
X.paquets = nom => cacheP[nom] || (cacheP[nom] = (() => { const f = new Fil(nom); CAP[nom].f(f); return f.fin(); })());
const cacheT = {};
X.analyse = nom => cacheT[nom] || (cacheT[nom] = T.analyser(X.paquets(nom)));
X.capInfo = nom => CAP[nom];
X.Fil = Fil;
// un fichier de capture sur le disque : { pcap: nom, garde?: [numéros], sz }
X.pcapSz = P => P.reduce((n, p) => n + 16 + p.o.length, 24);
X.pcapNode = (nom, garde) => { const P = X.paquets(nom); return { t: 'f', m: 0o644, u: 0, g: 0, c: '', pcap: nom, garde: garde || undefined, sz: X.pcapSz(garde ? garde.map(n => P[n - 1]) : P), bin: true }; };
X.pcapPaquets = n => { const P = X.paquets(n.pcap); return n.garde ? n.garde.map(k => P[k - 1]) : P; };
})(typeof window !== 'undefined' ? window : globalThis);
