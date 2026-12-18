/* Uptime — cours QoS : mini-jeux propres au métier. Chacun calcule la réponse avec le modèle du simulateur (G.QOS) :
   valeurs DSCP et octet ToS, débit par appel selon le codec, seau à jetons d'un policer, frontière de confiance,
   et un « mixeur » de politique LLQ/CBWFQ évalué par le même moteur de files d'attente que les missions. */
(function (G) {
'use strict';
const K = G.GAMEKIT, esc = K.esc, Q = G.QOS;
const $ = (r, s) => r.querySelector(s);
let uid = 0;
// champ de saisie + bouton, validé par une fonction qui renvoie [ok, explication]
function ask(b, html, label, ph, check, done) {
  const id = 'qsg' + (++uid);
  b.innerHTML = `<div class="qs-g">${html}<div class="qs-g-row"><label for="${id}">${esc(label)}</label><input id="${id}" class="qs-g-in" autocomplete="off" spellcheck="false" placeholder="${esc(ph)}"><button type="button" class="btn qs-g-ok">Valider</button></div></div>`;
  const inp = $(b, 'input'), btn = $(b, '.qs-g-ok');
  const go = () => { if (b.dataset.lock || !inp.value.trim()) return; b.dataset.lock = 1; inp.disabled = btn.disabled = true; const [ok, why] = check(inp.value.trim()); inp.classList.add(ok ? 'qs-ok' : 'qs-ko'); done(ok, why); };
  btn.addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) { /* aperçu */ } }, 30);
}
const code = s => `<code class="qs-mono">${esc(s)}</code>`;
const NAME = n => Q.dscpName(n).toUpperCase();
// lit un DSCP saisi : nom (EF, AF31, CS1) ou décimal
const readDscp = v => Q.dscpParse(String(v).trim().toLowerCase());
// lit un octet ToS : décimal ou hexadécimal 0x..
const readTos = v => { const s = String(v).trim().toLowerCase(); if (/^0x[0-9a-f]{1,2}$/.test(s)) return parseInt(s, 16); if (/^\d{1,3}$/.test(s) && +s <= 255) return +s; return null; };

// ------------------------------------------------------------------ 1. DSCP, PHB et octet ToS
G.GAMES.qsDscp = (el, opts = {}, solve = () => {}) => K.rounds(el, [
  { k: 'dscp', n: 46, w: 'EF (Expedited Forwarding, RFC 3246) vaut 46 : binaire 101110. C\'est la valeur de la voix dans toute la RFC 4594.' },
  { k: 'dscp', n: 26, w: 'AFxy vaut 8x + 2y : AF31 = 24 + 2 = 26. La classe x donne la file, y la priorité de rejet (1 = gardé le plus longtemps).' },
  { k: 'tos', n: 46, w: 'Le DSCP occupe les 6 bits de poids fort de l\'ancien octet ToS : ToS = DSCP × 4. EF → 184, soit 0xB8. C\'est la valeur de « tos 184 » dans IP SLA et de « ping -Q 0xb8 ».' },
  { k: 'name', tos: 0x88, w: '0x88 = 136 ; 136 / 4 = 34 = AF41, la visioconférence interactive (RFC 4594).' },
  { k: 'dscp', n: 8, w: 'CS1 = 8 : la classe « scavenger » ou « lower effort » (RFC 8622 recommande désormais LE = DSCP 1, mais CS1 reste très répandu dans les réseaux d\'entreprise).' },
  { k: 'tos', n: 24, w: 'CS3 = 24, ToS = 96 (0x60). Cisco l\'utilise pour la signalisation d\'appel ; la RFC 4594 recommande CS5 : vérifie ce qu\'envoient tes postes.' },
  { k: 'name', tos: 0x48, w: '0x48 = 72 ; 72 / 4 = 18 = AF21, les données transactionnelles (billetterie, ERP).' },
], (b, r, done) => {
  if (r.k === 'dscp') return ask(b, `<p>Quelle est la valeur <b>décimale</b> du DSCP ${code(NAME(r.n))} ?</p>`, 'DSCP', 'ex. 34', v => { const n = /^\d+$/.test(v) ? +v : null; return [n === r.n, n === r.n ? r.w : `Réponse : ${r.n}. ${r.w}`]; }, done);
  if (r.k === 'tos') return ask(b, `<p>Quel <b>octet ToS</b> (décimal ou 0x…) faut-il pour émettre en ${code(NAME(r.n))} ?</p>`, 'ToS', 'ex. 0xb8 ou 184', v => { const t = readTos(v); const ok = t === r.n * 4; return [ok, ok ? r.w : `Réponse : ${r.n * 4} (0x${(r.n * 4).toString(16)}). ${t != null && t === r.n ? 'Tu as donné le DSCP, pas l\'octet ToS : il faut décaler de deux bits (les bits ECN). ' : ''}${r.w}`]; }, done);
  return ask(b, `<p>Une capture montre l\'octet ToS ${code('0x' + r.tos.toString(16))}. Quel <b>PHB</b> (nom ou valeur DSCP) ?</p>`, 'PHB', 'ex. AF31', v => { const n = readDscp(v); const ok = n === r.tos >> 2; return [ok, ok ? r.w : `Réponse : ${NAME(r.tos >> 2)} (${r.tos >> 2}). ${r.w}`]; }, done);
}, solve, 'Les valeurs DSCP se calculent : CSx = 8x, AFxy = 8x + 2y, EF = 46, et l\'octet ToS vaut DSCP × 4.');

