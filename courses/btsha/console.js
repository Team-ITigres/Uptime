/* Uptime · Tolérer la panne et répartir la charge (BTS SIO SISR) — consoles web, première partie.
   Outils communs (icônes, champs, tableaux, fenêtres, cadre d'une page), page de statistiques de HAProxy 3.0 avec ses
   actions, et site de prêt de matériel vu par un club. Tout lit et modifie l'état L, comme les terminaux. */
(function (G) {
'use strict';
const HA = G.BHA;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const two = n => String(n).padStart(2, '0');

/* ====================================================================== icônes (tracés maison) */
const PATH = {
  dc: 'M2 3h12v3H2zM2 8h12v3H2zM4 4.5h1M4 9.5h1M6 13h4', node: 'M2 4h12v8H2zM4 10h1M7 10h5', vm: 'M2 3h12v8H2zM6 14h4M8 11v3', store: 'M3 4c0-2.4 10-2.4 10 0v8c0 2.4-10 2.4-10 0zM3 4c0 2.4 10 2.4 10 0M3 8c0 2.4 10 2.4 10 0',
  play: 'M5 3l8 5-8 5z', stop: 'M8 2v6M4.5 4.5a5 5 0 1 0 7 0', term: 'M2 3h12v10H2zM4 6l2 2-2 2M8 10h4', more: 'M4 8h.1M8 8h.1M12 8h.1', help: 'M8 2a6 6 0 1 0 .1 0M6.3 6.2C6.6 4 10 4.4 9.6 6.6 9.4 7.8 8 7.8 8 9.4M8 11.6h.1', search: 'M7 2.5a4.5 4.5 0 1 0 .1 0M10.5 10.5L14 14', book: 'M3 3h4l1 1 1-1h4v10H9l-1 1-1-1H3zM8 4v9', gear: 'M8 5.5a2.5 2.5 0 1 0 .1 0M8 2v2M8 12v2M2 8h2M12 8h2M3.8 3.8l1.4 1.4M10.8 10.8l1.4 1.4M12.2 3.8l-1.4 1.4M5.2 10.8l-1.4 1.4',
  note: 'M3 2h10v12H3zM5 5h6M5 8h6M5 11h3', list: 'M3 4h10M3 8h10M3 12h10', user: 'M8 2.5a2.8 2.8 0 1 0 .1 0M2.8 14c.4-6 10-6 10.4 0', net: 'M6 2h4v3H6zM2 11h4v3H2zM10 11h4v3h-4zM8 5v3M4 11V8h8v3', disk: 'M2 4h12v8H2zM10.5 9.5h1', save: 'M3 2h8l2 2v10H3zM5 2v4h5V2M5 14V9h6v5', plus: 'M8 3v10M3 8h10', x: 'M4 4l8 8M12 4l-8 8', chev: 'M4 6l4 4 4-4', cpu: 'M4 4h8v8H4zM6 2v2M10 2v2M6 12v2M10 12v2M2 6h2M2 10h2M12 6h2M12 10h2', ram: 'M2 5h12v6H2zM4 11v2M7 11v2M10 11v2M12.5 11v2M5 7v2M8 7v2M11 7v2', shield: 'M8 2l5 2v4c0 3.5-2.5 5-5 6-2.5-1-5-2.5-5-6V4z', refresh: 'M13 8a5 5 0 1 1-1.5-3.6M13 2v3h-3', heart: 'M8 13.5C1 9 2 3.500 5.200 3.500 7 3.500 8 5.500 8 5.500s1-2 2.800-2c3.200 0 4.200 5.500-2.800 10z', send: 'M2 8h9M8 5l3 3-3 3M13 3v10', copy: 'M5 5h8v9H5zM3 11V2h8', link: 'M6.500 9.500l3-3M7 5l2-2a2.800 2.800 0 0 1 4 4l-2 2M9 11l-2 2a2.800 2.800 0 0 1-4-4l2-2', plug: 'M5 2v4M11 2v4M3.500 6h9v2a4.500 4.500 0 0 1-9 0zM8 12.500V15', map: 'M8 2v3M3 8h10M3 8v3M13 8v3M8 5v6M1.500 11h3v3h-3zM6.500 11h3v3h-3zM11.500 11h3v3h-3z', clock: 'M8 2a6 6 0 1 0 .1 0M8 5v3.500l2.500 1.500',
};
const ic = (n, c) => `<svg class="bha-i ${c || ''}" viewBox="0 0 16 16" aria-hidden="true"><path d="${PATH[n] || PATH.list}"/></svg>`;

/* ====================================================================== champs, tableaux, boutons */
let uid = 0;
const F = {
  row: (l, inner, id, hint) => `<div class="bha-f"><label${id ? ` for="${id}"` : ''}>${l} :</label><div>${inner}${hint ? `<small>${hint}</small>` : ''}</div></div>`,
  text: (n, l, v, o = {}) => { const id = 'bhaf' + (++uid); return F.row(l, `<input id="${id}" name="${n}" type="${o.type || 'text'}" value="${esc(v)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.min != null ? ` min="${o.min}"` : ''}${o.max != null ? ` max="${o.max}"` : ''}${o.off ? ' disabled' : ''} autocomplete="off" spellcheck="false">`, id, o.hint); },
  sel: (n, l, v, list, o = {}) => { const id = 'bhaf' + (++uid); return F.row(l, `<select id="${id}" name="${n}"${o.off ? ' disabled' : ''}>${list.map(x => { const [k, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`, id, o.hint); },
  chk: (n, l, v, o = {}) => { const id = 'bhaf' + (++uid); return F.row(l, `<input id="${id}" name="${n}" type="checkbox"${v ? ' checked' : ''}${o.off ? ' disabled' : ''}>`, id, o.hint); },
  read(el) { const o = {}; el.querySelectorAll('[name]').forEach(i => { o[i.name] = i.type === 'checkbox' ? i.checked : i.value.trim(); }); return o; },
};
const grid = (heads, rows, o = {}) => `<div class="bha-gridw"><table class="bha-grid${o.sel ? ' sel' : ''}"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr${r.cls ? ` class="${r.cls}"` : ''}${r.at ? ' ' + r.at : ''}>${(r.c || r).map(c => `<td>${c == null ? '' : c}</td>`).join('')}</tr>`).join('') : `<tr class="empty"><td colspan="${heads.length}">${o.empty || 'Aucune donnée'}</td></tr>`}</tbody></table></div>`;
const btn = (x, t, o = {}) => `<button type="button" class="bha-b${o.cls ? ' ' + o.cls : ''}" data-x="${x}"${o.off ? ' disabled' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}<span>${t}</span></button>`;
const menuB = (id, t, items, o = {}) => `<div class="bha-mb"><button type="button" class="bha-b" data-menu="${id}" aria-haspopup="true" aria-expanded="false"${o.off ? ' disabled' : ''}>${o.i ? ic(o.i) : ''}<span>${t}</span>${ic('chev', 'c')}</button><div class="bha-menu" data-for="${id}" hidden>${items.map(i => `<button type="button" data-x="${i[0]}"${i[2] ? ' disabled' : ''}>${i[3] ? ic(i[3]) : ''}${i[1]}</button>`).join('')}</div></div>`;
const meter = (l, i, v, txt) => `<div class="bha-meter"><div><span>${ic(i)}${l}</span><b>${txt}</b></div><div class="bha-bar" role="img" aria-label="${esc(l)} : ${esc(txt)}"><i class="${v > 0.9 ? 'crit' : v > 0.75 ? 'warn' : ''}" style="width:${Math.max(1, Math.min(100, v * 100)).toFixed(1)}%"></i></div></div>`;
const kv = (l, i, v) => `<div class="bha-kv"><span>${ic(i)}${l}</span><b>${v}</b></div>`;
const later = (i, t, x) => `<div class="bha-later">${ic(i)}<h3>${t}</h3><p>${x}</p></div>`;
const stampOf = (L, t) => { const d = new Date((L.t0 + t + 3600) * 1000); return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; };
const secs = s => s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${two(s % 60)} s`;

