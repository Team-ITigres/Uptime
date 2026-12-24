/* Uptime · Répondre à un incident (BTS SIO SISR) — le dossier d'incident, sans DOM.
   Modèle de L.iris, d'après DFIR-IRIS, un outil libre de suivi d'incident : alertes, machines, indices, chronologie, tâches, preuves,
   notes. Aurora y ajoute trois pages : contre-mesures, comptes rendus, obligations. Les objectifs lisent ces listes. */
(function (G) {
'use strict';
const X = G.BRE;
const { clone, fmt } = X._; const { jour } = X;

// ===================================================================== listes de choix (clé, libellé, équivalent dans l'outil d'origine)
const O = X.IRIS = {
  gravite: [['faible', 'Faible'], ['moyenne', 'Moyenne'], ['haute', 'Haute'], ['critique', 'Critique']],
  classe: [['intrusion', 'Intrusion : quelqu\'un est entré'], ['tentative', 'Tentative d\'intrusion, sans succès'], ['malware', 'Programme malveillant, sans intrus'], ['panne', 'Panne ou erreur humaine'], ['fraude', 'Hameçonnage ou fraude']],
  pilote: [['quentin', 'Quentin (administrateur)'], ['karim', 'Karim (DSI)'], ['alternant', 'Moi (alternant)'], ['hugo', 'Hugo (centre de services)']],
  type: [['linux', 'Serveur Linux'], ['windows', 'Poste Windows'], ['compte', 'Compte'], ['reseau', 'Équipement réseau']],
  etat: [['inconnu', 'À déterminer'], ['compromis', 'Compromise'], ['vise', 'Visée, pas compromise'], ['sain', 'Saine']],
  ioc: [['ip', 'Adresse IP'], ['domaine', 'Nom de domaine'], ['compte', 'Compte'], ['fichier', 'Fichier'], ['sha256', 'Empreinte SHA-256'], ['cle', 'Clé SSH']],
  tlp: [['red', 'TLP:RED, les personnes présentes seulement'], ['amber', 'TLP:AMBER, le destinataire et ses clients, au besoin'], ['green', 'TLP:GREEN, la communauté'], ['clear', 'TLP:CLEAR, tout le monde']],
  cat: [['acces', 'Accès initial'], ['persistance', 'Persistance'], ['execution', 'Exécution'], ['exfiltration', 'Exfiltration'], ['lateral', 'Déplacement latéral'], ['dissimulation', 'Dissimulation'], ['remediation', 'Remédiation']],
  source: [['central', 'Journal central (srv-log01)'], ['fw01', 'Pare-feu (fw01)'], ['fichiers', 'Date d\'un fichier'], ['siem', 'SIEM'], ['local', 'Journal de la machine touchée'], ['web', 'Journal du serveur web'], ['notes', 'Notre journal de bord']],
  statut: [['afaire', 'À faire'], ['encours', 'En cours'], ['fait', 'Fait']],
  portee: [['immediate', 'Immédiate : arrête le dégât'], ['durable', 'Durable : retire la cause']],
  cloture: [['fp', 'Faux positif'], ['autre', 'Vrai, mais sans lien avec ce dossier'], ['info', 'Pour information']],
};
X.lib = (l, k) => ((O[l] || []).find(x => x[0] === k) || [k, k || ''])[1];
O.fuseau = [['paris', 'Heure de Paris'], ['utc', 'Temps universel (UTC, Z)']];

// ===================================================================== heures : « 17 », « 02:41 », fuseau → instant
X.instant = e => { const m = /^\s*(\d{1,2})\s*[:hH]\s*(\d{2})/.exec(e.h || ''); return m && +e.j ? jour(+e.j, +m[1], +m[2]) + (e.z === 'utc' ? 36e5 : 0) : null; };
X.fait = (L, cat, t, tol = 90) => (L.iris.T || []).some(e => e.cat === cat && X.instant(e) != null && Math.abs(X.instant(e) - t) <= tol * 1000);

// ===================================================================== un dossier neuf
X.irisNeuf = s => Object.assign({ n: 7, code: 'INC-2028-007', titre: 'Connexion anormale sur srv-app01', client: 'Aurora', ouvert: jour(19, 10, 0), gravite: '', classe: '', pilote: '', statut: 'ouvert', al: [], A: [], I: [], T: [], K: [], E: [], N: [], M: [], R: { dir: '', tech: '' }, D: {}, id: 1 }, clone(typeof s === 'function' ? s() : s));
const num = a => a.map((x, i) => Object.assign({ id: i + 1 }, x));

// le dossier tel que chaque mission le laisse : la suivante repart de là
const base = () => ({ gravite: 'critique', classe: 'intrusion', pilote: 'quentin', id: 60 });
const A1 = [{ n: 'srv-app01', type: 'linux', ip: '10.20.10.40', etat: 'compromis', d: 'Prêt de matériel. Connexion du compte stage samedi à 23 h 20.' }, { n: 'pc-accueil02', type: 'windows', ip: '10.20.30.84', etat: 'compromis', d: 'Poste de l\'accueil. Origine des essais.' }];
const I1 = [{ v: 'maj-pilotes.example', type: 'domaine', tlp: 'amber', m: 'srv-app01', d: 'Domaine appelé chaque minute.' }, { v: '198.51.100.23', type: 'ip', tlp: 'amber', m: 'srv-app01', d: 'Adresse derrière ce nom.' }, { v: 'stage', type: 'compte', tlp: 'red', m: 'srv-app01', d: 'Compte d\'un stagiaire parti en février.' }];
const K1 = [{ t: 'Isoler srv-app01 sans l\'éteindre', qui: 'alternant', s: 'fait' }, { t: 'Bloquer 198.51.100.23 et le domaine sur fw01', qui: 'quentin', s: 'fait' }];
const F1 = [{ t: 'Entrée avec le compte stage', j: '17', h: '02:41', z: 'paris', cat: 'acces', src: 'central', m: 'srv-app01' }, { t: 'Une clé inconnue est ajoutée pour root', j: '17', h: '02:46', z: 'paris', cat: 'persistance', src: 'central', m: 'srv-app01' }, { t: 'Copie de la base materiel', j: '18', h: '23:31', z: 'paris', cat: 'execution', src: 'central', m: 'srv-app01' }, { t: '1,9 Mo sortent vers 198.51.100.23', j: '18', h: '22:34', z: 'utc', cat: 'exfiltration', src: 'fw01', m: 'srv-app01' }, { t: 'Trois essais sur srv-sauve, refusés', j: '18', h: '23:52', z: 'paris', cat: 'lateral', src: 'siem', m: 'srv-sauve' }, { t: 'Le journal local est nettoyé', j: '18', h: '23:55', z: 'paris', cat: 'dissimulation', src: 'central', m: 'srv-app01' }, { t: 'srv-app01 placé en quarantaine', j: '19', h: '10:31', z: 'paris', cat: 'remediation', src: 'notes', m: 'srv-app01' }];
X.DOSSIER = {
  apres1: () => Object.assign(base(), { A: num(A1), I: num(I1), K: num(K1).map((k, i) => Object.assign(k, { s: i ? 'encours' : 'afaire' })) }),
  apres3: () => Object.assign(base(), { A: num(A1), I: num(I1), K: num(K1) }),
  apres6: () => Object.assign(base(), { A: num([...A1, { n: 'pc-commerce04', type: 'windows', ip: '10.20.30.72', etat: 'compromis', d: 'Poste de Thomas. Appelle le même domaine depuis dimanche 8 h 02.' }, { n: 'srv-sauve', type: 'linux', ip: '10.20.10.60', etat: 'vise', d: 'Trois essais refusés. Aucun accès.' }]), I: num([...I1, { v: X.sha256(X.PROG), type: 'sha256', tlp: 'amber', m: 'srv-app01', d: 'Le programme trouvé en mémoire.' }, { v: 'support', type: 'compte', tlp: 'red', m: 'srv-app01', d: 'Compte créé par l\'intrus.' }]), K: num(K1), T: num(F1), N: num([{ t: jour(19, 10, 31), x: 'srv-app01 en quarantaine, VLAN 666. Laissé allumé.' }, { t: jour(19, 10, 34), x: 'Instantané avec mémoire : incident.' }, { t: jour(19, 14, 30), x: 'La copie de la base et la sortie de 1,9 Mo sont confirmées. 412 personnes concernées : nom, courriel, téléphone. Karim et Nora prévenus.' }, { t: jour(20, 11, 40), x: 'Service de prêt rouvert sur la machine restaurée.' }]) }),
};

// ===================================================================== les alertes du dimanche matin (mission 1)
X.ALERTES = () => num([
  { t: jour(18, 23, 20), src: 'SIEM', titre: 'Connexion réussie après une force brute lente : stage', txt: 'Règle 100111, niveau 13. srv-app01, compte stage, depuis 10.20.30.84 (pc-accueil02).' },
  { t: jour(18, 23, 26), src: 'Sonde', titre: 'Appel vers maj-pilotes.example depuis srv-app01', txt: 'Règle 1000020. 10.20.10.40 appelle cdn.maj-pilotes.example (198.51.100.23), une fois par minute.' },
  { t: jour(19, 3, 0), src: 'Sonde', titre: 'Balayage de ports depuis 10.20.0.50', txt: 'Règle 1000010. srv-scan01, à 3 h pile, comme chaque nuit.' },
  { t: jour(19, 8, 12), src: 'Centre de services', titre: 'Ticket : l\'imprimante de la comptabilité refuse d\'imprimer', txt: 'Hugo : « bac vide ou panne, je regarde lundi ».' },
  { t: jour(19, 8, 40), src: 'Centre de services', titre: 'Ticket : le poste de l\'accueil est lent, une fenêtre noire s\'ouvre et se ferme', txt: 'Inès, à l\'accueil, sur pc-accueil02. « Depuis samedi soir. »' },
]);
// ===================================================================== écrire pour quelqu'un : les mots à traduire
const JARGON = X.JARGON = [[/\bSSH\b/i, 'SSH'], [/\bVLAN\b/i, 'VLAN'], [/\b\d{1,3}(?:\.\d{1,3}){3}\b/, 'une adresse IP'], [/\bcron(tab)?\b/i, 'cron'], [/\broot\b/i, 'root'], [/\bsudo\b/i, 'sudo'], [/\bIOC\b/, 'IOC'], [/\bSHA-?\d*\b/i, 'SHA'], [/\bport \d+/i, 'un numéro de port'], [/\bVMs?\b/, 'VM'], [/\bpersistances?\b/i, 'persistance'], [/\bexfiltr/i, 'exfiltration'], [/\bsrv-|\bpc-[a-z]/i, 'un nom de machine'], [/\bSIEM\b|\bIDS\b/, 'SIEM ou IDS'], [/\bhash\b/i, 'hash'], [/\bC2\b/, 'C2'], [/\bnginx\b|\bPHP\b/i, 'nginx ou PHP'], [/\bsnapshot\b/i, 'snapshot'], [/\bDNS\b/, 'DNS'], [/\bSQL\b|\bMariaDB\b/i, 'SQL ou MariaDB'], [/\bdump\b/i, 'dump'], [/\bbackups?\b/i, 'backup'], [/\blogs?\b/i, 'log'], [/\bweb ?shell\b/i, 'web shell'], [/\bDMZ\b/, 'DMZ'], [/\bRAM\b/, 'RAM'], [/\bphishing\b/i, 'phishing'], [/\bmalwares?\b/i, 'malware'], [/\bremédiation\b/i, 'remédiation'], [/\bforce brute\b/i, 'force brute'], [/\badresse MAC\b/i, 'adresse MAC'], [/\bhyperviseur\b/i, 'hyperviseur']];
X.jargon = t => JARGON.filter(([re]) => re.test(t || '')).map(x => x[1]);
X.mots = t => (String(t || '').trim().match(/\S+/g) || []).length;
// contrôle de FORME d'un compte rendu : chaque rubrique attendue est-elle là ? Il ne sait pas si le texte est vrai.
// Les rubriques acceptent beaucoup de formulations ; les phrases sont comptées pour qu'une liste de mots-clés ne suffise pas.
const RUB = {
  dir: { min: 60, max: 170, R: [
    ['À qui tu écris', /blanc|président|\bdirection\b/i, 'Commence par le destinataire : « Pour : Gérard Blanc, président ».'],
    ['Quand', /\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|mars|nuit|hier)\b/i, 'Dis quel jour cela s\'est passé.'],
    ['Ce qui s\'est passé', /\b(entr[ée]|copi|intru|pénétr|accéd|dépos|pirat|attaqu|vol[ée]|s'est servi|profit|introdui)/i, 'Raconte le fait en une phrase : quelqu\'un est entré, et a fait quoi ?'],
    ['Où l\'on en est', /rétabli|refonctionn|fonctionne|remi[st]|rouvert|reconstrui|coup[ée]|isol|arrêt|repris|reparti|de nouveau|marche/i, 'Est-ce arrêté ? Le service marche-t-il de nouveau ?'],
    ['Ce qu\'il doit décider', /décid|décision|accord|valid|autoris|approuv|choisi|trancher/i, 'Que lui demandes-tu, exactement ?'],
    ['Avant quand', /avant|ce soir|demain|d'ici|jusqu|au plus tard|aujourd|dès que/i, 'Une décision sans échéance attend toujours.']] },
  tech: { min: 70, max: 260, R: [
    ['À qui tu écris', /sofiane|équipe|collègue|quentin/i, 'Commence par le destinataire : « Pour : Sofiane ».'],
    ['Les machines, par leur nom', /\b(srv-|pc-|web01|vm\s?1)/i, 'Donne le nom exact de chaque machine.'],
    ['Ce qui a été corrigé', /corrig|restaur|reconstrui|verrouill|périm|changé|ferm|bloqu|refus/i, 'Qu\'as-tu changé, et sur quelle machine ?'],
    ['Comment on l\'a vérifié', /vérifi|contrôl|essai|essay|test|\b200\b|\b403\b/i, 'Quelle commande ou quel essai prouve que c\'est bon ?'],
    ['Ce qui reste à faire', /\breste|à faire|surveill|à réinstaller|à corriger/i, 'Que doit-il encore faire, ou surveiller ?']] },
};
const PROPRE = { // ce que ce dossier-là exige en plus
  7: { dir: [['Pour qui', /412/, 'Combien de personnes sont concernées ?'], ['Le risque pour elles', /risque|faux|méfi|arnaque|hameçon|escroqu/i, 'Que peut-il leur arriver, concrètement ?']],
    tech: [['L\'entrée : heure et compte', t => /0?2\s*[:hH]\s*41/.test(t) && /\bstage\b/i.test(t), 'La première entrée : à quelle heure, avec quel compte ?'], ['Ce que l\'intrus a laissé (deux traces au moins)', t => [/clés?(?![a-zà-ÿ])|authorized_keys/i, /cron|tâche/i, /service|maj-pilotes/i, /\bsupport\b/i].filter(r => r.test(t)).length >= 2, 'Cite au moins deux des quatre moyens qu\'il s\'était laissés pour revenir.'], ['D\'où l\'on est reparti', /\b141\b|16\s*(mars|\/03)/i, 'Quelle archive, ou quelle machine neuve ?']] },
  8: { min: { dir: 40, tech: 45 }, dir: [['Ce que cela change pour les gens', /donnée|supporter|billet|personne/i, 'Des données de supporters sont-elles touchées ? La billetterie marche-t-elle ?']],
    tech: [['Le premier dépôt : heure et endroit', t => /22\s*[:hH]\s*(47|14)/.test(t) && /photos|envoyer/i.test(t), 'À quelle heure, et par quelle page ?'], ['Le programme et son retour', /programme|mineur|minage|crontab|\.k\b/i, 'Quel programme tournait, et comment revenait-il ?']] },
};
const phrases = t => String(t || '').split(/[.!?]+(?:\s|$)|\n+/).filter(p => X.mots(p) >= 5).length;
X.rubriques = (n, k, t) => { const B = RUB[k], P = PROPRE[n] || PROPRE[7], min = (P.min || {})[k] || B.min, m = X.mots(t), J = X.jargon(t), va = (r, x) => (typeof r === 'function' ? r(x) : r.test(x)); t = String(t || '').replace(/’/g, '\'');
  const o = [['Longueur', m >= min && m <= B.max, `${m} mots. Vise entre ${min} et ${B.max}.`], ['De vraies phrases', phrases(t) >= 3, 'Écris au moins trois phrases complètes, terminées par un point.']];
  for (const [l, r, a] of [...B.R, ...P[k]]) o.push([l, va(r, t), a]);
  if (k === 'dir') o.push(['Aucun mot de métier', !J.length, `Gérard Blanc s'arrête sur : ${J.join(', ')}. Dis-le autrement.`]);
  return o.map(([l, ok, a]) => ({ l, ok: !!ok, a })); };
X.formeOk = (n, k, t) => X.rubriques(n, k, t).every(r => r.ok);
void fmt;
})(typeof window !== 'undefined' ? window : globalThis);
