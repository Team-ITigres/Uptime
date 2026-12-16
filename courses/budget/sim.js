/* Uptime · Budget et achats — modèle métier (sans DOM) de l'outil « Pilotage IT » d'Aurora : budget OPEX/CAPEX,
   immobilisations et plans d'amortissement, études de coût complet (TCO), renouvellements, consultations (appels d'offres),
   contrats, niveaux de service (SLA/SLO/OLA, crédits) et reprévision budgétaire. Toute modification passe par
   B.act(L, op, args) ; L est du JSON pur (snapshot = JSON.stringify). Montants en euros hors taxes sauf mention contraire. */
(function (G) {
'use strict';
const B = G.BG = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const r2 = x => Math.round((+x + (x >= 0 ? 1 : -1) * 1e-9) * 100) / 100;
const sum = a => r2(a.reduce((s, x) => s + (+x || 0), 0));
const near = (a, b, tol = 0.005) => Math.abs((+a || 0) - (+b || 0)) <= tol;
const grp = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function num(x, dec = 0) { const v = +x || 0; const a = Math.abs(v).toFixed(dec); const [i, d] = a.split('.'); return (v < 0 && +a !== 0 ? '−' : '') + grp(i) + (d ? ',' + d : ''); }
const hasCents = x => Math.abs(r2(x) - Math.round(r2(x))) > 0.001;
const eur = (x, force) => num(x, force != null ? force : hasCents(x) ? 2 : 0) + ' €';
const pct = (x, d = 2) => num(x * 100, d) + ' %';
const parseNum = s => { if (typeof s === 'number') return s; const t = String(s == null ? '' : s).replace(/[\s  €%]/g, '').replace(',', '.').replace('−', '-'); if (t === '' || !/^-?\d*(\.\d+)?$/.test(t)) return NaN; return +t; };
class BgError extends Error { constructor(m) { super(m); this.bg = true; } }
const err = m => { throw new BgError(m); };
const need = (v, m) => { if (v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'number' && isNaN(v))) err(m); return v; };

// ---------------------------------------------------------------- dates (chaînes ISO AAAA-MM-JJ, calcul en jours UTC)
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MON3 = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const DOWL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  n: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; },
  s: n => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  ok: s => { const n = DT.n(s); return !isNaN(n) && DT.s(n) === s; },
  addDays: (s, k) => DT.s(DT.n(s) + k),
  addMonths: (s, k) => { const [y, m, d] = s.split('-').map(Number); const t = y * 12 + (m - 1) + k; const Y = Math.floor(t / 12), M = t - Y * 12; const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate(); return `${Y}-${p2(M + 1)}-${p2(Math.min(d, last))}`; },
  diff: (a, b) => DT.n(b) - DT.n(a),
  fr: s => { if (!DT.ok(s)) return '—'; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; },
  long: s => { if (!DT.ok(s)) return '—'; const [y, m, d] = s.split('-').map(Number); return `${DOWL[DT.dow(s)]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; },
  short: s => { if (!DT.ok(s)) return '—'; const [, m, d] = s.split('-').map(Number); return `${d} ${MON3[m - 1]}`; },
  y: s => +String(s).slice(0, 4),
  m: s => +String(s).slice(5, 7),
  dow: s => new Date(DT.n(s) * 864e5).getUTCDay(),
  // convention 30/360 (base dite « européenne ») : chaque mois compte 30 jours, l'année 360. Usage courant pour le prorata temporis des amortissements.
  d360: (a, b) => { let [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number); if (d1 === 31) d1 = 30; if (d2 === 31) d2 = 30; return (y2 - y1) * 360 + (m2 - m1) * 30 + (d2 - d1); },
  max: (a, b) => (a > b ? a : b), min: (a, b) => (a < b ? a : b),
  monthDays: ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); },
  monthLabel: ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; },
};
B.util = { clone, esc, norm, r2, sum, near, num, eur, pct, parseNum, DT, MONTHS, err, need };
B.Err = BgError;

// ===================================================================== référentiels comptables et fiscaux (France, 2026)
// Plan comptable général (règlement ANC 2014-03 modifié par le règlement ANC 2022-06, applicable aux exercices ouverts depuis le 1er janvier 2025).
B.ACCOUNTS = {
  '205': { t: 'Concessions et droits similaires, brevets, licences, logiciels', nat: 'CAPEX', cls: 'Immobilisation incorporelle' },
  '2183': { t: 'Matériel de bureau et matériel informatique', nat: 'CAPEX', cls: 'Immobilisation corporelle' },
  '6061': { t: 'Fournitures non stockables (eau, énergie)', nat: 'OPEX', cls: 'Achats' },
  '6063': { t: 'Fournitures d\'entretien et de petit équipement', nat: 'OPEX', cls: 'Achats' },
  '604': { t: 'Achats d\'études et prestations de services', nat: 'OPEX', cls: 'Achats' },
  '6135': { t: 'Locations mobilières', nat: 'OPEX', cls: 'Services extérieurs' },
  '6156': { t: 'Maintenance', nat: 'OPEX', cls: 'Services extérieurs' },
  '626': { t: 'Frais postaux et frais de télécommunications', nat: 'OPEX', cls: 'Autres services extérieurs' },
  '651': { t: 'Redevances pour concessions, brevets, licences, logiciels (dont abonnements SaaS)', nat: 'OPEX', cls: 'Autres charges de gestion' },
  '6811': { t: 'Dotations aux amortissements des immobilisations incorporelles et corporelles', nat: 'OPEX', cls: 'Dotations' },
};
B.ACCT_LIST = Object.keys(B.ACCOUNTS);
B.TVA = 0.20;                              // taux normal
B.LOW_VALUE = 500;                         // tolérance administrative : biens de faible valeur < 500 € HT (BOI-BIC-CHG-20-30-10)
// Durées d'usage indicatives retenues par Aurora (politique comptable validée par l'expert-comptable)
B.LIFETIMES = [
  ['Ordinateurs portables et fixes', 3, '2183'], ['Serveurs et stockage', 5, '2183'], ['Équipements réseau (commutateurs, pare-feu, bornes)', 5, '2183'],
  ['Logiciels acquis (licence perpétuelle)', 3, '205'], ['Câblage et aménagement de salle', 10, '2183'],
];
// Coefficients du dégressif fiscal (CGI, art. 39 A) : 1,25 pour 3-4 ans, 1,75 pour 5-6 ans, 2,25 au-delà de 6 ans.
B.degCoef = n => (n >= 3 && n <= 4 ? 1.25 : n >= 5 && n <= 6 ? 1.75 : n > 6 ? 2.25 : null);
B.POLICY = [
  'Montants budgétés et engagés en euros hors taxes : la TVA (20 %) est récupérable par Aurora, elle n\'est pas un coût.',
  'Bien dont le prix unitaire est inférieur à 500 € HT : comptabilisé en charges (compte 6063), même acheté par lot.',
  'Coût d\'acquisition d\'une immobilisation = prix d\'achat + frais accessoires nécessaires à la mise en état d\'utilisation (livraison, installation, intégration).',
  'Amortissement linéaire à compter de la date de mise en service, prorata temporis en base 30/360.',
  'Abonnements (SaaS, souscriptions par cœur, support) : charges de l\'exercice, quel que soit leur montant.',
];

// ===================================================================== acteurs
B.PEOPLE = {
  me: ['Toi', 'Responsable infrastructure'], kh: ['Karim Haddad', 'DSI'], cd: ['Claire Dubois', 'Directrice administrative et financière (DAF)'],
  gb: ['Gérard Blanc', 'Directeur général'], pl: ['Paul Leroy', 'Comptable'], ql: ['Quentin Lemaire', 'Administrateur réseau'],
  sb: ['Sofiane Benali', 'Ingénieur réseau'], lm: ['Léa Martin', 'Technicienne Service Desk'], hb: ['Hugo Bernard', 'Technicien Service Desk'],
  ar: ['Antoine Renaud', 'Responsable billetterie'], nr: ['Nathalie Roux', 'Administratrice systèmes'],
};
B.who = id => (B.PEOPLE[id] || [id])[0];
B.VENDORS = {
  DIST: { name: 'Distrinet', role: 'Intégrateur, revendeur CSP Microsoft et partenaire Broadcom', since: 2019 },
  MS: { name: 'Microsoft (via Distrinet, CSP)', role: 'Microsoft 365', since: 2018 },
  BRC: { name: 'Broadcom (VMware, via Distrinet)', role: 'Virtualisation vSphere / VVF', since: 2016 },
  ONDA: { name: 'Ondalis', role: 'Intégrateur et mainteneur Wi-Fi du stade', since: 2021 },
  NUVA: { name: 'Nuvalia', role: 'Hébergeur de la billetterie en ligne (cloud privé, Lyon)', since: 2023 },
  TELV: { name: 'Telvia', role: 'Opérateur national (offre entreprise)', since: null },
  FIBX: { name: 'Fibrix', role: 'Opérateur régional fibre', since: null },
  NETA: { name: 'Netalis', role: 'Opérateur entreprises (fibre dédiée, secours 5G)', since: null },
  LIAZ: { name: 'Liazo', role: 'Opérateur et intégrateur SD-WAN', since: null },
  OPER: { name: 'Opérateur historique (contrat actuel)', role: 'Liaisons siège et stade', since: 2017 },
  COPI: { name: 'Bureautix', role: 'Location et maintenance de copieurs', since: 2022 },
  AVL: { name: 'Sentinova', role: 'Antivirus historique (remplacé par l\'EDR en 2026)', since: 2020 },
  CA: { name: 'Autorité de certification commerciale', role: 'Certificats TLS OV', since: 2020 },
  REG: { name: 'Bureau d\'enregistrement (.fr)', role: 'Noms de domaine', since: 2015 },
  CONS: { name: 'Constructeur serveurs', role: 'Matériel et support', since: 2022 },
  FW: { name: 'Distributeur Palo Alto Networks', role: 'Support et abonnements PA-3410', since: 2024 },
  EDR: { name: 'Éditeur EDR', role: 'Protection des postes et serveurs', since: 2026 },
  ENER: { name: 'Fournisseur d\'électricité', role: 'Contrat d\'électricité du siège', since: 2024 },
  BKP: { name: 'Sauvegarde externalisée (prestataire)', role: 'Copie hors site immuable', since: 2025 },
  CLD: { name: 'Fournisseur IaaS (région Paris)', role: 'Environnements de test et PRA', since: 2025 },
  FORM: { name: 'Organismes de formation', role: 'Certifications de l\'équipe', since: null },
  BILL: { name: 'Éditeur du logiciel de billetterie', role: 'Billetterie et contrôle d\'accès', since: 2019 },
};
B.vname = id => (B.VENDORS[id] || { name: id }).name;

// ===================================================================== 1. budget 2027 (brouillon importé du tableur de Karim)
// [id, libellé, fournisseur, catégorie, quantité, prix unitaire, base de saisie, nature saisie, compte saisi, nature attendue, compte attendu, protégé]
const BL = [
  ['B01', 'Microsoft 365 Business Premium (300 utilisateurs, 12 mois)', 'MS', 'Licences et abonnements', 300, 240, 'HT', '', '', 'OPEX', '651', 0],
  ['B02', 'Microsoft 365 F3 (100 postes de terrain, 12 mois)', 'MS', 'Licences et abonnements', 100, 90, 'HT', '', '', 'OPEX', '651', 0],
  ['B03', 'VMware vSphere Foundation (96 cœurs, abonnement annuel)', 'BRC', 'Licences et abonnements', 96, 190, 'HT', 'CAPEX', '205', 'OPEX', '651', 0],
  ['B04', 'Renouvellement de 120 PC portables (lot 1 sur 3)', 'DIST', 'Postes de travail', 120, 1050, 'HT', 'CAPEX', '2183', 'CAPEX', '2183', 0],
  ['B05', 'Écrans 24 pouces (40)', 'DIST', 'Postes de travail', 40, 165, 'HT', 'CAPEX', '2183', 'OPEX', '6063', 0],
  ['B06', 'Stations d\'accueil USB-C (60)', 'DIST', 'Postes de travail', 60, 180, 'HT', 'CAPEX', '2183', 'OPEX', '6063', 0],
  ['B07', 'Remplacement de 3 hôtes de virtualisation', 'CONS', 'Infrastructure', 3, 14500, 'HT', 'CAPEX', '2183', 'CAPEX', '2183', 0],
  ['B08', 'Commutateurs de cœur de réseau (2, empilés)', 'DIST', 'Réseau', 2, 21600, 'TTC', 'CAPEX', '2183', 'CAPEX', '2183', 0],
  ['B09', 'Prestation d\'intégration du nouveau cœur de réseau', 'DIST', 'Réseau', 1, 4500, 'HT', 'OPEX', '604', 'CAPEX', '2183', 0],
  ['B10', 'Support et abonnements de sécurité pare-feu PA-3410 (2)', 'FW', 'Sécurité', 2, 9800, 'HT', 'OPEX', '6156', 'OPEX', '6156', 1],
  ['B11', 'Extension de garantie de la baie de stockage (4 h, 24×7)', 'CONS', 'Infrastructure', 1, 7200, 'HT', 'OPEX', '6156', 'OPEX', '6156', 0],
  ['B12', 'Liaisons opérateurs siège et stade (12 mois)', 'OPER', 'Télécoms', 12, 2150, 'HT', 'OPEX', '626', 'OPEX', '626', 0],
  ['B13', 'Maintenance Wi-Fi du stade (forfait mensuel Ondalis)', 'ONDA', 'Réseau', 12, 1400, 'HT', 'OPEX', '6156', 'OPEX', '6156', 0],
  ['B14', 'Module contrôle d\'accès de la billetterie (licence perpétuelle)', 'BILL', 'Applications', 1, 24000, 'HT', 'OPEX', '651', 'CAPEX', '205', 0],
  ['B15', 'Certificats TLS et noms de domaine', 'CA', 'Licences et abonnements', 1, 1020, 'HT', 'OPEX', '651', 'OPEX', '651', 0],
  ['B16', 'Location et maintenance de 2 copieurs', 'COPI', 'Postes de travail', 12, 310, 'HT', 'OPEX', '6135', 'OPEX', '6135', 0],
  ['B17', 'Énergie de la salle serveurs (refacturation interne)', 'ENER', 'Infrastructure', 12, 292, 'HT', 'OPEX', '6061', 'OPEX', '6061', 0],
  ['B18', 'Sauvegarde externalisée immuable (abonnement)', 'BKP', 'Sécurité', 12, 650, 'HT', 'OPEX', '651', 'OPEX', '651', 1],
  ['B19', 'EDR postes et serveurs (400 agents)', 'EDR', 'Sécurité', 400, 38, 'HT', 'OPEX', '651', 'OPEX', '651', 1],
  ['B20', 'Formation et certifications de l\'équipe', 'FORM', 'Ressources humaines', 1, 8000, 'HT', 'OPEX', '604', 'OPEX', '604', 1],
  ['B21', 'Environnements cloud de test et de PRA (IaaS)', 'CLD', 'Infrastructure', 12, 900, 'HT', 'OPEX', '604', 'OPEX', '604', 0],
];
B.BL_EXPECT = {}; BL.forEach(r => { B.BL_EXPECT[r[0]] = { nature: r[9], acct: r[10] }; });
B.BL_CATS = ['Licences et abonnements', 'Postes de travail', 'Infrastructure', 'Réseau', 'Sécurité', 'Télécoms', 'Applications', 'Ressources humaines'];
B.lineHT = l => r2(l.basis === 'TTC' ? l.qty * l.unit / (1 + B.TVA) : l.qty * l.unit);
B.lineTTC = l => r2(B.lineHT(l) * (1 + B.TVA));
B.unitHT = l => r2(l.basis === 'TTC' ? l.unit / (1 + B.TVA) : l.unit);
B.budgetTotals = function (L) {
  const t = { OPEX: 0, CAPEX: 0, none: 0, all: 0, byCat: {}, byAcct: {} };
  for (const l of L.budget.lines) { const v = B.lineHT(l); const k = l.nature || 'none'; t[k] = r2(t[k] + v); t.all = r2(t.all + v); t.byCat[l.cat] = r2((t.byCat[l.cat] || 0) + v); if (l.acct) t.byAcct[l.acct] = r2((t.byAcct[l.acct] || 0) + v); }
  return t;
};
// contrôles de cohérence affichés dans la console et bloquants à la soumission
B.budgetChecks = function (L) {
  const out = []; const lines = L.budget.lines;
  for (const l of lines) {
    if (!l.nature) out.push({ id: l.id, sev: 'err', t: `${l.id} : nature (OPEX ou CAPEX) non renseignée.` });
    if (!l.acct) out.push({ id: l.id, sev: 'err', t: `${l.id} : compte comptable non renseigné.` });
    if (l.basis === 'TTC') out.push({ id: l.id, sev: 'err', t: `${l.id} : montant saisi TTC. Le budget d'Aurora est tenu hors taxes (TVA récupérable).` });
    if (l.nature && l.acct && B.ACCOUNTS[l.acct] && B.ACCOUNTS[l.acct].nat !== l.nature) out.push({ id: l.id, sev: 'err', t: `${l.id} : le compte ${l.acct} (${B.ACCOUNTS[l.acct].t}) ne correspond pas à la nature ${l.nature}.` });
    if (l.nature === 'CAPEX' && !l.attach && B.unitHT(l) < B.LOW_VALUE) out.push({ id: l.id, sev: 'warn', t: `${l.id} : prix unitaire ${eur(B.unitHT(l))} HT, sous le seuil de 500 € HT de la politique d'Aurora : charge de petit équipement (6063).` });
    if (l.nature === 'OPEX' && /licence perp/i.test(l.label)) out.push({ id: l.id, sev: 'warn', t: `${l.id} : une licence perpétuelle acquise est une immobilisation incorporelle (205), pas une charge.` });
    if (l.attach) { const p = lines.find(x => x.id === l.attach); if (!p) out.push({ id: l.id, sev: 'err', t: `${l.id} : rattachée à une ligne inexistante (${l.attach}).` }); else if (p.nature !== 'CAPEX' || l.nature !== 'CAPEX') out.push({ id: l.id, sev: 'err', t: `${l.id} : des frais accessoires ne s'incorporent qu'au coût d'une immobilisation (les deux lignes en CAPEX).` }); }
  }
  return out;
};

