/* Uptime · Intune — mini-jeux propres au cours : verdict de conformité, résolution d'une affectation (inclusions, exclusions,
   filtres), règle de groupe dynamique évaluée en direct, planification d'anneaux de mises à jour, codes de sortie des scripts
   de correction. Chacun appelle solve() quand l'objectif pédagogique est atteint. */
(function (G) {
'use strict';
const K = G.GAMEKIT; const { esc, rounds } = K; const INT = G.INT;
const btn = (label, attrs, cls) => `<button type="button" class="in-g-b ${cls || ''}" ${attrs || ''}>${label}</button>`;
const pick = (b, r, done, ok, why) => b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t || b.dataset.done) return; b.dataset.done = 1; b.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (x.dataset.k === String(ok)) x.classList.add('in-g-good'); }); if (t.dataset.k !== String(ok)) t.classList.add('in-g-bad'); done(t.dataset.k === String(ok), why); });

// ----------------------------------------------------------------- 1. Conforme, en période de grâce ou non conforme ?
const CP_ROUNDS = [
  { dev: 'AUR-LT-0166 · Windows 11 24H2 (10.0.26100) · BitLocker XTS-AES 256 · démarrage sécurisé · pare-feu actif · Defender à jour', pol: 'WIN - Conformité Aurora 2027 · délai de grâce 3 jours', since: '—', a: 'ok', w: 'Tous les paramètres sont respectés : <b>conforme</b>. C\'est l\'état que lit l\'accès conditionnel pour accorder l\'accès.' },
  { dev: 'AUR-LT-0131 · Windows 11 23H2 (10.0.22631) · tout le reste conforme', pol: 'Version minimale 10.0.26100 · délai de grâce 3 jours', since: 'Non conforme depuis 1 jour', a: 'grace', w: 'La version est trop ancienne, mais l\'action « marquer non conforme » attend 3 jours : le poste est <b>dans la période de grâce</b>, encore traité comme conforme par l\'accès conditionnel. C\'est le temps laissé au profil de mise à jour des fonctionnalités.' },
  { dev: 'AUR-LT-0163 · protection en temps réel désactivée', pol: 'Exiger la protection en temps réel · délai de grâce 3 jours', since: 'Non conforme depuis 4 jours', a: 'ko', w: 'Le délai de 3 jours est écoulé : <b>non conforme</b>. Lundi, Camille sera bloquée sur Office 365 ; le Service Desk doit réactiver la protection (ou trouver le logiciel qui la coupe).' },
  { dev: 'AUR-LT-0188 · dernière synchronisation il y a 41 jours · conforme lors du dernier rapport', pol: 'Période de validité de l\'état de conformité : 14 jours', since: '—', a: 'ko', w: 'Un appareil qui ne remonte plus son état depuis plus que la <b>période de validité</b> devient non conforme, quels que soient ses réglages. Un état de conformité est une photo datée, pas une vérité permanente.' },
  { dev: 'AUR-LT-0104 · cogéré avec Configuration Manager · aucune stratégie de conformité ne le cible', pol: 'Paramètre du locataire : appareils sans stratégie = <b>Non conforme</b>', since: '—', a: 'ko', w: 'Avec ce paramètre (secureByDefault), un appareil oublié par les affectations est <b>non conforme</b>. Réglé sur « Conforme », il passerait l\'accès conditionnel sans avoir jamais été vérifié.' },
  { dev: 'AUR-BIL-06 · pare-feu désactivé sur les 3 profils (corrigé ce matin sur le poste)', pol: 'Exiger un pare-feu actif · le poste ne s\'est pas resynchronisé', since: 'Non conforme depuis 5 jours', a: 'ko', w: 'Intune juge sur le <b>dernier état remonté</b>. Tant que le kiosque ne s\'est pas synchronisé (PushLaunch, bouton Synchroniser), il reste non conforme, même réparé.' },
];
G.GAMES.intCompliance = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || CP_ROUNDS, (b, r, done) => {
  b.innerHTML = `<div class="in-g"><div class="in-g-card"><p><b>Appareil</b><span>${esc(r.dev)}</span></p><p><b>Règle</b><span>${r.pol}</span></p><p><b>Historique</b><span>${esc(r.since)}</span></p></div><div class="in-g-row">${btn('Conforme', 'data-k="ok"', 'in-g-ok')}${btn('Dans la période de grâce', 'data-k="grace"', 'in-g-warn')}${btn('Non conforme', 'data-k="ko"', 'in-g-err')}</div></div>`;
  pick(b, r, done, r.a, r.w);
}, solve, o.intro || 'Pour chaque appareil, donne l\'état de conformité qu\'Intune calcule <b>aujourd\'hui</b>.');

