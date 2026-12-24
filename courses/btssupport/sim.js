/* Uptime · Le centre de services (BTS SIO SISR) — moteur de la console de gestion de parc et d'assistance de type GLPI, en français.
   Copie du moteur de btsparc, sans l'inventaire automatique ni les licences. Sans DOM : le monde de départ est dans sim-data.js,
   l'assistance (tickets, délais, appels, base de connaissances) dans sim-tickets.js, les PC à dépanner dans sim-win.js, les écrans dans console*.js.
   Règle du moteur : toute modification passe par X.act(L, op, args), qui l'écrit dans L.ops ; restaurer, c'est recréer la mission et rejouer ce journal. */
(function (G) {
'use strict';
const X = G.CSU = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const p2 = n => String(n).padStart(2, '0');
const num = (x, dec = 0) => { const v = +x || 0; const [i, d] = Math.abs(v).toFixed(dec).split('.'); return (v < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + d : ''); };
const eur = x => num(x, Math.abs((+x || 0) % 1) > 0.001 ? 2 : 0) + ' €';
// accepte « 1 049,90 € » comme « 1049.9 » ; NaN si ce n'est pas un nombre
const parseNum = s => { if (typeof s === 'number') return s; const t = String(s == null ? '' : s).replace(/[\s  €]/g, '').replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? +t : NaN; };
class GpError extends Error { constructor(m) { super(m); this.gp = true; } }
const err = m => { throw new GpError(m); };
// numéros de série de démonstration : toujours les mêmes d'un chargement à l'autre
const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const serialGen = seed => { const r = rng(seed), abc = 'BCDFGHJKLMNPQRSTVWXYZ123456789'; return (pre, n) => { let o = pre; while (o.length < pre.length + n) o += abc[Math.floor(r() * abc.length)]; return o; }; };

// ---------------------------------------------------------------- dates : chaînes AAAA-MM-JJ, affichées JJ/MM/AAAA
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  n: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; },
  s: n => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  ok: s => { const n = DT.n(s); return !isNaN(n) && DT.s(n) === s; },
  add: (s, k) => DT.s(DT.n(s) + k),
  addM: (s, k) => { const [y, m, d] = s.split('-').map(Number); const t = y * 12 + (m - 1) + k; const Y = Math.floor(t / 12), M = t - Y * 12; return `${Y}-${p2(M + 1)}-${p2(Math.min(d, new Date(Date.UTC(Y, M + 1, 0)).getUTCDate()))}`; },
  diff: (a, b) => DT.n(b) - DT.n(a),
  fr: s => { if (!DT.ok(s)) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; },
  long: s => { if (!DT.ok(s)) return ''; const [y, m, d] = s.split('-').map(Number); return `${DAYS[new Date(DT.n(s) * 864e5).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; },
  parse: v => { const t = String(v || '').trim(); if (DT.ok(t)) return t; const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t); if (!m) return ''; const s = `${m[3]}-${p2(m[2])}-${p2(m[1])}`; return DT.ok(s) ? s : ''; },
};
X.util = { clone, esc, norm, num, eur, parseNum, DT, err, serialGen, p2 };
X.Err = GpError;

// ===================================================================== vocabulaire de l'outil (listes fermées)
// Types d'éléments du menu Parc : [pluriel, singulier, icône, page du vrai produit, types proposés]
X.ITEMTYPES = {
  Computer: ['Ordinateurs', 'Ordinateur', 'pc', 'computer', ['Fixe', 'Portable', 'Caisse', 'Serveur']],
  Monitor: ['Moniteurs', 'Moniteur', 'screen', 'monitor', ['Écran 24 pouces', 'Écran 27 pouces']],
  NetworkEquipment: ['Matériels réseau', 'Matériel réseau', 'net', 'networkequipment', ['Commutateur', 'Borne Wi-Fi']],
  Peripheral: ['Périphériques', 'Périphérique', 'plug', 'peripheral', ['Lecteur de codes-barres', 'Station d\'accueil']],
  Printer: ['Imprimantes', 'Imprimante', 'printer', 'printer', ['Laser', 'Ticket de caisse', 'Étiquettes']],
  Phone: ['Téléphones', 'Téléphone', 'phone', 'phone', ['Smartphone', 'Téléphone IP']],
};
X.isItem = t => t in X.ITEMTYPES;
X.STATUSES = ['En stock', 'En service', 'En réparation', 'Retour fournisseur', 'À localiser', 'En attente d\'effacement', 'Réformé', 'Volé ou perdu'];
X.STATUS_OUT = ['Réformé', 'Volé ou perdu'];
X.STATUS_HELP = {
  'En stock': 'Prêt à servir, rangé, attribué à personne', 'En service': 'Utilisé en ce moment par une personne ou un service', 'En réparation': 'Parti chez le réparateur, il reviendra',
  'Retour fournisseur': 'Rendu au vendeur : non conforme, erreur ou panne à la livraison', 'À localiser': 'Dans l\'outil, mais introuvable sur place : une recherche est en cours',
  'En attente d\'effacement': 'Rendu par son utilisateur, il contient encore des données', 'Réformé': 'Sorti du parc, preuve d\'effacement ou de destruction rattachée', 'Volé ou perdu': 'Sorti du parc, déclaration rattachée',
};
X.DOC_CATS = ['Référentiel', 'Relevé', 'Facture', 'Devis', 'Bon de livraison', 'Contrat', 'Courrier', 'Certificat d\'effacement', 'Bordereau DEEE', 'Charte et procédures', 'Rapport'];
X.SUP_TYPES = ['Constructeur', 'Éditeur', 'Grossiste', 'Revendeur', 'Intégrateur', 'Mainteneur', 'Loueur', 'Hébergeur', 'Opérateur télécom', 'Reconditionneur'];
X.CONTRACT_TYPES = ['Maintenance', 'Support', 'Location', 'Prestation de service', 'Abonnement'];
X.CONTRACT_STATES = ['En cours', 'Résiliation envoyée', 'Résilié'];
X.RENEWALS = ['Jamais', 'Tacite', 'Expresse'];
X.ALERTS = ['Aucune', 'Fin', 'Préavis', 'Fin + Préavis'];
X.ENTITY = 'Entité racine';

// ===================================================================== lectures
const Q = X.q = {
  asset: (L, id) => L.assets.find(a => a.id === +id),
  byName: (L, n, it) => L.assets.find(a => !a.del && norm(a.name) === norm(n) && (!it || a.it === it)),
  allByName: (L, n) => L.assets.filter(a => norm(a.name) === norm(n)),
  bySerial: (L, s) => L.assets.filter(a => !a.del && a.serial === s),
  alive: (L, it) => L.assets.filter(a => !a.del && (!it || a.it === it)),
  user: (L, login) => L.users.find(u => u.login === login),
  supplier: (L, id) => L.suppliers.find(s => s.id === +id),
  supByName: (L, n) => L.suppliers.find(s => norm(s.name) === norm(n)),
  contract: (L, id) => L.contracts.find(c => c.id === +id),
  doc: (L, id) => L.docs.find(d => d.id === +id),
  ticketsOf: (L, t, id) => L.tickets.filter(k => k.items.some(i => i.t === t && i.id === +id)),
  kb: (L, id) => L.kb.find(k => k.id === +id),
  ticket: (L, id) => L.tickets.find(t => t.id === +id),
  docsOf: (L, t, id) => L.docs.filter(d => d.links.some(k => k.t === t && k.id === +id)),
  contractsOf: (L, id) => L.contracts.filter(c => c.items.includes(+id)),
};
X.userName = (L, login) => (login ? (Q.user(L, login) || { name: login }).name : '');
X.supName = (L, id) => (id ? (Q.supplier(L, id) || { name: '' }).name : '');
// nom et adresse interne de n'importe quel objet lié (document, ticket…)
X.label = (L, t, id) => { const o = X.isItem(t) ? Q.asset(L, id) : t === 'Contract' ? Q.contract(L, id) : t === 'Supplier' ? Q.supplier(L, id) : null; return o ? o.name : '#' + id; };
X.kind = t => X.isItem(t) ? X.ITEMTYPES[t][1] : ({ Contract: 'Contrat', Supplier: 'Fournisseur' })[t] || t;
X.linkRoute = (t, id) => X.isItem(t) ? 'asset/' + id : t.toLowerCase() + '/' + id;

// ===================================================================== champs des fiches, colonnes des listes et recherche
const F = (k, t, type, get, o = {}) => Object.assign({ k, t, type, get }, o);
X.FIELDS = [
  F('name', 'Nom', 'text', a => a.name, { edit: 'text' }),
  F('status', 'Statut', 'select', a => a.status, { opts: () => X.STATUSES, edit: 'status', mass: 1 }),
  F('loc', 'Lieu', 'select', a => a.loc, { opts: L => L.locations, edit: 'loc', mass: 1 }),
  F('mfr', 'Fabricant', 'text', a => a.mfr, { edit: 'text' }),
  F('model', 'Modèle', 'text', a => a.model, { edit: 'text' }),
  F('type', 'Type', 'text', a => a.type, { edit: 'type' }),
  F('serial', 'Numéro de série', 'text', a => a.serial, { edit: 'text' }),
  F('inv', 'Numéro d\'inventaire', 'text', a => a.inv, { edit: 'text' }),
  F('user', 'Utilisateur', 'text', (a, L) => X.userName(L, a.user), { edit: 'user', mass: 1 }),
  F('group', 'Groupe', 'text', a => a.group, { edit: 'text', mass: 1 }),
  F('contact', 'Usager', 'text', a => a.contact || ''),
  F('os', 'Système d\'exploitation - Nom', 'text', a => a.os || '', { only: 'Computer' }),
  F('ram', 'Mémoire (Go)', 'number', a => a.ram || '', { only: 'Computer' }),
  F('lastInv', 'Date du dernier inventaire', 'date', a => a.lastInv || '', { only: 'Computer' }),
  F('ic.supplier', 'Fournisseur', 'text', (a, L) => X.supName(L, a.ic.supplier), { edit: 'supplier', mass: 1, ic: 1 }),
  F('ic.order', 'Numéro de commande', 'text', a => a.ic.order, { edit: 'text', mass: 1, ic: 1 }),
  F('ic.bl', 'Bon de livraison', 'text', a => a.ic.bl, { edit: 'text', mass: 1, ic: 1 }),
  F('ic.invoice', 'Numéro de facture', 'text', a => a.ic.invoice, { edit: 'text', mass: 1, ic: 1 }),
  F('ic.buy', 'Date d\'achat', 'date', a => a.ic.buy, { edit: 'date', mass: 1, ic: 1 }),
  F('ic.use', 'Date de mise en service', 'date', a => a.ic.use, { edit: 'date', mass: 1, ic: 1 }),
  F('ic.value', 'Valeur', 'number', a => a.ic.value, { edit: 'number', mass: 1, ic: 1 }),
  F('ic.wStart', 'Date de début de garantie', 'date', a => a.ic.wStart, { edit: 'date', mass: 1, ic: 1 }),
  F('ic.wMonths', 'Durée de garantie (mois)', 'number', a => a.ic.wMonths, { edit: 'number', mass: 1, ic: 1 }),
  F('wEnd', 'Date d\'expiration de la garantie', 'date', a => X.wEnd(a.ic), { ic: 1 }),
  F('ic.decom', 'Date de réforme', 'date', a => a.ic.decom, { edit: 'date', mass: 1, ic: 1 }),
  F('comment', 'Commentaires', 'text', a => a.comment, { edit: 'text' }),
];
X.field = k => X.FIELDS.find(f => f.k === k);
X.fieldsOf = it => X.FIELDS.filter(f => !f.only || f.only === it);
X.COLS = { Computer: ['name', 'status', 'mfr', 'serial', 'type', 'model', 'os', 'loc', 'user', 'lastInv'], '*': ['name', 'status', 'mfr', 'serial', 'type', 'model', 'loc', 'inv'] };
X.OPS = {
  text: [['contains', 'contient'], ['notcontains', 'ne contient pas'], ['is', 'est']],
  select: [['is', 'est'], ['isnot', 'n\'est pas']],
  date: [['before', 'avant'], ['after', 'après'], ['is', 'est']],
  number: [['is', 'est'], ['lt', 'inférieur à'], ['gt', 'supérieur à']],
};
function critMatch(L, a, c) {
  const f = X.field(c.f); if (!f) return true;
  const op = c.op || X.OPS[f.type][0][0], v = String(f.get(a, L) == null ? '' : f.get(a, L)), want = String(c.v == null ? '' : c.v);
  if (op === 'before' || op === 'after') { const d = DT.parse(want); return !d || (!!v && (op === 'before' ? v < d : v > d)); }
  if (op === 'lt' || op === 'gt') { const n = parseNum(want); return !isNaN(n) && v !== '' && (op === 'lt' ? +v < n : +v > n); }
  if (op === 'is' || op === 'isnot') { const eq = norm(v) === norm(f.type === 'date' ? DT.parse(want) : want); return op === 'is' ? eq : !eq; }
  return norm(v).includes(norm(want)) === (op === 'contains');
}
// critères appliqués de haut en bas, reliés par ET, OU ou ET PAS
X.search = (L, it, crit, o = {}) => L.assets.filter(a => a.it === it && !!a.del === !!o.trash).filter(a => {
  let res = null;
  for (const c of crit || []) { const m = critMatch(L, a, c); res = res === null ? m : c.link === 'OR' ? res || m : c.link === 'AND NOT' ? res && !m : res && m; }
  return res === null ? true : res;
});
// barre de recherche du haut
X.find = (L, q) => {
  const t = norm(q); if (t.length < 2) return [];
  const has = (...v) => v.some(x => norm(x).includes(t));
  return [
    ...L.assets.filter(a => !a.del && has(a.name, a.serial, a.inv)).map(a => [X.ITEMTYPES[a.it][1], a.name + (a.serial ? ' · ' + a.serial : ''), 'asset/' + a.id]),
    ...L.kb.filter(k => has(k.title)).map(k => ['Base de connaissances', k.title, 'kb/' + k.id]),
    ...L.contracts.filter(c => has(c.name, c.num)).map(c => ['Contrat', c.name, 'contract/' + c.id]),
    ...L.suppliers.filter(s => has(s.name)).map(s => ['Fournisseur', s.name, 'supplier/' + s.id]),
    ...L.docs.filter(d => has(d.name)).map(d => ['Document', d.name, 'document/' + d.id]),
    ...L.users.filter(u => has(u.name, u.login)).map(u => ['Utilisateur', u.name, 'user/' + u.login]),
    ...L.tickets.filter(k => has(k.title, k.id)).map(k => ['Ticket', k.id + ' · ' + k.title, 'ticket/' + k.id]),
  ].slice(0, 12);
};

// ===================================================================== calculs : garantie, contrats, logiciels, licences, qualité
X.blankIC = () => ({ supplier: '', order: '', bl: '', invoice: '', buy: '', use: '', value: '', wStart: '', wMonths: '', decom: '' });
X.wEnd = ic => ic && DT.ok(ic.wStart) && +ic.wMonths > 0 ? DT.add(DT.addM(ic.wStart, +ic.wMonths), -1) : '';
/* Échéances d'un contrat, à la date du jour.
   end : dernier jour de la période initiale ; curEnd : dernier jour de la période en cours (reconductions tacites comprises) ;
   deadline : dernier jour pour dénoncer ; lvl : ok | warn | ko | done | none ; state : phrase affichée dans les listes. */
X.contractInfo = (L, c) => {
  const o = { end: '', curEnd: '', deadline: '', renewed: 0, lvl: 'none', state: 'Dates à compléter', missing: true };
  if (!DT.ok(c.begin) || !(+c.duration > 0)) return o;
  o.missing = false; o.end = DT.add(DT.addM(c.begin, +c.duration), -1);
  const step = +c.period > 0 ? +c.period : +c.duration; let cur = o.end;
  if (c.renewal === 'Tacite' && c.status === 'En cours') while (cur < L.today) { cur = DT.add(DT.addM(DT.add(cur, 1), step), -1); o.renewed++; }
  o.curEnd = cur;
  if (+c.notice > 0) o.deadline = DT.add(DT.addM(DT.add(cur, 1), -c.notice), -1);
  const set = (lvl, state) => Object.assign(o, { lvl, state });
  if (c.status !== 'En cours') return set('done', `${c.status}, fin le ${DT.fr(cur)}`);
  if (cur < L.today) return set('ko', `Terminé depuis le ${DT.fr(cur)}`);
  if (c.renewal === 'Tacite' && o.deadline) {
    if (o.deadline < L.today) return set('ko', `Trop tard pour dénoncer (${DT.fr(o.deadline)}), engagé jusqu'au ${DT.fr(DT.add(DT.addM(DT.add(cur, 1), step), -1))}`);
    const d = DT.diff(L.today, o.deadline); return set(d <= 60 ? 'warn' : 'ok', `À dénoncer avant le ${DT.fr(o.deadline)} (${d} j)`);
  }
  const d = DT.diff(L.today, cur); return set(d <= 60 ? 'warn' : 'ok', `Se termine le ${DT.fr(cur)} (${d} j)`);
};
// ce qui manque sur une fiche d'après le référentiel : champs obligatoires et règle de nommage
X.NAMING = { Computer: /^AUR-(BTQ|BIL|CAI)-\d{2}$|^AUR-LT-\d{4}$/, Monitor: /^ECR-\d{3}$/, Printer: /^IMP-(BTQ|BIL|SIE)-\d{2}$/, NetworkEquipment: /^(SW|AP)-(BTQ|BIL|SIE)-\d{2}$/, Phone: /^TEL-\d{4}$/, Peripheral: /^LEC-\d{2}$/ };
X.gaps = a => {
  const g = []; if (X.STATUS_OUT.includes(a.status)) return g;
  if (!X.NAMING[a.it].test(a.name)) g.push('Nom hors règle');
  for (const [k, t] of [['status', 'Statut'], ['loc', 'Lieu'], ['serial', 'Numéro de série'], ['inv', 'Numéro d\'inventaire']]) if (!a[k]) g.push(t);
  return g;
};
// ===================================================================== opérations : assistants communs
const A = X.A = {};
const need = (o, what) => o || err(`${what} introuvable.`);
const req = (v, m) => { const t = String(v == null ? '' : v).trim(); if (!t) err(m); return t; };
const inList = (v, list, what) => (list.includes(v) ? v : err(`${what} inconnu : « ${v} ».`));
const dateOr = (v, what) => { const t = String(v == null ? '' : v).trim(); if (!t) return ''; return DT.parse(t) || err(`${what} : « ${t} » n'est pas une date. Écris JJ/MM/AAAA, par exemple 23/11/2026.`); };
const intOr = (v, what) => { const t = String(v == null ? '' : v).trim(); if (!t) return 0; const n = parseNum(t); return isNaN(n) || n % 1 ? err(`${what} : écris un nombre entier.`) : n; };
const hist = (L, o, f, a, b, by) => { o.h.push({ d: L.today, by: by || X.userName(L, L.me), f, o: String(a == null ? '' : a), n: String(b == null ? '' : b) }); };
X.hist = hist;