// ===================================================================== 2. immobilisations et plans d'amortissement
// registre existant : [id, libellé, compte, base HT, mise en service, durée, mode, sortie]
const ASSETS0 = [
  ['IMM-2019-07', 'Anciens commutateurs de cœur (2)', '2183', 30000, '2019-06-01', 7, 'lin', null],
  ['IMM-2022-14', 'Baie de stockage SAN', '2183', 60000, '2022-10-01', 5, 'lin', null],
  ['IMM-2024-03', 'Pare-feu PA-3410 en haute disponibilité (2)', '2183', 22000, '2024-03-01', 5, 'lin', null],
];
B.amort = function (a) {
  const rows = []; if (!a || !(a.base > 0) || !(a.years > 0) || !DT.ok(a.start)) return rows;
  const n = a.years, base = a.base, endLife = DT.addMonths(a.start, 12 * n), stop = a.out && a.out < endLife ? a.out : endLife;
  if (a.mode === 'deg') {
    const coef = B.degCoef(n) || 1; const rate = coef / n; let vnc = base, cum = 0;
    const y0 = DT.y(a.start);
    for (let k = 1; k <= n && vnc > 0.004; k++) {
      const y = y0 + k - 1; const rem = n - k + 1; let dot;
      if (k === 1) dot = r2(base * rate * (13 - DT.m(a.start)) / 12);
      else dot = r2(Math.max(vnc * rate, vnc / rem));
      if (k === n) dot = r2(vnc);
      if (a.out && DT.y(a.out) === y) { dot = r2(Math.max(vnc * rate, vnc / rem) * DT.d360(`${y}-01-01`, a.out) / 360); }
      cum = r2(cum + dot); vnc = r2(base - cum);
      rows.push({ y, dot, cum, vnc, lin: r2(vnc / Math.max(1, rem - 1)) });
      if (a.out && DT.y(a.out) === y) break;
    }
    return rows;
  }
  const annual = base / n; let cum = 0;
  for (let y = DT.y(a.start); y <= DT.y(stop); y++) {
    const from = DT.max(a.start, `${y}-01-01`), to = DT.min(stop, `${y + 1}-01-01`);
    if (to <= from) continue;
    let dot = r2(annual * DT.d360(from, to) / 360);
    if (to === endLife || cum + dot > base) dot = r2(base - cum);
    cum = r2(cum + dot); rows.push({ y, dot, cum, vnc: r2(base - cum) });
  }
  return rows;
};
B.dotation = (a, y) => { const r = B.amort(a).find(x => x.y === y); return r ? r.dot : 0; };
B.vncAt = (a, y) => { const rows = B.amort(a).filter(x => x.y <= y); return rows.length ? rows[rows.length - 1].vnc : (DT.y(a.start) > y ? a.base : 0); };
B.dotTotal = (L, y) => sum(L.assets.list.map(a => B.dotation(a, y)));
B.assetChecks = function (L) {
  const out = [];
  for (const a of L.assets.list) {
    if (a.mode === 'deg' && a.acct === '205') out.push({ id: a.id, sev: 'err', t: `${a.label} : le dégressif fiscal ne s'applique pas aux logiciels (immobilisations incorporelles).` });
    if (a.mode === 'deg' && a.years < 3) out.push({ id: a.id, sev: 'err', t: `${a.label} : le dégressif suppose une durée d'au moins 3 ans.` });
    if (a.unit && a.unit < B.LOW_VALUE) out.push({ id: a.id, sev: 'warn', t: `${a.label} : prix unitaire sous 500 € HT, à passer en charges selon la politique d'Aurora.` });
    if (a.start && a.ordered && a.start < a.ordered) out.push({ id: a.id, sev: 'warn', t: `${a.label} : mise en service antérieure à la commande ?` });
    if (B.vncAt(a, DT.y(L.today)) === 0 && !a.out && DT.y(DT.addMonths(a.start, 12 * a.years)) <= DT.y(L.today) + 1) out.push({ id: a.id, sev: 'info', t: `${a.label} : totalement amorti. S'il est remplacé, enregistre sa sortie (mise au rebut ou cession).` });
  }
  return out;
};
// faits connus des acquisitions 2027 (bons de commande, procès-verbaux de mise en service)
B.ACQ = [
  { key: 'pc', label: 'Lot de 120 PC portables', line: 'B04', ordered: '2027-01-15', delivered: '2027-03-10', inService: '2027-04-01', base: 126000, years: 3, acct: '2183', unit: 1050 },
  { key: 'core', label: 'Cœur de réseau (2 commutateurs + intégration)', line: 'B08', ordered: '2027-03-02', delivered: '2027-05-12', inService: '2027-06-01', base: 40500, years: 5, acct: '2183', unit: 18000 },
  { key: 'hosts', label: '3 hôtes de virtualisation', line: 'B07', ordered: '2027-07-05', delivered: '2027-08-20', inService: '2027-09-01', base: 43500, years: 5, acct: '2183', unit: 14500 },
  { key: 'bill', label: 'Module contrôle d\'accès (licence perpétuelle)', line: 'B14', ordered: '2027-04-20', delivered: '2027-05-03', inService: '2027-07-01', base: 24000, years: 3, acct: '205', unit: 24000 },
];

