/* Uptime · Automatiser avec Ansible et Git — outils de travail de la forge : tableau des tickets, contributions, arbre latéral des fichiers,
   barre Markdown et aide, modèles de description et de document, suggestions du relecteur. S'ajoute aux pages de console-depot et console-mr. */
(function (G) {
'use strict';
const CD = G.BTA, G0 = CD.git, T = CD.time, { esc, ic, pill, btn, link, av, who, s1, md, P0, ME } = CD.ui;
const VW = CD.views, ACT = CD.acts, IN = CD.inputs, onC = CD.onChange;

// ===================================================================== tableau des tickets : trois colonnes, des étiquettes, des boutons
const COLS = [['ouvert', 'À trier'], ['a-faire', 'À faire'], ['en-cours', 'En cours'], ['ferme', 'Fermé']];
const colOf = i => (i.state === 'closed' ? 'ferme' : i.col || 'ouvert');
VW.tableau = X => {
  const L = X.L;
  return X.head('Tableau des tickets', 'Une carte par ticket. Ce qui est « En cours » est ce que tu fais aujourd\'hui, rien d\'autre.', btn('Nouveau ticket', 'newis', { k: 'conf', sm: 1 })) + `<div class="bta-board">${COLS.map(([k, n], c) => { const I = L.gl.issues.filter(i => colOf(i) === k); return `<section aria-label="${n}"><header><b>${n}</b><i class="bta-cnt">${I.length}</i></header>${I.map(i => `<article class="bta-kcard">${link('issues/' + i.iid, esc(i.title), 'bta-mrt')}<div class="bta-attrs">${i.labels.map(l => pill(esc(l), l === 'incident' || l === 'sécurité' ? 'danger' : 'info')).join('')}</div><footer><small>#${i.iid}</small>${av(i.to)}<span class="bta-sp"></span>${c > 0 ? btn('', 'kmove', { x: `${i.iid}:${COLS[c - 1][0]}`, sm: 1, k: 'ghost', ic: 'chev', aria: `Déplacer vers ${COLS[c - 1][1]}` }).replace('bta-btn', 'bta-btn bta-e-prev') : ''}${c < COLS.length - 1 ? btn('', 'kmove', { x: `${i.iid}:${COLS[c + 1][0]}`, sm: 1, k: 'ghost', ic: 'chev', aria: `Déplacer vers ${COLS[c + 1][1]}` }) : ''}</footer></article>`).join('') || '<p class="bta-mut bta-kvoid">Aucune carte</p>'}</section>`; }).join('')}</div>`;
};
ACT.kmove = (X, x) => { const [id, col] = x.split(':'), i = X.L.gl.issues.find(k => k.iid === Number(id)), was = i.state; if (col === 'ferme') i.state = 'closed'; else { i.state = 'opened'; i.col = col; } if (was !== i.state) CD.note(X.L, i, ME, i.state === 'closed' ? 'a fermé ce ticket' : 'a rouvert ce ticket', { sys: true }); X.L.ev.push({ n: 'board', iid: i.iid, col }); X.render(); X.changed(); };

// ===================================================================== contributions : qui a fait quoi, semaine par semaine
VW.contributions = X => {
  const L = X.L, C = G0.log(L, L.gl.refs.main).filter(s => L.objs[s].parents.length < 2), by = {}; let t0 = Infinity, t1 = 0;
  for (const s of C) { const o = L.objs[s], b = by[o.author] || (by[o.author] = { n: 0, ins: 0, del: 0, days: {} }), A = G0.tree(L, o.parents[0]); b.n++; for (const f of G0.changed(L, o.parents[0], s)) { const st = CD.gitx.lineStat(A[f], o.tree[f]); b.ins += st.ins; b.del += st.del; } const d = Math.floor((o.ts + T.off(o.ts)) / 86400); b.days[d] = (b.days[d] || 0) + 1; t0 = Math.min(t0, d); t1 = Math.max(t1, d); }
  const days = Array.from({ length: t1 - t0 + 1 }, (u, i) => t0 + i), max = Math.max(1, ...Object.values(by).flatMap(b => Object.values(b.days))), W = 560, H = 74, w = W / days.length, lab = d => T.frDate(d * 86400).split(' ').slice(0, 2).join(' ');
  const chart = b => `<svg class="bta-bars" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Commits par jour">${days.map((d, i) => { const n = b.days[d] || 0, h = n / max * H; return `<rect x="${i * w + 2}" y="${H - h}" width="${Math.max(2, Math.min(w - 4, 40))}" height="${h}" rx="2"><title>${lab(d)} : ${n} commit${s1(n)}</title></rect>`; }).join('')}<path d="M0 ${H + .5}H${W}"/><text x="0" y="${H + 15}">${lab(t0)}</text><text x="${W}" y="${H + 15}" text-anchor="end">${lab(t1)}</text></svg>`;
  return X.head('Contributions', `${C.length} commits dans main, hors fusions. Un commit n'est pas une note : il sert à retrouver qui peut expliquer un changement.`) + `<div class="bta-contrib">${Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([u, b]) => `<section class="bta-card">${who(u)}<small>${b.n} commit${s1(b.n)} · <span class="bta-add">+${b.ins}</span> <span class="bta-del">−${b.del}</span></small>${chart(b)}</section>`).join('')}</div>`;
};

// ===================================================================== arbre des fichiers à gauche d'un fichier ouvert
const blob0 = VW.blob;
VW.blob = (X, x) => {
  const L = X.L, html = blob0(X, x), br = CD.refs(L).filter(b => x.startsWith(b + '/')).sort((a, b) => b.length - a.length)[0]; if (!br) return html; const cur = x.slice(br.length + 1), fs = Object.keys(G0.tree(L, L.gl.refs[br])).sort(), V = X.V; if (V.tree == null) V.tree = true;
  const node = (pre, d) => { const it = [...new Set(fs.filter(f => f.startsWith(pre)).map(f => { const r = f.slice(pre.length); return r.includes('/') ? r.split('/')[0] + '/' : r; }))].sort((a, b) => b.endsWith('/') - a.endsWith('/') || a.localeCompare(b)); return `<ul>${it.map(n => (n.endsWith('/') ? `<li><span>${ic('dir')}${esc(n.slice(0, -1))}</span>${node(pre + n, d + 1)}</li>` : `<li><a href="#" data-act="nav" data-x="blob/${esc(br)}/${esc(pre + n)}"${pre + n === cur ? ' class="bta-on" aria-current="page"' : ''}>${ic('file')}${esc(n)}</a></li>`)).join('')}</ul>`; };
  return `<div class="bta-fwrap${V.tree ? '' : ' bta-notree'}"><aside class="bta-fside" aria-label="Fichiers de la branche"><header>${btn('', 'ftree', { ic: 'sidebar', sm: 1, k: 'ghost', aria: V.tree ? 'Masquer les fichiers' : 'Afficher les fichiers' })}<b>Fichiers</b></header>${V.tree ? node('', 0) : ''}</aside><div>${html}</div></div>`;
};
ACT.ftree = X => { X.V.tree = !X.V.tree; X.render(); };

// ===================================================================== barre Markdown et modèles
const TOOLS = [['b', 'Gras', '**', '**', 'mot'], ['c', 'Code', '`', '`', 'commande'], ['h', 'Titre', '\n## ', '\n', 'Titre'], ['ol', 'Liste numérotée', '\n1. ', '\n2. \n', 'Première étape'], ['ul', 'Liste à puces', '\n- ', '\n', 'point'], ['t', 'Case à cocher', '\n- [ ] ', '\n', 'à faire'], ['tb', 'Tableau', '\n| Colonne | Colonne |\n|---|---|\n| ', ' |  |\n', 'valeur'], ['pre', 'Bloc de commandes', '\n```\n', '\n```\n', 'commande']];
const FACE = { b: '<b>G</b>', c: '<code>&lt;/&gt;</code>', h: 'T', ol: '1.', ul: '•', t: '☑', tb: '▦', pre: '{ }' };
const TPL = {
  mr: ['Pourquoi, quoi, vérifié', '## Pourquoi\n\n\n## Ce qui change\n\n- \n\n## Vérifié\n\n- [ ] Essai au labo\n- [ ] Page regardée après le passage\n\nCloses #'],
  proc: ['Procédure', '# Titre de la procédure\n\nQuand l\'utiliser : \n\n1. \n2. \n3. \n4. \n\nContrôle : \n\nRetour arrière : \n'],
  user: ['Page pour un utilisateur', '# Ce que vous voulez faire\n\n1. \n2. \n3. \n\nUn problème ? \n'],
};
const bar = (f, keys) => `<div class="bta-mdbar" role="toolbar" aria-label="Mise en forme">${TOOLS.map(([k, n]) => `<button type="button" data-act="mdins" data-x="${f}|${k}" aria-label="${n}" title="${n}">${FACE[k]}</button>`).join('')}<span class="bta-sp"></span>${keys.map(k => `<button type="button" class="bta-mdt" data-act="mdtpl" data-x="${f}|${k}">Modèle : ${TPL[k][0]}</button>`).join('')}<button type="button" class="bta-mdt" data-act="mdhelp">Aide Markdown</button></div>`;
const put = (X, f, make) => { const t = X.el.querySelector(`[data-f="${f}"]`); if (!t) return; const a = t.selectionStart, b = t.selectionEnd, [v, s, e] = make(t.value, a, b); t.value = v; t.focus(); t.setSelectionRange(s, e); t.dispatchEvent(new Event('input', { bubbles: true })); };
ACT.mdins = (X, x) => { const [f, k] = x.split('|'), [, , p0, q, w] = TOOLS.find(t => t[0] === k); put(X, f, (v, a, b) => { const p = p0[0] === '\n' && (a === 0 || v[a - 1] === '\n') ? p0.slice(1) : p0, m = v.slice(a, b) || w; return [v.slice(0, a) + p + m + q + v.slice(b), a + p.length, a + p.length + m.length]; }); };
ACT.mdtpl = (X, x) => { const [f, k] = x.split('|'); put(X, f, v => { const n = v.trim() ? v.replace(/\n*$/, '\n\n') + TPL[k][1] : TPL[k][1]; return [n, n.length, n.length]; }); };
ACT.mdhelp = X => { const D = [['# Titre', '# Titre'], ['## Sous-titre', '## Sous-titre'], ['**important**', '**important**'], ['`git pull`', '`git pull`'], ['1. étape\n2. étape', '1. étape\n2. étape'], ['- point\n- point', '- point\n- point'], ['- [x] fait', '- [x] fait'], ['| A | B |\n|---|---|\n| 1 | 2 |', '| A | B |\n|---|---|\n| 1 | 2 |']]; X.V.keep = X.V.modal; X.V.modal = { title: 'Aide Markdown', ok: 'Compris', act: 'mclose2', body: () => `<div class="bta-tw"><table class="bta-t"><thead><tr><th>Tu écris</th><th>On voit</th></tr></thead><tbody>${D.map(([a, b]) => `<tr><td><pre class="bta-mdpre">${esc(a)}</pre></td><td><div class="bta-md">${md(b)}</div></td></tr>`).join('')}</tbody></table></div>` }; X.render(); };
ACT.mclose2 = X => { X.V.modal = X.V.keep || null; X.V.keep = null; X.render(); };
// la barre se place au-dessus des zones de texte Markdown des pages existantes
const wrap = (name, f, keys, when) => { const old = VW[name]; VW[name] = (X, x) => { const h = old(X, x); return when && !when(X) ? h : h.replace(new RegExp(`(<div class="bta-edit">|<textarea[^>]*data-f="${f}")`), m => bar(f, keys) + m); }; };
wrap('newmr', 'nm:desc', ['mr']); wrap('edit', 'edtext', ['proc', 'user'], X => X.V.ed && X.V.ed.tab === 'write' && (/\.md$/.test(X.V.ed.file) || X.V.ed.old == null)); wrap('mr', 'note', [], X => /^mr\/./.test(X.route())); wrap('issues', 'note', [], X => /^issues\/./.test(X.route()));

// ===================================================================== remarques du relecteur : aller à la ligne, corriger dans l'éditeur web
const mr0 = VW.mr;
VW.mr = (X, x) => {
  const h = mr0(X, x); if (!x) return h; const m = X.L.gl.mrs.find(k => k.iid === Number(x)); if (!m || m.author !== ME || m.state !== 'opened') return h; const todo = m.notes.filter(n => n.thread && !n.done); if (!todo.length) return h;
  return h.replace('<div class="bta-tabs" role="tablist">', k => `<div class="bta-al bta-al-warning" role="status">${ic('chat')}<div><b>Quentin attend ${todo.length > 1 ? todo.length + ' corrections' : 'une correction'}.</b><ul>${todo.map(n => `<li>${esc(n.body)}${n.path && X.L.gl.refs[m.src] && G0.tree(X.L, m.sha)[n.path] != null ? ` ${btn('Corriger dans l\'éditeur', 'nav', { x: `edit/${m.src}/${n.path}`, k: 'link', sm: 1 })}` : /description/.test(n.body) ? ` ${btn('Modifier la description', 'mredit', { x: m.iid, k: 'link', sm: 1 })}` : ''}</li>`).join('')}</ul><small>Au terminal, corrige sur la même branche, puis fais un commit et <code>git push</code>. La requête est relue aussitôt.</small></div></div>` + k);
};
})(typeof window !== 'undefined' ? window : globalThis);
