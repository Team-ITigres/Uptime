/* Uptime · BTS SIO SISR — Protéger les données personnelles. Interfaces simulées montées dans le navigateur simulé :
   « Aurora Vie privée » (registre, recensement, formulaires, durées, risques, demandes, violations, charte, supports),
   « Fichiers » (serveur et ordinateurs portables) et le téléservice de notification (cinq étapes).
   Socle repris de la console du cours Conformité. Toute modification passe par RGPD.act ; l'état L est partagé. */
(function (G) {
'use strict';
const X = G.RGPD, U = X.util, esc = U.esc;
const APP = 'vieprivee.aurora.local', FS = 'fichiers.aurora.local', TEL = 'notifications.simulation';

// ===================================================================== icônes et composants communs
const ICON = {
  home: 'M3 11l9-8 9 8v10H5V11', log: 'M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5', talk: 'M4 5h16v11H9l-5 4z M8 9h8 M8 12h5', find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M21 21l-5-5', book: 'M6 3h12v18H6z M9 7h6 M9 11h6 M9 15h4',
  form: 'M4 4h16v16H4z M8 9h8 M8 13h5 M15 16l1.5 1.5L20 14', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 3', risk: 'M12 3 2 20h20z M12 10v4 M12 17h.01', person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-5 4-7 8-7s8 2 8 7',
  breach: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z M9.5 9.5l5 5 M14.5 9.5l-5 5', charte: 'M14 3H6v18h12V7z M14 3v4h4 M9 13l2 2 4-4', mega: 'M4 10v4l3 .5L9 20h2l-1-5 9 4V5L8 9.5z', pen: 'M4 20l4-1L20 7l-3-3L5 16z', check: 'M5 12l5 5 9-10', warn: 'M12 3 2 20h20z M12 10v4 M12 17h.01', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 11v6 M12 7.5h.01',
  folder: 'M3 6h7l2 2h9v11H3z', file: 'M14 3H6v18h12V7z M14 3v4h4', laptop: 'M5 5h14v10H5z M2 19h20', lock: 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3', table: 'M4 4h16v16H4z M4 9h16 M4 14h16 M10 9v11', trash: 'M5 7h14 M9 7V4h6v3 M7 7l1 13h8l1-13', flow: 'M4 6h5v5H4z M15 13h5v5h-5z M9 8.5h5a2 2 0 0 1 2 2V13', users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6 M16 5a3 3 0 0 1 0 6 M18 14c2.5.6 3.8 2.6 3.8 5',
};
const ico = (n, s = 16) => `<svg class="vp-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[n] || ICON.info}"/></svg>`;
const opt = (v, l, s) => `<option value="${esc(v)}"${s ? ' selected' : ''}>${esc(l)}</option>`;
let uid = 0;
const sel = (name, label, list, cur, help = '') => { const id = 'vp-i' + (++uid); return `<label class="vp-f" for="${id}"><span>${label}</span>${help ? `<small class="vp-help">${help}</small>` : ''}<select id="${id}" name="${name}">${list.map(x => opt(x[0], x[1], String(x[0]) === String(cur == null ? '' : cur))).join('')}</select></label>`; };
const inp = (name, label, val, help = '', extra = '') => { const id = 'vp-i' + (++uid); return `<label class="vp-f" for="${id}"><span>${label}</span>${help ? `<small class="vp-help">${help}</small>` : ''}<input id="${id}" name="${name}" type="text" autocomplete="off" value="${esc(val)}" ${extra}></label>`; };
const ta = (name, label, val, rows = 2, help = '', extra = '') => { const id = 'vp-i' + (++uid); return `<label class="vp-f vp-f-wide" for="${id}"><span>${label}</span>${help ? `<small class="vp-help">${help}</small>` : ''}<textarea id="${id}" name="${name}" rows="${rows}" ${extra}>${esc(val)}</textarea></label>`; };
const chk = (name, label, on, val, sub = '') => `<label class="vp-chk"><input type="checkbox" name="${name}" value="${esc(val)}"${on ? ' checked' : ''}><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></label>`;
const radio = (name, label, on, val, sub = '') => `<label class="vp-chk"><input type="radio" name="${name}" value="${esc(val)}"${on ? ' checked' : ''}><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></label>`;
const group = (legend, help, body, cls = '') => `<fieldset class="vp-fs ${cls}"><legend>${legend}</legend>${help ? `<small class="vp-help">${help}</small>` : ''}<div class="vp-crit">${body}</div></fieldset>`;
const btn = (label, act, cls = '', extra = '') => `<button type="button" class="vp-btn ${cls}" data-vp="${esc(act)}" ${extra}>${label}</button>`;
const link = (label, route) => `<button type="button" class="vp-link" data-vp="go:${esc(route)}">${label}</button>`;
const badge = (t, k = 'n') => `<span class="vp-badge vp-b-${k}">${esc(t)}</span>`;
const card = (title, body, tools = '', cls = '') => `<section class="vp-card ${cls}"><header class="vp-card-h"><h3>${title}</h3>${tools ? `<div class="vp-tools">${tools}</div>` : ''}</header><div class="vp-card-b">${body}</div></section>`;
const note = (html, kind = 'info') => `<div class="vp-note vp-n-${kind}" ${kind === 'err' ? 'role="alert"' : 'role="status"'}>${ico(kind === 'ok' ? 'check' : kind === 'info' ? 'info' : 'warn')}<div>${html}</div></div>`;
const table = (heads, rows, cls = '', empty = 'Rien à afficher pour l\'instant.') => `<div class="vp-tw"><table class="vp-t ${cls}"><thead><tr>${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr><td colspan="${heads.length}" class="vp-empty">${empty}</td></tr>`}</tbody></table></div>`;
const h1 = (t, p, back) => `<div class="vp-h1">${back ? link(`← ${back[1]}`, back[0]) : ''}<h2>${t}</h2>${p ? `<p>${p}</p>` : ''}</div>`;
const stF = s => badge(s, { Validée: 'ok', 'À corriger': 'bad', Brouillon: 'warn' }[s] || 'n');
const many = (n, s, p) => `${n} ${n > 1 ? (p || s + 's') : s}`;
const formOf = scope => { const o = {}; scope.querySelectorAll('[name]').forEach(f => { if (f.type === 'checkbox') { if (!(f.name in o)) o[f.name] = []; if (f.checked) o[f.name].push(f.value); } else if (f.type === 'radio') { if (f.checked) o[f.name] = f.value; else if (!(f.name in o)) o[f.name] = ''; } else o[f.name] = f.value.trim(); }); return o; };

/* Cadre commun d'une console : rendu, message, boîte de confirmation, clavier, synchronisation avec les autres fenêtres.
   key : clé de route propre à la console dans L.ui ; draw(route) → HTML ; H : actions ; CH : changements immédiats. */
function shell(el, ctx, key, host, first, make) {
  const L = ctx.L, root = document.createElement('div'); root.className = 'vp-root vp-c-' + key; el.appendChild(root);
  const S = { L, root, ctx, local: {}, msg: null, modal: null, dirty: false, dead: false };
  const route = () => L.ui[key] || first;
  const mark = () => { L.ui.route = key + ':' + route(); };
  let sig = '';
  const sign = () => L.ev.length + '|' + L.now + '|' + route();
  S.render = () => { if (S.dead) return; const main = root.querySelector('.vp-main'), top = main ? main.scrollTop : 0; uid = 0; root.innerHTML = def.draw(route()) + (S.modal ? modal(S.modal) : ''); S.dirty = false; sig = sign(); const m2 = root.querySelector('.vp-main'); if (m2) m2.scrollTop = S.top ? 0 : top; S.top = false; };
  S.route = route;
  S.go = r => { S.msg = null; L.ui[key] = r; mark(); S.top = true; ctx.setUrl(host + '/' + r); S.render(); ctx.changed(); };
  S.tell = (html, kind = 'ok') => { S.msg = { html, kind }; };
  S.note = () => S.msg ? `<div class="vp-msg">${note(S.msg.html, S.msg.kind)}</div>` : '';
  S.act = (op, a, ok) => { const r = X.act(L, op, a); if (r === true) { if (ok) S.tell(ok, 'ok'); else S.msg = null; } else S.tell(r, 'err'); mark(); ctx.changed(); return r === true; };
  S.form = () => formOf(root);
  S.ask = (title, body, ok, fn) => { S.modal = { title, body, ok, fn }; S.render(); const d = root.querySelector('.vp-modal'); if (d) d.focus(); };
  S.see = () => { const m = root.querySelector('.vp-msg'); if (m && m.scrollIntoView) m.scrollIntoView({ block: 'nearest' }); };
  const modal = m => `<div class="vp-modal-bg" data-vp="modal-close"><div class="vp-modal" role="dialog" aria-modal="true" aria-label="${esc(m.title)}" tabindex="-1"><h3>${m.title}</h3><div class="vp-modal-b">${m.body}</div><div class="vp-actions">${btn('Annuler', 'modal-close', 'vp-ghost')}${btn(m.ok, 'modal-ok', 'vp-primary')}</div></div></div>`;
  const def = make(S);
  const H = Object.assign({ go: S.go, 'modal-close': () => { S.modal = null; S.render(); }, 'modal-ok': () => { const f = S.modal && S.modal.fn; S.modal = null; if (f) f(); S.render(); } }, def.H);
  root.addEventListener('click', e => { const b = e.target.closest('[data-vp]'); if (!b || b.disabled) return; if (b.classList.contains('vp-modal-bg') && e.target !== b) return; const [k, ...r] = b.getAttribute('data-vp').split(':'); if (H[k]) { e.preventDefault(); H[k](...r); if (S.msg) S.see(); } });
  root.addEventListener('change', e => { S.dirty = true; const t = e.target.closest('[data-vpc]'); if (!t) return; const [k, ...r] = t.getAttribute('data-vpc').split(':'); if (def.CH && def.CH[k]) def.CH[k](t, ...r); });
  root.addEventListener('input', () => { S.dirty = true; });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && S.modal) { e.stopPropagation(); S.modal = null; S.render(); } });
  const sync = setInterval(() => { if (S.dead || !root.isConnected || S.dirty || S.modal) return; if (sign() !== sig) S.render(); }, 1200);
  L.ui[key] = route(); mark(); S.render();
  return { go: r => { const [k, ...x] = String(r || '').split(':'); if (k !== key) return S.render(); S.msg = null; L.ui[key] = x.join(':') || first; S.top = true; S.render(); }, destroy() { S.dead = true; clearInterval(sync); root.remove(); } };
}

// ===================================================================== lexique de l'outil
X.LEX = [
  ['Donnée personnelle', 'Toute information qui permet de reconnaître une personne, directement (un nom) ou en croisant des indices (un numéro de badge).', 'RGPD, art. 4.1'],
  ['Traitement', 'Toute opération sur ces données : collecter, consulter, envoyer, effacer. On le décrit par son but.', 'RGPD, art. 4.2'],
  ['Donnée sensible', 'Santé, religion, opinions politiques, syndicat, origine, vie sexuelle, biométrie, génétique. Interdit par principe, avec des exceptions.', 'RGPD, art. 9'],
  ['Personne concernée', 'La personne dont parlent les données. C\'est elle que la loi protège.', 'RGPD, art. 4.1'],
  ['Responsable de traitement', 'L\'organisme qui décide pourquoi et comment. Ici, Aurora Sport.', 'RGPD, art. 4.7'],
  ['Sous-traitant', 'L\'organisme qui traite des données pour le compte d\'un autre, sur ses instructions et avec un contrat.', 'RGPD, art. 4.8 et 28'],
  ['Destinataire', 'Toute personne ou tout service qui reçoit les données.', 'RGPD, art. 4.9'],
  ['DPO', 'Délégué à la protection des données. Il conseille, contrôle, et sert de contact à la CNIL et aux personnes.', 'RGPD, art. 37 à 39'],
  ['CNIL', 'Commission nationale de l\'informatique et des libertés. Elle informe, conseille, contrôle et sanctionne.', 'Loi du 6 janvier 1978'],
  ['Finalité', 'Le but précis du traitement, fixé avant de collecter.', 'RGPD, art. 5.1.b'],
  ['Minimisation', 'Ne demander que ce qui est nécessaire au but.', 'RGPD, art. 5.1.c'],
  ['Base légale', 'La raison, parmi six, qui donne le droit de traiter.', 'RGPD, art. 6'],
  ['Consentement', 'Un accord libre, précis, éclairé, donné par un geste clair, et facile à retirer.', 'RGPD, art. 4.11 et 7'],
  ['Registre', 'La liste des traitements d\'un organisme, avec leur description.', 'RGPD, art. 30'],
  ['Base active', 'Là où les données servent tous les jours.', 'CNIL, durées de conservation'],
  ['Archive intermédiaire', 'Là où l\'on garde à part, sous accès restreint, ce qu\'une loi ou un litige oblige à conserver.', 'CNIL, durées de conservation'],
  ['Purge', 'La suppression régulière de ce qui a dépassé sa durée.', 'RGPD, art. 5.1.e'],
  ['Pseudonymiser', 'Remplacer le nom par un code. On peut encore revenir à la personne : la donnée reste personnelle.', 'RGPD, art. 4.5'],
  ['Anonymiser', 'Rendre tout retour à la personne impossible. La donnée n\'est plus personnelle.', 'CNIL, anonymisation'],
  ['Violation de données', 'Un incident de sécurité, volontaire ou non, qui fait perdre le secret, l\'exactitude ou l\'accès à des données personnelles.', 'RGPD, art. 4.12'],
  ['Notifier', 'Prévenir officiellement la CNIL, par son téléservice.', 'RGPD, art. 33'],
  ['Analyse d\'impact (AIPD)', 'Étude approfondie, exigée avant un traitement à risque élevé.', 'RGPD, art. 35'],
  ['Charte informatique', 'Les règles d\'usage du matériel et des données dans l\'organisme.', 'Guide de sécurité de la CNIL'],
  ['CSE', 'Comité social et économique : les représentants élus des salariés.', 'Code du travail'],
];

// ===================================================================== lettres types produites par l'outil
const PART = {
  fait: { d1: 'Nous avons recherché vos données dans nos outils.', d2: 'Votre adresse ne recevra plus aucune publicité. Nous la gardons seulement sur une liste d\'opposition, pour être sûrs de ne plus vous écrire.', d3: 'Votre compte et vos préférences sont supprimés.', d4: 'Nous avons bien reçu votre message.', d5: 'Votre nom est corrigé dans votre dossier. Notre prestataire de paie a été prévenu : vos prochains bulletins seront justes.' },
  copie: { '*': 'Vous trouverez en pièce jointe la copie de vos données, dans un format lisible.' },
  info: { '*': 'Pour chaque donnée, la note jointe précise le but, la durée de conservation et les services qui y accèdent.' },
  motif: { d3: 'Nous ne pouvons pas effacer vos factures : le code de commerce nous oblige à les conserver dix ans (RGPD, art. 17.3.b). Elles sont placées dans une archive à accès restreint.', d4: 'Nous ne pouvons pas vous communiquer des données qui concernent une autre personne.', '*': 'Une partie de votre demande ne peut pas être satisfaite.' },
  recours: { '*': 'Si cette réponse ne vous convient pas, vous pouvez adresser une réclamation à la CNIL ou saisir un juge.' },
  delai: { d4: 'Seule Rose Aubert peut demander ses données, ou une personne qu\'elle a mandatée par écrit. Merci d\'indiquer un numéro de client et, le cas échéant, le mandat. Nous répondrons dans le mois qui suit.', '*': 'Il nous manque un élément pour vous répondre.' },
  pub: { '*': 'Et profitez de 10 % sur la nouvelle collection !' },
};
X.letter = r => { const R = X.REQS[r.k]; if (!r.reply.length) return []; return [R.from.includes('@') ? 'Bonjour,' : `Bonjour ${R.from},`].concat(X.REPLY.filter(([k]) => r.reply.includes(k)).map(([k]) => (PART[k] || {})[r.k] || (PART[k] || {})['*'] || ''), ['Nora Belkacem, déléguée à la protection des données, dpo@aurora-sport.fr']); };
X.alertText = (parts) => { const P = { nature: 'La tablette des encadrants a été volée le 3 février. Elle contenait la fiche de votre enfant : nom, date de naissance, votre téléphone et les informations de santé que vous nous aviez signalées.', conseq: 'Quelqu\'un pourrait lire ces informations, ou vous appeler en se faisant passer pour le club.', mesures: 'Nous avons porté plainte, changé les accès et chiffré nos appareils. De votre côté, méfiez-vous d\'un appel qui citerait ces détails.', contact: 'Pour toute question : Nora Belkacem, dpo@aurora-sport.fr.', liste: 'Ci-joint la liste des 86 enfants concernés.' }; return X.INFORM.filter(([k]) => parts.includes(k)).map(([k]) => P[k]); };


// ===================================================================== 1. Aurora Vie privée
const NAV = [
  ['', [['home', 'Tableau de bord', 'home']]],
  ['Recenser', [['itw', 'Entretiens', 'talk'], ['pistes', 'Pistes à traiter', 'find'], ['reg', 'Registre des traitements', 'book'], ['flow', 'Parcours des données', 'flow']]],
  ['Respecter les règles', [['form', 'Formulaires de collecte', 'form'], ['purge', 'Durées et purge', 'clock'], ['st', 'Sous-traitants', 'users'], ['risk', 'Risques et mesures', 'risk'], ['aipd', 'Analyse d\'impact ?', 'find']]],
  ['Répondre', [['req', 'Demandes des personnes', 'person'], ['br', 'Violations de données', 'breach']]],
  ['Sensibiliser', [['charte', 'Charte informatique', 'charte'], ['sup', 'Supports et campagnes', 'mega']]],
  ['Mon travail', [['audit', 'Contrôle blanc', 'check'], ['trace', 'Trace pour le portfolio', 'pen'], ['lex', 'Lexique', 'book'], ['log', 'Journal d\'activité', 'log']]],
];
const ALWAYS = ['home', 'trace', 'log', 'lex'];
// aide affichée en haut de chaque module (repliable) : la marche à suivre, en français simple
const AIDE = {
  itw: ['Choisis un service, puis pose les questions une par une, ou toutes d\'un coup.', 'Lis la réponse en entier : une phrase anodine cache souvent un fichier.', 'Chaque étiquette « Piste » s\'ajoute au module Pistes à traiter.'],
  pistes: ['Demande-toi : peut-on reconnaître quelqu\'un avec ces lignes ? Si non, choisis « Hors registre ».', 'Si oui, cherche une fiche qui a <b>le même but</b>. Elle existe ? Choisis-la dans la liste, puis « Rattacher ».', 'Aucune fiche ne convient ? « Créer une fiche ».'],
  reg: ['Ouvre une fiche et lis d\'abord « Ce que dit le service », à droite.', 'Remplis les quatre blocs, de haut en bas.', '« Enregistrer et demander la relecture » : Nora te dit quoi reprendre. Tu peux recommencer autant de fois que tu veux.'],
  flow: ['Suis la donnée, de son arrivée à son départ.', 'À chaque étape, lis ce qu\'on a observé sur place, puis choisis le risque réellement présent.', 'Les deux autres sont possibles ailleurs, mais pas ici.'],
  form: ['Pour chaque champ, demande-toi : que se passe-t-il si on ne l\'a pas ? Rien ? Alors retire-le.', 'Règle la case d\'accord, puis l\'information affichée.', 'Regarde l\'aperçu, puis « Mettre en ligne ».'],
  purge: ['Choisis une durée et une action, puis « Enregistrer la règle ».', '« Simuler » montre l\'effet, ligne par ligne, sans rien toucher.', 'Vérifie les lignes signalées, puis « Exécuter la purge ».'],
  risk: ['Lis le constat, puis note la gravité et la vraisemblance des trois événements.', 'Choisis les mesures du plan : la case « après » se déplace dans la grille.', 'Applique ensuite les mesures pour de vrai dans la fenêtre Fichiers.'],
  st: ['Lis le contrat article par article.', 'Coche chaque clause que tu y trouves, et seulement celles-là.', 'S\'il en manque, demande un avenant : une modification signée du contrat.'],
  aipd: ['Pour chaque critère, demande-toi s\'il est vrai pour ce traitement.', 'Un seul critère : en général, pas d\'analyse. Deux ou plus : l\'analyse est en principe requise avant de commencer.'],
  req: ['Lis le message et trouve le droit exercé.', 'Vérifie l\'identité, sans demander plus que nécessaire.', 'Agis, compose la réponse, relis la lettre, envoie.'],
  br: ['Note d\'abord l\'heure à laquelle Aurora a su.', 'Décris les faits, puis évalue le risque <b>pour les personnes</b>, pas pour l\'entreprise.', 'Selon le risque : registre seul, CNIL, ou CNIL et personnes.'],
  charte: ['Coche les règles utiles et justes, laisse les autres.', 'Enregistre, puis franchis les trois étapes dans l\'ordre.'],
  sup: ['Choisis le public avant tout le reste.', 'Trois gestes au plus, ceux qui le concernent.', 'Diffuse, lis la mesure, améliore.'],
  audit: ['Lance le contrôle : l\'outil regarde l\'état réel du dossier, comme le ferait un contrôleur.', 'Un point rouge ? Suis le lien, corrige, relance.'],
};
X.mountApp = (el, ctx) => shell(el, ctx, 'vp', APP, 'home', S => {
const { L } = S;
const seen = m => !L.mods || ALWAYS.includes(m) || L.mods.includes(m);
const counts = () => ({ pistes: Object.values(L.pistes).filter(p => !p.done).length, reg: L.fiches.filter(f => f.status !== 'Validée').length, req: L.reqs.filter(r => r.sent == null).length, br: L.breaches.filter(b => !b.closed).length });
function frame(route, body) {
  const base = route.split('/')[0], c = counts(); const item = NAV.flatMap(g => g[1]).find(x => x[0] === base) || ['', 'Accueil'];
  return `<div class="vp-app"><header class="vp-hdr"><div class="vp-brand"><svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><rect x="3" y="5" width="26" height="22" rx="6" class="vp-brand-s"/><path d="M11 12h10 M11 16h10 M11 20h6" class="vp-brand-c"/></svg><b>Aurora Vie privée</b></div><span class="vp-org">${ico('users', 14)}<span>Aurora Sport</span></span><span class="vp-hdr-sp"></span><span class="vp-acct" title="Compte de l'alternant, rôle Contributeur"><span class="vp-user" aria-hidden="true">AL</span><span class="vp-acct-t"><b>Alternant SIO</b><small>Contributeur</small></span></span></header>
  <aside class="vp-side" aria-label="Navigation">${NAV.map(([g, items]) => { const it = items.filter(x => seen(x[0])); return it.length ? `<div class="vp-nav-g">${g ? `<span class="vp-nav-t">${g}</span>` : ''}${it.map(([r, l, i]) => `<button type="button" class="vp-nav${base === r ? ' on' : ''}" data-vp="go:${r}" ${base === r ? 'aria-current="page"' : ''}>${ico(i)}<span>${l}</span>${c[r] ? `<em aria-label="${c[r]} à traiter">${c[r]}</em>` : ''}</button>`).join('')}</div>` : ''; }).join('')}<p class="vp-side-f">DPO : Nora Belkacem<br>dpo@aurora-sport.fr</p></aside>
  <div class="vp-body"><div class="vp-pghead"><nav class="vp-crumb" aria-label="Fil d'Ariane"><span>Aurora Vie privée</span><span aria-hidden="true">›</span><b aria-current="page">${item[1]}</b></nav><span class="vp-clock">${ico('clock', 14)} ${U.fmt(L.now)}</span></div><main class="vp-main" tabindex="-1">${S.note()}${AIDE[base] ? `<details class="vp-aide" ${S.local.aide ? 'open' : ''}><summary>${ico('info')} Comment faire ici ?</summary><ol>${AIDE[base].map(x => `<li>${x}</li>`).join('')}</ol></details>` : ''}${body}</main></div></div>`;
}

// ------------------------------------------------------------------ tableau de bord
// délais légaux en cours : un mois par demande, 72 heures par violation à notifier
const dues = () => L.reqs.filter(r => r.sent == null).map(r => [r.id, X.REQS[r.k].from, r.t, X.dueOf(r)]).concat(L.breaches.filter(b => b.aware != null && !b.cnil && b.risk !== 'aucun').map(b => [b.id, 'notification à la CNIL', b.aware, b.aware + 4320])).sort((a, b) => a[3] - b[3]);
function vHome() {
  const c = counts(), v = L.fiches.filter(f => f.status === 'Validée').length;
  const kpi = (l, n, s, k, r) => `<button type="button" class="vp-kpi vp-k-${k}" data-vp="go:${r}"><span class="vp-kpi-l">${l}</span><strong>${n}</strong><small>${s}</small></button>`;
  const todo = [];
  L.fiches.filter(f => f.status !== 'Validée').forEach(f => todo.push(['warn', `Fiche « ${esc(f.name)} » : ${f.status.toLowerCase()}`, 'reg/' + f.id, 'reg']));
  if (c.pistes) todo.push(['warn', `${many(c.pistes, 'piste')} de recensement à traiter`, 'pistes', 'pistes']);
  L.reqs.filter(r => r.sent == null).forEach(r => todo.push(['warn', `Demande ${r.id} de ${esc(X.REQS[r.k].from)} : réponse avant le ${U.fmtD(X.dueOf(r))}`, 'req/' + r.id, 'req']));
  L.breaches.filter(b => !b.closed).forEach(b => todo.push(['bad', `Violation ${b.id} : ${esc(b.t.toLowerCase())}`, 'br/' + b.id, 'br']));
  const T = todo.filter(x => seen(x[3]));
  return h1('Bonjour', 'L\'outil de Nora, déléguée à la protection des données, pour savoir quelles données Aurora utilise, pourquoi, et si elles sont protégées. Tu peux tout essayer : une mission se réinitialise quand tu veux.')
  + `<div class="vp-kpis">${seen('reg') ? kpi('Fiches au registre', L.fiches.length, `${v} validée${v > 1 ? 's' : ''}`, c.reg ? 'warn' : 'ok', 'reg') : ''}${seen('pistes') ? kpi('Pistes à traiter', c.pistes, 'issues des entretiens', c.pistes ? 'warn' : 'ok', 'pistes') : ''}${seen('req') ? kpi('Demandes en cours', c.req, 'réponse sous un mois', c.req ? 'warn' : 'ok', 'req') : ''}${seen('br') ? kpi('Violations ouvertes', c.br, '72 heures pour notifier', c.br ? 'bad' : 'ok', 'br') : ''}</div>`
  + (seen('reg') ? card('État du registre', `<div class="vp-ech">${[['Validée', 'Fiches validées par la DPO', 'ok'], ['À corriger', 'Fiches relues, à reprendre', 'bad'], ['Brouillon', 'Brouillons, pas encore relus', 'warn']].map(([s, l, k]) => { const n = L.fiches.filter(f => f.status === s).length; return `<div class="vp-bar"><span>${l}</span><i class="vp-bar-t"><i class="vp-bt-${k}" style="width:${n / L.fiches.length * 100}%"></i></i><b>${n} / ${L.fiches.length}</b></div>`; }).join('')}</div>`, link('Ouvrir le registre', 'reg')) : '')
  + (seen('req') || seen('br') ? card('Échéances', `<div class="vp-ech">${dues().map(([k, l, a, z]) => { const p = Math.max(2, Math.min(100, (L.now - a) / (z - a) * 100)), left = z - L.now; return `<div class="vp-bar"><span><b>${k}</b> ${esc(l)}</span><i class="vp-bar-t"><i class="vp-bt-${left < 0 ? 'bad' : p > 70 ? 'warn' : 'ok'}" style="width:${p}%"></i></i><b>${left < 0 ? 'dépassé' : U.dur(left)}</b></div>`; }).join('') || '<p class="vp-help">Aucun délai en cours.</p>'}${L.breaches.filter(b => b.aware == null && !b.closed).map(b => `<div class="vp-bar"><span><b>${b.id}</b> 72 heures à compter</span><i></i>${link('Noter l\'heure', 'br/' + b.id)}</div>`).join('')}</div>`) : '')
  + card('À faire', T.length ? `<ul class="vp-alerts">${T.map(([k, t, r]) => `<li class="vp-al-${k}"><span>${t}</span>${link('Ouvrir', r)}</li>`).join('')}</ul>` : note('Rien d\'urgent dans les modules ouverts pour cette mission.', 'ok'));
}

// ------------------------------------------------------------------ entretiens
function vItw(id) {
  if (!id) return h1('Entretiens avec les services', 'Personne ne connaît tous les fichiers d\'une organisation. On va donc voir chaque service et on pose les mêmes questions. Chaque réponse peut révéler une piste.')
    + `<div class="vp-cards">${X.ITW.map(i => { const n = Object.keys(L.itw[i.id] || {}).length; return `<button type="button" class="vp-pcard" data-vp="go:itw/${i.id}"><span class="vp-av" aria-hidden="true">${esc(i.who.split(' ').map(w => w[0]).join(''))}</span><span><b>${esc(i.who)}</b><small>${esc(i.role)}</small></span>${badge(`${n} / ${X.QUESTIONS.length}`, n === X.QUESTIONS.length ? 'ok' : n ? 'warn' : 'n')}</button>`; }).join('')}</div>`;
  const i = X.ITW.find(x => x.id === id); if (!i) return note('Entretien introuvable.', 'err'); const d = L.itw[id] || {};
  return h1(esc(i.who), esc(i.role), ['itw', 'Tous les entretiens'])
    + card('Tes questions', `<div class="vp-qs">${X.QUESTIONS.map(([q, l]) => btn(l, `ask:${id}:${q}`, d[q] ? 'vp-done' : '', d[q] ? 'disabled' : '')).join('')}</div>`, btn('Poser toutes les questions', 'askall:' + id, 'vp-small', Object.keys(d).length === X.QUESTIONS.length ? 'disabled' : ''))
    + card('Notes d\'entretien', X.QUESTIONS.some(([q]) => d[q]) ? `<div class="vp-chat">${X.QUESTIONS.filter(([q]) => d[q]).map(([q, l]) => `<p class="vp-q">${l}</p><div class="vp-a"><p>${esc(i.a[q][0])}</p>${i.a[q][1].map(p => `<button type="button" class="vp-tag" data-vp="go:pistes">${ico('find', 13)} Piste : ${esc(X.PISTES[p].t)}</button>`).join('')}</div>`).join('')}</div>` : note('Pose une première question.'));
}

// ------------------------------------------------------------------ pistes
function vPistes() {
  const P = Object.entries(L.pistes);
  const row = ([id, p]) => { const d = X.PISTES[id]; const f = p.k && L.fiches.find(x => x.id === p.k);
    return `<article class="vp-piste ${p.done ? 'done' : ''}"><div><b>${esc(d.t)}</b><small>${esc(d.src)}</small>${p.done ? `<p class="vp-help">${d.w}</p>` : ''}</div>${p.done ? badge(p.done === 'fiche' ? `Fiche ${f ? f.id : ''} créée` : p.done === 'link' ? `Rattachée à ${f ? f.id : ''}` : 'Hors registre', p.done === 'hors' ? 'n' : 'ok') : `<div class="vp-piste-a">${btn('Créer une fiche', 'p-fiche:' + id, 'vp-small vp-primary')}<span class="vp-inl"><select name="lk-${id}" aria-label="Fiche existante pour ${esc(d.t)}">${opt('', '— Fiche existante —', true)}${L.fiches.map(f => opt(f.id, f.id + ' · ' + f.name)).join('')}</select>${btn('Rattacher', 'p-link:' + id, 'vp-small')}</span>${btn('Hors registre', 'p-hors:' + id, 'vp-small')}</div>`}</article>`; };
  const open = P.filter(x => !x[1].done), done = P.filter(x => x[1].done);
  return h1('Pistes à traiter', 'Pour chaque piste, une seule question : <b>est-ce un nouveau but, un but déjà décrit, ou rien de personnel ?</b> Un traitement se définit par son but, pas par son fichier.')
    + card(`À traiter (${open.length})`, open.length ? open.map(row).join('') : note(P.length ? 'Toutes les pistes connues sont traitées. As-tu interrogé tous les services ?' : 'Aucune piste. Commence par les entretiens.', P.length ? 'ok' : 'info'))
    + (done.length ? card(`Traitées (${done.length})`, done.map(row).join('')) : '');
}

// ------------------------------------------------------------------ registre
// version complète, telle qu'on la présenterait à un contrôleur : une fiche par traitement, sept rubriques de l'article 30.1
function vPrint() {
  const li = (list, a) => a.length ? a.map(k => X.lbl(list, k)).join(' ; ') : 'Aucune';
  return h1('Registre, version à présenter', `Aurora Sport, responsable de traitement. Déléguée à la protection des données : Nora Belkacem, dpo@aurora-sport.fr. Édité le ${U.fmtD(L.now)}.`, ['reg', 'Registre'])
    + card('Export pour un tableur', `<p class="vp-help">Format CSV : une ligne par fiche, des points-virgules entre les colonnes. Le registre décrit des catégories, jamais les données elles-mêmes.</p><textarea class="vp-csv" rows="5" readonly aria-label="Registre au format CSV">${esc(csv())}</textarea>`)
    + L.fiches.map(f => card(`${f.id} · ${esc(f.name)}`, `<dl class="vp-dl"><dt>Finalité</dt><dd>${esc(f.fin || 'Non renseignée')}</dd><dt>Base légale</dt><dd>${f.base ? X.lbl(X.BASES, f.base) : 'Non renseignée'}</dd><dt>Personnes</dt><dd>${li(X.PERS, f.pers)}</dd><dt>Données</dt><dd>${li(X.DATA, f.data)}</dd><dt>Données sensibles</dt><dd>${li(X.SENS, f.sens)}</dd><dt>Destinataires</dt><dd>${li(X.DEST, f.dest)}</dd><dt>Sous-traitant</dt><dd>${X.lbl(X.ST, f.st)}</dd><dt>Transferts</dt><dd>${f.transfer ? X.lbl(X.TRANSFER, f.transfer) : 'Non renseigné'}</dd><dt>Effacement</dt><dd>${f.n === '' ? 'Non renseigné' : `${U.months(f.n)} ${f.from ? X.lbl(X.FROM, f.from) : ''}${f.arch ? `, puis archive jusqu'à ${U.months(f.arch)}` : ''}`}</dd><dt>Sécurité</dt><dd>${li(X.MEASURES, f.mes)}</dd></dl>`, stF(f.status))).join('');
}
// parcours d'une donnée : schéma en quatre étapes, un risque réel à repérer à chacune
function flowSvg(f) {
  const st = X.STAGES.map(([s, l], i) => { const F = X.FLOWS[f.k][s][1].find(o => f.flow && o[0] === f.flow[s]); const k = !F ? 'n' : F[2] ? 'ok' : 'ko'; const x = 20 + i * 185; return `${i ? `<path class="vp-fl-a" d="M${x - 50} 45h38m-8-6 8 6-8 6"/>` : ''}<g class="vp-fl-${k}"><rect x="${x}" y="15" width="130" height="60" rx="12"/><text x="${x + 65}" y="42">${l}</text><text class="s" x="${x + 65}" y="61">${k === 'n' ? 'à examiner' : k === 'ok' ? 'risque repéré' : 'à revoir'}</text></g>`; }).join('');
  return `<svg class="vp-fl" viewBox="0 0 725 90" role="img" aria-label="Collecte, stockage, traitement, diffusion">${st}</svg>`;
}
function vFlow(id) {
  if (!id) return h1('Parcours des données', 'Un risque se cache rarement partout à la fois. On suit la donnée à la trace : collecte, stockage, traitement, diffusion.')
    + card('Traitements décrits', table(['Réf.', 'Traitement', 'Étapes examinées', ''], L.fiches.filter(f => X.FLOWS[f.k]).map(f => { const n = Object.keys(f.flow || {}).length; return `<tr><td class="vp-mono">${f.id}</td><td><b>${esc(f.name)}</b></td><td>${badge(`${n} / 4`, X.flowOk(f) ? 'ok' : n ? 'warn' : 'n')}</td><td>${link('Suivre la donnée', 'flow/' + f.id)}</td></tr>`; }), '', 'Aucun parcours décrit pour les fiches de cette mission.'));
  const f = L.fiches.find(x => x.id === id), W = f && X.FLOWS[f.k]; if (!W) return note('Aucun parcours décrit pour cette fiche.', 'err');
  return h1(`Parcours · ${esc(f.name)}`, 'À chaque étape : que voit-on, et quel est le risque réel ?', ['flow', 'Tous les parcours']) + flowSvg(f)
    + `<div class="vp-grid2">${X.STAGES.map(([s, l, i]) => { const [see, opts] = W[s], cur = f.flow && f.flow[s], o = opts.find(x => x[0] === cur); return card(`${ico(i)} ${l}`, `<p>${esc(see)}</p>${opts.map(([k, t]) => `<label class="vp-chk"><input type="radio" name="fw-${s}" value="${k}" data-vpc="fw:${f.id}:${s}" ${cur === k ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}${o ? note(esc(o[3]), o[2] ? 'ok' : 'warn') : ''}`); }).join('')}</div>`;
}
// carte des acteurs d'un traitement : qui donne, qui décide, qui aide, qui reçoit
function vActeurs(id) {
  const f = L.fiches.find(x => x.id === id) || L.fiches[0]; const wrap = (t, n) => { const o = ['']; t.split(' ').forEach(w => { if ((o[o.length - 1] + ' ' + w).length > n) o.push(w); else o[o.length - 1] = (o[o.length - 1] + ' ' + w).trim(); }); return o.slice(0, 3); };
  const box = (x, y, w, h, cls, title, lines) => `<g class="vp-ac-${cls}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/><text class="t" x="${x + 12}" y="${y + 22}">${title}</text>${lines.map((l, i) => `<text x="${x + 12}" y="${y + 42 + i * 17}">${esc(l)}</text>`).join('')}</g>`;
  const P = f.pers.map(k => X.lbl(X.PERS, k)), D = f.dest.map(k => X.lbl(X.DEST, k)), H = Math.max(200, 80 + 34 * Math.max(P.length, D.length));
  const svg = `<svg class="vp-ac" viewBox="0 0 740 ${H + 20}" role="img" aria-label="Acteurs du traitement ${esc(f.name)}">
  <path class="l" d="M200 ${H / 2}h58m-8-6 8 6-8 6M482 ${H / 2 - 40}h58m-8-6 8 6-8 6"/>${f.st ? `<path class="l d" d="M482 ${H / 2 + 45}h58m-8-6 8 6-8 6"/>` : ''}
  ${box(10, 10, 190, H, 'p', 'Personnes concernées', P.length ? P.flatMap(p => wrap(p, 24)) : ['À préciser'])}
  ${box(260, 10, 222, H, 'r', 'Responsable de traitement', ['Aurora Sport', 'décide du pourquoi', 'et du comment', '', `Service : ${f.service}`].flatMap(x => x ? wrap(x, 28) : ['']))}
  ${box(542, 10, 188, f.st ? H / 2 + 4 : H, 'd', 'Destinataires', D.length ? D.flatMap(p => wrap(p, 23)) : ['À préciser'])}
  ${f.st ? box(542, H / 2 + 24, 188, H / 2 - 14, 's', 'Sous-traitant', wrap(X.lbl(X.ST, f.st), 22).concat(['agit sur instruction'])) : ''}</svg>`;
  return h1('Qui fait quoi ?', 'Le même prestataire peut changer de rôle : ce qui compte, c\'est <b>qui décide</b> du but et des moyens.', ['reg', 'Registre'])
    + `<div class="vp-seg vp-wrap" role="group" aria-label="Traitement">${L.fiches.map(x => `<button type="button" class="${x.id === f.id ? 'on' : ''}" aria-pressed="${x.id === f.id}" data-vp="go:reg/acteurs/${x.id}">${esc(x.name)}</button>`).join('')}</div>` + card(esc(f.name), `<div class="vp-tw vp-plain">${svg}</div>${note(f.st ? `Aurora a choisi ce prestataire et reste responsable. Il lui faut un contrat conforme à l'article 28.` : 'Aucun prestataire ne traite ces données pour le compte d\'Aurora.')}`);
}
// contrôle blanc et lexique
function vAudit() {
  const A = L.audit;
  return h1('Contrôle blanc', 'La CNIL peut contrôler un organisme sur place, en ligne, sur pièces ou sur audition. Ici, Nora joue le rôle du contrôleur : l\'outil examine l\'état réel de ton dossier.')
    + `<div class="vp-actions">${btn(A ? 'Relancer le contrôle' : 'Lancer le contrôle', 'audit', 'vp-primary')}</div>`
    + (A ? card(`Résultat du ${U.fmt(A.t)}`, `<ul class="vp-alerts">${A.res.map(x => `<li class="vp-al-${x.ok ? 'ok' : 'bad'}"><span><b>${esc(x.t)}</b><br><small>${esc(x.why)}</small></span>${x.ok ? badge('Conforme', 'ok') : seen(x.r) ? link('Corriger', x.r) : badge('À corriger', 'bad')}</li>`).join('')}</ul>`, badge(`${A.res.filter(x => x.ok).length} / ${A.res.length}`, A.res.every(x => x.ok) ? 'ok' : 'warn')) : note('Aucun contrôle lancé.'));
}
const vLex = () => h1('Lexique', 'Les mots du métier, en une phrase, avec la source.') + `<div class="vp-lex">${X.LEX.slice().sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([t, d, s]) => `<div><b>${esc(t)}</b><p>${esc(d)}</p><small>${esc(s)}</small></div>`).join('')}</div>`;
const REGF = [['', 'Toutes'], ['Validée', 'Validées'], ['todo', 'À compléter'], ['sens', 'Avec données sensibles'], ['sous', 'Avec sous-traitant']];
function vReg() {
  const q = (S.local.rq || '').toLowerCase(), k = S.local.rf || '';
  const list = L.fiches.filter(f => (!q || (f.id + ' ' + f.name + ' ' + f.service).toLowerCase().includes(q)) && (!k || (k === 'todo' ? f.status !== 'Validée' : k === 'sens' ? f.sens.length : k === 'sous' ? f.st : f.status === k)));
  return h1('Registre des traitements', 'Une ligne par <b>but</b>. Le registre est prévu par l\'article 30 du RGPD ; la CNIL peut demander à le voir.')
    + `<div class="vp-filters"><label class="vp-f vp-f-search"><span>Chercher</span><input type="text" data-vpc="rq" value="${esc(S.local.rq || '')}" placeholder="Nom, service ou référence"></label><div class="vp-seg" role="group" aria-label="Filtrer">${REGF.map(([v, l]) => `<button type="button" class="${k === v ? 'on' : ''}" aria-pressed="${k === v}" data-vp="rf:${v}">${l}</button>`).join('')}</div></div>`
    + card(`Fiches (${list.length} sur ${L.fiches.length})`, table(['Réf.', 'Traitement', 'Service', 'Base légale', 'Conservation', 'État', ''], list.map(f => `<tr><td class="vp-mono">${f.id}</td><td><b>${esc(f.name)}</b>${f.sens.length ? ' ' + badge('sensible', 'bad') : ''}</td><td>${esc(f.service)}</td><td>${f.base ? X.lbl(X.BASES, f.base) : '—'}</td><td>${f.n === '' ? '—' : U.months(f.n)}</td><td>${stF(f.status)}</td><td>${link('Ouvrir', 'reg/' + f.id)}</td></tr>`)), btn('Qui fait quoi ?', 'go:reg/acteurs', 'vp-small') + btn('Version à présenter', 'go:reg/print', 'vp-small'));
}
// aide-mémoire à côté de la fiche : sens des six bases, repères de durée et leur source
const REPERES = [['Candidature non retenue', '2 ans au plus après le dernier contact', 'CNIL'], ['Images de caméras', '1 mois en principe', 'CNIL'], ['Passages de badge à l\'entrée', '3 mois', 'CNIL'], ['Prospect qui ne répond plus', '3 ans après son dernier contact', 'CNIL'], ['Double du bulletin de paie', '5 ans', 'Code du travail, L. 3243-4'], ['Journaux de connexion', '6 mois à 1 an', 'CNIL'], ['Facture', '10 ans, archive comprise', 'Code de commerce']];
const memo = () => `<details class="vp-aide"><summary>Les six bases légales en clair</summary><dl class="vp-say vp-pad">${X.BASES.map(b => `<dt>${b[1]} <span class="vp-art">${b[2]}</span></dt><dd>${esc(b[3])}</dd>`).join('')}</dl></details><details class="vp-aide"><summary>Repères de durée</summary><dl class="vp-say vp-pad">${REPERES.map(([t, d, s]) => `<dt>${t}</dt><dd>${d} <span class="vp-art">(${s})</span></dd>`).join('')}</dl></details>`;
// export du registre : un tableau à ouvrir dans un tableur, une ligne par fiche
const csv = () => { const q = v => `"${String(v).replace(/"/g, '""')}"`, li = (l, a) => a.map(k => X.lbl(l, k)).join(', '); return [['Réf.', 'Traitement', 'Service', 'Finalité', 'Base légale', 'Personnes', 'Données', 'Données sensibles', 'Destinataires', 'Sous-traitant', 'Durée', 'État']].concat(L.fiches.map(f => [f.id, f.name, f.service, f.fin, f.base ? X.lbl(X.BASES, f.base) : '', li(X.PERS, f.pers), li(X.DATA, f.data), li(X.SENS, f.sens), li(X.DEST, f.dest), X.lbl(X.ST, f.st), f.n === '' ? '' : U.months(f.n), f.status])).map(r => r.map(q).join(';')).join('\n'); };
function vFiche(id) {
  const f = L.fiches.find(x => x.id === id); if (!f) return note('Cette fiche n\'existe pas.', 'err'); const N = X.NOTES[f.k], R = f.review;
  const cg = (name, list, title, help) => group(title, help, list.map(([k, l]) => chk(name, l, f[name].includes(k), k)).join(''));
  const review = R ? (R.gaps.length ? `<div class="vp-rev"><p><b>Nora a relu : ${many(R.gaps.length, 'point')} à reprendre.</b></p><ol>${R.gaps.map(([k, m]) => `<li><b>${X.FIELD_LBL[k]}.</b> ${m}</li>`).join('')}</ol></div>` : note('<b>Fiche validée par Nora.</b> Elle décrit la réalité, et chaque choix se défend.', 'ok')) : note('Quand tu penses avoir fini, demande la relecture. Nora ne donne pas la réponse : elle pose la bonne question.');
  return h1(`${f.id} · ${esc(f.name)}`, `Service responsable : ${esc(f.service)}. Responsable de traitement : Aurora Sport.`, ['reg', 'Registre'])
  + `<div class="vp-fiche"><div class="vp-col">
  ${card('1. Pourquoi et de quel droit', `<div class="vp-form">${ta('fin', 'Finalité', f.fin, 2, 'Le but, en une phrase que la personne concernée comprendrait.')}${sel('base', 'Base légale (article 6)', [['', '— Choisir —']].concat(X.BASES.map(b => [b[0], `${b[1]} (${b[2]})`])), f.base, 'La raison qui donne le droit de faire ce traitement.')}</div>`, stF(f.status))}
  ${card('2. Qui et quoi', `<div class="vp-form">${cg('pers', X.PERS, 'Personnes concernées', 'Les gens dont parlent les données.')}${cg('data', X.DATA, 'Catégories de données', 'Seulement ce qui est réellement collecté.')}${cg('sens', X.SENS, 'Données sensibles (article 9)', 'Interdites par principe, sauf exceptions. Rien à cocher si le fichier n\'en contient pas.')}</div>`)}
  ${card('3. Qui y accède', `<div class="vp-form">${cg('dest', X.DEST, 'Destinataires', 'Ceux qui voient les données dans leur travail.')}<div class="vp-cols">${sel('st', 'Sous-traitant', X.ST, f.st, 'Un prestataire qui traite les données pour notre compte.')}${sel('transfer', 'Transfert hors de l\'Union européenne', X.TRANSFER, f.transfer, 'Où se trouvent les données, et le prestataire ?')}</div></div>`)}
  ${card('4. Combien de temps et comment protégé', `<div class="vp-form"><div class="vp-cols">${sel('n', 'Durée de conservation', X.DURS, f.n)}${sel('from', 'Point de départ', X.FROM, f.from)}${sel('arch', 'Archive', X.ARCH, f.arch)}</div>${group('Mesures de sécurité', 'Ce qui est en place ou décidé (article 32).', X.MEASURES.map(m => chk('mes', m[1], f.mes.includes(m[0]), m[0], m[3])).join(''))}</div>`)}
  <div class="vp-actions vp-sticky">${btn('Enregistrer', 'f-save:' + f.id)}${btn('Enregistrer et demander la relecture', 'f-rev:' + f.id, 'vp-primary')}</div></div>
  <aside class="vp-col vp-aside">${N ? card(`Ce que dit le service`, `<p class="vp-help">${esc(N[0])}</p><dl class="vp-say">${N[1].map(([q, a]) => `<dt>${q}</dt><dd>${esc(a)}</dd>`).join('')}</dl>`) : ''}${card('Relecture de la DPO', review)}${memo()}</aside></div>`;
}