// ===================================================================== 3. études de coût complet (TCO)
B.TCO_CATS = ['Investissement', 'Licences et abonnements', 'Maintenance et support', 'Énergie', 'Temps humain', 'Projet et migration', 'Consommation cloud', 'Autre'];
B.energy = (kw, pue, price, hours = 8760) => r2(kw * hours * pue * price);
B.tcoYears = st => Array.from({ length: st.horizon }, (_, k) => st.y0 + k);
B.itemYear = (it, y) => (it.kind === 'once' ? (it.year === y ? it.amount : 0) : (y >= it.from && y <= it.to ? it.amount : 0));
B.tco = function (st, sc) {
  const ys = B.tcoYears(st); const byYear = ys.map(y => sum(sc.items.map(it => B.itemYear(it, y))));
  const byCat = {}; for (const it of sc.items) byCat[it.cat] = r2((byCat[it.cat] || 0) + sum(ys.map(y => B.itemYear(it, y))));
  const total = sum(byYear); const r = (st.rate || 0) / 100;
  const npv = sum(byYear.map((v, k) => v / Math.pow(1 + r, k)));
  const outside = sc.items.filter(it => (it.kind === 'once' ? (it.year < st.y0 || it.year > ys[ys.length - 1]) : (it.to < st.y0 || it.from > ys[ys.length - 1])));
  return { ys, byYear, byCat, total, npv, outside, capex: byCat['Investissement'] || 0 };
};
B.tcoChecks = function (st) {
  const out = []; const ys = B.tcoYears(st);
  for (const sc of st.scenarios) {
    const t = B.tco(st, sc);
    if (t.outside.length) out.push({ sc: sc.id, sev: 'warn', t: `${sc.name} : ${t.outside.length} poste(s) hors de l'horizon ${ys[0]}-${ys[ys.length - 1]}.` });
    if (!sc.items.some(i => i.cat === 'Temps humain')) out.push({ sc: sc.id, sev: 'warn', t: `${sc.name} : aucun temps humain. Le temps de ton équipe est un coût, souvent le premier poste.` });
    if (sc.onprem && !sc.items.some(i => i.cat === 'Énergie')) out.push({ sc: sc.id, sev: 'warn', t: `${sc.name} : hébergement dans la salle d'Aurora sans énergie comptée.` });
    for (const it of sc.items) {
      if (it.kind === 'rec' && /mois|mensuel/i.test(it.label) && it.amount < 10000 && it.cat === 'Consommation cloud') out.push({ sc: sc.id, sev: 'warn', t: `${sc.name} : « ${it.label} » ressemble à un montant mensuel saisi comme annuel.` });
    }
  }
  // un même poste présent dans un seul scénario alors qu'il ne dépend pas du choix
  const labels = {}; st.scenarios.forEach(sc => sc.items.forEach(it => { const k = norm(it.label).replace(/\(.*\)/, '').trim(); (labels[k] = labels[k] || new Set()).add(sc.id); }));
  for (const [k, s] of Object.entries(labels)) if (/^sauvegarde externalis/.test(k) && s.size === 1 && st.scenarios.length > 1) out.push({ sev: 'warn', t: `« ${k} » n'apparaît que dans un scénario : si ce coût est le même quel que soit le choix, il ne sert pas la comparaison (ou alors il doit figurer partout).` });
  return out;
};
B.RISKS = ['Compétences Proxmox à acquérir par l\'équipe', 'Fenêtre de migration et plan de retour arrière', 'Pont VMware d\'un an à financer pendant la migration', 'Support éditeur moins étendu que le support constructeur', 'Dépendance à un fournisseur unique', 'Coûts de sortie (egress) et réversibilité', 'Hausse tarifaire au renouvellement'];

// ===================================================================== 4. renouvellements
B.renewDeadline = r => (r.tacit && r.noticeM ? DT.addMonths(r.end, -r.noticeM) : null);
B.renewInfo = function (L, r) {
  const today = L.today; const dl = B.renewDeadline(r); const left = DT.diff(today, r.end); const dleft = dl ? DT.diff(today, dl) : null;
  let lvl = 'ok', t = '';
  if (r.status === 'Dénoncé') { lvl = 'done'; t = `Dénoncé le ${DT.fr(r.denounced.date)} (${r.denounced.via})`; }
  else if (r.status === 'Renouvelé' || r.status === 'Renouvellement planifié' || r.status === 'Décision prise') { lvl = 'done'; t = r.status; }
  else if (r.kind === 'Fin de support') { lvl = left < 0 ? 'ko' : left <= 90 ? 'warn' : 'ok'; t = left < 0 ? 'Plus de correctifs de sécurité' : `Fin du support dans ${left} j`; }
  else if (dl && dleft < 0) { lvl = 'ko'; t = `Préavis dépassé : reconduit jusqu'au ${DT.fr(DT.addDays(DT.addMonths(DT.addDays(r.end, 1), r.renewM || 12), -1))}`; }
  else if (dl) { lvl = dleft <= 30 ? 'ko' : dleft <= 90 ? 'warn' : 'ok'; t = `Dénonciation possible jusqu'au ${DT.fr(dl)} (J-${dleft})`; }
  else { lvl = left < 0 ? 'ko' : left <= 30 ? 'ko' : left <= 90 ? 'warn' : 'ok'; t = left < 0 ? 'Expiré' : `Échéance dans ${left} j`; }
  if (r.kind === 'Nom de domaine' && !r.auto && r.status !== 'Renouvelé') { lvl = left <= 60 ? 'ko' : lvl; t += ' · renouvellement automatique désactivé'; }
  return { dl, left, dleft, lvl, t };
};
// règles Microsoft New Commerce Experience (NCE) pour les abonnements via CSP
B.NCE = {
  terms: { P1M: 'Mensuel (sans engagement)', P1Y: 'Annuel', P3Y: 'Triennal' },
  monthlyPremium: 0.20,           // un abonnement à durée mensuelle coûte 20 % de plus qu'un engagement annuel
  cancelHours: 168,               // annulation ou réduction possible 7 jours (168 h) après achat ou renouvellement, puis plus jusqu'à l'échéance
  bpMax: 300,                     // Microsoft 365 Business Premium : 300 utilisateurs au maximum
};
B.certMaxDays = issue => (issue >= '2029-03-15' ? 47 : issue >= '2027-03-15' ? 100 : issue >= '2026-03-15' ? 200 : 398); // CA/B Forum, ballot SC-081
B.m365Usage = { B01: { assigned: 300, active: 269, disabled90: 31 }, B02: { assigned: 100, active: 100, disabled90: 0 } };
// [id, libellé, fournisseur, type, début, échéance, reconduction tacite, préavis (mois), période de reconduction (mois), montant annuel, ligne budgétaire, champs]
const RENEW = [
  ['R01', 'Microsoft 365 Business Premium (300)', 'MS', 'Licence', '2026-02-01', '2027-01-31', false, 0, 12, 72000, 'B01', { qty: 300, unit: 20, sku: 'BP', term: 'P1Y' }],
  ['R02', 'Microsoft 365 F3 (100)', 'MS', 'Licence', '2026-02-01', '2027-01-31', false, 0, 12, 9000, 'B02', { qty: 100, unit: 7.5, sku: 'F3', term: 'P1Y' }],
  ['R03', 'VMware vSphere Foundation (96 cœurs)', 'BRC', 'Abonnement', '2026-03-01', '2027-02-28', false, 0, 12, 18240, 'B03', { cores: 96 }],
  ['R04', 'Location et maintenance des copieurs', 'COPI', 'Contrat', '2024-04-01', '2027-03-31', true, 3, 12, 3720, 'B16', { form: 'lettre recommandée avec accusé de réception' }],
  ['R05', 'Antivirus historique (400 postes)', 'AVL', 'Contrat', '2025-02-01', '2027-01-31', true, 1, 12, 6400, null, { form: 'lettre recommandée avec accusé de réception', unused: true }],
  ['R06', 'Certificat TLS générique *.aurora-sport.fr', 'CA', 'Certificat', '2026-01-20', '2027-01-20', false, 0, 12, 390, 'B15', { mode: 'manuel', days: 365 }],
  ['R07', 'Nom de domaine aurora-sport.fr', 'REG', 'Nom de domaine', '2026-01-05', '2027-01-05', false, 0, 12, 15, 'B15', { auto: false }],
  ['R08', 'Support pare-feu PA-3410 (2) et abonnements de sécurité', 'FW', 'Support', '2026-04-01', '2027-03-31', false, 0, 12, 19600, 'B10', {}],
  ['R09', 'Windows Server 2016 (SRV-APP02, SRV-IMP01)', 'MS', 'Fin de support', '2016-10-15', '2027-01-12', false, 0, 0, 0, null, { decision: '' }],
  ['R10', 'Maintenance Wi-Fi du stade (Ondalis)', 'ONDA', 'Contrat', '2025-07-01', '2027-06-30', true, 3, 12, 16800, 'B13', { form: 'lettre recommandée avec accusé de réception' }],
];

// ===================================================================== 5. consultation (appel d'offres) liaisons opérateurs
B.RFP_REQS = [
  ['Q1', 'Fibre dédiée 1 Gbit/s symétrique sur le siège et le stade', true, true],
  ['Q2', 'Garantie de temps de rétablissement (GTR) de 4 h, 24 h/24, 7 j/7', false, true],
  ['Q3', 'Bloc d\'au moins 8 adresses IPv4 fixes et un préfixe IPv6', false, true],
  ['Q4', 'Lien de secours 4G/5G avec bascule automatique', false, true],
  ['Q5', 'Portail de supervision et rapport mensuel de disponibilité', false, false],
  ['Q6', 'Interlocuteur commercial et technique dédié', false, false],
  ['Q7', 'Routeur d\'accès de marque Cisco imposé', true, false],
  ['Q8', 'Mise en service en moins de 8 semaines après commande', false, false],
]; // [id, libellé, éliminatoire dans le brouillon, éliminatoire attendu]
B.RFP_CRIT = [['prix', 'Prix (sur 36 mois)', 60, 40], ['tech', 'Valeur technique', 20, 30], ['svc', 'Niveau de service (GTR, disponibilité, crédits)', 10, 20], ['acc', 'Accompagnement et réversibilité', 10, 10]];
// [id, fournisseur, mensualité HT, frais d'accès au service, réponses (Q1..Q8), notes tech/svc/acc sur 10 (analyse de Sofiane), commentaire]
B.RFP_OFFERS = [
  ['O1', 'TELV', 2300, 1500, ['Oui', 'Oui', 'Oui', 'Oui', 'Oui', 'Oui', 'Non', 'Oui'], { tech: 8, svc: 8, acc: 6 }, 'Offre solide, accompagnement standard, pas d\'interlocuteur technique nommé.'],
  ['O2', 'FIBX', 1800, 0, ['Oui', 'Partiel : GTR 4 h en heures ouvrées (lun.-ven. 8 h-18 h)', 'Oui', 'Oui', 'Non', 'Oui', 'Non', 'Oui'], { tech: 7, svc: 4, acc: 7 }, 'La moins chère, mais aucune intervention garantie le soir et le week-end, quand le stade vit.'],
  ['O3', 'NETA', 2000, 1500, ['Oui', 'Oui', 'Oui', 'Oui', 'Oui', 'Oui', 'Non', 'Oui'], { tech: 7, svc: 9, acc: 8 }, 'GTR 4 h 24×7 avec crédits de service, plan de réversibilité détaillé.'],
  ['O4', 'LIAZ', 2600, 2000, ['Oui', 'Oui', 'Oui', 'Oui', 'Oui', 'Oui', 'Oui', 'Non'], { tech: 9, svc: 9, acc: 9 }, 'Techniquement la meilleure (SD-WAN), mais la plus chère et 10 semaines de délai.'],
];
B.rfpPrice = o => r2(o.monthly * 36 + (o.fas || 0));
B.rfpScores = function (rfp) {
  const ok = rfp.offers.filter(o => o.conform === true);
  const low = ok.length ? Math.min(...ok.map(o => B.rfpPrice(o))) : 0;
  const w = {}; rfp.crit.forEach(c => { w[c.id] = c.w / 100; });
  const rows = rfp.offers.map(o => {
    if (o.conform !== true) return { id: o.id, out: true, price: B.rfpPrice(o) };
    const np = low ? 10 * low / B.rfpPrice(o) : 0;
    const total = (w.prix || 0) * np + (w.tech || 0) * o.notes.tech + (w.svc || 0) * o.notes.svc + (w.acc || 0) * o.notes.acc;
    return { id: o.id, out: false, price: B.rfpPrice(o), np: Math.round(np * 100) / 100, total: Math.round(total * 100) / 100 };
  });
  rows.filter(r => !r.out).sort((a, b) => b.total - a.total).forEach((r, k) => { r.rank = k + 1; });
  return { low, rows };
};
B.rfpWeightSum = rfp => rfp.crit.reduce((s, c) => s + (+c.w || 0), 0);

