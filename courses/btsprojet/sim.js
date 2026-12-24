/* Uptime · Travailler en mode projet (BTS SIO SISR) — modèle d'un outil de gestion de projet, sans DOM.
   Un seul projet : « SALLE », équiper la salle de formation d'Aurora avant le lundi 14 juin 2027. L'état L est du JSON pur
   (snapshot = JSON.stringify). Les écrans ne calculent rien : dates, marges, surcharges, écarts et relectures sortent d'ici.
   Toute modification passe par X.act(L, op, args) ; une erreur d'usage lève une exception dont le message s'affiche tel quel.
   Sommaire : utilitaires, calendrier, personnes, documents, fiche de projet, lots de travaux, planning, risques, tableaux,
   sprint, suivi, budget, compte rendu, recette, dossier, traces, opérations, états de départ des missions. */
(function (G) {
'use strict';
const X = G.PRJ = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
const p2 = n => String(n).padStart(2, '0');
const num = n => { const v = Math.round((+n || 0) * 100) / 100; const [i, d] = Math.abs(v).toString().split('.'); return (v < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + d : ''); };
const eur = n => num(n) + ' €';
const sgn = n => (n > 0 ? '+' : '') + num(n);
// « 0,5 », « 1 240 € » ou « 1240.5 » ; null si le champ est vide ou illisible
const parse = s => { if (typeof s === 'number') return s; const t = String(s == null ? '' : s).replace(/[\s  €j]/g, '').replace(',', '.'); return t !== '' && /^\d+(\.\d+)?$/.test(t) ? +t : null; };
const words = s => { const t = String(s || '').trim(); return t ? t.split(/\s+/).length : 0; };
class PrError extends Error { constructor(m) { super(m); this.pr = true; } }
const err = m => { throw new PrError(m); };
X.util = { clone, esc, norm, p2, num, eur, sgn, parse, words };

// ===================================================================== calendrier : dates AAAA-MM-JJ, semaine du lundi au vendredi
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DT = X.DT = {
  n: s => { const [y, m, d] = String(s).split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; },
  s: n => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  add: (s, k) => DT.s(DT.n(s) + k),
  dow: s => new Date(DT.n(s) * 864e5).getUTCDay(),
  fr: s => s ? s.split('-').reverse().join('/') : '—',
  court: s => { if (!s) return '—'; const [, m, d] = s.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]}`; },
  long: s => { if (!s) return '—'; const [y, m, d] = s.split('-').map(Number); return `${JOURS[DT.dow(s)]} ${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${y}`; },
  ok: s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && DT.s(DT.n(s)) === s,
};
X.START = '2027-05-03';      // premier jour de travail dans la salle (elle est occupée jusqu'au 30 avril)
X.TARGET = '2027-06-04';     // la salle doit être prête au plus tard
X.SESSION = '2027-06-14';    // première session de formation
// jours proposés dans les paramètres du calendrier ; vrai = réellement non travaillé chez Aurora
X.HOLIDAYS = [
  ['2027-05-06', 'Jeudi de l\'Ascension', true],
  ['2027-05-07', 'Vendredi après l\'Ascension', false],
  ['2027-05-17', 'Lundi de Pentecôte', true],
  ['2027-06-11', 'Vendredi avant la première session', false],
];
const isOff = (L, s) => { const w = DT.dow(s); return w === 0 || w === 6 || !!L.cal.off[s]; };
X.isOff = isOff;
// i-ième jour travaillé à partir du début du projet (0 = premier jour)
X.dayAt = (L, i) => { let s = X.START, k = 0; while (isOff(L, s)) s = DT.add(s, 1); while (k < i) { s = DT.add(s, 1); if (!isOff(L, s)) k++; } return s; };
// numéro du premier jour travaillé à la date donnée ou après
X.idxOf = (L, date) => { if (!date || date <= X.START) return 0; let s = X.START, k = 0; while (s < date) { if (!isOff(L, s)) k++; s = DT.add(s, 1); } return k; };
// nombre de jours travaillés entre deux dates (positif si b est après a)
X.workDiff = (L, a, b) => { if (!a || !b) return 0; if (b < a) return -X.workDiff(L, b, a); let n = 0, s = a; while (s < b) { s = DT.add(s, 1); if (!isOff(L, s)) n++; } return n; };

// ===================================================================== personnes
// id : [nom, fonction, côté]
X.PEOPLE = {
  me: ['Toi', 'Alternance BTS SIO SISR', 'Service informatique'],
  lea: ['Léa Martin', 'Technicienne, centre de services', 'Service informatique'],
  hugo: ['Hugo Bernard', 'Technicien, centre de services', 'Service informatique'],
  quentin: ['Quentin', 'Administrateur systèmes et réseaux', 'Service informatique'],
  karim: ['Karim Haddad', 'DSI, responsable du service informatique', 'Service informatique'],
  amandine: ['Amandine Brun', 'Directrice des ressources humaines', 'Ressources humaines'],
  samir: ['Samir Benali', 'Formateur billetterie', 'Ressources humaines'],
  claire: ['Claire Dubois', 'Directrice administrative et financière', 'Finances'],
  ondalis: ['Ondalis', 'Prestataire informatique', 'Extérieur'],
  fournisseur: ['Fournisseur', 'Vendeur du matériel', 'Extérieur'],
};
X.who = id => (X.PEOPLE[id] || ['—'])[0];
X.WORKERS = ['me', 'lea', 'hugo', 'quentin', 'ondalis', 'fournisseur'];
X.ABS = { // absences connues : personne → [du, au, raison]
  me: [['2027-05-24', '2027-05-28', 'Semaine de cours']],
  quentin: [['2027-05-10', '2027-05-12', 'Formation']],
  hugo: [['2027-06-07', '2027-06-08', 'Congés']],
};
X.absent = (who, date) => (X.ABS[who] || []).find(a => date >= a[0] && date <= a[1]) || null;

// ===================================================================== documents
// body : liste de paragraphes ; un paragraphe est une liste de morceaux (texte, ou [idPhrase, texte] pour une phrase à classer)
const DOC = X.DOCS = {
  d1: { n: 1, t: 'Une salle pour former les saisonniers', k: 'Courriel', from: 'Amandine Brun', to: 'Karim Haddad, copie à toi', d: '2027-04-09', body: [
    ['Bonjour Karim,'],
    ['Cet été, nous recrutons des saisonniers pour la billetterie du stade. ', ['s1', 'Chacun doit pouvoir s\'entraîner seul sur un poste, avec le logiciel de billetterie.'], ' ', ['s2', 'Nous formons douze personnes à la fois.']],
    [['s3', 'La première session commence le lundi 14 juin 2027 à 9 h.'], ' ', ['s4', 'Samir, le formateur, doit savoir démarrer la salle sans appeler le support.']],
    [['s5', 'Il faudrait que ce soit moderne et agréable.'], ' ', ['s6', 'Au passage, les caisses de la boutique sont lentes : pouvez-vous les changer ?']],
    ['Merci d\'avance, Amandine'] ] },
  d2: { n: 1, t: 'Visite de la salle du rez-de-chaussée', k: 'Relevé', from: 'Hugo Bernard', to: 'Toi', d: '2027-04-12', body: [
    ['Visite faite ce matin avec le plan du bâtiment.'],
    [['s7', 'La salle compte 6 prises réseau, dont 2 ne répondent pas.'], ' ', ['s8', 'Il y a déjà 14 tables, 14 chaises et un tableau blanc.']],
    [['s9', 'Quatre vieux PC dorment dans le placard : ils ne peuvent pas recevoir Windows 11.']],
    [['s10', 'Les ressources humaines occupent la salle jusqu\'au vendredi 30 avril : aucun travail possible avant.']] ] },
  d3: { n: 1, t: 'Budget de la salle de formation', k: 'Courriel', from: 'Claire Dubois', to: 'Karim Haddad, copie à toi', d: '2027-04-12', body: [
    ['Bonjour,'],
    [['s11', 'Le budget accordé est de 14 000 € hors taxes, tout compris.'], ' ', ['s12', 'Toute commande passe par ma signature : comptez deux jours.']],
    [['s13', 'Prévoyez quelque chose pour l\'impression, si c\'est utile.']],
    ['Claire'] ] },
  d5: { n: 2, t: 'Notes de la réunion de cadrage', k: 'Notes', from: 'Léa Martin', to: 'Toi', d: '2027-04-14', body: [
    ['Présents : Amandine, Samir, Karim, Léa et toi. Durée : 40 minutes.'],
    ['Amandine demande la salle, vérifiera le résultat et signera à la fin. Karim arbitre : si la date, le budget ou le contenu doit changer, c\'est lui qui tranche, avec elle.'],
    ['Tu mènes le projet et tu coordonnes l\'équipe : Hugo, Quentin et moi. Ondalis s\'occupe du câblage, sur devis. Samir se servira de la salle toute l\'année : il testera le guide.'],
    ['Décision : la salle est prête le vendredi 4 juin au plus tard, pour garder une semaine d\'avance sur la première session.'],
    ['Écartés, avec l\'accord d\'Amandine : les caisses de la boutique, l\'imprimante et le contenu des cours de billetterie.'] ] },
  d6: { n: 3, t: 'Devis câblage de la salle', k: 'Devis', from: 'Ondalis', to: 'Aurora, service informatique', d: '2027-04-16', body: [
    ['Fourniture et pose de 14 prises réseau, mesure de chaque prise, plan de repérage.'],
    ['Durée : 3 jours sur place. Prix : 2 900 € hors taxes. Un plan de la salle avec l\'emplacement des tables doit nous être remis avant le début.'] ] },
  d7: { n: 3, t: 'Combien de temps ? Les réponses de l\'équipe', k: 'Notes', from: 'Hugo Bernard', to: 'Toi', d: '2027-04-19', body: [
    ['Pour les postes, « 10 jours » ne veut rien dire, on ne saura jamais où on en est. En vrai, il y a trois morceaux :'],
    ['1. préparer un poste modèle, avec Windows et les réglages : 2 jours ;'],
    ['2. installer les 12 postes à partir du modèle : 3 jours ;'],
    ['3. installer le logiciel de billetterie en mode démonstration : 1 jour.'],
    ['Pour le guide de Samir, compte 2 jours, relecture comprise. Pour les droits du dossier partagé, Quentin dit 1 jour.'] ] },
  d8: { n: 4, t: 'Absences et jours fermés, mai et juin 2027', k: 'Planning', from: 'Léa Martin', to: 'Équipe', d: '2027-04-21', body: [
    ['Jours fériés : jeudi 6 mai (Ascension) et lundi 17 mai (Pentecôte). Le service reste ouvert le vendredi 7 mai.'],
    ['Toi : semaine de cours du 24 au 28 mai. Quentin : formation du 10 au 12 mai. Hugo : congés les 7 et 8 juin.'] ] },
  d9: { n: 4, t: 'Qui attend quoi ?', k: 'Notes', from: 'Quentin', to: 'Toi', d: '2027-04-21', body: [
    ['Ondalis a besoin de ton plan de la salle avant de câbler. Il n\'a pas besoin des PC : il peut passer dès que le plan est prêt.'],
    ['Pour le switch, il me faut les prises câblées ET le switch livré. Pour les 12 postes, il faut le poste modèle ET les PC livrés.'],
    ['Les comptes de formation se créent dans l\'annuaire : aucun rapport avec les PC. Fais-les quand tu as fini le poste modèle.'],
    ['Et on ne teste pas la salle tant que les droits ne sont pas réglés, sinon on testera deux fois.'] ] },
  d10: { n: 5, t: 'Bilan du projet « Accueil » (2025)', k: 'Bilan', from: 'Karim Haddad', to: 'Équipe', d: '2025-11-28', body: [
    ['Le bureau d\'accueil a ouvert avec huit jours de retard.'],
    ['Livraisons : 3 commandes, 2 arrivées en retard. Personne n\'avait appelé le fournisseur avant la date prévue.'],
    ['Câblage : sur les anciennes prises du rez-de-chaussée, une sur trois a dû être refaite.'],
    ['Un essai fait par erreur sur la vraie base a créé 40 faux billets. Il a fallu une journée pour tout annuler, et le stade a appelé la direction.'] ] },
  d11: { n: 5, t: 'Confirmation de commande', k: 'Courriel', from: 'Fournisseur', to: 'Léa Martin', d: '2027-04-26', body: [
    ['Nous préparons votre commande de 12 PC reconditionnés et d\'un switch 24 ports.'],
    ['Délai habituel : 10 jours ouvrés. En période de forte demande, il peut atteindre 15 jours ouvrés. Un numéro de suivi est envoyé au départ du colis. Une livraison en deux fois est possible sur demande.'] ] },
  d12: { n: 6, t: 'Réserver la salle : ce qu\'il me faut', k: 'Courriel', from: 'Samir Benali', to: 'Toi', d: '2027-05-07', body: [
    ['Bonjour, une petite page web pour réserver la salle nous éviterait les doublons.'],
    ['Indispensable : voir les créneaux libres, et réserver un créneau. Sans ça, la page ne sert à rien.'],
    ['Utile : recevoir une confirmation par courriel. Et j\'oubliais : pouvoir annuler ma réservation, pour libérer la salle.'],
    ['Pour le confort, un jour : exporter la liste dans un tableur, choisir la couleur du calendrier. Je ne sais pas encore exactement à quoi la page doit ressembler, on verra en l\'essayant.'] ] },
  d13: { n: 6, t: 'Ce que l\'équipe sait faire en une semaine', k: 'Notes', from: 'Léa Martin', to: 'Toi', d: '2027-05-07', body: [
    ['Hugo et toi êtes deux sur la page, du lundi 10 au vendredi 14 mai. En comptant les tickets urgents, la dernière fois vous avez terminé 8 points en une semaine. Ne promettez pas plus.'],
    ['Une histoire est « terminée » quand quelqu\'un d\'autre que son auteur l\'a essayée. Ajoutez une colonne pour ça dans le tableau.'] ] },
  d14: { n: 7, t: 'Feuilles de temps au vendredi 21 mai', k: 'Relevé', from: 'Équipe', to: 'Toi', d: '2027-05-21', body: [
    ['#102 Câbler la salle : 4 jours passés, terminé. Ondalis a refait les anciennes prises, qui ne passaient pas la mesure.'],
    ['#202 Attendre la livraison : 11 jours écoulés. Le colis arrive mardi 25 mai au soir, soit encore 2 jours.'],
    ['#211 Préparer le poste modèle : 2 jours passés, il reste 1 jour. Le mode démonstration demandait une clé d\'activation, reçue seulement hier.'],
    ['#301 Créer les comptes de formation : 0,5 jour passé, terminé. Le script du cours précédent a tout fait.'] ] },
  d15: { n: 7, t: 'Avenant au devis de câblage', k: 'Devis', from: 'Ondalis', to: 'Aurora, service informatique', d: '2027-05-11', body: [
    ['Remplacement de deux anciennes prises défectueuses, non prévu au devis : 380 € hors taxes en plus.'],
    ['Nouveau total de la prestation : 3 280 € hors taxes.'] ] },
  d16: { n: 7, t: 'Que peut-on encore bouger ?', k: 'Notes', from: 'Karim Haddad', to: 'Toi', d: '2027-05-21', body: [
    ['Léa est disponible du 26 au 28 mai. À deux, Hugo et elle installent les 12 postes en 2 jours au lieu de 3.'],
    ['On ne touche pas aux tests : une salle non testée le 14 juin, c\'est douze saisonniers qui attendent. La date de la session, elle, est imprimée sur les contrats.'],
    ['Propose, je décide.'] ] },
  d17: { n: 8, t: 'Cahier de tests de la salle', k: 'Relevé', from: 'Léa Martin', to: 'Toi', d: '2027-06-09', body: [
    ['Salle câblée : 14 prises mesurées, 14 répondent à 1 Gbit/s.'],
    ['Postes : 11 postes démarrent en 48 s à 1 min 20. Le poste 07 met 4 min 10 : son disque est en fin de vie. Le logiciel s\'ouvre en mode démonstration sur les 12.'],
    ['Comptes : les 12 comptes ouvrent une session. Le compte forma05 ouvre aussi le dossier « RH-Paie ». Les 11 autres ne voient que le dossier « Formation ».'],
    ['Guide : Samir, seul avec la feuille, a démarré la salle en 6 minutes.'] ] },
  d18: { n: 8, t: 'Factures reçues', k: 'Factures', from: 'Claire Dubois', to: 'Toi', d: '2027-06-09', body: [
    ['12 PC reconditionnés : 6 240 € HT. Switch 24 ports : 655 € HT. Câblage Ondalis, avenant compris : 3 280 € HT.'],
    ['Écran mural et support : 1 090 € HT. Licences et petit matériel : 912 € HT.'] ] },
  d19: { n: 8, t: 'Où en est la salle ?', k: 'Courriel', from: 'Amandine Brun', to: 'Toi', d: '2027-06-09', body: [
    ['Bonjour, la première session est lundi. Pouvez-vous me dire, simplement, si tout est prêt, ce qui ne l\'est pas, et ce que vous faites d\'ici là ?'],
    ['Je ne suis pas informaticienne : pas de jargon, merci !'] ] },
};
// classement attendu de chaque phrase : [catégories admises, explication]
X.CATS = { besoin: 'Besoin', contrainte: 'Contrainte', existant: 'Existant', preciser: 'À préciser', hors: 'Hors sujet' };
X.PHR = {
  s1: [['besoin'], 'Ce que les saisonniers doivent pouvoir faire : c\'est un besoin.'],
  s2: [['besoin', 'contrainte'], 'Douze places : cela dimensionne la salle.'],
  s3: [['contrainte'], 'Une date imposée, que personne dans le projet ne peut déplacer.'],
  s4: [['besoin'], 'Ce que Samir doit pouvoir faire seul : un besoin.'],
  s5: [['preciser'], '« Moderne et agréable » : deux personnes l\'imagineront différemment. Il faut demander.'],
  s6: [['hors'], 'Les caisses de la boutique n\'ont aucun rapport avec la salle : une autre demande.'],
  s7: [['existant'], 'Un constat sur ce qui est déjà là.'],
  s8: [['existant'], 'Du mobilier déjà présent : inutile d\'en acheter.'],
  s9: [['existant'], 'Un constat : ces PC existent, mais ne serviront pas.'],
  s10: [['contrainte'], 'Une limite imposée : rien ne peut commencer avant le 3 mai.'],
  s11: [['contrainte'], 'Une somme à ne pas dépasser.'],
  s12: [['contrainte'], 'Une règle de la maison : elle ajoute deux jours à la commande.'],
  s13: [['preciser'], '« Quelque chose », « si c\'est utile » : personne n\'a encore tranché.'],
};
X.PHRASES = Object.keys(X.PHR);
X.phraseText = id => { for (const k in DOC) for (const p of DOC[k].body) for (const m of p) if (Array.isArray(m) && m[0] === id) return m[1]; return ''; };
X.phraseDoc = id => Object.keys(DOC).find(k => DOC[k].body.some(p => p.some(m => Array.isArray(m) && m[0] === id)));
// questions possibles pour lever un flou : [texte, est-elle utile ?, réponse reçue]
X.QUEST = {
  s5: { to: 'amandine', o: [
    ['Moderne, c\'est bien des postes récents avec un bel écran, d\'accord ?', false, 'Oui, si vous voulez, je vous fais confiance. (Amandine a dit oui à ta phrase. Tu n\'as rien appris sur ce qu\'elle attend.)'],
    ['Dans une salle « moderne et agréable », que voyez-vous se passer le jour de la session ?', true, 'Les postes démarrent vite, disons en moins de deux minutes, et Samir projette son écran sur le mur. C\'est tout ce que je demande.'],
    ['Souhaitez-vous des SSD NVMe et un affichage sans fil en 4K ?', false, 'Je n\'ai pas compris la question. C\'est vous les informaticiens, non ?'] ] },
  s13: { to: 'claire', o: [
    ['À quel moment de la formation faudrait-il imprimer quelque chose ?', true, 'Après vérification avec Samir : jamais. Tout se fait à l\'écran. On laisse tomber l\'imprimante.'],
    ['Une imprimante laser recto verso, cela vous irait ?', false, 'Pourquoi pas, si c\'est dans le budget. (Claire a répondu sur le modèle, pas sur l\'utilité.)'],
    ['On met une imprimante, comme dans les autres salles ?', false, 'Faites comme d\'habitude. (Personne ne sait encore si elle servira.)'] ] },
};
X.docsOf = L => { const base = Object.keys(DOC).filter(k => DOC[k].n <= L.n).map(k => Object.assign({ id: k }, DOC[k])); return base.concat((L.an.rep || []).map((r, i) => ({ id: 'r' + i, t: 'Réponse : ' + (r.s === 's5' ? 'une salle « moderne »' : 'l\'impression'), k: 'Courriel', from: X.who(X.QUEST[r.s].to), to: 'Toi', d: '2027-04-13', body: [['Ta question : « ' + X.QUEST[r.s].o[r.q][0] + ' »'], [X.QUEST[r.s].o[r.q][2]]] }))); };
X.anWrong = L => X.PHRASES.filter(id => !(L.an.c[id] && X.PHR[id][0].includes(L.an.c[id])));
X.anAsked = (L, s) => (L.an.rep || []).some(r => r.s === s && X.QUEST[s].o[r.q][1]);

// ===================================================================== fiche de projet
// l'objectif se compose de trois morceaux : [id, texte, correct ?]
X.OBJ = {
  res: [['r1', 'Améliorer la formation des saisonniers', false], ['r2', 'Ouvrir une salle de 12 postes pour s\'entraîner au logiciel de billetterie', true], ['r3', 'Installer un switch 24 ports et un VLAN formation', false]],
  mes: [['m1', 'à la satisfaction de tous les participants', false], ['m2', 'avec du matériel récent et performant', false], ['m3', 'où chaque poste démarre en moins de deux minutes', true]],
  ech: [['e1', 'prête le vendredi 4 juin 2027 au plus tard', true], ['e2', 'dès que possible', false], ['e3', 'avant l\'été', false]],
};
X.SCOPE = [ // [id, texte, 'in' | 'out', explication]
  ['p1', 'Câbler la salle : 14 prises réseau', 'in', 'Sans prises, pas de postes reliés au réseau.'],
  ['p2', 'Installer 12 postes avec le logiciel de billetterie en mode démonstration', 'in', 'C\'est le cœur de la demande.'],
  ['p3', 'Créer les comptes de formation et leur dossier partagé', 'in', 'Les saisonniers doivent ouvrir une session.'],
  ['p4', 'Rédiger le guide de démarrage pour Samir', 'in', 'Il doit démarrer la salle sans appeler le support.'],
  ['p5', 'Remplacer les caisses de la boutique', 'out', 'Une autre demande, à traiter à part.'],
  ['p6', 'Installer une imprimante', 'out', 'Claire a confirmé qu\'elle ne servirait jamais.'],
  ['p7', 'Écrire le contenu du cours de billetterie', 'out', 'C\'est le métier de Samir, pas celui du service informatique.'],
];
X.LIV = [ // livrables : [id, nom, critères proposés [texte, vérifiable ?], bon index]
  ['L1', 'Salle câblée', ['Le câblage est propre et conforme aux règles de l\'art', 'Les 14 prises répondent à 1 Gbit/s, mesure à l\'appui', 'Le prestataire confirme que tout est terminé'], 1],
  ['L2', '12 postes prêts', ['Les 12 postes démarrent en moins de 2 minutes et ouvrent le logiciel en mode démonstration', 'Les postes sont rapides et faciles à utiliser', 'Les 12 postes ont été livrés et sortis des cartons'], 0],
  ['L3', 'Comptes de formation', ['Les comptes ont été créés avec un script', 'Les droits sont bien réglés pour tout le monde', 'Les 12 comptes ouvrent une session et ne voient que le dossier « Formation »'], 2],
  ['L4', 'Guide du formateur', ['Samir, seul avec le guide, démarre la salle en moins de 10 minutes', 'Le guide est complet et bien présenté', 'Le guide décrit toute l\'installation technique'], 0],
];
X.livName = id => id === 'T' ? 'Toute la salle' : (X.LIV.find(l => l[0] === id) || ['', '—'])[1];
X.ROLES = { com: 'Commanditaire', arb: 'Décideur (arbitre)', cp: 'Chef de projet', eq: 'Équipe projet', pre: 'Prestataire', ut: 'Utilisateur' };
X.ROLEOK = { amandine: 'com', karim: 'arb', me: 'cp', hugo: 'eq', ondalis: 'pre', samir: 'ut' };
X.objText = f => ['res', 'mes', 'ech'].map(k => { const o = X.OBJ[k].find(x => x[0] === f.obj[k]); return o ? o[1] : '…'; }).join(', ');
X.objOk = L => ['res', 'mes', 'ech'].every(k => { const o = X.OBJ[k].find(x => x[0] === L.fiche.obj[k]); return !!o && o[2]; });
X.ficheIssues = L => {
  const f = L.fiche, out = []; const add = (s, t) => out.push({ s, t });
  for (const [k, lib] of [['res', 'le résultat'], ['mes', 'la mesure'], ['ech', 'l\'échéance']]) { const o = X.OBJ[k].find(x => x[0] === f.obj[k]); if (!o) add('obj', `Objectif : choisis ${lib}.`); else if (!o[2]) add('obj', `Objectif : « ${o[1]} » ${k === 'res' ? (o[0] === 'r3' ? 'décrit un moyen technique, pas ce que la salle apporte' : 'est trop large pour savoir quand c\'est fini') : k === 'mes' ? 'ne se mesure pas : deux personnes répondront différemment' : 'n\'est pas une date'}.`); }
  for (const [id, t, v] of X.SCOPE) if (f.scope[id] !== v) add('scope', f.scope[id] ? `Périmètre : relis « ${t} ».` : `Périmètre : « ${t} » n'est pas classé.`);
  for (const [id, n, , a] of X.LIV) if (f.crit[id] !== a) add('liv', f.crit[id] == null ? `Livrable « ${n} » : aucun critère d'acceptation.` : `Livrable « ${n} » : ce critère ne permet pas de dire oui ou non devant témoin.`);
  if (f.cons.date !== X.TARGET) add('cons', 'Contraintes : la date de fin ne correspond pas à la décision de la réunion.');
  if (parse(f.cons.budget) !== 14000) add('cons', 'Contraintes : le budget ne correspond pas au courriel de Claire.');
  if (f.cons.start !== X.START) add('cons', 'Contraintes : le premier jour de travail possible est à revoir (la salle est occupée jusqu\'au vendredi 30 avril).');
  for (const id in X.ROLEOK) if (f.roles[id] !== X.ROLEOK[id]) add('roles', f.roles[id] ? `Rôles : relis les notes de réunion pour ${X.who(id)}.` : `Rôles : ${X.who(id)} n'a pas de rôle.`);
  return out;
};

// ===================================================================== lots de travaux
// type : lot (contient des tâches), tache, attente (délai subi, sans travail pour nous), jalon (un point de passage, durée 0)
const T = (id, p, t, d, who, liv, o = {}) => Object.assign({ id, p, t, type: 'tache', d, who, liv, deps: [], nb: '', spent: null, raf: null, help: '', st: 'new' }, o);
const LOTS = () => [T(100, null, 'Préparer la salle', null, '', 'L1', { type: 'lot' }), T(200, null, 'Équiper les postes', null, '', 'L2', { type: 'lot' }), T(300, null, 'Ouvrir les comptes', null, '', 'L3', { type: 'lot' }), T(400, null, 'Mettre en service', null, '', 'T', { type: 'lot' })];
X.draftWbs = () => LOTS().concat([
  T(101, 100, 'Relever les prises et dessiner le plan', 1, 'me', 'L1'), T(102, 100, 'Câbler la salle', 3, 'ondalis', 'L1'), T(103, 100, 'Le réseau', 1, 'quentin', 'L1'),
  T(201, 200, 'Commander le matériel', 2, 'lea', 'L2'), T(202, 200, 'Attendre la livraison', 10, 'fournisseur', 'L2', { type: 'attente' }), T(203, 200, 'Préparer les postes', 10, 'me', 'L2'), T(204, 200, 'Remplacer les caisses de la boutique', 3, 'hugo', ''),
  T(301, 300, 'Créer les comptes de formation', 1, 'me', 'L3'), T(302, 300, 'Régler les droits du dossier partagé', null, '', 'L3'),
  T(401, 400, 'Tester la salle complète', 2, 'lea', 'T'), T(402, 400, 'Corriger les défauts trouvés', 2, 'hugo', 'T'), T(403, 400, 'Former Samir', 1, 'lea', 'T'), T(499, 400, 'Salle prête', 0, '', 'T', { type: 'jalon' }),
]);
X.kids = (L, id) => L.wp.filter(t => t.p === id);
X.leaf = L => L.wp.filter(t => t.type !== 'lot' && !X.kids(L, t.id).length);
X.wp = (L, id) => L.wp.find(t => t.id === +id);
// arbre à plat, dans l'ordre d'affichage : [tâche, profondeur]
X.tree = L => { const out = []; const go = (p, k) => L.wp.filter(t => t.p === p).sort((a, b) => a.id - b.id).forEach(t => { out.push([t, k]); go(t.id, k + 1); }); go(null, 0); return out; };
X.sumDays = (L, id) => { const ks = X.kids(L, id); return ks.length ? ks.reduce((a, t) => a + X.sumDays(L, t.id), 0) : (X.wp(L, id).type === 'attente' ? 0 : +X.wp(L, id).d || 0); };
// un intitulé de tâche commence par un verbe à l'infinitif
const NOTVERB = /^(atelier|premier|dernier|dossier|papier|clavier|fichier|courrier|calendrier|panier|metier|plaisir|loisir|centre|autre|notre|votre|quatre|titre|cadre|ordre|membre|nombre|livre|registre|theatre|semestre|trimestre|mettre-|le|la|les)$/;
X.isVerb = t => { const w = norm(t).split(/[ ']/)[0]; return /(er|ir|re)$/.test(w) && w.length > 3 && !NOTVERB.test(w); };
X.wbsIssues = L => {
  const out = []; const add = (id, k, t) => out.push({ id, k, t });
  for (const t of X.leaf(L)) {
    const lib = `#${t.id} « ${t.t} »`;
    if (/caisse/.test(norm(t.t))) add(t.id, 'scope', `${lib} : c'est hors périmètre d'après la fiche de projet.`);
    if (t.type === 'jalon') continue;
    if (!X.isVerb(t.t)) add(t.id, 'verbe', `${lib} : que faut-il faire ? Commence par un verbe à l'infinitif.`);
    if (!(+t.d > 0)) add(t.id, 'duree', `${lib} : aucune durée.`);
    else if (t.type === 'tache' && +t.d > 3) add(t.id, 'taille', `${lib} : ${num(t.d)} jours, c'est trop gros pour savoir où l'on en est. Découpe en tâches de 3 jours au plus.`);
    if (!t.who) add(t.id, 'qui', `${lib} : personne n'est chargé de la faire.`);
    if (!t.liv) add(t.id, 'livrable', `${lib} : à quel livrable sert-elle ?`);
  }
  for (const [id, n] of X.LIV) if (!X.leaf(L).some(t => t.liv === id && t.type !== 'jalon')) add(null, 'manque', `Livrable « ${n} » : aucune tâche ne le produit.`);
  return out;
};

// ===================================================================== planning : dates au plus tôt, au plus tard, marge, chemin critique
// durée retenue : estimée au départ, puis recalculée à partir du temps passé et du reste à faire ; un renfort réduit une tâche partageable
X.PAR = { 212: 2 }; // tâche partageable → durée à deux
X.dur = t => { if (t.type === 'jalon') return 0; if (t.spent != null && t.raf != null) return Math.max(1, Math.ceil(t.spent + t.raf)); if (t.help && X.PAR[t.id]) return X.PAR[t.id]; return Math.max(0, Math.ceil(+t.d || 0)); };
X.plan = L => {
  const ts = X.leaf(L); const by = {}; ts.forEach(t => { by[t.id] = t; });
  const deg = {}, suc = {}; ts.forEach(t => { deg[t.id] = 0; suc[t.id] = []; });
  ts.forEach(t => t.deps.forEach(d => { if (by[d]) { deg[t.id]++; suc[d].push(t.id); } }));
  const order = [], q = ts.filter(t => !deg[t.id]).map(t => t.id);
  while (q.length) { const id = q.shift(); order.push(id); for (const s of suc[id]) if (--deg[s] === 0) q.push(s); }
  if (order.length < ts.length) { const left = ts.filter(t => !order.includes(t.id)).map(t => t.id); let cur = left[0]; const seen = []; while (!seen.includes(cur)) { seen.push(cur); cur = by[cur].deps.find(d => left.includes(d)); } return { cycle: seen.slice(seen.indexOf(cur)).concat(cur).reverse(), r: {} }; }
  const es = {}, ef = {}; for (const id of order) { const t = by[id]; es[id] = Math.max(0, t.nb ? X.idxOf(L, t.nb) : 0, ...t.deps.filter(d => by[d]).map(d => ef[d])); ef[id] = es[id] + X.dur(t); }
  const end = Math.max(0, ...order.map(id => ef[id])); const lf = {}, ls = {};
  for (const id of order.slice().reverse()) { lf[id] = Math.min(end, ...suc[id].map(s => ls[s])); ls[id] = lf[id] - X.dur(by[id]); }
  const r = {}; for (const id of order) { const d = X.dur(by[id]); r[id] = { es: es[id], ef: ef[id], d, fl: ls[id] - es[id], crit: ls[id] === es[id], start: X.dayAt(L, d ? es[id] : Math.max(0, es[id] - 1)), end: X.dayAt(L, Math.max(0, ef[id] - 1)) }; }
  return { r, end, order, suc };
};
X.ready = (L, p) => { p = p || X.plan(L); return p.cycle || !p.r[499] ? null : p.r[499].end; };
// une personne ne peut pas être à deux endroits, ni travailler pendant son absence
X.conflicts = L => {
  const p = X.plan(L); if (p.cycle) return []; const out = []; const ts = X.leaf(L).filter(t => t.type === 'tache' && t.who && p.r[t.id] && p.r[t.id].d > 0 && +t.d >= 1); // une demi-journée se glisse dans une journée
  for (const t of ts) for (const who of [t.who].concat(t.help || [])) { if (!who) continue; for (let i = p.r[t.id].es; i < p.r[t.id].ef; i++) { const day = X.dayAt(L, i), a = X.absent(who, day); if (a) { out.push({ k: 'abs', id: t.id, who, t: `#${t.id} « ${t.t} » : ${X.who(who)} ${who === 'me' ? 'es absent' : 'est absent'} le ${DT.court(day)} (${a[2].toLowerCase()}).` }); break; } } }
  for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const a = ts[i], b = ts[j]; if (a.who !== b.who || a.who === 'ondalis') continue; const A = p.r[a.id], B = p.r[b.id]; const s = Math.max(A.es, B.es), e = Math.min(A.ef, B.ef); if (s < e) out.push({ k: 'dbl', id: b.id, id2: a.id, who: a.who, t: `${X.who(a.who)} : #${a.id} et #${b.id} tombent le même jour (${DT.court(X.dayAt(L, s))}).` }); }
  return out;
};
X.load = (L, who, day) => { const p = X.plan(L); if (p.cycle) return []; return X.leaf(L).filter(t => t.type === 'tache' && (t.who === who || t.help === who) && p.r[t.id] && p.r[t.id].d > 0 && day >= p.r[t.id].start && day <= p.r[t.id].end && !isOff(L, day)); };
// liens indispensables (la réalité) et liens faux (hérités du brouillon)
X.NEED = [[102, 101], [103, 102], [103, 202], [202, 201], [211, 101], [212, 202], [212, 211], [213, 212], [302, 301], [401, 103], [401, 213], [401, 302], [402, 401], [404, 213], [403, 402], [403, 404], [499, 403]];
X.FAKE = [[102, 202], [301, 213]];
// le lien peut être direct ou passer par une autre tâche
X.reaches = (L, id, dep) => { const seen = {}; const go = x => { const t = X.wp(L, x); if (!t || seen[x]) return false; seen[x] = 1; return t.deps.includes(dep) || t.deps.some(go); }; return go(id); };
X.depIssues = L => { const out = []; for (const [a, b] of X.NEED) if (X.wp(L, a) && X.wp(L, b) && !X.reaches(L, a, b)) out.push({ a, b, k: 'manque', t: `#${a} « ${X.wp(L, a).t} » peut commencer avant la fin de #${b} « ${X.wp(L, b).t} ». Est-ce possible en vrai ?` }); for (const [a, b] of X.FAKE) if (X.wp(L, a) && X.wp(L, a).deps.includes(b)) out.push({ a, b, k: 'faux', t: `#${a} « ${X.wp(L, a).t} » attend #${b} « ${X.wp(L, b).t} ». A-t-elle vraiment besoin de son résultat ?` }); return out; };
X.calOk = L => X.HOLIDAYS.every(([d, , off]) => !!L.cal.off[d] === off);
X.baseOk = L => { if (!L.base) return false; const p = X.plan(L); return !p.cycle && Object.keys(p.r).every(k => L.base.r[k] && L.base.r[k].start === p.r[k].start && L.base.r[k].end === p.r[k].end); };

// ===================================================================== risques : probabilité et impact de 1 à 4
X.REP = ['Éviter', 'Réduire', 'Transférer', 'Accepter'];
X.RISK = { // id : [titre, probabilité admise, impact admis, réponse admise, parades [texte, efficace ?], justification]
  R1: ['Si le fournisseur livre en retard, alors les postes ne seront pas installés à temps', [3, 4], [3, 4], ['Réduire'], [['Attendre la date prévue, puis appeler si rien n\'arrive', false], ['Demander une livraison en deux fois et vérifier le numéro de suivi chaque lundi', true], ['Prévoir moins de jours de tests pour rattraper', false]], 'Deux commandes sur trois sont arrivées en retard en 2025, et toute l\'installation attend la livraison.'],
  R2: ['Si des prises murales sont défectueuses, alors le câblage prendra plus de temps', [2, 4], [2, 3], ['Réduire'], [['Demander à Ondalis de mesurer les anciennes prises dès le premier matin', true], ['Refuser de payer si une prise est défectueuse', false], ['Mettre du Wi-Fi à la place', false]], 'Hugo a déjà trouvé 2 prises muettes sur 6.'],
  R3: ['Si un exercice utilise la vraie base, alors de faux billets seront vendus', [1, 3], [4, 4], ['Éviter'], [['Rappeler la consigne aux saisonniers au début du cours', false], ['Installer le logiciel en mode démonstration, sans accès à la vraie base', true], ['Annuler les faux billets chaque soir', false]], 'C\'est arrivé en 2025 : 40 faux billets et la direction au téléphone.'],
  R4: ['Si l\'écran mural arrive en gris au lieu de noir, alors la salle sera moins jolie', [1, 2], [1, 1], ['Accepter'], [], 'Peu probable, et sans conséquence sur la formation.'],
};
X.score = r => (r.p || 0) * (r.i || 0);
X.level = s => s >= 9 ? 'fort' : s >= 4 ? 'moyen' : s > 0 ? 'faible' : 'à coter';
X.riskIssues = L => {
  const out = []; const add = (id, t) => out.push({ id, t });
  for (const r of L.risks) {
    const d = X.RISK[r.id]; const own = !d;
    if (!r.p || !r.i) { add(r.id, `${r.id} : donne une probabilité et un impact.`); continue; }
    if (d && (r.p < d[1][0] || r.p > d[1][1])) add(r.id, `${r.id} : relis les documents, la probabilité ne colle pas. ${d[5]}`);
    if (d && (r.i < d[2][0] || r.i > d[2][1])) add(r.id, `${r.id} : imagine la journée du 14 juin si cela arrive, puis revois l'impact.`);
    if (d && r.rep && !d[3].includes(r.rep)) add(r.id, `${r.id} : la réponse « ${r.rep} » n'est pas adaptée.`);
    if (!r.rep) add(r.id, `${r.id} : choisis une réponse.`);
    if (r.rep && r.rep !== 'Accepter') { if (d && !(d[4][r.act] && d[4][r.act][1])) add(r.id, `${r.id} : ${r.act == null || r.act === '' ? 'aucune parade choisie' : 'cette parade agit trop tard ou à côté'}.`); if (own && words(r.actT) < 3) add(r.id, `${r.id} : écris la parade.`); if (!r.own) add(r.id, `${r.id} : qui surveille ce risque ?`); }
  }
  return out;
};
X.riskAct = r => X.RISK[r.id] ? ((X.RISK[r.id][4][r.act] || [])[0] || '') : (r.actT || '');

// ===================================================================== tableaux (Kanban)
X.board = (L, b) => L.boards[b] || err('Tableau introuvable.');
X.inCol = (B, c) => B.cards.filter(k => k.col === c);
X.SPEED = n => n <= 1 ? 1 : n === 2 ? 0.4 : n === 3 ? 0.2 : 0.1; // travail avancé par carte et par jour quand on mène n cartes de front
const K = (id, t, who, e, col = 'todo', o = {}) => Object.assign({ id, t, who, e, pr: 0, col, blk: '', chk: '', pts: e }, o);
X.boardEq = () => ({ id: 'eq', t: 'Travaux de la semaine', day: 0, days: [], cols: [{ id: 'todo', t: 'À faire', lim: 0 }, { id: 'doing', t: 'En cours', lim: 0 }, { id: 'done', t: 'Terminé', lim: 0 }], cards: [
  K('K1', 'Mesurer les anciennes prises', 'hugo', 1, 'doing', { pr: 0.6 }), K('K2', 'Dessiner le plan de la salle', 'me', 1, 'doing', { pr: 0.8 }), K('K3', 'Choisir le support de l\'écran', 'hugo', 1, 'doing', { pr: 0.2 }),
  K('K4', 'Installer Windows sur le poste modèle', 'me', 1, 'doing', { pr: 0.3 }), K('K5', 'Demander la clé du mode démonstration', 'me', 1, 'doing', { blk: 'Pas de réponse de l\'éditeur depuis lundi' }), K('K6', 'Étiqueter les tables', 'hugo', 1), K('K7', 'Écrire le plan du guide', 'me', 1), K('K8', 'Vider le placard', 'hugo', 1, 'done', { pr: 1 }) ], hist: [] });

// ===================================================================== carnet de produit et sprint
X.VAL = ['Indispensable', 'Utile', 'Confort'];
X.STORY = { // histoires de départ : [texte, points, valeur attendue]
  U1: ['En tant que formateur, je veux voir les créneaux libres, afin de choisir une date', 3, 'Indispensable'],
  U2: ['En tant que formateur, je veux réserver un créneau, afin d\'éviter les doublons', 2, 'Indispensable'],
  U3: ['En tant que formateur, je veux recevoir une confirmation par courriel, afin d\'en garder une trace', 1, 'Utile'],
  U5: ['En tant que responsable, je veux exporter la liste dans un tableur, afin de faire mes statistiques', 2, 'Confort'],
  U6: ['En tant que formateur, je veux choisir la couleur du calendrier, afin de m\'y retrouver', 3, 'Confort'],
};
X.CAP = 8;
X.GOALS = ['Samir peut voir les créneaux libres et réserver la salle', 'Terminer le plus de points possible', 'Avoir un beau calendrier en couleurs'];
X.RETRO = ['Travailler plus tard le soir pour finir davantage', 'Demander les accès à la base avant le début du prochain sprint', 'Prendre plus d\'histoires pour être sûr d\'être occupé'];
X.UNBLOCK = [['attendre', 'Laisser la carte, cela finira par se régler'], ['compte', 'Demander à Quentin son mot de passe administrateur'], ['demande', 'Signaler le blocage et demander à Quentin un accès pour la page']];
X.UNBLOCK_EQ = [['attendre', 'Attendre encore quelques jours'], ['autre', 'Commencer une autre carte en attendant'], ['demande', 'Appeler l\'éditeur et noter sa réponse sur la carte']];
X.storyOf = (L, id) => L.ag.st.find(s => s.id === id);
X.storyText = s => X.STORY[s.id] ? X.STORY[s.id][0] : `En tant que ${s.qui}, je veux ${s.quoi}, afin ${/^[aeiouyéèêh]/i.test(s.but) ? 'd\'' : 'de '}${s.but}`;
X.selPts = L => L.ag.sel.reduce((a, id) => a + (X.storyOf(L, id) || { pts: 0 }).pts, 0);
X.valOk = L => L.ag.st.every(s => X.STORY[s.id] ? s.val === X.STORY[s.id][2] : !!s.val);
X.orderOk = L => X.valOk(L) && L.ag.st.every((s, i, a) => !i || X.VAL.indexOf(a[i - 1].val) <= X.VAL.indexOf(s.val));
X.ownStory = L => L.ag.st.find(s => !X.STORY[s.id] && words(s.qui) >= 1 && words(s.quoi) >= 2 && words(s.but) >= 2);
X.sprintLeft = L => { const B = L.boards.sp; return B ? B.cards.filter(k => k.col !== 'done').reduce((a, k) => a + k.pts, 0) : 0; };

// ===================================================================== suivi : écarts
X.est = t => t.spent != null && t.raf != null ? t.spent + t.raf : null;       // estimation à la fin = passé + reste à faire
X.gap = t => X.est(t) == null ? null : Math.round((X.est(t) - (+t.d || 0)) * 10) / 10;
X.pct = t => t.st === 'done' ? 100 : X.est(t) ? Math.round(100 * t.spent / X.est(t)) : 0;
X.REAL = { 102: [4, 0], 202: [11, 2], 211: [2, 1], 301: [0.5, 0] };
X.CAUSES = ['Le fournisseur a livré plus tard que son délai habituel', 'Des travaux imprévus sur de vieilles prises', 'Une information demandée trop tard', 'Un script a remplacé un travail manuel', 'La tâche a été oubliée'];
X.CAUSEOK = { 102: 1, 202: 0, 211: 2, 301: 3 };
X.DECI = [ // [id, texte, ce qui se passe]
  ['tests', 'Supprimer les deux jours de tests', 'Karim refuse : « Une salle non testée le 14 juin, c\'est douze saisonniers qui attendent. »'],
  ['date', 'Décaler la première session d\'une semaine', 'Amandine refuse : la date est imprimée sur les contrats des saisonniers.'],
  ['renfort', 'Affecter Léa en renfort sur l\'installation des 12 postes', ''],
  ['rien', 'Attendre et espérer rattraper en route', 'Karim refuse : « Espérer n\'est pas une action. Qui fait quoi, et quand ? »'],
];
X.trackOk = L => Object.keys(X.REAL).every(id => { const t = X.wp(L, id); return t && t.spent === X.REAL[id][0] && t.raf === X.REAL[id][1]; });

// ===================================================================== budget
X.BUD = [['B1', '12 PC reconditionnés, garantis 2 ans', 6240], ['B2', 'Switch 24 ports administrable', 640], ['B3', 'Câblage par Ondalis', 2900], ['B4', 'Écran mural et support', 1150], ['B5', 'Licences et petit matériel', 870], ['B6', 'Réserve pour imprévus', 1200]];
X.FACT = { B1: 6240, B2: 655, B3: 3280, B4: 1090, B5: 912 };
X.budget = L => { const l = X.BUD.map(([id, t, p]) => ({ id, t, p, r: L.bud[id] == null ? null : L.bud[id], res: id === 'B6' })); const prev = l.reduce((a, x) => a + x.p, 0); const hors = l.filter(x => !x.res); const est = hors.reduce((a, x) => a + (x.r == null ? x.p : x.r), 0); const base = hors.reduce((a, x) => a + x.p, 0); return { l, prev, est, base, gap: est - base, left: 1200 - (est - base), max: 14000 }; };

// ===================================================================== compte rendu : relecture automatique
X.JARGON = ['vlan', 'switch', 'commutateur', 'dhcp', 'dns', 'raf', 'reste a faire', 'chemin critique', 'ssd', 'gbit', 'rj45', 'active directory', 'gpo', 'backlog', 'sprint', 'kanban', 'recette', 'mbr', 'ip '];
X.TECHOK = ['karim', 'lea'];
X.crChecks = c => {
  const all = norm([c.faits, c.ecarts, c.decisions].join(' ')); const n = words(c.faits) + words(c.ecarts) + words(c.decisions);
  const jar = X.TECHOK.includes(c.to) ? [] : X.JARGON.filter(j => (' ' + all + ' ').includes(' ' + j) );
  const act = (c.acts || []).filter(a => words(a.quoi) >= 2 && a.qui && DT.ok(a.quand));
  return [
    ['to', !!c.to, 'Un destinataire est choisi', 'Pour qui écris-tu ? Choisis un destinataire.'],
    ['len', n >= 40 && n <= 130, `Longueur correcte (${n} mots)`, n < 40 ? `${n} mots : il manque des informations (40 au moins).` : `${n} mots : trop long, personne ne lira jusqu'au bout (130 au plus).`],
    ['fait', words(c.faits) >= 8 && /\d/.test(c.faits || ''), 'Les faits sont chiffrés', 'Les faits : ajoute au moins un chiffre (combien de postes, combien de prises…).'],
    ['cause', words(c.ecarts) >= 6 && /(car |parce qu|en raison|a cause|suite a|provient|vient d|explique|puisque|due? a)/.test(norm(c.ecarts) + ' '), 'Les écarts sont expliqués', 'Les écarts : dis ce qui diffère du prévu, et pourquoi (« car… », « parce que… », « en raison de… »).'],
    ['date', /\b\d{1,2}(er)? (mai|juin)\b/.test(all), 'Une date précise figure dans le texte', 'Aucune date précise. « Bientôt » n\'aide personne à s\'organiser.'],
    ['mots', !!c.to && !jar.length, 'Le vocabulaire convient au destinataire', !c.to ? 'Choisis d\'abord le destinataire : le vocabulaire en dépend.' : `Mots à remplacer pour ${X.who(c.to)} : ${jar.map(j => j.trim()).join(', ')}.`],
    ['ton', !/(la faute|incompetent|nul |comme d'habitude|n'importe quoi|incapable)/.test(all + ' '), 'Le ton reste factuel', 'Une phrase accuse quelqu\'un. Décris la cause, pas le coupable.'],
    ['act', act.length >= 1 && act.length === (c.acts || []).length, 'Chaque action dit quoi, qui et quand', 'Actions : au moins une, et pour chacune quoi, qui et quand.'],
  ].map(([k, ok, y, no]) => ({ k, ok, t: ok ? y : no }));
};
X.crOk = c => X.crChecks(c).every(x => x.ok);

// ===================================================================== recette : le livrable répond-il à son critère ?
X.VERD = { ok: 'Conforme', res: 'Accepté avec réserve', ko: 'Non conforme' };
// verdict attendu avant et après correction
X.livState = (L, id) => { const f = L.rec.fix[id]; const fixed = !!(f && f.done); if (id === 'L2') return fixed ? ['ok', 'Les 12 postes démarrent en moins de 1 min 20 : le disque du poste 07 a été remplacé.'] : ['res', '11 postes en moins de 1 min 20, le poste 07 en 4 min 10. Logiciel en mode démonstration sur les 12.']; if (id === 'L3') return fixed ? ['ok', 'Les 12 comptes ne voient plus que le dossier « Formation ».'] : ['ko', '12 comptes ouvrent une session, mais forma05 ouvre aussi le dossier « RH-Paie ».']; if (id === 'L1') return ['ok', '14 prises mesurées, 14 à 1 Gbit/s.']; return ['ok', 'Samir, seul avec la feuille, a démarré la salle en 6 minutes.']; };
X.FIX = { L2: ['Remplacer le disque du poste 07', 'Rappeler aux saisonniers d\'être patients', 'Retirer le critère des deux minutes'], L3: ['Demander au saisonnier de ne pas ouvrir ce dossier', 'Retirer forma05 du groupe qui ouvre « RH-Paie », puis tester', 'Masquer l\'icône du dossier sur le bureau'] };
X.FIXOK = { L2: 0, L3: 1 };
X.recOk = L => X.LIV.every(([id]) => { const v = L.rec.v[id], s = X.livState(L, id)[0]; return (v === s && (v === 'ok' || (v === 'res' && X.fixPlanned(L, id)))) || (v === 'res' && s === 'ok' && X.fixPlanned(L, id)); });
X.fixPlanned = (L, id) => { const f = L.rec.fix[id]; return !!f && f.a === X.FIXOK[id] && !!f.who && DT.ok(f.due) && f.due < X.SESSION; };

// ===================================================================== dossier de projet : pièces et versions
X.PIECES = [ // [id, pièce, versions proposées, bon index]
  ['fiche', 'Fiche de projet', ['Fiche de projet, brouillon du 12 avril', 'Fiche de projet, validée par Karim le 14 avril'], 1],
  ['plan', 'Planning', ['Planning de référence et planning réel, au 9 juin', 'Planning importé du tableur, 19 avril'], 0],
  ['risk', 'Registre des risques', ['Registre des risques, à jour', 'Notes manuscrites sur les risques'], 0],
  ['cr', 'Comptes rendus', ['Conversation de l\'équipe, copie d\'écran', 'Comptes rendus envoyés, datés'], 1],
  ['pv', 'Procès-verbal de recette', ['Procès-verbal signé par Amandine', 'Cahier de tests de Léa, sans signature'], 0],
  ['guide', 'Guide du formateur', ['Guide, première version', 'Guide corrigé après l\'essai de Samir'], 1],
];
X.dossOk = L => X.PIECES.every(([id, , , a]) => L.doss[id] === a);

// ===================================================================== traces pour le portfolio
X.traceIssues = tr => { tr = tr || {}; const out = []; if (words(tr.f) < 6) out.push('« Ce que j\'ai fait » : écris une vraie phrase (6 mots au moins).'); else if (!/(^|[ (])(j'|je )/.test(norm(tr.f) + ' ')) out.push('« Ce que j\'ai fait » : parle de toi, avec « je ». Le jury veut ta contribution, pas celle de l\'équipe.'); if (words(tr.p) < 5) out.push('« Pourquoi » : donne la raison (5 mots au moins).'); if (words(tr.v) < 5) out.push('« Comment je l\'ai vérifié » : donne la preuve (5 mots au moins).'); return out; };
X.traceOk = (L, n) => !X.traceIssues(L.tr[n]).length;

// ===================================================================== opérations
const log = (L, t) => { L.log.unshift({ d: L.day, t }); if (L.log.length > 120) L.log.length = 120; };
const lib = t => `#${t.id} « ${t.t} »`;
const needWp = (L, id) => X.wp(L, id) || err('Ce lot de travaux n\'existe plus.');
const A = X.A = {
  'ui.set': (L, { k, v }) => { L.ui[k] = v; },
  // ---- documents et analyse
  'doc.read': (L, { id }) => { L.an.read[id] = 1; },
  'an.set': (L, { id, c }) => { if (!X.PHR[id]) err('Phrase inconnue.'); if (!c || L.an.c[id] === c) delete L.an.c[id]; else { L.an.c[id] = c; log(L, `Phrase classée « ${X.CATS[c]} » : ${X.phraseText(id)}`); } },
  'an.ask': (L, { s, q }) => { const Q = X.QUEST[s]; if (!Q) err('Choisis d\'abord la phrase à éclaircir.'); if (q == null || !Q.o[q]) err('Choisis une question.'); if (L.an.rep.some(r => r.s === s && r.q === +q)) err('Tu as déjà posé cette question. Lis la réponse dans les documents.'); L.an.rep.push({ s, q: +q }); log(L, `Question envoyée à ${X.who(Q.to)}.`); },
  // ---- fiche de projet
  'fi.obj': (L, { k, v }) => { L.fiche.obj[k] = v; dirtyFiche(L); },
  'fi.scope': (L, { id, v }) => { L.fiche.scope[id] = v; dirtyFiche(L); },
  'fi.crit': (L, { id, v }) => { L.fiche.crit[id] = v === '' || v == null ? null : +v; dirtyFiche(L); },
  'fi.cons': (L, { k, v }) => { L.fiche.cons[k] = v; dirtyFiche(L); },
  'fi.role': (L, { id, v }) => { L.fiche.roles[id] = v; dirtyFiche(L); },
  'fi.submit': L => { const is = X.ficheIssues(L); L.fiche.back = is.slice(0, 4).map(x => x.t); if (is.length) { log(L, `Fiche de projet renvoyée par Karim (${is.length} remarque${is.length > 1 ? 's' : ''}).`); L.fiche.state = 'back'; return { ok: false }; } L.fiche.state = 'ok'; log(L, 'Fiche de projet validée par Karim.'); return { ok: true }; },
  // ---- lots de travaux
  'wp.add': (L, { p, t, d, who, liv }) => {
    const par = needWp(L, p); t = String(t || '').trim(); if (words(t) < 2) err('Le sujet doit décrire une action, par exemple « Rédiger le guide ».');
    if (par.type === 'jalon' || par.type === 'attente') err('On ne découpe ni un jalon ni une attente.');
    const n = d === '' || d == null ? null : parse(d); if (d !== '' && d != null && (n == null || n <= 0 || n > 60)) err('Travail : indique un nombre de jours, par exemple 2 ou 0,5.');
    const base = par.type === 'lot' ? par.id : Math.floor(par.id / 100) * 100; let id = base + (par.type === 'lot' ? 5 : 11); while (X.wp(L, id)) id++;
    const x = T(id, par.id, t, n, who || '', liv || par.liv || ''); L.wp.push(x); if (par.type !== 'lot') { par.type = 'lot'; par.d = null; par.who = ''; }
    log(L, `${lib(x)} créé sous ${lib(par)}.`); return id;
  },
  'wp.set': (L, { id, k, v }) => {
    const t = needWp(L, id);
    if (k === 't') { v = String(v || '').trim(); if (!v) err('Le sujet ne peut pas être vide.'); t.t = v; }
    else if (k === 'd') { if (v === '' || v == null) t.d = null; else { const n = parse(v); if (n == null || n <= 0 || n > 60) err('Travail : indique un nombre de jours, par exemple 2 ou 0,5.'); t.d = n; } }
    else if (k === 'who' || k === 'liv') t[k] = v || '';
    else if (k === 'nb') { if (v && !DT.ok(v)) err('Date incomplète.'); t.nb = v || ''; }
    else err('Champ inconnu.');
    log(L, `${lib(t)} modifié.`);
  },
  'wp.del': (L, { id }) => { const t = needWp(L, id); if (X.kids(L, t.id).length) err('Ce lot contient encore des tâches : supprime ou déplace d\'abord ses enfants.'); L.wp = L.wp.filter(x => x.id !== t.id); L.wp.forEach(x => { x.deps = x.deps.filter(d => d !== t.id); }); log(L, `${lib(t)} supprimé.`); },
  'wp.dep': (L, { id, dep }) => { const t = needWp(L, id), q = needWp(L, dep); if (t.id === q.id) err('Une tâche ne peut pas se précéder elle-même.'); if (t.deps.includes(q.id)) err('Ce lien existe déjà.'); if (X.reaches(L, q.id, t.id)) err(`Impossible : ${lib(q)} attend déjà ${lib(t)}. Les deux tâches s'attendraient l'une l'autre pour toujours.`); t.deps.push(q.id); log(L, `Lien ajouté : ${lib(t)} suit ${lib(q)}.`); },
  'wp.undep': (L, { id, dep }) => { const t = needWp(L, id); t.deps = t.deps.filter(d => d !== +dep); log(L, `Lien retiré : ${lib(t)} n'attend plus #${dep}.`); },
  'cal.off': (L, { d, on }) => { if (on) L.cal.off[d] = 1; else delete L.cal.off[d]; log(L, `${DT.long(d)} : ${on ? 'non travaillé' : 'travaillé'}.`); },
  'base.save': L => { const p = X.plan(L); if (p.cycle) err('Le planning ne se calcule pas : corrige d\'abord les liens.'); L.base = { d: L.day, r: Object.fromEntries(Object.entries(p.r).map(([k, v]) => [k, { start: v.start, end: v.end }])), ready: X.ready(L, p) }; log(L, `Planning de référence enregistré (salle prête le ${DT.court(L.base.ready)}).`); },
  // ---- risques
  'rk.set': (L, { id, k, v }) => { const r = L.risks.find(x => x.id === id) || err('Risque introuvable.'); if (k === 'p' || k === 'i') r[k] = +v || 0; else if (k === 'act') r.act = v === '' ? null : +v; else r[k] = v; if (k === 'rep' && v === 'Accepter') { r.act = null; } },
  'rk.add': (L, { si, alors, p, i, rep, actT, own }) => { if (words(si) < 3) err('Décris la cause : « Si … » (3 mots au moins).'); if (words(alors) < 3) err('Décris la conséquence : « alors … » (3 mots au moins).'); if (!+p || !+i) err('Donne une probabilité et un impact.'); const id = 'R' + (L.risks.length + 1); L.risks.push({ id, si: si.trim(), alors: alors.trim(), p: +p, i: +i, rep: rep || '', act: null, actT: (actT || '').trim(), own: own || '' }); log(L, `Risque ${id} ajouté au registre.`); return id; },
  'rk.task': (L, { id }) => { const r = L.risks.find(x => x.id === id) || err('Risque introuvable.'); const a = X.riskAct(r); if (!a) err('Choisis d\'abord une parade.'); if (!r.own) err('Choisis d\'abord qui s\'en charge.'); if (r.wp) err('Cette parade est déjà une tâche du projet.'); const lot = id === 'R2' ? 100 : 200; let n = lot + 50; while (X.wp(L, n)) n++; L.wp.push(T(n, lot, a, 0.5, r.own, lot === 100 ? 'L1' : 'L2', { risk: id })); r.wp = n; log(L, `Parade de ${id} transformée en tâche #${n}.`); return n; },
  // ---- tableaux
  'kb.move': (L, { b, id, col }) => {
    const B = X.board(L, b), k = B.cards.find(x => x.id === id) || err('Carte introuvable.'), c = B.cols.find(x => x.id === col) || err('Colonne introuvable.'); if (k.col === col) return;
    if (b === 'sp' && L.ag.state !== 'run') err('Le sprint n\'est pas en cours : les cartes ne bougent plus.');
    if (c.lim && X.inCol(B, col).length >= c.lim) err(`La colonne « ${c.t} » a atteint sa limite (${c.lim}). Termine une carte avant d'en commencer une autre.`);
    if (col === 'doing' && !k.who) err('Personne ne s\'occupe de cette carte. Choisis d\'abord quelqu\'un.');
    if (col !== 'todo' && col !== 'doing' && k.pr < k.e) err(`« ${k.t} » n'est pas finie : il reste du travail.`);
    if (col === 'done' && B.cols.some(x => x.id === 'check') && !k.chk) err('Personne n\'a encore vérifié cette carte. Passe par la colonne « À vérifier ».');
    k.col = col; log(L, `Carte « ${k.t} » : ${c.t}.`);
  },
  'kb.who': (L, { b, id, who }) => { const k = X.board(L, b).cards.find(x => x.id === id); k.who = who || ''; },
  'kb.lim': (L, { b, col, lim }) => { const c = X.board(L, b).cols.find(x => x.id === col) || err('Colonne introuvable.'); const n = Math.max(0, Math.min(20, Math.floor(+lim || 0))); c.lim = n; log(L, `Limite de « ${c.t} » : ${n || 'aucune'}.`); },
  'kb.addcol': (L, { b, t }) => { const B = X.board(L, b); t = String(t || '').trim(); if (t.length < 3) err('Donne un nom à la colonne.'); if (B.cols.some(c => norm(c.t) === norm(t))) err('Cette colonne existe déjà.'); const isC = /verif|test|valid|relec|controle/.test(norm(t)); if (isC && B.cols.some(c => c.id === 'check')) err('Une colonne de vérification existe déjà.'); const id = isC ? 'check' : 'c' + (B.cols.length + 1); B.cols.splice(B.cols.length - 1, 0, { id, t, lim: 0 }); log(L, `Colonne « ${t} » ajoutée au tableau « ${B.t} ».`); },
  'kb.delcol': (L, { b, col }) => { const B = X.board(L, b); if (['todo', 'doing', 'done'].includes(col)) err('Les colonnes À faire, En cours et Terminé sont la base du tableau.'); if (X.inCol(B, col).length) err('Déplace d\'abord les cartes de cette colonne.'); B.cols = B.cols.filter(c => c.id !== col); },
  'kb.check': (L, { b, id, by }) => { const k = X.board(L, b).cards.find(x => x.id === id); if (k.col !== 'check') err('Place d\'abord la carte dans « À vérifier ».'); if (!by) err('Choisis qui vérifie.'); if (by === k.who) err('On ne vérifie pas son propre travail : on relit ce que l\'on croit avoir fait. Choisis quelqu\'un d\'autre.'); k.chk = by; log(L, `Carte « ${k.t} » vérifiée par ${X.who(by)}.`); },
  'kb.unblock': (L, { b, id, how }) => { const k = X.board(L, b).cards.find(x => x.id === id); if (!k.blk) err('Cette carte n\'est pas bloquée.'); if (how === 'attendre') err('Rien ne change. Un blocage que personne ne signale dure aussi longtemps que le silence.'); if (how === 'autre') err('La carte reste bloquée, et tu en as une de plus en cours. Un blocage se traite, il ne se contourne pas.'); if (how === 'compte') err('Quentin refuse : un mot de passe ne se prête pas. Il propose de créer un accès limité à la page.'); if (how !== 'demande') err('Choisis comment lever le blocage.'); k.blk = ''; k.unb = 1; log(L, `Blocage levé sur « ${k.t} ».`); },
  'kb.next': (L, { b }) => {
    const B = X.board(L, b); if (b === 'sp') { if (L.ag.state !== 'run') err('Le sprint n\'est pas en cours.'); if (B.day >= 5) err('Vendredi soir : le sprint est fini. Passe à la revue.'); }
    const act = B.cards.filter(k => k.col === 'doing' && k.who && !k.blk && k.pr < k.e); const by = {}; B.cards.filter(k => k.col === 'doing' && k.who && k.pr < k.e).forEach(k => { by[k.who] = (by[k.who] || 0) + 1; });
    const over = Object.keys(by).filter(w => by[w] > 1);
    act.forEach(k => { k.pr = Math.min(k.e, Math.round((k.pr + X.SPEED(by[k.who])) * 100) / 100); if (k.e - k.pr < 0.05) k.pr = k.e; });
    B.day++; B.max = Math.max(B.max || 0, ...Object.values(by).concat(0));
    if (b === 'sp') { const u = B.cards.find(k => k.id === 'U1'); if (u && u.col === 'doing' && u.pr > 0 && !u.unb && !u.blk && u.pr < u.e) u.blk = 'Accès refusé à la base de données de l\'intranet'; L.day = DT.add('2027-05-10', Math.min(4, B.day)); B.hist.push(X.sprintLeft(L)); }
    log(L, `Tableau « ${B.t} » : fin du jour ${B.day}.`); return { over, idle: !act.length };
  },
  // ---- carnet de produit, sprint
  'ag.val': (L, { id, v }) => { X.storyOf(L, id).val = v; },
  'ag.move': (L, { id, dir }) => { const a = L.ag.st, i = a.findIndex(s => s.id === id), j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; },
  'ag.add': (L, { qui, quoi, but, pts }) => { if (words(qui) < 1) err('En tant que… : qui a ce besoin ?'); if (words(quoi) < 2) err('Je veux… : que doit-on pouvoir faire ?'); if (words(but) < 2) err('Afin de… : à quoi cela sert-il ?'); if (![1, 2, 3, 5, 8].includes(+pts)) err('Choisis une estimation en points.'); const id = 'U' + (L.ag.nx++); L.ag.st.push({ id, qui: qui.trim(), quoi: quoi.trim(), but: but.trim(), pts: +pts, val: '' }); log(L, 'Histoire ajoutée au carnet de produit.'); return id; },
  'ag.sel': (L, { id }) => { if (L.ag.state !== 'prep') err('Le sprint a commencé : son contenu ne change plus.'); const i = L.ag.sel.indexOf(id); if (i >= 0) L.ag.sel.splice(i, 1); else L.ag.sel.push(id); },
  'ag.goal': (L, { v }) => { if (L.ag.state !== 'prep') err('Le sprint a commencé : son objectif ne change plus.'); L.ag.goal = v === '' ? null : +v; },
  'ag.start': L => { const g = L.ag; if (g.state !== 'prep') err('Le sprint est déjà lancé.'); if (!g.sel.length) err('Aucune histoire choisie pour ce sprint.'); if (g.goal == null) err('Choisis l\'objectif du sprint : la phrase qui dit à quoi sert cette semaine.'); const p = X.selPts(L); if (p > X.CAP) err(`${p} points choisis pour une capacité de ${X.CAP}. L'équipe n'y arrivera pas : retire l'histoire la moins utile.`); L.boards.sp.cards = g.st.filter(s => g.sel.includes(s.id)).map(s => K(s.id, X.storyText(s), '', s.pts)); L.boards.sp.hist = [p]; g.pts = p; g.state = 'run'; log(L, `Sprint lancé : ${p} points, « ${X.GOALS[g.goal]} ».`); },
  'ag.close': (L, { fb, retro }) => { const g = L.ag, B = L.boards.sp; if (g.state !== 'run') err('Aucun sprint en cours.'); const left = B.cards.filter(k => k.col !== 'done'); if (left.length && B.day < 5) err('Il reste des jours et des cartes : le sprint dure jusqu\'à vendredi.'); if (words(fb) < 4) err('Revue : note ce que Samir a dit en essayant la page (4 mots au moins).'); if (retro === '' || retro == null) err('Rétrospective : choisis une amélioration.'); g.fb = fb; g.retro = +retro; g.state = 'closed'; g.donePts = B.cards.filter(k => k.col === 'done').reduce((a, k) => a + k.pts, 0); log(L, `Sprint clos : ${g.donePts} points terminés sur ${g.pts}.`); },
  // ---- suivi
  'tk.set': (L, { id, k, v }) => { const t = needWp(L, id); const n = v === '' || v == null ? null : parse(v); if (v !== '' && v != null && n == null) err('Indique un nombre de jours, par exemple 2 ou 0,5.'); t[k] = n; t.st = t.spent != null && t.raf === 0 ? 'done' : t.spent ? 'run' : 'new'; log(L, `${lib(t)} : passé ${t.spent == null ? '—' : num(t.spent)} j, reste ${t.raf == null ? '—' : num(t.raf)} j.`); },
  'tk.cause': (L, { id, v }) => { L.ec[id] = v === '' ? null : +v; },
  'tk.crit': (L, { id }) => { L.ec.key = +id || null; },
  'tk.decide': (L, { o, by }) => { const d = X.DECI.find(x => x[0] === o) || err('Choisis une proposition.'); if (!by) err('Qui prend la décision ?'); if (by !== 'karim') err('Ce n\'est pas à cette personne de trancher. Relis les rôles de la fiche de projet : qui arbitre ?'); if (d[2]) { L.dec = { o, no: d[2] }; log(L, `Proposition refusée : ${d[1]}.`); return { ok: false, t: d[2] }; } needWp(L, 212).help = 'lea'; L.dec = { o, by, ok: true, d: L.day }; log(L, 'Décision de Karim : Léa en renfort sur l\'installation des postes.'); return { ok: true }; },
  'bd.set': (L, { id, v }) => { if (v === '' || v == null) { L.bud[id] = null; return; } const n = parse(v); if (n == null) err('Indique un montant en euros, par exemple 655.'); L.bud[id] = n; log(L, `Budget : ${X.BUD.find(b => b[0] === id)[1]}, ${eur(n)}.`); },
  // ---- compte rendu
  'cr.set': (L, { k, v }) => { if (L.cr.sent) err('Ce compte rendu est parti. Un message envoyé ne se modifie plus.'); L.cr[k] = v; },
  'cr.addact': L => { L.cr.acts.push({ quoi: '', qui: '', quand: '' }); },
  'cr.act': (L, { i, k, v }) => { L.cr.acts[i][k] = v; },
  'cr.delact': (L, { i }) => { L.cr.acts.splice(i, 1); },
  'cr.send': L => { const bad = X.crChecks(L.cr).filter(x => !x.ok); if (bad.length) err(bad[0].t); L.cr.sent = L.day; log(L, `Compte rendu envoyé à ${X.who(L.cr.to)}.`); },
  // ---- recette, dossier, clôture
  'rc.v': (L, { id, v }) => { if (L.rec.pv) err('Le procès-verbal est signé.'); L.rec.v[id] = v; },
  'rc.fix': (L, { id, k, v }) => { const f = L.rec.fix[id] = L.rec.fix[id] || { a: null, who: '', due: '' }; f[k] = k === 'a' ? (v === '' ? null : +v) : v; f.done = false; },
  'rc.redo': (L, { id }) => { const f = L.rec.fix[id]; if (!f || f.a == null || !f.who || !f.due) err('Décris d\'abord la correction : quoi, qui et pour quand.'); if (f.a !== X.FIXOK[id]) err('Nouveau contrôle : rien n\'a changé. Cette action ne supprime pas la cause du défaut.'); if (f.due >= X.SESSION) err('Trop tard : la première session commence le lundi 14 juin.'); if (X.absent(f.who, f.due)) err(`${X.who(f.who)} est absent ce jour-là.`); f.done = true; if (f.due > L.day) L.day = f.due; log(L, `${X.livName(id)} : corrigé par ${X.who(f.who)}, nouveau contrôle réussi.`); },
  'rc.sign': (L, { by }) => { if (!by) err('Qui signe le procès-verbal ?'); if (by !== 'amandine') err('Celui qui réalise ne valide pas son propre travail. Relis la fiche de projet : qui a demandé la salle ?'); if (X.LIV.some(([id]) => L.rec.v[id] === 'ko')) err('Amandine refuse de signer : un livrable est non conforme.'); if (!X.recOk(L)) err('Amandine hésite : un verdict ne correspond pas aux mesures, ou une réserve n\'a pas d\'action datée.'); L.rec.pv = { by, d: L.day }; log(L, 'Procès-verbal de recette signé par Amandine.'); },
  'ds.set': (L, { id, v }) => { L.doss[id] = v === '' ? null : +v; },
  'bl.set': (L, { k, v }) => { L.bil[k] = v; },
  'pj.close': L => { if (!L.rec.pv) err('Impossible de clore : le procès-verbal n\'est pas signé.'); if (!X.dossOk(L)) err('Le dossier de projet est incomplet, ou contient une mauvaise version.'); if (words(L.bil.plus) < 4 || words(L.bil.moins) < 4 || words(L.bil.next) < 4) err('Bilan : remplis les trois cases (4 mots au moins dans chacune).'); L.closed = L.day; log(L, 'Projet clos.'); },
  // ---- traces
  'tr.set': (L, { n, k, v }) => { L.tr[n] = L.tr[n] || {}; L.tr[n][k] = v; },
};
function dirtyFiche(L) { if (L.fiche.state === 'ok') { L.fiche.state = 'draft'; log(L, 'Fiche de projet modifiée : elle redevient un brouillon.'); } else if (L.fiche.state === 'back') L.fiche.state = 'draft'; }
X.act = (L, op, a = {}) => { const f = A[op]; if (!f) err('Action inconnue : ' + op); return f(L, a); };

// ===================================================================== avis de Léa : ce qu'elle remarquerait en regardant l'écran
X.advice = (L, page) => {
  if (page === 'analyse') { const w = X.anWrong(L); const out = w.map(id => L.an.c[id] ? `« ${X.phraseText(id)} » : ce n'est pas « ${X.CATS[L.an.c[id]]} ». ${id === 's5' || id === 's13' ? 'Sais-tu vraiment ce que la personne attend ?' : 'Demande-toi qui peut changer cette phrase : nous, ou personne ?'}` : `« ${X.phraseText(id)} » n'est pas classée.`); for (const s of ['s5', 's13']) if (!w.includes(s) && !X.anAsked(L, s)) out.push(`« ${X.phraseText(s)} » : il manque encore une réponse utile. Pose une question ouverte.`); return out; }
  if (page === 'fiche') return X.ficheIssues(L).map(x => x.t);
  if (page === 'lots') return X.wbsIssues(L).map(x => x.t);
  if (page === 'gantt') { const p = X.plan(L); const out = []; if (!X.calOk(L)) out.push('Le calendrier du projet ne correspond pas au tableau des absences : va dans Paramètres, Jours non travaillés.'); X.depIssues(L).forEach(x => out.push(x.t)); X.conflicts(L).forEach(x => out.push(x.t)); const r = X.ready(L, p); if (r && r > X.TARGET) out.push(`La salle est prête le ${DT.court(r)}, après le ${DT.court(X.TARGET)}.`); if (!out.length && !X.baseOk(L)) out.push('Le planning tient. Enregistre-le comme référence : c\'est à lui qu\'on comparera la réalité.'); return out; }
  if (page === 'risques') { const out = X.riskIssues(L).map(x => x.t); if (!L.risks.some(r => !X.RISK[r.id])) out.push('Cherche un risque que personne n\'a noté : que se passe-t-il si une personne manque ?'); return out; }
  if (page === 'recette') return X.LIV.filter(([id]) => L.rec.v[id] !== X.livState(L, id)[0]).map(([id, n]) => `« ${n} » : ${L.rec.v[id] ? 'relis la mesure et le critère, ton verdict ne va pas' : 'verdict à donner'}.`).concat(X.LIV.filter(([id]) => ['res', 'ko'].includes(X.livState(L, id)[0]) && !X.fixPlanned(L, id)).map(([id, n]) => `« ${n} » : une correction est à prévoir, avec un nom et une date.`));
  return [];
};

// ===================================================================== états de départ
function fresh() {
  return { v: 1, n: 1, day: '2027-04-12', ui: { route: 'home' }, log: [], an: { read: {}, c: {}, rep: [] },
    fiche: { obj: {}, scope: {}, crit: {}, cons: { date: '', budget: '', start: '' }, roles: {}, state: 'draft', back: [] },
    wp: X.draftWbs(), cal: { off: {} }, base: null, risks: Object.keys(X.RISK).map(id => ({ id, p: 0, i: 0, rep: '', act: null, own: '' })),
    boards: { eq: X.boardEq(), sp: { id: 'sp', t: 'Page de réservation', day: 0, hist: [], cards: [], cols: [{ id: 'todo', t: 'À faire', lim: 0 }, { id: 'doing', t: 'En cours', lim: 0 }, { id: 'done', t: 'Terminé', lim: 0 }] } },
    ag: { st: ['U6', 'U3', 'U5', 'U1', 'U2'].map(id => ({ id, pts: X.STORY[id][1], val: '' })), sel: [], goal: null, state: 'prep', nx: 7, fb: '', retro: null },
    ec: {}, dec: null, bud: {}, cr: { to: '', faits: '', ecarts: '', decisions: '', acts: [{ quoi: '', qui: '', quand: '' }], sent: '' },
    rec: { v: {}, fix: {}, pv: null }, doss: {}, bil: { plus: '', moins: '', next: '' }, tr: {}, closed: '' };
}
X.DAYS = { 1: '2027-04-12', 2: '2027-04-14', 3: '2027-04-19', 4: '2027-04-21', 5: '2027-04-26', 6: '2027-05-10', 7: '2027-05-21', 8: '2027-06-09' };
X.PHASE = { 1: 'Comprendre la demande', 2: 'Cadrer', 3: 'Découper', 4: 'Planifier', 5: 'Anticiper', 6: 'Réaliser', 7: 'Suivre', 8: 'Livrer et clore' };
// ce qui arrive entre deux missions, avant que l'apprenant reprenne la main
const ENTER = {
  4: L => { // liens recopiés d'un vieux tableur : deux sont faux, d'autres manquent
    const D = { 102: [202], 103: [102], 202: [201], 211: [101], 212: [211], 213: [212], 301: [213], 302: [301], 401: [103, 213], 402: [401], 404: [213], 403: [402, 404], 499: [403] };
    for (const id in D) X.wp(L, id).deps = D[id].slice(); X.wp(L, 212).who = 'me';
  },
  7: L => { for (const [id, s] of [[101, 1], [201, 2]]) { const t = X.wp(L, id); t.spent = s; t.raf = 0; t.st = 'done'; } L.wp.filter(t => t.risk).forEach(t => { t.spent = 0.5; t.raf = 0; t.st = 'done'; }); },
  8: L => { // la salle a été installée, testée et le formateur formé ; les comptes et un poste réservent une surprise
    for (const t of X.leaf(L)) if (t.type !== 'jalon' && t.st !== 'done') { const d = t.help && X.PAR[t.id] ? X.PAR[t.id] : t.spent != null && t.raf != null ? t.spent + t.raf : +t.d; t.spent = d; t.raf = 0; t.st = 'done'; } },
};
X.SOL = {}; // rempli par labs.js : X.SOL[n](L) résout la mission n (sert à enchaîner les missions)
X.createLab = spec => {
  const n = (spec && spec.n) || 1; const L = fresh();
  for (let k = 1; k <= n; k++) { L.n = k; L.day = X.DAYS[k]; if (ENTER[k]) ENTER[k](L); if (k < n) X.SOL[k](L); }
  if (n > 1) log(L, `Reprise du projet : ${X.PHASE[n].toLowerCase()}.`);
  L.ui = { route: (spec && spec.route) || 'home' }; return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || L.v !== 1) throw new Error('Sauvegarde illisible'); return L; };
X.api = { plan: X.plan, ready: X.ready, act: X.act };
})(typeof window !== 'undefined' ? window : globalThis);
