/* Uptime · Fabric VXLAN EVPN — adaptateur officiel G.ENGINE construit sur G.VX (sim.js) :
   terminaux NX-OS et Debian, coloration des sorties, pastilles d'onglets et topologie leaf-spine interactive
   (liens de l'underlay colorés par l'état OSPF, tunnels VXLAN entre pairs NVE, serveurs et sortie fw01). */
(function (G) {
'use strict';
const VX = G.VX;
if (!VX) throw new Error('VXLAN : sim.js doit être chargé avant engine.js');
const A = VX.api, U = VX.util;
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------------------------------------------------------------------------------- coloration des sorties
function classify(line) {
  const s = String(line);
  if (/^\s+\^\s*$/.test(s) || /^% (Invalid|Incomplete|Ambiguous)|^ERROR|^Warning|^% |Destination Host Unreachable|timed out|100(\.00)?% packet loss|command not found|local error|No route to host/.test(s)) return 'err';
  if (/Detected duplicate host|went DOWN|Down - |IF_DOWN|EXSTART|EXCHANGE|\(NoNeg\)|Suspended|failed|down\*/.test(s)) return 'pb';
  if (/went FULL|neighbor \S+ Up$|IF_UP|is UP in|, 0(\.00)?% packet loss|Copy complete\.|peer adjacency formed ok|peer is alive|RECV_SUCCESS|^\d+ bytes from/.test(s)) return 'okk';
  if (/^\d{4} [A-Z][a-z]{2} \d\d \d\d:\d\d:\d\d /.test(s) || /^!(Command|Time|Running)/.test(s)) return 'sys';
  if (/^\s*\*?>?[il ]?\[\d\]:/.test(s) || /^Route Distinguisher:/.test(s) || /Extcommunity:/.test(s)) return 'chg';
  return null;
}

// ---------------------------------------------------------------------------------- onglets
const isHost = (L, n) => (L.spec.hosts || []).some(h => h.name === n);
function tabInfo(L, n) {
  if (isHost(L, n)) {
    const h = L.spec.hosts.find(x => x.name === n); const on = A.learned ? Object.keys(L.D).some(d => A.learned(L, d).includes(n)) : false;
    return { ok: on, label: `${h.ip} · VLAN ${h.vlan}${on ? '' : ' · non appris'}` };
  }
  const d = L.D[n]; if (!d) return { ok: false, label: 'absent' };
  const adj = L.c.adj.filter(x => x.a.d.name === n || x.b.d.name === n);
  const full = adj.filter(x => x.st === 'FULL').length;
  const nb = Object.values(L.c.nb[n] || {}); const est = nb.filter(s => s.state === 'Established').length;
  const parts = [`OSPF ${full} FULL`];
  if (d.bgp) parts.push(`BGP ${est}/${nb.length}`);
  if (d.role === 'leaf' && L.c.vni[n] && L.c.vni[n].__vtep != null) parts.push(`NVE ${Object.keys(L.c.peers[n] || {}).length} pair${Object.keys(L.c.peers[n] || {}).length > 1 ? 's' : ''}`);
  if (L.c.dups.some(x => x.det.includes(n))) parts.push('MAC en double');
  const ok = full > 0 && full === adj.length && est === nb.length && !L.c.dups.some(x => x.det.includes(n));
  return { ok, label: parts.join(' · ') };
}
const legend = '<span class="full">adjacence OSPF FULL</span><span class="stuck">adjacence bloquée (MTU)</span><span class="idle">lien sans OSPF</span><span class="down">lien coupé</span><span class="vx-lg-tun">tunnel VXLAN entre pairs NVE</span><span class="vx-lg-pl">peer-link vPC</span><span class="vx-lg-xl">lien vers le pare-feu fw01</span>';

// ---------------------------------------------------------------------------------- topologie (viewBox 760×300)
function layout(lab, L) {
  const pos = {};
  const sw = Object.keys(L.D); const spines = sw.filter(n => L.D[n].role === 'spine').sort(); const leaves = sw.filter(n => L.D[n].role === 'leaf').sort();
  const ext = L.spec.ext; const w = 720;
  spines.forEach((n, i) => { pos[n] = [w / 2 + 20 + (i - (spines.length - 1) / 2) * 240, 60]; });
  leaves.forEach((n, i) => { pos[n] = [leaves.length === 1 ? w / 2 : 70 + i * ((w - 100) / Math.max(1, leaves.length - 1)), 156]; });
  // rangée des serveurs : position souhaitée sous le leaf (ou entre les deux leafs d'un vPC), puis écartement minimal
  const per = {}, row = [];
  for (const h of L.spec.hosts || []) { const at = h.at[0][0]; (per[at] ||= []).push(h); }
  for (const h of L.spec.hosts || []) {
    if (h.at.length > 1) { const xs = h.at.map(a => pos[a[0]][0]); row.push([h.name, (Math.min(...xs) + Math.max(...xs)) / 2]); continue; }
    const at = h.at[0][0], list = per[at].filter(x => x.at.length === 1), k = list.indexOf(h);
    row.push([h.name, pos[at][0] + (k - (list.length - 1) / 2) * 92]);
  }
  // pare-feu de sortie : dans la rangée des serveurs, sous son border leaf
  if (ext) row.push([ext.name, pos[ext.at[0][0]][0]]);
  row.sort((p, q) => p[1] - q[1]);
  const gap = row.length > 1 ? Math.min(100, 680 / (row.length - 1)) : 0;
  for (let i = 1; i < row.length; i++) row[i][1] = Math.max(row[i][1], row[i - 1][1] + gap);
  if (row.length) { row[row.length - 1][1] = Math.min(row[row.length - 1][1], 718); for (let i = row.length - 2; i >= 0; i--) row[i][1] = Math.min(row[i][1], row[i + 1][1] - gap); }
  if (row.length && row[0][1] < 42) { const dx = 42 - row[0][1]; for (const r of row) r[1] += dx; }
  for (const [n, x] of row) pos[n] = [x, n === (ext && ext.name) ? 250 : 254];
  return pos;
}
function linkState(L, a, ai, b, bi) {
  const da = L.D[a], db = L.D[b]; const ia = U.getIf(da, ai), ib = U.getIf(db, bi);
  if (!ia || !ib || ia.shut || ib.shut) return 'down';
  const x = L.c.adj.find(z => (z.a.d.name === a && z.a.i.name === ai) || (z.b.d.name === a && z.b.i.name === ai));
  if (x) return x.st === 'FULL' ? 'full' : 'stuck';
  return 'idle';
}
function swIcon(x, y, cls) {
  return `<g class="vx-sw ${cls}" transform="translate(${x},${y})"><rect x="-30" y="-15" width="60" height="30" rx="7" class="vx-sw-b"/><path d="M-18,-5h28l-5,-4M18,5h-28l5,4" class="vx-sw-a"/></g>`;
}
function drawTopo(svg, lab, L, sel, RT, esc) {
  esc = esc || esc0;
  const pos = layout(lab, L); const term = new Set(Object.keys((lab && lab.routers) || {}));
  let s = '';
  s += `<text x="12" y="16" class="vx-zl">DC Marne · fabric AS 65001 · underlay OSPF UNDERLAY</text>`;
  // tunnels VXLAN (au-dessus des leafs)
  const leaves = Object.keys(L.D).filter(n => L.D[n].role === 'leaf').sort(); const done = new Set();
  for (const a of leaves) for (const ip of A.peers(L, a)) {
    const b = leaves.find(n => n !== a && A.vtep(L, n) === ip); if (!b) continue;
    const k = [a, b].sort().join(); if (done.has(k)) continue; done.add(k);
    const [x1, y1] = pos[a], [x2, y2] = pos[b]; const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 34 - Math.abs(x2 - x1) * .08;
    s += `<path d="M${x1},${y1 - 16} Q${mx},${my} ${x2},${y2 - 16}" class="vx-tun"/>`;
  }
  // liens de l'underlay
  for (const lk of L.spec.links || []) {
    const [a, ai] = lk[0].split(':'), [b, bi] = lk[1].split(':'); if (!pos[a] || !pos[b]) continue;
    const pl = L.D[a].role === 'leaf' && L.D[b].role === 'leaf';
    const st = pl ? (U.ifUp(L, L.D[a], U.getIf(L.D[a], ai) || { shut: true }) ? 'full' : 'down') : linkState(L, a, ai, b, bi);
    const [x1, y1] = pos[a], [x2, y2] = pos[b];
    if (pl) { const off = /54$/.test(ai) ? 6 : -6; s += `<line x1="${x1 + 30}" y1="${y1 + off}" x2="${x2 - 30}" y2="${y2 + off}" class="lk ${st} vx-pl"/>`; continue; }
    const mtu = Math.min((U.getIf(L.D[a], ai) || {}).mtu || 1500, (U.getIf(L.D[b], bi) || {}).mtu || 1500);
    s += `<line x1="${x1}" y1="${y1 + 14}" x2="${x2}" y2="${y2 - 14}" class="lk ${st}"/>`;
    if (mtu < 9216 && st !== 'down' && U.getIf(L.D[a], ai) && U.getIf(L.D[a], ai).ip != null) { const tx = x1 + (x2 - x1) * .62, ty = y1 + 14 + (y2 - y1 - 28) * .62; s += `<g class="vx-mtu"><rect x="${tx - 25}" y="${ty - 9}" width="50" height="18" rx="9"/><text x="${tx}" y="${ty + 4}">MTU ${mtu}</text></g>`; }
  }
  // serveurs et pare-feu
  for (const h of L.spec.hosts || []) {
    const [hx, hy] = pos[h.name]; const learned = Object.keys(L.D).filter(d => A.learned(L, d).includes(h.name));
    for (const [dn] of h.at) { if (!pos[dn]) continue; const [x, y] = pos[dn]; s += `<line x1="${x}" y1="${y + 50}" x2="${hx}" y2="${hy - 14}" class="lk ${learned.includes(dn) ? 'full' : 'down'} vx-hl"/>`; }
  }
  const e = L.spec.ext;
  if (e && pos[e.name]) {
    const [x, y] = pos[e.name]; const [lx, ly] = pos[e.at[0][0]];
    const up = U.ifUp(L, L.D[e.at[0][0]], U.getIf(L.D[e.at[0][0]], e.at[0][1]) || { shut: true });
    s += `<line x1="${lx}" y1="${ly + 50}" x2="${x}" y2="${y - 16}" class="lk vx-xl${up ? '' : ' down'}"/><g class="vx-fw"><rect x="${x - 36}" y="${y - 16}" width="72" height="32" rx="8"/><path d="M${x - 26},${y - 6}h52M${x - 26},${y + 6}h52M${x - 8},${y - 16}v10M${x + 8},${y - 6}v12M${x - 8},${y + 6}v10"/></g><text x="${x}" y="${y + 32}" class="tnm vx-sm">fw01</text><text x="${x}" y="${y + 46}" class="trid">→ ${esc(e.probe)}</text>`;
  }
  // nœuds
  for (const [n, [x, y]] of Object.entries(pos)) {
    if (L.D[n]) {
      const d = L.D[n]; const t = tabInfo(L, n); const vt = A.vtep(L, n);
      const cls = (d.role === 'spine' ? 'vx-sp' : 'vx-lf') + (t.ok ? ' vx-ok' : ' vx-warn') + (sel === n ? ' sel' : '');
      const click = term.has(n);
      s += `<g class="tnode vx-node ${cls}"${click ? ` data-r="${n}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${n}"` : ''}>${swIcon(x, y, cls)}<text x="${x}" y="${y + (d.role === 'spine' ? -22 : 30)}" class="tnm vx-sm">${esc(n)}</text>`;
      // spine : étiquette à droite du boîtier (au-dessus des liens qui descendent) ; leaf : sous le nom
      s += d.role === 'spine' ? `<text x="${x + 38}" y="${y + 4}" class="trid vx-side">RR · lo0 10.0.0.${esc(n.slice(-1))}</text></g>` : `<text x="${x}" y="${y + 44}" class="trid">${vt ? 'VTEP ' + vt : 'pas de VTEP'}</text></g>`;
    } else if ((L.spec.hosts || []).some(h => h.name === n)) {
      const h = L.spec.hosts.find(z => z.name === n); const click = term.has(n); const on = Object.keys(L.D).some(d => A.learned(L, d).includes(n));
      s += `<g class="tnode vx-host ${on ? 'vx-ok' : 'vx-off'} ${sel === n ? 'sel' : ''}"${click ? ` data-r="${n}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${n}"` : ''}><rect x="${x - 28}" y="${y - 13}" width="56" height="26" rx="5" class="vx-host-b"/><text x="${x - 6}" y="${y + 3.5}" class="vx-vl">VLAN ${esc(h.vlan)}</text><circle cx="${x + 20}" cy="${y}" r="2.6" class="vx-led"/><text x="${x}" y="${y + 26}" class="trid vx-hn">${esc(n)}</text><text x="${x}" y="${y + 38}" class="trid">${esc(h.ip)}</text></g>`;
    }
  }
  svg.innerHTML = s;
}

G.ENGINE = {
  createLab: spec => VX.createLab(spec),
  restore: (spec, snap) => VX.restore(spec, snap),
  snapshot: L => VX.snapshot(L),
  session: (L, n) => VX.session(L, n),
  prompt: S => VX.prompt(S),
  exec: (S, line) => VX.exec(S, line),
  complete: (S, line) => VX.complete(S, line),
  help: (S, line) => VX.help(S, line),
  api: A, classify, tabInfo, legend, drawTopo,
  termBanner: 'Nexus 9000 (NX-OS 10.4) et Debian 13 · « ? » aide · Tab complète · ↑↓ historique.',
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