// ===================================================================== 6. contrat (projet de contrat de l'attributaire)
B.CLAUSES = [
  { k: 'term', t: 'Durée et engagement', why: 'Durée ferme pendant laquelle tu ne peux pas sortir sans payer les mensualités restantes. 36 mois est courant chez les opérateurs, en échange d\'un prix.' },
  { k: 'renew', t: 'Reconduction tacite', why: 'À l\'échéance, sans dénonciation, le contrat repart pour une nouvelle période. Entre professionnels, aucune loi n\'oblige le fournisseur à te prévenir : la protection du Code de la consommation (article L215-1) ne joue pas. Une reconduction longue te réengage sans renégociation.' },
  { k: 'notice', t: 'Préavis de dénonciation', why: 'Délai avant l\'échéance pour dénoncer, souvent par lettre recommandée avec accusé de réception. Plus il est long, plus le risque d\'oubli est grand.' },
  { k: 'index', t: 'Révision des prix', why: 'Indexation annuelle (par exemple sur l\'indice Syntec pour les prestations intellectuelles). Sans plafond, tu acceptes une hausse illimitée ; un plafond (par exemple 3 % par an) protège le budget.' },
  { k: 'sla', t: 'Niveaux de service et crédits', why: 'Engagements mesurables (disponibilité mensuelle, GTR) et compensation automatique si l\'engagement n\'est pas tenu. Sans crédits, un SLA n\'est qu\'une promesse.' },
  { k: 'liab', t: 'Plafond de responsabilité', why: 'Montant maximal que le fournisseur paiera en cas de dommage. Un mois de redevance ne couvre rien ; douze mois est une base de négociation courante.' },
  { k: 'rev', t: 'Réversibilité', why: 'Obligation d\'aider à transférer le service vers un autre fournisseur ou en interne : durée, assistance, formats, maintien du service pendant la transition. Pour les services cloud, le règlement européen sur les données (Data Act) impose depuis le 12 septembre 2025 des droits de changement de fournisseur.' },
  { k: 'dpa', t: 'Données personnelles (article 28 du RGPD)', why: 'Dès que le fournisseur traite des données personnelles pour ton compte (journaux de connexion, contacts), un contrat de sous-traitance conforme à l\'article 28 du RGPD est obligatoire.' },
  { k: 'exit', t: 'Résiliation pour manquement', why: 'Te permet de sortir sans frais si le fournisseur manque gravement ou de façon répétée à ses engagements (par exemple SLA non tenu plusieurs mois).' },
  { k: 'pen', t: 'Pénalités et clause pénale', why: 'Une pénalité forfaitaire est une clause pénale (article 1231-5 du Code civil) : le juge peut la modérer si elle est manifestement excessive ou dérisoire.' },
];
B.CT_DRAFT = { vendor: 'NETA', ref: 'NETA-AUR-2027-001', object: 'Liaisons fibre dédiées siège et stade avec secours 5G', monthly: 2000, fas: 1500, start: '2027-03-01', termM: 36, renewM: 36, noticeM: 6, index: { type: 'Syntec', cap: null }, sla: { avail: 99.9, gtr: '4h-ho', credits: [] }, liabM: 1, rev: { on: false, months: 0, assist: false, formats: false }, dpa: false, exit: false, juris: 'Tribunal de commerce de Paris', pay: 30 };
B.ctEnd = ct => DT.addDays(DT.addMonths(ct.start, ct.termM), -1);
B.ctDeadline = ct => DT.addMonths(B.ctEnd(ct), -ct.noticeM);
B.ctIssues = function (ct) {
  const o = [];
  if (ct.renewM > 12) o.push({ k: 'renew', sev: 'ko', t: `Reconduction tacite par périodes de ${ct.renewM} mois : tu te réengages pour ${ct.renewM / 12} ans sans renégocier.` });
  if (ct.noticeM > 3) o.push({ k: 'notice', sev: 'warn', t: `Préavis de ${ct.noticeM} mois : long, risque d'oubli.` });
  if (!ct.index.cap && ct.index.type === 'Syntec') o.push({ k: 'index', sev: 'ko', t: 'Indexation sans plafond.' });
  if (ct.sla.gtr !== '4h-24x7') o.push({ k: 'sla', sev: 'ko', t: 'GTR du contrat différente de l\'offre retenue (4 h, 24×7).' });
  if (!ct.sla.credits.length) o.push({ k: 'sla', sev: 'ko', t: 'Aucun crédit de service : le SLA n\'est pas opposable.' });
  if (ct.liabM < 12) o.push({ k: 'liab', sev: 'warn', t: `Responsabilité plafonnée à ${ct.liabM} mois de redevance.` });
  if (!ct.rev.on) o.push({ k: 'rev', sev: 'ko', t: 'Aucune clause de réversibilité.' });
  if (!ct.dpa) o.push({ k: 'dpa', sev: 'ko', t: 'Pas d\'annexe de sous-traitance RGPD (article 28).' });
  if (!ct.exit) o.push({ k: 'exit', sev: 'warn', t: 'Pas de résiliation sans frais pour manquements répétés.' });
  if (ct.pay > 60) o.push({ k: 'pay', sev: 'warn', t: 'Délai de paiement au-delà du plafond légal de 60 jours (article L441-10 du Code de commerce).' });
  return o;
};
B.creditsOk = c => Array.isArray(c) && c.length >= 2 && c.every((x, k) => x[0] > 0 && x[0] <= 100 && x[1] > 0 && x[1] <= 100 && (k === 0 || (x[0] < c[k - 1][0] && x[1] > c[k - 1][1])));

// ===================================================================== 7. niveaux de service
B.availMinutes = (target, days) => r2(days * 1440 * (1 - target / 100));                      // indisponibilité tolérée
B.availability = (downMin, days) => 1 - downMin / (days * 1440);
B.creditPct = (avail, tiers) => { let p = 0; for (const [thr, c] of tiers) if (avail * 100 < thr - 1e-9) p = Math.max(p, c); return p; };
B.composite = arr => arr.reduce((a, x) => a * x / 100, 1) * 100;
B.parallel = (a, n = 2) => (1 - Math.pow(1 - a / 100, n)) * 100;
B.SLA_CLS = { count: 'Compté dans l\'indisponibilité', 'excl-maint': 'Exclu : maintenance planifiée notifiée dans les délais', 'excl-client': 'Exclu : cause imputable à Aurora', 'excl-fm': 'Exclu : force majeure' };
// [id, date, début, durée (min), nature déclarée, préavis (h), description, cause, classement attendu]
const SLA_EV = [
  ['E1', '2026-11-11', '02:00', 90, 'Maintenance planifiée', 168, 'Mise à jour de l\'hyperviseur de la plateforme. Notification envoyée le 4 novembre.', 'Hébergeur', 'excl-maint'],
  ['E2', '2026-11-14', '20:12', 128, 'Incident', null, 'Panne d\'un contrôleur de stockage, bascule manuelle tardive. Billetterie inaccessible pendant la mise en vente des places du derby.', 'Hébergeur', 'count'],
  ['E3', '2026-11-21', '13:30', 65, 'Maintenance « urgente »', 2, 'Correctif de sécurité appliqué sur les répartiteurs de charge. Courriel reçu à 11 h 30 le jour même.', 'Hébergeur', 'count'],
  ['E4', '2026-11-26', '09:05', 40, 'Incident', null, 'Enregistrement DNS billetterie.aurora-sport.fr modifié par erreur par l\'équipe d\'Aurora (mauvaise adresse IP).', 'Aurora', 'excl-client'],
  ['E5', '2026-11-28', '17:41', 31, 'Incident', null, 'Perte de connectivité réseau dans la baie de l\'hébergeur (lien de transit saturé).', 'Hébergeur', 'count'],
];
B.SLA_EXPECT = {}; SLA_EV.forEach(e => { B.SLA_EXPECT[e[0]] = e[8]; });
B.slaCalc = function (S) {
  const days = DT.monthDays(S.month); const total = days * 1440; const counted = sum(S.events.filter(e => e.cls === 'count').map(e => e.dur));
  const av = B.availability(counted, days); const p = B.creditPct(av, S.contract.tiers);
  return { days, total, counted, avail: av, budget: B.availMinutes(S.contract.target, days), pct: p, credit: r2(S.contract.fee * p / 100), unclassified: S.events.filter(e => !e.cls).length };
};
B.claimDeadline = S => DT.addDays(`${S.month}-${p2(DT.monthDays(S.month))}`, S.contract.claimDays);
B.CHAIN = [['Hébergement Nuvalia (billetterie)', 99.9], ['Liaison fibre Netalis (siège)', 99.9], ['Pare-feu fw01 en haute disponibilité', 99.95]];

