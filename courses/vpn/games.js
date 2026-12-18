/* Uptime — cours VPN IPsec : mini-jeux propres au métier. Chaque réponse est calculée, pas recopiée :
   choix de la proposition IKEv2 par le répondeur, MTU utile d'un tunnel ESP (en-têtes, IV, bourrage, ICV, NAT-T),
   validation d'un certificat par un routeur (horloge, dates, CRL, émetteur), classement des algorithmes selon
   le guide IPsec de l'ANSSI, et choix de route (préfixe le plus long, distance administrative, état du tunnel). */
(function (G) {
'use strict';
const K = G.GAMEKIT, esc = K.esc;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => Array.from(r.querySelectorAll(s));
let uid = 0;
// options cliquables communes : marque la bonne réponse et la mauvaise choisie, puis rend la main
function choice(b, html, opts, a, why, done, cls) {
  b.innerHTML = `<div class="vpn-g">${html}<div class="vpn-opts ${cls || ''}">${opts.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; $$(b, '[data-j]').forEach((x, k) => { x.disabled = true; if (k === a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === a, why); });
}
const code = s => `<code class="vpn-mono">${esc(s)}</code>`;

// ================================================================ 1. IKE_SA_INIT : qui choisit quoi ?
// Le répondeur parcourt les propositions de l'initiateur dans l'ordre et prend la première qu'il accepte entièrement.
const AEAD = e => /gcm/.test(e);
function pickSuite(init, resp) {
  for (const a of init) for (const b of resp) {
    const enc = a.enc.find(v => b.enc.includes(v)), grp = a.grp.find(v => b.grp.includes(v)); if (!enc || !grp) continue;
    if (AEAD(enc)) { const prf = (a.prf || []).find(v => (b.prf || []).includes(v)); if (prf) return `${enc} · PRF ${prf} · groupe ${grp}`; continue; }
    const int = (a.int || []).find(v => (b.int || []).includes(v)); if (int) return `${enc} · ${int} · groupe ${grp}`;
  }
  return 'NO_PROPOSAL_CHOSEN';
}
const propHtml = (title, ps) => `<div class="vpn-prop"><b>${esc(title)}</b>${ps.map((p, k) => `<div class="vpn-propl"><span>Proposition ${k + 1}</span>${code(['encryption ' + p.enc.join(' '), p.int ? 'integrity ' + p.int.join(' ') : null, p.prf ? 'prf ' + p.prf.join(' ') : null, 'group ' + p.grp.join(' ')].filter(Boolean).join(' / '))}</div>`).join('')}</div>`;
const NEGO = [
  { init: [{ enc: ['aes-gcm-256'], prf: ['sha384'], grp: ['20'] }, { enc: ['aes-cbc-256'], int: ['sha256'], grp: ['14'] }], resp: [{ enc: ['aes-cbc-256'], int: ['sha256'], grp: ['14'] }],
    alt: ['aes-gcm-256 · PRF sha384 · groupe 20', 'aes-cbc-256 · sha256 · groupe 20'],
    w: 'Le répondeur ne connaît pas AES-GCM : la première proposition de Paris est rejetée, la seconde est acceptée telle quelle. C\'est ainsi qu\'on migre sans coupure : on <b>ajoute</b> la nouvelle suite en tête des deux côtés avant de retirer l\'ancienne.' },
  { init: [{ enc: ['aes-cbc-256', 'aes-cbc-128'], int: ['sha512', 'sha256'], grp: ['19', '14'] }], resp: [{ enc: ['aes-cbc-128', 'aes-cbc-256'], int: ['sha256', 'sha512'], grp: ['14', '19'] }],
    alt: ['aes-cbc-128 · sha256 · groupe 14', 'aes-cbc-256 · sha256 · groupe 19'],
    w: 'C\'est l\'ordre de l\'<b>initiateur</b> qui fait foi : le répondeur prend, dans chaque liste, le premier algorithme de l\'initiateur qu\'il accepte. AES-CBC-256, SHA-512 et le groupe 19 sont en tête chez Paris et acceptés par Lyon.' },
  { init: [{ enc: ['aes-gcm-256'], prf: ['sha384'], grp: ['20'] }], resp: [{ enc: ['aes-gcm-256'], prf: ['sha256'], grp: ['20'] }],
    alt: ['aes-gcm-256 · PRF sha256 · groupe 20', 'aes-gcm-256 · PRF sha384 · groupe 20'],
    w: 'Avec AES-GCM, l\'intégrité est assurée par le chiffrement authentifié ; reste la PRF, qui dérive les clés. SHA-384 d\'un côté, SHA-256 de l\'autre : aucune PRF commune, donc NO_PROPOSAL_CHOSEN dès IKE_SA_INIT.' },
  { init: [{ enc: ['aes-cbc-256'], int: ['sha256'], grp: ['5', '2'] }], resp: [{ enc: ['aes-cbc-256'], int: ['sha256'], grp: ['14', '19', '20'] }],
    alt: ['aes-cbc-256 · sha256 · groupe 14', 'aes-cbc-256 · sha256 · groupe 5'],
    w: 'Le pair distant n\'accepte plus que des groupes DH modernes : la vieille proposition (groupes 5 et 2) ne trouve aucun groupe commun. C\'est la situation classique d\'un vieux routeur d\'agence oublié lors d\'un durcissement.' },
  { init: [{ enc: ['aes-gcm-256'], prf: ['sha384'], grp: ['20', '19'] }], resp: [{ enc: ['aes-cbc-256'], int: ['sha256'], grp: ['14'] }, { enc: ['aes-gcm-256'], prf: ['sha384'], grp: ['19'] }],
    alt: ['aes-gcm-256 · PRF sha384 · groupe 20', 'aes-cbc-256 · sha256 · groupe 14'],
    w: 'Le répondeur essaie chacune de ses propositions face à celle de l\'initiateur : sa seconde accepte AES-GCM et SHA-384, avec le seul groupe commun, le 19. Le groupe 20, préféré par Paris, n\'est pas proposé par Lyon.' },
  { init: [{ enc: ['aes-cbc-256'], int: ['sha1', 'sha256'], grp: ['14'] }, { enc: ['aes-gcm-256'], prf: ['sha384'], grp: ['20'] }], resp: [{ enc: ['aes-gcm-256', 'aes-cbc-256'], int: ['sha256'], prf: ['sha384'], grp: ['20', '14'] }],
    alt: ['aes-gcm-256 · PRF sha384 · groupe 20', 'aes-cbc-256 · sha1 · groupe 14'],
    w: 'La première proposition de l\'initiateur est acceptable (SHA-1 est refusé, mais SHA-256 est dans la même liste) : elle gagne, même si une meilleure suite existe plus loin. Mets toujours la suite la plus forte <b>en premier</b>.' },
];
G.GAMES.vpnNego = (el, opts = {}, solve = () => {}) => K.rounds(el, NEGO.map(r => { const good = pickSuite(r.init, r.resp); const o = K.shuffle([good, ...r.alt.filter(x => x !== good), ...(good === 'NO_PROPOSAL_CHOSEN' ? [] : ['NO_PROPOSAL_CHOSEN'])].slice(0, 4)); return { ...r, o, a: o.indexOf(good) }; }), (b, r, done) =>
  choice(b, `<p class="vpn-q">Paris (initiateur) envoie IKE_SA_INIT. Que retient Lyon ?</p><div class="vpn-props">${propHtml('PARIS — initiateur', r.init)}${propHtml('LYON — répondeur', r.resp)}</div>`, r.o.map(esc), r.a, r.w, done, 'vpn-code'), solve,
  'Les propositions sont comparées algorithme par algorithme, dans l\'ordre de l\'initiateur.');

// ================================================================ 2. MTU utile d'un tunnel ESP (mode tunnel)
// IP externe 20 + ESP (SPI + séquence) 8 + IV + [charge + 2 octets de fin, alignée sur le bloc] + ICV (+ UDP 8 en NAT-T)
const SUITES = { cbc: { n: 'AES-CBC + HMAC-SHA-256', iv: 16, icv: 16, blk: 16 }, sha512: { n: 'AES-CBC + HMAC-SHA-512', iv: 16, icv: 32, blk: 16 }, gcm: { n: 'AES-GCM 256', iv: 8, icv: 16, blk: 4 }, sha1: { n: 'AES-CBC + HMAC-SHA-1', iv: 16, icv: 12, blk: 16 } };
function plainMtu(mtu, s, natt) { const room = mtu - 20 - 8 - s.iv - s.icv - (natt ? 8 : 0); return Math.floor(room / s.blk) * s.blk - 2; }
const MTUR = [
  { mtu: 1500, s: 'cbc', natt: false, ask: 'mtu', w: '' },
  { mtu: 1500, s: 'cbc', natt: true, ask: 'mtu', w: 'En NAT-T, l\'en-tête UDP (8 octets) s\'ajoute : la place restante redescend sous un multiple de 16, d\'où une perte plus grande que 8.' },
  { mtu: 1500, s: 'gcm', natt: false, ask: 'mtu', w: 'AES-GCM a un IV plus court (8 octets) et s\'aligne sur 4 octets : il gaspille moins que CBC.' },
  { mtu: 1500, s: 'sha1', natt: false, ask: 'mtu', w: 'HMAC-SHA-1 a une ICV plus courte (12 octets), et pourtant le résultat est le même qu\'avec SHA-256 : l\'alignement sur 16 octets absorbe la différence. Le bourrage compte autant que les en-têtes.' },
  { mtu: 1500, s: 'sha512', natt: true, ask: 'mtu', w: 'HMAC-SHA-512 tronqué garde une ICV de 32 octets : la suite la plus lourde, surtout combinée au NAT-T. Raison de plus pour préférer AES-GCM.' },
  { mtu: 1492, s: 'gcm', natt: true, ask: 'mss', w: 'Lien PPPoE (MTU 1492) et NAT-T : le MSS se déduit de la MTU utile en retirant 20 octets d\'IP et 20 de TCP. En pratique Cisco conseille une valeur ronde inférieure (1360) qui couvre tous les cas.' },
];
G.GAMES.vpnMtu = (el, opts = {}, solve = () => {}) => K.rounds(el, MTUR, (b, r, done) => {
  const s = SUITES[r.s], p = plainMtu(r.mtu, s, r.natt), ans = r.ask === 'mtu' ? p : p - 40, id = 'vpnmtu' + (++uid);
  const parts = `IP externe 20 + ESP 8 + IV ${s.iv}${r.natt ? ' + UDP 8' : ''} + ICV ${s.icv} = ${20 + 8 + s.iv + s.icv + (r.natt ? 8 : 0)} octets ; il reste ${r.mtu - 20 - 8 - s.iv - s.icv - (r.natt ? 8 : 0)}, arrondi au multiple de ${s.blk} inférieur (${Math.floor((r.mtu - 20 - 8 - s.iv - s.icv - (r.natt ? 8 : 0)) / s.blk) * s.blk}), moins 2 octets de fin ESP = <b>${p}</b>${r.ask === 'mss' ? `, puis − 40 (IP + TCP) = <b>${ans}</b>` : ''}.`;
  b.innerHTML = `<div class="vpn-g"><p class="vpn-q">Lien de MTU <b>${r.mtu}</b>, ESP mode tunnel en <b>${esc(s.n)}</b>${r.natt ? ', <b>derrière une NAT (NAT-T)</b>' : ''}. ${r.ask === 'mtu' ? 'Quelle est la taille maximale d\'un paquet d\'origine qui passe sans fragmentation (la « plaintext mtu » de <code>show crypto ipsec sa</code>) ?' : 'Quel MSS TCP maximal annoncer (<code>ip tcp adjust-mss</code>) ?'}</p>
    <div class="vpn-pk" aria-hidden="true"><span class="o">IP 20</span>${r.natt ? '<span class="u">UDP 8</span>' : ''}<span class="e">ESP 8</span><span class="iv">IV ${s.iv}</span><span class="d">paquet d'origine + bourrage + 2</span><span class="icv">ICV ${s.icv}</span></div>
    <div class="vpn-row"><label for="${id}">${r.ask === 'mtu' ? 'Taille en octets' : 'MSS en octets'}</label><input id="${id}" class="vpn-in" inputmode="numeric" autocomplete="off" placeholder="ex. 1400"><button type="button" class="btn vpn-ok">Valider</button></div></div>`;
  const inp = $(b, 'input'), btn = $(b, '.vpn-ok');
  const go = () => { if (b.dataset.lock || !/^\d{3,4}$/.test(inp.value.trim())) { inp.focus(); return; } b.dataset.lock = 1; inp.disabled = btn.disabled = true; const ok = +inp.value.trim() === ans; inp.classList.add(ok ? 'vpn-okk' : 'vpn-ko'); done(ok, `${parts} ${r.w}`); };
  btn.addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
}, solve, 'Calcule octet par octet : c\'est ce que fait le routeur pour afficher sa « plaintext mtu ».');

// ================================================================ 3. Le routeur accepte-t-il ce certificat ?
const D = (y, m, d) => Date.UTC(y, m - 1, d, 9, 0, 0);
const fmt = t => { const d = new Date(t); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; };
const CA_NB = D(2025, 1, 15), CA_NA = D(2033, 1, 15);
const VERD = ['Valide', 'NOT_YET_VALID', 'EXPIRED', 'CRL_FETCH_FAIL', 'UNAUTHORIZED', 'REVOKED'];
function verdict(c) {
  if (c.iss !== 'Aurora Issuing CA 01') return 'UNAUTHORIZED';
  if (c.clock < CA_NB || c.clock < c.nb) return 'NOT_YET_VALID';
  if (c.clock > c.na) return 'EXPIRED';
  if (c.rev === 'crl' && c.revoked) return 'REVOKED';
  if (c.rev === 'crl' && !c.crl) return 'CRL_FETCH_FAIL';
  return 'Valide';
}
const CERTS = [
  { who: 'lyon.vpn.aurora-sport.fr', iss: 'Aurora Issuing CA 01', nb: D(2026, 11, 3), na: D(2028, 11, 2), clock: D(1993, 3, 1), rev: 'crl', crl: true, w: 'Le routeur de Paris vient de redémarrer sans NTP : il se croit le 1er mars 1993. Même l\'AC n\'est pas encore valide à cette date. C\'est %PKI-3-CERTIFICATE_INVALID_NOT_YET_VALID, la panne numéro un des VPN à certificats.' },
  { who: 'nantes.vpn.aurora-sport.fr', iss: 'Aurora Issuing CA 01', nb: D(2024, 10, 1), na: D(2026, 10, 1), clock: D(2026, 12, 18), rev: 'crl', crl: true, w: 'Certificat de deux ans émis en octobre 2024 : il a expiré le 1er octobre 2026. Sans renouvellement automatique (auto-enroll) ni supervision des dates d\'échéance, le tunnel tombe un matin, sans aucun changement de configuration.' },
  { who: 'lyon.vpn.aurora-sport.fr', iss: 'Aurora Issuing CA 01', nb: D(2026, 11, 3), na: D(2028, 11, 2), clock: D(2026, 12, 18), rev: 'crl', crl: false, w: 'Tout est dans les dates, mais le routeur exige la CRL (revocation-check crl) et ne peut pas la télécharger : la validation échoue. Il faut rendre le point de distribution joignable (ou, en connaissance de cause, revocation-check crl none qui tolère l\'absence de CRL).' },
  { who: 'paris.vpn.aurora-sport.fr', iss: 'Ondalis Lab CA', nb: D(2026, 9, 1), na: D(2027, 9, 1), clock: D(2026, 12, 18), rev: 'none', crl: true, w: 'Le certificat a été émis par l\'AC de test du prestataire, pas par l\'AC d\'Aurora : aucun trustpoint du routeur ne la reconnaît. Peu importe que les dates soient bonnes.' },
  { who: 'lyon.vpn.aurora-sport.fr', iss: 'Aurora Issuing CA 01', nb: D(2026, 11, 3), na: D(2028, 11, 2), clock: D(2026, 12, 18), rev: 'none', crl: false, w: 'revocation-check none : le routeur ne cherche pas la CRL. Les dates et l\'émetteur sont bons, le certificat est accepté. C\'est plus robuste… mais un certificat volé et révoqué serait accepté aussi : l\'ANSSI recommande de vérifier la révocation.' },
  { who: 'lyon.vpn.aurora-sport.fr', iss: 'Aurora Issuing CA 01', nb: D(2026, 6, 2), na: D(2028, 6, 1), clock: D(2026, 12, 18), rev: 'crl', crl: true, revoked: true, w: 'Le routeur de Lyon volé en juin a vu son certificat révoqué : son numéro de série figure dans la CRL. C\'est exactement le scénario où la vérification de révocation sauve le réseau.' },
];
G.GAMES.vpnCert = (el, opts = {}, solve = () => {}) => K.rounds(el, CERTS, (b, r, done) => {
  const v = verdict(r), o = VERD.slice(), a = o.indexOf(v);
  choice(b, `<p class="vpn-q">PARIS reçoit ce certificat pendant IKE_AUTH. Que conclut-il ?</p>
    <div class="vpn-cert"><div class="vpn-certh">Certificat X.509</div><dl><dt>Sujet</dt><dd>${code('CN=' + r.who)}</dd><dt>Émetteur</dt><dd>${code('CN=' + r.iss)}</dd><dt>Valide du</dt><dd>${fmt(r.nb)} au ${fmt(r.na)}</dd><dt>CRL</dt><dd>${code('http://pki.aurora-sport.fr/crl/…')}${r.revoked ? ' <span class="vpn-tag">numéro de série présent dans la CRL</span>' : ''}</dd></dl></div>
    <div class="vpn-ctx"><span>Horloge de PARIS : <b>${fmt(r.clock)}</b></span><span>Trustpoint : AC <b>Aurora Issuing CA 01</b> (valide ${fmt(CA_NB)} → ${fmt(CA_NA)})</span><span><code>revocation-check ${r.rev}</code></span><span>Point de distribution de la CRL : <b>${r.crl ? 'joignable' : 'injoignable'}</b></span></div>`, o.map(x => esc(x === 'Valide' ? 'Valide : IKE_AUTH continue' : '%PKI-3-' + (x === 'CRL_FETCH_FAIL' ? 'CRL_FETCH_FAIL' : 'CERTIFICATE_' + (x === 'UNAUTHORIZED' ? 'INVALID_UNAUTHORIZED' : x === 'REVOKED' ? 'REVOKED' : 'INVALID_' + x)))), a, r.w, done, 'vpn-col vpn-code');
}, solve, 'Le routeur vérifie, dans l\'ordre : l\'émetteur, les dates à sa propre horloge, puis la révocation.');

// ================================================================ 4. Le guide de l'ANSSI : recommandé, toléré, à bannir
const CATS = ['Recommandé', 'Toléré, migration à planifier', 'À bannir'];
const ALGOS = [
  ['IKEv2', 0, 'IKEv2 (RFC 7296) est la seule version à utiliser. IKEv1 a été déclaré historique par la RFC 9395 (2023).'],
  ['IKEv1 (mode agressif ou principal)', 2, 'Obsolète : la RFC 9395 l\'a retiré. Le mode agressif envoie en plus un condensat de la PSK attaquable hors ligne.'],
  ['AES-GCM 256 (IKE et ESP)', 0, 'Chiffrement authentifié : confidentialité et intégrité en une passe, sans HMAC séparé.'],
  ['AES-CBC 256 + HMAC-SHA-256', 0, 'Toujours conforme : combinaison classique, un peu moins efficace que GCM.'],
  ['3DES', 2, 'Blocs de 64 bits : collisions exploitables sur de gros volumes (attaque Sweet32). À retirer partout.'],
  ['HMAC-SHA-1 / MD5', 2, 'Fonctions de hachage dépassées : à remplacer par SHA-256 ou plus.'],
  ['Groupes DH 19, 20, 21 (courbes elliptiques)', 0, 'Courbes P-256, P-384, P-521 : sûres et rapides. Le groupe 20 (P-384) est celui choisi par Aurora.'],
  ['Groupe DH 14 (MODP 2048 bits)', 1, 'Encore acceptable, mais 2048 bits ne suffit plus au-delà de 2030 dans le référentiel de l\'ANSSI : prévoir 3072 bits (groupe 15) ou une courbe elliptique.'],
  ['Groupes DH 1, 2 et 5', 2, '768, 1024 et 1536 bits : cassables ou trop proches de l\'être. Interdits.'],
  ['Clé pré-partagée courte et commune à tous les sites', 2, 'Une seule fuite compromet tout le réseau, et une PSK courte se casse hors ligne. Si une PSK reste nécessaire : longue, aléatoire, unique par pair.'],
  ['Authentification par certificats (RSA 3072 ou ECDSA)', 0, 'Méthode recommandée : identité par équipement, révocation possible, aucun secret partagé.'],
  ['Certificats RSA 2048 bits', 1, 'Admis jusqu\'en 2030 ; les nouveaux certificats doivent viser 3072 bits.'],
  ['PFS sur les Child SA', 0, 'Chaque renouvellement refait un échange Diffie-Hellman : une clé volée ne déchiffre pas le passé.'],
  ['Échange de clés hybride classique + ML-KEM', 0, 'Contre la menace « enregistrer maintenant, déchiffrer plus tard », l\'ANSSI demande une hybridation : un échange post-quantique ajouté à l\'échange classique, jamais à sa place.'],
];
G.GAMES.vpnAnssi = (el, opts = {}, solve = () => {}) => {
  // opts.skip : indices d'ALGOS à ne pas proposer (ex. ML-KEM, expliqué plus loin dans le chapitre)
  const items = K.shuffle(ALGOS.map((x, i) => ({ t: x[0], c: x[1], w: x[2], i })).filter(x => !(opts.skip || []).includes(x.i)));
  const st = {};
  el.innerHTML = `<div class="game vpn-g vpn-an"><p class="vpn-q">Classe chaque élément selon les recommandations de l'ANSSI pour IPsec, puis vérifie.</p><ul class="vpn-anl">${items.map(x => `<li data-i="${x.i}"><span class="vpn-ant">${esc(x.t)}</span><span class="vpn-anb" role="group" aria-label="${esc(x.t)}">${CATS.map((c, k) => `<button type="button" class="vpn-chip" data-k="${k}" aria-pressed="false">${esc(c)}</button>`).join('')}</span><span class="vpn-anw" aria-live="polite"></span></li>`).join('')}</ul><div class="vpn-row"><button type="button" class="btn vpn-chk" disabled>Vérifier</button><span class="mut vpn-cnt">0 / ${items.length}</span></div><div class="gfb"></div></div>`;
  const chk = $(el, '.vpn-chk'), cnt = $(el, '.vpn-cnt');
  el.addEventListener('click', e => {
    const bt = e.target.closest('.vpn-chip'); if (bt && !el.dataset.lock) { const li = bt.closest('li'); st[li.dataset.i] = +bt.dataset.k; $$(li, '.vpn-chip').forEach(x => x.setAttribute('aria-pressed', String(x === bt))); li.classList.remove('vpn-bad'); const n = Object.keys(st).length; cnt.textContent = `${n} / ${items.length}`; chk.disabled = n < items.length; return; }
    if (e.target.closest('.vpn-chk') && !chk.disabled) {
      let ok = 0; for (const x of items) { const li = $(el, `li[data-i="${x.i}"]`), good = st[x.i] === x.c; li.classList.toggle('vpn-bad', !good); li.classList.toggle('vpn-good', good); if (good) ok++; $(li, '.vpn-anw').innerHTML = (good ? '' : `<b>${esc(CATS[x.c])}</b> — `) + esc(x.w); }
      if (ok === items.length) { el.dataset.lock = 1; chk.disabled = true; K.fb(el, true, `<b>${ok} / ${items.length}.</b> C'est exactement la suite qu'Aurora déploie : IKEv2, AES-GCM, groupe 20, certificats et PFS.`); solve(); }
      else K.fb(el, false, `<b>${ok} / ${items.length}.</b> Les lignes en rouge expliquent leur classement : corrige-les puis vérifie à nouveau.`);
    }
  });
};

// ================================================================ 5. Par où part le paquet ?
// Préfixe le plus long d'abord ; à préfixe égal, la plus petite distance administrative parmi les routes dont l'interface est up ; égalité = ECMP.
function choose(routes, dst) {
  const ip = dst.split('.').reduce((a, x) => a * 256 + +x, 0);
  const inNet = (p, l) => { const n = p.split('.').reduce((a, x) => a * 256 + +x, 0); const m = l ? Math.pow(2, 32) - Math.pow(2, 32 - l) : 0; return Math.floor(ip / Math.pow(2, 32 - l)) === Math.floor(n / Math.pow(2, 32 - l)) || l === 0; };
  const live = routes.filter(r => r.up && inNet(r.p, r.l)); if (!live.length) return 'Aucune route : paquet jeté';
  const ml = Math.max(...live.map(r => r.l)), same = live.filter(r => r.l === ml), ad = Math.min(...same.map(r => r.ad)), win = same.filter(r => r.ad === ad);
  return win.length > 1 ? 'Partage de charge (ECMP) entre ' + win.map(r => r.via).join(' et ') : win[0].via;
}
const RT = [
  { dst: '10.1.0.10', r: [{ p: '10.1.0.0', l: 24, ad: 1, via: 'Tunnel0', up: true }, { p: '10.1.0.0', l: 24, ad: 250, via: 'Tunnel1', up: true }, { p: '0.0.0.0', l: 0, ad: 1, via: 'Gi0/0 (Internet)', up: true }], w: 'Même préfixe, distances 1 et 250 : la route flottante via Tunnel1 n\'est même pas installée tant que Tunnel0 est up.' },
  { dst: '10.1.0.10', r: [{ p: '10.1.0.0', l: 24, ad: 1, via: 'Tunnel0', up: false }, { p: '10.1.0.0', l: 24, ad: 250, via: 'Tunnel1', up: true }, { p: '0.0.0.0', l: 0, ad: 1, via: 'Gi0/0 (Internet)', up: true }], w: 'Tunnel0 est down (DPD a détecté la perte du pair) : sa route disparaît, la route flottante à 250 s\'installe. C\'est la bascule.' },
  { dst: '10.1.0.10', r: [{ p: '10.1.0.0', l: 24, ad: 1, via: 'Tunnel0', up: true }, { p: '10.1.0.0', l: 24, ad: 1, via: 'Tunnel1', up: true }, { p: '0.0.0.0', l: 0, ad: 1, via: 'Gi0/0 (Internet)', up: true }], w: 'Deux routes de même préfixe et de même distance : le routeur répartit les flux entre les deux tunnels. Le lien 4G facturé au volume porte la moitié du trafic : c\'est l\'erreur du jour du derby.' },
  { dst: '10.1.5.20', r: [{ p: '10.1.0.0', l: 16, ad: 1, via: 'Tunnel0', up: true }, { p: '10.1.5.0', l: 24, ad: 200, via: 'Tunnel2', up: true }, { p: '0.0.0.0', l: 0, ad: 1, via: 'Gi0/0 (Internet)', up: true }], w: 'Le préfixe le plus long gagne toujours, avant toute distance administrative : le /24 via Tunnel2 l\'emporte sur le /16, même à 200.' },
  { dst: '10.1.0.10', r: [{ p: '10.1.0.0', l: 24, ad: 1, via: 'Tunnel0 (track 10 : sonde en échec)', up: false }, { p: '10.1.0.0', l: 24, ad: 250, via: 'Tunnel1', up: true }, { p: '0.0.0.0', l: 0, ad: 1, via: 'Gi0/0 (Internet)', up: true }], w: 'L\'interface Tunnel0 est encore up, mais sa route dépend de l\'objet track 10, lui-même lié à une sonde IP SLA qui ne joint plus le hub : la route est retirée et la route flottante via Tunnel1 s\'installe.' },
  { dst: '10.1.0.10', r: [{ p: '10.1.0.0', l: 24, ad: 1, via: 'Tunnel0', up: false }, { p: '0.0.0.0', l: 0, ad: 1, via: 'Gi0/0 (Internet)', up: true }], w: 'Sans route de secours, la route par défaut attrape le trafic : il part <b>en clair</b> vers Internet, où il sera jeté (adresses privées). D\'où la règle : toujours une route de secours, ou une route « null0 » de grande distance pour ne jamais fuir.' },
];
G.GAMES.vpnRoute = (el, opts = {}, solve = () => {}) => K.rounds(el, RT.map(x => { const good = choose(x.r, x.dst); const pool = [...new Set([good, ...x.r.map(r => r.via), 'Partage de charge (ECMP) entre Tunnel0 et Tunnel1'])]; const o = K.shuffle(pool.slice(0, 4).includes(good) ? pool.slice(0, 4) : [good, ...pool.slice(0, 3)]); return { ...x, o, a: o.indexOf(good) }; }), (b, x, done) =>
  choice(b, `<p class="vpn-q">LYON doit envoyer un paquet vers <b>${x.dst}</b>. Par où part-il ?</p><table class="vpn-rt"><thead><tr><th scope="col">Route statique</th><th scope="col">Distance</th><th scope="col">Sortie</th><th scope="col">État</th></tr></thead><tbody>${x.r.map(r => `<tr class="${r.up ? '' : 'vpn-off'}"><td><code>${r.p}/${r.l}</code></td><td>${r.ad}</td><td>${esc(r.via)}</td><td>${r.up ? 'up' : 'down'}</td></tr>`).join('')}</tbody></table>`, x.o.map(esc), x.a, x.w, done), solve,
  'Ordre de décision : préfixe le plus long, puis distance administrative, parmi les routes dont l\'interface est up.');

// ================================================================ 6. Lis le debug (pannes injectées dans le vrai simulateur)
// Chaque manche construit deux routeurs avec le modèle du cours (G.VPN), y glisse UNE erreur, puis montre ce que
// « debug crypto ikev2 » et « show logging » afficheraient. L'apprenant choisit la correction.
const V = G.VPN;
const PSK = 'Aur0ra!VPN', PIP = '203.0.113.1', LIP = '198.51.100.2';
const side = (me, peer, peerIp, o) => `crypto ikev2 proposal PROP
 encryption ${o.enc || 'aes-gcm-256'}
 prf sha384
 group ${o.grp || '20'}
crypto ikev2 policy POL
 proposal PROP
crypto ikev2 keyring KR
 peer ${peer}
  address ${o.kaddr || peerIp}
  pre-shared-key ${o.psk || PSK}
crypto ikev2 profile PROF
 match identity remote address ${o.match || peerIp} 255.255.255.255
 authentication remote pre-share
 authentication local pre-share
 keyring local KR
crypto ipsec transform-set TS ${o.ts || 'esp-gcm 256'}
crypto ipsec profile IPS
 set transform-set TS
 set ikev2-profile PROF
interface Tunnel0
 ip address ${o.tip} 255.255.255.252
 tunnel source Gi0/0
 tunnel mode ipsec ipv4
 tunnel destination ${peerIp}
 tunnel protection ipsec profile IPS${o.extra ? '\n' + o.extra : ''}`;
function debugOf(pOpt, lOpt) {
  if (!V) return { PARIS: '', LYON: '', up: false };
  const spec = { wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0' }, hosts: [], routers: {
    PARIS: { ifs: { 'Gi0/0': { ip: PIP + '/24' } }, cfg: 'ip route 0.0.0.0 0.0.0.0 203.0.113.254\n' + side('PARIS', 'LYON', LIP, { tip: '172.16.0.1', ...pOpt }) },
    LYON: { ifs: { 'Gi0/0': { ip: LIP + '/24' } }, cfg: 'ip route 0.0.0.0 0.0.0.0 198.51.100.254\n' + side('LYON', 'PARIS', PIP, { tip: '172.16.0.2', ...lOpt }) } } };
  const L = V.createLab(spec), o = { PARIS: [], LYON: [] };
  for (const e of L.c.errs) o[e.rn].push(...e.msg.split('\n'));
  for (const e of L.c.pki) o[e.rn].push(...e.msg.split('\n'));
  return { PARIS: o.PARIS.slice(0, 9).join('\n'), LYON: o.LYON.slice(0, 9).join('\n'), up: L.c.sa.length > 0 };
}
const DBG = [
  { l: { grp: '19' }, o: ['Mettre le même groupe DH dans les propositions IKEv2', 'Corriger la clé pré-partagée du keyring de LYON', 'Ouvrir UDP 4500 sur le pare-feu de PARIS', 'Aligner les transform-sets ESP'], a: 0, w: '« Failed to find a matching policy » suivi de deux listes « Received » et « Expected » : c\'est IKE_SA_INIT. La seule différence est le groupe Diffie-Hellman (19 contre 20).' },
  { l: { psk: 'Aur0ra!Vpn' }, o: ['Mettre le même groupe DH dans les propositions IKEv2', 'Corriger la clé pré-partagée du keyring de LYON', 'Changer l\'identité attendue dans le profil de PARIS', 'Aligner les transform-sets ESP'], a: 1, w: 'IKE_SA_INIT a réussi (on est à « Verify peer\'s authentication data ») et la vérification échoue : les deux clés diffèrent. Ici, d\'une seule majuscule.' },
  { l: { ts: 'esp-aes 256 esp-sha256-hmac' }, o: ['Corriger la clé pré-partagée du keyring de LYON', 'Changer l\'identité attendue dans le profil de PARIS', 'Aligner les transform-sets ESP des deux routeurs', 'Mettre le même groupe DH dans les propositions IKEv2'], a: 2, w: 'L\'authentification est passée ; c\'est la Child SA qui est refusée : « IPsec policy invalid », ESP proposé en AES-CBC + SHA-256 alors que l\'autre côté attend esp-gcm 256.' },
  { p: { extra: 'ip access-list extended OUTSIDE-IN\n permit esp any any\n deny ip any any log\ninterface Gi0/0\n ip access-group OUTSIDE-IN in' }, o: ['Aligner les transform-sets ESP des deux routeurs', 'Corriger la clé pré-partagée du keyring de LYON', 'Changer l\'identité attendue dans le profil de PARIS', 'Autoriser UDP 500 (et 4500) dans l\'ACL d\'entrée de PARIS'], a: 3, w: 'Aucune réponse, des retransmissions jusqu\'au maximum, et sur PARIS un %SEC-6-IPACCESSLOGP qui refuse udp …(500) : l\'ACL d\'entrée ne laisse passer que l\'ESP. IKE n\'a jamais commencé.' },
  { p: { match: '198.51.100.20' }, o: ['Ouvrir UDP 4500 sur le pare-feu de PARIS', 'Changer l\'identité attendue dans le profil de PARIS (198.51.100.2)', 'Corriger la clé pré-partagée du keyring de LYON', 'Mettre le même groupe DH dans les propositions IKEv2'], a: 1, w: 'PARIS reçoit l\'identité 198.51.100.2 mais son profil attend 198.51.100.20 : « Failed to find a matching IKEv2 profile ». Aucun profil, donc aucune clé à comparer : AUTHENTICATION_FAILED.' },
];
G.GAMES.vpnDebug = (el, opts = {}, solve = () => {}) => K.rounds(el, DBG, (b, r, done) => {
  const d = debugOf(r.p || {}, r.l || {});
  choice(b, `<p class="vpn-q">Le tunnel PARIS ↔ LYON ne monte pas. Voici ce qu'affichent les deux routeurs (<code>debug crypto ikev2</code> et <code>show logging</code>). Quelle correction ?</p><div class="vpn-dbg">${['PARIS', 'LYON'].map(n => `<div><b>${n}</b><pre class="vpn-pre">${esc(d[n] || '(aucun message)')}</pre></div>`).join('')}</div>`, r.o.map(esc), r.a, r.w, done, 'vpn-col');
}, solve, 'Ces traces sont produites par le simulateur des missions, avec une seule erreur glissée dans la configuration.');

// ================================================================ 7. WireGuard : le routage par clé (AllowedIPs)
// Sortie : préfixe le plus long parmi les AllowedIPs de tous les pairs. Entrée : la source doit figurer dans les AllowedIPs du pair qui a chiffré.
const ip4 = s => s.split('.').reduce((a, x) => a * 256 + +x, 0);
const inP = (ip, pfx) => { const [n, l] = pfx.split('/'); const k = Math.pow(2, 32 - +l); return Math.floor(ip4(ip) / k) === Math.floor(ip4(n) / k); };
const PEERS = [{ n: 'LYON', a: ['172.16.0.2/32', '10.2.0.0/24'] }, { n: 'NANTES', a: ['172.16.0.6/32', '10.3.0.0/24'] }, { n: 'NOMADES', a: ['10.8.0.0/16'] }, { n: 'LYON-PRA', a: ['10.2.128.0/25'] }];
function wgOut(dst) { let best = null, bl = -1; for (const p of PEERS) for (const x of p.a) { const l = +x.split('/')[1]; if (inP(dst, x) && l > bl) { bl = l; best = p.n; } } return best || 'Aucun pair : pas d\'envoi dans le tunnel'; }
function wgIn(from, src) { const p = PEERS.find(x => x.n === from); return p.a.some(x => inP(src, x)) ? 'Accepté' : 'Rejeté'; }
const WG = [
  { k: 'out', dst: '10.2.0.50', w: '10.2.0.50 est dans 10.2.0.0/24 (pair LYON) mais pas dans 10.2.128.0/25 : seul LYON correspond.' },
  { k: 'out', dst: '10.2.128.20', w: 'Deux pairs couvrent cette adresse : LYON (/24) et LYON-PRA (/25). Comme pour une table de routage, le préfixe le plus long l\'emporte.' },
  { k: 'out', dst: '10.4.0.10', w: 'Aucun AllowedIPs ne couvre 10.4.0.0 : WireGuard n\'a aucun pair à qui confier ce paquet. Il n\'existe pas de « pair par défaut ».' },
  { k: 'in', from: 'NANTES', src: '10.2.0.50', w: 'Le paquet arrive chiffré par la clé de NANTES, mais sa source 10.2.0.50 n\'est pas dans les AllowedIPs de NANTES : il est jeté. C\'est ce qui empêche un pair d\'usurper les adresses d\'un autre.' },
  { k: 'in', from: 'NOMADES', src: '10.8.14.7', w: '10.8.14.7 est bien dans 10.8.0.0/16, la plage déclarée pour ce pair : accepté.' },
];
G.GAMES.vpnWg = (el, opts = {}, solve = () => {}) => K.rounds(el, WG.map(r => { const good = r.k === 'out' ? wgOut(r.dst) : wgIn(r.from, r.src); const o = r.k === 'out' ? K.shuffle([...new Set([good, 'LYON', 'NANTES', 'LYON-PRA', 'Aucun pair : pas d\'envoi dans le tunnel'])].slice(0, 4).concat([]).filter((x, i, A) => A.indexOf(x) === i)) : ['Accepté', 'Rejeté']; if (!o.includes(good)) o[0] = good; return { ...r, o, a: o.indexOf(good) }; }), (b, r, done) =>
  choice(b, `<p class="vpn-q">Configuration WireGuard de PARIS :</p><pre class="vpn-pre">${PEERS.map(p => `[Peer]  # ${p.n}\nAllowedIPs = ${p.a.join(', ')}`).join('\n\n')}</pre><p class="vpn-q">${r.k === 'out' ? `PARIS doit envoyer un paquet vers <b>${r.dst}</b>. À quel pair le confie-t-il ?` : `PARIS reçoit un paquet déchiffré avec la clé du pair <b>${r.from}</b>, de source <b>${r.src}</b>. Que fait-il ?`}</p>`, r.o.map(esc), r.a, r.w, done, r.k === 'in' ? '' : 'vpn-col'),
  solve, 'AllowedIPs sert deux fois : table de routage à la sortie, filtre de source à l\'entrée.');

// ================================================================ 8. Écris l'ACL miroir (saisie validée par le parseur IOS du simulateur)
// La ligne tapée est analysée comme sur le routeur (any, host, adresse + wildcard), puis comparée au miroir exact.
const ipn = x => x.split('.').reduce((a, y) => a * 256 + +y, 0);
function parseAce(line) {
  const t = String(line).trim().split(/\s+/); let i = 0; if (/^\d+$/.test(t[0])) i++;
  if (t[i] !== 'permit' || t[i + 1] !== 'ip') return null; i += 2;
  const one = () => { const k = (t[i] || '').toLowerCase(); if (k === 'any') { i++; return { n: 0, w: 0xFFFFFFFF }; } if (k === 'host') { const n = t[i + 1]; i += 2; return /^\d+\.\d+\.\d+\.\d+$/.test(n || '') ? { n: ipn(n), w: 0 } : null; } const n = t[i], w = t[i + 1]; i += 2; if (!/^\d+\.\d+\.\d+\.\d+$/.test(n || '') || !/^\d+\.\d+\.\d+\.\d+$/.test(w || '')) return null; const W = ipn(w); return { n: (ipn(n) & ~W) >>> 0, w: W }; };
  const s = one(); if (!s) return null; const d = one(); if (!d) return null; if (i !== t.length) return null; return { s, d };
}
const ACLR = [
  { me: 'PARIS', peer: 'LYON', acl: 'permit ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255', w: 'Source et destination inversées, wildcards inchangées : permit ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255.' },
  { me: 'PARIS', peer: 'NANTES', acl: 'permit ip 10.1.0.0 0.0.255.255 10.3.0.0 0.0.0.255', w: 'Chaque wildcard suit son réseau : le /16 de Paris garde 0.0.255.255, le /24 de Nantes garde 0.0.0.255. Réponse : permit ip 10.3.0.0 0.0.0.255 10.1.0.0 0.0.255.255.' },
  { me: 'PARIS', peer: 'le prestataire', acl: 'permit ip host 10.1.0.25 172.20.8.0 0.0.0.127', w: 'Un hôte seul s\'écrit « host 10.1.0.25 » (ou 10.1.0.25 0.0.0.0), et le /25 du prestataire garde sa wildcard 0.0.0.127. Réponse : permit ip 172.20.8.0 0.0.0.127 host 10.1.0.25.' },
];
G.GAMES.vpnAcl = (el, opts = {}, solve = () => {}) => K.rounds(el, ACLR, (b, r, done) => {
  const id = 'vpnacl' + (++uid), want = parseAce(r.acl);
  b.innerHTML = `<div class="vpn-g"><p class="vpn-q">ACL de chiffrement de <b>${esc(r.me)}</b> :</p><pre class="vpn-pre">ip access-list extended VPN-TRAFIC\n ${esc(r.acl)}</pre><p class="vpn-q">Écris la ligne à configurer chez <b>${esc(r.peer)}</b> pour que les sélecteurs soient en miroir exact.</p><div class="vpn-row"><label for="${id}">Ligne d'ACL</label><input id="${id}" class="vpn-in vpn-wide" autocomplete="off" spellcheck="false" placeholder="permit ip … …"><button type="button" class="btn vpn-ok">Valider</button></div></div>`;
  const inp = $(b, 'input'), btn = $(b, '.vpn-ok');
  const go = () => { if (b.dataset.lock || !inp.value.trim()) return; const got = parseAce(inp.value.trim().toLowerCase()); if (!got) { inp.classList.add('vpn-ko'); K.fb(el, false, '« % Invalid input detected » : la syntaxe attendue est « permit ip &lt;source&gt; &lt;destination&gt; » avec any, host A.B.C.D ou A.B.C.D wildcard.'); setTimeout(() => inp.classList.remove('vpn-ko'), 900); return; } b.dataset.lock = 1; inp.disabled = btn.disabled = true; const ok = got.s.n === want.d.n && got.s.w === want.d.w && got.d.n === want.s.n && got.d.w === want.s.w; inp.classList.add(ok ? 'vpn-okk' : 'vpn-ko'); done(ok, r.w + (ok ? '' : ' Un écart d\'une seule wildcard suffit à provoquer TS_UNACCEPTABLE.')); };
  btn.addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
}, solve, 'La validation analyse ta ligne comme le ferait le routeur : any, host ou adresse + wildcard.');

// ================================================================ 9. Que doit laisser passer fw01 ?
// Pour chaque scénario, l'apprenant coche les flux nécessaires ; la réponse se déduit des règles d'IPsec (NAT-T, AH, VPN SSL).
const FLOWS = [['udp500', 'UDP 500 (IKE)'], ['udp4500', 'UDP 4500 (NAT-T)'], ['esp', 'Protocole IP 50 (ESP)'], ['ah', 'Protocole IP 51 (AH)'], ['tcp443', 'TCP 443 (TLS)'], ['udp4501', 'UDP 4501 (IPsec GlobalProtect)'], ['gre', 'Protocole IP 47 (GRE)']];
function needed(sc) {
  if (sc.kind === 'gp') return ['tcp443', 'udp4501'];
  if (sc.kind === 'ssl') return ['tcp443'];
  return ['udp500', sc.nat ? 'udp4500' : sc.ah ? 'ah' : 'esp'];
}
const SC = [
  { kind: 'ipsec', nat: false, t: 'Routeur d\'agence avec une adresse publique fixe, tunnel IKEv2 + ESP vers le siège.', w: 'Sans NAT sur le chemin : UDP 500 pour IKE, puis l\'ESP natif (protocole 50). Pas de port 4500 : NAT-T ne s\'active que si une NAT est détectée.' },
  { kind: 'ipsec', nat: true, t: 'Box 4G derrière le CGNAT d\'un opérateur mobile, tunnel IKEv2 + ESP vers le siège.', w: 'IKEv2 démarre sur UDP 500, détecte la NAT, puis tout passe sur UDP 4500, ESP compris : l\'ESP natif n\'est plus utilisé.' },
  { kind: 'gp', t: 'Portables de commerciaux avec GlobalProtect, connexion au portail puis à la passerelle de fw01.', w: 'Le portail et le repli SSL utilisent TCP 443 ; le tunnel IPsec de GlobalProtect utilise UDP 4501. Pas d\'IKE ici : GlobalProtect échange ses clés dans la session TLS avec le portail et la passerelle.' },
  { kind: 'ipsec', nat: false, ah: true, t: 'Vieux partenaire qui impose AH (intégrité seule, sans chiffrement), adresses publiques des deux côtés.', w: 'IKE sur UDP 500, puis AH, protocole 51. AH authentifie aussi l\'en-tête IP : il est incompatible avec toute NAT, et ne chiffre rien. À faire évoluer vers ESP.' },
  { kind: 'ipsec', nat: false, t: 'Tunnel GRE over IPsec (le paquet GRE, avec OSPF dedans, est chiffré par IPsec) entre deux routeurs aux adresses publiques fixes.', w: 'Le GRE (protocole 47) voyage à l\'intérieur de l\'ESP : le pare-feu ne le voit jamais. Il suffit d\'UDP 500 et de l\'ESP, comme pour une VTI. Ouvrir le GRE en plus laisserait passer du GRE en clair.' },
  { kind: 'ssl', t: 'Prestataire qui se connecte au VPN SSL d\'un ancien boîtier, en mode TLS uniquement.', w: 'Un VPN SSL en mode TLS ne demande que TCP 443. Pas d\'IKE, pas d\'ESP : tout le tunnel est dans la session TLS.' },
];
// opts.only : indices des situations à jouer (le chapitre 6 garde GlobalProtect pour le chapitre 8, où il est expliqué)
G.GAMES.vpnFlows = (el, opts = {}, solve = () => {}) => K.rounds(el, Array.isArray(opts.only) ? opts.only.map(i => SC[i]).filter(Boolean) : SC, (b, r, done) => {
  const need = needed(r);
  b.innerHTML = `<div class="vpn-g"><p class="vpn-q">${esc(r.t)}<br><b>Coche ce que fw01 doit autoriser, et rien de plus.</b></p><div class="vpn-flows">${FLOWS.map(([k, l]) => `<label class="vpn-flow"><input type="checkbox" value="${k}"><span>${esc(l)}</span></label>`).join('')}</div><div class="vpn-row"><button type="button" class="btn vpn-ok">Valider</button></div></div>`;
  const btn = $(b, '.vpn-ok');
  btn.addEventListener('click', () => {
    if (b.dataset.lock) return; b.dataset.lock = 1; btn.disabled = true;
    const got = $$(b, 'input:checked').map(x => x.value), ok = got.length === need.length && need.every(x => got.includes(x));
    $$(b, '.vpn-flow').forEach(l => { const v = $(l, 'input').value, want = need.includes(v); $(l, 'input').disabled = true; l.classList.add(want ? 'vpn-need' : got.includes(v) ? 'vpn-extra' : 'vpn-none'); });
    done(ok, `${r.w} Flux nécessaires : ${need.map(k => FLOWS.find(f => f[0] === k)[1]).join(', ')}.`);
  });
}, solve, 'Ouvrir un flux inutile élargit la surface d\'attaque ; en oublier un casse le tunnel.');
})(typeof window !== 'undefined' ? window : globalThis);
