/* Uptime · Premiers scripts d'administration (BTS SIO SISR) — les outils de l'éditeur : corrections rapides, comparaison de versions,
   recherche et remplacement dans le fichier, assistant de ligne cron. Chargé avant console.js, qui les branche dans ses menus. */
(function (G) {
'use strict';
const X = G.BSX, SH = X.SH, PW = X.PW;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]);
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const T = X.outils = {};

// ===================================================================== corrections rapides : une fonction par règle, qui réécrit la ligne
// chaque entrée : code → [intitulé, (ligne, problème, texte entier) → ligne corrigée ou { all: texte }]
const FIX = {
  SC2086: ['Ajouter les guillemets autour de la variable', (l, p) => l.slice(0, p.col - 1) + '"' + l.slice(p.col - 1, p.end - 1) + '"' + l.slice(p.end - 1)],
  SC2162: ['Ajouter -r à read', l => l.replace(/\bread\b(?!\s+-\w*r)/, 'read -r')],
  SC2164: ['Ajouter || exit 1', l => l.replace(/\s*$/, '') + ' || exit 1'],
  SC2148: ['Ajouter #!/bin/bash en première ligne', (l, p, t) => ({ all: '#!/bin/bash\n' + t })],
  SC1068: ['Retirer les espaces autour du signe égal', l => l.replace(/^(\s*[A-Za-z_]\w*)\s*=\s*/, '$1=')],
  SC1017: ['Passer le fichier en fins de ligne LF', () => ({ eol: 'LF' })],
  PSAvoidUsingCmdletAliases: ['Écrire le nom complet de la commande', (l, p) => { const a = l.slice(p.col - 1, p.end - 1), c = PW.shell.C[PW.shell.ALIASES[a]]; return c ? l.slice(0, p.col - 1) + c.name + l.slice(p.end - 1) : l; }],
  PSPossibleIncorrectUsageOfAssignmentOperator: ['Remplacer = par -eq', l => l.replace(/(\bif\s*\(\s*\$\w+(?:\.\w+)*)\s*=\s*/, '$1 -eq ')],
};
T.fixOf = p => FIX[p.code] ? FIX[p.code][0] : p.code === 'crontab' && p.msg === 'unescaped %' ? 'Protéger le signe % avec une barre inversée' : null;
T.applyFix = (text, p) => {
  if (p.code === 'crontab') { const ls = text.split('\n'); ls[p.ln - 1] = ls[p.ln - 1].replace(/(^|[^\\])%/g, '$1\\%'); return { text: ls.join('\n') }; }
  const f = FIX[p.code]; if (!f) return null; const ls = text.split('\n'), r = f[1](ls[p.ln - 1] || '', p, text);
  if (r && r.eol) return r; if (r && r.all != null) return { text: r.all }; ls[p.ln - 1] = r; return { text: ls.join('\n') };
};

// ===================================================================== comparer deux textes, ligne par ligne (plus longue suite commune)
T.diff = (a, b) => {
  const x = a.split('\n'), y = b.split('\n'), n = x.length, m = y.length; if (n * m > 4e5) return x.map(l => ['-', l]).concat(y.map(l => ['+', l]));
  const d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = x[i] === y[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const o = []; let i = 0, j = 0; while (i < n || j < m) { if (i < n && j < m && x[i] === y[j]) { o.push([' ', x[i], i + 1, j + 1]); i++; j++; } else if (j >= m || (i < n && d[i + 1][j] >= d[i][j + 1])) { o.push(['-', x[i], i + 1, null]); i++; } else { o.push(['+', y[j], null, j + 1]); j++; } } return o;
};
// lignes inchangées repliées : on garde deux lignes de contexte autour de chaque changement
T.diffHtml = (a, b) => {
  const D = T.diff(a.replace(/\n$/, ''), b.replace(/\n$/, '')), keep = new Set(); D.forEach((l, i) => { if (l[0] !== ' ') for (let k = i - 2; k <= i + 2; k++) keep.add(k); }); const add = D.filter(l => l[0] === '+').length, del = D.filter(l => l[0] === '-').length;
  if (!add && !del) return '<p class="bsx-ed-hint">Aucune différence : les deux versions sont identiques.</p>'; let h = '', gap = 0;
  D.forEach((l, i) => { if (!keep.has(i)) { gap++; return; } if (gap) { h += `<div class="gap">${gap} ligne${gap > 1 ? 's' : ''} identique${gap > 1 ? 's' : ''}</div>`; gap = 0; } h += `<div class="${l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : ''}"><i>${l[2] || ''}</i><i>${l[3] || ''}</i><b>${l[0]}</b><code>${esc(l[1]) || ' '}</code></div>`; }); if (gap) h += `<div class="gap">${gap} ligne${gap > 1 ? 's' : ''} identique${gap > 1 ? 's' : ''}</div>`;
  return `<p class="bsx-ed-dsum"><span class="add">${add} ajoutée${add > 1 ? 's' : ''}</span> <span class="del">${del} retirée${del > 1 ? 's' : ''}</span></p><div class="bsx-ed-diff" role="table" aria-label="Différences entre les deux versions">${h}</div>`;
};

// ===================================================================== rechercher et remplacer dans le fichier ouvert (barre en haut du texte)
T.findBar = (host, get, put, jump) => {
  let i = -1, hits = []; const d = document.createElement('div'); d.className = 'bsx-ed-fbar'; d.setAttribute('role', 'search');
  d.innerHTML = '<label>Rechercher<input data-q spellcheck="false" autocomplete="off"></label><label>Remplacer par<input data-r spellcheck="false" autocomplete="off"></label><span aria-live="polite"></span><button type="button" data-k="prev" aria-label="Résultat précédent">↑</button><button type="button" data-k="next" aria-label="Résultat suivant">↓</button><button type="button" data-k="one">Remplacer</button><button type="button" data-k="all">Tout remplacer</button><button type="button" data-k="off" aria-label="Fermer la recherche">×</button>';
  host.prepend(d); const q = $(d, '[data-q]'), r = $(d, '[data-r]'), n = $(d, 'span');
  const scan = () => { const t = get().toLowerCase(), k = q.value.toLowerCase(); hits = []; if (k) for (let p = t.indexOf(k); p >= 0; p = t.indexOf(k, p + k.length)) hits.push(p); if (i >= hits.length) i = hits.length - 1; n.textContent = !k ? '' : hits.length ? `${i + 1 > 0 ? i + 1 : 1} sur ${hits.length}` : 'Aucun résultat'; };
  const go = s => { scan(); if (!hits.length) return; i = (i + s + hits.length) % hits.length; scan(); jump(hits[i], hits[i] + q.value.length, false); };
  d.addEventListener('input', e => { if (e.target === q) { i = -1; scan(); if (hits.length) { i = 0; scan(); jump(hits[0], hits[0] + q.value.length, false); } } });
  d.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { d.remove(); jump(null); } if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); if (e.target === r) $(d, '[data-k=one]').click(); else go(e.shiftKey ? -1 : 1); } });
  d.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k, t = get(); if (k === 'off') { d.remove(); jump(null); return; } if (k === 'prev') return go(-1); if (k === 'next') return go(1); scan(); if (!hits.length) return; if (k === 'one') { const p = hits[Math.max(0, i)]; put(t.slice(0, p) + r.value + t.slice(p + q.value.length)); i = Math.max(-1, i - 1); go(1); } else { let o = '', a = 0; for (const p of hits) { o += t.slice(a, p) + r.value; a = p + q.value.length; } put(o + t.slice(a)); i = -1; scan(); n.textContent = 'Remplacé partout'; } });
  q.focus(); return d;
};