// ===================================================================== 8. revue budgétaire de mi-année (reprévision et arbitrage)
// [id, date, émetteur, titre, détail, ligne attendue, nature attendue, montant attendu]
B.VAR_EVENTS = [
  ['V1', '2027-02-02', 'Distrinet', 'Microsoft 365 renouvelé à 269 licences Business Premium', 'Renouvellement du 1er février : 269 licences Business Premium au lieu de 300, prix inchangé (20 € HT par utilisateur et par mois). Janvier a été facturé sur 300 licences.', 'B01', 'OPEX', -6820],
  ['V2', '2027-03-28', 'Fournisseur d\'électricité', 'Hausse du prix de l\'électricité au 1er avril', 'Le nouveau contrat d\'électricité augmente le prix du kWh de 30 % à compter du 1er avril. Budget énergie de la salle serveurs : 292 € HT par mois.', 'B17', 'OPEX', 788.4],
  ['V3', '2027-02-20', 'Distrinet', 'Pont VMware : nouveau tarif partenaire Broadcom', 'Renouvellement d\'un an au 1er mars facturé 230 € HT par cœur au lieu des 190 € budgétés, pour 96 cœurs.', 'B03', 'OPEX', 3840],
  ['V4', '2027-03-01', 'Netalis', 'Bascule des liaisons sur le contrat Netalis', 'Depuis le 1er mars : 1 900 € HT par mois au lieu des 2 150 € budgétés (ancien opérateur facturé en janvier et février). Frais d\'accès offerts.', 'B12', 'OPEX', -2500],
  ['V5', '2027-04-09', 'Quentin Lemaire', 'Remplacement en urgence d\'un commutateur d\'accès', 'Commutateur 48 ports PoE de la tribune Nord hors garantie, tombé en panne un soir de match. Remplacé par un modèle neuf : 2 900 € HT. Durée d\'utilisation prévue : 5 ans.', 'HB', 'CAPEX', 2900],
  ['V6', '2027-04-30', 'Marion Chevalier (RSSI)', 'Prestation de réponse à incident', 'Intervention d\'un prestataire de réponse aux incidents de sécurité qualifié PRIS après la compromission d\'un compte en avril : 14 500 € HT.', 'HB', 'OPEX', 14500],
  ['V7', '2027-05-21', 'Constructeur serveurs', 'Devis actualisé des hôtes de virtualisation', 'La pénurie de mémoire vive fait passer chaque hôte de 14 500 € à 16 800 € HT. Commande prévue en juillet pour une mise en service le 1er septembre.', 'B07', 'CAPEX', 6900],
];
// [id, titre, ligne, delta OPEX, delta CAPEX, risque, touche la sécurité, protégé, réalisable, groupe exclusif, casse la migration, explication]
B.VAR_OPTIONS = [
  ['P1', 'Support de la baie de stockage : passer de 4 h 24×7 à J+1 ouvré (juillet-décembre)', 'B11', -3600, 0, 'Moyen', false, false, true, null, false, 'La baie est redondée (double contrôleur) et sauvegardée hors site ; le risque est accepté par Karim pour six mois.'],
  ['P2', 'Maintenance Wi-Fi Ondalis : forfait remplacé par des bons d\'intervention', 'B13', -4200, 0, 'Moyen', false, false, true, null, false, 'Prévu au contrat (avenant) ; les jours de match restent couverts par une astreinte commandée à la demande.'],
  ['P3', 'Cloud de test : extinction automatique hors heures ouvrées', 'B21', -2400, 0, 'Faible', false, false, true, null, false, 'Les environnements de test tournaient 24 h/24 ; une planification d\'arrêt suffit (pratique FinOps de base).'],
  ['P4', 'Retirer dès juillet 25 licences F3 des saisonniers partis', 'B02', -1125, 0, 'Faible', false, false, false, null, false, 'Impossible : un abonnement NCE annuel ne se réduit pas en cours d\'engagement. La réduction se prépare pour le renouvellement de février.'],
  ['P5', 'Suspendre le support du pare-feu jusqu\'en janvier', 'B10', -9800, 0, 'Élevé', true, true, true, null, false, 'Plus de mises à jour des signatures ni de remplacement matériel sur l\'équipement qui protège tout le SI.'],
  ['P6', 'Annuler les formations de l\'équipe', 'B20', -8000, 0, 'Élevé', false, true, true, null, false, 'Karim a sanctuarisé la formation des deux nouveaux arrivants.'],
  ['P7', 'Hôtes de virtualisation reconditionnés, garantie constructeur 3 ans', 'B07', 0, -9900, 'Moyen', false, false, true, 'hosts', false, '3 × 13 500 € HT au lieu de 3 × 16 800 €. Même modèle, une génération de moins, garantie équivalente.'],
  ['P8', 'Hôtes neufs limités à 512 Go de mémoire au lieu de 768 Go', 'B07', 0, -4800, 'Moyen', false, false, true, 'hosts', false, '3 × 15 200 € HT. Capacité juste pour la migration, peu de marge.'],
  ['P9', 'Reporter les hôtes à 2028 et prolonger la garantie des actuels', 'B07', 2400, -50400, 'Élevé', false, false, true, 'hosts', true, 'Sans nouveaux hôtes, la migration vers Proxmox VE ne peut pas se faire avant la fin du pont VMware (28 février 2028) : il faudrait racheter une année VMware.'],
];
B.MSG = {
  calm: 'Le budget 2027 est tenu, aucun point d\'attention.',
  ask: 'L\'informatique a besoin d\'une rallonge budgétaire d\'environ 20 000 € pour finir l\'année.',
  truth: 'truth',
};
B.varLines = function (L) {
  const V = L.var; const base = L.budget.lines.map(l => ({ id: l.id, label: l.label, nature: l.nature, budget: B.lineHT(l), prot: l.prot }));
  const hb = [{ id: 'HB-OPEX', label: 'Dépenses non budgétées (OPEX)', nature: 'OPEX', budget: 0, hb: true }, { id: 'HB-CAPEX', label: 'Dépenses non budgétées (CAPEX)', nature: 'CAPEX', budget: 0, hb: true }];
  const lines = base.concat(hb).map(x => Object.assign(x, { ev: 0, opt: 0, comment: (V.comments || {})[x.id] || '' }));
  const byId = {}; lines.forEach(x => { byId[x.id] = x; });
  for (const e of V.events) if (e.done) { const id = e.done.line === 'HB' ? 'HB-' + e.done.nature : e.done.line; if (byId[id]) byId[id].ev = r2(byId[id].ev + e.done.amount); }
  for (const id of V.chosen) { const o = B.VAR_OPTIONS.find(x => x[0] === id); if (!o) continue; const [, , line, dO, dC] = o; if (byId[line]) byId[line].opt = r2(byId[line].opt + (byId[line].nature === 'CAPEX' ? dC : dO)); if (id === 'P9' && byId.B11) byId.B11.opt = r2(byId.B11.opt + dO); }
  lines.forEach(x => { x.before = r2(x.budget + x.ev); x.after = r2(x.before + x.opt); x.gap = r2(x.before - x.budget); });
  return lines;
};
B.varTotals = function (L) {
  const ls = B.varLines(L); const t = {};
  for (const k of ['OPEX', 'CAPEX']) { const s = ls.filter(x => x.nature === k); t[k] = { budget: sum(s.map(x => x.budget)), before: sum(s.map(x => x.before)), after: sum(s.map(x => x.after)) }; t[k].gap = r2(t[k].before - t[k].budget); t[k].margin = r2(t[k].budget - t[k].after); }
  return t;
};
B.truthText = function (L) {
  const t = B.varTotals(L);
  return `Atterrissage 2027 avant mesures : dépassement de ${eur(t.OPEX.gap)} en fonctionnement et de ${eur(t.CAPEX.gap)} en investissement, dû à deux imprévus (réponse à incident de sécurité, commutateur de la tribune Nord) et à des hausses fournisseurs (VMware, mémoire, électricité), en partie compensés par les économies Microsoft 365 et opérateur. Mesures proposées sans toucher à la sécurité ni à la formation : ${L.var.chosen.length} actions. Atterrissage après mesures : ${eur(t.OPEX.after)} pour ${eur(t.OPEX.budget)} budgétés en OPEX, ${eur(t.CAPEX.after)} pour ${eur(t.CAPEX.budget)} en CAPEX.`;
};
B.ALT = [['rallonge', 'Demander une rallonge budgétaire'], ['report', 'Reporter les hôtes à 2028'], ['plan', 'Plan d\'économies ciblé (options retenues)']];

// ===================================================================== laboratoire
function mkLines() { return BL.map(([id, label, vendor, cat, qty, unit, basis, nature, acct, , , prot]) => ({ id, label, vendor, cat, qty, unit, basis, nature, acct, prot: !!prot, attach: '', note: '' })); }
B.createLab = function (spec = {}) {
  const L = {
    v: 1, id: spec.id || 'lab', me: 'me', today: '2026-12-14', year: 2027,
    budget: { year: 2027, state: 'Brouillon', submitted: null, lines: mkLines(), hist: [] },
    assets: { list: ASSETS0.map(([id, label, acct, base, start, years, mode, out]) => ({ id, label, acct, base, start, years, mode, out, outReason: '', src: '', qty: 1, unit: base })), seq: 1, sent: null },
    tco: {
      y0: 2027, horizon: 5, rate: 0, state: 'Brouillon', reco: '', risks: [], note: '', seq: 1,
      scenarios: [
        { id: 'A', name: 'A · Rester sur VMware (VVF)', onprem: true, items: [
          { id: 'a1', label: 'Achat de 3 hôtes', cat: 'Investissement', kind: 'once', amount: 43500, year: 2027 },
          { id: 'a2', label: 'Abonnement VMware vSphere Foundation (96 cœurs)', cat: 'Licences et abonnements', kind: 'rec', amount: 18240, from: 2027, to: 2031 },
          { id: 'a3', label: 'Support matériel après la garantie de 3 ans', cat: 'Maintenance et support', kind: 'rec', amount: 2700, from: 2030, to: 2031 }] },
        { id: 'B', name: 'B · Migrer vers Proxmox VE', onprem: true, items: [
          { id: 'b1', label: 'Achat de 3 hôtes', cat: 'Investissement', kind: 'once', amount: 43500, year: 2027 },
          { id: 'b2', label: 'Souscription support Proxmox VE (6 sockets)', cat: 'Licences et abonnements', kind: 'rec', amount: 3240, from: 2027, to: 2031 },
          { id: 'b3', label: 'Prestation de migration (intégrateur)', cat: 'Projet et migration', kind: 'once', amount: 18000, year: 2027 },
          { id: 'b4', label: 'Formation de l\'équipe', cat: 'Projet et migration', kind: 'once', amount: 4000, year: 2027 },
          { id: 'b5', label: 'Sauvegarde externalisée', cat: 'Autre', kind: 'rec', amount: 9000, from: 2027, to: 2031 },
          { id: 'b6', label: 'Administration courante (0,35 ETP)', cat: 'Temps humain', kind: 'rec', amount: 24500, from: 2027, to: 2031 },
          { id: 'b7', label: 'Énergie de la salle serveurs', cat: 'Énergie', kind: 'rec', amount: 3504, from: 2027, to: 2031 },
          { id: 'b8', label: 'Support matériel après la garantie de 3 ans', cat: 'Maintenance et support', kind: 'rec', amount: 2700, from: 2030, to: 2031 }] },
        { id: 'C', name: 'C · Migrer en IaaS (région Paris)', onprem: false, items: [
          { id: 'c1', label: 'Projet de migration (intégrateur)', cat: 'Projet et migration', kind: 'once', amount: 25000, year: 2027 },
          { id: 'c2', label: 'Consommation IaaS (devis : 4 200 € HT par mois)', cat: 'Consommation cloud', kind: 'rec', amount: 4200, from: 2027, to: 2031 },
          { id: 'c3', label: 'Sorties de données et sauvegarde cloud', cat: 'Consommation cloud', kind: 'rec', amount: 3600, from: 2027, to: 2031 },
          { id: 'c4', label: 'Administration courante (0,25 ETP)', cat: 'Temps humain', kind: 'rec', amount: 17500, from: 2027, to: 2031 }] },
      ],
    },
    renew: RENEW.map(([id, label, vendor, kind, start, end, tacit, noticeM, renewM, annual, line, ex]) => Object.assign({ id, label, vendor, kind, start, end, tacit, noticeM, renewM, annual, line, status: 'Actif', denounced: null, plan: null }, clone(ex))),
    rfp: {
      id: 'AO-2027-01', title: 'Liaisons opérateurs du siège et du stade (36 mois)', state: 'Rédaction', published: null, analyzed: null, awarded: null,
      reqs: B.RFP_REQS.map(([id, t, must]) => ({ id, t, must })), crit: B.RFP_CRIT.map(([id, t, w]) => ({ id, t, w })),
      offers: B.RFP_OFFERS.map(([id, vendor, monthly, fas, ans, notes, comment]) => ({ id, vendor, monthly, fas, ans: ans.slice(), notes: Object.assign({}, notes), comment, conform: null, why: '', final: null, letter: false })),
      nego: [], counter: {},
    },
    contract: Object.assign(clone(B.CT_DRAFT), { state: 'Projet', alert: null, signed: null, versions: [] }),
    sla: { month: '2026-11', provider: 'NUVA', contract: { target: 99.9, fee: 4800, tiers: [[99.9, 10], [99.5, 25], [99.0, 50]], noticeH: 72, claimDays: 30 },
      events: SLA_EV.map(([id, date, time, dur, kind, notice, desc, cause]) => ({ id, date, time, dur, kind, notice, desc, cause, cls: '' })),
      claim: null, internal: null, olas: [] },
    var: { month: '2027-05', events: B.VAR_EVENTS.map(([id, date, from, t, d]) => ({ id, date, from, t, d, done: null })), comments: {}, chosen: [], note: { alts: [], reco: '', msg: '', to: [], state: 'Brouillon', at: null } },
    log: [], seen: {}, ui: {},
  };
  if (spec.setup) spec.setup(L, B);
  return L;
};
B.snapshot = L => JSON.stringify(Object.assign({}, L, { ui: { route: L.ui && L.ui.route } }));
B.restore = (spec, json) => { const L = typeof json === 'string' ? JSON.parse(json) : clone(json); L.ui = L.ui || {}; return L; };
function log(L, op, msg, ref) { L.log.push({ d: L.today, op, msg, ref: ref || '' }); if (L.log.length > 300) L.log.shift(); }
B.log = log;

// ===================================================================== requêtes
const Q = B.q = {
  line: (L, id) => L.budget.lines.find(l => l.id === id),
  asset: (L, id) => L.assets.list.find(a => a.id === id),
  assetBySrc: (L, src) => L.assets.list.filter(a => a.src === src),
  sc: (L, id) => L.tco.scenarios.find(s => s.id === id),
  renew: (L, id) => L.renew.find(r => r.id === id),
  offer: (L, id) => L.rfp.offers.find(o => o.id === id),
  ev: (L, id) => L.sla.events.find(e => e.id === id),
  vev: (L, id) => L.var.events.find(e => e.id === id),
};

// ===================================================================== actions
const A = B.A = {};
B.act = function (L, op, a = {}) { const f = A[op]; if (!f) err(`Action inconnue : ${op}`); return f(L, a); };
const reopen = L => { if (L.budget.state !== 'Brouillon') { L.budget.state = 'Brouillon'; L.budget.submitted = null; log(L, 'budget', 'Budget repassé en brouillon après modification'); } };

