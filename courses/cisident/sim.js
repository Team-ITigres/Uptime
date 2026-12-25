/* Uptime · Prouver qui l'on est (certification CISSP, 5.2, 5.3 et 5.6) — modèle sans DOM.
   Fil rouge : l'ouverture du centre de formation d'Aurora, du 1er mars au 19 avril 2027.
   Sommaire : 1. utilitaires ; 2. fédération (messages, contrôles, rejeu) ; 3. biométrie (taux d'erreur) ; 4. sessions ;
   5. documents ; 6. enregistrement et preuve d'identité ; 7. authentificateurs ; 8. portes (avec la biométrie) ; 9. enquête ; 10. raccordements ;
   11. cellule de crise ; 12. choix à options et preuves ; 13. opérations, états de départ et sauvegarde.
   L'état L est du JSON pur. Toute modification passe par X.act(L, opération, paramètres). */
(function (G) {
'use strict';
const X = G.CIID = {};

// ===================================================================== 1. utilitaires
const err = m => { const e = new Error(m); e.use = true; throw e; };
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = n => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const eur = n => num(n) + ' €';
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const long = s => { const [y, m, d] = s.split('-').map(Number); return `${JOURS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${y}`; };
const two = n => String(n).padStart(2, '0');
const h = (a, b = 0, c = 0) => a * 3600 + b * 60 + c;                                   // une heure de la journée, en secondes
const clock = s => `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
const hm = m => `${Math.floor(m / 60)} h ${two(m % 60)}`;                               // minutes depuis minuit
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// un taux se lit mieux en « 1 sur 2 500 » quand il est petit
const rate = p => p >= 0.0095 ? (p * 100).toFixed(p < 0.1 ? 1 : 0).replace('.', ',') + ' %' : p < 1e-7 ? 'moins de 1 sur 10 millions' : '1 sur ' + num(+(1 / p).toPrecision(2));
X.util = { clone, esc, num, eur, norm, long, clock, hm, rate };

// ===================================================================== 2. fédération : un message, des contrôles, un verdict
/* Un message m : { id, at (reçu à), iss, key (clé qui a signé), alt (contenu modifié après signature), aud, nb, na (validité),
   req (demande en attente chez l'application), irt (demande citée), aid (numéro unique), who, role ; en OIDC : ver, uri }.
   Une configuration c : { k: 'saml' | 'oidc', chk: {contrôle: booléen}, skew (minutes), keys: [clés de confiance] }. */
const F = X.F = {};
F.IDP = 'https://loge.aurora-sport.fr/idp';
F.SP = { saml: { n: 'Placéo', id: 'https://placeo.example/sp/aurora', acs: 'https://aurora.placeo.example/saml/acs' }, oidc: { n: 'Cursive', id: 'cursive-aurora', acs: 'https://aurora.cursive.example/retour' } };
F.KEYS = { k25: ['Certificat « loge-2025 »', 'expire le 30 juin 2027'], k27: ['Certificat « loge-2027 »', 'publié dans les métadonnées de la Loge le 22 mars'], kx: ['Certificat « test-integration »', 'reçu par courriel en 2025, clé connue de l\'intégrateur'] };
F.CHK = { // nom, ce qu'il compare, ce qui arrive sans lui
  sig: ['Signature', 'La clé qui a signé est-elle une clé de confiance, et le texte est-il intact ?', 'N\'importe qui écrit l\'identité de son choix.'],
  aud: ['Destinataire', 'Le message est-il écrit pour cette application ?', 'Un message destiné à une autre application ouvre celle-ci.'],
  exp: ['Validité', 'Est-on entre le début et la fin de validité ?', 'Un vieux message, retrouvé dans un journal, sert encore.'],
  irt: ['Demande citée', 'Le message répond-il à une demande que l\'application vient de faire ?', 'Un message arrive sans qu\'on l\'ait demandé, dans la session d\'un autre.'],
  rep: ['Usage unique', 'A-t-on déjà reçu ce numéro ?', 'Le même message ouvre deux sessions.'],
  pkce: ['Secret du départ (PKCE)', 'Celui qui échange le code est-il celui qui a commencé ?', 'Un code intercepté sert à un autre programme.'],
  uri: ['Adresse de retour exacte', 'L\'adresse est-elle celle qui a été déclarée, au caractère près ?', 'Le code part vers une page que l\'attaquant contrôle.'],
};
F.LAB = { saml: { aud: 'Audience', exp: 'NotBefore, NotOnOrAfter', irt: 'InResponseTo', rep: 'ID de l\'assertion', sig: 'Signature' }, oidc: { aud: 'aud', exp: 'iat, exp', irt: 'nonce', rep: 'code', sig: 'signature du jeton', pkce: 'code_verifier', uri: 'redirect_uri' } };
F.ORDER = { saml: ['sig', 'aud', 'exp', 'irt', 'rep'], oidc: ['uri', 'rep', 'pkce', 'sig', 'aud', 'exp', 'irt'] };
F.tests = (c, m, seen = []) => F.ORDER[c.k].map(id => {
  const s = c.skew * 60, sp = F.SP[c.k]; let ok = true, t = '';
  if (id === 'sig') { ok = !m.alt && c.keys.includes(m.key); t = m.alt ? 'Le texte ne correspond plus à la signature : il a été modifié.' : ok ? `Signé avec « ${F.KEYS[m.key][0]} », clé de confiance.` : `Signé avec « ${F.KEYS[m.key][0]} », que l'application ne connaît pas.`; }
  if (id === 'aud') { ok = m.aud === sp.id; t = ok ? 'Écrit pour cette application.' : `Écrit pour ${m.aud}.`; }
  if (id === 'exp') { const early = m.at < m.nb - s, late = m.at >= m.na + s; ok = !early && !late; t = early ? `Reçu ${m.nb - m.at} s avant le début de validité.` : late ? `Périmé depuis ${m.at - m.na > 7200 ? Math.round((m.at - m.na) / 3600) + ' h' : Math.max(1, Math.round((m.at - m.na) / 60)) + ' min'}.` : m.at < m.nb ? `En avance de ${m.nb - m.at} s, dans la tolérance.` : m.at >= m.na ? 'Périmé, mais accepté par la tolérance.' : 'Dans la fenêtre de validité.'; }
  if (id === 'irt') { ok = !!m.irt && m.irt === m.req; t = ok ? 'Répond à la demande en attente.' : m.irt ? 'Cite une demande qui n\'est pas celle de ce navigateur.' : 'Ne cite aucune demande.'; }
  if (id === 'rep') { ok = !seen.includes(m.aid); t = ok ? 'Premier passage de ce numéro.' : 'Ce numéro a déjà servi.'; }
  if (id === 'pkce') { ok = m.ver !== false; t = ok ? 'Le secret présenté correspond à l\'empreinte du départ.' : 'Le programme ne connaît pas le secret du départ.'; }
  if (id === 'uri') { ok = !m.uri || m.uri === sp.acs; t = ok ? 'Adresse identique à celle déclarée.' : `Adresse différente : ${m.uri}`; }
  return { id, on: !!c.chk[id], ok, t };
});
F.judge = (c, m, seen) => { const T = F.tests(c, m, seen), bad = T.find(t => t.on && !t.ok); return { ok: !bad, by: bad ? bad.id : '', T }; };
// rejoue une liste dans l'ordre de réception ; un message refusé ne consomme pas son numéro
F.replay = (c, list) => { const seen = []; return list.map(m => { const v = F.judge(c, m, seen); if (v.ok) seen.push(m.aid); return { m, ...v }; }); };
F.good = m => !m.bad;
F.runOk = (c, list) => F.replay(c, list).every(r => r.ok === F.good(r.m));
const msg = (k, id, at, o = {}) => ({ id, at, iss: F.IDP, key: 'k25', alt: false, aud: F.SP[k].id, nb: at - 30, na: at + 300, req: '_rq-' + id, irt: '_rq-' + id, aid: '_as-' + id, who: 'sarah.girard', role: 'guichet', bad: '', ...o });
F.TR = { // bad : contrôle qui doit refuser ce message ; w : la leçon, montrée après un rejeu réussi
  5: [
    msg('saml', 't1', h(9, 2, 10), { t: 'Réponse au nom de Sarah Girard.', w: 'Sarah prend son service. Tout correspond.' }),
    msg('saml', 't2', h(9, 4, 41), { who: 'maxime.roche', key: 'k27', t: 'Réponse au nom de Maxime Roche.', w: 'La Loge a signé avec son nouveau certificat, publié dans ses métadonnées. Le refuser aurait laissé Maxime dehors.' }),
    msg('saml', 't3', h(9, 5, 2), { aid: '_as-t1', req: '_rq-t1', irt: '_rq-t1', nb: h(9, 1, 40), na: h(9, 7, 10), bad: 'rep', t: 'Réponse au nom de Sarah Girard.', w: 'C\'est l\'assertion de 9 h 02, recopiée. Encore dans sa fenêtre, bien signée : seul son numéro la trahit.' }),
    msg('saml', 't4', h(9, 20, 15), { who: 'elsa.nguyen', nb: h(9, 20, 55), na: h(9, 26, 0), t: 'Réponse au nom d\'Elsa Nguyen.', w: 'L\'horloge de Placéo retarde de 40 secondes. C\'est le cas pour lequel existe la tolérance.' }),
    msg('saml', 't5', h(10, 11, 30), { who: 'antoine.renaud', role: 'gestion', aud: 'https://aurora.cursive.example/sp', bad: 'aud', t: 'Réponse au nom d\'Antoine Renaud.', w: 'Antoine s\'est bien connecté, mais à Cursive. Quelqu\'un a présenté ce message à une autre porte.' }),
    msg('saml', 't6', h(11, 47, 5), { who: 'lina.caron', nb: h(11, 34, 30), na: h(11, 40, 0), bad: 'exp', t: 'Réponse au nom de Lina Caron.', w: 'Sept minutes de retard : ce n\'est plus une horloge, c\'est un message conservé quelque part.' }),
    msg('saml', 't7', h(13, 30, 12), { who: 'antoine.renaud', role: 'admin', alt: true, bad: 'sig', t: 'Réponse au nom d\'Antoine Renaud.', w: 'Le rôle a été réécrit après la signature. C\'est le remboursement de 640 €.' }),
    msg('saml', 't8', h(15, 5, 44), { who: 'aya', irt: '', bad: 'irt', t: 'Réponse au nom d\'Aya.', w: 'Placéo n\'avait rien demandé. Une réponse sans question peut faire entrer Aya dans la session d\'un autre.' }),
  ],
  8: [
    msg('oidc', 'o1', h(16, 1, 5), { who: 'come.lorrain', role: 'educateur', key: 'k27', t: 'Connexion de Côme Lorrain.', w: 'Côme ouvre Cursive sur la tablette du terrain 1.' }),
    msg('oidc', 'o2', h(16, 3, 22), { who: 'come.lorrain', role: 'educateur', key: 'k27', ver: false, bad: 'pkce', t: 'Connexion de Côme Lorrain.', w: 'Un autre programme de la tablette a intercepté le code. Il ne connaît pas le secret du départ.' }),
    msg('oidc', 'o3', h(16, 9, 48), { who: 'hortense.monnier', role: 'medecin', key: 'k27', uri: 'https://aurora.cursive.example/retour/../annonces', bad: 'uri', t: 'Connexion d\'Hortense Monnier.', w: 'L\'adresse commence bien, puis remonte vers la page des annonces. Le code y aurait été livré.' }),
    msg('oidc', 'o4', h(16, 15, 31), { who: 'emilie.garnier', role: 'direction', key: 'k27', aud: 'placeo-aurora', bad: 'aud', t: 'Connexion d\'Émilie Garnier.', w: 'Ce jeton avait été émis pour Placéo.' }),
    msg('oidc', 'o5', h(16, 20, 0), { who: 'emilie.garnier', role: 'direction', key: 'k27', nb: h(16, 20, 35), t: 'Connexion d\'Émilie Garnier.', w: 'Le serveur de Cursive retarde de 35 secondes. La tolérance l\'absorbe.' }),
    msg('oidc', 'o6', h(16, 28, 9), { who: 'come.lorrain', role: 'educateur', key: 'k27', irt: '_rq-hier', bad: 'irt', t: 'Connexion de Côme Lorrain.', w: 'Le jeton répond à la connexion d\'hier. Il a été gardé, puis représenté.' }),
  ],
};
// banc libre : un message sain, et des façons de l'abîmer
F.TOY = {
  sain: ['Connexion normale', {}], modif: ['Rôle changé en « admin » après signature', { alt: true, role: 'admin', bad: 'sig' }], autre: ['Message écrit pour une autre application', { aud: 'https://autre.example/sp', bad: 'aud' }],
  vieux: ['Message de la veille', { nb: h(9, 0) - 86430, na: h(9, 0) - 86100, bad: 'exp' }], spont: ['Message que personne n\'a demandé', { irt: '', bad: 'irt' }], bis: ['Même message, une seconde fois', { bad: 'rep' }],
  code: ['Code présenté par un autre programme', { ver: false, bad: 'pkce', only: 'oidc' }], page: ['Retour vers une autre page', { uri: 'https://aurora.cursive.example/pub?suite=ailleurs', bad: 'uri', only: 'oidc' }],
};
F.toyList = k => Object.keys(F.TOY).filter(s => !F.TOY[s][1].only || F.TOY[s][1].only === k);
F.toyMsg = (k, s) => ({ ...msg(k, 'sain', h(9, 0)), ...F.TOY[s][1] });
F.toyRun = L => { const c = L.toy.fed, m = F.toyMsg(c.k, c.sc); return { m, ...F.judge(c, m, c.sc === 'bis' ? [m.aid] : []) }; };
const day = t => t < 0 ? 'hier, ' + clock(t + 86400) : clock(t); // un message de la veille le dit
F.fields = (k, m) => k === 'saml'
  ? [['Issuer', m.iss, 'sig'], ['NameID', m.who, ''], ['Attribut « role »', m.role, 'sig'], ['Audience', m.aud, 'aud'], ['NotBefore', day(m.nb), 'exp'], ['NotOnOrAfter', day(m.na), 'exp'], ['Reçu à', clock(m.at), 'exp'], ['InResponseTo', m.irt || '(absent)', 'irt'], ['Demande en attente', m.req, 'irt'], ['ID de l\'assertion', m.aid, 'rep'], ['Clé de signature', F.KEYS[m.key][0], 'sig'], ['Empreinte du contenu', m.alt ? 'différente de celle signée' : 'identique à celle signée', 'sig']]
  : [['iss', m.iss, 'sig'], ['sub', m.who, ''], ['role', m.role, 'sig'], ['aud', m.aud, 'aud'], ['client_id de l\'application', F.SP.oidc.id, 'aud'], ['iat', day(m.nb), 'exp'], ['exp', day(m.na), 'exp'], ['Reçu à', clock(m.at), 'exp'], ['nonce du jeton', m.irt || '(absent)', 'irt'], ['nonce de la demande', m.req, 'irt'], ['code', m.aid.replace('_as-', 'c.'), 'rep'], ['code_verifier', m.ver === false ? 'ne donne pas l\'empreinte annoncée' : 'donne l\'empreinte annoncée', 'pkce'], ['redirect_uri', m.uri || F.SP.oidc.acs, 'uri'], ['Signature', `${F.KEYS[m.key][0]}, contenu ${m.alt ? 'modifié' : 'intact'}`, 'sig']];

