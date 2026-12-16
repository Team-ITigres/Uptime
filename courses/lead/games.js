/* Uptime · Piloter une équipe — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .ld-g-* dans course.css.
   Les valeurs attendues sont recalculées par le modèle (G.LD) : heures de reprise, rotations, indicateurs, capacité. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, D = G.LD;
const { esc } = K; const { DT, HM, num, eur, parseNum } = D.util;
const lock = b => { if (b.dataset.lock) return true; b.dataset.lock = 1; return false; };
const askField = (label, unit, type = 'text') => `<form class="ld-g-ask" novalidate><label><span>${esc(label)}</span><input type="${type}" ${type === 'text' ? 'inputmode="decimal"' : ''} autocomplete="off" aria-label="${esc(label)}">${unit ? `<em>${esc(unit)}</em>` : ''}</label><button type="submit" class="btn sm">Valider</button></form>`;
function onAsk(b, parse, check) {
  const f = b.querySelector('.ld-g-ask'); const inp = f.querySelector('input');
  f.addEventListener('submit', e => { e.preventDefault(); const v = parse(inp.value); if (v == null || (typeof v === 'number' && isNaN(v))) { inp.classList.add('bad'); inp.focus(); return; } if (lock(b)) return; inp.disabled = true; f.querySelector('button').disabled = true; check(v, inp); });
}

// ===================================================================== 1. Le chronomètre du repos
// opts.rounds = [{ who, ctx, segs: [[type, 'HH:MM', 'HH:MM']], planned: 'HH:MM', nextDay: true, w }]
// La personne doit retrouver l'heure de reprise au plus tôt : fin de l'intervention (trajet compris) + 11 h.
W.ldRest = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const mm = t => { const v = HM.m(t); return v < 720 ? v + 1440 : v; };   // après minuit : lendemain
  const end = Math.max(...r.segs.map(s => mm(s[2]))); const want = (end + 660) % 1440;
  const tl = r.segs.map(s => { const a = mm(s[1]), z = mm(s[2]); return `<i class="ld-g-seg ${s[0]}" style="left:${(a - 1080) / 480 * 100}%;width:${(z - a) / 480 * 100}%" title="${esc(D.SEG[s[0]])} ${s[1]}–${s[2]}"></i>`; }).join('');
  b.innerHTML = `<div class="ld-g ld-g-card"><small>Relevé d'astreinte</small><b>${esc(r.who)}</b><p>${esc(r.ctx)}</p>
    <div class="ld-g-tl" role="img" aria-label="Chronologie de 18 h à 2 h">${tl}<span>18 h</span><span>22 h</span><span>2 h</span></div>
    <ul class="ld-g-segs">${r.segs.map(s => `<li><span>${esc(D.SEG[s[0]])}</span><b>${esc(HM.fr(s[1]))} – ${esc(HM.fr(s[2]))}</b></li>`).join('')}</ul>
    <p>Prise de poste planifiée le lendemain : <b>${esc(HM.fr(r.planned))}</b>.</p></div>
    ${askField('Heure de reprise au plus tôt (HH:MM)', '', 'time')}`;
  onAsk(b, v => (HM.ok(v) ? HM.m(v) : null), (v, inp) => {
    const ok = v === want; inp.classList.add(ok ? 'good' : 'bad');
    const late = HM.m(r.planned) < want;
    done(ok, `Fin réelle à ${HM.fr(HM.s(end))} (dernier trajet compris) ; 11 h de repos mènent à <b>${HM.fr(HM.s(want))}</b>. ${late ? `La prise de poste de ${HM.fr(r.planned)} doit être décalée.` : `La prise de poste de ${HM.fr(r.planned)} est compatible.`} ${r.w || ''}`);
  });
}, solve, o.intro || 'Le repos se compte à partir de la fin de l\'intervention, retour à domicile compris.');

// ===================================================================== 2. La rotation impossible
// opts = { people: [[id, nom]], weeks: ['S10', …], away: { id: [indices des semaines d'absence] }, banned: { id: 'raison' } }
W.ldRota = (el, o = {}, solve = () => {}) => {
  const P = o.people || [], Wk = o.weeks || [], away = o.away || {}, banned = o.banned || {};
  const pick = Wk.map(() => null); let solved = false;
  const issues = () => {
    const out = []; Wk.forEach((w, k) => {
      const p = pick[k]; if (!p) { out.push([k, 'non couverte']); return; }
      if (banned[p]) out.push([k, banned[p]]);
      if ((away[p] || []).includes(k)) out.push([k, 'absent(e)']);
      if (k > 0 && pick[k - 1] === p) out.push([k, 'semaines consécutives']);
    });
    const cnt = {}; pick.forEach(p => { if (p) cnt[p] = (cnt[p] || 0) + 1; });
    const max = Math.ceil(Wk.length / P.filter(p => !banned[p[0]]).length);
    Object.entries(cnt).forEach(([p, n]) => { if (n > max) pick.forEach((q, k) => { if (q === p) out.push([k, `${n} semaines (maximum ${max})`]); }); });
    return out;
  };
  const draw = () => {
    const is = issues(); const bad = new Set(is.map(x => x[0]));
    el.innerHTML = `<div class="game ld-g ld-g-rota"><p>${esc(o.intro || 'Clique une case pour affecter la semaine. Toutes les semaines doivent être couvertes, sans absent, sans semaines consécutives, de façon équitable.')}</p>
      <div class="ld-g-tw"><table><thead><tr><th scope="col">Personne</th>${Wk.map((w, k) => `<th scope="col" class="${bad.has(k) ? 'bad' : ''}">${esc(w)}</th>`).join('')}</tr></thead><tbody>
      ${P.map(([id, n]) => `<tr><th scope="row">${esc(n)}${banned[id] ? `<small> · ${esc(banned[id])}</small>` : ''}</th>${Wk.map((w, k) => `<td><button type="button" data-p="${id}" data-k="${k}" class="${pick[k] === id ? 'on' : ''} ${(away[id] || []).includes(k) ? 'away' : ''}" aria-pressed="${pick[k] === id}" aria-label="${esc(n)}, ${esc(w)}${(away[id] || []).includes(k) ? ', absent(e)' : ''}">${pick[k] === id ? '●' : (away[id] || []).includes(k) ? '×' : ''}</button></td>`).join('')}</tr>`).join('')}
      </tbody></table></div><div class="gfb" aria-live="polite"></div></div>`;
    const fb = el.querySelector('.gfb');
    if (!is.length) { fb.innerHTML = '<b>Rotation conforme.</b> Chacun a sa part, personne n\'enchaîne deux semaines, aucune absence n\'est couverte par défaut.'; if (!solved) { solved = true; solve(); } }
    else fb.innerHTML = `${is.length} point(s) à corriger : ${is.slice(0, 3).map(([k, t]) => `${esc(Wk[k])} ${esc(t)}`).join(' ; ')}${is.length > 3 ? '…' : ''}`;
  };
  el.addEventListener('click', e => { const t = e.target.closest('button[data-p]'); if (!t) return; const k = +t.dataset.k; pick[k] = pick[k] === t.dataset.p ? null : t.dataset.p; draw(); const n = el.querySelector(`button[data-p="${t.dataset.p}"][data-k="${k}"]`); if (n) n.focus(); });
  draw();
};

// ===================================================================== 3. L'atelier SMART
// opts.rounds = [{ who, role, pieces: { obj: [[t, ok]], ind: [[t, ok]], target: [[t, ok]], due: [[t, ok]] }, w }]
const PARTS = [['obj', 'Objectif'], ['ind', 'Indicateur'], ['target', 'Cible'], ['due', 'Échéance']];
W.ldSmart = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const sel = {};
  const draw = () => {
    b.innerHTML = `<div class="ld-g ld-g-card"><small>Entretien annuel</small><b>${esc(r.who)}</b><p>${esc(r.role)}</p></div>
      ${PARTS.map(([k, t]) => `<div class="ld-g ld-g-step"><span>${esc(t)}</span><div class="ld-g-chips">${r.pieces[k].map((p, i) => `<button type="button" data-k="${k}" data-i="${i}" class="${sel[k] === i ? 'on' : ''}" aria-pressed="${sel[k] === i}">${esc(p[0])}</button>`).join('')}</div></div>`).join('')}
      <div class="ld-g-fa"><button type="button" class="btn sm" data-go ${PARTS.every(([k]) => sel[k] != null) ? '' : 'disabled'}>Valider l'objectif</button></div>`;
  };
  draw();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const c = e.target.closest('[data-k]');
    if (c) { sel[c.dataset.k] = +c.dataset.i; draw(); return; }
    if (e.target.closest('[data-go]')) { b.dataset.lock = 1; const bad = PARTS.filter(([k]) => !r.pieces[k][sel[k]][1]);
      b.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; const ok = r.pieces[x.dataset.k][+x.dataset.i][1]; if (ok) x.classList.add('right'); else if (sel[x.dataset.k] === +x.dataset.i) x.classList.add('wrong'); });
      done(!bad.length, `${bad.length ? `À revoir : ${bad.map(([, t]) => t.toLowerCase()).join(', ')}. ` : ''}${r.w || ''}`); }
  });
}, solve, o.intro || 'Assemble un objectif spécifique, mesurable, atteignable, réaliste et daté.');

// ===================================================================== 4. Le bon chiffre
// opts.rounds = [{ kind: 'avail' | 'mttr' | 'penalty', t, rows, days?, fee?, pct?, cap?, gtr?, w }]
const calc = r => {
  if (r.kind === 'avail') { const down = r.rows.filter(x => !x[2]).reduce((s, x) => s + x[1], 0); return { v: Math.round(10000 * (1 - down / (r.days * 1440))) / 100, unit: '%', tol: 0.011, how: `${down} min non planifiées sur ${num(r.days * 1440)} min : 1 − ${down} ÷ ${num(r.days * 1440)}` }; }
  if (r.kind === 'mttr') { const l = r.rows.filter(x => !x[2]); const t = l.reduce((s, x) => s + x[1], 0); return { v: Math.round(t / l.length), unit: 'min', tol: 1, how: `${t} min ÷ ${l.length} incidents non planifiés` }; }
  const n = r.rows.filter(x => x[2] === 'P1' && !x[3] && x[1] > r.gtr).length; const raw = n * r.pct / 100 * r.fee; const cap = r.cap / 100 * r.fee;
  return { v: Math.min(raw, cap), unit: '€', tol: 0.5, how: `${n} P1 hors délai × ${r.pct} % × ${eur(r.fee)} = ${eur(raw)}, plafond ${eur(cap)}` };
};
W.ldMetric = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const c = calc(r);
  const head = r.kind === 'penalty' ? '<th>Ticket</th><th>Durée</th><th>Priorité</th><th>Exclu</th>' : '<th>Incident</th><th>Durée</th><th>Type</th>';
  b.innerHTML = `<div class="ld-g ld-g-card"><small>${esc(r.kind === 'avail' ? 'Disponibilité' : r.kind === 'mttr' ? 'Temps moyen de rétablissement' : 'Pénalités contractuelles')}</small><b>${esc(r.t)}</b>
    <div class="ld-g-tw"><table><thead><tr>${head}</tr></thead><tbody>${r.rows.map(x => r.kind === 'penalty' ? `<tr><td>${esc(x[0])}</td><td>${HM.dur(x[1])}</td><td>${esc(x[2])}</td><td>${x[3] ? 'oui' : 'non'}</td></tr>` : `<tr><td>${esc(x[0])}</td><td>${x[1]} min</td><td>${x[2] ? 'maintenance planifiée' : 'incident'}</td></tr>`).join('')}</tbody></table></div>
    ${r.kind === 'avail' ? `<p>Période : ${r.days} jours.</p>` : r.kind === 'penalty' ? `<p>Redevance ${eur(r.fee)} · ${r.pct} % par P1 au-delà de ${r.gtr / 60} h · plafond ${r.cap} %.</p>` : ''}</div>
    ${askField(r.kind === 'avail' ? 'Disponibilité (deux décimales)' : r.kind === 'mttr' ? 'MTTR (minutes, arrondi)' : 'Montant à notifier', c.unit)}`;
  onAsk(b, v => parseNum(v), (v, inp) => { const ok = Math.abs(v - c.v) <= c.tol; inp.classList.add(ok ? 'good' : 'bad'); done(ok, `${c.how} = <b>${num(c.v, c.unit === '%' ? 2 : 0)} ${c.unit}</b>. ${r.w || ''}`); });
}, solve, o.intro || 'Calcule à partir du journal, comme pour le comité de direction.');

// ===================================================================== 5. La capacité du trimestre
// opts = { cap, items: [[id, libellé, effort, nature, valeur]], must: [ids], minValue }
W.ldCapacity = (el, o = {}, solve = () => {}) => {
  const it = o.items || []; const on = new Set(o.must || []); let solved = false;
  const draw = () => {
    const load = it.filter(x => on.has(x[0])).reduce((s, x) => s + x[2], 0); const val = it.filter(x => on.has(x[0])).reduce((s, x) => s + x[4], 0);
    const miss = (o.must || []).filter(m => !on.has(m)); const over = load > o.cap; const ok = !over && !miss.length && val >= o.minValue;
    el.innerHTML = `<div class="game ld-g ld-g-cap"><p>${esc(o.intro || 'Compose le trimestre : les projets de sécurité sont imposés, le reste se choisit pour tenir dans la capacité en maximisant la valeur métier.')}</p>
      <div class="ld-g-gauge" role="img" aria-label="${load} jours-homme sur ${o.cap}"><i class="${over ? 'over' : ''}" style="width:${Math.min(100, load / o.cap * 100)}%"></i><span>${load} / ${o.cap} j-h · valeur ${val}</span></div>
      <ul class="ld-g-items">${it.map(x => `<li><button type="button" data-id="${x[0]}" class="${on.has(x[0]) ? 'on' : ''} ${(o.must || []).includes(x[0]) ? 'must' : ''}" aria-pressed="${on.has(x[0])}"><b>${esc(x[1])}</b><small>${x[2]} j-h · ${esc(x[3])} · valeur ${x[4]}</small></button></li>`).join('')}</ul>
      <div class="gfb" aria-live="polite">${ok ? '<b>Trimestre tenable.</b> Ce qui ne rentre pas part en arbitrage au comité de direction, avec son coût et ses options.' : over ? `Dépassement de ${load - o.cap} j-h : l'équipe ne le fera pas, ou le fera le soir.` : miss.length ? 'Un projet de sécurité imposé manque : le retirer revient à accepter un risque, ce n\'est pas ta décision.' : `Valeur ${val} : il reste de la capacité à mieux employer (objectif ${o.minValue}).`}</div></div>`;
    if (ok && !solved) { solved = true; solve(); }
  };
  el.addEventListener('click', e => { const t = e.target.closest('button[data-id]'); if (!t) return; const id = t.dataset.id; if (on.has(id)) on.delete(id); else on.add(id); draw(); const n = el.querySelector(`button[data-id="${id}"]`); if (n) n.focus(); });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);