// ------------------------------------------------------------------ formulaires
const prev = (k) => { const f = L.forms[k], F = X.FORMS[k]; const on = F.fields.filter(([id]) => f.st[id] !== 'off');
  return `<div class="vp-prev" aria-label="Aperçu du formulaire"><div class="vp-prev-u">${ico('lock', 12)} ${F.url}</div><div class="vp-prev-b"><h4>${F.t}</h4>${on.map(([id, l]) => `<div class="vp-prev-f"><span>${esc(l)}${f.st[id] === 'req' ? ' <i>*</i>' : ' <small>(facultatif)</small>'}</span><b></b></div>`).join('')}<p class="vp-prev-c"><span class="vp-box ${f.pre ? 'on' : ''}" aria-hidden="true">${f.pre ? '✓' : ''}</span><span>${f.sep ? esc(F.check) : `J'accepte les conditions générales du site, qui comprennent : « ${esc(F.check)} »`}</span></p><div class="vp-prev-n">${f.men.length ? f.men.map(m => `<span>${X.lbl(X.MENTIONS, m)}</span>`).join('') : '<em>Aucune information sur l\'usage des données.</em>'}</div><span class="vp-prev-go">${F.cta}</span>${f.unsub ? '<small class="vp-help">Désinscription à tout moment, par un lien en bas de chaque message.</small>' : ''}</div></div>`; };
function vForm(k) {
  if (!k) return h1('Formulaires de collecte', 'Un formulaire est la porte d\'entrée des données. On y règle trois choses : ce qu\'on demande, l\'accord s\'il en faut un, et l\'information de la personne.')
    + card('Formulaires du site', table(['Formulaire', 'Adresse', 'État', ''], Object.keys(L.forms).filter(x => !L.formsOnly || L.formsOnly.includes(x)).map(x => `<tr><td><b>${X.FORMS[x].t}</b></td><td class="vp-mono">${X.FORMS[x].url}</td><td>${L.forms[x].online ? badge('En ligne', 'ok') : badge('Brouillon', 'warn')}</td><td>${link('Modifier', 'form/' + x)}</td></tr>`)));
  const f = L.forms[k], F = X.FORMS[k]; if (!f) return note('Formulaire introuvable.', 'err'); const iss = X.formIssues(L, k);
  return h1(F.t, `Chaque réglage s'enregistre tout de suite et se voit dans l'aperçu.`, ['form', 'Formulaires']) + `<div class="vp-fiche"><div class="vp-col">
  ${card('Champs', table(['Champ', 'Obligatoire', 'Facultatif', 'Retiré'], F.fields.map(([id, l]) => `<tr><th scope="row">${esc(l)}</th>${[['req', 'Obligatoire'], ['opt', 'Facultatif'], ['off', 'Retiré']].map(([v, n]) => `<td class="vp-ctr"><input type="radio" name="fd-${id}" value="${v}" data-vpc="fd:${k}:${id}" aria-label="${esc(l)} : ${n}" ${f.st[id] === v ? 'checked' : ''}></td>`).join('')}</tr>`), 'vp-radio'))}
  ${card('Accord de la personne', `<label class="vp-chk"><input type="checkbox" data-vpc="fo:${k}:pre" ${f.pre ? 'checked' : ''}><span>Case cochée d'avance</span></label><label class="vp-chk"><input type="checkbox" data-vpc="fo:${k}:sep" ${f.sep ? 'checked' : ''}><span>Accord demandé dans sa propre case, séparé des conditions générales</span></label><label class="vp-chk"><input type="checkbox" data-vpc="fo:${k}:unsub" ${f.unsub ? 'checked' : ''}><span>Annoncer comment se désinscrire en un clic</span></label>`)}
  ${card('Information affichée sous le formulaire (article 13)', X.MENTIONS.map(([m, l]) => `<label class="vp-chk"><input type="checkbox" name="men" value="${m}" data-vpc="fm:${k}" ${f.men.includes(m) ? 'checked' : ''}><span>${l}</span></label>`).join(''))}
  </div><aside class="vp-col vp-aside">${card('Aperçu', prev(k), f.online ? badge('En ligne', 'ok') : badge('Brouillon', 'warn'))}${card('Contrôle avant mise en ligne', S.local.fchk === k ? (iss.length ? `<div class="vp-rev"><ol>${iss.map(i => `<li>${esc(i)}</li>`).join('')}</ol></div>` : note('Aucun point bloquant.', 'ok')) : '<p class="vp-help">Nora vérifie le formulaire quand tu demandes la mise en ligne.</p>')}<div class="vp-actions">${btn('Mettre en ligne', 'fo-pub:' + k, 'vp-primary', f.online ? 'disabled' : '')}</div></aside></div>`;
}

// ------------------------------------------------------------------ durées et purge
const EFF = { garde: ['Conservé', 'n'], sup: ['Sera supprimé', 'bad'], arch: ['Ira en archive', 'info'], gel: ['Gelé (procédure)', 'warn'], mask: ['Masqué, mais conservé', 'warn'] };
const age = a => a < 1 ? '15 jours' : a < 2 ? '6 semaines' : a < 24 ? `${String(a).replace('.', ',')} mois` : `${Math.floor(a / 12)} ans${a % 12 ? ' et ' + a % 12 + ' mois' : ''}`;
function vPurge(k) {
  const list = Object.keys(L.bases).filter(x => !L.basesOnly || L.basesOnly.includes(x));
  if (!k) return h1('Durées et purge', 'Chaque jeu de données reçoit une règle : une durée, puis une action. On simule, on relit, on exécute.')
    + card('Jeux de données', table(['Données', 'Lignes', 'La plus ancienne', 'Règle', ''], list.map(x => { const b = L.bases[x], r = b.rule; return `<tr><td><b>${X.DATASETS[x].t}</b></td><td class="vp-num">${b.rows.reduce((s, y) => s + y.n, 0).toLocaleString('fr-FR')}</td><td>${b.rows.length ? age(Math.max(...b.rows.map(y => y.age))) : '—'}</td><td>${r.n === '' ? badge('Aucune', 'bad') : `${U.months(r.n)}, puis ${r.act === 'arch' ? `archive jusqu'à ${U.months(r.n2)}` : r.act === 'sup' ? 'suppression' : 'masquage'}`} ${b.ran ? badge('Purgé', 'ok') : ''}</td><td>${link('Ouvrir', 'purge/' + x)}</td></tr>`; })));
  const b = L.bases[k], D = X.DATASETS[k]; if (!b) return note('Jeu de données introuvable.', 'err'); const plan = b.sim ? X.purgePlan(L, k) : null, f = X.fiche(L, D.k);
  const tot = e => b.rows.filter(r => plan[r.id] === e).reduce((s, r) => s + r.n, 0).toLocaleString('fr-FR');
  return h1(D.t, f ? `Rattaché à la fiche ${f.id} · ${esc(f.name)}` : '', ['purge', 'Jeux de données'])
  + card('Règle de conservation', `<div class="vp-cols">${sel('n', 'Durée en base active', X.DURS, b.rule.n, 'Au-delà, la règle s\'applique.')}${sel('act', 'À l\'échéance', X.PACTS, b.rule.act, 'Que devient la donnée ?')}${sel('n2', 'Durée totale si archive', [['', '— Sans objet —'], [60, '5 ans'], [120, '10 ans'], [999, 'Illimitée']], b.rule.n2, 'Active et archive réunies.')}</div><div class="vp-actions">${btn('Enregistrer la règle', 'pr:' + k, 'vp-primary')}</div>`)
  + card('Contenu', table(['Lignes', 'Nombre', 'Âge', 'Signalement', 'Effet de la règle'], b.rows.map(r => `<tr class="${plan && plan[r.id] === 'sup' ? 'vp-row-bad' : ''}"><td>${esc(r.t)}</td><td class="vp-num">${r.n.toLocaleString('fr-FR')}</td><td>${age(r.age)}</td><td>${r.flag ? `${badge('Procédure en cours', 'warn')} ${btn(r.held ? 'Dégeler' : 'Geler', `ph:${k}:${r.id}`, 'vp-small')}` : '—'}</td><td>${plan ? badge(...EFF[plan[r.id]]) : '<span class="vp-help">Lance la simulation</span>'}</td></tr>`)) + (plan ? note(`Simulation : ${tot('sup')} supprimées, ${tot('arch')} archivées, ${tot('garde')} conservées, ${tot('gel')} gelées. Rien n'est encore fait.`, 'info') : ''), `${btn('Simuler', 'ps:' + k, 'vp-small', b.rule.n === '' ? 'disabled' : '')}${btn('Exécuter la purge', 'px:' + k, 'vp-small vp-danger', plan ? '' : 'disabled')}`);
}