// ===================================================================== 3. biométrie : deux cloches, un seuil
/* Chaque capteur donne une note de ressemblance de 0 à 100. gen : notes des bonnes personnes ; imp : notes des autres. */
const B = X.B = {};
const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
// queue de la loi normale ; développement asymptotique au loin, où l'approximation d'erf perd sa précision
const tail = z => z < 3 ? 0.5 * (1 - erf(z / Math.SQRT2)) : Math.exp(-z * z / 2) / (z * Math.sqrt(2 * Math.PI)) * (1 - 1 / (z * z) + 3 / z ** 4);
B.SEN = {
  argos: { n: 'Argos 7', gen: [72, 14], imp: [30, 10], pub: '« Une seule erreur sur 100 000 ! »', price: '890 € par porte' },
  iliane: { n: 'Iliane P2', gen: [76, 8.5], imp: [28, 8], pub: '« Taux de croisement mesuré : 0,2 % »', price: '1 120 € par porte' },
};
B.rates = (sen, t, mode = '11', N = 1) => { const s = B.SEN[sen], f = tail((t - s.imp[0]) / s.imp[1]); return { far: mode === '1n' ? 1 - Math.pow(1 - Math.min(1, f), N) : f, frr: tail((s.gen[0] - t) / s.gen[1]) }; };
B.cer = sen => { const s = B.SEN[sen]; return (s.imp[0] * s.gen[1] + s.gen[0] * s.imp[1]) / (s.gen[1] + s.imp[1]); }; // seuil où les deux erreurs sont égales
B.DOOR = {
  inf: { n: 3, name: 'Armoire à pharmacie du centre', N: 40, pass: 300, tries: 4, far: 0.001, frr: 0.03 },
  srv: { n: 3, name: 'Salle des serveurs du siège', N: 6, pass: 60, tries: 2, far: 0.0001, frr: 0.1, two: true },
  ves: { n: 3, name: 'Vestiaire des éducateurs', N: 22, pass: 900, tries: 0, none: true },
  soin: { n: 8, name: 'Salle de soins', N: 25, pass: 200, tries: 3, far: 0.0005, frr: 0.02 },
};
B.doors = n => Object.keys(B.DOOR).filter(k => B.DOOR[k].n === n);
B.sen = L => L.n === 8 ? 'iliane' : L.bio.sen;
B.door = (L, k) => { const d = B.DOOR[k], c = L.bio.d[k]; if (!c.mode) return { st: '' }; if (c.mode === 'none') return { st: d.none ? 'ok' : 'ko', none: true }; if (!B.sen(L)) return { st: '' }; const r = B.rates(B.sen(L), c.t, c.mode, d.N); return { ...r, st: d.none || (d.two && c.mode !== '11') || r.far > d.far || r.frr > d.frr ? 'ko' : 'ok', ko: Math.round(d.pass * r.frr), far1: r.far > d.far, frr1: r.frr > d.frr }; };
B.sig = L => JSON.stringify([L.bio.sen, L.bio.d, L.ch.gab, L.ch.rep]);

// ===================================================================== 4. sessions : combien de temps une preuve reste-t-elle vraie ?
const S = X.S = {};
S.IDLE = { 5: '5 minutes', 10: '10 minutes', 15: '15 minutes', 30: '30 minutes', 60: '1 heure', 240: '4 heures' };
S.ABS = { 1: '1 heure', 4: '4 heures', 8: '8 heures', 12: '12 heures', 24: '24 heures', 168: '7 jours' };
S.SW = {
  phi: ['Connexion par clé d\'accès, sans code à recopier', 'La clé ne répond qu\'au vrai site.'], step: ['Nouvelle preuve avant de changer un IBAN', 'La personne se réauthentifie au moment du geste sensible.'],
  every: ['Nouvelle preuve à chaque page', 'La personne se réauthentifie sans arrêt.'], kill: ['Un changement de mot de passe ferme toutes les sessions', 'Les jetons déjà émis cessent de valoir.'],
  newa: ['Ajouter un authentificateur exige l\'ancien, et prévient la personne', 'Un message part vers l\'adresse connue.'], bind: ['Jeton lié au poste', 'Volé, il ne sert pas ailleurs. Le logiciel de comptabilité doit savoir le faire.'],
};
// le vol de session du 22 mars, rejoué sous une politique : à quel geste l'intrus est-il arrêté ?
S.play = L => {
  const p = L.pol, o = [], no = (k, t, w) => o.push({ k, t, w }); let open = true;
  if (p.phi) { no('ok', '08:16, la fausse page demande une connexion', 'La clé d\'accès ne reconnaît pas l\'adresse. Elle ne signe rien, et l\'intrus n\'obtient pas de session.'); open = false; } else no('ko', '08:16, la fausse page relaie la connexion', 'Le mot de passe et la notification passent. L\'intrus tient une session.');
  if (p.kill) no('ok', '10:00, Nadia change son mot de passe', 'Toutes les sessions tombent avec lui, même une session volée ailleurs.'); else no('ko', '10:00, Nadia change son mot de passe', 'Les sessions déjà ouvertes ne le remarquent pas.');
  if (p.step || p.every) no('ok', '10:20, une session volée veut changer un IBAN', 'Le logiciel demande une nouvelle preuve. L\'intrus n\'en a pas.'); else no('ko', '10:20, une session volée veut changer un IBAN', 'Rien n\'est demandé. L\'IBAN change.');
  if (p.newa) no('ok', '14:10, une session volée veut ajouter un téléphone', 'Il faut l\'authentificateur existant, et Nadia reçoit un message.'); else no('ko', '14:10, une session volée veut ajouter un téléphone', 'Le téléphone est ajouté sans bruit. L\'intrus revient quand il veut.');
  o.push({ k: p.abs <= 24 ? 'ok' : 'ko', t: 'Le lendemain, une session oubliée', w: p.abs <= 24 ? `Fermée au bout de ${S.ABS[p.abs]}.` : 'Encore ouverte. Un jeton copié mardi sert le dimanche suivant.' });
  o.push({ k: p.idle <= 60 ? 'ok' : 'ko', t: 'Un poste laissé seul pendant le déjeuner', w: p.idle <= 60 ? `Fermé après ${S.IDLE[p.idle]} sans activité.` : 'La session attend quatre heures quelqu\'un, n\'importe qui.' });
  o.open = open; return o;
};
// ce que le travail exige : une politique que les gens contournent ne protège personne
S.work = L => {
  const p = L.pol, o = [];
  if (L.n === 4) {
    o.push({ k: p.idle > 40 ? 'ok' : 'ko', t: 'Un appel de quarante minutes, facture à l\'écran', w: p.idle > 40 ? 'La session tient.' : 'La session tombe pendant l\'appel. Nadia laissera une vidéo tourner pour l\'éviter.' });
    o.push({ k: p.abs >= 12 ? 'ok' : 'ko', t: 'La journée de clôture, de 8 h à 18 h', w: p.abs >= 12 ? 'Une seule connexion, le matin.' : 'La session tombe au milieu du rapprochement.' });
    o.push({ k: p.every ? 'ko' : 'ok', t: 'Deux cents écritures à la suite', w: p.every ? 'Deux cents demandes de preuve. Au bout d\'une heure, on valide sans regarder.' : 'Aucune interruption inutile.' });
    o.push({ k: p.bind ? 'ko' : 'ok', t: 'Le logiciel de comptabilité', w: p.bind ? 'Il ne sait pas présenter un jeton lié : plus personne n\'entre avant la version de juillet.' : 'Il fonctionne avec le jeton actuel.' });
  } else {
    o.push({ k: p.idle > 6 ? 'ok' : 'ko', t: 'Six minutes de consignes, tablette sous le bras', w: p.idle > 6 ? 'La session tient.' : 'Il faut se reconnecter à chaque exercice.' });
    o.push({ k: p.idle <= 10 ? 'ok' : 'ko', t: 'Douze minutes oubliée sur le banc', w: p.idle <= 10 ? 'La session est fermée quand un joueur la ramasse.' : 'Un joueur ouvre les notes de ses camarades.' });
    o.push({ k: p.abs >= 8 ? 'ok' : 'ko', t: 'Un mercredi, de 13 h à 18 h 30', w: p.abs >= 8 ? 'Une seule connexion pour l\'après-midi.' : 'La session tombe au milieu de l\'entraînement.' });
    o.push({ k: p.abs <= 8 ? 'ok' : 'ko', t: 'La tablette du matin, reprise le soir par un autre', w: p.abs <= 8 ? 'La session du matin n\'existe plus.' : 'Elle est encore au nom de l\'éducateur du matin.' });
  }
  return o;
};
S.sig = L => { const p = clone(L.pol); delete p.ran; return JSON.stringify(p); };
S.ok = L => S.work(L).every(x => x.k === 'ok') && (L.n !== 4 || S.play(L).every(x => x.k === 'ok'));

