/* Uptime · Analyse de risque et PSSI — missions (window.LABS). Cours de pilotage 100 % console : solutionSteps + solve(L, api).
   Les missions s'enchaînent : chacune reprend l'étude EBIOS-2027-01 là où la précédente l'a laissée (setup = solutions précédentes).
   Chaque objectif relit l'état réel de l'Atelier Risques et les niveaux RECALCULÉS par G.RK (gravité, vraisemblance, menace, niveau), jamais la frappe. */
(function (G) {
'use strict';
const RK = G.RK, Q = RK.q; const { DT } = RK.util;
const act = (L, op, a) => RK.act(L, op, a);
const safe = f => (L, api) => { try { return !!f(L, api); } catch (e) { return false; } };

// ---------------------------------------------------------------- lecture de l'état (toujours recalculé)
const vm = (L, id) => Q.vm(L, id) || {};
const part = (L, who) => L.parts.find(p => p.who === who);
const inAt = (L, role, a) => L.parts.some(p => p.role === role && p.at.includes(a));
const keptVm = L => RK.vmKept(L);
const g = (L, er) => RK.erG(L, er);
const cp = (L, id) => Q.cp(L, id) || {};
const pert = (L, id) => RK.pert(cp(L, id));
const pp = (L, id) => Q.pp(L, id) || {};
const zone = (L, id, resid) => RK.ppThreat(L, id, resid).zone;
const so = (L, id) => Q.so(L, id) || { nodes: [], edges: [] };
const risk = (L, id) => Q.risk(L, id);
const info = (L, id) => { const r = risk(L, id); return r ? RK.riskInfo(L, r) : {}; };
const inPlan = (L, m) => { const p = Q.pacs(L, m); return !!p && p.status !== 'Abandonnée'; };
const rule = (L, id) => Q.rule(L, id) || {};
const drg = (L, id) => Q.drg(L, id) || {};
const hasEdge = (L, s, f, t) => so(L, s).edges.some(e => e[0] === f && e[1] === t);
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const linkedCtrls = L => [...new Set(L.pacs.filter(p => p.status !== 'Abandonnée').flatMap(p => Q.meas(p.m).iso))];

// ---------------------------------------------------------------- solutions (réutilisées comme état de départ des missions suivantes)
function S1(L) {
  const st = (field, value) => act(L, 'study.set', { field, value });
  st('obj', 'plan'); st('scope', 'bil'); st('sponsor', 'gb'); st('cycleS', 36); st('cycleO', 12);
  act(L, 'part.set', { who: 'gb', role: 'cmd', at: ['a1', 'a5'] });
  act(L, 'part.set', { who: 'mc', role: 'pil', at: ['a1', 'a2', 'a3', 'a4', 'a5'] });
  act(L, 'part.set', { who: 'ar', role: 'met', at: ['a1', 'a2', 'a3', 'a5'] });
  act(L, 'part.set', { who: 'mb', role: 'met', at: ['a1', 'a3'] });
  act(L, 'part.set', { who: 'nr', role: 'tec', at: ['a3', 'a4'] });
  act(L, 'part.set', { who: 'cd', role: 'fin', at: ['a5'] });
  act(L, 'part.set', { who: 'dpo', role: 'cnf', at: ['a1', 'a5'] });
  act(L, 'vm.set', { id: 'VM1', keep: true, owner: 'ar' });
  act(L, 'vm.set', { id: 'VM2', keep: true, owner: 'mb' });
  act(L, 'vm.set', { id: 'VM3', keep: true, owner: 'ar' });
  act(L, 'vm.set', { id: 'VM4', keep: false, why: 'La paie est externalisée et ne partage aucun bien support avec la billetterie : hors du périmètre de l\'étude.' });
  for (const [b, v] of [['BS2', 'VM3'], ['BS4', 'VM2'], ['BS5', 'VM2'], ['BS6', 'VM1'], ['BS6', 'VM3'], ['BS7', 'VM1'], ['BS7', 'VM2']]) act(L, 'bs.link', { id: b, vm: v, on: true });
}
function S2(L) {
  for (const [id, dims] of Object.entries(RK.ER_EXPECT)) for (const [dim, v] of Object.entries(dims)) act(L, 'er.rate', { id, dim, v });
  for (const [id, status] of Object.entries(RK.REF_EXPECT)) act(L, 'ref.set', { id, status });
  const why = {
    EC1: 'Aucune imputabilité des actions de l\'éditeur sur les serveurs de la billetterie.',
    EC2: 'Accès permanent d\'un tiers aux serveurs de la billetterie, protégé par un simple mot de passe.',
    EC3: 'Rien ne garantit qu\'on saurait remettre la base en service après un chiffrement.',
    EC4: 'Tourniquets exposés à des vulnérabilités connues, le jour où le contrôle d\'accès compte le plus.',
    EC7: 'Le transfert vers Nuvalia a changé les sous-traitants et les flux : l\'analyse d\'impact ne décrit plus le traitement réel.',
  };
  for (const [id, w] of Object.entries(why)) act(L, 'gap.add', { id, why: w });
  act(L, 'wk.validate', { a: 'a1' });
}
function S3(L) {
  for (const [id, c] of Object.entries(RK.CP_EXPECT)) for (const [crit, v] of Object.entries(c)) act(L, 'cp.rate', { id, crit, v });
  for (const id of ['C1', 'C2', 'C3', 'C5']) act(L, 'cp.keep', { id, keep: true });
  act(L, 'cp.keep', { id: 'C4', keep: false, why: 'Aucun départ conflictuel, accès révoqués : pertinence faible (score 3). À revoir au prochain cycle si un litige apparaît.' });
  act(L, 'cp.keep', { id: 'C6', keep: false, why: 'Moyens illimités mais aucune motivation ni activité connue contre un club régional : pertinence faible (score 6).' });
  act(L, 'wk.validate', { a: 'a2' });
}
function S4(L) {
  act(L, 'pp.rate', { id: 'PP2', crit: 'p', v: 4 }); act(L, 'pp.rate', { id: 'PP2', crit: 'c', v: 2 });
  act(L, 'pp.rate', { id: 'PP5', crit: 'm', v: 1 }); act(L, 'pp.rate', { id: 'PP5', crit: 'c', v: 2 });
  act(L, 'pp.crit', { id: 'PP2', on: true }); act(L, 'pp.crit', { id: 'PP5', on: true });
  act(L, 'ss.add', { cp: 'C1', path: ['PP2'], er: ['ER1', 'ER2'], t: 'Un groupe criminel compromet la télémaintenance de l\'éditeur, vole la base clients puis chiffre la billetterie avant le derby' });
  for (const m of ['M01', 'M02', 'M03', 'M04']) act(L, 'meas.add', { id: m });
  act(L, 'wk.validate', { a: 'a3' });
}
const SO1 = { nodes: ['A1', 'A2', 'A3', 'A4', 'A6', 'A7', 'A8', 'A9'], edges: [['A1', 'A3'], ['A1', 'A4'], ['A2', 'A4'], ['A3', 'A6'], ['A4', 'A6'], ['A6', 'A7'], ['A7', 'A8'], ['A8', 'A9']] };
function S5(L) {
  for (const a of SO1.nodes) act(L, 'so.node', { so: 'SO-01', a, on: true });
  for (const [from, to] of SO1.edges) act(L, 'so.edge', { so: 'SO-01', from, to, on: true });
  act(L, 'risk.create', { so: 'SO-01', owner: 'ar', t: 'Rançongiciel sur la billetterie par la télémaintenance de l\'éditeur' });
  act(L, 'wk.validate', { a: 'a4' });
}
const PLAN = { M01: ['nr', '2027-03-31'], M02: ['kh', '2027-02-26'], M03: ['sb', '2027-01-29'], M04: ['mc', '2027-02-15'], M05: ['nr', '2027-03-31'], M07: ['sf', '2027-01-29'], M09: ['mb', '2027-02-04'] };
function S6(L) {
  for (const [id, owner] of [['R2', 'ar'], ['R3', 'ar'], ['R4', 'mb']]) act(L, 'risk.set', { id, patch: { owner } });
  for (const id of ['R1', 'R2', 'R3', 'R4']) act(L, 'risk.set', { id, patch: { opt: 'Réduire', review: '2027-07-12' } });
  for (const m of ['M05', 'M07', 'M09']) act(L, 'meas.add', { id: m });
  for (const [m, [owner, due]] of Object.entries(PLAN)) act(L, 'meas.set', { id: m, patch: { owner, due } });
  act(L, 'risk.accept', { id: 'R2', by: 'ar', until: '2028-01-10', cond: 'Revue anticipée si TicketPlus ne transmet pas son plan de remédiation avant mars.' });
  act(L, 'risk.accept', { id: 'R4', by: 'mb', until: '2028-01-10', cond: 'Revue anticipée en cas de menace de déni de service visant un match d\'Aurora.' });
  act(L, 'risk.transfer', { id: 'R1', insurer: 'Contrat cyber (courtier d\'Aurora)', cap: 500000, ded: 20000, cond: ['plainte72', 'notif', 'socle'] });
  act(L, 'pacs.validate', { by: 'gb' });
}
const MAJ_TEXT = 'Les correctifs de sécurité sont appliqués dans les délais fixés pour chaque priorité (P1 à P4) par la procédure PR-VUL-01, comptés depuis la première détection.';
const PRE_TEXT = 'Les accès de télémaintenance des prestataires passent par le bastion, avec un compte nominatif et une authentification multifacteur ; ils sont fermés par défaut, ouverts sur demande, et leurs sessions sont journalisées et revues.';
function S7(L) {
  act(L, 'pssi.draft', {});
  act(L, 'rule.set', { id: 'R-IAM-01', patch: { owner: 'nr' } });
  act(L, 'rule.set', { id: 'R-IAM-03', patch: { owner: 'kh' } });
  act(L, 'rule.set', { id: 'R-SAV-02', patch: { owner: 'nr' } });
  act(L, 'rule.set', { id: 'R-MAJ-01', patch: { text: MAJ_TEXT, sla: Object.assign({}, RK.SLA_REF), docs: ['PR-VUL-01'] } });
  act(L, 'rule.add', { dom: 'Prestataires et accès distants', text: PRE_TEXT, owner: 'nr', req: ['bastion', 'nominatif', 'mfa', 'demande', 'journal', 'contrat'], docs: ['PR-ACC-04', 'CH-02'], meas: ['M01'] });
  act(L, 'pssi.approve', { by: 'gb', next: '2028-01-10' });
  act(L, 'pssi.diffuse', {});
  act(L, 'drg.decide', { id: 'DRG-2027-01', decision: 'Accordée', end: '2027-04-30', comp: ['K1', 'K2', 'K3'], approvers: ['mc', 'ar'],
    motif: 'Besoin réel (correctifs d\'urgence les soirs de match). Limitée à la livraison de la version 8.2 annoncée fin mars, plus un mois de marge.' });
  act(L, 'drg.decide', { id: 'DRG-2027-02', decision: 'Refusée', motif: 'Fichier complet sur support amovible : contraire à R-DON-01 et disproportionné au regard de la finalité.',
    alt: 'Extraction limitée aux abonnés ayant accepté les invitations (nom, courriel), déposée sur le service de transfert sécurisé, après signature d\'un contrat de sous-traitance avec l\'agence.' });
  act(L, 'drg.close', { id: 'DRG-2026-04', note: 'Jeton compatible avec la liste blanche USB livré en décembre.' });
}
function setupBoss(L) {
  S1(L); S2(L); S3(L); S4(L); S5(L); S6(L); S7(L);
  L.today = '2027-01-25';
  act(L, 'meas.set', { id: 'M03', patch: { status: 'Terminée' } });
  act(L, 'meas.set', { id: 'M04', patch: { status: 'Terminée' } });
  act(L, 'meas.set', { id: 'M07', patch: { status: 'En cours' } });
  act(L, 'meas.set', { id: 'M01', patch: { status: 'En retard', frein: 'L\'outil de l\'éditeur ne passe pas par le bastion avant sa version 8.2 (fin mars) : couvert par la dérogation DRG-2027-01.' } });
  L.inbox.push(
    { id: 'MSG-1', d: '2027-01-24', from: 'Marion Chevalier (RSSI)', t: 'Déni de service revendiqué contre notre site, samedi soir', read: false,
      b: '<p>Samedi entre 21 h 10 et 21 h 40, billetterie.aurora-sport.fr a reçu 38 Gbit/s de trafic. Nuvalia a absorbé l\'essentiel, mais le site a ralenti. Un groupe hacktiviste a revendiqué l\'attaque sur sa chaîne Telegram et promet de « fermer les portes du derby » le 6 février.</p><p>Pour l\'atelier 2, c\'est une <b>attaque récente contre Aurora</b> : l\'activité du couple C3 n\'est plus la même. Le lien du stade, lui, n\'a aucune protection contre le déni de service.</p>' },
    { id: 'MSG-2', d: '2027-01-25', from: 'Karim Haddad (DSI)', t: 'Comité de direction du 1er février', read: false,
      b: '<p>Gérard veut 15 minutes sur la sécurité de la billetterie avant le derby, et une décision d\'homologation : l\'assureur et la ligue la demandent. Pas de jargon : trois risques au plus, ce qu\'on a fait, ce qu\'on lui demande.</p>' });
  L.log.push({ d: L.today, op: 'inbox', msg: 'Deux messages reçus (Marion Chevalier, Karim Haddad)', ref: '' });
}
function S8(L) {
  act(L, 'cp.rate', { id: 'C3', crit: 'a', v: 4 });
  act(L, 'wk.validate', { a: 'a2' });
  act(L, 'meas.add', { id: 'M08' });
  act(L, 'meas.set', { id: 'M08', patch: { owner: 'sb', due: '2027-02-04' } });
  for (const c of linkedCtrls(L)) act(L, 'soa.set', { ctrl: c, app: true, just: RK.SOA_JUST[0] });
  act(L, 'homol.decide', { decision: 'Homologation provisoire (avec réserves)', by: 'gb', months: 6,
    cond: 'Réalisation de M01, M05 et M08 avant leurs échéances ; revue anticipée si un incident touche la billetterie ; homologation définitive à l\'issue.' });
  act(L, 'cmt.set', { field: 'top', value: RK.topRisks(L) });
  act(L, 'cmt.set', { field: 'msg', value: 'facts' });
  act(L, 'cmt.set', { field: 'ask', value: { k: 'budget', on: true, amount: RK.kpi(L).over } });
  act(L, 'cmt.present', {});
}

// ---------------------------------------------------------------- objectifs réutilisés
const a1Ready = L => L.study.obj === 'plan' && L.study.scope === 'bil' && L.study.sponsor === 'gb';
const erOk = L => Object.entries(RK.ER_EXPECT).every(([id, d]) => g(L, id) === Math.max(...Object.values(d)));

G.LABS = [
// ===================================================================== 1
{ id: 'risk-1', n: 1, title: 'Cadrer l\'étude', level: 'Fondation', mins: 20, tag: 'Atelier 1 : cadre, participants, valeurs métier', routers: {}, consoles: ['risk'], firstWindow: 'c:risk', console: { start: 'study' },
  brief: `<p>Lundi 11 janvier 2027. Gérard Blanc, le directeur général, a tranché au dernier comité : avant de financer quoi que ce soit pour la billetterie, il veut <b>une analyse de risque</b> qui dise où mettre l'argent. Marion Chevalier, la RSSI, pilote l'étude ; toi, tu tiens le dossier dans l'<b>Atelier Risques</b> et tu apportes l'expertise technique.</p>
  <p>Karim a ouvert l'étude <code>EBIOS-2027-01</code> en hâte : rien n'est cadré. Remplis la page <b>Cadre et participants</b>, puis la page <b>Valeurs métier et biens supports</b>.</p>
  <ul><li>L'étude doit éclairer <b>une décision</b> : le plan de sécurité 2027 de la billetterie et l'acceptation des risques qui resteront.</li>
  <li>Le périmètre est <b>la billetterie</b> dans toutes ses dimensions métier (vente, paiement, contrôle d'accès, relation abonnés, revente), pas un serveur ni tout le SI.</li>
  <li>Le commanditaire est celui qui engage Aurora sur le plan et sur les risques résiduels. Il figure aussi dans la liste des participants, avec ce rôle.</li>
  <li>Marion anime <b>les cinq ateliers</b>. Les métiers cotent la gravité dès l'atelier 1, la technique construit les scénarios opérationnels de l'atelier 4, les finances chiffrent le plan à l'atelier 5.</li>
  <li>Cycles : celui des ateliers stratégiques se revoit en années, celui des scénarios opérationnels en mois.</li>
  <li>Chaque valeur métier est retenue avec un propriétaire, ou écartée avec une justification. Chaque bien support doit servir au moins une valeur métier retenue.</li></ul>`,
  objectives: [
    { t: 'Objectif de l\'étude : décider et prioriser le plan 2027, périmètre : la billetterie dans toutes ses dimensions métier', c: safe(L => L.study.obj === 'plan' && L.study.scope === 'bil') },
    { t: 'Gérard Blanc est commanditaire de l\'étude et participe aux ateliers 1 et 5 avec ce rôle', c: safe(L => L.study.sponsor === 'gb' && part(L, 'gb') && part(L, 'gb').role === 'cmd' && ['a1', 'a5'].every(a => part(L, 'gb').at.includes(a))) },
    { t: 'Cycle stratégique de 24 à 60 mois, cycle opérationnel de 6 à 12 mois', c: safe(L => L.study.cycleS >= 24 && L.study.cycleS <= 60 && L.study.cycleO >= 6 && L.study.cycleO <= 12) },
    { t: 'Participants : la pilote dans les 5 ateliers, un métier à l\'atelier 1, un expert technique à l\'atelier 4, les finances à l\'atelier 5', c: safe(L => part(L, 'mc') && RK.ATELIERS.every(([a]) => part(L, 'mc').at.includes(a)) && inAt(L, 'met', 'a1') && inAt(L, 'tec', 'a4') && inAt(L, 'fin', 'a5')) },
    { t: 'VM1, VM2 et VM3 retenues, chacune avec un propriétaire métier ; VM4 (paie) écartée avec une justification', c: safe(L => ['VM1', 'VM2', 'VM3'].every(id => vm(L, id).keep === true && vm(L, id).owner && !['me', 'mc', 'kh'].includes(vm(L, id).owner)) && vm(L, 'VM4').keep === false && String(vm(L, 'VM4').why).trim().length >= 10) },
    { t: 'Chaque bien support sert une valeur métier retenue ; le contrôle d\'accès et le réseau du stade servent VM2, la base clients sert VM3', c: safe(L => L.bs.every(b => b.vm.some(x => keptVm(L).includes(x))) && ['BS4', 'BS5'].every(b => Q.bs(L, b).vm.includes('VM2')) && Q.bs(L, 'BS2').vm.includes('VM3')) },
  ],
  hints: [
    'Commence par la carte <b>Cadre de l\'étude</b>. L\'objectif « certification ISO » ou « lister les vulnérabilités » ne fait pas décider la direction : seul un objectif retient un plan et des risques résiduels. Pour le périmètre, « tout le SI » rendrait l\'étude interminable, « le site web » oublierait les tourniquets.',
    'Le commanditaire est Gérard Blanc : choisis-le dans la liste, puis ajoute-le dans <b>Participants</b> avec le rôle « Commanditaire », ateliers A1 et A5. Pour modifier Marion (déjà présente), clique son crayon et coche A1 à A5. Ajoute aussi Antoine Renaud ou Mehdi Bouzid (Métier, A1), Nathalie Roux (Expert technique, A4) et Claire Dubois (Finances, A5).',
    'Cycles : le guide EBIOS RM propose de revoir les ateliers stratégiques à l\'échelle de quelques années (souvent calée sur la durée d\'une homologation, 3 ans) et le cycle opérationnel tous les ans au plus. Saisis par exemple 36 et 12.',
    'Page <b>Valeurs métier et biens supports</b> : retiens VM1 et VM3 (propriétaire Antoine Renaud) et VM2 (Mehdi Bouzid). Pour VM4, rédige la justification puis « Écarter avec cette justification ». Onglet <b>Biens supports</b> : coche BS4 et BS5 sous VM2, BS2 sous VM3, et rattache BS6 et BS7 à au moins une valeur retenue (VM1).',
  ],
  solutionSteps: [
    'Cadre et participants → Objectif : « Décider et prioriser le plan de sécurité 2027… » ; Périmètre : « Billetterie : vente en ligne, paiement, contrôle d\'accès… » ; Commanditaire : Gérard Blanc.',
    'Cycle stratégique : 36 mois ; cycle opérationnel : 12 mois.',
    'Participants : Gérard Blanc, Commanditaire, A1 et A5 ; Marion Chevalier (crayon), A1 à A5 ; Antoine Renaud, Métier, A1 A2 A3 A5 ; Mehdi Bouzid, Métier, A1 A3 ; Nathalie Roux, Expert technique, A3 A4 ; Claire Dubois, Finances, A5 ; DPO, Conformité, A1 A5.',
    'Valeurs métier : VM1 retenue (Antoine Renaud), VM2 retenue (Mehdi Bouzid), VM3 retenue (Antoine Renaud). VM4 : justification « paie externalisée, aucun bien support commun » puis « Écarter avec cette justification ».',
    'Onglet Biens supports : BS2 → VM3 ; BS4 et BS5 → VM2 ; BS6 → VM1 et VM3 ; BS7 → VM1 et VM2.',
  ],
  solve: L => S1(L) },

// ===================================================================== 2
{ id: 'risk-2', n: 2, title: 'Ce qui ferait mal', level: 'Fondation', mins: 25, tag: 'Événements redoutés, gravité, socle', routers: {}, consoles: ['risk'], firstWindow: 'c:risk', console: { start: 'er' },
  setup: L => S1(L),
  brief: `<p>Atelier du mardi avec Antoine Renaud (billetterie), Mehdi Bouzid (sûreté du stade) et Claire Dubois (finances). Les faits recueillis sont dans chaque fiche d'<b>événement redouté</b>. À toi de coter les impacts sur les cinq dimensions de l'échelle de l'étude.</p>
  <ul><li>On cote l'impact <b>le plus défavorable réaliste</b>, sans se demander si c'est probable : la vraisemblance viendra à l'atelier 4.</li>
  <li>La gravité d'un événement est calculée par l'outil : c'est l'impact le plus fort des cinq dimensions. Ne gonfle pas les petites choses, n'écrase pas les grosses.</li>
  <li>Puis le <b>socle de sécurité</b> : indique l'état d'application des quatre référentiels et enregistre les écarts constatés <b>qui touchent le périmètre</b> (les autres relèvent d'une autre étude).</li></ul>
  <p>Quand les contrôles sont au vert, valide l'atelier 1.</p>`,
  objectives: [
    { t: 'Les cinq événements redoutés sont cotés sur les cinq dimensions', c: safe(L => L.er.every(e => g(L, e.id))) },
    { t: 'ER3 (entrées bloquées un jour de match) est critique : missions et sécurité des personnes pèsent', c: safe(L => g(L, 'ER3') === 4 && Q.er(L, 'ER3').imp.mis === 4 && Q.er(L, 'ER3').imp.per === 3) },
    { t: 'ER2 (vol du fichier clients) est grave : notification CNIL et presse nationale, même sans arrêt de la vente', c: safe(L => g(L, 'ER2') === 3 && Q.er(L, 'ER2').imp.jur === 3 && Q.er(L, 'ER2').imp.mis === 1) },
    { t: 'Gravités calculées justes partout : ER1 grave, ER4 et ER5 significatives (pas surcotées)', c: safe(erOk) },
    { t: 'Socle : état d\'application juste pour les 4 référentiels ; les 5 écarts du périmètre sont enregistrés, pas ceux de la boutique ni des stagiaires', c: safe(L => L.refs.every(r => r.status === RK.REF_EXPECT[r.id]) && sameSet(L.gaps.map(x => x.id), ['EC1', 'EC2', 'EC3', 'EC4', 'EC7'])) },
    { t: 'L\'atelier 1 est validé', c: safe(L => L.wk.a1 === 'Validé' && L.study.state === 'En cours') },
  ],
  hints: [
    'Ouvre chaque ligne de <b>Événements redoutés</b> : la fiche liste les faits (un par dimension, dans l\'ordre : missions, financier, juridique, image, personnes). Lis l\'échelle en bas de la liste et choisis le niveau dont la description correspond au fait.',
    'Pièges : ER2 n\'arrête pas la vente (missions 1) mais impose une notification à la CNIL (juridique 3). ER3 provoque le report du match (missions 4) et une foule bloquée (personnes 3). ER4 et ER5 coûtent moins de 150 000 € et restent sur les réseaux sociaux : niveau 2.',
    'Socle : le PSP (prestataire de services de paiement) porte tout le paiement et le SAQ A est signé, donc PCI DSS est « Appliqué sans restriction ». L\'hygiène, l\'ISO 27001 et le RGPD ont des écarts : « Appliqué avec restrictions ». Aucun n\'est « Non appliqué ».',
    'Écarts : enregistre EC1, EC2, EC3, EC4 et EC7 avec une conséquence en une phrase. EC5 (boutique) et EC6 (stagiaires) existent mais sortent du périmètre. Puis <b>Valider l\'atelier 1</b> dans Cadre et participants.',
  ],
  solutionSteps: [
    'ER1 : missions 3, financier 3, juridique 2, image 3, personnes 1 → G3.',
    'ER2 : 1, 3, 3, 3, 1 → G3. ER3 : 4, 3, 2, 3, 3 → G4.',
    'ER4 : 2, 2, 1, 2, 1 → G2. ER5 : 2, 2, 1, 2, 2 → G2.',
    'Socle : hygiène, ISO 27001 et RGPD « Appliqué avec restrictions » ; PCI DSS « Appliqué sans restriction ».',
    'Écarts : EC1, EC2, EC3, EC4 et EC7, chacun avec sa conséquence (accès d\'un tiers non imputable, accès permanent sans MFA, restauration jamais testée, micrologiciel obsolète, AIPD périmée).',
    'Cadre et participants → Valider l\'atelier 1.',
  ],
  solve: L => S2(L) },

// ===================================================================== 3
{ id: 'risk-3', n: 3, title: 'Qui, et pour quoi faire ?', level: 'Intermédiaire', mins: 20, tag: 'Atelier 2 : sources de risque et objectifs visés', routers: {}, consoles: ['risk'], firstWindow: 'c:risk', console: { start: 'sr' },
  setup: L => { S1(L); S2(L); },
  brief: `<p>Atelier 2 avec Marion. Six couples <b>source de risque / objectif visé</b> (SR/OV) ont été proposés à partir de l'état de la menace (ANSSI, CERT-FR, presse du secteur) et de l'historique d'Aurora.</p>
  <ul><li>Cote chaque couple sur trois critères : <b>motivation</b>, <b>ressources</b>, <b>activité</b>. Les éléments de preuve sont affichés au-dessus de chaque échelle.</li>
  <li>La règle de sélection de l'étude additionne les trois critères : pertinence <b>élevée</b> à partir de 10, <b>moyenne</b> de 7 à 9, <b>faible</b> en dessous.</li>
  <li>Retiens les couples de pertinence moyenne ou élevée ; écarte les autres en justifiant. Une source très puissante n'est pas forcément pertinente.</li></ul>
  <p>Valide ensuite l'atelier 2.</p>`,
  objectives: [
    { t: 'Les six couples sont cotés d\'après les éléments de preuve', c: safe(L => Object.entries(RK.CP_EXPECT).every(([id, e]) => ['m', 'r', 'a'].every(k => cp(L, id)[k] === e[k]))) },
    { t: 'C1 (rançongiciel), C2 (revendeurs) et C5 (vol de données) : pertinence élevée calculée, retenus', c: safe(L => ['C1', 'C2', 'C5'].every(id => pert(L, id).lvl === 2 && cp(L, id).keep === true)) },
    { t: 'C3 (hacktivistes) : pertinence moyenne, retenu', c: safe(L => pert(L, 'C3').lvl === 1 && cp(L, 'C3').keep === true) },
    { t: 'C4 et C6 écartés avec justification, y compris l\'État aux ressources illimitées', c: safe(L => ['C4', 'C6'].every(id => cp(L, id).keep === false && String(cp(L, id).why).trim().length >= 10) && pert(L, 'C6').lvl === 0) },
    { t: 'L\'atelier 2 est validé', c: safe(L => L.wk.a2 === 'Validé') },
  ],
  hints: [
    'Ouvre chaque couple depuis <b>Sources de risque</b>. Lis la preuve avant de cliquer : « attaque récente contre Aurora » vaut 4 en activité, « attaques récentes dans le secteur » vaut 3.',
    'C2 : la dernière mise en vente a vu 2 300 comptes créés en dix minutes, c\'est une attaque contre Aurora (activité 4). C5 aussi, avec la violation VIO-2026-01 de TicketPlus. C1 : aucune attaque contre Aurora, mais plusieurs dans le secteur (3).',
    'C6 a des ressources illimitées (4) mais une motivation de 1 et aucune activité connue : 6, pertinence faible. Le score dit ce que les sources <b>veulent et font</b>, pas seulement ce qu\'elles <b>pourraient</b> faire.',
    'Retiens C1, C2, C3 et C5 (bouton « Retenir le couple »). Pour C4 et C6, rédige une justification puis « Écarter le couple ». Termine par <b>Valider l\'atelier 2</b>.',
  ],
  solutionSteps: [
    'C1 : 4, 3, 3 (10, élevée). C2 : 4, 2, 4 (10). C3 : 2, 2, 3 (7, moyenne).',
    'C4 : 1, 1, 1 (3, faible). C5 : 3, 3, 4 (10). C6 : 1, 4, 1 (6, faible).',
    'Retenir C1, C2, C3, C5.',
    'Écarter C4 et C6 avec une justification (aucun litige ; aucune motivation contre un club régional).',
    'Valider l\'atelier 2.',
  ],
  solve: L => S3(L) },

// ===================================================================== 4
{ id: 'risk-4', n: 4, title: 'La porte de service', level: 'Intermédiaire', mins: 30, tag: 'Atelier 3 : écosystème, menace, scénarios stratégiques', routers: {}, consoles: ['risk'], firstWindow: 'c:risk', console: { start: 'eco' },
  setup: L => { S1(L); S2(L); S3(L); },
  brief: `<p>Atelier 3 : l'<b>écosystème</b>. Karim a rempli à la hâte le tableau des sept parties prenantes. La cartographie le place en zone de veille partout ou presque : c'est rassurant, et c'est faux.</p>
  <ul><li>Ouvre chaque fiche et compare les cotations aux constats affichés : dépendance, pénétration, maturité cyber, confiance. Deux parties prenantes sont mal cotées.</li>
  <li>L'outil calcule le niveau de menace : <b>(dépendance × pénétration) ÷ (maturité × confiance)</b>, puis la zone (danger à partir de 2,5, contrôle à partir de 0,9). Marque <b>critiques</b> les parties prenantes en zone de danger.</li>
  <li>Crée le scénario stratégique du rançongiciel (couple C1) qui passe par l'écosystème et atteint l'indisponibilité de la vente et le vol du fichier clients.</li>
  <li>Ajoute au plan les mesures sur l'écosystème qui sortent les parties prenantes critiques de la zone de danger, y compris les mesures contractuelles. Puis valide l'atelier 3.</li></ul>`,
  objectives: [
    { t: 'Éditeur de la billetterie recoté (pénétration 4, confiance 2) : zone de danger calculée', c: safe(L => pp(L, 'PP2').p === 4 && pp(L, 'PP2').c === 2 && zone(L, 'PP2', false) === 'danger') },
    { t: 'TicketPlus recoté (maturité 1, confiance 2) : zone de danger calculée', c: safe(L => pp(L, 'PP5').m === 1 && pp(L, 'PP5').c === 2 && zone(L, 'PP5', false) === 'danger') },
    { t: 'Les autres parties prenantes gardent des cotations conformes aux constats', c: safe(L => Object.entries(RK.PP_EXPECT).every(([id, e]) => ['d', 'p', 'm', 'c'].every(k => pp(L, id)[k] === e[k]))) },
    { t: 'Les parties prenantes en zone de danger, et elles seules, sont marquées critiques', c: safe(L => L.pp.some(p => p.crit) && L.pp.every(p => !!p.crit === (zone(L, p.id, false) === 'danger'))) },
    { t: 'Scénario stratégique : C1 passe par l\'éditeur et atteint ER1 et ER2, rattaché au scénario opérationnel SO-01', c: safe(L => L.ss.some(s => s.cp === 'C1' && s.path.includes('PP2') && ['ER1', 'ER2'].every(e => s.er.includes(e)) && so(L, 'SO-01').ss === s.id)) },
    { t: 'M01 à M04 au plan : éditeur et TicketPlus hors de la zone de danger en vue résiduelle ; atelier 3 validé', c: safe(L => ['M01', 'M02', 'M03', 'M04'].every(m => inPlan(L, m)) && zone(L, 'PP2', true) !== 'danger' && zone(L, 'PP5', true) !== 'danger' && L.wk.a3 === 'Validé') },
  ],
  hints: [
    'Dans <b>Cartographie de l\'écosystème</b>, clique chaque partie prenante. Les constats parlent : l\'éditeur administre aussi l\'annuaire local de la billetterie, <b>en permanence</b> (pénétration maximale), et deux incidents mal expliqués ont dégradé la confiance.',
    'TicketPlus est à l\'origine de la violation VIO-2026-01 et n\'a jamais transmis son rapport : maturité 1, confiance 2. Regarde le disque glisser au centre de la cible quand tu changes la cotation.',
    'Coche « Partie prenante critique » sur les deux fiches en zone de danger. Puis <b>Scénarios stratégiques → Nouveau scénario</b> : couple C1, chemin « Éditeur de la billetterie », événements ER1 et ER2, une phrase. Le premier scénario opérationnel libre (SO-01) lui est rattaché.',
    'Sur les fiches de l\'éditeur et de TicketPlus, « Ajouter au plan » M01, M02, M03 et M04. Bascule la cartographie en vue « Résiduelle » : les deux disques sortent du cercle rouge. Termine par <b>Valider l\'atelier 3</b>.',
  ],
  solutionSteps: [
    'Éditeur de la billetterie : pénétration 4, confiance 2 → menace 16 ÷ 4 = 4,00, zone de danger.',
    'TicketPlus : maturité 1, confiance 2 → menace 6 ÷ 2 = 3,00, zone de danger.',
    'Cocher « Partie prenante critique » pour ces deux fiches seulement.',
    'Nouveau scénario : C1, chemin Éditeur de la billetterie, ER1 + ER2, « Un groupe criminel compromet la télémaintenance de l\'éditeur, vole la base clients puis chiffre la billetterie ».',
    'Ajouter au plan M01 (télémaintenance par le bastion), M02 (plan d\'assurance sécurité), M03 (clé d\'API restreinte), M04 (rapport d\'incident TicketPlus).',
    'Valider l\'atelier 3.',
  ],
  solve: L => S4(L) },

// ===================================================================== 5
{ id: 'risk-5', n: 5, title: 'Le mode opératoire', level: 'Intermédiaire', mins: 30, tag: 'Atelier 4 : graphe d\'attaque et vraisemblance', routers: {}, consoles: ['risk'], firstWindow: 'c:risk', console: { start: 'so/SO-01' },
  setup: L => { S1(L); S2(L); S3(L); S4(L); },
  brief: `<p>Atelier 4 avec Nathalie Roux. Le scénario stratégique du rançongiciel est posé ; il faut maintenant dire <b>comment</b>, techniquement, l'attaquant passerait par l'éditeur. Le scénario opérationnel <code>SO-01</code> est vide.</p>
  <ul><li>Construis le graphe d'attaque à partir de la bibliothèque d'actions élémentaires (références MITRE ATT&amp;CK), dans l'ordre <b>Connaître → Rentrer → Trouver → Exploiter</b>.</li>
  <li>Deux façons de rentrer sont crédibles : l'hameçonnage d'un technicien et l'achat du compte partagé. Garde-les toutes les deux : elles mènent au même endroit.</li>
  <li>N'ajoute pas ce qui n'appartient pas à ce mode opératoire (le Wi-Fi invité du stade, le déni de service).</li>
  <li>Un groupe de rançongiciel moderne vole avant de chiffrer : c'est la double extorsion.</li>
  <li>L'outil calcule la vraisemblance : un chemin vaut sa maille la plus faible, le scénario vaut son chemin le plus vraisemblable. Crée ensuite le risque <b>R1</b> avec son propriétaire métier, puis valide l'atelier 4.</li></ul>`,
  objectives: [
    { t: 'SO-01 est rattaché au scénario du rançongiciel et son graphe est cohérent (4 phases, aucun lien à rebours, aucune impasse)', c: safe(L => { const s = so(L, 'SO-01'); const ss = Q.ss(L, s.ss); return !!ss && ss.cp === 'C1' && !RK.soCheck(L, s).length; }) },
    { t: 'Les deux entrées (hameçonnage A3 et compte acheté A4) mènent à la télémaintenance A6', c: safe(L => hasEdge(L, 'SO-01', 'A3', 'A6') && hasEdge(L, 'SO-01', 'A4', 'A6')) },
    { t: 'Ni le Wi-Fi invité (A5) ni le déni de service (A10) dans ce mode opératoire', c: safe(L => so(L, 'SO-01').nodes.length >= 6 && !so(L, 'SO-01').nodes.includes('A5') && !so(L, 'SO-01').nodes.includes('A10')) },
    { t: 'Double extorsion : l\'exfiltration (A8) précède le chiffrement (A9)', c: safe(L => hasEdge(L, 'SO-01', 'A8', 'A9') && !hasEdge(L, 'SO-01', 'A9', 'A8')) },
    { t: 'Vraisemblance calculée du scénario : V3 (très vraisemblable)', c: safe(L => RK.soV(L, so(L, 'SO-01'), false) === 3) },
    { t: 'R1 créé avec Antoine Renaud pour propriétaire, niveau brut calculé élevé (G3 × V3) ; atelier 4 validé', c: safe(L => { const r = Q.riskBySo(L, 'SO-01'); const i = r && RK.riskInfo(L, r); return !!r && r.owner === 'ar' && i.gb === 3 && i.vb === 3 && i.lb === 2 && L.wk.a4 === 'Validé'; }) },
  ],
  hints: [
    'Dans <b>Scénarios opérationnels → SO-01</b>, la bibliothèque en bas de page liste les actions de ce mode opératoire. Le bouton « + » ajoute une action au graphe, dans la colonne de sa phase.',
    'Pour tracer un lien, clique une action dans le graphe puis la suivante. Recliquer le même couple supprime le lien. Les contrôles sous le graphe signalent les impasses et les liens à rebours.',
    'Graphe attendu : A1 et A2 (Connaître), A3 et A4 (Rentrer), A6 et A7 (Trouver), A8 puis A9 (Exploiter). Liens : A1→A3, A1→A4, A2→A4, A3→A6, A4→A6, A6→A7, A7→A8, A8→A9.',
    'Tous les chemins passent par des mailles V3 : vraisemblance V3. Dans la carte « Risque issu du scénario », choisis Antoine Renaud comme propriétaire, « Créer le risque », puis <b>Valider l\'atelier 4</b>.',
  ],
  solutionSteps: [
    'SO-01 → ajouter A1, A2, A3, A4, A6, A7, A8, A9.',
    'Liens : A1→A3, A1→A4, A2→A4, A3→A6, A4→A6, A6→A7, A7→A8, A8→A9.',
    'Vérifier : graphe cohérent, vraisemblance V3, chemin le plus vraisemblable surligné.',
    'Créer le risque « Rançongiciel sur la billetterie par la télémaintenance de l\'éditeur », propriétaire Antoine Renaud : R1, G3 × V3 = élevé.',
    'Valider l\'atelier 4.',
  ],
  solve: L => S5(L) },

// ===================================================================== 6
{ id: 'risk-6', n: 6, title: '50 000 euros, pas un de plus', level: 'Avancé', mins: 35, tag: 'Atelier 5 : PACS, résiduel, acceptation, transfert', routers: {}, consoles: ['risk'], firstWindow: 'c:risk', console: { start: 'matrix' },
  setup: L => { S1(L); S2(L); S3(L); S4(L); S5(L); },
  brief: `<p>Atelier 5. Les quatre risques sont au niveau <b>élevé</b> avant traitement. La direction a fixé une enveloppe de <b>50 000 €</b> pour 2027, mesures sur l'écosystème comprises. Claire Dubois ne validera rien au-delà.</p>
  <ul><li>Donne un <b>propriétaire</b> à chaque risque (le métier qui a l'autorité et le budget : Antoine Renaud pour la vente, Mehdi Bouzid pour les entrées), une option de traitement et une date de revue.</li>
  <li>Choisis les mesures du catalogue qui font le plus baisser le niveau par euro. R1 doit descendre à <b>faible</b> : c'est le seul scénario qui arrête la billetterie et vole les données à la fois. Il ne doit plus rester de risque élevé.</li>
  <li>Chaque mesure du plan a un responsable et une échéance dans l'exercice 2027.</li>
  <li>Les risques résiduels <b>moyens</b> sont acceptés formellement par leur propriétaire, pour 12 mois au plus.</li>
  <li>R1 fait aussi l'objet d'un transfert partiel au contrat cyber d'Aurora : enregistre-le avec les conditions que l'assureur exige vraiment.</li></ul>
  <p>Fais enfin valider le plan et les risques résiduels par le commanditaire.</p>`,
  objectives: [
    { t: 'Chaque risque a un propriétaire métier, l\'option « Réduire » et une date de revue', c: safe(L => L.risks.length >= 4 && L.risks.every(r => r.owner && !['me', 'mc', 'kh'].includes(r.owner) && r.opt === 'Réduire' && r.review)) },
    { t: 'Plan dans l\'enveloppe (50 000 € au plus) ; chaque mesure a un responsable et une échéance en 2027', c: safe(L => RK.pacsCost(L) <= RK.ENVELOPE && L.pacs.filter(p => p.status !== 'Abandonnée').every(p => p.owner && p.due && p.due <= '2027-12-31')) },
    { t: 'R1 au niveau résiduel faible (calculé)', c: safe(L => info(L, 'R1').lr === 0) },
    { t: 'Plus aucun risque résiduel élevé ou critique', c: safe(L => RK.kpi(L).above === 0 && L.risks.every(r => RK.riskInfo(L, r).lr != null)) },
    { t: 'Chaque risque résiduel moyen est accepté par son propriétaire, à son niveau actuel, pour 12 mois au plus', c: safe(L => { const ms = L.risks.filter(r => RK.riskInfo(L, r).lr === 1); return ms.length >= 1 && ms.every(r => r.acc && r.acc.lvl === 1 && r.acc.by === r.owner && DT.diff(r.acc.at, r.acc.until) <= 366); }) },
    { t: 'R1 : transfert partiel enregistré avec la plainte sous 72 heures, sans compter sur la prise en charge de la rançon', c: safe(L => { const r = risk(L, 'R1'); return !!r.ins && r.ins.cap > 0 && r.ins.cond.includes('plainte72') && !r.ins.cond.includes('rancon'); }) },
    { t: 'Plan et risques résiduels validés par Gérard Blanc', c: safe(L => !!L.validated && L.validated.by === 'gb' && L.wk.a5 === 'Validé') },
  ],
  hints: [
    'Commence par le <b>Registre des risques</b> : R2, R3 et R4 n\'ont pas de propriétaire. Ouvre chaque fiche, choisis le propriétaire, l\'option « Réduire » et une date de revue. Tenter « Éviter » ou « Transférer » comme option principale te dira pourquoi ce n\'est pas le bon choix ici.',
    'Page <b>Plan de traitement (PACS)</b> : M01 à M04 y sont déjà (18 000 €). Il reste 32 000 €. La carte « Traitement par risque » montre les mesures qui agissent sur chaque risque ; la colonne « Résiduel » se recalcule à chaque ajout.',
    'M06 (EDR, 18 000 €) et M08 (anti-DDoS, 14 000 €) sont tentantes mais font exploser l\'enveloppe. M05 (sauvegardes immuables, gravité de R1 −1), M07 (robots, R3) et M09 (mode dégradé des tourniquets, gravité de R4 −1) tiennent dans les 32 000 € et suppriment tout niveau élevé.',
    'Il reste deux risques moyens (R2 et R4) : fiche → « Accepté par » = leur propriétaire → « Enregistrer l\'acceptation ». Dans la fiche de R1, carte Transfert : plafond, franchise, et coche la plainte sous 72 h, la déclaration et les mesures minimales, pas la rançon. Puis « Faire valider par le commanditaire ».',
  ],
  solutionSteps: [
    'Registre : R2 et R3 → Antoine Renaud ; R4 → Mehdi Bouzid. R1 à R4 : option Réduire, revue au 12/07/2027.',
    'PACS : ajouter M05, M07 et M09 (total 50 000 €).',
    'Responsables et échéances : M01 Nathalie Roux 31/03 ; M02 Karim Haddad 26/02 ; M03 Sofiane Benali 29/01 ; M04 Marion Chevalier 15/02 ; M05 Nathalie Roux 31/03 ; M07 Sandrine Faure 29/01 ; M09 Mehdi Bouzid 04/02.',
    'Résiduels : R1 faible (G2 × V2), R2 moyen (G3 × V2), R3 faible (G2 × V2), R4 moyen (G3 × V2).',
    'R2 : acceptation par Antoine Renaud jusqu\'au 10/01/2028. R4 : acceptation par Mehdi Bouzid jusqu\'au 10/01/2028.',
    'R1 → Transfert : contrat cyber, plafond 500 000 €, franchise 20 000 €, conditions plainte 72 h + déclaration + mesures minimales.',
    'PACS → Faire valider par le commanditaire → Soumettre.',
  ],
  solve: L => S6(L) },

// ===================================================================== 7
{ id: 'risk-7', n: 7, title: 'La règle et l\'exception', level: 'Avancé', mins: 35, tag: 'PSSI, revue, dérogations', routers: {}, consoles: ['risk'], firstWindow: 'c:risk', console: { start: 'pssi' },
  setup: L => { S1(L); S2(L); S3(L); S4(L); S5(L); S6(L); },
  brief: `<p>Le plan est validé ; la <b>PSSI</b> d'Aurora, elle, date de 2024 et sa revue annuelle est dépassée depuis deux ans. Deux demandes de dérogation attendent, et une troisième, accordée l'été dernier, n'a jamais été refermée.</p>
  <ul><li>Ouvre une nouvelle version. Chaque règle en vigueur doit avoir un <b>responsable</b>.</li>
  <li>La règle <code>R-MAJ-01</code> promet des correctifs « le jour de leur publication » : personne ne la respecte. Réécris-la pour qu'elle soit tenable et vérifiable, avec les délais par priorité de la procédure PR-VUL-01 (cours Vulnérabilités).</li>
  <li>Ajoute la règle qui encadre la <b>télémaintenance des prestataires</b> (domaine Prestataires et accès distants) avec toutes ses exigences, déclinée par la procédure et la charte qui s'y rapportent, et liée à la mesure M01.</li>
  <li>Fais approuver la version par l'autorité qui engage Aurora, avec une prochaine revue dans l'année, puis diffuse-la.</li>
  <li>Instruis les dérogations : analyse le risque pendant la dérogation, compense, limite la durée au juste besoin, fais approuver au bon niveau. Un refus propose toujours une alternative.</li></ul>`,
  objectives: [
    { t: 'PSSI version 2.0 approuvée par Gérard Blanc, prochaine revue dans les 12 mois, publiée et diffusée', c: safe(L => L.pssi.version === '2.0' && L.pssi.approver === 'gb' && L.pssi.state === 'Publiée' && L.pssi.approved === L.today && DT.diff(L.today, L.pssi.next) <= 366) },
    { t: 'Toutes les règles en vigueur ont un responsable', c: safe(L => L.pssi.rules.filter(r => r.status === 'En vigueur').every(r => r.owner)) },
    { t: 'R-MAJ-01 tenable : délais P1 à P4 de PR-VUL-01, plus de promesse « le jour de leur publication », déclinée par PR-VUL-01', c: safe(L => { const r = rule(L, 'R-MAJ-01'); return !!r.sla && ['P1', 'P2', 'P3', 'P4'].every(k => r.sla[k] === RK.SLA_REF[k]) && !/jour de leur publication/i.test(r.text) && r.docs.includes('PR-VUL-01') && r.status === 'En vigueur'; }) },
    { t: 'Nouvelle règle de télémaintenance : bastion, nominatif, MFA, ouverture sur demande, journalisation ; déclinée par PR-ACC-04 et CH-02, liée à M01', c: safe(L => L.pssi.rules.some(r => r.isNew && r.status === 'En vigueur' && r.dom === 'Prestataires et accès distants' && ['bastion', 'nominatif', 'mfa', 'demande', 'journal'].every(q => r.req.includes(q)) && ['PR-ACC-04', 'CH-02'].every(d => r.docs.includes(d)) && r.meas.includes('M01') && r.owner)) },
    { t: 'DRG-2027-01 accordée jusqu\'au 30 avril au plus, approuvée par la RSSI et le propriétaire de R1, avec un risque R1 qui reste faible pendant la dérogation', c: safe(L => { const d = drg(L, 'DRG-2027-01'); const r = risk(L, 'R1'); const x = r && RK.riskDuringDrg(L, r, d); return d.state === 'Accordée' && d.end <= '2027-04-30' && d.approvers.includes('mc') && (d.approvers.includes(r.owner) || d.approvers.includes('gb')) && !!x && x.l === 0; }) },
    { t: 'DRG-2027-02 (export du fichier clients sur clé USB) refusée avec une alternative', c: safe(L => { const d = drg(L, 'DRG-2027-02'); return d.state === 'Refusée' && String(d.alt).trim().length >= 10; }) },
    { t: 'Plus aucune dérogation échue encore active : DRG-2026-04 clôturée', c: safe(L => drg(L, 'DRG-2026-04').state === 'Clôturée' && RK.kpi(L).drgExpired === 0) },
  ],
  hints: [
    'Page <b>PSSI</b> : « Nouvelle version » ouvre la 2.0 en brouillon. Le tableau des règles signale en rouge celles qui n\'ont pas de responsable (R-IAM-01, R-IAM-03, R-SAV-02) : ouvre chacune, choisis un responsable, enregistre.',
    'Dans R-MAJ-01, remplace l\'énoncé par une phrase qui renvoie aux délais par priorité, saisis P1 24, P2 168, P3 720, P4 2160 (heures) et coche PR-VUL-01. Puis « Ajouter une règle » : domaine Prestataires et accès distants, exigences bastion, nominatif, MFA, sur demande, journal, documents PR-ACC-04 et CH-02, mesure M01.',
    'Approbation : Gérard Blanc, prochaine revue dans l\'année, puis « Publier et diffuser ». Dans <b>Dérogations</b>, ouvre DRG-2027-01 : l\'analyse montre le niveau de R1 pendant la dérogation. Coche les compensations et regarde-le changer : il doit rester faible.',
    'DRG-2027-01 : fin au 30/04/2027 (version 8.2 fin mars, plus un mois), approbateurs Marion Chevalier et Antoine Renaud, motivation, « Accorder ». DRG-2027-02 : motivation + alternative (extraction minimale par le transfert sécurisé), « Refuser ». DRG-2026-04 : échue au 31/12 → « Clôturer la dérogation ».',
  ],
  solutionSteps: [
    'PSSI → Nouvelle version (2.0 en brouillon).',
    'Responsables : R-IAM-01 Nathalie Roux, R-IAM-03 Karim Haddad, R-SAV-02 Nathalie Roux.',
    'R-MAJ-01 : énoncé « Les correctifs de sécurité sont appliqués dans les délais fixés pour chaque priorité (P1 à P4) par la procédure PR-VUL-01… », P1 24 h, P2 168 h, P3 720 h, P4 2 160 h, déclinée par PR-VUL-01.',
    'Ajouter une règle : Prestataires et accès distants, énoncé sur la télémaintenance par le bastion, responsable Nathalie Roux, les six exigences, PR-ACC-04 et CH-02, mesure M01.',
    'Approuvée par Gérard Blanc, prochaine revue le 10/01/2028 → Approuver → Publier et diffuser.',
    'DRG-2027-01 : compensations K1, K2, K3 ; fin 30/04/2027 ; approbateurs Marion Chevalier et Antoine Renaud ; motivation → Accorder (R1 reste faible).',
    'DRG-2027-02 : motivation + alternative (extraction minimale, transfert sécurisé, contrat de sous-traitance) → Refuser. DRG-2026-04 → Clôturer la dérogation.',
  ],
  solve: L => S7(L) },

// ===================================================================== 8
{ id: 'risk-8', n: 8, title: 'Avant le derby', level: 'Avancé', mins: 40, tag: 'Boss : menace nouvelle, homologation, comité', routers: {}, consoles: ['risk'], firstWindow: 'c:risk', console: { start: 'inbox' },
  setup: setupBoss,
  brief: `<p>Lundi 25 janvier 2027, douze jours avant le derby du 6 février. Deux messages t'attendent dans l'Atelier Risques. Samedi, la billetterie a subi un déni de service revendiqué par un groupe qui promet de « fermer les portes du derby ». Et le comité de direction du 1er février veut à la fois une synthèse et une décision d'homologation.</p>
  <ul><li>La menace a changé : <b>remets à jour la cotation</b> du couple concerné. Les niveaux se recalculent seuls ; regarde lequel remonte.</li>
  <li>Traite ce risque avant le derby, même si cela dépasse l'enveloppe : c'est le comité qui financera, à condition qu'on le lui demande clairement et pour le bon montant.</li>
  <li>Mets la <b>déclaration d'applicabilité</b> en cohérence avec le plan : chaque mesure de l'annexe A liée à une mesure du plan est applicable, justifiée par le traitement du risque.</li>
  <li>Prépare la <b>décision d'homologation</b> que Gérard Blanc signera : sincère au regard des mesures encore en cours, limitée dans le temps, avec ses réserves.</li>
  <li>Prépare la <b>synthèse du comité</b> : les trois risques que le classement calculé fait ressortir, un message factuel, et la décision de financement demandée, au montant exact du dépassement. Puis présente-la.</li></ul>`,
  objectives: [
    { t: 'Couple C3 recoté : activité 4 (attaque récente contre Aurora) ; R4 remonte à V3 en brut, calculé', c: safe(L => cp(L, 'C3').a === 4 && info(L, 'R4').vb === 3 && L.wk.a2 === 'Validé') },
    { t: 'M08 (anti-déni de service) au plan, avec un responsable et une échéance avant le derby', c: safe(L => { const p = Q.pacs(L, 'M08'); return inPlan(L, 'M08') && !!p.owner && !!p.due && p.due < RK.DERBY; }) },
    { t: 'R4 revient au niveau résiduel faible et aucun risque résiduel n\'est élevé ou critique', c: safe(L => info(L, 'R4').lr === 0 && RK.kpi(L).above === 0) },
    { t: 'Déclaration d\'applicabilité : chaque mesure de l\'annexe A liée au plan est applicable, justifiée par le traitement d\'un risque', c: safe(L => { const cs = linkedCtrls(L); return cs.length >= 8 && cs.every(c => L.soa[c] && L.soa[c].app === true && L.soa[c].just === RK.SOA_JUST[0]); }) },
    { t: 'Homologation provisoire avec réserves, signée par Gérard Blanc, pour 6 mois au plus', c: safe(L => { const h = L.homol; return !!h && h.decision === 'Homologation provisoire (avec réserves)' && h.by === 'gb' && h.months >= 1 && h.months <= 6 && String(h.cond).trim().length >= 20; }) },
    { t: 'Synthèse : les trois risques du classement calculé et le message factuel', c: safe(L => sameSet(L.cmt.top, RK.topRisks(L)) && L.cmt.msg === 'facts') },
    { t: 'Financement demandé au montant exact du dépassement de l\'enveloppe, synthèse présentée au comité', c: safe(L => { const a = L.cmt.asks.find(x => x.k === 'budget'); const over = RK.kpi(L).over; return over > 0 && !!a && Math.abs(a.amount - over) < 1 && L.cmt.state === 'Présentée' && !!L.cmt.snap; }) },
  ],
  hints: [
    'Lis les deux <b>Messages</b>. Le déni de service de samedi est revendiqué contre Aurora : dans <b>Sources de risque → C3</b>, l\'activité passe à « Attaques récentes contre Aurora ». La <b>Synthèse des risques</b> montre R4 qui remonte. Revalide l\'atelier 2.',
    'Dans le PACS, ajoute M08 (protection anti-déni de service), responsable Sofiane Benali, échéance avant le 6 février. Le dépassement (14 000 €) s\'affiche en rouge : c\'est le montant à demander, pas une raison d\'attendre.',
    'Déclaration d\'applicabilité : les lignes en surbrillance sont liées à une mesure du plan sans être « Applicable » + « Traitement d\'un risque (PACS) ». Homologation : une homologation sans réserve est refusée tant que des mesures sont en cours ; choisis la provisoire, Gérard Blanc, 6 mois, et écris les réserves.',
    'Comité de direction : coche les trois risques indiqués sous « Classement calculé », choisis le message qui expose des faits et une décision (ni tout vert, ni jargon, ni panique), coche le financement complémentaire avec le montant du dépassement, puis « Présenter au comité ».',
  ],
  solutionSteps: [
    'Messages : lire les deux messages.',
    'Sources de risque → C3 : activité 4. R4 passe de V2 à V3 en brut, au niveau critique. Valider l\'atelier 2.',
    'PACS : ajouter M08, responsable Sofiane Benali, échéance 04/02/2027. Dépassement de 14 000 €.',
    'Déclaration d\'applicabilité : 5.20, 5.22, 5.30, 8.2, 8.3, 8.5, 8.13, 8.20 et 8.26 → Applicable, « Traitement d\'un risque (PACS) ».',
    'Homologation : « Homologation provisoire (avec réserves) », Gérard Blanc, 6 mois, réserves (M01, M05, M08 réalisées à l\'échéance ; revue anticipée en cas d\'incident).',
    'Comité : cocher les trois risques du classement calculé (R2, R4, R1), message factuel, financement complémentaire de 14 000 € → Présenter au comité.',
  ],
  solve: L => S8(L) },
];
})(typeof window !== 'undefined' ? window : globalThis);
