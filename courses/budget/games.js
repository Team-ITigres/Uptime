/* Uptime · Budget et achats — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .bg-g-* dans course.css.
   Les valeurs attendues sont recalculées par le modèle (G.BG) : aucun résultat n'est écrit en dur dans les données des manches. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, B = G.BG;
const { esc } = K; const { eur, num, parseNum, DT, r2, MONTHS } = B.util;
const lock = b => { if (b.dataset.lock) return true; b.dataset.lock = 1; return false; };
// champ numérique + bouton Valider, réutilisé par les jeux de calcul
const askNum = (unit, label) => `<form class="bg-g-ask" novalidate><label><span>${esc(label)}</span><input type="text" inputmode="decimal" autocomplete="off" aria-label="${esc(label)}"><em>${esc(unit)}</em></label><button type="submit" class="btn sm">Valider</button></form>`;
function onNum(b, check) {
  const f = b.querySelector('.bg-g-ask'); const inp = f.querySelector('input');
  f.addEventListener('submit', e => { e.preventDefault(); const v = parseNum(inp.value); if (isNaN(v)) { inp.classList.add('bad'); inp.focus(); return; } if (lock(b)) return; inp.classList.remove('bad'); inp.disabled = true; f.querySelector('button').disabled = true; check(v, inp); });
}

// ===================================================================== 1. Le grand livre : nature puis compte
// opts.rounds = [{ t, d, nat: 'OPEX' | 'CAPEX', acct, w }]
const LEDGER = ['205', '2183', '6063', '6135', '6156', '651', '604'];
W.bgLedger = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  let nat = '';
  const draw = () => {
    b.innerHTML = `<div class="bg-g bg-g-card"><small>Devis reçu</small><b>${esc(r.t)}</b><p>${esc(r.d || '')}</p></div>
      <div class="bg-g bg-g-step"><span>1. Nature</span><div class="bg-g-two">${['OPEX', 'CAPEX'].map(n => `<button type="button" data-nat="${n}" class="${nat === n ? 'on' : ''}" aria-pressed="${nat === n}">${n === 'OPEX' ? 'OPEX · charge de l\'exercice' : 'CAPEX · immobilisation'}</button>`).join('')}</div></div>
      <div class="bg-g bg-g-step ${nat ? '' : 'off'}"><span>2. Compte</span><div class="bg-g-accts">${LEDGER.filter(a => !nat || B.ACCOUNTS[a].nat === nat).map(a => `<button type="button" data-acct="${a}" ${nat ? '' : 'disabled'}><b>${a}</b>${esc(B.ACCOUNTS[a].t.split(' (')[0])}</button>`).join('')}</div></div>`;
  };
  draw();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return;
    const n = e.target.closest('[data-nat]'); if (n) { nat = n.dataset.nat; draw(); return; }
    const a = e.target.closest('[data-acct]'); if (!a || !nat) return; b.dataset.lock = 1;
    const ok = nat === r.nat && a.dataset.acct === r.acct;
    b.querySelectorAll('button').forEach(x => { x.disabled = true; if (x.dataset.acct === r.acct && nat === r.nat) x.classList.add('right'); else if (x === a) x.classList.add('wrong'); });
    done(ok, `${ok ? '' : `Attendu : ${r.nat}, compte ${r.acct} (${B.ACCOUNTS[r.acct].t.split(' (')[0]}). `}${r.w || ''}`);
  });
}, solve, o.intro || 'Pour chaque devis : la nature d\'abord, le compte ensuite.');

// ===================================================================== 2. La première dotation (linéaire, prorata 30/360)
// opts.rounds = [{ t, base, years, start: 'AAAA-MM-JJ', ask: 'first' | 'vnc', w }]
const sched = rows => { const max = Math.max(1, ...rows.map(x => x.dot)); return `<div class="bg-g bg-g-sched" role="img" aria-label="Plan d'amortissement">${rows.map(x => `<div><span>${x.y}</span><i style="width:${Math.round(x.dot / max * 100)}%"></i><b>${eur(x.dot)}</b><small>VNC ${eur(x.vnc)}</small></div>`).join('')}</div>`; };
W.bgAmort = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const rows = B.amort({ base: r.base, years: r.years, start: r.start, mode: 'lin' }); const y1 = rows[0];
  const vnc = r.ask === 'vnc'; const want = vnc ? y1.vnc : y1.dot; const days = DT.d360(r.start, `${DT.y(r.start) + 1}-01-01`);
  b.innerHTML = `<div class="bg-g bg-g-card"><small>Fiche d'immobilisation</small><b>${esc(r.t)}</b>
      <dl class="bg-g-dl"><dt>Base amortissable HT</dt><dd>${eur(r.base)}</dd><dt>Durée</dt><dd>${r.years} ans, linéaire</dd><dt>Mise en service</dt><dd>${esc(DT.long(r.start))}</dd><dt>Prorata</dt><dd>base 30/360</dd></dl></div>
    ${askNum('€', vnc ? `Valeur nette comptable au 31 décembre ${y1.y}` : `Dotation de l'exercice ${y1.y}`)}<div class="bg-g-out"></div>`;
  onNum(b, (v, inp) => { const ok = Math.abs(v - want) <= 1; inp.classList.add(ok ? 'good' : 'bad');
    b.querySelector('.bg-g-out').innerHTML = sched(rows);
    done(ok, `${eur(r.base)} ÷ ${r.years} = ${eur(r2(r.base / r.years))} par an ; ${days} jours sur 360 en ${y1.y} : dotation de <b>${eur(y1.dot)}</b>${vnc ? `, donc une VNC de <b>${eur(y1.vnc)}</b>` : ''}. ${r.w || ''}`); });
}, solve, o.intro || 'Calcule à la main, puis vérifie avec le plan complet.');

// ===================================================================== 3. Les neuf en minutes
// opts.rounds = [{ p, kind: 'min' | 'avail' | 'credit', target, days, down, tiers, fee, w }]
W.bgNines = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const total = r.days * 1440; const budget = B.availMinutes(r.target, r.days);
  const av = r.down != null ? B.availability(r.down, r.days) * 100 : null; const pc = r.tiers ? B.creditPct((av || 0) / 100, r.tiers) : 0;
  const want = r.kind === 'min' ? budget : r.kind === 'avail' ? av : r2((r.fee || 0) * pc / 100);
  const tol = r.kind === 'min' ? 0.06 : r.kind === 'avail' ? 0.006 : 1;
  const unit = r.kind === 'min' ? 'min' : r.kind === 'avail' ? '%' : '€'; const label = r.kind === 'min' ? 'Indisponibilité tolérée' : r.kind === 'avail' ? 'Disponibilité mesurée' : 'Crédit de service dû';
  b.innerHTML = `<div class="bg-g bg-g-card"><small>${r.days === 365 ? 'Année de 365 jours' : `Mois de ${r.days} jours`} · ${num(total)} minutes</small><b>${r.p}</b>
      <dl class="bg-g-dl"><dt>Engagement</dt><dd>${num(r.target, r.target % 1 ? (String(r.target).split('.')[1] || '').length : 1)} %</dd>${r.down != null ? `<dt>Indisponibilité comptée</dt><dd>${num(r.down)} min</dd>` : ''}${r.tiers ? `<dt>Paliers de crédit</dt><dd>${r.tiers.map(([t, c]) => `${c} % sous ${num(t, 1)} %`).join(' · ')}</dd><dt>Redevance mensuelle</dt><dd>${eur(r.fee)}</dd>` : ''}</dl></div>
    ${askNum(unit, label)}<div class="bg-g-out"></div>`;
  onNum(b, (v, inp) => { const ok = Math.abs(v - want) <= tol; inp.classList.add(ok ? 'good' : 'bad');
    const used = r.down != null ? Math.min(100, r.down / Math.max(0.01, budget) * 100) : 0;
    b.querySelector('.bg-g-out').innerHTML = r.down != null ? `<div class="bg-g bg-g-meter ${r.down > budget ? 'over' : ''}"><i style="width:${used}%"></i></div><small class="bg-g-cap">Budget d'erreur : ${num(budget, 2)} min tolérées, ${num(r.down)} min consommées</small>` : '';
    const how = r.kind === 'min' ? `${num(total)} min × (1 − ${num(r.target, 3)} %) = <b>${num(budget, 2)} min</b>`
      : r.kind === 'avail' ? `1 − ${num(r.down)} ÷ ${num(total)} = <b>${num(av, 3)} %</b>`
        : `disponibilité ${num(av, 3)} % → palier de ${pc} % × ${eur(r.fee)} = <b>${eur(want)}</b>`;
    done(ok, `${how}. ${r.w || ''}`); });
}, solve, o.intro || 'Un pourcentage ne dit rien tant qu\'il n\'est pas converti en minutes.');

// ===================================================================== 4. La date limite de dénonciation
// opts.rounds = [{ t, end: 'AAAA-MM-JJ', notice (mois), renew (mois), today: 'AAAA-MM-JJ', w }]
W.bgNotice = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const dl = DT.addMonths(r.end, -r.notice); const first = DT.addMonths(r.end.slice(0, 8) + '01', -9);
  const months = Array.from({ length: 10 }, (_, k) => DT.addMonths(first, k).slice(0, 7));
  const left = DT.diff(r.today, dl); const next = DT.addDays(DT.addMonths(DT.addDays(r.end, 1), r.renew || 12), -1);
  b.innerHTML = `<div class="bg-g bg-g-card"><small>Contrat à reconduction tacite</small><b>${esc(r.t)}</b>
      <dl class="bg-g-dl"><dt>Échéance</dt><dd>${esc(DT.long(r.end))}</dd><dt>Préavis de dénonciation</dt><dd>${r.notice} mois avant l'échéance</dd><dt>Reconduction</dt><dd>par périodes de ${r.renew || 12} mois</dd><dt>Nous sommes le</dt><dd>${esc(DT.long(r.today))}</dd></dl></div>
    <p class="bg-g-q">Dans quel mois tombe le dernier jour pour dénoncer ?</p>
    <div class="bg-g bg-g-line" role="group" aria-label="Mois">${months.map(m => `<button type="button" data-m="${m}" class="${m === r.today.slice(0, 7) ? 'now' : ''} ${m === r.end.slice(0, 7) ? 'end' : ''}"><b>${esc(MONTHS[+m.slice(5) - 1].slice(0, 4))}</b><small>${m.slice(0, 4)}</small>${m === r.today.slice(0, 7) ? '<em>aujourd\'hui</em>' : m === r.end.slice(0, 7) ? '<em>échéance</em>' : ''}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-m]'); if (!t || lock(b)) return; const ok = t.dataset.m === dl.slice(0, 7);
    b.querySelectorAll('[data-m]').forEach(x => { x.disabled = true; if (x.dataset.m === dl.slice(0, 7)) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); });
    done(ok, `Date limite : <b>${esc(DT.long(dl))}</b> (${esc(DT.fr(r.end))} moins ${r.notice} mois). ${left >= 0 ? `Il reste ${left} jour${left > 1 ? 's' : ''} pour envoyer la lettre recommandée.` : `Elle est dépassée de ${-left} jours : le contrat est reconduit jusqu'au ${esc(DT.fr(next))}.`} ${r.w || ''}`); });
}, solve, o.intro || 'Compte à rebours depuis l\'échéance, pas depuis aujourd\'hui.');

// ===================================================================== 5. La grille pondérée
// opts.rounds = [{ p, crit: [['Prix', 40], ['Valeur technique', 30], …] (le premier critère est le prix), offers: [{ n, price, notes: [n2, n3, …], out? }], w }]
function gridScores(r) {
  const ok = r.offers.filter(x => !x.out); const low = Math.min(...ok.map(x => x.price));
  return r.offers.map(x => { if (x.out) return { out: true }; const np = 10 * low / x.price; const tot = r.crit.reduce((s, c, k) => s + c[1] / 100 * (k === 0 ? np : x.notes[k - 1]), 0); return { np, tot: Math.round(tot * 100) / 100 }; });
}
W.bgGrid = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const sc = gridScores(r); const best = sc.reduce((m, s, k) => (!s.out && (m < 0 || s.tot > sc[m].tot) ? k : m), -1);
  const head = `<tr><th>Offre</th><th>Prix total</th>${r.crit.slice(1).map(c => `<th>${esc(c[0])}<small>${c[1]} %</small></th>`).join('')}<th class="bg-g-res">Note prix<small>${r.crit[0][1]} %</small></th><th class="bg-g-res">Total /10</th></tr>`;
  b.innerHTML = `<p class="bg-g-q">${r.p || 'Quelle offre arrive en tête ?'}</p><div class="bg-g bg-g-grid"><table><thead>${head}</thead><tbody>${r.offers.map((x, k) => `<tr class="${x.out ? 'out' : ''}"><td><button type="button" data-k="${k}" ${x.out ? 'disabled' : ''}>${esc(x.n)}</button>${x.out ? `<small>écartée : ${esc(x.out)}</small>` : ''}</td><td>${eur(x.price)}</td>${x.notes.map(n => `<td>${n}</td>`).join('')}<td class="bg-g-res" data-np="${k}">?</td><td class="bg-g-res" data-tot="${k}">?</td></tr>`).join('')}</tbody></table></div>
    <small class="bg-g-cap">Note de prix = 10 × prix de l'offre conforme la moins chère ÷ prix de l'offre.</small>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t || lock(b)) return; const k = +t.dataset.k; const ok = k === best;
    b.querySelectorAll('[data-k]').forEach((x, j) => { x.disabled = true; if (j === best) x.classList.add('right'); else if (j === k) x.classList.add('wrong'); });
    sc.forEach((s, j) => { b.querySelector(`[data-np="${j}"]`).textContent = s.out ? '—' : num(s.np, 2); b.querySelector(`[data-tot="${j}"]`).textContent = s.out ? '—' : num(s.tot, 2); });
    done(ok, `${esc(r.offers[best].n)} l'emporte avec <b>${num(sc[best].tot, 2)} / 10</b>. ${r.w || ''}`); });
}, solve, o.intro || 'Une offre écartée ne sert pas de référence de prix.');
})(typeof window !== 'undefined' ? window : globalThis);