// ----------------------------------------------------------------- 2. L'appareil reçoit-il la stratégie ?
const ASG_ROUNDS = [
  { asg: ['Inclure : GRP-INT-Postes-Windows (appareils dynamique)', 'Exclure : GRP-INT-Pilote (appareils affectés)'], dev: 'AUR-LT-0142 (poste de Quentin, membre du pilote)', a: 'no', w: 'Deux groupes d\'<b>appareils</b> : l\'exclusion l\'emporte toujours sur l\'inclusion. Le poste pilote ne reçoit pas l\'anneau de production.' },
  { asg: ['Inclure : GRP-INT-Utilisateurs-Siege (utilisateurs)', 'Exclure : GRP-INT-Billetterie (appareils)'], dev: 'AUR-LT-0166 (Sarah, utilisatrice du siège)', a: 'yes', w: 'Sarah est incluse par son compte ; son portable n\'est pas un kiosque. Mais retiens le piège : Microsoft déconseille de mélanger inclusion d\'utilisateurs et exclusion d\'appareils, dont le résultat dépend de qui est connecté.' },
  { asg: ['Inclure : Tous les appareils', 'Filtre (inclure) : device.deviceName -startsWith "AUR-BIL"'], dev: 'AUR-LT-0207 (portable du Service Desk)', a: 'no', w: 'Le filtre en mode <b>inclure</b> ne garde que les appareils qui correspondent : 0207 ne commence pas par AUR-BIL, il est écarté au moment de l\'évaluation.' },
  { asg: ['Inclure : GRP-INT-Billetterie (dynamique, [OrderID]:BILLETTERIE)'], dev: 'Kiosque neuf importé dans Autopilot avec la balise BILLETTERIE, pas encore démarré', a: 'yes', w: 'L\'objet d\'appareil Entra existe dès l\'import Autopilot, avec [OrderID]:BILLETTERIE dans ses PhysicalIds : le groupe dynamique le contient avant même le premier démarrage. C\'est ce qui permet au profil Autopilot de s\'appliquer à l\'OOBE.' },
  { asg: ['Inclure : GRP-INT-Postes-Windows', 'Filtre (exclure) : device.manufacturer -eq "LENOVO"'], dev: 'AUR-BIL-03 (Lenovo ThinkCentre M70q)', a: 'no', w: 'Filtre en mode <b>exclure</b> : tout ce qui correspond est retiré. Le kiosque Lenovo ne reçoit pas la stratégie.' },
  { asg: ['Inclure : GRP-INT-Siege (dynamique : displayName -startsWith "AUR-LT")'], dev: 'Portable renommé « LAPTOP-7GQ2 » par un utilisateur administrateur local', a: 'no', w: 'La règle porte sur le nom : renommé, le poste sort du groupe et perd ses stratégies. Un nom n\'est pas une identité : préfère la balise Autopilot, que l\'utilisateur ne peut pas changer.' },
];
G.GAMES.intAssign = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || ASG_ROUNDS, (b, r, done) => {
  b.innerHTML = `<div class="in-g"><div class="in-g-card"><p><b>Affectation</b><span>${r.asg.map(x => `<i class="in-g-chip">${esc(x)}</i>`).join(' ')}</span></p><p><b>Appareil</b><span>${esc(r.dev)}</span></p></div><div class="in-g-row">${btn('Reçoit la stratégie', 'data-k="yes"', 'in-g-ok')}${btn('Ne la reçoit pas', 'data-k="no"', 'in-g-err')}</div></div>`;
  pick(b, r, done, r.a, r.w);
}, solve, o.intro || 'Inclusions, exclusions et filtres : décide si l\'appareil reçoit la stratégie.');