// ===================================================================== 5. documents
X.DAYS = { 1: '2027-03-02', 2: '2027-03-10', 3: '2027-03-17', 4: '2027-03-24', 5: '2027-03-31', 6: '2027-04-07', 7: '2027-04-12', 8: '2027-04-16' };
X.WHO = { karim: 'Karim Haddad, DSI', amandine: 'Amandine Brun, directrice des ressources humaines', lea: 'Léa Martin, centre de services', hugo: 'Hugo Bernard, centre de services', nora: 'Nora Belkacem, DPO', emilie: 'Émilie Garnier, responsable du centre de formation', agathe: 'Agathe Simon, responsable de l\'atelier', claire: 'Claire Dubois, DAF', nadia: 'Nadia, comptable', antoine: 'Antoine Renaud, responsable de la billetterie', quentin: 'Quentin Lemaire, administrateur', sofiane: 'Sofiane Benali, administrateur', mehdi: 'Mehdi Bouzid, responsable de la sûreté', placeo: 'Placéo, éditeur de la billetterie en ligne', ondalis: 'Mélanie Faure, Ondalis', cursive: 'Cursive, éditeur du suivi des jeunes', gerard: 'Gérard Blanc, président' };
X.DOCS = { // n : missions où le document est ouvert ; ph : phrases citables comme preuve
  a1: { n: [1], from: 'karim', t: 'Cinq demandes avant midi', b: '<p>Le centre de formation ouvre le <b>19 avril</b>. Les premières demandes de comptes arrivent, et tout le monde est pressé.</p><p>Pour chacune, je veux trois réponses : de qui parle-t-on, la pièce est-elle vraie, et est-ce bien cette personne ? Ensuite seulement, tu ouvres, tu attends ou tu refuses.</p><p>Tu as <b>75 minutes</b>. Chaque contrôle en prend quelques-unes.</p>' },
  a2: { n: [1, 8], from: 'amandine', t: 'Règle d\'ouverture des comptes', b: '<p>Deux niveaux, validés par la direction :</p><h2>Compte standard</h2><p>Une personne unique au dossier RH, une pièce d\'identité valide, et la vérification que le demandeur est bien son titulaire.</p><h2>Compte renforcé</h2><p>Pour les données de mineurs, de santé ou de paiement : la même chose, avec une comparaison du visage devant un agent formé, sur place ou en visio.</p><p>Une étape qui manque se complète : on attend. Un signe de fraude se signale : on refuse. Ne pas confondre les deux évite d\'humilier un honnête homme, ou d\'aider l\'autre.</p>' },
  a3: { n: [1], from: 'lea', t: 'Ce qu\'on entend au téléphone', b: '<p>Trois appels en février, tous sur le même ton : « Je commence lundi, j\'ai perdu mon code, mon responsable est en réunion. » Ils connaissaient le matricule, la date de naissance et le nom du chef.</p><p>Tout cela se trouve en ligne, ou sur l\'affiche de l\'équipe. Savoir quelque chose sur une personne ne veut pas dire <b>être</b> cette personne.</p>' },
  b1: { n: [2], from: 'karim', t: 'Un verrou par porte', b: '<p>L\'audit de décembre a validé notre politique d\'accès : les administrateurs ont leur clé, les autres une double authentification. Mais une fausse page a passé cette double authentification en février. Il faut revoir le choix, population par population.</p><p>L\'enveloppe est de <b>800 €</b>, dont 90 € pour trois clés de réserve. Une clé coûte 30 €. Tout le monde n\'en aura pas.</p>', ph: [['b.signe', 'Un écart est signé par celui qui porte le risque, pas par celui qui l\'installe.'], ['b.poste', 'Quentin et Sofiane passent d\'une machine à l\'autre dans la même heure : rien ne doit être lié à un seul poste.'], ['b.seule', 'Si un administrateur perd sa seule clé un samedi, personne ne peut lui en refaire une avant lundi.']] },
  b2: { n: [2], from: 'claire', t: 'À la comptabilité', b: '<p>Nous validons les virements. Thomas, au commerce, a saisi son mot de passe et son code sur une fausse page en février. Cela ne doit pas arriver chez nous.</p>', ph: [['b.compta', 'Nous sommes quatre, chacune sur son propre poste, et aucune n\'a de téléphone professionnel.'], ['b.faux', 'Thomas a recopié son code sur la fausse page : le code était juste, et il a servi à un autre.']] },
  b3: { n: [2], from: 'antoine', t: 'Aux guichets', b: '<p>Les jours de match, tout le monde tourne. On n\'a pas trente secondes à perdre par client.</p>', ph: [['b.guichet', 'Quatorze personnes se relaient sur quatre postes, et les téléphones restent au vestiaire.'], ['b.file', 'Une connexion doit prendre moins de dix secondes.']] },
  b4: { n: [2], from: 'agathe', t: 'À l\'atelier', b: '<p>Le planning de l\'atelier, c\'est moi qui en réponds. Il n\'y a rien d\'autre sur cette borne, et elle ne donne accès à aucune messagerie.</p>', ph: [['b.atelier', 'Nous sommes huit, nous ouvrons le planning une fois par semaine sur la borne, et personne n\'y mettra son téléphone personnel.'], ['b.septembre', 'La borne sera remplacée le 6 septembre 2027.']] },
  b5: { n: [2], from: 'hugo', t: 'Ce qui se perd, ce qui se vole', b: '<p>Depuis janvier : neuf téléphones perdus, deux notifications acceptées par fatigue, une carte SIM remplacée chez un opérateur au nom d\'une commerciale.</p>', ph: [['b.voix', 'Quand quelqu\'un appelle pour retrouver son accès, je n\'ai que sa voix et ses réponses.'], ['b.siege', 'Au siège et au commerce, les soixante personnes ont toutes un téléphone professionnel récent.'], ['b.sms', 'La carte SIM remplacée a reçu les codes SMS à la place de la commerciale.']] },
  c1: { n: [3], from: 'mehdi', t: 'Trois portes, un lecteur', b: '<p>Le fournisseur propose de reconnaître la paume de la main. Il jure que son <b>Argos 7</b> ne se trompe « qu\'une fois sur 100 000 ». Un concurrent, l\'<b>Iliane P2</b>, est plus cher et promet moins.</p><p>J\'ai essayé les deux pendant une semaine avec quarante volontaires. Les notes sont dans la console.</p>', ph: [['c.srv', 'La salle des serveurs doit demander deux facteurs, et on n\'y entre que soixante fois par semaine.'], ['c.cent', 'Le commercial donne son taux de fausses acceptations. Il ne dit pas combien de bonnes personnes restent dehors au même réglage.'], ['c.garde', 'Un agent est toujours présent au poste de sûreté, avec la liste et les photos.']] },
  c2: { n: [3], from: 'nora', t: 'Avant de mesurer des mains', b: '<p>En France, un gabarit biométrique qui identifie quelqu\'un est une donnée sensible. Il faut une nécessité, écrite et défendable. Ailleurs, la règle change ; la question reste bonne.</p>', ph: [['c.commode', 'La commodité ne justifie pas de mesurer un corps : là où un badge suffit, on s\'arrête au badge.'], ['c.garde1', 'Le gabarit doit rester entre les mains de la personne, pas dans une base que l\'on peut copier d\'un coup.'], ['c.change', 'Un mot de passe volé se remplace. Une paume, non.']] },
  c3: { n: [3], from: 'emilie', t: 'La vie du centre', b: '<p>Le <b>vestiaire</b> des éducateurs contient des ballons, des chasubles et des sacs. Un badge ferait l\'affaire, mais le lecteur de paume serait « plus moderne ».</p><p>L\'<b>armoire à pharmacie</b>, c\'est autre chose.</p>', ph: [['c.pharma', 'Pour l\'armoire à pharmacie, quarante personnes sont inscrites, et une ouverture au mauvais nom fausse tout le registre des soins.'], ['c.plaie', 'Nos soignants ont souvent un gant, une plaie ou un pansement : il faut une autre façon d\'entrer, sans baisser l\'exigence.'], ['c.ballon', 'Le vestiaire ne contient que du matériel de sport.']] },
  d1: { n: [4], from: 'claire', t: 'Un IBAN a changé tout seul', b: '<p>Lundi 22 mars, l\'IBAN d\'un fournisseur a été modifié depuis la session de Nadia. Elle jure n\'avoir rien fait. Le mot de passe avait été changé le matin même, et la double authentification était active.</p><p>Quelqu\'un ment, ou nous n\'avons pas compris quelque chose. Je préfère la seconde hypothèse.</p>', ph: [['d.vire', 'Le virement part de la banque quarante minutes après ton arrivée dans mon bureau.'], ['d.cloture', 'Le jour de la clôture, on travaille de 8 h à 18 h sans se reconnecter.']] },
  d2: { n: [4], from: 'nadia', t: 'Ma journée de lundi', b: '<p>J\'ai reçu à 8 h 14 un message « Facture en attente ». La page m\'a demandé mon mot de passe, puis mon téléphone a sonné : j\'ai approuvé, comme tous les matins. La page a affiché une erreur.</p><p>J\'ai eu un doute. Hugo m\'a fait changer mon mot de passe à 10 h. Je n\'ai jamais ajouté de téléphone. Je suis partie à 16 h 45.</p>', ph: [['d.appel', 'Je passe parfois quarante minutes au téléphone avec un fournisseur, facture à l\'écran, sans toucher au clavier.'], ['d.tel', 'Je n\'ai jamais ajouté de téléphone.']] },
  d3: { n: [4], from: 'sofiane', t: 'Ce que la console peut faire', b: '<p>Le journal est complet, et les adresses en <code>198.51.100</code> appartiennent à un hébergeur. La messagerie garde ses règles tant qu\'on ne les supprime pas : copie avant de nettoyer.</p><p>Fermer les sessions ne sert à rien si l\'intrus garde un authentificateur à lui.</p>', ph: [['d.lie', 'Le logiciel de comptabilité ne saura présenter un jeton lié au poste qu\'avec la version de juillet.'], ['d.regle', 'La messagerie garde ses règles tant qu\'on ne les supprime pas.']] },
  e1: { n: [5], from: 'antoine', t: 'Placéo accepte tout le monde', b: '<p>Un remboursement de 640 € a été validé avec le rôle « admin » à mon nom. À cette heure-là, je déjeunais avec Gérard Blanc.</p><p>Placéo m\'a envoyé les huit réponses reçues hier. Toutes ont été acceptées. Je ne sais pas les lire.</p>', ph: [['e.tuile', 'Personne ne passe par un lien reçu : on ouvre Placéo, et Placéo nous envoie à la Loge.'], ['e.role', 'Je n\'ai jamais eu le rôle « admin ».']] },
  e2: { n: [5], from: 'placeo', t: 'Réglages de l\'espace Aurora', b: '<p>Notre produit vérifie la signature, le destinataire, la validité, la demande citée et l\'usage unique. Chaque contrôle peut être désactivé pendant une mise au point.</p><p>Tolérance d\'horloge conseillée : quelques minutes au plus, jamais zéro.</p>', ph: [['e.off', 'Le 26 février, votre intégrateur a demandé l\'arrêt des cinq contrôles « le temps de l\'ouverture ». Ils n\'ont jamais été remis.'], ['e.meta', 'Les certificats de confiance se prennent dans les métadonnées de votre fournisseur d\'identité, jamais dans un courriel.'], ['e.client', 'Ces réglages appartiennent au client : nous ne les changeons que sur sa demande écrite.']] },
  e3: { n: [5], from: 'quentin', t: 'Côté Loge', b: '<p>La Loge a publié son nouveau certificat « loge-2027 » le 22 mars. L\'ancien, « loge-2025 », reste valable jusqu\'au 30 juin : pendant ce temps, elle peut signer avec l\'un ou l\'autre.</p><p>Le certificat « test-integration » n\'est pas à nous. Sa clé traîne chez l\'intégrateur.</p>', ph: [['e.deux', 'Pendant le changement de certificat, les deux signatures de la Loge sont bonnes.'], ['e.test', 'La clé du certificat « test-integration » est connue de l\'intégrateur.']] },
  f1: { n: [6], from: 'karim', t: 'Trois maisons, une clé', b: '<p>Avant l\'ouverture, je veux savoir comment chaque application reconnaît les gens, et <b>quelle maison</b> répond de leur identité : la nôtre, le cloud, ou celle d\'un partenaire.</p><p>On me propose aussi un serveur de fédération au siège, pour « garder la main sur les mots de passe ».</p><p>Pose les raccordements, cite la phrase qui les impose, puis casse tout sur le papier.</p>', ph: [['f.secours', 'Nos comptes urgence01 et urgence02 ne doivent dépendre ni de la fédération, ni du téléphone de quelqu\'un.'], ['f.vend', 'La billetterie en ligne doit continuer à vendre, même si la liaison du siège est coupée.']] },
  f2: { n: [6], from: 'quentin', t: 'Les applications', b: '<p>Six raccordements à décider. J\'ai noté ce que chaque produit sait faire.</p>', ph: [['f.fic', 'SRV-FICHIERS01 est un serveur Windows du domaine : les postes du siège ont déjà un ticket.'], ['f.pla', 'Placéo n\'accepte que des assertions XML signées, par le navigateur.'], ['f.cur', 'Cursive a une application pour tablette et appelle nos services en arrière-plan : elle attend un jeton JSON.'], ['f.wifi', 'Les bornes Wi-Fi du centre envoient les demandes 802.1X à un serveur d\'authentification du siège.'], ['f.sw', 'Sur les commutateurs, je veux autoriser et tracer chaque commande, séparément de la connexion.'], ['f.por', 'Le logiciel des tourniquets ne connaît qu\'un seul compte, partagé, et ne parle aucun protocole.']] },
  f3: { n: [6], from: 'ondalis', t: 'Nos techniciens', b: '<p>Nous sommes six à intervenir chez vous, et l\'équipe change souvent.</p>', ph: [['f.ond', 'Nos techniciens ont déjà une identité forte chez nous, et elle est fermée le jour de leur départ.'], ['f.un', 'La plupart n\'interviennent qu\'une fois, pour une heure, en lecture.']] },
  f4: { n: [6], from: 'emilie', t: 'Les médecins vacataires', b: '<p>Huit médecins viendront une demi-journée par semaine. Ils ne sont pas salariés.</p>', ph: [['f.med', 'Chacun exerce seul : aucun n\'a d\'employeur qui puisse répondre de son identité.'], ['f.sal', 'Les salariés, eux, ouvrent le matin un poste du domaine, puis des services du cloud toute la journée.']] },
  g1: { n: [7], from: 'karim', t: 'Lundi, 6 h 50', b: '<p>La vente des billets du 24 avril ouvre à <b>8 h</b>. Sofiane est en route, tu es seul devant la console.</p><p>Ce que tu décides s\'écrit au journal de la cellule. Chaque geste prend du temps.</p>', ph: [['g.huit', 'La vente ouvre à 8 h, et elle ne dépend pas d\'Ondalis.'], ['g.reste', 'Mieux vaut un partenaire dehors jusqu\'à demain qu\'une confiance rebâtie à la hâte.']] },
  g2: { n: [7], from: 'ondalis', t: 'Contrat, annexe 3 : contacts', b: '<p>Urgence sécurité : Mélanie Faure, 04 65 71 20 00, poste 12. Ce numéro ne change que par avenant signé.</p>', ph: [['g.num', 'Toute alerte se confirme au 04 65 71 20 00, jamais à un numéro donné dans l\'alerte.'], ['g.cle', 'Un changement de clé s\'échange par les métadonnées, empreinte lue de vive voix.']] },
  g3: { n: [7], from: 'quentin', t: 'Mémo de la confiance Ondalis', b: '<p>L\'IdP d\'Ondalis signe pour ses six techniciens. Un compte est créé chez nous à leur première venue. Rebâtir la confiance demande 45 minutes : métadonnées, empreinte, essais.</p>', ph: [['g.journal', 'Le journal détaillé des connexions fédérées est écrasé à 7 h 35.'], ['g.six', 'Seuls six techniciens sont prévus : tech.ondalis1 à tech.ondalis6.'], ['g.sess', 'Suspendre la confiance n\'éteint pas les sessions déjà ouvertes.']] },
  h1: { n: [8], from: 'karim', t: 'Vendredi, 15 h', b: '<p>Le centre ouvre <b>lundi</b>. Voici ce qui reste : deux dossiers d\'identité, trois populations à équiper (<b>700 €</b>), la porte de la salle de soins, les tablettes, et Cursive.</p><p>Tu as <b>35 minutes</b> pour les dossiers. Ensuite, Émilie doit signer quelque chose de vrai.</p>', ph: [['h.reste', 'Je préfère une ouverture partielle et honnête à une ouverture complète et floue.']] },
  h2: { n: [8], from: 'emilie', t: 'Lundi matin, au centre', b: '<p>Le centre, c\'est moi qui en réponds. Je signerai ce que je comprends.</p>', ph: [['h.edu', 'Les vingt-deux éducateurs se partagent six tablettes, dehors, et leur téléphone reste au vestiaire.'], ['h.med', 'Les trois médecins ont chacun leur ordinateur portable et ouvrent des dossiers de santé.'], ['h.fam', 'Les quatre-vingt-dix familles viennent avec leur propre téléphone : je ne peux rien leur imposer d\'autre.'], ['h.banc', 'Une tablette oubliée sur le banc est ramassée en dix minutes par un joueur.'], ['h.merc', 'Le mercredi, la même personne garde sa tablette de 13 h à 18 h 30.']] },
  h3: { n: [8], from: 'nora', t: 'Les familles et la salle de soins', b: '<p>Le portail des familles montre des données de mineurs. Le reste du centre n\'en dépend pas.</p>', ph: [['h.lien', 'Il nous faut encore dix jours pour vérifier que chaque parent est bien le parent de l\'enfant qu\'il réclame.'], ['h.soin', 'La salle de soins compte vingt-cinq inscrits. Une personne prise pour une autre ouvrirait le mauvais dossier.'], ['h.perime', 'Pour un compte renforcé, une pièce périmée ne suffit pas.'], ['h.mai', 'Je relirai les accès du centre le lundi 3 mai.']] },
  h4: { n: [8], from: 'cursive', t: 'Mise au point terminée', b: '<p>Votre espace fonctionne ! Pour aller vite, seule la vérification de la signature est restée active. Les six derniers échanges sont dans la console.</p>', ph: [['h.off', 'Pour aller vite, seule la vérification de la signature est restée active.']] },
};
X.docsOf = n => Object.entries(X.DOCS).filter(([, d]) => d.n.includes(n)).map(([id, d]) => ({ id, ...d }));
X.phrases = n => X.docsOf(n).flatMap(d => (d.ph || []).map(([id, t]) => [id, `${X.WHO[d.from].split(',')[0]} : « ${t} »`]));