/* ====================================================================== cadre commun d'une console
   def = { id, cls, html, paint(q), url(route), stamp(), act: {}, first, onGo } ; les routes sont préfixées par la console,
   car toutes les consoles d'une mission partagent L.ui.route. */
function frame(el, ctx, build) {
  const L = ctx.L; el.innerHTML = '<div class="bha-root"></div>'; const root = el.firstElementChild; let alive = true, dlg = null, sig = '';
  const K = { L, ctx, root, q: s => root.querySelector(s), U: { pick: null }, api: HA };
  const D = build(K); const key = 'r_' + D.id; let route = L.ui[key] || D.first;
  root.innerHTML = D.html + '<div class="bha-layer"></div>'; if (D.cls) root.classList.add(D.cls);
  K.route = () => route;
  K.go = (r, silent) => { route = r; K.U.pick = null; L.ui[key] = r; L.ui.route = D.id + ':' + r; if (D.onGo) D.onGo(r); if (!silent) ctx.setUrl(D.url(r)); K.paint(); ctx.changed(); };
  K.paint = () => { if (!alive) return; D.paint(route); sig = D.stamp(); };
  K.done = () => { K.paint(); ctx.changed(); };
  K.close = () => { K.q('.bha-layer').innerHTML = ''; const l = dlg && dlg.last; dlg = null; if (l && l.isConnected) l.focus(); };
  K.open = o => { K.close(); dlg = o; o.last = document.activeElement; K.q('.bha-layer').innerHTML = `<div class="bha-mask"></div><form class="bha-dlg${o.wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(o.title)}" novalidate><header><b>${o.title}</b><button type="button" class="bha-ib" data-x="close" aria-label="Fermer">${ic('x')}</button></header><div class="bha-db">${o.body}</div><p class="bha-err" role="alert" hidden></p><footer><span class="bha-sp"></span>${o.cancel ? `<button type="button" class="bha-b" data-x="close">${o.cancel}</button>` : ''}<button type="submit" class="bha-b prim${o.danger ? ' danger' : ''}">${o.ok || 'OK'}</button></footer></form>`; const f = K.q('.bha-dlg'); f.addEventListener('submit', e => { e.preventDefault(); o.on ? o.on(F.read(f), f) : K.close(); }); const x = f.querySelector('input:not([disabled]),select,footer button[type=submit]'); if (x) setTimeout(() => x.focus(), 30); };
  K.fail = (t, aide) => { const p = K.q('.bha-err'); if (!p) return K.open({ title: 'Erreur', body: `<div class="bha-msg">${ic('x')}<div><pre>${esc(t)}</pre>${aide ? `<p class="bha-aide2">${esc(aide)}</p>` : ''}</div></div>`, on: K.close }); p.hidden = false; p.innerHTML = `${esc(t)}${aide ? `<span>${esc(aide)}</span>` : ''}`; };
  K.confirm = (msg, fn, danger) => K.open({ title: 'Confirmation', body: `<div class="bha-msg">${ic('help')}<p>${msg}</p></div>`, ok: 'Oui', cancel: 'Non', danger, on: () => { K.close(); fn(); } });
  const menus = keep => root.querySelectorAll('.bha-menu').forEach(m => { if (m !== keep) { m.hidden = true; const b = root.querySelector(`[data-menu="${m.dataset.for}"]`); if (b) b.setAttribute('aria-expanded', 'false'); } });
  root.addEventListener('click', e => {
    if (e.target.closest('.bha-mask')) return K.close();
    const m = e.target.closest('[data-menu]'); if (m) { const p = root.querySelector(`.bha-menu[data-for="${m.dataset.menu}"]`), op = p.hidden; menus(p); p.hidden = !op; m.setAttribute('aria-expanded', String(op)); if (op) { const f = p.querySelector('button:not([disabled])'); if (f) f.focus(); } return; } menus(null);
    const x = e.target.closest('[data-x]'); if (x) { if (x.disabled) return; const [a, ...v] = x.dataset.x.split(':'); if (a === 'close') return K.close(); if (D.act[a]) D.act[a](v.join(':'), x); return; }
    const g = e.target.closest('[data-go]'); if (g) { root.classList.remove('bha-open'); return K.go(g.dataset.go); }
    const p = e.target.closest('[data-pick]'); if (p) { K.U.pick = p.dataset.pick; K.paint(); const r = [...root.querySelectorAll('[data-pick]')].find(z => z.dataset.pick === K.U.pick); if (r) r.focus(); }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (dlg) { e.stopPropagation(); K.close(); } else menus(null); return; }
    const r = e.target.closest && e.target.closest('tr[tabindex]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); r.click(); } if (r && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const n = e.key === 'ArrowDown' ? r.nextElementSibling : r.previousElementSibling; if (n) n.focus(); }
    if (dlg && e.key === 'Tab') { const f = [...K.q('.bha-dlg').querySelectorAll('button,input,select')].filter(z => !z.disabled); if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
  });
  if (D.wire) D.wire();
  // l'état change aussi depuis les terminaux et avec le temps : on relit une fois par seconde, sans déranger une saisie
  const tick = setInterval(() => { if (!alive || dlg || !root.isConnected || root.querySelector('.bha-menu:not([hidden])')) return; const a = document.activeElement; if (a && root.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return; if (sig !== D.stamp()) K.paint(); }, 1000);
  L.ui.route = D.id + ':' + route; if (D.onGo) D.onGo(route); K.paint(); ctx.setUrl(D.url(route));
  return { go: r => { const [p, ...z] = String(r).split(':'); K.go(p === D.id ? z.join(':') : route, true); }, destroy() { alive = false; clearInterval(tick); if (D.destroy) D.destroy(); } };
}
HA.ui = { esc, ic, F, grid, btn, menuB, meter, kv, later, frame, stampOf, secs, two };

/* ====================================================================== page de statistiques de HAProxy */
const CLS = s => s === 'OPEN' ? 'open' : /^UP \d/.test(s) ? 'goingdown' : /^UP/.test(s) ? 'up' : /^DOWN \d/.test(s) ? 'goingup' : s === 'DOWN' ? 'down' : s === 'MAINT' ? 'maint' : s === 'DRAIN' ? 'drain' : s === 'no check' ? 'nocheck' : '';
const num = n => String(n == null ? '' : n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const dur = s => { s = Math.max(0, Math.round(s)); return s >= 86400 ? `${Math.floor(s / 86400)}d${Math.floor(s % 86400 / 3600)}h` : s >= 3600 ? `${Math.floor(s / 3600)}h${Math.floor(s % 3600 / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m${s % 60}s` : `${s}s`; };
const TIP = { Cur: 'En ce moment', Max: 'Le plus haut atteint', Limit: 'Le maximum permis', Total: 'Depuis le démarrage', LbTot: 'Combien de fois la répartition a choisi ce serveur', Last: 'Temps depuis la dernière visite', LastChk: 'Résultat du dernier contrôle de santé', Wght: 'Poids : part des visites reçue', Act: 'Serveur actif', Bck: 'Serveur de secours', Chk: 'Contrôles ratés', Dwn: 'Nombre de fois où il est tombé', Dwntme: 'Temps total passé hors service' };
const th = (t, s = '') => `<th${s}${TIP[t] ? ` title="${TIP[t]}"` : ''}>${t}</th>`;
const HEAD = adm => `<tr class="t"><th rowspan="2" colspan="${adm ? 2 : 1}"></th><th colspan="3">Queue</th><th colspan="3">Session rate</th><th colspan="6">Sessions</th><th colspan="2">Bytes</th><th colspan="2">Denied</th><th colspan="3">Errors</th><th colspan="2">Warnings</th><th colspan="9">Server</th></tr><tr class="t">${['Cur', 'Max', 'Limit', 'Cur', 'Max', 'Limit', 'Cur', 'Max', 'Limit', 'Total', 'LbTot', 'Last', 'In', 'Out', 'Req', 'Resp', 'Req', 'Conn', 'Resp', 'Retr', 'Redis', 'Status', 'LastChk', 'Wght', 'Act', 'Bck', 'Chk', 'Dwn', 'Dwntme', 'Thrtle'].map(x => th(x)).join('')}</tr>`;
// opts.rows : lignes toutes faites (mini-jeu) ; sinon lignes calculées par le modèle
HA.statsTable = (name, rows, adm, picked) => {
  const cell = (r, f) => `<td>${f == null ? '' : f}</td>`;
  const line = r => { const fe = r.type === 0, be = r.type === 1, sv = r.type === 2, rate = r.rate != null ? r.rate : Math.round((r.scur || 0) / 1.6); return `<tr class="${fe ? 'frontend' : be ? 'backend' : 's-' + CLS(r.status)}">${adm ? `<td class="ck">${sv ? `<input type="checkbox" data-srv="${esc(name + '/' + r.sv)}" aria-label="Choisir ${esc(r.sv)}"${picked && picked.has(name + '/' + r.sv) ? ' checked' : ''}>` : ''}</td>` : ''}<td class="n">${fe ? 'Frontend' : be ? 'Backend' : esc(r.sv)}</td>${[fe ? '' : 0, fe ? '' : 0, sv ? '-' : '', rate, Math.max(rate, 14), fe ? '-' : '', r.scur, r.smax, fe ? num(r.slim) : sv ? '-' : num(26212), num(r.stot), fe ? '' : num(r.lbtot == null ? r.stot : r.lbtot), fe ? '' : r.last || (r.scur ? '0s' : '?'), num(r.stot * 412), num(r.stot * 2843), 0, 0, fe ? 0 : '', fe ? '' : r.econ || 0, fe ? '' : r.eresp || 0, fe ? '' : 0, fe ? '' : 0].map(x => cell(r, x)).join('')}<td class="st">${fe ? 'OPEN' : `${r.lastchg != null ? dur(r.lastchg) + ' ' : ''}${r.status}`}</td><td class="lc">${sv ? esc(r.lc != null ? r.lc : HA.chkStr(r.s)) : ''}</td>${[fe ? '' : `${r.weight}/${r.weight}`, fe ? '' : sv ? (r.act ? 'Y' : '-') : r.act, fe ? '' : sv ? (r.bck ? 'Y' : '-') : r.bck || 0, sv ? r.chkfail || 0 : '', fe ? '' : r.chkdown || 0, fe ? '' : dur(r.downtime || 0), sv ? '-' : ''].map(x => cell(r, x)).join('')}</tr>`; };
  return `<table class="bha-stp-t"><caption><span>${esc(name)}</span></caption><thead>${HEAD(adm)}</thead><tbody>${rows.map(line).join('')}</tbody></table>`;
};
HA.statsLegend = '<table class="bha-stp-lg"><tr><td class="s-up"></td><td>active UP</td><td class="s-goingdown"></td><td>active UP, going down</td></tr><tr><td class="s-goingup"></td><td>active DOWN, going up</td><td class="s-down"></td><td>active or backup DOWN</td></tr><tr><td class="s-nocheck"></td><td>not checked</td><td class="s-maint"></td><td>active or backup DOWN for maintenance (MAINT)</td></tr><tr><td class="s-drain"></td><td>active or backup SOFT STOPPED for maintenance</td><td></td><td></td></tr></table><p>Note: "NOLB"/"DRAIN" = UP with load-balancing disabled.</p>';
// traduction de la colonne LastChk : code → [ce que HAProxy a vu, où chercher]
HA.CHK = {
  L4OK: ['La porte s\'ouvre', 'HAProxy a seulement vérifié que le port répond. L\'application derrière peut être en panne sans que cela se voie.'],
  L7OK: ['La page de santé répond bien', 'La demande a traversé le serveur web et l\'application, et le code reçu était celui attendu.'],
  L4CON: ['La porte est fermée', 'La machine est allumée, mais aucun programme n\'écoute sur ce port. Regarde le service web de ce serveur.'],
  L4TOUT: ['Personne ne répond', 'Aucune réponse dans le délai : machine éteinte, figée, ou coupée du réseau.'],
  L7STS: ['Une réponse, mais pas la bonne', 'Le serveur web répond avec un code d\'erreur. 502 : l\'application est arrêtée. 503 : elle dit qu\'il lui manque quelque chose, souvent la base.'],
  L7TOUT: ['Trop lent', 'La connexion s\'ouvre, mais la page de santé n\'arrive pas à temps. Serveur surchargé, ou base très lente.'],
  INI: ['Pas encore contrôlé', 'HAProxy vient de démarrer ou d\'être rechargé. Le premier contrôle arrive dans la seconde.'],
};
const LIRE = [['Frontend', 'La porte d\'entrée : tout ce qui arrive.'], ['Backend', 'Le total du groupe de serveurs.'], ['Sessions, Cur', 'Les visites en cours, à l\'instant. C\'est la colonne à surveiller quand on vide un serveur.'], ['Status', 'UP : en service. DOWN : retiré. DRAIN : plus de nouveaux visiteurs. MAINT : mis de côté par quelqu\'un.'], ['UP 2/3', 'Encore en service, mais un contrôle vient d\'échouer. Au troisième échec, il sort.'], ['LastChk', 'Ce que le dernier contrôle a vu. Clique une de ces cases dans le tableau : elle est traduite ici.'], ['Dwn, Dwntme', 'Combien de fois il est tombé, et combien de temps au total. Un serveur qui tombe souvent mérite une enquête.']];
const ACTIONS = [['', ''], ['ready', 'Set state to READY'], ['drain', 'Set state to DRAIN'], ['maint', 'Set state to MAINT'], ['dhlth', 'Health: disable checks'], ['ehlth', 'Health: enable checks'], ['hrunn', 'Health: force UP'], ['hnolb', 'Health: force NOLB'], ['hdown', 'Health: force DOWN'], ['shutdown', 'Kill Sessions']];
const noSite = (u, why) => `<div class="bha-nosite">${ic('link')}<h2>Ce site est inaccessible</h2><p>${why}</p><code>${u}</code></div>`;

function mountStats(el, ctx) {
  return frame(el, ctx, K => {
    const { L, q } = K, pick = new Set(); let msg = '', hide = false, trad = null, help = false;
    const lbs = () => HA.LBS.filter(n => L.H[n]);
    const set = (n, id, st) => { const S = HA.engine.session(L, n), r = HA.engine.exec(S, `echo "set server ${id} state ${st}" | socat stdio /run/haproxy/admin.sock`); return r; };
    return {
      id: 'stats', first: 'srv-lb01', cls: 'bha-stats',
      html: '<nav class="bha-fav" aria-label="Favoris"></nav><div class="bha-stp" tabindex="0"></div><aside class="bha-lire"></aside>',
      url: r => `http://${HA.HOSTS[r].ip}:8404/stats`,
      stamp: () => String(L.t) + pick.size + L.H[K.route()].alive,
      onGo: r => { pick.clear(); msg = ''; HA.emit(L, 'statsview', { host: r }); },
      paint(r) {
        q('.bha-fav').innerHTML = `<span>Favoris</span>${lbs().map(n => `<button type="button" data-go="${n}" class="${n === r ? 'on' : ''}">${ic('book')}${n}</button>`).join('')}`; q('.bha-lire').innerHTML = `<button type="button" data-x="lire" aria-expanded="${help}">${ic('help')}<span>Lire cette page, en français</span>${ic('chev', 'c' + (help ? '' : ' up'))}</button>${help ? `<div>${trad ? `<p class="t" role="status"><code>${esc(trad.raw)}</code> <b>${trad.t[0]}.</b> ${trad.t[1]}</p>` : ''}<dl>${LIRE.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>` : ''}`;
        const h = L.H[r], hap = h && HA.hapUp(L, r) ? h.hap : null, pg = q('.bha-stp'), sx = pg.scrollLeft, sy = pg.scrollTop; const sp = hap && Object.values(hap.cfg.px).find(p => p.stats && p.stats.enable && p.binds.some(b => b.port === 8404));
        if (!sp) { pg.innerHTML = noSite(`${HA.HOSTS[r].ip}:8404`, !h || !h.up ? `${r} ne répond pas : la machine est éteinte, ou coupée du réseau.` : !hap ? `${r} répond, mais HAProxy est arrêté : la connexion est refusée.` : 'HAProxy tourne, mais sa configuration ne publie pas de page de statistiques.'); return; }
        const adm = !!sp.stats.admin, all = HA.statRows(L, r), up = L.t - hap.since;
        pg.innerHTML = `<h1><a>HAProxy version ${HA.VER.hap}, released 2025/06/09</a></h1><h2>Statistics Report for pid ${hap.pid} on ${esc(r)}</h2>${msg ? `<p class="bha-stp-msg ${msg[0]}">${msg[1]}</p>` : ''}
<div class="bha-stp-inf"><div><h3>&gt; General process information</h3><p><b>pid =</b> ${hap.pid} (process #1, nbproc = 1, nbthread = 2)<br><b>uptime =</b> ${Math.floor(up / 86400)}d ${Math.floor(up % 86400 / 3600)}h${two(Math.floor(up % 3600 / 60))}m${two(Math.round(up % 60))}s; warnings = 0<br><b>system limits:</b> memmax = unlimited; ulimit-n = 524315<br><b>maxsock =</b> 524315; <b>maxconn =</b> 262118; <b>reached =</b> 0; <b>maxpipes =</b> 0<br>current conns = ${Object.values(hap.srv).reduce((a, s) => a + s.scur, 0) + 3}; current pipes = 0/0; conn rate = ${L.traffic.rate}/sec<br>Running tasks: 0/31 (0 niced); idle = 99 %</p></div><div class="bha-stp-leg">${HA.statsLegend}</div><div><p>Display option:</p><ul><li>Scope : <i>${esc(L.ui.scope || '.')}</i></li><li><button type="button" data-x="hide">${hide ? "Show all servers" : "Hide 'DOWN' servers"}</button></li><li><button type="button" data-x="now">Refresh now</button></li><li><button type="button" data-x="csv">CSV export</button></li></ul></div></div>
${hap.cfg.order.map(n => { const rows = all.filter(x => x.px === n && !(hide && x.type === 2 && /DOWN|MAINT/.test(x.status))); return `<div class="bha-stp-w">${HA.statsTable(n, rows, adm && rows.some(x => x.type === 2), pick)}${adm && rows.some(x => x.type === 2) ? `<div class="bha-stp-act">Choose the action to perform on the checked servers : <select data-act="${n}" aria-label="Action">${ACTIONS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select> <button type="button" data-x="apply:${n}">Apply</button></div>` : ''}</div>`; }).join('')}`;
        pg.scrollLeft = sx; pg.scrollTop = sy;
      },
      act: {
        lire: () => { help = !help; trad = null; K.paint(); }, hide: () => { hide = !hide; K.paint(); }, now: () => K.paint(),
        csv: () => K.open({ title: 'stats;csv', wide: true, body: `<pre class="bha-out">${esc(HA.statCsv(L, K.route()).split('\n').map(l => l.split(',').slice(0, 20).join(',')).join('\n'))}</pre>`, on: K.close }),
        apply: n => {
          const v = (q(`[data-act="${n}"]`) || {}).value, ids = [...pick].filter(x => x.startsWith(n + '/')), r = K.route(), hap = L.H[r].hap;
          if (!v || !ids.length) { msg = ['ko', '[X] Nothing has changed.']; return K.done(); }
          for (const id of ids) { const s = hap.srv[id]; if (!s) continue; if (['ready', 'drain', 'maint'].includes(v)) set(r, id, v); else if (v === 'dhlth') s.chkOff = true; else if (v === 'ehlth') { s.chkOff = false; s.next = L.t; } else if (v === 'hdown') { s.op = 'DOWN'; s.lastchg = L.t; s.okc = 0; } else if (v === 'hrunn') { s.op = 'UP'; s.koc = 0; s.lastchg = L.t; } else if (v === 'shutdown') { L.traffic.err += s.scur; s.scur = 0; } }
          msg = ['ok', '[X] Action processed successfully.']; pick.clear(); K.done();
        },
      },
      wire() { K.root.addEventListener('change', e => { const c = e.target.closest('[data-srv]'); if (c) { c.checked ? pick.add(c.dataset.srv) : pick.delete(c.dataset.srv); c.blur(); } }); q('.bha-stp').addEventListener('click', e => { const c = e.target.closest('td.lc'); if (!c || !c.textContent.trim()) return; const raw = c.textContent.trim(), k = raw.replace(/^\* /, '').match(/^[A-Z0-9]+/); if (!k || !HA.CHK[k[0]]) return; trad = { raw, t: HA.CHK[k[0]] }; help = true; HA.emit(L, 'traduit', { chk: k[0] }); K.done(); }); },
    };
  });
}

/* ====================================================================== le site de prêt, vu par un club */
const CLUBS = ['Handball Sud', 'Aviron 1904', 'Basket Est', 'Escrime Club', 'Judo Port'];
function mountSite(el, ctx) {
  return frame(el, ctx, K => {
    const { L, q } = K; let last = null, toast = '', count = {}, cart = null;
    const readCart = r => { try { cart = JSON.parse(r.body); } catch (e) { cart = null; } HA.emit(L, 'panier', { n: cart ? cart.panier.length : -1, server: cart && cart.serveur }); return r; };
    const jar = () => L.ui.jar || (L.ui.jar = {}), base = () => (L.n >= 4 ? 'https://' : 'http://') + HA.NAME;
    const cks = () => { const c = Object.assign({}, jar()); if (L.ui.nock) delete c.SERVEUR; return c; };
    const visit = (path = '/', method = 'GET', cookies = true) => { const r = HA.httpRequest(L, 'poste-adm', base() + path, { method, cookies: cookies ? cks() : {} }); if (cookies) for (const c of (r.hdrs || []).filter(h => HA.lc(h[0]) === 'set-cookie')) { const m = c[1].match(/^(\w+)=([^;]+)/); jar()[m[1]] = m[2]; } const srv = r.srvHost || r.server || null; HA.emit(L, 'site', { code: r.code || 0, server: srv, path, method, lect: /onsultation seule|suspendues/.test(r.body || '') }); return Object.assign(r, { srv }); };
    const err = r => r.err ? noSite(HA.NAME, r.err === 'timeout' ? 'Le serveur met trop de temps à répondre. Il est peut-être éteint.' : 'La connexion a été refusée. La machine répond, mais aucun programme ne l\'attend.') : `<div class="bha-nosite plain"><h2>${r.code} ${esc(HA.HTTP_TXT[r.code] || '')}</h2><p>${r.code === 503 ? 'Le service ne peut pas répondre pour le moment.' : 'Le serveur web n\'a pas trouvé l\'application derrière lui.'}</p><code>${esc((r.body || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120))}</code></div>`;
    return {
      id: 'site', first: '/', cls: 'bha-siteroot', html: '<div class="bha-site"></div><aside class="bha-clubs" aria-label="Essais du service informatique"></aside>',
      url: r => base() + r, stamp: () => (last && last.srv ? '' : 'x') + HA.service(L).st + L.n,
      onGo: () => { last = visit(); toast = ''; },
      paint() {
        const S = HA.service(L); if (!last || (last.shown && last.shown !== S.st)) last = visit(); last.shown = S.st; const r = last, lect = /onsultation seule/.test(r.body || '');
        q('.bha-site').innerHTML = r.err || r.code >= 500 ? err(r) : `<header><b>Prêt de matériel</b><span>Aurora Sport</span><i class="bha-sp"></i><span>${CLUBS[L.n % 5]}</span></header>${lect ? '<p class="bha-lect" role="status"><b>Consultation seule.</b> Les réservations sont suspendues un moment. Vous pouvez regarder ce qui est libre ; pour une urgence, appelez Léa au 41 07.</p>' : ''}${toast ? `<p class="bha-toast ${toast[0]}" role="status">${toast[1]}</p>` : ''}<ul>${HA.OBJETS.map(([n, s], i) => `<li><span class="bha-obj o${i}" aria-hidden="true"></span><div><b>${n}</b><small>${s === 'disponible' ? 'Disponible' : 'Déjà prêté'}</small></div><button type="button" class="lite" data-x="add:${i}"${s !== 'disponible' ? ' disabled' : ''}>Au panier</button><button type="button" data-x="res:${i}"${s !== 'disponible' || lect ? ' disabled' : ''}>Réserver</button></li>`).join('')}</ul><section class="bha-cart"><h3>Mon panier</h3>${cart && cart.panier.length ? `<p>${cart.panier.map(i => HA.OBJETS[i][0]).join(', ')}</p>` : '<p class="v">Vide</p>'}<small>${cart ? `Gardé dans la mémoire de ${esc(cart.serveur)}` : 'Ajoute un objet pour commencer.'}</small><button type="button" class="lite" data-x="see">Rouvrir mon panier</button></section><footer>Page servie par <b>${esc(r.srv || '?')}</b></footer>`;
        const tot = Object.values(count).reduce((a, b) => a + b, 0), jv = jar().SERVEUR;
        q('.bha-clubs').innerHTML = `<h3>Essais du service informatique</h3><p>Chaque club est un visiteur différent, sans cookie.</p><div class="bha-tb0">${btn('one', 'Recharger la page', { i: 'refresh' })}${btn('ten', 'Dix clubs arrivent', { i: 'user' })}${btn('zero', 'Remettre à zéro', { off: !tot })}</div><div class="bha-bars">${Object.entries(count).sort().map(([k, v]) => `<div><span>${esc(k)}</span><i class="${/^(5|erreur|000)/.test(k) ? 'ko' : ''}" style="width:${v / Math.max(1, tot) * 100}%"></i><b>${v}</b></div>`).join('') || '<small>Aucune visite comptée.</small>'}</div><label class="bha-nock"><input type="checkbox" data-nock${L.ui.nock ? ' checked' : ''}> Mon navigateur refuse le cookie du répartiteur</label>${jv && !L.ui.nock ? `<p class="bha-ck">Ton navigateur garde le cookie <code>SERVEUR=${esc(jv)}</code>. ${btn('cook', 'L\'oublier')}</p>` : ''}`;
      },
      act: {
        add: i => { const r = readCart(visit('/panier/' + i, 'POST')); toast = r.code === 200 ? ['ok', `${HA.OBJETS[+i][0]} ajouté au panier.`] : ['ko', 'Ajout impossible.']; K.done(); },
        see: () => { readCart(visit('/panier')); toast = ''; K.done(); },
        one: () => { last = visit(); toast = ''; K.done(); },
        ten: () => { for (let i = 0; i < 10; i++) { const r = visit('/', 'GET', false), k = r.err ? 'erreur, pas de réponse' : r.code >= 500 ? `${r.code}` : r.srv; count[k] = (count[k] || 0) + 1; } HA.emit(L, 'dix', { count: Object.assign({}, count) }); K.done(); },
        zero: () => { count = {}; K.paint(); }, cook: () => { L.ui.jar = {}; cart = null; last = visit(); K.done(); },
        res: i => { const r = visit('/prets', 'POST'); toast = r.code === 201 ? ['ok', `<b>Réservé.</b> ${HA.OBJETS[+i][0]} vous attend au guichet.`] : ['ko', '<b>Réservation impossible.</b> Réessayez dans un moment.']; last = visit(); K.done(); },
      },
      wire() { K.root.addEventListener('change', e => { if (!e.target.matches('[data-nock]')) return; L.ui.nock = e.target.checked; HA.emit(L, 'nock', { on: L.ui.nock }); e.target.blur(); K.done(); }); },
    };
  });
}
HA.mounts = { stats: ['Statistics Report for HAProxy', 'http://10.20.10.31:8404/stats', 'browser', mountStats], site: ['Prêt de matériel, Aurora', 'https://' + HA.NAME + '/', 'browser', mountSite] };
HA.consoles = L => { const spec = (HA.labs || []).find(l => l.id === L.spec); return (spec ? spec.consoles : Object.keys(HA.mounts)).filter(id => HA.mounts[id]).map(id => { const m = HA.mounts[id]; return { id, label: m[0], url: m[1], icon: m[2], mount: m[3] }; }); };
})(typeof window !== 'undefined' ? window : globalThis);
