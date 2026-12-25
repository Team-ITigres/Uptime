/* Uptime · Droit, vie privée et types d'enquête — missions (window.LABS), 100 % console : solutionSteps + solve(L, api).
   Un objectif RECALCULE les conséquences (DR.play) : choix, raisonnement et ligne citée doivent tenir ensemble. Le dernier objectif de chaque
   mission vérifie que rien n'a été oublié, cassé ou promis à tort, et que les conséquences ont été rejouées après la dernière modification. */
(function (G) {
'use strict';
const DR = G.DRO; const { rowOk, done, hit } = DR;
const safe = f => L => { try { return !!f(L); } catch (e) { return false; } };
const obj = (t, c) => ({ t, c: safe(c) });
const A = (L, op, a) => DR.act(L, op, a);
// citer : ouvrir la question, cliquer la ou les lignes, refermer
const cite = (L, slot, ...refs) => { if (L.study !== slot) A(L, 'study', { slot }); refs.forEach(ref => { if (!DR.cited(L, slot).includes(ref)) A(L, 'cite', { ref }); }); A(L, 'study', { slot }); };
const set = (cur, want, f) => { cur.slice().filter(x => !want.includes(x)).forEach(f); want.filter(x => !cur.includes(x)).forEach(f); };
// un objectif ne se valide qu'après un rejeu à jour : cliquer au hasard ne donne aucune indication en direct
const rows = (L, m, ...is) => DR.fresh(L, m) && is.every(i => rowOk(L, m, i));
const isOk = (L, m, ...ids) => { const k = { obl: DR.OBL, conf: DR.CONF, actifs: DR.ASSET, lic: DR.LIC, malle: DR.ITEMS, req: DR.REQ, carte: DR.FLOW, enq: DR.CASES, jour: DR.DAY }[m]; const ks = Object.keys(k); return DR.fresh(L, m) && ids.every(id => rowOk(L, m, ks.indexOf(id))); };

// ===================================================================== solutions
const S = {
  1: L => {
    for (const [id, o] of Object.entries(DR.OBL)) { A(L, 'obl', { id, k: 'src', v: o.src }); A(L, 'obl', { id, k: 'pun', v: o.pun[0] }); A(L, 'obl', { id, k: 'sort', v: o.sort }); cite(L, 'obl.' + id, o.proof[0]); }
    for (const [id, c] of Object.entries(DR.CONF)) { A(L, 'conf', { id, v: c.ok }); cite(L, 'conf.' + id, c.proof[0]); } A(L, 'play', { m: 'obl' }); A(L, 'play', { m: 'conf' });
  },
  2: L => {
    set(L.fu.avis, ['v1', 'v2', 'v3', 'v4'], id => A(L, 'avis', { id })); A(L, 'fact', { id: 'cut' }); A(L, 'send', { id: 'cna' }); A(L, 'send', { id: 'part' }); A(L, 'fact', { id: 'copy' }); A(L, 'fact', { id: 'count' });
    ['zar', 'zac', 'cnp', 'eup', 'cnil', 'cap', 'cag'].forEach(id => A(L, 'send', { id })); A(L, 'fact', { id: 'reset' }); A(L, 'start', { v: 'sait' });
    for (const [s, r] of [['fu.start', 'b1.4'], ['fu.part', 'b3.1'], ['fu.cnil', 'b2.1'], ['fu.cap', 'b2.3'], ['fu.cn', 'b2.6'], ['fu.za', 'b2.7']]) cite(L, s, r); A(L, 'play', { m: 'fuite' }); A(L, 'play', { m: 'avis' });
  },
  3: L => {
    for (const [id, a] of Object.entries(DR.ASSET)) { A(L, 'own', { id, k: 'right', v: a.right }); A(L, 'own', { id, k: 'gest', v: a.gest[0] }); cite(L, 'own.' + id, a.proof[0]); }
    ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'].forEach(id => A(L, 'ask', { id })); for (const [id, q] of Object.entries(DR.LIC)) { A(L, 'lic', { id, k: 'v', v: q.v }); A(L, 'lic', { id, k: 'fix', v: q.fix }); cite(L, 'lic.' + id, q.rule[0], q.fact[0]); } A(L, 'play', { m: 'actifs' }); A(L, 'play', { m: 'lic' });
  },
  4: L => {
    const w = { pc: ['simple', 'simple', 'simple'], vpn: ['eu001', 'autre', 'autre'], rad: ['eu001', 'local', 'local'], cam: ['autre', 'autre'], code: ['autre'], box: ['laisser'], mai: ['simple', 'simple', 'simple'] };
    for (const id in w) { DR.ITEMS[id].legs.forEach((g, i) => A(L, 'way', { id, g, v: w[id][i] })); cite(L, 'ma.' + id, DR.ITEMS[id].proof[0]); } set(L.ma.pap, ['x1', 'x2', 'x3', 'x6'], id => A(L, 'paper', { id })); A(L, 'play', { m: 'malle' });
  },
  5: L => {
    for (const [id, v] of [['del', '30'], ['txt', 'soc'], ['pub', 'lien'], ['age', 'pays'], ['mor', 'za']]) { A(L, 'pol', { id, v }); cite(L, 'pol.' + id, DR.POL[id][2][0]); } set(L.rep, ['cn', 'za'], id => A(L, 'rep', { id })); cite(L, 'pol.rep', 'f2.5');
    for (const [id, q] of Object.entries(DR.REQ)) { set((L.req[id] || { laws: [] }).laws, q.laws, l => A(L, 'law', { id, l })); A(L, 'req', { id, v: q.ok }); cite(L, 'req.' + id, q.proof[0]); } A(L, 'play', { m: 'pol' }); A(L, 'play', { m: 'req' });
  },
  6: L => {
    for (const [k, F] of Object.entries(DR.FLOW)) { if (!L.ca.fl[k]) k.split('>').forEach(id => A(L, 'city', { id })); if (k === 'sha>par') { A(L, 'flow', { id: k, k: 'min' }); A(L, 'flow', { id: k, k: 'info' }); A(L, 'flow', { id: k, k: 'mec', v: 'cnx' }); } else A(L, 'flow', { id: k, k: 'mec', v: F.mec[0] }); if (F.tia) A(L, 'flow', { id: k, k: 'tia' }); cite(L, 'ca.' + k, F.proof[0]); } A(L, 'play', { m: 'carte' });
  },
  7: L => {
    L.enq.steps.slice().forEach(id => A(L, 'step', { id })); ['s1', 's2', 's3', 's4', 's5'].forEach(id => A(L, 'step', { id }));
    const ev = { c1: ['p1', 'p3', 'p8'], c2: ['p1', 'p3', 'p4', 'p5', 'p8'], c3: ['p1', 'p3', 'p5', 'p8'], c4: ['p10'], c5: ['p11'] };
    for (const [id, c] of Object.entries(DR.CASES)) { for (const k of ['kind', 'lead', 'std']) A(L, 'case', { id, k, v: c[k] }); A(L, 'case', { id, k: 'conc', v: c.conc[0] }); set(L.enq.c[id].ev, ev[id], e => A(L, 'ev', { id, e })); cite(L, 'enq.' + id, c.proof[0]); } A(L, 'play', { m: 'steps' }); A(L, 'play', { m: 'enq' });
  },
  8: L => {
    for (const id of ['D1', 'D3', 'D2', 'D4', 'D5', 'D6', 'D7', 'D8']) { const d = DR.DAY[id]; while (d.at > L.day.t) A(L, 'wait'); cite(L, 'day.' + id, d.proof[0]); A(L, 'decide', { id, v: d.opt.findIndex(o => o[3]), who: d.who[0], nat: d.nat[0] }); }
    ['n1', 'n2', 'n3', 'n4'].forEach(id => A(L, 'next', { id })); A(L, 'play', { m: 'jour' });
  },
};
const M = (n, o) => Object.assign({ id: 'cisdroit-' + n, n, routers: {}, consoles: ['greffe'], firstWindow: 'c:greffe', start: 'accueil', solve: L => S[n](L) }, o);

G.LABS = [
M(1, { title: 'Qui peut nous l\'imposer ?', level: 'Fondation', mins: 25, tag: 'Dossier à instruire',
  brief: `<p>Lundi 15 mars 2027. Aurora prépare une tournée d'été : San Diego, Le Cap, Shanghai. Sur le bureau de Karim, huit phrases commencent par « il faut ». Certaines viennent d'une loi, d'autres d'un contrat, une d'un simple malentendu.</p><ul><li>Pour chaque obligation : sa source, celui qui peut sanctionner, et la suite à donner.</li><li>Cite la ligne qui la crée. Clique sur <b>Citer une pièce</b>, puis sur la ligne.</li><li>Dans <b>Obligations qui se croisent</b>, tranche trois cas où deux règles se rencontrent.</li></ul><p>Les objectifs se valident au rejeu. Une réponse sans la bonne ligne y reste en orange : juste, mais indéfendable.</p>`,
  objectives: [
    obj('Les trois lois sont reconnues, avec ceux qui peuvent agir', L => isOk(L, 'obl', 'o1', 'o6', 'o8')),
    obj('Les deux clauses de contrat ont chacune la bonne suite', L => isOk(L, 'obl', 'o2', 'o7')),
    obj('La norme de paiement est classée pour ce qu\'elle est : privée, et pourtant obligatoire ici', L => isOk(L, 'obl', 'o3')),
    obj('La fausse obligation et la vieille règle interne sont démasquées, pièce à l\'appui', L => isOk(L, 'obl', 'o4', 'o5')),
    obj('Les trois rencontres d\'obligations sont tranchées et fondées', L => rows(L, 'conf', 0, 1, 2)),
    obj('Les deux pages sont rejouées, et aucune obligation ne se termine mal un an plus tard', L => done(L, 'obl') && done(L, 'conf')),
  ],
  hints: ['Pour la source, demande-toi : si nous n\'avions rien signé, cette règle existerait-elle encore ?', 'Pour la sanction, cherche qui serait le premier à se plaindre : une autorité, une personne, ou celui qui a signé avec toi.', 'Une norme privée peut devenir obligatoire. Cherche le document qui l\'a rendue obligatoire.', 'Une loi ne se négocie pas. Une clause, oui, avant ou après la signature. Une règle interne se révise.', 'Lois : CNIL, mesures raisonnables, factures. Contrats : alerte sous 24 heures (à tenir), accès libre aux serveurs (à renégocier). PCI DSS : norme imposée par contrat. NIST CSF 2.0 : volontaire, personne ne sanctionne, on décide librement. Mots de passe : règle interne à réviser. Rencontres : les deux horloges, garder dix ans, refuser la clause du silence.'],
  solutionSteps: ['CNIL : loi, autorité publique, tenir, « RGPD, article 33 ». Factures : loi, autorité publique, tenir, « article L123-22 ». Données de Californie : loi, personne lésée devant un tribunal, tenir, « section 1798.150 ».', 'Pacific Kickoff sous 24 heures : contrat, autre signataire, tenir, article 4. Accès aux serveurs : contrat, autre signataire, renégocier, article 9.', 'PCI DSS : norme imposée par un contrat, autre signataire, tenir, contrat de la banque. NIST CSF 2.0 : norme volontaire, personne, décider librement, réponse de l\'avocate.', 'Mots de passe : règle interne, direction, réviser, charte de 2019.', 'Rencontres : prévenir le partenaire puis la CNIL, garder dix ans et corriger la charte, refuser l\'avenant. Citer l\'avocate ou le texte.', 'Une ligne en orange au rejeu est juste mais mal fondée : le texte dit quelle sorte de ligne chercher.', 'Rejouer les deux pages.'] }),

M(2, { title: 'Quatre horloges', level: 'Fondation', mins: 30, tag: 'Cellule de crise',
  brief: `<p>Mardi 23 mars 2027, 14 heures. Quentin vient de reproduire la faille de l'application Aurora Tour. <b>41 200 comptes</b> ont été copiés, mots de passe en clair. Les personnes vivent sous quatre droits différents, et un partenaire attend un appel.</p><ul><li>Chaque geste fait avancer la montre. L'ordre compte autant que le choix.</li><li>Note le moment où Aurora a <b>pris connaissance</b> de la violation, et cite les lignes qui fondent tes délais.</li><li>Compose le message aux personnes <b>avant</b> de l'envoyer : un message parti ne se corrige pas.</li></ul><p>Une horloge apparaît sur la frise dès que tu cites la règle qui la crée. Si la partie est perdue, « Nouvelle partie » remet la montre à 14 heures et garde tes citations.</p>`,
  objectives: [
    obj('La faille est fermée, les traces sont sauvées, et l\'heure de la prise de connaissance repose sur une ligne', L => rows(L, 'fuite', 0, 1) && L.fu.start === 'sait' && hit(L, 'fu.start', ['b1.4', 'b4.1'])),
    obj('Le contrat et la loi chinoise, les plus pressés, sont servis à temps', L => rows(L, 'fuite', 2, 3)),
    obj('La CNIL reçoit une notification dans le délai, avec le bon point de départ', L => rows(L, 'fuite', 4)),
    obj('Les personnes de l\'Union et d\'Afrique du Sud sont prévenues, sans oublier personne', L => rows(L, 'fuite', 5, 6)),
    obj('La Californie : les résidents, puis la copie à l\'autorité', L => rows(L, 'fuite', 7)),
    obj('Le message parti dit les quatre choses utiles, rien de faux et rien de trop', L => rows(L, 'avis', 0, 1, 2, 3, 4, 5)),
    obj('Aucune alerte à tort, et les deux rejeux sont à jour', L => done(L, 'fuite') && done(L, 'avis')),
  ],
  hints: ['Lis la note de l\'avocate avant de toucher à la montre : lire ne prend pas de temps, agir si.', 'Range les horloges de la plus courte à la plus longue. Laquelle a déjà commencé avant 14 heures ?', 'Certains messages ont besoin du décompte, d\'autres non. Le décompte prend dix heures.', 'Quelles données ont vraiment été copiées ? La main courante les nomme. Tout destinataire concerné par d\'autres données est une fausse alerte.', 'Compose le message (faits, données, geste, contact). Puis : fermer la faille, autorité chinoise, Pacific Kickoff, copie des journaux, décompte, et tous les autres. Afrique du Sud : particuliers et clubs. Prise de connaissance : 14 heures. Ni banque, ni ministère de la Santé.'],
  solutionSteps: ['Le message : garder les phrases sur les faits, les données, le changement de mot de passe et le contact. Retirer « Vos données sont en sécurité ».', 'Fermer la faille, prévenir l\'autorité chinoise, puis Pacific Kickoff.', 'Copier les journaux, compter les personnes par pays.', 'Envoyer : régulateur sud-africain, particuliers et clubs, acheteurs de Chine, personnes de l\'Union, CNIL, résidents de Californie, puis Attorney General.', 'Prise de connaissance : 23 mars à 14 h. Citer la main courante, l\'article 33, l\'article 4 du contrat, la section 1798.82, l\'article 57 et l\'article 1 de la POPIA.', 'Si un message est parti trop tôt ou avec une phrase fausse, « Nouvelle partie » remet la montre à 14 heures.', 'Rejouer les deux pages.'] }),

M(3, { title: 'Ce que nous avons le droit d\'utiliser', level: 'Intermédiaire', mins: 35, tag: 'Audit',
  brief: `<p>Lundi 5 avril 2027. Les affiches partent à l'impression le 16 avril, l'application est dans les magasins, et l'inventaire de Sofiane affirme que « tout est en ordre ». Claire demande un audit avant de signer quoi que ce soit.</p><ul><li><b>À qui appartient quoi</b> : pour cinq créations, le droit qui protège, le geste à faire, et le fait qui le rend nécessaire.</li><li><b>Audit des licences</b> : cinq affirmations. Tu peux demander <b>six pièces</b> sur huit.</li><li>Un constat cite deux lignes : la <b>règle</b>, et le <b>fait</b> observé chez Aurora. Une affirmation peut être vraie.</li></ul>`,
  objectives: [
    obj('Ce qui doit être déposé l\'est à temps, avec le bon droit', L => isOk(L, 'actifs', 'r1', 'r3')),
    obj('Le secret est vraiment gardé secret', L => isOk(L, 'actifs', 'r2')),
    obj('Les deux œuvres ont un auteur identifié, et chacun ses droits', L => isOk(L, 'actifs', 'r4', 'r5')),
    obj('Les logiciels libres : l\'écart réel est prouvé, le faux écart est écarté', L => isOk(L, 'lic', 'q1', 'q4')),
    obj('Le logiciel commandé et le logiciel « perpétuel » : les droits réels sont lus dans le contrat', L => isOk(L, 'lic', 'q2', 'q5')),
    obj('Les comptes en trop sont démontrés, et la suite ne coûte pas plus que nécessaire', L => isOk(L, 'lic', 'q3')),
    obj('Aucun constat ne peut être contredit, et les deux rejeux sont à jour', L => done(L, 'actifs') && done(L, 'lic')),
  ],
  hints: ['Pour chaque création, demande-toi ce qu\'elle est : un signe, une invention, une œuvre, ou une information que personne ne connaît.', 'Une seule de ces protections meurt le jour où l\'on montre la chose en public. Regarde les dates.', 'Payer un travail et en acquérir les droits sont deux choses. Cherche le mot « cession ».', 'La licence GPL demande le code source à qui transmet le programme. Lequel des deux logiciels a été transmis ?', 'Marque : enregistrer. Joint : brevet, déposer avant le salon. Formule : secret, restreindre. Module de Quentin : droit d\'auteur, historique. Photo : droit d\'auteur, autorisation. Demande les six premières pièces. Tamis est conforme ; les quatre autres affirmations sont des écarts.'],
  solutionSteps: ['Nom : marque, enregistrer dans chaque pays. Formule : secret d\'affaires, restreindre l\'accès. Joint : brevet, déposer avant le salon. Module : droit d\'auteur, historique daté. Photo : droit d\'auteur, autorisation écrite. Citer le fait correspondant dans les deux notes.', 'Demander six pièces : licence de Cartouche, contenu de l\'application, devis de File douce, contrat de Vestale, emplacement de Tamis, contrat Tribune Manager. Le fond d\'écran et les imprimantes ne contredisent aucune affirmation.', 'Cartouche : écart, publier le code. File douce : écart, cession écrite. Vestale : écart, aligner comptes et licences. Tamis : conforme, garder. Tribune Manager : écart, version couverte.', 'Citer deux lignes par constat. Pour Cartouche : la phrase de la licence sur la transmission, puis la publication dans les magasins. Pour Vestale : dix personnes au plus, puis les 23 comptes actifs.', 'Rejouer les deux pages.'] }),

M(4, { title: 'La malle de la tournée', level: 'Intermédiaire', mins: 30, tag: 'Décision sous contrainte',
  brief: `<p>Lundi 12 avril 2027. Sept objets, trois villes, des dates de départ et <b>6 000 euros</b>. Certains objets sont ordinaires. D'autres sont des <b>biens à double usage</b> : ils ne sortent pas de l'Union sans autorisation.</p><ul><li>Pour chaque objet et chaque ville : partir sans licence, utiliser l'autorisation générale, demander une licence, remplacer, louer ou laisser.</li><li>Une licence demande soixante jours, et l'avocate ne peut monter <b>qu'un seul dossier</b>.</li><li>Prépare aussi les papiers du dossier, et cite le classement de chaque objet.</li></ul><p>Tu ne pourras pas tout emporter. Plusieurs plans tiennent.</p>`,
  objectives: [
    obj('Les objets ordinaires voyagent sans formalité inutile', L => isOk(L, 'malle', 'pc', 'mai')),
    obj('Le VPN et les radios passent partout, avec la bonne solution pour chaque ville', L => isOk(L, 'malle', 'vpn', 'rad')),
    obj('Le départ de feu sera détecté au Cap et à Shanghai, en règle', L => isOk(L, 'malle', 'cam')),
    obj('Huangpu Arena sait se relier, sans que la technologie contrôlée ne sorte', L => isOk(L, 'malle', 'code')),
    obj('Le boîtier au classement inconnu reçoit une décision prudente', L => isOk(L, 'malle', 'box')),
    obj('Le budget, les dossiers et les papiers tiennent ensemble au rejeu', L => rows(L, 'malle', 7, 8) && done(L, 'malle')),
  ],
  hints: ['Commence par les fiches des fournisseurs. Un objet absent de l\'annexe I ne demande rien de spécial.', 'Compte les jours : 46, 57 et 64. Laquelle de ces dates laisse le temps d\'une licence ?', 'Un courriel peut être une exportation. De quoi Huangpu a-t-elle vraiment besoin ?', 'Une ligne de la note explique ce que risque une description vague. Regarde ce qui est déjà coché dans les papiers.', 'Relis le tableau des besoins : un seul objet est décrit comme un confort. S\'en passer libère le budget.', 'Un plan possible : ordinateurs et maillots sans licence. VPN et radios : EU001 vers San Diego. Au Cap et à Shanghai : client VPN grand public, radios louées. Caméra à 9 images par seconde. Notice d\'interface au lieu du code. Boîtier vidéo laissé à Paris. Papiers : registre, déclaration, usage final, classements.'],
  solutionSteps: ['Ordinateurs et maillots : partir sans licence, dans les trois villes.', 'Boîtier VPN : EU001 pour San Diego, remplacer au Cap et à Shanghai. Radios : EU001 pour San Diego, louer au Cap et à Shanghai.', 'Caméra : remplacer par le modèle à 9 images par seconde. Code source : remplacer par la notice. Boîtier vidéo : laisser à Paris.', 'Papiers : registre, déclaration d\'EU001, usage final, fiches de classement. Retirer « accessoire vidéo ».', 'Autre plan possible : une licence individuelle pour un seul objet vers Shanghai, dont le départ laisse 64 jours. Les radios, par exemple : le budget de location baisse.', 'Citer la fiche de chaque objet, puis rejouer.'] }),

M(5, { title: 'Une politique, quatre lois', level: 'Intermédiaire', mins: 35, tag: 'Construire une politique',
  brief: `<p>Lundi 26 avril 2027. Le site de la tournée vend des billets à des personnes qui vivent en Europe, en Californie, en Afrique du Sud et en Chine. Nora ne veut pas quatre politiques : elle en veut <b>une</b>, qui tienne partout.</p><ul><li><b>La politique</b> : cinq règles et les interlocuteurs à désigner. Cite la ligne qui fonde chaque règle.</li><li><b>Six demandes</b> : pose sur chaque personne les <b>calques</b> des droits applicables, choisis la réponse, cite la ligne qui décide.</li></ul><p>Le rejeu fait passer des visiteurs réels devant ta politique. Plusieurs versions tiennent.</p>`,
  objectives: [
    obj('Le délai promis est légal partout, et tenable par l\'équipe', L => rows(L, 'pol', 0)),
    obj('L\'information et le refus de la publicité ciblée fonctionnent pour chaque visiteur', L => rows(L, 'pol', 1, 2)),
    obj('Les enfants et les clubs sont protégés selon le droit qui les couvre', L => rows(L, 'pol', 3, 4)),
    obj('Chaque autorité qui l\'exige a un interlocuteur, et aucune autre', L => rows(L, 'pol', 5)),
    obj('Marcus, Dana et le « frère » : trois réponses justes, avec les bons calques', L => isOk(L, 'req', 'm1', 'm5', 'm6')),
    obj('Le club, la touriste et Xiao : le lieu et l\'activité décident, pas le passeport', L => isOk(L, 'req', 'm2', 'm3', 'm4')),
    obj('Les deux rejeux sont à jour, sans aucun visiteur maltraité', L => done(L, 'pol') && done(L, 'req')),
  ],
  hints: ['Pour chaque règle, cherche la loi la plus exigeante, puis vérifie que l\'équipe peut tenir la promesse.', 'Où est établie Aurora ? Cette seule question donne un calque commun à toutes les demandes.', 'Un calque se pose à cause d\'une activité et d\'un lieu. La nationalité n\'est pas un critère.', 'Une promesse a deux bornes : ce que la loi la plus stricte exige, et ce que Nora a réussi à tenir en 2026.', 'Un bon refus explique, ou ne révèle rien. Demande-toi ce que l\'inconnu apprendrait de ta réponse.', 'Règles : 30 jours, socle et annexes, lien de refus ou pixel retiré, âge selon le pays ou 18 ans, clubs protégés. Interlocuteurs : Chine et Afrique du Sud. Calques : RGPD partout, plus CCPA pour Marcus et Dana, POPIA pour le club, PIPL pour Xiao, rien de plus pour Mme Lin.'],
  solutionSteps: ['La politique : 30 jours, ce que la loi la plus stricte permet et ce que Nora sait tenir ; socle commun et annexes ; lien de refus ; âge selon chaque pays ; mêmes droits pour les clubs d\'Afrique du Sud. Citer « Quatre lois, les points qui divergent » ou le relevé du site.', 'Vérifier chaque règle avec « Comparer les lois » si un doute reste : le tableau met les quatre textes côte à côte.', 'Interlocuteurs : représentant en Chine, responsable de l\'information en Afrique du Sud. Citer l\'article 53 de la PIPL ou l\'article 55 de la POPIA.', 'Marcus : RGPD et CCPA, effacer sauf la facture. Seapoint Rovers : RGPD et POPIA, répondre. Mme Lin : RGPD seul, répondre.', 'Xiao : RGPD et PIPL, arrêter le téléphone et garder le billet. Dana : RGPD et CCPA, refus sans compte. Le « frère » : RGPD et CCPA, refuser sans rien confirmer.', 'Citer la ligne décisive, puis rejouer les deux pages.'] }),

M(6, { title: 'La carte des flux', level: 'Avancé', mins: 35, tag: 'Plan à équiper',
  brief: `<p>Lundi 10 mai 2027. La carte officielle montre <b>un seul flux</b>, entre Paris et Lyon. Six autres pièces racontent une histoire différente. Le premier match est dans moins d'un mois.</p><ul><li><b>Trace</b> chaque flux : clique la ville de départ, puis la ville d'arrivée. Un support à distance compte aussi.</li><li>Choisis la règle qui le permet, allège le fichier si c'est utile, ou <b>coupe</b> le flux.</li><li>Cite la ligne qui fonde ton choix.</li></ul><p>Un flux dessiné sans pièce est une erreur. Un flux oublié aussi.</p>`,
  objectives: [
    obj('Les flux qui restent dans l\'Union et celui du support sont traités pour ce qu\'ils sont', L => isOk(L, 'carte', 'par>lyo', 'lyo>sao')),
    obj('San Diego reçoit sa liste avec une garantie, et un droit local évalué', L => isOk(L, 'carte', 'par>san')),
    obj('Les deux flux du Cap obéissent chacun à la loi de leur point de départ', L => isOk(L, 'carte', 'par>cpt', 'cpt>par')),
    obj('Shanghai vers Paris : le fichier part en règle, et les acheteurs le savent', L => isOk(L, 'carte', 'sha>par')),
    obj('L\'idée de publicité est arrêtée, preuve à l\'appui', L => isOk(L, 'carte', 'sha>san')),
    obj('La carte est complète, sans flux inventé, et le rejeu est à jour', L => done(L, 'carte')),
  ],
  hints: ['Lis chaque pièce avec un crayon : qui envoie, qui reçoit, qui regarde ? Le sens compte.', 'Sept flux en tout. Une pièce en décrit deux, une autre décrit un flux où rien n\'est copié.', 'La règle à suivre est celle du pays de départ. Pour un départ de Paris, lis la liste de la Commission avant tout le reste.', 'Regarde les colonnes du fichier de Shanghai. L\'une d\'elles change tout, et ne sert à rien.', 'Paris-Lyon : rien. Lyon-São Paulo : adéquation. Paris-San Diego et Paris-Le Cap : clauses types et évaluation. Le Cap-Paris : loi comparable. Shanghai-Paris : retirer le passeport et prendre la dispense, avec information et accord séparé (ou garder le passeport avec le contrat type). Shanghai-San Diego : couper.'],
  solutionSteps: ['Paris vers Lyon : rien à ajouter, carte de 2026.', 'Tracer Paris vers San Diego et Paris vers Le Cap : clauses contractuelles types, avec évaluation du droit local.', 'Tracer Lyon vers São Paulo : décision d\'adéquation. Tracer Le Cap vers Paris : loi comparable chez le destinataire.', 'Tracer Shanghai vers Paris : retirer le passeport, dispense chinoise, information et accord séparé.', 'Tracer Shanghai vers San Diego : couper.', 'Citer une ligne par flux : le destinataire non inscrit, la lecture à distance, la colonne inutile du fichier, l\'article 72, les acheteurs non prévenus.', 'Vérifier le registre des flux sous la carte : sept lignes, chacune avec sa règle et sa citation. Rejouer.'] }),

M(7, { title: 'Une affaire, cinq enquêtes', level: 'Avancé', mins: 40, tag: 'Enquête',
  brief: `<p>Mardi 18 mai 2027. Trois cent douze billets de la tournée ont été réémis sans demande, puis revendus sur BilletBis. Un compte apparaît partout : celui de <b>Rodrigue Rochebrune</b>. Le même lundi, cinq personnes ont ouvert cinq enquêtes. Elles ne cherchent pas la même chose, et n'exigent pas la même preuve.</p><ul><li><b>Premiers gestes</b> : mets les étapes utiles dans un ordre qui protège les preuves et les personnes.</li><li><b>La balance</b> : pour chaque enquête, le type, le pilote, le niveau de preuve, les pièces, la conclusion.</li></ul><p>Certaines pièces sont tentantes. Certaines te gênent. Elles comptent quand même.</p>`,
  objectives: [
    obj('Les traces sont gelées puis copiées avant que quiconque n\'agisse', L => rows(L, 'steps', 0, 1)),
    obj('Le cadre est posé, Rodrigue est entendu, la police est servie, sans geste interdit', L => rows(L, 'steps', 2, 3, 4)),
    obj('L\'enquête interne établit un manquement, sans dépasser sa question', L => isOk(L, 'enq', 'c1')),
    obj('Le dossier pénal est complet et transmis, sans verdict d\'Aurora', L => isOk(L, 'enq', 'c2')),
    obj('Le dossier civil atteint son niveau de preuve avec des sources différentes', L => isOk(L, 'enq', 'c3')),
    obj('La CNIL et le réseau de cartes reçoivent chacun ce qu\'ils demandent, rien d\'autre', L => isOk(L, 'enq', 'c4', 'c5')),
    obj('Aucun dossier ne contient de pièce volée, inutile ou comptée deux fois ; les deux rejeux sont à jour', L => done(L, 'steps') && done(L, 'enq')),
  ],
  hints: ['Lis d\'abord les cinq courriers : le mot important est celui qui dit qui demande.', 'Pour les premiers gestes, demande-toi ce qui disparaîtra ce soir si personne ne fait rien.', 'Une pièce lourde peut faire tomber la balance. Demande-toi toujours comment elle a été obtenue.', 'Pour la conclusion, relis ce que la question demande : établir un fait, transmettre, reconnaître ou coopérer. Aucune enquête ne te demande de désigner un coupable.', 'La balance compte les sources, pas les papiers : un journal et sa recopie pèsent une seule fois. La pièce qui aide Rodrigue doit figurer au dossier.', 'Interne : Amandine, éléments sérieux, journal, badges et pièce à décharge, établi. Pénal : police, doute raisonnable, les cinq pièces utiles, transmettre. Civil : Me Aubrac, plus probable, avec la réponse de BilletBis, établi. CNIL : réponses exactes, échanges datés, reconnaître. Cartes : enquêteur agréé, règles du réseau, terminal scellé, coopérer.'],
  solutionSteps: ['Premiers gestes, dans l\'ordre : suspendre les suppressions, copier et noter l\'empreinte, prévenir l\'avocate et la DPO, entendre Rodrigue, remettre les copies à la police.', 'Amandine : administrative, éléments sérieux, journal original, badges, écart du 14 avril, fait établi.', 'Police : pénale, au-delà du doute raisonnable, journal, badges, attestation, réponse de BilletBis, écart du 14 avril, transmettre sans conclure.', 'Dommages et intérêts : civile, Me Aubrac, plus probable que le contraire, journal, badges, réponse de BilletBis, écart du 14 avril, fait établi.', 'CNIL : réglementaire, échanges avec la cliente, reconnaître le retard. Cartes : industrie, enquêteur agréé, terminal scellé, coopérer.', 'Laisser de côté la messagerie personnelle, la conversation rapportée, la note de l\'avocate et la recopie du journal.', 'Citer la ligne qui fixe chaque niveau, puis rejouer les deux pages.'] }),

M(8, { title: 'Jeudi, deux jours avant Shanghai', level: 'Avancé', mins: 45, tag: 'Cellule de crise',
  brief: `<p>Jeudi 17 juin 2027, 8 h 30. La tournée finit samedi à Shanghai. Karim est déjà sur place, joignable par téléphone. Tu tiens le Greffe. Huit messages vont arriver. Chaque décision prend du temps et <b>ne se reprend pas</b>.</p><ul><li>Pour chaque message : la <b>nature</b> du dossier, la décision, la personne qui a l'autorité, la ligne qui la fonde.</li><li>Regarde les heures limites. Un geste oublié ce matin peut rendre impossible une décision de l'après-midi.</li><li>Une demande utile peut attendre juillet : renoncer est aussi une décision.</li><li>Termine par quatre suites, puis le bilan.</li></ul><p>Si la journée tourne mal, « Nouvelle partie » remet la montre à 8 h 30.</p>`,
  objectives: [
    obj('Les preuves annoncées au procès sont sauvées, puis remises à la police dans les règles', L => isOk(L, 'jour', 'D1', 'D6')),
    obj('La fuite de Shanghai est déclarée le jour même, à tous ceux qui doivent le savoir', L => isOk(L, 'jour', 'D2')),
    obj('L\'autorité étrangère reçoit une réponse, pas une liste', L => isOk(L, 'jour', 'D3')),
    obj('La douane reçoit une déclaration vraie', L => isOk(L, 'jour', 'D4')),
    obj('L\'auteur de la bibliothèque obtient ce que sa licence lui promet', L => isOk(L, 'jour', 'D5')),
    obj('Aucun droit des acheteurs n\'est abandonné par contrat', L => isOk(L, 'jour', 'D8')),
    obj('Ce qui pouvait attendre attend, avec une date', L => isOk(L, 'jour', 'D7')),
    obj('Quatre suites utiles, et un bilan sans aucun incident', L => done(L, 'jour')),
  ],
  hints: ['Lis les dix pièces avant la première décision : lire ne prend pas de temps.', 'Traite d\'abord l\'heure limite la plus proche. À 10 heures, quelque chose s\'efface tout seul.', 'Pour l\'autorité, demande-toi qui engage Aurora. La DPO conseille ; elle ne décide pas à la place de la direction. L\'aide-mémoire de l\'avocate rappelle les délégations.', 'Pour chaque proposition, cherche la phrase d\'une pièce qui la fait tomber. Il y en a presque toujours une. Un seul message ne porte aucune urgence.', 'Ordre possible : purge (Gérard, enquête), shérif (Gérard ou Me Aubrac), Shanghai (Gérard, vie privée), douane (Karim, exportation), Cartouche (Karim, propriété intellectuelle), police (Gérard), licences de Quentin (Karim, aucune urgence), avenant (Gérard, contrat). Suites : gel, code source, modèle de réponse, pages d\'essai.'],
  solutionSteps: ['8 h 30 : ordonner la suspension des suppressions, Gérard Blanc, enquête et preuve, mise en demeure.', 'Attendre le message du shérif : conserver et demander une demande formelle, Gérard Blanc ou Me Aubrac, « Aucun mandat… ».', 'Traiter les messages selon leur heure limite, pas selon leur ordre d\'arrivée.', 'Shanghai : prévenir aujourd\'hui, Gérard Blanc, vie privée. Douane : corriger la déclaration, Karim Haddad, exportation.', 'Cartouche : publier le code source, Karim Haddad, propriété intellectuelle.', 'Police : remettre les journaux d\'avril contre procès-verbal, Gérard Blanc, enquête et preuve.', 'Licences : reporter en juillet, Karim Haddad, aucune urgence. Avenant : refuser la clause, Gérard Blanc, contrat.', 'Quatre suites (gel, code source, autorités étrangères, pages d\'essai), puis rejouer le bilan.', 'Si une décision est mal classée, mal signée ou mal fondée, elle reste au dossier : « Nouvelle partie » permet de recommencer la journée avec ce que tu as appris.'] }),
];
})(typeof window !== 'undefined' ? window : globalThis);
