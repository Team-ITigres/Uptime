/* Uptime — cours btsvlan : postes Windows (invite de commandes, client SSH), schéma du réseau et adaptateur G.ENGINE.
   La ligne de commande des équipements est dans engine-ios.js et engine-show.js ; un poste peut l'ouvrir à distance par SSH :
   c'est la même session, avec ses vrais refus. X.schema dessine le réseau pour la fenêtre Topologie et pour la console. */
(function (G) {
'use strict';
const X = G.BVL;
if (!X || !X.IOS || !X.IOS.doPing) throw new Error('btsvlan : engine-show.js doit être chargé avant engine.js');
const { ip2n, n2ip, lenOf, maskOf, macWin, epInfo, pingPoste, trajet, porteurs, ev, hash, sshManque, logical, PK, compute } = X;
const { aide, iosPrompt, iosHelp, iosComplete, iosAide } = X.IOS;
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = (s, n) => String(s).padEnd(n);

// ================================================================ poste Windows
function winSession(L, rn) {
  L.R[rn] = L.R[rn] || { out: [] };
  return { L, rn, kind: 'win', sub: null, pending: null, get mode() { return this.sub ? this.sub.mode : 'exec'; }, get noHelpKey() { return !this.sub; } };
}
const apipa = n => { const h = hash(n); return `169.254.${1 + h % 254}.${1 + (h >>> 9) % 254}`; };
const LG = t => { let s = '   ' + t, k = 0; while (s.length < 42) s += k++ % 2 ? ' ' : '.'; return s + ': '; };
const boule = a => a.find(x => x[0] !== '-' && x[0] !== '/');
const WIN = {
  ipconfig(S, a) {
    const L = S.L, d = L.D[S.rn], o = (a[0] || '').toLowerCase(), dh = d.ip === 'dhcp'; if (o && !['/all', '/renew', '/release', '/?'].includes(o)) return `\nErreur : ligne de commande non reconnue ou incomplète.\n\nUtilisation :\n    ipconfig [/all | /renew | /release]`;
    if ((o === '/renew' || o === '/release') && !dh) return '\nConfiguration IP de Windows\n\nL\'opération a échoué, car aucune carte n\'est dans l\'état autorisé pour cette opération.' + aide('l\'adresse de ce poste est fixe : aucun serveur DHCP ne la lui a donnée.');
    if (o === '/renew') compute(L); const e = epInfo(L, 'H:' + S.rn), lie = X.linkOf(L, S.rn, 'eth0'), p = lie && (L.c.P[PK(S.rn, 'eth0')] || {}).up; ev(L, 'ipconfig', { d: S.rn, o });
    const t = ['', 'Configuration IP de Windows', '']; if (o === '/all') t.push(LG('Nom de l\'hôte') + S.rn, LG('Suffixe DNS principal') + 'aurora.local', ''); t.push('', 'Carte Ethernet Ethernet :', '');
    if (!p) return t.concat(LG('Statut du média') + 'Média déconnecté', LG('Suffixe DNS propre à la connexion')).join('\n') + aide('aucun signal : le câble, ou le port du switch d\'en face, est coupé.');
    t.push(LG('Suffixe DNS propre à la connexion') + (dh && e.ip != null ? 'aurora.local' : '')); if (o === '/all') t.push(LG('Description') + 'Intel(R) Ethernet Connection I219-LM', LG('Adresse physique') + macWin(d.mac), LG('DHCP activé') + (dh ? 'Oui' : 'Non'));
    if (o === '/release') return t.concat(LG('Passerelle par défaut')).join('\n');
    if (e.ip == null) return t.concat(LG('Adresse d\'autoconfiguration IPv4') + apipa(S.rn), LG('Masque de sous-réseau') + '255.255.0.0', LG('Passerelle par défaut')).join('\n') + (o === '/renew' ? '\n\nUne erreur s\'est produite lors du renouvellement de l\'interface Ethernet : impossible\nde contacter votre serveur DHCP. La demande a dépassé le délai.' : '') + aide('une adresse en 169.254 : aucun serveur DHCP n\'a répondu à ce poste.');
    t.push(LG('Adresse IPv4') + n2ip(e.ip), LG('Masque de sous-réseau') + n2ip(e.mask), LG('Passerelle par défaut') + (e.gw != null ? n2ip(e.gw) : '')); if (o === '/all' && dh) t.push(LG('Serveur DHCP') + dhcpDe(L, S.rn)); return t.join('\n');
  },
  ping(S, a) {
    const L = S.L, k = a.findIndex(x => /^[-/]n$/i.test(x)), n = k >= 0 ? Math.min(20, Math.max(1, +a[k + 1] || 4)) : 4, dst = a.filter((x, i) => x[0] !== '-' && x[0] !== '/' && i !== k + 1 || (k < 0 && x[0] !== '-' && x[0] !== '/')).pop(); if (!dst) return '\nUtilisation : ping [-n compte] NomCible';
    const cible = L.D[dst.toUpperCase()] ? L.D[dst.toUpperCase()] : null, ip = cible && cible.kind === 'host' ? epInfo(L, 'H:' + cible.name).ip : ip2n(dst); if (ip == null) return `La requête Ping n'a pas pu trouver l'hôte ${dst}. Vérifiez le nom et essayez à nouveau.` + aide('donne une adresse IP, par exemple ping 10.10.10.1');
    const r = pingPoste(L, S.rn, ip), me = epInfo(L, 'H:' + S.rn), t = n2ip(ip); ev(L, 'ping', { d: S.rn, dst: t, ok: !!r.ok, dg: X.degrade(L) }); const o = ['', `Envoi d'une requête 'Ping'  ${t} avec 32 octets de données :`], to = r.to ? r.to.split(':') : ['H'], sauts = r.steps.filter(x => x.k === 'rt').length;
    const ttl = (r.self || to[0] === 'H' ? (L.D[to[1]] && /print|cam|ap/.test(L.D[to[1]].type) ? 64 : 128) : 255) - sauts, inj = r.r === 'arp' ? n2ip(me.ip) : r.r === 'distant' ? n2ip(r.by) : null;
    for (let i = 0; i < n; i++) o.push(r.ok ? `Réponse de ${t} : octets=32 temps${sauts && !i ? '=2 ms' : '<1ms'} TTL=${ttl}` : r.r === 'route' ? 'PING : échec de la transmission. Défaillance générale.' : inj ? `Réponse de ${inj} : Impossible de joindre l'hôte de destination.` : 'Délai d\'attente de la demande dépassé.');
    const recu = r.ok || inj ? n : 0; o.push('', `Statistiques Ping pour ${t}:`, `    Paquets : envoyés = ${n}, reçus = ${recu}, perdus = ${n - recu} (perte ${recu ? 0 : 100}%),`); if (r.ok) o.push('Durée approximative des boucles en millisecondes :', `    Minimum = 0ms, Maximum = ${sauts ? 2 : 0}ms, Moyenne = 0ms`);
    return o.join('\n') + (r.ok ? '' : aide(r.r === 'route' ? 'ce poste n\'a pas d\'adresse utilisable, ou pas de passerelle.' : inj && r.r === 'arp' ? r.gw ? 'la destination est dans un autre réseau, et la passerelle de ce poste ne répond pas.' : 'c\'est ton propre poste qui répond : personne ne porte cette adresse dans son VLAN.' : inj ? `c'est ${inj}, la passerelle, qui répond : elle ne connaît pas ce réseau.` : 'silence complet : la question ou la réponse s\'est perdue en route.'));
  },
  tracert(S, a) {
    const L = S.L, dst = boule(a), ip = dst ? ip2n(dst) : null; if (ip == null) return dst ? `Impossible de résoudre le nom du système cible ${dst}.` : '\nUtilisation : tracert [-d] NomCible'; const r = pingPoste(L, S.rn, ip), o = ['', `Détermination de l'itinéraire vers ${dst} avec un maximum de 30 sauts.`, '']; let i = 0; ev(L, 'tracert', { d: S.rn, dst, ok: !!r.ok });
    const l = t => o.push(`${String(++i).padStart(3)}    <1 ms    <1 ms    <1 ms  ${t}`), perdu = () => o.push(`${String(++i).padStart(3)}     *        *        *     Délai d'attente de la demande dépassé.`);
    for (const s of r.steps.filter(x => x.k === 'rt')) { const x = X.l3ifs(L, s.d).find(z => z.v === s.v); l(x ? n2ip(x.ip) : s.d); } if (r.ok) l(dst); else { perdu(); perdu(); o.push('^C'); return o.join('\n') + aide('le simulateur coupe après deux lignes vides ; en vrai, tu ferais Ctrl+C.'); }
    return o.concat('', 'Itinéraire déterminé.').join('\n');
  },
  arp(S, a) {
    if ((a[0] || '').toLowerCase() !== '-a') return '\nUtilisation : arp -a'; const L = S.L, me = epInfo(L, 'H:' + S.rn); ev(L, 'arp', { d: S.rn }); if (me.ip == null || me.v == null) return 'Aucune entrée ARP trouvée.'; const vus = new Set();
    for (const e of L.ev) if (e.k === 'ping' && e.d === S.rn && e.ok) { const n = ip2n(e.dst); vus.add(X.sameNet(n, me.ip, me.mask) ? n : me.gw); } if (!vus.size) return 'Aucune entrée ARP trouvée.' + aide('ce poste n\'a encore parlé à personne. Fais un ping, puis recommence.');
    const o = ['', `Interface : ${n2ip(me.ip)} --- 0x4`, '  Adresse Internet      Adresse physique      Type']; for (const n of vus) { const p = porteurs(L, n)[0]; if (p) o.push(`  ${pad(n2ip(n), 22)}${pad(macWin(epInfo(L, p.node).mac).toLowerCase(), 22)}dynamique`); } return o.join('\n');
  },
  ssh(S, a) {
    const L = S.L; let u = null; const k = a.indexOf('-l'); if (k >= 0) u = a[k + 1]; let c = a.filter((x, i) => x[0] !== '-' && (k < 0 || i !== k + 1))[0]; if (!c) return 'usage: ssh [-l login_name] destination'; if (c.includes('@')) [u, c] = c.split('@'); u = u || 'alternant';
    const ip = ip2n(c); if (ip == null) return `ssh: Could not resolve hostname ${c}: H\u00f4te inconnu.` + aide('utilise l\'adresse IP de l\'équipement : ssh admin@10.10.99.11'); const r = pingPoste(L, S.rn, ip); if (!r.ok || r.self) return `ssh: connect to host ${c} port 22: Connection timed out` + aide('aucune réponse à cette adresse. Commence par un ping.');
    const dn = r.to.split(':')[1], d = L.D[dn], manque = d.kind === 'host' ? 'cle' : sshManque(L, dn); if (manque === 'cle' || manque === 'transport') return `ssh: connect to host ${c} port 22: Connection refused` + aide('la machine répond, mais elle n\'accepte pas SSH. Sur l\'équipement : show ip ssh, puis la section line vty de show running-config.');
    if (d.rsa < 2048) return 'Bad server host key: Invalid key length' + aide(`la clé de ${dn} est trop courte. Refais-la en 2048 bits.`); const h = L.D[S.rn]; let essais = 0;
    const refus = () => { ev(L, 'ssh', { d: S.rn, to: dn, ok: false, u }); return `${u}@${c}: Permission denied (publickey,keyboard-interactive,password).` + aide('nom ou mot de passe refusé trois fois. Le compte existe-t-il sur l\'équipement, avec login local sur les lignes vty ?'); };
    const mdp = () => ({ ask: `(${u}@${c}) Password: `, secret: true, then: p => { const x = d.users[u]; if (!manque && x && x.pw && x.pw === p) { ev(L, 'ssh', { d: S.rn, to: dn, ok: true, u }); S.sub = X.iosSession(L, dn, { via: 'vty', user: u, mode: x.priv === 15 ? 'priv' : 'exec', from: n2ip(epInfo(L, 'H:' + S.rn).ip) }); S.sub.ip = c; return d.banner ? d.banner + '\n' : ''; } return ++essais < 3 ? mdp() : refus(); } });
    if (h.keys[c]) return mdp(); const emp = 'SHA256:' + btoa64(hash(dn + d.rsa), 43);
    return { out: `The authenticity of host '${c} (${c})' can't be established.\nRSA key fingerprint is ${emp}.\nThis key is not known by any other names.`, ask: 'Are you sure you want to continue connecting (yes/no/[fingerprint])? ', then: x => { if (!/^yes$/i.test(x)) return 'Host key verification failed.' + (/^y$/i.test(x) ? aide('il faut écrire yes en entier.') : ''); h.keys[c] = 1; return Object.assign({ out: `Warning: Permanently added '${c}' (RSA) to the list of known hosts.` }, mdp()); } };
  },
  hostname: S => S.rn, cls: () => ({ clear: true }), exit: () => aide('ce poste reste allumé : change simplement d\'onglet.').trim(),
  help: () => 'Outils utiles sur ce poste :\n  ipconfig            son adresse, son masque, sa passerelle\n  ipconfig /renew     redemander une adresse au serveur DHCP\n  ping 10.10.10.1     cette adresse répond-elle ?\n  tracert 10.10.20.11 par où passe-t-on ?\n  arp -a              les adresses MAC déjà apprises\n  ssh admin@ADRESSE   ouvrir la ligne de commande d\'un équipement à distance\n  cls                 effacer l\'écran',
};
const btoa64 = (h, n) => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let o = ''; for (let i = 0; i < n; i++) { h = Math.imul(h ^ (h >>> 15), 2246822519) + i >>> 0; o += A[h >>> 26]; } return o; };
const dhcpDe = (L, h) => { const l = L.c.lease[h], s = l && L.D[l.srv]; return s ? s.ip.split('/')[0] : ''; };
const AL = { 'ping.exe': 'ping', '/?': 'help', '?': 'help', 'ssh.exe': 'ssh', aide: 'help' };
function winExec(S, line) {
  if (S.pending) { const f = S.pending; S.pending = null; return rend(S, f(line)); }
  const t = line.trim().split(/\s+/).filter(Boolean); if (!t.length) return { out: '' }; const c = t[0].toLowerCase().replace(/^ipconfig\/(.*)$/, (m, x) => { t.splice(1, 0, '/' + x); return 'ipconfig'; }), f = WIN[AL[c] || c];
  if (!f) return { out: `'${t[0]}' n'est pas reconnu en tant que commande interne\nou externe, un programme exécutable ou un fichier de commandes.` + aide(/^(show|sh|enable|en|conf|configure|int|interface|vlan|no|write|wr|reload)$/i.test(c) ? 'cette commande est faite pour un switch ou un routeur. Change d\'onglet, ou connecte-toi avec ssh.' : 'tape help pour voir les outils de ce poste.') };
  return rend(S, f(S, t.slice(1)));
}
function rend(S, o) { if (o && typeof o === 'object') { if (o.then) S.pending = o.then; return { out: o.out || '', ask: o.ask, secret: !!o.secret, clear: o.clear }; } return { out: o || '' }; }

// nombre de câbles d'agrégat coupés : sert à prouver qu'un service tient pendant une panne
X.degrade = L => Object.values(L.c.po).reduce((a, p) => a + (p.up ? Object.values(p.mem).filter(m => m === 'D').length : 0), 0);

// ================================================================ adaptateur commun : équipement en direct, poste, ou équipement à travers SSH
const estIos = d => !!d && (d.kind === 'sw' || d.kind === 'rt');
const session = (L, n) => estIos(L.D[n]) ? X.iosSession(L, n) : winSession(L, n);
const prompt = S => S.kind === 'ios' ? iosPrompt(S) : S.sub ? iosPrompt(S.sub) : 'C:\\Users\\alternant>';
function ios(S, line) { const m = S.mode, q = !!S.pending, r = X.iosExec(S, line); if (r.out && !q) r.out = String(r.out).replace(/\n$/, '') + iosAide(S, line, r.out, m); return r; }
function exec(S, line) {
  line = String(line == null ? '' : line);
  try {
    if (S.kind === 'ios') return ios(S, line); if (!S.sub) return winExec(S, line); const s = S.sub, L = S.L;
    const joint = () => { const ip = ip2n(s.ip); return pingPoste(L, S.rn, ip).ok && L.D[s.rn].rsa; }; if (!joint()) { S.sub = null; return { out: `client_loop: send disconnect: Connection reset` + aide('la session est tombée : l\'équipement n\'est plus joignable à cette adresse.') }; }
    const r = ios(s, line); if (r.fin) S.sub = null; else if (!joint()) { S.sub = null; r.ask = null; r.out = (r.out ? r.out + '\n' : '') + `client_loop: send disconnect: Connection reset` + aide('ta commande vient de couper le chemin qui te portait. En vrai, il faudrait se déplacer avec le câble console.'); } return r;
  } catch (e) { return { out: '% Erreur interne du simulateur : ' + e.message }; }
}
const WC = ['arp -a', 'cls', 'help', 'hostname', 'ipconfig', 'ping', 'ssh', 'tracert'];
function complete(S, line) { const s = S.kind === 'ios' ? S : S.sub; if (s) return iosComplete(s, line); const t = line.trim().toLowerCase(); if (!t || /\s/.test(line)) return null; const o = WC.filter(x => x.startsWith(t)); return o.length === 1 ? o[0] + ' ' : null; }
const help = (S, line) => { const s = S.kind === 'ios' ? S : S.sub; return s ? iosHelp(s, line) : WIN.help(); };
function classify(t) {
  if (/^\[Aide\]/.test(t)) return 'bvl-aide';
  if (/^\*\w{3} +\d+ [\d:.]+: %(PM-4-ERR_DIS|SPANTREE-(2-(BLOCK|ROOTGUARD_BLOCK|RECV_PVID|CHNL)|7)|SW_MATM-4|CDP-4-NATIVE|EC-5-(CANNOT|L3DONT|UNB)|SYS-5-RELOAD)/.test(t)) return 'err'; if (/^\*\w{3} +\d+ [\d:.]+: %/.test(t)) return 'log';
  if (/^\.?!{4,5}$|^Success rate is (100|80) percent|^\[OK\]|^Réponse de .* TTL=|^SSH Enabled|^Itinéraire déterminé/.test(t)) return 'okk';
  if (/^\.{5}$|^Success rate is 0 percent|^Command rejected|^Bad (mask|server)|Impossible de joindre|^Délai d'attente|Défaillance générale|^ssh: |Permission denied|^client_loop|n'est pas reconnu|^SSH Disabled/.test(t)) return 'err'; if (/ (BKN\*|BLK) |err-disabled|\((s|I)\)/.test(t)) return 'chg'; return null;
}

// ================================================================ onglets
function tabInfo(L, rn) {
  const d = L.D[rn]; if (!d) return { ok: false, label: '' };
  if (d.kind === 'host') { const e = epInfo(L, 'H:' + rn); return { ok: e.ip != null && e.v != null, label: e.v == null ? 'pas de lien' : e.ip == null ? `VLAN ${e.v}, sans adresse` : `VLAN ${e.v} · ${n2ip(e.ip)}` }; }
  if (d.kind === 'rt') { const n = X.l3ifs(L, rn).length; return { ok: n > 0, label: n ? `${n} réseau${n > 1 ? 'x' : ''}` : 'aucun réseau' }; }
  const er = Object.values(d.ifs).filter(i => i.err).length; if (er) return { ok: false, label: `${er} port${er > 1 ? 's' : ''} coupé${er > 1 ? 's' : ''}` }; if (Object.values(L.c.storm).some(s => s.ports.some(([x]) => x === rn))) return { ok: false, label: 'boucle !' };
  const v = Object.keys(d.vlans).filter(x => +x !== 1 && !d.vlans[x].unsup).length; return { ok: true, label: X.isSaved(L, rn) ? v ? `${v} VLAN` : 'enregistré' : 'non enregistré' };
}

// ================================================================ schéma du réseau
const COUL = { 1: 0, 10: 1, 20: 2, 50: 3, 70: 4, 99: 5 };
const coul = v => v == null ? 'n' : 'c' + (COUL[v] != null ? COUL[v] : 1 + hash('v' + v) % 6);
// cadre du dessin : au plus près des appareils, pour que les textes restent lisibles dans une petite fenêtre
const VB = pos => { const P = Object.values(pos || {}); if (!P.length) return '0 0 760 400'; const xs = P.map(p => p[0]), ys = P.map(p => SY(p[1])), x0 = Math.min(...xs) - 80, y0 = Math.min(...ys) - 44, w = Math.max(...xs) + 80 - x0; return `${x0} ${y0} ${w} ${Math.max(...ys) + 58 - y0}`; };
const SY = y => Math.round(y * 1.2 + 14);
const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const DESSIN = {
  sw: '<rect x="-31" y="-15" width="62" height="30" rx="6"/><path d="M-19,-5h31l-5,-4M19,5h-31l5,4"/>', dumb: '<rect x="-23" y="-10" width="46" height="20" rx="4"/><circle cx="-12" r="2.5"/><circle cx="-4" r="2.500"/><circle cx="4" r="2.500"/><circle cx="12" r="2.500"/>',
  pc: '<rect x="-17" y="-14" width="34" height="23" rx="3"/><path d="M-8,14h16M0,9v5"/>', srv: '<rect x="-13" y="-17" width="26" height="32" rx="3"/><path d="M-7,-9h14M-7,-2h14M-7,8h4"/>', print: '<path d="M-10,-5v-10h20v10M-10,6h-6v-11h32v11h-6"/><rect x="-10" y="2" width="20" height="12"/>', ap: '<circle r="4"/><path d="M-10,-7a14,14 0 0 0 0,14M10,-7a14,14 0 0 1 0,14M-16,-11a21,21 0 0 0 0,22M16,-11a21,21 0 0 1 0,22"/>',
};
DESSIN.cam = '<rect x="-16" y="-9" width="22" height="18" rx="4"/><path d="M6,-3l10,-6v18l-10,-6"/>';
// état d'un lien : couleur du VLAN d'un poste, trunk, bloqué, boucle, coupé
function etatLien(L, l, v) {
  const P = L.c.P[PK(l.a.d, l.a.p)]; if (!P || !P.up) return { st: 'off' }; const ends = [l.a, l.b], sw = ends.filter(e => L.D[e.d].kind === 'sw'); if (!sw.length) return { st: 'n' };
  const lps = sw.map(e => [e.d, logical(L, e.d, e.p)]); if (lps.some(([d, p]) => Object.values(L.c.storm).some(s => s.ports.some(([a, b]) => a === d && b === p)))) return { st: 'boucle' };
  const V = lps.map(([d, p]) => L.c.V[PK(d, p)]).filter(x => x && x.up); if (!V.length) return { st: 'off' }; const trunk = V.every(x => x.mode === 'trunk');
  if (V.some(x => Object.keys(x.inc).length)) return { st: 'inc' }; const vv = trunk ? v || V[0].vl.find(z => z !== 1) || 1 : V[0].untag;
  if (sw.length === 2 && lps.some(([d, p]) => { const s = X.vstate(L, d, p, vv); return s && s.sts !== 'FWD'; })) return { st: 'bloque', trunk }; if (trunk) return { st: 'trunk', vl: V[0].vl.filter(z => V.every(x => x.vl.includes(z))) }; return { st: V[0].untag == null ? 'n' : coul(V[0].untag), v: V[0].untag };
}
const ROLE = { Root: 'vers la racine', Desg: '', Altn: 'en attente', Back: 'en attente' };
// o = { pos, stp: VLAN dont on montre l'arbre, sel, attr(dn) → attributs, marque: Set de « appareil » ou « d|p~d|p » }
function schema(L, o) {
  const pos = {}; for (const [k, [x, y]] of Object.entries(o.pos || {})) pos[k] = [x, SY(y)]; const RT = o.RT || G.ROUTER_SVG, esc = o.esc || esc0; let s = '', lab = ''; const boxes = [], N = {};
  for (const [dn, [x, y]] of Object.entries(pos)) {
    const d = L.D[dn]; if (!d) continue; let sub = '', root = false, ccl = '';
    if (d.kind === 'sw') { const t = o.stp && (L.c.stp[dn] || {})['v' + o.stp]; root = !!t && t.root === t.bid; sub = root ? 'racine' : d.host !== dn ? 'nom : ' + d.host : d.l3 && d.routing ? 'commute et route' : 'switch'; }
    else if (d.kind === 'rt') sub = d.host !== dn ? 'nom : ' + d.host : 'routeur'; else if (d.kind === 'dumb') sub = 'sans réglage'; else { const e = epInfo(L, 'H:' + dn); sub = e.ip != null ? n2ip(e.ip) : 'pas d\'adresse'; ccl = coul(e.v); }
    N[dn] = { x, y, d, sub, root, ccl }; const g = d.kind === 'host' || d.kind === 'dumb', nw = dn.length * (g ? 7.4 : 8.4) / 2 + 3, sw = sub.length * 6.6 / 2 + 3, ny = g ? 30 : 34; boxes.push([x - (g ? 24 : 34), y - 18, x + (g ? 24 : 34), y + 18], [x - nw, y + ny - 13, x + nw, y + ny + 3], [x - sw, y + ny + 3, x + sw, y + ny + 17]);
  }
  const pairs = {}, place = []; for (const l of L.links) (pairs[[l.a.d, l.b.d].sort().join('~')] ||= []).push(l);
  for (const grp of Object.values(pairs)) grp.forEach((l, gi) => {
    const A = pos[l.a.d], B = pos[l.b.d]; if (!A || !B) return; const off = (gi - (grp.length - 1) / 2) * 14, dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len * off, ny = dx / len * off, x1 = A[0] + nx, y1 = A[1] + ny, x2 = B[0] + nx, y2 = B[1] + ny;
    const e = etatLien(L, l, o.stp), hot = o.marque && o.marque.has([PK(l.a.d, l.a.p), PK(l.b.d, l.b.p)].sort().join('~')); s += `${hot ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="bvl-hot"/>` : ''}<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="bvl-lk ${e.st}"/>`; if (e.st === 'trunk') s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="bvl-lk2"/>`;
    for (const [z, ox, oy, sg] of [[l.a, x1, y1, 1], [l.b, x2, y2, -1]]) { const d = L.D[z.d]; if (d.kind !== 'sw' && d.kind !== 'rt') continue; const i = d.ifs[z.p], lp = d.kind === 'sw' ? logical(L, z.d, z.p) : z.p; let t2 = '';
      if (i.err) t2 = 'coupé : ' + i.err; else if (i.shut) t2 = 'éteint'; else if (o.stp && d.kind === 'sw' && l.a.d !== l.b.d) { const x = X.vstate(L, z.d, lp, o.stp); if (x) t2 = x.inc ? 'incohérent' : ROLE[x.role] + (x.sts === 'BLK' && !ROLE[x.role] ? 'bloqué' : ''); if (L.D[l.a.d].kind === 'host' || L.D[l.b.d].kind === 'host') t2 = ''; }
      place.push({ ox, oy, ux: sg * dx / len, uy: sg * dy / len, len, t1: z.p + (lp !== z.p ? ' · ' + lp : ''), t2, bad: /coup|éteint|attente|incoh|bloq/.test(t2), gi }); }
  });
  const pl = [];
  for (const t of place) {
    const w = Math.max(t.t1.length, t.t2.length) * 6.7 / 2 + 3, h = t.t2 ? 26 : 14; let best = null, bn = 1e9;
    for (let d = 28 + t.gi * 2; d <= t.len - 26 && bn; d += 3) for (const q of [0, 13, -13]) { const cx = t.ox + t.ux * d - t.uy * q, cy = t.oy + t.uy * d + t.ux * q, b = [cx - w, cy - 7, cx + w, cy - 7 + h], n = boxes.filter(z => hit(z, b)).length * 2 + pl.filter(z => hit(z, b)).length + (d > t.len / 2 ? .5 : 0) + (q ? .25 : 0); if (n < bn) { bn = n; best = [cx, cy, b]; if (!n) break; } }
    if (!best) { const d = t.len / 2, cx = t.ox + t.ux * d, cy = t.oy + t.uy * d; best = [cx, cy, [cx - w, cy - 7, cx + w, cy - 7 + h]]; } pl.push(best[2]); const [cx, cy, b] = best;
    lab += `<rect x="${(b[0] + 1).toFixed(1)}" y="${(b[1] + 1).toFixed(1)}" width="${(b[2] - b[0] - 2).toFixed(1)}" height="${h - 1}" rx="3" class="bvl-tbg"/><text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" class="tif">${esc(t.t1)}</text>${t.t2 ? `<text x="${cx.toFixed(1)}" y="${(cy + 16).toFixed(1)}" class="tif ${t.bad ? 'bvl-bad' : 'bvl-role'}">${esc(t.t2)}</text>` : ''}`;
  }
  s += lab; const st = Object.keys(L.c.storm), [vx, vy, vw] = VB(o.pos).split(' ').map(Number); if (st.length) s += `<text x="${vx + vw / 2}" y="${vy + 16}" class="bvl-storm">Boucle : le VLAN ${st.join(', ')} est saturé</text>`; else if (o.stp) s += `<text x="${vx + 6}" y="${vy + 16}" class="tarl bvl-cap">Spanning tree du VLAN ${o.stp}</text>`;
  for (const [dn, { x, y, d, sub, root, ccl }] of Object.entries(N)) {
    const g = d.kind === 'host' || d.kind === 'dumb', ny = g ? 30 : 34, w = Math.max(dn.length * (g ? 7.4 : 8.4), sub.length * 6.6) + 6;
    s += `<g class="tnode ${o.sel === dn ? 'sel' : ''} ${o.attr(dn) ? '' : 'bvl-fixe'} ${o.marque && o.marque.has(dn) ? 'bvl-mq' : ''}" ${o.attr(dn)}><circle cx="${x}" cy="${y + 6}" r="${g ? 27 : 38}" fill="transparent"/><rect x="${x - w / 2}" y="${y + ny - 13}" width="${w}" height="30" rx="4" class="bvl-tbg"/>${d.kind === 'rt' ? RT(x, y, 22, '') : `<g transform="translate(${x},${y})" class="bvl-dv ${d.kind} ${root ? 'root' : ''} ${ccl}">${DESSIN[d.kind === 'host' ? d.type : d.kind] || DESSIN.pc}</g>`}<text x="${x}" y="${y + ny}" class="tnm ${g ? 'sm' : ''}">${esc(dn)}</text><text x="${x}" y="${y + ny + 13}" class="trid">${esc(sub)}</text></g>`;
  }
  return s;
}
function drawTopo(svg, lab, L, sel, RT, esc) {
  if (svg.getAttribute && svg.getAttribute('viewBox') !== VB(lab.pos)) svg.setAttribute('viewBox', VB(lab.pos)); L.pos = lab.pos;
  svg.innerHTML = schema(L, { pos: lab.pos, stp: lab.stp, sel, RT, esc, attr: dn => (lab.routers || {})[dn] ? `data-r="${dn}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${dn}"` : '' });
}
const legend = '<span class="bvl-lg c1">une couleur par VLAN</span><span class="bvl-lg trunk">trunk : plusieurs VLAN</span><span class="bvl-lg bloque">en attente (spanning tree)</span><span class="bvl-lg off">éteint ou coupé</span>';

Object.assign(X, { schema, coul, VB, etatLien });
const poser = (L, spec) => { L.pos = spec.pos || {}; L.stpv = spec.stp || null; return L; }; // positions du schéma, VLAN de l'arbre affiché
X.engine = G.ENGINE = {
  createLab: spec => { const L = poser(X.createLab(spec), spec), n = spec.net || {}; L.t = (n.j || 0) * 86400; if (n.page) L.ui.route = n.page; if (n.apres) { L.quiet = true; n.apres(L); L.quiet = false; } return L; },
  snapshot: X.snapshot, restore: (spec, s) => poser(X.restore(spec, s), spec), tick: X.tick, api: X.api,
  session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo, consoles: L => X.consoles ? X.consoles(L) : [],
};
})(typeof window !== 'undefined' ? window : globalThis);