// ===================================================================== 6. enregistrement et preuve d'identité
X.CTRL = { // contrôle : nom, minutes, ce qu'il apprend
  hr: ['Rapprocher du dossier RH', 3, 'La personne existe-t-elle, et est-elle la seule de ce nom ?'], doc: ['Contrôler la pièce', 6, 'Puce, bande de lecture, dates, signes de retouche.'], face: ['Comparer le visage', 8, 'Le demandeur et la photo, devant un agent formé.'],
  call: ['Rappeler le numéro du dossier', 5, 'Le numéro déjà connu, pas celui de la demande.'], code: ['Envoyer un code à l\'adresse vérifiée', 10, 'Prouve l\'accès à cette adresse.'], quiz: ['Poser des questions personnelles', 4, 'Date de naissance, matricule, nom du chef.'],
};
X.STEP = { res: ['Resolution', 'De qui parle-t-on ? Une seule personne correspond.'], val: ['Validation', 'La pièce et ce qu\'elle dit sont-ils vrais ?'], ver: ['Verification', 'Le demandeur est-il bien cette personne ?'] };
X.PDEC = { open: 'Établir l\'identité et ouvrir le compte', wait: 'Attendre, et demander ce qui manque', deny: 'Refuser et signaler une usurpation' };
X.PF = { // ok : étape → [tenue ?, preuves acceptées], puis la décision
  come: { n: 1, who: 'Côme Lorrain', lev: 'renf', post: 'éducateur, équipe des moins de 15 ans', p: [['p1', 'Formulaire rempli au comptoir : né le 4 mai 1995, domicilié à Paris.'], ['p2', 'Il présente une carte d\'identité, avec une adresse à Rennes.'], ['p3', 'Émilie Garnier l\'attend sur le terrain dans vingt minutes.']],
    chk: { hr: 'Un seul Côme Lorrain, né le 4 mai 1995. Contrat signé le 22 février. Il a déménagé de Rennes à Paris en janvier.', doc: 'Puce lue, signature de l\'État valide, expiration en 2031. Nom, prénom et naissance identiques au dossier.', face: 'Julie Garnier compare son visage à la photo lue dans la puce, face à face. C\'est lui.', call: 'Son téléphone sonne dans sa poche.', code: 'Code reçu et rendu en une minute.', quiz: 'Il connaît tout, y compris la date de son entretien.' },
    ok: { res: [1, ['hr']], val: [1, ['doc']], ver: [1, ['face']] }, dec: 'open' },
  camille: { n: 1, who: 'Camille Royer', lev: 'std', post: 'nouvel accès, poste non précisé', p: [['p1', 'Courriel reçu d\'une messagerie personnelle : « Je commence bientôt, merci d\'ouvrir mon compte. »'], ['p2', 'Pièce jointe : photo d\'une carte d\'identité.']],
    chk: { hr: 'Deux Camille Royer au club : une éducatrice, contrat au 19 avril ; un saisonnier de billetterie, contrat d\'été. Aucun n\'a déclaré cette messagerie.', doc: 'Un pouce cache la date de naissance et le bas de la bande de lecture. Pas de signe de retouche, mais la pièce ne peut pas être contrôlée en entier.', face: 'Personne à comparer : la demande est arrivée par courriel.', call: 'Deux dossiers, deux numéros. Lequel rappeler ?', code: 'Aucune adresse vérifiée ne correspond à cette demande.', quiz: 'La réponse arrive par la même messagerie. Elle ne prouve rien de plus.' },
    ok: { res: [0, ['hr']], val: [0, ['doc']], ver: [0, ['face', 'p1', 'code']] }, dec: 'wait' },
  florian: { n: 1, who: 'Florian Maillard', lev: 'std', post: 'guichetier, arrivée le 15 mars', p: [['p1', 'Appel de 9 h 40, numéro masqué : « J\'ai perdu mon code d\'activation, il me le faut avant midi. »'], ['p2', 'Il donne sa date de naissance, son matricule et le nom d\'Antoine Renaud.']],
    chk: { hr: 'Un seul Florian Maillard, guichetier, arrivée le 15 mars. Numéro de téléphone au dossier.', doc: 'Aucune pièce : l\'appelant dit l\'avoir « envoyée hier ». Personne n\'a rien reçu.', face: 'Impossible au téléphone. Il refuse de passer en visio.', call: 'Florian Maillard décroche : « Je n\'ai appelé personne, et j\'ai mon code sous les yeux. »', code: 'L\'appelant demande de l\'envoyer à une autre adresse, « plus pratique ».', quiz: 'Toutes les réponses sont justes. Elles figurent aussi sur son profil public.' },
    ok: { res: [1, ['hr']], val: [0, ['doc', 'p1']], ver: [0, ['call', 'face']] }, must: ['call'], dec: 'deny' },
  hortense: { n: 1, who: 'Hortense Monnier', lev: 'renf', post: 'médecin vacataire du centre', p: [['p1', 'Demande faite en visio, depuis son cabinet.'], ['p2', 'Elle montre un passeport à la caméra.'], ['p3', '« Faites vite, j\'ai un patient dans cinq minutes. »']],
    chk: { hr: 'Une seule Hortense Monnier, convention signée. Adresse et numéro vérifiés en janvier.', doc: 'Son téléphone lit la puce pendant la séance : signature valide, expiration en 2033, données identiques au dossier.', face: 'L\'image se fige et la voix arrive en retard. Le contour du visage tremble quand elle tourne la tête. Mauvaise liaison ou image fabriquée : l\'agent refuse de conclure.', call: 'Messagerie du cabinet. Le répondeur est bien le sien, elle ne décroche pas.', code: 'Code envoyé à l\'adresse vérifiée. Pas de réponse dans le délai.', quiz: 'Elle répond juste, avec deux secondes de retard.' },
    ok: { res: [1, ['hr']], val: [1, ['doc']], ver: [0, ['face', 'code']] }, dec: 'wait' },
  gaspard: { n: 1, who: 'Gaspard Tournier', lev: 'std', post: 'intendant du centre', p: [['p1', 'Il se présente à l\'accueil et veut son compte tout de suite.'], ['p2', 'Il présente une carte d\'identité presque neuve.']],
    chk: { hr: 'Un seul Gaspard Tournier, contrat signé, numéro de téléphone au dossier.', doc: 'La clé de contrôle de la bande de lecture est fausse, et la puce ne répond pas. La photo dépasse du cadre d\'un millimètre.', face: 'Le visage est bien celui de la photo collée sur la carte.', call: 'Gaspard Tournier décroche, dans un train près de Nantes. Il n\'est pas à l\'accueil.', code: 'Le code part vers le téléphone du dossier. L\'homme de l\'accueil ne reçoit rien.', quiz: 'Il hésite sur la date de signature, puis tombe juste.' },
    ok: { res: [1, ['hr']], val: [0, ['doc']], ver: [0, ['call', 'code', 'doc']] }, dec: 'deny' },
  oscar: { n: 8, who: 'Oscar Delmotte', lev: 'renf', post: 'éducateur remplaçant', p: [['p1', 'Il se présente au centre, avec un passeport belge délivré en 2018.'], ['p2', 'Sur la photo, il n\'a pas de barbe et porte des lunettes.']],
    chk: { hr: 'Un seul Oscar Delmotte, contrat signé le 9 avril, nationalité belge.', doc: 'Puce lue, signature de l\'État belge valide, expiration en 2028. Données identiques au dossier.', face: 'L\'agente formée compare les oreilles, l\'écart des yeux et la cicatrice au menton. C\'est lui, barbe comprise.', call: 'Il décroche devant toi.', code: 'Code rendu en deux minutes.', quiz: 'Toutes ses réponses sont justes.' },
    ok: { res: [1, ['hr']], val: [1, ['doc']], ver: [1, ['face']] }, dec: 'open' },
  gabin: { n: 8, who: 'Gabin Thévenet', lev: 'renf', post: 'kinésithérapeute, dossiers de santé', p: [['p1', 'Il se présente au centre, recommandé par Émilie Garnier.'], ['p2', 'Il présente une carte d\'identité usée.']],
    chk: { hr: 'Un seul Gabin Thévenet, contrat signé, numéro au dossier.', doc: 'La carte est authentique, mais elle a expiré le 11 janvier 2027. Un renouvellement est en cours, d\'après le récépissé.', face: 'Le visage correspond à la photo. L\'agente n\'a aucun doute.', call: 'Son téléphone sonne sur le comptoir.', code: 'Code rendu aussitôt.', quiz: 'Il répond sans hésiter.' },
    ok: { res: [1, ['hr']], val: [0, ['doc']], ver: [1, ['face']] }, dec: 'wait' },
};
// bande de lecture d'une pièce : chaque date est suivie d'une clé (poids 7, 3, 1, reste de la division par dix ; OACI, Doc 9303)
X.key = t => [...t].reduce((a, c, i) => a + +c * [7, 3, 1][i % 3], 0) % 10;
X.MRZ = { come: ['950504', '310222'], camille: [null, null], hortense: ['820917', '330614'], gaspard: ['900312', '351108', 1], oscar: ['960821', '280405'], gabin: ['880130', '270111'] }; // naissance, expiration, écart de la clé imprimée
X.CAPT = { 1: 75, 8: 35 };
X.cases = n => Object.keys(X.PF).filter(k => X.PF[k].n === n);
X.pfTime = L => X.cases(L.n).reduce((a, k) => a + L.pf[k].run.reduce((b, c) => b + X.CTRL[c][1], 0), 0);
X.pfOk = (L, k) => { const s = L.pf[k], c = X.PF[k]; return s.dec === c.dec && (c.must || []).every(q => s.run.includes(q)) && Object.keys(X.STEP).every(q => s.st[q] === c.ok[q][0] && c.ok[q][1].includes(s.ev[q])); };
// ce que l'on dit au moment de décider, sans donner la réponse : la cohérence du dossier
X.pfSay = (L, k) => { const s = L.pf[k], o = []; const st = Object.keys(X.STEP); if (st.some(q => s.st[q] == null)) o.push('Il reste une étape à juger.'); if (st.some(q => s.st[q] != null && !s.ev[q])) o.push('Une étape jugée n\'a pas de preuve.'); if (s.dec === 'open' && st.some(q => s.st[q] !== 1)) o.push('Le compte s\'ouvre alors qu\'une étape n\'est pas tenue.'); if (s.dec && s.dec !== 'open' && st.every(q => s.st[q] === 1)) o.push('Les trois étapes sont tenues, et la personne reste dehors.'); return o; };

