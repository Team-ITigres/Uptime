/* Uptime · Virtualisation — mini-jeux propres au cours (G.GAMES.vz*).
   vzTerm   : atelier terminal guidé sur un monde isolé (même interpréteur que les missions).
   vzCapa   : placer des VM sur trois nœuds pour survivre à la perte de n'importe lequel (N+1).
   vzLic    : compter les cœurs à licencier (VMware sous Broadcom, Windows Server, Proxmox).
   vzQuorum : jouer avec les votes corosync, le QDevice et le split-brain.
   vzMatrix : pondérer une matrice de décision et voir le classement bouger.
   vzHost   : démarrer des VM sur un serveur physique (vCPU partagés, mémoire réservée, disque virtuel = fichier).
   vzClust  : migrer une VM à chaud puis débrancher un hôte pour voir la haute disponibilité relancer ses VM.
   vzSnap   : prendre un instantané, laisser grossir le delta, puis revenir en arrière ou consolider. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, VZ = G.VZ;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function frame(el, title, tag, body) {
  el.innerHTML = `<section class="vz-game"><header><b>${esc(title)}</b><span>${esc(tag)}</span></header>${body}<p class="vz-fb" aria-live="polite"></p></section>`;
  const root = el.firstElementChild;
  return { root, q: s => root.querySelector(s), qa: s => [...root.querySelectorAll(s)], fb: (h, ok) => { const f = root.querySelector('.vz-fb'); f.innerHTML = h; f.dataset.ok = ok ? '1' : '0'; } };
}

// ---------------------------------------------------------------------------------- 1. atelier terminal
W.vzTerm = (el, o = {}, solve = () => {}) => {
  const E = VZ.engine, host = o.host || 'pve01';
  const ui = frame(el, o.goal || 'Atelier', host, `<pre class="vz-log" role="log" tabindex="0" aria-label="Sortie du terminal"></pre><form class="vz-in"><label><span class="vz-ps"></span><input aria-label="Commande" autocomplete="off" spellcheck="false" autocapitalize="off"></label><button type="submit">Exécuter</button></form><div class="vz-acts"><button type="button" data-a="tip">Indice</button><button type="button" data-a="ex">Voir un exemple</button><button type="button" data-a="reset">Nouvel environnement</button></div><pre class="vz-ex" hidden></pre>`);
  const log = ui.q('.vz-log'), input = ui.q('input'), ps = ui.q('.vz-ps');
  let L, S, hist = [], cur = 0, won = false;
  const reset = () => {
    L = E.createLab({ n: o.n || 0, routers: { [host]: {} } }); S = E.session(L, host); hist = []; cur = 0;
    (o.pre || []).forEach(l => E.exec(S, l));
    log.textContent = `${host} — environnement isolé de l'atelier (tes missions ne sont pas touchées)\n`;
    ps.textContent = E.prompt(S); ui.fb('Tape la commande puis Entrée. Tab complète, ↑ ↓ parcourent tes essais.', true);
  };
  const add = (t, cls) => { const s = document.createElement('span'); s.textContent = t; if (cls) s.className = 'vz-' + cls; log.appendChild(s); log.scrollTop = log.scrollHeight; };
  reset();
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'reset') { won = false; reset(); }
    if (b.dataset.a === 'tip') ui.fb(esc(o.tip || ''), true);
    if (b.dataset.a === 'ex') { const x = ui.q('.vz-ex'); x.hidden = !x.hidden; x.textContent = o.example || ''; }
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
    else if (!won && !S.here) ui.fb(r.out && r.out.split('\n').some(l => E.classify(l) === 'err') ? 'Lis la première ligne d\'erreur : elle dit presque toujours quoi corriger. ↑ rappelle ta commande.' : 'Pas encore. ' + esc(o.tip || ''), false);
    input.focus();
  });
};

// ---------------------------------------------------------------------------------- 2. placement N+1
const CAPA_VMS = [
  ['srv-pg01', 64, 'pg'], ['srv-pg02', 64, 'pg'], ['srv-elk01', 96], ['srv-web01', 8, 'web'], ['srv-web02', 8, 'web'],
  ['srv-gitlab01', 32], ['srv-bi01', 48], ['srv-ged01', 24], ['srv-mon01', 16], ['srv-erp01', 32], ['srv-build01', 24],
];
W.vzCapa = (el, o = {}, solve = () => {}) => {
  const cap = o.cap || 224, nodes = ['pve01', 'pve02', 'pve03'];
  const place = {}; CAPA_VMS.forEach(([n], i) => { place[n] = nodes[i % 3 === 2 ? 0 : i % 3]; });
  const ui = frame(el, 'Placer la production sur trois nœuds', `${cap} Gio utiles par nœud`, `<p>Chaque nœud offre <b>${cap} Gio</b> utiles. Place les VM pour que la perte de <b>n'importe quel</b> nœud laisse assez de place ailleurs pour tout relancer. Les deux PostgreSQL ne doivent jamais partager un nœud, les deux frontaux web non plus.</p><div class="vz-capa" role="group" aria-label="Placement des VM"></div><div class="vz-bars"></div><div class="vz-acts"><button type="button" class="vz-primary" data-a="test">Simuler la panne de chaque nœud</button></div><pre class="vz-out" aria-live="polite"></pre>`);
  const draw = () => {
    ui.q('.vz-capa').innerHTML = CAPA_VMS.map(([n, m, grp]) => `<label class="vz-vm"><span><b>${esc(n)}</b> <small>${m} Gio${grp ? ' · groupe ' + grp : ''}</small></span><select data-vm="${esc(n)}" aria-label="Nœud de ${esc(n)}">${nodes.map(x => `<option${place[n] === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`).join('');
    ui.q('.vz-bars').innerHTML = nodes.map(x => { const u = used(x); return `<div class="vz-bar"><span>${x}</span><div class="vz-track" role="img" aria-label="${x} : ${u} Gio sur ${cap}"><i style="width:${Math.min(100, 100 * u / cap)}%" class="${u > cap ? 'vz-over' : ''}"></i></div><b>${u} / ${cap}</b></div>`; }).join('');
  };
  const used = x => CAPA_VMS.filter(([n]) => place[n] === x).reduce((a, v) => a + v[1], 0);
  ui.root.addEventListener('change', e => { const s = e.target.closest('[data-vm]'); if (!s) return; place[s.dataset.vm] = s.value; draw(); ui.q('.vz-out').textContent = ''; });
  ui.root.addEventListener('click', e => {
    if (!e.target.closest('[data-a=test]')) return;
    const lines = []; let ok = true;
    for (const x of nodes) if (used(x) > cap) { ok = false; lines.push(`✗ ${x} est déjà plein en temps normal (${used(x)} Gio > ${cap}).`); }
    for (const g of ['pg', 'web']) { const ns = CAPA_VMS.filter(v => v[2] === g).map(v => place[v[0]]); if (ns[0] === ns[1]) { ok = false; lines.push(`✗ Les deux VM du groupe « ${g} » sont sur ${ns[0]} : une seule panne coupe le service.`); } }
    for (const down of nodes) {
      const free = {}; nodes.filter(x => x !== down).forEach(x => { free[x] = cap - used(x); });
      const victims = CAPA_VMS.filter(([n]) => place[n] === down).sort((a, b) => b[1] - a[1]); const lost = [];
      for (const [n, m] of victims) { const t = Object.keys(free).sort((a, b) => free[b] - free[a])[0]; if (free[t] >= m) free[t] -= m; else lost.push(`${n} (${m} Gio)`); }
      if (lost.length) { ok = false; lines.push(`✗ Panne de ${down} : impossible de relancer ${lost.join(', ')}.`); } else lines.push(`✓ Panne de ${down} : tout redémarre ailleurs (reste ${Object.entries(free).map(([k, v]) => `${k} ${v} Gio`).join(', ')}).`);
    }
    ui.q('.vz-out').textContent = lines.join('\n');
    if (ok) { ui.fb('<b>Placement N+1 validé.</b> Remarque la marge : un nœud n\'est « plein » qu\'à environ deux tiers en temps normal. C\'est le prix de la tolérance de panne sur trois nœuds.', true); solve(); }
    else ui.fb('Pas encore. Une piste : commence par séparer les paires, puis répartis les grosses VM (elk, pg, bi) avant les petites.', false);
  });
  draw();
};

// ---------------------------------------------------------------------------------- 3. licences : compter les cœurs
const LIC = [
  { p: '<b>VMware vSphere Foundation</b> (abonnement, règles 2025) — 3 hôtes, chacun avec 2 processeurs de <b>12 cœurs</b>. Combien de cœurs facturés ?', a: 96, w: 'Minimum de <b>16 cœurs par processeur</b> : 3 × 2 × 16 = 96. Les 72 cœurs réels sont « arrondis » à 96 ; et 96 dépasse le minimum de commande de 72 cœurs.' },
  { p: '<b>VMware vSphere Foundation</b> — une petite agence avec 2 hôtes à 1 processeur de <b>16 cœurs</b>. Combien de cœurs facturés ?', a: 72, w: '2 × 16 = 32 cœurs réels, mais Broadcom impose depuis avril 2025 un <b>minimum de 72 cœurs par commande</b> : la facture porte sur 72.' },
  { p: '<b>Windows Server 2025 Datacenter</b> — HV01 a 2 processeurs de <b>16 cœurs</b>. Combien de cœurs licencier pour y faire tourner autant de VM Windows qu\'on veut ?', a: 32, w: 'On licencie tous les cœurs physiques, avec un minimum de 8 par processeur et 16 par serveur : 2 × 16 = 32 (vendus en paquets de 2 cœurs, soit 16 paquets). Datacenter couvre alors un nombre illimité de VM Windows sur cet hôte.' },
  { p: '<b>Windows Server 2025 Standard</b> — un hôte de 2 × 8 cœurs doit faire tourner <b>6 VM Windows</b>. Combien de cœurs Standard faut-il acheter ?', a: 48, w: 'Licencier les 16 cœurs en Standard donne droit à 2 VM. Pour 6 VM, il faut licencier l\'hôte <b>3 fois</b> : 3 × 16 = 48 cœurs. Au-delà de quelques VM, Datacenter devient moins cher.' },
  { p: '<b>Proxmox VE</b> — abonnement de support pour le cluster aurora-pve : 3 nœuds à 2 processeurs. Combien d\'abonnements « par socket » ?', a: 6, w: 'Les abonnements Proxmox se comptent <b>par socket (processeur)</b>, pas par cœur : 3 × 2 = 6. Le logiciel lui-même est libre (AGPLv3) ; l\'abonnement paie le dépôt « enterprise » et le support.' },
];
W.vzLic = (el, o = {}, solve = () => {}) => {
  let i = 0, ok = 0;
  const ui = frame(el, 'Combien de cœurs paies-tu ?', 'licences 2026', `<div class="vz-lic"><p class="vz-q"></p><form class="vz-num"><label>Réponse <input type="number" min="0" inputmode="numeric" aria-label="Nombre"></label><button type="submit" class="vz-primary">Valider</button></form><p class="vz-step" aria-live="polite"></p></div>`);
  const show = () => { ui.q('.vz-q').innerHTML = LIC[i].p; ui.q('.vz-step').textContent = `Cas ${i + 1} sur ${LIC.length}`; const inp = ui.q('input'); inp.value = ''; inp.disabled = false; inp.focus && inp.focus(); };
  ui.q('form').addEventListener('submit', e => {
    e.preventDefault(); const inp = ui.q('input'); if (inp.disabled) return; const v = +inp.value; const R = LIC[i];
    if (v === R.a) { ok++; ui.fb('<b>Juste.</b> ' + R.w, true); } else ui.fb(`Non : ${R.a}. ` + R.w, false);
    inp.disabled = true;
    setTimeout(() => { i++; if (i < LIC.length) show(); else { ui.q('.vz-q').innerHTML = `<b>${ok} / ${LIC.length}</b> cas justes.`; if (ok >= 4) { ui.fb('Tu sais maintenant lire un devis : les minimums (par processeur, par commande, par serveur) pèsent souvent plus que le nombre réel de cœurs.', true); solve(); } else { ui.fb('Il faut au moins 4 cas justes. Relis les règles de minimum, puis recommence.', false); i = 0; ok = 0; setTimeout(show, 1600); } } }, K && K.reduce && K.reduce() ? 300 : 2400);
  });
  show();
};

// ---------------------------------------------------------------------------------- 4. quorum corosync
const QTASKS = [
  { nodes: 3, qd: false, t: 'Cluster de 3 nœuds : arrête <b>un</b> nœud et constate que le cluster garde le quorum.', ok: s => s.down === 1 && s.quorate, w: '3 votes attendus, quorum à 2 : les deux survivants continuent. La HA relance ailleurs les VM du nœud perdu.' },
  { nodes: 3, qd: false, t: 'Toujours 3 nœuds : trouve l\'état où les survivants <b>perdent</b> le quorum.', ok: s => s.down === 2 && !s.quorate, w: 'Avec un seul vote sur 3, le dernier nœud se met en lecture seule (/etc/pve bloqué) et, si la HA est active, son chien de garde le redémarre : c\'est le <i>fencing</i>, qui évite deux copies d\'une même VM.' },
  { nodes: 2, qd: true, t: 'Cluster de 2 nœuds avec un <b>QDevice</b> : arrête un nœud et garde le quorum.', ok: s => s.down === 1 && s.qdUp && s.quorate, w: 'Le QDevice (corosync-qnetd sur une petite machine tierce) apporte le 3ᵉ vote : 2 sur 3, le nœud survivant reste majoritaire.' },
  { nodes: 4, qd: false, t: '4 nœuds, deux salles : coupe le lien entre les salles (2 + 2) et regarde ce qui reste quorate.', ok: s => s.split && !s.quorate, w: 'Aucune moitié n\'a la majorité (3 votes sur 4) : tout le cluster se fige. Un nombre pair de nœuds sans arbitre est une mauvaise idée.' },
];
W.vzQuorum = (el, o = {}, solve = () => {}) => {
  let k = 0, st;
  const ui = frame(el, 'Votes, quorum et split-brain', 'corosync votequorum', `<p class="vz-q"></p><div class="vz-qnodes" role="group" aria-label="Nœuds du cluster"></div><div class="vz-acts"><button type="button" data-a="split" hidden>Couper le lien entre les salles</button><button type="button" class="vz-primary" data-a="check">Valider cet état</button></div><pre class="vz-out" aria-live="polite"></pre>`);
  const init = () => { const T = QTASKS[k]; st = { up: Array(T.nodes).fill(true), qd: T.qd, qdUp: true, split: false }; ui.q('.vz-q').innerHTML = `Étape ${k + 1}/${QTASKS.length} — ${T.t}`; ui.q('[data-a=split]').hidden = T.nodes !== 4; draw(); };
  const calc = () => {
    const T = QTASKS[k], exp = T.nodes + (st.qd ? 1 : 0), need = Math.floor(exp / 2) + 1;
    let part = st.up.map((u, i) => u ? i : -1).filter(i => i >= 0);
    if (st.split) part = part.filter(i => i < 2);
    const votes = part.length + (st.qd && st.qdUp && part.length ? 1 : 0);
    return { exp, need, votes, quorate: votes >= need, down: st.up.filter(x => !x).length, qdUp: st.qdUp, split: st.split };
  };
  const draw = () => {
    const c = calc();
    ui.q('.vz-qnodes').innerHTML = st.up.map((u, i) => `<button type="button" class="vz-qn ${u ? 'vz-up' : 'vz-down'}" data-n="${i}" aria-pressed="${u}">pve0${i + 1}<small>${u ? 'en ligne' : 'arrêté'}${st.split && i >= 2 ? ' · salle B' : st.split ? ' · salle A' : ''}</small></button>`).join('') + (st.qd ? `<button type="button" class="vz-qn ${st.qdUp ? 'vz-up' : 'vz-down'}" data-qd="1" aria-pressed="${st.qdUp}">QDevice<small>${st.qdUp ? 'en ligne' : 'arrêté'}</small></button>` : '');
    ui.q('.vz-out').textContent = `Expected votes: ${c.exp}\nTotal votes:    ${c.votes}${st.split ? '   (vu depuis la salle A)' : ''}\nQuorum:         ${c.need}\nQuorate:        ${c.quorate ? 'Yes' : 'No  — Activity blocked'}`;
  };
  ui.root.addEventListener('click', e => {
    const n = e.target.closest('[data-n]'), qd = e.target.closest('[data-qd]'), a = e.target.closest('[data-a]');
    if (n) { st.up[+n.dataset.n] = !st.up[+n.dataset.n]; draw(); return; }
    if (qd) { st.qdUp = !st.qdUp; draw(); return; }
    if (a && a.dataset.a === 'split') { st.split = !st.split; a.textContent = st.split ? 'Rétablir le lien' : 'Couper le lien entre les salles'; draw(); return; }
    if (a && a.dataset.a === 'check') {
      const T = QTASKS[k], c = calc();
      if (T.ok(c)) { ui.fb('<b>Oui.</b> ' + T.w, true); k++; if (k < QTASKS.length) setTimeout(init, K && K.reduce && K.reduce() ? 200 : 2600); else { solve(); ui.fb('<b>Terminé.</b> Retiens la règle : majorité stricte des votes attendus, et un arbitre (QDevice) dès que le nombre de nœuds est pair.', true); } }
      else ui.fb(`Pas cet état : ${c.votes} vote(s) sur ${c.exp}, quorum à ${c.need}. Change l'état des nœuds puis valide.`, false);
    }
  });
  init();
};

// ---------------------------------------------------------------------------------- 6. un serveur, plusieurs VM
const HOST_VMS = [
  ['srv-web01', 2, 8, 40], ['srv-erp01', 8, 32, 260], ['srv-pg01', 8, 64, 400], ['srv-gitlab01', 8, 32, 200],
  ['srv-mon01', 4, 16, 80], ['srv-bi01', 8, 48, 300], ['srv-elk01', 16, 96, 500],
];
W.vzHost = (el, o = {}, solve = () => {}) => {
  const CORES = 32, MEM = 240, DISK = 2000, on = new Set();
  const ui = frame(el, 'Un serveur, plusieurs machines', 'esx01 · 2 × 16 cœurs · 256 Gio', `<p>esx01 est un vrai serveur : <b>2 processeurs</b> (on dit aussi <i>sockets</i>) de <b>16 cœurs</b>, 256 Gio de mémoire, dont 240 laissés aux VM, et 2 To de disque. L'<b>hyperviseur</b> installé dessus découpe ces ressources en <b>machines virtuelles</b> (VM) : chacune croit avoir son propre processeur, sa mémoire et son disque. Démarre les VM une par une et regarde les jauges.</p><div class="vz-capa" role="group" aria-label="Machines virtuelles à démarrer"></div><div class="vz-bars" aria-live="polite"></div><pre class="vz-out" aria-label="Fichiers sur le disque du serveur"></pre>`);
  const tot = i => [...on].reduce((a, n) => a + HOST_VMS.find(v => v[0] === n)[i], 0);
  const bar = (lbl, u, cap, txt) => `<div class="vz-bar"><span>${lbl}</span><div class="vz-track" role="img" aria-label="${lbl} : ${txt}"><i style="width:${Math.min(100, 100 * u / cap)}%"></i></div><b>${txt}</b></div>`;
  const draw = () => {
    ui.q('.vz-capa').innerHTML = HOST_VMS.map(([n, c, m, d]) => `<div class="vz-vm"><span><b>${esc(n)}</b> <small>${c} vCPU · ${m} Gio · disque ${d} Go</small></span><button type="button" data-vm="${esc(n)}"${on.has(n) ? ' disabled' : ''}>${on.has(n) ? 'En marche' : 'Démarrer'}</button></div>`).join('');
    const c = tot(1), m = tot(2), d = tot(3);
    ui.q('.vz-bars').innerHTML = bar('vCPU', c, CORES, `${c} / ${CORES} cœurs`) + bar('Mémoire', m, MEM, `${m} / ${MEM} Gio`) + bar('Disque', d, DISK, `${(d / 1000).toFixed(1).replace('.', ',')} / 2 To`);
    ui.q('.vz-out').textContent = on.size ? 'Sur le disque d\'esx01, un fichier par disque virtuel :\n' + [...on].map(n => `  ${n}.vmdk   ${HOST_VMS.find(v => v[0] === n)[3]} Go`).join('\n') : '';
  };
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-vm]'); if (!b || b.disabled) return;
    const v = HOST_VMS.find(x => x[0] === b.dataset.vm);
    if (tot(2) + v[2] > MEM) {
      ui.fb(`<b>Refusé : mémoire insuffisante.</b> ${esc(v[0])} demande ${v[2]} Gio, il en reste ${MEM - tot(2)}. Les vCPU, eux, dépassent déjà les cœurs sans rien bloquer : les VM n'utilisent presque jamais tous leurs vCPU en même temps, l'hyperviseur les fait <b>se partager</b> les cœurs. La mémoire, non : chaque Gio donné à une VM lui est <b>réservé</b>. C'est presque toujours elle qui limite le nombre de VM par serveur.`, true);
      solve(); return;
    }
    on.add(v[0]); draw();
    const c = tot(1);
    ui.fb(c > CORES ? `${c} vCPU pour ${CORES} cœurs : l'hyperviseur partage les cœurs entre les VM, chacune à son tour. Continue.` : `${esc(v[0])} tourne : ${v[1]} <b>vCPU</b> (processeurs virtuels), ${v[2]} Gio de mémoire, et un <b>disque virtuel</b> qui n'est qu'un fichier de ${v[3]} Go sur le disque du serveur. Continue.`, true);
  });
  draw();
};

// ---------------------------------------------------------------------------------- 7. cluster : migration à chaud et haute disponibilité
W.vzClust = (el, o = {}, solve = () => {}) => {
  const H = ['esx01', 'esx02', 'esx03'];
  const st = { esx01: ['srv-web01', 'srv-erp01'], esx02: ['srv-pg01', 'srv-mon01'], esx03: ['srv-gitlab01', 'srv-ged01'] };
  const vm = {}; Object.values(st).flat().forEach(n => { vm[n] = { s: 'run', note: '' }; });
  let step = 0, sel = null, down = null;
  const ui = frame(el, 'Le cluster CL-PROD', '3 hôtes · stockage partagé DS-SAN01', `<p class="vz-q"></p><div class="vz-clu" role="group" aria-label="Hôtes du cluster"></div><p class="vz-san">Stockage partagé <b>DS-SAN01</b> : les disques virtuels des six VM sont ici, visibles des trois hôtes.</p><div class="vz-acts"><button type="button" data-a="pull" hidden>Débrancher esx03</button></div>`);
  const T = ['<b>Étape 1 — migration à chaud.</b> Karim veut redémarrer esx01 pour une mise à jour, sans couper l\'ERP. Clique sur <code>srv-erp01</code>, puis sur « Déplacer ici » sous esx02.', '<b>Étape 2 — panne.</b> Simule maintenant la panne d\'un hôte : débranche esx03 et observe ce que deviennent ses VM.', '<b>Terminé.</b> Relis les deux messages : migration à chaud (sans coupure) et haute disponibilité (redémarrage automatique, avec coupure).'];
  const draw = () => {
    ui.q('.vz-q').innerHTML = T[step];
    ui.q('[data-a=pull]').hidden = step !== 1;
    ui.q('.vz-clu').innerHTML = H.map(h => `<div class="vz-hcol${down === h ? ' vz-hdown' : ''}"><b>${h}</b><small>${down === h ? 'hors tension' : 'en ligne'}</small>${st[h].map(n => `<button type="button" class="vz-chip vz-${vm[n].s}${sel === n ? ' vz-sel' : ''}" data-vm="${n}" aria-pressed="${sel === n}">${n}<small>${vm[n].s === 'run' ? 'en marche' : vm[n].s === 'off' ? 'arrêtée' : 'redémarre…'}${vm[n].note ? ' · ' + vm[n].note : ''}</small></button>`).join('')}${step === 0 && sel && !st[h].includes(sel) ? `<button type="button" class="vz-primary" data-to="${h}">Déplacer ici</button>` : ''}</div>`).join('');
  };
  ui.root.addEventListener('click', e => {
    const v = e.target.closest('[data-vm]'), to = e.target.closest('[data-to]'), a = e.target.closest('[data-a]');
    if (v && step === 0) { sel = v.dataset.vm; draw(); return; }
    if (to && sel) {
      const from = H.find(h => st[h].includes(sel)); st[from] = st[from].filter(n => n !== sel); st[to.dataset.to].push(sel);
      vm[sel].note = 'coupure : 0 s';
      ui.fb(`<b>Migration à chaud réussie.</b> ${esc(sel)} n'a jamais cessé de tourner : l'hyperviseur a copié sa <b>mémoire</b> vers ${esc(to.dataset.to)} pendant qu'elle travaillait, puis l'a figée une fraction de seconde pour la reprendre de l'autre côté. Le disque, lui, n'a pas bougé : il est sur le stockage partagé. Chez VMware, cela s'appelle <b>vMotion</b>.`, true);
      if (sel === 'srv-erp01') step = 1; sel = null; draw(); return;
    }
    if (a && a.dataset.a === 'pull' && step === 1) {
      down = 'esx03'; const lost = st.esx03.slice(); lost.forEach(n => { vm[n].s = 'off'; }); draw();
      ui.fb('esx03 vient de s\'éteindre : ses VM sont <b>arrêtées</b>, comme après une coupure de courant…', false);
      setTimeout(() => {
        lost.forEach((n, i) => { const t = i % 2 ? 'esx02' : 'esx01'; st[t].push(n); vm[n] = { s: 'run', note: 'redémarrée · coupure ≈ 2 min' }; });
        st.esx03 = []; step = 2; draw();
        ui.fb('<b>Haute disponibilité (HA).</b> Les hôtes restants ont constaté la panne et ont <b>redémarré</b> les VM perdues chez eux, sans intervention humaine. Ce n\'est pas une migration à chaud : la mémoire est morte avec esx03, les VM ont redémarré, d\'où une coupure de quelques minutes. Et c\'est possible parce que leurs disques sont sur le stockage <b>partagé</b>.', true);
        solve();
      }, K && K.reduce && K.reduce() ? 100 : 1500);
    }
  });
  draw();
};

// ---------------------------------------------------------------------------------- 8. instantané (snapshot) : delta, retour, consolidation
W.vzSnap = (el, o = {}, solve = () => {}) => {
  const CAP = 300, OTHER = 180;
  let snap = false, delta = 0, weeks = 0, data = 0, done = false;
  const ui = frame(el, 'Un instantané sur srv-web01', 'datastore DS-SAN01 · 300 Go', `<p>srv-web01 a un disque de <b>60 Go</b> sur un datastore de 300 Go partagé avec d'autres VM (180 Go). Un <b>instantané</b> (<i>snapshot</i>) fige le disque à un instant donné. Essaie : prends-en un, laisse passer les semaines, puis décide.</p><div class="vz-bars" aria-live="polite"></div><pre class="vz-out"></pre><div class="vz-acts"><button type="button" data-a="snap">Prendre un instantané</button><button type="button" data-a="week">Une semaine passe</button><button type="button" data-a="revert">Revenir à l'instantané</button><button type="button" data-a="del">Supprimer l'instantané</button></div>`);
  const draw = () => {
    const used = OTHER + 60 + delta, full = used >= CAP * 0.95;
    ui.q('.vz-bars').innerHTML = `<div class="vz-bar"><span>Espace</span><div class="vz-track" role="img" aria-label="Datastore : ${used} Go sur ${CAP}"><i style="width:${Math.min(100, 100 * used / CAP)}%" class="${full ? 'vz-over' : ''}"></i></div><b>${used} / ${CAP}</b></div>`;
    ui.q('.vz-out').textContent = `srv-web01.vmdk          60 Go   ${snap ? '(figé : plus personne n\'y écrit)' : '(la VM écrit ici)'}\n` + (snap ? `srv-web01-000001.vmdk   ${delta} Go   (delta : toutes les écritures depuis l'instantané)\n` : '') + `Semaines écoulées : ${weeks}`;
    ui.q('[data-a=snap]').disabled = snap; ui.q('[data-a=revert]').disabled = !snap; ui.q('[data-a=del]').disabled = !snap;
    ui.q('[data-a=week]').disabled = full;
  };
  ui.root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); if (!a || a.disabled) return;
    const k = a.dataset.a;
    if (k === 'snap') { snap = true; delta = 0; data = 0; ui.fb('Instantané pris. Le disque d\'origine est <b>figé</b> ; à partir de maintenant, chaque écriture de la VM part dans un fichier <b>delta</b>. Laisse passer quelques semaines.', true); }
    if (k === 'week') {
      weeks++; data++; if (snap) delta += 15;
      const used = OTHER + 60 + delta;
      ui.fb(!snap ? 'Sans instantané, la VM écrit directement dans son disque : rien ne grossit. Prends un instantané d\'abord.' : used >= CAP * 0.95 ? `<b>Datastore presque plein.</b> Le delta fait ${delta} Go : s'il atteint la limite, <b>toutes</b> les VM de ce datastore se figent faute de place. Décide maintenant : revenir ou supprimer ?` : `Le delta grossit : ${delta} Go. Les lectures traversent maintenant le delta puis le disque figé : un peu plus lent.`, used < CAP * 0.95);
    }
    if (k === 'revert') { ui.fb(`<b>Retour à l'instantané.</b> Le delta est jeté : la VM revient exactement à l'état du jour de l'instantané… et <b>perd ${data} semaine(s)</b> de données. Utile juste après une mise à jour ratée, désastreux des semaines plus tard.`, false); snap = false; delta = 0; }
    if (k === 'del') {
      const d = delta; snap = false; delta = 0;
      if (weeks >= 2 && d > 0) { done = true; ui.fb(`<b>Consolidation.</b> Supprimer un instantané ne jette rien : l'hyperviseur <b>fusionne</b> les ${d} Go du delta dans le disque d'origine (beaucoup d'écritures, donc à surveiller), puis efface le delta. Les données sont gardées, la place est rendue. Retiens : un instantané se garde quelques heures ou jours, pas des semaines.`, true); solve(); }
      else ui.fb('Instantané supprimé (le petit delta a été fusionné dans le disque). Recommence en laissant passer au moins deux semaines avant de le supprimer, pour voir l\'effet.', false);
    }
    draw();
  });
  draw();
};

// ---------------------------------------------------------------------------------- 5. matrice de décision pondérée
const CRIT = [
  ['Coût sur 3 ans (licences, abonnements, support)', 'cout'], ['Support éditeur 24/7 et délais', 'support'], ['Compétences internes', 'skills'],
  ['Écosystème (sauvegarde, supervision, matériel certifié)', 'eco'], ['HA, PRA et migration à chaud', 'ha'], ['Risque fournisseur (prix, pérennité)', 'risque'],
];
const PLAT = {
  'VMware VVF': { cout: 1, support: 4, skills: 5, eco: 5, ha: 5, risque: 1 },
  'Proxmox VE': { cout: 5, support: 3, skills: 4, eco: 3, ha: 4, risque: 4 },
  'Hyper-V 2025': { cout: 4, support: 4, skills: 3, eco: 4, ha: 4, risque: 3 },
  'Nutanix AHV': { cout: 2, support: 5, skills: 2, eco: 4, ha: 5, risque: 3 },
};
W.vzMatrix = (el, o = {}, solve = () => {}) => {
  const w = { cout: 20, support: 20, skills: 15, eco: 15, ha: 15, risque: 15 };
  const ui = frame(el, 'Matrice de décision pondérée', 'notes de 1 à 5', `<p>Karim a fixé le cadre : <b>le coût pèse au moins 30 %</b>, <b>les compétences au moins 20 %</b>, <b>le risque fournisseur au moins 15 %</b>, aucun critère sous 5 %, total exactement 100 %. Règle les poids et regarde le classement.</p><div class="vz-weights"></div><p class="vz-sum" aria-live="polite"></p><div class="vz-rank" aria-live="polite"></div>`);
  const draw = () => {
    ui.q('.vz-weights').innerHTML = CRIT.map(([lbl, k]) => `<label class="vz-w"><span>${esc(lbl)}</span><input type="range" min="0" max="60" step="5" value="${w[k]}" data-k="${k}" aria-label="Poids : ${esc(lbl)}"><b>${w[k]} %</b></label>`).join('');
    score();
  };
  const score = () => {
    const sum = Object.values(w).reduce((a, b) => a + b, 0);
    const rows = Object.entries(PLAT).map(([n, s]) => [n, CRIT.reduce((a, [, k]) => a + s[k] * w[k], 0) / 100]).sort((a, b) => b[1] - a[1]);
    ui.q('.vz-sum').textContent = `Total des poids : ${sum} %`;
    ui.q('.vz-rank').innerHTML = `<ol>${rows.map(([n, v]) => `<li><span>${esc(n)}</span><i style="width:${v * 20}%"></i><b>${v.toFixed(2)}</b></li>`).join('')}</ol>`;
    const valid = sum === 100 && w.cout >= 30 && w.skills >= 20 && w.risque >= 15 && Object.values(w).every(x => x >= 5);
    if (valid) { ui.fb(`<b>Pondération conforme.</b> ${esc(rows[0][0])} sort devant avec ${rows[0][1].toFixed(2)} ; écart avec le 2ᵉ : ${(rows[0][1] - rows[1][1]).toFixed(2)}. Si l\'écart est faible, la décision dépend surtout des poids : dis-le dans ta note à Karim.`, true); solve(); }
    else ui.fb(sum !== 100 ? `La somme doit faire 100 % (actuellement ${sum} %).` : 'Respecte les minimums fixés par Karim (coût ≥ 30, compétences ≥ 20, risque ≥ 15, chaque critère ≥ 5).', false);
  };
  ui.root.addEventListener('input', e => { const r = e.target.closest('[data-k]'); if (!r) return; w[r.dataset.k] = +r.value; r.nextElementSibling.textContent = r.value + ' %'; score(); });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);
