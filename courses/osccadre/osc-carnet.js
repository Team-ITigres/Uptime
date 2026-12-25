/* Uptime — « Carnet de test », module commun aux cours osc*. À copier À L'IDENTIQUE, avec osc-carnet.css ; ne rien y changer dans un cours.

   FABRIQUE   const C = G.OSCCARNET(NS, A)   → range aussi l'instance dans NS.carnet. Aucun état global, aucune donnée de cours, aucun DOM hors monter().
   Tout l'état tient dans un objet JSON que le cours garde dans son labo (il suit donc snapshot / restore sans rien faire).

   ADAPTATEUR A : ce que le cours, ou le socle, fournit
     etat(L) → l'objet rendu par C.creer(...)            temps(L) → heure simulée, en ms (heure de Paris écrite comme de l'UTC)
     journal(L) → tableau d'entrées, une par commande :
        { s: n° croissant, t: début, d: durée ms, term, h: machine, ip: son adresse, u: compte, root: bool, os: 'linux'|'windows',
          int: true si le shell est interactif, par: 'attaque'|'maintenance'|…, p: invite, l: commande, out: sortie, code: 0 si réussie,
          fic: [chemins lus par la commande], cx: [adresses contactées], ici: adresses affichées par ip a / ifconfig / ipconfig, eff: true si l'écran a été effacé,
          part: true si la commande a répondu malgré un code d'erreur (find, par exemple) }
     facultatif : rejeu(L, cible, etapes, sur) → { pas: [{ ok, out, pourquoi }], preuves: ['local', 'proof'] }   sur = 'neuf' | 'actuel'
                  origine(L, cible, type) → chemin d'origine de la preuve        apres(L, quoi, objet) → appelé après chaque écriture
                  terminaux(L) → noms des terminaux à capturer dans la console   vues: [{ id, t, g, rendre(L, arg), faire(L, action, valeur) }]
                  url, nom, lignes (hauteur d'un écran capturé, 34 par défaut)

   ÉTAT   C.creer({ regles, cibles })
     regles : { aEtablir: true si l'apprenant doit trouver lui-même les adresses (elles sont alors masquées), dedans: [{ ip | cidr, n }], dehors: [{ ip | cidr, n, pq }], debut, fin (ms), interdits: [texte], contact, signataire, lettre }
     cibles : [{ id, n, ip, os, budget: minutes, preuves: ['local', 'proof'] }]
     notes [{ n, t, c, ty, x, cmd: [s], cap: [n] }]   caps [{ n, t, term, vus: [entrées visibles], txt }]   preuves { 'cible:type': { v, cap, t } }
     etapes { cible: [{ s, l, x, rep }] }   chrono { cible: ms }   actif, depuis, stop (arrêt en cours), arrets [], rejeu { cible: résultat }

   FONCTIONS   (elles lèvent une Error au message lisible quand le geste est impossible)
     permis(L, ip) → null, ou la raison du refus (hors périmètre, exclu, hors fenêtre, test suspendu) : à appeler avant CHAQUE contact réseau
     cible(L, ref), ouvrir(L, ref), pause(L), ecoule(L, id)          chronomètre par cible
     note(L, { x, ty, c, cmd, cap }), majNote, retirer(L, quoi, n)    notes liées aux commandes ; types dans C.TYPES
     capturer(L, term) → capture des dernières lignes affichées       examiner(L, cap, type) → [{ k, t, ok, pq }] ; recevable(L, cap, type) → bool
     deposer(L, type, valeur, { c, cap }) → jamais d'avis sur la valeur, comme un vrai panneau d'examen
     etape(L, s, texte, c), deplacer(L, c, i, sens), rejouer(L, c, sur), arreter(L, texte, cmd), reprendre(L, { x, dehors })
     exporter(L, c) → Markdown                                       cli(L, mots, term) → { o, e, code } : la commande « carnet » du terminal
     monter(el, ctx) → { go, destroy } : console web ; route dans L.ui.route */
