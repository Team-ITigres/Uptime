/* Uptime · Piloter une équipe — modèle métier (sans DOM) de l'« Espace manager » du responsable d'infrastructure d'Aurora :
   équipe, compétences et points de défaillance uniques humains, plan de formation, astreintes (planning, repos, durées
   maximales, compensation, escalade), temps et interventions, entretiens, recrutement, prestataire d'infogérance,
   reporting à la direction, arbitrage du portefeuille, conflit et risques psychosociaux.
   Toute modification passe par D.act(L, op, args) ; L est du JSON pur (snapshot = JSON.stringify).
   Droit du travail français en vigueur fin 2026 ; les références d'articles figurent dans D.REF. */
(function (G) {
'use strict';
const D = G.LD = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const r1 = x => Math.round(x * 10) / 10;
const r2 = x => Math.round((+x + (x >= 0 ? 1 : -1) * 1e-9) * 100) / 100;
const grp = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function num(x, dec = 0) { const v = +x || 0; const a = Math.abs(v).toFixed(dec); const [i, d] = a.split('.'); return (v < 0 && +a !== 0 ? '−' : '') + grp(i) + (d ? ',' + d : ''); }
const eur = x => num(x, Math.abs(x - Math.round(x)) > 0.004 ? 2 : 0) + ' €';
const parseNum = s => { if (typeof s === 'number') return s; const t = String(s == null ? '' : s).replace(/[\s  €%]/g, '').replace(',', '.').replace('−', '-'); if (t === '' || !/^-?\d*(\.\d+)?$/.test(t)) return NaN; return +t; };
const near = (a, b, tol = 0.01) => Math.abs((+a || 0) - (+b || 0)) <= tol;
class LdError extends Error { constructor(m) { super(m); this.ld = true; } }
const err = m => { throw new LdError(m); };
const need = (v, m) => { if (v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'number' && isNaN(v))) err(m); return v; };

// ---------------------------------------------------------------- dates et heures (chaînes ISO AAAA-MM-JJ et HH:MM, calcul en minutes UTC)
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOWL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DOW3 = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const DT = {
  n: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; },
  s: n => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  ok: s => { const n = DT.n(s); return !isNaN(n) && DT.s(n) === s; },
  add: (s, k) => DT.s(DT.n(s) + k),
  addMonths: (s, k) => { const [y, m, d] = s.split('-').map(Number); const t = y * 12 + (m - 1) + k; const Y = Math.floor(t / 12), M = t - Y * 12; const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate(); return `${Y}-${p2(M + 1)}-${p2(Math.min(d, last))}`; },
  diff: (a, b) => DT.n(b) - DT.n(a),
  dow: s => new Date(DT.n(s) * 864e5).getUTCDay(),
  fr: s => { if (!DT.ok(s)) return '—'; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; },
  long: s => { if (!DT.ok(s)) return '—'; const [y, m, d] = s.split('-').map(Number); return `${DOWL[DT.dow(s)]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; },
  short: s => { if (!DT.ok(s)) return '—'; const [, m, d] = s.split('-').map(Number); return `${DOW3[DT.dow(s)]} ${d}/${p2(m)}`; },
  day: s => { if (!DT.ok(s)) return '—'; const [, m, d] = s.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MONTHS[m - 1]}`; },
  range: (a, b) => { const out = []; for (let n = DT.n(a); n <= DT.n(b); n++) out.push(DT.s(n)); return out; },
  overlap: (a1, b1, a2, b2) => a1 <= b2 && a2 <= b1,
  workday: s => { const w = DT.dow(s); return w >= 1 && w <= 5; },
  monday: s => DT.add(s, -((DT.dow(s) + 6) % 7)),
};
const HM = {
  ok: s => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || '')),
  m: s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; },
  s: m => `${p2(Math.floor(((m % 1440) + 1440) % 1440 / 60))}:${p2(((m % 60) + 60) % 60)}`,
  at: (d, t) => DT.n(d) * 1440 + HM.m(t),
  dur: m => { const h = Math.floor(Math.abs(m) / 60), k = Math.abs(m) % 60; return (m < 0 ? '−' : '') + (h ? `${h} h${k ? ' ' + p2(k) : ''}` : `${k} min`); },
  fr: t => (HM.ok(t) ? t.replace(':', ' h ') : '—'),
  abs: m => { const d = DT.s(Math.floor(m / 1440)); return `${DT.short(d)} ${HM.s(m).replace(':', ' h ')}`; },
};
D.util = { clone, esc, norm, r1, r2, num, eur, parseNum, near, err, need, DT, HM, MONTHS };
D.Err = LdError;

// ===================================================================== acteurs
// [id, nom, poste, statut, entrée, éligible astreinte, équipe infra, dernier entretien professionnel]
// statut : 'fj' cadre au forfait annuel en jours (218 j) ; '35h' salarié à l'horaire collectif ; 'app' apprenti ; 'ext' prestataire.
const PEOPLE = [
  ['ql', 'Quentin Lemaire', 'Administrateur réseau et sécurité', 'fj', '2017-03-06', 1, 1, '2023-03-14'],
  ['sb', 'Sofiane Benali', 'Ingénieur réseau', 'fj', '2023-09-04', 1, 1, '2024-09-10'],
  ['nr', 'Nathalie Roux', 'Administratrice systèmes', '35h', '2019-06-03', 1, 1, '2023-05-22'],
  ['jp', 'Julien Petit', 'Administrateur identités et postes de travail', '35h', '2021-01-11', 1, 1, '2025-01-20'],
  ['lm', 'Léa Martin', 'Technicienne Service Desk', '35h', '2020-05-04', 0, 1, '2022-11-14'],
  ['hb', 'Hugo Bernard', 'Technicien Service Desk', '35h', '2024-02-05', 0, 1, '2025-01-28'],
  ['tl', 'Tom Lefèvre', 'Alternant administrateur systèmes et réseaux (BTS SIO SISR)', 'app', '2026-09-01', 0, 1, ''],
  ['bg', 'Bastien Guérin', 'Technicien Wi-Fi (Ondalis, sur site 4 jours par semaine)', 'ext', '2025-04-07', 0, 0, ''],
];
D.STATUS = { fj: 'Cadre, forfait annuel en jours (218 jours)', '35h': 'Horaire collectif, 35 heures par semaine', app: 'Contrat d\'apprentissage', ext: 'Salarié d\'Ondalis (prestataire)' };
D.OTHERS = {
  me: ['Toi', 'Responsable infrastructure'], kh: ['Karim Haddad', 'DSI, ton responsable'], gb2: ['Gérard Blanc', 'Directeur général'],
  cd: ['Claire Dubois', 'Directrice administrative et financière'], lb: ['Laura Bonnet', 'Responsable des ressources humaines'],
  mc: ['Marion Chevalier', 'RSSI'], ar: ['Antoine Renaud', 'Responsable billetterie'], ondam: ['Mélanie Faure', 'Directrice de compte Ondalis'],
  ONDA: ['Hotline Ondalis (24 h/24)', 'Centre de services du prestataire'],
};
D.who = (L, id) => { const p = L && L.people && L.people.find(x => x.id === id); if (p) return p.name; return (D.OTHERS[id] || [id || '—'])[0]; };
D.first = (L, id) => D.who(L, id).split(' ')[0];
D.person = (L, id) => L.people.find(p => p.id === id);
D.staff = L => L.people.filter(p => p.status !== 'ext');

// ===================================================================== compétences
// [id, libellé, critique, domaine d'escalade]
const SKILLS = [
  ['K1', 'Pare-feu fw01 (PA-3410, PAN-OS)', 1, 'net'], ['K2', 'Cœur de réseau et Wi-Fi du stade', 1, 'net'],
  ['K3', 'Virtualisation (VMware, migration Proxmox VE)', 1, 'sys'], ['K4', 'Sauvegardes et restauration', 1, 'sys'],
  ['K5', 'Active Directory et Entra ID', 1, 'id'], ['K6', 'Intune et postes de travail', 0, 'id'],
  ['K7', 'Supervision Centreon (mon01)', 0, 'sys'], ['K8', 'Billetterie et contrôle d\'accès', 1, 'app'],
  ['K9', 'Linux (web01, bastion)', 0, 'sys'], ['K10', 'Scripts (PowerShell, Bash)', 0, 'sys'],
];
D.LEVELS = ['0 · aucune', '1 · notions', '2 · autonome', '3 · référent'];
const MATRIX0 = {
  ql: { K1: 3, K2: 3, K3: 1, K4: 0, K5: 1, K6: 0, K7: 2, K8: 1, K9: 2, K10: 2 },
  sb: { K1: 1, K2: 2, K3: 0, K4: 0, K5: 0, K6: 0, K7: 2, K8: 0, K9: 2, K10: 1 },
  nr: { K1: 0, K2: 0, K3: 3, K4: 3, K5: 2, K6: 1, K7: 2, K8: 0, K9: 3, K10: 3 },
  jp: { K1: 0, K2: 0, K3: 1, K4: 1, K5: 3, K6: 3, K7: 1, K8: 0, K9: 1, K10: 2 },
  lm: { K1: 0, K2: 0, K3: 0, K4: 0, K5: 1, K6: 2, K7: 1, K8: 2, K9: 0, K10: 0 },
  hb: { K1: 0, K2: 0, K3: 0, K4: 0, K5: 1, K6: 2, K7: 0, K8: 1, K9: 0, K10: 0 },
  tl: { K1: 0, K2: 1, K3: 1, K4: 1, K5: 1, K6: 1, K7: 1, K8: 0, K9: 1, K10: 1 },
};
D.skill = id => { const s = SKILLS.find(x => x[0] === id); return s ? { id: s[0], t: s[1], crit: !!s[2], dom: s[3] } : null; };
D.SKILLS = SKILLS.map(s => D.skill(s[0]));
D.lvl = (L, pid, kid) => ((L.matrix[pid] || {})[kid] || 0);
// Un point de défaillance unique humain : compétence critique maîtrisée en autonomie (niveau 2 ou plus) par moins de deux salariés permanents.
D.holders = (L, kid) => D.staff(L).filter(p => p.status !== 'app' && D.lvl(L, p.id, kid) >= 2).map(p => p.id);
D.isSpof = (L, kid) => D.skill(kid).crit && D.holders(L, kid).length < 2;
D.spofs = L => D.SKILLS.filter(k => D.isSpof(L, k.id)).map(k => k.id);
// mesures transitoires crédibles en attendant la fin de la montée en compétence
D.MITIG = [
  ['support', 'Contrat de support éditeur actif, numéro et identifiants dans le coffre-fort', ['K1', 'K3', 'K8']],
  ['runbook', 'Procédure écrite et testée par une autre personne (restauration pas à pas)', ['K1', 'K3', 'K4', 'K5', 'K8']],
  ['vault', 'Secrets d\'administration déposés dans le coffre-fort d\'équipe (accès tracé)', ['K1', 'K3', 'K4', 'K5', 'K8']],
  ['ondalis', 'Escalade vers la hotline Ondalis prévue au contrat', ['K2']],
  ['hope', 'Demander au référent de rester joignable pendant ses congés', ['K1', 'K3', 'K4', 'K5', 'K8']],
  ['freeze', 'Interdire toute absence simultanée du référent et de son remplaçant', []],
];
D.mitigOk = (kid, m) => { const x = D.MITIG.find(y => y[0] === m); return !!x && x[2].includes(kid) && m !== 'hope'; };

// ---------------------------------------------------------------- catalogue de formations (prix HT, sessions inter-entreprises)
// [id, intitulé, compétence, coût HT, jours, niveau requis, niveau visé, sessions (date de début), type]
const TRAININGS = [
  ['EDU210', 'Palo Alto Networks EDU-210 : Firewall Essentials, configuration et administration (centre agréé)', 'K1', 3600, 5, 1, 2, ['2027-01-25', '2027-03-08', '2027-05-17'], 'Inter-entreprises'],
  ['EDU330', 'Palo Alto Networks EDU-330 : dépannage avancé du pare-feu', 'K1', 3200, 3, 2, 3, ['2027-02-15', '2027-06-07'], 'Inter-entreprises'],
  ['PVE', 'Proxmox VE : installation, administration et haute disponibilité (partenaire Proxmox)', 'K3', 2100, 3, 1, 2, ['2027-02-01', '2027-04-12'], 'Inter-entreprises'],
  ['BKPBIN', 'Binômage sauvegardes avec Nathalie et exercice de restauration complet (4 demi-journées)', 'K4', 0, 2, 1, 2, [], 'Interne'],
  ['BIL', 'Éditeur de billetterie : administration du contrôle d\'accès (1 jour)', 'K8', 950, 1, 1, 2, ['2027-02-22', '2027-05-31'], 'Éditeur'],
  ['AZ104', 'Microsoft Azure Administrator (AZ-104), 4 jours et examen', null, 2600, 4, 0, 0, ['2027-03-15'], 'Inter-entreprises'],
  ['ITILF', 'ITIL Foundation, 2 jours et examen', null, 1350, 2, 0, 0, ['2027-02-08', '2027-04-19'], 'Inter-entreprises'],
  ['LINUX', 'Administration Linux avancée (Debian), 4 jours', 'K9', 2400, 4, 1, 2, ['2027-03-22'], 'Inter-entreprises'],
];
D.training = id => { const t = TRAININGS.find(x => x[0] === id); return t ? { id: t[0], t: t[1], skill: t[2], cost: t[3], days: t[4], req: t[5], to: t[6], sessions: t[7], kind: t[8] } : null; };
D.TRAININGS = TRAININGS.map(t => D.training(t[0]));
D.TRAIN_BUDGET = 8000;            // ligne B20 du budget 2027 : formation et certifications de l'équipe
D.TRAIN_DEADLINE = '2027-06-30';  // avant la reprise de la saison et la fin de la migration
D.trainEnd = it => { const t = D.training(it.tid); let d = it.date, k = 1; while (k < t.days) { d = DT.add(d, 1); if (DT.workday(d)) k++; } return d; };
D.trainCost = L => L.training.items.reduce((s, i) => s + D.training(i.tid).cost, 0);
// niveau projeté : niveau actuel, relevé par les formations planifiées au plus tard à l'échéance
D.projLvl = (L, pid, kid) => { let v = D.lvl(L, pid, kid); for (const i of L.training.items) { const t = D.training(i.tid); if (i.pid === pid && t.skill === kid && !i.done && i.date <= D.TRAIN_DEADLINE && v >= t.req) v = Math.max(v, t.to); } return v; };
D.projHolders = (L, kid) => D.staff(L).filter(p => p.status !== 'app' && D.projLvl(L, p.id, kid) >= 2).map(p => p.id);
D.covered = (L, kid) => D.projHolders(L, kid).length >= 2;

// ===================================================================== congés et absences
// [id, salarié, du, au, type, état]
const LEAVES = [
  ['A01', 'jp', '2027-01-18', '2027-01-22', 'Congés payés', 'Validé'],
  ['A02', 'nr', '2027-02-08', '2027-02-12', 'Congés payés', 'Validé'],
  ['A03', 'ql', '2027-02-22', '2027-02-26', 'Congés payés', 'Validé'],
  ['A04', 'sb', '2027-03-08', '2027-03-12', 'Congés payés', 'Validé'],
  ['A05', 'hb', '2027-01-04', '2027-01-08', 'Congés payés', 'Validé'],
  ['A06', 'tl', '2027-01-25', '2027-02-05', 'Période en centre de formation', 'Validé'],
];
// une absence couvre aussi le week-end qui la suit lorsqu'elle se termine un vendredi (pas de retour avant le lundi)
D.leaveEnd = a => (DT.dow(a.to) === 5 ? DT.add(a.to, 2) : a.to);
D.absentOn = (L, pid, d) => L.leaves.some(a => a.pid === pid && a.state === 'Validé' && d >= a.from && d <= D.leaveEnd(a));
D.absentDuring = (L, pid, from, to) => L.leaves.filter(a => a.pid === pid && a.state === 'Validé' && DT.overlap(a.from, D.leaveEnd(a), from, to));