// ---------- budget
const LINE_FIELDS = ['nature', 'acct', 'qty', 'unit', 'basis', 'attach', 'note', 'label', 'cat'];
A['bl.set'] = (L, { id, patch = {} }) => {
  const l = Q.line(L, id) || err('Ligne budgétaire introuvable.');
  const p = {}; for (const k of LINE_FIELDS) if (patch[k] !== undefined) p[k] = patch[k];
  if (p.nature !== undefined && !['', 'OPEX', 'CAPEX'].includes(p.nature)) err('Nature invalide : OPEX ou CAPEX.');
  if (p.acct !== undefined && p.acct !== '' && !B.ACCOUNTS[p.acct]) err(`Compte ${p.acct} absent du plan de comptes d'Aurora.`);
  if (p.qty !== undefined) { p.qty = parseNum(p.qty); if (!(p.qty > 0) || Math.round(p.qty) !== p.qty) err('La quantité doit être un entier positif.'); }
  if (p.unit !== undefined) { p.unit = parseNum(p.unit); if (!(p.unit > 0)) err('Le prix unitaire doit être un nombre positif.'); p.unit = r2(p.unit); }
  if (p.basis !== undefined && !['HT', 'TTC'].includes(p.basis)) err('Base de saisie : HT ou TTC.');
  if (p.attach) { if (p.attach === id) err('Une ligne ne peut pas être rattachée à elle-même.'); if (!Q.line(L, p.attach)) err('Ligne de rattachement introuvable.'); }
  const before = JSON.stringify(l); Object.assign(l, p);
  if (p.nature && patch.acct === undefined && l.acct && B.ACCOUNTS[l.acct] && B.ACCOUNTS[l.acct].nat !== p.nature) l.acct = '';
  if (JSON.stringify(l) !== before) { reopen(L); log(L, 'bl.set', `${id} modifiée (${Object.keys(p).join(', ')})`, id); }
  return l;
};
A['bl.toHT'] = (L, { id }) => { const l = Q.line(L, id) || err('Ligne budgétaire introuvable.'); if (l.basis !== 'TTC') err('Cette ligne est déjà saisie hors taxes.'); l.unit = r2(l.unit / (1 + B.TVA)); l.basis = 'HT'; reopen(L); log(L, 'bl.toHT', `${id} convertie en HT (÷ 1,20)`, id); return l; };
A['bl.submit'] = (L) => {
  if (L.budget.state !== 'Brouillon') err('Le budget est déjà soumis.');
  const errs = B.budgetChecks(L).filter(c => c.sev === 'err');
  if (errs.length) err(`Soumission refusée : ${errs.length} anomalie(s) bloquante(s). ${errs[0].t}`);
  const t = B.budgetTotals(L);
  L.budget.state = 'Soumis à la DAF'; L.budget.submitted = { d: L.today, opex: t.OPEX, capex: t.CAPEX };
  L.budget.hist.push({ d: L.today, opex: t.OPEX, capex: t.CAPEX });
  log(L, 'bl.submit', `Budget 2027 soumis à Claire Dubois : OPEX ${eur(t.OPEX)}, CAPEX ${eur(t.CAPEX)}`); return L.budget;
};
A['bl.reopen'] = (L) => { if (L.budget.state === 'Brouillon') err('Le budget est déjà en brouillon.'); reopen(L); return L.budget; };

// ---------- immobilisations
const ASSET_FIELDS = ['label', 'acct', 'base', 'start', 'years', 'mode', 'qty', 'unit', 'src', 'ordered'];
function checkAsset(a) {
  need(a.label, 'Donne un libellé à l\'immobilisation.');
  if (!['205', '2183'].includes(a.acct)) err('Compte d\'immobilisation attendu : 205 (logiciels) ou 2183 (matériel informatique).');
  if (!(a.base > 0)) err('La base amortissable doit être un montant positif (HT).');
  if (!DT.ok(a.start)) err('Date de mise en service invalide (format AAAA-MM-JJ).');
  if (!(a.years >= 1 && a.years <= 20) || Math.round(a.years) !== a.years) err('Durée d\'amortissement : un nombre entier d\'années entre 1 et 20.');
  if (!['lin', 'deg'].includes(a.mode)) err('Mode : linéaire ou dégressif.');
  if (a.mode === 'deg' && a.acct === '205') err('Le dégressif fiscal est réservé aux biens corporels : un logiciel s\'amortit en linéaire.');
  if (a.mode === 'deg' && a.years < 3) err('Le dégressif n\'est possible que pour une durée d\'au moins 3 ans.');
}
A['asset.add'] = (L, f = {}) => {
  const a = { id: `IMM-2027-${p2(L.assets.seq)}`, label: String(f.label || '').trim(), acct: f.acct || '2183', base: r2(parseNum(f.base)), start: String(f.start || ''), years: parseNum(f.years), mode: f.mode || 'lin', qty: parseNum(f.qty) || 1, unit: 0, src: f.src || '', ordered: f.ordered || '', out: null, outReason: '' };
  a.unit = f.unit != null && f.unit !== '' ? r2(parseNum(f.unit)) : r2(a.base / a.qty);
  checkAsset(a); L.assets.seq++; L.assets.list.push(a); L.assets.sent = null;
  log(L, 'asset.add', `Immobilisation ${a.id} créée : ${a.label} (${eur(a.base)}, ${a.years} ans)`, a.id); return a;
};
A['asset.set'] = (L, { id, patch = {} }) => {
  const a = Q.asset(L, id) || err('Immobilisation introuvable.'); if (a.out) err('Immobilisation sortie de l\'actif : plus modifiable.');
  const n = clone(a); for (const k of ASSET_FIELDS) if (patch[k] !== undefined) n[k] = ['base', 'years', 'qty', 'unit'].includes(k) ? parseNum(patch[k]) : patch[k];
  if (n.base) n.base = r2(n.base); checkAsset(n); Object.assign(a, n); L.assets.sent = null; log(L, 'asset.set', `${id} modifiée`, id); return a;
};
A['asset.remove'] = (L, { id }) => { const a = Q.asset(L, id) || err('Immobilisation introuvable.'); if (!/^IMM-2027/.test(id)) err('Une immobilisation des exercices précédents ne se supprime pas : enregistre sa sortie.'); L.assets.list = L.assets.list.filter(x => x !== a); L.assets.sent = null; log(L, 'asset.remove', `${id} supprimée`); return a; };
A['asset.out'] = (L, { id, date, reason }) => {
  const a = Q.asset(L, id) || err('Immobilisation introuvable.'); if (a.out) err('Sortie déjà enregistrée.');
  if (!DT.ok(date)) err('Date de sortie invalide (AAAA-MM-JJ).'); if (date < a.start) err('La sortie ne peut pas précéder la mise en service.');
  need(reason, 'Indique le motif de sortie (mise au rebut, cession, vol…).');
  a.out = date; a.outReason = reason; L.assets.sent = null;
  const vnc = B.amort(a).filter(r => r.y <= DT.y(date)).slice(-1)[0]; const v = vnc ? vnc.vnc : a.base;
  log(L, 'asset.out', `Sortie de ${a.label} au ${DT.fr(date)} (${reason}), VNC ${eur(v)}`, id); return { a, vnc: v };
};
A['asset.send'] = (L, { year }) => {
  const y = +year || 2027; const ch = B.assetChecks(L).filter(c => c.sev === 'err'); if (ch.length) err(`Envoi refusé : ${ch[0].t}`);
  L.assets.sent = { d: L.today, y, total: B.dotTotal(L, y) }; log(L, 'asset.send', `Plan d'amortissement ${y} transmis à Paul Leroy : dotations ${eur(L.assets.sent.total)}`); return L.assets.sent;
};

// ---------- TCO
const TCO_FIELDS = ['label', 'cat', 'kind', 'amount', 'year', 'from', 'to'];
function checkItem(st, it) {
  need(String(it.label || '').trim(), 'Libellé du poste obligatoire.');
  if (!B.TCO_CATS.includes(it.cat)) err('Catégorie inconnue.');
  if (!['once', 'rec'].includes(it.kind)) err('Type : ponctuel ou récurrent.');
  if (!(it.amount >= 0) || isNaN(it.amount)) err('Montant annuel invalide.');
  if (it.kind === 'once') { if (!(it.year >= 2020 && it.year <= 2040)) err('Année du poste ponctuel invalide.'); }
  else if (!(it.from >= 2020 && it.to >= it.from && it.to <= 2040)) err('Période du poste récurrent invalide (de ≤ à).');
}
A['tco.item.add'] = (L, { sc, item = {} }) => {
  const s = Q.sc(L, sc) || err('Scénario introuvable.'); const st = L.tco;
  const it = { id: 'n' + st.seq, label: String(item.label || '').trim(), cat: item.cat || 'Autre', kind: item.kind || 'rec', amount: r2(parseNum(item.amount)), year: parseNum(item.year) || st.y0, from: parseNum(item.from) || st.y0, to: parseNum(item.to) || st.y0 + st.horizon - 1 };
  checkItem(st, it); st.seq++; s.items.push(it); st.state = 'Brouillon'; log(L, 'tco', `${s.name} : poste « ${it.label} » ajouté`); return it;
};
A['tco.item.set'] = (L, { sc, id, patch = {} }) => {
  const s = Q.sc(L, sc) || err('Scénario introuvable.'); const it = s.items.find(x => x.id === id) || err('Poste introuvable.');
  const n = clone(it); for (const k of TCO_FIELDS) if (patch[k] !== undefined) n[k] = ['amount', 'year', 'from', 'to'].includes(k) ? parseNum(patch[k]) : patch[k];
  if (n.kind === 'once' && n.year == null) n.year = L.tco.y0; if (n.kind === 'rec' && n.from == null) { n.from = L.tco.y0; n.to = L.tco.y0 + L.tco.horizon - 1; }
  n.amount = r2(n.amount); checkItem(L.tco, n); Object.assign(it, n); L.tco.state = 'Brouillon'; log(L, 'tco', `${s.name} : poste « ${it.label} » modifié`); return it;
};
A['tco.item.remove'] = (L, { sc, id }) => { const s = Q.sc(L, sc) || err('Scénario introuvable.'); const it = s.items.find(x => x.id === id) || err('Poste introuvable.'); s.items = s.items.filter(x => x !== it); L.tco.state = 'Brouillon'; log(L, 'tco', `${s.name} : poste « ${it.label} » retiré`); return it; };
A['tco.params'] = (L, { horizon, rate }) => {
  const st = L.tco; if (horizon !== undefined) { const h = parseNum(horizon); if (![3, 4, 5, 6, 7].includes(h)) err('Horizon de 3 à 7 ans.'); st.horizon = h; }
  if (rate !== undefined) { const r = parseNum(rate); if (!(r >= 0 && r <= 15)) err('Taux d\'actualisation entre 0 et 15 %.'); st.rate = r; }
  st.state = 'Brouillon'; return st;
};
A['tco.reco'] = (L, { reco, risks, note }) => {
  const st = L.tco; if (reco !== undefined) { if (reco && !Q.sc(L, reco)) err('Scénario recommandé inconnu.'); st.reco = reco; }
  if (risks !== undefined) st.risks = risks.filter(r => B.RISKS.includes(r)); if (note !== undefined) st.note = String(note); st.state = 'Brouillon'; return st;
};
A['tco.present'] = (L) => {
  const st = L.tco; need(st.reco, 'Choisis le scénario recommandé.'); if (st.risks.length < 2) err('Une recommandation honnête cite au moins deux risques et la façon de les traiter.');
  st.state = 'Présentée'; st.presented = { d: L.today, totals: st.scenarios.map(s => [s.id, B.tco(st, s).total]) };
  log(L, 'tco', `Étude TCO présentée au CODIR : recommandation ${Q.sc(L, st.reco).name}`); return st;
};