// ===================================================================== 7. authentificateurs et populations
/* cost : euros par personne ; aal : niveau atteignable (SP 800-63B-4) ; need : ce qu'il faut avoir ; stop : attaques arrêtées */
X.ATT = { leak: 'mot de passe volé ailleurs', sim: 'carte SIM remplacée', spam: 'notifications en rafale', phish: 'fausse page qui relaie' };
X.AUT = {
  pwd: { n: 'Mot de passe seul', f: 'Un facteur', cost: 0, aal: 1, need: '', stop: [] },
  sms: { n: 'Mot de passe et code par SMS', f: 'Deux facteurs', cost: 6, aal: 2, need: 'tel', stop: ['leak', 'spam'] },
  push: { n: 'Mot de passe et notification à approuver', f: 'Deux facteurs', cost: 0, aal: 2, need: 'tel', stop: ['leak', 'sim'] },
  totp: { n: 'Mot de passe et code d\'application (TOTP)', f: 'Deux facteurs', cost: 0, aal: 2, need: 'tel', stop: ['leak', 'sim', 'spam'] },
  sync: { n: 'Clé d\'accès synchronisée, sur le téléphone', f: 'Deux facteurs, sans mot de passe', cost: 0, aal: 2, need: 'tel', stop: ['leak', 'sim', 'spam', 'phish'] },
  hello: { n: 'Clé d\'accès liée au poste, avec code ou visage', f: 'Deux facteurs, sans mot de passe', cost: 0, aal: 3, need: 'own', stop: ['leak', 'sim', 'spam', 'phish'] },
  key: { n: 'Clé de sécurité matérielle, avec son code', f: 'Deux facteurs, sans mot de passe', cost: 30, aal: 3, need: '', stop: ['leak', 'sim', 'spam', 'phish'] },
};
X.POP = {
  adm: { n: 2, name: 'Administrateurs', q: 5, aal: 3, stop: ['phish'], tel: true, own: false, two: true, have: 'key', d: 'Ils ont déjà chacun une clé matérielle, depuis le passage aux clés d\'accès.' },
  cpt: { n: 2, name: 'Comptabilité', q: 4, aal: 2, stop: ['phish'], tel: false, own: true, d: 'Elles valident les virements.' },
  gui: { n: 2, name: 'Guichets', q: 14, aal: 2, stop: ['phish'], tel: false, own: false, d: 'Postes partagés, gestes rapides.' },
  sie: { n: 2, name: 'Siège et commerce', q: 60, aal: 2, stop: ['phish'], tel: true, own: true, d: 'Aujourd\'hui : mot de passe et notification sur le téléphone.' },
  ate: { n: 2, name: 'Atelier', q: 8, aal: 1, stop: [], tel: false, own: false, ex: true, d: 'Un planning, une borne, une fois par semaine.' },
  edu: { n: 8, name: 'Éducateurs', q: 22, aal: 2, stop: ['phish'], tel: false, own: false, d: 'Six tablettes partagées, sur les terrains.' },
  med: { n: 8, name: 'Médecins', q: 3, aal: 3, stop: ['phish'], tel: true, own: true, d: 'Dossiers de santé, sur leur portable.' },
  fam: { n: 8, name: 'Familles', q: 90, aal: 2, stop: ['phish'], tel: true, own: false, d: 'Le portail des parents, sur leur téléphone.' },
};
X.BUD = { 2: { cap: 800, fix: 90, t: 'trois clés de réserve' }, 8: { cap: 700, fix: 0, t: '' } };
X.pops = n => Object.keys(X.POP).filter(k => X.POP[k].n === n);
X.auCost = L => (X.BUD[L.n] ? X.BUD[L.n].fix : 0) + X.pops(L.n).reduce((a, k) => a + (L.au.m[k] ? X.AUT[L.au.m[k]].cost * X.POP[k].q * ((L.au.two[k] ? 2 : 1) - (X.POP[k].have === L.au.m[k] ? 1 : 0)) : 0), 0);
X.auBad = (L, k) => { // ce qui cloche entre une population et son authentificateur, dit comme on le découvrirait sur place
  const p = X.POP[k], m = L.au.m[k], a = X.AUT[m]; if (!m) return ['Rien n\'est choisi.']; const o = [];
  if (a.need === 'tel' && !p.tel) o.push('Ces personnes n\'ont pas de téléphone utilisable à ce moment-là.'); if (a.need === 'own' && !p.own) o.push('Elles n\'ont pas de poste attitré : la clé resterait sur la machine d\'un autre.');
  if (a.aal < p.aal) o.push(`Le niveau visé est AAL${p.aal}, celui-ci s'arrête à AAL${a.aal}.`); p.stop.filter(s => !a.stop.includes(s)).forEach(s => o.push(`Ne résiste pas à : ${X.ATT[s]}.`)); if (p.two && !L.au.two[k]) o.push('Aucun second exemplaire en cas de perte.'); return o;
};
X.auOk = (L, k) => !X.auBad(L, k).length && X.whyOk(L, 'au.' + k);
X.auSig = L => JSON.stringify([L.au.m, L.au.two, L.ch.rec, L.ch.reca, L.ch.exc, L.ch.exw, L.ch.exr]);
X.week = L => { // la semaine rejouée : une attaque par jour, la même pour tout le monde
  const m = k => X.AUT[L.au.m[k]] || { stop: [], n: 'rien' }, w = [], add = (d, t, ok, a, b) => w.push({ d, t, k: ok ? 'ok' : 'ko', w: ok ? a : b });
  add('Lundi', 'Une fausse page de connexion vise la comptabilité', m('cpt').stop.includes('phish'), 'La clé d\'accès ne reconnaît pas l\'adresse. Elle ne répond pas, et la page reste vide.', 'Le code est recopié sur la fausse page. Il est juste, et il sert à un autre dans la seconde.');
  add('Mardi', 'La même page arrive au commerce', m('sie').stop.includes('phish'), 'Le téléphone ne propose aucune clé pour ce site. Thomas appelle Hugo.', 'Thomas se connecte, encore. La messagerie part avec lui.');
  add('Mercredi', 'Trente notifications à 3 h du matin chez Sofiane', m('adm').stop.includes('spam'), 'Rien à approuver : il n\'y a pas de notification.', 'À la vingt-huitième, Sofiane appuie sur « Oui » pour dormir.');
  add('Jeudi', 'Match : quatorze personnes, quatre postes', !!L.au.m.gui && !['tel', 'own'].includes(m('gui').need), L.au.m.gui === 'pwd' ? 'Ça va vite. Le mot de passe du guichet est aussi sur un papier.' : 'On branche sa clé, on tape son code, on vend.', 'La file atteint le parking. Quelqu\'un ouvre une session et la laisse à tous.');
  add('Vendredi', 'Un mot de passe du club circule sur un forum', ['adm', 'cpt', 'gui', 'sie'].every(k => m(k).stop.includes('leak')), 'Il ne suffit pour aucun compte sensible.', 'Il ouvre directement un compte.');
  add('Samedi', 'Quentin perd sa clé dans le train', !!L.au.two.adm && !!L.au.m.adm, 'Il sort la seconde du coffre, et fait retirer la première.', 'Personne ne peut lui rendre son accès avant lundi.');
  add('Dimanche', 'Une voix pressée appelle le support : « C\'est moi, Maya »', ['desk', 'code'].includes(L.ch.rec), 'La voix ne suffit pas. Elle raccroche.', 'Hugo la croit. L\'accès de Maya change de mains.');
  return w;
};

// ===================================================================== 9. enquête : une journée, deux personnes sous le même nom
X.LOG = [ // [heure, session, adresse, appareil, fait, 'n' (Nadia) ou 'i' (intrus)]
  ['08:02', 'S-41', '10.10.10.42', 'PC-COMPTA03', 'Connexion : mot de passe et notification approuvée', 'n'],
  ['08:14', 'S-41', '10.10.10.42', 'PC-COMPTA03', 'Ouvre le lien d\'un message « Facture en attente »', 'n'],
  ['08:16', 'S-57', '198.51.100.23', 'Firefox, Linux', 'Connexion : mot de passe et notification approuvée', 'i'],
  ['08:19', 'S-41', '10.10.10.42', 'PC-COMPTA03', 'Ouvre le tableau des paies', 'n'],
  ['08:31', 'S-57', '198.51.100.23', 'Firefox, Linux', 'Lit 140 messages en deux minutes', 'i'],
  ['08:40', 'S-57', '198.51.100.23', 'Firefox, Linux', 'Crée une règle : tout message contenant « IBAN » va dans la corbeille', 'i'],
  ['10:00', 'S-41', '10.10.10.42', 'PC-COMPTA03', 'Change le mot de passe, avec le centre de services', 'n'],
  ['10:20', 'S-57', '198.51.100.23', 'Firefox, Linux', 'Modifie l\'IBAN du fournisseur Vitrerie Delon', 'i'],
  ['11:05', 'S-41', '10.10.10.42', 'PC-COMPTA03', 'Exporte le tableau des paies vers le dossier de la comptabilité', 'n'],
  ['14:10', 'S-57', '198.51.100.23', 'Firefox, Linux', 'Ajoute un authentificateur : « Téléphone 2 »', 'i'],
  ['16:45', 'S-41', '10.10.10.42', 'PC-COMPTA03', 'Se déconnecte', 'n'],
  ['22:50', 'S-88', '198.51.100.23', 'Firefox, Linux', 'Connexion : approuvée sur « Téléphone 2 »', 'i'],
];
X.LANE = { n: 'Nadia', i: 'Quelqu\'un d\'autre' };
X.CONT = { // geste : nom, minutes, conséquence
  bank: ['Appeler la banque et bloquer le virement', 10, 'Le virement est bloqué.'], sav: ['Copier le journal et les règles de messagerie', 10, 'Les preuves sont à l\'abri.'], aut: ['Retirer « Téléphone 2 » du compte', 5, 'L\'intrus n\'a plus d\'authentificateur à lui.'],
  rev: ['Fermer toutes les sessions de Nadia', 5, 'Les jetons en circulation ne valent plus rien.'], rule: ['Supprimer la règle « IBAN » de la messagerie', 5, 'Les messages du fournisseur arrivent de nouveau.'], wipe: ['Réinstaller PC-COMPTA03', 90, 'Le poste est neuf. Il n\'était pas en cause.'], all: ['Changer les 400 mots de passe du club', 240, 'Le support est saturé. Rien n\'est réglé.'], sanc: ['Convoquer Nadia avec les ressources humaines', 60, 'Une heure perdue, et une collègue qui ne signalera plus rien.'],
};
X.contain = L => { // une saisie incomplète ou dans un mauvais ordre a des conséquences dites
  const s = L.inv.seq, i = k => s.indexOf(k), o = []; let t = 0; const end = {}; s.forEach(k => { t += X.CONT[k][1]; end[k] = t; });
  if (i('bank') < 0 || end.bank > 40) o.push('Le virement est parti.'); if (i('sav') < 0) o.push('Rien n\'a été copié : la suite reposera sur des souvenirs.'); if (i('rule') >= 0 && (i('sav') < 0 || i('sav') > i('rule'))) o.push('La règle a été supprimée avant d\'être copiée.');
  if (i('rule') < 0) o.push('La règle « IBAN » continue de cacher les réponses du fournisseur.'); if (i('aut') < 0) o.push('« Téléphone 2 » reste enregistré : l\'intrus se reconnecte.'); if (i('rev') < 0) o.push('Les sessions volées restent ouvertes.'); else if (i('aut') > i('rev')) o.push('Sessions fermées trop tôt : l\'intrus s\'est reconnecté avec « Téléphone 2 » avant que tu le retires.');
  if (['wipe', 'all', 'sanc'].some(k => i(k) >= 0)) o.push('Un geste sans rapport avec la cause a coûté du temps, ou une confiance.'); return { bad: o, end, t };
};

// ===================================================================== 10. raccordements : protocoles, maisons, pannes
X.PROTO = { kerb: ['Kerberos', 'Un ticket par service, dans le domaine'], saml: ['SAML 2.0', 'Une assertion XML signée, par le navigateur'], oidc: ['OpenID Connect', 'Un jeton JSON signé, sur OAuth 2.0'], rad: ['RADIUS', 'L\'accès au réseau : Wi-Fi, VPN'], tac: ['TACACS+', 'L\'administration des équipements, commande par commande'], vault: ['Coffre de mots de passe', 'Déjà en service : emprunt nominatif d\'un compte partagé'] };
X.HOUSE = { ad: ['Annuaire du siège seul', 'Le domaine, sans le cloud'], hyb: ['Annuaire du siège, relié au cloud', 'Une identité, deux lieux'], cloud: ['Comptes du cloud seul', 'Créés et fermés par nous'], part: ['La maison du partenaire', 'Il authentifie, nous lui faisons confiance'], dup: ['Un compte créé dans chaque application', 'Autant de mots de passe que de portes'] };
X.APP = { fic: ['Fichiers du siège (SRV-FICHIERS01)', ['kerb']], pla: ['Placéo, billetterie en ligne', ['saml']], cur: ['Cursive, suivi des jeunes', ['oidc']], wif: ['Wi-Fi du centre', ['rad']], com: ['Commutateurs', ['tac']], por: ['Tourniquets, compte partagé', ['vault']] };
X.PPL = { sal: ['Salariés du club', ['hyb']], ond: ['Techniciens d\'Ondalis', ['part']], med: ['Médecins vacataires', ['cloud']] };
X.arcSig = L => JSON.stringify([L.arc.app, L.arc.ppl, L.ch.hyb, L.ch.brk, L.ch.jit, L.ch.out]);
X.year = L => {
  const a = L.arc.app, p = L.arc.ppl, c = L.ch, w = [], add = (d, t, ok, x, y) => w.push({ d, t, k: ok ? 'ok' : 'ko', w: ok ? x : y });
  add('Mai', 'Une pelleteuse coupe la liaison du siège', p.sal === 'hyb' && c.hyb === 'phs', 'Le cloud vérifie lui-même les mots de passe. Les guichets vendent, le siège travaille en local.', 'La vérification passe par le siège, ou par nulle part. La billetterie s\'arrête avec lui.');
  add('Juin', 'Le service d\'identité du cloud tombe deux heures', a.fic === 'kerb' && c.brk === 'two', 'Les fichiers du siège répondent encore, et les comptes de secours ouvrent la console.', 'Personne ne peut entrer pour réparer.');
  add('Juillet', 'Un technicien quitte Ondalis un vendredi', p.ond === 'part' && c.out === 'sig', 'Sa maison le ferme, le signal arrive ici, et son compte local se désactive.', 'Son accès chez nous lui survit. Il s\'en servira en août.');
  add('Septembre', 'Un nouveau technicien vient pour une heure', p.ond === 'part' && c.jit === 'min', 'Son compte naît à la première connexion, en lecture seule.', 'Il attend une création de compte, ou naît avec tous les droits.');
  add('Octobre', 'Une commande de trop sur un commutateur', a.com === 'tac', 'Le journal donne la commande, l\'heure et le nom.', 'On sait que quelqu\'un était connecté. On ne sait pas ce qu\'il a tapé.');
  add('Novembre', 'Un tourniquet ouvert à 2 h du matin', a.por === 'vault', 'Le coffre dit qui avait emprunté le compte partagé, et le mot de passe a déjà changé.', 'Le compte s\'appelle « admin ». Neuf personnes le connaissent.');
  add('Décembre', 'Un médecin vacataire arrête', p.med === 'cloud', 'Un seul compte à fermer, chez nous.', 'Chacun croit que l\'autre l\'a fermé.');
  return w;
};