// ------------------------------------------------------------------ 2. débit d'un appel et dimensionnement de la LLQ
G.GAMES.qsVoiceBw = (el, opts = {}, solve = () => {}) => K.rounds(el, [
  { codec: 'g711', ptime: 20, l2: 18, w: 'G.711 : 160 octets de voix toutes les 20 ms + 40 octets IP/UDP/RTP + 18 octets Ethernet = 218 octets × 50 paquets/s × 8 = 87,2 kbit/s.' },
  { codec: 'g729', ptime: 20, l2: 18, w: 'G.729 : 20 octets de voix + 40 + 18 = 78 octets × 50 × 8 = 31,2 kbit/s. Les en-têtes pèsent trois fois plus que la voix.' },
  { codec: 'g711', ptime: 30, l2: 18, w: 'Avec 30 ms par paquet : 240 octets de voix + 58 = 298 octets × 33,3 paquets/s × 8 ≈ 79,5 kbit/s. Moins d\'en-têtes, mais 10 ms de délai de plus.' },
  { codec: 'g711', ptime: 20, l2: 22, w: 'Sur un lien 802.1Q, l\'étiquette ajoute 4 octets : 222 × 50 × 8 = 88,8 kbit/s.' },
  { calls: 10, codec: 'g711', w: '10 × 87,2 = 872 kbit/s. Une LLQ à 1 000 kbit/s laisse une marge pour la signalisation de rafale et un appel de plus, sans dépasser le tiers du lien recommandé par les guides de conception.' },
], (b, r, done) => {
  if (r.calls) {
    const need = r.calls * Q.callBw(r.codec);
    return ask(b, `<p>Le soir du derby, <b>${r.calls} appels ${Q.CODEC[r.codec].label}</b> simultanés traversent le lien Ethernet. Quel débit (kbit/s) donnes-tu à la commande ${code('priority')} ?</p>`, 'priority (kbit/s)', 'ex. 750', v => {
      const x = +String(v).replace(',', '.'); if (!(x > 0)) return [false, `Il faut un nombre de kbit/s. ${r.w}`];
      if (x < need) return [false, `${x} kbit/s ne suffit pas : ${r.calls} appels font ${need.toFixed(1)} kbit/s, et la LLQ est policée en cas de congestion. Les appels en trop perdraient des paquets. ${r.w}`];
      if (x > 19000 * 0.33) return [false, `${x} kbit/s dépasse le tiers d'un lien de 19 Mbit/s : la file prioritaire pourrait affamer les données si un flux EF non désiré s'y glisse. ${r.w}`];
      return [true, `${x} kbit/s couvre les ${need.toFixed(1)} kbit/s nécessaires. ${r.w}`];
    }, done);
  }
  const exp = Q.callBw(r.codec, r.ptime, r.l2);
  return ask(b, `<p>Débit <b>par appel et par sens</b>, en-têtes compris, pour ${code(Q.CODEC[r.codec].label)}, paquétisation ${r.ptime} ms, en-tête de couche 2 de ${r.l2} octets ?</p>`, 'kbit/s', 'ex. 87,2', v => {
    const x = +String(v).replace(',', '.'); const ok = Math.abs(x - exp) <= 0.6;
    return [ok, ok ? r.w : `Réponse : ${String(exp).replace('.', ',')} kbit/s. ${Math.abs(x - Q.CODEC[r.codec].kbps) < 1 ? 'Tu as donné le débit du codec seul : sur le réseau, chaque paquet porte aussi 40 octets IP/UDP/RTP et l\'en-tête Ethernet. ' : ''}${r.w}`];
  }, done);
}, solve, 'Débit = (charge utile + 40 octets IP/UDP/RTP + en-tête L2) × paquets par seconde × 8.');