// ---------- renouvellements
A['renew.denounce'] = (L, { id, via }) => {
  const r = Q.renew(L, id) || err('Engagement introuvable.'); if (!r.tacit) err('Ce contrat ne se reconduit pas tacitement : il suffit de ne pas le renouveler.');
  if (r.status === 'Dénoncé') err('Déjà dénoncé.'); need(via, 'Choisis le mode d\'envoi.');
  const dl = B.renewDeadline(r); if (L.today > dl) err(`Délai de préavis dépassé (${DT.fr(dl)}) : le contrat est reconduit pour ${r.renewM} mois.`);
  r.status = 'Dénoncé'; r.denounced = { date: L.today, via, conform: /recommand/i.test(via) };
  log(L, 'renew', `${r.label} dénoncé par ${via} le ${DT.fr(L.today)}`, id); return r;
};
A['renew.m365'] = (L, { id, qty, term }) => {
  const r = Q.renew(L, id) || err('Abonnement introuvable.'); if (r.vendor !== 'MS' || r.kind !== 'Licence') err('Réservé aux abonnements Microsoft 365.');
  const q = parseNum(qty); if (!(q >= 1) || Math.round(q) !== q) err('Quantité invalide.'); if (r.sku === 'BP' && q > B.NCE.bpMax) err('Microsoft 365 Business Premium est limité à 300 utilisateurs.');
  if (!B.NCE.terms[term]) err('Durée d\'engagement inconnue.');
  const u = B.m365Usage[r.line]; if (u && q < u.active) err(`Quantité inférieure aux ${u.active} comptes actifs qui utilisent la licence.`);
  r.plan = { qty: q, term, at: r.end, unit: term === 'P1M' ? r2(r.unit * (1 + B.NCE.monthlyPremium)) : r.unit }; r.status = 'Renouvellement planifié';
  log(L, 'renew', `${r.label} : renouvellement planifié au ${DT.fr(DT.addDays(r.end, 1))}, ${q} licences, ${B.NCE.terms[term]}`, id); return r;
};
A['renew.m365.reduceNow'] = (L, { id }) => { const r = Q.renew(L, id) || err('Abonnement introuvable.'); const since = DT.diff(r.start, L.today) * 24; if (since > B.NCE.cancelHours) err(`Réduction impossible en cours d'engagement : la fenêtre d'annulation de 7 jours (168 h) après le ${DT.fr(r.start)} est passée. Planifie la nouvelle quantité pour le renouvellement du ${DT.fr(DT.addDays(r.end, 1))}.`); return r; };
A['renew.renew'] = (L, { id, months }) => {
  const r = Q.renew(L, id) || err('Engagement introuvable.'); if (r.kind === 'Fin de support') err('Un produit en fin de support ne se renouvelle pas : décide de sa migration.');
  if (r.status === 'Dénoncé') err('Engagement dénoncé.'); const m = parseNum(months); if (![12, 24, 36].includes(m)) err('Durée : 12, 24 ou 36 mois.');
  if (r.kind === 'Certificat') err('Pour un certificat, choisis un mode d\'émission (le CA/B Forum plafonne la durée de validité).');
  if (r.kind === 'Licence' && r.vendor === 'MS') err('Pour Microsoft 365, planifie la quantité et la durée d\'engagement NCE.');
  const start = DT.addDays(r.end, 1); r.plan = { months: m, start, end: DT.addDays(DT.addMonths(start, m), -1) }; r.status = r.kind === 'Nom de domaine' ? 'Renouvelé' : 'Renouvellement planifié';
  if (r.kind === 'Nom de domaine') r.end = r.plan.end;
  log(L, 'renew', `${r.label} : renouvellement de ${m} mois (${DT.fr(r.plan.start)} → ${DT.fr(r.plan.end)})`, id); return r;
};
A['renew.auto'] = (L, { id, on }) => { const r = Q.renew(L, id) || err('Engagement introuvable.'); if (r.kind !== 'Nom de domaine') err('Option réservée aux noms de domaine.'); r.auto = !!on; log(L, 'renew', `${r.label} : renouvellement automatique ${on ? 'activé' : 'désactivé'}`, id); return r; };
A['renew.cert'] = (L, { id, mode, days }) => {
  const r = Q.renew(L, id) || err('Certificat introuvable.'); if (r.kind !== 'Certificat') err('Ce n\'est pas un certificat.');
  const d = parseNum(days); const max = B.certMaxDays(L.today); if (!(d >= 1)) err('Durée de validité invalide.');
  if (d > max) err(`Refusé par l'autorité de certification : depuis le 15 mars 2026, un certificat TLS public ne peut pas dépasser ${max} jours (CA/B Forum, ballot SC-081).`);
  if (!['acme', 'manuel'].includes(mode)) err('Mode d\'émission : ACME automatisé ou manuel.');
  r.mode = mode; r.days = d; r.status = 'Renouvellement planifié'; r.plan = { mode, days: d, renewEvery: mode === 'acme' ? Math.floor(d * 2 / 3) : d };
  log(L, 'renew', `${r.label} : émission ${mode === 'acme' ? 'automatisée (ACME)' : 'manuelle'}, ${d} jours`, id); return r;
};
A['renew.decide'] = (L, { id, decision, note }) => { const r = Q.renew(L, id) || err('Engagement introuvable.'); if (r.kind !== 'Fin de support') err('Décision réservée aux fins de support.'); need(decision, 'Choisis une décision.'); r.decision = decision; r.dnote = note || ''; r.status = 'Décision prise'; log(L, 'renew', `${r.label} : ${decision}`, id); return r; };

// ---------- consultation
A['rfp.req'] = (L, { id, must }) => { const R = L.rfp; if (R.state !== 'Rédaction') err('Cahier des charges figé : la consultation est publiée.'); const q = R.reqs.find(x => x.id === id) || err('Exigence introuvable.'); q.must = !!must; return q; };
A['rfp.weight'] = (L, { id, w }) => { const R = L.rfp; if (R.state !== 'Rédaction') err('Critères figés : ils ont été communiqués aux candidats.'); const c = R.crit.find(x => x.id === id) || err('Critère introuvable.'); const v = parseNum(w); if (!(v >= 0 && v <= 100) || Math.round(v) !== v) err('Pondération : un entier entre 0 et 100.'); c.w = v; return c; };
A['rfp.publish'] = (L) => {
  const R = L.rfp; if (R.state !== 'Rédaction') err('Déjà publiée.'); const s = B.rfpWeightSum(R); if (s !== 100) err(`La somme des pondérations fait ${s} % au lieu de 100 %.`);
  if (!R.reqs.some(q => q.must)) err('Aucune exigence éliminatoire : impossible d\'écarter une offre inadaptée.');
  R.state = 'Analyse'; R.published = L.today; log(L, 'rfp', `Consultation ${R.id} publiée auprès de 4 opérateurs`); return R;
};
A['rfp.conform'] = (L, { id, ok, why }) => {
  const R = L.rfp; if (R.state === 'Rédaction') err('Publie d\'abord la consultation.'); if (R.awarded) err('Marché déjà attribué.');
  const o = Q.offer(L, id) || err('Offre introuvable.'); if (!ok) need(String(why || '').trim(), 'Motive l\'écartement : quelle exigence éliminatoire n\'est pas satisfaite ?');
  o.conform = !!ok; o.why = ok ? '' : String(why).trim(); R.analyzed = null; if (R.state === 'Négociation') R.state = 'Analyse';
  log(L, 'rfp', `${B.vname(o.vendor)} : offre ${ok ? 'conforme' : 'écartée (' + o.why + ')'}`, id); return o;
};
A['rfp.analyze'] = (L) => {
  const R = L.rfp; if (R.state === 'Rédaction') err('Publie d\'abord la consultation.'); const und = R.offers.filter(o => o.conform == null); if (und.length) err(`Statue d'abord sur la conformité de ${und.length} offre(s).`);
  if (!R.offers.some(o => o.conform)) err('Aucune offre conforme : la consultation est infructueuse.');
  const sc = B.rfpScores(R); R.analyzed = { d: L.today, rows: sc.rows }; if (R.state === 'Analyse') R.state = 'Négociation'; log(L, 'rfp', 'Grille d\'analyse calculée et validée'); return R.analyzed;
};
// réponses déterministes des candidats en négociation
const NEGO = {
  remise10: (o) => (o.vendor === 'NETA' ? { ok: false, t: 'Netalis refuse 10 % : « Notre prix est déjà serré. Nous pouvons consentir 5 % si l\'engagement de 36 mois est confirmé. »', counter: 0.05 } : { ok: false, t: `${B.vname(o.vendor)} refuse : « Notre offre est au plus juste. »` }),
  remise5: (o) => (['NETA', 'TELV'].includes(o.vendor) ? { ok: true, t: `${B.vname(o.vendor)} accepte une remise de 5 % sur la mensualité, contre l'engagement de 36 mois.`, apply: 0.05 } : { ok: false, t: `${B.vname(o.vendor)} refuse toute remise.` }),
  accept: (o, c) => (c ? { ok: true, t: `Contre-proposition acceptée : remise de ${num(c * 100)} % sur la mensualité.`, apply: c } : { ok: false, t: 'Aucune contre-proposition en cours avec ce candidat.' }),
  fas: (o) => (o.fas > 0 && !(o.final && o.final.fas === 0) ? { ok: true, t: `${B.vname(o.vendor)} offre les frais d'accès au service (${eur(o.fas)}).`, fas: true } : { ok: false, t: 'Les frais d\'accès sont déjà nuls.' }),
  gtr2: (o) => ({ ok: false, t: `${B.vname(o.vendor)} : « Une GTR de 2 h est possible, avec un supplément de 450 € HT par mois. » Demande hors budget, non retenue.` }),
};
B.NEGO_ASKS = [['remise10', 'Demander 10 % de remise'], ['remise5', 'Demander 5 % de remise'], ['accept', 'Accepter la contre-proposition'], ['fas', 'Demander la gratuité des frais d\'accès'], ['gtr2', 'Demander une GTR de 2 h au même prix']];
A['rfp.nego'] = (L, { id, ask }) => {
  const R = L.rfp; if (!R.analyzed) err('Analyse les offres avant de négocier : on négocie avec les mieux classés, pas avec tout le monde.'); if (R.awarded) err('Marché déjà attribué.');
  const o = Q.offer(L, id) || err('Offre introuvable.'); if (o.conform !== true) err('On ne négocie pas avec un candidat dont l\'offre est écartée.');
  const f = NEGO[ask] || err('Levier de négociation inconnu.'); const r = f(o, R.counter[id]);
  if (r.apply && !o.discounted) { o.final = o.final || { monthly: o.monthly, fas: o.fas }; o.final.monthly = r2(o.monthly * (1 - r.apply)); o.discounted = true; delete R.counter[id]; }
  else if (r.apply && o.discounted) r.t += ' (remise déjà obtenue, non cumulable)';
  if (r.fas) { o.final = o.final || { monthly: o.monthly, fas: o.fas }; o.final.fas = 0; }
  if (r.counter) R.counter[id] = r.counter;
  R.nego.push({ d: L.today, id, ask, ok: r.ok, t: r.t }); log(L, 'rfp', r.t, id); return r;
};
A['rfp.award'] = (L, { id }) => {
  const R = L.rfp; if (!R.analyzed) err('Analyse les offres avant d\'attribuer.'); if (R.awarded) err('Déjà attribué.'); const o = Q.offer(L, id) || err('Offre introuvable.');
  if (o.conform !== true) err('Impossible d\'attribuer à une offre écartée.'); o.final = o.final || { monthly: o.monthly, fas: o.fas };
  R.awarded = { id, d: L.today, monthly: o.final.monthly, fas: o.final.fas, total: r2(o.final.monthly * 36 + o.final.fas) }; R.state = 'Attribuée';
  log(L, 'rfp', `Consultation attribuée à ${B.vname(o.vendor)} : ${eur(o.final.monthly)} HT par mois sur 36 mois`, id); return R.awarded;
};
A['rfp.letters'] = (L) => { const R = L.rfp; if (!R.awarded) err('Attribue d\'abord le marché.'); let n = 0; for (const o of R.offers) if (o.id !== R.awarded.id && !o.letter) { o.letter = true; n++; } if (!n) err('Toutes les lettres ont déjà été envoyées.'); log(L, 'rfp', `${n} lettre(s) de réponse négative motivée(s) envoyée(s)`); return n; };