// ===================================================================== 11. cellule de crise du 12 avril : 6 h 50 à 8 h
const T0 = 410; // 6 h 50, en minutes
X.CRI0 = T0; X.CRIEND = 480;
X.NEWS = [ // [minute depuis 6 h 50, qui, quoi]
  [0, 'Courriel « Ondalis sécurité »', '« Notre clé de signature a été copiée cette nuit. Appelez-nous vite au 06 39 98 00 00. »'],
  [6, 'Alerte de Placéo', 'Connexion fédérée de « tech.ondalis7 », rôle « admin ». Compte créé à l\'instant.'],
  [22, 'Antoine Renaud', '« J\'ouvre la vente à 8 h. Ça marchera ? »'],
  [34, 'Courriel « Ondalis sécurité »', '« Voici notre nouvelle clé, en pièce jointe. Importez-la tout de suite pour rétablir le service. »'],
  [48, 'Un responsable d\'Ondalis, au téléphone', '« Deux techniciens ont une intervention prévue à 8 h 15 sur l\'hébergement. »'],
];
X.CACT = { // geste : nom, minutes, conséquence lue au journal
  call: ['Appeler Ondalis au numéro du contrat', 5, 'Mélanie Faure confirme : la clé a bien été copiée. Elle n\'a envoyé aucun courriel.'], callm: ['Appeler le numéro du courriel', 5, 'Une voix pressée te demande d\'importer « la nouvelle clé ». Ce numéro n\'est pas au contrat.'],
  cut: ['Suspendre la confiance envers l\'IdP d\'Ondalis', 3, 'Aucun nouveau message signé par Ondalis n\'est accepté. Les salariés du club ne remarquent rien.'], all: ['Couper toute la connexion unique du club', 3, 'Plus personne n\'entre nulle part. Le téléphone d\'Antoine sonne.'],
  rev: ['Fermer les sessions nées de cette confiance', 4, 'Quatre sessions fermées, dont celle de « tech.ondalis7 ».'], log: ['Copier les journaux de la Loge et de Placéo', 8, 'Copie scellée, empreinte notée.'], dis: ['Désactiver « tech.ondalis7 » et chercher d\'autres comptes créés', 8, 'Un seul compte en trop. Il avait ouvert 212 fiches de clients.'], del: ['Supprimer « tech.ondalis7 »', 2, 'Le compte disparaît, avec son historique.'],
  imp: ['Importer la clé reçue par courriel', 4, 'La clé de l\'attaquant devient une clé de confiance.'], reb: ['Rebâtir la confiance avec Ondalis', 45, 'Métadonnées, empreinte lue de vive voix, essais.'], tmp: ['Ouvrir deux accès temporaires, nominatifs et accompagnés', 12, 'Deux techniciens connus, identité vérifiée au téléphone du contrat, accès jusqu\'à midi.'],
  kar: ['Prévenir Karim', 3, 'Karim approuve et vient.'], nor: ['Prévenir Nora avec les faits', 5, 'Nora note l\'heure à laquelle le club l\'a su.'], ant: ['Répondre à Antoine', 3, 'Antoine sait ce qui marche et ce qui ne marche pas.'], pwd: ['Changer les 400 mots de passe du club', 60, 'Aucun mot de passe n\'était en cause.'],
};
X.CRIP = { tmp: ['call', 'Tu ne peux pas vérifier l\'identité des techniciens : tu n\'as encore parlé à personne d\'Ondalis au bon numéro.'], nor: ['dis', 'Nora te demande quelles données ont été lues. Tu ne le sais pas encore.'], reb: ['call', 'Personne d\'Ondalis n\'est au bout du fil pour lire l\'empreinte.'], rev: ['cut', 'Les sessions se rouvriraient aussitôt : la confiance est encore active.'] };
X.CRIA = { dis: 6, del: 6, imp: 34, ant: 22, tmp: 48 }; // un geste n'existe qu'après la nouvelle qui le fait naître
X.criT = L => L.cri.seq.reduce((a, k) => a + (k[0] === 'w' ? +k.slice(1) : X.CACT[k][1]), 0);
X.criAt = (L, k) => { let t = 0; for (const s of L.cri.seq) { t += s[0] === 'w' ? +s.slice(1) : X.CACT[s][1]; if (s === k) return t; } return Infinity; };
X.criIn = (L, ...k) => k.every(x => L.cri.seq.includes(x));

// ===================================================================== 11 bis. bancs libres : connexion unique, groupes et rôles, mots de passe
/* Connexion unique : une session chez le fournisseur d'identité, et une session par application. Chacune vit sa vie. */
const U = X.U = {};
U.APP = { pla: ['Placéo', 8, true], cur: ['Cursive', 1, true], doc: ['Documents', 24, false] }; // nom, durée de session en heures, sait recevoir un ordre de déconnexion
U.fresh = () => ({ t: 0, idp: 0, app: { pla: -1, cur: -1, doc: -1 }, asked: 0, log: ['Il est 8 h. Côme vient de prouver son identité à la Loge.'], did: [] });
U.on = (z, k) => k === 'idp' ? z.idp >= 0 && z.t - z.idp < 10 : z.app[k] >= 0 && z.t - z.app[k] < U.APP[k][1];
U.do = (z, k, a) => {
  const say = m => { z.log.unshift(`${8 + z.t} h. ${m}`); z.log = z.log.slice(0, 7); }, n = a && U.APP[a][0]; if (!z.did.includes(k + (a || ''))) z.did.push(k + (a || ''));
  if (k === 'open') { if (U.on(z, a)) return say(`${n} est déjà ouvert.`); if (!U.on(z, 'idp')) { z.idp = z.t; z.asked++; say(`${n} renvoie Côme à la Loge, qui redemande sa clé.`); } else say(`${n} s'ouvre sans rien demander : la Loge connaît déjà Côme.`); z.app[a] = z.t; }
  if (k === 'out') { if (!U.on(z, a)) return say(`${n} n'était pas ouvert.`); z.app[a] = -1; say(U.on(z, 'idp') ? `Côme quitte ${n}. Un clic suffirait à y revenir : la Loge, elle, est restée ouverte.` : `Côme quitte ${n}.`); }
  if (k === 'idp') { z.idp = -1; const still = Object.keys(U.APP).filter(q => U.on(z, q)); say(still.length ? `Côme quitte la Loge. Restent ouverts : ${still.map(q => U.APP[q][0]).join(', ')}.` : 'Côme quitte la Loge. Plus rien n\'est ouvert.'); if (still.length && !z.did.includes('reste')) z.did.push('reste'); }
  if (k === 'slo') { z.idp = -1; Object.keys(U.APP).forEach(q => { if (U.APP[q][2]) z.app[q] = -1; }); say(U.on(z, 'doc') ? 'Déconnexion générale. Documents n\'a pas compris l\'ordre, et reste ouvert.' : 'Déconnexion générale. Tout est fermé.'); }
  if (k === 'wait') { z.t++; const dead = Object.keys(U.APP).filter(q => z.app[q] >= 0 && z.t - z.app[q] === U.APP[q][1]); say(dead.length ? `Une heure passe. Session expirée : ${dead.map(q => U.APP[q][0]).join(', ')}.` : 'Une heure passe.'); }
};
/* Banc des attaques : ce que fait l'attaquant, et l'étape où une méthode l'arrête. */
X.STEPS = {
  leak: ['Il trouve un mot de passe du club sur un forum.', 'Il l\'essaie sur la messagerie.', 'Il cherche ce qu\'on lui demande d\'autre.', 'Il ouvre la messagerie.'], sim: ['Il se fait passer pour Maya chez l\'opérateur.', 'L\'opérateur active une nouvelle carte SIM.', 'Les messages de Maya arrivent chez lui.', 'Il ouvre la messagerie.'],
  spam: ['Il connaît déjà le mot de passe.', 'Il lance trente connexions à 3 h du matin.', 'Le téléphone de Sofiane sonne trente fois.', 'Sofiane appuie sur « Oui ». Il entre.'], phish: ['Il envoie un lien vers une copie de la page de connexion.', 'Thomas y tape ce qu\'on lui demande.', 'La copie transmet tout au vrai site, dans la seconde.', 'Le vrai site ouvre une session : la sienne.'],
};
X.STOP = { // [étape où l'attaque s'arrête, pourquoi]
  leak: { sms: [2, 'Un code part vers le téléphone de la vraie personne.'], push: [2, 'Le téléphone de la vraie personne sonne. Elle refuse.'], totp: [2, 'Il manque le code du moment.'], sync: [1, 'Il n\'y a pas de mot de passe à essayer.'], hello: [1, 'Il n\'y a pas de mot de passe à essayer.'], key: [1, 'Il n\'y a pas de mot de passe à essayer.'] },
  sim: { push: [2, 'L\'application est liée au téléphone, pas au numéro.'], totp: [2, 'Le code naît dans l\'application, pas dans un message.'], sync: [2, 'La clé ne voyage pas par SMS.'], hello: [2, 'La clé est dans le poste.'], key: [2, 'La clé est dans la poche de Maya.'] },
  spam: { sms: [2, 'Il reçoit trente codes, et n\'a rien à approuver. Il reste à ne les lire à personne.'], totp: [2, 'Rien ne sonne.'], sync: [1, 'Personne d\'autre ne peut lancer la connexion.'], hello: [1, 'Personne d\'autre ne peut lancer la connexion.'], key: [1, 'Personne d\'autre ne peut lancer la connexion.'] },
  phish: { sync: [1, 'Le téléphone n\'a pas de clé pour cette adresse. Il se tait, et rien n\'est tapé.'], hello: [1, 'Le poste n\'a pas de clé pour cette adresse.'], key: [1, 'La clé signe pour l\'adresse réelle, qui n\'est pas la bonne.'] },
};
/* Groupes et rôles : la personne entre dans un groupe, le groupe porte des rôles, le rôle porte des droits. */
const Rl = X.Rl = {};
Rl.WHO = { come: ['Côme Lorrain', 'éducateur, moins de 15 ans'], hortense: ['Hortense Monnier', 'médecin'], lea: ['Léa Martin', 'centre de services'] };
Rl.GRP = { 'GRP-Educ-U15': ['presence', 'notes15'], 'GRP-Educ-U18': ['presence', 'notes18'], 'GRP-Medecins': ['sante'], 'GRP-Support': ['acces'], 'GRP-Direction-Centre': ['presence', 'notes15', 'notes18', 'bilan'] };
Rl.ROLE = { presence: 'Saisir les présences', notes15: 'Lire et écrire les notes des moins de 15 ans', notes18: 'Lire et écrire les notes des moins de 18 ans', sante: 'Ouvrir les dossiers de santé', acces: 'Rendre un accès perdu', bilan: 'Lire les bilans du centre', admin: 'Administrer Cursive' };
Rl.fresh = () => ({ g: { come: ['GRP-Direction-Centre'], hortense: ['GRP-Medecins'], lea: ['GRP-Support'] }, jit: 0, used: 0, h: 0 });
Rl.of = (z, w) => [...new Set(z.g[w].flatMap(g => Rl.GRP[g]))].concat(w === 'lea' && z.jit > 0 ? ['admin'] : []);
/* Mots de passe : la longueur et une liste de refus, sans règle de composition (SP 800-63B-4, 3.1.1). Le texte essayé n'est jamais gardé. */
X.BLOCK = ['motdepasse', 'password', 'azertyuiop', 'azerty123', 'qwertyuiop', 'aurora2026', 'aurora2027', 'aurorasport', 'bienvenue2027', 'p@ssw0rd2027', 'changezmoi2027', 'allezaurora2027', 'azertyuiopqsdfgh', 'motdepasse123456', '123456789012345'];
X.pwTest = (v, mfa) => { const min = mfa ? 8 : 15, o = [], t = String(v || ''); if (t.length < min) o.push(['court', `${t.length} caractère${t.length > 1 ? 's' : ''} : il en faut ${min} au moins ${mfa ? 'quand un second facteur l\'accompagne' : 'quand il est seul'}.`]); if (X.BLOCK.includes(norm(t).replace(/\s/g, ''))) o.push(['liste', 'Il figure dans la liste des mots de passe connus ou attendus. Un attaquant commence par là.']); return o; };

