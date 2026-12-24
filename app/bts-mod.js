/* Uptime — bibliothèque commune des modules d'épreuve du BTS (#bts-e5, #bts-e6, #bts-e7, #bts-labo).
   Contrat et exemples : tools/bts/MODULES.md. Deux sortes de données, à ne jamais mélanger :
   - textes personnels (portfolio, fiches, brouillons, auto-évaluations) : localStorage « uptime-bts-perso », dans ce
     navigateur seulement. Rien ici ne passe par U.store : app/account.js n'envoie que U.store.P au serveur ;
   - avancement (étapes faites) : P.bts[<module>] = { d: { étape: 1 }, n: total }. Il suit la progression normale et part donc
     sur le serveur : on n'y écrit que des identifiants d'étape et des nombres, jamais du texte saisi. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
const KEY = 'uptime-bts-perso', TID = 'sisr', MAX_IMPORT = 5e6;
const BM = U.btsMod = { KEY };
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

// ------------------------------------------------------------ modules : chaque vue se déclare (BM.define), #bts et le routeur lisent la liste
const defs = {};
BM.define = d => { defs[d.id] = d; return d; };
BM.get = id => defs[id];
BM.list = () => Object.values(defs);
BM.isFull = (mod, sub) => { const d = defs[mod]; return !!(d && d.full && d.full(sub)); };

// ------------------------------------------------------------ référentiel : compétences, avec les mots du texte officiel
// Les codes B1.1 à B3.5 viennent du guide d'accompagnement, les lettres sont les nôtres.
const COMPS = [
  ['B1.1', 'Gérer le patrimoine informatique', { a: 'Recenser et identifier les ressources numériques', b: 'Exploiter des référentiels, normes et standards adoptés par le prestataire informatique', c: 'Mettre en place et vérifier les niveaux d\'habilitation associés à un service', d: 'Vérifier les conditions de la continuité d\'un service informatique', e: 'Gérer des sauvegardes', f: 'Vérifier le respect des règles d\'utilisation des ressources numériques' }],
  ['B1.2', 'Répondre aux incidents et aux demandes d\'assistance et d\'évolution', { a: 'Collecter, suivre et orienter des demandes', b: 'Traiter des demandes concernant les services réseau et système, applicatifs', c: 'Traiter des demandes concernant les applications' }],
  ['B1.3', 'Développer la présence en ligne de l\'organisation', { a: 'Participer à la valorisation de l\'image de l\'organisation sur les médias numériques en tenant compte du cadre juridique et des enjeux économiques', b: 'Référencer les services en ligne de l\'organisation et mesurer leur visibilité', c: 'Participer à l\'évolution d\'un site Web exploitant les données de l\'organisation' }],
  ['B1.4', 'Travailler en mode projet', { a: 'Analyser les objectifs et les modalités d\'organisation d\'un projet', b: 'Planifier les activités', c: 'Évaluer les indicateurs de suivi d\'un projet et analyser les écarts' }],
  ['B1.5', 'Mettre à disposition des utilisateurs un service informatique', { a: 'Réaliser les tests d\'intégration et d\'acceptation d\'un service', b: 'Déployer un service', c: 'Accompagner les utilisateurs dans la mise en place d\'un service' }],
  ['B1.6', 'Organiser son développement professionnel', { a: 'Mettre en place son environnement d\'apprentissage personnel', b: 'Mettre en œuvre des outils et stratégies de veille informationnelle', c: 'Gérer son identité professionnelle', d: 'Développer son projet professionnel' }],
  ['B2.1', 'Concevoir une solution d\'infrastructure réseau', { a: 'Analyser un besoin exprimé et son contexte juridique', b: 'Étudier l\'impact d\'une évolution d\'un élément d\'infrastructure sur le système informatique', c: 'Élaborer un dossier de choix d\'une solution d\'infrastructure et rédiger les spécifications techniques', d: 'Choisir les éléments nécessaires pour assurer la qualité et la disponibilité d\'un service', e: 'Maquetter et prototyper une solution d\'infrastructure permettant d\'atteindre la qualité de service attendue', f: 'Déterminer et préparer les tests nécessaires à la validation de la solution d\'infrastructure retenue' }],
  ['B2.2', 'Installer, tester et déployer une solution d\'infrastructure réseau', { a: 'Installer et configurer des éléments d\'infrastructure', b: 'Installer et configurer des éléments nécessaires pour assurer la continuité des services', c: 'Installer et configurer des éléments nécessaires pour assurer la qualité de service', d: 'Rédiger ou mettre à jour la documentation technique et utilisateur d\'une solution d\'infrastructure', e: 'Tester l\'intégration et l\'acceptation d\'une solution d\'infrastructure', f: 'Déployer une solution d\'infrastructure' }],
  ['B2.3', 'Exploiter, dépanner et superviser une solution d\'infrastructure réseau', { a: 'Administrer sur site et à distance des éléments d\'une infrastructure', b: 'Automatiser des tâches d\'administration', c: 'Gérer des indicateurs et des fichiers d\'activité des éléments d\'une infrastructure', d: 'Identifier, qualifier, évaluer et réagir face à un incident ou à un problème', e: 'Évaluer, maintenir et améliorer la qualité d\'un service' }],
  ['B3.1', 'Protéger les données à caractère personnel', { a: 'Recenser les traitements sur les données à caractère personnel au sein de l\'organisation', b: 'Identifier les risques liés à la collecte, au traitement, au stockage et à la diffusion des données à caractère personnel', c: 'Appliquer la réglementation en matière de collecte, de traitement et de conservation des données à caractère personnel', d: 'Sensibiliser les utilisateurs à la protection des données à caractère personnel' }],
  ['B3.2', 'Préserver l\'identité numérique de l\'organisation', { a: 'Protéger l\'identité numérique d\'une organisation', b: 'Déployer les moyens appropriés de preuve électronique' }],
  ['B3.3', 'Sécuriser les équipements et les usages des utilisateurs', { a: 'Informer les utilisateurs sur les risques associés à l\'utilisation d\'une ressource numérique et promouvoir les bons usages à adopter', b: 'Identifier les menaces et mettre en œuvre les défenses appropriées', c: 'Gérer les accès et les privilèges appropriés', d: 'Vérifier l\'efficacité de la protection' }],
  ['B3.4', 'Garantir la disponibilité, l\'intégrité et la confidentialité des services informatiques et des données de l\'organisation face à des cyberattaques', { a: 'Caractériser les risques liés à l\'utilisation malveillante d\'un service informatique', b: 'Recenser les conséquences d\'une perte de disponibilité, d\'intégrité ou de confidentialité', c: 'Identifier les obligations légales qui s\'imposent en matière d\'archivage et de protection des données de l\'organisation', d: 'Organiser la collecte et la conservation des preuves numériques', e: 'Appliquer les procédures garantissant le respect des obligations légales' }],
  ['B3.5', 'Assurer la cybersécurité d\'une infrastructure réseau, d\'un système, d\'un service', { a: 'Participer à la vérification des éléments contribuant à la sûreté d\'une infrastructure informatique', b: 'Prendre en compte la sécurité dans un projet de mise en œuvre d\'une solution d\'infrastructure', c: 'Mettre en œuvre et vérifier la conformité d\'une infrastructure à un référentiel, une norme ou un standard de sécurité', d: 'Prévenir les attaques', e: 'Détecter les actions malveillantes', f: 'Analyser les incidents de sécurité, proposer et mettre en œuvre des contre-mesures' }],
];
BM.COMPS = COMPS;
BM.comps = bloc => COMPS.filter(c => c[0].startsWith('B' + bloc + '.')).flatMap(([k, , subs]) => Object.keys(subs).map(x => `${k}.${x}`));
BM.compName = code => { const c = COMPS.find(x => x[0] === code.slice(0, 4)); return c ? (code.length > 4 ? c[2][code.slice(5)] : c[1]) || '' : ''; };

// ------------------------------------------------------------ textes personnels : ce navigateur seulement
// Chaque écriture relit d'abord le stockage : deux onglets ouverts ne s'effacent pas l'un l'autre.
const okId = s => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,79}$/.test(s) && !(s in {});
let mem = null; // copie de secours quand le stockage est indisponible (fenêtre privée, disque plein)
function read() {
  if (mem) return mem;
  let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* stockage indisponible ou illisible */ }
  o = isObj(o) ? o : {}; for (const k of ['t', 'g', 'c']) if (!isObj(o[k])) o[k] = {};
  return o;
}
function write(o) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); mem = null; return true; } catch (e) { mem = o; return false; }
}
// Une section : t textes, g auto-évaluations, c chronomètres ; rangée par module puis par clé
const section = s => ({
  get(mod, key, def = null) { const m = read()[s][mod]; return isObj(m) && Object.prototype.hasOwnProperty.call(m, key) ? m[key] : def; },
  set(mod, key, val) {
    if (!defs[mod] || !okId(key)) throw new Error(`clé refusée : ${mod} / ${key}`);
    const o = read(), m = isObj(o[s][mod]) ? o[s][mod] : (o[s][mod] = {});
    if (val == null || val === '') delete m[key]; else m[key] = val;
    return write(o);
  },
  all(mod) { const m = read()[s][mod]; return isObj(m) ? Object.assign({}, m) : {}; },
});
const T = section('t'), GR = section('g'), CH = section('c');
BM.text = {
  get: T.get, set: T.set, all: T.all, del: (mod, key) => T.set(mod, key, null),
  saved: () => !mem,
  count: () => { const o = read(); return ['t', 'g'].reduce((a, s) => a + Object.values(o[s]).reduce((b, m) => b + (isObj(m) ? Object.keys(m).length : 0), 0), 0); },
  exportJSON: () => { const o = read(); return JSON.stringify({ app: 'uptime-bts', v: 1, exported: new Date().toISOString(), t: o.t, g: o.g }, null, 2); },
  // Remplace, module par module, ce que le fichier contient ; un module absent du fichier garde ses textes.
  importJSON(txt) {
    if (String(txt).length > MAX_IMPORT) return { ok: false, msg: 'Ce fichier est trop gros pour être une sauvegarde de tes textes.' };
    let f; try { f = JSON.parse(txt); } catch (e) { return { ok: false, msg: 'Ce fichier n\'est pas une sauvegarde lisible.' }; }
    if (!isObj(f) || f.app !== 'uptime-bts' || !isObj(f.t)) return { ok: false, msg: 'Ce fichier ne vient pas de l\'export de tes textes BTS.' };
    const o = read(); let n = 0;
    for (const s of ['t', 'g']) for (const mod of Object.keys(defs)) {
      if (!isObj(f[s]) || !isObj(f[s][mod])) continue;
      const m = {}; for (const [k, v] of Object.entries(f[s][mod])) if (okId(k) && v != null) { m[k] = v; n++; }
      o[s][mod] = m;
    }
    const ok = write(o);
    return { ok, n, msg: ok ? `${U.plural(n, 'élément repris', 'éléments repris')}.` : 'Le navigateur refuse d\'enregistrer : espace plein ou stockage bloqué.' };
  },
  clear() { mem = null; try { localStorage.removeItem(KEY); return true; } catch (e) { return false; } },
};

