/* Uptime — cours btsip : outils du navigateur simulé. Quatre outils partagent l'état L avec les terminaux :
   calc   Calculette réseau (adresse, voisins, découpage, besoin, nombres, IPv6)
   plan   Plan d'adressage (réseaux, adresses, carte, règles de nommage, historique)
   postes Prise en main à distance (Paramètres de Windows 11, panneau d'une imprimante ou d'une caméra)
   fiches Demandes des utilisateurs, documents et fiche d'évolution
   Chaque outil mémorise sa page dans L.ui.route (« outil/page/élément ») pour les boutons Précédent et Suivant. */
(function (G) {
'use strict';
const B = G.BIP;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const I = (d, c = '') => `<svg class="ipb-i ${c}" viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
const IC = {
  calc: '<rect x="3.5" y="2.5" width="13" height="15" rx="2"/><path d="M6.5 6h7M6.5 10h1M9.5 10h1M12.5 10h1M6.5 13.5h1M9.5 13.5h1M12.5 13.5h1"/>', list: '<path d="M7 5h10M7 10h10M7 15h10M3.5 5h.5M3.5 10h.5M3.5 15h.5"/>', map: '<rect x="2.5" y="5" width="15" height="10" rx="1.5"/><path d="M7 5v10M12 5v10"/>',
  rule: '<path d="M4 3h9l3 3v11H4zM7 9h6M7 12.5h6"/>', clock: '<circle cx="10" cy="10" r="7"/><path d="M10 6v4l3 2"/>', plus: '<path d="M10 4v12M4 10h12"/>', edit: '<path d="M4 16l1-3.5L13 4.500l2.500 2.500L7.500 15z"/>', bin: '<path d="M4 6h12M8 6V4h4v2M6 6l.8 10h6.400L14 6"/>', ok: '<path d="M4 10.500l4 4 8-9"/>', ko: '<path d="M5 5l10 10M15 5L5 15"/>', warn: '<path d="M10 3l7.500 13.500h-15zM10 8v4M10 14.300v.2"/>', info: '<circle cx="10" cy="10" r="7.200"/><path d="M10 9v5M10 6.200v.2"/>',
  net: '<path d="M10 3v5M4 16v-4h12v4M10 8v4"/><circle cx="10" cy="3" r="1.500"/>', pc: '<rect x="3" y="4" width="14" height="9" rx="1.500"/><path d="M7 16.500h6"/>', srv: '<rect x="4" y="3" width="12" height="6" rx="1.500"/><rect x="4" y="11" width="12" height="6" rx="1.500"/><path d="M7 6h.2M7 14h.2"/>', print: '<path d="M6 7V3h8v4M4 7h12v7H4zM6.500 12h7v5h-7z"/>', cam: '<rect x="3" y="6" width="10" height="8" rx="2"/><path d="M13 9l4-2v6l-4-2"/>', cog: '<circle cx="10" cy="10" r="3"/><path d="M10 2.500v2.500M10 15v2.500M2.500 10H5M15 10h2.500M4.700 4.700l1.800 1.800M13.500 13.500l1.800 1.800M15.300 4.700l-1.800 1.800M6.500 13.500l-1.800 1.800"/>', user: '<circle cx="10" cy="7" r="3.200"/><path d="M4 17c.6-3.500 3-5 6-5s5.400 1.500 6 5"/>', mail: '<rect x="3" y="5" width="14" height="10" rx="1.500"/><path d="M3.500 6l6.500 5 6.500-5"/>', doc: '<path d="M5 2.500h7l3.500 3.500v11.500H5zM12 2.500V6h3.500"/>', check: '<rect x="3.500" y="3.500" width="13" height="13" rx="2"/><path d="M6.500 10l2.500 2.500 4.500-5"/>', up: '<path d="M10 15V5M5.500 9.500L10 5l4.500 4.500"/>', down: '<path d="M10 5v10M5.500 10.500L10 15l4.500-4.500"/>', cut: '<circle cx="5.500" cy="14.500" r="2"/><circle cx="14.500" cy="14.500" r="2"/><path d="M7 13l7-10M13 13L6 3"/>', two: '<circle cx="5" cy="10" r="2.500"/><circle cx="15" cy="10" r="2.500"/><path d="M7.500 10h5"/>', ruler: '<path d="M2.500 7h15v6h-15zM6 7v2.500M9 7v3.500M12 7v2.500M15 7v3.500"/>', six: '<path d="M13 4c-5 1-7 5-6.500 9a3.500 3.500 0 1 0 7-1c0-2-1.500-3-3.200-3S7 10 6.600 11.500"/>', home: '<path d="M3 9.500L10 3.500l7 6M5 8.500V16h10V8.500"/>', back: '<path d="M12 4l-6 6 6 6"/>', chev: '<path d="M8 4l6 6-6 6"/>',
};
const icon = (n, c) => I(IC[n] || IC.info, c);
const num = n => Number(n).toLocaleString('fr-FR').replace(/ | /g, ' ');
const pl = (n, s, p) => `${num(n)} ${n > 1 ? p || s + 's' : s}`;

// ---------------------------------------------------------------- cadre commun aux outils
// def = { id, nom, icone, pages: [[clé, libellé, icône]], page(app, clé, reste) → html, apres?(app), actions: { nom(app, el, ev) }, saisie?(app, el) }
function outil(def) {
  const monter = (el, ctx) => {
    const L = ctx.L; const app = { el, ctx, L, def, st: {}, route: null, msg: null };
    const base = 'https://' + def.hote + '/';
    app.draw = () => {
      const [, cle, ...reste] = app.route.split('/'); const f = document.activeElement, id = f && el.contains(f) ? f.id : null, sel = id && f.selectionStart != null && /text|search/.test(f.type || '') ? [f.selectionStart, f.selectionEnd] : null; const y = el.querySelector('.ipb-main'), sc = y ? y.scrollTop : 0;
      el.innerHTML = `<div class="ipb-root ${def.cls || ''}"><header class="ipb-top"><span class="ipb-logo">${icon(def.icone)}</span><b>${def.nom}</b><span class="ipb-org">Aurora · service informatique</span></header>
        <div class="ipb-body"><nav class="ipb-nav" aria-label="${def.nom}">${def.pages.filter(p => !p[3] || p[3](L)).map(p => `<button type="button" data-go="${p[0]}" class="${p[0] === cle ? 'on' : ''}" ${p[0] === cle ? 'aria-current="page"' : ''}>${icon(p[2])}<span>${p[1]}</span></button>`).join('')}</nav>
        <main class="ipb-main">${app.msg ? note(app.msg[0], app.msg[1]) : ''}${def.page(app, cle, reste)}</main></div></div>`;
      const m = el.querySelector('.ipb-main'); if (m && app.keep) m.scrollTop = sc; app.keep = false; app.msg = null;
      if (id) { const n = el.querySelector('#' + id); if (n) { n.focus({ preventScroll: true }); if (sel && n.setSelectionRange) try { n.setSelectionRange(...sel); } catch (e) { /* type sans sélection */ } } }
      if (def.apres) def.apres(app); if (G.Uptime && G.Uptime.typo) G.Uptime.typo(el);
    };
    app.go = (r, silent) => { app.route = def.id + '/' + r; L.ui.route = app.route; L.ui[def.id + 'R'] = app.route; app.draw(); if (!silent) { ctx.setUrl(base + r); ctx.changed(); } };
    app.redraw = () => { app.keep = true; app.draw(); ctx.changed(); };
    app.say = (k, t) => { app.msg = [k, t]; };
    const act = (e, attr) => { const b = e.target.closest(`[data-${attr}]`); return b && el.contains(b) ? b : null; };
    const onClick = e => {
      const g = act(e, 'go'); if (g) { app.st = {}; app.go(g.dataset.go); return; }
      const b = act(e, 'do'); if (b && !b.disabled && !/^(FORM|SELECT|INPUT|TEXTAREA)$/.test(b.tagName)) { e.preventDefault(); const f = def.actions[b.dataset.do]; if (f) f(app, b, e); }
    };
    const onSubmit = e => { e.preventDefault(); const f = def.actions[e.target.dataset.do]; if (f) f(app, e.target, e); };
    const onInput = e => { const f = e.target.dataset.on && def.actions[e.target.dataset.on]; if (f) f(app, e.target, e); };
    const onKey = e => { if (e.key === 'Escape' && app.st.modal) { e.stopPropagation(); app.st.modal = null; app.redraw(); } };
    el.addEventListener('click', onClick); el.addEventListener('submit', onSubmit); el.addEventListener('input', onInput); el.addEventListener('keydown', onKey);
    const saved = L.ui[def.id + 'R']; app.route = saved || def.id + '/' + def.pages[0][0]; L.ui.route = app.route; app.draw(); ctx.setUrl(base + app.route.split('/').slice(1).join('/'));
    return { go: r => { if (typeof r === 'string' && r.startsWith(def.id + '/')) { app.st = {}; app.go(r.slice(def.id.length + 1)); } else app.draw(); }, destroy() { el.removeEventListener('click', onClick); el.removeEventListener('submit', onSubmit); el.removeEventListener('input', onInput); el.removeEventListener('keydown', onKey); } };
  };
  monter.def = def; return monter;
}
const note = (k, t) => `<div class="ipb-note ${k}" role="status">${icon(k === 'ok' ? 'ok' : k === 'ko' ? 'warn' : 'info')}<div>${t}</div></div>`;
const head = (t, s, extra = '') => `<div class="ipb-head"><div><h2>${t}</h2>${s ? `<p>${s}</p>` : ''}</div>${extra}</div>`;
const field = (id, lab, val, o = {}) => `<label class="ipb-f ${o.cls || ''}" for="${id}"><span>${lab}</span><input id="${id}" name="${o.name || id}" type="text" value="${esc(val)}" autocomplete="off" spellcheck="false" ${o.on ? `data-on="${o.on}"` : ''} ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.dis ? 'disabled' : ''}>${o.help ? `<small>${o.help}</small>` : ''}</label>`;
const select = (id, lab, val, opts, o = {}) => `<label class="ipb-f ${o.cls || ''}" for="${id}"><span>${lab}</span><select id="${id}" name="${o.name || id}" ${o.on ? `data-on="${o.on}"` : ''}>${opts.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>${o.help ? `<small>${o.help}</small>` : ''}</label>`;
const vals = f => { const o = {}; f.querySelectorAll('input,select,textarea').forEach(x => { if (x.name) o[x.name] = x.type === 'checkbox' ? x.checked : x.value.trim(); }); return o; };
const btn = (t, d, o = {}) => `<button type="${o.submit ? 'submit' : 'button'}" class="ipb-b ${o.cls || ''}" ${d ? `data-do="${d}"` : ''} ${o.v != null ? `data-v="${esc(o.v)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.aria ? `aria-label="${esc(o.aria)}"` : ''}>${o.ic ? icon(o.ic) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const kv = rows => `<dl class="ipb-kv">${rows.map(r => `<div class="${r[2] || ''}"><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('')}</dl>`;

// ================================================================ 1. calculette réseau
const POIDS = [128, 64, 32, 16, 8, 4, 2, 1];
const PFX = [8, 16, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30];
const calcSt = L => (L.ui.calc = L.ui.calc || { ip: '10.10.10.57', l: 24, a: '10.10.10.57', b: '10.10.10.20', vl: 24, d: '10.10.30.0', dl: 24, dn: 26, n: 40, v: 57, s: '2001:0db8:00a0:0010:0000:0000:0000:0001' });
// Les 32 bits d'une adresse, coupés par la ligne du masque
function bitsRow(n, l, o = {}) {
  const bs = B.bin4(n), dec = B.f4(n).split('.');
  return `<div class="ipb-bits ${o.sm ? 'sm' : ''}">${bs.map((b, i) => `<div class="ipb-oct"><b>${dec[i]}</b><div>${b.split('').map((x, j) => { const k = i * 8 + j, c = `${k < l ? 'r' : 'm'} ${x === '1' ? 'un' : ''} ${k === l ? 'cut' : ''}`; return o.edit ? `<button type="button" class="${c}" data-do="bit" data-v="${k}" aria-label="Bit ${k + 1}, valeur ${POIDS[j]} : ${x}">${x}</button>` : `<i class="${c}">${x}</i>`; }).join('')}</div></div>`).join('')}</div>`;
}
// Explication de l'octet où tombe la coupure : le « pas » (256 moins la valeur du masque)
function pas(ip, l) {
  if (l % 8 === 0) return `Le masque /${l} coupe entre deux nombres : ${l / 8 === 1 ? 'le premier nombre désigne' : `les ${l / 8} premiers nombres désignent`} le réseau, le reste désigne la machine.`;
  const k = Math.floor(l / 8), m = +B.m4(l).split('.')[k], st = 256 - m, v = +ip.split('.')[k], d = v - v % st;
  return `Le masque coupe dans le ${['1er', '2e', '3e', '4e'][k]} nombre. Sa valeur y est ${m}, donc le pas est 256 − ${m} = <b>${st}</b>. Les blocs commencent à ${[0, 1, 2, 3].map(i => i * st).filter(x => x < 256).join(', ')}${256 / st > 4 ? '…' : ''} : ${v} tombe dans le bloc <b>${d} à ${d + st - 1}</b>.`;
}
const segm = (val, act, opts) => `<div class="ipb-seg" role="group">${opts.map(o => `<button type="button" data-do="${act}" data-v="${o}" class="${String(o) === String(val) ? 'on' : ''}" aria-pressed="${String(o) === String(val)}">/${o}</button>`).join('')}</div>`;
const calcPages = {
  adresse(app) {
    const c = calcSt(app.L), n = B.p4(c.ip), x = n == null ? null : B.info(n, c.l);
    return head('Une adresse, un masque', 'Écris une adresse, choisis un masque : l\'outil montre où passe la coupure.') +
      `<div class="ipb-card"><div class="ipb-row">${field('c-ip', 'Adresse IPv4', c.ip, { on: 'cIp' })}<div class="ipb-f grow"><span>Longueur du masque : <b>/${c.l}</b> = <code>${B.m4(c.l)}</code></span><input type="range" min="8" max="30" value="${c.l}" data-on="cLen" id="c-len" aria-label="Longueur du masque"></div></div>${segm(c.l, 'cSet', [16, 24, 25, 26, 27, 28, 30])}</div>` +
      (x ? `<div class="ipb-card">${bitsRow(n, c.l, { edit: true })}<div class="ipb-leg"><span class="r">partie réseau : ${c.l} bits</span><span class="m">partie machine : ${32 - c.l} bits</span><span>Clique un bit pour l'inverser.</span></div></div>
      ${x.role !== 'machine' ? note('ko', x.role === 'reseau' ? `<b>${x.ip} est l'adresse du réseau</b> : tous les bits de la partie machine sont à 0. Aucun appareil ne peut la porter.` : `<b>${x.ip} est l'adresse de diffusion</b> : tous les bits de la partie machine sont à 1. Aucun appareil ne peut la porter.`) : ''}
      <div class="ipb-tiles"><div><small>Réseau</small><b>${x.net}/${x.l}</b></div><div><small>Première machine</small><b>${x.first}</b></div><div><small>Dernière machine</small><b>${x.last}</b></div><div><small>Diffusion</small><b>${x.bcast}</b></div><div><small>Machines possibles</small><b>${num(x.hosts)}</b></div><div><small>Type d'adresse</small><b>${x.kind}</b></div></div>
      <div class="ipb-card why"><h3>Comment le retrouver à la main</h3><p>${pas(x.ip, x.l)}</p><p>Machines possibles : 2 puissance ${32 - x.l} = ${num(x.size)}, moins 2 adresses réservées = <b>${num(x.hosts)}</b>.</p></div>` : note('ko', 'Une adresse IPv4 compte quatre nombres de 0 à 255, séparés par des points.'));
  },
  voisins(app) {
    const c = calcSt(app.L), a = B.p4(c.a), b = B.p4(c.b), ok = a != null && b != null, same = ok && B.inNet(4, a, b, c.vl);
    return head('Voisins ou pas ?', 'Le calcul que fait un poste avant chaque envoi : la destination est-elle dans mon réseau ?') +
      `<div class="ipb-card"><div class="ipb-row">${field('c-a', 'Mon adresse', c.a, { on: 'cA' })}${field('c-b', 'Destination', c.b, { on: 'cB' })}</div><div class="ipb-f"><span>Mon masque : <code>${B.m4(c.vl)}</code></span></div>${segm(c.vl, 'cVl', [8, 16, 24, 25, 26, 27])}</div>` +
      (ok ? `<div class="ipb-card ipb-and"><p>Mon adresse</p>${bitsRow(a, c.vl, { sm: 1 })}<p>Destination</p>${bitsRow(b, c.vl, { sm: 1 })}<div class="ipb-cmp"><div><small>Mon réseau</small><b>${B.f4(B.net(4, a, c.vl))}/${c.vl}</b></div><span class="${same ? 'ok' : 'ko'}">${same ? '=' : '≠'}</span><div><small>Son réseau, vu avec MON masque</small><b>${B.f4(B.net(4, b, c.vl))}/${c.vl}</b></div></div></div>
      ${same ? note('ok', '<b>Même réseau.</b> Le poste cherche l\'adresse MAC de la destination avec ARP et lui envoie la trame directement.') : note('info', '<b>Réseaux différents.</b> Le poste confie le paquet à sa passerelle. Sans passerelle, l\'envoi échoue.')}` : note('ko', 'Écris deux adresses IPv4 complètes.'));
  },
  decouper(app) {
    const c = calcSt(app.L), n = B.p4(c.d); let body = note('ko', 'Écris l\'adresse d\'un réseau.');
    if (n != null) {
      const p = B.net(4, n, c.dl), k = c.dn - c.dl, bad = B.f4(p) !== c.d;
      if (k <= 0) body = note('ko', `Pour découper un /${c.dl}, le nouveau masque doit être plus long que ${c.dl}.`);
      else { const nb = 2 ** k, sz = 1n << BigInt(32 - c.dn), rows = Array.from({ length: Math.min(nb, 16) }, (_, i) => B.info(p + sz * BigInt(i), c.dn));
        body = (bad ? note('info', `${c.d} n'est pas le début du réseau : l'outil part de ${B.f4(p)}.`) : '') + note('ok', `<b>${nb} morceaux</b> de ${pl(rows[0].hosts, 'machine')} au plus. ${k > 1 ? `${k} bits empruntés` : 'Un bit emprunté'} à la partie machine : 2 puissance ${k} = ${nb}.`) +
          `<div class="ipb-cake" aria-hidden="true">${rows.map((r, i) => `<span class="t${i % 4}"><b>${r.net.split('.').slice(c.dl >= 24 ? 3 : 2).join('.')}</b></span>`).join('')}</div>` +
          table(['Morceau', 'Réseau', 'Première machine', 'Dernière machine', 'Diffusion'], rows.map((r, i) => [i + 1, `<code>${r.net}/${r.l}</code>`, `<code>${r.first}</code>`, `<code>${r.last}</code>`, `<code>${r.bcast}</code>`])) + (nb > 16 ? `<p class="ipb-mut">Les 16 premiers morceaux sur ${nb}.</p>` : ''); }
    }
    return head('Découper un réseau', 'Un masque plus long donne des morceaux plus petits, et plus nombreux.') +
      `<div class="ipb-card"><div class="ipb-row">${field('c-d', 'Réseau à découper', c.d, { on: 'cD' })}${select('c-dl', 'Masque actuel', c.dl, PFX.filter(x => x < 30).map(x => [x, `/${x} · ${B.m4(x)}`]), { on: 'cDl' })}${select('c-dn', 'Nouveau masque', c.dn, PFX.map(x => [x, `/${x} · ${B.m4(x)}`]), { on: 'cDn' })}</div></div>` + body;
  },
  besoin(app) {
    const c = calcSt(app.L), n = Math.max(1, Math.min(65000, +c.n || 1)); let h = 2; while (2 ** h - 2 < n) h++; const l = 32 - h;
    return head('Combien de machines ?', 'Le plus petit réseau qui suffit, et la place qui reste.') + `<div class="ipb-card"><div class="ipb-row">${field('c-n', 'Appareils à brancher, passerelle comprise', c.n, { on: 'cN' })}</div></div>` +
      note(2 ** h - 2 - n < n * .2 ? 'info' : 'ok', `Il faut au moins un <b>/${l}</b> (<code>${B.m4(l)}</code>) : ${num(2 ** h - 2)} machines possibles, ${num(2 ** h - 2 - n)} de reste.${2 ** h - 2 - n < n * .2 ? ' C\'est juste : si ce réseau doit grandir, prends la taille au-dessus.' : ''}`) +
      table(['Masque', 'En quatre nombres', 'Adresses', 'Machines', ''], [30, 29, 28, 27, 26, 25, 24, 23, 22].map(x => [`<b>/${x}</b>`, `<code>${B.m4(x)}</code>`, num(2 ** (32 - x)), num(2 ** (32 - x) - 2), x === l ? '<span class="ipb-tag ok">le plus petit qui suffit</span>' : 2 ** (32 - x) - 2 < n ? '<span class="ipb-tag">trop petit</span>' : '']), { hot: 30 - l });
  },
  nombres(app) {
    const c = calcSt(app.L), v = c.v, b = v.toString(2).padStart(8, '0');
    return head('Un nombre de 0 à 255', 'Huit interrupteurs, huit poids. Allume ceux dont tu as besoin.') + `<div class="ipb-card"><div class="ipb-sw8">${POIDS.map((p, i) => `<button type="button" data-do="cBit8" data-v="${p}" class="${b[i] === '1' ? 'on' : ''}" aria-pressed="${b[i] === '1'}"><small>${p}</small><b>${b[i]}</b></button>`).join('')}</div>
      <p class="ipb-sum">${v ? POIDS.filter((p, i) => b[i] === '1').join(' + ') : '0'} = <b>${v}</b></p></div><div class="ipb-card"><div class="ipb-row">${field('c-v', 'En décimal (0 à 255)', v, { on: 'cV' })}<div class="ipb-f"><span>En binaire</span><output>${b.slice(0, 4)} ${b.slice(4)}</output></div><div class="ipb-f"><span>En hexadécimal</span><output>${v.toString(16).toUpperCase().padStart(2, '0')}</output></div></div></div>` +
      `<div class="ipb-card why"><h3>La méthode des poids</h3><p>Prends le plus grand poids qui tient dans le nombre, retire-le, recommence avec le reste.</p><ol class="ipb-steps">${(() => { let r = v; return POIDS.map(p => { const on = r >= p; const s = `<li class="${on ? 'on' : ''}">${p} ${on ? `tient dans ${r} : <b>1</b>, reste ${r - p}` : `ne tient pas dans ${r} : <b>0</b>`}</li>`; if (on) r -= p; return s; }).join(''); })()}</ol></div>`;
  },
  ipv6(app) {
    const c = calcSt(app.L), n = B.p6(c.s); let k = 'publique (globale)'; if (n != null) { if (n === 1n) k = 'boucle locale'; else if (B.isLL6(n)) k = 'liaison locale : valable sur ce câble seulement'; else if ((n >> 121n) === 0x7en) k = 'privée (ULA)'; else if ((n >> 96n) === 0x20010db8n) k = 'exemple (documentation), traitée ici comme publique'; else if ((n >> 120n) === 0xffn) k = 'multidiffusion'; }
    const g = n == null ? [] : B.full6(n).split(':');
    return head('Une adresse IPv6', 'Forme longue, forme courte, et la coupure au milieu.') + `<div class="ipb-card">${field('c-s', 'Adresse IPv6', c.s, { on: 'cS', cls: 'grow' })}</div>` + (n == null ? note('ko', 'Huit groupes de 1 à 4 chiffres hexadécimaux séparés par « : ». Le signe « :: » ne peut apparaître qu\'une fois.') :
      `<div class="ipb-card"><div class="ipb-g6">${g.map((x, i) => `<span class="${i < 4 ? 'r' : 'm'}">${x}</span>`).join('<i>:</i>')}</div><div class="ipb-leg"><span class="r">réseau : 64 premiers bits</span><span class="m">machine : 64 derniers bits</span></div></div>` +
      kv([['Forme longue', `<code>${B.full6(n)}</code>`], ['Forme courte', `<code>${B.f6(n)}</code>`], ['Réseau /64', `<code>${B.f6(B.net(6, n, 64))}/64</code>`], ['Type', k]]) + `<div class="ipb-card why"><h3>Les deux règles d'abréviation</h3><p>1. Dans chaque groupe, on retire les zéros de gauche : <code>00a0</code> devient <code>a0</code>, <code>0000</code> devient <code>0</code>.</p><p>2. Une seule fois, la plus longue suite de groupes à zéro devient <code>::</code>.</p></div>`);
  },
};
function table(h, rows, o = {}) { return `<div class="ipb-tw"><table class="ipb-t"><thead><tr>${h.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((r, i) => `<tr class="${o.hot === i ? 'hot' : ''}">${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${h.length}" class="ipb-empty">${o.empty || 'Rien à afficher.'}</td></tr>`}</tbody></table></div>`; }
const calcEv = (app, t, o) => { const e = app.L.ev, z = e[e.length - 1]; if (z && z.t === t && Date.now() - (app.tEv || 0) < 1500) e.pop(); app.tEv = Date.now(); B.log(app.L, t, o); };
const calcAct = (k, page, conv = x => x) => (app, el) => { const c = calcSt(app.L); c[k] = conv(el.dataset.v != null && el.tagName === 'BUTTON' ? el.dataset.v : el.value, c); calcLog(app, page); app.redraw(); };
function calcLog(app, p) {
  const c = calcSt(app.L);
  if (p === 'adresse' && B.p4(c.ip) != null) calcEv(app, 'calc', { ip: c.ip, l: c.l }); if (p === 'voisins' && B.p4(c.a) != null && B.p4(c.b) != null) calcEv(app, 'voisins', { a: c.a, b: c.b, l: c.vl });
  if (p === 'decouper' && B.p4(c.d) != null) calcEv(app, 'decoupe', { n: c.d, l: c.dl, to: c.dn }); if (p === 'besoin') calcEv(app, 'besoin', { n: +c.n }); if (p === 'nombres') calcEv(app, 'nombre', { v: c.v }); if (p === 'ipv6' && B.p6(c.s) != null) calcEv(app, 'v6', { a: B.f6(B.p6(c.s)) });
}
const calc = outil({
  id: 'calc', nom: 'Calculette réseau', icone: 'calc', hote: 'outils.aurora.local/calculette', cls: 'ipb-calc',
  pages: [['adresse', 'Une adresse', 'net'], ['voisins', 'Voisins ?', 'two'], ['decouper', 'Découper', 'cut'], ['besoin', 'Combien ?', 'ruler'], ['nombres', 'Nombres', 'calc'], ['ipv6', 'IPv6', 'six']],
  page: (app, k) => (calcPages[k] || calcPages.adresse)(app),
  actions: {
    cIp: calcAct('ip', 'adresse', x => x.trim()), cLen: calcAct('l', 'adresse', Number), cSet: calcAct('l', 'adresse', Number),
    bit(app, el) { const c = calcSt(app.L), n = B.p4(c.ip); c.ip = B.f4(n ^ (1n << BigInt(31 - +el.dataset.v))); calcLog(app, 'adresse'); app.redraw(); },
    cA: calcAct('a', 'voisins', x => x.trim()), cB: calcAct('b', 'voisins', x => x.trim()), cVl: calcAct('vl', 'voisins', Number),
    cD: calcAct('d', 'decouper', x => x.trim()), cDl: calcAct('dl', 'decouper', Number), cDn: calcAct('dn', 'decouper', Number),
    cN: calcAct('n', 'besoin', x => x.replace(/\D/g, '')), cV: calcAct('v', 'nombres', x => Math.min(255, +String(x).replace(/\D/g, '') || 0)), cBit8: calcAct('v', 'nombres', (x, c) => c.v ^ +x), cS: calcAct('s', 'ipv6', x => x.trim()),
  },
});

// ================================================================ 2. plan d'adressage
const SITES = ['Siège', 'Boutique', 'Stade', 'Liaisons'];
const TYPES = [['PC', 'poste de travail'], ['SRV', 'serveur'], ['IMP', 'imprimante'], ['RT', 'routeur'], ['SW', 'switch'], ['CAM', 'caméra'], ['CAISSE', 'caisse'], ['BORNE', 'borne ou écran']];
const NOM = /^(PC|SRV|IMP|RT|SW|CAM|CAISSE|BORNE)-[A-Z]{2,12}(-?\d{2})?$/;
B.nomOk = n => NOM.test(n);
const netOfIp = (L, ip) => { const n = B.pa(ip || ''); if (!n) return null; let b = null; for (const x of L.D.plan.nets) { const c = B.cidr(x.cidr); if (c && c.f === n.f && B.inNet(c.f, n.n, c.p, c.l) && (!b || c.l > b.c.l)) b = { x, c }; } return b && b.x; };
// Contrôles d'une ligne du plan : ce sont les mêmes pour le formulaire et pour les missions
B.checkNet = (L, v, old) => {
  const c = B.cidr(v.cidr); if (!v.nom) return 'Donne un nom au réseau : il dit à quoi il sert.'; if (!c) return 'Écris le réseau avec son masque court, par exemple 10.10.30.0/26.';
  if (c.p !== c.n) return `${v.cidr} n'est pas le début d'un réseau. Avec /${c.l}, le début est ${B.fa(c.f, c.p)}.`;
  const o = L.D.plan.nets.find(x => x !== old && x.etat !== 'libéré' && B.cidr(x.cidr) && B.overlap(B.cidr(x.cidr), c)); if (o) return `${v.cidr} chevauche « ${o.nom} » (${o.cidr}). Deux réseaux ne peuvent pas partager des adresses : corrige d'abord l'ancienne ligne.`;
  if (v.gw) { const g = B.pa(v.gw); if (!g || g.f !== c.f || !B.inNet(c.f, g.n, c.p, c.l)) return `La passerelle ${v.gw} n'est pas dans ${v.cidr}.`; if (c.f === 4 && c.l <= 30 && B.info(g.n, c.l).role !== 'machine') return `${v.gw} n'est pas une adresse de machine dans ${v.cidr}.`; } return null;
};
B.checkHostRow = (L, v, old) => {
  if (!NOM.test(v.nom || '')) return `Le nom « ${esc(v.nom)} » ne suit pas la règle : TYPE-LIEU puis un numéro, en majuscules, par exemple PC-VENTE02.`; const a = B.pa(v.ip || ''); if (!a) return 'Écris une adresse complète.';
  const n = netOfIp(L, v.ip); if (!n) return `${v.ip} n'appartient à aucun réseau du plan.`; const c = B.cidr(n.cidr); if (a.f === 4 && B.info(a.n, c.l).role !== 'machine') return `${v.ip} est l'adresse ${B.info(a.n, c.l).role === 'reseau' ? 'du réseau' : 'de diffusion'} de ${n.cidr}.`;
  const d = L.D.plan.hosts.find(x => x !== old && x.ip === v.ip); if (d) return `${v.ip} est déjà attribuée à ${d.nom}.`; if (L.D.plan.hosts.some(x => x !== old && x.nom === v.nom)) return `Le nom ${v.nom} est déjà pris.`; return null;
};
const planLog = (L, t) => { (L.D.plan.log = L.D.plan.log || []).unshift({ t, q: 'toi' }); B.log(L, 'plan', { x: t }); };
B.planAdd = (L, v) => { const e = B.checkNet(L, v); if (e) return e; L.D.plan.nets.push({ nom: v.nom, cidr: v.cidr, gw: v.gw || '', site: v.site || 'Siège', usage: v.usage || '', etat: 'utilisé' }); planLog(L, `Réseau ajouté : ${v.nom}, ${v.cidr}`); return null; };
B.planEdit = (L, old, v) => { const x = L.D.plan.nets.find(n => n.cidr === old); if (!x) return 'Ligne introuvable.'; const e = B.checkNet(L, v, x); if (e) return e; Object.assign(x, v); planLog(L, `Réseau modifié : ${old} devient ${v.cidr} (${x.nom})`); return null; };
B.planDel = (L, c) => { const i = L.D.plan.nets.findIndex(n => n.cidr === c); if (i >= 0) { const [x] = L.D.plan.nets.splice(i, 1); planLog(L, `Réseau retiré : ${x.nom}, ${c}`); } };
B.hostAdd = (L, v) => { const e = B.checkHostRow(L, v); if (e) return e; L.D.plan.hosts.push({ nom: v.nom, ip: v.ip, note: v.note || '' }); planLog(L, `Adresse réservée : ${v.nom}, ${v.ip}`); return null; };
const usage = (L, x) => { const c = B.cidr(x.cidr); if (!c || c.f !== 4) return null; const h = L.D.plan.hosts.filter(k => { const a = B.p4(k.ip); return a != null && B.inNet(4, a, c.p, c.l); }).length, t = B.info(c.p, c.l).hosts; return { h, t }; };
const meter = u => u ? `<span class="ipb-meter" title="${u.h} sur ${u.t}"><i style="width:${Math.max(3, Math.min(100, u.h / u.t * 100))}%"></i></span><small>${u.h} / ${num(u.t)}</small>` : '<small>sans objet</small>';
const siteTag = s => `<span class="ipb-tag s${SITES.indexOf(s)}">${esc(s)}</span>`;
function netForm(app, x) {
  const v = app.st.form || x || { nom: '', cidr: '', gw: '', site: 'Boutique', usage: '' };
  return `<div class="ipb-modal" role="dialog" aria-modal="true" aria-label="${x ? 'Modifier un réseau' : 'Ajouter un réseau'}"><form class="ipb-dlg" data-do="saveNet"><header><h3>${x ? 'Modifier un réseau' : 'Ajouter un réseau'}</h3>${btn('', 'close', { ic: 'ko', cls: 'ic', aria: 'Fermer' })}</header>${app.st.err ? note('ko', app.st.err) : ''}
    ${field('n-nom', 'Nom', v.nom, { name: 'nom', ph: 'Caisses de la boutique' })}<div class="ipb-row">${field('n-cidr', 'Réseau et masque court', v.cidr, { name: 'cidr', ph: '10.10.30.0/26' })}${field('n-gw', 'Passerelle', v.gw, { name: 'gw', ph: '10.10.30.1' })}</div>${select('n-site', 'Site', v.site, SITES, { name: 'site' })}${field('n-usage', 'À quoi il sert', v.usage, { name: 'usage', ph: 'Caisses et terminaux de paiement' })}
    <footer>${btn('Annuler', 'close')}${btn(x ? 'Enregistrer' : 'Ajouter', null, { submit: 1, cls: 'pri' })}</footer></form></div>`;
}
function hostForm(app) {
  const v = app.st.form || { nom: '', ip: app.st.ip || '', note: '' };
  return `<div class="ipb-modal" role="dialog" aria-modal="true" aria-label="Réserver une adresse"><form class="ipb-dlg" data-do="saveHost"><header><h3>Réserver une adresse</h3>${btn('', 'close', { ic: 'ko', cls: 'ic', aria: 'Fermer' })}</header>${app.st.err ? note('ko', app.st.err) : ''}${field('h-nom', 'Nom de l\'appareil', v.nom, { name: 'nom', ph: 'PC-VENTE02', help: 'TYPE-LIEU puis un numéro, en majuscules' })}${field('h-ip', 'Adresse', v.ip, { name: 'ip', ph: '10.10.10.101' })}${field('h-note', 'Remarque', v.note, { name: 'note', ph: 'Bureau près de la fenêtre' })}<footer>${btn('Annuler', 'close')}${btn('Réserver', null, { submit: 1, cls: 'pri' })}</footer></form></div>`;
}
const planPages = {
  reseaux(app, r) {
    const P = app.L.D.plan; if (r.length) return planNet(app, decodeURIComponent(r[0]).replace('_', '/'));
    const f = app.st.f || '', s = app.st.site || ''; const L0 = P.nets.filter(x => (!s || x.site === s) && (!f || (x.nom + x.cidr + x.usage).toLowerCase().includes(f.toLowerCase()))).sort((a, b) => { const x = B.cidr(a.cidr), y = B.cidr(b.cidr); return x.f - y.f || (x.p < y.p ? -1 : x.p > y.p ? 1 : x.l - y.l); });
    return head('Réseaux', `${pl(P.nets.length, 'réseau', 'réseaux')} dans le plan. Une ligne par réseau, une seule vérité pour toute l'équipe.`, btn('Ajouter un réseau', 'newNet', { ic: 'plus', cls: 'pri' })) +
      `<div class="ipb-tools">${field('p-f', 'Rechercher', f, { on: 'pF', ph: 'Nom, adresse, usage' })}${select('p-s', 'Site', s, [['', 'Tous les sites'], ...SITES.map(x => [x, x])], { on: 'pS' })}</div>` +
      table(['Nom', 'Réseau', 'Masque', 'Passerelle', 'Site', 'Adresses réservées', ''], L0.map(x => { const c = B.cidr(x.cidr); return [`<button type="button" class="ipb-l" data-go="reseaux/${encodeURIComponent(x.cidr.replace('/', '_'))}">${esc(x.nom)}</button><small>${esc(x.usage)}</small>`, `<code>${esc(x.cidr)}</code>`, c.f === 4 ? `<code>${B.m4(c.l)}</code>` : 'IPv6', x.gw ? `<code>${esc(x.gw)}</code>` : 'aucune', siteTag(x.site), meter(usage(app.L, x)), btn('', 'editNet', { ic: 'edit', cls: 'ic', v: x.cidr, aria: 'Modifier ' + x.nom }) + btn('', 'delNet', { ic: 'bin', cls: 'ic', v: x.cidr, aria: 'Retirer ' + x.nom })]; }), { empty: 'Aucun réseau ne correspond.' }) + (app.st.modal === 'net' ? netForm(app, app.st.edit && P.nets.find(x => x.cidr === app.st.edit)) : app.st.modal === 'del' ? confirmDel(app) : '');
  },
  adresses(app) {
    const f = app.st.f || '', H = app.L.D.plan.hosts.filter(h => !f || (h.nom + h.ip + h.note).toLowerCase().includes(f.toLowerCase())).sort((a, b) => { const x = B.pa(a.ip), y = B.pa(b.ip); return x.f - y.f || (x.n < y.n ? -1 : 1); });
    return head('Adresses réservées', 'Les appareils à adresse fixe : serveurs, imprimantes, routeurs, caisses.', btn('Réserver une adresse', 'newHost', { ic: 'plus', cls: 'pri' })) + `<div class="ipb-tools">${field('p-f', 'Rechercher', f, { on: 'pF', ph: 'Nom ou adresse' })}</div>` +
      table(['Nom', 'Adresse', 'Réseau', 'Remarque', ''], H.map(h => { const n = netOfIp(app.L, h.ip); return [`<b>${esc(h.nom)}</b>${NOM.test(h.nom) ? '' : ' <span class="ipb-tag ko">nom hors règle</span>'}`, `<code>${esc(h.ip)}</code>`, n ? esc(n.nom) : '<span class="ipb-tag ko">hors plan</span>', esc(h.note), btn('', 'delHost', { ic: 'bin', cls: 'ic', v: h.nom, aria: 'Retirer ' + h.nom })]; }), { empty: 'Aucune adresse réservée.' }) + (app.st.modal === 'host' ? hostForm(app) : '');
  },
  carte(app) {
    const P = app.L.D.plan, N = P.nets.map(x => ({ x, c: B.cidr(x.cidr) })).filter(k => k.c.f === 4), rows = [...new Set(N.map(k => B.f4(B.net(4, k.c.p, 24))))].sort((a, b) => B.p4(a) < B.p4(b) ? -1 : 1);
    return head('Carte des blocs', 'Chaque barre représente 256 adresses. Les zones hachurées sont libres.') + `<div class="ipb-maps">${rows.map(r => {
      const base = B.p4(r), in24 = N.filter(k => B.inNet(4, k.c.p, base, 24) || B.inNet(4, base, k.c.p, k.c.l)).sort((a, b) => a.c.p < b.c.p ? -1 : 1); let pos = 0, h = '';
      for (const k of in24) { const st = Math.max(0, Number(k.c.p - base)), sz = Math.min(256, 2 ** (32 - k.c.l)); if (st > pos) h += `<span class="free" style="flex:${st - pos}"><small>libre</small></span>`; h += `<button type="button" class="s${SITES.indexOf(k.x.site)}" style="flex:${sz}" data-go="reseaux/${encodeURIComponent(k.x.cidr.replace('/', '_'))}" title="${esc(k.x.nom)}"><b>${esc(k.x.nom)}</b><small>.${st} /${k.c.l}</small></button>`; pos = st + sz; }
      if (pos < 256) h += `<span class="free" style="flex:${256 - pos}"><small>libre</small></span>`; return `<div class="ipb-map"><code>${r}/24</code><div>${h}</div></div>`; }).join('')}</div><div class="ipb-ruler"><span>0</span><span>64</span><span>128</span><span>192</span><span>255</span></div>`;
  },
  regles(app) {
    const v = app.st.nom || ''; return head('Règles d\'Aurora', 'Écrites par Karim, valables pour tous, prestataires compris.') + `<div class="ipb-2"><div class="ipb-card"><h3>Les adresses</h3><p>Tout Aurora tient dans <code>10.10.0.0/16</code>. Le troisième nombre dit où l'on est.</p>${kv([['.1', 'le routeur, donc la passerelle'], ['.2 à .9', 'équipements réseau (switchs, bornes Wi-Fi)'], ['.10 à .49', 'serveurs et imprimantes, adresse fixe'], ['.50 à .99', 'postes à adresse fixe'], ['.100 à .199', 'distribué par le serveur DHCP'], ['.200 à .254', 'réserve']])}<p class="ipb-mut">Ces plages valent pour un /24. Dans un réseau plus petit, on garde l'ordre : routeur d'abord, appareils fixes ensuite.</p></div>
      <div class="ipb-card"><h3>Les noms</h3><p><code>TYPE-LIEU</code> puis un numéro à deux chiffres s\'il y en a plusieurs : <code>PC-VENTE02</code>. En majuscules, sans accent ni espace. Jamais le nom d'une personne : elle changera de bureau.</p>${table(['Type', 'Appareil'], TYPES.map(t => [`<code>${t[0]}</code>`, t[1]]))}</div></div>
      <div class="ipb-card"><h3>Tester un nom</h3><div class="ipb-row">${field('r-nom', 'Nom proposé', v, { on: 'testNom', ph: 'IMP-ACCUEIL' })}</div>${v ? NOM.test(v) ? note('ok', `<b>${esc(v)}</b> suit la règle.`) : note('ko', /[a-z]/.test(v) ? 'Le nom doit être en majuscules.' : /\s/.test(v) ? 'Pas d\'espace dans un nom.' : /[^A-Z0-9-]/.test(v) ? 'Seulement des lettres sans accent, des chiffres et des tirets.' : !TYPES.some(t => v.startsWith(t[0] + '-')) ? 'Le nom doit commencer par un type de la liste, suivi d\'un tiret.' : 'Après le type : un lieu en lettres, puis au besoin un numéro à deux chiffres.') : ''}</div>`;
  },
  historique(app) { const J = app.L.D.plan.log || []; return head('Historique', 'Qui a changé quoi. Un plan qu\'on ne tient pas à jour devient dangereux.') + table(['Changement', 'Par'], J.map(x => [esc(x.t), esc(x.q)]), { empty: 'Aucun changement pour l\'instant.' }); },
};
const confirmDel = app => { const x = app.L.D.plan.nets.find(n => n.cidr === app.st.edit) || {}; return `<div class="ipb-modal" role="alertdialog" aria-modal="true" aria-label="Retirer un réseau"><div class="ipb-dlg sm"><header><h3>Retirer « ${esc(x.nom)} » ?</h3></header><p>La ligne <code>${esc(x.cidr)}</code> disparaît du plan. Les équipements, eux, gardent leur réglage.</p><footer>${btn('Annuler', 'close')}${btn('Retirer', 'delNetOk', { cls: 'bad' })}</footer></div></div>`; };
function planNet(app, cidr) {
  const x = app.L.D.plan.nets.find(n => n.cidr === cidr); if (!x) return note('ko', 'Ce réseau n\'est plus dans le plan.') + btn('Retour aux réseaux', null, { ic: 'back' }).replace('type="button"', 'type="button" data-go="reseaux"');
  const c = B.cidr(cidr), H = app.L.D.plan.hosts.filter(h => { const a = B.pa(h.ip); return a && a.f === c.f && B.inNet(c.f, a.n, c.p, c.l); }); const top = `<button type="button" class="ipb-bc" data-go="reseaux">${icon('back')}Réseaux</button>` + head(esc(x.nom), esc(x.usage), btn('Modifier', 'editNet', { ic: 'edit', v: x.cidr }));
  const mod = app.st.modal === 'net' ? netForm(app, x) : app.st.modal === 'host' ? hostForm(app) : ''; if (c.f === 6) return top + kv([['Réseau', `<code>${esc(cidr)}</code>`], ['Passerelle', x.gw ? `<code>${esc(x.gw)}</code>` : 'annoncée par le routeur'], ['Site', siteTag(x.site)]]) + mod;
  const i = B.info(c.p, c.l), size = Math.min(256, i.size), used = new Map(H.map(h => [h.ip, h])); let cells = '';
  for (let k = 0; k < size; k++) { const ip = B.f4(c.p + BigInt(k)), h = used.get(ip), last = ip.split('.')[3]; const t = ip === i.net ? 'réseau' : ip === i.bcast ? 'diffusion' : h ? h.nom : 'libre'; cells += t === 'libre' ? `<button type="button" data-do="pickIp" data-v="${ip}" title="${ip} : libre">${last}</button>` : `<span class="${t === 'réseau' || t === 'diffusion' ? 'sys' : 'use'}" title="${esc(ip + ' : ' + t)}">${last}</span>`; }
  return top + `<div class="ipb-tiles"><div><small>Réseau</small><b>${cidr}</b></div><div><small>Masque</small><b>${i.mask}</b></div><div><small>Passerelle</small><b>${esc(x.gw || 'aucune')}</b></div><div><small>Diffusion</small><b>${i.bcast}</b></div><div><small>Machines possibles</small><b>${num(i.hosts)}</b></div><div><small>Déjà réservées</small><b>${H.length}</b></div></div>
    <div class="ipb-card"><h3>Occupation</h3><p class="ipb-mut">Clique une case libre pour réserver l'adresse.</p><div class="ipb-cells">${cells}</div><div class="ipb-leg"><span class="use">réservée</span><span class="sys">réseau ou diffusion</span><span class="fr">libre</span></div></div>` + table(['Appareil', 'Adresse', 'Remarque'], H.map(h => [`<b>${esc(h.nom)}</b>`, `<code>${esc(h.ip)}</code>`, esc(h.note)]), { empty: 'Aucune adresse réservée dans ce réseau.' }) + mod;
}
const plan = outil({
  id: 'plan', nom: 'Plan d\'adressage', icone: 'map', hote: 'docs.aurora.local/plan-ip', cls: 'ipb-plan',
  pages: [['reseaux', 'Réseaux', 'net'], ['adresses', 'Adresses', 'list'], ['carte', 'Carte', 'map'], ['regles', 'Règles', 'rule'], ['historique', 'Historique', 'clock']],
  page: (app, k, r) => { if (app.vu !== app.route) { app.vu = app.route; B.log(app.L, 'planvu', { p: k }); } return (planPages[k] || planPages.reseaux)(app, r); },
  actions: {
    pF(app, el) { app.st.f = el.value; app.redraw(); }, pS(app, el) { app.st.site = el.value; app.redraw(); }, testNom(app, el) { app.st.nom = el.value.trim(); B.log(app.L, 'nom', { n: app.st.nom, ok: NOM.test(app.st.nom) }); app.redraw(); },
    newNet(app) { app.st = { modal: 'net' }; app.redraw(); foc(app, '#n-nom'); }, editNet(app, el) { app.st = { modal: 'net', edit: el.dataset.v }; app.redraw(); foc(app, '#n-cidr'); }, delNet(app, el) { app.st = { modal: 'del', edit: el.dataset.v }; app.redraw(); }, close(app) { app.st = {}; app.redraw(); },
    delNetOk(app) { B.planDel(app.L, app.st.edit); app.st = {}; app.say('ok', 'Ligne retirée du plan.'); app.redraw(); },
    saveNet(app, f) { const v = vals(f), e = app.st.edit, detail = app.route.split('/').length > 2; const err = e ? B.planEdit(app.L, e, v) : B.planAdd(app.L, v); if (err) { app.st.err = err; app.st.form = v; app.redraw(); return; } app.st = {}; app.say('ok', `<b>${esc(v.nom)}</b> est enregistré dans le plan.`); if (detail) app.go('reseaux'); else app.redraw(); },
    newHost(app) { app.st = { modal: 'host' }; app.redraw(); foc(app, '#h-nom'); }, pickIp(app, el) { app.st = { modal: 'host', ip: el.dataset.v }; app.redraw(); foc(app, '#h-nom'); },
    saveHost(app, f) { const v = vals(f), err = B.hostAdd(app.L, v); if (err) { app.st.err = err; app.st.form = v; app.redraw(); return; } app.st = {}; app.say('ok', `<b>${esc(v.nom)}</b> réserve ${esc(v.ip)}.`); app.redraw(); },
    delHost(app, el) { const H = app.L.D.plan.hosts, i = H.findIndex(h => h.nom === el.dataset.v); if (i >= 0) { planLog(app.L, `Adresse libérée : ${H[i].nom}, ${H[i].ip}`); H.splice(i, 1); } app.redraw(); },
  },
});
const foc = (app, s) => { const n = app.el.querySelector(s); if (n) n.focus({ preventScroll: true }); };

// ================================================================ 3. prise en main à distance
// Poste ou serveur : fenêtre « Paramètres » de Windows 11. Imprimante et caméra : leur panneau de réglage.
const TI = { poste: 'pc', serveur: 'srv', imprimante: 'print', camera: 'cam' };
const machines = L => Object.entries(L.D.devs).filter(([, d]) => d.kind === 'pc' && !d.cache);
const WNAV = [['systeme', 'Système', 'pc'], ['bluetooth', 'Bluetooth et appareils', 'two'], ['reseau', 'Réseau et Internet', 'net'], ['perso', 'Personnalisation', 'edit'], ['apps', 'Applications', 'list'], ['comptes', 'Comptes', 'user'], ['heure', 'Heure et langue', 'clock'], ['maj', 'Windows Update', 'cog']];
const wrow = (ic, t, s, r = '', go = '') => `<${go ? `button type="button" data-go="${go}"` : 'div'} class="ipb-wr">${icon(ic)}<span class="grow"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span><span class="r">${r}</span>${go ? icon('chev', 'chev') : ''}</${go ? 'button' : 'div'}>`;
const copyRow = (t, v) => `<div class="ipb-wd"><span>${t}</span><b>${esc(v || 'Non disponible')}</b></div>`;
function winSettings(app, n, page) {
  const L = app.L, d = L.D.devs[n], e = B.eff(L, n), e6 = B.eff6(L, n), g = k => `${n}/${k}`; let body = '', title = '';
  const bad = e.src === 'double' || e.src === 'auto' || !e.ip, st = bad ? 'Pas d\'Internet' : B.reach(L, n, '203.0.113.80') ? 'Connecté' : 'Pas d\'Internet';
  if (page === 'systeme') { title = 'Système'; body = `<div class="ipb-wh"><span class="ipb-wpc">${icon(TI[d.type])}</span><div><b>${n}</b><small>${d.type === 'serveur' ? 'Windows Server 2025' : 'Windows 11 Professionnel, 25H2'}</small></div></div>` + wrow('pc', 'Affichage', 'Moniteurs, luminosité, éclairage nocturne') + wrow('cog', 'Alimentation', 'Mise en veille, mode d\'alimentation') + wrow('srv', 'Stockage', 'Espace de stockage, disques, règles de configuration') + wrow('info', 'Informations système', `Nom de l'appareil : ${n} · domaine aurora.local`, '', g('apropos')); }
  else if (page === 'reseau') { title = 'Réseau et Internet'; body = `<div class="ipb-wh"><span class="ipb-wpc ${bad ? 'ko' : ''}">${icon('net')}</span><div><b>${esc(d.nic)}</b><small>${st}</small></div></div>` + wrow('net', 'Ethernet', 'Authentification, paramètres IP et DNS', st, g('ethernet')) + wrow('two', 'VPN', 'Ajouter, connecter, gérer') + wrow('cog', 'Proxy', 'Serveur proxy pour connexions Wi-Fi et Ethernet') + wrow('info', 'Paramètres réseau avancés', 'Afficher toutes les cartes réseau (ancienne fenêtre)', '', g('cartes')); }
  else if (page === 'ethernet') {
    title = '<button type="button" data-go="' + g('reseau') + '">Réseau et Internet</button> › Ethernet';
    body = `${e.src === 'double' ? note('ko', `Windows a détecté un conflit : <b>${esc(e.want)}</b> est déjà utilisée par un autre appareil de ce réseau.`) : ''}<div class="ipb-wg"><h4>${esc(d.nic)}</h4><p class="ipb-mut">${st}</p></div>` +
      `<div class="ipb-wr">${icon('edit')}<span class="grow"><b>Attribution d'adresse IP :</b><small>${d.dhcp ? 'Automatique (DHCP)' : 'Manuel'}</small></span>${btn('Modifier', 'editIp')}</div><div class="ipb-wr">${icon('edit')}<span class="grow"><b>Attribution du serveur DNS :</b><small>${d.dhcp ? 'Automatique (DHCP)' : 'Manuel'}</small></span>${btn('Modifier', 'editIp')}</div><div class="ipb-wr">${icon('six')}<span class="grow"><b>Adresse IPv6 :</b><small>${(d.v6 || []).length ? 'Manuel' : 'Automatique'}</small></span>${btn('Modifier', 'editIp6')}</div>` +
      `<div class="ipb-wp">${copyRow('Vitesse de connexion (réception/transmission) :', '1000/1000 (Mbps)')}${copyRow('Adresse IPv6 de liaison locale :', e6.ll ? e6.ll + '%12' : '')}${e6.addrs.map(a => copyRow('Adresse IPv6 :', a.a)).join('')}${e6.gws.length && e6.addrs.length ? copyRow('Passerelle par défaut IPv6 :', e6.gws[0] + '%12') : ''}${copyRow('Adresse IPv4 :', e.ip ? `${e.ip}/${e.l}` : '')}${copyRow('Masque de sous-réseau :', e.ip ? B.m4(e.l) : '')}${copyRow('Passerelle par défaut IPv4 :', e.gw)}${copyRow('Serveurs DNS IPv4 :', e.dns.join(', '))}${copyRow('Fabricant :', 'Intel')}${copyRow('Description :', 'Intel(R) Ethernet Connection (17) I219-LM')}${copyRow('Adresse physique (MAC) :', B.macWin(d.mac))}</div>${btn('Copier', 'copy', { ic: 'doc' })}`;
  } else if (page === 'comptes') { title = 'Comptes'; body = `<div class="ipb-wh"><span class="ipb-wpc">${icon('user')}</span><div><b>adm-alternance</b><small>AURORA\\adm-alternance · Administrateur</small></div></div>` + note('info', 'Tu es connecté avec le compte de dépannage. Il a le droit de changer les réglages réseau, un compte ordinaire non.'); }
  else { title = (WNAV.find(w => w[0] === page) || ['', 'Paramètres'])[1]; body = note('info', 'Ces réglages existent sur un vrai poste, mais ils ne servent pas dans ce cours. Va dans <b>Réseau et Internet</b>.'); }
  return `<div class="ipb-win"><div class="ipb-wt"><span>Paramètres</span><i aria-hidden="true">─</i><i aria-hidden="true">□</i><i aria-hidden="true">✕</i></div><div class="ipb-wb"><nav aria-label="Paramètres de ${n}">${WNAV.map(w => `<button type="button" data-go="${g(w[0])}" class="${w[0] === page || (w[0] === 'reseau' && page === 'ethernet') ? 'on' : ''}">${icon(w[2])}<span>${w[1]}</span></button>`).join('')}</nav><section><h3>${title}</h3>${body}</section></div>${app.st.modal === 'ip' ? ipDialog(app, n) : app.st.modal === 'ip6' ? v6Dialog(app, n) : ''}</div>`;
}
function ipDialog(app, n) {
  const d = app.L.D.devs[n], v = app.st.form || { mode: d.dhcp ? 'dhcp' : 'manuel', ip: d.ip || '', m: d.l ? B.m4(d.l) : '', gw: d.gw || '', dns: (d.dns || [])[0] || '' };
  return `<div class="ipb-modal" role="dialog" aria-modal="true" aria-label="Modifier les paramètres IP"><form class="ipb-dlg win" data-do="saveIp"><header><h3>Modifier les paramètres IP</h3></header>${select('w-mode', 'Attribution', v.mode, [['dhcp', 'Automatique (DHCP)'], ['manuel', 'Manuel']], { name: 'mode', on: 'ipMode' })}
    ${v.mode === 'manuel' ? `<p class="ipb-tog"><b>IPv4</b><span class="on" aria-hidden="true"></span>Activé</p>${field('w-ip', 'Adresse IP', v.ip, { name: 'ip' })}${field('w-m', 'Masque de sous-réseau', v.m, { name: 'm' })}${field('w-gw', 'Passerelle', v.gw, { name: 'gw' })}${field('w-dns', 'DNS préféré', v.dns, { name: 'dns' })}` : '<p class="ipb-mut">Le serveur DHCP du réseau fournira l\'adresse, le masque, la passerelle et le DNS.</p>'}
    ${app.st.err ? note('ko', app.st.err) : ''}<footer>${btn('Enregistrer', null, { submit: 1, cls: 'pri' })}${btn('Annuler', 'close')}</footer></form></div>`;
}
// Enregistrement commun : renvoie un message d'erreur, ou null si le réglage est posé
B.saveIp = (L, n, v) => {
  if (v.mode === 'dhcp') { B.setHost(L, n, { dhcp: true, via: 'gui' }); return null; }
  const l = /^\/?\d{1,2}$/.test(v.m) ? +v.m.replace('/', '') : B.mlen(v.m), k = B.checkHost(v.ip, l), win = 'Impossible d\'enregistrer les paramètres IP. Vérifiez un ou plusieurs paramètres et réessayez.<br>', A = t => win + '<small><b>Aide :</b> ' + t + '</small>';
  if (k) return A({ adresse: 'l\'adresse doit compter quatre nombres de 0 à 255.', masque: 'le masque n\'est pas valable. Exemple : 255.255.255.0.', interdite: 'cette plage n\'est pas utilisable pour une machine.', reseau: `avec ce masque, ${esc(v.ip)} est l'adresse du réseau lui-même.`, diffusion: `avec ce masque, ${esc(v.ip)} est l'adresse de diffusion.` }[k]);
  if (v.gw && B.p4(v.gw) == null) return A('la passerelle n\'est pas une adresse valable.'); if (v.dns && B.p4(v.dns) == null) return A('le serveur DNS n\'est pas une adresse valable.');
  B.setHost(L, n, { ip: B.f4(B.p4(v.ip)), l, gw: v.gw ? B.f4(B.p4(v.gw)) : null, dns: v.dns ? [v.dns] : [], via: 'gui' }); return null;
};
function panneau(app, n) {
  const L = app.L, d = L.D.devs[n], e = B.eff(L, n), v = app.st.form || { mode: d.dhcp ? 'dhcp' : 'manuel', ip: d.ip || e.ip || '', m: B.m4(d.l || e.l || 24), gw: d.gw || '', dns: (d.dns || [])[0] || '' };
  return `<div class="ipb-lcd"><header>${icon(TI[d.type])}<b>${d.type === 'camera' ? 'Caméra' : 'Imprimante'} ${n}</b><span>${e.src === 'double' ? 'Conflit d\'adresse' : 'Prête'}</span></header><nav><span>Menu</span><span>Réseau</span><b>Réglages TCP/IP</b></nav>${app.st.err ? note('ko', app.st.err.replace(/^.*?<br>/, '')) : ''}
    <form data-do="savePan">${select('l-mode', 'Méthode', v.mode, [['manuel', 'Manuelle'], ['dhcp', 'Automatique (DHCP)']], { name: 'mode' })}${field('l-ip', 'Adresse IP', v.ip, { name: 'ip' })}${field('l-m', 'Masque', v.m, { name: 'm' })}${field('l-gw', 'Passerelle', v.gw, { name: 'gw' })}${field('l-dns', 'Serveur DNS', v.dns, { name: 'dns' })}<footer>${btn('Appliquer', null, { submit: 1, cls: 'pri' })}${btn('Tester la passerelle', 'testGw')}</footer></form>${kv([['Adresse MAC', B.macWin(d.mac)], ['Utilisée par', esc(d.pour || 'tout le service')]])}</div>`;
}
const postes = outil({
  id: 'postes', nom: 'Prise en main à distance', icone: 'pc', hote: 'assistance.aurora.local/postes', cls: 'ipb-postes',
  pages: [['liste', 'Appareils', 'list']],
  page(app, k, r) {
    const L = app.L, M = machines(L), d = L.D.devs[k];
    if (!d || d.kind !== 'pc') return head('Tous les appareils', 'Choisis un appareil : sa fenêtre de réglage s\'ouvre comme si tu étais devant.') + `<div class="ipb-devs">${M.map(([n, x]) => { const e = B.eff(L, n), ko = e.src === 'double' || e.src === 'auto' || !e.ip; return `<button type="button" data-go="${n}/${x.type === 'poste' || x.type === 'serveur' ? 'reseau' : 'panneau'}">${icon(TI[x.type])}<b>${n}</b><small>${esc(x.pour || '')}</small><span class="ipb-tag ${ko ? 'ko' : ''}">${e.src === 'double' ? 'conflit' : e.ip ? esc(e.ip) : 'sans adresse'}</span></button>`; }).join('')}</div>`;
    const p = r[0] || 'reseau'; if (p === 'ethernet' || p === 'panneau') { const key = k + p; if (app.vu !== key) { app.vu = key; B.log(L, 'vu', { d: k }); } } else app.vu = null;
    return `<div class="ipb-sess"><button type="button" class="ipb-bc" data-go="liste">${icon('back')}Tous les appareils</button><span>Session ouverte sur <b>${k}</b>${d.pour ? ', ' + esc(d.pour) : ''}</span></div>` + (d.type === 'poste' || d.type === 'serveur' ? winSettings(app, k, p) : panneau(app, k));
  },
  actions: {
    editIp(app) { app.st = { modal: 'ip' }; app.redraw(); foc(app, '#w-mode'); }, close(app) { app.st = {}; app.redraw(); },
    ipMode(app, el) { const f = vals(el.closest('form')), d = app.L.D.devs[app.route.split('/')[1]]; const e = B.eff(app.L, d.name); app.st.form = Object.assign({ ip: d.ip || '', m: B.m4(d.l || e.l || 24), gw: d.gw || '', dns: (d.dns || [])[0] || '' }, f); app.st.err = null; app.redraw(); },
    saveIp(app, f) { const v = vals(f), n = app.route.split('/')[1], err = B.saveIp(app.L, n, v); if (err) { app.st.err = err; app.st.form = v; app.redraw(); return; } app.st = {}; const e = B.eff(app.L, n); app.say(e.src === 'double' ? 'ko' : 'ok', e.src === 'double' ? 'Réglage enregistré, mais cette adresse est déjà prise sur le réseau.' : 'Paramètres IP enregistrés.'); app.redraw(); },
    savePan(app, f) { const v = vals(f), n = app.route.split('/')[1], err = B.saveIp(app.L, n, v); if (err) { app.st.err = err; app.st.form = v; app.redraw(); return; } app.st = {}; app.say('ok', 'Réglages appliqués. L\'appareil a redémarré sa carte réseau.'); app.redraw(); },
    testGw(app) { const n = app.route.split('/')[1], g = B.eff(app.L, n).gw, ok = g && B.reach(app.L, n, g); if (g) B.log(app.L, 'ping', { d: n, dst: g, ok }); app.say(ok ? 'ok' : 'ko', ok ? `La passerelle ${g} répond.` : g ? `La passerelle ${g} ne répond pas.` : 'Aucune passerelle réglée.'); app.redraw(); },
    copy(app) { app.ctx.toast('Paramètres copiés dans le presse-papiers du poste.'); },
  },
});

// ================================================================ 4. demandes, documents et fiche d'évolution
const ETAT = { nouvelle: ['Nouvelle', 'ko'], 'en cours': ['En cours', 'warn'], résolue: ['Résolue', 'ok'] };
const relire = t => [[t.length >= 60, 'Assez longue pour être comprise (60 caractères au moins)'], [/(chang|corrig|remis|remplac|modifi|régl|configur|ajout|install|libér|attribu|ouvert|découp|agrandi|créé)/i.test(t), 'Dit ce qui a été fait'], [/(vérifi|test|essay|contrôl|imprim|ouvr|connect|marche|fonctionne|répond)/i.test(t), 'Dit comment on sait que ça marche'], [!/(\bARP\b|\bCIDR\b|show ip|netsh|\/2\d\b)/i.test(t), 'Sans jargon : la personne n\'est pas informaticienne']];
B.repondre = (L, id, t) => { const d = L.D.demandes.find(x => x.id === id); if (!d) return 'Demande introuvable.'; const m = relire(t).slice(0, 3).find(x => !x[0]); if (m) return 'Ta réponse n\'est pas encore complète : « ' + m[1] + ' » n\'est pas rempli.'; d.rep = t; d.etat = 'résolue'; B.log(L, 'rep', { id }); return null; };
// Contrôle de la fiche d'évolution : chaque remarque dit quoi revoir, jamais la réponse
B.ficheControle = L => {
  const F = L.D.fiche, v = F.val, R = []; const el = F.elements.filter(e => !v.el[e.id]); if (el.length) R.push(`Il reste ${el.length} élément${el.length > 1 ? 's' : ''} sans décision : ${el.map(e => e.nom).join(', ')}.`);
  for (const e of F.elements) if (v.el[e.id] && v.el[e.id] !== e.ok) R.push(`<b>${e.nom}</b> : ${e.w}`); if (v.risque !== F.risque) R.push(v.risque == null ? 'Choisis le risque principal.' : 'Risque principal : ' + F.risques[v.risque].w); if (v.moment !== F.moment) R.push(v.moment == null ? 'Choisis le moment de l\'intervention.' : 'Moment : ' + F.moments[v.moment].w);
  const o = v.ordre.findIndex((x, i) => x !== i); if (o >= 0) R.push(`Ordre des étapes : regarde l'étape ${o + 1}. ${F.ordreW}`); F.tests.forEach((t, i) => { if (!!v.tests[i] !== t.ok) R.push(t.ok ? `Il manque un test utile : ${t.w}` : `Un test coché ne prouve rien : ${t.w}`); });
  if ((v.retour || '').length < 50) R.push('Retour arrière : écris en une ou deux phrases comment revenir à l\'état d\'avant si un test échoue.'); return R;
};
const DEC = [['modifier', 'À modifier'], ['verifier', 'À vérifier'], ['aucun', 'Pas touché']];
const fichePages = {
  demandes(app, r) {
    const D = app.L.D.demandes, d = r[0] && D.find(x => x.id === r[0]);
    if (!d) return head('Demandes', 'Les messages des collègues qui attendent une solution.') + table(['N°', 'Objet', 'Demandeur', 'Reçue', 'État'], D.map(x => [`<code>${x.id}</code>`, `<button type="button" class="ipb-l" data-go="demandes/${x.id}">${esc(x.objet)}</button>`, `${esc(x.de)}<small>${esc(x.service)}</small>`, esc(x.recu), `<span class="ipb-tag ${ETAT[x.etat][1]}">${ETAT[x.etat][0]}</span>`]), { empty: 'Aucune demande dans cette mission.' });
    const t = app.st.rep != null ? app.st.rep : d.rep || '';
    return `<button type="button" class="ipb-bc" data-go="demandes">${icon('back')}Demandes</button>` + head(esc(d.objet), `${esc(d.de)}, ${esc(d.service)} · ${esc(d.recu)}`, `<span class="ipb-tag ${ETAT[d.etat][1]}">${ETAT[d.etat][0]}</span>`) + `<div class="ipb-msg"><span class="ipb-av">${esc(d.de[0])}</span><div>${d.msg.map(x => `<p>${x}</p>`).join('')}</div></div>` +
      (d.rep ? `<div class="ipb-msg toi"><span class="ipb-av">Toi</span><div><p>${esc(d.rep)}</p></div></div>` : `<form class="ipb-card" data-do="repondre"><h3>Ta réponse</h3><p class="ipb-mut">Trois phrases suffisent : ce que tu as fait, comment tu l'as vérifié, quoi faire si le problème revient.</p><label class="ipb-f" for="f-rep"><span>Message à ${esc(d.de)}</span><textarea id="f-rep" name="rep" rows="5" data-on="rep">${esc(t)}</textarea></label><ul class="ipb-rel">${relire(t).map(x => `<li class="${x[0] && t ? 'on' : ''}">${icon(x[0] && t ? 'ok' : 'info')}${x[1]}</li>`).join('')}</ul>${app.st.err ? note('ko', app.st.err) : ''}<footer>${btn(d.etat === 'nouvelle' ? 'Prendre en charge' : 'Prise en charge', 'prendre', { v: d.id, dis: d.etat !== 'nouvelle' })}${btn('Répondre et résoudre', null, { submit: 1, cls: 'pri' })}</footer></form>`);
  },
  documents(app, r) {
    const X = app.L.D.docs || [], d = X.find(x => x.id === r[0]) || X[0]; if (!d) return head('Documents', '') + note('info', 'Aucun document pour cette mission.');
    if (app.vu !== d.id) { app.vu = d.id; B.log(app.L, 'doc', { id: d.id }); } return head('Documents', 'Tout ce qu\'on t\'a transmis pour préparer ton travail.') + `<div class="ipb-docs"><div class="ipb-doct">${X.map(x => `<button type="button" data-go="documents/${x.id}" class="${x === d ? 'on' : ''}">${icon('doc')}<span>${esc(x.titre)}</span></button>`).join('')}</div><article class="ipb-card"><h3>${esc(d.titre)}</h3>${d.html}</article></div>`;
  },
  evolution(app) {
    const F = app.L.D.fiche, v = F.val, ok = F.etat === 'validée', R = app.st.rem; const seg = (n, val, opts, k) => `<div class="ipb-seg" role="group" aria-label="${esc(n)}">${opts.map(o => `<button type="button" data-do="fEl" data-k="${k}" data-v="${o[0]}" class="${o[0]} ${val === o[0] ? 'on' : ''}" aria-pressed="${val === o[0]}" ${ok ? 'disabled' : ''}>${o[1]}</button>`).join('')}</div>`;
    const radios = (n, L0, val) => `<div class="ipb-rad">${L0.map((x, i) => `<button type="button" data-do="fSet" data-k="${n}" data-v="${i}" class="${val === i ? 'on' : ''}" aria-pressed="${val === i}" ${ok ? 'disabled' : ''}><i></i><span>${x.t}</span></button>`).join('')}</div>`;
    return head('Fiche d\'évolution', esc(F.objet), `<span class="ipb-tag ${ok ? 'ok' : 'warn'}">${ok ? 'Validée par Karim' : 'Brouillon'}</span>`) + (ok ? note('ok', '<b>Fiche validée.</b> Tu peux passer aux équipements, dans l\'ordre que tu as écrit.') : R ? note('ko', `<b>Karim te la renvoie avec ${pl(R.length, 'remarque')} :</b><ul>${R.slice(0, 5).map(x => `<li>${x}</li>`).join('')}</ul>${R.length > 5 ? `<p>… et ${pl(R.length - 5, 'autre')}.</p>` : ''}`) : '') +
      `<section class="ipb-card"><h3>1. Le besoin</h3><p>${F.besoin}</p></section><section class="ipb-card"><h3>2. Ce qui est touché</h3><p class="ipb-mut">Appuie-toi sur les documents. « À modifier » : son réglage change. « À vérifier » : rien ne change, mais on contrôle après. « Pas touché » : hors sujet.</p><div class="ipb-els">${F.elements.map(e => `<div><span><b>${esc(e.nom)}</b><small>${esc(e.d)}</small></span>${seg(e.nom, v.el[e.id], DEC, e.id)}</div>`).join('')}</div></section>
      <section class="ipb-card"><h3>3. Le risque principal</h3>${radios('risque', F.risques, v.risque)}</section><section class="ipb-card"><h3>4. Le moment</h3>${radios('moment', F.moments, v.moment)}</section>
      <section class="ipb-card"><h3>5. Les étapes, dans l'ordre</h3><ol class="ipb-ord">${v.ordre.map((x, i) => `<li><span>${F.etapes[x]}</span>${btn('', 'fUp', { ic: 'up', cls: 'ic', v: i, dis: ok || !i, aria: 'Monter l\'étape ' + (i + 1) })}${btn('', 'fDown', { ic: 'down', cls: 'ic', v: i, dis: ok || i === v.ordre.length - 1, aria: 'Descendre l\'étape ' + (i + 1) })}</li>`).join('')}</ol></section>
      <section class="ipb-card"><h3>6. Les tests qui prouvent que c'est réussi</h3><div class="ipb-rad chk">${F.tests.map((t, i) => `<button type="button" data-do="fTest" data-v="${i}" class="${v.tests[i] ? 'on' : ''}" aria-pressed="${!!v.tests[i]}" ${ok ? 'disabled' : ''}><i></i><span>${t.t}</span></button>`).join('')}</div></section>
      <section class="ipb-card"><h3>7. Le retour arrière</h3><label class="ipb-f" for="f-ret"><span>Si un test échoue, comment reviens-tu à l'état d'avant ?</span><textarea id="f-ret" rows="3" data-on="fRet" ${ok ? 'disabled' : ''}>${esc(v.retour || '')}</textarea></label></section>${ok ? '' : `<div class="ipb-end">${btn('Faire relire par Karim', 'fEnv', { cls: 'pri', ic: 'mail' })}</div>`}`;
  },
};
const fiches = outil({
  id: 'fiches', nom: 'Demandes et fiches', icone: 'mail', hote: 'assistance.aurora.local/suivi', cls: 'ipb-fiches',
  pages: [['demandes', 'Demandes', 'mail'], ['documents', 'Documents', 'doc', L => (L.D.docs || []).length > 0], ['evolution', 'Fiche d\'évolution', 'check', L => !!L.D.fiche]],
  page: (app, k, r) => (fichePages[k] && (k !== 'evolution' || app.L.D.fiche) ? fichePages[k] : fichePages.demandes)(app, r || []),
  actions: {
    prendre(app, el) { const d = app.L.D.demandes.find(x => x.id === el.dataset.v); d.etat = 'en cours'; app.redraw(); }, rep(app, el) { app.st.rep = el.value; app.st.err = null; const u = app.el.querySelector('.ipb-rel'); if (u) u.innerHTML = relire(el.value).map(x => `<li class="${x[0] && el.value ? 'on' : ''}">${icon(x[0] && el.value ? 'ok' : 'info')}${x[1]}</li>`).join(''); },
    repondre(app, f) { const t = vals(f).rep, id = app.route.split('/')[2], e = B.repondre(app.L, id, t); if (e) { app.st.rep = t; app.st.err = e; } else { app.st = {}; app.say('ok', 'Réponse envoyée, demande résolue.'); } app.redraw(); },
    fEl(app, el) { app.L.D.fiche.val.el[el.dataset.k] = el.dataset.v; app.redraw(); }, fSet(app, el) { app.L.D.fiche.val[el.dataset.k] = +el.dataset.v; app.redraw(); }, fTest(app, el) { const t = app.L.D.fiche.val.tests; t[el.dataset.v] = !t[el.dataset.v]; app.redraw(); }, fRet(app, el) { app.L.D.fiche.val.retour = el.value; app.ctx.changed(); },
    fUp(app, el) { const o = app.L.D.fiche.val.ordre, i = +el.dataset.v; [o[i - 1], o[i]] = [o[i], o[i - 1]]; app.redraw(); }, fDown(app, el) { const o = app.L.D.fiche.val.ordre, i = +el.dataset.v; [o[i + 1], o[i]] = [o[i], o[i + 1]]; app.redraw(); },
    fEnv(app) { const R = B.ficheControle(app.L); if (R.length) app.st.rem = R; else { app.L.D.fiche.etat = 'validée'; app.st.rem = null; B.log(app.L, 'fiche', {}); } app.draw(); app.ctx.changed(); },
  },
});

// ================================================================ pages complémentaires
// Calculette : table de routage à l'essai, aide-mémoire, entraînement sans fin
const RT0 = [['0.0.0.0/0', '10.10.250.1'], ['10.10.0.0/16', '10.10.250.1'], ['10.10.30.0/24', 'direct'], ['10.10.40.0/24', '10.10.30.2']];
const DRILL = {
  reseau(r) { const l = r([24, 25, 26, 27, 28]), ip = `10.10.${r([10, 20, 30, 40])}.${1 + Math.floor(Math.random() * 254)}`, x = B.info(ip, l); return { q: `Quelle est l'adresse du réseau de <code>${ip}/${l}</code> ?`, a: x.net, w: pas(ip, l) }; },
  diffusion(r) { const l = r([24, 25, 26, 27, 28]), ip = `192.168.${r([1, 5, 12])}.${1 + Math.floor(Math.random() * 254)}`, x = B.info(ip, l); return { q: `Quelle est l'adresse de diffusion de <code>${ip}/${l}</code> ?`, a: x.bcast, w: pas(ip, l) + ' La diffusion est la dernière adresse du bloc.' }; },
  taille(r) { const n = r([5, 12, 25, 28, 50, 60, 90, 120, 200]); let h = 2; while (2 ** h - 2 < n) h++; return { q: `${n} appareils, passerelle comprise : quel est le plus petit réseau qui suffit ? Réponds par /nombre.`, a: '/' + (32 - h), w: `2 puissance ${h} − 2 = ${2 ** h - 2} machines, et le cran du dessous n'en offre que ${2 ** (h - 1) - 2}.` }; },
  masque(r) { const l = r([16, 24, 25, 26, 27, 28, 30]); return { q: `Écris le masque /${l} en quatre nombres.`, a: B.m4(l), w: `${l} bits à 1, puis ${32 - l} bits à 0.` }; },
  binaire(r) { const v = r([10, 57, 64, 100, 128, 130, 168, 192, 200, 224, 240]); return { q: `Quel nombre décimal vaut <code>${v.toString(2).padStart(8, '0')}</code> ?`, a: String(v), w: POIDS.filter(p => v & p).join(' + ') + ' = ' + v + '.' }; },
  voisin(r) { const l = r([24, 25, 26]), a = `10.10.30.${1 + Math.floor(Math.random() * 120)}`, b = `10.10.30.${1 + Math.floor(Math.random() * 250)}`, s = B.inNet(4, B.p4(a), B.p4(b), l); return { q: `<code>${a}</code> et <code>${b}</code>, masque /${l} : même réseau ? Réponds oui ou non.`, a: s ? 'oui' : 'non', w: `Le premier est dans ${B.info(a, l).net}, le second dans ${B.info(b, l).net}.` }; },
};
const DN = { reseau: 'Adresse du réseau', diffusion: 'Diffusion', taille: 'Taille', masque: 'Masque', binaire: 'Binaire', voisin: 'Voisins' };
const drillNew = c => { const ks = c.th ? [c.th] : Object.keys(DRILL), r = a => a[Math.floor(Math.random() * a.length)]; c.cur = DRILL[r(ks)](r); c.ans = ''; c.res = null; };
Object.assign(calcPages, {
  routes(app) {
    const c = calcSt(app.L); c.rt = c.rt || RT0.map(x => x.slice()); c.rd = c.rd || '10.10.40.12'; const n = B.p4(c.rd), rows = c.rt.map(r => ({ r, c: B.cidr(r[0]) })), ok = rows.map(x => n != null && x.c && x.c.f === 4 && B.inNet(4, n, x.c.p, x.c.l)); let best = -1; rows.forEach((x, i) => { if (ok[i] && (best < 0 || x.c.l > rows[best].c.l)) best = i; });
    return head('Quelle route gagne ?', 'Le routeur garde toutes les lignes qui contiennent la destination, puis choisit la plus précise.') + `<div class="ipb-card"><div class="ipb-row">${field('c-rd', 'Adresse de destination', c.rd, { on: 'cRd' })}</div></div>` +
      `<div class="ipb-tw"><table class="ipb-t"><thead><tr><th>Réseau</th><th>Prochain saut</th><th>Contient la destination ?</th><th></th></tr></thead><tbody>${c.rt.map((r, i) => `<tr class="${i === best ? 'hot' : ''}"><td><input class="ipb-in" id="rt-${i}-0" aria-label="Réseau, ligne ${i + 1}" value="${esc(r[0])}" data-on="cRt" data-i="${i}" data-j="0"></td><td><input class="ipb-in" id="rt-${i}-1" aria-label="Prochain saut, ligne ${i + 1}" value="${esc(r[1])}" data-on="cRt" data-i="${i}" data-j="1"></td><td>${!rows[i].c ? '<span class="ipb-tag ko">écriture à revoir</span>' : ok[i] ? `<span class="ipb-tag ok">oui, sur ${rows[i].c.l} bits</span>` : '<span class="ipb-tag">non</span>'}</td><td>${btn('', 'cRtDel', { ic: 'bin', cls: 'ic', v: i, aria: 'Retirer la ligne ' + (i + 1) })}</td></tr>`).join('')}</tbody></table></div>${btn('Ajouter une ligne', 'cRtAdd', { ic: 'plus' })}` +
      (n == null ? note('ko', 'Écris une adresse complète.') : best < 0 ? note('ko', '<b>Aucune ligne ne convient.</b> Le routeur jette le paquet et prévient l\'expéditeur.') : note('ok', `Le paquet part vers <b>${esc(c.rt[best][1])}</b> : <code>${esc(c.rt[best][0])}</code> est la ligne la plus précise.`));
  },
  memo() {
    return head('Aide-mémoire', 'À savoir retrouver, pas à réciter.') + table(['Masque', 'En quatre nombres', 'Dernier nombre en binaire', 'Pas', 'Machines'], [24, 25, 26, 27, 28, 29, 30].map(l => { const m = +B.m4(l).split('.')[3]; return [`<b>/${l}</b>`, `<code>${B.m4(l)}</code>`, `<code>${m.toString(2).padStart(8, '0')}</code>`, 256 - m, num(2 ** (32 - l) - 2)]; })) +
      `<div class="ipb-2"><div class="ipb-card"><h3>Les plages privées</h3>${kv([['10.0.0.0/8', 'de 10.0.0.0 à 10.255.255.255'], ['172.16.0.0/12', 'de 172.16.0.0 à 172.31.255.255'], ['192.168.0.0/16', 'de 192.168.0.0 à 192.168.255.255']])}</div><div class="ipb-card"><h3>Les adresses spéciales</h3>${kv([['127.0.0.1', 'moi-même'], ['169.254.x.x', 'pas de réponse du DHCP'], ['0.0.0.0/0', 'toutes les destinations'], ['fe80::/10', 'IPv6 du câble seulement'], ['::1', 'moi-même, en IPv6']])}</div></div>`;
  },
  exercices(app) {
    const c = app.L.ui.drill = app.L.ui.drill || { ok: 0, n: 0, th: '', suite: 0 }; if (!c.cur) drillNew(c);
    return head('Entraînement', 'Des questions tirées au hasard, sans fin. Cinq minutes par jour valent mieux qu\'une heure la veille.') + `<div class="ipb-tools">${select('d-th', 'Thème', c.th, [['', 'Tout mélanger'], ...Object.entries(DN)], { on: 'dTh' })}<div class="ipb-score"><span><b>${c.ok}</b> juste${c.ok > 1 ? 's' : ''} sur ${c.n}</span><span>Série : <b>${c.suite}</b></span></div></div>` +
      `<form class="ipb-card ipb-drill" data-do="dOk"><p class="q">${c.cur.q}</p><div class="ipb-row">${field('d-a', 'Ta réponse', c.ans, { name: 'a', dis: !!c.res })}${c.res ? btn('Question suivante', 'dNext', { cls: 'pri' }) : btn('Vérifier', null, { submit: 1, cls: 'pri' })}</div></form>` + (c.res ? note(c.res, `${c.res === 'ok' ? '<b>Juste.</b>' : `<b>Non : ${c.cur.a}.</b>`} ${c.cur.w}`) : '');
  },
});
calc.def.pages.push(['routes', 'Quelle route ?', 'chev'], ['exercices', 'Entraînement', 'check'], ['memo', 'Aide-mémoire', 'rule']);
Object.assign(calc.def.actions, {
  cRd(app, el) { calcSt(app.L).rd = el.value.trim(); calcEv(app, 'rtest', { d: el.value.trim() }); app.redraw(); }, cRt(app, el) { calcSt(app.L).rt[el.dataset.i][el.dataset.j] = el.value.trim(); app.redraw(); }, cRtDel(app, el) { calcSt(app.L).rt.splice(+el.dataset.v, 1); app.redraw(); }, cRtAdd(app) { calcSt(app.L).rt.push(['', '']); app.redraw(); },
  dTh(app, el) { const c = app.L.ui.drill; c.th = el.value; drillNew(c); app.redraw(); }, dNext(app) { drillNew(app.L.ui.drill); app.redraw(); foc(app, '#d-a'); },
  dOk(app, f) { const c = app.L.ui.drill, norm = x => String(x).toLowerCase().replace(/\s/g, '').replace(/^\/?(\d{1,2})$/, '$1'); const a = vals(f).a; if (!a || c.res) return; c.ans = a; c.n++; const ok = norm(a) === norm(c.cur.a); if (ok) { c.ok++; c.suite++; } else c.suite = 0; c.res = ok ? 'ok' : 'ko'; B.log(app.L, 'drill', { ok }); app.redraw(); foc(app, '[data-do="dNext"]'); },
});

// Plan : contrôle du plan contre le réseau réel, comme le relevé automatique d'un outil d'inventaire d'adresses
B.controle = L => {
  const out = [], P = L.D.plan, N = P.nets.map(x => ({ x, c: B.cidr(x.cidr) }));
  for (const [n, d] of Object.entries(L.D.devs)) {
    if (d.hidden || d.cache) continue;
    if (d.kind === 'rt') { for (const [i, f] of Object.entries(d.ifs)) { if (!f.ip || f.shut || /^Lo/.test(i)) continue; const net = B.f4(B.net(4, B.p4(f.ip), f.l)) + '/' + f.l, m = N.find(k => k.x.cidr === net); if (!m) { const o = N.find(k => k.c.f === 4 && B.overlap(k.c, B.cidr(net))); out.push(['ko', `${n}, port ${i}`, net, o ? `le plan dit ${o.x.cidr} (« ${esc(o.x.nom)} »)` : 'réseau absent du plan']); } else if (m.x.gw && m.x.gw !== f.ip && m.x.site !== 'Liaisons') out.push(['warn', `${n}, port ${i}`, f.ip, `le plan annonce la passerelle ${m.x.gw}`]); else out.push(['ok', `${n}, port ${i}`, net, 'conforme au plan']); } continue; }
    const e = B.eff(L, n); if (e.src === 'double') { out.push(['ko', n, e.want, 'adresse en double']); continue; } if (!e.ip || e.src === 'auto') { out.push(['warn', n, e.ip || 'aucune', 'pas d\'adresse utilisable']); continue; }
    const z = netOfIp(L, e.ip), c = z && B.cidr(z.cidr), h = P.hosts.find(k => k.ip === e.ip); if (!z) out.push(['ko', n, e.ip, 'hors du plan']); else if (c.l !== e.l) out.push(['ko', n, `${e.ip}/${e.l}`, `le plan prévoit un masque /${c.l}`]); else if (z.gw && e.gw !== z.gw) out.push(['ko', n, e.ip, `passerelle ${e.gw || 'absente'}, le plan dit ${z.gw}`]); else if (e.src === 'fixe' && !h) out.push(['warn', n, e.ip, 'adresse fixe non réservée dans le plan']); else if (h && h.nom !== n) out.push(['warn', n, e.ip, `réservée au nom de ${esc(h.nom)}`]); else out.push(['ok', n, e.ip, e.src === 'dhcp' ? 'distribuée par DHCP' : 'conforme au plan']);
  }
  return out;
};
// Prochain nom libre : le numéro suit ceux déjà pris dans le plan et sur le réseau
B.nomLibre = (L, type, lieu) => { const l = String(lieu || '').toUpperCase().normalize('NFD').replace(/[^A-Z]/g, '').slice(0, 12); if (l.length < 2) return null; const pris = new Set([...L.D.plan.hosts.map(h => h.nom), ...Object.keys(L.D.devs)]); for (let i = 1; i < 100; i++) { const n = `${type}-${l}${String(i).padStart(2, '0')}`; if (!pris.has(n)) return n; } return null; };
const reglesDraw = planPages.regles;
planPages.regles = app => { const t = app.st.type || 'PC', l = app.st.lieu || '', n = l ? B.nomLibre(app.L, t, l) : null; return reglesDraw(app) + `<div class="ipb-card"><h3>Trouver le prochain nom libre</h3><p class="ipb-mut">Évite de donner deux fois le même numéro : l'outil regarde le plan et les appareils présents.</p><div class="ipb-row">${select('r-type', 'Type', t, TYPES.map(x => [x[0], `${x[0]} · ${x[1]}`]), { on: 'nomType' })}${field('r-lieu', 'Lieu ou service', l, { on: 'nomLieu', ph: 'Vente' })}</div>${n ? note('ok', `Prochain nom libre : <b>${n}</b>`) : l ? note('ko', 'Écris au moins deux lettres pour le lieu.') : ''}</div>`; };
Object.assign(planPages, {
  controle(app) {
    const R = app.L.ui.ctl; const G0 = { ko: ['Écart', 'ko'], warn: ['À revoir', 'warn'], ok: ['Conforme', 'ok'] }, n = k => R.filter(x => x[0] === k).length;
    return head('Contrôle', 'Compare le plan avec ce qui est réellement réglé sur les appareils joignables.', btn(R ? 'Relancer le contrôle' : 'Lancer le contrôle', 'ctl', { cls: 'pri', ic: 'check' })) + (R ? `<div class="ipb-tiles"><div><small>Écarts</small><b>${n('ko')}</b></div><div><small>À revoir</small><b>${n('warn')}</b></div><div><small>Conformes</small><b>${n('ok')}</b></div></div>` + table(['État', 'Appareil', 'Relevé', 'Constat'], [...R].sort((a, b) => ['ko', 'warn', 'ok'].indexOf(a[0]) - ['ko', 'warn', 'ok'].indexOf(b[0])).map(x => [`<span class="ipb-tag ${G0[x[0]][1]}">${G0[x[0]][0]}</span>`, `<b>${esc(x[1])}</b>`, `<code>${esc(x[2])}</code>`, x[3]])) : note('info', 'Lance le contrôle avant et après un changement : tu verras tout de suite ce que tu as oublié.'));
  },
  export(app) {
    const P = app.L.D.plan, q = s => /[;"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; const t = ['nom;reseau;passerelle;site;usage', ...P.nets.map(x => [x.nom, x.cidr, x.gw, x.site, x.usage].map(q).join(';')), '', 'appareil;adresse;remarque', ...P.hosts.map(h => [h.nom, h.ip, h.note].map(q).join(';'))].join('\n');
    return head('Version texte', 'Le plan au format CSV (un tableau enregistré en texte simple) : à joindre à un dossier, ou à ouvrir dans un tableur.') + `<pre class="ipb-csv">${esc(t)}</pre><p class="ipb-mut">Attention : un plan d'adressage aide aussi un attaquant. On ne l'envoie pas à n'importe qui, et on le retire d'un portfolio public.</p>`;
  },
});
plan.def.pages.splice(3, 0, ['controle', 'Contrôle', 'check']); plan.def.pages.push(['export', 'Version texte', 'doc']);
Object.assign(plan.def.actions, { nomType(app, el) { app.st.type = el.value; app.redraw(); }, nomLieu(app, el) { app.st.lieu = el.value; app.redraw(); } });
plan.def.actions.ctl = app => { app.L.ui.ctl = B.controle(app.L); B.log(app.L, 'ctl', { ko: app.L.ui.ctl.filter(x => x[0] === 'ko').length }); app.redraw(); };

// Postes : l'ancienne fenêtre « Propriétés de Protocole Internet version 4 », toujours très utilisée par les techniciens
const settingsDraw = postes.def.page;
postes.def.page = (app, k, r) => {
  const L = app.L, d = L.D.devs[k]; if (!d || (r[0] !== 'cartes' && r[0] !== 'apropos')) return settingsDraw(app, k, r);
  const e = B.eff(L, k), bar = `<div class="ipb-sess"><button type="button" class="ipb-bc" data-go="${k}/reseau">${icon('back')}Paramètres de ${k}</button></div>`;
  if (r[0] === 'apropos') return bar + `<div class="ipb-win"><div class="ipb-wt"><span>Paramètres</span></div><div class="ipb-wb solo"><section><h3><button type="button" data-go="${k}/systeme">Système</button> › Informations système</h3><div class="ipb-wp">${copyRow('Nom de l\'appareil :', k)}${copyRow('Nom complet :', k + '.aurora.local')}${copyRow('Processeur :', 'Intel(R) Core(TM) Ultra 5 235')}${copyRow('Mémoire RAM installée :', '16,0 Go')}${copyRow('Type du système :', 'Système d\'exploitation 64 bits, processeur x64')}${copyRow('Domaine :', 'aurora.local')}</div></section></div></div>`;
  const v = app.st.form || { mode: d.dhcp ? 'dhcp' : 'manuel', ip: d.ip || '', m: d.l ? B.m4(d.l) : '', gw: d.gw || '', dns: (d.dns || [])[0] || '' }, man = v.mode === 'manuel';
  return bar + `<div class="ipb-win"><div class="ipb-wt"><span>Connexions réseau</span></div><div class="ipb-wb solo"><section><div class="ipb-nics"><button type="button" data-do="nic" class="${app.st.prop ? 'on' : ''}">${icon('net')}<span><b>${esc(d.nic)}</b><small>aurora.local</small><small>Intel(R) Ethernet Connection (17) I219-LM</small></span></button></div>${app.st.prop ? `<form class="ipb-old" data-do="saveIp"><h4>Propriétés de : Protocole Internet version 4 (TCP/IPv4)</h4><p>Les paramètres IP peuvent être déterminés automatiquement si votre réseau le permet. Sinon, vous devez demander les paramètres IP appropriés à votre administrateur réseau.</p><input type="hidden" name="mode" value="${v.mode}">
    ${[['dhcp', 'Obtenir une adresse IP automatiquement'], ['manuel', 'Utiliser l\'adresse IP suivante :']].map(o => `<button type="button" class="ipb-rb ${v.mode === o[0] ? 'on' : ''}" data-do="oldMode" data-v="${o[0]}" aria-pressed="${v.mode === o[0]}"><i></i>${o[1]}</button>`).join('')}<div class="grp">${field('o-ip', 'Adresse IP :', man ? v.ip : '', { name: 'ip', dis: !man })}${field('o-m', 'Masque de sous-réseau :', man ? v.m : '', { name: 'm', dis: !man })}${field('o-gw', 'Passerelle par défaut :', man ? v.gw : '', { name: 'gw', dis: !man })}</div><div class="grp">${field('o-dns', 'Serveur DNS préféré :', man ? v.dns : '', { name: 'dns', dis: !man })}</div>${app.st.err ? note('ko', app.st.err) : ''}<footer>${btn('OK', null, { submit: 1, cls: 'pri' })}${btn('Annuler', 'close')}</footer></form>` : `<p class="ipb-mut">Clique la carte pour ouvrir ses propriétés TCP/IPv4. Adresse actuelle : ${esc(e.ip || 'aucune')}.</p>`}</section></div></div>`;
};
Object.assign(postes.def.actions, { nic(app) { app.st = { prop: true }; app.redraw(); }, oldMode(app, el) { const f = vals(el.closest('form')), d = app.L.D.devs[app.route.split('/')[1]], man = el.dataset.v === 'manuel'; app.st.form = man ? { ip: f.ip || d.ip || '', m: f.m || (d.l ? B.m4(d.l) : ''), gw: f.gw || d.gw || '', dns: f.dns || (d.dns || [])[0] || '' } : f; app.st.form.mode = el.dataset.v; app.st.err = null; app.redraw(); } });

// Fiches : carnet de traces, une page par mission, prête à recopier dans le portfolio
const CARNET = [['fait', 'Ce que j\'ai fait', 'J\'ai corrigé l\'adresse de…'], ['pourquoi', 'Pourquoi', 'Le poste ne pouvait pas joindre… parce que…'], ['preuve', 'Comment je l\'ai vérifié', 'La commande ping vers… répond, et l\'utilisateur…']];
fichePages.carnet = app => {
  const c = app.L.ui.carnet = app.L.ui.carnet || {}, n = CARNET.filter(k => (c[k[0]] || '').length >= 25).length, txt = CARNET.map(k => `${k[1]} : ${c[k[0]] || '…'}`).join('\n');
  return head('Carnet de traces', 'Trois phrases par mission. Le jour où tu présenteras tes réalisations, tu n\'auras plus qu\'à les relire.', `<span class="ipb-tag ${n === 3 ? 'ok' : ''}">${n} sur 3</span>`) + `<div class="ipb-card">${CARNET.map(k => `<label class="ipb-f" for="t-${k[0]}"><span>${k[1]}</span><textarea id="t-${k[0]}" rows="2" data-on="carnet" data-k="${k[0]}" placeholder="${esc(k[2])}">${esc(c[k[0]] || '')}</textarea></label>`).join('')}</div><div class="ipb-card"><h3>Aperçu</h3><pre class="ipb-csv" id="ipb-ap">${esc(txt)}</pre>${btn('Copier le texte', 'carnetCopy', { ic: 'doc' })}</div>` + note('info', 'Ne mets ni mot de passe, ni nom de collègue, ni plan complet du réseau dans un portfolio visible en ligne.');
};
fiches.def.pages.push(['carnet', 'Carnet de traces', 'edit']);
Object.assign(fiches.def.actions, {
  carnet(app, el) { const c = app.L.ui.carnet; c[el.dataset.k] = el.value; const a = app.el.querySelector('#ipb-ap'); if (a) a.textContent = CARNET.map(k => `${k[1]} : ${c[k[0]] || '…'}`).join('\n'); app.ctx.changed(); },
  carnetCopy(app) { const c = app.L.ui.carnet || {}, t = CARNET.map(k => `${k[1]} : ${c[k[0]] || '…'}`).join('\n'); const done = () => app.ctx.toast('Texte copié.'); try { navigator.clipboard.writeText(t).then(done, () => app.ctx.toast('Copie impossible ici : sélectionne le texte à la main.')); } catch (e) { app.ctx.toast('Copie impossible ici : sélectionne le texte à la main.'); } },
});

// Schéma vivant du réseau, dans le plan : mêmes données que les terminaux
planPages.schema = app => {
  const L = app.L, S = L.D.segs.filter(s => !s.p2p), sel = app.st.dev, d = sel && L.D.devs[sel]; const box = (n, i) => { const x = L.D.devs[n], a = x.kind === 'rt' ? (i ? x.ifs[i].ip && `${x.ifs[i].ip}/${x.ifs[i].l}` : '') : (e => e.src === 'double' ? 'conflit' : e.ip && `${e.ip}/${e.l}`)(B.eff(L, n)); return `<button type="button" data-do="sDev" data-v="${n}" class="${x.kind === 'rt' ? 'rt' : ''} ${sel === n ? 'on' : ''}">${icon(x.kind === 'rt' ? 'net' : TI[x.type])}<b>${n}</b><small>${esc(a || 'sans adresse')}</small></button>`; };
  return head('Schéma', 'Une boîte par réseau, avec les appareils qui y sont branchés. Clique un appareil pour voir ses réglages.') + `<div class="ipb-sch">${S.map(s => `<section><h3>${esc(s.label || s.id)}</h3><div>${s.ends.map(B.endOf).filter(e => !L.D.devs[e.d].hidden).map(e => box(e.d, e.i)).join('')}</div></section>`).join('')}${L.D.segs.filter(s => s.p2p && s.ends.every(e => !L.D.devs[B.endOf(e).d].hidden)).map(s => `<section class="p2p"><h3>Liaison : ${esc(s.label || s.id)}</h3><div>${s.ends.map(B.endOf).map(e => box(e.d, e.i)).join('<span class="lien" aria-hidden="true"></span>')}</div></section>`).join('')}</div>` +
    (d ? `<div class="ipb-card"><h3>${sel}</h3>${d.kind === 'rt' ? table(['Port', 'Adresse', 'État', 'Description'], Object.entries(d.ifs).map(([i, f]) => [`<code>${B.longIf(i)}</code>`, f.ip ? `<code>${f.ip}/${f.l}</code>` : 'aucune', B.ifUp(L, sel, i) ? '<span class="ipb-tag ok">actif</span>' : f.shut ? '<span class="ipb-tag">éteint</span>' : '<span class="ipb-tag ko">pas de signal</span>', esc(f.desc)])) : kv([['Adresse', esc(B.eff(L, sel).ip || 'aucune')], ['Masque', B.eff(L, sel).l ? B.m4(B.eff(L, sel).l) : 'aucun'], ['Passerelle', esc(B.eff(L, sel).gw || 'aucune')], ['Adresse MAC', B.macWin(d.mac)], ['Utilisé par', esc(d.pour || 'non précisé')]])}</div>` : '');
};
plan.def.pages.splice(2, 0, ['schema', 'Schéma', 'two']);
plan.def.actions.sDev = (app, el) => { app.st.dev = app.st.dev === el.dataset.v ? null : el.dataset.v; app.redraw(); };

// ================================================================ aides au dépannage : liaisons, relevés avant et après, guide pas à pas
// Tableau « qui joint qui » : chaque case est un vrai ping (aller et retour) dans le réseau simulé
const noms = L => Object.entries(L.D.devs).filter(([, d]) => !d.hidden && !d.cache).map(([n]) => n);
const adrDe = (L, n) => { const d = L.D.devs[n]; if (d.kind === 'rt') { const i = Object.entries(d.ifs).find(([k, f]) => f.ip && B.ifUp(L, n, k)); return i ? i[1].ip : null; } const e = B.eff(L, n); return e.src === 'double' ? null : e.ip; };
function liaisons(app) {
  const L = app.L, N = noms(L), s = app.st.cell, T = app.st.mat;
  const cell = (a, b) => { if (a === b) return '<td class="me">·</td>'; const ip = adrDe(L, b), r = ip ? B.ping(L, a, ip).r : 'sans'; return `<td><button type="button" data-do="cell" data-v="${a}|${b}" class="${r === 'ok' ? 'ok' : 'ko'} ${s === a + '|' + b ? 'on' : ''}" aria-label="${a} vers ${b} : ${r === 'ok' ? 'répond' : 'ne répond pas'}">${icon(r === 'ok' ? 'ok' : 'ko')}</button></td>`; };
  let why = '';
  if (T && s) { const [a, b] = s.split('|'), ip = adrDe(L, b), r = ip ? B.ping(L, a, ip) : null; why = !ip ? note('ko', `<b>${b}</b> n'a pas d'adresse utilisable : personne ne peut le joindre.`) : r.r === 'ok' ? note('ok', `<b>${a}</b> joint <b>${b}</b> (${ip})${r.hops && r.hops.length > 1 ? ` en passant par ${r.hops.slice(0, -1).map(h => h.d).join(' puis ')}` : r.hops && r.hops.length ? ' directement, sans routeur' : ''}. La réponse revient.`) : note('ko', `<b>${a}</b> ne joint pas <b>${b}</b> (${ip}) : ${B.why(L, a, r)}`); }
  let ok = 0, tot = 0; if (T) for (const a of N) for (const b of N) if (a !== b) { const ip = adrDe(L, b); tot++; if (ip && B.reach(L, a, ip)) ok++; }
  return head('Tests de liaison', 'Chaque ligne envoie un ping à chaque colonne. Clique une case pour savoir où le paquet s\'arrête.', btn(T ? 'Refaire les tests' : 'Lancer les tests', 'mat', { cls: 'pri', ic: 'check' })) +
    (T ? note(ok === tot ? 'ok' : 'info', ok === tot ? `<b>Toutes les liaisons répondent</b> (${tot}).` : `<b>${ok} liaisons sur ${tot}</b> répondent.`) + `<div class="ipb-tw"><table class="ipb-t ipb-mat"><thead><tr><th>De ↓ vers →</th>${N.map(n => `<th scope="col"><span>${n}</span></th>`).join('')}</tr></thead><tbody>${N.map(a => `<tr><th scope="row">${a}</th>${N.map(b => cell(a, b)).join('')}</tr>`).join('')}</tbody></table></div>${why || '<p class="ipb-mut">Une ligne entière en échec désigne souvent l\'appareil de la ligne. Une colonne entière, celui de la colonne.</p>'}` : note('info', 'Les tests partent des vrais réglages du moment. Lance-les avant de toucher à quoi que ce soit, puis après.'));
}
postes.def.pages.push(['liaisons', 'Tests de liaison', 'two']);
const avantLiaisons = postes.def.page; postes.def.page = (app, k, r) => k === 'liaisons' ? liaisons(app) : avantLiaisons(app, k, r);
Object.assign(postes.def.actions, { mat(app) { app.st = { mat: true }; B.log(app.L, 'liaisons', {}); app.redraw(); }, cell(app, el) { app.st.cell = el.dataset.v; app.redraw(); } });

// Relevé : photographie des réglages, puis comparaison. C'est la moitié d'un retour arrière réussi.
B.releve = L => { const o = {}; for (const n of noms(L)) { const d = L.D.devs[n]; if (d.kind === 'rt') { for (const [i, f] of Object.entries(d.ifs)) o[`${n}, port ${i}`] = f.shut ? 'éteint' : f.ip ? `${f.ip}/${f.l}` : 'sans adresse'; d.st.forEach(s => { o[`${n}, route ${s.p}/${s.l}`] = 'via ' + (s.nh || s.ifn); }); } else { const e = B.eff(L, n); o[n] = `${e.src === 'double' ? e.want + ' en double' : e.ip || 'aucune'}${e.l ? '/' + e.l : ''}, passerelle ${e.gw || 'aucune'}`; } } return o; };
fichePages.releve = app => {
  const L = app.L, A = L.ui.rel, now = B.releve(L), keys = A ? [...new Set([...Object.keys(A.o), ...Object.keys(now)])] : [], diff = keys.filter(k => A.o[k] !== now[k]);
  return head('Avant et après', 'Photographie les réglages avant d\'intervenir. Après, l\'outil montre exactement ce qui a changé.', btn(A ? 'Reprendre une photo' : 'Photographier les réglages', 'releve', { cls: A ? '' : 'pri', ic: 'doc' })) +
    (A ? note(diff.length ? 'info' : 'ok', diff.length ? `<b>${pl(diff.length, 'réglage')} différent${diff.length > 1 ? 's' : ''}</b> depuis la photo. Chaque ligne doit être voulue.` : 'Rien n\'a changé depuis la photo.') + table(['Élément', 'Avant', 'Maintenant'], diff.map(k => [`<b>${esc(k)}</b>`, `<code>${esc(A.o[k] || 'absent')}</code>`, `<code>${esc(now[k] || 'absent')}</code>`]), { empty: 'Aucune différence.' }) + `<details class="ipb-det"><summary>Voir la photo complète (${Object.keys(A.o).length} lignes)</summary><pre class="ipb-csv">${esc(Object.entries(A.o).map(([k, v]) => `${k} : ${v}`).join('\n'))}</pre></details>` : note('info', 'Sans photo d\'avant, revenir en arrière repose sur ta mémoire. À dix-huit heures passées, elle est moins bonne que tu ne crois.'));
};
// Guide : l'ordre des questions d'un dépannage IP. Chaque réponse mène à la suivante ou à une conclusion.
const GUIDE = {
  d: { q: 'Que montre <code>ipconfig</code> sur le poste en panne ?', o: [['Une adresse en 169.254', 'c_dhcp'], ['Aucune adresse, ou « support déconnecté »', 'c_cable'], ['Une adresse normale', 'plan']] },
  plan: { q: 'Compare avec le plan d\'adressage : adresse, masque et passerelle sont-ils ceux du réseau de ce bureau ?', o: [['Non, un des trois est faux', 'c_conf'], ['Oui, les trois sont bons', 'gw'], ['L\'adresse est bonne mais Windows signale un conflit', 'c_double']] },
  gw: { q: 'Le poste joint-il sa passerelle avec <code>ping</code> ?', o: [['Non : « impossible de joindre l\'hôte »', 'c_local'], ['Oui', 'loin']] },
  loin: { q: 'Joint-il un appareil d\'un autre réseau, par son adresse IP ?', o: [['Non', 'trace'], ['Oui, par l\'adresse mais pas par le nom', 'c_dns'], ['Oui, tout répond', 'c_app']] },
  trace: { q: 'Où s\'arrête <code>tracert</code> ?', o: [['Le premier routeur dit « impossible de joindre l\'hôte »', 'c_route'], ['Plus rien après un routeur : des étoiles', 'c_retour']] },
  c_dhcp: { f: 'Le serveur DHCP ne répond pas.', a: 'Vérifie le câble et la prise, puis essaie <code>ipconfig /renew</code>. Si les voisins ont la même panne, le serveur DHCP est en cause.' },
  c_cable: { f: 'La panne est avant l\'adresse IP.', a: 'Câble, prise, voyant du switch, carte réseau désactivée : commence par ce qui se touche.' },
  c_conf: { f: 'Réglage du poste faux.', a: 'Corrige-le avec les valeurs du plan, puis reteste. Demande-toi aussi qui l\'a changé, et pourquoi.' },
  c_double: { f: 'Deux appareils portent la même adresse.', a: 'Donne au poste une adresse libre du plan. Cherche ensuite l\'autre appareil avec <code>arp -a</code>.' },
  c_local: { f: 'Le problème est dans le réseau local.', a: 'Un collègue du même réseau joint-il la passerelle ? Si non, regarde le port du routeur ou du switch.' },
  c_dns: { f: 'Le réseau marche, la traduction des noms non.', a: 'Regarde le serveur DNS réglé sur le poste, puis teste ce serveur avec <code>ping</code>.' },
  c_app: { f: 'Le réseau est hors de cause.', a: 'Transmets au responsable de l\'application en joignant tes tests : ils lui feront gagner du temps.' },
  c_route: { f: 'Il manque une route sur ce routeur.', a: 'Regarde <code>show ip route</code> : la destination y est-elle, avec le bon prochain saut ?' },
  c_retour: { f: 'Le paquet part, mais la réponse ne revient pas.', a: 'Regarde la table de routage du routeur d\'en face : connaît-il le réseau du poste ?' },
};
fichePages.guide = app => {
  const p = app.L.ui.guide = app.L.ui.guide || ['d'], cur = GUIDE[p[p.length - 1]]; const past = p.slice(0, -1).map((k, i) => { const o = GUIDE[k].o.find(x => x[1] === p[i + 1]); return `<li><span>${GUIDE[k].q}</span><b>${o ? o[0] : ''}</b></li>`; }).join('');
  return head('Guide de dépannage', 'Une question à la fois, du plus proche au plus lointain. On ne saute pas d\'étape.', p.length > 1 ? btn('Recommencer', 'gZero', { ic: 'back' }) : '') + (past ? `<ol class="ipb-past">${past}</ol>` : '') + (cur.q ? `<div class="ipb-card ipb-guide"><p class="q">${cur.q}</p><div class="ipb-rad">${cur.o.map(o => `<button type="button" data-do="gRep" data-v="${o[1]}"><i></i><span>${o[0]}</span></button>`).join('')}</div></div>` : `<div class="ipb-card ipb-guide"><p class="q">${cur.f}</p><p>${cur.a}</p></div>`) + (p.length > 1 ? btn('Revenir à la question précédente', 'gBack') : '');
};
fiches.def.pages.push(['guide', 'Dépannage', 'list'], ['releve', 'Avant et après', 'two']);
Object.assign(fiches.def.actions, {
  releve(app) { app.L.ui.rel = { o: B.releve(app.L) }; B.log(app.L, 'releve', {}); app.redraw(); }, gRep(app, el) { app.L.ui.guide.push(el.dataset.v); if (/^c_/.test(el.dataset.v)) B.log(app.L, 'guide', { c: el.dataset.v }); app.redraw(); }, gBack(app) { app.L.ui.guide.pop(); app.redraw(); }, gZero(app) { app.L.ui.guide = ['d']; app.redraw(); },
});

// ================================================================ calculette : vérifier un découpage écrit à la main
// L'outil ne propose rien : il contrôle la taille, le début de bloc et les chevauchements, puis dessine le résultat.
const VER0 = { net: '10.10.70.0/24', rows: [['Bureaux', '90', ''], ['Imprimantes', '10', '']] };
B.verifDecoupe = (netS, rows) => {
  const N = B.cidr(netS), out = rows.map(r => ({ nom: r[0], n: +r[1] || 0, c: B.cidr(r[2]), brut: r[2] }));
  out.forEach((r, i) => {
    if (!r.brut) { r.e = 'à remplir'; return; } if (!r.c || r.c.f !== 4) { r.e = 'écriture à revoir : adresse, barre, masque court'; return; }
    if (r.c.p !== r.c.n) { r.e = `ce n'est pas un début de bloc : avec /${r.c.l}, on commence tous les ${2 ** (32 - r.c.l)}`; return; } if (N && (!B.inNet(4, r.c.p, N.p, N.l) || r.c.l < N.l)) { r.e = 'sort du réseau de départ'; return; }
    const o = out.find((x, j) => j < i && x.c && x.c.f === 4 && !x.e && B.overlap(x.c, r.c)); if (o) { r.e = `chevauche « ${o.nom} »`; return; }
    const h = B.info(r.c.p, r.c.l).hosts; if (h < r.n) { r.e = `trop petit : ${h} machines pour ${r.n} demandées`; return; } r.ok = `${h} machines, ${h - r.n} de reste`;
  });
  return out;
};
calcPages.verifier = app => {
  const c = calcSt(app.L); c.ver = c.ver || JSON.parse(JSON.stringify(VER0)); const V = c.ver, N = B.cidr(V.net), R = B.verifDecoupe(V.net, V.rows), good = R.filter(r => r.ok).sort((a, b) => a.c.p < b.c.p ? -1 : 1), all = N && R.length && R.every(r => r.ok); let bar = '';
  if (N && N.f === 4 && N.l >= 20) { const tot = 2 ** (32 - N.l); let pos = 0; for (const g of good) { const st = Number(g.c.p - N.p), sz = 2 ** (32 - g.c.l); if (st > pos) bar += `<span class="free" style="flex:${st - pos}"><small>libre</small></span>`; bar += `<button type="button" tabindex="-1" class="s${good.indexOf(g) % 4}" style="flex:${sz}"><b>${esc(g.nom)}</b><small>/${g.c.l}</small></button>`; pos = st + sz; } if (pos < tot) bar += `<span class="free" style="flex:${tot - pos}"><small>libre</small></span>`; }
  return head('Vérifier mon découpage', 'Fais ton découpage sur papier, puis recopie-le : l\'outil dit ce qui cloche, pas la solution.') + `<div class="ipb-card"><div class="ipb-row">${field('v-net', 'Réseau de départ', V.net, { on: 'vNet' })}</div></div>
    <div class="ipb-tw"><table class="ipb-t"><thead><tr><th>Usage</th><th>Appareils</th><th>Morceau choisi</th><th>Verdict</th><th></th></tr></thead><tbody>${V.rows.map((r, i) => `<tr>${[0, 1, 2].map(j => `<td><input class="ipb-in" id="v-${i}-${j}" value="${esc(r[j])}" data-on="vRow" data-i="${i}" data-j="${j}" aria-label="${['Usage', 'Appareils', 'Morceau'][j]}, ligne ${i + 1}" ${j === 2 ? 'placeholder="adresse/masque"' : ''}></td>`).join('')}<td><span class="ipb-tag ${R[i].ok ? 'ok' : R[i].brut ? 'ko' : ''}">${R[i].ok || R[i].e}</span></td><td>${btn('', 'vDel', { ic: 'bin', cls: 'ic', v: i, aria: 'Retirer la ligne ' + (i + 1) })}</td></tr>`).join('')}</tbody></table></div>${btn('Ajouter un usage', 'vAdd', { ic: 'plus' })}
    ${bar ? `<div class="ipb-maps"><div class="ipb-map"><code>${esc(V.net)}</code><div>${bar}</div></div></div>` : ''}${!N || N.f !== 4 ? note('ko', 'Le réseau de départ doit s\'écrire comme 10.10.70.0/24.') : all ? note('ok', '<b>Découpage valable.</b> Tailles, débuts de bloc et chevauchements : tout est bon.') : note('info', 'Place d\'abord les plus gros morceaux : les petits se glissent ensuite dans ce qui reste.')}`;
};
calc.def.pages.splice(3, 0, ['verifier', 'Vérifier', 'ok']);
const vSync = app => { const V = calcSt(app.L).ver, R = B.verifDecoupe(V.net, V.rows); calcEv(app, 'verif', { net: V.net, ok: R.length > 0 && R.every(r => r.ok), n: R.length }); app.redraw(); };
Object.assign(calc.def.actions, { vNet(app, el) { calcSt(app.L).ver.net = el.value.trim(); vSync(app); }, vRow(app, el) { calcSt(app.L).ver.rows[el.dataset.i][el.dataset.j] = el.dataset.j === '0' ? el.value : el.value.trim(); vSync(app); }, vDel(app, el) { calcSt(app.L).ver.rows.splice(+el.dataset.v, 1); vSync(app); }, vAdd(app) { calcSt(app.L).ver.rows.push(['Nouvel usage', '10', '']); vSync(app); } });

// ================================================================ postes : adresse IPv6 fixe, dans la même boîte que Windows
B.saveIp6 = (L, n, v) => { const d = L.D.devs[n]; if (v.auto) { d.v6 = []; d.gw6 = null; B.touch(L, d); return null; } const a = B.p6(v.ip6), g = v.gw6 ? B.p6(v.gw6) : null, l = +String(v.l6).replace('/', ''); if (a == null) return 'L\'adresse IPv6 n\'est pas valable : huit groupes, ou « :: » une seule fois.'; if (B.isLL6(a)) return 'Une adresse en fe80 se crée toute seule : écris ici l\'adresse du plan.'; if (!(l >= 1 && l <= 128)) return 'La longueur du préfixe va de 1 à 128. Pour un réseau de postes, c\'est 64.'; if (v.gw6 && g == null) return 'La passerelle IPv6 n\'est pas valable.'; d.v6 = [{ a: B.f6(a), l }]; d.gw6 = g == null ? null : B.f6(g); B.touch(L, d); B.log(L, 'conf6', { d: n }); return null; };
function v6Dialog(app, n) { const d = app.L.D.devs[n], x = (d.v6 || [])[0], v = app.st.form || { ip6: x ? x.a : '', l6: x ? x.l : 64, gw6: d.gw6 || '' }; return `<div class="ipb-modal" role="dialog" aria-modal="true" aria-label="Modifier les paramètres IPv6"><form class="ipb-dlg win" data-do="saveIp6"><header><h3>Modifier les paramètres IP</h3></header><p class="ipb-tog"><b>IPv6</b><span class="on" aria-hidden="true"></span>Activé</p>${field('w-ip6', 'Adresse IP', v.ip6, { name: 'ip6', ph: '2001:db8:a0:10::57' })}${field('w-l6', 'Longueur du préfixe de sous-réseau', v.l6, { name: 'l6' })}${field('w-gw6', 'Passerelle', v.gw6, { name: 'gw6', ph: 'laisser vide si le routeur l\'annonce' })}${app.st.err ? note('ko', app.st.err) : ''}<footer>${btn('Enregistrer', null, { submit: 1, cls: 'pri' })}${btn('Revenir à l\'automatique', 'auto6')}${btn('Annuler', 'close')}</footer></form></div>`; }
Object.assign(postes.def.actions, {
  editIp6(app) { app.st = { modal: 'ip6' }; app.redraw(); foc(app, '#w-ip6'); }, auto6(app) { B.saveIp6(app.L, app.route.split('/')[1], { auto: true }); app.st = {}; app.say('ok', 'IPv6 est revenu à l\'automatique.'); app.redraw(); },
  saveIp6(app, f) { const v = vals(f), e = B.saveIp6(app.L, app.route.split('/')[1], v); if (e) { app.st.err = e; app.st.form = v; } else { app.st = {}; app.say('ok', 'Paramètres IPv6 enregistrés.'); } app.redraw(); },
});

// ================================================================ déclaration
const OUTILS = { calc: ['Calculette', 'https://outils.aurora.local/calculette/', calc, 'adresse', 'calc'], postes: ['Postes à distance', 'https://assistance.aurora.local/postes/', postes, 'liste', 'pc'], plan: ['Plan d\'adressage', 'https://docs.aurora.local/plan-ip/', plan, 'reseaux', 'map'], fiches: ['Demandes', 'https://assistance.aurora.local/suivi/', fiches, 'demandes', 'mail'] };
B.consoles = L => (L.D.outils || Object.keys(OUTILS)).map(id => { const [label, url, mount, p, ic] = OUTILS[id]; const r = L.ui[id + 'R']; return { id, label, url: url + (r ? r.split('/').slice(1).join('/') : p), icon: icon(ic), mount }; });
Object.assign(B, { esc, icon, bitsRow, pas, netOfIp });
})(typeof window !== 'undefined' ? window : globalThis);
