/* Uptime — cours CCIE SD-WAN, politiques : mini-jeux propres (sens d'une control policy, étages d'un routeur, replis de SLA, pare-feu à états,
   fenêtre de mesure, première séquence qui tranche), lecture de sorties réelles et terminal guidé.
   Les verdicts viennent du vrai simulateur ou d'un index, jamais d'un libellé. */
(function (G) {
  'use strict';
  const W = G.GAMES,
    K = G.GAMEKIT,
    NS = G.CPOL,
    E = G.ENGINE,
    LABS = G.LABS; // références gardées : le chargeur efface ENGINE et LABS ensuite
  const { rounds, fb, esc } = K;
  const $ = (r, s) => r.querySelector(s);

  // Réseau prêt à l'emploi : départ d'une mission, solution rejouée ou non, commandes en plus
  function world(o) {
    const lab = LABS.find(l => l.id === 'ccisdwpol-' + o.lab),
      L = E.createLab(lab),
      old = Object.keys(L.R);
    L.mute = true;
    for (const n of o.r || []) if (!L.R[n]) L.R[n] = { out: [] };
    const play = m => {
      for (const n of Object.keys(m)) {
        const S = E.session(L, n);
        S.mode = 'priv';
        for (const l of String(m[n]).split('\n')) E.exec(S, l);
      }
    };
    if (o.solved) {
      if (lab.solve) lab.solve(L, E.api);
      else {
        const s = {};
        for (const n of lab.solOrder || Object.keys(lab.solution)) s[n] = lab.solution[n];
        play(s);
      }
    }
    if (o.run) play(o.run);
    const t = Date.now() - 1254000;
    for (const k of Object.keys(L.st.t)) L.st.t[k] = t - (NS.hash(k) % 90000);
    for (const n of [...old, ...(o.r || [])]) L.R[n].out.length = 0;
    L.st.ev = [];
    L.mute = false;
    return L;
  }

  // ---------------------------------------------------------------- spterm : terminal guidé
  // opts : { lab, solved?, run?, r: ['STADE-E1', …], try: ['commande', …], goals: [{ t, c(L, api, log) }], end }
  W.spterm = (el, o = {}, solve = () => {}) => {
    const L = world(o),
      names = o.r,
      S = {},
      buf = {},
      log = [],
      done = o.goals.map(() => false);
    let cur = names[0],
      won = false,
      hist = [],
      hp = -1;
    for (const n of names) {
      S[n] = E.session(L, n);
      S[n].mode = 'priv';
      buf[n] = [];
    }
    el.innerHTML = `<div class="game sp-g sp-term"><div class="sp-goals"><h5>À faire</h5><ol>${o.goals.map(g => `<li>${g.t}</li>`).join('')}</ol>${o.try ? `<h5>Commandes utiles</h5><div class="sp-try">${o.try.map((c, i) => `<button type="button" data-c="${i}">${esc(c)}</button>`).join('')}</div>` : ''}</div><div class="sp-tt">${names.length > 1 ? `<div class="sp-tn" role="tablist">${names.map(n => `<button type="button" role="tab" data-t="${n}">${n}</button>`).join('')}</div>` : ''}<div class="sp-scr" role="log" tabindex="0" aria-label="Sortie du terminal"></div><label class="sp-inp"><span></span><input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Commande"></label></div><div class="gfb" aria-live="polite"></div></div>`;
    const scr = $(el, '.sp-scr'),
      inp = $(el, 'input');
    const draw = () => {
      scr.innerHTML = buf[cur].map(([c, t]) => `<div class="${c || ''}">${esc(t) || '&nbsp;'}</div>`).join('');
      scr.scrollTop = scr.scrollHeight;
      $(el, '.sp-inp span').textContent = E.prompt(S[cur]);
      el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === cur));
    };
    const put = (n, t) => {
      for (const l of String(t).split('\n')) buf[n].push([E.classify(l), l]);
      if (buf[n].length > 500) buf[n].splice(0, buf[n].length - 500);
    };
    const check = () => {
      o.goals.forEach((g, i) => {
        if (!done[i]) {
          try {
            done[i] = !!g.c(L, E.api, log);
          } catch (e) {
            done[i] = false;
          }
        }
      });
      el.querySelectorAll('.sp-goals li').forEach((li, i) => li.classList.toggle('done', done[i]));
      if (done.every(Boolean) && !won) {
        won = true;
        fb(el, true, '<b>Bien joué.</b> ' + (o.end || ''));
        solve();
      }
    };
    const run = l => {
      buf[cur].push(['sp-c', E.prompt(S[cur]) + l]);
      const r = E.exec(S[cur], l) || {};
      if (r.out) put(cur, r.out);
      log.push({ r: cur, cmd: l.trim(), out: r.out || '' });
      for (const n of names) {
        const x = L.R[n].out.splice(0);
        if (x.length) put(n, x.join('\n'));
      }
      draw();
      check();
    };
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const v = inp.value;
        inp.value = '';
        if (v.trim()) {
          hist.push(v);
          hp = -1;
        }
        run(v);
      } else if (e.key === 'Tab' && inp.value) {
        e.preventDefault();
        const c = E.complete(S[cur], inp.value);
        if (c) inp.value = c;
      } else if (e.key === '?') {
        e.preventDefault();
        buf[cur].push(['sp-c', E.prompt(S[cur]) + inp.value + '?']);
        put(cur, E.help(S[cur], inp.value));
        draw();
      } else if (e.key === 'ArrowUp' && hist.length) {
        e.preventDefault();
        hp = hp < 0 ? hist.length - 1 : Math.max(0, hp - 1);
        inp.value = hist[hp];
      } else if (e.key !== 'Shift') e.stopPropagation();
    });
    el.addEventListener('click', e => {
      const t = e.target.closest('[data-t]'),
        c = e.target.closest('[data-c]');
      if (t) {
        cur = t.dataset.t;
        draw();
        inp.focus({ preventScroll: true });
      } else if (c) {
        inp.value = o.try[+c.dataset.c];
        inp.focus({ preventScroll: true });
      }
    });
    draw();
    check();
    fb(el, true, o.intro || "Tape les commandes, ou clique une suggestion puis Entrée. « ? » affiche l'aide.");
  };
  NS.saw = (cmd, re, r) => (L, A, log) => log.some(x => cmd.test(x.cmd) && (!r || x.r === r) && (!re || re.test(x.out)));

  // ---------------------------------------------------------------- spread : trouver l'information dans une vraie sortie
  // opts : { lab, solved?, run?, r: ['X'], cmd, from?, rounds: [{ q, re, w }] }
  W.spread = (el, o = {}, solve = () => {}) => {
    const L = world(o);
    let t = NS.show(L, o.r[0], o.cmd).split('\n');
    if (o.from) {
      const i = t.findIndex(l => o.from.test(l));
      if (i > 0) t = t.slice(i);
    }
    while (t.length && !t[t.length - 1].trim()) t.pop();
    const pr = `${o.r[0]}# ${o.cmd}`;
    rounds(
      el,
      o.rounds,
      (b, r, done) => {
        b.innerHTML = `<p class="pickq">${r.q}</p><div class="sp-g sp-out"><div class="sp-c">${esc(pr)}</div>${t.map((l, i) => (!l.trim() ? '<div>&nbsp;</div>' : /^-+$/.test(l) || (/^[A-Z() -]+$/.test(l.trim()) && !/\d/.test(l)) ? `<div>${esc(l)}</div>` : `<button type="button" data-i="${i}">${esc(l)}</button>`)).join('')}</div>`;
        b.addEventListener('click', e => {
          const x = e.target.closest('[data-i]');
          if (!x || b.dataset.lock) return;
          b.dataset.lock = 1;
          const good = r.re.test(t[+x.dataset.i]);
          b.querySelectorAll('[data-i]').forEach(z => {
            z.disabled = true;
            if (r.re.test(t[+z.dataset.i])) z.classList.add('right');
          });
          if (!good) x.classList.add('wrong');
          done(good, r.w);
        });
      },
      solve,
      o.intro || 'Clique la ligne qui répond à la question. Fais défiler vers la droite pour voir toutes les colonnes.',
    );
  };

  // ---------------------------------------------------------------- briques communes : objectifs cochés, curseurs, cases
  const ticks = (list, got) => list.map((t, i) => `<li class="${got[i] ? 'done' : ''}">${t}</li>`).join('');
  const range = (k, label, min, max, step, v) =>
    `<label>${label} : <b data-o="${k}"></b><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
  const check = (k, label, on) => `<label class="ck"><input type="checkbox" data-k="${k}"${on ? ' checked' : ''}>${label}</label>`;
  const bind = (el, V, draw) => {
    const f = e => {
      const k = e.target.dataset && e.target.dataset.k;
      if (!k) return;
      V[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value;
      draw();
    };
    el.addEventListener('input', f);
    el.addEventListener('change', f);
  };
  const shell = (cls, inner) => `<div class="game sp-g sp-sla ${cls}">${inner}<ul class="sp-tg"></ul><div class="gfb" aria-live="polite"></div></div>`;
  // Suit une liste de situations à découvrir ; appelle solve() quand toutes ont été vues
  function quest(el, goals, solve) {
    const got = goals.map(() => false);
    let won = false;
    return (seen, ok, msg) => {
      seen.forEach((s, i) => s && (got[i] = true));
      $(el, '.sp-tg').innerHTML = ticks(goals, got);
      const all = got.every(Boolean);
      fb(el, ok, msg + (all ? ' <b>Toutes les situations sont trouvées.</b>' : ''));
      if (all && !won) {
        won = true;
        solve();
      }
    };
  }

  // ---------------------------------------------------------------- briques des jeux de politique : le vrai simulateur, sur une copie du réseau
  const fresh = o => {
    const lab = LABS.find(l => l.id === 'ccisdwpol-' + o.lab),
      snap = E.snapshot(world(o));
    return (ctl, more) => {
      const L = E.restore(lab, snap);
      L.mute = true;
      for (const k of NS.CTLS) {
        const c = L.st.ctl[k].cfg;
        delete c.policy;
        delete c['apply-policy'];
        if (ctl) NS.parse(NS.CTLG, ctl, c);
      }
      if (more) more(L);
      NS.compute(L);
      return L;
    };
  };
  const pick = (k, label, list, v) => `<label>${label}<select data-k="${k}">${list.map(([a, t]) => `<option value="${a}"${a === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const colorsOf = p => {
    const g = p.legs.find(l => l.tun);
    return g ? [...new Set(g.tun.map(b => b.a.color))].sort() : [];
  };

  // ---------------------------------------------------------------- spdir : in, out et action par défaut, vus par ceux qui reçoivent
  W.spdir = (el, o = {}, solve = () => {}) => {
    const V = { m: 'SPOKES', to: 'SIEGE', dir: 'in', def: 'accept' },
      S = [
        ['SIEGE-E1', 'Siège', 1],
        ['STADE-E1', 'Stade', 2],
        ['BOUT-E1', 'Boutique', 3],
        ['BOUT-LI', 'Lille', 5],
      ],
      mk = fresh({ lab: 1 }),
      LI = [
        ['SPOKES', 'SPOKES (200-499)'],
        ['SIEGE', 'SIEGE (100)'],
      ];
    el.innerHTML = shell(
      'sp-dirg',
      `<div class="sp-sc2">${pick('m', 'Refuser les routes de la VPN 20 nées dans', LI, V.m)}${pick('to', 'Appliquer à la site-list', LI, V.to)}${pick('dir', 'Sens, vu du vSmart', [['in', 'in'], ['out', 'out']], V.dir)}${pick('def', 'default-action', [['accept', 'accept'], ['reject', 'reject']], V.def)}</div><div class="sp-mxw"><table class="sp-mxg"><caption>VPN 20 : qui possède la route de qui ?</caption><thead><tr><th scope="col">Table de</th>${S.map(s => `<th scope="col">10.${s[2]}.20.0/24<small>${s[1]}</small></th>`).join('')}<th scope="col">Tunnels</th></tr></thead><tbody></tbody></table></div>`,
    );
    const report = quest(
      el,
      ["Les sites distants s'ignorent, le siège voit tout", 'Le siège a perdu les caisses des sites distants', 'La politique est appliquée, et personne ne voit de différence', "Des sites n'ont plus aucun tunnel"],
      solve,
    );
    const draw = () => {
      const L = mk(
          `policy\n lists\n  site-list SPOKES\n   site-id 200-499\n  site-list SIEGE\n   site-id 100\n  vpn-list CAISSES\n   vpn 20\n control-policy P\n  sequence 10\n   match route\n    site-list ${V.m}\n    vpn-list CAISSES\n   action reject\n  default-action ${V.def}\napply-policy\n site-list ${V.to}\n  control-policy P ${V.dir}`,
        ),
        has = (a, b) => L.c.rib[a[0]][20].some(r => NS.pstr(r) === `10.${b[2]}.20.0/24`),
        up = n => L.c.bfd[n].filter(b => b.up).length,
        M = S.map(a => S.map(b => has(a, b)));
      $(el, 'tbody').innerHTML = S.map(
        (a, i) =>
          `<tr><th scope="row">${a[1]}</th>${S.map((b, j) => `<td class="${i === j ? 'me' : M[i][j] ? 'ok' : 'ko'}">${i === j ? 'chez lui' : M[i][j] ? 'oui' : 'non'}</td>`).join('')}<td class="${up(a[0]) ? '' : 'ko'}">${up(a[0])}</td></tr>`,
      ).join('');
      const far = [1, 2, 3],
        iso = far.every(i => far.every(j => i === j || !M[i][j])),
        hub = far.every(j => M[0][j]),
        base = far.every(i => M[i][0]),
        all = M.every(r => r.every(Boolean)),
        dark = S.some(s => !up(s[0]));
      report(
        [iso && hub && base && !dark, !hub && !dark, all && !dark, dark],
        iso && hub && base && !dark,
        dark
          ? 'Avec <code>default-action reject</code>, les <b>TLOC</b> tombent aussi : la séquence 10 ne parlait que des routes. Sans TLOC, pas de tunnel, et la VPN 10 meurt avec le reste.'
          : all
            ? "La combinaison ne rencontre aucune route : ce que tu refuses ne passe jamais par ce site, dans ce sens. Une politique peut être appliquée, sans faute, et <b>inutile</b>."
            : iso && hub && base
              ? 'En <b>out</b>, le vSmart garde toutes les routes et ne les tait qu\'aux sites distants. Le siège, hors de la liste, reçoit tout.'
              : !hub
                ? "En <b>in</b>, la route meurt en entrant dans le vSmart : <b>personne</b> ne la recevra, siège compris."
                : 'Les sites distants ont perdu les caisses du siège, et gardent celles des autres. Presque le contraire de la demande.',
      );
    };
    bind(el, V, draw);
    draw();
  };

  // ---------------------------------------------------------------- sporder : un paquet de voix face aux quatre étages du routeur
  W.sporder = (el, o = {}, solve = () => {}) => {
    const V = { acl: 'none', aar: true, dp: 'none' },
      mk = fresh({ lab: 1 });
    el.innerHTML = shell(
      'sp-ordg',
      `<div class="sp-sc2">${pick('acl', 'ACL du LAN, en entrée', [['none', 'aucune'], ['mark', 'UDP : set dscp 0'], ['pass', 'DSCP 46 : accept, puis UDP : set dscp 0']], V.acl)}${check('aar', 'App-route policy : DSCP 46, preferred-color mpls', true)}${pick('dp', 'Data policy, from-service', [['none', 'aucune'], ['net', 'UDP : local-tloc-list biz-internet'], ['drop', 'UDP : drop']], V.dp)}</div><ol class="sp-pipe"></ol>`,
    );
    const report = quest(
      el,
      ['La voix sort par le MPLS, grâce à la règle applicative', "La règle applicative existe, mais ne reconnaît plus la voix", "La règle applicative choisit, et n'a pas le dernier mot", 'Le paquet meurt après avoir été accepté par une ACL'],
      solve,
    );
    const draw = () => {
      const mark = '  sequence 20\n   match\n    protocol 17\n   action accept\n    set\n     dscp 0\n',
        L = mk(
          `policy\n lists\n  site-list B\n   site-id 300\n  vpn-list V10\n   vpn 10\n sla-class VOIX\n  loss 1\n  latency 150\n${V.dp === 'none' ? '' : ` data-policy D\n  vpn-list V10\n   sequence 10\n    match\n     protocol 17\n${V.dp === 'drop' ? '    action drop\n' : '    action accept\n     set\n      local-tloc-list\n       color biz-internet\n       encap ipsec\n'}   default-action accept\n`}${V.aar ? ' app-route-policy A\n  vpn-list V10\n   sequence 10\n    match\n     dscp 46\n    action\n     sla-class VOIX preferred-color mpls\n' : ''}${V.aar || V.dp !== 'none' ? `apply-policy\n site-list B\n${V.dp === 'none' ? '' : '  data-policy D from-service\n'}${V.aar ? '  app-route-policy A' : ''}` : ''}`,
          M => {
            if (V.acl !== 'none')
              NS.parse(
                NS.EDGE,
                `policy\n access-list LAN\n${V.acl === 'pass' ? '  sequence 10\n   match\n    dscp 46\n   action accept\n' : ''}${mark}  default-action accept\nsdwan\n interface GigabitEthernet3\n  access-list LAN in`,
                M.st.edges['BOUT-E1'].cfg,
              );
          },
        ),
        p = NS.path(L, 'BOUT-E1', 10, '10.1.10.20', { src: '10.3.10.21', app: 'rtp-audio', dscp: 46 }),
        st = k => p.steps.find(s => s.k === k && s.at === 'BOUT-E1'),
        c = colorsOf(p),
        dscp = V.acl === 'mark' ? 0 : 46,
        a = st('acl-in'),
        r = st('aar'),
        d = st('data');
      const box = (n, t, k) => `<li class="${k}"><b>${n}</b><span>${t}</span></li>`;
      $(el, '.sp-pipe').innerHTML =
        box('ACL du LAN', a ? `séquence ${a.seq}<br>DSCP ${dscp}` : 'rien à dire<br>DSCP 46', V.acl === 'mark' ? 'wa' : 'ok') +
        box('App-route policy', r ? `séquence ${r.seq}<br>propose mpls` : V.aar ? 'aucune séquence<br>ne correspond' : 'aucune', r ? 'ok' : 'nu') +
        box('Data policy', d ? (d.act === 'drop' ? `séquence ${d.seq}<br>jette` : `séquence ${d.seq}<br>impose biz-internet`) : 'aucune', d ? (d.act === 'drop' ? 'ko' : 'wa') : 'nu') +
        box('Routage et sortie', p.ok ? c.join('<br>') : "n'arrive jamais ici", p.ok ? 'ok' : 'ko');
      const mpls = p.ok && c.join() === 'mpls';
      report(
        [mpls && !!r, V.aar && !r && p.ok, !!r && !!d && p.ok && c.join() === 'biz-internet', !p.ok && !!a],
        mpls,
        !p.ok
          ? 'Un <b>drop</b> est définitif, quel que soit ce qui précède. Accepté par un étage veut seulement dire : transmis au suivant.'
          : V.aar && !r
            ? "L'ACL passe <b>avant</b> la règle applicative. Le téléphone a bien marqué 46, mais la règle lit 0."
            : r && d
              ? 'La data policy passe <b>après</b> la règle applicative, et la voix est aussi de l\'UDP. Sa couleur l\'emporte, ici Internet respecte la SLA.'
              : mpls
                ? "Chaque étage laisse travailler le suivant : c'est la bonne lecture d'une politique complète."
                : 'Sans règle applicative ni data policy, la table de routage partage entre les deux liens.',
      );
    };
    bind(el, V, draw);
    draw();
  };

  // ---------------------------------------------------------------- spsla : que devient le flux quand aucun tunnel ne convient ?
  W.spsla = (el, o = {}, solve = () => {}) => {
    const V = { m: 0, i: 0, mode: 'none' },
      mk = fresh({ lab: 1 });
    el.innerHTML = shell(
      'sp-slag',
      `<div class="sp-sc2">${range('m', 'Pertes sur le MPLS (%)', 0, 8, 1, 0)}${range('i', 'Pertes sur Internet (%)', 0, 8, 1, 0)}${pick('mode', 'Après « sla-class VOIX »', [['none', 'rien'], ['strict', 'strict'], ['best', 'fallback-to-best-path'], ['back', 'backup-sla-preferred-color biz-internet']], 'none')}</div><div class="sp-lk"></div>`,
    );
    const report = quest(
      el,
      ['La couleur préférée est conforme : elle gagne', 'La préférée échoue, un autre tunnel est conforme', 'Rien de conforme : le flux est jeté', 'Rien de conforme : les deux tunnels se partagent le flux', 'Rien de conforme : le moins mauvais porte tout'],
      solve,
    );
    const draw = () => {
      for (const k of ['m', 'i']) $(el, `[data-o="${k}"]`).textContent = V[k];
      const L = mk(
          `policy\n lists\n  site-list B\n   site-id 300\n  vpn-list V10\n   vpn 10\n sla-class VOIX\n  loss 1\n app-route-policy A\n  vpn-list V10\n   sequence 10\n    match\n     dscp 46\n    action\n     sla-class VOIX${V.mode === 'strict' ? ' strict' : V.mode === 'best' ? ' fallback-to-best-path' : ''} preferred-color mpls\n${V.mode === 'back' ? '     backup-sla-preferred-color biz-internet\n' : ''}apply-policy\n site-list B\n  app-route-policy A`,
          M => {
            const l = M.st.edges['BOUT-E1'].links;
            l.GigabitEthernet1.perf.loss = V.i;
            l.GigabitEthernet2.perf.loss = V.m;
          },
        ),
        p = NS.path(L, 'BOUT-E1', 10, '10.1.10.20', { src: '10.3.10.21', app: 'rtp-audio', dscp: 46 }),
        c = colorsOf(p),
        none = V.m > 1 && V.i > 1;
      $(el, '.sp-lk').innerHTML = [
        ['mpls', V.m],
        ['biz-internet', V.i],
      ]
        .map(([n, l]) => `<div class="${c.includes(n) ? 'on' : ''}"><b>${n}</b><span class="${l > 1 ? 'ko' : 'ok'}">${l > 1 ? 'hors SLA' : 'conforme'}, ${l} % de pertes</span><em>${c.includes(n) ? (c.length > 1 ? 'une partie des flux' : 'porte la voix') : 'au repos'}</em></div>`)
        .join('');
      report(
        [V.m <= 1, V.m > 1 && V.i <= 1, none && !p.ok, none && c.length === 2, none && V.mode === 'best' && c.length === 1],
        p.ok && !(none && c.length === 2),
        !p.ok
          ? '<code>strict</code> préfère le silence à la mauvaise qualité. Pour de la voix, c\'est couper l\'appel.'
          : V.m <= 1
            ? 'La SLA filtre, puis la préférence départage. Les options de repli ne servent pas encore.'
            : !none
              ? 'La préférence ne sauve pas un tunnel hors SLA : le flux part sur le tunnel conforme.'
              : V.mode === 'none'
                ? "Sans option, la SLA est comme oubliée : tous les tunnels de la table se partagent les flux, et la couleur préférée ne compte plus."
                : V.mode === 'best'
                  ? c.length === 1
                    ? 'Le routeur garde le tunnel aux mesures les moins mauvaises, et changera avec elles.'
                    : 'Deux tunnels aussi mauvais l\'un que l\'autre : change une des deux valeurs.'
                  : 'La couleur de secours est nommée d\'avance : prévisible, mais elle ne regarde plus les mesures.',
      );
    };
    bind(el, V, draw);
    draw();
  };

  // ---------------------------------------------------------------- spfw : un pare-feu à états et ses deux sens
  W.spfw = (el, o = {}, solve = () => {}) => {
    const V = { a: false, b: false, d: false },
      mk = fresh({ lab: 5, solved: true });
    el.innerHTML = shell(
      'sp-fwg',
      `<div class="sp-sc2">${check('a', 'INSPECTION vers la boutique, out')}${check('b', "INSPECTION vers l'entrepôt, out")}${check('d', "Entrepôt : data policy qui impose la TLOC de la boutique")}</div><svg viewBox="0 0 640 230" role="img" aria-label="Trajet aller et retour entre la boutique et l'entrepôt"></svg>`,
    );
    const report = quest(el, ['La session marche, sans aucune inspection', "L'aller est inspecté, le retour ne l'est pas", 'La session marche, inspectée dans les deux sens', 'Les deux politiques de contrôle sont en place, et la session meurt'], solve);
    const draw = () => {
      const ap = [V.a && 'BO', V.b && 'EN'].filter(Boolean),
        L = mk(
          `policy\n lists\n  site-list BO\n   site-id 300\n  site-list EN\n   site-id 400\n  site-list LOIN\n   site-id 200-499\n  vpn-list C\n   vpn 20\n  tloc-list TB\n   tloc 10.255.0.31 color mpls encap ipsec\n   tloc 10.255.0.31 color biz-internet encap ipsec\n control-policy I\n  sequence 10\n   match route\n    vpn-list C\n    site-list LOIN\n   action accept\n    set\n     service FW vpn 20\n  default-action accept\n data-policy D\n  vpn-list C\n   sequence 10\n    action accept\n     set\n      vpn 20\n      tloc-list TB\n   default-action accept\n${ap.length || V.d ? 'apply-policy\n' : ''}${V.a ? ' site-list BO\n  control-policy I out\n' : ''}${V.b || V.d ? ` site-list EN\n${V.b ? '  control-policy I out\n' : ''}${V.d ? '  data-policy D from-service\n' : ''}` : ''}`,
        ),
        r = NS.both(L, 'BOUT-E1', 'ENTREPOT-E1', 20, '10.3.20.10', '10.6.20.10', { app: 'ssl' }),
        f = r.x.svcs.length > 0,
        g = r.y.svcs.length > 0,
        k = r.ok ? 'ok' : 'ko';
      const line = (insp, up, t) =>
        insp
          ? `<path class="pt ${k}" d="M${up ? 150 : 490} ${up ? 150 : 172} Q320 ${up ? 40 : 78} ${up ? 490 : 150} ${up ? 150 : 172}"/>`
          : `<path class="pt ${k}" d="M${up ? 150 : 490} ${up ? 158 : 180} L${up ? 490 : 150} ${up ? 158 : 180}"/>`;
      $(el, 'svg').innerHTML =
        line(f, true) +
        line(g, false) +
        [
          [320, 44, 'fw-caisses', f && g ? 'voit les deux sens' : f || g ? 'voit un seul sens' : 'ne voit rien'],
          [82, 166, 'Boutique', '10.3.20.10'],
          [558, 166, 'Entrepôt', '10.6.20.10'],
        ]
          .map(([x, y, t, s]) => `<rect x="${x - 68}" y="${y - 28}" width="136" height="56" rx="11"/><text x="${x}" y="${y - 2}">${t}</text><text x="${x}" y="${y + 17}" class="s">${s}</text>`)
          .join('') +
        `<text x="320" y="218" class="${k}">${r.ok ? 'session établie' : 'réponse jetée : session inconnue'}</text>`;
      report(
        [r.ok && !f && !g, !r.ok && f && !g, r.ok && f && g, V.a && V.b && !r.ok],
        r.ok,
        r.ok
          ? f
            ? 'Chaque site distant reçoit une route dont le prochain saut est le <b>service</b>. Les deux sens passent, le pare-feu reconnaît la session.'
            : 'Tout marche, et la demande de sécurité n\'est pas remplie. Un ping qui passe ne prouve pas une inspection.'
          : V.a && V.b
            ? "La table de l'entrepôt désigne bien le pare-feu, mais sa data policy impose une TLOC et ne lit pas la table."
            : "Une politique appliquée en <b>out</b> ne change que la table de <b>celui qui la reçoit</b> : un sens par site.",
      );
    };
    bind(el, V, draw);
    draw();
  };

  // ---------------------------------------------------------------- spwin : la fenêtre de mesure du routage applicatif
  W.spwin = (el, o = {}, solve = () => {}) => {
    const V = { poll: 600, mult: 6 };
    el.innerHTML = shell(
      'sp-wing',
      `<div class="sp-sc2">${range('poll', 'poll-interval (secondes)', 30, 600, 30, 600)}${range('mult', 'multiplier (tranches)', 1, 6, 1, 6)}</div><div class="sp-num"><div><b data-o="s"></b><span>de mémoire dans la moyenne</span></div><div><b data-o="n"></b><span>sondes, à un hello par seconde</span></div><div><b data-o="p"></b><span>de pertes affichées pour une sonde perdue</span></div></div><div class="sp-tr"></div>`,
    );
    const report = quest(el, ["Les valeurs d'usine : une heure de mémoire", 'Cinq minutes au plus, mais moins de 300 sondes', 'Cinq minutes au plus, et au moins 300 sondes'], solve);
    const draw = () => {
      const s = V.poll * V.mult,
        t = s >= 3600 ? '1 h' : s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ' ' + (s % 60) + ' s' : ''}` : s + ' s';
      $(el, '[data-o="poll"]').textContent = V.poll;
      $(el, '[data-o="mult"]').textContent = V.mult;
      $(el, '[data-o="s"]').textContent = t;
      $(el, '[data-o="n"]').textContent = s;
      $(el, '[data-o="p"]').textContent = (100 / s).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' %';
      $(el, '.sp-tr').innerHTML = Array.from({ length: V.mult }, (_, i) => `<span style="flex:${V.poll}">${V.poll} s</span>`).join('');
      report(
        [s === 3600, s <= 300 && s < 300, s === 300],
        s === 300,
        s > 300
          ? 'Une dégradation franche se noie dans les tranches saines, et le retour à la normale met autant de temps à être cru.'
          : s < 300
            ? `Rapide, mais nerveux : une seule sonde perdue pèse ${(100 / s).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %. Une SLA à 1 % bascule sur un hoquet.`
            : 'Cinq minutes, 300 sondes : une perte isolée pèse 0,33 %, sous le seuil de 1 %.',
      );
    };
    bind(el, V, draw);
    draw();
  };

  // ---------------------------------------------------------------- spfirst : quelle ligne tranche ?
  // manches : { p: paquet ou route (HTML), s: ['critères → action', …], a: index de la ligne qui décide, w }
  W.spfirst = (el, o = {}, solve = () => {}) =>
    rounds(
      el,
      o.rounds,
      (b, r, done) => {
        b.innerHTML = `<p class="pickq">${r.p}</p><div class="sp-g sp-first">${r.s.map((t, i) => `<button type="button" data-i="${i}">${t}</button>`).join('')}</div>`;
        b.addEventListener('click', e => {
          const x = e.target.closest('[data-i]');
          if (!x || b.dataset.lock) return;
          b.dataset.lock = 1;
          b.querySelectorAll('[data-i]').forEach((z, i) => {
            z.disabled = true;
            if (i === r.a) z.classList.add('right');
          });
          if (+x.dataset.i !== r.a) x.classList.add('wrong');
          done(+x.dataset.i === r.a, r.w);
        });
      },
      solve,
      o.intro || 'Les lignes se lisent de haut en bas. Clique celle qui décide.',
    );
})(typeof window !== 'undefined' ? window : globalThis);