// ===================================================================== 12. choix à options, et preuves
X.CH = { // chaque proposition se défend ; une phrase des pièces ou une règle du cours écarte les autres
  rec: ['Retrouver un accès perdu, pour les salariés', { voix: 'Un rappel par Hugo, qui connaît la voix de chacun', quest: 'Trois questions personnelles, choisies à l\'embauche', desk: 'Une nouvelle preuve d\'identité, puis un accès temporaire', mail: 'Un lien envoyé à la messagerie privée du salarié' }],
  exc: ['Écart : la compensation', { chg: 'Mot de passe changé chaque mois par Agathe', ro: 'Planning en lecture seule, borne sans messagerie', aff: 'Rappel des règles affiché près de la borne' }], exw: ['Écart : qui accepte le risque', { karim: X.WHO.karim, quentin: X.WHO.quentin, hugo: X.WHO.hugo, agathe: X.WHO.agathe }], exr: ['Écart : jusqu\'à quand', { inc: 'Jusqu\'au prochain incident', sep: 'Jusqu\'au lundi 6 septembre 2027', non: 'Jusqu\'à la fin du contrat de la borne' }],
  gab: ['Où vit le gabarit de la paume ?', { srv: 'Dans une base chiffrée, au siège', four: 'Chez le fabricant du lecteur, sous contrat', card: 'Dans le badge de la personne', two: 'Dans deux bases chiffrées, siège et stade' }], rep: ['Le lecteur refuse une bonne personne', { agent: 'Un agent vérifie l\'identité, ouvre et le note', bas: 'On baisse un peu le seuil de cette porte', ami: 'Un collègue inscrit ouvre à sa place', att: 'La personne refait son inscription le lendemain' }],
  cau: ['Ce qui s\'est passé', { spam: 'Nadia a cédé à une rafale de notifications', mdp: 'Son mot de passe a été deviné, puis utilisé', nad: 'Nadia a modifié l\'IBAN et préfère le cacher', rel: 'Une fausse page a relayé sa connexion', sim: 'Sa carte SIM a été remplacée chez l\'opérateur' }], pwn: ['Pourquoi changer le mot de passe n\'a rien arrêté', { faible: 'Le nouveau mot de passe ressemblait trop à l\'ancien', ses: 'La session déjà ouverte n\'en avait plus besoin', tard: 'Le changement n\'avait pas atteint tous les services', copie: 'L\'intrus a lu le nouveau dans la messagerie' }],
  r5c: ['Cause du remboursement', { cle: 'La clé de signature de la Loge a été copiée', mfa: 'La double authentification a été contournée', ant: 'Antoine a laissé sa session ouverte à midi', off: 'Placéo ne contrôlait plus les réponses reçues' }], r5w: ['Qui remet les contrôles en place', { pla: 'Placéo, puisque le produit est le sien', aur: 'Aurora, par une demande écrite à Placéo', int: 'L\'intégrateur, puisqu\'il les a fait arrêter', que: 'Quentin, depuis la console de la Loge' }],
  hyb: ['Où le mot de passe des salariés est-il vérifié ?', { fed: 'Au siège, par le serveur de fédération proposé', pta: 'Au siège, par des agents reliés au cloud', phs: 'Dans le cloud, sur des empreintes synchronisées' }], brk: ['Les comptes urgence01 et urgence02', { fed: 'Les fédérer, comme tous les autres comptes', two: 'Les laisser hors fédération, clés au coffre', kar: 'Les relier au téléphone de Karim et de Quentin', non: 'Les fermer : les administrateurs ont déjà deux clés' }],
  jit: ['À la première venue d\'un technicien', { pre: 'Son compte existe déjà, créé avec toute l\'équipe', adm: 'Son compte naît à la connexion, rôle « admin »', min: 'Son compte naît à la connexion, rôle « lecture »' }], out: ['À son départ', { ann: 'La revue annuelle des comptes le retire', sig: 'Ondalis envoie un signal, qui ferme son compte ici', rien: 'Rien à faire : sa maison ne l\'authentifie plus' }],
  c7a: ['Ce qui attendra', { ven: 'L\'ouverture de la vente, le temps de tout vérifier', log: 'L\'examen des fiches lues par le compte en trop', rien: 'Rien : la confiance peut être rebâtie avant 8 h', reb: 'Le retour d\'Ondalis dans la fédération, cet après-midi' }], c7o: ['Condition du retour d\'Ondalis', { mail: 'Un rapport d\'incident signé par sa direction', emp: 'Une nouvelle clé, empreinte lue au numéro du contrat', jour: 'Vingt-quatre heures sans connexion suspecte' }],
  dec: ['Décision', { all: 'Ouvrir lundi à tous, familles comprises, avec un journal renforcé', non: 'Reporter toute l\'ouverture au 3 mai, quand tout sera vérifié', part: 'Ouvrir lundi aux éducateurs et aux médecins, les familles ensuite', wait: 'Ouvrir lundi à tous, et vérifier les familles dans les dix jours' }], sig: ['Qui signe', { karim: X.WHO.karim, nora: X.WHO.nora, cursive: X.WHO.cursive, emilie: X.WHO.emilie }], rvw: ['Prochaine revue', { an: 'Dans un an, avec l\'audit', mai: 'Le lundi 3 mai 2027', inc: 'Au prochain incident' }],
};
X.WHY = { // preuves acceptées : clé du choix → phrases
  'au.adm': ['b.poste', 'b.seule'], 'au.cpt': ['b.compta', 'b.faux'], 'au.gui': ['b.guichet'], 'au.sie': ['b.siege', 'b.faux'], 'au.ate': ['b.atelier'], rec: ['b.voix'],
  'bio.inf': ['c.pharma'], 'bio.srv': ['c.srv'], 'bio.ves': ['c.commode', 'c.ballon'], sen: ['c.cent'], gab: ['c.garde1', 'c.change'], rep: ['c.plaie', 'c.garde'],
  r5: ['e.off'], r5w: ['e.client'], 'arc.fic': ['f.fic'], 'arc.pla': ['f.pla'], 'arc.cur': ['f.cur'], 'arc.wif': ['f.wifi'], 'arc.com': ['f.sw'], 'arc.por': ['f.por'], 'arc.sal': ['f.sal'], 'arc.ond': ['f.ond'], 'arc.med': ['f.med'], hyb: ['f.vend'], brk: ['f.secours'], jit: ['f.un'],
  c7: ['g.reste'], c7n: ['g.num'], c7v: ['g.huit', 'g.six'], c7s: ['g.sess'], 'au.edu': ['h.edu'], 'au.med': ['h.med'], 'au.fam': ['h.fam'], 'bio.soin': ['h.soin'], dec: ['h.lien', 'h.reste'],
};
X.ABOUT = { // de quoi parle chaque phrase, et sur quoi porte chaque décision : sert à dire pourquoi une preuve ne suffit pas
  'b.signe': 'la signature des écarts', 'b.poste': 'les machines des administrateurs', 'b.seule': 'la perte d\'une clé d\'administrateur', 'b.compta': 'le matériel de la comptabilité', 'b.faux': 'la fausse page qui a trompé un salarié équipé d\'un téléphone', 'b.guichet': 'les postes partagés des guichets', 'b.file': 'la vitesse, que plusieurs méthodes atteignent', 'b.atelier': 'l\'usage de la borne de l\'atelier', 'b.septembre': 'le remplacement de la borne', 'b.voix': 'ce que le support sait d\'un appelant', 'b.siege': 'le matériel du siège', 'b.sms': 'la faiblesse du SMS',
  'c.srv': 'l\'exigence de la salle des serveurs', 'c.cent': 'l\'erreur que le commercial passe sous silence', 'c.garde': 'l\'agent du poste de sûreté', 'c.commode': 'la nécessité de mesurer un corps', 'c.garde1': 'le lieu de garde du gabarit', 'c.change': 'ce qu\'on perd quand un gabarit est copié', 'c.pharma': 'l\'armoire à pharmacie', 'c.plaie': 'les mains qu\'un lecteur ne reconnaît pas', 'c.ballon': 'le contenu du vestiaire',
  'e.tuile': 'la façon d\'ouvrir Placéo', 'e.role': 'les droits d\'Antoine', 'e.off': 'l\'arrêt des contrôles', 'e.meta': 'l\'origine des certificats', 'e.client': 'le responsable des réglages', 'e.deux': 'le changement de certificat', 'e.test': 'un certificat étranger à la Loge',
  'f.secours': 'les comptes de secours', 'f.vend': 'la vente pendant une coupure du siège', 'f.fic': 'le serveur de fichiers', 'f.pla': 'ce que Placéo sait lire', 'f.cur': 'ce que Cursive sait lire', 'f.wifi': 'les bornes Wi-Fi', 'f.sw': 'les commandes des commutateurs', 'f.por': 'les tourniquets', 'f.ond': 'l\'identité des techniciens chez leur employeur', 'f.un': 'la durée et l\'objet d\'une intervention', 'f.med': 'la situation des médecins vacataires', 'f.sal': 'la journée des salariés',
  'g.huit': 'l\'ouverture de la vente', 'g.reste': 'le choix entre attendre et se hâter', 'g.num': 'la vérification d\'une alerte', 'g.cle': 'l\'échange d\'une clé', 'g.journal': 'la durée de vie du journal', 'g.six': 'le nombre de techniciens', 'g.sess': 'les sessions déjà ouvertes',
  'h.reste': 'l\'honnêteté d\'une ouverture partielle', 'h.edu': 'les tablettes des éducateurs', 'h.med': 'le matériel des médecins', 'h.fam': 'le téléphone des familles', 'h.banc': 'une tablette oubliée', 'h.merc': 'la durée d\'un mercredi', 'h.lien': 'la vérification des parents', 'h.soin': 'la salle de soins', 'h.perime': 'les pièces périmées', 'h.mai': 'la relecture des accès', 'h.off': 'les contrôles de Cursive',
};
X.SUBJ = { rec: 'la récupération d\'un accès', sen: 'le choix du lecteur', gab: 'la place du gabarit', rep: 'le secours quand le lecteur refuse', r5: 'la cause du remboursement', r5w: 'le responsable des contrôles', hyb: 'la vérification du mot de passe', brk: 'les comptes de secours', jit: 'la naissance d\'un compte de technicien', c7: 'le report du retour d\'Ondalis', c7n: 'la confirmation de l\'alerte', c7v: 'la coupure limitée à Ondalis', c7s: 'la fermeture des sessions', dec: 'l\'ouverture de lundi' };
X.subj = k => { const [a, b] = k.split('.'); return a === 'au' ? 'l\'authentification : ' + X.POP[b].name.toLowerCase() : a === 'bio' ? 'la porte : ' + B.DOOR[b].name.toLowerCase() : a === 'arc' ? 'le raccordement : ' + (X.APP[b] || X.PPL[b])[0] : X.SUBJ[k]; };
X.whyIn = n => { const P = X.phrases(n).map(p => p[0]); return Object.keys(X.WHY).filter(k => X.WHY[k].some(p => P.includes(p))); };
// relecture demandée par l'apprenant : ce qui manque, ce qui ne tient pas, et pourquoi une phrase ne suffit pas
// la signature couvre tout le travail de la mission, sauf les rejeux et les bancs : un choix modifié périme la relecture
X.whySig = L => JSON.stringify([L.why, L.pf, L.inv, L.ch, L.au.m, L.au.two, L.bio.sen, L.bio.cer, L.bio.d, S.sig(L), L.fed.v, L.fed.f, X.fedSig(L), L.arc.app, L.arc.ppl, L.cri]);
X.reread = L => !!L.rvs && L.rvs === X.whySig(L);
X.review = L => {
  const o = [], add = (t, w) => o.push({ t, w });
  X.whyIn(L.n).forEach(k => { const v = L.why[k]; if (!v) add(X.subj(k), 'Aucune phrase ne porte cette décision.'); else if (!X.WHY[k].includes(v)) add(X.subj(k), `La phrase citée parle de ${X.ABOUT[v]}. Elle ne suffit pas à imposer ce choix.`); });
  X.cases(L.n).forEach(k => { const s = L.pf[k], c = X.PF[k]; X.pfSay(L, k).forEach(w => add(c.who, w)); Object.keys(X.STEP).forEach(q => { if (s.st[q] == null || !s.ev[q]) return; if (!c.ok[q][1].includes(s.ev[q])) add(`${c.who}, ${X.STEP[q][0]}`, 'La preuve citée ne répond pas à la question de cette étape.'); else if (s.st[q] !== c.ok[q][0]) add(`${c.who}, ${X.STEP[q][0]}`, 'Relis la preuve citée : elle dit le contraire de ton jugement.'); }); if (s.dec === 'deny' && c.dec === 'deny' && !X.pfOk(L, k) && (c.must || []).some(q => !s.run.includes(q))) add(c.who, 'Accuser demande un fait. Rien, dans tes contrôles, ne montre encore la fraude.'); if (s.dec && s.dec !== c.dec && Object.keys(X.STEP).every(q => s.st[q] === c.ok[q][0])) add(c.who, s.dec === 'deny' ? 'Une étape manque, mais aucun fait ne montre une usurpation.' : 'Un fait du dossier montre une usurpation. Attendre laisse le champ libre à son auteur.'); });
  if (L.n === 4) { const w = X.LOG.map((l, i) => i).filter(i => L.inv.lane[i] !== X.LOG[i][5]).length; if (w) add('Attribution des lignes', `${w} ligne(s) sans auteur, ou dont l'adresse et la session contredisent l'auteur choisi.`); if (L.inv.pr1 !== '' && L.inv.pr1 !== 2) add('Preuve de la cause', 'Cette ligne montre un fait vrai, mais pas la naissance de la seconde session.'); if (L.inv.pr2 !== '' && ![7, 9].includes(L.inv.pr2)) add('Preuve sur le mot de passe', 'Il faut un geste de l\'intrus, fait après 10 h avec une session née avant.'); }
  (F.TR[L.n] || []).forEach(m => { if (!L.fed.v[m.id]) add(`Message ${m.id}`, 'Pas encore jugé.'); else if (!X.fedV(L, m.id)) add(`Message ${m.id}`, L.fed.v[m.id] === 'ok' ? 'Une ligne de ce message contredit ton verdict.' : m.bad ? 'À refuser, oui, mais la ligne désignée n\'est pas en cause.' : 'Rien, dans ce message, ne justifie un refus. Vérifie la tolérance et les certificats publiés.'); });
  return o;
};
X.whyOk = (L, k) => X.WHY[k].includes(L.why[k]);
X.is = (L, o) => Object.keys(o).every(k => L.ch[k] === o[k]);

