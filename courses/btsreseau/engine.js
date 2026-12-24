/* Uptime — cours « Le réseau, de zéro » : l'invite de commandes de Windows 11 (sorties en français, comme sur un poste
   français) et l'adaptateur G.ENGINE. Chaque commande agit sur le modèle de sim.js : rien n'est écrit d'avance.
   Quand un outil affiche une erreur, le message d'origine est conservé et une ligne « Aide : » l'explique dessous. */
(function (G) {
'use strict';
const X = G.RZ;
if (!X || !X.schema) throw new Error('btsreseau : sim.js et console-plan.js doivent être chargés avant engine.js');
const DOSSIER = 'C:\\Intervention', AIDE = '  Aide : ';
const poste = S => S.L.D[S.nom];
const ms = v => (v < 1 ? '<1ms' : '=' + Math.round(v) + ' ms');
const maj = m => String(m).toUpperCase();
const pts = (t, n) => { let s = t; for (let k = 0; s.length < n - 1; k++) s += k % 2 ? ' ' : '.'; return s + ':'; };
// Aligne un libellé sur les pointillés de Windows : « Adresse IPv4. . . . . . . : »
const lg = (t, v, n = 40) => '   ' + pts(t, n) + ' ' + v;
const ll6 = mac => { const h = X.hachage(mac), k = X.hachage(mac + 'x'); return `fe80::${(h >>> 16).toString(16)}:${(h & 65535).toString(16)}:${(k >>> 16).toString(16)}:${(k & 65535).toString(16)}%12`; };

// ================================================================ découpage d'une ligne : &&, &, |, >, >>, guillemets
function decouper(ligne) {
  const seg = [{ op: '', cmd: '', tubes: [], vers: null }]; let i = 0, g = false; let cur = seg[0]; const dernier = () => cur.tubes.length ? cur.tubes[cur.tubes.length - 1] : null;
  const ajouter = c => { if (cur.vers) cur.vers.f += c; else if (dernier()) dernier().cmd += c; else cur.cmd += c; };
  while (i < ligne.length) {
    const c = ligne[i]; if (c === '"') { g = !g; ajouter(c); i++; continue; } if (g) { ajouter(c); i++; continue; }
    if (c === '^' && i + 1 < ligne.length) { ajouter(ligne[i + 1]); i += 2; continue; }
    if (c === '&') { const d = ligne[i + 1] === '&'; cur = { op: d ? '&&' : '&', cmd: '', tubes: [], vers: null }; seg.push(cur); i += d ? 2 : 1; continue; }
    if (c === '|') { cur.tubes.push({ cmd: '' }); i++; continue; }
    if (c === '>') { const d = ligne[i + 1] === '>'; cur.vers = { f: '', ajout: d }; i += d ? 2 : 1; continue; }
    ajouter(c); i++;
  }
  return seg;
}
const mots = s => (s.match(/(?:[^\s"]+|"[^"]*")+/g) || []).map(x => x.replace(/"/g, ''));

// ================================================================ commandes. Chaque commande renvoie { out, aide?, ko? }
const CMD = {};
const cmd = (noms, aide, fn) => noms.split(' ').forEach((n, i) => { CMD[n] = { fn, aide, cache: i > 0 }; });

// ---------------------------------------------------------------- ipconfig
const AIDE_IPC = `
UTILISATION :
    ipconfig [/allcompartments] [/? | /all |
                                 /renew [carte] | /release [carte] |
                                 /flushdns | /displaydns | /registerdns ]

Options :
       /?               Afficher ce message d'aide
       /all             Afficher les informations de configuration complètes
       /release         Libérer l'adresse IPv4 pour la carte spécifiée
       /renew           Renouveler l'adresse IPv4 pour la carte spécifiée
       /flushdns        Vider le cache de résolution DNS
       /displaydns      Afficher le contenu du cache de résolution DNS`;
function ipconfigTexte(L, d, tout) {
  const c = X.conf(d), k = X.lienDe(L, d.nom), b = d.nic.bail, o = ['', 'Configuration IP de Windows', ''];
  if (tout) o.push(lg('Nom de l\'hôte ', d.nom, 36), lg('Suffixe DNS principal ', '', 36), lg('Type de noeud', 'Hybride', 36), lg('Routage IP activé ', 'Non', 36), lg('Proxy WINS activé ', 'Non', 36), ...(c.domaine ? [lg('Liste de recherche du suffixe DNS', c.domaine, 36)] : []));
  o.push('', 'Carte Ethernet Ethernet :', '');
  if (!k.ok) o.push(lg('Statut du média', 'Média déconnecté'));
  o.push(lg('Suffixe DNS propre à la connexion', k.ok && c.domaine ? c.domaine : ''));
  if (tout) o.push(lg('Description', 'Carte Ethernet Gigabit intégrée'), lg('Adresse physique ', maj(d.nic.mac)), lg('DHCP activé', d.nic.mode === 'dhcp' ? 'Oui' : 'Non'), lg('Configuration automatique activée', 'Oui'));
  if (k.ok) {
    const p = tout ? '(préféré)' : ''; o.push(lg('Adresse IPv6 de liaison locale', ll6(d.nic.mac) + p));
    if (c.ip) o.push(lg(c.source === 'apipa' ? 'Adresse d\'autoconfiguration IPv4 ' : 'Adresse IPv4', c.ip + p), lg('Masque de sous-réseau', c.masque));
    if (tout && b && c.source === 'dhcp') o.push(lg('Bail obtenu', X.dateLongue(b.t)), lg('Bail expirant', X.dateLongue(b.t + b.duree * 1000)));
    o.push(lg('Passerelle par défaut', c.gw || '')); if (tout) { if (c.source === 'dhcp') o.push(lg('Serveur DHCP ', c.serveur)); if (c.dns.length) o.push(lg('Serveurs DNS', c.dns[0]), ...c.dns.slice(1).map(x => ' '.repeat(44) + x)); o.push(lg('NetBIOS sur Tcpip', 'Activé')); }
  }
  return o.join('\n');
}
cmd('ipconfig', 'Affiche les réglages réseau du poste (/all, /release, /renew, /flushdns, /displaydns)', (S, a) => {
  const L = S.L, d = poste(S), o = (a[0] || '').toLowerCase().replace(/^-/, '/'), tete = '\nConfiguration IP de Windows\n';
  if (!o || o === '/all') { X.ev(L, 'ipconfig', { d: d.nom, tout: !!o }); const c = X.conf(d); return { out: ipconfigTexte(L, d, !!o), aide: !X.lienDe(L, d.nom).ok ? '« Média déconnecté » : la carte ne sent aucun signal. Cherche du côté du câble, de la prise ou du switch.' : c.source === 'apipa' ? 'une adresse en 169.254 est une adresse de secours : aucun serveur DHCP n\'a répondu.' : '' }; }
  if (o === '/?') return { out: AIDE_IPC };
  if (o === '/release' || o === '/renew') {
    const r = o === '/renew' ? X.bail(L, d, {}) : X.rendre(L, d); if (r.ok) return { out: ipconfigTexte(L, d, false) };
    if (r.err === 'manuel') return { ko: 1, out: tete + '\nL\'opération a échoué, car aucune carte n\'est dans l\'état autorisé pour \ncette opération.', aide: 'cette carte est réglée à la main. Il faut d\'abord la repasser en automatique (DHCP).' };
    if (r.err === 'media') return { ko: 1, out: tete + '\nImpossible d\'effectuer une opération sur Ethernet lorsque son média est déconnecté.', aide: 'le lien est éteint : vérifie d\'abord le câble.' };
    if (r.err === 'rien') return { ko: 1, out: tete + '\nImpossible d\'effectuer une opération sur Ethernet : l\'adresse a déjà été libérée.', aide: 'redemande une adresse avec ipconfig /renew.' };
    return { ko: 1, out: tete + '\nUne erreur s\'est produite lors du renouvellement de l\'interface Ethernet : impossible de contacter votre serveur DHCP. La demande a dépassé le délai imparti.', aide: 'personne n\'a répondu à la demande d\'adresse. Le poste se donne une adresse de secours en 169.254.' };
  }
  if (o === '/flushdns') { d.cdns = {}; X.ev(L, 'flushdns', { d: d.nom }); return { out: tete + '\nCache de résolution DNS vidé.' }; }
  if (o === '/displaydns') { const E = Object.entries(d.cdns); X.ev(L, 'displaydns', { d: d.nom }); return { out: tete + (E.length ? E.map(([n, e]) => `\n    ${n}\n    ----------------------------------------\n` + (e.err ? '    Le nom n\'existe pas.' : `    Nom d'enregistrement. : ${n}\n    Type d'enregistrement : 1\n    Durée de vie  . . . . : ${e.ttl || 300}\n    Longueur de données . : 4\n    Section . . . . . . . : Réponse\n    Enregistrement (hôte) : ${e.ip}`) + '\n').join('') : '\nImpossible d\'afficher le cache de résolution DNS.'), aide: E.length ? '' : 'la mémoire DNS du poste est vide : il n\'a encore cherché aucun nom.' }; }
  if (o === '/registerdns') return { out: tete + '\nL\'inscription des enregistrements de ressource DNS pour toutes les cartes de cet\nordinateur a été initialisée.' };
  return { ko: 1, out: `\nErreur : commande inconnue ou incomplète.\n${AIDE_IPC}`, aide: `« ${a[0]} » n'est pas une option d'ipconfig. Les plus utiles : /all, /release, /renew, /flushdns.` };
});

// ---------------------------------------------------------------- ping
const AIDE_PING = `
Utilisation : ping [-t] [-a] [-n échos] [-l taille] [-i vie] [-w délai] nom_cible

Options :
    -t             Effectue un test ping sur l'hôte spécifié jusqu'à son arrêt.
                   Pour arrêter, appuyez sur Ctrl+C.
    -n échos       Nombre de demandes d'écho à envoyer.
    -i vie         Durée de vie.
    -w délai       Délai d'attente pour chaque réponse, en millisecondes.`;
const nomInconnu = r => r.err === 'inconnu' ? 'l\'annuaire DNS a répondu : ce nom n\'existe pas. Vérifie l\'orthographe.' : r.err === 'sans-dns' ? 'le poste n\'a aucun serveur DNS : il ne sait pas transformer un nom en adresse.' : 'aucun serveur DNS n\'a répondu. Le nom est peut-être juste : essaie avec une adresse IP pour comparer.';
cmd('ping', 'Demande à une machine si elle répond', (S, a) => {
  const L = S.L, d = poste(S); let n = 4, cible = null, sans = false, ttl = 128, attente = 4000;
  for (let i = 0; i < a.length; i++) {
    const o = a[i].toLowerCase().replace(/^\//, '-'); if (o === '-?') return { out: AIDE_PING }; if (o === '-t') sans = true; else if (o === '-a' || o === '-4') continue;
    else if (/^-[nliw]$/.test(o)) { const v = +a[++i]; if (!Number.isInteger(v) || v < 0 || (o !== '-l' && v < 1)) return { ko: 1, out: a[i] == null ? `Une valeur doit être fournie pour l'option ${o}.` : `Valeur incorrecte pour l'option ${o}.`, aide: 'après cette option, il faut un nombre. Exemple : ping -n 2 192.168.1.1' }; if (o === '-n') n = Math.min(v, 50); if (o === '-i') ttl = Math.min(v, 255); if (o === '-w') attente = v; } else if (o[0] === '-') return { ko: 1, out: `Option incorrecte ${a[i]}.\n${AIDE_PING}` }; else if (cible) return { ko: 1, out: `Argument incorrect ${a[i]}.`, aide: 'ping ne teste qu\'une seule machine à la fois.' }; else cible = a[i];
  }
  if (!cible) return { ko: 1, out: AIDE_PING, aide: 'il manque la machine à tester. Exemple : ping 192.168.1.1' };
  X.suivre(L, `ping ${cible}`); const r = X.resoudre(L, d.nom, cible);
  if (!r.ip) { X.ev(L, 'ping', { d: d.nom, cible, ok: false, etat: 'nom' }); return { ko: 1, out: `La requête Ping n'a pas pu trouver l'hôte ${cible}. Vérifiez le nom et\nessayez à nouveau.`, aide: nomInconnu(r) }; }
  const titre = r.nom ? `${r.nom} [${r.ip}]` : r.ip, o = ['', `Envoi d'une requête 'ping' sur ${titre} avec 32 octets de données :`]; const T = []; let recus = 0, dern = null; if (sans) n = 8;
  for (let k = 0; k < n; k++) {
    const p = X.ping(L, d.nom, r.ip, { ttl, attente }); dern = p.etat; if (k === 0) { const tr = L.tr; L.tr = null; S.tr = tr; } if (p.etat === 'defaillance') { o.push('PING : échec de la transmission. Défaillance générale.'); L.t += 1000; continue; }
    if (p.etat === 'delai') { o.push('Délai d\'attente de la demande dépassé.'); continue; } recus++;
    if (p.etat === 'reponse') { T.push(p.ms); o.push(`Réponse de ${p.de} : octets=32 temps${ms(p.ms)} TTL=${p.ttl}`); } else o.push(`Réponse de ${p.de} : ${p.etat === 'ttl' ? 'Durée de vie TTL expirée lors du transit.' : 'Impossible de joindre l\'hôte de destination.'}`); L.t += 1000;
  }
  L.tr = S.tr; S.tr = null; if (sans) o.push('Ctrl+C');
  o.push('', `Statistiques Ping pour ${r.ip}:`, `    Paquets : envoyés = ${n}, reçus = ${recus}, perdus = ${n - recus} (perte ${Math.round((n - recus) / n * 100)}%),`);
  if (T.length) { const e = T.map(x => (x < 1 ? 0 : Math.round(x))); o.push('Durée approximative des boucles en millisecondes :', `    Minimum = ${Math.min(...e)}ms, Maximum = ${Math.max(...e)}ms, Moyenne = ${Math.floor(e.reduce((x, y) => x + y, 0) / e.length)}ms`); }
  X.ev(L, 'ping', { d: d.nom, cible, ip: r.ip, ok: dern === 'reponse', etat: dern });
  const moi = X.conf(d).ip, aide = dern === 'reponse' ? (sans ? 'avec -t, un vrai ping ne s\'arrête jamais seul : on l\'interrompt avec Ctrl+C. Ici, le simulateur s\'arrête après 8 envois.' : '') : dern === 'defaillance' ? 'le poste n\'a même pas pu envoyer : pas de lien, pas d\'adresse, ou pas de chemin vers cette destination.' : dern === 'injoignable' ? (o.some(x => x.startsWith(`Réponse de ${moi} :`)) ? 'regarde qui répond : c\'est ton propre poste. Personne n\'a cette adresse sur le réseau local.' : 'un routeur en chemin signale qu\'il ne peut pas livrer.') : dern === 'delai' ? 'l\'envoi est parti, mais rien n\'est revenu : destination éteinte, chemin coupé, ou machine qui refuse de répondre au ping.' : dern === 'ttl' ? 'le nombre de sauts autorisés était trop petit : le routeur qui répond a jeté le paquet.' : '';
  return { ko: dern !== 'reponse', out: o.join('\n'), aide };
});

// ---------------------------------------------------------------- arp, getmac, hostname
cmd('arp', 'Affiche les couples adresse IP et adresse MAC connus du poste (arp -a)', (S, a) => {
  const L = S.L, d = poste(S), o = (a[0] || '').toLowerCase().replace('/', '-'), c = X.conf(d);
  if (o === '-a' || o === '-g') {
    const F = a[1]; let E = Object.entries(d.arp).filter(([ip]) => ip !== '0.0.0.0').map(([ip, e]) => [ip, e.mac, 'dynamique']); E.sort((x, y) => X.ip4(x[0]) - X.ip4(y[0])); if (F) E = E.filter(x => x[0] === F); X.ev(L, 'arp-a', { d: d.nom, n: E.length });
    if (F && !E.length) return { ko: 1, out: 'Aucune entrée ARP trouvée.', aide: 'ton poste n\'a pas encore parlé à cette machine. Lance un ping vers elle, puis recommence.' }; if (!c.ip || !X.lienDe(L, d.nom).ok) return { ko: 1, out: 'Aucune entrée ARP trouvée.', aide: 'sans lien ni adresse, le poste ne connaît personne.' };
    if (!F) { if (c.len === 24) E.push([c.ip.replace(/\d+$/, '255'), X.DIFF, 'statique']); E.push(['224.0.0.22', '01-00-5e-00-00-16', 'statique']); }
    return { out: `\nInterface : ${c.ip} --- 0xc\n  Adresse Internet      Adresse physique      Type\n` + E.map(([i, m, t]) => `  ${i.padEnd(22)}${m.padEnd(22)}${t.padEnd(10)}`).join('\n') };
  }
  if (o === '-d') { if (!a[1]) return { ko: 1, out: 'Argument requis manquant.', aide: 'précise quoi effacer : arp -d * efface toute la table.' }; if (a[1] === '*') d.arp = {}; else if (d.arp[a[1]]) delete d.arp[a[1]]; else return { ko: 1, out: 'La suppression de l\'entrée ARP a échoué : Élément introuvable.' }; X.ev(L, 'arp-d', { d: d.nom }); return { out: '' }; }
  return { ko: !!o && o !== '-?', out: `\nAffiche et modifie les tables de traduction d'adresses IP en adresses physiques\nutilisées par le protocole de résolution d'adresses (ARP).\n\nARP -a [adr_inet]\nARP -d adr_inet\n\n  -a            Affiche les entrées ARP actives.\n  -d            Supprime l'hôte spécifié par adr_inet. adr_inet peut être\n                accompagné du caractère générique * pour supprimer tous les\n                hôtes.` };
});
cmd('getmac', 'Affiche l\'adresse MAC de la carte réseau', S => { const d = poste(S), ok = X.lienDe(S.L, d.nom).ok; return { out: `\nAdresse physique    Nom du transport\n=================== ==========================================================\n${maj(d.nic.mac)}   ${ok ? '\\Device\\Tcpip_{6F1C2A90-51B7-4E0D-9C33-2B7D10A4E5C1}' : 'Support déconnecté'}` }; });
cmd('hostname', 'Affiche le nom du poste', S => { X.ev(S.L, 'hostname', { d: S.nom }); return { out: S.nom }; });
cmd('whoami', 'Affiche le compte utilisé', S => ({ out: `${S.nom.toLowerCase()}\\alternance` }));
cmd('ver', 'Affiche la version de Windows', () => ({ out: '\nMicrosoft Windows [version 10.0.26200.7462]' }));

// ---------------------------------------------------------------- nslookup
cmd('nslookup', 'Interroge l\'annuaire DNS', (S, a) => {
  const L = S.L, d = poste(S), A = a.filter(x => x[0] !== '-'), c = X.conf(d); if (!A.length) return { ko: 1, out: `Serveur par défaut :   ${c.dns[0] ? X.inverse(L, d.nom, c.dns[0]) || 'UnKnown' : 'UnKnown'}\nAddress:  ${c.dns[0] || '::1'}`, aide: 'le mode interactif n\'est pas simulé. Écris le nom sur la même ligne : nslookup www.aurora-sport.fr' };
  let srv = A[1] || c.dns[0]; if (A[1] && X.ip4(A[1]) == null) { const r = X.resoudre(L, d.nom, A[1]); if (!r.ip) return { ko: 1, out: `*** Impossible de trouver l'adresse du serveur ${A[1]} : Non-existent domain`, aide: 'le deuxième mot est le serveur à interroger : donne son adresse IP.' }; srv = r.ip; }
  if (!srv) return { ko: 1, out: '*** Serveurs par défaut non disponibles\nServeur :   UnKnown\nAddress:  ::1\n\n*** UnKnown ne parvient pas à trouver ' + A[0] + ' : No response from server', aide: 'le poste n\'a aucun serveur DNS dans ses réglages.' };
  X.suivre(L, `nslookup ${A[0]}`); const ns = X.inverse(L, d.nom, srv, srv), rate = 'DNS request timed out.\n    timeout was 2 seconds.\n', tete = `Serveur :   ${ns || 'UnKnown'}\nAddress:  ${srv}\n`, ip = X.ip4(A[0]) != null;
  if (ip) { const n = X.inverse(L, d.nom, A[0], srv); return n ? { out: `${tete}\nNom :    ${n}\nAddress:  ${A[0]}\n` } : { ko: 1, out: `${tete}\n*** ${ns || 'UnKnown'} ne parvient pas à trouver ${A[0]} : Non-existent domain` }; }
  const r = X.resoudre(L, d.nom, A[0], { serveur: srv, direct: true }); X.ev(L, 'nslookup', { d: d.nom, nom: r.nom, ip: r.ip || null, err: r.err || null, serveur: srv });
  if (r.ip) return { out: `${tete}\n${/\.home$/.test(r.nom) ? '' : 'Réponse ne faisant pas autorité :\n'}Nom :    ${r.nom}\nAddress:  ${r.ip}\n` };
  if (r.err === 'inconnu') return { ko: 1, out: `${tete}\n*** ${ns || 'UnKnown'} ne parvient pas à trouver ${A[0]} : Non-existent domain`, aide: 'le serveur a répondu, et sa réponse est : ce nom n\'existe pas.' };
  return { ko: 1, out: `${rate}${tete}\n${rate}${rate}*** Le délai de la requête à ${ns || 'UnKnown'} est dépassé.`, aide: `le serveur ${srv} ne répond pas du tout. Ce n'est pas le nom qui est en cause, c'est l'annuaire interrogé.` };
});

// ---------------------------------------------------------------- tracert
cmd('tracert', 'Affiche les routeurs traversés jusqu\'à une machine', (S, a) => {
  const L = S.L, d = poste(S); let sec = false, max = 30, cible = null; for (let i = 0; i < a.length; i++) { const o = a[i].toLowerCase(); if (o === '-d') sec = true; else if (o === '-h') { max = +a[++i]; if (!(max > 0 && max < 256)) return { ko: 1, out: 'Valeur incorrecte pour l\'option -h.' }; } else if (o === '-w') i++; else if (o[0] === '-') return { ko: 1, out: `${a[i]} n'est pas une option de commande valide.` }; else cible = a[i]; }
  if (!cible) return { ko: 1, out: '\nUtilisation : tracert [-d] [-h SautsMaxi] [-w délai] nom_cible\n\nOptions :\n    -d             Ne pas convertir les adresses en noms d\'hôtes.\n    -h SautsMaxi   Nombre maximum de sauts pour rechercher la cible.\n    -w délai       Attente d\'un délai en millisecondes pour chaque réponse.', aide: 'il manque la destination. Exemple : tracert www.aurora-sport.fr' };
  X.suivre(L, `tracert ${cible}`); const r = X.resoudre(L, d.nom, cible); if (!r.ip) return { ko: 1, out: `Impossible de résoudre le nom du système cible ${cible}.`, aide: nomInconnu(r) };
  const R = X.tracer(L, d.nom, r.ip, max), tr = L.tr; L.tr = null; const o = ['', `Détermination de l'itinéraire vers ${r.nom ? `${r.nom} [${r.ip}]` : r.ip}`, `avec un maximum de ${max} sauts :`, ''];
  if (R.err) { L.tr = tr; return { ko: 1, out: o.join('\n') + '\n  1  Défaillance générale.\n\nItinéraire déterminé.', aide: 'le poste n\'a rien pu envoyer : vérifie le câble et l\'adresse IP.' }; }
  const noms = {}; for (const s of R.sauts) { const n = s.de && !sec ? (noms[s.de] = noms[s.de] || X.inverse(L, d.nom, s.de)) : null, col = v => v == null ? '   *    ' : v < 1 ? '  <1 ms ' : `${String(Math.round(v)).padStart(4)} ms `; o.push(`${String(s.n).padStart(3)}  ${s.injoignable ? '' : s.ms.map(col).join(' ')} ${!s.de ? 'Délai d\'attente de la demande dépassé.' : s.injoignable ? `${n ? `${n} [${s.de}]` : s.de}  rapports : Impossible de joindre l'hôte de destination.` : n ? `${n} [${s.de}]` : s.de}`); }
  L.tr = tr; o.push('', 'Itinéraire déterminé.'); const rep = R.sauts.filter(s => s.de && !s.injoignable), der = rep[rep.length - 1]; X.ev(L, 'tracert', { d: d.nom, cible, ip: r.ip, ok: !!R.ok, dernier: der ? der.de : null, sauts: R.sauts.length });
  return { ko: !R.ok, out: o.join('\n'), aide: R.ok ? '' : der ? `le dernier routeur qui a répondu est ${der.de}. La panne est juste après lui, ou derrière lui. Avec -h 8, la recherche s'arrête plus tôt.` : 'aucun routeur n\'a répondu, pas même la box.' };
});

// ---------------------------------------------------------------- curl
cmd('curl curl.exe', 'Demande une page web et affiche la réponse (-I : la réponse du serveur, sans la page)', (S, a) => {
  const L = S.L, d = poste(S); let tete = false, suivre = false, url = null; for (const x of a) { if (/^-[a-zA-Z]+$/.test(x)) { if (/[^ILsSv4]/.test(x.slice(1))) return { ko: 1, out: `curl: option ${x}: is unknown\ncurl: try 'curl --help' for more information`, aide: 'dans ce cours, -I (la réponse sans la page) et -L (suivre la nouvelle adresse) suffisent.' }; if (/I/.test(x)) tete = true; if (/L/.test(x)) suivre = true; } else url = x; }
  if (!url) return { ko: 1, out: 'curl: try \'curl --help\' for more information', aide: 'il manque l\'adresse de la page. Exemple : curl -I http://horaires.aurora-sport.fr' };
  X.suivre(L, `curl ${url}`); const r = X.visiter(L, d.nom, url, { tete, suivre, agent: 'curl/8.16.0' }); const p = /^https/.test(r.url) ? 443 : 80;
  if (r.err) { const e = r.err; return { ko: 1, out: /^dns/.test(e) ? `curl: (6) Could not resolve host: ${r.host}` : e === 'refus' ? `curl: (7) Failed to connect to ${r.host} port ${p} after 2041 ms: Could not connect to server` : e === 'adresse' ? 'curl: (3) URL rejected: Malformed input to a URL function' : `curl: (28) Failed to connect to ${r.host} port ${p} after 21043 ms: Could not connect to server`, aide: /^dns/.test(e) ? 'le nom n\'a pas été traduit en adresse : la panne est du côté du DNS, pas du site.' : e === 'refus' ? 'la machine a répondu, mais aucun service n\'écoute sur ce port.' : 'aucune réponse de la machine.' }; }
  return { out: tete ? r.tete.replace(/\r/g, '') + '\n' : r.corps, aide: r.lieu ? `code ${r.code} : la page a déménagé vers ${r.lieu}. Avec -L, curl suit la nouvelle adresse.` : r.code === 404 ? 'code 404 : le serveur fonctionne, mais cette page n\'existe pas.' : r.code >= 500 ? `code ${r.code} : le réseau fonctionne ; c'est le serveur web qui est en panne.` : '' };
});

// ---------------------------------------------------------------- netsh : régler la carte réseau
const ERR_IF = 'La syntaxe du nom de fichier, de répertoire ou de volume est incorrecte.';
cmd('netsh', 'Règle la carte réseau (netsh interface ip show config, set address, set dns)', (S, a, brut) => {
  const L = S.L, d = poste(S), t = a.map(x => x.toLowerCase()); if (!/^(interface|int)$/.test(t[0] || '')) return { ko: 1, out: `La commande suivante n'a pas été trouvée : ${brut}.`, aide: 'dans ce cours, netsh commence toujours par : netsh interface ip' };
  if (t[1] === 'show' && t[2] === 'interface') return { out: `\nÉtat admin    État          Type          Nom de l'interface\n-------------------------------------------------------------------------\n${d.nic.on ? 'Activé        ' : 'Désactivé     '}${X.lienDe(L, d.nom).ok ? 'Connecté      ' : 'Déconnecté    '}Dédié         Ethernet` };
  if (t[1] === 'set' && t[2] === 'interface') { const m = /(?:admin=)?(enabled?|disabled?)\s*$/i.exec(brut); if (!m || !/"?ethernet"?/i.test(brut)) return { ko: 1, out: ERR_IF, aide: 'exemple : netsh interface set interface "Ethernet" admin=enabled' }; d.nic.on = /^en/i.test(m[1]); X.ev(L, 'carte', { d: d.nom, on: d.nic.on }); X.reveiller(L); return { out: '' }; }
  if (!/^(ip|ipv4)$/.test(t[1] || '')) return { ko: 1, out: `La commande suivante n'a pas été trouvée : ${brut}.`, aide: 'essaie : netsh interface ip show config' };
  if (t[2] === 'show') {
    if (!/^(config|address|addresses|dns|dnsservers)$/.test(t[3] || '')) return { ko: 1, out: `La commande suivante n'a pas été trouvée : ${brut}.`, aide: 'essaie : netsh interface ip show config' }; const c = X.conf(d), l = (x, v) => '    ' + (x + ' :').padEnd(40) + v, n = d.nic; X.ev(L, 'netsh-show', { d: d.nom });
    const res = c.ip && c.len ? X.f4((X.ip4(c.ip) & X.ip4(c.masque)) >>> 0) : ''; const o = ['', 'Configuration pour l\'interface "Ethernet"']; if (!/^dns/.test(t[3])) { o.push(l('DHCP activé', n.mode === 'dhcp' ? 'Oui' : 'Non')); if (c.ip) o.push(l('Adresse IP', c.ip), l('Préfixe de sous-réseau', `${res}/${c.len} (masque ${c.masque})`)); if (c.gw) o.push(l('Passerelle par défaut', c.gw), l('Métrique de passerelle', '0')); o.push(l('Métrique d\'interface', '25')); }
    if (!/^address/.test(t[3])) o.push(l(n.dnsMode === 'dhcp' ? 'Serveurs DNS configurés via DHCP' : 'Serveurs DNS configurés statiquement', c.dns[0] || 'Aucun'), ...c.dns.slice(1).map(x => ' '.repeat(44) + x)); return { out: o.join('\n') };
  }
  if (t[2] === 'set' && /^(address|dns|dnsservers|dnsserver)$/.test(t[3] || '')) {
    const p = {}, libres = []; for (const x of a.slice(4)) { const m = /^(name|source|addr|address|mask|gateway|validate|register)=(.*)$/i.exec(x); if (m) p[m[1].toLowerCase()] = m[2]; else libres.push(x); } if (p.name == null) p.name = libres.shift(); if (p.source == null) p.source = (libres.shift() || '').toLowerCase(); const adr = p.addr || p.address || libres.shift(), dns = /^dns/.test(t[3]);
    if (!p.name || p.name.toLowerCase() !== 'ethernet') return { ko: 1, out: ERR_IF, aide: `la carte de ce poste s'appelle "Ethernet". Exemple : netsh interface ip set ${dns ? 'dns' : 'address'} name="Ethernet" source=dhcp` };
    if (!/^(dhcp|static)$/.test(p.source)) return { ko: 1, out: `${p.source || ''} n'est pas une valeur acceptable pour source.\nLe paramètre est incorrect.`, aide: 'la source est dhcp (automatique) ou static (à la main).' };
    if (p.source === 'dhcp') { if (dns) { if (d.nic.dnsMode === 'dhcp') return { ko: 1, out: 'Le DHCP est déjà activé sur cette interface.' }; X.reglerDns(L, d.nom, { mode: 'dhcp' }); return { out: '' }; } const r = X.reglerIp(L, d.nom, { mode: 'dhcp' }); return r.deja ? { ko: 1, out: 'Le DHCP est déjà activé sur cette interface.', aide: 'cette carte est déjà en automatique. Pour redemander une adresse : ipconfig /renew' } : { out: '' }; }
    const r = dns ? X.reglerDns(L, d.nom, { mode: 'manuel', dns: [adr] }) : X.reglerIp(L, d.nom, { mode: 'manuel', ip: adr, masque: p.mask || libres.shift() || '255.255.255.0', gw: p.gateway || libres.shift() }); return r.err ? { ko: 1, out: 'Le paramètre est incorrect.', aide: 'une adresse IPv4, c\'est quatre nombres de 0 à 255 séparés par des points.' } : { out: '' };
  }
  return { ko: 1, out: `La commande suivante n'a pas été trouvée : ${brut}.`, aide: 'les formes utiles : show config, set address, set dns.' };
});

// ---------------------------------------------------------------- fichiers du dossier d'intervention
const nomF = n => String(n || '').replace(/"/g, '').trim().replace(/^C:\\Intervention\\/i, '').replace(/^\.\\/, '').toLowerCase();
const nomOk = n => /^[\wÀ-ÿ .-]+$/.test(n) && !/^\.+$/.test(n);
cmd('dir', 'Liste les fichiers du dossier', S => { const d = poste(S), F = Object.entries(d.fichiers).sort(), dt = X.heure(S.L), j = `${X.deux(dt.getUTCDate())}/${X.deux(dt.getUTCMonth() + 1)}/${dt.getUTCFullYear()}  ${X.deux(dt.getUTCHours())}:${X.deux(dt.getUTCMinutes())}`, tl = F.map(([, v]) => v.replace(/\n/g, '\r\n').length); return { out: ` Le volume dans le lecteur C s'appelle Windows\n Le numéro de série du volume est 5A2C-91E7\n\n Répertoire de ${DOSSIER}\n\n${j}    <DIR>          .\n${j}    <DIR>          ..\n${F.map(([n], i) => `${j}    ${String(tl[i]).padStart(14)} ${n}\n`).join('')}${String(F.length).padStart(16)} fichier(s) ${String(tl.reduce((a, b) => a + b, 0)).padStart(16)} octets\n               2 Rép(s)  182 403 584 000 octets libres` }; });
cmd('type', 'Affiche le contenu d\'un fichier', (S, a, brut, reste) => { const n = nomF(reste); if (!n) return { ko: 1, out: 'La syntaxe de la commande n\'est pas correcte.', aide: 'précise le fichier. Exemple : type inventaire.txt' }; const f = poste(S).fichiers[n]; return f == null ? { ko: 1, out: 'Le fichier spécifié est introuvable.', aide: 'la commande dir montre les fichiers présents.' } : { out: f.replace(/\n$/, '') }; });
cmd('findstr', 'Garde les lignes qui contiennent un mot (findstr /i mot fichier.txt)', (S, a, brut) => { const f = a.length > 1 ? nomF(a[a.length - 1]) : ''; if (!f || a[a.length - 1][0] === '/') return { ko: 1, out: 'FINDSTR : Ligne de commande incorrecte', aide: 'il faut un mot, puis un fichier. Exemple : findstr /i 48-8f inventaire.txt' }; const F = poste(S).fichiers[f]; if (F == null) return { ko: 1, out: `FINDSTR : impossible d'ouvrir ${f}` }; return filtrer('findstr ' + a.slice(0, -1).map(x => (/\s/.test(x) ? `"${x}"` : x)).join(' '), F.replace(/\n$/, '')); });
cmd('del erase', 'Supprime un fichier', (S, a, brut, reste) => { const n = nomF(reste), F = poste(S).fichiers; if (!n) return { ko: 1, out: 'La syntaxe de la commande n\'est pas correcte.' }; if (F[n] == null) return { ko: 1, out: `Impossible de trouver ${DOSSIER}\\${n}` }; delete F[n]; return { out: '' }; });
cmd('copy', 'Copie un fichier', (S, a) => { const F = poste(S).fichiers, x = nomF(a[0]), y = nomF(a[1]); if (F[x] == null || !y) return { ko: 1, out: 'Le fichier spécifié est introuvable.\n        0 fichier(s) copié(s).' }; F[y] = F[x]; return { out: '        1 fichier(s) copié(s).' }; });
cmd('echo', 'Écrit un texte à l\'écran, ou dans un fichier avec > et >>', (S, a, brut) => { const t = brut.replace(/^echo/i, ''); return { out: t[0] === '.' ? t.slice(1) : t.replace(/^ /, '').trimEnd() || 'Commande ECHO activée.' }; });
cmd('cd chdir', 'Affiche ou change le dossier courant', (S, a) => (!a.length || /^(\.|C:\\Intervention)\\?$/i.test(a[0]) ? { out: a.length ? '' : DOSSIER } : { ko: 1, out: 'Le chemin d\'accès spécifié est introuvable.', aide: `tout se passe dans ${DOSSIER} : inutile d'en sortir.` }));
cmd('cls', 'Efface l\'écran', () => ({ clear: true }));
cmd('help', 'Affiche cette liste', () => ({ out: 'Commandes de ce cours (NOM /? donne souvent plus de détails) :\n\n' + Object.entries(CMD).filter(([, c]) => !c.cache).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([n, c]) => `${n.toUpperCase().padEnd(12)}${c.aide}`).join('\n') }));
cmd('exit', 'Ferme l\'invite de commandes', () => ({ out: '', aide: 'la fenêtre reste ouverte ici : change d\'onglet pour faire autre chose.' }));
const AILLEURS = { notepad: 'pour écrire dans un fichier, utilise echo texte > fichier.txt, ou l\'onglet « Ticket ».', route: 'la table de routage arrive dans le cours suivant, « Adresses IP, masques et premières routes ».', netstat: 'cette commande existe, mais ce cours ne s\'en sert pas.', pathping: 'cette commande existe ; ici, tracert suffit.', powershell: 'ce cours utilise l\'invite de commandes classique.', ssh: 'cette commande existe ; tu la découvriras dans « Linux : premières commandes ».', wireshark: 'le lecteur de trames est dans son propre onglet, quand la mission le propose.' };
const LINUX = { ls: 'dir', cat: 'type', ifconfig: 'ipconfig', traceroute: 'tracert', clear: 'cls', rm: 'del', ip: 'ipconfig', dig: 'nslookup' };

// Filtres après un tube : findstr, find, more
function filtrer(t, txt) {
  const m = mots(t), n = (m[0] || '').toLowerCase(), i = m.some(x => /^\/i$/i.test(x)), k = m.slice(1).filter(x => x[0] !== '/')[0]; if (n === 'more') return { out: txt }; if (n === 'find' && !/"/.test(t)) return { ko: 1, out: 'FIND : format incorrect de paramètre', aide: 'find demande des guillemets : find "IPv4". Avec findstr, ils sont facultatifs.' };
  if (n !== 'findstr' && n !== 'find') return { ko: 1, out: inconnue(m[0] || '') }; if (!k) return { ko: 1, out: 'FINDSTR : Ligne de commande incorrecte' }; const e = n === 'find' ? [k] : k.split(' '); const L = txt.split('\n').filter(l => e.some(x => (i ? l.toLowerCase().includes(x.toLowerCase()) : l.includes(x)))); return { out: L.join('\n'), ko: !L.length, aide: L.length ? '' : `aucune ligne ne contient « ${k} ». findstr distingue majuscules et minuscules, sauf avec /i.` };
}
const inconnue = n => `'${n}' n'est pas reconnu en tant que commande interne\nou externe, un programme exécutable ou un fichier de commandes.`;

function lancer(S, texte) {
  const brut = texte.trim(); let nom = (/^[^\s\/>|&]+/.exec(brut) || [''])[0].toLowerCase(); if (/^echo\./.test(nom)) nom = 'echo'; const reste = brut.slice(nom.length).trim(), c = CMD[nom] || CMD[nom.replace(/\.exe$/, '')];
  if (c) return c.fn(S, mots(brut.slice(nom.length)), brut, reste); if (AILLEURS[nom]) return { ko: 1, out: '', aide: AILLEURS[nom] };
  const proche = LINUX[nom] || Object.keys(CMD).find(k => dist(k, nom) <= (nom.length > 4 ? 2 : 1)); return { ko: 1, out: inconnue(brut.split(/\s+/)[0]), aide: proche ? `voulais-tu taper ${proche} ?` : 'vérifie l\'orthographe, ou tape help pour voir les commandes de ce cours.' };
}
function dist(a, b) { const m = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = m[0]; m[0] = i; for (let j = 1; j <= b.length; j++) { const t = m[j]; m[j] = Math.min(m[j] + 1, m[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return m[b.length]; }

// ================================================================ contrat G.ENGINE
function session(L, nom) { L.R[nom] = L.R[nom] || { out: [] }; return { L, nom, noHelpKey: true }; }
const prompt = () => DOSSIER + '>';
function exec(S, ligne) {
  const src = String(ligne || ''); if (!src.trim()) return { out: '' }; const L = S.L, sorties = []; let ko = false; L.t += 1500;
  for (const s of decouper(src)) {
    if (!s.cmd.trim()) { if (s.op || s.vers) sorties.push('La syntaxe de la commande n\'est pas correcte.'); continue; } if (s.op === '&&' && ko) continue;
    let r = lancer(S, s.cmd); if (r.clear) return { clear: true }; ko = !!r.ko; for (const t of s.tubes) { const a0 = r.aide; r = filtrer(t.cmd, r.out || ''); r.aide = r.aide || a0; ko = !!r.ko; }
    if (s.vers) { const n = nomF(s.vers.f); if (!n || !nomOk(n)) { sorties.push('La syntaxe du nom de fichier, de répertoire ou de volume est incorrecte.', AIDE + 'après > il faut un nom de fichier simple, par exemple fiche.txt'); ko = true; continue; } const F = poste(S).fichiers, txt = (r.out || '') + (r.out && !r.out.endsWith('\n') ? '\n' : ''); F[n] = ((s.vers.ajout && F[n]) || '') + txt; if (F[n].length > 20000) F[n] = F[n].slice(-20000); X.ev(L, 'fichier', { d: S.nom, f: n }); r = { out: '', aide: r.aide }; }
    if (r.out) sorties.push(r.out); if (r.aide) sorties.push(AIDE + r.aide);
  }
  return { out: sorties.join('\n') };
}
const NOMS = ['www.aurora-sport.fr', 'horaires.aurora-sport.fr', 'billetterie.aurora-sport.fr', 'commande.textile-nord.example', '192.168.1.1', 'imp-boutique', 'box.home'];
const OPTS = { ipconfig: ['/all', '/release', '/renew', '/flushdns', '/displaydns', '/?'], ping: ['-n', '-t', ...NOMS], arp: ['-a', '-d'], tracert: ['-d', '-h', ...NOMS], nslookup: NOMS, curl: ['-I', '-L', 'http://horaires.aurora-sport.fr', 'https://www.aurora-sport.fr'], netsh: ['interface', 'ip', 'show', 'config', 'set', 'address', 'dns', 'name="Ethernet"', 'source=dhcp', 'source=static', 'static', 'dhcp'] };
function complete(S, ligne) {
  const m = /^([\s\S]*?)([^\s>]*)$/.exec(ligne), avant = m[1], d = m[2]; if (!d && !avant.trim()) return null; const tete = (mots(ligne)[0] || '').toLowerCase(), F = Object.keys(poste(S).fichiers);
  const L = !avant.trim() ? Object.keys(CMD).filter(k => !CMD[k].cache) : />\s*$/.test(avant) || /^(type|del|copy)$/.test(tete) ? F.concat('compte-rendu.txt') : (OPTS[tete] || []).concat(F); const C = [...new Set(L)].filter(x => x.toLowerCase().startsWith(d.toLowerCase())); if (!C.length) return null;
  if (C.length === 1) return avant + C[0] + (avant.trim() ? '' : ' '); let p = C[0]; for (const x of C) while (!x.toLowerCase().startsWith(p.toLowerCase())) p = p.slice(0, -1); return p.length > d.length ? avant + p : null;
}
function classify(t) {
  if (t.startsWith(AIDE)) return 'rz-aide'; if (/^Réponse de .*octets=/.test(t) || /^HTTP\/1\.1 2/.test(t)) return 'okk';
  if (/^(Réponse de |Délai d'attente|PING : échec|La requête Ping|DNS request|\*\*\* |Impossible|Une erreur|L'opération a échoué|curl: \(|'.*n'est pas reconnu|ou externe, un|Le fichier spécifié|La syntaxe|Erreur|Aucune entrée|HTTP\/1\.1 [45])/.test(t) || /Média déconnecté|autoconfiguration IPv4/.test(t) || /^\s*\d+ .*(\*|rapports :)/.test(t)) return 'err'; return null;
}
function tabInfo(L, nom) { const k = X.lienDe(L, nom), c = X.conf(L.D[nom]); return !k.ok ? { ok: false, label: 'câble débranché' } : c.source === 'apipa' ? { ok: false, label: 'pas d\'adresse' } : { ok: !!c.ip, label: c.ip || 'pas d\'adresse' }; }

G.ENGINE = {
  createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, api: X.api, noHelpKey: true,
  session, prompt, exec, complete, help: () => '', classify, tabInfo, consoles: X.consoles,
  legend: '<span class="full">lien allumé</span><span class="down">lien éteint</span><span class="ext">vers Internet</span><span class="idle">Wi-Fi</span>',
  drawTopo(svg, lab, L, sel) { if (svg.getAttribute('viewBox') !== X.VUE) svg.setAttribute('viewBox', X.VUE); svg.innerHTML = X.schema(L, { sel, terminaux: Object.keys(lab.routers || {}) }); },
};
X.moteur = G.ENGINE; // référence gardée par les mini-jeux : le chargeur efface G.ENGINE après lecture du cours
})(typeof window !== 'undefined' ? window : globalThis);
