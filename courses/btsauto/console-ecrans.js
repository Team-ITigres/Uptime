/* Uptime · Automatiser avec Ansible et Git — « Écrans » : la page web que chaque serveur d'accueil affiche vraiment à l'entrée de son site.
   Vue d'ensemble, écran agrandi, en-têtes de réponse, écart avec la dernière visite. Se met à jour quand un playbook change un serveur. */
(function (G) {
'use strict';
const CD = G.BTA, { esc, ic, btn, pill } = CD.ui, HS = CD.HOSTS;
const hosts = L => Object.keys(HS).filter(h => h !== 'info-gymnase' || L.H[h].up);
// réponse réelle du serveur, telle qu'un navigateur la recevrait
function visit(L, h) { const r = CD.http(L, h, '/', h); if (r.err) return { err: true, why: L.H[h].up ? L.H[h].pkgs.nginx ? 'nginx est arrêté' : 'aucun serveur web' : 'serveur éteint' }; const t = r.body, h1 = /<h1>([\s\S]*?)<\/h1>/.exec(t), ps = [...t.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => m[1].replace(/<[^>]+>/g, '')); return { code: r.code, body: t, h1: h1 ? h1[1] : '', ps, hd: r.headers, def: /Welcome to nginx/.test(t) }; }
const sign = L => hosts(L).map(h => { const v = visit(L, h); return v.err ? 'x' + v.why : v.code + v.body + JSON.stringify(v.hd[0]); }).join('\u0001');
const dec = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
function screen(L, h, big, fresh) {
  const v = visit(L, h); let inner;
  if (v.err) inner = `<div class="bta-e-off">${ic('fail')}<b>Ce site est inaccessible</b><span>${esc(h)} n'a pas répondu.</span></div>`;
  else if (v.def || !v.h1) inner = `<div class="bta-e-def"><b>${v.def ? 'Welcome to nginx!' : esc(dec(v.ps[0] || 'Page vide'))}</b><span>${v.def ? 'La page d\'origine de nginx : personne n\'a encore posé la nôtre.' : ''}</span></div>`;
  else { const [hor, tel, ...more] = v.ps.map(dec), odd = /de \d{3,4} à \d{3,4}/.test(hor || ''); inner = `<div class="bta-e-pg"><span class="bta-e-mk" aria-hidden="true">${ic('hex')}</span><b>${esc(dec(v.h1).replace(/^Aurora - /, ''))}</b><p class="bta-e-h${odd ? ' bta-e-odd' : ''}">${esc(hor || '')}</p><p>${esc(tel || '')}</p>${more.map(m => `<p class="bta-e-msg">${esc(m)}</p>`).join('')}</div>`; }
  return `<div class="bta-e-scr${big ? ' bta-e-big' : ''}${fresh ? ' bta-e-new' : ''}">${inner}</div>`;
}
function mount(el, ctx) {
  const L = ctx.L, U = L.ui || (L.ui = {}); let alive = true, cur = U.ecran && L.H[U.ecran] ? U.ecran : null, tab = 'page', last = {}, fresh = new Set(); const snap = () => { for (const h of hosts(L)) { const v = visit(L, h); last[h] = v.err ? 'x' : v.body; } }; snap(); let sig = sign(L);
  const url = () => ctx.setUrl(cur ? `http://${cur}/` : 'http://ecrans.aurora.local/');
  function render() {
    if (!alive) return; const H = hosts(L), nOk = H.filter(h => { const v = visit(L, h); return !v.err && v.h1; }).length; let main;
    if (cur) {
      const v = visit(L, cur), i = H.indexOf(cur), T2 = [['page', 'Page'], ['source', 'Code source'], ['entetes', 'En-têtes']];
      main = `<div class="bta-ph"><div><h1>${esc(HS[cur].label)}</h1><p><code>http://${esc(cur)}/</code> · ${esc(HS[cur].ip)}</p></div><div class="bta-pha">${btn('Tous les écrans', 'eall', { sm: 1 })}${btn('', 'ego', { x: H[(i + H.length - 1) % H.length], sm: 1, ic: 'chev', aria: 'Écran précédent' }).replace('bta-btn', 'bta-btn bta-e-prev')}${btn('', 'ego', { x: H[(i + 1) % H.length], sm: 1, ic: 'chev', aria: 'Écran suivant' })}</div></div>
        <div class="bta-tabs" role="tablist">${T2.map(([k, l]) => `<button type="button" role="tab" class="bta-tab${tab === k ? ' bta-on' : ''}" data-act="etab" data-x="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
        ${tab === 'page' ? screen(L, cur, true, fresh.has(cur)) : v.err ? `<div class="bta-empty"><h2>Pas de réponse</h2><p>${esc(v.why[0].toUpperCase() + v.why.slice(1))}.</p></div>` : tab === 'source' ? `<div class="bta-blob"><pre class="bta-code">${v.body.replace(/\n$/, '').split('\n').map((l, k) => `<span class="bta-cl"><i>${k + 1}</i>${esc(l) || ' '}</span>`).join('')}</pre></div>` : `<div class="bta-tw"><table class="bta-t"><thead><tr><th>En-tête</th><th>Valeur</th></tr></thead><tbody><tr><td>Statut</td><td>${v.code}</td></tr>${v.hd.map(([k, x]) => `<tr><td>${esc(k)}</td><td><code>${esc(x)}</code>${k === 'Server' ? (/\d/.test(x) ? ' ' + pill('version visible', 'warn') : ' ' + pill('version cachée', 'ok')) : ''}</td></tr>`).join('')}</tbody></table></div>`}`;
    } else main = `<div class="bta-ph"><div><h1>Les écrans d'accueil</h1><p>${nOk} écran${nOk > 1 ? 's' : ''} sur ${H.length} affiche${nOk > 1 ? 'nt' : ''} une page d'Aurora. Clique sur un écran pour l'agrandir.</p></div></div><div class="bta-e-wall">${H.map(h => `<button type="button" class="bta-e-it" data-act="ego" data-x="${h}" aria-label="Agrandir l'écran de ${esc(HS[h].label)}">${screen(L, h, false, fresh.has(h))}<span class="bta-e-cap"><b>${esc(HS[h].label)}</b><small>${esc(h)}</small></span></button>`).join('')}</div>`;
    el.innerHTML = `<div class="bta-root bta-noside bta-e-root"><main class="bta-main" tabindex="-1">${main}</main></div>`;
  }
  el.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t) return; const a = t.dataset.act, x = t.dataset.x; if (a === 'ego') { cur = U.ecran = x; if (!L.ui.vus) L.ui.vus = []; if (!L.ui.vus.includes(x)) L.ui.vus.push(x); } else if (a === 'eall') cur = U.ecran = null; else if (a === 'etab') { tab = x; if (x === 'entetes') L.ev.push({ n: 'headers', host: cur }); } else return; fresh = new Set(); url(); render(); ctx.changed(); });
  // le serveur a changé pendant qu'on regardait : on rafraîchit, et on montre lequel
  const clock = setInterval(() => { if (!alive) return; const s = sign(L); if (s === sig) return; sig = s; fresh = new Set(hosts(L).filter(h => { const v = visit(L, h); return (v.err ? 'x' : v.body) !== last[h]; })); snap(); render(); }, 900);
  url(); render(); return { destroy() { alive = false; clearInterval(clock); }, go() { fresh = new Set(); render(); } };
}
const forge = CD.consoles;
CD.consoles = L => (L.gl.refs.main ? forge(L) : []).concat([{ id: 'ecrans', label: 'Écrans d\'accueil', url: 'http://ecrans.aurora.local/', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4M7 8h6M7 11h4"/></svg>', mount }]);
CD.screen = { visit, screen, hosts };
})(typeof window !== 'undefined' ? window : globalThis);