// ===================================================================== 13. opérations, états de départ, sauvegarde
const pick = (v, set, m) => { if (v !== '' && !has(set, v)) err(m || 'Choix inconnu.'); return v; };
const only = (L, list, k) => { if (!list.includes(k)) err('Cet élément n\'appartient pas à la mission.'); return k; };
const conf = (L, a) => a.w === 'toy' ? L.toy.fed : L.fed;
const A = {
  read: (L, a) => { if (!X.DOCS[a.id] || !X.DOCS[a.id].n.includes(L.n)) err('Document introuvable.'); L.rd[a.id] = 1; },
  why: (L, a) => { if (!has(X.WHY, a.k)) err('Preuve inconnue.'); L.why[a.k] = a.v && X.phrases(L.n).some(p => p[0] === a.v) ? a.v : ''; }, ch: (L, a) => { if (!has(X.CH, a.k)) err('Choix inconnu.'); L.ch[a.k] = pick(a.v, X.CH[a.k][1]); },
  review: L => { L.rvs = X.whySig(L); return X.review(L); },
  ses: (L, a) => { if (!['open', 'out', 'idp', 'slo', 'wait', 'new'].includes(a.k)) err('Geste inconnu.'); if (a.k === 'new') { L.toy.ses = U.fresh(); return; } if (a.v && !has(U.APP, a.v)) err('Application inconnue.'); U.do(L.toy.ses, a.k, a.v); },
  rol: (L, a) => { const z = L.toy.rol; if (a.k === 'g') { pick(a.w, Rl.WHO); pick(a.g, Rl.GRP); const l = z.g[a.w], i = l.indexOf(a.g); if (i >= 0) l.splice(i, 1); else l.push(a.g); } else if (a.k === 'jit') { if (!z.g.lea.includes('GRP-Support')) err('Seul un membre du support peut demander ce rôle.'); z.jit = 1; z.used++; } else if (a.k === 'wait') { z.h++; z.jit = Math.max(0, z.jit - 1); } else err('Geste inconnu.'); },
  atk: (L, a) => { const z = L.toy.atk; if (a.m) z.m = pick(a.m, X.AUT); if (a.a) z.a = pick(a.a, X.ATT); if (a.go) { const id = z.a + '.' + z.m; if (!z.seen.includes(id)) z.seen.push(id); } },
  mdp: (L, a) => { const b = X.pwTest(a.v, a.mfa), z = L.toy.mdp; b.forEach(x => { if (!z.ko.includes(x[0])) z.ko.push(x[0]); }); if (!b.length) z.ok++; return b; },
  // enregistrement
  'pf.run': (L, a) => { only(L, X.cases(L.n), a.id); if (!X.CTRL[a.c]) err('Contrôle inconnu.'); const s = L.pf[a.id]; if (s.run.includes(a.c)) return; const left = X.CAPT[L.n] - X.pfTime(L); if (X.CTRL[a.c][1] > left) err(`Il reste ${left} minutes. Ce contrôle en demande ${X.CTRL[a.c][1]}. Tu peux recommencer la matinée en bas de la page.`); s.run.push(a.c); },
  'pf.st': (L, a) => { const s = L.pf[only(L, X.cases(L.n), a.id)]; if (!X.STEP[a.q]) err('Étape inconnue.'); s.st[a.q] = a.v === '' || a.v == null ? null : +a.v ? 1 : 0; },
  'pf.ev': (L, a) => { const s = L.pf[only(L, X.cases(L.n), a.id)]; if (a.v && !s.run.includes(a.v) && !X.PF[a.id].p.some(p => p[0] === a.v)) err('Ce contrôle n\'a pas été fait : il ne prouve rien.'); s.ev[a.q] = a.v || ''; },
  'pf.dec': (L, a) => { L.pf[only(L, X.cases(L.n), a.id)].dec = pick(a.v, X.PDEC); }, 'pf.new': L => { X.cases(L.n).forEach(k => { L.pf[k] = { run: [], st: {}, ev: {}, dec: '' }; }); },
  // authentification
  'au.m': (L, a) => { only(L, X.pops(L.n), a.p); L.au.m[a.p] = pick(a.v, X.AUT); }, 'au.two': (L, a) => { only(L, X.pops(L.n), a.p); L.au.two[a.p] = !L.au.two[a.p]; }, 'au.run': L => { if (X.pops(L.n).some(k => !L.au.m[k])) err('Il reste une population sans authentificateur.'); L.au.ran = X.auSig(L); },
  // biométrie
  'bio.toy': (L, a) => { const b = L.toy.bio; if (a.sen) { pick(a.sen, B.SEN); b.sen = a.sen; } if (a.t != null) b.t = Math.min(95, Math.max(15, +a.t)); if (a.mode) b.mode = a.mode === '1n' ? '1n' : '11'; if (a.N != null) b.N = Math.min(500, Math.max(1, +a.N)); b.moves++; },
  'bio.pr': (L, a) => { pick(a.sen, B.SEN); L.bio.pr[a.sen] = Math.min(95, Math.max(15, +a.t)); }, 'bio.cer': (L, a) => { pick(a.sen, B.SEN); L.bio.cer[a.sen] = L.bio.pr[a.sen]; }, 'bio.sen': (L, a) => { L.bio.sen = pick(a.v, B.SEN); },
  'bio.mode': (L, a) => { only(L, B.doors(L.n), a.d); L.bio.d[a.d].mode = pick(a.v, { none: 1, 11: 1, '1n': 1 }); }, 'bio.t': (L, a) => { only(L, B.doors(L.n), a.d); L.bio.d[a.d].t = Math.min(95, Math.max(15, +a.t)); }, 'bio.run': L => { if (!B.sen(L) || B.doors(L.n).some(k => !L.bio.d[k].mode)) err('Choisis un lecteur, puis décide du sort de chaque porte.'); L.bio.ran = B.sig(L); },
  // enquête
  lane: (L, a) => { if (!X.LOG[a.i]) err('Ligne inconnue.'); L.inv.lane[a.i] = L.inv.lane[a.i] === a.v ? '' : pick(a.v, X.LANE); }, pr: (L, a) => { if (!['pr1', 'pr2'].includes(a.k)) err('Preuve inconnue.'); L.inv[a.k] = a.v === '' ? '' : +a.v; },
  'ct.in': (L, a) => { if (!X.CONT[a.k]) err('Geste inconnu.'); const i = L.inv.seq.indexOf(a.k); if (i >= 0) L.inv.seq.splice(i, 1); else L.inv.seq.push(a.k); }, 'ct.mv': (L, a) => { const s = L.inv.seq, i = s.indexOf(a.k), j = i + a.d; if (i < 0 || j < 0 || j >= s.length) return; [s[i], s[j]] = [s[j], s[i]]; },
  // sessions
  pol: (L, a) => { if (a.k === 'idle') L.pol.idle = +pick(String(a.v), S.IDLE); else if (a.k === 'abs') L.pol.abs = +pick(String(a.v), S.ABS); else if (has(S.SW, a.k)) L.pol[a.k] = !!a.v; else err('Réglage inconnu.'); }, 'pol.run': L => { L.pol.ran = S.sig(L); },
  // fédération
  'f.chk': (L, a) => { const c = conf(L, a); if (!F.ORDER[c.k].includes(a.k)) err('Contrôle inconnu.'); c.chk[a.k] = !c.chk[a.k]; }, 'f.skew': (L, a) => { conf(L, a).skew = [0, 2, 10, 60].includes(+a.v) ? +a.v : err('Tolérance inconnue.'); }, 'f.key': (L, a) => { const c = conf(L, a); pick(a.k, F.KEYS); const i = c.keys.indexOf(a.k); if (i >= 0) c.keys.splice(i, 1); else c.keys.push(a.k); },
  'f.kind': (L, a) => { L.toy.fed.k = a.v === 'oidc' ? 'oidc' : 'saml'; if (!F.toyList(L.toy.fed.k).includes(L.toy.fed.sc)) L.toy.fed.sc = 'sain'; L.toy.fed.step = 0; }, 'f.sc': (L, a) => { L.toy.fed.sc = pick(a.v, F.TOY); L.toy.fed.step = 0; },
  'f.step': (L, a) => { const c = L.toy.fed; c.step = Math.max(0, Math.min(X.ladder(c.k).length, c.step + a.d)); if (c.step === X.ladder(c.k).length) { const r = F.toyRun(L), id = c.k + '.' + c.sc + '.' + (r.ok ? 'ok' : r.by); if (!c.seen.includes(id)) c.seen.push(id); } },
  'f.v': (L, a) => { if (!(F.TR[L.n] || []).some(m => m.id === a.id)) err('Message inconnu.'); L.fed.v[a.id] = pick(a.v, { ok: 1, no: 1 }); if (a.v !== 'no') L.fed.f[a.id] = ''; }, 'f.f': (L, a) => { if (L.fed.v[a.id] !== 'no') err('Une ligne fautive se désigne sur un message à refuser.'); L.fed.f[a.id] = pick(a.v, F.CHK); }, 'f.run': L => { L.fed.ran = X.fedSig(L); return F.replay(L.fed, F.TR[L.n]); },
  // raccordements
  'arc.app': (L, a) => { L.arc.app[pick(a.id, X.APP)] = pick(a.v, X.PROTO); }, 'arc.ppl': (L, a) => { L.arc.ppl[pick(a.id, X.PPL)] = pick(a.v, X.HOUSE); }, 'arc.run': L => { if (Object.keys(X.APP).some(k => !L.arc.app[k]) || Object.keys(X.PPL).some(k => !L.arc.ppl[k])) err('Il reste un raccordement ou une population à décider.'); L.arc.ran = X.arcSig(L); },
  // crise
  'cri.do': (L, a) => { const c = L.cri, t = X.criT(L); if (c.end) err('La cellule est close. Tu peux la recommencer.'); if (!X.CACT[a.k]) err('Geste inconnu.'); if (c.seq.includes(a.k)) err('C\'est déjà fait.'); if ((X.CRIA[a.k] || 0) > t) err('Rien ne justifie encore ce geste.'); const p = X.CRIP[a.k]; if (p && !c.seq.includes(p[0])) err(p[1]); if (T0 + t + X.CACT[a.k][1] > X.CRIEND) err(`Il est ${hm(T0 + t)}. Ce geste demande ${X.CACT[a.k][1]} minutes : il finirait après l'ouverture de la vente.`); c.seq.push(a.k); return X.CACT[a.k][2]; },
  'cri.wait': L => { const t = X.criT(L), n = X.NEWS.find(x => x[0] > t); if (L.cri.end) err('La cellule est close.'); if (!n) err('Plus rien n\'est attendu. Décide.'); L.cri.seq.push('w' + (n[0] - t)); }, 'cri.end': L => { if (!L.cri.seq.length) err('Rien n\'a été fait.'); L.cri.end = true; }, 'cri.new': L => { L.cri = { seq: [], end: false }; },
};
// le trajet d'une connexion : [de, vers, ce qui circule, ce qu'il faut regarder] ; 0 navigateur, 1 application, 2 fournisseur d'identité
X.ladder = k => k === 'saml'
  ? [[0, 1, 'Je voudrais entrer', 'La personne ouvre l\'application. Elle n\'a pas encore de session.'], [1, 0, 'AuthnRequest', 'L\'application (service provider) rédige une demande, avec un numéro unique, et renvoie le navigateur vers la Loge.'], [0, 2, 'AuthnRequest', 'Le navigateur porte la demande au fournisseur d\'identité (identity provider).'], [2, 0, 'Prouve qui tu es', 'La Loge authentifie la personne. L\'application ne verra jamais cette étape, ni le mot de passe.'], [2, 0, 'Assertion signée', 'La Loge écrit une assertion : qui, quand, pour quelle application, en réponse à quelle demande. Elle la signe.'], [0, 1, 'Assertion signée', 'Le navigateur la dépose à l\'adresse prévue (ACS). Il peut donc la garder, la copier, ou la perdre.'], [1, 1, 'Contrôles', 'L\'application vérifie tout avant de croire. C\'est ici que la fédération tient ou tombe.']]
  : [[0, 1, 'Je voudrais entrer', 'La personne ouvre l\'application (relying party).'], [1, 0, 'Demande et empreinte', 'L\'application garde un secret, envoie son empreinte (PKCE), un nonce et son adresse de retour.'], [0, 2, 'Demande', 'Le navigateur porte la demande au fournisseur OpenID.'], [2, 0, 'Prouve qui tu es', 'La Loge authentifie la personne.'], [2, 0, 'Code', 'La Loge renvoie un code, à usage unique et de courte durée, vers l\'adresse de retour déclarée.'], [0, 1, 'Code', 'Le navigateur transmet le code. Seul, il ne suffit pas.'], [1, 2, 'Code et secret', 'L\'application échange le code, directement avec la Loge, en montrant le secret du départ.'], [2, 1, 'Jeton d\'identité, jeton d\'accès', 'L\'ID token dit qui s\'est connecté. L\'access token ouvre une API.'], [1, 1, 'Contrôles', 'L\'application vérifie le jeton d\'identité avant de croire.']];
X.fedSig = L => JSON.stringify([L.fed.chk, L.fed.skew, L.fed.keys.slice().sort()]);
X.fedV = (L, id) => { const m = F.TR[L.n].find(x => x.id === id); return m.bad ? L.fed.v[id] === 'no' && L.fed.f[id] === m.bad : L.fed.v[id] === 'ok'; };
X.act = (L, op, a = {}) => { const f = A[op]; if (!f) err('Action inconnue : ' + op); return f(L, a); };
X.OPS = Object.keys(A);

X.createLab = spec => {
  const n = (spec && spec.n) || 1, sp = n === 8 ? 'oidc' : 'saml';
  const L = { v: 1, n, day: X.DAYS[n], ui: { route: (spec && spec.route) || 'home' }, rd: {}, rvs: '', why: {}, ch: {}, pf: {}, au: { m: {}, two: {}, ran: '' },
    bio: { sen: '', pr: { argos: 73, iliane: 73 }, cer: {}, d: {}, ran: '' }, inv: { lane: {}, pr1: '', pr2: '', seq: [] },
    pol: { idle: 240, abs: 168, phi: false, step: false, every: false, kill: false, newa: false, bind: false, ran: '' },
    fed: { k: sp, chk: n === 8 ? { sig: true } : {}, skew: n === 8 ? 2 : 60, keys: n === 8 ? ['k27'] : ['k25', 'kx'], v: {}, f: {}, ran: '' }, arc: { app: {}, ppl: {}, ran: '' }, cri: { seq: [], end: false },
    toy: { fed: { k: 'saml', chk: { sig: true }, skew: 2, keys: ['k25'], sc: 'sain', step: 0, seen: [] }, bio: { sen: 'argos', t: 73, mode: '11', N: 40, moves: 0 }, ses: U.fresh(), rol: Rl.fresh(), atk: { m: 'totp', a: 'phish', seen: [] }, mdp: { ok: 0, ko: [] } } };
  X.cases(n).forEach(k => { L.pf[k] = { run: [], st: {}, ev: {}, dec: '' }; });
  B.doors(n).forEach(k => { L.bio.d[k] = { mode: n === 8 ? '1n' : '', t: n === 8 ? 45 : 73 }; });
  return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || L.v !== 1 || !L.toy) throw new Error('Sauvegarde illisible'); return L; };
X.api = { act: X.act };
})(typeof window !== 'undefined' ? window : globalThis);