// ------------------------------------------------------------------ risques
function vRisk(id) {
  if (!id) return h1('Risques et mesures', 'Le risque se regarde du côté des <b>personnes</b> : que leur arrive-t-il si ces données fuient, changent ou disparaissent ?')
    + card('Fiches', table(['Réf.', 'Traitement', 'Accès illégitime', 'Modification', 'Disparition', ''], L.fiches.map(f => `<tr><td class="vp-mono">${f.id}</td><td><b>${esc(f.name)}</b></td>${X.EVENTS.map(([e]) => `<td>${badge(...X.lvl(X.q.residual(f, e)))}</td>`).join('')}<td>${link('Évaluer', 'risk/' + f.id)}</td></tr>`)));
  const f = L.fiches.find(x => x.id === id); if (!f) return note('Fiche introuvable.', 'err'); const lv = [['', '— Choisir —']].concat(X.LEVELS.map((l, i) => [i + 1, `${i + 1} · ${l}`]));
  const grid = e => { const r = f.risk[e], z = X.q.residual(f, e); if (!r) return ''; return `<div class="vp-mx" role="img" aria-label="Avant : gravité ${r.g}, vraisemblance ${r.v}. Après mesures : gravité ${z.g}, vraisemblance ${z.v}.">${[4, 3, 2, 1].map(g => [1, 2, 3, 4].map(v => `<i class="${g * v >= 9 ? 'vp-hi' : g * v >= 4 ? 'vp-mid' : 'vp-lo'}">${r.g === g && r.v === v ? '<b>avant</b>' : ''}${z.g === g && z.v === v ? `<b class="vp-after">après</b>` : ''}</i>`).join('')).join('')}</div>`; };
  return h1(`Risques · ${esc(f.name)}`, 'Gravité : la force du préjudice pour la personne. Vraisemblance : la facilité avec laquelle cela peut arriver.', ['risk', 'Toutes les fiches'])
  + (L.riskFacts && L.riskFacts[f.k] ? card('Constat sur place', `<ul class="vp-must">${L.riskFacts[f.k].map(x => `<li>${x}</li>`).join('')}</ul>`) : '')
  + card('Avant les mesures', `<div class="vp-ev3">${X.EVENTS.map(([e, t, d, w]) => `<div><h4>${t}</h4><p class="vp-help">${d} (${w}).</p>${sel(e + '-g', 'Gravité', lv, f.risk[e] && f.risk[e].g)}${sel(e + '-v', 'Vraisemblance', lv, f.risk[e] && f.risk[e].v)}${grid(e)}</div>`).join('')}</div><div class="vp-actions">${btn('Enregistrer l\'évaluation', 'rk:' + f.id, 'vp-primary')}</div>`)
  + card('Plan de mesures', `<p class="vp-help">Chaque mesure baisse la vraisemblance d'un ou deux événements. La gravité, elle, ne change pas : une allergie reste une allergie.</p><div class="vp-crit">${X.MEASURES.map(m => chk('mes', m[1], f.mes.includes(m[0]), m[0], `${m[3]} Agit sur : ${m[2].map(e => X.lbl(X.EVENTS, e).toLowerCase()).join(', ')}.`)).join('')}</div><div class="vp-actions">${btn('Enregistrer le plan', 'rm:' + f.id, 'vp-primary')}</div>`);
}

