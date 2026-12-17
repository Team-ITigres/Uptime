/* Uptime · Conteneurs et Kubernetes — mini-jeux propres au cours (G.GAMES.ct*).
   ctTerm : atelier terminal guidé sur un monde isolé (même interpréteur que les missions).
   ctLayers : ordre des instructions et cache BuildKit.   ctSched : le joueur fait l'ordonnanceur.
   ctSelect : sélecteurs de labels et NetworkPolicy.      ctRollout : mise à jour progressive pas à pas. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, esc = K.esc, CT = G.CTR;
const reduce = () => { try { return K.reduce(); } catch (e) { return false; } };
function frame(el, title, tag, body) {
  el.innerHTML = `<section class="ct-game"><header><b>${esc(title)}</b><span>${esc(tag)}</span></header>${body}<p class="ct-fb" aria-live="polite"></p></section>`;
  const root = el.firstElementChild;
  return { root, q: s => root.querySelector(s), fb: (h, ok) => { const f = root.querySelector('.ct-fb'); f.innerHTML = h; f.dataset.ok = ok ? '1' : '0'; } };
}

// ---------------------------------------------------------------------------------- 1. atelier terminal
W.ctTerm = (el, o = {}, solve = () => {}) => {
  const E = CT.engine, host = o.host || 'build01';
  const ui = frame(el, o.goal || 'Atelier', host, `<pre class="ct-log" role="log" tabindex="0" aria-label="Sortie du terminal"></pre><form class="ct-in"><label><span class="ct-ps"></span><input aria-label="Commande" autocomplete="off" spellcheck="false" autocapitalize="off"></label><button type="submit">Exécuter</button></form><div class="ct-acts"><button type="button" data-a="tip">Indice</button><button type="button" data-a="ex">Voir un exemple</button><button type="button" data-a="reset">Nouvel environnement</button></div><pre class="ct-ex" hidden></pre>`);
  const log = ui.q('.ct-log'), input = ui.q('input'), ps = ui.q('.ct-ps');
  let L, S, hist = [], cur = 0, won = false;
  const reset = () => {
    L = E.createLab({ n: o.n || 0, routers: { [host]: {} } }); S = E.session(L, host); hist = []; cur = 0;
    log.textContent = `${host} — environnement isolé de l'atelier (tes missions ne sont pas touchées)\n`;
    ps.textContent = E.prompt(S); ui.fb('Tape la commande puis Entrée. Tab complète, ↑ ↓ parcourent tes essais.', true);
  };
  const add = (t, cls) => { const s = document.createElement('span'); s.textContent = t; if (cls) s.className = 'ct-' + cls; log.appendChild(s); log.scrollTop = log.scrollHeight; };
  reset();
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'reset') { won = false; reset(); }
    if (b.dataset.a === 'tip') ui.fb(esc(o.tip || ''), true);
    if (b.dataset.a === 'ex') { const x = ui.q('.ct-ex'); x.hidden = !x.hidden; x.textContent = o.example || ''; }
    input.focus();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const c = E.complete(S, input.value); if (c) input.value = c; }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); cur = Math.max(0, Math.min(hist.length, cur + (e.key === 'ArrowUp' ? -1 : 1))); input.value = hist[cur] || ''; }
    else if (e.key === 'Escape') input.value = '';
  });
  ui.q('form').addEventListener('submit', e => {
    e.preventDefault();
    const line = input.value; input.value = '';
    if (!line.trim() && !S.here) return;
    hist.push(line); cur = hist.length;
    const before = E.prompt(S), r = E.exec(S, line);
    if (r.clear) log.textContent = '';
    else { add(before + line + '\n'); if (r.out) r.out.split('\n').forEach(l => add(l + '\n', E.classify(l))); }
    ps.textContent = E.prompt(S);
    let ok = false; try { ok = !!(o.check && o.check(L, E.api, S)); } catch (err) { ok = false; }
    if (ok && !won) { won = true; ui.fb('<b>Réussi.</b> ' + esc(o.win || ''), true); solve(); }
    else if (!won && !S.here) ui.fb(/err/.test(r.out ? (r.out.split('\n').map(E.classify).join(' ')) : '') ? 'Lis la première ligne d\'erreur : elle dit presque toujours quoi corriger. ↑ rappelle ta commande.' : 'Pas encore. ' + esc(o.tip || ''), false);
    input.focus();
  });
};

// ---------------------------------------------------------------------------------- 2. ordre des couches et cache
const LAYERS = [
  { id: 'from', t: 'FROM node:24-alpine', dep: [] },
  { id: 'wd', t: 'WORKDIR /app', dep: ['from'] },
  { id: 'pkg', t: 'COPY package.json package-lock.json ./', dep: ['wd'], input: 'deps' },
  { id: 'ci', t: 'RUN npm ci', dep: ['pkg'], cost: 18 },
  { id: 'src', t: 'COPY . .', dep: ['wd'], input: 'src' },
  { id: 'build', t: 'RUN npm run build', dep: ['ci', 'src'], cost: 6 },
  { id: 'user', t: 'USER node', dep: ['from'] },
  { id: 'cmd', t: 'CMD ["node", "dist/server.js"]', dep: ['build'] },
];
W.ctLayers = (el, o = {}, solve = () => {}) => {
  let order = ['from', 'wd', 'src', 'ci', 'pkg', 'build', 'user', 'cmd'];
  const ui = frame(el, 'Dockerfile de la billetterie', 'cache BuildKit', `<p>Utilise ↑ et ↓ pour réordonner. Puis simule un commit qui modifie seulement <code>src/routes.ts</code>.</p><ol class="ct-layers"></ol><div class="ct-acts"><button type="button" data-a="sim" class="ct-primary">Simuler le commit et reconstruire</button></div><pre class="ct-out" aria-live="polite"></pre>`);
  const list = ui.q('.ct-layers');
  const draw = () => {
    list.innerHTML = order.map((id, i) => { const L = LAYERS.find(x => x.id === id); return `<li><code>${esc(L.t)}</code><span><button type="button" data-a="up" data-i="${i}" aria-label="Monter ${esc(L.t)}" ${i ? '' : 'disabled'}>↑</button><button type="button" data-a="dn" data-i="${i}" aria-label="Descendre ${esc(L.t)}" ${i < order.length - 1 ? '' : 'disabled'}>↓</button></span></li>`; }).join('');
  };
  const check = () => {
    const pos = id => order.indexOf(id);
    for (const L of LAYERS) for (const d of L.dep) if (pos(d) > pos(L.id)) return { err: `« ${L.t} » arrive avant « ${LAYERS.find(x => x.id === d).t} » dont il dépend : le build échouerait.` };
    let broken = false, rebuilt = [], secs = 0;
    for (const id of order) { const L = LAYERS.find(x => x.id === id); if (L.input === 'src') broken = true; if (broken && id !== 'from') { rebuilt.push(L); secs += L.cost || 0.2; } }
    return { rebuilt, secs };
  };
  draw();
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const i = +b.dataset.i;
    if (b.dataset.a === 'up' && i > 0) [order[i - 1], order[i]] = [order[i], order[i - 1]];
    if (b.dataset.a === 'dn' && i < order.length - 1) [order[i + 1], order[i]] = [order[i], order[i + 1]];
    if (b.dataset.a === 'up' || b.dataset.a === 'dn') { draw(); const btn = list.querySelectorAll(`[data-a="${b.dataset.a}"]`)[b.dataset.a === 'up' ? Math.max(0, i - 1) : Math.min(order.length - 1, i + 1)]; if (btn && !btn.disabled) btn.focus(); return; }
    const r = check(), out = ui.q('.ct-out');
    if (r.err) { out.textContent = 'ERROR: failed to build'; ui.fb(esc(r.err), false); return; }
    out.textContent = order.map(id => { const L = LAYERS.find(x => x.id === id); return (r.rebuilt.includes(L) ? ' => ' : ' => CACHED ') + L.t; }).join('\n') + `\n\nTemps de reconstruction estimé : ${r.secs.toFixed(1)} s`;
    if (!r.rebuilt.some(x => x.id === 'ci')) { ui.fb(`<b>Cache optimal.</b> npm ci reste en cache : seules ${r.rebuilt.length} étapes rejouent, en ${r.secs.toFixed(1)} s au lieu d'environ 25 s.`, true); solve(); }
    else ui.fb('npm ci est rejoué alors que les dépendances n\'ont pas changé : copie les manifestes et installe <b>avant</b> de copier tout le code.', false);
  });
};

// ---------------------------------------------------------------------------------- 3. l'ordonnanceur
W.ctSched = (el, o = {}, solve = () => {}) => {
  const nodes = [{ n: 'k8s-cp01', cpu: 3800, mem: 7400, taint: 'node-role.kubernetes.io/control-plane:NoSchedule', used: [600, 2100] }, { n: 'k8s-w01', cpu: 7800, mem: 30400, used: [7200, 9000] }, { n: 'k8s-w02', cpu: 7800, mem: 30400, used: [1200, 4000], taint: 'node.kubernetes.io/disk-pressure:NoSchedule' }, { n: 'k8s-w03', cpu: 7800, mem: 30400, used: [2100, 27500] }];
  const pods = [{ p: 'api (250m, 384Mi)', cpu: 250, mem: 384, ok: ['k8s-w03'] }, { p: 'traefik (100m, 128Mi)', cpu: 100, mem: 128, ok: ['k8s-w03'] }, { p: 'batch-export (1000m, 4Gi)', cpu: 1000, mem: 4096, ok: [] }];
  let i = 0;
  const ui = frame(el, 'Tu es kube-scheduler', 'filtrage puis notation', `<p class="ct-pod"></p><div class="ct-nodes"></div><div class="ct-acts"><button type="button" data-a="none">Aucun nœud ne convient : Pending</button></div>`);
  const why = (nd, pd) => { if (nd.taint) return `taint ${nd.taint} non tolérée`; if (nd.used[0] + pd.cpu > nd.cpu) return `Insufficient cpu (${nd.used[0]}m + ${pd.cpu}m > ${nd.cpu}m)`; if (nd.used[1] + pd.mem > nd.mem) return `Insufficient memory (${nd.used[1]}Mi + ${pd.mem}Mi > ${nd.mem}Mi)`; return null; };
  const draw = () => {
    const pd = pods[i];
    ui.q('.ct-pod').innerHTML = `Pod à placer (${i + 1}/${pods.length}) : <b>${esc(pd.p)}</b>`;
    ui.q('.ct-nodes').innerHTML = nodes.map(nd => `<button type="button" class="ct-node" data-n="${nd.n}"><b>${nd.n}</b><span>CPU ${nd.used[0]}m / ${nd.cpu}m</span><span>Mém. ${nd.used[1]}Mi / ${nd.mem}Mi</span>${nd.taint ? `<small>${esc(nd.taint)}</small>` : ''}</button>`).join('');
  };
  draw();
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-n],[data-a]'); if (!b || i >= pods.length) return;
    const pd = pods[i], pick = b.dataset.n || null;
    if (pick) { const nd = nodes.find(x => x.n === pick), w = why(nd, pd); if (w) { ui.fb(`<b>Refusé :</b> ${esc(pick)} — ${esc(w)}.`, false); return; } nd.used[0] += pd.cpu; nd.used[1] += pd.mem; }
    else if (pd.ok.length) { ui.fb(`Un nœud convient encore : regarde les ressources <b>demandées</b> (requests), pas la charge réelle.`, false); return; }
    i++;
    if (i >= pods.length) { ui.fb('<b>Correct.</b> Le dernier pod reste Pending : « 0/4 nodes are available: 1 Insufficient cpu, 1 Insufficient memory, 2 node(s) had untolerated taint ». Le scheduler filtre sur les requests et les taints, puis note les nœuds restants.', true); solve(); return; }
    ui.fb(pick ? `<b>Placé sur ${esc(pick)}.</b> ${esc(pd.p)} réserve ses requests sur ce nœud.` : 'Bien vu.', true); draw();
  });
};

// ---------------------------------------------------------------------------------- 4. sélecteurs et NetworkPolicy
const PODS = [
  { n: 'api-7c9d5bf64-x2k4q', ns: 'billetterie', l: { app: 'api', tier: 'backend' } },
  { n: 'api-7c9d5bf64-m8p2d', ns: 'billetterie', l: { app: 'api', tier: 'backend', canary: 'true' } },
  { n: 'worker-5d4c8f97b-q9r2x', ns: 'billetterie', l: { app: 'worker', tier: 'backend' } },
  { n: 'boutique-web-h86ps6b526-z7t2w', ns: 'boutique', l: { app: 'boutique-web', tier: 'frontend' } },
  { n: 'traefik-6sxdkljt78-cf4mw', ns: 'traefik', l: { 'app.kubernetes.io/name': 'traefik' } },
];
const SEL_ROUNDS = [
  { q: 'Service <code>api</code> du namespace billetterie, <code>selector: { app: api }</code>', m: p => p.ns === 'billetterie' && p.l.app === 'api', w: 'Le Service ne regarde que son namespace et tous les labels du sélecteur doivent être présents : le label canary en plus ne gêne pas.' },
  { q: 'Deployment billetterie, <code>matchLabels: { tier: backend }</code>', m: p => p.ns === 'billetterie' && p.l.tier === 'backend', w: 'Sélecteur trop large : il attrape aussi le worker. Deux Deployments qui se recouvrent se disputent les pods ; on sélectionne toujours sur app.' },
  { q: 'NetworkPolicy dans billetterie, <code>podSelector: {}</code>', m: p => p.ns === 'billetterie', w: 'Un sélecteur vide désigne tous les pods du namespace de la politique, et seulement eux.' },
];
const NP_ROUNDS = [
  { q: 'Traefik → api, port 3000', a: true, w: 'Autorisé par api-from-traefik : namespaceSelector traefik ET podSelector traefik, port du conteneur 3000.' },
  { q: 'boutique-web → api, port 3000', a: false, w: 'Aucune règle n\'autorise le namespace boutique : le refus par défaut s\'applique.' },
  { q: 'api → CoreDNS (kube-system), UDP 53', a: true, w: 'Autorisé par api-egress : sans cela, plus aucune résolution de nom.' },
  { q: 'api → pg01 10.20.0.70, TCP 5432', a: true, w: 'Autorisé par le bloc ipBlock 10.20.0.70/32 sur 5432.' },
  { q: 'api → Internet (paiement.aurora-sport.fr), TCP 443', a: false, w: 'Bloqué : aucune règle de sortie vers ce prestataire. Avec la 1.6.0, il faudra l\'ajouter, sinon les paiements échoueront.' },
  { q: 'Traefik → api, port 80', a: false, w: 'Piège classique : 80 est le port du Service. La NetworkPolicy s\'évalue sur le port du pod, 3000.' },
];
W.ctSelect = (el, o = {}, solve = () => {}) => {
  const np = o.mode === 'netpol';
  if (np) {
    const ui = frame(el, 'Flux autorisés ?', 'namespace billetterie', `<pre class="ct-yaml">default-deny      podSelector: {}           policyTypes: [Ingress, Egress]
api-from-traefik  podSelector: app=api      ingress: from ns=traefik + pod name=traefik, port 3000/TCP
api-egress        podSelector: app=api      egress: kube-system/k8s-app=kube-dns 53/UDP+TCP ; 10.20.0.70/32 5432/TCP</pre><ul class="ct-flows">${NP_ROUNDS.map((r, i) => `<li><span>${esc(r.q)}</span><button type="button" data-i="${i}" data-v="1">Autorisé</button><button type="button" data-i="${i}" data-v="0">Bloqué</button></li>`).join('')}</ul>`);
    let done = 0;
    ui.root.addEventListener('click', e => {
      const b = e.target.closest('[data-i]'); if (!b) return; const li = b.closest('li'); if (li.dataset.done) return;
      const r = NP_ROUNDS[+b.dataset.i], ok = (b.dataset.v === '1') === r.a;
      if (!ok) { ui.fb('<b>Non.</b> ' + esc(r.w), false); return; }
      li.dataset.done = '1'; li.classList.add('ct-ok'); li.querySelectorAll('button').forEach(x => { x.disabled = true; }); done++;
      ui.fb('<b>Oui.</b> ' + esc(r.w), true);
      if (done === NP_ROUNDS.length) { ui.fb('<b>Tous les flux sont justes.</b> ' + esc(r.w), true); solve(); }
    });
    return;
  }
  let k = 0;
  const ui = frame(el, 'Qui est sélectionné ?', 'labels et sélecteurs', `<p class="ct-q"></p><ul class="ct-pods">${PODS.map((p, i) => `<li><label><input type="checkbox" data-p="${i}"> <b>${esc(p.n)}</b> <small>${esc(p.ns)} · ${esc(Object.entries(p.l).map(([a, b]) => a + '=' + b).join(', '))}</small></label></li>`).join('')}</ul><div class="ct-acts"><button type="button" data-a="ok" class="ct-primary">Valider</button></div>`);
  const draw = () => { ui.q('.ct-q').innerHTML = `Manche ${k + 1}/${SEL_ROUNDS.length} : ${SEL_ROUNDS[k].q}`; ui.root.querySelectorAll('input').forEach(x => { x.checked = false; }); };
  draw();
  ui.root.addEventListener('click', e => {
    if (!e.target.closest('[data-a="ok"]') || k >= SEL_ROUNDS.length) return;
    const r = SEL_ROUNDS[k];
    const bad = PODS.map((p, i) => ui.q(`[data-p="${i}"]`).checked !== r.m(p)).some(Boolean);
    if (bad) { ui.fb('Pas tout à fait : vérifie le namespace et chaque label du sélecteur.', false); return; }
    k++;
    if (k >= SEL_ROUNDS.length) { ui.fb('<b>Parfait.</b> ' + r.w, true); solve(); return; }
    ui.fb('<b>Juste.</b> ' + r.w, true); draw();
  });
};

// ---------------------------------------------------------------------------------- 5. mise à jour progressive
W.ctRollout = (el, o = {}, solve = () => {}) => {
  const want = 3; let surge = 1, unav = 1, bad = false, st = null, seenSafe = false, seenBad = false;
  const ui = frame(el, 'Rolling update de api (3 réplicas)', 'Deployment', `<div class="ct-ctl"><label>maxSurge <select data-k="s"><option>0</option><option selected>1</option><option>2</option></select></label><label>maxUnavailable <select data-k="u"><option>0</option><option selected>1</option><option>2</option></select></label><label><input type="checkbox" data-k="b"> image 1.6.0 défaillante</label></div><div class="ct-pods2" aria-live="polite"></div><div class="ct-acts"><button type="button" data-a="start" class="ct-primary">Démarrer la mise à jour</button><button type="button" data-a="step">Étape suivante</button></div><pre class="ct-out"></pre>`);
  const draw = () => {
    if (!st) { ui.q('.ct-pods2').innerHTML = '<span class="ct-p ct-old">1.5.0</span>'.repeat(want); ui.q('.ct-out').textContent = `pods : ${want}   prêts : ${want}   (1.5.0 en service, aucune bascule en cours)`; return; }
    ui.q('.ct-pods2').innerHTML = st.pods.map(p => `<span class="ct-p ct-${p.v}${p.ready ? '' : ' ct-nr'}">${p.v === 'old' ? '1.5.0' : '1.6.0'}${p.ready ? '' : ' ✗'}</span>`).join('');
    const ready = st.pods.filter(p => p.ready).length;
    ui.q('.ct-out').textContent = `pods : ${st.pods.length} (max ${want + surge})   prêts : ${ready} (min ${want - unav})\n` + st.log.join('\n');
  };
  const step = () => {
    const ready = () => st.pods.filter(p => p.ready).length;
    const newN = st.pods.filter(p => p.v === 'new').length;
    if (newN < want && st.pods.length < want + surge) { st.pods.push({ v: 'new', ready: !bad }); st.log.push('+ pod 1.6.0 créé' + (bad ? ' → CrashLoopBackOff' : ' → prêt')); return; }
    const old = st.pods.findIndex(p => p.v === 'old');
    if (old >= 0 && ready() - 1 >= want - unav) { st.pods.splice(old, 1); st.log.push('− pod 1.5.0 arrêté'); return; }
    if (old < 0 && st.pods.every(p => p.ready)) { st.log.push('deployment "api" successfully rolled out'); st.done = 'ok'; return; }
    st.log.push(bad ? 'blocage : les nouveaux pods ne sont jamais prêts, la bascule s\'arrête (rollout undo)' : 'attente de disponibilité…'); st.done = bad ? 'stuck' : st.done;
  };
  ui.root.addEventListener('change', e => { const k = e.target.dataset.k; if (k === 's') surge = +e.target.value; if (k === 'u') unav = +e.target.value; if (k === 'b') bad = e.target.checked; st = null; draw(); });
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'start') {
      if (surge === 0 && unav === 0) { ui.fb('L\'API refuse : maxUnavailable ne peut pas valoir 0 quand maxSurge vaut 0 (la bascule ne pourrait jamais avancer).', false); return; }
      st = { pods: [{ v: 'old', ready: true }, { v: 'old', ready: true }, { v: 'old', ready: true }], log: [] }; draw(); ui.fb('Avance étape par étape et surveille le nombre de pods prêts.', true); return;
    }
    if (!st || st.done) return;
    step(); draw();
    if (st.done === 'ok' && unav === 0) seenSafe = true;
    if (st.done === 'stuck') seenBad = true;
    if (st.done === 'ok') ui.fb(unav === 0 ? '<b>Bascule terminée sans jamais passer sous 3 pods prêts</b> : maxUnavailable 0, maxSurge 1.' : `Bascule terminée, mais la capacité est descendue à ${want - unav} pod(s) prêt(s) pendant l'opération.`, unav === 0);
    if (st.done === 'stuck') ui.fb(`<b>Bascule bloquée.</b> Les anciens pods continuent de servir (au moins ${Math.max(0, want - unav)} prêts) : c'est le filet de sécurité. Il reste à faire rollout undo.`, true);
    if (seenSafe && seenBad) { ui.fb('<b>Les deux leçons sont acquises</b> : maxUnavailable 0 garde toute la capacité, et une image défaillante bloque la bascule sans couper le service.', true); solve(); }
  });
  draw();
  ui.fb('Choisis les paramètres puis « Démarrer ». Objectif : réussir une bascule sans perte de capacité, puis observer une image défaillante.', true);
  if (reduce()) el.classList.add('ct-reduce');
};
})(typeof window !== 'undefined' ? window : globalThis);