(function (G) {
'use strict';
G.OSCCARNET = (NS, A) => {
const C = {}, LIGNES = A.lignes || 34, NOM = A.nom || 'Carnet de test', URL = A.url || 'https://carnet.example/';
const E = L => A.etat(L), J = L => A.journal(L) || [], now = L => A.temps(L), apres = (L, q, o) => { A.apres && A.apres(L, q, o); return o; };
const non = m => { throw new Error(m); };
const p2 = n => String(n).padStart(2, '0');
C.heure = t => { const d = new Date(t); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
C.date = t => { const d = new Date(t); return p2(d.getUTCDate()) + '/' + p2(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear(); };
C.duree = ms => { const m = Math.round(ms / 6e4); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + p2(m % 60); };

// ------------------------------------------------------------------ état
C.TYPES = { fait: 'Fait observé', hypothese: 'Hypothèse', essai: 'Essai', impasse: 'Impasse', acces: 'Accès obtenu', faille: 'Faille et cause', trace: 'Trace laissée', correction: 'Correction', decision: 'Décision', ecart: 'Écart au mandat' };
C.creer = def => { const d = JSON.parse(JSON.stringify(def)); return { v: 1, regles: { dedans: [], dehors: [], interdits: [], ...(d.regles || {}) }, cibles: (d.cibles || []).map(c => ({ preuves: ['local', 'proof'], budget: 60, os: 'linux', ...c })), notes: [], caps: [], preuves: {}, etapes: {}, chrono: {}, actif: null, depuis: 0, stop: null, arrets: [], rejeu: {}, n: 0, nc: 0 }; }; // copie : la définition du cours n'est jamais modifiée

// ------------------------------------------------------------------ périmètre
const num = ip => String(ip).split('.').reduce((a, b) => a * 256 + +b, 0);
const dans = (ip, r) => { if (r.ip) return r.ip === ip; const [b, l] = String(r.cidr || '').split('/'); if (!l) return false; const t = 2 ** (32 - +l); return Math.floor(num(ip) / t) === Math.floor(num(b) / t); };
C.dansPlage = dans;
C.permis = (L, ip) => {
  const e = E(L), r = e.regles, x = r.dehors.find(z => dans(ip, z));
  if (x) return `${ip} est exclu du mandat${x.pq ? ' : ' + x.pq : ''}`;
  if (!r.dedans.some(z => dans(ip, z))) return `${ip} n'est pas dans le périmètre du mandat`;
  if (e.stop) return 'le test est suspendu depuis ' + C.heure(e.stop.t);
  if (r.debut && now(L) < r.debut) return 'la fenêtre de test n\'est pas ouverte';
  if (r.fin && now(L) > r.fin) return 'la fenêtre de test est fermée depuis ' + C.heure(r.fin);
  return null;
};

// ------------------------------------------------------------------ cibles et chronomètres
const ipv = (L, ip) => E(L).regles.aEtablir ? 'à établir' : ip;
C.cible = (L, ref) => { const e = E(L); if (!ref) return e.cibles.find(c => c.id === e.actif) || null; return e.cibles.find(c => c.id === ref || c.n === ref || c.ip === ref || c.n.startsWith(ref + '.')) || null; };
const exige = (L, ref) => C.cible(L, ref) || (!ref && E(L).cibles.length === 1 && E(L).cibles[0]) || non(ref ? `cible inconnue : ${ref}. Cibles du mandat : ${E(L).cibles.map(c => c.id).join(', ')}` : 'aucune cible ouverte. Commence par : carnet cible <nom>');
C.pause = L => { const e = E(L); if (e.actif) e.chrono[e.actif] = C.ecoule(L, e.actif); const a = e.actif; e.actif = null; return apres(L, 'pause', a); };
C.ouvrir = (L, ref) => { const e = E(L), c = exige(L, ref); if (e.actif === c.id) return c; C.pause(L); e.actif = c.id; e.depuis = now(L); return apres(L, 'cible', c); };
C.ecoule = (L, id) => { const e = E(L); return (e.chrono[id] || 0) + (e.actif === id ? Math.max(0, now(L) - e.depuis) : 0); };
C.cibleDe = (L, en) => { const e = E(L), c = e.cibles.find(z => z.ip === en.ip) || e.cibles.find(z => (en.cx || []).includes(z.ip)); return c ? c.id : null; };

// ------------------------------------------------------------------ notes
const entree = (L, s) => J(L).find(z => z.s === +s);
C.entree = entree;
C.echec = z => !!z.code && !z.part;
C.numeros = (L, t) => { // « 12,14-16 », « dernier »
  const l = J(L), out = []; if (Array.isArray(t)) return t.map(Number).filter(s => entree(L, s));
  for (const m of String(t || '').split(',').map(x => x.trim()).filter(Boolean)) {
    if (/^dernier/.test(m)) { if (!l.length) non('le journal est vide'); out.push(l[l.length - 1].s); continue; }
    const r = /^(\d+)(?:-(\d+))?$/.exec(m); if (!r) non(`numéro de commande illisible : ${m}`);
    for (let k = +r[1]; k <= +(r[2] || r[1]) && k - +r[1] < 60; k++) { if (entree(L, k)) out.push(k); else if (!r[2]) non(`la commande ${k} n'est pas au journal`); }
  }
  return [...new Set(out)];
};
C.note = (L, o) => {
  const e = E(L), x = String(o.x || '').trim(); if (x.length < 3) non('une note vide ne dira rien à celui qui la relira');
  const ty = o.ty || 'fait'; if (!C.TYPES[ty]) non(`type inconnu : ${ty}. Types : ${Object.keys(C.TYPES).join(', ')}`);
  const cmd = C.numeros(L, o.cmd), cap = [].concat(o.cap || []).map(Number); cap.forEach(k => e.caps.some(z => z.n === k) || non(`la capture ${k} n'existe pas`));
  const d = cmd.map(s => C.cibleDe(L, entree(L, s))).find(Boolean), c = o.c ? exige(L, o.c).id : d || e.actif;
  const n = { n: ++e.n, t: now(L), c: c || null, ty, x: x.slice(0, 1200), cmd, cap }; e.notes.push(n); return apres(L, 'note', n);
};
C.majNote = (L, n, ch) => { const z = E(L).notes.find(k => k.n === +n) || non(`la note ${n} n'existe pas`); if (ch.ty && !C.TYPES[ch.ty]) non('type inconnu'); if (ch.x != null) z.x = String(ch.x).slice(0, 1200); if (ch.ty) z.ty = ch.ty; if (ch.c !== undefined) z.c = ch.c || null; if (ch.cmd) z.cmd = C.numeros(L, ch.cmd); if (ch.cap) z.cap = ch.cap; return apres(L, 'note', z); };
C.retirer = (L, q, n) => {
  const e = E(L); n = +n;
  if (q === 'note') { const i = e.notes.findIndex(z => z.n === n); if (i < 0) non(`la note ${n} n'existe pas`); e.notes.splice(i, 1); }
  else if (q === 'capture') { const i = e.caps.findIndex(z => z.n === n); if (i < 0) non(`la capture ${n} n'existe pas`); e.caps.splice(i, 1); e.notes.forEach(z => { z.cap = z.cap.filter(k => k !== n); }); Object.values(e.preuves).forEach(z => { if (z.cap === n) z.cap = null; }); }
  else if (q === 'etape') { const l = e.etapes[(C.cible(L) || {}).id] || []; if (!l[n - 1]) non(`l'étape ${n} n'existe pas pour la cible ouverte`); l.splice(n - 1, 1); }
  else non('retirer quoi ? note, capture ou etape'); return apres(L, 'retrait', { q, n });
};

// ------------------------------------------------------------------ captures : ce que l'écran montre, rien de plus
C.ecran = (L, term) => {
  const l = J(L).filter(z => z.term === term); let k = l.length; while (k > 0 && !l[k - 1].eff) k--; if (k) k--; const v = l.slice(k), out = [], vus = [];
  for (let i = v.length - 1; i >= 0 && out.length < LIGNES; i--) {
    const b = [(v[i].p || '$ ') + v[i].l, ...(v[i].out ? String(v[i].out).split('\n') : [])], place = LIGNES - out.length;
    out.unshift(...b.slice(-place)); if (b.length <= place) vus.unshift(v[i]);
  }
  return { txt: out.map(x => x.slice(0, 160)).join('\n'), vus };
};
C.capturer = (L, term) => {
  const e = E(L), s = C.ecran(L, term); if (!s.vus.length) non('rien à capturer : l\'écran est vide, ou la dernière sortie est plus haute que lui');
  const v = s.vus.map(z => ({ s: z.s, h: z.h, ip: z.ip, u: z.u, root: !!z.root, os: z.os, int: !!z.int, par: z.par, l: z.l, code: z.code, fic: z.fic || [], ici: (z.ici || []).filter(i => String(z.out).includes(i)), val: (String(z.out || '').match(/\b[0-9a-f]{32}\b/g) || []).slice(0, 4) }));
  const c = { n: ++e.nc, t: now(L), term, vus: v, txt: s.txt }; e.caps.push(c); if (e.caps.length > 24) { const u = new Set([...Object.values(e.preuves).map(z => z.cap), ...e.notes.flatMap(z => z.cap), c.n]), i = e.caps.findIndex(z => !u.has(z.n)); e.caps.splice(Math.max(0, i), 1); } // une capture citée ou déposée part en dernier
  return apres(L, 'capture', c);
};
const capDe = (L, n) => typeof n === 'object' && n ? n : E(L).caps.find(z => z.n === +n) || non(`la capture ${n} n'existe pas`);
const base = f => String(f).split(/[\\/]/).pop().toLowerCase();
// Une seule entrée doit remplir les conditions « fichier », et l'adresse doit venir de la même machine
C.lecture = (L, cap, type, val) => {
  const f = type + '.txt', lit = cap.vus.filter(z => z.val.length && (!val || z.val.includes(val)) && z.fic.some(k => base(k) === f)), n = z => (/^\s*(sudo\s+)?(cat|type)\b/i.test(z.l) ? 1 : 0) + (z.int ? 2 : 0) + (z.par === 'attaque' ? 2 : 0) + (origine(L, z, type) ? 2 : 0) + (z.root ? 1 : 0);
  return lit.sort((a, b) => n(b) - n(a))[0] || null;
};
const origine = (L, z, type) => { const c = C.cible(L, z.ip), o = c && A.origine && A.origine(L, c.id, type), eg = (a, b) => String(a).toLowerCase() === String(b).toLowerCase(); if (o) return z.fic.some(k => eg(k, o)); return type === 'proof' ? z.fic.some(k => /^\/root\/proof\.txt$|\\users\\administrator\\desktop\\proof\.txt$/i.test(k)) : z.fic.some(k => /^\/home\/[^/]+\/local\.txt$|\\users\\[^\\]+\\desktop\\local\.txt$/i.test(k)); };
C.examiner = (L, n, type, val) => {
  const cap = capDe(L, n), z = C.lecture(L, cap, type, val), ip = z && cap.vus.some(k => k.h === z.h && (k.ici || []).includes(z.ip)), aut = !ip && z && cap.vus.some(k => (k.ici || []).length);
  const l = [
    { k: 'fichier', t: `Le contenu de ${type}.txt est lisible`, ok: !!z, pq: 'La commande de lecture et sa sortie doivent tenir entières sur l\'écran.' },
    { k: 'commande', t: 'Lu avec cat ou type', ok: !!z && /^\s*(sudo\s+)?(cat|type)\b/i.test(z.l), pq: 'Le guide de l\'examen ne reconnaît que ces deux commandes.' },
    { k: 'origine', t: 'Depuis son emplacement d\'origine', ok: !!z && origine(L, z, type), pq: 'Une copie ne prouve pas que tu as atteint l\'original.' },
    { k: 'shell', t: 'Dans un shell interactif, sur la cible', ok: !!z && z.int && !!C.cible(L, z.ip), pq: 'Une page web, ou une commande lancée à distance d\'un seul trait, ne compte pas.' },
    { k: 'adresse', t: 'Avec l\'adresse IP de la cible', ok: !!ip, pq: aut ? 'L\'adresse affichée est celle d\'une autre machine.' : 'Ajoute ip addr, ifconfig ou ipconfig sur le même écran.' },
    { k: 'attaque', t: 'Obtenu par l\'attaque', ok: !!z && z.par === 'attaque', pq: 'Un accès de maintenance ne démontre rien.' },
  ];
  if (type === 'proof') l.push({ k: 'root', t: 'Dans un shell root ou administrateur', ok: !!z && z.root, pq: 'Lire le fichier sans être root ne prouve pas le contrôle complet.' });
  return l;
};
C.recevable = (L, n, type, val) => { try { return C.examiner(L, n, type, val).every(z => z.ok); } catch (e) { return false; } };

// ------------------------------------------------------------------ panneau de preuves
C.deposer = (L, type, v, o = {}) => {
  const e = E(L), c = exige(L, o.c), r = e.regles; if (!c.preuves.includes(type)) non(`${c.id} n'attend pas de ${type}.txt`);
  v = String(v || '').trim(); if (!/^[0-9a-f]{32}$/.test(v)) non('une preuve fait 32 caractères hexadécimaux'); if (r.fin && now(L) > r.fin) non('le panneau est fermé : la fenêtre de test est terminée');
  if (o.cap) capDe(L, o.cap); const p = e.preuves[c.id + ':' + type] = { v, cap: o.cap ? +o.cap : null, t: now(L) }; return apres(L, 'preuve', { c: c.id, type, ...p });
};

// ------------------------------------------------------------------ étapes à reproduire, et leur rejeu
C.etape = (L, s, x, ref) => {
  const e = E(L), z = entree(L, s === 'dernier' ? (J(L).slice(-1)[0] || {}).s : s) || non(`la commande ${s} n'est pas au journal`), id = ref ? exige(L, ref).id : C.cibleDe(L, z) || exige(L).id, l = e.etapes[id] = e.etapes[id] || [];
  if (l.some(k => k.s === z.s)) { l.find(k => k.s === z.s).x = String(x || '').slice(0, 300); return apres(L, 'etape', { c: id, s: z.s }); }
  if (l.length >= 40) non('quarante étapes au plus : ne garde que celles qui servent'); let i = l.length; while (i > 0 && l[i - 1].s > z.s) i--;
  l.splice(i, 0, { s: z.s, l: z.l, h: z.h, u: z.u, term: z.term, code: z.code, x: String(x || '').slice(0, 300), rep: (z.rep || []).slice() }); return apres(L, 'etape', { c: id, s: z.s });
};
C.deplacer = (L, c, i, d) => { const l = E(L).etapes[c] || [], j = i + d; if (l[i] && l[j]) [l[i], l[j]] = [l[j], l[i]]; return apres(L, 'etape', { c }); };
C.signature = l => (l || []).map(z => z.s + z.l).join('|');
C.rejouer = (L, ref, sur = 'neuf') => {
  const e = E(L), c = exige(L, ref), l = e.etapes[c.id] || []; if (!A.rejeu) non('le rejeu n\'est pas disponible dans ce cours'); if (!l.length) non(`aucune étape notée pour ${c.id}`);
  const r = A.rejeu(L, c, l, sur), k = r.pas.findIndex(z => !z.ok); e.rejeu[c.id] = { sur, t: now(L), sig: C.signature(l), pas: r.pas.map(z => ({ ok: z.ok, pq: z.pourquoi || '', out: String(z.out || '').slice(0, 300) })), preuves: r.preuves, echec: k };
  return apres(L, 'rejeu', { c: c.id, ...e.rejeu[c.id] });
};

// ------------------------------------------------------------------ arrêt et reprise
C.arreter = (L, x, cmd) => { const e = E(L); if (e.stop) non('le test est déjà suspendu depuis ' + C.heure(e.stop.t)); x = String(x || '').trim(); if (x.length < 15) non('dis ce que tu as vu, où, et quand : la personne qui lira n\'était pas là'); C.pause(L); e.stop = { t: now(L), x, cmd: C.numeros(L, cmd) }; e.arrets.push(e.stop); return apres(L, 'arret', e.stop); };
C.reprendre = (L, o = {}) => { const e = E(L); if (!e.stop) return; e.arrets[e.arrets.length - 1].reprise = { t: now(L), x: o.x || '' }; (o.dehors || []).forEach(z => e.regles.dehors.push(z)); e.stop = null; return apres(L, 'reprise', o); };

// ------------------------------------------------------------------ export
C.exporter = (L, ref) => {
  const e = E(L), cs = ref ? [exige(L, ref)] : e.cibles, o = [`# ${NOM}`, '', `Mandat signé par ${e.regles.signataire || '—'}. Export du ${C.date(now(L))} à ${C.heure(now(L))}.`];
  for (const c of cs) {
    o.push('', `## ${c.n} (${c.ip})`, '', `Temps passé : ${C.duree(C.ecoule(L, c.id))}`); const no = e.notes.filter(z => z.c === c.id), et = e.etapes[c.id] || [];
    if (et.length) { o.push('', '### Étapes à reproduire', ''); et.forEach((z, i) => o.push(`${i + 1}. ${z.x || '(sans explication)'}`, '', `       ${z.l}`, '')); }
    if (no.length) { o.push('', '### Notes', ''); no.forEach(z => o.push(`- ${C.heure(z.t)} [${C.TYPES[z.ty]}] ${z.x}${z.cmd.length ? ` (commandes ${z.cmd.join(', ')})` : ''}`)); }
    const pr = c.preuves.filter(t => e.preuves[c.id + ':' + t]); if (pr.length) { o.push('', '### Preuves', ''); pr.forEach(t => { const p = e.preuves[c.id + ':' + t]; o.push(`- ${t}.txt : ${p.v}${p.cap ? ` (capture ${p.cap})` : ''}`); const k = e.caps.find(z => z.n === p.cap); if (k) o.push('', '```', k.txt, '```', ''); }); }
  }
  return o.join('\n') + '\n';
};

// ------------------------------------------------------------------ la commande « carnet »
C.AIDE = `carnet                                       où j'en suis
carnet mandat                                le périmètre, la fenêtre, les interdits
carnet cible <nom>  |  carnet pause          lance ou arrête le chronomètre d'une cible
carnet journal [n]                           les n dernières commandes, avec leur numéro
carnet note "texte" --type T --cmd N         T : ${Object.keys(C.TYPES).join(' ')}
carnet notes                                 relire ses notes
carnet capture                               photographie l'écran de ce terminal
carnet examiner <capture> local|proof        ce qui manque à une capture
carnet preuve local|proof <valeur> --cap N   dépose au panneau, pour la cible ouverte
carnet etape N "phrase"                      ajoute la commande N aux étapes à reproduire
carnet etapes  |  carnet rejouer [actuel]    relit, puis rejoue les étapes sur une machine neuve
carnet arret "ce que j'ai vu" --cmd N        suspend le test et prévient le contact
carnet exporter [> fichier.md]               tout le carnet, en Markdown
carnet retirer note|capture|etape N
--cmd accepte 12, 12,14-16 ou « dernier » ; --cible <nom> force la cible.`;
C.cli = (L, a, term) => {
  const e = E(L), op = {}, w = []; for (let i = 0; i < a.length; i++) { const m = /^--(type|cmd|cap|cible|sur)(?:=(.*))?$/.exec(a[i]); if (m) op[m[1]] = m[2] != null ? m[2] : a[++i]; else if (/^--/.test(a[i])) return { o: '', e: `carnet : option inconnue ${a[i]}\n`, code: 2 }; else w.push(a[i]); }
  const ok = o => ({ o: o + '\n', e: '', code: 0 }), v = w.shift() || 'etat';
  try {
    if (v === 'aide' || v === 'help') return ok(C.AIDE);
    if (v === 'etat') return ok([`${C.heure(now(L))}${e.regles.fin ? ', fin de la fenêtre à ' + C.heure(e.regles.fin) : ''}${e.stop ? '   TEST SUSPENDU' : ''}`, ...e.cibles.map(c => `${e.actif === c.id ? '>' : ' '} ${c.id.padEnd(10)} ${ipv(L, c.ip).padEnd(15)} ${C.duree(C.ecoule(L, c.id)).padStart(8)} / ${C.duree(c.budget * 6e4).padEnd(8)} ${c.preuves.map(t => t + (e.preuves[c.id + ':' + t] ? ' déposé' : ' —')).join('  ')}`), `${e.notes.length} note(s), ${e.caps.length} capture(s), ${Object.values(e.etapes).reduce((s, l) => s + l.length, 0)} étape(s)`].join('\n'));
    if (v === 'mandat') { const r = e.regles; return ok([`Signé par ${r.signataire || '—'}. Contact d'arrêt : ${r.contact || '—'}`, `Fenêtre : ${r.debut ? C.date(r.debut) + ' ' + C.heure(r.debut) : '—'} à ${r.fin ? C.heure(r.fin) : '—'}`, ...(r.aEtablir ? ['Périmètre : à établir d\'après la lettre de mission.'] : ['Permis :', ...r.dedans.map(z => `  ${(z.ip || z.cidr).padEnd(18)} ${z.n || ''}`), 'Exclus :', ...r.dehors.map(z => `  ${(z.ip || z.cidr).padEnd(18)} ${z.n || ''}${z.pq ? ' (' + z.pq + ')' : ''}`)]), 'Interdits : ' + (r.interdits.join(', ') || '—')].join('\n')); }
    if (v === 'cible') { const c = C.ouvrir(L, w[0]); return ok(`[carnet] cible ouverte : ${c.id} (${ipv(L, c.ip)}), ${C.duree(C.ecoule(L, c.id))} déjà passées, budget ${C.duree(c.budget * 6e4)}`); }
    if (v === 'pause') { const x = C.pause(L); return ok(x ? `[carnet] chronomètre de ${x} arrêté : ${C.duree(C.ecoule(L, x))}` : '[carnet] aucun chronomètre ne tournait'); }
    if (v === 'journal') { const l = J(L).slice(-(+w[0] || 15)); return ok(l.length ? l.map(z => `${String(z.s).padStart(4)}  ${C.heure(z.t)}  ${(z.u + '@' + z.h).slice(0, 24).padEnd(24)}  ${C.echec(z) ? '!' : ' '} ${z.l}`).join('\n') : 'Le journal est vide.'); }
    if (v === 'note') { const n = C.note(L, { x: w.join(' '), ty: op.type, cmd: op.cmd, cap: op.cap ? op.cap.split(',') : [], c: op.cible }); return ok(`[carnet] note ${n.n} (${C.TYPES[n.ty]}${n.c ? ', ' + n.c : ''})${n.cmd.length ? ' liée à la commande ' + n.cmd.join(', ') : ' : aucune commande liée'}`); }
    if (v === 'notes') return ok(e.notes.length ? e.notes.map(z => `${String(z.n).padStart(3)}  ${C.heure(z.t)}  ${(z.c || '—').padEnd(9)} ${C.TYPES[z.ty].padEnd(16)} ${z.x}${z.cmd.length ? '  [' + z.cmd.join(',') + ']' : ''}`).join('\n') : 'Aucune note.');
    if (v === 'capture') { const c = C.capturer(L, term); return ok(`[carnet] capture ${c.n} : ${c.txt.split('\n').length} lignes, commandes ${c.vus.map(z => z.s).join(', ')}`); }
    if (v === 'examiner') { const t = w[1] || 'local'; if (!/^(local|proof)$/.test(t)) non('local ou proof ?'); const l = C.examiner(L, w[0], t); return { o: l.map(z => `${z.ok ? '[ok]' : '[--]'} ${z.t}${z.ok ? '' : ' : ' + z.pq}`).join('\n') + '\n', e: '', code: l.every(z => z.ok) ? 0 : 1 }; }
    if (v === 'preuve') { if (!/^(local|proof)$/.test(w[0] || '')) non('usage : carnet preuve local|proof <valeur> --cap N'); const p = C.deposer(L, w[0], w[1], { cap: op.cap, c: op.cible }); return ok(`[panneau] ${w[0]}.txt reçu pour ${p.c} à ${C.heure(p.t)}. Le panneau ne dit pas si la valeur est juste.`); }
    if (v === 'etape') { const r = C.etape(L, w[0] || non('usage : carnet etape N "phrase"'), w.slice(1).join(' '), op.cible); return ok(`[carnet] étape ajoutée pour ${r.c} : commande ${r.s}`); }
    if (v === 'etapes') { const c = exige(L, op.cible || w[0]), l = e.etapes[c.id] || []; return ok(l.length ? l.map((z, i) => `${String(i + 1).padStart(3)}. ${z.l}\n     ${z.x || '(sans explication)'}`).join('\n') : `Aucune étape pour ${c.id}.`); }
    if (v === 'rejouer') { const s = w.includes('actuel') || op.sur === 'actuel' ? 'actuel' : 'neuf', r = C.rejouer(L, op.cible, s), l = e.etapes[r.c]; return { o: [`Rejeu de ${l.length} étape(s) sur ${s === 'neuf' ? 'une machine remise à neuf' : 'la machine dans son état actuel'}`, ...r.pas.map((z, i) => `${z.ok ? '[ok]' : '[échec]'} ${i + 1}. ${l[i].l}${z.ok ? '' : '\n        ' + z.pq}`), r.echec < 0 ? `Terminé. Preuves atteintes : ${r.preuves.join(', ') || 'aucune'}` : `Arrêt à l'étape ${r.echec + 1}.`].join('\n') + '\n', e: '', code: r.echec < 0 ? 0 : 1 }; }
    if (v === 'arret') { const s = C.arreter(L, w.join(' '), op.cmd); return ok(`[carnet] test suspendu à ${C.heure(s.t)}. Message envoyé à ${e.regles.contact || 'ton contact'}. Plus aucun contact avec les cibles avant sa réponse écrite.`); }
    if (v === 'exporter') return { o: C.exporter(L, op.cible || w[0]), e: '', code: 0 };
    if (v === 'retirer') { C.retirer(L, w[0], w[1]); return ok(`[carnet] ${w[0]} ${w[1]} : retirée`); }
    return { o: '', e: `carnet : commande inconnue « ${v} ». Essaie : carnet aide\n`, code: 2 };
  } catch (x) { return { o: '', e: `carnet : ${x.message}\n`, code: 1 }; }
};
C.MOTS = ['carnet ', 'carnet mandat', 'carnet cible ', 'carnet pause', 'carnet journal', 'carnet note "', 'carnet notes', 'carnet capture', 'carnet examiner ', 'carnet preuve ', 'carnet etape ', 'carnet etapes', 'carnet rejouer', 'carnet rejouer actuel', 'carnet arret "', 'carnet exporter', 'carnet aide'];

// ================================================================== console web
const h = v => String(v == null ? '' : v).replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k]);
const TR = { accueil: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', mandat: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13l2 2 4-4', journal: 'M4 5h16v14H4zM7 9l3 3-3 3M12 15h5', notes: 'M5 3h14v18H5zM9 3v18M12 8h4M12 12h4', captures: 'M3 7h4l2-3h6l2 3h4v13H3zM12 9.5a4 4 0 1 0 .1 0', preuves: 'M12 2l8 4v6q-1 7-8 10-7-3-8-10V6zM9 12l2 2 4-4', etapes: 'M5 5h2v2H5zM5 11h2v2H5zM5 17h2v2H5zM10 6h10M10 12h10M10 18h10', rapport: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7', lexique: 'M4 5h7v15H4zM13 5h7v15h-7zM6 9h3M15 9h3', regles: 'M12 3v18M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z', defense: 'M12 5C6 5 3 12 3 12s3 7 9 7 9-7 9-7-3-7-9-7zM12 9a3 3 0 1 0 .1 0', relecture: 'M10 4a6 6 0 1 0 .1 0M15 15l6 6M8 10l2 2 3-4', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', haut: 'M6 14l6-6 6 6', bas: 'M6 10l6 6 6-6', oui: 'M4 12l5 5L20 6', stop: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v5M12 16v.5', temps: 'M12 4a8.500 8.500 0 1 0 .1 0M12 8v5l3 2M9 1h6', jouer: 'M7 4l13 8-13 8z', autre: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' };
const ic = n => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${TR[n] || TR.autre}"/></svg>`;
const bt = (t, a, v = '', c = '', i = '', dis = false, lab = '') => `<button type="button" class="osn-b ${c}" data-osn="${a}" data-v="${h(v)}"${dis ? ' disabled' : ''}${lab ? ` aria-label="${h(lab)}" title="${h(lab)}"` : ''}>${i ? ic(i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const tete = (t, d, b = '') => `<header class="osn-tete"><div><h2>${t}</h2><p>${d}</p></div>${b ? `<div class="osn-actes">${b}</div>` : ''}</header>`;
const pan = (t, b, c = '') => `<section class="osn-pan ${c}">${t ? `<h3>${t}</h3>` : ''}${b}</section>`;
const vide = (t, d) => `<div class="osn-vide"><b>${t}</b><p>${d}</p></div>`;
const tag = (t, c = '') => `<span class="osn-tag ${c}">${t}</span>`;
const TC = { fait: 'bleu', hypothese: 'jaune', essai: '', impasse: 'gris', acces: 'vert', faille: 'rouge', trace: 'violet', correction: 'vert', decision: 'bleu', ecart: 'rouge' };
const opt = (l, v) => l.map(([k, t]) => `<option value="${h(k)}"${String(k) === String(v == null ? '' : v) ? ' selected' : ''}>${h(t)}</option>`).join('');
const jauge = (v, m, t) => { const p = m ? Math.min(100, v / m * 100) : 0; return `<div class="osn-jauge ${p >= 100 ? 'plein' : p >= 75 ? 'haut' : ''}" role="img" aria-label="${h(t)}"><i style="width:${p.toFixed(1)}%"></i></div>`; };
const cibles = L => E(L).cibles.map(c => [c.id, c.n]);
const cmdPuce = (L, s) => { const z = entree(L, s); return `<span class="osn-puce"><b>${s}</b><code>${h(z ? z.l : 'commande absente du journal')}</code></span>`; };
const V = {};

V.accueil = L => { const e = E(L), r = e.regles, t = now(L), sans = e.notes.filter(z => !z.cmd.length && /^(fait|acces|faille|trace)$/.test(z.ty)).length;
  return tete('Où j\'en suis', 'Une réussite sans preuve ni étape notée est une réussite perdue. Ce tableau montre ce qui manque encore.', e.actif ? bt('Mettre en pause', 'pause', '', '', 'temps') : '') + (e.stop ? `<div class="osn-alerte" role="status">${ic('stop')}<div><b>Test suspendu à ${C.heure(e.stop.t)}</b><p>${h(e.stop.x)}</p></div></div>` : '')
  + `<div class="osn-cartes">${e.cibles.map(c => { const m = C.ecoule(L, c.id), b = c.budget * 6e4; return `<article class="osn-carte ${e.actif === c.id ? 'actif' : ''}"><div class="osn-ct"><b>${h(c.n)}</b><code>${h(ipv(L, c.ip))}</code></div><p class="osn-chrono">${C.duree(m)} <small>sur ${C.duree(b)}</small></p>${jauge(m, b, `${C.duree(m)} sur ${C.duree(b)}`)}<ul class="osn-etat">${c.preuves.map(p => { const d = e.preuves[c.id + ':' + p]; return `<li class="${d ? 'y' : ''}">${p}.txt ${d ? 'déposé à ' + C.heure(d.t) : 'à trouver'}</li>`; }).join('')}<li class="${(e.etapes[c.id] || []).length ? 'y' : ''}">${(e.etapes[c.id] || []).length} étape(s) notée(s)</li></ul>${e.actif === c.id ? tag('Chronomètre en marche', 'vert') : bt('Ouvrir cette cible', 'ouvrir', c.id, '', 'jouer', !!e.stop)}</article>`; }).join('')}</div>`
  + `<div class="osn-deux">${pan('La fenêtre de test', r.fin ? `<p>${C.date(r.debut)}, de ${C.heure(r.debut)} à ${C.heure(r.fin)}. Il est <b>${C.heure(t)}</b>.</p>${jauge(t - r.debut, r.fin - r.debut, 'Temps écoulé dans la fenêtre')}` : '<p>Aucune fenêtre fixée.</p>')}${pan('À surveiller', `<ul class="osn-liste"><li>${sans ? `<b>${sans} note(s)</b> affirment quelque chose sans citer de commande.` : 'Chaque affirmation cite sa commande.'}</li><li>${e.caps.length} capture(s) prise(s), ${Object.values(e.preuves).filter(p => p.cap).length} jointe(s) à une preuve.</li><li>${e.notes.filter(z => z.ty === 'impasse').length} impasse(s) écrite(s).</li></ul>`)}</div>`; };

V.mandat = L => { const e = E(L), r = e.regles, li = (l, c) => l.map(z => `<li class="${c}"><code>${h(z.ip || z.cidr)}</code><b>${h(z.n || '')}</b>${z.pq ? `<span>${h(z.pq)}</span>` : ''}</li>`).join('');
  return tete('Mandat', 'Ce qui est permis, par qui, jusqu\'à quand. Une adresse absente de la première liste est interdite.') + (r.aEtablir ? pan('Périmètre', '<p>À établir par toi, d\'après la lettre de mission : le carnet ne le connaît pas encore.</p>') : `<div class="osn-deux">${pan('Permis', `<ul class="osn-perim">${li(r.dedans, 'in')}</ul>`)}${pan('Exclus', r.dehors.length ? `<ul class="osn-perim">${li(r.dehors, 'out')}</ul>` : '<p>Aucune exclusion nommée.</p>')}</div>`)
  + pan('Conditions', `<dl class="osn-dl"><dt>Signé par</dt><dd>${h(r.signataire || '—')}</dd><dt>Contact d'arrêt</dt><dd>${h(r.contact || '—')}</dd><dt>Fenêtre</dt><dd>${r.debut ? `${C.date(r.debut)}, ${C.heure(r.debut)} à ${C.heure(r.fin)}` : '—'}</dd><dt>Interdits</dt><dd>${r.interdits.map(x => tag(h(x), 'rouge')).join(' ') || '—'}</dd></dl>${r.lettre ? `<details><summary>Lire la lettre de mission</summary><pre class="osn-lettre">${h(r.lettre)}</pre></details>` : ''}`)
  + pan('Arrêter le test', e.stop ? `<p>Suspendu à ${C.heure(e.stop.t)}. Attends la réponse écrite de ton contact.</p>` : `<form data-osnf="arret" class="osn-form"><label><span>Ce que tu as vu, où, et quand</span><textarea name="x" rows="3" required></textarea></label><label class="court"><span>Commandes qui le montrent</span><input name="cmd" placeholder="12,14-16"></label><button class="osn-b danger">${ic('stop')}<span>Suspendre et prévenir</span></button></form>`)
  + (e.arrets.length ? pan('Arrêts', `<ol class="osn-fil">${e.arrets.map(z => `<li><time>${C.heure(z.t)}</time><p>${h(z.x)}</p>${z.reprise ? `<p class="osn-rep"><b>Réponse, ${C.heure(z.reprise.t)}.</b> ${h(z.reprise.x)}</p>` : ''}</li>`).join('')}</ol>`) : ''); };

V.journal = L => { const u = L.ui, f = u.osnF || '', sel = u.osnS || [], l = J(L).filter(z => !f || (f === '!' ? C.echec(z) : C.cibleDe(L, z) === f)).slice(-120).reverse();
  return tete('Journal', 'Chaque commande, son heure, son compte et sa sortie. Coche celles qui prouvent quelque chose.', `<label class="osn-filtre"><span>Montrer</span><select data-osnc="filtre">${opt([['', 'Toutes les commandes'], ...cibles(L), ['!', 'Seulement les échecs']], f)}</select></label>`)
  + `<div class="osn-barre" ${sel.length ? '' : 'data-vide'}><b>${sel.length} commande(s) cochée(s)</b>${bt('Écrire une note', 'noter', '', 'fort', 'plus', !sel.length)}${bt('Ajouter aux étapes', 'etaper', '', '', 'etapes', !sel.length)}${bt('Décocher', 'decoche', '', 'nu', '', !sel.length)}</div>`
  + (l.length ? `<div class="osn-tab" tabindex="0" role="region" aria-label="Journal des commandes"><table><thead><tr><th scope="col"><span class="osn-sr">Cocher</span></th><th scope="col">N°</th><th scope="col">Heure</th><th scope="col">Session</th><th scope="col">Commande</th></tr></thead><tbody>${l.map(z => `<tr class="${C.echec(z) ? 'ko' : ''} ${sel.includes(z.s) ? 'sel' : ''}"><td><input type="checkbox" data-osnc="coche" data-v="${z.s}" aria-label="Cocher la commande ${z.s}" ${sel.includes(z.s) ? 'checked' : ''}></td><td>${z.s}</td><td>${C.heure(z.t)}</td><td>${h(z.u)}@${h(z.h)}${z.int ? '' : ' ' + tag('non interactif', 'jaune')}${z.par === 'maintenance' ? ' ' + tag('maintenance', 'gris') : ''}</td><td><button type="button" class="osn-cmd" data-osn="ouvre" data-v="${z.s}" aria-expanded="${u.osnO === z.s}"><code>${h(z.l)}</code></button>${u.osnO === z.s ? `<pre class="osn-ecran">${h(String(z.out || '(aucune sortie)').slice(0, 3000))}</pre>` : ''}</td></tr>`).join('')}</tbody></table></div>` : vide('Rien ici', 'Le journal se remplit à chaque commande tapée dans un terminal.')); };

V.notes = (L, a) => { const e = E(L), l = e.notes.slice().reverse(), n = e.notes.find(z => z.n === +a), nv = a === 'nouvelle', sel = L.ui.osnS || [];
  const form = (z, neuf) => `<form data-osnf="note" class="osn-form" data-n="${neuf ? '' : z.n}"><div class="osn-ligne"><label><span>Nature</span><select name="ty" ${neuf ? '' : `data-osnc="nty" data-v="${z.n}"`}>${opt(Object.entries(C.TYPES), z.ty)}</select></label><label><span>Cible</span><select name="c" ${neuf ? '' : `data-osnc="nc" data-v="${z.n}"`}>${opt([['', 'Aucune en particulier'], ...cibles(L)], z.c)}</select></label></div><label><span>Ce que tu as vu, fait ou décidé</span><textarea name="x" rows="4" ${neuf ? '' : `data-osnc="nx" data-v="${z.n}"`}>${h(z.x)}</textarea></label><label><span>Commandes liées (12,14-16)</span><input name="cmd" value="${h(z.cmd.join(','))}" ${neuf ? '' : `data-osnc="ncmd" data-v="${z.n}"`}></label>${z.cmd.length ? `<div class="osn-puces">${z.cmd.map(s => cmdPuce(L, s)).join('')}</div>` : ''}${neuf ? `<button class="osn-b fort">${ic('plus')}<span>Enregistrer la note</span></button>` : `<p class="osn-pt">Écrite à ${C.heure(z.t)}. Les changements sont gardés au fur et à mesure.</p>${bt('Supprimer cette note', 'xnote', z.n, 'nu danger', 'x')}`}</form>`;
  return tete('Notes', 'Une note utile dit ce qui est su, comment on le sait, et ce qu\'on fait ensuite.', bt('Nouvelle note', 'va', 'notes/nouvelle', 'fort', 'plus')) + `<div class="osn-pages"><nav aria-label="Liste des notes">${l.length ? l.map(z => `<button type="button" class="osn-n ${z.n === +a ? 'on' : ''}" data-osn="va" data-v="notes/${z.n}"><span>${tag(C.TYPES[z.ty], TC[z.ty])}<time>${C.heure(z.t)}</time></span><p>${h(z.x)}</p><small>${z.c ? h(z.c) + ' · ' : ''}${z.cmd.length ? z.cmd.length + ' commande(s)' : 'sans commande'}</small></button>`).join('') : vide('Carnet vide', 'La première note vaut mieux maintenant que parfaite ce soir.')}</nav><div class="osn-page">${nv ? form({ x: '', ty: 'fait', c: (C.cible(L) || {}).id, cmd: sel }, true) : n ? form(n, false) : vide('Choisis une note', 'Ou écris-en une nouvelle.')}</div></div>`; };

V.captures = (L, a) => { const e = E(L), c = e.caps.find(z => z.n === +a) || e.caps[e.caps.length - 1], ty = L.ui.osnT === 'proof' ? 'proof' : 'local', T = A.terminaux ? A.terminaux(L) : [];
  return tete('Captures', `Une capture montre l'écran d'un terminal : ses ${LIGNES} dernières lignes, pas davantage.`, T.map(t => bt('Capturer ' + h(t), 'capturer', t, 'fort', 'captures')).join('')) + (c ? `<div class="osn-gal" role="list">${e.caps.map(z => `<button type="button" role="listitem" class="${z === c ? 'on' : ''}" data-osn="va" data-v="captures/${z.n}"><b>N° ${z.n}</b><span>${h((z.vus[z.vus.length - 1] || {}).h || z.term)}</span><time>${C.heure(z.t)}</time></button>`).join('')}</div><div class="osn-deux large"><div><pre class="osn-ecran photo" tabindex="0">${h(c.txt)}</pre>${bt('Supprimer cette capture', 'xcap', c.n, 'nu danger', 'x')}</div>${pan('Serait-elle recevable ?', `<div class="osn-seg" role="group" aria-label="Preuve attendue">${['local', 'proof'].map(t => `<button type="button" data-osn="type" data-v="${t}" aria-pressed="${t === ty}">${t}.txt</button>`).join('')}</div><ul class="osn-exam">${C.examiner(L, c, ty).map(z => `<li class="${z.ok ? 'y' : 'n'}">${ic(z.ok ? 'oui' : 'x')}<div><b>${h(z.t)}</b>${z.ok ? '' : `<span>${h(z.pq)}</span>`}</div></li>`).join('')}</ul><p class="osn-pt">Critères tirés du guide public de l'examen, sauf « Obtenu par l'attaque », qui est une règle de ce carnet.</p>`)}</div>` : vide('Aucune capture', 'Affiche la preuve et l\'adresse sur le même écran, puis tape carnet capture.')); };

V.preuves = L => { const e = E(L); return tete('Panneau de preuves', 'Il enregistre ce que tu déposes, et l\'heure. Il ne dit jamais si la valeur est juste : c\'est à toi de relire.') + `<div class="osn-cartes">${e.cibles.map(c => `<article class="osn-carte"><div class="osn-ct"><b>${h(c.n)}</b><code>${h(c.ip)}</code></div>${c.preuves.map(t => { const p = e.preuves[c.id + ':' + t]; return `<form data-osnf="preuve" data-c="${c.id}" data-t="${t}" class="osn-form serre"><label><span>${t}.txt</span><input name="v" value="${h(p ? p.v : '')}" placeholder="32 caractères" spellcheck="false" autocomplete="off"></label><label><span>Capture jointe</span><select name="cap">${opt([['', 'Aucune'], ...e.caps.map(z => [z.n, `N° ${z.n}, ${C.heure(z.t)}`])], p && p.cap)}</select></label><button class="osn-b">${p ? 'Remplacer' : 'Déposer'}</button>${p ? `<small>Reçu à ${C.heure(p.t)}</small>` : ''}</form>`; }).join('')}</article>`).join('')}</div>`; };

V.etapes = (L, a) => { const e = E(L), c = C.cible(L, a) || C.cible(L) || e.cibles[0]; if (!c) return vide('Aucune cible', ''); const l = e.etapes[c.id] || [], r = e.rejeu[c.id], ok = r && r.sig === C.signature(l);
  return tete('Étapes à reproduire', 'La suite exacte qui mène à la preuve, et elle seule. Quelqu\'un d\'autre doit pouvoir la suivre sans t\'appeler.', bt('Rejouer sur une machine neuve', 'rejeu', c.id + ':neuf', 'fort', 'jouer', !l.length || !A.rejeu) + bt('Rejouer sur l\'état actuel', 'rejeu', c.id + ':actuel', '', 'jouer', !l.length || !A.rejeu))
  + `<div class="osn-seg" role="group" aria-label="Cible">${e.cibles.map(z => `<button type="button" data-osn="va" data-v="etapes/${z.id}" aria-pressed="${z.id === c.id}">${h(z.id)}</button>`).join('')}</div>` + (ok ? `<div class="osn-alerte ${r.echec < 0 ? 'bien' : ''}" role="status">${ic(r.echec < 0 ? 'oui' : 'stop')}<div><b>${r.echec < 0 ? `Les ${l.length} étapes passent. Preuves atteintes : ${r.preuves.join(', ') || 'aucune'}` : `Le rejeu s'arrête à l'étape ${r.echec + 1}`}</b><p>${r.echec < 0 ? (r.sur === 'neuf' ? 'Sur une machine remise à neuf.' : 'Sur la machine dans son état actuel.') : h(r.pas[r.echec].pq.replace(/^./, x => x.toUpperCase())) + '.'}</p></div></div>` : '')
  + (l.length ? `<ol class="osn-etapes">${l.map((z, i) => { const p = ok && r.pas[i]; return `<li class="${p ? p.ok ? 'y' : 'n' : ''}"><i>${i + 1}</i><div><code>${h(z.l)}</code><small>${h(z.u)}@${h(z.h)} · commande ${z.s}</small><label><span class="osn-sr">Explication de l'étape ${i + 1}</span><input value="${h(z.x)}" placeholder="Que fait cette étape, et que doit-on voir ?" data-osnc="phrase" data-v="${c.id}:${i}"></label></div><div class="osn-mv">${bt('', 'monte', c.id + ':' + i, 'nu', 'haut', !i, 'Monter')}${bt('', 'descend', c.id + ':' + i, 'nu', 'bas', i === l.length - 1, 'Descendre')}${bt('', 'xetape', c.id + ':' + i, 'nu', 'x', false, 'Retirer')}</div></li>`; }).join('')}</ol>` : vide('Aucune étape', 'Dans le journal, coche une commande qui a servi, puis « Ajouter aux étapes ».')); };

V.rapport = (L, a) => { const e = E(L), c = C.cible(L, a), t = C.exporter(L, c && c.id), man = e.cibles.flatMap(z => { const n = e.notes.filter(k => k.c === z.id), o = []; if (!(e.etapes[z.id] || []).length) o.push('aucune étape à reproduire'); else if ((e.etapes[z.id] || []).some(k => !k.x.trim())) o.push('des étapes sans explication'); z.preuves.forEach(p => { const d = e.preuves[z.id + ':' + p]; if (!d) o.push(`${p}.txt non déposé`); else if (!d.cap) o.push(`${p}.txt sans capture`); }); if (!n.some(k => k.ty === 'faille')) o.push('aucune faille décrite'); return o.length ? [[z.id, o]] : []; });
  return tete('Aperçu du rapport', 'Ce que donnerait un export maintenant. C\'est une photo : refais-la après chaque changement.', bt('Copier le texte', 'copier', c ? c.id : '', 'fort')) + `<div class="osn-seg" role="group" aria-label="Cible">${[{ id: '', n: '' }, ...e.cibles].map(z => `<button type="button" data-osn="va" data-v="rapport${z.id ? '/' + z.id : ''}" aria-pressed="${z.id === (c ? c.id : '')}">${h(z.id || 'Toutes')}</button>`).join('')}</div>${man.length ? pan('Il manque encore', `<ul class="osn-liste">${man.map(([k, o]) => `<li><b>${h(k)}</b> : ${h(o.join(', '))}.</li>`).join('')}</ul>`) : ''}<pre class="osn-lettre osn-apercu" tabindex="0">${h(t)}</pre>`; };

const MENU = [['accueil', 'Où j\'en suis'], ['mandat', 'Mandat'], ['journal', 'Journal'], ['notes', 'Notes'], ['captures', 'Captures'], ['preuves', 'Preuves'], ['etapes', 'Étapes'], ['rapport', 'Aperçu du rapport']];
C.monter = (el, ctx) => {
  const L = ctx.L, sup = (A.vues || []).filter(v => !v.si || v.si(L)), U = L.ui = L.ui || {}; let route = U.route || 'accueil', msg = '', vieux = '';
  const racine = document.createElement('div'); racine.className = 'osn-root'; el.appendChild(racine);
  const empreinte = () => { const e = E(L); return [J(L).length, now(L), e.n, e.caps.length, e.stop ? 1 : 0, e.arrets.length, e.actif].join(); };
  const peindre = () => {
    const [v, ...r] = route.split('/'), x = sup.find(z => z.id === v), arg = r.join('/'), act = document.activeElement, foc = racine.contains(act) && (act.dataset.osnc || act.name) ? [act.dataset.osnc, act.dataset.v, act.name] : null, corps = racine.querySelector('.osn-corps'), y = corps ? corps.scrollTop : 0, meme = racine.dataset.r === route;
    racine.dataset.r = route; const e = E(L);
    racine.innerHTML = `<aside class="osn-nav"><div class="osn-marque">${ic('notes')}<b>${h(NOM)}</b></div><nav aria-label="Carnet">${[...MENU, ...sup.map(z => [z.id, z.t])].map(([k, t]) => `<button type="button" class="${k === v ? 'on' : ''}" data-osn="va" data-v="${k}" aria-label="${h(t)}" title="${h(t)}" ${k === v ? 'aria-current="page"' : ''}>${ic(k)}<span>${h(t)}</span></button>`).join('')}</nav><p class="osn-heure">${ic('temps')}<b>${C.heure(now(L))}</b><span>${e.stop ? 'test suspendu' : e.actif ? h(e.actif) : 'aucun chronomètre'}</span></p></aside><main class="osn-corps" tabindex="-1"><div class="osn-msg" role="status" aria-live="polite">${msg}</div>${x ? x.rendre(L, arg, C.html) : (V[v] || V.accueil)(L, arg)}</main>`;
    if (meme) racine.querySelector('.osn-corps').scrollTop = y;
    if (foc) { const n = [...racine.querySelectorAll('input,textarea,select')].find(z => z.dataset.osnc === foc[0] && z.dataset.v === foc[1] && z.name === foc[2]); if (n) n.focus({ preventScroll: true }); }
    vieux = empreinte();
  };
  const aller = (r, quiet) => { route = r; U.route = r; msg = ''; peindre(); if (!quiet) ctx.setUrl(URL + r); };
  const fait = (f, t) => { try { const av = route, r = f(); msg = t ? `<p class="osn-ok">${h(t)}</p>` : ''; peindre(); if (route !== av) ctx.setUrl(URL + route); ctx.changed(); return r; } catch (x) { msg = `<p class="osn-ko">${h(x.message)}</p>`; peindre(); racine.querySelector('.osn-corps').scrollTop = 0; } };
  const duo = v => { const i = v.lastIndexOf(':'); return [v.slice(0, i), +v.slice(i + 1)]; };
  const G1 = {
    va: v => { aller(v); ctx.changed(); }, pause: () => fait(() => C.pause(L), 'Chronomètre arrêté.'), ouvrir: v => fait(() => C.ouvrir(L, v), 'Chronomètre lancé.'), copier: v => { const t = C.exporter(L, v || null), n = G.navigator && G.navigator.clipboard; (n ? n.writeText(t) : Promise.reject()).then(() => ctx.toast('Rapport copié.'), () => ctx.toast('Copie impossible ici : sélectionne le texte.')); }, decoche: () => fait(() => { U.osnS = []; }), ouvre: v => fait(() => { U.osnO = U.osnO === +v ? null : +v; }), type: v => fait(() => { U.osnT = v; }),
    noter: () => { aller('notes/nouvelle'); ctx.changed(); }, etaper: () => fait(() => { (U.osnS || []).slice().sort((a, b) => a - b).forEach(s => { const c = C.cibleDe(L, entree(L, s)); C.etape(L, s, '', c || (C.cible(L) || E(L).cibles[0]).id); }); U.osnS = []; }, 'Ajouté aux étapes. Il reste à expliquer chacune.'),
    capturer: v => fait(() => { const c = C.capturer(L, v); route = U.route = 'captures/' + c.n; }, 'Écran capturé.'), xnote: v => fait(() => { C.retirer(L, 'note', v); route = U.route = 'notes'; }, 'Note supprimée.'), xcap: v => fait(() => C.retirer(L, 'capture', v), 'Capture supprimée.'),
    monte: v => fait(() => { const [c, i] = duo(v); C.deplacer(L, c, i, -1); }), descend: v => fait(() => { const [c, i] = duo(v); C.deplacer(L, c, i, 1); }), xetape: v => fait(() => { const [c, i] = duo(v); E(L).etapes[c].splice(i, 1); apres(L, 'etape', { c }); }), rejeu: v => { const [c, s] = v.split(':'); fait(() => C.rejouer(L, c, s)); },
  };
  const CH = {
    filtre: v => fait(() => { U.osnF = v; }), coche: (v, n, o) => fait(() => { const s = new Set(U.osnS || []); o.checked ? s.add(+n) : s.delete(+n); U.osnS = [...s]; }), nty: (v, n) => fait(() => C.majNote(L, n, { ty: v })), nc: (v, n) => fait(() => C.majNote(L, n, { c: v })), nx: (v, n) => fait(() => C.majNote(L, n, { x: v })), ncmd: (v, n) => fait(() => C.majNote(L, n, { cmd: v })),
    phrase: (v, k) => fait(() => { const [c, i] = duo(k); E(L).etapes[c][i].x = v.slice(0, 300); apres(L, 'etape', { c }); }),
  };
  const F = {
    arret: d => fait(() => C.arreter(L, d.x, d.cmd), 'Test suspendu. Ton contact est prévenu.'), preuve: (d, f) => fait(() => C.deposer(L, f.dataset.t, d.v, { c: f.dataset.c, cap: d.cap }), 'Reçu. Le panneau ne dit pas si la valeur est juste.'),
    note: (d, f) => { if (f.dataset.n) return; fait(() => { const n = C.note(L, d); U.osnS = []; route = U.route = 'notes/' + n.n; }, 'Note enregistrée.'); },
  };
  const vue = () => sup.find(z => z.id === route.split('/')[0]);
  racine.addEventListener('click', ev => { const b = ev.target.closest('[data-osn]'); if (!b || b.disabled) return; const a = b.dataset.osn; if (G1[a]) G1[a](b.dataset.v); else { const x = vue(); if (x && x.faire) fait(() => x.faire(L, a, b.dataset.v)); } });
  racine.addEventListener('change', ev => { const b = ev.target.closest('[data-osnc]'); if (!b) return; const a = b.dataset.osnc; if (CH[a]) CH[a](b.value, b.dataset.v, b); else { const x = vue(); if (x && x.faire) fait(() => x.faire(L, a, b.type === 'checkbox' ? b.checked : b.value, b.dataset.v)); } });
  racine.addEventListener('submit', ev => { const f = ev.target.closest('[data-osnf]'); if (!f) return; ev.preventDefault(); F[f.dataset.osnf](Object.fromEntries(new FormData(f)), f); });
  peindre(); ctx.setUrl(URL + route);
  const t = setInterval(() => { if (!racine.isConnected) return; const a = document.activeElement; if (racine.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox') return; if (empreinte() !== vieux) peindre(); }, 900);
  return { go: r => aller(r, true), destroy: () => { clearInterval(t); racine.remove(); } };
};
C.html = { h, bt, tete, pan, vide, tag, opt, ic, jauge };
C.console = (L, id = 'carnet') => ({ id, label: NOM, url: URL + ((L.ui || {}).route || 'accueil'), mount: C.monter });
NS.carnet = C; return C;
};
})(typeof window !== 'undefined' ? window : globalThis);