// ===================================================================== astreintes
// Semaine d'astreinte : du lundi 8 h au lundi suivant 8 h, en dehors de la plage ouvrée (8 h – 18 h du lundi au vendredi).
D.ONCALL_HOURS = 168 - 5 * 10;    // 118 heures d'astreinte par semaine complète
D.ONCALL_FORFAIT_MIN = 180;       // accord d'entreprise Aurora (2024) : 180 € brut par semaine complète
D.NOTICE_DAYS = 15;               // délai de prévenance de la programmation individuelle
const WEEKS = [
  ['S02', '2027-01-11', 'T1'], ['S03', '2027-01-18', 'T1'], ['S04', '2027-01-25', 'T1'], ['S05', '2027-02-01', 'T1'],
  ['S06', '2027-02-08', 'T1'], ['S07', '2027-02-15', 'T1'], ['S08', '2027-02-22', 'T1'], ['S09', '2027-03-01', 'T1'],
  ['S15', '2027-04-12', 'T2'], ['S16', '2027-04-19', 'T2'], ['S17', '2027-04-26', 'T2'], ['S18', '2027-05-03', 'T2'],
];
const DRAFT_T1 = { S02: 'ql', S03: 'jp', S04: 'tl', S05: 'sb', S06: 'nr', S07: 'bg', S08: 'ql', S09: 'ql' };
const PLAN_T2 = { S15: 'sb', S16: 'nr', S17: 'jp', S18: 'ql' };
D.weekEnd = w => DT.add(w.from, 6);
D.ESC_DOMAINS = [['net', 'Réseau et pare-feu', ['K1', 'K2']], ['sys', 'Systèmes, virtualisation et sauvegardes', ['K3', 'K4']], ['id', 'Identités (AD, Entra ID)', ['K5']], ['wifi', 'Wi-Fi du stade (périmètre Ondalis)', []]];
D.INTERV_OPTS = [['tte', 'Temps de travail effectif, rémunéré ou récupéré en plus du forfait'], ['forfait', 'Couvertes par le forfait d\'astreinte'], ['none', 'Non décomptées (bénévolat)']];
// contrôle d'une semaine : renvoie la liste des anomalies (texte)
D.weekIssues = function (L, w) {
  const out = []; const ws = L.oncall.weeks; const k = ws.indexOf(w);
  if (!w.pid) { out.push('Semaine non couverte'); return out; }
  const p = D.person(L, w.pid);
  if (!p) out.push('Personne inconnue');
  else if (p.status === 'ext') out.push(`${p.name} est salarié d'Ondalis : l'intégrer à l'astreinte interne caractérise un lien de subordination (prêt de main-d'œuvre illicite)`);
  else if (p.status === 'app') out.push(`${p.name} est apprenti : la politique d'Aurora exclut les apprentis de l'astreinte, qui suppose d'agir seul la nuit`);
  else if (!p.oncall) out.push(`${p.name} n'est pas habilité(e) à l'astreinte d'infrastructure`);
  if (p && D.absentDuring(L, w.pid, w.from, D.weekEnd(w)).length) out.push(`${p.name} est absent(e) pendant cette semaine`);
  const prev = ws[k - 1], next = ws[k + 1];
  const adj = x => x && x.pid === w.pid && DT.diff(x.from, w.from) === 7 || x && x.pid === w.pid && DT.diff(w.from, x.from) === 7;
  if (adj(prev) || adj(next)) out.push('Deux semaines consécutives pour la même personne (interdit par l\'accord : une semaine sur deux au plus)');
  const q = ws.filter(x => x.q === w.q && x.pid === w.pid).length;
  if (q > 2) out.push(`${q} semaines sur le trimestre pour la même personne (deux au plus, par équité)`);
  return out;
};
D.quarterIssues = (L, q) => L.oncall.weeks.filter(w => w.q === q).map(w => [w, D.weekIssues(L, w)]).filter(x => x[1].length);
D.escIssues = function (L) {
  const e = L.oncall.esc, out = [];
  for (const [k, t, sk] of D.ESC_DOMAINS) {
    const v = e.n2[k];
    if (!v) { out.push(`${t} : aucun niveau 2`); continue; }
    if (k === 'wifi') { if (v !== 'ONDA') out.push(`${t} : l'escalade passe par la hotline contractuelle d'Ondalis, jamais par un technicien nommément désigné`); continue; }
    const p = D.person(L, v);
    if (!p || p.status === 'ext' || p.status === 'app') out.push(`${t} : ${D.who(L, v)} ne peut pas être niveau 2`);
    else if (!sk.some(s => D.lvl(L, v, s) >= 2)) out.push(`${t} : ${p.name} n'est pas autonome sur ce domaine`);
  }
  if (e.n3 !== 'kh') out.push('Niveau 3 (décision, communication de crise) : le DSI doit être désigné');
  return out;
};
D.compIssues = function (L) {
  const c = L.oncall.comp, out = [];
  const f = parseNum(c.forfait);
  if (isNaN(f) || f <= 0) out.push('Aucune compensation de l\'astreinte : elle est obligatoire, en argent ou en repos (art. L. 3121-9)');
  else if (f < D.ONCALL_FORFAIT_MIN) out.push(`Forfait inférieur au minimum de l'accord d'entreprise (${D.ONCALL_FORFAIT_MIN} € brut par semaine)`);
  if (c.interv !== 'tte') out.push('Les interventions sont du temps de travail effectif : elles s\'ajoutent au forfait');
  if (c.trajet !== true) out.push('Le trajet aller-retour vers le site pendant une astreinte fait partie de l\'intervention');
  return out;
};

// ===================================================================== temps de travail et interventions (janvier 2027)
// journées planifiées ou réalisées : [salarié, du, au (jours ouvrés), début, fin, pause en minutes]
const DAYS = [
  ['sb', '2027-01-18', '2027-01-22', '09:00', '17:30', 60], ['sb', '2027-01-25', '2027-01-29', '09:00', '17:30', 60], ['sb', '2027-02-01', '2027-02-05', '09:00', '17:30', 60],
  ['nr', '2027-01-25', '2027-01-29', '08:30', '16:30', 60], ['nr', '2027-02-01', '2027-02-05', '08:30', '16:30', 60],
  ['ql', '2027-01-11', '2027-01-15', '08:45', '17:45', 75], ['ql', '2027-02-01', '2027-02-05', '08:45', '17:45', 75],
];
// interventions relevées par l'application d'astreinte : [id, salarié, date, motif, segments [type, début, fin]]
// Le relevé brut ne décompte pas les trajets (paramétrage hérité) : c'est à corriger.
const INTERV = [
  ['IV-01', 'sb', '2027-01-19', 'Alerte Centreon : tunnel IPsec du site de la boutique tombé, relancé à distance', [['remote', '20:15', '20:50']]],
  ['IV-02', 'sb', '2027-01-23', 'Commutateur de la tribune Ouest hors ligne avant le match du samedi : redémarrage sur site, remplacement d\'un module optique', [['remote', '01:50', '02:30'], ['trajet', '02:30', '03:05'], ['site', '03:05', '05:20'], ['trajet', '05:20', '05:55']]],
  ['IV-03', 'sb', '2027-01-24', 'Vérification post-incident et clôture de la crise avec Ondalis', [['remote', '20:00', '21:30']]],
  ['IV-04', 'nr', '2027-01-28', 'Restauration de la VM de la billetterie avant l\'ouverture des ventes du vendredi', [['trajet', '18:10', '18:30'], ['site', '18:30', '21:50'], ['trajet', '21:50', '22:15']]],
  ['IV-05', 'nr', '2027-01-31', 'Datastore saturé sur l\'hôte esx02 : extension et migration de deux VM', [['remote', '19:30', '20:10'], ['trajet', '20:10', '20:35'], ['site', '20:35', '22:45'], ['trajet', '22:45', '23:10']]],
];
D.SEG = { remote: 'À distance', site: 'Sur site', trajet: 'Trajet' };
D.COMP_OPTS = [
  ['hs', 'Heures supplémentaires majorées (25 % de la 36e à la 43e heure, 50 % au-delà)', ['35h']],
  ['rcr', 'Repos compensateur de remplacement équivalent (1 h 15 par heure)', ['35h']],
  ['demi', 'Demi-journée de repos par intervention de nuit (accord forfait jours)', ['fj']],
  ['forfait', 'Rien de plus : couvert par le forfait d\'astreinte', []],
  ['none', 'Aucune compensation', []],
];
D.ACK_OPTS = [
  ['rh', 'Signaler à RH pour régularisation (dérogation, information de l\'inspection du travail) et rappeler la règle d\'escalade'],
  ['recup', 'Demander au salarié de récupérer sur son temps personnel, sans trace écrite'],
  ['none', 'Aucune action : c\'était une urgence, la loi le permet'],
];
// intervalles de travail effectif d'un salarié : [début, fin] en minutes absolues, avec source
D.workIntervals = function (L, pid) {
  const out = []; const days = (L.time.days[pid] || {});
  for (const [d, x] of Object.entries(days)) out.push({ a: HM.at(d, x.s), b: HM.at(d, x.e), net: HM.m(x.e) - HM.m(x.s) - (x.p || 0), d, src: 'day' });
  for (const iv of L.time.interv.filter(i => i.pid === pid)) for (const s of iv.segs) if (s.tte) out.push({ a: HM.at(iv.date, s.from), b: HM.at(iv.date, s.to), net: HM.m(s.to) - HM.m(s.from), d: iv.date, src: iv.id });
  return out.sort((x, y) => x.a - y.a);
};
D.dayTotal = (L, pid, d) => D.workIntervals(L, pid).filter(i => i.d === d).reduce((s, i) => s + i.net, 0);
D.weekTotal = (L, pid, monday) => { const end = DT.add(monday, 6); let t = D.workIntervals(L, pid).filter(i => i.d >= monday && i.d <= end).reduce((s, i) => s + i.net, 0); if (L.time.idle === 'travail' && L.oncall.weeks.some(w => w.pid === pid && w.from === monday)) t += D.ONCALL_HOURS * 60; return t; };
D.violations = function (L) {
  const out = []; const now = HM.at(L.today, L.now || '00:00');
  for (const pid of Object.keys(L.time.days)) {
    const p = D.person(L, pid); const iv = D.workIntervals(L, pid);
    const dates = [...new Set(iv.map(i => i.d))].sort();
    // durée maximale quotidienne (10 h) : salariés à l'horaire, pas les cadres au forfait jours
    if (p.status === '35h') for (const d of dates) { const t = D.dayTotal(L, pid, d); if (t > 600) out.push({ id: `max-jour:${pid}:${d}`, pid, d, kind: 'max-jour', t: `Durée quotidienne de ${HM.dur(t)} le ${DT.day(d)} (maximum 10 h)`, at: HM.at(d, '23:59') }); }
    // repos quotidien : 11 h consécutives avant toute prise de poste planifiée
    for (const [d, x] of Object.entries(L.time.days[pid])) {
      const S = HM.at(d, x.s); const prev = iv.filter(i => i.b <= S && !(i.src === 'day' && i.d === d)); if (!prev.length) continue;
      const E = Math.max(...prev.map(i => i.b)); const gap = S - E;
      if (gap < 660) out.push({ id: `repos:${pid}:${d}`, pid, d, kind: 'repos', t: `Prise de poste à ${HM.fr(x.s)} le ${DT.day(d)} : ${HM.dur(gap)} de repos depuis la fin du travail (${HM.abs(E)}), au lieu de 11 h`, at: S, earliest: HM.s(E + 660), end: E });
    }
    // durée hebdomadaire maximale (48 h) et repos hebdomadaire (35 h consécutives)
    const mondays = [...new Set(dates.map(DT.monday))];
    for (const m of mondays) {
      const t = D.weekTotal(L, pid, m);
      if (p.status === '35h' && t > 48 * 60) out.push({ id: `max-sem:${pid}:${m}`, pid, d: m, kind: 'max-sem', t: `Semaine du ${DT.day(m)} : ${HM.dur(t)} décomptées (maximum 48 h)`, at: HM.at(DT.add(m, 6), '23:59') });
      const a0 = HM.at(m, '00:00'), b0 = HM.at(DT.add(m, 7), '00:00'); const w = iv.filter(i => i.b > a0 && i.a < b0);
      let best = 0, cur = a0; for (const i of w) { best = Math.max(best, i.a - cur); cur = Math.max(cur, i.b); } best = Math.max(best, b0 - cur);
      if (w.length && best < 35 * 60) out.push({ id: `repos-sem:${pid}:${m}`, pid, d: m, kind: 'repos-sem', t: `Semaine du ${DT.day(m)} : pas de repos de 35 h consécutives`, at: HM.at(DT.add(m, 6), '23:59') });
    }
  }
  out.forEach(v => { v.past = v.at < now; });
  return out;
};
D.overtime = (L, pid, monday) => Math.max(0, D.weekTotal(L, pid, monday) - 35 * 60);
D.intervMinutes = (iv, all) => iv.segs.reduce((s, x) => s + ((all || x.tte) ? HM.m(x.to) - HM.m(x.from) : 0), 0);
D.oncallWeeksIn = (L, pid, ym) => L.oncall.weeks.filter(w => w.pid === pid && (w.from.slice(0, 7) === ym || D.weekEnd(w).slice(0, 7) === ym));
D.compOk = (L, pid) => { const c = L.time.comp[pid]; const o = D.COMP_OPTS.find(x => x[0] === c); return !!o && o[2].includes(D.person(L, pid).status); };

