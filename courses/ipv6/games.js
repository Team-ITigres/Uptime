/* Uptime — cours IPv6 : mini-jeux propres au métier. Tous vérifient la réponse avec l'arithmétique IPv6
   du simulateur (G.V6), pas avec une liste de chaînes figées : toute écriture correcte est acceptée. */
(function (G) {
'use strict';
const K = G.GAMEKIT, esc = K.esc, V = G.V6;
const $ = (r, s) => r.querySelector(s);
let uid = 0;
// champ de saisie + bouton, validé par une fonction qui renvoie [ok, explication]
function ask(b, html, label, ph, check, done) {
  const id = 'v6g' + (++uid);
  b.innerHTML = `<div class="v6-g">${html}<div class="v6-g-row"><label for="${id}">${esc(label)}</label><input id="${id}" class="v6-g-in" autocomplete="off" spellcheck="false" placeholder="${esc(ph)}"><button type="button" class="btn v6-g-ok">Valider</button></div></div>`;
  const inp = $(b, 'input'), btn = $(b, '.v6-g-ok');
  const go = () => { if (b.dataset.lock || !inp.value.trim()) return; b.dataset.lock = 1; inp.disabled = btn.disabled = true; const [ok, why] = check(inp.value.trim()); inp.classList.add(ok ? 'v6-ok' : 'v6-ko'); done(ok, why); };
  btn.addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) { /* aperçu */ } }, 30);
}
const code = s => `<code class="v6-mono">${esc(s)}</code>`;

// ------------------------------------------------------------------ 0a. compter en hexadécimal (4 bits = 1 chiffre)
const HEXREF = '0–9 comme d\'habitude, puis a = 10 · b = 11 · c = 12 · d = 13 · e = 14 · f = 15';
G.GAMES.v6Hex = (el, opts = {}, solve = () => {}) => K.rounds(el, [
  { h: 'a', w: 'a vaut 10, soit 8 + 2 : 1010. Tu le liras dans 2001:db8:<b>a</b>0:: , le préfixe d\'Aurora.' },
  { h: '5', w: '5 = 4 + 1 : 0101. De 0 à 9, un chiffre hexadécimal s\'écrit comme en décimal.' },
  { h: 'f', w: 'f = 15 = 8 + 4 + 2 + 1 : les quatre bits allumés. C\'est le plus grand chiffre ; ff:fe ou ffff reviendront souvent.' },
  { h: 'c', w: 'c = 12 = 8 + 4 : 1100. Le premier octet de la MAC bc:24:… se lit donc b = 1011, c = 1100.' },
], (b, r, done) => {
  const W8 = [8, 4, 2, 1], st = [0, 0, 0, 0];
  const val = () => st.reduce((s, v, i) => s + v * W8[i], 0);
  b.innerHTML = `<div class="v6-g"><p>Allume les bits pour former le chiffre hexadécimal <b class="v6-big">${esc(r.h)}</b>.</p><div class="v6-bits" role="group" aria-label="Quatre bits, de poids 8, 4, 2 et 1">${W8.map((w, i) => `<button type="button" class="v6-flag v6-bit" data-i="${i}" aria-pressed="false"><b>0</b><small>vaut ${w}</small></button>`).join('')}</div><p class="v6-hexout" aria-live="polite"></p><p class="v6-ref">${esc(HEXREF)}</p><button type="button" class="btn v6-g-ok">Valider</button></div>`;
  const out = $(b, '.v6-hexout');
  const paint = () => { const v = val(); out.innerHTML = `binaire <code>${st.join('')}</code> = décimal <b>${v}</b> = hexadécimal <code>${v.toString(16)}</code>`; };
  paint();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return;
    const f = e.target.closest('.v6-bit');
    if (f) { const i = +f.dataset.i; st[i] ^= 1; f.setAttribute('aria-pressed', st[i] ? 'true' : 'false'); f.classList.toggle('on', !!st[i]); $(f, 'b').textContent = st[i]; paint(); return; }
    if (e.target.closest('.v6-g-ok')) {
      b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; });
      const ok = val() === parseInt(r.h, 16);
      done(ok, (ok ? '' : `Tu as formé ${val().toString(16)}. Attendu : ${parseInt(r.h, 16).toString(2).padStart(4, '0')}. `) + r.w);
    }
  });
}, solve, 'L\'hexadécimal compte de 0 à 15 avec un seul chiffre. Chaque chiffre vaut exactement 4 bits : c\'est pour ça qu\'on l\'utilise pour écrire des adresses binaires. Tu l\'as déjà croisé dans les adresses MAC.');

