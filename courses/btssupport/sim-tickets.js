/* Uptime · Le centre de services (BTS SIO SISR) — modèle de l'assistance : tickets, priorité, délais, appels, prise en main, base de connaissances.
   Sans DOM. S'ajoute au moteur de parc (sim.js) : chaque geste est une opération X.A['module.verbe'] rejouable, donc sauvegardée par le journal L.ops.
   Le contenu (personnes, tickets de départ, réponses des utilisateurs) est dans sim-data.js. */
(function (G) {
'use strict';
const X = G.CSU, Q = X.q, A = X.A; const { need, req, inList } = X; const { DT, err, norm, p2 } = X.util;

// ===================================================================== vocabulaire
X.URG = ['', 'Très basse', 'Basse', 'Moyenne', 'Haute', 'Très haute'];
X.IMP = ['', 'Très bas', 'Bas', 'Moyen', 'Haut', 'Très haut'];
X.PRI = ['', 'Très basse', 'Basse', 'Moyenne', 'Haute', 'Très haute', 'Majeure'];
// matrice livrée avec l'outil : X.MATRIX[urgence][impact]. « Majeure » n'en sort jamais : elle se choisit à la main
X.MATRIX = [0, [0, 1, 1, 2, 2, 2], [0, 1, 2, 2, 3, 3], [0, 2, 2, 3, 4, 4], [0, 2, 3, 4, 4, 5], [0, 2, 3, 4, 5, 5]];
X.TICKET_STATES = ['Nouveau', 'En cours (Attribué)', 'En cours (Planifié)', 'En attente', 'Résolu', 'Clos'];
X.OPEN = t => !['Résolu', 'Clos'].includes(t.status);
X.TICKET_CATS = ['Matériel > Poste de travail', 'Matériel > Imprimante', 'Matériel > Caisse', 'Réseau > Accès à internet', 'Réseau > Équipement', 'Logiciel > Billetterie', 'Logiciel > Bureautique', 'Compte et accès > Mot de passe', 'Compte et accès > Droits', 'Sécurité > Message ou appel suspect', 'Achat > Matériel', 'Évolution > Logiciel'];
X.SOURCES = ['Helpdesk', 'Courriel', 'Téléphone', 'Direct', 'Écrit', 'Autre'];
X.WAITS = ['Réponse du demandeur', 'Fournisseur', 'Livraison de matériel', 'Décision d\'un responsable'];
X.LINKS = { rel: 'Lié à', dup: 'Duplique', dupby: 'Dupliqué par', child: 'Fils de', parent: 'Père de' };
const INV = { rel: 'rel', dup: 'dupby', dupby: 'dup', child: 'parent', parent: 'child' };
X.GROUPS = { n1: ['Centre de services (N1)', ['alternant.sio', 'lea.martin', 'hugo.bernard']], n2: ['Systèmes et réseaux (N2)', ['quentin.lemaire', 'sofiane.benali']] };
X.groupName = g => (X.GROUPS[g] || [''])[0];

// ===================================================================== temps : minutes depuis 1970, et heures ouvrées
const T = X.time = {
  n: (d, h) => { const [a, b] = String(h || '00:00').split(':').map(Number); return DT.n(d) * 1440 + a * 60 + b; },
  day: t => DT.s(Math.floor(t / 1440)), hm: t => { const m = ((t % 1440) + 1440) % 1440; return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`; },
  fr: t => `${DT.fr(T.day(t))} ${T.hm(t)}`,
  dur: m => { const s = m < 0 ? '−' : ''; m = Math.abs(Math.round(m)); const h = Math.floor(m / 60); return s + (h ? `${h} h${m % 60 ? ' ' + p2(m % 60) : ''}` : `${m} min`); },
};
// le centre de services est ouvert du lundi au samedi, de 8 h 30 à 18 h 30 : dix heures ouvrées par jour
X.HOURS = { from: 510, to: 1110, label: 'du lundi au samedi, de 8 h 30 à 18 h 30' };
const closed = d => new Date(d * 864e5).getUTCDay() === 0;
X.bizNext = t => { let d = Math.floor(t / 1440), m = t - d * 1440; if (m >= X.HOURS.to) { d++; m = X.HOURS.from; } if (m < X.HOURS.from) m = X.HOURS.from; while (closed(d)) { d++; m = X.HOURS.from; } return d * 1440 + m; };
X.bizAdd = (t, min) => { t = X.bizNext(t); for (;;) { const end = Math.floor(t / 1440) * 1440 + X.HOURS.to; if (t + min <= end) return t + min; min -= end - t; t = X.bizNext(end); } };
X.bizDiff = (a, b) => { if (b <= a) return 0; let s = 0; for (let d = Math.floor(a / 1440); d <= Math.floor(b / 1440); d++) if (!closed(d)) s += Math.max(0, Math.min(b, d * 1440 + X.HOURS.to) - Math.max(a, d * 1440 + X.HOURS.from)); return s; };
// entente de niveau de service d'Aurora : [prise en charge, résolution] en minutes ouvrées, par priorité
X.SLA = { 6: [10, 60], 5: [15, 120], 4: [30, 240], 3: [120, 480], 2: [240, 1440], 1: [600, 2400] };
/* Délais d'un ticket, à l'heure de la console. Le temps passé « En attente » ne compte pas : l'échéance recule d'autant. */
X.slaInfo = (L, t) => {
  const [tto, ttr] = X.SLA[t.pri], now = L.t, wait = t.waits.reduce((s, [a, b]) => s + X.bizDiff(a, b || now), 0), paused = t.status === 'En attente';
  const ttoDue = X.bizAdd(t.open, tto), ttrDue = X.bizAdd(t.open, ttr + wait), end = t.solved || now;
  const left = t.solved ? 0 : ttrDue >= now ? X.bizDiff(now, ttrDue) : -X.bizDiff(ttrDue, now), leftO = ttoDue >= now ? X.bizDiff(now, ttoDue) : -X.bizDiff(ttoDue, now);
  const lvl = t.solved ? (t.solved <= ttrDue ? 'ok' : 'ko') : paused ? 'mut' : left < 0 ? 'ko' : left < ttr * .25 ? 'warn' : 'ok';
  return { tto, ttr, ttoDue, ttrDue, wait, paused, left, leftO, lvl, ttoOk: (t.taken || now) <= ttoDue, ttrOk: end <= ttrDue, used: Math.min(100, Math.round(100 * X.bizDiff(t.open, end) / Math.max(1, ttr + wait))) };
};
const tick = (L, m) => { L.t += m; L.today = T.day(L.t); };
X.tick = tick;

// ===================================================================== textes : rubriques remplies, relecture
X.TPL = {
  sol: ['Cause', 'Ce qui a été fait', 'Vérifié'],
  esc: ['Constat', 'Déjà testé', 'Impact', 'Attendu'],
  kb: ['Symptôme', 'Cause', 'Solution', 'Vérification'],
  day: ['Bilan', 'Points à surveiller', 'Reste à faire'],
};
X.tplText = k => X.TPL[k].map(h => h + ' : ').join('\n');
// rubriques réellement remplies (12 caractères utiles au moins chacune)
X.filled = (text, k) => X.TPL[k].filter(h => { const o = X.TPL[k].map(x => x.replace(/[é]/g, '[ée]')).join('|'); const m = new RegExp(`(?:^|\\n)\\s*${h.replace(/[é]/g, '[ée]')}\\s*:([\\s\\S]*?)(?=\\n\\s*(?:${o})\\s*:|$)`, 'i').exec(text || ''); return !!m && m[1].trim().length >= 12; });
X.report = (text, k) => X.filled(text, k).length === X.TPL[k].length;
const JARGON = /\b(spooler|dns|dhcp|apipa|driver|reboot\w*|ping\w*|adresse ip|winget|cmd|processus|sla|n2|ttr|tto|\.ini)\b/i;
const SECRET = /(mot de passe|mdp|password)\s*(provisoire|temporaire|du compte|de la session)?\s*(est|sera|:|=)\s*\S+|aurora-\w*\d{2}\b/i;
const BLAME = /(votre|ta) faute|vous n'avez pas (su|lu)|il (suffisait|fallait) de lire|vous avez (cassé|mal)|encore vous/i;
X.lint = (text, { pub = true } = {}) => {
  const o = [], t = String(text || ''); let m;
  if (SECRET.test(t)) o.push({ k: 'ko', c: 'secret', m: 'Un mot de passe ne s\'écrit jamais dans un ticket : tout le service le lit, et il y reste.' });
  if ((m = BLAME.exec(t))) o.push({ k: 'ko', c: 'blame', m: `« ${m[0]} » accuse la personne. Décris la panne, pas son erreur.` });
  if (pub && (m = JARGON.exec(t))) o.push({ k: 'warn', c: 'jargon', m: `« ${m[0]} » : le demandeur lira ce texte. Connaît-il ce mot ?` });
  if (/[A-ZÉÈÀ]{12,}|!{2,}/.test(t)) o.push({ k: 'warn', c: 'ton', m: 'Les capitales et les points d\'exclamation donnent l\'impression de crier.' });
  return o;
};

// ===================================================================== tickets
const log = (L, t, f, a, b, by) => t.log.push({ t: L.t, by: by || L.me, f, o: String(a == null ? '' : a), n: String(b == null ? '' : b) });
const say = (L, t, by, text, x = {}) => { const f = Object.assign({ t: L.t, by, kind: 'Suivi', text, priv: false }, x); t.fu.push(f); return f; };
const take = (L, t) => { if (!t.taken) t.taken = L.t; };
const lvl = (v, what) => { const n = +v; return n >= 1 && n <= 5 ? n : err(`${what} : choisis une valeur dans la liste.`); };
X.newTicket = (L, f) => {
  const t = Object.assign({ id: ++L.seq.ticket, key: '', type: 'Incident', title: '', content: '', cat: '', urg: 3, imp: 3, pri: 3, manual: false, src: 'Helpdesk', loc: '', by: L.me, obs: [], tech: '', group: '', sup: '', status: 'Nouveau', why: '', open: L.t, taken: 0, solved: 0, closed: 0, reop: 0, waits: [], items: [], links: [], kb: [], valid: null, fu: [], log: [] }, f);
  if (!f.pri) t.pri = X.MATRIX[t.urg][t.imp]; L.tickets.push(t); return t;
};
A['ticket.add'] = (L, f) => {
  const title = req(f.title, 'Le titre est obligatoire.'), content = req(f.content, 'La description est obligatoire.');
  const p = { title, content, type: f.type === 'Demande' ? 'Demande' : 'Incident', cat: f.cat ? inList(f.cat, X.TICKET_CATS, 'Catégorie') : '', src: f.src ? inList(f.src, X.SOURCES, 'Source') : 'Helpdesk', by: f.by ? need(Q.user(L, f.by), 'Demandeur').login : L.me, urg: f.urg ? lvl(f.urg, 'Urgence') : 3, imp: f.imp ? lvl(f.imp, 'Impact') : 3, items: (f.items || []).map(i => ({ t: i.t, id: +i.id })) };
  const t = X.newTicket(L, p); t.mine = true; log(L, t, 'Création', '', X.userName(L, L.me)); assign(L, t, { tech: f.tech || '', group: f.group || '', sup: f.sup || '' }); tick(L, 2); return t.id;
};
function assign(L, t, p) {
  let any = false;
  if ('tech' in p && p.tech !== t.tech) { if (p.tech) need(Q.user(L, p.tech), 'Technicien'); log(L, t, 'Technicien', X.userName(L, t.tech), X.userName(L, p.tech)); t.tech = p.tech; any = any || !!p.tech; }
  if ('group' in p && p.group !== t.group) { if (p.group && !X.GROUPS[p.group]) err('Groupe inconnu.'); log(L, t, 'Groupe de techniciens', X.groupName(t.group), X.groupName(p.group)); t.group = p.group; any = any || !!p.group; }
  if ('sup' in p && String(p.sup) !== String(t.sup)) { const s = p.sup ? need(Q.supplier(L, p.sup), 'Fournisseur') : null; log(L, t, 'Fournisseur', X.supName(L, t.sup), s ? s.name : ''); t.sup = s ? s.id : ''; any = any || !!s; }
  if (any) { take(L, t); if (t.status === 'Nouveau') setStatus(L, t, 'En cours (Attribué)'); }
  return any;
}
function setStatus(L, t, s, why) {
  if (s === t.status) { if (s === 'En attente' && why) t.why = why; return; }
  if (t.status === 'En attente') { const w = t.waits[t.waits.length - 1]; if (w && !w[1]) w[1] = L.t; t.why = ''; }
  if (s === 'En attente') { t.waits.push([L.t, 0]); t.why = why || ''; }
  if (s === 'Nouveau' && t.taken) err('Ce ticket est déjà pris en charge : il ne redevient pas « Nouveau ».');
  if (s === 'Résolu' && !t.solved) t.solved = L.t; if (s === 'Clos') { t.closed = L.t; if (!t.solved) t.solved = L.t; }
  if (X.OPEN({ status: s })) { if (t.solved) t.reop++; t.solved = 0; t.closed = 0; if (s !== 'Nouveau') take(L, t); }
  log(L, t, 'Statut', t.status, s + (t.why ? ` (${t.why})` : '')); t.status = s;
}
A['ticket.set'] = (L, { id, patch }) => {
  const t = need(Q.ticket(L, id), 'Ticket'), p = Object.assign({}, patch);
  if ('title' in p) p.title = req(p.title, 'Le titre est obligatoire.'); if (p.cat) inList(p.cat, X.TICKET_CATS, 'Catégorie'); if (p.src) inList(p.src, X.SOURCES, 'Source'); if (p.type) inList(p.type, ['Incident', 'Demande'], 'Type'); if (p.status) inList(p.status, X.TICKET_STATES, 'Statut'); if (p.by) need(Q.user(L, p.by), 'Demandeur');
  if (p.status === 'Résolu' && !t.fu.some(f => f.kind === 'Solution')) err('Pour résoudre un ticket, ajoute une solution : le demandeur doit savoir ce qui a été fait.');
  if (p.status === 'En attente' && !(p.why || t.why)) err('Choisis la raison de l\'attente : elle explique pourquoi le délai est suspendu.');
  const show = { urg: v => X.URG[v], imp: v => X.IMP[v], pri: v => X.PRI[v], by: v => X.userName(L, v) }, NAME = { title: 'Titre', type: 'Type', cat: 'Catégorie', src: 'Source de la demande', urg: 'Urgence', imp: 'Impact', by: 'Demandeur', pri: 'Priorité' };
  for (const k of ['title', 'type', 'cat', 'src', 'by', 'urg', 'imp']) if (k in p) { const v = k === 'urg' ? lvl(p[k], 'Urgence') : k === 'imp' ? lvl(p[k], 'Impact') : p[k]; if (String(v) !== String(t[k])) { const f = show[k] || (x => x); log(L, t, NAME[k], f(t[k]), f(v)); t[k] = v; } }
  const old = t.pri; if ('pri' in p && +p.pri !== t.pri) { const n = +p.pri; if (!(n >= 1 && n <= 6)) err('Priorité : choisis une valeur dans la liste.'); t.pri = n; t.manual = n !== X.MATRIX[t.urg][t.imp]; } else if ('urg' in p || 'imp' in p) { t.pri = X.MATRIX[t.urg][t.imp]; t.manual = false; }
  if (old !== t.pri) log(L, t, 'Priorité', X.PRI[old], X.PRI[t.pri]);
  assign(L, t, p); if (p.status) setStatus(L, t, p.status, p.why); else if (p.why && t.status === 'En attente') t.why = p.why; tick(L, 1); return true;
};
A['ticket.items'] = (L, { id, add, del }) => { const t = need(Q.ticket(L, id), 'Ticket'); for (const i of add || []) { const a = need(Q.asset(L, i.id), 'Élément'); if (!t.items.some(k => k.t === i.t && k.id === +i.id)) { t.items.push({ t: i.t, id: +i.id }); log(L, t, 'Éléments', '', a.name); } } if (del) t.items = t.items.filter(k => !(k.t === del.t && k.id === +del.id)); tick(L, 1); return true; };
A['ticket.link'] = (L, { id, to, kind }) => {
  const a = need(Q.ticket(L, id), 'Ticket'), b = need(Q.ticket(L, to), 'Ticket lié'); if (a === b) err('Un ticket ne se lie pas à lui-même.'); if (!X.LINKS[kind]) err('Choisis le type de lien.');
  a.links = a.links.filter(k => k.id !== b.id).concat({ k: kind, id: b.id }); b.links = b.links.filter(k => k.id !== a.id).concat({ k: INV[kind], id: a.id }); log(L, a, 'Liens', '', `${X.LINKS[kind]} ${b.id}`); log(L, b, 'Liens', '', `${X.LINKS[INV[kind]]} ${a.id}`); tick(L, 1); return true;
};
A['ticket.unlink'] = (L, { id, to }) => { const a = need(Q.ticket(L, id), 'Ticket'), b = need(Q.ticket(L, to), 'Ticket lié'); a.links = a.links.filter(k => k.id !== b.id); b.links = b.links.filter(k => k.id !== a.id); return true; };
/* Réponses du demandeur : X.ANS[t.key] = { topics: [[motif, réponse, minutes]], def, ok, ko, valid: { login: [accord, texte] } } ;
   X.CHECKS[t.key](L) dit si la panne est réellement réparée. Le verdict est noté dans l'opération : une restauration ne le recalcule pas. */
X.ANS = {}; X.CHECKS = {};
const ans = t => X.ANS[t.key] || {};
const solve = (L, t, ok) => {
  setStatus(L, t, 'Résolu'); const a = ans(t);
  if (ok === true) { tick(L, 4); say(L, t, t.by, a.ok || 'C\'est bon, ça marche. Merci !', { auto: 1 }); setStatus(L, t, 'Clos'); }
  if (ok === false) { tick(L, 4); say(L, t, t.by, 'Je refuse la solution. ' + (a.ko || 'Le problème est toujours là.'), { auto: 1, ko: 1 }); setStatus(L, t, 'En cours (Attribué)'); }
  if (ok !== false) t.links.filter(k => k.k === 'dupby').forEach(k => { const d = Q.ticket(L, k.id); if (X.OPEN(d)) { say(L, d, L.me, `Résolu avec le ticket ${t.id}, qui décrit la même panne.`, { kind: 'Solution' }); take(L, d); setStatus(L, d, 'Résolu'); } });
};
A['ticket.reply'] = (L, g) => {
  const { id, kind, text, priv, kb } = g, t = need(Q.ticket(L, id), 'Ticket'), tx = req(text, 'Écris un texte avant de l\'ajouter.'); if (!X.OPEN(t)) err('Ce ticket est résolu : rouvre-le pour y ajouter quelque chose.');
  const bad = X.lint(tx).find(z => z.c === 'secret'); if (bad) err(bad.m);
  if (kind === 'Solution' && X.filled(tx, 'sol').length < 3 && tx.length < 40) err('Une solution trop courte n\'aide personne. Dis la cause, ce qui a été fait, et comment c\'est vérifié.');
  tick(L, 2); take(L, t); if (!t.tech && !t.group && !t.sup) assign(L, t, { tech: L.me }); else if (t.status === 'Nouveau') setStatus(L, t, 'En cours (Attribué)');
  say(L, t, L.me, tx, { kind: kind === 'Solution' ? 'Solution' : kind === 'Tâche' ? 'Tâche' : 'Suivi', priv: kind !== 'Solution' && !!priv }); if (kb) { const k = need(Q.kb(L, kb), 'Article'); if (!t.kb.includes(k.id)) t.kb.push(k.id); k.used = (k.used || 0) + 1; }
  if (kind === 'Solution') { if (X.CHECKS[t.key] && g.ok === undefined) g.ok = !!X.CHECKS[t.key](L); solve(L, t, g.ok); return g.ok === false ? 'refus' : 'ok'; }
  if (!priv && kind !== 'Tâche' && t.by !== L.me) {
    const a = ans(t), n = norm(tx), done = t.told || (t.told = []); const hits = (a.topics || []).map((x, i) => [x, i]).filter(([x, i]) => !done.includes(i) && new RegExp(x[0], 'i').test(n));
    if (hits.length) { tick(L, 6); hits.forEach(([, i]) => done.push(i)); say(L, t, t.by, hits.map(([x]) => x[1]).join(' '), { auto: 1 }); if (t.status === 'En attente' && t.why === X.WAITS[0]) setStatus(L, t, 'En cours (Attribué)'); }
    else if (/\?\s*$/.test(tx) && a.def) { tick(L, 6); say(L, t, t.by, a.def, { auto: 1 }); }
  }
  return 'ok';
};
A['ticket.reopen'] = (L, { id }) => { const t = need(Q.ticket(L, id), 'Ticket'); if (X.OPEN(t)) err('Ce ticket est déjà ouvert.'); setStatus(L, t, 'En cours (Attribué)'); return true; };
// demande d'approbation : la décision revient à un responsable, pas au technicien
A['ticket.valid'] = (L, { id, to, text }) => {
  const t = need(Q.ticket(L, id), 'Ticket'), u = need(Q.user(L, to), 'Approbateur'); if (t.valid && t.valid.st !== 'Refusée') err('Une demande d\'approbation existe déjà sur ce ticket.'); req(text, 'Explique ce que tu demandes d\'approuver.');
  take(L, t); if (!t.tech && !t.group) assign(L, t, { tech: L.me }); const r = (ans(t).valid || {})[to]; t.valid = { to, text, at: L.t, st: 'En attente de validation', note: '' }; log(L, t, 'Approbation', '', 'Demandée à ' + u.name); tick(L, 12);
  if (r) { t.valid.st = r[0] ? 'Acceptée' : 'Refusée'; t.valid.note = r[1]; t.valid.done = L.t; log(L, t, 'Approbation', '', t.valid.st, to); } else { t.valid.st = 'Refusée'; t.valid.note = 'Ce n\'est pas à moi d\'en décider. Vois avec la personne responsable de ce dossier.'; t.valid.wrong = 1; }
  return t.valid.st;
};

// ===================================================================== appels téléphoniques
/* X.CALLS[id] = { who, out?, tk?, open, qs: [{ id, t, a, f: [libellé, valeur], bad, need: [ids], end, do(L) }] }. État : L.calls[id] = { st, said, mood }. */
X.CALLS = {};
X.callQs = (L, id) => { const c = L.calls[id], D = X.CALLS[id]; return D.qs.filter(q => !c.said.includes(q.id) && !(q.need || []).some(n => !c.said.includes(n)) && !(q.not || []).some(n => c.said.includes(n)) && !(q.if && !q.if(L))); };
X.facts = (L, id) => X.CALLS[id].qs.filter(q => q.f && L.calls[id].said.includes(q.id)).map(q => q.f);
X.live = L => Object.keys(L.calls).find(k => L.calls[k].st === 'live');
A['call.pick'] = (L, { id }) => { const c = need(L.calls[id], 'Appel'); if (X.live(L)) err('Termine d\'abord l\'appel en cours.'); if (c.st !== 'ring') err('Cet appel est terminé.'); c.st = 'live'; c.at = L.t; tick(L, 1); return true; };
A['call.dial'] = (L, { id }) => { const D = need(X.CALLS[id], 'Numéro'); if (!D.out || (D.when && !D.when(L))) err('Cette personne n\'est pas joignable.'); if (X.live(L)) err('Termine d\'abord l\'appel en cours.'); const c = L.calls[id]; if (c && c.st === 'done' && !X.callQs(L, id).some(q => !q.end)) err('Tu viens de lui parler : tout a été dit.'); L.calls[id] = c ? Object.assign(c, { st: 'live' }) : { st: 'live', said: [], mood: 3, at: L.t }; tick(L, 1); return true; };
A['call.say'] = (L, { id, q }) => { const c = need(L.calls[id], 'Appel'), x = need(X.CALLS[id].qs.find(z => z.id === q), 'Phrase'); if (c.st !== 'live') err('L\'appel est terminé.'); if (c.said.includes(q)) return false; c.said.push(q); if (x.bad) c.mood = Math.max(0, c.mood - 1); if (x.do) x.do(L); tick(L, 1); if (x.end) { c.st = 'done'; c.end = L.t; } return true; };
A['call.end'] = (L, { id }) => { const c = need(L.calls[id], 'Appel'); if (c.st === 'live') { c.st = 'done'; c.end = L.t; c.cut = 1; } return true; };

// ===================================================================== prise en main à distance
/* X.PCS[nom] = { who, make() → état d'un PC (sim-win.js), offline?(L) → texte, note } : le PC n'est créé qu'à la première connexion. */
X.PCS = {};
X.pc = (L, name) => { const P = X.PCS[name]; if (!P) return null; if (!L.pcs[name]) { L.pcs[name] = P.make(L); L.pcs[name].ev = []; } return L.pcs[name]; };
A['remote.ask'] = (L, { pc, tk, text }) => {
  const P = X.PCS[pc]; if (!P || !P.on(L)) err('Ce poste n\'est pas joignable par l\'outil de prise en main.'); if (L.remote) err(`Une session est déjà ouverte sur ${L.remote.pc}. Termine-la d'abord.`); const t = need(Q.ticket(L, tk), 'Ticket'); if (!X.OPEN(t)) err('Ce ticket est résolu : on n\'intervient que sur un ticket ouvert.'); req(text, 'Dis à l\'utilisateur ce que tu vas faire : il doit pouvoir accepter en connaissance de cause.');
  const off = P.offline && P.offline(L); if (off) { tick(L, 2); L.rlog.push({ t: L.t, pc, tk: t.id, res: 'Poste injoignable' }); err(off); }
  const w = X.pc(L, pc); w.now = Math.max(w.now, L.t * 60000); tick(L, 2); L.remote = { pc, tk: t.id, since: L.t }; L.rlog.push({ t: L.t, pc, tk: t.id, res: 'Acceptée par ' + P.who, open: 1 }); take(L, t); if (!t.tech && !t.group) assign(L, t, { tech: L.me }); if (t.status === 'Nouveau' || t.status === 'En attente') setStatus(L, t, 'En cours (Attribué)'); log(L, t, 'Prise en main à distance', '', `Session ouverte sur ${pc}`); return true;
};
A['remote.close'] = L => { const r = L.remote; if (!r) err('Aucune session ouverte.'); tick(L, 5); const e = L.rlog.filter(z => z.open && z.pc === r.pc).pop(); if (e) { e.open = 0; e.end = L.t; } const t = Q.ticket(L, r.tk); if (t) log(L, t, 'Prise en main à distance', '', `Session fermée (${T.dur(L.t - r.since)})`); L.remote = null; return true; };

// ===================================================================== base de connaissances
A['kb.add'] = (L, f) => { const title = req(f.title, 'Le sujet est obligatoire.'), body = req(f.body, 'Le contenu est obligatoire.'); const bad = X.lint(body).find(z => z.c === 'secret'); if (bad) err(bad.m); const k = { id: ++L.seq.kb, title, body, cat: f.cat ? inList(f.cat, X.TICKET_CATS, 'Catégorie') : '', faq: !!f.faq, by: L.me, at: L.t, upd: L.t, views: 0, used: 0, mine: 1 }; L.kb.push(k); if (f.tk) { const t = Q.ticket(L, f.tk); if (t && !t.kb.includes(k.id)) t.kb.push(k.id); } tick(L, 5); return k.id; };
A['kb.set'] = (L, { id, patch }) => { const k = need(Q.kb(L, id), 'Article'); if ('title' in patch) req(patch.title, 'Le sujet est obligatoire.'); if ('body' in patch) { req(patch.body, 'Le contenu est obligatoire.'); const bad = X.lint(patch.body).find(z => z.c === 'secret'); if (bad) err(bad.m); } if (patch.cat) inList(patch.cat, X.TICKET_CATS, 'Catégorie'); for (const n of ['title', 'body', 'cat', 'faq']) if (n in patch) k[n] = patch[n]; k.upd = L.t; k.edit = 1; tick(L, 3); return true; };
A['kb.link'] = (L, { id, tk }) => { const k = need(Q.kb(L, id), 'Article'), t = need(Q.ticket(L, tk), 'Ticket'); if (!t.kb.includes(k.id)) t.kb.push(k.id); k.used++; return true; };
X.kbSearch = (L, q) => { const w = norm(q).split(/[^a-z0-9]+/).filter(x => x.length > 2); return L.kb.map(k => ({ k, s: w.reduce((s, x) => s + (norm(k.title).includes(x) ? 3 : 0) + (norm(k.body).includes(x) ? 1 : 0), 0) })).filter(r => !w.length || r.s > 0).sort((a, b) => b.s - a.s || b.k.used - a.k.used).map(r => r.k); };

// ===================================================================== chiffres du service
X.stats = (L, list) => {
  const l = list || L.tickets, done = l.filter(t => t.solved), pc = (a, b) => b ? Math.round(100 * a / b) : 0, inf = l.map(t => [t, X.slaInfo(L, t)]), by = {}; l.forEach(t => { const c = t.cat || 'Sans catégorie'; by[c] = (by[c] || 0) + 1; });
  const sat = done.filter(t => t.sat); return { n: l.length, done: done.length, open: l.length - done.length, tto: pc(inf.filter(([t, i]) => t.taken && i.ttoOk).length, l.filter(t => t.taken).length), ttr: pc(inf.filter(([t, i]) => t.solved && i.ttrOk).length, done.length), late: inf.filter(([t, i]) => !t.solved && i.lvl === 'ko').length, reop: pc(done.filter(t => t.reop).length, done.length), n1: pc(done.filter(t => t.group !== 'n2' && !t.sup).length, done.length), avg: done.length ? done.reduce((s, t) => s + X.bizDiff(t.open, t.solved), 0) / done.length : 0, sat: sat.length ? sat.reduce((s, t) => s + t.sat, 0) / sat.length : 0, satN: sat.length, by: Object.entries(by).sort((a, b) => b[1] - a[1]) };
};

// ===================================================================== création de mission, sauvegarde
X.SOLVES = {}; X.SETUPS = {};
X.createLab = spec => {
  const n = spec && spec.n || 1, L = X.world();
  for (let k = 1; k <= n; k++) { L.t = T.n(...X.DAYS[k]); L.today = X.DAYS[k][0]; L.calls = {}; L.pcs = {}; L.remote = null; L.flags = {}; L.n = k; if (X.SETUPS[k]) X.SETUPS[k](L); if (k < n && X.SOLVES[k]) X.SOLVES[k](L); }
  L.ops = []; L.seen = {}; L.rlog = []; L.ui = { route: (spec && spec.start) || 'tickets' }; return L;
};
// un PC n'est sauvegardé que s'il a servi, et seulement pour ce qui a changé depuis sa création
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const packPc = (L, name) => { const now = L.pcs[name], old = X.PCS[name].make(L), d = {}; for (const k of Object.keys(now)) if (!same(now[k], old[k])) d[k] = k === 'ev' ? now.ev.slice(-160) : now[k]; delete d.R; return d; };
X.snapshot = L => JSON.stringify({ v: 1, ops: L.ops, seen: L.seen, pcs: Object.fromEntries(Object.keys(L.pcs).map(n => [n, packPc(L, n)])), ui: { route: L.ui.route } });
X.restore = (spec, snap) => {
  const L = X.createLab(spec); let s; try { s = typeof snap === 'string' ? JSON.parse(snap) : snap; } catch (e) { return L; }
  for (const [op, args] of (s && s.ops) || []) { try { X.act(L, op, args); } catch (e) { /* une opération devenue impossible est ignorée */ } }
  for (const [n, d] of Object.entries((s && s.pcs) || {})) if (X.PCS[n]) Object.assign(X.pc(L, n), d, { R: {} });
  L.seen = (s && s.seen) || {}; Object.assign(L.ui, (s && s.ui) || {}); return L;
};
X.api = { q: Q, act: X.act, util: X.util, time: T };
})(typeof window !== 'undefined' ? window : globalThis);
