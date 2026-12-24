/* Uptime · Serveurs Linux en production — mini-jeux du cours, partie 2 : la porte SSH, le fichier fautif, la chaîne d'une visite,
   le chantier LVM, la chasse aux gigaoctets et la rotation des journaux. Styles .slx-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const { fb, esc } = K;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const head = (i, n, h) => `<b>${i + 1} / ${n}.</b> ${h}`;
const go1 = n => (Number.isInteger(n) ? n : n.toFixed(1)).toString().replace('.', ',');

// ===================================================================== 5. slporte : régler sshd et voir, en direct, qui entre
// opts = { set: réglages de départ, want: { visiteur: true|false }, win }
const REG = [['depot', 'Ta clé publique est déposée sur le serveur', 'ssh-copy-id'], ['pwd', 'Le serveur accepte les mots de passe', 'PasswordAuthentication'], ['root', 'Le compte root peut se connecter', 'PermitRootLogin'], ['pass', 'Ta clé privée a une phrase de passe', 'ssh-keygen']];
const VIS = [
  ['toi', 'Toi', 'avec ta clé, depuis poste-adm', s => s.depot ? [1, 'ta clé correspond à la clé déposée'] : s.pwd ? [1, 'mais seulement avec un mot de passe'] : [0, 'aucune clé déposée, mot de passe refusé : tu es dehors']],
  ['robot', 'Un robot', 'essaie 10 000 mots de passe sur ton compte', s => s.pwd ? [1, 'le serveur le laisse essayer : tôt ou tard, il trouvera'] : [0, 'le serveur ne demande même pas de mot de passe']],
  ['rootbot', 'Un autre robot', 'vise le compte root', s => s.root && s.pwd ? [1, 'root existe sur tous les Linux : la moitié du travail est faite'] : s.root ? [0, 'root est permis, mais sans mot de passe : il lui faudrait une clé'] : [0, 'root est refusé, quoi qu\'il présente']],
  ['voleur', 'Un voleur', 'a pris ton ordinateur portable', s => !s.depot ? [0, 'ta clé n\'ouvre rien'] : s.pass ? [0, 'la clé est chiffrée : il lui manque la phrase de passe'] : [1, 'la clé est en clair sur le disque']],
];
W.slporte = (el, o = {}, solve = () => {}) => {
  const s = Object.assign({ depot: false, pwd: true, root: true, pass: false }, o.set); let done = false; const want = { toi: 1, robot: 0, rootbot: 0, voleur: 0 };
  el.innerHTML = `<div class="game slx-g slx-g-porte"><div class="slx-g-regs" role="group" aria-label="Réglages">${REG.map(([k, t, c]) => `<button type="button" class="slx-g-reg" data-k="${k}"><i aria-hidden="true"></i><span><b>${t}</b><small>${c}</small></span></button>`).join('')}</div><div class="slx-g-vis" aria-live="polite"></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    $$(el, '[data-k]').forEach(b => { b.classList.toggle('on', !!s[b.dataset.k]); b.setAttribute('aria-pressed', !!s[b.dataset.k]); });
    const R = VIS.map(([k, n, d, f]) => [k, n, d, ...f(s)]); $(el, '.slx-g-vis').innerHTML = R.map(([k, n, d, ok, w]) => `<div class="${ok ? 'in' : 'out'} ${ok === want[k] ? 'good' : 'bad'}"><span><b>${n}</b><small>${d}</small></span><em>${ok ? 'entre' : 'reste dehors'}</em><p>${w}.</p></div>`).join('');
    const all = R.every(([k, , , ok]) => ok === want[k]) && !s.root && s.depot; if (all && !done) { done = true; fb(el, true, `<b>Toi seul entres.</b> ${o.win || ''}`); solve(); }
    else if (!all && !done) fb(el, !R[0][3] ? false : true, !R[0][3] ? 'Attention : tu viens de t\'enfermer dehors. Sur un vrai serveur, il faudrait aller à sa console.' : 'Change un réglage et regarde qui entre. But : toi, et personne d\'autre, avec root fermé.');
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; s[b.dataset.k] = !s[b.dataset.k]; draw(); }); draw();
};

// ===================================================================== 6. slfaute : un message d'erreur, un fichier, une ligne à cliquer
// opts.rounds = [{ file, cmd, msg, q, txt, a, fix, w, no? }]
W.slfaute = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, wait = false, done = false;
  el.innerHTML = '<div class="game slx-g"><div class="slx-g-q"></div><div class="slx-g-msg"></div><div class="slx-g-file"></div><div class="slx-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri], L = r.txt.replace(/\n$/, '').split('\n'); $(el, '.slx-g-q').innerHTML = head(ri, R.length, r.q); $(el, '.slx-g-msg').innerHTML = `<div><i>#</i> ${esc(r.cmd)}</div><pre>${esc(r.msg)}</pre>`;
    $(el, '.slx-g-file').innerHTML = `<div class="slx-g-fn">${esc(r.file)}</div>` + L.map((l, k) => `<button type="button" data-l="${k}" class="${(wait || done) && k === r.a ? 'y' : ''}" ${l.trim() ? '' : 'tabindex="-1"'} aria-label="Ligne ${k + 1} : ${esc(l.trim() || 'vide')}"><i>${k + 1}</i><span>${esc((wait || done) && k === r.a ? r.fix : l) || '&nbsp;'}</span></button>`).join('');
    $(el, '.slx-g-act').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Fichier suivant</button>' : ''; };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; wait = false; draw(); fb(el, true, 'Lis d\'abord le message, puis le fichier.'); return; } const b = e.target.closest('[data-l]'); if (!b || wait || done) return; const r = R[ri];
    if (+b.dataset.l !== r.a) { fb(el, false, r.no || 'Cette ligne est correcte. Relis le message : que cite-t-il ?'); return; } if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Trouvé, et corrigé.</b> ${r.w}`); if (done) solve(); });
  draw(); fb(el, true, 'Clique la ligne à corriger.');
};

// ===================================================================== 7. slchaine : suivre une visite, sonder chaque étage, désigner le premier qui casse
// opts.rounds = [{ q, probes: [[commande, sortie, ok?], …] (5 étages), a, w }]
const ETAGES = [['Visiteur', 'navigateur'], ['nginx', 'port 443'], ['Application', 'port 8080'], ['MariaDB', 'port 3306'], ['Disque', 'volumes']];
W.slchaine = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, sel = -1, seen = new Set(), wait = false, done = false;
  el.innerHTML = '<div class="game slx-g"><div class="slx-g-q"></div><div class="slx-g-chn" role="group" aria-label="Étages du service"></div><div class="slx-g-probe"></div><div class="slx-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri]; $(el, '.slx-g-q').innerHTML = head(ri, R.length, r.q);
    $(el, '.slx-g-chn').innerHTML = ETAGES.map(([n, d], k) => `<button type="button" data-s="${k}" class="${k === sel ? 'sel' : ''} ${seen.has(k) ? (r.probes[k][2] ? 'ok' : 'ko') : ''} ${(wait || done) && k === r.a ? 'cul' : ''}" aria-pressed="${k === sel}"><b>${n}</b><small>${d}</small></button>`).join('<span aria-hidden="true"></span>');
    $(el, '.slx-g-probe').innerHTML = sel < 0 ? '<p>Clique un étage pour le tester.</p>' : `<div><i>$</i> ${esc(r.probes[sel][0])}</div><pre>${esc(r.probes[sel][1])}</pre>`;
    $(el, '.slx-g-act').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Panne suivante</button>' : done || sel < 0 ? '' : '<button type="button" class="btn sm" data-ac>La cause est ici</button>'; };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; sel = -1; seen = new Set(); wait = false; draw(); fb(el, true, 'Nouvelle panne. Teste, puis désigne.'); return; }
    const b = e.target.closest('[data-s]'); if (b && !wait && !done) { sel = +b.dataset.s; seen.add(sel); draw(); const n = el.querySelector(`[data-s="${sel}"]`); if (n) n.focus(); fb(el, true, `${seen.size} test${seen.size > 1 ? 's' : ''} sur 5. Continue, ou désigne cet étage.`); return; }
    if (e.target.closest('[data-ac]')) { const r = R[ri]; if (sel === r.a) { if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>C'est bien là.</b> ${r.w}`); if (done) solve(); } else fb(el, false, r.probes[sel][2] ? 'Ce test est bon : cet étage fait son travail.' : 'Cet étage échoue, mais à cause d\'un autre. Teste celui dont il dépend.'); } });
  draw(); fb(el, true, 'Une commande par étage. Trouve celui qui cause vraiment la panne.');
};

// ===================================================================== 8. slvol : le chantier LVM, bloc par bloc
// opts.rounds = [{ q, start: {…}, goal: s => bool, cmds: [clés], w }] ; état : pv (disques préparés), vg (disques du groupe), lv, fs (Go), mnt, tab
const DISK = { sdb: 10, sdc: 10 };
const LVC = {
  pvb: ['pvcreate /dev/sdb', s => s.pv.includes('sdb') ? 'Can\'t initialize physical volume "/dev/sdb" of volume group "vg_donnees" without -ff' : (s.pv.push('sdb'), 'Physical volume "/dev/sdb" successfully created.')],
  pvc: ['pvcreate /dev/sdc', s => s.pv.includes('sdc') ? 'Can\'t initialize physical volume "/dev/sdc" of volume group "vg_donnees" without -ff' : (s.pv.push('sdc'), 'Physical volume "/dev/sdc" successfully created.')],
  vg: ['vgcreate vg_donnees /dev/sdb', s => s.vg.length ? 'New volume group name "vg_donnees" is invalid.' : !s.pv.includes('sdb') ? null : (s.vg.push('sdb'), 'Volume group "vg_donnees" successfully created')],
  vge: ['vgextend vg_donnees /dev/sdc', s => !s.vg.length ? 'Volume group "vg_donnees" not found' : s.vg.includes('sdc') ? 'Physical volume \'/dev/sdc\' is already in volume group \'vg_donnees\'' : !s.pv.includes('sdc') ? null : (s.vg.push('sdc'), 'Volume group "vg_donnees" successfully extended')],
  lv: ['lvcreate -L 4G -n lv_materiel vg_donnees', s => !s.vg.length ? 'Volume group "vg_donnees" not found' : s.lv ? 'Logical Volume "lv_materiel" already exists in volume group "vg_donnees"' : (s.lv = 4, 'Logical volume "lv_materiel" created.')],
  fs: ['mkfs.ext4 /dev/vg_donnees/lv_materiel', s => !s.lv ? 'The file /dev/vg_donnees/lv_materiel does not exist' : s.mnt ? '/dev/vg_donnees/lv_materiel is mounted; will not make a filesystem here!' : s.fs ? 'contains a ext4 file system. Proceed anyway? (y,N) N' : (s.fs = s.lv, 'Writing superblocks and filesystem accounting information: done')],
  mnt: ['mount /dev/vg_donnees/lv_materiel /srv/materiel', s => !s.lv ? 'special device /dev/vg_donnees/lv_materiel does not exist.' : !s.fs ? 'wrong fs type, bad option, bad superblock' : s.mnt ? 'already mounted on /srv/materiel.' : (s.mnt = true, '')],
  tab: ['ajouter la ligne UUID=… dans /etc/fstab', s => !s.fs ? 'blkid ne donne pas encore d\'UUID : le volume n\'est pas formaté.' : s.tab ? 'La ligne y est déjà.' : (s.tab = true, '')],
  lx: ['lvextend -L +4G /dev/vg_donnees/lv_materiel', s => !s.lv ? 'Failed to find logical volume "vg_donnees/lv_materiel"' : cap(s) - s.lv < 4 ? `Insufficient free space: 1024 extents needed, but only ${(cap(s) - s.lv) * 256} available` : (s.lv += 4, 'Logical volume vg_donnees/lv_materiel successfully resized.')],
  rs: ['resize2fs /dev/vg_donnees/lv_materiel', s => !s.fs ? 'Bad magic number in super-block' : s.fs === s.lv ? 'The filesystem is already that size. Nothing to do!' : (s.fs = s.lv, `on-line resizing required. The filesystem is now ${s.lv} GiB long.`)],
};
const cap = s => s.vg.reduce((a, d) => a + DISK[d], 0);
W.slvol = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, s, log, wait = false, done = false; const load = () => { s = JSON.parse(JSON.stringify(Object.assign({ pv: [], vg: [], lv: 0, fs: 0, mnt: false, tab: false }, R[ri].start))); log = []; }; const goal = q => Object.entries(R[ri].goal).every(([k, v]) => q[k] === v);
  el.innerHTML = '<div class="game slx-g"><div class="slx-g-q"></div><div class="slx-g-lvm" role="img" aria-label="Schéma des disques et du volume"></div><div class="slx-g-shell"></div><div class="slx-g-pool"></div><div class="gfb" aria-live="polite"></div></div>';
  const row = (t, sub, inner) => `<div class="slx-g-lr"><div><b>${t}</b><small>${sub}</small></div><div class="slx-g-lb">${inner}</div></div>`;
  const draw = () => { const r = R[ri], ds = r.disks || ['sdb'], tot = ds.length * 10; $(el, '.slx-g-q').innerHTML = head(ri, R.length, r.q); const w = g => `style="flex:0 0 calc(${g / tot * 100}% - 4px)"`;
    $(el, '.slx-g-lvm').innerHTML = row('Dossier', 'ce que voit l\'application', s.mnt ? `<span class="fs" ${w(s.fs)}>/srv/materiel · ${s.fs} Go</span>` : `<span class="no" ${w(4)}>rien n'est monté</span>`)
      + row('Système de fichiers', 'ext4', s.fs ? `<span class="fs" ${w(s.fs)}>${s.fs} Go</span>` : '') + row('Volume logique', 'lv_materiel', s.lv ? `<span class="lv" ${w(s.lv)}>${s.lv} Go</span>` : '')
      + row('Groupe de volumes', 'vg_donnees', s.vg.length ? `<span class="vg" ${w(cap(s))}>${cap(s)} Go, dont ${cap(s) - s.lv} libres</span>` : '') + row('Disques', 'le matériel', ds.map(d => `<span class="${s.pv.includes(d) ? 'pv' : 'no'}" ${w(10)}>${d} · 10 Go${s.pv.includes(d) ? ' · préparé' : ''}</span>`).join(''));
    $(el, '.slx-g-shell').innerHTML = log.slice(-2).map(([c, t, bad]) => `<div><i>#</i> ${esc(c)}</div>${t ? `<div class="${bad ? 'bad' : 'say'}">${esc(t)}</div>` : ''}`).join('') || '<div><i>#</i> <u></u></div>';
    $(el, '.slx-g-pool').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Chantier suivant</button>' : done ? '' : r.cmds.map(k => `<button type="button" class="chip slx-g-pc" data-c="${k}">${esc(LVC[k][0])}</button>`).join(''); };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; wait = false; load(); draw(); fb(el, true, 'Nouveau chantier.'); return; } const b = e.target.closest('[data-c]'); if (!b || wait || done) return; const [c, f] = LVC[b.dataset.c]; const before = JSON.stringify(s); let t = f(s); if (t === null) t = 'Ce disque n\'est pas encore préparé pour LVM : pvcreate d\'abord.'; const ok = JSON.stringify(s) !== before; log.push([c, t, !ok]); const r = R[ri];
    if (goal(s)) { if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Le chantier tient debout.</b> ${r.w}`); if (done) solve(); return; } draw();
    fb(el, ok, ok ? (s.lv > s.fs && s.fs ? 'Le volume a grandi, mais le système de fichiers garde son ancienne taille : l\'application ne voit rien.' : 'Un étage de plus. Et maintenant ?') : 'Refusé : il manque un étage en dessous, ou ce travail est déjà fait. Lis le message.'); });
  load(); draw(); fb(el, true, 'Construis de bas en haut. Une commande au mauvais moment est refusée, comme en vrai.');
};

// ===================================================================== 9. slplein : descendre dans les dossiers jusqu'à ce qui remplit le disque
// opts.rounds = [{ q, df: Go utilisés selon df, tree: { nom: Go | {…} }, a: 'chemin' | 'fantome', w }]
const poids = t => typeof t === 'number' ? t : Object.values(t).reduce((a, x) => a + poids(x), 0);
W.slplein = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, path = [], wait = false, done = false;
  el.innerHTML = '<div class="game slx-g"><div class="slx-g-q"></div><div class="slx-g-gauge"></div><div class="slx-g-du"></div><div class="slx-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const at = () => path.reduce((t, k) => t[k], R[ri].tree), full = k => '/' + path.concat(k || []).join('/');
  const draw = () => { const r = R[ri], T = at(), tot = poids(r.tree), E = Object.entries(T).map(([k, v]) => [k, poids(v), typeof v !== 'number']).sort((a, b) => b[1] - a[1]), mx = Math.max(...E.map(x => x[1])); $(el, '.slx-g-q').innerHTML = head(ri, R.length, r.q);
    $(el, '.slx-g-gauge').innerHTML = `<div><small>df : occupé sur le disque</small><b>${go1(r.df)} Go</b></div><div><small>du : total des fichiers visibles</small><b>${go1(tot)} Go</b></div>`;
    $(el, '.slx-g-du').innerHTML = `<div class="slx-g-dc"><i>#</i> du -xh --max-depth=1 ${esc(full())} | sort -hr</div>` + (path.length ? '<button type="button" data-up class="up">.. remonter</button>' : '') + E.map(([k, v, d]) => `<button type="button" data-n="${esc(k)}" data-d="${d ? 1 : 0}"><span class="v">${v < 0.1 ? Math.round(v * 1024) + ' Mo' : go1(v) + ' Go'}</span><span class="b"><i style="width:${Math.max(2, v / mx * 100).toFixed(0)}%"></i></span><span class="n">${esc(k)}${d || !k.includes('.') ? '/' : ''}</span></button>`).join('');
    $(el, '.slx-g-act').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Disque suivant</button>' : done ? '' : '<button type="button" class="btn ghost sm" data-gh>Les totaux ne collent pas : fichier supprimé, encore ouvert</button>'; };
  const win = () => { if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Coupable trouvé.</b> ${R[ri].w}`); if (done) solve(); };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; path = []; wait = false; draw(); fb(el, true, 'Compare d\'abord les deux totaux.'); return; } if (wait || done) return; const r = R[ri];
    if (e.target.closest('[data-up]')) { path.pop(); draw(); return; } if (e.target.closest('[data-gh]')) { if (r.a === 'fantome') win(); else fb(el, false, `df et du disent presque la même chose : ${go1(r.df)} et ${go1(poids(r.tree))} Go. Tout est visible, il suffit de descendre.`); return; }
    const b = e.target.closest('[data-n]'); if (!b) return; if (b.dataset.d === '1') { path.push(b.dataset.n); draw(); fb(el, true, 'Un étage plus bas. Le plus gros est toujours en haut de la liste.'); return; } if (full(b.dataset.n) === r.a) win(); else fb(el, false, r.a === 'fantome' ? 'Ce fichier est visible, et du le compte. Pourtant il manque encore des gigaoctets : compare les deux totaux.' : 'Pas ici : c\'est trop petit, ou normal à cet endroit. Cherche ce qui pèse vraiment.'); });
  draw(); fb(el, true, 'Clique un dossier pour descendre, un fichier pour le désigner.');
};

// ===================================================================== 10. slrot : régler la rotation d'un journal
// opts.rounds = [{ q, day: Mo par jour, keep: jours à garder, max: Go disponibles, w }]
W.slrot = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, n = 1, wk = true, gz = false, wait = false, done = false;
  el.innerHTML = '<div class="game slx-g"><div class="slx-g-q"></div><div class="slx-g-rot"><div class="slx-g-rc"><label><span>rotate <b></b></span><input type="range" min="1" max="60" step="1" aria-label="Nombre d\'archives gardées"></label><div class="slx-g-seg" role="group" aria-label="Fréquence"><button type="button" data-w="0">daily</button><button type="button" data-w="1">weekly</button></div><button type="button" class="slx-g-reg" data-z><i aria-hidden="true"></i><span><b>compress</b><small>environ dix fois plus petit</small></span></button></div><pre class="slx-g-rf"></pre></div><div class="slx-g-arch" role="img"></div><div class="slx-g-gauge"></div><div class="slx-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const calc = () => { const r = R[ri], u = r.day * (wk ? 7 : 1); return { days: n * (wk ? 7 : 1), go: (u + n * u * (gz ? 0.1 : 1)) / 1024, u }; };
  const draw = () => { const r = R[ri], c = calc(); $(el, '.slx-g-q').innerHTML = head(ri, R.length, r.q); $(el, 'input').value = n; $(el, 'label b').textContent = n; $$(el, '[data-w]').forEach(b => { const on = !!+b.dataset.w === wk; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); const z = $(el, '[data-z]'); z.classList.toggle('on', gz); z.setAttribute('aria-pressed', gz);
    $(el, '.slx-g-rf').textContent = `/var/log/materiel/*.log {\n    ${wk ? 'weekly' : 'daily'}\n    rotate ${n}\n${gz ? '    compress\n' : ''}    missingok\n    notifempty\n    copytruncate\n}`;
    const h = 64, k = c.go / Math.max(r.max, c.go); $(el, '.slx-g-arch').innerHTML = `<i class="cur" style="height:${h}px"></i>` + Array.from({ length: n }, () => `<i style="height:${gz ? 8 : h}px"></i>`).join(''); $(el, '.slx-g-arch').setAttribute('aria-label', `Journal en cours et ${n} archives`); void k;
    const a = c.days >= r.keep, b = c.go <= r.max; $(el, '.slx-g-gauge').innerHTML = `<div class="${a ? 'y' : 'n'}"><small>Jours gardés (il en faut ${r.keep})</small><b>${c.days}</b></div><div class="${b ? 'y' : 'n'}"><small>Place au maximum (${go1(r.max)} Go permis)</small><b>${go1(Math.round(c.go * 10) / 10)} Go</b></div>`;
    $(el, '.slx-g-act').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Journal suivant</button>' : done ? '' : '<button type="button" class="btn sm" data-ok>Installer cette règle</button>'; };
  el.addEventListener('input', e => { if (wait || done) { draw(); return; } n = +e.target.value; draw(); });
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; n = 1; wk = true; gz = false; wait = false; draw(); fb(el, true, 'Nouveau journal, nouvelles contraintes.'); return; } if (wait || done) return; const w = e.target.closest('[data-w]'); if (w) { wk = !!+w.dataset.w; draw(); return; } if (e.target.closest('[data-z]')) { gz = !gz; draw(); return; }
    if (!e.target.closest('[data-ok]')) return; const r = R[ri], c = calc(); if (c.days < r.keep) { fb(el, false, `Avec cette règle, on ne remonte qu'à ${c.days} jours. Il en faut ${r.keep}.`); return; } if (c.go > r.max) { fb(el, false, 'Trop gros : le disque se remplira quand même, juste plus tard. Que peux-tu gagner sans perdre de jours ?'); return; } if (r.over && c.days > r.over) { fb(el, false, `Tu gardes ${c.days} jours : c'est plus que la limite de ${r.over} jours fixée pour ce journal, qui contient des adresses de personnes.`); return; }
    if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Règle installée.</b> ${r.w}`); if (done) solve(); });
  draw(); fb(el, true, 'Règle les trois boutons, puis installe.');
};
})(typeof window !== 'undefined' ? window : globalThis);