// ------------------------------------------------------------ avancement : suit la progression normale
const rec = mod => { const b = U.store.P.bts; return isObj(b) && isObj(b[mod]) ? b[mod] : null; };
const known = {}; // module -> identifiants d'étape actuels, une fois ses données chargées
BM.steps = (mod, ids) => {
  known[mod] = ids; const r = rec(mod);
  if (r && r.n !== ids.length) { r.n = ids.length; U.store.save(); }
};
BM.done = (mod, id) => { const r = rec(mod); return !!(r && r.d && r.d[id]); };
BM.step = (mod, id, on = true) => {
  if (!defs[mod] || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)) throw new Error('étape refusée : ' + id); // un identifiant, jamais un texte saisi
  const P = U.store.P; if (!isObj(P.bts)) P.bts = {};
  const r = rec(mod) || (P.bts[mod] = { d: {}, n: 0 }); if (!isObj(r.d)) r.d = {};
  if (known[mod]) r.n = known[mod].length;
  if (on && !r.d[id]) { r.d[id] = 1; U.store.touch(0); } else if (!on) delete r.d[id];
  U.store.save();
};
BM.prog = mod => {
  const r = rec(mod), d = r && isObj(r.d) ? r.d : {}, ids = known[mod];
  const n = ids ? ids.length : (r && r.n) || 0, done = Math.min(n, ids ? ids.filter(x => d[x]).length : Object.keys(d).length);
  return { done, n, frac: n ? done / n : 0 };
};

