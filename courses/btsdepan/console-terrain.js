/* Uptime · Dépanner (BTS SIO SISR) — seconde console, « Sur place » : ce que voit l'utilisateur, et la baie de brassage.
   L'écran du poste demande vraiment la page à travers l'infrastructure simulée : le message d'erreur du navigateur dépend du maillon cassé.
   La baie montre les voyants réels des ports ; on peut y débrancher et rebrancher un câble. Classes .bdpt- (course.css). */
(function (G) {
'use strict';
const X = G.BDP, N = X.net, UI = X.con, TR = X.terrain = {}; const { esc, ic } = UI.c;

// ===================================================================== opérations sur les câbles
const lien = (L, n) => L.N.links.find(l => l.a[0] === n);
TR.cable = (L, n, port) => { // port : null pour débrancher, sinon « switch|port »
  const l = lien(L, n); if (!l) return 'Cette machine n\'a pas de câble ici.'; const av = N.upMap(L);
  if (!port) { if (l.off) return 'Le câble est déjà débranché.'; l.off = true; } else { const [sw, p] = port.split('|'), pris = L.N.links.find(x => x !== l && !x.off && ((x.a[0] === sw && x.a[1] === p) || (x.b[0] === sw && x.b[1] === p))); if (pris) return `Le port ${p} est déjà occupé.`; l.b = [sw, p]; delete l.off; }
  N.suivi(L, av); X.ev(L, 'cable', { n, port: port || null }); L.now += 60e3; return null;
};
TR.libres = (L, sw) => Object.keys(L.N.D[sw].ifs).filter(p => p.startsWith('Gi') && !N.peer(L, sw, p));

// ===================================================================== le navigateur d'un poste
const SITES = [['https://billetterie.aurora-sport.fr/', 'Billetterie'], ['https://intranet.aurora-sport.fr/', 'Intranet'], ['https://www.example.com/', 'Site extérieur']];
TR.visite = (L, n, url) => {
  const W = L.W[n], c = X.winConf(L, W), host = (/^https?:\/\/([^/:]+)/.exec(url) || [0, ''])[1]; let dns = null, r;
  if (c.src === 'media' || c.src === 'apipa') r = { e: 'ERR_INTERNET_DISCONNECTED', t: 'Vous n\'êtes pas connecté', d: ['Vérifiez les câbles réseau, le modem et le routeur', 'Reconnectez-vous au réseau'] };
  else {
    const x = X.httpReq(L, W, url, h => { const y = X.wres(L, W, h); if (!y.ip) { dns = y.err; return null; } return y; }, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    if (host === 'www.example.com' && !dns) { const f = N.flow(L, W, '192.0.2.80', { pr: 'tcp', dp: 443 }); r = f.st === 'ok' ? { ok: 'ext' } : { e: 'ERR_CONNECTION_TIMED_OUT', t: `${host} a mis trop de temps à répondre`, d: ['Vérifiez la connexion', 'Vérifiez le proxy et le pare-feu'] }; }
    else if (x.err === 6) r = dns === 'inconnu' ? { e: 'DNS_PROBE_FINISHED_NXDOMAIN', t: 'Impossible de trouver l\'adresse de ce serveur', d: [`Vérifiez si ${host} contient une faute de frappe`] } : { e: 'DNS_PROBE_FINISHED_BAD_CONFIG', t: 'Impossible de trouver l\'adresse de ce serveur', d: ['Vérifiez la connexion', 'Vérifiez les réglages du serveur DNS'] };
    else if (x.err) r = x.mur ? { e: 'ERR_CONNECTION_TIMED_OUT', t: `${host} a mis trop de temps à répondre`, d: ['Vérifiez la connexion', 'Vérifiez le proxy et le pare-feu'] } : { e: 'ERR_CONNECTION_REFUSED', t: `${host} a refusé de se connecter`, d: ['Vérifiez la connexion', 'Vérifiez le proxy et le pare-feu'] };
    else r = { code: x.code, ok: x.code === 200 ? (/intranet/.test(host) ? 'intra' : 'vente') : null };
    if (x.code) X.ev(L, 'http', { from: n, to: x.to, host: x.host, path: x.path, code: x.code });
  }
  X.ev(L, 'ecran', { n, url, ok: !!r.ok, e: r.e || r.code }); return Object.assign(r, { host });
};
const PLACES = [['Tribune Nord', 14], ['Tribune Sud', 14], ['Latérale Est', 22], ['Présidentielle', 38]];
const corps = (V, r) => {
  if (!r) return '<div class="bdpt-vide"><p>Choisis un site ci-dessus pour voir ce que voit l\'utilisateur.</p></div>';
  if (r.ok === 'vente') { const p = V.q.place || 0; return `<div class="bdpt-app"><header><b>Billetterie Aurora</b><span>Samedi 15 avril, 17 h</span></header><div class="bdpt-places" role="group" aria-label="Tribune">${PLACES.map(([t, e], i) => `<button type="button" data-a="place" data-x="${i}" class="${i === p ? 'on' : ''}" aria-pressed="${i === p}"><b>${t}</b><small>${e} €</small></button>`).join('')}</div><footer><span>4 212 places restantes</span><button type="button" class="bdpt-go" data-a="vendre">Vendre ce billet</button></footer>${V.q.vendu ? `<p class="bdpt-vendu" role="status">${ic('ok', 'sm')}Billet vendu : ${PLACES[p][0]}, ${PLACES[p][1]} €. <button type="button" class="bdpt-btn" data-a="imprimer">Imprimer</button></p>` : ''}${V.q.imp ? `<p class="bdpt-vendu ${V.q.imp === 'ok' ? '' : 'ko'}" role="status">${ic(V.q.imp === 'ok' ? 'printer' : 'warn', 'sm')}${V.q.imp === 'ok' ? 'Le billet sort de IMP-GUICHET.' : 'IMP-GUICHET ne répond pas. Le billet reste valable sur le téléphone du client.'}</p>` : ''}</div>`; }
  if (r.ok === 'intra') return '<div class="bdpt-app"><header><b>Intranet Aurora</b><span>Bureaux</span></header><ul class="bdpt-liste"><li>Planning de la semaine</li><li>Notes de frais</li><li>Annuaire interne</li></ul></div>';
  if (r.ok === 'ext') return '<div class="bdpt-app"><header><b>Example Domain</b></header><p>Page extérieure : l\'accès à Internet fonctionne.</p></div>';
  if (r.code === 503) return '<div class="bdpt-app"><header><b>La vente est momentanément indisponible</b></header><p>L\'application ne parvient pas à joindre ses données.</p></div>'; if (r.code) return `<div class="bdpt-ngx"><h3>${r.code} ${esc(X.REASON[r.code] || '')}</h3><hr><p>nginx/1.26.3</p></div>`;
  return `<div class="bdpt-err"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 6h20l8 8v28H10zM30 6v8h8M18 24h.01M30 24h.01M18 34q6-5 12 0"/></svg><h3>${esc(r.t)}</h3><p>Essayez :</p><ul>${r.d.map(x => `<li>${esc(x)}</li>`).join('')}</ul><code>${esc(r.e)}</code></div>`;
};
const ecran = V => {
  const L = V.L, n = V.q.poste, c = X.winConf(L, L.W[n]), net = c.src === 'media' ? ['ko', 'Non connecté'] : c.src === 'apipa' ? ['ko', 'Réseau non identifié'] : ['ok', 'aurora-sport.fr'];
  return `<div class="bdpt-desk"><div class="bdpt-win"><div class="bdpt-bar"><i></i><i></i><i></i><div class="bdpt-url">${ic('lock', 'xs')}<span>${esc(V.q.url || 'Nouvel onglet')}</span></div><button type="button" data-a="recharger" aria-label="Actualiser la page" ${V.q.url ? '' : 'disabled'}>${ic('undo', 'sm')}</button></div><div class="bdpt-fav">${SITES.map(([u, t]) => `<button type="button" data-a="site" data-x="${u}" class="${V.q.url === u ? 'on' : ''}">${esc(t)}</button>`).join('')}</div><div class="bdpt-page">${corps(V, V.r)}</div></div><div class="bdpt-tache"><b>${esc(n)}</b><span class="bdpt-net ${net[0]}" title="État du réseau">${ic('net', 'sm')}${net[1]}</span><time>${X.G0.hm(L.now)}</time></div></div>`;
};

// ===================================================================== la baie : façade des switchs, voyants, câbles
const face = (V, sw) => {
  const L = V.L, D = L.N.D[sw], P = Object.keys(D.ifs).filter(p => p.startsWith('Gi')), st = p => { const i = D.ifs[p]; return i.err ? 'err' : i.shut ? 'off' : N.portUp(L, sw, p) ? 'up' : N.peer(L, sw, p) ? 'mort' : 'vide'; }, T = { up: 'allumé', off: 'éteint par réglage', err: 'coupé par protection', mort: 'câble présent, aucun signal', vide: 'rien de branché' };
  return `<section class="bdpt-sw"><header><b>${sw}</b><small>${esc(D.model)}</small></header><div class="bdpt-ports">${P.map(p => { const k = sw + '|' + p, o = N.peer(L, sw, p); return `<button type="button" data-a="port" data-x="${k}" class="${st(p)} ${V.q.port === k ? 'on' : ''}" aria-label="Port ${p.slice(6)}, ${T[st(p)]}${o ? ', ' + o[0] : ''}"><i></i><span>${p.slice(6)}</span></button>`; }).join('')}</div></section>`;
};
const detail = V => {
  const L = V.L, k = V.q.port; if (!k) return '<p class="bdpt-aide">Clique sur un port pour voir ce qui y est branché. Un voyant vert dit que les deux bouts se parlent. Il ne dit rien du VLAN.</p>';
  const [sw, p] = k.split('|'), D = L.N.D[sw], i = D.ifs[p], o = N.peer(L, sw, p), h = o && X.devOf(L, o[0]), deb = L.N.links.filter(l => l.off); const vert = N.portUp(L, sw, p);
  return `<div class="bdpt-det"><h3>${sw}, port ${p}</h3><dl><dt>Voyant</dt><dd>${vert ? 'vert' : 'éteint'}</dd><dt>Câble</dt><dd>${o ? `vers <b>${esc(o[0])}</b>` : 'aucun'}</dd><dt>Étiquette collée</dt><dd>${esc(i.desc || 'aucune')}</dd></dl>${h ? `<div class="bdpt-act"><button type="button" class="bdpt-btn" data-a="debrancher" data-x="${esc(o[0])}">Débrancher ${esc(o[0])}</button></div>` : ''}${!o && deb.length ? `<div class="bdpt-act">${deb.map(l => `<button type="button" class="bdpt-btn" data-a="brancher" data-x="${esc(l.a[0])}|${k}">Brancher ${esc(l.a[0])} ici</button>`).join('')}</div>` : ''}</div>`;
};
const baie = V => `<div class="bdpt-baie"><div class="bdpt-rack">${['sw-coeur', 'sw-etage1', 'sw-billet'].map(s => face(V, s)).join('')}<ul class="bdpt-leg"><li class="up"><i></i>allumé</li><li class="mort"><i></i>câble muet</li><li class="off"><i></i>éteint par réglage</li><li class="vide"><i></i>vide</li></ul></div><aside>${detail(V)}</aside></div>`;

// ===================================================================== comparer un poste malade et un poste sain, ligne à ligne
const releve = (L, n) => {
  const W = L.W[n], c = X.winConf(L, W), o = N.peer(L, n, 'eth0'), t = (ip, x) => X.quiet(L, () => X.joint(L, W, ip, x)) ? 'répond' : 'muet', nom = X.quiet(L, () => X.nomDe(L, W, 'billetterie.aurora-sport.fr')), pg = X.page(L, n, 'https://billetterie.aurora-sport.fr/');
  return [['Voyant de la carte réseau', c.src === 'media' ? 'éteint' : 'vert'], ['Prise utilisée sur le switch', o ? `${o[0]}, port ${o[1].slice(6)}` : 'aucune'], ['Adresse', c.ip || 'aucune'], ['Origine de l\'adresse', { dhcp: 'donnée par le serveur DHCP', apipa: 'inventée par Windows', media: '—', static: 'réglée à la main' }[c.src]], ['Passerelle', c.gw || 'aucune'], ['Serveur de noms', c.dns[0] || 'aucun'], ['La passerelle', c.gw ? t(c.gw) : 'non testée'], ['Le serveur web, par son adresse', c.ip ? t('10.10.20.80') : 'non testé'], ['Le nom billetterie.aurora-sport.fr', nom ? nom.ip : 'pas traduit'], ['La page de billetterie', pg.code ? 'code ' + pg.code : 'aucune réponse']];
};
const compare = V => {
  const L = V.L, a = V.q.cmpA || 'GUICHET-02', b = V.q.cmpB || 'GUICHET-03', A = releve(L, a), B = releve(L, b), ch = (k, v) => `<select data-a="${k}" aria-label="Poste à comparer">${Object.keys(L.W).map(n => `<option ${n === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`, i0 = A.findIndex((x, i) => x[1] !== B[i][1] && i > 1 && !(i === 2 && A[3][1] === B[3][1]));
  return `<div class="bdpt-cmp"><table><thead><tr><th>Relevé</th><th>${ch('cmpA', a)}</th><th>${ch('cmpB', b)}</th></tr></thead><tbody>${A.map((x, i) => { const d = x[1] !== B[i][1] && !(i === 1 || (i === 2 && A[3][1] === B[3][1] && /^10\./.test(x[1]))); return `<tr class="${d ? 'diff' : ''}"><th>${esc(x[0])}</th><td>${esc(x[1])}</td><td>${esc(B[i][1])}</td></tr>`; }).join('')}</tbody></table><p class="bdpt-aide">${a === b ? 'Choisis deux postes différents.' : i0 < 0 ? 'Les deux postes se comportent de la même façon : la cause est commune, ou il n\'y a plus de panne.' : `Première différence qui compte : « ${esc(A[i0][0].toLowerCase())} ». Deux postes ont toujours des adresses et des prises différentes : ce n'est pas un indice en soi.`}</p></div>`;
};

// ===================================================================== montage
TR.mount = (el, ctx) => {
  const L = ctx.L, u = L.ui = L.ui || {}, q = u.terrain = u.terrain || { vue: 'ecran', poste: 'GUICHET-02' }, V = { L, q, r: null }; const root = document.createElement('div'); root.className = 'bdpt-root'; el.innerHTML = ''; el.appendChild(root);
  const chg = () => ctx.changed && ctx.changed(), url = () => ctx.setUrl && ctx.setUrl(q.vue === 'baie' ? 'local-technique' : 'poste/' + q.poste);
  const paint = () => { root.innerHTML = `<nav class="bdpt-nav" role="tablist" aria-label="Lieu">${[['ecran', 'L\'écran du poste', 'screen'], ['compare', 'Comparer deux postes', 'list'], ['baie', 'La baie de brassage', 'net']].map(([k, t, i]) => `<button type="button" role="tab" aria-selected="${q.vue === k}" class="${q.vue === k ? 'on' : ''}" data-a="vue" data-x="${k}">${ic(i, 'sm')}${t}</button>`).join('')}${q.vue === 'ecran' ? `<label>Poste <select data-a="poste">${Object.keys(L.W).map(n => `<option ${n === q.poste ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}</nav>${q.msg ? `<p class="bdpt-msg" role="alert">${esc(q.msg)}</p>` : ''}${q.vue === 'baie' ? baie(V) : q.vue === 'compare' ? compare(V) : ecran(V)}`; q.msg = null; };
  const A = {
    vue: x => { q.vue = x; X.G0.see(L, 'terrain:' + x); url(); }, site: x => { q.url = x; q.vendu = 0; q.imp = null; V.r = TR.visite(L, q.poste, x); }, recharger: () => { q.vendu = 0; if (q.url) V.r = TR.visite(L, q.poste, q.url); }, imprimer: () => { q.imp = X.quiet(L, () => X.porte(L, L.W[q.poste], '10.10.30.9', 9100)) === 'ouvert' ? 'ok' : 'ko'; X.ev(L, 'impression', { n: q.poste, ok: q.imp === 'ok' }); }, place: x => { q.place = +x; q.vendu = 0; q.imp = null; }, vendre: () => { V.r = TR.visite(L, q.poste, q.url); q.vendu = V.r.ok === 'vente' ? 1 : 0; if (q.vendu) X.ev(L, 'vente', { n: q.poste }); },
    port: x => { q.port = x; X.G0.see(L, 'port:' + x); }, debrancher: x => { q.msg = TR.cable(L, x, null); }, brancher: x => { const [n, sw, p] = x.split('|'); q.msg = TR.cable(L, n, sw + '|' + p); },
  };
  root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'SELECT' || b.disabled) return; const k = b.dataset.a, x = b.dataset.x; A[k](x); paint(); chg(); const f = root.querySelector(`[data-a="${k}"]${x ? `[data-x="${x}"]` : ''}`); if (f) f.focus({ preventScroll: true }); });
  root.addEventListener('change', e => { const k = e.target.dataset.a; if (k === 'cmpA' || k === 'cmpB') { q[k] = e.target.value; X.ev(L, 'compare', { a: q.cmpA || 'GUICHET-02', b: q.cmpB || 'GUICHET-03' }); paint(); chg(); return; } if (k !== 'poste') return; q.poste = e.target.value; q.url = null; V.r = null; q.vendu = 0; url(); paint(); chg(); }); if (q.url && q.vue === 'ecran') V.r = TR.visite(L, q.poste, q.url);
  paint(); url(); return { go() { paint(); }, destroy() {} };
};
})(typeof window !== 'undefined' ? window : globalThis);
