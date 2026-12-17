/* Mini-jeux du parcours Automatisation */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, E = G.ENGINE;
const { fb, shuffle, esc, reduce } = K;
const $ = (r, s) => r.querySelector(s);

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
    let out, ok = false; try { const v = E.yparse(txt); out = JSON.stringify(v, null, 2); ok = JSON.stringify(v) === JSON.stringify(R.want); } catch (e) { out = '✗ ' + (e.yaml ? `ligne ${e.yaml.ln} : ${e.yaml.msg.split(' (')[0]}` : e.message); }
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
  const V = E.yparse(o.vars); const ta = $(el, '.jt'); let won = false;
  const upd = () => { let out; try { out = E.render(ta.value, { ...V, inventory_hostname: o.host || 'SW1' }); } catch (e) { $(el, '.jo').textContent = '✗ ' + (e.undef ? `'${e.undef}' is undefined` : e.message); $(el, '.jo').classList.add('bad'); fb(el, false, 'Erreur de rendu.'); return; }
    $(el, '.jo').classList.remove('bad'); $(el, '.jo').textContent = out; const n = s => s.split('\n').map(l => l.replace(/\s+$/, '')).filter(Boolean).join('\n');
    if (n(out) === n(o.want)) { if (!won) { won = true; fb(el, true, `<b>Rendu identique.</b> ${o.w || ''}`); solve(); } } else fb(el, true, o.tip || 'Modifie le template : le rendu se met à jour en direct.'); };
  ta.addEventListener('input', upd); ta.addEventListener('keydown', e => e.stopPropagation()); upd();
};
})(window);