// ===================================================================== assistant de ligne cron : cinq champs, la phrase en français, les prochaines dates
const CH = [['Minute', '0 à 59'], ['Heure', '0 à 23'], ['Jour du mois', '1 à 31'], ['Mois', '1 à 12'], ['Jour de la semaine', '0 à 7, 1 = lundi']];
const MODELES = [['Tous les jours à 2 h 30', '30 2 * * *'], ['Du lundi au vendredi à 7 h', '0 7 * * 1-5'], ['Toutes les 15 minutes', '*/15 * * * *'], ['Le lundi à 6 h', '0 6 * * 1'], ['Le 1er du mois à 1 h', '0 1 1 * *']];
T.cronForm = scripts => `<b>Ajouter une ligne cron</b><div class="bsx-ed-cmod">${MODELES.map((m, i) => `<button type="button" data-cm="${i}">${m[0]}</button>`).join('')}</div><div class="bsx-ed-c5">${CH.map((c, i) => `<label>${c[0]}<input data-c="${i}" value="${MODELES[0][1].split(' ')[i]}" spellcheck="false" autocomplete="off"><small>${c[1]}</small></label>`).join('')}</div><label>Commande, avec son chemin complet<input data-c="5" list="bsx-scripts" value="${esc(scripts[0] || '')}" spellcheck="false" autocomplete="off"></label><datalist id="bsx-scripts">${scripts.map(s => `<option value="${esc(s)}">`).join('')}</datalist><label class="bsx-ed-ck"><input type="checkbox" data-c="6" checked> Garder ce que le script affiche dans un journal</label><div class="bsx-ed-cout" aria-live="polite"></div>`;
T.cronLine = d => { const v = i => $(d, `[data-c="${i}"]`).value.trim(), cmd = v(5); const log = $(d, '[data-c="6"]').checked && cmd ? ` >> ${(cmd.split(/\s/)[0].replace(/\.sh$/, '') || '/tmp/tache')}.log 2>&1` : ''; return `${[0, 1, 2, 3, 4].map(i => v(i).replace(/\s+/g, '') || '*').join(' ')} ${cmd}${log}`; };
T.cronPreview = (d, L) => {
  const line = T.cronLine(d), r = X.sayCron(line), o = $(d, '.bsx-ed-cout'); if (!r || r.err) { o.innerHTML = `<code>${esc(line)}</code><p class="bsx-ed-err">Ligne refusée par cron : ${esc(r ? r.err : 'ligne vide')}.</p>`; return false; }
  const nx = []; let t = L.now; for (let i = 0; i < 3 && r.job; i++) { t = SH.cron.nextRun(r.job, t); if (!t) break; nx.push(X.clockOf({ wnow: t + 36e5 })); } const cmd = r.cmd || '';
  o.innerHTML = `<code>${esc(line)}</code><p><b>${esc(r.t)}</b></p><p>Prochaines fois : ${nx.map(esc).join(' · ') || 'aucune dans l\'année'}</p>${/^\//.test(cmd) ? '' : '<p class="bsx-ed-err">Donne le chemin complet de la commande : il commence par /.</p>'}`; return /^\//.test(cmd);
};
T.cronPick = (d, i) => MODELES[i][1].split(' ').forEach((v, k) => { $(d, `[data-c="${k}"]`).value = v; });