// ------------------------------------------------------------------ sous-traitants et analyse d'impact
function vSt(id) {
  const R = L.st || {};
  if (!id) return h1('Sous-traitants', 'Un prestataire qui touche à nos données travaille sous contrat. L\'article 28 dit ce que ce contrat doit contenir. Aurora reste responsable du choix.')
    + `<div class="vp-cards">${Object.entries(X.CONTRATS).map(([k, C]) => `<button type="button" class="vp-pcard" data-vp="go:st/${k}"><span class="vp-av" aria-hidden="true">${C.t.slice(0, 2)}</span><span><b>${C.t}</b><small>${C.role}</small></span>${badge(R[k] ? (R[k].asked ? 'Avenant demandé' : U.same(R[k].found, C.has) ? 'Relu' : 'À relire') : 'Non relu', R[k] && U.same(R[k].found, C.has) ? 'ok' : 'warn')}</button>`).join('')}</div>`;
  const C = X.CONTRATS[id], r = R[id]; if (!C) return note('Contrat introuvable.', 'err'); const good = r && U.same(r.found, C.has), miss = X.CLAUSES.filter(([k]) => !C.has.includes(k));
  return h1(`Contrat ${C.t}`, C.role, ['st', 'Sous-traitants']) + `<div class="vp-grid2">${card('Extraits du contrat', `<div class="vp-letter">${C.txt.map(x => `<p>${esc(x)}</p>`).join('')}</div>`)}
  ${card('Clauses trouvées', `${X.CLAUSES.map(([k, l]) => chk('found', l, r && r.found.includes(k), k)).join('')}<div class="vp-actions">${btn('Enregistrer le relevé', 'st-chk:' + id, 'vp-primary')}</div>${r ? note(good ? (miss.length ? `Relevé exact. Il manque : ${miss.map(m => m[1].toLowerCase()).join(' ; ')}.` : 'Relevé exact : le contrat est complet.') : 'Ton relevé ne correspond pas au texte. Une clause cochée doit avoir son article en face, et inversement.', good ? (miss.length ? 'warn' : 'ok') : 'err') : ''}${good && miss.length ? (r.asked ? note('Avenant demandé au prestataire.', 'ok') : `<div class="vp-actions">${btn('Demander un avenant', 'st-ask:' + id)}</div>`) : ''}`)}</div>`;
}
function vAipd(id) {
  if (!id) return h1('Faut-il une analyse d\'impact ?', 'Certains traitements demandent une étude approfondie avant de commencer (article 35). Neuf critères aident à les repérer.')
    + card('Traitements', table(['Réf.', 'Traitement', 'Critères réunis', 'Conclusion', ''], L.fiches.map(f => `<tr><td class="vp-mono">${f.id}</td><td><b>${esc(f.name)}</b></td><td>${f.aipd ? f.aipd.crit.length : '—'}</td><td>${f.aipd ? badge(f.aipd.need ? 'Analyse à mener' : 'Pas d\'analyse', f.aipd.need ? 'bad' : 'ok') : badge('Non examiné')}</td><td>${link('Examiner', 'aipd/' + f.id)}</td></tr>`)));
  const f = L.fiches.find(x => x.id === id); if (!f) return note('Fiche introuvable.', 'err'); const a = f.aipd;
  return h1(`Analyse d'impact · ${esc(f.name)}`, 'Coche les critères vrais pour ce traitement, tel qu\'il est chez Aurora.', ['aipd', 'Tous les traitements'])
    + card('Neuf critères', `<div class="vp-crit">${X.CRIT.map(([k, l]) => chk('crit', l, a && a.crit.includes(k), k)).join('')}</div><div class="vp-actions">${btn('Conclure', 'aipd:' + f.id, 'vp-primary')}</div>`)
    + (a ? note(a.need ? `<b>${a.crit.length} critères réunis : une analyse d'impact est à mener.</b> C'est le travail de la DPO avec le service. Toi, tu l'alertes et tu apportes les faits.` : `<b>${many(a.crit.length, 'critère')} réuni${a.crit.length > 1 ? 's' : ''}.</b> Pas d'analyse d'impact en principe. On garde la trace de ce raisonnement.`, a.need ? 'warn' : 'ok') : '');
}

