/* Uptime — cours CCIE Multicast : arbres PIM sparse mode, communs à IPv4 et IPv6.
   Chaque fonction reçoit la famille F (NS.F4 ou NS.F6) : comment trouver le RP, le voisin RPF, les frontières, le texte d'une adresse.
   (*,G) vers le RP, (S,G) vers la source, enregistrement, partage des sources entre RP (MSDP ou anycast-RP PIM), bascule SPT, livraison, table de routage. */
(function (G) {
'use strict';
const NS = G.XMC;

// ---------------------------------------------------------------- toutes les sources, tous les groupes d'une famille
function trees(L, F) {
  const C = F.C(L), RS = NS.routers(L); C.src = [];
  for (const h of NS.hostsOf(L)) for (const s of h.send) if (F.mine(s.g) && F.hostIp(h) != null && s.ttl !== 1) C.src.push({ s: F.hostIp(h), g: F.p(s.g), kbps: s.kbps || 4000, size: s.size || 1356, seg: F.hostSeg(h), id: h.name });
  for (const p of L.st.pings) {
    if (typeof p.g !== typeof F.no) continue; const h = NS.hostsOf(L).find(x => F.hostIp(x) === p.ip); let o = null; if (!h) for (const r of RS) for (const i of Object.values(r.ifs)) if (F.id === 4 ? NS.act(L, r, i) && i.ip === p.ip : NS.has6(L, r, i, p.ip)) o = { r, i };
    if ((o || h) && !C.src.some(x => x.s === p.ip && x.g === p.g)) C.src.push({ s: p.ip, g: p.g, kbps: p.kbps || 1, size: p.kbps ? 1498 : 100, seg: o ? F.key(o.i) : F.hostSeg(h), id: h ? h.name : null, at: o ? o.r.name : null });
  }
  const gs = new Set(C.src.map(x => x.g)); for (const m of Object.values(C.memb)) for (const l of Object.values(m)) for (const e of l) gs.add(e.g);
  for (const g of gs) star(L, F, g);
  for (const x of C.src) srcTree(L, F, x);
  for (const r of RS) for (const l of Object.values(C.memb[r.name])) for (const e of l) if (e.s != null && !C.sg[e.s + '|' + e.g]) srcTree(L, F, { s: e.s, g: e.g, ghost: true, seg: null });
}
// Routeur voisin désigné par un RPF : { r, i }
function upOf(L, F, r, f) { const n = (F.C(L).nbr[r.name][f.ifn] || []).find(x => x.ip === f.nbr); return n ? { r: L.R[n.r], i: L.R[n.r].ifs[n.ifn] } : null; }

// ---------------------------------------------------------------- arbre partagé (*,G)
function star(L, F, g) {
  const C = F.C(L), T = C.star[g] = {}, q = [];
  const node = (r, m) => T[r.name] ||= { r, rp: m.rp, isRp: !!(m.rp && F.owns(L, r, m.rp)), rpf: null, oil: {}, loc: false, up: null, map: m.m };
  const enter = n => { if (n.done) return; n.done = true; if (!n.isRp && n.rp) { n.rpf = F.rpf(L, n.r, n.rp, g); q.push(n); } };
  for (const r of NS.routers(L)) {
    if (!F.on(r)) continue; const m = F.mode(L, r, g); if (m.k !== 'S' && m.k !== '0') continue;
    for (const [ifn, l] of Object.entries(C.memb[r.name])) for (const e of l) if (e.g === g && e.s == null && C.dr[F.key(r.ifs[ifn])].r === r) { const n = node(r, m); n.oil[ifn] = e.kind; n.loc = true; if (e.kind === 'local') n.self = true; enter(n); }
  }
  while (q.length) {
    const n = q.shift(); if (!n.rpf || !n.rpf.ok || n.rpf.direct) continue;
    const o = upOf(L, F, n.r, n.rpf); if (!o || !F.on(o.r) || !F.out(o.r, o.i, g)) continue; const m = F.mode(L, o.r, g);
    if (m.k !== 'S' || m.rp !== n.rp) { if (m.k === 'S') F.badJoin(L, o.r, g, n.r.ifs[n.rpf.ifn], n.rp); continue; }
    const u = node(o.r, m); u.oil[o.i.name] ||= 'pim'; n.up = { rn: o.r.name, ifn: o.i.name }; enter(u);
  }
}
const starRoot = (T, rn) => { for (let t = 0, c = rn; t < 16 && T[c]; t++) { if (T[c].isRp) return c; if (!T[c].up) return null; c = T[c].up.rn; } return null; };

// ---------------------------------------------------------------- arbre source (S,G) : enregistrement, partage entre RP, jonctions, bascule
function srcTree(L, F, x) {
  const C = F.C(L), { s, g } = x, T = C.star[g] || {}, N = {}, X = C.sg[s + '|' + g] = { ...x, N, fhr: null, reg: null, has: {}, stuck: false };
  const node = r => N[r.name] ||= { r, oil: {}, rpf: null, T: false, join: false, f: {} };
  // Remonte vers la source en posant l'état (S,G) à chaque saut ; vrai si l'arbre atteint le réseau de la source
  const join = (r, from, seen = []) => {
    if (seen.includes(r.name) || !F.on(r)) return false; if (from && !F.out(r, r.ifs[from], g)) return false; const n = node(r); if (from) n.oil[from] = 'pim'; n.join = true;
    if (n.res != null) return n.res; n.rpf = F.rpf(L, r, s, g);
    if (n.rpf.self || n.rpf.direct) return n.res = n.T = !x.ghost && (n.rpf.self || n.rpf.ok);
    if (!n.rpf.ok) return n.res = false;
    const o = upOf(L, F, r, n.rpf); return n.res = n.T = !!o && join(o.r, o.i.name, seen.concat(r.name));
  };
  const seg = x.seg && C.segs[x.seg]; let D = null;
  if (x.at) D = L.R[x.at]; else if (seg) { const d = C.dr[x.seg]; if (d && F.on(d.r) && F.inn(d.r, d.i, g, s)) D = d.r; }
  if (D && F.on(D)) {
    X.fhr = D.name; const n = node(D); n.rpf = F.rpf(L, D, s, g); n.T = true; n.res = true; n.f.F = true; const m = F.mode(L, D, g); X.mode = m.k;
    if (m.k === 'S') {
      const Rp = F.toRp(L, D.name, m.rp, g), i = Rp && F.owns(L, Rp, m.rp), m2 = Rp && F.on(Rp) ? F.mode(L, Rp, g) : null;
      if (Rp && i && F.rpIf(i) && m2 && m2.k === 'S' && m2.rp === m.rp) { X.reg = Rp.name; X.has[Rp.name] = 'reg'; } else X.stuck = true;
    } else n.f.F = false;
  }
  if (X.reg) for (const a of F.spread(L, X.reg, s, g)) X.has[a.at] = X.has[a.at] || a.how;
  // Les RP qui ont des membres rejoignent la source
  for (const [rn, how] of Object.entries(X.has)) {
    const r = L.R[rn], t = T[rn], want = t && Object.keys(t.oil).length; if (how === 'msdp' && !want) { delete X.has[rn]; continue; }
    const n = node(r); if (how === 'msdp') n.f.M = true; if (F.id === 4 && (how === 'msdp' || F.peers(r))) n.f.A = how !== 'msdp';
    if (want) { join(r); if (how === 'reg' && !n.T) X.stuck = true; } else if (!n.rpf) n.rpf = F.rpf(L, r, s, g); if (how !== 'reg' && want && !n.T) delete X.has[rn];
  }
  // Membres qui ont choisi leur source (SSM, IGMPv3 ou MLDv2)
  for (const r of NS.routers(L)) if (F.on(r)) for (const [ifn, l] of Object.entries(C.memb[r.name])) for (const e of l) if (e.g === g && e.s === s && C.dr[F.key(r.ifs[ifn])].r === r) { join(r); const n = node(r); n.oil[ifn] = e.kind; n.f.I = true; n.loc = true; }
  if (!x.ghost) {
    // Derniers routeurs : trafic reçu par l'arbre partagé, puis bascule vers l'arbre source
    const shared = rn => { const root = starRoot(T, rn); return !!root && !!X.has[root]; };
    for (const t of Object.values(T)) {
      if (!t.loc) continue; t.rx ||= {}; if (t.r.name === X.fhr || !shared(t.r.name)) continue; t.rx[s] = true; if (F.spt(t.r) === 'infinity') continue;
      const had = N[t.r.name] && N[t.r.name].join; join(t.r); if (!had && !t.isRp) N[t.r.name].f.J = true;
    }
    // Élagage de la source sur l'arbre partagé quand les deux arbres n'arrivent pas par le même voisin
    const cut = {};
    for (const t of Object.values(T)) {
      const n = N[t.r.name]; if (!n || !n.T || !t.up || !n.join || t.isRp || (n.rpf.nbr === t.rpf.nbr && n.rpf.ifn === t.rpf.ifn)) continue; // tout routeur où les deux arbres se séparent, pas seulement le dernier
      let c = t; while (c && c.up) { const u = T[c.up.rn], un = N[c.up.rn]; if (un && un.oil[c.up.ifn] === 'pim' && un.join && !u.isRp) break; (cut[c.up.rn] ||= new Set()).add(c.up.ifn); if (u.isRp || Object.keys(u.oil).some(o => !cut[c.up.rn].has(o))) break; c = u; }
    }
    for (const rn of Object.keys(cut)) if (!N[rn] && !T[rn].isRp) { const n = node(L.R[rn]); n.f.R = true; n.rpf = T[rn].rpf; n.T = false; }
    X.cut = cut;
  }
  // Interfaces de sortie : celles jointes explicitement, plus celles héritées de (*,G), moins l'entrée et les branches élaguées
  const cut = X.cut || {};
  for (const n of Object.values(N)) {
    n.own = { ...n.oil }; const t = T[n.r.name]; if (t) for (const [o, k] of Object.entries(t.oil)) if (!(cut[n.r.name] && cut[n.r.name].has(o)) && !n.oil[o]) n.oil[o] = k;
    if (n.rpf && !n.rpf.self) delete n.oil[n.rpf.ifn]; n.f.P = !Object.keys(n.oil).length;
  }
}

// ---------------------------------------------------------------- plan de données : qui émet quoi, sur quel réseau
function sending(L, F) { // [{ rn, ifn, s, g, kbps }] : interfaces de routeur par lesquelles un flux sort vraiment
  const C = F.C(L), o = [];
  for (const X of Object.values(C.sg)) {
    if (X.ghost) continue; const T = C.star[X.g] || {}, put = (rn, oil) => { for (const ifn of Object.keys(oil)) if (!o.some(z => z.rn === rn && z.ifn === ifn && z.s === X.s && z.g === X.g)) o.push({ rn, ifn, s: X.s, g: X.g, kbps: X.kbps, F }); };
    const live = rn => { const n = X.N[rn]; return n && n.T; };
    for (const n of Object.values(X.N)) if (n.T) put(n.r.name, n.oil);
    for (const t of Object.values(T)) if (!live(t.r.name)) { const root = starRoot(T, t.r.name); if (root && X.has[root]) { const c = (X.cut || {})[t.r.name]; put(t.r.name, Object.fromEntries(Object.entries(t.oil).filter(([i]) => !(c && c.has(i))))); } }
  }
  return o;
}
function deliver(L, F) {
  const C = F.C(L); C.tx = sending(L, F);
  const lan = (seg, g, wantS) => { // sources reçues sur un réseau pour un groupe
    const out = [], d = C.dr[seg];
    for (const x of C.src) {
      if (x.g !== g || (wantS != null && x.s !== wantS)) continue; if (x.seg === seg) { out.push(x.s); continue; } if (!d) continue;
      const n = C.sg[x.s + '|' + g] && C.sg[x.s + '|' + g].N[d.r.name], t = (C.star[g] || {})[d.r.name];
      if ((t && t.oil[d.i.name] && ((t.rx || {})[x.s] || (n && n.T))) || (n && n.T && n.oil[d.i.name])) out.push(x.s);
    } return out;
  };
  C.lan = lan;
  for (const h of NS.hostsOf(L)) {
    const ok = F.wants(L, h); for (const w of h.want) {
      if (!F.mine(w.g)) continue; const seg = F.hostSeg(h), g = F.p(w.g), d = C.dr[seg], me = F.hostIp(h); if (me == null) { C.rx[h.name + '|' + w.g] = []; continue; }
      let got = ok.includes(w) && NS.swOk(L, h.name, w.g) ? lan(seg, g, null).filter(s => s !== me) : [];
      if (w.src && d && F.version(L, h, d)) got = got.filter(s => s === F.p(w.src));
      C.rx[h.name + '|' + w.g] = [...new Set(got)];
    }
  }
}
// Flux qui entrent ou sortent par une interface de routeur, commutateur compris (un port routeur inondé reçoit des flux qu'il n'a pas demandés)
function linkFlows(L, rn, ifn, dir) {
  const r = L.R[rn], i = r && r.ifs[ifn], o = []; if (!i || !NS.up(L, r, i)) return o;
  for (const F of [NS.F4, NS.F6]) {
    const C = F.C(L), k = F.key(i); if (k == null) continue;
    if (dir === 'out') { o.push(...C.tx.filter(x => x.rn === rn && x.ifn === ifn)); continue; }
    const put = x => { if (!o.some(z => z.s === x.s && z.g === x.g) && NS.swOk(L, rn + ':' + ifn, F.txt(x.g).toLowerCase())) o.push(x); };
    for (const x of C.tx) if (x.rn !== rn && F.key(L.R[x.rn].ifs[x.ifn]) === k) put(x);
    for (const x of C.src) if (x.seg === k && x.at !== rn) put({ rn: null, ifn: null, s: x.s, g: x.g, kbps: x.kbps, F });
  } return o;
}
// Un poste voit-il passer ce groupe sur son câble, qu'il l'ait demandé ou non ?
function copied(L, hn, g) {
  const h = NS.hostsOf(L).find(x => x.name === hn), F = NS.isG6(g) ? NS.F6 : NS.F4, C = F.C(L), seg = F.hostSeg(h), n = F.p(g); if (seg == null) return false; const t = F.txt(n).toLowerCase();
  const on = C.src.some(x => x.g === n && x.seg === seg && x.id !== hn) || C.tx.some(x => x.g === n && F.key(L.R[x.rn].ifs[x.ifn]) === seg); return on && NS.swOk(L, hn, t);
}

// ---------------------------------------------------------------- table de routage multicast (show ip mroute, show ipv6 mroute)
function entries(L, F, keep) {
  const C = F.C(L), now = Date.now(), t0 = k => { keep.add(k); return L.st.t[k] ||= now; }, G40 = NS.ip2n('224.0.1.40');
  for (const r of NS.routers(L)) {
    const M = C.mr[r.name] = [], tg = F.tag(r); if (!F.on(r)) continue; const oils = (o, k) => Object.entries(o).map(([ifn, kind]) => ({ ifn, kind, t: t0(k + '|' + ifn) })), seen = f => !!f && (f.ok || f.show);
    const gs = new Set([...Object.keys(C.star), ...Object.keys(C.sg).map(k => k.split('|')[1])].map(F.num));
    for (const g of [...gs].sort(F.cmp)) {
      const m = F.mode(L, r, g), T = (C.star[g] || {})[r.name], SG = Object.values(C.sg).filter(x => x.g === g && x.N[r.name]);
      if (m.k !== 'M' && (T || SG.length)) {
        const k = tg + '|*|' + g, f = T ? T.rpf : m.rp && !F.owns(L, r, m.rp) ? F.rpf(L, r, m.rp, g) : null, oil = T ? oils(T.oil, k) : [], reg = SG.some(x => x.fhr === r.name && x.mode === 'S'), jo = T && T.loc && F.spt(r) !== 'infinity' && !T.isRp;
        if (F.id === 4 || T) M.push({ s: null, g, rp: m.rp || F.no, isRp: !!(m.rp && F.owns(L, r, m.rp)), flags: 'S' + (jo && F.id === 4 ? 'J' : '') + (oil.length ? '' : 'P') + (T && T.loc ? 'C' : '') + (T && T.self ? 'L' : '') + (reg && F.id === 4 ? 'F' : ''), iif: seen(f) ? f.ifn : null, nbr: seen(f) ? f.nbr : F.no, oil, t: t0(k), stop: SG.length > 0 });
      }
      for (const x of SG.sort((a, b) => F.cmp(a.s, b.s))) {
        const n = x.N[r.name], k = tg + '|' + x.s + '|' + g, f = n.rpf || {}, ss = m.k === 'M', fl = (ss ? 's' : '') + (F.id === 6 && !ss ? 'S' : '') + (n.f.P ? 'P' : '') + (n.f.R ? 'R' : '') + (n.f.F ? 'F' : '') + (n.f.J ? 'J' : '') + (n.f.M ? 'M' : '') + (n.T ? 'T' : '') + (n.f.I ? 'I' : '') + (n.f.A ? 'A' : '');
        M.push({ s: x.s, g, flags: fl || (n.join ? '' : 'P'), iif: seen(f) ? f.ifn : null, nbr: seen(f) && !f.direct && !f.self ? f.nbr : F.no, reg: x.fhr === r.name && x.stuck, oil: oils(n.oil, k), own: n.own || {}, t: t0(k), kbps: x.kbps, size: x.size, flow: n.T || !!x.has[r.name], id: x.id });
      }
    }
    if (F.id === 4) { // tout routeur IOS XE rejoint 224.0.1.40 sur sa première interface PIM
      const i1 = Object.values(r.ifs).find(i => F.ifOn(L, r, i)); if (i1) { const m = F.mode(L, r, G40), f = m.rp && !F.owns(L, r, m.rp) ? F.rpf(L, r, m.rp) : null; M.push({ s: null, g: G40, rp: m.rp || 0, flags: 'SJCL', iif: seen(f) ? f.ifn : null, nbr: seen(f) ? f.nbr : 0, oil: [{ ifn: i1.name, kind: 'local', t: t0(tg + '|*|40') }], t: t0(tg + '|*|40') }); }
      for (const [ip, e] of Object.entries(C.msdp[r.name])) t0('m|' + r.name + '|' + ip + '|' + e.st); for (const a of C.sa[r.name] || []) t0('a|' + r.name + '|' + a.s + '|' + a.g);
      for (const m of [...r.rps, ...NS.dyn(L, r.name)]) t0('r|' + r.name + '|' + m.rp + '|' + (m.how || 'static'));
    }
    for (const [ifn, l] of Object.entries(C.nbr[r.name])) for (const n of l) t0('n|' + tg + '|' + ifn + '|' + n.ip);
    for (const l of Object.values(C.memb[r.name])) for (const e of l) t0('g|' + tg + '|' + e.g + '|' + e.s);
  }
}

Object.assign(NS, { trees, star, srcTree, starRoot, upOf, sending, deliver, linkFlows, copied, entries });
})(typeof window !== 'undefined' ? window : globalThis);