// ---------------------------------------------------------------- éléments du parc
const LOCKABLE = ['name', 'serial', 'mfr', 'model'];         // champs remplis par l'agent : une saisie à la main les verrouille
function setField(L, a, k, v) {
  const f = X.field(k); if (!f || !f.edit) err('Ce champ ne se modifie pas à la main.');
  let nv = typeof v === 'string' ? v.trim() : v == null ? '' : v;
  if (f.edit === 'date') nv = dateOr(nv, f.t);
  else if (f.edit === 'number') { if (nv !== '') { nv = parseNum(nv); if (isNaN(nv)) err(`${f.t} : écris un nombre, par exemple 1049,90.`); } }
  else if (f.edit === 'supplier') { if (nv) nv = need(Q.supplier(L, nv) || Q.supByName(L, nv), 'Fournisseur').id; }
  else if (nv && f.edit === 'status') inList(nv, X.STATUSES, 'Statut');
  else if (nv && f.edit === 'loc') inList(nv, L.locations, 'Lieu');
  else if (nv && f.edit === 'user') { const u = Q.user(L, nv) || L.users.find(z => norm(z.name) === norm(nv)); nv = need(u, `Utilisateur « ${nv} »`).login; }
  if (k === 'name') req(nv, 'Le nom est obligatoire.');
  if (k === 'serial' && nv) { const other = L.assets.find(o => o !== a && !o.del && o.it === a.it && o.serial === nv); if (other) err(`Le numéro de série ${nv} est déjà sur la fiche ${other.name}.`); }
  const box = f.k.startsWith('ic.') ? a.ic : a, key = f.k.replace('ic.', '');
  if (String(box[key] == null ? '' : box[key]) === String(nv)) return false;
  const show = z => f.edit === 'supplier' ? X.supName(L, z) : f.edit === 'user' ? X.userName(L, z) : f.edit === 'date' ? DT.fr(z) : z;
  hist(L, a, f.t, show(box[key]), show(nv)); box[key] = nv;
  if (a.lastInv && LOCKABLE.includes(k) && !a.locks.includes(k)) a.locks.push(k);
  return true;
}
X.newAsset = o => Object.assign({ id: 0, it: 'Computer', name: '', status: '', type: '', mfr: '', model: '', serial: '', inv: '', loc: '', user: '', group: '', contact: '', comment: '', os: '', ram: '', cpu: '', disk: '', sw: '', lastInv: '', src: 'Manuel', del: false, locks: [], h: [], agent: false, probe: null }, o, { ic: Object.assign(X.blankIC(), o.ic) });
A['asset.add'] = (L, { it, fields }) => {
  if (!X.isItem(it)) err('Type d\'élément inconnu.'); const f = fields || {}; req(f.name, 'Le nom est obligatoire.');
  const a = X.newAsset({ id: L.seq.asset + 1, it }); a.name = String(f.name).trim();
  for (const [k, v] of Object.entries(f)) if (k !== 'name' && v !== '' && v != null) setField(L, a, k, v);
  a.h = []; hist(L, a, 'Création', '', 'Ajout à la main'); L.seq.asset++; L.assets.push(a); return a.id;
};
A['asset.set'] = (L, { id, patch }) => { const a = need(Q.asset(L, id), 'Élément'); const back = clone(a); let n = 0; try { for (const [k, v] of Object.entries(patch || {})) if (setField(L, a, k, v)) n++; } catch (e) { Object.assign(a, back); throw e; } return n; };
A['asset.mass'] = (L, { ids, field, value }) => { if (!(X.field(field) || {}).mass) err('Ce champ ne se modifie pas en masse.'); let n = 0; for (const id of ids || []) if (setField(L, need(Q.asset(L, id), 'Élément'), field, value)) n++; return n; };
A['asset.trash'] = (L, { ids }) => { let n = 0; for (const id of ids) { const a = need(Q.asset(L, id), 'Élément'); if (a.del) continue; a.del = true; hist(L, a, 'Corbeille', '', 'Mis à la corbeille'); n++; } return n; };
A['asset.restore'] = (L, { ids }) => { let n = 0; for (const id of ids) { const a = need(Q.asset(L, id), 'Élément'); if (!a.del) continue; a.del = false; hist(L, a, 'Corbeille', '', 'Restauré'); n++; } return n; };