// ------------------------------------------------------------------ 0b. longueur de préfixe : combien de /64 ?
G.GAMES.v6Prefix = (el, opts = {}, solve = () => {}) => K.rounds(el, [
  { n: 256, a: 56, w: '/56 : il reste 8 bits (2 chiffres hexadécimaux) avant le /64, donc 2<sup>8</sup> = 256 réseaux, de :4000: à :40ff:. C\'est le bloc réservé au stade.' },
  { n: 16, a: 60, w: '/60 : 4 bits libres, un seul chiffre hexadécimal, donc 16 réseaux, de :4000: à :400f:.' },
  { n: 65536, a: 48, w: '/48 : les 16 bits du 4e groupe sont libres, 2<sup>16</sup> = 65 536 réseaux. C\'est tout le site d\'Aurora.' },
], (b, r, done) => {
  const id = 'v6r' + (++uid), base = '4000';
  b.innerHTML = `<div class="v6-g"><p>Règle la longueur du préfixe pour qu'il contienne exactement <b>${r.n.toLocaleString('fr-FR')}</b> réseaux /64.</p><div class="v6-g-row v6-rng"><label for="${id}">Longueur</label><input id="${id}" type="range" min="48" max="64" step="4" value="64"><b class="v6-big v6-len"></b></div><p class="v6-pfx" aria-live="polite"></p><button type="button" class="btn v6-g-ok">Valider</button></div>`;
  const inp = $(b, 'input'), out = $(b, '.v6-pfx'), len = $(b, '.v6-len');
  const paint = () => {
    const L = +inp.value, fix = (L - 48) / 4, free = 4 - fix, cnt = 16 ** free;
    const g = base.slice(0, fix).split('').map(c => `<span class="fx">${c}</span>`).join('') + '<span class="fr">x</span>'.repeat(free);
    len.textContent = '/' + L; inp.setAttribute('aria-valuetext', `/${L}, ${cnt} réseaux /64`);
    out.innerHTML = `<code class="v6-mono"><span class="fx">2001:db8:a0:</span>${g}::/${L}</code><br>${free} chiffre${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''} (${free * 4} bits) avant le /64 → <b>${cnt.toLocaleString('fr-FR')}</b> réseau${cnt > 1 ? 'x' : ''} /64` + (free ? `, de :${base.slice(0, fix)}${'0'.repeat(free)}: à :${base.slice(0, fix)}${'f'.repeat(free)}:` : '');
  };
  inp.addEventListener('input', paint); paint();
  $(b, '.v6-g-ok').addEventListener('click', () => {
    if (b.dataset.lock) return; b.dataset.lock = 1; inp.disabled = true; $(b, '.v6-g-ok').disabled = true;
    const ok = +inp.value === r.a;
    done(ok, (ok ? '' : `Attendu : /${r.a}. `) + r.w);
  });
}, solve, 'Le /48 d\'Aurora est fixé par l\'opérateur. Chaque cran de 4 bits fixe un chiffre hexadécimal de plus dans le 4e groupe, et divise par 16 le nombre de réseaux /64 disponibles.');

