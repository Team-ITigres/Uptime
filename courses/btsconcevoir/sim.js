/* Uptime · Concevoir une solution (BTS SIO SISR) — modèle du dossier de conception, sans DOM.
   L'état L est du JSON pur (snapshot = JSON.stringify). Toute modification passe par X.act(L, op, args) ; une erreur d'usage
   lève une exception dont le message s'affiche tel quel. X.IS.<page>(L) relit une page et renvoie ce qui reste à revoir :
   la même fonction sert à l'avis de Léa, aux pastilles du menu et aux objectifs des missions. Les coûts, les notes, les
   pannes et les contrôles du schéma sont recalculés à partir de l'état, jamais enregistrés.
   Sommaire : utilitaires, coûts, grille, schéma, relectures, opérations, états de départ. */
(function (G) {
'use strict';
const X = G.BCC, S = X.S, err = X.err;

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/’/g, "'").replace(/\s+/g, ' ').trim();
const num = n => { const v = Math.round((+n || 0) * 100) / 100; const [i, d] = Math.abs(v).toString().split('.'); return (v < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + d : ''); };
const eur = n => num(n) + ' €';
// « 0,5 », « 1 240 € » ou « 1240.5 » ; null si le champ est vide ou illisible
const parse = s => { if (typeof s === 'number') return s; const t = String(s == null ? '' : s).replace(/[\s  €]/g, '').replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? +t : null; };
const words = s => (String(s || '').match(/[a-zà-ÿ0-9œ'’-]+/gi) || []).length;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const day = s => { const [, m, d] = s.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]}`; };
const long = s => { const [y, m, d] = s.split('-').map(Number); return `${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${day(s)} ${y}`; };
X.util = { clone, norm, num, eur, parse, words, day, long, esc: X.esc };
X.docsOf = L => Object.entries(X.DOCS).filter(([, d]) => d.n <= L.n).map(([id, d]) => ({ id, ...d }));
X.phraseText = id => { for (const d of Object.values(X.DOCS)) for (const p of d.body) for (const m of p) if (Array.isArray(m) && m[0] === id) return m[1]; return id; };
X.phraseDoc = id => Object.keys(X.DOCS).find(k => X.DOCS[k].body.some(p => p.some(m => Array.isArray(m) && m[0] === id)));
X.reqs = L => X.REQ.map(r => r.slice(0, 2)).concat(L.n >= 8 ? [X.REQNEW.slice(0, 2)] : []);
X.reqText = (L, id) => { if (id === 'E13') return X.REQNEW[4]; const r = X.REQ.find(q => q[0] === id), v = L.req[id].m; return v == null ? r[1] : r[4][v]; };

// ===================================================================== coût de possession sur cinq ans
X.YEARS = 5; X.MAX = 45000; X.EXTRA = 2500;
const total = rows => { const o = { once: 0, year: 0 }; rows.forEach(([pu, q, f]) => { o[f === 'year' ? 'year' : 'once'] += pu * (q || 0); }); o.tot = o.once + X.YEARS * o.year; return o; };
X.baseCost = () => total(X.BASE.map(([, pu, q, f]) => [pu, q, f]));
X.tcoCost = (L, s) => total(X.TCO[s].map(r => [r[2], parse(L.tco[s][r[0]].q), L.tco[s][r[0]].f]));
X.tcoTrue = s => total(X.TCO[s].map(r => [r[2], r[4], r[5]]));
X.tcoBad = (L, s) => X.TCO[s].filter(r => { const c = L.tco[s][r[0]]; return parse(c.q) !== r[4] || c.f !== r[5]; }).map(r => r[0]);
// matériel de secours ajouté au schéma : un appareil de rechange suffit pour tous les équipements du même type
X.resCost = D => { let t = 0; const spare = new Set(); D.nodes.forEach(n => { const p = X.PRICE[n.type] || 0; if (n.res === 'double') t += p; if (n.res === 'rechange' && !spare.has(n.type)) { spare.add(n.type); t += p; } }); return t; };
X.fullCost = L => X.baseCost().tot + (L.choice ? X.tcoCost(L, L.choice).tot : 0) + (L.n >= 7 ? X.resCost(L.sch) : 0) + (L.n >= 8 ? parse(L.evo.cost) || 0 : 0);

// ===================================================================== grille pondérée
X.score = (L, s, w = L.w) => { let t = 0, p = 0; X.CRIT.forEach(([id]) => { const k = parse(w[id]) || 0; t += k * (L.nt[id][s] || 0); p += k; }); return p ? t / p : 0; };
X.weights = L => X.CRIT.reduce((a, [id]) => a + (parse(L.w[id]) || 0), 0);
X.winner = (L, w) => { const a = X.score(L, 'A', w), c = X.score(L, 'C', w); return Math.abs(a - c) < 1e-9 ? '' : a > c ? 'A' : 'C'; };
X.doubled = (L, id) => { const w = { ...L.w }; w[id] = 2 * (parse(w[id]) || 0); return w; };

// ===================================================================== schéma de l'Académie : chaque équipement attendu porte un rôle (role)
X.TRAY = { // proposés dans « Matériel à placer », à partir de la mission donnée
  sw2: [6, { type: 'sw', name: 'SW-ACA-02' }], srv: [6, { type: 'srv', name: 'SRV-ACA-01', svc: 'dossiers' }], nas: [6, { type: 'nas', name: 'NAS-ACA-01' }], imp: [6, { type: 'prn', name: 'IMP-ACA-01' }],
  ap1: [6, { type: 'ap', name: 'AP-ACA-01' }], ap2: [6, { type: 'ap', name: 'AP-ACA-02' }], educ: [6, { type: 'pc', name: 'PC-EDUC', n: 12 }], etude: [6, { type: 'pc', name: 'PC-ETUDE', n: 8 }],
  jeunes1: [6, { type: 'mob', name: 'JEUNES-1', n: 30 }], jeunes2: [6, { type: 'mob', name: 'JEUNES-2', n: 30 }],
  sw3: [8, { type: 'sw', name: 'SW-ACA-03' }], video: [8, { type: 'pc', name: 'PC-VIDEO', n: 6 }], visit: [8, { type: 'mob', name: 'VISITEURS', n: 20 }],
};
X.R = (L, role) => L.sch.nodes.find(n => n.role === role);
X.tray = L => Object.entries(X.TRAY).filter(([r, [n]]) => n <= L.n && !X.R(L, r)).map(([role, [, a]]) => ({ role, ...a }));
const go = (L, a, b) => { const A = X.R(L, a), B = b === 'internet' ? L.sch.nodes.find(n => n.type === 'internet') : X.R(L, b); return !!A && !!B && S.reach(L.sch, A.id, B.id).ok; };
X.go = go;
const vOf = (L, r) => { const n = X.R(L, r); return n ? S.vlanOf(L.sch, n.id) : null; };
X.vOf = vOf;
X.uses = L => [['accueil', 'L\'accueil ouvre les dossiers'], ['educ', 'Les éducateurs ouvrent les dossiers'], ['video', 'L\'atelier dépose ses films']].filter(([r]) => X.R(L, r)).map(([r, t]) => ({ id: r, t, from: X.R(L, r).id, to: 'dossiers' }));
X.main = L => X.uses(L).filter(u => u.id !== 'video');
X.fragile = L => S.spof(L.sch, X.main(L), 60);
const apart = (L, r, others) => vOf(L, r) != null && others.every(o => vOf(L, o) !== vOf(L, r));

// ===================================================================== relectures : ce qui reste à revoir, page par page
const IS = X.IS = {
  docs: L => X.docsOf(L).filter(d => d.n === L.n && !L.rd[d.id]).map(d => `« ${d.t} » n'a pas encore été lu.`),
  tri: L => Object.keys(X.PHR).filter(id => L.cl[id] !== X.PHR[id]).map(id => L.cl[id] ? `« ${X.phraseText(id)} » : ${X.CATS[L.cl[id]].toLowerCase()} ? ${X.CATDEF[X.PHR[id]].replace(/\.$/, '')} me semble mieux lui convenir.` : `« ${X.phraseText(id)} » n'est pas classée.`),
  ask: L => Object.keys(X.QUEST).filter(id => !X.asked(L, id)).map(id => `« ${X.phraseText(id)} » : il manque une réponse qui aide vraiment.`),
  req: L => X.REQ.flatMap(([id, t, , p, , a]) => { const r = L.req[id], o = []; if (r.p !== p) o.push(`${id}, ${t.toLowerCase()} : ${r.p ? 'relis ce qu\'Inès a dit de cette demande dans l\'entretien.' : 'il manque la priorité.'}`); if (r.m !== a) o.push(`${id}, ${t.toLowerCase()} : ${r.m == null ? 'il manque la mesure.' : 'avec cette phrase, deux personnes honnêtes peuvent-elles répondre différemment ? Ou parle-t-elle d\'un moyen ?'}`); return o; }),
  law: L => X.LAW.filter(([id, , v]) => L.law[id] !== v).map(([id, t, , w]) => L.law[id] == null ? `« ${t} » : obligation ou non ?` : `« ${t} » : ${w}`),
  comp: L => X.COMP.flatMap(([id, t, v, , a]) => { const c = L.imp[id]; if (c.v !== v) return [c.v == null ? `« ${t} » : touché ou non ?` : v ? `« ${t} » : la fiche de Quentin montre un lien avec l'Académie.` : `« ${t} » : la fiche de Quentin dit que rien n'y passe par l'Académie.`]; if (v && c.a !== a) return [c.a == null ? `« ${t} » : que faut-il faire ?` : `« ${t} » : cette action laisse un problème. Imagine le lundi de l'ouverture.`]; return []; }),
  act: L => X.ACTORS.filter(([n, a], i) => L.act[i] !== a).map(([n]) => `${n} : qu'est-ce qui change dans ses journées ?`),
  risk: L => X.RISKS.filter(([id, , , a]) => L.rk[id] !== a).map(([, t]) => `« ${t} » : choisis ce qui empêche le problème ou limite ses effets, pas ce qui le constate.`),
  step: L => X.STEPS.every((s, i) => L.step[i] === i) ? [] : ['L\'ordre du changement : on se protège, on prévient, on agit, on teste. Le retour arrière vient seulement si un test échoue.'],
  copy: L => { const v = parse(L.copy); return v != null && Math.abs(v - X.COPYMIN) <= 1 ? [] : ['Durée de la copie : passe les gigaoctets en gigabits (× 8), divise par le débit en gigabits par seconde, puis passe en minutes.']; },
  conf: L => Object.keys(X.SCEN).flatMap(s => X.CONFQ.filter(([e]) => L.conf[s][e] !== X.CONFOK[s][e]).map(([e, t]) => `Piste ${s}, ${t.toLowerCase()} : ${L.conf[s][e] ? 'relis la note de Quentin, mot à mot.' : 'à remplir.'}`)),
  tco: L => Object.keys(X.SCEN).flatMap(s => X.tcoBad(L, s).map(id => { const r = X.TCO[s].find(q => q[0] === id); return `Piste ${s}, ${r[1].toLowerCase()} : ${X.TCOTIP[id] || 'relis le relevé de prix.'}`; })),
  out: L => L.out === 'B' ? [] : [L.out ? `La piste ${L.out} tient toutes les exigences indispensables, au moins avec réserve.` : 'Une des trois pistes ne tient pas une exigence indispensable. Écarte-la.'],
  grid: L => X.CRIT.flatMap(([id, t, w, , n]) => { const o = []; if (parse(L.w[id]) !== w) o.push(`${t} : le poids demandé par Karim est dans ses notes.`); for (const s of ['A', 'C']) if (L.nt[id][s] !== n[s]) o.push(`${t}, piste ${s} : ${L.nt[id][s] ? 'relis le barème et le chiffre de cette piste.' : 'il manque la note.'}`); return o; }),
  sens: L => L.sens && X.winner(L, X.doubled(L, L.sens)) !== X.winner(L) ? [] : ['Quel critère, si son poids doublait, ferait changer la gagnante ? Essaie-les un par un.'],
  pick: L => L.choice && L.choice === X.winner(L) && L.choice !== L.out ? [] : ['Retiens la piste que la grille met en tête, parmi celles qui restent.'],
  arg: L => { const o = [], a = L.arg, w = a.why || ''; if (words(w) < 25) o.push('« Pourquoi cette piste » : écris au moins 25 mots.'); if ((w.replace(/\bE\d+\b/g, '').match(/\d[\d\s  ]*/g) || []).length < 2) o.push('« Pourquoi cette piste » : appuie-toi sur au moins deux chiffres.'); if (!/\bE(1[0-3]|[1-9])\b/.test(w)) o.push('« Pourquoi cette piste » : cite au moins une exigence par son numéro, par exemple E6.'); if (words(a.lim) < 12) o.push('« Ses limites » : une vraie phrase, 12 mots au moins. Karim veut les connaître avant de signer.'); if (words(a.env) < 10 || !/recondition|electri|energ|consomm|watt|kwh|repar|recycl|garanti|dure/.test(norm(a.env))) o.push('« Environnement » : parle de la fabrication, de la consommation ou de la durée de vie (10 mots au moins).'); return o; },
  ct: L => X.CLAUSES.filter(([id, , , neg, , a]) => { const c = L.ct[id]; return c.v !== (neg ? 'neg' : 'ok') || (neg && c.a !== a); }).map(([id, t, , neg, , , why]) => { const c = L.ct[id]; return !c.v ? `Clause « ${t} » : à relire.` : !neg ? `Clause « ${t} » : elle est claire et équilibrée. Que veux-tu y changer ?` : c.v === 'ok' ? `Clause « ${t} » : ${why}` : `Clause « ${t} » : cette correction règle-t-elle vraiment le problème ? ${why}`; }),
  resp: L => X.RESP.filter(([id, , a]) => L.resp[id] !== a).map(([id, t]) => `« ${t} » : ${L.resp[id] ? 'qui a le pouvoir, ou le métier, de le faire ?' : 'qui en répond ?'}`),
  net: L => S.errors(L.sch).filter(i => /^v/.test(i.ref)).map(i => i.t),
  sch: L => S.errors(L.sch).map(i => i.t).concat(X.tray(L).map(t => `${t.name} n'est pas encore sur le schéma.`)),
  back: L => X.BACK.filter(([id, , f, d]) => !f.includes(L.bk[id].f) || !d.includes(L.bk[id].d)).map(([id, t]) => `« ${t} » : ${L.bk[id].f == null || L.bk[id].d == null ? 'à remplir.' : 'compare avec l\'exigence E5, et imagine un incendie dans le local technique.'}`),
  logs: L => X.LOGS.filter(([id, , a]) => L.lg[id] !== a).map(([, t]) => `« ${t} » : relis le courriel de Nora.`).concat(X.ALERT.filter(([id, , a]) => !a.includes(L.al[id])).map(([, t]) => `« ${t} » : qui faut-il réveiller pour cela ?`)),
  deg: L => X.DEG.every((s, i) => L.deg[i] === i) ? [] : ['Le mode dégradé : on constate, on prévient, on dépanne l\'utilisateur, puis on répare. Avant de revenir, on recopie ce qui a été saisi.'],
  spec: L => X.SPEC.flatMap(([id, t, , a, e]) => { const c = L.sp[id], o = []; if (c.v !== a) o.push(`${t} : ${c.v == null ? 'choisis une caractéristique.' : 'une bonne spécification se mesure, sert une exigence et laisse le choix de la marque.'}`); if (!e.includes(c.e)) o.push(`${t} : ${c.e ? `cette caractéristique ne sert pas ${c.e}.` : 'à quelle exigence répond-elle ?'}`); return o; }),
  test: L => X.TESTS.flatMap(([e, , a, , d, , r]) => { const t = L.ts[e]; const o = []; if (t.a !== a) o.push(['le geste', t.a]); if (t.d !== d) o.push(['le jeu d\'essai', t.d]); if (t.r !== r) o.push(['le résultat attendu', t.r]); return o.length ? [`Test de ${e} (${X.reqText(L, e).toLowerCase()}) : ${o.map(q => q[0]).join(', ')} ${o.length > 1 ? 'sont' : 'est'} à revoir${o.some(q => q[1] == null) ? ' ou à remplir' : ''}.`] : []; }),
  evo: L => X.EVOK.filter(([, v], i) => L.evo.k[i] !== v).map(([t]) => `« ${t} » : la demande d'Inès le touche-t-elle ?`).concat(parse(L.evo.cost) === X.EVOCOST ? [] : ['Coût de l\'atelier : quatre lignes dans le relevé de Quentin, avec des quantités.']),
  syn: L => { const t = L.syn || '', o = [], n = norm(t); if (words(t) < 30) o.push('Écris au moins 30 mots : ce qui sera prêt, quand, et ce que cela change pour elle.'); if (!/10 janvier/.test(n)) o.push('Donne la date qui compte pour Inès.'); if (!/\d[\d\s]*\s?(€|euros)/.test(n)) o.push('Donne un montant en euros.'); const j = (n.match(/\b(vlan|trunk|nas|switch|raid|dhcp|cidr|spof|passerelle|poe|ip)\b/g) || []); if (j.length) o.push(`Inès n'est pas informaticienne : remplace ${[...new Set(j)].map(x => `« ${x} »`).join(', ')}.`); return o; },
};
X.traceIssues = tr => { tr = tr || {}; const o = []; if (words(tr.f) < 6) o.push('« Ce que j\'ai fait » : écris une vraie phrase (6 mots au moins).'); else if (!/(^|[ (])(j'|je )/.test(norm(tr.f) + ' ')) o.push('« Ce que j\'ai fait » : parle de toi, avec « je ». Le jury veut ta contribution.'); if (words(tr.p) < 5) o.push('« Pourquoi » : donne la raison (5 mots au moins).'); if (words(tr.v) < 5) o.push('« Comment je l\'ai vérifié » : donne la preuve (5 mots au moins).'); return o; };
X.traceOk = (L, n) => !X.traceIssues(L.tr[n]).length;
X.asked = (L, id) => (L.qs[id] || []).includes(X.QUEST[id].a);

// ===================================================================== opérations
const inList = (v, n) => { const k = v === '' || v == null ? null : +v; if (k != null && !(k >= 0 && k < n)) err('Choix inconnu.'); return k; };
const swap = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
const lock = L => { if (L.closed) err('Le dossier est validé. Pour t\'exercer encore, recommence la mission.'); };
const A = {
  read: (L, a) => { if (!X.DOCS[a.id] || X.DOCS[a.id].n > L.n) err('Document introuvable.'); L.rd[a.id] = 1; },
  tri: (L, a) => { if (!X.CATS[a.c]) err('Famille inconnue.'); if (L.cl[a.id] === a.c) delete L.cl[a.id]; else L.cl[a.id] = a.c; },
  ask: (L, a) => { const q = X.QUEST[a.id]; if (a.q == null) err('Choisis d\'abord une question.'); (L.qs[a.id] = L.qs[a.id] || []).push(+a.q); return a.q === q.a; },
  req: (L, a) => { if (L.reqOk && L.n === 2) L.reqOk = false; L.req[a.id][a.k] = a.k === 'p' ? (X.PRIO[a.v] ? a.v : '') : inList(a.v, 3); },
  law: (L, a) => { L.law[a.id] = a.v; },
  'req.send': L => { const is = IS.req(L).concat(IS.law(L)); L.reqBack = is.slice(0, 4); L.reqOk = !is.length; return L.reqOk; },
  comp: (L, a) => { const c = L.imp[a.id]; if (a.v != null) { c.v = a.v; if (!a.v) c.a = null; } if (a.a !== undefined) c.a = inList(a.a, 3); },
  act: (L, a) => { L.act[a.i] = inList(a.v, 4); }, risk: (L, a) => { L.rk[a.id] = inList(a.v, 3); },
  step: (L, a) => swap(L.step, a.i, a.d), copy: (L, a) => { L.copy = String(a.v); },
  conf: (L, a) => { L.conf[a.s][a.e] = X.CONFV[a.v] ? a.v : ''; },
  tco: (L, a) => { const c = L.tco[a.s][a.id]; if (a.k === 'f') { if (!X.FREQ[a.v]) err('Fréquence inconnue.'); c.f = a.v; } else { if (String(a.v).trim() && parse(a.v) == null) err(`« ${a.v} » n'est pas un nombre.`); c.q = String(a.v).trim(); } },
  out: (L, a) => { L.out = L.out === a.s ? '' : a.s; },
  w: (L, a) => { if (String(a.v).trim() && parse(a.v) == null) err('Un poids est un nombre.'); L.w[a.id] = String(a.v).trim(); }, note: (L, a) => { const v = +a.v; L.nt[a.id][a.s] = v >= 1 && v <= 5 ? v : 0; },
  sens: (L, a) => { L.sens = a.id; }, pick: (L, a) => { if (a.s === L.out) err('Cette piste a été écartée : elle ne tient pas une exigence indispensable.'); L.choice = a.s; L.dcOk = false; },
  arg: (L, a) => { L.arg[a.k] = String(a.v); L.dcOk = false; },
  ct: (L, a) => { const c = L.ct[a.id]; if (a.v) { c.v = a.v; if (a.v === 'ok') c.a = null; } if (a.a !== undefined) c.a = inList(a.a, 3); }, resp: (L, a) => { L.resp[a.id] = X.RESPV[a.v] ? a.v : ''; },
  'dc.send': L => { const is = ['out', 'grid', 'pick', 'sens', 'arg', 'ct', 'resp'].flatMap(k => IS[k](L)); L.dcBack = is.slice(0, 4); L.dcOk = !is.length; return L.dcOk; },
  sch: (L, a) => { lock(L); return S.op(L.sch, a.op, a.a); },
  place: (L, a) => { lock(L); const t = X.tray(L).find(q => q.role === a.role) || err('Cet équipement est déjà placé.'); const id = S.op(L.sch, 'add', { type: t.type, name: S.byName(L.sch, t.name) ? undefined : t.name, n: t.n, x: a.x, y: a.y }); const n = S.node(L.sch, id); n.role = t.role; if (t.svc) n.svc = t.svc; return id; },
  undo: (L, a) => { lock(L); L.sch = clone(a.D); },
  pan: (L, a) => { const u = X.main(L); if (!u.length) err('Place d\'abord les postes de l\'accueil.'); L.pan[a.id] = 1; },
  bk: (L, a) => { L.bk[a.id][a.k] = inList(a.v, 4); }, lg: (L, a) => { L.lg[a.id] = inList(a.v, 3); }, al: (L, a) => { L.al[a.id] = inList(a.v, 3); }, deg: (L, a) => swap(L.deg, a.i, a.d),
  sp: (L, a) => { lock(L); L.sp[a.id][a.k] = a.k === 'v' ? inList(a.v, 3) : a.v; }, ts: (L, a) => { lock(L); L.ts[a.id][a.k] = inList(a.v, 3); },
  evo: (L, a) => { lock(L); if (a.k === 'cost') L.evo.cost = String(a.v); else L.evo.k[a.i] = a.v; }, syn: (L, a) => { lock(L); L.syn = String(a.v); },
  tr: (L, a) => { (L.tr[a.n] = L.tr[a.n] || { f: '', p: '', v: '' })[a.k] = String(a.v); },
  'fin.send': L => { lock(L); const is = ['sch', 'evo', 'spec', 'test', 'syn'].flatMap(k => IS[k](L)).concat(X.evoIssues(L)); if (X.fullCost(L) > X.MAX) is.push(`Le total dépasse l'enveloppe : ${eur(X.fullCost(L))}.`); L.finBack = is.slice(0, 5); if (!is.length) L.closed = L.day; return !is.length; },
};
X.act = (L, op, a = {}) => { const f = A[op]; if (!f) err('Action inconnue : ' + op); return f(L, a); };
// l'atelier vidéo et les visiteurs, vus par l'état du schéma
X.videoOk = L => { const s = X.R(L, 'sw3'); return !!s && go(L, 'video', 'srv') && go(L, 'video', 'internet') && apart(L, 'video', ['accueil', 'educ', 'srv', 'etude', 'jeunes1']) && !go(L, 'video', 'imp') && S.linksOf(L.sch, s.id).some(l => l.m === 'fo' && l.len >= 130 && S.node(L.sch, S.other(l, s.id)).type === 'sw'); };
X.visitOk = L => go(L, 'visit', 'internet') && !go(L, 'visit', 'srv') && !go(L, 'visit', 'nas') && apart(L, 'visit', ['accueil', 'srv', 'video', 'jeunes1']);
X.evoIssues = L => [].concat(X.videoOk(L) ? [] : ['L\'atelier vidéo : son commutateur, une fibre de 130 m, son propre réseau, l\'accès aux dossiers et à Internet, mais pas aux bureaux.'], X.visitOk(L) ? [] : ['Les visiteurs : leur propre réseau, Internet seulement.'], X.fragile(L).length ? ['Un appareil seul peut encore arrêter l\'accueil plus d\'une heure.'] : []);
X.splitOk = L => { const g = ['accueil', 'etude', 'srv', 'jeunes1'].map(r => vOf(L, r)); return g.every(v => v != null) && new Set(g).size === 4 && vOf(L, 'educ') === vOf(L, 'accueil') && vOf(L, 'imp') === vOf(L, 'accueil') && vOf(L, 'nas') === vOf(L, 'srv') && vOf(L, 'jeunes2') === vOf(L, 'jeunes1'); };

// ===================================================================== états de départ
const map = (rows, f) => Object.fromEntries(rows.map(r => [r[0], f(r)]));
// ordre de départ des listes à ranger : mélangé, toujours le même
const mix = n => Array.from({ length: n }, (_, i) => i).sort((a, b) => ((a * 5 + 3) % 7) - ((b * 5 + 3) % 7));
function fresh() {
  return { v: 1, n: 1, day: X.DAYS[1], closed: '', ui: { route: 'home' }, rd: {}, cl: {}, qs: {}, req: map(X.REQ, () => ({ p: '', m: null })), law: {}, reqOk: false, reqBack: [],
    imp: map(X.COMP, () => ({ v: null, a: null })), act: [null, null, null, null], rk: {}, step: mix(X.STEPS.length), copy: '', conf: { A: {}, B: {}, C: {} },
    tco: Object.fromEntries(Object.keys(X.TCO).map(s => [s, map(X.TCO[s], r => ({ q: String(r[6]), f: r[7] }))])), out: '', w: map(X.CRIT, () => '20'), nt: map(X.CRIT, () => ({ A: 0, C: 0 })), sens: '', choice: '', arg: { why: '', lim: '', env: '' },
    ct: map(X.CLAUSES, () => ({ v: '', a: null })), resp: {}, dcOk: false, dcBack: [], sch: X.draft(), pan: {}, bk: map(X.BACK, () => ({ f: null, d: null })), lg: {}, al: {}, deg: mix(X.DEG.length),
    sp: map(X.SPEC, () => ({ v: null, e: '' })), ts: map(X.TESTS, () => ({ a: null, d: null, r: null })), evo: { k: X.EVOK.map(() => null), cost: '' }, syn: '', finBack: [], tr: {} };
}
// le brouillon de Hugo : le début du schéma, avec une adresse recopiée du siège
X.draft = () => {
  const D = S.empty({ tag: 'ACA', within: '10.20.0.0/16' }); const add = (type, name, x, y, o = {}) => { const id = S.op(D, 'add', { type, name, x, y, n: o.n }); Object.assign(S.node(D, id), o); return id; };
  S.op(D, 'net.add', { vlan: 10, name: 'Personnel', cidr: '10.10.10.0/24', gw: '10.10.10.1', d1: '10.10.10.100', d2: '10.10.10.199' });
  const i = add('internet', 'Internet', 120, 80), b = add('box', 'BOX-ACA-01', 280, 80), f = add('fw', 'FW-ACA-01', 440, 80, { role: 'fw' }), s = add('sw', 'SW-ACA-01', 320, 240, { role: 'sw1' }), p = add('pc', 'PC-ACCUEIL', 100, 420, { role: 'accueil', n: 12 });
  S.op(D, 'link', { a: i, b }); S.op(D, 'link', { a: b, b: f }); S.op(D, 'link', { a: f, b: s, v: [10] }); S.op(D, 'link', { a: s, b: p, v: 10, len: 45 });
  S.op(D, 'gw', { id: f, vlan: 10, on: true }); S.op(D, 'flow', { f: 10, t: 'wan', on: true }); return D;
};
// ce qui se passe entre deux missions, avant que l'apprenant reprenne la main
const ENTER = {
  8: L => { // Hugo a commencé le plan de tests : deux lignes sont remplies, dont une avec des erreurs
    Object.assign(L.ts.E2, { a: 0, d: 0, r: 0 }); Object.assign(L.ts.E4, { a: 1, d: 0, r: 0 });
  },
};
X.SOL = {}; // rempli par labs.js : X.SOL[n](L) résout la mission n, et sert à enchaîner les missions
X.createLab = spec => {
  const n = (spec && spec.n) || 1; const L = fresh();
  for (let k = 1; k <= n; k++) { L.n = k; L.day = X.DAYS[k]; if (ENTER[k]) ENTER[k](L); if (k < n) X.SOL[k](L); }
  L.ui = { route: (spec && spec.route) || 'home' }; return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || L.v !== 1 || !L.sch) throw new Error('Sauvegarde illisible'); return L; };
X.api = { act: X.act, S };
})(typeof window !== 'undefined' ? window : globalThis);