// ------------------------------------------------------------------ demandes
function vReq(id) {
  if (!id) return h1('Demandes des personnes', 'Toute personne peut demander des comptes sur ses données. Réponse <b>dans les meilleurs délais, un mois au plus</b> (article 12.3).')
    + card('Boîte dpo@aurora-sport.fr', table(['Réf.', 'De', 'Reçue le', 'À traiter avant le', 'Droit', 'État', ''], L.reqs.map(r => `<tr><td class="vp-mono">${r.id}</td><td>${esc(X.REQS[r.k].from)}</td><td>${U.fmt(r.t)}</td><td><b>${U.fmtD(X.dueOf(r))}</b></td><td>${r.type ? X.lbl(X.RIGHTS, r.type) : '—'}</td><td>${r.sent != null ? badge('Répondu', 'ok') : badge('À traiter', 'warn')}</td><td>${link('Ouvrir', 'req/' + r.id)}</td></tr>`), '', 'Aucune demande reçue.'));
  const r = L.reqs.find(x => x.id === id); if (!r) return note('Demande introuvable.', 'err'); const R = X.REQS[r.k], dis = r.sent != null;
  return h1(`${r.id} · ${esc(R.from)}`, `Reçue le ${U.fmt(r.t)}. Réponse attendue avant le <b>${U.fmtD(X.dueOf(r))}</b>.`, ['req', 'Toutes les demandes'])
  + (dis ? note(`Réponse envoyée le ${U.fmt(r.sent)}.`, 'ok') : '')
  + `<div class="vp-mail"><header><b>${esc(R.from)}</b><small>${esc(R.via)}</small></header><p>${esc(R.text)}</p></div>
  <div class="vp-steps">${card('1. Quel droit ?', `<div class="vp-crit">${X.RIGHTS.map(([k, l, a, d]) => radio('type', `${l} <span class="vp-art">art. ${a}</span>`, r.type === k, k, d)).join('')}</div>`)}
  ${card('2. Est-ce bien la bonne personne ?', X.IDCHECK.map(([k, l]) => radio('idc', l, r.idc === k, k)).join(''))}
  ${R.items ? card('3. Ce que la recherche a trouvé', `<p class="vp-help">Coche ce qui doit figurer dans la copie.</p>${R.items.map(([k, l]) => chk('items', esc(l), r.items.includes(k), k)).join('')}`) : ''}
  ${R.act ? card('3. Agir dans les outils', `<p>${R.act[1]}</p>${r.act ? note('Opération exécutée.', 'ok') : `<div class="vp-actions">${btn('Exécuter', 'rq-act:' + r.id, '', dis ? 'disabled' : '')}</div>`}`) : ''}
  ${card(`${R.items || R.act ? 4 : 3}. Décider et répondre`, `${X.DECIS.map(([k, l]) => radio('dec', l, r.dec === k, k)).join('')}<hr class="vp-hr"><p class="vp-help">Ta réponse contiendra :</p><div class="vp-crit">${X.REPLY.map(([k, l]) => chk('reply', l, r.reply.includes(k), k)).join('')}</div>`)}
  ${card('Lettre', X.letter(r).length ? `<div class="vp-letter">${X.letter(r).map(x => `<p>${esc(x)}</p>`).join('')}</div>` : '<p class="vp-help">Enregistre le brouillon pour lire la lettre telle qu\'elle partira.</p>')}</div>
  <div class="vp-actions vp-sticky">${btn('Enregistrer le brouillon', 'rq-save:' + r.id, '', dis ? 'disabled' : '')}${btn('Envoyer la réponse', 'rq-send:' + r.id, 'vp-primary', dis ? 'disabled' : '')}</div>`;
}

// ------------------------------------------------------------------ violations
function clock(b) { if (b.aware == null) return ''; const end = b.aware + 72 * 60, left = end - L.now, pct = Math.max(0, Math.min(100, (L.now - b.aware) / 43.2)); return `<div class="vp-72 ${left < 0 ? 'late' : left < 1440 ? 'soon' : ''}"><div><b>${left >= 0 ? `Il reste ${U.dur(left)}` : `Dépassé de ${U.dur(left)}`}</b><span>Limite de notification : ${U.fmt(end)}</span></div><i><i style="width:${pct}%"></i></i></div>`; }
// frise d'un dossier de violation : ce qui est fait, dans l'ordre, avec l'heure
const frise = b => { const ev = [[b.aware, 'Aurora apprend l\'incident', 'Départ du délai de 72 heures'], [b.cnil && b.cnil.t, 'Notification à la CNIL', b.cnil ? `Récépissé ${b.cnil.no}` : ''], [b.inform && b.inform.t, 'Personnes prévenues', 'Message individuel']].concat((b.comp || []).map(r => [r.t, 'Notification complémentaire', r.no])).filter(x => x[0] != null).sort((a, z) => a[0] - z[0]); return ev.length ? card('Chronologie', `<ol class="vp-tl">${ev.map(([t, l, d]) => `<li><b>${U.fmt(t)}</b> · ${l}${d ? ` <span class="vp-help">(${d})</span>` : ''}</li>`).join('')}${b.closed ? '<li><b>Dossier clos</b></li>' : ''}</ol>`) : ''; };
// échelle des suites : ce que chaque niveau de risque impose (articles 33 et 34)
const scale = r => `<div class="vp-scale">${[['aucun', 'Aucun risque', ['Registre interne']], ['risque', 'Risque', ['Registre interne', 'CNIL sous 72 h']], ['eleve', 'Risque élevé', ['Registre interne', 'CNIL sous 72 h', 'Personnes prévenues']]].map(([k, l, a]) => `<div class="${r === k ? 'on ' : ''}k-${k}"><b>${l}</b>${a.map(x => `<span>${x}</span>`).join('')}</div>`).join('')}</div>`;
function vBr(id) {
  if (!id) return h1('Violations de données', 'Toute violation est documentée ici, même sans danger (article 33.5). Le niveau de risque décide de la suite.')
    + card('Registre interne des violations', table(['Réf.', 'Fait', 'Connue le', 'Risque', 'CNIL', 'Personnes', 'État', ''], L.breaches.map(b => `<tr><td class="vp-mono">${b.id}</td><td><b>${esc(b.t)}</b></td><td>${b.aware != null ? U.fmt(b.aware) : '—'}</td><td>${b.risk ? badge(X.lbl(X.RISKS, b.risk), { aucun: 'ok', risque: 'warn', eleve: 'bad' }[b.risk]) : '—'}</td><td>${b.cnil ? badge(b.cnil.no, 'ok') : '—'}</td><td>${b.inform ? badge('Prévenues', 'ok') : '—'}</td><td>${b.closed ? badge('Close', 'ok') : badge('Ouverte', 'warn')}</td><td>${link('Ouvrir', 'br/' + b.id)}</td></tr>`), '', 'Aucune violation enregistrée.'));
  const b = L.breaches.find(x => x.id === id); if (!b) return note('Violation introuvable.', 'err'); const D = X.BREACHES[b.k];
  return h1(`${b.id} · ${esc(b.t)}`, '', ['br', 'Registre des violations'])
  + card('Les faits', `<p>${esc(D.facts)}</p><p class="vp-help">Données : ${esc(D.cats)}.</p>${clock(b)}<div class="vp-inl">${`<select name="when" aria-label="Moment où Aurora a su">${opt('', '— Quand Aurora l\'a-t-elle appris ? —', b.aware == null)}${D.when.map(([l, t], i) => opt(i, l, b.aware != null && b.aware === U.at(...t))).join('')}</select>`}${btn('Noter l\'heure', 'b-aware:' + b.id, 'vp-small', b.cnil ? 'disabled' : '')}</div>`)
  + card('Qualifier', `<div class="vp-form">${group('Nature de la violation', 'Une violation peut toucher un seul de ces trois points.', X.NATURES.map(([k, l, d]) => chk('nat', l, b.nat.includes(k), k, d)).join(''))}${inp('n', 'Nombre de personnes concernées', b.n, 'Une estimation suffit au début.', 'inputmode="numeric"')}${group('Conséquences possibles pour les personnes', '', X.CONSEQ.map(([k, l]) => chk('conseq', l, b.conseq.includes(k), k)).join(''))}${group('Niveau de risque pour les personnes', '', X.RISKS.map(([k, l, d]) => radio('risk', l, b.risk === k, k, d)).join(''))}${scale(b.risk)}${group('Mesures prises', '', X.BMEAS.map(([k, l]) => chk('mes', l, b.mes.includes(k), k)).join(''))}${ta('cause', 'Ce qui a rendu l\'incident possible', b.cause, 2, 'La cause, pas le coupable.')}</div><div class="vp-actions">${btn('Enregistrer', 'b-save:' + b.id, 'vp-primary')}</div>`)
  + (b.risk && b.risk !== 'aucun' ? card('Notifier la CNIL', b.cnil ? note(`Notification ${b.cnil.type === 'init' ? 'initiale' : 'complète'} déposée le ${U.fmt(b.cnil.t)}, récépissé ${b.cnil.no}.${b.comp ? ` Complétée le ${U.fmt(b.comp[b.comp.length - 1].t)}.` : ''}`, 'ok') : '<p>Ouvre la fenêtre <b>Téléservice de notification</b>, à côté de celle-ci. Le formulaire compte cinq étapes.</p>') : '')
  + (b.risk === 'eleve' ? card('Prévenir les personnes (article 34)', b.inform ? note(`Message envoyé le ${U.fmt(b.inform.t)}.`, 'ok') + `<div class="vp-letter">${X.alertText(b.inform.parts).map(x => `<p>${esc(x)}</p>`).join('')}</div>` : `${group('Contenu du message', 'En mots simples.', X.INFORM.map(([k, l]) => chk('parts', l, false, k)).join(''))}${sel('canal', 'Canal', [['', '— Choisir —'], ['direct', 'Appel et courriel à chaque parent'], ['reseau', 'Publication sur les réseaux sociaux du club']], '')}<div class="vp-actions">${btn('Envoyer le message', 'b-inf:' + b.id, 'vp-primary')}</div>`) : '')
  + frise(b)
  + `<div class="vp-actions">${b.closed ? badge('Violation close et documentée', 'ok') : btn('Clore la violation', 'b-close:' + b.id)}</div>`;
}

