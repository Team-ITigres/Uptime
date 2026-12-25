/* Uptime — cours CCIE SD-WAN : console web simulée, proche de vManage 20.9 (menus, libellés et enchaînements en anglais, comme le produit).
   Elle lit et modifie le même état que les terminaux : politiques centralisées, listes, certificats, mesures des tunnels.
   Une page = une fonction de P (« route » → HTML) ; un geste = une fonction de A ; un formulaire = une fonction de F.
   Aucun logo ni marque graphique de l'éditeur. */
(function (G) {
  'use strict';
  const NS = G.CPOL;
  const { CTRL, CTLS, SITES, VPNS, COLORS, APPS, ORG, FQDN, leaf, subs, pfx, dur, two, clone } = NS;
  const BASE = 'https://vmanage01.aurora.local:8443/#/app/';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const when = t => {
    const d = new Date(t);
    return `${two(d.getDate())} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
  };

  // ---------------------------------------------------------------- icônes (tracés maison)
  const IC = {
    monitor: 'M3 4h18v12H3z M8 20h8 M12 16v4 M6 12l3-3 3 2 4-4',
    config: 'M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 5v4 M8 15v4',
    tools: 'M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9z',
    maint: 'M12 3v4 M12 17v4 M3 12h4 M17 12h4 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    admin: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4 3-7 8-7s8 3 8 7',
    flow: 'M4 5h6v5H4z M14 14h6v5h-6z M10 7h4v9',
    menu: 'M4 6h16 M4 12h16 M4 18h16',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M15.5 15.5L21 21',
    close: 'M6 6l12 12 M18 6L6 18',
    chev: 'M9 6l6 6-6 6',
    dots: 'M5 12h.01 M12 12h.01 M19 12h.01',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 21h4',
    task: 'M4 5h16 M4 12h16 M4 19h10 M17 17l2 2 3-4',
    plus: 'M12 5v14 M5 12h14',
    refresh: 'M19 11a7 7 0 1 0-1.5 6 M19 5v6h-6',
    check: 'M4 12l5 5L20 6',
    warn: 'M12 3l10 18H2z M12 10v5 M12 18h.01',
    trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
    edit: 'M4 20l4-1L20 7l-3-3L5 16z',
    eye: 'M2 12c4-7 16-7 20 0-4 7-16 7-20 0z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    router: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z M8 10h8 M8 14h8 M14 8l2 2-2 2 M10 12l-2 2 2 2',
    site: 'M4 21V8l8-5 8 5v13z M10 21v-6h4v6',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c4 5 4 13 0 18-4-5-4-13 0-18z',
    send: 'M4 12h14 M13 6l6 6-6 6',
    help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7 M12 17h.01',
  };
  const ic = n => `<svg class="sp-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n] || IC.dots}"/></svg>`;
  // Menu latéral : [section, icône, [[route, libellé]]]
  const NAV = [
    [
      'Monitor',
      'monitor',
      [
        ['monitor/overview', 'Overview'],
        ['monitor/devices', 'Devices'],
        ['monitor/tunnels', 'Tunnels'],
        ['monitor/topology', 'Topology'],
        ['monitor/applications', 'Applications'],
        ['monitor/vpn', 'VPN'],
        ['monitor/logs', 'Logs'],
      ],
    ],
    [
      'Configuration',
      'config',
      [
        ['configuration/network-hierarchy', 'Network Hierarchy'],
        ['configuration/devices', 'Devices'],
        ['configuration/certificates', 'Certificates'],
        ['configuration/templates', 'Templates'],
        ['configuration/policies', 'Policies'],
      ],
    ],
    [
      'Tools',
      'tools',
      [
        ['tools/ssh', 'SSH Terminal'],
        ['tools/operational', 'Operational Commands'],
      ],
    ],
    ['Maintenance', 'maint', [['maintenance/upgrade', 'Software Upgrade']]],
    [
      'Administration',
      'admin',
      [
        ['administration/settings', 'Settings'],
        ['administration/users', 'Users and Access'],
      ],
    ],
    ['Workflows', 'flow', [['workflows/library', 'Workflow Library']]],
  ];
  const ALL = NAV.flatMap(([s, i, l]) => l.map(([r, t]) => ({ r, t, s, i })));

  // ---------------------------------------------------------------- composants
  const btn = (a, t, o = {}) =>
    `<button type="button" class="sp-btn ${o.k || ''}" data-act="${esc(a)}"${o.v != null ? ` data-v="${esc(o.v)}"` : ''}${o.off ? ' disabled' : ''}${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.pressed != null ? ` aria-pressed="${!!o.pressed}"` : ''}>${o.ic ? ic(o.ic) : ''}${t ? `<span>${esc(t)}</span>` : ''}</button>`;
  const link = (a, t, v) => `<button type="button" class="sp-link" data-act="${a}"${v != null ? ` data-v="${esc(v)}"` : ''}>${esc(t)}</button>`;
  const TONE = {
    up: 'ok',
    Up: 'ok',
    Reachable: 'ok',
    Success: 'ok',
    Valid: 'ok',
    'In Sync': 'ok',
    Good: 'ok',
    Active: 'ok',
    Installed: 'ok',
    down: 'ko',
    Down: 'ko',
    Unreachable: 'ko',
    Failure: 'ko',
    Invalid: 'ko',
    Critical: 'ko',
    Poor: 'ko',
    Staging: 'wa',
    Fair: 'wa',
    Major: 'wa',
    Medium: 'in',
    Minor: 'in',
    'Done - Scheduled': 'wa',
    'Out of Sync': 'wa',
    'Sync Pending': 'wa',
  };
  const chip = (t, tone) => `<span class="sp-chip ${tone || TONE[t] || 'nu'}"><i aria-hidden="true"></i>${esc(t)}</span>`;
  const kv = rows => `<dl class="sp-kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const card = (t, b, x = '') => `<section class="sp-card"><header><h3>${esc(t)}</h3>${x}</header>${b}</section>`;
  const empty = (t, d) => `<div class="sp-empty">${ic('search')}<b>${esc(t)}</b><p>${esc(d)}</p></div>`;
  const note = (t, k = 'in') => `<div class="sp-note ${k}">${ic(k === 'in' ? 'help' : 'warn')}<p>${t}</p></div>`;
  const fld = (n, l, v = '', o = {}) =>
    `<label class="sp-f ${o.err ? 'bad' : ''}"><span>${esc(l)}${o.req ? ' <em aria-hidden="true">*</em>' : ''}</span><input name="${esc(n)}" value="${esc(v)}" autocomplete="off" spellcheck="false" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}${o.err ? ' aria-invalid="true"' : ''}>${o.err ? `<small role="alert">${esc(o.err)}</small>` : o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
  const sel = (n, l, opts, v, o = {}) =>
    `<label class="sp-f ${o.err ? 'bad' : ''}"><span>${esc(l)}${o.req ? ' <em aria-hidden="true">*</em>' : ''}</span><select name="${esc(n)}"${o.live ? ` data-live="${o.live}"` : ''}><option value="">${esc(o.none || 'Select')}</option>${opts
      .map(x => {
        const [k, t] = Array.isArray(x) ? x : [x, x];
        return `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`;
      })
      .join('')}</select>${o.err ? `<small role="alert">${esc(o.err)}</small>` : ''}</label>`;
  const tabs = (act, list, cur) =>
    `<div class="sp-tabs" role="tablist">${list.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === cur}" data-act="${act}" data-v="${esc(k)}">${esc(t)}</button>`).join('')}</div>`;
  const donut = (parts, mid, sub) => {
    const T = parts.reduce((a, p) => a + p[1], 0) || 1;
    let o = 0;
    return `<div class="sp-donut"><svg viewBox="0 0 120 120" role="img" aria-label="${esc(parts.map(p => `${p[0]} ${p[1]}`).join(', '))}"><circle cx="60" cy="60" r="46" class="bg"/>${parts
      .map(([n, v, k]) => {
        const L = 289,
          d = (v / T) * L,
          s = v ? `<circle cx="60" cy="60" r="46" class="${k}" stroke-dasharray="${Math.max(0, d - 2)} ${L}" stroke-dashoffset="${-o}"/>` : '';
        o += d;
        return s;
      })
      .join(
        '',
      )}<text x="60" y="60">${esc(mid)}</text><text x="60" y="78" class="s">${esc(sub)}</text></svg><ul>${parts.map(([n, v, k]) => `<li><i class="${k}"></i>${esc(n)}<b>${v}</b></li>`).join('')}</ul></div>`;
  };
  const pre = t => `<pre class="sp-pre" tabindex="0">${esc(t)}</pre>`;

  // ---------------------------------------------------------------- données calculées pour l'affichage
  const edgeSite = e => +leaf(e.cfg.system, 'site-id') || 0;
  const hostName = e => leaf(e.cfg, 'hostname') || e.name;
  const siteName = s => (SITES[s] ? `SITE_${s} (${SITES[s]})` : s ? `SITE_${s}` : '—');
  const reach = (L, e) => L.c.ctl[e.name].conns.some(c => c.type === 'vmanage');
  const score = b => (!b.up ? 0 : Math.max(1, Math.round((10 - b.loss * 1.6 - Math.max(0, b.lat - 80) / 40 - Math.max(0, b.jit - 20) / 10) * 10) / 10));
  const grade = s => (s >= 8 ? 'Good' : s >= 5 ? 'Fair' : 'Poor');
  const tunnels = L =>
    NS.edgesOf(L).flatMap(e =>
      L.c.bfd[e.name].map(b => ({
        e,
        b,
        id: b.key,
        name: `${hostName(e)}:${b.a.color} › ${hostName(L.st.edges[b.b.e])}:${b.b.color}`,
        st: b.up ? 'Up' : 'Down',
        q: score(b),
      })),
    );
  function siteHealth(L) {
    const o = {};
    for (const e of NS.edgesOf(L)) {
      const s = edgeSite(e),
        b = L.c.bfd[e.name],
        up = b.filter(x => x.up);
      (o[s] ||= []).push(!reach(L, e) || !up.length ? 'Poor' : up.length < b.length || up.some(x => score(x) < 8) ? 'Fair' : 'Good');
    }
    return Object.entries(o).map(([s, l]) => ({ s: +s, g: l.includes('Poor') ? 'Poor' : l.includes('Fair') ? 'Fair' : 'Good', n: l.length }));
  }
  const series = (b, k) =>
    Array.from({ length: 25 }, (_, i) => {
      const v = b[k],
        r = (NS.hash(b.key + k + i) % 100) / 100;
      return Math.max(0, k === 'loss' ? (v ? v * (0.7 + r * 0.6) : r > 0.93 ? 0.2 : 0) : v * (0.9 + r * 0.25));
    });
  function chart(list, k, unit) {
    const W = 640,
      H = 170,
      S = list.map(t => series(t.b, k)),
      mx = Math.max(k === 'loss' ? 2 : 10, ...S.flat()) * 1.15,
      X = i => 44 + (i * (W - 60)) / 24,
      Y = v => H - 26 - (v / mx) * (H - 44);
    return `<svg class="sp-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(unit)} sur la dernière heure">${[0, 0.5, 1].map(f => `<line x1="44" x2="${W - 16}" y1="${Y(mx * f)}" y2="${Y(mx * f)}" class="gr"/><text x="38" y="${Y(mx * f) + 4}" class="ax e">${(mx * f).toFixed(mx < 5 ? 1 : 0)}</text>`).join('')}${['60 min', '45', '30', '15', 'now'].map((t, i) => `<text x="${X(i * 6)}" y="${H - 6}" class="ax">${t}</text>`).join('')}${S.map((s, i) => `<polyline class="s${i % 4}" points="${s.map((v, j) => `${X(j).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/>`).join('')}</svg>`;
  }
  // Real Time : options d'équipement → commande équivalente
  const RT = [
    ['Control Connections', 'show sdwan control connections'],
    ['Control Connections History', 'show sdwan control connection-history'],
    ['Control Local Properties', 'show sdwan control local-properties'],
    ['OMP Peers', 'show sdwan omp peers'],
    ['OMP Received Routes', 'show sdwan omp routes'],
    ['OMP Received TLOCs', 'show sdwan omp tlocs | tab'],
    ['OMP Summary', 'show sdwan omp summary'],
    ['BFD Sessions', 'show sdwan bfd sessions'],
    ['App Routes Statistics', 'show sdwan app-route stats'],
    ['App Routes SLA Class', 'show sdwan app-route sla-class'],
    ['IP Routes', 'show ip route vrf 10'],
    ['IPv6 Routes', 'show ipv6 route vrf 10'],
    ['BGP Summary', 'show bgp vpnv4 unicast vrf 10 summary'],
    ['Security Information', 'show sdwan security-info'],
    ['IPsec Local SAs', 'show sdwan ipsec local-sa'],
    ['Interface Detail', 'show ip interface brief'],
    ['Policy from vSmart', 'show sdwan policy from-vsmart'],
    ['Policy Data Policy Filter', 'show sdwan policy data-policy-filter'],
    ['Policy App Route Policy Filter', 'show sdwan policy app-route-policy-filter'],
    ['Policy Access List Counters', 'show sdwan policy access-list-counters'],
    ['Policy Access List Associations', 'show sdwan policy access-list-associations'],
    ['OMP Services', 'show sdwan omp services'],
    ['Tunnel Statistics', 'show sdwan tunnel statistics'],
    ['IPsec Inbound Connections', 'show sdwan ipsec inbound-connections'],
    ['System Status', 'show sdwan system status'],
  ];
  // Pourquoi une session BFD ne monte pas (déduit du modèle)
  const WHY = {
    net: 'Pas de chemin entre les deux transports',
    priv: 'Deux colors privées derrière un NAT',
    fw: 'UDP filtré sur le chemin',
    nat: 'Types de NAT incompatibles',
    oneway: "TLOC connue d'un seul côté",
    integrity: "Aucun type d'intégrité commun",
  };
  const newPolicy = () => ({ name: '', desc: '', topo: [], aar: [], data: [] });

  // ================================================================ montage
  function mount(el, ctx) {
    const L = ctx.L;
    let alive = true,
      dlg = null,
      back = null,
      menuOpen = false,
      timer = 0,
      lastRev = L.rev,
      pop = null;
    const V = {
      sort: {},
      q: {},
      page: {},
      tab: {},
      open: {},
      sel: new Set(),
      rt: '',
      rtf: '',
      wiz: null,
      sim: {},
      simOut: null,
      trouble: 'flow',
      ssh: { dev: '', log: [] },
      err: {},
      metric: 'loss',
      gi: 'app',
      site: null,
      csv: {},
    };
    el.innerHTML = `<div class="sp-root"><header class="sp-top"></header><div class="sp-body"><nav class="sp-nav" aria-label="Menu principal"></nav><main class="sp-main" tabindex="-1"></main></div><div class="sp-toast" role="status" aria-live="polite"></div><div class="sp-layer"></div></div>`;
    const $ = s => el.querySelector(s),
      main = $('.sp-main'),
      nav = $('.sp-nav'),
      top = $('.sp-top'),
      layer = $('.sp-layer');
    let route = L.ui.route || 'monitor/overview';
    const seen = (p, o = {}) => {
      NS.record(L, 'ui', { p, ...o });
      lastRev = L.rev;
      ctx.changed();
    };
    const toast = t => {
      const x = $('.sp-toast');
      x.textContent = t;
      x.classList.add('on');
      clearTimeout(timer);
      timer = setTimeout(() => x.classList.remove('on'), 4200);
    };
    const changed = () => {
      lastRev = L.rev;
      ctx.changed();
    };
    const go = (r, hist = true) => {
      route = r;
      L.ui.route = r;
      closeDlg(false);
      pop = null;
      menuOpen = false;
      V.err = {};
      paint();
      main.scrollTop = 0;
      if (hist) {
        ctx.setUrl(BASE + r);
        seen(r);
      }
    };

    // ---------------------------------------------------------- tableau générique : recherche, tri, pages
    function table(id, cols, rows, o = {}) {
      const q = (V.q[id] || '').toLowerCase(),
        val = (c, r) => (c.v ? c.v(r) : '');
      let l = q ? rows.filter(r => cols.some(c => String(val(c, r)).toLowerCase().includes(q))) : rows.slice();
      const s = V.sort[id];
      if (s)
        l.sort((a, b) => {
          const x = val(cols[s.i], a),
            y = val(cols[s.i], b);
          return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { numeric: true })) * s.d;
        });
      V.csv[id] = () =>
        [cols.filter(c => c.v), l].reduce((c, d) => [c.map(x => x.t).join(';'), ...d.map(x => c.map(y => String(y.v(x)).replace(/;/g, ',')).join(';'))].join('\n'));
      const size = o.size || 10,
        pages = Math.max(1, Math.ceil(l.length / size)),
        p = Math.min(V.page[id] || 0, pages - 1),
        cut = l.slice(p * size, p * size + size);
      return `<div class="sp-tw">${o.nosearch ? (o.bar ? `<div class="sp-tb">${o.bar}</div>` : '') : `<div class="sp-tb"><label class="sp-search">${ic('search')}<input type="search" data-q="${id}" value="${esc(V.q[id] || '')}" placeholder="Search" aria-label="Rechercher dans le tableau"></label>${o.bar || ''}<span class="sp-count">Total Rows: ${l.length}</span>${btn('csv', 'Export', { v: id, k: 'sm', off: !l.length })}</div>`}
      <div class="sp-scroll" tabindex="0" role="region" aria-label="${esc(o.label || 'Tableau')}"><table><thead><tr>${cols.map((c, i) => `<th scope="col"${s && s.i === i ? ` aria-sort="${s.d > 0 ? 'ascending' : 'descending'}"` : ''}>${c.v && !c.ns ? `<button type="button" data-act="sort" data-v="${id}|${i}">${esc(c.t)}<i>${s && s.i === i ? (s.d > 0 ? '▲' : '▼') : ''}</i></button>` : esc(c.t)}</th>`).join('')}</tr></thead><tbody>${cut.map(r => `<tr class="${o.cls ? o.cls(r) : ''}">${cols.map(c => `<td>${c.h ? c.h(r) : esc(val(c, r))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}">${empty(o.none || 'No data available', o.noneD || 'Aucune ligne à afficher.')}</td></tr>`}</tbody></table></div>${pages > 1 ? `<div class="sp-pg">${btn('page', 'Previous', { v: id + '|' + (p - 1), off: !p, k: 'sm' })}<span>${p + 1} / ${pages}</span>${btn('page', 'Next', { v: id + '|' + (p + 1), off: p >= pages - 1, k: 'sm' })}</div>` : ''}</div>`;
    }
    const menu = (id, items) =>
      `<div class="sp-menu"><button type="button" class="sp-btn ico" data-act="pop" data-v="${esc(id)}" aria-haspopup="menu" aria-expanded="${pop === id}" aria-label="Actions">${ic('dots')}</button>${pop === id ? `<div role="menu" class="sp-pop">${items.map(([a, t, v, off]) => `<button type="button" role="menuitem" data-act="${a}" data-v="${esc(v)}"${off ? ' disabled' : ''}>${esc(t)}</button>`).join('')}</div>` : ''}</div>`;
    const head = (t, x = '', d = '') =>
      `<div class="sp-head"><div><p class="sp-crumb">${esc((ALL.find(a => route.startsWith(a.r)) || { s: 'Monitor' }).s)}</p><h2>${esc(t)}</h2>${d ? `<p>${d}</p>` : ''}</div><div class="sp-acts">${x}</div></div>`;

    // ---------------------------------------------------------- Monitor
    const P = {};
    P['monitor/overview'] = () => {
      const E = NS.edgesOf(L),
        up = E.filter(e => reach(L, e)),
        H = siteHealth(L),
        T = tunnels(L),
        n = g => H.filter(h => h.g === g).length,
        gt = g => T.filter(t => grade(t.q) === g).length,
        inv = L.st.mgr.list.filter(k => k.valid === 'invalid').length,
        bad = T.filter(t => t.st === 'Down' || t.q < 8).slice(0, 5);
      return (
        head('Overview', btn('go', 'Devices', { v: 'monitor/devices', ic: 'router' }), 'Global · All Sites · Last 1 hour') +
        `<div class="sp-strip">${[
          ['vSmart', CTLS.length, 'ok'],
          ['WAN Edges', `${up.length}/${E.length}`, up.length === E.length ? 'ok' : 'ko'],
          ['vBond', 1, 'ok'],
          ['vManage', 1, 'ok'],
          ['Certificate Status', inv ? `${inv} Invalid` : 'All Valid', inv ? 'wa' : 'ok'],
          ['Active policy', (L.st.mgr.policies.find(p => p.active) || { name: 'None' }).name, 'nu'],
        ]
          .map(([t, v, k]) => `<div class="${k}"><span>${t}</span><b>${esc(v)}</b></div>`)
          .join('')}</div>
    <div class="sp-grid">${card(
      'Site Health',
      donut(
        [
          ['Good', n('Good'), 'ok'],
          ['Fair', n('Fair'), 'wa'],
          ['Poor', n('Poor'), 'ko'],
        ],
        H.length,
        'Sites',
      ),
    )}${card(
      'Tunnel Health',
      donut(
        [
          ['Good', gt('Good'), 'ok'],
          ['Fair', gt('Fair'), 'wa'],
          ['Poor', gt('Poor'), 'ko'],
        ],
        T.length,
        'Tunnels',
      ),
      link('go', 'View Details', 'monitor/tunnels'),
    )}${card(
      'WAN Edge Health',
      donut(
        [
          ['Reachable', up.length, 'ok'],
          ['Unreachable', E.length - up.length, 'ko'],
        ],
        E.length,
        'WAN Edges',
      ),
      link('go', 'View Details', 'monitor/devices'),
    )}</div>
    ${card('Transport Health', transport())}<div class="sp-grid two">${card('Tunnels to watch', bad.length ? `<ul class="sp-list">${bad.map(t => `<li><div><b>${esc(t.name)}</b><small>Loss ${t.b.loss} % · Latency ${t.b.lat} ms · Jitter ${t.b.jit} ms</small></div>${chip(t.st === 'Down' ? 'Down' : grade(t.q))}</li>`).join('')}</ul>` : empty('No degraded tunnel', 'Tous les tunnels respectent les seuils.'))}${card(
      'Top Alarms',
      L.st.mgr.alarms.length
        ? `<ul class="sp-list">${L.st.mgr.alarms
            .slice(0, 5)
            .map(a => `<li><div><b>${esc(a.type)}</b><small>${esc(a.dev)} · ${esc(a.msg)}</small></div>${chip(a.sev)}</li>`)
            .join('')}</ul>`
        : empty('No active alarms', "Rien à signaler depuis l'ouverture de la console."),
      link('go', 'View All', 'monitor/logs'),
    )}</div>`
      );
    };
    P['monitor/devices'] = () => {
      const rows = [
          ...NS.edgesOf(L).map(e => ({
            n: e.name,
            h: hostName(e),
            m: e.model,
            s: edgeSite(e),
            sys: leaf(e.cfg.system, 'system-ip') || '—',
            r: reach(L, e) ? 'Reachable' : 'Unreachable',
            c: L.c.ctl[e.name].conns.filter(c => c.state === 'up' && c.type === 'vsmart').length,
            cx: 2 * L.c.ctl[e.name].T.filter(t => t.max).length,
            b: L.c.bfd[e.name].filter(b => b.up).length,
            bt: L.c.bfd[e.name].length,
            v: '17.09.04a',
            role: 'WAN Edge',
          })),
          ...Object.entries(CTRL).map(([k, c]) => ({
            n: null,
            h: k,
            m: c.role,
            s: c.site,
            sys: c.sys,
            r: 'Reachable',
            c: '—',
            cx: '',
            b: '—',
            bt: '',
            v: '20.9.4',
            role: c.role,
          })),
        ],
        f = V.tab.dev || 'all',
        l = rows.filter(r => f === 'all' || (f === 'edge') === !!r.n);
      return (
        head('Devices', '', 'Clique un WAN Edge pour ouvrir sa fiche.') +
        tabs(
          'tab',
          [
            ['dev|all', 'All'],
            ['dev|edge', 'WAN Edges'],
            ['dev|ctl', 'Controllers'],
          ],
          'dev|' + f,
        ) +
        table(
          'dev',
          [
            { t: 'Hostname', v: r => r.h, h: r => (r.n ? link('go', r.h, `monitor/devices/${r.n}/system`) : `<b>${esc(r.h)}</b>`) },
            { t: 'Device Model', v: r => r.m },
            { t: 'Site Name', v: r => siteName(r.s) },
            { t: 'System IP', v: r => r.sys, h: r => `<code>${esc(r.sys)}</code>` },
            { t: 'Reachability', v: r => r.r, h: r => chip(r.r) },
            { t: 'Control', v: r => r.c, h: r => (r.n ? `<span class="${r.c === r.cx ? '' : 'sp-bad'}">${r.c}/${r.cx}</span>` : '—') },
            { t: 'BFD', v: r => r.b, h: r => (r.n ? `<span class="${r.b === r.bt && r.bt ? '' : 'sp-bad'}">${r.b}/${r.bt}</span>` : '—') },
            { t: 'Version', v: r => r.v },
          ],
          l,
          { label: 'Équipements' },
        )
      );
    };
    const DT = [
      ['system', 'System Status'],
      ['interface', 'Interface'],
      ['control', 'Control Connections'],
      ['tunnel', 'Tunnel'],
      ['routing', 'OMP Routes'],
      ['events', 'Events'],
      ['troubleshooting', 'Troubleshooting'],
      ['realtime', 'Real Time'],
    ];
    function device(n, tab) {
      const e = L.st.edges[n];
      if (!e) return empty('Device not found', "Cet équipement n'existe pas.");
      const c = L.c.ctl[n],
        ok = reach(L, e),
        B = L.c.bfd[n];
      const hd =
          `<button type="button" class="sp-back" data-act="go" data-v="monitor/devices">${ic('chev')}Devices</button><div class="sp-dev">${ic('router')}<div><h2>${esc(hostName(e))}</h2><p>${esc(leaf(e.cfg.system, 'system-ip') || 'no system-ip')} · ${esc(siteName(edgeSite(e)))} · ${esc(e.model)}</p></div>${chip(ok ? 'Reachable' : 'Unreachable')}</div>` +
          `<div class="sp-dgrid"><nav class="sp-dnav" aria-label="Rubriques de l'équipement">${DT.map(([k, t]) => `<button type="button" data-act="go" data-v="monitor/devices/${n}/${k}"${k === tab ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</nav><div class="sp-dbody">`,
        ft = '</div></div>';
      if (tab === 'system')
        return (
          hd +
          `<div class="sp-grid two">${card(
            'Device',
            kv([
              ['Chassis Number', `<code>${esc(e.chassis)}</code>`],
              ['Serial Number', `<code>${esc(e.serial)}</code>`],
              ['Organization Name', esc(leaf(e.cfg.system, 'organization-name') || '—')],
              ['vBond', esc(leaf(e.cfg.system, 'vbond') || '—')],
              ['Configuration', e.managed ? `vManage · ${esc(e.managed)}` : 'CLI'],
              ['Software Version', '17.09.04a'],
            ]),
          )}${card(
            'Overlay',
            kv([
              ['Control Connections', `${c.conns.filter(x => x.state === 'up').length} up`],
              ['OMP Peers', `${L.c.omp[n].length} / ${CTLS.length}`],
              ['TLOCs advertised', L.c.tl[n].map(t => `<code>${t.color}</code>`).join(' ') || '—'],
              ['BFD Sessions', `${B.filter(b => b.up).length} / ${B.length} up`],
              [
                'Service VPNs',
                NS.vrfs(e)
                  .map(v => `${v} ${VPNS[v] || ''}`)
                  .join(', ') || '—',
              ],
            ]),
          )}</div>` +
          (ok
            ? ''
            : note(
                'Équipement injoignable : vManage ne peut ni le superviser ni lui pousser une configuration. Les tunnels déjà montés, eux, ne dépendent pas de cette connexion.',
                'wa',
              )) +
          ft
        );
      if (tab === 'interface')
        return (
          hd +
          table(
            'if',
            [
              { t: 'Interface', v: i => i.name },
              { t: 'VPN', v: i => i.vrf || 0, h: i => `${i.vrf || 0} <small>${VPNS[i.vrf || 0] || ''}</small>` },
              { t: 'IPv4 Address', v: i => (i.ip != null ? NS.n2ip(i.ip) + '/' + i.len : '—') },
              { t: 'Admin Status', v: i => (i.adm ? 'Up' : 'Down'), h: i => chip(i.adm ? 'Up' : 'Down') },
              { t: 'Oper Status', v: i => (i.up ? 'Up' : 'Down'), h: i => chip(i.up ? 'Up' : 'Down') },
              { t: 'Description', v: i => i.desc || '' },
            ],
            NS.ifNames(e).map(x => NS.ifInfo(e, x)),
            { label: 'Interfaces' },
          ) +
          ft
        );
      if (tab === 'control') {
        const exp = c.T.filter(t => t.max).length * 2;
        return (
          hd +
          `<div class="sp-ctl"><svg viewBox="0 0 560 170" role="img" aria-label="Connexions de contrôle">${[
            ['vbond', 'vBond', 34],
            ['vsmart', 'vSmarts', 84],
            ['vmanage', 'vManage', 134],
          ]
            .map(([t, lb, y]) => {
              const u = c.conns.filter(x => x.type === t && x.state === 'up').length,
                f = c.conns.some(x => x.type === t && x.state !== 'up'),
                z = t === 'vbond' ? (f ? 'ko' : 'tr') : u ? 'ok' : 'ko';
              return `<line x1="160" y1="85" x2="370" y2="${y}" class="${z}"/><rect x="370" y="${y - 19}" width="170" height="38" rx="8"/><text x="386" y="${y - 1}">${lb}</text><text x="386" y="${y + 13}" class="s">${t === 'vbond' ? (f ? "échec d'authentification" : 'connexion de passage') : t === 'vsmart' ? `${u} / ${exp} up` : `${u} / 1 up`}</text>`;
            })
            .join(
              '',
            )}<rect x="20" y="60" width="140" height="50" rx="8"/><text x="36" y="82">${esc(hostName(e))}</text><text x="36" y="98" class="s">${c.T.map(t => t.color).join(', ') || 'aucune TLOC'}</text></svg></div>` +
          table(
            'cc',
            [
              { t: 'Peer Type', v: r => r.type },
              { t: 'Peer System IP', v: r => r.sys },
              { t: 'Protocol', v: () => 'dtls' },
              { t: 'Public IP', v: r => r.pub },
              { t: 'Local Color', v: r => r.color },
              { t: 'State', v: r => r.state, h: r => chip(r.state, r.state === 'up' ? 'ok' : 'ko') },
              { t: 'Uptime', v: r => (r.state === 'up' ? dur(NS.since(L, `c|${n}|${r.id}|${r.color}`)) : '—') },
            ],
            c.conns,
            { label: 'Connexions de contrôle', none: 'No control connections' },
          ) +
          ft
        );
      }
      if (tab === 'tunnel')
        return (
          hd +
          tunnelTable(
            tunnels(L).filter(t => t.e === e),
            'tun-' + n,
          ) +
          ft
        );
      if (tab === 'routing') return hd + routing(e) + ft;
      if (tab === 'events') return hd + table('evd', [{ t: 'Event', v: m => m }], e.log.slice().reverse(), { label: 'Événements', none: 'No events' }) + ft;
      if (tab === 'troubleshooting') return hd + trouble(e) + ft;
      const o = RT.find(r => r[0] === V.rt);
      return (
        hd +
        `<div class="sp-rt">${sel(
          'rt',
          'Device Options',
          RT.map(r => r[0]),
          V.rt,
          { live: 'rt', none: 'Search or select a command' },
        )}${o ? `<p class="sp-eq">Équivalent au terminal : <code>${esc(o[1])}</code></p>` : ''}</div>` +
        (!ok
          ? note('vManage ne joint pas cet équipement : le temps réel est indisponible. Il reste le terminal, sur place ou par un accès hors bande.', 'wa')
          : o
            ? pre(NS.show(L, n, o[1]))
            : empty('Select a device option', 'Choisis une vue : la console interroge le routeur en direct.')) +
        ft
      );
    }
    function trouble(e) {
      const s = V.sim,
        ifs = NS.vrfs(e),
        t = V.trouble;
      let r = '';
      if (V.simOut && V.simOut.n === e.name && V.simOut.k === t) r = V.simOut.h;
      return (
        tabs(
          'trouble',
          [
            ['flow', 'Simulate Flows'],
            ['ping', 'Ping'],
            ['trace', 'Trace Route'],
          ],
          t,
        ) +
        `<form class="sp-form" data-form="trouble" data-v="${e.name}"><div class="sp-fg">${sel(
          'vpn',
          'VPN',
          ifs.map(v => [v, `VPN - ${v} (${VPNS[v] || ''})`]),
          s.vpn ?? ifs[0],
          { req: 1 },
        )}${fld('dst', 'Destination IP', s.dst ?? '', { req: 1, ph: '10.1.10.10' })}${t === 'flow' ? sel('app', 'Application', APPS, s.app || '') + fld('dscp', 'DSCP', s.dscp || '', { ph: '0-63' }) + `<label class="sp-ck"><input type="checkbox" name="all"${s.all ? ' checked' : ''}>All Paths</label>` : ''}</div>${V.err.trouble ? note(esc(V.err.trouble), 'wa') : ''}<div><button class="sp-btn pri" type="submit"><span>${t === 'flow' ? 'Simulate' : t === 'ping' ? 'Ping' : 'Start'}</span></button></div></form>${r}`
      );
    }
    const BAD = {
      noroute: 'Aucune route vers cette destination dans cette VPN.',
      notunnel: 'Une route existe, mais aucun tunnel utilisable.',
      noreturn: 'Le voisin du LAN ne connaît pas la route de retour.',
      loop: 'Le paquet tourne entre deux routeurs.',
      ttl: 'Le paquet tourne en rond.',
      strict: 'Aucun tunnel autorisé par les politiques ne respecte la SLA, et la règle est « strict ».',
      restrict: 'Aucune des colors imposées par la data policy ne mène à la destination, et la règle est « restrict ».',
      static: "La route par défaut mène hors de l'overlay.",
      acl: "Une ACL localisée l'a jeté.",
      data: "La data policy l'a jeté.",
      nat: 'La data policy impose la sortie Internet locale, sans repli, et aucune interface NAT ne répond.',
      natpriv: "Une adresse privée est sortie vers Internet : personne n'y répondra.",
      tloc: 'La data policy impose une TLOC vers laquelle aucun tunnel ne monte.',
      service: 'Le service demandé est absent, et la règle est « restrict ».',
      null: 'La route mène à Null0.',
    };
    const STEP = { 'acl-in': 'ACL, entrée', aar: 'App-route policy', data: 'Data policy', 'acl-out': 'ACL, sortie' };
    function flowOut(e, s) {
      const d = NS.addr(s.dst),
        own = NS.connected(e, s.vpn, d.f)[0],
        src = own && NS.astr({ f: d.f, n: own.p + (d.f === 6 ? 10n : 10) }),
        r = NS.path(L, e.name, +s.vpn, s.dst, { app: s.app, dscp: s.dscp, src }),
        lg = r.legs.find(l => l.tun),
        met = r.steps.length
          ? card(
              'Policies met, in order',
              `<ol class="sp-met">${r.steps.map(x => `<li class="${x.act === 'drop' ? 'ko' : ''}"><b>${esc(hostName(L.st.edges[x.at]))}</b><span>${STEP[x.k]}</span><code>${esc(x.pol)}</code><span>séquence ${esc(x.seq)}</span>${chip(x.act === 'drop' ? 'Drop' : 'Accept', x.act === 'drop' ? 'ko' : 'ok')}</li>`).join('')}</ol>`,
            )
          : note("Aucune data policy, aucune règle applicative, aucune ACL ne concerne ce flux : la table de routage décide seule.");
      if (r.dia) return note(`Sortie Internet locale (NAT, VPN 0) par <b>${esc(r.dia.join(', '))}</b>. Le paquet ne traverse aucun tunnel.${r.ok ? '' : ' ' + BAD[r.why]}`, r.ok ? 'in' : 'wa') + met;
      if (!lg)
        return (
          (r.ok
            ? note(`Destination locale ou sortie directe : ${r.nbr || r.legs.some(l => l.nbr) ? 'voisin du LAN' : r.out ? 'route statique' : 'réseau connecté'}. Aucun tunnel n'est emprunté.`)
            : note(`Next Hop: <b>Blackhole</b>. ${BAD[r.why] || ''}`, 'wa')) + met
        );
      const li = s.all ? lg.tun : [lg.use],
        NT = {
          preferred: 'La preferred color respecte la SLA : elle est choisie.',
          sla: 'La preferred color ne respecte pas la SLA : le flux prend un autre tunnel conforme.',
          nosla: 'Aucun tunnel ne respecte la SLA : tous restent utilisables.',
          backup: 'Aucun tunnel conforme : la couleur de secours est utilisée.',
          best: 'Aucun tunnel conforme : le meilleur du moment est choisi.',
          both: 'La data policy et la règle applicative demandent la même color, conforme.',
          datasla: 'La data policy impose sa color, et cette color respecte la SLA.',
          data: 'La data policy impose sa color. La SLA ne la confirme pas.',
          datafall: 'La color demandée par la data policy est absente : retour au routage.',
          service: `Le flux est détourné vers le service ${r.svcs.join(', ')}.`,
          tloc: 'La data policy impose la TLOC de destination, sans consulter la table de routage.',
          ECMP: 'Les tunnels équivalents se partagent le flux (ECMP).',
        };
      return `<div class="sp-flow">${r.hops.map((h, i) => `<div class="n">${ic('router')}<b>${esc(hostName(L.st.edges[h]))}</b><small>${esc(leaf(L.st.edges[h].cfg.system, 'system-ip'))}</small></div>${r.legs[i] ? `<div class="l">${!r.legs[i].tun ? `<span>${esc(r.legs[i].nbr)}<small>LAN</small></span>` : (i ? [r.legs[i].use] : li).map(b => `<span class="c-${b.a.color}">${b.a.color}<small>${b.loss} % · ${b.lat} ms</small></span>`).join('')}</div>` : ''}`).join('')}</div>${note(`${NT[lg.note] || ''}${r.svcs.length ? ` Service traversé : <b>${esc(r.svcs.join(', '))}</b>.` : ''} DSCP à l'arrivée : <b>${r.dscp}</b>.`)}${r.ok ? '' : note(`Le paquet n'arrive pas à destination : il s'arrête sur ${esc(r.at)}. ${BAD[r.why] || ''}`, 'wa')}${met}`;
    }
    // Santé par color : moyenne des tunnels actifs qui sortent par ce transport
    const transport = () => {
      const T = tunnels(L),
        C = [...new Set(T.map(t => t.b.a.color))].sort(),
        avg = (l, k) => (l.length ? Math.round((l.reduce((a, t) => a + t.b[k], 0) / l.length) * 10) / 10 : '—');
      return C.length
        ? `<table class="sp-mini"><thead><tr><th>Color</th><th>Up</th><th>Loss (%)</th><th>Latency (ms)</th><th>Jitter (ms)</th><th>Quality</th></tr></thead><tbody>${C.map(
            c => {
              const l = T.filter(t => t.b.a.color === c),
                u = l.filter(t => t.b.up),
                w = u.length ? Math.min(...u.map(t => t.q)) : 0;
              return `<tr><td><b>${c}</b></td><td>${u.length} / ${l.length}</td><td>${avg(u, 'loss')}</td><td>${avg(u, 'lat')}</td><td>${avg(u, 'jit')}</td><td>${chip(u.length ? grade(w) : 'Down')}</td></tr>`;
            },
          ).join('')}</tbody></table>`
        : empty('No transport', "Aucun tunnel dans l'overlay.");
    };
    // Chaque SLA class confrontée aux mesures du moment
    const slaNow = () => {
      const S = Object.entries(L.st.mgr.sla),
        T = tunnels(L).filter(t => t.b.up && edgeSite(t.e) !== 100);
      if (!S.length || !T.length) return '';
      return card(
        'SLA compliance now',
        `<div class="sp-scroll" tabindex="0" role="region" aria-label="Respect des SLA"><table class="sp-mx"><thead><tr><th scope="col">Tunnel</th>${S.map(([n]) => `<th scope="col">${esc(n)}</th>`).join('')}</tr></thead><tbody>${T.map(
          t =>
            `<tr><th scope="row">${esc(t.name)}</th>${S.map(([, c]) => {
              const f = [
                ['loss', 'loss', 'pertes'],
                ['latency', 'lat', 'latence'],
                ['jitter', 'jit', 'gigue'],
              ]
                .filter(([k, m]) => c[k] !== '' && c[k] != null && t.b[m] > +c[k])
                .map(x => x[2]);
              return `<td class="${f.length ? 'ko' : 'ok'}">${f.length ? f.join(', ') : 'conforme'}</td>`;
            }).join('')}</tr>`,
        ).join('')}</tbody></table></div>`,
      );
    };
    const tunnelTable = (T, id) => {
      const S = T.filter(t => V.sel.has(t.id)),
        l = S.length ? S : T.filter(t => t.b.up).slice(0, 4),
        K = { loss: 'Loss (%)', lat: 'Latency (ms)', jit: 'Jitter (ms)' };
      return (
        card(
          'Tunnel Statistics',
          `<div class="sp-seg" role="group" aria-label="Mesure affichée">${Object.entries(K)
            .map(([k, t]) => btn('metric', t, { v: k, pressed: V.metric === k }))
            .join('')}</div>${
            l.length
              ? chart(l.slice(0, 4), V.metric, K[V.metric]) +
                `<ul class="sp-lgd">${l
                  .slice(0, 4)
                  .map((t, i) => `<li><i class="s${i}"></i>${esc(t.name)}</li>`)
                  .join('')}</ul>`
              : empty('No tunnel is up', 'Aucune mesure sans tunnel actif.')
          }`,
        ) +
        table(
          id,
          [
            { t: '', h: t => `<input type="checkbox" data-pick="${esc(t.id)}"${V.sel.has(t.id) ? ' checked' : ''} aria-label="Afficher ${esc(t.name)} dans le graphe">` },
            { t: 'Tunnel Endpoints', v: t => t.name, h: t => `<b>${esc(t.name)}</b>` },
            { t: 'State', v: t => t.st, h: t => chip(t.st) },
            { t: 'Quality', v: t => t.q, h: t => (t.b.up ? chip(grade(t.q)) + ` ${t.q}` : '—') },
            { t: 'Loss (%)', v: t => t.b.loss },
            { t: 'Latency (ms)', v: t => (t.b.up ? t.b.lat : '—') },
            { t: 'Jitter (ms)', v: t => (t.b.up ? t.b.jit : '—') },
            { t: 'Protocol', v: t => t.b.enc.toUpperCase() },
          ],
          T,
          { label: 'Tunnels', none: 'No tunnels' },
        )
      );
    };
    P['monitor/tunnels'] = () => head('Tunnels', '', 'Mesures BFD, vues par chaque extrémité. Coche des lignes pour les comparer.') + tunnelTable(tunnels(L), 'tun');
    P['monitor/vpn'] = () => {
      const v = V.tab.vpn || '10',
        rows = NS.edgesOf(L).flatMap(e => (L.c.rib[e.name][v] || []).map(r => ({ e, r })));
      return (
        head('VPN') +
        tabs(
          'tab',
          ['10', '20', '30', '40'].map(x => ['vpn|' + x, `VPN ${x} · ${VPNS[x]}`]),
          'vpn|' + v,
        ) +
        card('Connectivity', matrix(v)) +
        table(
          'vpn',
          [
            { t: 'Device', v: x => hostName(x.e) },
            { t: 'Prefix', v: x => pfx(x.r.p, x.r.len), h: x => `<code>${pfx(x.r.p, x.r.len)}</code>` },
            { t: 'Protocol', v: x => ({ C: 'connected', S: 'static', m: 'omp', B: 'bgp', O: 'ospf', n: 'nat-dia' })[x.r.code] },
            { t: 'Next Hop', v: x => (x.r.nhs ? [...new Set(x.r.nhs.map(h => h.sys))].join(', ') : x.r.nh || x.r.ifn) },
            { t: 'Colors', v: x => (x.r.nhs ? [...new Set(x.r.nhs.map(h => h.color))].join(', ') : '') },
          ],
          rows,
          { label: 'Routes par VPN', none: 'This VPN is not configured on any device' },
        )
      );
    };
    P['monitor/logs'] = () => {
      const t = V.tab.log || 'alarms',
        M = L.st.mgr;
      return (
        head('Logs') +
        tabs(
          'tab',
          [
            ['log|alarms', 'Alarms'],
            ['log|events', 'Events'],
            ['log|audit', 'Audit Log'],
          ],
          'log|' + t,
        ) +
        (t === 'alarms'
          ? table(
              'al',
              [
                { t: 'Severity', v: a => a.sev, h: a => chip(a.sev) },
                { t: 'Type', v: a => a.type },
                { t: 'Device', v: a => a.dev },
                { t: 'Message', v: a => a.msg },
                { t: 'Date', v: a => a.t, h: a => when(a.t) },
              ],
              M.alarms,
              { none: 'No alarms', label: 'Alarmes' },
            )
          : t === 'audit'
            ? table(
                'au',
                [
                  { t: 'Timestamp', v: a => a.t, h: a => when(a.t) },
                  { t: 'User', v: a => a.user },
                  { t: 'Module', v: a => a.module },
                  { t: 'Message', v: a => a.msg },
                ],
                M.audit,
                { none: 'No audit log', noneD: 'Chaque changement fait dans la console sera journalisé ici.', label: "Journal d'audit" },
              )
            : table(
                'ev',
                [
                  { t: 'Hostname', v: x => x.h },
                  { t: 'Event', v: x => x.m },
                ],
                NS.edgesOf(L).flatMap(e =>
                  e.log
                    .slice()
                    .reverse()
                    .map(m => ({ h: hostName(e), m })),
                ),
                { none: 'No events', label: 'Événements' },
              ))
      );
    };

    // ---------------------------------------------------------- Configuration : hiérarchie, équipements, certificats
    P['configuration/network-hierarchy'] = () => {
      const by = {};
      for (const e of NS.edgesOf(L)) (by[edgeSite(e)] ||= []).push(e);
      return (
        head('Network Hierarchy', '', "Le site-id regroupe les routeurs d'un même lieu : ils n'établissent pas de tunnel entre eux.") +
        `<ul class="sp-tree"><li><div>${ic('globe')}<b>Global</b></div><ul>${Object.entries(by)
          .map(
            ([s, l]) =>
              `<li><div>${ic('site')}<b>${esc(siteName(+s))}</b><small>Site ID ${s}</small></div><ul>${l.map(e => `<li><div>${ic('router')}${link('go', hostName(e), `monitor/devices/${e.name}/system`)}<small>${esc(leaf(e.cfg.system, 'system-ip') || '')}</small></div></li>`).join('')}</ul></li>`,
          )
          .join('')}<li><div>${ic('site')}<b>${esc(siteName(1000))}</b><small>Site ID 1000</small></div><ul>${Object.entries(CTRL)
          .map(([k, c]) => `<li><div>${ic('config')}<b>${k}</b><small>${c.role} · ${c.sys}</small></div></li>`)
          .join('')}</ul></li></ul></li></ul>`
      );
    };
    const eOf = k => NS.dev(L, k.chassis);
    P['configuration/devices'] = () => {
      const t = V.tab.cd || 'edge';
      return (
        head(
          'Devices',
          t === 'edge'
            ? btn('noop', 'Upload WAN Edge List', { v: 'La liste vient du portail Plug and Play : elle est déjà chargée dans cette simulation.' }) +
                btn('noop', 'Sync Smart Account', { v: 'Synchronisation simulée : aucun nouvel équipement.' })
            : '',
        ) +
        tabs(
          'tab',
          [
            ['cd|edge', 'WAN Edge List'],
            ['cd|ctl', 'Controllers'],
          ],
          'cd|' + t,
        ) +
        (t === 'edge'
          ? table(
              'cde',
              [
                { t: 'State', v: k => k.valid, h: k => chip({ valid: 'Valid', staging: 'Staging', invalid: 'Invalid' }[k.valid]) },
                { t: 'Device Model', v: k => k.model },
                { t: 'Chassis Number', v: k => k.chassis, h: k => `<code>${esc(k.chassis)}</code>` },
                { t: 'Serial No./Token', v: k => k.serial, h: k => `<code>${esc(k.serial)}</code>` },
                { t: 'Hostname', v: k => k.host || '—' },
                { t: 'Mode', v: () => 'CLI' },
                {
                  t: 'Actions',
                  h: k =>
                    menu('cd' + k.chassis, [
                      ['runcfg', 'Running Configuration', k.chassis, !eOf(k)],
                      ['bringup', 'Device Bring Up', k.chassis, !eOf(k)],
                    ]),
                },
              ],
              L.st.mgr.list,
              { label: 'WAN Edge List' },
            )
          : table(
              'cdc',
              [
                { t: 'Controller Type', v: x => x[1].role },
                { t: 'Hostname', v: x => x[0] },
                { t: 'System IP', v: x => x[1].sys },
                { t: 'Site ID', v: x => x[1].site },
                { t: 'Mode', v: x => (L.st.ctl[x[0]] ? (L.st.ctl[x[0]].managed ? 'vManage' : 'CLI') : '—') },
                { t: 'Assigned Template', v: x => (L.st.ctl[x[0]] || {}).managed || '—' },
                { t: 'Certificate Status', v: () => 'Installed', h: () => chip('Installed') },
              ],
              Object.entries(CTRL),
              { label: 'Controllers' },
            ))
      );
    };
    P['configuration/certificates'] = () => {
      const t = V.tab.ce || 'edge',
        sync = NS.synced(L);
      return (
        head('Certificates', t === 'edge' ? btn('send', 'Send to Controllers', { k: 'pri', ic: 'send' }) : '') +
        tabs(
          'tab',
          [
            ['ce|edge', 'WAN Edge List'],
            ['ce|ctl', 'Controllers'],
          ],
          'ce|' + t,
        ) +
        (t === 'edge'
          ? (sync ? '' : note('Des validités ont changé ici mais pas chez les contrôleurs. Clique <b>Send to Controllers</b> pour les appliquer.', 'wa')) +
            table(
              'cee',
              [
                { t: 'State', v: k => k.valid, h: k => chip(k.serial ? 'Installed' : 'Not Installed') },
                { t: 'Hostname', v: k => k.host || '—', h: k => `<b>${esc(k.host || '—')}</b>` },
                { t: 'Chassis Number', v: k => k.chassis, h: k => `<code>${esc(k.chassis)}</code>` },
                { t: 'Serial No./Token', v: k => k.serial, h: k => `<code>${esc(k.serial)}</code>` },
                {
                  t: 'Known by controllers',
                  v: k => L.st.mgr.pushed[k.chassis] || 'none',
                  h: k => {
                    const p = L.st.mgr.pushed[k.chassis];
                    return chip(p === k.valid ? 'In Sync' : 'Out of Sync');
                  },
                },
                {
                  t: 'Validate',
                  v: k => k.valid,
                  h: k =>
                    `<div class="sp-seg v" role="group" aria-label="Validité de ${esc(k.host || k.chassis)}">${['invalid', 'staging', 'valid'].map(s => `<button type="button" class="${s}" data-act="validity" data-v="${esc(k.chassis)}|${s}" aria-pressed="${k.valid === s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div>`,
                },
              ],
              L.st.mgr.list,
              { label: 'Certificats des WAN Edges' },
            )
          : table(
              'cec',
              [
                { t: 'Operation Status', v: () => 'vBond Updated' },
                { t: 'Controller Type', v: x => x[1].role },
                { t: 'Hostname', v: x => x[0] },
                { t: 'System IP', v: x => x[1].sys },
                { t: 'Expiration Date', v: () => '14 Jan 2027' },
                { t: 'Certificate Serial', v: x => NS.hash(x[0]).toString(16).toUpperCase(), h: x => `<code>${NS.hash(x[0]).toString(16).toUpperCase()}</code>` },
              ],
              Object.entries(CTRL),
              { label: 'Certificats des contrôleurs' },
            ))
      );
    };

    // ---------------------------------------------------------- Configuration : templates (seuls les vSmarts en ont un dans ce cours)
    const stepper = (S, i) =>
      `<ol class="sp-steps">${S.map((s, k) => `<li class="${k < i ? 'done' : k === i ? 'on' : ''}"${k === i ? ' aria-current="step"' : ''}><i>${k < i ? ic('check') : k + 1}</i><span>${esc(s)}</span></li>`).join('')}</ol>`;
    P['configuration/templates'] = () => {
      const on = CTLS.filter(k => L.st.ctl[k].managed);
      return (
        head('Templates', '', "Les WAN Edges de ce cours restent en CLI : leurs politiques localisées s'écrivent au terminal. Les templates eux-mêmes sont vus dans le cours précédent.") +
        table(
          'tpl',
          [
            { t: 'Name', v: x => x.n, h: x => `<b>${esc(x.n)}</b>` },
            { t: 'Type', v: () => 'CLI' },
            { t: 'Device Model', v: () => 'vSmart' },
            { t: 'Devices Attached', v: x => x.l.length, h: x => esc(x.l.join(', ')) },
            { t: 'Device Status', v: () => 'In Sync', h: () => chip('In Sync') },
          ],
          on.length ? [{ n: L.st.ctl[on[0]].managed, l: on }] : [],
          { nosearch: 1, label: 'Device templates', none: 'No device template', noneD: 'Les vSmarts sont en CLI : une politique centralisée doit être écrite sur chacun, au terminal.' },
        ) +
        (on.length ? note("Un template attaché aux vSmarts est la condition pour qu'<b>Activate</b> fonctionne : c'est vManage qui écrit alors sur les deux.") : '')
      );
    };

    // ---------------------------------------------------------- Configuration : politiques centralisées, localisées et listes
    P['configuration/policies'] = () => {
      if (V.wiz) return wizard();
      const t = V.tab.po || 'central',
        M = L.st.mgr;
      return (
        head('Policies', t === 'central' ? btn('padd', 'Add Policy', { k: 'pri', ic: 'plus' }) : '') +
        tabs(
          'tab',
          [
            ['po|central', 'Centralized Policy'],
            ['po|local', 'Localized Policy'],
            ['po|lists', 'Lists'],
          ],
          'po|' + t,
        ) +
        (t === 'central'
          ? (CTLS.some(k => !L.st.ctl[k].managed)
              ? note("Les vSmarts sont en mode CLI : vManage ne peut pas leur pousser de politique tant qu'aucun template ne leur est attaché. Ce qu'ils appliquent vraiment se lit ci-dessous.", 'wa')
              : '') +
            table(
              'po',
              [
                { t: 'Name', v: p => p.name, h: p => `<b>${esc(p.name)}</b>` },
                { t: 'Description', v: p => p.desc },
                { t: 'Type', v: () => 'UI Policy Builder' },
                { t: 'Activated', v: p => String(p.active), h: p => (p.active ? chip('Active') : '<span class="sp-mut">false</span>') },
                { t: 'Updated By', v: () => 'quentin' },
                { t: 'Last Updated', v: p => p.t, h: p => when(p.t) },
                {
                  t: 'Actions',
                  h: p =>
                    menu('po' + p.name, [
                      ['pview', 'Preview', p.name],
                      ['pcopy', 'Copy', p.name],
                      ['pedit', 'Edit', p.name],
                      ['pact', p.active ? 'Deactivate' : 'Activate', p.name],
                      ['pdel', 'Delete', p.name, p.active],
                    ]),
                },
              ],
              M.policies,
              { label: 'Politiques centralisées', none: 'No centralized policy', noneD: 'Aucune politique écrite dans vManage.' },
            ) +
            card('Applied by the vSmarts', appliedTable())
          : t === 'local'
            ? localView()
            : lists())
      );
    };
    // Ce que chaque vSmart applique, site par site : la vérité, quelle que soit la façon dont c'est arrivé
    function appliedTable() {
      const S = [...new Set(NS.edgesOf(L).map(edgeSite))].sort((a, b) => a - b),
        two_ = CTLS.map(k => L.st.ctl[k].cfg),
        rows = S.map(s => {
          const f = P_ => ({
            i: (NS.policyOf(P_, s, 'in') || [''])[0],
            o: (NS.policyOf(P_, s, 'out') || [''])[0],
            d: NS.applied(P_, s, 'data-policy').join(', '),
            a: NS.applied(P_, s, 'app-route-policy').join(', '),
            m: NS.applied(P_, s, 'vpn-membership').join(', '),
          });
          const [a, b] = two_.map(f);
          return { s, ...a, same: JSON.stringify(a) === JSON.stringify(b) };
        });
      return table(
        'poa',
        [
          { t: 'Site', v: r => siteName(r.s) },
          { t: 'Control in', v: r => r.i || '—' },
          { t: 'Control out', v: r => r.o || '—' },
          { t: 'Data policy', v: r => r.d || '—' },
          { t: 'App-route policy', v: r => r.a || '—' },
          { t: 'VPN membership', v: r => r.m || '—' },
          { t: 'vsmart01 = vsmart02', v: r => (r.same ? 'yes' : 'no'), h: r => chip(r.same ? 'Identical' : 'Different', r.same ? 'ok' : 'ko') },
        ],
        rows,
        { nosearch: 1, label: 'Politiques appliquées par site' },
      );
    }
    // Politiques localisées lues dans la configuration de chaque WAN Edge
    function localView() {
      const rows = NS.edgesOf(L).flatMap(e => {
        const h = hostName(e),
          acl = ['access-list', 'ipv6 access-list'].flatMap(k =>
            subs(e.cfg.policy, k).map(([n, b]) => ({
              h,
              t: k === 'access-list' ? 'Access Control List' : 'Access Control List (IPv6)',
              n,
              q: NS.seqs(b).length,
              d: leaf(b, 'default-action') || 'drop (absente)',
              on:
                subs(e.cfg.sdwan, 'interface')
                  .flatMap(([i, x]) => NS.leaves(x, k).filter(z => z.startsWith(n + ' ')).map(z => `${i} ${z.split(' ')[1]}`))
                  .join(', ') || 'nowhere',
            })),
          ),
          rm = {};
        for (const [k] of subs(e.cfg, 'route-map')) (rm[k.split(' ')[0]] ||= []).push(k);
        const cfg = NS.text(NS.EDGE, e.cfg);
        return [
          ...acl,
          ...Object.entries(rm).map(([n, l]) => ({
            h,
            t: 'Route Policy',
            n,
            q: l.length,
            d: 'deny (implicite)',
            on:
              cfg
                .map(x => new RegExp(`^ +(?:neighbor (\\S+)|(redistribute \\S+).*) route-map ${n}(?: (in|out))?$`).exec(x))
                .filter(Boolean)
                .map(m => (m[1] ? `${m[1]} ${m[3]}` : m[2]))
                .join(', ') || 'nowhere',
          })),
        ];
      });
      return (
        note("Une politique <b>localisée</b> vit dans la configuration du routeur : elle ne passe pas par les vSmarts. Ici, les WAN Edges sont en CLI ; cette page lit leur configuration, elle ne la modifie pas.") +
        table(
          'pol',
          [
            { t: 'Device', v: r => r.h },
            { t: 'Type', v: r => r.t },
            { t: 'Name', v: r => r.n, h: r => `<b>${esc(r.n)}</b>` },
            { t: 'Sequences', v: r => r.q },
            { t: 'Default action', v: r => r.d },
            { t: 'Applied to', v: r => r.on, h: r => (r.on === 'nowhere' ? chip('Not applied', 'wa') : esc(r.on)) },
          ],
          rows,
          { label: 'Politiques localisées', none: 'No localized policy', noneD: 'Aucune ACL ni route-map sur les WAN Edges de cette mission.' },
        )
      );
    }
    const LT = [
      ['app', 'Application'],
      ['color', 'Color'],
      ['data', 'Data Prefix'],
      ['pfx', 'Prefix'],
      ['site', 'Site'],
      ['sla', 'SLA Class'],
      ['tloc', 'TLOC'],
      ['vpn', 'VPN'],
    ];
    // Champ de saisie de chaque type de liste : [libellé, exemple]
    const LF = {
      color: ['Select Color', 'mpls, biz-internet'],
      data: ['Add Data Prefix', '10.0.0.0/8, 172.16.0.0/12'],
      pfx: ['Add Prefix', '10.1.0.0/16 le 24'],
      site: ['Add Site', 'Example: 100 or 200 separated by commas or 1000-2000 by range'],
      tloc: ['Add TLOC', '10.255.0.1 color mpls encap ipsec preference 200'],
      vpn: ['Add VPN', 'Example: 100 or 200 separated by commas or 1000-2000 by range'],
    };
    function lists() {
      const k = V.gi,
        M = L.st.mgr,
        ed = V.led,
        R =
          k === 'sla'
            ? Object.entries(M.sla).map(([n, s]) => ({ n, e: `Loss ${s.loss || '—'} % · Latency ${s.latency || '—'} ms · Jitter ${s.jitter || '—'} ms` }))
            : Object.entries(M.lists[k]).map(([n, l]) => ({ n, e: l.join(', ') })),
        label = LT.find(x => x[0] === k)[1],
        body = () =>
          k === 'sla'
            ? fld('loss', 'Loss (%)', ed.loss, { ph: '0-100', err: V.err.loss }) +
              fld('latency', 'Latency (ms)', ed.latency, { ph: '1-1000', err: V.err.latency }) +
              fld('jitter', 'Jitter (ms)', ed.jitter, { ph: '1-1000', err: V.err.jitter })
            : k === 'app'
              ? `<fieldset class="sp-apps"><legend>Select Application</legend>${APPS.map(a => `<label class="sp-ck"><input type="checkbox" name="app" value="${a}"${(ed.val || []).includes(a) ? ' checked' : ''}>${a}</label>`).join('')}</fieldset>`
              : fld('val', LF[k][0], (ed.val || []).join(', '), { req: 1, ph: LF[k][1], err: V.err.val, help: k === 'data' ? 'Pour des paquets (data policy, ACL).' : k === 'pfx' ? 'Pour des routes (control policy). Longueur exacte, sauf avec « le ».' : k === 'tloc' ? 'Une TLOC par virgule.' : '' });
      const form = !ed
        ? ''
        : `<form class="sp-form sp-box" data-form="list"><div class="sp-fg">${fld('name', k === 'sla' ? 'SLA Class List Name' : `${label} List Name`, ed.name, { req: 1, err: V.err.name })}${body()}</div><div class="sp-foot">${btn('lcancel', 'Cancel')}<button type="submit" class="sp-btn pri"><span>${ed.edit ? 'Save' : 'Add'}</span></button></div></form>`;
      return `<div class="sp-gi"><nav aria-label="Types de listes">${LT.map(([i, t]) => `<button type="button" data-act="gi" data-v="${i}"${i === k ? ' aria-current="true"' : ''}>${t}</button>`).join('')}</nav><div>${btn('lnew', k === 'sla' ? 'New SLA Class List' : `New ${label} List`, { ic: 'plus' })}${form}${table(
        'li-' + k,
        [
          { t: 'Name', v: r => r.n, h: r => `<b>${esc(r.n)}</b>` },
          { t: k === 'sla' ? 'Criteria' : 'Entries', v: r => r.e },
          {
            t: 'Action',
            h: r =>
              `<div class="sp-row">${btn('ledit', '', { v: r.n, ic: 'edit', k: 'ico', label: 'Modifier ' + r.n })}${btn('ldel', '', { v: r.n, ic: 'trash', k: 'ico', label: 'Supprimer ' + r.n })}</div>`,
          },
        ],
        R,
        { nosearch: 1, label: 'Listes', none: 'No list', noneD: "Crée une liste pour pouvoir l'utiliser dans la politique." },
      )}${k === 'sla' ? slaNow() : ''}</div></div>`;
    }

    // ---------------------------------------------------------- éditeur de séquences, commun aux politiques de contrôle, de données et applicatives
    const ln = k => Object.keys(k === 'sla' ? L.st.mgr.sla : L.st.mgr.lists[k]);
    const SV = ['FW', 'IDS', 'IDP', 'netsvc1', 'netsvc2', 'netsvc3', 'netsvc4'];
    // [clé, libellé, type] ; types : « l:site » liste, « n:max » entier, « t » mot, « c » case, « o:a|b » choix
    const FLOWF = [
      ['app', 'Applications/Application Family List', 'l:app'],
      ['dscp', 'DSCP', 'n:63'],
      ['src', 'Source Data Prefix', 'l:data'],
      ['dst', 'Destination Data Prefix', 'l:data'],
      ['proto', 'Protocol', 'n:255'],
      ['dport', 'Destination Port', 'n:65535'],
    ];
    const SQ = {
      aar: {
        title: 'Application-Aware Routing Policy',
        match: () => FLOWF,
        act: () => [
          ['sla', 'SLA Class List', 'l:sla', 1],
          ['color', 'Preferred Color', 'o:' + COLORS.join('|')],
          ['mode', 'When SLA is not met', 'o:strict=Strict/Drop|best=Fallback to best path', 0, 'Load Balance'],
          ['backup', 'Backup SLA Preferred Color', 'o:' + COLORS.join('|')],
          ['count', 'Counter', 't'],
        ],
      },
      data: {
        title: 'Data Policy',
        match: () => FLOWF,
        act: s => [
          ['act', 'Action', 'o:accept=Accept|drop=Drop', 1],
          ['count', 'Counter', 't'],
          ...(s.act === 'drop'
            ? []
            : [
                ['nat', 'NAT VPN (VPN 0)', 'c'],
                ['fallback', 'NAT: Fallback', 'c'],
                ['setdscp', 'Set DSCP', 'n:63'],
                ['colors', 'Local TLOC: Color List', 't', 0, 'mpls biz-internet'],
                ['restrict', 'Local TLOC: Restrict', 'c'],
                ['tl', 'TLOC List', 'l:tloc'],
                ['setvpn', 'VPN', 'n:65530'],
                ['svc', 'Service Type', 'o:' + SV.join('|')],
                ['svcvpn', 'Service VPN', 'n:65530'],
              ]),
        ],
      },
      ctl: {
        title: 'Custom Control Policy',
        match: s =>
          s.on === 'tloc'
            ? [
                ['site', 'Site List', 'l:site'],
                ['color', 'Color List', 'l:color'],
                ['tloc', 'TLOC List', 'l:tloc'],
              ]
            : [
                ['site', 'Site List', 'l:site'],
                ['vpn', 'VPN List', 'l:vpn'],
                ['pfx', 'Prefix List', 'l:pfx'],
                ['color', 'Color List', 'l:color'],
                ['tloc', 'TLOC List', 'l:tloc'],
              ],
        act: s => [
          ['act', 'Action', 'o:accept=Accept|reject=Reject', 1],
          ...(s.act === 'reject'
            ? []
            : [
                ['pref', 'Preference', 'n:4294967295'],
                ...(s.on === 'tloc'
                  ? []
                  : [
                      ['tl', 'TLOC List', 'l:tloc'],
                      ['svc', 'Service Type', 'o:' + SV.join('|')],
                      ['svcvpn', 'Service VPN', 'n:65530'],
                      ['exp', 'Export To (VPN List)', 'l:vpn'],
                    ]),
              ]),
        ],
      },
    };
    const allF = (k, s) => [...SQ[k].match(s), ...SQ[k].act(s)];
    // Une séquence en deux textes : ce qu'elle reconnaît, ce qu'elle fait
    function seqText(k, s) {
      const say = l =>
        l
          .filter(([n]) => n !== 'act' && s[n] !== '' && s[n] != null && s[n] !== false)
          .map(([n, t, ty]) => (ty === 'c' ? t : `${t} : ${n === 'mode' ? { strict: 'Strict/Drop', best: 'Fallback to best path' }[s[n]] : s[n]}`))
          .join(' · ');
      return [(k === 'ctl' ? (s.on === 'tloc' ? 'TLOC · ' : 'Route · ') : '') + (say(SQ[k].match(s)) || 'Any'), [s.act ? s.act[0].toUpperCase() + s.act.slice(1) : '', say(SQ[k].act(s))].filter(Boolean).join(' · ')];
    }
    const seqField = (s, [n, t, ty, req, ph]) => {
      const e = V.err['q_' + n],
        v = s[n] ?? '';
      if (ty === 'c') return `<label class="sp-ck"><input type="checkbox" name="${n}"${v ? ' checked' : ''}>${esc(t)}</label>`;
      if (ty.startsWith('l:')) return sel(n, t, ln(ty.slice(2)), v, { req, err: e, none: ln(ty.slice(2)).length ? 'Select' : 'No list: create one in step 1' });
      if (ty.startsWith('o:'))
        return sel(
          n,
          t,
          ty
            .slice(2)
            .split('|')
            .map(x => (x.includes('=') ? x.split('=') : x)),
          v,
          { req, err: e, none: ph, live: n === 'act' ? 'seqact' : '' },
        );
      return fld(n, t, v, { req, err: e, ph: ph || (ty[0] === 'n' ? '0-' + ty.slice(2) : '') });
    };
    function ruleEditor(F) {
      const k = F.kind,
        q = F.sq,
        defs = k === 'aar' ? ln('sla') : k === 'data' ? [['accept', 'Accept'], ['drop', 'Drop']] : [['accept', 'Accept'], ['reject', 'Reject']];
      return `<div class="sp-box sp-rule"><h4>${F.edit ? 'Edit' : 'Add'} ${SQ[k].title}</h4><form class="sp-form" data-form="rule"><div class="sp-fg">${fld('name', 'Name', F.name, { req: 1, err: V.err.name })}${k === 'ctl' ? '' : sel('vpn', 'VPN List', ln('vpn'), F.vpn, { req: 1, err: V.err.vpn })}${sel('def', k === 'aar' ? 'Default Action · SLA Class List' : 'Default Action', defs, F.def, { req: k !== 'aar', none: k === 'aar' ? 'None' : 'Select', err: V.err.def })}</div></form><h5>Sequence Rules</h5>${V.err.seqs ? note(esc(V.err.seqs), 'wa') : ''}${
        F.seqs.length
          ? `<ol class="sp-seqs">${F.seqs
              .map((s, i) => {
                const [m, a] = seqText(k, s);
                return `<li${q && q.i === i ? ' class="on"' : ''}><b>${i * 10 + 1}</b><div><span><i>Match</i>${esc(m)}</span><span><i>Actions</i>${esc(a)}</span></div><div class="sp-row">${btn('squp', '↑', { v: i, k: 'ico', off: !i, label: 'Monter la séquence ' + (i * 10 + 1) })}${btn('sqedit', '', { v: i, ic: 'edit', k: 'ico', label: 'Modifier la séquence ' + (i * 10 + 1) })}${btn('sqdel', '', { v: i, ic: 'trash', k: 'ico', label: 'Supprimer la séquence ' + (i * 10 + 1) })}</div></li>`;
              })
              .join('')}</ol>`
          : `<p class="sp-p">Aucune séquence : tout le trafic reçoit l'action par défaut.</p>`
      }${
        q
          ? `<form class="sp-form sp-box in" data-form="seq"><h4>${q.i == null ? 'New Sequence Rule' : 'Sequence Rule ' + (q.i * 10 + 1)}</h4><h5>Match Conditions</h5><div class="sp-fg">${SQ[k]
              .match(q.f)
              .map(x => seqField(q.f, x))
              .join('')}</div><h5>Actions</h5><div class="sp-fg">${SQ[k]
              .act(q.f)
              .map(x => seqField(q.f, x))
              .join('')}</div><div class="sp-foot">${btn('sqcancel', 'Cancel')}<button type="submit" class="sp-btn pri"><span>Save Match And Actions</span></button></div></form>`
          : `<div class="sp-row">${k === 'ctl' ? btn('sqadd', 'Sequence Type: Route', { v: 'route', ic: 'plus' }) + btn('sqadd', 'Sequence Type: TLOC', { v: 'tloc', ic: 'plus' }) : btn('sqadd', 'Sequence Rule', { ic: 'plus' })}</div>`
      }<div class="sp-foot">${btn('rcancel', 'Cancel')}${btn('rsave', 'Save ' + SQ[k].title, { k: 'pri' })}</div></div>`;
    }
    const ruleTable = (k, rows) =>
      table(
        'wr' + k,
        [
          { t: 'Name', v: r => r.name, h: r => `<b>${esc(r.name)}</b>` },
          ...(k === 'ctl' ? [] : [{ t: 'VPN List', v: r => r.vpn }]),
          { t: 'Sequences', v: r => r.seqs.length, h: r => `<ol class="sp-sl">${r.seqs.map(s => `<li>${esc(seqText(k, s).join(' → '))}</li>`).join('')}</ol>` },
          { t: 'Default Action', v: r => r.def || 'none' },
          {
            t: 'Action',
            h: r =>
              `<div class="sp-row">${btn('redit', '', { v: k + '|' + r.name, ic: 'edit', k: 'ico', label: 'Modifier ' + r.name })}${btn('rdel', '', { v: k + '|' + r.name, ic: 'trash', k: 'ico', label: 'Supprimer ' + r.name })}</div>`,
          },
        ],
        rows,
        { nosearch: 1, label: SQ[k].title, none: { aar: 'No application-aware routing policy', data: 'No data policy', ctl: 'No custom control policy' }[k] },
      );
    const WS = ['Create Groups of Interest', 'Configure Topology and VPN Membership', 'Configure Traffic Rules', 'Apply Policies to Sites and VPNs'];
    const KIND = { hub: 'Hub-and-Spoke', mesh: 'Mesh', member: 'VPN Membership', custom: 'Custom Control (Route & TLOC)' };
    function wizard() {
      const w = V.wiz,
        D = w.def;
      let b = '';
      if (w.step === 0) b = lists();
      if (w.step === 1) {
        const t = w.tt || 'topo',
          T = D.topo.map((x, i) => ({ ...x, i })).filter(x => x.kind !== 'custom' && (x.kind === 'member') === (t === 'member')),
          F = w.form;
        const f = !F
          ? ''
          : `<form class="sp-form sp-box" data-form="topo"><h4>${{ hub: 'Add Hub-and-Spoke Policy', mesh: 'Add Mesh Policy', member: 'Add VPN Membership Policy' }[F.kind]}</h4><div class="sp-fg">${fld('name', F.kind === 'member' ? 'VPN Membership Policy Name' : 'Name', F.name, { req: 1, err: V.err.name })}${sel('vpn', 'VPN List', ln('vpn'), F.vpn, { req: 1, err: V.err.vpn })}${F.kind === 'hub' ? sel('hubs', 'Hub', ln('site'), F.hubs, { req: 1, err: V.err.hubs, none: 'Select a site list' }) + sel('spokes', 'Spokes', ln('site'), F.spokes, { req: 1, err: V.err.spokes, none: 'Select a site list' }) : sel('sites', F.kind === 'member' ? 'Site List' : 'Mesh Region · Site List', ln('site'), F.sites, { req: 1, err: V.err.sites })}</div><div class="sp-foot">${btn('tcancel', 'Cancel')}<button type="submit" class="sp-btn pri"><span>Save</span></button></div></form>`;
        b =
          tabs(
            'ttab',
            [
              ['topo', 'Topology'],
              ['member', 'VPN Membership'],
            ],
            t,
          ) +
          (F || w.rf
            ? ''
            : `<div class="sp-row">${t === 'topo' ? btn('tadd', 'Add Topology: Hub-and-Spoke', { v: 'hub', ic: 'plus' }) + btn('tadd', 'Add Topology: Mesh', { v: 'mesh', ic: 'plus' }) + btn('radd', 'Add Topology: Custom Control', { v: 'ctl', ic: 'plus' }) : btn('tadd', 'Add VPN Membership Policy', { v: 'member', ic: 'plus' })}</div>`) +
          f +
          (w.rf ? ruleEditor(w.rf) : '') +
          (t === 'topo' ? topoFig(T[0]) : '') +
          (T.length || t === 'member'
            ? table(
                'wt' + t,
                [
                  { t: 'Name', v: x => x.name, h: x => `<b>${esc(x.name)}</b>` },
                  { t: 'Type', v: x => KIND[x.kind] },
                  { t: 'VPN List', v: x => x.vpn },
                  { t: 'Sites', v: x => (x.kind === 'hub' ? `hub ${x.hubs} · spokes ${x.spokes}` : x.sites) },
                  { t: 'Action', h: x => btn('tdel', '', { v: x.i, ic: 'trash', k: 'ico', label: 'Supprimer ' + x.name }) },
                ],
                T,
                { nosearch: 1, label: 'Topologies', none: 'No VPN membership', noneD: 'Sans cette règle, chaque site reçoit les routes de toutes ses VPN.' },
              )
            : '') +
          (t === 'topo' ? ruleTable('ctl', D.topo.filter(x => x.kind === 'custom')) : '');
      }
      if (w.step === 2) {
        const t = w.rt || 'aar';
        b =
          tabs(
            'rtab',
            [
              ['aar', 'Application-Aware Routing'],
              ['data', 'Traffic Data'],
              ['cflowd', 'Cflowd'],
            ],
            t,
          ) +
          (t === 'cflowd'
            ? note("Cflowd exporte des statistiques de flux vers un collecteur, comme NetFlow. Aucune mission de ce cours ne s'en sert.")
            : (w.rf ? ruleEditor(w.rf) : `<div class="sp-row">${btn('radd', 'Add Policy', { v: t, ic: 'plus' })}</div>`) + ruleTable(t, D[t]));
      }
      if (w.step === 3) {
        const S = (n, l, v, o) => sel(n, l, ln('site'), v, { none: 'Select a site list', ...o });
        b = `<form class="sp-form" data-form="save">${(w.bad || []).map(x => note(esc(x), 'wa')).join('')}<div class="sp-fg">${fld('name', 'Policy Name', D.name, { req: 1 })}${fld('desc', 'Policy Description', D.desc)}</div>${card(
          'Topology',
          D.topo.length
            ? D.topo
                .map(
                  t =>
                    `<div class="sp-ap"><p><b>${esc(t.name)}</b><small>${KIND[t.kind]}</small></p>${t.kind === 'custom' ? S('in:' + t.name, 'Inbound Site List', t.in) + S('out:' + t.name, 'Outbound Site List', t.out) : `<span>${t.kind === 'member' ? 'Site List' : 'Outbound Site List'} : <b>${esc(t.spokes || t.sites)}</b></span>`}</div>`,
                )
                .join('')
            : '<p class="sp-p">No topology in this policy.</p>',
        )}${card(
          'Application-Aware Routing',
          D.aar.length ? D.aar.map(r => `<div class="sp-ap"><p><b>${esc(r.name)}</b><small>VPN List ${esc(r.vpn)}</small></p>${S('a:' + r.name, 'Site List', r.sites, { req: 1 })}</div>`).join('') : '<p class="sp-p">No application-aware routing policy.</p>',
        )}${card(
          'Traffic Data',
          D.data.length
            ? D.data
                .map(
                  r =>
                    `<div class="sp-ap"><p><b>${esc(r.name)}</b><small>VPN List ${esc(r.vpn)}</small></p>${sel(
                      'r:' + r.name,
                      'Direction',
                      [
                        ['from-service', 'From Service'],
                        ['from-tunnel', 'From Tunnel'],
                        ['all', 'All'],
                      ],
                      r.dir || '',
                      { req: 1 },
                    )}${S('d:' + r.name, 'Site List', r.sites, { req: 1 })}</div>`,
                )
                .join('')
            : '<p class="sp-p">No data policy.</p>',
        )}<div class="sp-foot">${btn('wback', 'Back')}${btn('wprev', 'Preview')}<button type="submit" class="sp-btn pri"><span>Save Policy</span></button></div></form>`;
      }
      return (
        head(w.edit ? `Centralized Policy > Edit > ${D.name}` : 'Centralized Policy > Add Policy', btn('wcancel', 'Cancel')) +
        stepper(WS, w.step) +
        b +
        (w.step < 3 ? `<div class="sp-foot">${w.step ? btn('wback', 'Back') : ''}${btn('wnext', 'Next', { k: 'pri' })}</div>` : '')
      );
    }
    function topoFig(t) {
      if (!t) return '';
      const S = L.st.mgr.lists.site,
        h = S[t.hubs] || [],
        s = S[t.kind === 'hub' ? t.spokes : t.sites] || [],
        X = i => 90 + i * (460 / Math.max(1, s.length - 1 || 1)),
        n = (x, y, l, k) => `<rect x="${x - 58}" y="${y - 17}" width="116" height="34" rx="8" class="${k}"/><text x="${x}" y="${y + 5}">${esc(l)}</text>`,
        nm = v => (SITES[v] ? `${SITES[v]} (${v})` : `Site ${v}`);
      return `<div class="sp-topo"><svg viewBox="0 0 640 190" role="img" aria-label="Topologie obtenue">${
        t.kind === 'hub'
          ? s.map((v, i) => `<line x1="320" y1="48" x2="${X(i)}" y2="146"/>`).join('') +
            n(320, 34, h.map(nm).join(', ') || 'Hub', 'hub') +
            s.map((v, i) => n(X(i), 152, nm(v), '')).join('')
          : s
              .map((v, i) =>
                s
                  .slice(i + 1)
                  .map((z, k) => `<path d="M${X(i)} 110 Q${(X(i) + X(i + 1 + k)) / 2} ${20 - k * 10} ${X(i + 1 + k)} 110"/>`)
                  .join(''),
              )
              .join('') + s.map((v, i) => n(X(i), 118, nm(v), '')).join('')
      }</svg></div>`;
    }

    // ---------------------------------------------------------- carte de l'overlay : tunnels par color et par état
    P['monitor/topology'] = () => {
      const f = V.tab.map || 'all',
        by = {};
      for (const e of NS.edgesOf(L)) (by[edgeSite(e)] ||= []).push(e);
      const S = Object.keys(by),
        n = S.length,
        C = [330, 190],
        R = [230, 130],
        pos = {};
      S.forEach((s, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        pos[s] = [C[0] + R[0] * Math.cos(a), C[1] + R[1] * Math.sin(a)];
      });
      const pair = {};
      for (const e of NS.edgesOf(L))
        for (const b of L.c.bfd[e.name]) {
          if (f !== 'all' && b.a.color !== f) continue;
          const k = [edgeSite(e), b.b.site].sort((x, y) => x - y).join('|') + '|' + b.a.color;
          const o = (pair[k] ||= { up: 0, n: 0, loss: 0 });
          o.n++;
          if (b.up) o.up++;
          o.loss = Math.max(o.loss, b.up ? b.loss : 0);
        }
      const off = { 'biz-internet': -9, mpls: 9, lte: 0 },
        colors = [...new Set(NS.edgesOf(L).flatMap(e => L.c.tl[e.name].map(t => t.color)))].sort(),
        pick = V.site && by[V.site] ? V.site : null;
      const lines = Object.entries(pair)
        .map(([k, o]) => {
          const [a, b, c] = k.split('|'),
            A = pos[a],
            B = pos[b];
          if (!A || !B || a === b) return '';
          const dx = B[0] - A[0],
            dy = B[1] - A[1],
            l = Math.hypot(dx, dy) || 1,
            q = off[c] ?? 0,
            ox = (-dy / l) * q,
            oy = (dx / l) * q,
            dim = pick && pick !== a && pick !== b;
          return `<line x1="${A[0] + ox}" y1="${A[1] + oy}" x2="${B[0] + ox}" y2="${B[1] + oy}" class="t ${o.up === o.n ? 'up' : o.up ? 'part' : 'down'} k-${c} ${dim ? 'dim' : ''}"><title>${esc(`${siteName(+a)} – ${siteName(+b)}, ${c} : ${o.up}/${o.n} sessions up`)}</title></line>`;
        })
        .join('');
      const nodes = S.map(
          s =>
            `<g class="n ${pick === s ? 'on' : ''}" data-act="site" data-v="${s}" tabindex="0" role="button" aria-label="Site ${s}"><rect x="${pos[s][0] - 62}" y="${pos[s][1] - 26}" width="124" height="52" rx="10"/><text x="${pos[s][0]}" y="${pos[s][1] - 4}">${esc(SITES[s] || 'Site ' + s)}</text><text x="${pos[s][0]}" y="${pos[s][1] + 14}" class="s">site ${s} · ${by[s].length} routeur${by[s].length > 1 ? 's' : ''}</text></g>`,
        ).join(''),
        T = tunnels(L).filter(t => (!pick || String(edgeSite(t.e)) === pick) && (f === 'all' || t.b.a.color === f));
      return (
        head('Topology', '', "La carte réelle des tunnels, telle que la politique active l'autorise. Clique un site pour l'isoler.") +
        `<div class="sp-seg" role="group" aria-label="Filtre par color">${['all', ...colors].map(c => btn('tab', c === 'all' ? 'All colors' : c, { v: 'map|' + c, pressed: f === c })).join('')}</div><div class="sp-map"><svg viewBox="0 0 660 380" role="group" aria-label="Carte des tunnels de l'overlay">${lines}${nodes}</svg></div><ul class="sp-lgd map"><li><i class="k1"></i>biz-internet</li><li><i class="k2"></i>mpls</li><li><i class="k3"></i>session down</li></ul>` +
        table(
          'map',
          [
            { t: 'Tunnel Endpoints', v: t => t.name, h: t => `<b>${esc(t.name)}</b>` },
            { t: 'State', v: t => t.st, h: t => chip(t.st) },
            { t: 'Cause probable', v: t => (t.b.up ? '' : WHY[t.b.why] || '') },
            { t: 'Uptime', v: t => (t.b.up ? dur(NS.since(L, 'b|' + t.b.key)) : '—') },
          ],
          T,
          { label: 'Tunnels affichés', none: 'No tunnels' },
        )
      );
    };
    // ---------------------------------------------------------- applications : quel tunnel, et la SLA est-elle tenue ?
    P['monitor/applications'] = () => {
      const rows = [];
      for (const e of NS.edgesOf(L))
        for (const a of ['rtp-audio', 'cisco-phone', 'ssl', 'ms-office-365']) {
          if (edgeSite(e) === 100 || !NS.vrfs(e).includes('10')) continue;
          const r = NS.path(L, e.name, 10, '10.1.10.10', { app: a }),
            g = r.legs.find(l => l.tun);
          if (!g) {
            rows.push({ e, a, st: 'Down', c: '—', q: 0, ru: null });
            continue;
          }
          const w = g.tun.slice().sort((x, y) => score(x) - score(y))[0];
          rows.push({ e, a, st: 'Up', c: [...new Set(g.tun.map(b => b.a.color))].join(', '), q: score(w), loss: w.loss, lat: w.lat, ru: g.rule });
        }
      const n = k => rows.filter(r => grade(r.q) === k).length;
      return (
        head('Applications', '', 'Trafic des sites vers le siège, VPN 10. La qualité affichée est celle du plus mauvais tunnel utilisable.') +
        `<div class="sp-grid two">${card(
          'Application Health',
          donut(
            [
              ['Good', n('Good'), 'ok'],
              ['Fair', n('Fair'), 'wa'],
              ['Poor', n('Poor'), 'ko'],
            ],
            rows.length,
            'Flows',
          ),
        )}${card(
          'SLA Classes',
          Object.keys(L.st.mgr.sla).length
            ? `<ul class="sp-list">${Object.entries(L.st.mgr.sla)
                .map(
                  ([k, s]) =>
                    `<li><div><b>${esc(k)}</b><small>Loss ≤ ${s.loss || '—'} % · Latency ≤ ${s.latency || '—'} ms · Jitter ≤ ${s.jitter || '—'} ms</small></div></li>`,
                )
                .join('')}</ul>`
            : empty('No SLA class', 'Sans SLA, le routeur ne choisit que selon la table de routage.'),
        )}</div>` +
        table(
          'apps',
          [
            { t: 'Application', v: r => r.a, h: r => `<b>${r.a}</b>` },
            { t: 'Device', v: r => hostName(r.e) },
            { t: 'Usable colors', v: r => r.c },
            { t: 'Health', v: r => r.q, h: r => (r.st === 'Down' ? chip('Down') : `${chip(grade(r.q))} ${r.q}`) },
            { t: 'Worst loss (%)', v: r => r.loss ?? '—' },
            { t: 'Latency (ms)', v: r => r.lat ?? '—' },
            { t: 'AAR rule', v: r => (r.ru ? `${r.ru.pol} / ${r.ru.seq}` : 'none') },
          ],
          rows,
          { label: 'Applications' },
        )
      );
    };
    // ---------------------------------------------------------- commandes d'exploitation
    P['tools/operational'] = () =>
      head('Operational Commands', '', 'Gestes sans changement de configuration.') +
      table(
        'ops',
        [
          { t: 'Hostname', v: e => hostName(e), h: e => `<b>${esc(hostName(e))}</b>` },
          { t: 'System IP', v: e => leaf(e.cfg.system, 'system-ip') || '—' },
          { t: 'Reachability', v: e => (reach(L, e) ? 'Reachable' : 'Unreachable'), h: e => chip(reach(L, e) ? 'Reachable' : 'Unreachable') },
          {
            t: 'Actions',
            h: e =>
              `<div class="sp-row">${btn('opclear', 'Clear Control Connections', { v: e.name, k: 'sm', off: !reach(L, e) })}${btn('ophop', 'Port Hop', { v: e.name, k: 'sm', off: !reach(L, e) })}</div>`,
          },
        ],
        NS.edgesOf(L),
        { label: "Commandes d'exploitation" },
      ) +
      note('<b>Port Hop</b> change le port UDP source des tunnels (12346, 12366, 12386, 12406, 12426) : utile quand deux routeurs partagent le même NAT.');
    // Lecture en français d'une politique centralisée
    function explain(D) {
      const o = [],
        nm = s => ((D.lists || L.st.mgr.lists).site[s] || []).map(v => SITES[v] || v).join(', ') || s;
      for (const t of D.topo || []) {
        if (t.kind === 'custom')
          t.seqs.forEach((s, i) => {
            const [m, a] = seqText('ctl', s);
            o.push(`<b>${esc(t.name)}</b>, séquence ${i * 10 + 1}${t.out ? `, vers ${esc(t.out)}` : ''}${t.in ? `, venant de ${esc(t.in)}` : ''} : ${esc(m)} → ${esc(a)}. Le reste : ${esc(t.def || 'reject')}.`);
          });
        else
          o.push(
            t.kind === 'hub'
              ? `<b>${esc(t.name)}</b> : les sites ${esc(nm(t.spokes))} ne reçoivent des vSmarts que les routes et les TLOC de ${esc(nm(t.hubs))}. Ils ne se connaissent plus entre eux.`
              : t.kind === 'mesh'
                ? `<b>${esc(t.name)}</b> : les sites ${esc(nm(t.sites))} se voient entre eux, et rien d'autre.`
                : `<b>${esc(t.name)}</b> : ${esc(nm(t.sites))} ne reçoit que les VPN de la liste ${esc(t.vpn)}.`,
          );
      }
      for (const [k, l] of [
        ['aar', D.aar],
        ['data', D.data],
      ])
        for (const r of l || [])
          r.seqs.forEach((s, i) => {
            const [m, a] = seqText(k, s);
            o.push(`<b>${esc(r.name)}</b>, VPN ${esc(r.vpn)}${k === 'data' ? `, ${esc(r.dir || 'from-service')}` : ''}, séquence ${i * 10 + 1} : ${esc(m)} → ${esc(a)}.`);
          });
      return `<ul class="sp-plain">${o.map(x => `<li>${x}</li>`).join('') || '<li>Aucune règle pour le moment.</li>'}</ul>`;
    }

    // ---------------------------------------------------------- qui parle à qui : matrice de connectivité d'une VPN
    function matrix(v) {
      const E = NS.edgesOf(L).filter(e => NS.connected(e, v).length),
        ip = e => NS.n2ip(NS.connected(e, v)[0].p + 10);
      if (E.length < 2) return empty('Not enough sites', 'Il faut au moins deux sites dans cette VPN.');
      const cell = (a, b) => {
        if (a === b) return '<td class="me">—</td>';
        if (edgeSite(a) === edgeSite(b)) return '<td class="me">même site</td>';
        const r = NS.both(L, a.name, b.name, v, ip(a), ip(b)),
          via = [...r.x.hops.slice(1, -1).map(h => hostName(L.st.edges[h])), ...r.x.svcs],
          one = r.x.ok !== r.y.ok;
        return `<td class="${r.ok ? (via.length ? 'via' : 'ok') : 'ko'}">${r.ok ? (via.length ? `via ${esc(via.join(', '))}` : 'direct') : r.asym ? 'pare-feu : un seul sens' : one ? 'aller simple' : 'bloqué'}</td>`;
      };
      return `<div class="sp-scroll" tabindex="0" role="region" aria-label="Matrice de connectivité"><table class="sp-mx"><thead><tr><th scope="col">De / vers</th>${E.map(e => `<th scope="col">${esc(hostName(e))}</th>`).join('')}</tr></thead><tbody>${E.map(a => `<tr><th scope="row">${esc(hostName(a))}</th>${E.map(b => cell(a, b)).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    // ---------------------------------------------------------- pourquoi cette route OMP est (ou n'est pas) installée
    function why(e, r) {
      if (r.from === '0.0.0.0') return 'Produite ici, annoncée aux vSmarts.';
      if (!r.res) {
        const k = L.c.known[e.name][`${r.sys}|${r.color}`];
        return k ? `TLOC connue, mais aucun tunnel up vers ${r.color} de ${r.sys}.` : `La TLOC ${r.sys} / ${r.color} n'a pas été reçue.`;
      }
      const R = L.c.rib[e.name][r.vpn] || [],
        loc = R.find(x => x.p === r.p && x.len === r.len && x.code !== 'm');
      if (loc) return `Une route ${loc.code === 'C' ? 'connectée' : 'statique'} locale gagne (distance ${loc.code === 'C' ? 0 : 1} contre 251).`;
      if (r.st.split(',').includes('I')) return 'Meilleure route, installée dans la table de la VPN.';
      if (r.st.includes('C')) return "Aussi bonne : même TLOC, reçue de l'autre vSmart.";
      const b = L.c.routes[e.name].find(x => x.vpn === r.vpn && x.p === r.p && x.len === r.len && x.C);
      return b && b.pref > r.pref
        ? `Écartée : preference ${r.pref} contre ${b.pref}.`
        : b && b.tpref > r.tpref
          ? `Écartée : TLOC preference ${r.tpref} contre ${b.tpref}.`
          : b
            ? `Écartée : origine ${r.proto} moins bonne que ${b.proto}.`
            : 'Non retenue.';
    }
    function routing(e) {
      const v = V.tab.rtg || NS.vrfs(e)[0] || '10',
        R = NS.edgeRoutes(L, e.name).filter(r => String(r.vpn) === v),
        vr = NS.vrfs(e);
      return (
        (vr.length
          ? tabs(
              'tab',
              vr.map(x => ['rtg|' + x, `VPN ${x}`]),
              'rtg|' + v,
            )
          : '') +
        table(
          'rtg' + e.name,
          [
            { t: 'Prefix', v: r => pfx(r.p, r.len), h: r => `<code>${pfx(r.p, r.len)}</code>` },
            { t: 'From Peer', v: r => r.from },
            { t: 'TLOC', v: r => `${r.sys} · ${r.color}` },
            { t: 'Status', v: r => r.st, h: r => chip(r.st, r.st.split(',').includes('I') ? 'ok' : r.st === 'Inv,U' ? 'ko' : 'nu') },
            { t: 'Preference', v: r => r.pref || '—' },
            { t: 'Explication', v: r => why(e, r) },
          ],
          R,
          { label: 'Routes OMP', none: 'No OMP routes', noneD: "Rien n'est annoncé ni reçu dans cette VPN." },
        )
      );
    }
    // ---------------------------------------------------------- recherche globale : équipements, pages, politiques, listes
    function results(q) {
      const s = q.trim().toLowerCase();
      if (s.length < 2) return [];
      const o = [];
      for (const e of NS.edgesOf(L))
        if (
          [hostName(e), leaf(e.cfg.system, 'system-ip'), e.chassis, e.serial, SITES[edgeSite(e)]].some(x =>
            String(x || '')
              .toLowerCase()
              .includes(s),
          )
        )
          o.push(['router', hostName(e), `Device · ${siteName(edgeSite(e))}`, `monitor/devices/${e.name}/system`]);
      for (const a of ALL) if (a.t.toLowerCase().includes(s)) o.push([a.i, a.t, a.s, a.r]);
      for (const p of L.st.mgr.policies) if (p.name.toLowerCase().includes(s)) o.push(['config', p.name, 'Centralized Policy', 'configuration/policies']);
      for (const [k, t] of LT)
        for (const n of ln(k)) if (n.toLowerCase().includes(s)) o.push(['config', n, `${t} List`, 'configuration/policies']);
      return o.slice(0, 8);
    }
    const drawFound = () => {
      const b = top.querySelector('.sp-found'),
        i = top.querySelector('[data-gs]');
      if (!b || !i) return;
      const l = results(i.value);
      i.setAttribute('aria-expanded', String(!!l.length));
      b.hidden = i.value.trim().length < 2;
      b.innerHTML =
        l.map(([k, t, d, r]) => `<button type="button" data-act="go" data-v="${esc(r)}">${ic(k)}<b>${esc(t)}</b><small>${esc(d)}</small></button>`).join('') ||
        '<p>No result</p>';
    };
    // ---------------------------------------------------------- Tools, Maintenance, Administration, Workflows
    P['tools/ssh'] = () => {
      const s = V.ssh,
        l = NS.edgesOf(L).filter(e => reach(L, e));
      return (
        head('SSH Terminal', '', "Accès en lecture par la connexion de contrôle : vManage n'atteint que les équipements joignables.") +
        `<div class="sp-rt">${sel(
          'sshdev',
          'Device',
          l.map(e => [e.name, hostName(e)]),
          s.dev,
          { live: 'ssh' },
        )}</div>` +
        (s.dev
          ? `<div class="sp-ssh"><div class="o" tabindex="0">${esc(s.log.join('\n') || 'Commandes « show » uniquement. Exemple : show sdwan bfd summary')}</div><form data-form="ssh"><span>${esc(s.dev)}#</span><input name="cmd" autocomplete="off" spellcheck="false" aria-label="Commande"></form></div>`
          : empty('Select a device', 'Choisis un équipement joignable pour ouvrir une session.'))
      );
    };
    P['maintenance/upgrade'] = () =>
      head(
        'Software Upgrade',
        btn('noop', 'Upgrade', { v: 'Mise à niveau hors du périmètre de ce cours. Ordre à retenir : vManage, puis vBond et vSmarts, puis WAN Edges.' }),
      ) +
      note(
        "Ordre de mise à niveau : <b>vManage</b>, puis les autres composants de contrôle, puis les <b>WAN Edges</b>. Les contrôleurs doivent toujours être au moins aussi récents que les routeurs qu'ils pilotent.",
      ) +
      table(
        'up',
        [
          { t: 'Hostname', v: e => hostName(e) },
          { t: 'System IP', v: e => leaf(e.cfg.system, 'system-ip') },
          { t: 'Site ID', v: e => edgeSite(e) },
          { t: 'Reachability', v: e => (reach(L, e) ? 'Reachable' : 'Unreachable'), h: e => chip(reach(L, e) ? 'Reachable' : 'Unreachable') },
          { t: 'Current Version', v: () => '17.09.04a' },
          { t: 'Available Versions', v: () => '17.06.05' },
        ],
        NS.edgesOf(L),
        { label: 'Versions' },
      );
    P['administration/settings'] = () =>
      head('Settings') +
      `<div class="sp-set">${[
        ['Organization Name', ORG, 'Identique sur vManage, le vBond, les vSmarts et chaque WAN Edge, à la casse près.'],
        ['vBond', FQDN + ' : 12346', "Seule adresse qu'un WAN Edge doit connaître pour découvrir le reste."],
        ['Certificate Authorization', 'Enterprise · Aurora Root CA', 'La chaîne racine doit être installée sur chaque équipement.'],
        ['WAN Edge Cloud Certificate Authorization', 'Automated (vManage-signed)', 'Les routeurs virtuels reçoivent leur certificat après activation par jeton.'],
        ['Control Connections Protocol', 'DTLS', 'TLS est possible vers vManage et les vSmarts, jamais vers le vBond.'],
        ['Cloud onRamp for SaaS', 'Disabled', 'Mesure le meilleur chemin vers les applications SaaS.'],
      ]
        .map(([t, v, d]) => `<details><summary><b>${t}</b><span>${esc(v)}</span></summary><p>${d}</p></details>`)
        .join('')}</div>`;
    P['administration/users'] = () =>
      head('Users and Access') +
      table(
        'us',
        [
          { t: 'Full Name', v: u => u[0] },
          { t: 'Username', v: u => u[1] },
          { t: 'User Groups', v: u => u[2] },
          { t: 'Rights', v: u => u[3] },
        ],
        [
          ['Quentin', 'quentin', 'netadmin', 'Read / Write'],
          ['Karim', 'karim', 'operator', 'Read'],
          ['Service Desk', 'helpdesk', 'operator', 'Read'],
          ['Ondalis', 'ext-ondalis', 'basic', 'Read (interfaces and system)'],
        ],
        { label: 'Utilisateurs' },
      );
    P['workflows/library'] = () =>
      head('Workflow Library', '', 'Des assistants guidés, qui mènent aux mêmes écrans.') +
      `<div class="sp-grid">${[
        ['Onboard WAN Edge Routers', "Valider un routeur et l'envoyer aux contrôleurs", 'configuration/certificates'],
        ['Simulate Flows', 'Suivre un paquet et les politiques qu\'il rencontre', 'monitor/devices'],
        ['Build Centralized Policy', 'Topologie, VPN membership et règles de trafic', 'configuration/policies'],
      ]
        .map(([t, d, r]) => `<button type="button" class="sp-wf" data-act="go" data-v="${r}">${ic('flow')}<b>${t}</b><span>${d}</span></button>`)
        .join('')}</div>`;

    // ---------------------------------------------------------- fenêtres : dialogues et tâches
    function openDlg(t, b, o = {}) {
      back = el.ownerDocument.activeElement;
      dlg = { ok: o.ok, wide: o.wide };
      layer.innerHTML = `<div class="sp-scrim" data-act="dclose"></div><div class="sp-dlg ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(t)}"><header><h3>${esc(t)}</h3><button type="button" class="sp-btn ico" data-act="dclose" aria-label="Fermer">${ic('close')}</button></header><div class="b">${b}</div><footer>${o.ok ? btn('dclose', 'Cancel') + btn('dok', o.okt || 'OK', { k: 'pri' }) : btn('dclose', 'Close', { k: 'pri' })}</footer></div>`;
      const f = layer.querySelector('footer .pri');
      if (f) f.focus({ preventScroll: true });
    }
    function closeDlg(f = true) {
      if (!dlg) return;
      dlg = null;
      layer.innerHTML = '';
      if (f && back && back.isConnected) back.focus({ preventScroll: true });
    }
    const taskDlg = t =>
      t &&
      openDlg(
        t.name,
        `<p class="sp-p">Total Task : ${t.rows.length} | ${t.rows.every(r => r.st === 'Success') ? `Success : ${t.rows.length}` : t.rows.map(r => r.st).join(', ')}</p><table class="sp-mini"><thead><tr><th>Status</th><th>Message</th><th>Hostname</th></tr></thead><tbody>${t.rows.map(r => `<tr><td>${chip(r.st)}</td><td>${esc(r.msg)}</td><td>${esc(r.dev)}</td></tr>`).join('')}</tbody></table>`,
        { wide: 1 },
      );

    // ---------------------------------------------------------- actions
    const A = {
      csv: v => openDlg('Export · CSV', `<p class="sp-p">Lignes filtrées et triées comme à l'écran.</p>${pre(V.csv[v]())}`, { wide: 1 }),
      site: v => {
        V.site = V.site === v ? null : v;
        paint();
        seen('site', { s: +v });
      },
      opclear: v => {
        NS.show(L, v, 'clear sdwan control connections');
        changed();
        toast(`Connexions de contrôle de ${v} relancées. Les tunnels de données n'ont pas bougé.`);
        paint();
      },
      ophop: v => {
        L.st.edges[v].hop = (L.st.edges[v].hop || 0) + 1;
        NS.compute(L);
        paint();
        changed();
        toast(`${v} : nouveau port source ${12346 + ((20 * L.st.edges[v].hop) % 100)}`);
      },
      go: v => go(v),
      menu: () => {
        menuOpen = !menuOpen;
        shell();
      },
      noop: v => toast(v),
      pop: v => {
        pop = pop === v ? null : v;
        paint();
        const m = el.querySelector('.sp-pop button:not(:disabled)');
        if (m) m.focus({ preventScroll: true });
      },
      sort: v => {
        const [t, i] = v.split('|'),
          s = V.sort[t];
        V.sort[t] = s && s.i === +i ? { i: +i, d: -s.d } : { i: +i, d: 1 };
        paint();
      },
      page: v => {
        const [t, i] = v.split('|');
        V.page[t] = +i;
        paint();
      },
      tab: v => {
        const [k, t] = v.split('|');
        V.tab[k] = t;
        V.led = null;
        paint();
        seen(route + '?' + t);
      },
      metric: v => {
        V.metric = v;
        paint();
        seen('metric', { m: v });
      },
      trouble: v => {
        V.trouble = v;
        paint();
      },
      tasks: () =>
        openDlg(
          'Task-list',
          L.st.mgr.tasks.length
            ? `<ul class="sp-list">${L.st.mgr.tasks.map(t => `<li><div><b>${esc(t.name)}</b><small>${when(t.t)} · ${t.rows.map(r => r.dev).join(', ')}</small></div>${chip(t.rows[0].st)}</li>`).join('')}</ul>`
            : empty('No task', 'Aucune tâche lancée depuis cette console.'),
        ),
      dclose: () => closeDlg(),
      dok: () => {
        const f = dlg.ok;
        closeDlg(false);
        f();
      },
      validity: v => {
        const [c, s] = v.split('|'),
          k = L.st.mgr.list.find(x => x.chassis === c);
        if (k.valid === s) return;
        openDlg(
          `${s[0].toUpperCase() + s.slice(1)}`,
          `<p class="sp-p">Are you sure you want to ${{ valid: 'validate', invalid: 'invalidate', staging: 'stage' }[s]} <b>${esc(k.host || c)}</b>?</p><p class="sp-p">${{ valid: "L'équipement pourra rejoindre l'overlay et transporter des données.", invalid: "L'équipement ne pourra plus s'authentifier auprès du vBond.", staging: "L'équipement s'authentifie et reçoit sa configuration, sans transporter de données." }[s]} Effectif après « Send to Controllers ».</p>`,
          {
            ok: () => {
              NS.setValidity(L, c, s);
              paint();
              changed();
              toast(`${k.host || c} : ${s}`);
            },
          },
        );
      },
      send: () => {
        const t = NS.sendToControllers(L);
        paint();
        changed();
        seen('send');
        taskDlg(t);
      },
      runcfg: v => {
        pop = null;
        paint();
        const e = NS.dev(L, v);
        openDlg(`Running Configuration · ${hostName(e)}`, pre(NS.text(NS.EDGE, e.cfg).join('\n')), { wide: 1 });
        seen('runcfg', { d: e.name });
      },
      bringup: v => {
        pop = null;
        paint();
        const e = NS.dev(L, v),
          c = L.c.ctl[e.name],
          er = c.hist.find(h => h.le !== 'DISCVBD') || {},
          S = [
            ['vBond', !!c.hist.some(h => h.le === 'DISCVBD') || reach(L, e)],
            ['vManage', reach(L, e)],
            ['vSmarts', c.conns.some(x => x.type === 'vsmart')],
            ['Data plane (BFD)', L.c.bfd[e.name].some(b => b.up)],
          ];
        openDlg(
          'Device Bring Up · ' + hostName(e),
          `<ol class="sp-bring">${S.map(([t, k]) => `<li class="${k ? 'ok' : 'ko'}">${ic(k ? 'check' : 'close')}<b>${t}</b><span>${k ? 'Done' : 'Pending'}</span></li>`).join('')}</ol>${er.le ? note(`Dernière erreur : <b>${esc(er.le)}</b>${er.re !== 'NOERR' ? ` (distante : <b>${esc(er.re)}</b>)` : ''}. ${esc(NS.ERR[er.re !== 'NOERR' ? er.re : er.le])}`, 'wa') : ''}`,
        );
        seen('bringup', { d: e.name });
      },
      gi: v => {
        V.gi = v;
        V.led = null;
        V.err = {};
        paint();
      },
      lnew: () => {
        V.led = { name: '', val: [] };
        V.err = {};
        paint();
        focusForm();
      },
      lcancel: () => {
        V.led = null;
        V.err = {};
        paint();
      },
      ledit: n => {
        V.led = V.gi === 'sla' ? { edit: 1, old: n, name: n, ...L.st.mgr.sla[n] } : { edit: 1, old: n, name: n, val: L.st.mgr.lists[V.gi][n].slice() };
        V.err = {};
        paint();
        focusForm();
      },
      ldel: n => {
        const used = L.st.mgr.policies.some(p => NS.usesList(p.def, n));
        if (used) {
          toast(`« ${n} » est utilisée par une politique : retire-la d'abord de la politique.`);
          return;
        }
        if (V.gi === 'sla') delete L.st.mgr.sla[n];
        else delete L.st.mgr.lists[V.gi][n];
        paint();
        changed();
      },
      padd: () => {
        V.wiz = { step: 0, def: newPolicy() };
        V.led = null;
        paint();
        seen('padd');
      },
      pedit: n => {
        pop = null;
        V.wiz = { step: 0, edit: 1, def: clone(L.st.mgr.policies.find(p => p.name === n).def) };
        V.led = null;
        paint();
      },
      pcopy: n => {
        pop = null;
        const s = L.st.mgr.policies.find(p => p.name === n);
        let k = 1;
        while (L.st.mgr.policies.some(p => p.name === `${n}-copy${k}`)) k++;
        NS.savePolicy(L, { ...clone(s.def), name: `${n}-copy${k}` });
        paint();
        changed();
        toast(`Copie enregistrée : ${n}-copy${k}. Travaille dessus sans toucher à la politique active.`);
      },
      pview: n => {
        pop = null;
        paint();
        openDlg('Preview · ' + n, explain(L.st.mgr.policies.find(p => p.name === n).def) + pre(NS.compile(L.st.mgr.policies.find(p => p.name === n).def)), { wide: 1 });
        seen('pview');
      },
      pact: n => {
        pop = null;
        const p = L.st.mgr.policies.find(x => x.name === n),
          o = L.st.mgr.policies.find(x => x.active && x !== p);
        openDlg(
          p.active ? 'Deactivate Policy' : 'Activate Policy',
          `<p class="sp-p">Policy will be ${p.active ? 'removed from' : 'applied to'} the reachable vSmarts: ${CTLS.join(', ')}</p>${!p.active && o ? note(`Une seule politique centralisée peut être active : « ${esc(o.name)} » sera remplacée.`, 'wa') : ''}`,
          {
            okt: p.active ? 'Deactivate' : 'Activate',
            ok: () => {
              const r = p.active ? NS.deactivate(L, n) : NS.activate(L, n);
              paint();
              changed();
              if (r && r.err) openDlg('Failure', note(esc(r.err), 'wa'));
              else taskDlg(r && r.task);
            },
          },
        );
      },
      pdel: n => {
        pop = null;
        openDlg('Delete', `<p class="sp-p">Supprimer la politique <b>${esc(n)}</b> ?</p>`, {
          ok: () => {
            L.st.mgr.policies = L.st.mgr.policies.filter(p => p.name !== n);
            paint();
            changed();
          },
        });
      },
      wcancel: () => {
        V.wiz = null;
        V.led = null;
        V.err = {};
        paint();
      },
      wnext: () => {
        const w = V.wiz;
        if (w.form || w.rf || V.led) {
          toast("Un formulaire est ouvert : enregistre-le ou annule-le d'abord.");
          return;
        }
        w.step++;
        V.err = {};
        paint();
        main.scrollTop = 0;
      },
      wback: () => {
        keepSave();
        V.wiz.step--;
        V.wiz.bad = null;
        V.err = {};
        paint();
        main.scrollTop = 0;
      },
      wprev: () => {
        keepSave();
        openDlg('Preview', explain(V.wiz.def) + pre(NS.compile({ ...V.wiz.def, lists: L.st.mgr.lists, sla: L.st.mgr.sla })), { wide: 1 });
        seen('wprev');
      },
      ttab: v => {
        V.wiz.tt = v;
        V.wiz.form = null;
        paint();
      },
      tadd: v => {
        V.wiz.form = { kind: v, name: '' };
        V.err = {};
        paint();
        focusForm();
      },
      tcancel: () => {
        V.wiz.form = null;
        paint();
      },
      tdel: v => {
        V.wiz.def.topo.splice(+v, 1);
        paint();
      },
      rtab: v => {
        V.wiz.rt = v;
        V.wiz.rf = null;
        paint();
      },
      radd: v => {
        V.wiz.rf = { kind: v, name: '', vpn: '', def: { aar: '', data: 'drop', ctl: 'reject' }[v], seqs: [], sq: null };
        V.err = {};
        paint();
        focusForm();
      },
      redit: v => {
        const [k, n] = v.split('|'),
          r = rulesOf(k).find(x => x.name === n);
        V.wiz.rf = { ...clone(r), kind: k, edit: n, sq: null };
        V.err = {};
        paint();
        focusForm();
      },
      rcancel: () => {
        V.wiz.rf = null;
        V.err = {};
        paint();
      },
      rdel: v => {
        const [k, n] = v.split('|'),
          D = V.wiz.def;
        if (k === 'ctl') D.topo = D.topo.filter(t => t.kind !== 'custom' || t.name !== n);
        else D[k] = D[k].filter(r => r.name !== n);
        paint();
      },
      rsave: () => {
        const F = V.wiz.rf,
          k = F.kind,
          D = V.wiz.def;
        keepRule();
        const E = (V.err = {});
        if (!/^[\w-]{1,64}$/.test(F.name)) E.name = 'Lettres, chiffres, tiret ou souligné';
        else if (F.name !== F.edit && rulesOf(k).some(r => r.name === F.name)) E.name = 'Ce nom existe déjà';
        if (k !== 'ctl' && !F.vpn) E.vpn = 'Champ obligatoire';
        if (k !== 'aar' && !F.def) E.def = 'Champ obligatoire';
        if (F.sq) E.seqs = 'Une séquence est ouverte : « Save Match And Actions » ou « Cancel ».';
        else if (k === 'aar' && !F.seqs.length && !F.def) E.seqs = 'Ajoute au moins une séquence.';
        if (Object.keys(E).length) return paint();
        const { edit, sq, kind, ...r } = F;
        void sq;
        if (k === 'ctl') r.kind = 'custom';
        void kind;
        const put = l => {
          const i = l.findIndex(x => x.name === edit && (k !== 'ctl' || x.kind === 'custom'));
          return i < 0 ? [...l, r] : l.map((x, j) => (j === i ? r : x));
        };
        if (k === 'ctl') D.topo = put(D.topo);
        else D[k] = put(D[k]);
        V.wiz.rf = null;
        paint();
      },
      sqadd: v => {
        keepRule();
        const F = V.wiz.rf;
        F.sq = { i: null, f: F.kind === 'ctl' ? { on: v, act: 'accept' } : F.kind === 'data' ? { act: 'accept' } : {} };
        V.err = {};
        paint();
        focusForm('[data-form=seq] :is(select, input)');
      },
      sqedit: v => {
        keepRule();
        V.wiz.rf.sq = { i: +v, f: { ...V.wiz.rf.seqs[+v] } };
        V.err = {};
        paint();
        focusForm('[data-form=seq] :is(select, input)');
      },
      sqcancel: () => {
        keepRule();
        V.wiz.rf.sq = null;
        V.err = {};
        paint();
      },
      sqdel: v => {
        keepRule();
        V.wiz.rf.seqs.splice(+v, 1);
        V.wiz.rf.sq = null;
        paint();
      },
      squp: v => {
        keepRule();
        const s = V.wiz.rf.seqs;
        s.splice(+v - 1, 0, ...s.splice(+v, 1));
        V.wiz.rf.sq = null;
        paint();
      },
    };
    const focusForm = (q = '.sp-box input') => {
      const i = main.querySelector(q);
      if (i) i.focus({ preventScroll: true });
    };
    const rulesOf = k => (k === 'ctl' ? V.wiz.def.topo.filter(t => t.kind === 'custom') : V.wiz.def[k]);
    // Garde ce qui est saisi avant un nouveau rendu
    const keepRule = () => {
      const f = main.querySelector('[data-form=rule]');
      if (!f) return;
      const d = new G.FormData(f);
      for (const k of ['name', 'vpn', 'def']) if (d.has(k)) V.wiz.rf[k] = String(d.get(k)).trim();
    };
    const readSeq = d => {
      const F = V.wiz.rf,
        o = F.kind === 'ctl' ? { on: F.sq.f.on } : {};
      for (const [n, , ty] of allF(F.kind, F.sq.f)) o[n] = ty === 'c' ? d.has(n) : String(d.get(n) || '').trim();
      return o;
    };
    const keepSave = () => {
      const f = main.querySelector('[data-form=save]');
      if (f) readSave(new G.FormData(f));
    };
    const readSave = d => {
      const D = V.wiz.def,
        g = n => String(d.get(n) || '').trim();
      D.name = g('name');
      D.desc = g('desc');
      for (const t of D.topo) if (t.kind === 'custom') Object.assign(t, { in: g('in:' + t.name), out: g('out:' + t.name) });
      for (const r of D.aar) r.sites = g('a:' + r.name);
      for (const r of D.data) Object.assign(r, { sites: g('d:' + r.name), dir: g('r:' + r.name) });
    };
    const F = {
      list: d => {
        const k = V.gi,
          n = String(d.get('name') || '').trim(),
          E = (V.err = {});
        if (!/^[\w-]{1,32}$/.test(n)) E.name = 'Lettres, chiffres, tiret ou souligné';
        else if (!V.led.edit && ln(k).includes(n)) E.name = 'Ce nom existe déjà';
        if (k === 'sla') {
          const v = { loss: '', latency: '', jitter: '' };
          for (const x of ['loss', 'latency', 'jitter']) {
            v[x] = String(d.get(x) || '').trim();
            const m = x === 'loss' ? 100 : 1000;
            if (v[x] && (!/^\d+$/.test(v[x]) || +v[x] > m)) E[x] = `Entier de 0 à ${m}`;
          }
          if (!v.loss && !v.latency && !v.jitter) E.loss = 'Au moins un critère';
          V.led = { ...V.led, name: n, ...v };
          if (Object.keys(E).length) return paint();
          L.st.mgr.sla[n] = v;
        } else {
          let l =
            k === 'app'
              ? d.getAll('app')
              : String(d.get('val') || '')
                  .split(k === 'tloc' || k === 'pfx' ? /[,;\n]+/ : /[,\s]+/)
                  .map(x => x.trim())
                  .filter(Boolean);
          V.led = { ...V.led, name: n, val: l };
          if (!l.length) E.val = 'Au moins une valeur';
          else if (k !== 'app') {
            // La grammaire du vSmart juge chaque valeur, comme elle le fera à la poussée
            const [mode, it] = { site: ['l_site', 'site-id'], vpn: ['l_vpn', 'vpn'], color: ['l_col', 'color'], data: ['l_dp', 'ip-prefix'], pfx: ['l_pfx', 'ip-prefix'], tloc: ['l_tloc', 'tloc'] }[k],
              ok = {},
              bad = l.find(x => NS.put(NS.CTLG, mode, ok, NS.lex(`${it} ${x}`), false).err);
            if (bad) E.val = `« ${bad} » n'est pas une valeur valide`;
            else l = Object.keys(ok).map(x => x.slice(it.length + 1));
          }
          if (k === 'app' && !l.length) {
            toast('Coche au moins une application.');
            return paint();
          }
          if (Object.keys(E).length) return paint();
          L.st.mgr.lists[k][n] = l;
        }
        const ed = V.led.edit && V.led.old !== n && V.led.old;
        V.led = null;
        L.rev++;
        for (const p of L.st.mgr.policies) if (NS.usesList(p.def, n)) NS.savePolicy(L, { ...p.def });
        paint();
        changed();
        toast(ed ? `Liste ${n} enregistrée. ${ed} existe toujours.` : `Liste ${n} enregistrée`);
      },
      rule: () => A.rsave(),
      seq: d => {
        const F_ = V.wiz.rf,
          k = F_.kind,
          f = readSeq(d),
          E = {};
        keepRule();
        for (const [n, , ty, req] of allF(k, F_.sq.f)) {
          const v = f[n];
          if (req && !v) E['q_' + n] = ty.startsWith('l:') && !ln(ty.slice(2)).length ? "Crée d'abord la liste à l'étape 1" : 'Champ obligatoire';
          if (v && ty[0] === 'n' && (!/^\d+$/.test(v) || +v > +ty.slice(2))) E['q_' + n] = `Entier de 0 à ${ty.slice(2)}`;
        }
        if (f.count && !/^[\w-]{1,20}$/.test(f.count)) E.q_count = '20 caractères au plus, sans espace';
        if (f.colors && !f.colors.split(/[,\s]+/).every(c => COLORS.includes(c))) E.q_colors = 'Colors séparées par un espace : mpls, biz-internet…';
        else if (f.colors) f.colors = f.colors.split(/[,\s]+/).join(' ');
        if (f.restrict && !f.colors) E.q_colors = 'Restrict suppose une color';
        if (f.nat && (f.tl || f.svc)) E['q_' + (f.tl ? 'tl' : 'svc')] = 'Incompatible avec NAT VPN';
        if (f.tl && f.svc) E.q_svc = 'Une TLOC ou un service, pas les deux';
        if (f.svcvpn && !f.svc) E.q_svc = 'Choisis le type de service';
        F_.sq.f = f;
        V.err = E;
        if (Object.keys(E).length) return paint();
        if (F_.sq.i == null) F_.seqs.push(f);
        else F_.seqs[F_.sq.i] = f;
        F_.sq = null;
        paint();
      },
      topo: d => {
        const w = V.wiz,
          f = w.form,
          E = (V.err = {});
        for (const k of ['name', 'vpn', 'hubs', 'spokes', 'sites'])
          if (d.has(k)) {
            f[k] = String(d.get(k)).trim();
            if (!f[k]) E[k] = 'Champ obligatoire';
          }
        if (f.name && !/^[\w-]+$/.test(f.name)) E.name = 'Lettres, chiffres, tiret ou souligné';
        if (f.kind === 'hub' && f.hubs && f.hubs === f.spokes) E.spokes = 'Le hub et les spokes doivent être deux listes différentes';
        const s = f.spokes || f.sites,
          dup = f.kind !== 'member' && w.def.topo.find(t => t.kind !== 'member' && t.name !== f.name && (t.spokes || t.sites) === s);
        if (dup) E[f.kind === 'hub' ? 'spokes' : 'sites'] = `Liste déjà utilisée par ${dup.name}`;
        if (Object.keys(E).length) return paint();
        w.def.topo = w.def.topo.filter(t => t.name !== f.name).concat([{ ...f }]);
        w.form = null;
        paint();
      },
      save: d => {
        readSave(d);
        const w = V.wiz,
          b = NS.policyErrors(L, w.def);
        for (const r of w.def.data) if (!r.dir) b.push(`« ${r.name} » n'a pas de sens : From Service, From Tunnel ou All.`);
        if (b.length) {
          w.bad = b;
          paint();
          main.scrollTop = 0;
          return;
        }
        const act = (L.st.mgr.policies.find(p => p.name === w.def.name) || {}).active;
        NS.savePolicy(L, w.def);
        V.wiz = null;
        paint();
        changed();
        if (act) taskDlg(L.st.mgr.tasks[0]);
        else toast(`Politique ${w.def.name} enregistrée. Elle n'est pas encore active.`);
      },
      trouble: (d, n) => {
        const e = L.st.edges[n],
          s = (V.sim = { vpn: d.get('vpn'), dst: String(d.get('dst') || '').trim(), app: d.get('app') || '', dscp: d.get('dscp') || '', all: !!d.get('all') });
        V.err = {};
        if (!NS.addr(s.dst) || !s.vpn) {
          V.err.trouble = 'Une VPN et une adresse de destination (IPv4 ou IPv6) sont obligatoires.';
          V.simOut = null;
          return paint();
        }
        V.simOut = {
          n,
          k: V.trouble,
          h: V.trouble === 'flow' ? flowOut(e, s) : pre(NS.show(L, n, `${V.trouble === 'ping' ? 'ping' : 'traceroute'} vrf ${s.vpn} ${s.dst.includes(':') ? 'ipv6 ' : ''}${s.dst}`)),
        };
        paint();
        seen('sim', { d: n, tool: V.trouble, app: s.app, dst: s.dst, vpn: +s.vpn });
      },
      ssh: d => {
        const c = String(d.get('cmd') || '').trim(),
          s = V.ssh;
        if (!c) return;
        s.log.push(`${s.dev}#${c}`, /^(sh|ping|trace)/i.test(c) ? NS.show(L, s.dev, c) : "(simulateur) Lecture seule ici : utilise l'onglet terminal du routeur.");
        if (s.log.length > 40) s.log.splice(0, 2);
        paint();
        const o = main.querySelector('.sp-ssh .o');
        if (o) o.scrollTop = o.scrollHeight;
        const i = main.querySelector('[data-form=ssh] input');
        if (i) i.focus({ preventScroll: true });
        seen('ssh', { d: s.dev, c });
      },
    };

    // ---------------------------------------------------------- cadre et rendu
    function shell() {
      const al = L.st.mgr.alarms.length;
      top.innerHTML = `<button type="button" class="sp-btn ico" data-act="menu" aria-label="Menu" aria-expanded="${menuOpen}">${ic('menu')}</button><b class="sp-brand">vManage<span>20.9</span></b><button type="button" class="sp-scope" data-act="go" data-v="configuration/network-hierarchy">${ic('globe')}Global</button><div class="sp-gs"><label>${ic('search')}<input type="search" data-gs role="combobox" aria-expanded="false" aria-label="Rechercher un équipement, une page, une politique" placeholder="Search"></label><div class="sp-found" hidden></div></div><span class="sp-sp"></span>${btn('tasks', '', { ic: 'task', k: 'ico', label: 'Task-list' })}<button type="button" class="sp-btn ico" data-act="go" data-v="monitor/logs" aria-label="Alarmes : ${al}">${ic('bell')}${al ? `<em>${al > 9 ? '9+' : al}</em>` : ''}</button><span class="sp-av" aria-label="Compte quentin">Q</span>`;
      nav.classList.toggle('open', menuOpen);
      nav.innerHTML = NAV.map(
        ([s, i, l]) =>
          `<div class="g"><p>${ic(i)}${s}</p>${l.map(([r, t]) => `<button type="button" data-act="go" data-v="${r}"${route === r || route.startsWith(r + '/') ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</div>`,
      ).join('');
    }
    function paint() {
      if (!alive) return;
      const st = main.scrollTop,
        x = [...main.querySelectorAll('.sp-scroll')].map(s => s.scrollLeft);
      shell();
      const m = /^monitor\/devices\/([^/]+)\/(\w+)/.exec(route);
      main.innerHTML = m ? device(m[1], m[2]) : (P[route] || P['monitor/overview'])();
      main.scrollTop = st;
      [...main.querySelectorAll('.sp-scroll')].forEach((s, i) => {
        s.scrollLeft = x[i] || 0;
      });
    }
    const click = e => {
      const b = e.target.closest('[data-act]');
      if (!b || !el.contains(b)) {
        if (pop) {
          pop = null;
          paint();
        }
        return;
      }
      if (b.disabled) return;
      const f = A[b.dataset.act];
      if (pop && b.dataset.act !== 'pop') pop = null;
      const sig = `[data-act="${b.dataset.act}"]` + (b.dataset.v != null ? `[data-v="${G.CSS && G.CSS.escape ? G.CSS.escape(b.dataset.v) : b.dataset.v}"]` : '');
      if (f) f(b.dataset.v);
      if (!dlg && !b.isConnected && !main.contains(el.ownerDocument.activeElement)) {
        const n = el.querySelector(sig);
        if (n) n.focus({ preventScroll: true });
      }
    };
    const input = e => {
      if (e.target.matches('[data-gs]')) {
        drawFound();
        return;
      }
      const q = e.target.dataset.q;
      if (!q) return;
      V.q[q] = e.target.value;
      V.page[q] = 0;
      const p = e.target.selectionStart;
      paint();
      const i = main.querySelector(`[data-q="${q}"]`);
      if (i) {
        i.focus({ preventScroll: true });
        i.setSelectionRange(p, p);
      }
    };
    const change = e => {
      const t = e.target;
      if (t.dataset.pick) {
        if (t.checked) V.sel.add(t.dataset.pick);
        else V.sel.delete(t.dataset.pick);
        paint();
        seen('pick', { id: t.dataset.pick });
        return;
      }
      const k = t.dataset.live;
      if (k === 'rt') {
        V.rt = t.value;
        paint();
        seen('rt', { o: t.value, d: route.split('/')[2] });
      }
      if (k === 'seqact') {
        const f = t.closest('form');
        keepRule();
        V.wiz.rf.sq.f = readSeq(new G.FormData(f));
        paint();
        focusForm('[data-form=seq] [name=act]');
      }
      if (k === 'ssh') {
        V.ssh = { dev: t.value, log: [] };
        paint();
      }
    };
    const submit = e => {
      const f = e.target.closest('[data-form]');
      if (!f) return;
      e.preventDefault();
      F[f.dataset.form](new G.FormData(f), f.dataset.v);
      const bad = main.querySelector('.sp-f.bad :is(input, select)');
      if (bad) bad.focus({ preventScroll: true });
    };
    const keys = e => {
      if (e.key === 'Escape' && (dlg || pop || menuOpen)) {
        e.preventDefault();
        e.stopPropagation();
        if (dlg) closeDlg();
        else {
          pop = null;
          menuOpen = false;
          paint();
        }
      }
      if (e.key === 'Tab' && dlg) {
        const l = [...layer.querySelectorAll('button:not(:disabled), [tabindex="0"]')],
          i = l.indexOf(el.ownerDocument.activeElement);
        if (e.shiftKey ? i <= 0 : i === l.length - 1) {
          e.preventDefault();
          (e.shiftKey ? l[l.length - 1] : l[0]).focus();
        }
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('g[data-act]')) {
        e.preventDefault();
        A[e.target.dataset.act](e.target.dataset.v);
      }
      if (/^Arrow(Left|Right)$/.test(e.key) && e.target.matches('[role=tab]')) {
        e.preventDefault();
        const l = [...e.target.parentNode.querySelectorAll('[role=tab]')],
          n = l[(l.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : l.length - 1)) % l.length],
          sig = `[role=tab][data-v="${n.dataset.v}"]`;
        n.click();
        const z = main.querySelector(sig);
        if (z) z.focus({ preventScroll: true });
      }
      if (/^Arrow(Down|Up)$/.test(e.key) && e.target.closest('.sp-pop')) {
        e.preventDefault();
        const l = [...e.target.closest('.sp-pop').querySelectorAll('button:not(:disabled)')],
          i = l.indexOf(e.target);
        l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus();
      }
    };
    const ev = [
      ['click', click],
      ['input', input],
      ['change', change],
      ['submit', submit],
      ['keydown', keys],
    ];
    ev.forEach(([n, f]) => el.addEventListener(n, f));
    L.ui.route = route;
    paint();
    ctx.setUrl(BASE + route);
    // Le terminal a changé l'état : la console se rafraîchit, sauf si l'utilisateur est en train de saisir
    const poll = setInterval(() => {
      if (L.rev === lastRev || dlg || pop) return;
      const a = el.ownerDocument.activeElement;
      if (a && el.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) return;
      if (V.wiz) return;
      lastRev = L.rev;
      paint();
    }, 500);
    return {
      go: r => {
        V.wiz = null;
        go(r, false);
      },
      destroy() {
        alive = false;
        clearInterval(poll);
        clearTimeout(timer);
        ev.forEach(([n, f]) => el.removeEventListener(n, f));
      },
    };
  }
  NS.mount = mount;
  // A-t-on vu telle page ou fait tel geste dans la console ?
  NS.ui = (L, re, f) => L.st.ev.some(e => e.k === 'ui' && re.test(e.p) && (!f || f(e)));
})(typeof window !== 'undefined' ? window : globalThis);
