/* Uptime · PKI et certificats — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .pk-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT;
const { rounds, fb, shuffle, esc } = K;
const $ = (r, s) => r.querySelector(s);
const h32 = s => { let h = 2166136261 >>> 0; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
const hex = (seed, n) => { let h = h32(seed) || 1, o = ''; for (let i = 0; i < n; i++) { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; o += (h & 255).toString(16).padStart(2, '0'); } return o; };

// ===================================================================== 1. Signer et vérifier
// Le hachage résume le message ; la clé privée signe le résumé ; la clé publique vérifie.
W.pkSignature = (el, o = {}, solve = () => {}) => {
  const KEYS = { karim: ['Karim (DSI)', 'k-karim'], thomas: ['Thomas (commercial)', 'k-thomas'] };
  let sig = null, signedHash = null, signer = null; const done = new Set();
  const GOALS = [['sign', 'Signer le message avec la clé privée de Karim'], ['ok', 'Vérifier la signature avec la clé publique de Karim'], ['tamper', 'Modifier un caractère et constater l\'échec'], ['wrongkey', 'Vérifier avec la clé publique de Thomas']];
  el.innerHTML = `<div class="game pk-g pk-g-sig"><div class="pk-g-sigrow"><label class="pk-g-lab" for="pkg-msg">Message</label><textarea id="pkg-msg" rows="2" spellcheck="false">${esc(o.msg || 'Virement de 1 200 € vers le compte FR76 3000 4000 0500 0012 3456 789 — Karim')}</textarea></div>
  <div class="pk-g-flow"><div class="pk-g-box"><span>SHA-256 du message</span><code class="pk-g-hash"></code></div><div class="pk-g-arrow">→</div><div class="pk-g-box"><span>Signature (résumé chiffré par la clé privée)</span><code class="pk-g-sigv">—</code></div></div>
  <div class="pk-g-btns"><button type="button" class="btn" data-a="sign">Signer avec la clé privée de Karim</button><button type="button" class="btn ghost" data-a="vk">Vérifier (clé publique de Karim)</button><button type="button" class="btn ghost" data-a="vt">Vérifier (clé publique de Thomas)</button></div>
  <div class="pk-g-verdict" aria-live="polite"></div><ul class="pk-g-goals">${GOALS.map(([k, t]) => `<li data-g="${k}">${esc(t)}</li>`).join('')}</ul><div class="gfb"></div></div>`;
  const msg = $(el, 'textarea');
  const H = () => hex('sha256|' + msg.value, 32);
  const draw = () => { $(el, '.pk-g-hash').textContent = H().slice(0, 32) + '…'; el.querySelectorAll('[data-g]').forEach(li => li.classList.toggle('on', done.has(li.dataset.g))); if (done.size === GOALS.length) { fb(el, true, '<b>Tu as l\'essentiel.</b> Une signature prouve deux choses : le message n\'a pas bougé (le hachage) et il vient du détenteur de la clé privée (la paire de clés). Un certificat, c\'est exactement ça : une clé publique et une identité, signées par une autorité.'); solve(); } };
  const verdict = (okv, t) => { const v = $(el, '.pk-g-verdict'); v.className = 'pk-g-verdict ' + (okv ? 'ok' : 'ko'); v.innerHTML = t; };
  msg.addEventListener('input', () => { draw(); if (sig) verdict(true, 'Message modifié : vérifie à nouveau la signature.'); });
  el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'sign') { signer = 'karim'; signedHash = H(); sig = hex('sig|' + KEYS.karim[1] + '|' + signedHash, 24); $(el, '.pk-g-sigv').textContent = sig.slice(0, 32) + '…'; done.add('sign'); verdict(true, 'Signé. Seule la clé <b>privée</b> de Karim peut produire cette valeur.'); fb(el, true, 'Maintenant, vérifie.'); }
    else { if (!sig) { fb(el, false, 'Signe d\'abord le message.'); return; } const who = a === 'vk' ? 'karim' : 'thomas'; const same = H() === signedHash;
      if (who !== signer) { verdict(false, `<b>Signature invalide.</b> La clé publique de Thomas ne « déchiffre » pas une signature faite avec la clé privée de Karim.`); done.add('wrongkey'); }
      else if (!same) { verdict(false, `<b>Signature invalide.</b> Le hachage recalculé (${H().slice(0, 12)}…) ne correspond plus à celui qui a été signé (${signedHash.slice(0, 12)}…) : le message a été altéré.`); done.add('tamper'); }
      else { verdict(true, '<b>Signature valide.</b> Le hachage recalculé correspond au hachage signé.'); done.add('ok'); } }
    draw(); });
  draw(); fb(el, true, 'Coche les quatre étapes.');
};

// ===================================================================== 2. Anatomie d'un certificat : clique la ligne qui répond
const CERT = ['Certificate:', '    Data:', '        Version: 3 (0x2)', '        Serial Number: 8195 (0x2003)', '        Signature Algorithm: sha256WithRSAEncryption', '        Issuer: C = FR, O = Aurora, CN = Aurora Issuing CA 01', '        Validity', '            Not Before: Dec  8 08:00:00 2026 GMT', '            Not After : Dec  8 08:00:00 2027 GMT', '        Subject: C = FR, O = Aurora, CN = intranet.aurora-sport.fr', '        Subject Public Key Info:', '            Public Key Algorithm: rsaEncryption', '                Public-Key: (2048 bit)', '        X509v3 extensions:', '            X509v3 Basic Constraints: critical', '                CA:FALSE', '            X509v3 Key Usage: critical', '                Digital Signature, Key Encipherment', '            X509v3 Extended Key Usage: ', '                TLS Web Server Authentication', '            X509v3 Subject Key Identifier: ', '                3A:91:0C:…:7E', '            X509v3 Authority Key Identifier: ', '                C4:12:88:…:05', '            X509v3 Subject Alternative Name: ', '                DNS:intranet.aurora-sport.fr, DNS:intranet', '            X509v3 CRL Distribution Points: ', '                  URI:http://pki.aurora-sport.fr/crl/aurora-issuing-ca-01.crl', '            Authority Information Access: ', '                CA Issuers - URI:http://pki.aurora-sport.fr/aia/aurora-issuing-ca-01.crt', '    Signature Algorithm: sha256WithRSAEncryption'];
const ANAT = [
  { q: 'Qui a signé ce certificat ?', a: [5], w: 'L\'<b>Issuer</b> (émetteur) : Aurora Issuing CA 01. Le navigateur cherchera un certificat dont le Subject est exactement ce nom.' },
  { q: 'Pour quels noms le navigateur l\'acceptera-t-il ?', a: [25, 24], w: 'Le <b>Subject Alternative Name</b>. Depuis des années, Chrome et les autres ignorent le CN du Subject pour vérifier le nom : sans SAN, erreur de nom.' },
  { q: 'Ce certificat peut-il signer d\'autres certificats ?', a: [15, 14], w: '<b>CA:FALSE</b> : c\'est une feuille. Une autorité aurait CA:TRUE (et Certificate Sign dans Key Usage).' },
  { q: 'À quoi sert-il, précisément ?', a: [19, 18], w: '<b>Extended Key Usage</b> : authentification de serveur TLS. Il ne servirait pas pour du Wi-Fi côté client (il faudrait TLS Web Client Authentication).' },
  { q: 'Où un vérificateur saura-t-il s\'il a été révoqué ?', a: [27, 26], w: 'Le <b>CRL Distribution Point</b> : l\'URL de la liste de révocation de l\'émettrice. Elle doit être joignable en HTTP par tous ceux qui vérifient.' },
  { q: 'Quelle ligne permet de retrouver la clé de l\'émettrice, même si deux autorités portent le même nom ?', a: [23, 22], w: 'L\'<b>Authority Key Identifier</b> doit être égal au <b>Subject Key Identifier</b> de l\'émettrice : c\'est le lien solide de la chaîne, plus fiable que le nom.' },
];
W.pkAnatomy = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || ANAT, (b, r, done) => {
  b.innerHTML = `<p class="pickq">${r.q}</p><div class="pk-g-x509" role="list">${CERT.map((l, i) => `<button type="button" class="pk-g-l" data-i="${i}">${esc(l) || '&nbsp;'}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; const good = r.a.includes(i); b.querySelectorAll('[data-i]').forEach(x => { const k = +x.dataset.i; if (r.a.includes(k)) x.classList.add('right'); else if (k === i) x.classList.add('wrong'); }); done(good, r.w); });
}, solve, 'Clique la ligne qui répond à la question.');

// ===================================================================== 3. Construis la chaîne (Subject/Issuer + SKI/AKI)
const CHAIN = [
  { id: 'leaf', s: 'intranet.aurora-sport.fr', i: 'Aurora Issuing CA 01', ski: '3A91', aki: 'C412', ca: false },
  { id: 'iss', s: 'Aurora Issuing CA 01', i: 'Aurora Root CA G2', ski: 'C412', aki: '77E0', ca: true, pl: 0 },
  { id: 'old', s: 'Aurora Issuing CA 01', i: 'Aurora Root CA G2', ski: 'B0D9', aki: '77E0', ca: true, pl: 0, note: 'ancienne clé, révoquée l\'an dernier' },
  { id: 'root', s: 'Aurora Root CA G2', i: 'Aurora Root CA G2', ski: '77E0', aki: '77E0', ca: true, self: true },
  { id: 'fw', s: 'Aurora Root CA', i: 'Aurora Root CA', ski: '19AF', aki: '19AF', ca: true, self: true },
];
W.pkChain = (el, o = {}, solve = () => {}) => {
  const cards = o.cards || CHAIN; let chain = ['leaf']; let anchored = false;
  el.innerHTML = `<div class="game pk-g pk-g-chain"><div class="pk-g-stack" aria-live="polite"></div><p class="pk-g-lab">Certificats disponibles (le serveur, le cache, le magasin)</p><div class="pk-g-pool"></div><div class="gfb"></div></div>`;
  const card = (c, cls = '') => `<div class="pk-g-card ${cls}"><b>${esc(c.s)}</b><dl><dt>Émetteur</dt><dd>${esc(c.i)}</dd><dt>SKI</dt><dd class="mono">${c.ski}…</dd><dt>AKI</dt><dd class="mono">${c.aki}…</dd></dl>${c.self ? '<small>autosigné</small>' : ''}${c.note ? `<small>${esc(c.note)}</small>` : ''}</div>`;
  const draw = () => {
    $(el, '.pk-g-stack').innerHTML = chain.slice().reverse().map((id, k) => { const c = cards.find(x => x.id === id); return `${k ? '<div class="pk-g-link">signé par ↑</div>' : ''}${card(c, k === chain.length - 1 ? 'leaf' : anchored && k === 0 ? 'anchor' : 'in')}`; }).join('');
    $(el, '.pk-g-pool').innerHTML = cards.filter(c => !chain.includes(c.id)).map(c => `<button type="button" class="pk-g-pick" data-id="${c.id}" ${anchored ? 'disabled' : ''}>${card(c)}</button>`).join('');
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b || anchored) return; const top = cards.find(x => x.id === chain[chain.length - 1]); const c = cards.find(x => x.id === b.dataset.id);
    if (c.s !== top.i) { fb(el, false, `Non : on cherche un certificat dont le <b>Subject</b> vaut « ${esc(top.i)} ». ${esc(c.s)} ne l'est pas.`); return; }
    if (c.ski !== top.aki) { fb(el, false, `Bon nom, mauvaise clé : son SKI (${c.ski}…) ne correspond pas à l'AKI (${top.aki}…) de « ${esc(top.s)} ». C'est l'${esc(c.note || 'autre')} : un vérificateur qui ne regarderait que les noms se tromperait.`); return; }
    chain.push(c.id);
    if (c.self) { anchored = true; fb(el, true, `<b>Chaîne complète.</b> Elle s'arrête sur une racine <b>autosignée</b> : elle n'est valable que si cette racine est déjà dans le magasin de confiance du vérificateur. C'est l'ancre de confiance, distribuée à l'avance (GPO, Intune, update-ca-certificates).`); draw(); solve(); return; }
    fb(el, true, `Oui. « ${esc(c.s)} » a été signé par « ${esc(c.i)} » : continue.`); draw(); });
  draw(); fb(el, true, 'Remonte de la feuille jusqu\'à la racine : à chaque étage, le Subject du parent = l\'Issuer de l\'enfant, et son SKI = l\'AKI de l\'enfant.');
};

// ===================================================================== 4. Le calendrier qui raccourcit (CA/B Forum, SC-081)
const STEPS = [[2025, 398], [2026.2, 200], [2027.2, 100], [2029.2, 47]];
W.pkTimeline = (el, o = {}, solve = () => {}) => {
  let y = 2025, auto = false, n = o.certs || 30;
  el.innerHTML = `<div class="game pk-g pk-g-time"><label class="pk-g-lab">Année : <b class="yv"></b><input type="range" min="2025" max="2030" step="0.25" value="2025" aria-label="Année"></label><div class="pk-g-steps">${STEPS.map(([yy, d]) => `<div data-y="${yy}"><b>${d} j</b><span>${yy === 2025 ? 'avant 2026' : '15 mars ' + Math.floor(yy)}</span></div>`).join('')}</div><div class="pk-g-row"><label class="pk-g-lab">Certificats publics à gérer <input type="number" min="1" max="500" value="${n}" class="nv" aria-label="Nombre de certificats"></label><button type="button" class="btn ghost tog">Automatiser avec ACME</button></div><div class="pk-g-bars"></div><div class="gfb"></div></div>`;
  const draw = () => { const max = STEPS.filter(s => s[0] <= y).pop()[1]; const life = Math.max(1, max - (max > 100 ? 30 : max > 47 ? 15 : 7)); const per = 365 / life; const ren = Math.round(per * n); const hours = auto ? Math.round(ren * 0.05) : Math.round(ren * 1.5);
    $(el, '.yv').textContent = Math.floor(y) + (y % 1 >= 0.2 ? ' (après mars)' : '');
    el.querySelectorAll('[data-y]').forEach(d => d.classList.toggle('on', +d.dataset.y <= y));
    $(el, '.pk-g-bars').innerHTML = `<div class="pk-g-bar"><span>Durée maximale d'un certificat</span><i><i style="width:${max / 398 * 100}%"></i></i><b>${max} jours</b></div><div class="pk-g-bar"><span>Renouvellements par an</span><i><i style="width:${Math.min(100, ren / (n * 9) * 100)}%"></i></i><b>${ren}</b></div><div class="pk-g-bar ${auto ? 'ok' : hours > 200 ? 'ko' : ''}"><span>Heures de travail humain par an</span><i><i style="width:${Math.min(100, hours / 600 * 100)}%"></i></i><b>${hours} h</b></div>`;
    $(el, '.tog').textContent = auto ? 'Revenir au renouvellement à la main' : 'Automatiser avec ACME';
    if (y >= 2029.2 && auto) { fb(el, true, `<b>En 2029, ${ren} renouvellements par an, et presque zéro heure humaine.</b> À 47 jours, seule l'automatisation (ACME, avec ARI pour savoir quand renouveler) tient la route.`); solve(); }
    else if (y >= 2029.2) fb(el, false, `${ren} renouvellements par an à la main, ${hours} heures : intenable, et chaque oubli est une panne. Automatise.`); else fb(el, true, 'Avance dans le temps.'); };
  $(el, 'input[type=range]').addEventListener('input', e => { y = +e.target.value; draw(); });
  $(el, '.nv').addEventListener('input', e => { n = Math.max(1, Math.min(500, +e.target.value || 1)); draw(); });
  $(el, '.tog').addEventListener('click', () => { auto = !auto; draw(); });
  draw();
};

// ===================================================================== 5. Audit de modèles AD CS (défensif)
const TPL = [
  { n: 'Aurora-Utilisateur-WiFi', p: [['Nom du sujet', 'Construit à partir d\'Active Directory'], ['Utilisation', 'Authentification du client'], ['Inscription', 'Utilisateurs du domaine : Inscrire, Inscription automatique'], ['Approbation', 'Non']], o: ['Sain', 'ESC1 : le demandeur choisit l\'identité', 'ESC2 : tout usage ou aucun EKU', 'ESC4 : n\'importe qui peut modifier le modèle'], a: 0, w: 'Le sujet vient de l\'AD : chacun obtient un certificat à <b>son</b> nom. C\'est le modèle attendu pour le Wi-Fi.' },
  { n: 'Copie-de-WebServer-v2', p: [['Nom du sujet', 'Fourni dans la demande'], ['Utilisation', 'Authentification du client, Authentification du serveur'], ['Inscription', 'Utilisateurs authentifiés : Inscrire'], ['Approbation', 'Non']], o: ['Sain', 'ESC1 : le demandeur choisit l\'identité', 'ESC2 : tout usage ou aucun EKU', 'ESC4 : n\'importe qui peut modifier le modèle'], a: 1, w: '<b>ESC1</b>. N\'importe quel utilisateur peut demander un certificat d\'authentification client au nom de… l\'administrateur du domaine. Correctifs : décocher « Fourni dans la demande » (ou exiger l\'approbation d\'un gestionnaire), retirer l\'EKU client, restreindre l\'inscription.' },
  { n: 'Ancien-Modele-VPN', p: [['Nom du sujet', 'Construit à partir d\'Active Directory'], ['Utilisation', '(aucune : tout usage)'], ['Inscription', 'Utilisateurs du domaine : Inscrire'], ['Approbation', 'Non']], o: ['Sain', 'ESC1 : le demandeur choisit l\'identité', 'ESC2 : tout usage ou aucun EKU', 'ESC4 : n\'importe qui peut modifier le modèle'], a: 2, w: '<b>ESC2</b>. Sans EKU, le certificat vaut pour tout, y compris des usages que tu n\'avais pas prévus. Correctif : EKU précis, inscription restreinte, ou dépublier le modèle s\'il ne sert plus.' },
  { n: 'Aurora-Serveur-Web', p: [['Nom du sujet', 'Fourni dans la demande'], ['Utilisation', 'Authentification du serveur'], ['Inscription', 'GRP-Admins-Serveurs : Inscrire'], ['Sécurité', 'Utilisateurs authentifiés : Contrôle total']], o: ['Sain', 'ESC1 : le demandeur choisit l\'identité', 'ESC2 : tout usage ou aucun EKU', 'ESC4 : n\'importe qui peut modifier le modèle'], a: 3, w: '<b>ESC4</b>. Le modèle est presque sain (sujet fourni, mais seulement pour des serveurs, par un groupe restreint)… sauf que tout le monde peut le <b>modifier</b> et le rendre vulnérable à ESC1. Correctif : ACL à la main des seuls administrateurs de la PKI.' },
  { n: 'Aurora-Serveur-Web (corrigé)', p: [['Nom du sujet', 'Fourni dans la demande'], ['Utilisation', 'Authentification du serveur'], ['Inscription', 'GRP-Admins-Serveurs : Inscrire'], ['Approbation', 'Approbation du gestionnaire de certificats requise']], o: ['Sain', 'ESC1 : le demandeur choisit l\'identité', 'ESC2 : tout usage ou aucun EKU', 'ESC4 : n\'importe qui peut modifier le modèle'], a: 0, w: 'Sujet fourni, mais EKU serveur seulement (pas d\'authentification client), groupe restreint et approbation manuelle : acceptable pour des certificats de serveurs.' },
];
W.pkTemplateAudit = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || TPL, (b, r, done) => {
  b.innerHTML = `<div class="pk-g-tpl"><div class="pk-g-tplh">${esc(r.n)}<small>Modèle de certificat · version 2</small></div><dl>${r.p.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div><div class="pickopts">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${esc(x)}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.a, r.w); });
}, solve, 'Audit défensif : quel est le verdict pour ce modèle ?');
})(typeof window !== 'undefined' ? window : globalThis);