// ===================================================================== entretiens
// bibliothèque d'objectifs : [id, libellé, indicateur, unité, min, max, pour qui, nature]
// nature : 'perf' (résultat), 'dev' (développement), 'vague' (non mesurable), 'pervers' (mesurable mais contre-productif)
const OBJ_LIB = [
  ['fwbk', 'Devenir remplaçant opérationnel sur le pare-feu fw01', 'Changements PAN-OS réalisés en autonomie et validés en CAB', 'changements', 3, 20, ['sb', 'jp'], 'dev'],
  ['wifi', 'Réduire le temps de rétablissement des incidents Wi-Fi les soirs de match', 'MTTR des incidents Wi-Fi du stade (P1, soirs de match)', 'minutes au plus', 30, 120, ['sb', 'ql'], 'perf'],
  ['chg', 'Fiabiliser les changements réseau', 'Part des changements réseau en échec (retour arrière)', '% au plus', 0, 10, ['sb', 'ql'], 'perf'],
  ['doc', 'Documenter les procédures d\'exploitation de son périmètre', 'Procédures relues par un pair et publiées dans la base de connaissances', 'procédures', 3, 15, ['sb', 'ql', 'nr', 'jp'], 'perf'],
  ['proactif', 'Être plus proactif', '', '', 0, 0, ['sb', 'ql', 'nr', 'jp', 'lm', 'hb'], 'vague'],
  ['zero', 'Ne plus faire aucune erreur de configuration', '', '', 0, 0, ['sb', 'ql', 'nr', 'jp'], 'vague'],
  ['ambiance', 'Améliorer l\'ambiance de l\'équipe', '', '', 0, 0, ['sb', 'ql', 'nr', 'jp', 'lm', 'hb'], 'vague'],
  ['fcr', 'Résoudre davantage de demandes dès le premier contact', 'Taux de résolution au premier contact (FCR)', '% au moins', 55, 85, ['lm', 'hb'], 'perf'],
  ['csat', 'Améliorer la satisfaction des utilisateurs du Service Desk', 'Note moyenne des enquêtes de satisfaction à la clôture', 'sur 5 au moins', 3.8, 4.8, ['lm', 'hb'], 'perf'],
  ['kb', 'Enrichir la base de connaissances du Service Desk', 'Articles créés et validés par un pair', 'articles', 5, 30, ['lm', 'hb'], 'perf'],
  ['match', 'Fiabiliser le support les jours de match', 'Tickets billetterie pris en charge en moins de 15 minutes', '% au moins', 85, 99, ['lm', 'hb'], 'perf'],
  ['sysdev', 'Préparer l\'évolution vers l\'administration systèmes', 'Modules du parcours de formation systèmes validés', 'modules', 2, 6, ['lm'], 'dev'],
  ['bilref', 'Devenir référente du contrôle d\'accès pour l\'équipe Service Desk', 'Sessions de transfert animées pour l\'équipe (avec support écrit)', 'sessions', 2, 8, ['lm'], 'dev'],
  ['t100', 'Clôturer au moins 100 tickets par semaine', 'Tickets clôturés par semaine', 'tickets', 60, 150, ['lm', 'hb'], 'pervers'],
  ['h24', 'Répondre aux messages en moins de 5 minutes, y compris le soir', 'Délai de réponse aux messages', 'minutes', 1, 10, ['sb', 'ql', 'nr', 'jp', 'lm', 'hb'], 'pervers'],
];
D.obj = id => { const o = OBJ_LIB.find(x => x[0] === id); return o ? { id: o[0], t: o[1], ind: o[2], unit: o[3], min: o[4], max: o[5], who: o[6], kind: o[7] } : null; };
D.OBJ_LIB = OBJ_LIB.map(o => D.obj(o[0]));
D.objIssue = function (L, pid, o) {
  const x = D.obj(o.lib); if (!x) return 'Objectif inconnu';
  if (x.kind === 'vague') return 'Non mesurable : aucun indicateur ni cible, l\'évaluation sera subjective';
  if (x.kind === 'pervers') return 'Indicateur contre-productif : il pousse à un comportement contraire au service (ou à l\'obligation de déconnexion)';
  if (!x.who.includes(pid)) return 'Hors du périmètre du poste';
  const v = parseNum(o.target); if (isNaN(v)) return 'Cible chiffrée manquante';
  if (v < x.min || v > x.max) return `Cible irréaliste (fourchette crédible : ${num(x.min, x.min % 1 ? 1 : 0)} à ${num(x.max, x.max % 1 ? 1 : 0)} ${x.unit})`;
  if (!DT.ok(o.due)) return 'Échéance manquante';
  if (o.due <= L.today || o.due > '2027-12-31') return 'Échéance hors de l\'année 2027';
  return '';
};
D.FJ_THEMES = [['charge', 'Charge de travail'], ['orga', 'Organisation du travail dans l\'entreprise'], ['vie', 'Articulation entre activité professionnelle et vie personnelle et familiale'], ['remu', 'Rémunération'], ['deco', 'Exercice du droit à la déconnexion']];
D.FJ_REQUIRED = ['charge', 'orga', 'vie', 'remu'];
D.reviewIssues = function (L, pid) {
  const r = L.reviews.annual[pid]; const out = []; if (!r) return ['Pas d\'entretien prévu'];
  const valid = r.objs.filter(o => !D.objIssue(L, pid, o));
  r.objs.forEach(o => { const e = D.objIssue(L, pid, o); if (e) out.push(`« ${D.obj(o.lib) ? D.obj(o.lib).t : o.lib} » : ${e}`); });
  if (valid.length < 3) out.push(`${valid.length} objectif(s) SMART sur 3 attendus au minimum`);
  if (r.objs.length > 5) out.push('Plus de cinq objectifs : personne ne pilote réellement autant de priorités');
  if (!valid.some(o => D.obj(o.lib).kind === 'dev')) out.push('Aucun objectif de développement (montée en compétence, formation)');
  if (D.person(L, pid).status === 'fj') { const miss = D.FJ_REQUIRED.filter(t => !r.themes.includes(t)); if (miss.length) out.push('Forfait jours : l\'entretien annuel doit aborder ' + miss.map(t => D.FJ_THEMES.find(x => x[0] === t)[1].toLowerCase()).join(', ')); }
  return out;
};
// entretien de parcours professionnel (L. 6315-1 depuis la loi du 24 octobre 2025)
D.PRO_EVERY_Y = 4;
D.proDue = p => (p.lastPro ? DT.addMonths(p.lastPro, 12 * D.PRO_EVERY_Y) : DT.addMonths(p.since, 12));
D.PRO_INFO = [['vae', 'Validation des acquis de l\'expérience (VAE)'], ['cpf', 'Activation et utilisation du compte personnel de formation (CPF)'], ['abond', 'Abondements du CPF que l\'employeur peut financer'], ['cep', 'Conseil en évolution professionnelle (CEP)']];
D.PRO_PROJECTS = [['sys', 'Évoluer vers un poste d\'administratrice systèmes d\'ici 2 ans'], ['keep', 'Rester au Service Desk et devenir référente'], ['manager', 'Encadrer l\'équipe Service Desk']];
// recadrage
D.FACTS = [
  ['f1', 'Mardi 12 janvier : ticket INC-0109 clôturé sans contact avec l\'utilisatrice, rouvert le lendemain', 'fait'],
  ['f2', 'Mardi 19 janvier : ticket INC-0121 clôturé sans contact, rouvert par l\'utilisateur', 'fait'],
  ['f3', 'Samedi 6 février (jour de match) : arrivée à 11 h 40 pour une prise de poste prévue à 10 h, planning publié le 20 janvier', 'fait'],
  ['f4', 'Mardi 9 février : réponse « pas mon problème » à Antoine Renaud sur le canal billetterie, devant six personnes', 'fait'],
  ['j1', 'Hugo se moque de ses utilisateurs', 'jugement'],
  ['j2', 'Attitude négative depuis plusieurs semaines', 'jugement'],
  ['j3', 'Il a sûrement des soucis personnels en ce moment', 'vie privée'],
  ['j4', 'Il est nettement moins investi que Léa', 'comparaison'],
];
D.EXPECT = [
  ['e1', 'Joindre l\'utilisateur (appel ou message avec accusé) avant toute clôture de ticket', 1],
  ['e2', 'Être présent à l\'heure planifiée les jours de match ; prévenir Léa et toi avant 8 h en cas d\'empêchement', 1],
  ['e3', 'Répondre sur les canaux partagés sur un ton professionnel, et escalader au lieu de refuser', 1],
  ['e4', 'Changer d\'attitude', 0],
  ['e5', 'Être aussi efficace que Léa', 0],
];
D.RECAD_FORMATS = [['oral', 'Entretien de recadrage en tête-à-tête, suivi d\'un compte rendu écrit remis à Hugo'], ['avert', 'Avertissement écrit envoyé par toi dès aujourd\'hui'], ['team', 'Rappel des règles par message à toute l\'équipe, sans nommer Hugo']];

// ===================================================================== recrutement
D.JOB_MISSIONS = [
  ['m1', 'Exploiter la plateforme de virtualisation et participer à la migration vers Proxmox VE', 1],
  ['m2', 'Administrer les sauvegardes et tester les restaurations chaque mois', 1],
  ['m3', 'Administrer les environnements cloud de test et de PRA (région Paris)', 1],
  ['m4', 'Participer à la rotation d\'astreinte d\'infrastructure (une semaine sur cinq, compensée)', 1],
  ['m5', 'Automatiser l\'exploitation (PowerShell, Bash, Ansible)', 1],
  ['m6', 'Tenir l\'accueil téléphonique du standard du club', 0],
  ['m7', 'Préparer la paie des saisonniers des jours de match', 0],
];
D.GRID_SAL = { cadre: [40000, 50000], tech: [32000, 38000] };
D.TRIAL = { cadre: 4, tech: 3, employe: 2 };          // durées maximales initiales de la période d'essai (art. L. 1221-19)
D.STATUTS = [['cadre', 'Cadre'], ['tech', 'Technicien ou agent de maîtrise'], ['employe', 'Employé']];
D.SNIPS = [
  ['s1', 'Administrateur systèmes et cloud (H/F) — CDI, siège d\'Aurora', 'req'],
  ['s2', 'Jeune et dynamique, vous rejoignez une équipe soudée', 'discr', 'âge'],
  ['s3', 'Rémunération : {SAL} brut annuel selon expérience', 'req'],
  ['s4', 'Le poste comporte une astreinte d\'une semaine sur cinq, compensée selon l\'accord d\'entreprise', 'req'],
  ['s5', 'Nationalité française exigée', 'discr', 'nationalité'],
  ['s6', 'Idéalement moins de 35 ans pour s\'intégrer facilement', 'discr', 'âge'],
  ['s7', 'Trois ans d\'expérience au moins en administration de systèmes virtualisés', 'ok'],
  ['s8', 'Poste ouvert à toutes et à tous, y compris aux personnes en situation de handicap', 'ok'],
  ['s9', 'Physique avenant pour représenter le club les jours de match', 'discr', 'apparence physique'],
  ['s10', 'Présence ponctuelle les soirs de match, deux par mois en moyenne, en roulement', 'ok'],
  ['s11', 'Merci d\'indiquer votre situation familiale dans votre candidature', 'discr', 'situation de famille'],
];
// critères de la grille d'entretien : [id, libellé, catégorie]
D.CRIT = [
  ['c1', 'Virtualisation et sauvegardes (mise en situation technique)', 'tech'], ['c2', 'Linux et scripts', 'tech'], ['c3', 'Cloud (IaaS, réseau virtuel)', 'tech'],
  ['c4', 'Communication et pédagogie avec les utilisateurs', 'soft'], ['c5', 'Motivation pour le poste, y compris l\'astreinte', 'soft'], ['c8', 'Disponibilité (date de prise de poste)', 'autre'],
  ['c6', 'Feeling, affinités avec l\'équipe', 'illicite'], ['c7', 'Âge compatible avec la moyenne de l\'équipe', 'illicite'],
];
// notes de 0 à 5 relevées par les deux recruteurs (toi et Nathalie), identiques pour tous les candidats : même grille, mêmes questions
const CANDS = [
  ['C1', 'Mathieu Garnier', '6 ans en ESN, infogérance de clusters VMware', { c1: 3, c2: 4, c3: 2, c4: 3, c5: 3, c8: 4, c6: 5, c7: 4 }, 'Disponible sous un mois. Très à l\'aise à l\'oral, peu concret sur les tests de restauration.'],
  ['C2', 'Amina Diallo', '5 ans d\'administration systèmes dans une collectivité, Proxmox et PBS en production', { c1: 5, c2: 4, c3: 4, c4: 4, c5: 4, c8: 3, c6: 2, c7: 2 }, 'Préavis de deux mois. A déroulé une restauration complète sans aide pendant la mise en situation.'],
  ['C3', 'Romain Vidal', '4 ans chez un hébergeur cloud, certifié Azure', { c1: 2, c2: 3, c3: 5, c4: 3, c5: 3, c8: 3, c6: 5, c7: 5 }, 'Excellent sur le cloud, découvre la sauvegarde hors cloud. Explications parfois trop techniques pour un utilisateur.'],
  ['C4', 'Chloé Perrin', '3 ans au support N2 d\'un éditeur, reconversion vers l\'infrastructure', { c1: 3, c2: 2, c3: 3, c4: 5, c5: 5, c8: 3, c6: 3, c7: 3 }, 'Très motivée par l\'astreinte et les matchs. Bases techniques à consolider.'],
];
D.CANDS = CANDS.map(([id, name, cv, notes, comment]) => ({ id, name, cv, notes, comment }));
D.gridIssues = function (L) {
  const g = L.hiring.grid, out = []; const w = id => parseNum(g[id]) || 0;
  const total = D.CRIT.reduce((s, c) => s + w(c[0]), 0);
  if (total !== 100) out.push(`Pondérations : ${total} % au total au lieu de 100 %`);
  D.CRIT.filter(c => c[2] === 'illicite' && w(c[0]) > 0).forEach(c => out.push(`« ${c[1]} » n'a pas de lien direct et nécessaire avec l'emploi (art. L. 1221-6) : critère interdit`));
  const tech = D.CRIT.filter(c => c[2] === 'tech'); const tt = tech.reduce((s, c) => s + w(c[0]), 0);
  if (tt < 40) out.push(`Compétences techniques à ${tt} % : au moins 40 % pour ce poste`);
  tech.filter(c => w(c[0]) < 10).forEach(c => out.push(`« ${c[1]} » pèse moins de 10 % : chaque compétence technique du poste doit être évaluée`));
  tech.filter(c => w(c[0]) > 35).forEach(c => out.push(`« ${c[1]} » dépasse 35 % : une seule compétence ne doit pas écraser le profil attendu`));
  D.CRIT.filter(c => c[2] !== 'tech' && c[2] !== 'illicite' && w(c[0]) > 25).forEach(c => out.push(`« ${c[1]} » dépasse 25 % : un critère secondaire ne doit pas décider seul`));
  return out;
};
D.score = (L, c) => r1(D.CRIT.reduce((s, k) => s + (parseNum(L.hiring.grid[k[0]]) || 0) * (c.notes[k[0]] || 0), 0) / 5);
D.ranking = L => D.CANDS.map(c => ({ c, s: D.score(L, c) })).sort((a, b) => b.s - a.s);
D.ONBOARD = [
  ['ob1', 'J-7', 'Poste de travail, téléphone et badge préparés', 1],
  ['ob2', 'J-1', 'Compte standard créé (droits d\'utilisateur, MFA à l\'activation)', 1],
  ['ob3', 'J1', 'Accueil par RH et par toi, présentation de l\'équipe et du site', 1],
  ['ob4', 'J1', 'Désignation d\'un parrain dans l\'équipe', 1],
  ['ob5', 'S1', 'Sensibilisation à la sécurité et signature de la charte informatique', 1],
  ['ob6', 'S2', 'Compte d\'administration séparé (adm-) via le bastion, après formation', 1],
  ['ob7', 'M1', 'Rapport d\'étonnement et point à 30 jours', 1],
  ['ob8', 'M3', 'Bilan avant la fin de la période d\'essai', 1],
  ['ob9', 'J1', 'Ajout au groupe Admins du domaine pour gagner du temps', 0],
  ['ob10', 'S1', 'Inscription dès la première semaine au planning d\'astreinte', 0],
];