// ------------------------------------------------------------ données d'un module : bts/<module>/<fichier>.js, chargées à l'ouverture
const files = {};
BM.data = (mod, name) => ((G.UPTIME_BTS || {})[mod] || {})[name];
BM.load = (mod, names) => Promise.all(names.map(n => {
  const url = `bts/${mod}/${n}.js`;
  return files[url] ||= U.loader.file(url).then(() => { if (!BM.data(mod, n)) throw new Error('données absentes : ' + url); }).catch(e => { delete files[url]; throw e; });
}));
// Charge puis dessine, avec attente et nouvel essai ; ne dessine pas si l'apprenant a changé de page entre-temps.
BM.open = (main, r, names, draw) => {
  if (names.every(n => BM.data(r.mod, n))) { draw(); return; }
  main.innerHTML = `<div class="u-loading"><div>${U.ui.ticks([{}, {}, {}, {}, {}, {}])}<p>Chargement du module…</p></div></div>`;
  BM.load(r.mod, names).then(() => { if (U.currentRoute() === r) draw(); }, e => {
    console.warn('[uptime] module BTS', e && e.message); if (U.currentRoute() !== r) return;
    main.innerHTML = '<div class="u-page"><div class="u-empty"><h3>Ce module n\'a pas pu être chargé.</h3><p>Vérifie ta connexion, puis réessaie.</p><button type="button" class="btn go" data-again>Réessayer</button><a class="lnk" href="#bts">Retour au BTS</a></div></div>';
    U.$('[data-again]', main).addEventListener('click', () => U.route());
  });
};

