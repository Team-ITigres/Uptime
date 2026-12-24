/* Uptime — cours btswifi « Wi-Fi, mobiles et accès au réseau » (BTS SIO SISR, bloc 3) : modèle sans DOM.
   Copie allégée de trois moteurs : propagation radio et bornes (« wifi »), admission 802.1X et RADIUS (« nac »), flotte
   mobile (« intune »). Un seul état L pour tout le cours :
     L.aps, L.ctl    bornes et contrôleur (réseaux Wi-Fi, réseaux, profils RADIUS, appareils bloqués)
     L.sw            sw-etage2, commutateur Catalyst (VLAN, ports, AAA, 802.1X)
     L.fs, L.rad     srv-radius, FreeRADIUS sur Debian (fichiers, service, journal)
     L.devs, L.hosts appareils sans fil et appareils câblés
     L.mdm           gestion des mobiles
   maj(L) recalcule les connexions après chaque changement et note ce qui a bougé dans les journaux. */
(function (G) {
'use strict';
const X = (G.BWF = {});
const clone = o => JSON.parse(JSON.stringify(o));
const two = n => String(n).padStart(2, '0'), pad = (s, n) => String(s).padEnd(n);
const T0 = Date.UTC(2028, 0, 24, 9, 12, 0); // lundi 24 janvier 2028, 9 h 12, heure affichée partout
const JOUR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MOIS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const clk = (L, t) => new Date(T0 + Math.floor((t == null ? L.t : t)) * 1000);
const hms = (L, t) => { const d = clk(L, t); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; };
const hm = (L, t) => hms(L, t).slice(0, 5).replace(':', ' h ');
const jma = (L, t) => { const d = clk(L, t); return `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
const cdate = (L, t) => { const d = clk(L, t); return `${JOUR[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${hms(L, t)} ${d.getUTCFullYear()}`; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const ip2n = s => { const p = String(s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0) >>> 0; };
const macOf = (n, pre = 'bc2411') => pre + hash('btswifi' + n).toString(16).padStart(8, '0').slice(0, 6);
const macSep = (m, s) => m.match(/../g).join(s), macDot = m => m.match(/..../g).join('.');
function ev(L, k, o) { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); }
class Bad extends Error { constructor(...l) { super(l[0]); this.list = l; } }
Object.assign(X, { clone, two, pad, T0, clk, hms, hm, jma, cdate, hash, ip2n, macOf, macSep, macDot, ev, Bad });

// ===================================================================== radio : bandes, canaux, propagation
const C24 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const C5 = [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140]; // France, 5 GHz en intérieur
const PUISS = { 24: { bas: 8, moyen: 14, haut: 20 }, 5: { bas: 11, moyen: 17, haut: 22 } }; // dBm
const NB = b => b === '24' ? '2,4 GHz' : '5 GHz';
const dbm = (r, b) => PUISS[b][r.p === 'auto' ? 'moyen' : r.p];
const dfs = c => c >= 52;
const bloc5 = (c, w) => { const i = C5.indexOf(c), n = w / 20, a = i < 8 ? 0 : 8; const s = a + Math.floor((i - a) / n) * n; return C5.slice(s, s + n); };
const large5 = (c, w) => { while (w > 20 && bloc5(c, w).length < w / 20) w /= 2; return w; };
function chevauche(b, c1, w1, c2, w2) {
  if (b === '24') return Math.abs(c1 - c2) < (w1 + w2) / 10 + 1; // 20 MHz + 20 MHz : il faut 5 numéros d'écart
  const x = bloc5(c1, large5(c1, w1)), y = bloc5(c2, large5(c2, w2)); return x.some(z => y.includes(z));
}
const PLAN = { w: 62, h: 30, nom: 'Siège, deuxième étage', pieces: [[0, 0, 18, 14, 'Accueil de l’étage'], [18, 0, 26, 14, 'Comptabilité'], [44, 0, 18, 14, 'Bureaux partagés'], [0, 14, 20, 16, 'Salle Olympe'], [20, 14, 22, 16, 'Espace commun'], [42, 14, 20, 16, 'Salle de formation']] };
const piece = (x, y) => PLAN.pieces.findIndex(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h);
function murs(x1, y1, x2, y2) { let n = 0, p = piece(x1, y1); for (let i = 1; i <= 12; i++) { const q = piece(x1 + (x2 - x1) * i / 12, y1 + (y2 - y1) * i / 12); if (q !== p) { n++; p = q; } } return Math.min(n, 4); }
const MUR = { 24: 4, 5: 6 }, PL1 = { 24: 40, 5: 46.4 };
const rssi = (b, p, x1, y1, x2, y2) => Math.round(p - PL1[b] - 30 * Math.log10(Math.max(1, Math.hypot(x2 - x1, y2 - y1))) - MUR[b] * murs(x1, y1, x2, y2));
// réseaux des autres : on les entend, on ne les règle pas
const VOISINS = [{ nom: 'Cabinet-Merlin', sec: 'WPA2', b: '24', ch: 6, w: 20, x: 68, y: 6, p: 17, bssid: '9c:c9:eb:41:7a:02' }, { nom: 'Box-3F7A', sec: 'WPA2', b: '24', ch: 11, w: 20, x: -7, y: 24, p: 17, bssid: '34:27:92:0e:3f:7a' }, { nom: 'Cabinet-Merlin', sec: 'WPA2', b: '5', ch: 100, w: 80, x: 68, y: 6, p: 20, bssid: '9c:c9:eb:41:7a:03' }];
const enLigne = (L, a) => a.adopte && !a.panne && bornePort(L, a).ok;
const bornes = L => Object.values(L.aps).filter(a => enLigne(L, a));
// couples d'émetteurs qui se gênent : même bande, canaux qui se recouvrent, et qui s'entendent
function conflits(L, b) {
  const out = [], A = bornes(L).filter(a => a.r[b].on);
  const entend = (p, x1, y1, x2, y2) => rssi(b, p, x1, y1, x2, y2);
  A.forEach((a, i) => {
    const ra = a.r[b];
    A.slice(i + 1).forEach(z => { const rz = z.r[b], s = Math.max(entend(dbm(ra, b), a.x, a.y, z.x, z.y), entend(dbm(rz, b), a.x, a.y, z.x, z.y)); if (s > -86 && chevauche(b, ra.ch, ra.w, rz.ch, rz.w)) out.push({ a: a.nom, z: z.nom, s, ch: [ra.ch, rz.ch] }); });
    VOISINS.filter(v => v.b === b).forEach(v => { const s = entend(v.p, v.x, v.y, a.x, a.y); if (s > -80 && chevauche(b, ra.ch, ra.w, v.ch, v.w)) out.push({ a: a.nom, z: v.nom, s, ch: [ra.ch, v.ch], ext: true }); });
  });
  return out;
}
// meilleur signal en un point, pour le plan
function couverture(L, b, x, y) { let m = -99, q = null; for (const a of bornes(L)) if (a.r[b].on) { const s = rssi(b, dbm(a.r[b], b), a.x, a.y, x, y); if (s > m) { m = s; q = a.nom; } } return { s: m, borne: q }; }
const niveau = s => s >= -60 ? 'tb' : s >= -67 ? 'b' : s >= -75 ? 'm' : 'n';
const NIV = { tb: 'très bon', b: 'bon', m: 'faible', n: 'inutilisable' };
const pct = s => Math.max(1, Math.min(100, 2 * (s + 100)));
function occupation(L, a, b) { let n = 8 + 5 * Object.values(L.devs).filter(d => d.c && d.c.ap === a.nom && d.c.b === b).length; conflits(L, b).forEach(c => { if (c.a === a.nom || c.z === a.nom) n += c.ext ? 14 : 27; }); return Math.min(98, n); }
Object.assign(X, { C24, C5, PUISS, NB, dbm, dfs, bloc5, large5, chevauche, PLAN, piece, rssi, VOISINS, enLigne, bornes, conflits, couverture, niveau, NIV, pct, occupation });

// ===================================================================== réseaux d'Aurora
const VLANS = { 10: 'BUREAUX', 20: 'SERVEURS', 50: 'FORMATION', 70: 'VISITEURS', 99: 'ADMIN' };
const CIBLES = {
  internet: { t: 'Internet', d: 'www.example.org', ip: '192.0.2.80' }, intranet: { t: 'Intranet', d: 'intranet.aurora.local', ip: '10.10.20.80' }, fichiers: { t: 'Serveur de fichiers', d: 'SRV-FICHIERS', ip: '10.10.20.11' },
  imprimante: { t: 'Imprimante de l’étage', d: 'IMP-ETG2', ip: '10.10.10.20' }, admin: { t: 'Contrôleur Wi-Fi', d: 'page d’administration', ip: '10.10.99.5' }, voisin: { t: 'Un autre appareil du même Wi-Fi', d: 'appareil voisin', ip: '' },
};
const PERMIS = { 10: ['internet', 'intranet', 'fichiers', 'imprimante'], 50: ['internet', 'intranet'], 70: ['internet'], 99: ['internet', 'intranet', 'fichiers', 'imprimante', 'admin'], 20: [] };
const RAD_IP = '10.10.20.30', SW_IP = '10.10.99.22', CTL_IP = '10.10.99.5';
Object.assign(X, { VLANS, CIBLES, PERMIS, RAD_IP, SW_IP, CTL_IP });

// ===================================================================== commutateur sw-etage2
const mkPort = o => Object.assign({ desc: '', shut: false, mode: null, acc: 1, native: 1, allowed: null, pf: false, auth: 'force-authorized', pae: false, mab: false, hm: 'single-host', guest: null, fail: null, dead: null, tx: 30, order: null, per: false }, o);
const IFN = [...Array.from({ length: 24 }, (_, i) => 'Gi1/0/' + (i + 1)), 'Gi1/1/1', 'Gi1/1/2', 'Gi1/1/3', 'Gi1/1/4'];
const DEFAUT_PORT = JSON.stringify(mkPort());
function mkSw() {
  const S = { host: 'sw-etage2', vlans: { 1: 'default', 10: 'BUREAUX', 50: 'FORMATION', 70: 'VISITEURS', 99: 'ADMIN' }, ifs: {}, aaa: false, login: null, authz: null, acct: null, sys: false, rad: {}, saved: '', log: [] };
  IFN.forEach(n => { S.ifs[n] = mkPort(); });
  const acc = (n, v, d) => Object.assign(S.ifs[n], { mode: 'access', acc: v, desc: d, pf: true });
  acc('Gi1/0/1', 10, 'PC-ACC02'); acc('Gi1/0/2', 10, 'PC-CPT01'); acc('Gi1/0/3', 10, 'PC-CPT02'); acc('Gi1/0/4', 10, 'IMP-ETG2'); acc('Gi1/0/5', 10, 'Prise murale salle Olympe'); acc('Gi1/0/6', 50, 'PC-FORM01');
  [['Gi1/0/9', 'borne-accueil'], ['Gi1/0/10', 'borne-compta'], ['Gi1/0/11', 'borne-formation']].forEach(([n, d]) => Object.assign(S.ifs[n], { mode: 'trunk', native: 99, allowed: [10, 50, 70, 99], desc: d }));
  Object.assign(S.ifs['Gi1/1/1'], { mode: 'trunk', native: 1, allowed: [10, 50, 70, 99], desc: 'vers sw-coeur' });
  return S;
}
const vtxt = l => { const s = [...l].sort((a, b) => a - b), o = []; for (let i = 0; i < s.length;) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; o.push(j > i ? s[i] + '-' + s[j] : String(s[i])); i = j + 1; } return o.join(','); };
const actif = p => p.mode === 'trunk';
// le port d'une borne : la borne est jointe par le VLAN 99 sans étiquette, ses réseaux passent avec une étiquette
function bornePort(L, a) {
  const S = L.sw, p = S.ifs[a.port]; if (!p || p.shut) return { ok: false, why: 'Le port du commutateur est éteint.' };
  if (p.auth === 'auto' && S.sys) return { ok: false, why: 'Le port exige une authentification 802.1X que la borne ne sait pas donner ici.' };
  const nat = actif(p) ? p.native : p.acc; if (!S.vlans[nat] || (actif(p) && p.allowed && !p.allowed.includes(nat))) return { ok: false, why: `Le VLAN ${nat} n'est pas transporté jusqu'à la borne.` };
  if (nat !== 99) return { ok: false, why: `La borne a reçu une adresse du VLAN ${nat}. Elle cherche le contrôleur dans le VLAN 99.` };
  return { ok: true, why: '' };
}
const borneVlan = (L, a, v) => { const p = L.sw.ifs[a.port]; if (!L.sw.vlans[v]) return false; return actif(p) ? !p.allowed || p.allowed.includes(+v) : p.acc === +v; };
Object.assign(X, { mkPort, IFN, DEFAUT_PORT, vtxt, bornePort, borneVlan });

function runText(L) {
  const S = L.sw, o = ['version 17.12', 'service timestamps log datetime msec', '!', 'hostname ' + S.host, '!'];
  if (S.aaa) { o.push('aaa new-model', '!'); if (S.login) o.push('aaa authentication dot1x default group ' + S.login); if (S.authz) o.push('aaa authorization network default group ' + S.authz); if (S.acct) o.push('aaa accounting dot1x default start-stop group ' + S.acct); o.push('!'); }
  if (S.sys) o.push('dot1x system-auth-control', '!');
  Object.keys(S.vlans).filter(v => +v !== 1).forEach(v => o.push('vlan ' + v, ' name ' + S.vlans[v], '!'));
  IFN.forEach(n => { o.push(...ifText(S, n), '!'); });
  o.push('interface Vlan99', ' ip address 10.10.99.22 255.255.255.0', '!', 'ip default-gateway 10.10.99.1', '!');
  Object.entries(S.rad).forEach(([n, r]) => { o.push('radius server ' + n); if (r.ip) o.push(` address ipv4 ${r.ip} auth-port ${r.auth} acct-port ${r.acct}`); if (r.key) o.push(' key ' + r.key); o.push('!'); });
  o.push('line con 0', 'line vty 0 15', ' login local', ' transport input ssh', '!', 'end'); return o.join('\n');
}
const LONG = n => n.replace(/^Gi/, 'GigabitEthernet').replace(/^Vl/, 'Vlan');
function ifText(S, n) {
  const p = S.ifs[n], o = ['interface ' + LONG(n)], a = (c, t) => { if (c) o.push(' ' + t); };
  a(p.desc, 'description ' + p.desc); a(p.mode !== 'trunk' && p.acc !== 1, 'switchport access vlan ' + p.acc); a(p.native !== 1, 'switchport trunk native vlan ' + p.native); a(p.allowed, 'switchport trunk allowed vlan ' + vtxt(p.allowed || [])); a(p.mode, 'switchport mode ' + p.mode); a(p.shut, 'shutdown');
  a(p.fail, 'authentication event fail action authorize vlan ' + p.fail); a(p.dead, 'authentication event server dead action authorize vlan ' + p.dead); a(p.guest, 'authentication event no-response action authorize vlan ' + p.guest); a(p.hm !== 'single-host', 'authentication host-mode ' + p.hm); a(p.order, 'authentication order ' + p.order); a(p.auth !== 'force-authorized', 'authentication port-control ' + p.auth); a(p.per, 'authentication periodic'); a(p.mab, 'mab'); a(p.pae, 'dot1x pae authenticator'); a(p.tx !== 30, 'dot1x timeout tx-period ' + p.tx); a(p.pf, 'spanning-tree portfast'); return o;
}
const swLog = (L, t) => { L.sw.log.push(`*${MOIS[clk(L).getUTCMonth()]} ${clk(L).getUTCDate()} ${hms(L)}.${String(100 + hash(t + L.sw.log.length) % 900)}: ${t}`); if (L.sw.log.length > 80) L.sw.log.shift(); if (!L.muet && L.R['sw-etage2']) L.R['sw-etage2'].out.push(L.sw.log[L.sw.log.length - 1]); };
const saved = L => L.sw.saved === runText(L);
const save = L => { L.sw.saved = runText(L); ev(L, 'save'); };
Object.assign(X, { runText, ifText, LONG, swLog, saved, save });

// ===================================================================== srv-radius : fichiers de FreeRADIUS 3.2 (Debian 13)
const R3 = '/etc/freeradius/3.0/', F_CL = R3 + 'clients.conf', F_US = R3 + 'mods-config/files/authorize', F_CF = R3 + 'radiusd.conf', F_LOG = '/var/log/freeradius/radius.log';
const CL0 = `# clients.conf : les équipements qui ont le droit d'interroger ce serveur
#
# Un « client » RADIUS n'est pas une personne : c'est une borne ou un commutateur.

client localhost {
	ipaddr = 127.0.0.1
	secret = testing123
	require_message_authenticator = no
	shortname = localhost
}
`;
const US0 = `# authorize : les comptes, et ce que l'on répond pour chacun
#
# nom	Cleartext-Password := "mot de passe"
#	Attribut = valeur,
#	Attribut = valeur
#
# La première ligne commence en colonne 1, les suivantes par une tabulation.
`;
const CF0 = `# radiusd.conf : réglages généraux du serveur
prefix = /usr
logdir = /var/log/freeradius
max_request_time = 30

log {
	destination = files
	file = \${logdir}/radius.log
	# noter chaque connexion acceptée ou refusée
	auth = no
	auth_badpass = no
	auth_goodpass = no
}
`;
X.usr = (n, p, v) => `${n}\tCleartext-Password := "${p}"\n${v ? `\tTunnel-Type = VLAN,\n\tTunnel-Medium-Type = IEEE-802,\n\tTunnel-Private-Group-Id = "${v}"\n` : ''}\n`;
X.cli = (n, ip, s) => `\nclient ${n} {\n\tipaddr = ${ip}\n\tsecret = ${s}\n}\n`;
function installer(L) { const f = { [F_CL]: CL0, [F_US]: US0, [F_CF]: CF0, [R3 + 'certs/README']: 'Certificats du serveur. Celui de demonstration (Snake Oil) doit etre remplace.\n' }; for (const p in f) if (L.fs[p] == null) L.fs[p] = f[p]; if (L.fs[F_LOG] == null) L.fs[F_LOG] = ''; L.rad.inst = true; }
const sansCom = l => l.replace(/(^|\s)#.*$/, '').trimEnd();
function lireClients(t) {
  const out = []; let c = null; const L = t.split('\n'), er = (i, m) => ({ err: { f: F_CL, n: i + 1, m } });
  for (let i = 0; i < L.length; i++) {
    const s = sansCom(L[i]).trim(); if (!s) continue; const o = s.match(/^client\s+(\S+)\s*\{$/);
    if (o) { if (c) return er(i, 'Too many closing braces expected: missing } before this line'); c = { nom: o[1], n: i + 1 }; continue; }
    if (s === '}') { if (!c) return er(i, 'Too many closing braces'); if (!c.ip) return er(c.n - 1, 'No \'ipaddr\' or \'ipv4addr\' or \'ipv6addr\' configuration directive found in client ' + c.nom); if (!c.secret) return er(c.n - 1, 'secret must be at least 1 character long'); out.push(c); c = null; continue; }
    const kv = s.match(/^(\w+)\s*=\s*(.+)$/); if (!kv) return er(i, `Expecting section start brace '{' after "${s.split(/\s+/).slice(0, 2).join(' ')}"`); if (!c) return er(i, 'Unexpected text outside of a section'); const v = kv[2].trim().replace(/^(["'])(.*)\1$/, '$2');
    if (kv[1] === 'ipaddr') { const m = v.match(/^([\d.]+)(?:\/(\d+))?$/), a = m && ip2n(m[1]); if (a == null || (m[2] && +m[2] > 32)) return er(i, `Failed parsing ipaddr value "${v}"`); const l = m[2] ? +m[2] : 32; c.ip = v; c.net = a; c.len = l; } else if (kv[1] === 'secret') c.secret = v;
  }
  return c ? er(L.length - 1, `EOF reached without closing brace for section client starting at line ${c.n}`) : { list: out };
}
function lireComptes(t) {
  const out = []; let u = null, virg = false; const L = t.split('\n'), er = (i, m) => ({ err: { f: F_US, n: i + 1, m } });
  for (let i = 0; i < L.length; i++) {
    const l = sansCom(L[i]); if (!l.trim()) continue;
    if (!/^\s/.test(l)) {
      if (virg) return er(i, 'Parse error (reply) for entry ' + u.nom + ': Unexpected trailing comma'); const m = l.match(/^(?:"([^"]+)"|(\S+))\s*(.*)$/); u = { nom: m[1] || m[2], n: i + 1, rep: {} }; const reste = m[3].trim(); out.push(u); virg = false; if (!reste) { if (u.nom !== 'DEFAULT') return er(i, `Parse error (check) for entry ${u.nom}: No operator found`); continue; }
      for (const a of reste.split(/,\s*(?=(?:[^"]*"[^"]*")*[^"]*$)/)) { const k = a.match(/^([\w-]+)\s*(:=|==|=)\s*(?:"([^"]*)"|(\S+))$/); if (!k) return er(i, `Parse error (check) for entry ${u.nom}: ${/"/.test(a) && (a.match(/"/g).length % 2) ? 'Unterminated string' : 'Expected end of line or comma'}`); const v = k[3] != null ? k[3] : k[4]; if (k[1] === 'Cleartext-Password') { u.pw = v; if (k[2] !== ':=') u.mauvais = true; } else if (k[1] === 'Auth-Type') u.at = v; else return er(i, `Parse error (check) for entry ${u.nom}: Unknown attribute "${k[1]}"`); }
    } else {
      if (!u) return er(i, 'Entry does not begin with a user name'); let s = l.trim(); if (u.fini) return er(i, `Parse error (reply) for entry ${u.nom}: Expected end of line or comma`); virg = /,$/.test(s); if (virg) s = s.slice(0, -1).trim();
      const k = s.match(/^([\w-]+)(?::\d)?\s*(:=|\+=|=)\s*(?:"([^"]*)"|(\S+))$/); if (!k) return er(i, `Parse error (reply) for entry ${u.nom}: Expected end of line or comma`); if (!/^(Tunnel-(Type|Medium-Type|Private-Group-Id)|Reply-Message|Session-Timeout|Fall-Through|Filter-Id)$/i.test(k[1])) return er(i, `Parse error (reply) for entry ${u.nom}: Unknown attribute "${k[1]}"`); u.rep[k[1].toLowerCase()] = k[3] != null ? k[3] : k[4]; if (!virg) u.fini = true;
    }
  }
  if (virg) return er(L.length - 1, `Parse error (reply) for entry ${u.nom}: Unexpected end of file after comma`); return { list: out };
}
const vlanRep = u => { const r = u.rep || {}; return /^(VLAN|13)$/i.test(r['tunnel-type'] || '') && /^(IEEE-802|6)$/i.test(r['tunnel-medium-type'] || '') && /^\d+$/.test(r['tunnel-private-group-id'] || '') ? +r['tunnel-private-group-id'] : null; };
// contrôle de la configuration, comme « freeradius -CX »
function verif(L) { const c = lireClients(L.fs[F_CL] || ''); if (c.err) return c; const u = lireComptes(L.fs[F_US] || ''); if (u.err) return u; return { ok: true, clients: c.list, comptes: u.list, auth: /^\s*auth\s*=\s*yes\b/m.test(L.fs[F_CF] || '') }; }
const rlog = (L, t) => { if (L.fs[F_LOG] == null) return; let s = L.fs[F_LOG] + `${cdate(L)} : ${t}\n`; const n = s.split('\n'); if (n.length > 160) s = n.slice(-140).join('\n'); L.fs[F_LOG] = s; };
function radDemarre(L) { const v = verif(L); L.rad.lance = L.t; if (!v.ok) { L.rad.run = null; L.rad.echec = v.err; ev(L, 'radius', { ok: false }); return false; } L.rad.run = { clients: v.clients, comptes: v.comptes, auth: v.auth, sig: L.fs[F_CL] + L.fs[F_US] }; L.rad.echec = null; rlog(L, 'Info: Ready to process requests'); ev(L, 'radius', { ok: true }); return true; }
const radArrete = L => { if (L.rad.run) rlog(L, 'Info: Exiting normally'); L.rad.run = null; };
// une demande d'accès ; out reçoit les lignes de journal que la demande provoque
function demande(L, q, out) {
  const J = t => out && out.push(t), r = L.rad.run; if (!r || L.rad.coupe) return { r: 'silence', why: 'Le serveur RADIUS ne répond pas.' };
  const n = ip2n(q.de), c = r.clients.find(c => { const m = c.len === 0 ? 0 : (0xffffffff << (32 - c.len)) >>> 0; return ((n & m) >>> 0) === ((c.net & m) >>> 0); });
  if (!c) { J(`Error: Ignoring request to auth address * port 1812 bound to server default from unknown client ${q.de} port ${49152 + hash(q.de) % 9000} proto udp`); return { r: 'silence', why: `Le serveur RADIUS ne connaît pas ${q.de} : il ignore sa demande.` }; }
  if (c.secret !== q.secret) { J(`Info: Dropping packet without response because of error: Received packet from ${q.de} with invalid Message-Authenticator!  (Shared secret is incorrect.)`); return { r: 'silence', why: 'Le secret partagé est différent des deux côtés : la demande est ignorée.' }; }
  const u = r.comptes.find(x => x.nom === q.user) || (q.tls ? null : r.comptes.find(x => x.nom === 'DEFAULT')), num = ++L.rad.n, fin = `(from client ${c.nom} port ${q.port || 0}${q.mac ? ' cli ' + macSep(q.mac, '-').toUpperCase() : ''})`, ko = (m, why) => { if (r.auth) J(`Auth: (${num}) Login incorrect (${m}): [${q.user}] ${fin}`); return { r: 'refus', why, client: c.nom }; };
  if (u && /^reject$/i.test(u.at || '')) return ko('Rejected in post-auth', `Le compte ${q.user} est refusé par une règle du serveur.`);
  if (q.tls) { if (!q.tls.ok) return ko('eap_tls: (TLS) TLS - Alert read:fatal:certificate revoked', 'Le certificat de cet appareil n\'est plus valable.'); if (r.auth) J(`Auth: (${num}) Login OK: [${q.user}] ${fin}`); return { r: 'accord', vlan: u ? vlanRep(u) : null, client: c.nom, user: q.user, rep: u ? u.rep : {} }; }
  if (!u) return ko('No Auth-Type found: rejecting the user via Post-Auth-Type = Reject', `Le serveur RADIUS ne connaît pas le compte ${q.user}.`);
  if (u.pw !== q.pw || u.mauvais) return ko(q.pap ? 'pap: Cleartext password does not match "known good" password' : 'mschap: MS-CHAP2-Response is incorrect', 'Mot de passe refusé par le serveur RADIUS.');
  if (r.auth) J(`Auth: (${num}) Login OK: [${q.user}] ${fin}`); return { r: 'accord', vlan: vlanRep(u), client: c.nom, user: q.user, rep: u.rep };
}
Object.assign(X, { R3, F_CL, F_US, F_CF, F_LOG, installer, lireClients, lireComptes, vlanRep, verif, rlog, radDemarre, radArrete, demande });

// ===================================================================== contrôleur : réseaux Wi-Fi
const SECS = { open: 'Ouvert', wpa2: 'WPA2', wpa23: 'WPA2/WPA3', wpa3: 'WPA3', wpa2e: 'WPA2 Entreprise', wpa3e: 'WPA3 Entreprise' };
const PMF = { open: 'Désactivé', wpa2: 'Désactivé', wpa23: 'Facultatif', wpa3: 'Obligatoire', wpa2e: 'Facultatif', wpa3e: 'Obligatoire' };
const estE = s => /e$/.test(s), estP = s => /^wpa(2|23|3)$/.test(s);
const mkSsid = o => Object.assign({ id: '', nom: '', on: true, sec: 'wpa2', psk: '', net: 10, b24: true, b5: true, iso: false, portail: false, radius: '', dyn: false, cache: false }, o);
function saveSsid(L, f) {
  const e = [], n = (f.nom || '').trim(), autre = L.ctl.ssids.find(s => s.nom === n && s.id !== f.id);
  if (!n) e.push('Donne un nom au réseau.'); else if (unescape(encodeURIComponent(n)).length > 32) e.push('Le nom ne peut pas dépasser 32 octets.'); if (autre) e.push(`Un réseau « ${n} » existe déjà.`);
  if (estP(f.sec) && (String(f.psk).length < 8 || String(f.psk).length > 63)) e.push('Le mot de passe doit compter entre 8 et 63 caractères.'); if (estE(f.sec) && !L.ctl.radius.some(r => r.id === f.radius)) e.push('Choisis un profil RADIUS.'); if (!f.b24 && !f.b5) e.push('Choisis au moins une bande.'); if (!L.ctl.nets.some(x => x.v === +f.net)) e.push('Choisis un réseau existant.');
  if (e.length) throw new Bad(...e);
  const s = mkSsid(Object.assign({}, f, { nom: n, net: +f.net, psk: estP(f.sec) ? f.psk : '', radius: estE(f.sec) ? f.radius : '', dyn: estE(f.sec) && !!f.dyn })), i = L.ctl.ssids.findIndex(x => x.id === f.id);
  if (i < 0) { s.id = 'w' + (++L.ctl.n); L.ctl.ssids.push(s); } else L.ctl.ssids[i] = s; ev(L, 'ssid', { n, neuf: i < 0 }); note(L, 'reglage', `Réseau Wi-Fi « ${n} » ${i < 0 ? 'créé' : 'modifié'} par alternant`); maj(L); return s;
}
function delSsid(L, id) { const s = L.ctl.ssids.find(x => x.id === id); if (!s) return; L.ctl.ssids = L.ctl.ssids.filter(x => x !== s); ev(L, 'ssidsup', { n: s.nom }); note(L, 'reglage', `Réseau Wi-Fi « ${s.nom} » supprimé par alternant`); maj(L); }
function saveNet(L, f) { const e = [], v = +f.v, n = (f.nom || '').trim(); if (!n) e.push('Donne un nom au réseau.'); if (!(v >= 2 && v <= 4009)) e.push('L\'identifiant de VLAN doit être compris entre 2 et 4009.'); if (L.ctl.nets.some(x => x.v === v)) e.push(`Le VLAN ${v} est déjà utilisé par un autre réseau.`); if (e.length) throw new Bad(...e); L.ctl.nets.push({ v, nom: n }); L.ctl.nets.sort((a, b) => a.v - b.v); ev(L, 'net', { v }); maj(L); }
function saveRadius(L, f) { const e = [], n = (f.nom || '').trim(); if (!n) e.push('Donne un nom au profil.'); if (ip2n(f.ip) == null) e.push('L\'adresse du serveur n\'est pas valable.'); if (!(+f.port > 0 && +f.port < 65536)) e.push('Le port n\'est pas valable.'); if (!f.secret) e.push('Le secret partagé est obligatoire.'); if (e.length) throw new Bad(...e); const r = { id: f.id || 'r' + (++L.ctl.n), nom: n, ip: f.ip, port: +f.port, secret: f.secret }, i = L.ctl.radius.findIndex(x => x.id === f.id); if (i < 0) L.ctl.radius.push(r); else L.ctl.radius[i] = r; ev(L, 'profil', { n }); maj(L); return r; }
function delRadius(L, id) { if (L.ctl.ssids.some(s => s.radius === id)) throw new Bad('Ce profil est utilisé par un réseau Wi-Fi. Change d\'abord ce réseau.'); L.ctl.radius = L.ctl.radius.filter(r => r.id !== id); maj(L); }
function regleRadio(L, nom, b, o) { const a = L.aps[nom], r = a.r[b]; Object.assign(r, o); r.ch = +r.ch; r.w = +r.w; if (b === '5') r.w = large5(r.ch, r.w); ev(L, 'radio', { a: nom, b }); note(L, 'reglage', `${nom} : ${NB(b)}, canal ${r.ch}, ${r.w} MHz, puissance ${r.p}`); maj(L); }
function adopter(L, nom) { const a = L.aps[nom], p = bornePort(L, a); if (!p.ok) throw new Bad(p.why); a.adopte = true; ev(L, 'adopte', { a: nom }); note(L, 'borne', `${nom} adoptée, mise à jour, puis en ligne`); maj(L); }
function bloquer(L, m, v) { const B = L.ctl.bloq; if (v && !B.includes(m)) B.push(m); if (!v) L.ctl.bloq = B.filter(x => x !== m); ev(L, 'bloque', { m, v: !!v }); maj(L); }
// page d'accueil des visiteurs : conditions seules, ou bon d'accès à durée limitée
function creeBons(L, n, duree) { const e = []; if (!(n >= 1 && n <= 20)) e.push('Demande entre 1 et 20 bons.'); if (!(duree >= 1 && duree <= 720)) e.push('La durée se donne en heures, entre 1 et 720.'); if (e.length) throw new Bad(...e); const H = L.ctl.hot; for (let i = 0; i < n; i++) { const h = String(hash('bon' + L.id + H.bons.length) % 1e10).padStart(10, '0'); H.bons.push({ code: h.slice(0, 5) + '-' + h.slice(5), duree, t: L.t, par: '' }); } ev(L, 'bons', { n, duree }); L.ver++; }
function accepte(L, nom, code) { const d = L.devs[nom], H = L.ctl.hot; if (H.mode === 'bon') { const b = H.bons.find(x => x.code === String(code || '').trim()); if (!b) return 'Ce code n\'existe pas. Vérifie les dix chiffres.'; if (b.par && b.par !== nom) return 'Ce bon a déjà servi sur un autre appareil.'; if (L.t > b.t + b.duree * 3600) return 'Ce bon a expiré.'; b.par = nom; } d.cg[d.prof.ssid] = 1; ev(L, 'accepte', { d: nom, bon: H.mode === 'bon' }); maj(L); return ''; }
// inscription d'un appareil dans la gestion des mobiles
const INSC = { E: [['complet', 'Entièrement géré', 'Android, appareil d\'Aurora sorti du carton. Un code QR lu à la première mise en route.'], ['auto', 'Inscription automatisée', 'iPhone et iPad achetés par Aurora. Ils se déclarent seuls au premier démarrage.']], P: [['profil', 'Profil professionnel', 'Android personnel. Un espace séparé, marqué d\'une petite mallette.'], ['compte', 'Inscription par compte', 'iPhone personnel. Le salarié ajoute son compte professionnel dans les réglages.']] };
function inscrire(L, f) { const e = []; if (!(f.nom || '').trim()) e.push('Donne un nom à l\'appareil.'); if (!USERS[f.qui]) e.push('Choisis la personne.'); const m = (INSC[f.prop] || []).find(x => x[0] === f.meth); if (!m) e.push('Choisis une méthode d\'inscription.'); const os = ['auto', 'compte'].includes(f.meth) ? 'iOS' : 'Android'; if (m && f.os !== os) e.push(`« ${m[1]} » concerne ${os === 'iOS' ? 'les iPhone et les iPad' : 'les appareils Android'}.`); if (e.length) throw new Bad(...e); const nom = f.nom.trim(), id = 'n' + (++L.mdm.n), dn = nom.toUpperCase().replace(/[^A-Z0-9-]+/g, '-'); if (!L.devs[dn]) L.devs[dn] = mkDev(dn, { os: f.os === 'iOS' ? 'iOS 26' : 'Android 16', qui: `${f.qui}, ${f.prop === 'E' ? 'appareil d\'Aurora' : 'appareil personnel'}`, x: 34, y: 6, user: f.qui, mdp: USERS[f.qui][0], pro: f.prop === 'E' }); L.mdm.mob.push(mkMob({ id, nom, mod: f.os === 'iOS' ? 'iPhone 16' : 'Pixel 9a', os: f.os, osv: f.os === 'iOS' ? '26.2' : '16', prop: f.prop, qui: f.qui, serie: f.prop === 'E' ? 'S' + hash(nom).toString(36).toUpperCase() : 'non collecté', dev: dn, vu: 0, perso: f.prop === 'P', meth: f.meth, apps: f.prop === 'E' ? ['Outlook', 'Teams'] : ['Outlook (professionnel)', 'Teams (professionnel)'] })); ev(L, 'inscrit', { prop: f.prop, meth: f.meth, os: f.os }); mdmMaj(L); return id; }
function note(L, type, t) { L.ctl.log.push({ t: L.t, type, m: t }); if (L.ctl.log.length > 90) L.ctl.log.shift(); }
const ssidBy = (L, n) => L.ctl.ssids.find(s => s.nom === n), radiusBy = (L, id) => L.ctl.radius.find(r => r.id === id);
Object.assign(X, { creeBons, accepte, INSC, inscrire, SECS, PMF, estE, estP, mkSsid, saveSsid, delSsid, saveNet, saveRadius, delRadius, regleRadio, adopter, bloquer, note, ssidBy, radiusBy });

// ===================================================================== connexion d'un appareil sans fil
// profil d'un appareil : { ssid, k: 'open' | 'psk' | 'peap' | 'tls', psk, user, pw, ca (vérifie le serveur) }
const mkDev = (nom, o) => Object.assign({ nom, type: 'telephone', os: 'Android 16', qui: '', x: 20, y: 8, mac: macOf(nom), on: true, w3: true, b5: true, prof: null, cg: {}, n: 100 + hash(nom) % 120, cert: null, pro: true, c: null }, o);
function ecoute(L, d) { // réseaux entendus par un appareil, du plus fort au plus faible
  const o = []; for (const a of bornes(L)) for (const b of ['24', '5']) { if (!a.r[b].on || (b === '5' && !d.b5)) continue; const s = rssi(b, dbm(a.r[b], b), a.x, a.y, d.x, d.y); if (s < -84) continue; for (const w of L.ctl.ssids) if (w.on && (b === '24' ? w.b24 : w.b5)) o.push({ w, a, b, s, ch: a.r[b].ch, bssid: bssid(a, b, w) }); }
  for (const v of VOISINS) { const s = rssi(v.b, v.p, v.x, v.y, d.x, d.y); if (s >= -84 && (v.b !== '5' || d.b5)) o.push({ v, b: v.b, s, ch: v.ch, bssid: v.bssid }); }
  if (L.jumeau && L.jumeau.on) { const j = L.jumeau, s = rssi('5', 20, j.x, j.y, d.x, d.y); if (s >= -84) o.push({ j, b: '5', s, ch: j.ch, bssid: j.bssid }); } return o.sort((p, q) => q.s - p.s);
}
const bssid = (a, b, w) => macSep(a.mac.slice(0, 10) + ((parseInt(a.mac.slice(10), 16) + (b === '5' ? 16 : 0) + (+w.id.slice(1) || 0)) & 255).toString(16).padStart(2, '0'), ':');
function connexion(L, d, out) {
  const N = (why, o) => Object.assign({ ok: false, why }, o); if (!d.on) return N('Le Wi-Fi est coupé sur cet appareil.'); if (d.perdu === 'efface') return N('Appareil réinitialisé : il attend sa mise en route.'); const p = d.prof; if (!p) return N('Aucun réseau enregistré.');
  if (L.ctl.bloq.includes(d.mac)) return N('Cet appareil est bloqué par le contrôleur.', { ssid: p.ssid });
  const e = ecoute(L, d).filter(x => (x.w && x.w.nom === p.ssid) || (x.j && x.j.ssid === p.ssid)); if (!e.length) return N(ssidBy(L, p.ssid) ? `Le réseau ${p.ssid} n'est pas reçu ici.` : `Le réseau ${p.ssid} n'est plus diffusé.`, { ssid: p.ssid });
  const fort = l => l.reduce((a, x) => x.s + (x.b === '5' ? 7 : 0) > a.s + (a.b === '5' ? 7 : 0) ? x : a), vrais = e.filter(x => x.w), prud = p.k === 'tls' || p.ca, m = prud && vrais.length ? fort(vrais) : fort(e), base = { ssid: p.ssid, ap: m.a ? m.a.nom : 'borne inconnue', b: m.b, ch: m.ch, s: m.s, bssid: m.bssid, evite: prud && e.some(x => x.j) };
  if (m.j) return p.k === 'peap' && !p.ca ? N('L\'appareil vient de donner le compte à une borne inconnue, sans vérifier son certificat.', { ...base, piege: true }) : p.k === 'peap' || p.k === 'tls' ? N('Certificat du serveur refusé : ce réseau n\'est pas celui d\'Aurora. Rien n\'a été envoyé.', { ...base, evite: true }) : N('La borne inconnue demande un compte que cet appareil n\'a pas.', base);
  const w = m.w; if (w.sec === 'open' ? p.k !== 'open' : estP(w.sec) ? p.k !== 'psk' : p.k !== 'peap' && p.k !== 'tls') return N('Le profil enregistré ne correspond plus à la sécurité de ce réseau. Il faut l\'oublier, puis le rejoindre.', base);
  if (/^wpa3/.test(w.sec) && !d.w3) return N('Cet appareil ne connaît pas WPA3 : il ne peut pas rejoindre ce réseau.', base); let v = w.net, qui = '';
  if (estP(w.sec) && p.psk !== w.psk) return N('Mot de passe du réseau refusé.', base);
  if (estE(w.sec)) {
    const r = radiusBy(L, w.radius); if (!r) return N('Le réseau n\'a pas de profil RADIUS.', base); if (r.ip !== RAD_IP || r.port !== 1812) return N(`Aucun serveur RADIUS ne répond en ${r.ip}, port ${r.port}.`, { ...base, rad: 'silence' });
    if (p.k === 'peap' && !p.user) return N('Il manque l\'identifiant de la personne.', base); const z = demande(L, p.k === 'tls' ? { de: m.a.ip, secret: r.secret, user: p.user, mac: d.mac, tls: { ok: !!d.cert && d.cert !== 'revoque' } } : { de: m.a.ip, secret: r.secret, user: p.user, pw: p.pw, mac: d.mac }, out);
    base.rad = z.r; if (z.r !== 'accord') return N(z.why, base); qui = p.user; if (w.dyn && z.vlan) v = z.vlan; base.dyn = !!(w.dyn && z.vlan);
  }
  const auth = w.sec === 'wpa23' ? d.w3 ? 'WPA3' : 'WPA2' : SECS[w.sec]; if (!borneVlan(L, m.a, v)) return N(`Pas d'adresse : le VLAN ${v} n'arrive pas jusqu'à ${m.a.nom}.`, { ...base, v, auth, qui }); return { ...base, ok: true, why: '', v, auth, qui, iso: !!w.iso, ip: `10.10.${v}.${d.n}`, portail: !!w.portail && !d.cg[w.nom] };
}
// ===================================================================== connexion d'un appareil câblé (802.1X)
const mkHost = (nom, o) => Object.assign({ nom, type: 'pc', port: '', mac: macOf(nom), on: true, sup: null, n: 20 + hash(nom) % 70, c: null }, o);
function filaire(L, h, out) {
  const S = L.sw, p = S.ifs[h.port], N = (why, o) => Object.assign({ ok: false, why, port: h.port }, o); if (!h.port || !p) return N('Le câble n\'est pas branché.'); if (p.shut) return N('Le port du commutateur est éteint.'); if (!h.on) return N('L\'appareil est éteint.');
  const oui = (v, m, o) => { if (!S.vlans[v]) return N(`Le VLAN ${v} n'existe pas sur le commutateur.`, { m, ...o }); return Object.assign({ ok: true, why: '', port: h.port, v, m, ip: `10.10.${v}.${h.type === 'imprimante' && v === 10 ? 20 : h.n}` }, o); };
  const vp = p.mode === 'trunk' ? p.native : p.acc; if (p.auth === 'force-authorized' || !S.sys) return oui(vp, 'aucune'); if (p.auth === 'force-unauthorized') return N('Le port refuse tout le monde (force-unauthorized).', { m: 'forcé' });
  if (!S.aaa || !S.login) return N('Le commutateur ne sait pas à qui demander : il manque la liste AAA pour 802.1X.', { m: 'dot1x', dem: true }); const srv = Object.entries(S.rad).find(([, r]) => r.ip), parle = !!h.sup && p.pae; if (!parle && !p.mab) return p.guest ? oui(p.guest, 'invité', { invite: true, dem: true }) : N(h.sup ? 'Le port n\'écoute pas 802.1X : il manque dot1x pae authenticator.' : 'L\'appareil ne répond pas aux demandes 802.1X : le port reste fermé.', { m: 'dot1x', muet: !h.sup, dem: true });
  const m = parle ? 'dot1x' : 'mab', user = parle ? h.sup.user : h.mac, q = { de: SW_IP, secret: srv ? srv[1].key : null, user, pw: parle ? h.sup.pw : h.mac, pap: !parle, mac: h.mac, port: 50100 + +h.port.split('/').pop() }, z = !srv ? { r: 'silence', why: 'Aucun serveur RADIUS n\'est déclaré sur le commutateur.' } : srv[1].ip !== RAD_IP || srv[1].auth !== 1812 ? { r: 'silence', why: `Aucun serveur RADIUS ne répond en ${srv[1].ip}, port ${srv[1].auth}.` } : demande(L, q, out);
  const o = { user, rad: z.r, dem: true }; if (z.r === 'silence') return p.dead ? oui(p.dead, m, { ...o, secours: true }) : N(z.why, { m, ...o }); if (z.r === 'refus') return p.fail && parle ? oui(p.fail, m, { ...o, echec: true }) : !parle && p.guest ? oui(p.guest, 'invité', { ...o, invite: true }) : N(z.why, { m, ...o });
  return oui(S.authz && z.vlan ? z.vlan : vp, m, { ...o, dyn: !!(S.authz && z.vlan), ignore: !S.authz && !!z.vlan });
}
// recalcule tout ; n'écrit au journal que ce qui a changé. force = nom d'un appareil qui retente sa chance
function maj(L, force) {
  L.ver = (L.ver || 0) + 1; const sig = c => [c.ok, c.ssid, c.ap, c.v, c.why, c.m, c.port].join('|');
  for (const d of Object.values(L.devs)) { const out = [], c = connexion(L, d, out), chg = !d.c || sig(c) !== sig(d.c); if (chg || force === d.nom) { out.forEach(t => rlog(L, t)); if (!L.muet && c.ssid) note(L, c.ok ? 'client' : 'echec', c.ok ? `${d.nom} connecté à ${c.ssid} par ${c.ap}, VLAN ${c.v}${c.qui ? `, compte ${c.qui}` : ''}` : `${d.nom} : ${c.why}`); if (!L.muet) ev(L, 'conn', { d: d.nom, ok: c.ok, ssid: c.ssid, v: c.v }); } d.c = c; }
  for (const h of Object.values(L.hosts)) { const out = [], c = filaire(L, h, out), chg = !h.c || sig(c) !== sig(h.c); if (chg || force === h.nom) { out.forEach(t => rlog(L, t)); const q = `(${macDot(h.mac)}) on Interface ${h.port} AuditSessionID 16630A0A000000${(hash(h.nom) & 255).toString(16).toUpperCase().padStart(2, '0')}`; if (c.dem && !L.muet) { if (c.rad === 'silence') swLog(L, `%RADIUS-4-RADIUS_DEAD: RADIUS server ${(Object.values(L.sw.rad)[0] || { ip: '0.0.0.0' }).ip}:1812,1813 is not responding.`); swLog(L, c.ok ? `%SESSION_MGR-5-SUCCESS: Switch 1 R0/0: sessmgrd: Authorization succeeded for client ${q}` : `%${c.m === 'mab' ? 'MAB' : 'DOT1X'}-5-FAIL: Switch 1 R0/0: sessmgrd: Authentication failed for client ${q}`); } if (!L.muet) ev(L, 'fil', { d: h.nom, ok: c.ok, v: c.v }); } h.c = c; }
}
// une cible répond-elle à cet appareil, câblé ou non ?
function joint(L, nom, cible) {
  const d = L.devs[nom] || L.hosts[nom], c = d && d.c; if (!c || !c.ok) return { ok: false, why: c ? c.why : 'Appareil inconnu.' }; if (c.portail) return { ok: false, why: 'La page d\'accueil attend que l\'on accepte les conditions.', portail: true };
  if (cible === 'voisin') { const autres = Object.values(L.devs).filter(x => x !== d && x.c && x.c.ok && x.c.ssid === c.ssid && x.c.v === c.v); return c.iso ? { ok: false, why: 'L\'isolation des clients bloque les échanges entre appareils de ce Wi-Fi.' } : { ok: true, why: autres.length ? `${autres[0].nom} répond.` : 'Rien n\'empêcherait un voisin de répondre.' }; }
  const ok = (PERMIS[c.v] || []).includes(cible); return { ok, why: ok ? `${CIBLES[cible].d} répond.` : `Le VLAN ${c.v} n'a pas le droit d'aller vers ${CIBLES[cible].t.toLowerCase()}.` };
}
const essai = (L, nom, cible) => { const r = joint(L, nom, cible); ev(L, 'essai', { d: nom, c: cible, ok: r.ok }); return r; };
const rejoindre = (L, nom, prof) => { const d = L.devs[nom]; d.prof = prof; ev(L, 'profil-app', { d: nom, ssid: prof && prof.ssid }); maj(L, nom); return d.c; };
Object.assign(X, { mkDev, mkHost, ecoute, bssid, connexion, filaire, maj, joint, essai, rejoindre });

// ===================================================================== flotte mobile (MDM)
const PROP = { E: 'Entreprise', P: 'Personnel' }, GROUPES = ['Mobiles Aurora', 'Téléphones personnels', 'Tous les appareils'];
const mkMob = o => Object.assign({ id: '', nom: '', mod: '', os: 'Android', osv: '16', prop: 'E', qui: '', serie: '', code: true, chiffre: true, racine: false, etat: 'ok', vu: 12, dev: '', acts: [], apps: [] }, o);
const mobGroupe = (m, g) => g === 'Tous les appareils' || (g === 'Mobiles Aurora') === (m.prop === 'E');
const vn = s => String(s).split('.').map(Number), vcmp = (a, b) => { const x = vn(a), y = vn(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
function conformite(L, m) {
  if (['efface', 'retire'].includes(m.etat)) return { st: 'hors', l: [] }; const P = L.mdm.regles.filter(r => r.os === m.os && mobGroupe(m, r.groupe)); if (!P.length) return { st: 'na', l: [] };
  const l = []; for (const r of P) { if (r.min) l.push({ t: `Version minimale ${r.min}`, ok: vcmp(m.osv, r.min) >= 0, v: m.osv }); if (r.code) l.push({ t: 'Code de verrouillage', ok: m.code, v: m.code ? 'présent' : 'absent' }); if (r.chiffre) l.push({ t: 'Stockage chiffré', ok: m.chiffre, v: m.chiffre ? 'oui' : 'non' }); if (r.racine) l.push({ t: m.os === 'iOS' ? 'Appareil non débridé' : 'Appareil non rooté', ok: !m.racine, v: m.racine ? 'modifié' : 'd\'origine' }); } return { st: l.every(x => x.ok) ? 'ok' : 'ko', l };
}
function saveRegle(L, f) { const e = []; if (!(f.nom || '').trim()) e.push('Donne un nom à la stratégie.'); if (f.min && !/^\d+(\.\d+){0,2}$/.test(f.min)) e.push('La version minimale s\'écrit avec des chiffres : 15 ou 26.1.'); if (!f.min && !f.code && !f.chiffre && !f.racine) e.push('Exige au moins une condition.'); if (e.length) throw new Bad(...e); const r = Object.assign({ delai: 3 }, f, { nom: f.nom.trim(), id: f.id || 's' + (++L.mdm.n) }), i = L.mdm.regles.findIndex(x => x.id === f.id); if (i < 0) L.mdm.regles.push(r); else L.mdm.regles[i] = r; ev(L, 'regle', { n: r.nom }); mdmMaj(L); return r; }
function saveProfil(L, f) { const e = []; if (!(f.nom || '').trim()) e.push('Donne un nom au profil.'); if (!(f.ssid || '').trim()) e.push('Indique le nom du réseau (SSID).'); if (f.type === 'entreprise' && !f.ca) e.push('Choisis le certificat racine qui sert à vérifier le serveur.'); if (f.type === 'base' && String(f.psk || '').length < 8) e.push('La clé doit compter au moins 8 caractères.'); if (e.length) throw new Bad(...e); const r = Object.assign({}, f, { nom: f.nom.trim(), ssid: f.ssid.trim(), id: f.id || 'p' + (++L.mdm.n) }), i = L.mdm.profils.findIndex(x => x.id === f.id); if (i < 0) L.mdm.profils.push(r); else L.mdm.profils[i] = r; ev(L, 'profilmdm', { n: r.nom }); mdmMaj(L); return r; }
function saveApp(L, f) { const e = []; if (!(f.nom || '').trim()) e.push('Donne un nom à la stratégie.'); if (e.length) throw new Bad(...e); const r = Object.assign({}, f, { nom: f.nom.trim(), id: f.id || 'a' + (++L.mdm.n) }), i = L.mdm.applis.findIndex(x => x.id === f.id); if (i < 0) L.mdm.applis.push(r); else L.mdm.applis[i] = r; ev(L, 'protege', { n: r.nom }); L.ver++; return r; }
// les profils Wi-Fi arrivent sur les appareils gérés : en EAP-TLS, l'appareil reçoit aussi son propre certificat
function mdmMaj(L) { for (const m of L.mdm.mob) { const d = L.devs[m.dev]; if (!d || m.etat === 'retire' || m.etat === 'efface') continue; const p = L.mdm.profils.filter(x => x.os === m.os && mobGroupe(m, x.groupe)).pop(); if (!p) continue; if (p.type === 'base') d.prof = { ssid: p.ssid, k: 'psk', psk: p.psk, mdm: true }; else { if (d.cert !== 'revoque') d.cert = 'ok'; d.prof = { ssid: p.ssid, k: p.eap === 'tls' ? 'tls' : 'peap', user: m.qui, pw: d.mdp || '', ca: true, mdm: true }; } } maj(L); }
// retirer la confiance à un seul appareil : son certificat ne vaut plus rien, les autres continuent
function revoque(L, id) { const m = L.mdm.mob.find(x => x.id === id), d = L.devs[m.dev]; if (!d || d.cert !== 'ok') throw new Bad('Cet appareil n\'a pas de certificat valable.'); d.cert = 'revoque'; ev(L, 'revoque', { m: id }); maj(L); }
X.revoque = revoque;
const ACTES = { sync: 'Synchroniser', verrou: 'Verrouiller à distance', perdu: 'Mode perdu', efface: 'Réinitialiser', retire: 'Mettre hors service' };
function acte(L, id, a) {
  const m = L.mdm.mob.find(x => x.id === id), d = L.devs[m.dev]; if (a === 'perdu' && m.prop !== 'E') throw new Bad('Le mode perdu n\'est proposé que sur un appareil d\'entreprise supervisé.');
  m.acts.unshift({ a, t: L.t }); ev(L, 'acte', { m: id, a, prop: m.prop }); if (a === 'sync') m.vu = 0; if (a === 'verrou') m.etat = m.etat === 'ok' ? 'verrou' : m.etat; if (a === 'perdu') m.etat = 'perdu';
  if (a === 'efface') { m.etat = 'efface'; m.perso = false; if (d) { d.perdu = 'efface'; d.prof = null; d.cert = 'revoque'; } } if (a === 'retire') { m.etat = 'retire'; if (d) { if (d.prof && d.prof.mdm) d.prof = null; d.cert = 'revoque'; } } maj(L);
}
Object.assign(X, { PROP, GROUPES, mkMob, mobGroupe, conformite, saveRegle, saveProfil, saveApp, mdmMaj, ACTES, acte });

// ===================================================================== monde de départ
const mkAp = (nom, x, y, port, ip, r24, r5) => ({ nom, x, y, port, ip, mac: macOf(nom, '78452c'), mod: 'Borne Wi-Fi 7, plafond', adopte: true, panne: false, r: { 24: { on: true, ch: r24[0], w: r24[1], p: r24[2] }, 5: { on: true, ch: r5[0], w: r5[1], p: r5[2] } } });
const VIEUX = { id: 'w1', nom: 'AURORA-WIFI', sec: 'wpa2', psk: 'aurora2019', net: 10 };
const USERS = { 'claire.dubois': ['Grenat-Violon-31', 10], 'marc.olive': ['Tuile-Canard-58', 10], 'thomas.vidal': ['Sucre-Moteur-77', 10], 'ines.morel': ['Lavande-Piston-12', 10], 'formation': ['Craie-Orage-40', 50] };
X.USERS = USERS; X.VIEUX = VIEUX;
function monde() {
  const L = { t: 0, ver: 0, ev: [], ui: {}, R: {}, sw: mkSw(), fs: {}, rad: { inst: false, run: null, enab: false, n: 0, echec: null }, jumeau: null,
    aps: { 'borne-accueil': mkAp('borne-accueil', 9, 6, 'Gi1/0/9', '10.10.99.33', [1, 20, 'moyen'], [36, 40, 'moyen']), 'borne-compta': mkAp('borne-compta', 30, 8, 'Gi1/0/10', '10.10.99.34', [6, 20, 'bas'], [52, 40, 'moyen']), 'borne-formation': mkAp('borne-formation', 53, 20, 'Gi1/0/11', '10.10.99.35', [11, 20, 'moyen'], [44, 40, 'moyen']) },
    ctl: { n: 10, nets: [{ v: 10, nom: 'Bureaux' }, { v: 50, nom: 'Formation' }, { v: 99, nom: 'Administration' }], ssids: [mkSsid(VIEUX)], radius: [], bloq: [], log: [], hot: { mode: 'conditions', duree: 8, bons: [] } },
    devs: {}, hosts: {}, mdm: { n: 0, mob: [], regles: [], profils: [], applis: [] }, doss: { fait: false, concl: '' } };
  const P0 = { ssid: VIEUX.nom, k: 'psk', psk: VIEUX.psk }, D = (n, o) => { L.devs[n] = mkDev(n, Object.assign({ prof: clone(P0) }, o)); };
  D('LT-CLAIRE', { type: 'portable', os: 'Windows 11 25H2', qui: 'Claire, comptabilité', x: 27, y: 5, user: 'claire.dubois' }); D('LT-THOMAS', { type: 'portable', os: 'Windows 11 25H2', qui: 'Thomas, commerce', x: 50, y: 7, user: 'thomas.vidal' });
  D('TEL-INES', { os: 'Android 16', qui: 'Inès, accueil', x: 6, y: 9, user: 'ines.morel' }); D('TEL-KARIM', { os: 'iOS 26', qui: 'Karim, responsable informatique', x: 36, y: 20, user: 'karim.haddad' }); D('TAB-FORM', { type: 'tablette', os: 'iPadOS 26', qui: 'Salle de formation', x: 50, y: 24, user: 'formation' });
  D('LECTEUR-02', { type: 'lecteur', os: 'Android 9', qui: 'Inventaire, lecteur de codes-barres', x: 33, y: 11, w3: false, b5: false }); D('TEL-VISITEUR', { os: 'Android 15', qui: 'Téléphone de test, côté visiteur', x: 14, y: 11, pro: false, prof: null });
  const H = (n, o) => { L.hosts[n] = mkHost(n, o); }; H('PC-ACC02', { port: 'Gi1/0/1' }); H('PC-CPT01', { port: 'Gi1/0/2' }); H('PC-CPT02', { port: 'Gi1/0/3' }); H('IMP-ETG2', { type: 'imprimante', port: 'Gi1/0/4' }); H('PC-FORM01', { port: 'Gi1/0/6' });
  for (const d of Object.values(L.devs)) d.mdp = d.user && USERS[d.user] ? USERS[d.user][0] : ''; return L;
}
// état laissé par une étape du cours, pour que chaque mission parte d'un réseau cohérent
const SECRET = 'Bv7-qLm2-Rt9x-Kp4s', SECRET_SW = 'Hn3-wZt8-Cx5r-Jd6v';
const ETAPE = {
  visiteurs(L) { L.ctl.nets.push({ v: 70, nom: 'Visiteurs' }); L.ctl.nets.sort((a, b) => a.v - b.v); L.ctl.ssids.push(mkSsid({ id: 'w2', nom: 'Aurora-Visiteurs', sec: 'wpa23', psk: 'Bienvenue-au-Stade', net: 70, iso: true, portail: true })); },
  olympe(L) { L.aps['borne-olympe'] = mkAp('borne-olympe', 9, 23, 'Gi1/0/12', '10.10.99.36', [6, 20, 'bas'], [100, 20, 'moyen']); L.aps['borne-olympe'].r[24].on = false; Object.assign(L.sw.ifs['Gi1/0/12'], { mode: 'trunk', native: 99, allowed: [10, 50, 70, 99], desc: 'borne-olympe' }); },
  radius(L, o = {}) { installer(L); L.fs[F_CF] = L.fs[F_CF].replace('auth = no', 'auth = yes'); L.fs[F_CL] += X.cli('bornes', '10.10.99.32/27', SECRET); L.fs[F_US] += '\n' + Object.entries(USERS).filter(([u]) => !(o.sans || []).includes(u)).map(([u, [p, v]]) => X.usr(u, p, v)).join(''); L.rad.enab = true; radDemarre(L); },
  entreprise(L) { L.ctl.radius.push({ id: 'r1', nom: 'srv-radius', ip: RAD_IP, port: 1812, secret: SECRET }); L.ctl.ssids.push(mkSsid({ id: 'w3', nom: 'Aurora', sec: 'wpa2e', net: 10, radius: 'r1', dyn: true })); },
  passage(L) { for (const n of ['LT-CLAIRE', 'LT-THOMAS', 'TEL-INES', 'TAB-FORM']) { const d = L.devs[n]; d.prof = { ssid: 'Aurora', k: 'peap', user: d.user, pw: d.mdp, ca: true }; } },
  dot1x(L) {
    const S = L.sw; S.aaa = true; S.login = S.authz = 'radius'; S.sys = true; S.rad['SRV-RADIUS'] = { ip: RAD_IP, auth: 1812, acct: 1813, key: SECRET_SW }; for (const n of ['Gi1/0/1', 'Gi1/0/2', 'Gi1/0/3']) Object.assign(S.ifs[n], { auth: 'auto', pae: true }); Object.assign(S.ifs['Gi1/0/4'], { auth: 'auto', mab: true }); Object.assign(S.ifs['Gi1/0/5'], { auth: 'auto', pae: true, guest: 70 });
    L.fs[F_CL] += X.cli('sw-etage2', SW_IP, SECRET_SW); L.fs[F_US] += X.usr(L.hosts['IMP-ETG2'].mac, L.hosts['IMP-ETG2'].mac, 10); const s = (h, u) => { L.hosts[h].sup = { user: u, pw: USERS[u][0] }; }; s('PC-ACC02', 'ines.morel'); s('PC-CPT01', 'claire.dubois'); s('PC-CPT02', 'marc.olive'); if (L.rad.run) radDemarre(L);
  },
  flotte(L) {
    const M = o => L.mdm.mob.push(mkMob(o));
    M({ id: 'm1', nom: 'TEL-INES', mod: 'Pixel 9a', qui: 'ines.morel', serie: '47051FDAS001', dev: 'TEL-INES', apps: ['Outlook', 'Teams'] }); M({ id: 'm2', nom: 'TEL-KARIM', mod: 'iPhone 16', os: 'iOS', osv: '26.2', qui: 'karim.haddad', serie: 'F2LX90QKPN', dev: 'TEL-KARIM', apps: ['Outlook', 'Teams', 'Authenticator'] });
    M({ id: 'm3', nom: 'TEL-THOMAS', mod: 'Pixel 9a', osv: '16', qui: 'thomas.vidal', serie: '47051FDAS007', dev: 'TEL-THOMAS', vu: 41, apps: ['Outlook', 'Teams', 'Fichiers clients'] }); M({ id: 'm4', nom: 'LECTEUR-02', mod: 'Lecteur TC21', osv: '9', qui: 'inventaire', serie: 'TC21-0088', dev: 'LECTEUR-02', code: false, apps: ['Inventaire'] });
    M({ id: 'm5', nom: 'TAB-FORM', mod: 'iPad 11', os: 'iOS', osv: '26.2', qui: 'formation', serie: 'DMPYQ1LK2N', dev: 'TAB-FORM', apps: ['Safari'] }); M({ id: 'm6', nom: 'Téléphone de Marc', mod: 'Galaxy A55', osv: '15', prop: 'P', qui: 'marc.olive', serie: 'non collecté', dev: 'TEL-MARC', perso: true, apps: ['Outlook (professionnel)', 'Teams (professionnel)'] }); M({ id: 'm7', nom: 'Téléphone de Paul', mod: 'Redmi 12', osv: '13', prop: 'P', qui: 'paul.rey', serie: 'non collecté', code: false, perso: true, apps: ['Outlook (professionnel)'] });
    L.devs['TEL-THOMAS'] = mkDev('TEL-THOMAS', { qui: 'Thomas, commerce', x: 47, y: 10, user: 'thomas.vidal', mdp: USERS['thomas.vidal'][0] }); L.devs['TEL-MARC'] = mkDev('TEL-MARC', { qui: 'Marc, téléphone personnel', x: 24, y: 9, user: 'marc.olive', mdp: USERS['marc.olive'][0], pro: false });
  },
};
X.SECRET = SECRET; X.SECRET_SW = SECRET_SW; X.ETAPE = ETAPE; X.mkAp = mkAp;

// ===================================================================== cycle de vie
function createLab(spec) {
  const L = monde(); L.id = spec.id; L.muet = true; L.spec = { recette: spec.recette || null, pages: spec.pages || null, consoles: spec.consoles || null }; const n = spec.net || {}; L.t = (n.j || 0) * 86400;
  for (const e of n.etapes || []) ETAPE[e](L); if (n.prep) n.prep(L, X); maj(L); L.sw.saved = n.nonSauve ? '' : runText(L); if (n.apres) { n.apres(L, X); maj(L); }
  L.ev = []; L.ctl.log = [{ t: L.t - 5400, type: 'reglage', m: 'Sauvegarde automatique du contrôleur terminée' }]; L.sw.log = []; for (const r of Object.values(L.R)) r.out.length = 0; L.muet = false; return L;
}
const CLES = ['t', 'ver', 'ev', 'ui', 'sw', 'fs', 'rad', 'jumeau', 'aps', 'ctl', 'devs', 'hosts', 'mdm', 'doss', 'id'];
const snapshot = L => { const o = { v: 1 }; CLES.forEach(k => { o[k] = L[k]; }); return JSON.stringify(o); };
function restore(spec, snap) { const L = createLab(spec); let s = snap; try { if (typeof s === 'string') s = JSON.parse(s); } catch (e) { return L; } if (!s || s.v !== 1 || s.id !== spec.id) return L; CLES.forEach(k => { if (s[k] !== undefined) L[k] = s[k]; }); return L; }
function tick(L, dt) { L.t += Math.min(5000, dt) / 1000; return false; }

// ===================================================================== recette : essais attendus par la mission
const recette = L => (L.spec.recette || []).map(([d, c, att]) => { const r = joint(L, d, c); return { d, c, att, r, bon: r.ok === (att === 'passe') }; });
const recetteOk = L => !!L.doss.fait && recette(L).every(x => x.bon);
const lanceRecette = L => { L.doss.fait = true; const r = recette(L); ev(L, 'recette', { ok: r.every(x => x.bon) }); L.ver++; return r; };
Object.assign(X, { monde, createLab, snapshot, restore, tick, recette, recetteOk, lanceRecette });

// ===================================================================== dossier : matrice des accès, contrôle, charte des mobiles, message
const POP = [['perso', 'Personnel, sur un appareil d\'Aurora'], ['forma', 'Intervenants de la salle de formation'], ['visit', 'Visiteurs'], ['telp', 'Téléphone personnel d\'un salarié, pour Internet'], ['impr', 'Imprimante de l\'étage'], ['born', 'Bornes Wi-Fi']];
const PREUVE = { eap: 'Compte vérifié par RADIUS (802.1X)', mab: 'Adresse MAC connue (MAB)', cle: 'Clé affichée et conditions acceptées', local: 'Port réservé dans un local fermé' };
// ce que le réseau fait vraiment pour chaque population : [VLAN, preuve]
function accesReel(L) {
  const E = L.ctl.ssids.find(s => s.on && estE(s.sec)), V = L.ctl.ssids.find(s => s.on && s.net === 70), c = (L.rad.run || { comptes: [] }).comptes, u = n => { const x = c.find(y => y.nom === n); return E && x && !/^reject$/i.test(x.at || '') ? [E.dyn && vlanRep(x) || E.net, 'eap'] : null; }, P = L.ctl.ssids.find(s => s.on && estP(s.sec) && s.net === 10), h = L.hosts['IMP-ETG2'], b = L.aps['borne-accueil'], v = V && V.sec !== 'open' ? [70, V.portail ? 'cle' : ''] : null;
  return { perso: P ? [10, ''] : u('claire.dubois'), forma: P ? [10, ''] : u('formation'), visit: v, telp: v, impr: h && h.c && h.c.ok ? [h.c.v, h.c.m === 'mab' ? 'mab' : ''] : null, born: [L.sw.ifs[b.port].native, 'local'] };
}
const ecartsMatrice = L => { const r = accesReel(L), m = L.doss.mat || {}; return POP.map(([k, t]) => { const a = m[k] || {}, b = r[k]; return { k, t, dit: a, reel: b, ok: !!b && +a.v === b[0] && a.p === b[1] }; }); };
// contrôle de l'installation : chaque règle a une raison
function controles(L) {
  const S = L.ctl.ssids.filter(s => s.on), R = L.rad.run, cl = R ? R.clients.filter(c => c.nom !== 'localhost') : [], peap = Object.values(L.devs).filter(d => d.prof && d.prof.k === 'peap' && !d.inconnu), P = L.sw.ifs['Gi1/0/5'];
  return [
    { id: 'cle', t: 'Le personnel n\'entre plus avec une clé partagée', ok: S.length > 0 && !S.some(s => (estP(s.sec) || s.sec === 'open') && s.net !== 70), d: 'Un réseau à mot de passe unique mène au réseau des bureaux.', pq: 'Une clé partagée ne dit pas qui entre, et elle part avec chaque personne qui quitte l\'entreprise.' },
    { id: 'visit', t: 'Les visiteurs sont dans leur VLAN, isolés entre eux', ok: S.some(s => s.net === 70) && S.filter(s => s.net === 70).every(s => s.iso && s.portail), d: 'Il manque le réseau visiteurs, son isolation ou sa page d\'accueil.', pq: 'Un appareil inconnu peut être infecté. Il ne doit voir ni les bureaux, ni ses voisins de salle.' },
    { id: 'long', t: 'Les mots de passe de Wi-Fi comptent 14 caractères ou plus', ok: S.filter(s => estP(s.sec)).every(s => s.psk.length >= 14) && !S.some(s => s.sec === 'open'), d: 'Une clé est trop courte, ou un réseau est ouvert.', pq: 'En WPA2, un attaquant peut enregistrer une connexion et essayer des mots de passe chez lui, sans limite.' },
    { id: 'serveur', t: 'Chaque appareil vérifie le certificat du serveur', ok: peap.every(d => d.prof.ca), d: `À corriger : ${peap.filter(d => !d.prof.ca).map(d => d.nom).join(', ')}.`, pq: 'Sans cette vérification, une fausse borne du même nom récolte les comptes.' },
    { id: 'secret', t: 'Les secrets RADIUS sont longs, et différents selon l\'équipement', ok: cl.length > 0 && cl.every(c => c.secret.length >= 16) && new Set(cl.map(c => c.secret)).size === cl.length, d: 'Secret trop court, réutilisé, ou aucun équipement déclaré.', pq: 'Un secret trouvé sur une borne volée ne doit pas ouvrir le reste.' },
    { id: 'trace', t: 'Le serveur RADIUS note les acceptations et les refus', ok: !!R && R.auth, d: 'auth = no dans radiusd.conf, ou service arrêté.', pq: 'Sans journal, impossible de répondre à « qui était connecté hier à 18 h ? ».' },
    { id: 'prise', t: 'La prise de la salle Olympe est contrôlée', ok: !!P.shut || (L.sw.sys && P.auth === 'auto'), d: 'Gi1/0/5 donne le réseau des bureaux à qui s\'y branche.', pq: 'Une salle de réunion est un lieu presque public. Le mur vaut la porte.' },
    { id: 'trunk', t: 'Les ports de borne ne transportent que les VLAN utiles', ok: Object.values(L.aps).every(a => { const p = L.sw.ifs[a.port]; return p.mode === 'trunk' && p.native === 99 && p.allowed && !p.allowed.some(v => ![10, 50, 70, 99].includes(v)); }), d: 'Un port de borne laisse passer tous les VLAN, ou n\'est pas un trunk.', pq: 'Une borne se décroche. Le câble qui pend derrière ne doit pas mener aux serveurs.' },
  ];
}
// charte des appareils personnels : [question, propositions, bonne réponse, explication]
const CHARTE = [
  { k: 'droit', q: 'Qui peut utiliser son téléphone personnel pour le travail ?', o: ['Tout salarié doit installer la messagerie professionnelle sur son téléphone personnel.', 'Le salarié volontaire peut le faire. Aurora fournit un appareil à qui en a besoin et refuse.', 'Personne : tout appareil personnel est interdit dans les locaux.'], a: 1, w: 'C\'est à l\'employeur de fournir les outils nécessaires au travail. L\'usage d\'un appareil personnel reste une possibilité, pas une obligation.' },
  { k: 'voit', q: 'Que peut voir Aurora sur ce téléphone ?', o: ['L\'espace professionnel seulement. Ni les photos, ni les messages, ni la liste des applications privées.', 'Tout le contenu, puisque l\'appareil accède aux données de l\'entreprise.', 'La position du téléphone pendant les heures de travail, par sécurité.'], a: 0, w: 'La CNIL demande de séparer les deux usages. L\'employeur ne peut pas accéder aux éléments privés, ni suivre un salarié en continu.' },
  { k: 'perte', q: 'Que fait Aurora si le téléphone est perdu, ou si la personne part ?', o: ['Elle réinitialise le téléphone à distance.', 'Elle demande au salarié de tout supprimer lui-même, sans contrôle.', 'Elle retire à distance l\'espace professionnel. Le reste n\'est pas touché.'], a: 2, w: 'Effacer tout l\'appareil détruirait des données qui n\'appartiennent pas à Aurora. Ne rien faire laisserait les siennes dehors.' },
  { k: 'secu', q: 'Quelles sécurités demander au salarié ?', o: ['Un code de verrouillage, un système encore mis à jour, et le signalement immédiat d\'une perte.', 'Le code de déverrouillage de son téléphone, remis au service informatique.', 'Aucune : l\'appareil ne nous appartient pas.'], a: 0, w: 'Des exigences simples et proportionnées. Un code ne se donne à personne, pas même au support.' },
  { k: 'info', q: 'Comment ces règles entrent-elles en vigueur ?', o: ['Le service informatique les applique, et répond aux questions s\'il y en a.', 'Elles figurent dans la charte : comité social et économique consulté, chaque salarié informé avant.', 'Un message affiché une fois sur l\'écran suffit.'], a: 1, w: 'Un outil qui permet de contrôler les salariés se présente d\'abord au CSE, s\'il existe, et à chaque personne concernée. Une charte annexée au règlement intérieur a alors une vraie valeur.' },
];
const charteOk = L => CHARTE.every(c => (L.doss.ch || {})[c.k] === c.a) && !!L.doss.chOk;
const MSG = [{ k: 'quand', t: 'Quand cela change', re: /lundi|mardi|mercredi|jeudi|vendredi|demain|\bd[èe]s\b|\b\d{1,2}\s?h|\b\d{1,2}(er)?\s(janvier|f[ée]vrier|mars)/i }, { k: 'nom', t: 'Le nom du nouveau réseau', re: /\bAurora\b/ }, { k: 'geste', t: 'Le geste à faire, avec quel compte', re: /(compte|identifiant|mot de passe)/i }, { k: 'fin', t: 'Ce que devient l\'ancien réseau', re: /AURORA-WIFI|ancien/i }, { k: 'aide', t: 'Où trouver de l\'aide', re: /poste|\b2\d\d\b|appel|support|centre de services/i }, { k: 'court', t: 'Moins de 90 mots', re: { test: t => t.trim().split(/\s+/).length <= 90 && t.trim().length > 60 } }];
// compte rendu d'intervention : quatre rubriques, chacune relue sur ce qu'un collègue y cherche
const CR = [{ k: 'fait', t: 'Ce qui s\'est passé', a: 'Qui a signalé quoi, et quand.', re: /\d{1,2}\s?h|lundi|mardi|mercredi|jeudi|vendredi|matin|soir|hier/i, m: 'Il manque un moment : un jour ou une heure.' }, { k: 'actes', t: 'Ce que j\'ai fait', a: 'Les gestes, dans l\'ordre.', re: /(verrouill|perdu|r[ée]initialis|r[ée]voqu|retir|bloqu|chang|d[ée]sactiv|coup|corrig|remplac|sorti|supprim|cr[ée]|r[ée]tabli)/i, m: 'Il manque un geste précis : verrouiller, révoquer, corriger, changer…' }, { k: 'preuve', t: 'Comment je l\'ai vérifié', a: 'Un essai, un journal, un écran.', re: /(essai|essay|test|journal|v[ée]rifi|refus|constat|recette|affiche|montre)/i, m: 'Il manque la preuve : un essai refusé, une ligne de journal.' }, { k: 'suite', t: 'Ce qui reste à faire', a: 'Et qui s\'en charge.', re: /(L[ée]a|Hugo|Karim|Thomas|Claire|In[èe]s|alternant|je |nous |assurance|plainte|remplac|surveill|rien)/i, m: 'Il manque une suite, même « rien », et un responsable.' }];
const crVerif = c => CR.map(r => { const t = (c || {})[r.k] || ''; return { ...r, ok: t.trim().length >= 25 && r.re.test(t), vide: t.trim().length < 25 }; }), crOk = L => !!L.doss.crVu && crVerif(L.doss.cr).every(r => r.ok);
const msgVerif = t => MSG.map(m => ({ k: m.k, t: m.t, ok: t.trim().length > 0 && m.re.test(t) })), msgSecret = t => /Bv7|Hn3|testing123|aurora2019|-\d\d\b/.test(t) && /mot de passe\s*:|secret/i.test(t);
Object.assign(X, { POP, PREUVE, accesReel, ecartsMatrice, controles, CHARTE, charteOk, MSG, msgVerif, msgSecret, CR, crVerif, crOk });

// parcours d'une connexion, étape par étape, pour la page « Diagnostic » du contrôleur
function diagnostic(L, d) {
  const c = d.c, w = c.ssid && ssidBy(L, c.ssid), E = w && estE(w.sec), O = []; let stop = false; const add = (t, ok, why) => { O.push({ t, ok: stop ? null : ok, why: stop ? '' : why }); if (!ok) stop = true; };
  add('Entendre une borne', !!c.ap, c.ap ? `${c.ap}, ${c.s} dBm, canal ${c.ch}` : c.why); const compat = c.ap && !/profil enregistré|WPA3/.test(c.why); add('S\'accorder sur la sécurité', compat, compat ? w ? SECS[w.sec] : 'réseau inconnu' : c.why);
  if (E) { add('Joindre le serveur RADIUS', c.rad !== 'silence' && !/profil RADIUS/.test(c.why), c.rad === 'silence' ? c.why : 'srv-radius a répondu'); add('Prouver son identité', c.rad === 'accord', c.rad === 'accord' ? `compte ${c.qui || d.prof.user} accepté` : c.why); } else add('Prouver que l\'on connaît la clé', !/Mot de passe/.test(c.why) && !c.piege && !c.evite, /Mot de passe/.test(c.why) ? c.why : 'clé correcte');
  add('Arriver dans son VLAN', c.ok || !/VLAN/.test(c.why), c.ok ? `VLAN ${c.v}, ${VLANS[c.v]}${c.dyn ? ', choisi par RADIUS' : ''}` : c.why); add('Recevoir une adresse', c.ok, c.ok ? c.ip : c.why); if (w && w.portail) add('Accepter les conditions', !c.portail, c.portail ? 'La page d\'accueil attend une réponse.' : 'acceptées'); return O;
}
X.diagnostic = diagnostic;

// ===================================================================== questions posées par les objectifs
X.api = {
  X, ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), dev: (L, n) => (L.devs[n] || L.hosts[n] || {}).c || {}, joint: (L, n, c) => joint(L, n, c).ok, essaye: (L, d, c, ok) => L.ev.some(e => e.k === 'essai' && e.d === d && e.c === c && e.ok === ok),
  cmd: (L, h, re) => L.ev.some(e => e.k === 'cmd' && e.h === h && re.test(e.l)), ssid: ssidBy, port: (L, n) => L.sw.ifs[n], saved, borne: (L, n) => !!L.aps[n] && enLigne(L, L.aps[n]), conflits: (L, b) => conflits(L, b).filter(c => !c.ext),
  trunk: (L, n, l) => { const p = L.sw.ifs[n]; return p.mode === 'trunk' && !p.shut && p.native === 99 && !!p.allowed && vtxt(p.allowed) === l; }, compte: (L, u) => L.rad.run && L.rad.run.comptes.find(x => x.nom === u), client: (L, ip) => { if (!L.rad.run) return null; const n = ip2n(ip); return L.rad.run.clients.find(c => { const m = c.len ? (0xffffffff << (32 - c.len)) >>> 0 : 0; return ((n & m) >>> 0) === ((c.net & m) >>> 0); }) || null; },
  mob: (L, id) => L.mdm.mob.find(m => m.id === id),
};
})(typeof window !== 'undefined' ? window : globalThis);
