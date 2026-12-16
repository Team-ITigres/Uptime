/* Uptime · Budget et achats — missions (window.LABS). Cours de pilotage 100 % console : solutionSteps + solve(L, api).
   Chaque objectif relit l'état réel de l'outil « Pilotage IT » (lignes, immobilisations, scénarios, contrats, relevé SLA), jamais la frappe. */
(function (G) {
'use strict';
const B = G.BG, Q = B.q; const { near, DT } = B.util;
const act = (L, op, a) => B.act(L, op, a);
const LRAR = 'Lettre recommandée avec accusé de réception';

// ---------------------------------------------------------------- valeurs de référence des objectifs (comparées à ce que le modèle recalcule)
const REF = {
  opex: 236084, capex: 234000,                         // budget 2027 corrigé, HT
  dot: { pc: 31500, core: 4725, hosts: 2900, bill: 4000 }, dotTotal: 56525,
  tco: { A: 262620, B: 259360, C: 382500 },
  slaCounted: 224, slaCredit: 1200,
  nego: { monthly: 1900, fas: 0, total: 68400 },
};

// ---------------------------------------------------------------- solutions (réutilisées comme état de départ des missions suivantes)
function S1(L) {
  for (const id of ['B01', 'B02', 'B03']) act(L, 'bl.set', { id, patch: { nature: 'OPEX', acct: '651' } });
  for (const id of ['B05', 'B06']) act(L, 'bl.set', { id, patch: { nature: 'OPEX', acct: '6063' } });
  act(L, 'bl.toHT', { id: 'B08' });
  act(L, 'bl.set', { id: 'B09', patch: { nature: 'CAPEX', acct: '2183', attach: 'B08' } });
  act(L, 'bl.set', { id: 'B14', patch: { nature: 'CAPEX', acct: '205' } });
  act(L, 'bl.submit', {});
}
function S2(L) {
  act(L, 'asset.add', { label: 'Lot de 120 PC portables', acct: '2183', qty: 120, base: 126000, start: '2027-04-01', years: 3, mode: 'lin', src: 'B04' });
  act(L, 'asset.add', { label: 'Cœur de réseau (2 commutateurs + intégration)', acct: '2183', qty: 2, base: 40500, start: '2027-06-01', years: 5, mode: 'lin', src: 'B08' });
  act(L, 'asset.add', { label: '3 hôtes de virtualisation', acct: '2183', qty: 3, base: 43500, start: '2027-09-01', years: 5, mode: 'lin', src: 'B07' });
  act(L, 'asset.add', { label: 'Module contrôle d\'accès (licence perpétuelle)', acct: '205', qty: 1, base: 24000, start: '2027-07-01', years: 3, mode: 'lin', src: 'B14' });
  act(L, 'asset.out', { id: 'IMM-2019-07', date: '2027-06-01', reason: 'Mise au rebut' });
  act(L, 'asset.send', { year: 2027 });
}
function S3(L) {
  act(L, 'tco.item.add', { sc: 'A', item: { label: 'Administration courante (0,3 ETP)', cat: 'Temps humain', kind: 'rec', amount: 21000, from: 2027, to: 2031 } });
  act(L, 'tco.item.add', { sc: 'A', item: { label: 'Énergie de la salle serveurs', cat: 'Énergie', kind: 'rec', amount: 3504, from: 2027, to: 2031 } });
  act(L, 'tco.item.remove', { sc: 'B', id: 'b5' });
  act(L, 'tco.item.add', { sc: 'B', item: { label: 'Temps interne de migration (0,2 ETP)', cat: 'Temps humain', kind: 'once', amount: 14000, year: 2027 } });
  act(L, 'tco.item.add', { sc: 'B', item: { label: 'Pont VMware d\'un an pendant la migration', cat: 'Licences et abonnements', kind: 'once', amount: 18240, year: 2027 } });
  act(L, 'tco.item.set', { sc: 'C', id: 'c2', patch: { amount: 50400 } });
  act(L, 'tco.reco', { reco: 'B', risks: [B.RISKS[0], B.RISKS[1], B.RISKS[2]], note: 'À coût équivalent sur 5 ans, le scénario B supprime l\'exposition aux hausses de l\'éditeur. Risques traités : formation, migration par lots avec retour arrière, pont VMware d\'un an budgété.' });
  act(L, 'tco.present', {});
}
function S4(L) {
  act(L, 'renew.denounce', { id: 'R05', via: LRAR });
  act(L, 'renew.m365', { id: 'R01', qty: 269, term: 'P1Y' });
  act(L, 'renew.m365', { id: 'R02', qty: 100, term: 'P1Y' });
  act(L, 'renew.renew', { id: 'R03', months: 12 });
  act(L, 'renew.cert', { id: 'R06', mode: 'acme', days: 200 });
  act(L, 'renew.auto', { id: 'R07', on: true });
  act(L, 'renew.renew', { id: 'R07', months: 12 });
  act(L, 'renew.renew', { id: 'R08', months: 12 });
  act(L, 'renew.decide', { id: 'R09', decision: 'Migrer vers Windows Server 2025 (projet planifié en janvier, ESU en filet de sécurité)', note: 'SRV-APP02 et SRV-IMP01 migrés avant la fin février.' });
}
function S5(L) {
  act(L, 'rfp.req', { id: 'Q7', must: false });
  for (const id of ['Q2', 'Q3', 'Q4']) act(L, 'rfp.req', { id, must: true });
  for (const [id, w] of [['prix', 40], ['tech', 30], ['svc', 20], ['acc', 10]]) act(L, 'rfp.weight', { id, w });
  act(L, 'rfp.publish', {});
  act(L, 'rfp.conform', { id: 'O1', ok: true });
  act(L, 'rfp.conform', { id: 'O2', ok: false, why: 'Q2 non satisfaite : GTR 4 h limitée aux heures ouvrées' });
  act(L, 'rfp.conform', { id: 'O3', ok: true });
  act(L, 'rfp.conform', { id: 'O4', ok: true });
  act(L, 'rfp.analyze', {});
  act(L, 'rfp.nego', { id: 'O3', ask: 'remise10' });
  act(L, 'rfp.nego', { id: 'O3', ask: 'accept' });
  act(L, 'rfp.nego', { id: 'O3', ask: 'fas' });
  act(L, 'rfp.award', { id: 'O3' });
  act(L, 'rfp.letters', {});
}
function S6(L) {
  const set = (field, value) => act(L, 'ct.set', { field, value });
  set('monthly', 1900); set('fas', 0); set('renewM', 12); set('noticeM', 3); set('indexCap', 3); set('gtr', '4h-24x7');
  set('credits', [[99.9, 10], [99.5, 25], [99, 50]]); set('liabM', 12);
  set('rev', { on: true, months: 3, assist: true, formats: true }); set('dpa', true); set('exit', true);
  act(L, 'ct.alert', { date: '2029-09-03' });
  act(L, 'ct.sign', {});
}
function S7(L) {
  for (const [id, cls] of Object.entries(B.SLA_EXPECT)) act(L, 'sla.classify', { id, cls });
  act(L, 'sla.claim', { amount: 1200, ref: 'Contrat NUVA-2023-07, annexe 2' });
  act(L, 'sla.internal', { target: 99.7 });
  act(L, 'sla.ola', { name: 'Ouverture du ticket opérateur sur coupure de lien', team: 'Réseau et sécurité', delay: 15, hours: '24x7' });
}
const COMMENTS = {
  B01: 'Renouvellement à 269 licences au lieu de 300 depuis le 1er février (31 comptes désactivés).',
  B03: 'Pont VMware facturé 230 € par cœur au lieu de 190 € (tarif partenaire Broadcom).',
  B07: 'Pénurie de mémoire vive : chaque hôte passe de 14 500 € à 16 800 € HT.',
  B12: 'Contrat Netalis à 1 900 € par mois depuis le 1er mars, frais d\'accès offerts.',
  'HB-OPEX': 'Prestation de réponse à incident après la compromission d\'un compte en avril.',
  'HB-CAPEX': 'Commutateur de la tribune Nord remplacé en urgence, hors garantie.',
};
function S8(L) {
  for (const [id, , , , , line, nature, amount] of B.VAR_EVENTS) act(L, 'var.event', { id, line, nature, amount });
  for (const [line, text] of Object.entries(COMMENTS)) act(L, 'var.comment', { line, text });
  for (const id of ['P1', 'P2', 'P3', 'P7']) act(L, 'var.option', { id, on: true });
  act(L, 'asset.add', { label: 'Commutateur d\'accès 48 ports PoE (tribune Nord)', acct: '2183', qty: 1, base: 2900, start: '2027-04-09', years: 5, mode: 'lin' });
  act(L, 'var.note', { patch: { alts: ['rallonge', 'report', 'plan'], reco: 'plan', msg: 'truth', to: ['DAF', 'DG'] } });
  act(L, 'var.submit', {});
}
B.SOLVE = { S1, S2, S3, S4, S5, S6, S7, S8 };

// ---------------------------------------------------------------- aides de vérification
const line = (L, id) => Q.line(L, id) || {};
const cls = (L, id, nature, acct) => line(L, id).nature === nature && line(L, id).acct === acct;
const blErr = L => B.budgetChecks(L).filter(c => c.sev === 'err');
const newAsset = (L, f) => L.assets.list.find(a => /^IMM-2027/.test(a.id) && !a.out && f(a));
const dot27 = a => B.dotation(a, 2027);
const scTot = (L, id) => B.tco(L.tco, Q.sc(L, id)).total;
const scCat = (L, id, cat) => B.tco(L.tco, Q.sc(L, id)).byCat[cat] || 0;
const R = (L, id) => Q.renew(L, id) || {};
const offer = (L, id) => Q.offer(L, id) || {};
const vdone = (L, id, ln, nat, amt) => { const e = Q.vev(L, id); return !!(e && e.done) && e.done.line === ln && (!nat || e.done.nature === nat) && near(e.done.amount, amt, 0.5); };
const optBad = id => { const o = B.VAR_OPTIONS.find(x => x[0] === id); return !o || o[6] || o[7] || !o[8] || o[10]; };
const isBackup = i => /^sauvegarde externalis/i.test(i.label);

// ---------------------------------------------------------------- missions
G.LABS = [
// ===================================================================== 1
{ id: 'budget-1', n: 1, title: 'Le tableur de Karim', level: 'Fondation', mins: 20, tag: 'OPEX, CAPEX, HT, comptes', routers: {}, consoles: ['pilot'], firstWindow: 'c:pilot', console: { start: 'budget' },
  brief: `<p>Lundi 14 décembre 2026. Karim t'a transmis son tableur de budget 2027, importé tel quel dans l'outil <b>Pilotage IT</b>. Le comité budgétaire a lieu vendredi et Claire Dubois, la DAF, refusera tout document qui mélange les natures ou les bases de montant.</p>
  <ul><li>Chaque ligne doit porter une <b>nature</b> (OPEX ou CAPEX) et un <b>compte</b> cohérent avec cette nature.</li>
  <li>Le budget d'Aurora est tenu <b>hors taxes</b> : la TVA est récupérée, elle n'est pas un coût.</li>
  <li>Applique la politique comptable affichée en bas de la page Budget : seuil de 500 € HT par unité, frais accessoires incorporés au coût du bien, abonnements en charges.</li>
  <li>Ne touche ni aux quantités ni aux prix des devis : seuls le classement et la base de saisie sont faux.</li></ul>
  <p>Quand les contrôles de cohérence sont au vert, soumets le budget à la DAF.</p>`,
  objectives: [
    { t: 'Les 21 lignes portent une nature et un compte cohérents (aucune anomalie bloquante)', c: L => L.budget.lines.every(l => l.nature && l.acct) && blErr(L).length === 0 },
    { t: 'B08 (commutateurs de cœur) est exprimée hors taxes : 36 000 € HT', c: L => line(L, 'B08').basis === 'HT' && near(B.lineHT(line(L, 'B08')), 36000, 0.5) },
    { t: 'Écrans (B05) et stations d\'accueil (B06) passent en charges de petit équipement, compte 6063', c: L => cls(L, 'B05', 'OPEX', '6063') && cls(L, 'B06', 'OPEX', '6063') },
    { t: 'L\'abonnement VMware (B03) est une charge 651 ; la licence perpétuelle de billetterie (B14) est immobilisée en 205', c: L => cls(L, 'B03', 'OPEX', '651') && cls(L, 'B14', 'CAPEX', '205') },
    { t: 'La prestation d\'intégration (B09) est incorporée au coût du cœur de réseau : CAPEX 2183, rattachée à B08', c: L => cls(L, 'B09', 'CAPEX', '2183') && line(L, 'B09').attach === 'B08' },
    { t: 'Totaux exacts : OPEX 236 084 € HT et CAPEX 234 000 € HT', c: L => { const t = B.budgetTotals(L); return near(t.OPEX, REF.opex, 0.5) && near(t.CAPEX, REF.capex, 0.5) && !t.none; } },
    { t: 'Le budget 2027 est soumis à la DAF', c: L => L.budget.state === 'Soumis à la DAF' && !!L.budget.submitted && near(L.budget.submitted.opex, REF.opex, 0.5) },
  ],
  hints: [
    'Commence par le panneau <b>Contrôles de cohérence</b> en haut de la page Budget : chaque anomalie renvoie à la ligne concernée. Les lignes B01 et B02 n\'ont ni nature ni compte.',
    'Pose-toi deux questions par ligne. Est-ce un bien ou un droit durable que l\'entreprise <b>possède</b> et utilisera plusieurs années (immobilisation) ? Son prix <b>unitaire</b> dépasse-t-il 500 € HT ? Un écran à 165 € reste une charge, même acheté par 40.',
    'Un abonnement se consomme dans l\'année : c\'est une charge (651 pour les licences et le SaaS), quel que soit son montant. À l\'inverse, une licence <b>perpétuelle</b> est un logiciel acquis : compte 205. La ligne B08 est saisie TTC : ouvre-la et utilise « Convertir en HT (÷ 1,20) ».',
    'Dernier point : l\'intégration (B09) est un frais nécessaire à la mise en service du cœur de réseau. Passe-la en CAPEX 2183 et, dans sa fiche, rattache-la à B08 puis enregistre. Total attendu : OPEX 236 084 €, CAPEX 234 000 €. Bouton <b>Soumettre à la DAF</b>.',
  ],
  solutionSteps: [
    'Budget 2027 : sur B01 et B02 (Microsoft 365), choisis la nature OPEX puis le compte 651.',
    'B03 (abonnement VMware) : OPEX, compte 651. Un abonnement n\'est jamais immobilisé.',
    'B05 et B06 (165 € et 180 € l\'unité) : OPEX, compte 6063, sous le seuil de 500 € HT.',
    'Ouvre B08, clique « Convertir en HT (÷ 1,20) » : 2 × 18 000 = 36 000 € HT.',
    'B09 : nature CAPEX, compte 2183, puis dans la fiche « Rattacher le coût à l\'immobilisation » = B08 et Enregistrer.',
    'B14 (licence perpétuelle) : CAPEX, compte 205.',
    'Vérifie les totaux (OPEX 236 084 €, CAPEX 234 000 €) et clique « Soumettre à la DAF ».',
  ],
  solve: L => S1(L) },

// ===================================================================== 2
{ id: 'budget-2', n: 2, title: 'Le plan d\'amortissement 2027', level: 'Fondation', mins: 25, tag: 'Base, mise en service, prorata, sortie', routers: {}, consoles: ['pilot'], firstWindow: 'c:pilot', console: { start: 'assets' },
  setup: L => S1(L),
  brief: `<p>Le budget est soumis. Paul Leroy, le comptable, te demande maintenant le <b>plan d'amortissement</b> des quatre investissements 2027 pour estimer les dotations de l'exercice (compte 6811).</p>
  <ul><li>Les pièces (commandes, livraisons, procès-verbaux de mise en service) sont en bas de la page <b>Immobilisations</b>.</li>
  <li>Base amortissable = coût d'acquisition <b>hors taxes</b>, frais accessoires inclus.</li>
  <li>L'amortissement linéaire démarre à la <b>mise en service</b>, pas à la commande ni à la livraison. Prorata en base 30/360.</li>
  <li>Durées d'usage d'Aurora : 3 ans pour les postes et les logiciels, 5 ans pour les serveurs et le réseau.</li>
  <li>Les anciens commutateurs de cœur, totalement amortis, partent au rebut le jour de la mise en service des nouveaux : enregistre leur sortie.</li></ul>
  <p>Transmets ensuite le plan 2027 à la comptabilité.</p>`,
  objectives: [
    { t: 'PC portables : 126 000 € HT sur 3 ans, mis en service le 1er avril 2027 (dotation 2027 : 31 500 €)', c: L => !!newAsset(L, a => a.acct === '2183' && near(a.base, 126000, 0.5) && a.years === 3 && a.mode === 'lin' && near(dot27(a), REF.dot.pc, 0.5)) },
    { t: 'Cœur de réseau : base 40 500 € HT (matériel hors taxes + intégration) sur 5 ans, dotation 2027 de 4 725 €', c: L => !!newAsset(L, a => a.acct === '2183' && near(a.base, 40500, 0.5) && a.years === 5 && a.mode === 'lin' && near(dot27(a), REF.dot.core, 0.5)) },
    { t: 'Hôtes de virtualisation : 43 500 € HT sur 5 ans, mis en service le 1er septembre (dotation 2027 : 2 900 €)', c: L => !!newAsset(L, a => a.acct === '2183' && near(a.base, 43500, 0.5) && a.years === 5 && a.mode === 'lin' && near(dot27(a), REF.dot.hosts, 0.5)) },
    { t: 'Module de billetterie : compte 205, 24 000 € HT en linéaire sur 3 ans depuis le 1er juillet (dotation 2027 : 4 000 €)', c: L => !!newAsset(L, a => a.acct === '205' && near(a.base, 24000, 0.5) && a.years === 3 && a.mode === 'lin' && near(dot27(a), REF.dot.bill, 0.5)) },
    { t: 'La sortie des anciens commutateurs de cœur (IMM-2019-07) est enregistrée en 2027', c: L => { const a = Q.asset(L, 'IMM-2019-07'); return !!a && !!a.out && DT.y(a.out) === 2027; } },
    { t: 'Plan 2027 transmis à la comptabilité : 56 525 € de dotations', c: L => !!L.assets.sent && L.assets.sent.y === 2027 && near(L.assets.sent.total, REF.dotTotal, 0.5) && near(B.dotTotal(L, 2027), REF.dotTotal, 0.5) },
  ],
  hints: [
    'Dans « Pièces reçues pour les acquisitions 2027 », le bouton <b>Préparer la fiche</b> pré-remplit le libellé et le compte. La base, la date et la durée restent à ta charge : l\'aperçu du plan se met à jour pendant la saisie.',
    'Trois dates figurent sur chaque pièce. Une seule compte pour le linéaire : celle du <b>procès-verbal de mise en service</b>. Un PC livré en mars mais déployé le 1er avril s\'amortit 9 mois en 2027 : 126 000 ÷ 3 × 270 ÷ 360.',
    'Le cœur de réseau cumule deux pièges : la facture matériel est TTC (43 200 ÷ 1,20 = 36 000 € HT) et l\'intégration de 4 500 € HT fait partie du coût d\'acquisition. Base : 40 500 €. Le module de billetterie est un logiciel : compte 205, linéaire obligatoire.',
    'Ouvre IMM-2019-07, saisis une date de sortie en 2027 (le 1er juin, jour de la bascule) et le motif « Mise au rebut ». Le total des dotations 2027 doit afficher 56 525 € avant de cliquer « Transmettre le plan 2027 à la comptabilité ».',
  ],
  solutionSteps: [
    'Immobilisations → Préparer la fiche « Lot de 120 PC portables » : quantité 120, base 126 000, mise en service 01/04/2027, durée 3, linéaire. Créer.',
    'Cœur de réseau : base 40 500 (36 000 € HT de matériel + 4 500 € d\'intégration), mise en service 01/06/2027, durée 5.',
    '3 hôtes de virtualisation : base 43 500, mise en service 01/09/2027, durée 5.',
    'Module contrôle d\'accès : compte 205, base 24 000, mise en service 01/07/2027, durée 3, linéaire.',
    'Ouvre IMM-2019-07 : sortie de l\'actif au 01/06/2027, motif « Mise au rebut ».',
    'Vérifie « Dotations 2027 : 56 525 € » puis « Transmettre le plan 2027 à la comptabilité ».',
  ],
  solve: L => S2(L) },

// ===================================================================== 3
{ id: 'budget-3', n: 3, title: 'VMware, Proxmox ou le cloud ?', level: 'Intermédiaire', mins: 30, tag: 'Coût complet sur 5 ans', routers: {}, consoles: ['pilot'], firstWindow: 'c:pilot', console: { start: 'tco' },
  setup: L => { S1(L); S2(L); },
  brief: `<p>L'abonnement VMware arrive à échéance le 28 février 2027. Le comité de direction veut une comparaison chiffrée sur <b>5 ans</b> avant de décider. Nathalie Roux a ébauché trois scénarios, mais l'étude est bancale : elle compare des choses qui ne sont pas comparables.</p>
  <ul><li><b>Scénario A</b> : il manque le temps d'administration (0,3 ETP à 70 000 € par an) et l'énergie des hôtes (calcule-la dans l'onglet <i>Calcul de l'énergie</i> : 1,25 kW, PUE 1,6, 0,20 € le kWh).</li>
  <li><b>Scénario B</b> : la sauvegarde externalisée est identique dans les trois scénarios, <b>retire-la</b>. Ajoute le temps interne de migration (0,2 ETP la première année, poste ponctuel) et le <b>pont VMware</b> d'un an (18 240 €, ponctuel en 2027) : on ne migre pas 80 machines virtuelles en deux mois.</li>
  <li><b>Scénario C</b> : le devis IaaS de 4 200 € est <b>mensuel</b>.</li>
  <li>Les données de l'étude sont rappelées en bas de chaque scénario. Garde l'horizon de 5 ans.</li></ul>
  <p>Puis rédige la recommandation et présente-la au comité : à coût équivalent, Karim veut sortir de la dépendance aux hausses tarifaires de l'éditeur, à condition que les risques soient nommés.</p>`,
  objectives: [
    { t: 'Scénario A : temps humain de 21 000 € par an et énergie de 3 504 € par an sur les 5 ans', c: L => near(scCat(L, 'A', 'Temps humain'), 105000, 1) && near(scCat(L, 'A', 'Énergie'), 17520, 1) },
    { t: 'Scénario C : la consommation IaaS est annualisée (50 400 € par an)', c: L => near(scCat(L, 'C', 'Consommation cloud'), 270000, 1) },
    { t: 'Scénario B : le coût identique partout (sauvegarde externalisée) ne fausse plus la comparaison', c: L => !Q.sc(L, 'B').items.some(isBackup) || L.tco.scenarios.every(s => s.items.some(isBackup)) },
    { t: 'Scénario B : migration interne (14 000 € en 2027) et pont VMware (18 240 € en 2027) comptés', c: L => near(scCat(L, 'B', 'Temps humain'), 136500, 1) && near(scCat(L, 'B', 'Licences et abonnements'), 34440, 1) },
    { t: 'Totaux sur 5 ans : A 262 620 €, B 259 360 €, C 382 500 €', c: L => L.tco.horizon === 5 && near(scTot(L, 'A'), REF.tco.A, 1) && near(scTot(L, 'B'), REF.tco.B, 1) && near(scTot(L, 'C'), REF.tco.C, 1) },
    { t: 'Étude présentée au comité : scénario B recommandé, au moins deux risques nommés', c: L => L.tco.state === 'Présentée' && L.tco.reco === 'B' && L.tco.risks.length >= 2 },
  ],
  hints: [
    'La page Comparaison liste des avertissements : un scénario sans temps humain, un hébergement en salle sans énergie, un montant mensuel saisi comme annuel, un poste présent dans un seul scénario. Chacun pointe une vraie erreur de méthode.',
    'Un TCO additionne des coûts <b>annuels</b>. 0,3 ETP × 70 000 € = 21 000 € par an. Énergie : 1,25 kW × 8 760 h × 1,6 × 0,20 € = 3 504 € par an (l\'onglet de calcul peut l\'ajouter directement au scénario A). 4 200 € par mois = 50 400 € par an.',
    'Dans le scénario B, utilise l\'icône corbeille sur « Sauvegarde externalisée », puis ajoute deux postes <b>ponctuels</b> en 2027 : 14 000 € en Temps humain (0,2 ETP) et 18 240 € en Licences et abonnements (pont VMware).',
    'Totaux attendus : A 262 620 €, B 259 360 €, C 382 500 €. L\'écart A/B est de 1,2 % : c\'est le risque qui tranche. Onglet Recommandation : scénario B, coche au moins deux risques (compétences, fenêtre de migration, pont VMware), puis « Présenter au CODIR ».',
  ],
  solutionSteps: [
    'TCO → scénario A → Ajouter un poste : « Administration courante (0,3 ETP) », Temps humain, récurrent, 21 000, de 2027 à 2031.',
    'Onglet Calcul de l\'énergie : 1,25 kW, PUE 1,6, 0,20 € → 3 504 € par an, « Ajouter comme poste annuel » au scénario A.',
    'Scénario B : retire « Sauvegarde externalisée » ; ajoute « Temps interne de migration », Temps humain, ponctuel, 14 000, 2027 ; ajoute « Pont VMware », Licences et abonnements, ponctuel, 18 240, 2027.',
    'Scénario C : modifie « Consommation IaaS » et saisis 50 400 (4 200 × 12).',
    'Comparaison : A 262 620 €, B 259 360 €, C 382 500 €.',
    'Recommandation : scénario B, trois risques cochés, note, puis « Présenter au CODIR ».',
  ],
  solve: L => S3(L) },

// ===================================================================== 4
{ id: 'budget-4', n: 4, title: 'L\'échéancier de décembre', level: 'Intermédiaire', mins: 30, tag: 'Préavis, NCE, certificats, fin de support', routers: {}, consoles: ['pilot'], firstWindow: 'c:pilot', console: { start: 'renew' },
  setup: L => { S1(L); S2(L); S3(L); },
  brief: `<p>Le tableau des renouvellements est rouge. Dix engagements arrivent à échéance d'ici l'été, dont plusieurs avant la fin janvier. Personne ne les suivait : chacun était « dans la tête » de quelqu'un.</p>
  <ul><li><b>Antivirus historique</b> : plus aucun poste ne l'utilise depuis l'EDR. Il se reconduit tacitement : dénonce-le dans les formes prévues au contrat.</li>
  <li><b>Microsoft 365</b> : appuie-toi sur le rapport d'utilisation. On ne paie pas de licences pour des comptes désactivés, mais on ne descend pas sous le nombre de comptes actifs. Garde l'engagement annuel.</li>
  <li><b>VMware</b> : le comité a retenu la migration vers Proxmox VE. Il faut un <b>pont d'un an</b>, pas un engagement de trois ans.</li>
  <li><b>Certificat générique</b> : passe à une émission automatisée, dans la limite de durée en vigueur.</li>
  <li><b>Nom de domaine</b> : renouvelle-le et active le renouvellement automatique.</li>
  <li><b>Support du pare-feu</b> : à renouveler, c'est une ligne protégée. <b>Windows Server 2016</b> : prends une décision de migration.</li></ul>`,
  objectives: [
    { t: 'Antivirus historique dénoncé par lettre recommandée avec accusé de réception, dans le délai de préavis', c: L => R(L, 'R05').status === 'Dénoncé' && !!R(L, 'R05').denounced && R(L, 'R05').denounced.conform },
    { t: 'Microsoft 365 Business Premium : 269 licences planifiées au renouvellement, engagement annuel', c: L => { const p = R(L, 'R01').plan; return !!p && p.qty === 269 && p.term === 'P1Y'; } },
    { t: 'Microsoft 365 F3 : 100 licences reconduites en engagement annuel', c: L => { const p = R(L, 'R02').plan; return !!p && p.qty === 100 && p.term === 'P1Y'; } },
    { t: 'VMware : pont de 12 mois planifié (pas d\'engagement pluriannuel)', c: L => { const p = R(L, 'R03').plan; return !!p && p.months === 12; } },
    { t: 'Certificat générique : émission automatisée (ACME), validité de 200 jours au plus', c: L => { const r = R(L, 'R06'); return r.status === 'Renouvellement planifié' && r.mode === 'acme' && r.days <= 200; } },
    { t: 'Nom de domaine renouvelé, renouvellement automatique activé', c: L => R(L, 'R07').status === 'Renouvelé' && R(L, 'R07').auto === true && R(L, 'R07').end > '2027-12-31' },
    { t: 'Support du pare-feu renouvelé et décision de migration prise pour Windows Server 2016', c: L => !!R(L, 'R08').plan && R(L, 'R09').status === 'Décision prise' && !/^Isoler/.test(R(L, 'R09').decision || '') },
  ],
  hints: [
    'Ouvre le <b>Calendrier</b> : le losange marque la date limite de dénonciation, le rond l\'échéance. Pour un contrat à reconduction tacite, c\'est le losange qui compte. Celui de l\'antivirus tombe le 31 décembre.',
    'Le contrat antivirus exige une lettre recommandée avec accusé de réception. Un courriel au commercial est accepté par l\'outil… mais la dénonciation est alors contestable. Pour Microsoft 365, lis le rapport : 300 licences attribuées, 269 comptes actifs, 31 désactivés depuis plus de 90 jours.',
    'En NCE, « Réduire dès maintenant » est refusé : la quantité ne baisse qu\'au renouvellement. Planifie 269 licences Business Premium et 100 F3, durée « Annuel » (le mensuel coûte 20 % de plus). VMware : « Renouveler 12 mois ».',
    'Certificat : mode automatisé, 200 jours (365 est refusé depuis le 15 mars 2026). Domaine : coche le renouvellement automatique puis « Renouveler 1 an ». Pare-feu : 12 mois. Windows Server 2016 : choisis une décision de migration, jamais « ne rien faire ».',
  ],
  solutionSteps: [
    'Renouvellements → Antivirus historique : mode d\'envoi « Lettre recommandée avec accusé de réception », Dénoncer.',
    'Microsoft 365 Business Premium : quantité 269, durée Annuel, « Planifier le renouvellement ». F3 : 100, Annuel.',
    'VMware vSphere Foundation : « Renouveler 12 mois ».',
    'Certificat TLS générique : mode Automatisé (ACME), validité 200 jours, Commander.',
    'Nom de domaine : cocher « Renouvellement automatique », puis « Renouveler 1 an ».',
    'Support pare-feu : « Renouveler 12 mois ». Windows Server 2016 : décision « Migrer vers Windows Server 2025 », Enregistrer.',
  ],
  solve: L => S4(L) },

// ===================================================================== 5
{ id: 'budget-5', n: 5, title: 'Quatre opérateurs, une grille', level: 'Intermédiaire', mins: 35, tag: 'Cahier des charges, analyse pondérée, négociation', routers: {}, consoles: ['pilot'], firstWindow: 'c:pilot', console: { start: 'rfp/cdc' },
  setup: L => { S1(L); S2(L); S3(L); S4(L); },
  brief: `<p>Le contrat des liaisons du siège et du stade se termine fin février. Sofiane a préparé la consultation <b>AO-2027-01</b> auprès de quatre opérateurs, pour 36 mois. Son brouillon a deux défauts : il impose une marque de routeur, et il laisse le prix écraser tout le reste.</p>
  <ul><li><b>Exigences éliminatoires</b> : uniquement des besoins réels. Le débit, la GTR 4 h 24×7 (le stade vit le soir et le week-end), les adresses IP fixes et le lien de secours le sont. La marque du routeur ne l'est pas.</li>
  <li><b>Pondérations</b> validées avec la DAF : prix 40 %, valeur technique 30 %, niveau de service 20 %, accompagnement 10 %.</li>
  <li>Une fois la consultation publiée, exigences et critères sont <b>figés</b> : on ne change pas la règle après avoir vu les offres.</li>
  <li>Statue sur la conformité de chaque offre, valide la grille, puis <b>négocie avec le mieux classé</b> : obtiens une remise sur la mensualité et la gratuité des frais d'accès.</li>
  <li>Attribue, puis informe les candidats non retenus.</li></ul>`,
  objectives: [
    { t: 'Cahier des charges : la marque imposée (Q7) n\'est plus éliminatoire ; Q1 à Q4 le sont, et elles seules', c: L => L.rfp.reqs.every(q => q.must === (B.RFP_REQS.find(x => x[0] === q.id) || [])[3]) },
    { t: 'Consultation publiée avec les pondérations 40 / 30 / 20 / 10', c: L => L.rfp.state !== 'Rédaction' && B.RFP_CRIT.every(([id, , , w]) => (L.rfp.crit.find(c => c.id === id) || {}).w === w) },
    { t: 'L\'offre Fibrix est écartée avec un motif écrit ; les trois autres sont déclarées conformes', c: L => offer(L, 'O2').conform === false && String(offer(L, 'O2').why || '').trim().length >= 5 && ['O1', 'O3', 'O4'].every(id => offer(L, id).conform === true) },
    { t: 'Grille d\'analyse validée : Netalis classée première', c: L => !!L.rfp.analyzed && (L.rfp.analyzed.rows.find(r => r.rank === 1) || {}).id === 'O3' },
    { t: 'Négociation : 5 % de remise sur la mensualité et frais d\'accès offerts par Netalis', c: L => { const f = offer(L, 'O3').final; return !!f && near(f.monthly, REF.nego.monthly, 0.5) && f.fas === 0; } },
    { t: 'Consultation attribuée à Netalis : 1 900 € HT par mois, 68 400 € HT sur 36 mois', c: L => !!L.rfp.awarded && L.rfp.awarded.id === 'O3' && near(L.rfp.awarded.total, REF.nego.total, 0.5) },
    { t: 'Les trois candidats non retenus ont reçu leur lettre de réponse', c: L => !!L.rfp.awarded && L.rfp.offers.filter(o => o.id !== L.rfp.awarded.id).every(o => o.letter) },
  ],
  hints: [
    'Étape 1, cahier des charges. Une exigence éliminatoire écarte une offre quel que soit son prix : demande-toi laquelle exprime un besoin, et laquelle exprime une habitude. Règle les quatre pondérations avant de publier : la publication fige tout.',
    'Étape 2. Lis la matrice ligne par ligne. Une réponse « Partiel » à une exigence éliminatoire ne vaut pas « Oui » : la GTR de Fibrix ne joue qu\'en heures ouvrées. Saisis le motif avant de cliquer « Écarter ». Liazo dépasse le délai de mise en service, mais cette exigence n\'est pas éliminatoire.',
    'Étape 3 : note de prix = 10 × prix le plus bas ÷ prix de l\'offre. Avec 40/30/20/10, Netalis obtient 8,70, Liazo 8,48, Telvia 8,09. Valide la grille.',
    'Étape 4 : avec Netalis, demande 10 % (refus, mais contre-proposition à 5 %), accepte la contre-proposition, puis demande la gratuité des frais d\'accès. Étape 5 : attribue à Netalis et envoie les lettres.',
  ],
  solutionSteps: [
    'Cahier des charges : décocher Q7 ; cocher Q2, Q3 et Q4 (Q1 l\'est déjà).',
    'Pondérations : prix 40, valeur technique 30, niveau de service 20, accompagnement 10. Publier.',
    'Offres : Telvia, Netalis et Liazo « Conforme » ; Fibrix « Écarter » avec le motif « GTR limitée aux heures ouvrées (Q2) ».',
    'Grille d\'analyse : valider. Netalis est première avec 8,70 sur 10.',
    'Négociation avec Netalis : « Demander 10 % de remise », « Accepter la contre-proposition », « Demander la gratuité des frais d\'accès ».',
    'Attribution : Netalis, 1 900 € HT par mois. « Envoyer les lettres ».',
  ],
  solve: L => S5(L) },

// ===================================================================== 6
{ id: 'budget-6', n: 6, title: 'Avant de signer', level: 'Avancé', mins: 35, tag: 'Reconduction, indexation, réversibilité, crédits', routers: {}, consoles: ['pilot'], firstWindow: 'c:pilot', console: { start: 'contract' },
  setup: L => { S1(L); S2(L); S3(L); S4(L); S5(L); },
  brief: `<p>Netalis a envoyé son <b>projet de contrat</b>. C'est son modèle standard : il protège Netalis. Il ne reprend ni le prix négocié, ni la GTR de l'offre, et il t'engage bien au-delà des 36 mois.</p>
  <p>Karim signera ce que tu lui présenteras. Avant cela, obtiens :</p>
  <ul><li>le <b>prix négocié</b> : 1 900 € HT par mois, frais d'accès offerts ;</li>
  <li>une reconduction par périodes de <b>12 mois au plus</b> et un préavis de <b>3 mois au plus</b> ;</li>
  <li>une indexation <b>plafonnée à 3 % par an</b> (ou un prix ferme) ;</li>
  <li>la <b>GTR de 4 h en 24×7</b> promise dans l'offre, et des <b>crédits de service</b> par paliers ;</li>
  <li>un plafond de responsabilité d'au moins <b>12 mois</b> de redevance ;</li>
  <li>une clause de <b>réversibilité</b> (3 mois d'assistance, maintien du service, restitution des configurations), l'annexe <b>RGPD</b> et la <b>résiliation pour manquement</b>.</li></ul>
  <p>Programme enfin l'alerte de dénonciation dans le calendrier, au moins deux mois avant la date limite, puis signe.</p>`,
  objectives: [
    { t: 'Le contrat reprend le prix négocié : 1 900 € HT par mois, frais d\'accès à 0 €', c: L => near(L.contract.monthly, 1900, 0.5) && L.contract.fas === 0 },
    { t: 'Reconduction par périodes de 12 mois au plus, préavis de 3 mois au plus', c: L => L.contract.renewM <= 12 && L.contract.noticeM <= 3 },
    { t: 'Révision des prix plafonnée à 3 % par an au plus (ou prix ferme)', c: L => L.contract.index.type === 'Prix fixe' || (L.contract.index.type === 'Syntec' && L.contract.index.cap != null && L.contract.index.cap <= 3) },
    { t: 'SLA opposable : GTR de 4 h en 24×7 et au moins deux paliers de crédits cohérents', c: L => L.contract.sla.gtr === '4h-24x7' && B.creditsOk(L.contract.sla.credits) },
    { t: 'Responsabilité plafonnée à 12 mois de redevance au moins, résiliation pour manquement et annexe RGPD', c: L => L.contract.liabM >= 12 && L.contract.exit === true && L.contract.dpa === true },
    { t: 'Réversibilité : au moins 3 mois d\'assistance, maintien du service et restitution des configurations', c: L => { const r = L.contract.rev; return !!r.on && r.months >= 3 && !!r.assist && !!r.formats; } },
    { t: 'Alerte programmée au moins 60 jours avant la date limite de dénonciation, contrat signé', c: L => L.contract.state === 'Signé' && !!L.contract.alert && DT.diff(L.contract.alert, B.ctDeadline(L.contract)) >= 60 },
  ],
  hints: [
    'Le panneau <b>Points d\'attention</b>, à droite, se vide au fur et à mesure. Le bandeau jaune du haut te signale le premier écart : le projet reprend la mensualité de l\'offre initiale. « Aperçu du contrat » montre le texte tel qu\'il sera signé.',
    'Reconduction tacite de 36 mois + préavis de 6 mois : un oubli te réengage pour trois ans. Ramène à 12 mois et 3 mois. Indexation Syntec sans plafond : saisis 3 dans « Plafond annuel ». GTR : l\'offre promettait 24×7, le contrat dit « heures ouvrées ».',
    'Crédits de service : au moins deux paliers, seuils décroissants et crédits croissants, par exemple 99,9 → 10 %, 99,5 → 25 %, 99 → 50 %, puis « Enregistrer les paliers ». Réversibilité : coche la clause, 3 mois, les deux cases, « Enregistrer la réversibilité ».',
    'Avec un préavis de 3 mois, la période ferme finit le 28 février 2030 et la date limite de dénonciation tombe le 28 novembre 2029. Programme l\'alerte début septembre 2029 au plus tard, puis « Signer le contrat ». Sans alerte, l\'outil refuse la signature.',
  ],
  solutionSteps: [
    'Contrats : mensualité 1 900, frais d\'accès 0.',
    'Reconduction tacite : 12 mois. Préavis : 3 mois. Plafond annuel d\'indexation : 3.',
    'GTR : « 4 h, 24×7 ». Paliers de crédits : 99,9 → 10 ; 99,5 → 25 ; 99 → 50. Enregistrer les paliers.',
    'Plafond de responsabilité : 12 mois. Cocher l\'annexe RGPD et la résiliation pour manquement.',
    'Réversibilité : cocher la clause, 3 mois, maintien du service, restitution des configurations. Enregistrer.',
    'Alerte de dénonciation : 03/09/2029 (date limite : 28/11/2029). Programmer, puis « Signer le contrat ».',
  ],
  solve: L => S6(L) },

// ===================================================================== 7
{ id: 'budget-7', n: 7, title: 'Novembre noir chez Nuvalia', level: 'Avancé', mins: 30, tag: 'Disponibilité, exclusions, crédits, OLA', routers: {}, consoles: ['pilot'], firstWindow: 'c:pilot', console: { start: 'sla' },
  setup: L => { S1(L); S2(L); S3(L); S4(L); S5(L); S6(L); },
  brief: `<p>La billetterie en ligne, hébergée chez <b>Nuvalia</b>, est tombée le soir de la mise en vente du derby. Le rapport mensuel de l'hébergeur affiche pourtant « 99,93 %, engagement tenu ». Antoine Renaud, responsable de la billetterie, n'y croit pas. Toi non plus.</p>
  <ul><li>Le contrat garantit <b>99,9 %</b> de disponibilité mensuelle. Seules sont exclues les maintenances notifiées au moins <b>72 h</b> à l'avance, les causes imputables à Aurora et la force majeure.</li>
  <li>Classe chacun des cinq événements de novembre, honnêtement : y compris celui qui est de notre faute.</li>
  <li>Calcule le crédit de service dû (paliers au contrat, redevance mensuelle de 4 800 € HT) et envoie la réclamation avant la date limite.</li>
  <li>Antoine réclame « du 99,9 % comme l'hébergeur ». Dans <b>Chaîne de service</b>, fixe un SLA interne que la chaîne complète peut tenir (au moins 99,5 %).</li>
  <li>La GTR de l'opérateur ne démarre qu'à l'ouverture du ticket chez lui : crée un <b>OLA</b> qui engage ton équipe réseau à ouvrir ce ticket en 30 minutes au plus, 24×7.</li></ul>`,
  objectives: [
    { t: 'La maintenance du 11 novembre (notifiée 168 h avant) et l\'erreur DNS d\'Aurora sont exclues, avec le bon motif', c: L => Q.ev(L, 'E1').cls === 'excl-maint' && Q.ev(L, 'E4').cls === 'excl-client' },
    { t: 'La « maintenance urgente » notifiée 2 h avant est comptée, comme les deux incidents de l\'hébergeur', c: L => ['E2', 'E3', 'E5'].every(id => Q.ev(L, id).cls === 'count') },
    { t: 'Indisponibilité comptée : 224 minutes, soit 99,481 % de disponibilité', c: L => { const c = B.slaCalc(L.sla); return !c.unclassified && c.counted === REF.slaCounted; } },
    { t: 'Réclamation envoyée dans le délai : 1 200 € HT (palier de 25 %)', c: L => !!L.sla.claim && near(L.sla.claim.amount, REF.slaCredit, 0.5) },
    { t: 'SLA interne de la billetterie tenable : entre 99,5 % et la disponibilité de la chaîne complète', c: L => !!L.sla.internal && L.sla.internal.target >= 99.5 && L.sla.internal.target <= B.composite(B.CHAIN.map(x => x[1])) },
    { t: 'Un OLA engage une équipe interne 24×7 sur l\'ouverture du ticket opérateur en 30 minutes au plus', c: L => L.sla.olas.some(o => o.hours === '24x7' && o.delay <= 30 && ['Réseau et sécurité', 'Service Desk'].includes(o.team)) },
  ],
  hints: [
    'Le rapport de l\'hébergeur exclut tout ce qu\'il appelle « maintenance ». Le contrat, lui, n\'exclut que celles notifiées <b>72 h</b> avant. Regarde la colonne « Nature déclarée » : l\'une a été notifiée 168 h avant, l\'autre 2 h avant.',
    'Novembre compte 30 jours, soit 43 200 minutes. À 99,9 %, l\'indisponibilité tolérée est de 43,2 minutes. Additionne les événements comptés : 128 + 65 + 31 = 224 minutes. Disponibilité : 1 − 224 ÷ 43 200 = 99,481 %.',
    '99,481 % est sous 99,5 % mais au-dessus de 99,0 % : palier de 25 %. Crédit : 25 % × 4 800 € = 1 200 € HT. Saisis ce montant et envoie la réclamation (elle n\'est possible que jusqu\'au 30 décembre, et rien n\'est versé sans demande).',
    'Chaîne de service : 99,9 % × 99,9 % × 99,95 % = 99,75 %. Tu ne peux pas promettre plus que la chaîne : fixe 99,7 %. Puis onglet Accords internes : équipe « Réseau et sécurité », délai 15 minutes, plage 24×7.',
  ],
  solutionSteps: [
    'Niveaux de service → Relevé : E1 « Exclu : maintenance planifiée », E2 « Compté », E3 « Compté » (prévenu 2 h avant), E4 « Exclu : cause imputable à Aurora », E5 « Compté ».',
    'Calcul du mois : 224 minutes comptées, 99,481 %, palier 25 %.',
    'Demande de crédit : montant 1 200, « Envoyer la réclamation ».',
    'Chaîne de service : objectif interne 99,7, « Fixer l\'objectif ».',
    'Accords internes (OLA) : « Ouverture du ticket opérateur sur coupure de lien », Réseau et sécurité, 15 minutes, 24×7, « Créer l\'OLA ».',
  ],
  solve: L => S7(L) },

// ===================================================================== 8
{ id: 'budget-8', n: 8, title: 'Boss : la revue de mi-année', level: 'Avancé', mins: 45, tag: 'Reprévision, écarts, arbitrage, note à la direction', routers: {}, consoles: ['pilot'], firstWindow: 'c:pilot', console: { start: 'var' },
  setup: L => { S1(L); S2(L); S3(L); S4(L); S5(L); S6(L); S7(L); act(L, 'clock.set', { date: '2027-06-07' }); },
  brief: `<p>Lundi 7 juin 2027. Six mois ont passé. Claire Dubois réunit la direction jeudi pour la <b>revue budgétaire de mi-année</b> et attend de chaque service son <b>atterrissage</b> : ce que l'année coûtera vraiment.</p>
  <p>Sept informations se sont accumulées depuis janvier. Certaines sont de bonnes nouvelles, d'autres non. À toi de les traduire en chiffres, d'expliquer, puis de proposer.</p>
  <ul><li>Traduis chaque information en <b>écart sur l'année 2027</b> (positif = dépense en plus), sur la bonne ligne. Attention aux <b>prorata</b> : un changement au 1er mars ne joue que sur dix mois.</li>
  <li>Une dépense non prévue va en <b>hors budget</b>, qualifiée OPEX ou CAPEX. Le commutateur de la tribune Nord est un bien durable : crée aussi son immobilisation (mise en service le 9 avril 2027, 5 ans).</li>
  <li>Explique en une phrase tout écart d'au moins <b>1 000 €</b> (onglet Atterrissage par ligne).</li>
  <li>Choisis des <b>mesures d'économie</b> pour ramener l'OPEX <b>et</b> le CAPEX dans le budget voté : sans toucher aux lignes protégées (sécurité, formation), sans compter une économie irréalisable, sans compromettre la migration vers Proxmox VE.</li>
  <li>Soumets la <b>note d'arbitrage</b> : les trois voies possibles, ta recommandation, un message de synthèse chiffré, adressée au moins à la DAF.</li></ul>`,
  objectives: [
    { t: 'Écarts fournisseurs chiffrés au prorata : Microsoft 365 −6 820 €, VMware +3 840 €, liaisons −2 500 €', c: L => vdone(L, 'V1', 'B01', null, -6820) && vdone(L, 'V3', 'B03', null, 3840) && vdone(L, 'V4', 'B12', null, -2500) },
    { t: 'Électricité +788,40 € (neuf mois à +30 %) et hôtes de virtualisation +6 900 €', c: L => vdone(L, 'V2', 'B17', null, 788.4) && vdone(L, 'V7', 'B07', null, 6900) },
    { t: 'Dépenses hors budget qualifiées : commutateur en CAPEX (2 900 €), réponse à incident en OPEX (14 500 €)', c: L => vdone(L, 'V5', 'HB', 'CAPEX', 2900) && vdone(L, 'V6', 'HB', 'OPEX', 14500) },
    { t: 'Le commutateur de la tribune Nord est immobilisé : 2 900 € HT, 5 ans, mis en service le 9 avril 2027', c: L => !!newAsset(L, a => a.acct === '2183' && near(a.base, 2900, 0.5) && a.years === 5 && a.start === '2027-04-09') },
    { t: 'Chaque ligne en écart d\'au moins 1 000 € porte une explication', c: L => { const ls = B.varLines(L).filter(x => Math.abs(x.gap) >= 1000); return ls.length >= 6 && ls.every(x => String(x.comment || '').trim().length >= 10); } },
    { t: 'Après mesures, l\'OPEX et le CAPEX atterrissent dans le budget, sans option protégée, irréalisable ou qui bloque la migration', c: L => { const t = B.varTotals(L); return L.var.events.every(e => e.done) && t.OPEX.margin >= 0 && t.CAPEX.margin >= 0 && L.var.chosen.length > 0 && !L.var.chosen.some(optBad); } },
    { t: 'Note d\'arbitrage soumise à la DAF : trois voies exposées, plan d\'économies recommandé, message de synthèse chiffré', c: L => { const n = L.var.note; return n.state === 'Soumise' && n.alts.length === 3 && n.reco === 'plan' && n.msg === 'truth' && n.to.includes('DAF'); } },
  ],
  hints: [
    'Onglet <b>Informations reçues</b>. Pour chaque message : quelle ligne, quel montant <b>annuel</b> en plus ou en moins ? Microsoft 365 : 31 licences en moins × 20 € × 11 mois (janvier a été facturé plein). Liaisons : 250 € d\'économie × 10 mois. VMware : 40 € × 96 cœurs.',
    'Électricité : 292 € × 30 % × 9 mois (avril à décembre) = 788,40 €. Hôtes : 3 × 2 300 €. Le commutateur (2 900 €, plus de 500 € HT, utilisé 5 ans) est un investissement hors budget ; la prestation de réponse à incident est une charge hors budget. N\'oublie pas la fiche d\'immobilisation.',
    'Écart à couvrir : 9 808,40 € en OPEX et 9 800 € en CAPEX. Trois options OPEX sont saines (P1, P2, P3 : 10 200 €). P4 est irréalisable en engagement annuel NCE ; P5 et P6 touchent des lignes protégées. En CAPEX, seule P7 couvre l\'écart ; P9 casse la migration et rachète une année de VMware.',
    'Onglet Atterrissage par ligne : une phrase sur B01, B03, B07, B12 et les deux lignes hors budget, validée par la coche. Note à la direction : coche les trois voies, recommande le plan d\'économies, choisis le message qui donne les chiffres (ni « tout va bien », ni « il me faut une rallonge »), DAF en destinataire, puis soumets.',
  ],
  solutionSteps: [
    'Informations reçues : V1 → B01, −6820 ; V2 → B17, 788,40 ; V3 → B03, 3840 ; V4 → B12, −2500 ; V7 → B07, 6900.',
    'V5 → Hors budget, CAPEX, 2900 ; V6 → Hors budget, OPEX, 14500.',
    'Immobilisations → Nouvelle : commutateur 48 ports PoE, compte 2183, base 2 900, mise en service 09/04/2027, 5 ans.',
    'Atterrissage par ligne : expliquer B01, B03, B07, B12, HB-OPEX et HB-CAPEX.',
    'Options d\'économie : P1, P2, P3 (OPEX) et P7 (CAPEX). Marges restantes : 391,60 € et 100 €.',
    'Note à la direction : trois voies cochées, recommandation « Plan d\'économies ciblé », message chiffré, destinataires DAF et DG, « Soumettre la note ».',
  ],
  solve: L => S8(L) },
];
})(typeof window !== 'undefined' ? window : globalThis);
