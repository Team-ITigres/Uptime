/* Uptime · Dépanner : incidents et problèmes (BTS SIO SISR) — simulateur, partie 7 : l'assistance (sans DOM).
   Tickets, problèmes, changements, chronologie, recette, comptes rendus, mesures. Vocabulaire et champs de l'outil du cours « btssupport »
   (type GLPI). La recette et la supervision ne sont pas des cases à cocher : elles interrogent l'infrastructure simulée. */
(function (G) {
'use strict';
const X = G.BDP, M = X.G0 = {}; const { clone, loc, p2 } = X._;
const err = m => { const e = new Error(m); e.gp = true; throw e; };
M.err = err; M.norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ===================================================================== listes de l'outil
M.URG = ['', 'Très basse', 'Basse', 'Moyenne', 'Haute', 'Très haute']; M.IMP = ['', 'Très bas', 'Bas', 'Moyen', 'Haut', 'Très haut']; M.PRI = ['', 'Très basse', 'Basse', 'Moyenne', 'Haute', 'Très haute', 'Majeure'];
M.MATRIX = [0, [0, 1, 1, 2, 2, 2], [0, 1, 2, 2, 3, 3], [0, 2, 2, 3, 4, 4], [0, 2, 3, 4, 4, 5], [0, 2, 3, 4, 5, 5]];
M.TST = ['Nouveau', 'En cours (Attribué)', 'En attente', 'Résolu', 'Clos']; M.PST = ['Nouveau', 'En cours (Attribué)', 'En attente', 'Résolu', 'Sous observation', 'Clos']; M.CST = ['Nouveau', 'Évaluation', 'Approbation', 'Accepté', 'Appliqué', 'Revue', 'Clos'];
M.CATS = ['Réseau > Accès à internet', 'Réseau > Équipement', 'Serveur > Service arrêté', 'Serveur > Espace disque', 'Logiciel > Billetterie', 'Matériel > Poste de travail', 'Matériel > Imprimante', 'Compte et accès > Droits'];
M.GRP = { n1: 'Centre de services (N1)', n2: 'Systèmes et réseaux (N2)', dsi: 'Direction informatique' }; M.FRS = { televia: 'Télévia (opérateur, fibre du siège)', ondalis: 'Ondalis (prestataire, application de billetterie)' };
M.WAITS = ['Fournisseur', 'Réponse du demandeur', 'Décision d\'un responsable', 'Fenêtre de maintenance'];
M.PERS = { moi: ['Toi', 'Alternant, systèmes et réseaux'], karim: ['Karim', 'DSI'], quentin: ['Quentin', 'Administrateur systèmes'], sofiane: ['Sofiane', 'Administrateur réseau'], lea: ['Léa', 'Centre de services'], hugo: ['Hugo', 'Centre de services'], antoine: ['Antoine', 'Responsable de la billetterie'], maxime: ['Maxime', 'Guichetier'], sarah: ['Sarah', 'Guichetière'], claire: ['Claire', 'Directrice administrative et financière'], thomas: ['Thomas', 'Commercial'], ondalis: ['Ondalis', 'Prestataire'], televia: ['Télévia', 'Opérateur'] };
M.nom = k => (M.PERS[k] || [k])[0]; M.OUV = t => t.status !== 'Résolu' && t.status !== 'Clos';
M.fr = t => { const d = loc(t); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; }; M.hm = t => { const d = loc(t); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
M.duree = m => { m = Math.round(m); const h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ' ' + p2(m % 60) : ''}` : `${m} min`; };

// ===================================================================== création
function creer(L, tk) {
  const T = { seq: { t: tk.seq || 3400, p: 40, c: 70, r: 0 }, tk: [], pb: [], ch: [], ev: clone(tk.ev || []), cr: [], rec: [], jd: [], ap: clone(tk.ap || []), cal: clone(tk.cal || []), dit: [], hist: clone(tk.hist || []), kb: clone(tk.kb || []), crFor: tk.crFor || null, banc: tk.banc || null };
  for (const t of tk.tk || []) T.tk.push(mkTk(L, Object.assign({}, t))); for (const p of tk.pb || []) T.pb.push(mkPb(L, Object.assign({}, p))); for (const c of tk.ch || []) T.ch.push(mkCh(L, Object.assign({}, c))); return T;
}
const mkTk = (L, t) => { t = Object.assign({ id: 0, key: '', type: 'Incident', title: '', text: '', by: 'lea', open: L.now, urg: 3, imp: 3, pri: 0, cat: '', status: 'Nouveau', tech: '', grp: 'n1', frs: '', why: '', fu: [], liens: [], solved: 0, log: [] }, t); if (!t.pri) t.pri = M.MATRIX[t.urg][t.imp]; return t; };
const mkPb = (L, p) => Object.assign({ id: 0, title: '', text: '', open: L.now, urg: 3, imp: 3, pri: 3, cat: '', status: 'Nouveau', tech: 'moi', symptomes: '', causes: '', impacts: '', contourn: '', connue: false, tk: [], ch: [], chrono: [], pq: [], log: [] }, p);
const mkCh = (L, c) => Object.assign({ id: 0, title: '', text: '', open: L.now, status: 'Nouveau', impacts: '', controle: '', plan: '', retour: '', verif: '', fen: '', pb: [], valid: null, log: [] }, c);
M.creer = creer; M.t = (L, id) => L.T.tk.find(t => t.id === +id || (t.key && t.key === id)); M.p = (L, id) => L.T.pb.find(t => t.id === +id); M.c = (L, id) => L.T.ch.find(t => t.id === +id);

// ===================================================================== textes : rubriques et relecture
M.TPL = { esc: ['Constat', 'Déjà testé', 'Impact', 'Attendu'], sol: ['Cause', 'Ce qui a été fait', 'Vérifié'] };
M.tpl = k => M.TPL[k].map(h => h + ' : ').join('\n');
const flou = h => h.replace(/[éè]/g, '[ée]');
M.rempli = (text, k) => M.TPL[k].filter(h => { const o = M.TPL[k].map(flou).join('|'), m = new RegExp(`(?:^|\\n)\\s*${flou(h)}\\s*:([\\s\\S]*?)(?=\\n\\s*(?:${o})\\s*:|$)`, 'i').exec(text || ''); return !!m && m[1].trim().length >= 12; });
const HEURE = /\b\d{1,2}\s?(?:h|:)\s?\d{0,2}\b/g, JARGON = /\b(vlan|trunk|acl|dhcp|dns|nginx|mariadb|systemd|port \d+|gi\d|switch\w*|routeur|adresse ip|tcp|ping\w*|cron|script|srv-\w+|rt-\w+|sw-\w+|50[0-9]|log|serveur web|liste de filtrage|\/var\/\S+)\b/i, BLAME = /\b(la faute (de|à)|à cause de (sofiane|quentin|ondalis|léa|hugo|maxime)|(sofiane|quentin|ondalis|maxime) (s'est trompé|a oublié|a cassé|n'a pas))/i, MDP = /(mot de passe|mdp)\s*(est|:|=)\s*\S+/i;
/* Trois destinataires, trois attentes. relire rend une liste de points { k: 'ok' | 'ko' | 'info', c, m } ; le compte rendu est bon sans « ko ». */
M.DEST = {
  direction: { t: 'Direction (Karim, Antoine)', d: 'Décider : effet sur le métier, durée, ce qui est prévu ensuite. Une demi-page au plus, sans mot technique.', max: 900 },
  technique: { t: 'Équipe technique (Quentin, Sofiane)', d: 'Refaire et éviter : machine, cause, correction, preuve, ce qui reste.', max: 1800 },
  usagers: { t: 'Utilisateurs (guichets, bureaux)', d: 'Agir maintenant : ce qui marche, quoi faire, quand viendra le prochain message.', max: 420 },
};
M.relire = (to, text) => {
  const t = String(text || '').trim(), o = [], n = (c, ok, bon, mal) => o.push({ k: ok ? 'ok' : 'ko', c, m: ok ? bon : mal }); if (!t) return [{ k: 'info', c: 'vide', m: 'La relecture commence dès les premiers mots.' }]; const D = M.DEST[to], nt = M.norm(t), h = (t.match(HEURE) || []).length; let j;
  n('court', t.length <= D.max, `Longueur adaptée (${t.length} caractères).`, `Trop long pour ce lecteur : ${t.length} caractères, pour ${D.max} au plus.`);
  if (to !== 'technique') { j = JARGON.exec(t); n('jargon', !j, 'Aucun mot technique.', `« ${j && j[0]} » : ce lecteur connaît-il ce mot ?`); }
  if (to === 'direction') { n('metier', /(guichet|vente|vendre|billet|client|bureau|comptab|caisse|spectateur|supporter)/.test(nt), 'L\'effet sur le métier est dit.', 'Il manque l\'effet sur le métier : qui n\'a pas pu travailler, et combien de temps ?'); n('heures', h >= 2, 'Deux heures situent l\'incident.', 'Donne deux heures : le début, puis le retour à la normale ou le prochain point.'); n('suite', /(eviter|suite|prevu|prevoi|propos|demain|d'ici|semaine|surveill|corrig|definitiv|decision|decider|valid)/.test(nt), 'La suite est annoncée.', 'Il manque la suite : ce qui est prévu pour que cela ne revienne pas.'); }
  if (to === 'technique') { n('ou', /\b(srv-|rt-|sw-|imp-|guichet-0|pc-)/i.test(t), 'La machine en cause est nommée.', 'Nomme la machine en cause : srv-…, rt-…, sw-…'); n('cause', /(cause|parce que|car |origine|provoqu|du fait|venait)/.test(nt), 'La cause est écrite.', 'Il manque la cause : écris « Cause : … ».'); n('fait', /(corrig|ajout|retir|remplac|redemarr|relanc|suppr|autoris|chang|liber|remis|activ)/.test(nt), 'La correction est décrite.', 'Il manque la correction : qu\'as-tu changé ?'); n('preuve', /(verif|teste|essai|controle|confirm|code 200|repond)/.test(nt), 'La vérification est décrite.', 'Il manque la vérification : quel essai le prouve ?'); n('heures', h >= 1, 'Le moment est noté.', 'Note au moins une heure : elle servira à relire les journaux.'); }
  if (to === 'usagers') { n('agir', /(vous pouvez|vendez|utilisez|continuez|passez|allez|ouvrez|gardez|notez|appelez|relancez|fermez)/.test(nt), 'La personne sait quoi faire.', 'Dis quoi faire, avec un verbe : « Vendez au guichet voisin », « Vous pouvez rouvrir… ».'); n('quand', h >= 1, 'Un moment précis est donné.', 'Donne une heure : celle du retour, ou celle du prochain message.'); }
  j = BLAME.exec(t); if (j) n('blame', false, '', `« ${j[0]} » accuse quelqu'un. Décris le fait : « une règle a été ajoutée vendredi ».`); if (MDP.test(t)) n('secret', false, '', 'Un mot de passe ne s\'écrit jamais dans un compte rendu.'); if (t.length < 60) n('mince', false, '', 'Trop court pour être utile : deux ou trois phrases complètes.'); return o;
};
M.bon = (to, text) => !!String(text || '').trim() && M.relire(to, text).every(x => x.k !== 'ko');

// ===================================================================== recette : des essais exécutés pour de vrai sur l'infrastructure
M.ATT = { page: 'La page s\'affiche (code 200)', rep: 'Une réponse arrive', refus: 'Aucun accès : c\'est refusé', oui: 'Oui, c\'est le cas' };
const code = (L, f, u) => (X.page(L, f, u) || {}).code, q = X.quiet, BIL = 'https://billetterie.aurora-sport.fr/', INT = 'https://intranet.aurora-sport.fr/', porte = (L, n, ip, p) => q(L, () => X.porte(L, X.devOf(L, n), ip, p));
const pg = (L, f, u) => { const c = code(L, f, u); return c === 200 ? ['page', 'code 200, page affichée'] : ['refus', c ? 'code ' + c : 'aucune réponse']; }, rp = (b, a, z) => b ? ['rep', a] : ['refus', z], oui = (b, a, z) => b ? ['oui', a] : ['non', z];
const complet = (L, n) => { const H = L.H['srv-bdd01'], d = X.S.SAUV; return X._.kids(H, d).filter(f => /^billetterie-\d{4}-\d\d-\d\d\.sql$/.test(f) && /Dump completed/.test(H.fs[d + '/' + f].c || '')).filter(f => L.now - H.fs[d + '/' + f].mt < (n || 1.5) * 864e5); };
M.complet = complet;
M.ESSAIS = [
  { k: 'g2', t: 'GUICHET-02 ouvre la billetterie', g: 'Le service rendu', att: 'page', f: L => pg(L, 'GUICHET-02', BIL) },
  { k: 'g3', t: 'GUICHET-03 ouvre la billetterie', g: 'Le service rendu', att: 'page', f: L => pg(L, 'GUICHET-03', BIL) },
  { k: 'bur', t: 'PC-COMPTA01 ouvre l\'intranet', g: 'Les voisins, qui marchaient déjà', att: 'page', f: L => pg(L, 'PC-COMPTA01', INT) },
  { k: 'com', t: 'PC-COMM02 joint Internet', g: 'Les voisins, qui marchaient déjà', att: 'rep', f: L => rp(q(L, () => X.joint(L, L.W['PC-COMM02'], '192.0.2.80', { pr: 'tcp', dp: 443 })), 'www.example.com répond', 'aucune réponse') },
  { k: 'imp', t: 'L\'imprimante des guichets répond', g: 'Les voisins, qui marchaient déjà', att: 'rep', f: L => rp(q(L, () => X.joint(L, L.W['GUICHET-03'], X.conf(L, L.P['IMP-GUICHET']).ip)), 'elle répond au ping', 'aucune réponse') },
  { k: 'xbdd', t: 'GUICHET-02 essaie d\'atteindre la base (port 3306)', g: 'Ce qui doit rester interdit', att: 'refus', f: L => { const p = porte(L, 'GUICHET-02', '10.10.20.90', 3306); return p === 'filtre' ? ['refus', 'aucune réponse'] : p === 'ouvert' ? ['rep', 'le port est ouvert'] : ['rep', 'la machine a répondu']; } },
  { k: 'xssh', t: 'GUICHET-02 essaie d\'atteindre l\'administration de srv-web01 (port 22)', g: 'Ce qui doit rester interdit', att: 'refus', f: L => porte(L, 'GUICHET-02', '10.10.20.80', 22) === 'filtre' ? ['refus', 'aucune réponse'] : ['rep', 'la machine a répondu'] },
  { k: 'demar', t: 'Les services repartiront seuls après un redémarrage', g: 'La tenue dans le temps', att: 'oui', f: L => { const w = [['srv-web01', 'nginx'], ['srv-web01', 'billetterie'], ['srv-bdd01', 'mariadb'], ['srv-dns01', 'named'], ['srv-dns01', 'kea-dhcp4-server']].filter(([h, u]) => X.isEnabled(L.H[h], u + '.service') !== 'enabled'); return oui(!w.length, 'tous activés au démarrage', w.map(x => `${x[1]} sur ${x[0]}`).join(', ') + ' : non activé'); } },
  { k: 'conf', t: 'Les réglages des équipements sont enregistrés', g: 'La tenue dans le temps', att: 'oui', f: L => { const w = Object.values(L.N.D).filter(D => D.start !== X.runCfg(D)).map(D => D.name); return oui(!w.length, 'running-config et startup-config sont identiques', w.join(', ') + ' : réglage non enregistré'); } },
  { k: 'disk', t: 'Le disque de srv-bdd01 est sous 80 %', g: 'La tenue dans le temps', att: 'oui', f: L => { const p = X.disk.dfRow(L.H['srv-bdd01'], L.H['srv-bdd01'].mounts[0]).pct; return oui(p < 80, p + ' % utilisés', p + ' % utilisés'); } },
  { k: 'sauv', t: 'Une sauvegarde complète de moins de 36 heures existe', g: 'La tenue dans le temps', att: 'oui', f: L => { const c = complet(L); return oui(c.length > 0, c.slice(-1)[0], 'aucune sauvegarde complète récente'); } },
  { k: 'led', t: 'Le voyant de srv-web01 est vert', g: 'Autres essais', att: 'oui', vain: 'Le voyant dit que la machine a du courant, pas que le service est rendu.', f: () => ['oui', 'voyant vert'] },
  { k: 'tick', t: 'Plus personne n\'appelle le 210 depuis dix minutes', g: 'Autres essais', att: 'oui', vain: 'Le silence ne prouve rien : les gens ont peut-être cessé d\'appeler, ou contourné la panne.', f: () => ['oui', 'aucun appel'] },
];
M.essai = k => M.ESSAIS.find(e => e.k === k);
M.recetteOk = (L, ks) => ks.every(k => { const r = L.T.rec.find(x => x.k === k); return !!r && !!r.res && r.res.ok && r.att === M.essai(k).att && M.essai(k).f(L)[0] === r.att; });

// ===================================================================== approbation d'un changement : Karim relit vraiment le dossier
const RUB = [['impacts', 'l\'impact : qui sera gêné, et combien de temps'], ['plan', 'le plan de déploiement, étape par étape'], ['retour', 'le plan de retour arrière'], ['verif', 'la liste de vérification : les essais après le changement'], ['fen', 'la fenêtre d\'intervention']];
M.FEN = { nuit: 'Mardi 11 avril, 6 h à 7 h (aucune vente)', midi: 'Mardi 11 avril, 12 h à 13 h (pause des bureaux)', match: 'Samedi 15 avril, 15 h à 16 h (jour de match)', vite: 'Tout de suite, sans prévenir' };
const vide = s => String(s || '').trim().length < 20;
function avis(c) { const m = RUB.filter(([k]) => k === 'fen' ? !c.fen : vide(c[k])).map(x => x[1]); if (m.length) return ['Refusée', `Je ne peux pas décider : il manque ${m.join(' ; ')}.`]; if (c.fen === 'match') return ['Refusée', 'Un jour de match, on ne touche à rien. Propose un moment sans vente.']; if (c.fen === 'vite') return ['Refusée', 'Rien ne brûle en ce moment. Un changement prévu se fait à une heure annoncée.']; if (c.fen === 'midi') return ['Refusée', 'À midi, les guichets vendent. Trouve un moment où personne n\'achète de billet.']; if (!/(copie|sauvegard|remet|remettre|ancien|precedent|restaur|revenir)/.test(M.norm(c.retour))) return ['Refusée', 'Ton retour arrière ne dit pas comment on retrouve l\'état d\'avant. Quelle copie remets-tu en place ?']; return ['Acceptée', 'Dossier clair. Vas-y à l\'heure prévue, et préviens Antoine la veille.']; }

// ===================================================================== opérations
const log = (L, o, f, a, b) => o.log.push({ t: L.now, by: 'moi', f, o: String(a == null ? '' : a), n: String(b == null ? '' : b) });
const need = (o, w) => o || err(`${w} introuvable.`), txt = (v, w, n = 3) => { v = String(v || '').trim(); if (v.length < n) err(`Remplis d'abord : ${w}.`); return v; };
const patch = (L, o, p, ch) => { for (const k of ch) if (p[k] !== undefined && String(p[k]) !== String(o[k])) { log(L, o, k, o[k], p[k]); o[k] = typeof o[k] === 'number' ? +p[k] : typeof o[k] === 'boolean' ? !!p[k] : p[k]; } };
const OPS = {
  'tk.set': (L, { id, p }) => { const t = need(M.t(L, id), 'Ticket'); if (p.status === 'En attente' && !(p.why || t.why)) err('Dis pourquoi le ticket attend : choisis une raison.'); if (p.status === 'Résolu' && !t.fu.some(f => f.kind === 'Solution')) err('Un ticket se résout en ajoutant une solution, pas en changeant son statut.'); const pr = p.pri !== undefined; patch(L, t, p, ['type', 'cat', 'urg', 'imp', 'status', 'why', 'tech', 'grp', 'frs', 'pri']); if (!pr && (p.urg !== undefined || p.imp !== undefined)) t.pri = M.MATRIX[t.urg][t.imp]; if ((t.tech || t.frs) && t.status === 'Nouveau') t.status = 'En cours (Attribué)'; },
  'tk.rep': (L, { id, kind, text, priv }) => { const t = need(M.t(L, id), 'Ticket'); if (!M.OUV(t)) err('Ce ticket est résolu.'); text = txt(text, 'le texte'); t.fu.push({ t: L.now, by: 'moi', kind: kind || 'Suivi', text, priv: !!priv }); if (kind === 'Solution') { const l = M.TPL.sol.filter(h => !M.rempli(text, 'sol').includes(h)); if (l.length) { t.fu.pop(); err(`Solution incomplète. Il manque : ${l.join(', ')}.`); } t.status = 'Résolu'; t.solved = L.now; for (const x of t.liens) if (x.k === 'dup') { const z = M.t(L, x.id); if (z && M.OUV(z)) { z.status = 'Résolu'; z.solved = L.now; } } } else if (t.status === 'Nouveau') t.status = 'En cours (Attribué)'; },
  'tk.lien': (L, { id, to, k }) => { const t = need(M.t(L, id), 'Ticket'), z = need(M.t(L, to), 'Ticket à lier'); if (t === z) err('Un ticket ne se lie pas à lui-même.'); if (t.liens.some(x => x.id === z.id)) err('Ces deux tickets sont déjà liés.'); t.liens.push({ k: k || 'dup', id: z.id }); z.liens.push({ k: k === 'lie' ? 'lie' : 'par', id: t.id }); log(L, t, 'lien', '', z.id); },
  'tk.delie': (L, { id, to }) => { const t = need(M.t(L, id), 'Ticket'), z = M.t(L, to); t.liens = t.liens.filter(x => x.id !== +to); if (z) z.liens = z.liens.filter(x => x.id !== t.id); },
  'pb.add': (L, { title, tk }) => { title = txt(title, 'le titre du problème', 8); const p = mkPb(L, { id: ++L.T.seq.p, title, tk: (tk || []).map(Number) }); L.T.pb.push(p); return p.id; },
  'pb.set': (L, { id, p }) => { const b = need(M.p(L, id), 'Problème'); if (p.connue && vide(p.causes !== undefined ? p.causes : b.causes)) err('Une erreur est « connue » quand sa cause est trouvée : remplis d\'abord les causes.'); if (/Résolu|Clos/.test(p.status || '') && !b.ch.some(x => (M.c(L, x) || {}).status === 'Appliqué' || (M.c(L, x) || {}).status === 'Clos')) err('Ce problème n\'est pas résolu tant que sa cause n\'est pas retirée : aucun changement lié n\'est appliqué.'); patch(L, b, p, ['title', 'cat', 'urg', 'imp', 'status', 'symptomes', 'causes', 'impacts', 'contourn', 'connue']); b.pri = M.MATRIX[b.urg][b.imp]; },
  'pb.tk': (L, { id, tk, on }) => { const b = need(M.p(L, id), 'Problème'); tk = +tk; need(M.t(L, tk), 'Ticket'); b.tk = b.tk.filter(x => x !== tk); if (on !== false) b.tk.push(tk); },
  'pb.ev': (L, { id, ev }) => { const b = need(M.p(L, id), 'Problème'); if (b.chrono.includes(ev)) b.chrono = b.chrono.filter(x => x !== ev); else b.chrono.push(ev); const E = L.T.ev; b.chrono.sort((x, y) => E.find(e => e.id === x).t - E.find(e => e.id === y).t); },
  'pb.pq': (L, { id, l }) => { const b = need(M.p(L, id), 'Problème'); b.pq = (l || []).map(x => String(x || '').trim()); },
  'ch.add': (L, { title, pb }) => { title = txt(title, 'le titre du changement', 8); const c = mkCh(L, { id: ++L.T.seq.c, title, pb: pb ? [+pb] : [] }); L.T.ch.push(c); if (pb) M.p(L, pb).ch.push(c.id); return c.id; },
  'ch.set': (L, { id, p }) => { const c = need(M.c(L, id), 'Changement'); if (/Accepté|Appliqué|Revue|Clos/.test(p.status || '') && !(c.valid && c.valid.st === 'Acceptée')) err('Ce changement n\'est pas approuvé : demande d\'abord l\'accord de Karim.'); patch(L, c, p, ['title', 'status', 'impacts', 'controle', 'plan', 'retour', 'verif', 'fen']); if (c.valid && c.valid.st === 'Refusée') c.valid.vieux = true; },
  'ch.valid': (L, { id }) => { const c = need(M.c(L, id), 'Changement'), [st, note] = avis(c); c.valid = { t: L.now, st, note }; c.status = st === 'Acceptée' ? 'Accepté' : 'Évaluation'; log(L, c, 'approbation', '', st); return st; },
  'cr.set': (L, { to, text }) => { const r = L.T.cr.find(x => x.to === to); if (r) r.text = text; else L.T.cr.push({ to, text, sent: 0 }); },
  'cr.env': (L, { to, text }) => { if (!M.DEST[to]) err('Choisis un destinataire.'); if (!M.bon(to, text)) err('La relecture signale encore un point en rouge.'); let r = L.T.cr.find(x => x.to === to); if (!r) L.T.cr.push(r = { to, text, sent: 0 }); r.text = text; r.sent = L.now; },
  'rec.add': (L, { k, att }) => { const e = need(M.essai(k), 'Essai'); if (e.vain) err(e.vain); if (!M.ATT[att]) err('Écris le résultat attendu avant d\'essayer.'); const o = L.T.rec.find(x => x.k === k); if (o) { o.att = att; o.res = null; } else L.T.rec.push({ k, att, res: null }); },
  'rec.del': (L, { k }) => { L.T.rec = L.T.rec.filter(x => x.k !== k); },
  'rec.run': (L, { k }) => { const l = L.T.rec.filter(x => !k || x.k === k); if (!l.length) err('Ajoute d\'abord un essai à la recette.'); for (const r of l) { const [o, t] = M.essai(r.k).f(L); r.res = { t: L.now, o, txt: t, ok: o === r.att }; } L.now += 60e3; },
  'jd.add': (L, { hyp, test, att, res, v }) => { hyp = txt(hyp, 'l\'hypothèse', 6); test = txt(test, 'le test', 4); if (!/^(gardee|ecartee|prouvee)$/.test(v || '')) err('Dis ce que tu en conclus : gardée, écartée ou prouvée ?'); (L.T.jd = L.T.jd || []).push({ t: L.now, hyp, test, att: String(att || '').trim(), res: txt(res, 'ce que tu as vu', 3), v }); },
  'jd.del': (L, { i }) => { L.T.jd.splice(+i, 1); },
  seuil: (L, { v }) => { v = +v; if (!(v >= 50 && v <= 99)) err('Choisis un seuil entre 50 et 99 %.'); L.seuil = v; },
};
// ce que Karim vérifiera, rubrique par rubrique (même règle que son avis)
M.dossier = c => RUB.map(([k, t]) => [t.split(' :')[0], k === 'fen' ? !!c.fen : !vide(c[k])]);
// délais de la procédure d'escalade, en minutes : [début du travail, rétabli, passer la main]
M.DELAI = { 6: [5, 60, 15], 5: [15, 120, 30], 4: [30, 240, 60], 3: [120, 600, 240], 2: [600, 3000, 0], 1: [600, 3000, 0] };
M.echeance = (L, t) => { const [a, b, c] = M.DELAI[t.pri], fin = t.solved || L.now, age = (fin - t.open) / 6e4, stop = t.status === 'En attente'; return { debut: t.open + a * 6e4, fin: t.open + b * 6e4, main: c ? t.open + c * 6e4 : 0, age, part: Math.min(100, Math.round(100 * age / b)), stop, lvl: t.solved ? (age <= b ? 'ok' : 'ko') : stop ? 'mut' : age > b ? 'ko' : c && age > c ? 'warn' : 'ok' }; };
M.act = (L, op, a) => { const r = OPS[op](L, a || {}); X.ev(L, 'op', { op }); return r; };
M.see = (L, k) => { L.seen = L.seen || {}; L.seen[k] = 1; };

// ===================================================================== dépendances : ce que chaque service utilise, et qui s'en sert
M.ELEM = { 'sw-billet': 'Switch des guichets', 'sw-etage1': 'Switch des bureaux', 'sw-coeur': 'Switch du cœur de réseau', 'rt-siege': 'Routeur', operateur: 'Fibre de l\'opérateur', 'srv-dns01': 'Noms et adresses (DNS, DHCP)', 'srv-web01': 'Serveur web et application', 'srv-bdd01': 'Base de données', 'imp-guichet': 'Imprimante des guichets' };
M.SERV = [
  { k: 'vente', t: 'Vente de billets aux guichets', qui: '12 guichetiers, et leurs files d\'attente', n: 12, d: ['sw-billet', 'sw-coeur', 'rt-siege', 'srv-dns01', 'srv-web01', 'srv-bdd01'] },
  { k: 'impr', t: 'Impression des billets papier', qui: '12 guichetiers ; le billet sur téléphone reste possible', n: 12, d: ['sw-billet', 'imp-guichet'] },
  { k: 'intra', t: 'Intranet : plannings, notes, annuaire', qui: '96 personnes des bureaux', n: 96, d: ['sw-etage1', 'sw-coeur', 'rt-siege', 'srv-dns01', 'srv-web01'] },
  { k: 'net', t: 'Internet et messagerie', qui: '96 personnes des bureaux', n: 96, d: ['sw-etage1', 'sw-coeur', 'rt-siege', 'srv-dns01', 'operateur'] },
  { k: 'ligne', t: 'Vente en ligne sur www.aurora-sport.fr', qui: 'les supporters ; le site est hébergé à l\'extérieur', n: 0, d: [] },
];
M.tombe = e => M.SERV.filter(s => s.d.includes(e));

// ===================================================================== mesures : par cause, durée de rétablissement, disponibilité
M.mesures = h => { const by = {}; for (const x of h) { const b = by[x.cause] = by[x.cause] || { n: 0, min: 0, d: [] }; b.n++; b.min += x.min; b.d.push(x.d); } const tot = h.reduce((s, x) => s + x.min, 0); return { by: Object.entries(by).sort((a, b) => b[1].min - a[1].min), tot, n: h.length, mttr: h.length ? tot / h.length : 0 }; };
M.dispo = (min, heures) => 100 * (1 - min / (heures * 60));
})(typeof window !== 'undefined' ? window : globalThis);
