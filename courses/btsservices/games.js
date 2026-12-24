/* Uptime · Installer les services du réseau — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .bsv-g-* dans course.css.
   Les réponses se comparent toujours par index ou par valeur, jamais par libellé (l'application retouche la typographie des textes). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, { fb, esc } = K, X = G.BSV;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const head = (i, n, h) => `<b>${i + 1} / ${n}.</b> ${h}`;
const next = t => `<button type="button" class="btn sm" data-next>${t}</button>`;

// ===================================================================== 1. svterm : de vrais terminaux dans la leçon, serveur et poste côte à côte
// opts = { tabs?: ['srv-atelier', 'PC-ATEL01'], base?, root?, prep?, after?, site?, win?, goal: { t, c(L, api) }, steps?: ['commande' | ['machine', 'commande']], tip?, win?, demo }
W.svterm = (el, o = {}, solve = () => {}) => {
  const tabs = o.tabs || ['srv-atelier'], routers = {}; tabs.forEach(n => { routers[n] = o.root && !/^(PC|SRV)-/.test(n) ? { user: 'root' } : {}; });
  const L = X.createLab({ routers, base: o.base, prep: o.prep, after: o.after, site: o.site, nuit: o.nuit, coupe: o.coupe }); let done = false, cur = tabs[0];
  const step = s => Array.isArray(s) ? `<li><i>${esc(s[0])}</i><code>${esc(s[1])}</code></li>` : `<li><code>${esc(s)}</code></li>`;
  el.innerHTML = `<div class="game bsv-g bsv-g-term"><div class="bsv-g-goal"><span class="bsv-g-dot" aria-hidden="true"></span><div><small>À toi</small><b>${o.goal.t}</b>${o.steps ? `<ol class="bsv-g-steps">${o.steps.map(step).join('')}</ol>` : ''}${o.tip ? `<p>${o.tip}</p>` : ''}</div></div>${tabs.length > 1 ? `<div class="bsv-g-tabs" role="tablist" aria-label="Machines">${tabs.map(n => `<button type="button" role="tab" data-tab="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}<div class="bsv-g-tmount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L, X.api); } catch (e) { v = false; } if (v) { done = true; $(el, '.bsv-g-goal').classList.add('y'); fb(el, true, `<b>Réussi.</b> ${o.ok || 'Tu peux continuer à essayer des commandes ici, sans risque.'}`); solve(); } };
  const T = {}, mount = $(el, '.bsv-g-tmount'); tabs.forEach(n => { T[n] = G.Uptime.term.create({ E: X.engine, L, name: n, banner: `${n} : ${L.W[n] ? (L.W[n].server ? 'Windows Server 2025' : 'poste Windows 11') : 'serveur Debian 13'}. Terminal d'entraînement, tu ne peux rien casser.`, onCommand: check, onActivity: () => {} }); T[n].el.hidden = true; mount.appendChild(T[n].el); });
  const show = (n, f) => { cur = n; tabs.forEach(m => { const on = m === n; T[m].el.hidden = !on; if (on) T[m].show(); else T[m].hide(); }); $$(el, '[data-tab]').forEach(b => { const on = b.dataset.tab === n; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); if (f && matchMedia('(pointer:fine)').matches) setTimeout(() => T[n].focus(), 60); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab, true); }); show(tabs[0], true); fb(el, true, tabs.length > 1 ? 'Deux machines : passe de l\'une à l\'autre avec les onglets. La consigne se coche toute seule.' : 'La consigne se coche toute seule quand c\'est bon.'); el._bsv = { L, T };
};

// ===================================================================== 2. svpart : lire une ligne et cliquer le bon morceau
// opts = { line: ['morceau', …], rounds: [{ q, a: index, w, line? }] }
W.svpart = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, done = false; const ok = new Set();
  el.innerHTML = '<div class="game bsv-g"><div class="bsv-g-q"></div><div class="bsv-g-line" role="group" aria-label="Morceaux de la ligne"></div><div class="gfb" aria-live="polite"></div></div>';
  const line = () => R[ri].line || o.line;
  const draw = () => { $(el, '.bsv-g-q').innerHTML = head(ri, R.length, R[ri].q); $(el, '.bsv-g-line').innerHTML = line().map((t, i) => `<button type="button" data-i="${i}" class="${done && i === R[ri].a ? 'y' : ''}" aria-label="Morceau ${i + 1} : ${esc(t)}">${esc(t)}</button>`).join(''); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b || done) return; const r = R[ri]; if (+b.dataset.i !== r.a) { fb(el, false, (r.no && r.no[b.dataset.i]) || 'Pas ce morceau. Relis la ligne de gauche à droite.'); return; }
    ok.add(ri); if (ri < R.length - 1) { ri++; draw(); fb(el, true, `<b>Oui.</b> ${r.w}`); } else { done = true; draw(); fb(el, true, `<b>Tu sais lire cette ligne.</b> ${r.w}`); solve(); } });
  draw(); fb(el, true, 'Clique le morceau qui répond à la question.');
};

// ===================================================================== 3. svport : le hall aux guichets, une demande arrive, quel port ?
// opts = { doors: [[port, 'TCP', 'service']…], rounds: [{ q, a: index, w }] }
W.svport = (el, o = {}, solve = () => {}) => {
  const R = o.rounds, D = o.doors; let ri = 0, done = false, err = 0; const lit = new Set();
  el.innerHTML = `<div class="game bsv-g"><div class="bsv-g-q"></div><div class="bsv-g-hall"><div class="bsv-g-req"><small>Un client arrive</small><b></b></div><div class="bsv-g-doors" role="group" aria-label="Ports de srv-atelier"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => { $(el, '.bsv-g-q').innerHTML = done ? '<b>Tous les clients sont servis.</b>' : head(ri, R.length, 'À quel guichet l\'envoyer ?'); $(el, '.bsv-g-req b').innerHTML = R[ri].q; $(el, '.bsv-g-doors').innerHTML = D.map((d, i) => `<button type="button" data-d="${i}" class="${lit.has(i) ? 'y' : ''}"><small>port</small><b>${d[0]}</b><span>${lit.has(i) ? `${d[2]} · ${d[1]}` : '?'}</span></button>`).join(''); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b || done) return; const r = R[ri], i = +b.dataset.d; if (i !== r.a) { err++; fb(el, false, `Le guichet ${D[i][0]} s'occupe d'autre chose : ${D[i][3]}.`); return; } lit.add(i); if (ri < R.length - 1) { ri++; draw(); fb(el, true, `<b>Oui, port ${D[i][0]}.</b> ${r.w}`); } else { done = true; draw(); fb(el, true, `<b>${err ? 'Tout le monde est servi.' : 'Sans une erreur.'}</b> ${r.w}`); solve(); } });
  draw(); fb(el, true, 'Clique le numéro de port. Les services trouvés s\'affichent sous leur guichet.');
};

// ===================================================================== 4. svdora : jouer l'échange DHCP, message après message
// opts = { srv, cl, ip, bail }
W.svdora = (el, o = {}, solve = () => {}) => {
  const M = [['c', 'DISCOVER', 'Y a-t-il un serveur DHCP ?', 'à tout le réseau', 'Le poste n\'a pas d\'adresse et ne connaît personne : il crie dans tout le réseau.'], ['s', 'OFFER', `Je te propose ${o.ip || '10.10.60.22'}.`, 'au poste', 'Le serveur choisit une adresse libre de sa plage. Rien n\'est encore réservé.'], ['c', 'REQUEST', `D'accord, je prends ${o.ip || '10.10.60.22'}.`, 'à tout le réseau', 'Le poste répond encore à tout le monde : si deux serveurs ont proposé, l\'autre sait qu\'il n\'est pas choisi.'], ['s', 'ACK', `C'est à toi pour ${o.bail || '4 heures'}. Passerelle : 10.10.60.1.`, 'au poste', 'ACK veut dire « reçu, confirmé ». Le serveur note le bail, le poste règle sa carte.']];
  let k = 0, bad = null, done = false; const mix = [2, 0, 3, 1];
  el.innerHTML = '<div class="game bsv-g"><div class="bsv-g-q"></div><div class="bsv-g-dora"><div class="bsv-g-who"><b>PC-ATEL01</b><small>client, port 68</small></div><ol class="bsv-g-lane" aria-label="Messages échangés"></ol><div class="bsv-g-who"><b>srv-atelier</b><small>serveur, port 67</small></div></div><div class="bsv-g-pool"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { $(el, '.bsv-g-q').innerHTML = done ? '<b>Le poste a son adresse.</b>' : `<b>Message ${k + 1} / 4.</b> ${k ? 'Et ensuite ?' : 'Le poste vient de s\'allumer. Qui parle en premier ?'}`; $(el, '.bsv-g-lane').innerHTML = M.map((m, i) => i < k ? `<li class="${m[0]} in"><b>${m[1]}</b><span>${m[2]}</span><small>${m[3]}</small></li>` : `<li class="empty"><span>${i + 1}</span></li>`).join(''); $(el, '.bsv-g-pool').innerHTML = done ? '' : mix.filter(i => i >= k).map(i => `<button type="button" class="chip bsv-g-msg ${M[i][0]}" data-m="${i}"><small>${M[i][0] === 'c' ? 'Le poste dit' : 'Le serveur dit'}</small>${M[i][2]}</button>`).join(''); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b || done) return; const i = +b.dataset.m; if (i !== k) { fb(el, false, ['Personne ne connaît encore le poste : il doit d\'abord se manifester.', 'Le poste vient de demander. C\'est au serveur de proposer quelque chose.', 'Le serveur a proposé : le poste doit d\'abord accepter.', 'Le poste a accepté. Il attend la confirmation.'][k]); return; } k++; if (k === 4) done = true; draw(); fb(el, true, `<b>${M[i][1]}.</b> ${M[i][4]}`); if (done) solve(); });
  draw(); fb(el, true, 'Choisis le bon message. Les noms anglais apparaissent au fur et à mesure.');
};

// ===================================================================== 5. svplage : choisir une plage DHCP sur la carte des adresses
// opts = { need: 25, used: { 5: 'srv-atelier', … }, from, to }
W.svplage = (el, o = {}, solve = () => {}) => {
  const U = Object.assign({ 0: 'le réseau', 1: 'la passerelle', 63: 'la diffusion' }, o.used || {}), need = o.need || 25; let a = o.from == null ? 2 : o.from, b = o.to == null ? 40 : o.to, done = false; const uid = 'svp' + Math.random().toString(36).slice(2, 7);
  el.innerHTML = `<div class="game bsv-g"><div class="bsv-g-q">${o.q || `Donne au moins <b>${need}</b> adresses aux postes, sans toucher à celles qui sont déjà prises.`}</div><div class="bsv-g-grid" aria-hidden="true"></div><div class="bsv-g-sliders"><label for="${uid}a">Début : <b>10.10.60.<span data-va></span></b><input type="range" id="${uid}a" min="0" max="63"></label><label for="${uid}b">Fin : <b>10.10.60.<span data-vb></span></b><input type="range" id="${uid}b" min="0" max="63"></label></div><div class="bsv-g-meter" aria-live="polite"></div><div class="bsv-g-act"><button type="button" class="btn sm" data-ok>Valider la plage</button></div><div class="gfb" aria-live="polite"></div></div>`;
  const ia = $(el, `#${uid}a`), ib = $(el, `#${uid}b`); ia.value = a; ib.value = b; const hit = () => Object.keys(U).map(Number).filter(n => n >= a && n <= b);
  const draw = () => { a = +ia.value; b = +ib.value; $(el, '[data-va]').textContent = a; $(el, '[data-vb]').textContent = b; $(el, '.bsv-g-grid').innerHTML = Array.from({ length: 64 }, (_, n) => `<i class="${n >= a && n <= b ? 'on' : ''} ${U[n] ? 'used' : ''}" title="${U[n] || ''}">${n}</i>`).join(''); const n = Math.max(0, b - a + 1); $(el, '.bsv-g-meter').innerHTML = `<b>${n}</b> adresse${n > 1 ? 's' : ''} dans la plage${hit().length ? ` · <span>conflit avec ${hit().map(x => U[x]).join(', ')}</span>` : ''}`; };
  [ia, ib].forEach(i => i.addEventListener('input', draw)); el.addEventListener('click', e => { if (done || !e.target.closest('[data-ok]')) return; const n = b - a + 1, h = hit(); if (n < 1) { fb(el, false, 'La fin doit venir après le début.'); return; } if (h.length) { fb(el, false, `La plage contient .${h[0]}, déjà prise par ${U[h[0]]}. Le serveur pourrait la donner à un poste : deux machines auraient la même adresse.`); return; } if (n < need) { fb(el, false, `Seulement ${n} adresses : il en faut ${need}. Au-delà, un poste de plus resterait sans réseau.`); return; } done = true; ia.disabled = ib.disabled = true; $(el, '[data-ok]').remove(); fb(el, true, `<b>Bonne plage : 10.10.60.${a} - 10.10.60.${b}.</b> ${o.w || 'Les adresses fixes restent en dehors, et il y a de la marge.'}`); solve(); });
  draw(); fb(el, true, 'Les cases rayées sont déjà prises. Déplace les deux curseurs.');
};

// ===================================================================== 6. svzone : construire une zone DNS et l'interroger en direct
// opts.rounds = [{ q, name, types: ['A', 'CNAME'], vals: ['…'], a: [typeIdx, valIdx], w, no: { 'type|val': '…' } }]
W.svzone = (el, o = {}, solve = () => {}) => {
  const Z = 'atelier.aurora-sport.fr', R = o.rounds; let ri = 0, t = 0, v = 0, done = false, wait = false; const lines = [['@', 'NS', 'srv-atelier.' + Z + '.'], ['srv-atelier', 'A', '10.10.60.5']]; const uid = 'svz' + Math.random().toString(36).slice(2, 7);
  el.innerHTML = '<div class="game bsv-g"><div class="bsv-g-q"></div><div class="bsv-g-zone"><pre class="bsv-g-zf" aria-label="Fichier de zone"></pre><div class="bsv-g-zt"><small>Ce que BIND comprend</small><code></code></div></div><div class="bsv-g-zc"></div><div class="gfb" aria-live="polite"></div></div>';
  const full = n => n.endsWith('.') ? n : n === '@' ? Z + '.' : `${n}.${Z}.`, row = ([n, y, x]) => `${n.padEnd(13)}IN ${y.padEnd(6)}${x}`;
  const draw = () => { const r = R[ri], c = [r.name, r.types[t], r.vals[v]]; $(el, '.bsv-g-q').innerHTML = done ? '<b>La zone est complète.</b>' : head(ri, R.length, r.q); $(el, '.bsv-g-zf').innerHTML = lines.map(l => esc(row(l))).join('\n') + (wait || done ? '' : `\n<b>${esc(row(c))}</b>`); $(el, '.bsv-g-zt code').textContent = wait || done ? '' : `${full(c[0])} → ${c[1] === 'A' ? c[2] : full(c[2])}`;
    $(el, '.bsv-g-zc').innerHTML = wait ? next('Enregistrement suivant') : done ? '' : `<label for="${uid}t">Type<select id="${uid}t">${r.types.map((x, i) => `<option value="${i}" ${i === t ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label for="${uid}v">Valeur<select id="${uid}v">${r.vals.map((x, i) => `<option value="${i}" ${i === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label><button type="button" class="btn sm" data-ok>Ajouter la ligne</button>`; };
  el.addEventListener('change', e => { if (e.target.id === uid + 't') t = +e.target.value; if (e.target.id === uid + 'v') v = +e.target.value; const id = e.target.id; draw(); const n = el.querySelector('#' + id); if (n) n.focus(); });
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; t = v = 0; wait = false; draw(); fb(el, true, 'Choisis le type et la valeur, puis lis ce que BIND comprendra.'); return; } if (done || wait || !e.target.closest('[data-ok]')) return; const r = R[ri]; if (t !== r.a[0] || v !== r.a[1]) { fb(el, false, (r.no && r.no[`${t}|${v}`]) || 'Relis la ligne « Ce que BIND comprend » : est-ce bien ce que tu voulais dire ?'); return; } lines.push([r.name, r.types[t], r.vals[v]]); if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Ligne ajoutée.</b> ${r.w}`); if (done) solve(); });
  draw(); fb(el, true, 'Choisis le type et la valeur, puis lis ce que BIND comprendra.');
};

// ===================================================================== 7. svfaute : trouver la ligne fautive d'un vrai fichier, avec le message de l'outil
// opts.rounds = [{ file, txt: 'lignes', tool: 'kea'|'zone'|'nginx'|'sshd'|'conf', a: index de ligne, fix: 'ligne corrigée', w, no? }]
W.svfaute = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, done = false, wait = false;
  const verdict = r => { const f = r.file; if (r.msg) return r.msg; if (r.tool === 'kea') return 'Syntax check failed with: ' + X.keaCheck(r.txt, f).err; if (r.tool === 'zone') return X.parseZone(r.txt, 'atelier.aurora-sport.fr', f).out.join('\n'); return ''; };
  el.innerHTML = '<div class="game bsv-g"><div class="bsv-g-q"></div><div class="bsv-g-err" role="status"></div><div class="bsv-g-code" role="group" aria-label="Lignes du fichier"></div><div class="bsv-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri], ls = r.txt.replace(/\n$/, '').split('\n'), ok = wait || done; $(el, '.bsv-g-q').innerHTML = head(ri, R.length, r.q || 'Quelle ligne faut-il corriger ?'); $(el, '.bsv-g-err').innerHTML = `<small>${esc(r.cmd)}</small><code>${ok ? 'Plus aucune erreur.' : esc(verdict(r))}</code>`; $(el, '.bsv-g-err').classList.toggle('y', ok); $(el, '.bsv-g-code').innerHTML = `<small>${esc(r.file)}</small>` + ls.map((l, i) => `<button type="button" data-l="${i}" class="${ok && i === r.a ? 'y' : ''}"><i>${i + 1}</i><span>${esc(ok && i === r.a ? r.fix : l) || '&nbsp;'}</span></button>`).join(''); $(el, '.bsv-g-act').innerHTML = wait ? next('Fichier suivant') : ''; };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; wait = false; draw(); fb(el, true, 'Lis d\'abord le message, puis cherche la ligne.'); return; } const b = e.target.closest('[data-l]'); if (!b || done || wait) return; const r = R[ri], i = +b.dataset.l; if (i !== r.a) { fb(el, false, i === r.a + 1 ? 'Tu es tout près. L\'outil s\'arrête là où il ne comprend plus : la faute est souvent juste avant.' : r.no || 'Cette ligne est juste. Le message cite un numéro de ligne : pars de là.'); return; } if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Trouvé.</b> ${r.w}`); if (done) solve(); });
  draw(); fb(el, true, 'Lis d\'abord le message, puis cherche la ligne.');
};

// ===================================================================== 8. svetage : suivre une demande étage par étage et trouver celui qui bloque
// opts = { rounds: [{ q, r: [true|false|null × étages], obs: ['ce qu'on voit', …], a: index, w }] }
const ETG = [['Adresse', 'ipconfig'], ['Passerelle', 'ping 10.10.60.1'], ['Nom', 'nslookup'], ['Port', 'Test-NetConnection'], ['Service', 'curl.exe']];
W.svetage = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, open = 0, done = false, wait = false;
  el.innerHTML = '<div class="game bsv-g"><div class="bsv-g-q"></div><ol class="bsv-g-floors"></ol><div class="bsv-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri]; $(el, '.bsv-g-q').innerHTML = head(ri, R.length, r.q); $(el, '.bsv-g-floors').innerHTML = ETG.map(([n, c], i) => { const s = i < open || wait || done ? (r.r[i] ? 'y' : 'n') : ''; return `<li class="${s}"><button type="button" data-t="${i}" ${i > open || wait || done ? 'disabled' : ''}><b>${n}</b><code>${c}</code></button><span>${i < open ? r.obs[i] : i === open && !wait && !done ? 'À tester' : ''}</span>${i < open && !wait && !done ? `<button type="button" class="chip" data-f="${i}">C'est ici que ça bloque</button>` : ''}</li>`; }).join(''); $(el, '.bsv-g-act').innerHTML = wait ? next('Panne suivante') : ''; };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; open = 0; wait = false; draw(); fb(el, true, 'Nouvelle panne : commence par le bas de la pile, l\'adresse.'); return; } if (done || wait) return; const r = R[ri], t = e.target.closest('[data-t]'), f = e.target.closest('[data-f]'); if (t && +t.dataset.t === open) { open++; draw(); fb(el, true, r.r[open - 1] ? 'Cet étage tient. Continue, ou désigne le coupable.' : 'Cet étage ne répond pas comme prévu.'); return; } if (f) { if (+f.dataset.f !== r.a) { fb(el, false, r.r[+f.dataset.f] ? 'Ce test a réussi : cet étage est hors de cause.' : 'Cet étage échoue, mais un étage plus bas échoue aussi : c\'est lui la cause.'); return; } if (ri < R.length - 1) wait = true; else done = true; open = R[ri].a + 1; draw(); fb(el, true, `<b>Bien vu.</b> ${r.w}`); if (done) solve(); } });
  draw(); fb(el, true, 'Lance les tests dans l\'ordre, puis désigne l\'étage qui bloque.');
};

// ===================================================================== 9. svtrace : la trace pour le portfolio (gardée dans ce navigateur seulement)
W.svtrace = (el, o = {}, solve = () => {}) => {
  const key = 'uptime-trace-' + o.id; let v = ['', '', ''], done = false; try { v = JSON.parse(localStorage.getItem(key)) || v; } catch (e) { /* stockage indisponible : la trace reste à l'écran */ }
  const F = ['Ce que j\'ai fait', 'Pourquoi', 'Comment je l\'ai vérifié']; const uid = 'svt' + Math.random().toString(36).slice(2, 7);
  el.innerHTML = `<div class="game bsv-g bsv-g-trace"><p class="bsv-g-tnote">Compétence travaillée : <b>${o.codes}</b>. Écris une phrase par case, comme si tu l'expliquais à un jury.</p>${F.map((f, i) => `<label for="${uid}${i}"><b>${f}</b><textarea id="${uid}${i}" data-i="${i}" rows="2" maxlength="400">${esc(v[i])}</textarea></label>`).join('')}<div class="bsv-g-act"><button type="button" class="btn ghost sm" data-ex>Voir un exemple</button><button type="button" class="btn ghost sm" data-copy>Copier</button><button type="button" class="btn sm" data-save>Garder ma trace</button></div><div class="bsv-g-ex" hidden>${o.ex.map((x, i) => `<p><b>${F[i]}.</b> ${x}</p>`).join('')}</div><div class="gfb" aria-live="polite"></div></div>`;
  const read = () => [...el.querySelectorAll('textarea')].map(t => t.value.trim());
  el.addEventListener('click', e => { if (e.target.closest('[data-ex]')) { const x = $(el, '.bsv-g-ex'); x.hidden = !x.hidden; return; } const t = read(); if (e.target.closest('[data-copy]')) { const s = F.map((f, i) => `${f} : ${t[i]}`).join('\n'); const p = navigator.clipboard && navigator.clipboard.writeText(s); if (p) p.then(() => fb(el, true, 'Trace copiée. Colle-la dans ton portfolio.'), () => fb(el, false, 'La copie est bloquée par le navigateur. Sélectionne le texte à la main.')); return; }
    if (!e.target.closest('[data-save]')) return; const k = t.findIndex(x => x.length < 15); if (k >= 0) { fb(el, false, `Il manque une vraie phrase dans « ${F[k]} ». L'exemple peut t'aider, mais écris avec tes mots.`); el.querySelector(`[data-i="${k}"]`).focus(); return; }
    let ok = true; try { localStorage.setItem(key, JSON.stringify(t)); } catch (er) { ok = false; } fb(el, true, ok ? '<b>Trace gardée dans ce navigateur.</b> Copie-la aussi dans ton portfolio : vider le navigateur l\'effacerait.' : '<b>Trace prête.</b> Ce navigateur refuse de la garder : copie-la dans ton portfolio.'); if (!done) { done = true; solve(); } });
  fb(el, true, 'Trois phrases suffisent. Pas de mot de passe ni de donnée personnelle dans une trace.');
};
})(typeof window !== 'undefined' ? window : globalThis);
