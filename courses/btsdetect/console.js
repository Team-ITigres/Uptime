/* Uptime · Détecter une attaque (BTS SIO SISR) — consoles, cadre commun : icônes, briques d'interface, navigation, et la console
   « Lecteur de trames » (les captures de la sonde, ouvertes dans console-trames.js). Le SIEM est dans console-siem.js, l'atelier
   (règles, rythme) dans console-banc.js, le carnet d'analyse dans console-carnet.js. Tout lit et modifie l'état L partagé avec les terminaux. */
(function (G) {
'use strict';
const X = G.BDT, UI = X.ui = {};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const IC = {
  menu: '<path d="M3 5.500h14M3 10h14M3 14.500h14"/>', loupe: '<circle cx="8.500" cy="8.500" r="5"/><path d="M12.500 12.500L17 17"/>', croix: '<path d="M5 5l10 10M15 5L5 15"/>', plus: '<circle cx="10" cy="10" r="7"/><path d="M10 6.500v7M6.500 10h7"/>', moins: '<circle cx="10" cy="10" r="7"/><path d="M6.500 10h7"/>', droite: '<path d="M7.500 5l5 5-5 5"/>', bas: '<path d="M5 7.500l5 5 5-5"/>', ok: '<path d="M4 10.500l4 4 8-9"/>', warn: '<path d="M10 3l7.500 13.500h-15zM10 8v4M10 14.300v.2"/>', info: '<circle cx="10" cy="10" r="7.200"/><path d="M10 9v5M10 6.200v.2"/>',
  oeil: '<path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><circle cx="10" cy="10" r="2.200"/>', cible: '<circle cx="10" cy="10" r="7"/><circle cx="10" cy="10" r="3"/><path d="M10 1v4M10 15v4M1 10h4M15 10h4"/>', grille: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>', serveur: '<rect x="3" y="3.500" width="14" height="5" rx="1"/><rect x="3" y="11.500" width="14" height="5" rx="1"/><path d="M6 6h.2M6 14h.2"/>', crayon: '<path d="M4 16l1-3.500L13 4.500l2.500 2.500L7.500 15z"/>', fiole: '<path d="M8 3h4M9 3v5l-4.500 7a1.500 1.500 0 0 0 1.300 2.200h8.400a1.500 1.500 0 0 0 1.300-2.200L11 8V3M6.500 12.500h7"/>', liste: '<path d="M7 5h10M7 10h10M7 15h10M3.500 5h.2M3.500 10h.2M3.500 15h.2"/>', matrice: '<path d="M3 3.500h14v13H3zM3 8h14M7.700 3.500v13M12.300 3.500v13"/>', disque: '<path d="M4 3.500h9.500L16.500 6.500v10H4zM7 3.500v4h5v-4M7 16.500v-5h6.500v5"/>', relance: '<path d="M16 10a6 6 0 1 1-1.800-4.300M16.500 3v4h-4"/>', fichier: '<path d="M5 2.500h7l3.500 3.500v11.500H5zM12 2.500V6h3.500"/>', carnet: '<path d="M5 2.500h10.500v15H5zM5 2.500v15M8 6.500h5M8 9.500h5M3.500 6h3M3.500 10h3M3.500 14h3"/>', carte: '<path d="M7.500 4L3 5.500v11L7.500 15l5 1.500L17 15V4l-4.500 1.500zM7.500 4v11M12.500 5.500v11"/>', heure: '<circle cx="10" cy="10" r="7"/><path d="M10 5.500V10l3 2"/>', envoi: '<path d="M17 3L3 9l5.500 2.500L11 17zM17 3l-8.500 8.500"/>', tri: '<path d="M3 4h14l-5.500 6.500V16l-3-1.500v-4z"/>', etoile: '<path d="M10 3l2 4.600 5 .4-3.800 3.300 1.200 4.900L10 13.600l-4.400 2.600 1.200-4.900L3 8l5-.4z"/>',
};
const icon = (n, c = '') => `<svg class="bdt-i ${c}" viewBox="0 0 20 20" aria-hidden="true">${IC[n] || IC.info}</svg>`;
UI.svg = n => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;

// ===================================================================== briques d'interface
const btn = (t, d, o = {}) => `<button type="${o.submit ? 'submit' : 'button'}" class="bdt-b ${o.cls || ''}" ${d ? `data-do="${d}"` : ''} ${o.go ? `data-go="${esc(o.go)}"` : ''} ${o.v != null ? `data-v="${esc(o.v)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.aria ? `aria-label="${esc(o.aria)}" title="${esc(o.aria)}"` : ''}>${o.ic ? icon(o.ic) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const note = (k, t) => `<div class="bdt-note ${k}" role="status">${icon(k === 'ok' ? 'ok' : k === 'info' ? 'info' : 'warn')}<div>${t}</div></div>`;
const panel = (t, corps, o = {}) => `<section class="bdt-pan ${o.cls || ''}">${t ? `<header><h3>${t}</h3>${o.dr || ''}</header>` : ''}<div class="bdt-pb">${corps}</div></section>`;
const table = (h, rows, o = {}) => `<div class="bdt-tw"><table class="bdt-t ${o.cls || ''}"><thead><tr>${h.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr><td colspan="${h.length}" class="bdt-vide">${o.vide || 'Rien à afficher.'}</td></tr>`}</tbody></table></div>`;
const tr = (c, a = '') => `<tr ${a}>${c.map(x => `<td>${x}</td>`).join('')}</tr>`;
const niveau = n => `<span class="bdt-niv ${n >= 12 ? 'n3' : n >= 7 ? 'n2' : 'n1'}">${n}</span>`;
Object.assign(UI, { esc, icon, btn, note, panel, table, tr, niveau });

// ===================================================================== navigation d'une console
// conf = { id, base, home(L), pages: { clé: { html(app, reste), apres?(app, el) } }, act: {…}, frame(app, corps, clé) }
UI.monter = (conf, el, ctx) => {
  const L = ctx.L, app = { el, ctx, L, conf, st: {}, route: null, msg: null, id: conf.id }; let vu = L.ver, fin = null;
  const cle = r => String(r).split('/')[1], url = r => conf.base + String(r).split('/').slice(1).join('/');
  app.draw = () => {
    const [, k, ...reste] = app.route.split('/'), f = document.activeElement, id = f && el.contains(f) ? f.id : null, sel = id && /^(text|search|textarea)$/.test(f.type) ? [f.selectionStart, f.selectionEnd] : null, z = el.querySelector('.bdt-main'), y = z && app.keep ? z.scrollTop : 0; if (fin) { try { fin(); } catch (e) { /* page déjà partie */ } fin = null; }
    el.innerHTML = `<div class="bdt-root ${conf.id}">${conf.frame(app, (app.msg ? note(app.msg[0], app.msg[1]) : '') + conf.pages[k].html(app, reste), k)}</div>`; const m = el.querySelector('.bdt-main'); if (m) m.scrollTop = y; app.keep = false; app.msg = null;
    if (id) { const n = el.querySelector('#' + CSS.escape(id)); if (n) { n.focus({ preventScroll: true }); if (sel) try { n.setSelectionRange(...sel); } catch (e) { /* champ sans sélection */ } } } if (conf.pages[k].apres) fin = conf.pages[k].apres(app, el, reste) || null; if (G.Uptime && G.Uptime.typo) G.Uptime.typo(el);
  };
  const sync = () => { L.ui.route = app.route; L.ui[conf.id] = app.route; };
  app.go = (r, o = {}) => { if (!conf.pages[cle(r)]) return; app.route = r; if (!o.garde) app.st = {}; sync(); X.ev(L, 'page', { c: conf.id, p: r.split('/').slice(1).join('/') }); app.draw(); ctx.setUrl(url(r)); ctx.changed(); vu = L.ver; };
  app.redraw = () => { app.keep = true; sync(); app.draw(); ctx.changed(); vu = L.ver; }; app.dit = (k, t) => { app.msg = [k, t]; };
  const prend = (e, a) => { const b = e.target.closest(`[data-${a}]`); return b && el.contains(b) ? b : null; }, lance = (b, e) => { const f = conf.act[b.dataset.do]; if (f) f(app, b, e); };
  const clic = e => { if (e.target.closest('.bdt-lect')) return; const g = prend(e, 'go'); if (g) { app.go(g.dataset.go); return; } const b = prend(e, 'do'); if (b && !b.disabled && b.tagName !== 'FORM') { e.preventDefault(); lance(b, e); } };
  const envoi = e => { if (e.target.closest('.bdt-lect')) return; e.preventDefault(); if (e.target.dataset.do) lance(e.target, e); }, saisie = e => { const f = e.target.dataset && e.target.dataset.on && conf.act[e.target.dataset.on]; if (f && (e.type === 'change') === (e.target.tagName === 'SELECT' || e.target.type === 'checkbox')) f(app, e.target, e); }, touche = e => { if (e.key === 'Escape' && app.st.menu) { e.stopPropagation(); app.st.menu = false; app.redraw(); } };
  const EV = [['click', clic], ['submit', envoi], ['input', saisie], ['change', saisie], ['keydown', touche]]; EV.forEach(([t, f]) => el.addEventListener(t, f));
  app.route = L.ui[conf.id] && conf.pages[cle(L.ui[conf.id])] ? L.ui[conf.id] : conf.home(L); sync(); app.draw(); ctx.setUrl(url(app.route));
  // un terminal ou une autre console a pu changer l'état : on redessine, sauf pendant une saisie
  const veille = setInterval(() => { if (!el.isConnected || L.ver === vu) return; const f = document.activeElement; if (f && el.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return; vu = L.ver; if (conf.pages[cle(app.route)].fixe) return; app.keep = true; app.draw(); }, 900);
  return { go: r => { if (typeof r === 'string' && r.split('/')[0] === conf.id && conf.pages[cle(r)]) app.go(r); else app.draw(); }, destroy() { clearInterval(veille); if (fin) fin(); EV.forEach(([t, f]) => el.removeEventListener(t, f)); } };
};

// ===================================================================== le lecteur de trames : une capture par onglet de la liste
const { fmt } = X._;
const listeCap = L => { const c = L.spec.captures || ['matin'], H = L.H['srv-sonde01'], O = c.map(n => ({ n, f: n + '.pcap' })); if (H) for (const p in H.fs) { const x = H.fs[p]; if (x.pcap && !/^\/srv\/captures\//.test(p)) O.push({ n: x.pcap, f: p, p }); } return O; };
const tramesDe = (L, c) => { if (!c.p) return X.analyse(c.n); const x = L.H['srv-sonde01'].fs[c.p]; if (!x) return []; if (!x.garde) return X.analyse(x.pcap); const g = new Set(x.garde); return X.analyse(x.pcap).filter(t => g.has(t.n)); };
const TR = {
  id: 'trames', base: 'https://srv-sonde01.aurora-sport.fr/captures/', home: L => 'trames/ouvrir/' + ((L.ui.capture) || (L.spec.capture || (L.spec.captures || ['matin'])[0])), act: {},
  frame: (app, corps) => corps,
  pages: { ouvrir: { fixe: true, html(app, [n]) { const L = app.L, O = listeCap(L), c = O.find(x => x.f.replace(/\W/g, '_') === n) || O.find(x => x.n === n) || O[0], I = X.capInfo(c.n), P = tramesDe(L, c); app.cap = c; L.ui.capture = n;
      return `<div class="bdt-cap"><aside aria-label="Captures"><h2>${icon('fichier')}Captures</h2>${O.map(x => `<button type="button" data-go="trames/ouvrir/${x.p ? x.f.replace(/\W/g, '_') : x.n}" class="${x === c ? 'on' : ''}" ${x === c ? 'aria-current="true"' : ''}><b>${esc(x.f.split('/').pop())}</b><span>${esc(x.p ? 'extrait enregistré' : X.capInfo(x.n).titre)}</span></button>`).join('')}</aside><section><header><div><b>${esc(I.titre)}</b><span>${esc(I.ou)}</span></div><p>${P.length} trames, début à ${fmt.hms(I.d)}</p></header><div class="bdt-capl"></div></section></div>`; },
    apres(app, el) { const L = app.L, c = app.cap, z = el.querySelector('.bdt-capl'), k = 'lec_' + c.f; X.ev(L, 'capture', { n: c.n }); const ui = L.ui[k] = L.ui[k] || {}; const lect = X.lecteur(z, { trames: () => tramesDe(L, c), ui, carte: 'ens19', change: q => { X.ev(L, 'lecteur', { q, n: c.n, f: ui.filtre || '', sel: ui.sel || null, champ: ui.champ || null, flux: ui.flux || null }); app.ctx.changed(); } }); return () => lect.detruire(); } } },
};
UI.trames = TR;

// ===================================================================== les consoles offertes par une mission
const DEF = { trames: { label: 'Lecteur de trames', ic: 'oeil', c: () => TR, url: TR.base }, siem: { label: 'SIEM (Wazuh)', ic: 'cible', c: () => UI.siem, url: 'https://siem.aurora-sport.fr/app/' }, banc: { label: 'Atelier d\'analyse', ic: 'fiole', c: () => UI.banc, url: 'https://srv-sonde01.aurora-sport.fr/analyse/' }, carnet: { label: 'Carnet d\'analyse', ic: 'carnet', c: () => UI.carnet, url: 'https://carnet.aurora-sport.fr/' } };
X.consoles = L => ((L.spec || {}).consoles || []).map(id => { const d = DEF[id]; return { id, label: d.label, url: d.url, icon: UI.svg(d.ic), mount: (el, ctx) => UI.monter(d.c(), el, ctx) }; });
})(typeof window !== 'undefined' ? window : globalThis);