// ----------------------------------------------------------------- 3. Règle de groupe dynamique, évaluée en direct
const DEVS = [
  { n: 'AUR-LT-0142', os: 'Windows', own: 'Company', ids: ['[OrderID]:SIEGE'], mod: 'ThinkPad T14 Gen 5' },
  { n: 'AUR-LT-0177', os: 'Windows', own: 'Company', ids: ['[OrderID]:SIEGE'], mod: 'EliteBook 840 G11' },
  { n: 'AUR-LT-0104', os: 'Windows', own: 'Company', ids: ['[GID]:g:8a21'], mod: 'Latitude 7450' },
  { n: 'AUR-BIL-01', os: 'Windows', own: 'Company', ids: ['[OrderID]:BILLETTERIE'], mod: 'ThinkCentre M70q Gen 5' },
  { n: 'AUR-BIL-06', os: 'Windows', own: 'Company', ids: ['[OrderID]:BILLETTERIE'], mod: 'ThinkCentre M70q Gen 5' },
  { n: '5CG5194KQ2', os: 'Windows', own: 'Company', ids: ['[OrderID]:SIEGE'], mod: 'EliteBook 840 G11' },
  { n: 'iPhone de Karim', os: 'IPhone', own: 'Company', ids: [], mod: 'iPhone 16' },
  { n: 'PC-PERSO-HUGO', os: 'Windows', own: 'Personal', ids: [], mod: 'Surface Laptop 6' },
];
const RULE_GOALS = [
  { t: 'Tous les appareils Autopilot du siège, y compris le portable pas encore démarré (5CG5194KQ2)', want: ['AUR-LT-0142', 'AUR-LT-0177', '5CG5194KQ2'] },
  { t: 'Les kiosques de billetterie, et rien d\'autre', want: ['AUR-BIL-01', 'AUR-BIL-06'] },
  { t: 'Tous les PC Windows d\'entreprise (pas les appareils personnels, pas l\'iPhone)', want: ['AUR-LT-0142', 'AUR-LT-0177', 'AUR-LT-0104', 'AUR-BIL-01', 'AUR-BIL-06', '5CG5194KQ2'] },
];
const PROPS = [['device.devicePhysicalIds', 'any'], ['device.displayName', 's'], ['device.deviceOSType', 's'], ['device.deviceOwnership', 's'], ['device.deviceModel', 's']];
G.GAMES.intDynRule = (el, o = {}, solve = () => {}) => {
  let gi = 0; const st = { p: 'device.displayName', op: '-startsWith', v: 'AUR', p2: '', op2: '-eq', v2: '' };
  el.innerHTML = `<div class="in-g"><p class="in-g-p"></p><div class="in-g-rb"></div><pre class="in-g-rule" aria-live="polite"></pre><ul class="in-g-devs"></ul><div class="in-g-res" aria-live="polite"></div></div>`;
  const P = el.querySelector('.in-g-p'), RB = el.querySelector('.in-g-rb'), RU = el.querySelector('.in-g-rule'), DV = el.querySelector('.in-g-devs'), RES = el.querySelector('.in-g-res');
  const sel = (k, v, opts) => `<select data-k="${k}" class="in-g-sel" aria-label="${k}">${opts.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  const clause = (p, op, v) => { if (!p) return ''; if (/PhysicalIds/.test(p)) return `(${p} -any (_ -eq "${v}"))`; return `(${p} ${op} "${v}")`; };
  const rule = () => [clause(st.p, st.op, st.v), st.p2 ? clause(st.p2, st.op2, st.v2) : ''].filter(Boolean).join(' -and ');
  const draw = () => {
    const g = RULE_GOALS[gi];
    P.innerHTML = `Objectif ${gi + 1} / ${RULE_GOALS.length} : <b>${esc(g.t)}</b>`;
    RB.innerHTML = `<div class="in-g-row">${sel('p', st.p, PROPS.map(x => x[0]))}${/PhysicalIds/.test(st.p) ? '<span class="in-g-op">-any (_ -eq …)</span>' : sel('op', st.op, ['-eq', '-ne', '-startsWith', '-contains'])}<input data-k="v" class="in-g-in" value="${esc(st.v)}" aria-label="Valeur"></div><div class="in-g-row"><span class="in-g-op">-and</span>${sel('p2', st.p2, [''].concat(PROPS.map(x => x[0])))}${st.p2 ? (/PhysicalIds/.test(st.p2) ? '<span class="in-g-op">-any (_ -eq …)</span>' : sel('op2', st.op2, ['-eq', '-ne', '-startsWith', '-contains'])) + `<input data-k="v2" class="in-g-in" value="${esc(st.v2)}" aria-label="Valeur 2">` : '<small>(clause facultative)</small>'}</div>`;
    const r = rule(); RU.textContent = r;
    let ast = null, err = '';
    try { ast = INT.rules.parseRule(r); } catch (e) { err = e.message; }
    const hits = ast ? DEVS.filter(d => INT.rules.evalRule(ast, p => ({ devicephysicalids: d.ids, displayname: d.n, deviceostype: d.os, deviceownership: d.own, devicemodel: d.mod })[p.toLowerCase().replace(/^device\./, '')])).map(d => d.n) : [];
    DV.innerHTML = DEVS.map(d => `<li class="${hits.includes(d.n) ? 'on' : ''}${g.want.includes(d.n) ? ' want' : ''}"><b>${esc(d.n)}</b><small>${esc(d.os)} · ${esc(d.own)} · ${esc(d.ids.join(' ') || 'aucun PhysicalId')}</small></li>`).join('');
    const good = !err && hits.length === g.want.length && g.want.every(n => hits.includes(n));
    RES.className = 'in-g-res ' + (good ? 'in-g-good' : err ? 'in-g-bad' : '');
    RES.innerHTML = err ? `Règle invalide : ${esc(err)}` : good ? (gi < RULE_GOALS.length - 1 ? `<b>Exact.</b> ${hits.length} membre(s), ni plus ni moins. ${btn('Objectif suivant', 'data-next="1"')}` : '<b>Bravo.</b> Les trois groupes sont justes : balise Autopilot pour le cycle de vie, type et propriété pour le périmètre. Un nom d\'appareil se change, une balise [OrderID] non.') : `${hits.length} membre(s) — les appareils encadrés sont ceux qu'il faut atteindre.`;
    if (good && gi === RULE_GOALS.length - 1) solve(1);
  };
  el.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.k; if (!k) return; st[k] = e.target.value; if (k === 'p' && /PhysicalIds/.test(st.p)) st.v = '[OrderID]:'; if (k === 'p2' && /PhysicalIds/.test(st.p2)) st.v2 = '[OrderID]:'; draw(); });
  el.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.k; if (k === 'v' || k === 'v2') { st[k] = e.target.value; const pos = e.target.selectionStart; draw(); const n = el.querySelector(`[data-k="${k}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { /* champ sans sélection */ } } } });
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { gi++; draw(); } });
  draw();
};

// ----------------------------------------------------------------- 4. Planifier les anneaux du Patch Tuesday
G.GAMES.intRings = (el, o = {}, solve = () => {}) => {
  const st = { pq: 3, pd: 7, pg: 3, rq: 0, rd: 3, rg: 7 }; let solved = false;
  const DAY0 = Date.UTC(2027, 0, 12); const fmt = n => { const d = new Date(DAY0 + n * 86400000); return d.getUTCDate() + ' ' + ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][d.getUTCMonth()]; };
  el.innerHTML = `<div class="in-g"><p class="in-g-p">Mardi 12 janvier 2027, Patch Tuesday. Règles de Karim : le <b>pilote</b> a installé au plus tard à J+3 ; la <b>production</b> ne commence pas avant que le pilote ait eu 4 jours pour remonter un problème, et <b>tout le parc</b> est à jour au plus tard à J+14 (échéance + période de grâce comprises).</p><div class="in-g-rings"></div><div class="in-g-tl" aria-hidden="true"></div><div class="in-g-res" aria-live="polite"></div></div>`;
  const R = el.querySelector('.in-g-rings'), TL = el.querySelector('.in-g-tl'), RES = el.querySelector('.in-g-res');
  const rng = (k, l, max) => `<label class="in-g-rng"><span>${l} <b>${st[k]} j</b></span><input type="range" min="0" max="${max}" value="${st[k]}" data-k="${k}"></label>`;
  const draw = () => {
    R.innerHTML = `<fieldset class="in-g-fs"><legend>Anneau 1 · Pilote DSI</legend>${rng('rq', 'Report qualité', 30)}${rng('rd', 'Échéance', 30)}${rng('rg', 'Grâce', 7)}</fieldset><fieldset class="in-g-fs"><legend>Anneau 2 · Production</legend>${rng('pq', 'Report qualité', 30)}${rng('pd', 'Échéance', 30)}${rng('pg', 'Grâce', 7)}</fieldset>`;
    const pilotEnd = st.rq + Math.max(st.rd, st.rg), prodStart = st.pq, prodEnd = st.pq + Math.max(st.pd, st.pg);
    const bar = (s, e, cls, lab) => `<div class="in-g-bar ${cls}" style="left:${s / 21 * 100}%;width:${Math.max(2, (Math.min(e, 21) - s) / 21 * 100)}%">${lab}</div>`;
    TL.innerHTML = `<div class="in-g-axis">${[0, 3, 7, 14, 21].map(n => `<i style="left:${n / 21 * 100}%">J+${n}<small>${fmt(n)}</small></i>`).join('')}</div><div class="in-g-lane">${bar(st.rq, pilotEnd, 'p', 'Pilote')}</div><div class="in-g-lane">${bar(prodStart, prodEnd, 'r', 'Production')}</div>`;
    const errs = [];
    if (pilotEnd > 3) errs.push(`le pilote peut encore repousser jusqu'à J+${pilotEnd} (${fmt(pilotEnd)})`);
    if (prodStart < st.rq + 4) errs.push(`la production démarre à J+${prodStart}, avant que le pilote ait eu 4 jours de recul`);
    if (prodEnd > 14) errs.push(`le dernier poste de production peut attendre J+${prodEnd} (${fmt(prodEnd)})`);
    RES.className = 'in-g-res ' + (errs.length ? '' : 'in-g-good');
    RES.innerHTML = errs.length ? 'Pas encore : ' + errs.join(' ; ') + '.' : `<b>Plan valide.</b> Pilote à jour au ${fmt(pilotEnd)}, production entre le ${fmt(prodStart)} et le ${fmt(prodEnd)}. C'est le schéma de la mission 6 : report 0 et échéance 2 pour le pilote, report 7 et échéance 5 pour la production.`;
    if (!errs.length && !solved) { solved = true; solve(1); }
  };
  el.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.k; if (!k) return; st[k] = +e.target.value; const v = e.target.closest('label').querySelector('b'); if (v) v.textContent = st[k] + ' j'; const keep = k; draw(); const n = el.querySelector(`[data-k="${keep}"]`); if (n) n.focus(); });
  draw();
};