// ---------------------------------------------------------------- documents (liés à n'importe quel objet)
A['doc.add'] = (L, { name, cat, text }) => { const n = req(name, 'Le nom du document est obligatoire.'); const d = { id: ++L.seq.doc, name: n, cat: cat ? inList(cat, X.DOC_CATS, 'Rubrique') : '', date: L.today, by: L.me, file: norm(n).replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/-+$/, '') + '.pdf', body: { kind: 'text', text: [text || ''] }, links: [] }; L.docs.push(d); return d.id; };
A['doc.link'] = (L, { doc, links }) => { const d = need(Q.doc(L, doc), 'Document'); let n = 0; for (const { t, id } of links || []) if (!d.links.some(k => k.t === t && k.id === +id)) { d.links.push({ t, id: +id }); n++; const a = X.isItem(t) && Q.asset(L, id); if (a) hist(L, a, 'Documents', '', d.name); } return n; };
A['doc.unlink'] = (L, { doc, t, id }) => { const d = need(Q.doc(L, doc), 'Document'); d.links = d.links.filter(k => !(k.t === t && k.id === +id)); return true; };

// ---------------------------------------------------------------- fournisseurs et contrats
A['supplier.add'] = (L, f) => { const name = req(f.name, 'Le nom est obligatoire.'); if (Q.supByName(L, name)) err('Ce fournisseur existe déjà.'); const s = { id: ++L.seq.supplier, name, type: f.type ? inList(f.type, X.SUP_TYPES, 'Type de tiers') : '', town: String(f.town || '').trim(), phone: String(f.phone || '').trim(), mail: String(f.mail || '').trim(), note: String(f.note || '').trim() }; L.suppliers.push(s); return s.id; };
A['supplier.set'] = (L, { id, patch }) => { const s = need(Q.supplier(L, id), 'Fournisseur'); if (patch.type) inList(patch.type, X.SUP_TYPES, 'Type de tiers'); if ('name' in patch) req(patch.name, 'Le nom est obligatoire.'); Object.assign(s, patch); return true; };
const contractPatch = (L, p) => {
  const o = {};
  if ('name' in p) o.name = req(p.name, 'Le nom est obligatoire.');
  for (const k of ['num', 'comment']) if (k in p) o[k] = String(p[k] || '').trim();
  if ('type' in p) o.type = p.type ? inList(p.type, X.CONTRACT_TYPES, 'Type de contrat') : '';
  if ('supplier' in p) o.supplier = p.supplier ? need(Q.supplier(L, p.supplier), 'Fournisseur').id : '';
  if ('begin' in p) o.begin = dateOr(p.begin, 'Date de début');
  for (const [k, t] of [['duration', 'Durée initiale du contrat'], ['notice', 'Préavis'], ['period', 'Période de reconduction']]) if (k in p) o[k] = intOr(p[k], t);
  if ('renewal' in p) o.renewal = inList(p.renewal, X.RENEWALS, 'Reconduction');
  if ('alert' in p) o.alert = inList(p.alert, X.ALERTS, 'Type d\'alerte');
  if ('status' in p) o.status = inList(p.status, X.CONTRACT_STATES, 'Statut');
  if ('cost' in p) { const n = p.cost === '' ? 0 : parseNum(p.cost); o.cost = isNaN(n) ? err('Coût annuel : écris un nombre.') : n; }
  return o;
};
A['contract.add'] = (L, f) => { req(f.name, 'Le nom est obligatoire.'); const c = Object.assign({ id: L.seq.contract + 1, name: '', num: '', type: '', supplier: '', begin: '', duration: 0, notice: 0, period: 0, renewal: 'Jamais', alert: 'Aucune', status: 'En cours', cost: 0, comment: '', items: [] }, contractPatch(L, f)); L.seq.contract++; L.contracts.push(c); return c.id; };
A['contract.set'] = (L, { id, patch }) => { Object.assign(need(Q.contract(L, id), 'Contrat'), contractPatch(L, patch)); return true; };
A['contract.items'] = (L, { id, add, del }) => { const c = need(Q.contract(L, id), 'Contrat'); let n = 0; for (const i of add || []) { const a = need(Q.asset(L, i), 'Élément'); if (!c.items.includes(a.id)) { c.items.push(a.id); hist(L, a, 'Contrats', '', c.name); n++; } } if (del) { const k = del.map(Number); n += c.items.filter(i => k.includes(i)).length; c.items = c.items.filter(i => !k.includes(i)); } return n; };

X.need = need; X.req = req; X.inList = inList;
X.act = (L, op, args) => { const r = X.run(L, op, args); L.ops.push([op, clone(args == null ? {} : args)]); return r; };
X.run = (L, op, args) => (A[op] || err('Opération inconnue : ' + op))(L, args == null ? {} : args);
X.see = (L, k) => { L.seen[k] = 1; };
})(typeof window !== 'undefined' ? window : globalThis);
