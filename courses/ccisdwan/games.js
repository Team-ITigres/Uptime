/* Uptime — cours CCIE SD-WAN : mini-jeux propres (connexions de contrôle, TLOC extension, arbitrage OMP, boucle BGP, agrégat, clés et survie),
   lecture de sorties réelles et terminal guidé branchés sur le vrai simulateur.
   Les verdicts viennent d'une règle ou de l'état simulé, et comparent des index, jamais des libellés. */
(function (G) {
  'use strict';
  const W = G.GAMES,
    K = G.GAMEKIT,
    NS = G.CCSW,
    E = G.ENGINE,
    LABS = G.LABS; // références gardées : le chargeur efface ENGINE et LABS ensuite
  const { rounds, fb, esc } = K;
  const $ = (r, s) => r.querySelector(s);

  // Réseau prêt à l'emploi : départ d'une mission, solution rejouée ou non, commandes en plus
  function world(o) {
    const lab = LABS.find(l => l.id === 'ccisdwan-' + o.lab),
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

  // ---------------------------------------------------------------- cwterm : terminal guidé
  // opts : { lab, solved?, run?, r: ['STADE-E1', …], try: ['commande', …], goals: [{ t, c(L, api, log) }], end }
  W.cwterm = (el, o = {}, solve = () => {}) => {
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
    el.innerHTML = `<div class="game cw-g cw-term"><div class="cw-goals"><h5>À faire</h5><ol>${o.goals.map(g => `<li>${g.t}</li>`).join('')}</ol>${o.try ? `<h5>Commandes utiles</h5><div class="cw-try">${o.try.map((c, i) => `<button type="button" data-c="${i}">${esc(c)}</button>`).join('')}</div>` : ''}</div><div class="cw-tt">${names.length > 1 ? `<div class="cw-tn" role="tablist">${names.map(n => `<button type="button" role="tab" data-t="${n}">${n}</button>`).join('')}</div>` : ''}<div class="cw-scr" role="log" tabindex="0" aria-label="Sortie du terminal"></div><label class="cw-inp"><span></span><input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Commande"></label></div><div class="gfb" aria-live="polite"></div></div>`;
    const scr = $(el, '.cw-scr'),
      inp = $(el, 'input');
    const draw = () => {
      scr.innerHTML = buf[cur].map(([c, t]) => `<div class="${c || ''}">${esc(t) || '&nbsp;'}</div>`).join('');
      scr.scrollTop = scr.scrollHeight;
      $(el, '.cw-inp span').textContent = E.prompt(S[cur]);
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
      el.querySelectorAll('.cw-goals li').forEach((li, i) => li.classList.toggle('done', done[i]));
      if (done.every(Boolean) && !won) {
        won = true;
        fb(el, true, '<b>Bien joué.</b> ' + (o.end || ''));
        solve();
      }
    };
    const run = l => {
      buf[cur].push(['cw-c', E.prompt(S[cur]) + l]);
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
        buf[cur].push(['cw-c', E.prompt(S[cur]) + inp.value + '?']);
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

  // ---------------------------------------------------------------- cwread : trouver l'information dans une vraie sortie
  // opts : { lab, solved?, run?, r: ['X'], cmd, from?, rounds: [{ q, re, w }] }
  W.cwread = (el, o = {}, solve = () => {}) => {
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
        b.innerHTML = `<p class="pickq">${r.q}</p><div class="cw-g cw-out"><div class="cw-c">${esc(pr)}</div>${t.map((l, i) => (!l.trim() ? '<div>&nbsp;</div>' : /^-+$/.test(l) || (/^[A-Z() -]+$/.test(l.trim()) && !/\d/.test(l)) ? `<div>${esc(l)}</div>` : `<button type="button" data-i="${i}">${esc(l)}</button>`)).join('')}</div>`;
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
  const shell = (cls, inner) => `<div class="game cw-g cw-sla ${cls}">${inner}<ul class="cw-tg"></ul><div class="gfb" aria-live="polite"></div></div>`;
  // Suit une liste de situations à découvrir ; appelle solve() quand toutes ont été vues
  function quest(el, goals, solve) {
    const got = goals.map(() => false);
    let won = false;
    return (seen, ok, msg) => {
      seen.forEach((s, i) => s && (got[i] = true));
      $(el, '.cw-tg').innerHTML = ticks(goals, got);
      const all = got.every(Boolean);
      fb(el, ok, msg + (all ? ' <b>Toutes les situations sont trouvées.</b>' : ''));
      if (all && !won) {
        won = true;
        solve();
      }
    };
  }

  // ---------------------------------------------------------------- cwconn : combien de connexions de contrôle, et par où ?
  W.cwconn = (el, o = {}, solve = () => {}) => {
    const V = { n: 2, max: 2, lrc: false, vm0: false, down: false };
    el.innerHTML = shell(
      'cw-conn',
      `<div class="cw-sc2">${range('n', "vSmarts dans l'overlay", 1, 4, 1, 2)}${range('max', 'max-control-connections sur la 5G', 0, 3, 1, 2)}${check('lrc', '5G en last-resort-circuit')}${check('vm0', '5G : vmanage-connection-preference 0')}${check('down', 'Internet en panne')}</div><div class="cw-num"><div><b data-o="i"></b><span>connexions par Internet</span></div><div><b data-o="l"></b><span>connexions par la 5G</span></div><div><b data-o="v"></b><span>lien qui porte vManage</span></div></div>`,
    );
    const report = quest(
      el,
      [
        'La 5G est muette, et prête à servir',
        "Internet tombe : la 5G ne porte qu'une seule connexion",
        'Internet tombe : le site travaille, mais vManage ne le voit plus',
        'La 5G est annoncée sans porter aucune connexion de contrôle',
      ],
      solve,
    );
    const draw = () => {
      const D = 2,
        iv = V.down ? 0 : Math.min(D, V.n),
        on = V.down || !V.lrc,
        lv = on ? Math.min(V.max, V.n) : 0,
        vm = !V.down ? 'Internet' : on && !V.vm0 && V.max > 0 ? '5G' : 'aucun',
        i = iv + (vm === 'Internet' ? 1 : 0),
        l = lv + (vm === '5G' ? 1 : 0),
        alone = V.down && V.max === 0;
      for (const [k, x] of [
        ['n', V.n],
        ['max', V.max],
        ['i', i],
        ['l', l],
        ['v', vm],
      ])
        $(el, `[data-o="${k}"]`).textContent = x;
      report(
        [V.lrc && !V.down && V.max > 0, V.down && l === 1, V.down && lv > 0 && vm === 'aucun', !V.down && !V.lrc && V.max === 0],
        !alone,
        alone
          ? "Plus aucune connexion de contrôle : ce site n'apprend plus rien. <code>max-control-connections 0</code> n'a de sens que si un <b>autre</b> lien parle aux vSmarts."
          : V.lrc && !V.down
            ? "La 5G n'émet rien. Elle se réveillera quand tous les autres transports auront perdu leurs connexions."
            : `${i + l} connexion${i + l > 1 ? 's' : ''} permanente${i + l > 1 ? 's' : ''} : une par couple transport et vSmart, plus <b>une seule</b> vers vManage. Le vBond n'apparaît pas : sa connexion est refermée.`,
      );
    };
    bind(el, V, draw);
    draw();
  };

  // ---------------------------------------------------------------- cwext : l'aller et le retour d'une TLOC extension
  W.cwext = (el, o = {}, solve = () => {}) => {
    const V = { net: 'inet', ext: false, tun: 'ben', nat: false, bgp: false, svc: false };
    el.innerHTML = shell(
      'cw-extg',
      `<div class="cw-sc2"><label>Transport prolongé<select data-k="net"><option value="inet">Internet (biz-internet)</option><option value="mpls">MPLS (mpls)</option></select></label><label>Interface Tunnel posée sur<select data-k="tun"><option value="ben">Gi8 de R2, au bout du câble</option><option value="four">Gi7 de R1, au départ du câble</option></select></label>${check('ext', 'R1 Gi7 : tloc-extension vers son lien opérateur')}${check('nat', 'R1 : NAT avec overload sur le lien Internet')}${check('bgp', "R1 : BGP annonce le réseau du câble à l'opérateur")}${check('svc', 'R1 : allow-service bgp sur le tunnel MPLS')}</div><svg viewBox="0 0 640 190" role="img" aria-label="Trajet du paquet de R2 vers l'opérateur et retour"></svg>`,
    );
    const report = quest(
      el,
      [
        "Internet : l'aller passe, la réponse se perd",
        'Internet : la TLOC de R2 monte',
        'MPLS : BGP est configuré, mais filtré par le tunnel',
        'MPLS : la TLOC de R2 monte',
      ],
      solve,
    );
    const draw = () => {
      const inet = V.net === 'inet',
        go = V.ext && V.tun === 'ben',
        back = inet ? V.nat : V.bgp && V.svc,
        up = go && back;
      const why =
        V.tun !== 'ben'
          ? "La TLOC appartient à R2 : c'est <b>sa</b> Gi8 qui porte le tunnel. Gi7 de R1 est un simple passage."
          : !V.ext
            ? 'R1 reçoit les paquets de R2 sur Gi7, mais rien ne lui dit de les coller à son lien opérateur.'
            : up
              ? inet
                ? "L'adresse privée de R2 est traduite : la réponse revient à R1, qui la rend à R2."
                : 'Ondalis a appris le réseau du câble par BGP : la réponse trouve son chemin, sans aucune traduction.'
              : inet
                ? V.bgp
                  ? "Annoncer une adresse privée à Internet ne sert à rien : l'opérateur la refuse. Il faut <b>traduire</b>."
                  : "L'aller part avec une adresse privée en source. Aucun routeur d'Internet ne sait y répondre : <code>DCONFAIL</code>."
                : V.nat && !V.bgp
                  ? "Le NAT ne porte que sur le lien Internet de R1. Dans le MPLS, l'adresse doit rester <b>joignable</b>, donc annoncée."
                  : V.bgp
                    ? "La session BGP reste en <b>Active</b> : l'interface de tunnel de R1 filtre tout ce qui n'est pas dans <code>allow-service</code>."
                    : 'Ondalis reçoit le paquet, mais ne connaît pas 172.20.2.4/30 : la réponse est jetée.';
      const ln = (x1, x2, y, ok, t) =>
        `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="ar ${ok ? 'ok' : 'ko'}"/><text x="${(x1 + x2) / 2}" y="${y - 7}" class="${ok ? 'ok' : 'ko'}">${t}</text>`;
      $(el, 'svg').innerHTML =
        `${ln(136, 252, 78, go, 'aller')}${ln(388, 504, 78, go, go ? 'aller' : '')}${ln(388, 504, 122, go && back, go ? 'retour' : '')}${ln(136, 252, 122, up, go ? 'retour' : '')}` +
        [
          [70, 'R2', 'Gi8'],
          [320, 'R1', 'Gi7 · ' + (inet ? 'Gi1' : 'Gi2')],
          [570, inet ? 'Internet' : 'MPLS', inet ? 'vBond' : 'Ondalis'],
        ]
          .map(([x, t, s]) => `<rect x="${x - 66}" y="66" width="132" height="68" rx="11"/><text x="${x}" y="97">${t}</text><text x="${x}" y="117" class="s">${s}</text>`)
          .join('') +
        `<text x="320" y="172" class="${up ? 'ok' : 'ko'}">TLOC ${inet ? 'biz-internet' : 'mpls'} de R2 : ${up ? 'annoncée dans OMP' : 'absente'}</text>`;
      report([inet && go && !back, inet && up, !inet && go && V.bgp && !V.svc, !inet && up], up, why);
    };
    bind(el, V, draw);
    draw();
  };

  // ---------------------------------------------------------------- cwomp : arbitrage entre routes OMP, critère par critère
  // candidats : { via, up, pref, tpref, origin, metric } ; la règle est celle du simulateur
  const CRIT = [
    ['Tunnel (BFD)', r => (r.up ? 1 : 0), r => (r.up ? 'up' : 'down')],
    ['Preference OMP', r => r.pref, r => r.pref],
    ['TLOC preference', r => r.tpref, r => r.tpref],
    ['Origine', r => -NS.orank(r.origin), r => r.origin],
    ["Métrique d'origine", r => -r.metric, r => r.metric],
  ];
  W.cwomp = (el, o = {}, solve = () => {}) =>
    rounds(
      el,
      o.rounds,
      (b, r, done) => {
        let left = r.c.map((_, i) => i),
          cut = '';
        for (const [name, f] of CRIT) {
          const m = Math.max(...left.map(i => f(r.c[i]))),
            k = left.filter(i => f(r.c[i]) === m);
          if (k.length < left.length) cut = name;
          left = k;
          if (left.length === 1) break;
        }
        const pick = new Set();
        b.innerHTML = `<p class="pickq">Vers <code>${r.p}</code> : ${r.q || 'quelles routes seront installées ?'} Plusieurs réponses possibles.</p><div class="cw-g cw-omp">${r.c.map((x, i) => `<button type="button" class="opt" data-i="${i}" aria-pressed="false"><b>${x.via}</b><dl>${CRIT.map(([n, , s]) => `<div><dt>${n}</dt><dd>${s(x)}</dd></div>`).join('')}</dl></button>`).join('')}</div><p><button type="button" class="btn" data-ok>Installer</button></p>`;
        b.addEventListener('click', e => {
          if (b.dataset.lock) return;
          const x = e.target.closest('[data-i]');
          if (x) {
            const i = +x.dataset.i;
            pick.has(i) ? pick.delete(i) : pick.add(i);
            x.setAttribute('aria-pressed', pick.has(i));
            return;
          }
          if (!e.target.closest('[data-ok]') || !pick.size) return;
          b.dataset.lock = 1;
          const good = pick.size === left.length && left.every(i => pick.has(i));
          b.querySelectorAll('[data-i]').forEach(z => {
            const i = +z.dataset.i;
            z.disabled = true;
            if (left.includes(i)) z.classList.add('right');
            else if (pick.has(i)) z.classList.add('wrong');
          });
          e.target.closest('[data-ok]').disabled = true;
          done(good, `${r.w}${cut ? ` <span class="mut">Critère décisif : ${cut}.</span>` : ''}`);
        });
      },
      solve,
      "Compare de haut en bas. Le premier critère qui sépare les routes décide ; à égalité jusqu'au bout, elles se partagent le trafic.",
    );

  // ---------------------------------------------------------------- cwloop : la route qui revient par la porte de derrière
  W.cwloop = (el, o = {}, solve = () => {}) => {
    const V = { ov: false, pp: false, dist: false };
    el.innerHTML = shell(
      'cw-loopg',
      `<div class="cw-sc2">${check('ov', 'overlay-as 64512 (siège et stade)')}${check('pp', 'propagate-aspath (siège et stade)')}${check('dist', 'Stade : distance bgp 252')}</div><svg viewBox="0 0 640 250" role="img" aria-label="Trajet de la route de la boutique"></svg>`,
    );
    const report = quest(
      el,
      [
        'La route de la boutique revient dans OMP par le stade',
        "L'AS d'overlay est configuré, mais ne voyage pas",
        'Le stade reconnaît la route, mais préfère quand même le L3VPN',
        "Boucle évitée, et l'overlay est préféré",
      ],
      solve,
    );
    const draw = () => {
      const tag = V.ov && V.pp,
        back = !tag && !V.dist,
        path = `64600 65100${tag ? ' 64512' : ''}`,
        omp = V.dist;
      const ar = (d, c, t, x, y) => `<path d="${d}" class="pt ${c}"/><text x="${x}" y="${y}" class="${c}">${t}</text>`;
      $(el, 'svg').innerHTML =
        ar('M150 52 L252 52', 'ok', 'OMP', 201, 42) +
        ar('M388 52 L494 52', 'nu', 'BGP', 441, 42) +
        ar('M562 82 L562 168', 'nu', '', 0, 0) +
        `<text x="548" y="129" class="nu" style="text-anchor:end">AS path : ${path}</text>` +
        ar('M494 198 L388 198', back ? 'ko' : 'ok', back ? 'réannoncée' : 'retenue', 441, 220) +
        ar('M320 168 L320 82', back ? 'ko' : 'nu', back ? "retour dans l'overlay" : 'rien ne revient', 0, 0).replace(
          'x="0" y="0"',
          'x="332" y="129" style="text-anchor:start"',
        ) +
        [
          [86, 52, 'Boutique', '10.3.10.0/24'],
          [320, 52, 'Siège', 'AS 65100'],
          [562, 52, 'L3VPN', 'AS 64600'],
          [562, 198, 'Stade', 'AS 65200'],
          [320, 198, 'vSmarts', 'OMP'],
        ]
          .map(
            ([x, y, t, s]) =>
              `<rect x="${x - 66}" y="${y - 30}" width="132" height="60" rx="11"/><text x="${x}" y="${y - 2}">${t}</text><text x="${x}" y="${y + 17}" class="s">${s}</text>`,
          )
          .join('');
      report(
        [back && !V.ov, V.ov && !V.pp && !V.dist, tag && !V.dist, tag && V.dist],
        tag && omp,
        !V.ov && V.pp
          ? "Le chemin d'AS voyage, mais rien n'y dit que la route est passée par l'overlay : 65070 ou 65100, le stade ne fait pas la différence."
          : V.ov && !V.pp
            ? "Le numéro existe, mais OMP reste transparent pour BGP : sans <code>propagate-aspath</code>, 64512 n'apparaît nulle part."
            : tag && !V.dist
              ? "Le stade voit 64512 et ne réannonce plus la route. Mais eBGP (20) bat toujours OMP (251) : son propre trafic passe par l'ancien réseau."
              : tag
                ? "Le tampon empêche le retour, la distance rend la priorité à l'overlay. Le L3VPN reste branché, en secours."
                : V.dist
                  ? "Avec une distance de 252, la route BGP n'est plus dans la table du stade tant qu'OMP répond : elle n'est donc plus réannoncée. Mais le jour où OMP perd la route, l'écho du L3VPN prend sa place."
                  : "La boutique débranchée, son réseau survit : chacun croit que l'autre la connaît encore.",
      );
    };
    bind(el, V, draw);
    draw();
  };

  // ---------------------------------------------------------------- cwagg : l'agrégat au plus juste
  // manches : { nets: [préfixes possédés], other: { préfixe: propriétaire }, a: longueur juste, min, max }
  W.cwagg = (el, o = {}, solve = () => {}) =>
    rounds(
      el,
      o.rounds,
      (b, r, done) => {
        const own = r.nets.map(NS.prefix),
          oth = Object.entries(r.other || {}).map(([p, n]) => [NS.prefix(p), n]),
          base = own[0];
        const at = len => NS.prefix(`${NS.astr({ f: base.f, n: base.p })}/${len}`),
          size = len => 2 ** (own[0].len - len);
        b.innerHTML = `<p class="pickq">${r.q}</p><div class="cw-g cw-sla"><div class="cw-sc2">${range('len', "Longueur de l'agrégat", r.min, r.max, 1, r.max)}</div><pre class="cw-aggp" data-o="p"></pre><div class="cw-chips"></div><p><button type="button" class="btn" data-ok>Annoncer cet agrégat</button></p></div>`;
        const inp = $(b, 'input');
        const draw = () => {
          const a = at(+inp.value),
            inn = p => NS.covers(a, { f: p.f, n: p.p });
          $(b, '[data-o="len"]').textContent = '/' + inp.value;
          $(b, 'pre').textContent = `advertise aggregate ${NS.pstr(a)} aggregate-only\n${size(+inp.value)} réseaux couverts`;
          $(b, '.cw-chips').innerHTML =
            own.map(p => `<span class="${inn(p) ? 'in' : 'out'}">${NS.pstr(p)}<small>${inn(p) ? 'couvert' : 'oublié'}</small></span>`).join('') +
            oth.map(([p, n]) => `<span class="${inn(p) ? 'bad' : 'nu'}">${NS.pstr(p)}<small>${n}${inn(p) ? ', couvert à tort' : ''}</small></span>`).join('');
        };
        inp.addEventListener('input', draw);
        draw();
        $(b, '[data-ok]').addEventListener('click', e => {
          if (b.dataset.lock) return;
          b.dataset.lock = 1;
          e.target.disabled = inp.disabled = true;
          done(+inp.value === r.a, r.w);
        });
      },
      solve,
      'Déplace le curseur, regarde ce qui est couvert, puis annonce.',
    );

  // ---------------------------------------------------------------- cwkeys : combien de temps sans vSmart ?
  W.cwkeys = (el, o = {}, solve = () => {}) => {
    const V = { grs: 12, gre: 12, rk: 24, out: 8 };
    el.innerHTML = shell(
      'cw-keysg',
      `<div class="cw-sc2">${range('grs', 'graceful-restart-timer des vSmarts (h)', 1, 72, 1, 12)}${range('gre', 'graceful-restart-timer du WAN Edge (h)', 1, 72, 1, 12)}${range('rk', 'rekey du WAN Edge (h)', 2, 168, 1, 24)}${range('out', 'Durée de la coupure (h)', 1, 60, 1, 8)}</div><svg viewBox="0 0 640 178" role="img" aria-label="Durée de vie des routes et des clés pendant la coupure"></svg>`,
    );
    const report = quest(
      el,
      [
        'Le site perd ses routes avant la fin de la coupure',
        'Le minuteur du WAN Edge est réglé long, et cela ne change rien',
        'Les routes tiennent, mais la clé expire',
        'Le site tient 24 heures de coupure, avec une clé deux fois plus longue',
      ],
      solve,
    );
    const draw = () => {
      const half = V.rk / 2,
        X = h => 150 + Math.min(1, h / 72) * 470,
        okR = V.grs >= V.out,
        okK = half >= V.out;
      for (const k of ['grs', 'gre', 'rk', 'out']) $(el, `[data-o="${k}"]`).textContent = V[k];
      const bar = (y, t, h, ok) =>
        `<text x="140" y="${y + 17}" style="text-anchor:end">${t}</text><rect x="150" y="${y}" width="470" height="24" rx="6" class="bg"/><rect x="150" y="${y}" width="${X(h) - 150}" height="24" rx="6" class="${ok ? 'okf' : 'kof'}"/><text x="${Math.min(X(h) + 6, 575)}" y="${y + 17}" class="${ok ? 'ok' : 'ko'}" style="text-anchor:start">${h} h</text>`;
      $(el, 'svg').innerHTML =
        bar(24, 'Routes gardées', V.grs, okR) +
        bar(66, 'Clés garanties', half, okK) +
        bar(108, 'Côté vSmart', V.gre, true) +
        `<line x1="${X(V.out)}" y1="12" x2="${X(V.out)}" y2="146" class="cutl"/><text x="${X(V.out)}" y="164">fin de la coupure</text>`;
      report(
        [!okR, !okR && V.gre >= V.out, okR && !okK, V.out >= 24 && okR && okK && V.rk >= 2 * V.grs],
        okR && okK,
        !okR
          ? `Au bout de ${V.grs} h, le routeur jette les routes apprises. Ce délai est celui que les <b>vSmarts</b> ont annoncé ; le sien ne sert qu'aux vSmarts, pour garder ses propres annonces.`
          : !okK
            ? `Les routes sont là, mais une clé peut avoir déjà vécu la moitié de sa vie quand la coupure commence. Garantie : ${half} h seulement. Sans vSmart, impossible d'en distribuer une nouvelle.`
            : V.rk < 2 * V.grs
              ? "Le site tient, mais la règle n'est pas respectée : <code>rekey</code> doit valoir au moins deux fois le <code>graceful-restart-timer</code>."
              : 'Routes et clés survivent à la coupure. La règle « rekey ≥ 2 × graceful-restart-timer » est respectée.',
      );
    };
    bind(el, V, draw);
    draw();
  };
})(typeof window !== 'undefined' ? window : globalThis);
