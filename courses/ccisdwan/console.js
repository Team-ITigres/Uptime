/* Uptime — cours CCIE SD-WAN : console web simulée, proche de vManage 20.9 (menus, libellés et enchaînements en anglais, comme le produit).
   Elle lit et modifie le même état que les terminaux : templates, validité des équipements, cloud, politiques, mesures des tunnels.
   Une page = une fonction de P (« route » → HTML) ; un geste = une fonction de A ; un formulaire = une fonction de F.
   Aucun logo ni marque graphique de l'éditeur. */
(function (G) {
  'use strict';
  const NS = G.CCSW;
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
  const ic = n => `<svg class="cw-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n] || IC.dots}"/></svg>`;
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
        ['configuration/multicloud', 'Cloud onRamp for Multicloud'],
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
    `<button type="button" class="cw-btn ${o.k || ''}" data-act="${esc(a)}"${o.v != null ? ` data-v="${esc(o.v)}"` : ''}${o.off ? ' disabled' : ''}${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.pressed != null ? ` aria-pressed="${!!o.pressed}"` : ''}>${o.ic ? ic(o.ic) : ''}${t ? `<span>${esc(t)}</span>` : ''}</button>`;
  const link = (a, t, v) => `<button type="button" class="cw-link" data-act="${a}"${v != null ? ` data-v="${esc(v)}"` : ''}>${esc(t)}</button>`;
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
  const chip = (t, tone) => `<span class="cw-chip ${tone || TONE[t] || 'nu'}"><i aria-hidden="true"></i>${esc(t)}</span>`;
  const kv = rows => `<dl class="cw-kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const card = (t, b, x = '') => `<section class="cw-card"><header><h3>${esc(t)}</h3>${x}</header>${b}</section>`;
  const empty = (t, d) => `<div class="cw-empty">${ic('search')}<b>${esc(t)}</b><p>${esc(d)}</p></div>`;
  const note = (t, k = 'in') => `<div class="cw-note ${k}">${ic(k === 'in' ? 'help' : 'warn')}<p>${t}</p></div>`;
  const fld = (n, l, v = '', o = {}) =>
    `<label class="cw-f ${o.err ? 'bad' : ''}"><span>${esc(l)}${o.req ? ' <em aria-hidden="true">*</em>' : ''}</span><input name="${esc(n)}" value="${esc(v)}" autocomplete="off" spellcheck="false" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}${o.err ? ' aria-invalid="true"' : ''}>${o.err ? `<small role="alert">${esc(o.err)}</small>` : o.help ? `<small>${esc(o.help)}</small>` : ''}</label>`;
  const sel = (n, l, opts, v, o = {}) =>
    `<label class="cw-f ${o.err ? 'bad' : ''}"><span>${esc(l)}${o.req ? ' <em aria-hidden="true">*</em>' : ''}</span><select name="${esc(n)}"${o.live ? ` data-live="${o.live}"` : ''}><option value="">${esc(o.none || 'Select')}</option>${opts
      .map(x => {
        const [k, t] = Array.isArray(x) ? x : [x, x];
        return `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`;
      })
      .join('')}</select>${o.err ? `<small role="alert">${esc(o.err)}</small>` : ''}</label>`;
  const tabs = (act, list, cur) =>
    `<div class="cw-tabs" role="tablist">${list.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === cur}" data-act="${act}" data-v="${esc(k)}">${esc(t)}</button>`).join('')}</div>`;
  const donut = (parts, mid, sub) => {
    const T = parts.reduce((a, p) => a + p[1], 0) || 1;
    let o = 0;
    return `<div class="cw-donut"><svg viewBox="0 0 120 120" role="img" aria-label="${esc(parts.map(p => `${p[0]} ${p[1]}`).join(', '))}"><circle cx="60" cy="60" r="46" class="bg"/>${parts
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
  const pre = t => `<pre class="cw-pre" tabindex="0">${esc(t)}</pre>`;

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
    return `<svg class="cw-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(unit)} sur la dernière heure">${[0, 0.5, 1].map(f => `<line x1="44" x2="${W - 16}" y1="${Y(mx * f)}" y2="${Y(mx * f)}" class="gr"/><text x="38" y="${Y(mx * f) + 4}" class="ax e">${(mx * f).toFixed(mx < 5 ? 1 : 0)}</text>`).join('')}${['60 min', '45', '30', '15', 'now'].map((t, i) => `<text x="${X(i * 6)}" y="${H - 6}" class="ax">${t}</text>`).join('')}${S.map((s, i) => `<polyline class="s${i % 4}" points="${s.map((v, j) => `${X(j).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/>`).join('')}</svg>`;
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
  const newPolicy = () => ({ name: '', desc: '', topo: [], aar: [] });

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
      att: null,
      ft: null,
      dt: null,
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
    el.innerHTML = `<div class="cw-root"><header class="cw-top"></header><div class="cw-body"><nav class="cw-nav" aria-label="Menu principal"></nav><main class="cw-main" tabindex="-1"></main></div><div class="cw-toast" role="status" aria-live="polite"></div><div class="cw-layer"></div></div>`;
    const $ = s => el.querySelector(s),
      main = $('.cw-main'),
      nav = $('.cw-nav'),
      top = $('.cw-top'),
      layer = $('.cw-layer');
    let route = L.ui.route || 'monitor/overview';
    const seen = (p, o = {}) => {
      NS.record(L, 'ui', { p, ...o });
      lastRev = L.rev;
      ctx.changed();
    };
    const toast = t => {
      const x = $('.cw-toast');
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
      return `<div class="cw-tw">${o.nosearch ? (o.bar ? `<div class="cw-tb">${o.bar}</div>` : '') : `<div class="cw-tb"><label class="cw-search">${ic('search')}<input type="search" data-q="${id}" value="${esc(V.q[id] || '')}" placeholder="Search" aria-label="Rechercher dans le tableau"></label>${o.bar || ''}<span class="cw-count">Total Rows: ${l.length}</span>${btn('csv', 'Export', { v: id, k: 'sm', off: !l.length })}</div>`}
      <div class="cw-scroll" tabindex="0" role="region" aria-label="${esc(o.label || 'Tableau')}"><table><thead><tr>${cols.map((c, i) => `<th scope="col"${s && s.i === i ? ` aria-sort="${s.d > 0 ? 'ascending' : 'descending'}"` : ''}>${c.v && !c.ns ? `<button type="button" data-act="sort" data-v="${id}|${i}">${esc(c.t)}<i>${s && s.i === i ? (s.d > 0 ? '▲' : '▼') : ''}</i></button>` : esc(c.t)}</th>`).join('')}</tr></thead><tbody>${cut.map(r => `<tr class="${o.cls ? o.cls(r) : ''}">${cols.map(c => `<td>${c.h ? c.h(r) : esc(val(c, r))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}">${empty(o.none || 'No data available', o.noneD || 'Aucune ligne à afficher.')}</td></tr>`}</tbody></table></div>${pages > 1 ? `<div class="cw-pg">${btn('page', 'Previous', { v: id + '|' + (p - 1), off: !p, k: 'sm' })}<span>${p + 1} / ${pages}</span>${btn('page', 'Next', { v: id + '|' + (p + 1), off: p >= pages - 1, k: 'sm' })}</div>` : ''}</div>`;
    }
    const menu = (id, items) =>
      `<div class="cw-menu"><button type="button" class="cw-btn ico" data-act="pop" data-v="${esc(id)}" aria-haspopup="menu" aria-expanded="${pop === id}" aria-label="Actions">${ic('dots')}</button>${pop === id ? `<div role="menu" class="cw-pop">${items.map(([a, t, v, off]) => `<button type="button" role="menuitem" data-act="${a}" data-v="${esc(v)}"${off ? ' disabled' : ''}>${esc(t)}</button>`).join('')}</div>` : ''}</div>`;
    const head = (t, x = '', d = '') =>
      `<div class="cw-head"><div><p class="cw-crumb">${esc((ALL.find(a => route.startsWith(a.r)) || { s: 'Monitor' }).s)}</p><h2>${esc(t)}</h2>${d ? `<p>${d}</p>` : ''}</div><div class="cw-acts">${x}</div></div>`;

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
        `<div class="cw-strip">${[
          ['vSmart', CTLS.length, 'ok'],
          ['WAN Edges', `${up.length}/${E.length}`, up.length === E.length ? 'ok' : 'ko'],
          ['vBond', 1, 'ok'],
          ['vManage', 1, 'ok'],
          ['Certificate Status', inv ? `${inv} Invalid` : 'All Valid', inv ? 'wa' : 'ok'],
          ['Active policy', (L.st.mgr.policies.find(p => p.active) || { name: 'None' }).name, 'nu'],
        ]
          .map(([t, v, k]) => `<div class="${k}"><span>${t}</span><b>${esc(v)}</b></div>`)
          .join('')}</div>
    <div class="cw-grid">${card(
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
    ${card('Transport Health', transport())}<div class="cw-grid two">${card('Tunnels to watch', bad.length ? `<ul class="cw-list">${bad.map(t => `<li><div><b>${esc(t.name)}</b><small>Loss ${t.b.loss} % · Latency ${t.b.lat} ms · Jitter ${t.b.jit} ms</small></div>${chip(t.st === 'Down' ? 'Down' : grade(t.q))}</li>`).join('')}</ul>` : empty('No degraded tunnel', 'Tous les tunnels respectent les seuils.'))}${card(
      'Top Alarms',
      L.st.mgr.alarms.length
        ? `<ul class="cw-list">${L.st.mgr.alarms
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
            { t: 'Control', v: r => r.c, h: r => (r.n ? `<span class="${r.c === r.cx ? '' : 'cw-bad'}">${r.c}/${r.cx}</span>` : '—') },
            { t: 'BFD', v: r => r.b, h: r => (r.n ? `<span class="${r.b === r.bt && r.bt ? '' : 'cw-bad'}">${r.b}/${r.bt}</span>` : '—') },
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
          `<button type="button" class="cw-back" data-act="go" data-v="monitor/devices">${ic('chev')}Devices</button><div class="cw-dev">${ic('router')}<div><h2>${esc(hostName(e))}</h2><p>${esc(leaf(e.cfg.system, 'system-ip') || 'no system-ip')} · ${esc(siteName(edgeSite(e)))} · ${esc(e.model)}</p></div>${chip(ok ? 'Reachable' : 'Unreachable')}</div>` +
          `<div class="cw-dgrid"><nav class="cw-dnav" aria-label="Rubriques de l'équipement">${DT.map(([k, t]) => `<button type="button" data-act="go" data-v="monitor/devices/${n}/${k}"${k === tab ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</nav><div class="cw-dbody">`,
        ft = '</div></div>';
      if (tab === 'system')
        return (
          hd +
          `<div class="cw-grid two">${card(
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
          `<div class="cw-ctl"><svg viewBox="0 0 560 170" role="img" aria-label="Connexions de contrôle">${[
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
        `<div class="cw-rt">${sel(
          'rt',
          'Device Options',
          RT.map(r => r[0]),
          V.rt,
          { live: 'rt', none: 'Search or select a command' },
        )}${o ? `<p class="cw-eq">Équivalent au terminal : <code>${esc(o[1])}</code></p>` : ''}</div>` +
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
        `<form class="cw-form" data-form="trouble" data-v="${e.name}"><div class="cw-fg">${sel(
          'vpn',
          'VPN',
          ifs.map(v => [v, `VPN - ${v} (${VPNS[v] || ''})`]),
          s.vpn ?? ifs[0],
          { req: 1 },
        )}${fld('dst', 'Destination IP', s.dst ?? '', { req: 1, ph: '10.1.10.10' })}${t === 'flow' ? sel('app', 'Application', APPS, s.app || '') + fld('dscp', 'DSCP', s.dscp || '', { ph: '0-63' }) + `<label class="cw-ck"><input type="checkbox" name="all"${s.all ? ' checked' : ''}>All Paths</label>` : ''}</div>${V.err.trouble ? note(esc(V.err.trouble), 'wa') : ''}<div><button class="cw-btn pri" type="submit"><span>${t === 'flow' ? 'Simulate' : t === 'ping' ? 'Ping' : 'Start'}</span></button></div></form>${r}`
      );
    }
    function flowOut(e, s) {
      const r = NS.path(L, e.name, +s.vpn, s.dst, { app: s.app, dscp: s.dscp }),
        lg = r.legs.find(l => l.tun),
        BGP = r.nbr || r.legs.some(l => l.nbr);
      if (!lg)
        return r.ok
          ? note(`Destination locale ou sortie directe : ${BGP ? 'voisin du LAN' : r.out ? 'route statique' : 'réseau connecté'}. Aucun tunnel n'est emprunté.`)
          : note(
              `Next Hop: <b>Blackhole</b>. ${{ noroute: 'Aucune route vers cette destination dans cette VPN.', notunnel: 'Une route existe, mais aucun tunnel utilisable.', noreturn: 'Le voisin du LAN ne connaît pas la route de retour.', loop: 'Le paquet tourne entre deux routeurs.', strict: 'Aucun tunnel ne respecte la SLA, et la règle est « strict ».', static: "La route par défaut mène hors de l'overlay." }[r.why] || ''}`,
              'wa',
            );
      const li = s.all ? lg.tun : [lg.use],
        ru = lg.rule;
      return `<div class="cw-flow">${r.hops.map((h, i) => `<div class="n">${ic('router')}<b>${esc(hostName(L.st.edges[h]))}</b><small>${esc(leaf(L.st.edges[h].cfg.system, 'system-ip'))}</small></div>${r.legs[i] ? `<div class="l">${!r.legs[i].tun ? `<span>${esc(r.legs[i].nbr)}<small>LAN</small></span>` : (i ? [r.legs[i].use] : li).map(b => `<span class="c-${b.a.color}">${b.a.color}<small>${b.loss} % · ${b.lat} ms</small></span>`).join('')}</div>` : ''}`).join('')}</div>${ru ? note(`Règle <b>${esc(ru.pol)}</b>, séquence ${ru.seq}, SLA <b>${esc((ru.sla || {}).name || '—')}</b>. ${{ preferred: 'La preferred color respecte la SLA : elle est choisie.', sla: 'La preferred color ne respecte pas la SLA : le flux prend un autre tunnel conforme.', nosla: 'Aucun tunnel ne respecte la SLA : tous restent utilisables.', backup: 'Aucun tunnel conforme : la couleur de secours est utilisée.' }[lg.note] || ''}`) : note('Aucune règle de routage applicatif pour ce flux : les tunnels équivalents se le partagent (ECMP).')}${r.ok ? '' : note("Le paquet n'arrive pas à destination : il s'arrête sur " + esc(r.at) + '.', 'wa')}`;
    }
    // Santé par color : moyenne des tunnels actifs qui sortent par ce transport
    const transport = () => {
      const T = tunnels(L),
        C = [...new Set(T.map(t => t.b.a.color))].sort(),
        avg = (l, k) => (l.length ? Math.round((l.reduce((a, t) => a + t.b[k], 0) / l.length) * 10) / 10 : '—');
      return C.length
        ? `<table class="cw-mini"><thead><tr><th>Color</th><th>Up</th><th>Loss (%)</th><th>Latency (ms)</th><th>Jitter (ms)</th><th>Quality</th></tr></thead><tbody>${C.map(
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
        `<div class="cw-scroll" tabindex="0" role="region" aria-label="Respect des SLA"><table class="cw-mx"><thead><tr><th scope="col">Tunnel</th>${S.map(([n]) => `<th scope="col">${esc(n)}</th>`).join('')}</tr></thead><tbody>${T.map(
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
          `<div class="cw-seg" role="group" aria-label="Mesure affichée">${Object.entries(K)
            .map(([k, t]) => btn('metric', t, { v: k, pressed: V.metric === k }))
            .join('')}</div>${
            l.length
              ? chart(l.slice(0, 4), V.metric, K[V.metric]) +
                `<ul class="cw-lgd">${l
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
            { t: 'Protocol', v: x => ({ C: 'connected', S: 'static', m: 'omp', B: 'bgp', O: 'ospf' })[x.r.code] },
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
        `<ul class="cw-tree"><li><div>${ic('globe')}<b>Global</b></div><ul>${Object.entries(by)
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
                { t: 'Mode', v: k => (k.tpl ? 'vManage' : 'CLI') },
                { t: 'Assigned Template', v: k => k.tpl || '—' },
                {
                  t: 'Device Status',
                  v: k => (k.tpl ? (eOf(k) && reach(L, eOf(k)) ? 'In Sync' : 'Sync Pending') : ''),
                  h: k => (k.tpl ? chip(eOf(k) && reach(L, eOf(k)) ? 'In Sync' : 'Sync Pending') : '—'),
                },
                {
                  t: 'Actions',
                  h: k =>
                    menu('cd' + k.chassis, [
                      ['runcfg', 'Running Configuration', k.chassis, !eOf(k)],
                      ['bringup', 'Device Bring Up', k.chassis, !eOf(k)],
                      ['tochange', 'Change Device Values', k.chassis, !k.tpl],
                      ['detach', 'Change to CLI mode', k.chassis, !k.tpl],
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
                    `<div class="cw-seg v" role="group" aria-label="Validité de ${esc(k.host || k.chassis)}">${['invalid', 'staging', 'valid'].map(s => `<button type="button" class="${s}" data-act="validity" data-v="${esc(k.chassis)}|${s}" aria-pressed="${k.valid === s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div>`,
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

    // ---------------------------------------------------------- Configuration : modèles
    // ---------------------------------------------------------- Configuration : templates
    const SC = [
      ['d', 'Default'],
      ['g', 'Global'],
      ['v', 'Device Specific'],
    ];
    P['configuration/templates'] = () => {
      if (V.att) return attachView();
      if (V.ft) return ftEditor();
      if (V.dt) return dtEditor();
      const t = V.tab.tp || 'device',
        M = L.st.mgr;
      const status = d => (NS.attached(L, d.name).some(k => (NS.dev(L, k.chassis) || {}).pend) ? 'Sync Pending' : 'In Sync');
      return (
        head(
          'Templates',
          t === 'device'
            ? btn('dtnew', 'Create Template: From Feature Template', { v: 'feature', k: 'pri', ic: 'plus' }) + btn('dtnew', 'CLI Template', { v: 'cli', ic: 'plus' })
            : btn('ftnew', 'Add Template', { k: 'pri', ic: 'plus' }),
        ) +
        tabs(
          'tab',
          [
            ['tp|device', 'Device Templates'],
            ['tp|feature', 'Feature Templates'],
          ],
          'tp|' + t,
        ) +
        (t === 'device'
          ? table(
              'tpd',
              [
                { t: 'Name', v: x => x.name, h: x => `<b>${esc(x.name)}</b>` },
                { t: 'Description', v: x => x.desc },
                { t: 'Type', v: x => (x.kind === 'cli' ? 'CLI' : 'Feature') },
                { t: 'Device Model', v: x => x.model },
                { t: 'Feature Templates', v: x => NS.partNames(x).length },
                { t: 'Devices Attached', v: x => NS.attached(L, x.name).length },
                { t: 'Template Status', v: status, h: x => chip(status(x)) },
                {
                  t: 'Actions',
                  h: x =>
                    menu('tp' + x.name, [
                      ['dtedit', 'Edit', x.name],
                      ['dtview', 'View', x.name],
                      ['attach', 'Attach Devices', x.name],
                      ['dtvals', 'Change Device Values', x.name, !NS.attached(L, x.name).length],
                      ['dtcopy', 'Copy', x.name],
                      ['dtdel', 'Delete', x.name],
                    ]),
                },
              ],
              M.dt,
              { label: 'Device templates', none: 'No device template', noneD: 'Les sites de cette mission sont configurés en CLI.' },
            )
          : table(
              'tpf',
              [
                { t: 'Name', v: x => x.name, h: x => link('ftedit', x.name, x.name) },
                { t: 'Description', v: x => x.desc },
                { t: 'Type', v: x => NS.FTYPES[x.type].t },
                { t: 'Device Model', v: () => 'C8000v' },
                { t: 'Device Templates', v: x => M.dt.filter(d => NS.partNames(d).includes(x.name)).length },
                { t: 'Devices Attached', v: x => M.dt.filter(d => NS.partNames(d).includes(x.name)).reduce((n, d) => n + NS.attached(L, d.name).length, 0) },
                {
                  t: 'Actions',
                  h: x =>
                    menu('tf' + x.name, [
                      ['ftedit', 'Edit', x.name],
                      ['ftcopy', 'Copy', x.name],
                      ['ftdel', 'Delete', x.name],
                    ]),
                },
              ],
              M.ft,
              { label: 'Feature templates', none: 'No feature template' },
            ))
      );
    };
    // Éditeur d'un feature template : chaque champ porte une portée (Default, Global, Device Specific) et une valeur
    function ftEditor() {
      const x = V.ft,
        d = x.d;
      if (!d.type)
        return (
          head('Feature Template > Add Template', btn('ftcancel', 'Cancel'), 'Select a template type. Device model : C8000v.') +
          `<div class="cw-grid">${Object.entries(NS.FTYPES)
            .map(
              ([k, t]) =>
                `<button type="button" class="cw-wf" data-act="fttype" data-v="${k}">${ic('config')}<b>${esc(t.t)}</b><span>${esc({ system: 'Identité, organisation, vBond', security: 'Clés, anti-rejeu, intégrité', bfd: 'Hello par color', omp: 'Chemins, overlay AS', vpn: 'VPN 0 ou VPN de service, routes, annonces OMP', eth: 'Adresses, tunnel, color, TLOC extension', bgp: 'Voisin et redistribution', cli: 'Lignes de CLI ajoutées telles quelles' }[k])}</span></button>`,
            )
            .join('')}</div>`
        );
      const T = NS.FTYPES[d.type];
      const row = ([k, label, ty, sc, sug]) => {
        const c = d.v[k],
          s = c ? c.s : 'd',
          val = c ? c.x : '';
        const w =
          s === 'd'
            ? '<em class="cw-mut">default</em>'
            : s === 'v'
              ? `<span class="cw-var">[<input name="x_${k}" value="${esc(val)}" aria-label="Variable de ${esc(label)}" spellcheck="false" autocomplete="off">]</span>`
              : Array.isArray(ty)
                ? `<select name="x_${k}" aria-label="${esc(label)}"><option value="">Select</option>${ty.map(o => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
                : ty === 'text'
                  ? `<textarea name="x_${k}" rows="8" aria-label="${esc(label)}" spellcheck="false">${esc(val)}</textarea>`
                  : `<input name="x_${k}" value="${esc(val)}" aria-label="${esc(label)}" spellcheck="false" autocomplete="off">`;
        void sc;
        void sug;
        return `<div class="cw-ftr ${ty === 'text' ? 'wide' : ''} ${V.err[k] ? 'bad' : ''}"><span>${esc(label)}</span><select name="s_${k}" data-live="ftscope" aria-label="Portée de ${esc(label)}">${SC.map(([v, t]) => `<option value="${v}"${v === s ? ' selected' : ''}>${t}</option>`).join('')}</select><div>${w}${V.err[k] ? `<small role="alert">${esc(V.err[k])}</small>` : ''}</div></div>`;
      };
      return (
        head(`Feature Template > ${esc(T.t)}`, btn('ftcancel', 'Cancel')) +
        `<form class="cw-form" data-form="ft"><div class="cw-fg">${fld('name', 'Template Name', d.name, { req: 1, err: V.err.name })}${fld('desc', 'Description', d.desc, { req: 1 })}</div>${note("<b>Default</b> laisse la valeur du produit. <b>Global</b> fixe la même valeur pour tous les équipements. <b>Device Specific</b> crée une variable, demandée à l'attachement.")}${card('Basic Configuration', `<div class="cw-ftg">${T.f.map(row).join('')}</div>`)}<div class="cw-foot">${btn('ftprev', 'Preview CLI')}<button type="submit" class="cw-btn pri"><span>${x.isNew ? 'Save' : 'Update'}</span></button></div></form>`
      );
    }
    function dtEditor() {
      const x = V.dt,
        d = x.d,
        M = L.st.mgr,
        by = (ty, f) => M.ft.filter(t => t.type === ty && (!f || f(t))).map(t => t.name),
        vpnNo = t => ((t.v || {}).vpn || {}).x,
        S = (n, l, o, v, r) => sel(n, l, o, v || '', { none: 'None', req: r, err: V.err[n] });
      const base = `<div class="cw-fg">${fld('name', 'Template Name', d.name, { req: 1, err: V.err.name })}${fld('desc', 'Description', d.desc)}<label class="cw-f"><span>Device Model</span><input value="C8000v" disabled></label></div>`;
      const foot = `<div class="cw-foot">${btn('dtprev', 'Preview CLI')}<button type="submit" class="cw-btn pri"><span>${x.isNew ? 'Create' : 'Update'}</span></button></div></form>`;
      if (d.kind === 'cli')
        return (
          head('Device Template > CLI Template', btn('dtcancel', 'Cancel'), "Configuration complète, en texte. Une variable s'écrit <code>{{nom}}</code>.") +
          `<form class="cw-form" data-form="dt">${base}<label class="cw-f"><span>CLI Configuration <em aria-hidden="true">*</em></span><textarea name="text" rows="18" spellcheck="false">${esc(d.text || '')}</textarea>${V.err.text ? `<small role="alert">${esc(V.err.text)}</small>` : ''}</label>` +
          foot
        );
      const p = d.parts,
        eth = by('eth');
      return (
        head('Device Template > From Feature Template', btn('dtcancel', 'Cancel'), "Un device template assemble des feature templates pour un modèle d'équipement.") +
        `<form class="cw-form" data-form="dt">${base}${card('Basic Information', `<div class="cw-fg">${S('system', 'Cisco System', by('system'), p.system, 1)}${S('omp', 'Cisco OMP', by('omp'), p.omp)}${S('bfd', 'Cisco BFD', by('bfd'), p.bfd)}${S('security', 'Cisco Security', by('security'), p.security)}</div>`)}` +
        card(
          'Transport & Management VPN',
          `<div class="cw-fg">${S(
            'vpn0',
            'Cisco VPN 0',
            by('vpn', t => vpnNo(t) === '0'),
            p.vpn0,
            1,
          )}${[0, 1, 2].map(i => S('if0_' + i, `Cisco VPN Interface Ethernet ${i + 1}`, eth, (p.vpn0if || [])[i])).join('')}</div>`,
        ) +
        card(
          'Service VPN',
          (p.svc || [])
            .map(
              (s, i) =>
                `<div class="cw-svc"><div class="cw-fg">${S(
                  `sv_${i}`,
                  `Service VPN ${i + 1}`,
                  by('vpn', t => vpnNo(t) !== '0'),
                  s.vpn,
                )}${[0, 1].map(j => S(`si_${i}_${j}`, `Interface Ethernet ${j + 1}`, eth, (s.ifs || [])[j])).join('')}${S(`sb_${i}`, 'Cisco BGP', by('bgp'), s.bgp)}</div>${btn('svcdel', 'Remove VPN', { v: i, k: 'sm', ic: 'trash' })}</div>`,
            )
            .join('') + `<div class="cw-row">${btn('svcadd', 'Add VPN', { ic: 'plus', k: 'sm' })}</div>`,
        ) +
        card('Additional Templates', `<div class="cw-fg">${S('cli', 'CLI Add-On Template', by('cli'), p.cli)}</div>`) +
        foot
      );
    }
    // Attachement par lot : choisir les équipements, saisir ou coller les valeurs, relire, pousser
    const attDev = id => L.st.mgr.list.find(k => k.chassis === id);
    const csvOf = (a, need) => ['csv-deviceId,' + need.join(','), ...a.ids.map(id => [id, ...need.map(k => (a.vars[id] || {})[k] || '')].join(','))].join('\n');
    function attachView() {
      const a = V.att,
        d = NS.dtOf(L, a.dt),
        need = NS.varsOf(NS.dtText(L, d)),
        S = ['Attach Devices', 'Device Values', 'Configure Devices'];
      let b = '';
      if (a.step === 0)
        b = card(
          'Attach Devices',
          `<p class="cw-p">Attach device from the list below. Coche un ou plusieurs équipements du modèle ${esc(d.model)}.</p><div class="cw-opts">${L.st.mgr.list
            .filter(k => k.model === d.model)
            .map(
              k =>
                `<label class="cw-opt"><input type="checkbox" data-live="attdev" value="${esc(k.chassis)}"${a.ids.includes(k.chassis) ? ' checked' : ''}><span><b>${esc(k.host || 'no hostname')}</b><small>${esc(k.chassis)}${k.tpl ? ' · ' + esc(k.tpl) : ''}</small></span>${chip({ valid: 'Valid', staging: 'Staging', invalid: 'Invalid' }[k.valid])}</label>`,
            )
            .join(
              '',
            )}</div>${V.err.att ? note(esc(V.err.att), 'wa') : ''}<div class="cw-foot">${btn('attcancel', 'Cancel')}${btn('attnext', 'Attach', { k: 'pri' })}</div>`,
        );
      if (a.step === 1)
        b = card(
          'Update Device Template',
          `${a.why ? note(esc(a.why), 'wa') : ''}<div class="cw-row">${btn('attcsv', a.csv ? 'Edit in table' : 'Upload CSV', { pressed: a.csv })}</div>` +
            (a.csv
              ? `<form class="cw-form" data-form="attcsv"><label class="cw-f"><span>Une ligne par équipement, valeurs séparées par des virgules</span><textarea name="csv" rows="7" spellcheck="false">${esc(csvOf(a, need))}</textarea></label><div class="cw-foot"><button type="submit" class="cw-btn pri"><span>Load</span></button></div></form>`
              : `<form class="cw-form" data-form="att"><div class="cw-scroll" tabindex="0" role="region" aria-label="Valeurs par équipement"><table class="cw-vals"><thead><tr><th scope="col">Variable</th>${a.ids.map(id => `<th scope="col">${esc(attDev(id).host || id)}</th>`).join('')}</tr></thead><tbody>${need
                  .map(
                    k =>
                      `<tr><th scope="row">${esc(NS.varInfo(L, d, k).label)}</th>${a.ids
                        .map((id, i) => {
                          const e = ((a.bad || {})[id] || {})[k];
                          return `<td class="${e ? 'bad' : ''}"><input name="${i}|${k}" value="${esc((a.vars[id] || {})[k] ?? '')}" aria-label="${esc(k)} de ${esc(attDev(id).host || id)}" spellcheck="false" autocomplete="off">${e ? `<small role="alert">${esc(e)}</small>` : ''}</td>`;
                        })
                        .join('')}</tr>`,
                  )
                  .join(
                    '',
                  )}</tbody></table></div><div class="cw-foot">${btn('attcancel', 'Cancel')}${btn('attback', 'Back')}<button type="submit" class="cw-btn pri"><span>Next</span></button></div></form>`),
        );
      if (a.step === 2) {
        const id = a.cur || a.ids[0],
          txt = NS.expand(NS.fill(NS.dtText(L, d), a.vars[id] || {}));
        b = card(
          'Config Preview',
          `<div class="cw-row"><div class="cw-seg" role="group" aria-label="Équipement">${a.ids.map(i => btn('attcur', attDev(i).host || i.slice(-4), { v: i, pressed: i === id })).join('')}</div><div class="cw-seg" role="group" aria-label="Vue de la configuration">${btn('attv', 'Config Preview', { v: 'full', pressed: a.view === 'full' })}${btn('attv', 'Config Diff', { v: 'diff', pressed: a.view !== 'full' })}</div></div>${a.view === 'full' ? pre(txt) : diffView(id, txt)}<div class="cw-foot">${btn('attback', 'Back')}${btn('attdo', `Configure Devices (${a.ids.length})`, { k: 'pri' })}</div>`,
        );
      }
      return head(a.dt) + stepper(S, a.step) + b;
    }
    function diffView(id, txt) {
      const e = NS.dev(L, id);
      let nw;
      try {
        nw = NS.text(NS.EDGE, NS.parse(NS.EDGE, txt));
      } catch (x) {
        return note(esc(x.message), 'wa') + pre(txt);
      }
      const old = e ? NS.text(NS.EDGE, e.cfg) : [],
        A = new Set(old),
        B = new Set(nw);
      return `<div class="cw-diff" tabindex="0">${old
        .filter(l => !B.has(l))
        .map(l => `<div class="d">- ${esc(l)}</div>`)
        .join('')}${nw.map(l => `<div class="${A.has(l) ? '' : 'a'}">${A.has(l) ? '  ' : '+ '}${esc(l)}</div>`).join('')}</div>`;
    }
    const stepper = (S, i) =>
      `<ol class="cw-steps">${S.map((s, k) => `<li class="${k < i ? 'done' : k === i ? 'on' : ''}"${k === i ? ' aria-current="step"' : ''}><i>${k < i ? ic('check') : k + 1}</i><span>${esc(s)}</span></li>`).join('')}</ol>`;
    // Ouvre l'étape des valeurs pour des équipements déjà attachés
    const askVals = (dt, ids, why, bad) => {
      V.ft = V.dt = null;
      V.att = { dt, step: 1, ids, bad, why, vars: Object.fromEntries(ids.map(i => [i, { ...attDev(i).vars }])) };
      paint();
    };
    const saved = r => {
      changed();
      if (r.need) {
        askVals(r.need.dt, r.need.ids, 'Le template modifié demande de nouvelles valeurs pour les équipements déjà attachés.', r.need.bad);
        return;
      }
      paint();
      if (r.task) taskDlg(r.task);
    };

    // ---------------------------------------------------------- Cloud onRamp for Multicloud
    P['configuration/multicloud'] = () => {
      const C = L.st.mgr.cloud,
        t = V.tab.mc || 'setup',
        TB = [
          ['mc|setup', 'Setup'],
          ['mc|discover', 'Discover'],
          ['mc|manage', 'Manage'],
        ],
        top =
          head(
            'Cloud onRamp for Multicloud',
            '',
            'Workflows : associer un compte, découvrir les réseaux privés, créer la passerelle, puis dire quelle VPN parle à quel tag.',
          ) + tabs('tab', TB, 'mc|' + t);
      if (!C) return top + empty('No cloud account associated', "Cette mission n'utilise pas de cloud. La mission 8 en contient un.");
      if (t === 'setup')
        return (
          top +
          `<div class="cw-grid two">${card(
            'Associate Cloud Account',
            kv([
              ['Cloud Provider', esc(C.prov)],
              ['Cloud Account Name', esc(C.acct)],
              ['Log in to AWS With', 'IAM Role'],
              ['Use for Cloud Gateway', 'Yes'],
            ]),
          )}${card(
            'Cloud Global Settings',
            kv([
              ['Cloud Gateway Solution', 'Transit Gateway - VPN based (using TVPC)'],
              ['Software Image', 'C8000v · 17.09.04a'],
              ['Instance Size', 'c5n.large (2 CPU)'],
              ['Cloud Gateway BGP ASN Offset', '64520'],
              ['IP Subnet Pool', '10.90.0.0/16'],
            ]),
          )}</div>` +
          note(
            "Azure passe par un <b>Virtual WAN Hub</b>, Google Cloud par un <b>Network Connectivity Center</b>. L'enchaînement reste le même : compte, découverte, passerelle, intention.",
          )
        );
      if (t === 'discover')
        return (
          top +
          table(
            'vpc',
            [
              { t: 'Cloud Region', v: () => C.region },
              { t: 'Host VPC Name', v: v => v.name, h: v => `<b>${esc(v.name)}</b>` },
              { t: 'Host VPC ID', v: v => v.id, h: v => `<code>${v.id}</code>` },
              { t: 'CIDR', v: v => v.cidr, h: v => `<code>${v.cidr}</code>` },
              {
                t: 'Host VPC Tag',
                v: v => v.tag || '',
                h: v =>
                  `<select class="cw-in" data-live="tag" data-id="${v.id}" aria-label="Tag de ${esc(v.name)}"><option value="">none</option>${C.tags.map(x => `<option${x === v.tag ? ' selected' : ''}>${x}</option>`).join('')}</select>`,
              },
            ],
            C.vpcs,
            { label: 'Host Private Networks' },
          ) +
          `<form class="cw-form cw-box" data-form="tag"><div class="cw-fg">${fld('tag', 'Tag Actions · Add Tag', '', { ph: 'NOM_DU_TAG', err: V.err.tag })}</div><div><button type="submit" class="cw-btn"><span>Add</span></button></div></form>`
        );
      const vp = [...new Set(NS.edgesOf(L).flatMap(e => NS.vrfs(e)))].sort((a, b) => a - b);
      return (
        top +
        card(
          'Cloud Gateway',
          kv([
            ['Cloud Gateway Name', esc(C.gw)],
            ['Region', esc(C.region)],
            ['Devices', C.edges.map(n => link('go', n, `monitor/devices/${n}/system`)).join(' ')],
            ['Status', chip('Up')],
          ]),
        ) +
        card(
          'Intent Management · Cloud Connectivity',
          `<p class="cw-p">Coche une case pour relier une VPN de l'overlay aux réseaux privés qui portent ce tag. Les routes arrivent en BGP dans la passerelle, puis dans OMP.</p><div class="cw-scroll" tabindex="0" role="region" aria-label="Intentions"><table class="cw-mx"><thead><tr><th scope="col">Source \\ Destination</th>${C.tags.map(x => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${vp
            .map(
              v =>
                `<tr><th scope="row">VPN ${v} ${esc(VPNS[v] || '')}</th>${C.tags
                  .map(x => {
                    const on = (C.map[v] || []).includes(x);
                    return `<td><button type="button" class="cw-int" data-act="intent" data-v="${v}|${esc(x)}" aria-pressed="${on}">${on ? 'Mapped' : '—'}</button></td>`;
                  })
                  .join('')}</tr>`,
            )
            .join('')}</tbody></table></div>`,
        ) +
        card(
          'Reachable prefixes',
          `<ul class="cw-list">${vp
            .map(
              v =>
                `<li><div><b>VPN ${v}</b><small>${
                  C.vpcs
                    .filter(x => x.tag && (C.map[v] || []).includes(x.tag))
                    .map(x => `${x.name} ${x.cidr}`)
                    .join(' · ') || 'aucun réseau cloud'
                }</small></div></li>`,
            )
            .join('')}</ul>`,
        )
      );
    };

    // ---------------------------------------------------------- Configuration : politiques centralisées (base laissée au cours suivant)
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
              ? note("Les vSmarts sont en mode CLI : vManage ne peut pas leur pousser de politique tant qu'aucun template ne leur est attaché.", 'wa')
              : '') +
            table(
              'po',
              [
                { t: 'Name', v: p => p.name, h: p => `<b>${esc(p.name)}</b>` },
                { t: 'Description', v: p => p.desc },
                { t: 'Type', v: () => 'UI Policy Builder' },
                { t: 'Activated', v: p => String(p.active), h: p => (p.active ? chip('Active') : '<span class="cw-mut">false</span>') },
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
              { label: 'Politiques centralisées', none: 'No centralized policy', noneD: 'Sans politique : maillage complet, toutes les VPN circulent partout.' },
            )
          : t === 'local'
            ? note(
                "Une politique <b>localisée</b> est poussée au routeur par vManage, avec sa configuration : ACL, QoS, route policy. Elle ne passe pas par les vSmarts. Aurora n'en utilise pas encore.",
              ) + empty('No localized policy', 'Les ACL et la QoS locale se définiraient ici.')
            : lists())
      );
    };
    const LT = [
      ['app', 'Application'],
      ['site', 'Site'],
      ['vpn', 'VPN'],
      ['sla', 'SLA Class'],
    ];
    function lists() {
      const k = V.gi,
        M = L.st.mgr,
        ed = V.led,
        R =
          k === 'sla'
            ? Object.entries(M.sla).map(([n, s]) => ({ n, e: `Loss ${s.loss || '—'} % · Latency ${s.latency || '—'} ms · Jitter ${s.jitter || '—'} ms` }))
            : Object.entries(M.lists[k]).map(([n, l]) => ({ n, e: l.join(', ') })),
        label = LT.find(x => x[0] === k)[1];
      const form = !ed
        ? ''
        : `<form class="cw-form cw-box" data-form="list"><div class="cw-fg">${fld('name', k === 'sla' ? 'SLA Class List Name' : `${label} List Name`, ed.name, { req: 1, err: V.err.name })}${k === 'sla' ? fld('loss', 'Loss (%)', ed.loss, { ph: '0-100', err: V.err.loss }) + fld('latency', 'Latency (ms)', ed.latency, { ph: '1-1000', err: V.err.latency }) + fld('jitter', 'Jitter (ms)', ed.jitter, { ph: '1-1000', err: V.err.jitter }) : k === 'app' ? `<fieldset class="cw-apps"><legend>Select Application</legend>${APPS.map(a => `<label class="cw-ck"><input type="checkbox" name="app" value="${a}"${(ed.val || []).includes(a) ? ' checked' : ''}>${a}</label>`).join('')}</fieldset>` : fld('val', k === 'site' ? 'Add Site' : 'Add VPN', (ed.val || []).join(','), { req: 1, ph: 'Example: 100 or 200 separated by commas or 1000-2000 by range', err: V.err.val })}</div><div class="cw-foot">${btn('lcancel', 'Cancel')}<button type="submit" class="cw-btn pri"><span>${ed.edit ? 'Save' : 'Add'}</span></button></div></form>`;
      return `<div class="cw-gi"><nav aria-label="Types de listes">${LT.map(([i, t]) => `<button type="button" data-act="gi" data-v="${i}"${i === k ? ' aria-current="true"' : ''}>${t}</button>`).join('')}</nav><div>${btn('lnew', k === 'sla' ? 'New SLA Class List' : `New ${label} List`, { ic: 'plus' })}${form}${table(
        'li-' + k,
        [
          { t: 'Name', v: r => r.n, h: r => `<b>${esc(r.n)}</b>` },
          { t: k === 'sla' ? 'Criteria' : 'Entries', v: r => r.e },
          {
            t: 'Action',
            h: r =>
              `<div class="cw-row">${btn('ledit', '', { v: r.n, ic: 'edit', k: 'ico', label: 'Modifier ' + r.n })}${btn('ldel', '', { v: r.n, ic: 'trash', k: 'ico', label: 'Supprimer ' + r.n })}</div>`,
          },
        ],
        R,
        { nosearch: 1, label: 'Listes', none: 'No list', noneD: "Crée une liste pour pouvoir l'utiliser dans la politique." },
      )}${k === 'sla' ? slaNow() : ''}</div></div>`;
    }
    const WS = ['Create Groups of Interest', 'Configure Topology and VPN Membership', 'Configure Traffic Rules', 'Apply Policies to Sites and VPNs'];
    const ln = k => Object.keys(L.st.mgr.lists[k]);
    function wizard() {
      const w = V.wiz,
        D = w.def;
      let b = '';
      if (w.step === 0) b = lists();
      if (w.step === 1) {
        const t = w.tt || 'topo',
          T = D.topo.map((x, i) => ({ ...x, i })).filter(x => (x.kind === 'member') === (t === 'member')),
          F = w.form;
        const f = !F
          ? ''
          : `<form class="cw-form cw-box" data-form="topo"><h4>${{ hub: 'Add Hub-and-Spoke Policy', mesh: 'Add Mesh Policy', member: 'Add VPN Membership Policy' }[F.kind]}</h4><div class="cw-fg">${fld('name', F.kind === 'member' ? 'VPN Membership Policy Name' : 'Name', F.name, { req: 1, err: V.err.name })}${sel('vpn', 'VPN List', ln('vpn'), F.vpn, { req: 1, err: V.err.vpn })}${F.kind === 'hub' ? sel('hubs', 'Hub', ln('site'), F.hubs, { req: 1, err: V.err.hubs, none: 'Select a site list' }) + sel('spokes', 'Spokes', ln('site'), F.spokes, { req: 1, err: V.err.spokes, none: 'Select a site list' }) : sel('sites', F.kind === 'member' ? 'Site List' : 'Mesh Region · Site List', ln('site'), F.sites, { req: 1, err: V.err.sites })}</div><div class="cw-foot">${btn('tcancel', 'Cancel')}<button type="submit" class="cw-btn pri"><span>Save</span></button></div></form>`;
        b =
          tabs(
            'ttab',
            [
              ['topo', 'Topology'],
              ['member', 'VPN Membership'],
            ],
            t,
          ) +
          `<div class="cw-row">${t === 'topo' ? btn('tadd', 'Add Topology: Hub-and-Spoke', { v: 'hub', ic: 'plus' }) + btn('tadd', 'Add Topology: Mesh', { v: 'mesh', ic: 'plus' }) : btn('tadd', 'Add VPN Membership Policy', { v: 'member', ic: 'plus' })}</div>${f}` +
          (t === 'topo' ? topoFig(T[0]) : '') +
          table(
            'wt' + t,
            [
              { t: 'Name', v: x => x.name, h: x => `<b>${esc(x.name)}</b>` },
              { t: 'Type', v: x => ({ hub: 'Hub-and-Spoke', mesh: 'Mesh', member: 'VPN Membership' })[x.kind] },
              { t: 'VPN List', v: x => x.vpn },
              { t: 'Sites', v: x => (x.kind === 'hub' ? `hub ${x.hubs} · spokes ${x.spokes}` : x.sites) },
              { t: 'Action', h: x => btn('tdel', '', { v: x.i, ic: 'trash', k: 'ico', label: 'Supprimer ' + x.name }) },
            ],
            T,
            {
              nosearch: 1,
              label: 'Topologies',
              none: t === 'topo' ? 'No topology' : 'No VPN membership',
              noneD:
                t === 'topo'
                  ? 'Sans topologie, chaque site monte des tunnels vers tous les autres.'
                  : 'Sans cette règle, chaque site reçoit les routes de toutes ses VPN.',
            },
          );
      }
      if (w.step === 2) {
        const t = w.rt || 'aar',
          F = w.rf;
        const seqF =
          F && F.seq !== undefined
            ? `<div class="cw-box in"><h4>Sequence Rule</h4><div class="cw-fg">${sel('app', 'Match · Application List', ln('app'), F.seq.app, { err: V.err.app })}${fld('dscp', 'Match · DSCP', F.seq.dscp, { ph: '0-63' })}${sel('sla', 'Action · SLA Class List', Object.keys(L.st.mgr.sla), F.seq.sla, { req: 1, err: V.err.sla })}${sel('color', 'Preferred Color', COLORS, F.seq.color)}${sel('backup', 'Backup SLA Preferred Color', COLORS, F.seq.backup)}<label class="cw-ck"><input type="checkbox" name="strict"${F.seq.strict ? ' checked' : ''}>Strict (drop if SLA not met)</label></div></div>`
            : '';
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
          (t !== 'aar'
            ? note(
                t === 'data'
                  ? "Une <b>data policy</b> agit sur le trafic lui-même : filtrer, marquer, sortir vers Internet en local (NAT DIA), imposer une TLOC. Cette mission n'en a pas besoin."
                  : 'Cflowd exporte des statistiques de flux vers un collecteur, comme NetFlow.',
              )
            : `<div class="cw-row">${btn('radd', 'Add Policy', { ic: 'plus' })}</div>${F ? `<form class="cw-form cw-box" data-form="aar"><h4>Add Application Aware Routing Policy</h4><div class="cw-fg">${fld('name', 'Name', F.name, { req: 1, err: V.err.name })}${sel('vpn', 'VPN List', ln('vpn'), F.vpn, { req: 1, err: V.err.vpn })}</div>${seqF}<div class="cw-foot">${btn('rcancel', 'Cancel')}<button type="submit" class="cw-btn pri"><span>Save Application Aware Routing Policy</span></button></div></form>` : ''}${table(
                'wr',
                [
                  { t: 'Name', v: r => r.name, h: r => `<b>${esc(r.name)}</b>` },
                  { t: 'VPN List', v: r => r.vpn },
                  {
                    t: 'Sequence',
                    v: r =>
                      r.seqs
                        .map(
                          s =>
                            `${s.app || (s.dscp !== '' ? 'dscp ' + s.dscp : 'any')} → SLA ${s.sla}${s.color ? ', preferred ' + s.color : ''}${s.strict ? ', strict' : ''}`,
                        )
                        .join(' ; '),
                  },
                  {
                    t: 'Action',
                    h: r =>
                      `<div class="cw-row">${btn('redit', '', { v: r.name, ic: 'edit', k: 'ico', label: 'Modifier ' + r.name })}${btn('rdel', '', { v: r.name, ic: 'trash', k: 'ico', label: 'Supprimer ' + r.name })}</div>`,
                  },
                ],
                D.aar,
                { nosearch: 1, label: 'Règles AAR', none: 'No application-aware routing policy' },
              )}`);
      }
      if (w.step === 3)
        b = `<form class="cw-form" data-form="save">${(w.bad || []).map(x => note(esc(x), 'wa')).join('')}<div class="cw-fg">${fld('name', 'Policy Name', D.name, { req: 1 })}${fld('desc', 'Policy Description', D.desc)}</div>${card('Topology', D.topo.length ? `<ul class="cw-list">${D.topo.map(t => `<li><div><b>${esc(t.name)}</b><small>${t.kind === 'hub' ? `Outbound Site List : ${esc(t.spokes)}` : t.kind === 'mesh' ? `Outbound Site List : ${esc(t.sites)}` : `Site List : ${esc(t.sites)}`}</small></div>${chip(t.kind === 'member' ? 'VPN Membership' : 'control-policy … out', 'nu')}</li>`).join('')}</ul>` : '<p class="cw-p">No topology in this policy.</p>')}${card('Application-Aware Routing', D.aar.length ? `<div class="cw-fg">${D.aar.map(r => sel('site_' + r.name, `${r.name} · Site List`, ln('site'), r.sites, { req: 1 })).join('')}</div>` : '<p class="cw-p">No application-aware routing policy.</p>')}<div class="cw-foot">${btn('wback', 'Back')}${btn('wprev', 'Preview')}<button type="submit" class="cw-btn pri"><span>Save Policy</span></button></div></form>`;
      return (
        head(w.edit ? `Centralized Policy > Edit > ${D.name}` : 'Centralized Policy > Add Policy', btn('wcancel', 'Cancel')) +
        stepper(WS, w.step) +
        b +
        (w.step < 3 ? `<div class="cw-foot">${w.step ? btn('wback', 'Back') : ''}${btn('wnext', 'Next', { k: 'pri' })}</div>` : '')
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
      return `<div class="cw-topo"><svg viewBox="0 0 640 190" role="img" aria-label="Topologie obtenue">${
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
        `<div class="cw-seg" role="group" aria-label="Filtre par color">${['all', ...colors].map(c => btn('tab', c === 'all' ? 'All colors' : c, { v: 'map|' + c, pressed: f === c })).join('')}</div><div class="cw-map"><svg viewBox="0 0 660 380" role="group" aria-label="Carte des tunnels de l'overlay">${lines}${nodes}</svg></div><ul class="cw-lgd map"><li><i class="k1"></i>biz-internet</li><li><i class="k2"></i>mpls</li><li><i class="k3"></i>session down</li></ul>` +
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
        `<div class="cw-grid two">${card(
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
            ? `<ul class="cw-list">${Object.entries(L.st.mgr.sla)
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
    // ---------------------------------------------------------- feature template : valeur globale, par défaut ou propre à l'équipement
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
              `<div class="cw-row">${btn('opclear', 'Clear Control Connections', { v: e.name, k: 'sm', off: !reach(L, e) })}${btn('ophop', 'Port Hop', { v: e.name, k: 'sm', off: !reach(L, e) })}</div>`,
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
      for (const t of D.topo || [])
        o.push(
          t.kind === 'hub'
            ? `<b>${esc(t.name)}</b> : les sites ${esc(nm(t.spokes))} ne reçoivent des vSmarts que les routes et les TLOC de ${esc(nm(t.hubs))}. Ils ne se connaissent plus entre eux.`
            : t.kind === 'mesh'
              ? `<b>${esc(t.name)}</b> : les sites ${esc(nm(t.sites))} se voient entre eux, et rien d'autre.`
              : `<b>${esc(t.name)}</b> : ${esc(nm(t.sites))} ne reçoit que les VPN de la liste ${esc(t.vpn)}.`,
        );
      for (const r of D.aar || [])
        for (const s of r.seqs)
          o.push(
            `<b>${esc(r.name)}</b> : dans ${esc(r.vpn)}, ${s.app ? 'les applications ' + esc(s.app) : 'le DSCP ' + esc(s.dscp)} doivent tenir la SLA ${esc(s.sla)}${s.color ? `, de préférence par ${esc(s.color)}` : ''}. ${s.strict ? 'Si aucun tunnel ne convient, le trafic est jeté.' : 'Si aucun tunnel ne convient, il passe quand même.'}`,
          );
      return `<ul class="cw-plain">${o.map(x => `<li>${x}</li>`).join('') || '<li>Aucune règle pour le moment.</li>'}</ul>`;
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
          via = r.x.hops.slice(1, -1).map(h => hostName(L.st.edges[h])),
          one = r.x.ok !== r.y.ok;
        return `<td class="${r.ok ? (via.length ? 'via' : 'ok') : 'ko'}">${r.ok ? (via.length ? `via ${esc(via.join(', '))}` : 'direct') : one ? 'aller simple' : 'bloqué'}</td>`;
      };
      return `<div class="cw-scroll" tabindex="0" role="region" aria-label="Matrice de connectivité"><table class="cw-mx"><thead><tr><th scope="col">De / vers</th>${E.map(e => `<th scope="col">${esc(hostName(e))}</th>`).join('')}</tr></thead><tbody>${E.map(a => `<tr><th scope="row">${esc(hostName(a))}</th>${E.map(b => cell(a, b)).join('')}</tr>`).join('')}</tbody></table></div>`;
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
      for (const t of L.st.mgr.dt) if (t.name.toLowerCase().includes(s)) o.push(['config', t.name, 'Device Template', 'configuration/templates']);
      return o.slice(0, 8);
    }
    const drawFound = () => {
      const b = top.querySelector('.cw-found'),
        i = top.querySelector('[data-gs]');
      if (!b || !i) return;
      const l = results(i.value);
      i.setAttribute('aria-expanded', String(!!l.length));
      b.hidden = i.value.trim().length < 2;
      b.innerHTML =
        l.map(([k, t, d, r]) => `<button type="button" data-act="go" data-v="${esc(r)}">${ic(k)}<b>${esc(t)}</b><small>${esc(d)}</small></button>`).join('') ||
        '<p>No result</p>';
    };
    // ---------------------------------------------------------- groupes de configuration : profils et équipements associés
    // ---------------------------------------------------------- Tools, Maintenance, Administration, Workflows
    P['tools/ssh'] = () => {
      const s = V.ssh,
        l = NS.edgesOf(L).filter(e => reach(L, e));
      return (
        head('SSH Terminal', '', "Accès en lecture par la connexion de contrôle : vManage n'atteint que les équipements joignables.") +
        `<div class="cw-rt">${sel(
          'sshdev',
          'Device',
          l.map(e => [e.name, hostName(e)]),
          s.dev,
          { live: 'ssh' },
        )}</div>` +
        (s.dev
          ? `<div class="cw-ssh"><div class="o" tabindex="0">${esc(s.log.join('\n') || 'Commandes « show » uniquement. Exemple : show sdwan bfd summary')}</div><form data-form="ssh"><span>${esc(s.dev)}#</span><input name="cmd" autocomplete="off" spellcheck="false" aria-label="Commande"></form></div>`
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
      `<div class="cw-set">${[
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
      `<div class="cw-grid">${[
        ['Onboard WAN Edge Routers', "Valider un routeur et l'envoyer aux contrôleurs", 'configuration/certificates'],
        ['Cloud onRamp for Multicloud', 'Relier une VPN aux réseaux privés du cloud', 'configuration/multicloud'],
        ['Deploy Device Template', 'Attacher un modèle et saisir les variables', 'configuration/templates'],
        ['Build Centralized Policy', 'Topologie, VPN membership et règles de trafic', 'configuration/policies'],
      ]
        .map(([t, d, r]) => `<button type="button" class="cw-wf" data-act="go" data-v="${r}">${ic('flow')}<b>${t}</b><span>${d}</span></button>`)
        .join('')}</div>`;

    // ---------------------------------------------------------- fenêtres : dialogues et tâches
    function openDlg(t, b, o = {}) {
      back = el.ownerDocument.activeElement;
      dlg = { ok: o.ok, wide: o.wide };
      layer.innerHTML = `<div class="cw-scrim" data-act="dclose"></div><div class="cw-dlg ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(t)}"><header><h3>${esc(t)}</h3><button type="button" class="cw-btn ico" data-act="dclose" aria-label="Fermer">${ic('close')}</button></header><div class="b">${b}</div><footer>${o.ok ? btn('dclose', 'Cancel') + btn('dok', o.okt || 'OK', { k: 'pri' }) : btn('dclose', 'Close', { k: 'pri' })}</footer></div>`;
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
        `<p class="cw-p">Total Task : ${t.rows.length} | ${t.rows.every(r => r.st === 'Success') ? `Success : ${t.rows.length}` : t.rows.map(r => r.st).join(', ')}</p><table class="cw-mini"><thead><tr><th>Status</th><th>Message</th><th>Hostname</th></tr></thead><tbody>${t.rows.map(r => `<tr><td>${chip(r.st)}</td><td>${esc(r.msg)}</td><td>${esc(r.dev)}</td></tr>`).join('')}</tbody></table>`,
        { wide: 1 },
      );

    // ---------------------------------------------------------- actions
    const A = {
      csv: v => openDlg('Export · CSV', `<p class="cw-p">Lignes filtrées et triées comme à l'écran.</p>${pre(V.csv[v]())}`, { wide: 1 }),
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
        const m = el.querySelector('.cw-pop button:not(:disabled)');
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
            ? `<ul class="cw-list">${L.st.mgr.tasks.map(t => `<li><div><b>${esc(t.name)}</b><small>${when(t.t)} · ${t.rows.map(r => r.dev).join(', ')}</small></div>${chip(t.rows[0].st)}</li>`).join('')}</ul>`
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
          `<p class="cw-p">Are you sure you want to ${{ valid: 'validate', invalid: 'invalidate', staging: 'stage' }[s]} <b>${esc(k.host || c)}</b>?</p><p class="cw-p">${{ valid: "L'équipement pourra rejoindre l'overlay et transporter des données.", invalid: "L'équipement ne pourra plus s'authentifier auprès du vBond.", staging: "L'équipement s'authentifie et reçoit sa configuration, sans transporter de données." }[s]} Effectif après « Send to Controllers ».</p>`,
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
          `<ol class="cw-bring">${S.map(([t, k]) => `<li class="${k ? 'ok' : 'ko'}">${ic(k ? 'check' : 'close')}<b>${t}</b><span>${k ? 'Done' : 'Pending'}</span></li>`).join('')}</ol>${er.le ? note(`Dernière erreur : <b>${esc(er.le)}</b>${er.re !== 'NOERR' ? ` (distante : <b>${esc(er.re)}</b>)` : ''}. ${esc(NS.ERR[er.re !== 'NOERR' ? er.re : er.le])}`, 'wa') : ''}`,
        );
        seen('bringup', { d: e.name });
      },
      detach: v => {
        pop = null;
        openDlg('Change to CLI mode', '<p class="cw-p">Le template sera détaché. Le routeur garde sa configuration, mais tu devras le gérer en ligne de commande.</p>', {
          ok: () => {
            NS.detach(L, v);
            paint();
            changed();
          },
        });
      },
      tochange: v => {
        const k = attDev(v);
        pop = null;
        go('configuration/templates');
        askVals(k.tpl, [v]);
      },
      dtnew: k => {
        V.err = {};
        V.dt = {
          isNew: 1,
          d:
            k === 'cli'
              ? { name: '', desc: '', model: 'C8000v', kind: 'cli', text: '' }
              : { name: '', desc: '', model: 'C8000v', kind: 'feature', parts: { vpn0if: [], svc: [] } },
        };
        paint();
        main.scrollTop = 0;
        seen('dtnew');
      },
      dtedit: n => {
        pop = null;
        V.err = {};
        V.dt = { d: clone(NS.dtOf(L, n)) };
        paint();
        main.scrollTop = 0;
        seen('dtedit', { n });
      },
      dtcopy: n => {
        pop = null;
        V.err = {};
        V.dt = { isNew: 1, d: { ...clone(NS.dtOf(L, n)), name: n + '_Copy' } };
        paint();
      },
      dtdel: n => {
        pop = null;
        const m = NS.dropTpl(L, 'dt', n);
        paint();
        m ? toast(m) : changed();
      },
      dtview: n => {
        pop = null;
        paint();
        openDlg(n, pre(NS.dtText(L, NS.dtOf(L, n))), { wide: 1 });
        seen('dtview', { n });
      },
      dtvals: n => {
        pop = null;
        askVals(
          n,
          NS.attached(L, n).map(k => k.chassis),
        );
      },
      dtcancel: () => {
        V.dt = null;
        V.err = {};
        paint();
      },
      dtprev: () => {
        readDt();
        openDlg('Preview CLI', pre(NS.dtText(L, V.dt.d)));
      },
      svcadd: () => {
        readDt();
        (V.dt.d.parts.svc ||= []).push({ vpn: '', ifs: [] });
        paint();
      },
      svcdel: i => {
        readDt();
        V.dt.d.parts.svc.splice(+i, 1);
        paint();
      },
      ftnew: () => {
        V.err = {};
        V.ft = { isNew: 1, d: { name: '', desc: '', type: '', v: {} } };
        paint();
        main.scrollTop = 0;
      },
      fttype: k => {
        V.ft.d.type = k;
        for (const [f, , , sc, sug] of NS.FTYPES[k].f) if (sc !== 'd') V.ft.d.v[f] = { s: sc, x: sug || '' };
        paint();
        main.scrollTop = 0;
        focusForm();
      },
      ftedit: n => {
        pop = null;
        V.err = {};
        V.ft = { d: clone(NS.ftOf(L, n)) };
        paint();
        main.scrollTop = 0;
        seen('ftedit', { n });
      },
      ftcopy: n => {
        pop = null;
        V.err = {};
        V.ft = { isNew: 1, d: { ...clone(NS.ftOf(L, n)), name: n + '_Copy' } };
        paint();
      },
      ftdel: n => {
        pop = null;
        const m = NS.dropTpl(L, 'ft', n);
        paint();
        m ? toast(m) : changed();
      },
      ftcancel: () => {
        V.ft = null;
        V.err = {};
        paint();
      },
      ftprev: () => {
        readFt();
        openDlg('Preview CLI', pre(NS.ftText(V.ft.d, '10').join('\n') || 'Aucune ligne : tout est à la valeur par défaut.'));
        seen('ftprev', { n: V.ft.d.name });
      },
      attach: n => {
        pop = null;
        V.err = {};
        V.att = { dt: n, step: 0, ids: [], vars: {} };
        paint();
        seen('attach');
      },
      attcancel: () => {
        V.att = null;
        paint();
      },
      attback: () => {
        V.att.step--;
        V.att.why = '';
        paint();
      },
      attv: v => {
        V.att.view = v;
        paint();
      },
      attcur: v => {
        V.att.cur = v;
        paint();
      },
      attcsv: () => {
        V.att.csv = !V.att.csv;
        paint();
      },
      attnext: () => {
        const a = V.att;
        if (!a.ids.length) {
          V.err.att = 'Sélectionne au moins un équipement.';
          paint();
          return;
        }
        V.err = {};
        for (const id of a.ids) a.vars[id] ||= { ...attDev(id).vars };
        a.step = 1;
        paint();
      },
      attdo: () => {
        const a = V.att,
          r = NS.push(
            L,
            a.dt,
            a.ids.map(id => ({ id, vars: a.vars[id] })),
          );
        if (r.bad) {
          a.bad = r.bad;
          a.step = 1;
          a.csv = false;
          paint();
          return;
        }
        if (r.err) {
          toast(r.err);
          return;
        }
        V.att = null;
        paint();
        changed();
        taskDlg(r.task);
      },
      intent: v => {
        const [n, t] = v.split('|');
        NS.mapTag(L, n, t, !(L.st.mgr.cloud.map[n] || []).includes(t));
        paint();
        changed();
        seen('intent', { v: n, t });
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
        V.led = V.gi === 'sla' ? { edit: 1, name: n, ...L.st.mgr.sla[n] } : { edit: 1, name: n, val: L.st.mgr.lists[V.gi][n].slice() };
        V.err = {};
        paint();
        focusForm();
      },
      ldel: n => {
        const used = JSON.stringify(L.st.mgr.policies.map(p => [p.def.topo, p.def.aar])).includes(`"${n}"`);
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
          `<p class="cw-p">Policy will be ${p.active ? 'removed from' : 'applied to'} the reachable vSmarts: ${CTLS.join(', ')}</p>${!p.active && o ? note(`Une seule politique centralisée peut être active : « ${esc(o.name)} » sera remplacée.`, 'wa') : ''}`,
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
        openDlg('Delete', `<p class="cw-p">Supprimer la politique <b>${esc(n)}</b> ?</p>`, {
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
      radd: () => {
        V.wiz.rf = { name: '', vpn: '', seq: { app: '', dscp: '', sla: '', color: '', backup: '' } };
        V.err = {};
        paint();
        focusForm();
      },
      redit: n => {
        const r = V.wiz.def.aar.find(x => x.name === n);
        V.wiz.rf = { edit: n, name: n, vpn: r.vpn, sites: r.sites, seq: { ...r.seqs[0] } };
        paint();
        focusForm();
      },
      rcancel: () => {
        V.wiz.rf = null;
        paint();
      },
      rdel: n => {
        V.wiz.def.aar = V.wiz.def.aar.filter(r => r.name !== n);
        paint();
      },
    };
    const focusForm = () => {
      const i = main.querySelector('.cw-box input');
      if (i) i.focus({ preventScroll: true });
    };
    const keepSave = () => {
      const f = main.querySelector('[data-form=save]');
      if (f) readSave(new G.FormData(f));
    };
    const readSave = d => {
      const D = V.wiz.def;
      D.name = String(d.get('name') || '').trim();
      D.desc = String(d.get('desc') || '').trim();
      for (const r of D.aar) r.sites = d.get('site_' + r.name) || '';
    };
    // Relit les formulaires de templates avant tout nouveau rendu
    const readFt = () => {
      const f = main.querySelector('[data-form=ft]');
      if (!f) return;
      const q = new G.FormData(f),
        d = V.ft.d;
      d.name = String(q.get('name') || '').trim();
      d.desc = String(q.get('desc') || '').trim();
      for (const [k, , , , sug] of NS.FTYPES[d.type].f) {
        const s = q.get('s_' + k),
          old = d.v[k];
        if (s === 'd') {
          delete d.v[k];
          continue;
        }
        const x = q.get('x_' + k);
        // Changement de portée : proposer un nom de variable, ou repartir d'une valeur vide
        d.v[k] = { s, x: old && old.s === s && x != null ? String(x).trim() : s === 'v' ? (/^[a-z]\w*_\w+$/.test(sug || '') ? sug : `${d.type}_${k}`) : '' };
      }
    };
    const readDt = () => {
      const f = main.querySelector('[data-form=dt]');
      if (!f) return;
      const q = new G.FormData(f),
        d = V.dt.d,
        g = n => String(q.get(n) || '');
      d.name = g('name').trim();
      d.desc = g('desc').trim();
      if (d.kind === 'cli') {
        d.text = g('text');
        return;
      }
      const p = d.parts;
      for (const k of ['system', 'omp', 'bfd', 'security', 'vpn0', 'cli']) p[k] = g(k) || undefined;
      p.vpn0if = [0, 1, 2].map(i => g('if0_' + i)).filter(Boolean);
      p.svc = (p.svc || []).map((_, i) => ({ vpn: g('sv_' + i), ifs: [0, 1].map(j => g(`si_${i}_${j}`)).filter(Boolean), bgp: g('sb_' + i) || undefined }));
    };
    const cliBad = t => {
      try {
        NS.parse(NS.EDGE, NS.expand(t));
        return null;
      } catch (x) {
        return x.message;
      }
    };
    const F = {
      list: d => {
        const k = V.gi,
          n = String(d.get('name') || '').trim(),
          E = (V.err = {});
        if (!/^[\w-]{1,32}$/.test(n)) E.name = 'Lettres, chiffres, tiret ou souligné';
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
          const l =
            k === 'app'
              ? d.getAll('app')
              : String(d.get('val') || '')
                  .split(/[,\s]+/)
                  .filter(Boolean);
          V.led = { ...V.led, name: n, val: l };
          if (!l.length) E.val = 'Au moins une valeur';
          else if (k !== 'app' && !l.every(x => /^\d+(-\d+)?$/.test(x))) E.val = 'Nombres séparés par des virgules, ou plage 100-200';
          if (k === 'app' && !l.length) {
            toast('Coche au moins une application.');
            return paint();
          }
          if (Object.keys(E).length) return paint();
          L.st.mgr.lists[k][n] = l;
        }
        V.led = null;
        L.rev++;
        for (const p of L.st.mgr.policies) if (JSON.stringify([p.def.topo, p.def.aar]).includes(`"${n}"`)) NS.savePolicy(L, { ...p.def });
        paint();
        changed();
        toast(`Liste ${n} enregistrée`);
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
      aar: d => {
        const w = V.wiz,
          f = w.rf,
          E = (V.err = {});
        f.name = String(d.get('name') || '').trim();
        f.vpn = d.get('vpn');
        f.seq = {
          app: d.get('app') || '',
          dscp: String(d.get('dscp') || '').trim(),
          sla: d.get('sla') || '',
          color: d.get('color') || '',
          backup: d.get('backup') || '',
          strict: !!d.get('strict'),
        };
        if (!/^[\w-]+$/.test(f.name)) E.name = 'Champ obligatoire';
        if (!f.vpn) E.vpn = 'Champ obligatoire';
        if (!f.seq.sla) E.sla = Object.keys(L.st.mgr.sla).length ? 'Champ obligatoire' : "Crée d'abord une SLA class à l'étape 1";
        if (!f.seq.app && !f.seq.dscp) E.app = 'Choisis au moins un critère de correspondance';
        if (Object.keys(E).length) return paint();
        w.def.aar = w.def.aar.filter(r => r.name !== (f.edit || f.name)).concat([{ name: f.name, vpn: f.vpn, sites: f.sites || '', seqs: [f.seq] }]);
        w.rf = null;
        paint();
      },
      save: d => {
        readSave(d);
        const w = V.wiz,
          b = NS.policyErrors(L, w.def);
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
      ft: () => {
        readFt();
        const d = V.ft.d,
          E = (V.err = {}),
          T = NS.FTYPES[d.type];
        if (!/^[\w-]{1,128}$/.test(d.name)) E.name = 'Lettres, chiffres, tiret ou souligné';
        if (V.ft.isNew && NS.ftOf(L, d.name)) E.name = 'Ce nom existe déjà';
        for (const [k, , ty] of T.f) {
          const c = d.v[k];
          if (!c) continue;
          if (c.s === 'v' && !/^\w+$/.test(c.x)) E[k] = 'Nom de variable : lettres, chiffres, souligné';
          if (c.s === 'g') {
            const m = !c.x ? 'Champ obligatoire en portée Global' : Array.isArray(ty) || ty === 'text' || ty === 'w' ? null : NS.checkVal(ty, c.x);
            if (m) E[k] = m;
          }
        }
        if (d.type === 'eth' && d.v.ifn && d.v.ifn.s === 'g') d.v.ifn.x = NS.normIf(d.v.ifn.x) || d.v.ifn.x;
        if (Object.keys(E).length) return paint();
        const r = NS.saveTpl(L, 'ft', d);
        if (r.err) {
          E.name = r.err;
          return paint();
        }
        V.ft = null;
        saved(r);
        if (!r.need && !r.task) toast(`Feature template ${d.name} enregistré. Il n'agit qu'une fois placé dans un device template.`);
      },
      dt: () => {
        readDt();
        const d = V.dt.d,
          E = (V.err = {});
        if (!/^[\w-]{1,128}$/.test(d.name)) E.name = 'Lettres, chiffres, tiret ou souligné';
        if (V.dt.isNew && NS.dtOf(L, d.name)) E.name = 'Ce nom existe déjà';
        if (d.kind === 'cli') {
          if (!d.text.trim()) E.text = 'Colle une configuration';
          else {
            const bad = NS.varsOf(d.text).length ? null : cliBad(d.text);
            if (bad) E.text = bad;
          }
        } else {
          if (!d.parts.system) E.system = 'Champ obligatoire';
          if (!d.parts.vpn0) E.vpn0 = 'Champ obligatoire';
        }
        if (Object.keys(E).length) return paint();
        const r = NS.saveTpl(L, 'dt', d);
        V.dt = null;
        saved(r);
        if (!r.need && !r.task) toast(`Device template ${d.name} enregistré. Attache-lui maintenant des équipements.`);
      },
      att: d => {
        const a = V.att,
          D = NS.dtOf(L, a.dt),
          need = NS.varsOf(NS.dtText(L, D));
        a.bad = {};
        a.why = '';
        a.ids.forEach((id, i) => {
          a.vars[id] ||= {};
          for (const k of need) {
            a.vars[id][k] = String(d.get(`${i}|${k}`) || '').trim();
            const m = NS.checkVal(NS.varInfo(L, D, k).ty, a.vars[id][k]);
            if (m) (a.bad[id] ||= {})[k] = m;
          }
        });
        if (!Object.keys(a.bad).length) a.step = 2;
        paint();
      },
      attcsv: d => {
        const a = V.att,
          [h, ...rows] = String(d.get('csv') || '')
            .trim()
            .split('\n')
            .map(l => l.split(',').map(x => x.trim()));
        let n = 0;
        for (const r of rows) {
          const id = a.ids.find(x => x === r[0]);
          if (!id) continue;
          n++;
          h.slice(1).forEach((k, i) => ((a.vars[id] ||= {})[k] = r[i + 1] || ''));
        }
        a.csv = false;
        paint();
        toast(`${n} ligne${n > 1 ? 's' : ''} chargée${n > 1 ? 's' : ''} sur ${a.ids.length}.`);
      },
      tag: d => {
        const t = String(d.get('tag') || '').trim();
        V.err = {};
        if (!/^[\w-]{1,32}$/.test(t)) V.err.tag = 'Lettres, chiffres, tiret ou souligné';
        else if (!L.st.mgr.cloud.tags.includes(t)) L.st.mgr.cloud.tags.push(t);
        paint();
        changed();
      },
      trouble: (d, n) => {
        const e = L.st.edges[n],
          s = (V.sim = { vpn: d.get('vpn'), dst: String(d.get('dst') || '').trim(), app: d.get('app') || '', dscp: d.get('dscp') || '', all: !!d.get('all') });
        V.err = {};
        if (NS.ip2n(s.dst) == null || !s.vpn) {
          V.err.trouble = 'Une VPN et une adresse IPv4 de destination sont obligatoires.';
          V.simOut = null;
          return paint();
        }
        V.simOut = {
          n,
          k: V.trouble,
          h: V.trouble === 'flow' ? flowOut(e, s) : pre(NS.show(L, n, `${V.trouble === 'ping' ? 'ping' : 'traceroute'} vrf ${s.vpn} ${s.dst}`)),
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
        const o = main.querySelector('.cw-ssh .o');
        if (o) o.scrollTop = o.scrollHeight;
        const i = main.querySelector('[data-form=ssh] input');
        if (i) i.focus({ preventScroll: true });
        seen('ssh', { d: s.dev, c });
      },
    };

    // ---------------------------------------------------------- cadre et rendu
    function shell() {
      const al = L.st.mgr.alarms.length;
      top.innerHTML = `<button type="button" class="cw-btn ico" data-act="menu" aria-label="Menu" aria-expanded="${menuOpen}">${ic('menu')}</button><b class="cw-brand">vManage<span>20.9</span></b><button type="button" class="cw-scope" data-act="go" data-v="configuration/network-hierarchy">${ic('globe')}Global</button><div class="cw-gs"><label>${ic('search')}<input type="search" data-gs role="combobox" aria-expanded="false" aria-label="Rechercher un équipement, une page, une politique" placeholder="Search"></label><div class="cw-found" hidden></div></div><span class="cw-sp"></span>${btn('tasks', '', { ic: 'task', k: 'ico', label: 'Task-list' })}<button type="button" class="cw-btn ico" data-act="go" data-v="monitor/logs" aria-label="Alarmes : ${al}">${ic('bell')}${al ? `<em>${al > 9 ? '9+' : al}</em>` : ''}</button><span class="cw-av" aria-label="Compte quentin">Q</span>`;
      nav.classList.toggle('open', menuOpen);
      nav.innerHTML = NAV.map(
        ([s, i, l]) =>
          `<div class="g"><p>${ic(i)}${s}</p>${l.map(([r, t]) => `<button type="button" data-act="go" data-v="${r}"${route === r || route.startsWith(r + '/') ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</div>`,
      ).join('');
    }
    function paint() {
      if (!alive) return;
      const st = main.scrollTop,
        x = [...main.querySelectorAll('.cw-scroll')].map(s => s.scrollLeft);
      shell();
      const m = /^monitor\/devices\/([^/]+)\/(\w+)/.exec(route);
      main.innerHTML = m ? device(m[1], m[2]) : (P[route] || P['monitor/overview'])();
      main.scrollTop = st;
      [...main.querySelectorAll('.cw-scroll')].forEach((s, i) => {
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
      if (k === 'attdev') {
        V.att.ids = t.checked ? [...V.att.ids, t.value] : V.att.ids.filter(x => x !== t.value);
        V.err = {};
      }
      if (k === 'ftscope') {
        readFt();
        const n = t.name;
        paint();
        const z = main.querySelector(`[name="${n}"]`);
        if (z) z.focus({ preventScroll: true });
      }
      if (k === 'tag') {
        NS.tagVpc(L, t.dataset.id, t.value);
        paint();
        changed();
        seen('tag', { id: t.dataset.id, t: t.value });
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
      const bad = main.querySelector('.cw-f.bad :is(input, select)');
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
      if (/^Arrow(Down|Up)$/.test(e.key) && e.target.closest('.cw-pop')) {
        e.preventDefault();
        const l = [...e.target.closest('.cw-pop').querySelectorAll('button:not(:disabled)')],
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
      if (V.ft || V.dt || V.att || V.wiz) return;
      lastRev = L.rev;
      paint();
    }, 500);
    return {
      go: r => {
        V.wiz = null;
        V.att = V.ft = V.dt = null;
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