// ===================================================================== droits d'un script : neuf cases, et la commande chmod équivalente
const QUI = [['Propriétaire', 6], ['Groupe', 3], ['Autres', 0]], DROIT = [['lire', 4], ['modifier', 2], ['exécuter', 1]];
T.modeForm = (name, n, owner) => `<b>Droits de ${esc(name)}</b><p>Propriétaire : <code>${esc(owner[0])}</code>, groupe : <code>${esc(owner[1])}</code></p><table class="bsx-ed-mode"><thead><tr><th></th>${DROIT.map(d => `<th scope="col">${d[0]}</th>`).join('')}</tr></thead><tbody>${QUI.map(([t, sh]) => `<tr><th scope="row">${t}</th>${DROIT.map(d => `<td><input type="checkbox" data-bit="${d[1] << sh}" ${n.m & (d[1] << sh) ? 'checked' : ''} aria-label="${t} : ${d[0]}"></td>`).join('')}</tr>`).join('')}</tbody></table><div class="bsx-ed-cout" aria-live="polite"></div>`;
T.modeOf = d => $$(d, '[data-bit]:checked').reduce((a, b) => a | +b.dataset.bit, 0);
T.modePreview = (d, name) => {
  const m = T.modeOf(d), oct = (m & 0o777).toString(8).padStart(3, '0');
  const say = !(m & 0o100) ? 'Le propriétaire ne peut pas lancer ce script avec ./ : il manque « exécuter ».' : m & 0o002 ? 'Attention : tout le monde peut modifier ce script. S\'il tourne avec des droits d\'administrateur, c\'est une porte ouverte.' : m & 0o020 ? 'Le groupe peut modifier ce script. Vérifie que c\'est voulu.' : 'Le propriétaire peut le lancer, et personne d\'autre ne peut le modifier.';
  $(d, '.bsx-ed-cout').innerHTML = `<code>chmod ${oct} ${esc(name)}</code><p>${say}</p>`;
};

// ===================================================================== commenter ou réactiver des lignes (Ctrl /)
T.toggleComment = (text, a, b) => {
  const s = text.lastIndexOf('\n', a - 1) + 1; let e = text.indexOf('\n', b > a && text[b - 1] === '\n' ? b - 1 : b); if (e < 0) e = text.length;
  const ls = text.slice(s, e).split('\n'), full = ls.filter(l => l.trim()), on = full.length > 0 && full.every(l => /^\s*#/.test(l)), pad = Math.min(80, ...full.map(l => /^\s*/.exec(l)[0].length));
  const out = ls.map(l => !l.trim() ? l : on ? l.replace(/^(\s*)# ?/, '$1') : l.slice(0, pad) + '# ' + l.slice(pad)).join('\n'); return { text: text.slice(0, s) + out + text.slice(e), a: s, b: s + out.length };
};

// ===================================================================== enregistrer sous : garder une copie avant de corriger
T.pathForm = p => `<b>Enregistrer sous</b><p>Garde une copie avant de corriger un script qui marche : tu pourras toujours comparer, ou revenir en arrière.</p><label>Chemin complet <input data-n="p" value="${esc(p)}" spellcheck="false" autocomplete="off"></label><p class="bsx-ed-err" role="alert"></p>`;
T.pathCheck = (m, p) => m === 'l' ? (!/^\/.+[^/]$/.test(p) ? 'Donne un chemin complet, qui commence par / et finit par un nom.' : /\s/.test(p.split('/').pop()) ? 'Évite les espaces dans le nom d\'un script : il faudrait des guillemets à chaque appel.' : null) : !/^[A-Za-z]:\\.+[^\\]$/.test(p) ? 'Donne un chemin complet, comme C:\\Scripts\\essai.ps1.' : /[<>"|?*]/.test(p) ? 'Windows refuse ces signes dans un nom : < > " | ? *' : null;
})(typeof window !== 'undefined' ? window : globalThis);