// ------------------------------------------------------------ texte des données : échappé, puis `code`, **gras**, {cours} et [lien](https://…)
BM.course = cid => { const c = M.course(cid); return !c ? esc(cid) : c.status === 'ready' ? `<a href="#c-${c.id}">${esc(c.title)}</a>` : `<span>${esc(c.title)} (bientôt)</span>`; };
BM.fmt = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  .replace(/\{(bts[a-z]+)\}/g, (_, c) => BM.course(c))
  .replace(/\[([^\]]+)\]\((#[a-z0-9-]+|https:\/\/[^\s)]+)\)/g, (_, t, h) => h[0] === '#' ? `<a href="${h}">${t}</a>` : `<a href="${h}" target="_blank" rel="noopener noreferrer">${t}</a>`);

// ------------------------------------------------------------ composants (HTML)
const hue = () => (M.track(TID) || {}).hue;
// Page d'un module : fil d'Ariane, titre, anneau d'avancement (dès que le contenu est prêt), puis le contenu.
BM.page = (mod, { title, lead = '', crumb = '', body }) => {
  const d = defs[mod], p = BM.prog(mod);
  return `<div class="u-page u-road u-xcert bxm bx-${mod} u-h" style="--h:${hue()}">
    <nav class="u-crumb" aria-label="Fil d'Ariane"><a href="#bts">BTS SIO SISR</a>${U.icon('right')}${crumb ? `<a href="#bts-${mod}">${esc(d.name)}</a>${U.icon('right')}<span>${esc(crumb)}</span>` : `<span>${esc(d.name)}</span>`}</nav>
    <header class="u-road-h"><div><small class="bx-k">${esc(d.kicker)}</small><h1 class="u-h1">${esc(title || d.name)}</h1>${lead ? `<p class="u-lead">${BM.fmt(lead)}</p>` : ''}</div>
      ${d.ready ? `<div class="u-road-tot bx-tot">${ringHTML(p)}<span><b>Avancement</b><br><span data-bx-count>${countText(p)}</span></span></div>` : ''}</header>
    ${body}</div>`;
};
const countText = p => `${p.done} / ${p.n} ${p.n > 1 ? 'étapes' : 'étape'}`;
const ringHTML = p => U.ring(p.frac, 84, 7, '', `<b class="u-num">${Math.round(p.frac * 100)}%</b>`);
// Onglets d'un module : [[sous-route, libellé]] ; la sous-route vide est l'accueil du module
BM.tabs = (mod, sub, items) => `<nav class="bx-tabs" aria-label="Pages du module">${items.map(([s, t]) => `<a href="#bts-${mod}${s ? '-' + s : ''}" ${s === sub ? 'aria-current="page"' : ''}>${esc(t)}</a>`).join('')}</nav>`;
BM.QUOTE = 'Une solution d\'infrastructure réduite à une simulation par un logiciel ne peut être acceptée.';
BM.real = (more = '') => `<aside class="u-note bx-real" aria-label="Maquette réelle">${U.icon('server')}<div><b>Il faut une maquette réelle</b><blockquote>« ${BM.QUOTE} »</blockquote><p>C'est l'annexe II.E du référentiel, partie 2. Uptime te fait apprendre et t'entraîne. Ce que tu présentes au jury doit tourner sur de vrais équipements ou de vraies machines, y compris virtuelles.${more ? ' ' + BM.fmt(more) : ''}</p></div></aside>`;
BM.facts = rows => `<dl class="u-card bx-facts">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${Array.isArray(v) ? `<ul>${v.map(x => `<li>${BM.fmt(x)}</li>`).join('')}</ul>` : BM.fmt(v)}</dd></div>`).join('')}</dl>`;
BM.sec = (id, title, body, side = '') => `<section class="u-sec" aria-labelledby="bx-${id}"><div class="u-sech"><h2 id="bx-${id}">${esc(title)}</h2>${side ? `<span class="mut">${side}</span>` : ''}</div>${body}</section>`;
// Case à cocher : une étape d'avancement
BM.check = (mod, id, text) => `<label class="bx-chk"><input type="checkbox" data-bx-step="${esc(id)}" ${BM.done(mod, id) ? 'checked' : ''}><span>${BM.fmt(text)}</span></label>`;
BM.checks = (mod, items) => `<ul class="bx-chks">${items.map(([id, text]) => `<li>${BM.check(mod, id, text)}</li>`).join('')}</ul>`;
// Zone de rédaction : le brouillon est gardé à chaque frappe
BM.editor = (mod, { key, label, hint = '', rows = 6, placeholder = '' }) => { const id = `bx-t-${mod}-${key}`.replace(/[^a-zA-Z0-9-]/g, '_');
  return `<div class="bx-ed"><label for="${id}">${esc(label)}</label>${hint ? `<p class="bx-hint" id="${id}-h">${BM.fmt(hint)}</p>` : ''}
    <textarea id="${id}" rows="${rows}" data-bx-text="${esc(key)}" ${hint ? `aria-describedby="${id}-h"` : ''} placeholder="${esc(placeholder)}">${esc(BM.text.get(mod, key, ''))}</textarea>
    <p class="bx-saved"><span data-bx-words></span><span data-bx-state role="status"></span></p></div>`; };
// Auto-évaluation, avec les niveaux du jury (circulaire 2026) : 0 à 4
BM.LEVELS = ['Non évaluable', 'Non maîtrisé', 'Maîtrise partielle', 'Bonne maîtrise', 'Excellente maîtrise'];
BM.level = (mod, key) => { const v = GR.get(mod, key); return Number.isInteger(v) && v >= 0 && v < 5 ? v : null; };
let uid = 0;
BM.grid = (mod, crits) => { const g = ++uid;
  return `<div class="bx-grid">${crits.map(([key, text], i) => { const v = BM.level(mod, key);
    return `<fieldset data-bx-crit="${esc(key)}"><legend>${BM.fmt(text)}</legend><div>${BM.LEVELS.map((l, n) => `<label><input type="radio" name="bx-g${g}-${i}" value="${n}" ${v === n ? 'checked' : ''}><span>${l}</span></label>`).join('')}<button type="button" class="lnk" data-bx-unrate ${v === null ? 'hidden' : ''}>Effacer</button></div></fieldset>`; }).join('')}</div>`; };
// Question de jury : { id, q, seek, weak, strong } ; brouillon de réponse et auto-évaluation facultatifs
BM.jury = (mod, x, { draft = false, rate = false } = {}) => `<article class="u-card bx-jury"><h3>${BM.fmt(x.q)}</h3>
  ${draft ? BM.editor(mod, { key: 'q.' + x.id, label: 'Ta réponse', rows: 4 }) : ''}
  <details class="bx-ans"><summary>${U.icon('eye')}<span>Voir ce que le jury cherche</span>${U.icon('chevron')}</summary>
    <dl><div><dt>Ce que le jury cherche</dt><dd>${BM.fmt(x.seek)}</dd></div><div class="no"><dt>Réponse faible</dt><dd>${BM.fmt(x.weak)}</dd></div><div class="ok"><dt>Réponse solide</dt><dd>${BM.fmt(x.strong)}</dd></div></dl>
    ${rate ? BM.grid(mod, [['q.' + x.id, 'Où en es-tu sur cette question ?']]) : ''}</details></article>`;
// Panneau « tes textes » : où ils sont, export, import, effacement
BM.panel = () => `<section class="u-sec bx-panel" aria-labelledby="bx-perso"><div class="u-card"><h2 id="bx-perso">Tes textes restent sur cet appareil</h2>
  <p>Ce que tu écris dans les modules BTS et tes auto-évaluations sont gardés dans ce navigateur. Ils ne partent jamais sur le serveur, même avec un compte. Seul ton avancement (les étapes cochées) suit ton compte.</p>
  <p>Conséquence : si tu effaces les données du navigateur ou changes d'ordinateur, tes textes n'y sont plus. Exporte-les souvent. Sur un ordinateur partagé, exporte puis efface.</p>
  <div class="bx-act"><button type="button" class="btn" data-bx-export>${U.icon('copy')}Exporter mes textes</button><button type="button" class="btn ghost" data-bx-import>${U.icon('upload')}Importer</button><button type="button" class="lnk u-danger" data-bx-clear>Tout effacer</button>
  <input type="file" accept=".json,application/json" data-bx-file hidden></div><p class="bx-msg" role="status"></p></div></section>`;

// ------------------------------------------------------------ branchement : à appeler une fois, après main.innerHTML
// hooks : onStep(id, coché), onText(clé, valeur), onRate(clé, niveau ou null)
BM.bind = (main, mod, hooks = {}) => {
  U.typo(main);
  const pending = new Map(); let t = 0;
  const state = (ta, s) => { const b = ta.closest('.bx-ed'); if (b) U.$('[data-bx-state]', b).textContent = s; };
  const words = ta => { const b = ta.closest('.bx-ed'), n = (ta.value.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length; if (b) U.$('[data-bx-words]', b).textContent = n ? U.plural(n, 'mot') : ''; };
  const flush = () => { clearTimeout(t); pending.forEach((ta, key) => { const ok = BM.text.set(mod, key, ta.value); state(ta, ok ? 'Brouillon gardé sur cet appareil' : 'Non enregistré : le navigateur refuse. Copie ton texte ailleurs.'); if (hooks.onText) hooks.onText(key, ta.value); }); pending.clear(); };
  U.$$('[data-bx-text]', main).forEach(words);
  U.listen(main, 'input', e => { const ta = e.target.closest('[data-bx-text]'); if (!ta) return; pending.set(ta.dataset.bxText, ta); words(ta); clearTimeout(t); t = setTimeout(flush, 300); });
  U.listen(G, 'pagehide', flush); U.onLeave(flush);
  U.listen(main, 'change', e => {
    const x = e.target;
    if (x.matches('[data-bx-step]')) { BM.step(mod, x.dataset.bxStep, x.checked); if (x.checked) U.sfx.tap(); BM.refresh(main, mod); if (hooks.onStep) hooks.onStep(x.dataset.bxStep, x.checked); return; }
    const f = x.closest('[data-bx-crit]');
    if (f && x.type === 'radio') { GR.set(mod, f.dataset.bxCrit, +x.value); U.$('[data-bx-unrate]', f).hidden = false; if (hooks.onRate) hooks.onRate(f.dataset.bxCrit, +x.value); return; }
    if (x.matches('[data-bx-file]') && x.files[0]) { const file = x.files[0]; x.value = ''; take(file); }
  });
  const msg = s => { const p = U.$('.bx-msg', main); if (p) p.textContent = s; };
  async function take(file) {
    if (file.size > MAX_IMPORT) { msg('Ce fichier est trop gros pour être une sauvegarde de tes textes.'); return; }
    const txt = await file.text();
    if (BM.text.count() && !(await U.dialog({ title: 'Remplacer tes textes ?', body: 'Les textes des modules présents dans le fichier remplaceront ceux de ce navigateur.', ok: 'Remplacer', danger: true }))) return;
    pending.clear(); const r = BM.text.importJSON(txt); if (r.ok) U.refreshRoute(); msg(r.msg);
  }
  U.listen(main, 'click', async e => {
    const un = e.target.closest('[data-bx-unrate]');
    if (un) { const f = un.closest('[data-bx-crit]'); U.$$('input', f).forEach(i => { i.checked = false; }); GR.set(mod, f.dataset.bxCrit, null); U.$('input', f).focus(); un.hidden = true; if (hooks.onRate) hooks.onRate(f.dataset.bxCrit, null); return; }
    if (e.target.closest('[data-bx-export]')) { flush(); if (!BM.text.count()) { msg('Rien à exporter pour l\'instant.'); return; } BM.download(`uptime-bts-textes-${U.dayKey()}.json`, BM.text.exportJSON()); msg('Fichier créé. Range-le avec tes autres sauvegardes.'); return; }
    if (e.target.closest('[data-bx-import]')) { U.$('[data-bx-file]', main).click(); return; }
    if (e.target.closest('[data-bx-clear]')) {
      if (!(await U.dialog({ title: 'Effacer tous tes textes BTS ?', body: 'Les brouillons, fiches et auto-évaluations de tous les modules BTS seront effacés de ce navigateur. Sans export, ils sont perdus. Ton avancement reste.', ok: 'Tout effacer', danger: true }))) return;
      clearTimeout(t); pending.clear(); BM.text.clear(); U.refreshRoute(); msg('Tes textes ont été effacés de ce navigateur.'); return;
    }
    const pr = e.target.closest('[data-bx-print]'); if (pr) { flush(); BM.print(pr.dataset.bxPrint ? U.$(pr.dataset.bxPrint, main) : null); }
  });
};
// Met à jour l'anneau de l'en-tête sans redessiner la page
BM.refresh = (main, mod) => { const box = U.$('.bx-tot', main); if (!box) return; const p = BM.prog(mod); U.$('.u-ring', box).outerHTML = ringHTML(p); U.$('[data-bx-count]', box).textContent = countText(p); };
BM.download = (name, text, type = 'application/json') => { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type })); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); };

// ------------------------------------------------------------ chronomètre : compte à rebours, pause, alertes
// L'état est gardé dans le navigateur : il survit à un rechargement, et continue de tourner si la page est fermée.
const clock = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), p = n => String(n).padStart(2, '0'); return `${h ? h + ':' : ''}${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
BM.clock = clock;
BM.timer = (el, { mod, id, secs, label = 'Temps restant', warn = [300, 60], onEnd = null, onTick = null }) => {
  let st = CH.get(mod, id); if (!isObj(st) || st.dur !== secs) st = { dur: secs, left: secs, end: 0, over: 0 };
  const left = () => st.end ? Math.max(0, (st.end - Date.now()) / 1000) : st.left, keep = () => CH.set(mod, id, st);
  let prev = left();
  el.classList.add('bx-timer');
  el.innerHTML = `<div><small>${esc(label)}</small><b class="u-num" role="timer"></b></div><div class="bx-tact"><button type="button" class="btn go" data-go></button><button type="button" class="btn ghost" data-zero>${U.icon('reset')}Remettre à zéro</button></div><p role="status"></p>`;
  const $ = s => U.$(s, el), say = s => { $('p').textContent = s; };
  const spoken = s => s >= 60 ? U.plural(Math.round(s / 60), 'minute') : U.plural(Math.round(s), 'seconde');
  const paint = () => {
    const s = left(), run = !!st.end; $('b').textContent = clock(s); el.classList.toggle('low', s > 0 && s <= Math.max(0, ...warn)); el.classList.toggle('over', s <= 0);
    const b = $('[data-go]'), k = s <= 0 ? '' : run ? 'pause' : 'play'; b.hidden = !k; if (b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = run ? 'Mettre en pause' : `${U.icon('play')}${st.left < secs ? 'Reprendre' : 'Démarrer'}`; }
  };
  const tick = () => {
    if (!st.end) return; const s = left();
    const w = warn.find(x => prev > x && s <= x && s > 0); if (w) { say(`Il reste ${spoken(w)}.`); U.sfx.obj(); }
    prev = s; if (s <= 0) { st.end = 0; st.left = 0; st.over = 1; keep(); say('Temps écoulé.'); U.sfx.up(); if (onEnd) onEnd(); }
    paint(); if (onTick) onTick(s);
  };
  const api = {
    left, running: () => !!st.end,
    start() { if (st.end || left() <= 0) return; st.end = Date.now() + st.left * 1000; prev = st.left; keep(); say(''); paint(); $('[data-go]').focus({ preventScroll: true }); },
    pause() { if (!st.end) return; st.left = left(); st.end = 0; keep(); say('En pause.'); paint(); },
    reset() { st = { dur: secs, left: secs, end: 0, over: 0 }; prev = secs; CH.set(mod, id, null); say(''); paint(); },
  };
  $('[data-go]').addEventListener('click', () => st.end ? api.pause() : api.start());
  $('[data-zero]').addEventListener('click', async () => { if (left() < secs && left() > 0 && !(await U.dialog({ title: 'Remettre le chronomètre à zéro ?', body: 'Le temps déjà passé sera oublié.', ok: 'Remettre à zéro' }))) return; api.reset(); });
  paint(); if (st.over) say('Temps écoulé.'); U.every(250, tick);
  return api;
};

// ------------------------------------------------------------ impression : une copie propre de la page, ou d'un seul élément
let target = null;
const unpaper = () => { const p = document.getElementById('bx-paper'); if (p) p.remove(); document.body.classList.remove('bx-printing'); target = null; };
function paper() {
  const src = target || U.$('#u-main > .bxm'); if (!src) return; const t = target; unpaper(); target = t;
  const box = document.createElement('div'); box.id = 'bx-paper'; const pg = src.closest('.bxm');
  box.className = ['bxm', ...(pg ? pg.classList : [])].filter(x => x === 'bxm' || x.startsWith('bx-')).join(' '); // les styles .bx-<module> valent aussi pour un seul élément
  const c = src.cloneNode(true); c.classList.remove('u-page'); box.appendChild(c);
  const area = U.$$('textarea', src);
  U.$$('textarea', c).forEach((x, i) => { const d = document.createElement('div'); d.className = 'bx-written'; d.textContent = area[i].value; x.replaceWith(d); });
  U.$$('details:not(.bx-ans)', c).forEach(d => { d.open = true; });
  U.$$('.u-crumb,.bx-tabs,.bx-panel,.bx-act,.bx-tact,.bx-saved,button,[data-bx-noprint]', c).forEach(x => x.remove());
  U.$$('[id],[name]', c).forEach(x => { x.removeAttribute('id'); x.removeAttribute('name'); }); c.removeAttribute('id'); // sinon les boutons radio de la copie décocheraient ceux de la page
  document.body.appendChild(box); document.body.classList.add('bx-printing');
}
G.addEventListener('beforeprint', paper);
G.addEventListener('afterprint', unpaper);
BM.print = el => { target = el || null; G.print(); };
BM.printBtn = (label = 'Imprimer', sel = '') => `<button type="button" class="btn ghost" data-bx-print="${esc(sel)}">${label}</button>`;
})(window);