// ------------------------------------------------------------------ 3. seau à jetons d'un policer (srTCM sans Be)
G.GAMES.qsBucket = (el, opts = {}, solve = () => {}) => {
  const cir = 1000000, bc = 3000; // 1 Mbit/s, Bc = 3 000 octets
  const arr = [[0, 1500], [1, 1500], [2, 1500], [14, 1000], [16, 1500], [40, 1500], [41, 1500], [42, 1500]];
  // calcul exact : le seau se remplit à CIR/8 octets par seconde, plafonné à Bc
  let tok = bc, last = 0; const ans = arr.map(([t, sz]) => { tok = Math.min(bc, tok + (t - last) / 1000 * cir / 8); last = t; const ok = tok >= sz; const before = tok; if (ok) tok -= sz; return { ok, before: Math.floor(before), after: Math.floor(tok) }; });
  let i = 0, score = 0;
  el.innerHTML = `<div class="game qs-bk"><p class="qs-bk-i">Policer ${code('police cir 1000000 bc 3000')} : le seau contient au plus 3 000 octets et se remplit de 125 octets par milliseconde. Pour chaque paquet, décide : <b>conform</b> (transmis) ou <b>exceed</b> (jeté).</p>
  <div class="qs-bk-row"><div class="qs-bk-buck" aria-hidden="true"><i></i></div><div class="qs-bk-pk"></div></div>
  <div class="qs-bk-btns"><button type="button" class="btn" data-v="1">conform</button><button type="button" class="btn ghost" data-v="0">exceed</button></div>
  <ol class="qs-bk-log"></ol><div class="gfb" aria-live="polite"></div></div>`;
  const pk = $(el, '.qs-bk-pk'), bar = $(el, '.qs-bk-buck i'), log = $(el, '.qs-bk-log');
  let shown = bc;
  const draw = () => { bar.style.height = Math.round(shown / bc * 100) + '%'; if (i < arr.length) pk.innerHTML = `Paquet ${i + 1} / ${arr.length} : <b>${arr[i][1]} octets</b> à t = <b>${arr[i][0]} ms</b>${i ? ` (dernier paquet à ${arr[i - 1][0]} ms)` : ''}`; };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-v]'); if (!t || i >= arr.length) return;
    const v = t.dataset.v === '1', a = ans[i]; const ok = v === a.ok; if (ok) score++;
    log.insertAdjacentHTML('beforeend', `<li class="${ok ? 'qs-ok' : 'qs-ko'}">t=${arr[i][0]} ms, ${arr[i][1]} o : seau à ${a.before} o → <b>${a.ok ? 'conform' : 'exceed'}</b>${ok ? '' : ' (pas ta réponse)'}</li>`);
    shown = a.after; i++; draw();
    if (i >= arr.length) { $(el, '.qs-bk-btns').hidden = true; K.fb(el, score >= 6, `<b>${score} / ${arr.length}.</b> Le policer ne retarde jamais un paquet : il le laisse passer ou le jette (ou le remarque) <b>immédiatement</b>. Après une rafale, il faut attendre que le seau se remplisse : c'est ce qui casse le débit de TCP, là où un shaper aurait mis les paquets en attente.`); solve(score / arr.length); }
    else K.fb(el, ok, ok ? 'Exact.' : `Non : le seau contenait ${a.before} octets.`);
  });
  draw();
};