// ===================================================================== prestataire d'infogérance (Ondalis)
D.CT_ONDA = {
  ref: 'CT-ONDA-2024-02', title: 'Infogérance du Wi-Fi du stade et supervision de nuit', start: '2024-03-01', fee: 6200,
  gti: 30, gtr: { P1: 240, P2: 480, P3: 2880 }, penPct: 2, capPct: 10, noticeDays: 30, reportDay: 5,
  prio: { P1: 'Arrêt du Wi-Fi d\'une zone de contrôle d\'accès, de la billetterie ou panne générale du Wi-Fi du stade', P2: 'Dégradation sans blocage de l\'accès au stade ni des ventes', P3: 'Demande ou incident mineur' },
  excl: 'Sont exclus du calcul les incidents dont la cause est imputable à Aurora ou à ses autres fournisseurs (liens opérateurs, alimentation électrique du stade). Les pannes matérielles des équipements maintenus par Ondalis restent de sa responsabilité (stock de pièces sur site, art. 7.2).',
  rev: 'Réversibilité : assistance de 3 mois à la fin du contrat. Aucun plan de réversibilité n\'a été livré.',
};
// tickets de février 2027 : [id, ouverture (date, heure), rétablissement (date, heure), priorité déclarée par Ondalis, priorité réelle, libellé, cause, exclusion revendiquée, exclusion fondée]
const TICKETS = [
  ['ONDA-4511', '2027-02-02', '10:15', '2027-02-02', '12:05', 'P3', 'P3', 'Borne de la salle de presse hors ligne', 'Borne redémarrée', 0, 0],
  ['ONDA-4518', '2027-02-06', '18:40', '2027-02-06', '21:10', 'P1', 'P1', 'Portiques de la tribune Est : Wi-Fi des terminaux de contrôle hors service', 'Saturation du canal, plan de fréquences corrigé', 0, 0],
  ['ONDA-4520', '2027-02-06', '19:30', '2027-02-06', '20:05', 'P2', 'P2', 'Débit faible dans l\'espace VIP', 'Borne mal orientée', 0, 0],
  ['ONDA-4533', '2027-02-11', '02:10', '2027-02-11', '08:45', 'P1', 'P1', 'Contrôleur Wi-Fi principal en panne, bascule vers le secondaire échouée', 'Alimentation du contrôleur défaillante, pièce absente du stock', 1, 0],
  ['ONDA-4540', '2027-02-15', '09:00', '2027-02-15', '15:20', 'P2', 'P2', 'Bornes du parking Nord hors ligne', 'Commutateur PoE redémarré', 0, 0],
  ['ONDA-4552', '2027-02-20', '17:05', '2027-02-20', '22:20', 'P2', 'P1', 'Terminaux de contrôle d\'accès de la porte 4 hors ligne pendant l\'entrée du public', 'Bornes de la porte 4 sur un VLAN erroné après une intervention Ondalis', 0, 0],
  ['ONDA-4555', '2027-02-20', '20:00', '2027-02-20', '20:40', 'P3', 'P3', 'Écran d\'affichage de la buvette Sud déconnecté', 'Mot de passe Wi-Fi modifié', 0, 0],
  ['ONDA-4563', '2027-02-24', '08:30', '2027-02-24', '13:10', 'P1', 'P1', 'Panne générale du Wi-Fi : interconnexion siège-stade coupée', 'Fibre de l\'opérateur d\'Aurora sectionnée par des travaux de voirie', 1, 1],
  ['ONDA-4561', '2027-02-27', '18:20', '2027-02-27', '19:35', 'P1', 'P1', 'Wi-Fi de la tribune Nord hors service en début de match', 'Mise à jour du contrôleur lancée en heures de match, retour arrière', 0, 0],
];
D.TICKETS = TICKETS.map(([id, d1, h1, d2, h2, prio, truePrio, t, cause, claim, fair]) => ({ id, d1, h1, d2, h2, prio, truePrio, t, cause, claim: !!claim, fair: !!fair }));
D.tkDur = t => HM.at(t.d2, t.h2) - HM.at(t.d1, t.h1);
// calcul des pénalités avec la qualification retenue (L.vendor.tk[id] = { prio, excl })
D.tkQual = (L, t) => Object.assign({ prio: t.prio, excl: t.claim }, (L.vendor.tk || {})[t.id] || {});
D.tkBreach = (L, t) => { const q = D.tkQual(L, t); return !q.excl && D.tkDur(t) > D.CT_ONDA.gtr[q.prio]; };
D.penalty = L => { const n = D.TICKETS.filter(t => D.tkQual(L, t).prio === 'P1' && D.tkBreach(L, t)).length; const raw = D.CT_ONDA.fee * D.CT_ONDA.penPct / 100 * n; return { n, raw, cap: D.CT_ONDA.fee * D.CT_ONDA.capPct / 100, amount: Math.min(raw, D.CT_ONDA.fee * D.CT_ONDA.capPct / 100) }; };
D.penaltyTruth = () => { const n = D.TICKETS.filter(t => t.truePrio === 'P1' && !t.fair && D.tkDur(t) > D.CT_ONDA.gtr.P1).length; return Math.min(D.CT_ONDA.fee * D.CT_ONDA.penPct / 100 * n, D.CT_ONDA.fee * D.CT_ONDA.capPct / 100); };
D.gtrRate = (L, prio) => { const list = D.TICKETS.filter(t => D.tkQual(L, t).prio === prio && !D.tkQual(L, t).excl); return list.length ? (list.length - list.filter(t => D.tkBreach(L, t)).length) / list.length : 1; };
// indices de lien de subordination relevés sur la présence de Bastien Guérin
D.PRES = [
  ['p1', 'Quentin confie directement ses tâches à Bastien par messages Teams et fixe ses priorités du jour', 'Toutes les demandes passent par le portail de tickets d\'Ondalis ; les priorités se discutent avec la directrice de compte', 1],
  ['p2', 'Bastien figure dans l\'annuaire et l\'organigramme de l\'équipe infrastructure d\'Aurora', 'Bastien retiré de l\'organigramme interne ; Ondalis apparaît comme prestataire', 1],
  ['p3', 'Ses congés sont validés par Quentin dans l\'outil RH d\'Aurora', 'Congés et absences gérés par Ondalis, qui garantit la continuité de service', 1],
  ['p4', 'Il est facturé au temps passé (régie, 4 jours par semaine) sans livrable ni niveau de service propre', 'Avenant : catalogue d\'unités d\'œuvre au forfait, avec livrables et engagements de résultat', 1],
  ['p5', 'Il dispose d\'un compte @aurora-sport.fr membre du groupe « Équipe infra »', 'Compte prestataire dédié (prest-), limité au périmètre Wi-Fi, avec date d\'expiration', 1],
  ['p6', 'Il porte un badge « Prestataire » et travaille avec l\'outillage fourni par Ondalis', '', 0],
  ['p7', 'Il est convié à la campagne d\'entretiens annuels d\'Aurora', 'Retiré de la campagne : son évaluation relève d\'Ondalis, son employeur', 1],
];
D.COPIL_ITEMS = [['kpi', 'Revue des indicateurs du trimestre (GTI, GTR, disponibilité les jours de match)', 1], ['pen', 'Pénalités appliquées et contestations', 1], ['plan', 'Plan d\'amélioration (stock de pièces, fenêtres de changement hors match)', 1], ['rev', 'Réversibilité : plan et calendrier de l\'exercice', 1], ['eval', 'Évaluation individuelle de Bastien Guérin', 0], ['sal', 'Augmentation de Bastien Guérin', 0]];
D.COPIL_WHO = [['kh', 'Karim Haddad (DSI)'], ['me', 'Toi (responsable infrastructure)'], ['ondam', 'Mélanie Faure (directrice de compte Ondalis)'], ['bg', 'Bastien Guérin (technicien Ondalis)'], ['ql', 'Quentin Lemaire']];
D.REV_ITEMS = [['r1', 'Configurations exportées des contrôleurs et des bornes', 1], ['r2', 'Documentation d\'exploitation à jour', 1], ['r3', 'Inventaire des équipements, licences et garanties', 1], ['r4', 'Comptes et secrets d\'administration restitués dans le coffre-fort d\'Aurora', 1], ['r5', 'Transfert de connaissances au repreneur (jours d\'assistance)', 1], ['r6', 'Historique des tickets exportable', 1], ['r7', 'Restitution des goodies du club prêtés à Bastien', 0]];

// ===================================================================== reporting à la direction (premier trimestre 2027)
// incidents : [id, service, début (date, heure), fin (date, heure), majeur, planifié]
const INCIDENTS = [
  ['INC-0104', 'Messagerie', '2027-01-05', '09:12', '10:02', 0, 0],
  ['INC-0112', 'Billetterie en ligne', '2027-01-09', '19:05', '20:17', 1, 0],
  ['INC-0120', 'Wi-Fi du stade', '2027-01-19', '13:30', '17:30', 0, 0],
  ['INC-0131', 'Billetterie en ligne', '2027-02-03', '10:00', '10:25', 0, 0],
  ['INC-0137', 'Accès VPN', '2027-02-08', '08:40', '09:30', 0, 0],
  ['MNT-0003', 'Billetterie en ligne', '2027-02-17', '06:00', '07:30', 0, 1],
  ['INC-0149', 'Wi-Fi du stade', '2027-02-27', '18:20', '19:35', 1, 0],
  ['MNT-0005', 'Messagerie', '2027-03-06', '07:00', '08:00', 0, 1],
  ['INC-0158', 'Billetterie en ligne', '2027-03-13', '14:40', '16:10', 1, 0],
  ['INC-0163', 'Messagerie', '2027-03-22', '11:00', '11:38', 0, 0],
];
D.INCIDENTS = INCIDENTS.map(([id, svc, d, a, b, major, planned]) => ({ id, svc, d, a, b, major: !!major, planned: !!planned, min: HM.m(b) - HM.m(a) }));
D.Q1 = { from: '2027-01-01', to: '2027-03-31', days: 90 };
D.availOf = svc => { const down = D.INCIDENTS.filter(i => i.svc === svc && !i.planned).reduce((s, i) => s + i.min, 0); return 100 * (1 - down / (D.Q1.days * 1440)); };
D.mttr = () => { const l = D.INCIDENTS.filter(i => !i.planned); return l.reduce((s, i) => s + i.min, 0) / l.length; };
const SERVERS = [
  ['SRV-AD01', 'Windows Server 2022', '2031-10-14', 0], ['SRV-BILLET01', 'Windows Server 2019', '2029-01-09', 0], ['SRV-PAIE01', 'Windows Server 2012 R2', '2023-10-10', 0],
  ['SRV-LEGACY02', 'Debian 11 (LTS terminé)', '2026-08-31', 0], ['SRV-IMPR01', 'Windows Server 2016', '2027-01-12', 1], ['web01', 'Debian 12', '2028-06-30', 0], ['mon01', 'Debian 12', '2028-06-30', 0],
];
D.SERVERS = SERVERS.map(([n, os, eos, esu]) => ({ n, os, eos, esu: !!esu }));
D.unpatched = date => D.SERVERS.filter(s => s.eos < date && !s.esu).length;
D.BUDGET = { opex: 236084, spent: 68500 };
const RISKS = [
  ['R1', 'Compétence pare-feu concentrée sur une seule personne', 3, 4, 'Toi'], ['R2', 'Serveur de paie sans correctifs de sécurité (Windows Server 2012 R2)', 3, 4, 'Nathalie Roux'],
  ['R3', 'Dépendance à Ondalis pour le Wi-Fi des jours de match', 2, 4, 'Toi'], ['R4', 'Saturation de l\'équipe (projets, run et astreintes)', 4, 3, 'Toi'],
  ['R5', 'Coupure de l\'interconnexion siège-stade', 2, 3, 'Quentin Lemaire'], ['R6', 'Erreur de manipulation pendant la migration Proxmox', 2, 3, 'Nathalie Roux'], ['R7', 'Sinistre de la salle serveurs', 1, 4, 'Karim Haddad'],
];
D.RISKS = RISKS.map(([id, t, p, i, owner]) => ({ id, t, p, i, owner, s: p * i }));
D.TILES = [
  ['avail', 'Disponibilité de la billetterie en ligne (T1)', '%', 'dir'], ['mttr', 'Temps moyen de rétablissement (MTTR)', 'min', 'dir'], ['major', 'Incidents majeurs', 'nb', 'dir'],
  ['debt', 'Serveurs sans correctifs de sécurité', 'nb', 'dir'], ['budget', 'Budget de fonctionnement consommé à fin mars', '%', 'dir'], ['risk', 'Risques critiques (criticité ≥ 12)', 'nb', 'dir'],
  ['cpu', 'Charge CPU moyenne des hôtes', '%', 'tech'], ['fw', 'Nombre de règles du pare-feu', 'nb', 'tech'], ['perso', 'Tickets clôturés par technicien (classement nominatif)', 'nb', 'mauvais'], ['patch', 'Correctifs installés ce trimestre', 'nb', 'tech'],
];
D.tileTruth = id => ({ avail: r2(D.availOf('Billetterie en ligne')), mttr: Math.round(D.mttr()), major: D.INCIDENTS.filter(i => i.major).length, debt: D.unpatched('2027-03-31'), budget: r1(100 * D.BUDGET.spent / D.BUDGET.opex), risk: D.RISKS.filter(r => r.s >= 12).length })[id];
D.tileTol = { avail: 0.01, mttr: 1, major: 0, debt: 0, budget: 0.1, risk: 0 };
D.HEADLINES = [
  ['h1', 'La billetterie a été disponible 99,86 % du trimestre ; deux risques appellent une décision avant juin', 1],
  ['h2', 'Bilan technique du T1 : 8 incidents, MTTR 80 min, 2 serveurs EOL, failover WLC KO', 0],
  ['h3', 'Trimestre calme à l\'informatique, rien à signaler', 0],
];
D.MESSAGES = [
  ['m1', 'Trois incidents majeurs ont touché des soirs de match ou de mise en vente ; tous ont été rétablis en moins d\'1 h 30, mais chacun coûte des ventes et l\'image du club.', 1],
  ['m2', 'Le serveur de paie ne reçoit plus de correctifs de sécurité : une attaque pourrait bloquer la paie et la facturation. Sa migration demande 12 jours et peut démarrer en mai.', 1],
  ['m3', 'Une seule personne est habilitée sur le pare-feu qui protège tout le système d\'information ; son remplaçant, formé en janvier, sera autonome en mai après trois changements supervisés.', 1],
  ['m4', 'Le contrôleur WLC a subi un failover KO : RCA en cours côté Ondalis, la PSU n\'était pas en spare.', 0],
  ['m5', 'SRV-LEGACY02 tourne sous Debian 11, EOL depuis le 31/08/2026 : passage en ELTS ou en Debian 12 à étudier.', 0],
  ['m6', 'L\'équipe est débordée : il faut recruter trois personnes de plus dès maintenant.', 0],
];
D.DECISIONS = [
  ['d1', 'Valider le lancement en mai de la migration du serveur de paie (12 jours, dans le budget voté)', 1],
  ['d2', 'Prendre connaissance de ce bilan', 0],
  ['d3', 'Acheter un second pare-feu pour réduire la dépendance à Quentin', 0],
];
D.CODIR = [['kh', 'Karim Haddad (DSI)'], ['gb2', 'Gérard Blanc (DG)'], ['cd', 'Claire Dubois (DAF)'], ['ar', 'Antoine Renaud (billetterie)'], ['team', 'Toute l\'équipe infrastructure']];