// ------------------------------------------------------------------ charte et supports
function vCharte() {
  const c = L.charte, st = (k, l, d, on) => `<li class="${on ? 'ok' : ''}"><span aria-hidden="true">${on ? '✓' : ''}</span><div><b>${l}</b><small>${d}</small></div>${on ? '' : btn('Faire', 'ch-step:' + k, 'vp-small')}</li>`;
  return h1('Charte informatique', 'Les règles d\'usage du matériel et des données, écrites pour les salariés. Compose le chapitre « Données personnelles ».')
  + card('Règles proposées', X.CHARTE.map(([k, t]) => chk('on', esc(t), c.on.includes(k), k)).join('') + `<div class="vp-actions">${btn('Enregistrer la version', 'ch-save', 'vp-primary')}</div>`, c.pub ? badge('Publiée', 'ok') : badge('Projet', 'warn'))
  + card('Donner de la force au texte', `<ol class="vp-way">${st('cse', 'Consulter le CSE', 'Le comité social et économique représente les salariés.', c.cse)}${st('annex', 'Annexer au règlement intérieur', 'La charte devient obligatoire pour tous.', c.annex)}${st('pub', 'Publier et informer', 'Remise à chacun et mise sur l\'intranet.', c.pub)}</ol>`);
}
function vSup() {
  const s = L.sup, P = X.PUBLICS.find(p => p[0] === s.pub);
  return h1('Supports et campagnes', 'Un bon support parle à quelqu\'un de précis, de trois gestes au plus, et dit qui appeler.')
  + `<div class="vp-fiche"><div class="vp-col">${card('Composer', `<div class="vp-form">${sel('pub', 'Pour qui ?', [['', '— Choisir —']].concat(X.PUBLICS), s.pub)}${P ? note(P[3]) : ''}${sel('format', 'Quel format ?', [['', '— Choisir —']].concat(X.FORMATS), s.format)}${sel('ton', 'Quel ton ?', [['', '— Choisir —']].concat(X.TONS), s.ton)}${inp('title', 'Titre', s.title, 'Court, concret, avec un verbe.', 'maxlength="70"')}${group('Gestes à faire passer', 'Trois au plus.', X.GESTES.map(([k, l]) => chk('gest', esc(l), s.gest.includes(k), k)).join(''))}<label class="vp-chk"><input type="checkbox" name="contact" value="1" ${s.contact ? 'checked' : ''}><span>Afficher le contact : 5555 et dpo@aurora-sport.fr</span></label></div><div class="vp-actions">${btn('Voir l\'aperçu', 'su-save')}${btn('Diffuser et mesurer', 'su-send', 'vp-primary')}</div>`)}</div>
  <aside class="vp-col vp-aside">${card('Aperçu', `<div class="vp-poster vp-p-${s.format || 'affiche'}"><small>${s.pub ? X.lbl(X.PUBLICS, s.pub) : 'Public à choisir'}</small><h4>${esc(s.title || 'Ton titre ici')}</h4><ul>${s.gest.map(g => `<li>${esc(X.lbl(X.GESTES, g))}</li>`).join('') || '<li>Tes gestes apparaîtront ici.</li>'}</ul>${s.ton ? `<p>${{ aide: 'Une erreur arrive à tout le monde. Dis-le vite, on t\'aide.', peur: 'Tout manquement sera sanctionné.', droit: 'En application des articles 5, 24 et 32 du règlement.' }[s.ton]}</p>` : ''}${s.contact ? '<footer>5555 · dpo@aurora-sport.fr</footer>' : ''}</div>`)}
  ${card('Mesure de l\'effet', L.sups.length ? L.sups.map(r => `<div class="vp-camp"><b>${esc(r.title || 'Sans titre')}</b><small>${X.lbl(X.PUBLICS, r.pub)}, ${U.fmtD(r.t)}</small>${[['Avant', r.before, 'n'], ['Après', r.after, r.ok ? 'ok' : 'warn']].map(([l, v, k]) => `<div class="vp-bar"><span>${l}</span><i class="vp-bar-t"><i class="vp-bt-${k}" style="width:${v}%"></i></i><b>${v} %</b></div>`).join('')}${r.notes.length ? `<ul class="vp-must">${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : note('Message compris et retenu.', 'ok')}</div>`).join('') : '<p class="vp-help">Un questionnaire de trois questions est posé avant et après. Le résultat apparaît ici : part des personnes qui citent les bons gestes (chiffres simulés).</p>')}</aside></div>`;
}

// ------------------------------------------------------------------ trace et journal
function vTrace() {
  const t = L.trace || S.local.tr || {};
  return h1('Trace pour le portfolio', 'Trois lignes à garder après chaque mission. À l\'épreuve E5, tu montreras ce que <b>tu</b> as fait. Écris « j\'ai », jamais « on ».')
  + card('Ma trace', `<div class="vp-form">${ta('fait', 'Ce que j\'ai fait', t.fait || '', 2, '', 'placeholder="J\'ai…"')}${ta('pourquoi', 'Pourquoi', t.pourquoi || '', 2, '', 'placeholder="Parce que…"')}${ta('verif', 'Comment je l\'ai vérifié', t.verif || '', 2, '', 'placeholder="J\'ai contrôlé que…"')}</div><div class="vp-actions">${btn('Enregistrer la trace', 'tr', 'vp-primary')}</div>`, L.trace ? badge('Enregistrée', 'ok') : '')
  + note('N\'écris aucun vrai nom, ni de client ni de collègue. Un portfolio est public : « une candidate » suffit.', 'warn')
  + (L.trace ? card('À copier dans ton portfolio', `<p class="vp-quote">${['fait', 'pourquoi', 'verif'].map(k => esc(L.trace[k])).join('<br>')}</p>`) : '');
}
const vLog = () => h1('Journal d\'activité', 'Qui a fait quoi, et quand. Le journal ne se modifie pas : c\'est une preuve.') + card('Actions', table(['Date', 'Action', 'Élément'], L.log.slice().reverse().map(e => `<tr><td class="vp-mono">${U.fmt(e.t)}</td><td>${esc(e.what)}</td><td class="vp-mono">${esc(e.id)}</td></tr>`), '', 'Aucune action pour l\'instant.'));

const VIEWS = { home: vHome, itw: vItw, pistes: vPistes, reg: (id, sub) => id === 'acteurs' ? vActeurs(sub) : id === 'print' ? vPrint() : id ? vFiche(id) : vReg(), flow: vFlow, st: vSt, aipd: vAipd, audit: vAudit, lex: vLex, form: vForm, purge: vPurge, risk: vRisk, req: vReq, br: vBr, charte: vCharte, sup: vSup, trace: vTrace, log: vLog };
const pickF = f => ({ fin: f.fin, base: f.base, st: f.st, transfer: f.transfer, n: f.n, from: f.from, arch: f.arch, pers: f.pers || [], data: f.data || [], sens: f.sens || [], dest: f.dest || [], mes: f.mes || [] });
const reqF = (id, f) => ({ id, type: f.type, idc: f.idc, dec: f.dec, items: f.items || [], reply: f.reply || [] });
const brF = (id, f) => ({ id, nat: f.nat || [], n: String(f.n || '').replace(/\s/g, ''), conseq: f.conseq || [], risk: f.risk, mes: f.mes || [], cause: f.cause });
const supF = f => ({ pub: f.pub, format: f.format, ton: f.ton, title: f.title, gest: f.gest || [], contact: (f.contact || []).length > 0 });
return {
  draw: r => { const [b, id, sub] = r.split('/'); return frame(r, (VIEWS[b] || vHome)(id, sub)); },
  H: {
    ask: (id, q) => { S.act('itw.ask', { id, q }); S.render(); },
    askall: id => { X.QUESTIONS.forEach(([q]) => { if (!(L.itw[id] || {})[q]) S.act('itw.ask', { id, q }); }); S.render(); },
    'p-fiche': id => { if (S.act('piste.fiche', { id })) S.tell(`Fiche créée en brouillon : « ${esc(X.REF[X.PISTES[id].k].name)} ». ${X.PISTES[id].w}`); S.render(); },
    'p-link': id => { const v = S.form()['lk-' + id]; if (S.act('piste.link', { id, fiche: v })) S.tell(X.PISTES[id].w); S.render(); },
    'p-hors': id => { if (S.act('piste.hors', { id })) S.tell(X.PISTES[id].w); S.render(); },
    'f-save': id => { S.act('fiche.save', Object.assign({ id }, pickF(S.form())), 'Fiche enregistrée en brouillon.'); S.render(); },
    'f-rev': id => { S.act('fiche.save', Object.assign({ id }, pickF(S.form()))); S.act('fiche.review', { id }); const f = L.fiches.find(x => x.id === id); S.tell(f.status === 'Validée' ? 'Nora valide la fiche.' : `Nora a relu : ${many(f.review.gaps.length, 'point')} à reprendre. Ses remarques sont dans « Relecture de la DPO ».`, f.status === 'Validée' ? 'ok' : 'warn'); S.top = true; S.render(); },
    'fo-pub': k => { S.local.fchk = k; S.act('form.publish', { k }, 'Formulaire en ligne. Seules les données utiles entrent chez Aurora.'); S.render(); },
    pr: k => { const f = S.form(); S.act('purge.rule', { k, n: f.n, act: f.act, n2: f.n2 }, 'Règle enregistrée. Lance la simulation avant d\'exécuter.'); S.render(); },
    ph: (k, id) => { S.act('purge.hold', { k, id }); S.render(); },
    ps: k => { S.act('purge.sim', { k }); S.render(); },
    px: k => S.ask('Exécuter la purge ?', `<p>Les lignes marquées « Sera supprimé » disparaîtront pour de bon, copies comprises. Dans la vraie vie, cette action ne s'annule pas.</p>`, 'Exécuter', () => { S.act('purge.run', { k }, 'Purge exécutée et inscrite au journal.'); }),
    rk: id => { const f = S.form(), a = { id }; X.EVENTS.forEach(([e]) => { a[e + '-g'] = f[e + '-g']; a[e + '-v'] = f[e + '-v']; }); S.act('risk.save', a, 'Évaluation enregistrée.'); S.render(); },
    rm: id => { S.act('risk.measures', { id, mes: S.form().mes || [] }, 'Plan enregistré. Une mesure écrite n\'est pas une mesure faite : passe aux actes dans la fenêtre Fichiers.'); S.render(); },
    'rq-save': id => { S.act('req.save', reqF(id, S.form()), 'Brouillon enregistré.'); S.render(); },
    'rq-act': id => { S.act('req.save', reqF(id, S.form())); S.act('req.act', { id }, 'Opération exécutée.'); S.render(); },
    'rq-send': id => { S.act('req.save', reqF(id, S.form())); S.act('req.send', { id }, 'Réponse envoyée, copie gardée comme preuve.'); S.render(); },
    'b-aware': id => { const v = S.form().when; const f = brF(id, S.form()); X.act(L, 'breach.save', f); S.act('breach.aware', { id, i: v === '' ? -1 : v }, 'Heure notée. Le compteur de 72 heures part de là.'); S.render(); },
    'b-save': id => { if (S.act('breach.save', brF(id, S.form()))) { const b = L.breaches.find(x => x.id === id), i = X.breachIssues(b); if (i.length) S.tell(`Enregistré. À revoir : ${esc(i[0])}`, 'warn'); else S.tell('Violation documentée. Le niveau de risque ouvre la suite.'); } S.render(); },
    'b-inf': id => { const f = S.form(); S.act('breach.inform', { id, parts: f.parts || [], canal: f.canal }, 'Les personnes sont prévenues.'); S.render(); },
    'b-close': id => { S.act('breach.close', { id }, 'Violation close. Elle reste au registre interne.'); S.render(); },
    'ch-save': () => { S.act('charte.set', { on: S.form().on || [] }, 'Version enregistrée.'); S.render(); },
    'ch-step': s => { S.act('charte.set', { on: S.form().on || [] }); S.act('charte.step', { s }, { cse: 'Avis du CSE recueilli.', annex: 'Charte annexée au règlement intérieur.', pub: 'Charte publiée et remise à chaque salarié.' }[s]); S.render(); },
    'su-save': () => { S.act('sup.save', supF(S.form())); S.render(); },
    'su-send': () => { S.act('sup.save', supF(S.form())); if (S.act('sup.send', {})) { const r = L.sups[0]; S.tell(r.ok ? `Diffusé. Bons gestes cités : ${r.before} % avant, ${r.after} % après.` : 'Diffusé, mais l\'effet est faible. Lis les remarques, puis améliore.', r.ok ? 'ok' : 'warn'); } S.render(); },
    'st-chk': id => { S.act('st.check', { id, found: S.form().found || [] }); S.render(); },
    'st-ask': id => { S.act('st.ask', { id }, 'Avenant demandé. Nora suit la signature.'); S.render(); },
    aipd: id => { S.act('aipd.save', { id, crit: S.form().crit || [] }); S.render(); },
    rf: v => { S.local.rf = v || ''; S.render(); },
    audit: () => { S.act('audit.run', {}); S.render(); },
    tr: () => { const f = S.form(); S.local.tr = f; S.act('trace.save', { fait: f.fait, pourquoi: f.pourquoi, verif: f.verif }, 'Trace enregistrée.'); S.render(); },
  },
  CH: {
    rq: t => { S.local.rq = t.value; S.render(); },
    fw: (t, id, s) => { S.act('flow.set', { id, s, v: t.value }); S.render(); },
    fd: (t, k, f) => { S.act('form.field', { k, f, v: t.value }); S.render(); },
    fo: (t, k, o) => { S.act('form.opt', { k, o, v: t.checked }); S.render(); },
    fm: (t, k) => { S.act('form.men', { k, v: S.form().men || [] }); S.render(); },
  },
};
});