// ------------------------------------------------------------------ 4. frontière de confiance sur un 2960-X
G.GAMES.qsTrust = (el, opts = {}, solve = () => {}) => {
  const P = [
    { p: 'Gi1/0/3', who: 'Poste IP de l\'accueil (PC branché derrière)', a: 'phone', w: 'Un téléphone Cisco détecté par CDP : on fait confiance à son marquage (trust device cisco-phone + trust dscp). Si un PC est branché à la place, la confiance tombe.' },
    { p: 'Gi1/0/20', who: 'Encodeur de l\'écran géant (marque tout en EF)', a: 'none', w: 'Un équipement qui marque « à sa guise » reste non fiable : le commutateur réécrit son DSCP à 0. Si la vidéo mérite une classe, c\'est le réseau qui la marque (AF41, CS4 ou CS5), jamais EF.' },
    { p: 'Gi1/0/22', who: 'Codec de visio de la régie, géré par la DSI', a: 'dscp', w: 'Équipement maîtrisé, qui marque AF41 comme prévu : confiance DSCP sur ce port uniquement.' },
    { p: 'Gi1/0/48', who: 'Lien montant vers rt-stade', a: 'dscp', w: 'Entre équipements du réseau, on fait confiance : sinon la voix qui revient du siège perdrait EF en entrant dans le commutateur.' },
    { p: 'Gi1/0/36', who: 'Borne Wi-Fi invités (pont local)', a: 'none', w: 'Le trafic d\'invités ne doit jamais choisir sa classe : non fiable, et idéalement marqué CS1 au routeur.' },
  ];
  const L = { phone: 'trust device cisco-phone + trust dscp', dscp: 'mls qos trust dscp', none: 'aucune confiance (DSCP réécrit à 0)' };
  el.innerHTML = `<div class="game qs-tr"><p>${code('mls qos')} est actif sur ${code('sw-stade')}. Choisis l'état de confiance de chaque port, puis vérifie.</p>
  <div class="qs-tr-list">${P.map((x, k) => `<div class="qs-tr-row"><div><b class="qs-mono">${esc(x.p)}</b><span>${esc(x.who)}</span></div><select aria-label="Confiance du port ${esc(x.p)}" data-k="${k}"><option value="">— choisir —</option>${Object.entries(L).map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></div>`).join('')}</div>
  <button type="button" class="btn qs-tr-go">Vérifier la frontière</button><div class="gfb" aria-live="polite"></div></div>`;
  $(el, '.qs-tr-go').addEventListener('click', () => {
    const sel = [...el.querySelectorAll('select')]; let bad = [];
    sel.forEach((s, k) => { const ok = s.value === P[k].a; s.classList.toggle('qs-ko', !ok); s.classList.toggle('qs-ok', ok); if (!ok) bad.push(P[k]); });
    if (!bad.length) { K.fb(el, true, '<b>Frontière propre.</b> ' + P.map(x => `${esc(x.p)} : ${x.w}`).join('<br>')); solve(); }
    else K.fb(el, false, bad.map(x => `<b>${esc(x.p)}</b> : ${x.w}`).join('<br>'));
  });
};

// ------------------------------------------------------------------ 5. mixeur de politique : le vrai moteur de files d'attente
G.GAMES.qsMixer = (el, opts = {}, solve = () => {}) => {
  const spec = { net: { devs: ['rt-siege', 'rt-stade'], flows: { V1: { calls: 8 }, S1: {}, VI1: {}, M1: {}, B1: { dscp: 8 }, N1: {} } } };
  const L = Q.createLab(spec); const d = L.D['rt-siege'];
  d.cmaps = { VOIX: { any: true, m: [{ t: 'dscp', v: [46] }] }, VISIO: { any: true, m: [{ t: 'dscp', v: [34] }] }, SAUVEGARDE: { any: true, m: [{ t: 'dscp', v: [8] }] }, SIGNALISATION: { any: true, m: [{ t: 'dscp', v: [24] }] } };
  // opts.noShape : version du chapitre 4, avant le shaper (chapitre 5) : la sortie est déjà ramenée à 19 Mbit/s
  const noShape = !!opts.noShape;
  const st = { shape: noShape ? 19 : 25, prio: 300, vis: 10, bkp: 60, fq: false };
  const S = [['shape', 'Shaper parent (Mbit/s)', 15, 25, 0.5], ['prio', 'priority VOIX (kbit/s)', 0, 3000, 50], ['vis', 'bandwidth remaining VISIO (%)', 0, 60, 5], ['bkp', 'bandwidth remaining SAUVEGARDE (%)', 0, 60, 5]].filter(s => !(noShape && s[0] === 'shape'));
  el.innerHTML = `<div class="game qs-mx"><p>Lien opérateur : <b>20 Mbit/s</b>. Huit appels G.711 (environ 87 kbit/s chacun), une visio de 2,5 Mbit/s, la billetterie, la navigation et une sauvegarde marquée CS1. ${noShape ? `Ici, la sortie de ${code('rt-siege')} est déjà ramenée à 19 Mbit/s, pour que la file se forme sur le routeur (tu verras comment au chapitre 5). Règle les files : le moteur des missions recalcule tout à chaque réglage.` : `Règle la politique de ${code('rt-siege')} : le moteur de files d'attente des missions recalcule tout à chaque réglage.`}</p>
  <div class="qs-mx-grid"><div class="qs-mx-ctl">${S.map(([k, t, a, b, s]) => `<label class="qs-mx-l">${esc(t)} <b data-v="${k}"></b><input type="range" min="${a}" max="${b}" step="${s}" value="${st[k]}" data-k="${k}"></label>`).join('')}<label class="qs-mx-c"><input type="checkbox" data-k="fq"> fair-queue dans class-default</label></div>
  <div class="qs-mx-out" aria-live="polite"></div></div><pre class="qs-mx-cfg"></pre><div class="gfb"></div></div>`;
  const out = $(el, '.qs-mx-out'), cfg = $(el, '.qs-mx-cfg'); let done = false;
  const run = () => {
    const def = Math.max(0, 100 - st.vis - st.bkp - 5);
    const ch = [{ name: 'SIGNALISATION', bwr: { pct: 5 } }, { name: 'VISIO', bwr: st.vis ? { pct: st.vis } : null }, { name: 'SAUVEGARDE', bwr: st.bkp ? { pct: st.bkp } : null }, { name: 'class-default', bwr: def ? { pct: def } : null, fq: st.fq }];
    if (st.prio > 0) ch.unshift({ name: 'VOIX', prio: { kbps: st.prio } });
    d.pmaps = { ENFANT: { cls: ch.map(c => Object.assign({ name: c.name, prio: null, bw: null, bwr: null, fq: false, wred: null, ql: null, police: null, set: null, shape: null, child: null }, c)) },
      PARENT: { cls: [{ name: 'class-default', prio: null, bw: null, bwr: null, fq: false, wred: null, ql: null, police: null, set: null, shape: { avg: Math.round(st.shape * 1e6) }, child: 'ENFANT' }] } };
    d.ifs['GigabitEthernet0/0/0'].sp.out = 'PARENT';
    const c = Q.compute(L); const f = c.fl;
    const ok = { mos: f.V1.mos >= 4.2, vis: f.VI1.loss < 0.005, met: f.M1.thr >= 2900, bkp: f.B1.thr >= 1000, prov: !c.eg['rt-siege'].prov.bloat };
    out.innerHTML = [['MOS voix', f.V1.mos.toFixed(2), ok.mos], ['Pertes visio', (f.VI1.loss * 100).toFixed(1) + ' %', ok.vis], ['Billetterie', (f.M1.thr / 1000).toFixed(1) + ' Mbit/s', ok.met], ['Sauvegarde', (f.B1.thr / 1000).toFixed(1) + ' Mbit/s', ok.bkp], ['File opérateur', c.eg['rt-siege'].prov.bloat ? 'saturée' : 'vide', ok.prov]]
      .map(([k, v, g]) => `<div class="qs-mx-k ${g ? 'qs-ok' : 'qs-ko'}"><span>${k}</span><b>${String(v).replace('.', ',')}</b></div>`).join('');
    S.forEach(([k]) => { $(el, `[data-v="${k}"]`).textContent = String(st[k]).replace('.', ','); });
    cfg.textContent = `policy-map ENFANT\n${st.prio > 0 ? ` class VOIX\n  priority ${st.prio}\n` : ''} class SIGNALISATION\n  bandwidth remaining percent 5\n${st.vis ? ` class VISIO\n  bandwidth remaining percent ${st.vis}\n` : ''}${st.bkp ? ` class SAUVEGARDE\n  bandwidth remaining percent ${st.bkp}\n` : ''} class class-default\n  bandwidth remaining percent ${def}${st.fq ? '\n  fair-queue' : ''}${noShape ? '' : `\npolicy-map PARENT\n class class-default\n  shape average ${Math.round(st.shape * 1e6)}\n  service-policy ENFANT`}`;
    const all = Object.values(ok).every(Boolean);
    if (all && !done) { done = true; K.fb(el, true, '<b>Politique équilibrée.</b> ' + (noShape ? 'La file est sur le routeur, la LLQ' : 'Le shaper sous le CIR ramène la file chez toi, la LLQ') + ' couvre les huit appels (698 kbit/s), la visio a sa part et la sauvegarde prend ce qui reste sans rien affamer.'); solve(); }
    else if (!all) K.fb(el, false, !ok.prov ? 'Tant que le shaper dépasse le CIR, la file pleine est chez l\'opérateur : ta politique ne s\'applique jamais.' : !ok.mos ? 'La voix souffre : sa file prioritaire est-elle assez grande pour huit appels ?' : !ok.vis ? 'La visio perd des paquets : donne-lui une part du reste.' : !ok.met ? 'La billetterie est à l\'étroit derrière la sauvegarde.' : 'La sauvegarde ne doit pas être affamée non plus.');
  };
  el.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; st[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value; run(); });
  run();
};

// ------------------------------------------------------------------ 0. congestion : d'où viennent la file, le délai et les pertes
// Modèle volontairement simple : lien de 20 Mbit/s, file de l'opérateur limitée à 500 ms (10 Mbit), une seconde au rythme choisi.
G.GAMES.qsQueue = (el, opts = {}, solve = () => {}) => {
  const LINK = 20, BASE = 4, CAP = 10, PROP = 8; // Mbit/s, voix + billetterie, taille de file (Mbit), propagation (ms)
  let x = 8, seenLow = false, seenHigh = false, moved = false, done = false;
  const fmt = n => String(Math.round(n * 10) / 10).replace('.', ',');
  el.innerHTML = `<div class="game qs-mx qs-q"><p>Le lien siège → stade écoule <b>20 Mbit/s</b>, pas un de plus. La voix (1 Mbit/s) et la billetterie (3 Mbit/s) passent en permanence. Fais varier la <b>sauvegarde</b> et regarde ce qui arrive à un paquet de voix au bout d'une seconde. Trouve un réglage où tout va bien, puis un où la voix attend plus de 150 ms.</p>
  <div class="qs-mx-grid"><div class="qs-mx-ctl"><label class="qs-mx-l">Sauvegarde Veeam (Mbit/s) <b data-v="x"></b><input type="range" min="0" max="30" step="1" value="${x}" data-k="x"></label>
  <div class="qs-q-pipe" aria-hidden="true"><span class="qs-q-lbl">File d'attente</span><div class="qs-q-bar"><i></i></div><span class="qs-q-cap">capacité de la file : 500 ms</span></div></div>
  <div class="qs-mx-out" aria-live="polite"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const out = $(el, '.qs-mx-out'), bar = $(el, '.qs-q-bar i');
  const run = () => {
    const off = BASE + x, sent = Math.min(off, LINK), extra = Math.max(0, off - LINK);
    const q = Math.min(extra, CAP), lost = Math.max(0, extra - CAP);
    const wait = q / LINK * 1000, delay = PROP + wait, loss = lost / off * 100;
    $(el, '[data-v="x"]').textContent = x;
    bar.style.width = Math.round(q / CAP * 100) + '%';
    bar.className = wait >= 150 ? 'qs-q-hot' : wait > 0 ? 'qs-q-mid' : '';
    out.innerHTML = [['Ce qui arrive', fmt(off) + ' Mbit/s', off <= LINK], ['Ce qui sort (débit)', fmt(sent) + ' Mbit/s', true], ['En attente dans la file', fmt(q * 125) + ' ko', q === 0], ['Délai d\'un paquet de voix', Math.round(delay) + ' ms', delay < 150], ['Paquets jetés (pertes)', fmt(loss) + ' %', loss === 0]]
      .map(([k, v, g]) => `<div class="qs-mx-k ${g ? 'qs-ok' : 'qs-ko'}"><span>${k}</span><b>${v}</b></div>`).join('');
    if (moved && off <= LINK) seenLow = true;
    if (delay >= 150) seenHigh = true;
    if (done) return;
    if (seenLow && seenHigh) { done = true; K.fb(el, true, '<b>Voilà une congestion.</b> Rien n\'est cassé : il arrive simplement plus de paquets que le lien ne peut en faire sortir. L\'excédent attend dans une <b>file d\'attente</b>, et chaque paquet de voix patiente derrière ceux de la sauvegarde : c\'est du <b>délai</b>. Quand la file déborde, les paquets en trop sont jetés : ce sont les <b>pertes</b>. Et le débit qui sort, lui, reste bloqué à 20 Mbit/s.'); solve(); return; }
    if (off <= LINK) K.fb(el, true, `Tout ce qui arrive (${fmt(off)} Mbit/s) sort aussitôt : aucune file ne se forme, la voix ne met que le temps du trajet, ${PROP} ms.${seenHigh ? '' : ' Pousse maintenant la sauvegarde.'}`);
    else if (lost > 0) K.fb(el, false, `La file est pleine : la voix attend ${Math.round(wait)} ms et ${fmt(loss)} % des paquets sont jetés, voix comprise.${seenLow ? '' : ' Reviens maintenant à un réglage où tout passe.'}`);
    else K.fb(el, wait < 150, `Il arrive ${fmt(extra)} Mbit/s de trop : ils s'empilent dans la file. La voix attend ${Math.round(wait)} ms derrière la sauvegarde.${wait < 150 ? ' Pousse encore.' : seenLow ? '' : ' Reviens maintenant à un réglage où tout passe.'}`);
  };
  el.addEventListener('input', e => { if (e.target.dataset.k !== 'x') return; x = +e.target.value; moved = true; run(); });
  run();
};

// ------------------------------------------------------------------ 6. lire l'octet ToS d'une capture (DSCP + ECN)
G.GAMES.qsCapture = (el, opts = {}, solve = () => {}) => {
  const ECN = ['Not-ECT (pas d\'ECN)', 'ECT(1)', 'ECT(0)', 'CE (congestion signalée)'];
  const R = [
    { line: '18:40:12.123456 IP (tos 0xb8, ttl 63, id 0, offset 0, flags [DF], proto UDP (17), length 200)\n    10.10.110.21.16404 > 10.20.120.31.18210: UDP, length 172', who: 'un téléphone du siège', w: '0xb8 = 1011 1000 : DSCP 101110 = 46 (EF), ECN 00. La voix part bien marquée.' },
    { line: '18:40:12.401877 IP (tos 0x20, ttl 64, id 51234, offset 0, flags [DF], proto TCP (6), length 1500)\n    10.10.20.30.49822 > 10.20.20.31.2500: Flags [.], seq 1:1449, ack 1, win 501, length 1448', who: 'srv-bkp01 après la règle nftables', w: '0x20 = 32 ; 32 / 4 = 8 : CS1, ECN 00. Le marquage à la source fonctionne.' },
    { line: '18:40:13.002113 IP (tos 0x8a, ttl 62, id 7731, offset 0, flags [DF], proto UDP (17), length 1214)\n    10.10.10.60.50020 > 10.20.10.60.50020: UDP, length 1186', who: 'le codec de visio', w: '0x8a = 1000 1010 : DSCP 100010 = 34 (AF41), ECN 10 = ECT(0). La visio annonce qu\'elle sait réagir à l\'ECN.' },
    { line: '18:40:13.557902 IP (tos 0x4b, ttl 62, id 912, offset 0, flags [DF], proto TCP (6), length 1500)\n    10.10.20.25.443 > 10.20.10.45.51544: Flags [.], seq 1:1449, ack 1, win 2048, length 1448', who: 'la billetterie, au stade', w: '0x4b = 0100 1011 : DSCP 010010 = 18 (AF21), ECN 11 = CE. Un équipement du chemin a signalé une congestion au lieu de jeter le paquet (WRED avec ECN ou AQM).' },
    { line: '18:40:14.880014 IP (tos 0x0, ttl 62, id 0, offset 0, flags [DF], proto UDP (17), length 200)\n    10.20.120.31.18210 > 10.10.110.21.16404: UDP, length 172', who: 'un téléphone du stade, vu au siège', w: 'tos 0x0 : DSCP 0, best effort. Le téléphone marque pourtant EF : quelque chose l\'a effacé en route : un commutateur qui ne fait pas confiance au marquage, par exemple (chapitre 6).' },
  ];
  K.rounds(el, R, (b, r, done) => {
    const t = parseInt(r.line.match(/tos 0x([0-9a-f]+)/)[1], 16); const d = t >> 2, e = t & 3;
    const opts = [`${Q.dscpName(d).toUpperCase()} (${d}), ${ECN[e]}`];
    const alt = [[t, ECN[0]], [d === 46 ? 40 : d === 8 ? 32 : d === 34 ? 36 : d === 18 ? 19 : 46, ECN[e]], [d, ECN[(e + 3) % 4]]];
    alt.forEach(([x, ec]) => { const lbl = `${Q.dscpName(x > 63 ? x >> 2 : x).toUpperCase()} (${x > 63 ? x >> 2 : x}), ${ec}`; if (!opts.includes(lbl) && opts.length < 3) opts.push(lbl); });
    while (opts.length < 3) opts.push(`${Q.dscpName((d + 8) % 64).toUpperCase()} (${(d + 8) % 64}), ${ECN[e]}`);
    const order = opts.map((o, k) => ({ o, k })).sort((x, y) => ((x.o.length * 7 + t) % 5) - ((y.o.length * 7 + t) % 5));
    b.innerHTML = `<div class="qs-g"><p>Capture <code class="qs-mono">tcpdump -nn -v</code> sur le chemin de ${esc(r.who)} :</p><pre class="qs-cap">${esc(r.line)}</pre><p>Que contient l'octet ToS ?</p>${order.map((x, j) => `<button type="button" class="opt" data-j="${x.k}">${esc(x.o)}</button>`).join('')}</div>`;
    b.addEventListener('click', ev => { const x = ev.target.closest('[data-j]'); if (!x || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach(y => { y.disabled = true; if (y.dataset.j === '0') y.classList.add('right'); }); const ok = x.dataset.j === '0'; if (!ok) x.classList.add('wrong'); done(ok, r.w); });
  }, solve, 'Divise l\'octet ToS : les 6 premiers bits donnent le DSCP (valeur / 4), les 2 derniers l\'ECN.');
};
})(typeof window !== 'undefined' ? window : globalThis);