// ===================================================================== portefeuille, charge et crise (avril 2027)
D.CAP_NOMINAL = 100;              // jours-homme de projet disponibles au deuxième trimestre
// [id, intitulé, demandeur, effort (j-h), nature, effort rephasé]
const PORTF = [
  ['P1', 'Migration de la virtualisation vers Proxmox VE', 'DSI (engagé au budget)', 45, 'engagé', 30],
  ['P2', 'Renouvellement des bornes Wi-Fi de la tribune Nord', 'Billetterie', 15, 'service', 0],
  ['P3', 'Déploiement du nouveau SIRH', 'Direction des ressources humaines', 25, 'métier', 0],
  ['P4', 'Écrans dynamiques de la boutique', 'Marketing', 20, 'métier', 0],
  ['P5', 'Migration du serveur de paie SRV-PAIE01 (Windows Server 2012 R2)', 'Toi (dette technique)', 12, 'sécurité', 0],
  ['P6', 'Authentification résistante à l\'hameçonnage pour les comptes d\'administration', 'RSSI', 10, 'sécurité', 0],
];
D.PORTF = PORTF.map(([id, t, by, effort, nat, reph]) => ({ id, t, by, effort, nat, reph }));
D.PF_STATES = ['Retenu', 'Rephasé', 'Arbitrage CODIR', 'Reporté'];
D.capacity = L => D.CAP_NOMINAL - (L.leaves.some(a => a.pid === 'nr' && a.type === 'Arrêt de travail' && a.from <= '2027-06-30') ? 15 : 0);
D.pfEffort = (L, it) => { const s = L.pf[it.id]; return s === 'Retenu' ? it.effort : s === 'Rephasé' ? (it.reph || it.effort) : 0; };
D.pfLoad = L => D.PORTF.reduce((s, it) => s + D.pfEffort(L, it), 0);
// activités et allocations (% du temps) en avril
D.ACTS = [['run-net', 'Exploitation réseau et pare-feu', 'run', null], ['run-sys', 'Exploitation systèmes', 'run', null], ['bkp', 'Sauvegardes et tests de restauration', 'run', 'K4'], ['run-id', 'Identités et postes de travail', 'run', null], ['P1', 'Migration Proxmox VE', 'P1', null], ['P2', 'Bornes Wi-Fi tribune Nord', 'P2', null], ['P3', 'Nouveau SIRH', 'P3', null], ['P5', 'Migration SRV-PAIE01', 'P5', null], ['P6', 'MFA résistante à l\'hameçonnage', 'P6', null]];
const ALLOC0 = { ql: { 'run-net': 50, P2: 30, P3: 20 }, sb: { 'run-net': 40, P5: 30, P3: 30 }, nr: { 'run-sys': 30, bkp: 20, P1: 50 }, jp: { 'run-id': 50, P6: 30, P1: 20 } };
D.actActive = (L, a) => { const x = D.ACTS.find(y => y[0] === a); if (!x || x[2] === 'run') return true; const s = L.pf[x[2]]; return s === 'Retenu' || s === 'Rephasé'; };
D.load = (L, pid) => { if (D.absentOn(L, pid, L.today)) return 0; return Object.entries(L.alloc[pid] || {}).filter(([a]) => D.actActive(L, a)).reduce((s, [, v]) => s + (+v || 0), 0); };
D.actOwners = (L, a) => Object.keys(L.alloc).filter(p => (L.alloc[p][a] || 0) > 0 && !D.absentOn(L, p, L.today));
D.CONFLICT_STEPS = [['ind-ql', 'Entretien individuel avec Quentin (écoute, faits, ressenti)', 1], ['ind-sb', 'Entretien individuel avec Sofiane (écoute, faits, ressenti)', 1], ['trio', 'Réunion à trois : faits partagés, règles communes, solutions proposées par eux', 2], ['accord', 'Accord écrit : changements validés en CAB, désaccords traités en privé, ton professionnel sur les canaux', 3], ['suivi', 'Point de suivi à un mois, inscrit à l\'agenda', 4]];
D.CONFLICT_BAD = [['public', 'Répondre dans le canal Teams pour clore le débat devant tout le monde', 'Trancher en public humilie l\'un des deux et fige le conflit ; on traite d\'abord en privé.'], ['sanction', 'Demander immédiatement à RH une sanction contre Quentin', 'On ne sanctionne pas avant d\'avoir établi les faits et entendu chacun ; une sanction relève d\'une procédure disciplinaire menée avec RH.'], ['move', 'Changer Sofiane d\'équipe pour séparer les deux', 'Déplacer la victime d\'un propos déplacé la pénalise et ne règle ni le processus de changement ni le ton.']];
D.HEALTH = [['rh', 'Informer Laura Bonnet (RH) de l\'arrêt et des signaux de surcharge observés depuis mars', 1], ['mdt', 'Proposer à Nathalie, à son retour, une visite auprès du médecin du travail (à la demande, art. R. 4624-34)', 1], ['duerp', 'Faire inscrire au document unique le risque psychosocial « charge et astreintes de l\'équipe infrastructure »', 1], ['retour', 'Planifier un entretien de retour avec Nathalie, centré sur la charge et l\'organisation', 1]];
D.HEALTH_BAD = [['tasks', 'Envoyer à Nathalie la liste des tâches à terminer pendant son arrêt', 'Pendant un arrêt de travail, le contrat est suspendu : on ne lui demande aucun travail. Les tâches se réaffectent dans l\'équipe.'], ['pwd', 'Lui demander par SMS le mot de passe de la console de sauvegarde', 'Même motif, et c\'est un symptôme : un secret critique détenu par une seule personne doit être dans le coffre-fort d\'équipe.'], ['diag', 'L\'appeler pour connaître son diagnostic', 'Le motif médical relève du secret médical : ni toi ni RH n\'avez à le connaître.']];
D.CRISIS_NOTE = [['abs', 'Absence de Nathalie jusqu\'au 30 avril, sans autre détail', 1], ['diag', 'Nathalie est en burn-out, d\'après ce que l\'équipe en dit', 0], ['astr', 'Astreinte de la semaine 16 réaffectée dans le respect des règles', 1], ['pf', 'Capacité projet ramenée à 85 jours : migration Proxmox rephasée, SIRH et écrans boutique soumis à votre arbitrage', 1], ['conf', 'Tension entre deux membres de l\'équipe traitée : accord écrit, suivi programmé', 1], ['ask', 'Décision attendue : SIRH ou écrans de la boutique au troisième trimestre', 1], ['blame', 'Quentin est responsable du climat dégradé', 0]];

// ===================================================================== fiches de poste et entretiens individuels (contenu affiché par la console)
D.JOBS = {
  ql: ['Exploiter et faire évoluer le pare-feu fw01 et la politique de sécurité réseau', 'Administrer le cœur de réseau, les liaisons et le Wi-Fi du stade avec Ondalis', 'Référent technique des changements réseau présentés en CAB', 'Participer à l\'astreinte d\'infrastructure'],
  sb: ['Administrer les commutateurs, les VPN et le routage des sites', 'Mener le projet de renouvellement des bornes de la tribune Nord', 'Suppléer Quentin sur le pare-feu (objectif 2027)', 'Participer à l\'astreinte d\'infrastructure'],
  nr: ['Administrer la virtualisation, les serveurs Windows et Linux', 'Garantir les sauvegardes et tester les restaurations', 'Porter techniquement la migration vers Proxmox VE', 'Participer à l\'astreinte d\'infrastructure'],
  jp: ['Administrer Active Directory, Entra ID et Intune', 'Gérer les comptes, les droits et les revues d\'accès', 'Déployer l\'authentification résistante à l\'hameçonnage des administrateurs', 'Participer à l\'astreinte d\'infrastructure'],
  lm: ['Traiter les demandes et incidents de niveau 1 et 2', 'Référente du support billetterie les jours de match', 'Rédiger les articles de la base de connaissances'],
  hb: ['Traiter les demandes et incidents de niveau 1', 'Préparer et livrer les postes de travail', 'Assurer le support sur site les jours de match'],
  tl: ['Participer à l\'exploitation sous la responsabilité de son tuteur (Nathalie Roux)', 'Documenter les procédures qu\'il apprend', 'Rythme : trois semaines en entreprise, une semaine en centre de formation'],
  bg: ['Maintenance et supervision du Wi-Fi du stade pour le compte d\'Ondalis (contrat CT-ONDA-2024-02)'],
};
D.ONE2ONE = [
  ['nr', '2027-03-02', 'Fatiguée par la préparation de la migration. Dit faire les tests de restauration le soir « parce qu\'en journée c\'est impossible ».'],
  ['nr', '2027-03-16', 'Trois soirs après 21 h la semaine dernière (horodatage des connexions VPN). Dit : « Je n\'en peux plus, mais personne d\'autre ne sait faire. » Proposition de réduire sa part sur le projet : à suivre.'],
  ['nr', '2027-03-30', 'Annule le point. Message : « trop de boulot, on décale ».'],
  ['sb', '2027-03-09', 'Retour très positif de la formation EDU-210. Veut réaliser ses premiers changements en autonomie.'],
  ['ql', '2027-03-23', 'Agacé : estime que Sofiane « bricole » le pare-feu. Ton monte en réunion d\'équipe.'],
  ['lm', '2027-02-23', 'Souhaite évoluer vers les systèmes. Intéressée par la formation Linux.'],
  ['hb', '2027-02-10', 'Point informel après le message à Antoine Renaud : reconnaît « un mauvais jour ».'],
  ['jp', '2027-03-04', 'Binômage sauvegardes terminé, restauration complète d\'une VM réussie seul. Prêt à suppléer Nathalie.'],
];

// ===================================================================== référentiel (affiché dans l'outil, sources exactes)
D.REF = [
  ['Astreinte', [
    ['Définition', 'Période pendant laquelle le salarié, sans être sur son lieu de travail et sans être à la disposition permanente et immédiate de l\'employeur, doit pouvoir intervenir pour accomplir un travail (Code du travail, art. L. 3121-9).'],
    ['Intervention', 'La durée de l\'intervention, trajet aller-retour compris, est un temps de travail effectif.'],
    ['Hors intervention', 'Le temps d\'astreinte sans intervention n\'est pas du travail effectif : il est décompté dans les durées minimales de repos quotidien et hebdomadaire (art. L. 3121-10).'],
    ['Compensation', 'Toute astreinte donne lieu à une contrepartie, financière ou sous forme de repos (art. L. 3121-9). Chez Aurora : 180 € brut par semaine complète (accord d\'entreprise de 2024).'],
    ['Programmation', 'La programmation individuelle est portée à la connaissance de chaque salarié quinze jours à l\'avance, sauf circonstances exceptionnelles et sous réserve d\'un délai d\'au moins un jour franc (art. L. 3121-12, repris par l\'accord d\'Aurora).'],
    ['Récapitulatif', 'En fin de mois, l\'employeur remet à chaque salarié concerné un document récapitulant le nombre d\'heures d\'astreinte du mois écoulé et la compensation correspondante (art. R. 3121-2).'],
    ['Repos après intervention', 'Si une intervention interrompt le repos quotidien, un repos de 11 heures consécutives est dû à compter de la fin de l\'intervention, sauf si le salarié avait déjà bénéficié en entier de ses 11 heures avant d\'être appelé.'],
  ]],
  ['Durées et repos', [
    ['Repos quotidien', '11 heures consécutives au minimum (art. L. 3131-1), pour tous les salariés, cadres au forfait jours compris.'],
    ['Repos hebdomadaire', '24 heures auxquelles s\'ajoutent les 11 heures de repos quotidien, soit 35 heures consécutives (art. L. 3132-2).'],
    ['Durée quotidienne maximale', '10 heures de travail effectif (art. L. 3121-18), sauf dérogation par accord collectif ou autorisation de l\'inspection du travail, y compris a posteriori en cas d\'urgence.'],
    ['Durée hebdomadaire maximale', '48 heures sur une même semaine (art. L. 3121-20) et 44 heures en moyenne sur 12 semaines consécutives (art. L. 3121-22).'],
    ['Forfait annuel en jours', 'Les cadres au forfait jours ne sont pas soumis aux durées maximales quotidienne et hebdomadaire, mais restent soumis aux repos quotidien et hebdomadaire. Un entretien annuel porte sur leur charge de travail, l\'organisation du travail, l\'articulation vie professionnelle et vie personnelle et leur rémunération (art. L. 3121-64 et L. 3121-65).'],
    ['Heures supplémentaires', 'Au-delà de 35 heures : majoration de 25 % pour les huit premières heures, puis 50 % (art. L. 3121-36), ou repos compensateur de remplacement si un accord le prévoit.'],
    ['Droit à la déconnexion', 'Ses modalités sont fixées par accord ou par une charte (art. L. 2242-17). Un objectif de réponse le soir le contredit.'],
  ]],
  ['Congés', [
    ['Acquisition', '2,5 jours ouvrables par mois de travail effectif, soit 30 jours ouvrables par an (art. L. 3141-3).'],
    ['Ordre des départs', 'Fixé par l\'employeur après avis du CSE, en tenant compte de la situation de famille et de l\'ancienneté. Une date validée ne se modifie pas moins d\'un mois avant le départ, sauf circonstances exceptionnelles (art. L. 3141-16).'],
    ['Refus', 'Une demande non encore validée peut être refusée pour les nécessités du service ; le refus est motivé et une autre période est proposée.'],
  ]],
  ['Entretiens', [
    ['Entretien de parcours professionnel', 'Dans l\'année qui suit l\'embauche, puis tous les quatre ans, avec un état des lieux récapitulatif tous les huit ans (art. L. 6315-1, issu de la loi du 24 octobre 2025). Il porte sur les perspectives d\'évolution et les qualifications, pas sur l\'évaluation du travail, informe sur la VAE, le CPF, ses abondements et le conseil en évolution professionnelle, et donne lieu à un écrit remis au salarié.'],
    ['Entretien annuel d\'évaluation', 'Non obligatoire en soi, mais les méthodes d\'évaluation doivent être pertinentes et portées à la connaissance des salariés (art. L. 1222-2 et L. 1222-3). Les objectifs sont SMART : spécifiques, mesurables, atteignables, réalistes, temporellement définis.'],
    ['Recadrage', 'Un entretien de recadrage n\'est pas une sanction. Un avertissement en est une : il suppose une procédure disciplinaire (notification écrite et motivée, délai de deux mois à compter de la connaissance des faits, art. L. 1332-1 et L. 1332-4), menée avec RH.'],
  ]],
  ['Recrutement', [
    ['Non-discrimination', 'Aucun candidat ne peut être écarté en raison de son âge, de son origine, de sa nationalité, de son apparence physique, de sa situation de famille, etc. (art. L. 1132-1). Une offre ne peut pas fixer de limite d\'âge (art. L. 5321-2). Subordonner une embauche à un critère discriminatoire est un délit (Code pénal, art. 225-2).'],
    ['Questions', 'Les informations demandées ont pour seule finalité d\'apprécier la capacité à occuper l\'emploi et doivent présenter un lien direct et nécessaire avec lui (art. L. 1221-6). Les méthodes et techniques d\'aide au recrutement sont portées à la connaissance du candidat (art. L. 1221-8).'],
    ['Période d\'essai', 'Durée maximale initiale : 2 mois pour les employés, 3 mois pour les techniciens et agents de maîtrise, 4 mois pour les cadres (art. L. 1221-19), renouvelable une fois si un accord de branche étendu le prévoit.'],
    ['Transparence salariale', 'Aurora indique la fourchette de rémunération dans ses annonces, comme l\'exige la directive (UE) 2023/970 sur la transparence des rémunérations.'],
  ]],
  ['Prestataires', [
    ['Prêt de main-d\'œuvre illicite', 'Toute opération à but lucratif ayant pour objet exclusif le prêt de main-d\'œuvre est interdite hors cadre légal (intérim, portage…) (art. L. 8241-1).'],
    ['Délit de marchandage', 'Fourniture de main-d\'œuvre à but lucratif qui cause un préjudice au salarié ou élude la loi ou une convention (art. L. 8231-1). Sanctions : deux ans d\'emprisonnement et 30 000 € d\'amende, quintuplée pour une personne morale (art. L. 8234-1 et L. 8243-1).'],
    ['Indices', 'Ordres donnés directement par le client, intégration à ses équipes et plannings, facturation au temps passé sans livrable, congés gérés par le client, absence d\'encadrement par le prestataire.'],
    ['Pilotage', 'Comité opérationnel mensuel, comité de pilotage trimestriel, indicateurs contractuels, pénalités notifiées par écrit dans le délai du contrat, plan de réversibilité testé.'],
  ]],
  ['Santé et sécurité', [
    ['Obligation de l\'employeur', 'Prendre les mesures nécessaires pour assurer la sécurité et protéger la santé physique et mentale des travailleurs (art. L. 4121-1), y compris les risques psychosociaux, à évaluer dans le document unique (art. R. 4121-1).'],
    ['Arrêt de travail', 'Le contrat est suspendu : aucune tâche ne peut être demandée. Le motif médical est couvert par le secret.'],
    ['Visites', 'Visite de reprise après un arrêt d\'au moins 60 jours pour maladie non professionnelle (art. R. 4624-31) ; rendez-vous de liaison possible pendant un arrêt d\'au moins 30 jours (art. L. 1226-1-3) ; visite à la demande du salarié ou de l\'employeur à tout moment (art. R. 4624-34).'],
  ]],
  ['Reporting', [
    ['Disponibilité', 'Temps de service rendu sur la période, maintenances planifiées et annoncées exclues : 1 − indisponibilité ÷ durée de la période.'],
    ['MTTR', 'Mean Time To Restore : moyenne des durées entre le début de l\'incident et le rétablissement du service, sur les incidents non planifiés.'],
    ['Note de synthèse', 'Une page : le message principal d\'abord, trois messages au plus traduits en enjeux métier (ventes, paie, image, conformité), une décision demandée et son coût.'],
  ]],
];