// ------------------------------------------------------------------ 1. forme canonique (RFC 5952)
G.GAMES.v6Compress = (el, opts = {}, solve = () => {}) => K.rounds(el, [
  { full: '2001:0db8:00a0:0010:0000:0000:0000:0001', w: 'On supprime les zéros de tête de chaque groupe (00a0 → a0, 0010 → 10) et on remplace la plus longue suite de groupes nuls par « :: ».' },
  { full: '2001:0db8:0000:0000:00a0:0000:0000:0000', w: 'Deux suites de zéros : celle de trois groupes (en fin) gagne. Compresser la première donnerait 2001:db8::a0:0:0:0, valide mais non canonique.' },
  { full: 'fe80:0000:0000:0000:be24:11ff:fe5e:7a01', w: 'L\'adresse lien-local de adm-ql01 : fe80::, puis l\'identifiant EUI-64 tel quel, en minuscules.' },
  { full: '2001:0db8:0000:0000:0001:0000:0000:0001', w: 'Égalité de longueur (deux suites de deux groupes) : la RFC 5952 compresse la première. Un seul « :: » par adresse, sinon on ne saurait plus combien de zéros il remplace.' },
  { full: '2001:0db8:00a0:ffff:0000:0000:0000:0000', w: 'Les quatre derniers groupes sont nuls : 2001:db8:a0:ffff::. C\'est le début du /64 des loopbacks d\'Aurora.' },
  { full: '2001:0db8:0001:0000:0001:0000:0001:0001', w: 'Un groupe nul isolé ne se compresse pas en « :: » (RFC 5952, § 4.2.2) : on écrit 0.' },
], (b, r, done) => {
  const canon = V.f6(V.p6(r.full));
  ask(b, `<p>Écris la forme <b>canonique</b> (RFC 5952) de :</p><p>${code(r.full)}</p>`, 'Forme compressée', 'ex. 2001:db8::1', v => {
    const n = V.p6(v);
    if (n == null) return [false, `« ${esc(v)} » n'est même pas une adresse IPv6 valide (deux « :: » ? groupe de plus de 4 chiffres ?). Réponse : ${code(canon)}. ${r.w}`];
    if (n !== V.p6(r.full)) return [false, `Ce n'est pas la même adresse : tu as perdu ou ajouté des zéros significatifs. Réponse : ${code(canon)}. ${r.w}`];
    if (v.toLowerCase() !== canon || v !== v.toLowerCase()) return [false, `Même adresse, mais pas la forme canonique (minuscules, plus longue suite compressée, pas de « :: » pour un seul groupe). Réponse : ${code(canon)}. ${r.w}`];
    return [true, r.w];
  }, done);
}, solve, 'Chaque manche : une adresse développée, à écrire comme le ferait un outil conforme à la RFC 5952.');

// ------------------------------------------------------------------ 2. SLAAC et EUI-64
G.GAMES.v6Slaac = (el, opts = {}, solve = () => {}) => K.rounds(el, [
  { host: 'adm-ql01', mac: 'bc:24:11:5e:7a:01', pfx: '2001:db8:a0:10::/64', w: 'bc = 1011 1100 : on inverse le 7e bit (U/L), bc devient be. On insère ff:fe au milieu : be24:11ff:fe5e:7a01.' },
  { host: 'kiosk01', mac: 'bc:24:11:40:00:10', pfx: '2001:db8:a0:40::/64', w: 'be24:11ff:fe40:0010, soit be24:11ff:fe40:10 une fois les zéros de tête retirés.' },
  { host: 'rt-siege Gi0/0/1', mac: '0c1f.a3b2.4c01', pfx: 'fe80::/64', w: '0c = 0000 1100 → 0e. L\'adresse lien-local par défaut de Gi0/0/1 est fe80::e1f:a3ff:feb2:4c01, d\'où l\'intérêt de fixer fe80::1.' },
  { host: 'srv-dhcp01', mac: 'bc:24:11:a1:05:47', pfx: '2001:db8:a0:20::/64', w: 'Même mécanique. Mais un serveur ne s\'adresse pas en SLAAC : son adresse changerait avec sa carte réseau. On lui donne ::547.' },
  { host: 'un portable Windows', mac: '00:1a:2b:3c:4d:5e', pfx: '2001:db8:a0:10::/64', w: '00 → 02. Note : Windows, macOS, iOS et Android n\'utilisent plus l\'EUI-64 mais des identifiants stables opaques (RFC 7217) et temporaires (RFC 8981).' },
], (b, r, done) => {
  const q = V.pp(r.pfx), want = V.netOf(q.n, 64) | V.eui64(r.mac);
  ask(b, `<p>${esc(r.host)} a la MAC ${code(r.mac)} et reçoit le préfixe ${code(r.pfx)}.</p><p>Quelle adresse forme-t-il en <b>EUI-64</b> ?</p>`, 'Adresse SLAAC', 'préfixe + identifiant d\'interface', v => {
    const n = V.p6(v.replace(/\/\d+$/, ''));
    if (n == null) return [false, `Adresse invalide. Réponse : ${code(V.f6(want))}. ${r.w}`];
    if (n === want) return [true, r.w];
    const noflip = V.netOf(q.n, 64) | (V.eui64(r.mac) ^ (1n << 57n));
    if (n === noflip) return [false, `Presque : tu as oublié d'inverser le bit U/L (7e bit du premier octet). Réponse : ${code(V.f6(want))}. ${r.w}`];
    return [false, `Réponse : ${code(V.f6(want))}. ${r.w}`];
  }, done);
}, solve, 'Découpe la MAC en deux, insère ff:fe, inverse le 7e bit. Puis colle l\'identifiant derrière le /64.');

