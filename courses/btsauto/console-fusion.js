/* Uptime · Automatiser avec Ansible et Git — forge : régler un conflit dans le navigateur, annuler un commit ou une requête fusionnée,
   supprimer un fichier, panneau latéral d'une requête (auteur, relecteur, tickets). Complète console-mr et console-depot. */
(function (G) {
'use strict';
const CD = G.BTA, G0 = CD.git, T = CD.time, { esc, ic, pill, btn, link, alertBox, who, short, s1, P0, ME } = CD.ui;
const VW = CD.views, ACT = CD.acts, IN = CD.inputs;

// ===================================================================== conflits : choisir une version, ou écrire la bonne
// découpe un texte fusionné en morceaux communs et en morceaux en conflit
function parts(t) { const P = []; let cur = [], z = null; for (const l of t.replace(/\n$/, '').split('\n')) { if (/^<{7} /.test(l)) { if (cur.length) P.push({ same: cur }); z = { a: [], b: [], w: 'a' }; cur = []; } else if (/^={7}$/.test(l) && z) z.w = 'b'; else if (/^>{7} /.test(l) && z) { P.push({ a: z.a, b: z.b }); z = null; } else if (z) z[z.w].push(l); else cur.push(l); } if (cur.length) P.push({ same: cur }); return P; }
const merged = (L, m) => { const a = L.gl.refs[m.src], b = L.gl.refs.main; return G0.merge3(L, G0.base(L, a, b), a, b, m.src, 'main'); };
VW.conflits = (X, x) => {
  const L = X.L, V = X.V, m = L.gl.mrs.find(k => k.iid === Number(x)); if (!m || m.state !== 'opened') return alertBox('info', 'Cette requête n\'est plus ouverte.'); const mg = merged(L, m); if (!mg.conf.length) return alertBox('success', `Plus aucun conflit. ${link('mr/' + m.iid, 'Revenir à la requête')}`);
  const C = V.cf && V.cf.key === m.sha ? V.cf : (V.cf = { key: m.sha, pick: {}, edit: {} }), done = f => C.edit[f] != null ? !/^(<{7}|={7}|>{7})/m.test(C.edit[f]) : parts(mg.tree[f]).every((p, i) => p.same || C.pick[f + ':' + i]), ok = mg.conf.every(done);
  const code = (L2, cls) => `<pre class="${cls}">${L2.map(l => esc(l) || ' ').join('\n') || ' '}</pre>`;
  return X.head(`Régler les conflits <small class="bta-mut">!${m.iid}</small>`, `Les branches <code class="bta-ref">${esc(m.src)}</code> et <code class="bta-ref">main</code> ont changé les mêmes lignes. Choisis ce qu'il faut garder.`) + mg.conf.map(f => {
    const P = parts(mg.tree[f]), ed = C.edit[f] != null; return `<section class="bta-diff"><div class="bta-diffh">${ic('file')}<b>${esc(f)}</b>${pill(done(f) ? 'Réglé' : 'En conflit', done(f) ? 'ok' : 'warn')}<span class="bta-sp"></span>${btn('Choisir', 'cfmode', { x: f + '|', sm: 1, on: !ed })}${btn('Écrire', 'cfmode', { x: f + '|1', sm: 1, on: ed })}</div>${ed ? `<div class="bta-edit"><textarea data-f="cfed:${esc(f)}" rows="16" spellcheck="false" wrap="off" aria-label="Contenu de ${esc(f)}">${esc(C.edit[f])}</textarea></div>` : P.map((p, i) => { if (p.same) { const s = p.same; return code(s.length > 7 ? [...(i ? s.slice(0, 3) : []), '…', ...s.slice(-3)] : s, 'bta-cfs'); } const k = f + ':' + i, c = C.pick[k]; return `<div class="bta-cf">${[['a', `Ta branche, ${esc(m.src)}`], ['b', 'main']].map(([w, n]) => `<div class="bta-cfv bta-cf${w}${c === w || c === 'ab' ? ' bta-on' : ''}"><header><b>${n}</b>${btn(c === w ? 'Choisie' : 'Garder celle-ci', 'cfpick', { x: k + '|' + w, sm: 1, on: c === w })}</header>${code(p[w], '')}</div>`).join('')}<div class="bta-cff">${btn(c === 'ab' ? 'Les deux sont gardées' : 'Garder les deux, l\'une après l\'autre', 'cfpick', { x: k + '|ab', sm: 1, on: c === 'ab' })}</div></div>`; }).join('')}</section>`;
  }).join('') + `<div class="bta-card"><div class="bta-form"><label>Message de commit<input data-f="cfmsg" value="${esc(C.msg || `Merge branch 'main' into '${m.src}'`)}"></label></div><div class="bta-fact">${btn('Valider dans la branche source', 'cfok', { x: m.iid, k: 'conf', dis: !ok })}${btn('Annuler', 'nav', { x: 'mr/' + m.iid })}<small class="bta-mut">${ok ? 'Relis le résultat avant de valider.' : 'Il reste un choix à faire.'}</small></div></div>`;
};
ACT.cfpick = (X, x) => { const [k, w] = x.split('|'); X.V.cf.pick[k] = w; X.render(); };
ACT.cfmode = (X, x) => { const [f, on] = x.split('|'), m = X.L.gl.mrs.find(k => k.iid === Number(X.route().split('/')[1])); if (on) X.V.cf.edit[f] = merged(X.L, m).tree[f]; else delete X.V.cf.edit[f]; X.render(); };
IN.cfed = (X, v, f) => { X.V.cf.edit[f] = v; const b = X.el.querySelector('[data-act="cfok"]'); if (b && !/^(<{7}|={7}|>{7})/m.test(v)) b.disabled = false; }; IN.cfmsg = (X, v) => { X.V.cf.msg = v; };
ACT.cfok = (X, x) => {
  const L = X.L, m = L.gl.mrs.find(k => k.iid === Number(x)), C = X.V.cf, mg = merged(L, m), t = Object.assign({}, mg.tree); for (const f of mg.conf) t[f] = C.edit[f] != null ? C.edit[f].replace(/\n*$/, '\n') : parts(mg.tree[f]).flatMap((p, i) => p.same || (C.pick[f + ':' + i] || '').split('').flatMap(w => p[w])).join('\n') + '\n';
  if (mg.conf.some(f => /^(<{7}|={7}|>{7})/m.test(t[f]))) { X.notice('danger', 'Il reste des marqueurs de conflit.'); X.render(); return; } L.clock += 60; const sha = G0.commit(L, C.msg || `Merge branch 'main' into '${m.src}'`, ME, t, [m.sha, L.gl.refs.main]); L.ev.push({ n: 'web-conflict', iid: m.iid }); X.V.cf = null; CD.glPush(L, m.src, sha); X.nav('mr/' + m.iid); X.notice('success', 'Conflit réglé sur ta branche. Au terminal, fais <code>git pull</code> pour récupérer ce commit.'); X.render(); X.changed();
};

// ===================================================================== annuler : un commit inverse, sur une nouvelle branche, jamais directement dans main
const revert = (X, sha, parent, title) => {
  const L = X.L, mg = G0.merge3(L, sha, L.gl.refs.main, parent, 'main', 'annulation'), br = 'revert-' + short(sha); if (mg.conf.length) { X.notice('danger', `GitLab ne peut pas annuler ce commit tout seul : ${mg.conf.map(esc).join(', ')} a changé depuis. Fais-le au terminal.`); X.render(); return; } if (L.gl.refs[br]) { X.notice('info', `La branche <code>${br}</code> existe déjà.`); X.render(); return; }
  const A = G0.tree(L, L.gl.refs.main), files = {}; for (const f of new Set([...Object.keys(A), ...Object.keys(mg.tree)])) if (A[f] !== mg.tree[f]) files[f] = mg.tree[f] == null ? null : mg.tree[f]; X.commitWeb(br, 'main', files, `Revert "${title}"\n\nThis reverts commit ${sha}.`); X.V.nm = { src: br, title: `Revert "${title}"`, desc: '' }; X.nav('newmr'); X.changed();
};
ACT.revc = (X, s) => { const o = X.L.objs[s]; revert(X, s, o.parents[0], o.msg.split('\n')[0]); };
ACT.revmr = (X, x) => { const L = X.L, m = L.gl.mrs.find(k => k.iid === Number(x)), s = G0.log(L, L.gl.refs.main).find(k => L.objs[k].parents[1] === m.sha); if (s) revert(X, s, L.objs[s].parents[0], m.title); };
const commit0 = VW.commit; VW.commit = (X, x) => { const L = X.L, s = Object.keys(L.objs).find(k => k.startsWith(x)), h = commit0(X, x); return s && L.objs[s].parents.length === 1 && G0.isAnc(L, s, L.gl.refs.main) ? h.replace('<div class="bta-pha">', `<div class="bta-pha">${btn('Annuler ce commit', 'revc', { x: s, sm: 1, ic: 'retry' })}`) : h; };

// ===================================================================== suppression d'un fichier depuis la forge
ACT.delfile = (X, x) => { X.V.modal = { title: 'Supprimer le fichier', ok: 'Supprimer sur une branche', act: 'delok', x, body: () => `<p>Le fichier <code>${esc(x.split('/').slice(1).join('/'))}</code> disparaîtra de la nouvelle branche. Il reste dans l'historique : on peut toujours le retrouver.</p><div class="bta-form"><label>Branche cible<input data-f="dbr" value="${ME}-suppression" spellcheck="false"></label></div>` }; X.render(); };
ACT.delok = (X, x) => { const [br, ...p] = x.split('/'), f = p.join('/'), n = X.val('dbr').trim(); if (!/^[\w./-]+$/.test(n) || !CD.canPush(X.L, n, ME)) { X.V.modal.err = 'Choisis un nom de branche valide, différent de main.'; X.render(); return; } X.commitWeb(n, X.L.gl.refs[n] ? n : br, { [f]: null }, `Supprime ${f}`); X.V.nm = { src: n, title: `Supprime ${f}`, desc: '' }; X.nav('newmr'); X.changed(); };
const blob1 = VW.blob; VW.blob = (X, x) => { const h = blob1(X, x), br = CD.refs(X.L).find(b => x.startsWith(b + '/')); return br && !br.includes('/') ? h.replace(/(<button[^>]*data-act="nav" data-x="edit\/)/, `${btn('', 'delfile', { x, sm: 1, ic: 'trash', aria: 'Supprimer le fichier' })}$1`) : h; };

// ===================================================================== panneau latéral d'une requête, bouton « Régler les conflits »
const mr1 = VW.mr;
VW.mr = (X, x) => {
  let h = mr1(X, x); const L = X.L, m = x && L.gl.mrs.find(k => k.iid === Number(x)); if (!m) return h;
  if (m.author === ME && m.state === 'opened' && CD.mrConf(L, m).length) h = h.replace('<div class="bta-wmerge">', `<div class="bta-wrow">${ic('warn', 'bta-warnc')}<div><b>Cette requête a des conflits avec main</b><small>Règle-les ici, ou au terminal avec <code>git fetch</code> puis <code>git merge origin/main</code>.</small></div>${btn('Régler les conflits', 'nav', { x: 'conflits/' + m.iid, k: 'conf', sm: 1 })}</div><div class="bta-wmerge">`);
  if (X.V.mrTab !== 'apercu') return h; if (m.state === 'merged') h = h.replace(/(il reste à lancer Ansible\.<\/small><\/div>)/, `$1${btn('Annuler', 'revmr', { x: m.iid, sm: 1, ic: 'retry' })}`);
  const t = [...new Set(m.notes.filter(n => !n.sys).map(n => n.who).concat(m.author))], is = [...(m.title + ' ' + m.desc).matchAll(/#(\d+)\b/g)].map(z => z[1]), i = h.indexOf('<div class="bta-mrdesc'); if (i < 0) return h;
  return `${h.slice(0, i)}<div class="bta-isgrid"><div>${h.slice(i)}</div><aside class="bta-isside"><h4>Auteur</h4><p>${who(m.author)}</p><h4>Relecteur</h4><p>${m.author === 'quentin' ? who('karim') : who('quentin')}${m.approvals.includes('quentin') ? pill(ic('check') + 'accord donné', 'ok') : ''}</p><h4>Participants</h4><p>${t.map(u => esc(P0(u).name)).join(', ')}</p><h4>Tickets</h4><p>${is.map(n => link('issues/' + n, '#' + n)).join(', ') || 'Aucun'}</p><h4>Ouverte le</h4><p>${esc(T.frDate(m.at))}</p></aside></div>`;
};
})(typeof window !== 'undefined' ? window : globalThis);