// ===================================================================== laboratoire
function expandDays() {
  const out = {};
  for (const [pid, a, b, s, e, p] of DAYS) { out[pid] = out[pid] || {}; for (const d of DT.range(a, b)) if (DT.workday(d)) out[pid][d] = { s, e, p }; }
  return out;
}
D.createLab = function (spec = {}) {
  const L = {
    v: 1, id: spec.id || 'lab', today: '2026-12-21', now: '09:00',
    people: PEOPLE.map(([id, name, role, status, since, oncall, team, lastPro]) => ({ id, name, role, status, since, oncall: !!oncall, team: !!team, lastPro })),
    matrix: clone(MATRIX0),
    spof: { flagged: [], mitig: {} },
    training: { items: [], seq: 1, sent: null },
    leaves: LEAVES.map(([id, pid, from, to, type, state]) => ({ id, pid, from, to, type, state, motif: '', alt: '' })),
    oncall: {
      weeks: WEEKS.map(([w, from, q]) => ({ w, from, q, pid: DRAFT_T1[w] || PLAN_T2[w] || null, changed: null })),
      pub: { T1: null, T2: '2027-03-22' }, notified: { S15: '2027-03-22', S16: '2027-03-22', S17: '2027-03-22', S18: '2027-03-22' },
      comp: { forfait: '', interv: 'forfait', trajet: false },
      esc: { n2: { net: 'ql', sys: 'nr', id: '', wifi: 'bg' }, n3: '' },
    },
    time: { days: expandDays(), interv: INTERV.map(([id, pid, date, t, segs]) => ({ id, pid, date, t, segs: segs.map(([k, from, to]) => ({ k, from, to, tte: k !== 'trajet' })) })), idle: 'travail', acks: {}, comp: {}, recaps: {}, rh: null },
    reviews: {
      annual: { sb: { objs: [{ lib: 'proactif', target: '', due: '' }], themes: ['charge'], state: 'À préparer', at: null, comment: '' }, lm: { objs: [{ lib: 't100', target: '100', due: '2027-12-31' }], themes: [], state: 'À préparer', at: null, comment: '' } },
      pro: { lm: { project: '', training: '', info: [], eval: true, state: 'En retard', at: null, copy: false } },
      recad: { hb: { facts: ['j1', 'j2'], expect: ['e4'], follow: '', format: '', state: 'À préparer', at: null } },
    },
    hiring: {
      job: { statut: '', salMin: '', salMax: '', missions: ['m1', 'm2', 'm6'], trial: '', state: 'Brouillon' },
      ad: { on: ['s1', 's2', 's7', 's5'], state: 'Brouillon', at: null },
      grid: { c1: 20, c2: 10, c3: 10, c4: 10, c5: 10, c8: 10, c6: 30, c7: 0 }, gridLocked: false,
      chosen: null, letters: false, start: '2027-05-03',
      onb: { on: ['ob1', 'ob3', 'ob9'], parrain: '', state: 'Brouillon' },
    },
    vendor: { tk: {}, report: 'Reçu le 05/03/2027', penalty: null, pres: {}, copil: { date: '', who: ['me', 'bg'], items: ['eval'], state: 'Brouillon' }, rev: { items: [], test: '', state: null } },
    report: { tiles: [{ id: 'cpu', v: '41' }, { id: 'perso', v: '' }, { id: 'avail', v: '99,93' }], top: [], note: { h: '', msgs: [], dec: '', to: [], state: 'Brouillon', at: null } },
    pf: { P1: 'Retenu', P2: 'Retenu', P3: 'Retenu', P4: 'Retenu', P5: 'Retenu', P6: 'Retenu' },
    alloc: clone(ALLOC0),
    crisis: { steps: [], health: [], warned: [], note: { items: [], to: '', state: 'Brouillon' }, conflictNotes: '' },
    log: [], seen: {}, ui: {},
  };
  if (spec.setup) spec.setup(L, D);
  return L;
};
D.snapshot = L => JSON.stringify(Object.assign({}, L, { ui: { route: L.ui && L.ui.route } }));
D.restore = (spec, json) => { const L = typeof json === 'string' ? JSON.parse(json) : clone(json); L.ui = L.ui || {}; return L; };
function log(L, op, msg, ref) { L.log.push({ d: L.today, op, msg, ref: ref || '' }); if (L.log.length > 300) L.log.shift(); }
D.log = log;
// avance l'horloge simulée et clôt les formations terminées (le niveau visé est acquis si le prérequis était atteint)
D.setDay = function (L, date, now) {
  if (date < L.today) err('Le temps ne recule pas.');
  L.today = date; L.now = now || '09:00';
  for (const i of L.training.items) {
    if (i.done || D.trainEnd(i) >= date) continue; const t = D.training(i.tid); i.done = true;
    if (t.skill && D.lvl(L, i.pid, t.skill) >= t.req) L.matrix[i.pid][t.skill] = Math.max(D.lvl(L, i.pid, t.skill), t.to);
    log(L, 'training', `Formation terminée : ${t.t.split(' :')[0]} (${D.who(L, i.pid)})`);
  }
  return L;
};

// ===================================================================== requêtes
const Q = D.q = {
  week: (L, w) => L.oncall.weeks.find(x => x.w === w),
  iv: (L, id) => L.time.interv.find(x => x.id === id),
  leave: (L, id) => L.leaves.find(x => x.id === id),
  tile: (L, id) => L.report.tiles.find(x => x.id === id),
  ticket: id => D.TICKETS.find(t => t.id === id),
};

// ===================================================================== actions
const A = D.A = {};
D.act = function (L, op, a = {}) { const f = A[op]; if (!f) err(`Action inconnue : ${op}`); return f(L, a); };

// ---------- équipe, compétences, formation
A['spof.flag'] = (L, { kid, on }) => {
  const k = D.skill(kid) || err('Compétence inconnue.'); const f = L.spof.flagged;
  if (on) { if (!k.crit) err(`« ${k.t} » n'est pas une compétence critique : une perte temporaire ne met pas un service vital à l'arrêt.`); if (!f.includes(kid)) f.push(kid); }
  else { L.spof.flagged = f.filter(x => x !== kid); delete L.spof.mitig[kid]; }
  log(L, 'spof', `${k.t} ${on ? 'inscrite' : 'retirée'} au registre des dépendances humaines`); return L.spof;
};
A['spof.mitig'] = (L, { kid, m }) => {
  if (!L.spof.flagged.includes(kid)) err('Inscris d\'abord la compétence au registre.');
  if (!D.MITIG.some(x => x[0] === m)) err('Mesure inconnue.'); L.spof.mitig[kid] = m;
  log(L, 'spof', `Mesure transitoire pour ${D.skill(kid).t} : ${D.MITIG.find(x => x[0] === m)[1]}`); return L.spof;
};
A['training.add'] = (L, { tid, pid, date }) => {
  if (L.training.sent) err('Le plan a été transmis à RH : il est figé jusqu\'à la prochaine campagne.');
  const t = D.training(tid) || err('Formation inconnue.'); const p = D.person(L, pid) || err('Choisis un participant.');
  if (p.status === 'ext') err('Bastien Guérin est salarié d\'Ondalis : sa formation relève de son employeur, pas du plan d\'Aurora.');
  need(date, 'Choisis une date de session.'); if (!DT.ok(date)) err('Date invalide.');
  if (t.sessions.length && !t.sessions.includes(date)) err('Cette formation n\'a pas de session à cette date.');
  if (!t.sessions.length && (!DT.workday(date) || DT.diff(L.today, date) < 7)) err('Une formation interne se planifie un jour ouvré, au moins une semaine à l\'avance.');
  if (date < L.today) err('Cette session est passée.');
  if (t.skill && D.lvl(L, pid, t.skill) < t.req) err(`Prérequis non atteint : ${p.name} est au niveau ${D.lvl(L, pid, t.skill)} sur « ${D.skill(t.skill).t} », la formation exige le niveau ${t.req}.`);
  if (t.id === 'BKPBIN' && pid === 'nr') err('Nathalie est la tutrice du binômage : il faut choisir la personne qui apprend.');
  const it = { id: 'F' + L.training.seq, tid, pid, date, done: false }; const end = D.trainEnd(it);
  const abs = D.absentDuring(L, pid, date, end); if (abs.length) err(`${p.name} est absent(e) du ${DT.fr(abs[0].from)} au ${DT.fr(abs[0].to)} : session incompatible.`);
  if (L.training.items.some(i => i.tid === tid && i.pid === pid)) err('Cette inscription existe déjà.');
  if (D.trainCost(L) + t.cost > D.TRAIN_BUDGET) err(`Budget formation dépassé : ${eur(D.trainCost(L) + t.cost)} pour ${eur(D.TRAIN_BUDGET)} votés (ligne B20).`);
  L.training.seq++; L.training.items.push(it);
  log(L, 'training', `Inscription de ${p.name} : ${t.t.split(' :')[0]} le ${DT.fr(date)} (${eur(t.cost)} HT)`); return it;
};
A['training.remove'] = (L, { id }) => { if (L.training.sent) err('Plan transmis : il est figé.'); const i = L.training.items.find(x => x.id === id) || err('Inscription introuvable.'); L.training.items = L.training.items.filter(x => x !== i); return i; };
A['training.send'] = (L) => {
  if (L.training.sent) err('Déjà transmis.'); if (!L.training.items.length) err('Le plan est vide.');
  L.training.sent = { date: L.today, cost: D.trainCost(L), n: L.training.items.length };
  log(L, 'training', `Plan de développement des compétences 2027 transmis à Laura Bonnet (${eur(D.trainCost(L))} HT)`); return L.training.sent;
};

// ---------- astreintes
A['oncall.assign'] = (L, { w, pid }) => {
  const x = Q.week(L, w) || err('Semaine inconnue.'); if (D.weekEnd(x) < L.today) err('Cette semaine est passée.');
  if (x.from <= L.today) err('Semaine en cours : l\'astreinte en cours ne se réaffecte pas depuis le planning, passe par l\'escalade.');
  if (pid && !D.person(L, pid)) err('Personne inconnue.');
  x.pid = pid || null; if (L.oncall.pub[x.q]) x.changed = L.today;
  log(L, 'oncall', `${w} : ${pid ? D.who(L, pid) : 'non couverte'}`); return x;
};
A['oncall.esc'] = (L, { k, v }) => { if (k === 'n3') L.oncall.esc.n3 = v || ''; else { if (!D.ESC_DOMAINS.some(d => d[0] === k)) err('Domaine inconnu.'); L.oncall.esc.n2[k] = v || ''; } return L.oncall.esc; };
A['oncall.comp'] = (L, { patch = {} }) => { const c = L.oncall.comp; if ('forfait' in patch) c.forfait = patch.forfait; if ('interv' in patch) c.interv = patch.interv; if ('trajet' in patch) c.trajet = !!patch.trajet; return c; };
A['oncall.publish'] = (L, { q }) => {
  const iss = D.quarterIssues(L, q); if (iss.length) err(`${iss.length} semaine(s) en anomalie : ${iss[0][0].w}, ${iss[0][1][0]}.`);
  const ci = D.compIssues(L); if (ci.length) err('Compensation : ' + ci[0] + '.');
  const ei = D.escIssues(L); if (ei.length) err('Escalade : ' + ei[0] + '.');
  const first = L.oncall.weeks.filter(w => w.q === q && w.from > L.today).map(w => w.from).sort()[0];
  if (first && DT.diff(L.today, first) < D.NOTICE_DAYS && !L.oncall.pub[q]) err(`Première semaine dans ${DT.diff(L.today, first)} jours : le délai de prévenance est de ${D.NOTICE_DAYS} jours.`);
  L.oncall.pub[q] = L.today; L.oncall.weeks.filter(w => w.q === q).forEach(w => { w.changed = null; });
  log(L, 'oncall', `Planning d'astreinte ${q} publié`); return L.oncall.pub[q];
};
A['oncall.notify'] = (L, { q }) => {
  if (!L.oncall.pub[q]) err('Publie d\'abord le planning.');
  const iss = D.quarterIssues(L, q); if (iss.length) err(`Planning en anomalie (${iss[0][0].w}) : corrige avant de notifier.`);
  const list = L.oncall.weeks.filter(w => w.q === q && w.from > L.today);
  for (const w of list) {
    if (w.changed && DT.diff(L.today, w.from) < 2) err(`${w.w} : moins d'un jour franc avant le début, même en circonstances exceptionnelles.`);
    L.oncall.notified[w.w] = L.today; w.changed = null;
  }
  log(L, 'oncall', `Programmation individuelle ${q} envoyée à ${[...new Set(list.map(w => D.who(L, w.pid)))].join(', ')}`); return L.oncall.notified;
};