// ------------------------------------------------------------------ 3. plan d'adressage : découper le /48
G.GAMES.v6Plan = (el, opts = {}, solve = () => {}) => K.rounds(el, [
  { q: 'Le /48 d\'Aurora est <code>2001:db8:a0::/48</code>. On numérote le 4e groupe comme le VLAN. Quel est le /64 du VLAN 30 (Wi-Fi invités) ?', a: '2001:db8:a0:30::/64', w: 'Le 4e groupe (bits 49 à 64) est l\'identifiant de sous-réseau : 65 536 /64 dans un /48. VLAN 30 → :30:. On écrit 30 en hexadécimal « visuel » : lisible par tous, au prix de quelques valeurs inutilisées.' },
  { q: 'Le stade reçoit un <code>/56</code> à lui pour ses futurs VLAN : le bloc qui commence à <code>2001:db8:a0:4000::</code>. Écris ce préfixe.', a: '2001:db8:a0:4000::/56', w: 'Un /56 = 256 /64. Commencer à :4000: aligne le bloc sur une frontière de 8 bits : :4000: à :40ff:.' },
  { q: 'Dans ce /56 du stade, quel est le dernier /64 disponible ?', a: '2001:db8:a0:40ff::/64', w: 'Les 8 bits restants vont de 00 à ff : le dernier /64 est :40ff:.' },
  { q: 'Les liens de transit sont pris dans <code>2001:db8:a0:fff0::/64</code> en <code>/127</code>. Quel est le préfixe du 3e lien (le 1er étant ::0/127) ?', a: '2001:db8:a0:fff0::4/127', w: '/127 = 2 adresses : ::0-1, ::2-3, ::4-5. Le 3e lien est ::4/127 (siège ::4, boutique ::5). On réserve quand même un /64 entier par lien, par simplicité de plan.' },
  { q: 'Combien de /64 tient un /48 ? Écris le préfixe du tout dernier /64 de <code>2001:db8:a0::/48</code>.', a: '2001:db8:a0:ffff::/64', w: '2^16 = 65 536 sous-réseaux : de :0000: à :ffff:. Aurora y range ses loopbacks.' },
], (b, r, done) => {
  const A = V.pp(r.a);
  ask(b, `<p>${r.q}</p>`, 'Préfixe', 'adresse/longueur', v => {
    const q = V.pp(v);
    if (!q) return [false, `Écris un préfixe complet, longueur comprise. Réponse : ${code(r.a)}. ${r.w}`];
    if (q.l !== A.l) return [false, `Mauvaise longueur de préfixe (/${q.l}). Réponse : ${code(r.a)}. ${r.w}`];
    if (V.netOf(q.n, q.l) !== V.netOf(A.n, A.l)) return [false, `Réponse : ${code(r.a)}. ${r.w}`];
    return [true, r.w];
  }, done);
}, solve, 'Un /48, 16 bits de sous-réseau, des /64 partout où il y a des hôtes.');

