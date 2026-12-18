/* Uptime · Gestion du parc et des licences — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .am-g-* (course.css). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const { fb, esc } = K;
const { DT, num, eur } = G.ITAM.util;
const lock = (b, sel, okIdx, t) => { b.dataset.lock = 1; b.querySelectorAll(sel).forEach((x, k) => { x.disabled = true; if (k === okIdx) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); };

// ===================================================================== 1. Rapprochement : que faire de ce poste ?
// opts.today ; opts.rounds = [{ name, model, status, glpi, intune, ad, note?, a, w }]
const RECON_OPTS = ['Le laisser tel quel : il est vivant', 'Statut « À localiser » et enquête', 'Corbeille : c\'est un doublon', 'Ticket : réparer l\'agent d\'inventaire'];
W.amRecon = (el, o = {}, solve = () => {}) => { const today = o.today || '2027-03-15';
  const cell = (k, d) => { const age = d ? DT.diff(d, today) : null; return `<div class="${!d ? 'none' : age > 90 ? 'old' : ''}"><span>${k}</span><b>${d ? DT.fr(d) : 'absent'}</b>${d ? `<small>${age === 0 ? 'aujourd\'hui' : `il y a ${age} j`}</small>` : ''}</div>`; };
  K.rounds(el, o.rounds || [], (b, r, done) => {
    b.innerHTML = `<div class="am-g"><div class="am-g-card"><h4>${esc(r.name)} <small>${esc(r.model)} · statut « ${esc(r.status)} »</small></h4><div class="am-g-src">${cell('Inventaire (agent)', r.glpi)}${cell('Intune', r.intune)}${cell('Annuaire', r.ad)}</div>${r.note ? `<p style="margin:10px 0 0;font-size:13px">${r.note}</p>` : ''}</div><div class="am-g-opts">${RECON_OPTS.map((t, j) => `<button type="button" data-j="${j}">${esc(t)}</button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; lock(b, '[data-j]', r.a, t); done(+t.dataset.j === r.a, r.w); });
  }, solve, o.intro || `Trois sources, trois dates. Nous sommes le ${DT.fr(today)} ; la politique d'Aurora fixe le seuil à 90 jours.`);
};

// ===================================================================== 2. Combien de cœurs faut-il licencier ?
// opts.rounds = [{ t, d, sockets?, cores?, vms?: [vcpu…], ask, a, w }]
W.amCores = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const sock = r.sockets ? `<div class="am-g-sock" aria-label="${r.sockets} processeur(s) de ${r.cores} cœurs">${Array.from({ length: r.sockets }, () => `<div>${Array.from({ length: Math.max(8, r.cores) }, (_, k) => `<b class="${k < r.cores ? '' : 'off'}"></b>`).join('')}</div>`).join('')}</div>` : '';
  const vms = r.vms ? `<div class="am-g-srv">${r.vms.map(v => `<i class="vm" title="machine virtuelle">${v} vCPU</i>`).join('')}</div>` : '';
  b.innerHTML = `<div class="am-g"><div class="am-g-card"><h4>${esc(r.t)}</h4><p style="margin:0;font-size:13px">${r.d}</p>${sock}${vms}</div><div class="am-g-num"><label for="am-cores-in">${esc(r.ask || 'Cœurs à licencier')}</label><input id="am-cores-in" type="number" min="0" step="1" inputmode="numeric" aria-label="${esc(r.ask || 'Cœurs à licencier')}"><button type="button" class="am-g-pick go">Valider</button></div></div>`;
  const inp = b.querySelector('input'), go = b.querySelector('.go');
  const check = () => { if (b.dataset.lock || inp.value === '') return; b.dataset.lock = 1; inp.disabled = true; go.disabled = true; const ok = +inp.value === r.a; inp.classList.add(ok ? 'right' : 'wrong'); done(ok, `${ok ? '' : `Réponse attendue : <b>${r.a}</b>. `}${r.w}`); };
  go.addEventListener('click', check); inp.addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
}, solve, o.intro || 'Tape le nombre de licences de cœurs à acheter (en cœurs, pas en packs).');

// ===================================================================== 3. Préavis : jusqu'à quand peut-on dénoncer ?
// opts.today ; opts.rounds = [{ name, begin, dur, notice, period, choices: [iso…], a, w }]
W.amNotice = (el, o = {}, solve = () => {}) => { const today = o.today || '2027-03-15';
  K.rounds(el, o.rounds || [], (b, r, done) => {
    const end0 = DT.add(DT.addM(r.begin, r.dur), -1); let cur = end0; while (cur < today) cur = DT.add(DT.addM(DT.add(cur, 1), r.period), -1);
    const lo = DT.n(r.begin), hi = DT.n(DT.addM(cur, 3)); const x = d => Math.max(0, Math.min(100, (DT.n(d) - lo) / (hi - lo) * 100));
    b.innerHTML = `<div class="am-g"><div class="am-g-card"><h4>${esc(r.name)}</h4><dl class="am-g-kv"><dt>Prise d'effet</dt><dd>${DT.fr(r.begin)}</dd><dt>Durée initiale</dt><dd>${r.dur} mois</dd><dt>Reconduction</dt><dd>tacite, par périodes de ${r.period} mois</dd><dt>Préavis de dénonciation</dt><dd>${r.notice} mois avant l'échéance</dd></dl>
      <div class="am-g-tl" aria-hidden="true"><div class="bar"></div><div class="seg ini" style="left:0;width:${x(end0)}%"></div><div class="seg ren" style="left:${x(end0)}%;width:${x(cur) - x(end0)}%"></div><div class="mk" style="left:${x(end0)}%"><span>fin initiale ${DT.fr(end0)}</span></div><div class="mk today" style="left:${x(today)}%"><span>aujourd'hui</span></div></div></div>
      <p style="margin:10px 0 0;font-size:13px">Dernier jour pour envoyer la lettre recommandée, si l'on veut sortir à l'échéance en cours ?</p><div class="am-g-dates">${r.choices.map((d, j) => `<button type="button" class="am-g-pick" data-j="${j}">${DT.fr(d)}</button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; lock(b, '[data-j]', r.a, t); done(+t.dataset.j === r.a, r.w); });
  }, solve, o.intro || 'Calcule l\'échéance en cours, puis remonte du préavis. La lettre doit être reçue avant cette date : prévois l\'envoi plus tôt.');
};

// ===================================================================== 4. Valeur nette comptable
// opts.rounds = [{ t, value, start, years, at, choices: [n…], a, w }]
W.amDepreciation = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const W0 = 420, H0 = 170, px = 40, py = 14; const span = r.years * 365; const end = DT.add(r.start, span);
  const X0 = d => px + (W0 - px - 10) * Math.min(1, Math.max(0, DT.diff(r.start, d) / span)); const Y0 = v => py + (H0 - py - 26) * (1 - v / r.value);
  const at = X0(r.at);
  b.innerHTML = `<div class="am-g"><div class="am-g-card"><h4>${esc(r.t)}</h4><dl class="am-g-kv"><dt>Valeur d'acquisition</dt><dd>${eur(r.value)} HT</dd><dt>Mise en service</dt><dd>${DT.fr(r.start)}</dd><dt>Amortissement</dt><dd>linéaire sur ${r.years} ans</dd><dt>Date de calcul</dt><dd>${DT.fr(r.at)}</dd></dl>
    <svg class="am-g-chart" viewBox="0 0 ${W0} ${H0}" role="img" aria-label="Courbe d'amortissement linéaire"><line class="ax" x1="${px}" y1="${py}" x2="${px}" y2="${H0 - 26}"/><line class="ax" x1="${px}" y1="${H0 - 26}" x2="${W0 - 10}" y2="${H0 - 26}"/><path class="ln" d="M${px} ${Y0(r.value)} L${X0(end)} ${Y0(0)}"/><line class="at" x1="${at}" y1="${py}" x2="${at}" y2="${H0 - 26}"/><text x="${px - 4}" y="${Y0(r.value) + 4}" text-anchor="end">${num(r.value / 1000, 1)} k€</text><text x="${px - 4}" y="${H0 - 26}" text-anchor="end">0</text><text x="${px}" y="${H0 - 8}">${DT.fr(r.start)}</text><text x="${W0 - 10}" y="${H0 - 8}" text-anchor="end">${DT.fr(end)}</text><text x="${at}" y="${py + 10}" text-anchor="middle">?</text></svg></div>
    <div class="am-g-dates">${r.choices.map((v, j) => `<button type="button" class="am-g-pick" data-j="${j}">${eur(v)}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; lock(b, '[data-j]', r.a, t); done(+t.dataset.j === r.a, r.w); });
}, solve, o.intro || 'Valeur nette comptable = valeur d\'acquisition − amortissements cumulés à la date de calcul (prorata au jour, à partir de la mise en service).');

// ===================================================================== 5. Position de licences : ce qui compte, ce qui ne compte pas
// opts.rounds = [{ t, rights: [[libellé, quantité, compte?]], needs: [[libellé, quantité, compte?]], w }]
W.amElp = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const on = { r: r.rights.map(() => false), n: r.needs.map(() => false) };
  const sum = (arr, m) => arr.reduce((s, x, k) => s + (m[k] ? x[1] : 0), 0);
  const paint = () => {
    const R = sum(r.rights, on.r), N = sum(r.needs, on.n), gap = R - N;
    b.querySelector('.am-g-tot').innerHTML = `Droits retenus : <b>${num(R)}</b> · Besoin retenu : <b>${num(N)}</b> · Position : <b style="color:var(${gap < 0 ? '--a-ko' : '--a-ok'})">${gap > 0 ? '+' : ''}${num(gap)}</b>`;
    b.querySelectorAll('[data-k]').forEach(x => { const [s, k] = x.dataset.k.split('|'); x.classList.toggle('on', on[s][+k]); x.setAttribute('aria-pressed', on[s][+k]); });
  };
  const chip = (s, k, x) => `<button type="button" class="am-g-chip" data-k="${s}|${k}" aria-pressed="false">${esc(x[0])}<small>${num(x[1])}</small></button>`;
  b.innerHTML = `<div class="am-g"><div class="am-g-card"><h4>${esc(r.t)}</h4><p style="margin:0;font-size:13px">Clique ce qui entre vraiment dans la position : une preuve d'achat recevable côté droits, un déploiement à licencier côté besoins.</p></div>
    <div class="am-g-board" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="am-g-col"><h5>Droits (preuves)</h5>${r.rights.map((x, k) => chip('r', k, x)).join('')}</div><div class="am-g-col"><h5>Besoins (déploiements)</h5>${r.needs.map((x, k) => chip('n', k, x)).join('')}</div></div>
    <div class="am-g-foot"><span class="am-g-tot am-g-score"></span><button type="button" class="am-g-pick go">Valider la position</button></div></div>`;
  b.addEventListener('click', e => { if (b.dataset.lock) return; const c = e.target.closest('[data-k]'); if (c) { const [s, k] = c.dataset.k.split('|'); on[s][+k] = !on[s][+k]; paint(); return; }
    if (e.target.closest('.go')) { b.dataset.lock = 1; let ok = true; b.querySelectorAll('[data-k]').forEach(x => { const [s, k] = x.dataset.k.split('|'); const want = !!(s === 'r' ? r.rights : r.needs)[+k][2]; x.disabled = true; if (want !== on[s][+k]) { ok = false; x.classList.add('wrong'); } else if (want) x.classList.add('right'); }); b.querySelector('.go').disabled = true; done(ok, r.w); } });
  paint();
}, solve, o.intro || 'Une position de licences n\'est juste que si chaque ligne est défendable devant un auditeur.');
// ===================================================================== 6. Certificat contre fiches : le numéro qui ne colle pas
// opts.rounds = [{ t, rows: [[nom, n° sur la fiche, n° sur le certificat]], a (index de la ligne fautive, −1 si tout concorde), w }]
W.amSerial = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="am-g"><div class="am-g-card"><h4>${esc(r.t)}</h4><div class="am-g-opts" style="grid-template-columns:minmax(0,1fr);gap:4px">${r.rows.map((x, j) => `<button type="button" data-j="${j}" style="display:grid;grid-template-columns:110px 1fr 1fr;gap:10px;font-family:'JetBrains Mono',Consolas,monospace;font-size:12.5px"><span style="font-family:inherit">${esc(x[0])}</span><span>fiche : ${esc(x[1])}</span><span>certificat : ${esc(x[2])}</span></button>`).join('')}</div>
    <div class="am-g-foot"><button type="button" class="am-g-pick" data-j="-1">Tout concorde</button></div></div></div>`;
  const all = [...b.querySelectorAll('[data-j]')];
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j;
    all.forEach(x => { x.disabled = true; const k = +x.dataset.j; if (k === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(j === r.a, r.w); });
}, solve, o.intro || 'Compare caractère par caractère. Un poste sort du parc sur la preuve qui porte exactement son numéro, pas un numéro « presque pareil ».');
})(typeof window !== 'undefined' ? window : globalThis);