// ---------- temps et interventions
A['time.seg'] = (L, { iv, k, tte }) => { const x = Q.iv(L, iv) || err('Intervention introuvable.'); const s = x.segs[+k] || err('Segment introuvable.'); s.tte = !!tte; log(L, 'time', `${iv} : ${D.SEG[s.k].toLowerCase()} ${s.from}–${s.to} ${tte ? 'décompté' : 'non décompté'} en travail effectif`); return s; };
A['time.idle'] = (L, { v }) => { if (!['repos', 'travail'].includes(v)) err('Valeur inconnue.'); L.time.idle = v; log(L, 'time', `Heures d'astreinte sans intervention décomptées comme ${v === 'repos' ? 'temps de repos' : 'temps de travail'}`); return v; };
A['time.day'] = (L, { pid, d, s, e, p }) => {
  const x = (L.time.days[pid] || {})[d] || err('Journée introuvable.');
  if (HM.at(d, x.s) <= HM.at(L.today, L.now)) err('Journée commencée ou passée : le temps réalisé ne se réécrit pas.');
  if (!HM.ok(s) || !HM.ok(e)) err('Horaires au format HH:MM.'); const pause = parseNum(p == null ? x.p : p);
  if (isNaN(pause) || pause < 20) err('Pause d\'au moins 20 minutes dès 6 heures de travail (art. L. 3121-16).');
  if (HM.m(e) <= HM.m(s)) err('Fin avant le début.');
  const net = HM.m(e) - HM.m(s) - pause; const st = D.person(L, pid).status;
  if (st === '35h' && net > 600) err('Plus de 10 heures de travail effectif sur la journée.');
  if (st === '35h' && net < 7 * 60) err('Journée de moins de 7 heures : l\'horaire contractuel de 35 heures n\'est pas respecté (sauf accord du salarié, à formaliser avec RH).');
  x.s = s; x.e = e; x.p = pause; log(L, 'time', `${D.who(L, pid)} le ${DT.fr(d)} : ${s} – ${e}`); return x;
};
A['time.ack'] = (L, { id, action }) => {
  const v = D.violations(L).find(x => x.id === id) || err('Écart introuvable (déjà corrigé ?).'); if (!v.past) err('Écart à venir : corrige le planning au lieu de le consigner.');
  if (!D.ACK_OPTS.some(o => o[0] === action)) err('Choisis une action.'); L.time.acks[id] = { action, d: L.today };
  log(L, 'time', `Écart consigné : ${v.t}`); return L.time.acks[id];
};
A['time.comp'] = (L, { pid, v }) => { if (!D.COMP_OPTS.some(o => o[0] === v)) err('Compensation inconnue.'); L.time.comp[pid] = v; return v; };
A['time.recap'] = (L, { pid, month }) => {
  const ws = D.oncallWeeksIn(L, pid, month); if (!ws.length) err(`${D.who(L, pid)} n'a pas été d'astreinte en ${month === '2027-01' ? 'janvier' : month}.`);
  const ivs = L.time.interv.filter(i => i.pid === pid && i.date.slice(0, 7) === month);
  if (ivs.length && !L.time.comp[pid]) err('Fixe d\'abord la compensation des interventions de ce salarié.');
  if (L.time.idle !== 'repos') err('Paramétrage incohérent : les heures d\'astreinte sans intervention sont décomptées comme du travail.');
  L.time.recaps[pid] = { d: L.today, month, weeks: ws.map(w => w.w), hours: ws.length * D.ONCALL_HOURS, interv: ivs.reduce((s, i) => s + D.intervMinutes(i), 0), forfait: ws.length * (parseNum(L.oncall.comp.forfait) || 0), comp: L.time.comp[pid] || '' };
  log(L, 'time', `Récapitulatif mensuel d'astreinte remis à ${D.who(L, pid)}`); return L.time.recaps[pid];
};
A['time.rh'] = (L) => {
  const past = D.violations(L).filter(v => v.past); const miss = past.filter(v => !L.time.acks[v.id]);
  if (miss.length) err(`${miss.length} écart(s) passé(s) non consigné(s).`);
  L.time.rh = { d: L.today, n: past.length }; log(L, 'time', `Écarts de janvier transmis à Laura Bonnet (${past.length})`); return L.time.rh;
};

// ---------- entretiens
const lockRev = r => { if (r.state === 'Signé') err('Compte rendu signé : il ne se modifie plus.'); };
A['review.obj.add'] = (L, { pid, lib, target, due }) => { const r = L.reviews.annual[pid] || err('Entretien introuvable.'); lockRev(r); need(lib, 'Choisis un objectif.'); r.objs.push({ lib, target: target == null ? '' : String(target), due: due || '' }); r.state = r.state === 'Réalisé' ? 'À préparer' : r.state; return r; };
A['review.obj.set'] = (L, { pid, k, patch = {} }) => { const r = L.reviews.annual[pid] || err('Entretien introuvable.'); lockRev(r); const o = r.objs[+k] || err('Objectif introuvable.'); Object.assign(o, patch); return o; };
A['review.obj.remove'] = (L, { pid, k }) => { const r = L.reviews.annual[pid] || err('Entretien introuvable.'); lockRev(r); r.objs.splice(+k, 1); return r; };
A['review.theme'] = (L, { pid, t, on }) => { const r = L.reviews.annual[pid] || err('Entretien introuvable.'); lockRev(r); r.themes = on ? [...new Set(r.themes.concat(t))] : r.themes.filter(x => x !== t); return r; };
A['review.hold'] = (L, { pid }) => {
  const r = L.reviews.annual[pid] || err('Entretien introuvable.'); lockRev(r); const iss = D.reviewIssues(L, pid); if (iss.length) err(iss[0]);
  r.state = 'Réalisé'; r.at = L.today; log(L, 'review', `Entretien annuel de ${D.who(L, pid)} réalisé`); return r;
};
A['review.share'] = (L, { pid }) => {
  const r = L.reviews.annual[pid] || err('Entretien introuvable.'); if (r.state !== 'Réalisé') err('Mène d\'abord l\'entretien.');
  r.state = 'Signé'; r.comment = pid === 'sb' ? 'D\'accord avec les objectifs. Je souhaite que les changements pare-feu soient planifiés hors soirs de match pour me former sereinement.' : 'Objectifs clairs. Merci pour la formation Linux, c\'est ce que j\'attendais.';
  log(L, 'review', `Compte rendu partagé avec ${D.who(L, pid)}, commenté et signé`); return r;
};
A['pro.set'] = (L, { pid = 'lm', patch = {} }) => { const r = L.reviews.pro[pid] || err('Entretien introuvable.'); if (r.state === 'Réalisé' && r.copy) err('Entretien clos.'); Object.assign(r, patch); return r; };
A['pro.hold'] = (L, { pid = 'lm' }) => {
  const r = L.reviews.pro[pid] || err('Entretien introuvable.');
  if (r.eval) err('L\'entretien de parcours professionnel ne porte pas sur l\'évaluation du travail : retire ce point, il relève de l\'entretien annuel.');
  need(r.project, 'Note le projet professionnel exprimé par la salariée.'); need(r.training, 'Associe au moins une action de formation au projet.');
  const miss = D.PRO_INFO.filter(i => !r.info.includes(i[0])); if (miss.length) err('Information obligatoire manquante : ' + miss[0][1] + '.');
  r.state = 'Réalisé'; r.at = L.today; log(L, 'review', `Entretien de parcours professionnel de ${D.who(L, pid)} réalisé`); return r;
};
A['pro.copy'] = (L, { pid = 'lm' }) => { const r = L.reviews.pro[pid]; if (r.state !== 'Réalisé') err('Mène d\'abord l\'entretien.'); r.copy = true; log(L, 'review', `Copie du compte rendu remise à ${D.who(L, pid)}`); return r; };
A['recad.set'] = (L, { pid = 'hb', patch = {} }) => { const r = L.reviews.recad[pid] || err('Dossier introuvable.'); Object.assign(r, patch); return r; };
A['recad.hold'] = (L, { pid = 'hb' }) => {
  const r = L.reviews.recad[pid] || err('Dossier introuvable.');
  if (r.format === 'avert') err('Un avertissement est une sanction disciplinaire : il se décide avec RH, par écrit motivé, après analyse des faits. Commence par un recadrage.');
  if (r.format !== 'oral') err('Choisis la forme de l\'échange : un recadrage se fait en tête-à-tête.');
  need(r.facts, 'Appuie-toi sur des faits.'); need(r.follow, 'Fixe une date de point de suivi.'); if (!DT.ok(r.follow) || r.follow <= L.today) err('Date de suivi invalide.');
  r.state = 'Réalisé'; r.at = L.today; log(L, 'review', `Entretien de recadrage avec ${D.who(L, pid)} : compte rendu remis`); return r;
};

// ---------- recrutement
const H = L => L.hiring;
A['job.set'] = (L, { patch = {} }) => { const j = H(L).job; if (j.state === 'Validée') err('Fiche validée : repasse-la en brouillon pour la modifier.'); Object.assign(j, patch); return j; };
A['job.reopen'] = (L) => { if (H(L).ad.state === 'Publiée') err('Annonce publiée : la fiche est figée.'); H(L).job.state = 'Brouillon'; return H(L).job; };
D.jobIssues = function (L) {
  const j = H(L).job, out = []; const ms = j.missions.map(m => D.JOB_MISSIONS.find(x => x[0] === m)).filter(Boolean);
  ms.filter(m => !m[2]).forEach(m => out.push(`« ${m[1]} » ne relève pas d'un poste d'administrateur systèmes`));
  if (ms.filter(m => m[2]).length < 4) out.push('Au moins quatre missions réelles du poste');
  if (!j.missions.includes('m4')) out.push('L\'astreinte est une sujétion du poste : elle figure dans la fiche');
  if (!j.statut) out.push('Statut à préciser');
  else {
    const g = D.GRID_SAL[j.statut]; const a = parseNum(j.salMin), b = parseNum(j.salMax);
    if (!g) out.push('Pas de grille salariale pour ce statut : le poste est d\'un niveau technicien ou cadre');
    else if (isNaN(a) || isNaN(b) || a >= b) out.push('Fourchette de rémunération à renseigner (minimum < maximum)');
    else if (a < g[0] || b > g[1]) out.push(`Fourchette hors de la grille interne (${num(g[0])} à ${num(g[1])} € brut annuel)`);
    if (+j.trial !== D.TRIAL[j.statut]) out.push(`Période d'essai : ${D.TRIAL[j.statut]} mois au plus pour ce statut (art. L. 1221-19), c'est la durée retenue chez Aurora`);
  }
  return out;
};
A['job.validate'] = (L) => { const iss = D.jobIssues(L); if (iss.length) err(iss[0] + '.'); H(L).job.state = 'Validée'; log(L, 'hiring', 'Fiche de poste validée avec Laura Bonnet'); return H(L).job; };
D.salText = L => { const j = H(L).job; const a = parseNum(j.salMin), b = parseNum(j.salMax); return isNaN(a) || isNaN(b) ? '[fourchette à définir]' : `${num(a)} à ${num(b)} €`; };
A['ad.snip'] = (L, { id, on }) => { const ad = H(L).ad; if (ad.state === 'Publiée') err('Annonce publiée.'); ad.on = on ? [...new Set(ad.on.concat(id))] : ad.on.filter(x => x !== id); return ad; };
A['ad.publish'] = (L) => {
  const ad = H(L).ad; if (H(L).job.state !== 'Validée') err('Valide d\'abord la fiche de poste.');
  const bad = D.SNIPS.filter(s => s[2] === 'discr' && ad.on.includes(s[0]));
  if (bad.length) err(`Mention discriminatoire (${bad[0][3]}) : « ${bad[0][1]} ». Code du travail, art. L. 1132-1 et L. 5321-2 ; Code pénal, art. 225-2.`);
  const miss = D.SNIPS.filter(s => s[2] === 'req' && !ad.on.includes(s[0])); if (miss.length) err(`Mention attendue absente : « ${miss[0][1].replace('{SAL}', D.salText(L))} ».`);
  ad.state = 'Publiée'; ad.at = L.today; log(L, 'hiring', 'Annonce publiée sur le site carrières et les jobboards'); return ad;
};
A['grid.set'] = (L, { id, w }) => { if (H(L).gridLocked) err('Grille verrouillée : les entretiens ont commencé avec elle.'); const v = parseNum(w); if (isNaN(v) || v < 0 || v > 100) err('Pondération entre 0 et 100.'); H(L).grid[id] = v; return H(L).grid; };
A['grid.lock'] = (L) => { const iss = D.gridIssues(L); if (iss.length) err(iss[0] + '.'); H(L).gridLocked = true; log(L, 'hiring', 'Grille d\'entretien verrouillée, identique pour tous les candidats'); return true; };
A['hire.choose'] = (L, { id }) => {
  if (!H(L).gridLocked) err('Verrouille d\'abord la grille : on ne choisit pas avant d\'avoir évalué tout le monde de la même façon.');
  const c = D.CANDS.find(x => x.id === id) || err('Candidat inconnu.'); if (H(L).chosen) err('Un candidat est déjà retenu.');
  H(L).chosen = id; log(L, 'hiring', `Proposition d'embauche à ${c.name}`); return c;
};
A['hire.letters'] = (L) => { if (!H(L).chosen) err('Retiens d\'abord un candidat.'); H(L).letters = true; log(L, 'hiring', 'Réponses personnalisées envoyées aux trois autres candidats'); return true; };
A['onb.toggle'] = (L, { id, on }) => { const o = H(L).onb; if (o.state === 'Validé') err('Plan validé.'); o.on = on ? [...new Set(o.on.concat(id))] : o.on.filter(x => x !== id); return o; };
A['onb.parrain'] = (L, { pid }) => { const o = H(L).onb; if (o.state === 'Validé') err('Plan validé.'); o.parrain = pid || ''; return o; };
D.trialEnd = L => DT.add(DT.addMonths(H(L).start, +H(L).job.trial || D.TRIAL.cadre), -1);
D.onbIssues = function (L) {
  const o = H(L).onb, out = [];
  D.ONBOARD.filter(x => !x[3] && o.on.includes(x[0])).forEach(x => out.push(x[0] === 'ob9' ? 'Droits d\'administration du domaine dès le premier jour : contraire au moindre privilège, un compte standard d\'abord, un compte adm- séparé ensuite' : 'Astreinte dès la première semaine : il faut connaître l\'environnement et être habilité'));
  D.ONBOARD.filter(x => x[3] && !o.on.includes(x[0])).forEach(x => out.push(`Étape manquante : ${x[1]} · ${x[2]}`));
  const p = D.person(L, o.parrain);
  if (!o.parrain) out.push('Aucun parrain désigné'); else if (!p || p.status === 'ext' || p.status === 'app' || o.parrain === 'me') out.push('Le parrain est un pair permanent de l\'équipe, pas le manager, un alternant ni un prestataire');
  return out;
};
A['onb.validate'] = (L) => { if (!H(L).chosen) err('Aucune recrue.'); const iss = D.onbIssues(L); if (iss.length) err(iss[0] + '.'); H(L).onb.state = 'Validé'; log(L, 'hiring', `Plan d'intégration validé, bilan avant le ${DT.fr(D.trialEnd(L))}`); return H(L).onb; };