// ===================================================================== 2. Fichiers et ordinateurs
X.mountFiles = (el, ctx) => shell(el, ctx, 'fs', FS, 'rh', S => {
const { L } = S;
const cur = () => S.route().split('/');
function view() {
  const [dir, fid] = cur();
  if (dir === 'postes') return vPostes();
  const d = L.folders.find(x => x.id === dir) || L.folders[0]; const files = X.FILES.filter(f => f.dir === d.id && L.files.includes(f.id)); const f = files.find(x => x.id === fid);
  const open = X.q.open(L, d.id);
  return `<div class="vp-fsv"><section class="vp-fs-list"><label class="vp-f"><span>Rechercher dans tous les dossiers</span><input type="text" data-vpc="fq" value="${esc(S.local.fq || '')}" placeholder="Nom de fichier ou contenu, par exemple « allergie »"></label>${found()}<div class="vp-fs-bar"><b>${ico('folder')} ${esc(d.name)}</b><span class="vp-help">${many(files.length, 'élément')}</span></div>${table(['Nom', 'Modifié le', 'Taille', 'Classement'], files.map(x => `<tr class="${f && f.id === x.id ? 'on' : ''}"><td><button type="button" class="vp-link" data-vp="f-open:${x.id}">${ico('table', 15)} ${esc(x.name)}</button></td><td>${x.mod}</td><td class="vp-num">${x.size}</td><td>${L.cls[x.id] ? badge(X.lbl(X.CLASSES, L.cls[x.id]), { non: 'n', perso: 'info', sens: 'bad' }[L.cls[x.id]]) : '—'}</td></tr>`), '', 'Ce dossier est vide.')}
  ${f ? card(`Aperçu : ${esc(f.name)}`, `${table(f.cols.map(esc), f.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`), 'vp-sheet')}<p class="vp-help">Extrait des premières lignes. Personnes et numéros fictifs.</p><dl class="vp-dl"><dt>Emplacement</dt><dd class="vp-mono">\\\\SRV-FICHIERS01\\${esc(d.name)}\\${esc(f.name)}</dd><dt>Accès</dt><dd>${d.perms.map(p => esc(p[0])).join(', ')}</dd><dt>Colonnes</dt><dd>${f.cols.length}</dd></dl>${group('Que contient ce fichier ?', '', X.CLASSES.map(([k, l]) => radio('cls', l, L.cls[f.id] === k, k)).join(''))}<div class="vp-actions">${f.id === 'export' ? btn('Supprimer cette copie', 'f-del:' + f.id, 'vp-danger') : ''}${btn('Classer', 'f-class:' + f.id, 'vp-primary')}</div>`) : ''}</section>
  <aside class="vp-fs-perm">${card('Autorisations du dossier', `${open ? note('<b>Tout le monde</b> peut ouvrir ce dossier : les 400 comptes d\'Aurora.', 'warn') : ''}<ul class="vp-perms">${d.perms.map(([g, r]) => `<li>${ico('users', 15)}<span><b>${esc(g)}</b><small>${esc(r)}</small></span>${btn('Retirer', `p-rm:${d.id}:${g}`, 'vp-small', `aria-label="Retirer ${esc(g)}"`)}</li>`).join('')}</ul><div class="vp-form">${sel('grp', 'Ajouter un groupe', [['', '— Choisir —']].concat(X.GROUPS.map(g => [g, g])), '')}${sel('right', 'Droit', [['Lecture', 'Lecture'], ['Modification', 'Modification']], 'Lecture')}</div><div class="vp-actions">${btn('Ajouter', 'p-add:' + d.id)}</div>`)}
  ${card('Sauvegarde', `<label class="vp-chk"><input type="checkbox" data-vpc="bk:${d.id}" ${d.saved ? 'checked' : ''}><span>Inclure ce dossier dans la sauvegarde de chaque nuit</span></label>`, d.saved ? badge('Active', 'ok') : badge('Absente', 'bad'))}</aside></div>`;
}
// recherche par nom ou par contenu : la façon la plus rapide de retrouver une donnée oubliée
function found() {
  const q = (S.local.fq || '').trim().toLowerCase(); if (q.length < 2) return '';
  const hit = X.FILES.filter(f => L.files.includes(f.id) && (f.name + ' ' + f.cols.join(' ') + ' ' + f.rows.flat().join(' ')).toLowerCase().includes(q));
  return card(`Résultats pour « ${esc(q)} »`, hit.length ? `<ul class="vp-alerts">${hit.map(f => { const cell = f.rows.flat().concat(f.cols).find(x => x.toLowerCase().includes(q)); return `<li><span><b>${esc(f.name)}</b><br><small>${esc((L.folders.find(d => d.id === f.dir) || {}).name)}${cell ? ` · contient « ${esc(cell)} »` : ''}</small></span><button type="button" class="vp-link" data-vp="f-open:${f.id}">Ouvrir</button></li>`; }).join('')}</ul>` : '<p class="vp-help">Aucun fichier. Essaie un autre mot.</p>');
}
const vPostes = () => `<div class="vp-fsv one"><section class="vp-fs-list"><div class="vp-fs-bar"><b>${ico('laptop')} Ordinateurs portables</b><span class="vp-help">Un disque chiffré est illisible sans la clé, même démonté.</span></div>${table(['Poste', 'Utilisateur', 'Système', 'Chiffrement du disque', 'Copies locales', ''], L.postes.map(p => `<tr><td class="vp-mono">${p.id}</td><td>${esc(p.user)}</td><td>${p.os}</td><td>${p.crypt ? badge('Activé', 'ok') : badge('Désactivé', 'bad')}</td><td>${p.copies.length ? p.copies.map(esc).join(', ') : '—'}</td><td class="vp-tools">${p.crypt ? '' : btn('Chiffrer', 'pc-c:' + p.id, 'vp-small vp-primary')}${p.copies.length ? btn('Effacer la copie', 'pc-x:' + p.id, 'vp-small') : ''}</td></tr>`))}</section></div>`;
return {
  draw: () => { const [dir] = cur(); return `<div class="vp-app vp-fsapp"><header class="vp-hdr"><div class="vp-brand">${ico('folder', 20)}<b>Fichiers</b></div><span class="vp-org"><span>SRV-FICHIERS01</span></span></header><aside class="vp-side" aria-label="Dossiers"><div class="vp-nav-g"><span class="vp-nav-t">Dossiers partagés</span>${L.folders.map(d => `<button type="button" class="vp-nav${dir === d.id ? ' on' : ''}" data-vp="go:${d.id}">${ico('folder')}<span>${esc(d.name)}</span></button>`).join('')}</div>${!L.mods || L.mods.includes('postes') ? `<div class="vp-nav-g"><span class="vp-nav-t">Appareils</span><button type="button" class="vp-nav${dir === 'postes' ? ' on' : ''}" data-vp="go:postes">${ico('laptop')}<span>Ordinateurs portables</span></button></div>` : ''}</aside><div class="vp-body"><main class="vp-main" tabindex="-1">${S.note()}${view()}</main></div></div>`; },
  H: {
    'f-open': id => { X.act(L, 'file.open', { id }); S.go(X.FILES.find(f => f.id === id).dir + '/' + id); },
    'f-class': id => { const v = S.form().cls; if (S.act('file.class', { id, v })) { const f = X.FILES.find(x => x.id === id); S.tell(v === f.truth ? `Bien vu. ${f.why}` : 'Classement enregistré, mais relis les colonnes : peut-on retrouver quelqu\'un, même par recoupement ? Et que dit cette ligne de lui ?', v === f.truth ? 'ok' : 'warn'); } S.render(); },
    'f-del': id => S.ask('Supprimer cette copie ?', '<p>La liste à jour reste chez MailFlot. Cette copie de 2024 ne sert plus à rien.</p>', 'Supprimer', () => { if (S.act('file.del', { id }, 'Copie supprimée.')) L.ui.fs = 'com'; }),
    'p-rm': (dir, g) => { S.act('perm.remove', { dir, group: g }, `${esc(g)} n'a plus accès à ce dossier.`); S.render(); },
    'p-add': dir => { const f = S.form(); S.act('perm.add', { dir, group: f.grp, right: f.right }, 'Autorisation ajoutée.'); S.render(); },
    'pc-c': id => { S.act('pc.crypt', { id }, `Disque de ${esc(id)} chiffré, clé de récupération gardée par le service informatique.`); S.render(); },
    'pc-x': id => { S.act('pc.clean', { id }, 'Copie locale effacée. Le fichier d\'origine est sur le serveur.'); S.render(); },
  },
  CH: { fq: t => { S.local.fq = t.value; S.render(); }, bk: (t, dir) => { S.act('dir.backup', { dir, on: t.checked }, t.checked ? 'Dossier ajouté à la sauvegarde de nuit.' : 'Dossier retiré de la sauvegarde.'); S.render(); } },
};
});