// ------------------------------------------------------------------ 4. drapeaux des annonces RA
const FL = [['M', 'Managed (M)', 'adresses par DHCPv6'], ['O', 'Other (O)', 'autres paramètres par DHCPv6'], ['A', 'Autonomous (A)', 'SLAAC sur le préfixe']];
G.GAMES.v6Flags = (el, opts = {}, solve = () => {}) => K.rounds(el, [
  { s: 'VLAN 10 des postes : SLAAC pour l\'adresse, mais le DNS doit venir d\'un serveur DHCPv6 (IOS ne publie pas RDNSS ici).', a: { M: 0, O: 1, A: 1 }, w: 'SLAAC + DHCPv6 sans état : A = 1, O = 1, M = 0. C\'est la mission 3.' },
  { s: 'VLAN 40 du stade : chaque borne doit avoir une adresse tracée dans un bail, aucune adresse auto-générée.', a: { M: 1, O: 1, A: 0 }, w: 'DHCPv6 avec état : M = 1 (O est implicite mais on le met souvent), et A = 0 pour qu\'aucune adresse SLAAC n\'apparaisse.' },
  { s: 'Wi-Fi invités : des centaines de téléphones Android, qui ne savent pas faire de DHCPv6 avec état.', a: { M: 0, O: 1, A: 1 }, w: 'Android ne demande pas d\'adresse en DHCPv6 avec état (IA_NA) : un réseau M = 1, A = 0 le laisserait sans adresse globale. SLAAC obligatoire, DNS par O = 1 (ou RDNSS).' },
  { s: 'Lien de transit /127 entre deux routeurs : adresses statiques, aucun hôte.', a: { M: 0, O: 0, A: 0 }, w: 'Rien à autoconfigurer : sur un transit, on coupe même les RA (ipv6 nd ra suppress all). Tous les drapeaux à 0.' },
  { s: 'VLAN 20 des serveurs : adresses statiques, mais on veut que les serveurs puissent découvrir la passerelle.', a: { M: 0, O: 0, A: 0 }, w: 'Le RA sert ici à annoncer le routeur ; le préfixe peut être annoncé avec A = 0 (no-autoconfig) pour qu\'aucun serveur ne prenne d\'adresse dynamique par erreur.' },
], (b, r, done) => {
  const st = { M: 0, O: 0, A: 0 };
  b.innerHTML = `<div class="v6-g"><p>${esc(r.s)}</p><div class="v6-flags" role="group" aria-label="Drapeaux de l'annonce RA">${FL.map(([k, l, d]) => `<button type="button" class="v6-flag" data-k="${k}" aria-pressed="false"><b>${k} = <span>0</span></b><small>${esc(l)} · ${esc(d)}</small></button>`).join('')}</div><button type="button" class="btn v6-g-ok">Valider la combinaison</button></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return;
    const f = e.target.closest('.v6-flag');
    if (f) { const k = f.dataset.k; st[k] ^= 1; f.setAttribute('aria-pressed', st[k] ? 'true' : 'false'); f.classList.toggle('on', !!st[k]); $(f, 'span').textContent = st[k]; return; }
    if (e.target.closest('.v6-g-ok')) {
      b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; });
      const ok = FL.every(([k]) => st[k] === r.a[k]);
      done(ok, (ok ? '' : `Attendu : M = ${r.a.M}, O = ${r.a.O}, A = ${r.a.A}. `) + r.w);
    }
  });
}, solve, 'Allume les drapeaux que tu mettrais dans les annonces RA de ce segment.');

// ------------------------------------------------------------------ 5. adresse multicast sollicitée
G.GAMES.v6Snode = (el, opts = {}, solve = () => {}) => K.rounds(el, [
  { a: '2001:db8:a0:10::1', k: 'sn', w: 'On garde les 24 derniers bits (00:00:01) derrière ff02::1:ff : ff02::1:ff00:1. Tous les routeurs dont l\'adresse finit par ::1 écoutent ce groupe.' },
  { a: 'fe80::be24:11ff:fe5e:7a01', k: 'sn', w: '24 derniers bits : 5e:7a01 → ff02::1:ff5e:7a01. Le même groupe sert pour l\'adresse globale SLAAC du poste, qui partage son identifiant.' },
  { a: 'ff02::1:ff5e:7a01', k: 'mac', w: 'Une adresse multicast IPv6 devient la MAC 33:33 suivie des 32 derniers bits : 33:33:ff:5e:7a:01. La carte réseau filtre sans réveiller le processeur.' },
  { a: '2001:db8:a0:20::547', k: 'sn', w: '…::547 : les 24 derniers bits sont 00:05:47 → ff02::1:ff00:547.' },
  { a: 'ff02::2', k: 'mac', w: 'Tous les routeurs du lien : 33:33:00:00:00:02. C\'est la cible des sollicitations de routeur (RS).' },
], (b, r, done) => {
  const n = V.p6(r.a);
  if (r.k === 'sn') {
    const want = V.solNode(n);
    ask(b, `<p>Un voisin veut résoudre l'adresse ${code(r.a)}. À quel groupe <b>multicast sollicité</b> envoie-t-il son Neighbor Solicitation ?</p>`, 'Groupe multicast', 'ff02::1:ff…', v => { const x = V.p6(v); return x === want ? [true, r.w] : [false, `Réponse : ${code(V.f6(want))}. ${r.w}`]; }, done);
  } else {
    const want = '33:33:' + (n & 0xffffffffn).toString(16).padStart(8, '0').match(/../g).join(':');
    ask(b, `<p>Quelle adresse <b>MAC de destination</b> porte une trame Ethernet envoyée au groupe ${code(r.a)} ?</p>`, 'MAC', '33:33:…', v => { const x = v.toLowerCase().replace(/[-.]/g, ':'); const norm = x.replace(/:/g, '').length === 12 ? x.replace(/:/g, '').match(/../g).join(':') : x; return norm === want ? [true, r.w] : [false, `Réponse : ${code(want)}. ${r.w}`]; }, done);
  }
}, solve, 'IPv6 n\'a plus de broadcast : la résolution d\'adresse vise un groupe multicast calculé à partir de l\'adresse cherchée.');
})(typeof window !== 'undefined' ? window : globalThis);