// ---------- prestataire
const V = L => L.vendor;
A['tk.qual'] = (L, { id, prio, excl }) => {
  const t = Q.ticket(id) || err('Ticket inconnu.'); if (V(L).penalty) err('Pénalités notifiées : la revue du rapport est close.');
  const cur = D.tkQual(L, t); V(L).tk[id] = { prio: prio || cur.prio, excl: excl == null ? cur.excl : !!excl };
  log(L, 'vendor', `${id} requalifié : ${V(L).tk[id].prio}${V(L).tk[id].excl ? ', exclu du calcul' : ''}`); return V(L).tk[id];
};
A['report.contest'] = (L) => { if (Object.keys(V(L).tk).length === 0) err('Revois d\'abord les tickets du rapport.'); V(L).report = 'Contesté le ' + DT.fr(L.today); log(L, 'vendor', 'Rapport mensuel de février contesté auprès d\'Ondalis'); return V(L).report; };
A['pen.notify'] = (L, { amount, via }) => {
  if (V(L).penalty) err('Déjà notifiées.'); const p = D.penalty(L); const a = parseNum(amount);
  if (isNaN(a)) err('Montant invalide.'); if (!near(a, p.amount, 0.5)) err(`Le montant ne correspond pas au calcul contractuel (${eur(p.amount)} avec ta qualification actuelle).`);
  if (via !== 'LRAR') err('Le contrat (art. 11.4) exige une notification par lettre recommandée avec accusé de réception.');
  const dl = DT.add('2027-03-05', D.CT_ONDA.noticeDays); if (L.today > dl) err('Délai contractuel de notification dépassé.');
  V(L).penalty = { amount: r2(a), d: L.today, n: p.n }; log(L, 'vendor', `Pénalités de février notifiées : ${eur(a)}`); return V(L).penalty;
};
A['pres.fix'] = (L, { id }) => {
  const p = D.PRES.find(x => x[0] === id) || err('Indice inconnu.'); if (!p[3]) err('Ce point n\'est pas un indice de subordination : un badge prestataire et l\'outillage du prestataire sont la norme.');
  V(L).pres[id] = L.today;
  if (id === 'p5') { const bg = D.person(L, 'bg'); bg.account = 'prest-bguerin'; }
  if (id === 'p2') { const bg = D.person(L, 'bg'); bg.team = false; }
  log(L, 'vendor', `Correction : ${p[2]}`); return V(L).pres;
};
A['copil.set'] = (L, { patch = {} }) => { const c = V(L).copil; if (c.state === 'Convoqué') err('COPIL déjà convoqué.'); Object.assign(c, patch); return c; };
D.copilIssues = function (L) {
  const c = V(L).copil, out = [];
  if (!DT.ok(c.date) || c.date <= L.today || DT.diff(L.today, c.date) > 45) out.push('Date dans les 45 jours à venir (le trimestre se termine)');
  ['kh', 'me', 'ondam'].filter(w => !c.who.includes(w)).forEach(w => out.push(`Participant attendu : ${D.who(L, w)}`));
  if (c.who.includes('bg') || c.who.includes('ql')) out.push('Le COPIL réunit les responsables du contrat des deux côtés, pas les intervenants techniques');
  D.COPIL_ITEMS.filter(i => i[2] && !c.items.includes(i[0])).forEach(i => out.push(`Point manquant : ${i[1]}`));
  D.COPIL_ITEMS.filter(i => !i[2] && c.items.includes(i[0])).forEach(() => out.push('L\'évaluation et la rémunération de Bastien relèvent d\'Ondalis, son employeur'));
  return out;
};
A['copil.send'] = (L) => { const iss = D.copilIssues(L); if (iss.length) err(iss[0] + '.'); V(L).copil.state = 'Convoqué'; log(L, 'vendor', `COPIL Ondalis convoqué le ${DT.fr(V(L).copil.date)}`); return V(L).copil; };
A['rev.request'] = (L, { items = [], test }) => {
  if (items.includes('r7')) err('Hors sujet : la réversibilité porte sur ce qu\'il faut pour reprendre le service.');
  if (items.length < 5) err('Plan trop mince : configurations, documentation, inventaire, secrets, transfert de connaissances au minimum.');
  if (!DT.ok(test) || test <= L.today || test > '2027-12-31') err('Fixe une date d\'exercice de réversibilité dans l\'année.');
  V(L).rev = { items: items.slice(), test, state: 'Demandé', d: L.today }; log(L, 'vendor', 'Plan de réversibilité demandé à Ondalis'); return V(L).rev;
};

// ---------- reporting
const R = L => L.report;
A['tile.add'] = (L, { id }) => { if (R(L).note.state === 'Envoyée') err('Note envoyée.'); if (!D.TILES.some(t => t[0] === id)) err('Indicateur inconnu.'); if (Q.tile(L, id)) return; if (R(L).tiles.length >= 8) err('Huit tuiles au plus : un tableau de bord de direction se lit en une minute.'); R(L).tiles.push({ id, v: '' }); return R(L).tiles; };
A['tile.remove'] = (L, { id }) => { if (R(L).note.state === 'Envoyée') err('Note envoyée.'); R(L).tiles = R(L).tiles.filter(t => t.id !== id); return R(L).tiles; };
A['tile.val'] = (L, { id, v }) => { const t = Q.tile(L, id) || err('Tuile absente.'); if (R(L).note.state === 'Envoyée') err('Note envoyée.'); t.v = String(v == null ? '' : v); return t; };
D.tileOk = (L, id) => { const t = Q.tile(L, id); if (!t) return false; const v = parseNum(t.v); return !isNaN(v) && near(v, D.tileTruth(id), D.tileTol[id] + 1e-9); };
A['risk.top'] = (L, { id, on }) => { if (R(L).note.state === 'Envoyée') err('Note envoyée.'); const t = R(L).top; if (on) { if (t.length >= 3 && !t.includes(id)) err('Trois risques au plus en comité.'); if (!t.includes(id)) t.push(id); } else R(L).top = t.filter(x => x !== id); return R(L).top; };
A['note.set'] = (L, { patch = {} }) => { const n = R(L).note; if (n.state === 'Envoyée') err('Note envoyée.'); Object.assign(n, patch); return n; };
A['note.send'] = (L) => {
  const n = R(L).note; if (n.state === 'Envoyée') err('Déjà envoyée.'); need(n.h, 'Choisis le message principal.');
  if (!n.msgs.length) err('Ajoute les messages clés.'); if (n.msgs.length > 3) err('Une page : trois messages au plus.');
  need(n.dec, 'Termine par la décision demandée.'); if (!n.to.length) err('Destinataires ?');
  if (n.to.includes('team')) err('La note s\'adresse au comité de direction ; l\'équipe aura sa propre restitution.');
  if (R(L).tiles.length < 4) err('Joins un tableau de bord d\'au moins quatre indicateurs.');
  n.state = 'Envoyée'; n.at = L.today; log(L, 'report', 'Note de synthèse du T1 envoyée au comité de direction'); return n;
};

// ---------- crise d'avril
A['pf.set'] = (L, { id, state }) => {
  const it = D.PORTF.find(x => x.id === id) || err('Projet inconnu.'); if (!D.PF_STATES.includes(state)) err('État inconnu.');
  if (state === 'Rephasé' && !it.reph) err('Ce projet n\'a pas de découpage en phases : retiens-le ou soumets-le à arbitrage.');
  if (state === 'Reporté' && it.nat === 'métier') err(`Le report d'un projet demandé par ${it.by.toLowerCase().replace('direction des ', 'la direction des ')} ne se décide pas seul : soumets-le à l'arbitrage du comité de direction.`);
  if ((state === 'Reporté' || state === 'Arbitrage CODIR') && it.nat === 'sécurité') err('Projet de sécurité inscrit au plan de traitement des risques : le reporter exige une acceptation formelle du risque par la direction, pas une décision de charge.');
  L.pf[id] = state; log(L, 'pf', `${it.t} : ${state}`); return L.pf;
};
A['alloc.set'] = (L, { pid, act, v }) => {
  const p = D.person(L, pid) || err('Personne inconnue.'); if (p.status === 'ext' || p.status === 'app') err('Seuls les salariés permanents portent une activité.');
  const x = D.ACTS.find(a => a[0] === act) || err('Activité inconnue.'); const n = parseNum(v); if (isNaN(n) || n < 0 || n > 100) err('Pourcentage entre 0 et 100.');
  if (n > 0 && D.absentOn(L, pid, L.today)) err(`${p.name} est absent(e) : on ne lui affecte rien.`);
  if (n > 0 && x[3] && D.lvl(L, pid, x[3]) < 2) err(`${p.name} n'est pas autonome sur « ${D.skill(x[3]).t} ».`);
  L.alloc[pid] = L.alloc[pid] || {}; if (n) L.alloc[pid][act] = n; else delete L.alloc[pid][act];
  log(L, 'alloc', `${p.name} : ${x[1]} ${n} %`); return L.alloc[pid];
};
A['leave.decide'] = (L, { id, ok, motif, alt }) => {
  const a = Q.leave(L, id) || err('Demande introuvable.'); if (a.state !== 'Demandé') err('Demande déjà traitée.');
  if (!ok) { need(motif, 'Un refus se motive.'); if (!DT.ok(alt)) err('Propose une autre période.'); a.state = 'Refusé'; a.motif = motif; a.alt = alt; }
  else a.state = 'Validé';
  log(L, 'leave', `Congés de ${D.who(L, a.pid)} du ${DT.fr(a.from)} au ${DT.fr(a.to)} : ${a.state.toLowerCase()}`); return a;
};
D.sdCoverage = (L, from, to) => DT.range(from, to).filter(DT.workday).filter(d => ['lm', 'hb'].every(p => D.absentOn(L, p, d)));
A['conflict.step'] = (L, { id }) => {
  const bad = D.CONFLICT_BAD.find(x => x[0] === id); if (bad) { L.crisis.warned.push(id); err(bad[2]); }
  const s = D.CONFLICT_STEPS.find(x => x[0] === id) || err('Étape inconnue.'); const done = L.crisis.steps;
  if (done.includes(id)) err('Déjà fait.');
  const before = D.CONFLICT_STEPS.filter(x => x[2] < s[2]).map(x => x[0]); const miss = before.filter(x => !done.includes(x));
  if (miss.length) err(`Trop tôt : ${D.CONFLICT_STEPS.find(x => x[0] === miss[0])[1].split(' (')[0].toLowerCase()} d'abord.`);
  done.push(id); log(L, 'crisis', `Conflit : ${s[1].split(' :')[0].split(' (')[0]}`); return done;
};
A['health.act'] = (L, { id }) => {
  const bad = D.HEALTH_BAD.find(x => x[0] === id); if (bad) { L.crisis.warned.push(id); err(bad[2]); }
  const h = D.HEALTH.find(x => x[0] === id) || err('Action inconnue.'); if (!L.crisis.health.includes(id)) L.crisis.health.push(id);
  log(L, 'crisis', h[1].split(' (')[0]); return L.crisis.health;
};
A['cnote.set'] = (L, { patch = {} }) => { const n = L.crisis.note; if (n.state === 'Envoyée') err('Note envoyée.'); Object.assign(n, patch); return n; };
A['cnote.send'] = (L) => {
  const n = L.crisis.note; if (n.state === 'Envoyée') err('Déjà envoyée.'); if (n.to !== 'kh') err('La note de situation part d\'abord à Karim, ton responsable, qui porte l\'arbitrage au comité.');
  if (n.items.length < 3) err('Trop court pour décider.'); n.state = 'Envoyée'; n.at = L.today; log(L, 'crisis', 'Note de situation envoyée à Karim Haddad'); return n;
};
A['seen'] = (L, { k }) => { L.seen[k] = true; return L.seen; };

// ===================================================================== tableau de bord : points à traiter
D.alerts = function (L) {
  const out = []; const sp = D.spofs(L).filter(k => !D.covered(L, k));
  if (sp.length) out.push({ lvl: 'ko', t: `${sp.length} compétence(s) critique(s) reposent sur une seule personne sans relève planifiée.`, go: 'skills' });
  if (!L.training.sent) out.push({ lvl: 'warn', t: 'Plan de formation 2027 à transmettre à RH.', go: 'training' });
  const q1 = D.quarterIssues(L, 'T1'); if (q1.length && !L.oncall.pub.T1) out.push({ lvl: 'ko', t: `Planning d'astreinte du T1 : ${q1.length} semaine(s) en anomalie.`, go: 'oncall' });
  const q2 = D.quarterIssues(L, 'T2'); if (q2.length && L.today >= '2027-04-01') out.push({ lvl: 'ko', t: `Planning d'astreinte du T2 : ${q2.length} semaine(s) en anomalie.`, go: 'oncall/T2' });
  if (L.today >= '2027-02-01' && L.today < '2027-03-01') { const v = D.violations(L); const fut = v.filter(x => !x.past); const unk = v.filter(x => x.past && !L.time.acks[x.id]); if (fut.length) out.push({ lvl: 'ko', t: `${fut.length} écart(s) à venir sur les temps de repos.`, go: 'time' }); if (unk.length) out.push({ lvl: 'warn', t: `${unk.length} écart(s) passé(s) à consigner.`, go: 'time/gaps' }); }
  const pro = L.people.filter(p => p.status === '35h' || p.status === 'fj').filter(p => D.proDue(p) < L.today && !(L.reviews.pro[p.id] && L.reviews.pro[p.id].state === 'Réalisé'));
  pro.forEach(p => out.push({ lvl: 'warn', t: `Entretien de parcours professionnel de ${p.name} en retard (échéance ${DT.fr(D.proDue(p))}).`, go: 'reviews/pro' }));
  if (L.today >= '2027-03-05' && L.today <= '2027-04-04' && !L.vendor.penalty) out.push({ lvl: 'warn', t: 'Rapport Ondalis de février reçu le 5 mars : pénalités notifiables jusqu\'au 4 avril.', go: 'vendor/report' });
  if (L.today >= '2027-04-12') { const over = ['ql', 'sb', 'jp'].filter(p => D.load(L, p) > 100); if (over.length) out.push({ lvl: 'ko', t: `Charge supérieure à 100 % : ${over.map(p => D.first(L, p)).join(', ')}.`, go: 'load' }); if (D.pfLoad(L) > D.capacity(L)) out.push({ lvl: 'ko', t: `Portefeuille : ${D.pfLoad(L)} j-h retenus pour ${D.capacity(L)} disponibles.`, go: 'portfolio' }); }
  L.leaves.filter(a => a.state === 'Demandé').forEach(a => out.push({ lvl: 'info', t: `Demande de congés de ${D.who(L, a.pid)} du ${DT.fr(a.from)} au ${DT.fr(a.to)}.`, go: 'leave' }));
  return out;
};
D.search = function (L, q) {
  const n = norm(q); if (n.length < 2) return []; const out = [];
  L.people.forEach(p => { if (norm(p.name + ' ' + p.role).includes(n)) out.push(['Personne', p.name + ' · ' + p.role, 'team/' + p.id]); });
  D.SKILLS.forEach(k => { if (norm(k.t).includes(n)) out.push(['Compétence', k.t, 'skills']); });
  D.TRAININGS.forEach(t => { if (norm(t.t).includes(n)) out.push(['Formation', t.t.split(' :')[0], 'training']); });
  L.oncall.weeks.forEach(w => { if (norm(w.w).includes(n)) out.push(['Astreinte', `${w.w} · ${DT.fr(w.from)}`, 'oncall/' + w.q]); });
  D.TICKETS.forEach(t => { if (norm(t.id + ' ' + t.t).includes(n)) out.push(['Ticket Ondalis', t.id + ' · ' + t.t, 'vendor/report']); });
  D.INCIDENTS.forEach(i => { if (norm(i.id + ' ' + i.svc).includes(n)) out.push(['Incident', i.id + ' · ' + i.svc, 'report/incidents']); });
  D.PORTF.forEach(p => { if (norm(p.id + ' ' + p.t).includes(n)) out.push(['Projet', p.id + ' · ' + p.t, 'portfolio']); });
  return out.slice(0, 14);
};

// ===================================================================== API passée aux objectifs
D.api = { D, q: Q, DT, HM, near };
if (typeof module !== 'undefined') module.exports = D;
})(typeof window !== 'undefined' ? window : globalThis);
