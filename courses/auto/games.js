/* Uptime · Automatisation réseau — mini-jeux propres au métier.
   toil (300 switches à la main), indent (l'indentation YAML est la structure), jinja (écrire un template), auState
   (merged, replaced, overridden, deleted), auPath (URL RESTCONF, chemin gNMI, requête NetBox), auDrift (repérer la dérive
   face à NetBox), auRecap (lire un PLAY RECAP), auYang (lire un arbre YANG), auLint (ce que dirait ansible-lint) et auCtx (contextes de configuration NetBox). L'analyse YAML et le rendu Jinja2 sont ceux du simulateur (G.AUTO).
   Les styles de toil, indent et jinja sont dans kit/kit.css ; ceux des jeux au* dans course.css (préfixe au-). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, AU = G.AUTO;
const { fb, shuffle, esc, reduce } = K;
const $ = (r, s) => r.querySelector(s);
// Les jeux au* portent la palette du cours (.au-root, course.css), claire ou sombre.
const rootd = fn => (el, o = {}, solve = () => {}) => { if (el.classList) el.classList.add('au-root'); return fn(el, o, solve); };

// ------------------------------------------------------------ toil : 300 switches à la main, ou un playbook
W.toil = (el, o = {}, solve = () => {}) => {
  const N = 300; let done = 0, typo = false, busy = false, auto = false, t0 = null;
  el.innerHTML = `<div class="game toil"><div class="grid">${Array.from({ length: N }, (_, i) => `<button type="button" class="tl" data-i="${i}" aria-label="Switch ${i + 1}"></button>`).join('')}</div><div class="side"><h5>Ajouter le VLAN 30 IMPRIMANTES</h5><div class="loot"><b class="lc">0</b><span>/ 300 switches configurés</span></div><div class="peek mono">Clique un switch pour t'y connecter et taper la config.</div><button type="button" class="btn ghost pb" hidden>ansible-playbook vlans.yml</button></div><div class="gfb"></div></div>`;
  const tiles = [...el.querySelectorAll('.tl')], cnt = $(el, '.lc'), peek = $(el, '.peek');
  const lines = ['ssh netops@10.0.%', 'configure terminal', 'vlan 30', ' name IMPRIMANTES', 'end', 'write memory'];
  el.querySelector('.grid').addEventListener('click', e => {
    const b = e.target.closest('.tl'); if (!b || busy || auto || b.classList.contains('on')) return; busy = true; t0 ||= performance.now();
    b.classList.add('wip'); const k = done; let i = 0; const ix = +b.dataset.i, ip = `${Math.floor(ix / 200)}.${11 + ix % 200}`;
    const bad = k === 3; // la faute de frappe humaine
    const step = () => { peek.textContent = lines.slice(0, i + 1).map(l => l.replace('%', ip).replace('IMPRIMANTES', bad ? 'IMPRIMATES' : 'IMPRIMANTES')).join('\n'); i++; if (i < lines.length) setTimeout(step, reduce() ? 0 : 170); else { busy = false; b.classList.remove('wip'); b.classList.add('on'); if (bad) { b.classList.add('bad'); typo = true; } done++; cnt.textContent = done; msg(); } };
    step();
  });
  const msg = () => {
    const s = ((performance.now() - t0) / 1000) / done;
    if (done < 5) fb(el, true, `Switch n° ${done} fait. Continue…`);
    else { const tot = Math.round(s * 300 / 60); fb(el, false, `<b>Stop.</b> ${done} switches en ${Math.round(s * done)} s. À ce rythme : <b>${tot} min</b> pour le parc, sans pause.${typo ? ' Et regarde la case rouge : tu as tapé <b>IMPRIMATES</b>. Sur 300, combien d\'autres ?' : ''} Lance plutôt le playbook.`); $(el, '.pb').hidden = false; }
  };
  $(el, '.pb').addEventListener('click', () => {
    if (auto) return; auto = true; peek.textContent = 'PLAY [Déployer le VLAN imprimantes]\nTASK [VLAN 30 IMPRIMANTES]'; const order = tiles.map((t, i) => i);
    let k = 0; const batch = () => { for (let j = 0; j < 25 && k < N; j++, k++) { const t = tiles[order[k]]; t.classList.remove('bad'); t.classList.add('on', 'auto'); } cnt.textContent = Math.max(done, k); if (k < N) setTimeout(batch, reduce() ? 0 : 60); else { peek.textContent += '\n\nPLAY RECAP\n300 hôtes : ok=300  failed=0'; fb(el, true, '<b>300 switches en quelques secondes, tous identiques.</b> Et la faute de frappe est corrigée au passage : le playbook impose l\'état décrit, pas ce qui a été tapé. C\'est toute l\'idée de l\'automatisation.'); solve(); } };
    batch();
  });
  fb(el, true, 'Configure quelques switches à la main, comme au bon vieux temps.');
};

// ------------------------------------------------------------ indent : remets l'indentation YAML d'aplomb
W.indent = (el, o = {}, solve = () => {}) => {
  const rounds = o.rounds; let r = 0, lv = [];
  el.innerHTML = `<div class="game ind"><div class="ylines"></div><div class="side"><h5>Ce que comprend Ansible</h5><pre class="cfgx yout" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre><h5>Ce qu'on veut</h5><pre class="cfgx ytgt"></pre></div><div class="gfb"></div></div>`;
  const draw = () => {
    const R = rounds[r]; const txt = R.lines.map((l, i) => '  '.repeat(lv[i]) + l).join('\n');
    $(el, '.ylines').innerHTML = `<p class="mut sm">Manche ${r + 1} / ${rounds.length} · ${R.p}</p>` + R.lines.map((l, i) => `<div class="yl"><button type="button" class="ib" data-i="${i}" data-d="-1" aria-label="Désindenter">‹</button><button type="button" class="ib" data-i="${i}" data-d="1" aria-label="Indenter">›</button><code>${'<i class="sp">··</i>'.repeat(lv[i])}${esc(l)}</code></div>`).join('');
    let out, ok = false; try { const v = AU.yparse(txt); out = JSON.stringify(v, null, 2); ok = JSON.stringify(v) === JSON.stringify(R.want); } catch (e) { out = '✗ ' + (e.yaml ? `ligne ${e.yaml.ln} : ${e.yaml.msg.split(' (')[0]}` : e.message); }
    $(el, '.yout').textContent = out; $(el, '.yout').classList.toggle('bad', out.startsWith('✗')); $(el, '.ytgt').textContent = JSON.stringify(R.want, null, 2);
    if (ok) { if (r < rounds.length - 1) { fb(el, true, `<b>Exact.</b> ${R.w || ''} <button type="button" class="btn ghost nx">Suivant</button>`); $(el, '.nx').onclick = () => { r++; start(); }; } else { fb(el, true, `<b>Parfait.</b> ${R.w || ''} En YAML, l'indentation <b>est</b> la structure.`); solve(); } }
    else fb(el, !out.startsWith('✗'), out.startsWith('✗') ? 'YAML invalide : Ansible refuserait le fichier.' : 'YAML valide… mais ce n\'est pas la structure voulue.');
  };
  const start = () => { lv = rounds[r].start.slice(); draw(); };
  el.addEventListener('click', e => { const b = e.target.closest('.ib'); if (!b) return; const i = +b.dataset.i; lv[i] = Math.max(0, Math.min(6, lv[i] + +b.dataset.d)); draw(); });
  start();
};

// ------------------------------------------------------------ jinja : écris le template qui produit la config
W.jinja = (el, o = {}, solve = () => {}) => {
  el.innerHTML = `<div class="game jin"><div class="jcol"><h5>Variables (host_vars/${esc(o.host || 'SW1')}.yml)</h5><pre class="cfgx">${esc(o.vars)}</pre><h5>Ton template</h5><textarea class="jt mono" spellcheck="false" rows="${o.rows || 6}">${esc(o.start)}</textarea></div><div class="jcol"><h5>Rendu</h5><pre class="cfgx jo"></pre><h5>Attendu</h5><pre class="cfgx">${esc(o.want)}</pre></div><div class="gfb"></div></div>`;
  const V = AU.yparse(o.vars); const ta = $(el, '.jt'); let won = false;
  const upd = () => { let out; try { out = AU.render(ta.value, { ...V, inventory_hostname: o.host || 'SW1' }); } catch (e) { $(el, '.jo').textContent = '✗ ' + (e.undef ? `'${e.undef}' is undefined` : e.message); $(el, '.jo').classList.add('bad'); fb(el, false, 'Erreur de rendu.'); return; }
    $(el, '.jo').classList.remove('bad'); $(el, '.jo').textContent = out; const n = s => s.split('\n').map(l => l.replace(/\s+$/, '')).filter(Boolean).join('\n');
    if (n(out) === n(o.want)) { if (!won) { won = true; fb(el, true, `<b>Rendu identique.</b> ${o.w || ''}`); solve(); } } else fb(el, true, o.tip || 'Modifie le template : le rendu se met à jour en direct.'); };
  ta.addEventListener('input', upd); ta.addEventListener('keydown', e => e.stopPropagation()); upd();
};

// ------------------------------------------------------------ auState : merged, replaced, overridden, deleted
// Le résultat attendu est calculé avec la sémantique réelle des modules « ressource » de cisco.ios, pas écrit à la main.
const DEFNAME = id => 'VLAN' + String(id).padStart(4, '0');
function stateResult(dev, task, st) {
  const r = new Map(dev.map(([i, n]) => [i, n]));
  if (st === 'merged') for (const [i, n] of task) r.set(i, n || r.get(i) || DEFNAME(i));
  else if (st === 'replaced') for (const [i, n] of task) r.set(i, n || DEFNAME(i));
  else if (st === 'overridden') { r.clear(); for (const [i, n] of task) r.set(i, n || DEFNAME(i)); }
  else if (st === 'deleted') { if (!task.length) { for (const i of [...r.keys()]) if (i !== 1) r.delete(i); } else for (const [i] of task) r.delete(i); }
  return [...r.entries()].sort((a, b) => a[0] - b[0]);
}
W.auState = rootd((el, o, solve) => K.rounds(el, o.rounds || [], (b, R, done) => {
  const want = stateResult(R.dev, R.task, R.st), key = ([i, n]) => i + ' ' + n;
  const cands = []; for (const x of [...R.dev, ...R.task.map(([i, n]) => [i, n || DEFNAME(i)])]) if (!cands.some(c => key(c) === key(x))) cands.push(x);
  cands.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
  const sel = new Set(R.dev.map(key));
  const chip = x => `<button type="button" class="au-chip${sel.has(key(x)) ? ' on' : ''}" data-k="${esc(key(x))}" aria-pressed="${sel.has(key(x))}"><b>${x[0]}</b> ${esc(x[1])}</button>`;
  const list = xs => xs.length ? xs.map(([i, n]) => `<span class="au-tag"><b>${i}</b> ${esc(n)}</span>`).join('') : '<span class="au-mut">(liste vide)</span>';
  b.innerHTML = `<div class="au-st"><div class="au-st-col"><h5>Sur le switch</h5><div class="au-tags">${list(R.dev)}</div></div><div class="au-st-col"><h5>Dans la tâche · <code>state: ${R.st}</code></h5><div class="au-tags">${list(R.task.map(([i, n]) => [i, n || '(sans nom)']))}</div></div></div><p class="au-q">${R.p || 'Après le passage, quels VLAN reste-t-il sur le switch ? Allume exactement ceux-là (le VLAN 1 n\'est jamais touché).'}</p><div class="au-chips">${cands.map(chip).join('')}</div><div class="au-row"><button type="button" class="btn au-ok">Valider</button></div>`;
  b.addEventListener('click', e => {
    const c = e.target.closest('.au-chip'); if (c && !b.dataset.lock) { const k = c.dataset.k; sel.has(k) ? sel.delete(k) : sel.add(k); c.classList.toggle('on'); c.setAttribute('aria-pressed', sel.has(k)); return; }
    if (!e.target.closest('.au-ok') || b.dataset.lock) return; b.dataset.lock = 1;
    const wk = new Set(want.map(key)); const ok = wk.size === sel.size && [...wk].every(k => sel.has(k));
    b.querySelectorAll('.au-chip').forEach(x => { x.disabled = true; const k = x.dataset.k; if (wk.has(k) !== sel.has(k)) x.classList.add('bad'); else if (wk.has(k)) x.classList.add('good'); });
    done(ok, `${R.w}<br>Résultat : ${want.map(([i, n]) => `<code>${i} ${esc(n)}</code>`).join(' ') || 'aucun VLAN hormis le 1'}.`);
  });
}, solve, o.intro || 'Clique les VLAN pour les allumer ou les éteindre, puis valide.'));

// ------------------------------------------------------------ auPath : assembler une URL RESTCONF, un chemin gNMI ou une requête NetBox
W.auPath = rootd((el, o, solve) => K.rounds(el, o.rounds || [], (b, R, done) => {
  const toks = K.shuffle(R.ok.concat(R.bad || []).map((t, i) => ({ t, i }))); const built = [];
  b.innerHTML = `<p class="au-q">${R.p}</p><div class="au-path mono" aria-live="polite"></div><div class="au-toks">${toks.map((x, j) => `<button type="button" class="au-tok mono" data-j="${j}">${esc(x.t)}</button>`).join('')}</div><div class="au-row"><button type="button" class="btn ghost au-undo">Effacer le dernier</button><button type="button" class="btn au-ok">Envoyer</button></div>`;
  const path = $(b, '.au-path'); const draw = () => { path.innerHTML = built.length ? built.map(j => `<span>${esc(toks[j].t)}</span>`).join('') : `<span class="au-mut">${esc(R.ph || 'Clique les morceaux dans l\'ordre…')}</span>`; b.querySelectorAll('.au-tok').forEach((x, j) => { x.disabled = !!b.dataset.lock || built.includes(j); }); };
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('.au-tok');
    if (t) { built.push(+t.dataset.j); draw(); return; }
    if (e.target.closest('.au-undo')) { built.pop(); draw(); return; }
    if (!e.target.closest('.au-ok') || !built.length) return;
    b.dataset.lock = 1; const s = built.map(j => toks[j].t).join(''), ok = s === R.ok.join('');
    path.classList.add(ok ? 'good' : 'bad'); draw();
    done(ok, `${ok ? '' : `Attendu : <code>${esc(R.ok.join(''))}</code>. `}${R.w}`);
  });
  draw();
}, solve, o.intro || 'Assemble la requête morceau par morceau. Les intrus ressemblent beaucoup aux bons.'));

// ------------------------------------------------------------ auDrift : repérer la dérive par rapport à la source de vérité
W.auDrift = rootd((el, o, solve) => K.rounds(el, o.rounds || [], (b, R, done) => {
  const pick = new Set();
  b.innerHTML = `<div class="au-dr"><div class="au-dr-sot"><h5>NetBox · ${esc(R.ctx || 'contexte de configuration')}</h5><pre class="cfgx">${esc(R.sot)}</pre></div><div class="au-dr-run"><h5>${esc(R.host)} · running-config</h5><div class="au-lines">${R.lines.map((l, j) => `<button type="button" class="au-line mono" data-j="${j}" aria-pressed="false">${esc(l[0])}</button>`).join('')}</div></div></div><p class="au-q">${R.p || 'Clique chaque ligne de la running-config qui n\'est pas conforme à NetBox (en trop ou fausse), puis valide.'}</p><div class="au-row"><button type="button" class="btn au-ok">Valider</button></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('.au-line');
    if (t) { const j = +t.dataset.j; pick.has(j) ? pick.delete(j) : pick.add(j); t.classList.toggle('on'); t.setAttribute('aria-pressed', pick.has(j)); return; }
    if (!e.target.closest('.au-ok')) return; b.dataset.lock = 1;
    const bad = R.lines.map((l, j) => l[1] ? j : -1).filter(j => j >= 0); const ok = bad.length === pick.size && bad.every(j => pick.has(j));
    b.querySelectorAll('.au-line').forEach((x, j) => { x.disabled = true; if (R.lines[j][1]) x.classList.add(pick.has(j) ? 'good' : 'miss'); else if (pick.has(j)) x.classList.add('bad'); });
    done(ok, R.w);
  });
}, solve, o.intro || 'NetBox décrit l\'état voulu, la running-config l\'état réel.'));

// ------------------------------------------------------------ auRecap : lire un PLAY RECAP comme un chef d'équipe
W.auRecap = rootd((el, o, solve) => K.rounds(el, o.rounds || [], (b, R, done) => {
  const line = ([h, ok, ch, un, fa, sk]) => `${h.padEnd(27)}: ok=${String(ok).padEnd(4)} changed=${String(ch).padEnd(4)} unreachable=${String(un).padEnd(4)} failed=${String(fa).padEnd(4)} skipped=${String(sk).padEnd(4)} rescued=0    ignored=0`;
  b.innerHTML = `<pre class="cfgx au-recap">PLAY RECAP ${'*'.repeat(69)}\n${R.rows.map(r => esc(line(r))).join('\n')}</pre><p class="au-q">${R.p}</p><div class="pickopts">${R.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === R.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === R.a, R.w); });
}, solve, o.intro || 'Un récapitulatif se lit en dix secondes : apprends à le faire.'));
// ------------------------------------------------------------ auYang : lire un arbre YANG (pyang -f tree)
// Chaque ligne de l'arbre est cliquable ; la manche demande un nœud précis (clé, feuille d'état, conteneur…).
W.auYang = rootd((el, o, solve) => K.rounds(el, o.rounds || [], (b, R, done) => {
  b.innerHTML = `<p class="au-q">${R.p}</p><div class="au-lines au-tree">${R.tree.map((l, j) => `<button type="button" class="au-line mono" data-j="${j}">${esc(l)}</button>`).join('')}</div>`;
  b.addEventListener('click', e => {
    const t = e.target.closest('.au-line'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j, ok = [].concat(R.a).includes(j);
    b.querySelectorAll('.au-line').forEach((x, k) => { x.disabled = true; if ([].concat(R.a).includes(k)) x.classList.add('good'); else if (k === j) x.classList.add('bad'); });
    done(ok, R.w);
  });
}, solve, o.intro || 'rw : configurable · ro : état, en lecture seule · * : liste · [clé] · ? : facultatif'));

// ------------------------------------------------------------ auLint : ce que dirait ansible-lint
W.auLint = rootd((el, o, solve) => K.rounds(el, o.rounds || [], (b, R, done) => {
  const pick = new Set();
  b.innerHTML = `<p class="au-q">${R.p || 'Clique chaque ligne qu\'ansible-lint signalerait, puis valide.'}</p><div class="au-lines">${R.lines.map((l, j) => `<button type="button" class="au-line mono" data-j="${j}" aria-pressed="false">${esc(l[0].replace(/ +$/, ''))}${/ +$/.test(l[0]) ? `<i class="au-tsp" aria-label="espaces en fin de ligne">${'·'.repeat(l[0].match(/ +$/)[0].length)}</i>` : ''}</button>`).join('')}</div><div class="au-row"><button type="button" class="btn au-ok">Lancer ansible-lint</button></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('.au-line');
    if (t) { const j = +t.dataset.j; pick.has(j) ? pick.delete(j) : pick.add(j); t.classList.toggle('on'); t.setAttribute('aria-pressed', pick.has(j)); return; }
    if (!e.target.closest('.au-ok')) return; b.dataset.lock = 1;
    const bad = R.lines.map((l, j) => l[1] ? j : -1).filter(j => j >= 0); const ok = bad.length === pick.size && bad.every(j => pick.has(j));
    b.querySelectorAll('.au-line').forEach((x, j) => { x.disabled = true; if (R.lines[j][1]) { x.classList.add(pick.has(j) ? 'good' : 'miss'); x.title = R.lines[j][1]; } else if (pick.has(j)) x.classList.add('bad'); });
    done(ok, `${R.lines.filter(l => l[1]).map(l => `<code>${esc(l[1])}</code>`).join(' ')} ${R.w}`);
  });
}, solve, o.intro || 'Un œil exercé repère les violations avant même de lancer l\'outil.'));

// ------------------------------------------------------------ auCtx : quels contextes NetBox s'appliquent, et qui gagne ?
// La réponse est calculée par le modèle NetBox du simulateur (G.AUTO.nbContext) : critères site/rôle, fusion par poids.
W.auCtx = rootd((el, o, solve) => K.rounds(el, o.rounds || [], (b, R, done) => {
  const nb = { contexts: R.ctx.map((c, i) => ({ id: i + 1, ...c })) };
  const dev = { site: R.site, role: R.role || 'access' };
  const applies = c => (!c.sites || !c.sites.length || c.sites.includes(dev.site)) && (!c.roles || !c.roles.length || c.roles.includes(dev.role));
  const merged = AU.nbContext(nb, dev); const want = R.key.split('.').reduce((x, k) => x == null ? undefined : x[k], merged);
  const vals = []; for (const c of R.ctx) { const v = R.key.split('.').reduce((x, k) => x == null ? undefined : x[k], c.data); if (v !== undefined && !vals.some(x => JSON.stringify(x) === JSON.stringify(v))) vals.push(v); }
  const sel = new Set();
  const crit = c => [c.sites && c.sites.length ? 'site : ' + c.sites.join(', ') : '', c.roles && c.roles.length ? 'rôle : ' + c.roles.join(', ') : ''].filter(Boolean).join(' · ') || 'tous les équipements';
  b.innerHTML = `<p class="au-q"><b>${esc(R.dev)}</b> · site <code>${esc(R.site)}</code> · rôle <code>${esc(dev.role)}</code>. ${R.p || ''}</p><div class="au-ctx">${R.ctx.map((c, j) => `<button type="button" class="au-ctxc" data-j="${j}" aria-pressed="false"><span class="au-ctxh"><b>${esc(c.name)}</b><span>poids ${c.weight}</span></span><span class="au-ctxw">${esc(crit(c))}</span><code>${esc(JSON.stringify(c.data))}</code></button>`).join('')}</div><p class="au-q">1. Allume les contextes qui s'appliquent à ${esc(R.dev)}. 2. Choisis la valeur finale de <code>${esc(R.key)}</code> :</p><div class="au-chips">${vals.map((v, k) => `<button type="button" class="au-chip au-val" data-k="${k}"><b>${esc(JSON.stringify(v))}</b></button>`).join('')}</div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const c = e.target.closest('.au-ctxc');
    if (c) { const j = +c.dataset.j; sel.has(j) ? sel.delete(j) : sel.add(j); c.classList.toggle('on'); c.setAttribute('aria-pressed', sel.has(j)); return; }
    const v = e.target.closest('.au-val'); if (!v) return; b.dataset.lock = 1;
    const k = +v.dataset.k, okVal = JSON.stringify(vals[k]) === JSON.stringify(want), okSet = R.ctx.every((cx, j) => applies(cx) === sel.has(j));
    b.querySelectorAll('.au-ctxc').forEach((x, j) => { x.disabled = true; x.classList.add(applies(R.ctx[j]) === sel.has(j) ? (applies(R.ctx[j]) ? 'good' : 'neutral') : 'bad'); });
    b.querySelectorAll('.au-val').forEach((x, j) => { x.disabled = true; if (JSON.stringify(vals[j]) === JSON.stringify(want)) x.classList.add('good'); else if (j === k) x.classList.add('bad'); });
    done(okVal && okSet, `${okSet ? '' : 'Les contextes allumés ne sont pas les bons. '}${R.w}`);
  });
}, solve, o.intro || 'Un contexte s\'applique si l\'équipement remplit tous ses critères ; en cas de clé commune, le poids le plus élevé gagne.'));

})(typeof window !== 'undefined' ? window : globalThis);
