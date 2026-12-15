/* Uptime · AWS 1 — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .aws-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const X = G.AWS1;
const { fb, esc, reduce } = K;
const $ = (r, s) => r.querySelector(s);

// ===================================================================== 1. Le juge IAM : Allow, refus explicite ou refus implicite ?
// opts.rounds = [{ who, docs: [{ t, doc }], req: { action, resource, ctx? }, a: 'allow'|'explicitDeny'|'implicitDeny', w }]
const DEC = [['allow', 'Autorisé'], ['explicitDeny', 'Refus explicite'], ['implicitDeny', 'Refus implicite']];
W.awsPolicy = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="aws-g"><div class="aws-g-req"><b>${esc(r.who)}</b> demande <code>${esc(r.req.action)}</code> sur <code>${esc(r.req.resource)}</code>${r.req.ctx ? ` <small>(${esc(Object.entries(r.req.ctx).map(([k, v]) => k + ' = ' + v).join(', '))})</small>` : ''}</div><div class="aws-g-docs">${r.docs.map(d => `<div><h5>${esc(d.t)}</h5><pre class="aws-g-doc">${esc(JSON.stringify(d.doc, null, 2))}</pre></div>`).join('') || '<p class="aws-g-why">Aucune stratégie attachée.</p>'}</div><div class="aws-g-opts">${DEC.map(([k, t]) => `<button type="button" class="opt" data-d="${k}">${t}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-d]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-d]').forEach(x => { x.disabled = true; if (x.dataset.d === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(t.dataset.d === r.a, `<div class="aws-g-why">${r.w}</div>`); });
}, solve, o.intro || 'Lis les stratégies, puis rends ton verdict. Rappel : un refus explicite l\'emporte sur tout, et sans autorisation, c\'est non.');

// ===================================================================== 2. Découpe le VPC : 4 sous-réseaux valides dans 2 AZ
// opts = { vpc: '10.20.0.0/16', need: 200, rows: [{ n, kind: 'pub'|'priv' }] }
W.awsCidr = (el, o = {}, solve = () => {}) => {
  const U = X.util; const vpc = U.cidr(o.vpc || '10.20.0.0/16'); const need = o.need || 200;
  const rows = (o.rows || [{ n: 'Public A', kind: 'pub' }, { n: 'Public B', kind: 'pub' }, { n: 'Privé A', kind: 'priv' }, { n: 'Privé B', kind: 'priv' }]).map((r, i) => Object.assign({ az: '', c: '' }, r, { i }));
  let won = false;
  el.innerHTML = `<div class="game aws-g"><p class="aws-g-q">VPC <code>${vpc.str}</code> : découpe ${rows.length} sous-réseaux d'au moins <b>${need} adresses utilisables</b> chacun. Un public et un privé par zone, sur <b>deux zones</b> différentes. AWS réserve 5 adresses par sous-réseau.</p><div class="aws-g-bar" aria-hidden="true"></div><div class="aws-g-ticks"><span>${vpc.str.split('/')[0]}</span><span>${U.n2ip(vpc.base + vpc.size / 2)}</span><span>${U.n2ip(vpc.base + vpc.size - 1)}</span></div><div class="aws-g-rows">${rows.map(r => `<div class="aws-g-row" data-i="${r.i}"><div><b>${esc(r.n)}</b><small>${r.kind === 'pub' ? 'route 0.0.0.0/0 → IGW' : 'aucune route vers Internet'}</small></div><select data-az aria-label="Zone de ${esc(r.n)}"><option value="">Zone…</option>${X.AZS.map(([a]) => `<option>${a}</option>`).join('')}</select><input data-c placeholder="10.20.?.0/?" aria-label="CIDR de ${esc(r.n)}" spellcheck="false" autocomplete="off"><span class="st"></span></div>`).join('')}</div><div class="gfb"></div></div>`;
  const check = () => {
    const errs = []; const segs = [];
    rows.forEach(r => { const k = U.cidr(r.c); let e = ''; if (!r.c) e = '–'; else if (!k) e = 'CIDR invalide'; else if (!k.aligned) e = `pas aligné : ${k.str}`; else if (!U.within(k.str, vpc.str)) e = 'hors du VPC'; else if (k.bits > 28 || k.bits < 16) e = 'taille /16 à /28'; else if (k.size - 5 < need) e = `${k.size - 5} adresses, trop petit`; else if (rows.some(x => x !== r && x.c && U.cidr(x.c) && U.overlap(x.c, r.c))) e = 'chevauchement'; else if (!r.az) e = 'choisis une zone'; r.err = e; if (k && U.within(k.str, vpc.str)) segs.push({ r, l: (k.base - vpc.base) / vpc.size * 100, w: Math.max(.6, k.size / vpc.size * 100), bad: !!e && e !== 'choisis une zone' }); const st = $(el, `[data-i="${r.i}"] .st`); st.className = 'st ' + (e ? 'aws-g-ko' : 'aws-g-ok'); st.textContent = e ? e : `✓ ${k.size - 5} adresses`; if (e) errs.push(e); });
    $(el, '.aws-g-bar').innerHTML = segs.map(s => `<div class="aws-g-seg ${s.bad ? 'bad' : s.r.kind}" style="left:${s.l}%;width:${s.w}%" title="${esc(s.r.n)}">${s.w > 6 ? esc(s.r.n) : ''}</div>`).join('');
    const azOk = ['pub', 'priv'].every(kd => { const z = rows.filter(r => r.kind === kd).map(r => r.az); return new Set(z).size === z.length; });
    if (errs.length) fb(el, true, 'Remplis chaque ligne : zone et bloc CIDR (ex. <code>10.20.0.0/24</code>).');
    else if (!azOk) fb(el, false, 'Deux sous-réseaux de même rôle sont dans la <b>même zone</b> : si eu-west-3a tombe, tu perds les deux. Répartis-les.');
    else if (!won) { won = true; fb(el, true, `<b>Plan valide.</b> ${rows.length} sous-réseaux sans chevauchement, deux zones, et il reste ${Math.round((vpc.size - rows.reduce((s, r) => s + U.cidr(r.c).size, 0)) / vpc.size * 100)} % du /16 pour grandir.`); solve(); }
  };
  el.addEventListener('input', e => { const row = e.target.closest('.aws-g-row'); if (!row) return; const r = rows[+row.dataset.i]; if (e.target.matches('[data-az]')) r.az = e.target.value; if (e.target.matches('[data-c]')) r.c = e.target.value.trim(); check(); });
  el.addEventListener('change', e => { const row = e.target.closest('.aws-g-row'); if (!row) return; const r = rows[+row.dataset.i]; if (e.target.matches('[data-az]')) r.az = e.target.value; check(); });
  check();
};

// ===================================================================== 3. Le voyage du paquet : où est-il bloqué ?
// opts.rounds = [{ title, cfg: { ip, route, naclIn, sg, svc, naclOut }, bad: 'ip'|'route'|'naclIn'|'sg'|'svc'|'naclOut'|'none', w }]
const HOPS = [['net', 'Internet', '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.5 3.4 5.3 3.4 8.5s-1 6-3.4 8.5c-2.4-2.5-3.4-5.3-3.4-8.5s1-6 3.4-8.5z"/>'], ['ip', 'IP publique', '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>'], ['route', 'Table de routage', '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h6a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h6"/>'], ['naclIn', 'ACL réseau (entrant)', '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M4 14h16M9 5v14"/>'], ['sg', 'Groupe de sécurité', '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>'], ['svc', 'Instance (service)', '<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M8 7.5h.01M8 16.5h.01"/>'], ['naclOut', 'ACL réseau (retour)', '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M4 14h16M15 5v14"/>']];
W.awsPath = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const C = r.cfg; const pick = HOPS.slice(1).map(h => h[0]).concat(['none']);
  b.innerHTML = `<div class="aws-g"><p class="aws-g-q"><b>${esc(r.title)}</b> Un client sur Internet appelle <code>https://&lt;IP&gt;:443</code>. Clique sur l'élément qui bloque — ou « Ça passe ».</p><div class="aws-g-cfg">${[['IP publique', C.ip], ['Table de routage du sous-réseau', C.route], ['ACL réseau · entrant', C.naclIn], ['Groupe de sécurité · entrant', C.sg], ['Service sur l\'instance', C.svc], ['ACL réseau · sortant', C.naclOut]].map(([t, v]) => `<div><b>${t}</b>${esc(v)}</div>`).join('')}</div><div class="aws-g-path">${HOPS.map(([k, t, svg]) => `<button type="button" class="aws-g-hop ${k === 'net' ? 'dis' : ''}" data-h="${k}" ${k === 'net' ? 'disabled' : ''}><svg viewBox="0 0 24 24">${svg}</svg><span>${t}</span></button>`).join('')}</div><div class="aws-g-opts"><button type="button" class="opt" data-h="none">Ça passe : le site répond</button></div></div>`;
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-h]'); if (!t || b.dataset.lock || !pick.includes(t.dataset.h)) return; b.dataset.lock = 1;
    const ok = t.dataset.h === r.bad; const stop = HOPS.findIndex(h => h[0] === r.bad);
    const hops = [...b.querySelectorAll('.aws-g-hop')];
    const paint = n => hops.forEach((x, i) => { x.classList.toggle('ok', i <= n && (stop < 0 || i < stop)); x.classList.toggle('ko', i === stop && n >= stop); });
    t.classList.add('pick'); const last = stop < 0 ? hops.length - 1 : stop; let n = 0;
    const step = () => { paint(n); const dot = b.querySelector('.aws-g-pkt'); if (dot) dot.remove(); hops[Math.min(n, last)].insertAdjacentHTML('beforeend', '<i class="aws-g-pkt"></i>'); if (n < last) { n++; setTimeout(step, reduce() ? 0 : 260); } else { b.querySelectorAll('[data-h]').forEach(x => x.disabled = true); done(ok, `<div class="aws-g-why">${r.w}</div>`); } };
    step();
  });
}, solve, o.intro || 'Comme sur le Palo Alto : on suit le paquet, saut par saut. Le premier élément qui refuse gagne.');

// ===================================================================== 4. La facture mystère : couper le gaspillage sans casser la prod
// opts = { budget, items: [{ n, d, m, prod }] }
W.awsBill = (el, o = {}, solve = () => {}) => {
  const items = (o.items || []).map((x, i) => Object.assign({ i, off: false }, x)); const budget = o.budget || 100; let won = false;
  el.innerHTML = `<div class="game aws-g"><p class="aws-g-q">Facture prévisionnelle du mois. Budget : <b>${budget} USD</b>. Clique sur ce qui peut être supprimé <b>sans toucher à la production</b>.</p><div class="aws-g-bill">${items.map(x => `<button type="button" class="aws-g-li ${x.prod ? 'prod' : ''}" data-i="${x.i}" aria-pressed="false"><i>✕</i><span><b>${esc(x.n)}</b><small>${esc(x.d)}</small></span><b class="m">${x.m.toFixed(2)} $</b></button>`).join('')}</div><div class="aws-g-meter"><i></i></div><div class="aws-g-total"><span>Total mensuel estimé</span><b></b></div><div class="gfb"></div></div>`;
  const draw = (last) => {
    const tot = items.filter(x => !x.off).reduce((s, x) => s + x.m, 0); const prodOff = items.filter(x => x.off && x.prod);
    $(el, '.aws-g-total b').textContent = tot.toFixed(2) + ' $'; $(el, '.aws-g-total').classList.toggle('over', tot > budget);
    const m = $(el, '.aws-g-meter'); m.classList.toggle('over', tot > budget); $(el, '.aws-g-meter i').style.width = Math.min(100, tot / budget * 100) + '%';
    items.forEach(x => { const b2 = $(el, `[data-i="${x.i}"]`); b2.classList.toggle('off', x.off); b2.setAttribute('aria-pressed', x.off); });
    if (prodOff.length) fb(el, false, `<b>Coupure !</b> ${esc(prodOff[0].n)} fait tourner la production. Remets-le.`);
    else if (tot <= budget && !won) { won = true; fb(el, true, `<b>Sous le budget, prod intacte.</b> ${items.filter(x => x.off).length} ressources supprimées : ${(items.filter(x => x.off).reduce((s, x) => s + x.m, 0)).toFixed(2)} $ économisés par mois.`); solve(); }
    else if (last && !won) fb(el, true, last.prod ? '' : `${esc(last.n)} : ${esc(last.why || 'supprimé.')}`);
    else if (!won) fb(el, true, `Encore ${(tot - budget).toFixed(2)} $ à trouver.`);
  };
  el.addEventListener('click', e => { const b2 = e.target.closest('[data-i]'); if (!b2) return; const x = items[+b2.dataset.i]; x.off = !x.off; draw(x.off ? x : null); });
  draw();
};
})(window);
