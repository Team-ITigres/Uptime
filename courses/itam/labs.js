/* Uptime · Gestion du parc et des licences — missions (window.LABS). Cours de pilotage 100 % console : solutionSteps + solve(L, api).
   Chaque objectif relit l'état réel de l'outil de gestion de parc (fiches, règles, contrats, documents, licences, catalogue
   normalisé, position de licences), jamais la frappe. Les missions s'enchaînent : X.SOLVES garde les solutions pour createLab. */
(function (G) {
'use strict';
const X = G.ITAM, Q = X.q; const { DT } = X.util;
const act = (L, op, a) => X.act(L, op, a);
const N = (L, n) => Q.byName(L, n);
const id = (L, n) => (N(L, n) || {}).id;
const TODAY = X.TODAY;
const alive = (L, i) => { const a = Q.asset(L, i); return a && !a.del ? a : null; };
const linked = (L, doc, t, i) => X.api.linked(L, doc, t, i);
const LOT = X.NEWLOT, MISS = X.NEWLOT_MISSING;
const GHOSTS = ['AUR-LT-0088', 'AUR-LT-0131', 'AUR-LT-0163', 'AUR-LT-0172'];
const ROLE_LOC = { 'antoine.renaud': 'Stade > Billetterie', 'thomas.martin': 'Siège > Étage 1', 'ines.morel': 'Siège > Étage 1', 'olivier.masson': 'Stade > Local technique', 'paul.leroy': 'Siège > Étage 2', 'claire.dubois': 'Siège > Étage 2' };

// ---------------------------------------------------------------- ensembles de référence (calculés sur l'état, jamais écrits en dur)
const lot120 = L => L.meta.newSerials.map(s => Q.bySerial(L, s)[0]).filter(Boolean);
const waveNew = (L, login) => N(L, X.WAVE1.find(w => w[0] === login)[1]);
const waveOld = (L, login) => Q.asset(L, L.meta.wave1Old[login]);
const M4 = L => {
  const pre = ['AUR-LT-0008', 'AUR-LT-0011', 'AUR-LT-0019', 'AUR-LT-0036', 'AUR-LT-0047', 'AUR-LT-0055'].map(n => Q.allByName(L, n)[0]);
  const wave = X.WAVE1.map(w => waveOld(L, w[0]));
  const ced = ['ines.morel', 'olivier.masson'].map(l => waveOld(L, l));
  const erased = pre.concat(wave);
  const typo = Q.allByName(L, 'AUR-LT-0024')[0], ssd = Q.allByName(L, 'AUR-LT-0041')[0];
  const reform = erased.filter(a => !ced.includes(a)).concat([ssd]);
  return { erased, ced, reform, typo, ssd };
};
const normName = (L, key) => { const n = X.normalize(L.dictApplied, key); return n && !n.ignore ? n.name : null; };
const visioSet = L => L.assets.filter(a => !a.del && a.it === 'Computer' && /(^|,)(visfr|visen)(,|$)/.test(a.sw)).map(a => a.id);
const oracleJava = L => L.assets.filter(a => !a.del && a.it === 'Computer' && /(^|,)(j8|j8b|jdk17)(,|$)/.test(a.sw)).map(a => a.id);
const sameSet = (a, b) => a.length === b.length && a.slice().sort((x, y) => x - y).join() === b.slice().sort((x, y) => x - y).join();
const auditProject = L => L.projects.find(p => /audit/i.test(p.name));
const biChange = L => { const bi = N(L, 'SRV-BI01'); return bi && L.changes.find(c => c.status !== 'Annulé' && c.items.some(i => i.t === 'Computer' && i.id === bi.id)); };

// ---------------------------------------------------------------- solutions (réutilisées comme état de départ des missions suivantes)
function S1(L) {
  act(L, 'blacklist.add', { type: 'Numéro de série', value: X.OEM_SERIAL });
  act(L, 'blacklist.add', { type: 'UUID', value: X.OEM_UUID });
  for (const r of [2, 3, 4]) act(L, 'rule.toggle', { id: r, on: true });
  act(L, 'asset.trash', { ids: L.meta.dups.map(d => d[1]) });
  act(L, 'mass', { ids: GHOSTS.map(n => id(L, n)), field: 'status', value: 'À localiser' });
  act(L, 'ticket.add', { type: 'Incident', title: 'AUR-LT-0119 : l\'agent GLPI ne remonte plus d\'inventaire depuis le 02/10/2026', content: 'Le poste se synchronise avec Intune (14/03/2027) mais l\'agent d\'inventaire est silencieux. Réinstaller l\'agent par Intune et vérifier le service.', cat: 'Poste de travail', items: [{ t: 'Computer', id: id(L, 'AUR-LT-0119') }] });
  const nid = act(L, 'unmanaged.convert', { id: 1 });
  act(L, 'asset.set', { id: nid, patch: { status: 'En service' } });
  act(L, 'ticket.add', { type: 'Incident', title: 'Appareil personnel connecté au réseau interne : PC-PERSO-HUGO', content: 'Vu le 12/03/2027 sur le VLAN des postes (10.20.20.143). À retirer du réseau et à signaler au RSSI.', cat: 'Sécurité', items: [{ t: 'Unmanaged', id: 2 }] });
}
function S2(L) {
  const r = act(L, 'asset.add', { it: 'Computer', fields: { name: 'AUR-LT-0419', serial: MISS.rma, mfr: LOT.mfr, model: LOT.model, type: 'Portable', status: 'Retour fournisseur', loc: 'Siège > Stock IT' } });
  const s = act(L, 'asset.add', { it: 'Computer', fields: { name: 'AUR-LT-0420', serial: MISS.stock, mfr: LOT.mfr, model: LOT.model, type: 'Portable', status: 'En stock', loc: 'Siège > Stock IT' } });
  const ids = lot120(L).map(a => a.id);
  for (const [field, value] of [['ic.supplier', 'distrinet'], ['ic.order', LOT.order], ['ic.bl', LOT.bl], ['ic.invoice', LOT.invoice], ['ic.buy', LOT.buy], ['ic.delivery', LOT.delivery], ['ic.value', LOT.value], ['ic.wStart', LOT.delivery], ['ic.wMonths', LOT.wMonths], ['ic.amort', LOT.amort], ['ic.amortYears', LOT.amortYears]]) act(L, 'mass', { ids, field, value });
  act(L, 'contract.item.add', { id: LOT.contract, ids });
  for (const [login, name] of X.WAVE1) {
    act(L, 'asset.set', { id: id(L, name), patch: { user: login, status: 'En service', loc: ROLE_LOC[login], 'ic.use': TODAY } });
    act(L, 'asset.set', { id: L.meta.wave1Old[login], patch: { user: '', status: 'En attente d\'effacement', loc: 'Siège > Stock IT' } });
  }
  const wave = new Set(X.WAVE1.map(w => id(L, w[1])));
  const rest = ids.filter(i => !wave.has(i) && i !== r);
  act(L, 'mass', { ids: rest, field: 'status', value: 'En stock' }); act(L, 'mass', { ids: rest, field: 'loc', value: 'Siège > Stock IT' });
  void s;
}
function S3(L) {
  act(L, 'contract.set', { id: 'CTR-0004', patch: { maxItems: 5 } });
  act(L, 'doc.link', { doc: 'DOC-110', t: 'Contract', ids: ['CTR-0004'] });
  act(L, 'contract.item.add', { id: 'CTR-0004', ids: [id(L, 'SRV-BACKUP01')] });
  act(L, 'contract.set', { id: 'CTR-0007', patch: { alert: 'Préavis' } });
  act(L, 'contract.cost.add', { id: 'CTR-0007', cost: { name: 'Redevance juin 2027 - mai 2028 (reconduction)', begin: '2027-06-01', end: '2028-05-31', value: 2400, budget: 'BUD-2027-INF' } });
  const d = act(L, 'doc.add', { name: 'Lettre de résiliation Mobilix (recommandé avec accusé de réception)', cat: 'Courrier', text: 'Dénonciation du contrat MBX-AUR-23 à l\'échéance du 30/06/2027.' });
  act(L, 'doc.link', { doc: d, t: 'Contract', ids: ['CTR-0009'] });
  act(L, 'contract.set', { id: 'CTR-0009', patch: { status: 'Résiliation envoyée' } });
  act(L, 'contract.set', { id: 'CTR-0015', patch: { begin: X.BILLETIX.begin, duration: X.BILLETIX.duration, notice: X.BILLETIX.notice, renewal: 'Tacite', period: X.BILLETIX.period, alert: 'Préavis', num: 'BTX-SUP-2025-044' } });
  act(L, 'doc.link', { doc: 'DOC-111', t: 'Contract', ids: ['CTR-0015'] });
}
function S4(L) {
  const m = M4(L);
  act(L, 'lic.item.del', { id: 'LIC-007', ids: L.lics.find(l => l.id === 'LIC-007').items.filter(i => m.erased.concat([m.ssd, m.typo]).some(a => a.id === i)) });
  act(L, 'mass', { ids: m.reform.map(a => a.id), field: 'status', value: 'Réformé' });
  act(L, 'mass', { ids: m.ced.map(a => a.id), field: 'status', value: 'Cédé' });
  act(L, 'mass', { ids: m.reform.concat(m.ced).map(a => a.id), field: 'ic.decom', value: TODAY });
  act(L, 'doc.link', { doc: 'DOC-120', t: 'Computer', ids: m.erased.map(a => a.id) });
  act(L, 'doc.link', { doc: 'DOC-121', t: 'Computer', ids: [m.ssd.id] });
  act(L, 'doc.link', { doc: 'DOC-122', t: 'Computer', ids: m.reform.map(a => a.id) });
  act(L, 'doc.link', { doc: 'DOC-123', t: 'Computer', ids: m.ced.map(a => a.id) });
  act(L, 'ticket.add', { type: 'Incident', title: 'Recyclea : certificat d\'effacement à corriger pour AUR-LT-0024', content: `Le certificat du 12/03/2027 porte le n° ${(X.q.doc(L, 'DOC-120').body.serials.find(s => s.slice(0, -1) === m.typo.serial.slice(0, -1)))} au lieu de ${m.typo.serial}. Merci d'émettre un certificat corrigé.`, cat: 'Fournisseur', items: [{ t: 'Computer', id: m.typo.id }] });
}
function S5(L) {
  act(L, 'dict.set', { id: 1, patch: { name: 'Visio LTSC 2021 (volume)', crit: [{ f: 'name', op: 'contains', v: 'Visio LTSC' }], act: { name: 'Microsoft Visio LTSC Professional 2021', publisher: 'Microsoft Corporation' } } });
  act(L, 'dict.add', { rule: { name: 'Visio Plan 2 (abonnement)', crit: [{ f: 'name', op: 'contains', v: 'Visio Plan 2' }], act: { name: 'Microsoft Visio Plan 2', publisher: 'Microsoft Corporation' } } });
  act(L, 'dict.add', { rule: { name: 'Oracle Java SE (toutes versions)', cond: 'AND', crit: [{ f: 'publisher', op: 'contains', v: 'Oracle' }, { f: 'name', op: 'contains', v: 'Java' }], act: { name: 'Oracle Java SE', publisher: 'Oracle Corporation' } } });
  act(L, 'dict.add', { rule: { name: 'Redistribuables Visual C++', crit: [{ f: 'name', op: 'starts', v: 'Microsoft Visual C++' }], act: { ignore: true } } });
  act(L, 'dict.replay', {});
  for (const k of ['any', 'rar', 'drop']) act(L, 'sw.set', { name: normName(L, k), patch: { cat: 'Interdit' } });
  const want = visioSet(L); const l = Q.lic(L, 'LIC-004');
  act(L, 'lic.item.del', { id: 'LIC-004', ids: l.items.filter(i => !want.includes(i)) });
  act(L, 'lic.item.add', { id: 'LIC-004', ids: want.filter(i => !Q.lic(L, 'LIC-004').items.includes(i)) });
}
function S6(L) {
  for (const [srv, e] of Object.entries(X.ELP_EXPECT)) act(L, 'elp.row', { srv, patch: { mode: e.mode, ed: e.ed, cores: e.cores, why: '' } });
  act(L, 'change.add', { title: 'SRV-BI01 : rétrograder SQL Server 2022 Enterprise en Standard et passer à 4 vCPU', content: 'Aucune fonctionnalité réservée à Enterprise utilisée (vérifié avec sys.dm_db_persisted_sku_features sur chaque base). Pic CPU de 15 % sur 6 vCPU.', items: [{ t: 'Computer', id: id(L, 'SRV-BI01') }] });
  act(L, 'elp.cal', { patch: { p1type: 'Utilisateur', p1qty: 312, p2type: 'Appareil', p2qty: 20, ver: '2025' } });
  act(L, 'elp.freeze', {});
}
function S7(L) {
  const p = act(L, 'project.add', { name: 'Audit de licences Microsoft 2027', code: 'AUD-MS-2027', manager: 'resp.infra', end: '2027-04-12', content: 'Interlocuteur unique : responsable infrastructure. Périmètre : Aurora SAS ; SQL Server, Windows Server, CAL Windows Server.' });
  act(L, 'project.team', { id: p, login: 'karim.haddad' }); act(L, 'project.team', { id: p, login: 'claire.dubois' });
  act(L, 'doc.unlink', { doc: 'DOC-134', t: 'License', id: 'LIC-003' });
  act(L, 'doc.link', { doc: 'DOC-135', t: 'License', ids: ['LIC-001'] });
  act(L, 'doc.link', { doc: 'DOC-132', t: 'License', ids: ['LIC-003'] }); act(L, 'doc.link', { doc: 'DOC-133', t: 'License', ids: ['LIC-003'] });
  act(L, 'lic.set', { id: 'LIC-003', patch: { qty: 330 } });
  const d = act(L, 'elp.export', {}); act(L, 'doc.link', { doc: d, t: 'Project', ids: [String(p)] });
  act(L, 'doc.link', { doc: 'DOC-136', t: 'Project', ids: [String(p)] });
  act(L, 'audit.export', { ent: 'aurora', products: X.AUDIT_SCOPE.slice() });
}
function S8(L) {
  const c = biChange(L); act(L, 'change.set', { id: c.id, patch: { status: 'Clos' } });
  act(L, 'lic.set', { id: 'LIC-001', patch: { expire: '2030-03-31', qty: 16 } });
  act(L, 'doc.link', { doc: 'DOC-140', t: 'License', ids: ['LIC-001'] });
  act(L, 'lic.user.del', { id: 'LIC-005', logins: X.LEAVERS_LIC });
  act(L, 'lic.user.add', { id: 'LIC-005', logins: X.HIRES });
  act(L, 'sw.set', { name: 'Oracle Java SE', patch: { cat: 'Interdit' } });
  act(L, 'change.add', { title: 'Remplacer Oracle Java par Eclipse Temurin sur les postes', content: 'Désinstallation d\'Oracle Java SE 8 et 17, déploiement de Temurin 8, 17 ou 21 selon l\'application, par Intune.', items: oracleJava(L).map(i => ({ t: 'Computer', id: i })) });
  act(L, 'report.save', { name: 'Indicateurs ITAM du 1er trimestre 2027', ind: X.INDICATORS.filter(i => i[2]).map(i => i[0]) });
}
X.SOLVES = { 1: S1, 2: S2, 3: S3, 4: S4, 5: S5, 6: S6, 7: S7 };
X.SETUPS[8] = L => { L.docs.push({ id: 'DOC-140', name: 'Bon de commande BC-2027-031 : SQL Server Standard 2 cœurs × 8, abonnement 3 ans', cat: 'Preuve d\'achat', date: '2027-03-24', body: { kind: 'invoice', lines: [['SQL Server Standard, pack de 2 cœurs, abonnement 3 ans (CSP), du 01/04/2027 au 31/03/2030', 8, 4150]], note: 'Bon de commande signé par Karim Haddad le 24/03/2027.' }, links: [], file: 'BC-2027-031.pdf', by: 'karim.haddad' }); L.today = '2027-03-29'; };

G.LABS = [
// ======================================================================= 1
{ id: 'itam-1', n: 1, title: 'Un inventaire qui dit la vérité', level: 'Fondation', mins: 25, routers: {}, consoles: ['parc'], firstWindow: 'c:parc',
  console: { start: 'report/recon' },
  brief: `<p>Claire Dubois (DAF) veut la liste des postes et leur valeur pour le commissaire aux comptes. Trois sources, trois chiffres : l'outil de gestion de parc, Intune et l'annuaire ne sont pas d'accord. Avant d'exporter quoi que ce soit, tu rends l'inventaire fiable.</p>
  <ul><li>Depuis le 8 janvier, trois règles de liaison par matériel sont désactivées (incident des deux postes de billetterie à carte mère remplacée) : chaque réinstallation crée une nouvelle fiche.</li>
  <li>Le rapport <b>Rapprochement GLPI / Intune / annuaire</b> (Outils &gt; Rapports) croise les trois sources.</li>
  <li>Politique d'Aurora (document « Politique de gestion du parc ») : plus de 90 jours sans remontée et absent d'Intune = statut <b>À localiser</b>, jamais une suppression.</li></ul>`,
  objectives: [
    { t: 'Règles « Computer update (by serial + uuid) », « (by serial) » et « (by uuid) » réactivées', c: L => ['serialuuid', 'serial', 'uuid'].every(k => (L.rules.find(r => r.kind === k) || {}).active) },
    { t: 'Numéro de série et UUID génériques en liste noire : AUR-BIL-09 et AUR-BIL-11 restent deux fiches distinctes', c: L => L.blacklist.some(b => b.type === 'Numéro de série' && b.value === X.OEM_SERIAL) && L.blacklist.some(b => b.type === 'UUID' && b.value === X.OEM_UUID) && !L.inv.misMerge && !!N(L, 'AUR-BIL-09') && !!N(L, 'AUR-BIL-11') },
    { t: 'Trois doublons résolus : une seule fiche active par numéro de série, celle qui garde les informations financières, mise à jour par l\'inventaire', c: L => L.meta.dups.every(([o]) => { const s = Q.asset(L, o).serial; const act1 = Q.bySerial(L, s); return act1.length === 1 && +act1[0].ic.value > 0 && act1[0].lastInv >= '2027-03-01'; }) },
    { t: 'Les 4 postes fantômes (plus de 90 jours sans remontée, absents d\'Intune) passés « À localiser », et aucun autre', c: L => GHOSTS.every(n => (N(L, n) || {}).status === 'À localiser') && L.assets.filter(a => !a.del && a.status === 'À localiser').length === 4 },
    { t: 'AUR-LT-0119 laissé en service (il se synchronise avec Intune) et un ticket ouvert sur cet élément pour réparer son agent', c: L => { const a = N(L, 'AUR-LT-0119'); return !!a && a.status === 'En service' && X.api.ticketWith(L, 'Computer', a.id); } },
    { t: 'AUR-LT-0219 converti d\'équipement non géré en ordinateur « En service » de l\'entité Aurora SAS', c: L => { const a = L.assets.find(x => !x.del && x.it === 'Computer' && x.name === 'AUR-LT-0219'); return !!a && a.status === 'En service' && a.ent === 'aurora'; } },
    { t: 'PC-PERSO-HUGO non converti, signalé par un ticket lié à l\'équipement non géré', c: L => !Q.unmanaged(L, 2).done && X.api.ticketWith(L, 'Unmanaged', 2) },
  ],
  hints: [
    'Commence par <b>Configuration &gt; Intitulés &gt; Listes noires</b> et <b>Administration &gt; Règles</b> : si tu réactives la liaison par numéro de série avant de neutraliser « To be filled by O.E.M. », les deux postes de billetterie se confondent à nouveau.',
    'Ajoute en liste noire le numéro de série <code>To be filled by O.E.M.</code> et l\'UUID <code>03000200-0400-0500-0006-000700080009</code>, puis active les règles 2, 3 et 4 (bouton <b>Activer</b>).',
    'Doublons : dans le rapport, filtre « Numéro de série en double ». Compare les deux fiches : la plus ancienne porte l\'onglet <b>Gestion</b> rempli et les contrats ; c\'est la plus récente, vide, qui part à la corbeille. Le prochain inventaire met alors à jour l\'ancienne.',
    'Fantômes : Parc &gt; Ordinateurs, critère <b>Dernier inventaire</b> avant <b>Il y a 90 jours</b>. Écarte les postes en attente d\'effacement, les doublons et AUR-LT-0119 (présent dans Intune). Pour 0119 et PC-PERSO-HUGO, ouvre la fiche puis <b>Nouveau ticket pour cet élément</b> ; AUR-LT-0219 se convertit depuis Parc &gt; Équipements non gérés.',
  ],
  solutionSteps: [
    'Configuration &gt; Intitulés &gt; Listes noires : ajouter « Numéro de série » = To be filled by O.E.M. et « UUID » = 03000200-0400-0500-0006-000700080009.',
    'Administration &gt; Règles &gt; Règles d\'import et de liaison des équipements : activer « Computer update (by serial + uuid) », « Computer update (by serial) » et « Computer update (by uuid) ».',
    'Outils &gt; Rapports &gt; Rapprochement : pour chaque numéro de série en double (DESKTOP-7Q2M4TR, AUR-LT-0177, AUR-BIL-04), mettre à la corbeille la fiche récente sans informations financières.',
    'Parc &gt; Ordinateurs : sélectionner AUR-LT-0088, AUR-LT-0131, AUR-LT-0163, AUR-LT-0172, Actions &gt; Modifier &gt; Statut = À localiser &gt; Envoyer.',
    'Fiche AUR-LT-0119 &gt; onglet Assistance &gt; Nouveau ticket pour cet élément (agent d\'inventaire silencieux).',
    'Parc &gt; Équipements non gérés : convertir AUR-LT-0219, puis Statut = En service sur la nouvelle fiche ; sur PC-PERSO-HUGO, Nouveau ticket pour cet élément (appareil personnel).',
  ],
  solve: S1 },

// ======================================================================= 2
{ id: 'itam-2', n: 2, title: 'Cent vingt cartons', level: 'Fondation', mins: 25, routers: {}, consoles: ['parc'], firstWindow: 'c:parc',
  console: { start: 'document/DOC-101' },
  brief: `<p>Le lot 1 du renouvellement est arrivé le 10 mars : 120 ThinkPad T14 Gen 6 commandés le 15 janvier chez Distrinet (commande <b>CMD-2027-0012</b>, bon de livraison <b>BL-DN-270310-044</b>, facture <b>FAC-DN-27-01877</b>, 1 050 € HT pièce, garantie constructeur 3 ans sur site à compter de la livraison). Distrinet a préparé les postes : 118 sont déjà remontés par l'agent, sans aucune information de gestion.</p>
  <ul><li>Le bon de livraison (Gestion &gt; Documents) liste les 120 numéros de série et deux réserves.</li>
  <li>Politique comptable d'Aurora : poste amorti en <b>linéaire sur 3 ans</b>.</li>
  <li>La vague 1 (document « Plan de déploiement ») remet six postes ce matin ; les six anciens reviennent au stock IT en attente d'effacement.</li></ul>`,
  objectives: [
    { t: 'Les 120 postes du lot (y compris les 2 absents de l\'inventaire) portent fournisseur, commande, bon de livraison, facture, dates d\'achat et de livraison, valeur 1 050 €', c: L => { const s = lot120(L); return s.length === 120 && s.every(a => a.ic.supplier === 'distrinet' && a.ic.order === LOT.order && a.ic.bl === LOT.bl && a.ic.invoice === LOT.invoice && a.ic.buy === LOT.buy && a.ic.delivery === LOT.delivery && +a.ic.value === LOT.value); } },
    { t: 'Garantie (début 10/03/2027, 36 mois), amortissement linéaire 3 ans et contrat de garantie CTR-0019 sur les 120 postes', c: L => { const s = lot120(L); return s.length === 120 && s.every(a => a.ic.wStart === LOT.delivery && +a.ic.wMonths === 36 && a.ic.amort === 'Linéaire' && +a.ic.amortYears === 3 && a.contracts.includes(LOT.contract)); } },
    { t: `Réserves traitées : ${MISS.rma} en « Retour fournisseur », ${MISS.stock} « En stock » au stock IT`, c: L => { const a = Q.bySerial(L, MISS.rma)[0], b = Q.bySerial(L, MISS.stock)[0]; return !!a && !!b && a.status === 'Retour fournisseur' && b.status === 'En stock' && b.loc === 'Siège > Stock IT'; } },
    { t: 'Vague 1 : les 6 nouveaux postes affectés à leur utilisateur, « En service », mis en service le 15/03/2027, hors du stock', c: L => X.WAVE1.every(([login]) => { const a = waveNew(L, login); return !!a && a.user === login && a.status === 'En service' && a.ic.use === TODAY && !!a.loc && a.loc !== 'Siège > Stock IT'; }) },
    { t: 'Les 6 anciens postes rendus : sans utilisateur, « En attente d\'effacement »', c: L => X.WAVE1.every(([login]) => { const a = waveOld(L, login); return !!a && !a.user && a.status === 'En attente d\'effacement'; }) },
    { t: 'Les 113 autres postes du lot « En stock » au lieu « Siège > Stock IT »', c: L => { const wave = new Set(X.WAVE1.map(w => (waveNew(L, w[0]) || {}).id)); const s = lot120(L).filter(a => !wave.has(a.id) && a.serial !== MISS.rma); return s.length === 113 && s.every(a => a.status === 'En stock' && a.loc === 'Siège > Stock IT'); } },
  ],
  hints: [
    'Ouvre le bon de livraison : 120 numéros, mais Parc &gt; Ordinateurs filtré sur le modèle <b>ThinkPad T14 Gen 6</b> n\'en montre que 118. Crée d\'abord les deux fiches manquantes (bouton <b>Ajouter</b>), sinon tes actions massives n\'en couvriront que 118.',
    'Filtre le modèle, coche la case d\'en-tête puis <b>Tout sélectionner</b> (les 120 sur toutes les pages), et utilise <b>Actions &gt; Modifier</b> champ par champ : Fournisseur, Numéro de commande, Bon de livraison, Numéro de facture, Date d\'achat, Date de livraison, Valeur.',
    'Même sélection : Date de début de garantie 10/03/2027, Durée de garantie 36, Type d\'amortissement Linéaire, Durée d\'amortissement 3, puis <b>Actions &gt; Ajouter un contrat</b> CTR-0019.',
    'Vague 1 : sur chaque nouveau poste du plan, onglet principal Utilisateur, Statut En service, Lieu ; onglet <b>Gestion</b> Date de mise en service 15/03/2027. Sur l\'ancien poste de la même personne : Utilisateur vide, Statut En attente d\'effacement. Termine par le reste du lot en stock (critère Statut « est » vide).',
  ],
  solutionSteps: [
    `Parc &gt; Ordinateurs &gt; Ajouter : ${MISS.rma} (ThinkPad T14 Gen 6, Statut Retour fournisseur, Lieu Siège &gt; Stock IT) et ${MISS.stock} (Statut En stock, Lieu Siège &gt; Stock IT).`,
    'Critère Modèle contient « T14 Gen 6 » : tout sélectionner (120), Actions &gt; Modifier, un champ après l\'autre : Fournisseur Distrinet, Numéro de commande CMD-2027-0012, Bon de livraison BL-DN-270310-044, Numéro de facture FAC-DN-27-01877, Date d\'achat 15/01/2027, Date de livraison 10/03/2027, Valeur 1050.',
    'Même sélection : Date de début de garantie 10/03/2027, Durée de garantie 36, Type d\'amortissement Linéaire, Durée d\'amortissement 3 ; Actions &gt; Ajouter un contrat &gt; CTR-0019.',
    'Pour chaque ligne du plan de déploiement : nouveau poste (Utilisateur, Statut En service, Lieu, Date de mise en service 15/03/2027) ; ancien ThinkPad T14 Gen 2 (Utilisateur vide, Statut En attente d\'effacement, Lieu Siège &gt; Stock IT).',
    'Les 113 postes restants (Statut vide) : Actions &gt; Modifier &gt; Statut En stock, puis Lieu Siège &gt; Stock IT.',
  ],
  solve: S2 },

// ======================================================================= 3
{ id: 'itam-3', n: 3, title: 'Ce qui se reconduit tout seul', level: 'Intermédiaire', mins: 25, routers: {}, consoles: ['parc'], firstWindow: 'c:parc',
  console: { start: 'contracts' },
  brief: `<p>Karim a découvert en février que la maintenance des onduleurs s'était reconduite sans que personne ne s'en aperçoive. Il veut que les contrats d'Aurora vivent dans l'outil de gestion de parc, reliés aux équipements qu'ils couvrent, avec des alertes qui partent à temps.</p>
  <ul><li>Constructeur des serveurs : l'avenant n° 2 (Gestion &gt; Documents) ajoute SRV-BACKUP01 au support 4 h à partir du 1er avril.</li>
  <li>Onduleurs (Électra Services) : la date de préavis est passée ; il faut au moins enregistrer ce que coûte la période reconduite.</li>
  <li>Le contrat de gestion des mobiles (Mobilix) ne sert plus depuis juin 2025.</li>
  <li>La fiche du support Billetix est vide : le contrat signé est dans les documents.</li></ul>`,
  objectives: [
    { t: 'SRV-BACKUP01 couvert par le contrat de support matériel CTR-0004, porté à 5 équipements', c: L => { const a = N(L, 'SRV-BACKUP01'); const c = Q.contract(L, 'CTR-0004'); return !!a && a.contracts.includes('CTR-0004') && c.maxItems >= 5; } },
    { t: 'Avenant n° 2 rattaché au contrat CTR-0004', c: L => linked(L, 'DOC-110', 'Contract', 'CTR-0004') },
    { t: 'Chaque contrat en cours à reconduction tacite émet une alerte de préavis', c: L => L.contracts.filter(c => c.renewal === 'Tacite' && c.status === 'En cours').every(c => c.alert === 'Préavis' || c.alert === 'Fin + Préavis') },
    { t: 'Onduleurs (CTR-0007) : coût de la période reconduite saisi (01/06/2027 au 31/05/2028, 2 400 €)', c: L => Q.contract(L, 'CTR-0007').costs.some(k => k.begin === '2027-06-01' && k.end === '2028-05-31' && Math.abs(k.value - 2400) < 0.01) },
    { t: 'Mobilix (CTR-0009) dénoncé avant le 30/04/2027 : statut « Résiliation envoyée » et courrier rattaché', c: L => { const c = Q.contract(L, 'CTR-0009'); return c.status === 'Résiliation envoyée' && Q.docsOf(L, 'Contract', 'CTR-0009').some(d => d.cat === 'Courrier' && d.date <= '2027-04-30'); } },
    { t: 'Support Billetix (CTR-0015) : début, durée, préavis, reconduction tacite et période conformes au contrat signé', c: L => { const c = Q.contract(L, 'CTR-0015'), b = X.BILLETIX; return c.begin === b.begin && c.duration === b.duration && c.notice === b.notice && c.renewal === 'Tacite' && c.period === b.period; } },
  ],
  hints: [
    'Ouvre <b>Gestion &gt; Contrats</b> : la colonne d\'échéance calcule les dates limites de dénonciation. Tout ce qui est en rouge ou en orange est à traiter, mais pas de la même façon.',
    'Sur CTR-0004, l\'onglet <b>Éléments</b> refuse un cinquième équipement : c\'est voulu. Mets d\'abord à jour le champ <b>Nombre maximal d\'éléments</b> d\'après l\'avenant, rattache l\'avenant dans l\'onglet <b>Documents</b>, puis ajoute SRV-BACKUP01.',
    'CTR-0007 : le préavis est dépassé, la reconduction est acquise. Onglet <b>Coûts</b> : une ligne du 01/06/2027 au 31/05/2028 à 2 400 €. Profites-en pour régler l\'<b>Alerte</b> sur « Préavis ».',
    'CTR-0009 : crée le courrier dans Gestion &gt; Documents (rubrique Courrier), rattache-le, passe le statut à « Résiliation envoyée ». CTR-0015 : lis le document « Contrat Billetix » (articles 4 et 5) et reporte date de début, durée, préavis, renouvellement et période, avec l\'alerte.',
  ],
  solutionSteps: [
    'CTR-0004 : Nombre maximal d\'éléments = 5, Sauvegarder ; onglet Documents : ajouter « Avenant n° 2 » ; onglet Éléments : ajouter SRV-BACKUP01.',
    'CTR-0007 : Alerte = Préavis ; onglet Coûts : « Redevance juin 2027 - mai 2028 », du 01/06/2027 au 31/05/2028, 2400, budget Infrastructure 2027.',
    'Gestion &gt; Documents &gt; Ajouter : « Lettre de résiliation Mobilix », rubrique Courrier ; CTR-0009 : onglet Documents, l\'ajouter ; Statut = Résiliation envoyée.',
    'CTR-0015 : Date de début 01/09/2025, Durée initiale 36 mois, Préavis 6 mois, Renouvellement Tacite, Période de reconduction 12 mois, Alerte Préavis ; rattacher le contrat signé.',
  ],
  solve: S3 },

// ======================================================================= 4
{ id: 'itam-4', n: 4, title: 'Sortie de parc', level: 'Intermédiaire', mins: 25, routers: {}, consoles: ['parc'], firstWindow: 'c:parc',
  console: { start: 'list/Computer' },
  brief: `<p>Recyclea, l'entreprise adaptée qui reconditionne les postes d'Aurora, est passée vendredi 12 mars chercher les quatorze portables en attente d'effacement. Les documents sont arrivés : certificat d'effacement, certificat de destruction d'un SSD, bordereau de suivi DEEE et deux attestations de cession à des salariés.</p>
  <ul><li>Règle d'Aurora : un poste ne sort du parc que sur une preuve rattachée à <b>sa</b> fiche, vérifiée numéro de série par numéro de série.</li>
  <li>Un poste cédé à un salarié n'est pas un déchet : il ne figure pas sur le bordereau DEEE.</li>
  <li>Une licence perpétuelle transférable (Acrobat Pro 2020) qui reste affectée à un poste sorti est une licence perdue.</li></ul>`,
  objectives: [
    { t: 'Les 11 postes recyclés passés « Réformé » avec leur date de réforme', c: L => M4(L).reform.every(a => a.status === 'Réformé' && DT.ok(a.ic.decom) && a.ic.decom <= TODAY) },
    { t: 'Certificat d\'effacement rattaché aux 12 postes qu\'il couvre vraiment (pas à AUR-LT-0024), certificat de destruction rattaché à AUR-LT-0041', c: L => { const m = M4(L); return m.erased.every(a => linked(L, 'DOC-120', 'Computer', a.id)) && !linked(L, 'DOC-120', 'Computer', m.typo.id) && linked(L, 'DOC-121', 'Computer', m.ssd.id); } },
    { t: 'Les 2 postes cédés : « Cédé », sans utilisateur, date de réforme, attestation de cession rattachée', c: L => M4(L).ced.every(a => a.status === 'Cédé' && !a.user && DT.ok(a.ic.decom) && linked(L, 'DOC-123', 'Computer', a.id)) },
    { t: 'Bordereau DEEE rattaché aux 11 postes recyclés et à aucun poste cédé', c: L => { const m = M4(L); return m.reform.every(a => linked(L, 'DOC-122', 'Computer', a.id)) && m.ced.every(a => !linked(L, 'DOC-122', 'Computer', a.id)); } },
    { t: 'AUR-LT-0024 reste « En attente d\'effacement » et un ticket sur ce poste demande un certificat corrigé', c: L => { const a = M4(L).typo; return a.status === 'En attente d\'effacement' && X.api.ticketWith(L, 'Computer', a.id); } },
    { t: 'Aucune licence ne reste affectée aux 13 postes sortis du parc (Acrobat Pro 2020 libérée pour d\'autres postes)', c: L => { const m = M4(L); const out = new Set(m.reform.concat(m.ced).map(a => a.id)); return L.lics.every(l => l.items.every(i => !out.has(i))); } },
  ],
  hints: [
    'Liste Parc &gt; Ordinateurs, critère Statut « est » En attente d\'effacement : 14 postes. Ouvre le certificat d\'effacement (Gestion &gt; Documents) et compare chaque numéro de série. Un seul ne correspond pas, à un caractère près.',
    'Le certificat de destruction couvre AUR-LT-0041 (son SSD a été broyé séparément). Les attestations de cession désignent deux anciens postes de la vague 1 : ceux-là passent « Cédé », les autres « Réformé ».',
    'Sélectionne les postes et utilise <b>Actions &gt; Modifier</b> (Statut, puis Date de réforme 15/03/2027) et <b>Actions &gt; Ajouter un document</b> pour rattacher chaque preuve au bon ensemble de postes.',
    'Avant de réformer, va dans Gestion &gt; Licences &gt; Acrobat Pro 2020, onglet <b>Éléments</b> : retire les postes sortants. Pour AUR-LT-0024, ouvre sa fiche, onglet Assistance, <b>Nouveau ticket pour cet élément</b>.',
  ],
  solutionSteps: [
    'Gestion &gt; Licences &gt; LIC-007 (Acrobat Pro 2020) &gt; Éléments : retirer AUR-LT-0011, AUR-LT-0036 et l\'ancien poste de Thomas Martin.',
    'Sélectionner les 10 postes effacés non cédés + AUR-LT-0041 : Actions &gt; Modifier &gt; Statut Réformé ; les 2 postes cédés (anciens postes d\'Inès Morel et d\'Olivier Masson) : Statut Cédé ; les 13 : Date de réforme 15/03/2027.',
    'Actions &gt; Ajouter un document : certificat d\'effacement sur les 12 postes dont le numéro figure exactement sur le certificat ; certificat de destruction sur AUR-LT-0041 ; bordereau DEEE sur les 11 réformés ; attestations de cession sur les 2 cédés.',
    'Fiche AUR-LT-0024 &gt; Assistance &gt; Nouveau ticket pour cet élément : demander à Recyclea un certificat corrigé ; le poste reste En attente d\'effacement.',
  ],
  solve: S4 },

// ======================================================================= 5
{ id: 'itam-5', n: 5, title: 'Le dictionnaire', level: 'Intermédiaire', mins: 25, routers: {}, consoles: ['parc'], firstWindow: 'c:parc',
  console: { start: 'software' },
  brief: `<p>Le catalogue des logiciels est encombré : chaque variante de nom remontée par l'agent devient un logiciel, les composants système s'y mêlent aux applications. Hugo avait créé en 2024 une règle « Visio (toutes versions) » pour faire propre. Résultat : la licence Visio affiche 41 installations pour 30 licences, et Karim s'apprête à en racheter onze.</p>
  <ul><li>La licence en volume est attachée au logiciel <b>Microsoft Visio LTSC Professional 2021</b> (Gestion &gt; Licences, LIC-004).</li>
  <li>Visio Plan 2 est inclus dans un abonnement par utilisateur : il ne consomme pas la licence en volume.</li>
  <li>Oracle Java doit apparaître sous un seul nom pour mesurer l'exposition ; les builds OpenJDK (Temurin, Microsoft) ne sont pas du Oracle Java.</li>
  <li>Les règles du dictionnaire ne s'appliquent aux installations existantes qu'après <b>Rejouer les règles du dictionnaire</b>.</li></ul>`,
  objectives: [
    { t: 'Visio normalisé sans mélange : « Microsoft Visio LTSC Professional 2021 » à 30 installations, Visio Plan 2 séparé à 11', c: L => { const n1 = normName(L, 'visfr'), n2 = normName(L, 'visen'), n3 = normName(L, 'visp2'); if (n1 !== 'Microsoft Visio LTSC Professional 2021' || n2 !== n1 || !n3 || n3 === n1) return false; const ins = X.installs(L); return ins.filter(i => i.name === n1).length === 30 && ins.filter(i => i.name === n3).length === 11; } },
    { t: 'Toutes les versions d\'Oracle Java regroupées sous un même logiciel Oracle Java (23 installations), OpenJDK à part', c: L => { const n = normName(L, 'j8'); return !!n && /oracle/i.test(n) && /java/i.test(n) && normName(L, 'j8b') === n && normName(L, 'jdk17') === n && normName(L, 'tem') !== n && normName(L, 'msjdk') !== n && X.installs(L).filter(i => i.name === n).length === 23; } },
    { t: 'Redistribuables Visual C++ exclus du catalogue (Ne pas importer)', c: L => ['vcr', 'vcr86', 'vcr13'].every(k => { const r = X.normalize(L.dictApplied, k); return r && r.ignore; }) },
    { t: 'AnyDesk, WinRAR et Dropbox classés « Interdit »', c: L => ['any', 'rar', 'drop'].every(k => { const n = normName(L, k); return !!n && (L.swMeta[n] || {}).cat === 'Interdit'; }) },
    { t: 'Licence Visio LTSC 2021 affectée exactement aux 30 postes qui l\'ont installée', c: L => sameSet(Q.lic(L, 'LIC-004').items.slice(), visioSet(L)) },
  ],
  hints: [
    'Administration &gt; Règles &gt; <b>Dictionnaire des logiciels</b> : la première règle active qui correspond s\'applique, les suivantes sont ignorées. « Visio (toutes versions) » avale tout ce qui contient « Visio ».',
    'Modifie la règle 1 pour qu\'elle ne vise que <code>Visio LTSC</code> et renomme vers <b>Microsoft Visio LTSC Professional 2021</b> ; ajoute une règle « Visio Plan 2 » vers <b>Microsoft Visio Plan 2</b>.',
    'Oracle Java : une règle à deux critères liés par ET, Éditeur contient <code>Oracle</code> et Logiciel contient <code>Java</code>, qui renomme en <b>Oracle Java SE</b>. Visual C++ : Logiciel commence par <code>Microsoft Visual C++</code>, action <b>Ne pas importer</b>. Puis <b>Rejouer les règles du dictionnaire</b>.',
    'Parc &gt; Logiciels : ouvre AnyDesk, WinRAR et Dropbox, Catégorie « Interdit ». Enfin, Gestion &gt; Licences &gt; LIC-004, onglet Éléments : retire les 4 postes qui n\'ont que Visio Plan 2 et ajoute les 4 postes Visio LTSC manquants (l\'onglet Installations du logiciel les liste).',
  ],
  solutionSteps: [
    'Dictionnaire des logiciels : règle 1 → critère Logiciel contient « Visio LTSC », action Logiciel = Microsoft Visio LTSC Professional 2021.',
    'Ajouter : « Visio Plan 2 » (Logiciel contient « Visio Plan 2 » → Microsoft Visio Plan 2) ; « Oracle Java SE » (Éditeur contient « Oracle » ET Logiciel contient « Java » → Oracle Java SE) ; « Redistribuables Visual C++ » (Logiciel commence par « Microsoft Visual C++ » → Ne pas importer).',
    'Rejouer les règles du dictionnaire.',
    'Parc &gt; Logiciels : AnyDesk, WinRAR 7.01 (64-bit), Dropbox → Catégorie Interdit.',
    'LIC-004 &gt; Éléments : retirer les postes Visio Plan 2, ajouter les postes Visio LTSC manquants (30 au total).',
  ],
  solve: S5 },

// ======================================================================= 6
{ id: 'itam-6', n: 6, title: 'Compter des cœurs', level: 'Avancé', mins: 30, routers: {}, consoles: ['parc'], firstWindow: 'c:parc',
  console: { start: 'report/elp' },
  brief: `<p>Une lettre d'audit Microsoft est arrivée vendredi (Gestion &gt; Documents). Avant de répondre quoi que ce soit, tu calcules toi-même la position de licences d'Aurora sur le périmètre visé : SQL Server et CAL Windows Server (Windows Server Datacenter est déjà calculé par hôte).</p>
  <ul><li>Les six machines virtuelles SQL Server tournent sur le cluster VMware esx01 à esx03 (vMotion et DRS actifs).</li>
  <li>Droits d'Aurora : 16 cœurs SQL Server Standard en <b>abonnement</b> CSP, acheté chez un revendeur du programme <i>Cloud Solution Provider</i> de Microsoft (8 packs de 2 cœurs, jusqu'au 31/03/2027), aucun cœur Enterprise.</li>
  <li>Règles : licence par machine virtuelle = cœurs virtuels, minimum 4 par VM ; un réplica réellement passif ne se licencie pas tant que l'abonnement (ou la Software Assurance) est actif ; Express est gratuite ; Developer est interdite en production.</li>
  <li>Une édition installée se licencie telle qu'elle est installée, pas telle qu'on aurait voulu l'installer.</li></ul>`,
  objectives: [
    { t: 'SRV-ERP01 : par machine virtuelle, Standard, 8 cœurs', c: L => X.elpRowOk(L, 'SRV-ERP01') },
    { t: 'SRV-ERP02 : non requis, réplica de basculement passif (0 cœur)', c: L => X.elpRowOk(L, 'SRV-ERP02') },
    { t: 'SRV-VENTE01 : par machine virtuelle, Standard, 4 cœurs (minimum par VM)', c: L => X.elpRowOk(L, 'SRV-VENTE01') },
    { t: 'SRV-BI01 compté tel qu\'installé (Enterprise, 6 cœurs) et un changement de rétrogradation ouvert sur ce serveur', c: L => X.elpRowOk(L, 'SRV-BI01') && !!biChange(L) },
    { t: 'SRV-APP03 (Express) et SRV-SQLTEST01 (Developer, hors production) : 0 cœur, avec le bon motif', c: L => X.elpRowOk(L, 'SRV-APP03') && X.elpRowOk(L, 'SRV-SQLTEST01') },
    { t: 'CAL Windows Server 2025 : 312 CAL utilisateur et 20 CAL appareil, position figée', c: L => X.calOk(L) && !!L.elp.frozen && JSON.stringify(L.elp.frozen.cal) === JSON.stringify(L.elp.cal) },
  ],
  hints: [
    'Outils &gt; Rapports &gt; <b>Position de licences (ELP)</b>. Pour chaque VM, lis la fiche (onglet principal : édition, version, vCPU, rôle) avant de choisir un mode. Le rapport ne calcule rien à ta place.',
    'Par VM : max(vCPU, 4), en nombre pair puisque vendu par packs de 2. SRV-VENTE01 a 2 vCPU. SRV-ERP02 est un réplica de groupe de disponibilité de base : aucune lecture, aucune sauvegarde complète, aucun utilisateur, donc passif.',
    'SRV-BI01 : Enterprise est installée. Tu la comptes Enterprise (c\'est ce que verra l\'auditeur), et tu ouvres un changement depuis sa fiche (onglet Assistance) pour rétrograder en Standard. Son pic CPU dit aussi quelque chose sur ses 6 vCPU.',
    'CAL : 399 comptes nominatifs actifs, dont 87 agents de terrain qui n\'utilisent que les 20 postes partagés. Une CAL appareil couvre tous ceux qui utilisent le poste. Les CAL 2019 ne donnent pas accès à des serveurs 2025. Termine par <b>Figer la position</b>.',
  ],
  solutionSteps: [
    'Position de licences : SRV-ERP01 = Par machine virtuelle, Standard, 8 ; SRV-ERP02 = Non requis : basculement passif, 0 ; SRV-VENTE01 = Par machine virtuelle, Standard, 4.',
    'SRV-BI01 = Par machine virtuelle, Enterprise, 6 ; SRV-APP03 = Non requis : édition Express, 0 ; SRV-SQLTEST01 = Non requis : édition Developer, 0.',
    'Fiche SRV-BI01 &gt; Assistance &gt; Nouveau changement pour cet élément : « Rétrograder SQL Server en Standard et passer à 4 vCPU ».',
    'CAL : Population 1 = CAL utilisateur × 312, Population 2 = CAL appareil × 20, Version requise 2025 ; Figer la position.',
  ],
  solve: S6 },

// ======================================================================= 7
{ id: 'itam-7', n: 7, title: 'La lettre d\'audit', level: 'Avancé', mins: 30, routers: {}, consoles: ['parc'], firstWindow: 'c:parc',
  console: { start: 'document/DOC-136' },
  brief: `<p>La position est calculée. Il reste quatre semaines avant la réunion de lancement fixée par la lettre. Un audit se gagne ou se perd dans la préparation : périmètre exact, un seul interlocuteur, des preuves d'achat solides, et rien de plus que ce qui est demandé.</p>
  <ul><li>La lettre (Gestion &gt; Documents) vise <b>Aurora SAS</b> et trois produits : SQL Server, Windows Server, CAL Windows Server.</li>
  <li>La Fondation Aurora est une association distincte, gérée dans la même instance (entité séparée).</li>
  <li>Une preuve d'achat est une facture ou un relevé de l'éditeur ou du revendeur. Un devis n'a jamais prouvé un droit.</li></ul>`,
  objectives: [
    { t: 'Projet d\'audit créé : toi comme gestionnaire, fin prévue le 12/04/2027', c: L => { const p = auditProject(L); return !!p && p.manager === 'resp.infra' && p.end === '2027-04-12'; } },
    { t: 'Équipe du projet : Karim Haddad (DSI) et Claire Dubois (DAF)', c: L => { const p = auditProject(L); return !!p && p.team.includes('karim.haddad') && p.team.includes('claire.dubois'); } },
    { t: 'Preuves d\'achat rattachées aux licences SQL Server, Windows Server et CAL (les deux factures de CAL), aucun devis rattaché', c: L => (linked(L, 'DOC-130', 'License', 'LIC-001') || linked(L, 'DOC-135', 'License', 'LIC-001')) && linked(L, 'DOC-131', 'License', 'LIC-002') && linked(L, 'DOC-132', 'License', 'LIC-003') && linked(L, 'DOC-133', 'License', 'LIC-003') && !L.docs.some(d => d.cat === 'Devis' && d.links.some(k => k.t === 'License')) },
    { t: 'Quantité de CAL Windows Server 2019 ramenée à ce que prouvent les factures (330)', c: L => Q.lic(L, 'LIC-003').qty === 330 },
    { t: 'Position de licences figée exportée en document et rattachée au projet d\'audit', c: L => { const p = auditProject(L); return !!p && !!L.elp.docId && linked(L, L.elp.docId, 'Project', p.id) && X.SQL_SERVERS.every(s => { const r = L.elp.frozen && L.elp.frozen.rows[s]; const e = X.ELP_EXPECT[s]; return r && r.mode === e.mode && +r.cores === e.cores; }); } },
    { t: 'Export de déploiement limité à Aurora SAS et aux trois produits visés', c: L => { const e = L.auditExports[L.auditExports.length - 1]; return !!e && e.ent === 'aurora' && e.products.length === 3 && X.AUDIT_SCOPE.every(p => e.products.includes(p)); } },
  ],
  hints: [
    'Lis la lettre jusqu\'au bout : périmètre, produits, date limite. Puis Outils &gt; Projets &gt; Ajouter : nom, gestionnaire, date de fin prévue = date limite de la lettre.',
    'Onglet <b>Équipe projet</b> : la DSI qui arbitre, la DAF qui signe et engage l\'entreprise. Le prestataire n\'a rien à y faire.',
    'Gestion &gt; Licences, onglet Documents de chaque licence du périmètre : un devis est rattaché à la licence des CAL, retire-le ; rattache les deux factures de CAL et vérifie leur total. La quantité saisie en 2023 ne correspond pas.',
    'Rapport Position de licences : <b>Exporter en document</b>, puis rattache ce document au projet (onglet Documents du projet). Enfin, Outils &gt; Rapports &gt; <b>Export pour l\'auditeur</b> : entité Aurora SAS, les trois produits, rien d\'autre.',
  ],
  solutionSteps: [
    'Outils &gt; Projets &gt; Ajouter : « Audit de licences Microsoft 2027 », gestionnaire Responsable infrastructure, date de fin prévue 12/04/2027 ; Équipe projet : Karim Haddad, Claire Dubois.',
    'LIC-003 &gt; Documents : retirer le devis DEV-DN-27-0093, ajouter les factures FAC-DN-20-00933 et FAC-DN-21-01402 ; Nombre = 330. LIC-001 : ajouter le relevé CSP. LIC-002 : facture déjà rattachée.',
    'Position de licences &gt; Exporter en document ; projet &gt; Documents : ajouter cet export (et la lettre d\'audit).',
    'Export pour l\'auditeur : Entité Aurora SAS, produits SQL Server, Windows Server, Windows Server CAL &gt; Générer l\'export.',
  ],
  solve: S7 },

// ======================================================================= 8
{ id: 'itam-8', n: 8, title: 'Le comité du 31 mars', level: 'Avancé', mins: 40, routers: {}, consoles: ['parc'], firstWindow: 'c:parc',
  console: { start: 'home' },
  brief: `<p>Mercredi 31 mars, comité de pilotage avec Karim et Claire. D'ici là, tout doit être réglé et chiffré : l'abonnement SQL Server expire le soir même, sept personnes arrivent alors qu'il ne reste qu'une licence Microsoft 365, Oracle Java traîne sur des postes et Karim veut un tableau de bord qui dise enfin quelque chose.</p>
  <ul><li>Karim a signé le bon de commande BC-2027-031 (Gestion &gt; Documents) : 8 packs de 2 cœurs, 3 ans. Il ne couvre l'ERP et la vente que si SRV-BI01 a été ramené en Standard sur 4 vCPU.</li>
  <li>Microsoft 365 Business Premium : engagement annuel, 269 licences, dépassement non autorisé. Les RH ont transmis les départs (Administration &gt; Utilisateurs, colonne « Valide jusqu'au »).</li>
  <li>Le changement de SRV-BI01 a été appliqué ce week-end par Nathalie : il reste à le clore pour que l'inventaire le constate.</li></ul>`,
  objectives: [
    { t: 'Changement de SRV-BI01 clos : la fiche remonte SQL Server Standard sur 4 vCPU', c: L => { const bi = N(L, 'SRV-BI01'); return !!bi && bi.sql.ed === 'Standard' && bi.vcpu === 4; } },
    { t: 'Abonnement SQL Server renouvelé : 16 cœurs jusqu\'au 31/03/2030, bon de commande rattaché', c: L => { const l = Q.lic(L, 'LIC-001'); return l.expire === '2030-03-31' && l.qty === 16 && linked(L, 'DOC-140', 'License', 'LIC-001'); } },
    { t: 'Plus aucune licence Microsoft 365 Business Premium affectée à une personne partie', c: L => { const l = Q.lic(L, 'LIC-005'); return l.users.every(u => { const x = Q.user(L, u); return !x || !x.left || x.left > TODAY; }); } },
    { t: 'Les 7 nouveaux arrivants dotés d\'une licence Business Premium, sans dépasser 269', c: L => { const l = Q.lic(L, 'LIC-005'); return X.HIRES.every(h => l.users.includes(h)) && l.users.length <= 269 && l.qty === 269; } },
    { t: 'Oracle Java SE classé « Interdit » et un changement de remplacement lié à chacun des 23 postes concernés', c: L => { const n = normName(L, 'j8'); if (!n || (L.swMeta[n] || {}).cat !== 'Interdit') return false; const want = oracleJava(L); return L.changes.some(c => c.status !== 'Annulé' && want.every(i => c.items.some(x => x.t === 'Computer' && x.id === i))); } },
    { t: 'Rapport d\'indicateurs du trimestre enregistré avec les 5 indicateurs utiles et aucun indicateur de vanité', c: L => L.reports.some(r => { const good = X.INDICATORS.filter(i => i[2]).map(i => i[0]); return r.ind.length === good.length && good.every(k => r.ind.includes(k)); }) },
  ],
  hints: [
    'Commence par Assistance &gt; Changements : clos le changement de SRV-BI01 et regarde sa fiche. Ensuite seulement, Position de licences : le besoin Standard redevient 8 + 4 + 4.',
    'Gestion &gt; Licences &gt; LIC-001 : Nombre et Date d\'expiration d\'après le bon de commande, puis onglet Documents. Un abonnement non renouvelé, c\'est zéro droit le 1er avril, passif compris.',
    'LIC-005, onglet <b>Utilisateurs</b> : le filtre « Partis » montre les comptes dont la date de validité est passée. Retire-les, puis ajoute les sept arrivants (Assistance &gt; Tickets les nomme). L\'engagement annuel interdit de réduire, pas de réaffecter.',
    'Parc &gt; Logiciels &gt; Oracle Java SE : catégorie Interdit ; onglet <b>Installations</b>, tout sélectionner, Actions &gt; <b>Lier à un changement</b> (nouveau). Outils &gt; Rapports &gt; <b>Indicateurs ITAM</b> : ne garde que ce qui aide à décider.',
  ],
  solutionSteps: [
    'Assistance &gt; Changements &gt; changement de SRV-BI01 : Statut Clos.',
    'LIC-001 : Nombre 16, Date d\'expiration 31/03/2030 ; Documents : ajouter BC-2027-031.',
    'LIC-005 &gt; Utilisateurs : retirer les 9 comptes partis ; ajouter Camille Vidal, Noé Marchand, Zoé Meunier, Yann Cordier, Sarah Fleury, Raphaël Dumont, Margaux Vasseur.',
    'Logiciel Oracle Java SE : Catégorie Interdit ; Installations : tout sélectionner, Actions &gt; Lier à un changement &gt; nouveau « Remplacer Oracle Java par Eclipse Temurin ».',
    'Indicateurs ITAM : cocher rapprochement, hors garantie, écart de conformité, licences récupérées, délai de sortie de parc ; Enregistrer le rapport.',
  ],
  solve: S8 },
];
G.LABS.forEach(l => { l.tag = l.title; });
if (typeof module !== 'undefined') module.exports = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
