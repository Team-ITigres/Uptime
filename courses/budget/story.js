/* Uptime · Budget et achats — le cours. Règle d'or : aucune notion évaluée avant d'avoir été montrée ; try:true = pari sans pénalité.
   Les explorations montent la console « Pilotage IT Aurora » (id 'pilot') et vérifient l'état réel (route ou données). */
(function (G) {
'use strict';
G.COURSE = {
  termBanner: 'Pilotage IT Aurora — budget, achats, contrats et niveaux de service',
  ach: [
    ['budget-hors-taxes', 'Hors taxes, hors erreurs', 'Soumettre un budget 2027 propre : natures, comptes et montants HT exacts'],
    ['budget-dotations', 'Au jour près', 'Transmettre un plan d\'amortissement 2027 juste, sortie d\'actif comprise'],
    ['budget-tco', 'Coût complet', 'Présenter une étude TCO sur 5 ans qui compare enfin des choses comparables'],
    ['budget-echeancier', 'Rien ne se reconduit en douce', 'Traiter dix renouvellements avant leur date limite'],
    ['budget-grille', 'Grille propre', 'Mener une consultation de bout en bout, de l\'exigence à la lettre de réponse'],
    ['budget-signature', 'Relu avant signature', 'Ramener un contrat opérateur à des clauses équilibrées'],
    ['budget-credits', 'Minute par minute', 'Recalculer une disponibilité, réclamer le crédit dû et poser un OLA'],
    ['budget-boss', 'Atterrissage réussi', 'Ramener l\'exercice 2027 dans le budget voté et le défendre devant la direction'],
  ],
  missionAch: { 'budget-1': 'budget-hors-taxes', 'budget-2': 'budget-dotations', 'budget-3': 'budget-tco', 'budget-4': 'budget-echeancier', 'budget-5': 'budget-grille', 'budget-6': 'budget-signature', 'budget-7': 'budget-credits', 'budget-8': 'budget-boss' },
};
const say = (t, b) => ({ k: 'say', t, b });
const quiz = (q, o, a, e, x = {}) => ({ k: 'quiz', q, o, a, e, ...x });
const game = (g, t, b, opts = {}) => ({ k: 'game', g, t, b, opts });
const mission = (lab, t, b) => ({ k: 'mission', lab, t, b });
const recap = pts => ({ k: 'recap', pts });
const explore = (lab, t, b, goal, c) => ({ k: 'explore', lab, console: 'pilot', t, b, goal: { t: goal, c } });
const route = L => (L.ui && L.ui.route) || '';

G.CHAPTERS = [
// =================================================================== 0
{ id: 'c0', name: 'Prologue', title: 'Le tableur de Karim', mins: 9,
  pitch: 'Un budget refusé, un contrat reconduit par oubli, un SLA jamais réclamé : l\'argent de l\'informatique se perd dans les détails.',
  learn: ['Ce qu\'un responsable d\'infrastructure décide réellement avec l\'argent', 'Les six objets du cours : budget, amortissement, coût complet, achats, contrats, niveaux de service', 'Se repérer dans l\'outil Pilotage IT d\'Aurora'],
  scenes: [
  say('Lundi 14 décembre, 8 h 30', `<p>Karim pose une clé USB sur ton bureau. « Mon tableur du budget 2027. Claire veut la version propre pour le comité de vendredi. Je pars trois jours au salon, c'est toi qui le portes. »</p><p>Tu l'ouvres. Une colonne « Montant » où se mélangent des prix hors taxes et toutes taxes comprises. Des abonnements rangés en investissement. Des écrans à 165 € « immobilisés ». Une intégration comptée en prestation alors qu'elle fait partie du réseau qu'elle installe. Et, dans un onglet caché, une liste de contrats « à voir » dont trois se reconduisent tout seuls dans quinze jours.</p><p>Claire Dubois, la directrice administrative et financière, a prévenu : <b>elle refusera tout document qui mélange les natures ou les bases de montant</b>. Ce cours raconte cette semaine, puis les six mois qui suivent.</p>`),
  quiz(`À ton avis, pour une DAF, quelle erreur rend un budget informatique inutilisable ?`,
    [`Mélanger charges et investissements, et montants HT et TTC, dans une même colonne`, `Arrondir chaque ligne à la centaine d'euros la plus proche avant le comité`, `Classer les lignes par fournisseur au lieu de les regrouper par projet`],
    0,
    `Un budget sert à prévoir deux choses que la DAF pilote séparément : le <b>résultat</b> (les charges de l'année) et la <b>trésorerie</b> (les décaissements, dont les investissements). Mélanger OPEX et CAPEX fausse les deux. Mélanger HT et TTC gonfle certaines lignes de 20 % alors que la TVA est récupérée. L'arrondi est une convention de présentation, acceptable si elle est annoncée. Le classement par fournisseur est moins lisible pour un comité, mais il ne rend aucun chiffre faux.`,
    { try: true }),
  say('Ce que tu pilotes vraiment', `<p>Un responsable d'infrastructure ne fait pas la comptabilité, mais il produit les chiffres sur lesquels elle s'appuie, et il signe (ou fait signer) des engagements qui durent des années.</p><div class="idgrid"><div><b>Budget</b><span>Prévoir l'année : charges (OPEX, <i>operational expenditure</i>, dépenses de fonctionnement) et investissements (CAPEX, <i>capital expenditure</i>), hors taxes, ligne par ligne.</span></div><div><b>Amortissement</b><span>Étaler le coût d'un investissement sur sa durée d'utilisation, à partir de sa mise en service.</span></div><div><b>Coût complet</b><span>Comparer des options sur plusieurs années, temps humain et énergie compris : le TCO (<i>Total Cost of Ownership</i>, coût total de possession).</span></div><div><b>Achats</b><span>Consulter plusieurs fournisseurs, comparer avec une grille, négocier.</span></div><div><b>Contrats</b><span>Durée, reconduction, révision des prix, réversibilité, et le <b>préavis</b> : le délai, avant l'échéance, pour annoncer (dénoncer) qu'on ne renouvelle pas.</span></div><div><b>Niveaux de service</b><span>Le SLA (<i>Service Level Agreement</i>, engagement de niveau de service envers un client) et la GTR (garantie de temps de rétablissement : le délai maximal pour remettre le service en marche après une panne).</span></div></div>`),
  say('L\'outil Pilotage IT', `<p>Aurora vient de se doter d'un outil de pilotage budgétaire et achats. Il reprend la disposition habituelle de ce type de logiciel : un menu à gauche par grands domaines (<b>Budget</b>, <b>Décider</b>, <b>Achats</b>, <b>Service</b>), un tableau de bord avec les points à traiter, une recherche globale en haut, et un <b>Référentiel</b> qui rappelle les règles appliquées (plan comptable, seuil d'immobilisation, durées d'usage, limites des certificats) et un <b>Journal</b> qui garde la trace de chacune de tes actions.</p><div class="tip">Les pastilles rouges dans le menu comptent les anomalies ou les échéances dépassées. Elles se vident quand le problème est réellement corrigé, pas quand tu cliques dessus.</div>`),
  game('match', 'Un menu pour chaque tâche', 'Associe chaque menu de l\'outil à ce que tu y feras pendant le cours.', { pairs: [
    ['Budget 2027', 'Classer et chiffrer chaque ligne du budget de l\'année'],
    ['Immobilisations', 'Tenir la liste des biens durables d\'Aurora et leur usure année par année'],
    ['Coût complet (TCO)', 'Comparer plusieurs options sur cinq ans, tous coûts compris'],
    ['Renouvellements', 'Surveiller les échéances des contrats, licences et certificats'],
    ['Consultations', 'Mettre des fournisseurs en concurrence et comparer leurs offres'],
    ['Contrats', 'Relire et corriger un contrat avant de le signer'],
    ['Niveaux de service', 'Vérifier si un fournisseur a tenu ses engagements de disponibilité'],
    ['Suivi et reprévision', 'Comparer en cours d\'année ce qui est dépensé à ce qui était prévu'],
  ] }),
  explore('budget-1', 'Premier tour', `Repère le menu de gauche, puis ouvre le <b>Référentiel</b> (section Aide) : c'est la page qui rassemble les règles comptables et contractuelles utilisées partout dans l'outil.`, 'Ouvre la page Référentiel', L => route(L) === 'ref'),
  game('match', 'Le vocabulaire de la semaine', 'Associe chaque terme à sa définition.', { pairs: [
    ['OPEX', 'Charge de fonctionnement, consommée dans l\'exercice'],
    ['CAPEX', 'Investissement immobilisé, amorti sur plusieurs années'],
    ['TCO', 'Coût complet d\'une option sur toute sa durée de vie'],
    ['Préavis', 'Délai avant l\'échéance pour dénoncer un contrat'],
    ['SLA', 'Engagement de niveau de service envers un client'],
    ['GTR', 'Délai garanti pour rétablir le service après une panne'],
  ] }),
  recap(['Un budget IT se lit en deux natures (OPEX et CAPEX) et toujours hors taxes.', 'Les engagements contractuels (reconduction, préavis, SLA) coûtent plus cher que les erreurs de calcul quand on les oublie.', 'L\'outil Pilotage IT centralise budget, immobilisations, TCO, renouvellements, consultations, contrats et SLA.']) ],
  cards: [
    ['Que distingue une DAF dans un budget informatique ?', 'Les charges de l\'exercice (OPEX, qui pèsent sur le résultat) et les investissements (CAPEX, qui pèsent sur la trésorerie puis sont amortis).'],
    ['Pourquoi un budget d\'entreprise se tient-il hors taxes ?', 'Parce que la TVA payée aux fournisseurs est récupérable par l\'entreprise assujettie : elle n\'est pas un coût.'],
    ['Que signifie TCO ?', 'Total Cost of Ownership : le coût complet d\'une option sur toute sa durée (achat, licences, maintenance, énergie, temps humain, sortie).'],
    ['Qu\'est-ce qu\'une GTR ?', 'Une garantie de temps de rétablissement : délai maximal, contractuel, pour remettre le service en état après une panne.'],
    ['Qu\'est-ce qu\'un préavis de dénonciation ?', 'Le délai minimal, avant l\'échéance, pour notifier qu\'on ne reconduit pas un contrat.'],
  ] },

// =================================================================== 1
{ id: 'c1', name: 'Chapitre 1', title: 'Charges ou investissements', mins: 34,
  pitch: 'Avant de discuter d\'un montant, il faut savoir où il va : dans les charges de l\'année ou dans le patrimoine de l\'entreprise.',
  learn: ['Distinguer une charge (OPEX) d\'une immobilisation (CAPEX)', 'Convertir un montant TTC en HT et savoir pourquoi', 'Choisir le bon compte du plan comptable général', 'Appliquer le seuil de 500 € HT et la règle des frais accessoires'],
  scenes: [
  say('Construire un budget', `<p>Comment Karim a-t-il rempli son tableur ? Pour ce qui revient chaque année (licences, maintenance, liaisons), il a repris les montants 2026 et les a ajustés des changements connus : c'est la <b>reconduction</b>. Pour les projets 2027 (PC, hôtes, cœur de réseau), il est parti d'un devis : quantité × prix unitaire.</p><p>L'autre méthode est le <b>budget base zéro</b> : on repart de rien, et chaque ligne doit prouver qu'elle répond à un besoin. Plus long, mais c'est elle qui débusque l'abonnement que plus personne n'utilise.</p>`),
  game('pick', 'Reconduire ou repartir de zéro ?', 'Pour chaque ligne, choisis comment la construire.', { rounds: [
    { p: 'Le loyer des deux copieurs : 310 € HT par mois, contrat en cours, aucun changement prévu.', o: ['Reconduction : le montant 2026, ajusté des changements connus', 'Base zéro : justifier la ligne depuis le besoin', 'Devis : quantité × prix unitaire d\'une nouvelle offre'], a: 0, w: 'Une dépense stable et contractuelle se reconduit : 310 × 12 = 3 720 € HT, sans réinventer la ligne.' },
    { p: 'Claire demande de revoir toutes les lignes logicielles : Aurora paie peut-être des outils que plus personne n\'utilise.', o: ['Reconduction : le montant 2026, ajusté des changements connus', 'Base zéro : justifier la ligne depuis le besoin', 'Devis : quantité × prix unitaire d\'une nouvelle offre'], a: 1, w: 'La base zéro oblige chaque abonnement à prouver qu\'il sert encore : c\'est ainsi qu\'on trouve des licences dormantes.' },
    { p: 'Le renouvellement des 120 PC portables : la ligne n\'existait pas en 2026.', o: ['Reconduction : le montant 2026, ajusté des changements connus', 'Base zéro : justifier la ligne depuis le besoin', 'Devis : quantité × prix unitaire d\'une nouvelle offre'], a: 2, w: 'Rien à reconduire : un projet nouveau se chiffre sur devis, 120 × 1 050 € HT = 126 000 € HT.' },
  ] }),
  say('Deux natures de dépense', `<div class="duo"><div><h4>OPEX : charge</h4><p>Ce que l'entreprise <b>consomme</b> dans l'exercice : abonnements, licences en souscription, maintenance, télécoms, énergie, prestations, petit matériel. Toute la somme pèse sur le résultat de l'année.</p></div><div><h4>CAPEX : immobilisation</h4><p>Ce que l'entreprise <b>possède</b> et utilisera plusieurs années : serveurs, PC, commutateurs, logiciel acquis en licence perpétuelle. La somme sort de la trésorerie à l'achat, mais elle ne pèse sur le résultat que par tranches : les <b>amortissements</b>.</p></div></div><p>La règle la plus utile de la semaine : <b>un abonnement se consomme</b>. Qu'il coûte 15 € ou 18 000 € par an, il est payé pour une période d'utilisation, et rien ne reste à l'entreprise quand il s'arrête. C'est une charge, jamais une immobilisation.</p>`),
  quiz(`Le tableur range l'abonnement annuel VMware (96 cœurs, 18 240 € HT) en investissement. Que fais-tu ?`,
    [`Tu le laisses en investissement : à ce montant, une dépense logicielle s'immobilise`, `Tu le passes en charge (OPEX) : un abonnement se consomme sur sa période, quel que soit son montant`, `Tu le répartis : la moitié en investissement pour le logiciel, la moitié en charge pour le support`],
    1,
    `Broadcom ne vend plus que des <b>souscriptions</b> : à l'échéance, tu ne possèdes rien. C'est donc une charge de l'exercice, même à 18 240 € : le montant ne change jamais la nature d'une dépense. (Tu verras plus bas un seuil de 500 € HT : il sert à passer en charges un <b>bien</b> durable bon marché, jamais à immobiliser un abonnement.) Le partage moitié-moitié est une erreur fréquente : le support d'un logiciel acquis est bien une charge, mais ici il n'y a aucun logiciel acquis à immobiliser.`),
  say('Hors taxes, toujours', `<p>Aurora est assujettie à la TVA (elle la facture à ses clients et la reverse à l'État) : la TVA payée sur ses achats (taux normal de <b>20 %</b>) est déduite de celle qu'elle collecte. Elle n'est donc pas un coût, et le budget, comme le coût d'acquisition d'une immobilisation, se tient <b>hors taxes</b>.</p><pre class="cfgx">Montant HT = Montant TTC ÷ 1,20
TVA        = Montant HT × 0,20
<span class="ko">Faux : HT = TTC × 0,80</span>   <span class="cm">(retire 20 % du TTC, soit 4 points de trop)</span></pre><p>Le piège classique vient des devis « grand public » ou des factures de cartes d'achat, présentés TTC. Une ligne saisie TTC surestime le budget de 20 % et, plus grave, fausse la base amortissable.</p>`),
  quiz(`Les deux commutateurs de cœur figurent dans le tableur pour 43 200 € TTC. Quel montant inscris-tu au budget ?`,
    [`34 560 € HT, en retirant 20 % au montant TTC`, `43 200 € : la TVA fait partie du prix payé au fournisseur`, `36 000 € HT, en divisant le montant TTC par 1,20`],
    2,
    `43 200 ÷ 1,20 = <b>36 000 € HT</b>, et 36 000 × 0,20 = 7 200 € de TVA récupérable. Retirer 20 % du TTC (34 560 €) revient à calculer la TVA sur le TTC au lieu du HT : c'est la confusion la plus répandue. Garder 43 200 € ferait payer au budget une TVA qu'Aurora récupère.`),
  say('Le plan comptable, compte par compte', `<p>Le plan comptable général (règlement ANC 2014-03, modifié par le règlement ANC 2022-06 applicable aux exercices ouverts depuis le 1er janvier 2025) donne à chaque dépense un compte. Ceux que tu croiseras toute l'année :</p><div class="idgrid"><div><b>2183</b><span>Matériel de bureau et matériel informatique (immobilisation corporelle).</span></div><div><b>205</b><span>Concessions, brevets, licences, logiciels acquis (immobilisation incorporelle).</span></div><div><b>6063</b><span>Fournitures d'entretien et petit équipement : le matériel sous le seuil.</span></div><div><b>6156</b><span>Maintenance : supports constructeur, extensions de garantie.</span></div><div><b>651</b><span>Redevances de licences et logiciels : souscriptions, SaaS.</span></div><div><b>626</b><span>Frais de télécommunications : liaisons opérateurs.</span></div><div><b>6135</b><span>Locations mobilières : copieurs loués.</span></div><div><b>604</b><span>Prestations de services achetées.</span></div></div>`),
  say('Le seuil de 500 € HT et les frais accessoires', `<p>Deux règles de la politique comptable d'Aurora, alignées sur la doctrine fiscale :</p><ol class="must"><li><b>Biens de faible valeur</b> : un bien dont le prix <b>unitaire</b> est inférieur à 500 € HT peut être passé directement en charges (tolérance administrative, BOI-BIC-CHG-20-30-10). C'est le prix d'une unité qui compte : 40 écrans à 165 € restent 40 charges de 165 €, pas un investissement de 6 600 €.</li><li><b>Coût d'acquisition</b> : une immobilisation entre à son prix d'achat HT <b>plus les frais accessoires</b> nécessaires à sa mise en état d'utilisation : livraison, installation, intégration, paramétrage initial. Une prestation qui sert à mettre en service un bien fait partie du bien.</li></ol><div class="tip">À l'inverse, la formation des équipes ou la maintenance de l'année suivante ne sont pas des frais accessoires : ce sont des charges.</div>`),
  game('bgLedger', 'Le grand livre', 'Pour chaque devis, choisis la nature puis le compte.', { rounds: [
    { t: 'Licence perpétuelle du module contrôle d\'accès de la billetterie, 24 000 € HT', d: 'Logiciel acquis, utilisé plusieurs années, propriété d\'Aurora.', nat: 'CAPEX', acct: '205', w: 'Une licence perpétuelle est un actif incorporel : compte 205, amorti sur sa durée d\'usage.' },
    { t: '60 stations d\'accueil USB-C à 180 € HT', d: 'Matériel durable, mais de faible valeur unitaire.', nat: 'OPEX', acct: '6063', w: 'Le prix unitaire (180 €) est sous le seuil de 500 € HT : charge de petit équipement, même achetée par 60.' },
    { t: 'Extension de garantie de la baie de stockage, 4 h 24×7, 7 200 € HT', d: 'Couverture de douze mois.', nat: 'OPEX', acct: '6156', w: 'Une garantie ou un support est une prestation de maintenance consommée sur la période : compte 6156.' },
    { t: 'Remplacement de 3 hôtes de virtualisation, 14 500 € HT l\'unité', d: 'Serveurs utilisés cinq ans.', nat: 'CAPEX', acct: '2183', w: 'Bien durable, prix unitaire largement au-dessus du seuil : immobilisation corporelle, compte 2183.' },
    { t: 'Microsoft 365 F3, 100 postes de terrain, 12 mois', d: 'Abonnement souscrit via un revendeur agréé par Microsoft.', nat: 'OPEX', acct: '651', w: 'Souscription : charge de l\'exercice, compte 651, quel que soit le volume.' },
    { t: 'Location et maintenance de 2 copieurs', d: 'Loyer mensuel de 310 € HT, le matériel reste la propriété du loueur.', nat: 'OPEX', acct: '6135', w: 'Dans les comptes individuels français, une location reste une charge (6135) : Aurora ne possède pas les copieurs.' },
  ] }),
  explore('budget-1', 'La ligne saisie TTC', `Dans <b>Budget 2027</b>, ouvre la fiche de la ligne <b>B08</b> (commutateurs de cœur) : c'est elle qui est saisie toutes taxes comprises. Regarde le bouton de conversion, sans forcément l'utiliser.`, 'Ouvre la fiche de la ligne B08', L => route(L) === 'budget/B08'),
  quiz(`L'intégrateur facture 4 500 € HT pour installer et configurer le nouveau cœur de réseau. Karim l'a saisi en prestation, compte 604. Qu'en fais-tu ?`,
    [`Tu l'incorpores au coût du cœur de réseau : CAPEX, compte 2183, rattaché à la ligne des commutateurs`, `Tu le laisses en 604 : une prestation intellectuelle n'est jamais immobilisée`, `Tu le passes en 6156, car l'installation relève de la maintenance du réseau`],
    0,
    `L'intégration est un <b>frais accessoire</b> nécessaire à la mise en état d'utilisation du bien : elle entre dans son coût d'acquisition et s'amortit avec lui (base de 36 000 + 4 500 = 40 500 € HT). « Une prestation n'est jamais immobilisée » est faux : tout dépend de ce qu'elle produit. La maintenance (6156) concerne l'entretien d'un bien déjà en service, pas sa mise en service.`),
  mission('budget-1', 'Le tableur de Karim', 'Classe chaque ligne, remets B08 en hors taxes, rattache l\'intégration et soumets le budget 2027 à la DAF.'),
  recap(['Abonnement, support, location : charges (OPEX), quel que soit le montant.', 'Bien durable de plus de 500 € HT par unité, ou logiciel acquis : immobilisation (CAPEX), comptes 2183 ou 205.', 'HT = TTC ÷ 1,20 ; les frais nécessaires à la mise en service s\'ajoutent au coût du bien.']) ],
  cards: [
    ['Un abonnement logiciel à 18 000 € par an est-il une immobilisation ?', 'Non. Un abonnement se consomme sur sa période : c\'est une charge (compte 651), quel que soit son montant.'],
    ['Comment passer d\'un montant TTC au HT avec une TVA à 20 % ?', 'Diviser par 1,20. Retirer 20 % du TTC est faux (on obtient 4 points de trop).'],
    ['Quel compte pour un serveur ou un PC immobilisé ?', '2183, matériel de bureau et matériel informatique.'],
    ['Quel compte pour une licence perpétuelle ?', '205, concessions, brevets, licences et logiciels (immobilisation incorporelle).'],
    ['Que dit la tolérance des 500 € HT ?', 'Un bien dont le prix unitaire est inférieur à 500 € HT peut être passé en charges (6063), même acheté en lot.'],
    ['Que contient le coût d\'acquisition d\'une immobilisation ?', 'Le prix d\'achat HT et les frais accessoires nécessaires à sa mise en état d\'utilisation (livraison, installation, intégration).'],
    ['Quelle différence entre un budget reconduit et un budget base zéro ?', 'La reconduction reprend les montants de l\'année passée, ajustés des changements connus ; la base zéro repart de rien et chaque ligne doit prouver son besoin.'],
  ] },

// =================================================================== 2
{ id: 'c2', name: 'Chapitre 2', title: 'Amortir', mins: 36,
  pitch: 'Un serveur payé en 2027 coûte au résultat pendant cinq ans. Encore faut-il savoir à partir de quand, et combien.',
  learn: ['Calculer une dotation linéaire avec prorata temporis en base 30/360', 'Choisir la bonne date de départ : la mise en service', 'Lire une valeur nette comptable et enregistrer une sortie d\'actif', 'Situer le dégressif fiscal et l\'amortissement exceptionnel des logiciels'],
  scenes: [
  say('Pourquoi amortir', `<p>Le budget est soumis. Paul Leroy, le comptable, t'appelle : « Pour la clôture 2027, j'ai besoin du plan d'amortissement des quatre investissements. »</p><p>L'<b>amortissement</b> traduit l'usure d'un bien. Un lot de PC à 126 000 € utilisé trois ans ne coûte pas 126 000 € au résultat de l'année d'achat : il coûte une part chaque année, la <b>dotation aux amortissements</b> (compte 6811). Au bilan, le bien apparaît à sa <b>valeur nette comptable</b> (VNC) : coût d'origine moins amortissements cumulés.</p>`),
  quiz(`Pari : un PC portable à 1 050 € HT, utilisé trois ans, est déployé en avril. Quelle charge pèse sur le résultat de l'année du déploiement ?`,
    [`Les 1 050 € en entier, puisque la facture est payée cette année-là`, `Une partie du tiers annuel, au prorata des mois d'utilisation depuis le déploiement`, `Rien du tout : la charge n'est constatée qu'au bout des trois ans d'usage`],
    1,
    `Avec un amortissement linéaire sur trois ans, le coût annuel est de 1 050 ÷ 3 = 350 €. La première année, on ne compte que la période d'utilisation : d'avril à décembre, 9 mois, soit 262,50 €. Le décaissement de 1 050 € touche la trésorerie, pas le résultat. Attendre la fin des trois ans n'a aucun sens comptable : l'usure commence dès la mise en service.`,
    { try: true }),
  say('Le linéaire et la date qui compte', `<p>En <b>linéaire</b>, la dotation annuelle est constante : <code>base HT ÷ durée d'usage</code>. Trois paramètres, trois pièges :</p><ol class="must"><li><b>La base</b> : coût d'acquisition HT, frais accessoires compris (chapitre 1).</li><li><b>La durée</b> : la durée d'usage prévue. Aurora retient 3 ans pour les postes et les logiciels, 5 ans pour les serveurs et le réseau, 10 ans pour le câblage.</li><li><b>La date de départ</b> : la <b>mise en service</b>, attestée par un procès-verbal. Ni la commande, ni la livraison, ni la facture. Un hôte livré en juillet mais mis en production le 1er septembre commence à s'amortir le 1er septembre.</li></ol>`),
  say('Le prorata en base 30/360', `<p>L'année de mise en service, la dotation est proratisée. Aurora utilise la convention <b>30/360</b> : chaque mois compte 30 jours, l'année 360.</p><pre class="cfgx">PC portables      126 000 € ÷ 3 ans = 42 000 € par an
Mise en service   1er avril 2027 → 9 mois = 270 jours
Dotation 2027     42 000 × 270 ÷ 360 = <span class="ok">31 500 €</span>
VNC 31/12/2027    126 000 − 31 500   = 94 500 €
<span class="cm">… 2028 : 42 000 € · 2029 : 42 000 € · 2030 : 10 500 € (le reste du prorata)</span></pre><p>Le bien est donc amorti sur <b>quatre exercices</b> comptables pour trois ans d'usage : la dernière année récupère les mois non pris la première.</p>`),
  game('bgAmort', 'La première dotation', 'Calcule à la main, puis compare avec le plan complet.', { rounds: [
    { t: 'Lot de 120 PC portables', base: 126000, years: 3, start: '2027-04-01', ask: 'first', w: 'La date du procès-verbal de mise en service, pas celle de la livraison en mars.' },
    { t: '3 hôtes de virtualisation', base: 43500, years: 5, start: '2027-09-01', ask: 'vnc', w: 'Quatre mois de dotation en 2027 : la VNC reste élevée à la clôture.' },
    { t: 'Pare-feu de la boutique', base: 9000, years: 5, start: '2027-10-15', ask: 'first', w: 'En 30/360, du 15 octobre au 31 décembre : 76 jours.' },
  ] }),
  say('Dégressif, exceptionnel, et pourquoi Aurora reste au linéaire', `<p>La fiscalité française offre d'autres rythmes :</p><div class="idgrid"><div><b>Dégressif fiscal</b><span>Biens neufs d'au moins 3 ans de durée (dont le matériel informatique) : taux linéaire × coefficient (1,25 pour 3 ou 4 ans, 1,75 pour 5 ou 6 ans, 2,25 au-delà, article 39 A du Code général des impôts, le CGI), à partir du premier jour du mois d'acquisition.</span></div><div><b>Logiciels acquis</b><span>Ils peuvent être amortis fiscalement sur 12 mois (article 236 du CGI), par un amortissement dérogatoire à côté du plan comptable.</span></div><div><b>Linéaire</b><span>Le rythme comptable par défaut, lisible et stable. C'est la politique d'Aurora, validée par l'expert-comptable.</span></div></div><div class="tip">Ces choix relèvent de la DAF et de l'expert-comptable. Ton rôle : fournir des bases, des dates et des durées justes. Le reste découle de ces trois données.</div>`),
  quiz(`Un serveur neuf amorti sur 5 ans en dégressif fiscal : quel coefficient s'applique au taux linéaire de 20 % ?`,
    [`1,25, soit un taux dégressif de 25 %`, `2,25, soit un taux dégressif de 45 %`, `1,75, soit un taux dégressif de 35 %`],
    2,
    `Pour une durée de 5 ou 6 ans, le coefficient est <b>1,75</b> : 20 % × 1,75 = 35 %. 1,25 vaut pour 3 ou 4 ans (un PC sur 3 ans : 33,33 % × 1,25 = 41,67 %). 2,25 est réservé aux durées supérieures à 6 ans. Se tromper de tranche change toute la chronique des dotations, et donc l'impôt de chaque exercice.`),
  say('Sortie d\'actif et VNC', `<p>Un bien qui quitte l'entreprise (rebut, vente, vol) doit <b>sortir de l'actif</b> à sa date de sortie. On constate alors sa VNC : nulle s'il est totalement amorti, positive sinon (et cette VNC devient une charge de l'année).</p><p>Les anciens commutateurs de cœur (fiche <b>IMM-2019-07</b>) sont totalement amortis et partent au rebut le jour de la bascule. Les laisser dans le registre gonfle l'actif brut et fausse l'inventaire : l'auditeur demandera où ils sont.</p>`),
  explore('budget-2', 'La fiche à sortir', `Dans <b>Immobilisations</b>, ouvre la fiche <b>IMM-2019-07</b> (anciens commutateurs de cœur). Repère sa VNC et le formulaire de sortie d'actif.`, 'Ouvre la fiche IMM-2019-07', L => route(L) === 'assets/IMM-2019-07'),
  quiz(`Trois dates figurent sur la pièce des hôtes de virtualisation : commande le 15 juillet, livraison le 2 août, procès-verbal de mise en service le 1er septembre. Laquelle saisis-tu comme point de départ de l'amortissement linéaire ?`,
    [`Le 1er septembre, date de mise en service attestée par le procès-verbal`, `Le 2 août, date à laquelle Aurora prend possession du matériel`, `Le 15 juillet, date de l'engagement juridique de la dépense`],
    0,
    `Le linéaire démarre à la <b>mise en service</b> : c'est à partir de là que le bien s'use au service de l'entreprise. La livraison transfère la propriété, mais un serveur dans son carton ne s'use pas. La commande engage la dépense (elle compte dans « l'engagé » du suivi budgétaire, que tu verras au chapitre 8), pas dans l'amortissement. Le dégressif, lui, part du mois d'acquisition : ne mélange pas les deux règles.`),
  mission('budget-2', 'Le plan d\'amortissement 2027', 'Crée les quatre fiches, sors les anciens commutateurs de l\'actif et transmets le plan 2027 à la comptabilité.'),
  recap(['Dotation linéaire = base HT ÷ durée, proratisée la première année depuis la mise en service.', 'En 30/360, un bien mis en service le 1er avril compte 270 jours sur 360 la première année.', 'Un bien qui quitte l\'entreprise sort de l\'actif à sa date de sortie, avec sa VNC.']) ],
  cards: [
    ['Qu\'est-ce que la valeur nette comptable (VNC) ?', 'Le coût d\'origine d\'une immobilisation moins le cumul de ses amortissements.'],
    ['Quand démarre un amortissement linéaire ?', 'À la date de mise en service du bien, attestée par un procès-verbal, pas à la commande ni à la livraison.'],
    ['Quelle est la dotation 2027 d\'un lot de 126 000 € HT sur 3 ans, mis en service le 1er avril ?', '126 000 ÷ 3 × 270 ÷ 360 = 31 500 €.'],
    ['Quels sont les coefficients du dégressif fiscal ?', '1,25 pour 3-4 ans, 1,75 pour 5-6 ans, 2,25 au-delà de 6 ans (article 39 A du CGI).'],
    ['Combien d\'exercices pour amortir sur 3 ans un bien mis en service en cours d\'année ?', 'Quatre : la dernière année récupère le prorata non pris la première.'],
    ['Que faire d\'un équipement mis au rebut ?', 'Enregistrer sa sortie de l\'actif à la date de sortie ; sa VNC résiduelle devient une charge.'],
  ] },

// =================================================================== 3
{ id: 'c3', name: 'Chapitre 3', title: 'Le coût complet', mins: 38,
  pitch: 'Le devis le moins cher est rarement l\'option la moins chère. Le TCO remet le temps humain, l\'énergie et la transition dans l\'addition.',
  learn: ['Construire un TCO sur un horizon commun', 'Chiffrer le temps humain en ETP et l\'énergie avec le PUE', 'Retirer les coûts identiques et ajouter les coûts de transition', 'Trancher entre deux options proches par le risque'],
  scenes: [
  say('Le prix n\'est pas le coût', `<p>L'abonnement VMware arrive à échéance le 28 février 2027 et Broadcom annonce une hausse. Trois options sont sur la table :</p><div class="idgrid"><div><b>A. Renouveler VMware</b><span>Rien ne change techniquement, la facture monte.</span></div><div><b>B. Migrer vers Proxmox VE</b><span>Souscription de support par processeur, nouvelles compétences, migration de 80 machines virtuelles.</span></div><div><b>C. Partir en IaaS</b><span>IaaS (<i>Infrastructure as a Service</i>) : des serveurs loués chez un fournisseur cloud. Plus d'hôtes à acheter, une facture mensuelle de consommation.</span></div></div><p>Nathalie Roux a ébauché l'étude. Elle compare les devis. Le comité de direction, lui, veut savoir combien chaque option coûtera <b>vraiment</b> sur cinq ans.</p>`),
  quiz(`Pari : dans une étude de coût complet faite par une équipe technique, quel poste est le plus souvent oublié ?`,
    [`Le temps humain d'administration, de migration et de formation`, `La remise commerciale obtenue sur le devis du fournisseur`, `La TVA à 20 % sur les licences et le matériel`],
    0,
    `Le temps humain ne figure sur aucun devis : il disparaît donc des comparaisons, alors qu'un tiers d'ETP pèse souvent autant que les licences. La remise est déjà dans le devis négocié. La TVA, elle, ne doit justement <b>pas</b> figurer dans un TCO d'entreprise assujettie : elle est récupérée.`,
    { try: true }),
  say('Les familles de coûts', `<p>Un TCO additionne, année par année et sur le <b>même horizon</b> pour tous les scénarios :</p><div class="idgrid"><div><b>Investissement</b><span>Matériel, licences perpétuelles. On compte le décaissement, pas l'amortissement : c'est une comparaison de coûts, pas un compte de résultat.</span></div><div><b>Licences et abonnements</b><span>Souscriptions, support éditeur.</span></div><div><b>Maintenance</b><span>Garanties, supports constructeur.</span></div><div><b>Énergie</b><span>Électricité des équipements et de leur refroidissement.</span></div><div><b>Temps humain</b><span>Administration courante, migration, formation, en ETP (équivalent temps plein : 0,3 ETP = 30 % du temps d'une personne) × coût annuel chargé (salaire plus cotisations patronales).</span></div><div><b>Consommation cloud</b><span>Calcul, stockage, trafic sortant, à annualiser.</span></div></div>`),
  say('Énergie : kW, heures, PUE, prix', `<p>L'énergie d'une salle serveurs se chiffre en quatre facteurs :</p><pre class="cfgx">Puissance moyenne des hôtes   1,25 kW
Heures par an                  8 760 h
PUE de la salle                1,6     <span class="cm">(1 kWh pour les serveurs = 1,6 kWh au compteur)</span>
Prix du kWh HT                 0,20 €
Coût annuel = 1,25 × 8 760 × 1,6 × 0,20 = <span class="ok">3 504 € HT</span></pre><p>Le <b>PUE</b> (Power Usage Effectiveness) rapporte l'énergie totale de la salle à celle des équipements informatiques. Une petite salle climatisée tourne souvent entre 1,5 et 2 ; un centre de données récent descend sous 1,3. Le temps humain suit la même logique : <b>0,3 ETP × 70 000 € = 21 000 € par an</b>.</p>`),
  game('pick', 'Calculs de coin de table', 'Trois calculs que tu feras dans toutes tes études.', { rounds: [
    { p: 'Deux hôtes consomment ensemble 0,9 kW en moyenne, salle à PUE 1,8, kWh à 0,22 € HT. Coût annuel ?', o: ['1 734,48 € HT', '3 122,06 € HT', '1 561,03 € HT'], a: 1, w: '0,9 × 8 760 × 1,8 × 0,22 = 3 122,06 €. Oublier le PUE donne 1 734,48 € ; ne compter que 12 heures par jour donne 1 561,03 €, alors que les hôtes tournent 24 h/24.' },
    { p: 'Une administration estimée à 0,25 ETP, coût annuel chargé d\'un administrateur 68 000 €. Poste annuel ?', o: ['17 000 €', '6 800 €', '25 000 €'], a: 0, w: '0,25 × 68 000 = 17 000 € par an, à répéter chaque année de l\'horizon.' },
    { p: 'Un devis IaaS de 3 800 € HT par mois, sur un TCO à 5 ans. Total de la consommation ?', o: ['19 000 €', '45 600 €', '228 000 €'], a: 2, w: '3 800 × 12 = 45 600 € par an, × 5 = 228 000 €. Saisir 3 800 comme un montant annuel divise le scénario cloud par douze.' },
  ] }),
  say('Ce qu\'on retire, ce qu\'on ajoute', `<ol class="must"><li><b>Retirer les coûts identiques</b> : la sauvegarde externalisée sera la même dans les trois scénarios. Si elle n'apparaît que dans l'un, elle le pénalise à tort. Soit elle figure partout, soit nulle part.</li><li><b>Ajouter les coûts de transition</b> : migrer prend du temps interne, et on ne migre pas 80 VM en deux mois. Il faut un <b>pont</b> : un an de VMware de plus pendant la migration. C'est un coût ponctuel, propre au scénario B.</li><li><b>Annualiser</b> : chaque poste est soit récurrent (chaque année), soit ponctuel (une année donnée).</li><li><b>Même horizon</b> : cinq ans pour tous, sinon un scénario « gagne » parce qu'on l'a compté moins longtemps.</li></ol>`),
  explore('budget-3', 'L\'onglet énergie', `Ouvre <b>Coût complet (TCO)</b>, puis l'onglet <b>Calcul de l'énergie</b> : c'est là que tu chiffreras la consommation du scénario A.`, 'Ouvre l\'onglet Calcul de l\'énergie', L => route(L) === 'tco/energy'),
  say('Actualiser, ou pas', `<p>Un euro dépensé dans cinq ans pèse moins qu'un euro dépensé aujourd'hui. L'<b>actualisation</b> ramène chaque flux à sa valeur présente : <code>flux ÷ (1 + taux)^n</code>. Elle compte pour des options aux profils de dépense très différents (gros investissement initial contre facture étalée) ou pour des horizons longs.</p><p>Sur cinq ans, avec des taux modérés, elle déplace rarement le classement de deux options proches. Quand l'écart est faible, c'est le <b>risque</b> qui tranche : dépendance à un éditeur, compétences, fenêtre de migration, coûts de sortie. Une bonne recommandation nomme ces risques et dit comment ils sont traités.</p>`),
  quiz(`Étude corrigée : A (VMware) 262 620 €, B (Proxmox VE) 259 360 €, C (IaaS) 382 500 € sur cinq ans. Que recommandes-tu au comité ?`,
    [`A : avec 1,2 % d'écart seulement, une migration ajoute un risque projet que l'économie de 3 260 € ne rémunère pas`, `B, en nommant les risques (compétences, migration par lots, pont VMware) : à coût proche, il supprime l'exposition aux hausses de l'éditeur`, `C : le cloud transforme l'investissement en charge, allège le bilan et supprime le renouvellement du matériel en 2032`],
    1,
    `A et B sont à 1,2 % d'écart : le coût ne départage pas, le risque oui. B retire la dépendance aux hausses tarifaires de Broadcom, à condition que ses propres risques soient traités et budgétés. Rester en A par défaut, c'est accepter la prochaine hausse sans levier. C coûte 46 % de plus que A : faire passer du CAPEX en OPEX n'est pas un argument quand la facture totale grimpe autant.`),
  game('sort', 'Récurrent ou ponctuel ?', 'Range chaque poste du scénario B.', { cats: ['Récurrent (chaque année)', 'Ponctuel (une année)'], items: [
    ['Souscription de support Proxmox VE', 0, 'Payée chaque année, par processeur.'],
    ['Pont VMware d\'un an en 2027', 1, 'Un seul renouvellement, le temps de migrer.'],
    ['Temps interne de migration (0,2 ETP)', 1, 'Concentré sur la première année.'],
    ['Administration courante (0,3 ETP)', 0, 'Le temps d\'exploitation se répète tous les ans.'],
    ['Énergie de la salle serveurs', 0, 'Tant que les hôtes tournent.'],
    ['Formation initiale de l\'équipe à Proxmox VE', 1, 'Une session au démarrage du projet.'],
  ] }),
  say('Le retour sur investissement', `<p>Le TCO compare des options qui rendent le même service. Le comité pose aussi une autre question : <b>cette dépense rapporte-t-elle plus qu'elle ne coûte ?</b> C'est le <b>retour sur investissement</b> (ROI, <i>Return On Investment</i>).</p><pre class="cfgx">Automatiser le déploiement des postes   10 000 € HT, une fois
Temps de technicien économisé            4 000 € par an
Délai de retour   10 000 ÷ 4 000                  = <span class="ok">2,5 ans</span>
ROI sur 5 ans     (5 × 4 000 − 10 000) ÷ 10 000  = <span class="ok">100 %</span></pre><p>Le délai de retour dit <b>quand</b> la dépense est remboursée ; le ROI dit <b>combien</b> elle rapporte sur l'horizon, une fois son coût retiré. Comme dans un TCO, tout se compte hors taxes, temps humain compris.</p>`),
  game('pick', 'Rentable ou pas ?', 'Une sonde de supervision des liaisons coûte 3 000 € HT et évite chaque année 1 200 € de déplacements d\'astreinte.', { rounds: [
    { p: 'Délai de retour de la sonde ?', o: ['2,5 ans', '0,4 an', '1 an'], a: 0, w: '3 000 ÷ 1 200 = 2,5 ans : deux ans et demi de gains remboursent la dépense. 0,4 an inverse la division (gain ÷ coût). Un an supposerait un gain de 3 000 € par an.' },
    { p: 'ROI de la sonde sur un horizon de 5 ans ?', o: ['200 %', '100 %', '−60 %'], a: 1, w: '(5 × 1 200 − 3 000) ÷ 3 000 = 100 %. 200 % oublie de retirer le coût (6 000 ÷ 3 000). −60 % ne compte qu\'une seule année de gains.' },
  ] }),
  mission('budget-3', 'VMware, Proxmox ou le cloud ?', 'Complète, nettoie et annualise les trois scénarios, puis présente ta recommandation au comité.'),
  recap(['Un TCO compare des scénarios sur le même horizon, poste par poste, hors taxes.', 'Temps humain = ETP × coût chargé ; énergie = kW × 8 760 h × PUE × prix du kWh.', 'Retire les coûts identiques, ajoute les coûts de transition ; à coût proche, le risque tranche.']) ],
  cards: [
    ['Quel poste disparaît le plus souvent d\'un TCO ?', 'Le temps humain (administration, migration, formation), parce qu\'il ne figure sur aucun devis.'],
    ['Comment calculer le coût énergétique annuel d\'un équipement ?', 'Puissance moyenne (kW) × 8 760 h × PUE × prix du kWh.'],
    ['Que mesure le PUE ?', 'Le rapport entre l\'énergie totale d\'une salle ou d\'un centre de données et celle consommée par les seuls équipements informatiques.'],
    ['Pourquoi retirer un coût identique à tous les scénarios ?', 'Parce qu\'il ne départage rien ; s\'il n\'apparaît que dans un scénario, il le pénalise à tort.'],
    ['Qu\'est-ce qu\'un pont dans une migration ?', 'Une période de renouvellement de l\'ancienne solution, budgétée pour laisser le temps de migrer.'],
    ['Que faire quand deux options ont un coût complet très proche ?', 'Trancher par le risque : dépendance, compétences, fenêtre de migration, coûts de sortie, en nommant chaque risque.'],
    ['Comment calculer un délai de retour et un ROI ?', 'Délai de retour = investissement ÷ gain annuel ; ROI = (gains de l\'horizon − coût) ÷ coût. 10 000 € qui rapportent 4 000 € par an : 2,5 ans, et 100 % sur 5 ans.'],
  ] },

// =================================================================== 4
{ id: 'c4', name: 'Chapitre 4', title: 'Ce qui se renouvelle', mins: 36,
  pitch: 'Licences, supports, certificats, domaines : l\'informatique est une forêt d\'échéances. Celles qu\'on oublie coûtent toujours plus cher.',
  learn: ['Calculer une date limite de dénonciation à partir de l\'échéance et du préavis', 'Appliquer les règles NCE de Microsoft 365 au renouvellement', 'Anticiper les limites de durée des certificats TLS en 2026-2029', 'Traiter une fin de support par une décision, pas par une prolongation implicite'],
  scenes: [
  say('Le tableau que personne ne tenait', `<p>Dix engagements arrivent à échéance d'ici l'été. Chacun était « dans la tête » de quelqu'un : le domaine chez Quentin, les certificats chez Sofiane, l'antivirus chez Karim, les licences chez le revendeur.</p><p>Un <b>registre des renouvellements</b> tient, pour chaque engagement : le fournisseur, la date d'échéance, le mode de renouvellement (tacite ou non), le préavis, la forme de dénonciation, le montant annuel, la ligne budgétaire et un responsable. Il ne sert à rien s'il ne déclenche pas d'<b>alerte avant la date limite d'action</b>.</p>`),
  say('Reconduction tacite et préavis', `<p>Un contrat à <b>reconduction tacite</b> repart automatiquement pour une nouvelle période si personne ne le dénonce. La date qui compte n'est pas l'échéance mais la <b>date limite de dénonciation</b> :</p><pre class="cfgx">Échéance            31 janvier 2027
Préavis             1 mois
Date limite         <span class="ok">31 décembre 2026</span>   <span class="cm">(échéance − préavis)</span>
Forme exigée        lettre recommandée avec accusé de réception</pre><p>Entre professionnels, aucun texte n'oblige le fournisseur à te rappeler l'échéance : la protection de l'article L215-1 du Code de la consommation ne joue que pour les consommateurs (et, par extension, les non-professionnels). Et une dénonciation envoyée sous une autre forme que celle prévue au contrat est contestable.</p>`),
  game('bgNotice', 'La date limite', 'Repère le mois du dernier jour pour dénoncer.', { rounds: [
    { t: 'Antivirus historique (400 postes)', end: '2027-01-31', notice: 1, renew: 12, today: '2026-12-14', w: 'Plus aucun poste ne l\'utilise depuis l\'EDR : chaque reconduction serait de l\'argent jeté.' },
    { t: 'Location et maintenance des copieurs', end: '2027-03-31', notice: 3, renew: 12, today: '2026-12-14', w: 'Trois mois de préavis : l\'échéance de mars se décide en décembre.' },
    { t: 'Maintenance Wi-Fi du stade (Ondalis)', end: '2027-06-30', notice: 3, renew: 12, today: '2027-04-06', w: 'Un préavis oublié de quelques jours et c\'est une année de plus au tarif actuel.' },
  ] }),
  say('Microsoft 365 en NCE', `<p>Les abonnements Microsoft achetés via un revendeur agréé (CSP, <i>Cloud Solution Provider</i>) suivent les règles du <b>New Commerce Experience</b> (NCE) :</p><ol class="must"><li><b>Durée d'engagement</b> : mensuelle, annuelle ou triennale. Le mensuel, sans engagement, coûte <b>20 % de plus</b> que l'annuel.</li><li><b>Augmenter</b> le nombre de licences : possible à tout moment, au prorata.</li><li><b>Réduire ou annuler</b> : seulement dans les <b>7 jours (168 heures)</b> qui suivent l'achat ou le renouvellement. Ensuite, la quantité est due jusqu'à l'échéance.</li></ol><p>Conséquence pratique : on ajuste la quantité <b>au renouvellement</b>, à partir du rapport d'utilisation (comptes actifs, comptes désactivés depuis plus de 90 jours). Microsoft 365 Business Premium est par ailleurs limité à 300 utilisateurs par client.</p>`),
  quiz(`Le 10 décembre, le rapport d'utilisation montre 300 licences Business Premium attribuées, 269 comptes actifs et 31 désactivés depuis plus de 90 jours. L'abonnement annuel se renouvelle le 1er février. Que fais-tu ?`,
    [`Tu planifies 269 licences en engagement annuel pour le renouvellement du 1er février`, `Tu réduis tout de suite à 269 licences pour économiser décembre et janvier`, `Tu passes en mensuel pour pouvoir ajuster la quantité à la baisse chaque mois`],
    0,
    `En NCE, la réduction n'est possible que dans les 168 heures suivant l'achat ou le renouvellement : réduire « tout de suite » sera refusé. Le bon moment est le <b>renouvellement</b>, à 269 licences, sans descendre sous le nombre de comptes actifs. Le mensuel offre la souplesse, mais coûte 20 % de plus sur toutes les licences : pour un parc stable, c'est une mauvaise affaire.`),
  say('VMware après Broadcom', `<p>Depuis le rachat par Broadcom, VMware ne vend plus de licences perpétuelles : uniquement des <b>souscriptions</b> groupées (vSphere Foundation, Cloud Foundation), facturées <b>par cœur</b>, avec un minimum de 16 cœurs facturés par processeur. Les hausses au renouvellement ont été fortes pour beaucoup de clients.</p><p>Pour Aurora, le comité a retenu la migration vers Proxmox VE. Le renouvellement VMware doit donc être un <b>pont de 12 mois</b> : un engagement de trois ans figerait le prix, mais aussi la plateforme, et rachèterait deux années inutiles.</p>`),
  say('Certificats et noms de domaine', `<p>Le CA/Browser Forum (l'instance où autorités de certification et navigateurs fixent les règles des certificats) a adopté en 2025 la réduction progressive de la durée des certificats TLS publics (ballot SC-081) :</p><pre class="cfgx">Émis à partir du 15 mars 2026   200 jours maximum
Émis à partir du 15 mars 2027   100 jours maximum
Émis à partir du 15 mars 2029    47 jours maximum</pre><p>Renouveler à la main un certificat générique tous les 47 jours n'est pas tenable : il faut passer à l'<b>émission automatisée</b> (protocole ACME) dès maintenant. Côté <b>nom de domaine</b>, l'expiration est le pire scénario : messagerie, site, billetterie et validation des certificats tombent ensemble. Renouvellement automatique activé, moyen de paiement valide, contact technique à jour.</p>`),
  quiz(`Le certificat générique *.aurora-sport.fr expire le 20 janvier 2027. Sofiane propose de commander « comme d'habitude » un certificat d'un an. Qu'en penses-tu ?`,
    [`C'est possible : la limite de 398 jours reste en vigueur pour les certificats commandés avant le 15 mars 2027`, `C'est possible si on prend un certificat à validation étendue (EV), non concerné par la réduction de durée`, `C'est refusé : depuis le 15 mars 2026, un certificat public dure 200 jours au plus ; il faut automatiser`],
    2,
    `Le ballot SC-081 limite à <b>200 jours</b> les certificats émis depuis le 15 mars 2026, quel que soit le type de validation : EV, OV ou DV sont tous concernés. La limite de 398 jours est celle qui s'appliquait avant cette date. Avec 100 jours en 2027 puis 47 jours en 2029, la seule réponse durable est l'émission automatisée par ACME.`),
  say('Fin de support', `<p>Une <b>fin de support</b> n'est pas un contrat qu'on renouvelle : c'est une date après laquelle l'éditeur ne publie plus de correctifs de sécurité. Le support étendu de <b>Windows Server 2016</b> s'arrête le <b>12 janvier 2027</b>. SRV-APP02 et SRV-IMP01 tournent encore dessus.</p><p>Ne rien décider, c'est décider de garder des serveurs vulnérables. La décision attendue est un <b>plan de migration</b> daté (vers Windows Server 2025), éventuellement assorti de mesures transitoires documentées (isolation réseau, durcissement) : pas une isolation sans fin comme seule réponse.</p>`),
  explore('budget-4', 'Le calendrier', `Dans <b>Renouvellements</b>, ouvre la vue <b>Calendrier</b> : le losange marque la date limite de dénonciation, le rond l'échéance. Repère ceux qui tombent avant la fin de l'année.`, 'Ouvre le calendrier des renouvellements', L => route(L) === 'renew/cal'),
  mission('budget-4', 'L\'échéancier de décembre', 'Dénonce, renouvelle, ajuste et décide : dix engagements, avant leur date limite.'),
  recap(['Date limite de dénonciation = échéance − préavis, dans la forme exigée par le contrat.', 'NCE : on augmente quand on veut, on ne réduit qu\'au renouvellement (fenêtre de 168 h) ; le mensuel coûte 20 % de plus.', 'Certificats publics : 200 jours depuis mars 2026, 47 jours en 2029 ; l\'automatisation ACME devient obligatoire en pratique.']) ],
  cards: [
    ['Comment calcule-t-on la date limite de dénonciation ?', 'Date d\'échéance moins la durée du préavis prévue au contrat.'],
    ['Le fournisseur doit-il prévenir un client professionnel avant une reconduction tacite ?', 'Non : l\'obligation d\'information de l\'article L215-1 du Code de la consommation ne protège que les consommateurs et les non-professionnels.'],
    ['En NCE, quand peut-on réduire un abonnement annuel ?', 'Dans les 7 jours (168 h) suivant l\'achat ou le renouvellement ; sinon, au prochain renouvellement.'],
    ['Combien coûte un abonnement NCE mensuel par rapport à l\'annuel ?', '20 % de plus.'],
    ['Quelle durée maximale pour un certificat TLS public émis en 2026, en 2027 puis en 2029 ?', '200 jours depuis le 15 mars 2026, 100 jours depuis le 15 mars 2027, 47 jours depuis le 15 mars 2029.'],
    ['Quand s\'arrête le support étendu de Windows Server 2016 ?', 'Le 12 janvier 2027.'],
  ] },

// =================================================================== 5
{ id: 'c5', name: 'Chapitre 5', title: 'Consulter, comparer, négocier', mins: 38,
  pitch: 'Une consultation bien menée protège autant le prix que la décision : elle prouve que le choix a été fait sur des règles connues d\'avance.',
  learn: ['Rédiger un cahier des charges qui exprime un besoin, pas une solution', 'Séparer exigences éliminatoires et critères notés', 'Calculer une grille d\'analyse pondérée et une note de prix', 'Négocier avec le mieux classé sans changer les règles'],
  scenes: [
  say('Pourquoi consulter', `<p>Le contrat des liaisons du siège et du stade se termine fin février. Sofiane a préparé la consultation <b>AO-2027-01</b> auprès de quatre opérateurs, pour 36 mois.</p><p>Aurora est une entreprise privée : elle n'est pas soumise au Code de la commande publique. Rien ne l'oblige à publier un appel d'offres. Mais une consultation structurée lui apporte trois choses : un <b>prix de marché</b>, une <b>décision traçable</b> (utile face à un auditeur, à la direction ou à un fournisseur évincé) et une base contractuelle (l'offre engage le fournisseur).</p>`),
  quiz(`Pari : le brouillon de Sofiane rend éliminatoire « Routeur d'accès de marque Cisco imposé ». Une exigence éliminatoire écarte une offre quel que soit son prix. Est-ce une bonne exigence ?`,
    [`Oui : imposer la marque déjà connue de l'équipe évite des coûts de formation`, `Oui, à condition de l'annoncer clairement dans le cahier des charges`, `Non : c'est une habitude, pas un besoin ; une exigence éliminatoire doit exprimer un besoin réel`],
    2,
    `Le besoin est un débit, une disponibilité, une GTR, des adresses fixes, un secours. La marque du routeur fourni par l'opérateur est une <b>solution</b> : l'imposer élimine des offres qui répondent parfaitement au besoin, et réduit la concurrence. L'habitude de l'équipe peut devenir un critère noté (« facilité d'exploitation »), jamais un motif d'exclusion. L'annoncer ne la rend pas plus pertinente.`,
    { try: true }),
  say('Le cahier des charges', `<p>Un bon cahier des charges décrit le <b>besoin</b> (ce que le service doit permettre) et les <b>contraintes</b> (délais, horaires, sécurité, réversibilité), puis précise comment les offres seront jugées.</p><div class="duo"><div><h4>Exigence éliminatoire</h4><p>Sans elle, l'offre ne répond pas au besoin. Peu nombreuses, vérifiables : 1 Gbit/s symétrique, GTR 4 h <b>24×7</b> (le stade vit le soir et le week-end), 8 adresses IPv4 fixes, secours 4G/5G avec bascule automatique.</p></div><div><h4>Critère noté</h4><p>Ce qui différencie les offres conformes : prix, qualité technique, niveau de service au-delà du minimum, accompagnement, délai de mise en service, portail de supervision.</p></div></div><p>Une offre qui répond « partiellement » à une exigence éliminatoire n'est pas conforme : une GTR 4 h « en heures ouvrées » ne vaut pas une GTR 4 h 24×7.</p>`),
  game('sort', 'Éliminatoire ou noté ?', 'Range chaque ligne du brouillon.', { cats: ['Exigence éliminatoire', 'Critère noté', 'À retirer'], items: [
    ['Fibre dédiée 1 Gbit/s symétrique sur le siège et le stade', 0, 'Le besoin de base : sans débit, pas de service.'],
    ['GTR 4 h, 24 h/24, 7 j/7', 0, 'Les matchs ont lieu le soir et le week-end : c\'est un besoin, pas un confort.'],
    ['Lien de secours 4G/5G avec bascule automatique', 0, 'La billetterie et le contrôle d\'accès ne tolèrent pas une coupure franche.'],
    ['Portail de supervision et rapport mensuel de disponibilité', 1, 'Utile pour piloter, mais une offre sans portail reste exploitable.'],
    ['Mise en service en moins de 8 semaines', 1, 'Un délai plus long se compense par un pont avec l\'opérateur actuel : on le note, on n\'exclut pas.'],
    ['Routeur d\'accès de marque Cisco imposé', 2, 'Une solution, pas un besoin : elle restreint la concurrence sans rien garantir.'],
  ] }),
  say('La grille d\'analyse pondérée', `<p>Chaque offre conforme reçoit une note sur 10 par critère, puis une note globale pondérée. La note de prix se calcule par une formule annoncée d'avance :</p><pre class="cfgx">Note prix = 10 × prix de l'offre conforme la moins chère ÷ prix de l'offre
Prix comparé = mensualité × 36 + frais d'accès au service

Pondérations validées avec la DAF : prix 40 % · technique 30 % · service 20 % · accompagnement 10 %
Note globale = 0,4 × note prix + 0,3 × technique + 0,2 × service + 0,1 × accompagnement</pre><p>Deux règles d'or. Une offre <b>écartée</b> ne sert pas de référence de prix : sinon l'offre la moins chère, non conforme, écrase toutes les notes de prix. Et une fois la consultation publiée, exigences et pondérations sont <b>figées</b> : on ne change pas la règle après avoir vu les offres.</p>`),
  game('bgGrid', 'Qui arrive en tête ?', 'Clique l\'offre la mieux classée ; la grille se calcule ensuite.', { rounds: [
    { p: 'Pondérations 40 / 30 / 20 / 10. Fibrix est écartée (GTR en heures ouvrées).', crit: [['Prix', 40], ['Valeur technique', 30], ['Niveau de service', 20], ['Accompagnement', 10]], offers: [
      { n: 'Telvia', price: 84300, notes: [8, 8, 6] }, { n: 'Fibrix', price: 64800, notes: [7, 4, 7], out: 'Q2 non satisfaite' }, { n: 'Netalis', price: 73500, notes: [7, 9, 8] }, { n: 'Liazo', price: 95600, notes: [9, 9, 9] }],
      w: 'Netalis est l\'offre conforme la moins chère : elle prend 10 en prix et garde de bonnes notes de service. Liazo, techniquement la meilleure, paie 30 % de prix en plus.' },
    { p: 'Même consultation, mais avec les pondérations du brouillon : prix 60 %, technique 20 %, service 10 %, accompagnement 10 %.', crit: [['Prix', 60], ['Valeur technique', 20], ['Niveau de service', 10], ['Accompagnement', 10]], offers: [
      { n: 'Telvia', price: 84300, notes: [8, 8, 6] }, { n: 'Fibrix', price: 64800, notes: [7, 4, 7], out: 'Q2 non satisfaite' }, { n: 'Netalis', price: 73500, notes: [7, 9, 8] }, { n: 'Liazo', price: 95600, notes: [9, 9, 9] }],
      w: 'À 60 % de poids, le prix écrase tout : la meilleure offre technique (Liazo) tombe dernière. Les pondérations sont un choix de direction, à fixer avant d\'ouvrir les plis.' },
  ] }),
  say('Négocier sans tricher', `<p>La négociation se fait <b>avec le mieux classé</b>, sur des points précis, et chaque concession obtenue est écrite. Leviers classiques face à un opérateur : remise sur la mensualité, gratuité des frais d'accès, durée, GTR, crédits de service, plafond d'indexation.</p><p>Ce qu'on ne fait pas : laisser croire à un concurrent qu'il a gagné pour faire baisser le premier, modifier les pondérations après coup, ou rouvrir la conformité d'une offre écartée parce qu'elle est moins chère. Après l'attribution, chaque candidat non retenu reçoit une <b>lettre de réponse</b>, avec son classement si possible : c'est une marque de sérieux, et la meilleure façon d'avoir encore des réponses la prochaine fois.</p>`),
  quiz(`Les offres sont ouvertes. Fibrix, écartée pour sa GTR limitée aux heures ouvrées, est 12 % moins chère que Netalis. Karim propose de « baisser un peu » le poids du critère de service pour la repêcher. Que réponds-tu ?`,
    [`D'accord, à condition de prévenir par écrit les quatre candidats de la nouvelle pondération avant de noter les offres`, `Non : la règle est figée à la publication, et une offre non conforme à une exigence éliminatoire reste écartée quelle que soit la pondération`, `D'accord, mais seulement si Fibrix s'engage par écrit, pendant la négociation, à étendre sa GTR 4 h à toute la semaine`],
    1,
    `Fibrix n'est pas écartée par la pondération mais par une <b>exigence éliminatoire</b> : aucune pondération ne la repêche. Et changer les règles après l'ouverture des offres rend la décision contestable, même si on prévient tout le monde. Laisser Fibrix étendre sa GTR après l'ouverture des offres, c'est régulariser une offre non conforme au détriment des candidats qui l'étaient d'emblée : on juge l'offre déposée.`),
  explore('budget-5', 'La matrice des offres', `Ouvre l'étape <b>Offres et conformité</b> de la consultation AO-2027-01. Lis la ligne Q2 (GTR) pour chacun des quatre opérateurs.`, 'Ouvre l\'étape Offres et conformité', L => route(L) === 'rfp/offers'),
  mission('budget-5', 'Quatre opérateurs, une grille', 'Corrige le cahier des charges, publie, statue sur la conformité, valide la grille, négocie, attribue et réponds aux candidats.'),
  recap(['Exigence éliminatoire = besoin réel et vérifiable ; tout le reste se note.', 'Note prix = 10 × prix conforme le plus bas ÷ prix de l\'offre ; une offre écartée ne sert pas de référence.', 'Les règles sont figées à la publication ; on négocie avec le mieux classé et on répond à tous les candidats.']) ],
  cards: [
    ['Aurora est-elle soumise au Code de la commande publique ?', 'Non : c\'est une entreprise privée. Sa consultation est libre, mais elle doit être traçable pour être défendable.'],
    ['Quelle différence entre une exigence éliminatoire et un critère noté ?', 'L\'exigence éliminatoire exprime un besoin sans lequel l\'offre ne convient pas ; le critère noté différencie les offres conformes.'],
    ['Comment calcule-t-on la note de prix d\'une offre ?', '10 × prix de l\'offre conforme la moins chère ÷ prix de l\'offre.'],
    ['Pourquoi figer exigences et pondérations à la publication ?', 'Parce que changer la règle après avoir vu les offres rend la décision contestable et biaisée.'],
    ['Une réponse « partielle » à une exigence éliminatoire est-elle conforme ?', 'Non : une GTR 4 h en heures ouvrées ne satisfait pas une exigence de GTR 4 h 24×7.'],
    ['Que doit recevoir un candidat non retenu ?', 'Une lettre de réponse l\'informant du rejet, idéalement avec son classement et les motifs.'],
  ] },

// =================================================================== 6
{ id: 'c6', name: 'Chapitre 6', title: 'Lire un contrat', mins: 38,
  pitch: 'Le projet de contrat du fournisseur protège le fournisseur. Les quelques clauses qui t\'engagent pour des années se lisent avant de signer.',
  learn: ['Repérer durée ferme, reconduction et préavis', 'Plafonner la révision des prix et la responsabilité', 'Exiger réversibilité, annexe RGPD et résiliation pour manquement', 'Connaître les règles françaises sur les délais de paiement et les clauses pénales'],
  scenes: [
  say('Le modèle du fournisseur', `<p>Netalis envoie son <b>projet de contrat</b>. C'est son modèle standard. En le comparant à l'offre retenue, tu découvres qu'il reprend la mensualité de l'offre initiale (avant négociation), une GTR « en heures ouvrées » au lieu de 24×7, aucun crédit de service, une reconduction tacite de 36 mois et une indexation sans plafond.</p><p>Rien d'illégal : c'est simplement le texte qui protège celui qui l'a écrit. Ton travail est de le ramener à ce qui a été négocié et à des clauses équilibrées <b>avant</b> la signature. Après, chaque correction se paie.</p>`),
  say('Durée, reconduction, préavis', `<p>Trois clauses à lire ensemble :</p><ol class="must"><li><b>Durée ferme</b> : 36 mois à compter du 1er mars 2027. Pendant cette période, sortir coûte les mensualités restantes. C'est la contrepartie normale du prix obtenu.</li><li><b>Reconduction tacite</b> : à l'échéance, le contrat repart pour une période. 36 mois de reconduction, c'est un réengagement de trois ans sans renégociation si l'échéance est oubliée. Exige 12 mois au plus.</li><li><b>Préavis</b> : 6 mois, c'est long et propice à l'oubli. Exige 3 mois au plus, et programme une alerte bien avant la date limite.</li></ol>`),
  quiz(`Contrat de 36 mois fermes à compter du 1er mars 2027, préavis de 3 mois. Quelle est la date limite de dénonciation de la période ferme ?`,
    [`Le 28 novembre 2029 : la période ferme finit le 28 février 2030, moins 3 mois de préavis`, `Le 1er décembre 2029 : trois mois avant le 1er mars 2030, jour de reconduction`, `Le 28 février 2030 : la dénonciation doit être reçue avant la fin de la période ferme`],
    0,
    `La période ferme court du 1er mars 2027 au <b>28 février 2030</b> inclus. Le préavis de 3 mois place la date limite au <b>28 novembre 2029</b>. Compter depuis le 1er mars 2030 (jour où la reconduction prendrait effet) décale de quelques jours : une lettre reçue le 1er décembre arriverait trop tard. Envoyer le 28 février 2030, c'est ignorer le préavis.`),
  say('Prix et indexation', `<p>La plupart des contrats de services prévoient une <b>révision annuelle des prix</b> indexée, par exemple sur l'<b>indice Syntec</b> (publié chaque mois par la Fédération Syntec, il suit le coût des prestations intellectuelles). Le problème n'est pas l'indexation, c'est l'absence de <b>plafond</b> : avec une inflation forte, le prix suit sans limite.</p><p>Les deux protections usuelles : un <b>plafond annuel</b> (par exemple 3 %) ou un <b>prix ferme</b> sur toute la durée. Et la mensualité du contrat doit être <b>celle négociée</b> : 1 900 € HT, frais d'accès à 0 €, pas celle de l'offre initiale.</p>`),
  say('Responsabilité, pénalités, paiement', `<div class="idgrid"><div><b>Plafond de responsabilité</b><span>Ce que le fournisseur paiera au maximum en cas de dommage. Un mois de redevance ne couvre rien ; 12 mois est une base de négociation courante.</span></div><div><b>Clause pénale</b><span>Une pénalité forfaitaire (par exemple par heure de retard sur la GTR) est une clause pénale : le juge peut la modérer si elle est manifestement excessive ou dérisoire (article 1231-5 du Code civil).</span></div><div><b>Délai de paiement</b><span>Entre professionnels, 60 jours à compter de la date d'émission de la facture au plus, ou 45 jours fin de mois si c'est convenu (article L441-10 du Code de commerce). Un délai contractuel plus long est illégal.</span></div><div><b>Résiliation pour manquement</b><span>Pouvoir sortir sans frais si le SLA n'est pas tenu plusieurs mois. Sans elle, un fournisseur défaillant te garde jusqu'à l'échéance.</span></div></div>`),
  say('Les crédits de service', `<p>Le projet Netalis promet 99,9 % de disponibilité par mois, mais ne dit pas ce qui se passe s'il ne les tient pas. La réponse usuelle : des <b>crédits de service</b>, une remise sur la redevance du mois, par <b>paliers</b>.</p><pre class="cfgx">Disponibilité du mois &lt; 99,9 %   →  10 % de la mensualité
Disponibilité du mois &lt; 99,5 %   →  25 %
Disponibilité du mois &lt; 99,0 %   →  50 %</pre><p>Plus la disponibilité baisse, plus le crédit monte : les seuils descendent, les pourcentages grimpent. Un contrat sans paliers, c'est un engagement sans conséquence. Tu calculeras un vrai crédit, minute par minute, au chapitre 7.</p>`),
  game('diff', 'Projet contre offre', 'Clique la ligne du projet de contrat qui t\'expose le plus.', { heads: ['Projet de contrat Netalis', 'Ce qui a été négocié'], rounds: [
    { p: 'Article 3 : prix.', f: [['Mensualité', '2 000 € HT', '1 900 € HT'], ['Paiement', '30 jours', '30 jours'], ['Devise', 'EUR', 'EUR']], a: 0, w: 'La remise de 5 % obtenue en négociation n\'apparaît pas : sans correction, c\'est 3 600 € de plus sur 36 mois.' },
    { p: 'Article 4 : niveaux de service.', f: [['Disponibilité mensuelle', '99,9 %', '99,9 %'], ['GTR', '4 h heures ouvrées', '4 h 24×7'], ['Point de départ', 'ouverture du ticket', 'ouverture du ticket']], a: 1, w: 'Une panne le samedi soir serait réparée le lundi matin : c\'est précisément ce qui a fait écarter Fibrix.' },
    { p: 'Article 2 : durée.', f: [['Durée ferme', '36 mois', '36 mois'], ['Date de début', '01/03/2027', '01/03/2027'], ['Reconduction tacite', '36 mois', '12 mois']], a: 2, w: 'La durée ferme est celle de l\'offre ; la reconduction de 36 mois, elle, te réengagerait pour trois ans sur un simple oubli.' },
  ] }),
  say('Réversibilité, données, sortie', `<p>La <b>réversibilité</b> organise la sortie : durée d'assistance (par exemple 3 mois), <b>maintien du service</b> pendant la transition, <b>restitution</b> des configurations et des données dans un format exploitable. C'est la clause qu'on lit le moins et celle qui coûte le plus quand elle manque.</p><p>Pour les services cloud, le règlement européen sur les données (<b>Data Act</b>, règlement (UE) 2023/2854), applicable depuis le 12 septembre 2025, impose des droits de changement de fournisseur : préavis de deux mois au plus pour lancer le changement, période de transition de 30 jours en principe, et <b>suppression totale des frais de changement à partir du 12 janvier 2027</b>.</p><p>Enfin, dès que le fournisseur traite des données personnelles pour Aurora (journaux de connexion, contacts), un contrat de sous-traitance conforme à l'<b>article 28 du RGPD</b> est obligatoire.</p>`),
  quiz(`Netalis accepte la réversibilité mais refuse l'annexe RGPD : « nous ne faisons que du transport de paquets ». Ses équipes auront pourtant accès au portail client (contacts nominatifs) et conservent les journaux de connexion du secours 5G. Que fais-tu ?`,
    [`Tu acceptes : un opérateur de communications électroniques relève du code des postes, pas de l'article 28 du RGPD`, `Tu exiges l'annexe : dès qu'il traite des données personnelles pour le compte d'Aurora, l'article 28 du RGPD impose un contrat de sous-traitance`, `Tu remplaces l'annexe par une clause de confidentialité renforcée couvrant contacts et journaux, plus simple à faire signer`],
    1,
    `Contacts nominatifs et journaux de connexion sont des <b>données personnelles</b> traitées pour le compte d'Aurora : l'article 28 impose un contrat précisant l'objet, la durée, les mesures de sécurité, la sous-traitance ultérieure et le sort des données en fin de contrat. Le statut d'opérateur ne l'exonère pas pour ces traitements. Une clause de confidentialité ne couvre pas ces obligations.`),
  explore('budget-6', 'Première clause', `Ouvre le projet de contrat Netalis dans <b>Contrats</b> et ramène la <b>reconduction tacite</b> à 12 mois au plus. Le panneau « Points d'attention » doit perdre une ligne.`, 'Ramène la reconduction tacite à 12 mois au plus', L => !!L.contract && L.contract.renewM <= 12),
  mission('budget-6', 'Avant de signer', 'Ramène le projet de contrat Netalis au prix négocié et à des clauses équilibrées, programme l\'alerte de dénonciation, puis signe.'),
  recap(['Durée ferme, reconduction et préavis se lisent ensemble : 12 mois de reconduction et 3 mois de préavis au plus.', 'Indexation plafonnée, responsabilité d\'au moins 12 mois, crédits de service et résiliation pour manquement.', 'Réversibilité écrite, annexe RGPD (article 28) ; le Data Act supprime les frais de changement de fournisseur cloud au 12 janvier 2027.']) ],
  cards: [
    ['Qu\'est-ce que la durée ferme d\'un contrat ?', 'La période pendant laquelle le client ne peut pas sortir sans payer les mensualités restantes.'],
    ['Pourquoi refuser une reconduction tacite de 36 mois ?', 'Parce qu\'un simple oubli de l\'échéance réengage pour trois ans sans renégociation.'],
    ['Comment protéger un budget contre une indexation Syntec ?', 'Par un plafond annuel de révision (par exemple 3 %) ou par un prix ferme sur toute la durée.'],
    ['Quel est le délai de paiement maximal entre professionnels ?', '60 jours à compter de l\'émission de la facture, ou 45 jours fin de mois si convenu (article L441-10 du Code de commerce).'],
    ['Que peut faire le juge d\'une clause pénale ?', 'La modérer ou l\'augmenter si elle est manifestement excessive ou dérisoire (article 1231-5 du Code civil).'],
    ['Que contient une clause de réversibilité ?', 'Une durée d\'assistance, le maintien du service pendant la transition et la restitution des données et configurations dans un format exploitable.'],
    ['Depuis quand le Data Act supprime-t-il les frais de changement de fournisseur cloud ?', 'Les frais de changement sont totalement interdits à partir du 12 janvier 2027 (le règlement s\'applique depuis le 12 septembre 2025).'],
    ['Qu\'est-ce qu\'un crédit de service ?', 'Une remise sur la redevance quand l\'engagement de disponibilité n\'est pas tenu, par paliers : plus la disponibilité baisse, plus le crédit monte.'],
  ] },

// =================================================================== 7
{ id: 'c7', name: 'Chapitre 7', title: 'Niveaux de service', mins: 40,
  pitch: '« 99,93 %, engagement tenu », dit le rapport. Le soir du derby, la billetterie était pourtant à terre. Les minutes vont trancher.',
  learn: ['Distinguer SLA, SLO, SLI et OLA', 'Convertir un pourcentage de disponibilité en minutes', 'Appliquer les exclusions d\'un contrat et calculer un crédit de service', 'Calculer la disponibilité d\'une chaîne de composants'],
  scenes: [
  say('SLA, SLO, SLI, OLA', `<div class="idgrid"><div><b>SLI</b><span><i>Service Level Indicator</i>. L'indicateur mesuré : minutes de disponibilité, temps de réponse, délai de rétablissement.</span></div><div><b>SLO</b><span><i>Service Level Objective</i>. L'objectif fixé sur cet indicateur : 99,9 % par mois, rétablissement en 4 h.</span></div><div><b>SLA</b><span><i>Service Level Agreement</i>. L'accord avec un client (ou un fournisseur avec toi), qui reprend des SLO et y attache des conséquences : crédits, pénalités, résiliation.</span></div><div><b>OLA</b><span><i>Operational Level Agreement</i>. L'accord <b>interne</b> entre deux équipes d'Aurora, qui permet de tenir le SLA promis aux utilisateurs.</span></div></div><p>Un SLA sans définition précise de la mesure (période, plage horaire, exclusions) et sans conséquence n'est qu'une promesse.</p>`),
  quiz(`Pari : un engagement de 99,9 % de disponibilité mensuelle autorise combien d'indisponibilité sur un mois de 30 jours ?`,
    [`Environ 8 h 45, soit 0,1 % d'une année`, `Environ 43 minutes`, `Environ 4 minutes`],
    1,
    `Un mois de 30 jours compte 43 200 minutes ; 0,1 % de 43 200 = <b>43,2 minutes</b>. 8 h 45 (525,6 minutes) est le budget d'une année entière à 99,9 % : l'erreur de période est fréquente. 4 minutes correspondent à 99,99 % sur un mois.`,
    { try: true }),
  say('Les neuf en minutes', `<pre class="cfgx">Disponibilité   Mois de 30 j    Mois de 31 j    Année (365 j)
99 %            432 min         446,4 min       87,6 h
99,5 %          216 min         223,2 min       43,8 h
99,9 %          43,2 min        44,64 min       8 h 45 min 36 s
99,95 %         21,6 min        22,32 min       4 h 22 min 48 s
99,99 %         4,32 min        4,46 min        52 min 34 s</pre><p>Ce budget d'indisponibilité est aussi appelé <b>budget d'erreur</b>. La période de mesure change tout : un SLA mensuel est plus exigeant qu'un SLA annuel au même pourcentage, car une panne de 3 heures « épuise » le mois sans pouvoir être diluée sur l'année.</p>`),
  game('bgNines', 'Les neuf en minutes', 'Calcule, puis lis la jauge du budget d\'erreur.', { rounds: [
    { p: 'Hébergement de la billetterie, novembre', kind: 'min', target: 99.9, days: 30, w: 'Moins de trois quarts d\'heure par mois : une seule bascule manuelle tardive suffit à le dépasser.' },
    { p: 'Liaison fibre, décembre', kind: 'min', target: 99.95, days: 31, w: 'Sur un mois de 31 jours, le budget est un peu plus large qu\'en novembre.' },
    { p: 'Novembre chez Nuvalia : 224 minutes d\'indisponibilité comptées', kind: 'avail', target: 99.9, days: 30, down: 224, w: 'Loin des 99,93 % du rapport de l\'hébergeur.' },
    { p: 'Crédit dû pour novembre (redevance de 4 800 € HT)', kind: 'credit', target: 99.9, days: 30, down: 224, tiers: [[99.9, 10], [99.5, 25], [99, 50]], fee: 4800, w: 'On retient le palier le plus favorable atteint : sous 99,5 % mais au-dessus de 99 %.' },
  ] }),
  say('GTI, GTR et ce que mesure le contrat', `<p>Deux garanties de délai, à ne pas confondre :</p><div class="duo"><div><h4>GTI</h4><p>Garantie de temps d'<b>intervention</b> : un technicien commence à travailler dans le délai. Le service peut rester coupé.</p></div><div><h4>GTR</h4><p>Garantie de temps de <b>rétablissement</b> : le service fonctionne de nouveau dans le délai. C'est celle qui compte pour l'utilisateur.</p></div></div><p>Lis toujours trois détails : la <b>plage couverte</b> (heures ouvrées ou 24×7), le <b>point de départ</b> (souvent l'ouverture du ticket chez le fournisseur, pas le début de la panne) et les <b>exclusions</b>. Chez Nuvalia, seules sont exclues les maintenances notifiées au moins <b>72 heures</b> à l'avance, les causes imputables à Aurora et la force majeure.</p>`),
  quiz(`Le 21 novembre, Nuvalia coupe la billetterie 65 minutes pour un correctif de sécurité, annoncé par courriel deux heures avant et qualifié de « maintenance urgente ». Le contrat n'exclut que les maintenances notifiées au moins 72 heures à l'avance. Comment classes-tu l'événement ?`,
    [`Exclu : un correctif de sécurité est une maintenance, et il protège aussi Aurora`, `Exclu au titre de la force majeure : la vulnérabilité, publiée par l'éditeur, ne dépendait pas de l'hébergeur`, `Compté : seule une maintenance notifiée 72 heures avant est exclue, quel que soit le nom qu'on lui donne`],
    2,
    `Le contrat définit l'exclusion par son <b>délai de notification</b>, pas par son intitulé : deux heures ne font pas 72 heures. L'urgence du correctif est réelle, mais elle relève du risque de l'hébergeur. La force majeure suppose un événement imprévisible, irrésistible et extérieur (article 1218 du Code civil) : la publication d'un correctif ne l'est pas pour un hébergeur professionnel.`),
  say('Crédits de service', `<p>Un <b>crédit de service</b> est une réduction de la redevance quand l'engagement n'est pas tenu, par paliers :</p><pre class="cfgx">Disponibilité &lt; 99,9 %   →  10 % de la redevance mensuelle
Disponibilité &lt; 99,5 %   →  25 %
Disponibilité &lt; 99,0 %   →  50 %
Novembre : 99,481 %      →  palier 25 % × 4 800 € = <span class="ok">1 200 € HT</span></pre><p>Trois réalités à connaître. Le crédit est presque toujours <b>plafonné</b> et constitue souvent la seule compensation prévue : il ne rembourse pas le chiffre d'affaires perdu. Il n'est <b>pas automatique</b> : il faut le réclamer, dans un délai fixé par le contrat. Et un crédit ne vaut que si la mesure est la tienne autant que celle du fournisseur : garde ta propre supervision.</p>`),
  say('La chaîne : série et parallèle', `<p>La billetterie dépend de plusieurs composants. Quand ils sont <b>en série</b> (tous nécessaires), les disponibilités se multiplient :</p><pre class="cfgx">Hébergement Nuvalia       99,9 %
Liaison fibre Netalis      99,9 %
Pare-feu fw01 en HA        99,95 %
Chaîne complète  0,999 × 0,999 × 0,9995 = <span class="ok">99,75 %</span>

En parallèle (deux liens redondants à 99 %) : 1 − 0,01 × 0,01 = 99,99 %</pre><p>Tu ne peux pas promettre aux utilisateurs plus que ce que ta chaîne peut tenir. Un SLA interne de 99,9 % sur une chaîne à 99,75 % est intenable dès le premier mois.</p>`),
  quiz(`Antoine réclame un SLA interne de 99,9 % pour la billetterie, « comme l'hébergeur ». La chaîne complète (hébergement, fibre, pare-feu) est à 99,75 %. Que proposes-tu ?`,
    [`Un objectif de 99,7 % : au-dessus de 99,5 % et sous la disponibilité de la chaîne, donc tenable`, `99,9 % comme demandé : les composants dépassent souvent leur engagement contractuel`, `99,99 % pour se donner une marge, en ajoutant un second lien de secours plus tard`],
    0,
    `Promettre plus que la chaîne (99,75 %) revient à manquer son SLA par construction. 99,7 % laisse une marge réaliste. Espérer que les composants fassent mieux que leur contrat n'est pas une méthode. Annoncer 99,99 % avant d'avoir construit la redondance qui le permettrait, c'est inverser l'ordre : on conçoit, on mesure, puis on promet.`),
  explore('budget-7', 'Le relevé de novembre', `Dans <b>Niveaux de service</b>, onglet <b>Relevé et crédit</b>, classe l'événement du <b>26 novembre</b> (enregistrement DNS modifié par erreur par l'équipe d'Aurora) avec le motif qui convient.`, 'Classe l\'erreur DNS du 26 novembre comme cause imputable à Aurora', L => !!L.sla && (L.sla.events.find(e => e.id === 'E4') || {}).cls === 'excl-client'),
  say('Suivre ses fournisseurs', `<p>Signer n'est pas la fin. Pour chaque fournisseur important, Aurora tient une <b>revue fournisseur</b>, chaque trimestre ou au moins chaque année : engagements de service tenus ou non, incidents, crédits réclamés, factures conformes au contrat, échéances à venir.</p><p>On y regarde aussi la <b>dépendance</b>. Un fournisseur qui pèse plus d'un quart du budget informatique tient Aurora : s'il augmente ses prix ou disparaît, tout est touché. On prépare alors sa réversibilité et une solution de rechange, comme pour VMware.</p>`),
  explore('budget-7', 'Qui pèse le plus ?', `Ouvre le menu <b>Fournisseurs</b> (section Achats), puis la fiche du fournisseur qui pèse le plus lourd dans le budget 2027 : sa barre de part est rouge.`, 'Ouvre la fiche du premier fournisseur du budget', L => route(L) === 'vendors/DIST'),
  mission('budget-7', 'Novembre noir chez Nuvalia', 'Classe les cinq événements, réclame le crédit dû, fixe un SLA interne tenable et crée l\'OLA qui fait démarrer la GTR à temps.'),
  recap(['99,9 % sur un mois de 30 jours = 43,2 minutes ; la période de mesure change tout.', 'Seules les exclusions écrites au contrat s\'appliquent ; le crédit se réclame, par palier, dans le délai.', 'En série, les disponibilités se multiplient : un SLA interne ne dépasse jamais la chaîne ; un OLA tient le point de départ de la GTR.']) ],
  cards: [
    ['Quelle différence entre SLA et OLA ?', 'Le SLA est un engagement envers un client (ou d\'un fournisseur envers toi) ; l\'OLA est un accord interne entre équipes qui permet de tenir le SLA.'],
    ['Combien de minutes d\'indisponibilité autorise 99,9 % sur un mois de 30 jours ?', '43,2 minutes (43 200 minutes × 0,1 %).'],
    ['Combien sur une année à 99,9 % ?', '525,6 minutes, soit 8 h 45 min 36 s.'],
    ['Quelle différence entre GTI et GTR ?', 'La GTI garantit le délai d\'intervention ; la GTR garantit le délai de rétablissement du service.'],
    ['Comment calculer la disponibilité de composants en série ?', 'En multipliant leurs disponibilités : 99,9 % × 99,9 % × 99,95 % ≈ 99,75 %.'],
    ['Un crédit de service est-il versé automatiquement ?', 'En général non : il faut le réclamer dans le délai prévu au contrat, et il est souvent plafonné.'],
    ['Que regarde une revue fournisseur ?', 'Les engagements de service tenus, les incidents, les crédits réclamés, la conformité des factures, les échéances, et la dépendance (plus d\'un quart du budget : préparer une alternative).'],
  ] },

// =================================================================== 8
{ id: 'c8', name: 'Chapitre 8', title: 'Suivre et reprévoir', mins: 30,
  pitch: 'Un budget voté en décembre est faux dès février. Le suivre, c\'est savoir dire à tout moment où l\'année va atterrir.',
  learn: ['Distinguer budget, engagé, réalisé et atterrissage', 'Chiffrer un écart annuel au prorata des mois concernés', 'Qualifier une dépense non budgétée en OPEX ou en CAPEX', 'Expliquer chaque écart significatif en une phrase'],
  scenes: [
  say('Budget, engagé, réalisé', `<div class="idgrid"><div><b>Budget</b><span>Ce qui a été voté pour l'exercice, ligne par ligne.</span></div><div><b>Engagé</b><span>Ce qui est commandé ou signé, même pas encore facturé : un bon de commande de 50 400 € pour les hôtes est engagé dès juillet.</span></div><div><b>Réalisé</b><span>Ce qui est facturé et comptabilisé.</span></div><div><b>Reste à engager</b><span>Budget − engagé : ce qu'on peut encore commander sans dépasser la ligne.</span></div><div><b>Atterrissage</b><span>La prévision de fin d'année : réalisé à date + reste à faire, corrigé de tout ce qu'on sait déjà. La refaire en cours d'année, c'est la <b>reprévision</b> : on réajuste, on ne revote pas le budget.</span></div></div><p>La DAF ne te demande pas de deviner l'avenir. Elle te demande de traduire en euros ce que tu sais déjà : un renouvellement moins cher, une hausse de prix, une panne imprévue.</p>`),
  game('pick', 'Engagé, réalisé, reste', 'Ligne formation : budget 8 000 € HT. Deux sessions sont commandées pour 5 200 € ; une seule est déjà facturée, 2 600 €.', { rounds: [
    { p: 'Quel est le réalisé de la ligne ?', o: ['5 200 €', '2 600 €', '8 000 €'], a: 1, w: 'Seule la facture reçue et comptabilisée entre dans le réalisé : 2 600 €. 5 200 € est l\'engagé ; 8 000 € le budget.' },
    { p: 'Combien reste-t-il à engager ?', o: ['2 800 €', '5 400 €', '2 600 €'], a: 0, w: '8 000 − 5 200 = 2 800 €. Le reste à engager part de l\'engagé : la seconde session est commandée, cet argent n\'est plus libre même sans facture (5 400 € l\'oublie). 2 600 € est la facture encore attendue.' },
  ] }),
  say('Le prorata, encore', `<p>Un changement en cours d'année ne joue que sur les mois restants :</p><pre class="cfgx">Microsoft 365 : 31 licences en moins × 20 € × 11 mois  = <span class="ok">−6 820 €</span>   <span class="cm">(janvier facturé sur 300)</span>
Liaisons : (1 900 − 2 150) × 10 mois             = <span class="ok">−2 500 €</span>   <span class="cm">(depuis le 1er mars)</span>
Électricité : 292 € × 30 % × 9 mois              = <span class="ko">+788,40 €</span>  <span class="cm">(avril à décembre)</span>
VMware : (230 − 190) × 96 cœurs                 = <span class="ko">+3 840 €</span>   <span class="cm">(renouvellement annuel)</span></pre><p>Convention de signe : un écart <b>positif</b> est une dépense en plus, un écart négatif une économie. Et tout écart d'au moins 1 000 € s'accompagne d'une phrase d'explication qui donne sa <b>cause</b> et son <b>calcul</b> : c'est ce qui permet à la DAF de vérifier, puis de décider.</p>`),
  quiz(`Le contrat d'électricité augmente le kWh de 30 % au 1er avril. La ligne énergie de la salle serveurs est budgétée 292 € HT par mois. Quel écart inscris-tu sur l'année ?`,
    [`+1 051,20 €, soit 30 % des douze mois budgétés`, `+87,60 €, soit 30 % d'un seul mois de 292 €`, `+788,40 €, soit 30 % des neuf mois d'avril à décembre`],
    2,
    `La hausse ne joue que d'avril à décembre : 292 × 0,30 × 9 = <b>788,40 €</b>. Appliquer 30 % à l'année entière (1 051,20 €) surestime l'écart de trois mois déjà payés à l'ancien tarif. 87,60 € n'est que l'effet mensuel : il faut le multiplier par le nombre de mois concernés.`),
  game('pick', 'Écarts au prorata', 'Chiffre l\'effet sur l\'exercice 2027.', { rounds: [
    { p: 'Un abonnement EDR de 400 agents à 38 € HT par an passe à 430 agents au 1er juillet (le complément est facturé au prorata). Écart 2027 ?', o: ['+1 140 €', '+570 €', '+95 €'], a: 1, w: '30 agents × 38 € × 6 ÷ 12 = 570 €. Le coût annuel complet (1 140 €) ne sera atteint qu\'en 2028.' },
    { p: 'Le loyer des copieurs (310 € HT par mois) baisse de 40 € au 1er octobre après renégociation. Écart 2027 ?', o: ['−120 €', '−480 €', '−40 €'], a: 0, w: '40 € × 3 mois (octobre à décembre) = 120 € d\'économie.' },
    { p: 'Trois hôtes budgétés 14 500 € HT passent à 16 800 € HT chacun. Écart CAPEX 2027 ?', o: ['+2 300 €', '+6 900 €', '+8 280 €'], a: 1, w: '3 × 2 300 = 6 900 € HT. Un investissement se budgète à son coût d\'acquisition total, sans prorata. 2 300 € oublie la quantité ; 8 280 € est le montant TTC, alors que le budget se tient hors taxes.' },
  ] }),
  say('Dépense non prévue : qualifier avant d\'additionner', `<p>Deux imprévus en avril : un commutateur de la tribune Nord remplacé en urgence (2 900 € HT, utilisé 5 ans) et une prestation de réponse à incident après la compromission d'un compte (14 500 € HT).</p><p>Avant d'additionner, on <b>qualifie</b> : le commutateur est un bien durable de plus de 500 € HT, c'est un <b>investissement hors budget</b> (CAPEX), qu'il faut aussi immobiliser (fiche, mise en service le 9 avril). La réponse à incident est une prestation consommée : <b>charge hors budget</b> (OPEX). Additionner les deux dans un seul « dépassement » de 17 400 € mélange encore une fois les natures, exactement l'erreur du tableur de Karim.</p>`),
  explore('budget-8', 'L\'atterrissage ligne par ligne', `Ouvre <b>Suivi et reprévision</b>, puis l'onglet <b>Atterrissage par ligne</b> : chaque ligne y montre le budget, les écarts saisis et la colonne d'explication.`, 'Ouvre l\'onglet Atterrissage par ligne', L => route(L) === 'var/lines'),
  game('match', 'Qui va où ?', 'Associe chaque information à son traitement dans la reprévision.', { pairs: [
    ['Renouvellement Microsoft 365 à 269 licences', 'Écart favorable sur la ligne B01, au prorata'],
    ['Commutateur remplacé en urgence', 'CAPEX hors budget et nouvelle immobilisation'],
    ['Réponse à incident de sécurité', 'OPEX hors budget'],
    ['Hausse du devis des hôtes', 'Écart défavorable CAPEX sur la ligne B07'],
    ['Bascule sur le contrat Netalis en mars', 'Écart favorable sur la ligne B12, dix mois'],
  ] }),
  quiz(`Claire Dubois parcourt l'atterrissage. Quelle explication d'écart lui est réellement utile pour la ligne VMware (+3 840 €) ?`,
    [`« Pont VMware facturé 230 € par cœur au lieu de 190 €, 96 cœurs, tarif partenaire Broadcom »`, `« Hausse fournisseur indépendante de notre volonté, à surveiller »`, `« Écart conforme aux tendances du marché de la virtualisation en 2027 »`],
    0,
    `Une bonne explication donne la <b>cause</b> et le <b>calcul</b> : la DAF peut vérifier et décider. « Indépendante de notre volonté » ne dit rien de la cause ni du montant. « Conforme aux tendances » est une justification, pas une explication : elle ne permet ni de vérifier ni d'anticiper l'an prochain.`),
  recap(['Atterrissage = réalisé à date + reste à faire, corrigé de tout ce qu\'on sait déjà.', 'Un changement en cours d\'année se chiffre au prorata des mois restants.', 'Une dépense imprévue se qualifie (OPEX ou CAPEX) avant d\'être additionnée, et chaque écart significatif s\'explique.']) ],
  cards: [
    ['Qu\'est-ce que l\'engagé dans un suivi budgétaire ?', 'Ce qui est commandé ou signé mais pas encore facturé.'],
    ['Qu\'est-ce que l\'atterrissage ?', 'La prévision de dépense de fin d\'exercice : réalisé à date plus reste à faire, corrigé des informations connues.'],
    ['Comment chiffrer une baisse de 250 € par mois effective au 1er mars ?', '250 € × 10 mois = 2 500 € d\'économie sur l\'exercice.'],
    ['Comment traiter un commutateur de 2 900 € HT acheté hors budget ?', 'En CAPEX hors budget, avec création de sa fiche d\'immobilisation à sa date de mise en service.'],
    ['Que doit contenir l\'explication d\'un écart ?', 'Sa cause et son calcul, pour que la DAF puisse vérifier et décider.'],
    ['Comment calcule-t-on le reste à engager d\'une ligne ?', 'Budget moins engagé (ce qui est commandé ou signé), et non budget moins réalisé.'],
  ] },

// =================================================================== 9
{ id: 'c9', name: 'Chapitre 9', title: 'Sur site, cloud ou SaaS', mins: 30,
  pitch: 'Le cloud ne rend pas l\'informatique moins chère : il la rend variable. Ce qui change, c\'est qui pilote la facture, et quand.',
  learn: ['Comparer les profils de coût sur site, IaaS et SaaS', 'Appliquer les leviers de base du FinOps', 'Repérer les coûts cachés : trafic sortant, licences inactives, sortie', 'Lire un scénario cloud dans une étude de coût complet'],
  scenes: [
  say('Trois façons de payer la même chose', `<div class="idgrid"><div><b>Sur site</b><span>Investissement initial (hôtes, stockage) amorti sur 5 ans, plus licences, maintenance, énergie et temps d'administration. Coût prévisible, capacité fixe.</span></div><div><b>IaaS</b><span>Aucun matériel : une facture de consommation (calcul, stockage, trafic sortant), mensuelle et variable. Les licences et l'administration des systèmes restent à ta charge.</span></div><div><b>SaaS</b><span>Un abonnement par utilisateur ou par volume : l'éditeur gère tout. Coût lisible, mais dépendance forte et sortie à préparer.</span></div></div><p>Côté comptabilité, IaaS et SaaS sont des <b>charges</b> : ils font passer de la dépense du CAPEX vers l'OPEX. C'est un changement de profil, pas une économie en soi.</p>`),
  say('Le cloud est élastique, pas bon marché', `<p>Le paiement à l'usage récompense ceux qui <b>éteignent</b> et <b>dimensionnent</b>. Trois leviers couvrent l'essentiel des économies :</p><ol class="must"><li><b>Extinction programmée</b> : un environnement de test qui tourne 24 h/24 alors qu'il sert 60 heures par semaine paie près de trois fois son usage réel.</li><li><b>Engagements</b> : réservations ou plans d'économies sur 1 ou 3 ans, pour la charge stable, contre une remise importante.</li><li><b>Dimensionnement</b> : des machines taillées sur la consommation mesurée, pas sur l'ancien serveur physique.</li></ol><p>Et un coût souvent oublié : le <b>trafic sortant</b> (egress), facturé au volume quand les données quittent le fournisseur, notamment au moment d'en sortir.</p>`),
  quiz(`Les environnements cloud de test et de PRA coûtent 900 € HT par mois et tournent 24 h/24. Les tests n'ont lieu qu'en heures ouvrées. Quelle mesure FinOps appliques-tu en premier ?`,
    [`Engager les environnements sur trois ans pour obtenir la plus forte remise`, `Programmer l'extinction automatique des environnements de test hors heures ouvrées`, `Rapatrier les environnements sur site pour supprimer la facture mensuelle`],
    1,
    `Payer à l'heure des machines qui ne servent pas est le gaspillage le plus fréquent : une planification d'arrêt le supprime sans risque. S'engager trois ans sur des ressources sous-utilisées fige le gaspillage avec une remise. Rapatrier sur site demande des hôtes, de l'énergie et du temps : c'est une décision de TCO, pas une mesure rapide. Attention seulement à exclure du planning ce qui doit rester allumé pour le PRA.`),
  game('sort', 'Qui paie quoi ?', 'Range chaque poste dans le modèle où il apparaît en propre.', { cats: ['Sur site', 'IaaS', 'SaaS'], items: [
    ['Amortissement des hôtes de virtualisation', 0, 'Un investissement que seul le modèle sur site porte.'],
    ['Énergie et climatisation de la salle serveurs', 0, 'En IaaS comme en SaaS, elle est incluse dans le prix du fournisseur.'],
    ['Facture à l\'heure des machines virtuelles', 1, 'Le principe même de l\'IaaS : payer le calcul consommé.'],
    ['Trafic sortant facturé au gigaoctet', 1, 'Typique de l\'IaaS, et coût majeur au moment de la sortie.'],
    ['Abonnement par utilisateur et par mois', 2, 'Le modèle de facturation du SaaS.'],
    ['Licences de comptes inactifs jamais retirées', 2, 'Le gaspillage typique du SaaS : on paie des sièges vides.'],
  ] }),
  say('FinOps en trois mots', `<p>La FinOps Foundation décrit la gestion financière du cloud en trois phases qui tournent en boucle : <b>informer</b> (rendre la dépense visible, l'attribuer par étiquettes à un service ou un projet), <b>optimiser</b> (extinction, dimensionnement, engagements) et <b>opérer</b> (budgets, alertes, revue mensuelle avec les équipes).</p><p>Deux pratiques en découlent. Le <b>showback</b> montre à chaque service ce qu'il consomme ; le <b>chargeback</b> le lui refacture. Chez Aurora, un simple showback mensuel par environnement suffit déjà à faire baisser la facture : ce qui est visible est rarement gaspillé longtemps.</p>`),
  explore('budget-3', 'Le scénario cloud', `Dans <b>Coût complet (TCO)</b>, ouvre l'onglet du scénario <b>C</b> (IaaS) et repère le poste de consommation : est-il saisi par mois ou par an ?`, 'Ouvre le scénario C de l\'étude', L => route(L) === 'tco/C'),
  say('SaaS : coût par utilisateur et sortie', `<p>Un SaaS se pilote par trois chiffres : le <b>prix par utilisateur</b>, le <b>nombre de sièges payés</b> comparé au nombre de comptes actifs, et le <b>coût de sortie</b> (export des données, format, délai, accompagnement). Le premier est sur le devis ; les deux autres demandent un rapport d'utilisation régulier et une clause de réversibilité.</p><p>Comme pour Microsoft 365 en NCE, la plupart des éditeurs n'autorisent la baisse du nombre de sièges qu'à l'échéance : la revue des comptes se planifie <b>avant</b> chaque renouvellement.</p>`),
  quiz(`Le logiciel de billetterie passe en SaaS chez son éditeur. Quelle clause demandes-tu en priorité avant de signer ?`,
    [`Une remise de lancement sur la première année, pour absorber le coût de la double exploitation pendant la bascule`, `Une clause de réversibilité : export complet des données (billets, clients, historiques) dans un format exploitable, avec assistance et délai`, `Un engagement ferme de cinq ans, en échange d'un prix par utilisateur bloqué sans indexation sur toute la durée`],
    1,
    `Les données de billetterie appartiennent à Aurora : sans <b>réversibilité</b> écrite, changer d'éditeur peut devenir impossible ou très coûteux. Le Data Act renforce ces droits pour les services cloud, mais une clause précise reste indispensable. Une remise de lancement allège une année mais ne protège de rien le jour où il faut partir. Un engagement de cinq ans fige le prix mais aussi la dépendance, ce qui aggrave le risque au lieu de le traiter.`),
  recap(['IaaS et SaaS déplacent la dépense du CAPEX vers l\'OPEX : un changement de profil, pas une économie automatique.', 'FinOps : informer, optimiser, opérer ; éteindre, dimensionner et s\'engager sur la charge stable.', 'Coûts cachés : trafic sortant, sièges inactifs, sortie ; la réversibilité se négocie avant de signer.']) ],
  cards: [
    ['En comptabilité, comment se traite un abonnement IaaS ou SaaS ?', 'Comme une charge de l\'exercice (OPEX).'],
    ['Quelles sont les trois phases du FinOps ?', 'Informer, optimiser, opérer.'],
    ['Qu\'est-ce que l\'egress dans une facture cloud ?', 'Le trafic sortant, facturé au volume quand les données quittent le fournisseur.'],
    ['Quelle différence entre showback et chargeback ?', 'Le showback montre à chaque service sa consommation ; le chargeback la lui refacture.'],
    ['Quel est le levier FinOps le plus simple sur des environnements de test ?', 'L\'extinction programmée hors des heures d\'utilisation.'],
  ] },

// =================================================================== 10
{ id: 'c10', name: 'Chapitre 10', title: 'Arbitrer et convaincre', mins: 30,
  pitch: 'Quand l\'année dérape, la direction attend trois choses : des chiffres justes, des options réalistes et une recommandation.',
  learn: ['Choisir des mesures d\'économie réalisables qui ne touchent pas aux lignes protégées', 'Présenter les voies possibles et en recommander une', 'Rédiger un message de synthèse chiffré et honnête', 'Structurer une note d\'arbitrage pour une direction'],
  scenes: [
  say('Ce que la direction attend', `<p>Une revue budgétaire n'est pas un examen : c'est un moment de décision. Gérard Blanc, le directeur général, et Claire Dubois veulent savoir <b>où l'année va atterrir</b>, <b>pourquoi</b>, et <b>ce que tu proposes</b>.</p><p>Deux postures échouent toujours. Le « tout va bien » qui cache un dépassement découvert en novembre ; et la demande de rallonge sans chiffre ni effort préalable. La posture attendue d'un responsable : le constat chiffré, les causes, les options avec leurs risques, et une recommandation assumée.</p>`),
  say('Les mauvaises économies', `<p>Toutes les économies ne se valent pas. Trois familles sont à écarter :</p><ol class="must"><li><b>Les lignes protégées</b> : sécurité (support du pare-feu, EDR, sauvegarde immuable) et formation sanctuarisée. Suspendre le support du pare-feu économise 9 800 € et expose tout le SI.</li><li><b>Les économies irréalisables</b> : retirer en juillet des licences d'un abonnement NCE annuel. Le contrat ne le permet pas ; l'économie n'existera jamais.</li><li><b>Celles qui cassent un projet</b> : reporter les hôtes à 2028 libère beaucoup de CAPEX, mais empêche la migration vers Proxmox VE avant la fin du pont et force à racheter une année de VMware.</li></ol>`),
  game('pick', 'Garder ou écarter ?', 'Pour chaque option d\'économie proposée, tranche.', { rounds: [
    { p: 'Support de la baie de stockage : passer de 4 h 24×7 à J+1 ouvré pour six mois. La baie est redondée et sauvegardée hors site.', o: ['Garder : risque mesuré et accepté', 'Écarter : ligne protégée', 'Écarter : irréalisable'], a: 0, w: 'Double contrôleur et sauvegarde hors site : le risque est réel mais maîtrisé, et Karim l\'accepte pour six mois.' },
    { p: 'Retirer dès juillet 25 licences F3 des saisonniers partis (abonnement NCE annuel).', o: ['Garder : économie immédiate', 'Écarter : ligne protégée', 'Écarter : irréalisable en cours d\'engagement'], a: 2, w: 'En NCE, la quantité ne baisse qu\'au renouvellement. L\'économie se prépare pour février, pas pour juillet.' },
    { p: 'Suspendre le support et les abonnements de sécurité du pare-feu jusqu\'en janvier.', o: ['Garder : le pare-feu fonctionne sans support', 'Écarter : ligne protégée, risque élevé', 'Écarter : irréalisable'], a: 1, w: 'Sans abonnements, plus de mises à jour de signatures ni d\'échange matériel sur l\'équipement qui protège tout le système d\'information.' },
  ] }),
  say('Trois voies, une recommandation', `<p>Une note d'arbitrage expose les <b>voies possibles</b>, même celles que tu ne recommandes pas, pour que la direction décide en connaissance de cause :</p><div class="idgrid"><div><b>Rallonge</b><span>Demander un complément de budget : simple, mais reporte l'effort sur le reste de l'entreprise.</span></div><div><b>Report</b><span>Décaler un investissement à 2028 : soulage le CAPEX, mais casse la migration et rachète une année de VMware.</span></div><div><b>Plan d'économies ciblé</b><span>Options réalisables, hors lignes protégées, qui ramènent OPEX et CAPEX dans le budget voté.</span></div></div><p>Puis une recommandation claire, et le message de synthèse : <b>combien</b>, <b>pourquoi</b>, <b>quelles mesures</b>, <b>quel résultat</b>.</p>`),
  quiz(`Quel message de synthèse envoies-tu à la DAF et au directeur général ?`,
    [`« Le budget 2027 est tenu, aucun point d'attention » : les mesures d'économie compensent déjà les écarts`, `« L'informatique a besoin d'une rallonge d'environ 20 000 € pour finir l'année », avec la liste des imprévus en annexe`, `Le dépassement avant mesures, ses causes, les mesures retenues hors sécurité et formation, et l'atterrissage final`],
    2,
    `La direction doit voir le dépassement <b>et</b> la façon dont tu le résorbes : c'est ce qui crée la confiance. « Tout va bien » cache des imprévus (incident de sécurité, hausse des hôtes) que la direction doit connaître. La rallonge sans chiffre précis ni effort préalable reporte le problème sur les autres services et ne propose rien.`),
  explore('budget-8', 'Les options sur la table', `Ouvre l'onglet <b>Options d'économie</b> de la revue de mi-année et lis les neuf options : repère celles qui touchent une ligne protégée.`, 'Ouvre l\'onglet Options d\'économie', L => route(L) === 'var/options'),
  game('order', 'La note d\'arbitrage', 'Remets les parties de la note dans l\'ordre où la direction doit les lire.', { items: [
    'Constat chiffré : atterrissage avant mesures',
    'Causes des écarts, ligne par ligne',
    'Voies possibles et leurs risques',
    'Recommandation et mesures retenues',
    'Atterrissage après mesures',
    'Décision attendue de la direction',
  ] }),
  quiz(`Pour couvrir 9 800 € d'écart CAPEX, quelle option retiens-tu ?`,
    [`Reporter les hôtes à 2028 : l'économie de 50 400 € couvre largement l'écart`, `Des hôtes reconditionnés avec garantie constructeur de 3 ans : −9 900 € pour le même modèle d'une génération de moins`, `Des hôtes neufs limités à 512 Go de mémoire au lieu de 768 Go : −4 800 €, extensibles plus tard si la migration l'exige`],
    1,
    `Les hôtes reconditionnés couvrent l'écart (9 900 € ≥ 9 800 €) sans compromettre la migration, avec une garantie équivalente. Le report libère beaucoup, mais il bloque la migration avant la fin du pont VMware et oblige à racheter une année de souscription : l'économie CAPEX se transforme en dépense OPEX. La limitation mémoire ne couvre pas l'écart et fragilise le projet.`),
  recap(['On écarte les économies sur les lignes protégées, les économies irréalisables et celles qui cassent un projet.', 'Une note d\'arbitrage expose toutes les voies, recommande, et dit quelle décision est attendue.', 'Le message de synthèse donne le dépassement, ses causes, les mesures et l\'atterrissage final.']) ],
  cards: [
    ['Quelles économies écarter d\'office ?', 'Celles qui touchent les lignes protégées, celles qui sont irréalisables au regard des contrats, et celles qui compromettent un projet engagé.'],
    ['Pourquoi exposer aussi les voies qu\'on ne recommande pas ?', 'Pour que la direction décide en connaissance de cause, et voie pourquoi la recommandation est la meilleure.'],
    ['Que contient un bon message de synthèse budgétaire ?', 'Le dépassement avant mesures, ses causes, les mesures retenues et l\'atterrissage après mesures.'],
    ['Pourquoi reporter les hôtes à 2028 est-il une fausse économie pour Aurora ?', 'Parce que la migration vers Proxmox VE ne pourrait pas se faire avant la fin du pont VMware : il faudrait racheter une année de souscription.'],
    ['Qu\'est-ce qu\'une ligne protégée ?', 'Une ligne que la direction a sanctuarisée (sécurité, formation) et qu\'on ne réduit pas pour tenir le budget.'],
  ] },

// =================================================================== 11
{ id: 'c11', name: 'Finale', title: 'La revue de mi-année', mins: 52,
  pitch: 'Juin 2027. Sept informations, deux imprévus, un budget voté : à toi de faire atterrir l\'année et de la défendre.',
  learn: ['Traduire des informations en écarts chiffrés sur les bonnes lignes', 'Immobiliser une dépense hors budget', 'Composer un plan d\'économies sain qui ramène OPEX et CAPEX dans le budget', 'Soumettre une note d\'arbitrage complète à la direction'],
  scenes: [
  say('Lundi 7 juin 2027', `<p>Six mois ont passé. La migration vers Proxmox VE avance, le contrat Netalis tourne depuis mars, Nuvalia a versé son crédit. Claire Dubois réunit la direction jeudi pour la <b>revue budgétaire de mi-année</b>.</p><p>Dans ta boîte : le renouvellement Microsoft 365 à 269 licences, la hausse de l'électricité, le nouveau tarif du pont VMware, la bascule Netalis, un commutateur remplacé en urgence un soir de match, la facture de la réponse à incident d'avril et le devis actualisé des hôtes, frappé par la pénurie de mémoire vive.</p><p>Tout ce que tu as appris cette année sert maintenant : natures, prorata, immobilisation, contrats, arbitrage.</p>`),
  quiz(`Premier message : Microsoft 365 renouvelé le 1er février à 269 licences Business Premium au lieu de 300, à 20 € HT par utilisateur et par mois ; janvier a été facturé sur 300. Quel écart sur la ligne B01 ?`,
    [`−6 820 €, soit 31 licences × 20 € × 11 mois`, `−7 440 €, soit 31 licences × 20 € × 12 mois`, `−620 €, soit l'économie d'un seul mois sur 31 licences`],
    0,
    `Le renouvellement joue de février à décembre : <b>11 mois</b>. 31 × 20 × 11 = 6 820 € d'économie. Douze mois oublient que janvier a été facturé sur 300 licences. 620 € n'est que l'effet mensuel, à multiplier par la durée concernée.`),
  say('Ta méthode', `<ol class="must"><li><b>Traduire</b> chaque information en écart annuel, sur la bonne ligne, au prorata. Les imprévus vont en hors budget, qualifiés OPEX ou CAPEX.</li><li><b>Immobiliser</b> le commutateur : fiche à 2 900 € HT, mise en service le 9 avril 2027, 5 ans.</li><li><b>Expliquer</b> chaque écart d'au moins 1 000 € en une phrase : cause et calcul.</li><li><b>Composer</b> un plan d'économies sain : écart OPEX de 9 808,40 €, écart CAPEX de 9 800 €. Pas de ligne protégée, pas d'option irréalisable, rien qui bloque la migration.</li><li><b>Soumettre</b> la note : trois voies, recommandation du plan d'économies, message chiffré, DAF en destinataire.</li></ol>`),
  game('order', 'Avant jeudi', 'Remets les étapes de ta revue dans l\'ordre.', { items: [
    'Traduire chaque information en écart sur la bonne ligne',
    'Qualifier et immobiliser les dépenses hors budget',
    'Expliquer chaque écart d\'au moins 1 000 €',
    'Choisir les options d\'économie réalisables',
    'Vérifier les marges OPEX et CAPEX',
    'Soumettre la note d\'arbitrage à la DAF',
  ] }),
  mission('budget-8', 'Boss : la revue de mi-année', 'Chiffre, qualifie, explique, arbitre et soumets : l\'exercice 2027 doit atterrir dans le budget voté.'),
  say('Ce que tu sais faire maintenant', `<p>En six mois, tu as fait ce qu'on attend d'un responsable d'infrastructure face à l'argent :</p><div class="idgrid"><div><b>Prévoir</b><span>Un budget hors taxes, aux bonnes natures, aux bons comptes.</span></div><div><b>Étaler</b><span>Des amortissements justes, depuis la mise en service.</span></div><div><b>Comparer</b><span>Des options sur leur coût complet, puis sur leur risque.</span></div><div><b>Acheter</b><span>Une consultation traçable, une négociation propre.</span></div><div><b>S'engager</b><span>Des contrats relus, des échéances tenues, une sortie prévue.</span></div><div><b>Exiger</b><span>Des SLA mesurés en minutes, des crédits réclamés, des OLA qui tiennent.</span></div></div><p>Et surtout : dire la vérité chiffrée à la direction, avec une solution.</p>`),
  quiz(`Dernière question de Gérard Blanc en réunion : « Pourquoi ne pas avoir simplement demandé une rallonge ? C'était plus rapide. » Que réponds-tu ?`,
    [`Parce que la DAF refuse par principe toute rallonge en cours d'exercice : la règle figure dans la procédure budgétaire`, `Parce qu'une rallonge aurait fait apparaître un dépassement que la direction n'avait pas à connaître`, `Parce que des économies réalisables existaient hors sécurité et formation : le plan tient le budget voté sans charger les autres services`],
    2,
    `La rallonge reste une voie légitime, exposée dans la note ; elle n'est simplement pas la meilleure quand un plan d'économies sain couvre les écarts. Rien n'indique un refus de principe de la DAF. Et cacher le dépassement à la direction est exactement ce que la note évite : le constat chiffré figure en tête.`),
  recap(['Chaque information devient un écart chiffré, au prorata, sur la bonne ligne et à la bonne nature.', 'Les imprévus se qualifient et s\'immobilisent quand ce sont des biens durables.', 'Une note d\'arbitrage honnête expose tout, recommande et laisse la direction décider.']) ],
  cards: [
    ['Quels sont les écarts OPEX et CAPEX à couvrir à la revue de mi-année d\'Aurora ?', '9 808,40 € en OPEX et 9 800 € en CAPEX avant mesures.'],
    ['Quelles options d\'économie sont saines dans la revue de mi-année ?', 'P1 (support de la baie en J+1 ouvré), P2 (bons d\'intervention Wi-Fi), P3 (extinction du cloud de test) et P7 (hôtes reconditionnés).'],
    ['Pourquoi l\'écart Microsoft 365 porte-t-il sur 11 mois ?', 'Parce que le renouvellement à 269 licences prend effet au 1er février et que janvier a été facturé sur 300.'],
    ['Quelle immobilisation créer pour le commutateur de la tribune Nord ?', 'Compte 2183, base 2 900 € HT, mise en service le 9 avril 2027, linéaire sur 5 ans.'],
    ['Quelle recommandation porte la note d\'arbitrage ?', 'Le plan d\'économies ciblé, après exposition des trois voies (rallonge, report, plan).'],
  ] },
];
})(typeof window !== 'undefined' ? window : globalThis);
