/* Uptime — cours OSPF : adaptateur window.ENGINE construit à partir de G.OSPF (sim.js).
   Reprend le dessin de topologie, les onglets et la légende de l'ancien moteur V1 (ospf/app.js). */
(function (G) {
'use strict';
const O = G.OSPF;
if (!O) throw new Error('OSPF : sim.js doit être chargé avant engine.js');
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ------------------------------------------------------------ onglets et légende
function tabInfo(L, rn) {
  const n = (L.c.byR[rn] || []).reduce((a, x) => a + x.nb.filter(z => z.st === 'FULL').length, 0);
  return { ok: n > 0, label: `${n} FULL` };
}
const legend = '<span class="full">FULL</span><span class="two">2WAY</span><span class="stuck">bloquée</span><span class="idle">pas de voisin</span><span class="down">down</span>';

// ------------------------------------------------------------ topologie (viewBox 760×300)
const AREA_CLS = { '0': 'a0', '1': 'a1', '2': 'a2' };
function areaType(L, a) {
  let t = null;
  for (const r of Object.values(L.R)) {
    const A = r.ospf && r.ospf.areas[a]; if (!A || A.type === 'normal') continue;
    const abr = L.c.abr.has(r.name);
    const s = A.type === 'stub' ? (A.noSum && abr ? 'totally stubby' : 'stub') : (A.noSum && abr ? 'totally NSSA' : 'NSSA');
    if (!t || abr) t = s;
  }
  return t;
}
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || esc0;
  const pos = lab.pos, A = O.api; let s = '';
  for (const a of lab.areas || []) { const t = a.a != null ? areaType(L, a.a) : null; s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="24" class="tar ${AREA_CLS[a.a] || 'a0'}"/><text x="${a.x + 16}" y="${a.y + 22}" class="tarl">${esc(a.label)}${t ? ' · ' + t : ''}</text>`; }
  const subnet = (rn, ifn) => { const i = L.R[rn] && L.R[rn].ifs[ifn]; if (!i || i.ip == null) return ''; return O.n2ip((i.ip & i.mask) >>> 0) + '/' + (i.mask.toString(2).match(/1/g) || []).length; };
  (lab.links || []).forEach(lk => {
    const [ra, ia] = lk[0].split(':'), [rb, ib] = lk[1].split(':'); const [x1, y1] = pos[ra], [x2, y2] = pos[rb];
    const seg = L.segs.find(z => z.kind === 'p2p' && z.ends[0] === ra + '|' + ia && z.ends[1] === rb + '|' + ib); const st = O.linkState(L, seg);
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len; const p = (t, o) => [x1 + dx * t + nx * o, y1 + dy * t + ny * o];
    const tt = Math.min(.36, Math.max(.2, 50 / len)); const [ax, ay] = p(tt, 15), [bx, by] = p(1 - tt, 15), [mx, my] = p(.5, -13);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${st}"/><text x="${ax}" y="${ay + 4}" class="tif">${esc(ia)}</text><text x="${bx}" y="${by + 4}" class="tif">${esc(ib)}</text><text x="${mx}" y="${my + 4}" class="tsn">${subnet(ra, ia)}</text>`;
  });
  for (const lan of lab.lans || []) {
    const [sx, sy] = pos[lan.id];
    for (const e of lan.ends) {
      const [rn, ifn] = e.split(':'); const [x, y] = pos[rn]; const st = O.endState(L, rn + '|' + ifn); const role = A.role(L, rn, ifn); const px = sx + (x - sx) * .62, py = sy + (y - sy) * .62;
      s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${st}"/>${role && role !== 'P2P' ? `<g class="pill ${role === 'DR' ? 'dr' : role === 'BDR' ? 'bdr' : ''}"><rect x="${px - 30}" y="${py - 11}" width="60" height="22" rx="11"/><text x="${px}" y="${py + 4}">${role === 'DROTH' ? 'DROTHER' : role}</text></g>` : ''}`;
    }
    s += `<g class="swg"><rect x="${sx - 42}" y="${sy - 18}" width="84" height="36" rx="9"/><path d="M${sx - 22},${sy - 5}h44M${sx + 22},${sy + 5}h-44"/><text x="${sx}" y="${sy + 34}" class="tsn">${esc(lan.id)} · ${subnet(...lan.ends[0].split(':'))}</text></g>`;
  }
  const vd = new Set();
  for (const v of L.c.vl || []) {
    if (!v.up) continue; const peer = Object.values(L.R).find(z => z.ospf && z.ospf.arid === v.peer); if (!peer || !pos[v.rn] || !pos[peer.name]) continue;
    const k = [v.rn, peer.name].sort().join(); if (vd.has(k)) continue; vd.add(k);
    const [x1, y1] = pos[v.rn], [x2, y2] = pos[peer.name]; const cx = (x1 + x2) / 2, cy = Math.min(y1, y2) - 95;
    s += `<path d="M${x1},${y1 - 20} Q${cx},${cy} ${x2},${y2 - 20}" class="vlk"/><text x="${cx}" y="${cy + 38}" class="vlt">virtual link · OSPF_VL0</text>`;
  }
  for (const st of lab.stubs || []) { const [x, y] = pos[st.r]; const yy = y + 78 > 290 ? y - 78 : y + 78; s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${yy}" class="lk ext"/><g class="cloudg"><rect x="${x - 86}" y="${yy - 13}" width="172" height="26" rx="13"/><text x="${x}" y="${yy + 4}">${esc(st.label)}</text></g>`; }
  for (const [rn, [x, y]] of Object.entries(pos)) {
    if (!L.R[rn]) continue; const rid = A.rid(L, rn), abr = A.abr(L, rn), asbr = A.asbr(L, rn); const bd = [abr && 'ABR', asbr && 'ASBR'].filter(Boolean);
    s += `<g class="tnode ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 10}" r="40" fill="transparent"/>${RT(x, y, 24, abr ? 'abr' : asbr ? 'asbr' : '')}<text x="${x}" y="${y + 42}" class="tnm">${rn}</text><text x="${x}" y="${y + 57}" class="trid">${rid ? 'RID ' + rid : 'OSPF inactif'}</text>${bd.length ? `<text x="${x}" y="${y - 32}" class="tbadge">${bd.join(' · ')}</text>` : ''}</g>`;
  }
  svg.innerHTML = s;
}

G.ENGINE = {
  createLab: O.createLab, session: O.session, exec: O.exec, prompt: O.prompt, help: O.help, complete: O.complete,
  api: O.api, tabInfo, legend, drawTopo,
  // utilitaires exposés pour d'éventuelles consoles ou jeux
  compute: O.compute, linkState: O.linkState, endState: O.endState, ifState: O.ifState, longIf: O.longIf, n2ip: O.n2ip, ip2n: O.ip2n, pk: O.pk,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