// ---------- contrat
A['ct.set'] = (L, { field, value }) => {
  const c = L.contract; if (c.state === 'Signé') err('Contrat signé : toute modification passe par un avenant.');
  const v = value;
  switch (field) {
    case 'renewM': { const n = parseNum(v); if (![0, 1, 12, 24, 36].includes(n)) err('Période de reconduction : 0 (pas de reconduction), 1, 12, 24 ou 36 mois.'); c.renewM = n; break; }
    case 'noticeM': { const n = parseNum(v); if (!(n >= 1 && n <= 12) || Math.round(n) !== n) err('Préavis : de 1 à 12 mois.'); c.noticeM = n; break; }
    case 'indexCap': { const n = v === '' || v == null ? null : parseNum(v); if (n != null && !(n > 0 && n <= 10)) err('Plafond d\'indexation entre 0 et 10 %.'); c.index.cap = n; break; }
    case 'indexType': if (!['Syntec', 'Aucune', 'Prix fixe'].includes(v)) err('Type d\'indexation inconnu.'); c.index.type = v; if (v !== 'Syntec') c.index.cap = null; break;
    case 'gtr': if (!['4h-ho', '4h-24x7', '8h-ho', 'J+1'].includes(v)) err('GTR inconnue.'); c.sla.gtr = v; break;
    case 'avail': { const n = parseNum(v); if (!(n >= 95 && n < 100)) err('Disponibilité entre 95 et 99,999 %.'); c.sla.avail = n; break; }
    case 'credits': { const arr = (v || []).map(([a, b]) => [parseNum(a), parseNum(b)]).filter(x => !isNaN(x[0]) && !isNaN(x[1])); if (arr.length && !B.creditsOk(arr)) err('Paliers incohérents : au moins deux paliers, seuils décroissants (ex. 99,9 puis 99,5 puis 99) et crédits croissants.'); c.sla.credits = arr; break; }
    case 'liabM': { const n = parseNum(v); if (!(n >= 1 && n <= 36)) err('Plafond : de 1 à 36 mois de redevance.'); c.liabM = n; break; }
    case 'rev': { const nr = Object.assign({}, c.rev, v); if (nr.on && !(nr.months >= 1)) err('Précise la durée de l\'assistance à la réversibilité.'); c.rev = nr; break; }
    case 'dpa': c.dpa = !!v; break;
    case 'exit': c.exit = !!v; break;
    case 'pay': { const n = parseNum(v); if (![30, 45, 60].includes(n)) err('Délai de paiement : 30, 45 (fin de mois) ou 60 jours.'); c.pay = n; break; }
    case 'monthly': { const n = parseNum(v); if (!(n > 0)) err('Mensualité invalide.'); c.monthly = r2(n); break; }
    case 'fas': { const n = parseNum(v); if (!(n >= 0)) err('Frais d\'accès invalides.'); c.fas = r2(n); break; }
    default: err('Clause inconnue.');
  }
  c.state = 'En négociation'; c.versions.push({ d: L.today, field }); if (c.versions.length > 60) c.versions.shift(); return c;
};
A['ct.alert'] = (L, { date }) => { const c = L.contract; if (!DT.ok(date)) err('Date d\'alerte invalide.'); if (date < L.today) err('Cette date est déjà passée.'); c.alert = date; log(L, 'ct', `Alerte de dénonciation programmée le ${DT.fr(date)}`); return c; };
A['ct.sign'] = (L) => {
  const c = L.contract; if (c.state === 'Signé') err('Déjà signé.'); const aw = L.rfp.awarded; if (aw && (c.monthly !== aw.monthly)) err(`La mensualité du contrat (${eur(c.monthly)}) ne reprend pas le prix négocié (${eur(aw.monthly)}).`);
  if (!c.alert) err('Programme d\'abord l\'alerte de dénonciation dans le calendrier : un contrat signé sans alerte finit reconduit par oubli.');
  if (c.alert > B.ctDeadline(c)) err(`L'alerte du ${DT.fr(c.alert)} tombe après la date limite de dénonciation (${DT.fr(B.ctDeadline(c))}).`);
  c.state = 'Signé'; c.signed = L.today; log(L, 'ct', `Contrat ${c.ref} signé (fin de la période ferme : ${DT.fr(B.ctEnd(c))})`); return c;
};

// ---------- niveaux de service
A['sla.classify'] = (L, { id, cls }) => { const e = Q.ev(L, id) || err('Événement introuvable.'); if (cls && !B.SLA_CLS[cls]) err('Classement inconnu.'); if (L.sla.claim) err('Réclamation déjà envoyée : le relevé est figé.'); e.cls = cls || ''; return e; };
A['sla.claim'] = (L, { amount, ref }) => {
  const S = L.sla; if (S.claim) err('Réclamation déjà envoyée.'); const c = B.slaCalc(S); if (c.unclassified) err(`Classe d'abord les ${c.unclassified} événement(s) du mois.`);
  const a = parseNum(amount); if (!(a >= 0)) err('Montant de crédit invalide.'); const dl = B.claimDeadline(S); if (L.today > dl) err(`Délai de réclamation dépassé (${DT.fr(dl)}) : le crédit est perdu.`);
  S.claim = { d: L.today, amount: r2(a), ref: ref || '', avail: c.avail, pct: c.pct }; log(L, 'sla', `Demande de crédit de service envoyée à Nuvalia pour ${DT.monthLabel(S.month)} : ${eur(a)} HT`); return S.claim;
};
A['sla.internal'] = (L, { target }) => { const n = parseNum(target); if (!(n >= 90 && n < 100)) err('Objectif interne entre 90 et 99,999 %.'); L.sla.internal = { target: n, d: L.today }; log(L, 'sla', `SLA interne de la billetterie fixé à ${num(n, 2)} %`); return L.sla.internal; };
B.OLA_TEAMS = ['Réseau et sécurité', 'Systèmes et virtualisation', 'Service Desk', 'Applications métier'];
A['sla.ola'] = (L, { name, team, delay, hours }) => {
  need(String(name || '').trim(), 'Nomme l\'accord.'); if (!B.OLA_TEAMS.includes(team)) err('Choisis l\'équipe interne engagée.'); const d = parseNum(delay); if (!(d > 0 && d <= 1440)) err('Délai en minutes invalide.'); if (!['24x7', 'HO'].includes(hours)) err('Plage horaire : 24×7 ou heures ouvrées.');
  const o = { id: 'OLA' + (L.sla.olas.length + 1), name: String(name).trim(), team, delay: d, hours }; L.sla.olas.push(o); log(L, 'sla', `OLA « ${o.name} » créé (${team}, ${d} min, ${hours === '24x7' ? '24×7' : 'heures ouvrées'})`); return o;
};
A['sla.ola.remove'] = (L, { id }) => { const o = L.sla.olas.find(x => x.id === id) || err('OLA introuvable.'); L.sla.olas = L.sla.olas.filter(x => x !== o); return o; };

// ---------- reprévision
A['var.event'] = (L, { id, line, nature, amount }) => {
  const e = Q.vev(L, id) || err('Information introuvable.'); if (L.var.note.state === 'Soumise') err('Note déjà soumise : la reprévision est figée.');
  need(line, 'Choisis la ligne budgétaire concernée (ou « Hors budget »).'); const a = parseNum(amount); if (isNaN(a)) err('Montant de l\'écart invalide (négatif pour une économie).');
  let nat = nature; if (line !== 'HB') { const l = Q.line(L, line) || err('Ligne inconnue.'); nat = l.nature; } else if (!['OPEX', 'CAPEX'].includes(nat)) err('Une dépense hors budget doit être qualifiée : OPEX ou CAPEX ?');
  e.done = { line, nature: nat, amount: r2(a) }; log(L, 'var', `Reprévision : ${e.t} → ${line === 'HB' ? 'hors budget ' + nat : line} ${a >= 0 ? '+' : ''}${eur(a)}`); return e;
};
A['var.event.undo'] = (L, { id }) => { const e = Q.vev(L, id) || err('Information introuvable.'); if (L.var.note.state === 'Soumise') err('Note déjà soumise.'); e.done = null; return e; };
A['var.comment'] = (L, { line, text }) => { if (L.var.note.state === 'Soumise') err('Note déjà soumise.'); L.var.comments[line] = String(text || ''); return L.var.comments; };
A['var.option'] = (L, { id, on }) => {
  const V = L.var; if (V.note.state === 'Soumise') err('Note déjà soumise.'); const o = B.VAR_OPTIONS.find(x => x[0] === id) || err('Option inconnue.');
  if (on) { if (V.chosen.includes(id)) return V; const g = o[9]; if (g) { const other = V.chosen.find(c => (B.VAR_OPTIONS.find(x => x[0] === c) || [])[9] === g); if (other) err(`Incompatible avec l'option ${other} déjà retenue (même achat d'hôtes).`); } V.chosen.push(id); }
  else V.chosen = V.chosen.filter(x => x !== id);
  log(L, 'var', `Option ${id} ${on ? 'retenue' : 'retirée'}`); return V;
};
A['var.note'] = (L, { patch = {} }) => { const n = L.var.note; if (n.state === 'Soumise') err('Note déjà soumise.'); if (patch.alts) n.alts = patch.alts.filter(a => B.ALT.some(x => x[0] === a)); if (patch.reco !== undefined) n.reco = patch.reco; if (patch.msg !== undefined) n.msg = patch.msg; if (patch.to) n.to = patch.to; return n; };
A['var.submit'] = (L) => {
  const V = L.var, n = V.note; if (n.state === 'Soumise') err('Déjà soumise.'); if (n.alts.length < 3) err('Présente les trois voies possibles (rallonge, report, plan d\'économies) : la direction arbitre entre des options, pas sur un fait accompli.');
  need(n.reco, 'Indique ta recommandation.'); need(n.msg, 'Choisis le message de synthèse.'); if (!n.to.includes('DAF')) err('La note de reprévision s\'adresse d\'abord à la DAF.');
  n.state = 'Soumise'; n.at = L.today; n.totals = B.varTotals(L); log(L, 'var', 'Note d\'arbitrage soumise à la direction'); return n;
};

// ---------- divers
A['clock.set'] = (L, { date }) => { if (!DT.ok(date)) err('Date invalide.'); if (date < L.today) err('Le temps ne recule pas.'); L.today = date; log(L, 'clock', `Date simulée : ${DT.fr(date)}`); return L; };
A['seen'] = (L, { k }) => { L.seen[k] = true; return L.seen; };

// ===================================================================== alertes du tableau de bord
B.alerts = function (L) {
  const out = [];
  if (L.budget.state === 'Brouillon') { const e = B.budgetChecks(L).filter(c => c.sev === 'err').length; out.push({ lvl: e ? 'warn' : 'info', t: `Budget 2027 en brouillon${e ? ` : ${e} anomalie(s) bloquante(s)` : ''}. Comité budgétaire le vendredi 18 décembre.`, go: 'budget' }); }
  for (const r of L.renew) { const i = B.renewInfo(L, r); if (i.lvl === 'ko' || i.lvl === 'warn') out.push({ lvl: i.lvl === 'ko' ? 'ko' : 'warn', t: `${r.label} : ${i.t}`, go: 'renew/' + r.id }); }
  if (L.tco.state !== 'Présentée') out.push({ lvl: 'info', t: 'Étude TCO virtualisation à présenter avant l\'échéance VMware du 28 février.', go: 'tco' });
  if (L.sla.claim == null) { const dl = B.claimDeadline(L.sla); const d = DT.diff(L.today, dl); if (d >= 0) out.push({ lvl: d <= 7 ? 'ko' : 'warn', t: `Réclamation SLA Nuvalia (${DT.monthLabel(L.sla.month)}) possible jusqu'au ${DT.fr(dl)}.`, go: 'sla' }); }
  return out;
};
B.search = function (L, q) {
  const n = norm(q); if (n.length < 2) return []; const out = [];
  L.budget.lines.forEach(l => { if (norm(l.id + ' ' + l.label).includes(n)) out.push(['Budget', l.id + ' · ' + l.label, 'budget/' + l.id]); });
  L.assets.list.forEach(a => { if (norm(a.id + ' ' + a.label).includes(n)) out.push(['Immobilisation', a.id + ' · ' + a.label, 'assets/' + a.id]); });
  L.renew.forEach(r => { if (norm(r.label + ' ' + B.vname(r.vendor)).includes(n)) out.push(['Renouvellement', r.label, 'renew/' + r.id]); });
  L.rfp.offers.forEach(o => { if (norm(B.vname(o.vendor)).includes(n)) out.push(['Consultation', B.vname(o.vendor) + ' · offre ' + o.id, 'rfp/offers']); });
  Object.entries(B.VENDORS).forEach(([k, v]) => { if (norm(v.name + ' ' + v.role).includes(n)) out.push(['Fournisseur', v.name + ' · ' + v.role, 'vendors/' + k]); });
  return out.slice(0, 14);
};
// engagements par fournisseur (vue Fournisseurs)
B.vendorSpend = function (L) {
  const m = {}; for (const l of L.budget.lines) { m[l.vendor] = m[l.vendor] || { budget: 0, lines: [], renew: [] }; m[l.vendor].budget = r2(m[l.vendor].budget + B.lineHT(l)); m[l.vendor].lines.push(l.id); }
  for (const r of L.renew) { m[r.vendor] = m[r.vendor] || { budget: 0, lines: [], renew: [] }; m[r.vendor].renew.push(r.id); }
  const total = sum(Object.values(m).map(x => x.budget)); Object.values(m).forEach(x => { x.share = total ? x.budget / total : 0; });
  return m;
};

// ===================================================================== API passée aux objectifs
B.api = { B, q: Q, DT, near };
if (typeof module !== 'undefined') module.exports = B;
})(typeof window !== 'undefined' ? window : globalThis);
