/* Uptime · Analyse de risque et PSSI — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .rk-g-* dans course.css.
   Aucun résultat n'est écrit en dur : gravité, menace, vraisemblance et niveaux sont recalculés avec les règles du modèle (G.RK). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, RK = G.RK;
const { esc } = K; const { num, eur, clamp } = RK.util;
const lvlTag = l => `<span class="rk-g-lvl rk-g-l${l}">${esc(RK.LEVELS[l])}</span>`;

// ===================================================================== 1. Coter un événement redouté (gravité = impact le plus fort)
// opts.rounds = [{ t, facts: [5 phrases, ordre de RK.DIMS], want: { mis, fin, jur, img, per }, w }]
W.rkGrav = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const cur = {};
  const draw = () => {
    const full = RK.DIMS.every(([k]) => cur[k]);
    const gNow = full ? Math.max(...RK.DIMS.map(([k]) => cur[k])) : null;
    b.innerHTML = `<div class="rk-g rk-g-card"><small>Événement redouté</small><b>${esc(r.t)}</b></div>
      <div class="rk-g-dims">${RK.DIMS.map(([k, t, lab], i) => `<fieldset class="rk-g-dim"><legend>${esc(t)}</legend><p>${esc(r.facts[i])}</p>
        <div class="rk-g-sc" role="radiogroup" aria-label="${esc(t)}">${lab.map((x, j) => `<button type="button" data-k="${k}" data-v="${j + 1}" class="${cur[k] === j + 1 ? 'on' : ''}" aria-pressed="${cur[k] === j + 1}" title="${esc(x)}"><b>${j + 1}</b><span>${esc(x)}</span></button>`).join('')}</div></fieldset>`).join('')}</div>
      <div class="rk-g-foot"><span>Gravité calculée : ${gNow ? `<b class="rk-g-gv g${gNow}">G${gNow} · ${esc(RK.GSHORT[gNow])}</b>` : '<i>cote les cinq dimensions</i>'}</span><button type="button" class="btn sm" data-go ${full ? '' : 'disabled'}>Valider la cotation</button></div>`;
  };
  draw();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return;
    const s = e.target.closest('[data-k]'); if (s) { cur[s.dataset.k] = +s.dataset.v; draw(); return; }
    if (!e.target.closest('[data-go]')) return; b.dataset.lock = 1;
    const gMe = Math.max(...RK.DIMS.map(([k]) => cur[k])), gWant = Math.max(...Object.values(r.want));
    const off = RK.DIMS.filter(([k]) => cur[k] !== r.want[k]).map(([k, t]) => `${t} (${r.want[k]} attendu, ${cur[k]} saisi)`);
    b.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (+x.dataset.v === r.want[x.dataset.k]) x.classList.add('right'); else if (x.classList.contains('on')) x.classList.add('wrong'); });
    b.querySelector('[data-go]').disabled = true;
    done(gMe === gWant, `Gravité attendue : <b>G${gWant} · ${esc(RK.GSHORT[gWant])}</b>${gMe !== gWant ? `, tu obtiens G${gMe}` : ''}. ${off.length ? `Écarts de cotation : ${esc(off.join(' ; '))}. ` : 'Cotation identique à celle de l\'atelier. '}${r.w || ''}`);
  });
}, solve, o.intro || 'Cote chaque dimension d\'après le fait, sans te demander si c\'est probable. L\'outil prend le maximum.');

// ===================================================================== 2. Le niveau de menace d'une partie prenante
// opts.rounds = [{ name, role, d, p, m, c, w }] ; seuils de l'étude : danger 2,5, contrôle 0,9
W.rkThreat = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const thr = o.thr || { danger: 2.5, control: 0.9 }; const t = RK.threat(r, thr);
  const row = (k, v) => `<div><dt>${esc(RK.PPCRIT[k][0])}</dt><dd><b>${v}</b><small>${esc(RK.PPCRIT[k][1][v - 1])}</small></dd></div>`;
  b.innerHTML = `<div class="rk-g rk-g-card"><small>Partie prenante</small><b>${esc(r.name)}</b><p>${esc(r.role)}</p><dl class="rk-g-dl">${row('d', r.d)}${row('p', r.p)}${row('m', r.m)}${row('c', r.c)}</dl></div>
    <div class="rk-g-zones" role="group" aria-label="Zone de la cartographie">${['danger', 'control', 'watch'].map(z => `<button type="button" data-z="${z}" class="rk-g-z ${z}"><b>${esc(RK.ZONES[z])}</b><small>${z === 'danger' ? `menace ≥ ${num(thr.danger, 1)}` : z === 'control' ? `de ${num(thr.control, 1)} à ${num(thr.danger, 1)}` : `menace < ${num(thr.control, 1)}`}</small></button>`).join('')}</div><div class="rk-g-out"></div>`;
  b.addEventListener('click', e => {
    const z = e.target.closest('[data-z]'); if (!z || b.dataset.lock) return; b.dataset.lock = 1;
    b.querySelectorAll('[data-z]').forEach(x => { x.disabled = true; if (x.dataset.z === t.zone) x.classList.add('right'); else if (x === z) x.classList.add('wrong'); });
    b.querySelector('.rk-g-out').innerHTML = `<div class="rk-g-formula"><span>${r.d} × ${r.p} = <b>${t.expo}</b></span><i>÷</i><span>${r.m} × ${r.c} = <b>${t.fiab}</b></span><i>=</i><span class="${t.zone}"><b>${num(t.men, 2)}</b></span></div>`;
    done(z.dataset.z === t.zone, `Exposition ${t.expo} (dépendance × pénétration) ÷ fiabilité cyber ${t.fiab} (maturité × confiance) = <b>${num(t.men, 2)}</b> : ${esc(RK.ZONES[t.zone].toLowerCase())}. ${r.w || ''}`);
  });
}, solve, o.intro || 'Exposition ÷ fiabilité : où ce prestataire tombe-t-il sur la cartographie ?');

// ===================================================================== 3. La maille la plus faible (vraisemblance d'un graphe d'attaque)
// opts.rounds = [{ t, nodes: [[id, phase 0..3, libellé, V]], edges: [[de, vers]], w }]
function paths(nodes, edges) {
  const ids = nodes.map(n => n[0]); const src = ids.filter(id => !edges.some(e => e[1] === id)); const out = [];
  const walk = (id, acc) => { if (acc.includes(id) || acc.length > 10) return; const nx = edges.filter(e => e[0] === id).map(e => e[1]); if (!nx.length) { out.push(acc.concat(id)); return; } nx.forEach(x => walk(x, acc.concat(id))); };
  src.forEach(s => walk(s, [])); return out;
}
W.rkPath = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const V = Object.fromEntries(r.nodes.map(n => [n[0], n[3]])); const ps = paths(r.nodes, r.edges);
  const vals = ps.map(p => Math.min(...p.map(id => V[id]))); const want = Math.max(...vals); const best = ps[vals.indexOf(want)];
  const cols = [[], [], [], []]; r.nodes.forEach(n => cols[n[1]].push(n)); const pos = {};
  cols.forEach((c, i) => c.forEach((n, k) => { pos[n[0]] = { x: 8 + i * 160, y: 34 + k * 70 + (3 - c.length) * 20 }; }));
  const H = Math.max(...cols.map(c => c.length), 2) * 70 + 50;
  const svg = (show) => `<svg class="rk-g-graph" viewBox="0 0 640 ${H}" role="img" aria-label="Graphe d'attaque">${RK.PHASES.map(([, t], i) => `<text x="${8 + i * 160}" y="18" class="rk-g-ph">${esc(t)}</text>`).join('')}
    ${r.edges.map(([f, t]) => { const a = pos[f], c = pos[t]; const on = show && best.indexOf(f) >= 0 && best[best.indexOf(f) + 1] === t; return `<path d="M${a.x + 140} ${a.y + 22} C${a.x + 152} ${a.y + 22} ${c.x - 12} ${c.y + 22} ${c.x} ${c.y + 22}" class="rk-g-e ${on ? 'on' : ''}"/>`; }).join('')}
    ${r.nodes.map(([id, , t, v]) => { const p = pos[id]; const on = show && best.includes(id); return `<g class="rk-g-n ${on ? 'on' : ''}"><rect x="${p.x}" y="${p.y}" width="140" height="44" rx="7"/><text x="${p.x + 7}" y="${p.y + 17}">${esc(t.length > 21 ? t.slice(0, 20) + '…' : t)}</text><text x="${p.x + 133}" y="${p.y + 36}" text-anchor="end" class="rk-g-nv v${v}">V${v}</text></g>`; }).join('')}</svg>`;
  b.innerHTML = `<div class="rk-g rk-g-card"><small>Scénario opérationnel</small><b>${esc(r.t)}</b></div><div class="rk-g-gw">${svg(false)}</div>
    <div class="rk-g-vs" role="group" aria-label="Vraisemblance du scénario">${[1, 2, 3, 4].map(v => `<button type="button" data-v="${v}"><b>V${v}</b><small>${esc(RK.VSHORT[v])}</small></button>`).join('')}</div>`;
  b.addEventListener('click', e => {
    const x = e.target.closest('[data-v]'); if (!x || b.dataset.lock) return; b.dataset.lock = 1;
    b.querySelector('.rk-g-gw').innerHTML = svg(true);
    b.querySelectorAll('[data-v]').forEach(y => { y.disabled = true; if (+y.dataset.v === want) y.classList.add('right'); else if (y === x) y.classList.add('wrong'); });
    done(+x.dataset.v === want, `Chemins : ${ps.map((p, i) => `${p.join(' → ')} vaut V${vals[i]}`).join(' ; ')}. Le scénario prend le chemin le plus vraisemblable : <b>V${want}</b>. ${r.w || ''}`);
  });
}, solve, o.intro || 'Chaque chemin vaut sa maille la plus faible ; le scénario vaut son meilleur chemin.');

// ===================================================================== 4. Où tombe le risque ? (matrice gravité × vraisemblance de l'étude)
// opts.rounds = [{ t, g, v, mods?: [[libellé, { g?: delta, v?: plafond }]], w }]
W.rkMatrix = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  let g = r.g, v = r.v; (r.mods || []).forEach(([, m]) => { if (m.g) g = clamp(g + m.g, 1, 4); if (m.v) v = Math.min(v, m.v); });
  const lvl = RK.level(g, v);
  b.innerHTML = `<div class="rk-g rk-g-card"><small>Risque</small><b>${esc(r.t)}</b><p>Brut : G${r.g} × V${r.v}.${(r.mods || []).length ? ` Mesures au plan : ${r.mods.map(m => esc(m[0])).join(' ; ')}.` : ''}</p></div>
    <p class="rk-g-ask">Clique la case du risque ${(r.mods || []).length ? '<b>résiduel</b>' : '<b>brut</b>'}.</p>
    <table class="rk-g-mx"><tbody>${[4, 3, 2, 1].map(gg => `<tr><th scope="row">G${gg}</th>${[1, 2, 3, 4].map(vv => `<td class="rk-g-m${RK.level(gg, vv)}"><button type="button" data-g="${gg}" data-v="${vv}" aria-label="G${gg} V${vv}"></button></td>`).join('')}</tr>`).join('')}<tr><td></td>${[1, 2, 3, 4].map(vv => `<th scope="col">V${vv}</th>`).join('')}</tr></tbody></table>`;
  b.addEventListener('click', e => {
    const x = e.target.closest('[data-g]'); if (!x || b.dataset.lock) return; b.dataset.lock = 1;
    b.querySelectorAll('[data-g]').forEach(y => { y.disabled = true; if (+y.dataset.g === g && +y.dataset.v === v) y.classList.add('right'); else if (y === x) y.classList.add('wrong'); });
    done(+x.dataset.g === g && +x.dataset.v === v, `G${g} × V${v} : ${lvlTag(lvl)}. ${esc(RK.ACCEPT_RULE[lvl].split(' : ')[1])} ${r.w || ''}`);
  });
}, solve, o.intro || 'Applique les mesures (une gravité baisse d\'un cran, une vraisemblance est plafonnée), puis place le risque.');

// ===================================================================== 5. Le plan au meilleur rapport (sac à dos sous enveloppe)
// opts = { env, target (niveau max toléré), risks: [{ id, t, g, v }], meas: [{ id, t, cost, eff: { <riskId>: { g?: delta, v?: plafond } } }], intro }
W.rkKnap = (el, o = {}, solve = () => {}) => {
  const on = new Set(); let won = false; const target = o.target == null ? 1 : o.target;
  const res = r => { let g = r.g, v = r.v; on.forEach(id => { const m = o.meas.find(x => x.id === id); const e = m.eff[r.id]; if (e) { if (e.g) g = clamp(g + e.g, 1, 4); if (e.v) v = Math.min(v, e.v); } }); return { g, v, l: RK.level(g, v) }; };
  const draw = () => {
    const cost = [...on].reduce((s, id) => s + o.meas.find(m => m.id === id).cost, 0); const over = cost > o.env;
    const rs = o.risks.map(r => ({ r, x: res(r) })); const ok = !over && rs.every(y => y.x.l <= target);
    el.innerHTML = `<div class="game rk-g-knap"><p class="rk-g-ask">${o.intro || ''}</p>
      <div class="rk-g-budget ${over ? 'over' : ''}"><span>Plan : <b>${eur(cost)}</b> sur ${eur(o.env)}</span><i style="width:${Math.min(100, Math.round(cost / o.env * 100))}%"></i></div>
      <div class="rk-g-kcols"><ul class="rk-g-meas">${o.meas.map(m => `<li><label><input type="checkbox" data-m="${m.id}" ${on.has(m.id) ? 'checked' : ''} ${won ? 'disabled' : ''}><span><b>${esc(m.id)}</b> ${esc(m.t)}<small>${eur(m.cost)} · ${Object.entries(m.eff).map(([rid, e]) => `${rid} : ${e.g ? `gravité ${e.g}` : `V plafonnée à ${e.v}`}`).join(', ')}</small></span></label></li>`).join('')}</ul>
      <table class="rk-g-res"><thead><tr><th>Risque</th><th>Brut</th><th>Résiduel</th></tr></thead><tbody>${rs.map(({ r, x }) => `<tr><td><b>${esc(r.id)}</b> ${esc(r.t)}</td><td>${lvlTag(RK.level(r.g, r.v))}</td><td>G${x.g} V${x.v} ${lvlTag(x.l)}</td></tr>`).join('')}</tbody></table></div>
      <div class="gfb ${won ? 'ok' : ''}" aria-live="polite">${won ? `<b>Plan tenable.</b> ${eur(cost)} engagés, aucun risque au-dessus du niveau ${esc(RK.LEVELS[target].toLowerCase())}. Ce n'est pas la mesure la plus chère qui gagne, c'est celle qui coupe le chemin le plus vraisemblable ou qui réduit la gravité là où elle est la plus forte.` : over ? 'Enveloppe dépassée : retire une mesure ou choisis-en une moins chère au même effet.' : `Objectif : aucun risque résiduel au-dessus de ${esc(RK.LEVELS[target].toLowerCase())}, sans dépasser l'enveloppe.`}</div>
      ${won ? '' : `<button type="button" class="btn sm" data-sub ${ok ? '' : 'disabled'}>Soumettre le plan</button>`}</div>`;
  };
  el.addEventListener('change', e => { const c = e.target.closest('[data-m]'); if (!c || won) return; if (c.checked) on.add(c.dataset.m); else on.delete(c.dataset.m); draw(); });
  el.addEventListener('click', e => { if (!e.target.closest('[data-sub]') || won) return; won = true; draw(); solve(); });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);
