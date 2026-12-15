/* Uptime · Pare-feu nouvelle génération — mini-jeux propres au cours (contrat (el, opts, solve)). Styles .fw-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT;
const { rounds, fb, esc, reduce } = K;
const $ = (r, s) => r.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, reduce() ? 0 : ms));

// ===================================================================== 1. Premier match : quelle règle prend la session ?
const RB = [
  ['Block-P2P', 'trust', 'untrust', 'any', 'bittorrent', 'application-default', 'deny'],
  ['Users-Web', 'trust', 'untrust', 'NET-USERS', 'ssl, web-browsing', 'application-default', 'allow'],
  ['Users-Servers', 'trust', 'servers', 'NET-USERS', 'dns, ldap, ms-ds-smb', 'application-default', 'allow'],
  ['Admins-Mgmt', 'trust', 'mgmt', 'grp-admins-reseau', 'ssh, ssl', 'application-default', 'allow'],
  ['Guests-Internet', 'guests', 'untrust', 'any', 'ssl, dns', 'application-default', 'allow'],
  ['intrazone-default', '(même zone)', '(même zone)', 'any', 'any', 'any', 'allow'],
  ['interzone-default', 'any', 'any', 'any', 'any', 'any', 'deny'],
];
const PKTS = [
  { p: ['trust → untrust', '10.10.1.42 → 142.250.179.99', 'tcp/443', 'ssl'], a: 1, w: 'Users-Web : bonnes zones, NET-USERS contient 10.10.1.42, ssl est dans la liste et 443 est son port standard.' },
  { p: ['trust → untrust', '10.10.3.12 → 192.0.2.150', 'tcp/6881', 'bittorrent'], a: 0, w: 'Block-P2P est tout en haut : premier match, on s\'arrête là. Même si une règle plus bas l\'autorisait, elle ne serait jamais lue.' },
  { p: ['trust → servers', '10.10.2.31 → 10.20.0.20', 'tcp/3389', 'ms-rdp'], a: 6, w: 'Aucune règle ne cite ms-rdp entre trust et servers : la session descend jusqu\'à interzone-default, qui refuse. Et sans rien journaliser.' },
  { p: ['trust → trust', '10.10.1.42 → 10.10.1.55', 'tcp/445', 'ms-ds-smb'], a: 5, w: 'Même zone source et destination : intrazone-default autorise. Deux postes du même VLAN se parlent sans que fw01 ne les voie… sauf s\'ils sont dans des sous-réseaux routés par fw01.' },
  { p: ['trust → mgmt', '10.10.2.31 (julien.r, support) → 10.99.0.2', 'tcp/22', 'ssh'], a: 6, w: 'Admins-Mgmt exige le groupe grp-admins-reseau : julien.r n\'en est pas. Rien d\'autre ne correspond : interzone-default.' },
  { p: ['guests → servers', '10.30.0.58 → 10.20.0.20', 'tcp/445', 'ms-ds-smb'], a: 6, w: 'Guests-Internet ne va que vers untrust. Rien n\'autorise les invités vers les serveurs : interzone-default refuse, sans journal.' },
];
W.fwFirstMatch = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || PKTS, (b, r, done) => {
  b.innerHTML = `<div class="fw-g"><div class="fw-g-pkt"><b>Paquet</b>${r.p.map(x => `<span>${esc(x)}</span>`).join('')}</div><div class="fw-g-rules" role="list"><div class="fw-g-rule h"><span>#</span><span>Règle</span><span>De</span><span>Vers</span><span class="hm">Source / utilisateur</span><span class="hm">Application</span><span>Action</span></div>${RB.map((x, i) => `<button type="button" class="fw-g-rule ${i >= 5 ? 'def' : ''}" data-j="${i}"><span>${i < 5 ? i + 1 : ''}</span><span>${x[0]}</span><span>${x[1]}</span><span>${x[2]}</span><span class="hm">${x[3]}</span><span class="hm">${x[4]}</span><span class="a-${x[6]}">${x[6]}</span></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); else if (k < r.a) x.classList.add('pass'); }); done(j === r.a, r.w); });
}, solve, 'Clique la règle qui prend la session. Lis de haut en bas : la première qui correspond gagne.');

// ===================================================================== 2. Pré-NAT, post-NAT
const NATR = [
  { t: 'Publication : Internet → https://203.0.113.3, traduit vers WEB-BILLETTERIE 172.16.10.10 (DMZ).', path: ['untrust', 'route 203.0.113.3 → ethernet1/1 (untrust)', 'DNAT → 172.16.10.10', 'route → ethernet1/3 (dmz)'], q: [['Zone de destination de la règle de sécurité', ['untrust', 'dmz'], 1], ['Adresse de destination de la règle de sécurité', ['203.0.113.3', '172.16.10.10'], 0]], w: 'Zone <b>post-NAT</b> (dmz, celle où le paquet sort vraiment) et adresse <b>pré-NAT</b> (203.0.113.3, celle que le paquet portait en arrivant).' },
  { t: 'Sortie Internet : le poste 10.10.1.42 ouvre un site, son adresse est traduite en 203.0.113.2 (PAT).', path: ['trust', 'route 142.250.179.99 → ethernet1/1 (untrust)', 'SNAT 10.10.1.42 → 203.0.113.2', 'sortie untrust'], q: [['Adresse source de la règle de sécurité', ['10.10.1.42 (NET-USERS)', '203.0.113.2'], 0], ['Zone source de la règle de sécurité', ['trust', 'untrust'], 0]], w: 'La règle de sécurité voit l\'adresse d\'origine : NET-USERS. La traduction de source n\'est appliquée qu\'à la sortie.' },
  { t: 'U-turn : le poste 10.10.1.42 ouvre https://203.0.113.3 depuis le bureau.', path: ['trust', 'route 203.0.113.3 → ethernet1/1 (untrust)', 'DNAT → 172.16.10.10', 'route → ethernet1/3 (dmz)'], q: [['Zone de destination de la règle NAT', ['untrust', 'dmz'], 0], ['Zone de destination de la règle de sécurité', ['untrust', 'dmz'], 1]], w: 'La règle NAT voit le paquet d\'origine : la route vers 203.0.113.3 sort par untrust. La règle de sécurité voit la zone finale : dmz. Et la règle NAT doit être <b>au-dessus</b> de la sortie Internet générique.' },
];
W.fwNatZones = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || NATR, (b, r, done) => {
  const pick = {};
  b.innerHTML = `<div class="fw-g fw-g-stage"><p>${r.t}</p><div class="fw-g-flow">${r.path.map((x, i) => `<span class="fw-g-hop" data-h="${i}"><b>${i === 0 ? 'zone source' : i === r.path.length - 1 ? 'sortie' : 'étape ' + i}</b>${esc(x)}</span>${i < r.path.length - 1 ? '<span class="fw-g-arrow" aria-hidden="true">→</span>' : ''}`).join('')}</div>${r.q.map(([lab, opts], qi) => `<div><b>${lab}</b><div class="fw-g-choice">${opts.map((x, k) => `<button type="button" class="chip" data-q="${qi}" data-k="${k}">${esc(x)}</button>`).join('')}</div></div>`).join('')}<div><button type="button" class="btn fw-g-go" disabled>Envoyer le paquet</button></div></div>`;
  b.addEventListener('click', async e => {
    const c = e.target.closest('[data-q]'); if (c && !b.dataset.lock) { pick[c.dataset.q] = +c.dataset.k; b.querySelectorAll(`[data-q="${c.dataset.q}"]`).forEach(x => x.classList.toggle('on', x === c)); $(b, '.fw-g-go').disabled = Object.keys(pick).length < r.q.length; return; }
    if (e.target.closest('.fw-g-go') && !b.dataset.lock) {
      b.dataset.lock = 1; $(b, '.fw-g-go').disabled = true; b.querySelectorAll('[data-q]').forEach(x => { x.disabled = true; });
      for (let i = 0; i < r.path.length; i++) { b.querySelectorAll('.fw-g-hop').forEach((h, k) => h.classList.toggle('on', k === i)); await sleep(380); }
      const okA = r.q.every(([, , a], qi) => pick[qi] === a);
      r.q.forEach(([, , a], qi) => b.querySelectorAll(`[data-q="${qi}"]`).forEach((x, k) => { if (k === a) x.classList.add('right'); else if (k === pick[qi]) x.classList.add('wrong'); }));
      done(okA, r.w);
    }
  });
}, solve, 'Choisis les valeurs de la règle, puis envoie le paquet.');

// ===================================================================== 3. La session qui change de nom (App-ID)
const SHIFT = [
  { title: 'Règle « Social » : trust → untrust, application facebook-base, application-default, allow. Déchiffrement actif.', steps: [
    ['SYN, SYN-ACK, ACK vers tcp/443', 'incomplete', true, 'La politique est évaluée dès le premier paquet sur les zones, adresses et ports : une règle pourrait correspondre (facebook-base utilise 443), la poignée de main passe en attendant d\'identifier l\'application.'],
    ['ClientHello TLS, SNI www.facebook.com', 'ssl', true, 'ssl est « utilisée implicitement » par facebook-base : elle est autorisée d\'office, le temps qu\'App-ID en sache plus.'],
    ['Certificat et requêtes de l\'application', 'facebook-base', true, 'App-ID reconnaît facebook-base : la politique est réévaluée, la règle Social correspond.'],
    ['Messages instantanés dans la session', 'facebook-chat', false, 'L\'application change encore : facebook-chat. Nouvelle évaluation : la règle n\'autorise que facebook-base, la session est coupée. Le journal Traffic montrera facebook-chat.'],
  ] },
  { title: 'Règle « Users-Web » : ssl et web-browsing, application-default. Un poste ouvre un portail en HTTPS sur tcp/8443.', steps: [
    ['Premier paquet (SYN) vers tcp/8443', 'not-applicable', false, 'Aucune règle ne peut correspondre : ssl n\'est autorisée que sur 443 avec application-default. La session est refusée dès le premier paquet, avant toute identification : le journal affichera l\'application « not-applicable »… si la règle qui refuse journalise.'],
  ] },
];
W.fwAppShift = (el, o = {}, solve = () => {}) => {
  const sc = JSON.parse(JSON.stringify(o.scenarios || SHIFT)); let si = 0, k = 0, good = 0; const total = sc.reduce((a, s) => a + s.steps.length, 0);
  el.innerHTML = `<div class="game fw-g"><p class="fw-g-title"></p><div class="fw-g-steps"></div><div class="gfb"></div><div><button type="button" class="btn ghost fw-g-next" hidden>Scénario suivant</button></div></div>`;
  const draw = () => {
    const s = sc[si]; $(el, '.fw-g-title').innerHTML = `<b>Scénario ${si + 1} / ${sc.length}.</b> ${s.title}`;
    $(el, '.fw-g-steps').innerHTML = s.steps.map((st, i) => `<div class="fw-g-step ${i > k ? 'lock' : ''} ${st.res || ''}"><i>${i + 1}</i><div><div>${esc(st[0])}</div><div>App-ID : <span class="app">${i <= k ? esc(st[1]) : '?'}</span></div></div><div class="fw-g-yn">${i === k && !st.res ? `<button type="button" class="chip" data-y="1">La session continue</button><button type="button" class="chip" data-y="0">Elle est coupée</button>` : st.res === 'ok' ? '✓' : st.res === 'ko' ? '✗' : ''}</div></div>`).join('');
  };
  el.addEventListener('click', e => {
    const y = e.target.closest('[data-y]');
    if (y) { const s = sc[si]; const st = s.steps[k]; const ans = y.dataset.y === '1'; const right = ans === st[2]; st.res = right ? 'ok' : 'ko'; if (right) good++; fb(el, right, `<b>${right ? 'Oui.' : 'Non.'}</b> ${st[3]}`); k++; if (k >= s.steps.length) { if (si < sc.length - 1) $(el, '.fw-g-next').hidden = false; else if (good >= total - 1) { fb(el, true, `<b>${good} / ${total}.</b> App-ID réévalue la politique à chaque fois que l'application se précise. Une règle ne « laisse pas passer une session » : elle laisse passer une application, tant qu'elle en est une.`); solve(); } else { fb(el, false, `<b>${good} / ${total}.</b> Relis les explications et recommence.`); $(el, '.fw-g-next').hidden = false; $(el, '.fw-g-next').textContent = 'Recommencer'; } } draw(); return; }
    if (e.target.closest('.fw-g-next')) { if (si < sc.length - 1 && k >= sc[si].steps.length && $(el, '.fw-g-next').textContent !== 'Recommencer') { si++; k = 0; } else { si = 0; k = 0; good = 0; sc.forEach(s => s.steps.forEach(st => { delete st.res; })); } $(el, '.fw-g-next').hidden = true; $(el, '.fw-g-next').textContent = 'Scénario suivant'; fb(el, true, 'À chaque étape : la session continue-t-elle ?'); draw(); }
  });
  draw(); fb(el, true, 'À chaque étape : la session continue-t-elle ?');
};

// ===================================================================== 4. Qui signe le certificat ? (déchiffrement)
const CERTR = [
  { s: 'Un poste ouvre www.lequipe.fr. Le vrai certificat du site est valide. La session est déchiffrée.', a: 0, w: 'fw01 fabrique un certificat pour www.lequipe.fr, signé par le <b>Forward Trust</b> (Aurora-FwdTrust, signé par Aurora-Root-CA). Le poste fait confiance à la racine : pas d\'alerte.' },
  { s: 'Un poste ouvre un site dont le certificat a expiré la semaine dernière. Le profil de déchiffrement ne bloque pas les certificats expirés.', a: 1, w: 'fw01 signe avec le <b>Forward Untrust</b>, une autorité que les postes ne connaissent pas : le navigateur affiche son avertissement, comme sans pare-feu. (Avec « Block sessions with expired certificates », la session serait refusée.)' },
  { s: 'Un poste ouvre www.credit-aurora-banque.fr (financial-services). Une règle No Decrypt couvre cette catégorie.', a: 2, w: 'Pas de déchiffrement : le poste reçoit le <b>vrai certificat</b> de la banque. fw01 voit seulement le SNI et le certificat.' },
  { s: 'Le téléphone d\'un invité (zone guests) ouvre www.google.fr. Aucune règle de déchiffrement ne vise les invités.', a: 2, w: 'Le téléphone ne fait pas confiance à Aurora-Root-CA : le déchiffrer casserait toutes ses connexions. Il reçoit le vrai certificat.' },
  { s: 'Le client Dropbox (certificat épinglé) se synchronise depuis un poste. Son domaine est dans la liste SSL Decryption Exclusion.', a: 2, w: 'Une application qui épingle son certificat refuse tout autre émetteur. La liste d\'exclusion prédéfinie la laisse passer sans déchiffrement.' },
];
W.fwCertChain = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || CERTR, (b, r, done) => {
  const cards = [['Forward Trust', 'Aurora-FwdTrust, signé par Aurora-Root-CA', 'ok'], ['Forward Untrust', 'Aurora-FwdUntrust, auto-signé, inconnu des postes', 'warn'], ['Le vrai certificat du site', 'Pas de déchiffrement', 'ok']];
  b.innerHTML = `<div class="fw-g"><p>${r.s}</p><div class="fw-g-chain" aria-hidden="true"><span>Navigateur</span>←<span class="hot">?</span>←<span>fw01</span>←<span>Site</span></div><div class="fw-g-cert">${cards.map(([t, d], k) => `<button type="button" class="fw-g-card" data-j="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div><div class="fw-g-out"></div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); const c = cards[r.a]; $(b, '.fw-g-chain .hot').textContent = c[0]; $(b, '.fw-g-out').innerHTML = `<div class="fw-g-browser ${c[2]}">${c[2] === 'warn' ? 'Le navigateur affiche « Votre connexion n\'est pas privée ».' : 'Cadenas normal, aucune alerte.'}</div>`; done(j === r.a, r.w); });
}, solve, 'Quel certificat le navigateur reçoit-il ?');
})(window);