// ----------------------------------------------------------------- 5. La correction va-t-elle s'exécuter ?
const EXIT_ROUNDS = [
  { code: '$s = Get-Service Spooler\nif ($s.Status -ne \'Running\') { Write-Output "KO"; exit 1 }\nWrite-Output "OK"; exit 0', state: 'Spouleur arrêté', a: 'yes', w: 'La détection sort avec <b>1</b> : Intune considère qu\'il y a un problème et lance le script de correction, puis relance la détection pour vérifier.' },
  { code: 'if ((Get-Service Spooler).Status -eq \'Running\') { exit 0 } else { Write-Output "Spouleur arrete"; exit 0 }', state: 'Spouleur arrêté', a: 'no', w: 'C\'est le bogue d\'Ondalis : les deux branches sortent avec <b>0</b>. Pour Intune, « 0 » veut dire « tout va bien » : la correction ne part jamais, quel que soit le texte écrit.' },
  { code: '$age = (Get-MpComputerStatus).AntivirusSignatureAge\nif ($age -gt 3) { exit 1 }', state: 'Renseignements vieux de 6 jours', a: 'yes', w: '6 > 3 : <b>exit 1</b>, la correction (par exemple <code>Update-MpSignature</code>) s\'exécute.' },
  { code: 'Get-Service Spooler | Where-Object Status -ne \'Running\'\n# pas d\'exit explicite', state: 'Spouleur arrêté', a: 'no', w: 'Sans <code>exit</code>, PowerShell termine avec 0 même si la commande affiche quelque chose. Une détection doit <b>toujours</b> décider explicitement de son code de sortie.' },
  { code: 'Write-Output "Mot de passe admin local : $pw"\nexit 1', state: 'Détection d\'un compte local', a: 'yes', w: 'La correction s\'exécutera (exit 1)… mais la sortie de la détection remonte dans Intune et s\'affiche dans le portail (2 048 caractères conservés) : <b>n\'y écris jamais de secret</b>.' },
  { code: 'if (Test-Path "C:\\Program Files\\Aurora\\Guichet\\Guichet.exe") { exit 0 }\nexit 1', state: 'Guichet installé, script affecté en « détection seule » (correction désactivée)', a: 'no', w: 'Le poste est sain (exit 0), et de toute façon l\'affectation n\'exécute pas la correction : on obtient un <b>rapport</b>, utile pour mesurer avant d\'agir.' },
];
G.GAMES.intExit = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || EXIT_ROUNDS, (b, r, done) => {
  b.innerHTML = `<div class="in-g"><pre class="in-g-code">${esc(r.code)}</pre><p class="in-g-p">État du poste : <b>${esc(r.state)}</b>. Le script de correction va-t-il s'exécuter ?</p><div class="in-g-row">${btn('Oui, la correction s\'exécute', 'data-k="yes"')}${btn('Non', 'data-k="no"')}</div></div>`;
  pick(b, r, done, r.a, r.w);
}, solve, o.intro || 'Intune lance la correction <b>seulement</b> si la détection sort avec un code différent de 0.');
})(typeof window !== 'undefined' ? window : globalThis);