// ===================================================================== 3. Téléservice de notification (simulation)
const STEPS = ['Type de notification', 'Organisme', 'À propos de la violation', 'Actions entreprises', 'Récapitulatif'];
X.mountCnil = (el, ctx) => shell(el, ctx, 'cn', TEL, 'accueil', S => {
const { L } = S;
const D = () => L.cnil || (L.cnil = { step: 0, type: '', ref: '', org: '', contact: '', nat: [], n: '', conseq: [], late: '', mes: [], persons: '' });
const TYPES = [['full', 'Notification complète', 'Tu réponds de façon définitive à toutes les questions.'], ['init', 'Notification initiale', 'Tu réponds avec ce que tu sais, et tu compléteras plus tard.'], ['comp', 'Notification complémentaire ou modifiée', 'Tu complètes une notification déjà déposée.']];
const keep = () => { const f = S.form(), d = D(); ['type', 'ref', 'org', 'contact', 'n', 'late', 'persons'].forEach(k => { if (f[k] !== undefined) d[k] = f[k]; }); ['nat', 'conseq', 'mes'].forEach(k => { if (f[k] !== undefined) d[k] = f[k]; }); };
const check = d => { const s = d.step; if (s === 0) { if (!d.type) return 'Choisis le type de notification.'; if (!L.breaches.some(b => b.id === d.ref)) return 'Choisis la violation concernée dans le registre interne.'; } if (s === 1) { if (U.words(d.org) < 1) return 'Indique le nom de l\'organisme responsable.'; if (!/@/.test(d.contact)) return 'Indique le courriel d\'une personne à contacter, par exemple celui de la DPO.'; } if (s === 2) { if (!d.nat.length) return 'Coche au moins une nature.'; if (!/^\d+$/.test(String(d.n).replace(/\s/g, ''))) return 'Indique un nombre de personnes, même approximatif.'; if (!d.conseq.length) return 'Décris au moins une conséquence probable (art. 33.3 c).'; } if (s === 3) { if (!d.mes.length) return 'Indique au moins une mesure prise ou prévue (art. 33.3 d).'; if (!d.persons) return 'Précise si les personnes sont ou seront informées.'; } return ''; };
function body() {
  const d = D();
  if (S.route() === 'recepisse') { const all = L.breaches.flatMap(b => (b.cnil ? [b.cnil] : []).concat(b.comp || []).map(r => [b, r])).sort((a, b) => b[1].t - a[1].t); return `<div class="vp-tel-ok">${ico('check', 34)}<h2>Notification déposée</h2>${all.slice(0, 1).map(([b, r]) => `<p>Récépissé <b class="vp-mono">${r.no}</b>, le ${U.fmt(r.t)}, pour la violation ${b.id}.</p>`).join('')}<p class="vp-help">Garde ce numéro : il servira pour une notification complémentaire. Ceci est une simulation, rien n'a été transmis à la CNIL.</p><div class="vp-actions vp-ctr">${btn('Nouvelle notification', 'new')}</div></div>`; }
  const s = d.step, b = L.breaches.find(x => x.id === d.ref);
  const F = [
    () => `${group('Type de notification', '', TYPES.map(([k, l, h]) => radio('type', l, d.type === k, k, h)).join(''))}${sel('ref', 'Violation concernée (référence du registre interne)', [['', '— Choisir —']].concat(L.breaches.map(x => [x.id, `${x.id} · ${x.t}`])), d.ref)}`,
    () => `${inp('org', 'Nom de l\'organisme (responsable de traitement)', d.org)}${inp('contact', 'Personne à contacter : courriel', d.contact, 'Le délégué à la protection des données, ou un autre point de contact.')}`,
    () => `${group('Nature de la violation', '', X.NATURES.map(([k, l, h]) => chk('nat', l, d.nat.includes(k), k, h)).join(''))}${inp('n', 'Nombre approximatif de personnes concernées', d.n, '', 'inputmode="numeric"')}${group('Conséquences probables pour les personnes', '', X.CONSEQ.map(([k, l]) => chk('conseq', l, d.conseq.includes(k), k)).join(''))}${b && b.aware != null && L.now - b.aware > 4320 ? ta('late', 'Motifs du retard (plus de 72 heures)', d.late, 2) : ''}`,
    () => `${group('Mesures prises ou envisagées', '', X.BMEAS.filter(m => m[0] !== 'cacher').map(([k, l]) => chk('mes', l, d.mes.includes(k), k)).join(''))}${group('Information des personnes concernées', '', [['oui', 'Elles ont été ou vont être informées'], ['non', 'Elles ne seront pas informées : le risque n\'est pas élevé'], ['nsp', 'Pas encore déterminé']].map(([k, l]) => radio('persons', l, d.persons === k, k)).join(''))}`,
    () => `<dl class="vp-dl"><dt>Type</dt><dd>${X.lbl(TYPES, d.type)}</dd><dt>Violation</dt><dd>${esc(d.ref)}</dd><dt>Organisme</dt><dd>${esc(d.org)}</dd><dt>Contact</dt><dd>${esc(d.contact)}</dd><dt>Nature</dt><dd>${d.nat.map(k => X.lbl(X.NATURES, k)).join(', ')}</dd><dt>Personnes</dt><dd>${esc(d.n)}</dd><dt>Conséquences</dt><dd>${d.conseq.map(k => X.lbl(X.CONSEQ, k)).join(' ; ')}</dd><dt>Mesures</dt><dd>${d.mes.map(k => X.lbl(X.BMEAS, k)).join(' ; ')}</dd></dl>`,
  ];
  return `<h1 class="vp-tel-t">Notification d'une violation de données personnelles</h1><p class="vp-help">${STEPS.length} étapes pour finaliser votre notification</p><ol class="vp-tel-s">${STEPS.map((t, i) => `<li class="${i === s ? 'on' : i < s ? 'ok' : ''}" ${i === s ? 'aria-current="step"' : ''}><b>${i + 1}</b><span>${t}</span></li>`).join('')}</ol>${S.note()}<section class="vp-tel-f"><h2>${STEPS[s]}</h2><div class="vp-form">${F[s]()}</div><div class="vp-actions">${s ? btn('Étape précédente', 'prev') : ''}${s < 4 ? btn('Étape suivante', 'next', 'vp-primary') : btn('Déposer la notification', 'send', 'vp-primary')}</div></section>`;
}
return {
  draw: () => `<div class="vp-tel"><header class="vp-tel-h"><b>Téléservice de notification</b><span>Simulation d'entraînement : aucune donnée n'est transmise</span></header><main class="vp-main">${body()}</main></div>`,
  H: {
    next: () => { keep(); const e = check(D()); if (e) S.tell(e, 'err'); else { S.msg = null; D().step++; S.top = true; } S.render(); S.ctx.changed(); },
    prev: () => { keep(); S.msg = null; D().step--; S.render(); },
    send: () => { const d = D(); if (S.act('cnil.send', { ref: d.ref, type: d.type, n: String(d.n).replace(/\s/g, ''), nat: d.nat, conseq: d.conseq, mes: d.mes, contact: d.contact, persons: d.persons, late: d.late })) S.go('recepisse'); else S.render(); },
    new: () => { L.cnil = null; S.go('accueil'); },
  },
};
});
// ===================================================================== 4. Intranet, vu par un salarié
X.mountIntranet = (el, ctx) => shell(el, ctx, 'in', 'intranet.aurora.local', 'accueil', S => {
const { L } = S;
const TABS = [['accueil', 'Actualités'], ['charte', 'Charte informatique'], ['reflexes', 'Les bons réflexes'], ['signaler', 'Signaler un problème'], ['droits', 'Mes données chez Aurora']];
const CAS = [
  ['J\'ai envoyé un fichier à la mauvaise personne', 'Appelle le 5555 tout de suite. Ne renvoie pas un deuxième courriel dans la panique : le support te dira quoi demander au destinataire.'],
  ['J\'ai perdu mon téléphone ou mon portable', 'Appelle le 5555, même la nuit : l\'appareil peut être bloqué à distance. Dis ce qu\'il contenait.'],
  ['Un client me demande ce qu\'on sait sur lui', 'Prends son nom et son moyen de contact, et transmets le jour même à dpo@aurora-sport.fr. Ne réponds pas toi-même.'],
  ['Je veux créer une petite liste de clients', 'Parles-en à la DPO avant : il existe peut-être déjà un outil prévu pour cela.'],
  ['Quelqu\'un se présente comme « la CNIL » au téléphone', 'Ne donne rien. Note le nom et le numéro, et préviens la DPO. Un contrôle suit une procédure officielle.'],
];
const V = {
  accueil: () => { const news = L.sups.map(s => `<article class="vp-news"><small>${X.lbl(X.FORMATS, s.format)} · ${X.lbl(X.PUBLICS, s.pub)}</small><h3>${esc(s.title || 'Sans titre')}</h3><ul>${s.gest.map(g => `<li>${esc(X.lbl(X.GESTES, g))}</li>`).join('')}</ul></article>`); return h1('Bonjour !', 'Le site interne, tel que le voient tes collègues. Ce que tu publies dans l\'outil apparaît ici.') + (L.charte.pub ? note('<b>Nouvelle charte informatique.</b> Elle s\'applique à tous et s\'ouvre dans l\'onglet voisin.', 'ok') : '') + (news.join('') || '') + `<article class="vp-news"><small>Vie du club</small><h3>Tournoi de janvier : on recherche des bénévoles</h3><p>Le planning est affiché à l'accueil du stade.</p></article><article class="vp-news"><small>Informatique</small><h3>Coupure de l'imprimante du deuxième étage, mardi de 12 h à 13 h</h3><p>Celle du premier reste disponible.</p></article>`; },
  charte: () => h1('Charte informatique', 'Chapitre « Données personnelles »') + (L.charte.pub ? card('Règles en vigueur', `<ol class="vp-must">${X.CHARTE.filter(c => L.charte.on.includes(c[0])).map(c => `<li>${esc(c[1])}</li>`).join('')}</ol><p class="vp-help">Annexée au règlement intérieur après consultation du CSE.</p>`) : note('Ce chapitre n\'est pas encore publié. La version actuelle de la charte date de 2016 et ne parle pas des données personnelles.', 'warn')),
  reflexes: () => h1('Les bons réflexes', 'Clique sur la situation qui te ressemble.') + CAS.map(([q, a]) => `<details class="vp-aide"><summary>${q}</summary><p>${a}</p></details>`).join(''),
  signaler: () => h1('Signaler un problème', 'Perte, vol, erreur d\'envoi, doute : mieux vaut dix alertes pour rien qu\'une alerte trop tardive.') + card('Message au 5555', `${ta('txt', 'Que s\'est-il passé ?', '', 3, 'Quoi, où, quand. Pas de mot de passe, pas de donnée sensible.')}<div class="vp-actions">${btn('Envoyer', 'send', 'vp-primary')}</div>`) + ((L.alerts || []).length ? card('Mes signalements', table(['Date', 'Message'], L.alerts.map(a => `<tr><td class="vp-mono">${U.fmt(a.t)}</td><td>${esc(a.txt)}</td></tr>`))) : ''),
  droits: () => h1('Mes données chez Aurora', 'Un salarié est aussi une personne concernée. Voici ce que l\'employeur traite à ton sujet, d\'après le registre.') + card('Traitements qui te concernent', table(['But', 'Conservation', 'Qui y accède'], L.fiches.filter(f => f.pers.includes('sal')).map(f => `<tr><td><b>${esc(f.name)}</b><br><small>${esc(f.fin)}</small></td><td>${U.months(f.n)}</td><td>${f.dest.map(d => X.lbl(X.DEST, d)).join(', ')}</td></tr>`))) + note('Pour consulter ou corriger tes données : dpo@aurora-sport.fr. Réponse sous un mois. Tu peux aussi t\'adresser à la CNIL.'),
};
return { draw: r => `<div class="vp-intra"><header class="vp-intra-h"><b>Intranet Aurora</b><nav aria-label="Rubriques">${TABS.map(([k, l]) => `<button type="button" class="vp-tab${r === k ? ' on' : ''}" data-vp="go:${k}" ${r === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav></header><main class="vp-main">${S.note()}${(V[r] || V.accueil)()}</main></div>`, H: { send: () => { S.act('post.report', { txt: S.form().txt }, 'Merci. Léa te rappelle dans les cinq minutes.'); S.render(); } } };
});
// ===================================================================== 5. Site public, vu par un visiteur
X.mountSite = (el, ctx) => shell(el, ctx, 'web', 'www.aurora-sport.fr', 'accueil', S => {
const { L } = S;
const FAKE = { mail: 'zoe.visiteuse@exemple.fr', prenom: 'Zoé', naiss: '04/05/2015', adr: '1 rue des Essais, Villefictive', tel: '06 00 00 00 99', enf: 'Milo Visiteur', urg: 'Zoé Visiteuse, 06 00 00 00 99', all: 'Aucune', rel: 'Je ne souhaite pas répondre', sante: '2 00 00 00 000 000', metier: 'Boulangère', nom: 'Zoé Visiteuse', anniv: 'Mai', sit: 'Célibataire', rev: 'Entre 1 500 et 2 000 €', id: 'carte-identite.jpg' };
const pages = () => Object.keys(L.forms).filter(k => !L.formsOnly || L.formsOnly.includes(k));
// la page reprend exactement les réglages du formulaire : champs, case, information
function page(k) {
  const f = L.forms[k], F = X.FORMS[k], w = (L.web || {})[k], v = S.local[k] || {};
  if (!f) return note('Cette page n\'existe pas.', 'err');
  return `<div class="vp-grid2"><section class="vp-card"><div class="vp-card-b"><h2>${F.t}</h2><p class="vp-help">Les champs marqués * sont obligatoires.</p><div class="vp-form">${F.fields.filter(([id]) => f.st[id] !== 'off').map(([id, l]) => inp('v-' + id, esc(l) + (f.st[id] === 'req' ? ' *' : ' (facultatif)'), v[id] || '')).join('')}<label class="vp-chk"><input type="checkbox" name="agree" value="1" ${S.local['a' + k] == null ? (f.pre ? 'checked' : '') : S.local['a' + k] ? 'checked' : ''}><span>${f.sep ? esc(F.check) : `J'accepte les conditions générales du site, qui comprennent : « ${esc(F.check)} »`}</span></label></div>
  <div class="vp-actions">${btn('Remplir avec un visiteur fictif', 'fake:' + k, 'vp-ghost')}${btn(F.cta, 'submit:' + k, 'vp-primary')}</div>
  <div class="vp-prev-n">${f.men.length ? f.men.map(m => `<span>${X.lbl(X.MENTIONS, m)}</span>`).join('') : '<em>Aucune information sur l\'usage des données.</em>'}</div></div></section>
  ${card('Ce qu\'Aurora vient de recevoir', w ? `${table(['Champ', 'Valeur reçue'], F.fields.filter(([id]) => w.v[id]).map(([id, l]) => `<tr><td>${esc(l)}</td><td>${esc(w.v[id])}</td></tr>`))}<p>Accord : ${w.agree ? badge('Case cochée', f.pre ? 'warn' : 'ok') : badge('Case non cochée', 'n')}</p>${note(w.clean ? 'Uniquement des données utiles, et une personne informée.' : f.pre && w.agree ? 'La case était cochée d\'avance : impossible de prouver que Zoé a voulu dire oui.' : 'Mets-toi à la place de Zoé : aurais-tu envie de donner tout cela ?', w.clean ? 'ok' : 'warn')}` : '<p class="vp-help">Remplis la page comme un visiteur, puis valide : le contenu reçu s\'affiche ici.</p>')}</div>`;
}
// politique de confidentialité produite à partir du registre : seuls les traitements qui concernent le public
function policy() {
  const pub = L.fiches.filter(f => f.pers.some(p => ['cli', 'abo', 'enf', 'par', 'vis', 'cand'].includes(p)) || f.status === 'Brouillon' && f.pers.length);
  return h1('Protection de vos données', 'Aurora Sport vous dit ce qu\'elle fait de vos données. Cette page est produite à partir du registre : une fiche juste donne une information juste.')
    + pub.map(f => card(esc(f.name), `<p>${esc(f.fin || 'But à préciser.')}</p><dl class="vp-dl"><dt>Ce que nous utilisons</dt><dd>${f.data.concat(f.sens).length ? f.data.map(d => X.lbl(X.DATA, d)).concat(f.sens.map(d => X.lbl(X.SENS, d))).join(' ; ') : 'À préciser'}</dd><dt>Ce qui nous y autorise</dt><dd>${f.base ? X.lbl(X.BASES, f.base) : 'À préciser'}</dd><dt>Durée</dt><dd>${f.n === '' ? 'À préciser' : `${U.months(f.n)} ${f.from ? X.lbl(X.FROM, f.from) : ''}`}</dd></dl>`)).join('')
    + card('Vos droits', '<p>Vous pouvez demander l\'accès à vos données, leur correction ou leur effacement, vous opposer à un usage, ou retirer votre accord. Écrivez à <b>dpo@aurora-sport.fr</b> : nous répondons sous un mois. Vous pouvez aussi adresser une réclamation à la CNIL.</p>');
}
const home = () => `<section class="vp-hero"><small>Club omnisports</small><h2>Du terrain à la tribune, tout Aurora est ici.</h2><div class="vp-actions">${pages().map(k => btn(X.FORMS[k].t, 'go:' + k)).join('')}</div></section><div class="vp-grid2">${card('Prochain match', '<p>Samedi à 18 h, stade Aurora. Ouverture des portes à 16 h 30.</p>')}${card('Boutique', '<p>Les maillots floqués sont prêts en trois jours.</p>')}</div>`;
return {
  draw: r => `<div class="vp-intra vp-site"><header class="vp-intra-h"><b>Aurora Sport</b><nav aria-label="Rubriques"><button type="button" class="vp-tab${r === 'accueil' ? ' on' : ''}" data-vp="go:accueil">Accueil</button>${pages().map(k => `<button type="button" class="vp-tab${r === k ? ' on' : ''}" data-vp="go:${k}">${{ news: 'Lettre d\'information', stages: 'Stages d\'été', fid: 'Carte de fidélité' }[k]}</button>`).join('')}<button type="button" class="vp-tab${r === 'donnees' ? ' on' : ''}" data-vp="go:donnees">Protection des données</button></nav></header><main class="vp-main">${S.note()}${r === 'donnees' ? policy() : X.FORMS[r] ? page(r) : home()}</main></div>`,
  H: {
    fake: k => { S.local['a' + k] = (S.form().agree || []).length > 0; S.local[k] = Object.assign({}, FAKE); S.render(); },
    submit: k => { const f = S.form(), v = {}; X.FORMS[k].fields.forEach(([id]) => { if (f['v-' + id]) v[id] = f['v-' + id]; }); S.local[k] = v; S.local['a' + k] = (f.agree || []).length > 0; S.act('web.submit', { k, v, agree: S.local['a' + k] }, 'Formulaire envoyé.'); S.render(); },
  },
};
});
})(typeof window !== 'undefined' ? window : globalThis);
