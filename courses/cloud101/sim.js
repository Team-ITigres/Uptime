/* Uptime · Cloud 101 — modèle FinOps pur (sans DOM) : patrimoine cloud d'Aurora sur cinq comptes, moteur de facturation
   (à la demande, réservations, savings plans, spot, transferts sortants, journaux), recommandations, budgets, tags,
   gouvernance de landing zone, TCO. Le terminal `cloud` et la console web mutent le même état L.d via act(). */
(function (G) {
'use strict';
const CL = G.CL = {};
const clone = o => JSON.parse(JSON.stringify(o));
const hs = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hex8 = s => hs(s).toString(16).padStart(8, '0');
const r2 = n => Math.round(n * 100) / 100;
const NB = ' ', NS = ' ';
const grp = s => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
const num = (n, dec = 0) => { const v = Math.abs(n).toFixed(dec).split('.'); return (n < 0 && +v.join('.') !== 0 ? '-' : '') + grp(v[0]) + (v[1] ? ',' + v[1] : ''); };
const eur = (n, dec = 2) => num(n || 0, dec) + NS + '€';
const pct = (x, dec = 0) => num(x * 100, dec) + NS + '%';
CL.util = { clone, hs, rng, hex8, r2, num, eur, pct, NB, NS };

class CLErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }
CL.Err = CLErr;

// ===================================================================== catalogues
const HPM = 730;               // heures facturables par mois
const EGR = 0.085;             // €/Go sortant vers Internet (palier 1)
const SPOT_F = 0.3;            // tarif Spot ≈ 70 % de moins que le tarif à la demande
const TYPES = {
  'gp.medium': { vcpu: 1, mem: 4, p: 0.0536, fam: 'gp' }, 'gp.large': { vcpu: 2, mem: 8, p: 0.1072, fam: 'gp' }, 'gp.xlarge': { vcpu: 4, mem: 16, p: 0.2144, fam: 'gp' },
  'gp.2xlarge': { vcpu: 8, mem: 32, p: 0.4288, fam: 'gp' }, 'gp.4xlarge': { vcpu: 16, mem: 64, p: 0.8576, fam: 'gp' },
  'cpu.large': { vcpu: 2, mem: 4, p: 0.0912, fam: 'cpu' }, 'cpu.xlarge': { vcpu: 4, mem: 8, p: 0.1824, fam: 'cpu' }, 'cpu.2xlarge': { vcpu: 8, mem: 16, p: 0.3648, fam: 'cpu' },
  'mem.large': { vcpu: 2, mem: 16, p: 0.1456, fam: 'mem' }, 'mem.xlarge': { vcpu: 4, mem: 32, p: 0.2912, fam: 'mem' }, 'mem.2xlarge': { vcpu: 8, mem: 64, p: 0.5824, fam: 'mem' },
};
const FAMS = { gp: ['gp.medium', 'gp.large', 'gp.xlarge', 'gp.2xlarge', 'gp.4xlarge'], cpu: ['cpu.large', 'cpu.xlarge', 'cpu.2xlarge'], mem: ['mem.large', 'mem.xlarge', 'mem.2xlarge'] };
const FAMNAME = { gp: 'Usage général (1 vCPU pour 4 Go)', cpu: 'Optimisée calcul (1 vCPU pour 2 Go)', mem: 'Optimisée mémoire (1 vCPU pour 8 Go)' };
const DBT = { 'db.m.large': 0.19, 'db.m.xlarge': 0.38, 'db.m.2xlarge': 0.76 };
const REG = {
  'eu-west-3': { name: 'Paris', idx: 1, eu: true, sov: false, lat: 'référence', note: 'Région principale d\'Aurora : trois zones de disponibilité, proche du siège et du stade.' },
  'eu-west-1': { name: 'Irlande', idx: 0.92, eu: true, sov: false, lat: '≈ 18 ms depuis Paris', note: 'Moins chère que Paris, utile pour la reprise après sinistre (hors de France).' },
  'eu-central-1': { name: 'Francfort', idx: 0.96, eu: true, sov: false, lat: '≈ 12 ms depuis Paris', note: 'Large catalogue de services, deuxième place européenne.' },
  'us-east-1': { name: 'Virginie du Nord', idx: 0.82, eu: false, sov: false, lat: '≈ 85 ms depuis Paris', note: 'La moins chère, mais hors Union européenne : transferts de données personnelles encadrés (clauses, cadre de protection des données UE–États-Unis).' },
  'fr-sov-1': { name: 'Région souveraine (SecNumCloud)', idx: 1.18, eu: true, sov: true, lat: '≈ 3 ms depuis Paris', note: 'Offre « cloud de confiance » qualifiée SecNumCloud : hébergeur sous droit européen, hors portée des lois extraterritoriales. Catalogue plus restreint, prix plus élevé.' },
};
const SVC = ['Calcul', 'Stockage bloc', 'Stockage objet', 'Base de données', 'Réseau', 'Journalisation', 'Engagements', 'Support'];
const ENVS = ['prod', 'dev', 'test', 'sandbox', 'mgmt', 'security'];
const STD_TAGS = ['env', 'owner', 'service', 'cost-center'];
const CCS = { boutique: 'CC-100', billetterie: 'CC-200', 'si-interne': 'CC-300', data: 'CC-400', rd: 'CC-900' };
const CCNAME = { 'CC-100': 'Boutique et site vitrine', 'CC-200': 'Billetterie du stade', 'CC-300': 'Système d\'information interne', 'CC-400': 'Données et décisionnel', 'CC-900': 'R&D et bac à sable' };
const OWNERS = { boutique: 'sofiane.benali', billetterie: 'lea.martin', 'si-interne': 'quentin.magnan', data: 'hugo.petit', rd: 'thomas.roux' };
const TAGVAL = {
  env: v => ENVS.includes(v), 'cost-center': v => /^CC-\d{3}$/.test(v),
  owner: v => /^[a-z]+\.[a-z]+$/.test(v) || /^team-[a-z]+$/.test(v), service: v => /^[a-z][a-z0-9-]{1,30}$/.test(v),
};
const LOG_DAYS = [1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1096, 1827, 2192, 2557, 2922, 3288, 3653, 0];
const COMMIT = {
  ri: { 1: { none: 0.34, partial: 0.37, all: 0.39 }, 3: { none: 0.53, partial: 0.57, all: 0.6 } },
  sp: { 1: { none: 0.28, partial: 0.31, all: 0.33 }, 3: { none: 0.48, partial: 0.52, all: 0.55 } },
};
const PAYNAME = { none: 'Sans avance', partial: 'Avance partielle', all: 'Tout à l\'avance' };
const DATACLASS = { public: 'Public', interne: 'Interne', personnel: 'Données personnelles (RGPD)', sensible: 'Sensible (RH, paie, contrats)' };
const EXIT = [
  ['formats', 'Données exportables en formats ouverts', 'Objets, bases et journaux peuvent être exportés dans des formats documentés (Parquet, CSV, dump SQL standard) sans outil propriétaire.'],
  ['backup', 'Copie des sauvegardes hors du fournisseur', 'Une copie chiffrée des sauvegardes critiques est détenue ailleurs (autre cloud, site Aurora) : règle 3-2-1 appliquée à la dépendance fournisseur.'],
  ['iac', 'Infrastructure décrite en code portable', 'Modules Terraform/OpenTofu versionnés ; les services propriétaires sont isolés et listés.'],
  ['contract', 'Clause de sortie contractuelle', 'Délai de préavis, assistance au transfert, durée de conservation après résiliation : écrits noir sur blanc (Data Act européen : changement de fournisseur facilité depuis septembre 2025).'],
  ['egress', 'Frais de sortie négociés ou supprimés', 'Les frais de transfert sortant pour migrer sont plafonnés ou offerts (le Data Act les supprime progressivement d\'ici janvier 2027).'],
  ['test', 'Exercice de restauration hors fournisseur réalisé', 'Une restauration réelle à partir de la copie externe a été jouée et chronométrée au moins une fois dans l\'année.'],
];
const GLOSS = {
  OnDemand: 'Tarif à la demande : facturation à l\'heure, sans engagement, le plus cher.',
  RI: 'Réservation : engagement 1 ou 3 ans sur un type d\'instance précis, jusqu\'à ≈ 60 % de remise.',
  SP: 'Savings Plan (plan d\'économies) : engagement en €/h, appliqué à tout calcul éligible, remise un peu moindre mais plus souple.',
  Spot: 'Capacité excédentaire du fournisseur, ≈ 70 % moins chère, interruptible avec un préavis court : pour du travail sans état.',
  egress: 'Egress : trafic sortant du cloud vers Internet ou une autre région, facturé au Go ; l\'entrant est gratuit.',
};
Object.assign(CL, { HPM, EGR, SPOT_F, TYPES, FAMS, FAMNAME, DBT, REG, SVC, ENVS, STD_TAGS, CCS, CCNAME, OWNERS, TAGVAL, LOG_DAYS, COMMIT, PAYNAME, DATACLASS, EXIT, GLOSS, fmt: { num, eur, pct } });

const ACCOUNTS = [
  { id: 'acc-mgmt', name: 'aurora-management', ou: 'Racine', env: 'mgmt', owner: 'karim.haddad', desc: 'Compte de gestion : facturation consolidée, organisation, aucune charge applicative.' },
  { id: 'acc-prod', name: 'aurora-prod', ou: 'Workloads/Prod', env: 'prod', owner: 'sofiane.benali', desc: 'Site vitrine, boutique en ligne, API internes.' },
  { id: 'acc-tick', name: 'aurora-billetterie', ou: 'Workloads/Prod', env: 'prod', owner: 'lea.martin', desc: 'Billetterie du stade : pics à l\'ouverture des ventes.' },
  { id: 'acc-data', name: 'aurora-data', ou: 'Workloads/Prod', env: 'prod', owner: 'hugo.petit', desc: 'Entrepôt de données, sauvegardes, archives.' },
  { id: 'acc-dev', name: 'aurora-dev', ou: 'Workloads/Non-prod', env: 'dev', owner: 'quentin.magnan', desc: 'Développement et recette.' },
  { id: 'acc-sbx', name: 'aurora-sandbox', ou: 'Workloads/Sandbox', env: 'sandbox', owner: 'thomas.roux', desc: 'Essais libres de l\'équipe, sans garantie.' },
];
CL.ACCOUNTS = ACCOUNTS;

// ===================================================================== construction du patrimoine
function newState() {
  return {
    now: '2026-11-20', day: 20, dim: 30, month: 'novembre 2026', seq: 1,
    accounts: clone(ACCOUNTS), res: [], budgets: [], commits: [], views: [], dismissed: [], report: null,
    tagPolicy: { required: [], mode: 'audit' },
    gov: { regions: Object.keys(REG), denyPublic: false, mfa: false, iac: false, sbxTtl: 0, auditMin: false },
    alloc: { key: 'cost-center', mode: 'showback', shared: 'proportional' },
    kpi: { tickets: 412000, orders: 9800 },
    tco: { base: 24, peak: 96, peakMonths: 3, years: 5, capex: 11000, perServer: 12, serverOpex: 2800, licencePct: 0.12, fte: 1, fteCost: 85000, egressGb: 8000, cloudFte: 0.4, cover: 0, decision: null },
    exit: {}, hist: [],
  };
}

function mk(d, o) {
  const pre = { vm: 'i-', disk: 'vol-', snap: 'snap-', bucket: 'bkt-', db: 'db-', lb: 'lb-', ip: 'eip-', nat: 'nat-', logs: 'lg-' }[o.type];
  const r = Object.assign({ region: 'eu-west-3', tags: {}, state: 'running', dataClass: 'interne' }, o);
  r.id = r.id || pre + hex8(o.type + o.name + d.seq++);
  d.res.push(r); return r;
}

function build(L) {
  const d = L.d = newState(); const R = rng(20261120); const rr = (a, b) => a + R() * (b - a); const ri = (a, b) => Math.round(rr(a, b));
  const T = (service, extra) => Object.assign({ env: 'prod', owner: OWNERS[service], service, 'cost-center': CCS[service] }, extra || {});
  const vm = (name, size, acct, tags, m) => {
    const t = TYPES[size]; const v = mk(d, Object.assign({ type: 'vm', name, size, acct, tags, pricing: 'od', sched: null, stateful: false, spiky: false, cpuAvg: 20, cpuP95: 40, memP95: 40, egress: 0 }, m));
    mk(d, { type: 'disk', name: 'root-' + name, acct, tags: clone(tags), gb: t.vcpu > 4 ? 200 : 100, kind: 'ssd', attach: v.id, root: true, state: 'in-use' });
    return v;
  };
  // site vitrine et boutique (prod)
  for (let i = 1; i <= 4; i++) vm('web-0' + i, 'gp.xlarge', 'acc-prod', T('boutique'), { cpuAvg: ri(26, 34), cpuP95: ri(44, 54), memP95: ri(32, 38), egress: ri(900, 1300) });
  for (let i = 1; i <= 3; i++) vm('api-0' + i, 'gp.2xlarge', 'acc-prod', T('boutique'), { cpuAvg: ri(9, 14), cpuP95: ri(20, 26), memP95: ri(22, 28), egress: ri(120, 200) });
  for (let i = 1; i <= 2; i++) vm('etl-0' + i, 'gp.4xlarge', 'acc-data', T('data', { workload: 'batch' }), { cpuAvg: 9, cpuP95: 86, memP95: 40, stateful: false, egress: 40 });
  vm('dwh-01', 'mem.2xlarge', 'acc-data', T('data'), { cpuAvg: 7, cpuP95: 16, memP95: 83, stateful: true, egress: 60 });
  for (let i = 1; i <= 2; i++) vm('ad-0' + i, 'gp.large', 'acc-prod', T('si-interne'), { cpuAvg: 6, cpuP95: 18, memP95: 34, stateful: true });
  // billetterie (pics)
  for (let i = 1; i <= 8; i++) vm('tick-web-0' + i, 'gp.2xlarge', 'acc-tick', T('billetterie'), { cpuAvg: ri(28, 36), cpuP95: ri(66, 78), memP95: ri(38, 46), spiky: i > 4, duty: i > 4 ? 0.45 : 1, egress: ri(650, 850) });
  for (let i = 1; i <= 4; i++) vm('tick-worker-0' + i, 'cpu.xlarge', 'acc-tick', T('billetterie', { workload: 'batch' }), { cpuAvg: ri(35, 45), cpuP95: ri(70, 80), memP95: ri(40, 50), egress: 20 });
  // dev et recette
  for (let i = 1; i <= 8; i++) vm('dev-app-0' + i, 'gp.xlarge', 'acc-dev', T('boutique', { env: 'dev' }), { cpuAvg: ri(2, 5), cpuP95: ri(10, 16), memP95: ri(14, 22) });
  for (let i = 1; i <= 2; i++) vm('qa-0' + i, 'gp.large', 'acc-dev', T('billetterie', { env: 'test' }), { cpuAvg: 3, cpuP95: 12, memP95: 20 });
  // bac à sable : machines oubliées
  const sbx = [['sbx-poc-ia', 'gp.2xlarge', 'running', 1, 2], ['sbx-demo-thomas', 'gp.xlarge', 'running', 2, 3], ['sbx-test-vpn', 'gp.large', 'stopped', 0, 0], ['sbx-bench', 'cpu.2xlarge', 'running', 1, 1], ['sbx-old-wiki', 'gp.large', 'stopped', 0, 0], ['sbx-gpu-essai', 'gp.4xlarge', 'running', 1, 1]];
  sbx.forEach(([n, s, st, a, p]) => { const v = vm(n, s, 'acc-sbx', {}, { state: st, cpuAvg: a, cpuP95: p, memP95: 6 }); if (n === 'sbx-gpu-essai') v.region = 'us-east-1'; });
  d.res.filter(x => x.type === 'vm' && x.state === 'stopped').forEach(v => { const dk = d.res.find(x => x.attach === v.id); if (dk) dk.state = 'in-use'; });
  // volumes orphelins
  for (let i = 1; i <= 9; i++) mk(d, { type: 'disk', name: 'vol-orphelin-' + i, acct: i < 5 ? 'acc-sbx' : 'acc-dev', gb: [250, 500, 100, 1000, 300, 150, 80, 400, 200][i - 1], kind: i % 3 ? 'ssd' : 'hdd', attach: null, state: 'available', tags: i % 2 ? {} : { env: 'dev' } });
  // instantanés
  for (let i = 1; i <= 24; i++) { const acct = ['acc-prod', 'acc-tick', 'acc-data', 'acc-dev'][i % 4]; mk(d, { type: 'snap', name: 'snap-nightly-' + String(i).padStart(2, '0'), acct, gb: [120, 300, 80, 500, 200, 150][i % 6], ageDays: 12 * i + (i % 5), tags: i % 3 ? T(['boutique', 'billetterie', 'data', 'si-interne'][i % 4]) : {}, state: 'completed' }); }
  // stockage objet
  const bk = (name, acct, gb, cold, tags, m) => mk(d, Object.assign({ type: 'bucket', name, acct, gb, coldPct: cold, tier: 'std', egress: 0, cdn: false, pub: false, tags, state: 'active' }, m));
  bk('aurora-media', 'acc-prod', 2400, 0.55, T('boutique'), { egress: 14000, pub: true, dataClass: 'public' });
  bk('aurora-sauvegardes', 'acc-data', 18000, 0.82, T('data'), { dataClass: 'interne' });
  bk('aurora-exports-billetterie', 'acc-tick', 900, 0.6, T('billetterie'), { dataClass: 'personnel', region: 'us-east-1' });
  bk('aurora-rh-paie', 'acc-data', 120, 0.3, T('si-interne'), { dataClass: 'sensible' });
  bk('aurora-dev-artefacts', 'acc-dev', 650, 0.7, { env: 'dev' }, { pub: true, dataClass: 'interne' });
  bk('aurora-logs-archive', 'acc-data', 3200, 0.9, T('data'), {});
  // bases de données
  const db = (name, size, acct, gb, multi, tags, m) => mk(d, Object.assign({ type: 'db', name, size, acct, gb, multiAz: multi, cpuP95: 50, tags, dataClass: 'personnel', sched: null }, m));
  db('db-boutique', 'db.m.xlarge', 'acc-prod', 500, true, T('boutique'), { cpuP95: 46 });
  db('db-billetterie', 'db.m.2xlarge', 'acc-tick', 1200, true, T('billetterie'), { cpuP95: 58 });
  db('db-dwh', 'db.m.xlarge', 'acc-data', 2000, false, T('data'), { dataClass: 'interne', cpuP95: 30 });
  db('db-dev', 'db.m.large', 'acc-dev', 200, false, { env: 'dev', service: 'boutique' }, { dataClass: 'interne', cpuP95: 6 });
  // réseau
  [['lb-boutique', 'acc-prod', 'boutique', 1100, 3], ['lb-billetterie', 'acc-tick', 'billetterie', 3200, 12], ['lb-dev', 'acc-dev', 'boutique', 30, 1]].forEach(([n, a, s, e, lcu]) => mk(d, { type: 'lb', name: n, acct: a, egress: e, lcu, tags: n === 'lb-dev' ? {} : T(s), state: 'active' }));
  [['nat-prod', 'acc-prod', 'si-interne', 3000], ['nat-billetterie', 'acc-tick', 'billetterie', 6000], ['nat-dev', 'acc-dev', 'si-interne', 800]].forEach(([n, a, s, g]) => mk(d, { type: 'nat', name: n, acct: a, gb: g, tags: n === 'nat-dev' ? { env: 'dev' } : T(s), state: 'active' }));
  for (let i = 1; i <= 8; i++) mk(d, { type: 'ip', name: 'eip-libre-' + i, acct: ['acc-sbx', 'acc-dev', 'acc-sbx', 'acc-prod'][i % 4], attach: null, tags: i % 2 ? {} : { env: 'sandbox' }, state: 'available' });
  // journaux
  const lg = (name, acct, ing, ret, verb, tags) => mk(d, { type: 'logs', name, acct, ingest: ing, retention: ret, verbose: verb, tags, state: 'active', dataClass: 'interne' });
  lg('/aurora/boutique/app', 'acc-prod', 900, 365, false, T('boutique'));
  lg('/aurora/billetterie/app', 'acc-tick', 1400, 180, true, T('billetterie'));
  lg('/aurora/dev/app', 'acc-dev', 600, 400, true, { env: 'dev' });
  lg('/aurora/audit/trail', 'acc-mgmt', 60, 90, false, T('si-interne', { env: 'mgmt' }));
  // dégradation du balisage (réaliste : cases, fautes, oublis)
  const v = n => d.res.find(x => x.name === n);
  ['web-03', 'web-04', 'api-02'].forEach(n => { const t = v(n).tags; delete t['cost-center']; });
  ['etl-02', 'dwh-01'].forEach(n => { const t = v(n).tags; t.Env = t.env; delete t.env; });
  [v('tick-web-07'), v('tick-web-08')].forEach(x => { x.tags['cost-center'] = 'CC200'; });
  v('tick-worker-02').tags.env = 'production'; v('ad-02').tags.owner = 'Quentin';
  d.res.filter(x => x.acct === 'acc-dev' && x.type === 'vm' && /dev-app-0[3-8]/.test(x.name)).forEach(x => { delete x.tags.owner; });
  d.res.filter(x => x.acct === 'acc-sbx' && x.type === 'vm').forEach(x => { x.tags = x.name === 'sbx-poc-ia' ? { owner: 'thomas.roux' } : {}; });
  d.res.filter(x => x.root).forEach(x => { x.tags = clone(d.res.find(y => y.id === x.attach).tags); });
  // historique des cinq derniers mois (figé à la création)
  const base = costsOf(d); const f = [0.74, 0.8, 0.88, 0.93, 0.97], mo = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10']; const hr = rng(77);
  d.hist = mo.map((m, i) => { const by = {}; for (const s of SVC) by[s] = r2((base.bySvc[s] || 0) * (f[i] + (hr() - 0.5) * 0.06) * (s === 'Engagements' ? 0 : 1)); return { m, total: r2(Object.values(by).reduce((a, b) => a + b, 0)), by }; });
  return d;
}

// ===================================================================== facturation
const vmHours = r => r.state !== 'running' ? 0 : r.sched === 'office' ? 220 : Math.round(HPM * (r.duty || 1));
const egRate = r => r.cdn ? 0.04 : EGR;
function resLines(d, r) {
  const idx = (REG[r.region] || REG['eu-west-3']).idx; const o = [];
  const add = (svc, usage, qty, unit, rate, x) => o.push(Object.assign({ res: r.id, name: r.name, acct: r.acct, region: r.region, svc, usage, qty, unit, rate, amount: qty * rate }, x));
  if (r.type === 'vm') { const t = TYPES[r.size]; const sp = r.pricing === 'spot'; add('Calcul', `Heures-instance ${r.size}${sp ? ' (Spot)' : ''}${r.sched === 'office' ? ' (planifiée)' : ''}`, vmHours(r), 'h', t.p * idx * (sp ? SPOT_F : 1), { od: !sp && r.state === 'running', type: r.size }); if (r.egress && r.state === 'running') add('Réseau', 'Transfert sortant vers Internet', r.egress, 'Go', EGR * idx); }
  else if (r.type === 'disk') add('Stockage bloc', `Volume ${r.kind === 'ssd' ? 'SSD' : 'HDD'}${r.attach ? '' : ' (non attaché)'}`, r.gb, 'Go-mois', (r.kind === 'ssd' ? 0.092 : 0.045) * idx);
  else if (r.type === 'snap') add('Stockage bloc', 'Instantané de volume', r.gb, 'Go-mois', 0.05 * idx);
  else if (r.type === 'bucket') {
    const cold = r.tier === 'std' ? 0 : r.coldPct; const rate = r.tier === 'archive' ? 0.004 : 0.0125; const hot = r.gb * (1 - cold);
    add('Stockage objet', 'Classe standard', hot, 'Go-mois', 0.023 * idx);
    if (cold) add('Stockage objet', r.tier === 'archive' ? 'Classe archive' : 'Classe accès peu fréquent', r.gb * cold, 'Go-mois', rate * idx);
    if (r.egress) add('Réseau', r.cdn ? 'Transfert sortant via CDN' : 'Transfert sortant vers Internet', r.egress, 'Go', egRate(r) * idx);
  } else if (r.type === 'db') {
    const m = r.multiAz ? 2 : 1; add('Base de données', `Instance ${r.size}${r.multiAz ? ' Multi-AZ' : ''}${r.sched === 'office' ? ' (planifiée)' : ''}`, (r.sched === 'office' ? 220 : HPM) * m, 'h', DBT[r.size] * idx); add('Base de données', 'Stockage provisionné', r.gb * m, 'Go-mois', 0.115 * idx);
  } else if (r.type === 'lb') { add('Réseau', 'Heures d\'équilibreur de charge', HPM, 'h', 0.0225 * idx); add('Réseau', 'Unités de capacité (LCU)', HPM * r.lcu, 'LCU-h', 0.008 * idx); if (r.egress) add('Réseau', 'Transfert sortant vers Internet', r.egress, 'Go', EGR * idx); }
  else if (r.type === 'ip') add('Réseau', `Adresse IPv4 publique${r.attach ? '' : ' (inutilisée)'}`, HPM, 'h', 0.005 * idx);
  else if (r.type === 'nat') { add('Réseau', 'Passerelle NAT (heures)', HPM, 'h', 0.045 * idx); add('Réseau', 'Données traitées par la NAT', r.gb, 'Go', 0.045 * idx); }
  else if (r.type === 'logs') { add('Journalisation', 'Ingestion de journaux', r.ingest, 'Go', 0.55 * idx); const st = r.retention ? r.ingest * r.retention / 30 : r.ingest * 120; add('Journalisation', `Stockage de journaux (${r.retention ? r.retention + ' j' : 'conservation illimitée'})`, st, 'Go-mois', 0.03 * idx); }
  return o;
}
function costsOf(d) {
  const lines = []; for (const r of d.res) { const ls = resLines(d, r); const tg = r.tags; for (const l of ls) { l.tags = tg; l.type = l.type || r.type; l.rt = r.type; lines.push(l); } }
  const stat = { ri: [], sp: [], saved: 0, riCost: 0, spCost: 0, eligible: 0, covered: 0 };
  stat.eligible = lines.filter(l => l.od).reduce((a, l) => a + l.amount, 0);
  const take = c => lines.filter(l => l.od && !l.cov && (c.kind === 'sp' || (l.type === c.type && l.region === c.region)));
  for (const c of d.commits) {
    const disc = COMMIT[c.kind][c.term][c.pay];
    if (c.kind === 'ri') {
      const t = TYPES[c.type]; const idx = REG[c.region].idx; let left = c.count; const ls = take(c); let used = 0, odCov = 0;
      for (const l of ls) { if (left < 1) break; odCov += l.amount; l.amount = 0; l.cov = 'ri'; left--; used++; }
      const cost = c.count * t.p * idx * HPM * (1 - disc); stat.riCost += cost; stat.saved += odCov - cost; stat.covered += odCov;
      lines.push({ res: c.id, name: `Réservation ${c.type} ×${c.count}`, acct: 'acc-mgmt', region: c.region, svc: 'Engagements', usage: `Réservation ${c.term} an${c.term > 1 ? 's' : ''} ${PAYNAME[c.pay].toLowerCase()} — ${c.type}`, qty: c.count, unit: 'instances', rate: cost / c.count, amount: cost, tags: {}, rt: 'commit' });
      stat.ri.push({ id: c.id, count: c.count, used, util: c.count ? used / c.count : 1 });
    } else {
      const ls = take(c); const E = ls.reduce((a, l) => a + l.amount, 0); const tot = c.hourly * HPM; const disc2 = E * (1 - disc); const cov = Math.min(tot, disc2); const frac = disc2 > 0 ? cov / disc2 : 0;
      for (const l of ls) { l.amount *= 1 - frac; if (frac > 0) l.cov = l.cov || 'sp'; }
      stat.spCost += tot; stat.saved += E * frac - tot; stat.covered += E * frac;
      lines.push({ res: c.id, name: `Savings Plan ${num(c.hourly, 2)} €/h`, acct: 'acc-mgmt', region: 'global', svc: 'Engagements', usage: `Savings Plan ${c.term} an${c.term > 1 ? 's' : ''} ${PAYNAME[c.pay].toLowerCase()} — ${num(c.hourly, 2)} €/h`, qty: HPM, unit: 'h', rate: c.hourly, amount: tot, tags: {}, rt: 'commit' });
      stat.sp.push({ id: c.id, commit: tot, covered: disc2 > 0 ? cov : 0, util: tot ? Math.min(1, cov / tot) : 1 });
    }
  }
  const sub = lines.reduce((a, l) => a + l.amount, 0);
  lines.push({ res: 'support', name: 'Support Entreprise', acct: 'acc-mgmt', region: 'global', svc: 'Support', usage: 'Support Entreprise (3 % de la facture)', qty: sub, unit: '€', rate: 0.03, amount: sub * 0.03, tags: {}, rt: 'support' });
  const bySvc = {}; let total = 0; for (const l of lines) { bySvc[l.svc] = (bySvc[l.svc] || 0) + l.amount; total += l.amount; }
  stat.coverage = stat.eligible ? stat.covered / stat.eligible : 0;
  return { lines, total, bySvc, stat };
}
CL.costsOf = costsOf;
function costs(L) { if (L._cc && L._cc.rev === L.rev) return L._cc.v; const v = costsOf(L.d); L._cc = { rev: L.rev, v }; return v; }
CL.costs = costs;

// poids journaliers : 16 motifs déterministes, normalisés (moyenne 1 sur 30 jours)
const PAT = Array.from({ length: 16 }, (_, k) => { const R = rng(900 + k); const w = Array.from({ length: 31 }, (_, i) => i ? 1 + 0.1 * Math.sin(i * 0.85 + k) + (R() - 0.5) * 0.16 + ([6, 7, 13, 14, 20, 21, 27, 28].includes(i) ? -0.08 : 0.02) : 0); const m = w.slice(1).reduce((a, b) => a + b, 0) / 30; return w.map(x => x / m); });
const patOf = l => PAT[hs(l.res + l.usage) % 16];
const cumDays = (l, day) => { const p = patOf(l); let s = 0; for (let i = 1; i <= day; i++) s += p[i]; return s / 30; };
CL.mtdOf = (l, d) => l.amount * cumDays(l, d.day);
CL.dayOf = (l, i) => l.amount / 30 * patOf(l)[i];

// ===================================================================== tags, conformité, allocation
const reqKeys = d => d.tagPolicy.required.length ? d.tagPolicy.required : STD_TAGS;
function tagIssues(d, r, keys) {
  keys = keys || reqKeys(d); const out = [];
  for (const k of keys) {
    const v = r.tags[k];
    if (v == null || v === '') { const alt = Object.keys(r.tags).find(x => x.toLowerCase() === k.toLowerCase() && x !== k); out.push(alt ? { k, why: `clé « ${alt} » : les clés sont sensibles à la casse, attendu « ${k} »` } : { k, why: 'tag absent' }); }
    else if (TAGVAL[k] && !TAGVAL[k](v)) out.push({ k, why: `valeur « ${v} » invalide` });
  }
  return out;
}
function compliance(d, keys) {
  keys = keys || reqKeys(d); const rs = d.res.filter(r => r.type !== 'snap' || true); const bad = rs.filter(r => tagIssues(d, r, keys).length);
  return { total: rs.length, ok: rs.length - bad.length, bad, ratio: rs.length ? (rs.length - bad.length) / rs.length : 1 };
}
function allocate(L, key) {
  key = key || L.d.alloc.key; const c = costs(L); const rows = {}; let shared = 0, un = 0, totalDirect = 0; const idMap = {};
  for (const l of c.lines) {
    const r = L.d.res.find(x => x.id === l.res); const direct = r && r.type !== 'nat' && r.type !== 'lb';
    if (!r) { shared += l.amount; continue; }
    if (!direct) { shared += l.amount; continue; }
    const v = r.tags[key]; if (v == null || v === '' || (TAGVAL[key] && !TAGVAL[key](v))) { un += l.amount; continue; }
    rows[v] = (rows[v] || 0) + l.amount; totalDirect += l.amount;
  }
  const out = Object.keys(rows).sort().map(k => ({ key: k, direct: rows[k], share: 0, total: rows[k] }));
  const mode = L.d.alloc.shared;
  for (const o of out) { o.share = mode === 'even' ? shared / out.length : mode === 'none' ? 0 : totalDirect ? shared * o.direct / totalDirect : 0; o.total = o.direct + o.share; }
  const total = c.total; return { key, rows: out, shared, unallocated: un, total, unallocRatio: total ? un / total : 0, sharedMode: mode };
}
Object.assign(CL, { tagIssues, compliance, allocate, reqKeys });

// ===================================================================== recommandations (dérivées de l'état, jamais stockées)
const fits = (r, type) => { const t = TYPES[type], c = TYPES[r.size]; return r.cpuP95 * c.vcpu / t.vcpu <= 70 && r.memP95 * c.mem / t.mem <= 75; };
const rsTarget = r => { const fam = FAMS[TYPES[r.size].fam]; const i = fam.indexOf(r.size); for (let j = 0; j < i; j++) if (fits(r, fam[j])) return fam[j]; return null; };
const cost1 = (d, r) => resLines(d, r).reduce((a, l) => a + l.amount, 0);
const hyp = (d, r, patch) => cost1(d, Object.assign({}, r, patch));
const iso = s => s;
function recs(L) {
  const d = L.d, out = []; const add = (kind, r, title, why, sav, risk, op, args, extra) => { const id = kind + ':' + r.id; if (!d.dismissed.includes(id) && sav > 0.005) out.push(Object.assign({ id, kind, res: r.id, name: r.name, acct: r.acct, title, why, saving: r2(sav), risk, op, args }, extra)); };
  for (const r of d.res) {
    if (r.type === 'vm' && r.state === 'running') {
      const tg = rsTarget(r);
      if (r.cpuP95 < 5 && r.cpuAvg < 3 && r.acct !== 'acc-prod') add('idle', r, `Arrêter ${r.name}`, `Aucune charge mesurée sur 14 jours (CPU p95 ${r.cpuP95} %). Une machine arrêtée ne coûte plus que son disque.`, cost1(d, r) - hyp(d, r, { state: 'stopped' }), 'faible', 'vm.stop', { id: r.id });
      else if (tg) add('rightsize', r, `Redimensionner ${r.name} : ${r.size} → ${tg}`, `CPU p95 ${r.cpuP95} %, mémoire p95 ${r.memP95} % sur 14 jours. Sur ${tg}, le pic projeté reste sous 70 % de CPU et 75 % de mémoire.`, cost1(d, r) - hyp(d, r, { size: tg }), r.spiky ? 'moyen' : 'faible', 'vm.resize', { id: r.id, type: tg });
      if (/^(dev|test)$/.test(r.tags.env || '') || r.acct === 'acc-dev') { if (!r.sched) add('schedule', r, `Planifier ${r.name} (heures de bureau)`, 'Un environnement de développement n\'a pas besoin de tourner la nuit et le week-end : 220 h au lieu de 730 h par mois (−70 %).', cost1(d, r) - hyp(d, r, { sched: 'office' }), 'faible', 'vm.schedule', { id: r.id, sched: 'office' }); }
      if (r.tags.workload === 'batch' && r.pricing === 'od' && !r.stateful) add('spot', r, `Passer ${r.name} en Spot`, 'Travail par lots, sans état, relançable : tolère une interruption. Tarif Spot ≈ −70 %. Prévoir la reprise sur interruption.', cost1(d, r) - hyp(d, r, { pricing: 'spot' }), 'moyen', 'vm.pricing', { id: r.id, model: 'spot' });
    }
    if (r.type === 'db' && r.sched !== 'office' && (r.acct === 'acc-dev' || r.tags.env === 'dev')) add('schedule', r, `Planifier la base ${r.name}`, 'Base de développement : arrêt hors heures de bureau.', cost1(d, r) - hyp(d, r, { sched: 'office' }), 'faible', 'db.schedule', { id: r.id, sched: 'office' });
    if (r.type === 'disk' && !r.attach) add('orphan', r, `Supprimer le volume orphelin ${r.name}`, `Volume ${r.gb} Go non attaché à aucune instance : facturé comme s'il servait. Faire un instantané final si doute.`, cost1(d, r), 'faible', 'res.delete', { id: r.id });
    if (r.type === 'snap' && r.ageDays > 180) add('oldsnap', r, `Supprimer l'instantané ${r.name} (${r.ageDays} j)`, 'Au-delà de 180 jours, un instantané quotidien n\'a plus d\'usage de restauration : appliquer une politique de cycle de vie.', cost1(d, r), 'faible', 'res.delete', { id: r.id });
    if (r.type === 'ip' && !r.attach) add('ip', r, `Libérer l'adresse ${r.name}`, 'Depuis 2024, toute adresse IPv4 publique est facturée, même inutilisée.', cost1(d, r), 'faible', 'res.delete', { id: r.id });
    if (r.type === 'bucket' && r.tier === 'std' && r.coldPct >= 0.4) { const t = /archive|sauvegardes/.test(r.name) && r.coldPct >= 0.8 ? 'archive' : 'ia'; add('tier', r, `Cycle de vie de ${r.name} : classe ${t === 'ia' ? 'accès peu fréquent' : 'archive'}`, `${pct(r.coldPct)} des objets ne sont plus lus depuis 30 jours.`, cost1(d, r) - hyp(d, r, { tier: t }), t === 'archive' ? 'moyen' : 'faible', 'bucket.tier', { id: r.id, tier: t }); }
    if (r.type === 'bucket' && r.egress > 5000 && !r.cdn) add('cdn', r, `Placer un CDN devant ${r.name}`, `${num(r.egress)} Go sortent chaque mois à plein tarif : un CDN met en cache et réduit le tarif au Go.`, cost1(d, r) - hyp(d, r, { cdn: true }), 'faible', 'bucket.cdn', { id: r.id, on: true });
    if (r.type === 'logs' && r.verbose) add('loglevel', r, `Repasser ${r.name} du niveau debug au niveau info`, 'Les journaux de debug en production multiplient le volume ingéré (≈ ×2,5) pour un intérêt quasi nul hors incident.', cost1(d, r) - hyp(d, r, { ingest: Math.round(r.ingest * 0.4), verbose: false }), 'faible', 'logs.level', { id: r.id, level: 'info' });
    if (r.type === 'logs' && r.tags.env !== 'prod' && r.tags.env !== 'mgmt' && r.retention > 30 && r.retention !== 0 && !/audit/.test(r.name)) add('logret', r, `Réduire la rétention de ${r.name} à 30 jours`, `Conserver ${r.retention} jours des journaux de développement coûte du stockage sans valeur d'enquête.`, cost1(d, r) - hyp(d, r, { retention: 30 }), 'faible', 'logs.retention', { id: r.id, days: 30 });
  }
  return out.sort((a, b) => b.saving - a.saving);
}
const REC_KIND = { rightsize: 'Redimensionnement', idle: 'Ressource inactive', schedule: 'Planification', spot: 'Spot', orphan: 'Volume orphelin', oldsnap: 'Instantané ancien', ip: 'IP inutilisée', tier: 'Cycle de vie du stockage', cdn: 'CDN', loglevel: 'Niveau de journalisation', logret: 'Rétention des journaux' };

// ===================================================================== budgets
function scopeLines(L, sc) {
  sc = sc || {}; return costs(L).lines.filter(l => (!sc.acct || l.acct === sc.acct) && (!sc.svc || l.svc === sc.svc) && (!sc.tag || (l.tags && l.tags[sc.tag.k] === sc.tag.v)));
}
function budgetStatus(L, b) {
  // Un budget Azure (az consumption budget, portail) ne voit que les ressources de l'abonnement aurora-dev : VM et disques managés du compte acc-dev
  // (même règle que CL.provider.isAzure dans engine.js) ; le reste du compte aurora-dev est facturé par AWS.
  let ls = scopeLines(L, b.scope); if (b.provider === 'azure') { const az = new Set(L.d.res.filter(r => r.acct === 'acc-dev' && (r.type === 'vm' || r.type === 'disk')).map(r => r.id)); ls = ls.filter(l => az.has(l.res)); } const actual = ls.reduce((a, l) => a + CL.mtdOf(l, L.d), 0); const fc = ls.reduce((a, l) => a + l.amount, 0);
  const fired = b.alerts.filter(a => (a.type === 'forecast' ? fc : actual) >= b.amount * a.pct / 100);
  return { actual, fc, pctA: b.amount ? actual / b.amount : 0, pctF: b.amount ? fc / b.amount : 0, fired, state: fc > b.amount ? 'dépassement prévu' : actual > b.amount * 0.8 ? 'à surveiller' : 'ok' };
}
const scopeLabel = (d, sc) => sc && (sc.acct || sc.svc || sc.tag) ? [sc.acct && (d.accounts.find(a => a.id === sc.acct) || {}).name, sc.svc, sc.tag && `${sc.tag.k}=${sc.tag.v}`].filter(Boolean).join(' · ') : 'Toute l\'organisation';

// ===================================================================== régions, localisation des données
function placement(L) {
  const d = L.d, o = [];
  for (const r of d.res) {
    const g = REG[r.region];
    if (!d.gov.regions.includes(r.region)) o.push({ res: r, why: `région ${r.region} hors périmètre autorisé`, kind: 'region' });
    if (r.dataClass === 'personnel' && g && !g.eu) o.push({ res: r, why: `données personnelles hébergées hors Union européenne (${g.name})`, kind: 'eu' });
    if (r.dataClass === 'sensible' && g && !g.sov) o.push({ res: r, why: 'données sensibles hors région qualifiée SecNumCloud', kind: 'sov' });
  }
  return o;
}

// ===================================================================== gouvernance (landing zone)
function controls(L) {
  const d = L.d; const real = d.accounts.filter(a => a.env !== 'mgmt'); const bs = d.budgets;
  const audit = d.res.find(r => r.type === 'logs' && /audit/.test(r.name));
  const exits = EXIT.filter(e => d.exit[e[0]]).length;
  const C = (id, t, ok, detail, fix, w) => ({ id, t, ok: !!ok, detail, fix, w: w || 1 });
  return [
    C('org', 'Comptes séparés par rôle, dont un compte sécurité et journalisation', d.accounts.some(a => a.env === 'security'), d.accounts.some(a => a.env === 'security') ? 'Compte de sécurité présent.' : 'Aucun compte « security » : les journaux d\'audit vivent dans le même périmètre que les charges.', 'Créer le compte aurora-security (OU Sécurité), propriétaire distinct.'),
    C('budget', 'Un budget par compte de charge de travail', real.every(a => bs.some(b => b.scope && b.scope.acct === a.id)), `${real.filter(a => bs.some(b => b.scope && b.scope.acct === a.id)).length}/${real.length} comptes couverts.`, 'Créer un budget limité au périmètre de sur chaque compte, avec alerte prévisionnelle.'),
    C('tags', 'Politique de tags : 4 clés obligatoires, application stricte', STD_TAGS.every(k => d.tagPolicy.required.includes(k)) && d.tagPolicy.mode === 'deny', `Clés exigées : ${d.tagPolicy.required.join(', ') || 'aucune'} · mode ${d.tagPolicy.mode === 'deny' ? 'refus' : 'audit'}.`, 'Exiger env, owner, service, cost-center et passer en mode refus.'),
    C('regions', 'Régions limitées à l\'UE et au cloud souverain', d.gov.regions.every(r => REG[r].eu) && placement(L).filter(p => p.kind === 'region').length === 0, `Régions autorisées : ${d.gov.regions.join(', ')}.`, 'Retirer us-east-1 des régions autorisées puis migrer ou supprimer ce qui s\'y trouve.'),
    C('public', 'Accès public au stockage objet bloqué par défaut', d.gov.denyPublic && !d.res.some(r => r.type === 'bucket' && r.pub && r.dataClass !== 'public'), d.gov.denyPublic ? 'Blocage activé.' : 'Un compartiment peut être exposé par erreur.', 'Activer le blocage d\'accès public au niveau de l\'organisation ; rendre privés les compartiments non publics.'),
    C('mfa', 'Authentification multifacteur obligatoire', d.gov.mfa, d.gov.mfa ? 'MFA exigée pour tous les humains.' : 'Mots de passe seuls acceptés.', 'Activer l\'exigence MFA dans la politique d\'organisation.'),
    C('iac', 'Déploiement par infrastructure as code uniquement', d.gov.iac, d.gov.iac ? 'Changements manuels en production bloqués.' : 'Des changements manuels en console restent possibles.', 'Imposer le déploiement par pipeline.'),
    C('sbx', 'Bac à sable : suppression automatique sous 14 jours', d.gov.sbxTtl > 0 && d.gov.sbxTtl <= 14, d.gov.sbxTtl ? `Durée de vie ${d.gov.sbxTtl} j.` : 'Les ressources de sandbox vivent indéfiniment.', 'Définir une durée de vie maximale de 14 jours.'),
    C('audit', 'Journal d\'audit conservé 365 jours au moins', !!audit && (audit.retention === 0 || audit.retention >= 365), audit ? `Rétention actuelle : ${audit.retention ? audit.retention + ' j' : 'illimitée'}.` : 'Aucun journal d\'audit.', 'Porter la rétention du journal d\'audit à 365 jours ou plus.'),
    C('exit', 'Plan de réversibilité : au moins 4 critères sur 6', exits >= 4, `${exits}/6 critères.`, 'Renseigner la checklist de réversibilité.'),
  ];
}

// ===================================================================== économie unitaire, TCO
function unit(L) {
  const c = costs(L); const ls = c.lines.filter(l => (l.tags && l.tags.service === 'billetterie')); const fc = ls.reduce((a, l) => a + l.amount, 0);
  return { cost: fc, per1000: L.d.kpi.tickets ? fc / (L.d.kpi.tickets / 1000) : 0, tickets: L.d.kpi.tickets, perOrder: L.d.kpi.orders ? c.lines.filter(l => l.tags && l.tags.service === 'boutique').reduce((a, l) => a + l.amount, 0) / L.d.kpi.orders : 0 };
}
function tco(L) {
  const t = L.d.tco, Y = t.years; const u = TYPES['gp.xlarge'].p * HPM; const eg = t.egressGb * EGR * 12;
  const srv = n => Math.ceil(n / t.perServer);
  const onprem = (units, fte) => { const n = srv(units); const capex = n * t.capex; const opex = n * t.serverOpex + capex * t.licencePct + fte * t.fteCost; return { servers: n, capex, yearly: opex, total: capex + opex * Y }; };
  const op = onprem(t.peak, t.fte);
  const cloudYear = (cover) => { const base = t.base * u * 12; const burst = (t.peak - t.base) * u * t.peakMonths; return base * (1 - cover * 0.37) + burst + eg + t.cloudFte * t.fteCost; };
  const cl = { yearly: cloudYear(t.cover), total: cloudYear(t.cover) * Y };
  const hy0 = onprem(Math.ceil(t.base * 1.25), t.fte * 0.7); const hyYear = hy0.yearly + (t.peak - Math.ceil(t.base * 1.25)) * u * t.peakMonths + eg * 0.4 + t.cloudFte * 0.5 * t.fteCost;
  const hy = { servers: hy0.servers, capex: hy0.capex, yearly: hyYear, total: hy0.capex + hyYear * Y };
  const all = { onprem: op.total, cloud: cl.total, hybrid: hy.total }; const best = Object.keys(all).sort((a, b) => all[a] - all[b])[0];
  return { onprem: op, cloud: cl, hybrid: hy, best, util: t.peak ? (t.base * (12 - t.peakMonths) + t.peak * t.peakMonths) / 12 / t.peak : 0 };
}

Object.assign(CL, { fits, rsTarget, recs, REC_KIND, scopeLines, budgetStatus, scopeLabel, placement, controls, unit, tco, cost1, hyp });

// ===================================================================== laboratoire, événements
function ev(L, n, x) { L.ev.push(Object.assign({ n }, x || {})); if (L.ev.length > 600) L.ev.shift(); }
const evHas = (L, n, f) => L.ev.some(e => e.n === n && (!f || f(e)));
const find = (d, ref, type) => { const r = d.res.find(x => x.id === ref || x.name === ref); if (!r) throw new CLErr('NotFound', `Ressource introuvable : ${ref}`); if (type && r.type !== type) throw new CLErr('InvalidResourceType', `${r.name} est de type ${r.type}, attendu ${type}`); return r; };
const accOf = (d, ref) => d.accounts.find(a => a.id === ref || a.name === ref);
const need = (c, code, msg) => { if (!c) throw new CLErr(code, msg); };
CL.find = find; CL.accOf = accOf;
function checkTags(d, tags, acct, ctx) {
  const keys = d.tagPolicy.required; const miss = keys.filter(k => !tags || !tags[k]);
  if (d.tagPolicy.mode === 'deny' && miss.length) throw new CLErr('TagPolicyViolation', `Refusé par la politique de tags : ${miss.join(', ')} manquant${miss.length > 1 ? 's' : ''}.`);
  if (d.tagPolicy.mode === 'deny') for (const k of keys) if (tags && tags[k] && TAGVAL[k] && !TAGVAL[k](tags[k])) throw new CLErr('TagPolicyViolation', `Refusé par la politique de tags : valeur « ${tags[k]} » invalide pour « ${k} ».`);
}
const tagKeyOk = k => /^[A-Za-z][A-Za-z0-9_.:/=+@-]{0,127}$/.test(k) && !/^aws:/i.test(k);

function act(L, op, a) {
  a = a || {}; const d = L.d; let out;
  switch (op) {
    case 'vm.stop': { const r = find(d, a.id, 'vm'); need(r.state === 'running', 'IncorrectInstanceState', `${r.name} n'est pas en cours d'exécution (état : ${r.state}).`); r.state = 'stopped'; ev(L, 'vm_stop', { id: r.id, name: r.name }); break; }
    case 'vm.start': { const r = find(d, a.id, 'vm'); need(r.state === 'stopped', 'IncorrectInstanceState', `${r.name} n'est pas arrêtée (état : ${r.state}).`); need(d.gov.regions.includes(r.region), 'PolicyDenied', `La région ${r.region} n'est plus autorisée : démarrage refusé.`); r.state = 'running'; ev(L, 'vm_start', { id: r.id, name: r.name }); break; }
    case 'vm.resize': { const r = find(d, a.id, 'vm'); need(TYPES[a.type], 'InvalidParameterValue', `Type d'instance inconnu : ${a.type}`); need(r.size !== a.type, 'InvalidParameterValue', `${r.name} est déjà de type ${a.type}.`); const from = r.size; const ok = fits(r, a.type); r.size = a.type; const kc = TYPES[from].vcpu / TYPES[a.type].vcpu, km = TYPES[from].mem / TYPES[a.type].mem; r.cpuP95 = Math.round(r.cpuP95 * kc * 10) / 10; r.cpuAvg = Math.round(r.cpuAvg * kc * 10) / 10; r.memP95 = Math.round(r.memP95 * km * 10) / 10; ev(L, 'vm_resize', { id: r.id, name: r.name, from, to: a.type, fits: ok }); out = { from, to: a.type, fits: ok }; break; }
    case 'vm.terminate': { const r = find(d, a.id, 'vm'); need(!(r.tags.env === 'prod' && !a.force), 'OperationNotPermitted', `${r.name} porte env=prod : terminaison protégée. Confirmer avec --force.`); d.res.filter(x => x.type === 'disk' && x.attach === r.id).forEach(x => { if (x.root) d.res.splice(d.res.indexOf(x), 1); else { x.attach = null; x.state = 'available'; } }); d.res.splice(d.res.indexOf(r), 1); ev(L, 'vm_terminate', { id: r.id, name: r.name }); break; }
    case 'vm.create': {
      const acct = accOf(d, a.acct || 'acc-dev'); need(acct, 'NotFound', `Compte introuvable : ${a.acct}`); need(TYPES[a.type || 'gp.large'], 'InvalidParameterValue', `Type d'instance inconnu : ${a.type}`); const region = a.region || 'eu-west-3'; need(REG[region], 'InvalidParameterValue', `Région inconnue : ${region}`);
      try { need(d.gov.regions.includes(region), 'PolicyDenied', `Refusé par la politique d'organisation : région ${region} non autorisée.`); checkTags(d, a.tags || {}, acct.id); need(a.name && /^[a-z0-9][a-z0-9-]{1,40}$/.test(a.name), 'InvalidParameterValue', 'Nom invalide (minuscules, chiffres et tirets).'); need(!d.res.some(x => x.name === a.name), 'Conflict', `Une ressource nomme déjà ${a.name}.`); }
      catch (e) { ev(L, 'create_denied', { name: a.name, why: e.code }); throw e; }
      const t = TYPES[a.type || 'gp.large']; const v = mk(d, { type: 'vm', name: a.name, size: a.type || 'gp.large', acct: acct.id, region, tags: clone(a.tags || {}), pricing: 'od', sched: null, stateful: false, spiky: false, cpuAvg: 1, cpuP95: 2, memP95: 5, egress: 0 }); mk(d, { type: 'disk', name: 'root-' + a.name, acct: acct.id, region, tags: clone(a.tags || {}), gb: 50, kind: 'ssd', attach: v.id, root: true, state: 'in-use' }); ev(L, 'vm_create', { id: v.id, name: v.name }); out = v; break; }
    case 'vm.pricing': { const r = find(d, a.id, 'vm'); need(['od', 'spot'].includes(a.model), 'InvalidParameterValue', 'Modèle de prix : od ou spot.'); r.pricing = a.model; ev(L, 'vm_pricing', { id: r.id, model: a.model, stateful: r.stateful, batch: r.tags.workload === 'batch' }); break; }
    case 'vm.schedule': case 'db.schedule': { const r = find(d, a.id, op === 'db.schedule' ? 'db' : 'vm'); need([null, 'office', 'none'].includes(a.sched || null), 'InvalidParameterValue', 'Planification : office ou none.'); r.sched = a.sched === 'none' ? null : a.sched || null; ev(L, 'schedule', { id: r.id, sched: r.sched }); break; }
    case 'res.tag': {
      const r = find(d, a.id); need(a.tags && Object.keys(a.tags).length, 'InvalidParameterValue', 'Aucun tag fourni.'); for (const k of Object.keys(a.tags)) { need(tagKeyOk(k), 'InvalidParameterValue', `Clé de tag invalide : ${k}`); need(String(a.tags[k]).length <= 256, 'InvalidParameterValue', 'Valeur de tag trop longue (256 maximum).'); if (d.tagPolicy.mode === 'deny' && d.tagPolicy.required.includes(k) && TAGVAL[k]) need(TAGVAL[k](a.tags[k]), 'TagPolicyViolation', `Refusé par la politique de tags : « ${a.tags[k]} » n'est pas une valeur valide pour « ${k} ».`); }
      need(Object.keys(Object.assign({}, r.tags, a.tags)).length <= 50, 'TagLimitExceeded', 'Maximum 50 tags par ressource.'); Object.assign(r.tags, a.tags); if (a.cascade !== false && r.type === 'vm') d.res.filter(x => x.root && x.attach === r.id).forEach(x => Object.assign(x.tags, a.tags)); ev(L, 'tag', { id: r.id, keys: Object.keys(a.tags) }); break; }
    case 'res.untag': { const r = find(d, a.id); for (const k of a.keys || []) delete r.tags[k]; ev(L, 'untag', { id: r.id }); break; }
    case 'res.move': { const r = find(d, a.id); need(REG[a.region], 'InvalidParameterValue', `Région inconnue : ${a.region}`); need(d.gov.regions.includes(a.region), 'PolicyDenied', `Région ${a.region} non autorisée par l'organisation.`); need(['bucket', 'db', 'vm', 'disk', 'snap', 'logs'].includes(r.type), 'InvalidResourceType', `Le déplacement de ${r.type} n'est pas pris en charge.`); need(r.region !== a.region, 'Conflict', `${r.name} est déjà dans ${a.region}.`); const from = r.region; r.region = a.region; if (r.type === 'vm') d.res.filter(x => x.attach === r.id).forEach(x => { x.region = a.region; }); ev(L, 'res_move', { id: r.id, name: r.name, from, to: a.region, gb: r.gb || 0 }); break; }
    case 'res.delete': {
      const r = find(d, a.id); need(['disk', 'snap', 'ip', 'bucket', 'logs'].includes(r.type), 'InvalidResourceType', `Utiliser « vm terminate » pour une instance ; ${r.type} non supprimable ici.`);
      if (r.type === 'disk') need(!r.attach, 'VolumeInUse', `Le volume ${r.name} est attaché à ${r.attach}. Détacher d'abord.`);
      if (r.type === 'ip') need(!r.attach, 'InvalidIPAddress.InUse', `L'adresse ${r.name} est associée à une ressource.`);
      if (r.type === 'bucket') need(!(r.gb > 0) || a.force, 'BucketNotEmpty', `Le compartiment ${r.name} contient ${num(r.gb)} Go. Vider d'abord ou utiliser --force.`);
      if (r.type === 'logs') need(!/audit/.test(r.name), 'PolicyDenied', 'Le journal d\'audit ne peut pas être supprimé.');
      d.res.splice(d.res.indexOf(r), 1); ev(L, 'res_delete', { id: r.id, name: r.name, rt: r.type }); break; }
    case 'bucket.tier': { const r = find(d, a.id, 'bucket'); need(['std', 'ia', 'archive'].includes(a.tier), 'InvalidParameterValue', 'Classe : std, ia ou archive.'); r.tier = a.tier; ev(L, 'bucket_tier', { id: r.id, tier: a.tier }); break; }
    case 'bucket.cdn': { const r = find(d, a.id, 'bucket'); r.cdn = !!a.on; ev(L, 'bucket_cdn', { id: r.id, on: r.cdn }); break; }
    case 'bucket.private': { const r = find(d, a.id, 'bucket'); r.pub = false; ev(L, 'bucket_private', { id: r.id }); break; }
    case 'logs.retention': { const r = find(d, a.id, 'logs'); const n = +a.days; need(LOG_DAYS.includes(n), 'InvalidParameterValue', `Rétention non valide : ${a.days}. Valeurs : ${LOG_DAYS.join(', ')}.`); if (d.gov.auditMin && /audit/.test(r.name)) need(n === 0 || n >= 365, 'PolicyDenied', 'La rétention du journal d\'audit ne peut pas passer sous 365 jours.'); r.retention = n; ev(L, 'logs_retention', { id: r.id, days: n }); break; }
    case 'logs.level': { const r = find(d, a.id, 'logs'); need(['info', 'debug'].includes(a.level), 'InvalidParameterValue', 'Niveau : info ou debug.'); if (a.level === 'info' && r.verbose) { r.ingest = Math.round(r.ingest * 0.4); r.verbose = false; } else if (a.level === 'debug' && !r.verbose) { r.ingest = Math.round(r.ingest * 2.5); r.verbose = true; } ev(L, 'logs_level', { id: r.id, level: a.level }); break; }
    case 'budget.create': {
      need(a.name && String(a.name).trim(), 'InvalidParameterValue', 'Le nom du budget est obligatoire.'); need(!d.budgets.some(b => b.name === a.name), 'DuplicateRecord', `Un budget nommé ${a.name} existe déjà.`); need(a.amount > 0, 'InvalidParameterValue', 'Le montant doit être strictement positif.'); need(a.provider === 'azure' || (a.alerts || []).length, 'InvalidParameterValue', 'Ajoutez au moins un seuil d\'alerte.'); need(d.budgets.length < 20, 'LimitExceeded', 'Maximum 20 budgets.');
      for (const x of a.alerts) { need(x.pct > 0 && x.pct <= 1000, 'InvalidParameterValue', 'Seuil entre 1 et 1000 %.'); need((x.to || []).length && x.to.every(m => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(m)), 'InvalidParameterValue', `Destinataire invalide pour le seuil ${x.pct} % : adresse e-mail attendue.`); need(['actual', 'forecast'].includes(x.type), 'InvalidParameterValue', 'Type d\'alerte : actual ou forecast.'); }
      if (a.scope && a.scope.acct) need(accOf(d, a.scope.acct), 'NotFound', `Compte introuvable : ${a.scope.acct}`);
      const sc = Object.assign({}, a.scope); if (sc.acct) sc.acct = accOf(d, sc.acct).id; const b = { id: 'bud-' + hex8(a.name).slice(0, 6), name: a.name, amount: +a.amount, scope: sc, alerts: clone(a.alerts), ...(a.provider ? { provider: a.provider } : {}) }; d.budgets.push(b); ev(L, 'budget_create', { id: b.id, name: b.name }); out = b; break; }
    case 'budget.delete': { const i = d.budgets.findIndex(b => b.id === a.id || b.name === a.id); need(i >= 0, 'NotFound', `Budget introuvable : ${a.id}`); const b = d.budgets.splice(i, 1)[0]; ev(L, 'budget_delete', { id: b.id }); break; }
    case 'commit.buy': {
      need(['ri', 'sp'].includes(a.kind), 'InvalidParameterValue', 'Type d\'engagement : ri ou sp.'); need([1, 3].includes(+a.term), 'InvalidParameterValue', 'Durée : 1 ou 3 ans.'); need(['none', 'partial', 'all'].includes(a.pay), 'InvalidParameterValue', 'Paiement : none, partial ou all.');
      const c = { id: 'cm-' + hex8('c' + d.seq++).slice(0, 6), kind: a.kind, term: +a.term, pay: a.pay, day: d.day, region: a.region || 'eu-west-3' };
      if (a.kind === 'ri') { need(TYPES[a.type], 'InvalidParameterValue', `Type d'instance inconnu : ${a.type}`); need(a.count >= 1 && a.count <= 100 && Number.isInteger(+a.count), 'InvalidParameterValue', 'Nombre d\'instances : entier entre 1 et 100.'); need(REG[c.region], 'InvalidParameterValue', 'Région inconnue.'); c.type = a.type; c.count = +a.count; }
      else { need(a.hourly >= 0.1, 'InvalidParameterValue', 'Engagement minimal : 0,10 €/h.'); c.hourly = r2(+a.hourly); }
      d.commits.push(c); ev(L, 'commit_buy', { id: c.id, kind: c.kind, term: c.term }); out = c; break; }
    case 'commit.cancel': { const i = d.commits.findIndex(c => c.id === a.id); need(i >= 0, 'NotFound', `Engagement introuvable : ${a.id}`); need(d.commits[i].day === d.day, 'OperationNotPermitted', 'Annulation possible uniquement le jour de l\'achat : engagement ferme.'); d.commits.splice(i, 1); ev(L, 'commit_cancel', { id: a.id }); break; }
    case 'policy.tags': { const req = a.required || []; need(Array.isArray(req) && req.every(k => tagKeyOk(k)), 'InvalidParameterValue', 'Liste de clés invalide.'); need(['audit', 'deny'].includes(a.mode || d.tagPolicy.mode), 'InvalidParameterValue', 'Mode : audit ou deny.'); d.tagPolicy = { required: req.slice(), mode: a.mode || d.tagPolicy.mode }; ev(L, 'policy_tags', { required: req.slice(), mode: d.tagPolicy.mode }); break; }
    case 'gov.set': { need(['mfa', 'iac', 'denyPublic', 'auditMin'].includes(a.key), 'InvalidParameterValue', `Paramètre inconnu : ${a.key}`); d.gov[a.key] = !!a.value; ev(L, 'gov_set', { key: a.key, value: !!a.value }); break; }
    case 'gov.sbx': { need(a.days >= 0 && a.days <= 365, 'InvalidParameterValue', 'Durée entre 0 et 365 jours.'); d.gov.sbxTtl = +a.days; ev(L, 'gov_sbx', { days: +a.days }); break; }
    case 'gov.regions': { const rg = a.regions || []; need(rg.length && rg.every(x => REG[x]), 'InvalidParameterValue', 'Liste de régions invalide.'); d.gov.regions = rg.slice(); ev(L, 'gov_regions', { regions: rg.slice() }); break; }
    case 'account.create': {
      need(/^[a-z0-9][a-z0-9-]{2,40}$/.test(a.name || ''), 'InvalidParameterValue', 'Nom de compte : 3 à 41 caractères, minuscules, chiffres, tirets.'); need(!d.accounts.some(x => x.name === a.name), 'Conflict', `Le compte ${a.name} existe déjà.`); need(ENVS.includes(a.env), 'InvalidParameterValue', `Rôle inconnu : ${a.env}`); need(a.owner && /^[a-z]+\.[a-z]+$/.test(a.owner), 'InvalidParameterValue', 'Propriétaire : prenom.nom');
      const x = { id: 'acc-' + a.name.replace(/^aurora-/, '').slice(0, 8), name: a.name, ou: a.ou || (a.env === 'security' ? 'Sécurité' : 'Workloads/Non-prod'), env: a.env, owner: a.owner, desc: a.desc || 'Compte créé via la console.' }; need(!d.accounts.some(y => y.id === x.id), 'Conflict', 'Identifiant de compte déjà utilisé.'); d.accounts.push(x); ev(L, 'account_create', { id: x.id, env: x.env }); out = x; break; }
    case 'alloc.set': { need(['cost-center', 'service', 'env', 'owner'].includes(a.key || d.alloc.key), 'InvalidParameterValue', 'Clé d\'allocation : cost-center, service, env ou owner.'); need(['showback', 'chargeback'].includes(a.mode || d.alloc.mode), 'InvalidParameterValue', 'Mode : showback ou chargeback.'); need(['proportional', 'even', 'none'].includes(a.shared || d.alloc.shared), 'InvalidParameterValue', 'Partage : proportional, even ou none.'); d.alloc = { key: a.key || d.alloc.key, mode: a.mode || d.alloc.mode, shared: a.shared || d.alloc.shared }; ev(L, 'alloc_set', clone(d.alloc)); break; }
    case 'report.publish': { const al = allocate(L); d.report = { day: d.day, key: al.key, mode: d.alloc.mode, shared: d.alloc.shared, unalloc: al.unallocRatio, total: al.total, rows: al.rows.length }; ev(L, 'report_publish', clone(d.report)); out = d.report; break; }
    case 'rec.dismiss': { need(!d.dismissed.includes(a.id), 'Conflict', 'Déjà ignorée.'); d.dismissed.push(a.id); ev(L, 'rec_dismiss', { id: a.id }); break; }
    case 'rec.apply': { const r = recs(L).find(x => x.id === a.id); need(r, 'NotFound', `Recommandation introuvable ou déjà traitée : ${a.id}`); out = act(L, r.op, r.args); ev(L, 'rec_apply', { id: r.id, kind: r.kind, saving: r.saving }); break; }
    case 'kpi.set': { need(a.tickets > 0 || a.orders > 0, 'InvalidParameterValue', 'Valeur positive attendue.'); if (a.tickets > 0) d.kpi.tickets = Math.round(a.tickets); if (a.orders > 0) d.kpi.orders = Math.round(a.orders); ev(L, 'kpi_set', clone(d.kpi)); break; }
    case 'tco.set': { need(a.key in d.tco && a.key !== 'decision', 'InvalidParameterValue', `Paramètre inconnu : ${a.key}`); need(isFinite(+a.value) && +a.value >= 0, 'InvalidParameterValue', 'Valeur numérique positive attendue.'); if (a.key === 'cover') need(+a.value <= 1, 'InvalidParameterValue', 'Couverture entre 0 et 1.'); d.tco[a.key] = +a.value; ev(L, 'tco_set', { key: a.key }); break; }
    case 'tco.decide': { need(['onprem', 'cloud', 'hybrid'].includes(a.strategy), 'InvalidParameterValue', 'Stratégie : onprem, cloud ou hybrid.'); d.tco.decision = a.strategy; ev(L, 'tco_decide', { strategy: a.strategy, best: tco(L).best }); break; }
    case 'exit.set': { need(EXIT.some(e => e[0] === a.key), 'InvalidParameterValue', `Critère inconnu : ${a.key}`); d.exit[a.key] = !!a.value; ev(L, 'exit_set', { key: a.key, value: !!a.value }); break; }
    case 'view.save': { need(a.name && a.name.trim(), 'InvalidParameterValue', 'Donnez un nom à la vue.'); need(d.views.length < 20, 'LimitExceeded', 'Maximum 20 vues enregistrées.'); d.views.push({ name: a.name.trim(), groupBy: a.groupBy, filter: clone(a.filter || {}), gran: a.gran || 'daily' }); ev(L, 'view_save', { name: a.name, groupBy: a.groupBy, filter: clone(a.filter || {}) }); break; }
    case 'ev': ev(L, a.name, a.data); return undefined;
    default: throw new CLErr('Unsupported', `Opération inconnue : ${op}`);
  }
  L.rev++; return out;
}
function suggestTags(L, r) {
  const acct = accOf(L.d, r.acct); const svc = r.tags.service && TAGVAL.service(r.tags.service) ? r.tags.service : (acct.env === 'sandbox' ? 'rd' : acct.id === 'acc-tick' ? 'billetterie' : acct.id === 'acc-data' ? 'data' : acct.id === 'acc-dev' ? 'boutique' : acct.id === 'acc-mgmt' ? 'si-interne' : 'boutique');
  const t = { env: acct.env, service: svc, 'cost-center': CCS[svc] || 'CC-900' }; if (!r.tags.owner || !TAGVAL.owner(r.tags.owner)) t.owner = OWNERS[svc] || 'quentin.magnan'; return t;
}
CL.suggestTags = suggestTags; CL.act = act; CL.ev = ev; CL.evHas = evHas;

// ===================================================================== exploration des coûts
function filterLines(L, f) {
  f = f || {}; return costs(L).lines.filter(l => (!f.acct || !f.acct.length || f.acct.includes(l.acct)) && (!f.svc || !f.svc.length || f.svc.includes(l.svc)) && (!f.region || !f.region.length || f.region.includes(l.region)) && (!f.tag || Object.keys(f.tag).every(k => f.tag[k] === '__none__' ? !(l.tags && l.tags[k]) : !f.tag[k] || (l.tags && l.tags[k] === f.tag[k]))) && (!f.q || (l.name + ' ' + l.usage).toLowerCase().includes(String(f.q).toLowerCase())));
}
function groupKey(L, l, by) {
  if (by === 'service') return l.svc; if (by === 'account') return (L.d.accounts.find(a => a.id === l.acct) || { name: l.acct }).name; if (by === 'region') return l.region; if (by === 'usage') return l.usage; if (by === 'resource') return l.name;
  if (by === 'type') return l.rt; if (by.startsWith('tag:')) { const v = l.tags && l.tags[by.slice(4)]; return v == null || v === '' ? '(sans tag)' : v; } return '?';
}
function explore(L, o) {
  const ls = filterLines(L, o.filter); const rows = {}; const days = Array.from({ length: L.d.day }, () => ({}));
  for (const l of ls) { const k = groupKey(L, l, o.groupBy || 'service'); const r = rows[k] = rows[k] || { key: k, fc: 0, mtd: 0, n: 0 }; r.fc += l.amount; r.mtd += CL.mtdOf(l, L.d); r.n++; for (let i = 1; i <= L.d.day; i++) days[i - 1][k] = (days[i - 1][k] || 0) + CL.dayOf(l, i); }
  const list = Object.values(rows).sort((a, b) => b.fc - a.fc); const fc = list.reduce((a, r) => a + r.fc, 0), mtd = list.reduce((a, r) => a + r.mtd, 0);
  list.forEach(r => { r.share = fc ? r.fc / fc : 0; });
  return { rows: list, fc, mtd, days, count: ls.length };
}
Object.assign(CL, { explore, filterLines, groupKey });

// ===================================================================== création, instantanés
function createLab(spec) {
  spec = spec || {}; const L = { spec, d: null, ev: [], seen: {}, ui: { route: (spec.start || 'home') }, R: {}, rev: 1, shell: { env: {}, history: [] } };
  build(L); if (typeof spec.setup === 'function') { L._setup = true; spec.setup(L, CL); L._setup = false; L.ev.length = 0; L.rev++; } return L;
}
CL.createLab = createLab;
CL.snapshot = L => JSON.stringify({ v: 1, d: L.d, ev: L.ev.slice(-300), route: L.ui && L.ui.route, sh: { env: L.shell.env, history: L.shell.history.slice(-200), files: L.shell.files || {} } });
CL.restore = (spec, snap) => {
  let s; try { s = typeof snap === 'string' ? JSON.parse(snap) : snap; } catch (e) { return createLab(spec); }
  if (!s || s.v !== 1 || !s.d) return createLab(spec);
  const L = { spec: spec || {}, d: s.d, ev: s.ev || [], seen: {}, ui: { route: s.route || (spec && spec.start) || 'home' }, R: {}, rev: 1, shell: { env: (s.sh && s.sh.env) || {}, history: (s.sh && s.sh.history) || [], files: (s.sh && s.sh.files) || {} } }; return L;
};
CL.api = {
  costs, compliance: L => compliance(L.d), tagIssues: (L, r) => tagIssues(L.d, r), recs, budgetStatus, controls, placement, tco, unit, allocate,
  ev: evHas, res: (L, n) => L.d.res.find(r => r.name === n || r.id === n) || null, vms: (L, f) => L.d.res.filter(r => r.type === 'vm' && (!f || f(r))), of: (L, t, f) => L.d.res.filter(r => r.type === t && (!f || f(r))),
  run: L => costs(L).total, acct: (L, n) => accOf(L.d, n), fits, explore, scopeLines,
  fixTags: (L, only) => { for (const r of L.d.res.slice()) { if (only && !only(r)) continue; if (!tagIssues(L.d, r).length) continue; for (const k of Object.keys(r.tags)) if (k.toLowerCase() === 'env' && k !== 'env') delete r.tags[k]; act(L, 'res.tag', { id: r.id, tags: suggestTags(L, r) }); } },
};

// ===================================================================== facture, constats, simulateurs de prix
const TVA = 0.2;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function invoice(L, o) {
  o = o || {}; const c = costs(L); const d = L.d; const f = CL.filterLines(L, o.filter);
  const sorted = f.slice().sort((a, b) => (o.sort === 'amount' ? b.amount - a.amount : (a.acct + a.svc + a.name).localeCompare(b.acct + b.svc + b.name)));
  const ht = c.total, mtd = c.lines.reduce((a, l) => a + CL.mtdOf(l, d), 0);
  const byAcct = {}; for (const l of c.lines) { const a = byAcct[l.acct] = byAcct[l.acct] || { acct: l.acct, ht: 0, mtd: 0, svc: {} }; a.ht += l.amount; a.mtd += CL.mtdOf(l, d); a.svc[l.svc] = (a.svc[l.svc] || 0) + l.amount; }
  return { no: 'FAC-2026-11-0042', period: `1er – 30 ${MOIS[10]} 2026`, asOf: `${d.day} novembre 2026`, ht, tva: ht * TVA, ttc: ht * (1 + TVA), mtd, mtdTtc: mtd * (1 + TVA), accounts: Object.values(byAcct).sort((a, b) => b.ht - a.ht), lines: sorted, nFiltered: sorted.length, nTotal: c.lines.length, saved: c.stat.saved, payer: 'aurora-management' };
}
function invoiceCsv(L, o) {
  const d = L.d; const rows = [['compte', 'ressource', 'service', 'usage', 'quantite', 'unite', 'prix_unitaire_eur', 'montant_mensuel_eur', 'cumul_mois_eur', 'env', 'owner', 'service_tag', 'cost_center']];
  for (const l of invoice(L, o).lines) { const t = l.tags || {}; rows.push([(d.accounts.find(a => a.id === l.acct) || {}).name, l.name, l.svc, l.usage, r2(l.qty), l.unit, Math.round(l.rate * 100000) / 100000, r2(l.amount), r2(CL.mtdOf(l, d)), t.env || '', t.owner || '', t.service || '', t['cost-center'] || '']); }
  return rows.map(r => r.map(x => /[;"\n]/.test(String(x)) ? '"' + String(x).replace(/"/g, '""') + '"' : x).join(';')).join('\n');
}
function steady(L) {
  const by = {}; for (const r of L.d.res) { if (r.type !== 'vm' || r.state !== 'running' || r.spiky || r.sched || r.pricing === 'spot' || r.acct === 'acc-sbx' || r.acct === 'acc-dev' || r.tags.workload === 'batch') continue; by[r.size] = (by[r.size] || 0) + 1; }
  const od = Object.keys(by).reduce((a, k) => a + by[k] * TYPES[k].p, 0); return { types: by, hourly: od, count: Object.values(by).reduce((a, b) => a + b, 0) };
}
function priceCompare(L, r) {
  const t = TYPES[r.size], idx = REG[r.region].idx; const od = t.p * idx * HPM; const rows = [['À la demande', od, 'Aucun engagement, annulable à tout moment.']];
  for (const [term, pay] of [[1, 'none'], [1, 'all'], [3, 'none'], [3, 'all']]) rows.push([`Réservation ${term} an${term > 1 ? 's' : ''} · ${PAYNAME[pay].toLowerCase()}`, od * (1 - COMMIT.ri[term][pay]), 'Même type, même région, engagement ferme.']);
  rows.push(['Savings Plan 1 an · sans avance', od * (1 - COMMIT.sp[1].none), 'Souple : toute famille, toute taille, toute région.']);
  rows.push(['Savings Plan 3 ans · sans avance', od * (1 - COMMIT.sp[3].none), 'Remise forte mais horizon long.']);
  rows.push(['Spot', od * SPOT_F, 'Interruptible : sans état seulement.']);
  rows.push(['Planifiée (heures de bureau)', od * 220 / HPM, 'Pour les environnements non productifs.']);
  return rows.map(([n, m, w]) => ({ model: n, monthly: m, vs: od ? 1 - m / od : 0, note: w }));
}
function commitSim(L, spec) {
  const before = costsOf(L.d); const d2 = clone(L.d); const id = 'cm-sim'; const c = Object.assign({ id, day: d2.day, region: 'eu-west-3' }, spec); d2.commits.push(c);
  const after = costsOf(d2); const ri = c.kind === 'ri'; const monthly = ri ? c.count * TYPES[c.type].p * REG[c.region].idx * HPM * (1 - COMMIT.ri[c.term][c.pay]) : c.hourly * HPM;
  const st = ri ? after.stat.ri.find(x => x.id === id) : after.stat.sp.find(x => x.id === id); const full = monthly * 12 * c.term; const upfront = c.pay === 'all' ? full : c.pay === 'partial' ? full / 2 : 0;
  return { before: before.total, after: after.total, saved: before.total - after.total, util: st ? st.util : 0, coverage: after.stat.coverage, monthly, upfront, commitTotal: full, risk: !st || st.util < 0.95 ? 'engagement partiellement inutilisé : vous payez du vide' : c.term === 3 ? 'horizon de 3 ans : l\'architecture ne doit pas changer' : 'faible' };
}
function reservationAdvice(L) {
  const s = steady(L); const out = []; const cov = costs(L).stat;
  const covered = {}; for (const c of L.d.commits) if (c.kind === 'ri') covered[c.type] = (covered[c.type] || 0) + c.count;
  for (const k of Object.keys(s.types)) { const free = s.types[k] - (covered[k] || 0); if (free > 0) { const od = free * TYPES[k].p * HPM; out.push({ type: k, count: free, od, saving: od * COMMIT.ri[1].none }); } }
  return { steady: s, ri: out, spHourly: Math.max(0, r2(s.hourly * 0.8)), coverage: cov.coverage };
}
function findings(L) {
  const d = L.d, c = costs(L), o = []; const f = (sev, t, w, route) => o.push({ sev, t, w, route });
  const a = allocate(L); const un = a.unallocRatio; const comp = compliance(d);
  if (un > 0.1) f('haute', `${pct(un)} de la facture n'est attribuable à personne`, `${comp.bad.length} ressources sur ${comp.total} ne respectent pas le balisage : impossible de facturer ou de responsabiliser.`, 'tags');
  if (!d.budgets.length) f('haute', 'Aucun budget : personne ne sera prévenu d\'une dérive', 'Un budget sans alerte vaut mieux que rien, un budget avec alerte prévisionnelle vaut mieux qu\'une mauvaise surprise le 30.', 'budgets');
  const orph = d.res.filter(r => r.type === 'disk' && !r.attach); if (orph.length) f('moyenne', `${orph.length} volumes orphelins (${num(orph.reduce((x, y) => x + y.gb, 0))} Go)`, 'Facturés au même tarif qu\'un volume utilisé.', 'advisor');
  const ips = d.res.filter(r => r.type === 'ip' && !r.attach); if (ips.length) f('basse', `${ips.length} adresses IPv4 publiques inutilisées`, 'Chaque adresse coûte ≈ 3,65 € par mois, utilisée ou non.', 'advisor');
  const eg = d.res.filter(r => r.egress > 5000 && !r.cdn); eg.forEach(r => f('haute', `${r.name} : ${num(r.egress)} Go/mois sortent à plein tarif`, `≈ ${eur(r.egress * EGR, 0)} par mois : le CDN ou un cache réduit le Go sortant de plus de moitié.`, 'advisor'));
  const lg = d.res.filter(r => r.type === 'logs' && r.verbose); lg.forEach(r => f('moyenne', `${r.name} journalise en debug`, `${num(r.ingest)} Go ingérés par mois, soit ≈ ${eur(r.ingest * 0.55, 0)} d'ingestion.`, 'advisor'));
  if (c.stat.eligible > 0 && c.stat.coverage < 0.3) f('moyenne', `Couverture d'engagement faible : ${pct(c.stat.coverage)}`, 'Une charge stable tourne au tarif plein alors qu\'une réservation ou un plan d\'économies la rendrait ≈ 35 % moins chère.', 'commit');
  for (const x of c.stat.ri.concat(c.stat.sp)) if (x.util < 0.9) f('haute', `Engagement ${x.id} utilisé à ${pct(x.util)}`, 'Vous payez un engagement que votre usage ne consomme pas.', 'commit');
  const pl = placement(L); if (pl.length) f('haute', `${pl.length} ressource${pl.length > 1 ? 's' : ''} mal placée${pl.length > 1 ? 's' : ''}`, pl.slice(0, 2).map(p => `${p.res.name} : ${p.why}`).join(' ; '), 'gov');
  const pub = d.res.filter(r => r.type === 'bucket' && r.pub && r.dataClass !== 'public'); pub.forEach(r => f('haute', `${r.name} est exposé publiquement`, 'Compartiment accessible à tous alors que son contenu n\'est pas classé public.', 'gov'));
  return o;
}
function savingsSummary(L) {
  const rs = recs(L); const by = {}; for (const r of rs) { by[r.kind] = by[r.kind] || { kind: r.kind, n: 0, saving: 0 }; by[r.kind].n++; by[r.kind].saving += r.saving; }
  const total = rs.reduce((a, r) => a + r.saving, 0); const run = costs(L).total; return { items: Object.values(by).sort((a, b) => b.saving - a.saving), total, ratio: run ? total / run : 0, count: rs.length };
}
const TRANSFER = [
  ['Entrée depuis Internet', 0, 'Gratuit : le cloud ne facture jamais l\'entrée.'],
  ['Même zone de disponibilité (IP privée)', 0, 'Gratuit si les deux ressources utilisent l\'adresse privée.'],
  ['Entre deux zones de la même région', 0.01, 'Par Go et par sens : une application bavarde entre zones paie deux fois.'],
  ['Entre deux régions', 0.02, 'Réplication multirégion, sauvegardes distantes.'],
  ['Sortie via CDN', 0.04, 'Tarif réduit et cache : la 2ᵉ requête ne sort plus du cloud.'],
  ['Sortie directe vers Internet', EGR, 'Premier palier (jusqu\'à 10 To par mois) ; dégressif au-delà.'],
  ['Via une liaison dédiée (Direct Connect, ExpressRoute)', 0.025, 'Port facturé à l\'heure en plus, utile au-delà de quelques To par mois.'],
];
CL.TRANSFER = TRANSFER; CL.TVA = TVA;
const egressCost = (gb, path) => gb * (TRANSFER[path] ? TRANSFER[path][1] : EGR);
function forecastSeries(L) {
  const d = L.d; const c = costs(L); return d.hist.map(h => ({ m: h.m, total: h.total, fc: false })).concat([{ m: '2026-11', total: c.total, fc: true, mtd: c.lines.reduce((a, l) => a + CL.mtdOf(l, d), 0) }]);
}
function dataClassReport(L) {
  const by = {}; for (const r of L.d.res) { if (!['bucket', 'db', 'logs'].includes(r.type)) continue; const k = r.dataClass; const o = by[k] = by[k] || { cls: k, items: [] }; o.items.push(r); }
  return Object.values(by);
}
const MATURITY = [
  ['Inform', 'Voir : facture détaillée, tags, allocation, tableaux de bord partagés. Sans cela, personne ne se sent concerné.'],
  ['Optimize', 'Agir : rightsizing, nettoyage, planification, engagements, stockage et transferts. Les gains rapides viennent d\'ici.'],
  ['Operate', 'Tenir : budgets, alertes, revues mensuelles, garde-fous automatiques, objectifs d\'économie unitaire.'],
];
CL.MATURITY = MATURITY; CL.MOIS = MOIS;
Object.assign(CL, { invoice, invoiceCsv, steady, priceCompare, commitSim, reservationAdvice, findings, savingsSummary, egressCost, forecastSeries, dataClassReport });
CL.api.findings = findings; CL.api.steady = steady; CL.api.commitSim = commitSim; CL.api.savings = savingsSummary;
if (typeof module !== 'undefined') module.exports = CL;
})(typeof window !== 'undefined' ? window : globalThis);
