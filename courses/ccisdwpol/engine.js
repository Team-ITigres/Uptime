/* Uptime — cours CCIE SD-WAN, politiques : interpréteurs simulés (IOS XE 17.9 en mode controller sur les WAN Edges, CLI 20.9 des vSmarts,
   lecture seule sur le cœur de réseau), sorties « show » au format de l'outil, configuration transactionnelle, topologie SVG et adaptateur G.ENGINE.
   Le modèle (politiques, OMP, BFD, chemin d'un paquet) vit dans sim.js (G.CPOL). Une commande s'ajoute dans XE (WAN Edge), XC (vSmart) ou XN (cœur de réseau). */
(function (G) {
  'use strict';
  const NS = G.CPOL;
  if (!NS) throw new Error('ccisdwpol : sim.js doit être chargé avant engine.js');
  const { ip2n, n2ip, net, pfx, pad, lpad, two, clone, dur, hms, hash, stamp, ORG, FQDN, CTRL, CTLS, ERR, EDGE, CTLG, COLORS } = NS;
  const { normIf, lex, findCmd, put, text, leaf, leaves, subs, ifInfo, ifNames, applied, seqs, compute, since, lpm, path, record, api } = NS;

  // ---------------------------------------------------------------- sessions et invites
  const isCtl = rn => CTLS.includes(rn);
  // Cœur de réseau du LAN : équipement voisin, consultable mais géré par une autre équipe
  const nbOf = S => S.L.st.nbrs.find(n => n.name === S.rn);
  const eq = S => (isCtl(S.rn) ? S.L.st.ctl[S.rn] : S.L.st.edges[S.rn]);
  const gram = S => (isCtl(S.rn) ? CTLG : EDGE);
  const hostOf = S => (nbOf(S) ? S.rn : isCtl(S.rn) ? leaf(eq(S).cfg.system, 'host-name') : leaf(eq(S).cfg, 'hostname') || 'Router');
  function session(L, rn) {
    if (L.R[rn]) L.R[rn].out = L.R[rn].out || [];
    else L.R[rn] = { out: [] };
    return { L, rn, mode: isCtl(rn) || nbOf({ L, rn }) ? 'priv' : 'exec', cand: null, st: [], ask: null };
  }
  const PM = {
    sys: 'config-system',
    rm: 'config-route-map',
    lpol: 'config-policy',
    elists: 'config-lists',
    acls: 'config-sequence',
    acl6s: 'config-sequence',
    aclm: 'config-match',
    acl6m: 'config-match',
    acla: 'config-action',
    acld: 'config-action',
    aclset: 'config-set',
    plc: 'config-policer',
    svc: 'config-service',
    bgp: 'config-router',
    bgpaf: 'config-router-af',
    ospf: 'config-router',
    sec: 'config-security',
    ips: 'config-ipsec',
    tmr: 'config-timers',
    if: 'config-if',
    vrf: 'config-vrf',
    af: 'config-ipv4',
    sdwan: 'config-sdwan',
    tint: 'config-tunnel-interface',
    omp: 'config-omp',
    oaf: 'config-ipv4',
    bfdc: 'config-color',
    conf: 'config',
  };
  const CPM = {
    sys: 'config-system',
    omp: 'config-omp',
    pol: 'config-policy',
    lists: 'config-lists',
    cp: 'config-control-policy',
    cps: 'config-sequence',
    mat: 'config-match',
    matr: 'config-match',
    act: 'config-action',
    set: 'config-set',
    dp: 'config-data-policy',
    dps: 'config-sequence',
    dm: 'config-match',
    da: 'config-action',
    dd: 'config-action',
    ds: 'config-set',
    lt: 'config-local-tloc-list',
    avs: 'config-sequence',
    avm: 'config-match',
    ava: 'config-action',
    fbt: 'config-fallback-best-tunnel',
    app: 'config-apply-policy',
    conf: 'config',
    sla: 'config-sla-class',
    vm: 'config-vpn-membership',
    arp: 'config-app-route-policy',
  };
  function prompt(S) {
    if (S.ask) return S.ask.q;
    const h = hostOf(S);
    if (!S.cand) return h + (S.mode === 'exec' ? '>' : '# '.slice(0, isCtl(S.rn) ? 2 : 1));
    const c = S.st[S.st.length - 1],
      m =
        c.mode === 'if' && c.line.includes('.')
          ? 'config-subif'
          : c.mode === 'sdif'
            ? 'config-interface-' + c.line.split(' ')[1]
            : (/^o?af$/.test(c.mode) ? 'config-' + (c.line.includes('ipv6') ? 'ipv6' : 'ipv4') : (isCtl(S.rn) ? CPM : PM)[c.mode]) ||
              (c.line ? 'config-' + c.line.replace(/ /g, '-') : 'config');
    return `${h}(${m})#${isCtl(S.rn) ? ' ' : ''}`;
  }

  // ---------------------------------------------------------------- mise en tableau : en-têtes empilés, colonnes à largeur fixe
  function table(cols, rows, sep = '-') {
    const h = Math.max(...cols.map(c => c.h.length)),
      w = cols.map((c, i) => Math.max(c.w || 0, ...c.h.map(x => x.length), ...rows.map(r => String(r[i] ?? '').length)) + 1),
      o = [];
    for (let k = 0; k < h; k++)
      o.push(
        cols
          .map((c, i) => pad(c.h[k - (h - c.h.length)] || '', w[i]))
          .join('')
          .trimEnd(),
      );
    o.push(sep.repeat(w.reduce((a, b) => a + b, 0) - 1));
    for (const r of rows)
      o.push(
        r
          .map((v, i) => pad(v, w[i]))
          .join('')
          .trimEnd(),
      );
    return o.join('\n');
  }
  const col = (h, w) => ({ h: h.split('|'), w });
  const T_ = (S, k) => dur(since(S.L, k));

  // ---------------------------------------------------------------- WAN Edge : plan de contrôle
  const ctlOf = S => S.L.c.ctl[S.rn];
  function showConn(S) {
    const c = ctlOf(S),
      org = leaf(eq(S).cfg.system, 'organization-name') || '';
    const rows = c.conns
      .slice()
      .sort((a, b) => ['vsmart', 'vbond', 'vmanage'].indexOf(a.type) - ['vsmart', 'vbond', 'vmanage'].indexOf(b.type))
      .map(x => [
        x.type,
        'dtls',
        x.sys,
        x.site,
        x.type === 'vsmart' ? 1 : 0,
        x.pub,
        12346,
        x.pub,
        12346,
        org,
        x.color,
        x.type === 'vbond' ? '-' : 'No',
        x.state,
        x.state === 'up' ? T_(S, `c|${S.rn}|${x.id}|${x.color}`) : '',
        0,
      ]);
    return table(
      [
        col('PEER|TYPE', 7),
        col('PEER|PROT', 4),
        col('PEER|SYSTEM IP', 15),
        col('SITE|ID', 10),
        col('DOMAIN|ID', 6),
        col('PEER|PRIVATE IP', 16),
        col('PEER|PRIV|PORT', 5),
        col('PEER|PUBLIC IP', 16),
        col('PEER|PUB|PORT', 5),
        col('ORGANIZATION', 16),
        col('LOCAL COLOR', 15),
        col('PROXY', 5),
        col('STATE', 5),
        col('UPTIME', 11),
        col('CONTROLLER|GROUP|ID', 10),
      ],
      rows,
    );
  }
  const HLEG = () => {
    const k = Object.keys(ERR),
      h = Math.ceil(k.length / 2),
      o = ['Legend for Errors'];
    for (let i = 0; i < h; i++) {
      const a = k[2 * i],
        b = k[2 * i + 1];
      o.push((pad(a, 11) + '- ' + pad(ERR[a], 44) + (b ? pad(b, 10) + '- ' + ERR[b] : '')).trimEnd());
    }
    return o.join('\n');
  };
  const iso = t => {
    const d = new Date(t);
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}+0100`;
  };
  function showHist(S) {
    const c = ctlOf(S),
      org = leaf(eq(S).cfg.system, 'organization-name') || '',
      now = Date.now();
    const rows = c.hist.map((x, i) => [
      x.type,
      'dtls',
      x.sys,
      x.site,
      0,
      x.pub,
      12346,
      x.pub,
      12346,
      x.color,
      x.state,
      x.le,
      x.re,
      x.n,
      org,
      iso(x.le === 'DISCVBD' ? now - since(S.L, `c|${S.rn}|vsmart01|${x.color}`) : now - 9000 - i * 4000),
    ]);
    return (
      HLEG() +
      '\n\n' +
      table(
        [
          col('PEER|TYPE', 8),
          col('PEER|PROTOCOL', 8),
          col('PEER|SYSTEM IP', 15),
          col('SITE|ID', 10),
          col('DOMAIN|ID', 6),
          col('PEER|PRIVATE IP', 15),
          col('PEER|PRIVATE|PORT', 7),
          col('PEER|PUBLIC IP', 15),
          col('PEER|PUBLIC|PORT', 7),
          col('LOCAL COLOR', 15),
          col('STATE', 14),
          col('LOCAL|ERROR', 10),
          col('REMOTE|ERROR', 10),
          col('REPEAT|COUNT', 6),
          col('ORGANIZATION', 14),
          col('DOWNTIME', 24),
        ],
        rows,
      )
    );
  }
  function showLocal(S) {
    const e = eq(S),
      s = e.cfg.system || {},
      c = ctlOf(S),
      v = k => leaf(s, k),
      y = e.active,
      vb = v('vbond') || 'not configured',
      name = v('vbond') && ip2n(vb) == null;
    const o = [
      ['personality', 'vedge'],
      ['sp-organization-name', v('organization-name') || ''],
      ['organization-name', v('organization-name') || ''],
      ['root-ca-chain-status', e.rootca ? 'Installed' : 'Not-Installed'],
      ['root-ca-crl-status', 'Not-Installed'],
      null,
      ['certificate-status', y ? 'Installed' : 'Not-Installed'],
      ['certificate-validity', y ? 'Valid' : 'Not Applicable'],
      ...(y
        ? [
            ['certificate-not-valid-before', 'Nov 02 08:12:40 2026 GMT'],
            ['certificate-not-valid-after', 'Oct 30 08:12:40 2036 GMT'],
          ]
        : []),
      null,
      ['enterprise-cert-status', 'Not-Applicable'],
      null,
      ['dns-name', name ? vb : ''],
      ['site-id', v('site-id') || 0],
      ['domain-id', 1],
      ['protocol', 'dtls'],
      ['tls-port', 0],
      ['system-ip', v('system-ip') || '0.0.0.0'],
      ['chassis-num/unique-id', e.chassis],
      ['serial-num', y ? e.serial : 'No certificate installed'],
      ['subject-serial-num', 'N/A'],
      ['token', y ? '-NA-' : 'Invalid'],
      ['keygen-interval', '1:00:00:00'],
      ['retry-interval', '0:00:00:16'],
      ['no-activity-exp-interval', '0:00:00:20'],
      ['dns-cache-ttl', '0:00:02:00'],
      ['port-hopped', e.hop ? 'TRUE' : 'FALSE'],
      ['time-since-last-port-hop', '0:00:00:00'],
      ['embargo-check', 'success'],
      ['number-vbond-peers', c.vb ? 1 : 0],
    ]
      .map(x => (x ? pad(x[0], 34) + x[1] : ''))
      .join('\n');
    const vt = c.vb
      ? '\n\nINDEX   IP                                      PORT\n-----------------------------------------------------\n' + pad('0', 8) + pad(c.vb, 40) + '12346'
      : '';
    const rows = c.T.map(t => [
      t.ifn,
      t.pub,
      t.pport,
      t.priv,
      '::',
      t.port,
      `${(t.ctl || []).length}/${c.conns.some(x => x.type === 'vmanage' && x.color === t.color) ? 1 : 0}`,
      t.color,
      t.up && !t.dormant ? 'up' : 'down',
      t.max,
      `${t.restrict ? 'yes' : 'no'}/yes/no`,
      `${t.lrc ? 'Yes' : 'No'}/${NS.has(t.t, 'low-bandwidth-link') ? 'Yes' : 'No'}`,
      t.up ? '0:00:00:0' + (hash(t.color) % 9) : '-',
      '0:11:4' + (hash(t.ifn) % 9) + ':02',
      t.nat === 'symmetric' ? 'A' : t.nat ? 'E' : 'N',
      t.vmp,
    ]);
    return (
      o +
      vt +
      '\n\n' +
      pad('number-active-wan-interfaces', 34) +
      c.T.filter(t => t.up).length +
      '\n\n NAT TYPE: E -- indicates End-point independent mapping\n           A -- indicates Address-port dependent mapping\n           N -- indicates Not learned\n           Note: Requires minimum two vbonds to learn the NAT type\n\n' +
      table(
        [
          col('INTERFACE', 18),
          col('PUBLIC|IPv4', 15),
          col('PUBLIC|PORT', 6),
          col('PRIVATE|IPv4', 15),
          col('PRIVATE|IPv6', 8),
          col('PRIVATE|PORT', 7),
          col('VS/VM', 5),
          col('COLOR', 14),
          col('STATE', 5),
          col('MAX|CNTRL', 5),
          col('RESTRICT/|CONTROL/|STUN', 11),
          col('LR/LB', 6),
          col('LAST|CONNECTION', 11),
          col('SPI TIME|REMAINING', 11),
          col('NAT|TYPE', 4),
          col('VM|CON|PRF', 3),
        ],
        rows,
      )
    );
  }
  const showCSum = S => {
    const n = t => api.ctl(S.L, S.rn, t);
    return [
      'control summary 0',
      ' vbond_counts   ' + ctlOf(S).conns.filter(c => c.type === 'vbond' && c.state === 'up').length,
      ' vmanage_counts ' + n('vmanage'),
      ' vsmart_counts  ' + n('vsmart'),
    ].join('\n');
  };

  // ---------------------------------------------------------------- OMP
  const OLEG = `Generating output, this might take time, please wait ...
Code:
C   -> chosen
I   -> installed
Red -> redistributed
Rej -> rejected
L   -> looped
R   -> resolved
S   -> stale
Ext -> extranet
Inv -> invalid
Stg -> staged
IA  -> On-demand inactive
U   -> TLOC unresolved
`;
  const inst = r => r.st.split(',').includes('I');
  const stOf = r => (r.res ? [r.C ? 'C' : null, r.I ? 'I' : null, 'R'].filter(Boolean).join(',') : 'Inv,U');
  // Routes vues par un WAN Edge : celles qu'il a produites (0.0.0.0) puis celles que les vSmarts lui ont envoyées
  function edgeRoutes(L, n) {
    const e = L.st.edges[n],
      own = [],
      P = L.c.omp[n];
    let id = 65;
    if (P.length || L.c.tl[n].length)
      for (const r of L.c.orig[n])
        for (const t of L.c.tl[n])
          own.push({
            ...r,
            from: '0.0.0.0',
            id: ++id,
            label: 1001 + r.vpn / 10,
            sys: leaf(e.cfg.system, 'system-ip'),
            color: t.color,
            encap: t.encs.ipsec ? 'ipsec' : 'gre',
            st: 'C,Red,R',
            pref: 0,
            origin: leaf(e.cfg.system, 'system-ip'),
            osite: t.site,
          });
    const seen = {};
    return [
      ...own,
      ...L.c.routes[n].map(r => {
        const k = [r.vpn, NS.pkey(r), r.sys, r.color].join('|'),
          dup = seen[k];
        seen[k] = 1;
        const x = { ...r };
        if (dup) x.I = 0;
        return { ...x, st: stOf(x) };
      }),
    ].sort((a, b) => a.vpn - b.vpn || NS.cmpP(a, b) || (a.from === '0.0.0.0' ? -1 : 0) - (b.from === '0.0.0.0' ? -1 : 0));
  }
  const RCOL = [
    col('VPN', 6),
    col('PREFIX', 19),
    col('FROM PEER', 16),
    col('PATH|ID', 6),
    col('LABEL', 8),
    col('STATUS', 9),
    col('ATTRIBUTE|TYPE', 10),
    col('TLOC IP', 16),
    col('COLOR', 16),
    col('ENCAP', 6),
    col('PREFERENCE', 10),
  ];
  const rRow = r => [r.vpn, NS.pstr(r), r.from, r.id, r.label, r.st, 'installed', r.sys, r.color, r.encap, r.pref || '-'];
  const lossOf = r => (r.lost ? 'service unavailable' : r.st.includes('C') ? 'not set' : r.st === 'Inv,U' ? 'invalid' : r.why || 'preference');
  const rDet = r =>
    `            RECEIVED FROM:                   \npeer            ${r.from}\npath-id         ${r.id}\nlabel           ${r.label}\nstatus          ${r.st}\nloss-reason     ${lossOf(r)}\nlost-to-peer    not set\nlost-to-path-id not set\n    Attributes:\n     originator       ${r.origin}\n     type             installed\n     tloc             ${r.sys}, ${r.color}, ${r.encap}\n     ultimate-tloc    not set\n     domain-id        not set\n     overlay-id        1\n     site-id          ${r.osite}\n     preference       ${r.pref || 'not set'}\n     tag              not set\n     origin-proto     ${r.proto}\n     origin-metric    ${r.metric || 0}\n     as-path          ${r.path && r.path.length ? `"${r.path.join(' ')}"` : 'not set'}\n     community        not set\n     unknown-attr-len not set`;
  // Arguments : [préfixe] [vpn N] [family ipv4 | ipv6] [received | advertised] [detail]
  const parseR = a => {
    const o = {};
    for (let i = 0; i < a.length; i++) {
      const w = a[i].toLowerCase();
      if ('vpn'.startsWith(w) && /^\d+$/.test(a[i + 1] || '')) o.vpn = +a[++i];
      else if (w.length > 1 && 'family'.startsWith(w) && /^ipv[46]$/.test(a[i + 1] || '')) o.f = +a[++i][3];
      else if (NS.prefix(a[i])) o.p = NS.prefix(a[i]);
      else if (NS.addr(a[i])) o.a = NS.addr(a[i]);
      else if (w.length > 1 && 'received'.startsWith(w)) o.dir = 'r';
      else if (w.length > 1 && 'advertised'.startsWith(w)) o.dir = 'a';
      else if (w.length > 1 && 'detail'.startsWith(w)) o.det = 1;
      else return null;
    }
    return o;
  };
  function outRoutes(l, a) {
    const q = parseR(a);
    if (!q) return INV;
    const f = q.f || (q.p || q.a || { f: 4 }).f;
    l = l.filter(
      r =>
        r.f === f &&
        (q.vpn == null || r.vpn === q.vpn) &&
        (!q.p || NS.pkey(r) === NS.pkey(q.p)) &&
        (!q.a || NS.covers(r, q.a)) &&
        (!q.dir || (q.dir === 'a') === (r.from === '0.0.0.0')),
    );
    if (!l.length) return '% No entries found.';
    if (!q.p && !q.a && !q.det) return OLEG + '\n' + table(RCOL, l.map(rRow));
    const by = {};
    for (const r of l) (by[r.vpn + '|' + NS.pstr(r)] ||= []).push(r);
    return Object.values(by)
      .map(
        g =>
          `---------------------------------------------------\nomp route entries for vpn ${g[0].vpn} route ${NS.pstr(g[0])}\n---------------------------------------------------\n` +
          g.map(rDet).join('\n'),
      )
      .join('\n');
  }
  const showRoutes = (S, a) => outRoutes(edgeRoutes(S.L, S.rn), a);
  function tlocRows(L, n) {
    const o = [];
    for (const t of L.c.tl[n]) o.push({ t, from: '0.0.0.0', st: 'C,Red,R', bfd: 'up', pref: (t.encs.ipsec || t.encs.gre).pref });
    for (const k of Object.values(L.c.known[n]))
      k.from.forEach((c, i) => {
        const up = L.c.bfd[n].some(b => b.up && b.b === k.t);
        o.push({ t: k.t, from: CTRL[c].sys, st: i ? 'C,R' : 'C,I,R', bfd: up ? 'up' : 'down', pref: k.pref });
      });
    return o;
  }
  const TCOL = [
    col('ADDRESS|FAMILY', 7),
    col('TLOC IP', 15),
    col('COLOR', 15),
    col('ENCAP', 6),
    col('FROM PEER', 15),
    col('STATUS', 8),
    col('PSEUDO|KEY', 6),
    col('PUBLIC IP', 15),
    col('PUBLIC|PORT', 6),
    col('PRIVATE IP', 15),
    col('PRIVATE|PORT', 7),
    col('BFD|STATUS', 6),
  ];
  function outTlocs(S, l, a, tab) {
    const eq2 = n => S.L.st.edges[n];
    const ip = a.find(x => ip2n(x) != null);
    if (ip) l = l.filter(x => x.t.sys === ip);
    if (!l.length) return '% No entries found.';
    const enc = t => (t.encs.ipsec ? 'ipsec' : 'gre');
    if (tab)
      return table(
        TCOL,
        l.map(x => ['ipv4', x.t.sys, x.t.color, enc(x.t), x.from, x.st, 1, x.t.pub, x.t.pport, x.t.priv, x.t.port, x.bfd]),
      );
    const by = {};
    for (const x of l) (by[x.t.sys + '|' + x.t.color] ||= []).push(x);
    return Object.values(by)
      .map(
        v =>
          `---------------------------------------------------\ntloc entries for ${v[0].t.sys}\n                 ${v[0].t.color}\n                 ${enc(v[0].t)}\n---------------------------------------------------\n` +
          v
            .map(
              x =>
                `            RECEIVED FROM:                   \npeer            ${x.from}\nstatus          ${x.st}\nloss-reason     not set\nlost-to-peer    not set\nlost-to-path-id not set\n    Attributes:\n     attribute-type    installed\n     encap-key         not set\n     encap-proto       0\n     encap-spi         ${NS.spi(eq2(x.t.e), x.t.color) + 1}\n     encap-auth        sha1-hmac,ah-sha1-hmac\n     encap-encrypt     aes256\n     public-ip         ${x.t.pub}\n     public-port       ${x.t.pport}\n     private-ip        ${x.t.priv}\n     private-port      ${x.t.port}\n     bfd-status        ${x.bfd}\n     domain-id         not set\n     site-id           ${x.t.site}\n     overlay-id        not set\n     preference        ${x.pref}\n     tag               not set\n     weight            ${(x.t.encs.ipsec || x.t.encs.gre).weight}\n     version           3\n     carrier           ${x.t.carrier}\n     restrict          ${x.t.restrict ? 1 : 0}\n     groups            [ ${x.t.group} ]\n     border            not set`,
            )
            .join('\n'),
      )
      .join('\n');
  }
  function showPeers(S) {
    const l = CTLS.filter(k => ctlOf(S).conns.some(c => c.id === k && c.state === 'up')),
      up = S.L.c.omp[S.rn];
    const rows = l.map(k => {
      const R = S.L.c.routes[S.rn].filter(r => r.k === k),
        f = edgeRoutes(S.L, S.rn).filter(r => r.from === CTRL[k].sys),
        y = up.includes(k);
      return [
        CTRL[k].sys,
        'vsmart',
        1,
        1,
        1000,
        y ? 'up' : 'down',
        y ? T_(S, `o|${S.rn}|${k}`) : '',
        `${y ? R.length : 0}/${y ? f.filter(inst).length : 0}/${y ? S.L.c.orig[S.rn].length * S.L.c.tl[S.rn].length : 0}`,
      ];
    });
    return (
      'R -> routes received\nI -> routes installed\nS -> routes sent\n\n' +
      table([col('PEER', 16), col('TYPE', 7), col('DOMAIN|ID', 6), col('OVERLAY|ID', 7), col('SITE|ID', 9), col('STATE', 8), col('UPTIME', 15), col('R/I/S', 8)], rows)
    );
  }
  function showOmpSum(S) {
    const e = eq(S),
      n = (e.cfg.sdwan || {}).omp || {},
      up = S.L.c.omp[S.rn].length,
      R = edgeRoutes(S.L, S.rn);
    return [
      ['oper-state', n.hasOwnProperty('shutdown') ? 'DOWN' : 'UP'],
      ['admin-state', n.hasOwnProperty('shutdown') ? 'DOWN' : 'UP'],
      ['personality', 'vedge'],
      ['device-role', 'Edge-Router'],
      ['omp-uptime', up ? T_(S, `o|${S.rn}|${S.L.c.omp[S.rn][0]}`) : '0:00:00:00'],
      ['routes-received', R.filter(r => r.from !== '0.0.0.0').length],
      ['routes-installed', R.filter(inst).length],
      ['routes-sent', S.L.c.orig[S.rn].length * S.L.c.tl[S.rn].length],
      ['tlocs-received', tlocRows(S.L, S.rn).filter(t => t.from !== '0.0.0.0').length],
      ['tlocs-sent', S.L.c.tl[S.rn].length * up],
      ['policy-received', policyText(S) ? 1 : 0],
      ['vsmart-peers', up],
    ]
      .map(x => pad(x[0], 24) + x[1])
      .join('\n');
  }

  // ---------------------------------------------------------------- plan de données : BFD, tunnels, app-route
  function bfdRows(S, a = []) {
    let l = S.L.c.bfd[S.rn];
    for (let i = 0; i < a.length; i++) {
      const w = a[i];
      if ('local-color'.startsWith(w) && w.length > 1) {
        const c = a[++i];
        l = l.filter(b => b.a.color === c);
      } else if ('remote-color'.startsWith(w) && w.length > 1) {
        const c = a[++i];
        l = l.filter(b => b.b.color === c);
      } else if ('system-ip'.startsWith(w)) {
        const c = a[++i];
        l = l.filter(b => b.b.sys === c);
      } else if ('site-id'.startsWith(w)) {
        const c = +a[++i];
        l = l.filter(b => b.b.site === c);
      } else return null;
    }
    return l.slice().sort((x, y) => x.b.site - y.b.site || ip2n(x.b.sys) - ip2n(y.b.sys) || x.a.color.localeCompare(y.a.color));
  }
  function showBfd(S, a) {
    const l = bfdRows(S, a);
    if (!l) return INV;
    const fl = b => S.L.st.flap[b.key] || 0;
    return table(
      [
        col('SYSTEM IP', 16),
        col('SITE ID', 8),
        col('STATE', 10),
        col('SOURCE TLOC|COLOR', 15),
        col('REMOTE TLOC|COLOR', 15),
        col('SOURCE IP', 15),
        col('DST PUBLIC|IP', 15),
        col('DST PUBLIC|PORT', 11),
        col('ENCAP', 6),
        col('DETECT|MULTIPLIER', 10),
        col('TX|INTERVAL(msec)', 14),
        col('UPTIME', 14),
        col('TRANSITIONS', 11),
      ],
      l.map(b => [
        b.b.sys,
        b.b.site,
        b.up ? 'up' : 'down',
        b.a.color,
        b.b.color,
        b.a.priv,
        b.dst,
        b.dport,
        b.enc,
        b.mult,
        b.hello,
        b.up ? T_(S, 'b|' + b.key) : 'NA',
        fl(b) * 2 + (b.up ? 0 : 1),
      ]),
    );
  }
  const showBfdSum = S => {
    const l = S.L.c.bfd[S.rn],
      up = l.filter(b => b.up).length;
    return [
      ['sessions-total', l.length],
      ['sessions-up', up],
      ['sessions-max', l.length],
      ['sessions-flap', Object.keys(S.L.st.flap).filter(k => k.startsWith(S.rn + '|')).length],
      ['poll-interval', leaf(eq(S).cfg, 'bfd app-route poll-interval') || 600000],
    ]
      .map(x => pad(x[0], 24) + x[1])
      .join('\n');
  };
  const rnd = (s, n) => hash(s) % n;
  function showApr(S, a) {
    const l = bfdRows(S, a);
    if (!l) return INV;
    const P = polOf(S),
      sl = P ? subs(P.policy, 'sla-class').map(([n]) => NS.slaOf(P, n)) : [];
    return (
      l
        .filter(b => b.up)
        .map(b => {
          const pk = 600,
            m = sl.map((s, i) => (NS.meets(s, b) ? i + 1 : null)).filter(x => x != null);
          return (
            `app-route statistics ${b.a.priv} ${b.dst} ${b.enc} ${b.a.port} ${b.dport}\n remote-system-ip         ${b.b.sys}\n local-color              ${b.a.color}\n remote-color             ${b.b.color}\n sla-class-index          ${[0, ...m].join(',')}\n fallback-sla-class-index None\n enhanced-app-route       Disabled\n app-probe-class-list     None\n mean-loss                ${Math.round(b.loss)}\n mean-latency             ${b.lat}\n mean-jitter              ${b.jit}\n` +
            table(
              [
                col('INDEX', 5),
                col('TOTAL|PACKETS', 7),
                col('LOSS', 4),
                col('AVERAGE|LATENCY', 7),
                col('AVERAGE|JITTER', 7),
                col('TX DATA|PKTS', 7),
                col('RX DATA|PKTS', 7),
              ],
              [0, 1, 2, 3, 4, 5].map(i => [
                i,
                pk,
                Math.round((pk * b.loss) / 100),
                b.lat + rnd(b.key + i, 2),
                b.jit,
                1200 + rnd(b.key + i, 900),
                1100 + rnd(i + b.key, 900),
              ]),
            )
          );
        })
        .join('\n\n') || '% No entries found.'
    );
  }
  function showSlaC(S) {
    const P = polOf(S),
      l = [{ name: '__all_tunnels__' }, ...(P ? subs(P.policy, 'sla-class').map(([n]) => NS.slaOf(P, n)) : [])];
    return table(
      [col('INDEX', 5), col('NAME', 24), col('LOSS', 6), col('LATENCY', 8), col('JITTER', 6)],
      l.map((s, i) => [i, s.name, s.loss ?? 0, s.latency ?? 0, s.jitter ?? 0]),
    );
  }
  const showTun = S => {
    const l = bfdRows(S);
    return table(
      [
        col('TUNNEL|PROTOCOL', 8),
        col('SOURCE IP', 15),
        col('DEST IP', 15),
        col('SOURCE|PORT', 6),
        col('DEST|PORT', 6),
        col('SYSTEM IP', 15),
        col('LOCAL COLOR', 14),
        col('REMOTE COLOR', 14),
        col('TUNNEL|MTU', 6),
        col('tx-pkts', 9),
        col('tx-octets', 10),
        col('rx-pkts', 9),
        col('rx-octets', 10),
      ],
      l.map(b => {
        const n = 24000 + rnd(b.key, 60000),
          r = b.up ? n - rnd(b.b.sys, 900) : 0;
        return [b.enc, b.a.priv, b.dst, b.a.port, b.dport, b.b.sys, b.a.color, b.b.color, b.up ? 1442 : 1442, n, n * 142, r, r * 142];
      }),
    );
  };
  // ---------------------------------------------------------------- clés IPsec
  const keyHash = s => '*****' + hash(s).toString(16).slice(-4).padStart(4, '0');
  const myKey = (e, t, old) => keyHash(e.name + t.color + ((e.rk || 0) - (old ? 1 : 0)));
  function showLocalSa(S) {
    const e = eq(S);
    return table(
      [col('TLOC ADDRESS', 16), col('TLOC COLOR', 15), col('SPI', 6), col('SOURCE|IPv4', 16), col('SOURCE|IPv6', 6), col('SOURCE|PORT', 6), col('KEY HASH', 9)],
      S.L.c.tl[S.rn].flatMap(t => [0, 1].map(i => [t.sys, t.color, NS.spi(e, t.color) + i, t.priv, '::', t.port, myKey(e, t, !i)])),
    );
  }
  function showOutSa(S) {
    const e = S.L.st.edges;
    return table(
      [
        col('SOURCE|IP', 15),
        col('SOURCE|PORT', 6),
        col('DEST|IP', 15),
        col('DEST|PORT', 6),
        col('SPI', 5),
        col('TUNNEL|MTU', 6),
        col('REMOTE|TLOC ADDRESS', 15),
        col('REMOTE|TLOC COLOR', 14),
        col('INTEGRITY|USED', 11),
        col('KEY HASH', 9),
        col('NEGOTIATED|ENCRYPTION ALGORITHM', 21),
        col('TC SPIs', 7),
      ],
      bfdRows(S)
        .filter(b => b.enc === 'ipsec' && b.integ)
        .map(b => [b.a.priv, b.a.port, b.dst, b.dport, NS.spi(e[b.b.e], b.b.color) + 1, 1442, b.b.sys, b.b.color, b.integ, myKey(e[b.b.e], b.b), 'AES-GCM-256', 8]),
    );
  }
  const showIpsec = S =>
    table(
      [
        col('SOURCE|IP', 15),
        col('SOURCE|PORT', 6),
        col('DEST|IP', 15),
        col('DEST|PORT', 6),
        col('REMOTE|TLOC ADDRESS', 15),
        col('REMOTE|TLOC COLOR', 14),
        col('LOCAL|TLOC ADDRESS', 15),
        col('LOCAL|TLOC COLOR', 14),
        col('NEGOTIATED|ENCRYPTION ALGORITHM', 21),
        col('INTEGRITY|USED', 11),
        col('SPI', 5),
      ],
      bfdRows(S)
        .filter(b => b.enc === 'ipsec' && b.integ)
        .map(b => [b.dst, b.dport, b.a.priv, b.a.port, b.b.sys, b.b.color, b.a.sys, b.a.color, 'AES-GCM-256', b.integ, NS.spi(eq(S), b.a.color) + 1]),
    );
  function showSecInfo(S) {
    const i = NS.ipsecOf(eq(S));
    return [
      ['authentication-type', 'deprecated'],
      ['rekey', i.rekey],
      ['replay-window', i.window],
      ['encryption-supported', '"AES_GCM_256 (and AES_256_CBC for multicast)"'],
      ['fips-mode', 'Disabled'],
      ['pairwise-keying', i.pairwise ? 'Enabled' : 'Disabled'],
      ['pwk-sym-rekey', 'Enabled'],
      ['extended-ar-window', 'Disabled'],
      ['integrity-type', `"${i.types.join(' ')}"`],
    ]
      .map(([k, v]) => `security-info ${k} ${v}`)
      .join('\n');
  }

  // ---------------------------------------------------------------- politiques reçues des vSmarts
  const polOf = S => {
    const k = S.L.c.xch[S.rn][0];
    return k ? S.L.st.ctl[k].cfg : null;
  };
  // Texte de « from-vsmart » : classes SLA, data policies, app-route policies, puis les listes qu'elles citent
  function policyText(S, only) {
    const P = polOf(S);
    if (!P) return '';
    const site = +leaf(eq(S).cfg.system, 'site-id'),
      o = [],
      li = { 'app-list': new Set(), 'vpn-list': new Set(), 'data-prefix-list': new Set(), 'data-ipv6-prefix-list': new Set(), 'tloc-list': new Set() },
      sc = new Set(),
      pols = [];
    const walk = x => {
      for (const k of Object.keys(x)) {
        const w = k.split(' '),
          t = w[0].replace(/^(source|destination)-/, '');
        if (li[t] && w[1]) li[t].add(w[1]);
        const i = w.indexOf('sla-class');
        if (i >= 0) sc.add(w[i + 1]);
        if (w[0] === 'service' && w.includes('tloc-list')) li['tloc-list'].add(w[w.indexOf('tloc-list') + 1]);
        if (x[k]) walk(x[k]);
      }
    };
    const body = (n, m) => {
      const l = text(CTLG, n, m, 1).filter(x => x.trim() !== 'exit'),
        r = [];
      l.forEach((x, i) => {
        r.push(x);
        if (/^ *nat use-vpn/.test(x) && !/nat fallback/.test(l[i + 1] || '')) r.push(x.replace('nat use-vpn 0', 'no nat fallback'));
      });
      return r;
    };
    for (const x of applied(P, site, 'data-policy')) {
      const [nm, dir] = x.split(' '),
        n = P.policy['data-policy ' + nm];
      if (n) (walk(n), pols.push('from-vsmart data-policy ' + nm, ' direction ' + dir, ...body(n, 'dp')));
    }
    for (const nm of applied(P, site, 'app-route-policy')) {
      const n = P.policy['app-route-policy ' + nm];
      if (n) (walk(n), pols.push('from-vsmart app-route-policy ' + nm, ...body(n, 'arp')));
    }
    if (!pols.length) return '';
    for (const x of sc) {
      const c = P.policy['sla-class ' + x];
      if (c) o.push('from-vsmart sla-class ' + x, ...text(CTLG, c, 'sla', 1).filter(l => l.trim() !== 'exit'));
    }
    o.push(...pols);
    for (const [k, set] of Object.entries(li)) for (const v of set) o.push(`from-vsmart lists ${k} ${v}`, ...Object.keys((P.policy.lists || {})[`${k} ${v}`] || {}).map(x => ' ' + x));
    if (!only) return o.join('\n');
    const r = [];
    let on = false;
    for (const l of o) {
      if (/^from-vsmart/.test(l)) on = l.startsWith('from-vsmart ' + only);
      if (on) r.push(l);
    }
    return r.join('\n');
  }
  const showFrom = (S, a) => {
    const k = a[0] && ['sla-class', 'data-policy', 'app-route-policy', 'lists'].find(x => x.startsWith(a[0]));
    return a[0] && !k ? INV : policyText(S, k) || '% No entries found.';
  };
  // Décision de CE routeur pour un flux qui entre par le LAN
  function showSvc(S, a) {
    const o = {};
    for (let i = 0; i < a.length; i++) {
      const k = ['vpn', 'interface', 'source-ip', 'dest-ip', 'protocol', 'source-port', 'dest-port', 'dscp', 'app', 'all'].find(
        x => x === a[i].toLowerCase() || (a[i].length > 1 && x.startsWith(a[i].toLowerCase())),
      );
      if (!k) return INV;
      if (k === 'all') {
        o.all = 1;
        continue;
      }
      if (a[i + 1] == null) return INC;
      o[k] = a[++i];
      if (k === 'interface' && /^[a-z]+$/i.test(o[k]) && /^\d/.test(a[i + 1] || '')) o[k] += a[++i];
    }
    if (!o.vpn || !o.interface || !o['source-ip'] || !o['dest-ip'] || !o.protocol) return INC;
    if (!NS.addr(o['dest-ip']) || !NS.addr(o['source-ip'])) return INV;
    if (!S.L.c.rib[S.rn][o.vpn]) return `% VPN ${o.vpn} does not exist`;
    const f = { src: o['source-ip'], app: o.app, dscp: o.dscp, proto: +o.protocol, sport: o['source-port'] != null ? +o['source-port'] : null, dport: o['dest-port'] != null ? +o['dest-port'] : null },
      p = path(S.L, S.rn, +o.vpn, o['dest-ip'], f),
      g = p.legs[0];
    record(S.L, 'svcpath', { r: S.rn, d: o['dest-ip'], app: o.app || null });
    if (p.dia) {
      const x = NS.natExit(S.L, eq(S)).filter(t => p.dia.includes(t.color));
      return (o.all ? `Number of possible next hops: ${x.length}\n` : '') + (o.all ? x : x.slice(0, 1)).map(t => `Next Hop: Remote\n  Remote IP: ${t.l.gw}, Interface ${t.ifn} Index: ${6 + +/\d+$/.exec(t.ifn)[0]}`).join('\n');
    }
    if (!g) {
      const r = p.r;
      return !p.ok || !r ? 'Next Hop: Blackhole' : `Next Hop: Remote\n  Remote IP: ${r.nh || o['dest-ip']}, Interface ${r.ifn || nhIf(S, r)} Index: 9`;
    }
    if (!g.tun) return `Next Hop: Remote\n  Remote IP: ${lpm(S.L.c.rib[S.rn][o.vpn], NS.addr(o['dest-ip'])).nh}, Interface ${nhIf(S, lpm(S.L.c.rib[S.rn][o.vpn], NS.addr(o['dest-ip'])))} Index: 9`;
    const L = o.all ? g.tun : [g.use];
    return (
      (o.all ? `Number of possible next hops: ${L.length}\n` : '') +
      L.map(
        b =>
          `Next Hop: ${b.enc === 'gre' ? 'GRE' : 'IPsec'}\n  Source: ${b.a.priv} ${b.a.port} Destination: ${b.dst} ${b.dport} Local Color: ${b.a.color} Remote Color: ${b.b.color} Remote System IP: ${b.b.sys}`,
      ).join('\n')
    );
  }

  // ---------------------------------------------------------------- compteurs : trafic de fond depuis le dernier changement de politique
  const pkts = (S, kind, pol, vl, name) => {
    const n = NS.counters(S.L)[`${S.rn}|${kind}|${pol}|${vl}|${name}`] || 0;
    return Math.round(n * Math.min(5400, Math.max(2, (Date.now() - S.L.st.polT) / 1000)));
  };
  // Noms des compteurs d'une suite de séquences, celui de l'action par défaut en tête
  const names = (n, ...ways) => ['default_action_count', ...NS.seqs(n).flatMap(q => ways.map(w => leaf(q.v[w], 'count')).filter(Boolean))];
  function showDpf(S) {
    const P = polOf(S) || {},
      o = [];
    for (const x of applied(P, +leaf(eq(S).cfg.system, 'site-id'), 'data-policy')) {
      const nm = x.split(' ')[0];
      o.push('data-policy-filter ' + nm);
      for (const [vl, b] of subs(P.policy['data-policy ' + nm], 'vpn-list')) {
        o.push(' data-policy-vpnlist ' + vl);
        for (const c of names(b, 'action accept', 'action drop')) {
          const n = pkts(S, 'data', nm, vl, c);
          o.push('  data-policy-counter ' + c, '   packets ' + n, '   bytes   ' + n * 642);
        }
      }
    }
    return o.join('\n') || '% No entries found.';
  }
  function showApf(S) {
    const P = polOf(S) || {},
      rows = [];
    for (const nm of applied(P, +leaf(eq(S).cfg.system, 'site-id'), 'app-route-policy'))
      for (const [vl, b] of subs(P.policy['app-route-policy ' + nm], 'vpn-list'))
        names(b, 'action').forEach((c, i) => {
          const n = pkts(S, 'aar', nm, vl, c);
          rows.push([i || rows.length ? '' : ' ' + nm, i ? '' : vl, c, n, n * 214]);
        });
    return rows.length ? table([col('NAME', 15), col('NAME', 5), col('COUNTER NAME', 33), col('PACKETS', 13), col('BYTES', 12)], rows) : '% No entries found.';
  }
  const acls = e => ['access-list', 'ipv6 access-list'].flatMap(k => subs(e.cfg.policy, k).map(([n, b]) => ({ n, b, k, on: subs(e.cfg.sdwan, 'interface').flatMap(([i, x]) => leaves(x, k).filter(z => z.startsWith(n + ' ')).map(z => [i, z.split(' ')[1]])) })));
  function showAclC(S) {
    const rows = acls(eq(S)).flatMap(a =>
      names(a.b, 'action accept', 'action drop').map((c, i) => {
        const n = a.on.length ? pkts(S, 'acl-in', a.n, '', c) + pkts(S, 'acl-out', a.n, '', c) : 0;
        return [i ? '' : a.n, c, n, n * 214];
      }),
    );
    return rows.length ? table([col('NAME', 7), col('COUNTER NAME', 33), col('PACKETS', 13), col('BYTES', 12)], rows) : '% No entries found.';
  }
  const showAclA = S => {
    const rows = acls(eq(S)).flatMap(a => a.on.map(([i, d], j) => [j ? '' : a.n, i, d]));
    return rows.length ? table([col('NAME', 16), col('INTERFACE|NAME', 20), col('INTERFACE|DIRECTION', 9)], rows) : '% No entries found.';
  };
  const showAclN = S => {
    const l = acls(eq(S));
    return l.length ? table([col('NAME', 20)], l.map(a => [a.n])) : '% No entries found.';
  };
  // Routes de service : celles du routeur, ou toutes celles reçues par un vSmart
  function showOmpSvc(S) {
    const from = isCtl(S.rn) ? peersOf(S) : [eq(S)],
      rows = [];
    for (const e of from) {
      const sys = leaf(e.cfg.system, 'system-ip'),
        all = [...NS.vrfs(e).map(v => ({ v: +v, t: 'VPN', l: 1001 + v / 10 })), ...(S.L.c.svc[e.name] || []).map(x => ({ v: x.vpn, t: x.type, l: 1010 + x.vpn / 10 }))].sort((a, b) => a.v - b.v || (a.t === 'VPN' ? -1 : 1));
      all.forEach((x, k) =>
        S.L.c.tl[e.name].forEach((t, i) => rows.push([i || k ? '' : 'ipv4', i ? '' : x.v, i ? '' : x.t, i ? '' : sys, isCtl(S.rn) ? sys : '0.0.0.0', 66 + 2 * i, x.l, isCtl(S.rn) ? 'C,I,R' : 'C,Red,R'])),
      );
    }
    return rows.length
      ? 'C   -> chosen\nI   -> installed\nRed -> redistributed\nRej -> rejected\nL   -> looped\nR   -> resolved\nS   -> stale\nExt -> extranet\nInv -> invalid\n\n' +
          table([col('ADDRESS|FAMILY', 8), col('VPN', 6), col('SERVICE', 8), col('ORIGINATOR', 15), col('FROM PEER', 16), col('PATH|ID', 6), col('LABEL', 8), col('STATUS', 9)], rows)
      : '% No entries found.';
  }
  function showRm(S, a) {
    const e = eq(S),
      l = subs(e.cfg, 'route-map').filter(([k]) => !a[0] || k.startsWith(a[0] + ' '));
    if (!l.length) return a[0] ? `route-map ${a[0]} not found` : '';
    return l
      .sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }))
      .map(([k, n]) => {
        const [nm, act, q] = k.split(' '),
          of = w => leaves(n, w).map(x => '    ' + (w === 'match' ? x.replace(/prefix-list (\S+)$/, 'prefix-lists: $1 ') : x.replace(/"/g, '')));
        return `route-map ${nm}, ${act}, sequence ${q}\n  Match clauses:\n${of('match').map(x => x + '\n').join('')}  Set clauses:\n${of('set').map(x => x + '\n').join('')}  Policy routing matches: 0 packets, 0 bytes`;
      })
      .join('\n');
  }
  const showPl = f => (S, a) => {
    const w = f === 6 ? 'ipv6 prefix-list' : 'ip prefix-list',
      by = {};
    for (const x of leaves(eq(S).cfg, w)) {
      const q = x.split(' ');
      if (!a[0] || q[0] === a[0]) (by[q[0]] ||= []).push(q.slice(1).join(' '));
    }
    const k = Object.keys(by);
    if (!k.length) return a[0] ? `%Can't find a prefix-list called ${a[0]}` : '';
    return k.map(n => `${w}: ${n}: ${by[n].length} entries\n${by[n].sort((x, y) => parseInt(x.slice(4)) - parseInt(y.slice(4))).map(x => '   ' + x).join('\n')}`).join('\n');
  };

  // ---------------------------------------------------------------- routage par VRF, interfaces, généralités
  const CODES = `Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area
       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2
       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP
       n - NAT, Ni - NAT inside, No - NAT outside, Nd - NAT DIA
       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2
       ia - IS-IS inter area, * - candidate default, U - per-user static route
       H - NHRP, G - NHRP registered, g - NHRP registration summary
       o - ODR, P - periodic downloaded static route, l - LISP
       a - application route
       + - replicated route, % - next hop override, p - overrides from PfR
       & - replicated local route overrides by connected
`;
  const CODES6 = `Codes: C - Connected, L - Local, S - Static, U - Per-user Static route
       B - BGP, R - RIP, H - NHRP, HG - NHRP registered
       Hg - NHRP registration summary, HE - NHRP External, I1 - ISIS L1
       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP
       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination
       NDr - Redirect, O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1
       OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1, ON2 - OSPF NSSA ext 2
       a - Application, m - OMP`;
  const codeOf = r => (r.code !== 'O' ? r.code : { 'ospf-inter': 'O IA', 'ospf-external': 'O E2' }[r.proto] || 'O');
  const viaOmp = r => [...new Map(r.nhs.map(h => [h.sys, h])).values()];
  const nhIf = (S, r) =>
    (NS.ifs(eq(S)).find(i => i.up && NS.addr(r.nh) && NS.connected(eq(S), i.vrf, r.f).some(c => c.ifn === i.name && NS.covers(c, NS.addr(r.nh)))) || {}).name || '';
  const ageOf = (S, h) => {
    const b = S.L.c.bfd[S.rn].find(x => x.up && x.b.sys === h.sys && x.b.color === h.color);
    return hms(b ? since(S.L, 'b|' + b.key) : 5400000);
  };
  // Lecture des arguments communs : [vrf N] [omp | bgp | ospf | static | connected | summary | adresse]
  function ribArgs(S, a) {
    const o = { v: '0' },
      w = a.slice();
    if (w[0] && 'vrf'.startsWith(w[0].toLowerCase())) {
      o.v = w[1];
      w.splice(0, 2);
      if (o.v == null) return INC;
    }
    if (w[0]) {
      const kinds = { omp: 'm', bgp: 'B', ospf: 'O', static: 'S', connected: 'C' },
        k = Object.keys(kinds).find(x => x.startsWith(w[0].toLowerCase()));
      if (NS.addr(w[0].split('/')[0])) o.dst = NS.addr(w[0].split('/')[0]);
      else if (w[0].length > 1 && 'summary'.startsWith(w[0])) o.sum = true;
      else if (k) o.only = kinds[k];
      else return INV;
    }
    o.rib = S.L.c.rib[S.rn][o.v];
    return o;
  }
  function ribSummary(o, f) {
    const n = {};
    for (const r of o.rib.filter(x => x.f === f)) {
      const k = { C: 'connected', S: 'static', m: 'omp', B: 'bgp', O: 'ospf', n: 'nat' }[r.code];
      n[k] = (n[k] || 0) + 1;
      if (r.code === 'C') n.local = (n.local || 0) + 1;
    }
    const rows = Object.entries(n).map(([k, x]) => pad(k, 16) + pad(0, 12) + pad(x, 12) + pad(0, 12) + pad(x * 104, 12) + x * 312);
    return [
      `IP routing table name is ${o.v === '0' ? 'default (0x0)' : `${o.v} (0x${+o.v})`}`,
      'IP routing table maximum-paths is 32',
      'Route Source    Networks    Subnets     Replicates  Overhead    Memory (bytes)',
      ...rows,
      pad('Total', 16) + pad(0, 12) + Object.values(n).reduce((a, b) => a + b, 0),
    ].join('\n');
  }
  function routeDetail(S, r, o) {
    const nm = { C: 'connected', S: 'static', m: 'omp', B: `bgp ${NS.bgpAs(eq(S))}`, O: 'ospf', n: 'nat-route' }[r.code],
      h = r.nhs && viaOmp(r),
      down = r.down ? '\n  SDWAN Down' : '',
      head = `\nRouting Table: ${o.v}\nRouting entry for ${NS.pstr(r)}\n  Known via "${nm}", distance ${r.ad ?? 0}, metric ${r.metric || 0}${r.len ? '' : ', candidate default path'}${r.code === 'm' ? ', type omp' : r.code === 'C' ? ' (connected, via interface)' : ''}${down}\n`;
    if (h)
      return (
        head +
        `  Last update from ${h[0].sys} on Sdwan-system-intf, ${ageOf(S, h[0])} ago\n  Routing Descriptor Blocks:\n` +
        h
          .map(
            (x, i) =>
              `  ${i ? ' ' : '*'} ${x.sys} (default), from ${x.sys}, ${ageOf(S, x)} ago, via Sdwan-system-intf\n      Route metric is 0, traffic share count is 1`,
          )
          .join('\n')
      );
    return (
      head +
      `  Routing Descriptor Blocks:\n  * ${r.code === 'n' ? 'directly connected, via Null0' : r.nh ? r.nh + (r.nbr ? `, from ${r.nh}, 01:42:07 ago${nhIf(S, r) ? ', via ' + nhIf(S, r) : ''}` : '') : 'directly connected, via ' + r.ifn}\n      Route metric is ${r.metric || 0}, traffic share count is 1${r.path && r.path.length ? `\n      AS Hops ${r.path.length}` : ''}`
    );
  }
  function showIpRoute(S, a) {
    const o = ribArgs(S, a);
    if (typeof o === 'string') return o;
    if (!o.rib) return `% IP routing table vrf ${o.v} does not exist`;
    const rib = o.rib.filter(r => r.f === 4);
    if (o.sum) return ribSummary(o, 4);
    if (o.dst) {
      const r = lpm(rib, o.dst);
      return r ? routeDetail(S, r, o) : `\nRouting Table: ${o.v}\n% Network not in table`;
    }
    const d = rib.find(r => r.len === 0),
      out = [(o.v === '0' ? '' : `\nRouting Table: ${o.v}\n`) + CODES, `Gateway of last resort is ${d ? `${d.code === 'n' ? '0.0.0.0' : d.nh || d.nhs[0].sys} to network 0.0.0.0` : 'not set'}`, ''],
      maj = {};
    for (const r of rib) {
      if (o.only && r.code !== o.only) continue;
      const x = r.p >>> 24,
        c = Math.min(r.len, x < 128 ? 8 : x < 192 ? 16 : 24);
      (maj[pfx(net(r.p, c), c)] ||= []).push(r);
    }
    for (const [n, l] of Object.entries(maj)) {
      if (l[0].len && !(l.length === 1 && NS.pstr(l[0]) === n && l[0].code !== 'C')) {
        const m = new Set(l.flatMap(r => (r.code === 'C' ? [r.len, 32] : [r.len]))).size,
          k = l.reduce((x, r) => x + (r.code === 'C' ? 2 : 1), 0);
        out.push(`      ${n} is ${m > 1 ? 'variably subnetted' : 'subnetted'}, ${k} subnets${m > 1 ? `, ${m} masks` : ''}`);
      }
      for (const r of l) {
        const c = r.code === 'n' ? (r.len ? 'n  Nd' : 'n*Nd') : codeOf(r) + (r.len ? '' : '*'),
          head = pad(c, 9) + pfx(r.p, r.len) + ' ';
        if (r.code === 'C') {
          out.push(`${head}is directly connected, ${r.ifn}`);
          if (!o.only) out.push(`${pad('L', 9)}${n2ip(r.ip)}/32 is directly connected, ${r.ifn}`);
        } else if (r.code === 'n') out.push(head + '[6/0], 01:42:07, Null0');
        else if (r.code === 'S') out.push(head + (r.nh === 'Null0' ? 'is directly connected, Null0' : `[1/0] via ${r.nh}`));
        else if (r.code === 'm') viaOmp(r).forEach((h, i) => out.push(`${i ? ' '.repeat(18) : head}[251/0] via ${h.sys}, ${ageOf(S, h)}, Sdwan-system-intf`));
        else out.push(`${head}[${r.ad}/${r.metric}] via ${r.nh}, 01:42:07${r.code === 'O' ? ', ' + nhIf(S, r) : ''}`);
      }
    }
    return out.join('\n');
  }
  function showIp6Route(S, a) {
    const o = ribArgs(S, a);
    if (typeof o === 'string') return o;
    if (!o.rib) return `% IPv6 routing table ${o.v} does not exist`;
    const rib = o.rib.filter(r => r.f === 6);
    if (o.sum) return ribSummary(o, 6);
    const one = r => {
      const h = `${pad(codeOf(r).replace('O IA', 'OI').replace('O E2', 'OE2'), 4)}${NS.pstr(r)} `;
      if (r.code === 'C')
        return [`${h}[0/0]\n     via ${r.ifn}, directly connected`, `${pad('L', 4)}${NS.astr({ f: 6, n: r.ip })}/128 [0/0]\n     via ${r.ifn}, receive`];
      if (r.code === 'm')
        return [
          `${h}[251/0]\n${viaOmp(r)
            .map(x => `     via ${x.sys}%default, Sdwan-system-intf%default`)
            .join('\n')}`,
        ];
      return [`${h}[${r.ad}/${r.metric || 0}]\n     via ${r.nh}${nhIf(S, r) ? ', ' + nhIf(S, r) : ''}`];
    };
    if (o.dst) {
      const r = lpm(rib, o.dst);
      return r
        ? `Routing entry for ${NS.pstr(r)}\n  Known via "${{ C: 'connected', S: 'static', m: 'omp', B: 'bgp ' + NS.bgpAs(eq(S)) }[r.code]}", distance ${r.ad}, metric ${r.metric || 0}${r.code === 'm' ? ', type omp' : ''}\n  Routing paths:\n${one(
            r,
          )[0]
            .split('\n')
            .slice(1)
            .join('\n')
            .replace(/^ {5}via /gm, '    ')}`
        : '% Route not found';
    }
    const l = rib.filter(r => !o.only || r.code === o.only).flatMap(one);
    return `IPv6 Routing Table - ${o.v === '0' ? 'default' : o.v} - ${l.length} entries\n${CODES6}\n${l.join('\n')}`;
  }
  const brief = S =>
    [
      'Interface              IP-Address      OK? Method Status                Protocol',
      ...NS.ifs(eq(S)).map(
        i =>
          pad(i.name, 23) +
          pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) +
          'YES ' +
          pad(i.dhcp ? 'DHCP' : i.ip != null ? (i.un ? 'TFTP' : 'other') : 'unset', 7) +
          pad(!i.adm ? 'administratively down' : i.up ? 'up' : 'down', 22) +
          (i.up ? 'up' : 'down'),
      ),
      pad('Sdwan-system-intf', 23) + pad(leaf(eq(S).cfg.system, 'system-ip') || 'unassigned', 16) + 'YES unset  ' + pad('up', 22) + 'up',
    ].join('\n');
  const brief6 = S =>
    NS.ifs(eq(S))
      .map(
        i =>
          `${pad(i.name, 23)}[${!i.adm ? 'administratively down' : i.up ? 'up' : 'down'}/${i.up ? 'up' : 'down'}]\n    ${i.ip6 != null ? NS.astr({ f: 6, n: i.ip6 }) : 'unassigned'}`,
      )
      .join('\n');
  const showVrf = S =>
    [
      '  Name                             Default RD            Protocols   Interfaces',
      ...subs(eq(S).cfg, 'vrf definition').map(
        ([n, d]) =>
          pad('  ' + n, 35) +
          pad(leaf(d, 'rd') || '<not set>', 22) +
          pad(['ipv4', 'ipv6'].filter(f => NS.has(d, 'address-family ' + f)).join(','), 12) +
          NS.ifs(eq(S))
            .filter(i => i.vrf === n)
            .map(i => i.name.replace('GigabitEthernet', 'Gi'))
            .join(', '),
      ),
    ].join('\n');

  // ---------------------------------------------------------------- BGP, OSPF, NAT et TrustSec
  const noBgp = S => (NS.bgpAs(eq(S)) ? null : '% BGP not active');
  const BST = { up: null, noconf: 'Idle', as: 'Idle', down: 'Active', shut: 'Idle (Admin)', filtered: 'Active', none: 'Idle' };
  // Voisins configurés dans une famille : adresse, AS, état et préfixes reçus
  function bgpPeers(S, v, f) {
    const e = eq(S),
      n = NS.bgpNode(e) || {},
      af = v ? n[`address-family ipv${f} vrf ${v}`] : n,
      rib = S.L.c.learned[S.rn][v] || [];
    return leaves(af, 'neighbor')
      .filter(x => / remote-as /.test(x))
      .map(x => {
        const [ip, , as] = x.split(' ');
        if (!v) {
          const ifn = Object.keys(e.links).find(k => e.links[k].gw === ip && e.links[k].pe),
            st = ifn ? NS.peState(e, ifn) : 'down';
          return { ip, as, st, rx: 1 };
        }
        const nb = S.L.st.nbrs.find(q => NS.nbAt(q, S.rn).some(a => String(a.vpn) === v && [a.ip, a.ip6].some(z => z && NS.astr(NS.addr(z)) === ip))),
          a = nb && NS.nbAt(nb, S.rn).find(z => String(z.vpn) === v);
        return { ip, as, st: nb ? NS.nbState(S.L, nb, a, f) : 'down', rx: nb ? rib.filter(r => r.f === f && r.nbr === nb.id).length : 0 };
      });
  }
  function showBgpSum(S, v, f = 4) {
    if (noBgp(S)) return noBgp(S);
    const P = bgpPeers(S, v, f),
      id = leaf(eq(S).cfg.system, 'system-ip');
    return [
      `BGP router identifier ${id}, local AS number ${NS.bgpAs(eq(S))}`,
      'BGP table version is 14, main routing table version 14',
      '',
      'Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd',
      ...P.map(
        p =>
          (p.ip.length > 15 ? p.ip + '\n' + ' '.repeat(16) : pad(p.ip, 16)) +
          `4 ${lpad(p.as, 12)} ${lpad(p.st === 'up' ? 118 : 0, 7)} ${lpad(p.st === 'up' ? 121 : 0, 7)} ${lpad(p.st === 'up' ? 14 : 1, 8)}    0    0 ${pad(p.st === 'up' ? '01:42:07' : 'never', 8)} ${p.st === 'up' ? lpad(p.rx, 8) : BST[p.st] || 'Idle'}`,
      ),
    ].join('\n');
  }
  function showBgp(S, v, f = 4) {
    if (noBgp(S)) return noBgp(S);
    const L = S.L,
      e = eq(S),
      af = (NS.bgpNode(e) || {})[`address-family ipv${f} vrf ${v}`];
    if (!af) return '% No such VRF address family configured';
    const X = NS.learn(L, e, v, f, L.c.cross),
      rib = (L.c.rib[S.rn][v] || []).filter(r => r.f === f),
      om = leaves(af, 'redistribute').find(x => x.startsWith('omp')),
      red = om ? rib.filter(r => r.code === 'm' && NS.routeMap(e, (/route-map (\S+)/.exec(om) || [])[1], r)) : [],
      rows = [
        ...X.filter(r => r.code === 'B').map(r => ({
          r,
          nh: r.nh,
          best: rib.some(x => x === r || (x.code === 'B' && x.nh === r.nh && NS.pkey(x) === NS.pkey(r))),
          met: r.metric,
          path: r.path.join(' ') + (r.cross ? ' ?' : ' i'),
        })),
        ...red.map(r => ({
          r,
          nh: r.nhs[0].sys,
          best: true,
          met: 1000,
          w: 32768,
          path: (NS.has(af, 'propagate-aspath') ? [NS.overlayAs(e) || '', ...(r.nhs[0].path || [])].filter(Boolean).join(' ') + ' ' : '') + '?',
        })),
      ].sort((a, b) => NS.cmpP(a.r, b.r));
    return [
      `BGP table version is 14, local router ID is ${leaf(e.cfg.system, 'system-ip')}`,
      'Status codes: s suppressed, d damped, h history, * valid, > best, i - internal,',
      '              r RIB-failure, S Stale, m multipath, b backup-path, f RT-Filter,',
      '              x best-external, a additional-path, c RIB-compressed,',
      '              t secondary path, L long-lived-stale,',
      'Origin codes: i - IGP, e - EGP, ? - incomplete',
      '',
      '     Network          Next Hop            Metric LocPrf Weight Path',
      `Route Distinguisher: 1:${v} (default for vrf ${v})`,
      ...rows.map(x => {
        const p = NS.pstr(x.r);
        return ` *${x.best ? '>' : ' '}   ${p.length > 16 ? p + '\n' + ' '.repeat(22) : pad(p, 17)}${pad(x.nh, 20)}${lpad(x.met ?? 0, 6)} ${lpad(x.w ?? 0, 13)} ${x.path}`;
      }),
    ].join('\n');
  }
  // Annonces vers un voisin : IOS montre les routes qui passent la route-map de sortie, avec les attributs d'avant cette route-map
  function showAdv(S, v, f, ip) {
    const h = NS.addr(ip),
      n = h && S.L.st.nbrs.find(q => NS.nbAt(q, S.rn).some(a => String(a.vpn) === v && [a.ip, a.ip6].some(z => z && NS.astr(NS.addr(z)) === NS.astr(h))));
    if (!n) return '% No such neighbor or address family';
    const l = (S.L.c.cross[n.id] || []).filter(r => r.from === S.rn && r.f === f).sort(NS.cmpP);
    return [
      `BGP table version is 14, local router ID is ${leaf(eq(S).cfg.system, 'system-ip')}`,
      '     Network          Next Hop            Metric LocPrf Weight Path',
      `Route Distinguisher: 1:${v} (default for vrf ${v})`,
      ...l.map(r => {
        const p = NS.pstr(r),
          o = (S.L.c.rib[S.rn][v] || []).find(x => NS.pkey(x) === NS.pkey(r));
        return ` *>   ${p.length > 16 ? p + '\n' + ' '.repeat(22) : pad(p, 17)}${pad(o && o.nhs ? o.nhs[0].sys : '0.0.0.0', 20)}${lpad(1000, 6)} ${lpad(32768, 13)} ?`;
      }),
      '',
      `Total number of prefixes ${l.length}`,
    ].join('\n');
  }
  // « show bgp vpnv4 unicast vrf 10 [summary | neighbors X advertised-routes] », et la même chose en vpnv6
  const bgpCmd = f => (S, a) => {
    if (!a[0] || !'vrf'.startsWith(a[0])) return a[0] ? INV : INC;
    if (!a[1]) return INC;
    if (a[2] && a[2].length > 1 && 'neighbors'.startsWith(a[2])) return !a[3] || !a[4] ? INC : 'advertised-routes'.startsWith(a[4]) ? showAdv(S, a[1], f, a[3]) : INV;
    return a[2] ? ('summary'.startsWith(a[2]) ? showBgpSum(S, a[1], f) : INV) : showBgp(S, a[1], f);
  };
  function showOspf(S) {
    const rows = S.L.st.nbrs
      .filter(n => n.proto === 'ospf')
      .flatMap(n =>
        NS.nbAt(n, S.rn)
          .filter(a => NS.nbState(S.L, n, a) === 'up')
          .map(a => pad(n.rid || a.ip, 16) + pad('1', 6) + pad('FULL/DR', 16) + pad('00:00:3' + (hash(n.id) % 9), 12) + pad(a.ip, 16) + nhIf(S, { nh: a.ip, f: 4 })),
      );
    return rows.length ? ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface', ...rows].join('\n') : '';
  }
  function showNat(S) {
    const users = NS.edgesOf(S.L).flatMap(e => S.L.c.ctl[e.name].T.filter(t => t.l && t.l.ext && t.l.via === S.rn && t.l.ok && t.nat));
    const rows = users.flatMap(t =>
      [[CTRL.vsmart01.pub, 12346], [CTRL.vmanage01.pub, 12346], ...S.L.c.bfd[t.e].filter(b => b.a === t).map(b => [b.dst, b.dport])].map(
        ([d, p]) => `udp  ${pad(`${t.pub}:${t.pport}`, 22)}${pad(`${t.priv}:${t.port}`, 22)}${pad(`${d}:${p}`, 22)}${d}:${p}`,
      ),
    );
    return ['Pro  Inside global         Inside local          Outside local         Outside global', ...rows, `Total number of translations: ${rows.length}`].join('\n');
  }
  const showVer = S =>
    `Cisco IOS XE Software, Version 17.09.04a\nCisco IOS Software [Cupertino], Virtual XE Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.9.4a, RELEASE SOFTWARE (fc3)\n\n${hostOf(S)} uptime is 3 weeks, 2 days, 5 hours, 18 minutes\nSystem image file is "bootflash:packages.conf"\n\ncisco C8000V (VXE) processor (revision VXE) with 2027875K/3075K bytes of memory.\nProcessor board ID ${eq(S).serial}\nRouter operating mode: Controller-Managed`;
  const showSys = S => {
    const e = eq(S);
    return [
      'Viptela (tm) vEdge Operating System Software',
      'Copyright (c) 2013-2026 by Viptela, Inc.',
      'Controller Compatibility: 20.9',
      'Version: 17.09.04a.0.5921',
      '',
      'System logging to host  is disabled',
      'System logging to disk is enabled',
      '',
      'System state:            GREEN. All daemons up',
      'System FIPS state:       Disabled',
      '',
      'Personality:             vEdge',
      'Model name:              C8000V',
      'Device role:             cEdge-SDWAN',
      'Services:                None',
      'vManaged:                ' + !!e.managed,
      'Commit pending:          false',
      'Configuration template:  ' + (e.managed || 'None'),
      'Chassis serial number:   ' + e.serial,
    ].join('\n');
  };
  const showCert = S => {
    const e = eq(S);
    return e.active
      ? `Board-id certificate\n--------------------\nCertificate:\n    Data:\n        Version: 3 (0x2)\n        Serial Number: 0x${e.serial}\n        Signature Algorithm: sha256WithRSAEncryption\n        Issuer: C=US, O=Viptela Inc, OU=${ORG}, CN=Viptela Inc\n        Validity\n            Not Before: Nov  2 08:12:40 2026 GMT\n            Not After : Oct 30 08:12:40 2036 GMT\n        Subject: C=US, O=Viptela, OU=${ORG}, CN=vedge-${e.chassis}-0.viptela.com`
      : 'Certificate not installed';
  };
  const showRoot = S =>
    eq(S).rootca
      ? `Certificate:\n    Data:\n        Version: 3 (0x2)\n        Serial Number: 1 (0x1)\n        Signature Algorithm: sha256WithRSAEncryption\n        Issuer: C=FR, O=Aurora Sport, CN=Aurora Root CA\n        Validity\n            Not Before: Jan 12 09:00:00 2026 GMT\n            Not After : Jan 10 09:00:00 2036 GMT\n        Subject: C=FR, O=Aurora Sport, CN=Aurora Root CA`
      : '% No root certificate chain installed';
  const showLog = S =>
    [
      'Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)',
      '',
      'Log Buffer (512000 bytes):',
      '',
      ...eq(S).log,
    ].join('\n');
  const cfgText = (S, a) => {
    const L = text(gram(S), eq(S).cfg).filter((l, i, t) => !(l.trim() === 'exit' && isCtl(S.rn)) && t);
    if (!a.length) return L.join('\n');
    const w = a.map(x => x.toLowerCase());
    const o = [];
    let on = false,
      d = 0;
    for (const l of L) {
      const n = /^ */.exec(l)[0].length;
      if (!on && w.every((x, i) => (l.trim().split(' ')[i] || '').toLowerCase().startsWith(x)) && n <= 1) {
        on = true;
        d = n;
        o.push(l);
        continue;
      }
      if (on) {
        if (n <= d) {
          on = false;
          if (n === d && l.trim() !== '!' && l.trim() !== 'exit' && w.every((x, i) => (l.trim().split(' ')[i] || '').toLowerCase().startsWith(x))) {
            on = true;
            o.push(l);
          } else o.push('!');
        } else o.push(l);
      }
    }
    return o.length ? o.join('\n') : '% No entries found.';
  };
  // Cible d'un test : [vrf N] [ipv6] adresse [source interface]
  function target(S, a) {
    const o = { v: 0 },
      w = a.slice(),
      e = eq(S);
    if (w[0] === 'vrf') {
      o.v = +w[1];
      w.splice(0, 2);
    }
    if (/^ipv?6$|^ip$/.test(w[0] || '')) w.shift();
    if (!w[0]) return INC;
    o.d = NS.addr(w[0]);
    if (!o.d) {
      if (w[0] !== FQDN || !ctlOf(S).vb) return '% Unrecognized host or address, or protocol not running.';
      o.d = NS.addr(ctlOf(S).vb);
    }
    if (o.v && !S.L.c.rib[S.rn][o.v]) return `% VRF ${o.v} does not exist`;
    const k = w.findIndex((x, i) => i && /^so/.test(x));
    if (k > 0) {
      const i = ifInfo(e, normIf(w.slice(k + 1).join('')) || '-');
      if (!i || i.ip == null) return '% Invalid source interface - IP not enabled or interface is down';
      o.src = i;
    }
    return o;
  }
  // Un test en VPN 0 : passerelle, contrôleurs, ou interface de transport d'un autre site
  function ping0(S, d) {
    const T = ctlOf(S).T.filter(t => t.up && t.lan),
      ip = NS.astr(d),
      gw = T.find(t => t.l.gw === ip),
      other = NS.edgesOf(S.L)
        .flatMap(x => S.L.c.ctl[x.name].T)
        .find(t => t.up && t.route && [t.pub, t.priv].includes(ip));
    if (gw) return { ok: true, ms: 1 };
    if (d.f === 6 || !T.some(t => t.route && t.l.ok)) return { ok: false };
    if (Object.values(CTRL).some(c => c.pub === ip)) return { ok: true, ms: 12 };
    if (other)
      return {
        ok: NS.allows(other.t, 'icmp') && !(other.nat && other.priv === ip) && T.some(t => t.route && t.l.ok && (t.l.net === 'mpls') === (other.l.net === 'mpls')),
        ms: 12,
      };
    return { ok: T.some(t => t.route && t.l.ok && t.l.net !== 'mpls') && !/^(10|172|192\.168)\./.test(ip), ms: 12 };
  }
  function doPing(S, a) {
    const o = target(S, a);
    if (typeof o === 'string') return o;
    const ip = NS.astr(o.d);
    let r;
    if (!o.v) r = ping0(S, o.d);
    else {
      const own = NS.connected(eq(S), o.v, o.d.f)[0],
        me = own && NS.astr({ f: o.d.f, n: own.ip }),
        p = path(S.L, S.rn, o.v, ip, { src: me, app: 'icmp' });
      r = {
        ok: p.ok && (p.at === S.rn || (!!own && NS.both(S.L, S.rn, p.at, o.v, me, ip, { app: 'icmp' }, p.vpn).ok)),
        ms: p.legs.reduce((x, l) => x + (l.use ? l.use.lat : 1), 1),
      };
    }
    record(S.L, 'ping', { r: S.rn, v: o.v, d: ip, ok: r.ok });
    const m = Math.max(1, (r.ms || 1) * 2);
    return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:\n${o.src ? `Packet sent with a source address of ${n2ip(o.src.ip)} \n` : ''}${r.ok ? '!!!!!' : '.....'}\nSuccess rate is ${r.ok ? 100 : 0} percent (${r.ok ? 5 : 0}/5)${r.ok ? `, round-trip min/avg/max = ${m}/${m + 1}/${m + 3} ms` : ''}`;
  }
  function doTrace(S, a) {
    const o = target(S, a);
    if (typeof o === 'string') return o;
    const ip = NS.astr(o.d),
      out = ['Type escape sequence to abort.', `Tracing the route to ${ip}`, 'VRF info: (vrf in name/id, vrf out name/id)'];
    if (!o.v) return [...out, `  1 ${(ctlOf(S).T.find(t => t.up) || { l: { gw: '*' } }).l.gw} 2 msec 1 msec 2 msec`, '  2  *  *  * '].join('\n');
    const own = NS.connected(eq(S), o.v, o.d.f)[0],
      p = path(S.L, S.rn, o.v, ip, { src: own && NS.astr({ f: o.d.f, n: own.ip }) });
    let ms = 1,
      hop = 0;
    p.legs.forEach((l, i) => {
      ms += l.use ? l.use.lat * 2 : 1;
      const n = l.nbr && NS.nbById(S.L, l.nbr).at.find(x => x.e === l.from),
        c = NS.connected(S.L.st.edges[l.to], o.v, o.d.f)[0];
      void i;
      out.push(`  ${++hop} ${n ? n.ip : c ? NS.astr({ f: o.d.f, n: c.ip }) : '*'} ${ms} msec ${ms + 1} msec ${ms} msec`);
      if (l.svc) out.push(`  ${++hop} ${S.L.st.svcs.find(h => h.name === l.svc).ip} ${ms + 1} msec ${ms + 1} msec ${ms + 2} msec`);
    });
    const k = hop + 1;
    if (!p.ok) out.push(`  ${k}  *  *  * `);
    else if (!(p.r && p.r.code === 'C' && p.r.ip === o.d.n)) out.push(`  ${k} ${p.dia ? (NS.natExit(S.L, eq(S))[0] || { l: { gw: '*' } }).l.gw : p.out ? p.r.nh : ip} ${ms + 1} msec ${ms + 1} msec ${ms + 2} msec`);
    record(S.L, 'trace', { r: S.rn, v: o.v, d: ip, hops: p.hops, ok: p.ok });
    return out.join('\n');
  }

  // ---------------------------------------------------------------- actions : activation, certificat racine, relances
  function bump(S, pre) {
    for (const k of Object.keys(S.L.st.t)) if (k.startsWith(pre)) S.L.st.t[k] = Date.now();
  }
  function doActivate(S, a) {
    const e = eq(S),
      i = a.findIndex(x => /^ch/.test(x)),
      j = a.findIndex(x => /^to/.test(x));
    if (i < 0 || j < 0 || !a[i + 1] || !a[j + 1]) return INC;
    if (a[i + 1] !== e.chassis || a[j + 1] !== e.token) {
      return "Error: activation failed, chassis-number or token mismatch\n(simulateur) Recopie l'UUID et le token (OTP) donnés dans le brief.";
    }
    e.active = true;
    compute(S.L);
    return '';
  }
  function doRoot(S, a) {
    const e = eq(S),
      f = (a[0] || '').replace(/^bootflash:\/?/, '');
    if (!a[0]) return INC;
    const x = e.files.find(q => q.n === f);
    if (!x)
      return `Uploading root-ca-cert-chain via VPN 0\nCopying ... ${a[0]} via VPN 0\ncp: cannot stat '/bootflash/${f}': No such file or directory\nFailed to install the root certificate chain`;
    if (!x.ca) return `Uploading root-ca-cert-chain via VPN 0\nCopying ... ${a[0]} via VPN 0\nFailed to install the root certificate chain: invalid certificate file`;
    e.rootca = true;
    compute(S.L);
    return `Uploading root-ca-cert-chain via VPN 0\nCopying ... ${a[0]} via VPN 0\nUpdating the root certificate chain..\nSuccessfully installed the root certificate chain`;
  }
  const doDir = S => {
    const e = eq(S);
    return [
      'Directory of bootflash:/',
      '',
      ...e.files.map((f, i) => `${lpad(11 + i, 7)}  -rw-  ${lpad(f.s, 14)}  Dec 21 2026 09:1${i}:22 +01:00  ${f.n}`),
      '',
      '5183766528 bytes total (3417219072 bytes free)',
    ].join('\n');
  };

  // ---------------------------------------------------------------- vSmarts : vues du plan de contrôle central
  const peersOf = S => NS.edgesOf(S.L).filter(e => S.L.c.omp[e.name].includes(S.rn));
  const siteOf = (S, e) => +leaf(e.cfg.system, 'site-id');
  const cConn = S =>
    table(
      [
        col('INDEX', 5),
        col('PEER|TYPE', 7),
        col('PEER|PROT', 4),
        col('PEER|SYSTEM IP', 15),
        col('SITE|ID', 10),
        col('DOMAIN|ID', 6),
        col('PEER|PRIVATE IP', 15),
        col('PEER|PUBLIC IP', 15),
        col('PEER|PUB|PORT', 5),
        col('ORGANIZATION', 14),
        col('REMOTE COLOR', 15),
        col('STATE', 5),
        col('UPTIME', 11),
      ],
      [
        ...NS.edgesOf(S.L).flatMap(e =>
          S.L.c.ctl[e.name].conns
            .filter(c => c.id === S.rn && c.state === 'up')
            .map(c => [0, 'vedge', 'dtls', c.t.sys, c.t.site, 1, c.t.priv, c.t.pub, c.t.pport, ORG, c.color, 'up', T_(S, `c|${e.name}|${S.rn}|${c.color}`)]),
        ),
        ...Object.entries(CTRL)
          .filter(([k]) => k !== S.rn)
          .map(([k, c]) => [
            0,
            c.type,
            'dtls',
            k === 'vbond01' ? '0.0.0.0' : c.sys,
            k === 'vbond01' ? 0 : 1000,
            k.includes('ctl') ? 1 : 0,
            c.pub,
            c.pub,
            12346,
            ORG,
            'default',
            'up',
            '24:06:12:40',
          ]),
      ],
    );
  function cRoutes(S) {
    let id = 0;
    return peersOf(S)
      .flatMap(e =>
        S.L.c.orig[e.name].flatMap(r =>
          S.L.c.tl[e.name].map(t => ({
            ...r,
            from: t.sys,
            id: 66 + (id++ % 40),
            label: 1001 + r.vpn / 10,
            sys: t.sys,
            color: t.color,
            encap: t.encs.ipsec ? 'ipsec' : 'gre',
            st: 'C,R',
            pref: 0,
            origin: t.sys,
            osite: t.site,
          })),
        ),
      )
      .sort((a, b) => a.vpn - b.vpn || NS.cmpP(a, b));
  }
  const cTlocs = S => peersOf(S).flatMap(e => S.L.c.tl[e.name].map(t => ({ t, from: t.sys, st: 'C,I,R', bfd: '-', pref: (t.encs.ipsec || t.encs.gre).pref })));
  const cPeers = S =>
    'R -> routes received\nI -> routes installed\nS -> routes sent\n\n' +
    table(
      [col('PEER', 16), col('TYPE', 7), col('DOMAIN|ID', 6), col('OVERLAY|ID', 7), col('SITE|ID', 9), col('STATE', 8), col('UPTIME', 15), col('R/I/S', 8)],
      [
        ...peersOf(S).map(e => [
          leaf(e.cfg.system, 'system-ip'),
          'vedge',
          1,
          1,
          siteOf(S, e),
          'up',
          T_(S, `o|${e.name}|${S.rn}`),
          `${S.L.c.orig[e.name].length * S.L.c.tl[e.name].length}/0/${S.L.c.routes[e.name].filter(r => r.k === S.rn).length}`,
        ]),
        ...CTLS.filter(k => k !== S.rn).map(k => [CTRL[k].sys, 'vsmart', 1, 1, 1000, 'up', '24:06:12:31', `${cRoutes(S).length}/0/${cRoutes(S).length}`]),
      ],
    );
  const cValid = S =>
    table(
      [col('CHASSIS NUMBER', 45), col('SERIAL|NUMBER', 34), col('VALIDITY', 8), col('ORG', 14)],
      S.L.st.mgr.list.filter(k => S.L.st.mgr.pushed[k.chassis]).map(k => [k.chassis, k.serial, S.L.st.mgr.pushed[k.chassis], ORG]),
    );

  // ---------------------------------------------------------------- commandes d'exécution
  const INV = '__INV__',
    INC = '__INC__';
  const X = (w, f, h, o = {}) => ({ w: w.split(' '), f, h, ...o });
  const enter = S => {
    S.cand = clone(eq(S).cfg);
    S.st = [{ mode: 'conf', node: S.cand }];
    return isCtl(S.rn) ? `Entering configuration mode terminal` : `admin connected from 127.0.0.1 using console on ${hostOf(S)}`;
  };
  const XE = [
    X('show sdwan control connections', showConn, 'Control connections (vBond, vSmarts, vManage)'),
    X('show sdwan control connection-history', showHist, 'Closed or failed control connections, with error codes'),
    X('show sdwan control local-properties', showLocal, 'Local control properties, certificates and WAN interfaces'),
    X('show sdwan control summary', showCSum, 'Number of control connections'),
    X('show sdwan omp peers', showPeers, 'OMP peers'),
    X('show sdwan omp summary', showOmpSum, 'OMP summary'),
    X('show sdwan omp routes', showRoutes, 'OMP routes [vpn N [prefix]]', { rest: 1, tab: 1 }),
    X('show sdwan omp tlocs', (S, a, t) => outTlocs(S, tlocRows(S.L, S.rn), a, t), 'OMP TLOCs [system-ip]', { rest: 1, tab: 1 }),
    X('show sdwan bfd sessions', showBfd, 'BFD sessions', { rest: 1 }),
    X('show sdwan bfd summary', showBfdSum, 'BFD summary'),
    X('show sdwan app-route stats', showApr, 'Loss, latency and jitter per tunnel', { rest: 1 }),
    X('show sdwan app-route sla-class', showSlaC, 'SLA classes'),
    X('show sdwan tunnel statistics', showTun, 'Tunnel counters'),
    X('show sdwan ipsec inbound-connections', showIpsec, 'IPsec security associations'),
    X('show sdwan ipsec outbound-connections', showOutSa, 'IPsec security associations, sending side'),
    X('show sdwan ipsec local-sa', showLocalSa, 'Local keys: SPI and hash per TLOC'),
    X('show sdwan security-info', showSecInfo, 'Rekey, replay window, integrity types'),
    X('show sdwan policy from-vsmart', showFrom, 'Policy received from the vSmarts', { rest: 1 }),
    X('show sdwan policy service-path', showSvc, 'Next hop chosen for a flow (service side)', { rest: 1 }),
    X('show sdwan running-config', cfgText, 'Running configuration', { rest: 1 }),
    X('show sdwan system status', showSys, 'System status, vManaged and template'),
    X('show sdwan certificate installed', showCert, 'Device certificate'),
    X('show sdwan certificate root-ca-cert', showRoot, 'Root certificate chain'),
    X(
      'show sdwan certificate validity',
      S =>
        eq(S).active
          ? 'The certificate issued by C=US, O=Viptela Inc is valid from Nov 02 08:12:40 2026 GMT (Current date is ' +
            new Date().toDateString().slice(4) +
            ') & valid until Oct 30 08:12:40 2036 GMT'
          : 'Certificate not installed',
      'Certificate validity',
    ),
    X('show sdwan version', () => '17.09.04a.0.5921', 'Version'),
    X('show ip route', showIpRoute, 'IP routing table [vrf N] [omp]', { rest: 1 }),
    X('show ipv6 route', showIp6Route, 'IPv6 routing table [vrf N] [omp | summary]', { rest: 1 }),
    X('show bgp vpnv4 unicast', bgpCmd(4), 'BGP in a VRF, IPv4: vrf N [summary]', { rest: 1 }),
    X('show bgp vpnv6 unicast', bgpCmd(6), 'BGP in a VRF, IPv6: vrf N [summary]', { rest: 1 }),
    X('show ip bgp summary', S => showBgpSum(S, ''), 'BGP neighbors of the global table'),
    X('show ip ospf neighbor', showOspf, 'OSPF neighbors'),
    X('show ip nat translations', showNat, 'Active translations'),
    X('show sdwan policy data-policy-filter', showDpf, 'Counters of the data policy'),
    X('show sdwan policy app-route-policy-filter', showApf, 'Counters of the application-aware routing policy'),
    X('show sdwan policy access-list-counters', showAclC, 'Counters of the localized access lists'),
    X('show sdwan policy access-list-associations', showAclA, 'Interfaces that carry an access list'),
    X('show sdwan policy access-list-names', showAclN, 'Names of the localized access lists'),
    X('show sdwan omp services', showOmpSvc, 'Services announced by this router', { rest: 1 }),
    X('show route-map', showRm, 'Route maps [name]', { rest: 1 }),
    X('show ip prefix-list', showPl(4), 'IPv4 prefix lists [name]', { rest: 1 }),
    X('show ipv6 prefix-list', showPl(6), 'IPv6 prefix lists [name]', { rest: 1 }),
    X('clear sdwan policy', (S, a) => (a[0] ? ((S.L.st.polT = Date.now()), '') : INC), 'Reset counters: access-list | data-policy | app-route-policy', { rest: 1 }),
    X('show ipv6 interface brief', brief6, 'IPv6 interface summary'),
    X('show ip interface brief', brief, 'Interface summary'),
    X('show vrf', showVrf, 'VRF (service VPN) list'),
    X('show version', showVer, 'Version and operating mode'),
    X('show running-config', cfgText, 'Running configuration', { rest: 1 }),
    X('show logging', showLog, 'Log buffer'),
    X('show clock', () => stamp() + ' CET', 'Clock'),
    X('ping', doPing, 'Send echo messages [vrf N] address [source interface]', { rest: 1 }),
    X('traceroute', doTrace, 'Trace route to destination', { rest: 1 }),
    X('dir bootflash:', doDir, 'List files'),
    X('dir', doDir, 'List files'),
    X(
      'clear sdwan control connections',
      S => {
        bump(S, `c|${S.rn}|`);
        bump(S, `o|${S.rn}|`);
        return '';
      },
      'Reset control connections',
    ),
    X(
      'clear sdwan omp all',
      S => {
        bump(S, `o|${S.rn}|`);
        return '';
      },
      'Reset OMP sessions',
    ),
    X('request platform software sdwan vedge_cloud activate', doActivate, 'Activate a virtual router: chassis-number UUID token OTP', { rest: 1 }),
    X('request platform software sdwan root-cert-chain install', doRoot, 'Install a root certificate chain', { rest: 1 }),
    X(
      'request platform software sdwan security ipsec-rekey',
      S => {
        eq(S).rk++;
        compute(S.L);
        return '';
      },
      'Generate new data keys now',
    ),
    X(
      'request platform software sdwan port_hop color',
      (S, a) => {
        if (!COLORS.includes(a[0])) return a[0] ? INV : INC;
        eq(S).hop++;
        compute(S.L);
        return '';
      },
      'Change the source port of a TLOC',
      { rest: 1 },
    ),
    X('config-transaction', enter, 'Configuration mode (candidate configuration, then commit)'),
    X(
      'configure terminal',
      () => '(simulateur) Ce routeur est en mode controller : la configuration passe par « config-transaction », puis « commit ».',
      'Not used in controller mode',
    ),
    X('write memory', () => '(simulateur) Inutile ici : « commit » applique et conserve la configuration.', 'Not needed'),
    X('terminal length', () => '', 'Number of lines on screen', { rest: 1 }),
    X(
      'disable',
      S => {
        S.mode = 'exec';
        return '';
      },
      'Turn off privileged commands',
    ),
    X(
      'enable',
      S => {
        S.mode = 'priv';
        return '';
      },
      'Turn on privileged commands',
    ),
    X('exit', () => "(simulateur) Ferme plutôt l'onglet du terminal.", 'Exit'),
  ];
  const XC = [
    X('show control connections', cConn, 'Control connections'),
    X('show control valid-vedges', cValid, 'WAN Edge list sent by vManage'),
    X('show omp peers', cPeers, 'OMP peers'),
    X('show omp routes', (S, a, t) => outRoutes(cRoutes(S), a), 'OMP routes [vpn N [prefix]]', { rest: 1, tab: 1 }),
    X('show omp tlocs', (S, a, t) => outTlocs(S, cTlocs(S), a, t), 'OMP TLOCs', { rest: 1, tab: 1 }),
    X('show omp services', showOmpSvc, 'Services received from the WAN Edges', { rest: 1 }),
    X('show running-config', cfgText, 'Running configuration [policy | apply-policy]', { rest: 1 }),
    X('show support omp peer peer-ip', showSup, 'Policies applied to one peer, with their direction', { rest: 1 }),
    X('test policy match control-policy', testPol, 'Which sequence would match: NAME site-id N [vpn-id N] [ipv4-prefix LIST]', { rest: 1 }),
    X(
      'show system status',
      S =>
        [
          'Personality:             vSmart',
          'Model name:              vsmart',
          'Services:                None',
          'vManaged:                ' + !!eq(S).managed,
          'Configuration template:  ' + (eq(S).managed || 'None'),
        ].join('\n'),
      'System status',
    ),
    X('show version', () => '20.9.4', 'Version'),
    X(
      'clear omp all',
      S => {
        for (const e of peersOf(S)) bump(S, `o|${e.name}|${S.rn}`);
        return '';
      },
      'Reset OMP',
    ),
    X('config', enter, 'Manipulate software configuration information'),
    X('exit', () => "(simulateur) Ferme plutôt l'onglet du terminal.", 'Exit'),
  ];
  // ---------------------------------------------------------------- vSmart : quelle politique pour quel pair, quelle séquence pour quelle route
  function showSup(S, a) {
    const e = peersOf(S).find(x => leaf(x.cfg.system, 'system-ip') === a[0]);
    if (!a[0]) return INC;
    if (!e) return '% No entries found.';
    const P = eq(S).cfg,
      site = siteOf(S, e),
      sl = subs(P['apply-policy'], 'site-list')
        .filter(([n]) => NS.siteIn(P, n, site))
        .map(([n]) => n),
      two = (w, d) => (applied(P, site, w).find(x => d.includes(x.split(' ')[1])) || 'None').split(' ')[0];
    return [
      `peer-ip: ${a[0]} site-id: ${site} type: vedge state: up`,
      `  site-pol: ${sl.join(',') || 'None'} route-pol-in: ${two('control-policy', ['in'])} route-pol-out: ${two('control-policy', ['out'])} data-pol-in: ${two('data-policy', ['from-service', 'all'])} data-pol-out: ${two('data-policy', ['from-tunnel', 'all'])} pfr-pol: ${applied(P, site, 'app-route-policy')[0] || 'None'} mem-pol: ${applied(P, site, 'vpn-membership')[0] || 'None'} cflowd:None`,
      `  Policy received: ${applied(P, site, 'data-policy').length || applied(P, site, 'app-route-policy').length ? 'Complete' : 'None'}`,
    ].join('\n');
  }
  function testPol(S, a) {
    const P = eq(S).cfg,
      n = (P.policy || {})['control-policy ' + a[0]],
      o = {};
    if (!a[0]) return INC;
    if (!n) return `% Policy ${a[0]} not found`;
    for (let i = 1; i < a.length; i += 2) {
      const k = ['site-id', 'vpn-id', 'ipv4-prefix', 'ipv6-prefix'].find(x => x.startsWith(a[i]) && a[i].length > 2);
      if (!k) return INV;
      if (a[i + 1] == null) return INC;
      o[k] = a[i + 1];
    }
    if (!Object.keys(o).length) return INC;
    for (const s of NS.seqs(n)) {
      const m = s.v['match route'];
      if (!m && s.v['match tloc']) continue;
      const w = Object.keys(m || {}).map(k => k.split(' ')),
        ok = w.every(([k, v]) =>
          k === 'site-list'
            ? o['site-id'] != null && NS.siteIn(P, v, +o['site-id'])
            : k === 'site-id'
              ? v === o['site-id']
              : k === 'vpn-list'
                ? o['vpn-id'] != null && NS.vpnIn(P, v, +o['vpn-id'])
                : k === 'prefix-list'
                  ? v === o['ipv4-prefix']
                  : k === 'ipv6-prefix-list'
                    ? v === o['ipv6-prefix']
                    : false,
        );
      if (!ok) continue;
      const y = s.v['action accept'],
        z = Object.keys((y || {}).set || {});
      return [
        `Found: "${Object.entries(o).map(x => x.join(' ')).join(' ')}" matches policy ${a[0]} sequence ${s.n}`,
        `sequence: ${s.n}`,
        ` match route [${w.map(x => x[0].toUpperCase().replace('PREFIX', 'PFX')).join(' ')}]`,
        ...w.map(([k, v]) => `  ${k}: ${v} (0x7f${hash(v).toString(16).padStart(8, '0')}00)`),
        ` action: ${y ? 'accept' : 'reject'}`,
        ...(z.length ? [`  set: [${z.map(x => x.split(' ')[0].toUpperCase()).join(' ')}]`, ...z.map(x => '   ' + x.replace(' ', ': '))] : []),
      ].join('\n');
    }
    return `No sequence matches: default-action ${leaf(n, 'default-action') || 'reject'}`;
  }

  // ---------------------------------------------------------------- cœur de réseau : la vérité est chez le voisin
  function nbTable(S, f) {
    const n = nbOf(S),
      at = Object.fromEntries(n.at.map(a => [a.e, f === 6 ? a.ip6 : a.ip])),
      own = NS.nbNets(S.L, n).filter(x => x.f === f),
      X = (S.L.c.cross[n.id] || []).filter(x => x.f === f);
    const rows = [
      ...own.map(r => ({ r, nh: f === 6 ? '::' : '0.0.0.0', w: 32768, path: 'i', best: true })),
      ...X.map(r => ({ r, nh: '', w: 0, path: r.path.join(' ') + ' ?', from: r.from })),
    ].sort((a, b) => NS.cmpP(a.r, b.r));
    for (const x of rows) if (x.from) {
      const h = S.L.st.edges[x.from],
        i = NS.connected(h, n.at[0].vpn, f)[0];
      void at;
      x.nh = i ? NS.astr({ f, n: i.ip }) : '';
      x.best = NS.nbExit(S.L, n.id, NS.astr({ f, n: x.r.p })).includes(x.from);
    }
    const seen = {};
    for (const x of rows) if (x.best && x.from) {
      const k = NS.pkey(x.r);
      x.mp = !!seen[k];
      seen[k] = 1;
    }
    return rows;
  }
  const nbBgp = f => (S, a) => {
    const rows = nbTable(S, f),
      d = a[0] && NS.addr(a[0].split('/')[0]);
    if (a[0] && !d) return INV;
    if (d) {
      const l = rows.filter(x => NS.covers(x.r, d)),
        m = Math.max(...l.map(x => x.r.len)),
        k = l.filter(x => x.r.len === m);
      if (!k.length) return '% Network not in table';
      return `BGP routing table entry for ${NS.pstr(k[0].r)}, version 21\nPaths: (${k.length} available, best #${k.findIndex(x => x.best && !x.mp) + 1}, table default)\n  Not advertised to any peer\n${k
        .map(x => `  Refresh Epoch 1\n  ${x.r.path && x.r.path.length ? x.r.path.join(' ') : 'Local'}\n    ${x.nh} from ${x.nh}${x.from ? ` (${leaf(S.L.st.edges[x.from].cfg.system, 'system-ip')})` : ''}\n      Origin ${x.from ? 'incomplete' : 'IGP'}, metric ${x.r.metric || 0}, localpref 100, valid, ${x.from ? 'external' : 'sourced, local'}${x.mp ? ', multipath' : x.best ? ', best' : ''}`)
        .join('\n')}`;
    }
    return [
      'BGP table version is 21, local router ID is 10.1.10.1',
      'Status codes: s suppressed, d damped, h history, * valid, > best, i - internal, m multipath',
      '',
      '     Network          Next Hop            Metric LocPrf Weight Path',
      ...rows.map(x => {
        const p = NS.pstr(x.r);
        return ` *${x.mp ? 'm' : x.best ? '>' : ' '}   ${p.length > 16 ? p + '\n' + ' '.repeat(22) : pad(p, 17)}${pad(x.nh, 20)}${lpad(x.r.metric || 0, 6)} ${lpad(x.w, 13)} ${x.path}`;
      }),
    ].join('\n');
  };
  const XN = [
    X('show ip bgp', nbBgp(4), 'BGP table, IPv4 [address]', { rest: 1 }),
    X('show bgp ipv6 unicast', nbBgp(6), 'BGP table, IPv6 [address]', { rest: 1 }),
    X('show clock', () => stamp() + ' CET', 'Clock'),
    X('enable', () => '', 'Turn on privileged commands'),
    X('terminal length', () => '', 'Number of lines on screen', { rest: 1 }),
    X('exit', () => "(simulateur) Ferme plutôt l'onglet du terminal.", 'Exit'),
  ];
  const xlist = S => (nbOf(S) ? XN : isCtl(S.rn) ? XC : XE);

  // ---------------------------------------------------------------- mode configuration : transaction, diff, commit
  // Commandes réelles de l'équipement que ce cours ne simule pas : on le dit, plutôt que d'annoncer une erreur de syntaxe
  const NOSIM = "(simulateur) Commande réelle de l'équipement, mais non simulée dans ce cours.";
  const REAL =
    /^(debug|undebug|monitor|copy|reload|show (platform|interfaces|tech|cef|crypto|arp|ip (cef|protocols|ospf)|cdp|lldp|inventory|processes|sdwan (app-fwd|zbfw|nat-fwd|software|confd-logs|policy (tunnel-path|access-list-policers|rewrite-associations|qos))|track|ntp)|show (omp summary|ipsec|policy|configuration)|vshell|request)\b/i;
  const REALC =
    /^(no )?(router (eigrp|ospfv3|isis|lisp)|class-map|qos-map|qos-scheduler|rewrite-rule|mirror|cflowd-template|app-probe-class|tloc-action|omp-tag|community|affinity|next-hop|loss-protect|tcp-optimization|redirect-dns|policy-map|ip access-list|line|username|aaa|crypto|snmp-server|logging|ip nat inside source static|track|ip sla|match (as-path|community|tag)|set (tag|weight|origin|omp-tag|next-hop|tloc-action))\b/i;
  const CX = [
    ['commit', 'Commit current set of changes'],
    ['abort', 'Abort configuration session'],
    ['end', 'Terminate configuration session'],
    ['exit', 'Exit from current mode'],
    ['top', 'Exit to top level'],
    ['show configuration', 'Uncommitted changes'],
    ['no', 'Negate a command'],
    ['do', 'Run an operational-mode command'],
    ['validate', 'Validate current configuration'],
  ];
  function diff(gr, a, b, mode, d = 0) {
    const o = [],
      L = k => {
        const c = (gr[mode] || []).filter(x => NS.starts(k, x.w.join(' '))).sort((p, q) => q.w.length - p.w.length)[0];
        return c && c.sub;
      };
    const G_ = k => (gr[mode] || []).filter(x => NS.starts(k, x.w.join(' '))).sort((p, q) => q.w.length - p.w.length)[0],
      swap = k => {
        const c = G_(k);
        return c && !c.multi && !c.key && Object.keys(b).some(z => !(z in a) && G_(z) === c);
      };
    for (const k of Object.keys(a)) if (!(k in b) && !swap(k)) o.push(' '.repeat(d) + (k.startsWith('no ') ? k.slice(3) : 'no ' + k));
    for (const k of Object.keys(b)) {
      if (!(k in a)) {
        o.push(' '.repeat(d) + k);
        if (b[k]) o.push(...text(gr, b[k], L(k), d + 1).filter(x => x.trim() !== 'no shutdown'), ' '.repeat(d) + (d ? 'exit' : '!'));
      } else if (b[k] && a[k]) {
        const x = diff(gr, a[k], b[k], L(k), d + 1);
        if (x.length) o.push(' '.repeat(d) + k, ...x, ' '.repeat(d) + (d ? 'exit' : '!'));
      }
    }
    return o;
  }
  const dirty = S => diff(gram(S), eq(S).cfg, S.cand, 'conf');
  const leave = S => {
    S.cand = null;
    S.st = [];
    S.mode = 'priv';
  };
  // Référence à un objet qui n'existe pas : le chemin fautif, sinon undefined
  function badRef(c) {
    const P = c.policy || {},
      out = [],
      LISTS = /^(?:source-|destination-)?((?:site|vpn|prefix|ipv6-prefix|data-prefix|data-ipv6-prefix|color|tloc|app)-list)$/,
      need = (ok, path_) => ok || out.push(path_.join(' ')),
      inLists = (k, n) => NS.has(P.lists, `${k} ${n}`);
    const walk = (n, p) => {
      for (const k of Object.keys(n || {})) {
        const w = k.split(' '),
          here = [...p, k];
        w.forEach((x, i) => {
          const m = LISTS.exec(x);
          if (m && w[i + 1] && (i === 0 || /^(export-to|service)$/.test(w[0]))) need(inLists(m[1], w[i + 1]), here);
        });
        const i = w.indexOf('sla-class');
        if (i >= 0) need(NS.has(P, 'sla-class ' + w[i + 1]), here);
        if (w[0] === 'policer') need(NS.has(P, k), here);
        if (p[0] === 'apply-policy' && /-policy$|^vpn-membership$/.test(w[0])) need(NS.has(P, `${w[0]} ${w[1]}`), here);
        if (n[k]) walk(n[k], here);
      }
    };
    for (const k of Object.keys(P)) if (k !== 'lists' && P[k] && !/^(policer|sla-class) /.test(k)) walk(P[k], ['policy', k]);
    if (c['apply-policy']) walk(c['apply-policy'], ['apply-policy']);
    // WAN Edge : ACL posées, route-maps et prefix-lists citées
    for (const [i, n] of subs(c.sdwan, 'interface'))
      for (const k of ['access-list', 'ipv6 access-list']) for (const x of leaves(n, k)) need(NS.has(P, `${k} ${x.split(' ')[0]}`), ['sdwan interface', i, k, x]);
    const hasRm = n => Object.keys(c).some(k => k.startsWith(`route-map ${n} `)),
      hasPl = (v, n) => Object.keys(c).some(k => k.startsWith(`${v} prefix-list ${n} `));
    const rm = (n, p) => {
      for (const k of Object.keys(n || {})) {
        const m = /(?:^| )route-map (\S+)/.exec(k);
        if (m && !/^route-map/.test(k)) need(hasRm(m[1]), [...p, k]);
        if (n[k]) rm(n[k], [...p, k]);
      }
    };
    for (const k of Object.keys(c)) {
      if (/^router /.test(k)) rm(c[k], [k]);
      if (/^route-map /.test(k))
        for (const x of Object.keys(c[k] || {})) {
          const m = /^match (ip|ipv6) address prefix-list (\S+)/.exec(x);
          if (m) need(hasPl(m[1], m[2]), [k, x]);
        }
    }
    return out[0];
  }
  function commit(S, a) {
    const e = eq(S),
      d = dirty(S),
      quit = /^and-/.test(a[0] || ''),
      chk = 'check'.startsWith(a[0] || '-');
    if (a[0] && !quit && !chk) return INV;
    if (!d.length) {
      if (quit) leave(S);
      return '% No modifications to commit.';
    }
    const b = badRef(S.cand);
    if (b) return `Aborted: illegal reference '${b}'`;
    const ov = isCtl(S.rn) && NS.overlapOf(S.cand);
    if (ov) return `Aborted: 'apply-policy': Overlapping apply-policy site-list ${ov[0]} site id ${ov[2]} with site-list ${ov[1]}`;
    if (chk) return 'Validation complete';
    if (e.managed) return `Aborted: 'system is-vmanaged': This device is being managed by the vManage. Configuration through the CLI is not allowed.`;
    e.cfg = clone(S.cand);
    if (!isCtl(S.rn)) {
      const k = S.L.st.mgr.list.find(x => x.chassis === e.chassis);
      if (k) k.host = leaf(e.cfg, 'hostname') || '';
    }
    record(S.L, 'commit', { r: S.rn });
    S.L.st.polT = Date.now();
    compute(S.L);
    const p = S.st.map(x => x.line);
    S.st = [{ mode: 'conf', node: S.cand }];
    for (const l of p.slice(1)) {
      const c = S.st[S.st.length - 1];
      if (!c.node[l]) break;
      S.st.push({ mode: subMode(S, c.mode, l), node: c.node[l], line: l });
    }
    if (quit) leave(S);
    return 'Commit complete.';
  }
  const subMode = (S, m, l) => (gram(S)[m] || []).filter(x => x.sub && NS.starts(l, x.w.join(' '))).sort((p, q) => q.w.length - p.w.length)[0].sub;
  const mark = (S, line, pos, msg) => {
    const t = lex(line);
    let i = 0,
      from = 0;
    for (let k = 0; k < t.length; k++) {
      const j = line.indexOf(t[k], from);
      if (k === pos) {
        i = j;
        break;
      }
      from = j + t[k].length;
      i = from + 1;
    }
    return '-'.repeat(Math.max(1, prompt(S).length + i)) + '^\n' + msg;
  };
  function confExec(S, line) {
    let t = lex(line);
    const w = t[0].toLowerCase(),
      is = (x, n = 2) => w.length >= n && x.startsWith(w);
    if (w === '!') return '';
    if (is('commit', 3)) {
      const r = commit(S, t.slice(1));
      return r === INV ? mark(S, line, 1, 'syntax error: unknown argument') : r;
    }
    if (is('abort', 2)) {
      leave(S);
      return '';
    }
    if (w === 'top') {
      S.st.length = 1;
      return '';
    }
    if (is('validate', 3)) return dirty(S).length ? 'Validation complete' : 'Validation complete';
    if (is('show', 2)) {
      const a = (t[1] || '').toLowerCase();
      if (a && 'configuration'.startsWith(a)) {
        const d = dirty(S);
        return d.length ? d.join('\n') : '% No configuration changes found.';
      }
      if (a && 'full-configuration'.startsWith(a)) return text(gram(S), S.st[S.st.length - 1].node, S.st[S.st.length - 1].mode).join('\n');
      return mark(S, line, 1, 'syntax error: unknown argument');
    }
    if (w === 'do' && t[1]) {
      const c = S.cand,
        st = S.st;
      S.cand = null;
      const m = S.mode;
      S.mode = 'priv';
      const r = run(S, line.trim().slice(2).trim());
      S.cand = c;
      S.st = st;
      S.mode = m;
      return r;
    }
    if (w === 'end' || (w === 'exit' && S.st.length === 1)) {
      if (!dirty(S).length) {
        leave(S);
        return '';
      }
      S.ask = {
        q: w === 'end' ? 'Uncommitted changes found, commit them? [yes/no/CANCEL] ' : 'Uncommitted changes found, commit them before exiting(yes/no/cancel)? [cancel] ',
        f: v => {
          if (/^y/i.test(v)) {
            const r = commit(S, ['and-quit']);
            if (/^Aborted/.test(r)) return r;
            return r;
          }
          if (/^n/i.test(v)) {
            leave(S);
            return '';
          }
          return '';
        },
      };
      return '';
    }
    if (w === 'exit' || w === 'exit-address-family') {
      S.st.pop();
      return '';
    }
    if (REALC.test(line.trim())) return NOSIM;
    let neg = false;
    if (w === 'no') {
      neg = true;
      t = t.slice(1);
      if (!t.length) return mark(S, line, 1, 'syntax error: incomplete path');
    }
    for (let k = S.st.length - 1; k >= 0; k--) {
      const c = S.st[k],
        r = put(gram(S), c.mode, c.node, t, neg);
      if (r.err) {
        if (r.err === 'inv' && r.pos === 0 && k > 0) continue;
        if (r.err === 'inv' && k > 0 && !findCmd(gram(S).conf, t).err) continue;
        const n = neg ? 1 : 0;
        return r.err === 'amb'
          ? mark(S, line, n, `syntax error: "${t[0]}" is an ambiguous command`)
          : r.err === 'inc'
            ? mark(S, line + ' ', 99, 'syntax error: incomplete path')
            : r.err === 'val'
              ? mark(S, line, r.pos + n, `syntax error: "${r.val}" is not a valid value.`)
              : mark(S, line, r.pos + n, r.pos ? 'syntax error: unknown argument' : 'syntax error: unknown command');
      }
      S.st.length = k + 1;
      if (r.mode) {
        for (const u of r.up || []) S.st.push(u);
        S.st.push({ mode: r.mode, node: r.node, line: r.line });
      }
      return '';
    }
    return mark(S, line, 0, 'syntax error: unknown command');
  }

  // ---------------------------------------------------------------- mode exécution
  function pipes(tx, ps) {
    let l = tx.split('\n');
    for (const p of ps) {
      const t = lex(p),
        k = (t[0] || '').toLowerCase(),
        q = t.slice(1).join(' ').replace(/^"|"$/g, '');
      if (!k || 'tab' === k || 'nomore' === k) continue;
      let re;
      try {
        re = new RegExp(q);
      } catch (e) {
        re = new RegExp(q.replace(/[+?^${}()|[\]\\*]/g, '\\$&'));
      }
      if ('include'.startsWith(k)) l = l.filter(x => re.test(x));
      else if ('exclude'.startsWith(k)) l = l.filter(x => !re.test(x));
      else if ('begin'.startsWith(k)) {
        const i = l.findIndex(x => re.test(x));
        l = i < 0 ? [] : l.slice(i);
      } else if ('section'.startsWith(k)) {
        const o = [];
        let on = false,
          d = 0;
        for (const x of l) {
          const n = /^ */.exec(x)[0].length;
          if (on && n <= d) on = false;
          if (!on && re.test(x)) {
            on = true;
            d = n;
          }
          if (on) o.push(x);
        }
        l = o;
      } else if ('count'.startsWith(k)) l = [isFinite(l.length) ? `Number of lines which match regexp = ${l.filter(x => re.test(x)).length}` : ''];
      else return "% Invalid input detected at '^' marker.";
    }
    return l.join('\n');
  }
  function run(S, line) {
    const [c0, ...pp] = line.split(/\s+\|\s*/),
      t = lex(c0),
      L = xlist(S),
      f = findCmd(L, t),
      car = p => {
        const j = (() => {
          let i = 0,
            from = 0;
          const q = lex(c0);
          for (let k = 0; k < q.length; k++) {
            const z = c0.indexOf(q[k], from);
            if (k === p) return z;
            from = z + q[k].length;
            i = from + 1;
          }
          return i;
        })();
        return isCtl(S.rn)
          ? mark(S, c0, p, p ? 'syntax error: unknown argument' : 'syntax error: unknown command')
          : ' '.repeat(prompt(S).length + j) + "^\n% Invalid input detected at '^' marker.";
      };
    if (f.err === 'amb') return `% Ambiguous command:  "${c0.trim()}"`;
    if (f.err === 'inc') return '% Incomplete command.';
    if (f.err) return REAL.test(c0.trim()) ? NOSIM : car(f.pos);
    const c = f.c,
      a = t.slice(c.w.length);
    if (a.length && !c.rest) return car(c.w.length);
    if (S.mode === 'exec' && !nbOf(S) && !['enable', 'ping', 'show', 'traceroute', 'exit', 'terminal'].includes(c.w[0])) return car(0);
    const tab = pp.some(p => p.trim() === 'tab'),
      o = c.f(S, a, tab);
    if (o === INV) return car(t.length - 1);
    if (o === INC) return '% Incomplete command.';
    record(S.L, 'cmd', { r: S.rn, c: [...c.w, ...a].join(' ') });
    return pp.length ? pipes(o || '', pp) : o || '';
  }
  function exec(S, line) {
    if (S.ask) {
      const f = S.ask.f;
      S.ask = null;
      return { out: f(line.trim()) || '' };
    }
    if (!line.trim() || /^\s*!/.test(line)) return { out: '' };
    const out = S.cand ? confExec(S, line.replace(/\s+$/, '')) : run(S, line.replace(/\s+$/, ''));
    return { out: out || '' };
  }

  // ---------------------------------------------------------------- aide « ? » et complétion
  const PH = {
    IP: 'A.B.C.D',
    MASK: 'A.B.C.D',
    W: 'WORD',
    S: 'LINE',
    PX: 'PREFIX/LEN',
    I6: 'X:X::X/LEN',
    AD: 'ADDRESS',
    IF: 'GigabitEthernet | Tunnel | Loopback',
    NH: 'A.B.C.D',
    P: 'A.B.C.D/LEN',
    R: '<1-4294967295>',
    A: 'APPLICATION',
  };
  function words(S, line) {
    const end = /\s$/.test(line) || !line,
      t = lex(line),
      prev = end ? t : t.slice(0, -1),
      part = end ? '' : t[t.length - 1].toLowerCase(),
      o = new Map();
    let L = S.cand ? gram(S)[S.st[S.st.length - 1].mode] || [] : xlist(S),
      p = prev;
    if (S.cand) {
      if (p[0] === 'no') p = p.slice(1);
      else if (p[0] === 'do') {
        p = p.slice(1);
        L = xlist(S);
      } else
        for (const [w, h] of CX) {
          const q = w.split(' ');
          if (!p.length && q[0].startsWith(part)) o.set(q[0], h);
          else if (p.length === 1 && q[1] && q[0].startsWith(p[0]) && q[1].startsWith(part)) o.set(q[1], h);
        }
      if (!p.length && S.st.length > 1 && !part) o.set('exit', 'Exit from current mode');
    }
    for (const c of L) {
      const n = Math.min(p.length, c.w.length);
      let k = 0;
      while (k < n && c.w[k].startsWith(p[k].toLowerCase())) k++;
      if (k < n) continue;
      if (p.length < c.w.length) {
        const w = c.w[p.length];
        if (w.startsWith(part)) o.set(w, p.length === c.w.length - 1 ? c.h || '' : o.get(w) || '');
      } else {
        const s = (c.a || [])[p.length - c.w.length];
        if (s) {
          const z = s.replace(/\?$/, '');
          if (z[0] === 'E')
            z.slice(2)
              .split('|')
              .forEach(v => v.startsWith(part) && o.set(v, ''));
          else if (z === 'C' || z === 'CL') COLORS.forEach(v => v.startsWith(part) && o.set(v, 'TLOC color'));
          else if (z[0] === 'K' || z[0] === 'Q') {
            const w = z.split(':')[1];
            if (w.startsWith(part)) o.set(w, '');
          } else if (z[0] === 'N') o.set(`<${z.slice(2) || '0-4294967295'}>`, '');
          else if (!part) o.set(PH[z] || z, '');
          if (s.endsWith('?') || 'K' === s[0]) o.set('<cr>', '');
        } else if (!part) o.set('<cr>', '');
      }
    }
    return o;
  }
  function help(S, line) {
    if (S.ask) return '';
    const o = words(S, line);
    if (!o.size) return '% Unrecognized command';
    const k = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)),
      w = Math.max(...k.map(x => x.length)) + 2;
    return k.map(x => '  ' + pad(x, w) + (o.get(x) || '')).join('\n');
  }
  function complete(S, line) {
    if (S.ask || /\s$/.test(line) || !line.trim()) return null;
    const k = [...words(S, line).keys()].filter(x => /^[a-z]/.test(x)),
      t = lex(line),
      last = t[t.length - 1];
    if (k.length === 1) return line.slice(0, line.length - last.length) + k[0] + ' ';
    if (k.length > 1) {
      let p = k[0];
      for (const x of k) while (!x.startsWith(p)) p = p.slice(0, -1);
      return p.length > last.length ? line.slice(0, line.length - last.length) + p : null;
    }
    return null;
  }

  // ---------------------------------------------------------------- coloration, onglets
  function classify(t) {
    if (/state changed to Up|new-state:up|^Commit complete|^Successfully|^!{5}$|^Success rate is 100/.test(t)) return 'okk';
    if (/state changed to Init|^Aborted:|^syntax error|^-+\^$|^\s*\^$|^% |^\.{5}$|^Success rate is 0|^Failed|^Error|Blackhole/.test(t)) return 'err';
    if (/^\(simulateur\)|^admin connected|^Entering conf/.test(t)) return 'sys';
    if (/^(PEER|SYSTEM IP|VPN |ADDRESS|INDEX|INTERFACE) /.test(t)) return 'pb';
    if (/^vbond +dtls .*(connect|challenge|challenge_resp)\s/.test(t) || / Inv,U /.test(t) || /^\d+\.\d+\.\d+\.\d+ +\d+ +down /.test(t)) return 'chg';
    return null;
  }
  function tabInfo(L, rn) {
    if (!L.c) return { ok: false, label: '' };
    if (nbOf({ L, rn })) return { ok: true, label: 'cœur de réseau, lecture seule' };
    if (isCtl(rn)) {
      const n = NS.edgesOf(L).filter(e => L.c.omp[e.name].includes(rn)).length;
      return { ok: n > 0, label: `vSmart · ${n} pairs OMP` };
    }
    const c = api.ctl(L, rn),
      b = L.c.bfd[rn],
      u = b.filter(x => x.up).length;
    return { ok: c > 0 && b.length > 0 && u === b.length, label: c ? `${c} contrôle · BFD ${u}/${b.length}` : "hors de l'overlay" };
  }

  // ---------------------------------------------------------------- topologie : contrôleurs, transports, sites, câbles de TLOC extension
  const legend =
    '<span class="full">transport et contrôle actifs</span><span class="stuck">contrôle en échec</span><span class="idle">lien coupé ou en réserve</span><span class="sp-lg">BFD : tunnels montés / attendus</span>';
  const BANDS = { inet: ['INTERNET', 100], mpls: ['MPLS', 134] };
  function drawTopo(svg, lab, L, sel, RT, esc) {
    const ns = Object.keys(L.st.edges),
      W = 760,
      s = [],
      dx = W / ns.length,
      X = n => dx * (ns.indexOf(n) + 0.5);
    Object.entries(CTRL).forEach(([id, c], i) => {
      const x = 95 + i * 190,
        term = isCtl(id) && L.R[id];
      s.push(
        `<line x1="${x}" y1="46" x2="${x}" y2="88" class="sp-t-wire"/><g class="sp-t-ctl ${term ? 'tnode' : ''} ${sel === id ? 'sel' : ''}" ${term ? `data-r="${id}" tabindex="0" role="button" aria-label="Terminal de ${id}"` : ''}><rect x="${x - 66}" y="8" width="132" height="38" rx="9"/><text x="${x}" y="32" class="tnm">${id}</text></g>`,
      );
    });
    for (const [n, [label, y]] of Object.entries(BANDS))
      s.push(`<rect x="16" y="${y - 12}" width="${W - 32}" height="24" rx="12" class="sp-t-band ${n}"/><text x="30" y="${y + 5}" class="sp-t-bl">${label}</text>`);
    for (const n of ns) {
      const x = X(n),
        e = L.st.edges[n],
        c = L.c.ctl[n],
        site = NS.siteOf(e),
        b = L.c.bfd[n],
        up = b.filter(q => q.up).length,
        phys = Object.keys(e.links).filter(k => e.links[k].net && !e.links[k].lan),
        peers = Object.keys(e.links).filter(k => e.links[k].peer);
      phys.forEach((ifn, k) => {
        const l = e.links[ifn],
          t = c.T.find(q => q.ifn === ifn),
          y = BANDS[l.net][1] + 12,
          off = k - (phys.length - 1) / 2,
          x1 = x + off * 40,
          ok = t && L.c.tl[n].includes(t);
        s.push(
          `<line x1="${x1}" y1="${y}" x2="${x1}" y2="192" class="lk ${ok ? 'full' : t && t.up && !t.dormant ? 'stuck' : 'down'}"/><text x="${x1 + (off < 0 || phys.length === 1 ? -5 : 5)}" y="${170 + (k % 2) * 11}" class="tsn" style="text-anchor:${off < 0 || phys.length === 1 ? 'end' : 'start'}">${esc(t ? t.color.replace('biz-internet', 'biz-int.').replace('public-internet', 'pub-int.') : ifn.replace('GigabitEthernet', 'Gi'))}</text>`,
        );
      });
      peers.forEach(ifn => {
        const o = e.links[ifn].peer,
          t = c.T.find(q => q.ifn === ifn);
        if (!L.st.edges[o.e] || (X(o.e) < x && !t)) return;
        const low = t && t.color === 'mpls',
          y = low ? 221 : 207,
          ok = t && L.c.tl[n].includes(t);
        if (t || X(o.e) > x)
          s.push(
            `<line x1="${x}" y1="${y}" x2="${X(o.e)}" y2="${y}" class="lk ${ok ? 'full' : t ? 'stuck' : 'down'} sp-t-ext"/>${t ? `<text x="${(x + X(o.e)) / 2}" y="${low ? y + 11 : y - 4}" class="tsn" style="text-anchor:middle">${esc(t.color)}</text>` : ''}`,
          );
      });
      const term = !!L.R[n],
        nb = [...new Set([...L.st.nbrs.filter(q => NS.nbAt(q, n).length).map(q => q.name), ...L.st.svcs.filter(q => q.at.includes(n)).map(q => q.name)])].join(', ');
      s.push(
        `<g class="${term ? 'tnode' : ''} ${sel === n ? 'sel' : ''}" ${term ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}"` : ''}>${RT(x, 213, 20, up && up === b.length ? 'dr' : '')}<text x="${x}" y="249" class="tnm">${esc(n)}</text><text x="${x}" y="263" class="trid">${esc(leaf(e.cfg.system, 'system-ip') || 'pas de system-ip')}${site ? ' · ' + site : ''}</text><text x="${x}" y="278" class="sp-t-bfd ${!b.length ? '' : up === b.length ? 'ok' : up ? 'mid' : 'ko'}">${b.length ? `BFD ${up}/${b.length}` : 'aucun tunnel'}</text>${nb ? `<text x="${x}" y="293" class="trid">LAN : ${esc(nb)}</text>` : ''}</g>`,
      );
    }
    svg.innerHTML = s.join('');
  }

  Object.assign(NS, { session, exec, prompt, help, complete, classify, drawTopo, legend, edgeRoutes, tlocRows, policyText, cfgText, run, badRef });
  // Exécute une commande d'affichage pour la console vManage (Real Time)
  NS.show = (L, rn, cmd) => {
    const n = L.st.ev.length,
      S = session(L, rn);
    S.mode = 'priv';
    const o = run(S, cmd);
    L.st.ev.length = n;
    return o;
  };
  G.ENGINE = {
    createLab: NS.createLab,
    snapshot: NS.snapshot,
    restore: NS.restore,
    session,
    exec,
    help,
    complete,
    prompt,
    classify,
    api,
    tabInfo,
    legend,
    drawTopo,
    consoles: L =>
      NS.mount
        ? [
            {
              id: 'mgr',
              label: 'Cisco vManage',
              url: 'https://vmanage01.aurora.local:8443/#/app/monitor/overview',
              mount: (el, ctx) => NS.mount(el, { ...ctx, L: ctx.L || L }),
            },
          ]
        : [],
  };
})(typeof window !== 'undefined' ? window : globalThis);
